/* ============================================================================
   ZELOSLUX TRADE APP: front end (the Northline installer side). The trade's
   words, stages, price list and colours come from trade.js via /api/catalog.
   No framework, no build step. Who you are comes from your login.
   ========================================================================== */
"use strict";
const $ = s => document.querySelector(s);
const main = $("#main");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gbp = n => "£" + Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gbp0 = n => "£" + Math.round(n || 0).toLocaleString("en-GB");
const fmtDate = d => { const x = new Date(d); return d == null || isNaN(x) ? "" : x.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }); };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const daysSince = d => Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
const ago = d => { const m = Math.floor((Date.now() - new Date(d).getTime()) / 6e4); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
const store = { get(k, d) { try { const v = localStorage.getItem("nl:" + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem("nl:" + k, JSON.stringify(v)); } catch {} } };

async function api(path, body) {
  const headers = { "x-user": String(S.user || "") };
  const res = await fetch(path, body ? { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers });
  if (res.status === 401) { location.href = "/login"; throw new Error("Signed out"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; e.data = data; throw e; }
  return data;
}
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }
function modal(html, opts = {}) { const b = $("#modalBox"); b.innerHTML = html; b.classList.toggle("wide", !!opts.wide); $("#modal").hidden = false; b.scrollTop = 0; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });
async function copy(text) { try { await navigator.clipboard.writeText(text); toast("Link copied"); } catch { prompt("Copy this link:", text); } }

/* ---------------- icons ---------------- */
const I = {
  dash: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  pipe: '<path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z"/>',
  acct: '<path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6"/>',
  order: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  van: '<path d="M2 7h11v9H2zM13 10h4l4 3v3h-8z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  tool: '<path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 8-8-1.3-1.3a4 4 0 0 0-5-5L13 5z"/><path d="M3 21l6-6"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  pound: '<path d="M17 7.5A4.5 4.5 0 0 0 8.5 9.5V20M6 13h7M6 20h12"/>',
  tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/>',
};
const icon = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

/* ---------------- app state ---------------- */
const S = { view: "installer", account: "FIRM", user: null, me: null, users: [], integrations: { email: {}, social: {} }, cfg: null, cat: null, accounts: [] };
const NAV = {
  supplier: [["dashboard", "Dashboard", "dash", false, true], ["pipeline", "Pipeline", "pipe", false, true], ["accounts", "Accounts", "acct", false, true], ["orders", "Orders", "order", false, true], ["checks", "Order checks", "shield"],
    ["credit", "Credit control", "pound"], ["prices", "Prices & offers", "tag"], ["timesaved", "Time saved", "clock"], ["remakes", "Remakes", "tool"], ["quote/new", "New quote", "plus"], ["assistant", "Assistant", "chat"]],
  // [route, label, icon, pro, on the phone's bottom bar]
  installer: [["dashboard", "Dashboard", "dash", false, true], ["crm", "Pipeline", "pipe", false, true], ["calendar", "Calendar", "cal", false, true], ["inbox", "Inbox", "mail", false], ["myday", "My day", "van", false, true],
    ["social", "Social posts", "share", false], ["quote/new", "New quote", "plus"], ["quotes", "Quotes", "list"], ["orders", "Materials orders", "order"],
    ["reports", "Reports", "chart"], ["prices", "Price list", "tag"], ["settings", "Settings", "gear"]],
  // what a fitter sees: their own diary, nothing else
  fitter: [["myday", "Today", "van", false, true], ["week", "My week", "cal", false, true]],
};
const me = () => S.users.find(u => u.id === S.user) || null;
/** A fitter is signed in: they only get their own jobs, never the pipeline or prices. */
const isFitter = () => S.view === "installer" && (me() || {}).role === "Fitter";
const FITTER_ROUTES = ["myday", "week", "damage"];
function setView(v) {
  S.view = "installer";
  $("#acctPick").hidden = true;
  document.querySelectorAll(".viewswitch button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  renderNav();
}
function renderNav() {
  const route = location.hash.slice(2) || "";
  const items = NAV[isFitter() ? "fitter" : S.view];
  document.body.classList.toggle("fittermode", isFitter());
  const isOn = k => route === k || route.startsWith(k + "/") || (k === "crm" && route.startsWith("leads/")) || (k === "accounts" && route.startsWith("accounts")) || (k === "pipeline" && route.startsWith("quote/") && route !== "quote/new" && S.view === "supplier") || (k === "quotes" && route.startsWith("quote/") && route !== "quote/new" && S.view === "installer");
  $("#nav").innerHTML = items.map(([k, l, ic, pro]) => `<a href="#/${k}" class="${isOn(k) ? "on" : ""}">${icon(ic)}<span>${l}</span>${pro ? '<span class="pro">PRO</span>' : ""}</a>`).join("");
  const mob = items.some(i => i[4]) ? items.filter(i => i[4]) : items.slice(0, 5);
  const rest = items.filter(i => !mob.includes(i));
  $("#bottomnav").innerHTML = mob.map(([k, l, ic]) => `<a href="#/${k}" class="${isOn(k) ? "on" : ""}">${icon(ic, 20)}<span>${l}</span></a>`).join("")
    + (rest.length ? `<button type="button" id="moreB" class="${rest.some(i => isOn(i[0])) ? "on" : ""}">${icon("more", 20)}<span>More</span></button>` : "");
  const mb = $("#moreB"); if (mb) mb.onclick = () => modal(`<h3>More</h3><div class="moregrid">${rest.map(([k, l, ic, pro]) => `<a href="#/${k}" data-close>${icon(ic, 22)}<span>${l}</span>${pro ? '<span class="pro">PRO</span>' : ""}</a>`).join("")}</div>`);
}
function renderStatus() {
  const m = S.me || {};
  $("#status").innerHTML = `<span class="who">${esc(m.name || "")}<small>${esc(m.role || "")} · ${esc((S.co || {}).name || "")}</small></span>
    <button type="button" class="lnk" id="chgPw">Change my password</button><a href="/logout">Log out</a>`;
  $("#chgPw").onclick = passwordForm;
}
function passwordForm() {
  modal(`<h3>Change my password</h3><div class="fields" style="grid-template-columns:1fr">
    <label class="fld"><span>Current password</span><input type="password" id="pwOld" autocomplete="current-password"></label>
    <label class="fld"><span>New password (at least 4 characters)</span><input type="password" id="pwNew" autocomplete="new-password"></label></div>
    <div class="btns" style="margin-top:12px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="button" id="pwGo">Save</button></div>`);
  $("#pwGo").onclick = async () => { try { await api("/api/auth/password", { current: $("#pwOld").value, password: $("#pwNew").value }); closeModal(); toast("Password changed"); } catch (e) { toast(e.message); } };
}
const acctName = code => (S.accounts.find(a => a.code === code) || {}).name || code;
const pill = st => `<span class="pill st-${st}">${{ in_production: "In production" }[st] || st}</span>`;
const tier = t => `<span class="tier ${t}">${t}</span>`;

/* ---------------- router ---------------- */
async function route() {
  const r = location.hash.slice(2) || (isFitter() ? "myday" : "dashboard");
  const [a, b] = r.split("/");
  if (isFitter() && !FITTER_ROUTES.includes(a)) { if (location.hash !== "#/myday") { location.hash = "#/myday"; return; } }
  renderNav();
  main.innerHTML = `<div class="empty">Loading…</div>`;
  try {
    if (a === "dashboard") return S.view === "installer" ? await pageInstDash() : await pageDashboard();
    if (a === "leads" && b) return await pageLead(decodeURIComponent(b));
    if (a === "crm" || a === "leads") return await pageBoard(b);
    if (a === "jobs") return await pageBoard("install");
    if (a === "calendar") return await pageCalendar();
    if (a === "prices") return S.cat.trade && S.cat.trade.key === "roofing" ? await pageRoofPrices() : await pagePrices();
    if (a === "inbox") return await pageInbox(b);
    if (a === "myday") return await pageMyDay();
    if (a === "week") return await pageWeek();
    if (a === "damage") return await pageDamage();
    if (a === "social") return await pageSocial();
    if (a === "reports") return await pageReports();
    if (a === "settings") return await pageSettings();
    if (a === "remakes") return await pageRemakes();
    if (a === "pipeline") return await pagePipeline();
    if (a === "accounts" && b) return await pageAccount(decodeURIComponent(b));
    if (a === "accounts") return await pageAccounts();
    if (a === "orders") return await pageOrders();
    if (a === "checks") return await pageChecks();
    if (a === "credit") return await pageCredit(b && decodeURIComponent(b));
    if (a === "prices") return await pagePrices(b);
    if (a === "timesaved") return await pageTimeSaved();
    if (a === "quotes") return await pageMyQuotes();
    if (a === "quote" && b === "new") return S.cat.trade && S.cat.trade.key === "roofing" ? pageRoofBuilder() : pageBuilder();
    if (a === "quote" && b) return await pageQuote(decodeURIComponent(b));
    if (a === "cq" && b) return await pageCustQuote(decodeURIComponent(b));
    if (a === "assistant") return pageAssistant();
    if (a === "visualiser") return await pageVisualiser();
    location.hash = "#/dashboard";
  } catch (e) { main.innerHTML = `<div class="card empty">Something went wrong: ${esc(e.message)}</div>`; }
}
window.addEventListener("hashchange", () => { route(); main.focus({ preventScroll: true }); window.scrollTo(0, 0); });

/* ============================================================================
   DASHBOARD
   ========================================================================== */
async function pageDashboard() {
  const d = await api("/api/dashboard");
  const evIcon = t => ({ created: "＋", sent: "✓", chased: "↻", won: "★", lost: "✕", changed: "✎", order: "▣", viewed: "↗", handover: "☎" }[t] || "•");
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(S.cfg.supplier.name)}</div><h1>Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}</h1><p>Here's where every trade quote and order stands today.</p></div>
    <div class="btns"><a class="btn" href="#/pipeline">Open pipeline</a><a class="btn pri" href="#/quote/new">${icon("plus", 16)} New quote</a></div></div>
  <div class="grid g4">
    <div class="card kpi"><small>Open quotes</small><b>${d.openCount}</b><span>${gbp0(d.openValue)} in the pipeline</span></div>
    <div class="card kpi"><small>Won this month</small><b>${gbp0(d.wonMonthValue)}</b><span>${plural(d.wonMonthCount, "order")}</span></div>
    <div class="card kpi"><small>Win rate</small><b>${Math.round(d.winRate * 100)}%</b><span>of decided quotes</span></div>
    <div class="card kpi"><small>In production</small><b>${d.inProduction}</b><span>orders being made</span></div>
  </div>
  <div id="supExtra"></div>
  <div class="grid g-dash" style="margin-top:14px">
    <div class="grid">
      <section class="card"><h2>Needs chasing <span class="muted" style="font:500 13px var(--body)">no reply for ${S.cat.pricing.chaseAfterDays}+ days</span></h2>
        <div class="list" style="margin-top:10px">${d.chase.length ? d.chase.map(c => `<div class="li"><div class="grow"><b>${esc(c.account)}</b><span>${esc(c.ref)} · ${esc(c.job)} · ${c.days} days quiet</span></div>
          <span class="num"><b>${gbp0(c.total)}</b></span>${pill(c.status)}<a class="btn sm" href="#/quote/${c.ref}">Open</a><button class="btn sm" data-chase="${c.ref}" type="button">Mark chased</button></div>`).join("") : '<div class="empty">Nothing to chase. Every quote has had a reply.</div>'}</div></section>
      <section class="card"><h2>Upcoming deliveries</h2><div class="list" style="margin-top:10px">${d.upcoming.map(o => `<a class="li" href="#/quote/${o.quote_ref}"><div class="grow"><b>${esc(o.account)}</b><span>${esc(o.ref)} · ${esc(o.job_ref)}</span></div>${pill(o.status)}<span class="num">${fmtDate(o.delivery_date)}</span></a>`).join("") || '<div class="empty">No deliveries booked.</div>'}</div></section>
    </div>
    <section class="card feed"><h2>Latest activity</h2><div class="list" style="margin-top:10px">${d.events.map(e => `<a class="li" href="#/quote/${e.ref}"><span class="ev ${e.type}">${evIcon(e.type)}</span><div class="grow"><b>${esc(e.account)}</b><span>${esc(e.text)} · ${esc(e.ref)}</span></div><span class="muted" style="font-size:12.5px;white-space:nowrap">${ago(e.created_at)}</span></a>`).join("")}</div></section>
  </div>`;
  main.querySelectorAll("[data-chase]").forEach(b => b.onclick = async () => { await api(`/api/quotes/${b.dataset.chase}/status`, { status: "chased" }); toast("Marked as chased"); pageDashboard(); });
  supDashExtras();
}

/* ============================================================================
   PIPELINE (drag cards between columns)
   ========================================================================== */
const COLS = [["draft", "Draft"], ["sent", "Sent"], ["chased", "Chased"], ["won", "Won"], ["lost", "Lost"]];
async function pagePipeline(filter = "") {
  const qs = await api("/api/quotes");
  const f = filter.toLowerCase();
  const show = qs.filter(q => !f || (q.account.name + " " + q.job_ref + " " + q.ref).toLowerCase().includes(f));
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Pipeline</div><h1>Every quote, from sent to signed</h1><p>Drag a card to move it, or open it to see the full quote and timeline.</p></div>
    <div class="btns"><input type="search" id="pf" placeholder="Search account, job or ref" value="${esc(filter)}" style="width:240px"><a class="btn pri" href="#/quote/new">${icon("plus", 16)} New quote</a></div></div>
  <div class="kanban">${COLS.map(([k, l]) => { const items = show.filter(q => q.status === k); return `
    <div class="col" data-col="${k}"><h3>${l} <span>${items.length} · ${gbp0(items.reduce((s, q) => s + q.total, 0))}</span></h3>
      ${items.slice(0, 14).map(q => { const dq = daysSince(q.last_activity); return `<a class="qc" draggable="true" data-ref="${q.ref}" href="#/quote/${q.ref}" style="text-decoration:none;color:inherit">
        <div class="top"><span>${esc(q.ref)}</span><span>${plural(q.items, "item")}</span></div><b>${esc(q.account.name)}</b><span class="muted" style="font-size:13px">${esc(q.job_ref)}</span>
        <div class="top"><span class="val" style="color:var(--fg)">${gbp0(q.total)}</span><span class="age ${["sent", "chased"].includes(k) && dq >= S.cat.pricing.chaseAfterDays ? "late" : ""}">${dq === 0 ? "today" : dq + "d"}</span></div></a>`; }).join("")}
      ${items.length > 14 ? `<span class="muted" style="font-size:12.5px;text-align:center">and ${items.length - 14} more</span>` : ""}
    </div>`; }).join("")}</div>`;
  const pf = $("#pf"); pf.oninput = () => { clearTimeout(pf._t); pf._t = setTimeout(() => pagePipeline(pf.value).then(() => { const n = $("#pf"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }), 250); };
  main.querySelectorAll(".qc").forEach(c => c.addEventListener("dragstart", e => e.dataTransfer.setData("text/plain", c.dataset.ref)));
  main.querySelectorAll(".col").forEach(col => {
    col.addEventListener("dragover", e => { e.preventDefault(); col.classList.add("drop"); });
    col.addEventListener("dragleave", () => col.classList.remove("drop"));
    col.addEventListener("drop", async e => {
      e.preventDefault(); col.classList.remove("drop");
      const ref = e.dataTransfer.getData("text/plain"); const st = col.dataset.col;
      const q = qs.find(x => x.ref === ref); if (!q || q.status === st) return;
      if (q.status === "won") return toast("Won quotes already have an order");
      try { await api(`/api/quotes/${ref}/status`, { status: st }); toast(st === "won" ? `Order created for ${ref}` : `${ref} moved to ${st}`); pagePipeline(filter); } catch (er) { toast(er.message); }
    });
  });
}

/* ============================================================================
   ACCOUNTS (CRM)
   ========================================================================== */
async function pageAccounts() {
  const [list, health] = await Promise.all([api("/api/accounts"), api("/api/health")]);
  const H = Object.fromEntries(health.map(h => [h.code, h]));
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Accounts</div><h1>Installer accounts</h1><p>Every trade customer, their rate, their quotes and what they've ordered, with a warning when someone goes quiet.</p></div><div class="btns"><button class="btn pri" type="button" id="acNew">${icon("plus", 16)} Add installer</button></div></div>
  ${healthPanel(health)}
  <div class="card tablewrap"><table><thead><tr><th>Company</th><th>Health</th><th>Tier</th><th>Contact</th><th class="r">Open quotes</th><th class="r">Last 30 days</th><th class="r">Win rate</th><th>Plan</th></tr></thead><tbody>
  ${list.map(a => { const h = H[a.code] || {}; return `<tr class="click" data-code="${a.code}"><td><b>${esc(a.name)}</b><div class="muted" style="font-size:12.5px">${a.code} · ${esc(a.town)}</div></td><td>${healthPill(h)}<div class="muted" style="font-size:12px;max-width:220px">${esc(h.reason || "")}</div></td><td>${tier(a.tier)} <span class="muted num" style="font-size:12.5px">${Math.round(a.discount * 100)}%</span></td><td>${esc(a.contact)}</td><td class="r num">${a.open}</td><td class="r num">${gbp0(h.spend30)}${h.spendPrev30 ? `<div class="muted" style="font-size:12px">prev ${gbp0(h.spendPrev30)}</div>` : ""}</td><td class="r num">${a.winRate == null ? "–" : Math.round(a.winRate * 100) + "%"}</td><td>${a.pro ? '<span class="pro" style="margin:0">PRO</span>' : '<span class="muted">Free</span>'}</td></tr>`; }).join("")}
  </tbody></table></div>`;
  $("#acNew").onclick = () => acctForm(null, code => { location.hash = "#/accounts/" + encodeURIComponent(code); });
  wireHealth(pageAccounts);
  main.querySelectorAll("tr[data-code]").forEach(r => r.onclick = () => (location.hash = `#/accounts/${r.dataset.code}`));
}
async function pageAccount(code) {
  const a = await api(`/api/accounts/${encodeURIComponent(code)}`);
  const decided = a.quotes.filter(q => ["won", "lost"].includes(q.status));
  const won = a.quotes.filter(q => q.status === "won").length;
  main.innerHTML = `
  <div class="ph"><div class="ahead"><span class="avatar">${esc(a.name.split(/\s+/).filter(w => /^[A-Z]/.test(w)).slice(0, 2).map(w => w[0]).join(""))}</span>
    <div><div class="eyebrow"><a href="#/accounts">Accounts</a> · ${a.code}</div><h1>${esc(a.name)}</h1><p>${tier(a.tier)} ${Math.round(a.discount * 100)}% off list · ${esc(a.town)} ${a.pro ? '· <span class="pro" style="margin:0">PRO</span>' : ""}</p>
    <p class="muted" style="margin:2px 0 0;font-size:14px">${[a.contact ? esc(a.contact) : "", a.phone ? esc(a.phone) : "", a.email ? `<a href="mailto:${esc(a.email)}">${esc(a.email)}</a>` : `<span style="color:#a5530a">No email address yet</span>`].filter(Boolean).join(" · ")}</p></div></div>
    <div class="btns"><button class="btn" type="button" id="acEdit">Edit details</button><button class="btn" type="button" id="asInst">Open as installer</button><button class="btn pri" type="button" id="newQ">${icon("plus", 16)} New quote</button></div></div>
  <div class="grid g4">
    <div class="card kpi"><small>Quotes</small><b>${a.quotes.length}</b><span>${a.quotes.filter(q => ["draft", "sent", "chased"].includes(q.status)).length} open</span></div>
    <div class="card kpi"><small>Ordered</small><b>${gbp0(a.orders.reduce((s, o) => s + o.total, 0))}</b><span>${plural(a.orders.length, "order")}</span></div>
    <div class="card kpi"><small>Win rate</small><b>${decided.length ? Math.round(won / decided.length * 100) + "%" : "–"}</b><span>${won} won, ${decided.length - won} lost</span></div>
    <div class="card kpi"><small>Visualiser</small><b>${a.pro ? a.visUsed : "–"}</b><span>${a.pro ? `of ${S.cat.visAllowance} this month` : "Not on Pro"}</span></div>
  </div>
  <div class="grid g-dash" style="margin-top:14px">
    <div class="grid">
      <section class="card"><h2>Quotes</h2><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Ref</th><th>Job</th><th>Status</th><th class="r">Total</th><th>Date</th></tr></thead><tbody>
        ${a.quotes.map(q => `<tr class="click" data-ref="${q.ref}"><td class="num">${q.ref}</td><td>${esc(q.job_ref)}</td><td>${pill(q.status)}</td><td class="r num">${gbp(q.total)}</td><td class="muted">${fmtDate(q.created_at)}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">No quotes yet</td></tr>'}</tbody></table></div></section>
      <section class="card"><h2>Orders</h2><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Order</th><th>Job</th><th>Status</th><th class="r">Total</th><th>Delivery</th></tr></thead><tbody>
        ${a.orders.map(o => `<tr class="click" data-ref="${o.quote_ref}"><td class="num">${o.ref}</td><td>${esc(o.job_ref)}</td><td>${pill(o.status)}</td><td class="r num">${gbp(o.total)}</td><td class="muted">${fmtDate(o.delivery_date)}</td></tr>`).join("") || '<tr><td colspan="5" class="empty">No orders yet</td></tr>'}</tbody></table></div></section>
    </div>
    <div class="grid" style="align-content:start">
      <section class="card pad"><div class="kv"><span>Contact</span><b>${esc(a.contact)}</b><span>Phone</span><span class="num">${esc(a.phone)}</span><span>Email</span><span>${esc(a.email)}</span><span>Account</span><span>${a.code}</span><span>Customer since</span><span>${new Date(a.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</span></div></section>
      <section class="card"><h2>Notes</h2><div class="pad"><form id="noteF" style="display:flex;gap:8px;margin-bottom:10px"><input type="text" id="noteT" placeholder="Add a note about this account"><button class="btn" type="submit">Add</button></form>
        <div class="notes" id="notes">${a.notes.map(n => `<div class="note">${esc(n.text)}<small>${esc(n.author)} · ${ago(n.created_at)}</small></div>`).join("") || '<span class="muted">No notes yet.</span>'}</div></div></section>
    </div>
  </div>`;
  main.querySelectorAll("tr[data-ref]").forEach(r => r.onclick = () => (location.hash = `#/quote/${r.dataset.ref}`));
  $("#newQ").onclick = () => { B.account = a.code; location.hash = "#/quote/new"; };
  $("#asInst").onclick = () => { S.account = a.code; store.set("account", a.code); $("#acctSel").value = a.code; setView("installer"); location.hash = "#/quotes"; };
  $("#acEdit").onclick = () => acctForm(a, () => pageAccount(code));
  $("#noteF").onsubmit = async e => { e.preventDefault(); const t = $("#noteT").value.trim(); if (!t) return; await api(`/api/accounts/${a.code}/notes`, { text: t }); toast("Note added"); pageAccount(code); };
}

/* ============================================================================
   QUOTE DETAIL
   ========================================================================== */
async function pageQuote(ref) {
  const q = await api(`/api/quotes/${encodeURIComponent(ref)}`);
  const pq = q.pricing;
  const evIcon = t => ({ created: "＋", sent: "✓", chased: "↻", won: "★", lost: "✕", changed: "✎", order: "▣", viewed: "↗", handover: "☎" }[t] || "•");
  const sup = S.view === "supplier";
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow"><a href="#/quotes">Quotes</a> · Your costs (${esc(S.cat.supplier.short)} + ${esc(S.cat.glassSupplier.short)})</div>
    <h1>Quote ${esc(q.ref)} ${q.version > 1 ? `<span class="muted" style="font-size:20px">v${q.version}</span>` : ""}</h1><p>${pill(q.status)} ${esc(q.job_ref)} · created ${fmtDate(q.created_at)}</p></div>
    <div class="btns">
      ${q.whatsappUrl && !["won", "lost"].includes(q.status) ? `<a class="btn wa" href="${esc(q.whatsappUrl)}" target="_blank" rel="noopener">Send to WhatsApp</a>` : ""}
      <span id="cp" hidden></span>
      ${!sup ? `<a class="btn pri" href="#/cq/${encodeURIComponent(q.ref)}">Customer quote →</a>` : ""}
      ${sup && !["won", "lost"].includes(q.status) ? `<button class="btn" data-st="chased" type="button">Mark chased</button><button class="btn" data-st="lost" type="button">Lost</button><button class="btn pri" data-st="won" type="button">Won · create order</button>` : ""}
    </div></div>
  ${q.order ? `<div class="banner">Order <b>${q.order.ref}</b> · ${pill(q.order.status)} · delivery ${fmtDate(q.order.delivery_date)}</div>` : ""}
  ${q.order && sup ? `<div id="chkPanel"></div>` : ""}
  ${q.orderSpec ? `<section class="card" style="margin-bottom:14px"><h2>Order specification <span class="muted" style="font:500 13px var(--body)">from your order form${q.orderSpec.sentAt ? ` · sent ${fmtDate(q.orderSpec.sentAt)}` : ""}</span></h2><div class="pad">
    ${q.orderSpec.items.map((it, i) => `<div class="specrow"><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""} · ${it.w}×${it.h}mm</b><span>${esc(it.desc || "")}</span><span class="muted">${Object.entries(it).filter(([k, v]) => !["type", "location", "desc", "w", "h", "qty", "notes"].includes(k) && v && v !== "None" && v !== "No").map(([, v]) => esc(String(v))).join(" · ")}</span>${it.notes ? `<em>${esc(it.notes)}</em>` : ""}</div>`).join("")}
    <p style="margin:8px 0 0"><b>Deliver to:</b> ${esc(q.orderSpec.delivery.address || "–")} · ${esc(q.orderSpec.delivery.contact || "")} ${esc(q.orderSpec.delivery.phone || "")}${q.orderSpec.delivery.date ? " · preferred " + esc(q.orderSpec.delivery.date) : ""}</p>
    ${q.orderSpec.delivery.access ? `<p class="muted" style="margin:4px 0 0">${esc(q.orderSpec.delivery.access)}</p>` : ""}${q.orderSpec.notes ? `<p style="margin:4px 0 0"><b>Notes:</b> ${esc(q.orderSpec.notes)}</p>` : ""}</div></section>` : ""}
  <div class="grid g-dash">
    <section class="card"><h2>${plural(q.lines.length, "item")} <span class="muted" style="font:500 13px var(--body)">your cost, ex VAT</span></h2>
      <div style="margin-top:10px">${q.lines.map((l, i) => `<div class="qitem"><div class="drw">${NLDraw.item(l.item, S.cat, 128, 110)}</div><div>
        <div class="row"><b>${i + 1}. ${esc(l.item.location || "Item " + (i + 1))} ×${l.item.qty}</b><b>${gbp(l.line)}</b></div>
        <p class="muted" style="margin:2px 0 6px;font-size:13.5px">${esc(l.description)}</p>
        ${l.parts.map(p => `<div class="row sub"><span>${esc(p.label)}</span><span>${gbp(p.v)}</span></div>`).join("")}
        <div class="row sub" style="color:var(--fg);font-weight:600"><span>Unit price · lead ${l.lead} working days</span><span>${gbp(l.unit)}</span></div></div></div>`).join("")}</div>
      <div class="totals">
        ${pq.discount ? `<div class="row" style="color:var(--ok);font-weight:600"><span>${q.account.tier} discount (${Math.round(pq.discountRate * 100)}%)</span><span>−${gbp(pq.discount)}</span></div>` : ""}
        <div class="row"><span>Net</span><span>${gbp(pq.net)}</span></div><div class="row"><span>Delivery</span><span>${gbp(pq.delivery)}</span></div><div class="row"><span>VAT 20%</span><span>${gbp(pq.vat)}</span></div>
        <div class="row grand"><b>Total inc. VAT</b><b>${gbp(pq.total)}</b></div>
        <div class="row" style="margin-top:8px"><span>Lead time <b>${pq.leadDays} working days</b></span><span>Est. delivery <b>${fmtDate(q.estDelivery)}</b></span></div></div>
    </section>
    <section class="card feed"><h2>Timeline</h2><div class="list" style="margin-top:10px">${q.events.map(e => `<div class="li"><span class="ev ${e.type}">${evIcon(e.type)}</span><div class="grow"><b style="white-space:normal">${esc(e.text)}</b><span>${new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div></div>`).join("")}</div></section>
  </div>`;
  $("#cp").onclick = () => copy(q.link);
  if (q.order && sup) renderCheckPanel(q.ref, q.order.ref);
  main.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => { await api(`/api/quotes/${q.ref}/status`, { status: b.dataset.st }); toast(b.dataset.st === "won" ? "Order created" : "Updated"); pageQuote(q.ref); });
}

/* Supplier: add an installer or edit their contact details (email for invoices and reminders) */
function acctForm(a, done) {
  const v = k => esc((a && a[k]) || "");
  modal(`<h3>${a ? "Edit " + esc(a.name) : "Add an installer"}</h3>
    <div class="fields" style="display:grid;gap:10px;margin-top:8px">
      <label class="fld"><span>Company name</span><input class="inp" id="afN" value="${v("name")}"></label>
      <label class="fld"><span>Contact name</span><input class="inp" id="afC" value="${v("contact")}"></label>
      <label class="fld"><span>Email address <span class="muted" style="font-weight:400">(invoices and reminders go here)</span></span><input class="inp" id="afE" type="email" value="${v("email")}" placeholder="name@company.co.uk"></label>
      <label class="fld"><span>Mobile</span><input class="inp" id="afP" inputmode="tel" value="${v("phone")}"></label>
      <label class="fld"><span>Town</span><input class="inp" id="afT" value="${v("town")}"></label>
      <label class="fld"><span>Price tier</span><select class="inp" id="afR">${[["Standard", "0%"], ["Silver", "12%"], ["Gold", "20%"]].map(([t, d]) => `<option value="${t}" ${(a ? a.tier : "Standard") === t ? "selected" : ""}>${t} (${d} off list)</option>`).join("")}</select></label>
    </div>
    <div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="afX">Cancel</button><button class="btn pri" type="button" id="afS">${a ? "Save" : "Add installer"}</button></div>`);
  $("#afX").onclick = closeModal;
  $("#afS").onclick = async () => {
    const body = { name: $("#afN").value, contact: $("#afC").value, email: $("#afE").value, phone: $("#afP").value, town: $("#afT").value, tier: $("#afR").value };
    try { const r = await api(a ? `/api/accounts/${encodeURIComponent(a.code)}/details` : "/api/accounts", body); closeModal(); toast(a ? "Details saved" : "Installer added"); S.accounts = await api("/api/accounts"); done && done(r.code); }
    catch (e) { toast(e.message); }
  };
}

/* New quote: snap a drawing / survey sheet / PDF → items in the quote (AI reads it with the fitter's drawing rules) */
function shrinkImage(file, max) {
  return new Promise((ok, bad) => {
    if (file.type === "application/pdf") { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = bad; fr.readAsDataURL(file); return; }
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", .85)); };
    img.onerror = () => bad(new Error("Couldn't open that photo")); img.src = url;
  });
}
async function snapDrawing(file) {
  if (!file) return;
  modal(`<div style="text-align:center;padding:10px 0"><div class="spin" style="margin:0 auto 12px"></div><h3 style="margin:0 0 4px">Reading your drawing…</h3><p class="muted" style="margin:0">Sizes, splits, openers and notes. About 10–20 seconds.</p></div>`);
  try {
    const data = await shrinkImage(file, 2200);
    const r = await api("/api/quotes/read", { file: data });
    r.items.forEach(it => B.basket.push(it));
    if (!B.job && r.jobRef) { B.job = r.jobRef; const j = $("#bJob"); if (j) j.value = r.jobRef; }
    renderBasket(); renderPreview();
    modal(`<h3>${r.items.length ? `Added ${plural(r.items.length, "item")} to the quote` : "Nothing added"}</h3>
      ${r.items.length ? `<div class="snaplist">${r.items.map((it, i) => `<div class="bi"><div class="th">${NLDraw.item(it, S.cat, 60, 46, { mini: true })}</div><div class="tx"><b>${esc(it.location || "Item " + (i + 1))}${it.qty > 1 ? " ×" + it.qty : ""}</b><span>${it.w}×${it.h}mm${it.notes ? " · " + esc(it.notes) : ""}</span></div></div>`).join("")}</div>` : ""}
      ${r.flags.length ? `<div class="snapwarn"><b>Please check</b><ul>${r.flags.map(f => `<li>${esc(f)}</li>`).join("")}</ul></div>` : r.items.length ? `<p class="muted">Everything read clearly. Give it a quick look before you save.</p>` : ""}
      ${r.skipped.length ? `<div class="snapwarn bad"><b>Couldn't add</b><ul>${r.skipped.map(f => `<li>${esc(f)}</li>`).join("")}</ul></div>` : ""}
      ${r.note ? `<p class="muted" style="margin:6px 0 0">${esc(r.note)}</p>` : ""}
      <div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" id="snOk">Check the items</button>${r.items.length ? `<button class="btn acc" type="button" id="snSave">Save &amp; price it</button>` : ""}</div>`);
    $("#snOk").onclick = closeModal;
    if ($("#snSave")) $("#snSave").onclick = () => { closeModal(); saveQuote(); };
  } catch (e) { modal(`<h3>Couldn't read that one</h3><p>${esc(e.message)}</p><div class="btns" style="justify-content:flex-end"><button class="btn" type="button" id="snX">OK</button></div>`); $("#snX").onclick = closeModal; }
}

/* ============================================================================
   CUSTOMER QUOTE (Jeffrey James → homeowner). Paul's own prices. His cost
   (Direct Trade + CCG) shows on screen only, never on the customer's PDF.
   ========================================================================== */
async function pageCustQuote(ref) {
  const [x, q] = await Promise.all([api(`/api/custquote/${encodeURIComponent(ref)}`), api(`/api/quotes/${encodeURIComponent(ref)}`)]);
  const st = { customer: { ...x.customer }, prices: x.items.map(i => i.price == null ? "" : String(i.price)), fromList: x.items.map(i => !!i.fromList), services: x.items.map(i => i.service),
    xo: x.items.map(i => Object.fromEntries(i.xo.map(o => [o.key, { show: o.show, price: o.custom ? String(o.price) : "" }]))),
    extras: (x.extras || []).map(e => ({ desc: e.desc || "", price: e.price == null ? "" : String(e.price) })), vat: x.vat, notes: x.notes || "", markup: x.markup, terms: { ...x.terms }, validDays: x.validDays || 45 };
  let dirty = false;
  const n = v => { const k = parseFloat(String(v).replace(/[£,\s]/g, "")); return isFinite(k) && k >= 0 ? k : 0; };
  const tot = () => { const sum = st.prices.reduce((a, v) => a + n(v), 0) + st.extras.reduce((a, e) => a + n(e.price), 0); return st.vat === "add" ? { sub: sum, vat: sum * .2, total: sum * 1.2 } : st.vat === "none" ? { sub: sum, vat: 0, total: sum } : { sub: sum / 1.2, vat: sum - sum / 1.2, total: sum }; };
  const cost = x.items.reduce((a, i) => a + i.cost, 0);
  const xoDefault = (i, o) => { const p = n(st.prices[i]); const f = p && x.items[i].cost ? p / x.items[i].cost : 1 + (+st.markup || 0) / 100; return Math.round(o.cost * f); };
  function paintTotals() {
    const t = tot(), missing = st.prices.filter(v => String(v).trim() === "").length, net = st.vat === "inc" ? t.sub : t.sub, profit = net - cost;
    $("#cqTot").innerHTML = `${st.vat !== "none" ? `<div class="row"><span>Net price</span><span>${gbp(t.sub)}</span></div><div class="row"><span>VAT 20%</span><span>${gbp(t.vat)}</span></div>` : ""}
      <div class="row grand"><b>Total price</b><b>${gbp(t.total)}</b></div>
      <div class="row" style="margin-top:6px"><span class="muted">Your cost</span><span class="muted">${gbp(cost)}</span></div>
      <div class="row"><b>Your margin</b><b style="color:${profit >= 0 ? "var(--ok)" : "var(--bad)"}">${gbp(profit)}${net ? ` (${Math.round(profit / net * 100)}%)` : ""}</b></div>
      ${missing ? `<p class="cqwarn">${missing === 1 ? "1 item has" : missing + " items have"} no price yet.</p>` : ""}`;
    x.items.forEach((it, i) => it.xo.forEach(o => { const el = main.querySelector(`[data-xp="${i}:${o.key}"]`); if (el) el.placeholder = String(xoDefault(i, o)); }));
  }
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow"><a href="#/quotes">Quotes</a> · <a href="#/quote/${encodeURIComponent(x.ref)}">Costs ${esc(x.ref)}</a>${x.lead ? ` · <a href="#/leads/${esc(x.lead.ref)}">${esc(x.lead.name)}</a>` : ""}</div>
    <h1>Customer quote</h1><p>${S.cat.trade && S.cat.trade.key === "roofing" ? "Prices come from your price list. Change any of them here. The customer sees a summary page, then a page per area with the drawing and the scope of work." : "Put your price on each item. The customer sees your prices only: a summary page then a technical page per item."}</p></div>
    <div class="btns"><button class="btn" type="button" id="cqPdf">View PDF</button><button class="btn" type="button" id="cqDl">Download PDF</button><button class="btn acc" type="button" id="cqSend">Save &amp; send</button></div></div>
  ${x.demo ? `<div class="banner" style="margin-bottom:12px">Some lines on this quote use <b>demo prices</b>. Set your own in Price list before you send real quotes.</div>` : ""}
  <div class="grid cqgrid">
    <div>
      <section class="card"><h2>Quotation for</h2><div class="pad cqf">
        <label>Name<input id="cqN" value="${esc(st.customer.name)}" autocomplete="off"></label>
        <label>Mobile<input id="cqP" inputmode="tel" value="${esc(st.customer.phone)}"></label>
        <label class="wide">Address<input id="cqA" value="${esc(st.customer.address)}"></label>
        <label class="wide">Site address (if different)<input id="cqSA" value="${esc(st.customer.siteAddress || "")}"></label>
        <label class="wide">Email<input id="cqE" type="email" value="${esc(st.customer.email)}"></label></div></section>
      <section class="card" style="margin-top:14px"><h2>Items <span class="muted" style="font:500 13px var(--body)">your price for each line (all of the quantity), ex VAT</span></h2>
        <div class="pad" style="padding-bottom:0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="muted" style="font-size:13.5px">Fill empty prices at</span><span class="pfx" style="width:90px"><input id="cqMk" inputmode="decimal" value="${esc(st.markup)}"><i style="left:auto;right:8px">%</i></span><span class="muted" style="font-size:13.5px">on top of cost</span><button class="btn sm" type="button" id="cqFill">Fill</button></div>
        <div style="margin-top:10px">${x.items.map((it, i) => `<div class="qitem cqitem"><div class="drw">${NLDraw.item(q.items[i], S.cat, 128, 110)}</div><div>
          <b>${i + 1}. ${esc(it.location || "Item " + (i + 1))}${it.qty > 1 ? " ×" + it.qty : ""}</b>${it.demo ? '<span class="demotag">DEMO PRICE</span>' : ""}
          <p class="muted" style="margin:2px 0 8px;font-size:13.5px">${esc(it.description)}</p>
          <select class="inp" data-sv="${i}" style="width:auto;margin-bottom:8px">${x.services.map(sv => `<option ${sv === st.services[i] ? "selected" : ""}>${esc(sv)}</option>`).join("")}</select>
          <div class="cqcost"><span>Your cost</span><b>${gbp(it.cost)} + VAT</b><small>${gbp(it.costIncVat)} inc VAT</small></div>
          <label class="cqprice">Your price to the customer (ex VAT)${it.fromList ? ' <span class="muted" style="font-weight:500">from your price list</span>' : ""}<span class="pfx"><i>£</i><input data-p="${i}" inputmode="decimal" placeholder="Enter your price" value="${esc(st.prices[i])}"></span></label>
          ${it.xo.length ? `<div class="ofsec" style="margin-top:10px">Extra over options on the quote</div>${it.xo.map(o => `<div class="cqex" style="grid-template-columns:auto 1fr 120px"><input type="checkbox" data-xs="${i}:${o.key}" ${st.xo[i][o.key].show ? "checked" : ""} aria-label="Show on quote"><span style="font-size:13.5px">${esc(o.label)} <span class="muted">(costs you +${gbp(o.cost)}${o.demo ? ", demo" : ""})</span></span><span class="pfx"><i>£</i><input data-xp="${i}:${o.key}" inputmode="decimal" value="${esc(st.xo[i][o.key].price)}"></span></div>`).join("")}` : ""}
        </div></div>`).join("")}</div>
      </section>
      <section class="card" style="margin-top:14px"><h2>Extra lines <span class="muted" style="font:500 13px var(--body)">making good, skip, scaffolding, anything else</span></h2><div class="pad"><div id="cqEx"></div>
        <button class="btn sm" type="button" id="cqAdd">+ Add a line</button></div></section>
    </div>
    <div>
      <section class="card cqside"><h2>Totals</h2><div class="pad">
        <label>VAT<select id="cqV"><option value="add" ${st.vat === "add" ? "selected" : ""}>Prices are ex VAT, add 20%</option><option value="inc" ${st.vat === "inc" ? "selected" : ""}>Prices include VAT</option><option value="none" ${st.vat === "none" ? "selected" : ""}>No VAT</option></select></label>
        <div class="totals" id="cqTot"></div>
        <div class="ofsec" style="margin-top:10px">Terms (bottom right of the quote)</div>
        <label>Lead time<input id="cqTL" value="${esc(st.terms.leadTime || "")}"></label>
        <label>Guarantee<input id="cqTG" value="${esc(st.terms.guarantee || "")}"></label>
        <label>Payment terms<input id="cqTP" value="${esc(st.terms.payment || "")}"></label>
        <label>Product guarantee<input id="cqTX" value="${esc(st.terms.product || "")}"></label>
        <label>Notes for the customer<textarea id="cqNo" rows="3" placeholder="Anything else for this customer">${esc(st.notes)}</textarea></label>
        <button class="btn pri" type="button" id="cqSave" style="width:100%">Save</button>
        <p class="muted" style="font-size:13px;margin:8px 0 0">${x.sentAt ? "Last sent " + ago(x.sentAt) + "." : "Not sent yet."} Change the default terms in Settings → Company.</p>
      </div></section>
    </div>
  </div>`;
  const exBox = $("#cqEx");
  function paintExtras() {
    exBox.innerHTML = st.extras.map((e, k) => `<div class="cqex"><input data-ed="${k}" placeholder="e.g. Make good plaster to reveals" value="${esc(e.desc)}"><span class="pfx"><i>£</i><input data-ep="${k}" inputmode="decimal" placeholder="Price" value="${esc(e.price)}"></span><button class="btn sm" type="button" data-er="${k}" aria-label="Remove line">✕</button></div>`).join("") || `<p class="muted" style="margin:0 0 8px">No extra lines.</p>`;
    exBox.querySelectorAll("[data-ed]").forEach(i => i.oninput = () => { st.extras[+i.dataset.ed].desc = i.value; dirty = true; });
    exBox.querySelectorAll("[data-ep]").forEach(i => i.oninput = () => { st.extras[+i.dataset.ep].price = i.value; dirty = true; paintTotals(); });
    exBox.querySelectorAll("[data-er]").forEach(b => b.onclick = () => { st.extras.splice(+b.dataset.er, 1); dirty = true; paintExtras(); paintTotals(); });
  }
  paintExtras(); paintTotals();
  $("#cqAdd").onclick = () => { st.extras.push({ desc: "", price: "" }); paintExtras(); exBox.querySelector(`[data-ed="${st.extras.length - 1}"]`).focus(); };
  main.querySelectorAll("[data-p]").forEach(i => i.oninput = () => { st.prices[+i.dataset.p] = i.value; dirty = true; paintTotals(); });
  main.querySelectorAll("[data-sv]").forEach(i => i.onchange = () => { st.services[+i.dataset.sv] = i.value; dirty = true; });
  main.querySelectorAll("[data-xs]").forEach(i => i.onchange = () => { const [a, k] = i.dataset.xs.split(":"); st.xo[+a][k].show = i.checked; dirty = true; });
  main.querySelectorAll("[data-xp]").forEach(i => i.oninput = () => { const [a, k] = i.dataset.xp.split(":"); st.xo[+a][k].price = i.value; dirty = true; });
  $("#cqMk").oninput = e => { st.markup = n(e.target.value); dirty = true; paintTotals(); };
  $("#cqFill").onclick = () => { x.items.forEach((it, i) => { if (String(st.prices[i]).trim() === "") { st.prices[i] = String(Math.round(it.cost * (1 + (+st.markup || 0) / 100))); main.querySelector(`[data-p="${i}"]`).value = st.prices[i]; } }); dirty = true; paintTotals(); };
  [["cqN", "name"], ["cqP", "phone"], ["cqA", "address"], ["cqSA", "siteAddress"], ["cqE", "email"]].forEach(([id, k]) => $("#" + id).oninput = e => { st.customer[k] = e.target.value; dirty = true; });
  [["cqTL", "leadTime"], ["cqTG", "guarantee"], ["cqTP", "payment"], ["cqTX", "product"]].forEach(([id, k]) => $("#" + id).oninput = e => { st.terms[k] = e.target.value; dirty = true; });
  $("#cqV").onchange = e => { st.vat = e.target.value; dirty = true; paintTotals(); };
  $("#cqNo").oninput = e => { st.notes = e.target.value; dirty = true; };
  const save = async () => { const r = await api(`/api/custquote/${encodeURIComponent(x.ref)}`, st); dirty = false; return r; };
  $("#cqSave").onclick = async () => { await save(); toast("Customer quote saved"); };
  const pdfUrl = dl => `/api/custquote/${encodeURIComponent(x.ref)}/pdf?${dl ? "dl=1&" : ""}t=${Date.now()}`;
  $("#cqPdf").onclick = async () => { const w = window.open("", "_blank"); await save(); if (w) w.location = pdfUrl(false); else location.href = pdfUrl(false); };
  $("#cqDl").onclick = async () => { await save(); location.href = pdfUrl(true); };
  $("#cqSend").onclick = async () => {
    const r = await save();
    if (!r.priced && !confirm("Some items don't have a price yet. Send anyway?")) return;
    const t = await api(`/api/custquote/${encodeURIComponent(x.ref)}/share`);
    const wa = String(t.phone || "").replace(/\D/g, "").replace(/^0/, "44");
    modal(`<h3>Send to ${esc(st.customer.name || "your customer")}</h3><p class="muted" style="margin:0 0 8px">${gbp(r.totals.total)}${r.totals.mode === "add" ? " inc VAT" : ""} · the PDF is attached to the email</p>
      <div class="emailprev"><b>${esc(t.subject)}</b><pre>${esc(t.body)}</pre></div>
      <div class="btns" style="justify-content:flex-end;margin-top:10px;flex-wrap:wrap">
        <a class="btn" href="${esc(pdfUrl(false))}" target="_blank" rel="noopener">View PDF</a><button class="btn" type="button" id="cqCopy">Copy link</button>
        ${wa ? `<a class="btn wa" id="cqWa" href="https://wa.me/${wa}?text=${encodeURIComponent(t.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        <button class="btn pri" type="button" id="cqMail" ${t.to ? "" : "disabled"}>Email${t.to ? " " + esc(t.to) : " (add their email)"}</button></div>`);
    $("#cqCopy").onclick = () => copy(t.link);
    if ($("#cqWa")) $("#cqWa").addEventListener("click", () => api(`/api/custquote/${encodeURIComponent(x.ref)}/send`, { how: "whatsapp" }).then(() => { closeModal(); toast("Quote sent by WhatsApp"); }));
    $("#cqMail").onclick = async () => {
      const b = $("#cqMail"); b.disabled = true; b.textContent = "Sending…";
      const s = await api(`/api/custquote/${encodeURIComponent(x.ref)}/send`, { how: "email" });
      if (s.sent) { closeModal(); toast("Quote emailed with the PDF attached"); }
      else { b.disabled = false; b.textContent = "Email"; toast(s.reason || "The email didn't go"); }
    };
  };
  window.onbeforeunload = () => dirty ? "unsaved" : undefined;
  window.addEventListener("hashchange", () => { window.onbeforeunload = null; }, { once: true });
}

