import { createHash } from "node:crypto";
import { photoCame } from "./business-groups.js";
import { FILE_DELIVERY, partnerFetch, signatureFits } from "./business-link.js";
import { unseal } from "./despertar.js";
import { BoardError } from "./errors.js";
import { HTML_MIME, sniffFile, sniffText, tidyFileName } from "./files.js";
import { dropBlobs, KEPT, removeUnused } from "./shelf.js";
const PARTNER_FILE_MAX = 44e5;
const FILES_MAX = 6;
const PHOTO_MAX = 23e4;
const PER_HOUR = 60;
const PER_DAY_BYTES = 200 * 1024 * 1024;
const HOUR_MS = 60 * 6e4;
const RID = /^[a-f0-9]{24}$/u;
function filesIn(raw) {
  try {
    const found = JSON.parse(raw || "[]");
    return Array.isArray(found) ? found : [];
  } catch {
    return [];
  }
}
const shown = (raw) => filesIn(raw).map((file) => ({ ...file, url: `/api/chat/files/${file.id}` }));
function saidIn(body, files) {
  if (body.trim()) return body;
  const sent = filesIn(files);
  if (sent.length === 0) return "";
  const all = (kind) => sent.every((file) => file.mime.startsWith(kind));
  if (all("image/")) return sent.length === 1 ? "Una foto" : `${sent.length} fotos`;
  if (all("video/")) return sent.length === 1 ? "Un video" : `${sent.length} videos`;
  return sent.length === 1 ? sent[0].name : `${sent.length} archivos`;
}
async function outgoing(store, raw) {
  const ids = Array.isArray(raw) ? [...new Set(raw.map(String))] : [];
  if (ids.length > FILES_MAX) throw new BoardError("invalid_input", `Van hasta ${FILES_MAX} archivos por mensaje.`);
  const found = [];
  for (const id of ids) {
    const meta = RID.test(id) ? await store.attachmentMeta(id) : null;
    if (!meta) throw new BoardError("invalid_input", "Ese archivo ya no est\xE1 en Hermes. Adjuntalo otra vez.");
    if (Number(meta.size) > PARTNER_FILE_MAX) throw new BoardError("invalid_input", `\xAB${meta.name}\xBB pesa m\xE1s de 4 MB: no se le puede mandar a un socio.`);
    if (meta.mime.startsWith(HTML_MIME)) throw new BoardError("invalid_input", `\xAB${meta.name}\xBB es una p\xE1gina: a un socio se le mandan fotos, videos, PDF, documentos y notas.`);
    found.push({ id, name: meta.name, mime: meta.mime, size: Number(meta.size) });
  }
  for (const { id } of found) await store.sql.run("UPDATE chat_attachments SET message_id = ? WHERE id = ? AND message_id = 0", [KEPT, id]);
  return found;
}
async function bytesOf(store, id) {
  const file = await store.getAttachment(id);
  if (file?.bytes?.length) return file.bytes;
  if (!file?.blob_url) return null;
  try {
    const response = await fetch(file.blob_url, { signal: AbortSignal.timeout(8e3) });
    return response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
const print = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function carry(store, partner, files, options) {
  if (files.length === 0) return null;
  const answers = await Promise.all(files.map((file) => postFile(store, partner, { rid: file.id, id: file.id, name: file.name }, options)));
  return answers.find((answer) => !answer.ok) ?? null;
}
async function postFile(store, partner, file, options) {
  const key = unseal(partner.key, options.env ?? process.env);
  if (!key) return { ok: false, status: 0, body: { error: "key" } };
  const bytes = file.bytes ?? await bytesOf(store, file.id ?? "");
  if (!bytes) return { ok: false, status: 0, body: { error: "file_lost" } };
  const about = Buffer.from(JSON.stringify({ from: partner.side, id: file.rid, name: file.name, print: print(bytes), ...file.look ? { look: true } : {} })).toString("base64url");
  return partnerFetch(partner.url, FILE_DELIVERY, { body: bytes, signed: `archivo.${about}`, type: "application/octet-stream", extra: { "x-hermes-archivo": about } }, { link: partner.link, key }, { ...options, timeoutMs: 1e4 });
}
async function getPhoto(sql, partner, photo) {
  return (await sql.one("SELECT file_id FROM biz_files WHERE partner_id = ? AND rid = ? AND look = 1", [partner, photo]))?.file_id ?? null;
}
const no = (status, error) => ({ status, body: { ok: false, error } });
async function receiveFile(store, headers, read, options = {}) {
  const { sql } = store;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const partner = await sql.one("SELECT * FROM biz_partners WHERE link = ? AND state = 'active'", [String(headers.link ?? "")]);
  if (!partner) return no(404, "gone");
  const key = unseal(partner.key, options.env ?? process.env);
  const about = String(headers.about ?? "");
  if (!key || about.length > 4e3 || !signatureFits(key, headers.stamp, `archivo.${about}`, headers.signature, now)) return no(401, "signature");
  let said;
  try {
    said = JSON.parse(Buffer.from(about, "base64url").toString("utf8"));
  } catch {
    return no(400, "body");
  }
  if (said.from !== "a" && said.from !== "b" || said.from === partner.side) return no(401, "signature");
  if (partner.paused) return no(423, "paused");
  const rid = String(said.id ?? "");
  const look = said.look === true;
  if (!RID.test(rid) || look && rid !== String(said.print).slice(0, 24)) return no(400, "body");
  const there = () => sql.one("SELECT file_id FROM biz_files WHERE partner_id = ? AND rid = ?", [partner.id, rid]);
  if (await there()) return { status: 200, body: { ok: true } };
  await sweep(sql, now);
  const lately = await sql.one("SELECT COUNT(*) AS n FROM biz_files WHERE partner_id = ? AND at > ?", [partner.id, new Date(now.getTime() - HOUR_MS).toISOString()]);
  if (Number(lately?.n ?? 0) >= PER_HOUR) return no(429, "too_many");
  const today = await sql.one("SELECT SUM(a.size) AS n FROM biz_files f JOIN chat_attachments a ON a.id = f.file_id WHERE f.partner_id = ? AND f.at > ?", [partner.id, new Date(now.getTime() - 24 * HOUR_MS).toISOString()]);
  if (Number(today?.n ?? 0) >= PER_DAY_BYTES) return no(429, "too_many");
  let bytes;
  try {
    bytes = await read();
  } catch {
    return no(413, "file_size");
  }
  if (bytes.length === 0 || bytes.length > (look ? PHOTO_MAX : PARTNER_FILE_MAX)) return no(413, "file_size");
  if (print(bytes) !== said.print) return no(401, "signature");
  const name = typeof said.name === "string" ? said.name : "";
  const kind = sniffFile(bytes) ?? sniffText(bytes, name);
  if (!kind || kind.mime === HTML_MIME || look && !kind.mime.startsWith("image/")) return no(415, "file_kind");
  const saved = await store.addKeptFile({ name: tidyFileName(name, kind), mime: kind.mime, bytes }, KEPT);
  try {
    await sql.run("INSERT INTO biz_files (partner_id, rid, file_id, look, used, at) VALUES (?, ?, ?, ?, ?, ?)", [partner.id, rid, saved.id, look ? 1 : 0, look ? 1 : 0, now.toISOString()]);
  } catch (error) {
    await discard(sql, [saved.id]);
    if (!await there()) throw error;
    return { status: 200, body: { ok: true } };
  }
  if (look) await photoCame(store, partner.id, options);
  return { status: 200, body: { ok: true } };
}
async function arrived(store, partner, raw) {
  if (raw === void 0 || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > FILES_MAX) return null;
  const found = [];
  for (const rid of new Set(raw.map(String))) {
    const row = await store.sql.one("SELECT file_id FROM biz_files WHERE partner_id = ? AND rid = ? AND look = 0", [partner, rid]);
    const meta = row ? await store.attachmentMeta(row.file_id) : null;
    if (!meta) return null;
    found.push({ id: meta.id, name: meta.name, mime: meta.mime, size: Number(meta.size) });
    await store.sql.run("UPDATE biz_files SET used = 1 WHERE partner_id = ? AND rid = ?", [partner, rid]);
  }
  return found;
}
async function sweep(sql, now) {
  const old = await sql.all("SELECT file_id FROM biz_files WHERE used = 0 AND at < ?", [new Date(now.getTime() - 24 * HOUR_MS).toISOString()]);
  if (old.length === 0) return;
  await sql.run("DELETE FROM biz_files WHERE used = 0 AND at < ?", [new Date(now.getTime() - 24 * HOUR_MS).toISOString()]);
  await discard(sql, old.map((row) => row.file_id));
}
async function discard(sql, ids) {
  if (ids.length === 0) return;
  await dropBlobs(await sql.transaction((tx) => removeUnused(tx, ids)));
  for (const id of ids) await sql.run("DELETE FROM biz_files WHERE file_id = ? AND file_id NOT IN (SELECT id FROM chat_attachments)", [id]);
}
async function forgetSent(sql, partner) {
  const rows = await sql.all("SELECT file_id FROM biz_files WHERE partner_id = ?", [partner]);
  await sql.run("DELETE FROM biz_files WHERE partner_id = ?", [partner]);
  return rows.map((row) => row.file_id);
}
async function filesOfPlace(sql, place) {
  const rows = await sql.all("SELECT files, draft_files FROM biz_messages WHERE partner_id = ?", [place]);
  return [...new Set(rows.flatMap((row) => [...filesIn(row.files), ...filesIn(row.draft_files)].map((file) => file.id)))];
}
export {
  FILES_MAX,
  PARTNER_FILE_MAX,
  arrived,
  carry,
  discard,
  filesIn,
  filesOfPlace,
  forgetSent,
  getPhoto,
  outgoing,
  postFile,
  receiveFile,
  saidIn,
  shown
};
