/* ============================================================================
   SUPPLIER screens: Order checks, Credit control, Prices & offers, Time saved,
   account health (on Accounts) and the extras on the supplier dashboard.
   Loaded after app.js, app-crm.js and app-inst.js (uses their helpers).
   ========================================================================== */
"use strict";
const LEVEL = { stop: ["Must fix", "bad"], check: ["Please check", "warn"], info: ["Note", "info"] };
const VERDICT = { stop: ["Problem", "st-lost"], check: ["Check", "st-chased"], pass: ["Passed", "st-won"] };
const checkPill = c => !c ? '<span class="muted">–</span>' : c.check_status === "approved" || c.status === "approved" ? `<span class="pill st-won">✓ Approved</span>` : c.check_status === "query" || c.status === "query" ? `<span class="pill st-dispatched">? Query sent</span>` : `<span class="pill ${VERDICT[c.verdict][1]}">${c.verdict === "pass" ? "✓" : c.verdict === "stop" ? "⛔" : "⚠"} ${VERDICT[c.verdict][0]}${c.verdict !== "pass" ? ` · ${c.counts.stop + c.counts.check}` : ""}</span>`;
const issueRow = i => `<div class="issue lv-${i.level}"><span class="lvl">${LEVEL[i.level][0]}</span><div><b>${esc(i.title)}</b><span class="muted"> · ${esc(i.item)}</span><p>${esc(i.detail)}</p></div></div>`;

/* ---------------- dashboard extras ---------------- */
async function supDashExtras() {
  const box = $("#supExtra"); if (!box) return;
  const [ts, checks, health, credit, offers] = await Promise.all([api("/api/timesaved?days=7"), api("/api/checks"), api("/api/health"), api("/api/credit"), api("/api/offers")]).catch(() => []);
  if (!ts) return;
  const toCheck = checks.filter(c => c.check_status === "pending" && c.verdict !== "pass");
  const calls = health.filter(h => ["risk", "slowing"].includes(h.status));
  const od = credit.reduce((s, a) => s + a.overdue, 0), stops = credit.filter(a => a.onStop).length;
  const live = offers.filter(o => o.state === "live");
  box.innerHTML = `
  <a class="savedband" href="#/timesaved"><span class="sb-ico">${icon("clock", 26)}</span><div><b>This week the assistant saved about ${ts.hours} office hours (${gbp0(ts.money)})</b><span>${ts.counts.price} quotes priced${ts.avgReplySecs ? ` in about ${ts.avgReplySecs} seconds each` : ""} · ${ts.counts.question} questions answered · ${ts.outOfHours} handled out of hours</span></div><span class="sb-go">See the breakdown →</span></a>
  <div class="grid g4" style="margin-top:14px">
    <a class="card kpi kbtn" href="#/checks"><small>Orders to check</small><b style="color:${toCheck.length ? "var(--bad)" : "inherit"}">${toCheck.length}</b><span>${toCheck.length ? `${toCheck.filter(c => c.verdict === "stop").length} with problems` : "all clear"}</span></a>
    <a class="card kpi kbtn" href="#/accounts"><small>Accounts to call</small><b style="color:${calls.length ? "var(--warn)" : "inherit"}">${calls.length}</b><span>${calls.length ? esc(calls.map(c => c.name.split(" ")[0]).join(", ")) : "everyone's ordering"}</span></a>
    <a class="card kpi kbtn" href="#/credit"><small>Overdue</small><b style="color:${od ? "var(--bad)" : "inherit"}">${gbp0(od)}</b><span>${stops ? plural(stops, "account") + " on stop" : "no accounts on stop"}</span></a>
    <a class="card kpi kbtn" href="#/prices"><small>Offers running</small><b>${live.length}</b><span>${live.length ? esc(live[0].title) : "none at the moment"}</span></a>
  </div>`;
}

