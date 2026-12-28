import { randomBytes } from "node:crypto";
import { listKitAgents, normalizeBotName } from "./bots.js";
import { notifyCards } from "./agent-notify.js";
import { chatFromOwner, filesToSend, withQuote } from "./chat-route.js";
import { wakeForChat } from "./claude-cloud.js";
import { isDot, loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { filesHandedOver } from "./expediente.js";
import { withoutFileLinks } from "./files.js";
import { isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { modelLabel, modelsFor, pickModels } from "./meeting-models.js";
import { addRound, addSeat, insertMeeting, readMeeting, savePlans, updateMeeting } from "./meeting-rows.js";
import { notifyAll } from "./push.js";
import { createSession, quoteFrom } from "./sessions.js";
import { closeConsulta, consultaAnswers, findMember, joinConsulta, openConsulta, teamDirectory } from "./team.js";
import { ownerName, perfil } from "./perfil.js";
const MEETING_TOPIC_MAX = 2e3;
const MEETING_AGENTS_MAX = 8;
const MEETING_FILES_MAX = 6;
const TABLE = "Reuni\xF3n";
const MEETING_OPTIONS_MIN = 2;
const MEETING_OPTIONS_MAX = 4;
const MEETING_PLAN_MAX = 3e3;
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
  const seats = team.map((member) => ({ agent: member.agent, platform: member.platform, featured: front(member.agent) < 9, models: modelsFor(member.platform, isDot(member.agent)) })).sort((a, b) => front(a.agent) - front(b.agent) || a.agent.localeCompare(b.agent, "es"));
  return [{ agent: MANAGER_LABEL, platform: "Claude", featured: true, models: modelsFor("Claude") }, ...seats];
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
  const seats = (await meetingSeats(store)).filter((seat) => isManagerName(seat.agent) || agents.includes(seat.agent));
  const models = pickModels({}, input.models, seats);
  const attachmentIds = fileIds(input.attachment_ids);
  for (const file of attachmentIds) if (!await store.attachmentMeta(file)) throw new BoardError("invalid_input", "Un archivo no lleg\xF3. Adjuntalo de nuevo.");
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
    models,
    files: attachmentIds,
    rounds: [],
    plans: [],
    created_at: at,
    updated_at: at
  };
  await insertMeeting(store.sql, meeting);
  await chatFromOwner(store, {
    to: MANAGER_LABEL,
    attachmentIds,
    model: modelLabel(models[MANAGER_LABEL]),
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
  const messages = await store.listChat({ meeting: meeting.id, limit: 100 });
  const rounds = [];
  for (const round of meeting.rounds) {
    const said = messages.find((message) => message.id === round.message_id);
    rounds.push({
      id: round.message_id,
      text: said?.text ?? "",
      files: said?.attachments ?? [],
      to: round.to,
      consulta_id: round.consulta_id,
      at: round.at,
      answers: await answersOf(store, round.consulta_id),
      ...said?.quote ? { quote: said.quote } : {}
    });
  }
  return {
    meeting,
    answers: await answersOf(store, meeting.consulta_id),
    sessions: await sessionsOf(store, meeting),
    files: await filesOf(store, meeting.files),
    rounds,
    messages: messages.filter((message) => message.author !== "owner")
  };
}
function fileIds(raw) {
  const ids = Array.isArray(raw) ? [...new Set(raw.map((id) => String(id ?? "").trim()).filter(Boolean))] : [];
  if (ids.length > MEETING_FILES_MAX) throw new BoardError("invalid_input", `Van hasta ${MEETING_FILES_MAX} archivos.`);
  return ids;
}
async function filesOf(store, ids) {
  const files = [];
  for (const id of ids) {
    const meta = await store.attachmentMeta(id);
    if (meta) files.push({ id, name: meta.name, mime: meta.mime, url: meta.url });
  }
  return files;
}
async function answersOf(store, consultaId) {
  if (!consultaId) return [];
  const answers = await consultaAnswers(store, consultaId).catch(() => []);
  return Promise.all(
    answers.map(async (row) => {
      if (!row.answer) return row;
      const files = await filesOf(store, filesHandedOver({ message: row.answer, evidence: JSON.stringify(row.links ?? []) }));
      return files.length ? { ...row, answer: withoutFileLinks(row.answer, new Set(files.map((file) => file.id))), files } : row;
    })
  );
}
const clip = (text, max) => text.length > max ? `${text.slice(0, max - 1)}\u2026` : text;
function soFar(detail) {
  const { meeting } = detail;
  const parts = [`Tema de la reuni\xF3n: ${clip(meeting.topic, 1200)}`];
  if (meeting.understanding) parts.push(`Lo que entendimos que pide: ${clip(meeting.understanding, 800)}`);
  if (meeting.options.length) {
    const taken = new Set(meeting.picks.map((pick) => pick.option));
    parts.push(`Opciones:
${meeting.options.map((option, index) => `${index + 1}. ${option.title}${taken.has(index) ? ` (la eligi\xF3 ${ownerName()})` : ""}: ${clip(option.summary, 500)}`).join("\n")}`);
  }
  const before = detail.rounds.slice(-3);
  if (before.length) {
    parts.push(`Lo \xFAltimo que se habl\xF3:
${before.map((round) => [`${ownerName()}: ${clip(round.text, 400)}`, ...round.answers.filter((row) => row.answer).map((row) => `${row.agent}: ${clip(row.answer ?? "", 400)}`)].join("\n")).join("\n")}`);
    const said = detail.messages.at(-1);
    if (said) parts.push(`Lo \xFAltimo que dijo ${MANAGER_LABEL}: ${clip(said.text, 600)}`);
  }
  return parts.join("\n\n");
}
async function askInMeeting(store, id, input, now = /* @__PURE__ */ new Date()) {
  const detail = await meetingDetail(store, id);
  const { meeting } = detail;
  const attachmentIds = fileIds(input.attachment_ids);
  const said = String(input.text ?? "").trim();
  const text = cleanText(said || (attachmentIds.length ? "Miren lo que adjunt\xE9." : ""), 3e3, "Escrib\xED qu\xE9 quer\xE9s pedir.");
  const table = [MANAGER_LABEL, ...meeting.agents];
  const wanted = Array.isArray(input.to) ? input.to.map((name) => String(name ?? "").trim()).filter(Boolean) : [];
  const to = wanted.length ? table.filter((agent) => wanted.some((name) => keyOf(name) === keyOf(agent))) : table;
  if (to.length === 0) throw new BoardError("invalid_input", "Eleg\xED a qui\xE9n se lo ped\xEDs.");
  const models = pickModels(meeting.models, input.models, (await meetingSeats(store)).filter((seat) => table.includes(seat.agent)));
  const others = to.filter((agent) => !isManagerName(agent));
  const forClaude = others.length < to.length;
  const quote = quoteFrom(input.quote);
  const message = await store.addChat({ author: "owner", agent: forClaude ? MANAGER_LABEL : TABLE, text, attachmentIds, meetingId: meeting.id, quote });
  const sending = await filesToSend(store, message.attachments.map((file) => file.id));
  let opened = null;
  if (others.length) {
    opened = await openConsulta(store, loadDot(), {
      // As it was kept: short. Without it an AI would not know what he is answering.
      question: withQuote(text, message.quote),
      agents: others,
      title: text,
      context: [soFar(detail), sending.lines].filter(Boolean).join("\n\n"),
      from: MANAGER_KEY,
      kind: "meeting-more"
    });
  }
  await addRound(store.sql, meeting.id, { message_id: message.id, to, consulta_id: opened?.consulta_id ?? null, at: now.toISOString() }, models);
  await Promise.all([
    opened && notifyCards(store, opened.tasks, MANAGER_KEY, opened.consulta_id, { models: labelsOf(models), attachments: sending.attachments }),
    forClaude && wakeForChat(store, message, { model: modelLabel(models[MANAGER_LABEL]) })
  ]);
  return meetingDetail(store, meeting.id);
}
async function joinMeeting(store, id, input, now = /* @__PURE__ */ new Date()) {
  const name = String(input.agent ?? "").trim();
  if (!name) throw new BoardError("invalid_input", "Eleg\xED a qui\xE9n agregar.");
  const before = await mustMeeting(store, id);
  if (isManagerName(name)) throw new BoardError("invalid_input", `${MANAGER_LABEL} ya est\xE1 en la mesa: la dirige.`);
  const { agent } = await findMember(store, loadDot(), name, { allowConsultasOnly: false });
  const { meeting, added } = await addSeat(store.sql, before.id, agent, MEETING_AGENTS_MAX, now.toISOString());
  if (!meeting) throw new BoardError("not_found", "Esa reuni\xF3n no existe.");
  if (!added) {
    throw new BoardError("invalid_input", meeting.agents.includes(agent) ? `${agent} ya est\xE1 en la mesa.` : `Hasta ${MEETING_AGENTS_MAX} IAs por reuni\xF3n, adem\xE1s de ${MANAGER_LABEL}.`);
  }
  if (meeting.status === "investigando" && meeting.consulta_id) {
    const task = await joinConsulta(store, meeting.consulta_id, agent);
    const { attachments } = await filesToSend(store, meeting.files);
    await notifyCards(store, [task], MANAGER_KEY, meeting.consulta_id, { models: labelsOf(meeting.models), attachments });
  }
  return meetingDetail(store, meeting.id);
}
function labelsOf(models) {
  return Object.fromEntries(Object.entries(models).map(([agent, model]) => [agent, modelLabel(model)]));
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
  if (meeting.status === "elegida" || meeting.status === "cerrada") throw new BoardError("invalid_input", `Esa reuni\xF3n ya termin\xF3: ${ownerName()} ${meeting.status === "cerrada" ? "la cerr\xF3" : "eligi\xF3 una opci\xF3n"}.`);
  if (meeting.consulta_id) throw new BoardError("invalid_input", `La investigaci\xF3n ya est\xE1 abierta (${meeting.consulta_id}): leela con get_meeting.`);
  const understanding = cleanText(input.understanding, 2e3, `Falta lo que entendieron que pide ${ownerName()}.`);
  const question = cleanText(input.question, 3e3, "Falta la pregunta para las IAs.");
  const sending = await filesToSend(store, meeting.files);
  const opened = await openConsulta(store, loadDot(), {
    question,
    agents: meeting.agents,
    title: meeting.topic,
    context: [`Tema que trajo ${ownerName()}: ${meeting.topic}
Lo que entendimos que pide: ${understanding}`, sending.lines].filter(Boolean).join("\n\n"),
    from: input.from,
    kind: "meeting"
  });
  const next = { ...meeting, status: "investigando", understanding, consulta_id: opened.consulta_id, updated_at: now.toISOString() };
  await updateMeeting(store.sql, next);
  return { meeting: next, consulta_id: opened.consulta_id, tasks: opened.tasks, cards: opened.cards, models: labelsOf(meeting.models), attachments: sending.attachments };
}
async function postMeetingOptions(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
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
  const taken = new Set(meeting.picks.map((one) => one.option));
  for (const index of taken) {
    const before = meeting.options[index];
    if (options[index]?.title !== before.title) {
      throw new BoardError("invalid_input", `La opci\xF3n ${index + 1} (\xAB${before.title}\xBB) ya est\xE1 en marcha: dejala igual y en su lugar, y pon\xE9 las nuevas despu\xE9s.`);
    }
    options[index] = before;
  }
  const plans = meeting.plans.filter((plan) => taken.has(plan.option));
  const next = { ...meeting, status: taken.size ? "elegida" : "opciones", options, recommended: pick, understanding, plans, updated_at: now.toISOString() };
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
  mustBeOpen(meeting);
  if (meeting.status !== "opciones" && meeting.status !== "elegida") throw new BoardError("invalid_input", "Todav\xEDa no hay opciones para elegir.");
  const picked = optionsFrom(meeting, input);
  const table = [MANAGER_LABEL, ...meeting.agents];
  const wanted = Array.isArray(input.continuing) ? input.continuing.map((name) => String(name ?? "").trim()).filter(Boolean) : [];
  const continuing = table.filter((agent) => wanted.some((name) => keyOf(name) === keyOf(agent) || keyOf(agent).startsWith(`${keyOf(name)} -`)));
  if (continuing.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos una IA de la mesa para seguir.");
  const topic = meeting.topic.length > 300 ? `${meeting.topic.slice(0, 299)}\u2026` : meeting.topic;
  const at = now.toISOString();
  let to = MANAGER_LABEL;
  for (const option of picked) mustBeApproved(meeting, option);
  for (const option of picked) {
    const chosen = meeting.options[option];
    const plan = mustBeApproved(meeting, option);
    const title = plan.edited ? `Propuesta de ${ownerName()} (a partir de \xAB${chosen.title}\xBB)` : chosen.title;
    const opened = await createSession(store, {
      text: `${title}

${plan.text}

Sale de la reuni\xF3n \xAB${topic}\xBB (meeting_id ${meeting.id}): ${ownerName()} aprob\xF3 el plan v${plan.version} para que se haga. Hac\xE9 lo que dice ese plan, no m\xE1s.`,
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
function planOf(meeting, option, at) {
  const found = meeting.plans.find((plan) => plan.option === option);
  if (found) return found;
  const chosen = meeting.options[option];
  if (!chosen) throw new BoardError("invalid_input", "Esa opci\xF3n no existe.");
  return { option, text: chosen.summary, version: 1, edited: false, approved: null, approved_at: null, at };
}
function mustBeApproved(meeting, option) {
  const plan = meeting.plans.find((one) => one.option === option);
  if (!plan) throw new BoardError("invalid_input", `Antes de ejecutar la opci\xF3n ${option + 1}, revis\xE1 su plan y aprobalo.`);
  if (plan.approved !== plan.version) {
    throw new BoardError("invalid_input", `El plan de la opci\xF3n ${option + 1} va por la v${plan.version} y esa todav\xEDa no la aprobaste.`);
  }
  return plan;
}
function optionToPlan(meeting, raw) {
  mustBeOpen(meeting);
  if (meeting.status !== "opciones" && meeting.status !== "elegida") throw new BoardError("invalid_input", "Todav\xEDa no hay opciones para revisar.");
  const option = Number(raw);
  if (!Number.isInteger(option) || !meeting.options[option]) throw new BoardError("invalid_input", "Esa opci\xF3n no existe.");
  if (meeting.picks.some((pick) => pick.option === option)) throw new BoardError("invalid_input", `La opci\xF3n ${option + 1} ya est\xE1 en marcha: su plan no se cambia aqu\xED.`);
  return option;
}
async function saveMeetingPlan(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  const option = optionToPlan(meeting, input.option);
  const at = now.toISOString();
  const before = planOf(meeting, option, at);
  const isNew = !meeting.plans.includes(before);
  let plan = before;
  if (input.text !== void 0 && input.text !== null) {
    const text = cleanText(input.text, MEETING_PLAN_MAX, "Escrib\xED el plan: vac\xEDo no se puede aprobar.");
    if (text !== before.text) {
      const original = meeting.options[option].summary;
      plan = { ...before, text, version: before.version + 1, edited: text !== original, approved: null, approved_at: null, at };
    }
  }
  if (isNew || plan !== before) await savePlans(store.sql, meeting.id, [...meeting.plans.filter((one) => one.option !== option), plan], at);
  return meetingDetail(store, meeting.id);
}
async function approveMeetingPlan(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  const option = optionToPlan(meeting, input.option);
  const plan = meeting.plans.find((one) => one.option === option);
  if (!plan) throw new BoardError("invalid_input", "Abr\xED el plan antes de aprobarlo.");
  if (Number(input.version) !== plan.version) {
    throw new BoardError("invalid_input", `El plan cambi\xF3: ahora va por la v${plan.version}. Leelo de nuevo y aprob\xE1 esa.`);
  }
  const at = now.toISOString();
  await savePlans(store.sql, meeting.id, meeting.plans.map((one) => one === plan ? { ...plan, approved: plan.version, approved_at: at } : one), at);
  return meetingDetail(store, meeting.id);
}
function mustBeOpen(meeting) {
  if (meeting.status === "cerrada") throw new BoardError("invalid_input", "Esa reuni\xF3n est\xE1 cerrada. Reabrila para seguir.");
}
async function mustHaveSaid(store, meeting, raw) {
  const id = Number(raw);
  const said = (await store.listChat({ meeting: meeting.id, limit: 100 })).find((message) => message.id === id);
  if (said?.author !== "owner") throw new BoardError("invalid_input", `message_id tiene que ser un mensaje de ${ownerName()} en esta reuni\xF3n, donde lo dijo.`);
}
function understandingOr(meeting, raw) {
  return raw === void 0 || raw === null ? meeting.understanding : cleanText(raw, 2e3, "Falta lo que entendieron.");
}
async function chosenInChat(store, id, input, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  const option = optionToPlan(meeting, input.option);
  await mustHaveSaid(store, meeting, input.message_id);
  const at = now.toISOString();
  const plan = planOf(meeting, option, at);
  if (plan.edited && plan.approved !== plan.version) {
    throw new BoardError("invalid_input", `${ownerName()} cambi\xF3 ese plan (v${plan.version}) y no lo aprob\xF3: preguntale si su s\xED es para esa versi\xF3n.`);
  }
  const next = {
    ...meeting,
    status: "elegida",
    understanding: understandingOr(meeting, input.understanding),
    chosen: meeting.chosen ?? option,
    continuing: meeting.continuing.length ? meeting.continuing : [MANAGER_LABEL],
    picks: [...meeting.picks, { option, task_id: null, continuing: [MANAGER_LABEL], at }],
    plans: [...meeting.plans.filter((one) => one.option !== option), { ...plan, approved: plan.version, approved_at: plan.approved_at ?? at }].sort((a, b) => a.option - b.option),
    updated_at: at
  };
  await updateMeeting(store.sql, next);
  return next;
}
async function closeMeeting(store, id, input = {}, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  if (!input.fromPanel) await mustHaveSaid(store, meeting, input.message_id);
  if (meeting.status === "cerrada") return meeting;
  const next = { ...meeting, status: "cerrada", understanding: understandingOr(meeting, input.understanding), updated_at: now.toISOString() };
  await updateMeeting(store.sql, next);
  return next;
}
async function reopenMeeting(store, id, now = /* @__PURE__ */ new Date()) {
  const meeting = await mustMeeting(store, id);
  if (meeting.status !== "cerrada") return meeting;
  const status = meeting.picks.length ? "elegida" : meeting.options.length ? "opciones" : meeting.consulta_id ? "investigando" : "convocada";
  const next = { ...meeting, status, updated_at: now.toISOString() };
  await updateMeeting(store.sql, next);
  return next;
}
export {
  MEETING_AGENTS_MAX,
  MEETING_FILES_MAX,
  MEETING_OPTIONS_MAX,
  MEETING_OPTIONS_MIN,
  MEETING_PLAN_MAX,
  MEETING_TOPIC_MAX,
  approveMeetingPlan,
  askInMeeting,
  callMeeting,
  chooseMeetingOption,
  chosenInChat,
  closeMeeting,
  joinMeeting,
  meetingDetail,
  meetingSeats,
  postMeetingOptions,
  reopenMeeting,
  saveMeetingPlan,
  startMeetingResearch
};
