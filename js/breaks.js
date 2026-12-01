// Break and lunch: not lessons. Each break slot can hold a duty (where you're
// on duty) and a club or intervention session, set once for that weekday and
// repeated every week. They live in the timetable grid of the day pattern:
//   grid["<day>_<periodId>"] = { duty: "Canteen", club: "Coding club", room: "D14" }
// A class name typed into a break slot (from an older setup or an import) is
// read as a duty when it mentions one, otherwise as a club.

const breakInfo = (pat, d, p) => breakInfoDay(pat, dow(d), p);
function breakInfoDay(pat, day, p) {
  const c = (pat && pat.grid[`${day}_${p.id}`]) || {};
  let duty = (c.duty || "").trim(), club = (c.club || "").trim(), room = (c.room || "").trim();
  const old = (c.subject || "").trim();
  if (old && !duty && !club) {
    // An old duty entry used its room for where the duty is.
    if (/duty/i.test(old)) { duty = room || old.replace(/\s*duty\s*[:-]?\s*/i, "").trim() || "On duty"; room = ""; }
    else club = old;
  }
  return { duty, club, room };
}

// The line of badges for a break: duty and club, or nothing.
function breakBadges(b) {
  return [b.duty && `<span class="bk duty">Duty: ${esc(b.duty)}</span>`, b.club && `<span class="bk club">${esc(b.club)}${b.room && !/duty/i.test(b.club) ? ` · ${esc(b.room)}` : ""}</span>`].filter(Boolean).join("");
}

let breakEdit = null; // "<date>_<periodId>" whose form is open on the day view

function breakSlot(d, pat, p, now, time) {
  const b = breakInfo(pat, d, p);
  const k = `${iso(d)}_${p.id}`;
  const day = DAY_NAMES[dow(d)];
  if (breakEdit === k) {
    return `<div class="slot breakslot editing ${now ? "now" : ""}">${time}<form class="card bkform" data-bk="${pat.id}|${dow(d)}|${esc(p.id)}">
      <span class="cls">${esc(p.label)}</span>
      <label class="field"><span>On duty at (leave empty if not)</span><input name="duty" value="${esc(b.duty)}" placeholder="Canteen, Field, Main corridor..." /></label>
      <label class="field"><span>Club or intervention (leave empty if none)</span><input name="club" value="${esc(b.club)}" placeholder="Coding club, Y11 intervention..." /></label>
      <label class="field"><span>Room</span><input name="room" value="${esc(b.room)}" placeholder="Room for the club" /></label>
      <p class="muted small">This repeats every ${esc(day)}.</p>
      <div class="btnrow"><button class="btn small">Save</button><button type="button" class="btn ghost small" data-action="bk-cancel">Cancel</button></div>
    </form></div>`;
  }
  const badges = breakBadges(b);
  return `<div class="slot breakslot ${badges ? "busy" : ""} ${now ? "now" : ""}">${time}
    <span class="card"><span class="row1"><span class="cls">${esc(p.label)}</span><button type="button" class="linkbtn small" data-action="bk-edit" data-k="${k}">${badges ? "Change" : "Add a duty or club"}</button></span>
    ${badges ? `<span class="bks">${badges}</span>` : ""}</span>
    ${now ? `<span class="nowtag">Now</span>` : ""}</div>`;
}

// A break cell in the week view: only shows something when there's a duty or club.
function breakWeekCell(d, pat, p) {
  const badges = breakBadges(breakInfo(pat, d, p));
  return `<td class="brkcell">${badges ? `<a class="bks" href="#/today/${iso(d)}">${badges}</a>` : ""}</td>`;
}

function handleBreakAction(act, el) {
  if (act === "bk-edit") { breakEdit = el.dataset.k; route(); return true; }
  if (act === "bk-cancel") { breakEdit = null; route(); return true; }
  return false;
}

function handleBreakSubmit(e) {
  const f = e.target.closest("[data-bk]");
  if (!f) return false;
  e.preventDefault();
  const [patId, day, ...rest] = f.dataset.bk.split("|");
  const pid = rest.join("|");
  const pat = setup().patterns.find((x) => String(x.id) === patId);
  if (!pat) return true;
  const key = `${day}_${pid}`;
  const v = { duty: f.duty.value.trim(), club: f.club.value.trim(), room: f.room.value.trim() };
  if (v.duty || v.club) pat.grid[key] = v; else delete pat.grid[key];
  saveSetup();
  breakEdit = null;
  route();
  toast(v.duty || v.club ? `Saved for every ${DAY_NAMES[Number(day)]}.` : `Cleared for every ${DAY_NAMES[Number(day)]}.`);
  return true;
}
