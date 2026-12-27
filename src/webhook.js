import { createHmac, timingSafeEqual } from "node:crypto";
function signBody(secret, body) {
  const hex = createHmac("sha256", secret).update(body).digest("hex");
  return `sha256=${hex}`;
}
function verifySignature(secret, body, header) {
  if (!header) return false;
  const expected = Buffer.from(signBody(secret, body));
  const given = Buffer.from(header);
  if (expected.length !== given.length) return false;
  return timingSafeEqual(expected, given);
}
function createWebhookDeliver(config) {
  if (!config) return void 0;
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 5e3;
  return async (event) => {
    const body = JSON.stringify(event);
    const response = await fetchImpl(config.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "content-type": "application/json",
        "user-agent": "bridge-mcp",
        "x-bridge-event": event.type,
        "x-bridge-delivery": String(event.id),
        "x-bridge-signature": signBody(config.secret, body)
      },
      body
    });
    if (!response.ok) {
      throw new Error(`webhook responded ${response.status}`);
    }
  };
}
export {
  createWebhookDeliver,
  signBody,
  verifySignature
};
