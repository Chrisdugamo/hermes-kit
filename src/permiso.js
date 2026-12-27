import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
const DOOR = "/gemini";
const RESOURCE = `${DOOR}/mcp`;
const RESOURCE_META = `/.well-known/oauth-protected-resource${RESOURCE}`;
const SERVER_META = [`/.well-known/oauth-authorization-server${DOOR}`, `${DOOR}/.well-known/oauth-authorization-server`];
const MINUTE = 6e4;
const DAY = 24 * 60 * MINUTE;
const CODE_MS = 5 * MINUTE;
const TICKET_MS = 15 * MINUTE;
const ACCESS_MS = 60 * MINUTE;
const REFRESH_MS = 180 * DAY;
const CLIENT_MS = DAY;
const CLIENTS_MAX = 200;
const URIS_MAX = 16;
const URI_LENGTH = 2048;
const RELAY = /^https:\/\/oauth-redirect(?:-sandbox|-test)?\.googleusercontent\.com\/[ra]\/[^\s#\\]+$/u;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const fresh = () => randomBytes(32).toString("base64url");
const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };
function same(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function note(what) {
  console.log(`[hermes] permiso de Gemini: ${what}`);
}
function fail(status, error, why) {
  note(`${error} (${why})`);
  return { status, body: { error, error_description: why }, headers: NO_STORE };
}
function metadata(pathname, origin) {
  if (pathname === RESOURCE_META) {
    return { resource: `${origin}${RESOURCE}`, resource_name: "Hermes", authorization_servers: [`${origin}${DOOR}`], bearer_methods_supported: ["header"] };
  }
  if (!SERVER_META.includes(pathname)) return null;
  return {
    issuer: `${origin}${DOOR}`,
    authorization_endpoint: `${origin}${DOOR}/oauth/authorize`,
    token_endpoint: `${origin}${DOOR}/oauth/token`,
    registration_endpoint: `${origin}${DOOR}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic", "none"]
  };
}
function challenge(origin, tried) {
  return `Bearer ${tried ? 'error="invalid_token", ' : ""}resource_metadata="${origin}${RESOURCE_META}"`;
}
async function put(sql, kind, id, clientId, nonce, data, until) {
  await sql.run("INSERT INTO door_grants (id_hash, kind, client_id, nonce, data, expires_at) VALUES (?, ?, ?, ?, ?, ?)", [
    hash(id),
    kind,
    clientId,
    nonce,
    JSON.stringify(data),
    new Date(until).toISOString()
  ]);
}
async function find(sql, kind, id, now) {
  const row = await sql.one("SELECT * FROM door_grants WHERE id_hash = ? AND kind = ?", [hash(id), kind]);
  return row && Date.parse(row.expires_at) > now ? row : null;
}
async function clientOf(sql, id, now) {
  const row = id ? await find(sql, "client", id, now) : null;
  return row ? JSON.parse(row.data) : null;
}
async function forgetDoor(sql) {
  await sql.run("DELETE FROM door_grants", []);
}
async function register(sql, raw, now = Date.now()) {
  const body = raw && typeof raw === "object" ? raw : {};
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
  if (uris.length === 0 || uris.length > URIS_MAX) return fail(400, "invalid_redirect_uri", `${uris.length} redirect_uris`);
  if (!uris.every((uri) => typeof uri === "string" && uri.length <= URI_LENGTH && RELAY.test(uri))) {
    return fail(400, "invalid_redirect_uri", "only the Gemini app can connect here");
  }
  const method = body.token_endpoint_auth_method ?? "client_secret_basic";
  if (method !== "none" && method !== "client_secret_post" && method !== "client_secret_basic") return fail(400, "invalid_client_metadata", "token_endpoint_auth_method");
  await sql.run("DELETE FROM door_grants WHERE expires_at < ?", [new Date(now).toISOString()]);
  const many = await sql.one("SELECT COUNT(*) AS n FROM door_grants WHERE kind = 'client'", []);
  if (Number(many?.n ?? 0) >= CLIENTS_MAX) return fail(429, "temporarily_unavailable", "too many registrations today");
  const id = `gemini-${randomBytes(16).toString("base64url")}`;
  const own = method === "none" ? null : fresh();
  const data = { uris, method, proof: own ? hash(own) : null };
  await put(sql, "client", id, id, "", data, now + CLIENT_MS);
  note(`se registr\xF3, ${uris.length} direcciones, ${method}`);
  return {
    status: 201,
    headers: NO_STORE,
    body: {
      client_id: id,
      client_id_issued_at: Math.floor(now / 1e3),
      ...own ? { client_secret: own, client_secret_expires_at: 0 } : {},
      client_name: "Gemini",
      redirect_uris: uris,
      token_endpoint_auth_method: method,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"]
    }
  };
}
async function readAsk(sql, params, now = Date.now()) {
  const get = (name) => params.get(name) ?? "";
  const client = await clientOf(sql, get("client_id"), now);
  const why = !client ? "client_id" : !client.uris.includes(get("redirect_uri")) ? "redirect_uri" : "";
  if (why) {
    note(`pregunta que no se puede hacer (${why})`);
    return "Este pedido ya venci\xF3. Volv\xE9 a Gemini y agreg\xE1 la aplicaci\xF3n de nuevo.";
  }
  if (get("response_type") !== "code" || get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/u.test(get("code_challenge"))) {
    note(`pregunta incompleta (${get("response_type") === "code" ? "PKCE" : "response_type"})`);
    return "Gemini mand\xF3 el pedido incompleto. Volv\xE9 a Gemini y prob\xE1 de nuevo.";
  }
  return { client_id: get("client_id"), redirect_uri: get("redirect_uri"), state: get("state"), code_challenge: get("code_challenge") };
}
function seal(panel, nonce, asked, until) {
  return createHmac("sha256", panel).update(`permiso|${nonce}|${until}|${JSON.stringify([asked.client_id, asked.redirect_uri, asked.state, asked.code_challenge])}`).digest("base64url");
}
function ticket(panel, nonce, asked, now = Date.now()) {
  const until = now + TICKET_MS;
  return `${until}.${seal(panel, nonce, asked, until)}`;
}
function ticketFits(panel, nonce, asked, value, now = Date.now()) {
  const [until, mark] = value.split(".");
  return Number(until) > now && same(mark ?? "", seal(panel, nonce, asked, Number(until)));
}
async function decide(sql, nonce, asked, yes, now = Date.now()) {
  const back = new URL(asked.redirect_uri);
  if (yes) {
    const code = fresh();
    await put(sql, "code", code, asked.client_id, nonce, { uri: asked.redirect_uri, challenge: asked.code_challenge }, now + CODE_MS);
    back.searchParams.set("code", code);
  } else back.searchParams.set("error", "access_denied");
  if (asked.state) back.searchParams.set("state", asked.state);
  note(yes ? "permitido" : "el due\xF1o dijo que no");
  return back.href;
}
function whoAsks(params, authorization) {
  const basic = /^Basic ([A-Za-z0-9+/=]+)$/iu.exec(authorization ?? "")?.[1];
  if (!basic) return { id: params.get("client_id") ?? "", proof: params.get("client_secret") ?? "" };
  const pair = Buffer.from(basic, "base64").toString("utf8");
  const cut = pair.indexOf(":");
  try {
    return cut < 0 ? null : { id: decodeURIComponent(pair.slice(0, cut)), proof: decodeURIComponent(pair.slice(cut + 1)) };
  } catch {
    return null;
  }
}
async function trade(sql, nonce, params, authorization, now = Date.now()) {
  const get = (name) => params.get(name) ?? "";
  const who = whoAsks(params, authorization);
  const client = who ? await clientOf(sql, who.id, now) : null;
  if (!who || !client || client.proof && !same(client.proof, hash(who.proof))) return fail(401, "invalid_client", client ? "client_secret" : "client_id");
  const kind = get("grant_type");
  if (kind === "authorization_code") {
    const code = await find(sql, "code", get("code"), now);
    const mine = code ? await sql.run("DELETE FROM door_grants WHERE id_hash = ? AND kind = 'code'", [code.id_hash]) : null;
    if (!code || !mine?.changes || code.client_id !== who.id || code.nonce !== nonce) return fail(400, "invalid_grant", "code");
    const kept = JSON.parse(code.data);
    if (params.has("redirect_uri") && get("redirect_uri") !== kept.uri) return fail(400, "invalid_grant", "redirect_uri");
    if (!same(createHash("sha256").update(get("code_verifier")).digest("base64url"), kept.challenge)) return fail(400, "invalid_grant", "code_verifier");
    const lasting = fresh();
    await put(sql, "refresh", lasting, who.id, code.nonce, {}, now + REFRESH_MS);
    await sql.run("UPDATE door_grants SET expires_at = ? WHERE id_hash = ? AND kind = 'client'", [new Date(now + REFRESH_MS).toISOString(), hash(who.id)]);
    note("conectado");
    return keys(sql, who.id, code.nonce, lasting, now);
  }
  if (kind === "refresh_token") {
    const row = await find(sql, "refresh", get("refresh_token"), now);
    if (!row || row.client_id !== who.id || row.nonce !== nonce) return fail(400, "invalid_grant", "refresh_token");
    await sql.run("UPDATE door_grants SET expires_at = ? WHERE id_hash = ? OR id_hash = ?", [new Date(now + REFRESH_MS).toISOString(), row.id_hash, hash(who.id)]);
    await sql.run("DELETE FROM door_grants WHERE kind = 'access' AND expires_at < ?", [new Date(now).toISOString()]);
    return keys(sql, who.id, row.nonce, get("refresh_token"), now);
  }
  return fail(400, "unsupported_grant_type", "grant_type");
}
async function keys(sql, clientId, nonce, lasting, now) {
  const access = fresh();
  await put(sql, "access", access, clientId, nonce, {}, now + ACCESS_MS);
  return { status: 200, headers: NO_STORE, body: { access_token: access, token_type: "Bearer", expires_in: ACCESS_MS / 1e3, refresh_token: lasting } };
}
async function keyOpens(sql, nonce, authorization, now = Date.now()) {
  const key = /^Bearer ([A-Za-z0-9_-]{43})$/iu.exec(authorization ?? "")?.[1];
  const row = key && nonce ? await find(sql, "access", key, now) : null;
  return row !== null && row.nonce === nonce;
}
export {
  DOOR,
  RESOURCE,
  challenge,
  decide,
  forgetDoor,
  keyOpens,
  metadata,
  readAsk,
  register,
  ticket,
  ticketFits,
  trade
};
