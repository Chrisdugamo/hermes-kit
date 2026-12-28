import { BoardError } from "./errors.js";
import { linkedFileIds } from "./files.js";
import { readMeeting } from "./meeting-rows.js";
const KEPT = -1;
async function listArchived(sql) {
  return (await sql.all("SELECT id FROM session_shelf WHERE state = 'archived' ORDER BY at DESC")).map((row) => row.id);
}
async function put(sql, id, state, at) {
  await sql.run("INSERT INTO session_shelf (id, state, at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET state = excluded.state, at = excluded.at", [id, state, at]);
}
async function shelve(sql, rawId, action, now = /* @__PURE__ */ new Date()) {
  const id = String(rawId ?? "").trim();
  const meeting = id.startsWith("meet_") ? await readMeeting(sql, id) : null;
  const task = meeting ? void 0 : await sql.one("SELECT id FROM tasks WHERE id = ?", [id]);
  if (!meeting && !task) throw new BoardError("not_found", id.startsWith("meet_") ? "Esa reuni\xF3n ya no existe." : "Esa sesi\xF3n ya no existe.");
  if (action === "archive") await put(sql, id, "archived", now.toISOString());
  else if (action === "restore") await sql.run("DELETE FROM session_shelf WHERE id = ?", [id]);
  else if (action === "delete") await erase(sql, id, now);
  else throw new BoardError("invalid_input", "Eleg\xED archivar, restaurar o eliminar.");
  return { archived: await listArchived(sql) };
}
async function erase(sql, id, now) {
  const blobs = await sql.transaction(async (tx) => {
    const meeting = id.startsWith("meet_") ? await readMeeting(tx, id) : null;
    const cards = [];
    if (meeting) {
      for (const consulta of [meeting.consulta_id, ...meeting.rounds.map((round) => round.consulta_id)]) {
        if (consulta) cards.push(...(await tx.all("SELECT id FROM tasks WHERE consulta_id = ?", [consulta])).map((row) => row.id));
      }
    } else cards.push(id);
    const files = new Set(meeting?.files ?? []);
    const messages = [];
    if (meeting) {
      messages.push(...await tx.all("SELECT id, body FROM chat_messages WHERE meeting_id = ?", [id]));
      const calls = await tx.all("SELECT id, body FROM chat_messages WHERE meeting_id IS NULL AND task_id IS NULL AND author = 'owner'");
      messages.push(...calls.filter((row) => row.body.startsWith("Reuni\xF3n: ") && row.body.endsWith(`meeting_id ${id}.`)));
    }
    for (const card of cards) messages.push(...await tx.all("SELECT id, body FROM chat_messages WHERE task_id = ?", [card]));
    for (const message of messages) {
      linkedFileIds(message.body).forEach((file) => files.add(file));
      (await tx.all("SELECT id FROM chat_attachments WHERE message_id = ?", [message.id])).forEach((row) => files.add(row.id));
    }
    for (const card of cards) {
      const updates = await tx.all("SELECT message, evidence FROM updates WHERE task_id = ?", [card]);
      updates.forEach((row) => linkedFileIds(`${row.message}
${row.evidence}`).forEach((file) => files.add(file)));
    }
    for (const one of /* @__PURE__ */ new Set([id, ...cards])) await put(tx, one, "deleted", now.toISOString());
    for (const card of cards) {
      for (const table of ["updates", "events", "talks", "task_reviews", "session_settings", "session_places"]) await tx.run(`DELETE FROM ${table} WHERE task_id = ?`, [card]);
      await tx.run("UPDATE actors SET current_task_id = NULL WHERE current_task_id = ?", [card]);
      await tx.run("DELETE FROM wakes WHERE subject = ?", [`task:${card}`]);
      await tx.run("DELETE FROM tasks WHERE id = ?", [card]);
    }
    for (const message of messages) {
      await tx.run("DELETE FROM wakes WHERE subject = ?", [`chat:${message.id}`]);
      await tx.run("DELETE FROM chat_messages WHERE id = ?", [message.id]);
    }
    await tx.run("DELETE FROM threads WHERE place = ?", [meeting ? `meeting:${id}` : `task:${id}`]);
    if (meeting) await tx.run("DELETE FROM meetings WHERE id = ?", [id]);
    return removeUnused(tx, files);
  });
  await dropBlobs(blobs);
}
async function removeUnused(tx, files) {
  const gone = [];
  for (const file of files) {
    const row = await tx.one("SELECT blob_url, message_id FROM chat_attachments WHERE id = ?", [file]);
    if (!row) continue;
    if (await stillNamed(tx, file, Number(row.message_id))) {
      await tx.run("UPDATE chat_attachments SET message_id = ? WHERE id = ? AND message_id NOT IN (SELECT id FROM chat_messages)", [KEPT, file]);
      continue;
    }
    await tx.run("DELETE FROM chat_attachments WHERE id = ?", [file]);
    if (row.blob_url && !await tx.one("SELECT id FROM chat_attachments WHERE blob_url = ?", [row.blob_url])) gone.push(row.blob_url);
  }
  return gone;
}
async function stillNamed(tx, file, messageId) {
  if (await tx.one("SELECT id FROM chat_messages WHERE id = ?", [messageId])) return true;
  const like = `%${file}%`;
  return Boolean(
    await tx.one("SELECT id FROM tasks WHERE context LIKE ? OR objective LIKE ?", [like, like]) ?? await tx.one("SELECT id FROM updates WHERE message LIKE ? OR evidence LIKE ?", [like, like]) ?? await tx.one("SELECT id FROM chat_messages WHERE body LIKE ?", [like]) ?? await tx.one("SELECT id FROM memories WHERE body LIKE ?", [like]) ?? await tx.one("SELECT id FROM meetings WHERE files LIKE ?", [like]) ?? await tx.one("SELECT mid FROM biz_messages WHERE files LIKE ? OR draft_files LIKE ?", [like, like]) ?? await tx.one("SELECT rid FROM biz_files WHERE file_id = ? AND (used = 0 OR look = 1)", [file])
  );
}
async function dropBlobs(urls) {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token || urls.length === 0) return;
  try {
    const blob = await import("@vercel/blob");
    await blob.del(urls, { token });
  } catch (error) {
    console.error(`[talk-ai] could not delete ${urls.length} stored file(s): ${error instanceof Error ? error.message : String(error)}`);
  }
}
export {
  KEPT,
  dropBlobs,
  listArchived,
  removeUnused,
  shelve
};
