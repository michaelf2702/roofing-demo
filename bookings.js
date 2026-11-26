/* ============================================================================
   DIARY: the hourly calendar. Adds start/end times and who's going to every
   timed entry, books new ones from an empty slot, moves them when dragged,
   and warns when someone is double-booked.
   Booking a first appointment / survey / fitting also moves the customer on.
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const db = D.db;

// How long each kind of visit lasts, and who it belongs to
D.addCol("leads", "appt_mins", "INTEGER");
D.addCol("leads", "appt_user_id", "INTEGER");
D.addCol("leads", "fit_mins", "INTEGER");
D.addCol("leads", "snag_mins", "INTEGER");

const MIN = 6e4;
const TYPES = {
  appointment: "1st appointment", survey: "Survey", fitting: "Installation", snag: "Snag", followup: "Follow up appointment", custom: "Other",
};
// a fitting stored at midnight (London) is an "all day" fitting; anything else has a start time
const isMidnight = iso => { const d = new Date(iso); const h = d.getUTCHours(), m = d.getUTCMinutes(); return m === 0 && (h === 0 || h === 23); };

/** The calendar with start, end, minutes and person on every timed entry. */
function calendar(accountId, fromISO, toISO, userId = null) {
  const evs = CRM.calendar(accountId, fromISO, toISO, null);
  const leads = new Map(db.prepare("SELECT * FROM leads WHERE account_id = ?").all(accountId).map(l => [l.ref, l]));
  const users = new Map(CRM.listUsers(accountId).map(u => [u.id, u]));
  const custom = new Map(db.prepare("SELECT * FROM cal_events WHERE account_id = ?").all(accountId).map(e => [e.id, e]));
  for (const e of evs) {
    const l = e.ref ? leads.get(e.ref) : null;
    if (e.kind === "appointment" && l) { e.mins = l.appt_mins || 60; e.user = l.appt_user_id || l.owner_id || null; e.sub = l.board === "install" ? "survey" : "appointment"; }
    else if (e.kind === "fitting" && l) { if (!isMidnight(e.at)) { e.allDay = false; e.mins = l.fit_mins || 480; } e.user = l.fitter_id || null; }
    else if (e.kind === "snag" && l) { e.mins = l.snag_mins || 60; e.user = l.fitter_id || null; }
    else if (e.kind === "custom") { const c = custom.get(e.id); e.mins = c && c.end_at ? Math.max(15, Math.round((new Date(c.end_at) - new Date(c.start_at)) / MIN)) : 60; }
    else if (e.kind === "social") { e.mins = 30; }
    if (!e.allDay) { e.mins = e.mins || 60; e.end = new Date(new Date(e.at).getTime() + e.mins * MIN).toISOString(); e.late = !e.done && new Date(e.end).getTime() < Date.now(); }
    const u = e.user && users.get(e.user); if (u) { e.userName = u.name; e.userColour = u.colour; }
  }
  return userId ? evs.filter(e => !e.user || e.user === +userId) : evs;
}

/** Timed entries for one person that overlap [start, end). */
function clashes(accountId, startISO, mins, userId, exclude = {}) {
  if (!userId) return [];
  const s = new Date(startISO).getTime(), e = s + mins * MIN;
  const day = new Date(s); day.setUTCHours(0, 0, 0, 0);
  return calendar(accountId, new Date(day.getTime() - 864e5).toISOString(), new Date(day.getTime() + 2 * 864e5).toISOString())
    .filter(x => !x.allDay && x.user === +userId && x.kind !== "social")
    .filter(x => !(exclude.ref && x.ref === exclude.ref && x.kind === exclude.kind) && !(exclude.id && x.kind === "custom" && x.id === exclude.id))
    .filter(x => new Date(x.at).getTime() < e && new Date(x.end).getTime() > s)
    .map(x => ({ title: x.title, at: x.at, end: x.end, kind: x.kind }));
}
function clashError(list, who) {
  const err = new Error(`${who ? who + (list.length > 1 ? " already has " + list.length + " things" : " is already booked") : (list.length > 1 ? "There are already " + list.length + " things" : "There's already something")} at that time: ${list.map(c => `${c.title} (${CRM.fmtWhen(c.at).split(", ").pop()})`).join("; ")}`);
  err.status = 409; err.clashes = list; return err;
}

