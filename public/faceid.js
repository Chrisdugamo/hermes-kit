(() => {
  function toBytes(text) {
    const padded = `${text}${"=".repeat((4 - text.length % 4) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
    return Uint8Array.from(atob(padded), (ch) => ch.charCodeAt(0));
  }
  function toText(buffer) {
    let raw = "";
    for (const byte of new Uint8Array(buffer)) raw += String.fromCharCode(byte);
    return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function post(path, body, signal) {
    const response = await fetch(path, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "No se pudo. Prob\xE1 de nuevo.");
    return data;
  }
  function explain(error) {
    const name = error && error.name;
    if (name === "NotAllowedError" || name === "AbortError") return new Error("Se cancel\xF3 o tard\xF3 demasiado. Toc\xE1 el bot\xF3n para probar de nuevo.");
    if (name === "InvalidStateError") return new Error("Este aparato ya tiene Face ID para Hermes.");
    if (name === "SecurityError") return new Error("Face ID solo funciona en la direcci\xF3n de siempre de Hermes.");
    if (name === "NotSupportedError") return new Error("Este navegador no permite Face ID. Abr\xED Hermes en Safari o desde su \xEDcono en el iPhone.");
    return new Error("Face ID no respondi\xF3. Prob\xE1 de nuevo.");
  }
  function supported() {
    return Boolean(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
  }
  function deviceName() {
    const agent = navigator.userAgent;
    if (/iPhone/.test(agent)) return "iPhone";
    if (/iPad/.test(agent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return "iPad";
    if (/Macintosh/.test(agent)) return "Mac";
    return "Otro aparato";
  }
  async function status() {
    const response = await fetch("/api/faceid/status", { cache: "no-store" });
    return response.ok ? response.json() : null;
  }
  async function add() {
    if (!supported()) throw explain({ name: "NotSupportedError" });
    const options = await post("/api/faceid/add/options");
    let credential;
    try {
      credential = await navigator.credentials.create({
        publicKey: {
          ...options,
          challenge: toBytes(options.challenge),
          user: { ...options.user, id: toBytes(options.user.id) },
          excludeCredentials: (options.excludeCredentials || []).map((item) => ({ ...item, id: toBytes(item.id) }))
        }
      });
    } catch (error) {
      throw explain(error);
    }
    if (!credential) throw explain({ name: "NotAllowedError" });
    const answer = credential.response;
    await post("/api/faceid/add/verify", {
      device: deviceName(),
      response: {
        id: credential.id,
        rawId: toText(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: toText(answer.clientDataJSON),
          attestationObject: toText(answer.attestationObject),
          transports: typeof answer.getTransports === "function" ? answer.getTransports() : []
        },
        clientExtensionResults: typeof credential.getClientExtensionResults === "function" ? credential.getClientExtensionResults() : {},
        authenticatorAttachment: credential.authenticatorAttachment || void 0
      }
    });
  }
  async function enter(signal) {
    if (!supported()) throw explain({ name: "NotSupportedError" });
    const options = await post("/api/faceid/enter/options", {}, signal);
    let credential;
    try {
      credential = await navigator.credentials.get({
        signal,
        publicKey: {
          ...options,
          challenge: toBytes(options.challenge),
          allowCredentials: (options.allowCredentials || []).map((item) => ({ ...item, id: toBytes(item.id) }))
        }
      });
    } catch (error) {
      throw explain(error);
    }
    if (!credential) throw explain({ name: "NotAllowedError" });
    const answer = credential.response;
    await post("/api/faceid/enter/verify", {
      response: {
        id: credential.id,
        rawId: toText(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: toText(answer.clientDataJSON),
          authenticatorData: toText(answer.authenticatorData),
          signature: toText(answer.signature),
          userHandle: answer.userHandle ? toText(answer.userHandle) : void 0
        },
        clientExtensionResults: typeof credential.getClientExtensionResults === "function" ? credential.getClientExtensionResults() : {},
        authenticatorAttachment: credential.authenticatorAttachment || void 0
      }
    });
  }
  const AWAY_MS = 5 * 6e4;
  const INSIDE = "hermes-adentro";
  const STYLE = `
    #faceid-cover { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 32px 24px; border: 0; background: #000; color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, sans-serif; text-align: center; }
    #faceid-cover[open] { display: flex; flex-direction: column; align-items: center; justify-content: center; }
    #faceid-cover::backdrop { background: #000; }
    #faceid-cover, #faceid-cover * { box-sizing: border-box; }
    #faceid-cover .fc { width: 100%; max-width: 360px; display: flex; flex-direction: column; align-items: center; }
    #faceid-cover svg { width: 72px; height: 72px; }
    #faceid-cover h1 { margin: 24px 0 0; font-size: 28px; font-weight: 600; letter-spacing: -0.03em; }
    #faceid-cover .fc-lead { margin: 12px 0 0; font-size: 15px; line-height: 1.5; color: rgba(245, 245, 245, 0.74); }
    #faceid-cover .fc-note { margin: 20px 0 0; width: 100%; padding: 14px 16px; border-radius: 16px; background: rgba(224, 168, 46, 0.14); font-size: 14px; line-height: 1.45; color: #f0cf8a; text-align: left; }
    #faceid-cover button { margin-top: 32px; width: 100%; height: 54px; border: 0; border-radius: 999px; background: #f5f5f5; color: #111; font: inherit; font-size: 16px; font-weight: 600; }
    #faceid-cover button:focus-visible { outline: 2px solid rgba(245, 245, 245, 0.6); outline-offset: 3px; }
    #faceid-cover button:disabled { opacity: 0.6; }`;
  let cover = null;
  function markInside() {
    try {
      sessionStorage.setItem(INSIDE, "1");
    } catch {
    }
  }
  function lock(then) {
    if (cover) return;
    cover = document.createElement("dialog");
    cover.id = "faceid-cover";
    cover.setAttribute("aria-labelledby", "faceid-cover-title");
    cover.innerHTML = `<style>${STYLE}</style>
      <div class="fc">
        <svg viewBox="0 0 72 72" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 20V12a8 8 0 0 1 8-8h8M52 4h8a8 8 0 0 1 8 8v8M68 52v8a8 8 0 0 1-8 8h-8M20 68h-8a8 8 0 0 1-8-8v-8" />
          <path d="M24 26v5M48 26v5M36 26v14h-3M26 48c6 5 14 5 20 0" />
        </svg>
        <h1 id="faceid-cover-title">Hermes</h1>
        <p class="fc-lead">Entr\xE1 con Face ID. Te lo pide cada vez que entr\xE1s.</p>
        <p class="fc-note" role="alert" hidden></p>
        <button type="button">Entrar con Face ID</button>
      </div>`;
    document.body.append(cover);
    const mine = cover;
    const button = mine.querySelector("button");
    const note = mine.querySelector(".fc-note");
    mine.addEventListener("cancel", (event) => event.preventDefault());
    mine.addEventListener("close", () => {
      if (cover === mine) mine.showModal();
    });
    mine.showModal();
    let trying = null;
    const attempt = async (byHand) => {
      trying?.abort();
      const mineNow = new AbortController();
      trying = mineNow;
      button.disabled = byHand;
      note.hidden = true;
      try {
        await enter(mineNow.signal);
        markInside();
        if (then) {
          then();
          return;
        }
        cover = null;
        mine.close();
        mine.remove();
        window.dispatchEvent(new Event("hermes-unlocked"));
      } catch (error) {
        if (trying !== mineNow) return;
        button.disabled = false;
        if (!byHand) return;
        note.textContent = error.message;
        note.hidden = false;
      }
    };
    button.addEventListener("click", () => attempt(true));
    if (!document.hidden) attempt(false);
  }
  function watch() {
    let hiddenAt = document.hidden ? Date.now() : 0;
    const keep = async () => {
      if (document.hidden || cover || !window.hermesDe?.faceid) return;
      const response = await fetch("/api/faceid/keep", { method: "POST", cache: "no-store" }).catch(() => null);
      if (!response || response.status !== 401) return;
      const data = await response.json().catch(() => ({}));
      if (data.error === "faceid_required") lock();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      if (away >= AWAY_MS && window.hermesDe?.faceid) lock();
      else keep();
    });
    setInterval(keep, 6e4);
  }
  window.TalkFaceId = {
    enter,
    status,
    supported,
    lock,
    watch,
    locked: () => Boolean(cover),
    // Turning it on counts as having come in.
    add: async () => {
      await add();
      markInside();
      if (window.hermesDe) window.hermesDe.faceid = true;
    }
  };
})();
