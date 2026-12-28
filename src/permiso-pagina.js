const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "x-frame-options": "DENY",
  "referrer-policy": "same-origin"
};
const esc = (value) => value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/"/gu, "&quot;");
const SPARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#4f8df7"/><stop offset="1" stop-color="#b08cf0"/></linearGradient></defs><path fill="url(#g)" d="M32 4c2.6 15.8 12.2 25.4 28 28-15.8 2.6-25.4 12.2-28 28-2.6-15.8-12.2-25.4-28-28C19.8 29.4 29.4 19.8 32 4z"/></svg>';
function page(title, inner, head = "", who = `${SPARK}<i></i><img src="/icons/hermes-192.png" alt="" />`) {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
    <meta name="theme-color" content="#000000" />
    <link rel="icon" href="/icons/hermes-192.png" />
    ${head}
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; min-height: 100%; background: #000; color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif; }
      main { min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 32px 24px; }
      .box { width: 100%; max-width: 380px; text-align: center; }
      .who { display: flex; align-items: center; justify-content: center; gap: 16px; }
      .who > * { width: 60px; height: 60px; }
      .who img { border-radius: 15px; }
      .who i { width: 28px; height: 2px; border-radius: 2px; background: rgba(245, 245, 245, 0.34); }
      h1 { margin: 26px 0 0; font-size: 26px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.2; }
      p { margin: 12px 0 0; font-size: 15px; line-height: 1.5; color: rgba(245, 245, 245, 0.74); }
      ul { margin: 24px 0 0; padding: 4px 18px; list-style: none; border-radius: 18px; background: #121211; text-align: left; }
      li { padding: 13px 0; font-size: 15px; line-height: 1.4; border-top: 1px solid #242321; }
      li:first-child { border-top: 0; }
      form { margin: 28px 0 0; display: flex; flex-direction: column; gap: 10px; }
      button, .go { display: flex; align-items: center; justify-content: center; width: 100%; height: 54px; border: 0; border-radius: 999px; background: #f5f5f5; color: #111; font: inherit; font-size: 16px; font-weight: 600; text-decoration: none; cursor: pointer; }
      .go { margin-top: 28px; }
      .quiet { background: transparent; color: rgba(245, 245, 245, 0.74); font-weight: 500; }
      .go + .quiet { margin-top: 10px; }
      :focus-visible { outline: 2px solid #f5f5f5; outline-offset: 3px; }
    </style>
  </head>
  <body><main><div class="box">
    <div class="who">${who}</div>
    ${inner}
  </div></main></body>
</html>`;
}
function askPage(action, asked, seal) {
  const fields = Object.entries({ ...asked, sello: seal }).map(([name, value]) => `<input type="hidden" name="${name}" value="${esc(value)}" />`).join("");
  return page("Gemini quiere entrar a Hermes", `<h1>Gemini quiere entrar a tu Hermes</h1>
    <ul>
      <li>Ve los pedidos que le hac\xE9s y los contesta</li>
      <li>Busca en las tarjetas, los chats y la memoria del equipo</li>
      <li>Les pide cosas a tus otros agentes</li>
      <li>No puede ver \xABMi arquetipo\xBB</li>
    </ul>
    <p>Toc\xE1 \xABPermitir\xBB solo si vos acab\xE1s de agregar Hermes en Gemini.</p>
    <form method="post" action="${esc(action)}">${fields}
      <button type="submit" name="si" value="1">Permitir</button>
      <button type="submit" name="si" value="0" class="quiet">No, cancelar</button>
    </form>`);
}
function backPage(url, yes) {
  return page("Volviendo a Gemini", `<h1>${yes ? "Listo" : "No entr\xF3"}</h1><p>Volviendo a Gemini\u2026</p><a class="go" href="${esc(url)}">Volver a Gemini</a>`, `<meta name="referrer" content="no-referrer" /><meta http-equiv="refresh" content="0;url=${esc(url)}" />`);
}
function stopPage(title, text, door) {
  return page(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>${door ? `<a class="go" href="${esc(door.href)}" target="_blank" rel="noopener">${esc(door.label)}</a><a class="go quiet" href="">Ya est\xE1, seguir</a>` : ""}`);
}
function invitePage(owner) {
  return page(
    `${owner} te invit\xF3`,
    `<h1>${esc(owner)} te invit\xF3 a Chat Business</h1>
    <ul>
      <li>Copi\xE1 la direcci\xF3n de esta p\xE1gina</li>
      <li>Abr\xED tu Hermes y entr\xE1 a \xABChat Business\xBB</li>
      <li>Toc\xE1 \xABTengo una invitaci\xF3n\xBB y pegala</li>
    </ul>
    <p>Sirve una sola vez. Ninguno ve el tablero del otro, y cada uno elige qu\xE9 agentes comparte.</p>`,
    "",
    '<img src="/icons/hermes-192.png" alt="" /><i></i><img src="/icons/hermes-192.png" alt="" />'
  );
}
export {
  PAGE_HEADERS,
  askPage,
  backPage,
  invitePage,
  stopPage
};
