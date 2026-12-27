import { randomBytes } from "node:crypto";
import { listKitAgents, normalizeBotName } from "./bots.js";
import { chatFromOwner } from "./chat-route.js";
import { loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { isManagerName, MANAGER_LABEL } from "./manager.js";
import { insertMeeting, readMeeting, updateMeeting } from "./meeting-rows.js";
import { notifyAll } from "./push.js";
import { createSession } from "./sessions.js";
import { closeConsulta, consultaAnswers, findMember, openConsulta, teamDirectory } from "./team.js";
import { ownerName, perfil } from "./perfil.js";
const MEETING_TOPIC_MAX = 2e3;
const MEETING_AGENTS_MAX = 8;
const MEETING_OPTIONS_MIN = 2;
const MEETING_OPTIONS_MAX = 4;
function keyOf(value) {
  return normalizeBotName(value).replace(/\s+/gu, " ");
}
function cleanText(value, max, missing) {
  const text = String(value ?? "").replace(/\r\n?/gu, "\n").trim();
  if (!text) throw new BoardError("invalid_input", missing);
  if (text.length > max) throw new BoardError("invalid_input", `Pasa de ${max} letras.`);
  return text;
}
function names(list) {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} y ${list[list.length - 1]}`;
}
async function mustMeeting(store, id) {
  const meeting = await readMeeting(store.sql, String(id ?? "").trim());
  if (!meeting) throw new BoardError("not_found", "Esa reuni\xF3n no existe.");
  return meeting;
}
async function meetingSeats(store) {
  const dot = loadDot();
  const team = (await teamDirectory(store, dot)).filter((member) => !member.consultas_only);
  const mains = new Set((await listKitAgents(store.sql)).filter((agent) => agent.main).map((agent) => keyOf(agent.name)));
  const front = (agent) => {
    const key = keyOf(agent);
    const place = perfil().front.findIndex((name) => key === keyOf(name === "dot" ? dot?.name ?? "" : name));
    if (place >= 0) return place + 1;
    return mains.has(key) || team.length <= 7 ? 8 : 9;
  };
  const seats = team.map((member) => ({ agent: member.agent, platform: member.platform, featured: front(member.agent) < 9 })).sort((a, b) => front(a.agent) - front(b.agent) || a.agent.localeCompare(b.agent, "es"));
  return [{ agent: MANAGER_LABEL, platform: "Claude", featured: true }, ...seats];
}
async function callMeeting(store, input, now = /* @__PURE__ */ new Date()) {
  const topic = cleanText(input.topic, MEETING_TOPIC_MAX, "Falta el tema de la reuni\xF3n.");
  const wanted = Array.isArray(input.agents) ? input.agents.map((name) => String(name ?? "").trim()).filter(Boolean) : [];
  const dot = loadDot();
  const agents = [];
  for (const name of wanted) {
    if (isManagerName(name)) continue;
    const member = await findMember(store, dot, name, { allowConsultasOnly: false });
    if (!agents.includes(member.agent)) agents.push(member.agent);
  }
  if (agents.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos una IA, adem\xE1s de Claude, para la mesa.");
  if (agents.length > MEETING_AGENTS_MAX) throw new BoardError("invalid_input", `Hasta ${MEETING_AGENTS_MAX} IAs por reuni\xF3n, adem\xE1s de Claude.`);
  const at = now.toISOString();
  const meeting = {
    id: `meet_${randomBytes(8).toString("hex")}`,
    topic,
    agents,
    status: "convocada",
    understanding: "",
    consulta_id: null,
    options: [],
    recommended: null,
    chosen: null,
    continuing: [],
    picks: [],
    created_at: at,
    updated_at: at
  };
  await insertMeeting(store.sql, meeting);
  await chatFromOwner(store, {
    to: MANAGER_LABEL,
    text: [
      `Reuni\xF3n: ${topic.length > 1500 ? `${topic.slice(0, 1499)}\u2026` : topic}`,
      `En la mesa: ${MANAGER_LABEL} (dirige), ${names(agents)}.`,
      `Moderala en Hermes con get_meeting, meeting_id ${meeting.id}.`
    ].join("\n")
  });
  return meeting;
}
async function meetingDetail(store, id) {
  const meeting = await mustMeeting(store, id);
  const answers = meeting.consulta_id ? await consultaAnswers(store, meeting.consulta_id).catch(() => []) : [];
  return { meeting, answers, sessions: await sessionsOf(store, meeting) };
}
async function sessionsOf(store, meeting) {
  const sessions = [];
  for (const pick of meeting.picks) {
    if (!pick.task_id) continue;
    const found = await store.getTask(pick.task_id).catch(() => null);
    if (!found) continue;
    const who = found.task.claimed_by || found.task.assignee;
    sessions.push({ option: pick.option, task_id: found.task.id, status: found.task.status, lead: isManagerName(who) ? MANAGER_LABEL : who });
  }
  return sessions;
}
async function startMeetingResearch(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  if (meeting.status === "elegida") throw new BoardError("invalid_input", `Esa reuni\xF3n ya termin\xF3: ${ownerName()} eligi\xF3 una opci\xF3n.`);
  if (meeting.consulta_id) throw new BoardError("invalid_input", `La investigaci\xF3n ya est\xE1 abierta (${meeting.consulta_id}): leela con get_meeting.`);
  const understanding = cleanText(input.understanding, 2e3, `Falta lo que entendieron que pide ${ownerName()}.`);
  const question = cleanText(input.question, 3e3, "Falta la pregunta para las IAs.");
  const opened = await openConsulta(store, loadDot(), {
    question,
    agents: meeting.agents,
    title: meeting.topic,
    context: `Tema que trajo ${ownerName()}: ${meeting.topic}
Lo que entendimos que pide: ${understanding}`,
    from: input.from,
    kind: "meeting"
  });
  const next = { ...meeting, status: "investigando", understanding, consulta_id: opened.consulta_id, updated_at: now.toISOString() };
  await updateMeeting(store.sql, next);
  return { meeting: next, consulta_id: opened.consulta_id, tasks: opened.tasks, cards: opened.cards };
}
async function postMeetingOptions(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  if (meeting.status === "elegida") throw new BoardError("invalid_input", `Esa reuni\xF3n ya termin\xF3: ${ownerName()} eligi\xF3 una opci\xF3n.`);
  const raw = Array.isArray(input.options) ? input.options : [];
  if (raw.length < MEETING_OPTIONS_MIN || raw.length > MEETING_OPTIONS_MAX) {
    throw new BoardError("invalid_input", `Pas\xE1 entre ${MEETING_OPTIONS_MIN} y ${MEETING_OPTIONS_MAX} opciones.`);
  }
  const options = raw.map((item, index) => {
    const row = item ?? {};
    return {
      title: cleanText(row.title, 120, `A la opci\xF3n ${index + 1} le falta el t\xEDtulo.`),
      summary: cleanText(row.summary, 1500, `A la opci\xF3n ${index + 1} le falta el resumen.`),
      by: Array.isArray(row.by) ? row.by.map((name) => String(name ?? "").trim().slice(0, 120)).filter(Boolean).slice(0, 12) : []
    };
  });
  const pick = input.recommended === void 0 || input.recommended === null ? null : Number(input.recommended);
  if (pick !== null && !(Number.isInteger(pick) && pick >= 0 && pick < options.length)) {
    throw new BoardError("invalid_input", "recommended es el n\xFAmero de la opci\xF3n, empezando en 0.");
  }
  const understanding = input.understanding === void 0 ? meeting.understanding : cleanText(input.understanding, 2e3, "Falta lo que entendieron.");
  const next = { ...meeting, status: "opciones", options, recommended: pick, understanding, updated_at: now.toISOString() };
  await updateMeeting(store.sql, next);
  if (meeting.consulta_id) {
    await closeConsulta(store, meeting.consulta_id, input.by, "Propuesta llevada a la reuni\xF3n.").catch(() => void 0);
  }
  await notifyAll(store, `Reuni\xF3n \xAB${meeting.topic}\xBB: ${options.length} opciones para elegir.`);
  return next;
}
function optionsFrom(meeting, input) {
  const raw = Array.isArray(input.options) ? input.options : [input.option];
  const picked = [...new Set(raw.map(Number))].sort((a, b) => a - b);
  if (picked.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos una opci\xF3n.");
  for (const option of picked) {
    if (!Number.isInteger(option) || !meeting.options[option]) throw new BoardError("invalid_input", "Esa opci\xF3n no existe.");
    if (meeting.picks.some((pick) => pick.option === option)) throw new BoardError("invalid_input", `La opci\xF3n ${option + 1} ya la elegiste.`);
  }
  return picked;
}
async function chooseMeetingOption(store, id, input, now = /* @__PURE__ */ new Date()) {
  let meeting = await mustMeeting(store, id);
  if (meeting.status !== "opciones" && meeting.status !== "elegida") throw new BoardError("invalid_input", "Todav\xEDa no hay opciones para elegir.");
  const picked = optionsFrom(meeting, input);
  const table = [MANAGER_LABEL, ...meeting.agents];
  const wanted = Array.isArray(input.continuing) ? input.continuing.map((name) => String(name ?? "").trim()).filter(Boolean) : [];
  const continuing = table.filter((agent) => wanted.some((name) => keyOf(name) === keyOf(agent) || keyOf(agent).startsWith(`${keyOf(name)} -`)));
  if (continuing.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos una IA de la mesa para seguir.");
  const topic = meeting.topic.length > 300 ? `${meeting.topic.slice(0, 299)}\u2026` : meeting.topic;
  const at = now.toISOString();
  let to = MANAGER_LABEL;
  for (const option of picked) {
    const chosen = meeting.options[option];
    const opened = await createSession(store, {
      text: `${chosen.title}

${chosen.summary}

Sale de la reuni\xF3n \xAB${topic}\xBB (meeting_id ${meeting.id}): ${ownerName()} eligi\xF3 esta opci\xF3n para que se haga.`,
      agents: continuing,
      workdir: input.workdir,
      model: input.model,
      place: input.place
    }, now);
    to = opened.to;
    const pick = { option, task_id: opened.task.id, continuing, at };
    const everyone = table.filter((agent) => continuing.includes(agent) || meeting.continuing.includes(agent));
    meeting = { ...meeting, status: "elegida", chosen: meeting.chosen ?? option, continuing: everyone, picks: [...meeting.picks, pick], updated_at: at };
    await updateMeeting(store.sql, meeting);
  }
  return { meeting, to, sessions: await sessionsOf(store, meeting) };
}
export {
  MEETING_AGENTS_MAX,
  MEETING_OPTIONS_MAX,
  MEETING_OPTIONS_MIN,
  MEETING_TOPIC_MAX,
  callMeeting,
  chooseMeetingOption,
  meetingDetail,
  meetingSeats,
  postMeetingOptions,
  startMeetingResearch
};
