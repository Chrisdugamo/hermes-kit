import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const EMPTY = { owner: "", handsOff: [], consultOnly: [], workdirs: [], chat: [], front: [], news: "", dot: { about: "", not: "", answers: "", schedule: "", notes: [] }, roles: {} };
const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "perfil.json");
let read = null;
function perfil() {
  const path = process.env.HERMES_PERFIL?.trim() || FILE;
  if (read?.path === path) return read.perfil;
  let found = {};
  try {
    found = JSON.parse(readFileSync(path, "utf8"));
  } catch {
  }
  read = { path, perfil: { ...EMPTY, ...found, dot: { ...EMPTY.dot, ...found.dot } } };
  return read.perfil;
}
const OWNER_MAX = 40;
let owner = null;
function ownerSet() {
  return owner?.name || perfil().owner;
}
function ownerName() {
  return ownerSet() || "el due\xF1o";
}
async function loadOwner(sql, now = Date.now()) {
  if (!owner || now - owner.at > 3e4) {
    const row = await sql.one("SELECT value FROM kit_settings WHERE name = 'owner'", []);
    owner = { name: row?.value ?? "", at: now };
  }
  return ownerSet();
}
async function saveOwner(sql, name, now = /* @__PURE__ */ new Date()) {
  await saveSetting(sql, "owner", name, now);
  owner = { name, at: now.getTime() };
}
function forgetOwner() {
  owner = null;
}
async function saveSetting(sql, name, value, now = /* @__PURE__ */ new Date()) {
  await sql.run("DELETE FROM kit_settings WHERE name = ?", [name]);
  await sql.run("INSERT INTO kit_settings (name, value, updated_at) VALUES (?, ?, ?)", [name, value, now.toISOString()]);
}
function personal(text) {
  const name = ownerName();
  return name === "Owner" ? text : text.replace(/\bOwner\b/gu, name);
}
function listOf(names, last) {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${last} ${names[names.length - 1]}`;
}
function untouchable() {
  return [...perfil().handsOff, ...perfil().consultOnly];
}
function personalize(mcp, options = {}) {
  if (ownerName() === "Owner" && !options.whoAmI) return mcp;
  const inner = mcp.server;
  if (inner._instructions) {
    inner._instructions = personal(inner._instructions);
    if (ownerName() !== "Owner") inner._instructions += `
In the names of tools and fields, "owner" stands for ${ownerName()}, the owner of this board.`;
  }
  const list = inner._requestHandlers.get("tools/list");
  if (list) {
    inner._requestHandlers.set("tools/list", async (request, extra) => {
      const result = await list(request, extra);
      return {
        ...result,
        tools: result.tools.map((tool) => {
          const schema = JSON.parse(personal(JSON.stringify(tool.inputSchema)));
          if (options.whoAmI) schema.properties = { ...schema.properties, soy: { type: "string", maxLength: 120, description: options.whoAmI } };
          return { ...tool, title: tool.title && personal(tool.title), description: tool.description && personal(tool.description), inputSchema: schema };
        })
      };
    });
  }
  return mcp;
}
export {
  OWNER_MAX,
  forgetOwner,
  listOf,
  loadOwner,
  ownerName,
  ownerSet,
  perfil,
  personal,
  personalize,
  saveOwner,
  saveSetting,
  untouchable
};