function ownLead(accountId, ref) { const l = CRM.rawLead(ref); if (!l || l.account_id !== accountId) throw new Error("Choose a customer"); return l; }
const set = (id, cols) => CRM.setCols(id, cols);

/**
 * Book from an empty slot. body: { type, ref | name, start, mins, user_id, title, force }
 * Returns { ok, ref, kind } or throws a 409 with the clashes.
 */
function book(accountId, body, actor = null) {
  const type = body.type;
  if (!TYPES[type]) throw new Error("Choose what you're booking");
  const start = new Date(body.start); if (isNaN(start)) throw new Error("Choose a time");
  const mins = Math.max(15, Math.min(720, Math.round(+body.mins || 60)));
  const userId = body.user_id ? +body.user_id : null;
  if (userId && !CRM.listUsers(accountId).some(u => u.id === userId)) throw new Error("Choose who's going");
  const who = userId ? CRM.getUser(userId).name.split(" ")[0] : null;

  if (type === "custom") {
    const title = String(body.title || "").trim(); if (!title) throw new Error("Add a title");
    if (!body.force) { const c = clashes(accountId, start.toISOString(), mins, userId); if (c.length) throw clashError(c, who); }
    CRM.addCalEvent(accountId, { title, start: start.toISOString(), end: new Date(start.getTime() + mins * MIN).toISOString(), user_id: userId });
    return { ok: true, kind: "custom" };
  }

  // follow up appointment: a timed visit for any customer, kept as a calendar entry and logged on their record
  if (type === "followup") {
    const fl = ownLead(accountId, body.ref);
    if (!body.force) { const c = clashes(accountId, start.toISOString(), mins, userId); if (c.length) throw clashError(c, who); }
    CRM.addCalEvent(accountId, { title: `Follow up appointment: ${fl.name}`, start: start.toISOString(), end: new Date(start.getTime() + mins * MIN).toISOString(), user_id: userId });
    CRM.addEvent(fl.id, "appointment", `Follow up appointment booked for ${CRM.fmtWhen(start)}${who ? " with " + who : ""}`, new Date().toISOString(), actor);
    return { ok: true, kind: "custom", ref: fl.ref };
  }
  // the customer: an existing one, or a brand-new enquiry typed straight into the booking box
  let l;
  if (body.ref) l = ownLead(accountId, body.ref);
  else if (type === "appointment" && String(body.name || "").trim()) {
    const created = CRM.createLead(accountId, { name: body.name, phone: body.phone || "", address: body.address || "", source: body.source || "Phone call", owner_id: userId }, { userId: actor });
    l = CRM.rawLead(created.ref);
  } else throw new Error("Choose a customer");

  const kind = type === "survey" ? "appointment" : type;
  if (!body.force) { const c = clashes(accountId, start.toISOString(), mins, userId, { ref: l.ref, kind }); if (c.length) throw clashError(c, who); }
  const whoText = who ? ` with ${who}` : "";

  if (type === "appointment") {
    if (l.board !== "prospects") throw new Error(`${l.name} is already won. Book a survey instead`);
    set(l.id, { appointment_at: start.toISOString(), appt_mins: mins, appt_user_id: userId, owner_id: l.owner_id || userId, updated_at: new Date().toISOString() });
    CRM.addEvent(l.id, "appointment", `First appointment booked for ${CRM.fmtWhen(start)}${whoText}`, new Date().toISOString(), actor);
    if (["enquiry", "lost"].includes(l.stage)) CRM.setStage(l.ref, "appointment", { userId: actor });
  } else if (type === "survey") {
    if (l.board !== "install") throw new Error(`Mark ${l.name} as won first, then book the survey`);
    set(l.id, { appointment_at: start.toISOString(), appt_mins: mins, appt_user_id: userId, updated_at: new Date().toISOString() });
    CRM.addEvent(l.id, "appointment", `Survey booked for ${CRM.fmtWhen(start)}${whoText}`, new Date().toISOString(), actor);
  } else if (type === "fitting") {
    if (l.board !== "install") throw new Error(`Mark ${l.name} as won first, then book the fitting`);
    set(l.id, { fit_mins: mins });
    CRM.setJob(l.ref, { fit_date: start.toISOString(), ...(userId ? { fitter_id: userId } : {}) }, actor);
  } else if (type === "snag") {
    if (l.board !== "install") throw new Error(`Snag visits are for jobs on Orders / Installation`);
    set(l.id, { snag_mins: mins, ...(userId && !l.fitter_id ? { fitter_id: userId } : {}) });
    CRM.setJob(l.ref, { snag_visit: start.toISOString() }, actor);
    const fresh = CRM.rawLead(l.ref);
    if (fresh.stage === "completed") CRM.setStage(l.ref, "snags", { userId: actor, quiet: true });
  }
  return { ok: true, ref: l.ref, kind };
}

