/* ============================================================================
   EMAIL: the installer's sales inbox, automatic follow-ups, customer updates
   and the Google review request.
   One real mailbox can be connected for the demo (IMAP to read, SMTP to send):
     EMAIL_ADDRESS, EMAIL_PASSWORD (an app password, never your normal one)
     EMAIL_PROVIDER = gmail (default) | outlook | other
     EMAIL_IMAP_HOST / EMAIL_SMTP_HOST / EMAIL_SMTP_PORT (only for "other")
     EMAIL_FROM_NAME (optional), EMAIL_ACCOUNT (installer code, default CWD-014)
   Without these, the inbox shows demo emails and nothing is really sent.
   Emails are never sent to @example.com addresses (the made-up demo customers).
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const db = D.db;

const cfg = () => {
  const addr = (process.env.EMAIL_ADDRESS || "").trim(), pass = (process.env.EMAIL_PASSWORD || "").replace(/\s+/g, "");
  const prov = (process.env.EMAIL_PROVIDER || (/@(outlook|hotmail|live)\./i.test(addr) ? "outlook" : "gmail")).toLowerCase();
  const presets = {
    gmail: { imap: "imap.gmail.com", smtp: "smtp.gmail.com", smtpPort: 465 },
    outlook: { imap: "outlook.office365.com", smtp: "smtp.office365.com", smtpPort: 587 },
  };
  const p = presets[prov] || {};
  return {
    address: addr, pass, provider: prov,
    imapHost: process.env.EMAIL_IMAP_HOST || p.imap, imapPort: +(process.env.EMAIL_IMAP_PORT || 993),
    smtpHost: process.env.EMAIL_SMTP_HOST || p.smtp, smtpPort: +(process.env.EMAIL_SMTP_PORT || p.smtpPort || 465),
    fromName: process.env.EMAIL_FROM_NAME || "", account: (process.env.EMAIL_ACCOUNT || "FIRM").toUpperCase(),
  };
};
const configured = () => { const c = cfg(); return !!(c.address && c.pass && c.imapHost && c.smtpHost); };
const accountConnected = accountId => { if (!configured()) return false; const a = D.getAccount(cfg().account); return !!a && a.id === accountId; };
const status = accountId => ({ connected: accountConnected(accountId), configured: configured(), address: accountConnected(accountId) ? cfg().address : null, demoAccount: cfg().account, lastSync: CRM.kvGet("mail_last_sync") || null, lastError: CRM.kvGet("mail_last_error") || null });
const isDemoAddress = to => /@example\.(com|org|net)$/i.test(String(to || "").trim());
const validEmail = to => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || "").trim());

/* ---------------- templates ---------------- */
function fill(text, lead, accountId) {
  const a = D.getAccount(accountId), s = CRM.getSettings(accountId);
  const l = Array.isArray(lead.interests) ? lead : CRM.getLead(lead.ref, false);
  const items = (l.quote && l.quote.summary) || (Array.isArray(l.interests) ? l.interests.join(", ").toLowerCase() : "") || "new windows and doors";
  const sender = (l.owner && l.owner.name) || a.contact || a.name;
  const map = {
    first_name: String(l.name || "").split(/\s|&/)[0] || "there", name: l.name || "", items, address: l.address || "your home",
    price: l.value ? "£" + Number(l.value).toLocaleString("en-GB", { maximumFractionDigits: 0 }) : "your quote", company: a.name, company_phone: a.phone || "",
    sender, fit_date: l.fit_date ? CRM.fmtDay(l.fit_date) : "the agreed date", review_link: s.reviewLink || "(add your Google review link in Settings)",
  };
  return String(text || "").replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}
const renderTemplate = (key, lead, accountId) => { const t = CRM.getSettings(accountId).templates[key]; return { subject: fill(t.subject, lead, accountId), body: fill(t.body, lead, accountId) }; };

