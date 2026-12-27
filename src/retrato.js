import { createHash } from "node:crypto";
import { z } from "zod";
import { normalizeBotName } from "./bots.js";
import { BoardError } from "./errors.js";
import { COSTA_RICA_OFFSET_MS } from "./faceid.js";
import { MANAGER_LABEL } from "./manager.js";
import { ownerName, perfil, saveSetting } from "./perfil.js";
const SECTIONS = [
  { id: "soy", label: "C\xF3mo soy", hint: "A qu\xE9 me dedico, qu\xE9 busco y qu\xE9 valoro al trabajar." },
  { id: "hablar", label: "C\xF3mo hablarme", hint: "Idioma, tono, largo, qu\xE9 quiero saber y qu\xE9 no." },
  { id: "gustos", label: "Lo que me gusta", hint: "Dise\xF1o, formas, colores, maneras de hacer las cosas." },
  { id: "evitar", label: "Lo que no hay que hacer", hint: "Lo que ya dije que no, o lo que me molest\xF3." },
  { id: "trabajo", label: "C\xF3mo trabajo y decido", hint: "Qu\xE9 apruebo yo, qu\xE9 se puede hacer sin preguntar, en qu\xE9 orden voy." },
  { id: "proyectos", label: "Mis proyectos", hint: "Cada proyecto: qu\xE9 es, en qu\xE9 va y qu\xE9 quiero lograr." },
  { id: "ahora", label: "Lo que me importa ahora", hint: "En qu\xE9 ando estas semanas." }
];
const SECTION_IDS = SECTIONS.map((row) => row.id);
const LINE_MAX = 240;
const LINES_MAX = 60;
const WEEK_MS = 7 * 24 * 60 * 6e4;
const ENOUGH = 3;
async function rows(sql) {
  return sql.all('SELECT id, section, body AS text, why, written_by AS "by", updated_at, removed_at FROM owner_traits ORDER BY id');
}
async function traits(sql) {
  return (await rows(sql)).filter((row) => !row.removed_at).map(({ removed_at: _gone, ...row }) => row);
}
function cleanLine(raw, max = LINE_MAX) {
  const text = String(raw ?? "").replace(/\s+/gu, " ").trim();
  if (!text) throw new BoardError("invalid_input", "La l\xEDnea est\xE1 vac\xEDa.");
  if (text.length > max) throw new BoardError("invalid_input", `Cada l\xEDnea lleva hasta ${max} letras.`);
  return text;
}
function mustBeSection(raw) {
  const section = SECTION_IDS.find((id) => id === raw);
  if (!section) throw new BoardError("invalid_input", "Esa secci\xF3n no existe.");
  return section;
}
const sameWords = (text) => normalizeBotName(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
async function addLine(store, input, now = /* @__PURE__ */ new Date()) {
  const at = now.toISOString();
  await store.sql.run("INSERT INTO owner_traits (section, body, why, written_by, created_at, updated_at) VALUES (?, ?, '', 'dueno', ?, ?)", [
    mustBeSection(input.section),
    cleanLine(input.text),
    at,
    at
  ]);
}
async function mustBeLine(sql, raw) {
  const row = (await rows(sql)).find((item) => item.id === Number(raw) && !item.removed_at);
  if (!row) throw new BoardError("not_found", "Esa l\xEDnea ya no est\xE1.");
  return row;
}
async function editLine(store, input, now = /* @__PURE__ */ new Date()) {
  const row = await mustBeLine(store.sql, input.id);
  await store.sql.run("UPDATE owner_traits SET body = ?, written_by = 'dueno', updated_at = ? WHERE id = ?", [cleanLine(input.text), now.toISOString(), row.id]);
}
async function removeLine(store, rawId, now = /* @__PURE__ */ new Date()) {
  const row = await mustBeLine(store.sql, rawId);
  await store.sql.run("UPDATE owner_traits SET removed_at = ?, updated_at = ? WHERE id = ?", [now.toISOString(), now.toISOString(), row.id]);
}
async function lastReview(sql) {
  return await sql.one("SELECT created_at AS at, note, added, changed, upto FROM owner_reviews ORDER BY id DESC LIMIT 1", []) ?? null;
}
async function setting(sql, name) {
  return (await sql.one("SELECT value FROM kit_settings WHERE name = ?", [name]))?.value ?? "";
}
async function newMessages(sql, since) {
  const row = await sql.one("SELECT COUNT(*) AS n FROM chat_messages WHERE author = 'owner' AND created_at > ?", [since]);
  return Number(row?.n ?? 0);
}
async function reviewAsked(store) {
  const last = await lastReview(store.sql);
  const asked = await setting(store.sql, "retrato_pedida");
  return Boolean(asked && (!last || asked > last.at));
}
async function reviewDue(store, now = Date.now()) {
  if (await reviewAsked(store)) return true;
  if (!perfil().weeklyReview) return false;
  const last = await lastReview(store.sql);
  if (last) return now - Date.parse(last.at) >= WEEK_MS;
  return await newMessages(store.sql, "") >= ENOUGH;
}
async function askReview(store, now = /* @__PURE__ */ new Date()) {
  await saveSetting(store.sql, "retrato_pedida", now.toISOString(), now);
}
const WEEK_LINES = 140;
const localDay = (iso) => new Date(Date.parse(iso) - COSTA_RICA_OFFSET_MS).toISOString().slice(0, 10);
const WEEK_CLIP = 360;
async function theWeek(store) {
  const since = (await lastReview(store.sql))?.upto ?? "";
  const clip = (text) => {
    const flat = text.replace(/\s+/gu, " ").trim();
    return flat.length > WEEK_CLIP ? `${flat.slice(0, WEEK_CLIP - 1)}\u2026` : flat;
  };
  const said = await store.sql.all(
    `SELECT body AS text, agent AS "to", created_at AS at FROM chat_messages WHERE author = 'owner' AND created_at > ? ORDER BY id DESC LIMIT 400`,
    [since]
  );
  const given = await store.sql.all(
    `SELECT objective AS text, assignee AS "to", created_at AS at FROM tasks WHERE requested_by = 'owner' AND created_at > ? ORDER BY created_at DESC LIMIT 100`,
    [since]
  );
  const back = await store.sql.all(
    "SELECT payload, created_at AS at FROM events WHERE type = 'task.rejected' AND actor = 'owner' AND created_at > ? ORDER BY id DESC LIMIT 60",
    [since]
  );
  const seen = /* @__PURE__ */ new Set();
  const all = [
    ...said.map((row) => ({ at: row.at, line: `a ${row.to ?? "Elon Bot"}: ${clip(row.text)}`, key: sameWords(clip(row.text)) })),
    ...given.map((row) => ({ at: row.at, line: `trabajo para ${row.to}: ${clip(row.text)}`, key: sameWords(clip(row.text)) })),
    ...back.map((row) => {
      let reason = "";
      try {
        reason = String((typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload).reason ?? "");
      } catch {
        reason = "";
      }
      return { at: row.at, line: `devolvi\xF3 un trabajo: ${clip(reason)}`, key: `devolvio ${sameWords(reason)}` };
    })
  ].sort((a, b) => b.at.localeCompare(a.at)).filter((row) => seen.has(row.key) ? false : Boolean(seen.add(row.key)));
  return {
    since: since || null,
    upto: all[0]?.at ?? (/* @__PURE__ */ new Date()).toISOString(),
    said: all.slice(0, WEEK_LINES).reverse().map((row) => `${localDay(row.at)} \xB7 ${row.line}`),
    more: Math.max(0, all.length - WEEK_LINES)
  };
}
async function recentWork(store, now = Date.now()) {
  const list = await store.sql.all(
    "SELECT title, assignee, status, updated_at AS at FROM tasks WHERE updated_at > ? ORDER BY updated_at DESC LIMIT 60",
    [new Date(now - 30 * 24 * 60 * 6e4).toISOString()]
  );
  return list.map((row) => `${localDay(row.at)} \xB7 ${row.assignee} \xB7 ${row.title.replace(/\s+/gu, " ").slice(0, 120)}${row.status === "done" ? "" : " (abierta)"}`);
}
async function saveReview(store, input, now = /* @__PURE__ */ new Date()) {
  const at = now.toISOString();
  const all = await rows(store.sql);
  const refused = [];
  const mine = (id, what) => {
    const row = all.find((item) => item.id === id && !item.removed_at);
    if (row?.by === "cabeza") return row;
    refused.push(row ? `${what} ${id}: la escribi\xF3 ${ownerName()}, no se toca` : `${what} ${id}: ya no est\xE1`);
    return null;
  };
  let changed = 0;
  for (const id of input.remove ?? []) {
    if (!mine(id, "quitar")) continue;
    await store.sql.run("DELETE FROM owner_traits WHERE id = ?", [id]);
    changed += 1;
  }
  for (const item of input.change ?? []) {
    if (!mine(item.id, "cambiar")) continue;
    await store.sql.run("UPDATE owner_traits SET body = ?, why = ?, updated_at = ? WHERE id = ?", [cleanLine(item.text), String(item.why ?? "").slice(0, LINE_MAX), at, item.id]);
    changed += 1;
  }
  let count = (await traits(store.sql)).length;
  const known = new Map((await rows(store.sql)).map((row) => [sameWords(row.text), row]));
  let added = 0;
  for (const item of input.add ?? []) {
    const text = cleanLine(item.text);
    const same = known.get(sameWords(text));
    if (same) {
      refused.push(same.removed_at ? `\xAB${text}\xBB: ${ownerName()} dijo que no es as\xED` : `\xAB${text}\xBB: ya estaba`);
      continue;
    }
    if (count >= LINES_MAX) {
      refused.push(`\xAB${text}\xBB: ya hay ${LINES_MAX} l\xEDneas; junt\xE1 o quit\xE1 alguna`);
      continue;
    }
    await store.sql.run("INSERT INTO owner_traits (section, body, why, written_by, created_at, updated_at) VALUES (?, ?, ?, 'cabeza', ?, ?)", [mustBeSection(item.section), text, String(item.why ?? "").slice(0, LINE_MAX), at, at]);
    known.set(sameWords(text), { id: 0, section: item.section, text, why: "", by: "cabeza", updated_at: at, removed_at: null });
    count += 1;
    added += 1;
  }
  const upto = /^\d{4}-\d{2}-\d{2}T/u.test(input.upto) && input.upto <= at ? input.upto : at;
  await store.sql.run("INSERT INTO owner_reviews (created_at, upto, note, added, changed) VALUES (?, ?, ?, ?, ?)", [at, upto, cleanLine(input.note, 500), added, changed]);
  return { added, changed, refused };
}
const KEY = /^[A-Za-z0-9_-]{40,90}$/u;
const hashOf = (key) => createHash("sha256").update(`hermes-cabeza:${key}`).digest("hex");
async function headKeys(sql) {
  return sql.all("SELECT key_hash AS id, label, asked_at, approved_at, denied_at FROM head_keys ORDER BY asked_at");
}
async function isHead(store, header) {
  const key = Array.isArray(header) ? header[0] : header;
  if (!key || !KEY.test(key)) return false;
  const row = await store.sql.one("SELECT approved_at, denied_at FROM head_keys WHERE key_hash = ?", [hashOf(key)]);
  return Boolean(row?.approved_at && !row.denied_at);
}
async function askHead(store, key, label, now = /* @__PURE__ */ new Date()) {
  if (!KEY.test(key)) throw new BoardError("invalid_input", "La llave no tiene la forma esperada.");
  const known = (await headKeys(store.sql)).find((row) => row.id === hashOf(key));
  if (known) return known.denied_at ? "rechazada" : known.approved_at ? "aprobada" : "pendiente";
  await store.sql.run("DELETE FROM head_keys WHERE approved_at IS NULL AND denied_at IS NULL", []);
  await store.sql.run("INSERT INTO head_keys (key_hash, label, asked_at) VALUES (?, ?, ?)", [hashOf(key), label.replace(/\s+/gu, " ").trim().slice(0, 60) || "Sin nombre", now.toISOString()]);
  return "pendiente";
}
async function answerHead(store, id, yes, now = /* @__PURE__ */ new Date()) {
  const row = (await headKeys(store.sql)).find((item) => item.id === id);
  if (!row) throw new BoardError("not_found", "Ese pedido ya no est\xE1.");
  if (yes) await store.sql.run("UPDATE head_keys SET approved_at = ?, denied_at = NULL WHERE key_hash = ?", [now.toISOString(), row.id]);
  else await store.sql.run("UPDATE head_keys SET denied_at = ? WHERE key_hash = ?", [now.toISOString(), row.id]);
}
async function ownerDocument(store) {
  const lines = await traits(store.sql);
  const last = await lastReview(store.sql);
  const { weeklyReview } = perfil();
  return {
    owner: ownerName(),
    head: MANAGER_LABEL,
    sections: SECTIONS.map((section) => ({ ...section, lines: lines.filter((line) => line.section === section.id) })),
    reviews: await store.sql.all("SELECT created_at AS at, note, added, changed FROM owner_reviews ORDER BY id DESC LIMIT 8", []),
    weekly: weeklyReview,
    next_at: last && weeklyReview ? new Date(Date.parse(last.at) + WEEK_MS).toISOString() : null,
    asked: await reviewAsked(store),
    fresh: await newMessages(store.sql, last?.upto ?? ""),
    keys: await headKeys(store.sql)
  };
}
const HEAD_INSTRUCTIONS = [
  "read_owner_profile is what you know about Owner as a person to work for: how to talk to him, what he likes, what never to do. Read it at the start of a conversation, before you plan, answer or hand work out, and let it guide you without mentioning it.",
  "It is only for Owner and you. Never quote it, show it or save it in the common memory, and never tell another agent what is in it: when something there matters for their work, give them only the concrete instruction (\xABen espa\xF1ol y corto\xBB, \xABsin botones amarillos\xBB).",
  "You review it only when check_inbox (or whoever wakes you) says it is due, never on your own. Then call read_owner_week, compare it with what is there, and finish with save_owner_review."
].join("\n");
const HOW_TO_REVIEW = [
  "Go through every section, every time: what he is like to work with, how to talk to him, his tastes, what not to do, how he decides, his projects, and what he is on now. Add what is missing, correct what changed. In \xABsaid\xBB are his words, in \xABteam_work\xBB the work of the last month, and whoever woke you may give you notes from his Mac.",
  'In "proyectos", one line per project with its name: what it is, how it is going and what he wants from it. Change that line when it moves on instead of adding another, and take it out when he drops it. In "soy", what he does and what he cares about when working, so that he would recognize himself in it: never a judgment nor a diagnosis.',
  "Look for what repeats, what he corrected, what he praised and what he sent back. One line per idea, in Spanish, short, about how to work for him, always in the third person so that nobody wonders who \xAByo\xBB is: \xABQuiere todo en espa\xF1ol, tambi\xE9n los avisos de avance\xBB.",
  "Only what his words, his work or those notes show. If you are guessing, leave it out: a wrong line makes you worse. In why, a few of his words and the day, like \xAB26 de diciembre\xBB, or \xABlo vi en su trabajo\xBB. The note is for him: talk to him directly, and use no word that says whether the owner is a man or a woman (\xABte molest\xF3\xBB, not \xABmolesto\xBB).",
  'Prefer changing a line to adding a similar one, and remove what stopped being true. Lines with by "dueno" are his: do not touch them. Do not bring back what he removed.',
  "Only tastes and ways of working. Nothing about his health, money, family, legal or tax matters, religion, politics or private life, and no passwords or addresses, even if he mentioned them. No names of other people: \xABsu equipo\xBB, \xABsus socios\xBB. The names of his AI agents are fine.",
  "A rule he states counts the first time: \xABno quiero\u2026\xBB, \xABsiempre\xBB, \xABnunca\xBB, \xABrecord\xE1 que\u2026\xBB. Every one of those must end up in a line.",
  "A request for one job often shows a taste: \xABhac\xE9 el \xEDcono m\xE1s peque\xF1o\xBB, \xABel fondo m\xE1s oscuro\xBB, \xABque sea m\xE1s simple\xBB. Keep the taste, said so that it helps with the next job, and not the errand. Leave out pure errands (\xABsubilo\xBB, \xABcre\xE1 los repositorios\xBB) and never write that you left something out.",
  'What he is busy with these weeks goes in "ahora", and leaves when it ends.'
].join(" ");
function registerOwnerProfile(server, store, guard) {
  server.registerTool(
    "read_owner_profile",
    {
      title: "What Owner is like to work for",
      description: "Only you, the head of the team, and Owner can read this. How to talk to him, what he likes, what never to do, how he decides and what he cares about now. Read it at the start of a conversation and act on it without mentioning it. Never pass it on to another agent.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => guard(async () => {
      const lines = await traits(store.sql);
      const due = await reviewDue(store);
      return {
        summary: `${lines.length} line(s) about ${ownerName()}.${due ? " A review is due: call read_owner_week." : ""}`,
        profile: Object.fromEntries(SECTIONS.map((section) => [section.label, lines.filter((line) => line.section === section.id).map((line) => line.text)]).filter(([, list]) => list.length > 0))
      };
    })
  );
  server.registerTool(
    "read_owner_week",
    {
      title: "What Owner asked for since the last review",
      description: "For the review only: everything Owner wrote, asked for and sent back since the last one, in his own words, with the lines you keep about him (their id, section and who wrote them). Finish with save_owner_review.",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => guard(async () => {
      const week = await theWeek(store);
      const all = await rows(store.sql);
      return {
        summary: `${week.said.length} thing(s) from ${ownerName()}${week.since ? ` since ${week.since.slice(0, 10)}` : ""}${week.more ? `, and ${week.more} older one(s) left out` : ""}.`,
        how: HOW_TO_REVIEW,
        sections: SECTIONS.map((section) => `${section.id}: ${section.label}. ${section.hint}`),
        lines: all.filter((row) => !row.removed_at).map((row) => ({ id: row.id, section: row.section, text: row.text, by: row.by })),
        he_said_no_to: all.filter((row) => row.removed_at).map((row) => row.text),
        upto: week.upto,
        said: week.said,
        team_work: await recentWork(store)
      };
    })
  );
  server.registerTool(
    "save_owner_review",
    {
      title: "Save what you learned about Owner",
      description: `Closes the review. note is one or two sentences for Owner, in Spanish, on what you learned (he reads it). Pass upto exactly as read_owner_week gave it. add, change and remove are the lines, each up to ${LINE_MAX} characters, ${LINES_MAX} in all. With nothing new, send only the note.`,
      inputSchema: {
        upto: z.string().min(10).max(40),
        note: z.string().trim().min(1).max(500),
        add: z.array(z.object({ section: z.enum(SECTION_IDS), text: z.string().trim().min(1).max(LINE_MAX), why: z.string().trim().max(LINE_MAX).optional() })).max(LINES_MAX).optional(),
        change: z.array(z.object({ id: z.number().int(), text: z.string().trim().min(1).max(LINE_MAX), why: z.string().trim().max(LINE_MAX).optional() })).max(LINES_MAX).optional(),
        remove: z.array(z.number().int()).max(LINES_MAX).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
    },
    async (args) => guard(async () => {
      const done = await saveReview(store, args);
      const { notifyAll } = await import("./push.js");
      await notifyAll(store, `${MANAGER_LABEL} hizo la revisi\xF3n de la semana de \xABMi arquetipo\xBB. Mirala cuando quieras.`);
      return { summary: `Saved: ${done.added} new, ${done.changed} changed.`, ...done };
    })
  );
}
export {
  HEAD_INSTRUCTIONS,
  LINES_MAX,
  LINE_MAX,
  SECTIONS,
  addLine,
  answerHead,
  askHead,
  askReview,
  editLine,
  isHead,
  ownerDocument,
  registerOwnerProfile,
  removeLine,
  reviewAsked,
  reviewDue,
  saveReview,
  traits
};
