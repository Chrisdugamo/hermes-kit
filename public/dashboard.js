const claudeFront = () => `<svg class="px-idle" viewBox="0 0 12 8" width="72" height="48" shape-rendering="crispEdges" aria-hidden="true">
          <rect x="2" y="0" width="8" height="6" fill="#d97757"/>
          <g class="pupils"><rect x="3.5" y="1" width="1" height="1" fill="#1a120e"/><rect x="8" y="1" width="1" height="1" fill="#1a120e"/></g>
          <g class="shut"><rect x="3" y="1.4" width="2" height="0.2" fill="#1a120e"/><rect x="7.5" y="1.4" width="2" height="0.2" fill="#1a120e"/></g>
          <rect x="2.5" y="6" width="1" height="2" fill="#d97757"/><rect x="4" y="6" width="1" height="2" fill="#d97757"/>
          <rect x="7" y="6" width="1" height="2" fill="#d97757"/><rect x="8.5" y="6" width="1" height="2" fill="#d97757"/>
          <rect x="0" y="2" width="2" height="2" fill="#d97757"/><rect x="10" y="2" width="2" height="2" fill="#d97757"/>
        </svg>`;
const MAPS = {
  front: [
    "   ###########",
    "   #e#####ee#",
    "#################",
    "#################",
    "#################",
    "   ###########",
    "   ###########",
    "   ###########",
    "   # #   #  #"
  ],
  lift: [
    " ,=",
    ",=,,",
    "==   ###########",
    "=====###########",
    "  ####e#####  #",
    "  ##############",
    "  #################",
    "    ################",
    "     ##############",
    "     ###########",
    "     # #   #  #"
  ],
  crouch: [
    "    #########ooo",
    "    #########ooo",
    "     ####e#ooo",
    "  ###########ooo",
    "  ###########ooo",
    "=  ###########ooo",
    "==   #########ooo",
    " =ooo#########ooo",
    "  ==ooo## ##  o#ooo",
    "   ====  # #   oo o"
  ],
  crouchB: [
    "    #########ooo",
    "    #########ooo",
    "     ####e#ooo",
    " ###########ooo",
    " ###########ooo",
    "= ###########ooo",
    "==ooo#########ooo",
    " =   #########ooo",
    "  ==ooo## ##  o#ooo",
    "   ====  # #   oo o"
  ],
  back: [
    "   ###########",
    "   #e#####ee#",
    "o###################",
    " ###################",
    "#################",
    "   ###########",
    "   ###########",
    "   ###########",
    "   # #   #  #"
  ]
};
const paintMap = (rows) => {
  const width = Math.max(...rows.map((row) => row.length));
  const height = rows.length;
  let body = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      const fill = cell === "#" ? "#d97757" : cell === "o" ? "#c46242" : cell === "e" ? "#1a120e" : cell === "=" ? "#c8c8c8" : cell === "," ? "#e8e8e8" : null;
      if (fill) body += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  });
  return `<svg class="px-profile" viewBox="0 0 ${width} ${height}" width="${width * 5}" height="${height * 5}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
};
const profileSvg = (pose) => {
  if (pose === "front") return paintMap(MAPS.front);
  if (pose === "lift") return paintMap(MAPS.lift);
  if (pose === "crouch") return paintMap(MAPS.crouch);
  if (pose === "crouchB") return paintMap(MAPS.crouchB);
  if (pose === "back") return paintMap(MAPS.back);
  if (pose === "profile") return paintMap(MAPS.lift.map((row) => row.replace(/[=,]/g, " ")).filter((row) => row.includes("#") || row.includes("e")));
  if (pose === "set") return paintMap(MAPS.lift.map((row) => row.replace(/[=,]/g, " ")).filter((row) => row.includes("#")));
  if (pose === "blink") return paintMap(MAPS.crouch.map((row) => row.replaceAll("e", "#")));
  if (pose === "read") return paintMap(MAPS.crouch.map((row, index) => index < 3 ? ` ${row}` : row));
  return paintMap(MAPS.front);
};
const claude = (sleep) => sleep ? claudeFront().replace("px-idle", "px-idle asleep-face") : claudeFront();
const ball = (size, fill, sleep) => `<svg class="${sleep ? "" : "ball-idle"}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="50" cy="50" r="46" fill="${fill}"/>
        <g class="look"><g class="pupils">
          <rect x="42.2" y="29.1" width="25.2" height="11.7" rx="5.8" transform="rotate(54.7 54.8 35)" fill="#171717"/>
          <rect x="63.5" y="20.8" width="25.4" height="7.9" rx="3.9" transform="rotate(54.2 76.3 24.7)" fill="#171717"/>
        </g></g>
        <g class="shut">
          <rect x="30" y="36" width="22" height="4.7" rx="3.1" fill="#0b0b0c"/>
          <rect x="56" y="36" width="22" height="4.7" rx="3.1" fill="#0b0b0c"/>
        </g>
      </svg>`;
const _laptop = `<div class="laptop" aria-hidden="true"><svg viewBox="0 0 8 5" shape-rendering="crispEdges">
          <g class="lid"><rect x="1" y="0" width="6" height="3" fill="#2a2a2e"/><rect x="1.4" y="0.35" width="5.2" height="2.2" fill="#e8e6e0"/>
            <g fill="#1a120e"><rect class="line a" x="1.7" y="0.6" width="2.4" height="0.28"/><rect class="line b" x="1.7" y="1.1" width="3.6" height="0.28"/><rect class="line c" x="1.7" y="1.6" width="1.8" height="0.28"/></g>
          </g>
          <rect x="0.3" y="3" width="7.4" height="1.25" fill="#2a2a2e"/><rect x="3.1" y="4.25" width="1.8" height="0.45" fill="#2a2a2e"/>
        </svg><i class="spark"></i><i class="spark b"></i></div>`;
const actor = (name, action, state, figure, guest) => `<div class="actor ${guest ? "guest" : ""} ${state === "Durmiendo" ? "asleep" : ""}" data-name="${name}">
        <div class="figure"><div class="sprite ${state === "Durmiendo" && name === "Claude" ? "sleep-step" : ""}">${figure}</div>
        ${name === "Claude" ? '<span class="zs"><i class="zt a">z</i><i class="zt b">z</i></span>' : ""}</div>
        <strong>${name}</strong><em>${action}</em><span class="state${state === "Durmiendo" ? "" : " on"}"><b></b>${state}</span>
      </div>`;
const _rows = [
  ["Abrir el t\xFAnel", "grok \xB7 normal", "Abierta", ""],
  ["Corregir el 401 del login", "grok \xB7 high", "En curso", "go"],
  ["Nota de relevo", "Elon Bot \xB7 urgent", "Revisi\xF3n", "go"],
  ["Esperando un secreto", "Agenda \xB7 normal", "Bloqueada", ""]
].map(([title, meta, pill, go]) => `<div class="row"><span><strong>${title}</strong><span>${meta}</span></span><em class="pill ${go}"><i></i><span class="label">${pill}</span></em></div>`).join("");
const tabsFor = (count) => `<nav class="tabs" aria-label="Secciones"><button class="on" aria-label="C\xF3mo va todo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12H7l3-8 4.5 16 3-8h4"/></svg></button><button aria-label="Chat">${ball(22, "#f5f5f5", false)}${count > 0 ? `<span class="badge">${count}</span>` : ""}</button><button aria-label="Tareas">\u2261</button></nav>`;
const tabs = tabsFor(1);
const header = (counts) => `<header class="bar"><button class="round" aria-label="Men\xFA">\u2261</button><h1 class="title-pill">Hermes</h1><span class="live-pill" data-live="on" role="status"><i></i><span class="live-word">Activo</span></span></header><p class="counts">${counts}</p>`;
let linkSeq = 0;
const linkSvg = (fixed) => {
  const id = fixed ? `ln-${fixed}` : `ln${linkSeq++}`;
  return `<svg class="link" data-glow="${id}" aria-hidden="true">
          <defs>
            <filter id="${id}-soft" filterUnits="userSpaceOnUse" x="-24" y="-24" width="448" height="348"><feGaussianBlur stdDeviation="5"/></filter>
            <filter id="${id}-comet" filterUnits="userSpaceOnUse" x="-24" y="-24" width="448" height="348"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <linearGradient id="${id}-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="40" y2="0">
              <stop class="ink-stop" offset="0%" stop-opacity="0"/>
              <stop class="ink-stop" offset="62%" stop-opacity="0.5"/>
              <stop offset="100%" stop-color="#fffaf6" stop-opacity="0.95"/>
            </linearGradient>
          </defs>
          <path class="link-faint"/>
          <g class="wire">
            <path class="link-glow" filter="url(#${id}-soft)"/>
            <path class="link-base"/>
            <path class="link-comet" stroke="url(#${id}-grad)" filter="url(#${id}-comet)"/>
            <circle class="comet-head" r="3.2" filter="url(#${id}-comet)"/>
          </g>
        </svg>`;
};
const stage = (sleep) => `<section class="stage card" data-speaker="Bruno" data-listener="Marta">
        ${sleep ? "" : linkSvg()}
        <div class="sky">${sleep ? "" : '<p class="bubble" data-full="Ajustando precios de diciembre."><span class="typed"></span></p>'}</div>
        <div class="cast ${sleep ? "" : "chain"}">
          ${actor("Claude", sleep ? "Sin actividad reciente" : "Pasale los precios a Bruno", sleep ? "Durmiendo" : "Hablando", claude(sleep))}
          ${sleep ? actor("Elon Bot", "Inactivo", "Durmiendo", ball(64, "#f5f5f5", true)) : `${actor("Marta", "Se lo paso a Bruno", "Hablando", ball(48, "#e0a82e", false), true)}${actor("Bruno", "Ajustando precios de diciembre", "Hablando", ball(44, "#ff7a59", false), true)}`}
        </div>
      </section>`;
const mini = (who) => who === "claude" ? claude(false).replace('width="72" height="48"', 'width="16" height="11"') : ball(16, who === "Elon Bot" || who === "grok" ? "#f5f5f5" : who === "Agenda" ? "#7c5cff" : who === "Marta" ? "#e0a82e" : who === "Bruno" ? "#ff7a59" : "#7c5cff", false);
const jobs = [
  { col: "abierta", title: "Abrir el t\xFAnel", who: "grok", pri: "normal" },
  { col: "curso", id: "move", title: "Corregir el 401 del login", who: "grok", pri: "high" },
  { col: "curso", title: "Esperando un secreto", who: "Agenda", pri: "normal", blocked: true },
  { col: "revision", title: "Nota de relevo", who: "Elon Bot", pri: "urgent" },
  { col: "lista", title: "Documentar Hermes", who: "claude", pri: "low" }
];
const columns = [["abierta", "Abierta"], ["curso", "En curso"], ["revision", "Revisi\xF3n"], ["lista", "Lista"]];
const LISTA_VISIBLES = 3;
let listaAbierta = false;
document.addEventListener("toggle", (event) => {
  if (event.target?.classList?.contains("plegadas")) listaAbierta = event.target.open;
}, true);
const cardHTML = (job) => `<article class="kcard" ${job.id ? `id="${job.id}"` : ""}><strong>${job.title}</strong>${job.blocked ? '<em class="flag">Bloqueada</em>' : ""}<div class="own"><span class="who">${mini(job.who)} ${job.who === "claude" ? "Claude" : job.who}</span><span>${job.pri}</span></div></article>`;
const kanbanCols = (list, render = cardHTML, empty = "") => columns.map(([id, label]) => {
  const items = list.filter((job) => job.col === id);
  const keep = id === "lista" ? LISTA_VISIBLES : items.length;
  const shown = items.slice(0, keep).map(render).join("");
  const older = items.slice(keep);
  const folded = older.length ? `<details class="plegadas"${listaAbierta ? " open" : ""}><summary><span class="ver-mas">Ver ${older.length} m\xE1s</span><span class="ver-menos">Ver menos</span></summary>${older.map(render).join("")}</details>` : "";
  const body = items.length ? shown + folded : empty ? `<p class="col-empty">${empty}</p>` : "";
  return `<section class="col" data-col="${id}"><header><span>${label}</span><b class="count">${items.length}</b></header>${body}</section>`;
}).join("");
const kanban = (list, render = cardHTML) => {
  const cols = kanbanCols(list, render);
  return `<div class="kanban-wrap"><div class="kanban">${cols}</div><div class="col-dots"><i class="on"></i><i></i><i></i><i></i></div></div>`;
};
const board = (sleep) => `${header(sleep ? "0 abiertas \xB7 0 en curso \xB7 0 listas" : "1 abierta \xB7 3 en curso \xB7 1 lista")}
        ${stage(sleep)}
        ${kanban(sleep ? [] : jobs)}${tabs}`;
const DEMO = new URLSearchParams(location.search).get("demo") === "1";
if (DEMO) document.querySelector("#stage-app").innerHTML = board(false);
const sleepApp = document.querySelector("#sleep-app");
const deskApp = document.querySelector("#desk-app");
if (sleepApp) sleepApp.innerHTML = board(true);
if (deskApp) deskApp.innerHTML = board(false);
document.querySelectorAll(".kanban").forEach((scroller) => {
  const dots = scroller.parentElement.querySelectorAll(".col-dots i");
  const mark = () => {
    const width = scroller.querySelector(".col")?.getBoundingClientRect().width || 1;
    const index = Math.min(3, Math.round(scroller.scrollLeft / (width + 12)));
    dots.forEach((dot, i) => dot.classList.toggle("on", i === index));
  };
  scroller.addEventListener("scroll", mark, { passive: true });
});
const composer = `<form class="composer"><div class="pill-input"><button class="plus" type="button" aria-label="Adjuntar">+</button><div class="field">Escribile a Elon Bot</div><button class="send off" type="button" aria-label="Enviar">\u2191</button></div></form>`;
const chatBar = `<header class="bar chat-head"><button class="round" aria-label="Cerrar">\xD7</button><div class="peer"><span class="peer-face" aria-hidden="true"></span><span class="peer-text"><h1 class="peer-name">Elon Bot</h1><span class="peer-sub"></span></span></div><span class="round ghost" aria-hidden="true"></span></header>`;
const chat = (empty) => `<div class="chat">${chatBar}
        <div class="chat-body ${empty ? "" : "thread"}">
        ${empty ? `<div class="hero-chat">${ball(96, "#f5f5f5", false)}<p class="hi">Hola${window.hermesDe?.owner ? ` ${String(window.hermesDe.owner).replace(/[&<>"]/g, "")}` : ""}</p><h2 class="ask">\xBFQu\xE9 hacemos hoy?</h2></div>` : `<div class="log">
          <div class="msg mine">\xBFEn qu\xE9 qued\xF3 el diff del panel?</div>
          <div class="msg agent"><span class="ava empty"></span><div class="bubble-agent">Agenda tiene el 401.</div></div>
          <div class="msg agent"><span class="ava">${ball(24, "#f5f5f5", false)}</span><div class="bubble-agent">No toco Proyecto A.</div></div>
          <div class="msg mine">Bien.</div>
          <div class="msg agent"><span class="ava">${ball(24, "#f5f5f5", false)}</span><div class="bubble-agent"><span class="dots"><i></i><i></i><i></i></span></div></div>
        </div>`}
        </div>
        <div class="dock">${composer}</div>
      </div>`;
const chatScreen = document.querySelector(".chat-screen");
const emptyChat = document.querySelector(".empty-chat-screen");
if (chatScreen) chatScreen.innerHTML = chat(true);
if (emptyChat) emptyChat.innerHTML = chat(false);
function placeBubble(root) {
  const bubble = root.querySelector(".bubble");
  const sky = root.querySelector(".sky");
  const speaker = root.querySelector(".stage")?.dataset.speaker || "Claude";
  const head = [...root.querySelectorAll(".cast .actor")].find((el) => el.dataset.name === speaker)?.querySelector(".sprite");
  if (!bubble || !sky || !head) return;
  const steady = root.querySelector(".stage")?.dataset.live === "1";
  let natural = steady ? Number(bubble.dataset.natural) || 0 : 0;
  if (!natural) {
    bubble.style.whiteSpace = "nowrap";
    bubble.style.maxWidth = "none";
    bubble.style.width = "max-content";
    natural = Math.ceil(bubble.scrollWidth);
    bubble.style.whiteSpace = "";
    if (steady) bubble.dataset.natural = String(natural);
  }
  const room = Math.max(120, sky.clientWidth - 16);
  const cap = document.body.classList.contains("desktop") ? 280 : Math.min(room, Math.max(300, natural));
  const width = Math.min(natural, cap);
  bubble.style.maxWidth = `${cap}px`;
  bubble.style.width = `${width}px`;
  if (steady) {
    const headBox = head.getBoundingClientRect();
    const skyBox = sky.getBoundingClientRect();
    const center = headBox.left + headBox.width / 2 - skyBox.left;
    const left = Math.max(8, Math.min(center - width / 2, sky.clientWidth - width - 8));
    bubble.style.position = "absolute";
    bubble.style.left = `${left}px`;
    bubble.style.setProperty("--tail", `${center - (left + width / 2)}px`);
    drawLink(root);
    return;
  }
  sky.style.minHeight = `${bubble.offsetHeight + 20}px`;
  const place = () => {
    const headBox = head.getBoundingClientRect();
    const skyBox = sky.getBoundingClientRect();
    const center = headBox.left + headBox.width / 2 - skyBox.left;
    const left = Math.max(8, Math.min(center - width / 2, sky.clientWidth - width - 8));
    bubble.style.position = "absolute";
    bubble.style.left = `${left}px`;
    bubble.style.top = "0px";
    bubble.style.setProperty("--tail", `${center - (left + width / 2)}px`);
    const bubbleBox = bubble.getBoundingClientRect();
    let overlap = 0;
    root.querySelectorAll(".sprite").forEach((sprite) => {
      const rect = sprite.getBoundingClientRect();
      const hits = bubbleBox.bottom > rect.top && bubbleBox.top < rect.bottom && bubbleBox.right > rect.left && bubbleBox.left < rect.right;
      if (hits) overlap = Math.max(overlap, bubbleBox.bottom - rect.top + 14);
    });
    if (overlap) sky.style.minHeight = `${sky.offsetHeight + overlap}px`;
    return overlap;
  };
  if (place()) place();
  drawLink(root);
}
const links = /* @__PURE__ */ new WeakMap();
function drawLink(root) {
  const stage2 = root.querySelector(".stage");
  const svg = root.querySelector(".link");
  if (!stage2 || !svg) return;
  const speakerName = stage2.dataset.speaker;
  const listenerName = stage2.dataset.listener;
  const cast = [...root.querySelectorAll(".cast .actor")];
  const spriteOf = (name) => cast.find((el) => el.dataset.name === name)?.querySelector(".sprite") || null;
  const speaker = spriteOf(speakerName);
  const listener = spriteOf(listenerName);
  const claude2 = spriteOf("Claude");
  if (!speaker || !listener || !claude2) {
    svg.querySelectorAll(".link-faint, .link-base, .link-glow, .link-comet").forEach((shape) => shape.setAttribute("d", ""));
    svg.querySelector(".wire")?.classList.add("off");
    const gone = links.get(svg);
    if (gone) {
      gone.active = false;
      gone.key = "";
    }
    return;
  }
  let st = links.get(svg);
  if (!st) {
    st = { active: false, key: "", started: 0, looping: false, eye: 0, half: 0 };
    links.set(svg, st);
  }
  cast.forEach((el) => {
    el.querySelector(".sprite").style.transform = "none";
  });
  const claudeBox = claude2.getBoundingClientRect();
  if (claude2.querySelector(".px-idle") || !st.eye) {
    st.eye = claudeBox.height * 0.625;
    st.half = claudeBox.width / 2;
  }
  const target = claudeBox.bottom - st.eye;
  cast.forEach((el) => {
    const sprite = el.querySelector(".sprite");
    if (sprite === claude2) return;
    const box2 = sprite.getBoundingClientRect();
    sprite.style.transform = `translateY(${target - (box2.top + box2.height / 2)}px)`;
  });
  const box = stage2.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const edge = (sprite, side) => {
    const rect = sprite.getBoundingClientRect();
    if (sprite === claude2) {
      const mid = rect.left + rect.width / 2;
      return (side === "right" ? mid + st.half : mid - st.half) - box.left;
    }
    return (side === "right" ? rect.right : rect.left) - box.left;
  };
  const y = target - box.top;
  const pairs = [];
  for (let i = 0; i < cast.length - 1; i += 1) {
    pairs.push({
      a: cast[i].dataset.name,
      b: cast[i + 1].dataset.name,
      d: `M ${edge(cast[i].querySelector(".sprite"), "right")} ${y} L ${edge(cast[i + 1].querySelector(".sprite"), "left")} ${y}`
    });
  }
  const wire = svg.querySelector(".wire");
  const base = svg.querySelector(".link-base");
  const glow = svg.querySelector(".link-glow");
  const comet = svg.querySelector(".link-comet");
  const head = svg.querySelector(".comet-head");
  const grad = svg.querySelector("linearGradient");
  const resting = stage2.dataset.rest === "1";
  if (stage2.dataset.idle === "1" || resting || speaker === listener) {
    svg.querySelector(".link-faint").setAttribute("d", pairs.map((pair) => pair.d).join(" "));
    if (!resting) [base, glow, comet].forEach((shape) => shape.setAttribute("d", ""));
    wire.classList.add("off");
    st.active = false;
    st.key = "";
    return;
  }
  if (stage2.dataset.live === "1") stage2.style.setProperty("--ink", lineInk(speakerName));
  const speakerOnRight = speaker.getBoundingClientRect().left > listener.getBoundingClientRect().left;
  const start = edge(speaker, speakerOnRight ? "left" : "right");
  const end = edge(listener, speakerOnRight ? "right" : "left");
  const active = `M ${start} ${y} L ${end} ${y}`;
  svg.querySelectorAll("filter").forEach((filter) => {
    filter.setAttribute("x", String(Math.min(start, end) - 24));
    filter.setAttribute("y", String(y - 24));
    filter.setAttribute("width", String(Math.abs(end - start) + 48));
    filter.setAttribute("height", "48");
  });
  const faint = pairs.filter((pair) => !(pair.a === speakerName && pair.b === listenerName || pair.a === listenerName && pair.b === speakerName)).map((pair) => pair.d).join(" ");
  svg.querySelector(".link-faint").setAttribute("d", faint);
  [base, glow, comet].forEach((shape) => shape.setAttribute("d", active));
  wire.classList.remove("off");
  const length = base.getTotalLength();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const key = `${speakerName}>${listenerName}`;
  if ((!st.active || st.key !== key) && !still) {
    st.started = performance.now() + 620;
    [base, glow].forEach((shape) => {
      shape.style.transition = "none";
      shape.style.strokeDasharray = `${length}`;
      shape.style.strokeDashoffset = `${length}`;
    });
    [comet, head].forEach((shape) => {
      shape.style.transition = "none";
      shape.style.opacity = "0";
    });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      [base, glow].forEach((shape) => {
        shape.style.transition = "stroke-dashoffset 620ms cubic-bezier(.2,.8,.2,1)";
        shape.style.strokeDashoffset = "0";
      });
      comet.style.transition = "opacity 280ms linear 620ms";
      head.style.transition = "opacity 280ms linear 620ms";
      comet.style.opacity = "0.9";
      head.style.opacity = "1";
    }));
  } else {
    [base, glow].forEach((shape) => {
      shape.style.transition = "none";
      shape.style.strokeDasharray = `${length}`;
      shape.style.strokeDashoffset = "0";
    });
  }
  st.active = true;
  st.key = key;
  if (!st.looping && !still) {
    st.looping = true;
    const loop = (now) => {
      if (!svg.isConnected) {
        st.looping = false;
        return;
      }
      const total = st.active ? base.getTotalLength() : 0;
      if (total > 0) {
        const raw = Math.max(0, now - st.started);
        const t = raw % 1600 / 1600;
        const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const travel = eased * total;
        const trail = 24;
        comet.style.strokeDasharray = `${trail} ${total + trail}`;
        comet.style.strokeDashoffset = `${trail - travel}`;
        const tip = base.getPointAtLength(Math.min(total, travel));
        const tailPoint = base.getPointAtLength(Math.max(0, travel - trail));
        grad.setAttribute("x1", tailPoint.x);
        grad.setAttribute("y1", tailPoint.y);
        grad.setAttribute("x2", tip.x);
        grad.setAttribute("y2", tip.y);
        head.setAttribute("cx", tip.x);
        head.setAttribute("cy", tip.y);
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
const PARCELS = {
  message: '<rect x="-12" y="-8.5" width="24" height="17" rx="3.5" class="parcel-ink"/><path d="M-9 -5 L0 2 L9 -5" class="parcel-line"/>',
  work: '<rect x="-10" y="-12" width="20" height="24" rx="3.5" class="parcel-ink"/><path d="M-5.5 -6 H5.5 M-5.5 0 H5.5 M-5.5 6 H1" class="parcel-line"/>',
  done: '<circle r="11" class="parcel-ink"/><path d="M-5 0.5 L-1.4 4.2 L5.2 -3.6" class="parcel-line"/>'
};
let parcelTrip = 0;
function sendParcel(root, kind, arrived) {
  parcelTrip += 1;
  const trip = parcelTrip;
  const stage2 = root.querySelector(".stage");
  const parcel = root.querySelector(".parcels .parcel");
  const spriteOf = (name) => [...root.querySelectorAll(".cast .actor")].find((el) => el.dataset.name === name)?.querySelector(".sprite");
  const speaker = spriteOf(stage2?.dataset.speaker);
  const listener = spriteOf(stage2?.dataset.listener);
  const box = stage2?.getBoundingClientRect();
  if (!parcel || !speaker || !listener || speaker === listener || document.hidden || !box.width) {
    arrived(false);
    return;
  }
  parcel.innerHTML = PARCELS[kind] || PARCELS.message;
  const head = (sprite) => {
    const rect = sprite.getBoundingClientRect();
    return { x: Math.max(16, Math.min(box.width - 16, rect.left + rect.width / 2 - box.left)), y: rect.top - box.top };
  };
  const from = head(speaker);
  const to = head(listener);
  const far = Math.abs(to.x - from.x);
  const way = Math.sign(to.x - from.x) || 1;
  const lift = 30 + Math.min(26, far * 0.1);
  const time = 1050 + Math.min(600, far * 1.4);
  const began = performance.now();
  let over = false;
  const finish = (landed) => {
    if (over) return;
    over = true;
    if (trip === parcelTrip) parcel.setAttribute("opacity", "0");
    arrived(landed && trip === parcelTrip, trip !== parcelTrip);
  };
  const fly = (now) => {
    if (over) return;
    if (trip !== parcelTrip || !parcel.isConnected) {
      finish(false);
      return;
    }
    const t = Math.min(1, Math.max(0, (now - began) / time));
    const go = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    const x = from.x + (to.x - from.x) * go;
    const y = from.y + 6 + (to.y - from.y) * go - Math.sin(Math.PI * go) * lift;
    const size = 0.45 + 0.75 * Math.min(1, Math.sin(Math.PI * go) * 1.6);
    parcel.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(way * (go - 0.5) * 26).toFixed(1)}) scale(${size.toFixed(3)})`);
    parcel.setAttribute("opacity", Math.min(1, t * 6, (1 - t) * 10).toFixed(2));
    if (t >= 1) finish(true);
    else requestAnimationFrame(fly);
  };
  requestAnimationFrame(fly);
  setTimeout(() => finish(false), time + 700);
}
function hop(root, name) {
  const sprite = [...root.querySelectorAll(".cast .actor")].find((el) => el.dataset.name === name)?.querySelector(".sprite");
  const figure = sprite?.firstElementChild;
  if (!figure?.animate) return;
  figure.animate([
    { translate: "0 0", scale: "1 1", easing: "ease-out" },
    { translate: "0 2px", scale: "1.08 0.92", offset: 0.18, easing: "cubic-bezier(.2, .7, .3, 1)" },
    { translate: "0 -11px", scale: "0.96 1.05", offset: 0.48, easing: "cubic-bezier(.6, 0, .8, .4)" },
    { translate: "0 1px", scale: "1.05 0.95", offset: 0.78, easing: "ease-out" },
    { translate: "0 0", scale: "1 1" }
  ], { duration: 560 });
}
const escapeHtml = (value) => value.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]);
function renderTyped(bubble, count, withDots) {
  const typed = bubble.querySelector(".typed");
  const raw = (bubble.dataset.full || "").slice(0, count);
  const text = withDots ? raw.replace(/[.\u2026\s]+$/u, "") : raw;
  if (!withDots || !text) {
    typed.textContent = text;
    return;
  }
  const cut = text.lastIndexOf(" ");
  const lead = cut < 0 ? "" : text.slice(0, cut + 1);
  const tail = cut < 0 ? text : text.slice(cut + 1);
  typed.innerHTML = `${escapeHtml(lead)}<span class="keep">${escapeHtml(tail)}<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></span>`;
}
function playBubble(root, animate) {
  const bubble = root.querySelector(".bubble");
  if (!bubble) return;
  const full = bubble.dataset.full || "";
  const steady = root.querySelector(".stage")?.dataset.live === "1";
  if (!animate || steady) {
    renderTyped(bubble, full.length, true);
    placeBubble(root);
    if (!animate) return;
    bubble.style.minHeight = `${bubble.offsetHeight}px`;
    renderTyped(bubble, 0, false);
  }
  let index = 0;
  const pace = full.length > 90 ? 12 : 22;
  const step = () => {
    if (!bubble.isConnected) return;
    index += 1;
    renderTyped(bubble, index, index >= full.length);
    if (!steady) placeBubble(root);
    if (index < full.length) setTimeout(step, pace);
  };
  step();
}
const view = new URLSearchParams(location.search).get("view") || "stage";
if (view === "desktop") document.body.classList.add("desktop");
document.body.dataset.view = view === "motion" ? "stage" : view;
const pointer = { x: 180, y: 220 };
function follow() {
  document.querySelectorAll(".look").forEach((group) => {
    const box = group.ownerSVGElement.getBoundingClientRect();
    const dx = Math.max(-5, Math.min(5, (pointer.x - (box.left + box.width / 2)) / 16));
    const dy = Math.max(-3, Math.min(3, (pointer.y - (box.top + box.height / 2)) / 20));
    group.style.transform = `translate(${dx}px, ${dy}px)`;
  });
}
document.addEventListener("pointermove", (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  follow();
});
if (view !== "motion") document.querySelectorAll(".app").forEach((app) => playBubble(app, false));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
follow();
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const FRAMES = {
  F0: ["........########....", "........#.####.#....", "......############..", "......############..", "........########....", "........########....", "........#.#..#.#...."],
  F3: ["........oooooooo....", "........########oo..", "........#.########..", "......o#########....", "......o#########....", "........########....", "........#.#..#.#...."],
  F4: ["........oooooooo....", "........########oo..", "........#.########..", "........########....", "......o#########....", ".......#########....", "........#.#..#.#...."],
  F9: ["....==..............", "....=...########....", "......###.####.#....", "......############..", ".......###########..", "........########oo..", "........########....", "........#.#..#.#...."],
  F11: ["....=...............", "....=...............", "....=...............", "....=...............", "....==##########....", "........#.####.#....", "........##########..", "........##########..", "........########oo..", "........########....", "........#.#..#.#...."],
  F13: ["........########....", "..=.....#.####.#....", ".===...###########..", "..=====###########..", "......=#########....", "......##########....", "........#.#..#.#...."],
  F14: ["........########....", "........#.####.#....", "........##########..", "........##########..", "........########oo..", ".=....##########....", "..=.....#.#..#.#...."],
  F16: ["........########....", "........#.####.#oo..", "......############..", "......##########....", "........########....", "........########....", "........#.#..#.#...."],
  F18: [".......oooooo.......", ".....oo######oo.....", ".....#o.###.#oo.....", ".....oo######oo.....", ".......######oo.....", ".=...########oo.....", "..=..###.#..#.o....."],
  F19: [".......######oo.....", "........###.#oo.....", ".......######oo.....", "......#######oo.....", ".=...########oo.....", "..=....#.#..#.o....."],
  F21: [".......######oo.....", "........###.#oo.....", "......#######oo.....", "......#######oo.....", ".=.....######oo.....", "..=..oo#.#..#.o....."],
  F22: [".......######oo.....", "........###.#oo.....", ".....oo######oo.....", ".....oo######oo.....", ".=...########oo.....", "..=...##.#..#.o....."],
  F42: [".......oooooo.......", "......#######oo.....", "......#.###..oo.....", "..=...o######oo.....", "......o######oo.....", "......#######oo.....", ".....###.#..#.o....."],
  F43: ["........#######o....", ".........####.#o....", "......=#######o##...", "....==########o##...", "....=#########ooo...", "........#######o....", "........#.#..#.o...."],
  F44: ["........oooooooo....", "........##########..", "........#.####.###..", "........########....", "......o#########....", ".......#########....", "........#.#..#.#...."]
};
const TYPING_LAPTOP = /* @__PURE__ */ new Set(["F18", "F19", "F21", "F22"]);
const LAPTOP_CELLS = [
  [1.5, 8.5],
  [1.5, 9],
  [2, 9],
  [2, 9.5],
  [2.5, 9.5],
  [2.5, 10],
  [3, 10],
  [3.5, 10],
  [3, 10.5],
  [3.5, 10.5],
  [4, 10.5],
  [4.5, 10.5],
  [5, 10.5],
  [5.5, 10.5],
  [6, 10.5]
];
function paintFrame(id) {
  const rows = FRAMES[id];
  const tall = 11;
  const y0 = tall - rows.length;
  const laptop = TYPING_LAPTOP.has(id);
  let body = laptop ? LAPTOP_CELLS.map(([x, y]) => `<rect x="${x}" y="${y}" width="0.5" height="0.5" fill="#c8c8c8"/>`).join("") : "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = laptop && row[x] === "=" ? "." : row[x];
      const fill = cell === "#" ? "#d97757" : cell === "o" ? "#c46242" : cell === "=" ? "#c8c8c8" : null;
      if (fill) body += `<rect x="${x}" y="${y0 + y}" width="1" height="1" fill="${fill}"/>`;
    }
  });
  return `<svg class="px-profile px-work" viewBox="0 0 20 ${tall}" width="120" height="66" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
function appearance(seed) {
  const rand = rng(seed);
  const frames = [];
  const push = (pose, ms) => frames.push([pose, ms]);
  push("F0", 80);
  push(rand() < 0.5 ? "F3" : "F4", 130);
  if (rand() < 0.5) push(rand() < 0.5 ? "F3" : "F4", 90);
  push("F9", 150);
  push("F11", 160);
  push("F13", 140);
  push("F14", 110);
  push("F16", 120);
  push("F18", 140);
  const cycle = ["F19", "F21", "F22"];
  for (let i = cycle.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = cycle[i];
    cycle[i] = cycle[j];
    cycle[j] = swap;
  }
  let left = rand() < 0.4 ? 700 + rand() * 500 : 1500 + rand() * 2500;
  let step = 0;
  while (left > 0) {
    if (rand() < 0.22) {
      const ms2 = 160 + Math.floor(rand() * 440);
      push("hold", ms2);
      left -= ms2;
      continue;
    }
    const ms = 70 + Math.floor(rand() * 160);
    push(cycle[step % cycle.length], ms);
    step += 1;
    left -= ms;
  }
  push("F42", 150);
  push("F43", 140);
  push("F44", 130);
  push("front", 0);
  return frames;
}
window.appearance = appearance;
function playTyping(slot, seed, done) {
  const frames = appearance(seed);
  let index = 0;
  const step = () => {
    const live2 = document.querySelector('#stage-app [data-name="Claude"]:not(.asleep) .sprite') || slot;
    const [pose, ms] = frames[index];
    if (pose !== "hold") live2.innerHTML = pose === "front" ? claudeFront() : FRAMES[pose] ? paintFrame(pose) : profileSvg(pose);
    index += 1;
    if (index >= frames.length) {
      done?.();
      return;
    }
    setTimeout(step, ms);
  };
  step();
}
window.poseClaude = (pose) => {
  const slot = document.querySelector('#stage-app [data-name="Claude"] .sprite');
  if (slot) slot.innerHTML = pose === "front" ? claudeFront() : profileSvg(pose);
};
let typingArmed = false;
function armTyping() {
  if (typingArmed || reduced) return;
  typingArmed = true;
  const seedParam = new URLSearchParams(location.search).get("seed");
  document.querySelectorAll('#stage-app [data-name="Claude"]:not(.asleep), #desk-app [data-name="Claude"]:not(.asleep)').forEach((actor2) => {
    const slot = actor2.querySelector(".sprite");
    if (seedParam) {
      setTimeout(() => playTyping(slot, Number(seedParam)), 200);
      return;
    }
    const later = () => {
      const wait = 2e4 + Math.random() * 2e4;
      setTimeout(() => playTyping(slot, Math.floor(Math.random() * 1e9), later), wait);
    };
    later();
  });
}
if (DEMO) armTyping();
if (view === "profile") {
  document.body.dataset.view = "stage";
  window.poseClaude("crouch");
  placeBubble(document.querySelector("#stage-app"));
}
if (view === "motion") {
  const app = document.querySelector("#stage-app");
  const bubble = app.querySelector(".bubble");
  bubble.querySelector(".typed").textContent = "";
  placeBubble(app);
  const slot = app.querySelector('[data-name="Claude"] .sprite');
  const seed = Number(new URLSearchParams(location.search).get("seed") || 4);
  setTimeout(() => playTyping(slot, seed), 200);
  const full = bubble.dataset.full;
  let index = 0;
  const type = () => {
    index += 1;
    renderTyped(bubble, index, index >= full.length);
    placeBubble(app);
    if (index < full.length) setTimeout(type, 25);
  };
  setTimeout(type, 400);
  const drift = () => {
    pointer.x = 70 + performance.now() / 28 % 260;
    pointer.y = 200 + Math.sin(performance.now() / 500) * 24;
    follow();
    requestAnimationFrame(drift);
  };
  requestAnimationFrame(drift);
  const board2 = app.querySelector(".kanban");
  const curso = app.querySelector('[data-col="curso"]');
  board2.scrollLeft = curso.offsetLeft;
  setTimeout(() => {
    const card = app.querySelector("#move");
    const dest = app.querySelector('[data-col="revision"]');
    const first = card.getBoundingClientRect();
    dest.appendChild(card);
    const last = card.getBoundingClientRect();
    card.style.transform = `translate(${first.left - last.left}px, ${first.top - last.top}px)`;
    card.style.transition = "none";
    app.querySelector('[data-col="curso"] .count').textContent = "1";
    app.querySelector('[data-col="revision"] .count').textContent = "2";
    requestAnimationFrame(() => {
      card.style.transition = "transform 640ms cubic-bezier(.2,.8,.2,1)";
      card.style.transform = "translate(0, 0)";
    });
  }, 4200);
}
let lastSnapshot = null;
const hold = { touching: false, scrolledAt: 0, userAt: -1e9, timer: 0 };
const live = { ready: false, painted: false, counts: null, bubbleKey: "", kanban: null, unread: -1, kanbanWaiting: false };
function boardBusy() {
  const now = performance.now();
  if (hold.touching && now - hold.userAt > 4e3) hold.touching = false;
  return hold.touching || now - hold.scrolledAt < 320;
}
function flushSoon() {
  clearTimeout(hold.timer);
  hold.timer = setTimeout(() => {
    if (boardBusy()) {
      flushSoon();
      return;
    }
    if (live.kanbanWaiting && lastSnapshot && document.body.dataset.view !== "chat") renderLive(lastSnapshot);
  }, 340);
}
function bindKanban() {
  document.querySelectorAll("#stage-app .kanban").forEach((scroller) => {
    if (scroller.dataset.bound === "1") return;
    scroller.dataset.bound = "1";
    const dots = scroller.parentElement.querySelectorAll(".col-dots i");
    const mark = () => {
      const width = scroller.querySelector(".col")?.getBoundingClientRect().width || 1;
      const index = Math.min(3, Math.round(scroller.scrollLeft / (width + 12)));
      dots.forEach((dot, i) => dot.classList.toggle("on", i === index));
    };
    const down = () => {
      hold.touching = true;
      hold.userAt = performance.now();
    };
    const up = () => {
      hold.touching = false;
      hold.userAt = performance.now();
      flushSoon();
    };
    scroller.addEventListener("scroll", () => {
      hold.scrolledAt = performance.now();
      mark();
      if (live.kanbanWaiting) flushSoon();
    }, { passive: true });
    scroller.addEventListener("touchstart", down, { passive: true });
    scroller.addEventListener("touchmove", () => {
      hold.userAt = performance.now();
    }, { passive: true });
    scroller.addEventListener("touchend", up, { passive: true });
    scroller.addEventListener("touchcancel", up, { passive: true });
    scroller.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse") down();
    }, { passive: true });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType === "mouse" && hold.touching) up();
    }, { passive: true });
    scroller.addEventListener("wheel", () => {
      hold.userAt = performance.now();
    }, { passive: true });
  });
}
function quote(value) {
  return escapeHtml(String(value ?? "")).replace(/"/g, "&quot;");
}
function normName(name) {
  const key = String(name || "").trim().toLowerCase();
  if (key === "claude") return "claude";
  if (key === "grok" || key === "elon" || key === "elon bot") return "elon bot";
  return key.split(/\s+-\s+/)[0].trim();
}
function labelOf(name) {
  const key = normName(name);
  if (key === "claude") return "Claude";
  if (key === "elon bot") return "Elon Bot";
  return String(name || "").split(/\s+-\s+/)[0].trim();
}
function shortWho(name) {
  const key = String(name || "").trim().toLowerCase();
  if (key === "claude") return "claude";
  if (key === "grok" || key === "elon" || key === "elon bot") return "grok";
  return String(name || "").split(/\s+-\s+/)[0].trim();
}
const botTints = {};
const botShapes = {};
const botKinds = {};
const botNames = {};
const botPictures = {};
const botKits = {};
function rememberBots(list) {
  Object.keys(botNames).forEach((key) => {
    delete botNames[key];
  });
  (list || []).forEach((bot) => {
    if (!bot || !bot.name) return;
    const key = shortWho(bot.name).toLowerCase();
    botNames[key] = bot.name;
    botTints[key] = bot.color;
    botShapes[key] = bot.shape;
    botKinds[key] = bot.kind || "";
    botPictures[key] = bot.picture || "";
    botKits[key] = bot.kit || "";
  });
}
const DOT_HEART = "M50 91C44 91 9 66 9 37C9 22 19.5 11.5 32 11.5C40 11.5 46.5 15.5 50 22.5C53.5 15.5 60 11.5 68 11.5C80.5 11.5 91 22 91 37C91 66 56 91 50 91Z";
function dotAvatar(size, asleep, mode) {
  const id = `dot${size}${mode === "still" ? "s" : "f"}`;
  const state = mode === "still" ? "ga-static" : asleep ? "ga-sleeping" : "ga-idle";
  const cls = ["ga", "ga-dot", state, mode === "float" && !asleep ? "ball-idle" : ""].filter(Boolean).join(" ");
  const plush = size >= 28;
  const fur = plush ? `<filter id="${id}-f" x="-12%" y="-12%" width="124%" height="124%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="${id}-t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.5" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 1.4 -0.62"/><feComposite in2="SourceAlpha" operator="in"/></filter>` : "";
  const body = `<path class="ga-body" d="${DOT_HEART}" fill="url(#${id}-g)"${plush ? ` filter="url(#${id}-f)"` : ""}/>${plush ? `<path d="${DOT_HEART}" filter="url(#${id}-t)" opacity="0.36"/>` : ""}`;
  const lens = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="10" fill="#0d0d10"/><ellipse cx="${cx - 3.4}" cy="${cy - 3.8}" rx="3" ry="1.9" transform="rotate(-28 ${cx - 3.4} ${cy - 3.8})" fill="#fff" opacity="0.34"/>`;
  const shades = `<g class="ga-shades"><path d="M26.2 43.5 12.5 39.5M68.8 43.5 87.5 38.5" stroke="#0d0d10" stroke-width="1.5" stroke-linecap="round" fill="none"/><path d="M44.6 42.6Q47.5 39.8 50.4 42.6" stroke="#0d0d10" stroke-width="1.8" stroke-linecap="round" fill="none"/>${lens(36, 45)}${lens(59, 45)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" width="${size}" height="${size}" viewBox="0 0 100 100" data-shape="dot" aria-hidden="true"><defs><radialGradient id="${id}-g" cx="32%" cy="24%" r="85%"><stop offset="0" stop-color="#f0b2ee"/><stop offset="0.48" stop-color="#d472dc"/><stop offset="1" stop-color="#a246bb"/></radialGradient>${fur}</defs><g class="ga-rig">${body}${shades}</g></svg>`;
}
function codexAvatar(size, asleep, mode) {
  return logoAvatar("/icons/codex-figura.png", size, asleep, mode, 13);
}
function logoAvatar(src, size, asleep, mode, air) {
  const cls = ["ga", "ga-codex", mode === "still" ? "ga-static" : asleep ? "ga-sleeping" : "ga-idle", mode === "float" && !asleep ? "ball-idle" : ""].filter(Boolean).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" width="${size}" height="${size}" viewBox="${-air} ${-air} ${100 + air * 2} ${100 + air * 2}" aria-hidden="true"><image href="${src}" width="100" height="100"/></svg>`;
}
function claudeAgentAvatar(size, asleep) {
  return claude(asleep).replace('width="72" height="48"', `width="${size}" height="${Math.round(size * 2 / 3)}"`);
}
const SPARK = "M50 4C52 32 68 48 96 50C68 52 52 68 50 96C48 68 32 52 4 50C32 48 48 32 50 4Z";
function geminiAvatar(size, asleep, mode) {
  const id = `gem${size}`;
  const cls = ["ga", "ga-codex", mode === "still" ? "ga-static" : asleep ? "ga-sleeping" : "ga-idle", mode === "float" && !asleep ? "ball-idle" : ""].filter(Boolean).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" width="${size}" height="${size}" viewBox="-12 -12 124 124" aria-hidden="true"><defs><linearGradient id="${id}" x1="0.1" y1="0.75" x2="0.9" y2="0.25"><stop offset="0" stop-color="#4c8df6"/><stop offset="0.55" stop-color="#9b72cb"/><stop offset="1" stop-color="#d96570"/></linearGradient></defs><path d="${SPARK}" fill="url(#${id})"/></svg>`;
}
function pictureAvatar(src, size, asleep, mode, round) {
  const cls = ["ga", "ga-codex", round ? "ga-foto" : "", mode === "still" ? "ga-static" : asleep ? "ga-sleeping" : "ga-idle", mode === "float" && !asleep ? "ball-idle" : ""].filter(Boolean).join(" ");
  return `<img class="${cls}" src="${src.replace(/"/g, "%22")}" width="${size}" height="${size}" alt="" aria-hidden="true" draggable="false">`;
}
function avatarFor(name, size, asleep, mode) {
  const key = shortWho(name).toLowerCase();
  if (botPictures[key]) return pictureAvatar(botPictures[key], size, asleep, mode, true);
  if (botKinds[key] === "gemini") return geminiAvatar(size, asleep, mode);
  if (botKinds[key] === "chatgpt") return logoAvatar("/icons/chatgpt-figura.png", size, asleep, mode, 13);
  if (botKinds[key] === "dot") return dotAvatar(size, asleep, mode);
  if (botKinds[key] === "codex") return codexAvatar(size, asleep, mode);
  if (botKinds[key] === "claude") return claudeAgentAvatar(size, asleep && mode !== "still");
  return botShapes[key] ? shapeAvatar(botShapes[key], botTints[key], key, size, asleep, mode) : null;
}
function shapeAvatar(shape, tint, key, size, asleep, mode) {
  const lib = window.talkAvatars;
  if (!lib) return null;
  const color = String(tint || "gray").toLowerCase();
  const ink = lib.COLOR_THEMES?.[color]?.dark || color;
  const state = mode === "still" ? "static" : asleep ? "sleeping" : "idle";
  const svg = lib.renderAvatar(shape, ink, size, { motion: false, state, className: mode === "float" && !asleep ? "ball-idle" : "" });
  return svg.replace(/ga[a-z0-9]{6}-/g, `ga-${key.replace(/[^a-z0-9]/g, "")}${size}-`).replace(/;width:\d+px;height:\d+px/, "");
}
function figKeyOf(name) {
  const key = shortWho(name).toLowerCase();
  if (botPictures[key]) return `foto-${botPictures[key]}`;
  if (botKinds[key] === "gemini" || botKinds[key] === "chatgpt") return botKinds[key];
  if (botKinds[key] === "dot") return "dot-heart";
  if (botKinds[key] === "codex" || botKinds[key] === "claude") return `${botKinds[key]}-figure`;
  return window.talkAvatars && botShapes[key] ? `${botShapes[key]}-${botTints[key] || "gray"}` : `ball-${inkOf(name)}`;
}
function refreshFigures() {
  const castEl = document.querySelector("#stage-app .cast");
  if (castEl) castEl.dataset.names = "";
  if (lastSnapshot && document.body.dataset.view !== "chat") renderLive(lastSnapshot);
  window.hermes?.refresh();
}
window.addEventListener("avatars-ready", refreshFigures);
function tintHex(color) {
  const map = {
    green: "#3ddc84",
    blue: "#5b8def",
    orange: "#ff7a59",
    black: "#f5f5f5",
    magenta: "#e05ad8",
    red: "#ff5a6a",
    violet: "#7c5cff",
    gray: "#9aa0a6",
    yellow: "#e0a82e",
    cyan: "#2ec4b6"
  };
  return map[String(color || "").toLowerCase()] || null;
}
function hashInk(name) {
  const palette = ["#2ec4b6", "#5b8def", "#e05ad8", "#3ddc84", "#ffb020", "#4cd4a0", "#8b6cff"];
  const key = shortWho(name).toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = hash * 31 + key.charCodeAt(i) >>> 0;
  return palette[hash % palette.length];
}
function inkOf(name) {
  const named = { agenda: "#7c5cff", marta: "#e0a82e", bruno: "#ff7a59" };
  const key = shortWho(name).toLowerCase();
  if (named[key]) return named[key];
  return tintHex(botTints[key]) || hashInk(name);
}
function lineInk(name) {
  const key = shortWho(name).toLowerCase();
  if (key === "claude" || botKinds[key] === "claude") return "#e2855f";
  if (key === "grok") return "#f5f5f5";
  if (botKinds[key] === "dot") return "#e08be6";
  if (botKinds[key] === "codex") return "#8f9bff";
  if (botKinds[key] === "gemini") return "#b9b9be";
  if (botKinds[key] === "chatgpt") return "#d5dbe3";
  const tint = String(botTints[key] || "").toLowerCase();
  if (tint === "black") return "#f5f5f5";
  return window.talkAvatars?.COLOR_THEMES?.[tint]?.light || inkOf(name);
}
function loadBots() {
  return fetch("/api/bots").then((response) => response.ok ? response.json() : null).then((data) => {
    if (!data?.bots) return;
    if (window.hermesDe && Array.isArray(data.chat)) window.hermesDe.chat = data.chat;
    rememberBots(data.bots);
    refreshFigures();
  }).catch(() => void 0);
}
function colOf(status) {
  return status === "open" ? "abierta" : status === "needs_review" ? "revision" : status === "done" ? "lista" : "curso";
}
function replyFor(task, snapshot) {
  if (task.expediente?.proof) return `Entregado con comprobante: ${task.expediente.proof}`;
  const talks = snapshot?.talks || [];
  const hits = talks.filter((row) => row.task_id === task.id && normName(row.to) === "claude");
  if (hits.length) return hits[hits.length - 1].note || hits[hits.length - 1].text || "";
  if (task.close_reason) return task.close_reason;
  return "";
}
function freshness(task) {
  const at = task.status === "done" ? task.closed_at || task.updated_at : task.last_activity_at || task.updated_at;
  return Date.parse(at || task.created_at) || 0;
}
function jobsFrom(tasks, snapshot) {
  return [...tasks || []].sort((a, b) => freshness(b) - freshness(a)).map((task) => ({
    col: colOf(task.status),
    title: task.title,
    who: shortWho(task.claimed_by || task.assignee || "claude"),
    pri: task.priority || "normal",
    blocked: task.status === "blocked",
    id: task.id,
    reply: task.status === "done" ? replyFor(task, snapshot) : "",
    exp: task.expediente || null,
    done: task.status === "done"
  }));
}
function unreadElon(chat2) {
  const seen = Number(localStorage.getItem("talk-ai-chat-seen") || 0);
  return (chat2 || []).filter((message) => message.author && message.author !== "owner" && Number(message.id || 0) > seen).length;
}
function markChatSeen(chat2) {
  const ids = (chat2 || []).map((message) => Number(message.id || 0));
  if (!ids.length) return;
  localStorage.setItem("talk-ai-chat-seen", String(Math.max(...ids)));
}
function expedienteSteps(exp, done) {
  const files = exp.files || [];
  const direct = exp.direct || [];
  const review = exp.review;
  const who = review ? labelOf(review.by) : "";
  const reviewStep = !review ? ["", "Todav\xEDa no la revis\xF3 otra IA"] : review.state === "ok" ? ["ok", `${who}: ${review.note || "coincide con lo pedido"}`] : review.state === "missing" ? ["bad", `${who}: ${review.note || "falta algo"}`] : ["wait", `${who} la est\xE1 comparando con lo pedido`];
  const sent = exp.proof ? ["Env\xEDo", "ok", exp.proof] : done && exp.next ? ["Env\xEDo", "wait", `Sigue en \xAB${exp.next.title}\xBB`] : done ? ["Listo", "ok", review?.state === "ok" ? "Terminada, sin env\xEDo afuera" : "Terminada, sin env\xEDo afuera ni revisi\xF3n de otra IA"] : ["Env\xEDo", "", "Falta el comprobante de env\xEDo"];
  const steps = [
    ["Pedido", "ok", ""],
    ["Archivo", files.length || direct.length ? "ok" : "", files.length === 1 ? "1 archivo" : files.length ? `${files.length} archivos` : direct.length ? `${direct.join(", ")}, directo entre las IAs` : "Todav\xEDa sin archivo"],
    ["Revisi\xF3n", ...reviewStep],
    sent
  ];
  const last = steps.findLastIndex(([, how]) => how === "ok" || how === "wait");
  return steps.filter(([, how], index) => how === "ok" || index >= last || how === "bad" && !done);
}
const EXP_MARK = { ok: "\u2713", bad: "!", wait: "", "": "" };
const EXP_WORD = { ok: "listo", bad: "falta algo", wait: "en eso", "": "pendiente" };
function expedienteHTML(exp, done) {
  if (!exp) return "";
  const steps = exp.part_of ? [] : expedienteSteps(exp, done);
  const row = steps.map(([label, how]) => `<li class="${how}"><i aria-hidden="true">${EXP_MARK[how]}</i>${label}<span class="sr">: ${EXP_WORD[how]}</span></li>`).join("");
  const now = steps.find(([, how]) => how === "bad") || steps.find(([, how]) => how === "wait") || steps.find(([, how]) => how === "");
  const files = exp.files || [];
  const shots = files.slice(0, 3).map((file) => /^image\/(png|jpeg|webp|gif)$/.test(file.mime || "") ? `<a class="exp-shot" href="${quote(file.url)}" target="_blank" rel="noopener" data-mime="${quote(file.mime)}" data-name="${quote(file.name)}"><img src="${quote(file.url)}" alt="${quote(file.name)}" loading="lazy" /></a>` : `<a class="exp-doc" href="${quote(file.url)}" target="_blank" rel="noopener" data-mime="${quote(file.mime)}" data-name="${quote(file.name)}"><span aria-hidden="true">\u25A4</span> ${escapeHtml(file.name)}</a>`).join("");
  const more = files.length > 3 ? `<span class="exp-more">+${files.length - 3}</span>` : "";
  return `${exp.part_of ? `<p class="exp-part">Parte de \xAB${escapeHtml(exp.part_of.title)}\xBB</p>` : `<ol class="exp-steps" aria-label="Pasos del pedido">${row}</ol>`}${now ? `<p class="exp-now ${now[1]}">${escapeHtml(now[2])}</p>` : ""}${shots ? `<div class="exp-files">${shots}${more}</div>` : ""}`;
}
document.addEventListener("click", (event) => {
  if (!event.target.closest?.(".exp-files a")) return;
  event.stopPropagation();
  window.hermes?.openFile(event);
}, true);
const liveCardHTML = (job) => `<article class="kcard" ${job.id ? `id="${job.id}"` : ""} data-col="${job.col}" data-who="${quote(job.who)}"><strong>${escapeHtml(job.title)}</strong>${job.blocked ? '<em class="flag">Bloqueada</em>' : ""}<div class="own"><span class="who">${avatarFor(job.who, 16, false, "still") || mini(job.who)} ${escapeHtml(job.who === "claude" ? "Claude" : job.who)}</span><span>${escapeHtml(job.pri)}</span></div>${expedienteHTML(job.exp, job.done)}${job.reply ? `<p class="reply"><i class="check" aria-hidden="true">\u2713</i><span>${escapeHtml(job.reply)}</span></p>` : ""}</article>`;
function captureKanban(root) {
  const map = /* @__PURE__ */ new Map();
  root.querySelectorAll(".kcard[id]").forEach((card) => {
    const box = card.getBoundingClientRect();
    map.set(card.id, { left: box.left, top: box.top, col: card.closest("[data-col]")?.dataset.col || "", who: card.dataset.who || "" });
  });
  return map;
}
function showColumn(column, behavior = "smooth") {
  const scroller = column?.closest(".kanban");
  if (!scroller || document.body.classList.contains("desktop")) return;
  const box = column.getBoundingClientRect();
  const frame = scroller.getBoundingClientRect();
  const left = scroller.scrollLeft + (box.left - frame.left) - (frame.width - box.width) / 2;
  scroller.scrollTo({ left: Math.max(0, left), behavior });
}
function openOnLatest() {
  const tasks = lastSnapshot?.tasks || [];
  if (!tasks.length) return;
  const latest = tasks.reduce((a, b) => freshness(b) > freshness(a) ? b : a);
  showColumn(document.querySelector(`#stage-app .col[data-col="${colOf(latest.status)}"]`), "auto");
}
function flipKanban(before, root) {
  if (!before || before.size === 0) return;
  const follow2 = performance.now() - hold.userAt > 8e3;
  root.querySelectorAll(".kcard[id]").forEach((card) => {
    const prev = before.get(card.id);
    const who = card.querySelector(".who");
    if (!prev) {
      card.classList.add("kcard-in");
      if (who) who.classList.add("who-pop");
      return;
    }
    if (who && prev.who && prev.who !== card.dataset.who) who.classList.add("who-pop");
    const last = card.getBoundingClientRect();
    const dx = prev.left - last.left;
    const dy = prev.top - last.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    const col = card.closest("[data-col]")?.dataset.col || "";
    card.classList.add("kcard-lift");
    if (col === "curso" && prev.col !== "curso") card.classList.add("curso-pulse");
    const reply = card.querySelector(".reply");
    if (col === "lista" && prev.col !== "lista" && reply) reply.classList.add("reply-in");
    card.style.transform = `translate(${dx}px, ${dy}px)`;
    card.style.transition = "none";
    requestAnimationFrame(() => {
      card.style.transition = "transform 400ms cubic-bezier(.2,.8,.2,1), box-shadow 400ms cubic-bezier(.2,.8,.2,1)";
      card.style.transform = "translate(0, 0)";
    });
    const done = () => {
      card.classList.remove("kcard-lift");
      card.style.transition = "";
      card.style.transform = "";
    };
    card.addEventListener("transitionend", done, { once: true });
    setTimeout(done, 480);
    if (col && col !== prev.col && follow2) showColumn(card.closest(".col"));
  });
}
function countsOf(tasks) {
  const list = tasks || [];
  const open = list.filter((task) => task.status === "open").length;
  const curso = list.filter((task) => task.status === "claimed" || task.status === "in_progress" || task.status === "blocked").length;
  const done = list.filter((task) => task.status === "done").length;
  return `${open} ${open === 1 ? "abierta" : "abiertas"} \xB7 ${curso} en curso \xB7 ${done} ${done === 1 ? "lista" : "listas"}`;
}
function parentsOf(snapshot) {
  const map = /* @__PURE__ */ new Map();
  (snapshot.tasks || []).forEach((task) => {
    const holder = normName(task.claimed_by);
    const owner = normName(task.assignee);
    if (holder && owner && holder !== owner && holder !== "claude" && holder !== "elon bot" && !map.has(holder)) map.set(holder, labelOf(task.assignee));
    const asker = normName(task.requested_by);
    if (asker && owner && asker !== owner && asker !== "claude" && task.status !== "done") map.set(owner, labelOf(task.requested_by));
  });
  (snapshot.talks || []).forEach((row) => {
    const to = normName(row.to);
    if (!to || to === "claude") return;
    map.set(to, labelOf(row.parent || row.from));
  });
  return (name) => {
    const key = normName(name);
    if (!key || key === "claude") return "";
    const parent = map.get(key);
    return parent && normName(parent) !== key ? parent : "Claude";
  };
}
function saysOf(snapshot, parentOf) {
  const tasks = new Map((snapshot.tasks || []).map((task) => [task.id, task]));
  const out = [];
  (snapshot.talks || []).forEach((row) => {
    out.push({ from: row.from, to: row.to, note: row.note || row.text || "", at: Date.parse(row.created_at) || 0, kind: "message" });
  });
  (snapshot.events || []).forEach((event) => {
    const task = tasks.get(event.task_id);
    const payload = event.payload || {};
    const title = task?.title || payload.title || "";
    const at = Date.parse(event.created_at) || 0;
    const holder = task?.claimed_by || task?.assignee || payload.assignee || "grok";
    const actor2 = event.actor || holder;
    if (event.type === "task.created") out.push({ from: "claude", to: payload.assignee || task?.assignee || "grok", note: title, at, kind: "work" });
    else if (event.type === "task.claimed") out.push({ from: payload.claimant || actor2, to: parentOf(payload.claimant || actor2), note: `La tomo: ${title}`, at, kind: "message" });
    else if (event.type === "task.updated" && payload.message) out.push({ from: actor2, to: normName(actor2) === "claude" ? holder : parentOf(actor2), note: payload.message, at, kind: event.to_status === "needs_review" ? "done" : "message" });
    else if (event.type === "task.closed") out.push(payload.auto && normName(actor2) !== "hermes" ? { from: actor2, to: "claude", note: `Enviada: ${title}`, at, kind: "done" } : { from: "claude", to: holder, note: `${payload.auto ? "Lista" : "Aceptada"}: ${title}`, at, kind: "done" });
    else if (event.type === "task.reviewed") out.push({ from: actor2, to: holder, note: payload.verdict === "ok" ? `Coincide con lo pedido: ${title}` : `Falta algo: ${payload.note || title}`, at, kind: "message" });
    else if (event.type === "task.rejected") out.push({ from: ["owner", "hermes"].includes(normName(actor2)) ? "claude" : actor2, to: holder, note: `Devuelta: ${payload.reason || title}`, at, kind: "work" });
    else if (event.type === "task.reassigned") out.push({ from: "claude", to: holder, note: `Vuelve a la cola: ${title}`, at, kind: "work" });
  });
  return out.filter((say) => String(say.note || "").trim() && normName(say.from) && normName(say.to) && normName(say.from) !== normName(say.to)).sort((a, b) => a.at - b.at);
}
function presenceOf(snapshot, name) {
  const key = normName(name);
  const rows = (snapshot.actors || []).filter((row) => {
    if (key === "claude") return normName(row.actor) === "claude" && !row.sub_agent;
    if (key === "elon bot") return normName(row.actor) === "elon bot" && (!row.sub_agent || normName(row.sub_agent) === "elon bot");
    return normName(row.sub_agent) === key || !row.sub_agent && normName(row.actor) === key;
  });
  rows.sort((a, b) => (Date.parse(b.last_seen_at) || 0) - (Date.parse(a.last_seen_at) || 0));
  return rows[0] || null;
}
const clip = (text, max) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}\u2026` : clean;
};
const QUIET_NOTES = /* @__PURE__ */ new Set(["", "presente.", "presente", "en el escenario.", "en espera"]);
const SAY_FRESH_MS = 9e4;
const CAST_FRESH_MS = 18e4;
const CAST_MAX = 5;
function liveParts(snapshot) {
  const view2 = snapshot.stage || { actors: [], line: null, quiet: true };
  const actors = view2.actors?.length ? view2.actors : [
    { name: "Claude", doing: "", kind: "claude", asleep: true },
    { name: "Elon Bot", doing: "", kind: "elon", asleep: true }
  ];
  const now = Date.parse(snapshot.now) || Date.now();
  const tasks = snapshot.tasks || [];
  const cast = actors.map((person) => ({ ...person, label: labelOf(person.name), key: normName(person.name) }));
  const onStage = new Set(cast.map((person) => person.key));
  const parentOf = parentsOf(snapshot);
  const everything = saysOf(snapshot, parentOf);
  const join = (name) => {
    const key = normName(name);
    if (!key || onStage.has(key) || cast.length >= CAST_MAX) return;
    const parentKey = normName(parentOf(name));
    let at = cast.length;
    const parentAt = cast.findIndex((person) => person.key === parentKey);
    if (parentAt >= 0) {
      at = parentAt + 1;
      while (at < cast.length && normName(parentOf(cast[at].label)) === parentKey && cast[at].key !== "claude") at += 1;
    }
    cast.splice(at, 0, { name: labelOf(name), label: labelOf(name), key, kind: key === "elon bot" ? "elon" : "agent", asleep: false, doing: "" });
    onStage.add(key);
  };
  everything.filter((say) => now - say.at < CAST_FRESH_MS).forEach((say) => {
    join(say.from);
    join(say.to);
  });
  (snapshot.actors || []).forEach((row) => {
    if (row.presence !== "working" && row.presence !== "blocked") return;
    join(row.sub_agent || row.actor);
  });
  const recent = (at) => now - (Date.parse(at) || 0) < CAST_FRESH_MS;
  const working = (key) => (snapshot.talks || []).some((row) => recent(row.created_at) && (normName(row.from) === key || normName(row.to) === key)) || (snapshot.events || []).some((event) => recent(event.created_at) && (event.type === "task.created" ? normName(event.payload?.assignee) === key : normName(event.payload?.claimant || event.actor) === key)) || tasks.some((task) => ["claimed", "in_progress", "blocked"].includes(task.status) && normName(task.claimed_by || task.assignee) === key) || (snapshot.actors || []).some((row) => normName(row.sub_agent || row.actor) === key && (row.presence === "working" || row.presence === "blocked"));
  for (let i = cast.length - 1; i >= 0; i -= 1) {
    if (cast[i].key === "claude" || working(cast[i].key)) continue;
    onStage.delete(cast[i].key);
    cast.splice(i, 1);
  }
  const says = everything.filter((say) => onStage.has(normName(say.from))).map((say) => onStage.has(normName(say.to)) ? say : { ...say, to: "claude" }).filter((say) => normName(say.from) !== normName(say.to));
  const last = says[says.length - 1] || null;
  const fresh = Boolean(last && now - last.at < SAY_FRESH_MS);
  const hasLine = Boolean(view2.line) && view2.quiet !== true;
  let speaker = cast[0]?.label || "Claude";
  let listener = cast[1]?.label || speaker;
  let bubble = "";
  if (last && (fresh || hasLine)) {
    speaker = labelOf(last.from);
    listener = labelOf(last.to);
    bubble = clip(last.note, 110);
  } else if (hasLine) {
    speaker = labelOf(view2.line.from);
    listener = labelOf(view2.line.to);
    bubble = clip(cast.find((person) => person.key === normName(view2.line.to))?.doing || "", 110);
  }
  const connected = Boolean(bubble);
  const people = cast.map((person, index) => {
    const name = person.label;
    const isClaude = person.kind === "claude" || person.key === "claude";
    const isElon = person.kind === "elon" || person.key === "elon bot";
    const held = tasks.filter((task) => ["claimed", "in_progress", "blocked"].includes(task.status) && normName(task.claimed_by || task.assignee) === person.key).sort((a, b) => (Date.parse(b.last_activity_at) || 0) - (Date.parse(a.last_activity_at) || 0))[0];
    const assigned = tasks.some((task) => task.status !== "done" && normName(task.claimed_by || task.assignee || "") === person.key);
    const asleep = assigned ? false : Boolean(person.asleep);
    const row = presenceOf(snapshot, name);
    const isSpeaker = connected && name === speaker;
    const isListener = connected && name === listener;
    let doing = "";
    const note = String(row?.note || "").trim();
    if (asleep) doing = isElon ? "Inactivo" : "Sin actividad reciente";
    else if (row && row.presence !== "asleep" && !QUIET_NOTES.has(note.toLowerCase())) doing = note;
    else if (held) doing = held.title;
    else doing = person.doing || [...says].reverse().find((say) => normName(say.from) === person.key)?.note || "Presente.";
    if (!asleep && bubble && clip(doing, 110) === bubble) {
      if (isSpeaker) doing = `Le habla a ${listener}`;
      else if (isListener) doing = `Escucha a ${speaker}`;
    }
    let state = "Activo";
    let tone = "on";
    if (asleep) {
      state = "Durmiendo";
      tone = "";
    } else if (fresh && isSpeaker) state = "Hablando";
    else if (fresh && isListener) state = "Escuchando";
    else if (row?.presence === "blocked") {
      state = "Bloqueado";
      tone = "warn";
    } else if (row?.presence === "working") state = "Trabajando";
    const size = isElon ? 64 : index === 1 ? 48 : 44;
    const figure = isClaude ? claude(asleep) : avatarFor(name, size, asleep, "float") || ball(size, isElon ? "#f5f5f5" : inkOf(name), asleep);
    return {
      name,
      doing: clip(doing, 90),
      state,
      tone,
      asleep,
      figure,
      guest: person.kind === "agent",
      figKey: `${isClaude ? "claude" : figKeyOf(name)}-${size}-${asleep ? "z" : "a"}`
    };
  });
  return {
    counts: countsOf(tasks),
    speaker,
    listener,
    bubble,
    connected,
    people,
    fresh,
    parcel: last?.kind || "message",
    // How much longer this conversation counts as happening now.
    talkLeft: fresh ? SAY_FRESH_MS - (now - last.at) : 0,
    kanban: kanbanCols(jobsFrom(tasks, snapshot), liveCardHTML, "Sin tareas"),
    unread: unreadElon(snapshot.chat)
  };
}
const liveActor = (p) => `<div class="actor ${p.guest ? "guest" : ""} ${p.asleep ? "asleep" : ""}" data-name="${quote(p.name)}" data-fig="${p.figKey}" role="button" tabindex="0" aria-label="Ficha de ${quote(p.name)}">
        <div class="figure"><div class="sprite ${p.asleep && p.name === "Claude" ? "sleep-step" : ""}">${p.figure}</div>
        ${p.name === "Claude" ? '<span class="zs"><i class="zt a">z</i><i class="zt b">z</i></span>' : ""}</div>
        <strong>${escapeHtml(p.name)}</strong><em>${escapeHtml(p.doing)}</em><span class="state${p.tone ? ` ${p.tone}` : ""}" data-word="${p.state}"><b></b>${p.state}</span>
      </div>`;
function syncCast(cast, people) {
  const names = people.map((p) => p.name).join("|");
  if (cast.dataset.names !== names || cast.children.length !== people.length) {
    cast.innerHTML = people.map(liveActor).join("");
    cast.dataset.names = names;
    return true;
  }
  let changed = false;
  people.forEach((p, i) => {
    const el = cast.children[i];
    const em = el.querySelector("em");
    if (em.textContent !== p.doing) {
      em.textContent = p.doing;
      changed = true;
    }
    const stateEl = el.querySelector(".state");
    if (stateEl.dataset.word !== p.state) {
      stateEl.dataset.word = p.state;
      stateEl.className = `state${p.tone ? ` ${p.tone}` : ""}`;
      stateEl.innerHTML = `<b></b>${p.state}`;
      changed = true;
    }
    if (el.dataset.fig !== p.figKey) {
      el.dataset.fig = p.figKey;
      el.classList.toggle("asleep", p.asleep);
      const sprite = el.querySelector(".sprite");
      sprite.classList.toggle("sleep-step", p.asleep && p.name === "Claude");
      if (!(p.name === "Claude" && typing.busy)) sprite.innerHTML = p.figure;
      changed = true;
    }
  });
  return changed;
}
function renderLive(snapshot) {
  const app = document.querySelector("#stage-app");
  if (!app) return;
  if (!live.ready) {
    app.innerHTML = `${header("")}<section class="stage card" data-live="1" data-idle="1" data-speaker="Claude" data-listener="Elon Bot">${linkSvg("live")}<svg class="parcels" aria-hidden="true"><g class="parcel" opacity="0"></g></svg><div class="sky"></div><div class="cast chain"></div></section>${kanban([], liveCardHTML)}${tabsFor(0)}`;
    Object.assign(live, { ready: true, painted: false, counts: null, bubbleKey: "", kanban: null, unread: 0, kanbanWaiting: false });
    bindKanban();
    bindMenu();
    paintLivePill();
  }
  const parts = liveParts(snapshot);
  if (parts.counts !== live.counts) {
    app.querySelector(".counts").textContent = parts.counts;
    live.counts = parts.counts;
  }
  if (parts.unread !== live.unread) {
    app.querySelector(".tabs").outerHTML = tabsFor(parts.unread);
    live.unread = parts.unread;
    bindMenu();
  }
  const stage2 = app.querySelector(".stage");
  stage2.dataset.speaker = parts.speaker;
  stage2.dataset.listener = parts.listener;
  if (parts.connected) delete stage2.dataset.idle;
  else stage2.dataset.idle = "1";
  if (live.seen !== snapshot) {
    live.seen = snapshot;
    live.seenAt = Date.now();
  }
  const talkLeft = parts.talkLeft - (Date.now() - live.seenAt);
  const wasResting = stage2.dataset.rest === "1";
  clearTimeout(live.restTimer);
  if (talkLeft > 0) {
    delete stage2.dataset.rest;
    live.restTimer = setTimeout(() => {
      stage2.dataset.rest = "1";
      placeStage();
    }, talkLeft);
  } else {
    stage2.dataset.rest = "1";
  }
  const restChanged = wasResting !== (stage2.dataset.rest === "1");
  const castEl = stage2.querySelector(".cast");
  const castChanged = syncCast(castEl, parts.people);
  castEl.dataset.count = String(parts.people.length);
  const sky = stage2.querySelector(".sky");
  const bubbleKey = parts.bubble ? `${parts.speaker}|${parts.bubble}` : "";
  if (bubbleKey !== live.bubbleKey) {
    live.bubbleKey = bubbleKey;
    if (castEl.scrollWidth > castEl.clientWidth + 1) {
      const pair = [...castEl.children].filter((el) => el.dataset.name === parts.speaker || el.dataset.name === parts.listener);
      if (pair.length) {
        const frame = castEl.getBoundingClientRect();
        const left = Math.min(...pair.map((el) => el.getBoundingClientRect().left));
        const right = Math.max(...pair.map((el) => el.getBoundingClientRect().right));
        castEl.scrollLeft += (left + right) / 2 - (frame.left + frame.width / 2);
      }
    }
    sky.classList.toggle("talking", Boolean(parts.bubble));
    const lively = live.painted && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speak = () => {
      if (live.bubbleKey !== bubbleKey) return;
      sky.innerHTML = `<p class="bubble" data-full="${quote(parts.bubble)}"><span class="typed"></span></p>`;
      playBubble(app, lively);
    };
    sky.innerHTML = "";
    live.parcelTo = "";
    if (!parts.bubble) {
      drawLink(app);
    } else if (lively && talkLeft > 0) {
      drawLink(app);
      live.parcelTo = parts.listener;
      sendParcel(app, parts.parcel, (landed, replaced) => {
        if (replaced) return;
        live.parcelTo = "";
        speak();
        if (!landed) return;
        if (parts.listener === "Claude" && typing.phase === "typing") typing.lookUp = true;
        else hop(app, parts.listener);
      });
    } else {
      speak();
    }
  } else if (castChanged || restChanged || !live.painted) {
    placeStage();
  }
  live.painted = true;
  if (parts.kanban !== live.kanban) {
    if (boardBusy()) {
      live.kanbanWaiting = true;
      flushSoon();
    } else {
      const scroller = app.querySelector(".kanban");
      const before = captureKanban(app);
      const left = scroller.scrollLeft;
      scroller.innerHTML = parts.kanban;
      scroller.scrollLeft = left;
      live.kanban = parts.kanban;
      live.kanbanWaiting = false;
      flipKanban(before, app);
    }
  }
}
function bindMenu() {
  const menu = document.querySelector('#stage-app [aria-label="Men\xFA"]');
  if (menu) menu.onclick = () => window.hermes ? window.hermes.toggleDrawer() : openPush();
  const tabButtons = document.querySelectorAll("#stage-app .tabs button");
  if (tabButtons[0]) tabButtons[0].onclick = () => {
    document.body.dataset.view = "stage";
    document.querySelector("#stage-app")?.scrollTo({ top: 0, behavior: "smooth" });
    if (!DEMO) window.hermes?.openPulse();
  };
  if (tabButtons[1]) tabButtons[1].onclick = () => showChat();
  if (tabButtons[2]) tabButtons[2].onclick = () => {
    document.body.dataset.view = "stage";
    document.querySelector("#stage-app .kanban-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
}
const FIELD_MAX = 154;
const DAY_NAMES = ["domingo", "lunes", "martes", "mi\xE9rcoles", "jueves", "viernes", "s\xE1bado"];
function dayWord(date, today = /* @__PURE__ */ new Date()) {
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const gap = Math.round((start(today) - start(date)) / 864e5);
  if (gap === 0) return "Hoy";
  if (gap === 1) return "Ayer";
  if (gap > 1 && gap < 7) return DAY_NAMES[date.getDay()].replace(/^./, (letter) => letter.toUpperCase());
  return date.toLocaleDateString("es", { day: "numeric", month: "long", ...date.getFullYear() === today.getFullYear() ? {} : { year: "numeric" } });
}
const timeWord = (date) => date.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" });
function senderOf(message) {
  if (message.author === "owner") return { key: `owner>${message.agent || ""}`, mine: true };
  if (message.author === "claude") {
    const duet = message.agent === "Duet";
    return { key: duet ? "duet" : "claude", name: duet ? "Duet" : "Claude", face: claude(false).replace('width="72" height="48"', 'width="27" height="18"') };
  }
  if (message.author === "dot") {
    const who = Object.keys(botKinds).find((key) => botKinds[key] === "dot") || "dot";
    return { key: "dot", name: who.charAt(0).toUpperCase() + who.slice(1), face: dotAvatar(28, false, "still") };
  }
  const name = message.agent ? labelOf(message.agent) : "Elon Bot";
  const full = message.agent || "Elon Bot";
  return { key: `grok>${name}`, name, face: avatarFor(full, 28, false, "still") || ball(28, message.agent ? inkOf(full) : "#f5f5f5", false) };
}
function filesHTML(message) {
  return (message.attachments || []).map((file) => /^image\/(png|jpeg|webp|gif)$/.test(file.mime || "") ? `<a class="shot" href="${quote(file.url)}" target="_blank" rel="noopener" data-mime="${quote(file.mime)}" data-name="${quote(file.name)}"><img src="${quote(file.url)}" alt="${quote(file.name)}" loading="lazy" /></a>` : /^video\//.test(file.mime || "") ? `<video class="clip" src="${quote(file.url)}" controls playsinline preload="metadata" aria-label="${quote(file.name)}"></video>` : `<a class="doc${/^text\/html/.test(file.mime || "") ? " page" : ""}" href="${quote(file.url)}" target="_blank" rel="noopener" data-mime="${quote(file.mime)}" data-name="${quote(file.name)}"><i aria-hidden="true">${/^text\/html/.test(file.mime || "") ? "\u25B6" : "\u25A4"}</i><span>${escapeHtml(file.name)}</span>${/^text\/html/.test(file.mime || "") ? "<em>Probar</em>" : ""}</a>`).join("");
}
function dotLastRead() {
  const row = (lastSnapshot?.actors || []).find((actor2) => botKinds[shortWho(actor2.sub_agent || actor2.actor).toLowerCase()] === "dot");
  const at = row ? Date.parse(row.last_seen_at) : NaN;
  return Number.isNaN(at) ? 0 : at;
}
function lastReadWord() {
  const at = dotLastRead();
  if (!at) return "Todav\xEDa no ha le\xEDdo Hermes";
  const date = new Date(at);
  const day = dayWord(date);
  return `\xDAltima lectura: ${/^(Hoy|Ayer)$/.test(day) ? day.toLowerCase() : `el ${day.toLowerCase()}`}, ${timeWord(date)}`;
}
function paintPeerSub() {
  const under = document.querySelector(".chat-screen .peer-sub");
  if (!under) return;
  const now = chatTarget();
  under.textContent = botKinds[shortWho(now.to).toLowerCase()] === "dot" ? lastReadWord() : now.hint;
}
const GROUP_GAP_MS = 5 * 6e4;
const chatQuotables = {};
let chatReply = null;
function paintChatReply(root) {
  root.querySelector(".chat-replying")?.remove();
  const input = root.querySelector(".pill-input");
  if (!chatReply || !input) return;
  const bar = document.createElement("div");
  bar.className = "hv-replying chat-replying";
  bar.innerHTML = `${window.hermes?.replyIcon || ""}<span><b>Respondiendo a ${escapeHtml(chatReply.author)}</b><span>${escapeHtml(chatReply.text)}</span></span><button type="button" aria-label="No responder a esa burbuja">\xD7</button>`;
  bar.querySelector("button").addEventListener("click", () => {
    chatReply = null;
    bar.remove();
    root.querySelector("textarea.field")?.focus();
  });
  input.parentElement.insertBefore(bar, input);
}
function replyInChat(ref) {
  const picked2 = chatQuotables[ref];
  if (!picked2) return;
  const draft = document.querySelector(".chat-screen textarea.field")?.value || "";
  chatReply = picked2;
  const target = chatTargets().find((item) => normName(item.label) === normName(picked2.author) || normName(item.to) === normName(picked2.author));
  if (target) localStorage.setItem(TO_KEY, target.to);
  showChat();
  const area = document.querySelector(".chat-screen textarea.field");
  if (area) {
    area.value = draft;
    area.dispatchEvent(new Event("input"));
    area.focus();
  }
}
function wakeWord(message, answered) {
  const wake = message?.wake;
  if (!wake) return "";
  if (wake.state === "seen") return "Le\xEDdo";
  if (answered) return "";
  const who = labelOf(message.agent || "Elon Bot");
  if (wake.state === "sent") return `${labelOf(wake.by)} est\xE1 abriendo a ${who}\u2026`;
  return wake.state === "failed" ? `${labelOf(wake.by)} no pudo abrir a ${who}` : `${labelOf(wake.by)} no abri\xF3 a ${who} a tiempo`;
}
async function answerInChat(ref, text) {
  const asked = chatQuotables[ref];
  if (!asked || DEMO) return;
  const draft = document.querySelector(".chat-screen textarea.field")?.value || "";
  const target = chatTargets().find((item) => normName(item.label) === normName(asked.author) || normName(item.to) === normName(asked.author));
  let problem = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, to: (target || chatTarget()).to, attachment_ids: [], quote: asked })
    });
    if (!response.ok) problem = (await response.json().catch(() => null))?.error || "No se pudo enviar. Prob\xE1 de nuevo.";
  } catch (error) {
    problem = error.message || "No se pudo enviar. Prob\xE1 de nuevo.";
  }
  await pullBoard().catch(() => void 0);
  showChat();
  const area = document.querySelector(".chat-screen textarea.field");
  if (area && draft) {
    area.value = draft;
    area.dispatchEvent(new Event("input"));
  }
  if (problem) chatNote(problem);
}
function threadHTML(messages, paintedId) {
  let html = "";
  let day = "";
  let open = null;
  const dotRead = dotLastRead();
  const close = () => {
    if (!open) return;
    const word = open.wake ? wakeWord(open.wake, messages.some((row) => row.id > open.wake.id && row.author !== "owner" && normName(senderOf(row).name) === normName(labelOf(open.wake.agent)))) : "";
    const seen = open.wake ? word ? ` \xB7 ${escapeHtml(word)}` : "" : open.toDot ? dotRead >= open.last.getTime() ? " \xB7 Le\xEDdo" : " \xB7 Sin leer" : "";
    html += `<span class="meta">${open.mine && open.to ? `Para ${escapeHtml(open.to)} \xB7 ` : ""}${timeWord(open.last)}${seen}</span></div></div>`;
    open = null;
  };
  messages.forEach((message) => {
    const at = new Date(message.created_at);
    const who = senderOf(message);
    const today = dayWord(at);
    if (today !== day) {
      close();
      day = today;
      html += `<p class="day"><span>${today}</span></p>`;
    }
    if (!open || open.key !== who.key || at - open.last > GROUP_GAP_MS) {
      close();
      open = {
        key: who.key,
        mine: Boolean(who.mine),
        to: who.mine && message.agent ? labelOf(message.agent) : "",
        toDot: Boolean(who.mine && message.agent && botKinds[shortWho(message.agent).toLowerCase()] === "dot")
      };
      html += who.mine ? '<div class="grp mine"><div class="stack">' : `<div class="grp"><span class="ava${who.key === "duet" || who.key === "claude" ? " ava-claude" : ""}" title="${quote(who.name)}">${who.face}</span><div class="stack"><span class="who-name">${escapeHtml(who.name)}</span>`;
    }
    open.last = at;
    open.wake = who.mine && message.wake ? message : null;
    const text = escapeHtml(message.text || "");
    const fresh = paintedId != null && Number(message.id || 0) > paintedId ? " new" : "";
    const quoted = message.quote?.text ? `<span class="bub-quote"><b>${escapeHtml(message.quote.author || "")}</b><span>${escapeHtml(message.quote.text)}</span></span>` : "";
    let reply = "";
    let ref = "";
    if (!who.mine) {
      ref = `m${message.id}`;
      chatQuotables[ref] = { author: who.name, text: message.text || "Archivo adjunto", ref };
      reply = `<button type="button" class="bub-reply" data-reply="${ref}" aria-label="Responder a ${quote(who.name)}">${window.hermes?.replyIcon || ""}</button>`;
    }
    html += `<div class="bub${fresh}${text || quoted ? "" : " only-files"}"${ref ? ` data-ref="${ref}"` : ""}>${quoted}${text ? `<span class="said-text">${text}</span>` : ""}${filesHTML(message)}${reply}</div>`;
    if (!who.mine && message.choices?.length && window.hermes?.choicesHTML) {
      const mine = messages.filter((row) => row.author === "owner" && row.id > message.id);
      html += window.hermes.choicesHTML(ref, message.choices, window.hermes.pickedIn(mine, ref));
    }
  });
  close();
  return html;
}
function fitChatToKeyboard() {
  const box = document.querySelector(".chat-screen .chat");
  const view2 = window.visualViewport;
  if (!box || !view2) return;
  const covered = window.innerHeight - view2.height > 80;
  box.style.height = covered ? `${view2.height}px` : "";
  box.style.top = covered ? `${view2.offsetTop}px` : "";
  box.style.bottom = covered ? "auto" : "";
  if (covered) {
    window.scrollTo(0, 0);
    const thread = box.querySelector(".chat-body.thread");
    if (thread) thread.scrollTop = thread.scrollHeight;
  }
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fitChatToKeyboard);
  window.visualViewport.addEventListener("scroll", fitChatToKeyboard);
}
function showChat() {
  const messages = lastSnapshot?.chat || [];
  const root = document.querySelector(".chat-screen");
  root.innerHTML = chat(messages.length === 0);
  if (messages.length) {
    const log = root.querySelector(".log");
    log.innerHTML = threadHTML(messages, live.chatPainted);
    live.chatPainted = Math.max(live.chatPainted || 0, ...messages.map((message) => Number(message.id || 0)));
  }
  const field = root.querySelector(".field");
  const send = root.querySelector(".send");
  if (field && field.tagName !== "TEXTAREA") {
    const area = document.createElement("textarea");
    area.className = "field";
    area.rows = 1;
    area.maxLength = 4e3;
    field.replaceWith(area);
    mountTargets(root, area);
    const thread = root.querySelector(".chat-body.thread");
    const fit = () => {
      const atEnd = thread ? thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48 : false;
      area.style.height = "auto";
      const full = area.scrollHeight;
      if (!full) {
        area.style.height = "";
        return;
      }
      area.style.height = `${Math.min(full, FIELD_MAX)}px`;
      area.style.overflowY = full > FIELD_MAX ? "auto" : "hidden";
      if (atEnd) thread.scrollTop = thread.scrollHeight;
    };
    const sync = () => {
      send.classList.toggle("ready", area.value.trim().length > 0 || picked.length > 0);
      fit();
    };
    mountFiles(root, sync);
    area.addEventListener("input", sync);
    send.addEventListener("click", () => submitChat(area));
    area.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
        event.preventDefault();
        submitChat(area);
      }
    });
  }
  paintChatReply(root);
  window.hermes?.bindReplies(root.querySelector(".log"), replyInChat);
  window.hermes?.bindChoices(root, answerInChat, replyInChat);
  markChatSeen(messages);
  live.chatMark = chatMark(messages);
  live.chatRead = dotLastRead();
  root.querySelector('[aria-label="Cerrar"]').onclick = () => {
    document.body.dataset.view = "stage";
    if (lastSnapshot) renderLive(lastSnapshot);
    placeStage();
  };
  document.body.dataset.view = "chat";
  const body = root.querySelector(".chat-body.thread");
  if (body) body.scrollTop = body.scrollHeight;
}
const TO_KEY = "talk-ai-chat-to";
function chatTargets() {
  const dotKey = Object.keys(botKinds).find((key) => botKinds[key] === "dot");
  const list = [];
  const opener = window.hermesDe?.waker ? `Lo abre ${labelOf(window.hermesDe.waker)} al momento` : "";
  (window.hermesDe?.chat || []).forEach((row) => {
    if (row.to !== "dot") {
      list.push({ to: row.to, label: labelOf(row.to), hint: row.hint });
      return;
    }
    if (!dotKey) return;
    const label = dotKey.charAt(0).toUpperCase() + dotKey.slice(1);
    list.push({ to: label, label, hint: row.hint });
  });
  if (!list.length) list.push({ to: "Claude", label: "Claude", hint: "La cabeza del equipo" });
  Object.keys(botKits).filter((key) => botKits[key] && botNames[key]).forEach((key) => {
    const how = opener || "Lo lee cuando se lo ped\xEDs en su chat";
    const placed = list.find((row) => row.to === botNames[key]);
    if (placed) placed.hint = `${placed.hint} \xB7 ${how}`;
    else list.push({ to: botNames[key], label: labelOf(botNames[key]), hint: how });
  });
  Object.keys(botKinds).filter((key) => ["codex", "claude", "gemini"].includes(botKinds[key]) && botNames[key] && !botKits[key]).forEach((key) => list.push({ to: botNames[key], label: labelOf(botNames[key]), hint: opener || "Lo despierta tu Mac al momento" }));
  return list;
}
function chatTarget() {
  const list = chatTargets();
  const saved = localStorage.getItem(TO_KEY);
  return list.find((item) => item.to === saved) || list.find((item) => item.to === "Elon Bot") || list[0];
}
function mountTargets(root, area) {
  const form = root.querySelector(".composer");
  const input = root.querySelector(".pill-input");
  if (!form || !input) return;
  const row = document.createElement("div");
  row.className = "to-row";
  row.setAttribute("role", "radiogroup");
  row.setAttribute("aria-label", "Para");
  const hint = document.createElement("p");
  hint.className = "to-hint";
  const paint = () => {
    const now = chatTarget();
    row.innerHTML = `<span class="to-label">Para</span>${chatTargets().map((item) => `<button type="button" role="radio" aria-checked="${item.to === now.to}" class="${item.to === now.to ? "on" : ""}" data-to="${quote(item.to)}">${escapeHtml(item.label)}</button>`).join("")}`;
    row.querySelectorAll("button").forEach((button) => {
      button.addEventListener("click", () => {
        localStorage.setItem(TO_KEY, button.dataset.to);
        paint();
        area.focus();
      });
    });
    const chosen = row.querySelector(".on");
    if (chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
    hint.textContent = "";
    hint.hidden = true;
    area.placeholder = `Mensaje para ${now.label}`;
    const name = root.querySelector(".peer-name");
    const under = root.querySelector(".peer-sub");
    const face = root.querySelector(".peer-face");
    if (name) name.textContent = now.label;
    paintPeerSub();
    if (face) {
      face.innerHTML = now.to === "Claude" || now.to === "Duet" ? claude(false).replace('width="72" height="48"', 'width="33" height="22"') : avatarFor(now.to, 32, false, "still") || ball(32, now.to === "Elon Bot" ? "#f5f5f5" : inkOf(now.to), false);
    }
  };
  form.insertBefore(row, input);
  form.insertBefore(hint, input);
  paint();
}
const picked = [];
const sending = { busy: false };
const FILE_MAX = 43e5;
const FILES_MAX = 6;
const sizeWord = (bytes) => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
function chatNote(text) {
  const hint = document.querySelector(".chat-screen .to-hint");
  if (!hint) return;
  hint.textContent = text || "";
  hint.hidden = !hint.textContent;
}
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    img.src = url;
  });
}
async function shrinkImage(file) {
  const img = await loadImage(file);
  const longest = Math.max(img.naturalWidth, img.naturalHeight) || 1;
  for (const [side, quality] of [[4032, 0.92], [3200, 0.9], [2560, 0.88], [2048, 0.85], [1600, 0.82], [1280, 0.8]]) {
    const scale = Math.min(1, side / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= FILE_MAX) return blob;
  }
  throw new Error("image");
}
async function prepareFile(file) {
  const name = file.name || "archivo";
  const type = String(file.type || "").toLowerCase();
  const isImage = type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(name);
  const plain = /^image\/(jpeg|png|webp|gif)$/.test(type);
  if (isImage && !(plain && file.size <= FILE_MAX)) {
    try {
      const blob = await shrinkImage(file);
      return { name: name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", blob, image: true };
    } catch {
      throw new Error(`No pude leer la imagen \xAB${name}\xBB. Prob\xE1 con JPG o PNG.`);
    }
  }
  if (file.size > FILE_MAX) {
    throw new Error(`\xAB${name}\xBB pesa ${sizeWord(file.size)}. Por ahora caben archivos y videos de hasta 4 MB; las fotos se ajustan solas.`);
  }
  return { name, blob: file, image: isImage };
}
function mountFiles(root, sync) {
  const form = root.querySelector(".composer");
  const input = root.querySelector(".pill-input");
  const plus = root.querySelector(".plus");
  if (!form || !input || !plus) return;
  const chooser = document.createElement("input");
  chooser.type = "file";
  chooser.multiple = true;
  chooser.hidden = true;
  chooser.setAttribute("aria-label", "Elegir fotos, videos o archivos");
  const tray = document.createElement("div");
  tray.className = "file-tray";
  const paint = () => {
    tray.hidden = picked.length === 0;
    tray.innerHTML = picked.map((item, index) => `<span class="file-chip">${item.image ? `<img src="${quote(item.preview)}" alt="" />` : '<i aria-hidden="true">\u25A4</i>'}<span class="file-name">${escapeHtml(item.name)}</span><span class="file-size">${sizeWord(item.blob.size)}</span><button type="button" data-drop="${index}" aria-label="Quitar ${quote(item.name)}">\xD7</button></span>`).join("");
    tray.querySelectorAll("[data-drop]").forEach((button) => {
      button.addEventListener("click", () => {
        const [gone] = picked.splice(Number(button.dataset.drop), 1);
        if (gone?.preview) URL.revokeObjectURL(gone.preview);
        paint();
      });
    });
    sync();
  };
  plus.addEventListener("click", () => {
    if (!sending.busy) chooser.click();
  });
  chooser.addEventListener("change", async () => {
    const files = [...chooser.files];
    chooser.value = "";
    chatNote("");
    for (const file of files) {
      if (picked.length >= FILES_MAX) {
        chatNote(`Van hasta ${FILES_MAX} archivos por mensaje.`);
        break;
      }
      try {
        const ready = await prepareFile(file);
        picked.push({ ...ready, preview: ready.image ? URL.createObjectURL(ready.blob) : "" });
      } catch (error) {
        chatNote(error.message);
      }
      paint();
    }
  });
  form.insertBefore(tray, input);
  form.appendChild(chooser);
  paint();
}
async function uploadOne(item) {
  const response = await fetch(`/api/chat/upload?name=${encodeURIComponent(item.name)}`, {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: item.blob
  });
  const saved = await response.json().catch(() => null);
  if (!response.ok || !saved?.file_id) throw new Error(saved?.error || `No se pudo subir \xAB${item.name}\xBB. Prob\xE1 de nuevo.`);
  return saved.file_id;
}
async function uploadPicked() {
  const ids = [];
  for (let index = 0; index < picked.length; index += 1) {
    const item = picked[index];
    chatNote(picked.length > 1 ? `Subiendo ${index + 1} de ${picked.length}\u2026` : "Subiendo\u2026");
    ids.push(await uploadOne(item));
  }
  return ids;
}
async function submitChat(area) {
  const text = area.value.trim();
  if (!text && picked.length === 0 || DEMO || sending.busy) return;
  sending.busy = true;
  const sendButton = document.querySelector(".chat-screen .send");
  sendButton?.classList.remove("ready");
  const thread = document.querySelector(".chat-screen .chat-body.thread");
  const log = document.querySelector(".chat-screen .log");
  let ghost = null;
  if (log && text) {
    ghost = document.createElement("div");
    ghost.className = "grp mine pending";
    const quoted = chatReply ? `<span class="bub-quote"><b>${escapeHtml(chatReply.author)}</b><span>${escapeHtml(chatReply.text)}</span></span>` : "";
    ghost.innerHTML = `<div class="stack"><div class="bub new">${quoted}<span class="said-text">${escapeHtml(text)}</span></div><span class="meta">Enviando\u2026</span></div>`;
    document.querySelector(".chat-screen .chat-replying")?.remove();
    log.appendChild(ghost);
    thread.scrollTop = thread.scrollHeight;
    area.value = "";
    area.dispatchEvent(new Event("input"));
    sendButton?.classList.remove("ready");
  }
  const giveBack = () => {
    ghost?.remove();
    if (text && !area.value) {
      area.value = text;
      area.dispatchEvent(new Event("input"));
    }
  };
  let response;
  try {
    const ids = await uploadPicked();
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, to: chatTarget().to, attachment_ids: ids, quote: chatReply })
    });
  } catch (error) {
    sending.busy = false;
    giveBack();
    sendButton?.classList.add("ready");
    chatNote(error.message || "No se pudo enviar. Prob\xE1 de nuevo.");
    return;
  }
  sending.busy = false;
  if (response.ok) {
    picked.splice(0).forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    chatReply = null;
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    giveBack();
    sendButton?.classList.add("ready");
    chatNote(problem?.error || "No se pudo enviar. Prob\xE1 de nuevo.");
    return;
  }
  area.value = "";
  await pullBoard();
  showChat();
}
function chatMark(messages) {
  const last = messages[messages.length - 1];
  return `${messages.length}|${last ? last.id : 0}|${messages.map((message) => message.wake?.state || "").join("")}`;
}
const net = { lastOk: 0, fails: 0, stream: false, streamAt: 0, rev: "", fullAt: 0, busy: false };
function paintLivePill() {
  const pill = document.querySelector("#stage-app .live-pill");
  if (!pill) return;
  const age = performance.now() - net.lastOk;
  let state = "wait";
  if (navigator.onLine === false || net.fails >= 4) state = "off";
  else if (net.lastOk && age < 8e3) state = "on";
  const word = state === "on" ? "Activo" : state === "wait" ? "Conectando" : "Sin conexi\xF3n";
  if (pill.dataset.live !== state || pill.querySelector(".live-word").textContent !== word) {
    pill.dataset.live = state;
    pill.querySelector(".live-word").textContent = word;
  }
}
const MY_VERSION = (document.querySelector('script[src*="/dashboard.js"]')?.getAttribute("src") || "").split("v=")[1] || "";
const update = { target: "", seen: 0 };
function safeToReload() {
  const draft = document.querySelector(".chat-screen textarea.field");
  if (draft && draft.value.trim()) return false;
  if ([...document.querySelectorAll(".business-screen textarea")].some((area) => area.value.trim())) return false;
  if (document.querySelector(".business-screen .file-chip")) return false;
  if (picked.length > 0 || sending.busy) return false;
  if (document.querySelector("#push-dialog")?.open || document.querySelector("#faceid-dialog")?.open) return false;
  return !boardBusy();
}
function checkVersion(serverVersion) {
  if (DEMO || !serverVersion || !MY_VERSION || serverVersion === MY_VERSION) {
    update.target = "";
    update.seen = 0;
    return;
  }
  if (update.target !== serverVersion) {
    update.target = serverVersion;
    update.seen = 1;
    return;
  }
  update.seen += 1;
  let tried = "";
  try {
    tried = sessionStorage.getItem("talk-ai-reloaded-for") || "";
  } catch {
    tried = "";
  }
  if (tried === serverVersion || !safeToReload()) return;
  try {
    sessionStorage.setItem("talk-ai-reloaded-for", serverVersion);
    sessionStorage.setItem("talk-ai-resume", JSON.stringify({
      view: document.body.dataset.view,
      left: document.querySelector("#stage-app .kanban")?.scrollLeft || 0,
      top: document.querySelector("#stage-app")?.scrollTop || 0
    }));
  } catch {
  }
  location.reload();
}
function resumeAfterReload() {
  try {
    const saved = JSON.parse(sessionStorage.getItem("talk-ai-resume") || "null");
    sessionStorage.removeItem("talk-ai-resume");
    if (!saved) return false;
    const scroller = document.querySelector("#stage-app .kanban");
    if (scroller && saved.left) scroller.scrollLeft = saved.left;
    const app = document.querySelector("#stage-app");
    if (app && saved.top) app.scrollTop = saved.top;
    if (saved.view === "chat") showChat();
    return true;
  } catch {
    return false;
  }
}
function acceptSnapshot(snapshot) {
  lastSnapshot = snapshot;
  if (snapshot.bots) rememberBots(snapshot.bots);
  net.lastOk = performance.now();
  net.fails = 0;
  checkVersion(snapshot.panel);
  if (document.body.dataset.view === "chat") {
    const draft = document.querySelector(".chat-screen textarea.field");
    const changed = chatMark(snapshot.chat || []) !== live.chatMark || dotLastRead() !== live.chatRead;
    if (changed && !(draft && draft.value.trim()) && picked.length === 0 && !sending.busy) showChat();
    else paintPeerSub();
  } else {
    renderLive(snapshot);
  }
  paintLivePill();
  syncTyping();
  window.hermes?.onSnapshot(snapshot);
}
async function pullBoard() {
  const whole = !net.rev || !lastSnapshot || performance.now() - net.fullAt > 2e4;
  const response = await fetch(whole ? "/api/board" : `/api/board?rev=${encodeURIComponent(net.rev)}`, {
    cache: "no-store",
    // A phone that slept may leave a request hanging for good, and nothing new would show until he reopened Hermes.
    signal: AbortSignal.timeout?.(15e3)
  });
  if (response.status === 401) {
    const why = await response.json().catch(() => ({}));
    if (why.error === "faceid_required" && window.TalkFaceId) {
      window.TalkFaceId.lock();
      throw new Error("auth");
    }
    let last = 0;
    try {
      last = Number(sessionStorage.getItem("talk-ai-door") || 0);
    } catch {
      last = 0;
    }
    if (Date.now() - last > 6e4) {
      try {
        sessionStorage.setItem("talk-ai-door", String(Date.now()));
      } catch {
      }
      location.reload();
    }
    throw new Error("auth");
  }
  if (!response.ok) throw new Error("board");
  const data = await response.json();
  if (data.unchanged && lastSnapshot) {
    acceptSnapshot({ ...lastSnapshot, now: data.now, panel: data.panel });
    return;
  }
  net.rev = data.rev || "";
  net.fullAt = performance.now();
  acceptSnapshot(data);
}
function listen() {
  if (!("EventSource" in window)) return;
  const source = new EventSource("/events");
  source.onopen = () => {
    net.stream = true;
  };
  source.onmessage = (event) => {
    net.streamAt = performance.now();
    try {
      acceptSnapshot(JSON.parse(event.data));
    } catch {
    }
  };
  source.onerror = () => {
    net.stream = false;
    source.close();
  };
}
function startPolling() {
  const tick = () => {
    if (document.hidden || net.busy || window.TalkFaceId?.locked()) return;
    if (net.stream && performance.now() - net.streamAt < 2500) return;
    net.busy = true;
    pullBoard().catch(() => {
      net.fails += 1;
      paintLivePill();
    }).finally(() => {
      net.busy = false;
    });
  };
  window.setInterval(tick, 1e3);
  window.addEventListener("pageshow", tick);
  window.addEventListener("focus", tick);
  window.addEventListener("hermes-unlocked", tick);
  window.setInterval(paintLivePill, 1e3);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  window.addEventListener("online", () => {
    net.fails = 0;
    tick();
  });
  window.addEventListener("offline", paintLivePill);
}
const typing = { busy: false, timer: 0, working: false, phase: "off", lookUp: false, heard: null };
const TYPE_CYCLE = ["F19", "F21", "F22"];
function claudeWorking() {
  return (lastSnapshot?.actors || []).some((row) => normName(row.actor) === "claude" && !row.sub_agent && row.presence === "working");
}
function claudePose(pose) {
  const slot = document.querySelector('#stage-app [data-name="Claude"]:not(.asleep) .sprite');
  if (slot) slot.innerHTML = pose === "front" ? claudeFront() : FRAMES[pose] ? paintFrame(pose) : profileSvg(pose);
}
function playPoses(frames, done) {
  let index = 0;
  const step = () => {
    if (index >= frames.length) {
      done();
      return;
    }
    const [pose, ms] = frames[index];
    index += 1;
    if (pose !== "hold") claudePose(pose);
    typing.timer = setTimeout(step, ms);
  };
  step();
}
function startWorking() {
  if (typing.phase !== "off") return;
  const rand = rng(Math.floor(Math.random() * 1e9));
  typing.phase = "intro";
  typing.busy = true;
  playPoses(
    [["F0", 80], [rand() < 0.5 ? "F3" : "F4", 130], ["F9", 150], ["F11", 160], ["F13", 140], ["F14", 110], ["F16", 120], ["F18", 140]],
    () => {
      typing.phase = "typing";
      typeStep(rand, 0);
    }
  );
}
function typeStep(rand, step) {
  if (!typing.working) {
    typing.phase = "outro";
    playPoses([["F42", 150], ["F43", 140], ["F44", 130], ["front", 0]], () => {
      typing.phase = "off";
      typing.busy = false;
      if (lastSnapshot && document.body.dataset.view !== "chat") renderLive(lastSnapshot);
      if (typing.working) typing.timer = setTimeout(startWorking, 600);
    });
    return;
  }
  if (typing.lookUp) {
    typing.lookUp = false;
    claudePose("F18");
    typing.timer = setTimeout(() => typeStep(rand, step), 1100 + rand() * 600);
    return;
  }
  const roll = rand();
  const pause = roll < 0.07 ? 800 + rand() * 1e3 : roll < 0.27 ? 160 + rand() * 440 : 0;
  if (pause) {
    typing.timer = setTimeout(() => typeStep(rand, step), pause);
    return;
  }
  claudePose(TYPE_CYCLE[step % TYPE_CYCLE.length]);
  typing.timer = setTimeout(() => typeStep(rand, step + 1), 70 + rand() * 160);
}
function lastToClaude(snapshot) {
  const says = saysOf(snapshot, parentsOf(snapshot)).filter((say) => normName(say.to) === "claude" && normName(say.from) !== "claude");
  const last = says[says.length - 1];
  return last ? `${last.at}|${normName(last.from)}` : "";
}
function syncTyping() {
  if (DEMO || matchMedia("(prefers-reduced-motion: reduce)").matches || !lastSnapshot) return;
  const heard = lastToClaude(lastSnapshot);
  if (typing.heard !== null && heard && heard !== typing.heard && typing.phase === "typing" && live.parcelTo !== "Claude") typing.lookUp = true;
  typing.heard = heard;
  const working = claudeWorking();
  if (working === typing.working) return;
  typing.working = working;
  if (working && typing.phase === "off") typing.timer = setTimeout(startWorking, 600);
}
function urlBase64ToUint8Array(value) {
  const padded = `${value}${"=".repeat((4 - value.length % 4) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from([...raw].map((ch) => ch.charCodeAt(0)));
}
const pushDialog = document.querySelector("#push-dialog");
const pushButton = document.querySelector("#push-btn");
const pushTitle = document.querySelector("#push-title");
const pushText = document.querySelector("#push-text");
const pushNote = document.querySelector("#push-note");
const pushClose = document.querySelector("#push-close");
function paintPush(state, detail) {
  if (!pushDialog) return;
  const copy = {
    ask: ["Avisos", "Recib\xED un aviso en este dispositivo cuando un agente termina una tarea, cuando queda lista o cuando te escriben en el chat.", "Ahora no"],
    on: ["Avisos activos", "Este dispositivo ya recibe los avisos de Hermes. Mand\xE1 uno de prueba para comprobarlo.", "Cerrar"],
    home: ["Avisos", "En iPhone los avisos solo funcionan con Hermes en la pantalla de inicio. Toc\xE1 Compartir, eleg\xED \xABAgregar a inicio\xBB y abr\xED Hermes desde ah\xED para activarlos.", "Entendido"],
    none: ["Avisos", "Este navegador no puede mostrar avisos.", "Cerrar"]
  }[state] || ["Avisos", "", "Cerrar"];
  pushDialog.dataset.state = state;
  pushTitle.textContent = copy[0];
  pushText.textContent = copy[1];
  pushClose.textContent = copy[2];
  pushButton.hidden = state !== "ask" && state !== "on";
  pushButton.disabled = false;
  pushButton.dataset.mode = state === "on" ? "test" : "enable";
  pushButton.textContent = state === "on" ? "Enviar aviso de prueba" : "Activar avisos";
  pushNote.hidden = !detail;
  pushNote.textContent = detail || "";
}
function pushState() {
  const granted = "Notification" in window && Notification.permission === "granted";
  if (granted && localStorage.getItem("talk-ai-push") === "1") return "on";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    return apple && !standalone ? "home" : "none";
  }
  return "ask";
}
function openPush() {
  if (!pushDialog) return;
  paintPush(pushState());
  if (!pushDialog.open) pushDialog.showModal();
}
pushDialog?.addEventListener("click", (event) => {
  if (event.target === pushDialog) pushDialog.close();
});
pushButton?.addEventListener("click", async () => {
  if (pushButton.dataset.mode === "test") {
    pushButton.disabled = true;
    pushButton.textContent = "Enviando\u2026";
    try {
      const result = await fetch("/api/push/test", { method: "POST" }).then((response) => response.json());
      if (!result.configured) paintPush("on", "Los avisos todav\xEDa no est\xE1n configurados en el servidor.");
      else if (!result.devices) {
        localStorage.removeItem("talk-ai-push");
        paintPush("ask", "El servidor no tiene registrado este dispositivo. Activ\xE1 los avisos de nuevo.");
      } else if (!result.sent) paintPush("on", "El servidor intent\xF3 enviarlo y el servicio de avisos lo rechaz\xF3. Activ\xE1 los avisos de nuevo.");
      else paintPush("on", "Aviso enviado. Si no aparece en unos segundos, revis\xE1 que las notificaciones de Hermes est\xE9n permitidas en los ajustes del dispositivo.");
    } catch {
      paintPush("on", "No se pudo enviar el aviso de prueba. Prob\xE1 de nuevo.");
    }
    return;
  }
  const fail = (text) => paintPush("ask", text);
  pushButton.disabled = true;
  pushButton.textContent = "Activando\u2026";
  try {
    const ready = await fetch("/api/push/vapid").then((response) => response.json());
    if (!ready.publicKey) {
      fail("Los avisos todav\xEDa no est\xE1n configurados en el servidor.");
      return;
    }
    const registration = await navigator.serviceWorker.register("/sw.js");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      fail("El permiso de avisos est\xE1 bloqueado. Activalo para este sitio en los ajustes del navegador.");
      return;
    }
    const old = await registration.pushManager.getSubscription();
    const oldKey = old?.options?.applicationServerKey ? btoa(String.fromCharCode(...new Uint8Array(old.options.applicationServerKey))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";
    if (old && oldKey !== ready.publicKey) await old.unsubscribe();
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(ready.publicKey) });
    const saved = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(subscription) });
    if (!saved.ok) {
      fail("No se pudo guardar el aviso en el servidor. Prob\xE1 de nuevo.");
      return;
    }
    localStorage.setItem("talk-ai-push", "1");
    paintPush("on");
  } catch {
    fail("No se pudieron activar los avisos. Prob\xE1 de nuevo.");
  }
});
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => void 0);
const faceDialog = document.querySelector("#faceid-dialog");
const faceButton = document.querySelector("#faceid-btn");
const faceText = document.querySelector("#faceid-text");
const faceNote = document.querySelector("#faceid-note");
const faceClose = document.querySelector("#faceid-close");
const FACE_LATER = "talk-ai-faceid-later";
function paintFace(state, detail) {
  if (!faceDialog) return;
  const copy = {
    ask: ["Proteg\xE9 Hermes con Face ID: aunque alguien consiga tu enlace, sin tu cara no entra. Te lo pide cada vez que entr\xE1s.", "Ahora no"],
    on: ["Face ID qued\xF3 activado. Hermes te lo va a pedir cada vez que lo abras, y al volver despu\xE9s de 5 minutos.", "Listo"]
  }[state];
  faceDialog.dataset.state = state;
  faceText.textContent = copy[0];
  faceClose.textContent = copy[1];
  faceButton.hidden = state !== "ask";
  faceButton.disabled = false;
  faceButton.textContent = "Activar Face ID";
  faceNote.hidden = !detail;
  faceNote.textContent = detail || "";
}
async function offerFaceId() {
  if (DEMO || !faceDialog || !window.TalkFaceId || !window.TalkFaceId.supported() || window.hermesDe && !window.hermesDe.owner) return;
  let later = 0;
  try {
    later = Number(localStorage.getItem(FACE_LATER) || 0);
  } catch {
    later = 0;
  }
  if (Date.now() - later < 20 * 36e5) return;
  const status = await window.TalkFaceId.status().catch(() => null);
  if (!status || status.on || document.querySelector("dialog[open]")) return;
  paintFace("ask");
  faceDialog.showModal();
}
faceDialog?.addEventListener("click", (event) => {
  if (event.target === faceDialog) faceDialog.close();
});
faceDialog?.addEventListener("close", () => {
  if (faceDialog.dataset.state !== "ask") return;
  try {
    localStorage.setItem(FACE_LATER, String(Date.now()));
  } catch {
  }
});
faceButton?.addEventListener("click", async () => {
  faceButton.disabled = true;
  faceButton.textContent = "Activando\u2026";
  try {
    await window.TalkFaceId.add();
    paintFace("on");
  } catch (error) {
    paintFace("ask", error.message);
  }
});
function placeStage() {
  const app = document.querySelector("#stage-app");
  if (!app || ["chat", "session", "meeting", "new-session", "new-agent", "kit", "business", "me"].includes(document.body.dataset.view)) return;
  if (app.querySelector(".bubble")) placeBubble(app);
  else if (app.querySelector(".link")) drawLink(app);
}
window.addEventListener("resize", placeStage);
document.addEventListener("scroll", (event) => {
  const box = event.target;
  if (!box?.classList?.contains("cast")) return;
  placeStage();
}, true);
window.hermesBridge = {
  figure(name, size) {
    if (normName(name) === "claude" || normName(name) === "duet") {
      return claude(false).replace('width="72" height="48"', `width="${size}" height="${Math.round(size * 2 / 3)}"`);
    }
    return avatarFor(name, size, false, "still") || ball(size, normName(name) === "elon bot" ? "#f5f5f5" : inkOf(name), false);
  },
  // A partner's agent, by the look that came with it: one of mine may have the same name.
  look: (look, name, size) => look.picture ? pictureAvatar(look.picture, size, false, "still", true) : shapeAvatar(look.shape, look.color, `socio-${look.shape}-${look.color}-${shortWho(name).toLowerCase()}`, size, false, "still") || ball(size, tintHex(look.color) || inkOf(name), false),
  label: labelOf,
  expedienteSteps,
  ball: (size) => ball(size, "#f5f5f5", false),
  gemini: (size) => geminiAvatar(size, false, "still"),
  codex: (size) => codexAvatar(size, false, "still"),
  chatgpt: (size) => logoAvatar("/icons/chatgpt-figura.png", size, false, "still", 13),
  wakeWord,
  // Attaching files outside the chat (Reunión): made to fit, then sent one by one.
  files: { max: FILES_MAX, prepare: prepareFile, upload: uploadOne, size: sizeWord },
  // After Owner creates or removes an agent: its figure and name, everywhere, at once.
  reloadBots: () => loadBots(),
  snapshot: () => lastSnapshot,
  unread: () => lastSnapshot ? unreadElon(lastSnapshot.chat) : 0,
  openPush: () => openPush(),
  // Whether this device already gets the notices: 'on', 'ask', 'home' (an iPhone that needs Hermes on its home screen) or 'none'.
  pushState: () => pushState(),
  showStage() {
    document.body.dataset.view = "stage";
    if (lastSnapshot) renderLive(lastSnapshot);
    placeStage();
  },
  // Opens the chat addressed to one agent, with a first line already written.
  showChat(to, draft) {
    const target = to ? chatTargets().find((item) => normName(item.to) === normName(to)) : null;
    if (target) localStorage.setItem(TO_KEY, target.to);
    showChat();
    const area = document.querySelector(".chat-screen textarea.field");
    if (area && draft && !area.value.trim()) {
      area.value = draft;
      area.dispatchEvent(new Event("input"));
      area.focus();
    }
  }
};
function hideSplash() {
  const splash = document.getElementById("hermes-splash");
  if (!splash) return;
  const wait = Math.max(0, (window.hermesSplashAt || 0) + 2200 - performance.now());
  setTimeout(() => {
    splash.classList.add("gone");
    setTimeout(() => splash.remove(), 400);
  }, wait);
}
if (matchMedia("(min-width: 960px)").matches) document.body.classList.add("desktop");
if (DEMO) {
  bindMenu();
  hideSplash();
} else {
  pullBoard().then(() => {
    if (!resumeAfterReload()) openOnLatest();
    offerFaceId();
  }).catch(() => {
    net.fails += 1;
    renderLive({ tasks: [], talks: [], chat: [], events: [], actors: [], stage: { actors: [], line: null, quiet: true } });
    paintLivePill();
  }).finally(() => {
    listen();
    startPolling();
    window.TalkFaceId?.watch();
    loadBots().finally(hideSplash);
  });
}
