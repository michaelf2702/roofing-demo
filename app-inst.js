/* ============================================================================
   INSTALLER screens: Dashboard (calendar + inbox), Calendar, Inbox, Social posts,
   My day (fitter's view), Reports, Settings, Remakes. Supplier: Remakes.
   Loaded after app.js and app-crm.js.
   ========================================================================== */
"use strict";
const KIND = { appointment: ["Appointment / survey", "#2b2f33"], followup: ["Follow-up", "#d9752b"], delivery: ["Delivery", "#7a4bb3"], fitting: ["Installation", "#1e7a4a"], snag: ["Snag", "#b03a2e"], fensa: ["FENSA deadline", "#9a6a00"], payment: ["Payment due", "#0f7c8c"], social: ["Social post", "#c13584"], custom: ["Your entry", "#5b6a74"] };
const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const sameDay = (a, b) => dayStart(a).getTime() === dayStart(b).getTime();
const isoDay = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const calApi = (from, to, mine) => api(`/api/calendar?${acctQ()}&from=${from.toISOString()}&to=${to.toISOString()}${mine && S.user ? "&user=" + S.user : ""}`);
const evRow = (e, opts = {}) => `<a class="li evrow ${e.late ? "late" : ""}" ${e.ref ? `href="#/leads/${e.ref}"` : ""} ${e.kind === "custom" ? `data-cev="${e.id}"` : ""}><i class="kdot" style="background:${KIND[e.kind][1]}"></i>
  <div class="grow"><b>${esc(e.title)}</b><span>${opts.date ? fmtDate(e.at) + " · " : ""}${e.allDay ? "All day" : fmtTime(e.at)}${e.fitter ? " · " + esc(e.fitter) : ""}${e.address ? " · " + esc(e.address) : ""}${e.late ? ' · <b style="color:var(--bad)">late</b>' : ""}</span></div></a>`;

/* ============================================================================
   INSTALLER DASHBOARD
   ========================================================================== */
