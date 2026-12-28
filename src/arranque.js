import { cleanKey, KEY_MIN } from "./config.js";
function databaseUrl(env = process.env) {
  return env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || null;
}
function missing(env = process.env) {
  const key = cleanKey(env.BRIDGE_HTTP_TOKEN ?? "");
  const found = [];
  if (!key) found.push("key");
  else if (key.length < KEY_MIN) found.push("short");
  if (env.VERCEL && !databaseUrl(env)) found.push("database");
  return found;
}
const KEY_STEPS = [
  "En Vercel, abr\xED tu proyecto y entr\xE1 a <b>Settings \u2192 Environment Variables</b>.",
  `Cre\xE1 o edit\xE1 la que se llama <code>BRIDGE_HTTP_TOKEN</code>. De valor ponele tu clave: ${KEY_MIN} letras o m\xE1s. Una frase sirve.`,
  "Toc\xE1 <b>Save</b>."
];
const STEPS = {
  key: { title: "Falta tu clave", steps: KEY_STEPS },
  short: { title: "Tu clave es muy corta", steps: KEY_STEPS },
  database: {
    title: "Falta tu base de datos",
    steps: [
      "En Vercel, abr\xED tu proyecto y entr\xE1 a <b>Storage</b>.",
      "Toc\xE1 <b>Create Database</b>, eleg\xED <b>Neon</b> y segu\xED con el plan gratis.",
      "Si te pregunta, conectala a este proyecto (<b>Connect</b>)."
    ]
  }
};
const STYLE = `
* { box-sizing: border-box; }
body { margin: 0; background: #000; color: #f5f5f5; font: 16px/1.5 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif; }
main { max-width: 460px; margin: 0 auto; padding: 56px 24px 40px; }
h1 { margin: 0; font-size: 28px; letter-spacing: -0.03em; }
h2 { margin: 0 0 8px; font-size: 17px; }
p { margin: 8px 0 0; color: #b9b7b3; }
.small { margin-top: 24px; font-size: 14px; }
section { margin-top: 20px; padding: 16px; border: 1px solid #2a2927; border-radius: 18px; }
ol { margin: 0; padding-left: 20px; color: #cfcdc9; }
li + li { margin-top: 6px; }
b { color: #f5f5f5; }
code { padding: 2px 6px; border-radius: 6px; background: #201f1d; font-size: 14px; overflow-wrap: anywhere; }
a { display: flex; align-items: center; justify-content: center; min-height: 52px; margin-top: 24px; border-radius: 999px; background: #f5f5f5; color: #111; font-weight: 600; text-decoration: none; }
a.quiet { margin-top: 10px; background: #201f1d; color: #f5f5f5; }
a:focus-visible { outline: 2px solid #f5f5f5; outline-offset: 3px; }`;
const card = (title, steps) => `<section><h2>${title}</h2><ol>${steps.map((step) => `<li>${step}</li>`).join("")}</ol></section>`;
function setupPage(found) {
  const body = found.length ? `<h1>Ya casi est\xE1</h1><p>A tu Hermes ${found.length === 1 ? "le falta una cosa" : "le faltan dos cosas"} para arrancar.</p>
      ${found.map((what) => card(STEPS[what].title, STEPS[what].steps)).join("")}
      ${card("Al final, volv\xE9 a publicarlo", ["En tu proyecto, entr\xE1 a <b>Deployments</b>.", "En el primero de la lista, toc\xE1 <b>\u22EF</b> y despu\xE9s <b>Redeploy</b>.", "Cuando diga <b>Ready</b>, volv\xE9 ac\xE1."])}
      <a href="https://vercel.com/dashboard" target="_blank" rel="noopener">Abrir Vercel</a><a class="quiet" href="/">Ya lo hice, probar de nuevo</a>` : `<h1>Un momento</h1><p>Tu Hermes no pudo abrir su base de datos. Si la acab\xE1s de crear, puede tardar un minuto.</p><a href="/">Probar de nuevo</a>
      <p class="small">Si sigue igual, en Vercel abr\xED tu proyecto, entr\xE1 a <b>Storage</b> y fijate que tu base est\xE9 conectada.</p>`;
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Hermes</title><meta name="theme-color" content="#000000" /><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
}
function answerNotReady(req, res, found) {
  const page = (req.method === "GET" || req.method === "HEAD") && String(req.headers.accept ?? "").includes("text/html");
  res.writeHead(503, { "content-type": page ? "text/html; charset=utf-8" : "application/json; charset=utf-8", "cache-control": "no-store", "retry-after": "30" });
  res.end(page ? setupPage(found) : JSON.stringify({ error: "not_ready", message: "Este Hermes todav\xEDa no arranca. Abrilo en el navegador: ah\xED dice qu\xE9 le falta." }));
}
export {
  answerNotReady,
  databaseUrl,
  missing,
  setupPage
};
