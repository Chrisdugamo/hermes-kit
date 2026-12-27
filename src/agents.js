import { findHermesAgent, findKitAgent, notifyAgent } from "./agent-notify.js";
import { currentBots, listHermesAgents, normalizeBotName } from "./bots.js";
import { isDot, isElonName, loadDot, offLimits, shortName } from "./dot.js";
import { BoardError } from "./errors.js";
import { ARQUETIPO_MAX } from "./ficha.js";
import { removeKitAgent } from "./kit.js";
import { isDuetName, isManagerName } from "./manager.js";
import { allWorkdirs, MODELS, pendingWorkdirs } from "./sessions.js";
import { ownerName } from "./perfil.js";
const AGENT_NAME_MAX = 60;
const AGENT_ABOUT_MAX = 600;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._'-]*$/u;
const ELON = "Elon Bot";
async function agentOptions(store, env = process.env) {
  return {
    programs: [
      { id: "chatgpt", label: "ChatGPT", note: "Lo despierta tu Mac con Codex, con tu plan de ChatGPT. Contesta al momento y hace im\xE1genes." },
      { id: "grok", label: "Grok", note: "Se lo pido a Elon Bot: lo crea en Grok Bot y aparece aqu\xED cuando mande la lista de agentes." },
      { id: "claude", label: "Claude", note: "Lo despierta tu Mac con Claude Code, con tu plan de Claude. Contesta al momento." }
    ],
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
async function createAgent(store, input, now = /* @__PURE__ */ new Date()) {
  const program = input.program === "chatgpt" || input.program === "claude" || input.program === "grok" ? input.program : null;
  if (!program) throw new BoardError("invalid_input", "Eleg\xED de qu\xE9 programa es el agente: ChatGPT, Grok o Claude.");
  const name = cleanName(input.name);
  const about = cleanText(input.about, AGENT_ABOUT_MAX, "Lo que hace");
  if (!about) throw new BoardError("invalid_input", "Cont\xE1 en una l\xEDnea qu\xE9 hace el agente.");
  const arquetipo = cleanText(input.arquetipo, ARQUETIPO_MAX, "El arquetipo");
  await mustBeFree(store, name);
  const at = now.toISOString();
  if (program === "grok") {
    const { task } = await store.createTask({
      title: `Crear el agente \xAB${name}\xBB en Grok Bot`,
      objective: [
        `${ownerName()} quiere un agente nuevo en Grok Bot. Nombre: ${name}.`,
        `Qu\xE9 hace: ${about}`,
        arquetipo ? `Instrucciones de ${ownerName()} para el agente (su arquetipo): ${arquetipo}` : "",
        "Crealo en Grok Bot con su figura y su color, y despu\xE9s mand\xE1 la lista completa de agentes a Hermes con POST /api/bots/sync (con about y routines), para que aparezca en el panel."
      ].filter(Boolean).join("\n"),
      done_criteria: `\xAB${name}\xBB existe en Grok Bot y aparece en la lista de agentes de Hermes.`,
      assignee: ELON,
      requested_by: "owner"
    });
    await saveArquetipo(store, name, arquetipo, at);
    const sent = await notifyAgent(store, {
      type: "task",
      from: "owner",
      to: ELON,
      id: task.id,
      title: task.title,
      text: task.objective,
      parent: null,
      task_id: task.id,
      created_at: task.created_at
    });
    return { program, task, notified: sent ? sent.ok : false };
  }
  const engine = program === "chatgpt" ? "codex" : "claude";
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
  return { program, agent };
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
  const open = await store.listTasks({ status: "open" });
  return {
    agents: agents.map((agent) => ({ ...agent, arquetipo: archetypes.get(normalizeBotName(agent.name)) ?? "" })),
    folders_to_create: folders,
    tasks: open.filter((task) => keys.has(normalizeBotName(task.assignee))).sort((a, b) => a.created_at.localeCompare(b.created_at))
  };
}
export {
  AGENT_ABOUT_MAX,
  AGENT_NAME_MAX,
  agentOptions,
  createAgent,
  macWork,
  removeAgent
};
