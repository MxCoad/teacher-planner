// Delete everything the planner holds for one class: lesson plans and links,
// homework, the seating plan, key stage and class size, and the record of
// scheme-of-work imports. Optionally take the class off the timetable too.
//
// Sync merges the newest edit per item, so simply removing an entry would let
// another device's copy bring it back. Instead each item is replaced with a
// newer, empty version (homework is marked deleted, as elsewhere), which wins
// the merge everywhere. Disrupted days and cover notes belong to the whole
// day, not one class, so they're left alone.

let classDel = null; // { cls, open, timetable }

// The class a lesson note belongs to: its own record, or else the timetable.
function noteClass(key, n) {
  if (n && n.cls) return n.cls;
  const ds = key.slice(0, 10), pid = key.slice(11);
  if (!validIso(ds)) return "";
  const d = parseIso(ds), pat = patternFor(d);
  const per = pat && pat.periods.find((p) => p.id === pid);
  const s = per && slotOf(pat, d, per);
  return s ? s.subject.trim() : "";
}

const hasContent = (n) => !!n && Object.keys(n).some((k) => k !== "t" && k !== "cls");

// What would go, for the confirmation panel.
function classFootprint(cls) {
  const notes = Object.entries(state.notes).filter(([k, n]) => hasContent(n) && noteClass(k, n) === cls).map(([k]) => k);
  const homework = state.homework.filter((h) => h.cls === cls && !h.deleted);
  const seating = !!((state.seating || {})[cls] || {}).rows;
  const settings = hasContent((state.classes || {})[cls]);
  const imports = Object.entries(state.imports || {}).filter(([, r]) => r && r.cls === cls).map(([id]) => id);
  let slots = 0;
  for (const pat of setup().patterns) for (const [k, v] of Object.entries(pat.grid)) if (v && v.subject && v.subject.trim() === cls && pat.days.includes(Number(k.split("_")[0]))) slots++;
  return { notes, homework, seating, settings, imports, slots };
}

function classDeletePanel(cls) {
  const ui = classDel && classDel.cls === cls ? classDel : { cls, open: false, timetable: false };
  if (!ui.open) {
    return `<section class="panel">
      <h3>Delete class data</h3>
      <p class="muted small">Remove every plan, homework, seating plan and setting for ${esc(cls)}.</p>
      <button class="btn ghost danger" data-action="cdel-open">Delete this class's data…</button>
    </section>`;
  }
  const f = classFootprint(cls);
  const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;
  const items = [
    n(f.notes.length, "lesson plan", "lesson plans") + " (with their links and units)",
    n(f.homework.length, "homework", "homework"),
    f.seating ? "the seating plan" : "no seating plan",
    f.settings ? "key stage and class size" : "no saved class settings",
    f.imports.length ? n(f.imports.length, "scheme of work import record", "scheme of work import records") : "",
  ].filter(Boolean);
  return `<section class="panel dangerzone">
    <h3>Delete class data</h3>
    <p>This deletes, on every device you sync with:</p>
    <ul class="small">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <label class="check"><input type="checkbox" data-cdel-tt ${ui.timetable ? "checked" : ""}/> Also take ${esc(cls)} off my timetable (${n(f.slots, "lesson a week", "lessons a week")})</label>
    <p class="muted small">${ui.timetable ? "The class disappears from your week and class list. Duties and clubs in the same slots stay." : "The lessons stay on your timetable, empty, ready to plan again."}</p>
    <label class="field"><span>Type <b>${esc(cls)}</b> to confirm</span><input data-cdel-confirm autocomplete="off" spellcheck="false" /></label>
    <div class="btnrow">
      <button class="btn danger" data-action="cdel-go" disabled>Delete</button>
      <button class="btn ghost" data-action="cdel-cancel">Cancel</button>
    </div>
  </section>`;
}

