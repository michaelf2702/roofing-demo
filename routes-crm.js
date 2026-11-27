/* ============================================================================
   Routes for the installer CRM v2, email, social posts and the public pages.
   publicRoutes() go before the login check; privateRoutes() after it.
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const express = require("express");
const D = require("./db");
const P = require("./pricing");
const CRM = require("./crm");
const Mail = require("./mailer");
const Social = require("./social");
const AI = require("./ai");
const Pub = require("./public");
const vis = require("./visualiser");
const BK = require("./bookings");

const run = fn => async (req, res) => {
  try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); }
  catch (e) { if (!res.headersSent) res.status(400).json({ error: e.message }); }
};
const acctOf = req => D.getAccount(req.query.account || (req.body && req.body.accountCode) || "");
const needAcct = req => { const a = acctOf(req); if (!a) throw new Error("Choose an installer account"); return a; };
const userOf = req => { const u = +req.get("x-user") || null; return u && CRM.getUser(u) ? u : null; };
function ownLead(req) {
  const a = needAcct(req); const l = CRM.rawLead(req.params.ref);
  if (!l || l.account_id !== a.id) { const e = new Error("Customer not found"); throw e; }
  return l;
}
const full = ref => CRM.getLead(ref, true);

function publicRoutes(app) {
  // Files shared publicly (proposal pictures, social media photos for Meta to fetch)
  app.get("/pub/:token", (req, res) => {
    const f = CRM.fileByToken(req.params.token); if (!f) return res.sendStatus(404);
    res.type(f.mime).sendFile(CRM.filePath(f));
  });
  // Homeowner proposal
  app.get("/p/:token", (req, res) => { const l = CRM.leadByProposal(req.params.token); if (!l) return res.status(404).send("This proposal link isn't valid any more."); res.send(Pub.proposalPage(l)); });
  app.post("/p/:token/sign", express.json({ limit: "2mb" }), run(req => { CRM.signProposal(req.params.token, req.body || {}); return { ok: true }; }));
  app.post("/p/:token/pay", run(req => { CRM.payDeposit(req.params.token); return { ok: true }; }));
  // Website enquiry form
  const enquiry = (req, res) => { const a = D.getAccount(req.params.code); if (!a) return res.status(404).send("Not found"); return a; };
  app.get("/enquire/:code", (req, res) => { const a = enquiry(req, res); if (a) res.send(Pub.enquiryPage(a, { done: req.query.done === "1" })); });
  app.post("/enquire/:code", express.urlencoded({ extended: false }), (req, res) => {
    const a = enquiry(req, res); if (!a) return;
    const b = req.body || {};
    if (b.website) return res.redirect(`/enquire/${a.code}?done=1`); // spam trap
    try {
      const interests = [].concat(b.interests || []);
      CRM.createLead(a.id, { name: b.name, phone: b.phone, email: b.email, address: b.address, postcode: b.postcode, interests, source: "Website form", note: b.note ? `Website form: ${b.note}` : "Enquiry from the website form" });
      res.redirect(`/enquire/${a.code}?done=1`);
    } catch (e) { res.send(Pub.enquiryPage(a, { error: e.message })); }
  });
}

function privateRoutes(app) {
  app.get("/files/:id/:name?", (req, res) => { const f = CRM.getFile(+req.params.id); if (!f) return res.sendStatus(404); res.type(f.mime); if (req.query.dl) res.attachment(f.name); res.sendFile(CRM.filePath(f)); });

  /* meta, settings, team */
  app.get("/api/crm/meta", (_req, res) => res.json({
    boards: CRM.BOARDS, sources: CRM.SOURCES, interests: CRM.INTERESTS, roles: CRM.ROLES, orderOptions: CRM.ORDER_OPTIONS,
    remakeIssues: CRM.REMAKE_ISSUES, remakeStatus: CRM.REMAKE_STATUS, templates: Object.fromEntries(Object.entries(CRM.DEFAULT_TEMPLATES).map(([k, t]) => [k, t.label])),
  }));
  app.get("/api/crm/summary", run(req => { const a = needAcct(req); return { ...CRM.summary(a.id), unread: Mail.unreadCount(a.id) }; }));
  app.get("/api/integrations", run(req => { const a = needAcct(req); return { email: Mail.status(a.id), social: Social.status(a.id), ai: AI.on(), publicUrl: process.env.PUBLIC_URL || "" }; }));
  app.get("/api/users", run(req => CRM.listUsers(needAcct(req).id)));
  app.post("/api/users", run(req => { CRM.addUser(needAcct(req).id, req.body); return CRM.listUsers(needAcct(req).id); }));
  app.post("/api/users/:id/delete", run(req => { CRM.removeUser(needAcct(req).id, +req.params.id); return CRM.listUsers(needAcct(req).id); }));
  app.get("/api/settings", run(req => CRM.getSettings(needAcct(req).id)));
  app.post("/api/settings", run(req => CRM.saveSettings(needAcct(req).id, req.body || {})));
  app.post("/api/settings/test-email", run(async req => {
    const a = needAcct(req); const key = req.body.key || "fu1";
    const sample = CRM.listLeads(a.id).find(l => l.quote) || CRM.listLeads(a.id)[0];
    const t = Mail.renderTemplate(key, sample, a.id);
    const to = Mail.status(a.id).address;
    if (!to) throw new Error("Connect your email first (see Settings → Email)");
    const r = await Mail.send({ accountId: a.id, to, subject: "[Test] " + t.subject, text: t.body });
    if (!r.sent) throw new Error("Couldn't send: " + r.reason);
    return { ok: true, to };
  }));

  /* leads */
  app.get("/api/leads", run(req => { const a = needAcct(req); const board = ["prospects", "install", "payment", "other"].includes(req.query.board) ? req.query.board : null; return { leads: CRM.listLeads(a.id, board), summary: CRM.summary(a.id) }; }));
  app.post("/api/leads", run(req => { const a = needAcct(req); return CRM.createLead(a.id, req.body, { userId: userOf(req) }); }));
  app.get("/api/leads/:ref", run(req => full(ownLead(req).ref)));
  // Every customer action returns the full, updated customer
  const act = fn => run(async req => { const l = ownLead(req); await fn(l, req.body || {}, userOf(req), req); return full(l.ref); });
  app.post("/api/leads/:ref", act((l, b, u) => CRM.updateLead(l.ref, b, u)));
  app.post("/api/leads/:ref/stage", act((l, b, u) => CRM.setStage(l.ref, b.stage, { note: String(b.note || "").trim().slice(0, 300), userId: u, reason: b.reason })));
  app.post("/api/leads/:ref/appointment", act((l, b, u) => CRM.bookAppointment(l.ref, b.when, u)));
  app.post("/api/leads/:ref/notes", act((l, b, u) => CRM.addNote(l.ref, b.text, b.type, u)));
  app.post("/api/leads/:ref/tidy", run(async req => { const l = ownLead(req); return { text: await AI.tidyNotes(req.body.text, `${l.name}, ${l.address}`) }; }));
  app.post("/api/leads/:ref/job", act((l, b, u) => CRM.setJob(l.ref, b, u)));
  app.post("/api/leads/:ref/survey", act((l, b, u) => CRM.saveSurvey(l.ref, b.openings, u)));
  app.post("/api/leads/:ref/snags", act((l, b, u) => CRM.addSnag(l.ref, b, u)));
  app.post("/api/leads/:ref/snags/:id/toggle", act((l, b, u, req) => CRM.toggleSnag(l.ref, +req.params.id, u)));
  app.post("/api/leads/:ref/signoff", act((l, b, u) => CRM.signOff(l.ref, b, u)));
  app.post("/api/leads/:ref/payments", act((l, b, u) => CRM.addPayment(l.ref, b, u)));
  app.post("/api/leads/:ref/payments/plan", act((l, b, u) => CRM.planPayments(l.ref, b, u)));
  app.post("/api/leads/:ref/payments/:id/paid", act((l, b, u, req) => CRM.markPayment(l.ref, +req.params.id, b.paid !== false, u)));
  app.post("/api/leads/:ref/payments/:id/delete", act((l, b, u, req) => CRM.deletePayment(l.ref, +req.params.id)));
  app.get("/api/leads/:ref/order-form", run(req => { const l = ownLead(req); return { spec: CRM.defaultSpec(l.ref), options: CRM.ORDER_OPTIONS, quoteRef: l.quote_ref, ordersTo: require("./jjco").get(l.account_id).supplierOrdersTo }; }));
  app.post("/api/leads/:ref/survey/apply", run(req => { const l = ownLead(req); return { ...CRM.applySurvey(l.ref, userOf(req)), lead: CRM.getLead(l.ref, true) }; }));
  app.get("/api/leads/:ref/survey-start", run(req => {
    // Survey rows built from the customer's quote: drawing + spec filled in, sizes left for the surveyor
    const l = ownLead(req); const lead = CRM.getLead(l.ref, true);
    const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
    if (lead.survey && lead.survey.length) {
      // match saved rows back to the quote so the drawing, spec and quoted size always show
      const rows = lead.survey.map((r, i) => {
        const it = q && q.items[i];
        if (!it || it.type !== r.type) return r;
        return { ...it, ...r, openers: r.openers || it.openers, qw: r.qw || it.w, qh: r.qh || it.h, fromQuote: true, desc: P.describeItem({ ...it, w: +r.w || it.w, h: +r.h || it.h }) };
      });
      return { rows, fromQuote: rows.some(r => r.fromQuote), quoteRef: l.quote_ref };
    }
    if (!q) return { rows: [], fromQuote: false, quoteRef: null };
    return { quoteRef: q.ref, fromQuote: true, rows: q.items.map(it => ({ ...it, qw: it.w, qh: it.h, w: "", h: "", notes: "", ticks: [], fromQuote: true, desc: P.describeItem(it) })) };
  }));
  app.post("/api/leads/:ref/order", act((l, b, u) => CRM.placeOrder(l.ref, b.spec, u)));
  app.post("/api/leads/:ref/remakes", act((l, b, u) => CRM.reportRemake(l.ref, b, u)));
  app.post("/api/leads/:ref/files", act((l, b, u) => { const f = CRM.saveFile({ accountId: l.account_id, leadId: l.id, kind: ["doc", "photo", "cert", "guarantee", "quote"].includes(b.kind) ? b.kind : "doc", name: b.name, dataUrl: b.dataUrl }); CRM.addEvent(l.id, "file", `File added: ${f.name}`, new Date().toISOString(), u); return CRM.rawLead(l.ref); }));
  app.post("/api/leads/:ref/files/:id/delete", act((l, b, u, req) => { CRM.deleteFile(l.account_id, +req.params.id); return CRM.rawLead(l.ref); }));
  app.post("/api/leads/:ref/proposal", act(l => { const t = CRM.proposalToken(l.ref); const url = `${(process.env.PUBLIC_URL || "").replace(/\/$/, "")}/p/${t}`; CRM.addEvent(l.id, "system", "Proposal link created"); return { url, path: `/p/${t}` }; }));
  app.post("/api/leads/:ref/vis", act((l, b) => {
    const v = D.listVisualisations(l.account_id).find(x => x.id === +b.visId && x.status === "done"); if (!v) throw new Error("Pick a finished visualisation");
    for (const [file, label] of [[v.before_file, "Before"], [v.after_file, "After"]]) {
      const buf = fs.readFileSync(path.join(vis.DIR, file));
      CRM.saveFile({ accountId: l.account_id, leadId: l.id, kind: "vis", name: `${label}.jpg`, dataUrl: `data:image/${file.endsWith("png") ? "png" : "jpeg"};base64,${buf.toString("base64")}` });
    }
    CRM.addEvent(l.id, "file", "Visualiser pictures added to the proposal");
    return CRM.rawLead(l.ref);
  }));
  // Follow-up / update messages: preview (for WhatsApp) or send by email now
  app.post("/api/leads/:ref/message", run(async req => {
    const l = ownLead(req); const key = req.body.key; const lead = CRM.getLead(l.ref);
    if (!CRM.DEFAULT_TEMPLATES[key]) throw new Error("Unknown message");
    if (!req.body.send) return Mail.renderTemplate(key, lead, l.account_id);
    const r = await Mail.sendTemplate(l.ref, key, { userId: userOf(req) });
    const NEXT = { quoted: "fu1", fu1: "fu2", fu2: "fu3" };
    if (req.body.advance && NEXT[l.stage] === key) CRM.setStage(l.ref, key, { userId: userOf(req), note: r.sent ? "emailed" : "" });
    return { ...r, lead: full(l.ref) };
  }));
  app.post("/api/leads/:ref/email", run(async req => {
    const l = ownLead(req);
    const r = await Mail.send({ accountId: l.account_id, to: req.body.to || l.email, subject: req.body.subject, text: req.body.body, leadId: l.id });
    CRM.addEvent(l.id, "email", `Email: "${String(req.body.subject || "").slice(0, 120)}" ${r.sent ? "sent" : "not sent (" + r.reason + ")"}`, new Date().toISOString(), userOf(req));
    return { ...r, lead: full(l.ref) };
  }));

  /* invoices */
  app.post("/api/leads/:ref/invoice/draft", run(async req => {
    const l = ownLead(req); const lead = CRM.getLead(l.ref);
    return AI.draftInvoice({ company: D.getAccount(l.account_id).name, lead, items: lead.quote ? lead.quote.summary : lead.interests.join(", ").toLowerCase(), paid: lead.paid, notes: String(req.body.notes || "").slice(0, 2000) });
  }));
  app.post("/api/leads/:ref/invoice", act((l, b, u) => { CRM.saveInvoice(l.ref, b, u); return CRM.rawLead(l.ref); }));
  app.get("/invoices/:id", (req, res) => { const inv = CRM.getInvoice(+req.params.id); if (!inv) return res.sendStatus(404); res.send(Pub.invoiceHtml(inv)); });
  app.post("/api/invoices/:id/send", run(async req => {
    const inv = CRM.getInvoice(+req.params.id); if (!inv) throw new Error("Invoice not found");
    const l = CRM.leadById(inv.lead_id); const a = D.getAccount(inv.account_id);
    const r = await Mail.send({ accountId: a.id, to: l.email, leadId: l.id, subject: `Invoice ${inv.number} from ${a.name}`, html: Pub.invoiceHtml(inv, { forEmail: true }),
      text: `Hi ${String(l.name).split(" ")[0]},\n\nPlease find your invoice ${inv.number} below. Balance due: £${inv.data.balance.toFixed(2)} by ${new Date(inv.data.dueDate).toLocaleDateString("en-GB")}.\n\nThank you,\n${a.name}` });
    CRM.markInvoiceSent(inv.id, r.sent ? "emailed to the customer" : `marked as sent (${r.reason})`, userOf(req));
    return { ...r, lead: full(l.ref) };
  }));
  app.post("/api/invoices/:id/quickbooks", run(req => { const a = needAcct(req); const inv = CRM.getInvoice(+req.params.id); if (!inv || inv.account_id !== a.id) throw new Error("Invoice not found"); CRM.markInvoiceQb(inv.id, userOf(req)); return full(CRM.leadById(inv.lead_id).ref); }));
  app.get("/api/invoices/quickbooks.csv", (req, res) => { const a = acctOf(req); if (!a) return res.status(400).send("Choose an installer account"); res.setHeader("Content-Type", "text/csv; charset=utf-8"); res.setHeader("Content-Disposition", `attachment; filename="${a.code}-invoices-quickbooks.csv"`); res.send("\ufeff" + CRM.invoicesQbCsv(a.id)); });
  app.post("/api/invoices/:id/mark-sent", run(req => { const inv = CRM.markInvoiceSent(+req.params.id, "marked as sent", userOf(req)); return full(CRM.leadById(inv.lead_id).ref); }));

  /* remakes (installer: own; supplier: all) */
  app.get("/api/remakes", run(req => { const a = acctOf(req); return CRM.listRemakes(a ? a.id : null); }));
  app.post("/api/remakes/:ref", run(req => CRM.setRemake(req.params.ref, req.body)));

  /* calendar, my day, reports */
  app.get("/api/calendar", run(req => { const a = needAcct(req); return BK.calendar(a.id, req.query.from, req.query.to, req.query.user ? +req.query.user : null); }));
  app.get("/api/calendar/bookable", run(req => BK.bookable(needAcct(req).id)));
  const clashSafe = fn => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(e.status || 400).json({ error: e.message, clashes: e.clashes }); } };
  app.post("/api/calendar/book", clashSafe(req => BK.book(needAcct(req).id, req.body || {}, userOf(req))));
  app.post("/api/calendar/move", clashSafe(req => BK.move(needAcct(req).id, req.body || {}, userOf(req))));
  app.post("/api/calendar", run(req => { const a = needAcct(req); CRM.addCalEvent(a.id, req.body); return { ok: true }; }));
  app.post("/api/calendar/:id/delete", run(req => { CRM.deleteCalEvent(needAcct(req).id, +req.params.id); return { ok: true }; }));
  app.get("/api/myday", run(req => CRM.myDay(needAcct(req).id, req.query.user ? +req.query.user : null, req.query.date)));
  app.get("/api/reports/sources", run(req => CRM.sourceReport(needAcct(req).id, +req.query.days || 365)));

  /* inbox */
  app.get("/api/inbox", run(async req => {
    const a = needAcct(req);
    if (Mail.accountConnected(a.id)) await Promise.race([Mail.sync(!!req.query.refresh), new Promise(r => setTimeout(r, 8000))]);
    return { emails: Mail.inbox(a.id, { folder: req.query.folder, q: req.query.q || "" }), status: Mail.status(a.id), unread: Mail.unreadCount(a.id) };
  }));
  app.get("/api/inbox/:id", run(req => { const a = needAcct(req); const e = Mail.getEmail(a.id, +req.params.id); if (!e) throw new Error("Email not found"); Mail.markRead(a.id, e.id); return e; }));
  app.post("/api/inbox/:id/link", run(req => { const a = needAcct(req); Mail.linkEmail(a.id, +req.params.id, req.body.leadRef); return Mail.getEmail(a.id, +req.params.id); }));
  app.post("/api/inbox/send", run(async req => {
    const a = needAcct(req);
    const l = req.body.leadRef ? CRM.rawLead(req.body.leadRef) : null;
    const r = await Mail.send({ accountId: a.id, to: req.body.to, subject: req.body.subject, text: req.body.body, leadId: l && l.account_id === a.id ? l.id : null });
    if (l && l.account_id === a.id) CRM.addEvent(l.id, "email", `Email: "${String(req.body.subject || "").slice(0, 120)}" ${r.sent ? "sent" : "not sent (" + r.reason + ")"}`, new Date().toISOString(), userOf(req));
    return r;
  }));

  /* social posts */
  app.get("/api/social", run(req => { const a = needAcct(req); return { posts: Social.list(a.id), status: Social.status(a.id), suggestions: Social.suggestions(a.id), settings: CRM.getSettings(a.id).social, ai: AI.on() }; }));
  app.post("/api/social/draft", run(async req => Social.draftBatch(needAcct(req).id, req.body.jobs)));
  app.post("/api/social/schedule", run(req => ({ scheduled: Social.scheduleAll(needAcct(req).id, req.body) })));
  app.post("/api/social/:id", run(req => Social.update(needAcct(req).id, +req.params.id, req.body)));
  app.post("/api/social/:id/publish", run(async req => Social.publishNow(needAcct(req).id, +req.params.id)));
  app.post("/api/social/:id/delete", run(req => { Social.remove(needAcct(req).id, +req.params.id); return { ok: true }; }));
}

/** Background jobs: follow-up emails, social posts, inbox sync. */
function startScheduler() {
  let n = 0;
  const tick = async () => {
    n++;
    try { await Mail.followUpTick(); } catch (e) { console.error("[scheduler] follow-ups", e.message); }
    try { await Social.tick(); } catch (e) { console.error("[scheduler] social", e.message); }
    try { await require("./autoinv").tick(); } catch (e) { console.error("[scheduler] invoices", e.message); }
    if (n % 2 === 0 && Mail.configured()) Mail.sync().catch(() => {});
  };
  setTimeout(tick, 15e3);
  return setInterval(tick, 60e3);
}

module.exports = { publicRoutes, privateRoutes, startScheduler };
