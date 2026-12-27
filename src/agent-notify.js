import { listHermesAgents, listKitAgents, normalizeBotName } from "./bots.js";
import { loadChatWebhook, postAddressedWebhook } from "./chat-webhook.js";
import { needsWaking, wake } from "./despertar.js";
function shortKey(name) {
  return normalizeBotName(name.split(/\s+-\s+/u)[0] ?? name);
}
async function findHermesAgent(sql, name) {
  const wanted = String(name ?? "").trim();
  if (!wanted) return null;
  const agents = await listHermesAgents(sql);
  const key = normalizeBotName(wanted);
  return agents.find((agent) => normalizeBotName(agent.name) === key) ?? agents.find((agent) => shortKey(agent.name) === shortKey(wanted)) ?? null;
}
async function findKitAgent(sql, name) {
  const wanted = String(name ?? "").trim();
  if (!wanted) return null;
  const agents = await listKitAgents(sql);
  const key = normalizeBotName(wanted);
  return agents.find((agent) => normalizeBotName(agent.name) === key) ?? agents.find((agent) => shortKey(agent.name) === shortKey(wanted)) ?? null;
}
function whyOf(payload) {
  if (payload.type === "task") return payload.title ? `Te pidieron algo: \xAB${payload.title}\xBB.` : "Te pidieron algo.";
  return "Te mandaron un mensaje.";
}
async function notifyAgent(store, payload, model) {
  if (await needsWaking(store.sql, payload.to)) return wake(store, { agent: payload.to, why: whyOf(payload), subject: `${payload.type}:${payload.id}`, model });
  return postAddressedWebhook(loadChatWebhook(), payload);
}
async function notifyCards(store, tasks, from, consultaId, extra = {}) {
  const notified = {};
  const files = extra.attachments ?? [];
  const lines = files.length ? `

Archivos adjuntos (se bajan con el token de Hermes, cabecera Authorization: Bearer):
${files.map((file) => `- ${file.name}: ${file.url}`).join("\n")}` : "";
  await Promise.all(tasks.map(async (task) => {
    const sent = await notifyAgent(store, {
      type: "task",
      from,
      to: task.assignee,
      id: task.id,
      title: task.title,
      text: `${task.objective}${lines}`,
      parent: null,
      task_id: task.id,
      consulta_id: consultaId,
      read_only: true,
      ...files.length ? { attachments: files } : {},
      created_at: task.created_at
    }, extra.models?.[task.assignee]);
    notified[task.assignee] = sent ? sent.ok : await needsWaking(store.sql, task.assignee) ? null : false;
  }));
  return notified;
}
export {
  findHermesAgent,
  findKitAgent,
  notifyAgent,
  notifyCards
};
