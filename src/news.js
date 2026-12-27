import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { perfil, saveSetting } from "./perfil.js";
const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "version.json");
const EVERY_MS = 6 * 60 * 6e4;
function clean(value) {
  const row = value;
  if (!row || typeof row.version !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/u.test(row.version)) return null;
  const changes = Array.isArray(row.changes) ? row.changes.filter((line) => typeof line === "string").map((line) => line.slice(0, 200)).slice(0, 8) : [];
  return { version: row.version, ...typeof row.date === "string" ? { date: row.date.slice(0, 10) } : {}, changes };
}
function currentVersion() {
  try {
    return clean(JSON.parse(readFileSync(FILE, "utf8"))) ?? { version: "0.0.0", changes: [] };
  } catch {
    return { version: "0.0.0", changes: [] };
  }
}
function isNewer(a, b) {
  const [x, y] = [a, b].map((value) => value.split(".").map(Number));
  for (let i = 0; i < 3; i += 1) if ((x?.[i] ?? 0) !== (y?.[i] ?? 0)) return (x?.[i] ?? 0) > (y?.[i] ?? 0);
  return false;
}
async function newsFor(sql, env = process.env, now = Date.now(), get = fetch) {
  const mine = currentVersion();
  const url = env.HERMES_NEWS_URL?.trim() || perfil().news;
  const [who, repo] = [env.VERCEL_GIT_REPO_OWNER, env.VERCEL_GIT_REPO_SLUG].map((value) => /^[\w.-]+$/u.test(value ?? "") ? value : "");
  const update = env.HERMES_UPDATE_URL?.trim() || (who && repo ? `https://github.com/${who}/${repo}/actions/workflows/actualizar.yml` : "");
  const news = { version: mine.version, latest: null, update_url: update.startsWith("https://") ? update : null };
  if (!url.startsWith("https://")) return news;
  const kept = await sql.one("SELECT value, updated_at FROM kit_settings WHERE name = 'news'", []);
  let latest = null;
  if (kept && now - Date.parse(kept.updated_at) < EVERY_MS) {
    latest = clean(JSON.parse(kept.value));
  } else {
    try {
      const answer = await get(url, { signal: AbortSignal.timeout(4e3), redirect: "error" });
      latest = answer.ok ? clean(await answer.json()) : null;
    } catch {
    }
    if (latest) await saveSetting(sql, "news", JSON.stringify(latest), new Date(now));
    else if (kept) latest = clean(JSON.parse(kept.value));
  }
  if (latest && isNewer(latest.version, mine.version)) news.latest = latest;
  return news;
}
export {
  currentVersion,
  isNewer,
  newsFor
};
