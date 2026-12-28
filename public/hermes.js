(() => {
  const bridge = () => window.hermesBridge;
  const state = {
    folders: [],
    places: {},
    loaded: false,
    query: "",
    // Folders Owner folded, and sections where he asked to see every session.
    folded: new Set(readList("hermes-folded")),
    everything: /* @__PURE__ */ new Set(),
    current: null,
    detail: null,
    detailAt: "",
    card: null,
    editingArquetipo: false,
    renaming: null,
    adding: false,
    dragging: null
  };
  const SHOWN = 8;
  const MODEL_LABEL = { "claude-fable-5-2": "Fable 5.2", "claude-opus-5-6": "Opus 5.6", "claude-sonnet-5-6": "Sonnet 5.6", opus: "Opus 5.5", sonnet: "Sonnet 5.5", haiku: "Haiku 5.5" };
  state.drafts = {};
  state.paintedMsgs = {};
  state.quotables = {};
  state.replies = {};
  state.sending = false;
  state.sessionNote = "";
  state.lastMsg = 0;
  const seen = (() => {
    try {
      const value = JSON.parse(localStorage.getItem("hermes-seen") || "{}");
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  })();
  function markSeen(taskId, lastId) {
    if (!lastId || (seen[taskId] || 0) >= lastId) return;
    seen[taskId] = lastId;
    try {
      localStorage.setItem("hermes-seen", JSON.stringify(seen));
    } catch {
    }
  }
  let activity = /* @__PURE__ */ new Map();
  const meet = { painted: null, mode: null, id: null, seats: null, picked: /* @__PURE__ */ new Set(["Claude"]), more: false, topic: "", detail: null, key: "", review: null, plan: null, planLost: false, planTried: false, result: null, continuing: /* @__PURE__ */ new Set(), busy: false, note: "", models: {}, files: [], draft: "", to: "", tuning: false };
  const NONE = "none";
  const STATUS = {
    open: ["Abierta", "st-open"],
    claimed: ["En curso", "st-work"],
    in_progress: ["En curso", "st-work"],
    blocked: ["Bloqueada", "st-blocked"],
    needs_review: ["Para revisar", "st-review"],
    done: ["Lista", "st-done"]
  };
  const ICON = {
    // The Hermes logo (herramientas/logo-hermes.mjs draws it): a triangle with an eye, wings and a moon for the iris.
    mark: '<svg class="hs-logo" width="52" height="44" viewBox="0 0 120 100" aria-hidden="true"><defs><mask id="hside-cut" maskUnits="userSpaceOnUse" x="-10" y="-10" width="140" height="120"><rect x="-10" y="-10" width="140" height="120" fill="#fff"/><path d="M33 46Q60 20 87 46Q60 72 33 46Z" fill="#000"/></mask><mask id="hside-moon" maskUnits="userSpaceOnUse" x="40" y="26" width="40" height="40"><rect x="40" y="26" width="40" height="40" fill="#fff"/><circle cx="65.6" cy="41.4" r="8.6" fill="#000"/></mask></defs><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><g mask="url(#hside-cut)"><path d="M30 20H90L60 86Z" stroke-width="7.4" stroke-linejoin="miter"/></g><g><path d="M31 22 C25 11 13 3.5 3 4.5 Q0.5 10.5 5.5 14.5 Q4.5 21 11 23.5 Q12.5 29.5 19.5 30.5 Q26 34.5 35.3 33.3" stroke-width="5.4"/><path d="M8 19 Q20 20 32.4 27" stroke-width="4"/><path d="M89 22 C95 11 107 3.5 117 4.5 Q119.5 10.5 114.5 14.5 Q115.5 21 109 23.5 Q107.5 29.5 100.5 30.5 Q94 34.5 84.7 33.3" stroke-width="5.4"/><path d="M112 19 Q100 20 87.6 27" stroke-width="4"/></g><path d="M33 46Q60 20 87 46Q60 72 33 46Z" stroke-width="6.6"/></g><circle cx="59.6" cy="46.4" r="11.4" fill="currentColor" mask="url(#hside-moon)"/></svg>',
    team: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 4v16M15 4v16"/></svg>',
    chat: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 18.5V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8z"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
    chevron: '<svg class="hs-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
    folder: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 12v5M9.5 14.5h5"/></svg>',
    files: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5h6l2 2.5h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    meet: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="12" rx="6" ry="4"/><circle cx="12" cy="4.2" r="1.7"/><circle cx="12" cy="19.8" r="1.7"/><circle cx="3.6" cy="12" r="1.7"/><circle cx="20.4" cy="12" r="1.7"/></svg>',
    // Two bubbles facing each other: Chat Business.
    business: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 14V6A2 2 0 0 1 5.5 4h7a2 2 0 0 1 2 2v3.500a2 2 0 0 1-2 2H6.500z"/><path d="M18 9.500h.5a2 2 0 0 1 2 2V20l-3-2.500h-6a2 2 0 0 1-2-2V15"/></svg>',
    addAgent: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="3.6"/><path d="M3.5 20c.6-3.6 3.2-5.6 6.5-5.6 1.6 0 3 .4 4.1 1.2"/><path d="M18.5 14v6M15.5 17h6"/></svg>',
    link: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v5M15 3v5"/><path d="M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 17v4"/></svg>',
    copy: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    clip: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.8 17a1.7 1.7 0 0 1-2.4-2.4l7.6-7.5"/></svg>',
    reply: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M10.2 5.2v3.6c6.2.5 9.9 4 10.6 9.6-2.3-3-5.6-4.4-10.6-4.4v3.8L3.2 11.5z"/></svg>',
    dir: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    laptop: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/></svg>',
    cloud: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/></svg>',
    tray: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h5l1 2h4l1-2h5"/></svg>',
    me: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.5h7.5L19 8v11a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19V4.5a1 1 0 0 1 1-1z"/><circle cx="12.5" cy="11" r="1.9"/><path d="M9.3 16.8c.4-1.8 1.6-2.8 3.2-2.8s2.8 1 3.2 2.8"/></svg>',
    bell: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5a6 6 0 0 1 12 0c0 4.2 1.6 5.6 2 6.5H4c.4-.9 2-2.3 2-6.5z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/></svg>',
    pen: '<svg class="hs-pen" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4.5H7A2.5 2.5 0 0 0 4.500 7v10A2.500 2.500 0 0 0 7 19.500h10a2.500 2.500 0 0 0 2.500-2.500v-5"/><path d="M18.200 3.800a1.900 1.900 0 0 1 2.700 2.700L13 14.400l-3.500.8.8-3.500z"/></svg>',
    gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.100"/><path d="M19.400 15a1.650 1.650 0 0 0 .33 1.820l.06.06a2 2 0 1 1-2.830 2.830l-.06-.06a1.650 1.650 0 0 0-2.800 1.170V21a2 2 0 1 1-4 0v-.09A1.650 1.650 0 0 0 7.100 19.650l-.06.06a2 2 0 1 1-2.830-2.830l.06-.06A1.650 1.650 0 0 0 3.090 14H3a2 2 0 1 1 0-4h.09A1.650 1.650 0 0 0 4.350 7.100l-.06-.06a2 2 0 1 1 2.830-2.830l.06.06A1.650 1.650 0 0 0 10 3.090V3a2 2 0 1 1 4 0v.09a1.650 1.650 0 0 0 2.800 1.170l.06-.06a2 2 0 1 1 2.830 2.830l-.06.06A1.650 1.650 0 0 0 20.910 10H21a2 2 0 1 1 0 4h-.09a1.650 1.650 0 0 0-1.510 1z"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    pencil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>'
  };
  function readList(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }
  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  }
  function repaint(root, html, same) {
    const before = same ? root.querySelector(".hv-body")?.scrollTop || 0 : 0;
    root.innerHTML = html;
    const body = root.querySelector(".hv-body");
    if (body && before) body.scrollTop = before;
  }
  function owner() {
    return window.hermesDe?.owner || "vos";
  }
  function plain(value) {
    return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  }
  function figure(name, size) {
    try {
      return bridge()?.figure(name, size) || "";
    } catch {
      return "";
    }
  }
  function label(name) {
    const key = plain(name).trim();
    if (key === "claude") return "Claude";
    if (key === "owner") return owner();
    return bridge()?.label(name) || String(name || "");
  }
  function when(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const today = /* @__PURE__ */ new Date();
    const sameDay = date.toDateString() === today.toDateString();
    const time = date.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" });
    if (sameDay) return `Hoy ${time}`;
    return `${date.toLocaleDateString("es", { day: "numeric", month: "short" })} ${time}`;
  }
  function ago(iso) {
    const at = Date.parse(iso);
    if (Number.isNaN(at)) return "";
    const minutes = Math.round((Date.now() - at) / 6e4);
    if (minutes < 1) return "reci\xE9n";
    if (minutes < 60) return `hace ${minutes} min`;
    if (minutes < 24 * 60) return `hace ${Math.round(minutes / 60)} h`;
    return when(iso);
  }
  function freshness(task) {
    const at = task.status === "done" ? task.closed_at || task.updated_at : task.last_activity_at || task.updated_at;
    return Date.parse(at || task.created_at) || 0;
  }
  function crew(task, settings) {
    const names = settings?.agents?.length ? settings.agents : [task.requested_by || "claude", task.claimed_by || task.assignee];
    const once = /* @__PURE__ */ new Set();
    return names.filter(Boolean).filter((name) => {
      const key = plain(label(name));
      if (key === "owner" || once.has(key)) return false;
      once.add(key);
      return true;
    });
  }
  async function api(path, init = {}) {
    const response = await fetch(path, {
      ...init,
      headers: init.body ? { "content-type": "application/json" } : void 0,
      body: init.body ? JSON.stringify(init.body) : void 0,
      cache: "no-store"
    });
    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }
    if (!response.ok) throw new Error(data.message || "No se pudo. Prob\xE1 de nuevo.");
    return data;
  }
  const side = document.createElement("nav");
  side.className = "hermes-side";
  side.id = "hermes-side";
  side.setAttribute("aria-label", "Hermes");
  const scrim = document.createElement("div");
  scrim.className = "hermes-scrim";
  const session = document.createElement("section");
  session.className = "screen session-screen";
  const meetScreen = document.createElement("section");
  meetScreen.className = "screen meeting-screen";
  const nsScreen = document.createElement("section");
  nsScreen.className = "screen newsession-screen";
  const naScreen = document.createElement("section");
  naScreen.className = "screen newagent-screen";
  const kitScreen = document.createElement("section");
  kitScreen.className = "screen kit-screen";
  const bizScreen = document.createElement("section");
  bizScreen.className = "screen business-screen";
  const meScreen = document.createElement("section");
  meScreen.className = "screen me-screen";
  const ficha = document.createElement("aside");
  ficha.className = "hermes-ficha";
  ficha.hidden = true;
  const pop = document.createElement("div");
  pop.className = "hermes-pop";
  pop.hidden = true;
  pop.setAttribute("role", "menu");
  document.body.prepend(side, scrim);
  document.body.append(session, meetScreen, nsScreen, naScreen, kitScreen, bizScreen, meScreen, ficha, pop);
  document.body.classList.add("hermes");
  side.innerHTML = `
    <div class="hs-scroll"><div class="hs-top">
      <div class="hs-brand"><span class="hs-mark">${ICON.mark}</span><span class="hs-name">Hermes</span>
        <button type="button" class="hs-icon hs-hide" aria-label="Cerrar el men\xFA">${ICON.close}</button></div>
      <button type="button" class="hs-item hs-new-session" data-go="new-session">${ICON.plus}${ICON.pen}<span>Nueva sesi\xF3n</span></button>
      <button type="button" class="hs-item" data-go="stage">${ICON.team}<span>Equipo y tablero</span></button>
      <button type="button" class="hs-item" data-go="chat">${ICON.chat}<span>Chat</span><b class="hs-badge" hidden></b></button>
      <button type="button" class="hs-item" data-go="business">${ICON.business}<span>Chat Business</span><b class="hs-badge" hidden></b></button>
      <button type="button" class="hs-item" data-go="meeting">${ICON.meet}<span>Reuni\xF3n</span></button>
      <button type="button" class="hs-item" data-go="new-agent">${ICON.addAgent}<span>Nuevo agente</span></button>
      <button type="button" class="hs-item" data-go="kit">${ICON.link}<span>Conectar tus IAs</span></button>
      <label class="hs-search">${ICON.search}<input type="search" placeholder="Buscar" aria-label="Buscar sesiones y reuniones" autocomplete="off" /></label>
    </div>
    <div class="hs-list"></div></div>
    <button type="button" class="hs-gear" aria-label="Ajustes" aria-haspopup="menu">${ICON.gear}</button>
    <div class="hs-news" hidden></div>
    <div class="hs-foot"><button type="button" class="hs-item" data-go="me">${ICON.me}<span>Mi arquetipo</span></button><button type="button" class="hs-item" data-go="push">${ICON.bell}<span>Avisos y Face ID</span></button></div>`;
  const list = side.querySelector(".hs-list");
  const search = side.querySelector(".hs-search input");
  const shelf = { ids: null, gone: /* @__PURE__ */ new Set() };
  const archived = () => new Set(shelf.ids || bridge()?.snapshot()?.archived || []);
  const isGone = (id) => shelf.gone.has(id);
  function sessionsBySection() {
    const away = archived();
    const inMeetings = new Set((bridge()?.snapshot()?.meetings || []).flatMap((row) => row.consultas || [row.consulta_id]).filter(Boolean));
    const tasks = [...bridge()?.snapshot()?.tasks || []].filter((task) => !isGone(task.id) && !away.has(task.id) && !task.consulta_id?.startsWith("socio_") && (!task.consulta_id || !inMeetings.has(task.consulta_id))).sort((a, b) => lively(b) - lively(a));
    const query = plain(state.query).trim();
    const hits = query ? tasks.filter((task) => plain(task.title).includes(query)) : tasks;
    const groups = new Map(state.folders.map((folder) => [folder.id, []]));
    groups.set(NONE, []);
    for (const task of hits) {
      const home = state.places[task.id];
      (groups.has(home) ? groups.get(home) : groups.get(NONE)).push(task);
    }
    return groups;
  }
  function lively(task) {
    return Math.max(freshness(task), Date.parse(activity.get(task.id)?.last_at || "") || 0);
  }
  const CAN_DRAG = matchMedia("(hover: hover)").matches;
  function rowHTML(task) {
    const act = activity.get(task.id);
    const fresh = act && act.last_author !== "owner" && act.last_id > (seen[task.id] || 0) && state.current !== task.id;
    const [word, tone] = fresh ? ["Mensaje nuevo", "st-new"] : STATUS[task.status] || STATUS.open;
    const faces = crew(task).slice(0, 3).map((name) => `<span class="hs-face" title="${esc(label(name))}">${figure(name, 18)}</span>`).join("");
    const on = state.current === task.id ? " on" : "";
    return `<div class="hs-row${on}" draggable="${CAN_DRAG}" data-task="${esc(task.id)}">
      <button type="button" class="hs-open" data-task="${esc(task.id)}" ${on ? 'aria-current="page"' : ""}>
        <span class="hs-faces">${faces}</span><span class="hs-title">${esc(task.title)}</span>
        <span class="hs-dot ${tone}" role="img" aria-label="${word}" title="${word}"></span>
      </button>
      <button type="button" class="hs-icon hs-more" data-options="${esc(task.id)}" aria-label="Opciones de \xAB${esc(task.title)}\xBB">${ICON.more}</button>
    </div>`;
  }
  function sectionHTML(id, name, tasks) {
    const searching = Boolean(state.query.trim());
    const folded = !searching && state.folded.has(id);
    const all = searching || state.everything.has(id);
    const shown = all ? tasks : tasks.slice(0, SHOWN);
    const rest = tasks.length - shown.length;
    const isFolder = id !== NONE;
    const title = state.renaming === id ? `<input class="hs-rename" value="${esc(name)}" aria-label="Nuevo nombre de la carpeta" maxlength="60" />` : `<button type="button" class="hs-fold" data-fold="${esc(id)}" aria-expanded="${!folded}">${ICON.chevron}<span class="hs-fname">${esc(name)}</span><span class="hs-count">${tasks.length}</span></button>`;
    const menu = isFolder && state.renaming !== id ? `<button type="button" class="hs-icon hs-more" data-folder-menu="${esc(id)}" aria-label="Opciones de la carpeta ${esc(name)}">${ICON.more}</button>` : "";
    const body = folded ? "" : `<div class="hs-rows">${shown.map(rowHTML).join("") || `<p class="hs-empty">${searching ? "Nada con ese nombre." : isFolder ? "Arrastr\xE1 aqu\xED una sesi\xF3n, o us\xE1 \u22EF en la sesi\xF3n." : "Sin sesiones."}</p>`}
        ${rest > 0 ? `<button type="button" class="hs-showall" data-all="${esc(id)}">Ver ${rest} m\xE1s</button>` : ""}</div>`;
    return `<section class="hs-section${folded ? " folded" : ""}" data-drop="${esc(id)}"><div class="hs-head">${title}${menu}</div>${body}</section>`;
  }
  const MEET_STATUS = {
    convocada: ["Convocada", "st-open"],
    investigando: ["Investigando", "st-work"],
    opciones: ["Opciones para elegir", "st-review"],
    elegida: ["Elegida", "st-done"],
    cerrada: ["Cerrada", "st-done"]
  };
  function meetStatus(row) {
    if (row.status !== "elegida") return MEET_STATUS[row.status] || MEET_STATUS.convocada;
    const opened = (row.picks || []).map((pick) => pick.task_id).filter(Boolean);
    if (!opened.length) return MEET_STATUS.elegida;
    const tasks = bridge()?.snapshot()?.tasks || [];
    return opened.every((id) => tasks.find((task) => task.id === id)?.status === "done") ? ["Lista", "st-done"] : ["En marcha", "st-work"];
  }
  function meetingRowHTML(row) {
    const [word, tone] = meetStatus(row);
    const faces = ["Claude", ...row.agents].slice(0, 3).map((name) => `<span class="hs-face" title="${esc(label(name))}">${figure(name, 18)}</span>`).join("");
    const on = meet.id === row.id && document.body.dataset.view === "meeting" ? " on" : "";
    return `<div class="hs-row${on}"><button type="button" class="hs-open" data-meeting="${esc(row.id)}" ${on ? 'aria-current="page"' : ""}>
      <span class="hs-faces">${faces}</span><span class="hs-title">${esc(row.topic)}</span>
      <span class="hs-dot ${tone}" role="img" aria-label="${word}" title="${word}"></span></button>
      <button type="button" class="hs-icon hs-more" data-options="${esc(row.id)}" aria-label="Opciones de la reuni\xF3n \xAB${esc(row.topic)}\xBB">${ICON.more}</button></div>`;
  }
  function shelfHTML() {
    const { tasks = [], meetings = [] } = bridge()?.snapshot() || {};
    const query = plain(state.query).trim();
    const rows = [...archived()].filter((id) => !isGone(id)).map((id) => {
      const meeting = meetings.find((row) => row.id === id);
      const task = meeting ? null : tasks.find((row) => row.id === id);
      return { name: meeting?.topic || task?.title, html: meeting ? () => meetingRowHTML(meeting) : () => rowHTML(task) };
    }).filter((row) => row.name && (!query || plain(row.name).includes(query)));
    if (!rows.length) return "";
    const open = Boolean(query) || state.folded.has("shelf-open");
    return `<section class="hs-section shelf${open ? "" : " folded"}"><div class="hs-head"><button type="button" class="hs-fold" data-fold="shelf-open" aria-expanded="${open}">${ICON.chevron}<span class="hs-fname">Archivadas</span><span class="hs-count">${rows.length}</span></button></div>
      ${open ? `<div class="hs-rows">${rows.map((row) => row.html()).join("")}</div>` : ""}</section>`;
  }
  function meetingsHTML() {
    const away = archived();
    const meetings = (bridge()?.snapshot()?.meetings || []).filter((row) => !isGone(row.id) && !away.has(row.id));
    const query = plain(state.query).trim();
    const hits = query ? meetings.filter((row) => plain(row.topic).includes(query)) : meetings;
    if (!hits.length) return "";
    const folded = !query && state.folded.has("meetings");
    const shown = query || state.everything.has("meetings") ? hits : hits.slice(0, 4);
    const rows = shown.map(meetingRowHTML).join("");
    const rest = hits.length - shown.length;
    return `<section class="hs-section${folded ? " folded" : ""}"><div class="hs-head"><button type="button" class="hs-fold" data-fold="meetings" aria-expanded="${!folded}">${ICON.chevron}<span class="hs-fname">Reuniones</span><span class="hs-count">${hits.length}</span></button></div>
      ${folded ? "" : `<div class="hs-rows">${rows}${rest > 0 ? `<button type="button" class="hs-showall" data-all="meetings">Ver ${rest} m\xE1s</button>` : ""}</div>`}</section>`;
  }
  function paintSide() {
    activity = new Map((bridge()?.snapshot()?.session_activity || []).map((row) => [row.task_id, row]));
    const groups = sessionsBySection();
    const sections = [meetingsHTML(), ...state.folders.map((folder) => sectionHTML(folder.id, folder.name, groups.get(folder.id) || []))];
    sections.push(sectionHTML(NONE, "Sin carpeta", groups.get(NONE) || []));
    const put = shelfHTML();
    const add = state.adding ? '<input class="hs-new" placeholder="Nombre de la carpeta" aria-label="Nombre de la carpeta nueva" maxlength="60" />' : `<button type="button" class="hs-add">${ICON.folder}<span>Nueva carpeta</span></button>`;
    const keep = list.scrollTop;
    list.innerHTML = `${sections.join("")}${add}${put}`;
    list.scrollTop = keep;
    const field = list.querySelector(".hs-new, .hs-rename");
    if (field) {
      field.focus();
      field.select?.();
    }
    paintBadge();
    paintCurrent();
  }
  function paintBadge() {
    const asks = side.querySelector('[data-go="business"] .hs-badge');
    const waiting = bridge()?.snapshot()?.business?.waiting || 0;
    asks.hidden = waiting === 0;
    asks.textContent = String(waiting);
    const badge = side.querySelector('[data-go="chat"] .hs-badge');
    const count = bridge()?.unread() || 0;
    badge.hidden = count < 1;
    badge.textContent = String(count);
  }
  function paintCurrent() {
    const view = document.body.dataset.view;
    side.querySelectorAll(".hs-item[data-go]").forEach((item) => {
      const on = item.dataset.go === "chat" && view === "chat" || item.dataset.go === "stage" && view === "stage" || item.dataset.go === "meeting" && view === "meeting" && meet.mode === "new" || item.dataset.go === "new-session" && view === "new-session" || item.dataset.go === "new-agent" && view === "new-agent" || item.dataset.go === "kit" && view === "kit" || item.dataset.go === "business" && view === "business" || item.dataset.go === "me" && view === "me";
      item.classList.toggle("on", on);
      if (on) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    });
  }
  async function changeFolders(path, init, failNote) {
    try {
      const data = await api(path, init);
      state.folders = data.folders || [];
      state.places = data.places || {};
      state.loaded = true;
    } catch (error) {
      window.alert(`${failNote} ${error.message}`);
    }
    paintSide();
  }
  async function loadFolders() {
    try {
      const data = await api("/api/folders");
      state.folders = data.folders || [];
      state.places = data.places || {};
      state.loaded = true;
      paintSide();
    } catch {
    }
  }
  function place(taskId, folderId) {
    if ((state.places[taskId] || NONE) === folderId) return;
    changeFolders("/api/folders/place", { method: "POST", body: { task_id: taskId, folder_id: folderId === NONE ? null : folderId } }, "No pude mover la sesi\xF3n.");
  }
  function openMenu(anchor, items) {
    const born = Date.now();
    pop.innerHTML = items.map((item, index) => item.head ? `<p class="hp-head">${esc(item.head)}</p>` : item.ask ? `<p class="hp-ask">${esc(item.ask)}<small>${esc(item.note)}</small></p>` : `<button type="button" role="menuitem" data-i="${index}" class="${item.danger ? "danger" : ""}${item.on ? " on" : ""}"${item.disabled ? " disabled" : ""}>${esc(item.text)}${item.note ? `<small>${esc(item.note)}</small>` : ""}</button>`).join("");
    pop.hidden = false;
    const box = anchor.getBoundingClientRect();
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    pop.style.left = `${Math.max(8, Math.min(box.right - width, innerWidth - width - 8))}px`;
    pop.style.top = `${box.bottom + height + 8 > innerHeight ? Math.max(8, box.top - height - 4) : box.bottom + 4}px`;
    pop.onclick = (event) => {
      const button = event.target.closest("button[data-i]");
      if (!button) return;
      if (items[0]?.ask && Date.now() - born < 400) return;
      closeMenu();
      items[Number(button.dataset.i)].act();
    };
    (items[0]?.ask ? pop.querySelector("button:last-of-type") : pop.querySelector("button"))?.focus();
  }
  function closeMenu() {
    pop.hidden = true;
    pop.innerHTML = "";
  }
  document.addEventListener("pointerdown", (event) => {
    if (!pop.hidden && !pop.contains(event.target) && !event.target.closest(".hs-more")) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!pop.hidden) closeMenu();
    else if (!ficha.hidden) closeCard();
    else if (document.body.classList.contains("hermes-drawer")) toggleDrawer(false);
  });
  const pulse = document.createElement("dialog");
  pulse.className = "hermes-pulse";
  pulse.setAttribute("aria-labelledby", "hu-title");
  document.body.append(pulse);
  const pulseState = { items: null, busy: "", note: "", failed: /* @__PURE__ */ new Map() };
  const PULSE_WORD = { open: "Sin empezar", working: "En curso", blocked: "Bloqueada", review: "Falta revisar", yours: "Te toca a vos" };
  function nameList(names) {
    const short = names.map(label);
    return short.length < 2 ? short.join("") : `${short.slice(0, -1).join(", ")} y ${short.at(-1)}`;
  }
  function paintPulse() {
    const { items, busy, note, failed } = pulseState;
    const rest = (items || []).filter((item) => item.state !== "yours");
    const free = rest.filter((item) => !item.nudged_at);
    const rows = (items || []).map((item) => {
      const yours = item.state === "yours";
      const line = yours ? item.kind === "meeting" ? "Eleg\xED una opci\xF3n" : "Ya est\xE1 entregada: revisala" : `${nameList(item.waiting_for)} \xB7 ${ago(item.since)}`;
      const action = yours ? `<button type="button" class="hu-ask" data-open="${esc(item.id)}">Abrir</button>` : item.nudged_at ? `<span class="hu-asked">${ICON.check}<span>Preguntado</span></span>` : `<button type="button" class="hu-ask" data-ask="${esc(item.id)}"${busy ? " disabled" : ""}>${busy === item.id ? "Enviando\u2026" : "Preguntar"}</button>`;
      const main = `<b>${esc(item.title)}</b><small><i class="hu-${item.state}">${PULSE_WORD[item.state]}</i> \xB7 ${esc(line)}</small>${failed.has(item.id) ? `<small class="hu-fail">${esc(failed.get(item.id))}</small>` : ""}`;
      return `<li>${item.kind === "consulta" ? `<div class="hu-main">${main}</div>` : `<button type="button" class="hu-main" data-open="${esc(item.id)}">${main}</button>`}${action}</li>`;
    }).join("");
    const body = !items ? `<p class="hu-empty">${esc(note || "Mirando qu\xE9 queda abierto\u2026")}</p>` : items.length === 0 ? '<p class="hu-empty">Todo al d\xEDa: no queda nada abierto.</p>' : `<ul>${rows}</ul>`;
    const keep = pulse.querySelector("ul")?.scrollTop || 0;
    pulse.innerHTML = `<div class="hu-card">
      <header><h2 id="hu-title">C\xF3mo va todo</h2><button type="button" class="hu-close" aria-label="Cerrar">${ICON.close}</button></header>
      ${body}
      <p class="hu-note" role="status">${items ? esc(note) : ""}</p>
      ${free.length > 1 ? `<button type="button" class="hu-all"${busy ? " disabled" : ""}>${busy === "all" ? "Preguntando\u2026" : `Preguntar por las ${free.length}`}</button>` : ""}
    </div>`;
    const scroller = pulse.querySelector("ul");
    if (scroller) scroller.scrollTop = keep;
  }
  async function openPulse() {
    Object.assign(pulseState, { items: null, busy: "", note: "", failed: /* @__PURE__ */ new Map() });
    paintPulse();
    if (!pulse.open) pulse.showModal();
    try {
      pulseState.items = (await api("/api/nudge")).items || [];
    } catch (error) {
      pulseState.note = error.message;
    }
    paintPulse();
  }
  async function pushPulse(id) {
    if (pulseState.busy) return;
    Object.assign(pulseState, { busy: id || "all", note: "", failed: /* @__PURE__ */ new Map() });
    paintPulse();
    try {
      const data = await api("/api/nudge", { method: "POST", body: id ? { id } : {} });
      const results = data.results || [];
      const later = results.filter((row) => row.told === null).length;
      const sent = results.filter((row) => row.told === true).length;
      pulseState.items = data.items || [];
      pulseState.failed = new Map(results.filter((row) => row.told === false).map((row) => [row.id, row.note || "El aviso no sali\xF3. Prob\xE1 de nuevo."]));
      pulseState.note = [
        sent ? "Listo, ya les lleg\xF3. Te contestan en cada sesi\xF3n o reuni\xF3n." : "",
        later ? `${later === 1 ? "Una lo ve" : `${later} lo ven`} cuando su IA entre a Hermes.` : ""
      ].filter(Boolean).join(" ");
    } catch (error) {
      pulseState.note = error.message;
    }
    pulseState.busy = "";
    paintPulse();
  }
  pulse.addEventListener("click", (event) => {
    if (event.target === pulse || event.target.closest(".hu-close")) return pulse.close();
    const ask = event.target.closest("[data-ask]");
    if (ask) return pushPulse(ask.dataset.ask);
    if (event.target.closest(".hu-all")) return pushPulse("");
    const open = event.target.closest("[data-open]")?.dataset.open;
    if (!open) return void 0;
    pulse.close();
    return open.startsWith("meet_") ? showMeeting(open) : showSession(open);
  });
  function rowOf(id) {
    const open = [...list.querySelectorAll(".hs-open")].find((el) => (el.dataset.task || el.dataset.meeting) === id);
    return open?.closest(".hs-row") || list;
  }
  async function putAway(id, action) {
    try {
      const data = await api("/api/shelf", { method: "POST", body: { id, action } });
      shelf.ids = data.archived || [];
      if (action === "delete") shelf.gone.add(id);
      const open = state.current === id || meet.id === id;
      if (open && action !== "restore") {
        leaveSession();
        leaveMeeting();
        bridge()?.showStage();
      }
    } catch (error) {
      window.alert(`${{ archive: "No pude archivarla.", restore: "No pude sacarla del archivo.", delete: "No pude eliminarla." }[action]} ${error.message}`);
    }
    paintSide();
  }
  function askDelete(id) {
    const meeting = id.startsWith("meet_");
    openMenu(rowOf(id), [
      {
        ask: meeting ? "\xBFEliminar esta reuni\xF3n?" : "\xBFEliminar esta sesi\xF3n?",
        note: meeting ? "Se borran sus mensajes, respuestas y archivos. No se puede deshacer. Las sesiones que abri\xF3 se quedan." : "Se borran sus mensajes y archivos. No se puede deshacer."
      },
      { text: "S\xED, eliminar para siempre", danger: true, act: () => putAway(id, "delete") },
      { text: "Cancelar", act: () => {
      } }
    ]);
  }
  function askFolder(id) {
    const here = state.places[id] || NONE;
    openMenu(rowOf(id), [
      { head: "Mover a" },
      ...state.folders.map((folder) => ({ text: folder.name, on: here === folder.id, act: () => place(id, folder.id) })),
      { text: "Sin carpeta", on: here === NONE, act: () => place(id, NONE) },
      ...state.folders.length ? [] : [{ text: "Nueva carpeta\u2026", act: () => {
        state.adding = true;
        paintSide();
      } }]
    ]);
  }
  function openOptions(id) {
    const away = archived().has(id);
    openMenu(rowOf(id), [
      away ? { text: "Sacar del archivo", act: () => putAway(id, "restore") } : { text: "Archivar", act: () => putAway(id, "archive") },
      ...away || id.startsWith("meet_") ? [] : [{ text: "Mover a una carpeta\u2026", act: () => askFolder(id) }],
      { text: "Eliminar", danger: true, act: () => askDelete(id) }
    ]);
  }
  const idOf = (target) => {
    const open = target.closest?.(".hs-row")?.querySelector(".hs-open");
    return open ? open.dataset.task || open.dataset.meeting : "";
  };
  list.addEventListener("touchstart", (event) => {
    const id = event.touches.length === 1 && !event.target.closest(".hs-more") ? idOf(event.target) : "";
    if (!id) return;
    const { clientX: x, clientY: y } = event.touches[0];
    const finger = event.target;
    let held = false;
    const timer = setTimeout(() => {
      held = true;
      navigator.vibrate?.(10);
      rowOf(id).classList?.add("held");
      openOptions(id);
    }, 480);
    const move = (moved) => {
      const touch = moved.touches[0];
      if (!held && touch && Math.hypot(touch.clientX - x, touch.clientY - y) > 10) clearTimeout(timer);
    };
    const end = (up) => {
      clearTimeout(timer);
      finger.removeEventListener("touchmove", move);
      finger.removeEventListener("touchend", end);
      finger.removeEventListener("touchcancel", end);
      list.querySelectorAll(".held").forEach((el) => el.classList.remove("held"));
      if (held && up.cancelable) up.preventDefault();
    };
    finger.addEventListener("touchmove", move, { passive: true });
    finger.addEventListener("touchend", end);
    finger.addEventListener("touchcancel", end);
  }, { passive: true });
  list.addEventListener("contextmenu", (event) => {
    const id = idOf(event.target);
    if (!id) return;
    event.preventDefault();
    if (pop.hidden) openOptions(id);
  });
  list.addEventListener("click", (event) => {
    const target = event.target;
    const open = target.closest(".hs-open");
    if (open?.dataset.meeting) {
      showMeeting(open.dataset.meeting);
      return;
    }
    if (open) {
      showSession(open.dataset.task);
      return;
    }
    const fold = target.closest(".hs-fold");
    if (fold) {
      const id = fold.dataset.fold;
      if (state.folded.has(id)) state.folded.delete(id);
      else state.folded.add(id);
      localStorage.setItem("hermes-folded", JSON.stringify([...state.folded]));
      paintSide();
      return;
    }
    const all = target.closest(".hs-showall");
    if (all) {
      state.everything.add(all.dataset.all);
      paintSide();
      return;
    }
    if (target.closest(".hs-add")) {
      state.adding = true;
      paintSide();
      return;
    }
    const options = target.closest("[data-options]");
    if (options) {
      openOptions(options.dataset.options);
      return;
    }
    const menu = target.closest("[data-folder-menu]");
    if (menu) {
      const id = menu.dataset.folderMenu;
      const folder = state.folders.find((row) => row.id === id);
      if (!folder) return;
      openMenu(menu, [
        { text: "Cambiar nombre", act: () => {
          state.renaming = id;
          paintSide();
        } },
        {
          text: "Borrar carpeta",
          danger: true,
          act: () => {
            if (!window.confirm(`\xBFBorrar la carpeta \xAB${folder.name}\xBB? Sus sesiones no se borran: quedan en \xABSin carpeta\xBB.`)) return;
            changeFolders(`/api/folders/${id}`, { method: "DELETE" }, "No pude borrar la carpeta.");
          }
        }
      ]);
    }
  });
  list.addEventListener("keydown", (event) => {
    const field = event.target;
    if (!field.matches(".hs-new, .hs-rename")) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      state.adding = false;
      state.renaming = null;
      paintSide();
    }
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    const name = field.value.trim();
    const renaming = state.renaming;
    state.adding = false;
    state.renaming = null;
    if (!name) {
      paintSide();
      return;
    }
    if (renaming) changeFolders(`/api/folders/${renaming}`, { method: "PATCH", body: { name } }, "No pude cambiar el nombre.");
    else changeFolders("/api/folders", { method: "POST", body: { name } }, "No pude crear la carpeta.");
  });
  list.addEventListener("focusout", (event) => {
    const field = event.target;
    if (!field.matches?.(".hs-new, .hs-rename")) return;
    setTimeout(() => {
      if (!field.isConnected) return;
      const name = field.value.trim();
      const renaming = state.renaming;
      state.adding = false;
      state.renaming = null;
      if (name && renaming) changeFolders(`/api/folders/${renaming}`, { method: "PATCH", body: { name } }, "No pude cambiar el nombre.");
      else if (name && !renaming) changeFolders("/api/folders", { method: "POST", body: { name } }, "No pude crear la carpeta.");
      else paintSide();
    }, 0);
  });
  list.addEventListener("dragstart", (event) => {
    const row = event.target.closest?.(".hs-row");
    if (!row) return;
    state.dragging = row.dataset.task;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", row.dataset.task);
  });
  list.addEventListener("dragover", (event) => {
    const section = event.target.closest?.(".hs-section[data-drop]");
    if (!section || !state.dragging) return;
    event.preventDefault();
    list.querySelectorAll(".hs-section.drop").forEach((el) => el !== section && el.classList.remove("drop"));
    section.classList.add("drop");
  });
  list.addEventListener("dragleave", (event) => {
    const section = event.target.closest?.(".hs-section[data-drop]");
    if (section && !section.contains(event.relatedTarget)) section.classList.remove("drop");
  });
  list.addEventListener("drop", (event) => {
    const section = event.target.closest?.(".hs-section[data-drop]");
    const id = state.dragging;
    state.dragging = null;
    list.querySelectorAll(".hs-section.drop").forEach((el) => el.classList.remove("drop"));
    if (!section || !id) return;
    event.preventDefault();
    place(id, section.dataset.drop);
  });
  list.addEventListener("dragend", () => {
    state.dragging = null;
    list.querySelectorAll(".hs-section.drop").forEach((el) => el.classList.remove("drop"));
  });
  search.addEventListener("input", () => {
    state.query = search.value;
    paintSide();
  });
  side.querySelector(".hs-top").addEventListener("click", (event) => {
    const go = event.target.closest("[data-go]")?.dataset.go;
    if (event.target.closest(".hs-hide")) toggleDrawer(false);
    if (!go) return;
    leaveSession();
    if (go === "meeting") {
      newMeeting();
      return;
    }
    if (go === "new-session") {
      newSession();
      return;
    }
    if (go === "new-agent") {
      newAgent();
      return;
    }
    if (go === "kit") {
      openKit();
      return;
    }
    if (go === "business") {
      openBusiness();
      return;
    }
    leaveMeeting();
    if (go === "chat") bridge()?.showChat();
    else bridge()?.showStage();
    toggleDrawer(false);
    paintSide();
  });
  const openNotices = () => {
    toggleDrawer(false);
    bridge()?.openPush();
  };
  side.querySelector(".hs-foot").addEventListener("click", (event) => {
    if (event.target.closest('[data-go="me"]')) openMe();
    else if (event.target.closest('[data-go="push"]')) openNotices();
  });
  const gear = side.querySelector(".hs-gear");
  gear.addEventListener("click", () => openMenu(gear, [
    { text: "Mi arquetipo", act: () => openMe() },
    { text: "Avisos y Face ID", act: openNotices }
  ]));
  scrim.addEventListener("click", () => toggleDrawer(false));
  function toggleDrawer(open) {
    const was = document.body.classList.contains("hermes-drawer");
    const next = typeof open === "boolean" ? open : !was;
    if (next !== was) slideDrawer(next);
    if (next) {
      paintSide();
      search.blur();
    }
  }
  const phone = () => !document.body.classList.contains("desktop");
  const drawerWidth = () => Math.min(innerWidth * 0.886, 380);
  const pageNow = () => [...document.querySelectorAll(".screen")].find((el) => el.getClientRects().length > 0);
  const drawerAt = () => new DOMMatrixReadOnly(getComputedStyle(scrim).transform).m41;
  let sliding = [];
  const frameAt = (x) => {
    const part = Math.max(0, Math.min(1, x / drawerWidth()));
    return { page: { transform: `translateX(${x}px)` }, scrim: { transform: `translateX(${x}px)`, opacity: part }, side: { transform: `translateX(${(part - 1) * 28}px) scale(${0.97 + part * 0.03})`, opacity: 0.2 + part * 0.8 } };
  };
  function springPath(from, to, speed) {
    const pull2 = to > from ? 0.0135 : 0.0165;
    const gap = from - to;
    const push = speed + pull2 * gap;
    const path = [];
    for (let time = 0; time <= 800; time += 1e3 / 60) {
      const x = to + (gap + push * time) * Math.exp(-pull2 * time);
      path.push(Math.max(0, Math.min(drawerWidth(), x)));
      if (time > 120 && Math.abs(x - to) < 0.4) break;
    }
    path.push(to);
    return path;
  }
  function letGo() {
    for (const el of [...document.querySelectorAll(".screen"), scrim, side]) {
      el.style.transform = "";
      el.style.opacity = "";
    }
  }
  function slideDrawer(open, speed = 0) {
    const from = drawerAt();
    sliding.forEach((one) => one.cancel());
    sliding = [];
    letGo();
    document.body.classList.toggle("hermes-drawer", open);
    if (!phone() || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.body.classList.remove("hermes-moving");
      return;
    }
    document.body.classList.add("hermes-moving");
    const path = springPath(from, open ? drawerWidth() : 0, speed).map(frameAt);
    const how = { duration: (path.length - 1) * 1e3 / 60, easing: "linear" };
    const page = pageNow();
    const mine = [page && page.animate(path.map((one) => one.page), how), scrim.animate(path.map((one) => one.scrim), how), side.animate(path.map((one) => one.side), how)].filter(Boolean);
    sliding = mine;
    mine.at(-1).onfinish = () => {
      if (sliding === mine) document.body.classList.remove("hermes-moving");
    };
  }
  let pull = null;
  function ownsSideways(target) {
    if (target.closest(".log, input, textarea, video")) return true;
    for (let el = target; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  }
  document.addEventListener("touchstart", (event) => {
    pull = null;
    const touch = event.touches[0];
    if (!phone() || event.touches.length !== 1 || !(event.target instanceof Element)) return;
    if (document.querySelector("dialog[open], .hx") || !ficha.hidden || !pop.hidden) return;
    const open = document.body.classList.contains("hermes-drawer");
    if (open ? event.target.closest("input") : !event.target.closest(".screen") || touch.clientX > EDGE && ownsSideways(event.target)) return;
    pull = { open, x: touch.clientX, y: touch.clientY, from: open ? drawerWidth() : 0, at: 0, axis: null, trail: [] };
  }, { passive: true });
  document.addEventListener("touchmove", (event) => {
    const touch = event.touches[0];
    if (!pull || !touch) return;
    const dx = touch.clientX - pull.x;
    const dy = touch.clientY - pull.y;
    if (pull.axis === null) {
      if (Math.hypot(dx, dy) < 8) return;
      const right = pull.open ? dx < 0 : dx > 0;
      if (!event.cancelable || !right || Math.abs(dx) < Math.abs(dy) * 1.2) {
        pull = null;
        return;
      }
      pull.axis = "x";
      if (sliding.some((one) => one.playState === "running")) pull.from = drawerAt() - dx;
      sliding.forEach((one) => one.cancel());
      sliding = [];
      if (!pull.open) paintSide();
      document.body.classList.add("hermes-moving");
    }
    if (event.cancelable) event.preventDefault();
    pull.at = Math.max(0, Math.min(drawerWidth(), pull.from + dx));
    pull.trail = [...pull.trail.filter((one) => event.timeStamp - one.t < 100), { t: event.timeStamp, x: touch.clientX }];
    const frame = frameAt(pull.at);
    const page = pageNow();
    if (page) Object.assign(page.style, frame.page);
    Object.assign(scrim.style, frame.scrim);
    Object.assign(side.style, frame.side);
  }, { passive: false });
  const endPull = (event) => {
    if (!pull || pull.axis !== "x") {
      pull = null;
      return;
    }
    const { at, trail } = pull;
    pull = null;
    const first = trail[0];
    const last = trail.at(-1);
    const speed = last && last.t > first.t && event.timeStamp - last.t < 100 ? (last.x - first.x) / (last.t - first.t) : 0;
    slideDrawer(Math.abs(speed) > 0.35 ? speed > 0 : at > drawerWidth() / 2, Math.max(-4, Math.min(4, speed)));
  };
  document.addEventListener("touchend", endPull);
  document.addEventListener("touchcancel", endPull);
  const lift = () => side.style.setProperty("--kb", `${document.activeElement === search && window.visualViewport ? Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop)) : 0}px`);
  window.visualViewport?.addEventListener("resize", lift);
  window.visualViewport?.addEventListener("scroll", lift);
  search.addEventListener("blur", lift);
  for (const screen of [meetScreen, session]) {
    screen.addEventListener("click", (event) => {
      if (!event.target.closest(".hv-head") || event.target.closest("button, a, input, select")) return;
      const body = screen.querySelector(".hv-body");
      if (!body || body.scrollTop < 2) return;
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (body.scrollTop > body.clientHeight * 2) body.scrollTop = body.clientHeight * 2;
      body.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
    });
  }
  function leaveSession() {
    state.current = null;
    state.detail = null;
    try {
      sessionStorage.removeItem("hermes-session");
    } catch {
    }
  }
  async function showSession(id) {
    if (!id) return;
    leaveMeeting();
    state.sessionNote = "";
    state.lastMsg = 0;
    state.current = id;
    state.detail = null;
    try {
      sessionStorage.setItem("hermes-session", id);
    } catch {
    }
    document.body.dataset.view = "session";
    toggleDrawer(false);
    paintSide();
    const task = (bridge()?.snapshot()?.tasks || []).find((row) => row.id === id);
    paintSession(task ? { task, updates: null } : null);
    await refreshSession();
  }
  async function refreshSession() {
    const id = state.current;
    if (!id) return;
    try {
      const detail = await api(`/api/sessions/${encodeURIComponent(id)}`);
      if (state.current !== id) return;
      state.detail = detail;
      state.detailAt = detail.task?.updated_at || "";
      state.lastMsg = Math.max(0, detail.settings?.first_message_id || 0, ...(detail.messages || []).map((message) => message.id));
      markSeen(id, state.lastMsg);
      paintSession(detail);
    } catch (error) {
      if (state.current === id && !state.detail) paintSession(null, error.message);
    }
  }
  function textHTML(value) {
    return esc(value).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  function paintSession(detail, failure) {
    if (paintLater(() => {
      if (state.current) paintSession(state.detail || detail, failure);
    })) return;
    const task = detail?.task;
    if (!task) {
      session.innerHTML = `<div class="hv"><header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button><div class="hv-titles"><h1>Sesi\xF3n</h1><p>${esc(failure || "Cargando\u2026")}</p></div></header></div>`;
      bindSessionHead();
      return;
    }
    const settings = detail.settings || null;
    const [word, tone] = STATUS[task.status] || STATUS.open;
    const asked = task.requested_by || "claude";
    const doer = task.claimed_by || task.assignee;
    const lead = settings?.lead || (plain(doer) === "claude" ? "Claude" : doer);
    const people = crew(task, settings).map((name) => `<button type="button" class="hv-person" data-card="${esc(name)}">${figure(name, 26)}<span>${esc(label(name))}</span></button>`).join("");
    const extra = task.context && !/^Sesión de Hermes/u.test(task.context) ? `

${task.context}` : "";
    const heard = (id, at) => (detail.messages || []).some((row) => row.id > id && row.author !== "owner") || (detail.updates || []).some((row) => Date.parse(row.created_at) > Date.parse(at) && plain(row.author) !== "owner");
    const objective = detail.meeting ? task.objective.replace(/\s*Sale de la reunión «[^]*$/u, "") : task.objective;
    const entries = [{ key: "r", at: task.created_at, author: asked, text: `${objective}${extra}`, note: bridge()?.wakeWord(detail.opening, heard(0, task.created_at)) || "" }];
    for (const update of detail.updates || []) {
      if (plain(update.author) === "owner") continue;
      entries.push({ key: `u${update.id}`, at: update.created_at, author: update.author, text: update.message, files: update.files || [], note: (STATUS[update.status] || [""])[0] });
    }
    for (const message of detail.messages || []) {
      const who = message.author === "owner" ? "owner" : message.author === "claude" ? message.agent || "Claude" : message.author === "dot" ? lead : message.agent || "Elon Bot";
      entries.push({ key: `m${message.id}`, at: message.created_at, author: who, text: message.text, files: message.attachments || [], quote: message.quote, choices: message.choices, picked: message.choices ? pickedIn(mineLater(detail.messages, message.id), `m${message.id}`) : null, note: bridge()?.wakeWord(message, heard(message.id, message.created_at)) || "" });
    }
    if (task.handoff_note) entries.push({ key: "h", at: task.handoff_note_at, author: task.handoff_note_author || doer, text: task.handoff_note, note: "Nota de relevo" });
    if (task.close_reason && !(task.status === "done" && plain(task.close_reason).startsWith("owner dio"))) {
      entries.push({ key: "c", at: task.closed_at || task.updated_at, author: asked, text: task.close_reason, note: task.close_decision === "reject" ? "La devolvi\xF3" : "La acept\xF3" });
    }
    entries.sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
    const loading = detail.updates === null;
    const held = sessionItems(entries, detail.expediente);
    const known = state.paintedMsgs[task.id];
    const fresh = new Set(known && !loading ? entries.filter((entry) => !known.has(entry.key)).map((entry) => entry.key) : []);
    if (!loading) state.paintedMsgs[task.id] = /* @__PURE__ */ new Set([...known || [], ...entries.map((entry) => entry.key)]);
    const ended = task.status === "done" ? `<p class="day"><span>Terminada \xB7 ${esc(when(task.closed_at || task.updated_at))}</span></p>` : "";
    const log = `${chatLog(loading ? entries.slice(0, 1) : entries, fresh)}${loading ? "" : ended}`;
    const wait = loading ? "Cargando la conversaci\xF3n\u2026" : entries.length > 1 ? "" : "Todav\xEDa nadie contest\xF3.";
    const how = settings?.model ? ` \xB7 ${esc(MODEL_LABEL[settings.model] || settings.model)} \xB7 ${settings.place === "web" ? window.hermesDe?.waker ? `Con ${esc(label(window.hermesDe.waker))}` : "En la nube" : `En tu Mac${settings.workdir ? `, ${esc(settings.workdir)}` : ""}`}` : "";
    const sameTask = state.paintedTask === task.id;
    state.paintedTask = task.id;
    const before = session.querySelector(".hv-body");
    const atEnd = before ? before.scrollHeight - before.scrollTop - before.clientHeight < 120 : true;
    const draft = session.querySelector(".hv-compose textarea")?.value || state.drafts[task.id] || "";
    repaint(session, `<div class="hv">
      <header class="hv-head">
        <button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button>
        <div class="hv-titles"><h1>${esc(task.title)}</h1><p><span class="hs-dot ${tone}" aria-hidden="true"></span>${esc(word)} \xB7 ${esc(label(lead))}${how} \xB7 ${esc(when(task.created_at))}</p></div>
        <div class="hv-acts">${task.status === "done" ? "" : '<button type="button" class="hv-finish">Terminar</button>'}${filesButton(held, "sesi\xF3n")}</div>
      </header>
      <div class="hv-body">
        ${detail.meeting ? `<button type="button" class="hv-meeting" data-from-meeting="${esc(detail.meeting.id)}">${ICON.back}<span>De la reuni\xF3n \xAB${esc(detail.meeting.topic)}\xBB</span></button>` : ""}
        <div class="hv-people" aria-label="Qui\xE9nes trabajan en esta sesi\xF3n">${people}</div>
        ${stepsHTML(detail.expediente, task)}
        ${log}${wait ? `<p class="hv-wait">${wait}</p>` : ""}
        ${state.sessionNote ? `<p class="hm-error" role="status">${esc(state.sessionNote)}</p>` : ""}
      </div>
      <footer class="hv-foot hv-compose">
        <label class="hv-to" for="hv-text">Le escrib\xEDs a ${esc(label(lead))}</label>
        ${state.replies[task.id] ? `<div class="hv-replying">${ICON.reply}<span><b>Respondiendo a ${esc(state.replies[task.id].author)}</b><span>${esc(state.replies[task.id].text)}</span></span><button type="button" class="hv-unreply" aria-label="No responder a esa burbuja">${ICON.close}</button></div>` : ""}
        <div class="hv-field"><textarea id="hv-text" rows="1" maxlength="4000" placeholder="Escrib\xED en esta sesi\xF3n\u2026">${esc(draft)}</textarea>
          <button type="button" class="ns-send hv-send" aria-label="Enviar"${draft.trim() ? "" : " disabled"}>${ICON.send}</button></div>
      </footer>
    </div>`, sameTask);
    const body = session.querySelector(".hv-body");
    if (body && (!sameTask || state.stick)) body.scrollTop = body.scrollHeight;
    else if (body && fresh.size && atEnd) body.scrollTo({ top: body.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    bindSessionHead();
    session.querySelectorAll("[data-card]").forEach((button) => {
      button.addEventListener("click", () => openCard(button.dataset.card));
    });
    session.querySelector(".hv-folder")?.addEventListener("click", () => openViewer(held, { title: "Archivos de la sesi\xF3n", about: task.title }));
    session.querySelector("[data-part-of]")?.addEventListener("click", (event) => showSession(event.currentTarget.dataset.partOf));
    session.querySelector("[data-from-meeting]")?.addEventListener("click", (event) => showMeeting(event.currentTarget.dataset.fromMeeting));
    bindReplies(session.querySelector(".hv-log"), (ref) => {
      const quote = state.quotables[ref];
      if (!quote) return;
      state.replies[task.id] = quote;
      paintSession(state.detail || detail);
      session.querySelector("#hv-text")?.focus();
    });
    bindChoices(session, (ref, text) => {
      const quote = state.quotables[ref];
      if (!quote) return;
      const kept = state.drafts[task.id] || "";
      state.replies[task.id] = quote;
      sendInSession(task.id, text).then(() => {
        if (!kept || state.drafts[task.id]) return;
        state.drafts[task.id] = kept;
        if (state.current === task.id && state.detail) paintSession(state.detail);
      });
    }, (ref) => {
      const quote = state.quotables[ref];
      if (!quote) return;
      state.replies[task.id] = quote;
      paintSession(state.detail || detail);
      session.querySelector("#hv-text")?.focus();
    });
    session.querySelector(".hv-unreply")?.addEventListener("click", () => {
      delete state.replies[task.id];
      paintSession(state.detail || detail);
      session.querySelector("#hv-text")?.focus();
    });
    const area = session.querySelector("#hv-text");
    const send = session.querySelector(".hv-send");
    const fit = () => {
      area.style.height = "auto";
      area.style.height = `${Math.min(area.scrollHeight, 160)}px`;
    };
    fit();
    area.addEventListener("input", () => {
      state.drafts[task.id] = area.value;
      send.disabled = !area.value.trim() || state.sending;
      fit();
    });
    area.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
        event.preventDefault();
        sendInSession(task.id, area.value);
      }
    });
    send.addEventListener("click", () => sendInSession(task.id, area.value));
    session.querySelector(".hv-finish")?.addEventListener("click", async () => {
      if (!window.confirm("\xBFTerminar esta sesi\xF3n? Pasa a \xABLista\xBB. Pod\xE9s seguir ley\xE9ndola cuando quieras.")) return;
      try {
        await api(`/api/sessions/${encodeURIComponent(task.id)}/finish`, { method: "POST", body: {} });
        state.sessionNote = "";
      } catch (error) {
        state.sessionNote = error.message;
      }
      refreshSession();
    });
  }
  const DAY_NAMES = ["domingo", "lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado"];
  function dayWord(date) {
    const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const gap = Math.round((start(/* @__PURE__ */ new Date()) - start(date)) / 864e5);
    if (gap === 0) return "Hoy";
    if (gap === 1) return "Ayer";
    if (gap > 1 && gap < 7) return DAY_NAMES[date.getDay()].replace(/^./u, (letter) => letter.toUpperCase());
    return date.toLocaleDateString("es", { day: "numeric", month: "long" });
  }
  function filesOf(files) {
    return (files || []).map((file) => /^image\/(png|jpeg|webp|gif)$/u.test(file.mime || "") ? `<a class="shot" href="${esc(file.url)}" target="_blank" rel="noopener" data-mime="${esc(file.mime)}" data-name="${esc(file.name)}"><img src="${esc(file.url)}" alt="${esc(file.name)}" loading="lazy" /></a>` : /^video\//u.test(file.mime || "") ? `<video class="clip" src="${esc(file.url)}" controls playsinline preload="metadata" aria-label="${esc(file.name)}"></video>` : `<a class="doc${/^text\/html/u.test(file.mime || "") ? " page" : ""}" href="${esc(file.url)}" target="_blank" rel="noopener" data-mime="${esc(file.mime)}" data-name="${esc(file.name)}"><i aria-hidden="true">${/^text\/html/u.test(file.mime || "") ? "\u25B6" : "\u25A4"}</i><span>${esc(file.name)}</span>${/^text\/html/u.test(file.mime || "") ? "<em>Probar</em>" : ""}</a>`).join("");
  }
  function stepsHTML(exp, task) {
    if (!exp) return "";
    if (exp.part_of) return `<button type="button" class="hv-meeting" data-part-of="${esc(exp.part_of.id)}">${ICON.back}<span>Parte de \xAB${esc(exp.part_of.title)}\xBB: ah\xED est\xE1n los pasos</span></button>`;
    const mark = { ok: "\u2713", bad: "!", wait: "", "": "" };
    const files = exp.files || [];
    const small = files.map((file) => /^image\/(png|jpeg|webp|gif)$/u.test(file.mime || "") ? `<a class="exp-shot" href="${esc(file.url)}" target="_blank" rel="noopener"><img src="${esc(file.url)}" alt="${esc(file.name)}" loading="lazy" /></a>` : `<a class="exp-doc" href="${esc(file.url)}" target="_blank" rel="noopener" data-mime="${esc(file.mime)}" data-name="${esc(file.name)}"><span aria-hidden="true">\u25A4</span> ${esc(file.name)}</a>`).join("");
    const rows = window.hermesBridge.expedienteSteps(exp, task.status === "done").map(([name, how, words]) => {
      const said = name === "Pedido" ? `${label(task.requested_by || "claude")}, ${when(task.created_at)}` : words;
      return `<li class="${how}"><i aria-hidden="true">${mark[how]}</i><div><b>${esc(name)}</b><span>${esc(said)}</span>${name === "Archivo" && small ? `<div class="exp-files">${small}</div>` : ""}</div></li>`;
    });
    return `<ol class="hv-exp" aria-label="Pasos del pedido">${rows.join("")}</ol>`;
  }
  function quoteHTML(quote) {
    if (!quote?.text) return "";
    return `<span class="bub-quote"><b>${esc(quote.author || "")}</b><span>${esc(quote.text)}</span></span>`;
  }
  function bindReplies(root, onReply) {
    if (!root) return;
    let drag = null;
    root.addEventListener("click", (event) => {
      const button = event.target.closest(".bub-reply");
      if (button) {
        onReply(button.dataset.reply);
        return;
      }
      const bub = event.target.closest(".bub[data-ref]");
      if (!bub || event.target.closest("a, video")) return;
      const was = bub.classList.contains("tapped");
      root.querySelectorAll(".bub.tapped").forEach((el) => el.classList.remove("tapped"));
      if (!was) bub.classList.add("tapped");
    });
    const lineAt = (touch) => [...root.querySelectorAll(".bub[data-ref]")].find((bub) => {
      const box = bub.getBoundingClientRect();
      return touch.clientY >= box.top && touch.clientY <= box.bottom;
    });
    root.addEventListener("touchstart", (event) => {
      const touch = event.touches[0];
      const edge = !document.body.classList.contains("desktop") && touch.clientX <= EDGE;
      const bub = event.touches.length === 1 && !edge && !event.target.closest("button, video") ? lineAt(touch) : null;
      drag = bub ? { bub, x: touch.clientX, y: touch.clientY, dx: 0, axis: null, at: event.timeStamp } : null;
    }, { passive: true });
    root.addEventListener("touchmove", (event) => {
      const touch = event.touches[0];
      if (!drag || !touch) return;
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (drag.axis === null) {
        if (Math.hypot(dx, dy) < 6) return;
        drag.axis = event.cancelable && dx > Math.abs(dy) * 0.8 ? "x" : "y";
      }
      if (drag.axis !== "x") return;
      if (event.cancelable) event.preventDefault();
      swipe.at = Date.now();
      drag.dx = Math.max(0, Math.min(dx, SWIPE_MAX));
      drag.bub.classList.remove("new");
      drag.bub.classList.add("swiping");
      drag.bub.style.transform = `translateX(${drag.dx}px)`;
      drag.bub.style.setProperty("--pull", String(Math.min(1, drag.dx / SWIPE_ENOUGH)));
      const ready = drag.dx >= SWIPE_ENOUGH;
      if (ready && !drag.bub.classList.contains("will-reply") && navigator.vibrate) navigator.vibrate(10);
      drag.bub.classList.toggle("will-reply", ready);
    }, { passive: false });
    const end = (event) => {
      if (!drag) return;
      const { bub, dx, axis, at } = drag;
      drag = null;
      if (axis !== "x") return;
      const answers = event.type === "touchend" && (dx >= SWIPE_ENOUGH || dx >= 24 && event.timeStamp - at < 260);
      if (answers) bub.classList.add("will-reply");
      bub.style.transition = "transform 260ms cubic-bezier(.2, .9, .25, 1.2)";
      bub.style.transform = "";
      setTimeout(() => {
        bub.style.transition = "";
        bub.classList.remove("swiping", "will-reply");
        bub.style.removeProperty("--pull");
        if (!answers) letPaint();
      }, 260);
      if (answers) {
        setTimeout(() => {
          letPaint();
          onReply(bub.dataset.ref);
        }, 140);
      }
    };
    root.addEventListener("touchend", end);
    root.addEventListener("touchcancel", end);
  }
  const EDGE = 28;
  const SWIPE_ENOUGH = 44;
  const SWIPE_MAX = 72;
  const swipe = { at: 0, later: null };
  function paintLater(paint) {
    if (Date.now() - swipe.at > 3e3) return false;
    swipe.later = paint;
    return true;
  }
  function letPaint() {
    const { later } = swipe;
    swipe.at = 0;
    swipe.later = null;
    later?.();
  }
  function mineLater(messages, id) {
    return (messages || []).filter((message) => message.author === "owner" && message.id > id);
  }
  function chatLog(entries, fresh = /* @__PURE__ */ new Set(), answerable = true) {
    let html = "";
    let day = "";
    let group = null;
    const close = () => {
      if (!group) return;
      html += `<span class="meta">${esc(group.meta)}</span></div></div>`;
      group = null;
    };
    for (const entry of entries) {
      const at = new Date(entry.at);
      const mine = plain(entry.author) === "owner";
      const key = mine ? "owner" : plain(label(entry.author));
      const today = dayWord(at);
      if (today !== day) {
        close();
        day = today;
        html += `<p class="day"><span>${esc(today)}</span></p>`;
      }
      if (!group || group.key !== key || at - group.last > 5 * 6e4) {
        close();
        group = { key, last: at, meta: "" };
        html += mine ? '<div class="grp mine"><div class="stack">' : `<div class="grp"><span class="ava${key === "claude" ? " ava-claude" : ""}" title="${esc(label(entry.author))}">${figure(entry.author, 28)}</span><div class="stack"><span class="who-name">${esc(label(entry.author))}</span>`;
      }
      group.last = at;
      group.meta = [at.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" }), entry.note].filter(Boolean).join(" \xB7 ");
      const text = entry.text ? textHTML(entry.text) : "";
      const files = filesOf(entry.files);
      const quoted = quoteHTML(entry.quote);
      let reply = "";
      if (!mine && answerable) {
        state.quotables[entry.key] = { author: label(entry.author), text: entry.text || "Archivo adjunto", ref: entry.key };
        reply = `<button type="button" class="bub-reply" data-reply="${esc(entry.key)}" aria-label="Responder a ${esc(label(entry.author))}">${ICON.reply}</button>`;
      }
      html += `<div class="bub${fresh.has(entry.key) ? " new" : ""}${text || quoted ? "" : " only-files"}"${mine || !answerable ? "" : ` data-ref="${esc(entry.key)}"`}>${quoted}${text ? `<span class="said-text">${text}</span>` : ""}${files}${reply}</div>`;
      if (!mine && entry.choices?.length) {
        state.quotables[entry.key] = { author: label(entry.author), text: entry.text || "Archivo adjunto", ref: entry.key };
        html += choicesHTML(entry.key, entry.choices, entry.picked ?? null);
      }
    }
    close();
    return `<div class="log hv-log">${html}</div>`;
  }
  async function sendInSession(taskId, raw) {
    var _a;
    const text = String(raw || "").trim();
    if (!text || state.sending) return;
    state.sending = true;
    state.sessionNote = "";
    const send = session.querySelector(".hv-send");
    if (send) send.disabled = true;
    const area = session.querySelector("#hv-text");
    if (area) {
      area.value = "";
      area.style.height = "auto";
    }
    state.drafts[taskId] = "";
    const quote = state.replies[taskId] || null;
    delete state.replies[taskId];
    session.querySelector(".hv-replying")?.remove();
    const log = session.querySelector(".hv-log");
    const ghost = document.createElement("div");
    ghost.className = "grp mine pending";
    ghost.innerHTML = `<div class="stack"><div class="bub new">${quoteHTML(quote)}<span class="said-text">${textHTML(text)}</span></div><span class="meta">Enviando\u2026</span></div>`;
    log?.appendChild(ghost);
    const body = session.querySelector(".hv-body");
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    try {
      const sent = await api(`/api/sessions/${encodeURIComponent(taskId)}/messages`, { method: "POST", body: { text, quote } });
      if (sent?.message?.id) ((_a = state.paintedMsgs)[taskId] || (_a[taskId] = /* @__PURE__ */ new Set())).add(`m${sent.message.id}`);
    } catch (error) {
      ghost.remove();
      if (quote) state.replies[taskId] = quote;
      state.drafts[taskId] = text;
      if (area && !area.value) area.value = text;
      state.sessionNote = error.message;
    }
    state.sending = false;
    state.stick = true;
    await refreshSession();
    state.stick = false;
  }
  const ns = { options: null, seats: null, picked: /* @__PURE__ */ new Set(), more: false, text: "", busy: false, note: "" };
  function nsPref(key, fallback) {
    try {
      return localStorage.getItem(`hermes-ns-${key}`) || fallback;
    } catch {
      return fallback;
    }
  }
  function nsSave(key, value) {
    try {
      localStorage.setItem(`hermes-ns-${key}`, value);
    } catch {
    }
  }
  function nsLead() {
    const others = [...ns.picked].filter((name) => name !== "Claude");
    if (others.length === 1 && !ns.picked.has("Claude")) return { claude: false, agent: others[0], text: `Directo a ${label(others[0])}, sin pasar por nadie` };
    if (!ns.picked.size) return { claude: true, text: "Claude decide qui\xE9n lo hace" };
    if (!others.length) return { claude: true, text: "Solo Claude" };
    return { claude: true, text: `Claude dirige y reparte entre ${others.map(label).join(", ")}` };
  }
  function workdirMenu(anchor, options, current, pick, withNone) {
    const pending = new Set(options?.pending || []);
    openMenu(anchor, [
      { head: "Carpeta de trabajo" },
      ...withNone ? [{ text: "Ninguna", on: !current, act: () => pick("") }] : [],
      ...(options?.workdirs || []).map((name) => ({ text: name, on: name === current, note: pending.has(name) ? "La est\xE1 creando tu Mac" : "", act: () => pick(name) })),
      { text: "Nueva carpeta\u2026", note: "Se crea en Documentos de tu Mac", act: () => newWorkdir(pick) }
    ]);
  }
  async function newWorkdir(pick) {
    const name = (window.prompt("Nombre de la carpeta nueva. Tu Mac la crea en Documentos.") || "").trim();
    if (!name) return;
    try {
      const fresh = await api("/api/sessions/workdirs", { method: "POST", body: { name } });
      ns.options = fresh;
      if (na.options) na.options = { ...na.options, workdirs: fresh.workdirs, pending: fresh.pending };
      const made = fresh.workdirs.find((row) => plain(row) === plain(name)) || name;
      pick(made);
    } catch (error) {
      window.alert(`No pude crear la carpeta. ${error.message}`);
    }
  }
  async function loadSeats() {
    const before = JSON.stringify(meet.seats);
    let seats;
    try {
      [{ seats = [] }] = await Promise.all([api("/api/meetings/seats"), bridge()?.reloadBots()]);
    } catch (error) {
      if (meet.seats) return false;
      throw error;
    }
    if (JSON.stringify(seats) === before) return false;
    meet.seats = seats;
    const here = /* @__PURE__ */ new Set(["Claude", ...seats.map((seat) => seat.agent)]);
    [meet.picked, ns.picked].forEach((picked) => picked.forEach((name) => {
      if (!here.has(name)) picked.delete(name);
    }));
    return true;
  }
  function keepWriting(selector, paint) {
    const { activeElement: was } = document;
    const at = was?.matches?.(selector) ? [was.selectionStart, was.selectionEnd] : null;
    paint();
    if (!at) return;
    const box = document.querySelector(selector);
    box?.focus();
    box?.setSelectionRange(...at);
  }
  async function newSession() {
    leaveSession();
    leaveMeeting();
    ns.note = "";
    document.body.dataset.view = "new-session";
    toggleDrawer(false);
    paintSide();
    paintNewSession();
    const first = !ns.options || !meet.seats;
    const loads = [loadSeats()];
    if (!ns.options) loads.push(api("/api/sessions/options").then((data) => {
      ns.options = data;
    }));
    let changed = false;
    try {
      [changed] = await Promise.all(loads);
    } catch (error) {
      ns.note = error.message;
    }
    if (!first && !changed) return;
    if (document.body.dataset.view === "new-session") keepWriting("#ns-text", paintNewSession);
    if (first) nsScreen.querySelector("#ns-text")?.focus();
  }
  function leadPlace(options) {
    return options?.cloud ? nsPref("place", "web") : "local";
  }
  function leadBody(options) {
    return { model: nsPref("model", "opus"), workdir: nsPref("workdir", options?.workdirs?.[0] || ""), place: leadPlace(options) };
  }
  function pillHTML(kind, icon, text, aria) {
    return `<button type="button" class="ns-chip" data-chip="${kind}" aria-haspopup="menu" aria-label="${esc(aria)}: ${esc(text)}" title="${esc(aria)}">${icon}<span>${esc(text)}</span>${ICON.chevron}</button>`;
  }
  function leadPills(options, middle = "") {
    if (!options) return middle;
    const local = leadPlace(options) === "local";
    const model = nsPref("model", "opus");
    return `${pillHTML("place", local ? ICON.laptop : ICON.cloud, local ? "En tu Mac" : options.waker ? `Con ${label(options.waker)}` : "En la nube", "D\xF3nde trabaja Claude")}
        ${local ? pillHTML("workdir", ICON.dir, nsPref("workdir", options.workdirs?.[0] || "") || "Elegir carpeta", "Carpeta de trabajo") : ""}
        ${middle}<span class="ns-spacer"></span>${pillHTML("model", "", MODEL_LABEL[model] || model, "Modelo")}`;
  }
  function bindLeadPills(root, options, repaintIt) {
    if (!options) return;
    const pick = (key, value) => {
      nsSave(key, value);
      repaintIt();
    };
    const place2 = leadPlace(options);
    const model = nsPref("model", "opus");
    const menus = {
      workdir: (button) => workdirMenu(button, options, nsPref("workdir", options.workdirs?.[0] || ""), (name) => pick("workdir", name), false),
      place: (button) => openMenu(button, [
        { head: "D\xF3nde trabaja Claude" },
        ...options.cloud ? [{ text: options.waker ? `${label(options.waker)} lo abre` : "En la nube", on: place2 === "web", act: () => pick("place", "web") }] : [],
        { text: "En tu Mac", note: "Para trabajar en tus archivos", on: place2 === "local", act: () => pick("place", "local") }
      ]),
      model: (button) => openMenu(button, [{ head: "Modelo" }, ...options.models.map((row) => ({ text: row.label, on: row.id === model, act: () => pick("model", row.id) }))])
    };
    root.querySelectorAll("[data-chip]").forEach((button) => {
      if (menus[button.dataset.chip]) button.addEventListener("click", () => menus[button.dataset.chip](button));
    });
  }
  function nsReady() {
    return ns.text.trim().length > 0 && !ns.busy;
  }
  function paintNewSession() {
    const seats = meet.seats || [];
    const featured = seats.filter((seat) => seat.featured);
    const others = seats.filter((seat) => !seat.featured);
    const lead = nsLead();
    const card = (seat) => {
      const on = ns.picked.has(seat.agent);
      return `<button type="button" class="ns-agent${on ? " on" : ""}" data-pick="${esc(seat.agent)}" aria-pressed="${on}">
        <span class="ns-fig">${figure(seat.agent, 52)}${on ? `<span class="ns-check" aria-hidden="true">${ICON.check}</span>` : ""}</span>
        <span class="ns-name">${esc(label(seat.agent))}</span><span class="ns-role">${esc(seat.agent === "Claude" ? "La cabeza" : seat.platform)}</span></button>`;
    };
    const chip = (seat) => {
      const on = ns.picked.has(seat.agent);
      return `<button type="button" class="hm-chip${on ? " on" : ""}" data-pick="${esc(seat.agent)}" aria-pressed="${on}">${figure(seat.agent, 22)}<span>${esc(label(seat.agent))}</span></button>`;
    };
    const options = ns.options;
    const folder = nsPref("folder", "");
    const folderName = state.folders.find((row) => row.id === folder)?.name || "Sin carpeta";
    const leadPlatform = seats.find((seat) => seat.agent === lead.agent)?.platform;
    const fixedBy = { ChatGPT: "ChatGPT", Codex: "Codex", Claude: "su ficha", Gemini: "Gemini" }[leadPlatform] || "Grok Bot";
    const settingsRow = `<div class="ns-settings" role="group" aria-label="Ajustes de la sesi\xF3n">
        ${lead.claude ? leadPills(options, pillHTML("folder", ICON.tray, folderName, "Guardar en")) : `${pillHTML("folder", ICON.tray, folderName, "Guardar en")}<span class="ns-spacer"></span><span class="ns-fixed">El modelo lo fija ${esc(fixedBy)}</span>`}
      </div>`;
    nsScreen.innerHTML = `<div class="hv">
      <header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button>
        <div class="hv-titles"><h1>Nueva sesi\xF3n</h1><p>Eleg\xED qui\xE9n te ayuda. Claude dirige si son varias o ninguna.</p></div></header>
      <div class="hv-body">
        <div class="ns-agents" role="group" aria-label="Qui\xE9n te ayuda">
          ${seats.length ? featured.map(card).join("") : `<p class="hm-muted">${esc(ns.note || "Cargando el equipo\u2026")}</p>`}
          ${others.length ? `<button type="button" class="ns-agent ns-more" aria-expanded="${ns.more}"><span class="ns-fig ns-plus">${ICON.plus}</span><span class="ns-name">${ns.more ? "Menos IAs" : "M\xE1s IAs"}</span><span class="ns-role">${others.length} m\xE1s</span></button>` : ""}
        </div>
        ${ns.more ? `<div class="hm-pick ns-others">${others.map(chip).join("")}</div>` : ""}
        <p class="ns-hello">\xBFQu\xE9 sigue, ${esc(owner())}?</p>
        <div class="ns-box">
          <label class="ns-lead" for="ns-text">${esc(lead.text)}</label>
          <textarea id="ns-text" rows="1" maxlength="4000" placeholder="Contale a tu equipo qu\xE9 necesit\xE1s\u2026">${esc(ns.text)}</textarea>
          <div class="ns-row"><span class="ns-hint">${matchMedia("(pointer: fine)").matches ? "Enter env\xEDa \xB7 May\xFAs+Enter, otra l\xEDnea" : ""}</span>
            <button type="button" class="ns-send" aria-label="Empezar la sesi\xF3n"${nsReady() ? "" : " disabled"}>${ICON.send}</button></div>
        </div>
        ${settingsRow}
        ${ns.note && seats.length ? `<p class="hm-error" role="alert">${esc(ns.note)}</p>` : ""}
      </div>
    </div>`;
    nsScreen.querySelector(".hv-back").addEventListener("click", () => {
      bridge()?.showStage();
      paintSide();
    });
    nsScreen.querySelectorAll("[data-pick]").forEach((button) => {
      button.addEventListener("click", () => {
        const name = button.dataset.pick;
        if (ns.picked.has(name)) ns.picked.delete(name);
        else ns.picked.add(name);
        paintNewSession();
      });
    });
    nsScreen.querySelector(".ns-more")?.addEventListener("click", () => {
      ns.more = !ns.more;
      paintNewSession();
    });
    const pick = (key, value) => {
      nsSave(key, value);
      paintNewSession();
      nsScreen.querySelector("#ns-text")?.focus();
    };
    bindLeadPills(nsScreen, options, () => {
      paintNewSession();
      nsScreen.querySelector("#ns-text")?.focus();
    });
    nsScreen.querySelector('[data-chip="folder"]')?.addEventListener("click", (event) => openMenu(event.currentTarget, [
      { head: "Guardar en" },
      { text: "Sin carpeta", on: !folder, act: () => pick("folder", "") },
      ...state.folders.map((row) => ({ text: row.name, on: row.id === folder, act: () => pick("folder", row.id) }))
    ]));
    const area = nsScreen.querySelector("#ns-text");
    const send = nsScreen.querySelector(".ns-send");
    const fit = () => {
      area.style.height = "auto";
      area.style.height = `${Math.min(area.scrollHeight, Math.round(window.innerHeight * 0.45))}px`;
    };
    fit();
    area.addEventListener("input", () => {
      ns.text = area.value;
      send.disabled = !nsReady();
      fit();
    });
    area.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
        event.preventDefault();
        startSession();
      }
    });
    send.addEventListener("click", startSession);
  }
  async function startSession() {
    if (!nsReady()) return;
    const lead = nsLead();
    const options = ns.options;
    ns.busy = true;
    ns.note = "";
    const body = {
      text: ns.text.trim(),
      agents: [...ns.picked],
      folder_id: nsPref("folder", "") || null,
      ...lead.claude ? leadBody(options) : {}
    };
    paintNewSession();
    try {
      const data = await api("/api/sessions", { method: "POST", body });
      ns.busy = false;
      ns.text = "";
      ns.picked = /* @__PURE__ */ new Set();
      await loadFolders();
      showSession(data.task.id);
    } catch (error) {
      ns.busy = false;
      ns.note = error.message;
      paintNewSession();
    }
  }
  function bindSessionHead() {
    session.querySelector(".hv-back")?.addEventListener("click", () => {
      leaveSession();
      bridge()?.showStage();
      paintSide();
    });
  }
  async function openCard(name) {
    if (!name) return;
    state.editingArquetipo = false;
    state.askingRoutine = false;
    state.card = { agent: label(name), loading: true };
    paintCard();
    try {
      state.card = await api(`/api/agents/card?name=${encodeURIComponent(name)}`);
    } catch (error) {
      state.card = { agent: label(name), failure: error.message };
    }
    paintCard();
  }
  function closeCard() {
    ficha.hidden = true;
    document.body.classList.remove("hermes-card");
    state.card = null;
  }
  function paintCard() {
    const card = state.card;
    if (!card) return;
    ficha.hidden = false;
    document.body.classList.add("hermes-card");
    ficha.setAttribute("aria-label", `Ficha de ${card.agent}`);
    const head = `<button type="button" class="round hf-close" aria-label="Cerrar la ficha">${ICON.close}</button>
      <div class="hf-face">${figure(card.agent, 84)}</div><h2>${esc(label(card.agent))}</h2>${card.job ? `<p class="hf-job">${esc(card.job)}</p>` : ""}`;
    if (card.loading || card.failure) {
      ficha.innerHTML = `${head}<p class="hf-note">${esc(card.failure || "Cargando la ficha\u2026")}</p>`;
      ficha.querySelector(".hf-close").addEventListener("click", closeCard);
      return;
    }
    const editable = Boolean(card.routines_editable);
    const routineRow = (row) => {
      const words = `<span><strong>${esc(row.name)}</strong>${row.when ? `<small>${esc(row.when)}</small>` : ""}${row.pending ? '<small class="hf-pending">Pedido a Elon Bot</small>' : ""}</span>`;
      return editable ? `<button type="button" class="hf-routine hf-flip" role="switch" aria-checked="${row.on}" data-routine="${esc(row.name)}" data-on="${row.on}">${words}<span class="hf-switch${row.on ? " on" : ""}${row.pending ? " wait" : ""}" aria-hidden="true"></span></button>` : `<div class="hf-routine">${words}<span class="hf-switch${row.on ? " on" : ""}" role="img" aria-label="${row.on ? "Activa" : "Pausada"}"></span></div>`;
    };
    const asked = (card.routine_requests || []).map((row) => `<div class="hf-routine"><span><strong>${esc(row.text)}</strong><small class="hf-pending">Rutina nueva pedida a Elon Bot</small></span></div>`).join("");
    const routines = `${(card.routines || []).length ? card.routines.map(routineRow).join("") : `<p class="hf-text hf-muted">${card.platform === "Grok Bot" ? "Grok Bot todav\xEDa no manda sus rutinas." : "Sin rutinas."}</p>`}${asked}${!editable ? "" : state.askingRoutine ? `<textarea class="hf-edit hf-routine-ask" rows="3" maxlength="600" aria-label="Rutina nueva" placeholder="Qu\xE9 tiene que hacer y cu\xE1ndo. Ej.: revisar las rese\xF1as de negocio todos los d\xEDas a las 9:00"></textarea>
           <div class="hf-actions"><button type="button" class="hf-cancel hf-routine-cancel">Cancelar</button><button type="button" class="hf-save hf-routine-send">Ped\xEDrsela a Elon Bot</button></div>` : '<button type="button" class="hf-add-routine">+ Pedir una rutina nueva</button>'}`;
    const notes = (card.learned || []).map((note) => `<li><strong>${esc(note.topic)}</strong><span>${esc(note.text)}</span></li>`).join("");
    const arquetipo = state.editingArquetipo ? `<textarea class="hf-edit" rows="7" maxlength="4000" aria-label="C\xF3mo lo vas armando">${esc(card.arquetipo)}</textarea>
         <div class="hf-actions"><button type="button" class="hf-cancel">Cancelar</button><button type="button" class="hf-save">Guardar</button></div>` : card.arquetipo ? `<p class="hf-text">${esc(card.arquetipo)}</p>` : '<p class="hf-text hf-muted">Todav\xEDa no le escribiste instrucciones. Lo que pongas aqu\xED lo lee Claude antes de pasarle trabajo.</p>';
    ficha.innerHTML = `${head}
      <span class="hf-from">Tra\xEDdo de ${esc(card.source)}${card.synced_at ? ` \xB7 ${esc(ago(card.synced_at))}` : ""}</span>
      <h3>Acerca de</h3><p class="hf-box">${esc(card.about)}${card.platform === "Grok Bot" && card.about_from !== "Grok Bot" ? '<span class="hf-hint">De la ficha de Hermes, hasta que Grok Bot mande la suya.</span>' : ""}</p>
      <h3>Arquetipo</h3>
      <div class="hf-box hf-arq">
        <div class="hf-sub"><h4>C\xF3mo lo vas armando</h4>${state.editingArquetipo ? "" : `<button type="button" class="hf-pen" aria-label="Editar c\xF3mo lo vas armando">${ICON.pencil}<span>Editar</span></button>`}</div>
        ${arquetipo}
        ${card.does_not ? `<h4>Lo que no le toca</h4><p class="hf-text">${esc(card.does_not)}</p>` : ""}
        <h4>Lo que va aprendiendo</h4>
        ${notes ? `<ul class="hf-notes">${notes}</ul>` : '<p class="hf-text hf-muted">Todav\xEDa no guard\xF3 notas en la memoria com\xFAn de Hermes.</p>'}
      </div>
      <h3>Rutinas</h3>
      <div class="hf-box hf-routines">${routines}</div>
      <h3>D\xF3nde trabaja</h3>
      <p class="hf-box">${esc(card.where || "")}<span class="hf-hint">${card.last_seen ? `\xDAltima se\xF1al en Hermes: ${esc(ago(card.last_seen))}.` : "Todav\xEDa no dio se\xF1ales en Hermes."} ${esc(card.answers)}</span></p>
      ${card.own ? '<button type="button" class="hf-remove">Quitar agente</button>' : ""}`;
    ficha.querySelector(".hf-close").addEventListener("click", closeCard);
    const askRoutine = async (body, failNote) => {
      try {
        const answer = await api("/api/agents/routine", { method: "POST", body: { name: card.agent, ...body } });
        state.card = answer.card;
        state.askingRoutine = false;
      } catch (error) {
        window.alert(`${failNote} ${error.message}`);
      }
      paintCard();
    };
    ficha.querySelectorAll(".hf-flip").forEach((button) => {
      button.addEventListener("click", () => {
        const on = button.dataset.on !== "true";
        button.querySelector(".hf-switch").classList.toggle("on", on);
        button.disabled = true;
        askRoutine({ routine: button.dataset.routine, on }, "No pude ped\xEDrselo a Elon Bot.");
      });
    });
    ficha.querySelector(".hf-add-routine")?.addEventListener("click", () => {
      state.askingRoutine = true;
      paintCard();
      ficha.querySelector(".hf-routine-ask")?.focus();
    });
    ficha.querySelector(".hf-routine-cancel")?.addEventListener("click", () => {
      state.askingRoutine = false;
      paintCard();
    });
    ficha.querySelector(".hf-routine-send")?.addEventListener("click", (event) => {
      const text = ficha.querySelector(".hf-routine-ask").value.trim();
      if (!text) return;
      event.currentTarget.disabled = true;
      event.currentTarget.textContent = "Pidiendo\u2026";
      askRoutine({ text }, "No pude pedir la rutina.");
    });
    ficha.querySelector(".hf-remove")?.addEventListener("click", async () => {
      if (!window.confirm(`\xBFQuitar a \xAB${label(card.agent)}\xBB del equipo? Sus tarjetas y mensajes quedan en el tablero.`)) return;
      try {
        await api("/api/agents/remove", { method: "POST", body: { name: card.agent } });
        closeCard();
        meet.seats = null;
        bridge()?.reloadBots();
      } catch (error) {
        window.alert(`No pude quitarlo. ${error.message}`);
      }
    });
    ficha.querySelector(".hf-pen")?.addEventListener("click", () => {
      state.editingArquetipo = true;
      paintCard();
      ficha.querySelector(".hf-edit")?.focus();
    });
    ficha.querySelector(".hf-cancel")?.addEventListener("click", () => {
      state.editingArquetipo = false;
      paintCard();
    });
    ficha.querySelector(".hf-save")?.addEventListener("click", async () => {
      const text = ficha.querySelector(".hf-edit").value;
      const button = ficha.querySelector(".hf-save");
      button.disabled = true;
      button.textContent = "Guardando\u2026";
      try {
        state.card = await api("/api/agents/arquetipo", { method: "PUT", body: { name: card.agent, text } });
        state.editingArquetipo = false;
      } catch (error) {
        window.alert(`No pude guardar el arquetipo. ${error.message}`);
      }
      paintCard();
    });
  }
  document.addEventListener("click", (event) => {
    const actor = event.target.closest?.("#stage-app .cast .actor[data-name]");
    if (actor) {
      openCard(actor.dataset.name);
      return;
    }
    if (event.target.closest?.("a[href]")) return;
    const kcard = event.target.closest?.('#stage-app .kcard[id^="task_"]');
    if (kcard) showSession(kcard.id);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const actor = event.target.closest?.("#stage-app .cast .actor[data-name]");
    if (!actor) return;
    event.preventDefault();
    openCard(actor.dataset.name);
  });
  const na = { options: null, program: "chatgpt", name: "", about: "", arquetipo: "", model: "sonnet", workdir: "", busy: false, note: "", done: null, timer: 0, looking: false };
  const NA_FIGURE = {
    chatgpt: () => bridge()?.codex(52) || "",
    grok: () => figure(window.hermesDe?.waker || "Elon Bot", 48),
    claude: () => figure("Claude", 54),
    gemini: () => bridge()?.gemini(52) || ""
  };
  const NA_WITH = { chatgpt: "con Codex", claude: "con Claude Code", gemini: "con la app de Gemini" };
  async function newAgent() {
    leaveSession();
    leaveMeeting();
    na.note = "";
    na.done = null;
    document.body.dataset.view = "new-agent";
    toggleDrawer(false);
    paintSide();
    paintNewAgent();
    const before = JSON.stringify(na.options);
    try {
      na.options = await api("/api/agents/options");
      if (!na.options.programs.some((row) => row.id === na.program)) na.program = na.options.programs[0]?.id || "chatgpt";
    } catch (error) {
      na.note = error.message;
    }
    if (document.body.dataset.view !== "new-agent") return;
    if (JSON.stringify(na.options) !== before || na.note) {
      const typing = naScreen.contains(document.activeElement) ? document.activeElement.id : "";
      if (typing) keepWriting(`#${typing}`, paintNewAgent);
      else paintNewAgent();
    }
    if (!naScreen.contains(document.activeElement)) naScreen.querySelector("#na-name")?.focus();
  }
  function waitAgent() {
    clearInterval(na.timer);
    na.timer = setInterval(async () => {
      if (document.body.dataset.view !== "new-agent" || na.done?.via !== "chat" || na.done.here) {
        clearInterval(na.timer);
        return;
      }
      if (document.hidden || na.looking) return;
      na.looking = true;
      await loadSeats().catch(() => false);
      na.looking = false;
      const here = (meet.seats || []).find((seat) => plain(seat.agent) === plain(na.done?.name));
      if (!here || !na.done) return;
      na.done.here = true;
      na.done.name = here.agent;
      if (document.body.dataset.view === "new-agent") paintNewAgent();
    }, 2500);
  }
  function naReady() {
    return !na.busy && na.name.trim().length >= 2 && na.about.trim().length > 0;
  }
  function paintNewAgent() {
    const options = na.options;
    const programs = options?.programs || [];
    const current = programs.find((row) => row.id === na.program);
    let body;
    if (na.done) {
      const done = na.done;
      const where = programs.find((row) => row.id === done.program)?.label || "";
      const nowWhat = '<div class="na-actions"><button type="button" class="na-ghost" data-na="card">Ver su ficha</button><button type="button" class="na-main" data-na="chat">Escribirle</button></div>';
      if (done.via === "chat") body = done.here ? `<div class="na-done"><div class="na-done-fig">${figure(done.name, 72)}</div>
            <h2>\xAB${esc(done.name)}\xBB ya est\xE1 en el equipo</h2>
            <p>Trabaja dentro de tu ${esc(where)}. ${window.hermesDe?.waker ? `Cuando le ped\xEDs algo, ${esc(label(window.hermesDe.waker))} lo abre al momento.` : `Contesta cuando se lo ped\xEDs en ${esc(where)}. Para que trabaje solo, conect\xE1 tu Grok Bot en \xABConectar tus IAs\xBB.`}</p>${nowWhat}</div>` : `<div class="na-done"><div class="na-done-fig">${KIT_FIGURE[done.program](72)}</div>
            <h2>Falta un paso en ${esc(where)}</h2>
            <p>Copi\xE1 este mensaje y pegalo en tu chat de ${esc(where)}. Desde ah\xED suma a \xAB${esc(done.name)}\xBB a tu equipo.</p>
            <button type="button" class="kit-copy" data-na="message">${ICON.copy}<span>${done.copied ? "Copiado. Pegalo en el chat" : "Copiar mensaje y abrir chat"}</span></button>
            ${na.note ? `<p class="hm-error na-error" role="alert">${esc(na.note)}</p><textarea class="hm-field na-raw" readonly rows="7" aria-label="Mensaje para copiar">${esc(done.message)}</textarea>` : ""}
            <p class="kit-wait na-wait"><i></i>Esperando a \xAB${esc(done.name)}\xBB\u2026</p>
            <div class="na-actions"><button type="button" class="na-ghost" data-na="again">Crear otro</button></div></div>`;
      else body = done.via === "elon" ? `<div class="na-done"><div class="na-done-fig">${NA_FIGURE.grok()}</div>
            <h2>Se lo ped\xED a ${esc(label(done.who))}</h2>
            <p>Va a crear a \xAB${esc(done.name)}\xBB en ${done.program === "grok" ? "Grok Bot" : `tu ${esc(where)}`}. As\xED lo ves en los dos lados: aparece aqu\xED, cuando est\xE9 listo.</p>
            <div class="na-actions"><button type="button" class="na-ghost" data-na="again">Crear otro</button><button type="button" class="na-main" data-na="task">Ver la tarjeta</button></div></div>` : `<div class="na-done"><div class="na-done-fig">${figure(done.name, 72)}</div>
            <h2>\xAB${esc(done.name)}\xBB ya est\xE1 en el equipo</h2>
            <p>Lo despierta tu Mac ${NA_WITH[done.program]} y contesta al momento, mientras la Mac est\xE1 despierta. Escribile en el chat o elegilo en una sesi\xF3n nueva.${done.there ? ` Adem\xE1s le ped\xED a ${esc(label(done.there.who))} que lo cree en tu ${esc(where)}, para que lo veas tambi\xE9n ah\xED.` : ""}</p>${nowWhat}</div>`;
    } else if (options && !programs.length) {
      body = `<div class="na-done">
          <h2>Primero conect\xE1 una IA</h2>
          <p>Tus agentes trabajan dentro de Claude, ChatGPT, Grok o Gemini. Cuando conectes la primera, los vas a poder crear ac\xE1.</p>
          <div class="na-actions"><button type="button" class="na-main" data-na="kit">Conectar tus IAs</button></div></div>`;
    } else {
      const program = (row) => `<button type="button" class="ns-agent na-program${row.id === na.program ? " on" : ""}" data-program="${row.id}" aria-pressed="${row.id === na.program}">
          <span class="ns-fig">${row.via === "chat" || row.via === "elon" && row.id !== "grok" ? KIT_FIGURE[row.id](48) : NA_FIGURE[row.id]()}${row.id === na.program ? `<span class="ns-check" aria-hidden="true">${ICON.check}</span>` : ""}</span>
          <span class="ns-name">${esc(row.label)}</span></button>`;
      const models = (options?.models || []).map((row) => `<button type="button" class="hm-chip${row.id === na.model ? " on" : ""}" data-model="${row.id}" aria-pressed="${row.id === na.model}"><span>${esc(row.label)}</span></button>`).join("");
      const example = { chatgpt: "Ej.: Pixel", grok: "Ej.: Mareas", claude: "Ej.: Redactor", gemini: "Ej.: Explorador" }[na.program];
      body = `
        <div class="ns-agents na-programs" style="--programs:${programs.length || 4}" role="group" aria-label="De qu\xE9 programa">${programs.length ? programs.map(program).join("") : `<p class="hm-muted">${esc(na.note || "Cargando\u2026")}</p>`}</div>
        ${current ? `<p class="na-note">${esc(current.note)}</p>` : ""}
        <div class="na-form">
          <label class="na-field"><span>Nombre</span><input id="na-name" type="text" maxlength="60" autocomplete="off" placeholder="${example}" value="${esc(na.name)}"></label>
          <label class="na-field"><span>Qu\xE9 hace</span><textarea id="na-about" rows="2" maxlength="600" placeholder="En una o dos l\xEDneas: para qu\xE9 lo vas a usar">${esc(na.about)}</textarea></label>
          <label class="na-field"><span>Arquetipo <small>(opcional)</small></span><textarea id="na-arq" rows="3" maxlength="4000" placeholder="C\xF3mo quer\xE9s que trabaje. Lo pod\xE9s cambiar despu\xE9s en su ficha.">${esc(na.arquetipo)}</textarea></label>
          ${current?.via === "mac" && na.program === "claude" && models ? `<div class="na-field"><span>Modelo</span><div class="na-models">${models}</div></div>` : ""}
          ${current?.via === "mac" ? `<div class="na-field"><span>Carpeta de trabajo <small>(opcional)</small></span><div><button type="button" class="ns-chip" data-chip="workdir" aria-haspopup="menu">${ICON.dir}<span>${esc(na.workdir || "Ninguna")}</span>${ICON.chevron}</button></div></div>` : ""}
        </div>
        ${na.note && programs.length ? `<p class="hm-error na-error" role="alert">${esc(na.note)}</p>` : ""}
        <div class="na-actions"><button type="button" class="na-main" data-na="create"${naReady() ? "" : " disabled"}>${na.busy ? "Creando\u2026" : { elon: `Ped\xEDrselo a ${esc(label(window.hermesDe?.waker || "Elon Bot"))}`, chat: "Preparar el mensaje" }[current?.via] || "Crear agente"}</button></div>`;
    }
    naScreen.innerHTML = `<div class="hv">
      <header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button>
        <div class="hv-titles"><h1>Nuevo agente</h1><p>Entra al equipo con la figura de su programa.</p></div></header>
      <div class="hv-body">${body}</div></div>`;
    naScreen.querySelector(".hv-back").addEventListener("click", () => {
      bridge()?.showStage();
      paintSide();
    });
    naScreen.querySelectorAll("[data-program]").forEach((button) => {
      button.addEventListener("click", () => {
        na.program = button.dataset.program;
        na.note = "";
        paintNewAgent();
      });
    });
    naScreen.querySelectorAll("[data-model]").forEach((button) => {
      button.addEventListener("click", () => {
        na.model = button.dataset.model;
        paintNewAgent();
      });
    });
    naScreen.querySelector('[data-chip="workdir"]')?.addEventListener("click", (event) => {
      workdirMenu(event.currentTarget, options, na.workdir, (value) => {
        na.workdir = value;
        paintNewAgent();
      }, true);
    });
    const create = naScreen.querySelector('[data-na="create"]');
    const bind = (id, key) => {
      const field = naScreen.querySelector(id);
      field?.addEventListener("input", () => {
        na[key] = field.value;
        if (create) create.disabled = !naReady();
      });
    };
    bind("#na-name", "name");
    bind("#na-about", "about");
    bind("#na-arq", "arquetipo");
    create?.addEventListener("click", createAgent);
    naScreen.querySelector('[data-na="again"]')?.addEventListener("click", () => {
      na.done = null;
      paintNewAgent();
    });
    naScreen.querySelector('[data-na="kit"]')?.addEventListener("click", openKit);
    naScreen.querySelector('[data-na="message"]')?.addEventListener("click", async () => {
      const done = await copyText(na.done.message);
      na.done.copied = done;
      na.note = done ? "" : "Tu navegador no dej\xF3 copiar. Seleccion\xE1 el mensaje y copialo vos.";
      if (done) window.open(na.done.chat, "_blank", "noopener");
      paintNewAgent();
    });
    naScreen.querySelector('[data-na="task"]')?.addEventListener("click", () => showSession(na.done.task));
    naScreen.querySelector('[data-na="card"]')?.addEventListener("click", () => openCard(na.done.name));
    naScreen.querySelector('[data-na="chat"]')?.addEventListener("click", () => {
      bridge()?.showChat(na.done.name);
      paintSide();
    });
  }
  async function createAgent() {
    if (!naReady()) return;
    na.busy = true;
    na.note = "";
    paintNewAgent();
    try {
      const made = await api("/api/agents", {
        method: "POST",
        body: { program: na.program, name: na.name.trim(), about: na.about.trim(), arquetipo: na.arquetipo.trim(), model: na.model, workdir: na.workdir || null }
      });
      na.done = { via: made.via, program: made.program, name: made.agent?.name || na.name.trim(), task: made.task?.id, who: made.task?.assignee, there: made.there, message: made.message, chat: made.chat };
      if (made.via === "chat") waitAgent();
      na.name = "";
      na.about = "";
      na.arquetipo = "";
      meet.seats = null;
      bridge()?.reloadBots();
    } catch (error) {
      na.note = error.message;
    }
    na.busy = false;
    if (document.body.dataset.view === "new-agent") paintNewAgent();
  }
  const kit = { view: null, open: null, copied: "", bare: false, note: "", paste: false, text: "", busy: false, timer: 0, key: "", all: false, waker: false, url: "", secret: "" };
  const KIT_FIGURE = {
    claude: (size) => figure("Claude", size + 6),
    chatgpt: (size) => bridge()?.chatgpt(size) || "",
    grok: (size) => bridge()?.ball(size) || "",
    gemini: (size) => bridge()?.gemini(size) || ""
  };
  const KIT_STATUS = { nueva: "", esperando: "Falta pegarla all\xE1", llego: "Conectada: falta el mensaje", lista: "Conectada", pegada: "Su equipo ya est\xE1" };
  function kitNames(row) {
    const names = row.agents.map((agent) => label(agent.name));
    if (row.id === "claude" && names.length < 2) return names.length ? "Conectada" : "";
    return names.length > 3 ? `${names.slice(0, 2).join(", ")} y ${names.length - 2} m\xE1s` : names.join(", ").replace(/, ([^,]*)$/, " y $1");
  }
  const normKit = (name) => String(name).trim().toLowerCase();
  function kitDone(row) {
    return row.status === "lista" || row.status === "pegada" || Boolean(row.already);
  }
  async function openKit() {
    leaveSession();
    leaveMeeting();
    Object.assign(kit, { open: null, copied: "", note: "", paste: false, text: "", key: "" });
    document.body.dataset.view = "kit";
    toggleDrawer(false);
    paintSide();
    paintKit();
    await pullKit();
    clearInterval(kit.timer);
    kit.timer = setInterval(() => {
      if (document.body.dataset.view !== "kit") {
        clearInterval(kit.timer);
        return;
      }
      if (!document.hidden && (kit.open || kit.view?.waker?.agents.some((agent) => agent.state === "sent"))) pullKit();
    }, 2500);
  }
  async function pullKit() {
    try {
      acceptKit(await api("/api/kit"));
    } catch (error) {
      if (!kit.view) {
        kit.note = error.message;
        paintKit();
      }
    }
  }
  function acceptKit(view) {
    const before = kit.view?.platforms.map((row) => row.agents.length).join() || "";
    kit.view = view;
    window.hermesDe = { ...window.hermesDe, owner: view.owner };
    if (before && before !== view.platforms.map((row) => row.agents.length).join()) {
      meet.seats = null;
      bridge()?.reloadBots();
    }
    if (window.hermesDe) window.hermesDe.waker = view.waker?.name || null;
    const key = JSON.stringify([view.owner, view.waker, view.lists, view.platforms.map((row) => [row.status, row.link, row.agents, row.job])]);
    if (key === kit.key || document.body.dataset.view !== "kit") return;
    kit.key = key;
    paintKit();
  }
  async function copyText(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.readOnly = true;
    area.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let done = false;
    try {
      done = document.execCommand("copy");
    } catch {
    }
    area.remove();
    if (done) return true;
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  async function copyAnd(text, url, mark) {
    const done = await copyText(text);
    if (done && url) window.open(url, "_blank", "noopener");
    kit.copied = done ? mark : "";
    kit.bare = !done && mark === "link";
    kit.note = done ? "" : `Tu navegador no dej\xF3 copiar. ${kit.bare ? "Seleccion\xE1 el enlace y copialo vos." : "Prob\xE1 otra vez."}`;
    paintKit();
  }
  async function kitSend(path, body, method = "POST") {
    kit.busy = true;
    kit.note = "";
    paintKit();
    let answer = null;
    try {
      answer = await api(path, { method, body });
    } catch (error) {
      kit.note = error.message;
    }
    kit.busy = false;
    if (answer) acceptKit(answer.view || answer);
    paintKit();
    return answer;
  }
  function paintKit() {
    const typing = kitScreen.querySelector('textarea, input[type="text"]');
    const focused = typing && document.activeElement === typing;
    const view = kit.view;
    const row = view?.platforms.find((item) => item.id === kit.open);
    let title = "Conectar tus IAs";
    let under = "Tres pasos por cada una. Se presentan solas.";
    let body;
    if (!view) body = `<p class="hm-muted kit-center">${esc(kit.note || "Cargando\u2026")}</p>`;
    else if (!view.owner) {
      title = "Bienvenido a Hermes";
      under = "Todas tus IAs, trabajando juntas en un solo lugar.";
      body = `<div class="kit-hello"><span class="kit-mark">${ICON.mark}</span><h2>\xBFC\xF3mo te llam\xE1s?</h2>
        <p>As\xED te van a decir tus IAs.</p>
        <input id="kit-name" type="text" maxlength="40" autocomplete="given-name" placeholder="Tu nombre" value="${esc(kit.text)}">
        <button type="button" class="na-main" data-kit="owner"${kit.text.trim() && !kit.busy ? "" : " disabled"}>Empezar</button></div>`;
    } else if (!row) {
      const done = view.platforms.filter(kitDone).length;
      body = `<p class="kit-count">${done === 0 ? `Hola, ${esc(view.owner)}. Con una ya pod\xE9s empezar: eleg\xED la que m\xE1s uses. Cada una entra ya con su puesto.` : done === 4 ? "Las cuatro est\xE1n conectadas." : `${done} de 4 conectadas`}</p>
        <div class="kit-list">${view.platforms.map((item) => `<button type="button" class="kit-row${kitDone(item) ? " done" : ""}" data-open="${item.id}">
            <span class="kit-fig">${KIT_FIGURE[item.id](44)}</span>
            <span class="kit-words"><strong>${esc(item.label)}</strong><small>${esc(item.already || kitNames(item) || KIT_STATUS[item.status] || "Sin conectar")}</small><small class="kit-job">${esc(item.job.label)}</small></span>
            ${item.agents.length > 1 ? `<span class="kit-faces">${item.agents.slice(0, 4).map((agent) => figure(agent.name, 22)).join("")}${item.agents.length > 4 ? `<b>+${item.agents.length - 4}</b>` : ""}</span>` : ""}
            <span class="kit-tick" aria-hidden="true">${kitDone(item) ? ICON.check : ICON.chevron}</span></button>`).join("")}</div>
        ${done > 0 ? wakerHTML(view.waker) : ""}
        ${agentsHTML(view, done)}
        ${done > 0 ? kitNotices() : ""}
        ${done > 0 ? '<div class="na-actions"><button type="button" class="na-main" data-kit="go">Ir a mi equipo</button></div>' : ""}`;
    } else {
      title = `Conectar ${row.label}`;
      under = row.note;
      const arrived = ["llego", "lista"].includes(row.status);
      const introduced = row.agents.length > 0;
      const step = (n, on, ok, head, inner) => `<section class="kit-step${ok ? " ok" : on ? " on" : ""}"><span class="kit-n" aria-hidden="true">${ok ? ICON.check : n}</span><div><h3>${head}</h3>${ok && n < 3 ? "" : inner}</div></section>`;
      const next = view.platforms.find((item) => item.id !== row.id && !kitDone(item));
      const waiting = `<p class="kit-wait"><i></i>${arrived ? `${esc(row.label)} ya lleg\xF3. Falta que se presente\u2026` : `Esperando a ${esc(row.label)}\u2026`}</p>`;
      const steps = `
        ${step(1, !arrived, arrived, "Copi\xE1 este enlace y pegalo en " + esc(row.label), `
          <div class="kit-link"><code>${esc(shownLink(row))}</code><button type="button" data-kit="link">${kit.copied === "link" ? `${ICON.check}<span>Copiado</span>` : `${ICON.copy}<span>Copiar</span>`}</button></div>
          <p class="kit-hint">${row.keyed ? "Es la llave de tu Hermes: no se la pases a nadie." : "No lleva ninguna clave: solo abre cuando vos toc\xE1s \xABPermitir\xBB."}</p>
          <button type="button" class="kit-copy" data-kit="visit">${ICON.link}<span>${kit.copied === "link" ? "Copiado. Pegalo all\xE1" : `Copiar y ${esc(row.open.charAt(0).toLowerCase() + row.open.slice(1))}`}</span></button>
          <ol>${row.clicks.map((line) => `<li>${esc(line)}</li>`).join("")}</ol>`)}
        ${step(2, arrived || kit.copied, introduced, "Mandale este mensaje", `
          <p>En un chat nuevo, para que se presente con su equipo.</p>
          <button type="button" class="kit-copy" data-kit="message">${ICON.copy}<span>${kit.copied === "message" ? "Copiado. Pegalo en el chat" : "Copiar mensaje y abrir chat"}</span></button>`)}
        ${step(3, arrived, introduced, introduced ? row.agents.length === 1 ? "Ya est\xE1 en tu equipo" : `Ya est\xE1n en tu equipo: ${row.agents.length}` : "Aparece ac\xE1 sola", introduced ? kitTeam(row) : waiting)}`;
      const paste = `<div class="kit-paste"><ol>
          <li>Copi\xE1 este mensaje y mand\xE1selo.<button type="button" class="kit-copy" data-kit="ask">${ICON.copy}<span>${kit.copied === "ask" ? "Copiado. Pegalo en el chat" : "Copiar mensaje y abrir chat"}</span></button></li>
          <li>Copi\xE1 su respuesta completa y pegala ac\xE1.<textarea id="kit-answer" rows="4" placeholder="Peg\xE1 aqu\xED la respuesta de ${esc(row.label)}">${esc(kit.text)}</textarea></li></ol>
          <button type="button" class="na-main" data-kit="paste"${kit.text.trim() && !kit.busy ? "" : " disabled"}>${kit.busy ? "Trayendo\u2026" : "Traer mi equipo"}</button>
          <p class="hm-muted">As\xED entran con su nombre y su contexto, pero no pueden trabajar solas hasta que tengan el conector.</p>
          ${introduced ? kitTeam(row) : ""}</div>`;
      const holder = row.job.who && normKit(row.job.who) !== normKit(row.label) ? ` \xB7 ${label(row.job.who)}` : "";
      body = `<div class="kit-detail"><div class="kit-face">${KIT_FIGURE[row.id](64)}</div>
        <p class="kit-role"><strong>${esc(row.job.label)}${esc(holder)}</strong>${esc(row.job.does)}</p>
        ${kit.note ? `<p class="hm-error kit-center" role="alert">${esc(kit.note)}</p>` : ""}
        ${kit.paste ? paste : steps}
        <button type="button" class="kit-swap" data-kit="swap">${kit.paste ? "Volver a los tres pasos" : "\xBFNo te aparece la opci\xF3n? Copiar y pegar"}</button>
        <div class="na-actions">${introduced && next ? `<button type="button" class="na-main" data-open="${next.id}">Seguir con ${esc(next.label)}</button>` : `<button type="button" class="${introduced ? "na-main" : "na-ghost"}" data-kit="${introduced ? "go" : "list"}">${introduced ? "Ir a mi equipo" : "Lo hago despu\xE9s"}</button>`}</div>
        ${row.link && (row.keyed || arrived) ? `<button type="button" class="kit-swap small" data-kit="renew">${row.keyed ? "Cambiar el enlace" : `Desconectar ${esc(row.label)}`}</button>` : ""}</div>`;
    }
    const top = kitScreen.querySelector(".hv-body")?.scrollTop || 0;
    kitScreen.innerHTML = `<div class="hv"><header class="hv-head">${view && !view.owner ? "" : `<button type="button" class="round hv-back" aria-label="Volver">${row ? ICON.back : ICON.close}</button>`}
        <div class="hv-titles"><h1>${esc(title)}</h1><p>${esc(under)}</p></div></header>
      <div class="hv-body">${body}</div></div>`;
    kitScreen.querySelector(".hv-body").scrollTop = top;
    if (focused) kitScreen.querySelector('textarea, input[type="text"]')?.focus();
    bindKit(row);
  }
  function wakerHTML(waker) {
    if (!waker) return "";
    const note = kit.note ? `<p class="hm-error" role="alert">${esc(kit.note)}</p>` : "";
    if (!waker.name) {
      const form = `<ol class="kit-waker">
          <li>Mandale este mensaje a tu Grok Bot. Arma la rutina.<button type="button" class="kit-copy" data-kit="wakerMessage">${ICON.copy}<span>${kit.copied === "waker" ? "Copiado. Pegalo en el chat" : "Copiar mensaje y abrir Grok"}</span></button></li>
          <li>En Grok, abr\xED la rutina y copi\xE1 de \xABWebhook\xBB estas dos cosas.
            <label>Direcci\xF3n (POST to)<input type="url" data-waker="url" autocomplete="off" spellcheck="false" placeholder="https://\u2026" value="${esc(kit.url)}"></label>
            <label>Llave<input type="password" data-waker="secret" autocomplete="off" value="${esc(kit.secret)}"></label></li></ol>
        <button type="button" class="na-main" data-kit="wakerSave"${kit.url.trim() && kit.secret.trim() && !kit.busy ? "" : " disabled"}>${kit.busy ? "Probando\u2026" : "Conectar"}</button>
        <p class="hm-muted">En la computadora de tu Grok Bot tienen que estar abiertas tus sesiones de Claude, ChatGPT y Gemini. Se inician en Grok, en Settings \u2192 Vault.</p>`;
      return `<section class="kit-extra kit-wakes"><h3>Que trabajen solas</h3><p>Cuando pidas algo en Hermes, tu Grok Bot abre a esa IA en su computadora y le manda el mensaje.</p>${note}
        ${kit.waker ? form : `<button type="button" class="kit-copy" data-kit="waker">Conectar mi Grok Bot</button>`}</section>`;
    }
    const WORD = { sent: "Abri\xE9ndola\u2026", missed: "Nadie entr\xF3 en 5 minutos" };
    const rows = waker.agents.map((agent) => {
      const said = agent.state === "failed" ? agent.note || "No la pudo abrir" : WORD[agent.state] || (agent.ready ? `Funciona \xB7 entr\xF3 ${ago(agent.at)}` : agent.connect ? "Primero conectala arriba" : "Sin probar");
      const tone = agent.state === "sent" ? "st-work" : agent.state === "failed" || agent.state === "missed" ? "st-blocked" : agent.ready ? "st-done" : "st-open";
      return `<li><span class="kit-fig">${figure(agent.name, 32)}</span><span class="kit-words"><strong>${esc(label(agent.name))}</strong><small><span class="hs-dot ${tone}" aria-hidden="true"></span>${esc(said)}</small></span>
        <button type="button" class="kit-try" data-try="${esc(agent.name)}"${kit.busy || agent.state === "sent" ? " disabled" : ""} aria-label="Probar ${esc(label(agent.name))}">Probar</button></li>`;
    }).join("");
    return `<section class="kit-extra kit-wakes"><h3>${esc(label(waker.name))} las despierta</h3><p>Cuando ped\xEDs algo, abre a esa IA en su computadora y le manda el mensaje. Nadie revisa Hermes por horario.</p>${note}
      <ul>${rows}</ul>${waker.pasted ? `<button type="button" class="kit-swap small" data-kit="wakerOff">Desconectar a ${esc(label(waker.name))}</button>` : ""}</section>`;
  }
  function agentsHTML(view, done) {
    const { can, rows } = view.lists;
    if (!done && !rows.some((row) => row.at)) return "";
    const sync = view.platforms.find((item) => item.id === "grok").sync;
    const names = (list2) => list2.length > 2 ? `${list2.slice(0, 2).join(", ")} y ${list2.length - 2} m\xE1s` : list2.join(" y ");
    const items = rows.map((row) => {
      const said = row.waiting ? "Buscando\u2026" : !row.at ? "Sin revisar todav\xEDa" : [`Al d\xEDa ${ago(row.at)}`, row.added.length && `entr\xF3 ${names(row.added)}`, row.removed.length && `sali\xF3 ${names(row.removed)}`].filter(Boolean).join(" \xB7 ");
      const copy = !can && (row.message || sync);
      const text = row.waiting ? "Buscando" : copy ? kit.copied === `lista-${row.id}` ? "Copiado" : "Copiar" : "Actualizar";
      return `<li><span class="kit-fig">${KIT_FIGURE[row.id](32)}</span><span class="kit-words"><strong>${esc(row.label)}</strong><small>${esc(said)}</small></span>
        ${can || copy ? `<button type="button" class="kit-try" data-lista="${row.id}"${kit.busy || row.waiting ? " disabled" : ""} aria-label="${text} los agentes de ${esc(row.label)}">${text}</button>` : ""}</li>`;
    }).join("");
    const all = rows.every((row) => row.waiting);
    return `<section class="kit-extra kit-wakes"><h3>Todos tus agentes</h3><p>${can ? "Los nuevos entran, los que cambiaste se actualizan y los que borraste all\xE1 salen." : "Copi\xE1 el mensaje y mand\xE1selo a esa IA. Con tu Grok Bot en \xABQue trabajen solas\xBB, lo hace un solo toque."} Solo vos los ves.</p>
      <ul>${items}</ul>${can && rows.length > 1 ? `<button type="button" class="kit-copy kit-all" data-kit="agents"${kit.busy || all ? " disabled" : ""}>${all ? "Buscando\u2026" : "Actualizar todas"}</button>` : ""}</section>`;
  }
  function shownLink(row) {
    return row.keyed && !kit.bare ? String(row.link || "").replace(/\/[^/]{20,}\/mcp$/, "/\u2022\u2022\u2022\u2022\u2022\u2022/mcp") : String(row.link || "");
  }
  function kitNotices() {
    const state2 = bridge()?.pushState?.();
    if (state2 === "on" || state2 === "none") return "";
    const words = state2 === "home" ? "En iPhone, primero agreg\xE1 Hermes a tu pantalla de inicio." : "Cuando una IA termina algo o te escribe.";
    return `<section class="kit-extra kit-bell"><span class="kit-bell-icon">${ICON.bell}</span><div><h3>Que te avise en este dispositivo</h3><p>${words}</p></div><button type="button" class="kit-copy" data-kit="notices">${state2 === "home" ? "Ver c\xF3mo" : "Activar avisos"}</button></section>`;
  }
  function kitTeam(row) {
    return `<div class="kit-team">${row.agents.map((agent) => {
      const fixed = agent.name === "Claude" || row.id === "grok";
      return `<${fixed ? "div" : "label"} class="kit-agent"><span class="kit-fig">${figure(agent.name, 40)}${fixed ? "" : `<i>${ICON.pencil}</i><input type="file" accept="image/png,image/jpeg,image/webp" data-foto="${esc(agent.name)}" aria-label="Cambiar la figura de ${esc(agent.name)}">`}</span>
        <span class="kit-words"><strong>${esc(agent.name)}</strong><small>${esc(agent.about || "Todav\xEDa no cont\xF3 qu\xE9 hace.")}</small></span></${fixed ? "div" : "label"}>`;
    }).join("")}</div>${row.agents.some((agent) => agent.name !== "Claude") && row.id !== "grok" ? '<p class="hm-muted">\xBFTiene su propia imagen all\xE1? Toc\xE1 su figura y ponele la misma.</p>' : ""}`;
  }
  function bindKit(row) {
    const go = {
      owner: () => kitSend("/api/kit/owner", { name: kit.text }).then((ok) => {
        if (ok) {
          kit.text = "";
          paintKit();
        }
      }),
      link: () => copyAnd(row.link, null, "link"),
      // If this browser does not let him copy, the page still opens.
      visit: () => kit.bare ? window.open(row.url, "_blank", "noopener") : copyAnd(row.link, row.url, "link"),
      message: () => copyAnd(row.sync ? `${row.message}

${row.sync}` : row.message, row.chat, "message"),
      agents: () => kitSend("/api/kit/agentes", {}),
      waker: () => {
        kit.waker = !kit.waker;
        kit.note = "";
        kit.copied = "";
        paintKit();
      },
      wakerMessage: () => copyAnd(kit.view.waker.message, "https://grok.com", "waker"),
      wakerSave: () => kitSend("/api/kit/waker", { url: kit.url, key: kit.secret }).then((ok) => {
        if (ok) {
          Object.assign(kit, { waker: false, url: "", secret: "" });
          paintKit();
        }
      }),
      wakerOff: () => {
        if (window.confirm(`\xBFQue ${kit.view.waker.name} ya no las despierte? Despu\xE9s pod\xE9s conectarlo otra vez.`)) kitSend("/api/kit/waker/quitar", {});
      },
      ask: () => copyAnd(row.paste, row.chat, "ask"),
      paste: () => kitSend("/api/kit/paste", { platform: row.id, text: kit.text }).then((ok) => {
        if (ok) {
          kit.text = "";
          paintKit();
        }
      }),
      swap: () => {
        kit.paste = !kit.paste;
        kit.note = "";
        kit.copied = "";
        paintKit();
      },
      list: () => {
        kit.open = null;
        paintKit();
      },
      go: () => {
        bridge()?.showStage();
        paintSide();
      },
      notices: () => {
        bridge()?.openPush();
        document.querySelector("#push-dialog")?.addEventListener("close", () => {
          if (document.body.dataset.view === "kit") paintKit();
        }, { once: true });
      },
      renew: () => {
        if (window.confirm(row.keyed ? `\xBFCambiar el enlace de ${row.label}? El de ahora deja de funcionar y hay que pegar el nuevo all\xE1.` : `\xBFDesconectar ${row.label}? Para volver a usarla hay que agregarla otra vez all\xE1.`)) kitSend("/api/kit/open", { platform: row.id, renew: true });
      }
    };
    kitScreen.querySelectorAll("[data-kit]").forEach((button) => button.addEventListener("click", () => go[button.dataset.kit]()));
    kitScreen.querySelectorAll("[data-lista]").forEach((button) => button.addEventListener("click", () => {
      const id = button.dataset.lista;
      if (kit.view.lists.can) return kitSend("/api/kit/agentes", { platform: id });
      const item = kit.view.platforms.find((one) => one.id === id);
      return copyAnd(id === "grok" ? item.sync : kit.view.lists.rows.find((one) => one.id === id).message, item.chat, `lista-${id}`);
    }));
    kitScreen.querySelectorAll("[data-try]").forEach((button) => button.addEventListener("click", () => kitSend("/api/kit/waker/probar", { name: button.dataset.try })));
    kitScreen.querySelectorAll("[data-waker]").forEach((input) => input.addEventListener("input", () => {
      kit[input.dataset.waker] = input.value;
      kitScreen.querySelector('[data-kit="wakerSave"]').disabled = !kit.url.trim() || !kit.secret.trim() || kit.busy;
    }));
    kitScreen.querySelectorAll("[data-open]").forEach((button) => {
      button.addEventListener("click", () => {
        Object.assign(kit, { open: button.dataset.open, copied: "", bare: false, note: "", paste: false, text: "" });
        kitScreen.querySelector(".hv-body").scrollTop = 0;
        kitSend("/api/kit/open", { platform: kit.open });
      });
    });
    kitScreen.querySelector(".hv-back")?.addEventListener("click", () => row ? go.list() : go.go());
    const field = kitScreen.querySelector("#kit-name, #kit-answer");
    field?.addEventListener("input", () => {
      kit.text = field.value;
      const main = kitScreen.querySelector('[data-kit="owner"], [data-kit="paste"]');
      if (main) main.disabled = !field.value.trim() || kit.busy;
    });
    if (field?.id === "kit-name") {
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && field.value.trim()) go.owner();
      });
      if (!kit.busy) field.focus();
    }
    kitScreen.querySelectorAll("[data-foto]").forEach((input) => {
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const image = await smallSquare(file);
          await kitSend("/api/kit/foto", { name: input.dataset.foto, image }, "PUT");
          bridge()?.reloadBots();
        } catch {
          window.alert("No pude leer esa imagen. Prob\xE1 con otra.");
        }
      });
    });
  }
  function smallSquare(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const side2 = Math.min(img.naturalWidth, img.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        canvas.getContext("2d").drawImage(img, (img.naturalWidth - side2) / 2, (img.naturalHeight - side2) / 2, side2, side2, 0, 0, 256, 256);
        URL.revokeObjectURL(img.src);
        resolve(canvas.toDataURL("image/jpeg", 0.9));
      };
      img.onerror = () => reject(new Error("image"));
      img.src = URL.createObjectURL(file);
    });
  }
  const me = { view: null, note: "", edit: null, add: null, text: "", busy: false };
  const ME_LOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
  const meDay = (iso) => new Date(iso).toLocaleDateString("es", { day: "numeric", month: "long" });
  async function openMe() {
    leaveSession();
    leaveMeeting();
    Object.assign(me, { note: "", edit: null, add: null, text: "", busy: false });
    document.body.dataset.view = "me";
    toggleDrawer(false);
    paintSide();
    paintMe();
    try {
      me.view = await api("/api/retrato");
    } catch (error) {
      me.note = error.message;
    }
    paintMe();
  }
  async function meSend(path, body, method = "POST") {
    if (me.busy) return;
    me.busy = true;
    me.note = "";
    try {
      me.view = await api(`/api/retrato${path}`, { method, body });
      Object.assign(me, { edit: null, add: null, text: "" });
    } catch (error) {
      me.note = error.message;
    }
    me.busy = false;
    paintMe();
  }
  function meReview(view) {
    const last = view.reviews[0];
    const words = view.asked ? `Le toca a ${esc(view.head)} la pr\xF3xima vez que despierte.` : view.weekly === false ? `${esc(view.head)} lo revisa solo cuando se lo ped\xEDs.` : last ? `La pr\xF3xima es el ${esc(meDay(view.next_at))}.` : view.fresh >= 3 ? `La primera la hace ${esc(view.head)} la pr\xF3xima vez que despierte.` : "La primera llega cuando le hayas pedido algunas cosas a tu equipo.";
    return `<section class="me-review"><h2>${last ? `Revisi\xF3n del ${esc(meDay(last.at))}` : view.weekly === false ? "Se revisa cuando lo ped\xEDs" : "Se revisa cada semana"}</h2>
      ${last ? `<p>${esc(last.note)}</p>` : ""}
      <div><small>${words}</small>${view.asked || !view.fresh ? "" : '<button type="button" class="me-link" data-me="review">Revisar ahora</button>'}</div></section>`;
  }
  function meEditor(what, placeholder) {
    return `<div class="me-edit"><textarea id="me-text" rows="3" maxlength="240" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">${esc(me.text)}</textarea>
      <div><button type="button" class="me-save" data-me="${what}"${me.text.trim() ? "" : " disabled"}>Guardar</button><button type="button" class="me-link" data-me="cancel">Cancelar</button>${what === "save" ? '<button type="button" class="me-link me-no" data-me="remove">No es as\xED</button>' : ""}</div></div>`;
  }
  function meSection(section) {
    const lines = section.lines.map((line) => me.edit === line.id ? `<li class="open">${meEditor("save", "C\xF3mo es en realidad")}${line.why ? `<p class="me-why">Lo aprendi\xF3 de: ${esc(line.why)}</p>` : ""}</li>` : `<li><button type="button" data-line="${line.id}"><span>${esc(line.text)}</span>${line.by === "dueno" ? "<small>Lo escribiste vos</small>" : ""}</button></li>`).join("");
    return `<section class="me-part"><header><h2>${esc(section.label)}</h2><button type="button" class="round" data-add="${section.id}" aria-label="Agregar en ${esc(section.label)}">${ICON.plus}</button></header>
      ${lines ? `<ul>${lines}</ul>` : me.add === section.id ? "" : `<p class="hm-muted">${esc(section.hint)}</p>`}
      ${me.add === section.id ? meEditor("add", section.hint) : ""}</section>`;
  }
  function paintMe() {
    const view = me.view;
    let body = `<p class="hm-muted kit-center">${esc(me.note || "Cargando\u2026")}</p>`;
    if (view) {
      const waiting = view.keys.filter((key) => !key.approved_at && !key.denied_at);
      const known = view.keys.filter((key) => key.approved_at || key.denied_at);
      body = `<div class="me-doc">
        ${me.note ? `<p class="hm-error" role="alert">${esc(me.note)}</p>` : ""}
        ${waiting.map((key) => `<section class="kit-extra me-ask"><h3>\xAB${esc(key.label)}\xBB quiere leer esto</h3><p>Lo pidi\xF3 ${esc(ago(key.asked_at))}. Dejalo entrar solo si es la cabeza de tu equipo.</p><div><button type="button" class="na-main" data-key="${esc(key.id)}" data-yes="1">Dejar entrar</button><button type="button" class="na-ghost" data-key="${esc(key.id)}">No</button></div></section>`).join("")}
        ${view.locked ? "" : `<section class="kit-extra me-lock"><span class="kit-bell-icon">${ME_LOCK}</span><div><h3>Cerralo con Face ID</h3><p>As\xED solo vos lo abr\xEDs, aunque alguien tenga la clave del panel.</p></div><button type="button" class="kit-copy" data-me="lock">Activar Face ID</button></section>`}
        ${meReview(view)}
        ${view.sections.map(meSection).join("")}
        ${view.reviews.length > 1 ? `<details class="me-more"><summary>Revisiones anteriores</summary>${view.reviews.slice(1).map((row) => `<p><strong>${esc(meDay(row.at))}</strong> ${esc(row.note)}</p>`).join("")}</details>` : ""}
        <details class="me-more"><summary>Qui\xE9n puede leerlo</summary><p>Vos, desde tu navegador, y ${esc(view.head)}. Ning\xFAn otro agente lo encuentra ni lo puede buscar.</p>
          ${known.map((key) => `<p class="me-key"><span><strong>${esc(key.label)}</strong> ${key.denied_at ? "No lo dejaste entrar" : `Entra desde el ${esc(meDay(key.approved_at))}`}</span><button type="button" class="me-link" data-key="${esc(key.id)}"${key.denied_at ? ' data-yes="1"' : ""}>${key.denied_at ? "Dejar entrar" : "Quitar"}</button></p>`).join("")}</details></div>`;
    }
    repaint(meScreen, `<div class="hv"><header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button>
        <div class="hv-titles"><h1>Mi arquetipo</h1><p>${ME_LOCK}<span>Solo lo ven vos y ${esc(view?.head || "Claude")}</span></p></div></header>
      <div class="hv-body">${body}</div></div>`, true);
    bindMe();
  }
  function bindMe() {
    const go = {
      save: () => meSend("/linea", { id: me.edit, text: me.text }, "PUT"),
      add: () => meSend("/linea", { section: me.add, text: me.text }),
      remove: () => meSend("/quitar", { id: me.edit }),
      review: () => meSend("/revisar", {}),
      cancel: () => {
        Object.assign(me, { edit: null, add: null, text: "" });
        paintMe();
      },
      lock: () => bridge()?.openPush()
    };
    meScreen.querySelector(".hv-back").addEventListener("click", () => {
      bridge()?.showStage();
      paintSide();
    });
    meScreen.querySelectorAll("[data-me]").forEach((button) => button.addEventListener("click", () => go[button.dataset.me]()));
    meScreen.querySelectorAll("[data-key]").forEach((button) => button.addEventListener("click", () => meSend("/cabeza", { id: button.dataset.key, yes: button.dataset.yes === "1" })));
    meScreen.querySelectorAll("[data-line]").forEach((button) => button.addEventListener("click", () => {
      const line = me.view.sections.flatMap((section) => section.lines).find((row) => row.id === Number(button.dataset.line));
      Object.assign(me, { edit: line.id, add: null, text: line.text });
      paintMe();
    }));
    meScreen.querySelectorAll("[data-add]").forEach((button) => button.addEventListener("click", () => {
      Object.assign(me, { edit: null, add: button.dataset.add, text: "" });
      paintMe();
    }));
    const field = meScreen.querySelector("#me-text");
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    field.addEventListener("input", () => {
      me.text = field.value;
      meScreen.querySelector(".me-save").disabled = !field.value.trim();
    });
  }
  const biz = { view: null, group: null, page: null, pick: null, partner: null, chat: null, messages: null, key: "", painted: "", at: "", note: "", busy: "", link: null, copied: false, join: false, editing: {}, texts: {}, files: {}, drop: {}, glow: { place: null, at: {} }, joinText: "", shown: "", count: 0 };
  const BIZ_LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const bizShort = (name) => String(name || "").split(/\s+-\s+/)[0];
  const bizPartner = () => biz.view?.partners.find((row) => row.id === biz.partner) || null;
  function bizFace(name, size = 44) {
    return `<span class="bz-face" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px" aria-hidden="true">${esc([...String(name || "?")][0].toUpperCase())}</span>`;
  }
  function bizBot(name, size = 44, look = null) {
    const drawn = look ? bridge()?.look(look, name, size) : figure(name, size);
    return `<span class="bz-bot" style="width:${size}px;height:${size}px" aria-hidden="true">${drawn || ""}</span>`;
  }
  const BIZ_PLAIN = { shape: "blob", color: "gray" };
  const bizLookIn = (group, member, agent) => member === group.you ? null : group.looks[`${member}|${agent}`] || BIZ_PLAIN;
  function bizPieces(value, names) {
    const known = [...new Set(names)].sort((a, b) => b.length - a.length);
    const text = String(value ?? "");
    const pieces = [];
    let from = 0;
    const letter = /[\p{L}\p{N}]/u;
    for (let at = text.indexOf("@"); at >= 0; at = text.indexOf("@", at + 1)) {
      if (at < from || letter.test(text[at - 1] || "") || /https?:\/\/\S*$/u.test(text.slice(0, at))) continue;
      const name = known.find((one) => plain(text.slice(at + 1, at + 1 + one.length)) === plain(one) && !letter.test(text[at + 1 + one.length] || ""));
      if (!name) continue;
      pieces.push([text.slice(from, at), false], [text.slice(at, at + 1 + name.length), true]);
      from = at + 1 + name.length;
    }
    pieces.push([text.slice(from), false]);
    return pieces;
  }
  function bizFrost(length, gone) {
    const any = (index, by) => (index + 1) * by % 1;
    return Array.from({ length: Math.min(48, 20 + length * 3) }, (_, index) => {
      const star = index % 7 === 3;
      const x = any(index, 0.61803);
      const size = star ? 6 + any(index, 0.37) * 5 : 1 + any(index, 0.73) * 1.8;
      const at = Math.round(x * 800 + any(index, 0.41421) * 380 - gone);
      const lasts = Math.round(1e3 + any(index, 0.27) * 800);
      return `<i class="${star ? "star" : ""}" style="left:${(x * 106 - 3).toFixed(1)}%;top:${(any(index, 0.75488) * 116 - 8).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--x:${(any(index, 0.53) * 12 - 4).toFixed(1)}px;--y:${(-3 - any(index, 0.89) * 9).toFixed(1)}px;animation-delay:${at}ms;animation-duration:${lasts}ms"></i>`;
    }).join("");
  }
  const bizTextHTML = (value, names) => bizPieces(value, names).map(([text, at]) => at ? `<span class="bz-at">${esc(text)}</span>` : textHTML(text)).join("");
  function bizNames(partner, group) {
    if (group) {
      const agents = group.labels.map((row) => [row.label, bizBot(row.a, 22, bizLookIn(group, row.m, row.a))]);
      const people = group.members.filter((row) => row.id !== group.you && row.joined && !agents.some(([name]) => plain(name) === plain(row.name))).map((row) => [row.name, bizFace(row.name, 22)]);
      return { agents: [...agents.length > 1 ? [["todos", ""]] : [], ...agents], people };
    }
    return { agents: partner && biz.chat === "persona" ? partner.theirs.map((name) => [bizShort(name), bizBot(name, 22, partner.looks[name] || BIZ_PLAIN)]) : [], people: [] };
  }
  const bizKnown = (partner, group) => {
    const { agents, people } = bizNames(partner, group);
    return [...agents, ...people].map(([name]) => name).concat(group ? group.members.map((row) => row.name) : partner ? [partner.name, ...[...partner.theirs, ...partner.mine].map(bizShort)] : []);
  };
  function bizBubble(row, names) {
    const files = filesOf(row.files);
    return `<div class="bub${row.text ? "" : " only-files"}">${row.text ? `<span class="said-text">${bizTextHTML(row.text, names)}</span>` : ""}${files}</div>`;
  }
  function bizChat(partner, chat) {
    const [kind, ...rest] = chat.split(":");
    const agent = rest.join(":");
    if (kind === "suyo") return { kind, agent, title: bizShort(agent), under: `Agente de ${partner.name}` };
    if (kind === "mio") return { kind, agent, title: bizShort(agent), under: `Lo que ${partner.name} le pregunta a tu agente` };
    return { kind, agent: "", title: partner.name, under: "Chat entre ustedes dos" };
  }
  async function openBusiness() {
    leaveSession();
    leaveMeeting();
    Object.assign(biz, { group: null, page: null, pick: null, partner: null, chat: null, messages: null, note: "", link: null, join: false, painted: "" });
    document.body.dataset.view = "business";
    toggleDrawer(false);
    paintSide();
    paintBiz();
    await pullBiz();
  }
  async function pullBiz() {
    const { partner, chat, group } = biz;
    try {
      const [view, said] = await Promise.all([api("/api/business"), group ? api(`/api/business/group?group=${encodeURIComponent(group)}`) : chat ? api(`/api/business/chat?partner=${encodeURIComponent(partner)}&chat=${encodeURIComponent(chat)}`) : null]);
      biz.view = view;
      if (biz.link && !view.invites.some((row) => row.id === biz.linkId)) biz.link = null;
      if (said && biz.partner === partner && biz.chat === chat && biz.group === group) biz.messages = said.messages;
      if (biz.group && !bizGroup()) Object.assign(biz, { group: null, page: null, messages: null });
      if (biz.partner && !bizPartner()) Object.assign(biz, { partner: null, chat: null, messages: null });
    } catch (error) {
      if (!biz.view) biz.note = error.message === "Failed to fetch" ? "Sin conexi\xF3n con tu Hermes. Prob\xE1 de nuevo." : error.message;
    }
    paintBiz();
    if (group && biz.group === group && !biz.page && document.body.dataset.view === "business" && !document.hidden && bizGroup()?.waiting > bizGroup()?.drafts && bizGroup()?.state !== "invited") {
      api("/api/business/seen", { method: "POST", body: { partner: group, chat: "grupo" } }).catch(() => {
      });
    }
    if (chat && biz.chat === chat && document.body.dataset.view === "business" && !document.hidden && bizPartner()?.chats.find((row) => row.chat === chat)?.waiting) {
      api("/api/business/seen", { method: "POST", body: { partner, chat } }).catch(() => {
      });
    }
  }
  async function bizDo(path, body, mark = path) {
    if (biz.busy) return null;
    biz.busy = mark;
    biz.note = "";
    paintBiz();
    let done = null;
    try {
      done = await api(`/api/business${path}`, { method: "POST", body });
    } catch (error) {
      biz.note = error.message;
    }
    biz.busy = "";
    await pullBiz();
    return done;
  }
  function bizGo(partner, chat) {
    Object.assign(biz, { group: null, page: null, pick: null, partner, chat, messages: null, note: "", join: false, link: null });
    paintBiz();
    pullBiz();
  }
  function bizHead(title, under, more) {
    return `<header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${biz.partner || biz.group || biz.page ? ICON.back : ICON.close}</button>
      <div class="hv-titles"><h1>${esc(title)}</h1><p>${esc(under)}</p></div>${more ? `<button type="button" class="round bz-more hs-more" aria-label="Opciones de ${esc(title)}" aria-haspopup="menu">${ICON.more}</button>` : ""}</header>`;
  }
  const bizNote = () => biz.note ? `<p class="hm-error" role="alert">${esc(biz.note)}</p>` : "";
  const bizCount = (n) => n ? `<b class="bz-count" aria-label="${n} por ver">${n}</b>` : "";
  function bizHome(view) {
    const rows = view.partners.map((row) => {
      const waiting = row.chats.reduce((sum, chat) => sum + chat.waiting, 0);
      const drafts = row.chats.reduce((sum, chat) => sum + chat.drafts, 0);
      const last = row.chats.map((chat) => chat.last).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at))[0];
      const words = row.state === "gone" ? "Desconectado" : row.paused ? "En pausa" : drafts ? "Hay una pregunta que espera por vos" : last ? `${last.author === owner() ? "Vos" : bizShort(last.author)}: ${last.text}` : "Conectado. Escribile cuando quieras.";
      return `<button type="button" class="kit-row${row.state === "gone" ? " bz-off" : ""}" data-partner="${esc(row.id)}">${bizFace(row.name)}<span class="kit-words"><strong>${esc(row.name)}</strong><small>${esc(words)}</small></span>${bizCount(waiting)}</button>`;
    }).join("");
    const link = biz.link ? `<section class="kit-extra bz-link"><h3>Tu invitaci\xF3n</h3><p>Mand\xE1sela a tu socio. Sirve una sola vez y tiene 48 horas para aceptarla; ya conectados, no vence. Copiala ahora: por seguridad no se vuelve a mostrar.</p><code>${esc(biz.link)}</code><button type="button" class="kit-copy" data-biz="copy">${biz.copied ? ICON.check : ICON.copy}<span>${biz.copied ? "Copiada" : "Copiar invitaci\xF3n"}</span></button></section>` : "";
    const join = biz.join ? `<section class="kit-extra"><h3>Peg\xE1 la invitaci\xF3n</h3><p>Es el enlace que te mand\xF3 tu socio.</p><input id="bz-join" class="bz-input" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://\u2026/socio/\u2026" aria-label="Enlace de la invitaci\xF3n" value="${esc(biz.joinText)}" />
      <div class="bz-acts"><button type="button" class="na-main" data-biz="accept"${biz.joinText.trim() && !biz.busy ? "" : " disabled"}>${biz.busy === "accept" ? "Conectando\u2026" : "Conectar"}</button><button type="button" class="na-ghost" data-biz="nojoin">Cancelar</button></div></section>` : "";
    const open = view.invites.length && !biz.link ? `<div class="bz-invites">${view.invites.map((row) => `<p><span>Invitaci\xF3n sin usar, vence el ${esc(when(row.expires_at))}</span><button type="button" class="me-link" data-cancel="${esc(row.id)}">Cancelar</button></p>`).join("")}</div>` : "";
    return `<div class="kit-list bz-home">${bizNote()}
      ${view.groups.length ? `<section class="bz-part bz-rows"><h2>Grupos</h2>${view.groups.map(bizGroupRow).join("")}</section>${rows ? '<h2 class="bz-title">Socios</h2>' : ""}` : ""}
      ${rows || (biz.join || biz.link || view.groups.length ? "" : `<div class="bz-empty">${ICON.business}<h2>Conect\xE1 tu Hermes con el de un socio</h2><p>Chatean ustedes dos, o le pregunt\xE1s a su Grok y \xE9l a tus agentes. Lo que contesta tu agente no sale hasta que vos lo aprob\xE1s.</p></div>`)}
      ${link}${join}
      ${biz.join ? "" : `<div class="bz-acts bz-start">${view.partners.some((row) => row.state === "active") ? '<button type="button" class="na-main" data-biz="newgroup">Crear un grupo</button>' : ""}<button type="button" class="${view.partners.length || biz.link ? "na-ghost" : "na-main"}" data-biz="invite"${biz.busy ? " disabled" : ""}>${biz.busy === "invite" ? "Creando\u2026" : biz.link ? "Otra invitaci\xF3n" : "Invitar a un socio"}</button><button type="button" class="na-ghost" data-biz="join">Tengo una invitaci\xF3n</button></div>`}
      ${open}</div>`;
  }
  function bizRow(partner, chat) {
    const about = bizChat(partner, chat.chat);
    const last = chat.last ? `${chat.last.author === owner() ? "Vos" : bizShort(chat.last.author)}: ${chat.last.text}` : about.kind === "persona" ? "Escribile directo" : about.kind === "suyo" ? "Preguntale algo" : "Todav\xEDa no le pregunt\xF3 nada";
    const words = chat.drafts ? "Hay una pregunta que espera por vos" : !chat.open ? "Ya no se comparte" : last;
    return `<button type="button" class="kit-row${chat.open ? "" : " bz-off"}" data-chat="${esc(chat.chat)}">${about.kind === "persona" ? bizFace(partner.name) : about.kind === "suyo" ? bizBot(about.agent, 44, partner.looks[about.agent] || BIZ_PLAIN) : `<span class="kit-fig">${figure(about.agent, 40)}</span>`}<span class="kit-words"><strong>${esc(about.title)}</strong><small>${esc(words)}</small></span>${bizCount(chat.waiting)}</button>`;
  }
  function bizPartnerHTML(view, partner) {
    const of = (kind) => partner.chats.filter((row) => row.chat === kind || row.chat.startsWith(`${kind}:`)).filter((row) => kind !== "mio" || row.last).map((row) => bizRow(partner, row)).join("");
    const gone = partner.state === "gone";
    const share = gone ? "" : `<section class="bz-part"><h2>Lo que vos compart\xEDs</h2><p class="hm-muted">Mientras est\xE9 apagado, ${esc(partner.name)} no sabe que existe. Solo se comparten agentes de Grok.</p>
      ${view.shareable.length ? `<div class="bz-share"><button type="button" role="switch" aria-checked="${partner.also_new}" data-biz="alsonew"${biz.busy ? " disabled" : ""}><span class="kit-words"><strong>Compartir tambi\xE9n los nuevos</strong><small>El agente que agregues despu\xE9s le aparece solo a ${esc(partner.name)}.</small></span><i class="hf-switch${partner.also_new ? " on" : ""}" aria-hidden="true"></i></button>${view.shareable.map((row) => {
      const on = partner.mine.includes(row.agent);
      return `<button type="button" role="switch" aria-checked="${on}" data-share="${esc(row.agent)}"${biz.busy ? " disabled" : ""}><span class="kit-fig">${figure(row.agent, 34)}</span><span class="kit-words"><strong>${esc(bizShort(row.agent))}</strong><small>${esc(row.does)}</small></span><i class="hf-switch${on ? " on" : ""}" aria-hidden="true"></i></button>`;
    }).join("")}</div>` : '<p class="hm-muted">Todav\xEDa no ten\xE9s agentes de Grok en tu equipo. Agregalos en \xABConectar tus IAs\xBB.</p>'}</section>`;
    return `<div class="kit-list bz-one">${bizNote()}
      ${gone ? '<p class="bz-state">Ya no est\xE1n conectados. Los mensajes siguen ac\xE1 hasta que los borres.</p>' : partner.paused ? '<div class="bz-state"><span>En pausa: no entra ni sale nada.</span><button type="button" class="me-link" data-biz="resume">Reanudar</button></div>' : ""}
      ${of("persona")}
      <section class="bz-part"><h2>Sus agentes</h2>${of("suyo") || `<p class="hm-muted">${gone ? "Sin conversaciones." : `${esc(partner.name)} todav\xEDa no comparte ninguno.`}</p>`}</section>
      ${of("mio") ? `<section class="bz-part"><h2>Lo que les pregunta a los tuyos</h2>${of("mio")}</section>` : ""}
      ${share}</div>`;
  }
  const BIZ_STATE = {
    sending: () => "Enviando\u2026",
    waiting: (partner, agent) => `${bizShort(agent)} lo est\xE1 viendo`,
    permission: (partner) => `Ya contest\xF3. Espera el permiso de ${partner.name}`,
    declined: (partner) => `${partner.name} prefiri\xF3 no contestar`
  };
  function bizAsk(place2, row, agent) {
    const who = esc(bizShort(agent));
    if (row.state === "declined") return `<p class="bz-word">${who} no contest\xF3</p>`;
    if (!place2.active || !["asked", "draft", "stuck"].includes(row.state)) return "";
    const editing = biz.editing[row.id];
    const text = biz.texts[row.id] ?? row.draft ?? "";
    const off = biz.busy || place2.paused ? " disabled" : "";
    const answered = row.draft !== null && row.draft !== void 0;
    const brings = bizBrings(row);
    if (!editing && row.state !== "draft") {
      return `<div class="bz-wait"><p>${row.state === "stuck" ? `${who} no pudo contestar${row.note ? `: ${esc(row.note)}` : "."}` : `${who} la est\xE1 pensando. Te aviso cuando tenga la respuesta.`}</p><div class="bz-acts"><button type="button" class="na-ghost" data-edit="${row.id}">Contestar yo</button><button type="button" class="na-ghost" data-decline="${row.id}"${off}>No contestar</button></div></div>`;
    }
    return `<section class="bz-draft" aria-label="Respuesta esperando tu permiso"><header>${BIZ_LOCK}<span>${answered ? `${who} contest\xF3. Falta tu permiso` : "Tu respuesta"}</span></header>
      ${editing ? `<textarea id="bz-${row.id}" data-text="${row.id}" rows="4" maxlength="4000" aria-label="Respuesta para ${esc(place2.whom)}">${esc(text)}</textarea>` : `<div class="bz-text">${bizTextHTML(text, place2.names || [])}</div>`}
      ${brings.length ? `<div class="bub bz-brings">${brings.map((file) => `<div>${filesOf([file])}<button type="button" data-leave="${row.id}|${esc(file.id)}" aria-label="No mandar ${esc(file.name)}">${ICON.close}</button></div>`).join("")}</div>` : ""}
      ${row.note ? `<small>${esc(row.note)}</small>` : ""}
      <small>${row.helped ? "Con ayuda de Claude. " : ""}${esc(place2.blind)}</small>
      <div class="bz-acts"><button type="button" class="na-main" data-approve="${row.id}"${text.trim() || brings.length ? off : " disabled"}>${biz.busy === `ok${row.id}` ? "Enviando\u2026" : "Enviar"}</button>${editing ? `<button type="button" class="na-ghost" data-unedit="${row.id}">${answered ? "Dejarla como estaba" : "Cancelar"}</button>` : `<button type="button" class="na-ghost" data-edit="${row.id}">Cambiar</button>`}<button type="button" class="na-ghost" data-decline="${row.id}"${off}>No enviar</button></div></section>`;
  }
  const bizBrings = (row) => (row.draft_files || []).filter((file) => !(biz.drop[row.id] || []).includes(file.id));
  function bizFailed(row, again) {
    return `<div class="bz-failed"><span>No se envi\xF3. ${esc(row.note || "")}</span>${again ? `<button type="button" class="me-link" data-retry="${row.id}"${biz.busy ? " disabled" : ""}>Reintentar</button>` : ""}</div>`;
  }
  function bizDay(when2, day) {
    const at = new Date(when2);
    const today = at.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
    return [today === day ? "" : `<p class="day"><span>${esc(at.toDateString() === (/* @__PURE__ */ new Date()).toDateString() ? "Hoy" : today)}</span></p>`, today];
  }
  function bizLog(partner, about) {
    if (!biz.messages) return '<p class="hv-wait">Cargando\u2026</p>';
    if (!biz.messages.length) {
      const words = about.kind === "persona" ? `Lo que escribas ac\xE1 le llega a ${partner.name}, a su Hermes.` : about.kind === "suyo" ? `Preguntale algo a ${about.title}. ${partner.name} revisa la respuesta antes de que te llegue.` : `Cuando ${partner.name} le pregunte algo a ${about.title}, lo ves ac\xE1. Nada sale sin tu permiso.`;
      return `<p class="bz-hint">${esc(words)}</p>`;
    }
    let day = "";
    const rows = biz.messages.map((row) => {
      const at = new Date(row.at);
      const [head, next] = bizDay(row.at, day);
      day = next;
      const state2 = row.mine ? BIZ_STATE[row.state]?.(partner, about.agent) || "" : "";
      const meta = [at.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" }), row.helped && row.re ? "Con ayuda de Claude" : "", state2].filter(Boolean).join(" \xB7 ");
      const isAgent = Boolean(about.agent) && row.author === about.agent;
      const face = row.mine ? "" : `<span class="ava">${isAgent ? bizBot(about.agent, 28, partner.looks[about.agent] || BIZ_PLAIN) : bizFace(row.author, 28)}</span>`;
      const name = row.mine && !isAgent ? "" : `<span class="who-name${row.mine ? " bz-mine" : ""}">${row.mine ? bizBot(about.agent, 20) : ""}${esc(bizShort(row.author))}</span>`;
      const failed = row.mine && row.state === "failed" ? bizFailed(row, partner.state === "active") : "";
      return `${head}<div class="grp${row.mine ? " mine" : ""}">${face}<div class="stack">${name}${bizBubble(row, bizKnown(partner, null))}<span class="meta">${esc(meta)}</span></div></div>${failed}${about.kind === "mio" && !row.mine ? bizAsk({ active: partner.state === "active", paused: partner.paused, whom: partner.name, blind: `${partner.name} todav\xEDa no ve nada de esto.` }, row, about.agent) : ""}`;
    }).join("");
    return `<div class="log hv-log">${rows}</div>`;
  }
  const bizGroup = () => biz.view?.groups.find((row) => row.id === biz.group) || null;
  const bizAnd = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
  function bizOpen(group, page = null) {
    Object.assign(biz, { group, page, partner: null, chat: null, messages: null, note: "", join: false, link: null, pick: null });
    paintBiz();
    pullBiz();
    if (group && !page) api("/api/business/group/sync", { method: "POST", body: { group } }).then(() => {
      if (biz.group === group) pullBiz();
    }).catch(() => {
    });
  }
  function bizGroupRow(group) {
    const others = group.members.filter((row) => row.id !== group.you).map((row) => row.name);
    const last = group.last ? `${group.last.mine ? "Vos" : bizShort(group.last.author)}: ${group.last.text}` : others.length ? `Con ${bizAnd(others)}` : "Todav\xEDa no hay nadie m\xE1s";
    const words = group.state === "invited" ? `${group.host} te invit\xF3` : group.state === "gone" ? "Cerrado" : group.drafts ? "Hay una respuesta que espera por vos" : last;
    return `<button type="button" class="kit-row${group.state === "gone" ? " bz-off" : ""}" data-group="${esc(group.id)}"><span class="bz-face" style="width:44px;height:44px" aria-hidden="true">${ICON.business}</span><span class="kit-words"><strong>${esc(group.name)}</strong><small>${esc(words)}</small></span>${bizCount(group.waiting)}</button>`;
  }
  function bizAgents(on, attr) {
    if (!biz.view.shareable.length) return '<p class="hm-muted">Todav\xEDa no ten\xE9s agentes de Grok en tu equipo. Agregalos en \xABConectar tus IAs\xBB.</p>';
    return `<div class="bz-share">${biz.view.shareable.map((row) => {
      const yes = on.includes(row.agent);
      return `<button type="button" role="switch" aria-checked="${yes}" data-${attr}="${esc(row.agent)}"${biz.busy ? " disabled" : ""}><span class="kit-fig">${figure(row.agent, 34)}</span><span class="kit-words"><strong>${esc(bizShort(row.agent))}</strong><small>${esc(row.does)}</small></span><i class="hf-switch${yes ? " on" : ""}" aria-hidden="true"></i></button>`;
    }).join("")}</div>`;
  }
  function bizPick() {
    biz.pick || (biz.pick = { name: "", partners: [], agents: biz.view.shareable.map((row) => row.agent) });
    return biz.pick;
  }
  function bizPartnerPicks(partners, picked) {
    return `<div class="bz-share">${partners.map((row) => {
      const yes = picked.includes(row.id);
      return `<button type="button" role="switch" aria-checked="${yes}" data-pickpartner="${esc(row.id)}"${biz.busy ? " disabled" : ""}>${bizFace(row.name, 34)}<span class="kit-words"><strong>${esc(row.name)}</strong></span><i class="hf-switch${yes ? " on" : ""}" aria-hidden="true"></i></button>`;
    }).join("")}</div>`;
  }
  const bizFree = () => biz.view.partners.filter((row) => row.state === "active" && !row.paused);
  function bizNewGroup() {
    const pick = bizPick();
    const ready = pick.name.trim() && pick.partners.length && !biz.busy;
    return `<div class="kit-list bz-one">${bizNote()}
      <section class="bz-part"><h2><label for="bz-gname">Nombre del grupo</label></h2><input id="bz-gname" class="bz-input" type="text" maxlength="60" autocomplete="off" placeholder="Por ejemplo, Proyecto playa" value="${esc(pick.name)}" /></section>
      <section class="bz-part"><h2>Socios</h2>${bizPartnerPicks(bizFree(), pick.partners)}<p class="hm-muted">A cada uno le llega la invitaci\xF3n, y elige qu\xE9 agentes trae.</p></section>
      <section class="bz-part"><h2>Tus agentes en el grupo</h2>${bizAgents(pick.agents, "pickagent")}<p class="hm-muted">Contestan solo cuando alguien los nombra con @, y nada sale sin tu permiso.</p></section>
      <div class="bz-acts bz-start"><button type="button" class="na-main" data-biz="makegroup"${ready ? "" : " disabled"}>${biz.busy === "makegroup" ? "Creando\u2026" : "Crear el grupo"}</button></div></div>`;
  }
  function bizInvited(group) {
    const pick = bizPick();
    const others = group.members.filter((row) => row.id !== group.you);
    return `<div class="kit-list bz-one">${bizNote()}
      <p class="bz-lead">${esc(group.host)} te invit\xF3 a este grupo. Si entr\xE1s, todos leen lo que escribas ac\xE1, y vos ves lo que se diga desde ese momento.</p>
      <section class="bz-part"><h2>Qui\xE9nes est\xE1n</h2>${bizPeople(group, others)}</section>
      <section class="bz-part"><h2>Tus agentes en el grupo</h2>${bizAgents(pick.agents, "pickagent")}<p class="hm-muted">Contestan solo cuando alguien los nombra con @, y nada sale sin tu permiso.</p></section>
      <div class="bz-acts bz-start"><button type="button" class="na-main" data-biz="joingroup"${biz.busy ? " disabled" : ""}>${biz.busy === "joingroup" ? "Entrando\u2026" : "Entrar al grupo"}</button><button type="button" class="na-ghost" data-biz="nogroup"${biz.busy ? " disabled" : ""}>No, gracias</button></div></div>`;
  }
  function bizPeople(group, rows) {
    return `<div class="bz-share">${rows.map((row) => {
      const agents = row.joined ? row.agents.length ? `Trae a ${bizAnd(row.agents.map(bizShort))}` : "Sin agentes" : "Todav\xEDa no acept\xF3";
      const out = group.own && group.state === "active" && row.id !== group.you ? `<button type="button" class="me-link" data-out="${esc(row.id)}">Sacar</button>` : "";
      return `<div class="bz-person">${bizFace(row.name, 34)}<span class="kit-words"><strong>${esc(row.name)}${row.id === group.you ? " (vos)" : ""}</strong><small class="bz-brought">${row.agents.map((agent) => bizBot(agent, 22, bizLookIn(group, row.id, agent))).join("")}<span>${esc(agents)}</span></small></span>${out}</div>`;
    }).join("")}</div>`;
  }
  function bizInfo(group) {
    const free = group.own ? bizFree().filter((row) => !group.partners.includes(row.id)) : [];
    const pick = bizPick();
    return `<div class="kit-list bz-one">${bizNote()}
      <section class="bz-part"><h2>Qui\xE9nes est\xE1n</h2>${bizPeople(group, group.members)}${group.own ? "" : `<p class="hm-muted">El grupo es de ${esc(group.host)}: los mensajes pasan por su Hermes.</p>`}</section>
      ${group.state === "active" ? `<section class="bz-part"><h2>Tus agentes en el grupo</h2>${bizAgents(group.mine, "groupagent")}</section>` : ""}
      ${free.length && group.state === "active" ? `<section class="bz-part"><h2>Sumar socios</h2>${bizPartnerPicks(free, pick.partners)}<div class="bz-acts"><button type="button" class="na-ghost" data-biz="addgroup"${pick.partners.length && !biz.busy ? "" : " disabled"}>Invitar al grupo</button></div></section>` : ""}</div>`;
  }
  function bizGroupLog(group) {
    if (!biz.messages) return '<p class="hv-wait">Cargando\u2026</p>';
    if (!biz.messages.length) return `<p class="bz-hint">${esc(group.labels.length ? "Lo que escribas lo leen todos. Para preguntarle a un agente, nombralo con @." : "Lo que escribas lo leen todos. Todav\xEDa nadie trajo agentes.")}</p>`;
    const place2 = { active: group.state === "active", paused: group.paused, whom: "el grupo", blind: "El grupo todav\xEDa no ve nada de esto.", names: bizKnown(null, group) };
    let day = "";
    const rows = biz.messages.map((row) => {
      const [head, next] = bizDay(row.at, day);
      day = next;
      const label2 = (ask) => group.labels.find((one) => one.m === ask.m && one.a === ask.a)?.label || bizShort(ask.a);
      const asks = row.asks.filter((ask) => !ask.answered && ask.m !== group.you).map((ask) => `${label2(ask)} ${ask.s === "permission" ? "espera permiso" : ask.s === "declined" ? "no va a contestar" : "lo est\xE1 viendo"}`);
      const late = row.late.length ? `Falta que le llegue a ${bizAnd(row.late)}` : "";
      const meta = [new Date(row.at).toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" }), row.helped ? "Con ayuda de Claude" : "", row.state === "sending" ? "Enviando\u2026" : "", late, ...asks].filter(Boolean).join(" \xB7 ");
      const who = row.agent ? `${bizShort(row.agent)} \xB7 ${row.mine ? "tu agente" : `agente de ${row.author}`}` : row.mine ? "" : row.author;
      const face = row.mine ? "" : `<span class="ava">${row.agent ? bizBot(row.agent, 28, bizLookIn(group, row.member, row.agent)) : bizFace(row.author, 28)}</span>`;
      const failed = row.mine && row.state === "failed" ? bizFailed(row, place2.active) : "";
      return `${head}<div class="grp${row.mine ? " mine" : ""}">${face}<div class="stack">${who ? `<span class="who-name${row.mine ? " bz-mine" : ""}">${row.mine ? bizBot(row.agent, 20) : ""}${esc(who)}</span>` : ""}${bizBubble(row, place2.names)}<span class="meta">${esc(meta)}</span></div></div>${failed}${row.own.map((ask) => bizAsk(place2, ask, ask.agent)).join("")}`;
    }).join("");
    return `<div class="log hv-log">${rows}</div>`;
  }
  function bizCalls(partner, group) {
    const { agents, people } = bizNames(partner, group);
    if (!agents.length && !people.length) return "";
    const one = ([name, face], quiet) => `<button type="button" data-call="${esc(name)}"${quiet ? " data-quiet hidden" : ""}>${face}<span>@${esc(name)}</span></button>`;
    return `<div class="bz-calls" role="group" aria-label="Nombrar a alguien">${agents.map((row) => one(row, !group)).join("")}${people.map((row) => one(row, true)).join("")}</div>`;
  }
  function bizFoot(partner, group, place2, whom, hint) {
    const draft = biz.texts[place2] || "";
    const files = biz.files[place2] || [];
    const tray = files.length ? `<div class="file-tray">${files.map((item, index) => `<span class="file-chip">${item.preview ? `<img src="${esc(item.preview)}" alt="" />` : '<i aria-hidden="true">\u25A4</i>'}<span class="file-name">${esc(item.name)}</span><span class="file-size">${esc(bridge()?.files.size(item.blob.size) || "")}</span><button type="button" data-unfile="${index}" aria-label="Quitar ${esc(item.name)}">\xD7</button></span>`).join("")}</div>` : "";
    return `<footer class="hv-foot hv-compose">${bizCalls(partner, group)}${tray}<div class="hv-field bz-field"><button type="button" class="bz-clip" data-biz="clip" aria-label="Adjuntar fotos, videos o archivos"${biz.busy ? " disabled" : ""}>${ICON.clip}</button><div class="bz-say"><div class="bz-ink" aria-hidden="true"></div><textarea id="bz-say" rows="1" maxlength="4000" aria-label="Mensaje para ${esc(whom)}" placeholder="${esc(hint)}">${esc(draft)}</textarea></div><button type="button" class="ns-send" data-biz="send" aria-label="Enviar"${(draft.trim() || files.length) && !biz.busy ? "" : " disabled"}>${ICON.send}</button></div></footer>`;
  }
  async function bizTake(place2, chosen) {
    var _a;
    const kit2 = bridge().files;
    biz.note = "";
    for (const file of chosen) {
      try {
        const list2 = (_a = biz.files)[place2] || (_a[place2] = []);
        if (list2.length >= kit2.max) throw new Error(`Van hasta ${kit2.max} archivos por mensaje.`);
        const ready = await kit2.prepare(file);
        list2.push({ ...ready, preview: ready.image ? URL.createObjectURL(ready.blob) : "" });
      } catch (error) {
        biz.note = error.message;
      }
    }
    paintBiz();
  }
  function bizGroupMenu(anchor, group) {
    const leave = group.own ? { text: "Cerrar el grupo", danger: true, act: () => bizSure(anchor, `\xBFCerrar \xAB${group.name}\xBB?`, "Se cierra para todos. Lo hablado queda en cada Hermes.", "Cerrar el grupo", () => bizDo("/group/leave", { group: group.id })) } : { text: "Salir del grupo", danger: true, act: () => bizSure(anchor, `\xBFSalir de \xAB${group.name}\xBB?`, "Dej\xE1s de recibir lo que se escriba.", "Salir del grupo", () => bizDo("/group/leave", { group: group.id })) };
    const erase = { text: "Borrar la conversaci\xF3n", danger: true, act: () => bizSure(anchor, `\xBFBorrar lo hablado en \xAB${group.name}\xBB?`, "Se borra de tu Hermes y no se puede recuperar.", "Borrar", () => bizDo("/group/forget", { group: group.id })) };
    openMenu(anchor, [{ text: "Qui\xE9nes est\xE1n y agentes", act: () => bizOpen(group.id, "info") }, group.state === "gone" ? erase : leave]);
  }
  function bizTyping(say) {
    const before = say.value.slice(0, say.selectionStart);
    const found = /(^|[^\p{L}\p{N}])@([\p{L}\p{N}]*(?: [\p{L}\p{N}]+)*)$/u.exec(before);
    return found ? { at: before.length - found[2].length - 1, word: plain(found[2]) } : null;
  }
  function bindGroup(group) {
    const on = (selector, act) => bizScreen.querySelectorAll(selector).forEach((el) => el.addEventListener("click", () => act(el)));
    const flip = (rows, one) => rows.includes(one) ? rows.filter((row) => row !== one) : [...rows, one];
    on("[data-group]", (el) => bizOpen(el.dataset.group));
    on("[data-pickpartner]", (el) => {
      const pick = bizPick();
      pick.partners = flip(pick.partners, el.dataset.pickpartner);
      paintBiz();
    });
    on("[data-pickagent]", (el) => {
      const pick = bizPick();
      pick.agents = flip(pick.agents, el.dataset.pickagent);
      paintBiz();
    });
    on("[data-groupagent]", (el) => bizDo("/group/join", { group: group.id, agents: flip(group.mine, el.dataset.groupagent) }));
    on("[data-out]", (el) => {
      const member = group.members.find((row) => row.id === el.dataset.out);
      bizSure(el, `\xBFSacar a ${member.name}?`, "Deja de recibir lo que se escriba, con sus agentes.", "Sacar", () => bizDo("/group/remove", { group: group.id, member: member.id }));
    });
    on("[data-call]", (el) => {
      const say = bizScreen.querySelector("#bz-say");
      const upTo = bizTyping(say);
      const head = upTo === null ? say.value.replace(/\s+$/u, "") : say.value.slice(0, upTo.at);
      const tail = upTo === null ? "" : say.value.slice(say.selectionStart);
      const start = `${head}${head && !/\s$/u.test(head) ? " " : ""}@${el.dataset.call} `;
      say.value = start + tail.replace(/^\s+/u, "");
      say.focus();
      say.setSelectionRange(start.length, start.length);
      say.dispatchEvent(new Event("input"));
    });
    const name = bizScreen.querySelector("#bz-gname");
    name?.addEventListener("input", () => {
      bizPick().name = name.value;
      bizScreen.querySelector('[data-biz="makegroup"]').disabled = !name.value.trim() || !biz.pick.partners.length;
    });
  }
  const bizGroupActs = {
    newgroup: () => bizOpen(null, "new"),
    makegroup: async () => {
      const done = await bizDo("/group/new", bizPick(), "makegroup");
      if (done) bizOpen(done.group);
    },
    joingroup: async () => {
      if (await bizDo("/group/join", { group: biz.group, agents: bizPick().agents }, "joingroup")) bizOpen(biz.group);
    },
    nogroup: async () => {
      if (await bizDo("/group/leave", { group: biz.group })) {
        await bizDo("/group/forget", { group: biz.group });
        bizOpen(null);
      }
    },
    addgroup: async () => {
      if (await bizDo("/group/add", { group: biz.group, partners: bizPick().partners })) {
        biz.pick = null;
        paintBiz();
      }
    }
  };
  function paintBiz() {
    if (document.body.dataset.view !== "business") return;
    const partner = bizPartner();
    const about = partner && biz.chat ? bizChat(partner, biz.chat) : null;
    const group = biz.view ? bizGroup() : null;
    const place2 = `${biz.group || biz.partner || ""}|${biz.page || biz.chat || ""}`;
    const same = biz.painted === place2;
    const old = bizScreen.querySelector(".hv-body");
    const atEnd = !old || old.scrollHeight - old.scrollTop - old.clientHeight < 120;
    const count = biz.messages?.length || 0;
    let body;
    let foot = "";
    let head;
    if (biz.page === "new" && biz.view) {
      head = bizHead("Grupo nuevo", "Tus socios y los agentes de cada uno");
      body = bizNewGroup();
    } else if (group) {
      const others = group.members.filter((row) => row.id !== group.you && row.joined).map((row) => row.name);
      head = bizHead(group.name, group.state === "gone" ? "Cerrado" : group.state === "invited" ? `Invitaci\xF3n de ${group.host}` : others.length ? `Vos, ${bizAnd(others)}` : "Esperando que entren tus socios", group.state !== "invited" && !biz.page);
      if (group.state === "invited") body = bizInvited(group);
      else if (biz.page === "info") body = bizInfo(group);
      else {
        body = `${bizGroupLog(group)}${bizNote()}`;
        foot = group.state === "active" && !group.paused ? bizFoot(null, group, place2, "el grupo", "Escribile al grupo\u2026") : `<footer class="hv-foot"><p class="hm-muted">${esc(group.state === "gone" ? "Ya no est\xE1s en este grupo." : `Ten\xE9s en pausa a ${group.host}, que tiene el grupo.`)}</p></footer>`;
      }
    } else if (!partner) {
      head = bizHead("Chat Business", "Tus socios y sus agentes");
      body = biz.view ? bizHome(biz.view) : biz.note ? bizNote() : '<p class="hv-wait">Cargando\u2026</p>';
    } else if (!about) {
      head = bizHead(partner.name, partner.state === "gone" ? "Desconectado" : partner.paused ? "En pausa" : `Conectado \xB7 ${partner.host}`, true);
      body = bizPartnerHTML(biz.view, partner);
    } else {
      const can = partner.state === "active" && !partner.paused && partner.chats.find((row) => row.chat === biz.chat)?.open;
      head = bizHead(about.title, about.under);
      body = `${bizLog(partner, about)}${bizNote()}`;
      foot = about.kind === "mio" ? "" : can ? bizFoot(partner, null, place2, about.title, about.kind === "suyo" ? `Preguntale a ${about.title}\u2026` : `Escribile a ${partner.name}\u2026`) : `<footer class="hv-foot"><p class="hm-muted">${esc(partner.state === "gone" ? "Ya no est\xE1n conectados." : partner.paused ? `Ten\xE9s en pausa a ${partner.name}.` : `${partner.name} ya no comparte este agente.`)}</p></footer>`;
    }
    const html = `<div class="hv">${head}<div class="hv-body">${body}</div>${foot}</div>`;
    if (same && html === biz.key) return;
    const live = document.activeElement;
    const typing = live && bizScreen.contains(live) && live.id && "selectionStart" in live ? { id: live.id, from: live.selectionStart, to: live.selectionEnd } : null;
    const top = old?.scrollTop || 0;
    const media = new Map(same ? [...bizScreen.querySelectorAll(".hv-body .shot img, .hv-body .clip")].map((el) => [el.getAttribute("src"), el]) : []);
    repaint(bizScreen, html, same);
    if (media.size) {
      bizScreen.querySelectorAll(".hv-body .shot img, .hv-body .clip").forEach((el) => {
        const before = media.get(el.getAttribute("src"));
        if (!before) return;
        media.delete(el.getAttribute("src"));
        el.replaceWith(before);
      });
      bizScreen.querySelector(".hv-body").scrollTop = top;
    }
    biz.key = html;
    biz.painted = place2;
    const field = typing && document.getElementById(typing.id);
    if (field) {
      field.focus({ preventScroll: true });
      try {
        field.setSelectionRange(typing.from, typing.to);
      } catch {
      }
    }
    const now = bizScreen.querySelector(".hv-body");
    const talking = about || group && !biz.page;
    if (talking && biz.messages && (biz.shown !== place2 || atEnd && count !== biz.count)) {
      now.scrollTop = now.scrollHeight;
      let stay = true;
      ["wheel", "touchmove", "pointerdown"].forEach((name) => now.addEventListener(name, () => {
        stay = false;
      }, { passive: true, once: true }));
      now.querySelectorAll(".shot img, .clip").forEach((el) => el.addEventListener(el.matches("img") ? "load" : "loadedmetadata", () => {
        if (stay) now.scrollTop = now.scrollHeight;
      }, { once: true }));
    }
    if (!talking) biz.shown = "";
    else if (biz.messages) biz.shown = place2;
    biz.count = count;
    bindBiz(partner, place2, group);
    bindGroup(group);
  }
  function bizSure(anchor, ask, note, yes, act) {
    openMenu(anchor, [{ ask, note }, { text: yes, danger: true, act }, { text: "Cancelar", act() {
    } }]);
  }
  function bizMenu(anchor, partner) {
    if (partner.state === "gone") {
      openMenu(anchor, [{ text: "Borrar la conversaci\xF3n", danger: true, act: () => bizSure(anchor, `\xBFBorrar lo hablado con ${partner.name}?`, "Se borra de tu Hermes y no se puede recuperar.", "Borrar", () => bizDo("/forget", { partner: partner.id })) }]);
      return;
    }
    openMenu(anchor, [
      partner.paused ? { text: "Reanudar", act: () => bizDo("/pause", { partner: partner.id, paused: false }) } : { text: "Poner en pausa", note: "No entra ni sale nada hasta que lo reanudes", act: () => bizDo("/pause", { partner: partner.id, paused: true }) },
      { text: "Desconectar", danger: true, act: () => bizSure(anchor, `\xBFDesconectar a ${partner.name}?`, "Se corta de los dos lados. Para volver hace falta otra invitaci\xF3n.", "Desconectar", () => bizDo("/disconnect", { partner: partner.id })) }
    ]);
  }
  async function bizSend(place2) {
    var _a;
    const text = (biz.texts[place2] || "").trim();
    const files = biz.files[place2] || [];
    if (!text && !files.length || biz.busy) return;
    const { partner, group } = biz;
    let { chat } = biz;
    const named = !group && chat === "persona" ? bizPieces(text, bizPartner().theirs.map(bizShort)).find((piece) => piece[1]) : null;
    if (named) chat = `suyo:${bizPartner().theirs.find((name) => plain(bizShort(name)) === plain(named[0].slice(1)))}`;
    biz.texts[place2] = "";
    biz.files[place2] = [];
    biz.note = "";
    if (named) Object.assign(biz, { chat, messages: null });
    biz.messages = [...biz.messages || [], { id: "nuevo", mine: true, author: owner(), agent: null, asks: [], own: [], late: [], text, files: files.map((item) => ({ name: item.name, mime: item.image ? "image/jpeg" : item.blob.type || "", url: item.preview || "#" })), state: "sending", at: (/* @__PURE__ */ new Date()).toISOString() }];
    let done = null;
    try {
      if (files.length) {
        biz.busy = "send";
        paintBiz();
        for (const item of files) item.id || (item.id = await bridge().files.upload(item));
        biz.busy = "";
      }
      const ids = files.map((item) => item.id);
      done = group ? await bizDo("/group/send", { group, text, files: ids }, "send") : await bizDo("/send", { partner, chat, text, files: ids }, "send");
    } catch (error) {
      biz.busy = "";
      biz.note = error.message;
      biz.messages = (biz.messages || []).filter((row) => row.id !== "nuevo");
    }
    if (done) {
      files.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
      return;
    }
    const back = named ? `${partner}|${chat}` : place2;
    (_a = biz.texts)[back] || (_a[back] = text);
    if (!biz.files[back]?.length) biz.files[back] = files;
    paintBiz();
  }
  function bindBiz(partner, place2, group) {
    const path = (name) => group ? `/group${name}` : name;
    const at = group ? { group: group.id } : { partner: partner?.id };
    const on = (selector, act) => bizScreen.querySelectorAll(selector).forEach((el) => el.addEventListener("click", () => act(el)));
    on(".hv-back", () => {
      if (biz.group && biz.page) bizOpen(biz.group);
      else if (biz.group || biz.page) bizOpen(null);
      else if (biz.chat) bizGo(biz.partner, null);
      else if (biz.partner) bizGo(null, null);
      else {
        bridge()?.showStage();
        paintSide();
      }
    });
    on(".hv-titles", () => bizScreen.querySelector(".hv-body").scrollTo({ top: 0, behavior: "smooth" }));
    on(".bz-more", (el) => group ? bizGroupMenu(el, group) : bizMenu(el, partner));
    on("[data-partner]", (el) => bizGo(el.dataset.partner, null));
    on("[data-chat]", (el) => bizGo(biz.partner, el.dataset.chat));
    on("[data-cancel]", (el) => bizDo("/invite/cancel", { id: el.dataset.cancel }));
    on("[data-retry]", (el) => bizDo(path("/retry"), { ...at, id: el.dataset.retry }));
    on("[data-share]", (el) => {
      const name = el.dataset.share;
      bizDo("/share", { partner: partner.id, agents: partner.mine.includes(name) ? partner.mine.filter((row) => row !== name) : [...partner.mine, name] });
    });
    on("[data-edit]", (el) => {
      biz.editing[el.dataset.edit] = true;
      paintBiz();
      document.getElementById(`bz-${el.dataset.edit}`)?.focus();
    });
    on("[data-unedit]", (el) => {
      delete biz.editing[el.dataset.unedit];
      delete biz.texts[el.dataset.unedit];
      paintBiz();
    });
    on("[data-approve]", async (el) => {
      const id = el.dataset.approve;
      const row = (group ? biz.messages.flatMap((message) => message.own) : biz.messages).find((message) => message.id === id);
      const done = await bizDo(path("/approve"), { ...at, id, text: biz.texts[id] ?? row?.draft ?? "", files: bizBrings(row || {}).map((file) => file.id) }, `ok${id}`);
      if (done) {
        delete biz.drop[id];
        delete biz.editing[id];
        delete biz.texts[id];
      }
    });
    on("[data-leave]", (el) => {
      var _a;
      const [id, file] = el.dataset.leave.split("|");
      ((_a = biz.drop)[id] || (_a[id] = [])).push(file);
      paintBiz();
    });
    on("[data-unfile]", (el) => {
      const [gone] = biz.files[place2].splice(Number(el.dataset.unfile), 1);
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      paintBiz();
    });
    on("[data-decline]", (el) => bizSure(el, "\xBFNo contestarle?", `${group ? "El grupo" : partner.name} ve solo que preferiste no contestar.`, "No contestar", () => bizDo(path("/decline"), { ...at, id: el.dataset.decline })));
    const go = {
      ...bizGroupActs,
      invite: async () => {
        const made = await bizDo("/invite", {}, "invite");
        if (made) {
          Object.assign(biz, { link: made.link, linkId: made.id, copied: false });
          paintBiz();
        }
      },
      copy: async () => {
        biz.copied = await copyText(biz.link);
        biz.note = biz.copied ? "" : "No se pudo copiar: manten\xE9 apretado el enlace y copialo.";
        paintBiz();
      },
      join: () => {
        Object.assign(biz, { join: true, link: null, note: "" });
        paintBiz();
        document.getElementById("bz-join")?.focus();
      },
      nojoin: () => {
        Object.assign(biz, { join: false, joinText: "", note: "" });
        paintBiz();
      },
      accept: async () => {
        const done = await bizDo("/accept", { link: biz.joinText.trim() }, "accept");
        if (done) {
          biz.joinText = "";
          bizGo(done.partner, null);
        }
      },
      alsonew: () => bizDo("/share/new", { partner: partner.id, on: !partner.also_new }),
      resume: () => bizDo("/pause", { partner: partner.id, paused: false }),
      send: () => bizSend(place2),
      clip: () => {
        const chooser = document.createElement("input");
        chooser.type = "file";
        chooser.multiple = true;
        chooser.addEventListener("change", () => bizTake(place2, [...chooser.files]));
        chooser.click();
      }
    };
    on("[data-biz]", (el) => go[el.dataset.biz]());
    const join = bizScreen.querySelector("#bz-join");
    join?.addEventListener("input", () => {
      biz.joinText = join.value;
      bizScreen.querySelector('[data-biz="accept"]').disabled = !join.value.trim();
    });
    join?.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && join.value.trim()) go.accept();
    });
    bizScreen.querySelectorAll("[data-text]").forEach((area) => area.addEventListener("input", () => {
      biz.texts[area.dataset.text] = area.value;
      bizScreen.querySelector(`[data-approve="${area.dataset.text}"]`).disabled = !area.value.trim() && !area.closest(".bz-draft").querySelector(".bz-brings");
    }));
    const say = bizScreen.querySelector("#bz-say");
    if (!say) return;
    const grow = () => {
      say.style.height = "auto";
      say.style.height = `${Math.min(say.scrollHeight, 160)}px`;
    };
    const ink = bizScreen.querySelector(".bz-ink");
    const known = bizKnown(group ? null : partner, group);
    const first = biz.glow.place !== place2;
    if (first) biz.glow = { place: place2, at: {} };
    const color = (fresh = false) => {
      const times = {};
      const lit = {};
      const now = performance.now();
      ink.innerHTML = `${bizPieces(say.value, known).map(([text, at2]) => {
        if (!at2) return esc(text);
        const key = plain(text);
        times[key] = (times[key] || 0) + 1;
        const id = `${key}${times[key]}`;
        lit[id] = biz.glow.at[id] ?? (fresh ? -Infinity : now);
        const gone = now - lit[id];
        return gone < 3100 ? `<span class="bz-at bz-frost" style="animation-delay:-${Math.round(gone)}ms">${esc(text)}${bizFrost(text.length, gone)}</span>` : `<span class="bz-at">${esc(text)}</span>`;
      }).join("")}\u200B`;
      biz.glow.at = lit;
      ink.scrollTop = say.scrollTop;
    };
    const calls = [...bizScreen.querySelectorAll("[data-call]")];
    const suggest = () => {
      const typed = document.activeElement === say ? bizTyping(say) : null;
      const fits = typed ? calls.filter((el) => plain(el.dataset.call).startsWith(typed.word) && plain(el.dataset.call) !== typed.word) : [];
      calls.forEach((el) => {
        el.hidden = typed && (fits.length || !typed.word) ? !fits.includes(el) : "quiet" in el.dataset;
      });
      return fits;
    };
    grow();
    color(first);
    suggest();
    say.addEventListener("input", () => {
      biz.texts[place2] = say.value;
      grow();
      color();
      suggest();
      bizScreen.querySelector('[data-biz="send"]').disabled = !(say.value.trim() || biz.files[place2]?.length) || Boolean(biz.busy);
    });
    say.addEventListener("scroll", () => {
      ink.scrollTop = say.scrollTop;
    });
    ["keyup", "click", "focus"].forEach((name) => say.addEventListener(name, suggest));
    say.addEventListener("paste", (event) => {
      if (!event.clipboardData?.files.length) return;
      event.preventDefault();
      bizTake(place2, [...event.clipboardData.files]);
    });
    say.addEventListener("keydown", (event) => {
      const [first2] = event.key === "Tab" && !event.shiftKey && bizTyping(say)?.word ? suggest() : [];
      if (!first2) return;
      event.preventDefault();
      first2.click();
    });
    say.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing || !document.body.classList.contains("desktop")) return;
      event.preventDefault();
      bizSend(place2);
    });
  }
  async function lookForNews() {
    try {
      const news = await api("/api/kit/version");
      const box = side.querySelector(".hs-news");
      if (!news.latest || !box) return;
      box.innerHTML = `<strong>Hay una versi\xF3n nueva</strong><small>${esc(news.latest.version)}</small><ul>${news.latest.changes.slice(0, 3).map((line) => `<li>${esc(line)}</li>`).join("")}</ul>${news.update_url ? `<a href="${esc(news.update_url)}" target="_blank" rel="noopener">Actualizar</a>` : ""}`;
      box.hidden = false;
    } catch {
    }
  }
  lookForNews();
  if (window.hermesDe && !window.hermesDe.owner) setTimeout(openKit, 0);
  else setTimeout(() => api("/api/kit/agentes", { method: "POST", body: { quiet: true } }).catch(() => {
  }), 8e3);
  function choicesHTML(ref, choices, picked) {
    if (!choices?.length) return "";
    const done = picked != null;
    const buttons = choices.map((choice) => {
      const on = done && plain(picked) === plain(choice.label);
      return `<button type="button" class="bc${on ? " on" : ""}${choice.recommended && !done ? " rec" : ""}" data-choice="${esc(choice.label)}"${done ? " disabled" : ""}${on ? ' aria-pressed="true"' : ""}>${on ? ICON.check : ""}<span>${esc(choice.label)}</span>${choice.recommended && !done ? "<small>Recomendada</small>" : ""}</button>`;
    }).join("");
    return `<div class="bub-choices${done ? " done" : ""}" data-choices="${esc(ref)}" role="group" aria-label="${done ? "Ya contestaste" : "Respuestas para elegir"}">${buttons}${done ? "" : '<button type="button" class="bc other" data-choice-other>Otra respuesta\u2026</button>'}</div>`;
  }
  function pickedIn(mine, ref) {
    const hit = mine.find((message) => message.quote?.ref === ref);
    return hit ? hit.text || "" : null;
  }
  function bindChoices(root, onPick, onOther) {
    root.querySelectorAll(".bub-choices:not(.done)").forEach((group) => {
      const ref = group.dataset.choices;
      group.querySelectorAll("[data-choice]").forEach((button) => {
        button.addEventListener("click", () => {
          group.querySelectorAll("button").forEach((one) => {
            one.disabled = true;
          });
          button.classList.add("on");
          onPick(ref, button.dataset.choice);
        });
      });
      group.querySelector("[data-choice-other]")?.addEventListener("click", () => onOther(ref));
    });
  }
  const FILE_URL = /^\/api\/chat\/files\/[a-f0-9]{24}$/u;
  const SHUT = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'">`;
  const WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  function kindOf(mime) {
    const type = String(mime || "").toLowerCase();
    if (/^image\/(png|jpeg|webp|gif)$/u.test(type)) return "image";
    if (/^video\//u.test(type)) return "video";
    if (type === "application/pdf") return "pdf";
    if (type === WORD_MIME) return "word";
    if (/^text\/html\b/u.test(type)) return "page";
    if (/^text\/(plain|markdown)\b/u.test(type)) return "note";
    return "other";
  }
  const KIND_WORD = { image: "Foto", video: "Video", pdf: "PDF", page: "P\xE1gina para probar", note: "Nota", word: "Word", other: "Documento", text: "Texto" };
  const GROUPS = [["page", "Para probar"], ["plan", "Planes"], ["file", "Archivos"], ["answer", "Lo que trajo cada IA"]];
  function meetingItems(detail) {
    const m = detail?.meeting;
    if (!m) return [];
    const items = [];
    const seen2 = /* @__PURE__ */ new Set();
    const said = [];
    const file = (one, by, at) => {
      if (!one?.url || seen2.has(one.url)) return;
      seen2.add(one.url);
      const kind = kindOf(one.mime);
      items.push({ group: kind === "page" ? "page" : "file", kind, name: one.name, url: one.url, by, at });
    };
    said.push({ body: m.topic, by: owner(), at: m.created_at });
    (m.options || []).forEach((option, index) => {
      said.push({ body: option.summary, by: (option.by || []).map(label).join(", ") || "Claude", at: m.updated_at });
      const plan = planFor(m, index);
      if (!plan || !String(plan.text || "").trim()) return;
      const by = plan.edited ? owner() : "";
      items.push({ group: "plan", kind: "text", name: `Plan v${plan.version} \xB7 Opci\xF3n ${LETTERS[index]}`, about: option.title, approved: plan.approved === plan.version, text: plan.text, by, at: plan.at });
      said.push({ body: plan.text, by: by || "Claude", at: plan.at });
    });
    (detail.files || []).forEach((one) => file(one, owner(), m.created_at));
    for (const row of detail.answers || []) {
      if (String(row.answer || "").trim()) {
        const at = row.at || m.updated_at;
        items.push({ group: "answer", kind: "text", name: `Lo que trajo ${label(row.agent)}`, who: row.agent, text: row.answer, by: label(row.agent), at });
        said.push({ body: row.answer, by: label(row.agent), at });
      }
      (row.files || []).forEach((one) => file(one, label(row.agent), row.at || m.updated_at));
    }
    for (const round of detail.rounds || []) {
      (round.files || []).forEach((one) => file(one, owner(), round.at));
      said.push({ body: round.text, by: owner(), at: round.at });
      for (const row of round.answers || []) {
        if (row.answer) said.push({ body: row.answer, by: label(row.agent), at: row.at || round.at });
        (row.files || []).forEach((one) => file(one, label(row.agent), row.at || round.at));
      }
    }
    for (const message of detail.messages || []) {
      const by = label(message.agent || "Claude");
      said.push({ body: message.text, by, at: message.created_at });
      (message.attachments || []).forEach((one) => file(one, by, message.created_at));
    }
    return [...items, ...said.flatMap(pastedPages)];
  }
  function pastedPages({ body, by, at }) {
    return [...String(body || "").matchAll(/```html\s*([\s\S]*?)```/giu)].map((block, n) => ({ group: "page", kind: "page", name: `P\xE1gina de ${by}${n ? ` (${n + 1})` : ""}`, html: block[1], by, at }));
  }
  function sessionItems(entries, expediente) {
    const items = /* @__PURE__ */ new Map();
    const file = (one, by, at) => {
      if (!one?.url || items.has(one.url)) return;
      const kind = kindOf(one.mime);
      items.set(one.url, { group: kind === "page" ? "page" : "file", kind, name: one.name, url: one.url, by, at });
    };
    const who = (name) => plain(name) === "owner" ? owner() : label(name);
    for (const entry of entries) (entry.files || []).forEach((one) => file(one, who(entry.author), entry.at));
    (expediente?.files || []).forEach((one) => file(one));
    return [...items.values(), ...entries.flatMap((entry) => pastedPages({ body: entry.text, by: who(entry.author), at: entry.at }))];
  }
  const viewer = { items: [], at: -1, title: "Archivos", about: "", size: 16, zoom: 1, phone: true, root: null, back: null, loaded: /* @__PURE__ */ new Map() };
  function closeViewer() {
    if (!viewer.root) return;
    viewer.root.remove();
    viewer.root = null;
    document.removeEventListener("keydown", viewerKey, true);
    viewer.back?.focus?.();
    viewer.back = null;
  }
  function viewerKey(event) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (viewer.at >= 0 && viewer.items.length > 1) {
      viewer.at = -1;
      paintViewer();
    } else closeViewer();
  }
  function openViewer(items, { title = "Archivos", about = "", at = -1 } = {}) {
    closeViewer();
    viewer.items = items;
    viewer.zoom = 1;
    viewer.title = title;
    viewer.about = about;
    viewer.at = items.length === 1 ? 0 : at;
    viewer.back = document.activeElement;
    viewer.root = document.createElement("div");
    viewer.root.className = "hx";
    viewer.root.setAttribute("role", "dialog");
    viewer.root.setAttribute("aria-modal", "true");
    viewer.root.setAttribute("aria-label", title);
    viewer.root.addEventListener("click", (event) => {
      if (event.target === viewer.root) closeViewer();
    });
    document.body.append(viewer.root);
    document.addEventListener("keydown", viewerKey, true);
    paintViewer();
  }
  function gist(text) {
    const flat = String(text || "").replace(/```[\s\S]*?(?:```|$)/gu, " ").replace(/https?:\/\/\S+/gu, " ").replace(/^\s*(?:[-*•–]|\d+[.)])\s+/gmu, "").replace(/[*_#>`|]+/gu, "").replace(/\s+/gu, " ").trim();
    return flat.length > 180 ? `${flat.slice(0, 179).trimEnd()}\u2026` : flat;
  }
  const cover = (index, words) => `<button type="button" class="hx-cover" data-item="${index}" aria-label="${esc(words)}"></button>`;
  const byline = (item) => esc([item.by, item.at ? when(item.at) : ""].filter(Boolean).join(" \xB7 "));
  const PEEKS = 2;
  const CARDS = {
    page: (rows) => rows.map(({ item, index }, place2) => `<article class="hx-try">
        ${place2 < PEEKS ? `<div class="hx-peek" data-peek="${index}" aria-hidden="true"></div>` : ""}
        <div class="hx-cap"><div><b>${esc(item.name.replace(/\.html?$/iu, ""))}</b><small>${byline(item)}</small></div><span class="hx-go" aria-hidden="true">Probar</span></div>
        ${cover(index, `Probar ${item.name}`)}
      </article>`).join(""),
    plan: (rows) => rows.map(({ item, index }) => `<article class="hx-plan">
        <span class="hx-chip${item.approved ? " ok" : ""}">${item.approved ? "Aprobado" : "Sin aprobar"}</span>
        <b>${esc(item.about)}</b><small>${esc(item.name)}${item.at ? ` \xB7 ${esc(when(item.at))}` : ""}</small>
        ${cover(index, `Abrir ${item.name}: ${item.about}`)}
      </article>`).join(""),
    file: (rows) => {
      const photos = rows.filter(({ item }) => item.kind === "image");
      const others = rows.filter(({ item }) => item.kind !== "image");
      return `${photos.length ? `<div class="hx-photos${photos.length % 2 ? " odd" : ""}">${photos.map(({ item, index }) => `<article><img src="${esc(item.url)}" alt="" loading="lazy" /><small>${byline(item)}</small>${cover(index, `Ver ${item.name}`)}</article>`).join("")}</div>` : ""}
        ${others.length ? `<div class="hx-list">${others.map(({ item, index }) => {
        const ending = /\.([a-z0-9]{1,4})$/iu.exec(item.name)?.[1] || { pdf: "PDF", video: "Video", note: "TXT" }[item.kind] || "Doc";
        return `<article class="hx-line"><span class="hx-doc k-${item.kind}" aria-hidden="true">${esc(ending.toUpperCase())}</span><div><b>${esc(item.name.replace(/\.[a-z0-9]{1,4}$/iu, ""))}</b><small>${byline(item)}</small></div>${ICON.chevron}${cover(index, `Abrir ${item.name}`)}</article>`;
      }).join("")}</div>` : ""}`;
    },
    answer: (rows) => `<div class="hx-list">${rows.map(({ item, index }) => `<article class="hx-line hx-said"><span class="hx-face" aria-hidden="true">${figure(item.who, 30)}</span><div><p><b>${esc(item.by)}</b><small>${esc(item.at ? when(item.at) : "")}</small></p><span class="hx-gist">${esc(gist(item.text))}</span></div>${cover(index, `Leer lo que trajo ${item.by}`)}</article>`).join("")}</div>`
  };
  function viewerList() {
    if (!viewer.items.length) return '<div class="hx-none"><b>Todav\xEDa no hay nada para abrir</b><p>Aqu\xED van a aparecer las p\xE1ginas para probar, los planes, los archivos y lo que traiga cada IA.</p></div>';
    return GROUPS.map(([group, word]) => {
      const rows = viewer.items.map((item, index) => ({ item, index })).filter(({ item }) => item.group === group);
      return rows.length ? `<section class="hx-sec"><h3>${word}</h3>${CARDS[group](rows)}</section>` : "";
    }).join("");
  }
  function drawPeeks(root) {
    root.querySelectorAll("[data-peek]").forEach((holder) => {
      const item = viewer.items[Number(holder.dataset.peek)];
      pageOf(item).then((html) => {
        if (!holder.isConnected) return;
        const frame = frameFor(html);
        frame.tabIndex = -1;
        const scale = holder.clientWidth / Math.max(480, holder.clientWidth);
        frame.style.width = `${holder.clientWidth / scale}px`;
        frame.style.height = `${holder.clientHeight / scale}px`;
        frame.style.transform = `scale(${scale})`;
        frame.addEventListener("load", () => holder.classList.add("on"));
        holder.replaceChildren(frame);
      }).catch(() => holder.remove());
    });
  }
  function frameFor(html) {
    const frame = document.createElement("iframe");
    frame.title = "P\xE1gina para probar";
    frame.setAttribute("sandbox", "allow-scripts");
    frame.referrerPolicy = "no-referrer";
    frame.srcdoc = SHUT + html;
    return frame;
  }
  async function pageOf(item) {
    if (item.html != null) return item.html;
    if (!viewer.loaded.has(item.url)) {
      const response = await fetch(item.url, { credentials: "same-origin" });
      if (!response.ok) throw new Error("No se pudo abrir el archivo.");
      viewer.loaded.set(item.url, await response.text());
    }
    return viewer.loaded.get(item.url);
  }
  function paintViewer() {
    const root = viewer.root;
    if (!root) return;
    const item = viewer.items[viewer.at];
    const many = viewer.items.length > 1;
    const office = item?.kind === "word" || item?.kind === "other";
    const out = item?.url && office ? `<a class="hx-tool" href="${esc(item.url)}" download="${esc(item.name)}">Descargar \u2193</a>` : item?.url ? `<a class="hx-tool" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Abrir afuera \u2197</a>` : "";
    const tools = !item ? "" : item.kind === "page" ? `<button type="button" class="hx-tool" data-act="phone" aria-pressed="${viewer.phone}">${viewer.phone ? "Tama\xF1o tel\xE9fono" : "Ancho completo"}</button><button type="button" class="hx-tool" data-act="reload">Reiniciar \u21BA</button>${out}` : item.kind === "text" || item.kind === "note" || item.kind === "word" ? `<button type="button" class="hx-tool" data-act="minus" aria-label="Letra m\xE1s chica">A\u2212</button><button type="button" class="hx-tool" data-act="plus" aria-label="Letra m\xE1s grande">A+</button>${out}` : item.kind === "pdf" ? `<button type="button" class="hx-tool" data-act="minus" aria-label="M\xE1s chico">\u2212</button><button type="button" class="hx-tool" data-act="plus" aria-label="M\xE1s grande">+</button>${out}` : out;
    root.innerHTML = `<div class="hx-panel${item ? "" : " list"}">
      <header class="hx-head">
        ${item && many ? `<button type="button" class="round hx-back" aria-label="Volver a la lista">${ICON.back}</button>` : ""}
        <div class="hx-titles"><h2>${esc(item ? item.name : viewer.title)}</h2><p>${esc(item ? [KIND_WORD[item.kind], item.by, item.at ? when(item.at) : ""].filter(Boolean).join(" \xB7 ") : viewer.about)}</p></div>
        <button type="button" class="round hx-close" aria-label="Cerrar">${ICON.close}</button>
      </header>
      ${tools ? `<div class="hx-tools">${tools}</div>` : ""}
      <div class="hx-body${item ? ` k-${item.kind}` : ""}">${item ? "" : viewerList()}</div>
    </div>`;
    root.querySelector(".hx-close").addEventListener("click", closeViewer);
    root.querySelector(".hx-back")?.addEventListener("click", () => {
      viewer.at = -1;
      paintViewer();
    });
    root.querySelectorAll("[data-item]").forEach((row) => row.addEventListener("click", () => {
      viewer.at = Number(row.dataset.item);
      paintViewer();
    }));
    root.querySelectorAll("[data-act]").forEach((button) => button.addEventListener("click", () => {
      const act = button.dataset.act;
      if (act === "phone") viewer.phone = !viewer.phone;
      if (item.kind === "pdf") viewer.zoom = Math.min(3, Math.max(0.5, viewer.zoom * (act === "plus" ? 1.25 : 0.8)));
      else if (act === "minus") viewer.size = Math.max(13, viewer.size - 2);
      else if (act === "plus") viewer.size = Math.min(28, viewer.size + 2);
      paintViewer();
    }));
    (root.querySelector(".hx-back") || root.querySelector(".hx-close")).focus();
    if (item) fillViewer(root.querySelector(".hx-body"), item);
    else drawPeeks(root);
  }
  async function drawPdf(body, item, still, wait) {
    wait("Abriendo\u2026");
    try {
      const [pdfjs, response] = await Promise.all([import("/vendor/pdf-4.10.38.min.mjs"), fetch(item.url, { credentials: "same-origin" })]);
      if (!response.ok) throw new Error("file");
      pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf-worker-4.10.38.min.mjs";
      const pdf = await pdfjs.getDocument({ data: await response.arrayBuffer(), isEvalSupported: false }).promise;
      const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (!still()) {
        pdf.destroy();
        return;
      }
      const width = Math.round(Math.max(200, body.clientWidth - 24) * viewer.zoom);
      const sheets = Array.from({ length: pdf.numPages }, (_, index) => {
        const sheet = document.createElement("div");
        sheet.className = "hx-sheet";
        sheet.dataset.page = String(index + 1);
        sheet.style.width = `${width}px`;
        sheet.style.height = `${width * first.height / first.width}px`;
        return sheet;
      });
      body.replaceChildren(...sheets);
      const watch = new IntersectionObserver((seen2) => seen2.forEach((row) => {
        if (!row.isIntersecting) return;
        watch.unobserve(row.target);
        drawSheet(pdf, row.target, width).catch(() => {
          row.target.textContent = "No se pudo dibujar esta p\xE1gina.";
        });
      }), { root: body, rootMargin: "600px 0px" });
      sheets.forEach((sheet) => watch.observe(sheet));
    } catch {
      if (still()) wait("No se pudo abrir el PDF aqu\xED. Toc\xE1 \xABAbrir afuera\xBB.");
    }
  }
  async function drawSheet(pdf, sheet, width) {
    const page = await pdf.getPage(Number(sheet.dataset.page));
    const plainSize = page.getViewport({ scale: 1 });
    const scale = Math.min(width / plainSize.width * Math.min(2, window.devicePixelRatio || 1), Math.sqrt(12e6 / (plainSize.width * plainSize.height)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `P\xE1gina ${sheet.dataset.page} de ${pdf.numPages}`);
    sheet.style.height = `${width * plainSize.height / plainSize.width}px`;
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    sheet.replaceChildren(canvas);
  }
  function unzip(buffer) {
    const view = new DataView(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 101010256) end -= 1;
    if (end < 0) throw new Error("El archivo est\xE1 da\xF1ado.");
    const parts = /* @__PURE__ */ new Map();
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
      const size = view.getUint32(at + 20, true);
      const named = view.getUint16(at + 28, true);
      const start = view.getUint32(at + 42, true);
      const packed = view.getUint16(at + 10, true) !== 0;
      const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, named));
      parts.set(name, async () => {
        const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
        const bytes = new Uint8Array(buffer, from, size);
        if (!packed) return bytes;
        return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      });
      at += 46 + named + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return parts;
  }
  async function wordPaper(buffer) {
    const parts = unzip(buffer);
    const xml = async (name) => parts.has(name) ? new DOMParser().parseFromString(new TextDecoder().decode(await parts.get(name)()), "application/xml") : null;
    const [doc, rels, styles, numbering] = await Promise.all(["word/document.xml", "word/_rels/document.xml.rels", "word/styles.xml", "word/numbering.xml"].map(xml));
    const kid = (node, name) => [...node?.children || []].find((one) => one.localName === name);
    const attr = (node, name) => [...node?.attributes || []].find((one) => one.localName === name)?.value;
    const all = (root, name) => [...root?.getElementsByTagNameNS("*", name) || []];
    const body = all(doc, "body")[0];
    if (!body) throw new Error("No se pudo leer el documento.");
    const targets = new Map(all(rels, "Relationship").map((row) => [attr(row, "Id"), attr(row, "Target") || ""]));
    const styleOf = new Map(all(styles, "style").map((row) => [attr(row, "styleId"), row]));
    const abstracts = new Map(all(numbering, "abstractNum").map((row) => [attr(row, "abstractNumId"), row]));
    const lists = new Map(all(numbering, "num").map((row) => [attr(row, "numId"), abstracts.get(attr(kid(row, "abstractNumId"), "val"))]));
    const counts = /* @__PURE__ */ new Map();
    const make = (tag, ...inside) => {
      const el = document.createElement(tag);
      el.append(...inside);
      return el;
    };
    const on = (props, name) => {
      const mark = kid(props, name);
      return Boolean(mark) && !["0", "false", "none"].includes(attr(mark, "val"));
    };
    const heading = (props) => {
      const style = styleOf.get(attr(kid(props, "pStyle"), "val"));
      const name = String(attr(kid(style, "name"), "val") || "").toLowerCase();
      if (name === "title") return 1;
      const level = /^heading (\d)/u.exec(name)?.[1] ?? attr(kid(props, "outlineLvl") || kid(kid(style, "pPr"), "outlineLvl"), "val");
      if (level == null) return 0;
      return name.startsWith("heading") ? Math.min(4, Number(level)) : Number(level) > 8 ? 0 : Math.min(4, Number(level) + 1);
    };
    const bulletOf = (props) => {
      const style = styleOf.get(attr(kid(props, "pStyle"), "val"));
      const num = kid(props, "numPr") || kid(kid(style, "pPr"), "numPr");
      const id = attr(kid(num, "numId"), "val");
      if (!id || id === "0") return null;
      const level = Number(attr(kid(num, "ilvl"), "val") || 0);
      const row = [...lists.get(id)?.children || []].find((one) => one.localName === "lvl" && attr(one, "ilvl") === String(level));
      const shape = attr(kid(row, "numFmt"), "val") || "bullet";
      if (shape === "bullet" || shape === "none") return { level, mark: "\u2022" };
      const seen2 = counts.get(id) || [];
      const n = (seen2[level] ?? Number(attr(kid(row, "start"), "val") || 1) - 1) + 1;
      counts.set(id, [...seen2.slice(0, level), n]);
      const letter = String.fromCharCode(96 + (n - 1) % 26 + 1);
      return { level, mark: `${shape === "lowerLetter" ? letter : shape === "upperLetter" ? letter.toUpperCase() : n}.` };
    };
    const photo = async (id) => {
      const name = `word/${(targets.get(id) || "").replace(/^\/?word\//u, "")}`;
      const mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" }[name.split(".").pop().toLowerCase()];
      if (!mime || !parts.has(name)) return null;
      const img = document.createElement("img");
      img.alt = "";
      img.src = await new Promise((done, fail) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result);
        reader.onerror = fail;
        parts.get(name)().then((bytes) => reader.readAsDataURL(new Blob([bytes], { type: mime })), fail);
      });
      return img;
    };
    async function words(node, into) {
      for (const one of node.children) {
        const what = one.localName;
        if (["pPr", "rPr", "del", "moveFrom", "instrText", "Fallback"].includes(what)) continue;
        if (what === "t") into.append(one.textContent);
        else if (what === "tab") into.append(" \u2003");
        else if (what === "br" || what === "cr") into.append(document.createElement("br"));
        else if (what === "noBreakHyphen") into.append("\u2011");
        else if (what === "blip") {
          const img = await photo(attr(one, "embed"));
          if (img) into.append(img);
        } else if (what === "txbxContent") await blocks(one, into);
        else if (what === "hyperlink" && /^https?:\/\//iu.test(targets.get(attr(one, "id")) || "")) {
          const link = document.createElement("a");
          Object.assign(link, { href: targets.get(attr(one, "id")), target: "_blank", rel: "noopener noreferrer" });
          await words(one, link);
          into.append(link);
        } else if (what === "r") {
          const props = kid(one, "rPr");
          let run = document.createElement("span");
          await words(one, run);
          for (const [name, tag] of [["b", "strong"], ["i", "em"], ["u", "u"], ["strike", "s"]]) if (on(props, name)) run = make(tag, run);
          into.append(run);
        } else await words(one, into);
      }
    }
    async function blocks(node, into) {
      for (const one of node.children) {
        if (one.localName === "p") {
          const props = kid(one, "pPr");
          const level = heading(props);
          const bullet = level ? null : bulletOf(props);
          const line = document.createElement(bullet ? "span" : level ? `h${level}` : "div");
          await words(one, line);
          if (!line.textContent.trim() && !line.querySelector("img")) continue;
          const align = attr(kid(props, "jc"), "val");
          if (align === "center" || align === "right") line.style.textAlign = align;
          if (bullet) {
            const row = make("div", make("i", bullet.mark), line);
            row.className = "li";
            row.style.marginLeft = `${bullet.level * 1.4}em`;
            into.append(row);
          } else {
            if (!level) line.className = "para";
            into.append(line);
          }
        } else if (one.localName === "tbl") {
          const table = document.createElement("table");
          for (const tr of [...one.children].filter((row) => row.localName === "tr")) {
            const row = table.insertRow();
            for (const tc of [...tr.children].filter((cell) => cell.localName === "tc")) {
              const cell = row.insertCell();
              cell.colSpan = Number(attr(kid(kid(tc, "tcPr"), "gridSpan"), "val") || 1);
              await blocks(tc, cell);
            }
          }
          const holder = make("div", table);
          holder.className = "grid";
          into.append(holder);
        } else if (["sdt", "sdtContent", "ins", "customXml"].includes(one.localName)) await blocks(one, into);
      }
    }
    const paper = document.createElement("article");
    paper.className = "hx-paper";
    await blocks(body, paper);
    if (!paper.childNodes.length) paper.append(make("p", "El documento est\xE1 vac\xEDo."));
    return paper;
  }
  async function drawWord(body, item, still, wait) {
    wait("Abriendo\u2026");
    try {
      if (!viewer.loaded.has(item.url)) {
        const response = await fetch(item.url, { credentials: "same-origin" });
        if (!response.ok) throw new Error("No se pudo abrir el archivo.");
        viewer.loaded.set(item.url, await wordPaper(await response.arrayBuffer()));
      }
      if (!still()) return;
      const paper = viewer.loaded.get(item.url);
      paper.style.fontSize = `${viewer.size}px`;
      body.replaceChildren(paper);
    } catch (error) {
      console.error("[hermes] word", error);
      if (still()) wait("No pude mostrar este documento aqu\xED. Toc\xE1 \xABDescargar\xBB para abrirlo en Word.");
    }
  }
  function fillViewer(body, item) {
    const still = () => viewer.root?.contains(body);
    const wait = (words) => {
      body.innerHTML = `<p class="hx-empty">${esc(words)}</p>`;
    };
    if (item.kind === "image") body.innerHTML = `<img src="${esc(item.url)}" alt="${esc(item.name)}" />`;
    else if (item.kind === "video") body.innerHTML = `<video src="${esc(item.url)}" controls playsinline aria-label="${esc(item.name)}"></video>`;
    else if (item.kind === "pdf") drawPdf(body, item, still, wait);
    else if (item.kind === "word") drawWord(body, item, still, wait);
    else if (item.kind === "text") body.innerHTML = `<div class="hx-text" style="font-size:${viewer.size}px">${summaryHTML(item.text)}</div>`;
    else if (item.kind === "page" || item.kind === "note") {
      wait("Abriendo\u2026");
      pageOf(item).then((content) => {
        if (!still()) return;
        if (item.kind === "note") {
          body.innerHTML = `<div class="hx-text" style="font-size:${viewer.size}px"><p class="hv-text">${textHTML(content)}</p></div>`;
          return;
        }
        const frame = frameFor(content);
        const holder = document.createElement("div");
        holder.className = `hx-stage${viewer.phone ? " phone" : ""}`;
        holder.append(frame);
        body.replaceChildren(holder);
      }).catch((error) => {
        if (still()) wait(error.message);
      });
    } else body.innerHTML = `<p class="hx-empty">Este tipo de archivo no se puede ver aqu\xED. Toc\xE1 \xABDescargar\xBB para abrirlo en su programa.</p>`;
  }
  function openFile(event) {
    const link = event.target.closest?.("a.doc, a.shot, a.exp-doc, a.exp-shot");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const url = link.getAttribute("href") || "";
    if (!FILE_URL.test(url)) return;
    event.preventDefault();
    const inMeeting = meet.mode === "open" && meet.detail && meetScreen.contains(link) ? meetingItems(meet.detail) : [];
    const at = inMeeting.findIndex((item) => item.url === url);
    if (at >= 0) {
      openViewer(inMeeting, { title: "Archivos de la reuni\xF3n", about: meet.detail.meeting.topic, at });
      return;
    }
    const name = link.dataset.name || link.querySelector("img")?.alt || link.textContent.trim() || "Archivo";
    const kind = kindOf(link.dataset.mime || (link.matches("a.shot, a.exp-shot") ? "image/png" : ""));
    openViewer([{ group: kind === "page" ? "page" : "file", kind, name, url }], { title: name });
  }
  document.addEventListener("click", openFile);
  const MEET_STEPS = ["Investigan", "Compar\xE1", "Aprob\xE1", "Resultado"];
  try {
    const kept = JSON.parse(localStorage.getItem("hermes-meet-models") || "{}");
    if (kept && typeof kept === "object" && !Array.isArray(kept)) meet.models = kept;
  } catch {
    meet.models = {};
  }
  function seatOf(name) {
    return (meet.seats || []).find((seat) => seat.agent === name);
  }
  function modelsOf(names, chosen) {
    return Object.fromEntries(names.map((name) => [name, chosen[name]]).filter(([name, id]) => id && seatOf(name)?.models?.some((row) => row.id === id)));
  }
  function modelRows(names, chosen) {
    const rows = names.map((name) => {
      const seat = seatOf(name);
      const models = seat?.models || [];
      const now = models.find((row) => row.id === chosen[name])?.label || "El de siempre";
      const fixed = { ChatGPT: "Lo decide ChatGPT", Gemini: "Autom\xE1tico", "Grok Bot": "Lo fija Grok Bot" }[seat?.platform] || "Fijo";
      return `<div class="hm-model"><span class="hm-rfig">${figure(name, 22)}</span><span class="hm-mname">${esc(label(name))}</span>${models.length ? `<button type="button" class="ns-chip" data-model-of="${esc(name)}" aria-haspopup="menu" aria-label="Modelo de ${esc(label(name))}: ${esc(now)}"><span>${esc(now)}</span>${ICON.chevron}</button>` : `<span class="ns-fixed">${esc(fixed)}</span>`}</div>`;
    });
    return `<div class="hm-models" role="group" aria-label="Modelo de cada IA">${rows.join("")}</div>`;
  }
  function bindModels(chosen, done) {
    meetScreen.querySelectorAll("[data-model-of]").forEach((button) => {
      const name = button.dataset.modelOf;
      const pick = (id) => {
        if (id) chosen[name] = id;
        else delete chosen[name];
        done();
      };
      button.addEventListener("click", () => openMenu(button, [
        { head: `Modelo de ${label(name)}` },
        { text: "El de siempre", note: "El que ya tiene puesto", on: !chosen[name], act: () => pick("") },
        ...(seatOf(name)?.models || []).map((row) => ({ text: row.label, on: chosen[name] === row.id, act: () => pick(row.id) }))
      ]));
    });
  }
  function trayHTML() {
    if (!meet.files.length) return "";
    return `<div class="file-tray">${meet.files.map((item, index) => `<span class="file-chip">${item.preview ? `<img src="${esc(item.preview)}" alt="" />` : '<i aria-hidden="true">\u25A4</i>'}<span class="file-name">${esc(item.name)}</span><span class="file-size">${esc(bridge()?.files.size(item.blob.size) || "")}</span><button type="button" data-drop="${index}" aria-label="Quitar ${esc(item.name)}">\xD7</button></span>`).join("")}</div>`;
  }
  function dropFiles() {
    meet.files.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    meet.files = [];
  }
  function bindFiles(repaintIt) {
    meetScreen.querySelectorAll("[data-drop]").forEach((button) => {
      button.addEventListener("click", () => {
        const [gone] = meet.files.splice(Number(button.dataset.drop), 1);
        if (gone?.preview) URL.revokeObjectURL(gone.preview);
        repaintIt();
      });
    });
    meetScreen.querySelector(".hm-attach")?.addEventListener("click", () => {
      if (meet.busy) return;
      const chooser = document.createElement("input");
      chooser.type = "file";
      chooser.multiple = true;
      const { mode, id } = meet;
      chooser.addEventListener("change", async () => {
        const kit2 = bridge().files;
        meet.note = "";
        for (const file of [...chooser.files]) {
          let ready = null;
          try {
            ready = await kit2.prepare(file);
          } catch (error) {
            meet.note = error.message;
          }
          if (meet.mode !== mode || meet.id !== id) return;
          if (!ready) continue;
          if (meet.files.length >= kit2.max) {
            meet.note = `Van hasta ${kit2.max} archivos.`;
            break;
          }
          meet.files.push({ ...ready, preview: ready.image ? URL.createObjectURL(ready.blob) : "" });
        }
        repaintIt();
      });
      chooser.click();
    });
  }
  async function uploadFiles() {
    for (const item of meet.files) item.id || (item.id = await bridge().files.upload(item));
    return meet.files.map((item) => item.id);
  }
  function leaveMeeting() {
    dropFiles();
    meet.draft = "";
    meet.to = "";
    meet.tuning = false;
    meet.mode = null;
    meet.id = null;
    meet.detail = null;
    meet.review = null;
    meet.plan = null;
    meet.result = null;
    meet.note = "";
    closeViewer();
    try {
      sessionStorage.removeItem("hermes-meeting");
    } catch {
    }
  }
  const TABLE_SVG = `<svg class="hm-svg" viewBox="0 0 160 100" aria-hidden="true">
    <defs>
      <linearGradient id="hm-steel" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#7f858c"/><stop offset="0.45" stop-color="#e9ecee"/><stop offset="1" stop-color="#8a9096"/>
      </linearGradient>
      <linearGradient id="hm-disc" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#9aa0a6"/><stop offset="0.5" stop-color="#dfe2e5"/><stop offset="1" stop-color="#a3a8ae"/>
      </linearGradient>
    </defs>
    <ellipse cx="80" cy="67.7" rx="13" ry="2.6" fill="#80868c"/>
    <ellipse cx="80" cy="67" rx="13" ry="2.6" fill="url(#hm-disc)"/>
    <rect x="78.3" y="45" width="3.4" height="22.2" fill="url(#hm-steel)"/>
    <rect x="79.92" y="45" width="0.22" height="22.2" fill="#6f757b" opacity="0.7"/>
    <ellipse cx="80" cy="45" rx="2.7" ry="0.95" fill="#c3c8cd"/>
    <ellipse cx="80" cy="44.8" rx="22" ry="7.2" fill="#b4d2da" fill-opacity="0.34" stroke="#e3f1f4" stroke-opacity="0.85" stroke-width="0.45"/>
    <path d="M58 45.3 A22 7.2 0 0 0 102 45.3" fill="none" stroke="#9cc4cd" stroke-width="0.8"/>
    <path d="M64 41.6 Q72 39.3 83 39.1" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="0.5" stroke-linecap="round"/>
  </svg>`;
  function tableHTML(names, center, stateOf) {
    const seats = names.map((name, index) => {
      const angle = -Math.PI / 2 + index * 2 * Math.PI / names.length;
      const x = (80 + 54 * Math.cos(angle)) / 160 * 100;
      const y = 47 + (Math.sin(angle) > 0 ? 31 : 29) * Math.sin(angle);
      const back = Math.sin(angle) < -0.15;
      const word = stateOf(name);
      return `<button type="button" class="hm-seat${back ? " back" : ""}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%" data-card="${esc(name)}" aria-label="Ficha de ${esc(label(name))}">
          <span class="hm-fig">${figure(name, 44)}</span><span class="hm-name">${esc(label(name))}</span>${word ? `<span class="hm-state">${esc(word)}</span>` : ""}</button>`;
    }).join("");
    return `<div class="hm-room">${TABLE_SVG}${seats}</div><p class="hm-topic">${center}</p>`;
  }
  function filesButton(items, where) {
    return items.length ? `<button type="button" class="round hv-folder" aria-label="Archivos de la ${where}: ${items.length}" title="Archivos de la ${where}">${ICON.files}<b aria-hidden="true">${items.length}</b></button>` : "";
  }
  function meetHead(title, sub, more = "") {
    return `<header class="hv-head"><button type="button" class="round hv-back" aria-label="Volver">${ICON.close}</button>
      <div class="hv-titles"><h1>${esc(title)}</h1><p>${sub}</p></div>${more}</header>`;
  }
  function bindMeetCommon() {
    meetScreen.querySelector(".hv-back")?.addEventListener("click", () => {
      leaveMeeting();
      bridge()?.showStage();
      paintSide();
    });
    meetScreen.querySelectorAll(".hm-seat[data-card]").forEach((seat) => seat.addEventListener("click", () => openCard(seat.dataset.card)));
  }
  async function newMeeting() {
    leaveSession();
    if (meet.mode !== "new") dropFiles();
    meet.mode = "new";
    meet.id = null;
    meet.detail = null;
    meet.note = "";
    document.body.dataset.view = "meeting";
    toggleDrawer(false);
    paintSide();
    paintMeeting();
    let changed = false;
    try {
      changed = await loadSeats();
    } catch (error) {
      meet.note = error.message;
      changed = true;
    }
    if (changed && meet.mode === "new") keepWriting("#hm-topic", paintMeeting);
  }
  function paintMeeting() {
    if (meet.mode === "new") paintNewMeeting();
    else if (meet.mode === "open") paintOpenMeeting();
  }
  function meetReady() {
    return meet.picked.size > 1 && meet.topic.trim().length > 0 && !meet.busy;
  }
  function paintNewMeeting() {
    const seats = meet.seats || [];
    const table = ["Claude", ...seats.filter((seat) => seat.agent !== "Claude" && meet.picked.has(seat.agent)).map((seat) => seat.agent)];
    const featured = seats.filter((seat) => seat.featured && seat.agent !== "Claude");
    const others = seats.filter((seat) => !seat.featured);
    const chip = (seat) => {
      const on = meet.picked.has(seat.agent);
      return `<button type="button" class="hm-chip${on ? " on" : ""}" data-seat="${esc(seat.agent)}" aria-pressed="${on}">${figure(seat.agent, 22)}<span>${esc(label(seat.agent))}</span></button>`;
    };
    const center = meet.topic.trim() ? esc(meet.topic.trim()) : '<span class="hm-muted">El tema va aqu\xED</span>';
    const sameNew = meet.painted === "new";
    meet.painted = "new";
    repaint(meetScreen, `<div class="hv">
      ${meetHead("Reuni\xF3n", "Eleg\xED qui\xE9n se sienta a la mesa y el tema. Claude la dirige.")}
      <div class="hv-body hm-setup">
        ${tableHTML(table, center, (name) => name === "Claude" ? "Dirige" : "")}
        <p class="hm-h2">\xBFQui\xE9nes se sientan?</p>
        <div class="hm-pick" role="group" aria-label="Qui\xE9nes se sientan a la mesa">
          ${seats.length ? featured.map(chip).join("") : `<p class="hm-muted">${esc(meet.note || "Cargando el equipo\u2026")}</p>`}
          ${others.length ? `<button type="button" class="hm-chip hm-more" aria-expanded="${meet.more}">${meet.more ? "Menos IAs" : `M\xE1s IAs (${others.length})`}</button>` : ""}
        </div>
        ${meet.more ? `<div class="hm-pick hm-others">${others.map(chip).join("")}</div>` : ""}
        <label class="hm-h2" for="hm-topic">Tema de la reuni\xF3n</label>
        <textarea id="hm-topic" class="hm-field" rows="3" maxlength="2000" placeholder="Ej.: \xBFC\xF3mo hago una calculadora en Python?">${esc(meet.topic)}</textarea>
        ${trayHTML()}
        <button type="button" class="hm-attach">${ICON.clip}<span>Adjuntar fotos, videos o documentos</span></button>
        ${seats.length ? `<p class="hm-h2">Modelo de cada IA</p>${modelRows(table, meet.models)}` : ""}
        <p class="hm-muted">Claude les explica a todos qu\xE9 ped\xEDs, cada IA investiga por su lado y te traen unas 3 opciones. Vos eleg\xEDs una o varias, y cada una abre su propia sesi\xF3n.</p>
        ${meet.note && seats.length ? `<p class="hm-error" role="alert">${esc(meet.note)}</p>` : ""}
      </div>
      <footer class="hv-foot"><button type="button" class="hv-write hm-go"${meetReady() ? "" : " disabled"}>${meet.busy ? "Convocando\u2026" : "Empezar reuni\xF3n"}</button></footer>
    </div>`, sameNew);
    bindMeetCommon();
    meetScreen.querySelectorAll("[data-seat]").forEach((button) => {
      button.addEventListener("click", () => {
        const name = button.dataset.seat;
        if (meet.picked.has(name)) meet.picked.delete(name);
        else meet.picked.add(name);
        paintNewMeeting();
      });
    });
    meetScreen.querySelector(".hm-more")?.addEventListener("click", () => {
      meet.more = !meet.more;
      paintNewMeeting();
    });
    bindFiles(() => keepWriting("#hm-topic", paintNewMeeting));
    bindModels(meet.models, () => {
      try {
        localStorage.setItem("hermes-meet-models", JSON.stringify(meet.models));
      } catch {
      }
      paintNewMeeting();
    });
    const field = meetScreen.querySelector("#hm-topic");
    const go = meetScreen.querySelector(".hm-go");
    field.addEventListener("input", () => {
      meet.topic = field.value;
      const center2 = meetScreen.querySelector(".hm-topic");
      center2.innerHTML = meet.topic.trim() ? esc(meet.topic.trim()) : '<span class="hm-muted">El tema va aqu\xED</span>';
      go.disabled = !meetReady();
    });
    go.addEventListener("click", callMeeting);
  }
  async function callMeeting() {
    if (!meetReady()) return;
    meet.busy = true;
    meet.note = "";
    paintNewMeeting();
    try {
      const attachment_ids = await uploadFiles();
      const data = await api("/api/meetings", {
        method: "POST",
        body: { topic: meet.topic.trim(), agents: [...meet.picked].filter((name) => name !== "Claude"), models: modelsOf([...meet.picked], meet.models), attachment_ids }
      });
      meet.busy = false;
      dropFiles();
      meet.topic = "";
      meet.picked = /* @__PURE__ */ new Set(["Claude"]);
      showMeeting(data.meeting.id, data.meeting);
    } catch (error) {
      meet.busy = false;
      meet.note = error.message;
      paintNewMeeting();
    }
  }
  async function showMeeting(id, known) {
    if (!id) return;
    leaveSession();
    if (meet.id !== id) {
      dropFiles();
      meet.draft = "";
      meet.to = "";
      meet.joined = "";
      meet.reply = null;
      meet.tuning = false;
    }
    meet.mode = "open";
    if (meet.id !== id) {
      meet.review = null;
      meet.plan = null;
      meet.result = null;
    }
    meet.id = id;
    meet.note = "";
    meet.landing = true;
    meet.detail = known ? { meeting: known, answers: [] } : null;
    try {
      sessionStorage.setItem("hermes-meeting", id);
    } catch {
    }
    document.body.dataset.view = "meeting";
    toggleDrawer(false);
    paintSide();
    paintMeeting();
    if (!meet.seats) loadSeats().then(() => {
      if (meet.id === id) keepMeet(paintMeeting);
    }).catch(() => void 0);
    await refreshMeeting();
  }
  async function refreshMeeting(key = "") {
    const id = meet.id;
    if (!id || meet.mode !== "open") return;
    const turn = (meet.turn || 0) + 1;
    meet.turn = turn;
    if (key) meet.pullAt = Date.now();
    try {
      const detail = await api(`/api/meetings/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout?.(15e3) });
      if (meet.id !== id || meet.turn !== turn) return;
      if (key) meet.key = key;
      meet.detail = detail;
      keepMeet(paintMeeting);
    } catch (error) {
      if (meet.id === id && !meet.detail) {
        meet.note = error.message;
        paintMeeting();
      }
    }
  }
  function sameName(a, b) {
    return plain(label(a)) === plain(label(b));
  }
  const LETTERS = "ABCDEFGH";
  const NONE_TEXT = "Ninguna de estas opciones me convence. Tr\xE1iganme alternativas distintas de verdad, no variaciones de las mismas.";
  function keepMeet(paint) {
    const was = document.activeElement;
    const id = was && ["hm-say", "hm-plan", "hm-topic"].includes(was.id) ? was.id : "";
    const at = id ? [was.selectionStart, was.selectionEnd] : null;
    paint();
    if (!id) return;
    const box = document.getElementById(id);
    box?.focus();
    box?.setSelectionRange(...at);
  }
  function leadsClaude() {
    const who = [...meet.continuing];
    return who.length !== 1 || who[0] === "Claude";
  }
  function backersOf(m, index) {
    const by = m.options[index]?.by || [];
    const names = ["Claude", ...m.agents].filter((name) => by.some((one) => sameName(one, name)));
    return new Set(names.length ? names : ["Claude"]);
  }
  function toSteps() {
    meetScreen.querySelector(".hm-steps")?.scrollIntoView({ block: "start" });
  }
  function planFor(m, index) {
    return (m.plans || []).find((plan) => plan.option === index) || null;
  }
  function summaryHTML(text) {
    const blocks = [];
    for (const line of String(text || "").split("\n")) {
      const pro = /^\s*(?:[+✓]\s*)?a favor\s*:\s*/iu.exec(line);
      const con = /^\s*(?:[-−✗]\s*)?en contra\s*:\s*/iu.exec(line);
      if (pro || con) blocks.push({ kind: pro ? "pro" : "con", lines: [line.slice((pro || con)[0].length)] });
      else if (!line.trim()) blocks.push(null);
      else if (blocks.length && blocks[blocks.length - 1]) blocks[blocks.length - 1].lines.push(line);
      else blocks.push({ kind: "", lines: [line] });
    }
    return blocks.filter(Boolean).map((block) => `<p class="hv-text${block.kind ? ` hm-${block.kind}` : ""}">${block.kind ? `<small>${block.kind === "pro" ? "+ A favor" : "\u2212 En contra"}</small>` : ""}${textHTML(block.lines.join("\n"))}</p>`).join("");
  }
  function planView(m) {
    const index = meet.review;
    const saved = planFor(m, index);
    const option = m.options[index];
    const text = meet.plan?.option === index ? meet.plan.text : saved?.text ?? option.summary;
    const changed = Boolean(saved) && text !== saved.text;
    const version = (saved?.version || 1) + (changed ? 1 : 0);
    const ok = Boolean(saved) && !changed && saved.approved === saved.version && text.trim().length > 0;
    const own = text !== option.summary;
    return { index, saved, option, text, version, ok, own, title: own ? "Tu propuesta" : `Opci\xF3n ${LETTERS[index]} \xB7 ${option.title}` };
  }
  function planNotice(view) {
    const v = `v${view.version}`;
    if (view.ok) return ["ok", `Aprobaste la ${v}. Ya se puede ejecutar.`];
    const lost = meet.planLost ? "El plan cambi\xF3 y se anul\xF3 la aprobaci\xF3n anterior. " : "";
    const tried = meet.planTried ? "Ejecuci\xF3n bloqueada. " : "";
    if (!view.text.trim()) return ["warn", `${tried}Escrib\xED un plan para aprobarlo.`];
    return [lost || tried ? "warn" : "", `${tried}${lost}${lost || tried ? `Aprob\xE1 la ${v} para continuar.` : `La ${v} est\xE1 pendiente de tu aprobaci\xF3n.`}`];
  }
  function planHTML(m) {
    const view = planView(m);
    const editing = Boolean(meet.plan?.editing);
    const [tone, words] = planNotice(view);
    const table = ["Claude", ...m.agents];
    const chips = table.map((name) => {
      const on = meet.continuing.has(name);
      return `<button type="button" class="hm-chip${on ? " on" : ""}" data-continue="${esc(name)}" aria-pressed="${on}">${figure(name, 22)}<span>${esc(label(name))}</span></button>`;
    }).join("");
    const who = [...meet.continuing];
    const byClaude = leadsClaude();
    const hint = !who.length ? "Eleg\xED al menos una." : `Se abre una sesi\xF3n y ${byClaude ? "la dirige Claude" : `la toma ${label(who[0])}`}.`;
    return `<section class="hm-plan" aria-label="Plan de la opci\xF3n ${LETTERS[view.index]}">
      <button type="button" class="hm-link hm-compare">\u2190 Comparar de nuevo</button>
      <div class="hm-panel">
        <div class="hm-prow"><span class="hm-tag on" id="hm-pv">Plan v${view.version}</span><button type="button" class="hm-link hm-edit">${editing ? "Listo" : "Editar plan"}</button></div>
        <h3 id="hm-ptitle">${esc(view.title)}</h3>
        ${editing ? `<textarea id="hm-plan" class="hm-field" rows="8" maxlength="3000" aria-label="Texto del plan" placeholder="Escrib\xED c\xF3mo quer\xE9s que se haga.">${esc(view.text)}</textarea>` : `<div class="hm-ptext">${summaryHTML(view.text)}</div>`}
      </div>
      <p class="hm-notice ${tone}" id="hm-pnote" role="status">${esc(words)}</p>
      <p class="hm-h2">\xBFQui\xE9n sigue?</p><div class="hm-pick">${chips}</div>
      <p class="hm-muted">${esc(hint)}</p>
      ${byClaude && who.length ? `<div class="ns-settings" role="group" aria-label="C\xF3mo trabaja Claude">${leadPills(ns.options)}</div>` : ""}
      <div class="hm-acts">
        <button type="button" class="hm-big hm-approve"${view.ok ? " hidden" : ""}${meet.busy ? " disabled" : ""}>Aprobar v${view.version}</button>
        <button type="button" class="hm-big hm-run${view.ok ? "" : " quiet"}"${meet.busy ? " disabled" : ""}>${meet.busy === "run" ? "Abriendo la sesi\xF3n\u2026" : view.ok ? "Ejecutar \u2192" : "Ejecutar \xB7 Bloqueada"}</button>
      </div>
      <p class="hm-muted hm-center">Si cambi\xE1s el plan, ten\xE9s que volver a aprobarlo.</p>
    </section>`;
  }
  function syncPlan(m) {
    const view = planView(m);
    const [tone, words] = planNotice(view);
    const set = (id, text) => {
      const el = meetScreen.querySelector(id);
      if (el) el.textContent = text;
    };
    set("#hm-pv", `Plan v${view.version}`);
    set("#hm-ptitle", view.title);
    const note = meetScreen.querySelector("#hm-pnote");
    if (note) {
      note.className = `hm-notice ${tone}`;
      note.textContent = words;
    }
    const approve = meetScreen.querySelector(".hm-approve");
    if (approve) {
      approve.hidden = view.ok;
      approve.textContent = `Aprobar v${view.version}`;
    }
    const run = meetScreen.querySelector(".hm-run");
    if (run) {
      run.classList.toggle("quiet", !view.ok);
      run.textContent = view.ok ? "Ejecutar \u2192" : "Ejecutar \xB7 Bloqueada";
    }
  }
  async function planCall(m, path, body) {
    const detail = await api(`/api/meetings/${encodeURIComponent(m.id)}/${path}`, { method: "POST", body });
    if (meet.id !== m.id) return null;
    meet.detail = detail;
    return detail.meeting;
  }
  async function openPlan(m, index) {
    meet.review = index;
    meet.plan = null;
    meet.planLost = false;
    meet.planTried = false;
    meet.result = null;
    meet.continuing = backersOf(m, index);
    meet.note = "";
    paintOpenMeeting();
    toSteps();
    if (!ns.options) api("/api/sessions/options").then((data) => {
      ns.options = data;
      if (meet.id === m.id) keepMeet(paintOpenMeeting);
    }).catch(() => void 0);
    try {
      const next = await planCall(m, "plan", { option: index });
      if (!next || meet.review !== index) return;
      meet.plan = { option: index, text: planFor(next, index)?.text ?? m.options[index].summary, editing: false };
    } catch (error) {
      meet.note = error.message;
    }
    if (meet.id === m.id) keepMeet(paintOpenMeeting);
  }
  async function keepPlan(m) {
    const view = planView(m);
    if (!view.text.trim()) {
      meet.planTried = true;
      return false;
    }
    if (view.saved && view.text === view.saved.text) return true;
    if (view.saved?.approved) meet.planLost = true;
    const next = await planCall(m, "plan", { option: view.index, text: view.text });
    if (!next) return false;
    meet.plan = { ...meet.plan, option: view.index, text: planFor(next, view.index)?.text ?? view.text };
    return true;
  }
  async function planStep(m, kind) {
    if (meet.busy) return;
    const index = meet.review;
    meet.note = "";
    if (kind === "run" && !planView(m).ok) {
      meet.planTried = true;
      syncPlan(m);
      return;
    }
    if (kind === "run" && !meet.continuing.size) {
      meet.note = "Eleg\xED qui\xE9n sigue con esto.";
      keepMeet(paintOpenMeeting);
      return;
    }
    meet.busy = kind;
    keepMeet(paintOpenMeeting);
    try {
      if (kind === "edit") {
        if (meet.plan?.editing && !await keepPlan(meet.detail.meeting)) meet.plan.editing = true;
        else meet.plan = { option: index, text: planView(meet.detail.meeting).text, editing: !meet.plan?.editing };
      } else if (kind === "approve") {
        if (await keepPlan(meet.detail.meeting)) {
          const version = planFor(meet.detail.meeting, index)?.version;
          await planCall(m, "approve", { option: index, version });
          meet.plan = { ...meet.plan, editing: false };
          meet.planLost = false;
          meet.planTried = false;
        }
      } else {
        const data = await api(`/api/meetings/${encodeURIComponent(m.id)}/choose`, {
          method: "POST",
          body: { options: [index], continuing: [...meet.continuing], ...leadsClaude() ? leadBody(ns.options) : {} }
        });
        if (meet.id === m.id) {
          meet.detail = { ...meet.detail, meeting: data.meeting, sessions: data.sessions };
          meet.result = { option: index, version: planFor(data.meeting, index)?.version || 1 };
          meet.review = null;
          meet.plan = null;
        }
      }
    } catch (error) {
      if (meet.id === m.id) {
        meet.note = error.message;
        meet.busy = false;
        await refreshMeeting();
      }
    }
    meet.busy = false;
    if (meet.id !== m.id) return;
    keepMeet(paintOpenMeeting);
    if (kind === "run" && meet.review == null) toSteps();
    if (kind === "edit" && meet.plan?.editing) meetScreen.querySelector("#hm-plan")?.focus();
    paintSide();
  }
  function talkHTML(detail) {
    const rounds = detail.rounds || [];
    const said = detail.messages || [];
    if (!rounds.length && !said.length) return "";
    const table = detail.meeting.agents.length + 1;
    const entries = [];
    const waiting = /* @__PURE__ */ new Set();
    rounds.forEach((round, index) => {
      const next = rounds[index + 1]?.id || Infinity;
      entries.push({ key: `r${round.id}`, at: round.at, author: "owner", text: round.text, files: round.files, quote: round.quote, note: round.to.length === table ? "Para toda la mesa" : `Para ${round.to.map(label).join(", ").replace(/, ([^,]*)$/u, " y $1")}` });
      for (const row of round.answers) {
        if (row.answer) entries.push({ key: `a${row.request_id}`, at: row.at || round.at, author: row.agent, text: row.answer, files: row.files || [] });
        else if (!row.answered) waiting.add(label(row.agent));
      }
      if (round.to.includes("Claude") && next === Infinity && !said.some((message) => message.id > round.id)) waiting.add("Claude");
    });
    for (const message of said) {
      const picked = message.choices ? pickedIn(rounds.filter((round) => round.id > message.id).map((round) => ({ quote: round.quote, text: round.text })), `m${message.id}`) : null;
      entries.push({ key: `m${message.id}`, at: message.created_at, author: message.agent || "Claude", text: message.text, files: message.attachments || [], choices: message.choices, picked });
    }
    entries.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    return `<p class="hm-h2">Conversaci\xF3n</p>${chatLog(entries)}${waiting.size ? `<p class="hv-wait" role="status">Esperando a ${esc([...waiting].join(", "))}\u2026</p>` : ""}`;
  }
  function followTalk(talk, atEnd) {
    const body = meetScreen.querySelector(".hv-body");
    const down = meetScreen.querySelector(".hm-down");
    const last = () => {
      body.scrollTop = body.scrollHeight;
    };
    const look = () => {
      meet.stick = talk && body.scrollHeight - body.scrollTop - body.clientHeight < 80;
      down.hidden = !talk || body.scrollHeight - body.scrollTop - body.clientHeight < body.clientHeight * 0.6;
    };
    if (talk && (meet.landing || atEnd)) last();
    if (meet.detail?.messages) meet.landing = false;
    look();
    body.addEventListener("scroll", look, { passive: true });
    body.addEventListener("load", () => {
      if (meet.stick) last();
      look();
    }, true);
    down.addEventListener("click", () => body.scrollTo({ top: body.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }
  function sayHTML(m) {
    const table = ["Claude", ...m.agents];
    const to = meet.to ? label(meet.to) : "Toda la mesa";
    return `<footer class="hv-foot hv-compose hm-say">
      ${meet.joined ? `<p class="hm-joined" role="status">${esc(meet.joined)}</p>` : ""}
      ${meet.tuning ? modelRows(table, m.models || {}) : ""}
      ${meet.reply ? `<div class="hv-replying">${ICON.reply}<span><b>Respondiendo a ${esc(meet.reply.quote.author)}</b><span>${esc(meet.reply.quote.text)}</span></span><button type="button" class="hv-unreply" aria-label="No responder a ese mensaje">${ICON.close}</button></div>` : ""}
      ${trayHTML()}
      <div class="hv-field"><textarea id="hm-say" rows="1" maxlength="3000" aria-label="Seguir pidiendo en la reuni\xF3n" placeholder="Segu\xED pidiendo en la reuni\xF3n\u2026">${esc(meet.draft)}</textarea>
        <button type="button" class="ns-send hm-send" aria-label="Enviar"${sayReady() ? "" : " disabled"}>${ICON.send}</button></div>
      <div class="hm-tools"><button type="button" class="ns-chip hm-attach" aria-label="Adjuntar fotos, videos o documentos">${ICON.clip}<span>Adjuntar</span></button>
        <button type="button" class="ns-chip hm-to" aria-haspopup="menu" aria-label="Para: ${esc(to)}"><span>Para: ${esc(to)}</span>${ICON.chevron}</button><span class="ns-spacer"></span>
        <button type="button" class="ns-chip hm-tune" aria-expanded="${meet.tuning}"><span>${meet.busy === true ? "Enviando\u2026" : "Modelos"}</span>${ICON.chevron}</button></div>
    </footer>`;
  }
  async function askSeat(anchor) {
    if (meet.busy) return;
    const { id } = meet;
    if (!meet.seats) await loadSeats().catch(() => void 0);
    if (meet.id !== id || !meet.detail) return;
    const m = meet.detail.meeting;
    const at = anchor.isConnected ? anchor : meetScreen.querySelector(".hm-to");
    const free = (meet.seats || []).filter((seat) => seat.agent !== "Claude" && !m.agents.includes(seat.agent));
    const full = m.agents.length >= 8;
    if (full || !free.length) {
      openMenu(at, [{ head: full ? "La mesa ya est\xE1 llena: van hasta 8 IAs, adem\xE1s de Claude." : meet.seats ? "Ya est\xE1n todas tus IAs en la mesa." : "No pude cargar el equipo. Prob\xE1 otra vez." }]);
      return;
    }
    openMenu(at, [{ head: "\xBFA qui\xE9n agreg\xE1s a la mesa?" }, ...free.map((seat) => ({ text: label(seat.agent), act: () => addSeat(m, seat.agent) }))]);
  }
  async function addSeat(m, agent) {
    if (meet.busy) return;
    meet.busy = "seat";
    meet.note = "";
    meet.joined = `Agregando a ${label(agent)}\u2026`;
    keepMeet(paintOpenMeeting);
    let joined = "";
    let note = "";
    try {
      const detail = await api(`/api/meetings/${encodeURIComponent(m.id)}/join`, { method: "POST", body: { agent } });
      if (meet.id === m.id) {
        meet.detail = detail;
        const { status } = detail.meeting;
        joined = `${label(agent)} ya est\xE1 en la mesa. ${status === "convocada" ? "Investiga con las dem\xE1s apenas Claude arranque." : status === "investigando" ? "Le pas\xE9 la misma pregunta que a las dem\xE1s." : "Escribile abajo: le llega un resumen de lo que hablaron."}`;
        if (["opciones", "elegida", "cerrada"].includes(status)) meet.to = agent;
      }
    } catch (error) {
      note = `No pude agregar a ${label(agent)}. ${error.message}`;
    }
    meet.busy = false;
    if (meet.id !== m.id) return;
    meet.joined = joined;
    meet.note = note;
    keepMeet(paintOpenMeeting);
    if (note) meetScreen.querySelector(".hv-body")?.scrollTo({ top: 1e9 });
    paintSide();
  }
  function replyInMeeting(m, ref) {
    const quote = ref ? state.quotables[ref] : null;
    if (ref && !quote) return;
    const before = meet.reply ? meet.reply.before : meet.to;
    if (quote) {
      meet.reply = { quote, before };
      meet.to = ["Claude", ...m.agents].find((name) => sameName(name, quote.author)) || meet.to;
    } else {
      meet.reply = null;
      meet.to = before;
    }
    keepMeet(paintOpenMeeting);
    meetScreen.querySelector("#hm-say")?.focus();
  }
  function sayReady() {
    return (meet.draft.trim().length > 0 || meet.files.length > 0) && !meet.busy;
  }
  function bindSay(m) {
    const again = () => keepMeet(paintOpenMeeting);
    const area = meetScreen.querySelector("#hm-say");
    const send = meetScreen.querySelector(".hm-send");
    if (!area) return;
    const fit = () => {
      area.style.height = "auto";
      area.style.height = `${Math.min(area.scrollHeight, 160)}px`;
    };
    fit();
    area.addEventListener("input", () => {
      meet.draft = area.value;
      send.disabled = !sayReady();
      fit();
    });
    area.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
        event.preventDefault();
        sayInMeeting(m);
      }
    });
    send.addEventListener("click", () => sayInMeeting(m));
    bindFiles(again);
    bindModels(m.models || (m.models = {}), again);
    meetScreen.querySelector(".hm-tune").addEventListener("click", () => {
      meet.tuning = !meet.tuning;
      again();
    });
    meetScreen.querySelector(".hm-to").addEventListener("click", (event) => openMenu(event.currentTarget, [
      { head: "\xBFA qui\xE9n se lo ped\xEDs?" },
      { text: "Toda la mesa", note: "Cada una contesta y Claude junta", on: !meet.to, act: () => {
        meet.to = "";
        again();
      } },
      ...["Claude", ...m.agents].map((name) => ({ text: label(name), on: meet.to === name, act: () => {
        meet.to = name;
        again();
      } })),
      { text: "Agregar otra IA\u2026", note: "Se sienta a esta reuni\xF3n", act: () => askSeat(meetScreen.querySelector(".hm-to")) }
    ]));
    meetScreen.querySelector(".hm-add")?.addEventListener("click", (event) => askSeat(event.currentTarget));
  }
  async function sayInMeeting(m, quick) {
    if (!quick && !sayReady()) return;
    meet.busy = meet.busy || true;
    meet.note = "";
    meet.joined = "";
    keepMeet(paintOpenMeeting);
    let sent = false;
    try {
      const attachment_ids = quick ? [] : await uploadFiles();
      const to = quick ? quick.to : meet.to;
      const quote = quick ? quick.quote : meet.reply?.quote;
      const detail = await api(`/api/meetings/${encodeURIComponent(m.id)}/ask`, {
        method: "POST",
        body: { text: quick ? quick.text : meet.draft.trim(), to: to ? [to] : [], ...quote ? { quote } : {}, models: Object.fromEntries(["Claude", ...m.agents].filter((name) => seatOf(name)?.models?.length).map((name) => [name, m.models?.[name] || ""])), attachment_ids }
      });
      sent = true;
      if (meet.id === m.id) {
        meet.detail = detail;
        if (!quick) {
          meet.draft = "";
          meet.to = meet.reply ? meet.reply.before : meet.to;
          meet.reply = null;
          dropFiles();
        }
      }
    } catch (error) {
      if (meet.id === m.id) meet.note = error.message;
    }
    meet.busy = false;
    if (meet.id !== m.id) return;
    keepMeet(paintOpenMeeting);
    const body = meetScreen.querySelector(".hv-body");
    if (sent || meet.note) body?.scrollTo({ top: body.scrollHeight });
    paintSide();
  }
  function paintOpenMeeting() {
    if (paintLater(() => {
      if (meet.mode === "open") keepMeet(paintOpenMeeting);
    })) return;
    const detail = meet.detail;
    if (!detail) {
      meetScreen.innerHTML = `<div class="hv">${meetHead("Reuni\xF3n", esc(meet.note || "Cargando\u2026"))}</div>`;
      bindMeetCommon();
      return;
    }
    const m = detail.meeting;
    const answers = new Map((detail.answers || []).map((row) => [row.agent, row]));
    const taken = (index) => (m.picks || []).some((pick) => pick.option === index);
    if (meet.review != null && (m.status === "cerrada" || !m.options[meet.review] || taken(meet.review))) meet.review = null;
    const reviewing = meet.review != null;
    const now = ["convocada", "investigando"].includes(m.status) ? 0 : m.status === "cerrada" ? MEET_STEPS.length : reviewing ? 2 : m.status === "elegida" ? 3 : 1;
    const stateOf = (name) => {
      if (name === "Claude") return m.status === "convocada" ? "Por arrancar" : m.status === "investigando" ? "Investiga y modera" : "Dirige";
      if (m.status === "convocada") return "Esperando";
      const row = answers.get(name);
      if (!row) {
        const asked = (detail.rounds || []).filter((round) => round.to.includes(name));
        if (!asked.length) return m.consulta_id ? "Reci\xE9n lleg\xF3" : "";
        return asked.at(-1).answers.some((one) => one.agent === name && one.answered) ? "Contest\xF3" : "Esperando";
      }
      if (row.answered) return "Contest\xF3";
      return m.status === "investigando" ? "Investigando\u2026" : "Sin respuesta";
    };
    const steps = MEET_STEPS.map((word2, index) => `<li class="${index < now ? "done" : index === now ? "now" : ""}"${index === now ? ' aria-current="step"' : ""}><i aria-hidden="true">${index < now ? ICON.check : index + 1}</i><span>${word2}</span>${index < now ? '<span class="hm-sr">, listo</span>' : ""}</li>`).join("");
    const left = m.options.some((_, index) => !taken(index));
    const note = m.status === "convocada" ? window.hermesDe?.waker ? `${label(window.hermesDe.waker)} est\xE1 abriendo a Claude para que la dirija.` : "Claude la arranca apenas lee el chat." : m.status === "investigando" ? "Cada IA investiga por su lado. Cuando contesten, Claude junta todo y te trae las opciones." : m.status === "cerrada" ? "La cerraste. Si escrib\xEDs abajo, Claude la sigue leyendo." : reviewing ? "Le\xE9 el plan, cambialo si hace falta y aprobalo. Sin tu aprobaci\xF3n no se ejecuta nada." : m.status === "opciones" ? "Compar\xE1 las opciones y eleg\xED una: se abre como un plan para que lo aprob\xE9s." : !(detail.sessions || []).length ? "Lo que aprobaste ya est\xE1 en marcha." : left ? "Lo que aprobaste ya tiene su sesi\xF3n. Pod\xE9s sumar otra opci\xF3n cuando quieras." : "Lo que aprobaste ya tiene su sesi\xF3n.";
    const options = m.options.map((option, index) => {
      const chosen = taken(index);
      const opened = (detail.sessions || []).find((row) => row.option === index);
      const plan = planFor(m, index);
      const [sword, stone] = STATUS[opened?.status] || STATUS.open;
      const tags = [
        m.recommended === index ? '<span class="hm-tag">Recomendada</span>' : "",
        chosen ? `<span class="hm-tag on">${m.status === "cerrada" ? "Elegida" : "En marcha"}${plan ? ` \xB7 plan v${plan.version}` : ""}</span>` : plan ? `<span class="hm-tag on">Plan v${plan.version} ${plan.approved === plan.version ? "aprobado" : "sin aprobar"}</span>` : ""
      ].join("");
      return `<article class="hm-option${chosen ? " chosen" : ""}">
          <div class="hm-ohead"><span class="hm-num">${LETTERS[index]}</span><h3>${esc(option.title)}</h3></div>
          ${tags ? `<p class="hm-tags">${tags}</p>` : ""}
          <div class="hm-osum">${summaryHTML(chosen && plan ? plan.text : option.summary)}</div>
          ${option.by?.length ? `<p class="hm-by">Propone: ${esc(option.by.map(label).join(", "))}</p>` : ""}
          ${opened ? `<button type="button" class="hm-session" data-session="${esc(opened.task_id)}"><span class="hs-dot ${stone}" aria-hidden="true"></span><span>Ver la sesi\xF3n</span><small>${esc(sword)} \xB7 ${esc(label(opened.lead))}</small>${ICON.chevron}</button>` : ""}
          ${!chosen && ["opciones", "elegida"].includes(m.status) ? `<button type="button" class="hm-pickit" data-review="${index}"><span>${plan ? `Seguir con el plan v${plan.version}` : `Elegir ${LETTERS[index]}`} \u2192</span></button>` : ""}
        </article>`;
    }).join("");
    const replies = (detail.answers || []).filter((row) => row.answer).map((row) => {
      const key = `a${row.request_id}`;
      state.quotables[key] = { author: label(row.agent), text: row.answer, ref: key };
      return `<details class="hm-reply"><summary><span class="hm-rfig">${figure(row.agent, 22)}</span><span>${esc(label(row.agent))}</span><em>${row.answered ? "Contest\xF3" : "Avance"}</em></summary><p class="hv-text">${textHTML(row.answer)}</p>${row.files?.length ? `<div class="bub only-files hm-files">${filesOf(row.files)}</div>` : ""}<button type="button" class="hm-answer" data-reply="${esc(key)}">${ICON.reply}<span>Responder</span></button></details>`;
    }).join("");
    const [word] = meetStatus(m);
    const sameOpen = meet.painted === `${m.id}:${reviewing}`;
    meet.painted = `${m.id}:${reviewing}`;
    const held = meetingItems(detail);
    const shown = meet.result && taken(meet.result.option) ? meet.result : null;
    const compare = options ? `<p class="hm-h2">${["elegida", "cerrada"].includes(m.status) ? "Opciones" : "Compar\xE1 las opciones"}</p><div class="hm-options hm-grid">${options}</div>
        ${left && ["opciones", "elegida"].includes(m.status) ? `<button type="button" class="hm-outline hm-none"${meet.busy ? " disabled" : ""}>${meet.busy === "none" ? "Pidiendo otras\u2026" : "Ninguna me convence"}</button>
        <p class="hm-muted hm-center">Solo vos aprob\xE1s el plan, aunque todas las IAs coincidan.</p>` : ""}` : "";
    const talk = talkHTML(detail);
    const atEnd = sameOpen && meet.stick;
    repaint(meetScreen, `<div class="hv">
      ${meetHead("Reuni\xF3n", `${esc(word)} \xB7 ${esc(when(m.created_at))}`, filesButton(held, "reuni\xF3n"))}
      <div class="hv-body">
        ${tableHTML(["Claude", ...m.agents], esc(m.topic), stateOf)}
        <button type="button" class="hm-chip hm-add" aria-haspopup="menu"${meet.busy ? " disabled" : ""}>${ICON.plus}<span>Agregar IA</span></button>
        <ol class="hm-steps" aria-label="Avance de la reuni\xF3n">${steps}</ol>
        <p class="hm-muted hm-center">${esc(note)}</p>
        ${detail.files?.length ? `<div class="bub only-files hm-files">${filesOf(detail.files)}</div>` : ""}
        ${shown ? `<p class="hm-notice ok" role="status">Aprobaste la v${shown.version} de la opci\xF3n ${LETTERS[shown.option]} y ya tiene su sesi\xF3n. Ah\xED ves c\xF3mo avanza.</p>` : ""}
        ${reviewing ? planHTML(m) : `${m.understanding ? `<article class="hv-ask"><p class="hm-kicker">${m.status === "cerrada" ? "En qu\xE9 qued\xF3" : "Lo que entendimos"}</p><p class="hv-text">${textHTML(m.understanding)}</p></article>` : ""}${compare}`}
        ${!reviewing && replies ? `<p class="hm-h2">Lo que trajo cada IA</p>${replies}` : ""}
        ${m.status === "elegida" && !(detail.sessions || []).length ? '<button type="button" class="hm-pickit hm-chat">Ir al chat</button>' : ""}
        ${!reviewing && ["opciones", "elegida", "cerrada"].includes(m.status) ? `<button type="button" class="hm-outline hm-close"${meet.busy ? " disabled" : ""}>${m.status === "cerrada" ? "Reabrir la reuni\xF3n" : "Cerrar la reuni\xF3n"}</button>` : ""}
        ${talk}
        ${meet.note ? `<p class="hm-error" role="status">${esc(meet.note)}</p>` : ""}
      </div>
      <div class="hm-end"><button type="button" class="hm-down" hidden>${ICON.chevron}<span>Ir a lo \xFAltimo</span></button></div>
      ${sayHTML(m)}
    </div>`, sameOpen);
    followTalk(Boolean(talk) && !reviewing, atEnd);
    bindMeetCommon();
    bindSay(m);
    meetScreen.querySelector(".hv-folder")?.addEventListener("click", () => openViewer(held, { title: "Archivos de la reuni\xF3n", about: m.topic }));
    meetScreen.querySelectorAll("[data-review]").forEach((button) => button.addEventListener("click", () => openPlan(m, Number(button.dataset.review))));
    meetScreen.querySelectorAll("[data-session]").forEach((button) => button.addEventListener("click", () => showSession(button.dataset.session)));
    meetScreen.querySelector(".hm-none")?.addEventListener("click", async () => {
      if (meet.busy) return;
      meet.busy = "none";
      keepMeet(paintOpenMeeting);
      await sayInMeeting(m, { text: NONE_TEXT, to: "" });
    });
    meetScreen.querySelector(".hm-close")?.addEventListener("click", async () => {
      if (meet.busy) return;
      meet.busy = "close";
      meet.note = "";
      keepMeet(paintOpenMeeting);
      try {
        const detail2 = await api(`/api/meetings/${encodeURIComponent(m.id)}/${m.status === "cerrada" ? "reopen" : "close"}`, { method: "POST", body: {} });
        if (meet.id === m.id) meet.detail = detail2;
      } catch (error) {
        if (meet.id === m.id) meet.note = error.message;
      }
      meet.busy = false;
      if (meet.id !== m.id) return;
      keepMeet(paintOpenMeeting);
      if (!meet.note) toSteps();
      paintSide();
    });
    bindChoices(meetScreen, (ref, text) => {
      const quote = state.quotables[ref];
      if (quote) sayInMeeting(m, { text, to: "Claude", quote });
    }, (ref) => replyInMeeting(m, ref));
    bindReplies(meetScreen.querySelector(".hv-log"), (ref) => replyInMeeting(m, ref));
    meetScreen.querySelector(".hv-unreply")?.addEventListener("click", () => replyInMeeting(m, null));
    meetScreen.querySelectorAll(".hm-answer").forEach((button) => button.addEventListener("click", () => replyInMeeting(m, button.dataset.reply)));
    meetScreen.querySelector(".hm-chat")?.addEventListener("click", () => {
      const to = m.continuing.length === 1 ? m.continuing[0] : "Claude";
      leaveMeeting();
      bridge()?.showChat(to);
      paintSide();
    });
    if (!reviewing) return;
    bindLeadPills(meetScreen, ns.options, () => keepMeet(paintOpenMeeting));
    meetScreen.querySelectorAll("[data-continue]").forEach((button) => {
      button.addEventListener("click", () => {
        const name = button.dataset.continue;
        if (meet.continuing.has(name)) meet.continuing.delete(name);
        else meet.continuing.add(name);
        keepMeet(paintOpenMeeting);
      });
    });
    meetScreen.querySelector(".hm-compare").addEventListener("click", async () => {
      if (meet.plan?.editing) await keepPlan(m).catch(() => false);
      meet.review = null;
      meet.plan = null;
      meet.note = "";
      paintOpenMeeting();
      toSteps();
    });
    meetScreen.querySelector(".hm-edit").addEventListener("click", () => planStep(m, "edit"));
    meetScreen.querySelector(".hm-approve").addEventListener("click", () => planStep(m, "approve"));
    meetScreen.querySelector(".hm-run").addEventListener("click", () => planStep(m, "run"));
    const draft = meetScreen.querySelector("#hm-plan");
    draft?.addEventListener("input", () => {
      const before = planView(m);
      meet.plan = { option: meet.review, text: draft.value, editing: true };
      if (before.ok || before.saved?.approved) meet.planLost = true;
      syncPlan(m);
    });
  }
  let paintedKey = "";
  function onSnapshot(snapshot) {
    const tasks = snapshot?.tasks || [];
    const meetings = (snapshot?.meetings || []).map((row) => `${row.id}:${row.status}`).join(",");
    const talk = (snapshot?.session_activity || []).map((row) => `${row.task_id}:${row.last_id}`).join(",");
    if (shelf.ids && shelf.ids.join() === (snapshot?.archived || []).join()) shelf.ids = null;
    const key = `${tasks.length}|${tasks.map((task) => `${task.id}:${task.status}:${task.updated_at}`).join(",")}|${meetings}|${(snapshot?.archived || []).join()}|${talk}|${bridge()?.unread() || 0}|${snapshot?.business?.waiting || 0}|${document.body.dataset.view}`;
    if (key !== paintedKey) {
      paintedKey = key;
      if (!list.querySelector(".hs-new, .hs-rename")) paintSide();
    }
    if (snapshot?.business && snapshot.business.at !== biz.at) {
      const open = document.body.dataset.view === "business";
      if (!open || !biz.busy) biz.at = snapshot.business.at;
      if (open && !biz.busy) pullBiz();
    }
    if (state.current) {
      const task = tasks.find((row) => row.id === state.current);
      const act = (snapshot?.session_activity || []).find((row) => row.task_id === state.current);
      const moved = state.wake?.id === state.current && state.wake.state !== (act?.wake || "");
      state.wake = { id: state.current, state: act?.wake || "" };
      if (task && task.updated_at !== state.detailAt || act && act.last_id !== state.lastMsg && !state.sending || moved) refreshSession();
    }
    if (meet.mode === "open" && meet.id) {
      const row = (snapshot?.meetings || []).find((item) => item.id === meet.id);
      const opened = new Set((row?.picks || []).map((pick) => pick.task_id));
      const cards = tasks.filter((task) => task.consulta_id && (row?.consultas || [row?.consulta_id]).includes(task.consulta_id) || opened.has(task.id));
      const meetKey = `${meet.id}|${row?.updated_at || ""}|${row?.last_message || 0}|${cards.map((task) => `${task.status}:${task.updated_at}`).join(",")}`;
      if (meetKey !== meet.key && !meet.busy && (meetKey !== meet.pulling || Date.now() - (meet.pullAt || 0) > 4e3)) {
        meet.pulling = meetKey;
        refreshMeeting(meetKey);
      }
    }
  }
  let resumed = false;
  window.hermes = {
    toggleDrawer,
    // The agents' figures arrived (dashboard.js): draw again what shows them.
    refresh() {
      if (!list.querySelector(".hs-new, .hs-rename")) paintSide();
      if (state.current && state.detail) paintSession(state.detail);
      if (state.card && !state.editingArquetipo && !state.askingRoutine) paintCard();
      if (meet.mode === "open" || meet.mode === "new" && document.activeElement?.id !== "hm-topic") keepMeet(paintMeeting);
      if (document.body.dataset.view === "new-agent" && (na.done || !naScreen.contains(document.activeElement))) paintNewAgent();
      if (document.body.dataset.view === "kit") paintKit();
      paintBiz();
    },
    openCard,
    openPulse,
    showSession,
    showMeeting,
    newMeeting,
    newSession,
    newAgent,
    openKit,
    openBusiness,
    openMe,
    bindReplies,
    replyIcon: ICON.reply,
    quoteHTML,
    choicesHTML,
    bindChoices,
    pickedIn,
    openViewer,
    openFile,
    onSnapshot(snapshot) {
      onSnapshot(snapshot);
      if (resumed) return;
      resumed = true;
      let saved = null;
      try {
        saved = sessionStorage.getItem("hermes-session");
      } catch {
        saved = null;
      }
      if (saved && (snapshot?.tasks || []).some((task) => task.id === saved)) {
        showSession(saved);
        return;
      }
      let savedMeeting = null;
      try {
        savedMeeting = sessionStorage.getItem("hermes-meeting");
      } catch {
        savedMeeting = null;
      }
      if (savedMeeting && (snapshot?.meetings || []).some((row) => row.id === savedMeeting)) showMeeting(savedMeeting);
    }
  };
  window.addEventListener("focus", loadFolders);
  window.addEventListener("hermes-unlocked", loadFolders);
  window.addEventListener("hermes-unlocked", async () => {
    const changed = await loadSeats().catch(() => false);
    if (!changed) return;
    if (document.body.dataset.view === "new-session") keepWriting("#ns-text", paintNewSession);
    else if (document.body.dataset.view === "meeting" && meet.mode === "new") keepWriting("#hm-topic", paintMeeting);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) loadFolders();
  });
  paintSide();
  loadFolders();
})();