async function pageInstDash() {
  const today = dayStart(new Date());
  const [s, cal, inbox] = await Promise.all([api(`/api/crm/summary?${acctQ()}`), calApi(addDays(today, -14), addDays(today, 7)), api(`/api/inbox?${acctQ()}`).catch(() => ({ emails: [], status: {} }))]);
  const me = S.users.find(u => u.id === S.user);
  const late = cal.filter(e => e.late && e.kind !== "social");
  const upcoming = cal.filter(e => new Date(e.at) >= today);
  const DASH = { sel: today };
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}${me ? ", " + esc(firstName(me.name)) : ""}</h1><p>Here's your day, your week and your inbox, all in one place.</p></div>
    <div class="btns"><a class="btn" href="#/crm/prospects">Open pipeline</a><button class="btn pri" type="button" id="dNew">${icon("plus", 16)} New enquiry</button></div></div>
  <div class="grid g4">
    <a class="card kpi kbtn" href="#/crm/prospects"><small>Follow-ups due</small><b style="color:${s.dueCount ? "var(--bad)" : "inherit"}">${s.dueCount}</b><span>${plural(s.openCount, "open deal")} · ${gbp0(s.openValue)}</span></a>
    <a class="card kpi kbtn" href="#/myday"><small>Fittings this week</small><b>${s.fittingsWeek}</b><span>${cal.filter(e => e.kind === "fitting" && sameDay(e.at, today)).length} today</span></a>
    <a class="card kpi kbtn" href="#/crm/payment"><small>Money owed</small><b>${gbp0(s.owed)}</b><span>${s.latePayments ? `<b style="color:var(--bad)">${plural(s.latePayments, "late payment")}</b>` : "nothing late"}</span></a>
    <a class="card kpi kbtn" href="#/inbox"><small>Unread emails</small><b>${s.unread}</b><span>${inbox.status && inbox.status.connected ? esc(inbox.status.address) : "demo inbox · connect in Settings"}</span></a>
  </div>
  ${alerts(s, late)}
  <div class="grid dash2" style="margin-top:14px">
    <section class="card"><h2>Calendar <a class="btn sm" href="#/calendar">Open calendar</a></h2>
      <div class="weekstrip" id="wk"></div><div id="dayList"></div></section>
    <section class="card"><h2>Inbox <span class="btns"><button class="btn sm" type="button" id="dCompose">✉ New email</button><a class="btn sm" href="#/inbox">Open inbox</a></span></h2>
      <div class="list" style="margin-top:8px">${inbox.emails.slice(0, 7).map(e => `<a class="li mailrow ${e.unread ? "unread" : ""}" href="#/inbox/${e.id}"><div class="grow"><b>${esc(e.from_name || e.from_addr)}</b><span><b style="font-weight:600;color:var(--fg)">${esc(e.subject)}</b> · ${esc(e.preview)}</span></div><span class="muted" style="font-size:12px;white-space:nowrap">${ago(e.date)}</span></a>`).join("") || '<div class="empty">No emails yet.</div>'}</div></section>
  </div>
  <div class="grid g4" style="margin-top:14px">${S.crm.boards.map(([k, lab]) => `<a class="card kpi kbtn" href="#/crm/${k}"><small>${lab}</small><b>${s.boards[k]}</b><span>Open board →</span></a>`).join("")}</div>`;
  const drawDay = () => {
    $("#wk").innerHTML = Array.from({ length: 7 }, (_, i) => { const d = addDays(today, i); const n = cal.filter(e => sameDay(e.at, d)).length; return `<button type="button" data-d="${i}" class="${sameDay(d, DASH.sel) ? "on" : ""}"><small>${d.toLocaleDateString("en-GB", { weekday: "short" })}</small><b>${d.getDate()}</b><i>${n ? "•".repeat(Math.min(n, 4)) : "&nbsp;"}</i></button>`; }).join("");
    const evs = cal.filter(e => sameDay(e.at, DASH.sel));
    $("#dayList").innerHTML = `<div class="sec-h" style="padding:6px 16px 0;font-size:16px">${sameDay(DASH.sel, today) ? "Today" : DASH.sel.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</div><div class="list">${evs.map(e => evRow(e)).join("") || '<div class="empty" style="padding:16px">Nothing booked. A good day to chase follow-ups.</div>'}</div>
      ${sameDay(DASH.sel, today) && upcoming.length ? `<div class="sec-h" style="padding:8px 16px 0;font-size:16px">Up next</div><div class="list">${upcoming.filter(e => !sameDay(e.at, today)).slice(0, 4).map(e => evRow(e, { date: true })).join("")}</div>` : ""}`;
    $("#wk").querySelectorAll("[data-d]").forEach(b => b.onclick = () => { DASH.sel = addDays(today, +b.dataset.d); drawDay(); });
  };
  drawDay();
  $("#dNew").onclick = () => leadForm(null, "prospects");
  $("#dCompose").onclick = () => composeEmail();
}
function alerts(s, late) {
  const a = [];
  if (s.fensaSoon.length) a.push(`<a href="#/leads/${s.fensaSoon[0].ref}">⚠ ${S.cat.trade && S.cat.trade.certificate ? esc(S.cat.trade.certificate.label) : "FENSA registration"} due: ${s.fensaSoon.map(x => `${esc(x.name)} (${x.days <= 0 ? "overdue" : x.days + " days"})`).join(", ")}</a>`);
  if (s.latePayments) a.push(`<a href="#/crm/payment">£ ${plural(s.latePayments, "payment")} late</a>`);
  if (s.openRemakes) a.push(`<a href="#/remakes">↺ ${plural(s.openRemakes, "remake")} open with ${esc(S.cfg.supplier.short)}</a>`);
  const overdue = late.filter(e => e.kind === "followup").length; if (overdue) a.push(`<a href="#/crm/prospects">✉ ${plural(overdue, "follow-up")} overdue</a>`);
  return a.length ? `<div class="alerts">${a.join("")}</div>` : "";
}

/* ============================================================================
   CALENDAR (day / week / month)
   ========================================================================== */
const CAL = { view: store.get("calView", "week"), date: new Date(), mine: false };
let H0 = 8, H1 = 18; const PX = 52;                 // diary runs 8am–6pm (stretches for early/late visits), 52px per hour
const MOVABLE = ["appointment", "fitting", "snag", "custom"];
const minsOfDay = d => { const x = new Date(d); return x.getHours() * 60 + x.getMinutes(); };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const hourLabel = h => h === 12 ? "12pm" : h > 12 ? `${h - 12}pm` : `${h}am`;
async function pageCalendar() {
  const d = dayStart(CAL.date);
  let from, to;
  if (CAL.view === "day") { from = d; to = addDays(d, 1); }
  else if (CAL.view === "week") { from = addDays(d, -((d.getDay() + 6) % 7)); to = addDays(from, 7); }
  else { const m1 = new Date(d.getFullYear(), d.getMonth(), 1); from = addDays(m1, -((m1.getDay() + 6) % 7)); to = addDays(from, 42); }
  const evs = await calApi(from, to, CAL.mine);
  // stretch the diary for anything booked before 8am or after 6pm
  H0 = 8; H1 = 18;
  evs.filter(e => !e.allDay && e.kind !== "social").forEach(e => { const st = minsOfDay(e.at), en = st + (e.mins || 60); if (en <= 1440) { H0 = Math.min(H0, Math.max(6, Math.floor(st / 60))); H1 = Math.max(H1, Math.min(22, Math.ceil(en / 60))); } });
  const title = CAL.view === "day" ? d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : CAL.view === "week" ? `${from.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${addDays(to, -1).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
    : d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const today = dayStart(new Date());
  // columns: 7 days for the week; one per person for the day
  let cols = [];
  if (CAL.view === "week") cols = Array.from({ length: 7 }, (_, i) => { const day = addDays(from, i); return { day, label: `<small>${day.toLocaleDateString("en-GB", { weekday: "short" })}</small><b>${day.getDate()}</b>`, today: sameDay(day, today), dayLink: isoDay(day) }; });
  else if (CAL.view === "day") {
    const people = CAL.mine && S.user ? S.users.filter(u => u.id === S.user) : S.users;
    cols = people.map(u => ({ day: d, user: u.id, label: `<b class="pn"><i class="pdot" style="background:${u.colour || "#5b6a74"}"></i>${esc(firstName(u.name))}</b><small>${esc(u.role)}</small>`, today: sameDay(d, today) }));
    if (!CAL.mine || !S.user) cols.push({ day: d, user: 0, label: `<b class="pn">Not assigned</b><small>&nbsp;</small>`, today: sameDay(d, today) });
  }
  const inCol = (e, c) => sameDay(e.at, c.day) && (c.user === undefined || (c.user === 0 ? !e.user : e.user === c.user));
  let body;
  if (CAL.view === "month") {
    body = `<div class="month"><div class="mh">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(x => `<span>${x}</span>`).join("")}</div><div class="mg">${Array.from({ length: 42 }, (_, i) => { const day = addDays(from, i); const es = evs.filter(e => sameDay(e.at, day)); return `<button type="button" class="mc ${day.getMonth() !== d.getMonth() ? "out" : ""} ${sameDay(day, today) ? "today" : ""}" data-day="${isoDay(day)}"><b>${day.getDate()}</b>${es.slice(0, 3).map(e => `<span class="mev ${e.late ? "late" : ""}" style="--k:${KIND[e.kind][1]}">${e.allDay ? "" : fmtTime(e.at) + " "}${esc(e.title.replace(/^[^:]+: /, ""))}</span>`).join("")}${es.length > 3 ? `<span class="more">+${es.length - 3} more</span>` : ""}</button>`; }).join("")}</div></div>`;
  } else {
    const H = (H1 - H0) * PX;
    const block = (e, leftPct, w) => {
      const st = minsOfDay(e.at), en = st + (e.mins || 60);
      const top = Math.max(0, Math.min(H - 22, (st - H0 * 60) / 60 * PX)), bottom = Math.max(top + 22, Math.min(H, (en - H0 * 60) / 60 * PX));
      const name = e.title.replace(/^[^:]+: /, "");
      return `<a class="tgev k-${e.kind} ${e.late ? "late" : ""} ${bottom - top < 40 ? "short" : ""}" style="--k:${KIND[e.kind][1]};top:${top}px;height:${bottom - top - 2}px;left:calc(${leftPct}% + 2px);width:calc(${w}% - 4px)"
        ${e.ref ? `href="#/leads/${e.ref}"` : ""} ${MOVABLE.includes(e.kind) ? `draggable="true" data-mv='${esc(JSON.stringify({ kind: e.kind, ref: e.ref, id: e.id }))}'` : ""} ${e.kind === "custom" ? `data-cev="${e.id}"` : ""}
        title="${esc(`${hhmm(st)}–${hhmm(en % 1440)} ${e.title}${e.userName ? " · " + e.userName : ""}`)}">
        <small>${hhmm(st)}–${hhmm(en % 1440)} · ${esc(e.kind === "appointment" && e.sub === "survey" ? "Survey" : KIND[e.kind][0].replace("Appointment / survey", "Appointment"))}</small><b>${esc(name)}</b>${CAL.view === "week" && e.userName ? `<em>${esc(firstName(e.userName))}</em>` : ""}</a>`;
    };
    const laneOut = list => { // side-by-side layout when entries overlap
      const s = list.slice().sort((a, b) => new Date(a.at) - new Date(b.at)); const out = []; let cluster = [], end = -1;
      const flush = () => {
        const lanesEnd = [], longLane = [];
        const placed = cluster.map(e => { const st = minsOfDay(e.at); let lane = lanesEnd.findIndex(x => x <= st); if (lane < 0) { lane = lanesEnd.length; lanesEnd.push(0); longLane.push(true); } lanesEnd[lane] = st + (e.mins || 60); if ((e.mins || 60) < 360) longLane[lane] = false; return [e, lane]; });
        // all-day fittings get a slim strip so short appointments beside them stay readable
        const units = longLane.map(l => (l && lanesEnd.length > 1 ? 1 : 2.4)); const total = units.reduce((a, b) => a + b, 0);
        const lefts = units.map((_, i) => units.slice(0, i).reduce((a, b) => a + b, 0) / total * 100);
        placed.forEach(([e, lane]) => out.push(block(e, lefts[lane], units[lane] / total * 100))); cluster = [];
      };
      s.forEach(e => { const st = minsOfDay(e.at); if (cluster.length && st >= end) flush(); cluster.push(e); end = Math.max(end, st + (e.mins || 60)); });
      if (cluster.length) flush(); return out.join("");
    };
    const nowM = minsOfDay(new Date());
    body = `<div class="tgwrap"><div class="tg" style="--cols:${cols.length};--h:${PX}px">
      <div class="tg-row tg-head"><div class="tg-gut"></div>${cols.map(c => `<div class="tg-ch ${c.today ? "today" : ""}">${c.dayLink ? `<button type="button" data-day="${c.dayLink}">${c.label}</button>` : c.label}</div>`).join("")}</div>
      <div class="tg-row tg-all"><div class="tg-gut">All day</div>${cols.map(c => `<div class="tg-ac">${evs.filter(e => e.allDay && inCol(e, c)).map(e => `<a class="tgchip ${e.late ? "late" : ""}" style="--k:${KIND[e.kind][1]}" ${e.ref ? `href="#/leads/${e.ref}"` : ""} ${e.kind === "custom" ? `data-cev="${e.id}"` : ""} title="${esc(e.title)}">${esc(e.title.replace(/^Follow up (\d): /, "FU$1: ").replace(/^Call to book a first appointment: /, "Call: "))}</a>`).join("")}</div>`).join("")}</div>
      <div class="tg-row tg-body" style="height:${H}px"><div class="tg-gut">${Array.from({ length: H1 - H0 }, (_, i) => `<span style="top:${i * PX}px">${hourLabel(H0 + i)}</span>`).join("")}</div>
        ${cols.map((c, ci) => `<div class="tg-col ${c.today ? "today" : ""}" data-ci="${ci}">${Array.from({ length: H1 - H0 }, (_, i) => `<div class="tg-slot" data-ci="${ci}" data-h="${H0 + i}" title="Book ${hourLabel(H0 + i)}"></div>`).join("")}
          ${laneOut(evs.filter(e => !e.allDay && inCol(e, c)))}
          ${c.today && nowM > H0 * 60 && nowM < H1 * 60 ? `<i class="tg-now" style="top:${(nowM - H0 * 60) / 60 * PX}px"></i>` : ""}</div>`).join("")}
      </div></div></div>
      <p class="muted tgtip">Click an empty slot to book it. Drag an appointment to move it${CAL.view === "day" ? ", or onto someone else's column to hand it over" : ""}.</p>`;
  }
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>Calendar</h1><p>Appointments, follow-ups, deliveries, fittings, snags, payments and social posts, filled in from your pipeline.</p></div>
    <div class="btns"><button class="btn pri" type="button" id="cAdd">${icon("plus", 16)} Book something</button></div></div>
  <div class="calbar"><div class="btns"><button class="btn" type="button" id="cPrev" aria-label="Previous">‹</button><button class="btn" type="button" id="cToday">Today</button><button class="btn" type="button" id="cNext" aria-label="Next">›</button><b class="caltitle">${title}</b></div>
    <div class="btns"><div class="seg">${["day", "week", "month"].map(v => `<button type="button" data-v="${v}" aria-pressed="${CAL.view === v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}</div>
      <div class="seg"><button type="button" data-m="0" aria-pressed="${!CAL.mine}">Everyone</button><button type="button" data-m="1" aria-pressed="${CAL.mine}">Just me</button></div></div></div>
  <section class="card calcard ${CAL.view !== "month" ? "tgcard" : ""}">${body}</section>
  <div class="legend">${Object.entries(KIND).map(([, [l, c]]) => `<span><i class="kdot" style="background:${c}"></i>${l}</span>`).join("")}</div>`;
  const step = CAL.view === "day" ? 1 : CAL.view === "week" ? 7 : 0;
  $("#cPrev").onclick = () => { CAL.date = step ? addDays(d, -step) : new Date(d.getFullYear(), d.getMonth() - 1, 1); pageCalendar(); };
  $("#cNext").onclick = () => { CAL.date = step ? addDays(d, step) : new Date(d.getFullYear(), d.getMonth() + 1, 1); pageCalendar(); };
  $("#cToday").onclick = () => { CAL.date = new Date(); pageCalendar(); };
  main.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { CAL.view = b.dataset.v; store.set("calView", CAL.view); pageCalendar(); });
  main.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { CAL.mine = b.dataset.m === "1"; if (CAL.mine && !S.user) toast("Pick who you are at the top left first"); pageCalendar(); });
  main.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { CAL.date = new Date(b.dataset.day + "T12:00"); CAL.view = "day"; store.set("calView", "day"); pageCalendar(); });
  main.querySelectorAll("[data-cev]").forEach(b => b.onclick = async e => { e.preventDefault(); if (confirm("Delete this entry?")) { await api(`/api/calendar/${b.dataset.cev}/delete?${acctQ()}`, {}); toast("Deleted"); pageCalendar(); } });
  $("#cAdd").onclick = () => bookForm({ day: CAL.view === "month" ? d : sameDay(today, d) || CAL.view === "week" ? new Date() : d, mins: Math.max(H0 * 60, Math.min((H1 - 1) * 60, Math.ceil(minsOfDay(new Date()) / 60) * 60)) });
  // time grid: click to book, drag to move
  const slotTime = (slot, ev) => { const half = ev && ev.offsetY > slot.offsetHeight / 2 ? 30 : 0; return (+slot.dataset.h) * 60 + half; };
  main.querySelectorAll(".tg-slot").forEach(slot => {
    const c = cols[+slot.dataset.ci];
    slot.onclick = ev => bookForm({ day: c.day, mins: slotTime(slot, ev), user: c.user || undefined });
    slot.addEventListener("dragover", ev => { ev.preventDefault(); slot.classList.add("over"); });
    slot.addEventListener("dragleave", () => slot.classList.remove("over"));
    slot.addEventListener("drop", async ev => {
      ev.preventDefault(); slot.classList.remove("over");
      let mv; try { mv = JSON.parse(ev.dataTransfer.getData("application/json") || ev.dataTransfer.getData("text/plain")); } catch { return; }
      const start = new Date(c.day); const m = slotTime(slot, ev); start.setHours(Math.floor(m / 60), m % 60, 0, 0);
      const body = { ...mv, start: start.toISOString(), accountCode: S.account }; if (c.user !== undefined) body.user_id = c.user || null;
      await withClash(() => api(`/api/calendar/move?${acctQ()}`, body), f => api(`/api/calendar/move?${acctQ()}`, { ...body, force: f }), "Moved");
      pageCalendar();
    });
  });
  main.querySelectorAll("[data-mv]").forEach(a => {
    a.addEventListener("dragstart", ev => { const v = a.dataset.mv; ev.dataTransfer.setData("application/json", v); ev.dataTransfer.setData("text/plain", v); ev.dataTransfer.effectAllowed = "move"; a.classList.add("dragging"); });
    a.addEventListener("dragend", () => a.classList.remove("dragging"));
  });
  const wrap = main.querySelector(".tgwrap .tg-body"); if (wrap && CAL.view !== "month") { /* keep the morning in view */ }
}
/** Runs a booking; if someone's double-booked, asks first and then forces it. */
async function withClash(go, force, okMsg) {
  try { await go(); toast(okMsg); return true; }
  catch (e) {
    if (e.status === 409) { if (confirm(`${e.message}\n\nBook it anyway?`)) { try { await force(true); toast(okMsg + " (double-booked)"); return true; } catch (e2) { toast(e2.message); } } return false; }
    toast(e.message); return false;
  }
}
const BOOK_TYPES = [["appointment", "1st appointment", 60], ["survey", "Survey", 60], ["fitting", "Installation", 480], ["snag", "Snag", 60], ["followup", "Follow up appointment", 60], ["custom", "Other", 60]];
async function bookForm({ day, mins = 9 * 60, user, type = "appointment", ref } = {}) {
  let lists; try { lists = await api(`/api/calendar/bookable?${acctQ()}`); } catch (e) { return toast(e.message); }
  const st = { type, user: user || S.user || "", ref: ref || "", name: "", dur: (BOOK_TYPES.find(t => t[0] === type) || [])[2] || 60 };
  const defUser = t => { if (user) return user; const role = t === "fitting" || t === "snag" ? ["Fitter"] : ["Owner", "Surveyor", "Sales"]; const me = S.users.find(u => u.id === S.user); if (me && role.includes(me.role)) return me.id; const u = S.users.find(x => role.includes(x.role)); return u ? u.id : ""; };
  st.user = defUser(st.type);
  const draw = () => {
    const list = lists[st.type] || [];
    modal(`<h3>Book ${new Date(day).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}, ${hhmm(mins)}</h3>
      <form id="bkF">
        <div class="seg bktype" role="group" aria-label="What">${BOOK_TYPES.map(([k, l]) => `<button type="button" data-bt="${k}" aria-pressed="${st.type === k}">${l}</button>`).join("")}</div>
        ${st.type === "custom" ? `<label class="fld"><span>What</span><input type="text" name="title" required placeholder="e.g. Van MOT, trade counter, team meeting"></label>` : `
        <label class="fld"><span>Customer</span><input type="text" name="cust" list="bkList" autocomplete="off" placeholder="${st.type === "appointment" ? "Start typing a name, or type a new one" : "Start typing a name"}" value="${esc(st.name)}" required>
          <datalist id="bkList">${list.map(r => `<option value="${esc(r.name)}">${esc(r.address || "")}</option>`).join("")}</datalist>
          <em id="bkHint">${st.type === "appointment" ? "Not on the system yet? Type their name and they'll be added as a new enquiry." : `${plural(list.length, "customer")} ready for a ${BOOK_TYPES.find(t => t[0] === st.type)[1].toLowerCase()}.`}</em></label>
        <div class="fields" id="bkNew" hidden><label class="fld"><span>Phone</span><input type="text" name="phone" inputmode="tel" placeholder="07…"></label><label class="fld"><span>Address</span><input type="text" name="address" placeholder="Street, town"></label></div>`}
        <div class="fields bk3"><label class="fld"><span>Date</span><input type="date" name="date" value="${isoDay(day)}" required></label><label class="fld"><span>Start</span><input type="time" name="time" value="${hhmm(mins)}" step="900" required></label>
          <label class="fld"><span>How long</span><select class="inp" name="dur">${[[30, "30 mins"], [60, "1 hour"], [90, "1½ hours"], [120, "2 hours"], [180, "3 hours"], [240, "Half day (4h)"], [480, "Full day (8h)"]].map(([v, l]) => `<option value="${v}" ${st.dur === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>
        <label class="fld"><span>Who's going</span><select class="inp" name="user"><option value="">Not decided yet</option>${S.users.map(u => `<option value="${u.id}" ${+st.user === u.id ? "selected" : ""}>${esc(u.name)} · ${esc(u.role)}</option>`).join("")}</select></label>
        <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="submit">Book it</button></div>
      </form>`);
    const f = $("#bkF");
    f.querySelectorAll("[data-bt]").forEach(b => b.onclick = () => { st.type = b.dataset.bt; st.dur = BOOK_TYPES.find(t => t[0] === st.type)[2]; st.user = defUser(st.type); const n = f.querySelector('[name="cust"]'); st.name = n ? n.value : ""; draw(); });
    const cust = f.querySelector('[name="cust"]');
    const match = () => { const v = cust.value.trim().toLowerCase(); return list.find(r => r.name.toLowerCase() === v); };
    if (cust) {
      const upd = () => { const known = match(); const nb = $("#bkNew"); if (nb) nb.hidden = !(st.type === "appointment" && cust.value.trim() && !known); $("#bkHint").textContent = known ? `✓ ${known.name}${known.address ? " · " + known.address : ""}` : st.type === "appointment" ? (cust.value.trim() ? "New customer: they'll be added as an enquiry." : "Not on the system yet? Type their name and they'll be added as a new enquiry.") : "Pick a customer from the list."; };
      cust.oninput = upd; upd(); setTimeout(() => cust.focus(), 30);
    }
    f.onsubmit = async e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      const start = new Date(`${fd.date}T${fd.time}`);
      const body = { type: st.type, start: start.toISOString(), mins: +fd.dur, user_id: fd.user || null, accountCode: S.account };
      if (st.type === "custom") body.title = fd.title;
      else { const m = match(); if (m) body.ref = m.ref; else if (st.type === "appointment") { body.name = fd.cust; body.phone = fd.phone; body.address = fd.address; } else return toast("Pick a customer from the list"); }
      const ok = await withClash(() => api(`/api/calendar/book?${acctQ()}`, body), force => api(`/api/calendar/book?${acctQ()}`, { ...body, force }), "Booked");
      if (ok) { closeModal(); if (location.hash.startsWith("#/calendar")) { CAL.date = start; pageCalendar(); } else route(); }
    };
  };
  draw();
}

/* ============================================================================
   INBOX
   ========================================================================== */
const IN = { folder: "in", q: "" };
async function pageInbox(id) {
  const data = await api(`/api/inbox?${acctQ()}&folder=${IN.folder}&q=${encodeURIComponent(IN.q)}`);
  const st = data.status;
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))} · ${proTag}</div><h1>Sales inbox</h1><p>${st.connected ? `Connected to <b>${esc(st.address)}</b>${st.lastSync ? " · checked " + ago(st.lastSync) : ""}` : "Read and send your sales emails without leaving the app."}</p></div>
    <div class="btns"><input type="search" id="iq" placeholder="Search emails" value="${esc(IN.q)}" style="width:200px">${st.connected ? `<button class="btn" type="button" id="iRef">↻ Check now</button>` : ""}<button class="btn pri" type="button" id="iNew">✉ New email</button></div></div>
  ${st.connected ? (st.lastError ? `<div class="banner">Couldn't check the mailbox: ${esc(st.lastError)}. Check EMAIL_PASSWORD is an app password.</div>` : "")
    : `<div class="banner">${S.account === st.demoAccount && !st.configured ? `These are <b>demo emails</b>. To connect a real mailbox, add your email app password in Render (see your setup checklist). Then this shows your real inbox.` : `These are <b>demo emails</b>. In the demo, the real mailbox is connected to ${esc(acctName(st.demoAccount))}.`}</div>`}
  <div class="inbox">
    <section class="card ilist"><div class="seg" style="margin:10px"><button type="button" data-f="in" aria-pressed="${IN.folder === "in"}">Inbox ${data.unread ? `<span class="badge">${data.unread}</span>` : ""}</button><button type="button" data-f="out" aria-pressed="${IN.folder === "out"}">Sent</button></div>
      <div class="list">${data.emails.map(e => `<a class="li mailrow ${e.unread ? "unread" : ""} ${+id === e.id ? "on" : ""}" href="#/inbox/${e.id}"><div class="grow"><b>${esc(IN.folder === "out" ? "To: " + e.to_addr : e.from_name || e.from_addr)}</b><span><b style="font-weight:600;color:var(--fg)">${esc(e.subject)}</b> · ${esc(e.preview)}</span>${e.lead_name ? `<span class="tag" style="align-self:flex-start;margin-top:3px">${esc(e.lead_name)}</span>` : ""}${e.status && !["received", "sent"].includes(e.status) ? `<span class="muted" style="font-size:12px">Not sent: ${esc(e.status.replace("_", " "))}</span>` : ""}</div><span class="muted" style="font-size:12px;white-space:nowrap">${ago(e.date)}</span></a>`).join("") || '<div class="empty">No emails here.</div>'}</div></section>
    <section class="card ireader" id="reader">${id ? '<div class="empty">Loading…</div>' : '<div class="empty">Pick an email to read it.</div>'}</section>
  </div>`;
  main.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { IN.folder = b.dataset.f; location.hash = "#/inbox"; pageInbox(); });
  $("#iNew").onclick = () => composeEmail();
  if ($("#iRef")) $("#iRef").onclick = async () => { $("#iRef").disabled = true; await api(`/api/inbox?${acctQ()}&refresh=1`); pageInbox(id); };
  const iq = $("#iq"); iq.oninput = () => { clearTimeout(iq._t); iq._t = setTimeout(() => { IN.q = iq.value; pageInbox(id).then(() => { const x = $("#iq"); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }); }, 300); };
  if (id) {
    const e = await api(`/api/inbox/${id}?${acctQ()}`);
    const leads = (await leadApi("")).leads;
    $("#reader").innerHTML = `<div class="pad"><h2 style="padding:0;margin:0 0 4px;font-size:22px">${esc(e.subject)}</h2>
      <p class="muted" style="margin:0 0 10px">${e.direction === "out" ? "To " + esc(e.to_addr) : `From <b style="color:var(--fg)">${esc(e.from_name || "")}</b> &lt;${esc(e.from_addr)}&gt;`} · ${new Date(e.date).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
      <div class="inline" style="margin-bottom:12px"><label class="muted" style="font-size:13px;font-weight:700">Customer</label><select class="inp" id="iLink" style="max-width:260px"><option value="">Not linked</option>${leads.map(l => `<option value="${l.ref}" ${l.ref === e.lead_ref ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select>${e.lead_ref ? `<a class="btn sm" href="#/leads/${e.lead_ref}">Open customer</a>` : `<button class="btn sm" type="button" id="iMake">+ Add as new enquiry</button>`}</div>
      <div class="mailbody">${esc(e.body)}</div>
      ${e.direction === "in" ? `<form id="rF" style="margin-top:14px"><label class="fld"><span>Reply</span><textarea name="body" rows="5">Hi ${esc(firstName(e.from_name))},\n\n\n\nThanks,\n${esc(userName(S.user) || acctName(S.account))}</textarea></label><div style="text-align:right"><button class="btn pri">✉ Send reply</button></div></form>` : ""}</div>`;
    $("#iLink").onchange = async ev => { await api(`/api/inbox/${id}/link?${acctQ()}`, { leadRef: ev.target.value, accountCode: S.account }); toast(ev.target.value ? "Linked to the customer" : "Unlinked"); pageInbox(id); };
    if ($("#iMake")) $("#iMake").onclick = async () => { try { const l = await api(`/api/leads?${acctQ()}`, { accountCode: S.account, name: e.from_name || e.from_addr, email: e.from_addr, source: /checkatrade/i.test(e.from_addr) ? "Checkatrade" : "Website", note: `From email "${e.subject}":\n${e.body.slice(0, 1500)}` }); await api(`/api/inbox/${id}/link?${acctQ()}`, { leadRef: l.ref, accountCode: S.account }); toast("Added as a new enquiry"); location.hash = `#/leads/${l.ref}`; } catch (er) { toast(er.message); } };
    if ($("#rF")) $("#rF").onsubmit = async ev => { ev.preventDefault(); try { const r = await api(`/api/inbox/send?${acctQ()}`, { accountCode: S.account, to: e.from_addr, subject: /^re:/i.test(e.subject) ? e.subject : "Re: " + e.subject, body: new FormData(ev.target).get("body"), leadRef: e.lead_ref }); toast(r.sent ? "Reply sent" : `Saved, not sent: ${r.reason}`); pageInbox(id); } catch (er) { toast(er.message); } };
  }
}
async function composeEmail(pre = {}) {
  const leads = (await leadApi("")).leads.filter(l => l.email);
  modal(`<h3>New email</h3><form id="cmF"><label class="fld"><span>Customer (optional)</span><select class="inp" name="leadRef" id="cmLead"><option value="">Not a customer</option>${leads.map(l => `<option value="${l.ref}" data-email="${esc(l.email)}">${esc(l.name)}</option>`).join("")}</select></label>
    <label class="fld"><span>To</span><input type="text" name="to" id="cmTo" required value="${esc(pre.to || "")}"></label><label class="fld"><span>Subject</span><input type="text" name="subject" required></label>
    <label class="fld"><span>Message</span><textarea name="body" rows="8"></textarea></label>
    <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri">Send</button></div></form>`);
  $("#cmLead").onchange = e => { const o = e.target.selectedOptions[0]; if (o && o.dataset.email) $("#cmTo").value = o.dataset.email; };
  $("#cmF").onsubmit = async e => { e.preventDefault(); try { const r = await api(`/api/inbox/send?${acctQ()}`, { ...Object.fromEntries(new FormData(e.target)), accountCode: S.account }); closeModal(); toast(r.sent ? "Email sent" : `Saved, not sent: ${r.reason}`); if (location.hash.startsWith("#/inbox")) pageInbox(); } catch (er) { toast(er.message); } };
}

/* ============================================================================
   SOCIAL POSTS
   ========================================================================== */
const SOC = { jobs: [] };
async function pageSocial() {
  const d = await api(`/api/social?${acctQ()}`);
  const drafts = d.posts.filter(p => p.status === "draft"), sched = d.posts.filter(p => ["scheduled", "failed"].includes(p.status)), done = d.posts.filter(p => p.status === "published");
  if (!SOC.jobs.length) SOC.jobs = [{ note: "", photos: [], fileIds: [], thumbs: [] }];
  const tomorrow = isoDay(addDays(new Date(), 1));
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))} · ${proTag}</div><h1>Social posts</h1><p>Add photos from up to 10 jobs. The assistant writes a post for each, and they go out on Facebook and Instagram on your schedule.</p></div></div>
  ${d.status.connected ? `<div class="banner" style="background:var(--ok-soft);color:var(--ok)">✓ Connected: Facebook${d.status.instagram ? " and Instagram" : ""}. Scheduled posts go out automatically.</div>`
    : `<div class="banner">Facebook and Instagram aren't connected yet, so you can write and schedule posts but they won't go out until they're connected. We'll set this up together.</div>`}
  <section class="card"><h2>1 · Add your jobs <span class="muted" style="font:500 13px var(--body)">${SOC.jobs.length} of 10</span></h2><div class="pad">
    <div class="sjobs">${SOC.jobs.map((j, i) => `<div class="sjob"><div class="sthumbs">${j.thumbs.map((t, k) => `<span><img src="${t}" alt=""><button type="button" class="rm" data-rp="${i}:${k}">×</button></span>`).join("")}<button type="button" class="addph" data-ph="${i}">📷<br>${j.thumbs.length ? "More" : "Add photos"}</button></div>
      <input type="text" data-note="${i}" value="${esc(j.note)}" placeholder="Optional: what was the job? e.g. ${S.cat.trade && S.cat.trade.key === "roofing" ? "Full re-roof in slate, Morecambe" : "Anthracite windows and a black door, Chorle"}y">
      <button type="button" class="rm" data-rj="${i}" aria-label="Remove job">×</button></div>`).join("")}</div>
    <div class="btns" style="margin-top:10px">${SOC.jobs.length < 10 ? `<button type="button" class="btn" id="sAdd">+ Another job</button>` : ""}<button type="button" class="btn acc" id="sGo">✨ Write my posts</button></div>
    ${d.suggestions.length ? `<div class="sec-h" style="padding:14px 0 6px;font-size:16px">After photos from your fitters</div><div class="sugg">${d.suggestions.map(s => `<button type="button" data-sug="${s.ref}"><img src="${s.photos[0].url}" alt=""><span>${esc(s.name)}<br><small class="muted">${plural(s.photos.length, "photo")}</small></span></button>`).join("")}</div>` : ""}
  </div></section>
  ${drafts.length ? `<section class="card" style="margin-top:14px"><h2>2 · Check your posts <span class="muted" style="font:500 13px var(--body)">${plural(drafts.length, "draft")}${d.ai ? "" : " · basic wording until the Claude key is added"}</span></h2><div class="pad"><div class="posts">${drafts.map(postCard).join("")}</div>
    <div class="schedbox"><b>3 · Schedule them</b><div class="inline" style="margin-top:6px"><label>Start <input type="date" id="sStart" value="${tomorrow}" class="inp"></label><label>at <input type="time" id="sTime" value="${esc(d.settings.time)}" class="inp"></label>
      <label>every <select id="sEvery" class="inp">${[1, 2, 3, 7].map(n => `<option value="${n}" ${+d.settings.every === n ? "selected" : ""}>${n === 1 ? "day" : n === 7 ? "week" : n + " days"}</option>`).join("")}</select></label><button type="button" class="btn pri" id="sSched">📅 Schedule all ${drafts.length}</button></div></div></div></section>` : ""}
  ${sched.length ? `<section class="card" style="margin-top:14px"><h2>Scheduled</h2><div class="pad"><div class="posts">${sched.map(postCard).join("")}</div></div></section>` : ""}
  ${done.length ? `<section class="card" style="margin-top:14px"><h2>Posted</h2><div class="pad"><div class="posts">${done.map(postCard).join("")}</div></div></section>` : ""}`;
  const redraw = () => pageSocial();
  main.querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => { const j = SOC.jobs[+b.dataset.ph]; const fs = await pickFiles({ multiple: true }); fs.slice(0, 10 - j.thumbs.length).forEach(f => { j.photos.push(f.dataUrl); j.thumbs.push(f.dataUrl); }); redraw(); });
  main.querySelectorAll("[data-rp]").forEach(b => b.onclick = () => { const [i, k] = b.dataset.rp.split(":").map(Number); const j = SOC.jobs[i]; const t = j.thumbs[k]; j.thumbs.splice(k, 1); const pi = j.photos.indexOf(t); if (pi >= 0) j.photos.splice(pi, 1); else j.fileIds.splice(k - j.photos.length, 1); redraw(); });
  main.querySelectorAll("[data-note]").forEach(i => i.oninput = () => (SOC.jobs[+i.dataset.note].note = i.value));
  main.querySelectorAll("[data-rj]").forEach(b => b.onclick = () => { SOC.jobs.splice(+b.dataset.rj, 1); redraw(); });
  if ($("#sAdd")) $("#sAdd").onclick = () => { SOC.jobs.push({ note: "", photos: [], fileIds: [], thumbs: [] }); redraw(); };
  main.querySelectorAll("[data-sug]").forEach(b => b.onclick = () => {
    const s = d.suggestions.find(x => x.ref === b.dataset.sug); if (SOC.jobs.length >= 10) return toast("That's 10 jobs");
    const empty = SOC.jobs.find(j => !j.thumbs.length); const j = empty || (SOC.jobs.push({ note: "", photos: [], fileIds: [], thumbs: [] }), SOC.jobs[SOC.jobs.length - 1]);
    j.leadRef = s.ref; j.note = j.note || `${s.name.split(" ").pop()} job, ${s.address.split(",").pop().trim()}`; s.photos.forEach(p => { j.fileIds.push(p.id); j.thumbs.push(p.url); }); redraw();
  });
  $("#sGo").onclick = async () => {
    const jobs = SOC.jobs.filter(j => j.thumbs.length); if (!jobs.length) return toast("Add photos for at least one job");
    const b = $("#sGo"); b.disabled = true; b.textContent = `Writing ${plural(jobs.length, "post")}…`;
    try { await api(`/api/social/draft?${acctQ()}`, { accountCode: S.account, jobs: jobs.map(j => ({ note: j.note, photos: j.photos, fileIds: j.fileIds, leadRef: j.leadRef })) }); SOC.jobs = []; toast("Posts written. Check them below"); redraw(); } catch (e) { toast(e.message); b.disabled = false; b.textContent = "✨ Write my posts"; }
  };
  if ($("#sSched")) $("#sSched").onclick = async () => { try { const r = await api(`/api/social/schedule?${acctQ()}`, { accountCode: S.account, start: $("#sStart").value, time: $("#sTime").value, every: $("#sEvery").value }); toast(`${plural(r.scheduled, "post")} scheduled. They're on your calendar`); redraw(); } catch (e) { toast(e.message); } };
  main.querySelectorAll("[data-cap]").forEach(t => t.onchange = async () => { await api(`/api/social/${t.dataset.cap}?${acctQ()}`, { accountCode: S.account, caption: t.value }); toast("Saved"); });
  main.querySelectorAll("[data-when]").forEach(t => t.onchange = async () => { await api(`/api/social/${t.dataset.when}?${acctQ()}`, { accountCode: S.account, scheduled_at: t.value ? new Date(t.value).toISOString() : "" }); toast("Saved"); redraw(); });
  main.querySelectorAll("[data-pub]").forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = "Posting…"; try { await api(`/api/social/${b.dataset.pub}/publish?${acctQ()}`, { accountCode: S.account }); toast("Posted"); } catch (e) { toast(e.message); } redraw(); });
  main.querySelectorAll("[data-delp]").forEach(b => b.onclick = async () => { if (confirm("Delete this post?")) { await api(`/api/social/${b.dataset.delp}/delete?${acctQ()}`, { accountCode: S.account }); redraw(); } });
}
function postCard(p) {
  return `<div class="post"><div class="pphotos">${p.photos.slice(0, 4).map(ph => `<img src="${ph.url}" alt="">`).join("")}${p.photos.length > 4 ? `<span>+${p.photos.length - 4}</span>` : ""}</div>
    <div class="pbody">${p.status === "published" ? `<p class="pcap">${esc(p.caption)}</p><span class="pill st-won">Posted ${fmtDate(p.published_at)}</span>`
      : `<textarea data-cap="${p.id}" rows="5">${esc(p.caption)}</textarea>
      <div class="inline" style="margin-top:6px">${p.status !== "draft" ? `<input type="datetime-local" class="inp" data-when="${p.id}" value="${localInput(p.scheduled_at)}">` : ""}
        ${p.status === "failed" ? `<span class="pill st-lost" title="${esc(p.error || "")}">Failed: ${esc((p.error || "").slice(0, 60))}</span>` : p.status === "scheduled" ? `<span class="pill st-sent">Scheduled</span>` : ""}
        <button type="button" class="btn sm" data-pub="${p.id}">Post now</button><button type="button" class="rm" data-delp="${p.id}" aria-label="Delete">×</button></div>`}</div></div>`;
}

