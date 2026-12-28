import { needsWaking, wake } from "./despertar.js";
import { loadChatWebhook, postAddressedWebhook } from "./chat-webhook.js";
import { wakeClaude } from "./claude-cloud.js";
import { BoardError } from "./errors.js";
import { isManagerName, MANAGER_LABEL } from "./manager.js";
import { listMeetingSummaries } from "./meeting-rows.js";
import { askInMeeting } from "./meetings.js";
import { ownerName, saveSetting } from "./perfil.js";
import { sessionMessage } from "./sessions.js";
import { listArchived } from "./shelf.js";
import { consultaAnswers } from "./team.js";
const NUDGE_WAIT_MS = 10 * 6e4;
const KEY = "nudge:";
const ASK = "\xBFC\xF3mo va esto? Contame qu\xE9 est\xE1 listo, qu\xE9 falta y si algo te frena. Si ya lo terminaste, entregalo.";
const who = (name) => isManagerName(name) ? MANAGER_LABEL : name;
function overall(all) {
  if (all.includes(false)) return false;
  return all.length > 0 && all.every((one) => one === null) ? null : true;
}
async function remind(store, to, card, consultaId, why, at, owes = 1) {
  if (await needsWaking(store.sql, to)) {
    const sent2 = await wake(store, { agent: to, why, subject: `task:${card.id}` });
    return sent2 ? sent2.ok : null;
  }
  const sent = await postAddressedWebhook(loadChatWebhook(), {
    type: "talk",
    from: ownerName(),
    to,
    id: `nudge-${card.id}-${at}`,
    title: card.title,
    text: `${why} ${owes > 1 ? `Est\xE1n en tu bandeja; la \xFAltima es la tarjeta ${card.id}` : `Es la tarjeta ${card.id}`}: contest\xE1 ah\xED.`,
    parent: null,
    task_id: card.id,
    ...consultaId ? { consulta_id: consultaId, read_only: true } : {},
    created_at: at
  });
  return sent ? sent.ok : false;
}
async function findOpen(store, now) {
  const at = now.toISOString();
  const [tasks, meetings, archived, marks] = await Promise.all([
    store.listAll(),
    listMeetingSummaries(store.sql),
    listArchived(store.sql),
    store.sql.all("SELECT name, value FROM kit_settings WHERE name LIKE ?", [`${KEY}%`])
  ]);
  const away = new Set(archived);
  const pushed = new Map(marks.filter((row) => now.getTime() - Date.parse(row.value) < NUDGE_WAIT_MS).map((row) => [row.name.slice(KEY.length), row.value]));
  const open = tasks.filter((task) => task.status !== "done");
  const found = [];
  const pending = async (consultas2) => {
    const rows = [];
    for (const consulta of consultas2) {
      const cards = open.filter((task) => task.consulta_id === consulta && task.status !== "needs_review");
      if (cards.length === 0) continue;
      const answered = new Set((await consultaAnswers(store, consulta)).filter((row) => row.answered).map((row) => row.request_id));
      rows.push(...cards.filter((card) => !answered.has(card.id)).map((card) => ({ agent: card.assignee, card, consulta })));
    }
    return rows;
  };
  const remindAll = async (rows, where) => {
    const owed = /* @__PURE__ */ new Map();
    for (const row of [...rows].sort((a, b) => Date.parse(b.card.created_at) - Date.parse(a.card.created_at))) owed.set(row.agent, [...owed.get(row.agent) ?? [], row]);
    return overall(await Promise.all([...owed].map(([agent, mine]) => {
      const last = mine[0];
      const what = mine.length === 1 ? "falta tu respuesta" : `faltan ${mine.length} respuestas tuyas`;
      return remind(store, agent, last.card, last.consulta, `${ownerName()} pregunta c\xF3mo vas: ${what} en ${where}.`, at, mine.length);
    })));
  };
  const ofMeetings = /* @__PURE__ */ new Set();
  for (const meeting of meetings) {
    meeting.consultas.forEach((id) => ofMeetings.add(id));
    if (meeting.status === "elegida" || meeting.status === "cerrada" || away.has(meeting.id)) continue;
    const base = { id: meeting.id, kind: "meeting", title: meeting.topic, since: meeting.updated_at, nudged_at: pushed.get(meeting.id) ?? null };
    const missing = await pending(meeting.consultas);
    if (missing.length) {
      found.push({ ...base, waiting_for: [...new Set(missing.map((row) => who(row.agent)))], state: "working", push: () => remindAll(missing, `la reuni\xF3n \xAB${meeting.topic}\xBB`) });
    } else if (meeting.status === "opciones") {
      found.push({ ...base, waiting_for: [], state: "yours", push: async () => null });
    } else {
      const text = meeting.status === "convocada" ? "\xBFC\xF3mo va esto? Todav\xEDa no arranc\xF3 la investigaci\xF3n." : "\xBFC\xF3mo va esto? Ya contestaron todos: faltan las opciones para elegir.";
      found.push({ ...base, waiting_for: [MANAGER_LABEL], state: meeting.status === "convocada" ? "open" : "working", push: async () => {
        await askInMeeting(store, meeting.id, { text, to: [MANAGER_LABEL] }, now);
        return true;
      } });
    }
  }
  const consultas = /* @__PURE__ */ new Map();
  for (const task of open) {
    if (task.consulta_id) {
      if (!ofMeetings.has(task.consulta_id)) consultas.set(task.consulta_id, [...consultas.get(task.consulta_id) ?? [], task]);
      continue;
    }
    if (away.has(task.id)) continue;
    const base = { id: task.id, kind: "task", title: task.title, since: task.last_activity_at || task.updated_at, nudged_at: pushed.get(task.id) ?? null };
    if (task.status !== "needs_review") {
      const state = task.status === "open" ? "open" : task.status === "blocked" ? "blocked" : "working";
      found.push({ ...base, waiting_for: [who(task.claimed_by || task.assignee)], state, push: async () => (await sessionMessage(store, task.id, { text: ASK })).notified });
      continue;
    }
    const asker = task.requested_by || MANAGER_LABEL;
    if (asker.trim().toLowerCase() === "owner") found.push({ ...base, waiting_for: [], state: "yours", push: async () => null });
    else {
      found.push({ ...base, waiting_for: [who(asker)], state: "review", push: async () => {
        if (!isManagerName(asker)) return remind(store, asker, task, null, `${ownerName()} pregunta c\xF3mo va \xAB${task.title}\xBB: ya te lo entregaron y falta que lo revises.`, at);
        const sent = await wakeClaude(store, { kind: "answer", from: task.assignee, text: "", request_id: task.id, title: task.title }, { nowMs: now.getTime() });
        return sent ? sent.ok : null;
      } });
    }
  }
  for (const [id, cards] of consultas) {
    const first = cards[0];
    const missing = await pending([id]);
    const base = { id, kind: "consulta", title: first.title, since: first.last_activity_at || first.updated_at, nudged_at: pushed.get(id) ?? null };
    if (missing.length) found.push({ ...base, waiting_for: [...new Set(missing.map((row) => who(row.agent)))], state: "working", push: () => remindAll(missing, `la consulta \xAB${first.title}\xBB`) });
    else {
      found.push({ ...base, waiting_for: [MANAGER_LABEL], state: "review", push: async () => {
        const sent = await wakeClaude(store, { kind: "consulta", from: first.assignee, text: "", request_id: id, consulta_id: id, title: first.title }, { nowMs: now.getTime() });
        return sent ? sent.ok : null;
      } });
    }
  }
  return found.sort((a, b) => Number(b.state === "yours") - Number(a.state === "yours") || Date.parse(a.since) - Date.parse(b.since));
}
const shown = ({ push: _push, ...thing }) => thing;
async function openThings(store, now = /* @__PURE__ */ new Date()) {
  return { items: (await findOpen(store, now)).map(shown) };
}
async function nudge(store, rawId, now = /* @__PURE__ */ new Date()) {
  const id = String(rawId ?? "").trim();
  const all = await findOpen(store, now);
  if (id && !all.some((item) => item.id === id)) throw new BoardError("not_found", "Eso ya no est\xE1 abierto.");
  const chosen = all.filter((item) => (!id || item.id === id) && item.state !== "yours" && !item.nudged_at);
  for (const item of chosen) await saveSetting(store.sql, KEY + item.id, now.toISOString(), now);
  const results = await Promise.all(
    chosen.map(async (item) => {
      try {
        return { id: item.id, told: await item.push() };
      } catch (error) {
        return { id: item.id, told: false, ...error instanceof BoardError ? { note: error.message } : {} };
      }
    })
  );
  for (const result of results) if (result.told === false) await store.sql.run("DELETE FROM kit_settings WHERE name = ?", [KEY + result.id]);
  const failed = new Set(results.filter((result) => result.told === false).map((result) => result.id));
  const told = new Set(chosen.map((item) => item.id).filter((one) => !failed.has(one)));
  return { items: all.map((item) => ({ ...shown(item), nudged_at: told.has(item.id) ? now.toISOString() : item.nudged_at })), results };
}
export {
  NUDGE_WAIT_MS,
  nudge,
  openThings
};
