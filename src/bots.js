import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { perfil } from "./perfil.js";
const KIT_PLATFORMS = ["claude", "chatgpt", "grok", "gemini"];
const ABOUT_MAX = 2e3;
const ROUTINES_MAX = 20;
function cleanAbout(value) {
  const text = typeof value === "string" ? value.replace(/\r\n?/gu, "\n").trim() : "";
  return text.length > ABOUT_MAX ? `${text.slice(0, ABOUT_MAX - 1)}\u2026` : text;
}
function cleanRoutines(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value.slice(0, ROUTINES_MAX)) {
    if (!item || typeof item !== "object") continue;
    const row = item;
    const name = String(row.name ?? row.title ?? "").trim().slice(0, 120);
    if (!name) continue;
    const when = String(row.when ?? row.schedule ?? row.cron ?? "").trim().slice(0, 120);
    const flag = row.on ?? row.enabled ?? row.active;
    const on = typeof flag === "boolean" ? flag : !/^(paused|pausada|off|false)$/iu.test(String(row.status ?? flag ?? ""));
    out.push({ name, when, on });
  }
  return out;
}
const SHAPES = /* @__PURE__ */ new Set([
  "blob",
  "pebble",
  "bean",
  "egg",
  "squircle",
  "tablet",
  "capsule",
  "cylinder",
  "hex",
  "gem",
  "crystal",
  "wedge",
  "shield",
  "dome",
  "arch",
  "cloud",
  "teardrop",
  "leaf",
  "square",
  "sparkle",
  "clover",
  "flower",
  "heart",
  "house",
  "star",
  "pumpkin",
  "turkey"
]);
const COLORS = /* @__PURE__ */ new Set([
  "black",
  "brown",
  "red",
  "orange",
  "yellow",
  "lemon",
  "green",
  "cyan",
  "blue",
  "violet",
  "magenta",
  "gray"
]);
const FALLBACK_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "bots.json");
let cache = null;
function normalizeBotName(value) {
  return value.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase().trim();
}
function isProtectedBot(name) {
  const key = normalizeBotName(name);
  return perfil().handsOff.some((word) => key.includes(normalizeBotName(word)));
}
function decorateBot(input) {
  const name = input.name?.trim();
  if (!name) return null;
  const shape = (input.shape ?? "").trim().toLowerCase();
  const color = (input.color ?? "").trim().toLowerCase();
  const about = cleanAbout(input.about);
  const routines = cleanRoutines(input.routines);
  return {
    name,
    shape: SHAPES.has(shape) ? shape : "blob",
    color: COLORS.has(color) ? color : "gray",
    do_not_touch: isProtectedBot(name),
    ...about ? { about } : {},
    ...routines.length ? { routines } : {}
  };
}
function matchBot(bots, label) {
  const key = normalizeBotName(label);
  return bots.find((bot) => normalizeBotName(bot.name) === key);
}
async function replaceBots(sql, inputs) {
  const bots = inputs.map(decorateBot).filter((bot) => bot !== null);
  const at = (/* @__PURE__ */ new Date()).toISOString();
  await sql.transaction(async (tx) => {
    await tx.run("DELETE FROM bots");
    for (const bot of bots) {
      await tx.run(
        `INSERT INTO bots (name, shape, color, updated_at, about, routines) VALUES (@name, @shape, @color, @at, @about, @routines)`,
        { name: bot.name, shape: bot.shape, color: bot.color, at, about: bot.about ?? null, routines: bot.routines ? JSON.stringify(bot.routines) : null }
      );
    }
  });
  cache = null;
  return bots;
}
async function listStoredBots(sql) {
  const rows = await sql.all(
    "SELECT name, shape, color, about, routines FROM bots ORDER BY name"
  );
  return rows.map((row) => {
    let routines = [];
    try {
      routines = row.routines ? JSON.parse(row.routines) : [];
    } catch {
      routines = [];
    }
    return decorateBot({ name: row.name, shape: row.shape, color: row.color, about: row.about ?? "", routines });
  }).filter((bot) => bot !== null);
}
async function botsSyncedAt(sql) {
  const row = await sql.one("SELECT MAX(updated_at) AS at FROM bots");
  return row?.at ?? null;
}
function fallbackBots() {
  if (!perfil().owner) return [];
  const raw = JSON.parse(readFileSync(FALLBACK_FILE, "utf8"));
  return raw.map(decorateBot).filter((bot) => bot !== null);
}
async function botsFromDirectory(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  const bots = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const text = await readFile(join(dir, entry.name, "profile.json"), "utf8");
      const parsed = JSON.parse(text);
      const bot = decorateBot({
        name: parsed.name ?? "",
        shape: parsed.avatarShape ?? parsed.shape,
        color: parsed.avatarColor ?? parsed.color,
        about: parsed.about ?? parsed.description ?? parsed.bio,
        routines: parsed.routines ?? parsed.schedules
      });
      if (bot) bots.push(bot);
    } catch {
    }
  }
  return bots.length > 0 ? bots : null;
}
async function listHermesAgents(sql) {
  return sql.all("SELECT name, program, about, model, workdir, created_at FROM hermes_agents ORDER BY created_at, name");
}
function hermesProfile(agent) {
  return {
    name: agent.name,
    shape: agent.program,
    color: agent.program === "claude" ? "orange" : "blue",
    do_not_touch: false,
    kind: agent.program,
    ...agent.about ? { about: agent.about } : {}
  };
}
async function listKitAgents(sql) {
  const rows = await sql.all(
    "SELECT name, platform, main, about, shape, color, picture_at, routines FROM kit_agents ORDER BY main DESC, created_at, name"
  );
  return rows.map((row) => {
    let routines = [];
    try {
      routines = row.routines ? JSON.parse(row.routines) : [];
    } catch {
      routines = [];
    }
    return { ...row, main: Number(row.main) === 1, routines: cleanRoutines(routines) };
  });
}
function kitPicture(agent) {
  return agent.picture_at ? `/api/kit/foto?agente=${encodeURIComponent(agent.name)}&v=${Date.parse(agent.picture_at)}` : null;
}
function kitProfile(agent) {
  const picture = kitPicture(agent);
  return {
    name: agent.name,
    shape: agent.shape ?? "blob",
    color: agent.color ?? (agent.platform === "grok" ? "black" : "gray"),
    do_not_touch: isProtectedBot(agent.name),
    kit: agent.platform,
    ...agent.platform === "grok" ? {} : { kind: agent.platform },
    ...picture ? { picture } : {},
    ...agent.about ? { about: agent.about } : {},
    ...agent.routines.length ? { routines: agent.routines } : {}
  };
}
async function currentBots(sql, dir = process.env.BRIDGE_BOTS_DIR || "/home/box/agent-data/agents") {
  const now = Date.now();
  let grok = cache && now - cache.at < 6e4 ? cache.bots : null;
  if (!grok) {
    const fromDir = await botsFromDirectory(dir);
    const bots = fromDir ?? await listStoredBots(sql);
    grok = bots.length > 0 ? bots : fallbackBots();
    cache = { at: now, bots: grok };
  }
  const own = [...(await listHermesAgents(sql)).map(hermesProfile), ...(await listKitAgents(sql)).map(kitProfile)];
  if (own.length === 0) return grok;
  const taken = new Set(own.map((bot) => normalizeBotName(bot.name)));
  return [...grok.filter((bot) => !taken.has(normalizeBotName(bot.name))), ...own];
}
function clearBotCache() {
  cache = null;
}
export {
  KIT_PLATFORMS,
  botsFromDirectory,
  botsSyncedAt,
  cleanRoutines,
  clearBotCache,
  currentBots,
  decorateBot,
  fallbackBots,
  hermesProfile,
  isProtectedBot,
  kitPicture,
  kitProfile,
  listHermesAgents,
  listKitAgents,
  listStoredBots,
  matchBot,
  normalizeBotName,
  replaceBots
};
