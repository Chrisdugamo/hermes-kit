import { currentBots, normalizeBotName } from "./bots.js";
import { whenItAnswers } from "./despertar.js";
import { BoardError } from "./errors.js";
import { isDuetName, isManagerName, MANAGER_LABEL } from "./manager.js";
import { ownerName, perfil, personal, untouchable } from "./perfil.js";
import { jobHolders, jobOf } from "./puestos.js";
const CONSULTA_MAX_AGENTS = 12;
const ROLE_TEXT_MAX = 600;
const KIT_PLATFORM = { claude: "Claude", chatgpt: "ChatGPT", grok: "Grok Bot", gemini: "Gemini" };
function keyOf(name) {
  return normalizeBotName(name).replace(/\s+/gu, " ");
}
function consultasOnly(name) {
  const key = keyOf(name);
  return untouchable().some((word) => key.includes(keyOf(word)));
}
async function storedRoles(sql) {
  const rows = await sql.all("SELECT agent_key, agent, does, does_not FROM agent_roles");
  return new Map(rows.map((row) => [row.agent_key, row]));
}
async function storedArchetypes(sql) {
  const rows = await sql.all("SELECT agent_key, body FROM agent_archetypes");
  return new Map(rows.map((row) => [row.agent_key, row.body]));
}
async function teamDirectory(store, dot) {
  const roles = await storedRoles(store.sql);
  const archetypes = await storedArchetypes(store.sql);
  const bots = await currentBots(store.sql);
  const holders = await jobHolders(store.sql);
  const describe = (name, fallback) => {
    const row = roles.get(keyOf(name));
    return { does: row?.does || perfil().roles[keyOf(name)] || fallback, does_not: row?.does_not ?? "", arquetipo: archetypes.get(keyOf(name)) ?? "" };
  };
  const members = bots.filter((bot) => !dot || keyOf(bot.name) !== keyOf(dot.name)).filter((bot) => !isDuetName(bot.name) && !isManagerName(bot.name)).map((bot) => {
    if (bot.kit) {
      const job = jobOf(holders, bot.name);
      const said = [job ? `${job.label}: ${job.does}` : "", bot.about ?? ""].filter(Boolean).join(" ");
      return {
        agent: bot.name,
        platform: KIT_PLATFORM[bot.kit],
        ...describe(bot.name, said || "Sin descripci\xF3n todav\xEDa."),
        consultas_only: consultasOnly(bot.name),
        answers: ""
      };
    }
    const made = { codex: "Codex", claude: "Claude", gemini: "Gemini" }[bot.kind ?? ""];
    const own = made !== void 0;
    const platform = made ?? "Grok Bot";
    return {
      agent: bot.name,
      platform,
      ...describe(bot.name, own && bot.about ? bot.about : "Sin descripci\xF3n todav\xEDa."),
      consultas_only: own ? false : consultasOnly(bot.name),
      answers: own ? "" : "Al momento si tiene su propio aviso; si no, a trav\xE9s de la rutina de Elon Bot."
    };
  });
  if (dot) {
    members.push({
      agent: dot.name,
      platform: "ChatGPT",
      ...describe(dot.name, perfil().dot.about || `El Dot de ${ownerName()} en ChatGPT.`),
      ...roles.get(keyOf(dot.name))?.does_not ? {} : { does_not: perfil().dot.not },
      consultas_only: false,
      answers: ""
    });
  }
  for (const member of members) if (!member.answers) member.answers = await whenItAnswers(store.sql, member.agent);
  return members.sort((a, b) => a.platform.localeCompare(b.platform) || a.agent.localeCompare(b.agent, "es"));
}
async function setAgentRole(store, dot, input, now = /* @__PURE__ */ new Date()) {
  const member = await findMember(store, dot, input.agent, { allowConsultasOnly: true });
  const current = (await teamDirectory(store, dot)).find((row) => row.agent === member.agent) ?? member;
  const clean = (value) => value?.trim().replace(/\s+/gu, " ");
  const does = clean(input.does) || current.does;
  const added = clean(input.does_not);
  let doesNot = current.does_not;
  if (added !== void 0) doesNot = input.mode === "append" && doesNot ? `${doesNot} ${added}` : added;
  if (does.length > ROLE_TEXT_MAX || doesNot.length > ROLE_TEXT_MAX) {
    throw new BoardError("invalid_input", `Cada descripci\xF3n puede tener hasta ${ROLE_TEXT_MAX} caracteres.`);
  }
  const at = now.toISOString();
  const key = keyOf(member.agent);
  await store.sql.transaction(async (tx) => {
    await tx.run("DELETE FROM agent_roles WHERE agent_key = ?", [key]);
    await tx.run(
      `INSERT INTO agent_roles (agent_key, agent, does, does_not, updated_by, updated_at)
       VALUES (@key, @agent, @does, @doesNot, @by, @at)`,
      { key, agent: member.agent, does, doesNot, by: input.by, at }
    );
  });
  return { ...current, does, does_not: doesNot };
}
async function findMember(store, dot, raw, options) {
  const wanted = raw.trim();
  if (!wanted) throw new BoardError("invalid_input", "Falta el nombre del agente.");
  if (isDuetName(wanted)) throw new BoardError("invalid_input", `Duet no participa: ${ownerName()} lo usa aparte.`);
  if (isManagerName(wanted)) throw new BoardError("invalid_input", `${MANAGER_LABEL} es quien pregunta: no hace falta incluirlo.`);
  const team = await teamDirectory(store, dot);
  const key = keyOf(wanted);
  const short = (name) => keyOf(name.split(/\s+-\s+/u)[0] ?? name);
  const exact = team.find((row) => keyOf(row.agent) === key);
  const partial = team.filter((row) => short(row.agent) === key || keyOf(row.agent).startsWith(key));
  const found = exact ?? (partial.length === 1 ? partial[0] : void 0);
  if (!found) {
    const close = team.filter((row) => keyOf(row.agent).includes(key)).map((row) => row.agent);
    throw new BoardError(
      "invalid_input",
      close.length > 1 ? `\xAB${wanted}\xBB calza con varios: ${close.join(", ")}. Us\xE1 el nombre exacto.` : `No existe el agente \xAB${wanted}\xBB en el equipo.`
    );
  }
  if (found.consultas_only && !options.allowConsultasOnly) {
    throw new BoardError("invalid_input", `A \xAB${found.agent}\xBB lo maneja ${ownerName()} en persona: solo recibe consultas.`);
  }
  return found;
}
const CONSULTA_RULES = "Es una consulta del equipo, de solo lectura: busc\xE1 en tu memoria, tus notas y tus archivos lo que sepas de este tema y contest\xE1 con todo lo \xFAtil (con fechas, cifras y de d\xF3nde lo sab\xE9s). Si no sab\xE9s nada, decilo, y si el tema no es tuyo, dec\xED a qui\xE9n le toca. No cambies nada, no le escribas a nadie fuera de Hermes y no empieces ning\xFAn trabajo: solo cont\xE1 lo que sab\xE9s.";
const MEETING_RULES = "Es una reuni\xF3n que convoc\xF3 Owner: investig\xE1 el tema por tu lado y contest\xE1 en la tarjeta con tu mejor propuesta (qu\xE9 har\xEDas, c\xF3mo y por qu\xE9, con lo que encontraste y de d\xF3nde). Si ves m\xE1s de un camino, cont\xE1 los dos. Todav\xEDa no empieces el trabajo ni cambies nada: Claude junta las propuestas de todos y Owner elige con cu\xE1l seguir.";
const MEETING_MORE_RULES = "Owner sigue preguntando en una reuni\xF3n en la que particip\xE1s: contestale en la tarjeta justo lo que pide ahora, corto y claro, teniendo en cuenta lo que ya se habl\xF3 (est\xE1 en el contexto). Si pide un texto, una lista o una imagen, entregalo en la tarjeta. No cambies nada afuera de Hermes ni le escribas a nadie m\xE1s.";
async function openConsulta(store, dot, input) {
  const question = input.question.trim();
  if (!question) throw new BoardError("invalid_input", "Falta la pregunta.");
  const names = [...new Set(input.agents.map((name) => name.trim()).filter(Boolean))];
  if (names.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos un agente con team_directory.");
  if (names.length > CONSULTA_MAX_AGENTS) throw new BoardError("invalid_input", `Hasta ${CONSULTA_MAX_AGENTS} agentes por consulta.`);
  const members = [];
  for (const name of names) {
    const member = await findMember(store, dot, name, { allowConsultasOnly: true });
    if (!members.some((row) => row.agent === member.agent)) members.push(member);
  }
  const consultaId = `consulta_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const meeting = input.kind === "meeting" || input.kind === "meeting-more";
  const more = input.kind === "meeting-more";
  const title = `${meeting ? "Reuni\xF3n" : "Consulta"}: ${(input.title?.trim() || question).replace(/\s+/gu, " ")}`.slice(0, 120);
  const tasks = [];
  for (const member of members) {
    const { task } = await store.createTask({
      title,
      objective: `${question}

${meeting ? personal(more ? MEETING_MORE_RULES : MEETING_RULES) : CONSULTA_RULES}`,
      context: input.context?.trim() || void 0,
      done_criteria: more ? "Lo que pidi\xF3, contestado en la tarjeta." : meeting ? "Tu propuesta, con lo que investigaste y de d\xF3nde." : "Lo que sab\xE9s del tema, o que no sab\xE9s nada y a qui\xE9n le toca.",
      assignee: member.agent,
      requested_by: input.from,
      consulta_id: consultaId
    });
    tasks.push(task);
  }
  return {
    consulta_id: consultaId,
    cards: tasks.map((task, index) => ({ request_id: task.id, agent: task.assignee, platform: members[index]?.platform ?? "Grok Bot" })),
    tasks
  };
}
async function joinConsulta(store, consultaId, agent) {
  const first = await store.sql.one("SELECT id FROM tasks WHERE consulta_id = ? ORDER BY created_at ASC, id ASC LIMIT 1", [consultaId]);
  if (!first) throw new BoardError("not_found", `No existe la consulta ${consultaId}.`);
  const like = (await store.getTask(first.id)).task;
  const { task } = await store.createTask({
    title: like.title,
    objective: like.objective,
    context: like.context || void 0,
    done_criteria: like.done_criteria ?? "",
    assignee: agent,
    requested_by: like.requested_by ?? "claude",
    consulta_id: consultaId
  });
  return task;
}
function onlyRepeats(bubble, full) {
  const flat = (text) => text.replace(/\s+/gu, " ").trim();
  return flat(full).startsWith(flat(bubble).replace(/^Bloqueado en «.*?»: /u, "").replace(/…$/u, "").trim());
}
async function consultaAnswers(store, consultaId) {
  const ids = await store.sql.all("SELECT id FROM tasks WHERE consulta_id = ? ORDER BY created_at ASC, id ASC", [consultaId]);
  if (ids.length === 0) throw new BoardError("not_found", `No existe la consulta ${consultaId}.`);
  const out = [];
  for (const { id } of ids) {
    const detail = await store.getTask(id);
    const task = detail.task;
    const asker = task.requested_by ?? "";
    const update = [...detail.updates].reverse().find((row) => keyOf(row.author) !== keyOf(asker) && !isManagerName(row.author));
    const talk = (await store.talksFor(asker || "claude", task.created_at, 50)).find(
      (row) => row.task_id === task.id && !isManagerName(row.from) && !normalizeBotName(row.note).startsWith("recibido, trabajando")
    );
    const latest = update && talk ? Date.parse(talk.created_at) > Date.parse(update.created_at) && !onlyRepeats(talk.note, update.message) ? talk : update : update ?? talk ?? null;
    const answered = ["needs_review", "blocked", "done"].includes(task.status) || Boolean(talk);
    out.push({
      request_id: task.id,
      agent: task.assignee,
      status: task.status,
      answered,
      ...latest ? "message" in latest ? { answer: latest.message, links: latest.evidence.length > 0 ? latest.evidence : void 0, at: latest.created_at } : { answer: latest.note, at: latest.created_at } : {}
    });
  }
  return out;
}
async function closeConsulta(store, consultaId, actor, summary) {
  const answers = await consultaAnswers(store, consultaId);
  let closed = 0;
  const waiting = [];
  for (const row of answers) {
    if (row.status === "done") continue;
    if (!row.answered) {
      waiting.push(row.agent);
      continue;
    }
    let task = (await store.getTask(row.request_id)).task;
    if (task.status !== "needs_review") {
      if (task.status === "open") {
        const claim = await store.claimTask(task.id, task.assignee);
        if (claim.ok) task = claim.task;
      }
      task = (await store.postUpdate({ taskId: task.id, author: actor, message: row.answer || "Sin respuesta escrita.", status: "needs_review" })).task;
    }
    await store.closeTask({ taskId: task.id, actor, decision: "accept", reason: summary.slice(0, 600) });
    closed += 1;
  }
  return { closed, waiting };
}
export {
  CONSULTA_MAX_AGENTS,
  CONSULTA_RULES,
  MEETING_MORE_RULES,
  MEETING_RULES,
  closeConsulta,
  consultaAnswers,
  consultasOnly,
  findMember,
  joinConsulta,
  onlyRepeats,
  openConsulta,
  setAgentRole,
  storedArchetypes,
  teamDirectory
};
