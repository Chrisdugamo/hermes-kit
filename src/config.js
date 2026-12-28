import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { SLEEP_MINUTES_DEFAULT, STALE_MINUTES_DEFAULT } from "./types.js";
function loadConfig(env = process.env) {
  return {
    dbPath: resolveDbPath(env.BRIDGE_DB_PATH),
    defaultDoNotTouch: parseList(env.BRIDGE_DEFAULT_DO_NOT_TOUCH),
    staleMinutes: parsePositiveInt(env.BRIDGE_STALE_MINUTES, STALE_MINUTES_DEFAULT, "BRIDGE_STALE_MINUTES"),
    sleepMinutes: parsePositiveInt(env.BRIDGE_SLEEP_MINUTES, SLEEP_MINUTES_DEFAULT, "BRIDGE_SLEEP_MINUTES"),
    httpToken: parseToken(env.BRIDGE_HTTP_TOKEN),
    httpHost: env.BRIDGE_HTTP_HOST?.trim() || "127.0.0.1",
    httpPort: parsePort(env.BRIDGE_HTTP_PORT),
    webhook: parseWebhook(env)
  };
}
function resolveDbPath(raw) {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return join(homedir(), ".bridge-mcp", "bridge.sqlite");
  if (trimmed.startsWith("~/")) return join(homedir(), trimmed.slice(2));
  return isAbsolute(trimmed) ? trimmed : resolve(trimmed);
}
function parseList(raw) {
  if (!raw) return [];
  const seen = /* @__PURE__ */ new Set();
  const items = [];
  for (const part of raw.split(",")) {
    const item = part.trim();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    items.push(item);
  }
  return items;
}
function parsePositiveInt(raw, fallback, name) {
  if (raw === void 0 || raw.trim() === "") return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`${name} must be a positive integer`);
  }
  const value = Number(raw.trim());
  if (!Number.isSafeInteger(value) || value < 1 || value > 1e5) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}
function parsePort(raw) {
  const port = parsePositiveInt(raw, 8787, "BRIDGE_HTTP_PORT");
  if (port > 65535) throw new Error("BRIDGE_HTTP_PORT must be between 1 and 65535");
  return port;
}
const KEY_MIN = 16;
function cleanKey(raw) {
  return raw.trim().replace(/\s+/gu, "-");
}
function parseToken(raw) {
  if (raw === void 0 || raw.trim() === "") return null;
  const token = cleanKey(raw);
  if (token.length < KEY_MIN) throw new Error(`BRIDGE_HTTP_TOKEN must be at least ${KEY_MIN} characters`);
  return token;
}
function parseWebhook(env) {
  const url = env.BRIDGE_WEBHOOK_URL?.trim() ?? "";
  const secret = env.BRIDGE_WEBHOOK_SECRET?.trim() ?? "";
  if (!url && !secret) return null;
  if (!url || !secret) {
    throw new Error("BRIDGE_WEBHOOK_URL and BRIDGE_WEBHOOK_SECRET must be set together");
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("BRIDGE_WEBHOOK_URL is not a URL");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("BRIDGE_WEBHOOK_URL must be http or https");
  }
  if (secret.length < 16) throw new Error("BRIDGE_WEBHOOK_SECRET must be at least 16 characters");
  return { url, secret };
}
export {
  KEY_MIN,
  cleanKey,
  loadConfig,
  parseList,
  resolveDbPath
};
