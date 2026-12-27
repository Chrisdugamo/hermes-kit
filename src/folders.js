import { randomBytes } from "node:crypto";
import { BoardError } from "./errors.js";
const FOLDER_NAME_MAX = 60;
const FOLDERS_MAX = 60;
function cleanName(value) {
  const name = String(value ?? "").replace(/\s+/gu, " ").trim();
  if (!name) throw new BoardError("invalid_input", "La carpeta necesita un nombre.");
  if (name.length > FOLDER_NAME_MAX) throw new BoardError("invalid_input", `El nombre de la carpeta pasa de ${FOLDER_NAME_MAX} letras.`);
  return name;
}
function sameName(a, b) {
  const key = (value) => value.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
  return key(a) === key(b);
}
async function mustFolder(sql, id) {
  const row = await sql.one("SELECT id, name, position, created_at FROM session_folders WHERE id = @id", { id });
  if (!row) throw new BoardError("not_found", "Esa carpeta ya no existe.");
  return { ...row, position: Number(row.position) };
}
async function refuseTwin(sql, name, except) {
  const rows = await sql.all("SELECT id, name FROM session_folders");
  if (rows.some((row) => row.id !== except && sameName(row.name, name))) {
    throw new BoardError("invalid_input", `Ya ten\xE9s una carpeta \xAB${name}\xBB.`);
  }
}
async function listFolders(sql) {
  const folders = await sql.all("SELECT id, name, position, created_at FROM session_folders ORDER BY position ASC, created_at ASC");
  const rows = await sql.all("SELECT task_id, folder_id FROM session_places");
  const known = new Set(folders.map((folder) => folder.id));
  const places = {};
  for (const row of rows) if (known.has(row.folder_id)) places[row.task_id] = row.folder_id;
  return { folders: folders.map((folder) => ({ ...folder, position: Number(folder.position) })), places };
}
async function createFolder(sql, rawName, now = /* @__PURE__ */ new Date()) {
  const name = cleanName(rawName);
  await refuseTwin(sql, name);
  const count = await sql.one("SELECT COUNT(*) AS n FROM session_folders");
  if (Number(count?.n ?? 0) >= FOLDERS_MAX) throw new BoardError("invalid_input", `Ya hay ${FOLDERS_MAX} carpetas: borr\xE1 alguna antes de crear otra.`);
  const last = await sql.one("SELECT MAX(position) AS p FROM session_folders");
  const folder = {
    id: `fld_${randomBytes(8).toString("hex")}`,
    name,
    position: Number(last?.p ?? -1) + 1,
    created_at: now.toISOString()
  };
  await sql.run(
    "INSERT INTO session_folders (id, name, position, created_at, updated_at) VALUES (@id, @name, @position, @at, @at)",
    { id: folder.id, name: folder.name, position: folder.position, at: folder.created_at }
  );
  return folder;
}
async function renameFolder(sql, id, rawName, now = /* @__PURE__ */ new Date()) {
  const folder = await mustFolder(sql, id);
  const name = cleanName(rawName);
  await refuseTwin(sql, name, id);
  await sql.run("UPDATE session_folders SET name = @name, updated_at = @at WHERE id = @id", { id, name, at: now.toISOString() });
  return { ...folder, name };
}
async function deleteFolder(sql, id) {
  await mustFolder(sql, id);
  await sql.transaction(async (tx) => {
    await tx.run("DELETE FROM session_places WHERE folder_id = @id", { id });
    await tx.run("DELETE FROM session_folders WHERE id = @id", { id });
  });
}
async function placeTask(sql, taskId, folderId, now = /* @__PURE__ */ new Date()) {
  const task = String(taskId ?? "").trim();
  if (!task) throw new BoardError("invalid_input", "Falta la tarea.");
  const exists = await sql.one("SELECT id FROM tasks WHERE id = @id", { id: task });
  if (!exists) throw new BoardError("not_found", "Esa tarea no existe.");
  if (folderId === null) {
    await sql.run("DELETE FROM session_places WHERE task_id = @task", { task });
    return;
  }
  await mustFolder(sql, folderId);
  await sql.transaction(async (tx) => {
    await tx.run("DELETE FROM session_places WHERE task_id = @task", { task });
    await tx.run("INSERT INTO session_places (task_id, folder_id, placed_at) VALUES (@task, @folder, @at)", {
      task,
      folder: folderId,
      at: now.toISOString()
    });
  });
}
export {
  FOLDERS_MAX,
  FOLDER_NAME_MAX,
  createFolder,
  deleteFolder,
  listFolders,
  placeTask,
  renameFolder
};