/* ---------------- order checks ---------------- */
const CHK = { filter: "todo" };
async function pageChecks() {
  const list = await api("/api/checks");
  const todo = list.filter(c => c.check_status === "pending" && c.verdict !== "pass");
  const show = CHK.filter === "todo" ? todo : CHK.filter === "query" ? list.filter(c => c.check_status === "query") : list;
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Order checks</div><h1>Every order checked before it's made</h1><p>Each order is checked against building regs and common mistakes the moment it arrives. Installers see the same checks before they press Send, so fewer mistakes reach you.</p></div></div>
  <div class="grid g4">
    <div class="card kpi"><small>Waiting for you</small><b style="color:${todo.length ? "var(--bad)" : "inherit"}">${todo.length}</b><span>flagged, not yet approved</span></div>
    <div class="card kpi"><small>Problems caught</small><b>${list.filter(c => c.verdict === "stop").length}</b><span>would have been a remake</span></div>
    <div class="card kpi"><small>Passed first time</small><b>${list.length ? Math.round(list.filter(c => c.verdict === "pass").length / list.length * 100) : 0}%</b><span>of ${plural(list.length, "order")}</span></div>
    <div class="card kpi"><small>Queries out</small><b>${list.filter(c => c.check_status === "query").length}</b><span>waiting on installers</span></div>
  </div>
  <div class="seg tabs" style="margin:16px 0 12px">${[["todo", `To check (${todo.length})`], ["query", "Queries sent"], ["all", "All orders"]].map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${CHK.filter === k}">${l}</button>`).join("")}</div>
  <div class="card tablewrap"><table><thead><tr><th>Order</th><th>Installer</th><th>Job</th><th>Result</th><th>Top issue</th><th>Received</th></tr></thead><tbody>
    ${show.map(c => `<tr class="click" data-q="${c.quote_ref}"><td class="num"><b>${esc(c.ref)}</b></td><td>${esc(c.account)}</td><td>${esc(c.job_ref)}</td><td>${checkPill(c)}</td><td style="max-width:320px">${c.top && c.verdict !== "pass" ? `<b style="font-size:13.5px">${esc(c.top.title)}</b><div class="muted" style="font-size:12.5px">${esc(c.top.item)}</div>` : '<span class="muted">Nothing found</span>'}</td><td class="muted">${ago(c.created_at)}</td></tr>`).join("") || `<tr><td colspan="6" class="empty">${CHK.filter === "todo" ? "Nothing waiting. Every order is checked and approved." : "Nothing here."}</td></tr>`}
  </tbody></table></div>`;
  main.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { CHK.filter = b.dataset.f; pageChecks(); });
  main.querySelectorAll("tr[data-q]").forEach(r => r.onclick = () => (location.hash = `#/quote/${r.dataset.q}`));
}
async function renderCheckPanel(quoteRef, orderRef) {
  const box = $("#chkPanel"); if (!box) return;
  let c; try { c = await api(`/api/checks/quote/${encodeURIComponent(quoteRef)}`); } catch { return; }
  if (!c) return;
  const decided = c.status !== "pending";
  box.innerHTML = `<section class="card chkcard v-${decided ? c.status : c.verdict}"><h2>${icon("shield", 20)} Order check <span>${checkPill(c)}</span></h2><div class="pad">
    ${c.issues.length ? c.issues.map(issueRow).join("") : `<div class="ok-line">✓ No problems found: hinges, glass, vents and sizes all look right.</div>`}
    ${c.ai && c.ai.length ? `<div class="issue lv-info"><span class="lvl">AI</span><div><b>Also worth a look</b><ul>${c.ai.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div></div>` : ""}
    ${c.note ? `<p class="muted" style="margin:8px 0 0">${c.status === "query" ? "Query sent" : "Note"}: “${esc(c.note)}”</p>` : ""}
    <div class="btns" style="margin-top:12px">
      ${c.status !== "approved" ? `<button class="btn ok" type="button" id="ckOk">✓ Approve for production</button>` : `<span class="muted">Approved ${c.decided_at ? ago(c.decided_at) : ""}</span>`}
      <button class="btn" type="button" id="ckQ">? Send a query to the installer</button></div></div></section>`;
  const go = async (status, note) => { try { await api(`/api/checks/${encodeURIComponent(orderRef)}`, { status, note }); toast(status === "approved" ? "Approved for production" : "Query sent to the installer"); renderCheckPanel(quoteRef, orderRef); } catch (e) { toast(e.message); } };
  if ($("#ckOk")) $("#ckOk").onclick = () => { if (c.verdict === "stop" && !confirm("This order has a problem flagged. Approve it anyway?")) return; go("approved", ""); };
  $("#ckQ").onclick = () => {
    const pre = c.issues.filter(i => i.level !== "info").map(i => `${i.item}: ${i.title}. ${i.detail}`).join("\n");
    modal(`<h3>Send a query</h3><p class="muted" style="margin:0 0 10px">It goes on the installer's job timeline in the app${S.cfg.whatsapp ? " and on WhatsApp" : ""}.</p>
      <form id="qF"><textarea name="note" rows="6" required>${esc(pre ? "Before we make this order, can you check:\n" + pre : "")}</textarea>
      <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="submit">Send query</button></div></form>`);
    $("#qF").onsubmit = e => { e.preventDefault(); closeModal(); go("query", new FormData(e.target).get("note")); };
  };
}
/** Installer side: the same checks on the order form's last step, before Send. */
async function precheckInto(el, quoteRef, spec) {
  if (!el) return;
  el.innerHTML = `<div class="muted" style="font-size:13px">${icon("shield", 16)} Checking the order…</div>`;
  try {
    const r = await api(`/api/checks/precheck`, { quoteRef, spec });
    const real = r.issues.filter(i => i.level !== "info" || /restrictor|handles/i.test(i.title));
    el.innerHTML = !real.length ? `<div class="ok-line">${icon("shield", 16)} ${esc(S.cfg.supplier.short)}'s order checker found nothing to fix. Good to send.</div>`
      : `<div class="prechk"><b>${icon("shield", 16)} ${esc(S.cfg.supplier.short)}'s order checker found ${plural(r.stop + r.check, "thing")} to look at${r.stop ? ", including " + plural(r.stop, "must-fix") : ""}:</b>${real.map(issueRow).join("")}<p class="muted" style="margin:6px 0 0;font-size:12.5px">Go back to fix it, or send anyway and ${esc(S.cfg.supplier.short)} will check with you.</p></div>`;
  } catch { el.innerHTML = ""; }
}

/* ---------------- account health ---------------- */
const healthPill = h => h && h.status ? `<span class="pill hp-${h.status}">${{ risk: "At risk", slowing: "Slowing", new: "New", healthy: "Healthy" }[h.status]}</span>` : "";
function healthPanel(health) {
  const calls = health.filter(h => ["risk", "slowing"].includes(h.status));
  if (!calls.length) return "";
  return `<section class="card callcard"><h2>${icon("acct", 20)} Give these a call <span class="muted" style="font:500 13px var(--body)">before a competitor does</span></h2><div class="list">
    ${calls.map(h => `<div class="li"><span class="pill hp-${h.status}">${h.status === "risk" ? "At risk" : "Slowing"}</span><div class="grow"><b>${esc(h.name)}</b><span>${esc(h.reason)} · ${esc(h.contact)} · ${gbp0(h.spend30)} in the last 30 days${h.spendPrev30 ? ` (was ${gbp0(h.spendPrev30)})` : ""}${h.lastContact ? ` · last check-in ${ago(h.lastContact.created_at)}: “${esc(h.lastContact.text)}”` : ""}</span></div>
      <a class="btn sm" href="tel:${esc(String(h.phone).replace(/\s/g, ""))}">☎ Call ${esc(String(h.contact).split(" ")[0])}</a><a class="btn sm wa" href="https://wa.me/44${esc(String(h.phone).replace(/\D/g, "").replace(/^0/, ""))}?text=${encodeURIComponent(`Hi ${String(h.contact).split(" ")[0]}, it's ${S.cfg.supplier.short}. Not heard from you in a while, anything we can help with?`)}" target="_blank" rel="noopener">WhatsApp</a><button class="btn sm" type="button" data-logcall="${h.code}">✓ Log a call</button></div>`).join("")}
  </div></section>`;
}
function wireHealth(reload) {
  main.querySelectorAll("[data-logcall]").forEach(b => b.onclick = e => {
    e.stopPropagation();
    modal(`<h3>Log a call</h3><form id="lcF"><label class="fld"><span>What did they say?</span><input type="text" name="text" required placeholder="e.g. Quiet month, work picks up in November"></label><div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="submit">Save</button></div></form>`);
    $("#lcF").onsubmit = async ev => { ev.preventDefault(); await api(`/api/health/${b.dataset.logcall}/contact`, { text: new FormData(ev.target).get("text") }); closeModal(); toast("Saved to the account notes"); reload(); };
  });
}

/* ---------------- credit control ---------------- */
const CR_STATUS = { stop: ["On stop", "st-lost"], late: ["30+ days late", "st-lost"], overdue: ["Overdue", "st-chased"], over: ["Over limit", "st-dispatched"], near: ["Near limit", "st-chased"], ok: ["Good", "st-won"] };
async function pageCredit(open) {
  const list = await api("/api/credit");
  const tot = k => list.reduce((s, a) => s + a[k], 0);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Credit control</div><h1>Who owes what</h1><p>Credit limits, open invoices and overdue balances for every installer. Every order is invoiced automatically. Send invoices to installers and export them to QuickBooks.</p></div><div class="btns"><a class="btn pri" href="/api/supinv/quickbooks.csv" download>⬇ Export invoices for QuickBooks</a></div></div>
  <div class="grid g4">
    <div class="card kpi"><small>Owed to you</small><b>${gbp0(tot("balance"))}</b><span>across ${plural(list.filter(a => a.balance > 0).length, "account")}</span></div>
    <div class="card kpi"><small>Overdue</small><b style="color:${tot("overdue") ? "var(--bad)" : "inherit"}">${gbp0(tot("overdue"))}</b><span>${plural(list.filter(a => a.overdue > 0).length, "account")} behind</span></div>
    <div class="card kpi"><small>On stop</small><b>${list.filter(a => a.onStop).length}</b><span>orders paused</span></div>
    <div class="card kpi"><small>Over or near limit</small><b>${list.filter(a => ["over", "near"].includes(a.status)).length}</b><span>worth a look before the next order</span></div>
  </div>
  <div class="card tablewrap" style="margin-top:14px"><table class="crtable"><thead><tr><th>Installer</th><th>Status</th><th class="r">Balance</th><th style="min-width:150px">Of limit</th><th class="r">Overdue</th><th>Terms</th><th></th></tr></thead><tbody>
    ${list.map(a => { const pct = Math.min(100, Math.round(a.balance / Math.max(1, a.limit) * 100)); return `<tr class="click ${open === a.code ? "sel" : ""}" data-code="${a.code}"><td><b>${esc(a.name)}</b><div class="muted" style="font-size:12.5px">${a.code} · ${esc(a.tier)}</div></td>
      <td><span class="pill ${CR_STATUS[a.status][1]}">${CR_STATUS[a.status][0]}</span>${a.onStop && a.stopReason ? `<div class="muted" style="font-size:12px">${esc(a.stopReason)}</div>` : ""}</td>
      <td class="r num"><b>${gbp(a.balance)}</b></td><td><div class="limitbar ${pct >= 100 ? "over" : pct >= 85 ? "near" : ""}"><i style="width:${pct}%"></i></div><span class="muted" style="font-size:12px">${pct}% of ${gbp0(a.limit)}</span></td>
      <td class="r num" style="color:${a.overdue ? "var(--bad)" : "inherit"}">${a.overdue ? gbp(a.overdue) + `<div style="font-size:12px">oldest ${Math.max(1, a.oldestDays)}d late</div>` : "–"}</td><td class="muted">${a.terms} days</td><td><span class="btn sm">Open</span></td></tr>
      ${open === a.code ? `<tr class="crdetail"><td colspan="7">${creditDetail(a)}</td></tr>` : ""}`; }).join("")}
  </tbody></table></div>`;
  main.querySelectorAll("tr[data-code]").forEach(r => r.onclick = () => { const c = r.dataset.code; location.hash = open === c ? "#/credit" : `#/credit/${c}`; });
  if (open) wireCredit(open);
}
function creditDetail(a) {
  return `<div class="crd"><div class="btns" style="margin-bottom:10px">
      ${a.overdue ? `<button class="btn" type="button" data-remind>✉ Send overdue reminder</button>` : ""}
      ${a.onStop ? `<button class="btn ok" type="button" data-unstop>Take off stop</button>` : `<button class="btn bad" type="button" data-stop>⛔ Put on stop</button>`}
      <button class="btn" type="button" data-limits>Change limit / terms</button><a class="btn" href="#/accounts/${a.code}">Account page</a>
      ${a.lastReminder ? `<span class="muted" style="align-self:center;font-size:13px">Last reminder ${ago(a.lastReminder)}</span>` : ""}</div>
    <table><thead><tr><th>Invoice</th><th>Order</th><th class="r">Amount</th><th>Issued</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${a.invoices.map(i => `<tr><td class="num">${esc(i.number)}</td><td class="num">${esc(i.order || "")}</td><td class="r num">${gbp(i.amount)}</td><td class="muted">${fmtDate(i.issued_at)}</td><td class="${i.overdue ? "" : "muted"}" style="${i.overdue ? "color:var(--bad);font-weight:700" : ""}">${fmtDate(i.due_at)}</td>
        <td>${i.paid_at ? `<span class="pill st-won">Paid ${fmtDate(i.paid_at)}</span>` : i.overdue ? `<span class="pill st-lost">Overdue</span>` : `<span class="pill st-sent">Open</span>`}</td>
        <td><div class="btns" style="flex-wrap:nowrap"><a class="btn sm" href="/api/supinv/${i.id}/pdf" target="_blank" rel="noopener">PDF</a><button class="btn sm pri" type="button" data-send="${i.id}">${i.sent_at ? "Resend" : "Send"}</button>${i.paid_at ? `<button class="btn sm" type="button" data-unpaid="${i.id}">Undo</button>` : `<button class="btn sm ok" type="button" data-paid="${i.id}">✓ Paid</button>`}</div></td></tr>`).join("") || '<tr><td colspan="7" class="empty">No invoices yet.</td></tr>'}
    </tbody></table></div>`;
}
function wireCredit(code) {
  const reload = () => pageCredit(code);
  const set = async body => { try { await api(`/api/credit/${code}`, body); toast("Saved"); reload(); } catch (e) { toast(e.message); } };
  main.querySelectorAll("[data-send]").forEach(b => b.onclick = async e => {
    e.stopPropagation();
    const id = b.dataset.send, t = await api(`/api/supinv/${id}/send`);
    const wa = String(t.phone || "").replace(/\D/g, "").replace(/^0/, "44");
    modal(`<h3>Send invoice ${esc(t.number)}</h3><p class="muted" style="margin:0 0 8px">${gbp(t.total)} inc VAT${t.sentAt ? " · last sent " + ago(t.sentAt) : ""}</p>
      <div class="emailprev"><b>${esc(t.subject)}</b><pre>${esc(t.body)}</pre></div>
      <div class="btns" style="justify-content:flex-end;margin-top:10px;flex-wrap:wrap">
        <a class="btn" href="${esc(t.link)}" target="_blank" rel="noopener">View PDF</a>
        <button class="btn" type="button" id="ivCopy">Copy link</button>
        ${wa ? `<a class="btn" id="ivWa" href="https://wa.me/${wa}?text=${encodeURIComponent(t.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        <button class="btn pri" type="button" id="ivEmail">Email ${t.to ? "to " + esc(t.to) : ""}</button></div>`);
    $("#ivCopy").onclick = () => copy(t.link);
    if ($("#ivWa")) $("#ivWa").addEventListener("click", () => { api(`/api/supinv/${id}/send`, { how: "whatsapp" }).then(() => { closeModal(); toast("Invoice sent by WhatsApp"); reload(); }); });
    $("#ivEmail").onclick = async () => {
      const r = await api(`/api/supinv/${id}/send`, { how: "email" });
      if (!r.sent) location.href = `mailto:${encodeURIComponent(t.to || "")}?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.body)}`;
      closeModal(); toast(r.sent ? "Invoice emailed" : "Opening your email with the invoice link"); reload();
    };
  });
  main.querySelectorAll("[data-paid],[data-unpaid]").forEach(b => b.onclick = async e => { e.stopPropagation(); await api(`/api/credit/invoice/${b.dataset.paid || b.dataset.unpaid}`, { paid: !!b.dataset.paid }); toast(b.dataset.paid ? "Marked as paid" : "Marked as unpaid"); reload(); });
  const q = s => main.querySelector(s);
  if (q("[data-stop]")) q("[data-stop]").onclick = () => {
    modal(`<h3>Put on stop</h3><p class="muted" style="margin:0 0 10px">New orders from this installer are paused straight away (app, order form and WhatsApp). Quotes still work.</p><form id="stF"><label class="fld"><span>Reason (shown to them)</span><input type="text" name="reason" value="Overdue balance"></label><div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn bad" type="submit">Put on stop</button></div></form>`);
    $("#stF").onsubmit = e => { e.preventDefault(); closeModal(); set({ onStop: true, reason: new FormData(e.target).get("reason") }); };
  };
  if (q("[data-unstop]")) q("[data-unstop]").onclick = () => set({ onStop: false });
  if (q("[data-limits]")) q("[data-limits]").onclick = async () => {
    const a = await api(`/api/credit/${code}`);
    modal(`<h3>Limit and terms</h3><form id="lmF"><div class="fields"><label class="fld"><span>Credit limit (£)</span><input type="text" inputmode="numeric" name="limit" value="${a.limit}"></label><label class="fld"><span>Payment terms (days)</span><input type="text" inputmode="numeric" name="terms" value="${a.terms}"></label></div><div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="submit">Save</button></div></form>`);
    $("#lmF").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); closeModal(); set({ limit: f.limit, terms: f.terms }); };
  };
  if (q("[data-remind]")) q("[data-remind]").onclick = async () => {
    const t = await api(`/api/credit/${code}/reminder`);
    modal(`<h3>Overdue reminder</h3><p class="muted" style="margin:0 0 8px">To ${esc(t.to)}</p><div class="emailprev"><b>${esc(t.subject)}</b><pre>${esc(t.body)}</pre></div>
      <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" id="rmCopy">Copy text</button><button class="btn pri" type="button" id="rmSend">Send reminder</button></div>`);
    $("#rmCopy").onclick = () => copy(t.body);
    $("#rmSend").onclick = async () => { const r = await api(`/api/credit/${code}/remind`, {}); closeModal(); toast(r.sent ? "Reminder emailed" : "Reminder logged (demo installer, so no real email sent)"); reload(); };
  };
}

/* ---------------- prices & offers ---------------- */
async function pagePrices(tab = "offers") {
  tab = ["list", "import"].includes(tab) ? tab : "offers";
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Prices &amp; offers</div><h1>Your prices, your offers</h1><p>Change a price here and every quote, the WhatsApp assistant and the installers' quote builder use it straight away. No IT, no waiting.</p></div></div>
  <div class="seg tabs" style="margin:0 0 14px">${[["offers", "Offers"], ["list", "Price list"], ["import", "Import a price list"]].map(([k, l]) => `<a class="segl" href="#/prices/${k}" aria-pressed="${tab === k}">${l}</a>`).join("")}</div>
  <div id="prBody"><div class="empty">Loading…</div></div>`;
  return tab === "list" ? priceListView() : tab === "import" ? importView() : offersView();
}
async function offersView() {
  const offers = await api("/api/offers");
  const st = { live: ["Live now", "st-won"], scheduled: ["Booked", "st-sent"], ended: ["Ended", "st-draft"], paused: ["Paused", "st-draft"] };
  $("#prBody").innerHTML = `
  <div class="grid g-dash">
    <section class="card"><h2>Offers</h2><div class="list" style="margin-top:8px">
      ${offers.map(o => `<div class="li offerrow"><div class="grow"><b>${esc(o.title)}</b><span>${esc(o.describe)} · ${o.ends ? `${fmtDate(o.starts)} – ${fmtDate(o.ends)}` : `from ${fmtDate(o.starts)}`}${o.sent_at ? ` · sent to installers ${ago(o.sent_at)}` : ""}</span></div>
        <span class="pill ${st[o.state][1]}">${st[o.state][0]}</span>
        <button class="btn sm" type="button" data-bc="${o.id}">📣 Send to installers</button>
        <button class="btn sm" type="button" data-tg="${o.id}" data-on="${o.active ? 0 : 1}">${o.active ? "Pause" : "Resume"}</button><button class="rm" type="button" data-del="${o.id}" aria-label="Delete">×</button></div>`).join("") || '<div class="empty">No offers yet.</div>'}
    </div></section>
    <section class="card"><h2>New offer</h2><form class="pad" id="ofF">
      <div class="seg" style="margin-bottom:10px"><button type="button" data-ot="colour" aria-pressed="true">Colour at white price</button><button type="button" data-ot="pct" aria-pressed="false">% off a product</button></div>
      <input type="hidden" name="type" value="colour">
      <label class="fld" data-for="colour"><span>Colour</span><select class="inp" name="colour">${Object.entries(S.cat.colours).filter(([k]) => k !== "white").map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join("")}</select></label>
      <div class="fields" data-for="pct" hidden><label class="fld"><span>Product</span><select class="inp" name="product"><option value="all">Everything</option>${Object.entries(S.cat.products).map(([k, p]) => `<option value="${k}">${esc(p.label)}</option>`).join("")}</select></label><label class="fld"><span>% off</span><input type="text" inputmode="numeric" name="pct" value="10"></label></div>
      <label class="fld"><span>Name (optional)</span><input type="text" name="title" placeholder="e.g. Black Friday on composite doors"></label>
      <div class="fields"><label class="fld"><span>Starts</span><input type="date" name="starts" value="${isoDay(new Date())}"></label><label class="fld"><span>Ends</span><input type="date" name="ends"></label></div>
      <p class="muted" style="font-size:13px;margin:0 0 10px">Applied automatically to every price while it's live, including quotes the assistant prices on WhatsApp.</p>
      <button class="btn pri" type="submit">Create offer</button></form></section>
  </div>`;
  const f = $("#ofF");
  f.querySelectorAll("[data-ot]").forEach(b => b.onclick = () => { f.type.value = b.dataset.ot; f.querySelectorAll("[data-ot]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); f.querySelector('[data-for="colour"]').hidden = b.dataset.ot !== "colour"; f.querySelector('[data-for="pct"]').hidden = b.dataset.ot !== "pct"; });
  f.onsubmit = async e => { e.preventDefault(); try { await api("/api/offers", Object.fromEntries(new FormData(f))); toast("Offer created"); offersView(); } catch (er) { toast(er.message); } };
  main.querySelectorAll("[data-tg]").forEach(b => b.onclick = async () => { await api(`/api/offers/${b.dataset.tg}/toggle`, { active: b.dataset.on === "1" }); offersView(); });
  main.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (confirm("Delete this offer?")) { await api(`/api/offers/${b.dataset.del}/delete`, {}); offersView(); } });
  main.querySelectorAll("[data-bc]").forEach(b => b.onclick = async () => {
    const r = await api(`/api/offers/${b.dataset.bc}/broadcast`);
    modal(`<h3>Send to all installers</h3><p class="muted" style="margin:0 0 10px">Goes to all ${r.installers} installer accounts on WhatsApp, and shows on their dashboards. This is the message:</p>
      <div class="waprev"><div class="bub in">${waFormat(r.text)}</div></div>
      <div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="bcCopy">Copy text</button><button class="btn pri" type="button" id="bcGo">📣 Send to ${r.installers} installers</button></div>`);
    $("#bcCopy").onclick = () => copy(r.text);
    $("#bcGo").onclick = async () => { await api(`/api/offers/${b.dataset.bc}/broadcast`, {}); closeModal(); toast(`Sent to ${r.installers} installers`); offersView(); };
  });
}
async function priceListView() {
  const pl = await api("/api/prices");
  const groups = { PRODUCTS: "Products", OPENERS: "Openers", COLOURS: "Colours", GLASS: "Glass", PATTERNS: "Glass", DOOR_STYLES: "Composite doors", DOOR_COLOURS: "Composite doors", HARDWARE: "Composite doors", PRICING: "Delivery" };
  const by = {}; pl.fields.forEach(f => (by[groups[f.group]] = by[groups[f.group]] || []).push(f));
  const tables = pl.grids && pl.grids.length ? `<section class="card" style="margin-bottom:14px"><h2>${icon("tag", 20)} Price tables from your price list ${pl.canUndo ? `<button class="btn sm" type="button" id="plUndo" style="margin-left:auto">Undo last import</button>` : ""}</h2>
      <p class="muted" style="margin:0 16px 8px;font-size:13.5px">${pl.lastImport ? `Loaded from <b>${esc(pl.lastImport.file)}</b> ${ago(pl.lastImport.at)}. ` : ""}These tables set the frame price by size. Window styles without a table still use the prices below.</p>
      <div class="list">${pl.grids.map(g => `<div class="li"><div class="grow"><b>${esc(gridName(g.key))}</b><span>${esc(g.title || "")} · ${g.widths[0]}–${g.widths[1]} wide × ${g.heights[0]}–${g.heights[1]} high · ${g.sizes} sizes${g.openersIncluded ? " · opening sashes included" : ""}</span></div><button class="btn sm" type="button" data-rmgrid="${esc(g.key)}">Remove</button></div>`).join("")}</div></section>`
    : `<section class="card pad" style="margin-bottom:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="grow" style="flex:1;min-width:220px"><b>Got a price list in Excel or PDF?</b><div class="muted" style="font-size:13.5px">Load the size tables and extras in a few minutes instead of typing them in.</div></div><a class="btn pri" href="#/prices/import">Import a price list</a></section>`;
  $("#prBody").innerHTML = tables + `
  <form id="plF"><div class="grid g-dash">
    <div class="grid">${Object.entries(by).map(([g, fs]) => `<section class="card"><h2>${g}</h2><div class="pad pricegrid">${fs.map(f => `<label class="pricef ${f.changed ? "changed" : ""}"><span>${esc(f.label)}</span><span class="pin">${f.pct ? "" : "£"}<input type="text" inputmode="decimal" name="${esc(f.key)}" value="${f.value}" data-orig="${f.original}">${f.pct ? "%" : ""}</span>${f.changed ? `<em>was ${f.pct ? f.original + "%" : "£" + f.original}</em>` : ""}</label>`).join("")}</div></section>`).join("")}</div>
    <div class="grid" style="align-content:start">
      <section class="card"><h2>Trade discount tiers</h2><div class="pad pricegrid">${pl.tiers.map(t => `<label class="pricef"><span>${esc(t.tier)} <span class="muted">· ${plural(t.accounts, "account")}</span></span><span class="pin"><input type="text" inputmode="decimal" data-tier="${esc(t.tier)}" value="${t.pct}">% off</span></label>`).join("")}</div></section>
      <section class="card pad sticky-save"><p class="muted" style="margin:0 0 10px;font-size:13.5px">Saving updates every price in the app straight away, including open quotes and the WhatsApp assistant.</p>
        <div class="btns"><button class="btn pri" type="submit">Save prices</button><button class="btn" type="button" id="plReset">Back to original prices</button></div></section>
    </div></div></form>`;
  const f = $("#plF");
  f.querySelectorAll("input[name]").forEach(i => i.oninput = () => i.closest(".pricef").classList.toggle("changed", String(+i.value) !== String(+i.dataset.orig)));
  f.onsubmit = async e => {
    e.preventDefault();
    const fields = {}; f.querySelectorAll("input[name]").forEach(i => (fields[i.name] = i.value));
    const tiers = {}; f.querySelectorAll("[data-tier]").forEach(i => (tiers[i.dataset.tier] = i.value));
    try { await api("/api/prices", { fields, tiers }); S.cat = await api("/api/catalog"); S.accounts = await api("/api/accounts"); toast("Prices saved. Every quote uses them now"); priceListView(); } catch (er) { toast(er.message); }
  };
  main.querySelectorAll("[data-rmgrid]").forEach(b => b.onclick = async () => { if (!confirm(`Remove the ${gridName(b.dataset.rmgrid)} price table? Those items go back to the price rules below.`)) return; await api(`/api/prices/grids/${encodeURIComponent(b.dataset.rmgrid)}/delete`, {}); S.cat = await api("/api/catalog"); toast("Table removed"); priceListView(); });
  if ($("#plUndo")) $("#plUndo").onclick = async () => { if (!confirm("Put every price back to how it was before the last import?")) return; await api("/api/prices/undo", {}); S.cat = await api("/api/catalog"); toast("Import undone"); priceListView(); };
  $("#plReset").onclick = async () => { if (!confirm("Put every price back to the original?")) return; await api("/api/prices/reset", {}); S.cat = await api("/api/catalog"); toast("Original prices restored"); priceListView(); };
}

/* ---------------- price list importer ---------------- */
const gridName = key => { const [p, cfg] = key.split(":"); if (p === "window") return cfg ? `Windows · ${(S.cat.configs.find(c => c.id === cfg) || {}).name || cfg}` : "Windows · every style"; return (S.cat.products[p] || {}).label || key; };
const IMP = { draft: null, ge: {}, ee: {}, test: { type: "window", config: "2", w: 1150, h: 950, colour: "white", sashes: 1 }, done: null, open: {} };
const impEdits = () => ({ grids: Object.entries(IMP.ge).map(([id, v]) => ({ id, ...v })), extras: Object.entries(IMP.ee).map(([id, v]) => ({ id, ...v })) });
const gv = g => ({ ...g, ...(IMP.ge[g.id] || {}) }), ev = e => ({ ...e, ...(IMP.ee[e.id] || {}) });
async function importView() {
  const box = $("#prBody");
  if (IMP.done) {
    const d = IMP.done;
    box.innerHTML = `<section class="card pad impdone"><div class="ok-line" style="font-size:16px">${icon("tag", 18)} Prices loaded from ${esc(d.file)}</div>
      <p style="margin:12px 0 6px">${plural(d.tables.length, "size table")} and ${plural(d.options, "extra price")} are live now. Every quote, the WhatsApp assistant and the installers' quote builder use them straight away.</p>
      ${d.tables.length ? `<ul style="margin:0 0 12px;padding-left:20px">${d.tables.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      <div class="btns"><a class="btn pri" href="#/quote/new">Try a quote</a><a class="btn" href="#/prices/list">See the price list</a><button class="btn" type="button" id="impUndo">Undo this import</button><button class="btn" type="button" id="impAgain">Import another</button></div></section>`;
    $("#impUndo").onclick = async () => { await api("/api/prices/undo", {}); S.cat = await api("/api/catalog"); IMP.done = null; toast("Import undone. Prices are back as they were"); importView(); };
    $("#impAgain").onclick = () => { IMP.done = null; importView(); };
    return;
  }
  if (!IMP.draft) {
    box.innerHTML = `<section class="card pad impup">
      <h2 style="margin:0 0 4px">Load a supplier's price list</h2>
      <p class="muted" style="margin:0 0 14px">Upload the price list they already have. Excel and CSV files are read cell by cell, so every number comes straight from their sheet. A PDF or photo is read by the AI and flagged for checking.</p>
      <label class="dropzone" id="impDrop"><input type="file" id="impFile" accept=".xlsx,.xlsm,.csv,.txt,.pdf,.png,.jpg,.jpeg,.webp"><b>${icon("plus", 18)} Choose a price list</b><span>Excel (.xlsx), CSV, PDF or a photo · up to 20 MB</span></label>
      <div id="impBusy"></div>
      <div class="btns" style="margin-top:14px"><button class="btn" type="button" id="impSample">Try it with our sample price list</button><a class="btn" href="/api/prices/sample.xlsx" download>Download the sample (Excel)</a></div>
      <ol class="impsteps"><li><b>Upload</b> the price list</li><li><b>Check</b> each size table and extra is matched to the right product</li><li><b>Test</b> a few sizes against their sheet</li><li><b>Load</b> it. You can undo it in one click</li></ol></section>`;
    const busy = msg => ($("#impBusy").innerHTML = msg ? `<div class="msg" style="margin-top:12px">${msg}</div>` : "");
    const send = async (path, body, label) => {
      busy(`Reading ${esc(label)}… ${/\.(pdf|png|jpe?g|webp)$/i.test(label) ? "A PDF or photo can take up to a minute." : "This takes a few seconds."}`);
      try { IMP.draft = await api(path, body); IMP.ge = {}; IMP.ee = {}; IMP.open = {}; importView(); } catch (e) { busy(""); toast(e.message); }
    };
    $("#impFile").onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 20e6) return toast("That file is over 20 MB"); const r = new FileReader(); r.onload = () => send("/api/prices/import", { name: f.name, dataUrl: r.result }, f.name); r.readAsDataURL(f); };
    const dz = $("#impDrop"); dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) { const r = new FileReader(); r.onload = () => send("/api/prices/import", { name: f.name, dataUrl: r.result }, f.name); r.readAsDataURL(f); } };
    $("#impSample").onclick = () => send("/api/prices/import/sample", {}, "the sample price list");
    return;
  }
  const d = IMP.draft;
  const prodOpts = g => [["window", "Windows"], ["french", "French doors"], ["bifold", "Bi-fold doors"], ["", "Don't load this table"]].map(([k, l]) => `<option value="${k}" ${(g.product || "") === k && g.include !== false ? "selected" : ""}>${l}</option>`).join("");
  const cfgOpts = g => `<option value="all" ${!g.config || g.config === "all" ? "selected" : ""}>Every window style</option>` + S.cat.configs.map(c => `<option value="${c.id}" ${g.config === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("");
  const gridTable = g => `<div class="tablewrap impgrid"><table><thead><tr><th>H \\ W</th>${g.widths.map(w => `<th class="r">${w}</th>`).join("")}</tr></thead><tbody>${g.heights.map((h, ri) => `<tr><th>${h}</th>${g.prices[ri].map((v, ci) => { const f = g.flags.find(x => x.ri === ri && x.ci === ci); return `<td class="r num ${f ? "flag" : ""}" ${f ? `title="${esc(f.why)}"` : ""}>${v == null ? "–" : v % 1 ? gbp(v) : gbp0(v)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  const nT = d.grids.filter(g => gv(g).include !== false && gv(g).product).length, nE = d.extras.filter(e => ev(e).key && !ev(e).skip).length;
  box.innerHTML = `
  <section class="card pad imphead"><div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:240px"><h2 style="margin:0">${esc(d.file)}</h2><p class="muted" style="margin:4px 0 0">Found ${plural(d.grids.length, "size table")} and ${plural(d.extras.length, "extra price")}.${d.ai ? " The AI has matched them to your products: check each one." : " Check each one is matched to the right product."}</p></div><button class="btn" type="button" id="impReset">Start again</button></div>
    ${d.warnings.length ? `<ul class="impwarn">${d.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</section>
  <h3 class="imph">1. Size tables</h3>
  ${d.grids.map(g0 => { const g = gv(g0); const on = g.include !== false && !!g.product; return `<section class="card impcard ${on ? "" : "off"}" data-g="${g.id}">
    <div class="pad"><div class="improw"><div style="flex:1;min-width:220px"><b>${esc(g.title)}</b><div class="muted" style="font-size:13px">${esc(g.sheet)}${g.cell ? " · from cell " + esc(g.cell) : ""} · ${g.widths[0]}–${g.widths[g.widths.length - 1]} mm wide × ${g.heights[0]}–${g.heights[g.heights.length - 1]} mm high · ${g.widths.length * g.heights.length} prices${g.readByAI ? " · read by AI" : ""}</div></div>
      ${g0.flags.length ? `<span class="pill st-chased" title="Highlighted in the table">⚠ ${plural(g0.flags.length, "price")} to check</span>` : `<span class="pill st-won">✓ Looks right</span>`}</div>
      <div class="fields impsel"><label class="fld"><span>This table is for</span><select class="inp" data-gk="product">${prodOpts(g)}</select></label>
      ${g.product === "window" && on ? `<label class="fld"><span>Window style</span><select class="inp" data-gk="config">${cfgOpts(g)}</select></label>` : "<span></span>"}</div>
      ${on ? `<div class="impchk">${g.product === "window" ? `<label><input type="checkbox" data-gk="openersIncluded" ${g.openersIncluded ? "checked" : ""}> Opening sashes are included in these prices</label>` : ""}<label><input type="checkbox" data-gk="swap" ${g.swap ? "checked" : ""}> Heights run across the top (swap)</label></div>` : ""}
      <button class="linkbtn" type="button" data-show="${g.id}">${IMP.open[g.id] ? "Hide the table" : "Show the table"}</button></div>
    ${IMP.open[g.id] ? gridTable(g0) : ""}</section>`; }).join("") || `<p class="muted">No size tables found. Extras below can still be loaded.</p>`}
  <h3 class="imph">2. Extras and options</h3>
  <section class="card tablewrap"><table class="impex"><thead><tr><th>On their price list</th><th>Becomes</th><th class="r">Price</th><th class="r">Now</th></tr></thead><tbody>
    ${d.extras.map(e0 => { const e = ev(e0); const f = d.fields.find(x => x.key === e.key); return `<tr data-e="${e.id}" class="${e.key && !e.skip ? "" : "off"}"><td><b style="font-weight:600">${esc(e.label)}</b><div class="muted" style="font-size:12px">${esc(e.sheet)}${e.cell ? " " + esc(e.cell) : ""} · “${esc(e.raw)}”${e.readByAI ? " · read by AI" : ""}</div></td>
      <td><select class="inp" data-ek="key"><option value="">Don't load</option>${d.fields.filter(x => !!x.pct === (e0.unit === "pct")).map(x => `<option value="${x.key}" ${e.key === x.key ? "selected" : ""}>${esc(x.label)}</option>`).join("")}</select></td>
      <td class="r"><span class="pin">${e0.unit === "pct" ? "" : "£"}<input type="text" inputmode="decimal" class="impval" data-ek="value" value="${e.value}">${e0.unit === "pct" ? "%" : ""}</span></td>
      <td class="r muted num">${f && f.now != null ? (f.pct ? f.now + "%" : "£" + f.now) : "–"}</td></tr>`; }).join("") || `<tr><td colspan="4" class="empty">No extras found.</td></tr>`}
  </tbody></table></section>
  <h3 class="imph">3. Test a few sizes against their sheet</h3>
  <section class="card pad imptest"><div class="fields">
    <label class="fld"><span>Product</span><select class="inp" data-tk="type">${[["window", "Window"], ["french", "French doors"], ["bifold", "Bi-fold doors"]].map(([k, l]) => `<option value="${k}" ${IMP.test.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    ${IMP.test.type === "window" ? `<label class="fld"><span>Style</span><select class="inp" data-tk="config">${S.cat.configs.map(c => `<option value="${c.id}" ${IMP.test.config === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : ""}
    <label class="fld"><span>Width (mm)</span><input type="text" inputmode="numeric" data-tk="w" value="${IMP.test.w}"></label><label class="fld"><span>Height (mm)</span><input type="text" inputmode="numeric" data-tk="h" value="${IMP.test.h}"></label>
    <label class="fld"><span>Colour</span><select class="inp" data-tk="colour">${Object.entries(S.cat.colours).map(([k, c]) => `<option value="${k}" ${IMP.test.colour === k ? "selected" : ""}>${esc(c.label)}</option>`).join("")}</select></label>
    ${IMP.test.type === "window" ? `<label class="fld"><span>Opening sashes</span><select class="inp" data-tk="sashes">${[0, 1, 2].map(n => `<option value="${n}" ${+IMP.test.sashes === n ? "selected" : ""}>${n ? n + " side hung" : "None (all fixed)"}</option>`).join("")}</select></label>` : ""}
  </div><button class="btn pri" type="button" id="impTest">Work out the price</button><div id="impRes"></div></section>
  <div class="impfoot card"><div><b>Ready to load ${plural(nT, "table")} and ${plural(nE, "extra price")}</b><div class="muted" style="font-size:13px">They replace the current prices for those items. You can undo it.</div></div><button class="btn pri" type="button" id="impGo" ${nT + nE ? "" : "disabled"}>Load these prices</button></div>`;

  $("#impReset").onclick = () => { if (confirm("Throw this import away and start again?")) { IMP.draft = null; importView(); } };
  box.querySelectorAll("[data-g]").forEach(card => {
    const id = card.dataset.g;
    card.querySelectorAll("[data-gk]").forEach(el => el.onchange = () => {
      const k = el.dataset.gk, cur = (IMP.ge[id] = IMP.ge[id] || {});
      if (k === "product") { cur.product = el.value || null; cur.include = !!el.value; }
      else if (el.type === "checkbox") cur[k] = el.checked; else cur[k] = el.value;
      importView();
    });
    const sh = card.querySelector("[data-show]"); sh.onclick = () => { IMP.open[id] = !IMP.open[id]; importView(); };
  });
  box.querySelectorAll("tr[data-e]").forEach(tr => tr.querySelectorAll("[data-ek]").forEach(el => el.onchange = () => {
    const cur = (IMP.ee[tr.dataset.e] = IMP.ee[tr.dataset.e] || {});
    if (el.dataset.ek === "key") { cur.key = el.value || null; tr.classList.toggle("off", !el.value); } else cur.value = +String(el.value).replace(/[£%,\s]/g, "");
    const n = d.extras.filter(e => ev(e).key && !ev(e).skip).length; const t = box.querySelector(".impfoot b"); if (t) t.textContent = `Ready to load ${plural(nT, "table")} and ${plural(n, "extra price")}`;
  }));
  box.querySelectorAll("[data-tk]").forEach(el => el.onchange = () => { IMP.test[el.dataset.tk] = el.value; if (el.dataset.tk === "type") importView(); });
  $("#impTest").onclick = async () => {
    const t = IMP.test; const cfg = S.cat.configs.find(c => c.id === t.config) || S.cat.configs[0];
    const item = { type: t.type, w: +t.w, h: +t.h, colour: t.colour, qty: 1 };
    if (t.type === "window") { item.config = cfg.id; item.openers = cfg.panes.map((_, i) => (i < +t.sashes ? (i % 2 ? "shr" : "shl") : "fixed")); }
    try {
      const r = await api(`/api/prices/import/${d.id}/test`, { edits: impEdits(), item });
      $("#impRes").innerHTML = r.error ? `<div class="msg bad" style="margin-top:12px">⚠ ${esc(r.error)}</div>` : `<div class="impres">
        ${r.fromTable ? `<div class="impcell"><small>From their table</small><b>${gbp(r.fromTable.price)}</b><span>${esc(r.fromTable.title || "")} · ${r.fromTable.w} × ${r.fromTable.h} mm size</span></div>` : `<div class="impcell none"><small>No table for this</small><b>–</b><span>Priced by the rules on the Price list tab</span></div>`}
        <div style="flex:1;min-width:220px"><div class="muted" style="font-size:13px;margin-bottom:4px">${esc(r.describe)}</div>${r.parts.map(p => `<div class="impline"><span>${esc(p.label)}</span><span class="num">${gbp(p.v)}</span></div>`).join("")}<div class="impline tot"><span>List price each</span><span class="num">${gbp(r.unit)}</span></div><div class="muted" style="font-size:12.5px;margin-top:4px">Before each installer's trade discount, delivery and VAT. Check the table price matches their sheet.</div></div></div>`;
    } catch (e) { toast(e.message); }
  };
  $("#impGo").onclick = async () => {
    if (!confirm("Load these prices now? Every quote and the WhatsApp assistant will use them straight away.")) return;
    const b = $("#impGo"); b.disabled = true; b.textContent = "Loading…";
    try { const r = await api(`/api/prices/import/${d.id}/apply`, { edits: impEdits() }); S.cat = await api("/api/catalog"); IMP.done = { ...r, file: d.file }; IMP.draft = null; importView(); window.scrollTo(0, 0); }
    catch (e) { toast(e.message); b.disabled = false; b.textContent = "Load these prices"; }
  };
}

/* ---------------- time saved ---------------- */
const TS = { days: 7 };
async function pageTimeSaved() {
  const t = await api(`/api/timesaved?days=${TS.days}`);
  const max = Math.max(1, ...t.byDay.map(d => d.hours));
  const people = t.hours / (TS.days / 7 * 37.5);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Time saved</div><h1>What the assistant did for you</h1><p>Every quote priced, question answered and order taken by the assistant, on WhatsApp and in the app, turned into office time.</p></div>
    <div class="seg">${[[7, "This week"], [30, "30 days"], [90, "90 days"]].map(([d, l]) => `<button type="button" data-d="${d}" aria-pressed="${TS.days === d}">${l}</button>`).join("")}</div></div>
  <div class="grid g4">
    <div class="card kpi big"><small>Office time saved</small><b>${t.hours} hrs</b><span>about ${people >= 0.95 ? people.toFixed(1) + " full-time people" : Math.round(people * 37.5) + " hours of one person's week"}</span></div>
    <div class="card kpi big"><small>Worth</small><b>${gbp0(t.money)}</b><span>at £<input id="tsRate" class="rateinp" value="${t.rate}" inputmode="decimal">/hour office cost</span></div>
    <div class="card kpi"><small>Quote reply time</small><b>${t.avgReplySecs ? t.avgReplySecs + " sec" : "–"}</b><span>was up to 2 days by phone and email</span></div>
    <div class="card kpi"><small>Out of hours</small><b>${t.outOfHours}</b><span>handled evenings and weekends</span></div>
  </div>
  <div class="grid g-dash" style="margin-top:14px">
    <section class="card"><h2>Hours saved per day</h2><div class="tsbars">${t.byDay.map(d => `<div class="tsbar" title="${fmtDate(d.day)}: ${d.hours} hrs"><i style="height:${Math.round(d.hours / max * 100)}%"></i><span>${t.byDay.length <= 10 ? new Date(d.day).toLocaleDateString("en-GB", { weekday: "short" }) : new Date(d.day).getDate()}</span></div>`).join("")}</div></section>
    <section class="card"><h2>Breakdown</h2><table style="margin-top:6px"><thead><tr><th>Job</th><th class="r">Done</th><th class="r">Mins each</th><th class="r">Hours</th></tr></thead><tbody>
      ${Object.keys(t.counts).map(k => `<tr><td>${esc(t.labels[k])}</td><td class="r num">${t.counts[k]}</td><td class="r num muted">${t.minutesEach[k]}</td><td class="r num"><b>${(t.counts[k] * t.minutesEach[k] / 60).toFixed(1)}</b></td></tr>`).join("")}
      <tr><td><b>Total</b></td><td></td><td></td><td class="r num"><b>${t.hours}</b></td></tr></tbody></table>
      <p class="muted" style="font-size:12.5px;padding:0 16px 14px;margin:8px 0 0">Minutes each are what the same job takes someone in the office by phone or email. Change the hourly cost above to match yours.</p></section>
  </div>`;
  main.querySelectorAll("[data-d]").forEach(b => b.onclick = () => { TS.days = +b.dataset.d; pageTimeSaved(); });
  $("#tsRate").onchange = async e => { await api("/api/timesaved/rate", { rate: e.target.value, days: TS.days }); pageTimeSaved(); };
}
