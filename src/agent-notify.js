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
async function notifyAgent(store, payload) {
  if (await needsWaking(store.sql, payload.to)) return wake(store, { agent: payload.to, why: whyOf(payload), subject: `${payload.type}:${payload.id}` });
  return postAddressedWebhook(loadChatWebhook(), payload);
}
export {
  findHermesAgent,
  findKitAgent,
  notifyAgent
};
