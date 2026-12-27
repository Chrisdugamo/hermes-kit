import { listHermesAgents, listKitAgents, normalizeBotName } from "./bots.js";
import { loadChatWebhook, postAddressedWebhook } from "./chat-webhook.js";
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
async function notifyAgent(store, payload) {
  if (await findHermesAgent(store.sql, payload.to) || await findKitAgent(store.sql, payload.to)) return null;
  return postAddressedWebhook(loadChatWebhook(), payload);
}
export {
  findHermesAgent,
  findKitAgent,
  notifyAgent
};
