/* ============================================================================
   SUPPLIER → INSTALLER INVOICES (the main app's Credit control)
   Every order already gets an invoice row (supplier.js → sup_invoices).
   This adds:
   - a branded invoice PDF for each one (/api/supinv/:id/pdf, private)
   - a private share link the installer can open (/inv/<token>.pdf, public)
   - "Send to installer": email (attached when email is set up) or WhatsApp
   - a QuickBooks Online "Import invoices" CSV (/api/supinv/quickbooks.csv)
   ========================================================================== */
const crypto = require("crypto");
const PDFDocument = require("pdfkit");
const D = require("./db");
const C = require("./catalog");
const P = require("./pricing");
const Mail = require("./mailer");

const db = D.db;
if (!db.prepare("PRAGMA table_info(sup_invoices)").all().some(c => c.name === "token")) db.exec("ALTER TABLE sup_invoices ADD COLUMN token TEXT");
if (!db.prepare("PRAGMA table_info(sup_invoices)").all().some(c => c.name === "sent_at")) db.exec("ALTER TABLE sup_invoices ADD COLUMN sent_at TEXT");
if (!db.prepare("PRAGMA table_info(sup_invoices)").all().some(c => c.name === "lines")) db.exec("ALTER TABLE sup_invoices ADD COLUMN lines TEXT");

