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
  async function post(path, body) {
    const response = await fetch(path, {
      method: "POST",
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
    return post("/api/faceid/add/verify", {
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
  async function enter() {
    if (!supported()) throw explain({ name: "NotSupportedError" });
    const options = await post("/api/faceid/enter/options");
    let credential;
    try {
      credential = await navigator.credentials.get({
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
    return post("/api/faceid/enter/verify", {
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
  window.TalkFaceId = { add, enter, status, supported };
})();
