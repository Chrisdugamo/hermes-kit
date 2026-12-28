import { findHermesAgent, findKitAgent } from "./agent-notify.js";
import { botsSyncedAt, currentBots, normalizeBotName } from "./bots.js";
import { loadWaker, whenItAnswers } from "./despertar.js";
import { loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { readMemory } from "./memory.js";
import { jobHolders, jobOf } from "./puestos.js";
import { grokAgent, pendingRoutineRequests } from "./routines.js";
import { MODELS } from "./sessions.js";
import { teamDirectory } from "./team.js";
const ARQUETIPO_MAX = 4e3;
const NOTES_MAX = 12;
const NOTE_TEXT_MAX = 600;
const CLAUDE_ABOUT = "El gerente y cerebro del equipo: piensa, reparte el trabajo entre los agentes y revisa lo que entregan.";
function keyOf(value) {
  return normalizeBotName(value).replace(/\s+/gu, " ");
}
function sameAgent(full, wanted) {
  const a = keyOf(full);
  const b = keyOf(wanted);
  return a === b || a.startsWith(`${b} -`) || a.split(/\s+-\s+/u)[0] === b;
}
async function archetypeOf(store, agent) {
  const row = await store.sql.one("SELECT body, updated_at FROM agent_archetypes WHERE agent_key = ?", [
    keyOf(agent)
  ]);
  return { arquetipo: row?.body ?? "", arquetipo_at: row?.updated_at ?? null };
}
async function lastSeen(store, agent) {
  const wanted = keyOf(agent);
  const times = (await store.listActors()).filter((row) => keyOf(row.actor) === wanted || row.sub_agent && sameAgent(row.sub_agent, agent)).map((row) => row.last_seen_at).filter(Boolean).sort();
  return times.at(-1) ?? null;
}
async function notesOf(store, author) {
  const notes = await readMemory(store.sql, { author, limit: NOTES_MAX });
  return notes.map((note) => ({
    topic: note.topic,
    text: note.text.length > NOTE_TEXT_MAX ? `${note.text.slice(0, NOTE_TEXT_MAX - 1)}\u2026` : note.text,
    updated_at: note.updated_at
  }));
}
function sourceOf(platform) {
  if (platform === "Grok Bot") return "Grok Bot";
  if (platform === "ChatGPT") return "ChatGPT";
  if (platform === "Gemini") return "Gemini";
  if (platform === "Codex") return "Codex, con tu plan de ChatGPT";
  return "Claude Code";
}
async function agentCard(store, rawName) {
  const card = await cardOf(store, rawName);
  return { ...card, job: jobOf(await jobHolders(store.sql), card.agent)?.label ?? "" };
}
async function cardOf(store, rawName) {
  const name = String(rawName ?? "").trim();
  if (!name) throw new BoardError("invalid_input", "Falta el agente.");
  if (isManagerName(name)) {
    const row = await store.sql.one("SELECT does, does_not FROM agent_roles WHERE agent_key = ?", [
      MANAGER_KEY
    ]);
    return {
      agent: MANAGER_LABEL,
      platform: "Claude",
      source: sourceOf("Claude"),
      about: row?.does || CLAUDE_ABOUT,
      does_not: row?.does_not ?? "",
      answers: await whenItAnswers(store.sql, MANAGER_LABEL),
      ...await archetypeOf(store, MANAGER_KEY),
      learned: await notesOf(store, MANAGER_KEY),
      about_from: "Hermes",
      // Nothing of Claude's checks Hermes on a schedule: "answers" says who wakes him.
      routines: [],
      where: (await loadWaker(store.sql))?.name === "Elon Bot" ? "En la computadora de Elon Bot (Web) o en tu Mac (Local)" : "En claude.ai (Web) o en tu Mac (Local)",
      last_seen: await lastSeen(store, MANAGER_KEY),
      synced_at: null,
      own: false,
      routines_editable: false,
      routine_requests: []
    };
  }
  const member = await memberNamed(store, name);
  const own = await findHermesAgent(store.sql, member.agent);
  if (own) {
    const model = MODELS.find((row) => row.id === own.model)?.label;
    const waker = await loadWaker(store.sql);
    const engine = own.program === "codex" ? "Codex" : own.program === "gemini" ? "Gemini" : `Claude Code${model ? ` (${model})` : ""}`;
    return {
      agent: member.agent,
      platform: member.platform,
      source: sourceOf(member.platform),
      about: own.about || member.does,
      does_not: member.does_not,
      answers: member.answers,
      ...await archetypeOf(store, member.agent),
      learned: await notesOf(store, member.agent),
      about_from: "Hermes",
      routines: [],
      where: `${waker ? `En ${own.program === "codex" ? "ChatGPT" : own.program === "gemini" ? "Gemini" : "Claude"}, en la computadora de ${waker.name}. De respaldo, en` : "En"} tu Mac, con ${engine}${own.workdir ? `, en la carpeta ${own.workdir}` : ""}`,
      last_seen: await lastSeen(store, member.agent),
      synced_at: null,
      own: true,
      routines_editable: false,
      routine_requests: []
    };
  }
  const kit = await findKitAgent(store.sql, member.agent);
  if (kit) {
    return {
      agent: member.agent,
      platform: member.platform,
      source: kit.platform === "claude" ? "Claude" : sourceOf(member.platform),
      about: kit.about || member.does,
      does_not: member.does_not,
      answers: member.answers,
      ...await archetypeOf(store, member.agent),
      learned: await notesOf(store, member.agent),
      about_from: member.platform,
      routines: kit.routines,
      where: `En ${kit.platform === "claude" ? "Claude" : member.platform}`,
      last_seen: await lastSeen(store, member.agent),
      synced_at: null,
      own: true,
      routines_editable: false,
      routine_requests: []
    };
  }
  const grok = member.platform === "Grok Bot";
  const bot = grok ? (await currentBots(store.sql)).find((row) => keyOf(row.name) === keyOf(member.agent)) : void 0;
  const editable = grok && await grokAgent(store, member.agent) !== null;
  const asked = editable ? await pendingRoutineRequests(store, member.agent) : [];
  const flipped = /* @__PURE__ */ new Map();
  for (const row of asked) if (row.routine !== null && row.turn_on !== null) flipped.set(keyOf(row.routine), row.turn_on);
  const routines = (bot?.routines ?? []).map((row) => {
    const want = flipped.get(keyOf(row.name));
    return want === void 0 || want === row.on ? row : { ...row, on: want, pending: true };
  });
  return {
    agent: member.agent,
    platform: member.platform,
    source: sourceOf(member.platform),
    // Its own «Acerca de» in Grok Bot wins; Hermes's directory fills in until Grok sends it.
    about: bot?.about || member.does,
    does_not: member.does_not,
    answers: member.answers,
    ...await archetypeOf(store, member.agent),
    learned: await notesOf(store, member.agent),
    about_from: bot?.about ? "Grok Bot" : "Hermes",
    routines: grok ? routines : [],
    where: grok ? "En la computadora del Bot, en Grok Bot" : "En ChatGPT",
    last_seen: await lastSeen(store, member.agent),
    synced_at: grok ? await botsSyncedAt(store.sql) : null,
    own: false,
    routines_editable: editable,
    routine_requests: asked.filter((row) => row.routine === null).map((row) => ({ text: row.text, at: row.created_at }))
  };
}
async function memberNamed(store, name) {
  const team = await teamDirectory(store, loadDot());
  const member = team.find((row) => keyOf(row.agent) === keyOf(name)) ?? team.find((row) => sameAgent(row.agent, name));
  if (!member) throw new BoardError("not_found", `No hay un agente \xAB${name}\xBB en Hermes.`);
  return member;
}
async function setArquetipo(store, rawName, rawText, now = /* @__PURE__ */ new Date()) {
  const name = String(rawName ?? "").trim();
  if (!name) throw new BoardError("invalid_input", "Falta el agente.");
  const text = String(rawText ?? "").replace(/\r\n?/gu, "\n").trim();
  if (text.length > ARQUETIPO_MAX) throw new BoardError("invalid_input", `El arquetipo pasa de ${ARQUETIPO_MAX} letras.`);
  const agent = isManagerName(name) ? MANAGER_KEY : (await memberNamed(store, name)).agent;
  const key = keyOf(agent);
  await store.sql.transaction(async (tx) => {
    await tx.run("DELETE FROM agent_archetypes WHERE agent_key = ?", [key]);
    if (text) {
      await tx.run("INSERT INTO agent_archetypes (agent_key, agent, body, updated_at) VALUES (?, ?, ?, ?)", [key, agent, text, now.toISOString()]);
    }
  });
  return agentCard(store, agent);
}
export {
  ARQUETIPO_MAX,
  agentCard,
  setArquetipo
};
