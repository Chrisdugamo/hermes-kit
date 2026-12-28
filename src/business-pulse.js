const WAITS = "(seen = 0 OR state IN ('draft', 'stuck'))";
async function businessPulse(sql) {
  const row = await sql.one(`SELECT COUNT(*) AS n FROM biz_messages WHERE mine = 0 AND ${WAITS}`, []);
  const asked = await sql.one("SELECT COUNT(*) AS n FROM biz_groups WHERE state = 'invited'", []);
  return { waiting: Number(row?.n ?? 0) + Number(asked?.n ?? 0), at: await businessStamp(sql) };
}
async function businessStamp(sql) {
  const message = await sql.one("SELECT MAX(updated_at) AS at, COUNT(*) AS n FROM biz_messages", []);
  const partner = await sql.one("SELECT MAX(updated_at) AS at, COUNT(*) AS n FROM biz_partners WHERE state <> 'pending'", []);
  const group = await sql.one("SELECT MAX(updated_at) AS at, COUNT(*) AS n FROM biz_groups", []);
  return `${group?.at ?? ""}/${group?.n ?? 0}/${message?.at ?? ""}/${message?.n ?? 0}/${partner?.at ?? ""}/${partner?.n ?? 0}`;
}
export {
  businessPulse,
  businessStamp
};