/** Drag an entry to a new time (and optionally a new person). Keeps its length. */
function move(accountId, body, actor = null) {
  const start = new Date(body.start); if (isNaN(start)) throw new Error("Choose a time");
  const kind = body.kind;
  if (kind === "custom") {
    const c = db.prepare("SELECT * FROM cal_events WHERE id = ? AND account_id = ?").get(+body.id, accountId); if (!c) throw new Error("Entry not found");
    const mins = c.end_at ? Math.round((new Date(c.end_at) - new Date(c.start_at)) / MIN) : 60;
    const userId = body.user_id !== undefined ? (body.user_id ? +body.user_id : null) : c.user_id;
    if (!body.force) { const cl = clashes(accountId, start.toISOString(), mins, userId, { id: c.id }); if (cl.length) throw clashError(cl, userId && CRM.getUser(userId).name.split(" ")[0]); }
    db.prepare("UPDATE cal_events SET start_at = ?, end_at = ?, user_id = ? WHERE id = ?").run(start.toISOString(), new Date(start.getTime() + mins * MIN).toISOString(), userId, c.id);
    return { ok: true };
  }
  const l = ownLead(accountId, body.ref);
  const type = kind === "appointment" ? (l.board === "install" ? "survey" : "appointment") : kind;
  if (!["appointment", "survey", "fitting", "snag"].includes(type)) throw new Error("That entry can't be moved here");
  const mins = type === "fitting" ? l.fit_mins || 480 : type === "snag" ? l.snag_mins || 60 : l.appt_mins || 60;
  const curUser = type === "fitting" || type === "snag" ? l.fitter_id : l.appt_user_id || l.owner_id;
  const userId = body.user_id !== undefined ? (body.user_id ? +body.user_id : null) : curUser;
  return book(accountId, { type, ref: l.ref, start: start.toISOString(), mins, user_id: userId, force: body.force }, actor);
}

/** Customers that make sense for each kind of booking. */
function bookable(accountId) {
  const rows = db.prepare("SELECT ref, name, address, board, stage FROM leads WHERE account_id = ? AND stage != 'lost' ORDER BY updated_at DESC").all(accountId);
  return {
    appointment: rows.filter(r => r.board === "prospects"),
    survey: rows.filter(r => r.board === "install"),
    fitting: rows.filter(r => r.board === "install" && ["survey", "order", "in_stock", "date_confirmed"].includes(r.stage)),
    snag: rows.filter(r => r.board === "install" && ["date_confirmed", "completed", "snags"].includes(r.stage)),
    followup: rows,
  };
}

module.exports = { calendar, clashes, book, move, bookable, TYPES };