/* ============================================================================
   MY DAY (fitter's view)
   ========================================================================== */
const MD = { date: new Date(), all: false };
async function pageMyDay() {
  if (isFitter()) return pageFitterDay();
  const who = MD.all ? null : S.user;
  const jobs = await api(`/api/myday?${acctQ()}&date=${isoDay(MD.date)}${who ? "&user=" + who : ""}`);
  const me = S.users.find(u => u.id === S.user);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>${MD.all || !me ? "Today's jobs" : esc(firstName(me.name)) + "'s day"}</h1><p>${MD.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · ${plural(jobs.length, "job")}</p></div>
    <div class="btns"><button class="btn" type="button" id="mPrev">‹</button><button class="btn" type="button" id="mToday">Today</button><button class="btn" type="button" id="mNext">›</button>
      <div class="seg"><button type="button" data-a="0" aria-pressed="${!MD.all}">Mine</button><button type="button" data-a="1" aria-pressed="${MD.all}">Everyone</button></div></div></div>

  <div class="grid">${jobs.map(j => `<section class="card job"><div class="pad">
    <div class="jobhead"><div><span class="pill st-${j.visit === "Fitting" ? "won" : j.visit === "Survey" ? "sent" : "lost"}">${j.visit}</span> <b class="muted">${new Date(j.visitAt).getHours() ? fmtTime(j.visitAt) : "All day"}${j.fitter ? " · " + esc(j.fitter.name) : ""}</b>
      <h2 style="padding:4px 0 0;font-size:24px">${esc(j.name)}</h2><p class="muted" style="margin:0">${esc(j.address)}${j.postcode ? ", " + esc(j.postcode) : ""}</p></div>
      <div class="btns"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(j.address + " " + (j.postcode || ""))}" target="_blank" rel="noopener">🧭 Directions</a>${j.phone ? `<a class="btn" href="${telHref(j.phone)}">☎ Call</a>` : ""}</div></div>
    ${j.access_notes ? `<div class="access">🔑 ${esc(j.access_notes)}</div>` : ""}
    ${j.quote && j.quote.areas ? `<details class="jobspec" open><summary><b>What we're doing</b> (${plural(j.quote.areas.length, "area")})</summary>${j.quote.areas.map((a, i) => `<div class="specrow"><b>${i + 1}. ${esc(a.location || "Area")} · ${esc(a.job)}${a.area ? ` · ${a.area} m²` : ""}</b><span>${a.lines.map(x => `${esc(x.label)} (${x.qty}${{ m2: " m²", m: " m", day: " days" }[x.unit] || ""})`).join(" · ")}</span>${a.notes ? `<em>${esc(a.notes)}</em>` : ""}</div>`).join("")}</details>`
      : j.order_spec ? `<details class="jobspec" open><summary><b>What we're fitting</b> (${plural(j.order_spec.items.length, "item")})</summary>${j.order_spec.items.map((it, i) => `<div class="specrow"><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""} · ${it.w}×${it.h}mm</b><span>${esc(it.desc || "")}</span><span class="muted">${[it.colourOut && it.colourOut + " / " + it.colourIn, it.glass, it.handle && it.handle + " handles", it.hinges, it.sill !== "None" && it.sill && it.sill + " sill", it.trickleVents !== "None" && it.trickleVents].filter(Boolean).map(esc).join(" · ")}</span>${it.notes ? `<em>${esc(it.notes)}</em>` : ""}</div>`).join("")}</details>`
      : j.survey.length ? `<details class="jobspec"><summary><b>Survey</b> (${plural(j.survey.length, "opening")})</summary>${j.survey.map((o, i) => `<div class="specrow"><b>${i + 1}. ${esc(o.location)}</b><span>${o.w}×${o.h}mm${o.notes ? " · " + esc(o.notes) : ""}</span></div>`).join("")}</details>` : ""}
    ${j.files.filter(f => /^image/.test(f.mime) && ["photo", "after", "snag"].includes(f.kind)).length ? `<div class="jobphotos">${j.files.filter(f => /^image/.test(f.mime) && ["photo", "after", "snag"].includes(f.kind)).slice(0, 8).map(f => `<a href="${f.url}" target="_blank"><img src="${f.url}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
    ${j.snags.filter(s => !s.done_at).length ? `<div class="access" style="background:var(--bad-soft);color:var(--bad)">⚑ Snags: ${j.snags.filter(s => !s.done_at).map(s => esc(s.text)).join(" · ")}</div>` : ""}
    <div class="btns" style="margin-top:12px">${j.sign_off ? `<span class="pill st-won">✓ Signed off by ${esc(j.sign_off.name || "customer")}</span>` : j.visit !== "Survey" ? `<button class="btn ok" type="button" data-so="${j.ref}">✍ Customer sign-off</button>` : `<button class="btn pri" type="button" data-sv="${j.ref}">📐 Survey sheet</button>`}
      <button class="btn" type="button" data-sn="${j.ref}">⚑ Log a snag</button><button class="btn" type="button" data-ph="${j.ref}">📷 Add photos</button><a class="btn" href="#/leads/${j.ref}">Open job</a></div>
  </div></section>`).join("") || `<div class="card empty">No jobs ${MD.all ? "" : "for you "}on this day.${MD.all ? "" : ' <button class="btn sm" type="button" data-a="1">See everyone\'s</button>'}</div>`}</div>`;
  $("#mPrev").onclick = () => { MD.date = addDays(MD.date, -1); pageMyDay(); };
  $("#mNext").onclick = () => { MD.date = addDays(MD.date, 1); pageMyDay(); };
  $("#mToday").onclick = () => { MD.date = new Date(); pageMyDay(); };
  main.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { MD.all = b.dataset.a === "1"; pageMyDay(); });
  const J = ref => jobs.find(x => x.ref === ref);
  main.querySelectorAll("[data-so]").forEach(b => b.onclick = () => signOffForm(J(b.dataset.so), pageMyDay));
  main.querySelectorAll("[data-sn]").forEach(b => b.onclick = () => snagForm(J(b.dataset.sn), pageMyDay));
  main.querySelectorAll("[data-sv]").forEach(b => b.onclick = () => surveyForm(J(b.dataset.sv)));
  main.querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => { const fs = await pickFiles({ multiple: true }); for (const f of fs) await leadApi(`/${b.dataset.ph}/files`, { kind: "photo", name: f.name, dataUrl: f.dataUrl }); if (fs.length) { toast("Photos added"); pageMyDay(); } });
}

