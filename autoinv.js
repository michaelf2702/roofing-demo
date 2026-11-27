/* ============================================================================
   AUTOMATIC INVOICES
   - Job won → deposit invoice (from the deposit % in Settings → Company),
     emailed to the customer.
   - Job signed off (Completed) or moved to Payment: Invoice → final invoice
     built from the priced quote, less anything already paid, emailed.
   - Late payment → polite reminder 1 day after the due date, a firmer one
     after 7 days.
   Every step goes on the customer's timeline. Each part can be switched off
   in Settings → Automation. Customers get a private link to view / print.
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const Mail = require("./mailer");
const CO = require("./jjco");
const TRADE = require("./trade");
const P = require("./pricing");
const db = D.db;
const DAY = 864e5;
const r2 = n => Math.round((+n || 0) * 100) / 100;
const gbp = n => "£" + (+n || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ukDate = d => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const base = () => (process.env.PUBLIC_URL || "").replace(/\/$/, "");
const link = inv => `${base()}/i/${inv.token}`;
const first = name => { const w = String(name || "").trim().split(/\s+/); return /^(mr|mrs|ms|miss|dr|the)\.?$/i.test(w[0]) && w[1] ? w.slice(0, 2).join(" ") : w[0] || "there"; };

const invoicesFor = leadId => db.prepare("SELECT id FROM invoices WHERE lead_id = ? ORDER BY id").all(leadId).map(r => CRM.getInvoice(r.id));
const findKind = (leadId, kind) => invoicesFor(leadId).find(i => i.data.kind === kind);

/** How to pay, printed on every automatic invoice. */
function payNote(co) {
  const bank = co.sortCode && co.accountNo ? `Please pay by bank transfer to:\n${co.bankName || co.name}\nSort code ${co.sortCode} · Account ${co.accountNo}\nPlease use the invoice number as the reference.` : "Please pay by bank transfer, using the invoice number as the reference.";
  return `${bank}\n\nThank you for choosing ${co.name}.`;
}

/** Final invoice lines from the priced customer quote (one line per area / item, plus extras). */
function quoteLines(raw, lead) {
  if (!raw.quote_ref) return null;
  try {
    const CQ = require("./custquote");
    const x = CQ.load(raw.quote_ref); const t = CQ.totals(x);
    if (!x.items.length || x.items.some(it => it.price == null)) return null;
    if (lead.value && Math.abs(t.total - lead.value) > 1) return null; // price was changed by hand: invoice the agreed price
    const ex = v => x.data.vat === "inc" ? r2(v / 1.2) : r2(v);
    const lines = x.items.map(it => ({ description: [String(it.product || "").replace(/\n/g, ": ") || it.description, it.location].filter(Boolean).join(", ") + (it.service && it.service !== "Supply & fit" ? ` (${it.service})` : ""), qty: 1, unit: ex(it.price) }))
      .concat((x.data.extras || []).filter(e => e.price).map(e => ({ description: e.desc || "Extra", qty: 1, unit: ex(e.price) })));
    return { lines, vatRate: x.data.vat === "none" ? 0 : 0.2 };
  } catch (e) { console.error("[autoinv] quote lines", e.message); return null; }
}

function makeFinal(raw) {
  const lead = CRM.getLead(raw.ref); const co = CO.get(raw.account_id); const s = CRM.getSettings(raw.account_id).autoInvoices;
  if (!(lead.value > 0)) return null;
  const q = quoteLines(raw, lead) || { lines: [{ description: `${TRADE.key === "roofing" ? "Roofing work" : "Work"} as quoted at ${[raw.address, raw.postcode].filter(Boolean).join(", ") || "your property"}`, qty: 1, unit: r2(lead.value / 1.2) }], vatRate: 0.2 };
  const inv = CRM.saveInvoice(raw.ref, { ...q, less: lead.paid, dueDays: s.dueDays, notes: payNote(co), kind: "final", auto: true });
  // Show what's still owed as a payment due on the due date
  const open = CRM.listPayments(raw.id).filter(p => !p.paid_at).reduce((a, p) => a + p.amount, 0);
  const left = r2(inv.data.balance - open);
  if (left > 0.01) db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, created_at) VALUES (?,?,?,?,?)").run(raw.id, "Balance", left, inv.data.dueDate, new Date().toISOString());
  return inv;
}

