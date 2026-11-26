/* ============================================================================
   FITTER LOGINS
   A fitter (team member with the "Fitter" role) only sees their own jobs:
   their diary of fittings, surveys and snag visits, the spec of what they're
   fitting, and photos. They can add photos, log snags, do the survey, mark a
   visit complete and send damage reports to the supplier. Prices, the
   pipeline, payments, invoices, reports and settings stay with the office.
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const BK = require("./bookings");

D.addCol("leads", "visit_done", "TEXT"); // {"Survey": iso, "Snag visit": iso, "Fitting": iso}

const fitterOf = req => { const id = +req.get("x-user") || 0; const u = id ? CRM.getUser(id) : null; return u && u.role === "Fitter" ? u : null; };

// What a fitter's phone is allowed to call. Everything else answers 403.
const ALLOW = [
  ["GET", /^\/api\/(config|catalog|accounts|crm\/meta|users|integrations|myday|myweek|remakes)$/],
  ["GET", /^\/api\/leads\/[^/]+\/survey-start$/],
  ["POST", /^\/api\/leads\/[^/]+\/(files|survey|snags|snags\/\d+\/toggle|signoff|remakes|visit-done)$/],
];

/** The job as a fitter sees it: no prices, payments, margins, invoices or history. */
function safeJob(j) {
  const keep = ["ref", "name", "address", "postcode", "phone", "access_notes", "order_spec", "survey", "sign_off", "stage", "visit", "visitAt", "visitDone", "snags", "openSnags"];
  const out = Object.fromEntries(keep.map(k => [k, j[k]]));
  out.areas = j.quote && j.quote.areas ? j.quote.areas : null; // roofing: what's being done (no prices)
  out.fitter = j.fitter ? { id: j.fitter.id, name: j.fitter.name } : null;
  out.order = j.order ? { ref: j.order.ref, status: j.order.status, delivery_date: j.order.delivery_date } : null;
  out.files = (j.files || []).filter(f => /^image\//.test(f.mime) && ["photo", "after", "snag", "remake"].includes(f.kind));
  return out;
}

const doneMap = l => { try { return JSON.parse(l.visit_done || "{}"); } catch { return {}; } };

/** One day of visits for a person, with "done" ticks. */
function day(accountId, userId, dateISO, fitter) {
  return CRM.myDay(accountId, userId, dateISO).filter(j => {
    if (!fitter) return true;
    // a fitter only sees visits booked for them, never unassigned work
    const raw = CRM.rawLead(j.ref);
    return j.visit === "Survey" ? (raw.appt_user_id || raw.owner_id) === userId : raw.fitter_id === userId;
  }).map(j => {
    const raw = CRM.rawLead(j.ref);
    const done = doneMap(raw);
    const visitDone = j.visit === "Fitting" ? (j.sign_off ? j.sign_off.at : done.Fitting || null) : done[j.visit] || null;
    const job = { ...j, visitDone };
    return fitter ? safeJob(job) : job;
  });
}

/** Seven days from the given date, for the fitter's week view. */
function week(accountId, userId, fromISO, fitter) {
  const start = fromISO ? new Date(fromISO) : new Date(); start.setHours(12, 0, 0, 0);
  const out = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getTime() + i * 864e5);
    const iso = d.toISOString().slice(0, 10);
    out.push({ date: iso, jobs: day(accountId, userId, iso, fitter) });
  }
  // the fitter's own diary entries (e.g. "collect trims from the trade counter")
  const to = new Date(start.getTime() + 7 * 864e5);
  const from = new Date(start); from.setHours(0, 0, 0, 0);
  const own = BK.calendar(accountId, from.toISOString(), to.toISOString(), userId).filter(e => e.kind === "custom" && e.user === userId);
  for (const e of own) { const k = new Date(e.at).toISOString().slice(0, 10); const d = out.find(x => x.date === k); if (d) d.notes = (d.notes || []).concat({ title: e.title, at: e.at, allDay: !!e.allDay }); }
  return out;
}

/** Marks a survey or snag visit as done (fittings are done through sign-off). */
function visitDone(ref, visit, userId, { notes, photos = [] } = {}) {
  const l = CRM.rawLead(ref); if (!l) throw new Error("Job not found");
  if (!["Survey", "Snag visit", "Fitting"].includes(visit)) throw new Error("Unknown visit");
  for (const [i, p] of photos.slice(0, 12).entries()) CRM.saveFile({ accountId: l.account_id, leadId: l.id, kind: "after", name: `${visit.toLowerCase().replace(/\s+/g, "-")}-${i + 1}.jpg`, dataUrl: p });
  const done = doneMap(l); done[visit] = new Date().toISOString();
  CRM.setCols(l.id, { visit_done: JSON.stringify(done), updated_at: new Date().toISOString() });
  const u = userId ? CRM.getUser(userId) : null;
  const n = String(notes || "").trim().slice(0, 600);
  if (visit === "Fitting" && ["order", "in_stock", "date_confirmed"].includes(l.stage)) CRM.setStage(l.ref, "completed", { userId, note: "Marked complete by the fitter (no signature)" });
  CRM.addEvent(l.id, "job", `${visit} marked complete${u ? " by " + u.name : ""}${photos.length ? ` with ${photos.length} photo${photos.length > 1 ? "s" : ""}` : ""}${n ? `: "${n}"` : ""}`, new Date().toISOString(), userId);
  return { ok: true };
}

function guard(app) {
  app.use((req, res, next) => {
    if (!req.path.startsWith("/api/")) return next();
    const f = fitterOf(req); if (!f) return next();
    req.fitter = f;
    if (ALLOW.some(([m, re]) => m === req.method && re.test(req.path))) return next();
    res.status(403).json({ error: "That's for the office. Fitters only see their own jobs." });
  });
  const run = fn => (req, res) => { try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
  const acct = req => { const a = D.getAccount(req.query.account || (req.body && req.body.accountCode) || ""); if (!a) throw new Error("Choose an installer account"); return a; };
  const own = req => { const a = acct(req); const l = CRM.rawLead(req.params.ref); if (!l || l.account_id !== a.id) throw new Error("Job not found"); return l; };
  // A fitter always gets their own diary, whatever user they ask for.
  app.get("/api/myday", (req, res, next) => {
    if (!req.fitter) return next();
    run(r => day(acct(r).id, r.fitter.id, r.query.date, true))(req, res);
  });
  app.get("/api/myweek", run(req => { const u = req.fitter ? req.fitter.id : (req.query.user ? +req.query.user : null); return week(acct(req).id, u, req.query.from, !!req.fitter); }));
  app.post("/api/leads/:ref/visit-done", run(req => { const l = own(req); return visitDone(l.ref, req.body.visit, req.fitter ? req.fitter.id : (+req.get("x-user") || null), req.body || {}); }));
  // Company list without the money (what each installer spends with the supplier)
  app.get("/api/accounts", (req, res, next) => {
    if (!req.fitter) return next();
    res.json(D.getAccounts().map(a => ({ code: a.code, name: a.name, pro: a.pro })));
  });
  // Lead actions answer a fitter with just "ok", never the full customer record (which carries prices).
  app.use("/api/leads/:ref", (req, res, next) => {
    if (!req.fitter || req.method !== "POST") return next();
    const json = res.json.bind(res);
    res.json = body => json(body && body.error ? body : { ok: true, files: body && body.files ? body.files.filter(x => /^image\//.test(x.mime)).slice(0, 1) : undefined });
    next();
  });
}

module.exports = { guard, day, week, visitDone, safeJob, fitterOf };
