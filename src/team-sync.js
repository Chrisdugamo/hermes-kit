import { createHash } from "node:crypto";
import { z } from "zod";
import { findKitAgent } from "./agent-notify.js";
import { botsSyncedAt, listKitAgents, normalizeBotName } from "./bots.js";
import { shareNew } from "./business.js";
import { postAddressedWebhook } from "./chat-webhook.js";
import { loadWaker, wake } from "./despertar.js";
import { BoardError } from "./errors.js";
import { connectedPlatforms, hiddenKey, introduce } from "./kit.js";
import { ownerName, saveSetting } from "./perfil.js";
const LIST_AT = "grok_list_at";
const LIST_PRINT = "grok_list_print";
const ASKED_AT = "grok_list_asked";
const LOOKED_AT = "agents_looked_at";
const DAY_MS = 24 * 60 * 6e4;
const ASK_AGAIN_MS = 2 * 6e4;
const LIST_MAX = 60;
async function setting(sql, name) {
  return (await sql.one("SELECT value FROM kit_settings WHERE name = ?", [name]))?.value ?? null;
}
async function grokList(sql) {
  const [sent, synced, asked] = [await setting(sql, LIST_AT), await botsSyncedAt(sql), await setting(sql, ASKED_AT)];
  return { at: [sent, synced].filter((row) => Boolean(row)).sort().at(-1) ?? null, looked: await setting(sql, LOOKED_AT), asked, can: await loadWaker(sql) !== null };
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
  if (added.length) await shareNew(store, options);
  return { added, removed, total: agents.length };
}
const WHERE = {
  claude: "Claude: sus Proyectos, en claude.ai/projects",
  chatgpt: "ChatGPT: sus Proyectos (en la barra de la izquierda) y los GPT que cre\xF3, en chatgpt.com/gpts/mine",
  gemini: "Gemini: sus Gems, en gemini.google.com/gems/view"
};
async function othersOf(store, own) {
  const all = ["claude", "chatgpt", "gemini"];
  const live = await connectedPlatforms(store);
  return all.filter((id) => own || live.has(id));
}
async function askList(store, quiet = false, now = /* @__PURE__ */ new Date()) {
  const list = await grokList(store.sql);
  const since = (at) => at ? now.getTime() - Date.parse(at) : Infinity;
  const waker = await loadWaker(store.sql);
  if (!waker) {
    if (quiet) return list;
    throw new BoardError("invalid_input", "Todav\xEDa no hay qui\xE9n mire tus otras IAs. Conect\xE1 tu Grok Bot en \xABConectar tus IAs\xBB, en \xABQue trabajen solas\xBB.");
  }
  const own = !waker.pasted;
  const others = await othersOf(store, own);
  const fresh = since(list.at) < DAY_MS && (others.length === 0 || since(list.looked) < DAY_MS);
  if (since(list.asked) < (quiet ? DAY_MS : ASK_AGAIN_MS) || quiet && fresh) return list;
  const to = own ? waker.name : (await findKitAgent(store.sql, waker.name))?.name;
  if (!to) {
    if (quiet) return list;
    throw new BoardError("invalid_input", "Primero tu Grok Bot tiene que presentarse en Hermes, en \xABConectar tus IAs\xBB.");
  }
  const id = `lista-${now.getTime()}`;
  const text = [
    `${ownerName()} quiere ver en Hermes a todos sus agentes, tambi\xE9n los nuevos.`,
    `Los de Grok Bot: ${own ? "mand\xE1 la lista completa con POST /api/bots/sync (con about y routines) y fijate que el programa que la manda cada 10 minutos siga corriendo." : "mandalos con introduce_team, todos, cada uno con su nombre exacto, su figura (shape) y su color."}`,
    ...others.length ? [
      `Los de sus otras IAs: abr\xED en el navegador de tu computadora ${others.map((row) => WHERE[row]).join("; ")}. Por cada una llam\xE1 a found_agents del conector Hermes con el nombre exacto de cada agente y su descripci\xF3n si la tiene. Solo mir\xE1: no cambies ni borres nada all\xE1. Si no tiene ninguno, mand\xE1 la lista vac\xEDa. Si una no abre, segu\xED con las dem\xE1s.`
    ] : []
  ].join("\n");
  const sent = own ? await postAddressedWebhook(waker.config, { type: "talk", from: "Hermes", to, id, title: "Busc\xE1 todos los agentes nuevos", text, created_at: now.toISOString() }) : await wake(store, { agent: to, subject: `talk:${id}`, why: text }, { now });
  if (sent?.status === 208 || !sent?.ok) {
    if (quiet) return list;
    throw new BoardError("invalid_input", sent?.status === 208 ? "Tu Grok Bot ya est\xE1 atendiendo un aviso de Hermes. Prob\xE1 en unos minutos." : "El aviso a tu Grok Bot no sali\xF3. Prob\xE1 de nuevo en un momento.");
  }
  await saveSetting(store.sql, ASKED_AT, now.toISOString(), now);
  return { ...list, asked: now.toISOString() };
}
const FOUND = z.object({ name: z.string().trim().min(1).max(120), about: z.string().trim().max(2e3).optional() });
function registerFoundAgents(server, store) {
  server.registerTool(
    "found_agents",
    {
      title: "These are the agents I saw in that AI",
      description: `Only for the agent that wakes the others, when Hermes asked it to look for ${ownerName()}'s agents: after opening the list of Projects, GPTs or Gems of one AI in the browser, pass the exact name of each one, and its description if it shows one. One call per AI; an empty list if there are none. Only what you saw: make nothing up. For your own Grok Bot agents use introduce_team or the sync.`,
      inputSchema: { platform: z.enum(["claude", "chatgpt", "gemini"]), agents: z.array(FOUND).max(LIST_MAX) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    async (args) => {
      try {
        const now = /* @__PURE__ */ new Date();
        const agents = await notHidden(store.sql, args.platform, args.agents);
        const done = agents.length ? await introduce(store, args.platform, agents, "conector", now, false) : { added: [], updated: [], already: [] };
        await saveSetting(store.sql, LOOKED_AT, now.toISOString(), now);
        return { content: [{ type: "text", text: JSON.stringify({ summary: `${args.agents.length} agente(s) vistos, ${done.added.length} nuevo(s) en Hermes.`, ...done }) }] };
      } catch (error) {
        if (!(error instanceof BoardError)) console.error("[talk-ai] found_agents failed", error);
        return { isError: true, content: [{ type: "text", text: error instanceof BoardError ? error.message : "internal error" }] };
      }
    }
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
  askList,
  grokList,
  receiveList,
  registerFoundAgents,
  syncMessage
};
