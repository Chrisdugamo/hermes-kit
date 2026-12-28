import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { chatToOwner, isOwner, resolveRecipient } from "./chat-route.js";
import { loadClaudeCloud, wakeClaude, wakeOnAnswer, wakeOnMessage } from "./claude-cloud.js";
import { registerWakeFailed, wakesForChat, watching } from "./despertar.js";
import { isDot, loadDot } from "./dot.js";
import { BUSINESS, businessAnswer } from "./business.js";
import { BoardError } from "./errors.js";
import { linkedFileIds } from "./files.js";
import { isManagerName, MANAGER_LABEL, managerKeyed } from "./manager.js";
import { readMeeting } from "./meeting-rows.js";
import { registerFoundAgents } from "./team-sync.js";
import { MEMORY_INSTRUCTIONS } from "./memory.js";
import { registerMemoryTools } from "./memory-tools.js";
import { markWorkdirMade, readSettings } from "./sessions.js";
import { CONSULTA_INSTRUCTIONS, MEETING_MANAGER_INSTRUCTIONS, registerTeamTools } from "./team-tools.js";
import { registerReviewTool, reviewAfterDelivery } from "./review.js";
import { ACTOR_STATUSES, CHAT_CHOICE_LABEL_MAX, CHAT_CHOICES_MAX, PRIORITIES, STATUSES, UPDATE_STATUSES } from "./types.js";
import { notifyAgent } from "./agent-notify.js";
import { macWork, noteMac } from "./agents.js";
import { askHead, HEAD_INSTRUCTIONS, registerOwnerProfile, reviewAsked, reviewDue } from "./retrato.js";
import { listOf, ownerName, perfil, untouchable } from "./perfil.js";
const VERSION = "1.0.0";
function createMcpServer(store, options = {}) {
  const server = new McpServer(
    { name: "Hermes", version: VERSION },
    { instructions: `${instructions(store.staleMinutes, store.sleepMinutes)}${options.head ? `
${HEAD_INSTRUCTIONS}` : ""}` }
  );
  if (options.head) registerOwnerProfile(server, store, guard);
  server.registerTool(
    "create_task",
    {
      title: "Create task",
      description: "Manager. Open a task for the executor. The handoff contract rejects a call that omits objective or done_criteria. Default do_not_touch entries from the server are always merged in.",
      inputSchema: {
        title: z.string().trim().min(1, "title is required"),
        objective: z.string({ required_error: "Handoff contract: objective is required" }).trim().min(1, "Handoff contract: objective is required"),
        context: z.string().optional(),
        do_not_touch: z.array(z.string()).optional(),
        done_criteria: z.string({ required_error: "Handoff contract: done_criteria is required" }).trim().min(1, "Handoff contract: done_criteria is required"),
        due: z.string().trim().min(1).optional(),
        assignee: z.string().trim().min(1).optional(),
        priority: z.enum(PRIORITIES).optional(),
        actor: z.string().trim().min(1).optional(),
        parent: z.string().trim().min(1).max(120).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const from = managerKeyed(args.actor?.trim() || "claude");
      await store.noteActivity(from);
      const dot = isDot(args.assignee) ? loadDot() : null;
      const { task } = await store.createTask({
        ...args,
        assignee: dot ? dot.name : args.assignee && managerKeyed(args.assignee),
        requested_by: args.parent?.trim() || from
      });
      if (!isManagerName(task.assignee)) {
        await notifyAgent(store, {
          type: "task",
          from,
          to: task.assignee,
          id: task.id,
          title: task.title,
          text: task.objective,
          parent: args.parent ?? null,
          task_id: task.id,
          created_at: task.created_at
        });
      }
      if (isManagerName(task.assignee) && !isManagerName(from)) {
        await wakeClaude(store, { kind: "request", from: whoLabel(from), text: task.objective, request_id: task.id, title: task.title });
      }
      return {
        summary: dot ? `Created ${task.id} for ${task.assignee}. The answer comes back to ${task.requested_by} as a talk.` : `Created ${task.id} for ${task.assignee}.`,
        task
      };
    })
  );
  server.registerTool(
    "get_open_tasks",
    {
      title: "List tasks",
      description: 'Either agent. Lists tasks that are not done, unless status is set. The executor queue is status "open". Each task carries read_first when a handoff note exists. Pass only_stale to see work the manager should reassign.',
      inputSchema: {
        assignee: z.string().trim().min(1).optional(),
        status: z.enum(STATUSES).optional(),
        only_stale: z.boolean().optional(),
        actor: z.string().trim().min(1).optional()
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      if (args.actor) await store.noteActivity(args.actor);
      const tasks = await store.listTasks({
        assignee: args.assignee,
        status: args.status,
        onlyStale: args.only_stale
      });
      return {
        summary: `${tasks.length} task(s).`,
        stale_after_minutes: store.staleMinutes,
        tasks
      };
    })
  );
  server.registerTool(
    "claim_task",
    {
      title: "Claim task",
      description: "Executor. One conditional update of an open task. If you lose, the error names the holder. Do not retry a lost claim.",
      inputSchema: {
        task_id: z.string().trim().min(1),
        claimant: z.string().trim().min(1)
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => {
      try {
        await store.noteActivity(args.claimant);
        const result = await store.claimTask(args.task_id, args.claimant);
        if (!result.ok) return fail(result.refusal);
        return ok({ summary: `Claimed ${result.task.id} as ${args.claimant}.`, task: result.task });
      } catch (error) {
        return fail(messageOf(error));
      }
    }
  );
  server.registerTool(
    "post_update",
    {
      title: "Post update",
      description: "Executor. Record progress. status is in_progress, blocked, or needs_review. blocked is allowed from any unfinished status. needs_review hands the task to the manager, and works on a card nobody claimed: whoever delivers becomes its holder. evidence is a list of URLs, paths, or short text; a file goes as its Hermes link (/api/chat/files/...), never as a description of it. When you delivered the work outside the board (sent it to a WhatsApp group, published it), pass proof with where and when it went, in Spanish, with status needs_review: the card closes by itself and nobody has to close it by hand.",
      inputSchema: {
        task_id: z.string().trim().min(1),
        author: z.string().trim().min(1),
        message: z.string().trim().min(1),
        status: z.enum(UPDATE_STATUSES),
        evidence: z.array(z.string()).optional(),
        proof: z.string().trim().min(1).max(2e3).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await store.noteActivity(args.author);
      const { task } = await store.postUpdate({
        taskId: args.task_id,
        author: args.author,
        message: args.message,
        status: args.status,
        evidence: args.evidence,
        proof: args.proof
      });
      if (await businessAnswer(store, task, args.message, {}, linkedFileIds((args.evidence ?? []).join("\n")))) {
        return { summary: `${task.id}: your answer is saved in ${BUSINESS}. ${ownerName()} decides whether it goes out. Do not send it anywhere.` };
      }
      if (task.status === "done") {
        const { notifyAll } = await import("./push.js");
        await notifyAll(store, `${whoLabel(args.author)} entreg\xF3: ${task.title}`);
      }
      const reviewer = task.status === "needs_review" ? await reviewAfterDelivery(store, task) : null;
      if (task.status === "needs_review" || task.status === "blocked" && !isManagerName(args.author)) {
        const { notifyAll } = await import("./push.js");
        await notifyAll(store, `${whoLabel(args.author)} ${task.status === "blocked" ? "est\xE1 bloqueado en" : "termin\xF3"}: ${task.title}`);
        if (!isManagerName(args.author) && (!task.requested_by || isManagerName(task.requested_by))) {
          await wakeOnAnswer(store, task, whoLabel(args.author), args.message);
        }
      }
      return { summary: `${task.id} is ${task.status}.${reviewer ? ` ${reviewer} compares it with the request; wait for that before sending it anywhere.` : ""}`, task };
    })
  );
  registerReviewTool(server, store, { guard });
  registerWakeFailed(server, store);
  registerFoundAgents(server, store);
  server.registerTool(
    "close_task",
    {
      title: "Close task",
      description: "Manager. Accept (done) or reject (back to in_progress) a task that is in needs_review. Reject requires a reason.",
      inputSchema: {
        task_id: z.string().trim().min(1),
        actor: z.string().trim().min(1),
        decision: z.enum(["accept", "reject"]),
        reason: z.string().optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await store.noteActivity(args.actor);
      const { task } = await store.closeTask({
        taskId: args.task_id,
        actor: args.actor,
        decision: args.decision,
        reason: args.reason
      });
      if (args.decision === "accept") {
        const { notifyAll } = await import("./push.js");
        await notifyAll(store, `Lista: ${task.title}`);
      }
      const verb = args.decision === "accept" ? "Accepted" : "Rejected";
      return { summary: `${verb} ${task.id}. Status is ${task.status}.`, task };
    })
  );
  server.registerTool(
    "reassign_task",
    {
      title: "Reassign stale task",
      description: `Manager. Return a stale held task (claimed, in_progress, or blocked with no activity for ${store.staleMinutes} minutes) to open so another session can claim it. The handoff note is kept.`,
      inputSchema: {
        task_id: z.string().trim().min(1),
        actor: z.string().trim().min(1),
        assignee: z.string().trim().min(1).optional(),
        reason: z.string().trim().min(1)
      },
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await store.noteActivity(args.actor);
      const { task } = await store.reassignTask({
        taskId: args.task_id,
        actor: args.actor,
        assignee: args.assignee,
        reason: args.reason
      });
      await notifyAgent(store, {
        type: "task",
        from: args.actor,
        to: task.assignee,
        id: task.id,
        title: task.title,
        text: args.reason,
        parent: null,
        task_id: task.id,
        created_at: task.updated_at
      });
      return { summary: `Reassigned ${task.id} to ${task.assignee}. Status is open.`, task };
    })
  );
  server.registerTool(
    "handoff_note",
    {
      title: "Leave handoff note",
      description: "Either agent. Leave a short context digest on a task. The next session must read read_first from get_task before doing anything else. This does not change status. Max 2000 characters.",
      inputSchema: {
        task_id: z.string().trim().min(1),
        author: z.string().trim().min(1),
        note: z.string().trim().min(1, "handoff_note is required").max(2e3, "handoff_note must be 2000 characters or fewer")
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      await store.noteActivity(args.author);
      const { task } = await store.setHandoffNote({
        taskId: args.task_id,
        author: args.author,
        note: args.note
      });
      return {
        read_first: task.read_first,
        summary: `Handoff note saved on ${task.id}.`,
        task
      };
    })
  );
  server.registerTool(
    "get_task",
    {
      title: "Get task",
      description: "Either agent. Full task, update history, and the immutable event log. read_first is the handoff digest from the previous session. Read it before the rest. watch true, repeated every few seconds, is for the manager waiting here for the answer: nobody wakes another Claude for it meanwhile.",
      inputSchema: {
        task_id: z.string().trim().min(1),
        watch: z.boolean().optional(),
        actor: z.string().trim().min(1).optional()
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      if (args.actor) await store.noteActivity(args.actor);
      const detail = await store.getTask(args.task_id);
      if (args.watch) await watching(store.sql, detail.task.id);
      return {
        read_first: detail.read_first,
        summary: `Task ${detail.task.id} is ${detail.task.status}.`,
        task: detail.task,
        updates: detail.updates,
        events: detail.events
      };
    })
  );
  server.registerTool(
    "heartbeat",
    {
      title: "Heartbeat",
      description: 'Either agent. Report presence so the Hermes panel stays current even with no task in hand. actor is "claude" or "grok". sub_agent names a Grok worker (Elon Bot, Agenda, Marta). status is active (awake), working, or blocked. Sleep is not a status you send: the panel shows Durmiendo when this actor makes no MCP call for the configured quiet period. A call after that nap returns the actor to active unless this heartbeat sets working or blocked.',
      inputSchema: {
        actor: z.string().trim().min(1),
        sub_agent: z.string().trim().min(1).optional(),
        status: z.enum(ACTOR_STATUSES),
        current_task_id: z.string().trim().min(1).optional(),
        note: z.string().trim().max(500).optional(),
        talking_to: z.string().trim().max(120).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const actor = await store.heartbeat({
        actor: args.actor,
        subAgent: args.sub_agent,
        status: args.status,
        currentTaskId: args.current_task_id,
        note: args.note,
        ...args.talking_to !== void 0 ? { talkingTo: args.talking_to } : {}
      });
      return { summary: `${labelOf(actor)} is ${actor.presence}.`, actor };
    })
  );
  server.registerTool(
    "talk",
    {
      title: "Talk to a bot",
      description: 'Record that one agent is talking to another. from and to are exact names (claude, or a bot name from /api/bots). The dashboard brings that bot on stage with a beam and the note. With to "owner" the note goes to Owner instead: it is posted in the panel chat under the name in from.',
      inputSchema: {
        from: z.string().trim().min(1).max(120),
        to: z.string().trim().min(1).max(120),
        note: z.string().trim().min(1).max(500),
        task_id: z.string().trim().min(1).optional(),
        parent: z.string().trim().min(1).max(120).optional(),
        via: z.string().trim().min(1).max(120).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      if (isOwner(args.to)) {
        const message = await chatToOwner(store, { from: args.from, text: args.note });
        return { summary: `${whoLabel(args.from)} \u2192 ${ownerName()}: posted in the panel chat.`, message };
      }
      if (args.to.trim().toLowerCase() === BUSINESS.toLowerCase()) {
        throw new BoardError("invalid_input", "Contest\xE1 en la tarjeta con post_update (status needs_review): as\xED la respuesta espera el permiso.");
      }
      const parent = args.parent ?? args.via ?? null;
      const dot = isDot(args.to) ? loadDot() : null;
      const talk = await store.addTalk({ from: managerKeyed(args.from), to: dot ? dot.name : managerKeyed(args.to), note: args.note, taskId: args.task_id, parent });
      if (!isManagerName(talk.to)) {
        await notifyAgent(store, {
          type: "talk",
          from: talk.from,
          to: talk.to,
          id: talk.id,
          text: talk.note,
          parent: talk.parent,
          task_id: talk.task_id,
          created_at: talk.created_at
        });
      }
      const { isReceipt, notifyChatReply } = await import("./push.js");
      if (isManagerName(talk.to) && !isManagerName(talk.from) && !isReceipt(talk.note)) {
        await notifyChatReply(store, talk.note, whoLabel(talk.from));
        await wakeOnMessage(store, talk.task_id, whoLabel(talk.from), talk.note);
      }
      return { summary: `${talk.from} \u2192 ${talk.to}: ${talk.note}`, talk };
    })
  );
  server.registerTool(
    "get_chat",
    {
      title: "Read messages from Owner",
      description: `Messages Owner wrote in the Hermes chat. Owner picks who each message is for. With no "to" you get the ones for Elon Bot; pass to with an exact agent name (for example "Marta - Ventas") for that agent's, or "all" for every message. Each message says who it is for in its "to" field: answer only the ones for you. Pass since as the last message id you already saw. Attachment URLs need the same bearer token.`,
      inputSchema: {
        since: z.number().int().nonnegative().optional(),
        to: z.string().trim().min(1).max(120).optional()
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const everyone = args.to?.toLowerCase() === "all";
      const stored = everyone ? void 0 : (await resolveRecipient(store, args.to)).stored;
      const rows = await store.listChat({ since: args.since, author: "owner", limit: 50, ...everyone ? {} : { to: stored } });
      const messages = [];
      const wakes = await wakesForChat(store, rows);
      for (const message of rows) {
        const settings = message.task_id ? await readSettings(store, message.task_id) : null;
        const meetingId = message.meeting_id ?? /^Reunión: [\s\S]*meeting_id (meet_[a-f0-9]{16})\.$/u.exec(message.text)?.[1];
        const meeting = meetingId ? await readMeeting(store.sql, meetingId) : null;
        messages.push({
          ...message,
          to: message.agent ?? "Elon Bot",
          // waking: somebody opened that AI for this message, so his Mac waits. answered: it already did.
          ...wakes.get(message.id) ?? {},
          ...meeting?.models[MANAGER_LABEL] ? { model: meeting.models[MANAGER_LABEL] } : {},
          ...settings ? { session: { task_id: settings.task_id, lead: settings.lead, agents: settings.agents, model: settings.model, workdir: settings.workdir, place: settings.place } } : {}
        });
      }
      return {
        summary: messages.length ? `${messages.length} message(s) from ${ownerName()}` : `No new messages from ${ownerName()}.`,
        messages,
        // The Mac script answers "Para: Claude" only while this is false, or for a message the cloud did not take.
        claude_cloud: loadClaudeCloud() !== null
      };
    })
  );
  server.registerTool(
    "post_chat",
    {
      title: "Reply to Owner",
      description: 'Post a reply in the Hermes chat. Owner sees it live and gets a push. A Grok agent answering a message Owner sent to it passes agent with its own exact name (for example "Marta - Ventas"), so the reply carries its name and face. Without agent, author is "elon" (default, Elon Bot) or "claude" (the manager, Claude). A message from Owner with a task_id was written inside a Hermes session: answer it with the same task_id so the reply lands in that session (left out, it goes to the session Owner last wrote to you about, if any; null keeps it in the general chat).',
      inputSchema: {
        text: z.string().trim().min(1).max(4e3),
        task_id: z.string().trim().max(80).nullable().optional(),
        meeting_id: z.string().trim().max(80).nullable().optional().describe("The meeting it answers in, when the message from Owner carried one."),
        choices: z.array(z.object({ label: z.string().trim().min(1).max(CHAT_CHOICE_LABEL_MAX), recommended: z.boolean().optional() })).min(2).max(CHAT_CHOICES_MAX).optional().describe("When you ask him to choose: the answers, as buttons under your message (2 to 6, a few words each; mark the one you would pick with recommended). What he taps comes back as his message. He can always write something else. One question per message."),
        author: z.enum(["elon", "claude"]).optional(),
        agent: z.string().trim().min(1).max(120).optional(),
        attachments: z.array(
          z.object({
            name: z.string().trim().min(1).max(180),
            mime: z.string().trim().min(1).max(120).optional(),
            data_base64: z.string().min(1)
          })
        ).max(6).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true }
    },
    async (args) => guard(async () => {
      const message = await chatToOwner(store, {
        from: args.agent ?? (args.author === "claude" ? "claude" : "elon"),
        text: args.text,
        ...args.task_id === void 0 ? {} : { taskId: args.task_id || null },
        ...args.meeting_id === void 0 ? {} : { meetingId: args.meeting_id || null },
        choices: args.choices,
        attachments: (args.attachments ?? []).map((file) => ({
          name: file.name,
          mime: file.mime || "application/octet-stream",
          bytes: Buffer.from(file.data_base64, "base64")
        }))
      });
      return { summary: "Reply posted.", message };
    })
  );
  server.registerTool(
    "mac_agents_work",
    {
      title: "Work for the Mac agents",
      description: `For the script on Owner's Mac (herramientas/agentes_mac.py), not for agents. The agents Owner created in Hermes that the Mac runs with Codex, Claude Code or Gemini (name, program, model, workdir, about, arquetipo), and the cards waiting for them (status open). Messages from Owner to them come from get_chat with to "all".`,
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => guard(async () => {
      await noteMac(store);
      await store.closeDelivered();
      const work = await macWork(store);
      return {
        summary: `${work.agents.length} agent(s) on the Mac, ${work.tasks.length} card(s) waiting.`,
        ...work,
        // Only whether it is time: what the review says is for the head alone.
        owner_review_due: await reviewDue(store),
        owner_review_asked: await reviewAsked(store)
      };
    })
  );
  server.registerTool(
    "head_key",
    {
      title: "Ask for the head's own key",
      description: "For the script on Owner's Mac that runs Claude, not for agents. It made a key of its own; Owner sees the request in his panel (\xABMi arquetipo\xBB) and approves it with a tap. Until then nothing opens. Returns aprobada, pendiente or rechazada.",
      inputSchema: { key: z.string().min(40).max(90), label: z.string().trim().min(1).max(60) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const status = await askHead(store, args.key, args.label);
      return { summary: status, status };
    })
  );
  server.registerTool(
    "mac_folder_made",
    {
      title: "Folder made on the Mac",
      description: "For the script on Owner's Mac, not for agents. Marks a working folder Owner created in Hermes as made in ~/Documents (mac_agents_work lists them in folders_to_create).",
      inputSchema: { name: z.string().trim().min(1).max(80) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const made = await markWorkdirMade(store, args.name);
      return { summary: `${made.name} is on the Mac.`, ...made };
    })
  );
  registerMemoryTools(server, store, { guard, me: null });
  registerTeamTools(server, store, { guard, mode: "open" });
  return server;
}
function whoLabel(name) {
  const key = name.trim().toLowerCase();
  if (isManagerName(key)) return MANAGER_LABEL;
  if (key === "grok" || key === "elon" || key === "elon bot") return "Elon Bot";
  return name.split(/\s+-\s+/)[0]?.trim() || name.trim();
}
function labelOf(actor) {
  return actor.sub_agent || actor.actor;
}
function instructions(staleMinutes, sleepMinutes) {
  const dot = loadDot();
  return [
    "Hermes (formerly called Talk AI) is the shared task board between the manager and Grok Bot (executor). The npm package is still bridge-mcp.",
    `The manager is Claude, the brain of the team: its actor name on the board is "claude", so use "claude" in actor, from and to. "Duet" is a different one: Owner's Claude Duet, an assistant with its own inbox that only reads the board when Owner opens it. Do not hand work to Duet; an answer to a request Duet made goes back to "Duet" as usual.`,
    ...perfil().handsOff.length ? [`Never touch ${listOf(perfil().handsOff, "or")}. Those names belong in do_not_touch. Server-configured defaults are merged into every task.`] : [],
    "Handoff contract: create_task requires objective and done_criteria.",
    "Status flow: open -> claimed -> in_progress -> needs_review -> done. close_task reject sends the task back to in_progress. blocked is allowed from any unfinished status.",
    'Every request is one card with four steps Owner sees: request, file, review by another AI, and proof of delivery. Whoever makes the piece delivers it with post_update, status needs_review and the file as its Hermes link in evidence. To be quick, what another AI needs to start (the request, a photo, a logo, a document) goes straight from your own computer to its chat, without uploading a copy here and without a card only for that: say on the card of the work that you passed it on. The finished piece is always uploaded here, once, so Owner can open it. A finished file that cannot be uploaded is told in evidence as "Archivo: " and its name ("Archivo: consejos-playa.png"). Hermes asks another agent to compare it with the request (review_delivery). Whoever sends it outside the board writes on that same card post_update with status needs_review and proof (where and when it went), and the card closes by itself. Do not open a second card only to send it.',
    "claim_task is a single conditional update. If you lose, the refusal names the holder. Do not retry a lost claim.",
    `A held task (claimed, in_progress, or blocked) with no update for ${staleMinutes} minutes is stale. Only the manager should call reassign_task, which returns it to open and keeps the handoff note.`,
    "Before ending a session, call handoff_note with a short digest. The next session must read read_first on get_task before doing anything else.",
    `Call heartbeat when you start, change status, or finish. status is active, working, or blocked. Optional talking_to names the bot you are speaking with. With no MCP call for ${sleepMinutes} minutes the panel shows that actor as Durmiendo. The next call brings them back as active unless the heartbeat itself says working or blocked.`,
    'When you ask a specific bot to do something, call talk with from "claude", to the exact bot name from /api/bots, and a short note. Pass parent (or via) with the parent agent name when that bot is delegating to one of its own sub-agents, so the stage can extend the chain.',
    'The panel chat is addressed: Owner picks who each message is for (Elon Bot, another Grok agent such as "Marta - Ventas", the ChatGPT Dot, Claude or Duet) and it goes straight to that one. The webhook for a chat message carries type "chat", from "owner", to with the exact agent name and direct true: hand it to that agent as it is, with no other agent in between.',
    'Whoever the message was for answers Owner with post_chat: Elon Bot as before, any other Grok agent with agent set to its own exact name. get_chat without "to" returns only the messages for Elon Bot.',
    'Every webhook notice (task, talk or chat) names one exact agent in "to" and carries direct true when that agent is not Elon Bot: deliver it to that agent directly, without a model deciding where it goes.',
    "Hermes is deployed from one place only: the folder on Owner's Mac, with herramientas/desplegar.sh, after Owner says yes. No agent deploys it from another copy; a change wanted on the server goes to the manager as a request.",
    'Pass actor "claude" on get_open_tasks and get_task so a read still counts as presence.',
    MEMORY_INSTRUCTIONS,
    "On this door save_memory needs author: your own exact agent name.",
    CONSULTA_INSTRUCTIONS,
    ...untouchable().length ? [`A consulta notice may name ${listOf(untouchable(), "or")}: deliver it, because a consulta is read-only. Never deliver them anything else.`] : [],
    'The manager (actor "claude") runs team queries: when Owner asks what the team knows about a topic, read team_directory, ask only the agents whose topic it is with ask_team, search_everything and read_memory meanwhile, collect with team_answers, answer Owner once saying who said what, save what matters with save_memory, record with set_agent_role any agent that said the topic is not its own, and close with finish_consulta.',
    `${MEETING_MANAGER_INSTRUCTIONS} On this door pass actor "claude".`,
    ...dot ? [
      `"${dot.name}" is Owner's ChatGPT Dot, not a Grok agent. To ask it for something (for example a photo or an image), call create_task with assignee "${dot.name}" and actor set to your own exact name. It is told at once, but it takes minutes. Its answer comes back as a talk addressed to whoever asked, with links to any files.`
    ] : []
  ].join("\n");
}
async function guard(fn) {
  try {
    return ok(await fn());
  } catch (error) {
    if (!(error instanceof BoardError)) {
      console.error("[bridge-mcp] tool failed", error);
    }
    return fail(messageOf(error));
  }
}
function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data) }] };
}
function fail(text) {
  return { isError: true, content: [{ type: "text", text }] };
}
function messageOf(error) {
  return error instanceof Error ? error.message : "internal error";
}
export {
  createMcpServer
};
