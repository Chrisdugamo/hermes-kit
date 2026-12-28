import { isWatched, wake as askWaker, wokenByWaker } from "./despertar.js";
import { MANAGER_LABEL } from "./manager.js";
import { ownerName, personal } from "./perfil.js";
import { modelLabel } from "./meeting-models.js";
import { meetingOfConsulta } from "./meeting-rows.js";
import { MODELS, readSettings } from "./sessions.js";
const ROUTINE_BETA = "experimental-cc-routine-2026-04-01";
const ROUTINE_TIMEOUT_MS = 8e3;
const TEXT_MAX = 3e3;
function loadClaudeCloud(env = process.env) {
  const url = env.CLAUDE_ROUTINE_URL?.trim() ?? "";
  const token = env.CLAUDE_ROUTINE_TOKEN?.trim() ?? "";
  if (!url || !token) return null;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    console.error("[talk-ai] CLAUDE_ROUTINE_URL is not a URL; Claude in the cloud stays off");
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "api.anthropic.com" || !/\/fire$/u.test(parsed.pathname)) {
    console.error("[talk-ai] CLAUDE_ROUTINE_URL must be the https://api.anthropic.com/\u2026/fire address of the task");
    return null;
  }
  return { url, token };
}
const WHAT = {
  chat: "Owner te escribi\xF3 en el chat del panel (\xABPara: Claude\xBB)",
  request: "Un agente te pidi\xF3 algo (tarjeta para Claude)",
  answer: "Un agente contest\xF3 o se bloque\xF3 en un pedido que vos hiciste",
  message: "Un agente te mand\xF3 un mensaje",
  consulta: "Llegaron todas las respuestas de una consulta al equipo"
};
function wakeText(wake) {
  const head = [
    `Aviso de Hermes para Claude: ${personal(WHAT[wake.kind])}.`,
    `De: ${wake.from}`,
    wake.message_id != null ? `message_id: ${wake.message_id}` : "",
    wake.consulta_id ? `consulta_id: ${wake.consulta_id}` : "",
    wake.request_id ? `request_id: ${wake.request_id}` : "",
    wake.title ? `Tarjeta: ${wake.title}` : ""
  ].filter(Boolean);
  const tail = wake.consulta_id ? `Le\xE9 las respuestas reales con team_answers del conector Hermes (antes Talk AI), arm\xE1 la respuesta para ${ownerName()} y cerr\xE1 la consulta con finish_consulta.` : "Le\xE9 el mensaje o la tarjeta real con check_inbox o get_request del conector Hermes (antes Talk AI) antes de hacer nada.";
  const room = TEXT_MAX - head.join("\n").length - tail.length - 20;
  const preview = wake.text.replace(/\s+/gu, " ").trim();
  const clipped = preview.length > room ? `${preview.slice(0, Math.max(0, room - 1))}\u2026` : preview;
  return `${head.join("\n")}
Vista previa: ${clipped}

${tail}`;
}
const SAME_CARD_WINDOW_MS = 9e4;
const lastWakeByCard = /* @__PURE__ */ new Map();
function isRepeat(wake, nowMs) {
  if (wake.kind !== "answer" && wake.kind !== "message" && wake.kind !== "consulta" || !wake.request_id) return false;
  for (const [card, at] of lastWakeByCard) if (nowMs - at > SAME_CARD_WINDOW_MS) lastWakeByCard.delete(card);
  const last = lastWakeByCard.get(wake.request_id);
  if (last !== void 0 && nowMs - last <= SAME_CARD_WINDOW_MS) return true;
  lastWakeByCard.set(wake.request_id, nowMs);
  return false;
}
function forgetRecentWakes() {
  lastWakeByCard.clear();
}
async function wakeManager(wake, options = {}) {
  const config = loadClaudeCloud(options.env);
  if (!config) return null;
  if (isRepeat(wake, options.nowMs ?? Date.now())) return { ok: true, status: 208 };
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(options.timeoutMs ?? ROUTINE_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${config.token}`,
        "anthropic-beta": ROUTINE_BETA,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text: wakeText(wake) })
    });
    if (!response.ok) {
      console.error(`[talk-ai] waking Claude in the cloud failed: ${response.status}`);
      return { ok: false, status: response.status };
    }
    let sessionUrl;
    try {
      const data = await response.json();
      sessionUrl = typeof data.claude_code_session_url === "string" ? data.claude_code_session_url : void 0;
    } catch {
      sessionUrl = void 0;
    }
    return { ok: true, status: response.status, session_url: sessionUrl };
  } catch (error) {
    console.error(`[talk-ai] waking Claude in the cloud failed: ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false, status: 0 };
  }
}
function whyClaude(wake) {
  if (wake.kind === "chat") return `${ownerName()} te escribi\xF3${wake.request_id ? " en una sesi\xF3n" : ""}.`;
  if (wake.kind === "request") return `Te pidieron algo${wake.title ? `: \xAB${wake.title}\xBB` : ""}.`;
  if (wake.kind === "answer") return `Contestaron un pedido tuyo${wake.title ? `, \xAB${wake.title}\xBB` : ""}${wake.request_id ? ` (request_id ${wake.request_id})` : ""}: revisalo.`;
  if (wake.kind === "consulta") return `Llegaron todas las respuestas de una consulta tuya: leelas con team_answers (consulta_id ${wake.consulta_id ?? ""}) y cerrala con finish_consulta.`;
  return "Te mandaron un mensaje.";
}
async function wakeClaude(store, wake, options = {}) {
  if (loadClaudeCloud(options.env)) return wakeManager(wake, options);
  if (!await wokenByWaker(store.sql, MANAGER_LABEL, options.env)) return null;
  const card = wake.consulta_id ?? wake.request_id;
  if (card && await isWatched(store.sql, card, options.nowMs)) return { ok: true, status: 208 };
  if (isRepeat(wake, options.nowMs ?? Date.now())) return { ok: true, status: 208 };
  const sent = await askWaker(
    store,
    { agent: MANAGER_LABEL, why: whyClaude(wake), subject: wake.message_id != null ? `chat:${wake.message_id}` : `task:${card ?? ""}`, model: options.model },
    { env: options.env, fetchImpl: options.fetchImpl, ...options.nowMs === void 0 ? {} : { now: new Date(options.nowMs) } }
  );
  if (!sent?.ok && wake.request_id) lastWakeByCard.delete(wake.request_id);
  return sent;
}
async function wakeOnAnswer(store, task, from, text, options = {}) {
  if (!task.consulta_id) {
    return wakeClaude(store, { kind: "answer", from, text, request_id: task.id, title: task.title }, options);
  }
  if (await stillWaiting(store, task.consulta_id) > 0) return null;
  const meeting = await meetingOfConsulta(store.sql, task.consulta_id);
  return wakeClaude(store, { kind: "consulta", from, text, request_id: task.consulta_id, consulta_id: task.consulta_id, title: task.title }, { ...options, model: modelLabel(meeting?.models[MANAGER_LABEL]) });
}
async function stillWaiting(store, consultaId) {
  const cards = await store.sql.all(
    "SELECT id, assignee, status FROM tasks WHERE consulta_id = ?",
    [consultaId]
  );
  const open = cards.filter((card) => card.status === "open" || card.status === "claimed" || card.status === "in_progress");
  if (open.length === 0) return 0;
  const talks = await store.sql.all(
    `SELECT task_id, from_actor, note FROM talks WHERE task_id IN (${open.map(() => "?").join(", ")})`,
    open.map((card) => card.id)
  );
  const said = (card) => talks.some(
    (talk) => talk.task_id === card.id && talk.from_actor.trim().toLowerCase() === card.assignee.trim().toLowerCase() && !talk.note.trim().toLowerCase().startsWith("recibido, trabajando")
  );
  return open.filter((card) => !said(card)).length;
}
async function wakeOnMessage(store, taskId, from, text, options = {}) {
  if (taskId) {
    const { task } = await store.getTask(taskId);
    if (task.consulta_id) return wakeOnAnswer(store, task, from, text, options);
    return wakeClaude(store, { kind: "answer", from, text, request_id: taskId, title: task.title }, options);
  }
  return wakeClaude(store, { kind: "message", from, text, request_id: taskId }, options);
}
async function wakeForChat(store, message, options = {}) {
  if (!loadClaudeCloud(options.env)) {
    const session = message.task_id ? await readSettings(store, message.task_id) : null;
    if (session?.place === "local") return null;
    const model = MODELS.find((row) => row.id === session?.model)?.label ?? options.model;
    const sent = await wakeClaude(store, { kind: "chat", from: ownerName(), text: "", message_id: message.id, request_id: message.task_id }, { ...options, model });
    return sent?.ok ? true : null;
  }
  await store.markChatHandled(message.id, "cloud");
  const files = message.attachments.length > 0 ? ` (con ${message.attachments.length} archivo(s))` : "";
  const result = await wakeManager({ kind: "chat", from: `${ownerName()}`, text: `${message.text}${files}`, message_id: message.id }, options);
  if (!result?.ok) await store.markChatHandled(message.id, null);
  return result?.ok ?? null;
}
export {
  ROUTINE_BETA,
  ROUTINE_TIMEOUT_MS,
  SAME_CARD_WINDOW_MS,
  forgetRecentWakes,
  loadClaudeCloud,
  wakeClaude,
  wakeForChat,
  wakeManager,
  wakeOnAnswer,
  wakeOnMessage,
  wakeText
};
