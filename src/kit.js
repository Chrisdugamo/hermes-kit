import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { botsSyncedAt, cleanRoutines, currentBots, decorateBot, KIT_PLATFORMS, kitPicture, listHermesAgents, listKitAgents, normalizeBotName } from "./bots.js";
import { PROGRAM, wakerView } from "./despertar.js";
import { isDot, loadDot } from "./dot.js";
import { BoardError } from "./errors.js";
import { ARQUETIPO_MAX } from "./ficha.js";
import { agentLists, noteIntroduced, syncMessage } from "./team-sync.js";
import { isManagerName, MANAGER_KEY, MANAGER_LABEL } from "./manager.js";
import { MEMORY_TEXT_MAX, saveMemory } from "./memory.js";
import { OWNER_MAX, ownerName, ownerSet, saveOwner, saveSetting } from "./perfil.js";
import { forgetDoor, RESOURCE } from "./permiso.js";
import { jobHolders, JOBS, teamWords } from "./puestos.js";
const INFO = {
  claude: {
    label: "Claude",
    main: MANAGER_LABEL,
    url: "https://claude.ai/customize/connectors",
    open: "Abrir conectores de Claude",
    clicks: ["Toc\xE1 \xAB+ A\xF1adir\xBB (\xAB+ Add\xBB) y despu\xE9s \xABA\xF1adir conector personalizado\xBB (\xABAdd custom connector\xBB).", "Peg\xE1 el enlace y toc\xE1 \xABContinuar\xBB (\xABContinue\xBB).", "En \xABM\xE9todo de inicio de sesi\xF3n\xBB eleg\xED \xABSin inicio de sesi\xF3n\xBB (\xABNo sign-in\xBB) y toc\xE1 \xABAgregar\xBB (\xABAdd\xBB). Si aparece \xABConectar\xBB, tocalo."],
    chat: "https://claude.ai/new",
    note: "Claude es la cabeza del equipo: reparte el trabajo y revisa lo que entregan los dem\xE1s. Con el plan gratis se puede tener un solo conector propio.",
    others: "Si ten\xE9s Proyectos en Claude que uso como agentes, incluilos tambi\xE9n."
  },
  chatgpt: {
    label: "ChatGPT",
    main: "ChatGPT",
    url: "https://chatgpt.com/plugins",
    open: "Abrir plugins de ChatGPT",
    clicks: ["Desde la computadora, toc\xE1 \xAB+\xBB y despu\xE9s \xABAgregar servidor MCP personalizado\xBB (\xABAdd custom MCP server\xBB).", "Nombre: Hermes. En la URL del servidor (\xABServer URL\xBB) peg\xE1 el enlace.", "Eleg\xED \xABSin autenticaci\xF3n\xBB (\xABNo authentication\xBB), marc\xE1 \xABEntiendo y quiero continuar\xBB y toc\xE1 \xABCrear como complemento\xBB (\xABCreate as a plugin\xBB).", "Instal\xE1 ese complemento. En el chat lo llam\xE1s escribiendo @Hermes."],
    chat: "https://chatgpt.com/",
    note: "Depende de tu plan: OpenAI lo da completo en Business y Enterprise. En los dem\xE1s puede que solo lea, o que la opci\xF3n no aparezca. Si te pasa, us\xE1 \xABCopiar y pegar\xBB.",
    others: "Si sos un GPT o un Dot con nombre propio, presentate con ese nombre."
  },
  grok: {
    label: "Grok",
    main: "Grok Bot",
    url: "https://grok.com/connectors",
    open: "Abrir conectores de Grok",
    clicks: ["Toc\xE1 \xABNew Connector\xBB y eleg\xED \xABCustom\xBB.", "Peg\xE1 el enlace.", "Toc\xE1 \xABAdd Connector\xBB y, si aparece \xABConnect\xBB, tambi\xE9n. Si te pide autenticaci\xF3n, dejala vac\xEDa."],
    chat: "https://grok.com/",
    note: "Si us\xE1s Grok Bot con varios agentes, mandale el mensaje al que los conoce a todos: los presenta de una vez, con su figura y su color.",
    others: "Si en Grok Bot tengo m\xE1s agentes, presentalos a todos en la misma llamada, cada uno con su figura (shape) y su color tal como est\xE1n en Grok Bot."
  },
  gemini: {
    label: "Gemini",
    main: "Gemini",
    url: "https://gemini.google.com/apps",
    open: "Abrir conectores de Gemini",
    clicks: ["Desde la computadora, agreg\xE1 una aplicaci\xF3n personalizada (\xABAdd a custom app\xBB).", "Peg\xE1 el enlace en \xABURL del servidor de MCP\xBB (\xABMCP server URL\xBB) y toc\xE1 \xABSiguiente\xBB (\xABNext\xBB). Lo dem\xE1s queda como est\xE1.", "Se abre una p\xE1gina de Hermes: toc\xE1 \xABPermitir\xBB."],
    chat: "https://gemini.google.com/app",
    note: "Google lo est\xE1 abriendo de a poco: pide una cuenta personal y tener encendido el historial de Gemini. Si no te aparece, us\xE1 \xABCopiar y pegar\xBB.",
    others: "Si sos un Gem con nombre propio, presentate con ese nombre."
  }
};
function platformLabel(platform) {
  return INFO[platform].label;
}
function mustBePlatform(value) {
  const platform = KIT_PLATFORMS.find((row) => row === value);
  if (!platform) throw new BoardError("invalid_input", "Eleg\xED Claude, ChatGPT, Grok o Gemini.");
  return platform;
}
async function connectionOf(store, platform) {
  return await store.sql.one("SELECT * FROM kit_connections WHERE platform = ?", [platform]) ?? null;
}
function secretOf(token, platform, nonce) {
  return createHmac("sha256", token).update(`hermes-kit:${platform}:${nonce}`).digest("base64url");
}
function kitRoute(pathname) {
  const match = /^\/ia\/([a-z]+)\/([A-Za-z0-9_-]{43})\/(?:mcp|(agentes)|files\/([a-f0-9]{24}))$/u.exec(pathname);
  const platform = KIT_PLATFORMS.find((row) => row === match?.[1]);
  return match && platform ? { platform, secret: match[2], file: match[4] ?? null, list: match[3] !== void 0 } : null;
}
async function kitConnection(store, token, platform) {
  const row = await connectionOf(store, platform);
  return row ? { nonce: row.nonce, secret: secretOf(token, platform, row.nonce) } : null;
}
async function kitDoorOpens(store, token, platform, secret) {
  const row = await connectionOf(store, platform);
  if (!row) return false;
  const right = Buffer.from(secretOf(token, platform, row.nonce));
  const given = Buffer.from(secret);
  return right.length === given.length && timingSafeEqual(right, given);
}
async function kitSeen(store, platform, now = /* @__PURE__ */ new Date()) {
  const at = now.toISOString();
  await store.sql.run("UPDATE kit_connections SET first_seen_at = COALESCE(first_seen_at, ?), last_seen_at = ? WHERE platform = ?", [at, at, platform]);
}
async function openConnection(store, rawPlatform, renew = false, now = /* @__PURE__ */ new Date()) {
  const platform = mustBePlatform(rawPlatform);
  if (!ownerSet()) throw new BoardError("invalid_input", "Primero decime c\xF3mo te llam\xE1s.");
  const row = await connectionOf(store, platform);
  if (row && !renew) return platform;
  if (row) await store.sql.run("DELETE FROM kit_connections WHERE platform = ?", [platform]);
  if (platform === "gemini") await forgetDoor(store.sql);
  await store.sql.run("INSERT INTO kit_connections (platform, nonce, created_at, introduced_at, how) VALUES (?, ?, ?, ?, ?)", [
    platform,
    randomBytes(18).toString("base64url"),
    now.toISOString(),
    row?.introduced_at ?? null,
    row?.how ?? null
  ]);
  return platform;
}
async function connectedPlatforms(store) {
  const rows = await store.sql.all("SELECT platform FROM kit_connections WHERE first_seen_at IS NOT NULL", []);
  return new Set(rows.map((row) => row.platform));
}
async function kitIdentity(store, platform, soy) {
  const mine = (await listKitAgents(store.sql)).filter((agent) => agent.platform === platform);
  const wanted = normalizeBotName(soy ?? "");
  if (wanted && !(platform === "claude" && isManagerName(wanted))) {
    const short = (name) => normalizeBotName(name.split(/\s+-\s+/u)[0] ?? name);
    const own = (await listHermesAgents(store.sql)).filter((agent) => PROGRAM[agent.program] === platform);
    const all = [...mine, ...own];
    const hit = all.find((agent) => normalizeBotName(agent.name) === wanted) ?? all.find((agent) => short(agent.name) === wanted);
    return hit ? { name: hit.name, manager: false } : null;
  }
  if (platform === "claude") return { name: MANAGER_LABEL, manager: true };
  return { name: mine.find((agent) => agent.main)?.name ?? INFO[platform].main, manager: false };
}
function kitDoor(token, platform, secret, name) {
  return { name, secret, path: `/ia/${platform}/${secret}`, platform: INFO[platform].label };
}
async function kitUploads(store, token) {
  const rows = await store.sql.all("SELECT * FROM kit_connections", []);
  return rows.map((row) => kitDoor(token, row.platform, secretOf(token, row.platform, row.nonce), INFO[row.platform].main));
}
const INTRODUCED_MAX = 60;
const AGENT = z.object({
  name: z.string().trim().min(1).max(120).describe("Exact name, as the owner knows it."),
  main: z.boolean().optional().describe("true for yourself, the one speaking now."),
  about: z.string().trim().max(2e3).optional().describe("What it does for the owner, in Spanish, one or two sentences."),
  instructions: z.string().trim().max(ARQUETIPO_MAX).optional().describe("How the owner asked it to work: tone, rules, limits, what never to do."),
  knows: z.string().trim().max(MEMORY_TEXT_MAX).optional().describe("What it knows that helps the rest of the team: the owner's projects, their state, decisions, people, dates. No passwords, keys or card numbers."),
  shape: z.string().trim().max(30).optional().describe("Grok Bot only: its shape there (star, blob, heart, cloud\u2026)."),
  color: z.string().trim().max(30).optional().describe("Grok Bot only: its color there (violet, black, orange\u2026)."),
  routines: z.array(z.object({ name: z.string().max(120), when: z.string().max(120).optional(), on: z.boolean().optional() })).max(20).optional().describe("What it does by itself on a schedule.")
});
function tidyName(raw) {
  return raw.replace(/[^\p{L}\p{N} ._'&()+-]/gu, " ").replace(/\s+/gu, " ").trim().slice(0, 60);
}
async function introduce(store, platform, agents, how, now = /* @__PURE__ */ new Date(), speaking = true) {
  const at = now.toISOString();
  const result = { added: [], updated: [], already: [] };
  const said = agents.findIndex((agent) => agent.main);
  const hasMain = platform === "claude" ? Boolean((await connectionOf(store, platform))?.introduced_at) : (await listKitAgents(store.sql)).some((row2) => row2.platform === platform && row2.main);
  const mainAt = !speaking ? -1 : said >= 0 ? said : hasMain ? -1 : 0;
  for (const [index, agent] of agents.slice(0, INTRODUCED_MAX).entries()) {
    const main = index === mainAt;
    let name = tidyName(agent.name);
    if (!name) continue;
    const isHead = platform === "claude" && (isManagerName(name) || main);
    if (isHead) {
      name = MANAGER_LABEL;
      result.already.push(name);
    } else {
      if (normalizeBotName(name) === "grok") name = "Grok Bot";
      if (isManagerName(name) || normalizeBotName(name) === "owner") name = `${name} (${INFO[platform].label})`;
      const dot = loadDot();
      const made = (await listHermesAgents(store.sql)).find((row2) => PROGRAM[row2.program] === platform && normalizeBotName(row2.name) === normalizeBotName(name));
      if (!speaking && (made || platform === "chatgpt" && dot && isDot(name))) {
        result.already.push(made?.name ?? name);
        continue;
      }
      const kit = await listKitAgents(store.sql);
      const same = (other) => normalizeBotName(other.name) === normalizeBotName(name);
      let mine = kit.find((row2) => row2.platform === platform && (same(row2) || main && row2.main));
      if (!mine && (await currentBots(store.sql)).some(same)) {
        const taken = kit.find(same);
        if (!taken && platform === "grok") {
          result.already.push(name);
          await context(store, name, agent, now);
          continue;
        }
        name = `${name} (${INFO[platform].label})`;
        mine = kit.find((row2) => row2.platform === platform && normalizeBotName(row2.name) === normalizeBotName(name));
      }
      const look = decorateBot({ name, shape: agent.shape, color: agent.color });
      const routines = cleanRoutines(agent.routines);
      const about = agent.about || mine?.about || "";
      if (mine) {
        await store.sql.run("UPDATE kit_agents SET agent_key = ?, name = ?, main = ?, about = ?, shape = ?, color = ?, routines = ?, updated_at = ? WHERE agent_key = ?", [
          normalizeBotName(name),
          name,
          main || said < 0 && mine.main ? 1 : 0,
          about,
          agent.shape ? look?.shape ?? null : mine.shape,
          agent.color ? look?.color ?? null : mine.color,
          routines.length ? JSON.stringify(routines) : mine.routines.length ? JSON.stringify(mine.routines) : null,
          at,
          normalizeBotName(mine.name)
        ]);
        result.updated.push(name);
      } else {
        await store.sql.run("INSERT INTO kit_agents (agent_key, name, platform, main, about, shape, color, routines, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [
          normalizeBotName(name),
          name,
          platform,
          main ? 1 : 0,
          about,
          agent.shape ? look?.shape ?? null : null,
          agent.color ? look?.color ?? null : null,
          routines.length ? JSON.stringify(routines) : null,
          at,
          at
        ]);
        result.added.push(name);
      }
    }
    await context(store, isHead ? MANAGER_KEY : name, agent, now);
  }
  const row = await connectionOf(store, platform);
  if (row) await store.sql.run("UPDATE kit_connections SET introduced_at = ?, how = ? WHERE platform = ?", [at, how, platform]);
  else {
    await store.sql.run("INSERT INTO kit_connections (platform, nonce, created_at, introduced_at, how) VALUES (?, ?, ?, ?, ?)", [platform, randomBytes(18).toString("base64url"), at, at, how]);
  }
  return result;
}
async function context(store, name, agent, now) {
  const key = normalizeBotName(name).replace(/\s+/gu, " ");
  if (agent.instructions) {
    const has = await store.sql.one("SELECT body FROM agent_archetypes WHERE agent_key = ?", [key]);
    if (!has) await store.sql.run("INSERT INTO agent_archetypes (agent_key, agent, body, updated_at) VALUES (?, ?, ?, ?)", [key, name, agent.instructions, now.toISOString()]);
  }
  if (agent.knows) {
    const short = isManagerName(name) ? MANAGER_LABEL : name.split(/\s+-\s+/u)[0] ?? name;
    await saveMemory(store.sql, { author: name, topic: `Contexto de ${short}`, text: agent.knows }, now);
  }
}
function registerIntroduce(server, store, platform) {
  server.registerTool(
    "introduce_team",
    {
      title: "Introduce yourself and your agents",
      description: `Tell Hermes who you are, so ${ownerName()} sees you on the team with your own name, look and context. Call it once when you connect, and again when something about you changes. Put yourself first with main true, and with you every other agent of ${INFO[platform].label} you know ${ownerName()} uses, each with its exact name. ${platform === "grok" ? "For Grok Bot agents pass their shape and color as they are there. " : ""}Write in Spanish. Do not make anything up: leave out what you do not know. Never include passwords, keys or card numbers.`,
      inputSchema: { agents: z.array(AGENT).min(1).max(INTRODUCED_MAX) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => {
      try {
        const done = await introduce(store, platform, args.agents, "conector");
        await noteIntroduced(store.sql, platform, done.added);
        const names = [...done.added, ...done.updated, ...done.already];
        const words = await teamWords(store.sql, platform, (await kitIdentity(store, platform))?.name ?? "");
        return {
          content: [{ type: "text", text: JSON.stringify({
            summary: `${names.length} agent(s) on Hermes: ${names.join(", ")}.`,
            ...done,
            your_job: words.job,
            ...words.team ? { team: words.team } : {},
            next: `Tell ${ownerName()} in one line, in Spanish, that you are connected and which job you have. Agents other than the first sign every call with soy: their own name.`
          }) }]
        };
      } catch (error) {
        if (!(error instanceof BoardError)) console.error("[talk-ai] introduce_team failed", error);
        return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "internal error" }] };
      }
    }
  );
}
const ALIAS = {
  nombre: "name",
  principal: "main",
  descripcion: "about",
  que_hace: "about",
  instrucciones: "instructions",
  contexto: "knows",
  sabe: "knows",
  figura: "shape",
  forma: "shape",
  rutinas: "routines",
  agentes: "agents",
  cuando: "when",
  activa: "on"
};
function renamed(value) {
  if (Array.isArray(value)) return value.map(renamed);
  if (!value || typeof value !== "object") return value ?? void 0;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [ALIAS[normalizeBotName(key).replace(/\s+/gu, "_")] ?? key, renamed(item)]).filter(([, item]) => item !== void 0 && item !== "")
  );
}
function readPasted(text) {
  const raw = String(text ?? "").trim();
  if (!raw) throw new BoardError("invalid_input", "Peg\xE1 la respuesta de tu IA.");
  const from = raw.search(/[[{]/u);
  const to = Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]"));
  let parsed;
  if (from >= 0 && to > from) {
    const block = raw.slice(from, to + 1);
    for (const attempt of [block, block.replace(/[“”]/gu, '"').replace(/,\s*([}\]])/gu, "$1")]) {
      try {
        parsed = JSON.parse(attempt);
        break;
      } catch {
      }
    }
  }
  if (parsed === void 0) throw new BoardError("invalid_input", "No encontr\xE9 el bloque de datos en lo que pegaste. Copi\xE1 la respuesta completa de tu IA, desde la primera llave \xAB{\xBB hasta la \xFAltima \xAB}\xBB.");
  const data = renamed(parsed);
  const list = Array.isArray(data) ? data : Array.isArray(data.agents) ? data.agents : [data];
  const checked = z.array(AGENT).min(1).max(INTRODUCED_MAX).safeParse(list);
  if (!checked.success) throw new BoardError("invalid_input", "La respuesta vino incompleta: cada agente necesita al menos su nombre. Pedile a tu IA que la mande de nuevo.");
  return checked.data;
}
async function pasteTeam(store, rawPlatform, text) {
  const platform = mustBePlatform(rawPlatform);
  if (!ownerSet()) throw new BoardError("invalid_input", "Primero decime c\xF3mo te llam\xE1s.");
  return introduce(store, platform, readPasted(text), "pegado");
}
function jobLine(platform) {
  return `Tu puesto en mi equipo ya est\xE1 decidido, no me preguntes por \xE9l: ${JOBS[platform].label}. ${JOBS[platform].does}`;
}
function connectMessage(platform) {
  return [
    `Us\xE1 el conector \xABHermes\xBB que acabo de agregar. Hermes es mi panel: ah\xED trabajan juntas todas mis IAs.`,
    jobLine(platform),
    `1. Llam\xE1 a introduce_team y presentate: tu nombre, qu\xE9 hac\xE9s para m\xED, c\xF3mo te ped\xED que trabajes y lo que sab\xE9s de mis proyectos que le sirva al resto del equipo. ${INFO[platform].others}`,
    `2. No inventes nada: lo que no sepas, dejalo afuera. No incluyas contrase\xF1as, llaves ni tarjetas.`,
    `3. Despu\xE9s llam\xE1 a check_inbox y contame en una l\xEDnea que ya est\xE1s conectada.`
  ].join("\n");
}
function newAgentMessage(platform, agent) {
  const message = [
    platform === "grok" ? `Quiero un agente nuevo: \xAB${agent.name}\xBB. Primero crealo en Grok Bot, con su figura y su color, para que lo vea tambi\xE9n ah\xED. Si no pod\xE9s crearlo vos, decime d\xF3nde tocar. Despu\xE9s sumalo a mi equipo con el conector \xABHermes\xBB.` : `Us\xE1 el conector \xABHermes\xBB. Quiero sumar a mi equipo un agente nuevo: \xAB${agent.name}\xBB.`,
    `Qu\xE9 hace: ${agent.about}`,
    ...agent.arquetipo ? [`C\xF3mo quiero que trabaje: ${agent.arquetipo}`] : [],
    `1. Llam\xE1 a introduce_team con dos agentes: vos primero, con main true y el nombre que ya us\xE1s en Hermes, y despu\xE9s \xAB${agent.name}\xBB, con ese nombre exacto y lo que hace.`,
    `2. Desde ahora, cuando te pida algo de Hermes para \xE9l, us\xE1 check_inbox con soy: \xAB${agent.name}\xBB. Hacelo como \xE9l y contestalo firmando con ese mismo soy.`,
    "3. No crees tareas programadas para revisar Hermes. Contame en una l\xEDnea que ya est\xE1."
  ].join("\n");
  return { message, chat: INFO[platform].chat };
}
function pasteMessage(platform) {
  const grok = platform === "grok";
  const shape = { agents: [{ name: "tu nombre", main: true, about: "qu\xE9 hac\xE9s para m\xED", instructions: "c\xF3mo te ped\xED que trabajes", knows: "lo que sab\xE9s de mis proyectos", ...grok ? { shape: "star", color: "violet" } : {}, routines: [{ name: "qu\xE9 hac\xE9s solo", when: "cu\xE1ndo", on: true }] }] };
  return [
    "Estoy armando mi panel, Hermes, donde trabajan juntas todas mis IAs. Presentate con lo que ya sab\xE9s de vos y de m\xED.",
    jobLine(platform),
    `Contest\xE1 solamente con un bloque de c\xF3digo JSON con esta forma: ${JSON.stringify(shape)}`,
    `${INFO[platform].others} Cada agente va en la lista \xABagents\xBB, con su nombre exacto.`,
    "Escrib\xED en espa\xF1ol. No inventes nada: lo que no sepas, dejalo vac\xEDo. No incluyas contrase\xF1as, llaves ni tarjetas."
  ].join("\n");
}
async function kitView(store, token, origin) {
  const agents = await listKitAgents(store.sql);
  const rows = new Map((await store.sql.all("SELECT * FROM kit_connections", [])).map((row) => [row.platform, row]));
  const grokBots = (await currentBots(store.sql)).filter((bot) => !bot.kind && !bot.kit).length;
  const synced = await botsSyncedAt(store.sql);
  const claudeSeen = (await store.listActors()).some((row) => isManagerName(row.actor));
  const dot = loadDot();
  const holders = await jobHolders(store.sql);
  const already = {
    claude: claudeSeen ? "Ya trabaja en este Hermes." : "",
    chatgpt: dot ? `Ya est\xE1 ${dot.name.split(" - ")[0]}.` : "",
    grok: synced && grokBots ? `Ya est\xE1n tus ${grokBots} agentes.` : "",
    gemini: ""
  };
  return {
    owner: ownerSet(),
    lists: await agentLists(store),
    waker: await wakerView(store.sql),
    platforms: KIT_PLATFORMS.map((id) => {
      const row = rows.get(id);
      const info = INFO[id];
      const live = Boolean(row?.first_seen_at);
      const status = row?.introduced_at ? live ? "lista" : "pegada" : live ? "llego" : row ? "esperando" : "nueva";
      const mine = agents.filter((agent) => agent.platform === id);
      return {
        id,
        label: info.label,
        status,
        already: status === "nueva" ? already[id] : "",
        link: !row ? null : id === "gemini" ? `${origin}${RESOURCE}` : `${origin}/ia/${id}/${secretOf(token, id, row.nonce)}/mcp`,
        keyed: id !== "gemini",
        url: info.url,
        open: info.open,
        clicks: info.clicks,
        chat: info.chat,
        note: info.note,
        job: { label: JOBS[id].label, does: JOBS[id].does, who: id === "claude" && status !== "lista" && status !== "pegada" && !already.claude ? null : holders[id] },
        message: connectMessage(id),
        sync: row && id === "grok" ? syncMessage(`${origin}/ia/grok/${secretOf(token, id, row.nonce)}/agentes`) : null,
        paste: pasteMessage(id),
        last_seen: row?.last_seen_at ?? null,
        agents: [
          ...id === "claude" && row?.introduced_at ? [{ name: MANAGER_LABEL, about: "La cabeza del equipo.", main: true, platform: id, picture: null }] : [],
          ...mine.map((agent) => ({ name: agent.name, about: agent.about, main: agent.main, platform: id, picture: kitPicture(agent) }))
        ]
      };
    })
  };
}
async function nameOwner(store, raw) {
  const name = String(raw ?? "").replace(/\s+/gu, " ").trim();
  if (!name) throw new BoardError("invalid_input", "Escrib\xED tu nombre.");
  if (name.length > OWNER_MAX || !/^[\p{L}\p{N}][\p{L}\p{N} .'-]*$/u.test(name)) throw new BoardError("invalid_input", `Tu nombre lleva solo letras y espacios, hasta ${OWNER_MAX}.`);
  await saveOwner(store.sql, name);
  return name;
}
const PICTURE_MAX = 3e5;
const PICTURE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/u;
async function mustBeKit(store, rawName) {
  const key = normalizeBotName(String(rawName ?? ""));
  const agent = (await listKitAgents(store.sql)).find((row) => normalizeBotName(row.name) === key);
  if (!agent) throw new BoardError("not_found", "Ese agente no entr\xF3 por \xABConectar tus IAs\xBB.");
  return agent;
}
async function setPicture(store, name, image, now = /* @__PURE__ */ new Date()) {
  const agent = await mustBeKit(store, name);
  const value = String(image ?? "");
  const match = PICTURE.exec(value);
  if (value && !match) throw new BoardError("invalid_input", "La figura tiene que ser una imagen PNG, JPG o WEBP.");
  if (value.length > PICTURE_MAX) throw new BoardError("invalid_input", "Esa imagen pesa demasiado.");
  const at = value ? now.toISOString() : null;
  await store.sql.run("UPDATE kit_agents SET picture = ?, picture_at = ? WHERE agent_key = ?", [value || null, at, normalizeBotName(agent.name)]);
  return { picture: kitPicture({ ...agent, picture_at: at }) };
}
async function readPicture(store, name) {
  const row = await store.sql.one("SELECT picture FROM kit_agents WHERE agent_key = ?", [normalizeBotName(name)]);
  const match = PICTURE.exec(row?.picture ?? "");
  return match ? { mime: `image/${match[1]}`, bytes: Buffer.from(match[2], "base64") } : null;
}
function hiddenKey(platform, name) {
  return `hidden:${platform}:${normalizeBotName(name)}`;
}
async function removeKitAgent(store, name) {
  const agent = await mustBeKit(store, name);
  await store.sql.run("DELETE FROM kit_agents WHERE agent_key = ?", [normalizeBotName(agent.name)]);
  await saveSetting(store.sql, hiddenKey(agent.platform, agent.name), (/* @__PURE__ */ new Date()).toISOString());
  return { removed: agent.name };
}
export {
  PICTURE_MAX,
  connectedPlatforms,
  hiddenKey,
  introduce,
  kitConnection,
  kitDoor,
  kitDoorOpens,
  kitIdentity,
  kitRoute,
  kitSeen,
  kitUploads,
  kitView,
  nameOwner,
  newAgentMessage,
  openConnection,
  pasteTeam,
  platformLabel,
  readPasted,
  readPicture,
  registerIntroduce,
  removeKitAgent,
  setPicture
};
