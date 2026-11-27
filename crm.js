/* ============================================================================
   INSTALLER CRM v2 (Pro). Each installer company's own homeowner customers.
   Three boards, plus an optional one for jobs bought from other suppliers:
     Prospects:              Enquiry → First appointment → Quoted → Follow up 1/2/3 → On hold   (+ Won / Lost)
     Orders / Installation:  Survey → Order → In stock → Date confirmed → Completed → Snags
     Payment:                Invoice → Check payment → Payment plan → Complete
     Other suppliers:        Quote requested → Quote received → Ordered → Delivered → Fitted → Complete
   Won customers move to Survey. Lost ones go into the Lost file.
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const D = require("./db");
const P = require("./pricing");
const C = require("./catalog");
const db = D.db;

const FILE_DIR = path.join(D.DATA_DIR, "files");
fs.mkdirSync(FILE_DIR, { recursive: true });
const DAY = 864e5;
const nowISO = () => new Date().toISOString();
const token = (n = 12) => crypto.randomBytes(n).toString("hex");

/* ---------------- boards & stages ---------------- */
const TRADE = require("./trade");
const SL = k => TRADE.stages[k] || k;
const BOARDS = [
  ["prospects", TRADE.boards.prospects, ["enquiry", "appointment", "quoted", "fu1", "fu2", "fu3", "on_hold"].map(k => [k, SL(k)])],
  ["install", TRADE.boards.install, ["survey", "order", "in_stock", "date_confirmed", "completed", "snags"].map(k => [k, SL(k)])],
  ["payment", TRADE.boards.payment, ["invoice", "check_payment", "payment_plan", "complete"].map(k => [k, SL(k)])],
  ["other", TRADE.boards.other, [["o_requested", "Quote requested"], ["o_quoted", "Quote received"], ["o_ordered", "Ordered"], ["o_delivered", "Delivered"], ["o_fitted", "Done"], ["o_complete", "Complete"]]],
];
const STAGE_LABEL = { lost: "Lost", won: "Won" };
const STAGE_BOARD = { lost: "prospects" };
BOARDS.forEach(([b, , st]) => st.forEach(([k, l]) => { STAGE_LABEL[k] = l; STAGE_BOARD[k] = b; }));
const FIRST = Object.fromEntries(BOARDS.map(([b, , st]) => [b, st[0][0]]));
const PROSPECT_OPEN = BOARDS[0][2].map(s => s[0]);

const SOURCES = TRADE.sources;
const INTERESTS = TRADE.interests;
const ROLES = ["Owner", "Office", "Sales", "Surveyor", "Fitter"]; /* "Fitter" = the trade's workers (roofers) */
const REMAKE_ISSUES = ["Damaged in transit", "Wrong size", "Wrong colour", "Glass cracked or scratched", "Hardware missing", "Wrong opener / handing", "Other"];
const REMAKE_STATUS = [["reported", "Reported"], ["accepted", "Accepted"], ["in_production", "In production"], ["dispatched", "Dispatched"], ["resolved", "Resolved"]];

/** Everything the order form offers, in Direct Trade's own words (from their order forms). */
const ORDER_OPTIONS = {
  frameStyle: ["Rustique (Ovolo bead)", "Residence 7 (R7)", "Residence 9 (R9)", "Flush sash", "OMNIA flush sash", "System 10", "Stellar aluminium", "AluK aluminium"],
  outer: ["72mm outer", "84mm outer all round", "84mm outer T/B/L/R (see notes)"],
  bead: ["Ovolo", "Scotia", "Flat", "Putty"],
  glass: ["Supplied without glass (glass from CCG)", "Glazed by Direct Trade: tough all", "Glazed by Direct Trade: tough lower", "Glazed by Direct Trade: laminated"],
  pattern: ["Clear", "Stippolyte", "Minster", "Satin", "Taffeta", "Other (see notes)"],
  spacer: ["Black (standard)", "Graphite", "Other"],
  hardwareColour: ["White", "Chrome", "Black", "Gold", "Bright bronze", "Graphite"],
  handle: ["Inline (locking)", "Offset", "Monkey tail (antique black)", "Non-locking"],
  hinges: ["Egress side hung (fire escape)", "Easy clean restrictor 25mm", "Egress + easy clean (bottom hinge)", "Standard"],
  restrictors: ["None", "Child restrictors", "Restrictors on all openers"],
  lockType: ["MKII shootbolt (top spec)", "Espag", "Maco rail", "Guardian"],
  trickleVents: ["None", "2500EQA link vent", "4000EQA link vent", "5000EQA link vent", "Snap-on vent", "Printed vent"],
  ventPosition: ["In sash", "In 72/84mm head", "Transom drop"],
  transomDrop: ["400 STD", "600 STD", "615 STD", "Custom (see notes)"],
  wer: ["No rating", "WER A", "WER A+ (56mm only)"],
  sill: ["None", "85mm", "150mm", "180mm", "225mm"],
  drainage: ["Concealed", "Face drain", "150mm concealed", "Flat"],
  sillHorns: ["No horns", "Horns one end", "Horns both ends"],
  bars: ["None", "Georgian bar 18mm", "Georgian bar 25mm", "Astragal sculptured", "Astragal chamfered", "Lead diamond", "Lead square"],
  addOns: ["None", "15mm add-on", "30mm add-on", "45mm add-on"],
  doorType: ["Single door", "French doors: master left", "French doors: master right"],
  opening: ["Inward", "Outward"],
  midrail: ["850 STD (excl cill)", "Custom height (see notes)"],
  threshold: ["As outer", "Std Ali 30mm", "Stormguard low ali (silver)", "Stormguard low ali (gold)", "44mm Ali", "56mm PVCu", "Part M low threshold"],
  doorHandle: ["Lever/pad", "Lever/lever", "Offset L/L"],
  cylinder: ["Cylinder STD", "Anti bump/snap", "Thumb turn"],
  lock: ["Std lock", "Shootbolt lock", "Multipoint + 3-star cylinder"],
  doorHinge: ["SFS", "Pencil"],
  letterplate: ["None", "Standard", "Deluxe"],
  knocker: ["No", "Yes"],
  numerals: ["None", "Numerals on door"],
  spyhole: ["No", "Yes"],
  dogbolts: ["No", "Yes"],
  slider: ["Slider to inside on PVC threshold", "Slider to outside on ali low threshold"],
  bifoldConfig: ["Type 211", "Type 220", "Type 312", "Type 321", "Type 330", "Type 413", "Type 422", "Type 431", "Type 440", "Type 523", "Type 532", "Type 550", "Type 633"],
  bifoldOpening: ["Open out", "Open in"],
  foldDirection: ["Folding left", "Folding right", "Split both ways"],
  masterDoor: ["Left", "Right"],
  bifoldThreshold: ["Fully rebated", "Low threshold (non-weather rated)", "Rebated with integral cill (open out only)"],
  bayStyle: ["Not a bay", "2 sided bay", "3 sided bay", "4 sided bay", "5 sided bay", "6 sided bay", "7 sided bay", "Flat to bow replacement"],
  bayPoles: ["None", "Plain", "Sculptured pole covers"],
  loadBearing: ["No", "Yes"],
  bowCanopy: ["No", "Yes"],
  bayInsulated: ["No", "Yes"],
};
const ORDER_TEXT_FIELDS = ["panelLayout", "ral", "supplier", "facets", "stringLine", "brickOpening"];
const SPEC_KEYS = Object.keys(ORDER_OPTIONS);