function makeDeposit(raw) {
  const lead = CRM.getLead(raw.ref); const co = CO.get(raw.account_id); const s = CRM.getSettings(raw.account_id).autoInvoices;
  const pct = +co.depositValue || 0; if (!(lead.value > 0) || !(pct > 0)) return null;
  let dep = CRM.listPayments(raw.id).find(p => p.label === "Deposit");
  if (dep && dep.paid_at) return null; // already paid, nothing to ask for
  const amount = dep ? dep.amount : Math.round(lead.value * pct / 100);
  const due = new Date(Date.now() + s.depositDays * DAY).toISOString();
  if (!dep) db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, created_at) VALUES (?,?,?,?,?)").run(raw.id, "Deposit", amount, due, new Date().toISOString());
  const what = lead.quote && lead.quote.summary ? lead.quote.summary : (TRADE.key === "roofing" ? "roofing work" : "the work");
  return CRM.saveInvoice(raw.ref, { lines: [{ description: `${pct}% deposit to book ${what}${raw.quote_ref ? `, quotation ${raw.quote_ref}` : ""}`, qty: 1, unit: r2(amount / 1.2) }], vatRate: 0.2, less: 0, dueDays: s.depositDays,
    notes: `This deposit secures your start date. The balance is invoiced when the work is complete.\n\n${payNote(co)}`, kind: "deposit", auto: true });
}