/* ============================================================================
   ORDERS
   ========================================================================== */
const OST = ["confirmed", "in_production", "dispatched", "delivered"];
const OLABEL = { confirmed: "Confirmed", in_production: "In production", dispatched: "Out for delivery", delivered: "Delivered" };
async function pageOrders() {
  const sup = S.view === "supplier";
  const [os, checks] = await Promise.all([api("/api/orders" + (sup ? "" : `?account=${S.account}`)), sup ? api("/api/checks") : []]);
  const CK = Object.fromEntries(checks.map(c => [c.ref, c]));
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${sup ? "Orders" : esc(acctName(S.account))}</div><h1>${sup ? "Orders in progress" : "My orders"}</h1><p>${sup ? "Move an order on as it goes through production. The WhatsApp assistant reads these statuses." : "Track every order from confirmation to delivery."}</p></div></div>
  <div class="card tablewrap"><table><thead><tr><th>Order</th>${sup ? "<th>Account</th>" : ""}<th>Job</th><th class="r">Total</th><th>Progress</th><th>Delivery</th>${sup ? "<th>Check</th><th></th>" : ""}</tr></thead><tbody>
  ${os.map(o => { const i = OST.indexOf(o.status); return `<tr><td class="num"><a href="#/quote/${o.quote_ref}">${o.ref}</a></td>${sup ? `<td>${esc(o.account.name)}</td>` : ""}<td>${esc(o.job_ref)}</td><td class="r num">${gbp(o.total)}</td>
    <td><div style="display:flex;align-items:center;gap:4px" title="${OLABEL[o.status]}">${OST.map((_, j) => `<i style="width:18px;height:6px;border-radius:3px;background:${j <= i ? "var(--brand-2)" : "#dbe2e6"}"></i>`).join("")}<span style="margin-left:6px">${pill(o.status)}</span></div></td>
    <td class="muted">${fmtDate(o.delivery_date)}</td>${sup ? `<td><a href="#/quote/${o.quote_ref}">${checkPill(CK[o.ref])}</a></td><td>${i < 3 ? `<button class="btn sm" data-o="${o.ref}" data-next="${OST[i + 1]}" type="button">Mark ${OLABEL[OST[i + 1]].toLowerCase()}</button>` : ""}</td>` : ""}</tr>`; }).join("") || `<tr><td colspan="7" class="empty">No orders yet.</td></tr>`}
  </tbody></table></div>`;
  main.querySelectorAll("[data-o]").forEach(b => b.onclick = async () => { await api(`/api/orders/${b.dataset.o}/status`, { status: b.dataset.next }); toast(`${b.dataset.o}: ${OLABEL[b.dataset.next]}`); pageOrders(); });
}
async function pageMyQuotes() {
  const qs = await api(`/api/quotes?account=${S.account}`);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>Quotes</h1><p>Open a quote to see your costs, or go straight to the customer quote to set your prices and send it.</p></div><a class="btn pri" href="#/quote/new">${icon("plus", 16)} New quote</a></div>
  <div class="card tablewrap"><table><thead><tr><th>Ref</th><th>Job</th><th>Items</th><th>Status</th><th class="r">Total inc. VAT</th><th>Updated</th><th></th></tr></thead><tbody>
  ${qs.map(q => `<tr class="click" data-ref="${q.ref}"><td class="num">${q.ref}</td><td>${esc(q.job_ref)}</td><td>${q.items}</td><td>${pill(q.status)}</td><td class="r num">${gbp(q.total)}</td><td class="muted">${ago(q.last_activity)}</td><td><a class="btn sm pri" href="#/cq/${encodeURIComponent(q.ref)}" onclick="event.stopPropagation()">Customer quote</a></td></tr>`).join("") || '<tr><td colspan="6" class="empty">No quotes yet. Start one with New quote.</td></tr>'}
  </tbody></table></div>`;
  main.querySelectorAll("tr[data-ref]").forEach(r => r.onclick = () => (location.hash = `#/quote/${r.dataset.ref}`));
}

/* ============================================================================
   QUOTE BUILDER
   ========================================================================== */
const TYPES = [["window", "Window"], ["sash", "Sliding sash"], ["composite", "Palladio door"], ["backdoor", "Back door"], ["french", "French doors"], ["sliding", "Sliding doors"], ["bifold", "Bi-folds"], ["custom", "Other product"]];
const STEPS = { window: ["system", "layout", "sizes", "openers", "colour", "glass"], sash: ["sizes", "colour", "glass"], composite: ["style", "sizes", "doorcolour", "hardware"], backdoor: ["bdstyle", "sizes", "colour", "glass"],
  french: ["sizes", "colour", "glass"], sliding: ["sizes", "colour", "glass"], bifold: ["range", "sizes", "colour", "glass"], custom: ["product", "sizes"] };
const STEP_LABEL = { system: "System", layout: "Design", sizes: "Sizes", openers: "Openers", colour: "Colour", glass: "Glass", style: "Style", doorcolour: "Colour", hardware: "Hardware & extras", bdstyle: "Style", range: "Range", product: "Product" };
function newDraft(type) {
  const sp = S.cat.standardSpec || {}, P = S.cat.products[type] || {};
  const base = { type, location: "", qty: 1 };
  if (type === "window") return { ...base, system: sp.system || "rustique", config: null, w: "", h: "", openers: [], colour: sp.colour || "white", glass: sp.glass || "toughLam", pattern: "clear", bars: false };
  if (type === "composite") return { ...base, w: 920, h: 2050, style: "glazed", doorColour: "anthWhite", hardware: "chrome", threshold: "pvc", extras: [] };
  if (type === "custom") { const cp = (S.cat.customProducts || [])[0]; return { ...base, product: cp ? cp.key : "", w: "", h: "", glass: "toughLam" }; }
  const dims = { sash: [900, 1500], backdoor: [900, 2050], french: [1350, 2100], sliding: [2400, 2100], bifold: [3000, 2100] }[type] || [1000, 1000];
  return { ...base, w: dims[0], h: dims[1], colour: sp.colour || "white", glass: P.glass || "toughLam", pattern: "clear", panels: type === "sliding" ? 2 : 0, style: type === "backdoor" ? "half" : undefined, range: type === "bifold" ? "origin" : undefined, bars: false };
}
const B = { type: "window", step: 0, draft: null, basket: [], job: "", account: null, lead: null, cost: null, costT: null };
/** The window's panes: its own drawn design, or the standard one picked. */
const CFG = () => { const d = B.draft; if (Array.isArray(d.panes) && d.panes.length) return { id: "custom", name: "Your own design", panes: d.panes }; return S.cat.configs.find(c => c.id === d.config); };
const isTop = (cfg, i) => { const p = cfg.panes[i]; return p[1] < 0.001 && p[3] < 0.45 && cfg.panes.some(q => q[1] > 0.001 && Math.abs(q[0] - p[0]) < 0.001); };
const allowedOps = (cfg, i) => isTop(cfg, i) ? ["fixed", "th"] : ["fixed", "shl", "shr", "th", "tt"];
const gridLimit = () => null;
const sizeOk = d => { if (d.type === "custom") { const cp = (S.cat.customProducts || []).find(p => p.key === d.product); return !!cp && (cp.rule === "each" || (+d.w > 0 && +d.h > 0)); } const P = S.cat.products[d.type]; return +d.w >= P.minW && +d.w <= P.maxW && +d.h >= P.minH && +d.h <= P.maxH; };
const autoPanels = d => Math.max(2, Math.ceil((+d.w || 0) / S.cat.products.bifold.panelWidth));
function canNext() { const k = STEPS[B.type][B.step]; if (k === "layout") return !!(B.draft.config || B.draft.panes); if (k === "sizes") return sizeOk(B.draft); if (k === "product") return !!B.draft.product; return true; }
function maxStep() { const st = STEPS[B.type]; for (let i = 0; i < st.length; i++) { if (st[i] === "layout" && !(B.draft.config || B.draft.panes)) return i; if (st[i] === "sizes" && !sizeOk(B.draft)) return i; if (st[i] === "product" && !B.draft.product) return i; } return st.length - 1; }
const glassLabel = g => S.cat.glass[g].label.split(" (")[0];
function opsText(d) { const ops = (d.openers || []).filter(o => o !== "fixed"); if (!ops.length) return "all fixed"; const t = {}; ops.forEach(o => { const k = o === "th" ? "top opener" : o === "tt" ? "tilt & turn" : "side opener"; t[k] = (t[k] || 0) + 1; }); return Object.entries(t).map(([k, n]) => plural(n, k)).join(", "); }
function describeDraft(d) {
  const col = () => S.cat.colours[d.colour].label, gl = () => `${glassLabel(d.glass)}${d.pattern && d.pattern !== "clear" ? " " + S.cat.patterns[d.pattern].label.toLowerCase() : ""}`;
  if (d.type === "window") { const c = Array.isArray(d.panes) ? null : S.cat.configs.find(x => x.id === d.config); return `${S.cat.systems[d.system].short} · ${c ? c.name : plural((d.panes || []).length, "pane") + " own design"} · ${d.w}×${d.h} · ${opsText(d)} · ${col()} · ${gl()}${d.bars ? " · Georgian bars" : ""}`; }
  if (d.type === "composite") return `Palladio ${S.cat.doorStyles[d.style].label} · ${d.w}×${d.h} · ${S.cat.doorColours[d.doorColour].label} · ${S.cat.hardware[d.hardware].label}${(d.extras || []).length ? " · " + d.extras.map(k => S.cat.doorExtras[k].label).join(", ") : ""}`;
  if (d.type === "custom") { const cp = (S.cat.customProducts || []).find(p => p.key === d.product); return `${cp ? cp.label : "Product"}${d.w ? " · " + d.w + "×" + d.h : ""}`; }
  const n = { sash: "Sliding sash", french: "French doors", backdoor: `Back door, ${(S.cat.backdoorStyles[d.style] || {}).label || ""}`, sliding: `Sliding doors, ${d.panels || 2} panels`, bifold: `${S.cat.bifoldRanges[d.range || "origin"].label}, ${d.panels || autoPanels(d)} sashes` }[d.type];
  return `${n} · ${d.w}×${d.h} · ${col()} · ${gl()}`;
}

function pageBuilder() {
  B.account = "FIRM";
  if (!B.draft) B.draft = newDraft(B.type);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Quote builder</div><h1>New quote</h1><p>Build each window and door. You'll see your cost as you go (${esc(S.cat.supplier.short)} frame + ${esc(S.cat.glassSupplier.short)} glass), then set your prices on the customer quote.</p></div>
    <div class="btns"><label class="btn snapbtn">📷 Snap a drawing<input type="file" id="bSnap" accept="image/*,application/pdf" hidden></label></div></div>
  ${B.lead ? `<div class="banner leadban">Quoting for <b>${esc(B.lead.name)}</b>${B.lead.address ? " · " + esc(B.lead.address) : ""}. The saved quote links to their record. <a href="#/leads/${B.lead.ref}">Back to customer</a> <button type="button" class="btn sm" id="bUnlink">Not for this customer</button></div>` : ""}
  <div class="builder">
    <section class="card wiz">
      <div class="types" role="group" aria-label="Product">${TYPES.map(([k, l]) => `<button type="button" data-type="${k}" aria-pressed="${B.type === k}">${NLDraw.item({ ...newDraft(k), config: "2", openers: ["shl", "fixed"], w: k === "window" ? 1200 : newDraft(k).w || 1000, h: k === "window" ? 1000 : newDraft(k).h || 1000, label: "" }, S.cat, 46, 38, { mini: true })}${l}</button>`).join("")}</div>
      <div class="steps" id="bSteps"></div><div class="sbody" id="bBody"></div>
      <div class="wfoot"><button class="btn" type="button" id="bBack">← Back</button><button class="btn pri" type="button" id="bNext">Next →</button></div>
    </section>
    <div class="grid" style="align-content:start">
      <section class="card preview"><h2><span id="pvT">Item</span><span class="muted" id="pvS" style="font:500 13px var(--body)"></span></h2><div class="pv" id="pv"></div><div class="chips" id="pvC"></div><div class="costbox" id="pvCost"></div></section>
      <section class="card basket"><h2>Quote <span class="muted" id="bCount" style="font:500 13px var(--body)"></span></h2>
        <div class="pad" style="padding-bottom:6px"><div class="fields">
          <label class="fld" style="grid-column:1/-1"><span>Job reference</span><input type="text" id="bJob" placeholder="e.g. Smith, 12 Marine Road" value="${esc(B.job)}"></label></div></div>
        <div id="bList"></div>
        <div class="wfoot"><span class="muted" style="font-size:13px;align-self:center" id="bTotal"></span><button class="btn acc" type="button" id="bSave">Save quote</button></div></section>
    </div>
  </div>`;
  main.querySelectorAll("[data-type]").forEach(b => b.onclick = () => { B.type = b.dataset.type; B.draft = newDraft(B.type); B.step = 0; main.querySelectorAll("[data-type]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); renderB(); });
  $("#bBack").onclick = () => { if (B.step > 0) { B.step--; renderB(); } };
  $("#bNext").onclick = () => { if (!canNext()) return; if (B.step === STEPS[B.type].length - 1) addItem(); else { B.step++; renderB(); } };
  $("#bJob").oninput = e => (B.job = e.target.value);
  $("#bSave").onclick = saveQuote;
  $("#bSnap").onchange = e => { const f = e.target.files[0]; e.target.value = ""; snapDrawing(f); };
  if ($("#bUnlink")) $("#bUnlink").onclick = () => { B.lead = null; B.job = ""; pageBuilder(); };
  $("#bSteps").onclick = e => { const s = e.target.closest("[data-step]"); if (s && !s.disabled) { B.step = +s.dataset.step; renderB(); } };
  $("#bBody").addEventListener("click", bodyClick);
  $("#bBody").addEventListener("input", bodyInput);
  $("#bBody").addEventListener("change", e => { if (e.target.dataset.psel !== undefined) { B.draft.openers[+e.target.dataset.psel] = e.target.value; renderBody(); renderPreview(); } if (e.target.id === "inProd") { B.draft.product = e.target.value; renderB(); } });
  $("#pv").addEventListener("click", e => { const p = e.target.closest("[data-pane]"); if (p && STEPS[B.type][B.step] === "openers") cyclePane(+p.dataset.pane); });
  renderB(); renderBasket();
}
function renderB() { renderSteps(); renderBody(); renderPreview(); renderFoot(); }
function renderSteps() {
  const st = STEPS[B.type], m = maxStep();
  $("#bSteps").innerHTML = st.map((k, i) => `<button type="button" class="stp ${i === B.step ? "on" : i < B.step ? "done" : ""}" data-step="${i}" ${i > m ? "disabled" : ""}><i>${i < B.step ? "✓" : i + 1}</i>${STEP_LABEL[k]}</button>`).join("");
}
function renderFoot() {
  const last = B.step === STEPS[B.type].length - 1;
  $("#bBack").disabled = B.step === 0;
  const n = $("#bNext"); n.textContent = last ? "Add to quote ＋" : "Next →"; n.className = "btn " + (last ? "acc" : "pri"); n.disabled = !canNext();
}
function opt(attr, val, on, inner, cls = "") { return `<button type="button" class="opt ${cls}" ${attr}="${val}" aria-pressed="${on}">${inner}</button>`; }
const demoTag = x => x && x.demo ? '<span class="demotag">DEMO PRICE</span>' : "";
function specBox() {
  const sp = S.cat.standardSpec || {};
  return `<div class="specbox"><b>Standard spec on every window</b><ul>${["frame", "bead", "locking", "vents", "hinges", "cill", "handles"].filter(k => sp[k]).map(k => `<li>${esc(sp[k])}</li>`).join("")}</ul><span class="muted">Change the defaults in Products &amp; prices.</span></div>`;
}
function colourOpts(d) {
  const groups = [["white", "White"], ["out", "Colour outside, white inside"], ["both", "Colour in and out"]];
  return groups.map(([g, t]) => `<div class="ofsec">${t}</div><div class="opts c2">${Object.entries(S.cat.colours).filter(([, c]) => c.group === g).map(([key, c]) => opt("data-col", key, d.colour === key, `<span class="sw" style="background:linear-gradient(135deg,${c.out} 50%,${c.in} 50%)"></span><span><b>${c.label}</b><em class="${c.standard ? "stock" : ""}">${c.standard ? "● Most popular" : ""}</em></span>`)).join("")}</div>`).join("");
}
function renderBody() {
  const d = B.draft, k = STEPS[B.type][B.step], cat = S.cat, P = cat.products[d.type] || {};
  let h = "";
  if (k === "system") h = `<h2>Window system</h2><p class="hint">Rustique is the standard. Residence 7 and 9 for the flush, timber look.</p><div class="opts">${Object.entries(cat.systems).map(([s, v]) => opt("data-sys", s, d.system === s, `<span class="code">${esc(v.short)}</span><span><b>${esc(v.label)}</b>${demoTag(v)}</span>`)).join("")}</div>${specBox()}`;
  if (k === "layout") h = `<h2>Choose a design</h2><p class="hint">Pick one of the standard designs. On the openers step you can split any pane to draw your own.</p><div class="opts c3">${cat.configs.map(c => opt("data-cfg", c.id, !d.panes && d.config === c.id, NLDraw.window({ config: c.id, w: c.thumb[0], h: c.thumb[1], colour: "white", openers: [] }, cat, 90, 60, { mini: true }) + `<span>${c.name}</span>`, "v")).join("")}
    ${opt("data-cfg", "own", !!d.panes, NLDraw.window({ panes: [[0, 0, 1, 1]], w: 1000, h: 1000, colour: "white", openers: [] }, cat, 90, 60, { mini: true }) + "<span>Draw your own</span>", "v")}</div>`;
  if (k === "sizes") {
    const lim = d.type === "custom" ? "" : `${P.minW}–${P.maxW}`, limH = d.type === "custom" ? "" : `${P.minH}–${P.maxH}`;
    h = `<h2>Sizes</h2><p class="hint">Overall frame size in mm.${d.type === "window" ? " Rough sizes are fine for a part quote; the survey replaces them." : ""}</p>
    <div class="fields"><label class="fld"><span>Width (mm)</span><input type="text" inputmode="numeric" id="inW" value="${esc(d.w)}"><em>${lim}</em></label><label class="fld"><span>Height (mm)</span><input type="text" inputmode="numeric" id="inH" value="${esc(d.h)}"><em>${limH}</em></label></div>
    <label class="fld"><span>Location / room</span><input type="text" id="inLoc" placeholder="${d.type === "window" ? "e.g. Kitchen" : "e.g. Front door"}" value="${esc(d.location)}"></label>
    ${d.type === "bifold" ? `<div class="fld"><span>Sashes</span><div class="seg" id="panSeg">${[0, 2, 3, 4, 5, 6, 7].map(n => `<button type="button" data-pan="${n}" aria-pressed="${(d.panels || 0) === n}">${n ? n : "Auto (" + autoPanels(d) + ")"}</button>`).join("")}</div></div>` : ""}
    ${d.type === "sliding" ? `<div class="fld"><span>Panels</span><div class="seg">${[2, 3, 4].map(n => `<button type="button" data-pan="${n}" aria-pressed="${(d.panels || 2) === n}">${n}</button>`).join("")}</div></div>` : ""}
    <div class="fld"><span>Quantity</span><div class="qty"><button type="button" data-q="-1" aria-label="Fewer">−</button><b id="qtyV">${d.qty}</b><button type="button" data-q="1" aria-label="More">+</button></div></div><div id="sizeMsg"></div>`;
  }
  if (k === "openers") {
    const cfg = CFG(), n = d.openers.filter(o => o !== "fixed").length, sel = B.selPane != null && B.selPane < cfg.panes.length ? B.selPane : 0;
    h = `<h2>Openers and design</h2><p class="hint"><b>Tap a pane on the drawing</b> to change it: Fixed → Side hung left → Side hung right → Top hung → Tilt &amp; turn. To make your own design, pick a pane and split it.</p>
    <p style="margin:0 0 8px;font-weight:700;color:var(--brand-2)">${n ? plural(n, "opener") : "All panes fixed"} · ${plural(cfg.panes.length, "pane")}</p>
    <div class="designbar"><select class="inp" id="selPane" style="width:auto">${cfg.panes.map((p, i) => `<option value="${i}" ${i === sel ? "selected" : ""}>Pane ${i + 1}</option>`).join("")}</select>
      <button type="button" class="btn sm" data-split="v">Split side by side</button><button type="button" class="btn sm" data-split="h">Add a top light</button><button type="button" class="btn sm" data-split="h2">Split top / bottom</button>
      <button type="button" class="btn sm" data-merge="1" ${cfg.panes.length < 2 ? "disabled" : ""}>Join with next</button><button type="button" class="btn sm" data-reset="1">Start again</button></div>
    <div class="opts">${cfg.panes.map((p, i) => `<div class="opt" style="cursor:default"><span class="code" style="background:var(--brand);color:#fff;border-radius:50%;min-width:24px;height:24px">${i + 1}</span><span style="flex:1">${isTop(cfg, i) ? "Top light" : "Pane"} ${i + 1}</span><select class="inp" style="width:auto;padding:5px 8px" data-psel="${i}">${allowedOps(cfg, i).map(o => `<option value="${o}" ${d.openers[i] === o ? "selected" : ""}>${cat.openers[o].label}</option>`).join("")}</select></div>`).join("")}</div>
    <div class="fld" style="margin-top:12px"><span>Georgian bars</span><div class="seg"><button type="button" data-bars="0" aria-pressed="${!d.bars}">None</button><button type="button" data-bars="1" aria-pressed="${!!d.bars}">Georgian bars</button></div></div>`;
  }
  if (k === "colour") h = `<h2>Frame colour</h2><p class="hint">Outside / inside. These are the only colour options: white, colour outside with white inside, or colour in and out.</p>${colourOpts(d)}`;
  if (k === "glass") {
    const keys = Object.keys(cat.glass).filter(g => d.type === "window" || d.type === "sash" || g !== "annealed");
    h = `<h2>Glass</h2><p class="hint">From ${esc(cat.glassSupplier.short)}, priced per m². Your standard is toughened / laminated.</p><div class="opts">${keys.map(g => opt("data-glass", g, d.glass === g, `<span class="code">${cat.glass[g].code}</span><span><b>${cat.glass[g].label.split(" (")[0]}</b>${demoTag(cat.glass[g])}<em>${cat.glass[g].desc}</em></span>`)).join("")}</div>
    <div class="fld" style="margin-top:12px"><span>Pattern</span><div class="seg" style="flex-wrap:wrap">${Object.entries(cat.patterns).map(([p, v]) => `<button type="button" data-pat="${p}" aria-pressed="${d.pattern === p}">${v.label}</button>`).join("")}</div></div>
    ${d.type === "sash" ? `<div class="fld" style="margin-top:12px"><span>Georgian bars</span><div class="seg"><button type="button" data-bars="0" aria-pressed="${!d.bars}">None</button><button type="button" data-bars="1" aria-pressed="${!!d.bars}">Georgian bars</button></div></div>` : ""}`;
  }
  if (k === "style") h = `<h2>Palladio door style</h2><p class="hint">Prices from your Palladio price list. Want to design it exactly? Use the Palladio designer, then pick the closest style here.</p><div class="opts c2">${Object.entries(cat.doorStyles).map(([s, v]) => opt("data-style", s, d.style === s, NLDraw.composite({ ...d, style: s, w: 920, h: 2050 }, cat, 40, 70, { mini: true }) + `<span><b>${v.label}</b><em>${v.desc}</em></span>`)).join("")}</div>
    <div class="pall">🚪 <span style="flex:1">Design the door in the <b>Palladio designer</b> with your customer (glass, colours, furniture).</span><a class="btn sm acc" href="${esc(cat.palladioDesigner)}" target="_blank" rel="noopener">Open Palladio designer</a></div>`;
  if (k === "doorcolour") h = `<h2>Door colour</h2><p class="hint">Palladio standard colours (outside on inside).</p><div class="opts c2">${Object.entries(cat.doorColours).map(([c, v]) => opt("data-dcol", c, d.doorColour === c, `<span class="sw" style="background:${v.hex}"></span><span><b>${v.label}</b><em class="${v.standard ? "stock" : ""}">${v.standard ? "● Most popular" : ""}</em></span>`)).join("")}</div>`;
  if (k === "hardware") h = `<h2>Hardware, threshold and extras</h2><div class="opts c2">${Object.entries(cat.hardware).map(([hw, v]) => opt("data-hw", hw, d.hardware === hw, `<span class="sw" style="background:${{ chrome: "#c9ced3", black: "#111", gold: "#c9a43a", graphite: "#55595e" }[hw]}"></span><span><b>${v.label}</b></span>`)).join("")}</div>
    <div class="fld" style="margin-top:12px"><span>Threshold</span><div class="seg">${Object.entries(cat.doorThresholds).map(([t, v]) => `<button type="button" data-thr="${t}" aria-pressed="${d.threshold === t}">${v.label}${v.add ? " +£" + v.add : ""}</button>`).join("")}</div></div>
    <div class="ofsec" style="margin-top:12px">Extras (Palladio price list)</div><div class="opts c2">${Object.entries(cat.doorExtras).map(([x, v]) => opt("data-dx", x, (d.extras || []).includes(x), `<span><b>${v.label}</b><em>+${gbp(v.price)}</em></span>`)).join("")}</div>
    <div class="pall">🚪 <span style="flex:1">Palladio designer</span><a class="btn sm" href="${esc(cat.palladioDesigner)}" target="_blank" rel="noopener">Open</a></div>`;
  if (k === "bdstyle") h = `<h2>Back door style</h2><p class="hint">${esc(cat.supplier.short)} uPVC door, opening in.</p><div class="opts c2">${Object.entries(cat.backdoorStyles).map(([s, v]) => opt("data-bds", s, d.style === s, NLDraw.item({ ...d, style: s, w: 900, h: 2050 }, cat, 40, 70, { mini: true }) + `<span><b>${v.label}</b></span>`)).join("")}</div>`;
  if (k === "range") h = `<h2>Bi-fold range</h2><p class="hint">Cost is per sash, then glass is added per m².</p><div class="opts">${Object.entries(cat.bifoldRanges).map(([r, v]) => opt("data-range", r, d.range === r, `<span><b>${v.label}</b><em>${gbp(v.perSash)} per sash before glass</em></span>`)).join("")}</div>`;
  if (k === "product") { const list = cat.customProducts || []; h = `<h2>Other product</h2>${list.length ? `<label class="fld"><span>Product</span><select class="inp" id="inProd">${list.map(p => `<option value="${p.key}" ${d.product === p.key ? "selected" : ""}>${esc(p.label)} (${gbp(p.cost)} ${p.rule === "m2" ? "per m²" : p.rule === "perM" ? "per metre" : "each"})</option>`).join("")}</select></label>` : `<div class="msg bad">No other products yet. Add them in <a href="#/prices">Products &amp; prices</a> (roofline, conservatory roofs, repairs, anything you sell).</div>`}`; }
  $("#bBody").innerHTML = h;
  if (k === "sizes") sizeMsg();
}
function sizeMsg() {
  const el = $("#sizeMsg"); if (!el) return; const d = B.draft;
  if (d.type === "custom") return (el.innerHTML = "");
  const P = S.cat.products[d.type];
  if (!d.w || !d.h) return (el.innerHTML = "");
  const errs = []; if (+d.w < P.minW || +d.w > P.maxW) errs.push(`Width must be ${P.minW}–${P.maxW} mm`); if (+d.h < P.minH || +d.h > P.maxH) errs.push(`Height must be ${P.minH}–${P.maxH} mm`);
  el.innerHTML = errs.length ? `<div class="msg bad">⚠ ${errs.join(" · ")}</div>` : `<div class="msg good">✓ ${d.w} × ${d.h} mm</div>`;
}
/* ---- own designs: split / join panes ---- */
const r4 = v => Math.round(v * 10000) / 10000;
function curPanes() { return CFG().panes.map(p => p.slice()); }
function setPanes(panes, openers) { B.draft.panes = panes.map(p => p.map(r4)); B.draft.config = "custom"; B.draft.openers = openers; }
function splitPane(mode) {
  const panes = curPanes(), ops = B.draft.openers.slice(), i = Math.min(B.selPane || 0, panes.length - 1), [x, y, w, h] = panes[i];
  let a, b;
  if (mode === "v") { a = [x, y, w / 2, h]; b = [x + w / 2, y, w / 2, h]; }
  else if (mode === "h") { a = [x, y, w, h * .33]; b = [x, y + h * .33, w, h * .67]; }
  else { a = [x, y, w, h / 2]; b = [x, y + h / 2, w, h / 2]; }
  panes.splice(i, 1, a, b); ops.splice(i, 1, mode === "h" ? "fixed" : ops[i] || "fixed", "fixed");
  setPanes(panes, ops); renderB();
}
function mergePane() {
  const panes = curPanes(), ops = B.draft.openers.slice(), i = Math.min(B.selPane || 0, panes.length - 1);
  // join with a neighbour that shares a full edge
  const p = panes[i];
  const j = panes.findIndex((q, k) => k !== i && ((Math.abs(q[1] - p[1]) < .001 && Math.abs(q[3] - p[3]) < .001 && (Math.abs(q[0] - (p[0] + p[2])) < .001 || Math.abs(p[0] - (q[0] + q[2])) < .001)) || (Math.abs(q[0] - p[0]) < .001 && Math.abs(q[2] - p[2]) < .001 && (Math.abs(q[1] - (p[1] + p[3])) < .001 || Math.abs(p[1] - (q[1] + q[3])) < .001))));
  if (j < 0) return toast("That pane doesn't line up with a neighbour to join");
  const q = panes[j], m = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.abs(p[1] - q[1]) < .001 ? p[2] + q[2] : p[2], Math.abs(p[0] - q[0]) < .001 ? p[3] + q[3] : p[3]];
  const lo = Math.min(i, j); panes.splice(Math.max(i, j), 1); panes[lo] = m; ops.splice(Math.max(i, j), 1); ops[lo] = ops[lo] || "fixed";
  B.selPane = lo; setPanes(panes, ops); renderB();
}
function bodyClick(e) {
  if (e.target.closest("[data-split]")) return splitPane(e.target.closest("[data-split]").dataset.split);
  if (e.target.closest("[data-merge]")) return mergePane();
  if (e.target.closest("[data-reset]")) { delete B.draft.panes; B.draft.config = B.draft.config === "custom" ? "1" : B.draft.config || "1"; B.draft.openers = CFG().panes.map(() => "fixed"); B.selPane = 0; return renderB(); }
  const t = e.target.closest("[data-cfg],[data-q],[data-col],[data-glass],[data-pat],[data-style],[data-dcol],[data-hw],[data-pan],[data-sys],[data-bars],[data-thr],[data-dx],[data-bds],[data-range]"); if (!t) return;
  const d = B.draft;
  if (t.dataset.cfg) { if (t.dataset.cfg === "own") { d.panes = [[0, 0, 1, 1]]; d.config = "custom"; d.openers = ["fixed"]; } else { delete d.panes; d.config = t.dataset.cfg; d.openers = CFG().panes.map(() => "fixed"); } B.selPane = 0; }
  if (t.dataset.q) { d.qty = Math.max(1, Math.min(50, d.qty + +t.dataset.q)); }
  if (t.dataset.col) d.colour = t.dataset.col;
  if (t.dataset.glass) d.glass = t.dataset.glass;
  if (t.dataset.pat) d.pattern = t.dataset.pat;
  if (t.dataset.style) d.style = t.dataset.style;
  if (t.dataset.bds) d.style = t.dataset.bds;
  if (t.dataset.range) d.range = t.dataset.range;
  if (t.dataset.dcol) d.doorColour = t.dataset.dcol;
  if (t.dataset.hw) d.hardware = t.dataset.hw;
  if (t.dataset.sys) d.system = t.dataset.sys;
  if (t.dataset.thr) d.threshold = t.dataset.thr;
  if (t.dataset.bars !== undefined) d.bars = t.dataset.bars === "1";
  if (t.dataset.dx) { d.extras = d.extras || []; const k = t.dataset.dx; d.extras = d.extras.includes(k) ? d.extras.filter(x => x !== k) : [...d.extras, k]; }
  if (t.dataset.pan !== undefined) d.panels = +t.dataset.pan;
  renderB();
}
function bodyInput(e) {
  const id = e.target.id, d = B.draft;
  if (id === "inW" || id === "inH") { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); d[id === "inW" ? "w" : "h"] = e.target.value; sizeMsg(); renderPreview(); renderFoot(); renderSteps(); if (d.type === "bifold") { const seg = $("#panSeg"); if (seg) seg.firstElementChild.textContent = `Auto (${autoPanels(d)})`; } }
  if (id === "inLoc") { d.location = e.target.value; renderPreview(); }
  if (id === "selPane") { B.selPane = +e.target.value; renderPreview(); }
}
function cyclePane(i) { const al = allowedOps(CFG(), i); B.selPane = i; B.draft.openers[i] = al[(al.indexOf(B.draft.openers[i]) + 1) % al.length]; renderBody(); renderPreview(); }
function draftForPrice(d) {
  const x = JSON.parse(JSON.stringify(d)); x.w = +x.w; x.h = +x.h;
  if (x.type === "bifold" && !x.panels) x.panels = autoPanels(x);
  if (x.type === "custom") { x.w = x.w || 0; x.h = x.h || 0; }
  return x;
}
function renderPreview() {
  const d = B.draft, k = STEPS[B.type][B.step];
  $("#pvT").textContent = `Item ${B.basket.length + 1}${d.location ? " · " + d.location : ""}`;
  $("#pvS").textContent = d.type === "window" ? (CFG() ? CFG().name : "") : TYPES.find(t => t[0] === d.type)[1];
  if (d.type === "window" && !d.config && !d.panes) { $("#pv").innerHTML = `<div class="empty">${B.basket.length ? `${plural(B.basket.length, "item")} in this quote. Choose a design for the next one, or save the quote.` : "Choose a design to start drawing this window."}</div>`; $("#pvC").innerHTML = ""; $("#pvCost").innerHTML = ""; return; }
  const draw = { ...d, panels: d.type === "bifold" ? d.panels || autoPanels(d) : d.panels, label: d.type === "custom" ? ((S.cat.customProducts || []).find(p => p.key === d.product) || {}).label : undefined };
  $("#pv").innerHTML = NLDraw.item(draw, S.cat, 520, 300, { dims: true, labels: k === "openers", interactive: k === "openers" }) + (k === "openers" ? '<span class="hintpill">👆 Tap a pane to change its opener</span>' : "");
  $("#pvC").innerHTML = describeDraft(draw).split(" · ").map(c => `<span class="chip">${esc(c)}</span>`).join("") + (d.qty > 1 ? `<span class="chip">Qty ${d.qty}</span>` : "");
  liveCost();
}
/** Your cost for the item on screen (Direct Trade frame + CCG glass), and what the extras would add. */
function liveCost() {
  clearTimeout(B.costT);
  const d = B.draft, el = $("#pvCost");
  if (!sizeOk(d)) { el.innerHTML = `<span class="muted">Your cost shows once the sizes are in.</span>`; return; }
  B.costT = setTimeout(async () => {
    try {
      const r = await api("/api/price", { accountCode: "FIRM", items: [draftForPrice(d)] });
      const l = r.lines[0]; if (!l) return;
      el.innerHTML = `<div class="muted" style="font-size:12.5px">Your cost (${esc(S.cat.supplier.short)} frame + ${esc(S.cat.glassSupplier.short)} glass, ex VAT)${l.demo ? '<span class="demotag">INCLUDES DEMO PRICES</span>' : ""}</div>
        <div class="big">${gbp(l.unit)}${d.qty > 1 ? ` <span class="muted" style="font-size:15px">× ${d.qty} = ${gbp(l.line)}</span>` : ""}</div>
        <details><summary class="muted" style="font-size:12.5px;cursor:pointer">How it adds up</summary>${l.parts.map(p => `<div style="display:flex;justify-content:space-between;font-size:12.5px"><span>${esc(p.label)}</span><b>${gbp(p.v)}</b></div>`).join("")}</details>
        ${(l.extrasOver || []).length ? `<div class="muted" style="font-size:12.5px;margin-top:6px">Extra over (shown as options on the customer quote):</div><div class="xo">${l.extrasOver.map(x => `<span>${esc(x.label)} +${gbp(x.add)}${x.demo ? " (demo)" : ""}</span>`).join("")}</div>` : ""}`;
    } catch (e) { el.innerHTML = `<span class="muted">${esc(e.message)}</span>`; }
  }, 220);
}
function addItem() {
  const it = draftForPrice(B.draft);
  if (it.type === "custom") { const cp = (S.cat.customProducts || []).find(p => p.key === it.product); it.label = cp ? cp.label : ""; }
  B.basket.push(it); B.draft = newDraft(B.type); B.step = 0; B.selPane = 0;
  toast("Added to quote"); renderB(); renderBasket();
}
async function renderBasket() {
  const n = B.basket.reduce((s, i) => s + i.qty, 0);
  $("#bCount").textContent = `${plural(B.basket.length, "item")} · ${plural(n, "unit")}`;
  $("#bSave").disabled = !B.basket.length;
  $("#bList").innerHTML = B.basket.length ? B.basket.map((it, i) => `<div class="bi"><div class="th">${NLDraw.item(it, S.cat, 60, 46, { mini: true })}</div><div class="tx"><b>${i + 1}. ${esc(it.location || "Item " + (i + 1))}</b><span>${esc(describeDraft(it))}</span></div><b class="muted">×${it.qty}</b><button class="rm" type="button" data-rm="${i}" aria-label="Remove item">×</button></div>`).join("") : `<div class="empty" style="padding:18px">No items yet. Build one on the left and press <b>Add to quote</b>.</div>`;
  $("#bList").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { B.basket.splice(+b.dataset.rm, 1); renderBasket(); renderPreview(); });
  $("#bTotal").textContent = "";
  if (B.basket.length) try { const r = await api("/api/price", { accountCode: "FIRM", items: B.basket }); $("#bTotal").innerHTML = `Your cost: <b>${gbp(r.net)}</b> + VAT`; } catch {}
}
async function saveQuote() {
  const btn = $("#bSave"); btn.disabled = true; btn.textContent = "Saving…";
  try {
    const q = await api("/api/quotes", { accountCode: "FIRM", jobRef: B.job, items: B.basket, leadRef: B.lead ? B.lead.ref : undefined });
    B.basket = []; B.job = ""; B.draft = newDraft(B.type); B.step = 0; const lead = B.lead; B.lead = null;
    modal(`<div style="width:44px;height:44px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:grid;place-items:center;font-size:22px;font-weight:800;margin-bottom:10px">✓</div>
      <h3>Quote ${q.ref} saved</h3><p class="muted" style="margin:0">${plural(q.items.length, "item")}${q.job_ref ? " · " + esc(q.job_ref) : ""}. Your cost: <b>${gbp(q.pricing.net)}</b> + VAT${q.pricing.demo ? ' <span class="demotag">INCLUDES DEMO PRICES</span>' : ""}.</p>
      <p style="margin:10px 0 0">Next, put your prices on it and send it to your customer.</p>
      <div class="btns" style="flex-direction:column;align-items:stretch;margin-top:12px">
        <a class="btn acc" href="#/cq/${q.ref}" data-close style="padding:12px">Customer quote: set my prices and send</a>
        <a class="btn" href="#/quote/${q.ref}" data-close>See the costs</a>
        ${q.lead ? `<a class="btn pri" href="#/leads/${q.lead.ref}" data-close>Back to ${esc(q.lead.name)}</a>` : ""}</div>`);
    if (lead) { const ban = main.querySelector(".leadban"); if (ban) ban.remove(); }
    renderB(); renderBasket();
  } catch (e) { toast(e.message); }
  btn.textContent = "Save quote"; btn.disabled = !B.basket.length;
}

/* ============================================================================
   ASSISTANT (same brain as the WhatsApp bot)
   ========================================================================== */
const CHAT = { logs: {}, prefill: "" };
const chatSession = () => (S.view === "installer" ? "inst-" + S.account : "sup");
const waFormat = t => esc(t).replace(/\*([^*\n]+)\*/g, "<b>$1</b>").replace(/(^|\s)_([^_\n]+)_/g, "$1<i>$2</i>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
function pageAssistant() {
  const sess = chatSession();
  if (!CHAT.logs[sess]) CHAT.logs[sess] = [{ dir: "in", text: `Hi 👋 I'm the ${S.cfg.supplier.short} trade assistant, the same one installers message on WhatsApp. Paste a quote link to price it, or ask about colours, lead times, glass, delivery or your orders.` }];
  const asks = ["What are your standard colours?", "What's the lead time for anthracite grey?", "What glass options do you do?", "What door colours do you have?", "Where are my orders?", "Delivery charges?"];
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Assistant</div><h1>Trade assistant</h1><p>${S.cfg.whatsapp ? "Live on WhatsApp and here." : "Works here now; it goes live on WhatsApp once the number is connected."} ${S.cfg.ai ? "" : "Running in basic mode until the Claude API key is added."}</p></div>
    <button class="btn" type="button" id="cReset">New conversation</button></div>
  <div class="chatwrap">
    <section class="phoneish"><div class="wh"><span class="av">${S.cfg.supplier.initials}</span><div><b>${esc(S.cfg.supplier.name)}</b><div style="font-size:12px;opacity:.85">${S.view === "installer" ? "Chatting as " + esc(acctName(S.account)) : "Supplier test chat"}</div></div></div>
      <div class="msgs" id="msgs"></div>
      <form class="compose" id="cForm"><input id="cIn" placeholder="Message" autocomplete="off" aria-label="Message"><button type="submit" aria-label="Send"><svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M3.4 20.4 21 12 3.4 3.6l-.01 6.53L15 12 3.39 13.87z"/></svg></button></form></section>
    <aside class="card pad"><b>Try asking</b><div class="quick" style="margin-top:8px">${asks.map(a => `<button type="button" data-ask="${esc(a)}">${esc(a)}</button>`).join("")}</div>
      <p class="muted" style="font-size:13px;margin:12px 0 0">To test pricing, save a quote in the builder and paste its link here. Then try "switch item 1 to black" or "CONFIRM".</p></aside>
  </div>`;
  const paint = () => { const m = $("#msgs"); m.innerHTML = CHAT.logs[sess].map(x => `<div class="bub ${x.dir}${x.typing ? " typing" : ""}">${x.typing ? "typing…" : waFormat(x.text)}</div>`).join(""); m.scrollTop = m.scrollHeight; };
  const send = async text => {
    if (!text.trim()) return;
    CHAT.logs[sess].push({ dir: "out", text }, { dir: "in", typing: true }); paint();
    try { const r = await api("/api/assistant", { session: sess, message: text, accountCode: S.view === "installer" ? S.account : undefined }); CHAT.logs[sess].pop(); r.replies.forEach(t => CHAT.logs[sess].push({ dir: "in", text: t })); }
    catch (e) { CHAT.logs[sess].pop(); CHAT.logs[sess].push({ dir: "in", text: "⚠ " + e.message }); }
    paint();
  };
  $("#cForm").onsubmit = e => { e.preventDefault(); const v = $("#cIn").value; $("#cIn").value = ""; send(v); };
  main.querySelectorAll("[data-ask]").forEach(b => b.onclick = () => send(b.dataset.ask));
  $("#cReset").onclick = async () => { await api("/api/assistant/reset", { session: sess }); delete CHAT.logs[sess]; pageAssistant(); };
  paint();
  if (CHAT.prefill) { $("#cIn").value = CHAT.prefill; CHAT.prefill = ""; $("#cIn").focus(); }
}

/* ============================================================================
   VISUALISER (Pro)
   ========================================================================== */
const V = { image: null, colour: "anthWhite", style: "keep", door: "", result: null, busy: false, error: "" };
async function pageVisualiser() {
  const data = await api(`/api/visualisations?account=${S.account}`);
  const acct = S.accounts.find(a => a.code === S.account) || {};
  const pct = Math.min(100, Math.round((data.used / data.allowance) * 100));
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Jeffrey James Windows</div><h1>Visualiser</h1><p>Show a homeowner their own house with new windows before they sign.</p></div>
    <div style="min-width:220px"><div class="row" style="font-size:13px"><span class="muted">This month</span><b class="num">${data.used} of ${data.allowance}</b></div><div class="meter"><i style="width:${pct}%"></i></div></div></div>
  ${!acct.pro ? `<div class="banner"><b>${esc(acct.name || "")}</b> isn't on Pro yet. In the live product this screen is part of the Pro plan; it's unlocked here so you can try it.</div>` : ""}
  ${!S.cfg.visualiser ? `<div class="banner">The AI image service isn't connected yet. Add <b>REPLICATE_API_TOKEN</b> in the server settings to switch it on.</div>` : ""}
  <div class="vis">
    <section class="card pad" style="display:flex;flex-direction:column;gap:14px">
      <label class="drop" id="drop" for="file">${V.image ? `<img src="${V.image}" alt="Your house photo">Change photo` : `<b>Upload a photo of the house</b><br><span class="muted" style="font-size:13px">Front-on, daylight, whole house in shot. JPG or PNG.</span>`}</label>
      <input type="file" id="file" accept="image/*" hidden>
      <div><b style="font-size:13px">Window colour</b><div class="opts c2" style="margin-top:6px">${Object.entries(S.cat.colours).map(([k, c]) => opt("data-vcol", k, V.colour === k, `<span class="sw" style="width:24px;height:24px;background:${c.out}"></span><span><b style="font-size:12.5px">${c.label.replace(" on White", "")}</b></span>`)).join("")}</div></div>
      <div><b style="font-size:13px">Window style</b><div class="opts" style="margin-top:6px">${Object.entries(S.cat.visStyles).map(([k, s]) => opt("data-vsty", k, V.style === k, `<span><b>${s.label}</b></span>`)).join("")}</div></div>
      <label class="fld" style="margin:0"><span>Front door (optional)</span><select class="inp" id="vDoor"><option value="">Leave the door as it is</option>${Object.entries(S.cat.doorColours).map(([k, c]) => `<option value="${k}" ${V.door === k ? "selected" : ""}>${c.label} composite door</option>`).join("")}</select></label>
      <button class="btn acc" type="button" id="vGo" style="padding:12px" ${!V.image || V.busy ? "disabled" : ""}>${V.busy ? "Creating…" : "Show me the new windows"}</button>
    </section>
    <section class="card" style="min-height:420px;display:flex;flex-direction:column">
      <h2>Before and after</h2>
      <div class="pad" style="flex:1;display:grid;place-items:center" id="vOut">
        ${V.busy ? `<div style="text-align:center"><div class="spinner"></div><b>Fitting the new windows…</b><div class="muted" style="font-size:13px">Usually 15–40 seconds</div></div>`
          : V.error ? `<div class="msg bad">${esc(V.error)}</div>`
          : V.result ? baSlider(V.result.before, V.result.after)
          : `<div class="empty">Upload a house photo, pick a colour and style, then press <b>Show me the new windows</b>.</div>`}
      </div>
      ${data.items.length ? `<h2 style="padding-top:4px">Recent</h2><div class="gallery">${data.items.map(v => `<button type="button" data-vb="${v.before}" data-va="${v.after}"><img src="${v.after}" alt="Visualisation" loading="lazy"><span>${esc((S.cat.colours[v.colour] || {}).label || v.colour)} · ${esc((S.cat.visStyles[v.style] || {}).label || v.style)}</span></button>`).join("")}</div>` : ""}
    </section>
  </div>`;
  const file = $("#file"), drop = $("#drop");
  const take = f => { if (!f || !/^image\//.test(f.type)) return toast("Please choose an image file"); shrink(f).then(url => { V.image = url; V.result = null; V.error = ""; pageVisualiser(); }); };
  file.onchange = () => take(file.files[0]);
  ["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => take(e.dataTransfer.files[0]));
  main.querySelectorAll("[data-vcol]").forEach(b => b.onclick = () => { V.colour = b.dataset.vcol; pageVisualiser(); });
  main.querySelectorAll("[data-vsty]").forEach(b => b.onclick = () => { V.style = b.dataset.vsty; pageVisualiser(); });
  $("#vDoor").onchange = e => (V.door = e.target.value);
  main.querySelectorAll("[data-va]").forEach(b => b.onclick = () => { V.result = { before: b.dataset.vb, after: b.dataset.va }; V.error = ""; pageVisualiser(); });
  $("#vGo").onclick = async () => {
    V.busy = true; V.error = ""; pageVisualiser();
    try { V.result = await api("/api/visualise", { accountCode: S.account, image: V.image, colour: V.colour, style: V.style, doorColour: V.door || null }); }
    catch (e) { V.error = e.message; }
    V.busy = false; if (location.hash === "#/visualiser") pageVisualiser();
  };
  wireSlider();
}
function baSlider(before, after) { return `<div class="ba" id="ba" style="width:100%"><img src="${before}" alt="Before"><div class="after"><img src="${after}" alt="After, with new windows"></div><span class="lbl" style="left:10px">Before</span><span class="lbl" style="right:10px">After</span><div class="handle"></div></div>`; }
function wireSlider() {
  const ba = $("#ba"); if (!ba) return;
  const set = x => { const r = ba.getBoundingClientRect(); const p = Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)); ba.querySelector(".after").style.clipPath = `inset(0 0 0 ${p}%)`; ba.querySelector(".handle").style.left = p + "%"; };
  let down = false;
  ba.addEventListener("pointerdown", e => { down = true; ba.setPointerCapture(e.pointerId); set(e.clientX); });
  ba.addEventListener("pointermove", e => down && set(e.clientX));
  ba.addEventListener("pointerup", () => (down = false));
}
/** Downscale big phone photos before upload (faster + cheaper). */
function shrink(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", 0.88)); };
    img.onerror = reject; img.src = url;
  });
}

/* ---------------- team ("You are") ---------------- */
async function loadTeam() {
  try { [S.users, S.integrations] = await Promise.all([api(`/api/users?account=FIRM`), api(`/api/integrations?account=FIRM`)]); } catch { S.users = []; }
}
function renderUserPick() {}

/* ---------------- the trade: colours and words ---------------- */
function applyTrade() {
  const t = S.cat.trade; if (!t) return;
  const r = document.documentElement.style;
  r.setProperty("--brand", t.brand.colour); r.setProperty("--gold", t.brand.accent);
  document.title = (S.co && S.co.name) || t.product;
  const pairs = (t.words || []).map(([a, b]) => [new RegExp(`\\b${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), b]);
  if (!pairs.length) return;
  const swap = txt => pairs.reduce((s, [re, b]) => s.replace(re, b), txt);
  const fix = root => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) || n.parentNode.isContentEditable ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    for (let n = w.nextNode(); n; n = w.nextNode()) { const v = swap(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
    root.querySelectorAll && root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(e => ["placeholder", "title", "aria-label"].forEach(k => { const v = e.getAttribute(k); if (v) { const x = swap(v); if (x !== v) e.setAttribute(k, x); } }));
    root.querySelectorAll && root.querySelectorAll("option").forEach(o => { const v = swap(o.textContent); if (v !== o.textContent) o.textContent = v; });
  };
  let busy = false;
  new MutationObserver(ms => { if (busy) return; busy = true; try { ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 ? fix(n) : n.nodeType === 3 && n.parentNode && fix(n.parentNode))); } finally { busy = false; } })
    .observe(document.body, { childList: true, subtree: true });
  fix(document.body);
}

/* ---------------- boot ---------------- */
(async function boot() {
  try {
    S.me = await api("/api/auth/me");
    S.user = S.me.id;
    [S.cfg, S.cat, S.accounts, S.crm] = await Promise.all([api("/api/config"), api("/api/catalog"), api("/api/accounts"), api("/api/crm/meta")]);
    await loadTeam();
  } catch (e) { main.innerHTML = `<div class="card empty">Couldn't load the app: ${esc(e.message)}</div>`; return; }
  S.account = "FIRM"; S.cfg.supplier = S.cat.supplier;
  try { S.co = await api("/api/company"); } catch { S.co = {}; }
  applyTrade();
  setView("installer"); renderStatus();
  if (isFitter() && !FITTER_ROUTES.includes((location.hash.slice(2) || "").split("/")[0])) location.hash = "#/myday";
  route();
})();
// Lets the app be added to a phone's home screen and open full screen like a normal app.
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
