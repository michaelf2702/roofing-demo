/* ============================================================================
   ZELOSLUX TRADE APP: the Northline installer platform, set up for one trade
   by trade.js (this copy: roofing). CRM and pipeline, calendar, quote builder,
   customer quotes, pre-start checks, materials orders, team phones, invoices.
   Run: npm start (Node 22+). DEMO=1 adds the demo firm's customers.
   ========================================================================== */
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const C = require("./catalog");
const P = require("./pricing");
const D = require("./db");
const bot = require("./bot");
const wa = require("./whatsapp");
const vis = require("./visualiser");
const CRM = require("./crm");
const Mail = require("./mailer");
const R = require("./routes-crm");
require("./seed-crm")({ seedInbox: Mail.seedDemoInbox });
if (process.env.DEMO === "1") setInterval(() => { try { require("./seed-crm")(); } catch (e) { console.error("[demo] fitter week top-up", e.message); } }, 3 * 3600e3).unref(); // demo only: keep this week's fitter jobs topped up
try { require("./jjimport")(); } catch (e) { console.error("[import]", e.message); }
require("./jjprices"); // (window price book: kept so shared code still loads)
require("./roofbook");
require("./jjauth").demoLogins();
const SUP = require("./supplier"); // (supplier-side tools: not used by JJ, kept so shared code still loads)

