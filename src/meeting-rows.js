function list(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}
function record(value) {
  try {
    const parsed = JSON.parse(value ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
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
    models: record(row.models),
    files: list(row.files ?? "[]", []),
    rounds: list(row.rounds ?? "[]", []),
    plans: list(row.plans ?? "[]", []),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}
async function readMeeting(sql, id) {
  const row = await sql.one("SELECT * FROM meetings WHERE id = ?", [id]);
  return row ? toMeeting(row) : null;
}
async function listMeetingSummaries(sql, limit = 60) {
  const rows = await sql.all(
    // Only what the list shows: the options and the plans are long, and this travels on every heartbeat.
    `SELECT id, topic, agents, status, '' AS understanding, consulta_id, '[]' AS options, NULL AS recommended, NULL AS chosen, '[]' AS continuing,
            picks, '{}' AS models, '[]' AS files, rounds, '[]' AS plans, created_at, updated_at
       FROM meetings ORDER BY created_at DESC LIMIT ?`,
    [limit]
  );
  const said = await sql.all(
    "SELECT meeting_id, MAX(id) AS last FROM chat_messages WHERE meeting_id IS NOT NULL GROUP BY meeting_id"
  );
  const last = new Map(said.map((row) => [row.meeting_id, Number(row.last)]));
  return rows.map(toMeeting).map(({ id, topic, agents, status, consulta_id, picks, rounds, created_at, updated_at }) => ({
    id,
    topic,
    agents,
    status,
    consulta_id,
    picks,
    consultas: [consulta_id, ...rounds.map((round) => round.consulta_id)].filter((one) => Boolean(one)),
    last_message: last.get(id) ?? 0,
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
    `INSERT INTO meetings (id, topic, agents, status, understanding, consulta_id, options, recommended, chosen, continuing, picks, models, files, rounds, plans, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      JSON.stringify(meeting.models),
      JSON.stringify(meeting.files),
      JSON.stringify(meeting.rounds),
      JSON.stringify(meeting.plans),
      meeting.created_at,
      meeting.updated_at
    ]
  );
}
async function meetingOfConsulta(sql, consultaId) {
  const row = await sql.one("SELECT * FROM meetings WHERE consulta_id = ? OR rounds LIKE ?", [consultaId, `%"${consultaId}"%`]);
  return row ? toMeeting(row) : null;
}
async function addRound(sql, id, round, models) {
  await sql.transaction(async (tx) => {
    const row = await tx.one("SELECT * FROM meetings WHERE id = ?", [id]);
    if (!row) return;
    await tx.run("UPDATE meetings SET rounds = ?, models = ?, updated_at = ? WHERE id = ?", [
      JSON.stringify([...toMeeting(row).rounds, round]),
      JSON.stringify(models),
      round.at,
      id
    ]);
  });
}
async function addSeat(sql, id, agent, max, at) {
  return sql.transaction(async (tx) => {
    const row = await tx.one("SELECT * FROM meetings WHERE id = ?", [id]);
    if (!row) return { meeting: null, added: false };
    const meeting = toMeeting(row);
    if (meeting.agents.includes(agent) || meeting.agents.length >= max) return { meeting, added: false };
    const agents = [...meeting.agents, agent];
    await tx.run("UPDATE meetings SET agents = ?, updated_at = ? WHERE id = ?", [JSON.stringify(agents), at, id]);
    return { meeting: { ...meeting, agents, updated_at: at }, added: true };
  });
}
async function savePlans(sql, id, plans, at) {
  await sql.run("UPDATE meetings SET plans = ?, updated_at = ? WHERE id = ?", [JSON.stringify(plans.sort((a, b) => a.option - b.option)), at, id]);
}
async function updateMeeting(sql, meeting) {
  await sql.run(
    `UPDATE meetings SET status = ?, understanding = ?, consulta_id = ?, options = ?, recommended = ?, chosen = ?, continuing = ?, picks = ?, plans = ?, updated_at = ?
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
      JSON.stringify(meeting.plans),
      meeting.updated_at,
      meeting.id
    ]
  );
}
export {
  addRound,
  addSeat,
  insertMeeting,
  listMeetingSummaries,
  meetingOfConsulta,
  meetingOfTask,
  readMeeting,
  savePlans,
  updateMeeting
};