/* ============================================================================
   REPORTS: where the work comes from
   ========================================================================== */
const REP = { days: 365 };
async function pageReports() {
  const r = await api(`/api/reports/sources?${acctQ()}&days=${REP.days}`);
  const max = Math.max(1, ...r.sources.map(s => s.wonValue));
  const best = r.sources.filter(s => s.won).sort((a, b) => (b.winRate || 0) - (a.winRate || 0))[0];
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>Where your work comes from</h1><p>Enquiries, wins and money by lead source, so you know where to spend on marketing.</p></div>
    <div class="seg">${[[90, "3 months"], [180, "6 months"], [365, "12 months"]].map(([d, l]) => `<button type="button" data-days="${d}" aria-pressed="${REP.days === d}">${l}</button>`).join("")}</div></div>
  <div class="grid g4">
    <div class="card kpi"><small>Enquiries</small><b>${r.totals.enquiries}</b><span>in this period</span></div>
    <div class="card kpi"><small>Jobs won</small><b>${r.totals.won}</b><span>${gbp0(r.totals.wonValue)}</span></div>
    <div class="card kpi"><small>Win rate</small><b>${r.totals.winRate == null ? "–" : Math.round(r.totals.winRate * 100) + "%"}</b><span>of decided deals</span></div>
    <div class="card kpi"><small>Best converting</small><b style="font-size:26px">${best ? esc(best.source) : "–"}</b><span>${best ? Math.round(best.winRate * 100) + "% win rate" : "not enough data yet"}</span></div>
  </div>
  <section class="card" style="margin-top:14px"><h2>By source</h2><div class="tablewrap"><table><thead><tr><th>Source</th><th class="r">Enquiries</th><th class="r">Won</th><th class="r">Lost</th><th class="r">Win rate</th><th class="r">Average job</th><th style="width:34%">Money won</th></tr></thead><tbody>
    ${r.sources.map(s => `<tr><td><b>${esc(s.source)}</b></td><td class="r num">${s.enquiries}</td><td class="r num">${s.won}</td><td class="r num">${s.lost}</td><td class="r num">${s.winRate == null ? "–" : Math.round(s.winRate * 100) + "%"}</td><td class="r num">${s.won ? gbp0(s.avg) : "–"}</td>
      <td><div class="bar"><i style="width:${Math.round(s.wonValue / max * 100)}%"></i><span class="num">${gbp0(s.wonValue)}</span></div></td></tr>`).join("") || '<tr><td colspan="7" class="empty">No enquiries in this period.</td></tr>'}
  </tbody></table></div></section>
  <p class="muted" style="font-size:13px">Tip: always pick "Where they found you" when you add an enquiry. Website form enquiries are tagged automatically.</p>`;
  main.querySelectorAll("[data-days]").forEach(b => b.onclick = () => { REP.days = +b.dataset.days; pageReports(); });
}

/* ============================================================================
   SETTINGS
   ========================================================================== */
const SET = { tpl: "fu1" };
const CO_FIELDS_ROOF = [["name", "Company name"], ["address", "Address"], ["phone", "Office phone"], ["mobile", "Mobile"], ["website", "Website"], ["quoteEmail", "Quotes email"],
  ["merchantName", "Your merchant"], ["merchantEmail", "Merchant's email (materials orders)"], ["companyNo", "Company number"], ["vatNo", "VAT number"], ["fensa", "Trade scheme / membership"],
  ["guarantee", "Guarantee"], ["leadTime", "Lead time (quotes)"], ["validDays", "Quotes valid for (days)"], ["paymentTerms", "Payment terms"], ["depositValue", "Deposit %"],
  ["bankName", "Bank account name (on invoices)"], ["sortCode", "Sort code"], ["accountNo", "Account number"]];
const CO_FIELDS = [["name", "Company name"], ["address", "Address"], ["postAddress", "Correspondence address"], ["phone", "Office phone"], ["mobile", "Mobile"], ["website", "Website"],
  ["quoteEmail", "Quotes email"], ["ordersEmail", "Order acknowledgements to"], ["supplierOrdersTo", "Direct Trade orders go to"], ["companyNo", "Company number"], ["vatNo", "VAT number"], ["fensa", "FENSA number"], ["hip", "HIP number"],
  ["guarantee", "Guarantee"], ["leadTime", "Lead time (quotes)"], ["validDays", "Quotes guaranteed for (days)"], ["paymentTerms", "Payment terms"], ["depositValue", "Deposit %"]];
async function paintCompany() {
  const box = $("#coBox"); if (!box) return;
  const c = await api("/api/company");
  box.innerHTML = `<div class="fields" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">${(S.cat.trade && S.cat.trade.key === "roofing" ? CO_FIELDS_ROOF : CO_FIELDS).map(([k, l]) => `<label class="fld"><span>${l}</span><input type="text" data-co="${k}" value="${esc(c[k] == null ? "" : c[k])}"></label>`).join("")}</div>
    <label class="fld"><span>Terms and conditions (printed on invoices)</span><textarea data-co="terms" rows="4">${esc(c.terms || "")}</textarea></label>
    <button class="btn pri" type="button" id="coSave">Save company details</button>`;
  $("#coSave").onclick = async () => { try { await api("/api/company", Object.fromEntries([...box.querySelectorAll("[data-co]")].map(i => [i.dataset.co, i.value]))); toast("Company details saved"); } catch (e) { toast(e.message); } };
}
async function paintLogins() {
  paintCompany();
  const el = $("#loginList"); if (!el) return;
  const me = await api("/api/auth/me");
  if (!me.people) { el.innerHTML = `<p class="muted">Only the office can manage logins.</p>`; return; }
  el.innerHTML = me.people.map(p => `<div class="li"><div class="grow"><b>${esc(p.name)}</b><span>${esc(p.role)} · ${p.status === "set" ? "Password set" : p.status === "code" ? "Setup code waiting" : "No login yet"}</span></div>${p.name !== me.name ? `<button class="btn sm" type="button" data-code="${esc(p.name)}">${p.status === "set" ? "Reset" : "Setup code"}</button>` : `<span class="muted" style="font-size:12px">You</span>`}</div>`).join("");
  el.querySelectorAll("[data-code]").forEach(b => b.onclick = async () => {
    try { const r = await api("/api/auth/code", { name: b.dataset.code });
      const msg = `Hi ${r.name}, your ${(S.co || {}).name || "app"} setup code is ${r.code}. Go to ${location.origin}/login, pick your name, enter the code and choose your password. The code lasts 48 hours.`;
      const wa = String(r.phone || "").replace(/\D/g, "").replace(/^0/, "44");
      modal(`<h3>Setup code for ${esc(r.name)}</h3><p style="font:700 34px var(--display);letter-spacing:.12em;margin:6px 0">${r.code}</p><p class="muted">Give them this code. It works once and lasts 48 hours.</p>
        <div class="btns" style="justify-content:flex-end">${wa ? `<a class="btn wa" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Send by WhatsApp</a>` : ""}<button class="btn" type="button" id="cpC">Copy message</button><button class="btn pri" type="button" data-close>Done</button></div>`);
      $("#cpC").onclick = () => copy(msg); paintLogins();
    } catch (e) { toast(e.message); } });
}
async function pageSettings() {
  const [s, integ, users] = await Promise.all([api(`/api/settings?${acctQ()}`), api(`/api/integrations?${acctQ()}`), api(`/api/users?${acctQ()}`)]);
  S.integrations = integ; S.users = users;
  const t = s.templates[SET.tpl];
  const enqUrl = `${location.origin}/enquire/${S.account}`;
  const p = s.price;
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc((S.co || {}).name || "")}</div><h1>Settings</h1><p>Company details, quote terms, messages, team, logins and connections.</p></div><div class="btns"><a class="btn" href="#/prices">Products &amp; prices →</a></div></div>
  <section class="card" style="margin-bottom:14px"><h2>Company and quote terms <span class="muted" style="font:500 13px var(--body)">on every quote, order form and invoice</span></h2><div class="pad" id="coBox"><p class="muted">Loading…</p></div></section>
  <div class="grid g2">
    <section class="card"><h2>Connections</h2><div class="pad"><div class="conns">
      ${[["AI assistant (Claude)", integ.ai, "Writes invoices, posts and tidies voice notes. Add ANTHROPIC_API_KEY in Render."],
        ["Email", integ.email.connected, integ.email.connected ? `Connected: ${esc(integ.email.address)}` : integ.email.configured ? `In the demo, email is connected to ${esc(acctName(integ.email.demoAccount))}` : "Add EMAIL_ADDRESS and EMAIL_PASSWORD (an app password) in Render."],
        ["Facebook & Instagram", integ.social.connected, integ.social.connected ? `Connected${integ.social.instagram ? " (Facebook + Instagram)" : " (Facebook)"}` : "We'll connect these together. It needs a Page token from Meta."],
        ["WhatsApp bot", S.cfg.whatsapp, S.cfg.whatsapp ? "Live" : "Add the WhatsApp settings from Meta in Render."]].map(([n, ok, sub]) => `<div class="conn"><i class="dot ${ok ? "on" : ""}" style="background:${ok ? "#3ad07f" : "#c4ccd1"}"></i><div><b>${n}</b><span>${sub}</span></div></div>`).join("")}
    </div></div></section>
    <section class="card"><h2>Automation</h2><div class="pad">
      <label class="fld chk"><input type="checkbox" id="aFu" ${s.autoFollowUps ? "checked" : ""}> <b>Send follow-up emails automatically</b></label>
      <div class="inline" style="margin:0 0 12px 26px;font-size:14px">Follow up 1 after <input type="text" id="fd1" value="${s.followDays.quoted}" style="width:48px"> days, then <input type="text" id="fd2" value="${s.followDays.fu1}" style="width:48px"> and <input type="text" id="fd3" value="${s.followDays.fu2}" style="width:48px"> days</div>
      <label class="fld chk"><input type="checkbox" id="aUp" ${s.autoUpdates ? "checked" : ""}> <b>Email customers at each stage</b> <span class="muted">(order placed, fitting date, fitted, thank you + review)</span></label>
      <div style="border-top:1px solid var(--line);margin:12px 0 10px;padding-top:12px"><b>Invoices</b></div>
      <label class="fld chk"><input type="checkbox" id="aiDep" ${s.autoInvoices.deposit ? "checked" : ""}> <b>Deposit invoice when a job is won</b> <span class="muted">(deposit % from Company details, due in <input type="text" id="aiDepD" value="${s.autoInvoices.depositDays}" style="width:44px"> days)</span></label>
      <label class="fld chk"><input type="checkbox" id="aiFin" ${s.autoInvoices.final ? "checked" : ""}> <b>Final invoice when the job is signed off</b> <span class="muted">(built from the quote, less what's been paid, due in <input type="text" id="aiFinD" value="${s.autoInvoices.dueDays}" style="width:44px"> days)</span></label>
      <label class="fld chk"><input type="checkbox" id="aiSend" ${s.autoInvoices.send ? "checked" : ""}> <b>Email invoices to the customer automatically</b> <span class="muted">(untick to check each one first)</span></label>
      <label class="fld chk"><input type="checkbox" id="aiRem" ${s.autoInvoices.reminders ? "checked" : ""}> <b>Chase late payments</b> <span class="muted">(a polite reminder the day after it's due, a firmer one after 7 days)</span></label>
      <label class="fld" style="margin-top:12px"><span>Google review link</span><input type="text" id="revLink" value="${esc(s.reviewLink)}" placeholder="https://g.page/r/…/review"></label>
      <p class="muted" style="font-size:13px;margin:-4px 0 8px">In Google, search your business name, then click <b>Ask for reviews</b> and copy the link.</p>
      <button class="btn pri" type="button" id="autoSave">Save</button></div></section>
  </div>
  <section class="card" style="margin-top:14px"><h2>Your messages <span class="muted" style="font:500 13px var(--body)">used for automatic emails, and the WhatsApp button</span></h2><div class="pad">
    <div class="seg tabs" style="flex-wrap:wrap;margin-bottom:10px">${Object.entries(S.crm.templates).map(([k, lab]) => `<button type="button" data-tpl="${k}" aria-pressed="${SET.tpl === k}">${esc(lab)}</button>`).join("")}</div>
    <label class="fld"><span>Subject</span><input type="text" id="tSub" value="${esc(t.subject)}"></label>
    <label class="fld"><span>Message</span><textarea id="tBody" rows="9">${esc(t.body)}</textarea></label>
    <p class="muted" style="font-size:13px;margin:-4px 0 10px">These fill in automatically: ${["first_name", "name", "items", "price", "address", "fit_date", "sender", "company", "company_phone", "review_link"].map(x => `<code class="tk">{${x}}</code>`).join(" ")}</p>
    <div class="btns"><button class="btn pri" type="button" id="tSave">Save message</button><button class="btn" type="button" id="tTest">Send a test to my email</button></div></div></section>
  <div class="grid g2" style="margin-top:14px">
    ${S.cat.trade && S.cat.trade.key === "roofing" ? `<section class="card"><h2>Prices</h2><div class="pad"><p class="muted" style="margin:0 0 10px">Your prices come from your price list: what each line costs you and what you charge.</p><a class="btn pri" href="#/prices">Open the price list</a></div></section><section class="card" hidden>` : `<section class="card">`}<h2>Price builder</h2><div class="pad"><p class="muted" style="margin:0 0 10px">Set these once. Every supplier quote turns into a suggested homeowner price (supply + fitting + extras + margin + VAT).</p>
      <div class="pgrid">${[["window", "Fitting per window"], ["door", "Fitting per front door"], ["french", "Fitting per pair of French doors"], ["bifold", "Fitting per bi-fold set"], ["disposal", "Waste removal per job"], ["extras", "Other extras per job"]].map(([k, l]) => `<label class="fld"><span>${l} £</span><input type="text" inputmode="decimal" data-p="${k}" value="${p[k]}"></label>`).join("")}
        <label class="fld"><span>Your margin %</span><input type="text" inputmode="decimal" data-p="margin" value="${p.margin}"></label><label class="fld"><span>Deposit on proposals %</span><input type="text" inputmode="decimal" data-p="depositPct" value="${p.depositPct}"></label></div>
      <div class="msg" style="background:var(--soft)" id="pEx"></div>
      <div class="btns" style="margin-top:10px"><button class="btn pri" type="button" id="pSave">Save prices</button></div></div></section>
    <section class="card"><h2>Team</h2><div class="pad"><div class="list">${users.map(u => `<div class="li"><i class="kdot" style="background:${u.colour}"></i><div class="grow"><b>${esc(u.name)}</b><span>${esc(u.role)}${u.phone ? " · " + esc(u.phone) : ""}</span></div><button class="rm" type="button" data-du="${u.id}" aria-label="Remove">×</button></div>`).join("")}</div>
      <form id="uF" class="inline" style="margin-top:10px"><input type="text" name="name" placeholder="Name" required><select class="inp" name="role">${S.crm.roles.map(r => `<option ${r === "Fitter" ? "selected" : ""}>${r}</option>`).join("")}</select><input type="text" name="phone" placeholder="Mobile" style="max-width:150px"><button class="btn">Add</button></form>
      <p class="muted" style="font-size:13px;margin:8px 0 0">New people need a setup code (Logins, below) before they can log in.</p></div></section>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <section class="card"><h2>Website enquiry form</h2><div class="pad"><p class="muted" style="margin:0 0 8px">Put this on your website or Facebook page. Every enquiry lands in Prospects as "Website form".</p>
      <div class="linkbox"><code>${esc(enqUrl)}</code><button class="btn sm" type="button" id="eCopy">Copy link</button></div>
      <label class="fld"><span>Or paste this into your website to show the form</span><textarea rows="3" readonly id="eEmbed">&lt;iframe src="${esc(enqUrl)}" style="width:100%;height:900px;border:0" title="Get a free quote"&gt;&lt;/iframe&gt;</textarea></label>
      <a class="btn" href="${esc(enqUrl)}" target="_blank" rel="noopener">Preview the form</a></div></section>
    <section class="card"><h2>Logins</h2><div class="pad"><p class="muted" style="margin:0 0 8px">Everyone logs in with their own name and password. Make a setup code for anyone new or anyone who's forgotten theirs; it lasts 48 hours.</p>
      <div class="list" id="loginList"><p class="muted">Loading…</p></div></div></section>
  </div>`;
  const save = async (patch, msg = "Saved") => { try { await api(`/api/settings?${acctQ()}`, { ...patch, accountCode: S.account }); toast(msg); } catch (e) { toast(e.message); } };
  $("#autoSave").onclick = () => save({ autoInvoices: { deposit: $("#aiDep").checked, final: $("#aiFin").checked, send: $("#aiSend").checked, reminders: $("#aiRem").checked, depositDays: $("#aiDepD").value, dueDays: $("#aiFinD").value }, autoFollowUps: $("#aFu").checked, autoUpdates: $("#aUp").checked, reviewLink: $("#revLink").value, followDays: { quoted: $("#fd1").value, fu1: $("#fd2").value, fu2: $("#fd3").value } });
  main.querySelectorAll("[data-tpl]").forEach(b => b.onclick = () => { SET.tpl = b.dataset.tpl; pageSettings(); });
  $("#tSave").onclick = () => save({ templates: { [SET.tpl]: { subject: $("#tSub").value, body: $("#tBody").value } } }, "Message saved");
  $("#tTest").onclick = async () => { await save({ templates: { [SET.tpl]: { subject: $("#tSub").value, body: $("#tBody").value } } }, "Saved"); try { const r = await api(`/api/settings/test-email?${acctQ()}`, { accountCode: S.account, key: SET.tpl }); toast(`Test sent to ${r.to}`); } catch (e) { toast(e.message); } };
  const ex = () => { const v = k => +main.querySelector(`[data-p="${k}"]`).value || 0; const supply = 1800, fit = 4 * v("window") + v("door"), base = supply + fit + v("disposal") + v("extras"), price = Math.round(base * (1 + v("margin") / 100) * 1.2 / 10) * 10;
    $("#pEx").innerHTML = `Example: 4 windows + a front door costing <b>${gbp0(supply)}</b> from the supplier → fitting ${gbp0(fit)} + extras ${gbp0(v("disposal") + v("extras"))} + ${v("margin")}% margin + VAT = <b>${gbp0(price)}</b> to the homeowner (profit ${gbp0(price / 1.2 - supply)}).`; };
  main.querySelectorAll("[data-p]").forEach(i => i.oninput = ex); ex();
  $("#pSave").onclick = () => save({ price: Object.fromEntries([...main.querySelectorAll("[data-p]")].map(i => [i.dataset.p, i.value])) }, "Prices saved");
  $("#uF").onsubmit = async e => { e.preventDefault(); try { S.users = await api(`/api/users?${acctQ()}`, { ...Object.fromEntries(new FormData(e.target)), accountCode: S.account }); renderUserPick(); toast("Added to the team"); pageSettings(); } catch (er) { toast(er.message); } };
  main.querySelectorAll("[data-du]").forEach(b => b.onclick = async () => { if (!confirm("Remove this person from the team?")) return; S.users = await api(`/api/users/${b.dataset.du}/delete?${acctQ()}`, { accountCode: S.account }); renderUserPick(); pageSettings(); });
  $("#eCopy").onclick = () => copy(enqUrl);
  paintLogins();
}

/* ============================================================================
   REMAKES (installer: own; supplier: all, with status updates)
   ========================================================================== */
async function pageRemakes() {
  const sup = S.view === "supplier";
  const list = await api(`/api/remakes${sup ? "" : "?" + acctQ()}`);
  const open = list.filter(r => r.status !== "resolved");
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${sup ? "Aftercare" : esc(acctName(S.account))}</div><h1>Remakes &amp; aftercare</h1><p>${sup ? "Problems reported by installers, with photos. Update the status and they see it straight away." : `Problems you've reported to ${esc(S.cfg.supplier.short)}. Report a new one from the job page.`}</p></div></div>
  <div class="grid g4"><div class="card kpi"><small>Open</small><b style="color:${open.length ? "var(--accent)" : "inherit"}">${open.length}</b><span>not resolved yet</span></div><div class="card kpi"><small>Resolved</small><b>${list.length - open.length}</b><span>all time</span></div></div>
  <div class="grid" style="margin-top:14px">${list.map(r => `<section class="card"><div class="pad remake">
    ${r.photo ? `<a href="${r.photo}" target="_blank"><img src="${r.photo}" alt="Photo of the problem"></a>` : `<div class="nophoto">No photo</div>`}
    <div class="grow"><div class="eyebrow">${r.ref}${r.order_ref ? " · " + r.order_ref : ""} · ${fmtDate(r.created_at)}</div><h2 style="padding:2px 0;font-size:20px">${esc(r.issue)}${r.item ? " · " + esc(r.item) : ""}</h2>
      <p style="margin:0 0 6px">${esc(r.detail || "")}</p><p class="muted" style="margin:0">${sup ? `<b>${esc(r.account.name)}</b> · ` : ""}${r.lead ? (sup ? esc(r.lead.address) : `<a href="#/leads/${r.lead.ref}">${esc(r.lead.name)}</a> · ${esc(r.lead.address)}`) : ""}</p>
      ${r.supplier_note ? `<p class="access" style="margin-top:8px"><b>${esc(S.cfg.supplier.short)}:</b> ${esc(r.supplier_note)}</p>` : ""}
      <div class="remsteps">${S.crm.remakeStatus.map(([k, l], i) => { const cur = S.crm.remakeStatus.findIndex(s => s[0] === r.status); return sup ? `<button type="button" class="${i < cur ? "done" : i === cur ? "on" : ""}" data-rs="${r.ref}" data-st="${k}">${l}</button>` : `<span class="${i < cur ? "done" : i === cur ? "on" : ""}">${l}</span>`; }).join("")}</div>
      ${sup && r.status !== "resolved" ? `<div class="inline" style="margin-top:8px"><input type="text" data-rn="${r.ref}" placeholder="Message to the installer (optional)"><button class="btn sm" type="button" data-rsend="${r.ref}">Send update</button></div>` : ""}
    </div></div></section>`).join("") || '<div class="card empty">No remakes. Long may it last.</div>'}</div>`;
  main.querySelectorAll("[data-rs]").forEach(b => b.onclick = async () => { const note = (main.querySelector(`[data-rn="${b.dataset.rs}"]`) || {}).value; await api(`/api/remakes/${b.dataset.rs}`, { status: b.dataset.st, note }); toast("Updated. The installer can see it"); pageRemakes(); });
  main.querySelectorAll("[data-rsend]").forEach(b => b.onclick = async () => { const r = list.find(x => x.ref === b.dataset.rsend); const note = main.querySelector(`[data-rn="${r.ref}"]`).value; if (!note) return toast("Write a message first"); await api(`/api/remakes/${r.ref}`, { status: r.status, note }); toast("Sent"); pageRemakes(); });
}


/* ============================================================================
   FITTER APP: what a fitter sees on their phone
   Today · My week · Damage reports. No pipeline, prices, payments or settings.
   ========================================================================== */
const fitterBanner = () => "";
const visitPill = v => `<span class="pill st-${v === "Fitting" ? "won" : v === "Survey" ? "sent" : "lost"}">${esc(v)}</span>`;
const jobTime = j => new Date(j.visitAt).getHours() ? fmtTime(j.visitAt) : "All day";
const fitPhotos = j => (j.files || []).filter(f => /^image/.test(f.mime));

async function pageFitterDay() {
  const jobs = await api(`/api/myday?${acctQ()}&date=${isoDay(MD.date)}`);
  const u = me();
  const today = sameDay(MD.date, new Date());
  const left = jobs.filter(j => !j.visitDone).length;
  main.innerHTML = `${fitterBanner()}
  <div class="ph fph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>${today ? `Morning, ${esc(firstName(u.name))}` : esc(MD.date.toLocaleDateString("en-GB", { weekday: "long" }))}</h1>
    <p>${MD.date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · ${jobs.length ? `${plural(jobs.length, "job")}${left < jobs.length ? `, ${left} to go` : ""}` : "nothing booked"}</p></div>
    <div class="btns daynav"><button class="btn" type="button" id="mPrev" aria-label="Previous day">‹</button><button class="btn" type="button" id="mToday">Today</button><button class="btn" type="button" id="mNext" aria-label="Next day">›</button></div></div>
  <div class="grid">${jobs.map(j => fitterJobCard(j)).join("") || `<div class="card empty">Nothing booked for you ${today ? "today" : "on this day"}. <a href="#/week">See your week</a></div>`}</div>`;
  $("#mPrev").onclick = () => { MD.date = addDays(MD.date, -1); pageFitterDay(); };
  $("#mNext").onclick = () => { MD.date = addDays(MD.date, 1); pageFitterDay(); };
  $("#mToday").onclick = () => { MD.date = new Date(); pageFitterDay(); };
  wireFitterJobs(jobs, pageFitterDay);
}

function fitterJobCard(j) {
  const photos = fitPhotos(j);
  const openSnags = (j.snags || []).filter(s => !s.done_at);
  const done = j.visitDone;
  return `<section class="card job fjob ${done ? "isdone" : ""}"><div class="pad">
    <div class="jobhead"><div>${visitPill(j.visit)} <b class="muted">${jobTime(j)}</b>${done ? ` <span class="pill st-won">✓ Done ${fmtTime(done)}</span>` : ""}
      <h2 class="fname">${esc(j.name)}</h2><p class="muted" style="margin:0">${esc(j.address)}${j.postcode ? ", " + esc(j.postcode) : ""}</p></div>
      <div class="btns"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(j.address + " " + (j.postcode || ""))}" target="_blank" rel="noopener">🧭 Directions</a>${j.phone ? `<a class="btn" href="${telHref(j.phone)}">☎ Call</a>` : ""}</div></div>
    ${j.access_notes ? `<div class="access">🔑 ${esc(j.access_notes)}</div>` : ""}
    ${j.areas ? `<details class="jobspec" ${done ? "" : "open"}><summary><b>What we're doing</b> (${plural(j.areas.length, "area")})</summary>${j.areas.map((a, i) => `<div class="specrow"><b>${i + 1}. ${esc(a.location || "Area")} · ${esc(a.job)}${a.area ? ` · ${a.area} m²` : ""}</b><span>${a.lines.map(x => `${esc(x.label)} (${x.qty}${{ m2: " m²", m: " m", day: " days" }[x.unit] || ""})`).join(" · ")}</span>${a.notes ? `<em>${esc(a.notes)}</em>` : ""}</div>`).join("")}</details>`
      : j.order_spec ? `<details class="jobspec" ${done ? "" : "open"}><summary><b>What you're fitting</b> (${plural(j.order_spec.items.length, "item")})</summary>${j.order_spec.items.map((it, i) => `<div class="specrow"><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""} · ${it.w}×${it.h}mm</b><span>${esc(it.desc || "")}</span><span class="muted">${[it.colourOut && it.colourOut + " / " + it.colourIn, it.glass, it.handle && it.handle + " handles", it.hinges, it.sill !== "None" && it.sill && it.sill + " sill", it.trickleVents !== "None" && it.trickleVents].filter(Boolean).map(esc).join(" · ")}</span>${it.notes ? `<em>${esc(it.notes)}</em>` : ""}</div>`).join("")}</details>`
      : (j.survey || []).length ? `<details class="jobspec"><summary><b>Survey so far</b> (${plural(j.survey.length, "opening")})</summary>${j.survey.map((o, i) => `<div class="specrow"><b>${i + 1}. ${esc(o.location)}</b><span>${o.w ? `${o.w}×${o.h}mm` : "Not measured yet"}${o.notes ? " · " + esc(o.notes) : ""}</span></div>`).join("")}</details>` : ""}
    ${openSnags.length ? `<div class="fsnags"><b>⚑ Snags to fix</b>${openSnags.map(s => `<label class="fsnag"><input type="checkbox" data-snag="${j.ref}" data-sid="${s.id}"> ${esc(s.text)}${s.photo ? ` <a href="${s.photo}" target="_blank">photo</a>` : ""}</label>`).join("")}</div>` : ""}
    ${photos.length ? `<div class="jobphotos">${photos.slice(0, 10).map(f => `<a href="${f.url}" target="_blank"><img src="${f.url}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
    <div class="fbtns">
      ${j.visit === "Survey" ? `<button class="btn pri" type="button" data-sv="${j.ref}">📐 Do the survey</button>` : ""}
      <button class="btn" type="button" data-ph="${j.ref}">📷 Add photos</button>
      ${j.visit !== "Survey" ? `${S.cat.trade && S.cat.trade.key === "roofing" ? "" : `<button class="btn" type="button" data-dmg="${j.ref}">⚠ Report damage</button>`}<button class="btn" type="button" data-sn="${j.ref}">⚑ Log a snag</button>` : ""}
      ${done ? "" : `<button class="btn ok" type="button" data-done="${j.ref}">✓ Mark ${j.visit === "Fitting" ? "job" : j.visit === "Survey" ? "survey" : "visit"} complete</button>`}
    </div>
  </div></section>`;
}

function wireFitterJobs(jobs, after) {
  const J = ref => jobs.find(x => x.ref === ref);
  main.querySelectorAll("[data-sv]").forEach(b => b.onclick = () => surveyForm(J(b.dataset.sv)));
  main.querySelectorAll("[data-sn]").forEach(b => b.onclick = () => snagForm(J(b.dataset.sn), after));
  main.querySelectorAll("[data-dmg]").forEach(b => b.onclick = () => remakeForm(J(b.dataset.dmg), after));
  main.querySelectorAll("[data-done]").forEach(b => b.onclick = () => completeForm(J(b.dataset.done), after));
  main.querySelectorAll("[data-snag]").forEach(c => c.onchange = async () => { try { await leadApi(`/${c.dataset.snag}/snags/${c.dataset.sid}/toggle`, {}); toast("Snag marked as fixed"); after(); } catch (e) { toast(e.message); c.checked = false; } });
  main.querySelectorAll("[data-ph]").forEach(b => b.onclick = async () => {
    const fs = await pickFiles({ multiple: true }); if (!fs.length) return;
    b.disabled = true; b.textContent = "Uploading…";
    try { for (const f of fs) await leadApi(`/${b.dataset.ph}/files`, { kind: "photo", name: f.name, dataUrl: f.dataUrl }); toast(`${plural(fs.length, "photo")} added`); } catch (e) { toast(e.message); }
    after();
  });
}

/** Finishing a visit: photos, a note, and the customer's signature if they're in. */
function completeForm(j, after) {
  const photos = [];
  const fitting = j.visit === "Fitting";
  modal(`<h3>${fitting ? "Job complete" : j.visit === "Survey" ? "Survey done" : "Snag visit done"}: ${esc(j.name)}</h3>
    <p class="muted" style="margin:0 0 10px">${fitting ? "Add a few after photos. If the customer's in, hand them the phone to sign it off." : "Add any photos and a note for the office."}</p>
    <div class="btns"><button type="button" class="btn" id="cfPh">📷 Add photos</button><span id="cfPs" class="muted" style="align-self:center"></span></div>
    <label class="fld" style="margin-top:10px"><span>Note for the office (optional)</span><input type="text" id="cfNotes" placeholder="${fitting ? "e.g. All fitted, old frames taken away" : "e.g. Customer wants the bay done in anthracite"}"></label>
    ${fitting ? `<div class="fld"><span>Customer signature</span><div class="seg" style="margin-bottom:8px"><button type="button" data-sig="1" aria-pressed="true">Customer's in</button><button type="button" data-sig="0" aria-pressed="false">Not in</button></div>
      <div id="cfSigBox"><label class="fld" style="margin:0 0 6px"><span>Customer name</span><input type="text" id="cfName" value="${esc(j.name)}"></label><canvas id="cfPad" class="sigpad"></canvas><button type="button" class="btn sm" id="cfClr" style="margin-top:6px">Clear signature</button></div></div>` : ""}
    <div class="btns" style="justify-content:flex-end;margin-top:8px"><button class="btn" type="button" data-close>Cancel</button><button class="btn ok" type="button" id="cfGo">✓ Mark complete</button></div>`);
  let sig = fitting, pad = fitting ? sigPad($("#cfPad")) : null;
  if (fitting) {
    $("#cfClr").onclick = () => pad.clear();
    $("#modalBox").querySelectorAll("[data-sig]").forEach(b => b.onclick = () => {
      sig = b.dataset.sig === "1"; $("#modalBox").querySelectorAll("[data-sig]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      $("#cfSigBox").hidden = !sig; if (sig) setTimeout(() => (pad = sigPad($("#cfPad"))), 20);
    });
  }
  $("#cfPh").onclick = async () => { const fs = await pickFiles({ multiple: true }); fs.forEach(f => photos.push(f.dataUrl)); $("#cfPs").textContent = photos.length ? `✓ ${plural(photos.length, "photo")}` : ""; };
  $("#cfGo").onclick = async () => {
    if (fitting && sig && pad.empty()) return toast("Ask the customer to sign, or choose “Not in”");
    const b = $("#cfGo"); b.disabled = true; b.textContent = "Saving…";
    const notes = $("#cfNotes").value;
    try {
      if (fitting && sig) await leadApi(`/${j.ref}/signoff`, { name: $("#cfName").value, signature: pad.png(), photos, notes });
      else await leadApi(`/${j.ref}/visit-done`, { visit: j.visit, photos, notes });
      closeModal(); toast("Marked complete. The office can see it"); after();
    } catch (e) { toast(e.message); b.disabled = false; b.textContent = "✓ Mark complete"; }
  };
}

const WK = { from: null };
async function pageWeek() {
  const monday = d => { const x = dayStart(d); return addDays(x, -((x.getDay() + 6) % 7)); };
  if (!WK.from) WK.from = monday(new Date());
  const days = await api(`/api/myweek?${acctQ()}&from=${isoDay(WK.from)}${isFitter() ? "" : S.user ? "&user=" + S.user : ""}`);
  const total = days.reduce((n, d) => n + d.jobs.length, 0);
  const today = dayStart(new Date());
  main.innerHTML = `${isFitter() ? fitterBanner() : ""}
  <div class="ph fph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>My week</h1><p>${WK.from.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${addDays(WK.from, 6).toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${plural(total, "job")}</p></div>
    <div class="btns daynav"><button class="btn" type="button" id="wPrev" aria-label="Previous week">‹</button><button class="btn" type="button" id="wNow">This week</button><button class="btn" type="button" id="wNext" aria-label="Next week">›</button></div></div>
  <div class="fweek">${days.map(d => { const day = new Date(d.date + "T12:00"); const isToday = sameDay(day, today); return `
    <section class="card fday ${isToday ? "today" : ""} ${d.jobs.length || (d.notes || []).length ? "" : "free"}"><button type="button" class="fdayhead" data-go="${d.date}"><span><b>${day.toLocaleDateString("en-GB", { weekday: "long" })}</b> ${day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}${isToday ? ' <span class="pill st-sent">Today</span>' : ""}</span><span class="muted">${d.jobs.length ? plural(d.jobs.length, "job") : "Free"} ›</span></button>
      ${d.jobs.map(j => `<button type="button" class="fwrow ${j.visitDone ? "isdone" : ""}" data-go="${d.date}"><span class="fwt">${jobTime(j)}</span>${visitPill(j.visit)}<span class="grow"><b>${esc(j.name)}</b><small>${esc(j.address)}</small></span>${j.visitDone ? '<span class="pill st-won">✓</span>' : ""}</button>`).join("")}
      ${(d.notes || []).map(n => `<div class="fwrow note"><span class="fwt">${n.allDay ? "All day" : fmtTime(n.at)}</span><span class="grow">📌 ${esc(n.title)}</span></div>`).join("")}
    </section>`; }).join("")}</div>`;
  $("#wPrev").onclick = () => { WK.from = addDays(WK.from, -7); pageWeek(); };
  $("#wNext").onclick = () => { WK.from = addDays(WK.from, 7); pageWeek(); };
  $("#wNow").onclick = () => { WK.from = monday(new Date()); pageWeek(); };
  main.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { MD.date = new Date(b.dataset.go + "T12:00"); location.hash = "#/myday"; });
}

async function pageDamage() {
  const monday = addDays(dayStart(new Date()), -((new Date().getDay() + 6) % 7));
  const [list, wk] = await Promise.all([api(`/api/remakes?${acctQ()}`), api(`/api/myweek?${acctQ()}&from=${isoDay(addDays(monday, -7))}`).catch(() => [])]);
  const jobs = []; for (const d of wk) for (const j of d.jobs) if (j.visit !== "Survey" && !jobs.some(x => x.ref === j.ref)) jobs.push(j);
  main.innerHTML = `${isFitter() ? fitterBanner() : ""}
  <div class="ph fph"><div><div class="eyebrow">${esc(acctName(S.account))}</div><h1>Damage reports</h1><p>Found something damaged or wrong? Snap it and it goes straight to ${esc(S.cfg.supplier.short)}. Their replies show here.</p></div>
    <div class="btns"><button class="btn acc" type="button" id="dNew">⚠ Report damage</button></div></div>
  <div class="grid">${list.map(r => `<section class="card"><div class="pad remake">
    ${r.photo ? `<a href="${r.photo}" target="_blank"><img src="${r.photo}" alt="Photo of the problem"></a>` : `<div class="nophoto">No photo</div>`}
    <div class="grow"><div class="eyebrow">${r.ref} · ${fmtDate(r.created_at)}</div><h2 style="padding:2px 0;font-size:19px">${esc(r.issue)}${r.item ? " · " + esc(r.item) : ""}</h2>
      <p style="margin:0 0 6px">${esc(r.detail || "")}</p><p class="muted" style="margin:0">${r.lead ? `${esc(r.lead.name)} · ${esc(r.lead.address)}` : ""}</p>
      ${r.supplier_note ? `<p class="access" style="margin-top:8px"><b>${esc(S.cfg.supplier.short)}:</b> ${esc(r.supplier_note)}</p>` : ""}
      <div class="remsteps">${S.crm.remakeStatus.map(([k, l], i) => { const cur = S.crm.remakeStatus.findIndex(s => s[0] === r.status); return `<span class="${i < cur ? "done" : i === cur ? "on" : ""}">${l}</span>`; }).join("")}</div>
    </div></div></section>`).join("") || '<div class="card empty">No damage reported. Long may it last.</div>'}</div>`;
  $("#dNew").onclick = () => {
    if (!jobs.length) return toast("No fitting or snag jobs this week or last to report against");
    modal(`<h3>Which job?</h3><div class="list">${jobs.map(j => `<button type="button" class="li lipick" data-pick="${j.ref}"><div class="grow"><b>${esc(j.name)}</b><span>${esc(j.address)} · ${esc(j.visit)} ${fmtDate(j.visitAt)}</span></div>›</button>`).join("")}</div>
      <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button></div>`);
    $("#modalBox").querySelectorAll("[data-pick]").forEach(b => b.onclick = () => remakeForm(jobs.find(x => x.ref === b.dataset.pick), pageDamage));
  };
}
