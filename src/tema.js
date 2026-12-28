import { linkedFileIds } from "./files.js";
const SAME_WORK_MS = 3 * 24 * 60 * 6e4;
function leadersOf(tasks, facts) {
  const leaders = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Map();
  const madeBy = /* @__PURE__ */ new Map();
  const sentAt = /* @__PURE__ */ new Map();
  const leadOf = (id) => leaders.get(id) ?? id;
  for (const task of [...tasks].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))) {
    if (task.consulta_id) continue;
    const mine = facts.get(task.id);
    const asked = `${task.objective}
${task.context}`;
    const used = linkedFileIds(asked);
    const own = (mine?.exp.files ?? []).filter((file) => !used.includes(file.id));
    const onlySends = own.length === 0 && !mine?.exp.direct || Boolean(mine?.exp.proof) && !mine?.exp.review;
    const older = /* @__PURE__ */ new Set();
    for (const [id] of asked.matchAll(/task_[a-f0-9]{16}/gu)) {
      const other = seen.get(id);
      if (other && (onlySends || !other.closed_at || other.closed_at > task.created_at)) older.add(id);
    }
    if (onlySends) {
      for (const file of used) if (madeBy.has(file)) older.add(madeBy.get(file));
    }
    const lead = [...older].filter((id) => Date.parse(task.created_at) - Date.parse(seen.get(id)?.last_activity_at ?? "") < SAME_WORK_MS).map(leadOf).filter((id) => !((sentAt.get(id) ?? "~") < task.created_at)).sort((a, b) => (seen.get(a)?.created_at ?? "").localeCompare(seen.get(b)?.created_at ?? ""))[0];
    if (lead) leaders.set(task.id, lead);
    seen.set(task.id, task);
    for (const file of own) if (!madeBy.has(file.id)) madeBy.set(file.id, task.id);
    const top = lead ?? task.id;
    if (mine?.proofAt && mine.proofAt < (sentAt.get(top) ?? "~")) sentAt.set(top, mine.proofAt);
  }
  return leaders;
}
function joinTopics(tasks, facts) {
  const out = new Map([...facts].map(([id, fact]) => [id, { ...fact.exp }]));
  const byId = new Map(tasks.map((task) => [task.id, task]));
  for (const [id, leadId] of leadersOf(tasks, facts)) {
    const task = byId.get(id);
    const lead = byId.get(leadId);
    const part = out.get(id);
    const whole = out.get(leadId) ?? { files: [], review: null, proof: null };
    if (part) {
      part.part_of = { id: lead.id, title: lead.title };
      out.set(leadId, whole);
      whole.proof ??= part.proof;
    }
    if (out.has(leadId) && task.status !== "done") whole.next = { id: task.id, title: task.title };
  }
  return out;
}
function topicTasks(sql) {
  return sql.all("SELECT id, title, objective, context, status, consulta_id, created_at, closed_at, last_activity_at FROM tasks");
}
export {
  joinTopics,
  leadersOf,
  topicTasks
};
