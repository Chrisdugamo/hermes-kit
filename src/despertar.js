import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { findHermesAgent, findKitAgent } from "./agent-notify.js";
import { listHermesAgents, listKitAgents, normalizeBotName } from "./bots.js";
import { chatToOwner } from "./chat-route.js";
import { loadChatWebhook, postAddressedWebhook } from "./chat-webhook.js";
import { isDot, loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { chatAddress, keepThread, placeOf, threadOf } from "./hilos.js";
import { isDuetName, isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { ownerName, saveSetting } from "./perfil.js";
import { stillIts, wakesOf, wakeState } from "./wake-rows.js";
const ELON = "Elon Bot";
const JUST_NOW_MS = 5e3;
const HOUR_MS = 60 * 6e4;
const DAY_MS = 24 * HOUR_MS;
const MAC_SETTING = "mac_seen";
async function setting(sql, name) {
  return (await sql.one("SELECT value FROM kit_settings WHERE name = ?", [name]))?.value ?? null;
}
async function hasMac(sql) {
  return await setting(sql, MAC_SETTING) !== null;
}
function sealing(env) {
  return createHmac("sha256", env.BRIDGE_HTTP_TOKEN ?? "").update("hermes-waker").digest();
}
function seal(text, env) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sealing(env), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString("base64url")).join(".");
}
function unseal(sealed, env) {
  try {
    const [iv, tag, body] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
    const cipher = createDecipheriv("aes-256-gcm", sealing(env), iv);
    cipher.setAuthTag(tag);
    return Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
async function loadWaker(sql, env = process.env) {
  const own = loadChatWebhook(env);
  if (own) return { name: ELON, config: own, pasted: false };
  const url = await setting(sql, "waker_url");
  const sealed = await setting(sql, "waker_key");
  const key = sealed ? unseal(sealed, env) : null;
  if (!url || !key) return null;
  const grok = (await listKitAgents(sql)).find((agent) => agent.platform === "grok" && agent.main);
  return { name: grok?.name ?? "Grok Bot", config: { url, secret: key, bearer: key }, pasted: true };
}
function publicAddress(raw) {
  let url;
  try {
    url = new URL(String(raw ?? "").trim());
  } catch {
    throw new BoardError("invalid_input", "Esa direcci\xF3n no es v\xE1lida: copiala completa, empieza con https://.");
  }
  const host = url.hostname.toLowerCase();
  const inside = !host.includes(".") || /\.(local|internal|localhost)$/u.test(host) || /^[\d.]+$/u.test(host) || host.includes(":");
  if (url.protocol !== "https:" || inside || url.username) throw new BoardError("invalid_input", "Tiene que ser una direcci\xF3n p\xFAblica que empiece con https://.");
  return url.toString();
}
async function saveWaker(sql, input, options = {}) {
  const url = publicAddress(input.url);
  const key = String(input.key ?? "").trim().replace(/^(authorization:\s*)?bearer\s+/iu, "");
  if (!/^[\x21-\x7e]{8,400}$/u.test(key)) throw new BoardError("invalid_input", "Falta la llave: copiala completa, sin espacios.");
  const now = options.now ?? /* @__PURE__ */ new Date();
  const answer = await postAddressedWebhook(
    { url, secret: key, bearer: key },
    { type: "talk", from: "Hermes", to: "Grok Bot", id: "prueba", title: "Hermes ya puede avisarte", text: "Es solo la prueba de conexi\xF3n: no hagas nada ni contestes.", created_at: now.toISOString() },
    { fetchImpl: options.fetchImpl, retryDelayMs: 0 }
  );
  if (!answer?.ok) {
    throw new BoardError(
      "invalid_input",
      answer?.status === 401 || answer?.status === 403 ? "Grok Bot no acept\xF3 la llave. Copiala de nuevo desde la rutina." : answer?.status ? `Grok Bot contest\xF3 ${answer.status}. Fijate que la rutina est\xE9 encendida y que la direcci\xF3n est\xE9 completa.` : "Esa direcci\xF3n no contest\xF3. Copiala de nuevo desde la rutina."
    );
  }
  await saveSetting(sql, "waker_url", url, now);
  await saveSetting(sql, "waker_key", seal(key, options.env ?? process.env), now);
}
async function forgetWaker(sql) {
  await sql.run("DELETE FROM kit_settings WHERE name IN ('waker_url', 'waker_key')", []);
}
const PROGRAM = { codex: "chatgpt", claude: "claude", gemini: "gemini" };
async function targetOf(sql, name) {
  if (isManagerName(name)) return { key: MANAGER_KEY, name: MANAGER_LABEL, platform: "claude", soy: false, mac: true };
  if (isDuetName(name)) return null;
  const kit = await findKitAgent(sql, name);
  if (kit) return { key: normalizeBotName(kit.name), name: kit.name, platform: kit.platform, soy: !kit.main, mac: false };
  const dot = loadDot();
  if (dot && isDot(name)) return { key: normalizeBotName(dot.name), name: dot.name, platform: "chatgpt", soy: false, mac: false };
  const own = await findHermesAgent(sql, name);
  if (own) return { key: normalizeBotName(own.name), name: own.name, platform: PROGRAM[own.program], soy: true, mac: true };
  return null;
}
async function needsWaking(sql, name) {
  return isDuetName(name) || await targetOf(sql, name) !== null;
}
async function connected(sql, platform) {
  return Boolean(await sql.one("SELECT platform FROM kit_connections WHERE platform = ? AND first_seen_at IS NOT NULL", [platform]));
}
async function proven(sql, target) {
  return await setting(sql, `door:${target.key}`) !== null;
}
async function whenItAnswers(sql, name, env = process.env) {
  const target = await targetOf(sql, name);
  const waker = target ? await loadWaker(sql, env) : null;
  if (target && waker) {
    return target.platform === "grok" ? "Al momento: Hermes le avisa a su rutina." : `Al momento: ${waker.name} abre su chat en su computadora.`;
  }
  if (target?.mac && await hasMac(sql)) return `Al momento, con la Mac de ${ownerName()} despierta.`;
  return "Cuando se lo ped\xEDs en su chat.";
}
async function wokenByWaker(sql, name, env = process.env) {
  return await loadWaker(sql, env) !== null && await targetOf(sql, name) !== null;
}
const OPEN = {
  claude: "Claude (claude.ai/new)",
  chatgpt: "ChatGPT (chatgpt.com)",
  gemini: "Gemini (gemini.google.com/app)",
  grok: ""
};
function shortOf(name) {
  return name.split(/\s+-\s+/u)[0]?.trim() || name;
}
function wakeMessage(target, why, place) {
  const ask = target.soy ? `Us\xE1 el conector Hermes como \xAB${target.name}\xBB: llam\xE1 a check_inbox con soy: \xAB${target.name}\xBB y firm\xE1 todo con ese mismo soy. ${why} Hacelo y contestalo ah\xED mismo, en Hermes.` : `Us\xE1 el conector Hermes: llam\xE1 a check_inbox. ${why} Hacelo y contestalo ah\xED mismo, en Hermes.`;
  return place ? `${place.title}

${ask} ${place.only} Segu\xED siempre en este chat.` : ask;
}
function wakerText(target, message, wakeId, place, thread, model) {
  if (target.platform === "grok") return message;
  const who = shortOf(target.name);
  const fresh = `${OPEN[target.platform]} en un chat nuevo${model ? `, con el modelo ${model}` : ""}`;
  const address = `Apenas lo mandes, copi\xE1 la direcci\xF3n de ese chat de la barra del navegador y pasala con wake_opened (wake_id ${wakeId}, chat_url): as\xED la pr\xF3xima vez se usa ese mismo.`;
  const how = !place ? `Despert\xE1 a ${who}: abr\xED ChatGPT (chatgpt.com) en el chat de ${who} en tu computadora y mandale este mensaje tal cual:` : thread?.url ? `Despert\xE1 a ${who} en el chat que ya tiene para esto: ${thread.url} . NO abras un chat nuevo. Si todav\xEDa est\xE1 contestando, esper\xE1 a que termine. Mandale este mensaje tal cual:` : thread ? `Despert\xE1 a ${who}: ya tiene un chat para esto. Buscalo en la lista de chats de ${OPEN[target.platform]}: empieza con \xAB${place.title}\xBB. Solo si no aparece, abr\xED uno nuevo. Mandale este mensaje tal cual:` : `Despert\xE1 a ${who}: abr\xED ${fresh} en tu computadora. Es el primero para esto. Mandale este mensaje tal cual:`;
  return [
    how,
    `\xAB${message}\xBB`,
    ...place ? [thread?.url ? `Si ese chat ya no existe, abr\xED ${fresh} y mandale lo mismo. ${address}` : address] : [],
    `No hagas vos el trabajo ni contestes por ${shortOf(target.name)}, y no hace falta que me confirmes: Hermes se entera solo cuando entra. Si no la pod\xE9s abrir (pide iniciar sesi\xF3n, no tiene el conector o no contesta), avis\xE1 con wake_failed, wake_id ${wakeId}, y en note qu\xE9 viste.`
  ].join("\n\n");
}
async function wake(store, ask, options = {}) {
  const { sql } = store;
  const target = await targetOf(sql, ask.agent);
  if (!target) return null;
  const waker = await loadWaker(sql, options.env);
  if (!waker) return null;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const place = target.platform === "grok" || isDot(target.name) ? null : await placeOf(sql, ask.subject, now);
  const last = place ? await sql.one("SELECT * FROM wakes WHERE agent_key = ? AND place = ? ORDER BY sent_at DESC LIMIT 1", [target.key, place.key]) : await sql.one("SELECT * FROM wakes WHERE agent_key = ? ORDER BY sent_at DESC LIMIT 1", [target.key]);
  const state = last ? wakeState(last, now.getTime()) : null;
  const id = `wake_${randomBytes(6).toString("hex")}`;
  const save = (sentAt) => sql.run("INSERT INTO wakes (id, agent_key, agent, subject, waker, sent_at, place) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, target.key, target.name, ask.subject, waker.name, sentAt, place?.key ?? null]);
  if (last && state === "sent") {
    await save(last.sent_at);
    return { ok: true, status: 208 };
  }
  await save(now.toISOString());
  await sql.run("DELETE FROM wakes WHERE sent_at < ?", [new Date(now.getTime() - 14 * DAY_MS).toISOString()]);
  const thread = place ? await threadOf(sql, target.key, place.key) : null;
  const message = wakeMessage(target, ask.why, place ?? void 0);
  const sent = await postAddressedWebhook(
    waker.config,
    {
      type: "talk",
      from: "Hermes",
      to: waker.name,
      id,
      title: target.platform === "grok" ? `Hay algo para ${shortOf(target.name)}` : `Despertar a ${shortOf(target.name)}`,
      text: wakerText(target, message, id, place, thread, ask.model),
      parent: null,
      wake: { id, agent: target.name, platform: target.platform, message, ...place ? { chat: thread?.url ?? null, chat_title: place.title } : {} },
      created_at: now.toISOString()
    },
    { fetchImpl: options.fetchImpl, env: options.env }
  );
  if (!sent?.ok) await sql.run("UPDATE wakes SET failed_at = ?, note = ? WHERE id = ?", [now.toISOString(), `El aviso a ${waker.name} no sali\xF3.`, id]);
  else if (place) await keepThread(sql, target.key, place.key, null, now);
  return sent;
}
async function cameIn(sql, name, tool, now = /* @__PURE__ */ new Date()) {
  const target = await targetOf(sql, name);
  if (!target) return;
  const at = now.toISOString();
  const last = await setting(sql, `came:${target.key}`);
  if (!last || now.getTime() - Date.parse(last) > HOUR_MS) await saveSetting(sql, `came:${target.key}`, at, now);
  if (tool !== "check_inbox" && tool !== "get_meeting") return;
  const awaited = await sql.one("SELECT id FROM wakes WHERE agent_key = ? AND seen_at IS NULL AND sent_at > ? LIMIT 1", [target.key, new Date(now.getTime() - HOUR_MS).toISOString()]);
  if (awaited) await saveSetting(sql, `door:${target.key}`, at, now);
  await sql.run("UPDATE wakes SET seen_at = ? WHERE agent_key = ? AND seen_at IS NULL AND sent_at > ?", [at, target.key, new Date(now.getTime() - DAY_MS).toISOString()]);
}
async function wakeFailed(store, id, note, now = /* @__PURE__ */ new Date()) {
  const { sql } = store;
  const row = await sql.one("SELECT * FROM wakes WHERE id = ?", [String(id ?? "").trim()]);
  if (!row) throw new BoardError("not_found", "No existe ese aviso. Pas\xE1 el wake_id tal como vino.");
  if (row.seen_at) return { agent: row.agent, next: `${shortOf(row.agent)} ya entr\xF3: no hace falta nada m\xE1s.` };
  const why = note.replace(/\s+/gu, " ").trim().slice(0, 300);
  await sql.run("UPDATE wakes SET failed_at = ?, note = ? WHERE agent_key = ? AND seen_at IS NULL AND failed_at IS NULL", [now.toISOString(), why, row.agent_key]);
  const target = await targetOf(sql, row.agent);
  const mac = Boolean(target?.mac) && await hasMac(sql);
  const told = await setting(sql, `waker_told:${row.agent_key}`);
  if (!told || now.getTime() - Date.parse(told) > 6 * HOUR_MS) {
    await saveSetting(sql, `waker_told:${row.agent_key}`, now.toISOString(), now);
    const known = row.waker === ELON || await findKitAgent(sql, row.waker) !== null;
    await chatToOwner(store, {
      from: known ? row.waker : MANAGER_LABEL,
      text: `${known ? `No pude abrir a ${shortOf(row.agent)} en mi computadora` : `Tu ${row.waker} no pudo abrir a ${shortOf(row.agent)}`}: ${why.replace(/\.$/u, "")}. ${mac ? "Mientras tanto contesta desde tu Mac." : "Cuando lo arregles, volv\xE9 a ped\xEDrselo."}`,
      taskId: null,
      meetingId: null
    });
  }
  return { agent: row.agent, next: mac ? "La Mac lo toma mientras tanto." : `${ownerName()} ya sabe qu\xE9 pas\xF3.` };
}
async function wakeOpened(sql, id, rawUrl, now = /* @__PURE__ */ new Date()) {
  const row = await sql.one("SELECT * FROM wakes WHERE id = ?", [String(id ?? "").trim()]);
  if (!row) throw new BoardError("not_found", "No existe ese aviso. Pas\xE1 el wake_id tal como vino.");
  const target = await targetOf(sql, row.agent);
  if (!target || !row.place) throw new BoardError("invalid_input", "Ese aviso no lleva chat propio: no hace falta guardar la direcci\xF3n.");
  await keepThread(sql, row.agent_key, row.place, chatAddress(target.platform, rawUrl), now);
  return { agent: row.agent, title: row.place };
}
async function wakesForChat(store, messages, now = Date.now()) {
  const wakes = await wakesOf(store.sql, messages.map((message) => `chat:${message.id}`));
  const found = /* @__PURE__ */ new Map();
  for (const message of messages) {
    if (wakes.has(`chat:${message.id}`) || now - Date.parse(message.created_at) >= JUST_NOW_MS) continue;
    const mine = message.task_id ? await store.sql.one("SELECT task_id FROM session_settings WHERE task_id = ? AND place = 'local'", [message.task_id]) : null;
    if (!mine && await wokenByWaker(store.sql, message.agent ?? ELON)) found.set(message.id, { waking: true, answered: false });
  }
  if (wakes.size === 0) return found;
  const first = Math.min(...messages.map((message) => message.id));
  const replies = await store.sql.all(
    "SELECT id, author, agent, task_id FROM chat_messages WHERE id > ? AND author <> 'owner'",
    [first]
  );
  for (const message of messages) {
    const row = wakes.get(`chat:${message.id}`);
    if (!row) continue;
    const by = (reply) => row.agent_key === MANAGER_KEY ? reply.author === "claude" && !reply.agent : reply.author === "dot" ? isDot(row.agent) : reply.agent === message.agent;
    const answered = replies.some((reply) => Number(reply.id) > message.id && by(reply) && (reply.task_id ?? null) === (message.task_id ?? null));
    found.set(message.id, { waking: !answered && stillIts(row, now), answered });
  }
  return found;
}
async function onTheirWay(sql, tasks, now = Date.now()) {
  const wakes = await wakesOf(sql, tasks.map((task) => `task:${task.id}`));
  const found = /* @__PURE__ */ new Set();
  for (const task of tasks) {
    const row = wakes.get(`task:${task.id}`);
    const justNow = !row && now - Date.parse(task.created_at) < JUST_NOW_MS && await wokenByWaker(sql, task.assignee);
    if (justNow || stillIts(row, now)) found.add(task.id);
  }
  return found;
}
const WATCH_MS = 3e4;
async function watching(sql, id, now = /* @__PURE__ */ new Date()) {
  const name = `watch:${id}`;
  const last = await setting(sql, name);
  if (last && now.getTime() - Date.parse(last) < 8e3) return;
  if (!last) await sql.run("DELETE FROM kit_settings WHERE name LIKE 'watch:%' AND updated_at < ?", [new Date(now.getTime() - DAY_MS).toISOString()]);
  await saveSetting(sql, name, now.toISOString(), now);
}
async function isWatched(sql, id, now = Date.now()) {
  const last = await setting(sql, `watch:${id}`);
  return last !== null && now - Date.parse(last) < WATCH_MS;
}
const WAKER_MESSAGE = [
  "Cre\xE1 una rutina tuya que arranque con un webhook. Nombre: \xABHermes: despertar a mis IAs\xBB. Instrucciones de la rutina:",
  "\xABLleg\xF3 un aviso de Hermes, en JSON. Si trae wake: abr\xED en el navegador de tu computadora la IA que dice wake.platform (claude: claude.ai/new, chatgpt: chatgpt.com, gemini: gemini.google.com/app) y mandale tal cual el texto de wake.message. En qu\xE9 chat: si wake.chat trae una direcci\xF3n, siempre en ese, nunca en uno nuevo; si todav\xEDa est\xE1 contestando, esper\xE1 a que termine. Si wake.chat viene vac\xEDo, busc\xE1 en su lista de chats el que empieza con wake.chat_title y solo si no est\xE1 abr\xED uno nuevo; apenas mandes el mensaje, copi\xE1 la direcci\xF3n de ese chat y pasala con la herramienta wake_opened del conector Hermes (wake_id igual a wake.id, chat_url). Esper\xE1 a que empiece a contestar. No hagas vos ese trabajo ni contestes por ella. Si no la pod\xE9s abrir, us\xE1 el conector Hermes: wake_failed con wake_id igual a wake.id, y en note qu\xE9 viste. Si wake.platform es grok, el mensaje es para vos: hac\xE9 lo que dice. Si no trae wake, es una prueba: no hagas nada.\xBB",
  "Mandar ese mensaje es justo lo que quiero que haga cada vez que llegue un aviso: no me pidas permiso.",
  "Cuando est\xE9 lista, decime c\xF3mo ver su direcci\xF3n (POST to) y su llave."
].join("\n");
async function wakerView(sql, now = Date.now()) {
  const waker = await loadWaker(sql);
  const dot = loadDot();
  const names = [MANAGER_LABEL, ...dot ? [dot.name] : [], ...(await listHermesAgents(sql)).map((agent) => agent.name), ...(await listKitAgents(sql)).filter((agent) => agent.platform !== "grok").map((agent) => agent.name)];
  const agents = [];
  for (const name of names) {
    const target = await targetOf(sql, name);
    if (!target) continue;
    const ready = await proven(sql, target);
    const open = ready || await connected(sql, target.platform) || target.platform === "chatgpt" && dot !== null || await setting(sql, `came:${target.key}`) !== null;
    const last = await sql.one("SELECT * FROM wakes WHERE agent_key = ? ORDER BY sent_at DESC LIMIT 1", [target.key]);
    agents.push({ name: target.name, platform: target.platform, ready, connect: !open, state: last ? wakeState(last, now) : null, at: last?.sent_at ?? null, note: last?.note ?? "" });
  }
  return { name: waker?.name ?? null, pasted: waker?.pasted ?? false, message: WAKER_MESSAGE, agents };
}
async function tryWake(sql, rawName, options = {}) {
  const target = await targetOf(sql, String(rawName ?? ""));
  if (!target) throw new BoardError("not_found", "Esa IA no est\xE1 en tu equipo.");
  if (!await loadWaker(sql, options.env)) throw new BoardError("invalid_input", "Todav\xEDa no hay qui\xE9n las despierte.");
  const sent = await wake({ sql }, { agent: target.name, subject: `prueba:${target.key}`, why: `Es una prueba de ${ownerName()}: si no hay nada m\xE1s para vos, no hace falta que contestes.` }, options);
  if (!sent?.ok) throw new BoardError("invalid_input", "El aviso no sali\xF3. Prob\xE1 de nuevo en un momento.");
}
function registerWakeFailed(server, store) {
  server.registerTool(
    "wake_opened",
    {
      title: "This is the chat I opened for that AI",
      description: "Only for the agent that wakes the others: right after you open a chat with an AI because Hermes asked you to, pass its address (chat_url, copied from the browser once the message is sent) and the wake_id that came with the request. The next time there is something for the same meeting or session, Hermes gives you that address and you go back to that chat instead of opening another.",
      inputSchema: { wake_id: z.string().trim().min(1).max(60), chat_url: z.string().trim().min(1).max(300) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => {
      try {
        const kept = await wakeOpened(store.sql, args.wake_id, args.chat_url);
        return { content: [{ type: "text", text: JSON.stringify({ summary: `Guardado: ese es el chat de ${shortOf(kept.agent)} para esto. La pr\xF3xima vez, en ese mismo.` }) }] };
      } catch (error) {
        if (!(error instanceof BoardError)) console.error("[talk-ai] wake_opened failed", error);
        return { isError: true, content: [{ type: "text", text: error instanceof BoardError ? error.message : "internal error" }] };
      }
    }
  );
  server.registerTool(
    "wake_failed",
    {
      title: "I could not open that AI",
      description: "Only for the agent that wakes the others: when Hermes asked you to open an AI on your computer and it did not work (it asks to sign in, it has no Hermes connector, it did not answer). Pass the wake_id that came with the request and, in Spanish, what you saw. Do not do its work yourself. When it did open, say nothing: Hermes sees it come in.",
      inputSchema: { wake_id: z.string().trim().min(1).max(60), note: z.string().trim().min(1).max(300) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => {
      try {
        const done = await wakeFailed(store, args.wake_id, args.note);
        return { content: [{ type: "text", text: JSON.stringify({ summary: `Anotado: ${shortOf(done.agent)} no abri\xF3. ${done.next}` }) }] };
      } catch (error) {
        if (!(error instanceof BoardError)) console.error("[talk-ai] wake_failed failed", error);
        return { isError: true, content: [{ type: "text", text: error instanceof BoardError ? error.message : "internal error" }] };
      }
    }
  );
}
export {
  MAC_SETTING,
  PROGRAM,
  cameIn,
  forgetWaker,
  hasMac,
  isWatched,
  loadWaker,
  needsWaking,
  onTheirWay,
  registerWakeFailed,
  saveWaker,
  seal,
  tryWake,
  unseal,
  wake,
  wakeFailed,
  wakeMessage,
  wakeOpened,
  wakerView,
  wakesForChat,
  watching,
  whenItAnswers,
  wokenByWaker
};
