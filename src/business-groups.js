import { randomBytes } from "node:crypto";
import { arrived, carry, discard, filesIn, filesOfPlace, outgoing, saidIn, shown } from "./business-files.js";
import { cleanLooks, drawn, looksIn, mergeLooks, ownLooks } from "./business-looks.js";
import { addMessage, clip, dropAsks, kept, line, list, messageRow, mustBeOpen, names, no, openAsk, partnerRow, push, setState, shareable, short, tell, TEXT_MAX, textOf, whyNot } from "./business.js";
import { BoardError } from "./errors.js";
import { ownerName, ownerSet } from "./perfil.js";
const GROUP_ID = /^grupo_[a-f0-9]{24}$/u;
const MID = /^[a-f0-9]{24}$/u;
const TALK = "grupo";
const HOST = "m0";
const MEMBERS_MAX = 10;
const GROUPS_MAX = 20;
const PER_HOUR = 200;
const ASKS_PER_HOUR = 40;
const ASKS_MAX = 20;
const FLUSH_MAX = 10;
const HOUR_MS = 60 * 6e4;
const LIST = "lista";
const BYE = "adios";
const isGroup = (id) => GROUP_ID.test(String(id ?? ""));
const groupRow = (sql, id) => sql.one("SELECT * FROM biz_groups WHERE id = ?", [String(id ?? "")]);
const membersOf = (sql, id) => sql.all("SELECT * FROM biz_group_members WHERE group_id = ? AND state <> 'left' ORDER BY id", [id]);
async function mustGroup(sql, id) {
  const found = await groupRow(sql, id);
  if (!found) throw new BoardError("not_found", "Ese grupo ya no est\xE1 en tu lista.");
  return found;
}
function mustBeIn(group) {
  if (group.state === "invited") throw new BoardError("invalid_input", "Primero entr\xE1 al grupo.");
  if (group.state !== "active") throw new BoardError("invalid_input", "Ya no est\xE1s en este grupo.");
}
function parse(raw) {
  try {
    const found = JSON.parse(raw || "[]");
    return Array.isArray(found) ? found : [];
  } catch {
    return [];
  }
}
function rosterFrom(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MEMBERS_MAX + 1).flatMap((row) => {
    const said = row && typeof row === "object" ? row : {};
    const id = line(said.id, 24);
    const name = line(said.name, 40);
    return id && name ? [{ id, name, agents: names(said.agents), looks: cleanLooks(said.looks) }] : [];
  });
}
function asksFrom(raw, roster) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, ASKS_MAX).flatMap((row) => {
    const said = row && typeof row === "object" ? row : {};
    return roster.some((member) => member.id === said.m && member.agents.includes(String(said.a))) ? [{ m: String(said.m), a: String(said.a), s: "waiting" }] : [];
  });
}
async function close(sql, id, now) {
  await sql.run("UPDATE biz_groups SET state = 'gone', updated_at = ? WHERE id = ?", [now.toISOString(), id]);
  await dropAsks(sql, id, now);
}
async function mineIn(store, group) {
  const picked = list(group.mine);
  if (picked.length === 0) return [];
  const can = new Set((await shareable(store)).map((row) => row.agent));
  return picked.filter((name) => can.has(name));
}
async function rosterOf(store, group) {
  const own = await mineIn(store, group);
  const looks = await ownLooks(store, own);
  if (group.host) return parse(group.roster).map((member) => member.id === group.you ? { ...member, name: ownerName(), agents: own, looks } : member);
  const joined = (await membersOf(store.sql, group.id)).filter((member) => member.state === "joined");
  return [{ id: HOST, name: ownerName(), agents: own, looks }, ...joined.map((member) => ({ id: member.id, name: member.name, agents: list(member.agents), looks: looksIn(member.looks) }))];
}
async function pickedAgents(store, raw) {
  const can = new Set((await shareable(store)).map((row) => row.agent));
  const picked = names(raw);
  const wrong = picked.find((name) => !can.has(name));
  if (wrong) throw new BoardError("invalid_input", `\xAB${wrong}\xBB no se puede compartir: solo los agentes de Grok que no manej\xE1s vos en persona.`);
  return picked;
}
const touch = (sql, id, now) => sql.run("UPDATE biz_groups SET updated_at = ? WHERE id = ?", [now.toISOString(), id]);
function labels(roster) {
  const all = roster.flatMap((member) => member.agents.map((agent) => ({ member, agent, base: short(agent) })));
  return all.map(({ member, agent, base }) => ({ label: all.filter((row) => plain(row.base) === plain(base)).length > 1 ? `${base} de ${member.name}` : base, m: member.id, a: agent }));
}
const plain = (text) => text.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase();
function mentioned(text, roster) {
  const known = labels(roster);
  let rest = plain(text);
  const take = (label) => {
    const at = new RegExp(`(^|[^\\p{L}\\p{N}])@${plain(label).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
    const next = rest.replace(at, "$1 ");
    const found = next !== rest;
    rest = next;
    return found;
  };
  if (take("todos")) return known.slice(0, ASKS_MAX).map(({ m, a }) => ({ m, a, s: "waiting" }));
  const by = [...new Set(known.map((row) => plain(row.label)))].sort((a, b) => b.length - a.length).filter(take);
  return known.filter((row) => by.includes(plain(row.label))).slice(0, ASKS_MAX).map(({ m, a }) => ({ m, a, s: "waiting" }));
}
const callsHim = (text) => new RegExp(`(^|[^\\p{L}\\p{N}])@${plain(ownerName()).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(plain(text));
async function queue(sql, group, partners, what, now) {
  for (const partner of partners) {
    await sql.run("DELETE FROM biz_group_out WHERE group_id = ? AND partner_id = ? AND mid = ?", [group, partner, what]);
    await sql.run("INSERT INTO biz_group_out (group_id, partner_id, mid, at) VALUES (?, ?, ?, ?) ON CONFLICT (group_id, partner_id, mid) DO NOTHING", [group, partner, what, now.toISOString()]);
  }
}
const quick = (options) => ({ ...options, timeoutMs: 8e3 });
async function flushOne(store, group, partnerId, options) {
  const { sql } = store;
  const partner = await partnerRow(sql, partnerId);
  if (!partner || partner.state !== "active" || partner.paused) return;
  const rows = await sql.all("SELECT mid FROM biz_group_out WHERE group_id = ? AND partner_id = ? ORDER BY at, mid LIMIT ?", [group.id, partnerId, FLUSH_MAX]);
  for (const { mid } of rows) {
    const what = await parcel(store, group, partnerId, mid);
    const files = what?.type === "group_say" ? filesIn((await messageRow(sql, group.id, mid))?.files) : [];
    const answer = what ? await carry(store, partner, files, options) ?? await tell(store, partner, { ...what, group: group.id }, quick(options)) : { ok: true, status: 200, body: {} };
    const left = answer.body.error === "group_gone";
    if (left) await sql.run("UPDATE biz_group_members SET state = 'left' WHERE group_id = ? AND partner_id = ?", [group.id, partnerId]);
    if (left) await sql.run("DELETE FROM biz_group_out WHERE group_id = ? AND partner_id = ?", [group.id, partnerId]);
    if (!answer.ok) return;
    await sql.run("DELETE FROM biz_group_out WHERE group_id = ? AND partner_id = ? AND mid = ?", [group.id, partnerId, mid]);
  }
}
async function parcel(store, group, partnerId, mid) {
  if (mid === BYE) return { type: "group_bye" };
  if (mid === LIST) {
    const you = await store.sql.one("SELECT id FROM biz_group_members WHERE group_id = ? AND partner_id = ? AND state <> 'left'", [group.id, partnerId]);
    return you ? { type: "group", name: group.name, you: you.id, roster: await rosterOf(store, group) } : null;
  }
  const row = await messageRow(store.sql, group.id, mid);
  return row ? { type: "group_say", id: row.mid, by: row.member ?? HOST, author: row.author, agent: row.agent, text: row.body, files: filesIn(row.files).map((file) => file.id), re: row.re, helped: row.helped === 1, asks: parse(row.asks) } : null;
}
async function flush(store, group, options) {
  const waiting = await store.sql.all("SELECT DISTINCT partner_id FROM biz_group_out WHERE group_id = ?", [group.id]);
  await Promise.all(waiting.map((row) => flushOne(store, group, row.partner_id, options)));
}
async function broadcast(store, group, options) {
  const now = options.now ?? /* @__PURE__ */ new Date();
  await queue(store.sql, group.id, (await membersOf(store.sql, group.id)).map((member) => member.partner_id), LIST, now);
  await touch(store.sql, group.id, now);
  await flush(store, group, options);
}
async function photoCame(store, partner, options) {
  const { sql } = store;
  for (const group of await sql.all("SELECT * FROM biz_groups WHERE host = '' AND state = 'active' AND id IN (SELECT group_id FROM biz_group_members WHERE partner_id = ? AND state = 'joined')", [partner])) {
    await queue(sql, group.id, (await membersOf(sql, group.id)).map((row) => row.partner_id).filter((id) => id !== partner), LIST, options.now ?? /* @__PURE__ */ new Date());
    await flush(store, group, options);
  }
}
async function dropPartner(sql, partner, now) {
  for (const { id } of await sql.all("SELECT id FROM biz_groups WHERE host = ? AND state <> 'gone'", [partner])) await close(sql, id, now);
  const mine = await sql.all("SELECT group_id FROM biz_group_members WHERE partner_id = ? AND state <> 'left'", [partner]);
  await sql.run("UPDATE biz_group_members SET state = 'left' WHERE partner_id = ?", [partner]);
  await sql.run("DELETE FROM biz_group_out WHERE partner_id = ?", [partner]);
  for (const { group_id } of mine) {
    await queue(sql, group_id, (await membersOf(sql, group_id)).map((member) => member.partner_id), LIST, now);
    await touch(sql, group_id, now);
  }
}
async function flushMine(store, options) {
  const groups = await store.sql.all("SELECT * FROM biz_groups WHERE host = '' AND id IN (SELECT group_id FROM biz_group_out)", []);
  for (const group of groups) await flush(store, group, options);
}
async function catchUpGroups(store, partner, options) {
  await flushMine(store, options);
  for (const group of await store.sql.all("SELECT * FROM biz_groups WHERE host = ? AND state = 'active'", [partner.id])) await tellHost(store, group, partner, { type: "group_sync" }, options);
}
async function tellHost(store, group, host, message, options) {
  const mine = Array.isArray(message.agents_in) ? message.agents_in : await mineIn(store, group);
  const answer = await tell(store, host, { ...message, group: group.id, looks_in: await ownLooks(store, mine) }, options);
  if (answer.body.error === "group_gone") await close(store.sql, group.id, options.now ?? /* @__PURE__ */ new Date());
  return answer;
}
async function hostOf(store, group) {
  const host = await partnerRow(store.sql, group.host);
  if (!host) throw new BoardError("invalid_input", "Ya no est\xE1s en este grupo.");
  mustBeOpen(host);
  return host;
}
const why = (host, answer) => answer.body.error === "group_gone" ? "Ya no est\xE1s en este grupo." : whyNot(host, answer);
async function receiveGroup(store, partner, said, options) {
  const { sql } = store;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const fine = { status: 200, body: { ok: true } };
  const gone = no(409, "group_gone");
  const id = String(said.group ?? "");
  if (!GROUP_ID.test(id)) return no(400, "body");
  const group = await groupRow(sql, id);
  if (said.type === "group") {
    const name = line(said.name, 60);
    const you = line(said.you, 24);
    const people = rosterFrom(said.roster);
    const roster = JSON.stringify(people);
    const looks2 = mergeLooks(group?.looks, Object.fromEntries(people.flatMap((row) => Object.entries(row.looks).map(([agent2, look]) => [`${row.id}|${agent2}`, look]))));
    if (!name || !you) return no(400, "body");
    if (group && group.host !== partner.id) return no(403, "body");
    if (group && group.state !== "gone") {
      await sql.run("UPDATE biz_groups SET name = ?, you = ?, roster = ?, looks = ?, updated_at = ? WHERE id = ?", [name, you, roster, looks2, now.toISOString(), id]);
      return fine;
    }
    const open = await sql.one("SELECT COUNT(*) AS n FROM biz_groups WHERE host = ? AND state <> 'gone'", [partner.id]);
    if (Number(open?.n ?? 0) >= GROUPS_MAX) return no(429, "too_many");
    if (group) await sql.run("UPDATE biz_groups SET name = ?, you = ?, roster = ?, looks = ?, mine = '[]', state = 'invited', updated_at = ? WHERE id = ?", [name, you, roster, looks2, now.toISOString(), id]);
    else await addGroup(sql, { id, host: partner.id, name, you, mine: "[]", roster, looks: looks2, state: "invited" }, now);
    await push(store, `${partner.name} te invit\xF3 al grupo \xAB${name}\xBB.`);
    return fine;
  }
  if (!group || group.state === "gone") return gone;
  if (group.host) return group.host === partner.id ? fromHost(store, group, said, now) : gone;
  const member = (await membersOf(sql, id)).find((row) => row.partner_id === partner.id);
  if (!member) return gone;
  if (said.type === "group_join") {
    const news = member.state !== "joined";
    await sql.run("UPDATE biz_group_members SET state = 'joined', name = ?, agents = ?, looks = ? WHERE group_id = ? AND id = ?", [partner.name, JSON.stringify(names(said.agents_in)), mergeLooks(member.looks, cleanLooks(said.looks_in)), id, member.id]);
    if (news) await push(store, `${partner.name} entr\xF3 al grupo \xAB${group.name}\xBB.`);
    await broadcast(store, group, options);
    return fine;
  }
  if (said.type === "group_bye") {
    await sql.run("UPDATE biz_group_members SET state = 'left' WHERE group_id = ? AND id = ?", [id, member.id]);
    await sql.run("DELETE FROM biz_group_out WHERE group_id = ? AND partner_id = ?", [id, partner.id]);
    await push(store, `${partner.name} ${member.state === "joined" ? "sali\xF3 del" : "no entr\xF3 al"} grupo \xAB${group.name}\xBB.`);
    await broadcast(store, group, options);
    return fine;
  }
  if (member.state !== "joined") return no(403, "body");
  const looks = mergeLooks(member.looks, cleanLooks(said.looks_in));
  if (looks !== (member.looks ?? "{}")) {
    await sql.run("UPDATE biz_group_members SET looks = ? WHERE group_id = ? AND id = ?", [looks, id, member.id]);
    await queue(sql, id, (await membersOf(sql, id)).map((row) => row.partner_id), LIST, now);
    if (said.type !== "group_say") await flush(store, group, options);
  }
  if (said.type === "group_sync") {
    await flushOne(store, group, partner.id, options);
    return fine;
  }
  if (said.type === "group_state") {
    const state = said.state;
    if (state !== "permission" && state !== "declined") return no(400, "body");
    const agent2 = String(said.agent ?? "");
    if (await markAsk(sql, id, said.re, { m: member.id, a: agent2, s: state }, now)) await tellState(store, group, { re: said.re, by: member.id, agent: agent2, state }, options, partner.id);
    return fine;
  }
  if (said.type !== "group_say") return no(400, "body");
  const agent = said.agent === null || said.agent === void 0 ? null : String(said.agent);
  const asked = agent ? parse((await messageRow(sql, id, said.re))?.asks).some((one) => one.m === member.id && one.a === agent) : false;
  if (agent && !asked && !list(member.agents).includes(agent)) return no(403, "not_shared");
  const taken = await takeIn(store, group, partner.id, { ...said, by: member.id, author: partner.name, agent }, now);
  if (taken.status !== 200) return taken;
  if (taken.body.fresh) {
    const others = (await membersOf(sql, id)).filter((row) => row.state === "joined" && row.id !== member.id);
    await queue(sql, id, others.map((row) => row.partner_id), String(said.id), now);
  }
  await flush(store, group, options);
  await wakeMine(store, group, String(said.id), now);
  return fine;
}
async function fromHost(store, group, said, now) {
  const fine = { status: 200, body: { ok: true } };
  if (said.type === "group_bye") {
    await close(store.sql, group.id, now);
    return fine;
  }
  if (group.state !== "active") return no(403, "body");
  if (said.type === "group_state") {
    if (said.state === "permission" || said.state === "declined") await markAsk(store.sql, group.id, said.re, { m: String(said.by ?? ""), a: String(said.agent ?? ""), s: said.state }, now);
    return fine;
  }
  if (said.type !== "group_say") return no(400, "body");
  const taken = await takeIn(store, group, group.host, said, now);
  if (taken.status !== 200) return taken;
  await wakeMine(store, group, String(said.id), now);
  return fine;
}
async function takeIn(store, group, from, said, now) {
  const { sql } = store;
  const mid = String(said.id ?? "");
  const text = typeof said.text === "string" ? said.text.trim() : "";
  if (!MID.test(mid) || !text && !Array.isArray(said.files) || text.length > TEXT_MAX) return no(400, "body");
  if (await messageRow(sql, group.id, mid)) return { status: 200, body: { fresh: false } };
  const by = line(said.by, 24);
  const lately = await sql.one("SELECT COUNT(*) AS n FROM biz_messages WHERE partner_id = ? AND chat = ? AND mine = 0 AND created_at > ?", [group.id, TALK, new Date(now.getTime() - HOUR_MS).toISOString()]);
  if (Number(lately?.n ?? 0) >= PER_HOUR) return no(429, "too_many");
  const came = await arrived(store, from, said.files);
  if (!came || !text && came.length === 0) return no(409, "files");
  const files = came.length ? JSON.stringify(came) : null;
  const author = line(said.author, 40) || "Alguien";
  const agent = said.agent ? line(said.agent, 120) : null;
  const re = MID.test(String(said.re ?? "")) ? String(said.re) : null;
  const asks = agent || re ? [] : asksFrom(said.asks, await rosterOf(store, group));
  const fresh = await addMessage(sql, { partner_id: group.id, mid, chat: TALK, author, body: text, files, state: "got", re, helped: said.helped === true ? 1 : 0, seen: 0, member: by, agent, asks: JSON.stringify(asks) }, now);
  if (fresh) await push(store, `${group.name} \xB7 ${agent ? `${short(agent)}, de ${author}` : author}${!agent && callsHim(text) ? " te nombr\xF3" : ""}: ${clip(saidIn(text, files), 100)}`);
  return { status: 200, body: { fresh } };
}
async function markAsk(sql, group, re, ask2, now) {
  const row = await messageRow(sql, group, re);
  const asks = parse(row?.asks);
  const found = asks.find((one) => one.m === ask2.m && one.a === ask2.a);
  if (!row || !found || found.s === ask2.s) return false;
  found.s = ask2.s;
  await sql.run("UPDATE biz_messages SET asks = ?, updated_at = ? WHERE partner_id = ? AND mid = ?", [JSON.stringify(asks), now.toISOString(), group, row.mid]);
  return true;
}
async function tellState(store, group, what, options, except = "") {
  if (group.host) {
    const host = await partnerRow(store.sql, group.host);
    if (host?.state === "active" && !host.paused) await tellHost(store, group, host, { type: "group_state", ...what }, quick(options));
    return;
  }
  const others = (await membersOf(store.sql, group.id)).filter((row) => row.state === "joined" && row.partner_id !== except);
  await Promise.all(
    others.map(async (row) => {
      const partner = await partnerRow(store.sql, row.partner_id);
      if (partner?.state === "active" && !partner.paused) await tell(store, partner, { type: "group_state", group: group.id, ...what }, quick(options));
    })
  );
}
async function wakeMine(store, group, mid, now) {
  const { sql } = store;
  const row = await messageRow(sql, group.id, mid);
  if (!row) return;
  const mine = await mineIn(store, group);
  const asked = parse(row.asks).filter((ask2) => ask2.m === group.you && mine.includes(ask2.a));
  if (asked.length === 0) return;
  const lately = await sql.one("SELECT COUNT(*) AS n FROM biz_messages WHERE partner_id = ? AND chat LIKE 'mio:%' AND created_at > ?", [group.id, new Date(now.getTime() - HOUR_MS).toISOString()]);
  let room = ASKS_PER_HOUR - Number(lately?.n ?? 0);
  const roster = await rosterOf(store, group);
  const known = new Map(roster.map((member) => [member.id, member.name]));
  const before = (await sql.all("SELECT * FROM biz_messages WHERE partner_id = ? AND chat = ? AND mid <> ? ORDER BY created_at DESC, mid DESC LIMIT 12", [group.id, TALK, mid])).reverse().map((one) => `${one.agent ? `${short(one.agent)} (agente de ${one.author})` : one.author}: ${clip(saidIn(one.body, one.files), 500)}`);
  for (const [index, ask2] of asked.entries()) {
    const own = `${mid}-${index}`;
    const there = await messageRow(sql, group.id, own);
    if (there?.task_id || there && there.state !== "asked") continue;
    if (!there) {
      const full = room <= 0;
      room -= 1;
      if (!await addMessage(sql, { partner_id: group.id, mid: own, chat: `mio:${ask2.a}`, author: row.author, body: row.body, files: row.files, state: full ? "stuck" : "asked", re: mid }, now)) continue;
      if (full) {
        await setState(sql, await messageRow(sql, group.id, own), "stuck", now, "van demasiadas preguntas seguidas en este grupo");
        continue;
      }
    }
    const others = roster.filter((member) => member.id !== group.you).map((member) => member.name);
    await openAsk(store, { place: group.id, mid: own, agent: ask2.a, who: row.author, text: row.body, files: filesIn(row.files), before, group: { name: group.name, readers: [...new Set([known.get(row.member ?? ""), ...others].filter((name) => Boolean(name) && name !== ownerName()))] } }, now);
  }
}
async function addGroup(sql, row, now) {
  const at = now.toISOString();
  await sql.run("INSERT INTO biz_groups (id, host, name, you, mine, roster, looks, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [row.id, row.host, row.name, row.you, row.mine, row.roster, row.looks, row.state, at, at]);
}
async function ask(store, group, raw, now) {
  const { sql } = store;
  const ids = Array.isArray(raw) ? [...new Set(raw.map(String))].slice(0, MEMBERS_MAX + 1) : [];
  if (ids.length === 0) throw new BoardError("invalid_input", "Eleg\xED al menos un socio.");
  const partners = [];
  for (const id of ids) {
    const partner = await partnerRow(sql, id);
    if (!partner || partner.state === "pending") throw new BoardError("not_found", "Ese socio ya no est\xE1 en tu lista.");
    mustBeOpen(partner);
    partners.push(partner);
  }
  const before = await membersOf(sql, group);
  const fresh = partners.filter((partner) => !before.some((row) => row.partner_id === partner.id));
  if (before.length + fresh.length > MEMBERS_MAX) throw new BoardError("invalid_input", `Hasta ${MEMBERS_MAX} socios por grupo.`);
  for (const partner of fresh) await sql.run("INSERT INTO biz_group_members (group_id, id, partner_id, name, agents, state) VALUES (?, ?, ?, ?, '[]', 'invited')", [group, `m${randomBytes(6).toString("hex")}`, partner.id, partner.name]);
  await queue(sql, group, partners.map((partner) => partner.id), LIST, now);
}
async function createGroup(store, input, options = {}) {
  if (!ownerSet()) throw new BoardError("invalid_input", "Primero pon\xE9 tu nombre en \xABConectar tus IAs\xBB: es el que ven tus socios.");
  const name = line(input.name, 60);
  if (!name) throw new BoardError("invalid_input", "Ponele un nombre al grupo.");
  const open = await store.sql.one("SELECT COUNT(*) AS n FROM biz_groups WHERE host = '' AND state <> 'gone'", []);
  if (Number(open?.n ?? 0) >= GROUPS_MAX) throw new BoardError("invalid_input", `Hasta ${GROUPS_MAX} grupos.`);
  const mine = JSON.stringify(await pickedAgents(store, input.agents));
  const now = options.now ?? /* @__PURE__ */ new Date();
  const id = `grupo_${randomBytes(12).toString("hex")}`;
  await ask(store, id, input.partners, now);
  await addGroup(store.sql, { id, host: "", name, you: HOST, mine, roster: "[]", looks: null, state: "active" }, now);
  await flush(store, await mustGroup(store.sql, id), options);
  return { group: id };
}
function mustBeMine(group) {
  mustBeIn(group);
  if (group.host) throw new BoardError("invalid_input", "Eso lo hace quien cre\xF3 el grupo.");
}
async function addToGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  mustBeMine(group);
  const now = options.now ?? /* @__PURE__ */ new Date();
  await ask(store, group.id, input.partners, now);
  await touch(store.sql, group.id, now);
  await flush(store, group, options);
}
async function removeFromGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  mustBeMine(group);
  const member = (await membersOf(store.sql, group.id)).find((row) => row.id === input.member);
  if (!member) throw new BoardError("not_found", "Ya no est\xE1 en el grupo.");
  await store.sql.run("UPDATE biz_group_members SET state = 'left' WHERE group_id = ? AND id = ?", [group.id, member.id]);
  await store.sql.run("DELETE FROM biz_group_out WHERE group_id = ? AND partner_id = ?", [group.id, member.partner_id]);
  await queue(store.sql, group.id, [member.partner_id], BYE, options.now ?? /* @__PURE__ */ new Date());
  await broadcast(store, group, options);
}
async function joinGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  if (group.state === "gone") throw new BoardError("invalid_input", "Ya no est\xE1s en este grupo.");
  const picked = await pickedAgents(store, input.agents);
  const now = options.now ?? /* @__PURE__ */ new Date();
  const save = (mine, state) => store.sql.run("UPDATE biz_groups SET mine = ?, state = ?, updated_at = ? WHERE id = ?", [mine, state, now.toISOString(), group.id]);
  if (!group.host) {
    await save(JSON.stringify(picked), "active");
    await broadcast(store, { ...group, mine: JSON.stringify(picked) }, options);
    return;
  }
  const host = await hostOf(store, group);
  await save(JSON.stringify(picked), "active");
  const answer = await tellHost(store, group, host, { type: "group_join", agents_in: picked }, options);
  if (answer.ok) return;
  if (answer.body.error !== "group_gone") await save(group.mine, group.state);
  throw new BoardError("invalid_input", why(host, answer));
}
async function leaveGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  if (group.state === "gone") return;
  const now = options.now ?? /* @__PURE__ */ new Date();
  if (group.host) {
    const host = await partnerRow(store.sql, group.host);
    if (host?.state === "active") await tellHost(store, group, host, { type: "group_bye" }, options);
  } else {
    const members = await membersOf(store.sql, group.id);
    await store.sql.run("DELETE FROM biz_group_out WHERE group_id = ?", [group.id]);
    await store.sql.run("UPDATE biz_group_members SET state = 'left' WHERE group_id = ?", [group.id]);
    await queue(store.sql, group.id, members.map((member) => member.partner_id), BYE, now);
    await flush(store, group, options);
  }
  await close(store.sql, group.id, now);
}
async function forgetGroup(store, input) {
  const group = await mustGroup(store.sql, input.group);
  if (group.state !== "gone") throw new BoardError("invalid_input", group.host ? "Primero sal\xED del grupo." : "Primero cerr\xE1 el grupo.");
  const files = await filesOfPlace(store.sql, group.id);
  await store.sql.transaction(async (tx) => {
    await tx.run("DELETE FROM biz_messages WHERE partner_id = ?", [group.id]);
    await tx.run("DELETE FROM biz_group_members WHERE group_id = ?", [group.id]);
    await tx.run("DELETE FROM biz_group_out WHERE group_id = ?", [group.id]);
    await tx.run("DELETE FROM biz_groups WHERE id = ?", [group.id]);
  });
  await discard(store.sql, files);
}
async function sendOut(store, group, mid, options) {
  const { sql } = store;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const row = await messageRow(sql, group.id, mid);
  if (!row?.mine) throw new BoardError("not_found", "Ese mensaje ya no est\xE1.");
  if (group.host) {
    const host = await hostOf(store, group);
    const files = filesIn(row.files);
    const answer = await carry(store, host, files, options) ?? await tellHost(store, group, host, { type: "group_say", id: mid, text: row.body, files: files.map((file) => file.id), agent: row.agent, re: row.re, helped: row.helped === 1, asks: parse(row.asks) }, options);
    if (!answer.ok) {
      await setState(sql, row, "failed", now, why(host, answer));
      return;
    }
  } else {
    await queue(sql, group.id, (await membersOf(sql, group.id)).filter((member) => member.state === "joined").map((member) => member.partner_id), mid, now);
    await flush(store, group, options);
  }
  await setState(sql, row, "sent", now);
  await wakeMine(store, group, mid, now);
}
async function sayInGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  mustBeIn(group);
  if (group.host) await hostOf(store, group);
  const files = await outgoing(store, input.files);
  const text = textOf(input.text, files.length);
  const mid = randomBytes(12).toString("hex");
  const asks = mentioned(text, await rosterOf(store, group));
  await addMessage(store.sql, { partner_id: group.id, mid, chat: TALK, mine: 1, author: ownerName(), body: text, files: files.length ? JSON.stringify(files) : null, state: "sending", member: group.you, asks: JSON.stringify(asks) }, options.now ?? /* @__PURE__ */ new Date());
  await sendOut(store, group, mid, options);
}
async function retryInGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  mustBeIn(group);
  const row = await messageRow(store.sql, group.id, input.id);
  if (!row?.mine || row.state !== "failed" && row.state !== "sending") throw new BoardError("invalid_input", "Ese mensaje ya se envi\xF3.");
  await sendOut(store, group, row.mid, options);
}
async function mustAsk(sql, group, id) {
  const row = await messageRow(sql, group.id, id);
  if (!row || row.mine || !row.chat.startsWith("mio:")) throw new BoardError("not_found", "Esa pregunta ya no est\xE1.");
  return row;
}
async function approveInGroup(store, input, options = {}) {
  const { sql } = store;
  const group = await mustGroup(sql, input.group);
  mustBeIn(group);
  if (group.host) await hostOf(store, group);
  const row = await mustAsk(sql, group, input.id);
  const files = kept(row, input.files);
  const text = textOf(input.text, files.length);
  const now = options.now ?? /* @__PURE__ */ new Date();
  const taken = await sql.run("UPDATE biz_messages SET state = 'answered', draft = NULL, draft_files = NULL, note = NULL, updated_at = ? WHERE partner_id = ? AND mid = ? AND state IN ('asked', 'draft', 'stuck')", [now.toISOString(), group.id, row.mid]);
  if (taken.changes !== 1) throw new BoardError("invalid_input", "Esa pregunta ya se contest\xF3.");
  const mid = randomBytes(12).toString("hex");
  await addMessage(sql, { partner_id: group.id, mid, chat: TALK, mine: 1, author: ownerName(), agent: row.draft !== null ? row.chat.slice("mio:".length) : null, body: text, files: files.length ? JSON.stringify(files) : null, state: "sending", re: row.re, helped: row.draft !== null ? row.helped : 0, member: group.you }, now);
  await sendOut(store, group, mid, options);
}
async function declineInGroup(store, input, options = {}) {
  const { sql } = store;
  const group = await mustGroup(sql, input.group);
  mustBeIn(group);
  const row = await mustAsk(sql, group, input.id);
  const now = options.now ?? /* @__PURE__ */ new Date();
  const taken = await sql.run("UPDATE biz_messages SET state = 'declined', draft = NULL, draft_files = NULL, note = NULL, updated_at = ? WHERE partner_id = ? AND mid = ? AND state IN ('asked', 'draft', 'stuck')", [now.toISOString(), group.id, row.mid]);
  if (taken.changes !== 1) throw new BoardError("invalid_input", "Esa pregunta ya se contest\xF3.");
  await askMoved(store, row, "declined", options);
}
async function askMoved(store, row, state, options) {
  const group = await groupRow(store.sql, row.partner_id);
  if (group?.state !== "active") return;
  const agent = row.chat.slice("mio:".length);
  if (await markAsk(store.sql, group.id, row.re, { m: group.you, a: agent, s: state }, options.now ?? /* @__PURE__ */ new Date())) await tellState(store, group, { re: row.re, by: group.you, agent, state }, options);
}
async function groupName(sql, id) {
  return `el grupo \xAB${(await groupRow(sql, id))?.name ?? "cerrado"}\xBB`;
}
async function syncGroup(store, input, options = {}) {
  const group = await mustGroup(store.sql, input.group);
  if (!group.host) {
    const looks = JSON.stringify(await ownLooks(store, await mineIn(store, group)));
    if (group.state === "active" && looks !== group.looks) {
      await store.sql.run("UPDATE biz_groups SET looks = ? WHERE id = ?", [looks, group.id]);
      await queue(store.sql, group.id, (await membersOf(store.sql, group.id)).map((row) => row.partner_id), LIST, options.now ?? /* @__PURE__ */ new Date());
    }
    await flush(store, group, options);
    return;
  }
  const host = await partnerRow(store.sql, group.host);
  if (group.state === "active" && host?.state === "active" && !host.paused) await tellHost(store, group, host, { type: "group_sync" }, options);
}
async function looksOf(sql, group) {
  if (group.host) return drawn(sql, group.host, looksIn(group.looks));
  const all = await sql.all("SELECT * FROM biz_group_members WHERE group_id = ?", [group.id]);
  const found = await Promise.all(all.map(async (row) => Object.entries(await drawn(sql, row.partner_id, looksIn(row.looks))).map(([agent, look]) => [`${row.id}|${agent}`, look])));
  return Object.fromEntries(found.flat());
}
async function groupsView(store, rows) {
  const { sql } = store;
  const found = [];
  for (const group of await sql.all("SELECT * FROM biz_groups ORDER BY created_at, id", [])) {
    const own = rows.filter((row) => row.partner_id === group.id);
    const talk = own.filter((row) => row.chat === TALK);
    const last = talk.at(-1);
    const host = group.host ? await partnerRow(sql, group.host) : null;
    const roster = await rosterOf(store, group);
    const invited = group.host ? [] : (await membersOf(sql, group.id)).filter((row) => row.state === "invited");
    const drafts = own.filter((row) => row.state === "draft" || row.state === "stuck").length;
    found.push({
      id: group.id,
      name: group.name,
      own: !group.host,
      host: host?.name ?? null,
      paused: host?.paused === 1,
      state: group.state,
      you: group.you,
      mine: await mineIn(store, group),
      members: [...roster.map(({ id, name, agents }) => ({ id, name, agents, joined: true })), ...invited.map((row) => ({ id: row.id, name: row.name, agents: [], joined: false }))],
      partners: group.host ? [] : (await membersOf(sql, group.id)).map((row) => row.partner_id),
      labels: labels(roster),
      looks: await looksOf(sql, group),
      drafts,
      waiting: drafts + talk.filter((row) => !row.mine && !row.seen).length + (group.state === "invited" ? 1 : 0),
      last: last ? { text: clip(line(saidIn(last.body, last.files), 200), 120), author: last.agent ?? last.author, mine: last.mine === 1 && !last.agent, at: last.created_at } : null
    });
  }
  return found;
}
async function groupChat(store, id) {
  const { sql } = store;
  const group = await mustGroup(sql, id);
  const rows = (await sql.all("SELECT * FROM biz_messages WHERE partner_id = ? AND chat = ? ORDER BY created_at DESC, mid DESC LIMIT 200", [group.id, TALK])).reverse();
  const mine = await sql.all("SELECT * FROM biz_messages WHERE partner_id = ? AND chat <> ? ORDER BY created_at, mid", [group.id, TALK]);
  const late = await sql.all("SELECT o.mid AS mid, m.name AS name FROM biz_group_out o JOIN biz_group_members m ON m.group_id = o.group_id AND m.partner_id = o.partner_id WHERE o.group_id = ?", [group.id]);
  return {
    group: group.id,
    messages: rows.map((row) => ({
      id: row.mid,
      mine: row.mine === 1,
      author: row.author,
      member: row.member ?? HOST,
      agent: row.agent,
      text: row.body,
      files: shown(row.files),
      state: row.state,
      note: row.note,
      helped: row.helped === 1,
      re: row.re,
      at: row.created_at,
      late: late.filter((one) => one.mid === row.mid).map((one) => one.name),
      asks: parse(row.asks).map((one) => ({ ...one, answered: rows.some((other) => other.re === row.mid && other.member === one.m && (other.agent === one.a || !other.agent)) })),
      own: mine.filter((one) => one.re === row.mid).map((one) => ({ id: one.mid, agent: one.chat.slice("mio:".length), state: one.state, draft: one.draft, draft_files: shown(one.draft_files), helped: one.helped === 1, note: one.note }))
    }))
  };
}
export {
  TALK,
  addToGroup,
  approveInGroup,
  askMoved,
  catchUpGroups,
  createGroup,
  declineInGroup,
  dropPartner,
  flushMine,
  forgetGroup,
  groupChat,
  groupName,
  groupsView,
  isGroup,
  joinGroup,
  labels,
  leaveGroup,
  mentioned,
  photoCame,
  receiveGroup,
  removeFromGroup,
  retryInGroup,
  sayInGroup,
  syncGroup
};
