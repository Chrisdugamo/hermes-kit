import { BoardError } from "./errors.js";
const UPLOAD_MAX_BYTES = 44e5;
const DOWNLOAD_MAX_BYTES = 10 * 1024 * 1024;
const FILE_PATH = "/api/chat/files/";
const FILE_LINK = /(?:https?:\/\/[^\s"'<>\\]+)?\/api\/chat\/files\/([a-f0-9]{24})/gu;
function throughDoor(text, base) {
  return text.replace(FILE_LINK, (_all, id) => `${base}${id}`);
}
function fileIdOf(value) {
  return /(?:\/files\/|^file:|^)([a-f0-9]{24})\/?$/u.exec(value.trim())?.[1] ?? null;
}
const LINK_TO_FILE = String.raw`(?:https?:\/\/[^\s()<>"'\[\]]+?)?\/(?:[^\s()<>"'\[\]]*\/)?files\/([a-f0-9]{24})(?![a-z0-9])\/?`;
const MARKDOWN_FILE = new RegExp(String.raw`!?\[([^\]\n]{0,300})\]\(\s*<?${LINK_TO_FILE}>?\s*\)`, "gu");
const BARE_FILE = new RegExp(LINK_TO_FILE, "gu");
function linkedFileIds(text) {
  const ids = /* @__PURE__ */ new Set();
  for (const found of text.matchAll(MARKDOWN_FILE)) ids.add(found[2]);
  for (const found of text.matchAll(BARE_FILE)) ids.add(found[1]);
  return [...ids];
}
function withoutFileLinks(text, ids) {
  return text.replace(MARKDOWN_FILE, (all, words, id) => ids.has(id) ? words.trim() : all).replace(BARE_FILE, (all, id) => ids.has(id) ? "" : all).replace(/\(\s*\)|<\s*>/gu, "").replace(/[ \t]+$/gmu, "").replace(/\n{3,}/gu, "\n\n").trim();
}
function sniffFile(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0] === 137 && bytes.subarray(1, 4).toString("latin1") === "PNG") return { mime: "image/png", ext: "png" };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { mime: "image/jpeg", ext: "jpg" };
  const head = bytes.subarray(0, 12).toString("latin1");
  if (head.startsWith("GIF8")) return { mime: "image/gif", ext: "gif" };
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (head.startsWith("%PDF")) return { mime: "application/pdf", ext: "pdf" };
  if (head.slice(4, 8) === "ftyp") {
    const brand = head.slice(8, 12).toLowerCase();
    if (brand.startsWith("hei") || brand === "mif1" || brand === "msf1") return { mime: "image/heic", ext: "heic" };
    if (brand.startsWith("qt")) return { mime: "video/quicktime", ext: "mov" };
    return { mime: "video/mp4", ext: "mp4" };
  }
  return null;
}
function mustBeKnownFile(bytes) {
  const kind = sniffFile(bytes);
  if (!kind) throw new BoardError("invalid_input", "Solo se aceptan im\xE1genes (PNG, JPG, WEBP, GIF, HEIC), PDF o video MP4/MOV.");
  return kind;
}
function tidyFileName(raw, kind) {
  const base = (raw ?? "").split(/[\\/]/u).pop().replace(/[\r\n"<>|?*]/gu, "").trim().slice(0, 120);
  if (!base) return `archivo.${kind.ext}`;
  return /\.[a-z0-9]{2,5}$/iu.test(base) ? base : `${base}.${kind.ext}`;
}
async function downloadFile(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new BoardError("invalid_input", "La direcci\xF3n del archivo no es v\xE1lida.");
  }
  const host = url.hostname.toLowerCase();
  const local = host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost") || !host.includes(".");
  const numeric = /^[\d.]+$/u.test(host) || host.includes(":");
  if (url.protocol !== "https:" || local || numeric) {
    throw new BoardError("invalid_input", "Solo se pueden traer archivos de una direcci\xF3n https p\xFAblica.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2e4);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "follow" });
    if (!response.ok) throw new BoardError("invalid_input", `No se pudo bajar el archivo (respuesta ${response.status}).`);
    if (Number(response.headers.get("content-length") ?? 0) > DOWNLOAD_MAX_BYTES) {
      throw new BoardError("invalid_input", "El archivo pesa m\xE1s de 10 MB.");
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > DOWNLOAD_MAX_BYTES) throw new BoardError("invalid_input", "El archivo pesa m\xE1s de 10 MB.");
    return bytes;
  } catch (error) {
    if (error instanceof BoardError) throw error;
    throw new BoardError("invalid_input", "No se pudo bajar el archivo: la direcci\xF3n no respondi\xF3 a tiempo.");
  } finally {
    clearTimeout(timer);
  }
}
function firstFormFile(body, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/iu.exec(contentType);
  const boundary = (match?.[1] ?? match?.[2] ?? "").trim();
  if (!boundary) return null;
  const mark = Buffer.from(`--${boundary}`);
  let at = body.indexOf(mark);
  while (at !== -1) {
    const start = at + mark.length;
    if (body.subarray(start, start + 2).toString("latin1") === "--") return null;
    const headEnd = body.indexOf("\r\n\r\n", start);
    const next = headEnd === -1 ? -1 : body.indexOf(mark, headEnd + 4);
    if (headEnd === -1 || next === -1) return null;
    const head = body.subarray(start, headEnd).toString("utf8");
    const name = /filename="([^"]*)"/iu.exec(head)?.[1] ?? "";
    if (name) return { name, bytes: body.subarray(headEnd + 4, next - 2) };
    at = next;
  }
  return null;
}
export {
  DOWNLOAD_MAX_BYTES,
  FILE_PATH,
  UPLOAD_MAX_BYTES,
  downloadFile,
  fileIdOf,
  firstFormFile,
  linkedFileIds,
  mustBeKnownFile,
  sniffFile,
  throughDoor,
  tidyFileName,
  withoutFileLinks
};