/* ---------------- sending ---------------- */
let transport = null;
function smtp() {
  if (transport) return transport;
  const c = cfg(); const nodemailer = require("nodemailer");
  transport = nodemailer.createTransport({ host: c.smtpHost, port: c.smtpPort, secure: c.smtpPort === 465, auth: { user: c.address, pass: c.pass } });
  return transport;
}
/** Sends (or records why it couldn't). Returns { sent, status, reason }. */
async function send({ accountId, to, subject, text, html, leadId = null, attachments }) {
  const row = { account_id: accountId, uid: `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, direction: "out", from_addr: accountConnected(accountId) ? cfg().address : "", from_name: D.getAccount(accountId).name, to_addr: String(to || ""), subject: String(subject || "").slice(0, 300), body: String(text || "").slice(0, 20000), date: new Date().toISOString(), lead_id: leadId };
  let result;
  if (!validEmail(to)) result = { sent: false, status: "failed", reason: "no valid email address" };
  else if (isDemoAddress(to)) result = { sent: false, status: "demo", reason: "demo customer address, not really sent" };
  else if (!accountConnected(accountId)) result = { sent: false, status: "not_connected", reason: "email isn't connected yet" };
  else {
    try {
      const c = cfg();
      const info = await smtp().sendMail({ from: { name: c.fromName || D.getAccount(accountId).name, address: c.address }, to, subject, text, html, attachments });
      row.message_id = info.messageId; result = { sent: true, status: "sent" };
    } catch (e) { console.error("[email] send failed", e.message); result = { sent: false, status: "failed", reason: e.message.slice(0, 160) }; }
  }
  db.prepare("INSERT INTO emails (account_id, uid, direction, from_addr, from_name, to_addr, subject, body, date, unread, lead_id, status, demo, message_id) VALUES (?,?,?,?,?,?,?,?,?,0,?,?,0,?)")
    .run(row.account_id, row.uid, row.direction, row.from_addr, row.from_name, row.to_addr, row.subject, row.body, row.date, row.lead_id, result.status, row.message_id || null);
  return result;
}
const outcome = r => r.sent ? "sent" : r.status === "demo" ? "not sent (demo customer address)" : r.status === "not_connected" ? "not sent: connect email in Settings" : `not sent (${r.reason})`;

/** Sends one of the saved templates to a customer and logs it on their timeline. */
async function sendTemplate(ref, key, { userId = null, auto = false } = {}) {
  const l = CRM.getLead(ref); if (!l) throw new Error("Customer not found");
  const t = renderTemplate(key, l, l.account_id);
  const r = await send({ accountId: l.account_id, to: l.email, subject: t.subject, text: t.body, leadId: l.id });
  CRM.addEvent(l.id, "email", `${auto ? "Automatic email" : "Email"}: "${t.subject}" ${outcome(r)}`, new Date().toISOString(), userId);
  return { ...r, ...t };
}

/* ---------------- automation ---------------- */
// Customer updates as the job moves on
CRM.stageHooks.push((lead, from, to) => {
  const s = CRM.getSettings(lead.account_id);
  const key = { order: "order", date_confirmed: "date", completed: "fitted", complete: "complete" }[to];
  if (!key || !s.autoUpdates) return;
  if (key === "date" && !lead.fit_date) return;
  sendTemplate(lead.ref, key, { auto: true }).then(() => { if (key === "complete") CRM.setCols(lead.id, { review_sent_at: new Date().toISOString() }); }).catch(e => console.error("[email] update", e.message));
});

// Follow-ups: when a quoted customer's follow-up is due, email it and move them on
const NEXT_FU = { quoted: "fu1", fu1: "fu2", fu2: "fu3" };
let fuBusy = false;
async function followUpTick() {
  if (fuBusy || !configured()) return; fuBusy = true;
  try {
    const acct = D.getAccount(cfg().account); if (!acct) return;
    const s = CRM.getSettings(acct.id); if (!s.autoFollowUps) return;
    const now = Date.now();
    for (const l of CRM.listLeads(acct.id, "prospects")) {
      const next = NEXT_FU[l.stage]; if (!next || !l.dueAt || new Date(l.dueAt).getTime() > now) continue;
      if (!validEmail(l.email) || isDemoAddress(l.email)) continue;
      const failKey = `fu_fail_${l.id}_${l.stage}`; const lastFail = +CRM.kvGet(failKey) || 0;
      if (now - lastFail < 6 * 36e5) continue;
      const r = await sendTemplate(l.ref, next, { auto: true });
      if (r.sent) CRM.setStage(l.ref, next, { note: "emailed automatically" });
      else CRM.kvSet(failKey, now);
    }
  } catch (e) { console.error("[email] follow-ups", e.message); }
  finally { fuBusy = false; }
}

/* ---------------- reading the inbox (IMAP) ---------------- */
let syncing = null;
async function sync(force = false) {
  if (!configured()) return { ok: false, reason: "not configured" };
  const last = +new Date(CRM.kvGet("mail_last_sync") || 0);
  if (!force && Date.now() - last < 30e3) return { ok: true, skipped: true };
  if (syncing) return syncing;
  syncing = (async () => {
    const c = cfg(); const acct = D.getAccount(c.account); if (!acct) return { ok: false };
    const { ImapFlow } = require("imapflow"); const { simpleParser } = require("mailparser");
    const client = new ImapFlow({ host: c.imapHost, port: c.imapPort, secure: true, auth: { user: c.address, pass: c.pass }, logger: false });
    let added = 0;
    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX");
      try {
        const total = client.mailbox.exists || 0;
        if (total) {
          for await (const m of client.fetch(`${Math.max(1, total - 49)}:*`, { uid: true, flags: true, source: true })) {
            const uid = `imap-${m.uid}`;
            if (db.prepare("SELECT 1 FROM emails WHERE account_id = ? AND uid = ?").get(acct.id, uid)) continue;
            const p = await simpleParser(m.source);
            const from = (p.from && p.from.value && p.from.value[0]) || {};
            const lead = from.address ? db.prepare("SELECT id, ref FROM leads WHERE account_id = ? AND lower(email) = lower(?)").get(acct.id, from.address) : null;
            const body = (p.text || (p.html ? String(p.html).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, " ").replace(/\s+/g, " ") : "")).slice(0, 20000);
            db.prepare("INSERT OR IGNORE INTO emails (account_id, uid, direction, from_addr, from_name, to_addr, subject, body, date, unread, lead_id, status, demo, message_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?)")
              .run(acct.id, uid, "in", from.address || "", from.name || "", c.address, p.subject || "(no subject)", body, (p.date || new Date()).toISOString(), m.flags && m.flags.has("\\Seen") ? 0 : 1, lead ? lead.id : null, "received", p.messageId || null);
            if (lead) CRM.addEvent(lead.id, "email", `Email received: "${p.subject || "(no subject)"}"`, (p.date || new Date()).toISOString());
            added++;
          }
        }
      } finally { lock.release(); }
      await client.logout();
      CRM.kvSet("mail_last_sync", new Date().toISOString()); CRM.kvSet("mail_last_error", "");
      return { ok: true, added };
    } catch (e) {
      console.error("[email] sync failed", e.message); CRM.kvSet("mail_last_error", e.message.slice(0, 200));
      try { await client.logout(); } catch {}
      return { ok: false, reason: e.message };
    }
  })().finally(() => { syncing = null; });
  return syncing;
}

function inbox(accountId, { folder = "in", q = "" } = {}) {
  const real = accountConnected(accountId);
  const rows = db.prepare(`SELECT e.*, l.ref AS lead_ref, l.name AS lead_name FROM emails e LEFT JOIN leads l ON l.id = e.lead_id
    WHERE e.account_id = ? AND e.direction = ? AND e.demo = ? ORDER BY e.date DESC LIMIT 150`).all(accountId, folder === "out" ? "out" : "in", real ? 0 : 1);
  const f = String(q).toLowerCase();
  return rows.filter(r => !f || [r.subject, r.from_addr, r.from_name, r.to_addr, r.body, r.lead_name].join(" ").toLowerCase().includes(f))
    .map(r => ({ ...r, preview: String(r.body || "").replace(/\s+/g, " ").slice(0, 140) }));
}
const getEmail = (accountId, id) => db.prepare("SELECT e.*, l.ref AS lead_ref, l.name AS lead_name FROM emails e LEFT JOIN leads l ON l.id = e.lead_id WHERE e.id = ? AND e.account_id = ?").get(id, accountId);
const markRead = (accountId, id) => db.prepare("UPDATE emails SET unread = 0 WHERE id = ? AND account_id = ?").run(id, accountId);
const unreadCount = accountId => db.prepare("SELECT COUNT(*) AS n FROM emails WHERE account_id = ? AND direction = 'in' AND unread = 1 AND demo = ?").get(accountId, accountConnected(accountId) ? 0 : 1).n;
const linkEmail = (accountId, id, leadRef) => { const l = leadRef ? CRM.rawLead(leadRef) : null; db.prepare("UPDATE emails SET lead_id = ? WHERE id = ? AND account_id = ?").run(l && l.account_id === accountId ? l.id : null, id, accountId); };

/** Demo inbox for installers without a connected mailbox (made-up customers). */
function seedDemoInbox(accountId) {
  if (db.prepare("SELECT COUNT(*) AS n FROM emails WHERE account_id = ? AND demo = 1").get(accountId).n) return;
  const leads = CRM.listLeads(accountId);
  const find = n => leads.find(l => l.name === n);
  const now = Date.now(), h = 36e5;
  const T = require("./trade"), roof = T.key === "roofing";
  const msgs = roof ? [
    [find("Helen Rigby"), 1.5, "Re: Your roofing quote", "Hi Dan,\n\nThanks for the quote. Quick question, does the price include taking the old tiles away and the scaffold? And how long would the job take, roughly?\n\nAlso, is the 10 year guarantee on the materials or the work as well?\n\nThanks,\nHelen"],
    [find("Becky Ashworth"), 5, "Survey Thursday", "Hiya, just confirming Thursday at 4 is still ok for you to come round and measure up? I'll be in from 3:30.\n\nBecky"],
    [null, 7, "New lead: Roof leak repair in Lancaster", "You have a new job lead from Checkatrade.\n\nName: Pat Leigh\nJob: Water coming through bedroom ceiling after the storm\nLocation: Lancaster LA1\nPreferred contact: phone\n\nRespond within 24 hours to improve your ranking.", "leads@checkatrade.example.com", "Checkatrade"],
    [find("Steve Barlow"), 26, "quote", "Dan, had another quote come in about £600 less than yours. Can you do anything on the price? Would rather go with you as my neighbour recommended you.\n\nSteve"],
    [null, 30, "Your roofing materials are out for delivery", "Your order is out for delivery tomorrow between 7am and 12pm. Please make sure the drive is clear for the crane wagon.\n\nYour merchant", "orders@merchant.example.com", "Roofing merchant"],
    [find("Margaret Unsworth"), 50, "Re: Shall we get you in the diary?", "Hello Dan,\n\nThank you for being so patient with me. I will definitely go ahead but would like to wait until after Christmas if that's alright. I'll be in touch in January.\n\nKind regards,\nMargaret"],
    [find("Imran Choudhry"), 20, "Garage roof", "Hi, saw your post on Facebook about the EPDM roof. My garage roof is leaking at the back corner. Can you come and have a look this week?\n\nCheers, Imran"],
    [find("Christine Hall"), 60, "Skip", "Hi, is it ok if the skip goes on the road instead of the drive? We've got the car on the drive all week.\n\nChristine"],
  ] : [
    [find("Helen Rigby"), 1.5, "Re: Your quote from Chorley Windows & Doors", "Hi Dave,\n\nThanks for the quote. Quick question, do the windows come with trickle vents as standard? Our bedroom gets quite a lot of condensation.\n\nAlso, could you do the bathroom window in a different obscure pattern? I've seen one called Minster.\n\nThanks,\nHelen"],
    [find("Becky Ashworth"), 5, "Appointment Thursday", "Hiya, just confirming Thursday at 6 is still ok for you to come round? I'll be in from 5:30.\n\nBecky"],
    [null, 7, "New lead: Windows replacement in Chorley", "You have a new job lead from Checkatrade.\n\nName: Pat Leigh\nJob: Replace 2 bay windows, bungalow\nLocation: Chorley PR7\nPreferred contact: phone\n\nRespond within 24 hours to improve your ranking.", "leads@checkatrade.example.com", "Checkatrade"],
    [find("Steve Barlow"), 26, "quote", "Dave, had another quote come in about £400 less than yours. Can you do anything on the price? Would rather go with you as my brother in law recommended you.\n\nSteve"],
    [null, 30, "Northline Trade Frames: your order is out for delivery", "Your order is out for delivery tomorrow between 7am and 12pm. Please make sure someone is on site to sign for it.\n\nNorthline Trade Frames", "orders@northline.example.com", "Northline Trade Frames"],
    [find("Margaret Unsworth"), 50, "Re: Shall we pencil you in?", "Hello Dave,\n\nThank you for being so patient with me. I will definitely go ahead but would like to wait until after Christmas if that's alright. I'll be in touch in January.\n\nKind regards,\nMargaret"],
    [find("Imran Choudhry"), 20, "Bifold doors", "Hi, saw your post on Facebook with the grey bifolds. Builder says the opening will be 3.6m wide. Can you come and measure up once the extension is done? Roughly 6 weeks.\n\nCheers, Imran"],
    [find("Christine Hall"), 60, "Bathroom window glass", "Hi, I noticed the glass in the bathroom window has a crack in the corner, is that something you can sort? It was there when they delivered it I think.\n\nChristine"],
  ];
  const ins = db.prepare("INSERT INTO emails (account_id, uid, direction, from_addr, from_name, to_addr, subject, body, date, unread, lead_id, status, demo) VALUES (?,?,?,?,?,?,?,?,?,?,?, 'received', 1)");
  const acct = D.getAccount(accountId);
  msgs.forEach(([l, hoursAgo, subject, body, fromAddr, fromName], i) => {
    if (l === undefined) return;
    if (l === null && !fromAddr) return;
    const name = l ? l.name : fromName;
    if (acct.code !== "FIRM" && l === null) return;
    ins.run(accountId, `demo-${i}`, "in", l ? l.email : fromAddr, name, acct.email, subject.replace("Chorley Windows & Doors", acct.name), body.replace(/Dave/g, (acct.contact || "").split(" ")[0] || "there"), new Date(now - hoursAgo * h).toISOString(), hoursAgo < 10 ? 1 : 0, l ? l.id : null);
  });
}

module.exports = { configured, accountConnected, status, send, sendTemplate, renderTemplate, fill, followUpTick, sync, inbox, getEmail, markRead, unreadCount, linkEmail, seedDemoInbox, isDemoAddress, validEmail, cfg };
