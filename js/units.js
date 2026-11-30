// Prototype P5: units and cover.
//   - each class has a key stage (guessed from its name, changeable)
//   - KS3 units never run past one half term: pushing a KS3 plan past a
//     holiday drops it instead of carrying it on (see pushOn in workflow.js)
//   - unit coverage on the class page: lessons taught out of planned, per unit
//   - a cover pack for a day, ready to print

// ---------- key stages ----------
const KEY_STAGES = [
  ["KS3", "KS3 (Years 7 to 9)"],
  ["KS4", "KS4 (GCSE, BTEC)"],
  ["KS5", "KS5 (A level, BTEC)"],
  ["Other", "Other (tutor time, clubs)"],
];

// A best guess from the class name: "7C1 Computing" is KS3, "10B GCSE CS" KS4.
function guessKeyStage(name) {
  const n = String(name || "");
  if (/\bKS3\b/i.test(n) || /^\s*(y(ear)?\s*)?[789](?!\d)/i.test(n)) return "KS3";
  if (/\bKS4\b|GCSE/i.test(n) || /^\s*(y(ear)?\s*)?1[01](?!\d)/i.test(n)) return "KS4";
  if (/\bKS5\b|A.?level|sixth/i.test(n) || /^\s*(y(ear)?\s*)?1[23](?!\d)/i.test(n)) return "KS5";
  return "Other";
}
const keyStageSet = (name) => (state.classes[name] || {}).ks || "";
const keyStageOf = (name) => keyStageSet(name) || guessKeyStage(name);

// ---------- half terms ----------
// A holiday of three or more weekdays (half term, Christmas, Easter) ends a
// half term. Single INSET days and bank holidays don't.
function weekdaysIn(h) {
  if (!validIso(h.start)) return 0;
  const end = parseIso(validIso(h.end) ? h.end : h.start);
  let n = 0;
  for (let d = parseIso(h.start); d <= end && n < 30; d = addDays(d, 1)) if (dow(d) < 5) n++;
  return n;
}
const termBreaks = () => setup().holidays.filter((h) => weekdaysIn(h) >= 3).sort((a, b) => a.start.localeCompare(b.start));

// The last day of the half term that `d` is in, and the break that ends it.
function halfTermEnd(d) {
  const k = iso(d);
  const next = termBreaks().find((h) => h.start > k);
  const termEnd = validIso(setup().end) ? setup().end : "9999-12-31";
  if (!next || next.start > termEnd) return { last: termEnd, label: null };
  return { last: iso(addDays(parseIso(next.start), -1)), label: next.label || "the holiday" };
}

// The first break between two dates (inclusive of the second), or null.
const breakBetween = (fromIso, toIso) => termBreaks().find((h) => h.start > fromIso && h.start <= toIso) || null;

// ---------- unit coverage ----------
function lessonEnded(l) {
  const t = today();
  if (iso(l.date) !== iso(t)) return l.date < t;
  const now = new Date();
  return minutes(l.period.end) <= now.getHours() * 60 + now.getMinutes();
}

// Units in the order they're taught this year, with lessons planned and taught.
function unitCoverage(name) {
  const s = setup();
  const from = validIso(s.start) ? parseIso(s.start) : parseIso(TERM_START_FALLBACK);
  const units = new Map();
  for (const l of classLessonsFrom(name, from, 1000)) {
    const p = planOf(l);
    if (!p.unit || isEmptyPlan(p)) continue;
    if (!units.has(p.unit)) units.set(p.unit, { unit: p.unit, total: 0, taught: 0, first: l, last: l, next: null });
    const u = units.get(p.unit);
    u.total++;
    u.last = l;
    if (lessonEnded(l)) u.taught++;
    else if (!u.next) u.next = l;
  }
  return [...units.values()];
}