const app = express();
/* Landlord App demo: one public page, made-up data. landlord.zelosluxai.com shows it at /, and /landlord works on any host. */
app.use((req, res, next) => {
  const ll = /^landlord\./i.test(req.hostname || "");
  if (req.path === "/castlegate") { res.setHeader("Cache-Control", "no-cache"); return res.sendFile(path.join(__dirname, "castlegate.html")); }
  if (req.path === "/landlord" || (ll && req.method === "GET" && (req.path === "/" || req.path === "/index.html"))) {
    res.setHeader("Cache-Control", "no-cache");
    return res.sendFile(path.join(__dirname, "landlord.html"));
  }
  if (ll && req.path !== "/health") return res.redirect(302, "/");
  next();
});
/* HGV demo: installable on a phone at /hgv/ (/hgv redirects there) */
/* Landlord App, phone version: installable at /landlord/app/ (the laptop version stays at /landlord) */
app.use("/landlord/app", express.static(path.join(__dirname, "landlord-app"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));

/* PriceMyDoor shop preview: /pricemydoor (page, checkout and order emails in pricemydoor/routes.js) */
require("./pricemydoor/routes")(app, express);

/* SteelFlow AI demo for steel stockholders: /steelflow */
app.use("/steelflow", express.static(path.join(__dirname, "steelflow"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));

/* Wedding venue app demo: /weddings */
app.use("/weddings", express.static(path.join(__dirname, "weddings"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));

/* Made-up pub app demo for prospects: /pub (the Kings Arms one stays just for Neil) */
app.use("/pub", express.static(path.join(__dirname, "pub"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));

/* Marquee and event hire demo: /marquees */
app.use("/marquees", express.static(path.join(__dirname, "marquees"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));
app.use("/hgv", express.static(path.join(__dirname, "hgv"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));
/* Kings Arms pub app demo: installable on a phone (Add to Home Screen) at /kingsarms/ */
app.use("/kingsarms", express.static(path.join(__dirname, "kingsarms"), { setHeaders: (r) => r.setHeader("Cache-Control", "no-cache") }));
const PORT = process.env.PORT || 3000;
app.set("trust proxy", 1);
app.use(express.json({ limit: "40mb", verify: (req, _res, buf) => { req.rawBody = buf; } }));
app.use(express.urlencoded({ extended: false, limit: "4mb" }));

/* ---------------- logins: one password per person (jjauth.js) ---------------- */
const AUTH = require("./jjauth");
/** Page shells with the firm's name and colour filled in. */
const fs = require("fs");
const shell = (file, type = "text/html") => (_req, res) => {
  let co = {}; try { co = require("./jjco").get(); } catch {}
  const T = require("./trade");
  const name = String(co.name || T.company.name).replace(/[<>&"]/g, "");
  res.type(type); res.setHeader("Cache-Control", "no-cache");
  res.send(fs.readFileSync(path.join(__dirname, file), "utf8").split("{{NAME}}").join(name).split("{{BRAND}}").join(T.brand.colour).split("{{ACCENT}}").join(T.brand.accent).split("{{WORKERS}}").join(T.workers));
};
app.get("/login", shell("login.html"));
app.get("/logo.png", (_req, res) => res.sendFile(path.join(__dirname, "logo.png")));
AUTH.routes(app);

/* ---------------- public routes ---------------- */
app.get("/health", (_req, res) => res.json({ ok: true }));
require("./legal")(app);
require("./video")(app); // public 2-minute video page: /video
const INV = require("./invoices-sup"); INV.publicRoutes(app); // invoice share links for installers (public, unguessable token)
const AutoInv = require("./autoinv"); AutoInv.publicRoutes(app); // customer invoice links (public, unguessable token)
const CQ = require("./custquote"); CQ.publicRoutes(app); // installer → homeowner quotation links (public, unguessable token)
app.get("/webhook", wa.verify);
app.post("/webhook", wa.receive);
app.get("/shared/catalog.json", (_req, res) => res.json({ configs: C.WINDOW_CONFIGS, openers: C.OPENERS, colours: C.COLOURS, glass: C.GLASS, patterns: C.PATTERNS, systems: C.SYSTEMS, doorStyles: C.DOOR_STYLES, doorColours: C.DOOR_COLOURS, hardware: C.HARDWARE, backdoorStyles: C.BACKDOOR_STYLES, bifoldRanges: C.BIFOLD_RANGES }));
// All files sit in one folder, so serve only the front-end files by name (never the server code).
const sendStatic = file => (_req, res) => res.sendFile(path.join(__dirname, file));
app.get("/shared/draw.js", sendStatic("draw.js"));
// Phone app: home-screen icon, app manifest and the small service worker
app.get("/manifest.webmanifest", shell("manifest.webmanifest", "application/manifest+json"));
app.get("/sw.js", (_req, res) => { res.set("Service-Worker-Allowed", "/"); res.set("Cache-Control", "no-cache"); res.type("application/javascript"); res.sendFile(path.join(__dirname, "sw.js")); });
for (const f of ["icon-192.png", "icon-512.png", "apple-touch-icon.png"]) app.get("/" + f, sendStatic(f));
app.get("/q/:ref", (req, res) => {
  const q = D.getQuote(req.params.ref);
  if (!q) return res.status(404).send("Quote not found");
  const acct = D.getAccount(q.account_id);
  res.send(require("./quotePage")(q, acct));
});

R.publicRoutes(app);

/* ---------------- everything below needs sign-in ---------------- */
app.use(AUTH.requireAuth);
AUTH.privateRoutes(app);
require("./fitter").guard(app); // fitters only reach their own jobs
INV.privateRoutes(app); // invoice PDFs, send to installer, QuickBooks export
CQ.privateRoutes(app); // installer's customer quote builder (their own prices, never suggested)
require("./quoteread").routes(app); // snap a drawing → quote items (Michael's drawing rules)
app.get(["/", "/index.html"], shell("index.html"));
app.get("/app.js", sendStatic("app.js"));
app.get("/app.css", sendStatic("app.css"));
app.get("/app-crm.js", sendStatic("app-crm.js"));
app.get("/app-inst.js", sendStatic("app-inst.js"));
app.get("/app-jj.js", sendStatic("app-jj.js"));
app.get("/app-roof.js", sendStatic("app-roof.js"));
app.get("/app-sup.js", sendStatic("app-sup.js"));
R.privateRoutes(app);
require("./jjroutes")(app); // JJ: company details, prices, products, uploads, Direct Trade order forms, survey forms
app.use("/vis", express.static(vis.DIR));

const waNumber = () => String(process.env.WHATSAPP_DISPLAY_NUMBER || "").replace(/\D/g, "");
const quoteJSON = q => {
  const acct = D.getAccount(q.account_id);
  const pq = P.priceQuote(q.items, acct);
  const link = bot.quoteLink(q.ref);
  const msg = `Hi, can you price this quote up please? ${link}`;
  return {
    ...q, account: acct, pricing: pq, link,
    lines: pq.lines.map(l => ({ ...l, description: P.describeItem(l.item) })),
    estDelivery: P.addWorkingDays(new Date(), pq.leadDays).toISOString(),
    whatsappUrl: waNumber() ? `https://wa.me/${waNumber()}?text=${encodeURIComponent(msg)}` : null,
    shareText: msg,
  };
};

app.get("/api/config", (_req, res) => res.json({
  supplier: C.SUPPLIER, whatsappNumber: process.env.WHATSAPP_DISPLAY_NUMBER || null,
  ai: !!process.env.ANTHROPIC_API_KEY, whatsapp: wa.configured(), visualiser: !!process.env.REPLICATE_API_TOKEN,
  passwordProtected: !!process.env.APP_PASSWORD,
}));
app.get("/api/catalog", (_req, res) => res.json({
  configs: C.WINDOW_CONFIGS, openers: C.OPENERS, colours: C.COLOURS, glass: C.GLASS, patterns: C.PATTERNS, systems: C.SYSTEMS, standardSpec: C.STANDARD_SPEC,
  doorStyles: C.DOOR_STYLES, doorColours: C.DOOR_COLOURS, hardware: C.HARDWARE, doorExtras: C.DOOR_EXTRAS, doorThresholds: C.DOOR_FRAME.threshold, backdoorStyles: C.BACKDOOR_STYLES, bifoldRanges: C.BIFOLD_RANGES,
  customProducts: require("./jjprices").customProducts(), products: C.PRODUCTS, pricing: C.PRICING, supplier: C.SUPPLIER, glassSupplier: C.GLASS_SUPPLIER,
  palladioDesigner: "https://designer.palladiodoorcollection.com/retail",
  visStyles: vis.STYLES, visAllowance: vis.PRO_ALLOWANCE,
  trade: (({ priceList, ...t }) => t)(require("./trade")), roofPrices: require("./roofbook").list(),
  grids: Object.fromEntries(Object.entries(C.GRIDS).map(([k, g]) => [k, { maxW: g.widths[g.widths.length - 1], maxH: g.heights[g.heights.length - 1], title: g.title }])),
}));

/* dashboard */
app.get("/api/dashboard", (_req, res) => {
  const quotes = D.listQuotes(), orders = D.listOrders(), now = Date.now();
  const withTotal = quotes.map(q => ({ q, total: P.priceQuote(q.items, D.getAccount(q.account_id)).total }));
  const open = withTotal.filter(x => ["draft", "sent", "chased"].includes(x.q.status));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const wonMonth = orders.filter(o => new Date(o.created_at) >= monthStart);
  const decided = quotes.filter(q => ["won", "lost"].includes(q.status));
  const chase = withTotal.filter(x => ["sent", "chased"].includes(x.q.status) && now - new Date(x.q.last_activity).getTime() > C.PRICING.chaseAfterDays * 864e5)
    .sort((a, b) => new Date(a.q.last_activity) - new Date(b.q.last_activity)).slice(0, 8)
    .map(x => ({ ref: x.q.ref, job: x.q.job_ref, account: D.getAccount(x.q.account_id).name, total: x.total, status: x.q.status, days: Math.floor((now - new Date(x.q.last_activity).getTime()) / 864e5) }));
  const events = D.db.prepare(`SELECT e.*, q.ref, q.job_ref, a.name AS account FROM quote_events e JOIN quotes q ON q.id = e.quote_id JOIN accounts a ON a.id = q.account_id ORDER BY e.created_at DESC, e.id DESC LIMIT 12`).all();
  const upcoming = orders.filter(o => o.status !== "delivered").sort((a, b) => new Date(a.delivery_date) - new Date(b.delivery_date)).slice(0, 6)
    .map(o => ({ ...o, account: D.getAccount(o.account_id).name }));
  res.json({
    openCount: open.length, openValue: open.reduce((s, x) => s + x.total, 0),
    wonMonthCount: wonMonth.length, wonMonthValue: wonMonth.reduce((s, o) => s + o.total, 0),
    winRate: decided.length ? quotes.filter(q => q.status === "won").length / decided.length : 0,
    inProduction: orders.filter(o => o.status === "in_production" || o.status === "confirmed").length,
    chase, events, upcoming,
  });
});

/* accounts / CRM */
app.get("/api/accounts", (_req, res) => {
  res.json(D.getAccounts().map(a => {
    const qs = D.listQuotes({ accountId: a.id }), os = D.listOrders({ accountId: a.id });
    const decided = qs.filter(q => ["won", "lost"].includes(q.status));
    return { ...a, quotes: qs.length, open: qs.filter(q => ["draft", "sent", "chased"].includes(q.status)).length,
      ordered: os.reduce((s, o) => s + o.total, 0), winRate: decided.length ? qs.filter(q => q.status === "won").length / decided.length : null,
      lastActivity: qs[0] ? qs[0].last_activity : null };
  }));
});
app.get("/api/accounts/:code", (req, res) => {
  const a = D.getAccount(req.params.code); if (!a) return res.status(404).json({ error: "Account not found" });
  res.json({ ...a, quotes: D.listQuotes({ accountId: a.id }).map(quoteJSON).map(q => ({ ref: q.ref, job_ref: q.job_ref, status: q.status, total: q.pricing.total, created_at: q.created_at, items: q.items.length })),
    orders: D.listOrders({ accountId: a.id }), notes: D.getNotes(a.id), visUsed: D.countVisualisationsThisMonth(a.id) });
});
/* supplier: add an installer, or change their contact details (name, contact, phone, email, town, tier) */
const TIERS = { Standard: 0, Silver: 0.12, Gold: 0.20 };
function acctFields(b, old) {
  const t = v => String(v == null ? "" : v).trim();
  const out = { name: t(b.name ?? (old && old.name)).slice(0, 100), contact: t(b.contact ?? (old && old.contact)).slice(0, 80), phone: t(b.phone ?? (old && old.phone)).slice(0, 30), email: t(b.email ?? (old && old.email)).slice(0, 120).toLowerCase(), town: t(b.town ?? (old && old.town)).slice(0, 60) };
  if (!out.name) throw new Error("Add the company name");
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) throw new Error("That email address doesn't look right");
  const tier = TIERS[b.tier] !== undefined ? b.tier : (old ? old.tier : "Standard");
  return { ...out, tier, discount: TIERS[b.tier] !== undefined ? TIERS[tier] : (old ? old.discount : 0) };
}
app.post("/api/accounts", (req, res) => {
  try {
    const f = acctFields(req.body || {});
    const init = f.name.split(/\s+/).filter(w => /^[A-Za-z]/.test(w)).slice(0, 3).map(w => w[0].toUpperCase()).join("").padEnd(3, "X");
    let code; do { code = `${init}-${String(Math.floor(100 + Math.random() * 900))}`; } while (D.getAccount(code));
    D.db.prepare("INSERT INTO accounts (code, name, tier, discount, contact, phone, email, town, pro, created_at) VALUES (?,?,?,?,?,?,?,?,0,?)").run(code, f.name, f.tier, f.discount, f.contact, f.phone, f.email, f.town, new Date().toISOString());
    res.json({ ok: true, code });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post("/api/accounts/:code/details", (req, res) => {
  try {
    const a = D.getAccount(req.params.code); if (!a) return res.status(404).json({ error: "Account not found" });
    const f = acctFields(req.body || {}, a);
    D.db.prepare("UPDATE accounts SET name = ?, contact = ?, phone = ?, email = ?, town = ?, tier = ?, discount = ? WHERE id = ?").run(f.name, f.contact, f.phone, f.email, f.town, f.tier, f.discount, a.id);
    res.json({ ok: true, code: a.code });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post("/api/accounts/:code/notes", (req, res) => {
  const a = D.getAccount(req.params.code); if (!a) return res.status(404).json({ error: "Account not found" });
  const text = String(req.body.text || "").trim().slice(0, 1000); if (!text) return res.status(400).json({ error: "Write a note first" });
  D.addNote(a.id, text); res.json({ ok: true, notes: D.getNotes(a.id) });
});

/* quotes */
app.get("/api/quotes", (req, res) => {
  const a = req.query.account ? D.getAccount(req.query.account) : null;
  res.json(D.listQuotes({ accountId: a && a.id }).map(q => { const j = quoteJSON(q); return { ref: j.ref, job_ref: j.job_ref, status: j.status, total: j.pricing.total, items: j.items.length, account: { code: j.account.code, name: j.account.name }, created_at: j.created_at, last_activity: j.last_activity, version: j.version }; }));
});
app.get("/api/quotes/:ref", (req, res) => {
  const q = D.getQuote(req.params.ref); if (!q) return res.status(404).json({ error: "Quote not found" });
  res.json({ ...quoteJSON(q), events: D.getEvents(q.id), order: D.db.prepare("SELECT * FROM orders WHERE quote_id = ?").get(q.id) || null, orderSpec: CRM.orderSpecForQuote(q.ref) });
});
app.post("/api/quotes", (req, res) => {
  const a = D.getAccount(req.body.accountCode); if (!a) return res.status(400).json({ error: "Choose an installer account" });
  const items = (req.body.items || []).map(P.normalise);
  if (!items.length) return res.status(400).json({ error: "Add at least one item" });
  const errs = items.flatMap((it, i) => P.validateItem(it).map(e => `Item ${i + 1}: ${e}`));
  if (errs.length) return res.status(400).json({ error: errs.join(". ") });
  const q = D.createQuote({ accountId: a.id, jobRef: String(req.body.jobRef || "").slice(0, 120), items });
  // Quote started from a customer's page in the installer CRM: link it to that customer
  let lead = null;
  if (req.body.leadRef) { const l = CRM.rawLead(req.body.leadRef); if (l && l.account_id === a.id) lead = CRM.linkQuote(l.ref, q.ref); }
  res.json({ ...quoteJSON(q), lead: lead && { ref: lead.ref, name: lead.name } });
});
app.post("/api/quotes/:ref/status", (req, res) => {
  const st = req.body.status;
  if (!["draft", "sent", "chased", "won", "lost"].includes(st)) return res.status(400).json({ error: "Unknown status" });
  if (st === "won") { const o = D.createOrderFromQuote(req.params.ref); return res.json({ ok: true, order: o }); }
  const q = D.setQuoteStatus(req.params.ref, st, { chased: "Follow-up sent", lost: "Marked as lost", sent: "Marked as sent", draft: "Moved back to draft" }[st]);
  if (!q) return res.status(404).json({ error: "Quote not found" });
  res.json({ ok: true });
});
app.post("/api/price", (req, res) => {
  const a = D.getAccount(req.body.accountCode);
  const items = (req.body.items || []).map(P.normalise);
  res.json({ ...P.priceQuote(items, a), errors: items.map(P.validateItem) });
});

/* orders */
app.get("/api/orders", (req, res) => {
  const a = req.query.account ? D.getAccount(req.query.account) : null;
  res.json(D.listOrders({ accountId: a && a.id }).map(o => ({ ...o, account: (({ code, name }) => ({ code, name }))(D.getAccount(o.account_id)) })));
});
app.post("/api/orders/:ref/status", (req, res) => {
  if (!["confirmed", "in_production", "dispatched", "delivered"].includes(req.body.status)) return res.status(400).json({ error: "Unknown status" });
  const o = D.setOrderStatus(req.params.ref, req.body.status); if (!o) return res.status(404).json({ error: "Order not found" });
  res.json({ ok: true, order: o });
});

/* in-app assistant (same brain as WhatsApp) */
app.post("/api/assistant", async (req, res) => {
  const session = String(req.body.session || "web").replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "web";
  const channel = `web:${session}`;
  const text = String(req.body.message || "").trim().slice(0, 2000);
  if (!text) return res.status(400).json({ error: "Type a message" });
  if (req.body.accountCode) { const a = D.getAccount(req.body.accountCode); const c = D.getConversation(channel); if (a && !c.account_id) { c.account_id = a.id; D.saveConversation(c); } }
  try { res.json({ replies: await bot.handleMessage(channel, text) }); }
  catch (e) { console.error(e); res.status(500).json({ error: "The assistant hit a problem. Try again." }); }
});
app.post("/api/assistant/reset", (req, res) => { D.resetConversation(`web:${String(req.body.session || "web").replace(/[^a-z0-9-]/gi, "")}`); res.json({ ok: true }); });

/* visualiser */
app.post("/api/visualise", async (req, res) => {
  const a = D.getAccount(req.body.accountCode); if (!a) return res.status(400).json({ error: "Choose an installer account" });
  try { res.json(await vis.run({ accountId: a.id, imageDataUrl: req.body.image, colour: req.body.colour, style: req.body.style, doorColour: req.body.doorColour || null })); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
app.get("/api/visualisations", (req, res) => {
  const a = D.getAccount(req.query.account); if (!a) return res.json({ items: [], used: 0 });
  res.json({ items: D.listVisualisations(a.id).filter(v => v.status === "done").map(v => ({ ...v, before: `/vis/${v.before_file}`, after: `/vis/${v.after_file}` })), used: D.countVisualisationsThisMonth(a.id), allowance: vis.PRO_ALLOWANCE });
});

app.get("*", shell("index.html"));

R.startScheduler();
app.listen(PORT, () => {
  console.log(`Zeloslux Roofing running on http://localhost:${PORT}${process.env.DEMO === "1" ? " (demo customers on)" : ""}`);
  console.log(`  AI assistant: ${process.env.ANTHROPIC_API_KEY ? "Claude (" + bot.MODEL + ")" : "rule-based fallback (no ANTHROPIC_API_KEY)"}`);
  console.log(`  WhatsApp:     ${wa.configured() ? "connected" : "not configured"}   Visualiser: ${process.env.REPLICATE_API_TOKEN ? "on" : "off"}`);
  console.log(`  Email:        ${Mail.configured() ? Mail.cfg().address : "not configured"}   Social: ${process.env.META_PAGE_ID ? "connected" : "not configured"}`);
});
