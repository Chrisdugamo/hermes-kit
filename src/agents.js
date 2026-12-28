import { findHermesAgent, findKitAgent, notifyAgent } from "./agent-notify.js";
import { currentBots, listHermesAgents, normalizeBotName } from "./bots.js";
import { isDot, isElonName, loadDot, offLimits, shortName } from "./dot.js";
import { loadWaker, MAC_SETTING, onTheirWay } from "./despertar.js";
import { BoardError } from "./errors.js";
import { ARQUETIPO_MAX } from "./ficha.js";
import { loadChatWebhook } from "./chat-webhook.js";
import { connectedPlatforms, newAgentMessage, platformLabel, removeKitAgent } from "./kit.js";
import { isDuetName, isManagerName } from "./manager.js";
import { meetingOfConsulta } from "./meeting-rows.js";
import { allWorkdirs, MODELS, pendingWorkdirs } from "./sessions.js";
import { ownerName, saveSetting } from "./perfil.js";
const PROGRAMS = ["chatgpt", "grok", "claude", "gemini"];
const ENGINE = { chatgpt: "codex", claude: "claude", gemini: "gemini" };
const AGENT_NAME_MAX = 60;
const AGENT_ABOUT_MAX = 600;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u;
const ELON = "Elon Bot";
const MAC_NOTE_EVERY_MS = 60 * 6e4;
async function noteMac(store, now = /* @__PURE__ */ new Date()) {
  const last = await store.sql.one("SELECT value FROM kit_settings WHERE name = ?", [MAC_SETTING]);
  if (last && now.getTime() - Date.parse(last.value) < MAC_NOTE_EVERY_MS) return;
  await saveSetting(store.sql, MAC_SETTING, now.toISOString(), now);
}
async function grokMaker(store, env = process.env) {
  if (loadChatWebhook(env)) return { name: ELON, own: true };
  const waker = await loadWaker(store.sql, env);
  const grok = waker ? await findKitAgent(store.sql, waker.name) : null;
  return grok?.platform === "grok" ? { name: grok.name, own: false } : null;
}
async function waysIn(store, env = process.env) {
  const mac = Boolean(await store.sql.one("SELECT value FROM kit_settings WHERE name = ?", [MAC_SETTING]));
  const elon = await grokMaker(store, env) !== null;
  const connected = await connectedPlatforms(store);
  const ways = /* @__PURE__ */ new Map();
  for (const id of PROGRAMS) {
    if (id === "grok" ? elon : mac) ways.set(id, id === "grok" ? "elon" : "mac");
    else if (connected.has(id)) ways.set(id, "chat");
  }
  return ways;
}
async function agentOptions(store, env = process.env) {
  const ways = await waysIn(store, env);
  const waker = await loadWaker(store.sql, env);
  const maker = await grokMaker(store, env);
  const who = (label, engine) => (waker ? `Lo abre ${waker.name} en su computadora y, de respaldo, tu Mac con ${engine}` : `Lo despierta tu Mac con ${engine}`) + `, con tu plan de ${label}.`;
  const all = [
    { id: "chatgpt", label: "ChatGPT", note: `${who("ChatGPT", "Codex")} Contesta al momento y hace im\xE1genes.` },
    { id: "grok", label: "Grok", note: `Se lo pido a ${shortName(maker?.name ?? ELON)}: lo crea en Grok Bot, y as\xED lo ves en los dos lados.` },
    { id: "claude", label: "Claude", note: `${who("Claude", "Claude Code")} Contesta al momento.` },
    { id: "gemini", label: "Gemini", note: `${who("Google", "la app de Gemini")} Contesta al momento y busca en internet; no hace im\xE1genes.` }
  ];
  return {
    programs: all.flatMap((row) => {
      const via = ways.get(row.id);
      if (!via) return [];
      return [{ ...row, via: via === "chat" && maker ? "elon" : via, note: via === "chat" && maker ? `Se lo pido a ${shortName(maker.name)}: lo crea en tu ${row.label}, y as\xED lo ves en los dos lados.` : via === "chat" ? `Trabaja dentro de tu ${row.label}. Hermes te da el mensaje para sumarlo: lo peg\xE1s all\xE1 y aparece ac\xE1.` : row.note }];
    }),
    models: MODELS.map((row) => ({ id: row.id, label: row.label })),
    workdirs: await allWorkdirs(store.sql, env),
    pending: await pendingWorkdirs(store.sql)
  };
}
function cleanName(raw) {
  const name = String(raw ?? "").replace(/\s+/gu, " ").trim();
  if (name.length < 2) throw new BoardError("invalid_input", "Ponele un nombre al agente (2 letras o m\xE1s).");
  if (name.length > AGENT_NAME_MAX) throw new BoardError("invalid_input", `El nombre pasa de ${AGENT_NAME_MAX} letras.`);
  if (!NAME_PATTERN.test(name)) throw new BoardError("invalid_input", "El nombre lleva solo letras, n\xFAmeros, espacios, puntos y guiones.");
  return name;
}
function cleanText(raw, max, what) {
  const text = String(raw ?? "").replace(/\r\n?/gu, "\n").trim();
  if (text.length > max) throw new BoardError("invalid_input", `${what} pasa de ${max} letras.`);
  return text;
}
async function mustBeFree(store, name) {
  if (isManagerName(name) || isDuetName(name) || isElonName(name) || isDot(name) || normalizeBotName(name) === "owner") {
    throw new BoardError("invalid_input", `\xAB${name}\xBB ya es de otro agente del equipo. Eleg\xED otro nombre.`);
  }
  if (offLimits(name)) throw new BoardError("invalid_input", `\xAB${name}\xBB se parece a un agente que ${ownerName()} maneja en persona. Eleg\xED otro nombre.`);
  const key = normalizeBotName(name);
  const short = normalizeBotName(shortName(name));
  const dot = loadDot();
  const names = [...(await currentBots(store.sql)).map((bot) => bot.name), ...dot ? [dot.name] : []];
  const taken = names.find((other) => normalizeBotName(other) === key || normalizeBotName(shortName(other)) === short);
  if (taken) throw new BoardError("invalid_input", `Ya hay un agente \xAB${taken}\xBB. Eleg\xED otro nombre.`);
}
async function saveArquetipo(store, name, text, at) {
  if (!text) return;
  await store.sql.run("DELETE FROM agent_archetypes WHERE agent_key = ?", [normalizeBotName(name)]);
  await store.sql.run("INSERT INTO agent_archetypes (agent_key, agent, body, updated_at) VALUES (?, ?, ?, ?)", [normalizeBotName(name), name, text, at]);
}
const PLACE = {
  claude: { what: "un Proyecto", where: "claude.ai/projects" },
  chatgpt: { what: "un Proyecto", where: "chatgpt.com" },
  gemini: { what: "un Gem", where: "gemini.google.com/gems/create" }
};
async function makeThere(store, maker, program, agent, here) {
  const label = platformLabel(program);
  const { what, where } = PLACE[program];
  const { task } = await store.createTask({
    title: `Crear el agente \xAB${agent.name}\xBB en ${label}`,
    objective: [
      `${ownerName()} cre\xF3 un agente en Hermes y lo quiere ver tambi\xE9n en ${label}. En el navegador de tu computadora, entr\xE1 a ${where} y cre\xE1 ${what} con este nombre exacto: ${agent.name}.`,
      `Qu\xE9 hace: ${agent.about}`,
      agent.arquetipo ? `Instrucciones, tal cual: ${agent.arquetipo}` : "",
      "Si ya hay uno con ese nombre, no lo cambies ni crees otro. No toques nada m\xE1s de la cuenta, no lo compartas con nadie y no pagues ni aceptes ning\xFAn plan.",
      here ? "En Hermes ya est\xE1: no hace falta que lo sumes." : `Cuando exista, sumalo a Hermes con found_agents (platform ${program}).`,
      "Si no se puede, dec\xED en la tarjeta qu\xE9 viste."
    ].filter(Boolean).join("\n"),
    done_criteria: `\xAB${agent.name}\xBB existe en ${label}.`,
    assignee: maker.name,
    requested_by: "owner"
  });
  const sent = await notifyAgent(store, { type: "task", from: "owner", to: maker.name, id: task.id, title: task.title, text: task.objective, parent: null, task_id: task.id, created_at: task.created_at });
  return { task, notified: sent ? sent.ok : false };
}
async function createAgent(store, input, now = /* @__PURE__ */ new Date()) {
  const program = PROGRAMS.find((id) => id === input.program);
  if (!program) throw new BoardError("invalid_input", "Eleg\xED de qu\xE9 programa es el agente: ChatGPT, Grok, Claude o Gemini.");
  const name = cleanName(input.name);
  const about = cleanText(input.about, AGENT_ABOUT_MAX, "Lo que hace");
  if (!about) throw new BoardError("invalid_input", "Cont\xE1 en una l\xEDnea qu\xE9 hace el agente.");
  const arquetipo = cleanText(input.arquetipo, ARQUETIPO_MAX, "El arquetipo");
  await mustBeFree(store, name);
  const at = now.toISOString();
  const via = (await waysIn(store)).get(program);
  if (!via) throw new BoardError("invalid_input", `Todav\xEDa no hay qui\xE9n despierte a un agente de ${platformLabel(program)} en este Hermes. Primero conect\xE1 ${platformLabel(program)} en \xABConectar tus IAs\xBB.`);
  const way = await grokMaker(store);
  if (via === "chat" && program !== "grok" && way) {
    await saveArquetipo(store, name, arquetipo, at);
    const made = await makeThere(store, way, program, { name, about, arquetipo }, false);
    return { via: "elon", program, ...made };
  }
  if (via === "chat") {
    await saveArquetipo(store, name, arquetipo, at);
    return { via, program, name, ...newAgentMessage(program, { name, about, arquetipo }) };
  }
  if (program === "grok") {
    const maker = way ?? { name: ELON, own: true };
    const { task } = await store.createTask({
      title: `Crear el agente \xAB${name}\xBB en Grok Bot`,
      objective: [
        `${ownerName()} quiere un agente nuevo en Grok Bot. Nombre: ${name}.`,
        `Qu\xE9 hace: ${about}`,
        arquetipo ? `Instrucciones de ${ownerName()} para el agente (su arquetipo): ${arquetipo}` : "",
        `Crealo en Grok Bot con su figura y su color, para que ${ownerName()} lo vea tambi\xE9n ah\xED, y despu\xE9s ${maker.own ? "mand\xE1 la lista completa de agentes a Hermes con POST /api/bots/sync (con about y routines)" : "mand\xE1 la lista completa de tus agentes a Hermes con introduce_team, cada uno con su figura (shape) y su color"}, para que aparezca en el panel. Si no lo pod\xE9s crear vos, decilo en la tarjeta y explic\xE1 en qu\xE9 parte de Grok Bot se crea.`
      ].filter(Boolean).join("\n"),
      done_criteria: `\xAB${name}\xBB existe en Grok Bot y aparece en la lista de agentes de Hermes.`,
      assignee: maker.name,
      requested_by: "owner"
    });
    await saveArquetipo(store, name, arquetipo, at);
    const sent = await notifyAgent(store, {
      type: "task",
      from: "owner",
      to: maker.name,
      id: task.id,
      title: task.title,
      text: task.objective,
      parent: null,
      task_id: task.id,
      created_at: task.created_at
    });
    return { via: "elon", program, task, notified: sent ? sent.ok : false };
  }
  const engine = ENGINE[program];
  let model = null;
  if (engine === "claude") model = MODELS.find((row) => row.id === input.model)?.id ?? "sonnet";
  const asked = typeof input.workdir === "string" ? input.workdir.trim() : "";
  if (asked && !(await allWorkdirs(store.sql)).includes(asked)) throw new BoardError("invalid_input", `\xAB${asked}\xBB no est\xE1 entre las carpetas de trabajo.`);
  await store.sql.run(
    "INSERT INTO hermes_agents (agent_key, name, program, about, model, workdir, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [normalizeBotName(name), name, engine, about, model, asked || null, at]
  );
  await saveArquetipo(store, name, arquetipo, at);
  const agent = await findHermesAgent(store.sql, name);
  if (!agent) throw new BoardError("invalid_input", "El agente no qued\xF3 guardado.");
  const there = way ? await makeThere(store, way, program, { name, about, arquetipo }, true) : null;
  return { via: "mac", program, agent, there: there ? { task: there.task.id, who: way?.name ?? ELON } : null };
}
async function removeAgent(store, rawName) {
  const agent = await findHermesAgent(store.sql, String(rawName ?? ""));
  if (!agent && await findKitAgent(store.sql, String(rawName ?? ""))) return removeKitAgent(store, rawName);
  if (!agent) throw new BoardError("not_found", "Ese agente no se cre\xF3 en Hermes: los de Grok se quitan en Grok Bot.");
  await store.sql.run("DELETE FROM hermes_agents WHERE agent_key = ?", [normalizeBotName(agent.name)]);
  return { removed: agent.name };
}
async function macWork(store) {
  const agents = await listHermesAgents(store.sql);
  const folders = await pendingWorkdirs(store.sql);
  if (agents.length === 0) return { agents: [], folders_to_create: folders, tasks: [] };
  const rows = await store.sql.all("SELECT agent_key, body FROM agent_archetypes");
  const archetypes = new Map(rows.map((row) => [row.agent_key, row.body]));
  const keys = new Set(agents.map((agent) => normalizeBotName(agent.name)));
  const open = (await store.listTasks({ status: "open" })).filter((task) => keys.has(normalizeBotName(task.assignee)));
  const taken = await onTheirWay(store.sql, open);
  const models = /* @__PURE__ */ new Map();
  const threads = /* @__PURE__ */ new Map();
  for (const task of open) {
    const meeting = task.consulta_id ? await meetingOfConsulta(store.sql, task.consulta_id) : null;
    const model = meeting?.models[task.assignee];
    if (model) models.set(task.id, model);
    if (meeting) threads.set(task.id, meeting.id);
  }
  return {
    agents: agents.map((agent) => ({ ...agent, arquetipo: archetypes.get(normalizeBotName(agent.name)) ?? "" })),
    folders_to_create: folders,
    tasks: open.filter((task) => !taken.has(task.id)).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((task) => ({ ...task, ...models.has(task.id) ? { model: models.get(task.id) } : {}, ...threads.has(task.id) ? { thread: threads.get(task.id) } : {} }))
  };
}
export {
  AGENT_ABOUT_MAX,
  AGENT_NAME_MAX,
  agentOptions,
  createAgent,
  macWork,
  noteMac,
  removeAgent
};