function deleteClassData(cls, withTimetable) {
  const t = Date.now();
  const f = classFootprint(cls);
  const undo = { notes: {}, homework: [], seating: undefined, classes: undefined, imports: {}, setup: null, colour: undefined, stamp: (state.stamps || {}).setup };

  for (const k of f.notes) { undo.notes[k] = structuredClone(state.notes[k]); state.notes[k] = { t }; }
  for (const h of f.homework) { undo.homework.push(h.id); h.deleted = true; h.t = t; }
  if ((state.seating || {})[cls]) { undo.seating = structuredClone(state.seating[cls]); state.seating[cls] = { t }; }
  if ((state.classes || {})[cls]) { undo.classes = structuredClone(state.classes[cls]); state.classes[cls] = { t }; }
  for (const id of f.imports) { undo.imports[id] = structuredClone(state.imports[id]); state.imports[id] = { gone: true, t }; }

  if (withTimetable) {
    undo.setup = structuredClone(state.setup);
    undo.colour = state.colours[cls];
    for (const pat of state.setup.patterns) for (const [k, v] of Object.entries(pat.grid)) {
      if (!v || !v.subject || v.subject.trim() !== cls) continue;
      const { subject, room, ...rest } = v;
      if (rest.duty || rest.club) pat.grid[k] = rest; else delete pat.grid[k];
    }
    delete state.colours[cls];
    state.stamps = { ...(state.stamps || {}), setup: t };
  }

  if (typeof loadBoard === "function" && loadBoard().cls === cls) saveBoard(emptyBoard(""));
  save();
  return undo;
}

function undoClassDelete(cls, u) {
  const t = Date.now();
  for (const [k, n] of Object.entries(u.notes)) state.notes[k] = { ...n, t };
  for (const h of state.homework) if (u.homework.includes(h.id)) { h.deleted = false; h.t = t; }
  if (u.seating) state.seating[cls] = { ...u.seating, t };
  if (u.classes) state.classes[cls] = { ...u.classes, t };
  for (const [id, r] of Object.entries(u.imports)) state.imports[id] = { ...r, t };
  if (u.setup) {
    state.setup = u.setup;
    if (u.colour) state.colours[cls] = u.colour;
    state.stamps = { ...(state.stamps || {}), setup: t };
  }
  save();
  go(`#/class/${encodeURIComponent(cls)}`);
  route();
  toast(`${cls} restored.`);
}

function handleClassDeleteAction(act, el) {
  if (!act.startsWith("cdel-")) return false;
  const cls = decodeURIComponent((location.hash.split("/")[2] || ""));
  if (act === "cdel-open") { classDel = { cls, open: true, timetable: false }; route(); const i = $("[data-cdel-confirm]"); if (i) i.focus(); return true; }
  if (act === "cdel-cancel") { classDel = null; route(); return true; }
  if (act === "cdel-go") {
    const i = $("[data-cdel-confirm]");
    if (!classDel || classDel.cls !== cls || !i || i.value.trim() !== cls) return true;
    const withTt = classDel.timetable;
    classDel = null;
    const u = deleteClassData(cls, withTt);
    if (withTt) go("#/classes");
    route();
    toast(`Deleted everything for ${cls}${withTt ? ", and took it off your timetable" : ""}.`, () => undoClassDelete(cls, u));
    return true;
  }
  return false;
}

function handleClassDeleteChange(el) {
  if (!el.matches("[data-cdel-tt]") || !classDel) return false;
  classDel.timetable = el.checked;
  const typed = ($("[data-cdel-confirm]") || {}).value || "";
  route();
  const i = $("[data-cdel-confirm]");
  if (i) { i.value = typed; i.dispatchEvent(new Event("input", { bubbles: true })); }
  return true;
}

// Enable the Delete button only once the class name is typed exactly.
document.addEventListener("input", (e) => {
  if (!e.target.matches("[data-cdel-confirm]") || !classDel) return;
  const b = $('[data-action="cdel-go"]');
  if (b) b.disabled = e.target.value.trim() !== classDel.cls;
});