const r2 = n => Math.round((+n || 0) * 100) / 100;
const gbp = n => "£" + r2(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ukDate = d => { const x = new Date(d); return String(x.getDate()).padStart(2, "0") + "/" + String(x.getMonth() + 1).padStart(2, "0") + "/" + x.getFullYear(); };
const BANK = process.env.SUPPLIER_BANK || "[Bank name] · Sort code [00-00-00] · Account [00000000]";
const VATNO = process.env.SUPPLIER_VAT || "[VAT number]";

function token(inv) {
  if (inv.token) return inv.token;
  const t = crypto.randomBytes(12).toString("hex");
  db.prepare("UPDATE sup_invoices SET token = ? WHERE id = ?").run(t, inv.id);
  return t;
}
/** Priced invoice lines for quote items, at today's prices. */
function priceLines(items, acct) {
  let pq = null; try { pq = items.length ? P.priceQuote(items, acct) : null; } catch (e) { return []; }
  if (!pq) return [];
  const lines = pq.lines.map(l => ({ item: "Windows and doors", desc: `${l.item.location ? l.item.location + ": " : ""}${P.describeItem(l.item)}`, qty: +l.item.qty || 1, rate: r2(l.unit), amount: r2(l.line) }));
  if (pq.discount) lines.push({ item: "Trade discount", desc: `Trade discount (${Math.round(pq.discountRate * 100)}%)`, qty: 1, rate: -pq.discount, amount: -pq.discount });
  if (pq.delivery) lines.push({ item: "Delivery", desc: "Delivery", qty: 1, rate: pq.delivery, amount: pq.delivery });
  return lines;
}
// New orders: save the priced lines with the invoice at the moment of ordering, so later price changes never alter an invoice.
D.hooks.orderCreated.push(o => setImmediate(() => {
  try {
    const inv = db.prepare("SELECT id, lines FROM sup_invoices WHERE order_id = ?").get(o.id); if (!inv || inv.lines) return;
    const q = db.prepare("SELECT items FROM quotes WHERE id = ?").get(o.quote_id);
    const lines = priceLines(q ? JSON.parse(q.items || "[]") : [], D.getAccount(o.account_id));
    if (lines.length) db.prepare("UPDATE sup_invoices SET lines = ? WHERE id = ?").run(JSON.stringify(lines), inv.id);
  } catch (e) { console.error("[invoices] snapshot", e.message); }
}));
/** Everything an invoice needs: the invoice row, order, installer account and priced lines. */
function load(where, val) {
  const inv = db.prepare(`SELECT * FROM sup_invoices WHERE ${where} = ?`).get(val);
  if (!inv) return null;
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(inv.order_id) || {};
  const acct = D.getAccount(inv.account_id) || {};
  const q = order.quote_id ? db.prepare("SELECT * FROM quotes WHERE id = ?").get(order.quote_id) : null;
  let items = []; try { items = q ? JSON.parse(q.items || "[]") : []; } catch (e) {}
  let lines = [];
  try { lines = inv.lines ? JSON.parse(inv.lines) : []; } catch (e) { lines = []; }
  if (!lines.length) lines = priceLines(items, acct);
  const target = r2(inv.amount), vr = C.PRICING.vat;
  let net = r2(lines.reduce((s, l) => s + l.amount, 0));
  if (!lines.length) lines = [{ item: "Windows and doors", desc: `Order ${order.ref || ""}${q && q.job_ref ? " · " + q.job_ref : ""}`, qty: 1, rate: r2(target / (1 + vr)), amount: r2(target / (1 + vr)) }];
  else if (Math.abs(r2(net * (1 + vr)) - target) > 0.05) {
    // Prices have changed since the order was placed: keep the item lines, scaled to what was actually invoiced.
    const want = r2(target / (1 + vr)), f = net ? want / net : 1;
    lines = lines.map(l => ({ ...l, rate: r2(l.rate * f), amount: r2(l.amount * f) }));
    const diff = r2(want - lines.reduce((s, l) => s + l.amount, 0)); lines[lines.length - 1].amount = r2(lines[lines.length - 1].amount + diff);
  }
  net = r2(lines.reduce((s, l) => s + l.amount, 0));
  const vat = r2(target - net), total = target;
  return { inv, order, acct, q, lines, net, vat, total };
}

function pdf(x, res) {
  const { inv, order, acct, q, lines, net, vat, total } = x, S = C.SUPPLIER;
  const doc = new PDFDocument({ size: "A4", margin: 44, info: { Title: `Invoice ${inv.number} · ${S.name}`, Author: S.name } });
  res.setHeader("Content-Type", "application/pdf"); res.setHeader("Content-Disposition", `inline; filename="${inv.number}.pdf"`); doc.pipe(res);
  const B = "#123a5a", A = "#d9752b", INK = "#17222b", MUT = "#5b6a74";
  doc.rect(0, 0, 595.28, 8).fill(B);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(20).text(S.name.toUpperCase(), 44, 34, { width: 300 });
  doc.font("Helvetica").fontSize(9).fillColor(MUT).text(`${S.town} · ${S.phoneDisplay} · ${S.email}`, 44, 58);
  doc.font("Helvetica-Bold").fontSize(26).fillColor(B).text("INVOICE", 330, 30, { width: 221, align: "right" });
  doc.font("Helvetica").fontSize(10);
  [["Invoice no.", inv.number], ["Invoice date", ukDate(inv.issued_at)], ["Due date", ukDate(inv.due_at)], ["Order ref", order.ref || ""], ["Account", acct.code || ""]].forEach((kv, i) => {
    doc.fillColor(MUT).text(kv[0], 360, 66 + i * 15, { width: 90 }); doc.fillColor(INK).font("Helvetica-Bold").text(kv[1], 450, 66 + i * 15, { width: 101, align: "right" }); doc.font("Helvetica");
  });
  let y = 156;
  doc.fontSize(8.5).fillColor(A).font("Helvetica-Bold").text("FROM", 44, y).text("BILL TO", 300, y);
  doc.font("Helvetica").fontSize(10).fillColor(INK);
  doc.text([S.name, S.town, S.phoneDisplay, S.email, "VAT no. " + VATNO].join("\n"), 44, y + 13, { width: 230, lineGap: 1.5 });
  doc.text([acct.name, acct.contact, acct.town, acct.phone, acct.email, q && q.job_ref ? "Job: " + q.job_ref : ""].filter(Boolean).join("\n"), 300, y + 13, { width: 250, lineGap: 1.5 });
  y = 262;
  doc.rect(44, y, 507, 22).fill("#eef2f6");
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(9.5).text("Description", 52, y + 7).text("Qty", 360, y + 7, { width: 40, align: "right" }).text("Rate", 405, y + 7, { width: 65, align: "right" }).text("Amount", 475, y + 7, { width: 68, align: "right" });
  y += 30; doc.font("Helvetica").fontSize(9.5);
  lines.forEach(l => {
    const h = Math.max(14, doc.heightOfString(l.desc, { width: 300 }));
    if (y + h > 690) { doc.addPage(); y = 50; }
    doc.fillColor(INK).text(l.desc, 52, y, { width: 300 });
    doc.text(String(l.qty), 360, y, { width: 40, align: "right" }).text(gbp(l.rate), 405, y, { width: 65, align: "right" }).text(gbp(l.amount), 475, y, { width: 68, align: "right" });
    y += h + 8; doc.moveTo(44, y - 4).lineTo(551, y - 4).lineWidth(.5).strokeColor("#e2e6ea").stroke();
  });
  y += 6;
  [["Net", gbp(net)], [`VAT (${Math.round(C.PRICING.vat * 100)}%)`, gbp(vat)]].forEach(kv => { doc.fillColor(MUT).fontSize(10).text(kv[0], 360, y, { width: 110, align: "right" }); doc.fillColor(INK).text(kv[1], 475, y, { width: 68, align: "right" }); y += 16; });
  doc.rect(360, y, 191, 26).fill(B); doc.fillColor("#fff").font("Helvetica-Bold").fontSize(12).text(inv.paid_at ? "Paid" : "Total due", 368, y + 8).text(gbp(total), 455, y + 8, { width: 88, align: "right" });
  y += 46;
  doc.font("Helvetica-Bold").fillColor(INK).fontSize(10).text("Payment", 44, y);
  doc.font("Helvetica").fillColor(MUT).fontSize(9.5).text(inv.paid_at ? `Paid on ${ukDate(inv.paid_at)}. Thank you.` : `Payment due by ${ukDate(inv.due_at)}. Please quote ${inv.number} as your reference.\n${BANK}`, 44, y + 14, { width: 507, lineGap: 2 });
  doc.page.margins.bottom = 0;
  doc.fontSize(8).fillColor(MUT).text(`${S.name} · ${S.town} · ${S.phoneDisplay} · ${S.email}`, 44, 800, { width: 507, align: "center" });
  doc.end();
}

const csvCell = v => { const t = String(v == null ? "" : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
/** QuickBooks Online "Import invoices" layout, UK VAT code "20.0% S". One row per line. */
function quickbooksCsv(onlyUnexported) {
  const head = ["InvoiceNo", "Customer", "InvoiceDate", "DueDate", "Terms", "Memo", "Item(Product/Service)", "ItemDescription", "ItemQuantity", "ItemRate", "ItemAmount", "ItemTaxCode", "ItemTaxAmount"];
  const rows = [head];
  db.prepare("SELECT id FROM sup_invoices ORDER BY issued_at, id").all().forEach(({ id }) => {
    const x = load("id", id); if (!x) return;
    const days = Math.max(0, Math.round((new Date(x.inv.due_at) - new Date(x.inv.issued_at)) / 864e5));
    x.lines.forEach(l => rows.push([x.inv.number, x.acct.name, ukDate(x.inv.issued_at), ukDate(x.inv.due_at), "Net " + days, `Order ${x.order.ref || ""} · account ${x.acct.code || ""}`, l.item, l.desc, l.qty, l.rate.toFixed(2), l.amount.toFixed(2), "20.0% S", r2(l.amount * C.PRICING.vat).toFixed(2)]));
  });
  return rows.map(r => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function sendText(x, link) {
  const first = String(x.acct.contact || "").split(" ")[0] || "there";
  return {
    to: x.acct.email || "", phone: x.acct.phone || "",
    subject: `Invoice ${x.inv.number} from ${C.SUPPLIER.short} (order ${x.order.ref || ""})`,
    body: `Hi ${first},\n\nPlease find invoice ${x.inv.number} for order ${x.order.ref || ""}: ${gbp(x.total)} including VAT, due ${ukDate(x.inv.due_at)}.\n\nView or download it here: ${link}\n\nPlease quote ${x.inv.number} when you pay. Thanks for your order.\n\nAccounts team\n${C.SUPPLIER.name}`,
    whatsapp: `Hi ${first}, here's invoice ${x.inv.number} for order ${x.order.ref || ""}: ${gbp(x.total)} inc VAT, due ${ukDate(x.inv.due_at)}. ${link}`
  };
}
const baseUrl = req => (req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0] + "://" + req.get("host");

function publicRoutes(app) {
  app.get("/inv/:token.pdf", (req, res) => {
    const x = /^[a-f0-9]{24}$/.test(req.params.token) ? load("token", req.params.token) : null;
    if (!x) return res.status(404).send("Invoice not found");
    pdf(x, res);
  });
}
function privateRoutes(app) {
  app.get("/api/supinv/quickbooks.csv", (_req, res) => {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="invoices-quickbooks-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("﻿" + quickbooksCsv());
  });
  app.get("/api/supinv/:id/pdf", (req, res) => { const x = load("id", +req.params.id); if (!x) return res.status(404).send("Invoice not found"); pdf(x, res); });
  app.get("/api/supinv/:id/send", (req, res) => {
    const x = load("id", +req.params.id); if (!x) return res.status(404).json({ error: "Invoice not found" });
    const link = `${baseUrl(req)}/inv/${token(x.inv)}.pdf`;
    res.json({ ...sendText(x, link), link, number: x.inv.number, total: x.total, sentAt: x.inv.sent_at });
  });
  app.post("/api/supinv/:id/send", async (req, res) => {
    try {
      const x = load("id", +req.params.id); if (!x) return res.status(404).json({ error: "Invoice not found" });
      const how = req.body && req.body.how === "whatsapp" ? "whatsapp" : "email";
      const link = `${baseUrl(req)}/inv/${token(x.inv)}.pdf`, t = sendText(x, link);
      let sent = false;
      if (how === "email" && Mail.validEmail(t.to) && !Mail.isDemoAddress(t.to) && Mail.configured()) {
        const r = await Mail.send({ accountId: x.acct.id, to: t.to, subject: t.subject, text: t.body }).catch(() => ({ sent: false })); sent = !!r.sent;
      }
      db.prepare("UPDATE sup_invoices SET sent_at = ? WHERE id = ?").run(new Date().toISOString(), x.inv.id);
      D.addNote(x.acct.id, `Invoice ${x.inv.number} sent by ${how === "whatsapp" ? "WhatsApp" : "email"}`, "Accounts");
      res.json({ ok: true, sent, how, link });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
}
module.exports = { publicRoutes, privateRoutes, quickbooksCsv, load };
