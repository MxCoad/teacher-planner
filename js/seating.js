// Prototype P7: seating plans.
// Each class has a room grid: some squares are desks, the rest is floor.
// Start from a layout (rows, groups, horseshoe, computer room) or draw your
// own, then seat pupils by register number. Names come later, once the
// school's Data Protection Officer has agreed to class lists.
//
// state.seating[class] = { rows, cols, desks: ["r_c", ...], seats: { "r_c": n }, t }
// It syncs like class settings: the newest version of each class's plan wins.

const SEAT_DEFAULT = { rows: 7, cols: 10 };

const SEAT_LAYOUTS = {
  pairs: { label: "Rows of pairs", make: (R, C) => cells(R, C, (r, c) => c % 3 !== 2) },
  groups: { label: "Groups of four", make: (R, C) => cells(R, C, (r, c) => r % 3 !== 2 && c % 3 !== 2) },
  horseshoe: { label: "Horseshoe", make: (R, C) => cells(R, C, (r, c) => (c === 0 || c === C - 1 || r === R - 1) && r > 0) },
  computers: { label: "Computer room", make: (R, C) => cells(R, C, (r, c) => (r > 0 && (c === 0 || c === C - 1)) || r === R - 1 || (r >= 2 && r <= R - 3 && (c === Math.floor(C / 2) - 1 || c === Math.floor(C / 2)))) },
  rows: { label: "Single rows", make: (R, C) => cells(R, C, (r, c) => r % 2 === 0) },
  empty: { label: "Empty room", make: () => [] },
};
function cells(R, C, isDesk) {
  const out = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (isDesk(r, c)) out.push(`${r}_${c}`);
  return out;
}

function seatPlan(cls) {
  const p = (state.seating || {})[cls];
  if (p && p.rows) return p;
  return { rows: SEAT_DEFAULT.rows, cols: SEAT_DEFAULT.cols, desks: SEAT_LAYOUTS.pairs.make(SEAT_DEFAULT.rows, SEAT_DEFAULT.cols), seats: {}, fresh: true };
}
function putSeatPlan(cls, p) {
  const { fresh, ...keep } = p;
  state.seating[cls] = { ...keep, t: Date.now() };
  save();
}

// The screen's own state: what is being done and what's picked up.
const seatUi = { mode: "seat", picked: null, back: false };