function coveragePanel(name) {
  const units = unitCoverage(name);
  const ks3 = keyStageOf(name) === "KS3";
  const rows = units.map((u) => {
    const crosses = ks3 && breakBetween(iso(u.first.date), iso(u.last.date));
    const cls = u.taught === u.total ? "done" : u.taught ? "now" : "";
    return `<li class="${cls}">
      <span class="row1"><span class="uname">${esc(u.unit)}</span><span class="meta">${u.taught} of ${u.total}</span></span>
      <span class="bar" aria-hidden="true"><span style="width:${Math.round((100 * u.taught) / u.total)}%"></span></span>
      <span class="meta">${esc(shortDate(u.first.date))} to ${esc(shortDate(u.last.date))}${u.next && u.taught ? ` · next: <a href="#/lesson/${iso(u.next.date)}/${encodeURIComponent(u.next.period.id)}">${esc(shortDate(u.next.date))}</a>` : ""}</span>
      ${crosses ? `<span class="meta warn">Runs past ${esc(crosses.label || "a holiday")}. KS3 units should finish before it.</span>` : ""}
    </li>`;
  }).join("");
  return `<section class="panel">
    <h3>Units this year</h3>
    ${rows ? `<ul class="units">${rows}</ul><p class="muted small">Lessons taught out of lessons planned with that unit. Set a lesson's unit on its page, or import a scheme of work.</p>`
      : `<p class="muted">No lessons have a unit yet. Import a scheme of work, or type a unit on a lesson's page.</p>`}
  </section>`;
}

function keyStagePanel(name) {
  const set = keyStageSet(name), ks = keyStageOf(name);
  return `<section class="panel">
    <h3>Key stage</h3>
    <label class="field"><span>${set ? "Key stage" : "Key stage (guessed from the class name)"}</span>
      <select data-class-ks="${esc(name)}">${KEY_STAGES.map(([k, label]) => `<option value="${k}" ${k === ks ? "selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
    <p class="muted small">${ks === "KS3" ? "KS3 units finish within a half term: pushing a lesson past a holiday drops that plan instead of carrying it on." : "Pushed lessons carry on past holidays."}</p>
  </section>`;
}

// Unit names already used by a class, for the lesson page's suggestions.
function unitNames(name) {
  const set = new Set();
  for (const n of Object.values(state.notes)) if (n && n.cls === name && n.unit) set.add(n.unit);
  if (state.mode === "demo" && UNITS[name]) set.add(UNITS[name].unit);
  return [...set];
}

// ---------- cover pack ----------
const coverNote = (k) => ((state.days[k] || {}).cover || "");

function renderCover(dateStr) {
  const d = dateStr && validIso(dateStr) ? parseIso(dateStr) : today();
  const k = iso(d);
  const off = dayOff(d);
  const pat = off ? null : patternFor(d);
  const lessons = pat ? pat.periods.map((p) => ({ p, s: slotOf(pat, d, p) })).filter((x) => x.s && !/reg/i.test(x.p.label)) : [];
  const general = coverNote(k);
  const cards = lessons.map(({ p, s }) => {
    const l = { date: d, period: p, key: lessonKey(d, p), cls: s.subject.trim() };
    const plan = planOf(l);
    const note = state.notes[l.key] || {};
    const due = hwList().filter((h) => h.dueKey === l.key);
    const set = hwList().filter((h) => h.setKey === l.key);
    const links = plan.links.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label || linkKind(x.url).name)}</a> <span class="url">${esc(x.url)}</span></li>`).join("");
    return `<article class="panel coverlesson" style="--c:${colourFor(l.cls)}">
      <header class="row1"><span><b>${esc(p.label)}</b> ${esc(p.start)}–${esc(p.end)}</span><span><b>${esc(l.cls)}</b>${s.room ? ` · Room ${esc(s.room)}` : ""}</span></header>
      <h2>${plan.title ? esc(plan.title) : note.moved ? "No lesson plan (moved on)" : "No plan yet"}</h2>
      ${plan.unit ? `<p class="muted small">${esc(plan.unit)}</p>` : ""}
      ${plan.plan ? `<p class="plantext">${esc(plan.plan)}</p>` : ""}
      ${links ? `<h3>Resources</h3><ul class="coverlinks">${links}</ul>` : ""}
      ${due.length ? `<p><b>Homework due:</b> ${due.map((h) => esc(h.text)).join("; ")}. Please collect it in.</p>` : ""}
      ${set.length ? `<p><b>Homework to set:</b> ${set.map((h) => `${esc(h.text)} (due ${esc(hwWhen(h.dueKey))})`).join("; ")}</p>` : ""}
      <label class="field noprint"><span>Instructions for the cover teacher</span><textarea rows="3" data-note="${esc(l.key)}" data-cls="${esc(l.cls)}" data-field="cover" placeholder="Where the work is, what to collect, who to send for...">${esc(note.cover || "")}</textarea></label>
      ${note.cover ? `<div class="printonly"><h3>Instructions</h3><p class="plantext">${esc(note.cover)}</p></div>` : ""}
    </article>`;
  }).join("");

  view.innerHTML = `
    <header class="pagehead">
      <div><p class="eyebrow"><a href="#/today/${k}">Day view</a> · Cover pack</p><h1>Cover for ${esc(prettyDate(d))}</h1></div>
      <span class="btnrow noprint">
        <a class="btn ghost" href="#/cover/${iso(addDays(d, dow(d) === 0 ? -3 : -1))}" aria-label="Previous day">‹</a>
        <a class="btn ghost" href="#/cover/${iso(addDays(d, dow(d) === 4 ? 3 : 1))}" aria-label="Next day">›</a>
        ${lessons.length ? `<button class="btn" data-action="cover-print">Print</button>` : ""}
      </span>
    </header>
    ${off ? `<div class="empty"><p class="offlabel">${esc(off)}</p><p>No lessons to cover.</p></div>`
      : !lessons.length ? `<div class="empty"><p>No lessons on this day.</p></div>`
      : `<section class="panel covergeneral">
          <label class="field noprint"><span>Notes for the whole day (printed at the top)</span><textarea rows="2" data-day-cover="${k}" placeholder="Seating plans are in the top drawer; the department office is D10...">${esc(general)}</textarea></label>
          ${general ? `<p class="printonly plantext">${esc(general)}</p>` : ""}
          <p class="muted small noprint">${lessons.length} lesson${lessons.length === 1 ? "" : "s"}. Your notes save as you type and print under each lesson. Links print with their web address.</p>
        </section>
        <div class="coverlist">${cards}</div>`}`;
  setActiveNav("today");
}

// ---------- events ----------
function handleUnitsAction(act) {
  if (act === "cover-print") { save(); route(); window.print(); return true; }
  return false;
}

function handleUnitsChange(el) {
  if (el.dataset.classKs) {
    const name = el.dataset.classKs;
    state.classes[name] = { ...(state.classes[name] || {}), ks: el.value, t: Date.now() };
    save();
    route();
    toast(`${name} is set to ${el.value}.`);
    return true;
  }
  return false;
}

let coverTimer;
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!el.dataset.dayCover) return;
  const k = el.dataset.dayCover;
  state.days[k] = { ...(state.days[k] || { on: false }), cover: el.value, t: Date.now() };
  clearTimeout(coverTimer);
  coverTimer = setTimeout(save, 400);
});

// Printing with Ctrl+P picks up notes typed since the page was drawn.
window.addEventListener("beforeprint", () => { if (/^#\/cover/.test(location.hash)) route(); });
