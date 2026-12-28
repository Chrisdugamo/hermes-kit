import { nudge, openThings } from "./nudge.js";
import { shelve } from "./shelf.js";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { clearBotCache, currentBots, normalizeBotName, replaceBots } from "./bots.js";
import { chatFromOwner } from "./chat-route.js";
import { createDotServer, dotRoute, loadDot, uploadKey, uploadRoute, withDot } from "./dot.js";
import { CLAUDE_DOOR, claudeRoute, createDuetServer, DUET_DOOR, duetRoute, loadClaudeDoor, loadDuet } from "./duet.js";
import { cameIn, forgetWaker, loadWaker, registerWakeFailed, saveWaker, tryWake } from "./despertar.js";
import { attachmentHeaders, firstFormFile, mustBeKnownFile, tidyFileName, UPLOAD_MAX_BYTES } from "./files.js";
import { BoardError } from "./errors.js";
import { agentCard, setArquetipo } from "./ficha.js";
import { createFolder, deleteFolder, listFolders, placeTask, renameFolder } from "./folders.js";
import { approveMeetingPlan, askInMeeting, joinMeeting, callMeeting, chooseMeetingOption, closeMeeting, meetingDetail, meetingSeats, reopenMeeting, saveMeetingPlan } from "./meetings.js";
import { addWorkdir, createSession, finishSession, quoteFrom, sessionDetail, sessionMessage, workdirOptions } from "./sessions.js";
import {
  addOptions,
  addVerify,
  CHALLENGE_COOKIE,
  enterOptions,
  enterVerify,
  faceIdOn,
  faceIdSite,
  faceIdStatus,
  dropPass,
  hasPass,
  keepPass,
  SESSION_COOKIE
} from "./faceid.js";
import { MANAGER_LABEL } from "./manager.js";
import { notifyAll, rememberHome, vapidKeys } from "./push.js";
import { createMcpServer } from "./server.js";
import { cleanKey } from "./config.js";
import { agentOptions, createAgent, removeAgent } from "./agents.js";
import { askLists, receiveList, registerFoundAgents } from "./team-sync.js";
import { requestRoutineChange } from "./routines.js";
import { askPage, backPage, invitePage, PAGE_HEADERS, stopPage } from "./permiso-pagina.js";
import { challenge, decide, DOOR, keyOpens, metadata, readAsk, register, RESOURCE, ticket, ticketFits, trade } from "./permiso.js";
import { kitConnection, kitDoor, kitDoorOpens, kitIdentity, kitRoute, kitSeen, kitUploads, kitView, nameOwner, openConnection, pasteTeam, platformLabel, readPicture, registerIntroduce, setPicture } from "./kit.js";
import { newsFor } from "./news.js";
import { acceptInvite, approve, businessChat, businessView, cancelInvite, decline, disconnect, forget, invite, inviteWorks, markSeen, pause, receive, retryMessage, sendMessage, share, shareAlso, shareNew, welcome } from "./business.js";
import { PARTNER_FILE_MAX, receiveFile } from "./business-files.js";
import { addToGroup, approveInGroup, createGroup, declineInGroup, forgetGroup, groupChat, joinGroup, leaveGroup, removeFromGroup, retryInGroup, sayInGroup, syncGroup } from "./business-groups.js";
import { ACCEPT, DELIVERY, FILE_DELIVERY } from "./business-link.js";
import { addLine, answerHead, askReview, editLine, isHead, ownerDocument, removeLine } from "./retrato.js";
import { loadOwner, ownerName, ownerSet, perfil, personalize } from "./perfil.js";
import { jobChat, teamWords } from "./puestos.js";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC_DIR = join(ROOT, "public");
const AVATAR_DIR = join(ROOT, "src", "dashboard");
function panelVersion() {
  try {
    const html = readFileSync(join(PUBLIC_DIR, "dashboard.html"), "utf8");
    return /dashboard\.js\?v=([0-9a-z]+)/i.exec(html)?.[1] ?? "";
  } catch {
    return "";
  }
}
const PANEL_VERSION = panelVersion();
const TOKEN_COOKIE = "talk_ai_token";
function startHttpServer(options) {
  if (options.token.length < 16) {
    return Promise.reject(new Error("BRIDGE_HTTP_TOKEN must be at least 16 characters"));
  }
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 8787;
  const clients = /* @__PURE__ */ new Set();
  let revision = "";
  const poll = setInterval(() => {
    void options.store.boardRevision().then((next) => {
      if (next === revision || clients.size === 0) {
        revision = next;
        return;
      }
      revision = next;
      writeSse(clients, options.store);
    });
  }, 400);
  poll.unref?.();
  const server = createServer((req, res) => {
    void handleRequest(req, res, options.store, options.token, clients).catch((error) => {
      console.error("[bridge-mcp] http request failed", error);
      if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
    });
  });
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.on("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("HTTP server did not bind a TCP port"));
        return;
      }
      const advertisedHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
      resolve({
        url: `http://${advertisedHost}:${address.port}`,
        port: address.port,
        close: () => new Promise((closeResolve, closeReject) => {
          clearInterval(poll);
          for (const client of clients) client.end();
          clients.clear();
          server.close((error) => error ? closeReject(error) : closeResolve());
        })
      });
    });
  });
}
async function handleRequest(req, res, store, token, clients) {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (req.method === "GET" && url.pathname === "/health") {
    sendJson(res, 200, { ok: true, service: "talk-ai" });
    return;
  }
  if (req.method === "GET" && url.pathname === "/dashboard.css") {
    sendFile(res, "dashboard.css", "text/css; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/dashboard.js") {
    sendFile(res, "dashboard.js", "text/javascript; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/hermes.js") {
    sendFile(res, "hermes.js", "text/javascript; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/hermes.css") {
    sendFile(res, "hermes.css", "text/css; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/avatars.js") {
    sendAbs(res, join(AVATAR_DIR, "avatars.js"), "text/javascript; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/avatars.css") {
    sendAbs(res, join(AVATAR_DIR, "avatars.css"), "text/css; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/faceid.js") {
    sendFile(res, "faceid.js", "text/javascript; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/sw.js") {
    sendFile(res, "sw.js", "text/javascript; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname === "/manifest.webmanifest") {
    sendFile(res, "manifest.webmanifest", "application/manifest+json; charset=utf-8");
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/fonts/")) {
    const name = url.pathname.slice("/fonts/".length);
    if (!/^[\w.-]+$/.test(name)) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    try {
      sendFile(res, join("fonts", name), name.endsWith(".txt") ? "text/plain; charset=utf-8" : "font/woff2");
    } catch {
      sendJson(res, 404, { error: "not_found" });
    }
    return;
  }
  const vendor = /^\/vendor\/([\w-]+(?:\.[\w-]+)*\.mjs)$/u.exec(url.pathname);
  if (req.method === "GET" && vendor?.[1]) {
    try {
      sendFile(res, join("vendor", vendor[1]), "text/javascript; charset=utf-8");
    } catch {
      sendJson(res, 404, { error: "not_found" });
    }
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/icons/")) {
    const name = url.pathname.slice("/icons/".length);
    if (!/^[\w.-]+$/.test(name)) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    try {
      sendFile(res, join("icons", name), "image/png");
    } catch {
      sendJson(res, 404, { error: "not_found" });
    }
    return;
  }
  if (req.method === "GET" && (url.pathname === "/apple-touch-icon.png" || url.pathname === "/apple-touch-icon-precomposed.png")) {
    sendFile(res, join("icons", "hermes-180.png"), "image/png");
    return;
  }
  await loadOwner(store.sql);
  if (url.pathname.startsWith("/socio/")) {
    await servePartner(req, res, url, store);
    return;
  }
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(302, { location: "/dashboard", "cache-control": "no-store" });
    res.end();
    return;
  }
  if (req.method === "GET" && url.pathname === "/dashboard") {
    await serveDashboard(req, res, url, store, token);
    return;
  }
  if (url.pathname === "/api/board" || url.pathname === "/events" || url.pathname === "/api/bots" || url.pathname === "/api/bots/sync" || url.pathname === "/api/chat" || url.pathname === "/api/chat/upload" || url.pathname.startsWith("/api/chat/files/") || url.pathname === "/api/push/vapid" || url.pathname === "/api/push/subscribe" || url.pathname === "/api/push/status" || url.pathname === "/api/push/test" || url.pathname.startsWith("/api/faceid/") || url.pathname === "/api/folders" || url.pathname.startsWith("/api/folders/") || url.pathname === "/api/shelf" || url.pathname === "/api/nudge" || url.pathname.startsWith("/api/tasks/") || url.pathname === "/api/agents" || url.pathname === "/api/agents/options" || url.pathname === "/api/agents/remove" || url.pathname === "/api/agents/routine" || url.pathname === "/api/agents/card" || url.pathname === "/api/agents/arquetipo" || url.pathname === "/api/kit" || url.pathname.startsWith("/api/kit/") || url.pathname === "/api/business" || url.pathname.startsWith("/api/business/") || url.pathname === "/api/retrato" || url.pathname.startsWith("/api/retrato/") || url.pathname === "/api/meetings" || url.pathname.startsWith("/api/meetings/") || url.pathname === "/api/sessions" || url.pathname.startsWith("/api/sessions/")) {
    if (!requestAuthorized(req, url, token)) {
      unauthorized(res);
      return;
    }
    if (url.pathname.startsWith("/api/faceid/")) {
      await serveFaceId(req, res, url, store);
      return;
    }
    if (!await panelOpen(req, store, token)) {
      sendJson(res, 401, { error: "faceid_required", message: "Entr\xE1 con Face ID." });
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/board") {
      await store.closeDelivered();
      const rev = await store.boardRevision();
      if (url.searchParams.get("rev") === rev) {
        sendJson(res, 200, { unchanged: true, rev, panel: PANEL_VERSION, now: (/* @__PURE__ */ new Date()).toISOString() });
        return;
      }
      sendJson(res, 200, { ...await store.boardSnapshot(), rev, panel: PANEL_VERSION });
      return;
    }
    if (url.pathname === "/api/retrato" || url.pathname.startsWith("/api/retrato/")) {
      await serveRetrato(req, res, url, store, token);
      return;
    }
    if (url.pathname === "/api/business" || url.pathname.startsWith("/api/business/")) {
      await serveBusiness(req, res, url, store, token);
      return;
    }
    if (url.pathname === "/api/kit" || url.pathname.startsWith("/api/kit/")) {
      await serveKit(req, res, url, store, token);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/bots") {
      sendJson(res, 200, { bots: withDot(await currentBots(storeSql(store))), owner: ownerSet(), chat: await chatOrder(store.sql), waker: (await loadWaker(store.sql))?.name ?? null });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/bots/sync") {
      const body = await readBody(req);
      const bots = parseBotSync(body);
      if (!bots.some((bot) => bot.name.trim())) {
        sendJson(res, 400, { error: "invalid_input", message: "La lista lleg\xF3 vac\xEDa: no cambi\xE9 nada." });
        return;
      }
      clearBotCache();
      const saved = await replaceBots(storeSql(store), bots);
      await shareNew(store);
      sendJson(res, 200, { bots: saved });
      return;
    }
    if (req.method === "GET" && url.pathname === "/events") {
      await serveEvents(req, res, store, clients);
      return;
    }
    if (url.pathname === "/api/chat") {
      await serveChat(req, res, store);
      return;
    }
    if (url.pathname === "/api/chat/upload") {
      await serveChatUpload(req, res, url, store);
      return;
    }
    if (url.pathname.startsWith("/api/chat/files/")) {
      if (req.method !== "GET") {
        sendJson(res, 405, { error: "method_not_allowed" });
        return;
      }
      await serveAttachment(req, res, store, decodeURIComponent(url.pathname.slice("/api/chat/files/".length)));
      return;
    }
    if (url.pathname === "/api/push/vapid" && req.method === "GET") {
      sendJson(res, 200, { publicKey: (await vapidKeys(store.sql)).publicKey });
      return;
    }
    if (url.pathname === "/api/push/status" && req.method === "GET") {
      sendJson(res, 200, { configured: true, devices: (await store.listPush()).length });
      return;
    }
    if (url.pathname === "/api/push/test" && req.method === "POST") {
      sendJson(res, 200, await notifyAll(store, "Aviso de prueba: los avisos de Hermes ya llegan a este dispositivo."));
      return;
    }
    if (url.pathname === "/api/push/subscribe" && req.method === "POST") {
      await rememberHome(store.sql, publicOrigin(req));
      await servePushSubscribe(req, res, store);
      return;
    }
    if (url.pathname === "/api/folders" || url.pathname.startsWith("/api/folders/")) {
      await serveFolders(req, res, url, store);
      return;
    }
    if (url.pathname === "/api/shelf" && req.method === "POST") {
      if (!ownerBrowser(req, token)) {
        sendJson(res, 403, { error: "owner_only", message: "Esto lo cambia solo el due\xF1o, desde su navegador." });
        return;
      }
      const body = await readBody(req, 4e3) ?? {};
      await servePanelRead(res, () => shelve(store.sql, body.id, body.action));
      return;
    }
    if (url.pathname === "/api/nudge" && req.method === "GET") {
      await servePanelRead(res, () => openThings(store));
      return;
    }
    if (url.pathname === "/api/nudge" && req.method === "POST") {
      if (!ownerBrowser(req, token)) {
        sendJson(res, 403, { error: "owner_only", message: "Esto lo pide solo el due\xF1o, desde su navegador." });
        return;
      }
      const body = await readBody(req, 4e3) ?? {};
      await servePanelRead(res, () => nudge(store, body.id));
      return;
    }
    if (url.pathname.startsWith("/api/tasks/") && req.method === "GET") {
      await servePanelRead(res, () => store.getTask(decodeURIComponent(url.pathname.slice("/api/tasks/".length))));
      return;
    }
    if (url.pathname === "/api/agents/options" && req.method === "GET") {
      sendJson(res, 200, await agentOptions(store));
      return;
    }
    if (url.pathname === "/api/agents" && req.method === "POST") {
      const body = await readBody(req, 2e4);
      await servePanelRead(res, () => createAgent(store, body ?? {}));
      return;
    }
    if (url.pathname === "/api/agents/remove" && req.method === "POST") {
      const body = await readBody(req, 4e3);
      await servePanelRead(res, () => removeAgent(store, body?.name));
      return;
    }
    if (url.pathname === "/api/agents/routine" && req.method === "POST") {
      const body = await readBody(req, 4e3);
      await servePanelRead(res, async () => {
        const asked = await requestRoutineChange(store, body ?? {});
        return { ...asked, card: await agentCard(store, String(body?.name ?? "")) };
      });
      return;
    }
    if (url.pathname === "/api/agents/card" && req.method === "GET") {
      await servePanelRead(res, () => agentCard(store, url.searchParams.get("name") ?? ""));
      return;
    }
    if (url.pathname === "/api/meetings" || url.pathname.startsWith("/api/meetings/")) {
      await serveMeetings(req, res, url, store);
      return;
    }
    if (url.pathname === "/api/sessions" || url.pathname.startsWith("/api/sessions/")) {
      await serveSessions(req, res, url, store);
      return;
    }
    if (url.pathname === "/api/agents/arquetipo" && req.method === "PUT") {
      const body = await readBody(req, 2e4);
      await servePanelRead(res, () => setArquetipo(store, String(body?.name ?? ""), body?.text));
      return;
    }
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  if (url.pathname.startsWith(`${DOOR}/`) || url.pathname.startsWith("/.well-known/oauth-")) {
    await serveSignInDoor(req, res, url, store, token);
    return;
  }
  const dotHit = dotRoute(url.pathname);
  if (dotHit) {
    const dot = loadDot();
    if (!dot || !safeEqual(dotHit.secret, dot.secret)) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    await serveSharedDoor(req, res, store, {
      platform: "chatgpt",
      main: dot.name,
      // One he created in Hermes comes in through the same connector: with its own name, and without the Dot's own rules.
      server: (name) => createDotServer(store, name === dot.name ? dot : { ...dot, name, path: `/dot/${dot.secret}`, platform: "ChatGPT" }, publicOrigin(req))
    });
    return;
  }
  const fileHit = /^\/(dot|duet|claude)\/([A-Za-z0-9_-]{16,200})\/files\/([a-f0-9]{24})$/u.exec(url.pathname);
  if (fileHit) {
    const secret = fileHit[1] === "dot" ? loadDot()?.secret : fileHit[1] === "claude" ? loadClaudeDoor()?.secret : loadDuet()?.secret;
    if (!secret || !safeEqual(fileHit[2] ?? "", secret) || req.method !== "GET") {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    await serveAttachment(req, res, store, fileHit[3] ?? "");
    return;
  }
  const duetHit = duetRoute(url.pathname);
  if (duetHit) {
    const duet = loadDuet();
    if (!duet || !safeEqual(duetHit.secret, duet.secret)) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    await serveMcp(req, res, createDuetServer(store, `${publicOrigin(req)}/duet/${duet.secret}/files/`, DUET_DOOR));
    return;
  }
  const claudeHit = claudeRoute(url.pathname);
  if (claudeHit) {
    const door = loadClaudeDoor();
    if (!door || !safeEqual(claudeHit.secret, door.secret)) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    const base = `${publicOrigin(req)}/claude/${door.secret}`;
    await serveSharedDoor(req, res, store, {
      platform: "claude",
      main: MANAGER_LABEL,
      server: (name) => name === MANAGER_LABEL ? createDuetServer(store, `${base}/files/`, CLAUDE_DOOR) : createDotServer(store, { name, secret: door.secret, path: `/claude/${door.secret}`, platform: "Claude" }, publicOrigin(req))
    });
    return;
  }
  const kitHit = kitRoute(url.pathname);
  if (kitHit) {
    await serveKitDoor(req, res, store, token, kitHit);
    return;
  }
  const uploadHit = uploadRoute(url.pathname);
  if (uploadHit) {
    const own = loadDot();
    const doors = [...own ? [own] : [], ...await kitUploads(store, token)];
    if (!doors.some((dot) => safeEqual(uploadHit.key, uploadKey(dot)))) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    await serveDotUpload(req, res, url, store, publicOrigin(req));
    return;
  }
  if (url.pathname !== "/mcp") {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  if (!bearerMatches(req.headers.authorization, token)) {
    sendJson(res, 401, { error: "unauthorized" }, { "www-authenticate": 'Bearer realm="bridge-mcp"' });
    return;
  }
  await serveMcp(req, res, createMcpServer(store, { head: await isHead(store, req.headers["x-hermes-cabeza"]) }));
}
async function servePartner(req, res, url, store) {
  if (req.method === "POST" && (url.pathname === ACCEPT || url.pathname === DELIVERY)) {
    let text;
    try {
      text = (await readRaw(req, 32e3)).toString("utf8");
    } catch {
      sendJson(res, 413, { ok: false, error: "body" });
      return;
    }
    if (url.pathname === DELIVERY) {
      const found2 = await receive(store, { link: req.headers["x-hermes-enlace"], stamp: req.headers["x-hermes-hora"], signature: req.headers["x-hermes-firma"] }, text);
      sendJson(res, found2.status, found2.body);
      return;
    }
    let said = null;
    try {
      said = JSON.parse(text);
    } catch {
      said = null;
    }
    const found = await welcome(store, said);
    sendJson(res, found.status, found.body);
    return;
  }
  if (req.method === "POST" && url.pathname === FILE_DELIVERY) {
    const found = await receiveFile(store, { link: req.headers["x-hermes-enlace"], stamp: req.headers["x-hermes-hora"], signature: req.headers["x-hermes-firma"], about: req.headers["x-hermes-archivo"] }, () => readRaw(req, PARTNER_FILE_MAX));
    req.resume();
    sendJson(res, found.status, found.body);
    return;
  }
  const code = /^\/socio\/([A-Za-z0-9_-]{32})\/?$/u.exec(url.pathname)?.[1];
  if (req.method !== "GET" || !code) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  const works = await inviteWorks(store.sql, code);
  res.writeHead(works ? 200 : 404, { ...PAGE_HEADERS, "referrer-policy": "no-referrer", "x-robots-tag": "noindex" });
  res.end(works ? invitePage(ownerName()) : stopPage("Esta invitaci\xF3n ya no sirve", "Se us\xF3 o venci\xF3. Pedile una nueva a tu socio."));
}
async function serveBusiness(req, res, url, store, token) {
  if (!ownerBrowser(req, token)) {
    sendJson(res, 403, { error: "owner_only", message: "Esto solo se abre desde tu navegador." });
    return;
  }
  const rest = url.pathname.slice("/api/business".length);
  if (req.method === "GET" && rest === "") {
    await servePanelRead(res, () => businessView(store));
    return;
  }
  if (req.method === "GET" && rest === "/chat") {
    await servePanelRead(res, () => businessChat(store, url.searchParams.get("partner"), url.searchParams.get("chat")));
    return;
  }
  if (req.method === "GET" && rest === "/group") {
    await servePanelRead(res, () => groupChat(store, url.searchParams.get("group")));
    return;
  }
  const origin = publicOrigin(req);
  const acts = {
    "/invite": () => invite(store, origin),
    "/invite/cancel": (body2) => cancelInvite(store.sql, body2.id),
    "/accept": (body2) => acceptInvite(store, body2.link, origin),
    "/share": (body2) => share(store, body2),
    "/share/new": (body2) => shareAlso(store, body2),
    "/pause": (body2) => pause(store, body2),
    "/disconnect": (body2) => disconnect(store, body2),
    "/forget": (body2) => forget(store, body2),
    "/send": (body2) => sendMessage(store, body2),
    "/retry": (body2) => retryMessage(store, body2),
    "/approve": (body2) => approve(store, body2),
    "/decline": (body2) => decline(store, body2),
    "/seen": (body2) => markSeen(store.sql, body2),
    "/group/new": (body2) => createGroup(store, body2),
    "/group/add": (body2) => addToGroup(store, body2),
    "/group/remove": (body2) => removeFromGroup(store, body2),
    "/group/join": (body2) => joinGroup(store, body2),
    "/group/leave": (body2) => leaveGroup(store, body2),
    "/group/forget": (body2) => forgetGroup(store, body2),
    "/group/send": (body2) => sayInGroup(store, body2),
    "/group/retry": (body2) => retryInGroup(store, body2),
    "/group/approve": (body2) => approveInGroup(store, body2),
    "/group/decline": (body2) => declineInGroup(store, body2),
    "/group/sync": (body2) => syncGroup(store, body2)
  };
  const act = req.method === "POST" ? acts[rest] : void 0;
  if (!act) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  if (!(req.headers["content-type"] ?? "").startsWith("application/json")) {
    sendJson(res, 415, { error: "invalid_input", message: "No se pudo leer el pedido. Prob\xE1 de nuevo." });
    return;
  }
  const body = await readBody(req, 32e3).catch(() => null);
  if (!body || typeof body !== "object") {
    sendJson(res, 400, { error: "invalid_input", message: "No se pudo leer el pedido. Prob\xE1 de nuevo." });
    return;
  }
  await servePanelRead(res, async () => ({ ok: true, ...await act(body) }));
}
async function serveSignInDoor(req, res, url, store, token) {
  const origin = publicOrigin(req);
  const route = `${req.method} ${url.pathname}`;
  const answer = (found) => sendJson(res, found.status, found.body, found.headers);
  const page = (html, status = 200) => {
    res.writeHead(status, PAGE_HEADERS);
    res.end(html);
  };
  const about = metadata(url.pathname, origin);
  if (about && req.method === "GET") {
    sendJson(res, 200, about, { "cache-control": "no-cache" });
    return;
  }
  const link = await kitConnection(store, token, "gemini");
  if (url.pathname === RESOURCE) {
    if (link && await keyOpens(store.sql, link.nonce, req.headers.authorization)) {
      await serveKitDoor(req, res, store, token, { platform: "gemini", secret: link.secret, file: null, list: false });
      return;
    }
    sendJson(res, 401, { error: "unauthorized" }, { "www-authenticate": challenge(origin, Boolean(req.headers.authorization)), "cache-control": "no-store" });
    return;
  }
  if (route === `POST ${DOOR}/oauth/register`) {
    const body = await readBody(req, 5e4).catch(() => null);
    answer(await register(store.sql, body));
    return;
  }
  if (route === `POST ${DOOR}/oauth/token`) {
    const form2 = new URLSearchParams((await readRaw(req, 2e4)).toString("utf8"));
    answer(await trade(store.sql, link?.nonce ?? null, form2, req.headers.authorization));
    return;
  }
  if (url.pathname !== `${DOOR}/oauth/authorize` || req.method !== "GET" && req.method !== "POST") {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  const form = req.method === "POST" ? new URLSearchParams((await readRaw(req, 2e4)).toString("utf8")) : url.searchParams;
  if (!ownerBrowser(req, token)) {
    page(stopPage("Primero entr\xE1 a tu Hermes", "Este navegador todav\xEDa no abri\xF3 tu Hermes. Entr\xE1, dej\xE1 esa pesta\xF1a abierta y volv\xE9 a esta.", { href: "/dashboard", label: "Abrir Hermes" }), 401);
    return;
  }
  if (!await panelOpen(req, store, token)) {
    if (req.method === "GET") sendFaceIdDoor(res, { stay: true });
    else page(stopPage("Se venci\xF3 tu Face ID", "Volv\xE9 a Gemini y agreg\xE1 la aplicaci\xF3n de nuevo."), 401);
    return;
  }
  if (!link) {
    page(stopPage("Falta un paso en Hermes", "Abr\xED Hermes, toc\xE1 \xABConectar tus IAs\xBB y despu\xE9s \xABGemini\xBB. Dejalo ah\xED y volv\xE9 a esta pesta\xF1a.", { href: "/dashboard", label: "Abrir Hermes" }), 409);
    return;
  }
  if (req.method === "POST") {
    form.set("response_type", "code");
    form.set("code_challenge_method", "S256");
  }
  const asked = await readAsk(store.sql, form);
  if (typeof asked === "string") {
    page(stopPage("No se pudo conectar", asked), 400);
    return;
  }
  if (req.method === "GET") {
    page(askPage(`${DOOR}/oauth/authorize`, asked, ticket(token, link.nonce, asked)));
    return;
  }
  if (!ticketFits(token, link.nonce, asked, form.get("sello") ?? "")) {
    page(stopPage("No se pudo conectar", "Este pedido ya venci\xF3. Volv\xE9 a Gemini y agreg\xE1 la aplicaci\xF3n de nuevo."), 400);
    return;
  }
  const yes = form.get("si") === "1";
  page(backPage(await decide(store.sql, link.nonce, asked, yes), yes));
}
async function chatOrder(sql) {
  return perfil().chat.length ? perfil().chat : jobChat(sql);
}
async function serveKitDoor(req, res, store, token, hit) {
  if (!await kitDoorOpens(store, token, hit.platform, hit.secret)) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  if (hit.file) {
    if (req.method === "GET") await serveAttachment(req, res, store, hit.file);
    else sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  if (hit.list) {
    if (req.method !== "POST" || hit.platform !== "grok") {
      sendJson(res, 405, { error: "method_not_allowed" });
      return;
    }
    await servePanelRead(res, async () => receiveList(store, parseBotSync(await readBody(req))));
    return;
  }
  if (req.method === "POST") await kitSeen(store, hit.platform);
  const origin = publicOrigin(req);
  await serveSharedDoor(req, res, store, {
    platform: hit.platform,
    server: async (name, manager) => {
      const words = await teamWords(store.sql, hit.platform, name);
      const mcp = manager ? createDuetServer(store, `${origin}/ia/${hit.platform}/${hit.secret}/files/`, { ...CLAUDE_DOOR, words }) : createDotServer(store, { ...kitDoor(token, hit.platform, hit.secret, name), words }, origin);
      registerIntroduce(mcp, store, hit.platform);
      if (hit.platform === "grok") {
        registerWakeFailed(mcp, store);
        registerFoundAgents(mcp, store, `${origin}/ia/grok/${hit.secret}/agentes`);
      }
      return mcp;
    }
  });
}
async function serveSharedDoor(req, res, store, door) {
  const body = req.method === "POST" ? await readBody(req, 6e6) : void 0;
  const call = body;
  const args = call?.method === "tools/call" ? call.params?.arguments : void 0;
  const soy = typeof args?.soy === "string" ? args.soy.trim() : "";
  if (args) delete args.soy;
  const isMain = door.main !== void 0 && (!soy || isSameAgent(soy, door.main));
  const who = isMain ? { name: door.main, manager: door.main === MANAGER_LABEL } : await kitIdentity(store, door.platform, soy);
  if (!who) {
    sendJson(res, 200, { jsonrpc: "2.0", id: call?.id ?? null, result: { isError: true, content: [{ type: "text", text: `No conozco a \xAB${soy}\xBB. Presentate primero con introduce_team.` }] } });
    return;
  }
  if (call?.method === "tools/call" && req.headers["x-hermes-desde"] !== "mac") {
    await cameIn(store.sql, who.name, call.params?.name ?? "").catch((error) => console.error("[talk-ai] cameIn failed", error));
  }
  await serveMcp(req, res, await door.server(who.name, who.manager), {
    body,
    whoAmI: `Only for an agent of ${platformLabel(door.platform)} other than "${who.name}": its own exact name, as it is on Hermes. Leave it out when you are "${who.name}".`
  });
}
function isSameAgent(said, full) {
  const key = normalizeBotName(said);
  return key === normalizeBotName(full) || key === normalizeBotName(full.split(/\s+-\s+/u)[0] ?? full);
}
function ownerBrowser(req, token) {
  if (req.headers.authorization) return false;
  const cookie = readCookie(req.headers.cookie, TOKEN_COOKIE);
  return cookie !== null && safeEqual(cookie, token);
}
async function serveRetrato(req, res, url, store, token) {
  if (!ownerBrowser(req, token)) {
    sendJson(res, 403, { error: "owner_only", message: "Esto lo ve solo el due\xF1o, desde su navegador." });
    return;
  }
  const rest = url.pathname.slice("/api/retrato".length);
  const view = async () => ({ ...await ownerDocument(store), locked: await faceIdOn(store.sql) });
  if (req.method === "GET" && rest === "") {
    sendJson(res, 200, await view());
    return;
  }
  const body = req.method === "POST" || req.method === "PUT" ? await readBody(req, 8e3) ?? {} : {};
  const change = req.method === "POST" && rest === "/linea" ? () => addLine(store, body) : req.method === "PUT" && rest === "/linea" ? () => editLine(store, body) : req.method === "POST" && rest === "/quitar" ? () => removeLine(store, body.id) : req.method === "POST" && rest === "/revisar" ? () => askReview(store) : req.method === "POST" && rest === "/cabeza" ? () => answerHead(store, body.id, body.yes === true) : null;
  if (!change) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  await servePanelRead(res, async () => (await change(), view()));
}
async function serveKit(req, res, url, store, token) {
  const rest = url.pathname.slice("/api/kit".length);
  const view = async () => {
    const found = await kitView(store, token, publicOrigin(req));
    if (!ownerBrowser(req, token)) for (const row of found.platforms) row.link = row.sync = null;
    return found;
  };
  if (req.method === "GET" && rest === "") {
    sendJson(res, 200, await view());
    return;
  }
  if (req.method === "GET" && rest === "/version") {
    sendJson(res, 200, await newsFor(store.sql));
    return;
  }
  if (req.method === "GET" && rest === "/foto") {
    const picture = await readPicture(store, url.searchParams.get("agente") ?? "");
    if (!picture) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    res.writeHead(200, { "content-type": picture.mime, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
    res.end(picture.bytes);
    return;
  }
  if (req.method === "POST" || req.method === "PUT") {
    const body = await readBody(req, 6e5) ?? {};
    if (rest === "/owner") {
      await servePanelRead(res, async () => (await nameOwner(store, body.name), view()));
      return;
    }
    if (rest === "/open") {
      await servePanelRead(res, async () => (await openConnection(store, body.platform, body.renew === true), view()));
      return;
    }
    if (rest === "/agentes") {
      await servePanelRead(res, async () => (await askLists(store, { quiet: body.quiet === true, platform: body.platform }), body.quiet === true ? { ok: true } : view()));
      return;
    }
    if (rest === "/paste") {
      await servePanelRead(res, async () => ({ done: await pasteTeam(store, body.platform, body.text), view: await view() }));
      return;
    }
    if (rest === "/waker" || rest === "/waker/quitar" || rest === "/waker/probar") {
      if (!ownerBrowser(req, token)) {
        sendJson(res, 403, { error: "owner_only", message: "Esto lo cambia solo el due\xF1o, desde su navegador." });
        return;
      }
      await servePanelRead(res, async () => {
        if (rest === "/waker") await saveWaker(store.sql, { url: body.url, key: body.key });
        else if (rest === "/waker/quitar") await forgetWaker(store.sql);
        else await tryWake(store.sql, body.name);
        return view();
      });
      return;
    }
    if (rest === "/foto") {
      await servePanelRead(res, async () => (await setPicture(store, body.name, body.image), view()));
      return;
    }
  }
  sendJson(res, 404, { error: "not_found" });
}
async function serveMcp(req, res, mcp, options = {}) {
  personalize(mcp, { whoAmI: options.whoAmI });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: void 0,
    enableJsonResponse: true
  });
  try {
    await mcp.connect(transport);
    await transport.handleRequest(req, res, options.body);
  } finally {
    await transport.close().catch(() => void 0);
    await mcp.close().catch(() => void 0);
  }
}
function publicOrigin(req) {
  const first = (value) => (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim();
  const host = first(req.headers["x-forwarded-host"]) ?? first(req.headers.host) ?? "127.0.0.1";
  const local = host.startsWith("127.0.0.1") || host.startsWith("localhost");
  return `${first(req.headers["x-forwarded-proto"]) ?? (local ? "http" : "https")}://${host}`;
}
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size <= max) chunks.push(chunk);
      else chunks.length = 0;
    });
    req.on("end", () => {
      if (size > max) reject(new BoardError("invalid_input", "El archivo pesa m\xE1s de 4 MB. Guardalo como JPG o m\xE1s peque\xF1o."));
      else resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}
async function serveDotUpload(req, res, url, store, origin) {
  const page = (inner, status = 200) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(`<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Hermes \xB7 Subir archivo</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; min-height: 100%; background: #000000; color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif; }
      main { max-width: 440px; margin: 0 auto; padding: 56px 24px; }
      h1 { margin: 0; font-size: 26px; font-weight: 600; letter-spacing: -0.03em; }
      p { margin: 12px 0 0; font-size: 15px; line-height: 1.5; color: rgba(245, 245, 245, 0.74); }
      form { margin-top: 32px; display: flex; flex-direction: column; gap: 24px; }
      input[type=file] { font: inherit; color: #f5f5f5; }
      button { height: 54px; border: 0; border-radius: 999px; background: #f5f5f5; color: #111; font: inherit; font-size: 16px; font-weight: 600; }
      code { display: block; margin-top: 16px; padding: 16px; border-radius: 16px; background: #19191c; font-size: 17px; word-break: break-all; }
      .note { margin-top: 24px; padding: 14px 16px; border-radius: 16px; background: rgba(224, 168, 46, 0.14); color: #f0cf8a; }
    </style>
  </head>
  <body><main>${inner}</main></body>
</html>`);
  };
  const form = `<h1>Subir un archivo a Hermes</h1>
<p>Eleg\xED la imagen o el archivo y toc\xE1 Subir. Vas a recibir un <strong>enlace</strong> para ponerlo en la respuesta del pedido.</p>
<form method="post" enctype="multipart/form-data">
  <input type="file" name="file" id="file" required aria-label="Archivo" />
  <button type="submit">Subir</button>
</form>
<p>Im\xE1genes, PDF o video corto, hasta 4 MB.</p>`;
  if (req.method === "GET") {
    page(form);
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  const type = String(req.headers["content-type"] ?? "");
  const fromForm = type.toLowerCase().startsWith("multipart/form-data");
  try {
    const body = await readRaw(req, UPLOAD_MAX_BYTES + (fromForm ? 4096 : 0));
    const part = fromForm ? firstFormFile(body, type) : { name: url.searchParams.get("name") ?? "", bytes: body };
    if (!part || part.bytes.length === 0) throw new BoardError("invalid_input", "No lleg\xF3 ning\xFAn archivo.");
    const kind = mustBeKnownFile(part.bytes, part.name);
    const saved = await store.addPendingFile({ name: tidyFileName(part.name, kind), mime: kind.mime, bytes: part.bytes });
    if (fromForm) {
      page(`<h1>Archivo recibido</h1>
<p>${escapeHtmlText(saved.name)} \xB7 ${Math.max(1, Math.round(saved.size / 1024))} KB</p>
<p>Este es su enlace. Ponelo en <strong>links</strong> al responder el pedido con update_request y status done:</p>
<code id="file-link">${origin}${saved.url}</code>
<p>Su file_id, por si tu herramienta lo pide:</p>
<code id="file-id">${saved.id}</code>
<p><a href="${url.pathname}" style="color:#f5f5f5">Subir otro</a></p>`);
      return;
    }
    sendJson(res, 200, {
      file_id: saved.id,
      link: `${origin}${saved.url}`,
      name: saved.name,
      size: saved.size,
      next: 'Put link in links (or file_id in file_ids) when you call update_request with status "done".'
    });
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    if (fromForm) page(`${form}<p class="note">${escapeHtmlText(error.message)}</p>`, 400);
    else sendJson(res, 400, { error: error.message });
  }
}
function escapeHtmlText(value) {
  return value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;");
}
const OPENED_JUST_NOW = "try { if (sessionStorage.getItem('hermes-adentro') !== '1') location.replace('/dashboard?entrar=1'); } catch { /* Storage blocked. */ }";
async function serveDashboard(req, res, url, store, token) {
  const queryToken = url.searchParams.get("token");
  if (queryToken && safeEqual(cleanKey(queryToken), token)) {
    res.writeHead(302, {
      location: "/dashboard",
      "set-cookie": `${TOKEN_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`,
      "cache-control": "no-store"
    });
    res.end();
    return;
  }
  if (!requestAuthorized(req, url, token)) {
    sendLogin(res, Boolean(queryToken));
    return;
  }
  if (!await panelOpen(req, store, token)) {
    sendFaceIdDoor(res);
    return;
  }
  const faceid = await faceIdOn(store.sql);
  if (faceid && url.searchParams.has("entrar")) {
    sendFaceIdDoor(res, { cookies: [dropPass(faceIdSite(publicOrigin(req)))] });
    return;
  }
  const whose = JSON.stringify({ owner: ownerSet(), chat: await chatOrder(store.sql), waker: (await loadWaker(store.sql))?.name ?? null, faceid }).replace(/</gu, "\\u003c");
  const page = readFileSync(join(PUBLIC_DIR, "dashboard.html"), "utf8").replace("</head>", () => `  <script>window.hermesDe = ${whose};${faceid ? OPENED_JUST_NOW : ""}<\/script>
  </head>`);
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
  res.end(page);
}
async function panelOpen(req, store, token) {
  if (bearerMatches(req.headers.authorization, token)) return true;
  if (!await faceIdOn(store.sql)) return true;
  return hasPass(store.sql, readCookie(req.headers.cookie, SESSION_COOKIE));
}
async function serveFaceId(req, res, url, store) {
  const site = faceIdSite(publicOrigin(req));
  const pass = readCookie(req.headers.cookie, SESSION_COOKIE);
  const challenge2 = readCookie(req.headers.cookie, CHALLENGE_COOKIE);
  const route = `${req.method} ${url.pathname.slice("/api/faceid/".length)}`;
  let reply;
  try {
    if (route === "GET status") reply = await faceIdStatus(store.sql, pass);
    else if (route === "POST keep") reply = await keepPass(store.sql, site, pass);
    else if (route === "POST add/options") reply = await addOptions(store.sql, site, pass);
    else if (route === "POST add/verify") reply = await addVerify(store.sql, site, { pass, challenge: challenge2 }, await readBody(req, 64e3));
    else if (route === "POST enter/options") reply = await enterOptions(store.sql, site);
    else if (route === "POST enter/verify") reply = await enterVerify(store.sql, site, { challenge: challenge2 }, await readBody(req, 64e3));
    else reply = { status: 404, body: { error: "not_found" } };
  } catch (error) {
    if (!(error instanceof SyntaxError) && !(error instanceof Error && error.message === "body too large")) throw error;
    reply = { status: 400, body: { error: "invalid_input", message: "No se pudo leer el pedido. Prob\xE1 de nuevo." } };
  }
  res.writeHead(reply.status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...reply.cookies && reply.cookies.length > 0 ? { "set-cookie": reply.cookies } : {}
  });
  res.end(JSON.stringify(reply.body));
}
function sendFaceIdDoor(res, options = {}) {
  const body = `<!doctype html>
<html lang="es" data-door="faceid">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Hermes</title>
    <meta name="theme-color" content="#000000" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Hermes" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="/icons/hermes-180.png" />
    <style>html, body { margin: 0; height: 100%; background: #000000; color: #f5f5f5; font-family: -apple-system, sans-serif; }</style>
  </head>
  <body>
    <noscript>Para entrar con Face ID, este navegador tiene que permitir JavaScript.</noscript>
    <script src="/faceid.js"><\/script>
    <script>window.TalkFaceId.lock(() => ${options.stay ? "location.reload()" : "location.replace('/dashboard')"});<\/script>
  </body>
</html>`;
  res.writeHead(401, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    ...options.cookies ? { "set-cookie": options.cookies } : {}
  });
  res.end(body);
}
async function serveEvents(req, res, store, clients) {
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store",
    connection: "keep-alive",
    "x-accel-buffering": "no"
  });
  res.write(`retry: 2000

`);
  res.write(`data: ${JSON.stringify({ ...await store.boardSnapshot(), panel: PANEL_VERSION })}

`);
  clients.add(res);
  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(`: ping

`);
  }, 15e3);
  ping.unref?.();
  const end = process.env.VERCEL ? setTimeout(() => res.end(), 25e3) : void 0;
  end?.unref?.();
  const drop = () => {
    clearInterval(ping);
    clearTimeout(end);
    clients.delete(res);
  };
  req.on("close", drop);
  res.on("close", drop);
}
function writeSse(clients, store) {
  void store.boardSnapshot().then((snapshot) => {
    const payload = `data: ${JSON.stringify({ ...snapshot, panel: PANEL_VERSION })}

`;
    for (const client of clients) {
      if (client.writableEnded) {
        clients.delete(client);
        continue;
      }
      client.write(payload);
    }
  });
}
function storeSql(store) {
  return store.sql;
}
function parseBotSync(body) {
  const list = Array.isArray(body) ? body : body && typeof body === "object" && Array.isArray(body.bots) ? body.bots : null;
  if (!list) throw new Error("expected { bots: [{ name, shape, color }] }");
  return list.map((item) => {
    const row = item;
    return { name: String(row.name ?? ""), shape: row.shape, color: row.color, about: row.about ?? row.description, routines: row.routines };
  });
}
function readBody(req, max = 1e6) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > max) {
        reject(new Error("body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve(void 0);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
function requestAuthorized(req, url, token) {
  const queryToken = url.searchParams.get("token");
  if (queryToken && safeEqual(queryToken, token)) return true;
  if (bearerMatches(req.headers.authorization, token)) return true;
  const cookie = readCookie(req.headers.cookie, TOKEN_COOKIE);
  return cookie !== null && safeEqual(cookie, token);
}
function sendLogin(res, wrong) {
  const note = wrong ? '<p class="note">Esa no es tu clave. Fijate en may\xFAsculas y min\xFAsculas, y prob\xE1 de nuevo.</p><p class="help">\xBFNo la record\xE1s? En Vercel, abr\xED tu proyecto y entr\xE1 a Settings \u2192 Environment Variables. Cambi\xE1 BRIDGE_HTTP_TOKEN por una nueva y despu\xE9s toc\xE1 Redeploy en Deployments. Con una clave nueva hay que volver a conectar tus IAs.</p>' : "";
  const body = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Hermes</title>
    <meta name="theme-color" content="#000000" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="/icons/hermes-180.png" />
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; height: 100%; background: #000000; color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif; }
      main { min-height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 32px 24px; }
      form { width: 100%; max-width: 360px; display: flex; flex-direction: column; }
      h1 { margin: 0; font-size: 28px; font-weight: 600; letter-spacing: -0.03em; text-align: center; }
      .lead { margin: 12px 0 0; font-size: 15px; line-height: 1.5; color: rgba(245, 245, 245, 0.74); text-align: center; }
      fieldset { margin: 36px 0 0; padding: 4px 16px 12px; border: 1px solid rgba(245, 245, 245, 0.34); border-radius: 16px; }
      legend { padding: 0 8px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(245, 245, 245, 0.74); }
      :where(:focus-visible) { outline: 2px solid rgba(245, 245, 245, 0.6); outline-offset: 2px; }
      input { width: 100%; height: 36px; border: 0; outline: 0; background: transparent; color: #f5f5f5; font: inherit; font-size: 17px; }
      fieldset:focus-within { border-color: #f5f5f5; }
      .note { margin: 16px 0 0; padding: 14px 16px; border-radius: 16px; background: rgba(224, 168, 46, 0.14); font-size: 14px; line-height: 1.45; color: #f0cf8a; }
      .help { margin: 12px 4px 0; font-size: 14px; line-height: 1.5; color: rgba(245, 245, 245, 0.74); }
      button { margin-top: 28px; height: 54px; border: 0; border-radius: 999px; background: #f5f5f5; color: #111; font: inherit; font-size: 16px; font-weight: 600; }
    </style>
  </head>
  <body>
    <main>
      <form method="get" action="/dashboard" autocomplete="off">
        <h1>Hermes</h1>
        <p class="lead">Escrib\xED tu clave, la que inventaste al crear tu Hermes. En este dispositivo se pide una sola vez.</p>
        <fieldset>
          <legend>Tu clave</legend>
          <input name="token" type="password" inputmode="text" autocapitalize="off" autocorrect="off" spellcheck="false" required aria-label="Tu clave" />
        </fieldset>
        ${note}
        <button type="submit">Entrar</button>
      </form>
    </main>
  </body>
</html>`;
  res.writeHead(401, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
}
function unauthorized(res) {
  sendText(res, 401, "Hace falta tu clave. Abr\xED /dashboard y escribila.");
}
function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key !== name) continue;
    return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return null;
}
function safeEqual(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
function bearerMatches(header, token) {
  if (!header) return false;
  const match = /^Bearer\s+(\S+)$/iu.exec(header.trim());
  if (!match?.[1]) return false;
  const given = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}
function sendFile(res, name, type) {
  sendAbs(res, join(PUBLIC_DIR, name), type);
}
function sendAbs(res, path, type) {
  const body = readFileSync(path);
  res.writeHead(200, {
    "content-type": type,
    "content-length": body.length,
    "cache-control": path.endsWith(".png") || path.endsWith(".webmanifest") || path.endsWith("sw.js") ? "public, max-age=3600" : "no-store"
  });
  res.end(body);
}
async function serveChat(req, res, store) {
  try {
    if (req.method === "GET") {
      const since = new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get("since");
      const messages = await store.listChat({ since: since ? Number(since) : void 0, limit: 50, sessions: false });
      sendJson(res, 200, { messages });
      return;
    }
    if (req.method !== "POST") {
      sendJson(res, 405, { error: "method_not_allowed" });
      return;
    }
    const body = await readBody(req, 14e6);
    const sent = await chatFromOwner(store, {
      text: String(body?.text ?? ""),
      to: typeof body?.to === "string" ? body.to : null,
      quote: quoteFrom(body?.quote),
      attachmentIds: Array.isArray(body?.attachment_ids) ? body.attachment_ids.map(String) : void 0,
      attachments: (body?.attachments ?? []).map((file) => ({
        name: String(file.name ?? "archivo"),
        mime: String(file.mime ?? "application/octet-stream"),
        bytes: Buffer.from(String(file.data_base64 ?? ""), "base64")
      }))
    });
    sendJson(res, 200, sent);
  } catch (error) {
    const message = error instanceof Error ? error.message : "chat failed";
    sendJson(res, error instanceof BoardError ? 400 : 400, { error: message });
  }
}
async function serveMeetings(req, res, url, store) {
  const rest = url.pathname.slice("/api/meetings".length).replace(/^\//u, "");
  const choose = /^(meet_[a-f0-9]{16})\/choose$/u.exec(rest);
  if (req.method === "GET" && rest === "seats") {
    await servePanelRead(res, async () => ({ seats: await meetingSeats(store) }));
    return;
  }
  if (req.method === "POST" && rest === "") {
    const body = await readBody(req, 2e4);
    await servePanelRead(res, async () => ({ meeting: await callMeeting(store, { topic: body?.topic, agents: body?.agents, models: body?.models, attachment_ids: body?.attachment_ids }) }));
    return;
  }
  const ask = /^(meet_[a-f0-9]{16})\/ask$/u.exec(rest);
  if (req.method === "POST" && ask?.[1]) {
    const body = await readBody(req, 2e4) ?? {};
    const id = ask[1];
    await servePanelRead(res, () => askInMeeting(store, id, { text: body.text, to: body.to, models: body.models, attachment_ids: body.attachment_ids, quote: body.quote }));
    return;
  }
  const join2 = /^(meet_[a-f0-9]{16})\/join$/u.exec(rest);
  if (req.method === "POST" && join2?.[1]) {
    const body = await readBody(req, 4e3) ?? {};
    const id = join2[1];
    await servePanelRead(res, () => joinMeeting(store, id, { agent: body.agent }));
    return;
  }
  const plan = /^(meet_[a-f0-9]{16})\/(plan|approve)$/u.exec(rest);
  if (req.method === "POST" && plan?.[1]) {
    const body = await readBody(req, 2e4) ?? {};
    const id = plan[1];
    await servePanelRead(
      res,
      () => plan[2] === "plan" ? saveMeetingPlan(store, id, { option: body.option, text: body.text }) : approveMeetingPlan(store, id, { option: body.option, version: body.version })
    );
    return;
  }
  const end = /^(meet_[a-f0-9]{16})\/(close|reopen)$/u.exec(rest);
  if (req.method === "POST" && end?.[1]) {
    const id = end[1];
    await servePanelRead(res, async () => {
      await (end[2] === "close" ? closeMeeting(store, id, { fromPanel: true }) : reopenMeeting(store, id));
      return meetingDetail(store, id);
    });
    return;
  }
  if (req.method === "POST" && choose?.[1]) {
    const body = await readBody(req, 1e4) ?? {};
    const id = choose[1];
    await servePanelRead(
      res,
      () => chooseMeetingOption(store, id, { option: body.option, options: body.options, continuing: body.continuing, workdir: body.workdir, model: body.model, place: body.place })
    );
    return;
  }
  if (req.method === "GET" && /^meet_[a-f0-9]{16}$/u.test(rest)) {
    await servePanelRead(res, () => meetingDetail(store, rest));
    return;
  }
  sendJson(res, rest === "" || rest === "seats" || /^meet_/u.test(rest) ? 405 : 404, { error: "not_found" });
}
async function serveSessions(req, res, url, store) {
  const rest = decodeURIComponent(url.pathname.slice("/api/sessions".length).replace(/^\//u, ""));
  const action = /^(task_[A-Za-z0-9_-]{4,80})(?:\/(messages|finish))?$/u.exec(rest);
  if (req.method === "GET" && rest === "options") {
    sendJson(res, 200, await workdirOptions(store));
    return;
  }
  if (req.method === "POST" && rest === "workdirs") {
    const body = await readBody(req, 4e3);
    await servePanelRead(res, () => addWorkdir(store, body?.name));
    return;
  }
  if (req.method === "POST" && rest === "") {
    const body = await readBody(req, 4e4) ?? {};
    await servePanelRead(
      res,
      () => createSession(store, { text: body.text, agents: body.agents, folder_id: body.folder_id, model: body.model, workdir: body.workdir, place: body.place })
    );
    return;
  }
  if (action?.[1] && !action[2] && req.method === "GET") {
    const id = action[1];
    await servePanelRead(res, () => sessionDetail(store, id));
    return;
  }
  if (action?.[1] && action[2] === "messages" && req.method === "POST") {
    const id = action[1];
    const body = await readBody(req, 4e4);
    await servePanelRead(res, () => sessionMessage(store, id, { text: body?.text, attachment_ids: body?.attachment_ids, quote: body?.quote }));
    return;
  }
  if (action?.[1] && action[2] === "finish" && req.method === "POST") {
    const id = action[1];
    await servePanelRead(res, async () => ({ task: await finishSession(store, id) }));
    return;
  }
  sendJson(res, action || rest === "" || rest === "options" ? 405 : 404, { error: "not_found" });
}
async function servePanelRead(res, read) {
  try {
    sendJson(res, 200, await read());
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    sendJson(res, error.code === "not_found" ? 404 : 400, { error: error.code, message: error.message });
  }
}
async function serveFolders(req, res, url, store) {
  const sql = store.sql;
  const rest = url.pathname.slice("/api/folders".length).replace(/^\//u, "");
  try {
    if (req.method === "GET" && rest === "") {
      sendJson(res, 200, await listFolders(sql));
      return;
    }
    if (req.method === "POST" && rest === "") {
      const body = await readBody(req, 1e4);
      await createFolder(sql, body?.name);
    } else if (req.method === "POST" && rest === "place") {
      const body = await readBody(req, 1e4);
      const folder = body?.folder_id === null || body?.folder_id === void 0 || body?.folder_id === "" ? null : String(body.folder_id);
      await placeTask(sql, String(body?.task_id ?? ""), folder);
    } else if (req.method === "PATCH" && /^fld_[a-f0-9]{16}$/u.test(rest)) {
      const body = await readBody(req, 1e4);
      await renameFolder(sql, rest, body?.name);
    } else if (req.method === "DELETE" && /^fld_[a-f0-9]{16}$/u.test(rest)) {
      await deleteFolder(sql, rest);
    } else {
      sendJson(res, rest === "" || rest === "place" || /^fld_/u.test(rest) ? 405 : 404, { error: "not_found" });
      return;
    }
    sendJson(res, 200, await listFolders(sql));
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    sendJson(res, error.code === "not_found" ? 404 : 400, { error: error.code, message: error.message });
  }
}
async function serveChatUpload(req, res, url, store) {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }
  try {
    const bytes = await readRaw(req, UPLOAD_MAX_BYTES);
    const kind = mustBeKnownFile(bytes, url.searchParams.get("name") ?? "");
    const saved = await store.addPendingFile({ name: tidyFileName(url.searchParams.get("name"), kind), mime: kind.mime, bytes });
    sendJson(res, 200, { file_id: saved.id, name: saved.name, mime: saved.mime, size: saved.size });
  } catch (error) {
    if (!(error instanceof BoardError)) throw error;
    sendJson(res, 400, { error: error.message });
  }
}
async function serveAttachment(req, res, store, id) {
  const etag = `"${id.replace(/[^\w-]/gu, "")}"`;
  if (req.headers["if-none-match"] === etag && await store.attachmentMeta(id)) {
    res.writeHead(304, { etag, "cache-control": "private, no-cache" });
    res.end();
    return;
  }
  const file = await store.getAttachment(id);
  if (!file) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  let bytes = file.bytes;
  if ((!bytes || bytes.length === 0) && file.blob_url) {
    const response = await fetch(file.blob_url);
    if (!response.ok) {
      sendJson(res, 502, { error: "blob_unavailable" });
      return;
    }
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (!bytes || bytes.length === 0) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }
  const plain = file.name.normalize("NFKD").replace(/[^\x20-\x7e]/gu, "").replace(/["\\]/gu, "").trim() || "archivo";
  const filename = `${plain}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/gu, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`)}`;
  res.writeHead(200, {
    ...attachmentHeaders(file.mime),
    "content-length": bytes.length,
    "content-disposition": `inline; filename="${filename}`,
    etag,
    "cache-control": "private, no-cache"
  });
  res.end(bytes);
}
async function servePushSubscribe(req, res, store) {
  try {
    const body = await readBody(req);
    const endpoint = body?.endpoint?.trim();
    const p256dh = body?.keys?.p256dh?.trim();
    const auth = body?.keys?.auth?.trim();
    if (!endpoint || !p256dh || !auth) {
      sendJson(res, 400, { error: "subscription requires endpoint and keys" });
      return;
    }
    await store.savePush({ endpoint, p256dh, auth });
    sendJson(res, 200, { ok: true });
  } catch (error) {
    sendJson(res, 400, { error: error instanceof Error ? error.message : "subscribe failed" });
  }
}
function sendText(res, status, body) {
  res.writeHead(status, {
    "content-type": "text/plain; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store"
  });
  res.end(body);
}
function sendJson(res, status, body, extra = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    ...extra
  });
  res.end(payload);
}
export {
  TOKEN_COOKIE,
  bearerMatches,
  handleRequest,
  readCookie,
  startHttpServer
};
