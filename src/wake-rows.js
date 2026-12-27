const WAKE_WAIT_MS = 5 * 6e4;
const WAKE_WORK_MS = 30 * 6e4;
function wakeState(row, now = Date.now()) {
  if (row.seen_at) return "seen";
  if (row.failed_at) return "failed";
  return now - Date.parse(row.sent_at) < WAKE_WAIT_MS ? "sent" : "missed";
}
async function wakesOf(sql, subjects) {
  if (subjects.length === 0) return /* @__PURE__ */ new Map();
  const rows = await sql.all(`SELECT * FROM wakes WHERE subject IN (${subjects.map(() => "?").join(", ")}) ORDER BY sent_at`, subjects);
  return new Map(rows.map((row) => [row.subject, row]));
}
function stillIts(row, now = Date.now()) {
  if (!row) return false;
  const state = wakeState(row, now);
  return state === "sent" || state === "seen" && now - Date.parse(row.seen_at) < WAKE_WORK_MS;
}
export {
  WAKE_WAIT_MS,
  WAKE_WORK_MS,
  stillIts,
  wakeState,
  wakesOf
};
