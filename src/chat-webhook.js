import { createHmac } from "node:crypto";
import { signBody } from "./webhook.js";
const CHAT_WEBHOOK_TIMEOUT_MS = 5e3;
function loadChatWebhook(env = process.env) {
  const url = env.CHAT_WEBHOOK_URL?.trim() ?? "";
  const secret = env.CHAT_WEBHOOK_SECRET?.trim() ?? "";
  if (!url || !secret) return null;
  return { url, secret };
}
function plain(name) {
  return name.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLowerCase().trim();
}
function isElon(name) {
  const key = plain(name);
  return key === "grok" || key === "elon" || key === "elon bot";
}
function agentWebhookUrl(to, env = process.env) {
  const raw = env.AGENT_WEBHOOKS?.trim();
  if (!raw) return null;
  let map;
  try {
    map = JSON.parse(raw);
  } catch {
    console.error("[talk-ai] AGENT_WEBHOOKS is not valid JSON; using the shared webhook");
    return null;
  }
  if (!map || typeof map !== "object" || Array.isArray(map)) return null;
  const want = plain(to);
  const short = (name) => plain(name.split(/\s+-\s+/u)[0] ?? name);
  const entries = Object.entries(map);
  const hit = entries.find(([name]) => plain(name) === want) ?? entries.find(([name]) => short(name) === short(to));
  const url = typeof hit?.[1] === "string" ? hit[1].trim() : "";
  return /^https:\/\//u.test(url) ? url : null;
}
function timestampSeconds(nowMs = Date.now()) {
  return Math.trunc(nowMs / 1e3);
}
function signTimestamped(secret, timestamp, body) {
  const v1 = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${v1}`;
}
function webhookHeaders(secret, body, nowMs = Date.now()) {
  const signature = signBody(secret, body);
  const stamped = signTimestamped(secret, timestampSeconds(nowMs), body);
  return {
    "Content-Type": "application/json",
    "X-Talk-Signature": signature,
    "X-Hub-Signature-256": signature,
    "X-Talk-Timestamped-Signature": stamped
  };
}
async function postAddressedWebhook(config, payload, options = {}) {
  if (!config) return null;
  const body = JSON.stringify({ ...payload, direct: !isElon(payload.to) });
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? CHAT_WEBHOOK_TIMEOUT_MS;
  const url = agentWebhookUrl(payload.to, options.env) ?? config.url;
  let timedOut = false;
  const attempt = async () => {
    try {
      const response = await fetchImpl(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { ...webhookHeaders(config.secret, body, options.nowMs), ...config.bearer ? { Authorization: `Bearer ${config.bearer}` } : {} },
        body
      });
      return { ok: response.ok, status: response.status };
    } catch (error) {
      const name = error?.name;
      timedOut = name === "TimeoutError" || name === "AbortError";
      return { ok: false, status: 0 };
    }
  };
  const first = await attempt();
  if (first.ok || timedOut || !isRetryable(first.status)) return first;
  await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? RETRY_DELAY_MS));
  const second = await attempt();
  if (!second.ok) console.error(`[talk-ai] notice to ${payload.to} failed twice (${first.status}, ${second.status})`);
  return second;
}
const RETRY_DELAY_MS = 700;
function isRetryable(status) {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
async function postChatWebhook(config, payload, options = {}) {
  return postAddressedWebhook(
    config,
    {
      type: "chat",
      from: "owner",
      to: payload.to ?? "elon",
      id: payload.id,
      text: payload.text,
      parent: null,
      ...payload.task_id ? { task_id: payload.task_id } : {},
      attachments: payload.attachments.map((file) => ({ name: file.name, url: file.url, size: file.size })),
      created_at: payload.created_at
    },
    options
  );
}
export {
  CHAT_WEBHOOK_TIMEOUT_MS,
  RETRY_DELAY_MS,
  agentWebhookUrl,
  loadChatWebhook,
  postAddressedWebhook,
  postChatWebhook,
  signTimestamped,
  timestampSeconds
};
