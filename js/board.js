// Prototype P6: the projector board.
// Two columns for the class to see: doing well (happy face) and at or near a
// detention (sad face). Names on the sad side collect warnings; the third is a
// detention.
//
// It can float above everything (Chrome's Document Picture-in-Picture), open
// as a separate pop-out window, or fill the screen.
//
// Names are never saved on the server. Each device keeps the board in its own
// storage key, outside the synced planner, and it starts empty each day and
// for each new class. Signing out and clearing the device removes it too.
//
// When signed in, an open board joins a live relay (a Supabase Realtime
// broadcast channel private to the teacher's account). A change on one device
// is sent straight to the others that have the board open; the server passes
// it on and keeps nothing.

const BOARD_KEY = "planner.board.v1";
const WARNINGS_FOR_DETENTION = 3;

function emptyBoard(cls) { return { day: iso(today()), cls: cls || "", good: [], bad: [] }; }

function loadBoard() {
  try {
    const b = JSON.parse(localStorage.getItem(BOARD_KEY) || "null");
    if (b && b.day === iso(today()) && Array.isArray(b.good) && Array.isArray(b.bad)) return b;
  } catch {}
  return emptyBoard(currentClass());
}
// A local change is stamped and sent to the other devices; one that came
// from another device is only stored and drawn.
function saveBoard(b, fromRelay) {
  if (!fromRelay) b.at = Date.now();
  try { localStorage.setItem(BOARD_KEY, JSON.stringify(b)); } catch {}
  drawBoards();
  if (!fromRelay) relaySend("board", b);
}

// ---------- live relay between devices ----------
const relay = { ch: null, uid: null, status: "off" }; // off | connecting | live | error

async function relayConnect() {
  const uid = sync.client && sync.user ? sync.user.id : null;
  if (relay.uid === uid) return;
  if (relay.ch) { try { sync.client.removeChannel(relay.ch); } catch {} relay.ch = null; }
  relay.uid = uid;
  relay.status = uid ? "connecting" : "off";
  if (!uid) return relayLabel();
  try { await sync.client.realtime.setAuth(); } catch {}
  const ch = sync.client.channel(`board:${uid}`, { config: { private: true, broadcast: { self: false } } });
  ch.on("broadcast", { event: "board" }, ({ payload }) => relayReceive(payload));
  // A board that has just opened asks the others for what they're showing.
  ch.on("broadcast", { event: "hello" }, () => { const b = loadBoard(); if (b.at) relaySend("board", b); });
  ch.subscribe((s) => {
    if (relay.ch !== ch) return;
    if (s === "SUBSCRIBED") { relay.status = "live"; relaySend("hello", {}); }
    else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT") relay.status = "error";
    else if (s === "CLOSED") relay.status = "off";
    relayLabel();
  });
  relay.ch = ch;
  relayLabel();
}

function relaySend(event, payload) {
  if (relay.ch && relay.status === "live") relay.ch.send({ type: "broadcast", event, payload }).catch(() => {});
}

