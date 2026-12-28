import { findHermesAgent, findKitAgent } from "./agent-notify.js";
import { wake } from "./despertar.js";
import { agentKey } from "./expediente.js";
import { currentBots, normalizeBotName } from "./bots.js";
import { loadChatWebhook, postChatWebhook } from "./chat-webhook.js";
import { wakeForChat } from "./claude-cloud.js";
import { isDot, isElonName, loadDot, offLimits, shortName } from "./dot.js";
import { BoardError } from "./errors.js";
import { downloadFile, FILE_PATH, fileIdOf, linkedFileIds, mustBeKnownFile, tidyFileName, withoutFileLinks } from "./files.js";
import { DUET_NAME, isDuetName, isManagerName, MANAGER_LABEL } from "./manager.js";
import { notifyChatReply } from "./push.js";
import { ownerName, ownerSet } from "./perfil.js";
import { executorName } from "./puestos.js";
const DAY_MS = 24 * 60 * 6e4;
const ELON_LABEL = "Elon Bot";
const IMAGE_INLINE_MAX = 24e5;
function isOwner(name) {
  const key = normalizeBotName(name ?? "");
  return key === "owner" || key !== "" && key === normalizeBotName(ownerSet());
}
async function resolveRecipient(store, raw) {
  const wanted = raw?.trim() ?? "";
  const introduced = isManagerName(wanted) ? null : await findKitAgent(store.sql, wanted);
  if (introduced) return { kind: "kit", name: introduced.name, stored: introduced.name };
  if (!wanted || isElonName(wanted)) {
    const here = await executorName(store.sql);
    return here === ELON_LABEL ? { kind: "elon", name: ELON_LABEL, stored: null } : { kind: "kit", name: here, stored: here };
  }
  if (offLimits(wanted)) {
    throw new BoardError("invalid_input", `A \xAB${wanted}\xBB lo maneja ${ownerName()} en persona: no se le escribe por Hermes.`);
  }
  if (isManagerName(wanted)) return { kind: "manager", name: MANAGER_LABEL, stored: MANAGER_LABEL };
  if (isDuetName(wanted)) return { kind: "duet", name: DUET_NAME, stored: DUET_NAME };
  const dot = loadDot();
  if (dot && isDot(wanted)) return { kind: "dot", name: dot.name, stored: dot.name };
  const own = await findHermesAgent(store.sql, wanted);
  if (own) return { kind: "mac", name: own.name, stored: own.name };
  const bots = (await currentBots(store.sql)).filter((bot) => !bot.do_not_touch && !offLimits(bot.name));
  const key = normalizeBotName(wanted);
  const hit = bots.find((bot) => normalizeBotName(bot.name) === key) ?? bots.find((bot) => normalizeBotName(shortName(bot.name)) === normalizeBotName(shortName(wanted)));
  if (!hit) throw new BoardError("invalid_input", `No existe el agente \xAB${wanted}\xBB en Hermes.`);
  return { kind: "grok", name: hit.name, stored: hit.name };
}
function withQuote(text, quote) {
  return quote ? `${ownerName()} responde a esto que dijo ${quote.author}: \xAB${quote.text}\xBB

${text}` : text;
}
async function chatFromOwner(store, input) {
  const recipient = await resolveRecipient(store, input.to);
  const message = await store.addChat({
    author: "owner",
    agent: recipient.stored,
    text: input.text,
    attachments: input.attachments,
    attachmentIds: input.attachmentIds,
    taskId: input.taskId ?? null,
    quote: input.quote ?? null
  });
  if (recipient.kind === "manager") return { message, to: recipient.name, notified: await wakeForChat(store, message, { model: input.model }) };
  if (recipient.kind === "duet") return { message, to: recipient.name, notified: null };
  if (recipient.kind === "dot" || recipient.kind === "mac" || recipient.kind === "kit") {
    const sent2 = await wake(store, { agent: recipient.name, why: `${ownerName()} te escribi\xF3${message.task_id ? " en una sesi\xF3n" : ""}.`, subject: `chat:${message.id}` });
    return { message, to: recipient.name, notified: sent2?.ok ? true : null };
  }
  const sent = await postChatWebhook(loadChatWebhook(), {
    id: message.id,
    to: recipient.kind === "elon" ? void 0 : recipient.name,
    text: input.notice ?? withQuote(message.text, message.quote),
    task_id: message.task_id,
    attachments: message.attachments.map((file) => ({ name: file.name, url: file.url, size: file.size })),
    created_at: message.created_at
  });
  return { message, to: recipient.name, notified: sent ? sent.ok : false };
}
async function fileForModel(store, raw) {
  const id = fileIdOf(raw);
  const meta = id ? await store.attachmentMeta(id) : null;
  if (!id || !meta) throw new BoardError("invalid_input", "No existe ese archivo en Hermes. Pas\xE1 el file_id o el enlace tal como vino.");
  const card = { file_id: meta.id, name: meta.name, kind: meta.mime, size: meta.size, link: meta.url };
  if (!/^image\/(png|jpeg|webp|gif)$/u.test(meta.mime) || meta.size > IMAGE_INLINE_MAX) return { meta: card, image: null };
  const file = await store.getAttachment(id);
  let bytes = file?.bytes ?? null;
  if ((!bytes || bytes.length === 0) && file?.blob_url) {
    const response = await fetch(file.blob_url);
    bytes = response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  }
  return { meta: card, image: bytes && bytes.length > 0 ? { data: bytes.toString("base64"), mimeType: meta.mime } : null };
}
async function filesToSend(store, ids) {
  const attachments = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of ids ?? []) {
    const id = fileIdOf(raw);
    const meta = id ? await store.attachmentMeta(id) : null;
    if (!id || !meta) throw new BoardError("invalid_input", `No existe el archivo \xAB${raw}\xBB en Hermes.`);
    if (seen.has(id)) continue;
    seen.add(id);
    attachments.push({ name: meta.name, url: meta.url, size: meta.size });
  }
  const lines = attachments.length > 0 ? `Archivos adjuntos:
${attachments.map((file) => `- ${file.name}: ${file.url}`).join("\n")}` : "";
  return { lines, attachments };
}
async function filesFromUrls(urls) {
  const files = [];
  for (const url of urls ?? []) {
    const bytes = await downloadFile(url);
    let name = "";
    try {
      name = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
    } catch {
      name = "";
    }
    const kind = mustBeKnownFile(bytes, name);
    files.push({ name: tidyFileName(name, kind), mime: kind.mime, bytes });
  }
  return files;
}
const ARTIFACT_MAX_CHARS = 4e5;
function pageAsFile(html, name) {
  const bytes = Buffer.from(html, "utf8");
  const kind = mustBeKnownFile(bytes, "pagina.html");
  if (!/<(?:!doctype html|html)[\s>]/iu.test(html.slice(0, 2e3))) {
    throw new BoardError("invalid_input", "La p\xE1gina tiene que ser un documento HTML completo: empez\xE1 con <!doctype html>.");
  }
  const base = tidyFileName(name || "artefacto.html", kind).replace(/\.[a-z0-9]{2,5}$/iu, "");
  return { name: `${base}.html`, mime: kind.mime, bytes };
}
async function chatToOwner(store, input) {
  const who = await resolveRecipient(store, input.from);
  const shown = await linkedFilesAsAttachments(store, input);
  const last = await lastPlace(store, who);
  const taskId = input.taskId !== void 0 ? input.taskId : input.meetingId ? null : last?.task_id ?? null;
  const meetingId = taskId ? null : input.meetingId !== void 0 ? input.meetingId : last?.meeting_id ?? null;
  const message = await store.addChat({
    author: who.kind === "manager" || who.kind === "duet" ? "claude" : who.kind === "dot" ? "dot" : "elon",
    agent: who.kind === "grok" || who.kind === "duet" || who.kind === "mac" || who.kind === "kit" ? who.name : null,
    text: shown.text,
    attachments: input.attachments,
    attachmentIds: shown.attachmentIds,
    taskId,
    meetingId,
    choices: input.choices ?? null
  });
  await notifyChatReply(store, message.text, shortName(who.name));
  if (taskId && message.attachments.length > 0) {
    await deliveredByMessage(store, who.name, taskId, "Entreg\xF3 el archivo en la sesi\xF3n.", message.attachments.map((file) => file.id));
  }
  return message;
}
async function deliveredByMessage(store, from, taskId, text, fileIds) {
  const { task } = await store.getTask(taskId);
  const holder = task.claimed_by || task.assignee;
  if (agentKey(holder) !== agentKey(from) || !["open", "claimed", "in_progress"].includes(task.status)) return false;
  await store.postUpdate({
    taskId: task.id,
    author: isManagerName(from) ? "claude" : from,
    message: text,
    status: "needs_review",
    evidence: fileIds.map((id) => `${FILE_PATH}${id}`)
  });
  return true;
}
async function lastPlace(store, who) {
  const last = await store.latestFromOwner(who.stored);
  return last && Date.now() - Date.parse(last.created_at) < DAY_MS ? last : null;
}
async function linkedFilesAsAttachments(store, input) {
  const ids = [...new Set(input.attachmentIds ?? [])];
  let room = 6 - (input.attachments?.length ?? 0) - ids.length;
  const moved = /* @__PURE__ */ new Set();
  for (const id of linkedFileIds(input.text)) {
    if (room <= 0) break;
    if (ids.includes(id)) {
      moved.add(id);
      continue;
    }
    if (!await store.attachmentMeta(id)) continue;
    ids.push(id);
    moved.add(id);
    room -= 1;
  }
  return { text: moved.size > 0 ? withoutFileLinks(input.text, moved) : input.text, attachmentIds: ids };
}
async function notesFromOwner(store, who, now = Date.now()) {
  const all = await store.listChat({ limit: 100 });
  const mine = (message) => who.kind === "manager" ? message.author === "claude" && !message.agent : who.kind === "duet" ? message.author === "claude" && message.agent === DUET_NAME : who.kind === "dot" ? message.author === "dot" : message.author === "elon" && message.agent === who.stored;
  return all.filter((message) => message.author === "owner" && message.agent === who.stored && now - Date.parse(message.created_at) < DAY_MS).map((message) => ({
    message_id: message.id,
    text: message.text,
    at: message.created_at,
    ...message.task_id ? { task_id: message.task_id } : {},
    ...message.meeting_id ? { meeting_id: message.meeting_id } : {},
    ...message.quote ? { quote: message.quote } : {},
    files: message.attachments.length > 0 ? message.attachments.map((file) => ({ file_id: file.id, name: file.name, kind: file.mime, link: file.url })) : void 0,
    answered: all.some((later) => later.id > message.id && mine(later))
  }));
}
export {
  ARTIFACT_MAX_CHARS,
  ELON_LABEL,
  chatFromOwner,
  chatToOwner,
  deliveredByMessage,
  fileForModel,
  filesFromUrls,
  filesToSend,
  isOwner,
  notesFromOwner,
  pageAsFile,
  resolveRecipient,
  withQuote
};
