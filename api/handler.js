import { answerNotReady, databaseUrl, missing } from "../src/arranque.js";
import { createWebhookDeliver } from "../src/webhook.js";
import { loadConfig } from "../src/config.js";
import { openDatabase, openPostgres } from "../src/db.js";
import { handleRequest } from "../src/http.js";
import { sqliteSql } from "../src/sql.js";
import { TaskStore } from "../src/store.js";
const globalStore = globalThis;
function boot() {
  if (!globalStore.talkAi) {
    globalStore.talkAi = (async () => {
      const config = loadConfig();
      if (!config.httpToken) throw new Error("BRIDGE_HTTP_TOKEN is required");
      const url = databaseUrl();
      const sql = url ? await openPostgres(url) : sqliteSql(openDatabase(config.dbPath));
      const store = new TaskStore(sql, {
        staleMinutes: config.staleMinutes,
        sleepMinutes: config.sleepMinutes,
        defaultDoNotTouch: config.defaultDoNotTouch,
        deliver: createWebhookDeliver(config.webhook)
      });
      return { store, token: config.httpToken };
    })();
    globalStore.talkAi.catch(() => {
      globalStore.talkAi = void 0;
    });
  }
  return globalStore.talkAi;
}
function originalUrl(req) {
  const header = req.headers["x-forwarded-uri"] ?? req.headers["x-vercel-original-url"] ?? req.headers["x-invoke-path"];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value === "string" && value.startsWith("/")) return value;
  return req.url ?? "/";
}
async function handler(req, res) {
  const lacks = missing();
  if (lacks.length > 0) {
    answerNotReady(req, res, lacks);
    return;
  }
  let ready;
  try {
    ready = await boot();
  } catch (error) {
    console.error("[talk-ai] could not start", error);
    answerNotReady(req, res, []);
    return;
  }
  req.url = originalUrl(req);
  await handleRequest(req, res, ready.store, ready.token, clients);
}
const clients = /* @__PURE__ */ new Set();
export {
  handler as default
};
