import { listKitAgents, normalizeBotName } from "./bots.js";
import { loadChatWebhook } from "./chat-webhook.js";
import { isDot, loadDot } from "./dot.js";
import { MANAGER_LABEL } from "./manager.js";
import { ownerName } from "./perfil.js";
const JOBS = {
  claude: {
    label: "Cerebro",
    does: "Piensa, reparte el trabajo y revisa lo que entregan los dem\xE1s.",
    told: "You are the brain of the team: you think, split the work, hand each piece to whoever holds that job, and review what comes back."
  },
  grok: {
    label: "Ejecutor",
    does: "Hace el trabajo en su computadora: archivos, programas, p\xE1ginas y env\xEDos. Abre a las dem\xE1s IAs cuando Hermes se lo pide.",
    told: "You are the executor of the team: you do the work on your computer (files, programs, websites, code), you send out what the request says to send, and you open the other AIs when Hermes asks you to. What needs an image goes to whoever makes the images; what needs a decision goes back to the brain."
  },
  chatgpt: {
    label: "Im\xE1genes",
    does: "Hace las im\xE1genes, el dise\xF1o y las fotos.",
    told: "You make the images of the team: art, design and photos. Deliver the finished file on the card of that work."
  },
  gemini: {
    label: "Investigaci\xF3n",
    does: "Busca y compara informaci\xF3n, y da una segunda opini\xF3n.",
    told: "You do the research of the team: you look things up, compare them, say where each thing comes from, and give a second opinion when asked."
  }
};
const ELON = "Elon Bot";
const ORDER = ["claude", "grok", "chatgpt", "gemini"];
function mainOf(agents, platform) {
  const mine = agents.filter((agent) => agent.platform === platform);
  return mine.find((agent) => agent.main) ?? mine.find((agent) => /\b(general|asistente|principal|ejecutor)/u.test(normalizeBotName(`${agent.name} ${agent.about}`))) ?? mine[0] ?? null;
}
async function jobHolders(sql) {
  const agents = await listKitAgents(sql);
  const of = (platform) => mainOf(agents, platform)?.name ?? null;
  return {
    claude: MANAGER_LABEL,
    grok: loadChatWebhook() ? ELON : of("grok"),
    chatgpt: loadDot()?.name ?? of("chatgpt"),
    gemini: of("gemini")
  };
}
async function executorName(sql) {
  return (await jobHolders(sql)).grok ?? ELON;
}
async function imagesName(sql, wanted) {
  const key = normalizeBotName(wanted);
  return key === "chatgpt" || key === "dot" || isDot(wanted) ? (await jobHolders(sql)).chatgpt : null;
}
function jobOf(holders, name) {
  const key = normalizeBotName(name);
  const platform = ORDER.find((id) => holders[id] !== null && normalizeBotName(holders[id]) === key);
  return platform ? JOBS[platform] : null;
}
async function teamWords(sql, platform, name) {
  const holders = await jobHolders(sql);
  const job = jobOf(holders, name) ?? (holders[platform] === null ? JOBS[platform] : null);
  const others = ORDER.filter((id) => holders[id] !== null && normalizeBotName(holders[id]) !== normalizeBotName(name));
  return {
    job: job ? `Your job on this team, already decided, do not ask ${ownerName()} about it: ${job.told}` : "You keep your own speciality on this team: what the owner made you for.",
    team: others.length ? `Who does what: ${others.map((id) => `"${holders[id]}" is \xAB${JOBS[id].label}\xBB (${JOBS[id].does})`).join(" ")} Any other agent has its own speciality: team_directory says which.` : ""
  };
}
async function jobChat(sql) {
  const holders = await jobHolders(sql);
  if (!holders.grok && !holders.chatgpt && !holders.gemini) return [];
  return ORDER.flatMap((id) => holders[id] ? [{ to: holders[id], hint: JOBS[id].label }] : []);
}
export {
  JOBS,
  executorName,
  imagesName,
  jobChat,
  jobHolders,
  jobOf,
  mainOf,
  teamWords
};
