import { createHash } from "node:crypto";
import { z } from "zod";
import { findKitAgent } from "./agent-notify.js";
import { botsSyncedAt, KIT_PLATFORMS, listKitAgents, normalizeBotName } from "./bots.js";
import { shareNew } from "./business.js";
import { postAddressedWebhook } from "./chat-webhook.js";
import { loadWaker, wake } from "./despertar.js";
import { BoardError } from "./errors.js";
import { connectedPlatforms, hiddenKey, introduce, platformLabel } from "./kit.js";
import { ownerName, saveSetting } from "./perfil.js";
const LIST_AT = "grok_list_at";
const LIST_PRINT = "grok_list_print";
const key = (what, platform) => `agents_${what}:${platform}`;
const DAY_MS = 24 * 60 * 6e4;
const ASK_AGAIN_MS = 2 * 6e4;
const WAIT_MS = 15 * 6e4;
const LATE_MS = 60 * 6e4;
const LIST_MAX = 60;
async function setting(sql, name) {
  return (await sql.one("SELECT value FROM kit_settings WHERE name = ?", [name]))?.value ?? null;
}
async function agentsAt(sql, platform) {
  const found = [await setting(sql, key("at", platform)), ...platform === "grok" ? [await setting(sql, LIST_AT), await botsSyncedAt(sql)] : []];
  return found.filter((row) => Boolean(row)).sort().at(-1) ?? null;
}
async function pending(sql, platform, now) {
  const asked = await setting(sql, key("asked", platform));
  if (!asked || now.getTime() - Date.parse(asked) > WAIT_MS) return false;
  const at = await agentsAt(sql, platform);
  return !at || at < asked;
}
async function mine(store, own) {
  const live = await connectedPlatforms(store);
  return KIT_PLATFORMS.filter((id) => own || live.has(id));
}
async function agentLists(store, now = /* @__PURE__ */ new Date()) {
  const { sql } = store;
  const waker = await loadWaker(sql);
  const synced = await botsSyncedAt(sql) !== null;
  const rows = await Promise.all((await mine(store, waker ? !waker.pasted : synced)).map(async (id) => {
    const news = JSON.parse(await setting(sql, key("news", id)) ?? "{}");
    const at = await agentsAt(sql, id);
    return { id, label: platformLabel(id), at: at ?? (waker ? null : await setting(sql, key("told", id))), waiting: await pending(sql, id, now), added: news.added ?? [], removed: news.removed ?? [], message: id === "grok" ? "" : refreshMessage(id) };
  }));
  return { can: waker !== null, rows };
}
async function arrived(sql, platform, added, removed, now) {
  await saveSetting(sql, key("at", platform), now.toISOString(), now);
  if (added.length || removed.length) await saveSetting(sql, key("news", platform), JSON.stringify({ added: added.slice(0, 20), removed: removed.slice(0, 20) }), now);
}
async function receiveList(store, inputs, options = {}) {
  const { sql } = store;
  const now = options.now ?? /* @__PURE__ */ new Date();
  const all = inputs.flatMap((row) => {
    const name = String(row.name ?? "").trim().slice(0, 120);
    if (!name) return [];
    const words = (value, max) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : void 0;
    return [{ name, about: words(row.about, 2e3), shape: words(row.shape, 30), color: words(row.color, 30), ...Array.isArray(row.routines) ? { routines: row.routines } : {} }];
  });
  const agents = await notHidden(sql, "grok", all);
  if (all.length === 0) throw new BoardError("invalid_input", "La lista lleg\xF3 vac\xEDa: no cambi\xE9 nada.");
  if (all.length > LIST_MAX) throw new BoardError("invalid_input", `Van hasta ${LIST_MAX} agentes.`);
  const known = (await listKitAgents(sql)).filter((row) => row.platform === "grok");
  const print = createHash("sha256").update(JSON.stringify([agents, known.map((row) => row.name)])).digest("hex");
  let added = [];
  const removed = [];
  if (await setting(sql, LIST_PRINT) !== print) {
    const done = await introduce(store, "grok", agents, "conector", now, false);
    added = done.added;
    const here = new Set([...done.added, ...done.updated, ...done.already].map(normalizeBotName));
    const gone = known.filter((row) => !row.main && !here.has(normalizeBotName(row.name)));
    if (gone.length * 2 <= known.length) {
      for (const row of gone) {
        await sql.run("DELETE FROM kit_agents WHERE agent_key = ?", [normalizeBotName(row.name)]);
        removed.push(row.name);
      }
    }
    const after = (await listKitAgents(sql)).filter((row) => row.platform === "grok").map((row) => row.name);
    await saveSetting(sql, LIST_PRINT, createHash("sha256").update(JSON.stringify([agents, after])).digest("hex"), now);
  }
  await saveSetting(sql, LIST_AT, now.toISOString(), now);
  await arrived(sql, "grok", added, removed, now);
  if (added.length) await shareNew(store, options);
  return { added, removed, total: agents.length };
}
async function noteIntroduced(sql, platform, added, now = /* @__PURE__ */ new Date()) {
  await saveSetting(sql, key("told", platform), now.toISOString(), now);
  if (added.length) await saveSetting(sql, key("news", platform), JSON.stringify({ added: added.slice(0, 20), removed: [] }), now);
}
const WHERE = {
  claude: "Claude: sus Proyectos, en claude.ai/projects",
  chatgpt: "ChatGPT: sus Proyectos (en la barra de la izquierda) y los GPT que cre\xF3, en chatgpt.com/gpts/mine",
  gemini: "Gemini: sus Gems, en gemini.google.com/gems/view"
};
function refreshMessage(platform) {
  return `Us\xE1 el conector Hermes: quiero actualizar mis agentes de ${platformLabel(platform)}. Son ${platform === "gemini" ? "mis Gems" : platform === "chatgpt" ? "mis Proyectos y los GPT que cre\xE9" : "mis Proyectos"}. Pasalos con introduce_team, cada uno con su nombre exacto y qu\xE9 hace. Si no pod\xE9s ver la lista, no inventes: pedime los nombres o una captura de pantalla.`;
}
const LOOK = (platforms) => `Abr\xED en el navegador de tu computadora ${platforms.map((row) => WHERE[row]).join("; ")}. Por cada una llam\xE1 a found_agents del conector Hermes con todos: nombre exacto, descripci\xF3n si la tiene, y whole en true si pudiste ver la lista entera. Solo mir\xE1: no cambies ni borres nada all\xE1. Si no tiene ninguno, mand\xE1 la lista vac\xEDa. Si una no abre, decilo y segu\xED con las dem\xE1s.`;
function askText(platforms, own, late) {
  const others = platforms.filter((row) => row !== "grok");
  return [
    `${ownerName()} pidi\xF3 actualizar en Hermes sus agentes de ${platforms.map(platformLabel).join(", ")}: los nuevos, los que cambiaron y los que ya no est\xE1n.`,
    ...platforms.includes("grok") ? [own ? "Los de Grok Bot: mand\xE1 la lista completa con POST /api/bots/sync (con about y routines) y fijate que el programa que la manda cada 10 minutos siga corriendo." : `Los tuyos, de Grok Bot: llam\xE1 a found_agents con platform grok y todos: nombre exacto, figura (shape), color y descripci\xF3n, y whole en true.${late ? " Despu\xE9s llam\xE1 a agents_program: te da el programa que los manda solo cada 10 minutos, para que no haga falta ped\xEDrtelo m\xE1s. Dejalo corriendo." : ""}`] : [],
    ...others.length ? [LOOK(others)] : []
  ].join("\n");
}
async function askLists(store, options = {}, now = /* @__PURE__ */ new Date()) {
  const { sql } = store;
  const quiet = options.quiet === true;
  const fail = (message) => {
    if (!quiet) throw new BoardError("invalid_input", message);
  };
  const waker = await loadWaker(sql);
  if (!waker) return fail("Todav\xEDa no hay qui\xE9n mire tus IAs. Conect\xE1 tu Grok Bot en \xABConectar tus IAs\xBB, en \xABQue trabajen solas\xBB.");
  const own = !waker.pasted;
  const all = await mine(store, own);
  const one = options.platform === void 0 ? null : all.find((id2) => id2 === options.platform);
  if (one === void 0) return fail("Primero conect\xE1 esa IA.");
  const since = (at) => at ? now.getTime() - Date.parse(at) : Infinity;
  const wanted = [];
  for (const id2 of one ? [one] : all) {
    const asked = since(await setting(sql, key("asked", id2)));
    if (quiet ? asked >= DAY_MS && since(await agentsAt(sql, id2)) >= DAY_MS : asked >= ASK_AGAIN_MS || !await pending(sql, id2, now)) wanted.push(id2);
  }
  if (wanted.length === 0) return;
  const to = own ? waker.name : (await findKitAgent(sql, waker.name))?.name;
  if (!to) return fail("Primero tu Grok Bot tiene que presentarse en Hermes, en \xABConectar tus IAs\xBB.");
  const looking = (await Promise.all(all.map((id2) => pending(sql, id2, now)))).some(Boolean);
  const id = `lista-${now.getTime()}`;
  const text = askText(wanted, own, since(await agentsAt(sql, "grok")) > LATE_MS);
  const sent = own ? await postAddressedWebhook(waker.config, { type: "talk", from: "Hermes", to, id, title: "Actualiz\xE1 los agentes", text, created_at: now.toISOString() }) : await wake(store, { agent: to, subject: `talk:${id}`, why: text }, { now });
  if (sent?.status === 208 && !looking) return fail("Tu Grok Bot ya est\xE1 atendiendo un aviso de Hermes. Prob\xE1 en unos minutos.");
  if (!sent?.ok) return fail("El aviso a tu Grok Bot no sali\xF3. Prob\xE1 de nuevo en un momento.");
  for (const row of wanted) await saveSetting(sql, key("asked", row), now.toISOString(), now);
}
async function receiveFound(store, platform, found, whole, now = /* @__PURE__ */ new Date()) {
  const { sql } = store;
  const agents = await notHidden(sql, platform, found);
  const done = agents.length ? await introduce(store, platform, agents, "conector", now, false) : { added: [], updated: [], already: [] };
  const removed = [];
  if (whole) {
    const before = JSON.parse(await setting(sql, key("seen", platform)) ?? "[]");
    const here = found.map((row) => normalizeBotName(row.name));
    const gone = before.filter((name) => !here.includes(name));
    const half = gone.length > 0 && gone.length * 2 > before.length;
    if (!half) {
      for (const row of await listKitAgents(sql)) {
        if (row.platform !== platform || row.main || !gone.includes(normalizeBotName(row.name))) continue;
        await sql.run("DELETE FROM kit_agents WHERE agent_key = ?", [normalizeBotName(row.name)]);
        removed.push(row.name);
      }
    }
    await saveSetting(sql, key("seen", platform), JSON.stringify(half ? [.../* @__PURE__ */ new Set([...before, ...here])] : here), now);
  }
  await arrived(sql, platform, done.added, removed, now);
  return { ...done, removed };
}
const FOUND = z.object({
  name: z.string().trim().min(1).max(120),
  about: z.string().trim().max(2e3).optional(),
  shape: z.string().trim().max(30).optional(),
  color: z.string().trim().max(30).optional()
});
function answer(value) {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value) }] };
}
function refuse(name, error) {
  if (!(error instanceof BoardError)) console.error(`[talk-ai] ${name} failed`, error);
  return { isError: true, content: [{ type: "text", text: error instanceof BoardError ? error.message : "internal error" }] };
}
function registerFoundAgents(server, store, address) {
  const platforms = address ? ["claude", "chatgpt", "gemini", "grok"] : ["claude", "chatgpt", "gemini"];
  server.registerTool(
    "found_agents",
    {
      title: "These are the agents I saw in that AI",
      description: `Only for the agent that wakes the others, when Hermes asked it to look for ${ownerName()}'s agents: after opening the list of Projects, GPTs or Gems of one AI in the browser, pass the exact name of each one, and its description if it shows one. One call per AI; an empty list if there are none. whole is true only when you saw that list to the end: then the ones that are no longer there leave Hermes. Only what you saw: make nothing up. ${address ? "For your own Grok Bot agents, platform grok, with their shape and color. If the answer brings still_wanted, do those too." : "For your own Grok Bot agents use the sync."}`,
      inputSchema: { platform: z.enum(platforms), agents: z.array(FOUND).max(LIST_MAX), whole: z.boolean().optional() },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => {
      try {
        const now = /* @__PURE__ */ new Date();
        const platform = args.platform;
        let done;
        if (platform !== "grok") done = await receiveFound(store, platform, args.agents, args.whole === true, now);
        else if (args.whole === true) done = await receiveList(store, args.agents, { now });
        else {
          const made = await introduce(store, "grok", await notHidden(store.sql, "grok", args.agents), "conector", now, false);
          done = { ...made, removed: [] };
          await arrived(store.sql, "grok", made.added, [], now);
        }
        const left = [];
        if (address) {
          for (const id of await mine(store, false)) if (await pending(store.sql, id, now)) left.push(id);
        }
        return answer({ summary: `${args.agents.length} agente(s) vistos, ${done.added.length} nuevo(s) en Hermes.`, ...done, ...left.length ? { still_wanted: askText(left, false, false) } : {} });
      } catch (error) {
        return refuse("found_agents", error);
      }
    }
  );
  if (!address) return;
  server.registerTool(
    "agents_program",
    {
      title: "The program that keeps your agents up to date",
      description: `Only for ${ownerName()}'s Grok Bot, when Hermes asks for it: gives you a small program for your computer that sends Hermes the list of your Grok Bot agents every ten minutes. Its address is a key: never show it or pass it on.`,
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async () => answer(syncMessage(address))
  );
}
async function notHidden(sql, platform, agents) {
  const rows = await sql.all("SELECT name FROM kit_settings WHERE name LIKE ?", [`${hiddenKey(platform, "")}%`]);
  const hidden = new Set(rows.map((row) => row.name));
  return agents.filter((row) => !hidden.has(hiddenKey(platform, String(row.name ?? ""))));
}
function syncMessage(address) {
  return [
    "Quiero que los agentes que cree en Grok Bot aparezcan solos en Hermes, mi panel. En tu computadora, cada agente tiene una carpeta con un profile.json. Guard\xE1 este programa como hermes-agentes.py en tu carpeta personal y dejalo corriendo; que tambi\xE9n arranque si tu computadora se reinicia. Solo lee nombre, figura, color, descripci\xF3n y rutinas, y los manda a mi Hermes cada 10 minutos:",
    "```python",
    "import glob, json, time, urllib.request",
    `HERMES = "${address}"`,
    "while True:",
    "    try:",
    "        bots = []",
    '        for path in sorted(glob.glob("/home/box/agent-data/agents/*/profile.json")):',
    '            p = json.load(open(path, encoding="utf-8"))',
    '            bots.append({"name": p.get("name"), "shape": p.get("avatarShape") or p.get("shape"), "color": p.get("avatarColor") or p.get("color"), "about": p.get("about") or p.get("description"), "routines": p.get("routines")})',
    '        data = json.dumps({"bots": [b for b in bots if b["name"]]}).encode()',
    '        call = urllib.request.Request(HERMES, data, {"content-type": "application/json", "user-agent": "hermes-agentes"})',
    "        print(urllib.request.urlopen(call, timeout=60).read().decode(), flush=True)",
    "    except Exception as error:",
    '        print("No sali\xF3:", type(error).__name__, flush=True)',
    "    time.sleep(600)",
    "```",
    "La direcci\xF3n de ese programa es una llave: no la muestres ni la compartas. Si tus agentes est\xE1n en otra carpeta, correg\xED la ruta. Si no pod\xE9s dejar un programa corriendo, dec\xEDmelo, y cada vez que yo cree, cambie o borre un agente mand\xE1 la lista completa con introduce_team. Contame en una l\xEDnea cu\xE1ntos agentes mand\xF3."
  ].join("\n");
}
export {
  LIST_MAX,
  agentLists,
  askLists,
  noteIntroduced,
  receiveFound,
  receiveList,
  registerFoundAgents,
  syncMessage
};