function renderSeating(cls) {
  if (!cls || !classNames().includes(cls)) { view.innerHTML = `<div class="empty"><p>Pick a class first.</p><a class="btn" href="#/classes">Your classes</a></div>`; return; }
  const p = seatPlan(cls);
  const size = classSize(cls);
  const desks = new Set(p.desks);
  const seated = new Set(Object.values(p.seats));
  const free = Array.from({ length: size }, (_, i) => i + 1).filter((n) => !seated.has(n));
  const rowOrder = [...Array(p.rows).keys()];
  const colOrder = [...Array(p.cols).keys()];
  if (seatUi.back) { rowOrder.reverse(); colOrder.reverse(); }
  const grid = rowOrder.map((r) => colOrder.map((c) => {
    const k = `${r}_${c}`, n = p.seats[k];
    if (!desks.has(k)) return `<button type="button" class="st floor" data-st="${k}" aria-label="Floor"></button>`;
    const picked = seatUi.picked && seatUi.picked.from === k;
    return `<button type="button" class="st desk ${n ? "taken" : ""} ${picked ? "picked" : ""}" data-st="${k}" ${n && seatUi.mode === "seat" ? `draggable="true" data-n="${n}"` : ""} aria-label="${n ? `Desk, pupil ${n}` : "Empty desk"}">${n || ""}</button>`;
  }).join("")).join("");
  const front = `<div class="stfront">Front: board and teacher's desk</div>`;
  view.innerHTML = `
    <header class="pagehead lessonhead" style="--c:${colourFor(cls)}">
      <div><p class="eyebrow"><a href="#/class/${encodeURIComponent(cls)}">${esc(cls)}</a> · Seating plan</p><h1>Seating plan</h1>
      <p class="muted noprint">${seated.size} of ${size} seated · ${desks.size} desk${desks.size === 1 ? "" : "s"}</p></div>
      <span class="btnrow noprint">
        <button class="btn ghost" data-action="st-flip">${seatUi.back ? "View from the front" : "View from the back"}</button>
        <button class="btn" data-action="st-print">Print</button>
      </span>
    </header>
    <div class="stwrap">
      <div class="stroom" style="--c:${colourFor(cls)}">
        ${seatUi.back ? "" : front}
        <div class="stgrid ${seatUi.mode}" style="grid-template-columns:repeat(${p.cols}, minmax(0, 1fr))">${grid}</div>
        ${seatUi.back ? front : ""}
        <p class="printonly small">${esc(cls)} · ${seatUi.back ? "seen from the back of the room" : "seen from the front of the room"} · numbers are register numbers</p>
      </div>
      <aside class="noprint">
        <section class="panel">
          <div class="btnrow seg">
            <button class="btn small ${seatUi.mode === "seat" ? "" : "ghost"}" data-action="st-mode" data-m="seat">Seat pupils</button>
            <button class="btn small ${seatUi.mode === "desks" ? "" : "ghost"}" data-action="st-mode" data-m="desks">Arrange desks</button>
          </div>
          ${seatUi.mode === "seat" ? `
            <p class="small muted">Tap a number, then a desk. Tap a seated pupil, then another desk to move or swap them. On a computer you can drag them too.</p>
            <div class="sttray" data-st-tray>${free.map((n) => `<button type="button" class="st chip ${seatUi.picked && seatUi.picked.n === n && !seatUi.picked.from ? "picked" : ""}" data-st-n="${n}" draggable="true" data-n="${n}">${n}</button>`).join("") || `<span class="muted small">Everyone has a seat.</span>`}</div>
            ${seatUi.picked && seatUi.picked.from ? `<button class="btn ghost small" data-action="st-unseat">Take ${seatUi.picked.n} off their desk</button>` : ""}
            <div class="btnrow">
              <button class="btn ghost small" data-action="st-fill">Fill in order</button>
              <button class="btn ghost small" data-action="st-shuffle">Shuffle</button>
              <button class="btn ghost small" data-action="st-clear">Clear seats</button>
            </div>
            ${desks.size < size ? `<p class="small warn">${size - desks.size} more desk${size - desks.size === 1 ? "" : "s"} needed for ${size} pupils.</p>` : ""}
          ` : `
            <p class="small muted">Tap a square to add or remove a desk. The front of the room is at the top.</p>
            <label class="field"><span>Start from a layout</span><select data-st-layout><option value="">Choose...</option>${Object.entries(SEAT_LAYOUTS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join("")}</select></label>
            <div class="stsize">
              <label class="field"><span>Rows</span><input type="number" min="2" max="14" data-st-dim="rows" value="${p.rows}" /></label>
              <label class="field"><span>Columns</span><input type="number" min="2" max="16" data-st-dim="cols" value="${p.cols}" /></label>
            </div>
            <label class="field"><span>Copy the room from</span><select data-st-copy><option value="">Another class...</option>${classNames().filter((n) => n !== cls && (state.seating || {})[n]).map((n) => `<option>${esc(n)}</option>`).join("")}</select></label>
          `}
        </section>
        <section class="panel">
          <h3>Pupils in ${esc(cls)}</h3>
          <label class="field"><span>Class size</span><input type="number" min="1" max="60" data-class-size="${esc(cls)}" value="${size}" /></label>
          <p class="muted small">Seats use register numbers, so no names are stored.</p>
        </section>
      </aside>
    </div>`;
  view.dataset.seatCls = cls;
  setActiveNav("classes");
}

// ---------- changes ----------
const seatCls = () => view.dataset.seatCls;
function seatChange(fn, msg) {
  const cls = seatCls();
  const before = structuredClone(seatPlan(cls));
  const p = structuredClone(before);
  fn(p);
  putSeatPlan(cls, p);
  route();
  if (msg) toast(msg, () => { putSeatPlan(cls, before); route(); });
}

// Put pupil n on desk k. If someone is there, they swap with n's old desk
// (or go back to the tray).
function placePupil(n, k, from) {
  seatUi.picked = null;
  seatChange((p) => {
    const there = p.seats[k];
    for (const [kk, v] of Object.entries(p.seats)) if (v === n) delete p.seats[kk];
    p.seats[k] = n;
    if (there && there !== n && from && from !== k) p.seats[from] = there;
  });
}

// Desks in reading order from the front: row by row, left to right.
const deskOrder = (p) => p.desks.slice().sort((a, b) => { const [ar, ac] = a.split("_").map(Number), [br, bc] = b.split("_").map(Number); return ar - br || ac - bc; });

function handleSeatingAction(act, el) {
  if (!act.startsWith("st-")) return false;
  const cls = seatCls();
  const size = classSize(cls);
  switch (act) {
    case "st-mode": seatUi.mode = el.dataset.m; seatUi.picked = null; route(); break;
    case "st-flip": seatUi.back = !seatUi.back; route(); break;
    case "st-print": window.print(); break;
    case "st-unseat": { const k = seatUi.picked.from; seatUi.picked = null; seatChange((p) => { delete p.seats[k]; }); break; }
    case "st-fill": seatChange((p) => { p.seats = {}; deskOrder(p).slice(0, size).forEach((k, i) => { p.seats[k] = i + 1; }); }, "Seated in register order, front to back."); break;
    case "st-shuffle": seatChange((p) => {
      const nums = Array.from({ length: size }, (_, i) => i + 1);
      for (let i = nums.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [nums[i], nums[j]] = [nums[j], nums[i]]; }
      p.seats = {};
      deskOrder(p).slice(0, size).forEach((k, i) => { p.seats[k] = nums[i]; });
    }, "Shuffled."); break;
    case "st-clear": seatChange((p) => { p.seats = {}; }, "Seats cleared."); break;
    default: return false;
  }
  return true;
}

function handleSeatingClick(e) {
  if (!seatCls() || !location.hash.startsWith("#/seating")) return false;
  const chip = e.target.closest("[data-st-n]");
  if (chip) {
    const n = Number(chip.dataset.stN);
    seatUi.picked = seatUi.picked && seatUi.picked.n === n && !seatUi.picked.from ? null : { n };
    route();
    return true;
  }
  const st = e.target.closest("[data-st]");
  if (!st) return false;
  const k = st.dataset.st;
  const p = seatPlan(seatCls());
  if (seatUi.mode === "desks") {
    seatChange((q) => {
      const i = q.desks.indexOf(k);
      if (i >= 0) { q.desks.splice(i, 1); delete q.seats[k]; } else q.desks.push(k);
    });
    return true;
  }
  if (!p.desks.includes(k)) { seatUi.picked = null; route(); return true; }
  const here = p.seats[k];
  if (seatUi.picked) {
    if (seatUi.picked.from === k) { seatUi.picked = null; route(); return true; }
    placePupil(seatUi.picked.n, k, seatUi.picked.from);
    return true;
  }
  if (here) { seatUi.picked = { n: here, from: k }; route(); }
  return true;
}

function handleSeatingChange(el) {
  if (el.matches("[data-st-layout]") && el.value) {
    const L = SEAT_LAYOUTS[el.value];
    seatChange((p) => { p.desks = L.make(p.rows, p.cols); for (const k of Object.keys(p.seats)) if (!p.desks.includes(k)) delete p.seats[k]; }, `Layout set to ${L.label.toLowerCase()}.`);
    return true;
  }
  if (el.matches("[data-st-dim]")) {
    const dim = el.dataset.stDim, max = dim === "rows" ? 14 : 16;
    const v = Math.max(2, Math.min(max, Math.round(Number(el.value) || 2)));
    seatChange((p) => {
      p[dim] = v;
      const ok = (k) => { const [r, c] = k.split("_").map(Number); return r < p.rows && c < p.cols; };
      p.desks = p.desks.filter(ok);
      for (const k of Object.keys(p.seats)) if (!ok(k)) delete p.seats[k];
    });
    return true;
  }
  if (el.matches("[data-st-copy]") && el.value) {
    const src = seatPlan(el.value);
    seatChange((p) => { p.rows = src.rows; p.cols = src.cols; p.desks = src.desks.slice(); for (const k of Object.keys(p.seats)) if (!p.desks.includes(k)) delete p.seats[k]; }, `Room copied from ${el.value}.`);
    return true;
  }
  return false;
}

// Drag and drop on a computer: drag a number from the tray or a desk onto a desk.
document.addEventListener("dragstart", (e) => {
  const t = e.target.closest && e.target.closest("[data-n]");
  if (!t || !location.hash.startsWith("#/seating")) return;
  e.dataTransfer.setData("text/plain", JSON.stringify({ n: Number(t.dataset.n), from: t.dataset.st || null }));
  e.dataTransfer.effectAllowed = "move";
});
document.addEventListener("dragover", (e) => {
  const st = e.target.closest && e.target.closest(".st.desk, [data-st-tray]");
  if (st && location.hash.startsWith("#/seating")) e.preventDefault();
});
document.addEventListener("drop", (e) => {
  if (!location.hash.startsWith("#/seating")) return;
  let d;
  try { d = JSON.parse(e.dataTransfer.getData("text/plain")); } catch { return; }
  const desk = e.target.closest(".st.desk");
  if (desk) { e.preventDefault(); placePupil(d.n, desk.dataset.st, d.from); return; }
  if (e.target.closest("[data-st-tray]") && d.from) { e.preventDefault(); seatChange((p) => { delete p.seats[d.from]; }); }
});
