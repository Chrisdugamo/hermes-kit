import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { postgresSql } from "./sql.js";
const SCHEMA = `
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  objective TEXT NOT NULL CHECK (length(trim(objective)) > 0),
  context TEXT NOT NULL DEFAULT '',
  do_not_touch TEXT NOT NULL CHECK (json_valid(do_not_touch)),
  done_criteria TEXT NOT NULL CHECK (length(trim(done_criteria)) > 0),
  due TEXT,
  assignee TEXT NOT NULL CHECK (length(trim(assignee)) > 0),
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL CHECK (status IN ('open', 'claimed', 'in_progress', 'blocked', 'needs_review', 'done')),
  claimed_by TEXT,
  claimed_at TEXT,
  handoff_note TEXT,
  handoff_note_author TEXT,
  handoff_note_at TEXT,
  close_decision TEXT CHECK (close_decision IS NULL OR close_decision IN ('accept', 'reject')),
  close_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE updates (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  author TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL,
  evidence TEXT NOT NULL CHECK (json_valid(evidence)),
  created_at TEXT NOT NULL
);

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL,
  type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  actor TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  created_at TEXT NOT NULL
);

CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_assignee ON tasks(assignee, status);
CREATE INDEX idx_updates_task ON updates(task_id, created_at);
CREATE INDEX idx_events_task ON events(task_id, id);

CREATE TRIGGER updates_immutable_update
BEFORE UPDATE ON updates
BEGIN
  SELECT RAISE(ABORT, 'updates are immutable');
END;

CREATE TRIGGER updates_immutable_delete
BEFORE DELETE ON updates
BEGIN
  SELECT RAISE(ABORT, 'updates are immutable');
END;

CREATE TRIGGER events_immutable_update
BEFORE UPDATE ON events
BEGIN
  SELECT RAISE(ABORT, 'events are immutable');
END;

CREATE TRIGGER events_immutable_delete
BEFORE DELETE ON events
BEGIN
  SELECT RAISE(ABORT, 'events are immutable');
END;

CREATE TABLE actors (
  actor TEXT NOT NULL,
  sub_agent TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('active', 'working', 'blocked')),
  current_task_id TEXT,
  note TEXT,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (actor, sub_agent)
);

CREATE TABLE bots (
  name TEXT PRIMARY KEY,
  shape TEXT NOT NULL,
  color TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
const BOTS_TABLE = `
CREATE TABLE IF NOT EXISTS bots (
  name TEXT PRIMARY KEY,
  shape TEXT NOT NULL,
  color TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
const ACTORS_TABLE = `
CREATE TABLE IF NOT EXISTS actors (
  actor TEXT NOT NULL,
  sub_agent TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('active', 'working', 'blocked')),
  current_task_id TEXT,
  note TEXT,
  last_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (actor, sub_agent)
);
`;
function openDatabase(path) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  const version = db.pragma("user_version", { simple: true });
  if (version === 0) {
    db.exec(SCHEMA);
  } else if (version === 1) {
    db.exec(ACTORS_TABLE);
    db.exec(BOTS_TABLE);
  } else if (version === 2) {
    db.exec(BOTS_TABLE);
  } else if (version !== 3 && version !== 4) {
    db.close();
    throw new Error(`Unsupported bridge-mcp database version ${version}`);
  }
  ensureSqliteV4(db);
  return db;
}
const SQLITE_V4 = `
CREATE TABLE IF NOT EXISTS talks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_actor TEXT NOT NULL,
  to_actor TEXT NOT NULL,
  note TEXT NOT NULL,
  task_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author TEXT NOT NULL CHECK (author IN ('owner', 'claude', 'elon', 'dot')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_attachments (
  id TEXT PRIMARY KEY,
  message_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes BLOB,
  blob_url TEXT,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author TEXT NOT NULL,
  author_key TEXT NOT NULL,
  topic TEXT NOT NULL,
  topic_key TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_memories_key ON memories(author_key, topic_key);
CREATE TABLE IF NOT EXISTS agent_roles (
  agent_key TEXT PRIMARY KEY,
  agent TEXT NOT NULL,
  does TEXT NOT NULL,
  does_not TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS panel_passkeys (
  id TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT '[]',
  device TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS panel_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_folders (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_places (
  task_id TEXT PRIMARY KEY,
  folder_id TEXT NOT NULL,
  placed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_archetypes (
  agent_key TEXT PRIMARY KEY,
  agent TEXT NOT NULL,
  body TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS owner_traits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section TEXT NOT NULL,
  body TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  written_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  removed_at TEXT
);
CREATE TABLE IF NOT EXISTS owner_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  upto TEXT NOT NULL,
  note TEXT NOT NULL,
  added INTEGER NOT NULL DEFAULT 0,
  changed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS head_keys (
  key_hash TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  asked_at TEXT NOT NULL,
  approved_at TEXT,
  denied_at TEXT
);
CREATE TABLE IF NOT EXISTS kit_settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kit_connections (
  platform TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  created_at TEXT NOT NULL,
  first_seen_at TEXT,
  last_seen_at TEXT,
  introduced_at TEXT,
  how TEXT
);
CREATE TABLE IF NOT EXISTS door_grants (
  id_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  client_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  data TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kit_agents (
  agent_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  platform TEXT NOT NULL,
  main INTEGER NOT NULL DEFAULT 0,
  about TEXT NOT NULL DEFAULT '',
  shape TEXT,
  color TEXT,
  picture TEXT,
  picture_at TEXT,
  routines TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workdirs (
  name_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  made_at TEXT
);
CREATE TABLE IF NOT EXISTS routine_requests (
  task_id TEXT PRIMARY KEY,
  agent_key TEXT NOT NULL,
  agent TEXT NOT NULL,
  routine TEXT,
  turn_on INTEGER,
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hermes_agents (
  agent_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  program TEXT NOT NULL,
  about TEXT NOT NULL DEFAULT '',
  model TEXT,
  workdir TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_settings (
  task_id TEXT PRIMARY KEY,
  lead TEXT NOT NULL,
  agents TEXT NOT NULL DEFAULT '[]',
  model TEXT,
  workdir TEXT,
  place TEXT,
  first_message_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS task_reviews (
  task_id TEXT PRIMARY KEY,
  reviewer TEXT NOT NULL,
  state TEXT NOT NULL,
  note TEXT,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS wakes (
  id TEXT PRIMARY KEY,
  agent_key TEXT NOT NULL,
  agent TEXT NOT NULL,
  subject TEXT NOT NULL,
  waker TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  seen_at TEXT,
  failed_at TEXT,
  note TEXT
);
CREATE INDEX IF NOT EXISTS wakes_agent ON wakes (agent_key, sent_at);
CREATE TABLE IF NOT EXISTS biz_partners (
  id TEXT PRIMARY KEY,
  link TEXT NOT NULL UNIQUE,
  side TEXT NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  key TEXT NOT NULL,
  mine TEXT NOT NULL,
  theirs TEXT NOT NULL,
  looks TEXT,
  known TEXT,
  paused INTEGER NOT NULL,
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS biz_invites (
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE TABLE IF NOT EXISTS biz_messages (
  partner_id TEXT NOT NULL,
  mid TEXT NOT NULL,
  chat TEXT NOT NULL,
  mine INTEGER NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  state TEXT NOT NULL,
  re TEXT,
  task_id TEXT,
  draft TEXT,
  helped INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  note TEXT,
  member TEXT,
  agent TEXT,
  asks TEXT,
  files TEXT,
  draft_files TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (partner_id, mid)
);
CREATE TABLE IF NOT EXISTS biz_files (
  partner_id TEXT NOT NULL,
  rid TEXT NOT NULL,
  file_id TEXT NOT NULL,
  look INTEGER NOT NULL,
  used INTEGER NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (partner_id, rid)
);
CREATE TABLE IF NOT EXISTS biz_groups (
  id TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  name TEXT NOT NULL,
  you TEXT NOT NULL,
  mine TEXT NOT NULL,
  roster TEXT NOT NULL,
  looks TEXT,
  state TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS biz_group_members (
  group_id TEXT NOT NULL,
  id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  agents TEXT NOT NULL,
  looks TEXT,
  state TEXT NOT NULL,
  PRIMARY KEY (group_id, id)
);
CREATE TABLE IF NOT EXISTS biz_group_out (
  group_id TEXT NOT NULL,
  partner_id TEXT NOT NULL,
  mid TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (group_id, partner_id, mid)
);
CREATE INDEX IF NOT EXISTS biz_messages_chat ON biz_messages (partner_id, chat, created_at);
CREATE INDEX IF NOT EXISTS biz_messages_task ON biz_messages (task_id);
CREATE TABLE IF NOT EXISTS biz_nonces (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS session_shelf (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS wakes_subject ON wakes (subject);
CREATE TABLE IF NOT EXISTS threads (
  agent_key TEXT NOT NULL,
  place TEXT NOT NULL,
  url TEXT,
  created_at TEXT NOT NULL,
  used_at TEXT NOT NULL,
  PRIMARY KEY (agent_key, place)
);
CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  agents TEXT NOT NULL,
  status TEXT NOT NULL,
  understanding TEXT NOT NULL DEFAULT '',
  consulta_id TEXT,
  options TEXT NOT NULL DEFAULT '[]',
  recommended INTEGER,
  chosen INTEGER,
  continuing TEXT NOT NULL DEFAULT '[]',
  picks TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
function ensureSqliteV4(db) {
  const cols = db.prepare("PRAGMA table_info(actors)").all();
  if (!cols.some((col) => col.name === "talking_to")) {
    db.exec("ALTER TABLE actors ADD COLUMN talking_to TEXT");
  }
  db.exec(SQLITE_V4);
  const talkCols = db.prepare("PRAGMA table_info(talks)").all();
  if (!talkCols.some((col) => col.name === "parent")) {
    db.exec("ALTER TABLE talks ADD COLUMN parent TEXT");
  }
  widenChatAuthors(db);
  for (const table of ["updates", "events"]) {
    db.exec(`DROP TRIGGER IF EXISTS ${table}_immutable_delete;
      CREATE TRIGGER ${table}_immutable_delete BEFORE DELETE ON ${table}
      WHEN NOT EXISTS (SELECT 1 FROM session_shelf WHERE id = OLD.task_id AND state = 'deleted')
      BEGIN SELECT RAISE(ABORT, '${table} are immutable'); END;`);
  }
  const chatCols = db.prepare("PRAGMA table_info(chat_messages)").all();
  if (!chatCols.some((col) => col.name === "agent")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN agent TEXT");
  }
  if (!chatCols.some((col) => col.name === "handled_by")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN handled_by TEXT");
  }
  if (!chatCols.some((col) => col.name === "task_id")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN task_id TEXT");
  }
  if (!chatCols.some((col) => col.name === "quote")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN quote TEXT");
  }
  if (!chatCols.some((col) => col.name === "meeting_id")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN meeting_id TEXT");
  }
  if (!chatCols.some((col) => col.name === "choices")) {
    db.exec("ALTER TABLE chat_messages ADD COLUMN choices TEXT");
  }
  const botCols = db.prepare("PRAGMA table_info(bots)").all();
  if (!botCols.some((col) => col.name === "about")) {
    db.exec("ALTER TABLE bots ADD COLUMN about TEXT");
  }
  if (!botCols.some((col) => col.name === "routines")) {
    db.exec("ALTER TABLE bots ADD COLUMN routines TEXT");
  }
  const taskCols = db.prepare("PRAGMA table_info(tasks)").all();
  if (!taskCols.some((col) => col.name === "requested_by")) {
    db.exec("ALTER TABLE tasks ADD COLUMN requested_by TEXT");
  }
  if (!taskCols.some((col) => col.name === "consulta_id")) {
    db.exec("ALTER TABLE tasks ADD COLUMN consulta_id TEXT");
  }
  const bizCols = db.prepare("PRAGMA table_info(biz_partners)").all();
  if (bizCols.length > 0 && !bizCols.some((col) => col.name === "known")) {
    db.exec("ALTER TABLE biz_partners ADD COLUMN known TEXT");
  }
  const wakeCols = db.prepare("PRAGMA table_info(wakes)").all();
  if (!wakeCols.some((col) => col.name === "place")) {
    db.exec("ALTER TABLE wakes ADD COLUMN place TEXT");
  }
  const meetingCols = db.prepare("PRAGMA table_info(meetings)").all();
  if (!meetingCols.some((col) => col.name === "picks")) {
    db.exec("ALTER TABLE meetings ADD COLUMN picks TEXT NOT NULL DEFAULT '[]'");
  }
  for (const [name, empty] of [["models", "{}"], ["files", "[]"], ["rounds", "[]"], ["plans", "[]"]]) {
    if (!meetingCols.some((col) => col.name === name)) db.exec(`ALTER TABLE meetings ADD COLUMN ${name} TEXT NOT NULL DEFAULT '${empty}'`);
  }
  db.pragma("user_version = 4");
}
function widenChatAuthors(db) {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'chat_messages'").get();
  if (!row?.sql || row.sql.includes("'dot'")) return;
  db.exec(`
    CREATE TABLE chat_messages_elon (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author TEXT NOT NULL CHECK (author IN ('owner', 'claude', 'elon', 'dot')),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO chat_messages_elon (id, author, body, created_at)
      SELECT id, author, body, created_at FROM chat_messages;
    DROP TABLE chat_messages;
    ALTER TABLE chat_messages_elon RENAME TO chat_messages;
  `);
}
const POSTGRES_SCHEMA = `
CREATE TABLE IF NOT EXISTS schema_migrations (version integer primary key);
CREATE TABLE IF NOT EXISTS tasks (
  id text primary key,
  title text not null,
  objective text not null,
  context text not null default '',
  do_not_touch text not null,
  done_criteria text not null,
  due text,
  assignee text not null,
  priority text not null,
  status text not null,
  claimed_by text,
  claimed_at text,
  handoff_note text,
  handoff_note_author text,
  handoff_note_at text,
  close_decision text,
  close_reason text,
  created_at text not null,
  updated_at text not null,
  last_activity_at text not null,
  closed_at text
);
CREATE TABLE IF NOT EXISTS updates (
  seq integer generated by default as identity,
  id text primary key,
  task_id text not null references tasks(id),
  author text not null,
  message text not null,
  status text not null,
  evidence text not null,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS events (
  id integer generated by default as identity primary key,
  task_id text not null,
  type text not null,
  from_status text,
  to_status text,
  actor text not null,
  payload text not null,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS actors (
  actor text not null,
  sub_agent text not null default '',
  status text not null,
  current_task_id text,
  note text,
  last_seen_at text not null,
  updated_at text not null,
  talking_to text,
  primary key (actor, sub_agent)
);
CREATE TABLE IF NOT EXISTS talks (
  id integer generated by default as identity primary key,
  from_actor text not null,
  to_actor text not null,
  note text not null,
  parent text,
  task_id text,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id integer generated by default as identity primary key,
  author text not null,
  body text not null,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS chat_attachments (
  id text primary key,
  message_id integer not null,
  name text not null,
  mime text not null,
  bytes bytea,
  blob_url text,
  size integer not null,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS bots (
  name text primary key,
  shape text not null,
  color text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS memories (
  id integer generated by default as identity primary key,
  author text not null,
  author_key text not null,
  topic text not null,
  topic_key text not null,
  body text not null,
  created_at text not null,
  updated_at text not null
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_memories_key ON memories(author_key, topic_key);
CREATE TABLE IF NOT EXISTS agent_roles (
  agent_key text primary key,
  agent text not null,
  does text not null,
  does_not text not null,
  updated_by text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS panel_passkeys (
  id text primary key,
  public_key text not null,
  counter bigint not null default 0,
  transports text not null default '[]',
  device text not null default '',
  created_at text not null,
  last_used_at text
);
CREATE TABLE IF NOT EXISTS panel_secrets (
  name text primary key,
  value text not null
);
CREATE TABLE IF NOT EXISTS session_folders (
  id text primary key,
  name text not null,
  position integer not null default 0,
  created_at text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS session_places (
  task_id text primary key,
  folder_id text not null,
  placed_at text not null
);
CREATE TABLE IF NOT EXISTS agent_archetypes (
  agent_key text primary key,
  agent text not null,
  body text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS owner_traits (
  id integer generated by default as identity primary key,
  section text not null,
  body text not null,
  why text not null default '',
  written_by text not null,
  created_at text not null,
  updated_at text not null,
  removed_at text
);
CREATE TABLE IF NOT EXISTS owner_reviews (
  id integer generated by default as identity primary key,
  created_at text not null,
  upto text not null,
  note text not null,
  added integer not null default 0,
  changed integer not null default 0
);
CREATE TABLE IF NOT EXISTS head_keys (
  key_hash text primary key,
  label text not null,
  asked_at text not null,
  approved_at text,
  denied_at text
);
CREATE TABLE IF NOT EXISTS kit_settings (
  name text primary key,
  value text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS kit_connections (
  platform text primary key,
  nonce text not null,
  created_at text not null,
  first_seen_at text,
  last_seen_at text,
  introduced_at text,
  how text
);
CREATE TABLE IF NOT EXISTS door_grants (
  id_hash text primary key,
  kind text not null,
  client_id text not null,
  nonce text not null,
  data text not null,
  expires_at text not null
);
CREATE TABLE IF NOT EXISTS kit_agents (
  agent_key text primary key,
  name text not null,
  platform text not null,
  main integer not null default 0,
  about text not null default '',
  shape text,
  color text,
  picture text,
  picture_at text,
  routines text,
  created_at text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS workdirs (
  name_key text primary key,
  name text not null,
  created_at text not null,
  made_at text
);
CREATE TABLE IF NOT EXISTS routine_requests (
  task_id text primary key,
  agent_key text not null,
  agent text not null,
  routine text,
  turn_on integer,
  body text not null default '',
  created_at text not null
);
CREATE TABLE IF NOT EXISTS hermes_agents (
  agent_key text primary key,
  name text not null,
  program text not null,
  about text not null default '',
  model text,
  workdir text,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS session_settings (
  task_id text primary key,
  lead text not null,
  agents text not null default '[]',
  model text,
  workdir text,
  place text,
  first_message_id integer,
  created_at text not null
);
CREATE TABLE IF NOT EXISTS task_reviews (
  task_id text primary key,
  reviewer text not null,
  state text not null,
  note text,
  at text not null
);
CREATE TABLE IF NOT EXISTS wakes (
  id text primary key,
  agent_key text not null,
  agent text not null,
  subject text not null,
  waker text not null,
  sent_at text not null,
  seen_at text,
  failed_at text,
  note text
);
CREATE INDEX IF NOT EXISTS wakes_agent ON wakes (agent_key, sent_at);
CREATE TABLE IF NOT EXISTS biz_partners (
  id text primary key,
  link text not null unique,
  side text not null,
  name text not null,
  url text not null,
  key text not null,
  mine text not null,
  theirs text not null,
  looks text,
  known text,
  paused integer not null,
  state text not null,
  created_at text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS biz_invites (
  id text primary key,
  hash text not null unique,
  created_at text not null,
  expires_at text not null,
  used_at text
);
CREATE TABLE IF NOT EXISTS biz_messages (
  partner_id text not null,
  mid text not null,
  chat text not null,
  mine integer not null,
  author text not null,
  body text not null,
  state text not null,
  re text,
  task_id text,
  draft text,
  helped integer not null,
  seen integer not null,
  note text,
  member text,
  agent text,
  asks text,
  files text,
  draft_files text,
  created_at text not null,
  updated_at text not null,
  primary key (partner_id, mid)
);
CREATE TABLE IF NOT EXISTS biz_files (
  partner_id text not null,
  rid text not null,
  file_id text not null,
  look integer not null,
  used integer not null,
  at text not null,
  primary key (partner_id, rid)
);
CREATE TABLE IF NOT EXISTS biz_groups (
  id text primary key,
  host text not null,
  name text not null,
  you text not null,
  mine text not null,
  roster text not null,
  looks text,
  state text not null,
  created_at text not null,
  updated_at text not null
);
CREATE TABLE IF NOT EXISTS biz_group_members (
  group_id text not null,
  id text not null,
  partner_id text not null,
  name text not null,
  agents text not null,
  looks text,
  state text not null,
  primary key (group_id, id)
);
CREATE TABLE IF NOT EXISTS biz_group_out (
  group_id text not null,
  partner_id text not null,
  mid text not null,
  at text not null,
  primary key (group_id, partner_id, mid)
);
CREATE INDEX IF NOT EXISTS biz_messages_chat ON biz_messages (partner_id, chat, created_at);
CREATE INDEX IF NOT EXISTS biz_messages_task ON biz_messages (task_id);
CREATE TABLE IF NOT EXISTS biz_nonces (
  id text primary key,
  at text not null
);
CREATE TABLE IF NOT EXISTS session_shelf (
  id text primary key,
  state text not null,
  at text not null
);
CREATE INDEX IF NOT EXISTS wakes_subject ON wakes (subject);
CREATE TABLE IF NOT EXISTS threads (
  agent_key text not null,
  place text not null,
  url text,
  created_at text not null,
  used_at text not null,
  primary key (agent_key, place)
);
CREATE TABLE IF NOT EXISTS meetings (
  id text primary key,
  topic text not null,
  agents text not null,
  status text not null,
  understanding text not null default '',
  consulta_id text,
  options text not null default '[]',
  recommended integer,
  chosen integer,
  continuing text not null default '[]',
  picks text not null default '[]',
  created_at text not null,
  updated_at text not null
);
`;
const COLLISION = /* @__PURE__ */ new Set(["23505", "42P07", "42701", "42710", "40P01", "40001"]);
const TRIES = 6;
async function migratePostgres(sql, pause = 250) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await createTables(sql);
    } catch (error) {
      if (attempt >= TRIES || !COLLISION.has(String(error?.code))) throw error;
      await new Promise((resolve) => setTimeout(resolve, pause * attempt * (0.5 + Math.random())));
    }
  }
}
async function createTables(sql) {
  const statements = POSTGRES_SCHEMA.split(";").map((part) => part.trim()).filter(Boolean);
  await sql.transaction(async (tx) => {
    for (const statement of statements) await tx.run(statement);
    await tx.run("INSERT INTO schema_migrations (version) VALUES (4) ON CONFLICT (version) DO NOTHING");
  });
  try {
    await sql.run("ALTER TABLE actors ADD COLUMN talking_to text");
  } catch {
  }
  try {
    await sql.run("ALTER TABLE talks ADD COLUMN parent text");
  } catch {
  }
  await sql.run("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS requested_by text");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS agent text");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS handled_by text");
  await sql.run("ALTER TABLE tasks ADD COLUMN IF NOT EXISTS consulta_id text");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS task_id text");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS quote text");
  await sql.run("ALTER TABLE bots ADD COLUMN IF NOT EXISTS about text");
  await sql.run("ALTER TABLE bots ADD COLUMN IF NOT EXISTS routines text");
  await sql.run("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS picks text not null default '[]'");
  await sql.run("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS models text not null default '{}'");
  await sql.run("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS files text not null default '[]'");
  await sql.run("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS rounds text not null default '[]'");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS meeting_id text");
  await sql.run("ALTER TABLE wakes ADD COLUMN IF NOT EXISTS place text");
  await sql.run("ALTER TABLE biz_partners ADD COLUMN IF NOT EXISTS known text");
  await sql.run("ALTER TABLE meetings ADD COLUMN IF NOT EXISTS plans text not null default '[]'");
  await sql.run("ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS choices text");
}
async function openPostgres(connectionString) {
  const { Pool, neonConfig } = await import("@neondatabase/serverless");
  const ws = await import("ws");
  neonConfig.webSocketConstructor = ws.default;
  const pool = new Pool({ connectionString });
  const sql = postgresSql(pool);
  await migratePostgres(sql);
  return sql;
}
export {
  migratePostgres,
  openDatabase,
  openPostgres
};
