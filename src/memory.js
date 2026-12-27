import { normalizeBotName } from "./bots.js";
import { BoardError } from "./errors.js";
import { isManagerName, MANAGER_LABEL, managerKeyed } from "./manager.js";
import { ownerName } from "./perfil.js";
const MEMORY_TEXT_MAX = 8e3;
const MEMORY_TOPIC_MAX = 120;
const SEARCH_WINDOW = 1500;
const SNIPPET = 280;
const STOPWORDS = /* @__PURE__ */ new Set([
  "a",
  "al",
  "con",
  "de",
  "del",
  "el",
  "en",
  "es",
  "la",
  "las",
  "lo",
  "los",
  "o",
  "para",
  "por",
  "que",
  "se",
  "su",
  "un",
  "una",
  "y",
  "the",
  "of",
  "and",
  "to",
  "in"
]);
function keyOf(value) {
  return normalizeBotName(value).replace(/\s+/gu, " ");
}
function shownName(name) {
  const value = name?.trim() ?? "";
  if (!value) return "";
  if (isManagerName(value)) return MANAGER_LABEL;
  const key = keyOf(value);
  if (key === "owner") return `${ownerName()}`;
  if (key === "elon" || key === "grok" || key === "elon bot") return "Elon Bot";
  return value;
}
function toMemory(row) {
  return {
    id: Number(row.id),
    author: shownName(row.author),
    topic: row.topic,
    text: row.body,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}
async function saveMemory(sql, input, now = /* @__PURE__ */ new Date()) {
  const author = managerKeyed(input.author.trim()).slice(0, 120);
  const topic = input.topic.trim().replace(/\s+/gu, " ");
  const text = input.text.trim();
  if (!author) throw new BoardError("invalid_input", "Falta qui\xE9n escribe la nota.");
  if (!topic) throw new BoardError("invalid_input", "Falta el tema de la nota.");
  if (topic.length > MEMORY_TOPIC_MAX) throw new BoardError("invalid_input", `El tema puede tener hasta ${MEMORY_TOPIC_MAX} caracteres.`);
  if (!text) throw new BoardError("invalid_input", "La nota est\xE1 vac\xEDa.");
  const authorKey = keyOf(author);
  const topicKey = keyOf(topic);
  const at = now.toISOString();
  return sql.transaction(async (tx) => {
    const existing = await tx.one(
      "SELECT id, author, topic, body, created_at, updated_at FROM memories WHERE author_key = ? AND topic_key = ?",
      [authorKey, topicKey]
    );
    if (!existing) {
      if (text.length > MEMORY_TEXT_MAX) throw new BoardError("invalid_input", `La nota puede tener hasta ${MEMORY_TEXT_MAX} caracteres.`);
      const row = await tx.one(
        `INSERT INTO memories (author, author_key, topic, topic_key, body, created_at, updated_at)
         VALUES (@author, @authorKey, @topic, @topicKey, @body, @at, @at)
         RETURNING id, author, topic, body, created_at, updated_at`,
        { author, authorKey, topic, topicKey, body: text, at }
      );
      if (!row) throw new BoardError("invalid_input", "La nota no se guard\xF3.");
      return toMemory(row);
    }
    const body = input.mode === "append" ? `${existing.body}

${text}`.slice(-MEMORY_TEXT_MAX) : text;
    if (body.length > MEMORY_TEXT_MAX) throw new BoardError("invalid_input", `La nota puede tener hasta ${MEMORY_TEXT_MAX} caracteres.`);
    await tx.run("UPDATE memories SET body = @body, topic = @topic, updated_at = @at WHERE id = @id", {
      body,
      topic,
      at,
      id: existing.id
    });
    return toMemory({ ...existing, body, topic, updated_at: at });
  });
}
async function readMemory(sql, filter = {}) {
  const rows = await sql.all(
    "SELECT id, author, topic, body, created_at, updated_at FROM memories ORDER BY updated_at DESC LIMIT 500"
  );
  const author = filter.author?.trim() ? keyOf(managerKeyed(filter.author.trim())) : "";
  const topic = filter.topic?.trim() ? keyOf(filter.topic) : "";
  const limit = Math.min(Math.max(filter.limit ?? 30, 1), 100);
  return rows.filter((row) => !author || keyOf(row.author) === author || keyOf(row.author).startsWith(`${author} `)).filter((row) => !topic || keyOf(row.topic).includes(topic)).slice(0, limit).map(toMemory);
}
function searchTerms(query) {
  const words = keyOf(query).split(/[^\p{L}\p{N}@._-]+/u).map((word) => word.replace(/^[._-]+|[._-]+$/gu, "")).filter((word) => word.length >= 2 && !STOPWORDS.has(word));
  return [...new Set(words)].slice(0, 12);
}
function snippet(text, terms) {
  const flat = text.replace(/\s+/gu, " ").trim();
  if (flat.length <= SNIPPET) return flat;
  const plain = keyOf(flat);
  const first = terms.map((term) => plain.indexOf(term)).filter((at) => at >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, Math.min(first - 60, flat.length - SNIPPET));
  return `${start > 0 ? "\u2026" : ""}${flat.slice(start, start + SNIPPET).trim()}${start + SNIPPET < flat.length ? "\u2026" : ""}`;
}
async function candidates(sql, sinceIso, dotName) {
  const since = sinceIso ? "WHERE created_at >= ?" : "";
  const params = sinceIso ? [sinceIso] : [];
  const [tasks, updates, talks, chat, notes] = await Promise.all([
    sql.all(
      `SELECT id, title, objective, context, assignee, requested_by, close_reason, handoff_note, updated_at FROM tasks
        ${sinceIso ? "WHERE updated_at >= ?" : ""} ORDER BY updated_at DESC LIMIT ${SEARCH_WINDOW}`,
      params
    ),
    sql.all(
      `SELECT u.task_id, u.author, u.message, u.created_at, t.title FROM updates u LEFT JOIN tasks t ON t.id = u.task_id
        ${sinceIso ? "WHERE u.created_at >= ?" : ""} ORDER BY u.created_at DESC LIMIT ${SEARCH_WINDOW}`,
      params
    ),
    sql.all(
      `SELECT from_actor, to_actor, note, task_id, created_at FROM talks ${since} ORDER BY id DESC LIMIT ${SEARCH_WINDOW}`,
      params
    ),
    sql.all(
      `SELECT author, agent, body, created_at FROM chat_messages ${since} ORDER BY id DESC LIMIT ${SEARCH_WINDOW}`,
      params
    ),
    sql.all(
      `SELECT id, author, topic, body, created_at, updated_at FROM memories
        ${sinceIso ? "WHERE updated_at >= ?" : ""} ORDER BY updated_at DESC LIMIT ${SEARCH_WINDOW}`,
      params
    )
  ]);
  const chatAuthor = (row) => {
    if (row.author === "owner") return { by: `${ownerName()}`, to: row.agent ? shownName(row.agent) : "Elon Bot" };
    if (row.author === "claude") return { by: MANAGER_LABEL, to: `${ownerName()}` };
    if (row.author === "dot") return { by: dotName, to: `${ownerName()}` };
    return { by: row.agent ? shownName(row.agent) : "Elon Bot", to: `${ownerName()}` };
  };
  return [
    ...tasks.map((row) => {
      const parts = [row.title, row.objective, row.context, row.handoff_note ?? "", row.close_reason ?? ""];
      return {
        source: "tarjeta",
        by: shownName(row.requested_by) || MANAGER_LABEL,
        to: shownName(row.assignee),
        request_id: row.id,
        title: row.title,
        at: row.updated_at,
        haystack: parts.join("\n"),
        shown: [row.objective, row.close_reason ? `Resultado: ${row.close_reason}` : ""].filter(Boolean).join(" \u2014 ")
      };
    }),
    ...updates.map((row) => ({
      source: "avance",
      by: shownName(row.author),
      request_id: row.task_id,
      title: row.title ?? void 0,
      at: row.created_at,
      haystack: `${row.title ?? ""}
${row.message}`,
      shown: row.message
    })),
    ...talks.map((row) => ({
      source: "mensaje",
      by: shownName(row.from_actor),
      to: shownName(row.to_actor),
      request_id: row.task_id ?? void 0,
      at: row.created_at,
      haystack: row.note,
      shown: row.note
    })),
    ...chat.map((row) => ({
      source: "chat",
      ...chatAuthor(row),
      at: row.created_at,
      haystack: row.body,
      shown: row.body
    })),
    ...notes.map((row) => ({
      source: "memoria",
      by: shownName(row.author),
      title: row.topic,
      at: row.updated_at,
      haystack: `${row.topic}
${row.body}`,
      shown: row.body
    }))
  ];
}
async function searchEverything(sql, query, options = {}) {
  const terms = searchTerms(query);
  if (terms.length === 0) throw new BoardError("invalid_input", "Escrib\xED al menos una palabra para buscar (de dos letras o m\xE1s).");
  const limit = Math.min(Math.max(options.limit ?? 15, 1), 40);
  const now = options.now ?? /* @__PURE__ */ new Date();
  const sinceIso = options.sinceDays ? new Date(now.getTime() - options.sinceDays * 24 * 60 * 6e4).toISOString() : null;
  const fromKey = options.from?.trim() ? keyOf(shownName(managerKeyed(options.from.trim()))) : "";
  const scored = (await candidates(sql, sinceIso, options.dotName || "Dot de ChatGPT")).filter((row) => !fromKey || keyOf(row.by) === fromKey || keyOf(row.by).startsWith(fromKey)).map((row) => {
    const plain = keyOf(row.haystack);
    return { row, found: terms.filter((term) => plain.includes(term)).length };
  }).filter((entry) => entry.found > 0);
  const pool = scored.filter((entry) => entry.found >= Math.ceil(terms.length / 2));
  const hits = pool.sort((a, b) => b.found - a.found || Date.parse(b.row.at) - Date.parse(a.row.at)).slice(0, limit).map(({ row, found }) => ({
    source: row.source,
    by: row.by,
    ...row.to ? { to: row.to } : {},
    ...row.request_id ? { request_id: row.request_id } : {},
    ...row.title ? { title: row.title } : {},
    text: snippet(row.shown || row.haystack, terms),
    at: row.at,
    match: found === terms.length ? "completa" : "parcial"
  }));
  return { terms, hits };
}
const MEMORY_INSTRUCTIONS = [
  "Hermes is the team's shared memory. Before you answer a question about past work, a guest, a price, a decision or anything another agent may have done, call search_everything: it looks through every card, answer, message and chat on the board, and every note.",
  'When you finish something the others should know (a decision Owner made, the current state of a project, a style, a contact, a number), save it with save_memory under a short topic in Spanish (for example "Estado del proyecto" or "Estilo de fotos"). The same topic replaces your previous note; mode "append" adds to it. read_memory lists the notes of everyone.',
  "Notes are read by every agent. Do not save passwords, keys, card numbers or anything Owner would not want the whole team to read."
].join("\n");
export {
  MEMORY_INSTRUCTIONS,
  MEMORY_TEXT_MAX,
  MEMORY_TOPIC_MAX,
  keyOf,
  readMemory,
  saveMemory,
  searchEverything,
  searchTerms,
  shownName
};
