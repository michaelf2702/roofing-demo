/* ============================================================================
   SUPPLIER TOOLS
   1. Order checker: every order is checked against building regs and common
      mistakes before production (and installers see the same checks before
      they press Send).
   2. Time saved: everything the assistant does, in office hours and pounds.
   3. Account health: installers who've gone quiet, before a competitor notices.
   4. Credit control: limits, invoices, overdue, reminders, "on stop".
   5. Prices & offers: the supplier edits their own price list and runs offers.
   ========================================================================== */
const D = require("./db");
const C = require("./catalog");
const P = require("./pricing");
const AI = require("./ai");
const db = D.db;

const DAY = 864e5;
const nowISO = () => new Date().toISOString();
const kvGet = k => (db.prepare("SELECT value FROM kv WHERE key = ?").get(k) || {}).value;
const kvSet = (k, v) => db.prepare("INSERT INTO kv (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, String(v));

db.exec(`
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS credit (account_id INTEGER PRIMARY KEY, credit_limit REAL, terms_days INTEGER DEFAULT 30, on_stop INTEGER DEFAULT 0, stop_reason TEXT, last_reminder TEXT);
CREATE TABLE IF NOT EXISTS sup_invoices (id INTEGER PRIMARY KEY, account_id INTEGER, order_id INTEGER UNIQUE, number TEXT, amount REAL, issued_at TEXT, due_at TEXT, paid_at TEXT);
CREATE TABLE IF NOT EXISTS offers (id INTEGER PRIMARY KEY, title TEXT, type TEXT, colour TEXT, product TEXT, pct REAL, starts TEXT, ends TEXT, active INTEGER DEFAULT 1, sent_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS bot_log (id INTEGER PRIMARY KEY, kind TEXT, account_id INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS order_checks (order_id INTEGER PRIMARY KEY, issues TEXT, ai TEXT, status TEXT, note TEXT, checked_at TEXT, decided_at TEXT);
CREATE TABLE IF NOT EXISTS acct_contacts (id INTEGER PRIMARY KEY, account_id INTEGER, text TEXT, created_at TEXT);
`);

/* ============================================================================
   1. ORDER CHECKER
   ========================================================================== */
const HABITABLE = /bed|lounge|living|kitchen|dining|study|office|sitting|family|nursery|snug/i;
const BATH = /bath|wc|toilet|en.?suite|shower|cloak/i;
const LOW = /landing|stair|hall/i;
const isSafety = g => /tough|lamin/i.test(String(g || ""));

/** Turns a quote item (no order form) into the same shape the order form uses. */
function specFromItem(it) {
  return { type: it.type, location: it.location || "", w: it.w, h: it.h, qty: it.qty || 1,
    glass: it.type === "composite" ? "Toughened safety" : { standard: "Standard double glazed (A-rated)", toughened: "Toughened safety", laminated: "Laminated" }[it.glass] || "Laminated",
    pattern: it.pattern === "obscure" ? "Satin obscure" : "Clear", hinges: undefined, trickleVents: undefined, sill: undefined, notes: "" };
}

/** Rule checks. Returns [{ level: "stop"|"check"|"info", item, title, detail }]. */
function runChecks(spec, quoteItems = []) {
  const out = [];
  const items = spec && spec.items && spec.items.length ? spec.items : quoteItems.map(specFromItem);
  const fromForm = !!(spec && spec.items && spec.items.length);
  items.forEach((it, i) => {
    const name = `${i + 1}. ${it.location || "Item " + (i + 1)}`;
    const add = (level, title, detail) => out.push({ level, item: name, title, detail });
    const qi = quoteItems[i];
    if (it.type === "window") {
      if (/bed/i.test(it.location) && fromForm && it.hinges !== "Fire escape (egress)")
        add("stop", "Bedroom window without fire-escape hinges", "Building Regs Part B needs an escape window in bedrooms above the ground floor. Fit egress hinges or confirm another window in the room has them.");
      if (fromForm && it.hinges === "Fire escape (egress)" && qi && qi.config) {
        const cfg = P.CFG[qi.config];
        const sizes = cfg.panes.map((p, k) => ({ open: qi.openers && qi.openers[k] && qi.openers[k] !== "fixed", w: Math.round(qi.w * p[2]) - 110, h: Math.round(qi.h * p[3]) - 110 })).filter(x => x.open);
        const best = sizes.sort((a, b) => b.w * b.h - a.w * a.h)[0];
        if (!best) add("stop", "Escape hinges but no opening sash", "Egress hinges are specified, but every pane on this window is fixed.");
        else if (best.w < 450 || best.w * best.h < 330000) add("check", "Escape opening may be too small", `Largest opener gives a clear opening of about ${best.w} × ${best.h} mm. Escape windows need at least 450 mm wide and 0.33 m².`);
      }
      if ((LOW.test(it.location) || +it.h >= 1500) && !isSafety(it.glass))
        add("check", "Glass may be in a critical location", `${LOW.test(it.location) ? "Landings, stairs and halls" : `At ${it.h} mm tall the bottom of the glass is likely`} within 800 mm of the floor. Part K needs toughened or laminated glass there.`);
      if (BATH.test(it.location) && /^clear$/i.test(it.pattern || ""))
        add("check", "Bathroom window with clear glass", "Obscure glass is usual in bathrooms and toilets. Check it hasn't been missed.");
      if (fromForm && HABITABLE.test(it.location) && it.trickleVents === "None")
        add("check", "No trickle vents in a habitable room", "Part F usually needs background ventilation when windows are replaced. Add frame or glass vents, or confirm the room is vented another way.");
      if (fromForm && /bed/i.test(it.location) && it.hinges === "Fire escape (egress)" && it.restrictors === "None")
        add("info", "No restrictors on a bedroom window", "Child restrictors are often wanted on upstairs bedrooms. Worth a quick check.");
    }
    if (["composite", "french", "bifold"].includes(it.type) && !isSafety(it.glass))
      add("stop", "Door without safety glass", "Glass in doors must be toughened or laminated (Building Regs Part K).");
    if (it.type === "bifold" && qi && qi.panels && qi.w / qi.panels > 1000)
      add("check", "Very wide bi-fold panels", `${Math.round(qi.w / qi.panels)} mm per panel. Over 1,000 mm gets heavy; consider an extra panel.`);
    if (fromForm && /sill/i.test(it.notes || "") && (!it.sill || it.sill === "None"))
      add("check", "Survey mentions the sill but none is ordered", `Survey notes say "${String(it.notes).slice(0, 80)}" but no sill is on the order.`);
    if (fromForm && it.type === "window" && /white/i.test(it.hardwareColour || "") && /anthracite|black|grey/i.test(it.colourOut || ""))
      add("info", "White handles on a dark window", "Most installers fit black or chrome handles on anthracite or black frames. Just confirm.");
  });
  if (fromForm) {
    const d = spec.delivery || {};
    if (!d.address) out.push({ level: "check", item: "Delivery", title: "No delivery address", detail: "Add where it's going." });
    if (!d.phone) out.push({ level: "info", item: "Delivery", title: "No site contact number", detail: "The driver will need someone to call on the day." });
  } else out.push({ level: "info", item: "Order", title: "Ordered without the full order form", detail: "Placed straight from the quote (e.g. on WhatsApp), so hinges, vents and sills weren't specified. The office should confirm them before production." });
  return out;
}
const rank = { stop: 0, check: 1, info: 2 };
const verdict = issues => issues.some(x => x.level === "stop") ? "stop" : issues.some(x => x.level === "check") ? "check" : "pass";

function checkOrder(orderId) {
  const o = db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId); if (!o) return null;
  const q = db.prepare("SELECT * FROM quotes WHERE id = ?").get(o.quote_id);
  const items = q ? JSON.parse(q.items) : [];
  const spec = o.spec ? JSON.parse(o.spec) : null;
  const issues = runChecks(spec, items).sort((a, b) => rank[a.level] - rank[b.level]);
  const prev = db.prepare("SELECT * FROM order_checks WHERE order_id = ?").get(orderId);
  const status = prev && prev.status !== "pending" ? prev.status : "pending";
  db.prepare("INSERT INTO order_checks (order_id, issues, status, checked_at) VALUES (?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET issues = excluded.issues, checked_at = excluded.checked_at")
    .run(orderId, JSON.stringify(issues), status, nowISO());
  // AI second opinion runs in the background (only with a Claude key)
  if (AI.on() && spec) aiSecondOpinion(orderId, spec, issues).catch(() => {});
  return getCheck(orderId);
}
async function aiSecondOpinion(orderId, spec, issues) {
  const text = await AI.ask({ system: "You are an experienced order checker at a UK uPVC window and door fabricator. Given an order specification and the issues already flagged, list up to 3 OTHER things worth querying with the installer before production (mismatched options, unusual sizes, missing info). Be specific and brief. Reply as a JSON array of strings, or [] if nothing else stands out.", content: JSON.stringify({ items: spec.items, delivery: spec.delivery, already_flagged: issues.map(i => i.title) }).slice(0, 12000), maxTokens: 400 });
  const arr = AI.json(text);
  if (Array.isArray(arr)) db.prepare("UPDATE order_checks SET ai = ? WHERE order_id = ?").run(JSON.stringify(arr.slice(0, 3).map(s => String(s).slice(0, 240))), orderId);
}
function getCheck(orderId) {
  const r = db.prepare("SELECT * FROM order_checks WHERE order_id = ?").get(orderId); if (!r) return null;
  const issues = JSON.parse(r.issues || "[]");
  return { ...r, issues, ai: r.ai ? JSON.parse(r.ai) : [], verdict: verdict(issues), counts: { stop: issues.filter(i => i.level === "stop").length, check: issues.filter(i => i.level === "check").length, info: issues.filter(i => i.level === "info").length } };
}
const checkForQuote = quoteRef => { const o = db.prepare("SELECT o.id FROM orders o JOIN quotes q ON q.id = o.quote_id WHERE q.ref = ?").get(String(quoteRef).toUpperCase()); return o ? getCheck(o.id) || checkOrder(o.id) : null; };
/** Supplier's decision: approve for production, or send a query back to the installer. */
function decide(orderRef, { status, note }) {
  const o = D.getOrder(orderRef); if (!o) throw new Error("Order not found");
  if (!["approved", "query"].includes(status)) throw new Error("Choose approve or query");
  if (!getCheck(o.id)) checkOrder(o.id);
  db.prepare("UPDATE order_checks SET status = ?, note = ?, decided_at = ? WHERE order_id = ?").run(status, String(note || "").slice(0, 600), nowISO(), o.id);
  D.addEvent(o.quote_id, status === "approved" ? "order" : "handover", status === "approved" ? `Order checked and approved for production` : `Query sent to the installer: ${String(note || "").slice(0, 300)}`);
  // tell the installer on their customer's timeline too
  const q = db.prepare("SELECT ref FROM quotes WHERE id = ?").get(o.quote_id);
  const lead = q && db.prepare("SELECT id FROM leads WHERE quote_ref = ?").get(q.ref);
  if (lead) db.prepare("INSERT INTO lead_events (lead_id, type, text, created_at) VALUES (?,?,?,?)").run(lead.id, "order", status === "approved" ? `${C.SUPPLIER.short} checked order ${o.ref}: approved for production ✓` : `${C.SUPPLIER.short} has a query on order ${o.ref}: "${String(note || "").slice(0, 300)}"`, nowISO());
  return getCheck(o.id);
}
function checksList() {
  return db.prepare(`SELECT o.id, o.ref, o.status, o.total, o.created_at, o.delivery_date, q.ref AS quote_ref, q.job_ref, a.name AS account, a.code, c.status AS check_status
    FROM orders o JOIN quotes q ON q.id = o.quote_id JOIN accounts a ON a.id = o.account_id LEFT JOIN order_checks c ON c.order_id = o.id ORDER BY o.created_at DESC LIMIT 200`).all()
    .map(r => { const c = getCheck(r.id) || checkOrder(r.id); return { ...r, verdict: c.verdict, counts: c.counts, check_status: c.status, top: c.issues[0] || null }; });
}

