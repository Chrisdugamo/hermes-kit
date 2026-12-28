import { createHash } from "node:crypto";
import { currentBots, decorateBot } from "./bots.js";
import { getPhoto, postFile } from "./business-files.js";
import { readPicture } from "./kit.js";
const LOOKS_MAX = 40;
const WANT_MAX = 10;
const PHOTO = /^[a-f0-9]{24}$/u;
function cleanLooks(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(
    Object.entries(raw).slice(0, LOOKS_MAX).flatMap(([name, value]) => {
      const said = value && typeof value === "object" ? value : {};
      const bot = name.length <= 120 ? decorateBot({ name, shape: String(said.shape ?? ""), color: String(said.color ?? "") }) : null;
      return bot ? [[name, { shape: bot.shape, color: bot.color, ...PHOTO.test(String(said.photo ?? "")) ? { photo: String(said.photo) } : {} }]] : [];
    })
  );
}
function looksIn(raw) {
  try {
    const found = JSON.parse(raw || "{}");
    return found && typeof found === "object" && !Array.isArray(found) ? found : {};
  } catch {
    return {};
  }
}
const mergeLooks = (raw, news) => {
  const before = looksIn(raw);
  const kept = { ...before, ...news };
  const names = Object.keys(kept);
  if (names.length <= 200) return JSON.stringify(kept);
  return JSON.stringify(Object.fromEntries([...Object.entries(before).filter(([name]) => !(name in news)), ...Object.entries(news)].slice(-200)));
};
const print = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 24);
async function ownLooks(store, agents) {
  if (agents.length === 0) return {};
  const bots = await currentBots(store.sql);
  const found = [];
  for (const name of agents) {
    const bot = bots.find((row) => row.name === name);
    if (!bot) continue;
    const picture = bot.picture ? await readPicture(store, name) : null;
    found.push([name, { shape: bot.shape, color: bot.color, ...picture ? { photo: print(picture.bytes) } : {} }]);
  }
  return Object.fromEntries(found);
}
function photosIn(said) {
  const roster = Array.isArray(said.roster) ? said.roster.slice(0, 20).map((row) => row?.looks) : [];
  return [...new Set([said.looks, said.looks_in, ...roster].flatMap((raw) => Object.values(cleanLooks(raw)).flatMap((look) => look.photo ?? [])))];
}
async function wanted(sql, partner, said) {
  const missing = [];
  for (const photo of photosIn(said)) if (!await getPhoto(sql, partner, photo)) missing.push(photo);
  return missing.slice(0, WANT_MAX);
}
async function sendPhotos(store, partner, sent, raw, options) {
  if (!Array.isArray(raw) || raw.length === 0) return;
  const asked = photosIn(sent).filter((photo) => raw.includes(photo)).slice(0, WANT_MAX);
  if (asked.length === 0) return;
  const mine = /* @__PURE__ */ new Map();
  for (const bot of await currentBots(store.sql)) {
    const picture = bot.picture ? await readPicture(store, bot.name) : null;
    if (picture) mine.set(print(picture.bytes), picture.bytes);
  }
  for (const photo of asked) {
    const held = mine.has(photo) ? null : await store.sql.one("SELECT file_id FROM biz_files WHERE rid = ? AND look = 1", [photo]);
    await postFile(store, partner, { rid: photo, name: "avatar", look: true, ...mine.has(photo) ? { bytes: mine.get(photo) } : { id: held?.file_id ?? "" } }, options);
  }
}
async function drawn(sql, partner, looks) {
  const found = [];
  for (const [name, { shape, color, photo }] of Object.entries(looks)) {
    const id = photo ? await getPhoto(sql, partner, photo) : null;
    found.push([name, { shape, color, ...id ? { picture: `/api/chat/files/${id}` } : {} }]);
  }
  return Object.fromEntries(found);
}
export {
  cleanLooks,
  drawn,
  looksIn,
  mergeLooks,
  ownLooks,
  sendPhotos,
  wanted
};
