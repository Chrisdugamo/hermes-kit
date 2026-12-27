import { notifyAgent } from "./agent-notify.js";
import { botsSyncedAt, currentBots, normalizeBotName } from "./bots.js";
import { offLimits, shortName } from "./dot.js";
import { BoardError } from "./errors.js";
import { ownerName } from "./perfil.js";
const ELON = "Elon Bot";
const ROUTINE_TEXT_MAX = 600;
async function grokAgent(store, name) {
  const key = normalizeBotName(name);
  const bot = (await currentBots(store.sql)).find((row) => normalizeBotName(row.name) === key);
  if (!bot || bot.kind || bot.kit || bot.do_not_touch || offLimits(bot.name)) return null;
  return bot;
}
async function pendingRoutineRequests(store, agent) {
  const synced = await botsSyncedAt(store.sql);
  const rows = await store.sql.all(
    "SELECT task_id, agent, routine, turn_on, body, created_at FROM routine_requests WHERE agent_key = ? ORDER BY created_at",
    [normalizeBotName(agent)]
  );
  return rows.filter((row) => !synced || row.created_at > synced).map((row) => ({
    task_id: row.task_id,
    agent: row.agent,
    routine: row.routine,
    turn_on: row.turn_on === null ? null : row.turn_on === 1,
    text: row.body,
    created_at: row.created_at
  }));
}
async function requestRoutineChange(store, input, now = /* @__PURE__ */ new Date()) {
  const bot = await grokAgent(store, String(input.name ?? "").trim());
  if (!bot) throw new BoardError("invalid_input", "Las rutinas se cambian desde Hermes solo en los agentes de Grok Bot.");
  const short = shortName(bot.name);
  const routineName = typeof input.routine === "string" ? input.routine.trim() : "";
  let title;
  let objective;
  let done;
  let routine = null;
  let turnOn = null;
  let body = "";
  if (routineName) {
    const found = (bot.routines ?? []).find((row) => normalizeBotName(row.name) === normalizeBotName(routineName));
    if (!found) throw new BoardError("not_found", `${short} no tiene una rutina \xAB${routineName}\xBB en Grok Bot.`);
    if (typeof input.on !== "boolean") throw new BoardError("invalid_input", "Falta si la rutina queda prendida o apagada.");
    routine = found.name;
    turnOn = input.on;
    title = `${turnOn ? "Activar" : "Pausar"} la rutina \xAB${found.name}\xBB de ${short}`;
    objective = [
      `${ownerName()} ${turnOn ? "prendi\xF3" : "apag\xF3"} en Hermes la rutina \xAB${found.name}\xBB (${found.when || "sin horario"}) de ${bot.name}.`,
      `${turnOn ? "Activala" : "Pausala"} en Grok Bot y despu\xE9s mand\xE1 la lista completa de agentes a Hermes con POST /api/bots/sync (con about y routines), para que su ficha quede igual que en Grok Bot.`
    ].join("\n");
    done = `En Grok Bot la rutina \xAB${found.name}\xBB de ${short} est\xE1 ${turnOn ? "activa" : "pausada"}, y la ficha de Hermes lo muestra.`;
  } else {
    body = String(input.text ?? "").replace(/\r\n?/gu, "\n").trim();
    if (!body) throw new BoardError("invalid_input", "Cont\xE1 qu\xE9 rutina quer\xE9s y cu\xE1ndo tiene que correr.");
    if (body.length > ROUTINE_TEXT_MAX) throw new BoardError("invalid_input", `El pedido pasa de ${ROUTINE_TEXT_MAX} letras.`);
    title = `Rutina nueva para ${short}`;
    objective = [
      `${ownerName()} pide en Hermes una rutina nueva para ${bot.name} en Grok Bot: ${body}`,
      "Creala en Grok Bot (con un nombre corto y cu\xE1ndo corre) y despu\xE9s mand\xE1 la lista completa de agentes a Hermes con POST /api/bots/sync (con about y routines), para que aparezca en su ficha."
    ].join("\n");
    done = `La rutina nueva est\xE1 en Grok Bot y aparece en la ficha de ${short} en Hermes.`;
  }
  const { task } = await store.createTask({ title, objective, done_criteria: done, assignee: ELON, requested_by: "owner" });
  await store.sql.run(
    "INSERT INTO routine_requests (task_id, agent_key, agent, routine, turn_on, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [task.id, normalizeBotName(bot.name), bot.name, routine, turnOn === null ? null : turnOn ? 1 : 0, body, now.toISOString()]
  );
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
  return { task, notified: sent ? sent.ok : false };
}
export {
  ROUTINE_TEXT_MAX,
  grokAgent,
  pendingRoutineRequests,
  requestRoutineChange
};