/* ============================================================================
   2. TIME SAVED (what the assistant did, in office time)
   ========================================================================== */
const MINUTES = { price: 12, change: 6, question: 3, order: 10, check: 6 };
const LABEL = { price: "Quotes priced", change: "Quote changes", question: "Questions answered", order: "Orders taken", check: "Orders checked" };
const logBot = (kind, accountId = null, at = nowISO()) => db.prepare("INSERT INTO bot_log (kind, account_id, created_at) VALUES (?,?,?)").run(kind, accountId, at);
function timeSaved(days = 7) {
  const since = new Date(Date.now() - days * DAY).toISOString();
  const rate = +(kvGet("office_rate") || 15);
  const counts = Object.fromEntries(Object.keys(MINUTES).map(k => [k, 0]));
  for (const r of db.prepare("SELECT kind, COUNT(*) AS n FROM bot_log WHERE created_at >= ? GROUP BY kind").all(since)) counts[r.kind] = r.n;
  counts.check = db.prepare("SELECT COUNT(*) AS n FROM order_checks WHERE checked_at >= ?").get(since).n;
  const minutes = Object.entries(counts).reduce((s, [k, n]) => s + n * MINUTES[k], 0);
  // per day for the chart
  const byDay = [];
  for (let i = Math.min(days, 30) - 1; i >= 0; i--) {
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - i); const d1 = new Date(d0.getTime() + DAY);
    let m = 0; for (const r of db.prepare("SELECT kind, COUNT(*) AS n FROM bot_log WHERE created_at >= ? AND created_at < ? GROUP BY kind").all(d0.toISOString(), d1.toISOString())) m += r.n * MINUTES[r.kind];
    byDay.push({ day: d0.toISOString(), hours: Math.round(m / 6) / 10 });
  }
  const avgReply = db.prepare("SELECT text FROM quote_events WHERE type = 'sent' AND text LIKE 'Priced on WhatsApp in %' AND created_at >= ?").all(since).map(r => +(r.text.match(/in (\d+)/) || [])[1]).filter(Boolean);
  return { days, rate, counts, labels: LABEL, minutesEach: MINUTES, hours: Math.round(minutes / 6) / 10, money: Math.round(minutes / 60 * rate), byDay,
    avgReplySecs: avgReply.length ? Math.round(avgReply.reduce((a, b) => a + b, 0) / avgReply.length) : null, outOfHours: db.prepare("SELECT COUNT(*) AS n FROM bot_log WHERE created_at >= ? AND (CAST(strftime('%H', created_at) AS INTEGER) < 7 OR CAST(strftime('%H', created_at) AS INTEGER) >= 17 OR strftime('%w', created_at) IN ('0'))").get(since).n };
}
// log everything the assistant handles (WhatsApp and in-app)
const bot = require("./bot");
const REF_RE = /\bQ-\d{4}-\d{4}\b/i;
const origHandle = bot.handleMessage;
bot.handleMessage = async function (channel, text, opts) {
  const replies = await origHandle.apply(this, arguments);
  try {
    const conv = D.getConversation(channel);
    const s = String(text || "");
    const kind = REF_RE.test(s) ? "price" : /^\s*confirm\b/i.test(s) ? "order" : /(change|switch|swap|make it|instead)/i.test(s) && conv.last_quote_ref ? "change" : "question";
    logBot(kind, conv.account_id || null);
  } catch {}
  return replies;
};

