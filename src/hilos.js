import { normalizeBotName } from "./bots.js";
import { BoardError } from "./errors.js";
import { meetingOfConsulta, readMeeting } from "./meeting-rows.js";
const DAY_MS = 24 * 60 * 6e4;
const ASKED_FROM_MS = 3 * 60 * 6e4;
const clip = (text, max) => {
  const flat = text.replace(/[«»\s]+/gu, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}\u2026` : flat;
};
function general(now) {
  const day = new Date(now.getTime() - 6 * 60 * 6e4);
  const monday = new Date(day.getTime() - (day.getUTCDay() + 6) % 7 * DAY_MS).toISOString().slice(0, 10);
  return { key: `general:${monday}`, title: `Hermes \xB7 General, semana del ${monday}`, only: "Este chat es para lo suelto: lo que es de una reuni\xF3n o de una sesi\xF3n tiene su propio chat." };
}
async function ofMeeting(sql, id) {
  const meeting = await readMeeting(sql, id);
  return meeting && { key: `meeting:${id}`, title: `Hermes \xB7 Reuni\xF3n: ${clip(meeting.topic, 60)}`, only: `Este chat es solo para esa reuni\xF3n (meeting_id ${id}): lo dem\xE1s tiene su propio chat.` };
}
async function ofSession(sql, id) {
  const row = await sql.one("SELECT t.title AS title FROM session_settings s JOIN tasks t ON t.id = s.task_id WHERE s.task_id = ?", [id]);
  return row ? { key: `task:${id}`, title: `Hermes \xB7 Sesi\xF3n: ${clip(row.title, 60)}`, only: `Este chat es solo para esa sesi\xF3n (task_id ${id}): lo dem\xE1s tiene su propio chat.` } : null;
}
async function ofKey(sql, key) {
  const [kind, id = ""] = key.split(/:(.*)/su);
  return kind === "meeting" ? ofMeeting(sql, id) : kind === "task" ? ofSession(sql, id) : null;
}
async function ofCard(sql, id) {
  const consulta = await meetingOfConsulta(sql, id);
  if (consulta) return ofMeeting(sql, consulta.id);
  const card = await sql.one("SELECT consulta_id, requested_by, created_at FROM tasks WHERE id = ?", [id]);
  if (!card) return null;
  if (card.consulta_id) {
    const meeting = await meetingOfConsulta(sql, card.consulta_id);
    if (meeting) return ofMeeting(sql, meeting.id);
  }
  const own = await ofSession(sql, id);
  if (own) return own;
  const from = await sql.one(
    "SELECT place, seen_at FROM wakes WHERE agent_key = ? AND seen_at IS NOT NULL AND place IS NOT NULL AND seen_at <= ? ORDER BY seen_at DESC, sent_at DESC LIMIT 1",
    [normalizeBotName(card.requested_by ?? ""), card.created_at]
  );
  return from?.place && Date.parse(card.created_at) - Date.parse(from.seen_at) < ASKED_FROM_MS ? ofKey(sql, from.place) : null;
}
async function placeOf(sql, subject, now = /* @__PURE__ */ new Date()) {
  const [kind, id = ""] = subject.split(/:(.*)/su);
  let place = null;
  if (kind === "chat" && /^\d+$/u.test(id)) {
    const row = await sql.one("SELECT body, task_id, meeting_id FROM chat_messages WHERE id = ?", [Number(id)]);
    const meeting = row?.meeting_id ?? /^Reunión: [\s\S]*meeting_id (meet_[a-f0-9]{16})\.$/u.exec(row?.body ?? "")?.[1];
    place = meeting ? await ofMeeting(sql, meeting) : row?.task_id ? await ofCard(sql, row.task_id) : null;
  } else if (kind === "task" && id) {
    place = await ofCard(sql, id);
  } else if (kind === "talk" && /^\d+$/u.test(id)) {
    const row = await sql.one("SELECT task_id FROM talks WHERE id = ?", [Number(id)]);
    place = row?.task_id ? await ofCard(sql, row.task_id) : null;
  }
  return place ?? general(now);
}
async function threadOf(sql, agentKey, place) {
  return await sql.one("SELECT url FROM threads WHERE agent_key = ? AND place = ?", [agentKey, place]) ?? null;
}
async function keepThread(sql, agentKey, place, url, now = /* @__PURE__ */ new Date()) {
  const at = now.toISOString();
  await sql.run(
    `INSERT INTO threads (agent_key, place, url, created_at, used_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (agent_key, place) DO UPDATE SET url = COALESCE(excluded.url, threads.url), used_at = excluded.used_at`,
    [agentKey, place, url, at, at]
  );
}
const CHAT_ADDRESS = {
  claude: /^https:\/\/claude\.ai\/(?:chat|project\/[\w-]+\/chat)\/[\w-]{8,80}$/u,
  chatgpt: /^https:\/\/chatgpt\.com\/(?:g\/[\w-]{1,120}\/)?c\/[\w-]{8,80}$/u,
  gemini: /^https:\/\/gemini\.google\.com\/(?:u\/\d\/)?(?:app|gem\/[\w-]{1,80})\/[\w-]{8,80}$/u,
  grok: null
};
function chatAddress(platform, raw) {
  const url = raw.trim().replace(/[?#].*$/su, "").replace(/\/$/u, "");
  if (!CHAT_ADDRESS[platform]?.test(url)) {
    throw new BoardError("invalid_input", "Esa no es la direcci\xF3n de un chat de esa IA. Copiala de la barra del navegador despu\xE9s de mandar el mensaje, no la de \xABchat nuevo\xBB.");
  }
  return url;
}
export {
  chatAddress,
  keepThread,
  placeOf,
  threadOf
};
