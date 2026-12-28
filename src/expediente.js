import { normalizeBotName } from "./bots.js";
import { fileIdOf, linkedFileIds } from "./files.js";
import { isManagerName } from "./manager.js";
import { joinTopics, topicTasks } from "./tema.js";
const PROOF_PREFIX = "Comprobante: ";
const DIRECT_FILE = /^archivo:\s*(\S.*)$/iu;
const FILE_NAME = /([^\\/?#]+\.(?:png|jpe?g|webp|gif|heic|svg|psd|pdf|docx?|xlsx?|pptx?|csv|zip|mp4|mov|mp3|wav))(?:[?#].*)?$/iu;
function agentKey(name) {
  const value = name?.trim() ?? "";
  if (!value) return "";
  if (isManagerName(value)) return "claude";
  const key = normalizeBotName(value.split(/\s+-\s+/u)[0] ?? value);
  return key === "grok" || key === "elon" ? "elon bot" : key;
}
function evidenceOf(raw) {
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
}
function filesHandedOver(update) {
  const ids = /* @__PURE__ */ new Set();
  for (const item of evidenceOf(update.evidence)) {
    if (item.startsWith(PROOF_PREFIX)) continue;
    const id = fileIdOf(item);
    if (id) ids.add(id);
    else for (const linked of linkedFileIds(item)) ids.add(linked);
  }
  for (const id of linkedFileIds(update.message)) ids.add(id);
  return [...ids];
}
function directIn(update) {
  return evidenceOf(update.evidence).flatMap((item) => {
    const text = item.trim();
    if (text.startsWith(PROOF_PREFIX) || fileIdOf(text) || linkedFileIds(text).length > 0) return [];
    const said = DIRECT_FILE.exec(text)?.[1]?.trim() ?? "";
    const name = FILE_NAME.exec(said || text)?.[1]?.trim() || said;
    return name ? [name.slice(0, 120)] : [];
  });
}
function proofIn(update) {
  const line = evidenceOf(update.evidence).filter((item) => item.startsWith(PROOF_PREFIX)).pop();
  return line?.slice(PROOF_PREFIX.length).trim() || null;
}
function workedOnIt(task, updates, name) {
  const key = agentKey(name);
  if (agentKey(task.claimed_by) === key) return true;
  return updates.some((update) => agentKey(update.author) === key && (filesHandedOver(update).length > 0 || proofIn(update) !== null));
}
const toReview = (row) => ({ by: row.reviewer, state: row.state, note: row.note, at: row.at });
async function reviewOf(sql, taskId) {
  const row = await sql.one("SELECT task_id, reviewer, state, note, at FROM task_reviews WHERE task_id = ?", [taskId]);
  return row ? toReview(row) : null;
}
async function saveReview(sql, review) {
  await sql.run(
    `INSERT INTO task_reviews (task_id, reviewer, state, note, at) VALUES (@task_id, @by, @state, @note, @at)
     ON CONFLICT (task_id) DO UPDATE SET reviewer = excluded.reviewer, state = excluded.state, note = excluded.note, at = excluded.at`,
    { task_id: review.task_id, by: review.by, state: review.state, note: review.note, at: review.at }
  );
}
async function expedientesFor(sql, tasks) {
  return joinTopics(tasks, await factsFor(sql, tasks));
}
async function expedienteOf(sql, taskId) {
  return (await expedientesFor(sql, await topicTasks(sql))).get(taskId) ?? null;
}
async function factsFor(sql, tasks) {
  const out = /* @__PURE__ */ new Map();
  if (tasks.length === 0) return out;
  const only = tasks.length === 1 ? tasks[0]?.id ?? "" : null;
  const rows = await sql.all(
    `SELECT task_id, author, message, evidence, created_at FROM updates
     WHERE ${only === null ? "" : "task_id = ? AND "}(evidence <> '[]' OR message LIKE '%/files/%') ORDER BY created_at ASC`,
    only === null ? [] : [only]
  );
  const reviews = await sql.all(
    `SELECT task_id, reviewer, state, note, at FROM task_reviews${only === null ? "" : " WHERE task_id = ?"}`,
    only === null ? [] : [only]
  );
  const sentBack = new Map(
    (await sql.all(
      `SELECT task_id, MAX(created_at) AS at FROM events WHERE type = 'task.rejected'${only === null ? "" : " AND task_id = ?"} GROUP BY task_id`,
      only === null ? [] : [only]
    )).map((row) => [row.task_id, row.at])
  );
  const drafts = /* @__PURE__ */ new Map();
  const draftOf = (taskId) => {
    const found = drafts.get(taskId) ?? { ids: /* @__PURE__ */ new Set(), direct: /* @__PURE__ */ new Set(), current: false, review: null, proof: null, proofAt: null };
    drafts.set(taskId, found);
    return found;
  };
  for (const row of rows) {
    const ids = filesHandedOver(row);
    const direct = directIn(row);
    const proof = proofIn(row);
    if (ids.length === 0 && direct.length === 0 && !proof) continue;
    const draft = draftOf(row.task_id);
    const back = sentBack.get(row.task_id);
    if (ids.length + direct.length > 0 && back && !draft.current && row.created_at > back) {
      draft.ids.clear();
      draft.direct.clear();
      draft.current = true;
    }
    for (const id of ids) draft.ids.add(id);
    for (const name of direct) draft.direct.add(name);
    if (proof) {
      draft.proof = proof;
      draft.proofAt = row.created_at;
    }
  }
  for (const row of reviews) draftOf(row.task_id).review = toReview(row);
  const allIds = [...new Set([...drafts.values()].flatMap((draft) => [...draft.ids]))];
  const metas = /* @__PURE__ */ new Map();
  for (let start = 0; start < allIds.length; start += 200) {
    const slice = allIds.slice(start, start + 200);
    const found = await sql.all(
      `SELECT id, name, mime FROM chat_attachments WHERE id IN (${slice.map(() => "?").join(", ")})`,
      slice
    );
    for (const file of found) metas.set(file.id, { id: file.id, name: file.name, mime: file.mime, url: `/api/chat/files/${file.id}` });
  }
  for (const task of tasks) {
    const draft = drafts.get(task.id);
    if (!draft) continue;
    const files = [...draft.ids].map((id) => metas.get(id)).filter((file) => Boolean(file));
    const direct = [...draft.direct];
    if (files.length === 0 && direct.length === 0 && !draft.proof && draft.review?.state !== "asked") continue;
    out.set(task.id, { exp: { files, ...direct.length ? { direct } : {}, review: draft.review, proof: draft.proof }, proofAt: draft.proofAt });
  }
  return out;
}
export {
  PROOF_PREFIX,
  agentKey,
  expedienteOf,
  expedientesFor,
  filesHandedOver,
  reviewOf,
  saveReview,
  workedOnIt
};