/* ============================================================================
   3. ACCOUNT HEALTH
   ========================================================================== */
function accountHealth() {
  const now = Date.now();
  return D.getAccounts().map(a => {
    const orders = db.prepare("SELECT created_at, total FROM orders WHERE account_id = ? ORDER BY created_at").all(a.id);
    const times = orders.map(o => new Date(o.created_at).getTime());
    const gaps = times.slice(1).map((t, i) => (t - times[i]) / DAY).filter(g => g > 0.2);
    const usual = gaps.length ? Math.max(3, Math.round(gaps.slice(-6).reduce((x, y) => x + y, 0) / Math.min(6, gaps.length))) : null;
    const last = times.length ? times[times.length - 1] : null;
    const since = last ? Math.floor((now - last) / DAY) : null;
    const spend = (from, to) => orders.filter(o => { const t = new Date(o.created_at).getTime(); return t >= now - from * DAY && t < now - to * DAY; }).reduce((s, o) => s + o.total, 0);
    const s30 = spend(30, 0), p30 = spend(60, 30);
    const quotes30 = db.prepare("SELECT COUNT(*) AS n FROM quotes WHERE account_id = ? AND created_at >= ?").get(a.id, new Date(now - 30 * DAY).toISOString()).n;
    let status = "healthy", reason = "";
    if (!orders.length) { status = "new"; reason = "No orders yet"; }
    else if (usual && since > usual * 2.5 && since >= 14) { status = "risk"; reason = `Usually orders every ${usual} days. Nothing for ${since} days.`; }
    else if (usual && since > usual * 1.5 && since >= 7) { status = "slowing"; reason = `Usually orders every ${usual} days. ${since} days since the last one.`; }
    else if (p30 > 0 && s30 < p30 * 0.5) { status = "slowing"; reason = `Spend down ${Math.round((1 - s30 / p30) * 100)}% on the month before.`; }
    else reason = usual ? `Orders about every ${usual} days` : "Ordering regularly";
    const lastContact = db.prepare("SELECT created_at, text FROM acct_contacts WHERE account_id = ? ORDER BY created_at DESC LIMIT 1").get(a.id);
    return { code: a.code, name: a.name, contact: a.contact, phone: a.phone, tier: a.tier, status, reason, usual, since, spend30: Math.round(s30), spendPrev30: Math.round(p30), quotes30, orders: orders.length, lastContact };
  }).sort((x, y) => ({ risk: 0, slowing: 1, new: 2, healthy: 3 }[x.status] - { risk: 0, slowing: 1, new: 2, healthy: 3 }[y.status]) || (y.since || 0) - (x.since || 0));
}
function logContact(code, text) {
  const a = D.getAccount(code); if (!a) throw new Error("Account not found");
  const t = String(text || "").trim().slice(0, 500) || "Called";
  db.prepare("INSERT INTO acct_contacts (account_id, text, created_at) VALUES (?,?,?)").run(a.id, t, nowISO());
  D.addNote(a.id, `Account check-in: ${t}`, "Sales");
  return { ok: true };
}

