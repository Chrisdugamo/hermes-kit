import { createHmac, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { BoardError } from "./errors.js";
const DELIVERY = "/socio/entrega";
const ACCEPT = "/socio/aceptar";
const FILE_DELIVERY = "/socio/archivo";
const WINDOW_S = 5 * 60;
const ANSWER_MAX = 64 * 1024;
function localTest(env) {
  return env.HERMES_SOCIOS_LOCAL === "1" && !env.VERCEL;
}
const INSIDE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4]]) INSIDE.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96]]) INSIDE.addSubnet(net, bits, "ipv6");
function insideAddress(ip) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/iu.exec(ip)?.[1];
  if (mapped) return INSIDE.check(mapped, "ipv4");
  const kind = isIP(ip);
  return kind === 0 || INSIDE.check(ip, kind === 6 ? "ipv6" : "ipv4");
}
function partnerOrigin(raw, env = process.env) {
  let url;
  try {
    url = new URL(String(raw ?? "").trim());
  } catch {
    throw new BoardError("invalid_input", "Ese enlace no es v\xE1lido: copialo completo.");
  }
  const host = url.hostname.toLowerCase();
  if (localTest(env) && url.protocol === "http:" && (host === "127.0.0.1" || host === "localhost")) return url.origin;
  const inside = !host.includes(".") || /\.(local|internal|localhost|home|lan)\.?$/u.test(host) || /^[\d.]+$/u.test(host) || host.includes(":");
  if (url.protocol !== "https:" || inside || url.username || url.password || url.port) throw new BoardError("invalid_input", "Ese enlace no es de un Hermes publicado: tiene que empezar con https://.");
  return url.origin;
}
async function mustBeOutside(origin, env) {
  if (localTest(env)) return;
  const found = await lookup(new URL(origin).hostname, { all: true });
  if (found.length === 0 || found.some((row) => insideAddress(row.address))) throw new Error("inside address");
}
function sign(key, stamp, body) {
  return createHmac("sha256", key).update(`hermes-socio.${stamp}.${body}`).digest("hex");
}
function signatureFits(key, stamp, body, given, now = /* @__PURE__ */ new Date()) {
  const at = Number(stamp);
  if (!Number.isInteger(at) || Math.abs(now.getTime() / 1e3 - at) > WINDOW_S) return false;
  const good = Buffer.from(sign(key, at, body));
  const said = Buffer.from(String(given ?? ""));
  return good.length === said.length && timingSafeEqual(good, said);
}
async function readSome(response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const parts = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > ANSWER_MAX) {
      await reader.cancel();
      return "";
    }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}
async function callPartner(origin, path, body, seal, options = {}) {
  const text = JSON.stringify(body);
  return partnerFetch(origin, path, { body: text, signed: text, type: "application/json" }, seal, options);
}
async function partnerFetch(origin, path, parcel, seal, options = {}) {
  const stamp = Math.trunc((options.now ?? /* @__PURE__ */ new Date()).getTime() / 1e3);
  try {
    await mustBeOutside(origin, options.env ?? process.env);
    const response = await (options.fetchImpl ?? fetch)(`${origin}${path}`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(options.timeoutMs ?? 15e3),
      headers: {
        "content-type": parcel.type,
        ...parcel.extra,
        ...seal ? { "x-hermes-enlace": seal.link, "x-hermes-hora": String(stamp), "x-hermes-firma": sign(seal.key, stamp, parcel.signed) } : {}
      },
      body: typeof parcel.body === "string" ? parcel.body : new Uint8Array(parcel.body)
    });
    let found = null;
    try {
      found = JSON.parse(await readSome(response));
    } catch {
      found = null;
    }
    const said = found && typeof found === "object" && !Array.isArray(found) ? found : {};
    return { ok: response.ok && said.ok === true, status: response.status, body: said };
  } catch (error) {
    console.error(`[talk-ai] a partner's Hermes did not answer: ${error instanceof Error ? error.name : "error"}`);
    return { ok: false, status: 0, body: {} };
  }
}
export {
  ACCEPT,
  DELIVERY,
  FILE_DELIVERY,
  callPartner,
  insideAddress,
  partnerFetch,
  partnerOrigin,
  sign,
  signatureFits
};