/* ---------------- tables ---------------- */
db.exec(`CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)`);
const kvGet = k => (db.prepare("SELECT value FROM kv WHERE key = ?").get(k) || {}).value;
const kvSet = (k, v) => db.prepare("INSERT INTO kv (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, String(v));

// v1 of the CRM (one board + jobs) is replaced: clear its demo data once, then re-seed in the new shape.
if (kvGet("crm_version") !== "2" && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='leads'").get()) {
  const refs = db.prepare("SELECT quote_ref FROM leads WHERE quote_ref IS NOT NULL").all().map(r => r.quote_ref);
  for (const ref of refs) {
    const q = db.prepare("SELECT id FROM quotes WHERE ref = ?").get(ref); if (!q) continue;
    db.prepare("DELETE FROM orders WHERE quote_id = ?").run(q.id);
    db.prepare("DELETE FROM quote_events WHERE quote_id = ?").run(q.id);
    db.prepare("DELETE FROM quotes WHERE id = ?").run(q.id);
  }
  db.exec("DROP TABLE IF EXISTS lead_events; DROP TABLE IF EXISTS leads;");
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, account_id INTEGER, name TEXT, role TEXT, phone TEXT, colour TEXT);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY, ref TEXT UNIQUE, account_id INTEGER REFERENCES accounts(id),
  board TEXT, stage TEXT, name TEXT, phone TEXT, email TEXT, address TEXT, postcode TEXT, source TEXT, interests TEXT,
  value REAL DEFAULT 0, appointment_at TEXT, quote_ref TEXT, supplier_name TEXT,
  owner_id INTEGER, fitter_id INTEGER, won_at TEXT, lost_at TEXT, lost_reason TEXT,
  fit_date TEXT, snag_visit TEXT, access_notes TEXT, order_spec TEXT, survey TEXT,
  fensa_due TEXT, fensa_ref TEXT, fensa_done_at TEXT, review_sent_at TEXT,
  proposal_token TEXT, signed_at TEXT, signed_name TEXT, signature TEXT, sign_off TEXT,
  created_at TEXT, updated_at TEXT, stage_at TEXT
);
CREATE TABLE IF NOT EXISTS lead_events (id INTEGER PRIMARY KEY, lead_id INTEGER, type TEXT, text TEXT, user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS files (id INTEGER PRIMARY KEY, account_id INTEGER, lead_id INTEGER, kind TEXT, name TEXT, file TEXT, mime TEXT, size INTEGER, public_token TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY, lead_id INTEGER, label TEXT, amount REAL, due_date TEXT, paid_at TEXT, method TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS invoices (id INTEGER PRIMARY KEY, account_id INTEGER, lead_id INTEGER, number TEXT, data TEXT, created_at TEXT, sent_at TEXT);
CREATE TABLE IF NOT EXISTS snags (id INTEGER PRIMARY KEY, lead_id INTEGER, text TEXT, file_id INTEGER, done_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS remakes (id INTEGER PRIMARY KEY, ref TEXT UNIQUE, account_id INTEGER, lead_id INTEGER, order_ref TEXT, item TEXT, issue TEXT, detail TEXT, file_id INTEGER, status TEXT, supplier_note TEXT, created_at TEXT, updated_at TEXT);
CREATE TABLE IF NOT EXISTS cal_events (id INTEGER PRIMARY KEY, account_id INTEGER, title TEXT, start_at TEXT, end_at TEXT, user_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS settings (account_id INTEGER PRIMARY KEY, data TEXT);
CREATE TABLE IF NOT EXISTS social_posts (id INTEGER PRIMARY KEY, account_id INTEGER, lead_id INTEGER, job_note TEXT, photos TEXT, caption TEXT, scheduled_at TEXT, status TEXT, fb_id TEXT, ig_id TEXT, error TEXT, published_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS emails (id INTEGER PRIMARY KEY, account_id INTEGER, uid TEXT, direction TEXT, from_addr TEXT, from_name TEXT, to_addr TEXT, subject TEXT, body TEXT, date TEXT, unread INTEGER DEFAULT 0, lead_id INTEGER, status TEXT, demo INTEGER DEFAULT 0, message_id TEXT, UNIQUE(account_id, uid));
`);

/* ---------------- settings (per installer) ---------------- */
const DEFAULT_TEMPLATES_BASE = {
  fu1: { label: "Follow up 1", subject: "Your quote from {company}", body: "Hi {first_name},\n\nJust checking you received our quote for your {items} at {address}. The total comes to {price} fully fitted.\n\nHappy to answer any questions or pop round again if that helps.\n\nThanks,\n{sender}\n{company} · {company_phone}" },
  fu2: { label: "Follow up 2", subject: "Any questions about your new {items}?", body: "Hi {first_name},\n\nI wanted to see if you'd had a chance to look over your quote ({price}). If you'd like to see colour samples or talk through options, just reply to this email and I'll sort it.\n\nKind regards,\n{sender}\n{company}" },
  fu3: { label: "Follow up 3", subject: "Shall we pencil you in?", body: "Hi {first_name},\n\nOur fitting diary is filling up for the next few weeks. If you'd like to go ahead with your {items}, reply to this email and we'll get you booked in. If now isn't the right time, no problem at all, just let me know.\n\nThanks again,\n{sender}\n{company}" },
  order: { label: "Update: order placed", subject: "Your order is in", body: "Hi {first_name},\n\nGood news: your {items} have been ordered and are going into production. We'll be in touch to confirm your fitting date as soon as they arrive.\n\n{company}" },
  date: { label: "Update: fitting date confirmed", subject: "Your fitting date: {fit_date}", body: "Hi {first_name},\n\nYour fitting is confirmed for {fit_date}. Our team will arrive between 8 and 9am. Please clear the window sills and make sure we can get to each window.\n\nSee you then,\n{company}" },
  fitted: { label: "Update: fitted", subject: "All fitted", body: "Hi {first_name},\n\nThanks for having us. Your new {items} are all fitted. If anything isn't quite right, just reply to this email and we'll come back and sort it.\n\n{company}" },
  complete: { label: "Thank you + review request", subject: "Thank you from {company}", body: "Hi {first_name},\n\nThank you for choosing {company}. We hope you love your new {items}.\n\nIf you have a minute, a quick Google review would mean a lot to a local business like ours:\n{review_link}\n\nThanks again,\n{sender}" },
};
const DEFAULT_TEMPLATES = { ...DEFAULT_TEMPLATES_BASE, ...(TRADE.emails || {}) };
const DEFAULT_SETTINGS = {
  autoFollowUps: true, autoUpdates: true, reviewLink: "",
  followDays: { quoted: 3, fu1: 4, fu2: 7 },
  templates: DEFAULT_TEMPLATES,
  price: { window: 180, door: 250, french: 300, bifold: 450, disposal: 60, extras: 0, margin: 35, depositPct: 25 },
  brand: { colour: "#123a5a", tagline: "Local, family-run window and door specialists" },
  social: { time: "19:00", every: 1 },
  autoInvoices: { deposit: true, final: true, send: true, reminders: true, dueDays: 14, depositDays: 7 },
};
function getSettings(accountId) {
  const row = db.prepare("SELECT data FROM settings WHERE account_id = ?").get(accountId);
  const s = row ? JSON.parse(row.data) : {};
  const out = { ...DEFAULT_SETTINGS, ...s };
  out.followDays = { ...DEFAULT_SETTINGS.followDays, ...(s.followDays || {}) };
  out.price = { ...DEFAULT_SETTINGS.price, ...(s.price || {}) };
  out.brand = { ...DEFAULT_SETTINGS.brand, ...(s.brand || {}) };
  out.social = { ...DEFAULT_SETTINGS.social, ...(s.social || {}) };
  out.autoInvoices = { ...DEFAULT_SETTINGS.autoInvoices, ...(s.autoInvoices || {}) };
  out.templates = Object.fromEntries(Object.entries(DEFAULT_TEMPLATES).map(([k, t]) => [k, { ...t, ...((s.templates || {})[k] || {}) }]));
  return out;
}
function saveSettings(accountId, patch) {
  const cur = getSettings(accountId);
  const next = { ...cur };
  if (typeof patch.autoFollowUps === "boolean") next.autoFollowUps = patch.autoFollowUps;
  if (typeof patch.autoUpdates === "boolean") next.autoUpdates = patch.autoUpdates;
  if (patch.reviewLink !== undefined) next.reviewLink = String(patch.reviewLink).trim().slice(0, 300);
  if (patch.followDays) for (const k of ["quoted", "fu1", "fu2"]) if (patch.followDays[k] !== undefined) next.followDays[k] = Math.max(1, Math.min(60, Math.round(+patch.followDays[k] || 1)));
  if (patch.price) for (const k of Object.keys(DEFAULT_SETTINGS.price)) if (patch.price[k] !== undefined) next.price[k] = Math.max(0, Math.min(k === "margin" || k === "depositPct" ? 300 : 100000, +patch.price[k] || 0));
  if (patch.brand) { if (patch.brand.colour && /^#[0-9a-f]{6}$/i.test(patch.brand.colour)) next.brand.colour = patch.brand.colour; if (patch.brand.tagline !== undefined) next.brand.tagline = String(patch.brand.tagline).slice(0, 120); }
  if (patch.social) { if (/^\d\d:\d\d$/.test(patch.social.time || "")) next.social.time = patch.social.time; if (patch.social.every) next.social.every = Math.max(1, Math.min(7, +patch.social.every)); }
  if (patch.autoInvoices) { const a = patch.autoInvoices; for (const k of ["deposit", "final", "send", "reminders"]) if (typeof a[k] === "boolean") next.autoInvoices[k] = a[k];
    if (a.dueDays !== undefined) next.autoInvoices.dueDays = Math.max(0, Math.min(90, Math.round(+a.dueDays || 0))); if (a.depositDays !== undefined) next.autoInvoices.depositDays = Math.max(0, Math.min(90, Math.round(+a.depositDays || 0))); }
  if (patch.templates) for (const [k, t] of Object.entries(patch.templates)) if (DEFAULT_TEMPLATES[k] && t) next.templates[k] = { ...next.templates[k], subject: String(t.subject ?? next.templates[k].subject).slice(0, 200), body: String(t.body ?? next.templates[k].body).slice(0, 5000) };
  db.prepare("INSERT INTO settings (account_id, data) VALUES (?,?) ON CONFLICT(account_id) DO UPDATE SET data = excluded.data").run(accountId, JSON.stringify(next));
  return next;
}

/* ---------------- users (team) ---------------- */
const listUsers = accountId => db.prepare("SELECT * FROM users WHERE account_id = ? ORDER BY CASE role WHEN 'Owner' THEN 0 WHEN 'Office' THEN 1 WHEN 'Sales' THEN 2 WHEN 'Surveyor' THEN 3 ELSE 4 END, name").all(accountId);
const getUser = id => id ? db.prepare("SELECT * FROM users WHERE id = ?").get(id) : null;
const COLOURS = ["#1d5683", "#d9752b", "#1e7a4a", "#7a4bb3", "#b03a2e", "#0f7c8c", "#9a6a00"];
function addUser(accountId, { name, role, phone }) {
  const n = String(name || "").trim().slice(0, 80); if (!n) throw new Error("Add a name");
  const r = ROLES.includes(role) ? role : "Fitter";
  const count = db.prepare("SELECT COUNT(*) AS n FROM users WHERE account_id = ?").get(accountId).n;
  const id = Number(db.prepare("INSERT INTO users (account_id, name, role, phone, colour) VALUES (?,?,?,?,?)").run(accountId, n, r, String(phone || "").slice(0, 30), COLOURS[count % COLOURS.length]).lastInsertRowid);
  return getUser(id);
}
const removeUser = (accountId, id) => { db.prepare("UPDATE leads SET owner_id = NULL WHERE owner_id = ?").run(id); db.prepare("UPDATE leads SET fitter_id = NULL WHERE fitter_id = ?").run(id); db.prepare("DELETE FROM users WHERE id = ? AND account_id = ?").run(id, accountId); };

/* ---------------- files ---------------- */
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "audio/webm": "webm" };
function saveFile({ accountId, leadId = null, kind = "doc", name = "file", dataUrl }) {
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(dataUrl || "");
  if (!m) throw new Error("That file couldn't be read");
  const mime = m[1].toLowerCase();
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 12 * 1024 * 1024) throw new Error("Files must be under 12 MB");
  const ext = EXT[mime] || (String(name).split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "bin";
  const file = `${token(10)}.${ext}`;
  fs.writeFileSync(path.join(FILE_DIR, file), buf);
  const id = Number(db.prepare("INSERT INTO files (account_id, lead_id, kind, name, file, mime, size, public_token, created_at) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(accountId, leadId, kind, String(name).slice(0, 120), file, mime, buf.length, token(12), nowISO()).lastInsertRowid);
  return getFile(id);
}
const fileRow = f => f && { ...f, url: `/files/${f.id}/${encodeURIComponent(f.name)}`, publicUrl: `/pub/${f.public_token}` };
const getFile = id => fileRow(db.prepare("SELECT * FROM files WHERE id = ?").get(id));
const fileByToken = t => fileRow(db.prepare("SELECT * FROM files WHERE public_token = ?").get(String(t)));
const leadFiles = leadId => db.prepare("SELECT * FROM files WHERE lead_id = ? ORDER BY created_at DESC").all(leadId).map(fileRow);
const filePath = f => path.join(FILE_DIR, f.file);
const deleteFile = (accountId, id) => { const f = getFile(id); if (!f || f.account_id !== accountId) return; try { fs.unlinkSync(filePath(f)); } catch {} db.prepare("DELETE FROM files WHERE id = ?").run(id); };

/* ---------------- leads ---------------- */
function nextRef(prefix, table) {
  for (;;) { const ref = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`; if (!db.prepare(`SELECT 1 FROM ${table} WHERE ref = ?`).get(ref)) return ref; }
}
const addEvent = (leadId, type, text, at = nowISO(), userId = null) => db.prepare("INSERT INTO lead_events (lead_id, type, text, user_id, created_at) VALUES (?,?,?,?,?)").run(leadId, type, text, userId, at);
const getEvents = leadId => db.prepare("SELECT e.*, u.name AS user_name FROM lead_events e LEFT JOIN users u ON u.id = e.user_id WHERE lead_id = ? ORDER BY e.created_at DESC, e.id DESC").all(leadId);
const rawLead = ref => db.prepare("SELECT * FROM leads WHERE ref = ?").get(String(ref || "").toUpperCase());
const leadById = id => db.prepare("SELECT * FROM leads WHERE id = ?").get(id);
const touch = (id, at = nowISO()) => db.prepare("UPDATE leads SET updated_at = ? WHERE id = ?").run(at, id);
const setCols = (id, cols) => { const k = Object.keys(cols); if (!k.length) return; db.prepare(`UPDATE leads SET ${k.map(c => c + " = ?").join(", ")} WHERE id = ?`).run(...k.map(c => cols[c]), id); };

function orderFor(l) {
  if (!l.quote_ref) return null;
  return db.prepare("SELECT o.* FROM orders o JOIN quotes q ON q.id = o.quote_id WHERE q.ref = ?").get(l.quote_ref) || null;
}
const listPayments = leadId => db.prepare("SELECT * FROM payments WHERE lead_id = ? ORDER BY due_date IS NULL, due_date, id").all(leadId);

/** Suggested homeowner price from the supplier quote + the installer's fitting rates and margin. */
function suggestedPrice(accountId, quoteRef) {
  const q = quoteRef && D.getQuote(quoteRef); if (!q) return null;
  const s = getSettings(accountId).price;
  const pq = P.priceQuote(q.items, D.getAccount(q.account_id));
  const supply = pq.net + pq.delivery; // ex VAT
  if (q.items.every(it => it.type === "roof")) {
    const exVat = pq.sell, price = Math.round(exVat * 1.2 / 10) * 10;
    return { supply: P.r2(supply), supplyIncVat: pq.total, fitting: 0, disposal: 0, extras: 0, marginPct: supply ? Math.round((exVat - supply) / exVat * 100) : 0, margin: P.r2(exVat - supply), exVat: P.r2(exVat), price, units: {}, profit: P.r2(exVat - supply), fromPriceList: true };
  }
  const units = { window: 0, door: 0, french: 0, bifold: 0 };
  q.items.forEach(it => { const k = it.type === "composite" ? "door" : it.type; units[k] = (units[k] || 0) + (+it.qty || 1); });
  const fitting = units.window * s.window + units.door * s.door + units.french * s.french + units.bifold * s.bifold;
  const base = supply + fitting + s.disposal + s.extras;
  const margin = base * s.margin / 100;
  const exVat = base + margin;
  const price = Math.round(exVat * 1.2 / 10) * 10;
  return { supply: P.r2(supply), supplyIncVat: pq.total, fitting, disposal: s.disposal, extras: s.extras, marginPct: s.margin, margin: P.r2(margin), exVat: P.r2(exVat), price, units, profit: P.r2(price / 1.2 - supply) };
}

function dueInfo(l, settings, extra) {
  const st = l.stage, stageAt = new Date(l.stage_at).getTime();
  const fd = settings.followDays;
  let due = null, action = null;
  if (st === "enquiry") { due = new Date(l.created_at).getTime() + DAY; action = `Call to book the ${(TRADE.stages.appointment || "first appointment").toLowerCase()}`; }
  else if (st === "appointment") { due = l.appointment_at ? new Date(l.appointment_at).getTime() : stageAt + DAY; action = l.appointment_at ? TRADE.stages.appointment : `Book the ${TRADE.stages.appointment.toLowerCase()}`; }
  else if (st === "quoted") { due = stageAt + fd.quoted * DAY; action = "Follow up 1"; }
  else if (st === "fu1") { due = stageAt + fd.fu1 * DAY; action = "Follow up 2"; }
  else if (st === "fu2") { due = stageAt + fd.fu2 * DAY; action = "Follow up 3"; }
  else if (st === "fu3") { due = stageAt + 7 * DAY; action = "Final decision"; }
  else if (st === "survey") { due = l.appointment_at && new Date(l.appointment_at).getTime() > new Date(l.won_at || 0).getTime() ? new Date(l.appointment_at).getTime() : stageAt + 3 * DAY; action = "Survey, then fill in the order form"; }
  else if (st === "order") { if (extra.order) { due = new Date(extra.order.delivery_date).getTime(); action = extra.order.status === "dispatched" ? "Out for delivery" : "Delivery due"; } else { due = stageAt + DAY; action = "Send the order"; } }
  else if (st === "in_stock") { due = l.fit_date ? null : stageAt + 2 * DAY; action = l.fit_date ? null : "Book the start date"; }
  else if (st === "date_confirmed") { due = l.fit_date ? new Date(l.fit_date).getTime() : null; action = "Job day"; }
  else if (st === "completed") { if (!l.fensa_done_at && l.fensa_due) { due = new Date(l.fensa_due).getTime(); action = TRADE.certificate.label; } }
  else if (st === "snags") { due = l.snag_visit ? new Date(l.snag_visit).getTime() : stageAt + 3 * DAY; action = l.snag_visit ? "Snag visit" : "Book the snag visit"; }
  else if (st === "invoice") { due = stageAt + DAY; action = "Send the invoice"; }
  else if (st === "check_payment") { due = stageAt + 3 * DAY; action = "Check the payment has arrived"; }
  else if (st === "payment_plan") { const next = extra.payments.find(p => !p.paid_at && p.due_date); if (next) { due = new Date(next.due_date).getTime(); action = `${next.label} due`; } }
  if (due == null) return { due: null, dueAt: null, nextAction: action };
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const flag = due < start.getTime() ? "overdue" : due < start.getTime() + DAY ? "today" : null;
  return { dueAt: new Date(due).toISOString(), due: flag, nextAction: action };
}

/** Adds everything the screens need. Pass full=true for the customer page. */
function decorate(l, full = false) {
  if (!l) return null;
  const settings = getSettings(l.account_id);
  const lead = { ...l, interests: JSON.parse(l.interests || "[]"), stageLabel: STAGE_LABEL[l.stage], survey: l.survey ? JSON.parse(l.survey) : [], order_spec: l.order_spec ? JSON.parse(l.order_spec) : null, sign_off: l.sign_off ? JSON.parse(l.sign_off) : null };
  try { const sf = l.survey_form ? JSON.parse(l.survey_form) : null; lead.survey_signed = !!(sf && sf.customerSign); } catch { lead.survey_signed = false; }
  delete lead.survey_form;
  delete lead.signature;
  lead.signed = !!l.signed_at;
  const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
  if (q) {
    const pq = P.priceQuote(q.items, D.getAccount(q.account_id));
    lead.quote = { ref: q.ref, status: q.status, items: q.items.length, units: q.items.reduce((s, i) => s + (+i.qty || 1), 0), cost: pq.total, leadDays: pq.leadDays, summary: summariseItems(q.items) };
    if (q.items.some(i => i.type === "roof")) lead.quote.areas = q.items.filter(i => i.type === "roof").map(i => { const n = P.normalise(i); return { location: n.location, job: (TRADE.jobs[n.job] || {}).label || "", area: n.measure && n.measure.area, notes: n.notes, lines: n.lines.map(x => ({ label: x.label, qty: x.qty, unit: x.unit })) }; });
    lead.margin = l.value ? P.r2(l.value / 1.2 - (pq.net + pq.delivery)) : null;
  }
  const o = orderFor(l);
  lead.order = o ? { ref: o.ref, status: o.status, delivery_date: o.delivery_date, total: o.total } : null;
  const payments = listPayments(l.id);
  lead.paid = P.r2(payments.filter(p => p.paid_at).reduce((s, p) => s + p.amount, 0));
  lead.owed = P.r2(Math.max(0, (l.value || 0) - lead.paid));
  lead.latePayments = payments.filter(p => !p.paid_at && p.due_date && new Date(p.due_date) < new Date(new Date().toDateString())).length;
  Object.assign(lead, dueInfo(l, settings, { order: o, payments }));
  lead.daysInStage = Math.floor((Date.now() - new Date(l.stage_at).getTime()) / DAY);
  lead.owner = getUser(l.owner_id); lead.fitter = getUser(l.fitter_id);
  lead.openSnags = db.prepare("SELECT COUNT(*) AS n FROM snags WHERE lead_id = ? AND done_at IS NULL").get(l.id).n;
  if (l.fensa_due && !l.fensa_done_at) lead.fensaDays = Math.ceil((new Date(l.fensa_due) - Date.now()) / DAY);
  if (full) {
    lead.events = getEvents(l.id);
    lead.files = leadFiles(l.id);
    lead.payments = payments;
    lead.invoices = db.prepare("SELECT * FROM invoices WHERE lead_id = ? ORDER BY id DESC").all(l.id).map(i => ({ ...i, data: JSON.parse(i.data) }));
    lead.snags = db.prepare("SELECT s.*, f.public_token FROM snags s LEFT JOIN files f ON f.id = s.file_id WHERE s.lead_id = ? ORDER BY s.created_at").all(l.id).map(s => ({ ...s, photo: s.file_id ? `/files/${s.file_id}/snag.jpg` : null }));
    lead.remakes = db.prepare("SELECT * FROM remakes WHERE lead_id = ? ORDER BY id DESC").all(l.id).map(remakeRow);
    lead.suggested = suggestedPrice(l.account_id, l.quote_ref);
    lead.hasSignature = !!l.signature;
    if (o && o.spec) lead.order_spec = lead.order_spec || JSON.parse(o.spec);
  }
  return lead;
}
function summariseItems(items) {
  const roofs = items.filter(i => i.type === "roof");
  if (roofs.length) { const ls = roofs.map(i => { const j = (TRADE.jobs[i.job] || {}).label || "roofing"; return j.replace(/^Re-roof: /, "re-roof in ").replace(/^Flat roof: /, "flat roof in ").toLowerCase(); }); const u = [...new Set(ls)]; return u.length > 1 ? u.slice(0, -1).join(", ") + " and " + u.slice(-1) : u[0]; }
  const n = { window: 0, composite: 0, french: 0, bifold: 0 };
  items.forEach(i => (n[i.type] = (n[i.type] || 0) + (+i.qty || 1)));
  const parts = [];
  if (n.window) parts.push(`${n.window} window${n.window > 1 ? "s" : ""}`);
  if (n.composite) parts.push(n.composite > 1 ? `${n.composite} front doors` : "front door");
  if (n.french) parts.push("French doors");
  if (n.bifold) parts.push("bi-folds");
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts.slice(-1) : parts[0] || "";
}

const getLead = (ref, full = true) => decorate(rawLead(ref), full);
function listLeads(accountId, board) {
  const rows = board ? db.prepare("SELECT * FROM leads WHERE account_id = ? AND board = ? ORDER BY updated_at DESC").all(accountId, board)
    : db.prepare("SELECT * FROM leads WHERE account_id = ? ORDER BY updated_at DESC").all(accountId);
  return rows.map(l => decorate(l));
}

const clean = (v, n = 200) => String(v ?? "").trim().slice(0, n);
function fields(body) {
  const f = {};
  for (const k of ["name", "phone", "email", "address", "postcode", "source", "supplier_name", "access_notes"]) if (body[k] !== undefined) f[k] = clean(body[k], ["address", "access_notes"].includes(k) ? 400 : 120);
  if (body.interests !== undefined) f.interests = JSON.stringify((Array.isArray(body.interests) ? body.interests : []).filter(i => INTERESTS.includes(i)));
  if (body.value !== undefined) f.value = Math.max(0, Math.round((+String(body.value).replace(/[£,\s]/g, "") || 0) * 100) / 100);
  for (const k of ["owner_id", "fitter_id"]) if (body[k] !== undefined) f[k] = body[k] ? +body[k] : null;
  return f;
}

function createLead(accountId, body, { at = nowISO(), userId = null } = {}) {
  const f = fields(body);
  if (!f.name) throw new Error("Add the customer's name");
  const board = body.board === "other" ? "other" : "prospects";
  const stage = FIRST[board];
  const ref = nextRef("L", "leads");
  const id = Number(db.prepare(`INSERT INTO leads (ref, account_id, board, stage, name, phone, email, address, postcode, source, interests, value, supplier_name, owner_id, created_at, updated_at, stage_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(ref, accountId, board, stage, f.name, f.phone || "", f.email || "", f.address || "", f.postcode || "", f.source || "", f.interests || "[]", f.value || 0, f.supplier_name || null, f.owner_id || userId || null, at, at, at).lastInsertRowid);
  addEvent(id, "stage", board === "other" ? `Job added${f.supplier_name ? " for " + f.supplier_name : ""}` : `New enquiry${f.source ? " from " + f.source : ""}`, at, userId);
  const note = clean(body.note, 4000); if (note) addEvent(id, "note", note, at, userId);
  return getLead(ref);
}
function updateLead(ref, body, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const f = fields(body);
  if (f.name === "") throw new Error("The customer needs a name");
  setCols(l.id, { ...f, updated_at: nowISO() });
  if (f.value !== undefined && f.value !== l.value) addEvent(l.id, "system", `Price to customer set to £${f.value.toLocaleString("en-GB")}`, nowISO(), userId);
  if (f.fitter_id !== undefined && f.fitter_id !== l.fitter_id && f.fitter_id) addEvent(l.id, "system", `Assigned to fitter ${getUser(f.fitter_id).name}`, nowISO(), userId);
  if (f.owner_id !== undefined && f.owner_id !== l.owner_id && f.owner_id) addEvent(l.id, "system", `Assigned to ${getUser(f.owner_id).name}`, nowISO(), userId);
  return getLead(ref);
}

/* Listeners for stage changes (email updates, review request…) are attached by mailer.js */
const stageHooks = [];
function setStage(ref, stage, { at = nowISO(), note, userId = null, quiet = false, reason } = {}) {
  const l = rawLead(ref); if (!l) return null;
  if (stage === "won") stage = "survey";
  if (!STAGE_LABEL[stage] || stage === "won") throw new Error("Unknown stage");
  if (stage === l.stage) return getLead(ref);
  if (l.board === "other" && STAGE_BOARD[stage] !== "other") throw new Error("Jobs from other suppliers stay on their own board");
  if (l.board !== "other" && STAGE_BOARD[stage] === "other") throw new Error("Use Other suppliers for jobs from other suppliers");
  const board = STAGE_BOARD[stage];
  const cols = { stage, board, stage_at: at, updated_at: at };
  const wasProspect = l.board === "prospects";
  if (board === "install" && wasProspect) cols.won_at = at;
  if (stage === "lost") { cols.lost_at = at; cols.lost_reason = clean(reason, 200) || null; }
  if (PROSPECT_OPEN.includes(stage)) { cols.won_at = null; cols.lost_at = null; cols.lost_reason = null; }
  if (stage === "completed" && !l.fensa_due) cols.fensa_due = new Date(new Date(at).getTime() + 30 * DAY).toISOString();
  setCols(l.id, cols);
  let text;
  if (board === "install" && wasProspect) text = `Won! Moved to ${TRADE.boards.install}`;
  else if (stage === "lost") text = "Moved to the Lost file";
  else if (l.stage === "lost") text = `Reopened at ${STAGE_LABEL[stage]}`;
  else if (/^fu\d$/.test(stage)) text = `${STAGE_LABEL[stage]} done`;
  else if (board !== l.board) text = `Moved to ${BOARDS.find(b => b[0] === board)[1]} → ${STAGE_LABEL[stage]}`;
  else text = `Moved to ${STAGE_LABEL[stage]}`;
  addEvent(l.id, board === "install" && wasProspect ? "won" : stage === "lost" ? "lost" : "stage", text + (note ? `. ${note}` : ""), at, userId);
  if (!quiet) stageHooks.forEach(fn => { try { fn(leadById(l.id), l.stage, stage); } catch (e) { console.error("[stage hook]", e.message); } });
  return getLead(ref);
}

function bookAppointment(ref, when, userId) {
  const l = rawLead(ref); if (!l) return null;
  const d = new Date(when); if (isNaN(d)) throw new Error("Choose a date and time");
  setCols(l.id, { appointment_at: d.toISOString(), updated_at: nowISO() });
  addEvent(l.id, "appointment", `${l.board === "install" ? "Survey" : "First appointment"} booked for ${fmtWhen(d)}`, nowISO(), userId);
  if (l.stage === "enquiry") setStage(ref, "appointment", { userId });
  return getLead(ref);
}
const fmtWhen = d => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const fmtDay = d => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" });

function addNote(ref, text, type = "note", userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const t = clean(text, 4000); if (!t) throw new Error("Write a note first");
  addEvent(l.id, ["note", "call", "email", "voice"].includes(type) ? type : "note", t, nowISO(), userId);
  touch(l.id);
  return getLead(ref);
}

function linkQuote(ref, quoteRef, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  setCols(l.id, { quote_ref: quoteRef, updated_at: nowISO() });
  addEvent(l.id, "quote", `Supplier quote ${quoteRef} saved`, nowISO(), userId);
  const sp = suggestedPrice(l.account_id, quoteRef);
  if (sp && !l.value) { setCols(l.id, { value: sp.price }); addEvent(l.id, "system", `Price to customer set to £${sp.price.toLocaleString("en-GB")} from your price builder`); }
  if (["enquiry", "appointment"].includes(l.stage)) setStage(ref, "quoted", { userId });
  return getLead(ref);
}

/** The full order form: saves the specification and places the order with the supplier. */
function placeOrder(ref, spec, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  if (l.board !== "install") throw new Error("Mark the job as won first");
  if (!l.quote_ref) throw new Error("Build the quote for this job first");
  const s = sanitiseSpec(spec);
  if (!s.items.length) throw new Error("The order has no items");
  const existing = orderFor(l);
  let o;
  if (existing) { db.prepare("UPDATE orders SET spec = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(s), nowISO(), existing.id); o = existing; }
  else o = D.createOrderFromQuote(l.quote_ref, nowISO(), "confirmed", s);
  setCols(l.id, { order_spec: JSON.stringify(s), access_notes: s.delivery.access || l.access_notes, updated_at: nowISO() });
  addEvent(l.id, "order", existing ? `Materials order ${o.ref} updated` : `Materials order ${o.ref} saved${s.merchant && s.merchant.name ? " for " + s.merchant.name : ""}`, nowISO(), userId);
  if (l.stage !== "order") setStage(ref, "order", { userId });
  return getLead(ref);
}
/** Save the order form without placing the order (for the PDF preview). */
function saveOrderSpec(ref, spec) { const l = rawLead(ref); if (!l) return null; const s = sanitiseSpec(spec); if (!s.items.length) throw new Error("The order has no items"); setCols(l.id, { order_spec: JSON.stringify(s), updated_at: nowISO() }); return s; }
function sanitiseSpec(spec) {
  const pickOpt = (k, v) => (ORDER_OPTIONS[k] || []).includes(v) ? v : (ORDER_OPTIONS[k] || [""])[0];
  const items = (Array.isArray(spec && spec.items) ? spec.items : []).slice(0, 60).map(it => {
    if (it.type === "material") return { type: "material", key: clean(it.key, 60), desc: clean(it.desc, 200), unit: clean(it.unit, 10), qty: Math.max(0, Math.round((+it.qty || 0) * 100) / 100), location: clean(it.location, 120), notes: clean(it.notes, 300) };
    const out = { type: clean(it.type, 20), location: clean(it.location, 80), desc: clean(it.desc, 300), w: +it.w || 0, h: +it.h || 0, qty: Math.max(1, +it.qty || 1),
      colourOut: clean(it.colourOut, 60), colourIn: clean(it.colourIn, 60), notes: clean(it.notes, 500) };
    for (const k of SPEC_KEYS) if (it[k] !== undefined) out[k] = pickOpt(k, it[k]);
    for (const k of ORDER_TEXT_FIELDS) if (it[k] !== undefined) out[k] = clean(it[k], 120);
    return out;
  });
  const d = spec && spec.delivery || {};
  const mc = spec && spec.merchant || {};
  return { items: items.filter(x => x.type !== "material" || x.desc), merchant: { name: clean(mc.name, 100), email: clean(mc.email, 120) }, delivery: { address: clean(d.address, 300), contact: clean(d.contact, 80), phone: clean(d.phone, 40), date: clean(d.date, 20), access: clean(d.access, 600) }, notes: clean(spec && spec.notes, 1000), sentAt: nowISO() };
}

function setJob(ref, body, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const cols = { updated_at: nowISO() };
  if (body.fit_date !== undefined) {
    const d = body.fit_date ? new Date(body.fit_date) : null; if (d && isNaN(d)) throw new Error("Choose a fitting date");
    cols.fit_date = d ? d.toISOString() : null;
    if (d) addEvent(l.id, "appointment", `Job booked for ${new Date(d).getUTCMinutes() === 0 && [0, 23].includes(new Date(d).getUTCHours()) ? fmtDay(d) : fmtWhen(d)}`, nowISO(), userId);
  }
  if (body.snag_visit !== undefined) {
    const d = body.snag_visit ? new Date(body.snag_visit) : null; if (d && isNaN(d)) throw new Error("Choose a date");
    cols.snag_visit = d ? d.toISOString() : null;
    if (d) addEvent(l.id, "appointment", `Snag visit booked for ${fmtWhen(d)}`, nowISO(), userId);
  }
  if (body.fensa_ref !== undefined) {
    cols.fensa_ref = clean(body.fensa_ref, 60) || null;
    cols.fensa_done_at = cols.fensa_ref ? nowISO() : null;
    if (cols.fensa_ref) addEvent(l.id, "job", `${TRADE.certificate.label} done (${cols.fensa_ref})`, nowISO(), userId);
  }
  if (body.fitter_id !== undefined) { cols.fitter_id = body.fitter_id ? +body.fitter_id : null; if (cols.fitter_id) addEvent(l.id, "system", `Fitter: ${getUser(cols.fitter_id).name}`, nowISO(), userId); }
  setCols(l.id, cols);
  // Booking the fitting date while in stock moves it to Date confirmed
  if (body.fit_date && l.stage === "in_stock") setStage(ref, "date_confirmed", { userId });
  else if (body.fit_date && l.stage === "date_confirmed") stageHooks.forEach(fn => { try { fn(leadById(l.id), "in_stock", "date_confirmed"); } catch {} });
  return getLead(ref);
}

/** Survey sheet: openings measured on site. */
function saveSurvey(ref, openings, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const list = (Array.isArray(openings) ? openings : []).slice(0, 40).map(o => ({
    type: C.PRODUCTS[o.type] || o.type === "custom" ? o.type : "window",
    location: clean(o.location, 80), config: P.CFG[o.config] || o.config === "custom" ? o.config : (o.type === "window" ? "2" : undefined),
    panes: Array.isArray(o.panes) ? o.panes.slice(0, 16).map(p => (Array.isArray(p) ? p.slice(0, 4).map(v => Math.max(0, Math.min(1, +v || 0))) : [0, 0, 1, 1])) : undefined,
    system: C.SYSTEMS[o.system] ? o.system : undefined, range: C.BIFOLD_RANGES[o.range] ? o.range : undefined, product: o.product ? clean(o.product, 40) : undefined,
    extras: Array.isArray(o.extras) ? o.extras.filter(k => C.DOOR_EXTRAS[k]) : undefined, threshold: o.threshold ? clean(o.threshold, 20) : undefined,
    hw: o.hw && typeof o.hw === "object" ? Object.fromEntries(Object.entries(o.hw).slice(0, 12).map(([k, v]) => [clean(k, 20), clean(v, 60)])) : undefined,
    w: Math.max(0, Math.min(6000, Math.round(+o.w || 0))), h: Math.max(0, Math.min(4000, Math.round(+o.h || 0))), qty: Math.max(1, Math.min(20, +o.qty || 1)),
    colour: C.COLOURS[o.colour] ? o.colour : "white", doorColour: C.DOOR_COLOURS[o.doorColour] ? o.doorColour : "anthWhite",
    style: C.DOOR_STYLES[o.style] || C.BACKDOOR_STYLES[o.style] ? o.style : (o.type === "backdoor" ? "half" : "glazed"), glass: C.GLASS[o.glass] ? o.glass : ((C.PRODUCTS[o.type] || {}).glass || "toughLam"),
    pattern: C.PATTERNS[o.pattern] ? o.pattern : "clear", notes: clean(o.notes, 400), photo: o.photo ? +o.photo || null : null,
    // carried over from the quote so nothing is retyped
    openers: Array.isArray(o.openers) ? o.openers.slice(0, 12).map(x => String(x).slice(0, 8)) : undefined,
    hardware: C.HARDWARE[o.hardware] ? o.hardware : undefined, panels: o.panels ? Math.max(2, Math.min(8, +o.panels || 0)) : undefined,
    qw: +o.qw || undefined, qh: +o.qh || undefined, fromQuote: o.fromQuote === true || o.fromQuote === "true",
    ticks: (Array.isArray(o.ticks) ? o.ticks : []).map(t => clean(t, 40)).filter(Boolean).slice(0, 10),
  }));
  setCols(l.id, { survey: JSON.stringify(list), updated_at: nowISO() });
  addEvent(l.id, "survey", `Survey sheet saved: ${list.length} opening${list.length === 1 ? "" : "s"} measured`, nowISO(), userId);
  return getLead(ref);
}

/* ---------------- snags ---------------- */
function addSnag(ref, { text, photo }, userId) {
  const l = rawLead(ref); if (!l) return null;
  const t = clean(text, 400); if (!t) throw new Error("Describe the snag");
  let fileId = null; if (photo) fileId = saveFile({ accountId: l.account_id, leadId: l.id, kind: "snag", name: "snag.jpg", dataUrl: photo }).id;
  db.prepare("INSERT INTO snags (lead_id, text, file_id, created_at) VALUES (?,?,?,?)").run(l.id, t, fileId, nowISO());
  addEvent(l.id, "snag", `Snag logged: ${t}`, nowISO(), userId);
  if (["completed", "date_confirmed"].includes(l.stage)) setStage(ref, "snags", { userId, quiet: true });
  touch(l.id);
  return getLead(ref);
}
function toggleSnag(ref, id, userId) {
  const l = rawLead(ref); if (!l) return null;
  const s = db.prepare("SELECT * FROM snags WHERE id = ? AND lead_id = ?").get(id, l.id); if (!s) throw new Error("Snag not found");
  db.prepare("UPDATE snags SET done_at = ? WHERE id = ?").run(s.done_at ? null : nowISO(), id);
  addEvent(l.id, "snag", s.done_at ? `Snag reopened: ${s.text}` : `Snag fixed: ${s.text}`, nowISO(), userId);
  return getLead(ref);
}

/* ---------------- fitter sign-off ---------------- */
function signOff(ref, { name, signature, photos = [], notes }, userId) {
  const l = rawLead(ref); if (!l) return null;
  if (!/^data:image\/png;base64,/.test(signature || "")) throw new Error("The customer needs to sign");
  const sigFile = saveFile({ accountId: l.account_id, leadId: l.id, kind: "signoff", name: "signature.png", dataUrl: signature });
  const after = photos.slice(0, 12).map((p, i) => saveFile({ accountId: l.account_id, leadId: l.id, kind: "after", name: `after-${i + 1}.jpg`, dataUrl: p }).id);
  setCols(l.id, { sign_off: JSON.stringify({ name: clean(name, 80), at: nowISO(), sigFile: sigFile.id, by: userId, notes: clean(notes, 600), after }) });
  addEvent(l.id, "job", `Signed off on site by ${clean(name, 80) || "the customer"}${after.length ? ` with ${after.length} after photo${after.length > 1 ? "s" : ""}` : ""}`, nowISO(), userId);
  if (["in_stock", "date_confirmed", "order"].includes(l.stage)) setStage(ref, "completed", { userId });
  return getLead(ref);
}

/* ---------------- payments ---------------- */
function addPayment(ref, { label, amount, due_date, paid }, userId) {
  const l = rawLead(ref); if (!l) return null;
  const a = Math.round((+String(amount).replace(/[£,\s]/g, "") || 0) * 100) / 100; if (!(a > 0)) throw new Error("Enter an amount");
  const due = due_date ? new Date(due_date) : null; if (due && isNaN(due)) throw new Error("Choose a due date");
  db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, paid_at, method, created_at) VALUES (?,?,?,?,?,?,?)").run(l.id, clean(label, 80) || "Payment", a, due ? due.toISOString() : null, paid ? nowISO() : null, paid ? "Recorded" : null, nowISO());
  addEvent(l.id, "payment", `${paid ? "Payment received" : "Payment due"}: ${clean(label, 80) || "Payment"} £${a.toLocaleString("en-GB", { minimumFractionDigits: 2 })}${due && !paid ? " on " + fmtDay(due) : ""}`, nowISO(), userId);
  touch(l.id);
  return getLead(ref);
}
function planPayments(ref, { count, start, deposit }, userId) {
  const l = rawLead(ref); if (!l) return null;
  const n = Math.max(1, Math.min(24, +count || 3));
  const paid = listPayments(l.id).filter(p => p.paid_at).reduce((s, p) => s + p.amount, 0);
  const left = Math.max(0, (l.value || 0) - paid - (+deposit || 0));
  if (!(left > 0) && !(+deposit > 0)) throw new Error("Set the customer's price first");
  const first = start ? new Date(start) : new Date(Date.now() + 7 * DAY);
  if (+deposit > 0) addPayment(ref, { label: "Deposit", amount: deposit, due_date: new Date().toISOString() }, userId);
  const each = Math.floor(left / n * 100) / 100;
  for (let i = 0; i < n; i++) {
    const d = new Date(first); d.setMonth(d.getMonth() + i);
    const amt = i === n - 1 ? Math.round((left - each * (n - 1)) * 100) / 100 : each;
    db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, created_at) VALUES (?,?,?,?,?)").run(l.id, `Instalment ${i + 1} of ${n}`, amt, d.toISOString(), nowISO());
  }
  addEvent(l.id, "payment", `Payment plan set up: ${n} monthly instalments of about £${each.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, nowISO(), userId);
  if (l.stage !== "payment_plan" && l.board === "payment") setStage(ref, "payment_plan", { userId, quiet: true });
  return getLead(ref);
}
function markPayment(ref, id, paid, userId) {
  const l = rawLead(ref); if (!l) return null;
  const p = db.prepare("SELECT * FROM payments WHERE id = ? AND lead_id = ?").get(id, l.id); if (!p) throw new Error("Payment not found");
  db.prepare("UPDATE payments SET paid_at = ?, method = ? WHERE id = ?").run(paid ? nowISO() : null, paid ? "Recorded" : null, id);
  addEvent(l.id, "payment", `${paid ? "Paid" : "Marked unpaid"}: ${p.label} £${p.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })}`, nowISO(), userId);
  touch(l.id);
  const lead = getLead(ref);
  if (paid && lead.board === "payment" && lead.owed <= 0.01 && lead.stage !== "complete") return setStage(ref, "complete", { userId, note: "Paid in full" });
  return lead;
}
const deletePayment = (ref, id) => { const l = rawLead(ref); if (!l) return null; db.prepare("DELETE FROM payments WHERE id = ? AND lead_id = ?").run(id, l.id); return getLead(ref); };

/* ---------------- invoices ---------------- */
function saveInvoice(ref, data, userId) {
  const l = rawLead(ref); if (!l) return null;
  const lines = (data.lines || []).slice(0, 40).map(x => ({ description: clean(x.description, 300), qty: Math.max(0, +x.qty || 1), unit: Math.round((+x.unit || 0) * 100) / 100 })).filter(x => x.description);
  if (!lines.length) throw new Error("Add at least one line");
  const vatRate = data.vatRate === 0 ? 0 : 0.2;
  const sub = P.r2(lines.reduce((s, x) => s + x.qty * x.unit, 0));
  const vat = P.r2(sub * vatRate);
  const less = Math.max(0, +data.less || 0);
  const count = db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE account_id = ?").get(l.account_id).n;
  const number = `INV-${String(1001 + count)}`;
  const due = Math.max(0, Math.min(90, +data.dueDays || 14));
  const inv = { lines, vatRate, sub, vat, total: P.r2(sub + vat), less: P.r2(less), balance: P.r2(sub + vat - less), notes: clean(data.notes, 1200), dueDays: due, dueDate: new Date(Date.now() + due * DAY).toISOString(),
    to: { name: l.name, address: l.address, postcode: l.postcode, email: l.email }, kind: ["deposit", "final"].includes(data.kind) ? data.kind : "", auto: !!data.auto, reminders: [] };
  const id = Number(db.prepare("INSERT INTO invoices (account_id, lead_id, number, data, created_at, token) VALUES (?,?,?,?,?,?)").run(l.account_id, l.id, number, JSON.stringify(inv), nowISO(), token(12)).lastInsertRowid);
  { const what = (inv.kind === "deposit" ? "deposit invoice" : "invoice"); const t = inv.auto ? `Automatic ${what}` : what[0].toUpperCase() + what.slice(1);
    addEvent(l.id, "invoice", `${t} ${number} created: £${inv.balance.toLocaleString("en-GB", { minimumFractionDigits: 2 })} due`, nowISO(), userId); }
  touch(l.id);
  return getInvoice(id);
}
const getInvoice = id => { const r = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id); return r && { ...r, data: JSON.parse(r.data) }; };
if (!db.prepare("PRAGMA table_info(invoices)").all().some(c => c.name === "qb_at")) db.exec("ALTER TABLE invoices ADD COLUMN qb_at TEXT");
if (!db.prepare("PRAGMA table_info(invoices)").all().some(c => c.name === "token")) db.exec("ALTER TABLE invoices ADD COLUMN token TEXT");
db.prepare("SELECT id FROM invoices WHERE token IS NULL").all().forEach(r => db.prepare("UPDATE invoices SET token = ? WHERE id = ?").run(token(12), r.id));
const getInvoiceByToken = t => { const r = /^[a-f0-9]{24}$/.test(String(t || "")) ? db.prepare("SELECT * FROM invoices WHERE token = ?").get(t) : null; return r && { ...r, data: JSON.parse(r.data) }; };
const setInvoiceData = (id, data) => db.prepare("UPDATE invoices SET data = ? WHERE id = ?").run(JSON.stringify(data), id);
/** Marks an invoice as sent to QuickBooks (shown on the job and in its timeline). */
function markInvoiceQb(id, userId) {
  const inv = getInvoice(id); if (!inv) return null;
  db.prepare("UPDATE invoices SET qb_at = ? WHERE id = ?").run(nowISO(), id);
  const l = leadById(inv.lead_id);
  addEvent(l.id, "invoice", `Invoice ${inv.number} sent to QuickBooks`, nowISO(), userId);
  return getInvoice(id);
}
/** QuickBooks Online "Import invoices" CSV for one installer's customer invoices (UK VAT code "20.0% S"). */
function invoicesQbCsv(accountId) {
  const cell = v => { const t = String(v == null ? "" : v); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const d = x => { const t = new Date(x); return String(t.getDate()).padStart(2, "0") + "/" + String(t.getMonth() + 1).padStart(2, "0") + "/" + t.getFullYear(); };
  const rows = [["InvoiceNo", "Customer", "InvoiceDate", "DueDate", "Terms", "Memo", "Item(Product/Service)", "ItemDescription", "ItemQuantity", "ItemRate", "ItemAmount", "ItemTaxCode", "ItemTaxAmount"]];
  db.prepare("SELECT * FROM invoices WHERE account_id = ? ORDER BY id").all(accountId).forEach(r => {
    const x = JSON.parse(r.data || "{}");
    (x.lines || []).forEach(li => { const amt = P.r2(li.qty * li.unit); rows.push([r.number, (x.to && x.to.name) || "", d(r.created_at), d(x.dueDate || r.created_at), "Net " + (x.dueDays || 14), x.less ? `Less paid £${(+x.less).toFixed(2)}` : "", TRADE.key === "roofing" ? "Roofing" : "Windows and doors", li.description, li.qty, (+li.unit).toFixed(2), amt.toFixed(2), x.vatRate === 0 ? "No VAT" : "20.0% S", P.r2(amt * (x.vatRate || 0)).toFixed(2)]); });
  });
  return rows.map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
function markInvoiceSent(id, how, userId) {
  const inv = getInvoice(id); if (!inv) return null;
  db.prepare("UPDATE invoices SET sent_at = ? WHERE id = ?").run(nowISO(), id);
  const l = leadById(inv.lead_id);
  addEvent(l.id, "invoice", `Invoice ${inv.number} ${how}`, nowISO(), userId);
  if (l.stage === "invoice") setStage(l.ref, "check_payment", { userId, quiet: true });
  return getInvoice(id);
}

/* ---------------- remakes ---------------- */
const remakeRow = r => r && { ...r, statusLabel: (REMAKE_STATUS.find(s => s[0] === r.status) || [, r.status])[1], photo: r.file_id ? `/files/${r.file_id}/photo.jpg` : null };
function reportRemake(ref, { item, issue, detail, photo }, userId) {
  const l = rawLead(ref); if (!l) return null;
  const o = orderFor(l);
  if (!REMAKE_ISSUES.includes(issue)) throw new Error("Choose what's wrong");
  const fileId = photo ? saveFile({ accountId: l.account_id, leadId: l.id, kind: "remake", name: "remake.jpg", dataUrl: photo }).id : null;
  const rref = nextRef("RM", "remakes");
  db.prepare("INSERT INTO remakes (ref, account_id, lead_id, order_ref, item, issue, detail, file_id, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .run(rref, l.account_id, l.id, o ? o.ref : null, clean(item, 160), issue, clean(detail, 1000), fileId, "reported", nowISO(), nowISO());
  addEvent(l.id, "remake", `Remake ${rref} reported to ${C.SUPPLIER.short}: ${issue}${item ? " (" + clean(item, 160) + ")" : ""}`, nowISO(), userId);
  if (o) D.addEvent(o.quote_id, "handover", `Remake ${rref} reported by the installer: ${issue}`);
  touch(l.id);
  return getLead(ref);
}
function listRemakes(accountId) {
  const rows = accountId ? db.prepare("SELECT * FROM remakes WHERE account_id = ? ORDER BY updated_at DESC").all(accountId) : db.prepare("SELECT * FROM remakes ORDER BY updated_at DESC").all();
  return rows.map(r => { const l = leadById(r.lead_id); const a = D.getAccount(r.account_id); return { ...remakeRow(r), lead: l && { ref: l.ref, name: l.name, address: l.address }, account: a && { code: a.code, name: a.name } }; });
}
function setRemake(ref, { status, note }) {
  const r = db.prepare("SELECT * FROM remakes WHERE ref = ?").get(String(ref).toUpperCase()); if (!r) throw new Error("Remake not found");
  if (!REMAKE_STATUS.some(s => s[0] === status)) throw new Error("Unknown status");
  db.prepare("UPDATE remakes SET status = ?, supplier_note = COALESCE(?, supplier_note), updated_at = ? WHERE id = ?").run(status, note ? clean(note, 500) : null, nowISO(), r.id);
  addEvent(r.lead_id, "remake", `Remake ${r.ref}: ${REMAKE_STATUS.find(s => s[0] === status)[1]}${note ? `. ${C.SUPPLIER.short}: "${clean(note, 500)}"` : ""}`);
  touch(r.lead_id);
  return remakeRow(db.prepare("SELECT * FROM remakes WHERE id = ?").get(r.id));
}

/* ---------------- proposal (homeowner link) ---------------- */
function proposalToken(ref) {
  const l = rawLead(ref); if (!l) return null;
  if (l.proposal_token) return l.proposal_token;
  const t = token(16); setCols(l.id, { proposal_token: t }); return t;
}
const leadByProposal = t => t && db.prepare("SELECT * FROM leads WHERE proposal_token = ?").get(String(t));
function signProposal(t, { name, signature }) {
  const l = leadByProposal(t); if (!l) throw new Error("This link has expired");
  if (l.signed_at) return l;
  if (!clean(name, 80)) throw new Error("Please type your full name");
  if (!/^data:image\/png;base64,/.test(signature || "") || signature.length < 2000) throw new Error("Please sign in the box");
  setCols(l.id, { signed_at: nowISO(), signed_name: clean(name, 80), signature });
  addEvent(l.id, "won", `Proposal signed online by ${clean(name, 80)}`);
  const s = getSettings(l.account_id);
  const dep = Math.round((l.value || 0) * s.price.depositPct / 100);
  if (dep > 0 && !listPayments(l.id).some(p => p.label === "Deposit")) db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, created_at) VALUES (?,?,?,?,?)").run(l.id, "Deposit", dep, nowISO(), nowISO());
  if (l.board === "prospects") setStage(l.ref, "survey");
  return leadById(l.id);
}
function payDeposit(t) {
  const l = leadByProposal(t); if (!l) throw new Error("This link has expired");
  const p = listPayments(l.id).find(x => x.label === "Deposit" && !x.paid_at); if (!p) return l;
  db.prepare("UPDATE payments SET paid_at = ?, method = 'Card (test)' WHERE id = ?").run(nowISO(), p.id);
  addEvent(l.id, "payment", `Deposit of £${p.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })} paid online (test payment)`);
  touch(l.id);
  return leadById(l.id);
}

/* ---------------- calendar ---------------- */
function calendar(accountId, fromISO, toISO, userId = null) {
  const from = new Date(fromISO).getTime(), to = new Date(toISO).getTime();
  const out = [];
  const inRange = d => { const t = new Date(d).getTime(); return t >= from && t < to; };
  const now = Date.now();
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const push = (e) => { if (!e.at || !inRange(e.at)) return; if (userId && e.user && e.user !== userId) return; e.late = !e.done && new Date(e.at).getTime() < (e.allDay ? startToday.getTime() : now); out.push(e); };
  for (const l of db.prepare("SELECT * FROM leads WHERE account_id = ? AND stage != 'lost'").all(accountId)) {
    const d = decorate(l);
    const base = { ref: l.ref, name: l.name, address: l.address };
    if (l.appointment_at && (l.board === "prospects" || l.stage === "survey")) push({ ...base, kind: "appointment", at: l.appointment_at, title: `${l.stage === "survey" ? "Survey" : "Appointment"}: ${l.name}`, user: l.owner_id });
    if (["quoted", "fu1", "fu2", "fu3", "enquiry"].includes(l.stage) && d.dueAt) push({ ...base, kind: "followup", at: d.dueAt, allDay: true, title: `${d.nextAction}: ${l.name}`, user: l.owner_id });
    if (d.order && d.order.status !== "delivered" && l.board === "install") push({ ...base, kind: "delivery", at: d.order.delivery_date, allDay: true, title: `Delivery: ${l.name} (${d.order.ref})` });
    if (l.fit_date && ["survey", "order", "in_stock", "date_confirmed"].includes(l.stage)) push({ ...base, kind: "fitting", at: l.fit_date, allDay: true, title: `Job: ${l.name}`, user: l.fitter_id, fitter: d.fitter && d.fitter.name });
    if (l.snag_visit && l.stage === "snags") push({ ...base, kind: "snag", at: l.snag_visit, title: `Snag visit: ${l.name}`, user: l.fitter_id });
    if (l.fensa_due && !l.fensa_done_at) push({ ...base, kind: "fensa", at: l.fensa_due, allDay: true, title: `${TRADE.certificate.label}: ${l.name}` });
    for (const p of listPayments(l.id)) if (p.due_date && !p.paid_at) push({ ...base, kind: "payment", at: p.due_date, allDay: true, title: `${p.label} due: ${l.name} £${Math.round(p.amount).toLocaleString("en-GB")}` });
  }
  for (const e of db.prepare("SELECT * FROM cal_events WHERE account_id = ?").all(accountId)) push({ id: e.id, kind: "custom", at: e.start_at, end: e.end_at, title: e.title, user: e.user_id, allDay: /T00:00:00/.test(e.start_at) && !e.end_at });
  for (const p of db.prepare("SELECT * FROM social_posts WHERE account_id = ? AND scheduled_at IS NOT NULL AND status IN ('scheduled','published','failed')").all(accountId))
    push({ id: p.id, kind: "social", at: p.scheduled_at, title: `Social post${p.status === "published" ? " (posted)" : ""}: ${String(p.caption || "").slice(0, 40)}…`, done: p.status === "published" });
  return out.sort((a, b) => new Date(a.at) - new Date(b.at));
}
function addCalEvent(accountId, { title, start, end, user_id }) {
  const t = clean(title, 120); if (!t) throw new Error("Add a title");
  const s = new Date(start); if (isNaN(s)) throw new Error("Choose a date");
  const e = end ? new Date(end) : null;
  return db.prepare("INSERT INTO cal_events (account_id, title, start_at, end_at, user_id, created_at) VALUES (?,?,?,?,?,?)").run(accountId, t, s.toISOString(), e && !isNaN(e) ? e.toISOString() : null, user_id ? +user_id : null, nowISO());
}
const deleteCalEvent = (accountId, id) => db.prepare("DELETE FROM cal_events WHERE id = ? AND account_id = ?").run(id, accountId);

/* ---------------- reports ---------------- */
function sourceReport(accountId, sinceDays = 365) {
  const since = Date.now() - sinceDays * DAY;
  const rows = db.prepare("SELECT * FROM leads WHERE account_id = ? AND board != 'other'").all(accountId).filter(l => new Date(l.created_at).getTime() >= since);
  const by = {};
  for (const l of rows) {
    const k = l.source || "Not recorded";
    const r = by[k] || (by[k] = { source: k, enquiries: 0, won: 0, lost: 0, open: 0, wonValue: 0, pipeline: 0 });
    r.enquiries++;
    if (l.won_at || ["install", "payment"].includes(l.board)) { r.won++; r.wonValue += l.value || 0; }
    else if (l.stage === "lost") r.lost++;
    else { r.open++; r.pipeline += l.value || 0; }
  }
  const list = Object.values(by).map(r => ({ ...r, winRate: r.won + r.lost ? r.won / (r.won + r.lost) : null, avg: r.won ? r.wonValue / r.won : 0 })).sort((a, b) => b.wonValue - a.wonValue);
  const t = list.reduce((s, r) => ({ enquiries: s.enquiries + r.enquiries, won: s.won + r.won, lost: s.lost + r.lost, wonValue: s.wonValue + r.wonValue, pipeline: s.pipeline + r.pipeline }), { enquiries: 0, won: 0, lost: 0, wonValue: 0, pipeline: 0 });
  return { sources: list, totals: { ...t, winRate: t.won + t.lost ? t.won / (t.won + t.lost) : null } };
}

function summary(accountId) {
  const leads = listLeads(accountId);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const pros = leads.filter(l => PROSPECT_OPEN.includes(l.stage));
  const wonMonth = leads.filter(l => l.won_at && new Date(l.won_at) >= monthStart);
  const decided = leads.filter(l => l.won_at || l.stage === "lost");
  const count = b => leads.filter(l => l.board === b).length;
  return {
    openCount: pros.length, openValue: pros.reduce((s, l) => s + (l.value || 0), 0),
    wonMonthCount: wonMonth.length, wonMonthValue: wonMonth.reduce((s, l) => s + (l.value || 0), 0),
    winRate: decided.length ? leads.filter(l => l.won_at).length / decided.length : null,
    dueCount: pros.filter(l => l.due).length,
    boards: { prospects: count("prospects"), install: count("install"), payment: count("payment"), other: count("other"), lost: leads.filter(l => l.stage === "lost").length },
    owed: leads.filter(l => l.board === "payment" && l.stage !== "complete").reduce((s, l) => s + l.owed, 0),
    latePayments: leads.reduce((s, l) => s + l.latePayments, 0),
    fensaSoon: leads.filter(l => l.fensaDays != null && l.fensaDays <= 7).map(l => ({ ref: l.ref, name: l.name, days: l.fensaDays })),
    openRemakes: db.prepare("SELECT COUNT(*) AS n FROM remakes WHERE account_id = ? AND status != 'resolved'").get(accountId).n,
    fittingsWeek: leads.filter(l => l.fit_date && ["order", "in_stock", "date_confirmed"].includes(l.stage) && new Date(l.fit_date) < Date.now() + 7 * DAY && new Date(l.fit_date) >= Date.now() - DAY).length,
  };
}

/** Today's jobs for the fitter's view. */
function myDay(accountId, userId, dateISO) {
  const day = dateISO ? new Date(dateISO) : new Date(); day.setHours(0, 0, 0, 0);
  const end = day.getTime() + DAY;
  const rows = db.prepare("SELECT * FROM leads WHERE account_id = ? AND board = 'install'").all(accountId);
  const jobs = [];
  for (const l of rows) {
    const fit = l.fit_date && new Date(l.fit_date).getTime() >= day.getTime() && new Date(l.fit_date).getTime() < end;
    const snag = l.snag_visit && new Date(l.snag_visit).getTime() >= day.getTime() && new Date(l.snag_visit).getTime() < end;
    const survey = l.stage === "survey" && l.appointment_at && new Date(l.appointment_at).getTime() >= day.getTime() && new Date(l.appointment_at).getTime() < end;
    if (!fit && !snag && !survey) continue;
    if (userId && l.fitter_id && l.fitter_id !== +userId && l.owner_id !== +userId) continue;
    jobs.push({ ...getLead(l.ref), visit: fit ? "Roofing job" : snag ? "Snag visit" : "Survey", visitAt: fit ? l.fit_date : snag ? l.snag_visit : l.appointment_at });
  }
  return jobs.sort((a, b) => new Date(a.visitAt) - new Date(b.visitAt));
}

/** Survey → quote: measured sizes replace the quoted ones and the supplier re-prices it. */
function applySurvey(ref, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const sv = l.survey ? JSON.parse(l.survey) : [];
  if (!sv.length) throw new Error("Save the survey first");
  if (orderFor(l)) throw new Error("The order has already gone to the supplier, so the quote can't change now");
  const items = sv.map(o => {
    const it = { type: o.type, location: o.location, qty: o.qty || 1, w: o.w || o.qw, h: o.h || o.qh };
    if (o.type === "window") Object.assign(it, { config: o.config || "2", panes: o.config === "custom" ? o.panes : undefined, openers: o.openers, colour: o.colour, glass: o.glass, pattern: o.pattern, system: o.system });
    else if (o.type === "composite") Object.assign(it, { style: o.style, doorColour: o.doorColour, hardware: o.hardware || "chrome", threshold: o.threshold, extras: o.extras });
    else if (o.type === "custom") Object.assign(it, { product: o.product, glass: o.glass });
    else Object.assign(it, { colour: o.colour, glass: o.glass, pattern: o.pattern, panels: o.panels, range: o.range, style: o.style });
    return P.normalise(it);
  }).filter(it => it.w && it.h);
  if (!items.length) throw new Error("Add the measured sizes first");
  const errs = items.flatMap((it, i) => P.validateItem(it).map(e => `${it.location || "Item " + (i + 1)}: ${e}`));
  if (errs.length) throw new Error(errs.join(". "));
  const acct = D.getAccount(l.account_id);
  let oldCost = null, q;
  if (l.quote_ref && D.getQuote(l.quote_ref)) {
    const old = D.getQuote(l.quote_ref); oldCost = P.priceQuote(old.items, acct).total;
    q = D.updateQuoteItems(l.quote_ref, items, "Updated with the surveyed sizes");
  } else {
    q = D.createQuote({ accountId: l.account_id, jobRef: `${l.name}${l.address ? ", " + l.address : ""}`.slice(0, 120), items });
    linkQuote(l.ref, q.ref, userId);
  }
  const newCost = P.priceQuote(q.items, acct).total;
  const changed = oldCost == null ? null : P.r2(newCost - oldCost);
  addEvent(l.id, "survey", `Survey measurements: quote ${q.ref}${q.version > 1 ? " v" + q.version : ""} ${changed == null ? "created" : changed === 0 ? "price unchanged" : `cost ${changed > 0 ? "up" : "down"} £${Math.abs(changed).toFixed(2)}`}`, nowISO(), userId);
  setCols(l.id, { updated_at: nowISO() });
  const sp = suggestedPrice(l.account_id, q.ref);
  return { quoteRef: q.ref, version: q.version, oldCost, newCost, change: changed, value: l.value, suggested: sp ? sp.price : null };
}

/** Pre-fills the Direct Trade order form from the customer's quote, using Paul's standard spec. */
/** Materials order: every material line on the quote, added up, ready to send to the merchant. */
function defaultSpec(ref) {
  const l = rawLead(ref); if (!l) return null;
  if (l.order_spec) return JSON.parse(l.order_spec);
  const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
  const co = require("./jjco").get(l.account_id);
  const sum = {};
  (q ? q.items : []).forEach(raw => { const it = P.normalise(raw); if (it.type !== "roof") return; it.lines.filter(x => x.material).forEach(x => { const k = x.key + "|" + x.unit; sum[k] = sum[k] || { type: "material", key: x.key, desc: String(x.label).replace(/^Supply and fit /i, "").replace(/, (laid and nailed|bonded|with fittings)$/i, "").replace(/^./, c => c.toUpperCase()), unit: x.unit, qty: 0, location: [], notes: "" }; sum[k].qty = Math.round((sum[k].qty + x.qty) * 100) / 100; if (it.location && !sum[k].location.includes(it.location)) sum[k].location.push(it.location); }); });
  const items = Object.values(sum).map(x => ({ ...x, location: x.location.join(", ") }));
  return { items, merchant: { name: co.merchantName || "", email: co.merchantEmail || "" }, delivery: { address: [l.address, l.postcode].filter(Boolean).join(", "), contact: co.name, phone: co.phone, date: "", access: l.access_notes || "" }, notes: `Job: ${l.name}` };
}

/** JJ's installation survey form (sections A–D, like Paul's paper form). */
D.addCol("leads", "survey_form", "TEXT");
const SURVEY_FORM_FIELDS = ["crew", ...TRADE.survey.b.map(x => x[0]), "notes", "surveyor", "customerSign", "surveyorSign", "signedAt", "signedName"];
const SURVEY_MATERIALS = TRADE.survey.materials;
function getSurveyForm(ref) {
  const l = rawLead(ref); if (!l) return null;
  let f = {}; try { f = l.survey_form ? JSON.parse(l.survey_form) : {}; } catch {}
  if (!Array.isArray(f.materials)) f.materials = SURVEY_MATERIALS.map(item => ({ item, detail: "", qty: "", ready: "" }));
  return f;
}
function saveSurveyForm(ref, body, userId = null) {
  const l = rawLead(ref); if (!l) return null;
  const cur = getSurveyForm(ref), b = body || {};
  for (const k of SURVEY_FORM_FIELDS) if (b[k] !== undefined) cur[k] = /Sign$/.test(k) ? (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(String(b[k])) && String(b[k]).length < 300000 ? b[k] : "") : clean(b[k], k === "notes" ? 3000 : 400);
  if (Array.isArray(b.materials)) cur.materials = SURVEY_MATERIALS.map((item, i) => { const m = b.materials[i] || {}; return { item, detail: clean(m.detail, 200), qty: clean(m.qty, 20), ready: clean(m.ready, 40) }; });
  if (b.customerSign && cur.customerSign) { cur.signedAt = nowISO(); }
  setCols(l.id, { survey_form: JSON.stringify(cur), updated_at: nowISO() });
  addEvent(l.id, "survey", b.customerSign ? `Survey form signed by ${clean(b.signedName, 80) || "the customer"}` : "Survey form saved", nowISO(), userId);
  return cur;
}

/* ---------------- supplier side: order spec ---------------- */
function orderSpecForQuote(quoteRef) {
  const q = D.getQuote(quoteRef); if (!q) return null;
  const o = db.prepare("SELECT spec FROM orders WHERE quote_id = ?").get(q.id);
  return o && o.spec ? JSON.parse(o.spec) : null;
}

/* When the supplier marks an order delivered, the job moves to In stock by itself. */
D.hooks.orderStatus.push(order => {
  const q = db.prepare("SELECT ref FROM quotes WHERE id = ?").get(order.quote_id); if (!q) return;
  const l = db.prepare("SELECT * FROM leads WHERE quote_ref = ?").get(q.ref); if (!l) return;
  const label = { confirmed: "confirmed", in_production: "in production", dispatched: "out for delivery", delivered: "delivered" }[order.status] || order.status;
  addEvent(l.id, "order", `${C.SUPPLIER.short}: order ${order.ref} ${label}`);
  touch(l.id);
  if (order.status === "delivered" && l.stage === "order") setStage(l.ref, "in_stock", { note: "Delivered by " + C.SUPPLIER.short });
});

module.exports = {
  saveOrderSpec, BOARDS, STAGE_LABEL, STAGE_BOARD, FIRST, SOURCES, INTERESTS, ROLES, ORDER_OPTIONS, ORDER_TEXT_FIELDS, REMAKE_ISSUES, REMAKE_STATUS, DEFAULT_TEMPLATES, getSurveyForm, saveSurveyForm, SURVEY_MATERIALS,
  getSettings, saveSettings, listUsers, getUser, addUser, removeUser,
  saveFile, getFile, fileByToken, leadFiles, filePath, deleteFile,
  getLead, rawLead, leadById, listLeads, createLead, updateLead, setStage, stageHooks, bookAppointment, addNote, linkQuote, placeOrder,
  setJob, saveSurvey, addSnag, toggleSnag, signOff, addPayment, planPayments, markPayment, deletePayment,
  saveInvoice, getInvoice, getInvoiceByToken, setInvoiceData, markInvoiceSent, markInvoiceQb, invoicesQbCsv, reportRemake, listRemakes, setRemake,
  proposalToken, leadByProposal, signProposal, payDeposit, suggestedPrice,
  calendar, addCalEvent, deleteCalEvent, sourceReport, summary, myDay, orderSpecForQuote, defaultSpec, applySurvey, orderFor, addEvent, setCols, getEvents, summariseItems,
  kvGet, kvSet, fmtDay, fmtWhen, listPayments,
};
