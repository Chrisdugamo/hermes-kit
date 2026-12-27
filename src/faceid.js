import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { ownerName } from "./perfil.js";
const SESSION_COOKIE = "talk_ai_faceid";
const CHALLENGE_COOKIE = "talk_ai_faceid_challenge";
const COSTA_RICA_OFFSET_MS = 6 * 60 * 6e4;
const CHALLENGE_TTL_MS = 5 * 6e4;
const PASS_IDLE_MS = 5 * 6e4;
const ENABLED_CACHE_MS = 1e4;
const USER_ID = new TextEncoder().encode("talk-ai-panel");
function faceIdSite(origin) {
  const url = new URL(origin);
  return { origin: url.origin, rpID: url.hostname, secure: url.protocol === "https:" };
}
const secrets = /* @__PURE__ */ new WeakMap();
const enabled = /* @__PURE__ */ new WeakMap();
async function secretOf(sql) {
  const known = secrets.get(sql);
  if (known) return known;
  await sql.run("INSERT INTO panel_secrets (name, value) VALUES ('faceid', ?) ON CONFLICT (name) DO NOTHING", [
    randomBytes(32).toString("base64url")
  ]);
  const row = await sql.one("SELECT value FROM panel_secrets WHERE name = 'faceid'");
  if (!row) throw new Error("The Face ID key is missing from panel_secrets.");
  secrets.set(sql, row.value);
  return row.value;
}
function sign(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}
function sameText(given, expected) {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function cookie(name, value, maxAgeSeconds, secure) {
  return `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}
function endOfDayCostaRica(now) {
  const local = new Date(now - COSTA_RICA_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) + COSTA_RICA_OFFSET_MS;
}
const PASS = "pass-5m";
async function passCookie(sql, site, now) {
  const until = String(Math.min(now + PASS_IDLE_MS, endOfDayCostaRica(now)));
  const value = `${until}.${sign(await secretOf(sql), `${PASS}|${until}`)}`;
  return cookie(SESSION_COOKIE, value, Math.ceil((Number(until) - now) / 1e3), site.secure);
}
async function hasPass(sql, value, now = Date.now()) {
  if (!value) return false;
  const [until, mac, extra] = value.split(".");
  if (extra !== void 0 || !until || !mac || !/^\d{13}$/u.test(until) || Number(until) <= now) return false;
  return sameText(mac, sign(await secretOf(sql), `${PASS}|${until}`));
}
async function faceIdOn(sql, now = Date.now()) {
  const cached = enabled.get(sql);
  if (cached && now - cached.at < ENABLED_CACHE_MS) return cached.on;
  const row = await sql.one("SELECT COUNT(*) AS n FROM panel_passkeys");
  const on = Number(row?.n ?? 0) > 0;
  enabled.set(sql, { on, at: now });
  return on;
}
function challengeCookie(secret, kind, challenge, site, now) {
  const payload = `${kind}.${challenge}.${now + CHALLENGE_TTL_MS}`;
  return cookie(CHALLENGE_COOKIE, `${payload}.${sign(secret, `challenge|${payload}`)}`, CHALLENGE_TTL_MS / 1e3, site.secure);
}
function readChallenge(secret, value, kind, now) {
  const parts = (value ?? "").split(".");
  if (parts.length !== 4) return null;
  const [given, challenge, until, mac] = parts;
  if (given !== kind || !challenge || !(Number(until) > now)) return null;
  return sameText(mac, sign(secret, `challenge|${given}.${challenge}.${until}`)) ? challenge : null;
}
function clearChallenge(site) {
  return cookie(CHALLENGE_COOKIE, "", 0, site.secure);
}
async function passkeys(sql) {
  return sql.all(
    "SELECT id, public_key, counter, transports, device, created_at, last_used_at FROM panel_passkeys ORDER BY created_at ASC"
  );
}
function transportsOf(row) {
  try {
    const list = JSON.parse(row.transports);
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}
const NEED_PASS = "Para sumar Face ID en este aparato, entr\xE1 primero con Face ID desde uno que ya lo tenga.";
const EXPIRED = "La verificaci\xF3n venci\xF3. Toc\xE1 el bot\xF3n otra vez.";
async function keepPass(sql, site, pass, now = Date.now()) {
  if (!await faceIdOn(sql, now)) return { status: 200, body: { on: false } };
  if (!await hasPass(sql, pass, now)) return { status: 401, body: { error: "faceid_required", message: "Entr\xE1 con Face ID." } };
  return { status: 200, body: { on: true }, cookies: [await passCookie(sql, site, now)] };
}
function dropPass(site) {
  return cookie(SESSION_COOKIE, "", 0, site.secure);
}
async function faceIdStatus(sql, pass, now = Date.now()) {
  const rows = await passkeys(sql);
  return {
    status: 200,
    body: {
      on: rows.length > 0,
      signed_in: await hasPass(sql, pass, now),
      devices: rows.map((row) => ({ device: row.device || "Aparato", added: row.created_at, last_used: row.last_used_at }))
    }
  };
}
async function addOptions(sql, site, pass, now = Date.now()) {
  const rows = await passkeys(sql);
  if (rows.length > 0 && !await hasPass(sql, pass, now)) return { status: 403, body: { error: "faceid_required", message: NEED_PASS } };
  const options = await generateRegistrationOptions({
    rpName: "Hermes",
    rpID: site.rpID,
    userName: `${ownerName()}`,
    userDisplayName: `${ownerName()}`,
    userID: USER_ID,
    attestationType: "none",
    excludeCredentials: rows.map((row) => ({ id: row.id, transports: transportsOf(row) })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" }
  });
  return { status: 200, body: options, cookies: [challengeCookie(await secretOf(sql), "add", options.challenge, site, now)] };
}
async function addVerify(sql, site, cookies, body, now = Date.now()) {
  const challenge = readChallenge(await secretOf(sql), cookies.challenge, "add", now);
  if (!challenge) return { status: 400, body: { error: "expired", message: EXPIRED }, cookies: [clearChallenge(site)] };
  const input = body ?? {};
  let verified;
  try {
    verified = await verifyRegistrationResponse({
      response: input.response,
      expectedChallenge: challenge,
      expectedOrigin: site.origin,
      expectedRPID: site.rpID,
      requireUserVerification: true
    });
  } catch {
    verified = null;
  }
  if (!verified?.verified) return { status: 400, body: { error: "not_verified", message: "Face ID no se pudo comprobar. Prob\xE1 de nuevo." }, cookies: [clearChallenge(site)] };
  const existing = await sql.one("SELECT COUNT(*) AS n FROM panel_passkeys");
  if (Number(existing?.n ?? 0) > 0 && !await hasPass(sql, cookies.pass, now)) {
    return { status: 403, body: { error: "faceid_required", message: NEED_PASS }, cookies: [clearChallenge(site)] };
  }
  const { credential } = verified.registrationInfo;
  const device = typeof input.device === "string" ? input.device.trim().slice(0, 80) : "";
  await sql.run(
    `INSERT INTO panel_passkeys (id, public_key, counter, transports, device, created_at, last_used_at)
     VALUES (@id, @publicKey, @counter, @transports, @device, @at, @at)
     ON CONFLICT (id) DO UPDATE SET public_key = excluded.public_key, counter = excluded.counter, transports = excluded.transports, last_used_at = excluded.last_used_at`,
    {
      id: credential.id,
      publicKey: isoBase64URL.fromBuffer(credential.publicKey),
      counter: credential.counter,
      transports: JSON.stringify(credential.transports ?? []),
      device,
      at: new Date(now).toISOString()
    }
  );
  enabled.delete(sql);
  return { status: 200, body: { ok: true }, cookies: [await passCookie(sql, site, now), clearChallenge(site)] };
}
async function enterOptions(sql, site, now = Date.now()) {
  const rows = await passkeys(sql);
  if (rows.length === 0) return { status: 409, body: { error: "faceid_off", message: "Face ID todav\xEDa no est\xE1 activado." } };
  const options = await generateAuthenticationOptions({
    rpID: site.rpID,
    allowCredentials: rows.map((row) => ({ id: row.id, transports: transportsOf(row) })),
    userVerification: "required"
  });
  return { status: 200, body: options, cookies: [challengeCookie(await secretOf(sql), "enter", options.challenge, site, now)] };
}
async function enterVerify(sql, site, cookies, body, now = Date.now()) {
  const challenge = readChallenge(await secretOf(sql), cookies.challenge, "enter", now);
  if (!challenge) return { status: 400, body: { error: "expired", message: EXPIRED }, cookies: [clearChallenge(site)] };
  const response = (body ?? {}).response;
  const row = typeof response?.id === "string" ? (await passkeys(sql)).find((item) => item.id === response.id) : void 0;
  if (!response || !row) {
    return { status: 400, body: { error: "unknown_passkey", message: "Ese Face ID no est\xE1 registrado en Hermes." }, cookies: [clearChallenge(site)] };
  }
  let verified;
  try {
    verified = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: site.origin,
      expectedRPID: site.rpID,
      credential: { id: row.id, publicKey: isoBase64URL.toBuffer(row.public_key), counter: Number(row.counter), transports: transportsOf(row) },
      requireUserVerification: true
    });
  } catch {
    verified = null;
  }
  if (!verified?.verified) return { status: 400, body: { error: "not_verified", message: "Face ID no se pudo comprobar. Prob\xE1 de nuevo." }, cookies: [clearChallenge(site)] };
  await sql.run("UPDATE panel_passkeys SET counter = @counter, last_used_at = @at WHERE id = @id", {
    id: row.id,
    counter: verified.authenticationInfo.newCounter,
    at: new Date(now).toISOString()
  });
  return { status: 200, body: { ok: true }, cookies: [await passCookie(sql, site, now), clearChallenge(site)] };
}
async function resetFaceId(sql) {
  const rows = await passkeys(sql);
  await sql.run("DELETE FROM panel_passkeys");
  await sql.run("DELETE FROM panel_secrets WHERE name = 'faceid'");
  secrets.delete(sql);
  enabled.delete(sql);
  return rows.length;
}
async function listPasskeys(sql) {
  return (await passkeys(sql)).map((row) => ({ device: row.device || "Aparato", added: row.created_at, last_used: row.last_used_at }));
}
export {
  CHALLENGE_COOKIE,
  COSTA_RICA_OFFSET_MS,
  PASS_IDLE_MS,
  SESSION_COOKIE,
  addOptions,
  addVerify,
  dropPass,
  endOfDayCostaRica,
  enterOptions,
  enterVerify,
  faceIdOn,
  faceIdSite,
  faceIdStatus,
  hasPass,
  keepPass,
  listPasskeys,
  resetFaceId
};
