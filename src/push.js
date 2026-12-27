import webpush from "web-push";
import { saveSetting } from "./perfil.js";
const made = /* @__PURE__ */ new WeakMap();
async function vapidKeys(sql, env = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (publicKey && privateKey) return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || "mailto:talk-ai@localhost" };
  let keys = made.get(sql);
  if (!keys) {
    let row = await readKeys(sql);
    if (!row) {
      await sql.run("INSERT INTO panel_secrets (name, value) VALUES ('vapid', ?) ON CONFLICT (name) DO NOTHING", [JSON.stringify(webpush.generateVAPIDKeys())]);
      row = await readKeys(sql);
    }
    if (!row) throw new Error("The notice keys are missing from panel_secrets.");
    keys = row;
    made.set(sql, keys);
  }
  const home = await sql.one("SELECT value FROM kit_settings WHERE name = 'home'", []);
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return { ...keys, subject: env.VAPID_SUBJECT?.trim() || home?.value || (vercel ? `https://${vercel}` : "mailto:hermes@example.com") };
}
async function readKeys(sql) {
  const row = await sql.one("SELECT value FROM panel_secrets WHERE name = 'vapid'", []);
  return row ? JSON.parse(row.value) : null;
}
async function rememberHome(sql, origin) {
  if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/iu.test(origin)) await saveSetting(sql, "home", origin);
}
async function notifyAll(store, body, title = "Hermes") {
  try {
    const subs = await store.listPush();
    if (subs.length === 0) return { configured: true, devices: 0, sent: 0 };
    const config = await vapidKeys(store.sql);
    webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
    const payload = JSON.stringify({ title, body: body.replace(/\s+/g, " ").trim().slice(0, 140) });
    let sent = 0;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
          sent += 1;
        } catch (error) {
          const status = error.statusCode;
          if (status === 404 || status === 410) await store.deletePush(sub.endpoint);
          else console.error(`[talk-ai] push failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      })
    );
    return { configured: true, devices: subs.length, sent };
  } catch (error) {
    console.error(`[talk-ai] push failed: ${error instanceof Error ? error.message : String(error)}`);
    return { configured: true, devices: 0, sent: 0 };
  }
}
function isReceipt(text) {
  return text.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").trim().toLowerCase().startsWith("recibido, trabajando");
}
async function notifyChatReply(store, text, who = "Elon Bot") {
  const preview = text.replace(/\s+/g, " ").trim().slice(0, 100);
  await notifyAll(store, `${who}: ${preview}`);
}
export {
  isReceipt,
  notifyAll,
  notifyChatReply,
  rememberHome,
  vapidKeys
};