/* ============================================================================
   4. CREDIT CONTROL
   ========================================================================== */
const DEFAULT_LIMIT = { Gold: 25000, Silver: 15000, Bronze: 8000, Standard: 5000 };
function ensureCredit(a) {
  if (!db.prepare("SELECT 1 FROM credit WHERE account_id = ?").get(a.id)) db.prepare("INSERT INTO credit (account_id, credit_limit, terms_days) VALUES (?,?,30)").run(a.id, DEFAULT_LIMIT[a.tier] || 5000);
  return db.prepare("SELECT * FROM credit WHERE account_id = ?").get(a.id);
}
const invNumber = () => `NT-${String(4000 + db.prepare("SELECT COUNT(*) AS n FROM sup_invoices").get().n + 1)}`;
function invoiceOrder(o, issuedAt = o.created_at) {
  if (db.prepare("SELECT 1 FROM sup_invoices WHERE order_id = ?").get(o.id)) return;
  const a = D.getAccount(o.account_id); const cr = ensureCredit(a);
  const due = new Date(new Date(issuedAt).getTime() + (cr.terms_days || 30) * DAY).toISOString();
  db.prepare("INSERT INTO sup_invoices (account_id, order_id, number, amount, issued_at, due_at) VALUES (?,?,?,?,?,?)").run(o.account_id, o.id, invNumber(), o.total, issuedAt, due);
}
function creditRow(a) {
  const cr = ensureCredit(a);
  const inv = db.prepare("SELECT * FROM sup_invoices WHERE account_id = ? ORDER BY issued_at DESC").all(a.id);
  const open = inv.filter(i => !i.paid_at);
  const now = Date.now();
  const overdue = open.filter(i => new Date(i.due_at).getTime() < now);
  const balance = open.reduce((s, i) => s + i.amount, 0);
  const od = overdue.reduce((s, i) => s + i.amount, 0);
  const oldest = overdue.length ? Math.floor((now - Math.min(...overdue.map(i => new Date(i.due_at).getTime()))) / DAY) : 0;
  const status = cr.on_stop ? "stop" : od > 0 && oldest > 30 ? "late" : od > 0 ? "overdue" : balance > cr.credit_limit ? "over" : balance > cr.credit_limit * 0.85 ? "near" : "ok";
  return { code: a.code, name: a.name, contact: a.contact, email: a.email, tier: a.tier, limit: cr.credit_limit, terms: cr.terms_days, onStop: !!cr.on_stop, stopReason: cr.stop_reason, lastReminder: cr.last_reminder,
    balance: P.r2(balance), overdue: P.r2(od), oldestDays: oldest, available: P.r2(cr.credit_limit - balance), status, invoices: inv.slice(0, 30).map(i => ({ ...i, overdue: !i.paid_at && new Date(i.due_at).getTime() < now, order: (db.prepare("SELECT ref FROM orders WHERE id = ?").get(i.order_id) || {}).ref })) };
}
const creditList = () => D.getAccounts().map(creditRow).sort((x, y) => ({ stop: 0, late: 1, overdue: 2, over: 3, near: 4, ok: 5 }[x.status] - { stop: 0, late: 1, overdue: 2, over: 3, near: 4, ok: 5 }[y.status]) || y.overdue - x.overdue);
function setCredit(code, body) {
  const a = D.getAccount(code); if (!a) throw new Error("Account not found"); ensureCredit(a);
  if (body.limit !== undefined) db.prepare("UPDATE credit SET credit_limit = ? WHERE account_id = ?").run(Math.max(0, +body.limit || 0), a.id);
  if (body.terms !== undefined) db.prepare("UPDATE credit SET terms_days = ? WHERE account_id = ?").run(Math.max(0, Math.min(120, +body.terms || 30)), a.id);
  if (body.onStop !== undefined) {
    db.prepare("UPDATE credit SET on_stop = ?, stop_reason = ? WHERE account_id = ?").run(body.onStop ? 1 : 0, body.onStop ? String(body.reason || "Overdue balance").slice(0, 200) : null, a.id);
    D.addNote(a.id, body.onStop ? `Account put ON STOP: ${body.reason || "Overdue balance"}` : "Account taken off stop", "Accounts");
  }
  return creditRow(a);
}
function markInvoicePaid(id, paid = true) {
  const i = db.prepare("SELECT * FROM sup_invoices WHERE id = ?").get(+id); if (!i) throw new Error("Invoice not found");
  db.prepare("UPDATE sup_invoices SET paid_at = ? WHERE id = ?").run(paid ? nowISO() : null, i.id);
  return creditRow(D.getAccount(i.account_id));
}
function reminderText(code) {
  const r = creditRow(D.getAccount(code));
  const od = r.invoices.filter(i => i.overdue);
  return { to: r.email, subject: `Overdue account: ${r.name}`, body: `Hi ${String(r.contact || "").split(" ")[0] || "there"},\n\nA quick reminder that the following invoice${od.length > 1 ? "s are" : " is"} now overdue on your ${C.SUPPLIER.short} account:\n\n${od.map(i => `• ${i.number} (order ${i.order}): £${i.amount.toFixed(2)}, due ${new Date(i.due_at).toLocaleDateString("en-GB")}`).join("\n")}\n\nTotal overdue: £${r.overdue.toFixed(2)}\n\nPlease arrange payment by bank transfer, quoting your account code ${r.code}. If you've already paid, thank you, and please ignore this.\n\nAccounts team\n${C.SUPPLIER.name}` };
}
function remind(code) {
  const a = D.getAccount(code); if (!a) throw new Error("Account not found"); ensureCredit(a);
  db.prepare("UPDATE credit SET last_reminder = ? WHERE account_id = ?").run(nowISO(), a.id);
  D.addNote(a.id, "Overdue reminder sent", "Accounts");
  return reminderText(code);
}
// accounts on stop can't place new orders (app, order form or WhatsApp)
D.hooks.beforeOrder.push(q => {
  const cr = db.prepare("SELECT on_stop, stop_reason FROM credit WHERE account_id = ?").get(q.account_id);
  if (cr && cr.on_stop) throw new Error(`This account is on stop (${cr.stop_reason || "overdue balance"}), so new orders are paused. Please contact ${C.SUPPLIER.short} accounts on ${C.SUPPLIER.phoneDisplay}.`);
});
// every new order: invoice it and check it
D.hooks.orderCreated.push(o => { invoiceOrder(o, o.created_at); checkOrder(o.id); });

