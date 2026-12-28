import { normalizeBotName } from "./bots.js";
import { chatFromOwner, withQuote } from "./chat-route.js";
import { loadClaudeCloud } from "./claude-cloud.js";
import { loadWaker, wokenByWaker } from "./despertar.js";
import { loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { expedientesFor, filesHandedOver } from "./expediente.js";
import { withoutFileLinks } from "./files.js";
import { listFolders, placeTask } from "./folders.js";
import { isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { meetingOfTask } from "./meeting-rows.js";
import { findMember } from "./team.js";
import { findHermesAgent, notifyAgent } from "./agent-notify.js";
import { ownerName, perfil } from "./perfil.js";
import { wakesOf, wakeState } from "./wake-rows.js";
const SESSION_TEXT_MAX = 4e3;
const MODELS = [
  { id: "claude-fable-5-2", label: "Fable 5.2" },
  { id: "claude-opus-5-6", label: "Opus 5.6" },
  { id: "claude-sonnet-5-6", label: "Sonnet 5.6" },
  { id: "opus", label: "Opus 5.5" },
  { id: "sonnet", label: "Sonnet 5.5" },
  { id: "haiku", label: "Haiku 5.5" }
];
const WORKDIR_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,59}$/u;
function workdirs(env = process.env) {
  const custom = (env.HERMES_WORKDIRS ?? "").split(",").map((name) => name.trim()).filter((name) => WORKDIR_PATTERN.test(name) && !name.includes(".."));
  return custom.length ? custom : perfil().workdirs;
}
function sessionOptions(env = process.env) {
  return { models: MODELS.map((model) => ({ ...model })), workdirs: workdirs(env), cloud: loadClaudeCloud(env) !== null };
}
const WORKDIRS_MAX = 40;
function folderKey(name) {
  return name.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase().trim();
}
async function storedWorkdirs(sql) {
  return sql.all("SELECT name, made_at FROM workdirs ORDER BY created_at, name");
}
async function allWorkdirs(sql, env = process.env) {
  const base = workdirs(env);
  const taken = new Set(base.map(folderKey));
  return [...base, ...(await storedWorkdirs(sql)).map((row) => row.name).filter((name) => !taken.has(folderKey(name)))];
}
async function pendingWorkdirs(sql) {
  return (await storedWorkdirs(sql)).filter((row) => !row.made_at).map((row) => row.name);
}
async function workdirOptions(store, env = process.env) {
  const base = sessionOptions(env);
  const woken = !base.cloud && await wokenByWaker(store.sql, MANAGER_LABEL, env);
  return {
    ...base,
    cloud: base.cloud || woken,
    waker: woken ? (await loadWaker(store.sql, env))?.name ?? null : null,
    workdirs: await allWorkdirs(store.sql, env),
    pending: await pendingWorkdirs(store.sql)
  };
}
async function addWorkdir(store, raw, now = /* @__PURE__ */ new Date()) {
  const name = String(raw ?? "").replace(/\s+/gu, " ").trim();
  if (!name) throw new BoardError("invalid_input", "Ponele un nombre a la carpeta.");
  if (!WORKDIR_PATTERN.test(name) || name.includes("..")) {
    throw new BoardError("invalid_input", "El nombre lleva letras, n\xFAmeros, espacios, puntos, guiones o guiones bajos, hasta 60.");
  }
  const all = await allWorkdirs(store.sql);
  const same = all.find((other) => folderKey(other) === folderKey(name));
  if (same) throw new BoardError("invalid_input", `Ya hay una carpeta \xAB${same}\xBB.`);
  if ((await storedWorkdirs(store.sql)).length >= WORKDIRS_MAX) throw new BoardError("invalid_input", `Ya hay ${WORKDIRS_MAX} carpetas creadas desde Hermes.`);
  await store.sql.run("INSERT INTO workdirs (name_key, name, created_at, made_at) VALUES (?, ?, ?, NULL)", [folderKey(name), name, now.toISOString()]);
  return workdirOptions(store);
}
async function markWorkdirMade(store, raw, now = /* @__PURE__ */ new Date()) {
  const name = String(raw ?? "").trim();
  const row = await store.sql.one("SELECT name FROM workdirs WHERE name_key = ?", [folderKey(name)]);
  if (!row) throw new BoardError("not_found", `No hay una carpeta \xAB${name}\xBB creada desde Hermes.`);
  await store.sql.run("UPDATE workdirs SET made_at = ? WHERE name_key = ?", [now.toISOString(), folderKey(name)]);
  return { name: row.name };
}
function cleanText(value) {
  const text = String(value ?? "").replace(/\r\n?/gu, "\n").trim();
  if (!text) throw new BoardError("invalid_input", "Escrib\xED qu\xE9 necesit\xE1s.");
  if (text.length > SESSION_TEXT_MAX) throw new BoardError("invalid_input", `El mensaje pasa de ${SESSION_TEXT_MAX} letras.`);
  return text;
}
function titleOf(text) {
  const line = text.split("\n").find((row) => row.trim()) ?? text;
  const flat = line.replace(/\s+/gu, " ").trim();
  return flat.length > 80 ? `${flat.slice(0, 79)}\u2026` : flat;
}
function names(list) {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} y ${list[list.length - 1]}`;
}
async function readSettings(store, taskId) {
  const row = await store.sql.one("SELECT * FROM session_settings WHERE task_id = ?", [taskId]);
  if (!row) return null;
  let agents = [];
  try {
    const parsed = JSON.parse(row.agents);
    agents = Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    agents = [];
  }
  return {
    task_id: row.task_id,
    lead: row.lead,
    agents,
    model: MODELS.find((model) => model.id === row.model)?.id ?? null,
    workdir: row.workdir,
    place: row.place === "web" ? "web" : row.place === "local" ? "local" : null,
    first_message_id: row.first_message_id === null || row.first_message_id === void 0 ? null : Number(row.first_message_id),
    created_at: row.created_at
  };
}
async function createSession(store, input, now = /* @__PURE__ */ new Date()) {
  const text = cleanText(input.text);
  const wanted = Array.isArray(input.agents) ? input.agents.map((name) => String(name ?? "").trim()).filter(Boolean) : [];
  const claudeAsked = wanted.some((name) => isManagerName(name));
  const dot = loadDot();
  const others = [];
  for (const name of wanted) {
    if (isManagerName(name)) continue;
    const member = await findMember(store, dot, name, { allowConsultasOnly: false });
    if (!others.includes(member.agent)) others.push(member.agent);
  }
  const lead = others.length === 1 && !claudeAsked ? others[0] : MANAGER_LABEL;
  const byClaude = lead === MANAGER_LABEL;
  const byMac = !byClaude && await findHermesAgent(store.sql, lead) !== null;
  let model = null;
  let workdir = null;
  let place = null;
  if (byClaude) {
    model = MODELS.find((row) => row.id === input.model)?.id ?? "opus";
    const dirs = await allWorkdirs(store.sql);
    const asked = typeof input.workdir === "string" ? input.workdir.trim() : "";
    if (asked && !dirs.includes(asked)) throw new BoardError("invalid_input", `\xAB${asked}\xBB no est\xE1 entre las carpetas de trabajo.`);
    workdir = asked || dirs[0] || null;
    const outside = loadClaudeCloud() !== null || await wokenByWaker(store.sql, MANAGER_LABEL);
    place = input.place === "web" || input.place === "local" ? input.place : outside ? "web" : "local";
    if (place === "web" && !outside) {
      throw new BoardError("invalid_input", "Todav\xEDa nadie puede abrir a Claude afuera de tu Mac: eleg\xED Local.");
    }
  }
  const folderId = typeof input.folder_id === "string" && input.folder_id.trim() ? input.folder_id.trim() : null;
  if (folderId && !(await listFolders(store.sql)).folders.some((folder) => folder.id === folderId)) {
    throw new BoardError("not_found", "Esa carpeta ya no existe.");
  }
  const helpers = byClaude ? others : [];
  const { task } = await store.createTask({
    title: titleOf(text),
    objective: text,
    context: helpers.length ? `Sesi\xF3n de Hermes que dirige Claude. Lo ayudan: ${names(helpers)}.` : "Sesi\xF3n de Hermes.",
    done_criteria: `Lo que ${ownerName()} pidi\xF3, resuelto.`,
    assignee: byClaude ? MANAGER_KEY : lead,
    requested_by: "owner"
  });
  if (byClaude) await store.claimTask(task.id, MANAGER_KEY);
  if (byMac) await store.claimTask(task.id, lead);
  const at = now.toISOString();
  await store.sql.run(
    `INSERT INTO session_settings (task_id, lead, agents, model, workdir, place, first_message_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
    [task.id, lead, JSON.stringify(byClaude ? [MANAGER_LABEL, ...others] : others), model, workdir, place, at]
  );
  if (folderId) await placeTask(store.sql, task.id, folderId);
  if (byClaude) {
    const sent = await chatFromOwner(store, {
      to: MANAGER_LABEL,
      taskId: task.id,
      text: helpers.length ? `${text}

(Te ayudan en esta sesi\xF3n: ${names(helpers)}.)` : text
    });
    await store.sql.run("UPDATE session_settings SET first_message_id = ? WHERE task_id = ?", [sent.message.id, task.id]);
  } else if (byMac) {
    const sent = await chatFromOwner(store, { to: lead, taskId: task.id, text });
    await store.sql.run("UPDATE session_settings SET first_message_id = ? WHERE task_id = ?", [sent.message.id, task.id]);
  } else {
    await notifyAgent(store, {
      type: "task",
      from: `${ownerName()}`,
      to: lead,
      id: task.id,
      title: task.title,
      text: task.objective,
      parent: null,
      task_id: task.id,
      created_at: task.created_at
    });
  }
  const settings = await readSettings(store, task.id);
  if (!settings) throw new BoardError("invalid_input", "La sesi\xF3n no qued\xF3 guardada.");
  return { task: (await store.getTask(task.id)).task, settings, to: lead };
}
function leadOf(task, settings) {
  if (settings) return settings.lead;
  const who = task.claimed_by || task.assignee;
  return isManagerName(who) ? MANAGER_LABEL : who;
}
async function sessionDetail(store, taskId) {
  const detail = await store.getTask(String(taskId ?? "").trim());
  const settings = await readSettings(store, detail.task.id);
  const messages = (await store.listChat({ sessions: detail.task.id, limit: 100 })).filter((message) => message.id !== settings?.first_message_id);
  const first = `chat:${settings?.first_message_id ?? ""}`;
  const card = `task:${detail.task.id}`;
  const wakes = await wakesOf(store.sql, [first, card]);
  const woken = wakes.get(first) ?? wakes.get(card);
  const expediente = (await expedientesFor(store.sql, [detail.task])).get(detail.task.id) ?? null;
  const updates = [];
  for (const update of detail.updates) {
    const files = [];
    for (const id of filesHandedOver(update)) {
      const meta = await store.attachmentMeta(id);
      if (meta) files.push({ id, name: meta.name, mime: meta.mime, url: meta.url });
    }
    updates.push(files.length === 0 ? update : { ...update, message: withoutFileLinks(update.message, new Set(files.map((file) => file.id))), files });
  }
  return {
    ...detail,
    updates,
    messages,
    settings,
    expediente,
    meeting: await meetingOfTask(store.sql, detail.task.id),
    opening: woken ? { agent: woken.agent, wake: { state: wakeState(woken), by: woken.waker } } : null
  };
}
async function sessionMessage(store, taskId, input) {
  const detail = await store.getTask(String(taskId ?? "").trim());
  const task = detail.task;
  const settings = await readSettings(store, task.id);
  const text = cleanText(input.text);
  const to = leadOf(task, settings);
  if (normalizeBotName(to) === "owner") throw new BoardError("invalid_input", "Esta sesi\xF3n no tiene a qui\xE9n escribirle.");
  const attachmentIds = Array.isArray(input.attachment_ids) ? input.attachment_ids.map(String).slice(0, 6) : void 0;
  const quote = quoteFrom(input.quote);
  const sent = await chatFromOwner(store, {
    to,
    text,
    taskId: task.id,
    attachmentIds,
    quote,
    // A Grok agent gets which card it is about; Claude reads the session (and the quote) from get_chat.
    notice: isManagerName(to) ? void 0 : `Sobre la tarea \xAB${task.title}\xBB (${task.id}): ${withQuote(text, quote)}`
  });
  return { message: sent.message, to: sent.to, notified: sent.notified };
}
function quoteFrom(raw) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw;
  const author = String(row.author ?? "").trim();
  const text = String(row.text ?? "").trim();
  if (!author || !text) return null;
  return { author, text, ...row.ref ? { ref: String(row.ref) } : {} };
}
async function finishSession(store, taskId) {
  let task = (await store.getTask(String(taskId ?? "").trim())).task;
  if (task.status === "done") return task;
  if (task.status === "open") {
    const claim = await store.claimTask(task.id, task.assignee);
    if (claim.ok) task = claim.task;
  }
  if (task.status !== "needs_review") {
    task = (await store.postUpdate({ taskId: task.id, author: "owner", message: `${ownerName()} dio la sesi\xF3n por terminada.`, status: "needs_review" })).task;
  }
  return (await store.closeTask({ taskId: task.id, actor: "owner", decision: "accept", reason: `${ownerName()} dio la sesi\xF3n por terminada.` })).task;
}
export {
  MODELS,
  SESSION_TEXT_MAX,
  WORKDIRS_MAX,
  addWorkdir,
  allWorkdirs,
  createSession,
  finishSession,
  markWorkdirMade,
  pendingWorkdirs,
  quoteFrom,
  readSettings,
  sessionDetail,
  sessionMessage,
  sessionOptions,
  workdirOptions,
  workdirs
};
