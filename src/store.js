import { randomBytes } from "node:crypto";
import { BoardError, HandoffContractError } from "./errors.js";
import { agentKey, expedientesFor, PROOF_PREFIX, reviewOf, saveReview, workedOnIt } from "./expediente.js";
import { isManagerName } from "./manager.js";
import { businessPulse, businessStamp } from "./business-pulse.js";
import { listArchived } from "./shelf.js";
import { listMeetingSummaries } from "./meeting-rows.js";
import { deriveStage } from "./stage.js";
import { sqliteSql } from "./sql.js";
import { WAKE_WAIT_MS, wakesOf, wakeState } from "./wake-rows.js";
import {
  ACTOR_STATUSES,
  DEFAULT_ASSIGNEE,
  HANDOFF_NOTE_MAX,
  HELD_STATUSES,
  PRIORITIES,
  SLEEP_MINUTES_DEFAULT,
  CHAT_CHOICE_LABEL_MAX,
  CHAT_CHOICES_MAX
} from "./types.js";
const PENDING_MESSAGE = 0;
const DELIVERED_HOURS = 3;
const CLAIM_SQL = "UPDATE tasks SET status='claimed', claimed_by=?, claimed_at=?, updated_at=?, last_activity_at=? WHERE id=? AND status='open'";
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
class TaskStore {
  staleMinutes;
  sleepMinutes;
  claimSql = CLAIM_SQL;
  now;
  defaultDoNotTouch;
  deliver;
  sql;
  constructor(db, options) {
    if (!Number.isInteger(options.staleMinutes) || options.staleMinutes < 1) {
      throw new Error("staleMinutes must be a positive integer");
    }
    this.now = options.now ?? (() => /* @__PURE__ */ new Date());
    this.staleMinutes = options.staleMinutes;
    this.sleepMinutes = options.sleepMinutes ?? SLEEP_MINUTES_DEFAULT;
    if (!Number.isInteger(this.sleepMinutes) || this.sleepMinutes < 1) {
      throw new Error("sleepMinutes must be a positive integer");
    }
    this.defaultDoNotTouch = mergeDoNotTouch(options.defaultDoNotTouch, []);
    this.deliver = options.deliver;
    this.sql = isSql(db) ? db : sqliteSql(db);
  }
  async createTask(input) {
    const title = requireText(input.title, "title");
    const objective = input.objective;
    const doneCriteria = input.done_criteria;
    if (typeof objective !== "string" || objective.trim() === "") {
      throw new HandoffContractError("Handoff contract: objective is required");
    }
    if (typeof doneCriteria !== "string" || doneCriteria.trim() === "") {
      throw new HandoffContractError("Handoff contract: done_criteria is required");
    }
    const assignee = input.assignee?.trim() || DEFAULT_ASSIGNEE;
    const requestedBy = input.requested_by?.trim().slice(0, 120) || null;
    const consultaId = input.consulta_id?.trim().slice(0, 80) || null;
    const priority = input.priority ?? "normal";
    if (!PRIORITIES.includes(priority)) {
      throw new BoardError("invalid_input", `priority must be one of ${PRIORITIES.join(", ")}`);
    }
    const due = input.due == null || input.due === "" ? null : parseDue(input.due);
    const at = this.now().toISOString();
    const id = newId("task");
    const doNotTouch = mergeDoNotTouch(this.defaultDoNotTouch, input.do_not_touch ?? []);
    const event = await this.commit(async (tx) => {
      await tx.run(
        `INSERT INTO tasks (
          id, title, objective, context, do_not_touch, done_criteria, due, assignee, priority,
          status, claimed_by, claimed_at, handoff_note, handoff_note_author, handoff_note_at,
          close_decision, close_reason, created_at, updated_at, last_activity_at, closed_at, requested_by, consulta_id
        ) VALUES (
          @id, @title, @objective, @context, @doNotTouch, @doneCriteria, @due, @assignee, @priority,
          'open', NULL, NULL, NULL, NULL, NULL,
          NULL, NULL, @at, @at, @at, NULL, @requestedBy, @consultaId
        )`,
        {
          id,
          title,
          objective: objective.trim(),
          context: input.context?.trim() ?? "",
          doNotTouch: JSON.stringify(doNotTouch),
          doneCriteria: doneCriteria.trim(),
          due,
          assignee,
          priority,
          at,
          requestedBy,
          consultaId
        }
      );
      return this.appendEvent(tx, {
        taskId: id,
        type: "task.created",
        fromStatus: null,
        toStatus: "open",
        actor: assignee,
        payload: { title, assignee, priority },
        createdAt: at
      });
    });
    await this.emit(event);
    return { task: await this.mustView(id), event };
  }
  async listTasks(filter = {}) {
    const rows = await this.sql.all("SELECT * FROM tasks");
    const views = await Promise.all(rows.map((row) => this.toView(row)));
    return views.filter((task) => this.matches(task, filter)).sort(compareTasks);
  }
  listAll() {
    return this.listTasks({ includeDone: true });
  }
  /**
   * Atomic claim. The loser is refused and told who holds the task.
   * A second claim by the current holder also loses: the row is no longer open.
   */
  async claimTask(taskId, claimant) {
    const id = requireText(taskId, "task_id");
    const by = requireText(claimant, "claimant");
    const at = this.now().toISOString();
    const outcome = await this.commit(async (tx) => {
      const info = await tx.run(CLAIM_SQL, [by, at, at, at, id]);
      if (info.changes !== 1) return this.refuse(tx, id);
      const event = await this.appendEvent(tx, {
        taskId: id,
        type: "task.claimed",
        fromStatus: "open",
        toStatus: "claimed",
        actor: by,
        payload: { claimant: by },
        createdAt: at
      });
      return { ok: true, task: await this.mustView(id, tx), event };
    });
    if (outcome.ok) await this.emit(outcome.event);
    return outcome;
  }
  async postUpdate(input) {
    const id = requireText(input.taskId, "task_id");
    const author = requireText(input.author, "author");
    const message = requireText(input.message, "message");
    const status = input.status;
    if (status !== "in_progress" && status !== "blocked" && status !== "needs_review") {
      throw new BoardError("invalid_input", "status must be in_progress, blocked, or needs_review");
    }
    const proof = input.proof?.trim() ?? "";
    if (proof.length > 2e3) throw new BoardError("invalid_input", "proof is too long");
    if (proof && status !== "needs_review") {
      throw new BoardError("invalid_input", "proof goes with status needs_review: it says the work was delivered");
    }
    const evidence = normalizeEvidence(proof ? [...input.evidence ?? [], `${PROOF_PREFIX}${proof}`] : input.evidence);
    const at = this.now().toISOString();
    const updateId = newId("update");
    const events = await this.commit(async (tx) => {
      const task = await this.mustRow(id, tx);
      const late = task.status === "done" && proof !== "" && !task.consulta_id;
      if (!late) assertUpdateTransition(task.status, status);
      const info = await tx.run(
        `UPDATE tasks
         SET status = @status,
             claimed_by = COALESCE(claimed_by, @author),
             claimed_at = COALESCE(claimed_at, @at),
             updated_at = @at,
             last_activity_at = @at
         WHERE id = @id AND status = @expected`,
        { id, status, author, at, expected: task.status }
      );
      if (info.changes !== 1) {
        throw new BoardError("conflict", `Task ${id} changed before the update was saved`);
      }
      await tx.run(
        `INSERT INTO updates (id, task_id, author, message, status, evidence, created_at)
         VALUES (@id, @taskId, @author, @message, @status, @evidence, @at)`,
        { id: updateId, taskId: id, author, message, status, evidence: JSON.stringify(evidence), at }
      );
      const updated = await this.appendEvent(tx, {
        taskId: id,
        type: "task.updated",
        fromStatus: task.status,
        toStatus: status,
        actor: author,
        payload: { message, evidence, update_id: updateId },
        createdAt: at
      });
      if (!proof || task.consulta_id) return [updated];
      const reason = `Entregado con comprobante: ${proof}`;
      await tx.run(
        `UPDATE tasks
         SET status = 'done', close_decision = 'accept', close_reason = @reason, closed_at = @at
         WHERE id = @id AND status = 'needs_review'`,
        { id, reason, at }
      );
      const closed = await this.appendEvent(tx, {
        taskId: id,
        type: "task.closed",
        fromStatus: "needs_review",
        toStatus: "done",
        actor: author,
        payload: { decision: "accept", reason, auto: true },
        createdAt: at
      });
      return [updated, closed];
    });
    for (const event of events) await this.emit(event);
    return { task: await this.mustView(id), event: events[events.length - 1] };
  }
  /** Another AI is asked to compare what was delivered with what was asked. One review per card: a new delivery starts it over. */
  async askReview(taskId, reviewer) {
    const at = this.now().toISOString();
    const event = await this.commit(async (tx) => {
      const task = await this.mustRow(taskId, tx);
      await saveReview(tx, { task_id: task.id, by: reviewer, state: "asked", note: null, at });
      return this.appendEvent(tx, {
        taskId: task.id,
        type: "task.review_asked",
        fromStatus: task.status,
        toStatus: task.status,
        actor: reviewer,
        payload: { reviewer },
        createdAt: at
      });
    });
    await this.emit(event);
  }
  /**
   * What another AI found when it compared the delivery with the request. "ok" is written on the card; "missing"
   * also sends it back to whoever made it, unless it is already in Lista.
   */
  async reviewDelivery(input) {
    const id = requireText(input.taskId, "task_id");
    const by = requireText(input.by, "reviewer");
    const note = input.note?.trim() ?? "";
    if (input.verdict === "missing" && !note) throw new BoardError("invalid_input", "Dec\xED en note qu\xE9 falta o qu\xE9 no coincide con el pedido.");
    const detail = await this.getTask(id);
    if (detail.task.status !== "needs_review" && detail.task.status !== "done") {
      throw new BoardError("invalid_transition", "Esa tarjeta todav\xEDa no tiene una entrega para revisar.");
    }
    if (workedOnIt(detail.task, detail.updates, by)) {
      throw new BoardError("invalid_input", "La entrega la hiciste vos: la tiene que revisar otra IA.");
    }
    if (input.verdict === "missing" && detail.task.status === "needs_review") {
      return (await this.closeTask({ taskId: id, actor: by, decision: "reject", reason: note })).task;
    }
    const at = this.now().toISOString();
    const event = await this.commit(async (tx) => {
      const task = await this.mustRow(id, tx);
      return this.writeVerdict(tx, task, by, input.verdict, note || null, at);
    });
    await this.emit(event);
    return this.mustView(id);
  }
  /** Deliveries another AI was asked to review and has not looked at yet. */
  async reviewsWaiting(reviewer) {
    const rows = await this.sql.all("SELECT task_id, reviewer FROM task_reviews WHERE state = 'asked'");
    const mine = new Set(rows.filter((row) => agentKey(row.reviewer) === agentKey(reviewer)).map((row) => row.task_id));
    return mine.size === 0 ? [] : (await this.listAll()).filter((task) => mine.has(task.id) && task.status === "needs_review");
  }
  lastSweep = 0;
  /**
   * Nothing delivered stays open for days (Owner, 26 Dec 2026): a delivery nobody sent back in DELIVERED_HOURS goes to
   * Lista by itself, and says so. A team query keeps waiting for the manager. Looks at most once a minute, because the
   * panel asks for the board every second.
   */
  async closeDelivered() {
    const now = this.now();
    if (now.getTime() - this.lastSweep < 6e4) return 0;
    this.lastSweep = now.getTime();
    const limit = new Date(now.getTime() - DELIVERED_HOURS * 60 * 6e4).toISOString();
    const rows = await this.sql.all(
      "SELECT id FROM tasks WHERE status = 'needs_review' AND consulta_id IS NULL AND last_activity_at < ?",
      [limit]
    );
    const at = now.toISOString();
    let closed = 0;
    for (const { id } of rows) {
      const event = await this.commit(async (tx) => {
        const review = await reviewOf(tx, id);
        const reason = `${review?.state === "ok" ? `Entregada y revisada por ${review.by}` : "Entregada"}. Se cerr\xF3 sola: pasaron ${DELIVERED_HOURS} horas y nadie la devolvi\xF3.`;
        const info = await tx.run(
          `UPDATE tasks
           SET status = 'done', close_decision = 'accept', close_reason = @reason, closed_at = @at, updated_at = @at
           WHERE id = @id AND status = 'needs_review' AND last_activity_at < @limit`,
          { id, reason, at, limit }
        );
        if (info.changes !== 1) return null;
        return this.appendEvent(tx, {
          taskId: id,
          type: "task.closed",
          fromStatus: "needs_review",
          toStatus: "done",
          actor: "hermes",
          payload: { decision: "accept", reason, auto: true },
          createdAt: at
        });
      });
      if (!event) continue;
      closed += 1;
      await this.emit(event);
    }
    return closed;
  }
  async writeVerdict(tx, task, by, state, note, at) {
    await saveReview(tx, { task_id: task.id, by, state, note, at });
    await tx.run("UPDATE tasks SET updated_at = @at, last_activity_at = @at WHERE id = @id", { id: task.id, at });
    return this.appendEvent(tx, {
      taskId: task.id,
      type: "task.reviewed",
      fromStatus: task.status,
      toStatus: task.status,
      actor: by,
      payload: { verdict: state, note },
      createdAt: at
    });
  }
  async closeTask(input) {
    const id = requireText(input.taskId, "task_id");
    const actor = requireText(input.actor, "actor");
    const decision = input.decision;
    if (decision !== "accept" && decision !== "reject") {
      throw new BoardError("invalid_input", "decision must be accept or reject");
    }
    const reason = input.reason?.trim() ?? "";
    const at = this.now().toISOString();
    const next = decision === "accept" ? "done" : "in_progress";
    const event = await this.commit(async (tx) => {
      const task = await this.mustRow(id, tx);
      if (task.status !== "needs_review") {
        throw new BoardError(
          "invalid_transition",
          `Only a task in needs_review can be closed (status is ${task.status})`
        );
      }
      if (decision === "reject" && !reason) {
        throw new BoardError("invalid_input", "Reject requires a reason so the executor knows what to fix");
      }
      const info = await tx.run(
        `UPDATE tasks
         SET status = @status,
             close_decision = @decision,
             close_reason = @reason,
             updated_at = @at,
             last_activity_at = @at,
             closed_at = @closedAt
         WHERE id = @id AND status = 'needs_review'`,
        { id, status: next, decision, reason: reason || null, at, closedAt: decision === "accept" ? at : null }
      );
      if (info.changes !== 1) {
        throw new BoardError("conflict", `Task ${id} changed before it was closed`);
      }
      if (agentKey(actor) !== "owner") {
        const updates = await tx.all("SELECT * FROM updates WHERE task_id = ? ORDER BY created_at ASC", [id]);
        if (!workedOnIt(task, updates, actor)) {
          await saveReview(tx, { task_id: id, by: actor, state: decision === "accept" ? "ok" : "missing", note: reason || null, at });
        }
      }
      return this.appendEvent(tx, {
        taskId: id,
        type: decision === "accept" ? "task.closed" : "task.rejected",
        fromStatus: "needs_review",
        toStatus: next,
        actor,
        payload: { decision, reason: reason || null },
        createdAt: at
      });
    });
    await this.emit(event);
    return { task: await this.mustView(id), event };
  }
  /**
   * Manager recovery. A held task with no activity for `staleMinutes` goes back
   * to open. The handoff note is kept so the next session still reads it first.
   */
  async reassignTask(input) {
    const id = requireText(input.taskId, "task_id");
    const actor = requireText(input.actor, "actor");
    const reason = requireText(input.reason, "reason");
    const at = this.now().toISOString();
    const event = await this.commit(async (tx) => {
      const task = await this.mustRow(id, tx);
      if (!isHeld(task.status)) {
        throw new BoardError(
          "invalid_transition",
          `Only a held task can be reassigned (status is ${task.status})`
        );
      }
      if (!this.isStale(task)) {
        const holder = task.claimed_by ?? "unknown";
        throw new BoardError(
          "not_stale",
          `Task ${id} is held by ${holder} and is not stale (last activity ${task.last_activity_at}, threshold ${this.staleMinutes} minutes)`
        );
      }
      const assignee = input.assignee?.trim() || task.assignee;
      const info = await tx.run(
        `UPDATE tasks
         SET status = 'open',
             assignee = @assignee,
             claimed_by = NULL,
             claimed_at = NULL,
             updated_at = @at,
             last_activity_at = @at
         WHERE id = @id AND status = @expected`,
        { id, assignee, at, expected: task.status }
      );
      if (info.changes !== 1) {
        throw new BoardError("conflict", `Task ${id} changed before it was reassigned`);
      }
      return this.appendEvent(tx, {
        taskId: id,
        type: "task.reassigned",
        fromStatus: task.status,
        toStatus: "open",
        actor,
        payload: {
          from_assignee: task.assignee,
          to_assignee: assignee,
          previous_holder: task.claimed_by,
          reason
        },
        createdAt: at
      });
    });
    await this.emit(event);
    return { task: await this.mustView(id), event };
  }
  async setHandoffNote(input) {
    const id = requireText(input.taskId, "task_id");
    const author = requireText(input.author, "author");
    if (typeof input.note !== "string" || input.note.trim() === "") {
      throw new BoardError("invalid_input", "handoff_note is required");
    }
    const note = input.note.trim();
    if (note.length > HANDOFF_NOTE_MAX) {
      throw new BoardError("invalid_input", `handoff_note must be ${HANDOFF_NOTE_MAX} characters or fewer`);
    }
    const at = this.now().toISOString();
    const event = await this.commit(async (tx) => {
      const task = await this.mustRow(id, tx);
      const info = await tx.run(
        `UPDATE tasks
         SET handoff_note = @note,
             handoff_note_author = @author,
             handoff_note_at = @at,
             updated_at = @at,
             last_activity_at = @at
         WHERE id = @id`,
        { id, note, author, at }
      );
      if (info.changes !== 1) throw new BoardError("not_found", `Task ${id} does not exist`);
      return this.appendEvent(tx, {
        taskId: id,
        type: "task.handoff_note",
        fromStatus: task.status,
        toStatus: task.status,
        actor: author,
        payload: { note },
        createdAt: at
      });
    });
    await this.emit(event);
    return { task: await this.mustView(id), event };
  }
  /**
   * Any MCP call that names this actor. A caller who was asleep comes back as
   * active only — a stale "working" status does not survive the nap.
   */
  async noteActivity(actor, subAgent) {
    const key = actorKey(actor, subAgent);
    const at = this.now().toISOString();
    const existing = await this.sql.one("SELECT * FROM actors WHERE actor = ? AND sub_agent = ?", [
      key.actor,
      key.subAgent
    ]);
    if (!existing) {
      await this.upsertActor(this.sql, key, "active", null, null, at, at, null, false);
    } else if (this.isAsleep(existing)) {
      await this.touchActor(this.sql, key, "active", null, at, at);
    } else {
      await this.touchActor(this.sql, key, existing.status, existing.current_task_id, at, existing.updated_at);
    }
    return this.mustActor(key.actor, key.subAgent);
  }
  async heartbeat(input) {
    const key = actorKey(input.actor, input.subAgent);
    const status = input.status;
    if (!ACTOR_STATUSES.includes(status)) {
      throw new BoardError("invalid_input", "status must be active, working, or blocked");
    }
    const taskId = input.currentTaskId?.trim() || null;
    if (taskId) await this.mustRow(taskId);
    const note = input.note?.trim() || null;
    if (note && note.length > 500) {
      throw new BoardError("invalid_input", "note must be 500 characters or fewer");
    }
    const talking = input.talkingTo?.trim() || null;
    if (talking && talking.length > 120) {
      throw new BoardError("invalid_input", "talking_to must be 120 characters or fewer");
    }
    const at = this.now().toISOString();
    await this.upsertActor(this.sql, key, status, taskId, note, at, at, talking, input.talkingTo !== void 0);
    return this.mustActor(key.actor, key.subAgent);
  }
  async listActors() {
    const rows = await this.sql.all("SELECT * FROM actors ORDER BY actor, sub_agent");
    return rows.map((row) => this.toActor(row));
  }
  async boardRevision() {
    const row = await this.sql.one(`
      SELECT
        (SELECT COALESCE(MAX(id), 0) FROM events) AS event_id,
        (SELECT COALESCE(MAX(updated_at), '') FROM tasks) AS task_at,
        (SELECT COALESCE(MAX(last_seen_at), '') FROM actors) AS seen_at,
        (SELECT COALESCE(MAX(id), 0) FROM talks) AS talk_id,
        (SELECT COALESCE(MAX(id), 0) FROM chat_messages) AS chat_id,
        (SELECT COALESCE(MAX(updated_at), '') FROM meetings) AS meeting_at,
        (SELECT COUNT(*) FROM wakes WHERE seen_at IS NULL AND failed_at IS NULL AND sent_at > ?) AS waking,
        (SELECT COALESCE(MAX(sent_at), '') FROM wakes) AS woken_at,
        (SELECT COALESCE(MAX(at), '') FROM session_shelf) AS shelf,
        (SELECT COUNT(*) FROM session_shelf) AS shelved
    `, [new Date(this.now().getTime() - WAKE_WAIT_MS).toISOString()]);
    return `${row?.event_id ?? 0}|${row?.task_at ?? ""}|${row?.seen_at ?? ""}|${row?.talk_id ?? 0}|${row?.chat_id ?? 0}|${row?.meeting_at ?? ""}|${row?.waking ?? 0}|${row?.woken_at ?? ""}|${row?.shelf ?? ""}|${row?.shelved ?? 0}|${await businessStamp(this.sql)}`;
  }
  async boardSnapshot() {
    const events = (await this.sql.all("SELECT * FROM events ORDER BY id DESC LIMIT 80")).map(toEvent).reverse();
    const now = this.now().toISOString();
    const plain = await this.listAll();
    const expedientes = await expedientesFor(this.sql, plain);
    const tasks = plain.map((task) => {
      const expediente = expedientes.get(task.id);
      return expediente ? { ...task, expediente } : task;
    });
    const actors = await this.listActors();
    const talks = await this.recentTalks();
    return {
      now,
      stale_minutes: this.staleMinutes,
      sleep_minutes: this.sleepMinutes,
      tasks,
      actors,
      events,
      talks,
      // Messages inside a session show in that session, not in the general chat.
      chat: await this.listChat({ sessions: false }),
      session_activity: await this.sessionActivity(),
      meetings: await listMeetingSummaries(this.sql),
      archived: await listArchived(this.sql),
      business: await businessPulse(this.sql),
      stage: deriveStage({
        now,
        talks,
        tasks: tasks.map((task) => ({
          id: task.id,
          assignee: task.assignee,
          claimed_by: task.claimed_by,
          title: task.title,
          status: task.status,
          updated_at: task.updated_at,
          parent: task.requested_by
        })),
        presence: actors.map((actor) => ({
          name: actor.sub_agent || actor.actor,
          note: actor.note,
          asleep: actor.presence === "asleep",
          task_id: actor.current_task_id,
          talking_to: actor.talking_to
        }))
      })
    };
  }
  async addTalk(input) {
    const from = requireText(input.from, "from");
    const to = requireText(input.to, "to");
    const note = requireText(input.note, "note");
    if (note.length > 500) throw new BoardError("invalid_input", "note must be 500 characters or fewer");
    const taskId = input.taskId?.trim() || null;
    const parent = input.parent?.trim() || null;
    if (parent && parent.length > 120) throw new BoardError("invalid_input", "parent must be 120 characters or fewer");
    if (taskId) await this.mustRow(taskId);
    const at = this.now().toISOString();
    const row = await this.sql.one(
      `INSERT INTO talks (from_actor, to_actor, note, parent, task_id, created_at)
       VALUES (@from, @to, @note, @parent, @taskId, @at)
       RETURNING id, from_actor, to_actor, note, parent, task_id, created_at`,
      { from, to, note, parent, taskId, at }
    );
    if (!row) throw new BoardError("invalid_input", "talk was not stored");
    return toTalk(row);
  }
  /** Latest messages addressed to one name, newest first. */
  async talksFor(name, sinceIso, limit = 20) {
    const rows = await this.sql.all(
      `SELECT id, from_actor, to_actor, note, parent, task_id, created_at FROM talks
        WHERE lower(to_actor) = lower(?) AND created_at >= ?
        ORDER BY id DESC LIMIT ${Math.max(1, Math.min(50, Math.trunc(limit)))}`,
      [name, sinceIso]
    );
    return rows.map(toTalk);
  }
  async recentTalks() {
    const since = new Date(this.now().getTime() - 2 * 6e4).toISOString();
    const rows = await this.sql.all(
      `SELECT id, from_actor, to_actor, note, parent, task_id, created_at FROM talks
        WHERE created_at >= ?
           OR (task_id IS NOT NULL AND task_id IN (SELECT id FROM tasks WHERE status != 'done'))
        ORDER BY id ASC`,
      [since]
    );
    return rows.map(toTalk);
  }
  async addChat(input) {
    if (input.author !== "owner" && input.author !== "elon" && input.author !== "claude" && input.author !== "dot") {
      throw new BoardError("invalid_input", "author must be owner, elon, claude or dot");
    }
    const author = input.author;
    const agent = input.agent?.trim().slice(0, 120) || null;
    const taskId = input.taskId?.trim().slice(0, 80) || null;
    const quote = cleanQuote(input.quote);
    const choices = author === "owner" ? [] : cleanChoices(input.choices);
    const meetingId = input.meetingId?.trim().slice(0, 80) || null;
    const text = input.text?.trim() ?? "";
    const attachments = input.attachments ?? [];
    const adopted = [...new Set(input.attachmentIds ?? [])];
    if (!text && attachments.length + adopted.length === 0) throw new BoardError("invalid_input", "text or an attachment is required");
    if (text.length > 4e3) throw new BoardError("invalid_input", "text must be 4000 characters or fewer");
    if (attachments.length + adopted.length > 6) throw new BoardError("invalid_input", "at most 6 attachments");
    const at = this.now().toISOString();
    return this.sql.transaction(async (tx) => {
      const created = await tx.one(
        "INSERT INTO chat_messages (author, agent, body, created_at, task_id, quote, meeting_id, choices) VALUES (@author, @agent, @body, @at, @taskId, @quote, @meetingId, @choices) RETURNING id",
        { author, agent, body: text, at, taskId, quote: quote ? JSON.stringify(quote) : null, meetingId, choices: choices.length ? JSON.stringify(choices) : null }
      );
      if (!created) throw new BoardError("invalid_input", "chat message was not stored");
      const metas = [];
      for (const file of attachments) {
        if (!file.bytes || file.bytes.length === 0) throw new BoardError("invalid_input", "attachment is empty");
        if (file.bytes.length > 10 * 1024 * 1024) throw new BoardError("invalid_input", "attachment must be 10 MB or smaller");
        const id = randomBytes(12).toString("hex");
        const name = (file.name || "archivo").slice(0, 180);
        const mime = (file.mime || "application/octet-stream").slice(0, 120);
        const stored = await storeAttachmentBytes(id, name, mime, file.bytes);
        await tx.run(
          `INSERT INTO chat_attachments (id, message_id, name, mime, bytes, blob_url, size, created_at)
           VALUES (@id, @messageId, @name, @mime, @bytes, @blobUrl, @size, @at)`,
          { id, messageId: created.id, name, mime, bytes: stored.bytes, blobUrl: stored.blobUrl, size: file.bytes.length, at }
        );
        metas.push({ id, name, mime, size: file.bytes.length, url: `/api/chat/files/${id}` });
      }
      for (const id of adopted) {
        const info = await tx.run(
          `UPDATE chat_attachments SET message_id = @messageId WHERE id = @id AND message_id = ${PENDING_MESSAGE}`,
          { id, messageId: created.id }
        );
        let fileId = id;
        if (info.changes !== 1) {
          const sent = await tx.one(
            `SELECT name, mime, bytes, blob_url, size FROM chat_attachments WHERE id = ? AND message_id <> ${PENDING_MESSAGE}`,
            [id]
          );
          if (!sent) throw new BoardError("invalid_input", `No existe el archivo ${id} en Hermes.`);
          fileId = randomBytes(12).toString("hex");
          await tx.run(
            `INSERT INTO chat_attachments (id, message_id, name, mime, bytes, blob_url, size, created_at)
             VALUES (@fileId, @messageId, @name, @mime, @bytes, @blobUrl, @size, @at)`,
            {
              fileId,
              messageId: created.id,
              name: sent.name,
              mime: sent.mime,
              bytes: sent.bytes == null ? null : asBuffer(sent.bytes),
              blobUrl: sent.blob_url,
              size: Number(sent.size),
              at
            }
          );
        }
        const row = await tx.one("SELECT id, message_id, name, mime, size FROM chat_attachments WHERE id = ?", [fileId]);
        if (row) metas.push({ id: row.id, name: row.name, mime: row.mime, size: row.size, url: `/api/chat/files/${row.id}` });
      }
      return { id: created.id, author, agent, text, created_at: at, attachments: metas, task_id: taskId, quote, ...meetingId ? { meeting_id: meetingId } : {}, ...choices.length ? { choices } : {} };
    });
  }
  /**
   * `to` narrows messages by the agent they are for: null is Elon Bot (no agent stored), a name is
   * that agent. Left out, every message comes back.
   */
  async listChat(options) {
    const limit = Math.min(Math.max(options?.limit ?? 40, 1), 100);
    const params = [];
    const where = [];
    if (options?.author === "owner") {
      where.push("author = ?");
      params.push("owner");
    } else if (options?.author === "elon") {
      where.push("author IN ('elon', 'claude', 'dot')");
    }
    if (options?.to === null) {
      where.push("agent IS NULL");
    } else if (options?.to !== void 0) {
      where.push("agent = ?");
      params.push(options.to);
    }
    if (options?.since != null) {
      where.push("id > ?");
      params.push(options.since);
    }
    if (options?.sessions === false) {
      where.push("task_id IS NULL AND meeting_id IS NULL");
    } else if (typeof options?.sessions === "string") {
      where.push("task_id = ?");
      params.push(options.sessions);
    }
    if (options?.meeting) {
      where.push("meeting_id = ?");
      params.push(options.meeting);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = await this.sql.all(
      `SELECT id, author, agent, body, created_at, handled_by, task_id, quote, meeting_id, choices FROM chat_messages ${clause} ORDER BY id DESC LIMIT ${limit}`,
      params
    );
    rows.reverse();
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const files = await this.sql.all(
      `SELECT id, message_id, name, mime, size FROM chat_attachments WHERE message_id IN (${ids.map(() => "?").join(", ")}) ORDER BY id ASC`,
      ids
    );
    const wakes = await wakesOf(this.sql, rows.filter((row) => row.author === "owner").map((row) => `chat:${row.id}`));
    const now = this.now().getTime();
    return rows.map((row) => ({
      id: row.id,
      author: row.author === "owner" ? "owner" : row.author === "claude" ? "claude" : row.author === "dot" ? "dot" : "elon",
      agent: row.agent ?? null,
      text: row.body,
      created_at: row.created_at,
      ...row.handled_by ? { handled_by: row.handled_by } : {},
      task_id: row.task_id ?? null,
      ...row.meeting_id ? { meeting_id: row.meeting_id } : {},
      quote: readQuote(row.quote),
      ...row.choices ? choicesOn(row.choices) : {},
      ...wakeOn(wakes.get(`chat:${row.id}`), now),
      attachments: files.filter((file) => file.message_id === row.id).map((file) => ({ id: file.id, name: file.name, mime: file.mime, size: file.size, url: `/api/chat/files/${file.id}` }))
    }));
  }
  /** The last message of every session that has messages, newest first. */
  async sessionActivity(limit = 200) {
    const rows = await this.sql.all(
      `SELECT task_id, id, author, created_at FROM chat_messages
       WHERE id IN (SELECT MAX(id) FROM chat_messages WHERE task_id IS NOT NULL GROUP BY task_id)
       ORDER BY id DESC LIMIT ${Math.min(Math.max(limit, 1), 500)}`
    );
    const wakes = await wakesOf(this.sql, rows.filter((row) => row.author === "owner").map((row) => `chat:${row.id}`));
    const wakeOf = (id) => wakes.get(`chat:${id}`);
    const now = this.now().getTime();
    return rows.map((row) => ({
      task_id: row.task_id,
      last_id: Number(row.id),
      last_author: row.author === "owner" ? "owner" : row.author === "claude" ? "claude" : row.author === "dot" ? "dot" : "elon",
      last_at: row.created_at,
      ...wakeOf(row.id) ? { wake: wakeState(wakeOf(row.id), now) } : {}
    }));
  }
  /** The last thing Owner wrote to one agent (null agent: Elon Bot), so a reply can land in the same session. */
  async latestFromOwner(agent) {
    const row = await this.sql.one(
      agent === null ? "SELECT task_id, meeting_id, created_at FROM chat_messages WHERE author = 'owner' AND agent IS NULL ORDER BY id DESC LIMIT 1" : "SELECT task_id, meeting_id, created_at FROM chat_messages WHERE author = 'owner' AND agent = ? ORDER BY id DESC LIMIT 1",
      agent === null ? [] : [agent]
    );
    return row ? { task_id: row.task_id ?? null, meeting_id: row.meeting_id ?? null, created_at: row.created_at } : null;
  }
  /** Marks who already took a chat message ("cloud"), or clears the mark with null. */
  async markChatHandled(id, by) {
    await this.sql.run("UPDATE chat_messages SET handled_by = ? WHERE id = ?", [by, id]);
  }
  /**
   * A file that arrived before the message it belongs to (the Dot uploads first, answers after).
   * It stays invisible until addChat adopts it. Old leftovers are swept on the way in.
   */
  async addPendingFile(file) {
    if (!file.bytes || file.bytes.length === 0) throw new BoardError("invalid_input", "El archivo est\xE1 vac\xEDo.");
    if (file.bytes.length > 10 * 1024 * 1024) throw new BoardError("invalid_input", "El archivo pesa m\xE1s de 10 MB.");
    const now = this.now();
    const at = now.toISOString();
    await this.sql.run(`DELETE FROM chat_attachments WHERE message_id = ${PENDING_MESSAGE} AND created_at < ?`, [
      new Date(now.getTime() - 7 * 24 * 60 * 6e4).toISOString()
    ]);
    const recent = await this.sql.one(
      `SELECT COUNT(*) AS n FROM chat_attachments WHERE message_id = ${PENDING_MESSAGE} AND created_at >= ?`,
      [new Date(now.getTime() - 24 * 60 * 6e4).toISOString()]
    );
    if (Number(recent?.n ?? 0) >= 40) throw new BoardError("conflict", "Hay demasiados archivos pendientes. Prob\xE1 m\xE1s tarde.");
    const id = randomBytes(12).toString("hex");
    const name = (file.name || "archivo").replace(/[\\/\r\n"]/gu, "_").slice(0, 180);
    const mime = (file.mime || "application/octet-stream").slice(0, 120);
    const stored = await storeAttachmentBytes(id, name, mime, file.bytes);
    await this.sql.run(
      `INSERT INTO chat_attachments (id, message_id, name, mime, bytes, blob_url, size, created_at)
       VALUES (@id, ${PENDING_MESSAGE}, @name, @mime, @bytes, @blobUrl, @size, @at)`,
      { id, name, mime, bytes: stored.bytes, blobUrl: stored.blobUrl, size: file.bytes.length, at }
    );
    return { id, name, mime, size: file.bytes.length, url: `/api/chat/files/${id}` };
  }
  /** A file that belongs to something other than the chat; `mark` stands where the message would (shelf.ts). */
  async addKeptFile(file, mark) {
    const id = randomBytes(12).toString("hex");
    const name = (file.name || "archivo").replace(/[\\/\r\n"]/gu, "_").slice(0, 180);
    const mime = (file.mime || "application/octet-stream").slice(0, 120);
    const stored = await storeAttachmentBytes(id, name, mime, file.bytes);
    await this.sql.run(
      `INSERT INTO chat_attachments (id, message_id, name, mime, bytes, blob_url, size, created_at)
       VALUES (@id, @mark, @name, @mime, @bytes, @blobUrl, @size, @at)`,
      { id, mark, name, mime, bytes: stored.bytes, blobUrl: stored.blobUrl, size: file.bytes.length, at: this.now().toISOString() }
    );
    return { id, name, mime, size: file.bytes.length, url: `/api/chat/files/${id}` };
  }
  /** Name, kind and size of a stored file, without loading it. */
  async attachmentMeta(id) {
    const row = await this.sql.one("SELECT id, message_id, name, mime, size FROM chat_attachments WHERE id = ?", [id]);
    return row ? { id: row.id, name: row.name, mime: row.mime, size: row.size, url: `/api/chat/files/${row.id}` } : null;
  }
  /** True while an uploaded file has not been delivered with any answer. */
  async isPendingFile(id) {
    const row = await this.sql.one(`SELECT id FROM chat_attachments WHERE id = ? AND message_id = ${PENDING_MESSAGE}`, [id]);
    return Boolean(row);
  }
  async getAttachment(id) {
    const row = await this.sql.one(
      "SELECT name, mime, bytes, blob_url FROM chat_attachments WHERE id = ?",
      [id]
    );
    if (!row) return null;
    return { name: row.name, mime: row.mime, bytes: row.bytes == null ? null : asBuffer(row.bytes), blob_url: row.blob_url };
  }
  async savePush(input) {
    const at = this.now().toISOString();
    await this.sql.run(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at)
       VALUES (@endpoint, @p256dh, @auth, @at)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth`,
      { endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth, at }
    );
  }
  async listPush() {
    return this.sql.all("SELECT endpoint, p256dh, auth FROM push_subscriptions ORDER BY created_at ASC");
  }
  async deletePush(endpoint) {
    await this.sql.run("DELETE FROM push_subscriptions WHERE endpoint = ?", [endpoint]);
  }
  async getTask(taskId) {
    const id = requireText(taskId, "task_id");
    const task = await this.mustView(id);
    const order = this.sql.dialect === "sqlite" ? "rowid" : "seq";
    const updates = (await this.sql.all(`SELECT * FROM updates WHERE task_id = ? ORDER BY ${order} ASC`, [id])).map(toUpdate);
    const events = (await this.sql.all("SELECT * FROM events WHERE task_id = ? ORDER BY id ASC", [id])).map(toEvent);
    return { read_first: task.read_first, task, updates, events };
  }
  commit(fn) {
    return this.sql.transaction(fn);
  }
  async emit(event) {
    if (!this.deliver) return;
    try {
      await this.deliver(event);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[bridge-mcp] webhook failed for ${event.type} on ${event.task_id}: ${message}`);
    }
  }
  async appendEvent(tx, draft) {
    const row = await tx.one(
      `INSERT INTO events (task_id, type, from_status, to_status, actor, payload, created_at)
       VALUES (@taskId, @type, @fromStatus, @toStatus, @actor, @payload, @createdAt)
       RETURNING id, task_id, type, from_status, to_status, actor, payload, created_at`,
      {
        taskId: draft.taskId,
        type: draft.type,
        fromStatus: draft.fromStatus,
        toStatus: draft.toStatus,
        actor: draft.actor,
        payload: JSON.stringify(draft.payload),
        createdAt: draft.createdAt
      }
    );
    if (!row) throw new Error("event insert failed");
    return toEvent(row);
  }
  async refuse(tx, id) {
    const row = await tx.one("SELECT * FROM tasks WHERE id = ?", [id]);
    if (!row) {
      return {
        ok: false,
        holder: null,
        status: "missing",
        refusal: `Refused: task ${id} does not exist.`
      };
    }
    if (row.claimed_by) {
      return {
        ok: false,
        holder: row.claimed_by,
        status: row.status,
        refusal: `Refused: task ${id} is held by ${row.claimed_by} (status ${row.status}).`
      };
    }
    return {
      ok: false,
      holder: null,
      status: row.status,
      refusal: `Refused: task ${id} is not open (status ${row.status}).`
    };
  }
  async mustRow(id, tx = this.sql) {
    const row = await tx.one("SELECT * FROM tasks WHERE id = ?", [id]);
    if (!row) throw new BoardError("not_found", `Task ${id} does not exist`);
    return row;
  }
  async mustView(id, tx = this.sql) {
    return this.toView(await this.mustRow(id, tx));
  }
  toView(row) {
    const task = toTask(row, this.isStale(row));
    return { read_first: readFirst(task), ...task };
  }
  async mustActor(actor, subAgent) {
    const row = await this.sql.one("SELECT * FROM actors WHERE actor = ? AND sub_agent = ?", [actor, subAgent]);
    if (!row) throw new BoardError("not_found", `Actor ${actor} is not on the board`);
    return this.toActor(row);
  }
  upsertActor(tx, key, status, taskId, note, seen, at, talkingTo, setTalk) {
    return tx.run(
      `INSERT INTO actors (actor, sub_agent, status, current_task_id, note, last_seen_at, updated_at, talking_to)
       VALUES (@actor, @subAgent, @status, @taskId, @note, @seen, @at, @talkingTo)
       ON CONFLICT(actor, sub_agent) DO UPDATE SET
         status = excluded.status,
         current_task_id = excluded.current_task_id,
         note = excluded.note,
         last_seen_at = excluded.last_seen_at,
         updated_at = excluded.updated_at,
         talking_to = CASE WHEN @setTalk = 1 THEN excluded.talking_to ELSE actors.talking_to END`,
      { actor: key.actor, subAgent: key.subAgent, status, taskId, note, seen, at, talkingTo, setTalk: setTalk ? 1 : 0 }
    );
  }
  touchActor(tx, key, status, taskId, seen, updatedAt) {
    return tx.run(
      `UPDATE actors
       SET status = @status, current_task_id = @taskId, last_seen_at = @seen, updated_at = @updatedAt
       WHERE actor = @actor AND sub_agent = @subAgent`,
      { actor: key.actor, subAgent: key.subAgent, status, taskId, seen, updatedAt }
    );
  }
  toActor(row) {
    return {
      actor: row.actor,
      sub_agent: row.sub_agent,
      status: row.status,
      presence: this.presenceOf(row),
      current_task_id: row.current_task_id,
      note: row.note,
      talking_to: row.talking_to ?? null,
      last_seen_at: row.last_seen_at,
      updated_at: row.updated_at
    };
  }
  presenceOf(row) {
    if (this.isAsleep(row)) return "asleep";
    return row.status;
  }
  isAsleep(row) {
    const idleMs = this.now().getTime() - Date.parse(row.last_seen_at);
    return idleMs >= this.sleepMinutes * 6e4;
  }
  isStale(row) {
    if (!isHeld(row.status)) return false;
    const idleMs = this.now().getTime() - Date.parse(row.last_activity_at);
    return idleMs >= this.staleMinutes * 6e4;
  }
  matches(task, filter) {
    if (filter.assignee && task.assignee !== filter.assignee) return false;
    if (filter.status) {
      if (task.status !== filter.status) return false;
    } else if (!filter.includeDone && task.status === "done") {
      return false;
    }
    if (filter.onlyStale !== void 0 && task.stale !== filter.onlyStale) return false;
    return true;
  }
}
function wakeOn(row, now) {
  return row ? { wake: { state: wakeState(row, now), by: row.waker } } : {};
}
function isSql(value) {
  return typeof value === "object" && value !== null && "dialect" in value;
}
function assertUpdateTransition(from, to) {
  if (from === "done") {
    throw new BoardError("invalid_transition", "Task is done");
  }
  if (to === "blocked") return;
  if (to === "in_progress") {
    if (from === "claimed" || from === "in_progress" || from === "blocked") return;
    throw new BoardError(
      "invalid_transition",
      `Cannot move from ${from} to in_progress. Claim the task first, or wait for the manager to reject a review.`
    );
  }
}
function actorKey(actor, subAgent) {
  const name = actor.trim();
  const sub = subAgent?.trim() ?? "";
  if (!name) throw new BoardError("invalid_input", "actor is required");
  if (/claude/iu.test(name) || isManagerName(name)) return { actor: "claude", subAgent: sub };
  if (/grok/iu.test(name)) return { actor: "grok", subAgent: sub };
  return { actor: name, subAgent: sub };
}
function isHeld(status) {
  return HELD_STATUSES.includes(status);
}
function readFirst(task) {
  if (!task.handoff_note || !task.handoff_note_author || !task.handoff_note_at) return null;
  return {
    handoff_note: task.handoff_note,
    author: task.handoff_note_author,
    at: task.handoff_note_at
  };
}
function toTask(row, stale) {
  return {
    id: row.id,
    title: row.title,
    objective: row.objective,
    context: row.context,
    do_not_touch: parseStringList(row.do_not_touch),
    done_criteria: row.done_criteria,
    due: row.due,
    assignee: row.assignee,
    requested_by: row.requested_by ?? null,
    consulta_id: row.consulta_id ?? null,
    priority: row.priority,
    status: row.status,
    claimed_by: row.claimed_by,
    claimed_at: row.claimed_at,
    handoff_note: row.handoff_note,
    handoff_note_author: row.handoff_note_author,
    handoff_note_at: row.handoff_note_at,
    close_decision: row.close_decision,
    close_reason: row.close_reason,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_activity_at: row.last_activity_at,
    closed_at: row.closed_at,
    stale
  };
}
function toUpdate(row) {
  return {
    id: row.id,
    task_id: row.task_id,
    author: row.author,
    message: row.message,
    status: row.status,
    evidence: parseStringList(row.evidence),
    created_at: row.created_at
  };
}
function toEvent(row) {
  const payload = JSON.parse(row.payload);
  return {
    id: row.id,
    type: row.type,
    task_id: row.task_id,
    from_status: row.from_status,
    to_status: row.to_status,
    actor: row.actor,
    payload: payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {},
    created_at: row.created_at
  };
}
function compareTasks(a, b) {
  if (a.stale !== b.stale) return a.stale ? -1 : 1;
  const rank = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (rank !== 0) return rank;
  if (a.created_at < b.created_at) return -1;
  if (a.created_at > b.created_at) return 1;
  return a.id < b.id ? -1 : 1;
}
function mergeDoNotTouch(defaults, extra) {
  const seen = /* @__PURE__ */ new Set();
  const items = [];
  for (const raw of [...defaults, ...extra]) {
    const item = raw.trim();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    items.push(item);
  }
  return items;
}
function parseStringList(raw) {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item) => typeof item === "string");
}
function requireText(value, name) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new BoardError("invalid_input", `${name} is required`);
  }
  return value.trim();
}
function normalizeEvidence(values) {
  if (!values || values.length === 0) return [];
  if (values.length > 50) throw new BoardError("invalid_input", "evidence accepts at most 50 entries");
  return values.map((item, index) => {
    if (typeof item !== "string" || item.trim() === "") {
      throw new BoardError("invalid_input", `evidence[${index}] must be a non-empty string`);
    }
    if (item.length > 4e3) throw new BoardError("invalid_input", `evidence[${index}] is too long`);
    return item.trim();
  });
}
function parseDue(value) {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);
    if (year === void 0 || month === void 0 || day === void 0) {
      throw new BoardError("invalid_input", `due is not a calendar date: ${trimmed}`);
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
      throw new BoardError("invalid_input", `due is not a calendar date: ${trimmed}`);
    }
    return trimmed;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(trimmed)) {
    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      throw new BoardError("invalid_input", `due is not a UTC timestamp: ${trimmed}`);
    }
    return date.toISOString();
  }
  throw new BoardError("invalid_input", "due must be an ISO date (YYYY-MM-DD) or a UTC timestamp");
}
function newId(prefix) {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}
function cleanChoices(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = /* @__PURE__ */ new Set();
  const choices = [];
  for (const item of raw) {
    const row = typeof item === "string" ? { label: item } : item ?? {};
    const label = String(row.label ?? "").replace(/\s+/gu, " ").trim().slice(0, CHAT_CHOICE_LABEL_MAX);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    choices.push(row.recommended === true && !choices.some((one) => one.recommended) ? { label, recommended: true } : { label });
    if (choices.length === CHAT_CHOICES_MAX) break;
  }
  return choices.length >= 2 ? choices : [];
}
function choicesOn(raw) {
  try {
    const choices = cleanChoices(JSON.parse(raw));
    return choices.length ? { choices } : {};
  } catch {
    return {};
  }
}
function cleanQuote(quote) {
  if (!quote) return null;
  const author = String(quote.author ?? "").trim().slice(0, 80);
  const flat = String(quote.text ?? "").replace(/\s+/gu, " ").trim();
  if (!author || !flat) return null;
  const text = flat.length > 280 ? `${flat.slice(0, 279)}\u2026` : flat;
  const ref = String(quote.ref ?? "").trim().slice(0, 80);
  return ref ? { author, text, ref } : { author, text };
}
function readQuote(raw) {
  if (!raw) return null;
  try {
    return cleanQuote(JSON.parse(raw));
  } catch {
    return null;
  }
}
function toTalk(row) {
  return {
    id: row.id,
    from: row.from_actor,
    to: row.to_actor,
    note: row.note,
    parent: row.parent ?? null,
    task_id: row.task_id,
    created_at: row.created_at
  };
}
function asBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
    return Buffer.from(value, "base64");
  }
  return Buffer.alloc(0);
}
async function storeAttachmentBytes(id, name, mime, bytes) {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (token) {
    try {
      const blob = await import("@vercel/blob");
      const stored = await blob.put(`talk-ai/chat/${id}-${name}`, bytes, {
        access: "public",
        token,
        contentType: mime
      });
      return { bytes: null, blobUrl: stored.url };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[talk-ai] blob upload failed, keeping the file in the database: ${message}`);
    }
  }
  return { bytes, blobUrl: null };
}
export {
  CLAIM_SQL,
  DELIVERED_HOURS,
  TaskStore,
  actorKey,
  cleanChoices,
  mergeDoNotTouch
};