/* ============================================================================
   5. PRICES & OFFERS
   ========================================================================== */
// editable fields: [group, key, field, label]
const PRICE_FIELDS = [
  ...Object.entries(C.PRODUCTS).flatMap(([k, p]) => [p.base !== undefined ? ["PRODUCTS", k, "base", `${p.label}: base`] : null, p.basePerPanel !== undefined ? ["PRODUCTS", k, "basePerPanel", `${p.label}: per panel`] : null, p.perM2 ? ["PRODUCTS", k, "perM2", `${p.label}: per m²`] : null, p.perExtraPane !== undefined ? ["PRODUCTS", k, "perExtraPane", `${p.label}: each extra pane`] : null].filter(Boolean)),
  ...Object.entries(C.OPENERS).filter(([k]) => k !== "fixed").map(([k, o]) => ["OPENERS", k, "price", `Opener: ${o.label}`]),
  ...Object.entries(C.COLOURS).filter(([k]) => k !== "white").map(([k, c]) => ["COLOURS", k, "pct", `Colour uplift: ${c.label} (%)`]),
  ...Object.entries(C.GLASS).filter(([k]) => k !== "standard").map(([k, g]) => ["GLASS", k, "perM2", `Glass: ${g.label} (per m²)`]),
  ["PATTERNS", "obscure", "perM2", "Obscure glass (per m²)"],
  ...Object.entries(C.DOOR_STYLES).filter(([, s]) => s.price).map(([k, s]) => ["DOOR_STYLES", k, "price", `Door style: ${s.label}`]),
  ...Object.entries(C.DOOR_COLOURS).filter(([, c]) => !c.standard).map(([k, c]) => ["DOOR_COLOURS", k, "price", `Door colour: ${c.label}`]),
  ...Object.entries(C.HARDWARE).filter(([, h]) => h.price).map(([k, h]) => ["HARDWARE", k, "price", `Hardware: ${h.label}`]),
  ["PRICING", null, "delivery", "Delivery charge"], ["PRICING", null, "freeDeliveryOver", "Free delivery over (net)"],
];
const fkey = f => `${f[0]}.${f[1] || ""}.${f[2]}`;
const ORIGINAL = Object.fromEntries(PRICE_FIELDS.map(f => [fkey(f), f[1] ? C[f[0]][f[1]][f[2]] : C[f[0]][f[2]]]));
function applyOverrides() {
  const ov = JSON.parse(kvGet("price_overrides") || "{}");
  for (const f of PRICE_FIELDS) { const k = fkey(f); const v = k in ov ? ov[k] : ORIGINAL[k]; if (f[1]) C[f[0]][f[1]][f[2]] = v; else C[f[0]][f[2]] = v; }
}
function priceList() {
  const ov = JSON.parse(kvGet("price_overrides") || "{}");
  const tiers = {}; for (const a of D.getAccounts()) tiers[a.tier] = a.discount;
  const last = JSON.parse(kvGet("price_import_last") || "null");
  return { grids: Object.entries(C.GRIDS).map(([key, g]) => ({ key, title: g.title, source: g.source, widths: [g.widths[0], g.widths[g.widths.length - 1]], heights: [g.heights[0], g.heights[g.heights.length - 1]], sizes: g.widths.length * g.heights.length, openersIncluded: !!g.openersIncluded })),
    lastImport: last, canUndo: !!kvGet("price_backup"),
    fields: PRICE_FIELDS.map(f => { const k = fkey(f); const pct = f[0] === "COLOURS"; const cur = f[1] ? C[f[0]][f[1]][f[2]] : C[f[0]][f[2]]; return { key: k, group: f[0], label: f[3], value: pct ? Math.round(cur * 1000) / 10 : cur, original: pct ? Math.round(ORIGINAL[k] * 1000) / 10 : ORIGINAL[k], pct, changed: k in ov }; }),
    tiers: Object.entries(tiers).map(([t, d]) => ({ tier: t, pct: Math.round(d * 1000) / 10, accounts: D.getAccounts().filter(a => a.tier === t).length })).sort((a, b) => b.pct - a.pct) };
}
function savePrices({ fields = {}, tiers = {} }) {
  const ov = JSON.parse(kvGet("price_overrides") || "{}");
  for (const f of PRICE_FIELDS) {
    const k = fkey(f); if (!(k in fields)) continue;
    let v = +fields[k]; if (!isFinite(v) || v < 0) throw new Error(`Check the price for "${f[3]}"`);
    if (f[0] === "COLOURS") v = Math.round(v * 10) / 1000;
    if (Math.abs(v - ORIGINAL[k]) < 1e-9) delete ov[k]; else ov[k] = v;
  }
  kvSet("price_overrides", JSON.stringify(ov)); applyOverrides();
  for (const [t, pct] of Object.entries(tiers)) { const v = Math.max(0, Math.min(60, +pct || 0)) / 100; db.prepare("UPDATE accounts SET discount = ? WHERE tier = ?").run(v, t); }
  return priceList();
}
function resetPrices() { kvSet("price_overrides", "{}"); applyOverrides(); return priceList(); }
/* field access for the price list importer */
const fieldDefs = () => PRICE_FIELDS.map(f => ({ key: fkey(f), group: f[0], label: f[3], pct: f[0] === "COLOURS" }));
const fieldByKey = k => PRICE_FIELDS.find(f => fkey(f) === k);
function getField(k) { const f = fieldByKey(k); return f ? (f[1] ? C[f[0]][f[1]][f[2]] : C[f[0]][f[2]]) : undefined; }
function setField(k, v) { const f = fieldByKey(k); if (!f) return; if (f[1]) C[f[0]][f[1]][f[2]] = v; else C[f[0]][f[2]] = v; }
/* size-grid price tables from an imported price list */
function loadGrids() { const g = JSON.parse(kvGet("price_grids") || "{}"); for (const k of Object.keys(C.GRIDS)) delete C.GRIDS[k]; Object.assign(C.GRIDS, g); return C.GRIDS; }
function saveGrids(g) { kvSet("price_grids", JSON.stringify(g)); return loadGrids(); }

