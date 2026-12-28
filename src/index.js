#!/usr/bin/env node
import { databaseUrl as findDatabase } from "./arranque.js";
import { writeFileSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { openDatabase, openPostgres } from "./db.js";
import { sqliteSql } from "./sql.js";
import { startHttpServer } from "./http.js";
import { renderBoard } from "./markdown.js";
import { createMcpServer } from "./server.js";
import { TaskStore } from "./store.js";
import { createWebhookDeliver } from "./webhook.js";
const HELP = `Hermes (bridge-mcp) \u2014 shared task board for a manager agent and an executor agent

Usage:
  bridge-mcp stdio
  bridge-mcp http
  bridge-mcp render-markdown [--out TABLERO.md]

stdio speaks MCP on stdin/stdout (Claude Code, Claude Desktop).
http serves Streamable HTTP on /mcp and the panel on /dashboard.
Both commands use the same SQLite file.

render-markdown writes one section per status. Use --out - for stdout.
`;
async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(HELP);
    process.exit(command ? 0 : 1);
  }
  const config = loadConfig();
  const databaseUrl = findDatabase();
  const sql = databaseUrl ? await openPostgres(databaseUrl) : sqliteSql(openDatabase(config.dbPath));
  const store = new TaskStore(sql, {
    staleMinutes: config.staleMinutes,
    sleepMinutes: config.sleepMinutes,
    defaultDoNotTouch: config.defaultDoNotTouch,
    deliver: createWebhookDeliver(config.webhook)
  });
  if (command === "stdio") {
    const server = createMcpServer(store);
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error(`[bridge-mcp] stdio ready db=${config.dbPath}`);
    return;
  }
  if (command === "http") {
    if (!config.httpToken) {
      console.error("BRIDGE_HTTP_TOKEN is required to start the HTTP server.");
      process.exit(1);
    }
    const running = await startHttpServer({
      store,
      token: config.httpToken,
      host: config.httpHost,
      port: config.httpPort
    });
    console.error(
      `[talk-ai] http listening on ${running.url} (mcp ${running.url}/mcp, panel ${running.url}/dashboard, health ${running.url}/health)`
    );
    let closing = false;
    const shutdown = async () => {
      if (closing) return;
      closing = true;
      try {
        await running.close();
        await sql.close();
      } finally {
        process.exit(0);
      }
    };
    process.on("SIGINT", () => {
      void shutdown();
    });
    process.on("SIGTERM", () => {
      void shutdown();
    });
    return;
  }
  if (command === "render-markdown") {
    const out = parseOut(args);
    const markdown = renderBoard(await store.listAll(), {
      generatedAt: /* @__PURE__ */ new Date(),
      staleMinutes: config.staleMinutes
    });
    if (out === "-") process.stdout.write(markdown);
    else {
      writeFileSync(out, markdown);
      console.error(`[bridge-mcp] wrote ${out}`);
    }
    await sql.close();
    return;
  }
  console.error(`Unknown command: ${command}

${HELP}`);
  process.exit(1);
}
function parseOut(args) {
  if (args.length === 0) return "TABLERO.md";
  if (args[0] === "--out" && args[1] && args.length === 2) return args[1];
  throw new Error("Usage: bridge-mcp render-markdown [--out TABLERO.md]");
}
main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[bridge-mcp] ${message}`);
  process.exit(1);
});