/** Emails an invoice to the customer with its private link. Logs the result on the timeline. */
async function sendInvoice(inv, { reminder = 0 } = {}) {
  const raw = CRM.leadById(inv.lead_id); const co = CO.get(inv.account_id); const Pub = require("./public");
  const d = inv.data, fn = first(raw.name), isDep = d.kind === "deposit";
  const subject = reminder === 1 ? `Reminder: invoice ${inv.number} is now due` : reminder === 2 ? `Second reminder: invoice ${inv.number} is overdue` : `${isDep ? "Deposit invoice" : "Invoice"} ${inv.number} from ${co.name}`;
  const opener = reminder === 1 ? `Just a friendly reminder that invoice ${inv.number} for ${gbp(d.balance)} was due on ${ukDate(d.dueDate)}. If you've already paid, thank you, and please ignore this email.`
    : reminder === 2 ? `Invoice ${inv.number} for ${gbp(d.balance)} is now a week overdue (it was due on ${ukDate(d.dueDate)}). Please could you arrange payment, or give us a ring on ${co.phone} if there's a problem.`
    : isDep ? `Thank you for choosing ${co.name}. Here's your deposit invoice for ${gbp(d.balance)}, due by ${ukDate(d.dueDate)}. Once it's paid, your start date is booked in.`
    : `Thank you for choosing ${co.name}. Here's your invoice for ${gbp(d.balance)}${d.less ? ` (after the ${gbp(d.less)} you've already paid)` : ""}, due by ${ukDate(d.dueDate)}.`;
  const url = base() ? link(inv) : "";
  const text = `Hi ${fn},\n\n${opener}\n\n${url ? `View, print or save it as a PDF here:\n${url}\n\n` : ""}${co.sortCode && co.accountNo ? `Bank transfer: ${co.bankName || co.name}, sort code ${co.sortCode}, account ${co.accountNo}, reference ${inv.number}.\n\n` : ""}Thanks,\n${co.name}${co.phone ? "\n" + co.phone : ""}`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#17222b;max-width:640px"><p>Hi ${Pub.esc(fn)},</p><p>${Pub.esc(opener)}</p>${url ? `<p><a href="${Pub.esc(url)}" style="display:inline-block;background:${TRADE.brand.accent};color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">View invoice ${Pub.esc(inv.number)}</a></p>` : ""}</div>` + Pub.invoiceHtml(inv, { forEmail: true });
  const r = await Mail.send({ accountId: inv.account_id, to: raw.email, subject, text, html, leadId: raw.id });
  const ok = r.sent || r.status === "demo";
  const how = r.sent ? "emailed to the customer automatically" : r.status === "demo" ? "emailed automatically (demo customer address, not really sent)" : r.status === "not_connected" ? "created, but not emailed: connect email in Settings" : `not emailed (${r.reason})`;
  if (reminder) {
    if (ok) { d.reminders = (d.reminders || []).concat(new Date().toISOString()); CRM.setInvoiceData(inv.id, d); }
    CRM.addEvent(raw.id, "invoice", `${reminder === 1 ? "Payment reminder" : "Second payment reminder"} for ${inv.number} ${ok ? (r.sent ? "sent automatically" : "sent automatically (demo address)") : `not sent (${r.reason})`}`);
  } else if (ok) CRM.markInvoiceSent(inv.id, how);
  else CRM.addEvent(raw.id, "invoice", `Invoice ${inv.number} ${how}`);
  return { ...r, ok };
}

/* ---------------- triggers ---------------- */
const PROSPECT = ["enquiry", "appointment", "quoted", "fu1", "fu2", "fu3", "on_hold", "lost"];
CRM.stageHooks.push((lead, from, to) => {
  const s = CRM.getSettings(lead.account_id).autoInvoices;
  const run = fn => Promise.resolve().then(fn).catch(e => console.error("[autoinv]", e.message));
  // Won → deposit invoice
  if (s.deposit && PROSPECT.includes(from) && ["survey", "order", "in_stock", "date_confirmed"].includes(to) && !findKind(lead.id, "deposit"))
    run(async () => { const inv = makeDeposit(lead); if (inv && s.send) await sendInvoice(inv); });
  // Signed off / moved to invoice → final invoice
  if (s.final && ["completed", "invoice"].includes(to)) {
    const had = findKind(lead.id, "final");
    if (had) { if (had.sent_at && to === "invoice") CRM.setStage(lead.ref, "check_payment", { quiet: true, note: `invoice ${had.number} already sent` }); return; }
    let inv = null; try { inv = makeFinal(lead); } catch (e) { console.error("[autoinv] final", e.message); }
    if (inv && s.send) run(() => sendInvoice(inv));
  }
});

/* ---------------- reminders (called by the scheduler every minute) ---------------- */
let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    const rows = db.prepare("SELECT id FROM invoices WHERE sent_at IS NOT NULL").all();
    for (const { id } of rows) {
      const inv = CRM.getInvoice(id); const d = inv.data; if (!d.auto || !d.kind) continue;
      const s = CRM.getSettings(inv.account_id).autoInvoices; if (!s.reminders) continue;
      const raw = CRM.leadById(inv.lead_id); if (!raw) continue;
      const lead = CRM.getLead(raw.ref);
      const paid = d.kind === "deposit" ? CRM.listPayments(raw.id).some(p => p.label === "Deposit" && p.paid_at) || lead.board === "payment" : lead.owed <= 0.01 || lead.stage === "complete" || lead.stage === "payment_plan";
      if (paid) continue;
      const late = (Date.now() - new Date(d.dueDate).getTime()) / DAY, sent = (d.reminders || []).length;
      const want = late >= 7 ? 2 : late >= 1 ? 1 : 0;
      if (want <= sent) continue;
      const key = `inv_rem_fail_${id}`; if (Date.now() - (+CRM.kvGet(key) || 0) < 6 * 36e5) continue;
      const r = await sendInvoice(inv, { reminder: sent + 1 });
      if (!r.ok) CRM.kvSet(key, Date.now());
    }
  } catch (e) { console.error("[autoinv] reminders", e.message); }
  finally { busy = false; }
}

/* ---------------- customer's private invoice link ---------------- */
function publicRoutes(app) {
  app.get("/i/:token", (req, res) => {
    const inv = CRM.getInvoiceByToken(req.params.token); if (!inv) return res.status(404).send("This invoice link isn't valid.");
    res.setHeader("X-Robots-Tag", "noindex"); res.send(require("./public").invoiceHtml(inv));
  });
}

module.exports = { tick, publicRoutes, makeFinal, makeDeposit, sendInvoice, payNote };