function loadOffers() {
  const rows = db.prepare("SELECT * FROM offers ORDER BY created_at DESC").all();
  C.OFFERS.length = 0; rows.forEach(r => C.OFFERS.push({ ...r, active: !!r.active }));
  return rows;
}
const offerState = o => { const now = Date.now(); if (!o.active) return "paused"; if (o.starts && new Date(o.starts).getTime() > now) return "scheduled"; if (o.ends && new Date(o.ends).getTime() < now) return "ended"; return "live"; };
function listOffers() { return loadOffers().map(o => ({ ...o, active: !!o.active, state: offerState(o), describe: describeOffer(o) })); }
function describeOffer(o) {
  if (o.type === "colour") return `${(C.COLOURS[o.colour] || {}).label || o.colour} at white price (no colour uplift)`;
  return `${Math.round(o.pct * 100)}% off ${o.product === "all" ? "everything" : (C.PRODUCTS[o.product] || {}).label || o.product}`;
}
function saveOffer(body) {
  const type = body.type === "colour" ? "colour" : "pct";
  if (type === "colour" && !C.COLOURS[body.colour]) throw new Error("Choose a colour");
  if (type === "pct" && !(body.product === "all" || C.PRODUCTS[body.product])) throw new Error("Choose a product");
  const pct = type === "pct" ? Math.max(1, Math.min(50, +body.pct || 0)) / 100 : null;
  if (type === "pct" && !pct) throw new Error("Enter the % off");
  const title = String(body.title || "").trim().slice(0, 100) || (type === "colour" ? `${C.COLOURS[body.colour].label.split(" on ")[0]} at white price` : `${Math.round(pct * 100)}% off ${body.product === "all" ? "everything" : C.PRODUCTS[body.product].label.toLowerCase() + "s"}`);
  const starts = body.starts ? new Date(body.starts).toISOString() : nowISO();
  const ends = body.ends ? new Date(body.ends + (String(body.ends).length <= 10 ? "T23:59:59" : "")).toISOString() : null;
  if (body.id) db.prepare("UPDATE offers SET title = ?, type = ?, colour = ?, product = ?, pct = ?, starts = ?, ends = ? WHERE id = ?").run(title, type, body.colour || null, body.product || null, pct, starts, ends, +body.id);
  else db.prepare("INSERT INTO offers (title, type, colour, product, pct, starts, ends, active, created_at) VALUES (?,?,?,?,?,?,?,1,?)").run(title, type, type === "colour" ? body.colour : null, type === "pct" ? body.product : null, pct, starts, ends, nowISO());
  return listOffers();
}
function toggleOffer(id, active) { db.prepare("UPDATE offers SET active = ? WHERE id = ?").run(active ? 1 : 0, +id); return listOffers(); }
function deleteOffer(id) { db.prepare("DELETE FROM offers WHERE id = ?").run(+id); return listOffers(); }
/** "Send to all installers": the message that goes on WhatsApp / email / their dashboards. */
function broadcastText(id) {
  const o = db.prepare("SELECT * FROM offers WHERE id = ?").get(+id); if (!o) throw new Error("Offer not found");
  return `🎉 *${o.title}* at ${C.SUPPLIER.short}\n${describeOffer(o)}${o.ends ? `, until ${new Date(o.ends).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}.\nIt's already applied: just send your quote link here as usual and the price comes back with the offer included.`;
}
function markBroadcast(id) { db.prepare("UPDATE offers SET sent_at = ? WHERE id = ?").run(nowISO(), +id); D.getAccounts().forEach(a => D.addNote(a.id, `Offer sent: ${db.prepare("SELECT title FROM offers WHERE id = ?").get(+id).title}`, "Sales")); return listOffers(); }
const liveOffers = () => listOffers().filter(o => o.state === "live");