function relayReceive(b) {
  if (!b || b.day !== iso(today()) || !Array.isArray(b.good) || !Array.isArray(b.bad)) return;
  const tidy = (list, bad) => list.filter((p) => p && typeof p.name === "string").slice(0, 60)
    .map((p) => ({ id: String(p.id || boardId()).slice(0, 20), name: p.name.slice(0, 40), ...(bad ? { n: Math.max(1, Math.min(WARNINGS_FOR_DETENTION, Number(p.n) || 1)) } : {}) }));
  const mine = loadBoard();
  if ((Number(b.at) || 0) <= (mine.at || 0)) return;
  saveBoard({ day: b.day, cls: String(b.cls || "").slice(0, 80), good: tidy(b.good), bad: tidy(b.bad, true), at: Number(b.at) }, true);
  if (/^#\/board\/?$/.test(location.hash)) { const sel = $("[data-board-class]"); if (sel && sel.value !== loadBoard().cls) route(); }
}

const RELAY_TEXT = {
  off: () => syncConfigured() ? `<a href="#/account">Sign in</a> on each device to add names from your phone.` : "Live updates between devices aren't set up.",
  connecting: () => "Connecting to your other devices...",
  live: () => "Live: open the Board page on your phone (signed in) and changes show here straight away.",
  error: () => "Can't reach your other devices. The network may be blocking the live connection, or the board relay isn't set up in Supabase yet.",
};
function relayLabel() {
  const el = document.getElementById("relayStatus");
  if (el) { el.innerHTML = RELAY_TEXT[relay.status](); el.dataset.status = relay.status; }
}
function clearBoardStore() { try { localStorage.removeItem(BOARD_KEY); } catch {} }

// The class being taught right now, or the next one today.
function currentClass() {
  const d = today();
  if (dayOff(d)) return "";
  const pat = patternFor(d);
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  let next = "";
  for (const p of pat.periods) {
    const s = slotOf(pat, d, p);
    if (!s || /reg/i.test(p.label)) continue;
    if (now >= minutes(p.start) && now < minutes(p.end)) return s.subject.trim();
    if (!next && minutes(p.start) > now) next = s.subject.trim();
  }
  return next;
}

// ---------- drawing ----------
const FACE_HAPPY = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#22c55e"/><circle cx="22" cy="25" r="4.5" fill="#0b3b1c"/><circle cx="42" cy="25" r="4.5" fill="#0b3b1c"/><path d="M17 37 Q32 54 47 37" fill="none" stroke="#0b3b1c" stroke-width="5" stroke-linecap="round"/></svg>`;
const FACE_SAD = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="#f87171"/><circle cx="22" cy="25" r="4.5" fill="#4c0d0d"/><circle cx="42" cy="25" r="4.5" fill="#4c0d0d"/><path d="M18 48 Q32 34 46 48" fill="none" stroke="#4c0d0d" stroke-width="5" stroke-linecap="round"/></svg>`;

function warningDots(n) {
  if (n >= WARNINGS_FOR_DETENTION) return `<span class="bd-det">Detention</span>`;
  return `<span class="bd-dots" aria-label="${n} warning${n === 1 ? "" : "s"}">${Array.from({ length: WARNINGS_FOR_DETENTION - 1 }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
}

// ---------- layouts ----------
// How the floating and pop-out board looks. A setting for this device only.
const LAYOUT_KEY = "planner.boardLayout";
const LAYOUTS = {
  standard: { label: "Standard", w: 460, h: 520, about: "Two tall columns with big names." },
  compact: { label: "Compact", w: 300, h: 340, about: "A small corner window; the buttons show when you point at a name." },
  strip: { label: "Strip", w: 760, h: 150, about: "A short bar for the top or bottom of the screen, names side by side." },
};
function boardLayout() {
  try { const v = localStorage.getItem(LAYOUT_KEY); if (LAYOUTS[v]) return v; } catch {}
  return "standard";
}
function setBoardLayout(v) {
  if (!LAYOUTS[v]) return;
  try { localStorage.setItem(LAYOUT_KEY, v); } catch {}
  const { w, h } = LAYOUTS[v];
  // Resizing needs a click in this window; if the browser refuses, the
  // window keeps its size and can be dragged to fit.
  if (pipWin) { try { pipWin.resizeTo(w, h); } catch {} }
  if (document.body.classList.contains("board-only")) { try { window.resizeTo(w + 16, h + 60); } catch {} }
  if (/^#\/board(\/)?$/.test(location.hash)) route(); else drawBoards();
}

function boardMarkup(b, mode) {
  const ly = boardLayout();
  const chip = (side, p) => `<li class="bd-chip ${side === "bad" && p.n >= WARNINGS_FOR_DETENTION ? "det" : ""}">
    <span class="bd-name">${esc(p.name)}</span>
    ${side === "bad" ? warningDots(p.n || 1) : ""}
    <span class="bd-tools">
      ${side === "bad" && (p.n || 1) < WARNINGS_FOR_DETENTION ? `<button type="button" data-b="warn" data-id="${esc(p.id)}" title="Add a warning">+1</button>` : ""}
      <button type="button" data-b="move" data-side="${side}" data-id="${esc(p.id)}" title="${side === "good" ? "Move to the sad side" : "Move to the happy side"}">${side === "good" ? "→" : "←"}</button>
      <button type="button" data-b="del" data-side="${side}" data-id="${esc(p.id)}" title="Take off the board">×</button>
    </span>
  </li>`;
  const col = (side) => {
    const list = b[side];
    return `<section class="bd-col ${side}">
      <header>${side === "good" ? FACE_HAPPY : FACE_SAD}<span>${side === "good" ? "Doing well" : "Warnings"}</span></header>
      <ul>${list.map((p) => chip(side, p)).join("") || `<li class="bd-empty">${side === "good" ? (ly === "standard" ? "Who's working hard?" : "Who's next?") : (ly === "standard" ? "Nobody. Keep it that way!" : "Nobody!")}</li>`}</ul>
    </section>`;
  };
  return `<div class="bd ${mode} ly-${ly}">
    <div class="bd-top"><b>${esc(b.cls || "Class board")}</b><span class="bd-hint">${mode === "page" ? "" : `<button type="button" data-b="full" title="Full screen">⛶</button>`}</span></div>
    <div class="bd-cols">${col("good")}${col("bad")}</div>
    <form class="bd-add" data-b-add>
      <input name="name" placeholder="Name" aria-label="Name" autocomplete="off" maxlength="40" required />
      <button name="side" value="good" title="Add to the happy side">+ ${FACE_HAPPY}</button>
      <button name="side" value="bad" title="Add to the sad side">+ ${FACE_SAD}</button>
    </form>
  </div>`;
}

const BOARD_CSS = `
.bd { --g: #16a34a; --r: #dc2626; font: 16px/1.3 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #111; background: #fff; display: flex; flex-direction: column; gap: 10px; }
.bd.float, .bd.window { position: fixed; inset: 0; padding: 10px; }
.bd.page { border: 1px solid var(--line, #ddd); border-radius: 12px; padding: 14px; min-height: 420px; }
.bd-top { display: flex; justify-content: space-between; align-items: center; font-size: 1.1em; }
.bd-top button { font-size: 1.1em; }
.bd-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; flex: 1; min-height: 0; }
.bd-col { border-radius: 12px; padding: 8px; display: flex; flex-direction: column; min-height: 0; }
.bd-col.good { background: #ecfdf3; border: 2px solid var(--g); }
.bd-col.bad { background: #fef2f2; border: 2px solid var(--r); }
.bd-col header { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 1.05em; margin-bottom: 6px; }
.bd-col header svg { width: 2.6em; height: 2.6em; flex: none; }
.bd-col ul { list-style: none; margin: 0; padding: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
.bd-chip { display: flex; align-items: center; gap: 6px; background: #fff; border-radius: 8px; padding: 6px 8px; box-shadow: 0 1px 2px rgba(0,0,0,.12); }
.bd-chip.det { background: var(--r); color: #fff; }
.bd-name { font-weight: 700; font-size: 1.35em; flex: 1; min-width: 0; overflow-wrap: anywhere; }
.bd-dots { display: inline-flex; gap: 4px; }
.bd-dots i { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--r); }
.bd-dots i.on { background: var(--r); }
.bd-det { font-weight: 800; text-transform: uppercase; font-size: .8em; letter-spacing: .04em; }
.bd-tools { display: inline-flex; gap: 2px; opacity: .55; }
.bd-chip:hover .bd-tools, .bd-chip:focus-within .bd-tools { opacity: 1; }
.bd button { font: inherit; border: 1px solid #ccc; background: #fff; color: #111; border-radius: 6px; padding: 2px 8px; cursor: pointer; }
.bd-chip.det button { border-color: #fff8; background: transparent; color: #fff; }
.bd-empty { color: #666; font-style: italic; padding: 4px; }
.bd-add { display: flex; gap: 6px; }
.bd-add input { flex: 1; min-width: 0; font: inherit; padding: 6px 8px; border: 1px solid #bbb; border-radius: 8px; }
.bd-add button { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; }
.bd-add button svg { width: 1.5em; height: 1.5em; }
@media (max-width: 380px) { .bd-name { font-size: 1.1em; } }
/* Compact: a small corner window. */
.bd.ly-compact { font-size: 13px; gap: 6px; }
.bd.ly-compact.float, .bd.ly-compact.window { padding: 6px; }
.bd.ly-compact .bd-top { font-size: 1em; }
.bd.ly-compact .bd-cols { gap: 6px; }
.bd.ly-compact .bd-col { padding: 5px; border-radius: 8px; }
.bd.ly-compact .bd-col header { font-size: .9em; gap: 5px; margin-bottom: 4px; }
.bd.ly-compact .bd-col header svg { width: 1.9em; height: 1.9em; }
.bd.ly-compact .bd-col ul { gap: 4px; }
.bd.ly-compact .bd-chip { padding: 3px 5px; gap: 4px; flex-wrap: wrap; }
.bd.ly-compact .bd-name { font-size: 1.15em; }
.bd.ly-compact .bd-dots i { width: 9px; height: 9px; }
.bd.ly-compact .bd-tools { display: none; }
.bd.ly-compact .bd-chip:hover .bd-tools, .bd.ly-compact .bd-chip:focus-within .bd-tools { display: inline-flex; }
.bd.ly-compact button { padding: 1px 5px; }
.bd.ly-compact .bd-add input { padding: 3px 6px; }
.bd.ly-compact.page { min-height: 340px; max-width: 300px; }

/* Strip: one short bar, happy names | sad names | add. */
.bd.ly-strip { flex-direction: row; gap: 6px; font-size: 14px; }
.bd.ly-strip.float, .bd.ly-strip.window { padding: 6px; }
.bd.ly-strip.page { min-height: 0; height: 150px; }
.bd.ly-strip .bd-top { display: none; }
.bd.ly-strip .bd-cols { flex: 1; gap: 6px; }
.bd.ly-strip .bd-col { flex-direction: row; align-items: flex-start; gap: 6px; padding: 5px; border-radius: 8px; }
.bd.ly-strip .bd-col header { margin: 0; flex-direction: column; font-size: .7em; text-align: center; gap: 2px; }
.bd.ly-strip .bd-col header svg { width: 3em; height: 3em; }
.bd.ly-strip .bd-col header span { display: none; }
.bd.ly-strip .bd-col ul { flex-direction: row; flex-wrap: wrap; align-content: flex-start; gap: 4px; flex: 1; height: 100%; }
.bd.ly-strip .bd-chip { padding: 3px 7px; gap: 4px; border-radius: 99px; }
.bd.ly-strip .bd-name { font-size: 1.1em; flex: none; }
.bd.ly-strip .bd-chip.det .bd-det { font-size: .7em; }
.bd.ly-strip .bd-dots i { width: 8px; height: 8px; }
.bd.ly-strip .bd-tools { display: none; }
.bd.ly-strip .bd-chip:hover .bd-tools, .bd.ly-strip .bd-chip:focus-within .bd-tools { display: inline-flex; }
.bd.ly-strip button { padding: 0 5px; }
.bd.ly-strip .bd-add { flex-direction: column; width: 110px; flex: none; gap: 4px; }
.bd.ly-strip .bd-add input { padding: 3px 6px; flex: none; }
.bd.ly-strip .bd-add button { justify-content: center; }
.bd-layouts { margin-bottom: 6px; }
#boardHost { min-width: 0; }
@media (max-width: 600px) { .bd.page { min-height: 0; } .bd.page .bd-cols { min-height: 220px; } }
body.board-only .nav, body.board-only .banner, body.board-only #toast { display: none; }
`;

// ---------- the board page ----------
let pipWin = null;

function renderBoard(arg) {
  if (arg === "window") {
    document.body.classList.add("board-only");
    view.innerHTML = `<div id="boardHost"></div>`;
    document.title = "Class board";
    drawBoards();
    return;
  }
  const b = loadBoard();
  const names = classNames();
  const canFloat = "documentPictureInPicture" in window;
  view.innerHTML = `
    <header class="pagehead"><div><p class="eyebrow">Projector board</p><h1>Class board</h1></div>
      <span class="btnrow">
        ${canFloat ? `<button class="btn" data-action="board-float">Float on top of slides</button>` : ""}
        <button class="btn ${canFloat ? "ghost" : ""}" data-action="board-popout">Pop out</button>
      </span>
    </header>
    <div class="classcols">
      <div id="boardHost"></div>
      <aside>
        <section class="panel">
          <h3>Class</h3>
          <label class="field"><span>Board for</span><select data-board-class>${["", ...names].map((n) => `<option value="${esc(n)}" ${n === b.cls ? "selected" : ""}>${esc(n || "No class")}</option>`).join("")}</select></label>
          <button class="btn ghost" data-action="board-clear">Clear the board</button>
        </section>
        <section class="panel">
          <h3>Showing it on the projector</h3>
          <p class="small">${canFloat ? "<b>Float on top of slides</b> opens a small window that stays above PowerPoint and Google Slides. Drag it to the projector screen and resize it. It closes if you close this tab."
            : "This browser can't keep a window on top. Use Chrome on the school PC for that."} <b>Pop out</b> opens the board in its own window; press ⛶ in it to fill the screen.</p>
          <p class="small"><b>Size</b></p>
          <div class="btnrow bd-layouts">${Object.entries(LAYOUTS).map(([k, v]) => `<button class="btn small ${k === boardLayout() ? "" : "ghost"}" data-action="board-layout" data-ly="${k}" aria-pressed="${k === boardLayout()}">${v.label}</button>`).join("")}</div>
          <p class="small muted">${esc(LAYOUTS[boardLayout()].about)} The board on this page shows the size you picked.</p>
          <p class="small muted">Tap +1 to add a warning. The third warning shows as a detention. Use the arrows to move someone across.</p>
        </section>
        <section class="panel">
          <h3>Your phone and other devices</h3>
          <p class="small" id="relayStatus"></p>
          <p class="small muted">Names pass straight between your devices and are never saved on the server. Each device clears the board each day and when you change class.</p>
        </section>
      </aside>
    </div>`;
  if (pipWin) $("[data-action=board-float]")?.replaceChildren("Floating now");
  drawBoards();
  relayLabel();
  setActiveNav("board");
}

// Draws the board everywhere it is showing: this page and the floating window.
function drawBoards() {
  relayConnect();
  const b = loadBoard();
  const host = document.getElementById("boardHost");
  if (host) host.innerHTML = boardMarkup(b, document.body.classList.contains("board-only") ? "window" : "page");
  if (pipWin) pipWin.document.body.innerHTML = boardMarkup(b, "float");
}

// ---------- changes ----------
const boardId = () => Math.random().toString(36).slice(2, 9);

function boardClick(e, doc) {
  const btn = e.target.closest("[data-b]");
  if (!btn) return false;
  const b = loadBoard();
  const id = btn.dataset.id;
  const find = (side) => b[side].findIndex((p) => p.id === id);
  switch (btn.dataset.b) {
    case "warn": { const p = b.bad[find("bad")]; if (p) p.n = Math.min(WARNINGS_FOR_DETENTION, (p.n || 1) + 1); break; }
    case "move": {
      const from = btn.dataset.side, to = from === "good" ? "bad" : "good";
      const i = find(from);
      if (i < 0) break;
      const [p] = b[from].splice(i, 1);
      if (to === "bad") p.n = 1; else delete p.n;
      b[to].push(p);
      break;
    }
    case "del": { const side = btn.dataset.side, i = find(side); if (i >= 0) b[side].splice(i, 1); break; }
    case "full": {
      const el = doc.documentElement;
      if (doc.fullscreenElement) doc.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      return true;
    }
    default: return false;
  }
  saveBoard(b);
  return true;
}

function boardSubmit(e, doc) {
  const f = e.target.closest("[data-b-add]");
  if (!f) return false;
  e.preventDefault();
  const name = f.name.value.trim();
  const side = (e.submitter && e.submitter.value) || "good";
  if (!name) return true;
  const b = loadBoard();
  const existing = [...b.good, ...b.bad].find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing && side === "bad" && b.bad.includes(existing)) existing.n = Math.min(WARNINGS_FOR_DETENTION, (existing.n || 1) + 1);
  else if (existing) {
    const from = b.good.includes(existing) ? "good" : "bad";
    if (from !== side) { b[from].splice(b[from].indexOf(existing), 1); if (side === "bad") existing.n = 1; else delete existing.n; b[side].push(existing); }
  } else b[side].push(side === "bad" ? { id: boardId(), name, n: 1 } : { id: boardId(), name });
  saveBoard(b);
  const input = doc.querySelector("[data-b-add] input");
  if (input) input.focus();
  return true;
}

async function openFloating() {
  if (pipWin) { pipWin.focus(); return; }
  try {
    const { w, h } = LAYOUTS[boardLayout()];
    pipWin = await documentPictureInPicture.requestWindow({ width: w, height: h });
  } catch {
    toast("The floating window was blocked. Try Pop out instead.");
    return;
  }
  const style = pipWin.document.createElement("style");
  style.textContent = BOARD_CSS + "html,body{margin:0;background:#fff}";
  pipWin.document.head.append(style);
  pipWin.document.title = "Class board";
  pipWin.document.addEventListener("click", (e) => boardClick(e, pipWin.document));
  pipWin.document.addEventListener("submit", (e) => boardSubmit(e, pipWin.document));
  pipWin.addEventListener("pagehide", () => { pipWin = null; if (/^#\/board/.test(location.hash)) route(); });
  drawBoards();
  if (/^#\/board/.test(location.hash)) route();
}

function openPopout() {
  const url = location.href.split("#")[0] + "#/board/window";
  const { w: lw, h: lh } = LAYOUTS[boardLayout()];
  const w = window.open(url, "planner-board", `popup,width=${lw + 16},height=${lh + 60}`);
  if (!w) toast("The pop-out was blocked. Allow pop-ups for the planner and try again.");
}

function handleBoardAction(act, el) {
  if (act === "board-for") {
    const old = loadBoard();
    if (old.cls !== el.dataset.cls) saveBoard(emptyBoard(el.dataset.cls));
    go("#/board");
    return true;
  }
  if (act === "board-float") { openFloating(); return true; }
  if (act === "board-popout") { openPopout(); return true; }
  if (act === "board-layout") { setBoardLayout(el.dataset.ly); return true; }
  if (act === "board-clear") {
    const old = loadBoard();
    saveBoard(emptyBoard(old.cls));
    toast("Board cleared.", () => saveBoard(old));
    return true;
  }
  return false;
}

function handleBoardChange(el) {
  if (!el.matches("[data-board-class]")) return false;
  const old = loadBoard();
  if (old.cls === el.value) return true;
  saveBoard(emptyBoard(el.value));
  if (old.good.length || old.bad.length) toast(`Board set to ${el.value || "no class"} and cleared.`, () => { saveBoard(old); route(); });
  return true;
}

// ---------- wiring ----------
(function () {
  const style = document.createElement("style");
  style.textContent = BOARD_CSS;
  document.head.append(style);
  document.addEventListener("click", (e) => { if (boardClick(e, document)) e.stopPropagation(); }, true);
  document.addEventListener("submit", (e) => { if (boardSubmit(e, document)) e.stopPropagation(); }, true);
  // A change made in another window (the pop-out, or the main tab) shows here too.
  window.addEventListener("storage", (e) => { if (e.key === BOARD_KEY || e.key === LAYOUT_KEY) drawBoards(); });
})();
