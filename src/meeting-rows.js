function list(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}
function toMeeting(row) {
  const index = (value) => value === null || value === void 0 ? null : Number(value);
  const chosen = index(row.chosen);
  const continuing = list(row.continuing, []);
  const picks = list(row.picks ?? "[]", []);
  return {
    id: row.id,
    topic: row.topic,
    agents: list(row.agents, []),
    status: row.status,
    understanding: row.understanding ?? "",
    consulta_id: row.consulta_id ?? null,
    options: list(row.options, []),
    recommended: index(row.recommended),
    chosen,
    continuing,
    // One chosen before several could be: it stands as the only pick.
    picks: picks.length || chosen === null ? picks : [{ option: chosen, task_id: null, continuing, at: row.updated_at }],
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}
async function readMeeting(sql, id) {
  const row = await sql.one("SELECT * FROM meetings WHERE id = ?", [id]);
  return row ? toMeeting(row) : null;
}
async function listMeetingSummaries(sql, limit = 20) {
  const rows = await sql.all("SELECT * FROM meetings ORDER BY created_at DESC LIMIT ?", [limit]);
  return rows.map(toMeeting).map(({ id, topic, agents, status, consulta_id, picks, created_at, updated_at }) => ({
    id,
    topic,
    agents,
    status,
    consulta_id,
    picks,
    created_at,
    updated_at
  }));
}
async function meetingOfTask(sql, taskId) {
  const rows = await sql.all("SELECT * FROM meetings WHERE picks LIKE ?", [`%"${taskId}"%`]);
  const hit = rows.map(toMeeting).find((meeting) => meeting.picks.some((pick) => pick.task_id === taskId));
  return hit ? { id: hit.id, topic: hit.topic } : null;
}
async function insertMeeting(sql, meeting) {
  await sql.run(
    `INSERT INTO meetings (id, topic, agents, status, understanding, consulta_id, options, recommended, chosen, continuing, picks, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      meeting.id,
      meeting.topic,
      JSON.stringify(meeting.agents),
      meeting.status,
      meeting.understanding,
      meeting.consulta_id,
      JSON.stringify(meeting.options),
      meeting.recommended,
      meeting.chosen,
      JSON.stringify(meeting.continuing),
      JSON.stringify(meeting.picks),
      meeting.created_at,
      meeting.updated_at
    ]
  );
}
async function updateMeeting(sql, meeting) {
  await sql.run(
    `UPDATE meetings SET status = ?, understanding = ?, consulta_id = ?, options = ?, recommended = ?, chosen = ?, continuing = ?, picks = ?, updated_at = ?
     WHERE id = ?`,
    [
      meeting.status,
      meeting.understanding,
      meeting.consulta_id,
      JSON.stringify(meeting.options),
      meeting.recommended,
      meeting.chosen,
      JSON.stringify(meeting.continuing),
      JSON.stringify(meeting.picks),
      meeting.updated_at,
      meeting.id
    ]
  );
}
export {
  insertMeeting,
  listMeetingSummaries,
  meetingOfTask,
  readMeeting,
  updateMeeting
};