/* ============================================================================
   DEMO DATA (once per database)
   ========================================================================== */
function seed() {
  applyOverrides(); loadGrids(); loadOffers();
  if (kvGet("supplier_version") === "1") return;
  let s = 99; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const now = Date.now();
  // story for the demo: Pennine (a big Gold account) has gone quiet, Kirkgate is slowing down
  const shift = (code, days) => { const a = D.getAccount(code); if (a) db.prepare("UPDATE orders SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at, ?) WHERE account_id = ?").run(`-${days} days`, a.id); };
  shift("PHW-052", 22); shift("KGI-019", 21);
  // credit + an invoice for every existing order
  for (const a of D.getAccounts()) ensureCredit(a);
  for (const o of db.prepare("SELECT * FROM orders ORDER BY created_at").all()) invoiceOrder(o, o.created_at);
  // most older invoices paid; a couple of accounts behind
  for (const i of db.prepare("SELECT * FROM sup_invoices").all()) {
    const a = D.getAccount(i.account_id);
    const age = (now - new Date(i.issued_at).getTime()) / DAY;
    const behind = a.code === "ASF-008" || (a.code === "PFC-003" && age > 34 && age < 50);
    if (age > 26 && !behind && rnd() < 0.92) db.prepare("UPDATE sup_invoices SET paid_at = ? WHERE id = ?").run(new Date(new Date(i.due_at).getTime() - rnd() * 6 * DAY).toISOString(), i.id);
  }
  const asf = D.getAccount("ASF-008"); if (asf) { db.prepare("UPDATE credit SET credit_limit = 3000, on_stop = 1, stop_reason = 'Overdue over 30 days' WHERE account_id = ?").run(asf.id); }
  const bfl = D.getAccount("BFL-041"); if (bfl) db.prepare("UPDATE credit SET credit_limit = 6000 WHERE account_id = ?").run(bfl.id);
  // order checks for every existing order
  for (const o of db.prepare("SELECT id, created_at FROM orders").all()) { checkOrder(o.id); db.prepare("UPDATE order_checks SET status = 'approved', checked_at = ?, decided_at = ? WHERE order_id = ? AND ? < ?").run(o.created_at, o.created_at, o.id, o.created_at, new Date(now - 2 * DAY).toISOString()); }
  // three recent orders typed in with real-world mistakes, waiting to be checked
  const recent = db.prepare("SELECT o.* FROM orders o JOIN accounts a ON a.id = o.account_id WHERE a.code NOT IN ('CWD-014', 'PHW-052') AND o.created_at >= ? ORDER BY o.created_at DESC LIMIT 3").all(new Date(now - 4 * DAY).toISOString());
  recent.forEach((o, n) => {
    const q = db.prepare("SELECT items FROM quotes WHERE id = ?").get(o.quote_id); let items = JSON.parse(q.items);
    if (n === 0 && !items.some(it => it.type === "window")) return;
    const spec = { items: items.map((it, i) => ({ ...specFromItem(it), desc: P.describeItem(it), colourOut: (C.COLOURS[it.colour] || {}).label || "White", colourIn: "White", frameStyle: "Chamfered", bead: "Ovalo", spacer: "Black", hardwareColour: "Chrome", handle: "Locking",
      hinges: "Easy-clean", restrictors: "None", trickleVents: "Frame vent", sill: "150mm", sillHorns: "No horns", bars: "None", addOns: "None", ...(it.type === "composite" ? { glass: "Toughened safety", letterplate: "Standard", lock: "Multipoint + 3-star cylinder", threshold: "Standard" } : {}) })),
      delivery: { address: "Site address on file", contact: "", phone: n === 2 ? "" : "07700 900111", date: "", access: "" }, notes: "", sentAt: o.created_at };
    const w = spec.items.findIndex(x => x.type === "window");
    if (n === 0 && w >= 0) { spec.items[w].location = "Back bedroom"; spec.items[w].hinges = "Standard friction"; }
    if (n === 1 && w >= 0) { spec.items[w].location = "Lounge"; spec.items[w].trickleVents = "None"; const b = spec.items.find((x, i) => i !== w && x.type === "window"); if (b) { b.location = "Bathroom"; b.pattern = "Clear"; } }
    if (n === 2) { const d = spec.items.find(x => ["french", "bifold", "composite"].includes(x.type)); if (d) d.glass = "Standard double glazed (A-rated)"; else if (w >= 0) { spec.items[w].location = "Landing"; spec.items[w].glass = "Standard double glazed (A-rated)"; } }
    db.prepare("UPDATE orders SET spec = ? WHERE id = ?").run(JSON.stringify(spec), o.id);
    db.prepare("UPDATE order_checks SET status = 'pending', decided_at = NULL WHERE order_id = ?").run(o.id);
    checkOrder(o.id);
  });
  // what the assistant has handled over the last 60 days (busier on weekdays, some out of hours)
  const ins = db.prepare("INSERT INTO bot_log (kind, account_id, created_at) VALUES (?,?,?)");
  const accts = D.getAccounts();
  for (let d = 60; d >= 0; d--) {
    const day = new Date(now - d * DAY); const wd = day.getDay();
    const n = wd === 0 ? 3 : wd === 6 ? 9 : 26 + Math.floor(rnd() * 18);
    for (let k = 0; k < n; k++) {
      const t = new Date(day); const outOfHours = rnd() < 0.18; t.setHours(outOfHours ? (rnd() < .5 ? 6 : 18 + Math.floor(rnd() * 4)) : 7 + Math.floor(rnd() * 10), Math.floor(rnd() * 60), 0, 0);
      if (t.getTime() > now) continue;
      const r = rnd(); const kind = r < 0.38 ? "price" : r < 0.55 ? "change" : r < 0.93 ? "question" : "order";
      ins.run(kind, accts[Math.floor(rnd() * accts.length)].id, t.toISOString());
    }
  }
  // an offer running now, and one booked for next month
  const endMonth = new Date(); endMonth.setMonth(endMonth.getMonth() + 1, 0); endMonth.setHours(23, 59, 0, 0);
  db.prepare("INSERT INTO offers (title, type, colour, product, pct, starts, ends, active, sent_at, created_at) VALUES (?,?,?,?,?,?,?,1,?,?)").run("Anthracite at white price", "colour", "anthWhite", null, null, new Date(now - 5 * DAY).toISOString(), endMonth.toISOString(), new Date(now - 5 * DAY).toISOString(), new Date(now - 6 * DAY).toISOString());
  const nm1 = new Date(endMonth.getTime() + DAY); nm1.setHours(0, 0, 0, 0); const nm2 = new Date(nm1); nm2.setMonth(nm2.getMonth() + 1, 0); nm2.setHours(23, 59, 0, 0);
  db.prepare("INSERT INTO offers (title, type, colour, product, pct, starts, ends, active, created_at) VALUES (?,?,?,?,?,?,?,1,?)").run("10% off composite doors", "pct", null, "composite", 0.10, nm1.toISOString(), nm2.toISOString(), nowISO());
  loadOffers();
  // account check-ins
  const pfc = D.getAccount("PFC-003"); if (pfc) db.prepare("INSERT INTO acct_contacts (account_id, text, created_at) VALUES (?,?,?)").run(pfc.id, "Spoke to Tom, quiet month, says work picks up in November", new Date(now - 20 * DAY).toISOString());
  kvSet("office_rate", 15);
  kvSet("supplier_version", "1");
}

module.exports = { fieldDefs, getField, setField, loadGrids, saveGrids, applyOverrides, runChecks, checkOrder, getCheck, checkForQuote, decide, checksList, timeSaved, logBot, accountHealth, logContact, creditList, creditRow, setCredit, markInvoicePaid, remind, reminderText, priceList, savePrices, resetPrices, listOffers, saveOffer, toggleOffer, deleteOffer, broadcastText, markBroadcast, liveOffers, seed, kvGet, kvSet };
