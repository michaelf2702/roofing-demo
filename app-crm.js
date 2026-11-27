/* ============================================================================
   INSTALLER CRM v2 screens (Pro)
   Boards: Prospects · Orders / Installation · Payment · Other suppliers (+ Lost file)
   Customer page with board-specific next steps, and the pop-up forms:
   add/edit customer, full order form, survey sheet, invoice maker, payments,
   remakes, snags, sign-off, move to…, email, voice notes.
   Loaded after app.js and uses its helpers ($, api, esc, gbp, modal, toast…).
   ========================================================================== */
"use strict";
const LS = { board: store.get("board", "prospects"), q: "", due: false, lost: false };
const acctQ = () => `account=${encodeURIComponent(S.account)}`;
const leadApi = (p, body) => api(`/api/leads${p}${p.includes("?") ? "&" : "?"}${acctQ()}`, body ? { ...body, accountCode: S.account } : undefined);
const boardOf = b => S.crm.boards.find(x => x[0] === b) || S.crm.boards[0];
const stageLabel = k => k === "lost" ? "Lost" : (S.crm.boards.flatMap(b => b[2]).find(s => s[0] === k) || [k, k])[1];
const spill = (k, label) => `<span class="pill st-${k}">${esc(label || stageLabel(k))}</span>`;
const fmtWhen = d => new Date(d).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtTime = d => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dueBadge = l => l.due ? `<span class="due ${l.due}">${l.due === "overdue" ? "Overdue" : "Due today"}</span>` : "";
const localInput = d => { if (!d) return ""; const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
const telHref = p => "tel:" + String(p || "").replace(/[^\d+]/g, "");
const waNum = p => { let n = String(p || "").replace(/\D/g, ""); if (n.startsWith("0")) n = "44" + n.slice(1); return n; };
const waHref = (p, text) => `https://wa.me/${waNum(p)}${text ? "?text=" + encodeURIComponent(text) : ""}`;
const proTag = '';
const isRoof = () => !!(S.cat && S.cat.trade && S.cat.trade.key === "roofing");
const UNITW = u => ({ m2: "m²", m: "m", each: "", item: "", day: "days" }[u] ?? u);
const CERT = () => (S.cat && S.cat.trade && S.cat.trade.certificate) ? S.cat.trade.certificate.label : "FENSA";
const proBanner = () => (S.accounts.find(a => a.code === S.account) || {}).pro ? "" :
  `<div class="banner"><b>${esc(acctName(S.account))}</b> isn't on Pro yet. In the live product this is part of Pro; it's unlocked here so you can try it.</div>`;
const firstName = n => { const p = String(n || "").split(/\s|&/).filter(Boolean); return /^(mr|mrs|ms|miss|dr|mx)\.?$/i.test(p[0] || "") ? (p.length > 1 ? p[0] + " " + p[p.length - 1] : p[0] || "") : p[0] || ""; };
const userName = id => (S.users.find(u => u.id === id) || {}).name || "";
const userOpts = (sel, roles) => `<option value="">Nobody yet</option>` + S.users.filter(u => !roles || roles.includes(u.role) || u.id === sel).map(u => `<option value="${u.id}" ${u.id === sel ? "selected" : ""}>${esc(u.name)} · ${esc(u.role)}</option>`).join("");
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
/** Opens the camera/file picker and returns shrunk JPEGs (images) or raw data URLs (PDFs etc.). */
function pickFiles({ accept = "image/*", multiple = false, capture = false } = {}) {
  return new Promise(resolve => {
    const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = multiple; if (capture) i.setAttribute("capture", "environment");
    i.onchange = async () => { const out = []; for (const f of i.files) { try { out.push({ name: f.name, dataUrl: /^image\//.test(f.type) ? await shrink(f, 1600) : await readFile(f) }); } catch {} } resolve(out); };
    i.click();
  });
}
/** Signature pad on a canvas. Returns { empty(), clear(), png() }. */
function sigPad(canvas) {
  const ctx = canvas.getContext("2d"); let n = 0, down = false, last = null;
  const r = canvas.getBoundingClientRect(); canvas.width = r.width * 2; canvas.height = r.height * 2; ctx.scale(2, 2); ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#17222b";
  const pt = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  canvas.addEventListener("pointerdown", e => { down = true; last = pt(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => { if (!down) return; const p = pt(e); ctx.beginPath(); ctx.moveTo(...last); ctx.lineTo(...p); ctx.stroke(); last = p; n++; });
  canvas.addEventListener("pointerup", () => (down = false));
  return { empty: () => n < 8, clear: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); n = 0; }, png: () => canvas.toDataURL("image/png") };
}

/* ============================================================================
   BOARDS
   ========================================================================== */
async function pageBoard(board) {
  if (board === "lost") { LS.lost = true; board = "prospects"; }
  else if (board) LS.lost = false;
  board = ["prospects", "install", "payment", "other"].includes(board) ? board : LS.board;
  LS.board = board; store.set("board", board);
  if (location.hash !== `#/crm/${LS.lost ? "lost" : board}`) history.replaceState(null, "", `#/crm/${LS.lost ? "lost" : board}`);
  const { leads, summary: s } = await leadApi(`?board=${board}`);
  const [, label, stages] = boardOf(board);
  const f = LS.q.toLowerCase();
  const match = l => !f || [l.name, l.address, l.phone, l.email, l.ref, l.postcode, l.supplier_name].join(" ").toLowerCase().includes(f);
  const shown = leads.filter(match);
  const cols = shown.filter(l => l.stage !== "lost" && (!LS.due || l.due));
  const kpi = (k, v, sub, extra = "") => `<div class="card kpi ${extra}"><small>${k}</small><b>${v}</b><span>${sub}</span></div>`;
  const n = st => leads.filter(l => l.stage === st).length;
  const kpis = {
    prospects: kpi("Open deals", s.openCount, `${gbp0(s.openValue)} in the pipeline`) + `<button type="button" class="card kpi kbtn ${LS.due ? "on" : ""}" id="dueK"><small>Follow-ups due</small><b style="color:${s.dueCount ? "var(--bad)" : "inherit"}">${s.dueCount}</b><span>${LS.due ? "Showing due only · show all" : "Tap to show only these"}</span></button>`
      + kpi("Won this month", gbp0(s.wonMonthValue), plural(s.wonMonthCount, "job")) + kpi("Win rate", s.winRate == null ? "–" : Math.round(s.winRate * 100) + "%", "of decided deals"),
    install: kpi(isRoof() ? "Pre-start checks" : "To survey", n("survey"), isRoof() ? "won, check next" : "won, survey next") + kpi(isRoof() ? "Materials ordered" : "With the supplier", n("order"), isRoof() ? "waiting for delivery" : "ordered, being made or on the way") + kpi("Fittings this week", s.fittingsWeek, "booked in the next 7 days")
      + kpi(isRoof() ? "Certificates due" : "FENSA due soon", s.fensaSoon.length, s.fensaSoon.length ? s.fensaSoon.map(x => `${esc(firstName(x.name))} ${x.days}d`).join(", ") : "nothing due in 7 days", s.fensaSoon.length ? "warnk" : ""),
    payment: kpi("Money owed", gbp0(s.owed), "across open payment jobs") + kpi("Late payments", s.latePayments, "instalments past due", s.latePayments ? "badk" : "") + kpi("Invoices to send", n("invoice"), "jobs waiting for an invoice") + kpi("Paid in full", n("complete"), "jobs complete"),
    other: kpi("Jobs", leads.length, "from other suppliers") + kpi("Value", gbp0(leads.reduce((t, l) => t + (l.value || 0), 0)), "total of these jobs") + kpi("Suppliers", new Set(leads.map(l => l.supplier_name).filter(Boolean)).size, "different companies") + kpi("Fitted", n("o_fitted") + n("o_complete"), "fitted or complete"),
  }[board];
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc(acctName(S.account))} · ${proTag}</div><h1>${LS.lost ? "Lost file" : esc(label)}</h1>
    <p>${{ prospects: "Every homeowner enquiry, from the first call to a signed job.", install: "Won jobs from survey and ordering through to fitted and snag-free.", payment: "Invoices, payments and payment plans until every job is paid.", other: "Jobs with products from other suppliers, so everything's in one place." }[board]}</p></div>
    <div class="btns"><input type="search" id="lf" placeholder="Search customers" value="${esc(LS.q)}" style="width:210px">
      ${board === "prospects" ? `<button class="btn pri" type="button" id="addLead">${icon("plus", 16)} New enquiry</button>` : board === "other" ? `<button class="btn pri" type="button" id="addLead">${icon("plus", 16)} New job</button>` : ""}</div></div>
  ${proBanner()}
  <nav class="boards" aria-label="Pipelines">${S.crm.boards.map(([k, l]) => `<a href="#/crm/${k}" class="${k === board && !LS.lost ? "on" : ""}"><b>${l}</b><span>${(s.boards || {})[k] ?? ""}</span></a>`).join("")}
    <a href="#/crm/lost" class="lostlink ${LS.lost ? "on" : ""}"><b>Lost file</b><span>${s.boards.lost}</span></a></nav>
  ${LS.lost ? lostTable(shown) : `
  <div class="grid g4" style="margin-top:14px">${kpis}</div>
  <div class="kanban crm" style="--cols:${stages.length};margin-top:14px">${stages.map(([k, l]) => { const items = cols.filter(x => x.stage === k); return `
    <div class="col" data-col="${k}"><h3>${l} <span>${items.length}${board !== "payment" ? " · " + gbp0(items.reduce((t, x) => t + (x.value || 0), 0)) : ""}</span></h3>
      ${items.map(leadCard).join("") || '<span class="muted colempty">Nothing here</span>'}</div>`; }).join("")}</div>
  <p class="muted dragtip">Drag a card to another column${board === "prospects" ? ", or onto <b>Won</b>, <b>Lost</b> or <b>Move to…</b> at the bottom" : ", or onto <b>Move to…</b> to send it to another pipeline"}. On a phone, open the customer and tap the stage.</p>
  <div class="dropbar ${board === "prospects" ? "" : "two"}" id="dropbar">${board === "prospects" ? '<div class="dz lost" data-drop="lost">✕ Lost</div>' : ""}<div class="dz move" data-drop="move">⇄ Move to…</div>${board === "prospects" ? '<div class="dz won" data-drop="won">★ Won</div>' : ""}</div>`}`;
  if ($("#addLead")) $("#addLead").onclick = () => leadForm(null, board);
  if ($("#dueK")) $("#dueK").onclick = () => { LS.due = !LS.due; pageBoard(board); };
  main.querySelectorAll("tr[data-ref]").forEach(r => r.onclick = () => (location.hash = `#/leads/${r.dataset.ref}`));
  main.querySelectorAll("[data-reopen]").forEach(b => b.onclick = async e => { e.stopPropagation(); await leadApi(`/${b.dataset.reopen}/stage`, { stage: "enquiry" }); toast("Reopened as an enquiry"); pageBoard("lost"); });
  const lf = $("#lf"); lf.oninput = () => { clearTimeout(lf._t); lf._t = setTimeout(() => { LS.q = lf.value; pageBoard(LS.lost ? "lost" : board).then(() => { const x = $("#lf"); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }); }, 250); };
  if (!LS.lost) wireDrag(leads, board);
}
function lostTable(rows) {
  const lost = rows.filter(l => l.stage === "lost");
  return `<div class="card tablewrap" style="margin-top:14px"><table><thead><tr><th>Customer</th><th>Address</th><th>Interested in</th><th class="r">Quote value</th><th>Lost</th><th></th></tr></thead><tbody>
    ${lost.map(l => `<tr class="click" data-ref="${l.ref}"><td><b>${esc(l.name)}</b><div class="muted" style="font-size:12.5px">${l.ref} · ${esc(l.source || "")}</div></td><td>${esc(l.address)}</td><td>${l.interests.map(i => `<span class="tag">${esc(i)}</span>`).join(" ")}</td>
      <td class="r num">${gbp0(l.value)}</td><td class="muted">${fmtDate(l.lost_at)}</td><td><button class="btn sm" type="button" data-reopen="${l.ref}">Reopen</button></td></tr>`).join("") || `<tr><td colspan="6" class="empty">No lost quotes. Long may it continue.</td></tr>`}</tbody></table></div>`;
}
function cardLine(l) {
  const st = l.stage;
  if (st === "appointment" && l.appointment_at) return `<span class="appt">◷ ${fmtWhen(l.appointment_at)}</span>`;
  if (st === "survey") return `<span class="appt">${l.appointment_at && new Date(l.appointment_at) > Date.now() ? "◷ Survey " + fmtWhen(l.appointment_at) : "Survey to book"}${l.signed ? " · ✓ signed" : ""}</span>`;
  if (st === "order") return l.order ? `<span class="appt">${{ confirmed: "Ordered", in_production: "In production", dispatched: "Out for delivery", delivered: "Delivered" }[l.order.status]} · ${fmtDate(l.order.delivery_date)}</span>` : `<span class="appt warn">Order form not sent</span>`;
  if (st === "in_stock") return `<span class="appt warn">${l.fit_date ? "Fit " + fmtDate(l.fit_date) : "Book the fitting"}</span>`;
  if (st === "date_confirmed") return `<span class="appt">Fit ${fmtDate(l.fit_date)}${l.fitter ? " · " + esc(firstName(l.fitter.name)) : ""}</span>`;
  if (st === "completed") return l.fensaDays != null ? `<span class="appt ${l.fensaDays <= 7 ? "bad" : ""}">${isRoof() ? "Certificate" : "FENSA"} due in ${l.fensaDays}d</span>` : `<span class="appt ok">✓ ${isRoof() ? "Certificate done" : "FENSA registered"}</span>`;
  if (st === "snags") return `<span class="appt warn">${plural(l.openSnags, "snag")} open${l.snag_visit ? " · visit " + fmtDate(l.snag_visit) : ""}</span>`;
  if (l.board === "payment") return `<span class="appt ${l.latePayments ? "bad" : ""}">${l.owed > 0 ? gbp0(l.owed) + " owed" : "✓ Paid in full"}${l.latePayments ? " · " + l.latePayments + " late" : ""}</span>`;
  if (l.board === "other") return `<span class="appt">${esc(l.supplier_name || "Supplier not set")}</span>`;
  if (["quoted", "fu1", "fu2", "fu3"].includes(st) && l.dueAt) return `<span class="appt">${esc(l.nextAction)} ${l.due ? "" : "· " + fmtDate(l.dueAt)}</span>`;
  return "";
}
function leadCard(l) {
  return `<a class="qc lc" draggable="true" data-ref="${l.ref}" href="#/leads/${l.ref}">
    <div class="top"><span>${l.ref}${l.source && l.board !== "other" ? " · " + esc(l.source) : ""}</span><span class="age">${l.daysInStage ? l.daysInStage + "d" : "today"}</span></div>
    <b>${esc(l.name)}</b><span class="muted" style="font-size:13px">${esc(l.address)}</span>
    ${l.interests.length ? `<div class="tags">${l.interests.map(i => `<span class="tag">${esc(i)}</span>`).join("")}</div>` : ""}
    ${cardLine(l)}
    <div class="top" style="align-items:center"><span class="val" style="color:var(--fg)">${gbp0(l.value)}</span>${dueBadge(l)}</div></a>`;
}
function wireDrag(leads, board) {
  const bar = $("#dropbar");
  main.querySelectorAll(".lc").forEach(c => {
    c.addEventListener("dragstart", e => { e.dataTransfer.setData("text/plain", c.dataset.ref); document.body.classList.add("dragging"); });
    c.addEventListener("dragend", () => document.body.classList.remove("dragging"));
  });
  [...main.querySelectorAll(".kanban.crm .col"), ...bar.querySelectorAll(".dz")].forEach(t => {
    t.addEventListener("dragover", e => { e.preventDefault(); t.classList.add(t.classList.contains("col") ? "drop" : "over"); });
    t.addEventListener("dragleave", () => t.classList.remove("drop", "over"));
    t.addEventListener("drop", async e => {
      e.preventDefault(); t.classList.remove("drop", "over"); document.body.classList.remove("dragging");
      const ref = e.dataTransfer.getData("text/plain"); const st = t.dataset.col || t.dataset.drop;
      const l = leads.find(x => x.ref === ref); if (!l || l.stage === st) return;
      if (st === "move") return moveTo(l, () => pageBoard(board));
      if (st === "order") return orderForm(l.ref, () => pageBoard(board));
      try { await leadApi(`/${ref}/stage`, { stage: st }); toast(st === "won" ? `${l.name} won! Moved to Orders / Installation` : st === "lost" ? `${l.name} moved to the Lost file` : `${l.name} → ${stageLabel(st)}`); pageBoard(board); } catch (er) { toast(er.message); }
    });
  });
}
/** Pipedrive-style "Move to…": pick a pipeline, then a stage. */
function moveTo(l, after) {
  const boards = S.crm.boards.filter(b => (l.board === "other") === (b[0] === "other"));
  let cur = boards.find(b => b[0] !== l.board) || boards[0];
  const draw = () => {
    modal(`<h3>Move ${esc(l.name)} to…</h3><p class="muted" style="margin:0 0 10px">Pick the pipeline, then the stage.</p>
      <div class="seg tabs" style="margin-bottom:12px;flex-wrap:wrap">${boards.map(b => `<button type="button" data-mb="${b[0]}" aria-pressed="${b[0] === cur[0]}">${b[1]}</button>`).join("")}</div>
      <div class="opts">${cur[2].map(([k, lab]) => `<button type="button" class="opt" data-ms="${k}" ${k === l.stage ? "disabled" : ""}><b>${lab}</b>${k === l.stage ? '<em>Here now</em>' : ""}</button>`).join("")}</div>
      ${l.board === "prospects" ? `<div class="btns" style="margin-top:12px"><button type="button" class="btn bad" data-ms="lost">✕ Lost file</button></div>` : ""}
      <div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" data-close>Cancel</button></div>`);
    $("#modalBox").querySelectorAll("[data-mb]").forEach(b => b.onclick = () => { cur = boards.find(x => x[0] === b.dataset.mb); draw(); });
    $("#modalBox").querySelectorAll("[data-ms]").forEach(b => b.onclick = async () => {
      const st = b.dataset.ms; closeModal();
      if (st === "order") return orderForm(l.ref, after);
      try { await leadApi(`/${l.ref}/stage`, { stage: st }); toast(`${l.name} → ${stageLabel(st)}`); after(); } catch (e) { toast(e.message); }
    });
  };
  draw();
}

/* ---------------- add / edit customer ---------------- */
async function leadForm(l, board = "prospects") {
  const other = (l ? l.board : board) === "other";
  const v = l || { name: "", phone: "", email: "", address: "", postcode: "", source: "", interests: [], value: "", supplier_name: "", owner_id: S.user };
  let suppliers = [];
  if (other) { try { suppliers = [...new Set((await leadApi("?board=other")).leads.map(x => x.supplier_name).filter(Boolean))]; } catch {} }
  modal(`<h3>${l ? "Edit customer" : other ? "New job (other supplier)" : "New enquiry"}</h3><p class="muted" style="margin:0 0 12px">${l ? "Update their details." : other ? "Track a job using products from another supplier." : "Add the homeowner's details. You can add more later."}</p>
    <form id="lfF">
      <div class="fields"><label class="fld"><span>Customer name *</span><input type="text" name="name" value="${esc(v.name)}" required autocomplete="off" placeholder="e.g. Sarah Whitfield"></label>
      ${other ? `<label class="fld"><span>Supplier company</span><input type="text" name="supplier_name" list="supList" value="${esc(v.supplier_name || "")}" placeholder="e.g. Kestrel Conservatories"><datalist id="supList">${suppliers.map(x => `<option value="${esc(x)}">`).join("")}</datalist></label>`
        : `<label class="fld"><span>Where they found you</span><select class="inp" name="source"><option value="">Choose…</option>${S.crm.sources.map(x => `<option ${v.source === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`}</div>
      <div class="fields"><label class="fld"><span>Phone</span><input type="text" name="phone" inputmode="tel" value="${esc(v.phone)}" placeholder="07…"></label>
        <label class="fld"><span>Email</span><input type="text" name="email" inputmode="email" value="${esc(v.email)}"></label></div>
      <div class="fields"><label class="fld"><span>Address</span><input type="text" name="address" value="${esc(v.address)}" placeholder="House number, street, town"></label>
        <label class="fld"><span>Postcode</span><input type="text" name="postcode" value="${esc(v.postcode)}"></label></div>
      <div class="fld"><span>Interested in</span><div class="toggles">${S.crm.interests.map(i => `<button type="button" data-int="${esc(i)}" aria-pressed="${v.interests.includes(i)}">${esc(i)}</button>`).join("")}</div></div>
      <div class="fields"><label class="fld"><span>${l ? "Price to customer (£ inc. VAT)" : "Estimated value (£)"}</span><input type="text" name="value" inputmode="decimal" value="${v.value || ""}" placeholder="e.g. 4500"></label>
        <label class="fld"><span>Salesperson</span><select class="inp" name="owner_id">${userOpts(v.owner_id)}</select></label></div>
      ${l ? "" : `<label class="fld"><span>Notes</span><textarea name="note" rows="3" placeholder="${other ? "Supplier quote ref, what's being ordered…" : "What do they want? Best time to call?"}"></textarea></label>`}
      <div class="btns" style="justify-content:flex-end;margin-top:6px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="submit">${l ? "Save" : other ? "Add job" : "Add enquiry"}</button></div>
    </form>`);
  $("#modalBox").querySelectorAll("[data-int]").forEach(b => b.onclick = () => b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")));
  $("#lfF").onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    fd.interests = [...$("#modalBox").querySelectorAll("[data-int][aria-pressed=true]")].map(b => b.dataset.int);
    if (other && !l) fd.board = "other";
    try { const r = l ? await leadApi(`/${l.ref}`, fd) : await api(`/api/leads?${acctQ()}`, { ...fd, accountCode: S.account }); closeModal(); toast(l ? "Saved" : "Added"); if (l) pageLead(l.ref); else location.hash = `#/leads/${r.ref}`; } catch (er) { toast(er.message); }
  };
  setTimeout(() => $("#lfF [name=name]").focus(), 30);
}

/* ============================================================================
   CUSTOMER PAGE
   ========================================================================== */
const EVI = { stage: "→", note: "✎", call: "☎", email: "✉", voice: "🎙", appointment: "◷", quote: "£", order: "▣", won: "★", lost: "✕", job: "✓", system: "•", payment: "£", invoice: "🧾", snag: "⚑", remake: "↺", file: "📎", survey: "📐" };
async function pageLead(ref) {
  const l = await leadApi(`/${encodeURIComponent(ref)}`);
  const [bKey, bLabel, stages] = boardOf(l.board);
  const idx = stages.findIndex(s => s[0] === l.stage);
  const lost = l.stage === "lost";
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow"><a href="#/crm/${lost ? "lost" : bKey}">${lost ? "Lost file" : esc(bLabel)}</a> · ${l.ref}</div>
    <h1>${esc(l.name)}</h1><p>${esc(l.address || "No address yet")}${l.board === "other" && l.supplier_name ? " · " + esc(l.supplier_name) : l.source ? " · " + esc(l.source) : ""} · added ${fmtDate(l.created_at)}</p></div>
    <div class="btns">${l.board === "prospects" && !lost ? `<button class="btn ok" type="button" id="wonB">★ Won</button><button class="btn bad" type="button" id="lostB">✕ Lost</button>` : ""}
      ${lost ? `${spill("lost")}<button class="btn" type="button" id="reopen">Reopen</button>` : `<button class="btn" type="button" id="moveB">⇄ Move to…</button>`}</div></div>
  ${lost ? "" : `<div class="stagebar" role="group" aria-label="Stage">${stages.map(([k, label], i) => `<button type="button" data-stage="${k}" class="${i < idx ? "done" : i === idx ? "on" : ""}" title="${label}">${label}</button>`).join("")}</div>
  <p class="muted" style="margin:-6px 0 14px;font-size:13px">In <b>${esc(bLabel)} → ${stageLabel(l.stage)}</b> for ${l.daysInStage ? plural(l.daysInStage, "day") : "less than a day"}${l.won_at ? ` · won ${fmtDate(l.won_at)}` : ""}</p>`}
  <div class="grid g-dash">
    <div class="grid" style="align-content:start">
      ${lost ? `<div class="banner">Lost on ${fmtDate(l.lost_at)}. It stays in the Lost file; reopen it if they come back.</div>` : nextCard(l)}
      ${l.board !== "other" && (l.board === "install" || l.survey.length || ["appointment", "survey"].includes(l.stage)) ? surveyCard(l) : ""}
      ${l.order_spec && l.board !== "prospects" ? specCard(l) : ""}
      ${l.board !== "other" ? priceCard(l) : ""}
      ${["install", "payment"].includes(l.board) || (l.payments || []).length ? paymentsCard(l) : ""}
      ${l.snags.length || ["completed", "snags"].includes(l.stage) ? snagsCard(l) : ""}
      ${l.board === "install" && l.order ? remakesCard(l) : ""}
      ${filesCard(l)}
      ${notesCard(l)}
    </div>
    <div class="grid" style="align-content:start">${customerCard(l)}</div>
  </div>`;
  wireLead(l);
}
const reloadLead = l => pageLead(l.ref);
async function go(l, path, body, msg) { try { const r = await leadApi(`/${l.ref}${path}`, body); if (msg) toast(msg); pageLead(l.ref);
  if (path === "/stage" || path === "/signoff") setTimeout(() => { if (location.hash.includes(l.ref) && $("#modal").hidden) pageLead(l.ref); }, 1800); // automatic invoices are emailed in the background
  return r; } catch (er) { toast(er.message); } }

function customerCard(l) {
  return `<section class="card"><h2>Customer <button class="btn sm" type="button" id="editL">Edit</button></h2><div class="pad">
    <div class="kv"><span>Phone</span><span class="num">${esc(l.phone || "–")}</span><span>Email</span><span style="word-break:break-all">${esc(l.email || "–")}</span>
      <span>Address</span><span>${esc(l.address || "–")}${l.postcode ? ", " + esc(l.postcode) : ""}</span>
      ${l.board === "other" ? `<span>Supplier</span><b>${esc(l.supplier_name || "–")}</b>` : `<span>Found you</span><span>${esc(l.source || "–")}</span>`}
      <span>Interested in</span><span>${l.interests.length ? `<span class="tags">${l.interests.map(i => `<span class="tag">${esc(i)}</span>`).join("")}</span>` : "–"}</span>
      ${l.appointment_at ? `<span>${l.board === "install" ? "Survey" : "Appointment"}</span><span>${fmtWhen(l.appointment_at)}</span>` : ""}${l.fit_date ? `<span>Fitting</span><span>${fmtDate(l.fit_date)}</span>` : ""}</div>
    <div class="btns contact" style="margin-top:12px">${l.phone ? `<a class="btn" href="${telHref(l.phone)}">☎ Call</a><a class="btn wa" href="${waHref(l.phone)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}${l.email ? `<button class="btn" type="button" id="mailB">✉ Email</button>` : ""}
      ${l.address ? `<a class="btn" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.address + " " + (l.postcode || ""))}" target="_blank" rel="noopener">Map</a>` : ""}</div>
    <div class="fields" style="margin-top:12px"><label class="fld"><span>Salesperson</span><select class="inp" id="ownerSel">${userOpts(l.owner_id)}</select></label>
      ${l.board !== "prospects" ? `<label class="fld"><span>Fitter</span><select class="inp" id="fitterSel">${userOpts(l.fitter_id, ["Fitter", "Owner"])}</select></label>` : ""}</div>
    <label class="fld" style="margin:0"><span>Access notes (for the fitters)</span><textarea id="accIn" rows="2" placeholder="Parking, pets, key safe…">${esc(l.access_notes || "")}</textarea></label>
    <div style="text-align:right;margin-top:6px"><button class="btn sm" type="button" id="accB">Save notes</button></div>
  </div></section>`;
}

/* ---------- next step card per stage ---------- */
function nextCard(l) {
  const late = l.due === "overdue", when = l.dueAt ? fmtDate(l.dueAt) : "";
  const head = (title, sub) => `<section class="card next ${late ? "late" : ""}"><div class="pad"><div class="eyebrow" style="color:${late ? "var(--bad)" : "var(--accent)"}">Next step${l.due ? " · " + (late ? "overdue" : "due today") : when ? " · " + when : ""}</div><h2 class="nh">${title}</h2>${sub ? `<p class="muted" style="margin:0 0 10px">${sub}</p>` : ""}`;
  const end = "</div></section>";
  const fn = esc(firstName(l.name));
  const st = l.stage;
  if (st === "enquiry") return head(isRoof() ? "Call to book the survey & measure" : "Call to book a first appointment", l.phone ? `Ring ${fn} on ${esc(l.phone)} and book the visit.` : "Book the first visit.") +
    `<div class="inline"><input type="datetime-local" id="apptIn" class="inp" value="${localInput(l.appointment_at)}"><button class="btn pri" type="button" id="apptB">Book appointment</button>${l.phone ? `<a class="btn" href="${telHref(l.phone)}">☎ Call now</a>` : ""}</div>` + end;
  if (st === "appointment" && isRoof()) return head(l.appointment_at ? `Survey & measure ${fmtWhen(l.appointment_at)}` : "Book the survey & measure", "Measure the roof on site, then build the quote. Your price list fills in the quantities and the customer moves to Quoted.") +
    `<div class="inline"><button class="btn pri" type="button" data-buildq>${icon("plus", 16)} Build the quote</button><input type="datetime-local" id="apptIn" class="inp" value="${localInput(l.appointment_at)}"><button class="btn" type="button" id="apptB">${l.appointment_at ? "Change time" : "Book"}</button></div>` + end;
  if (st === "appointment") return head(l.appointment_at ? `First appointment ${fmtWhen(l.appointment_at)}` : "Book the first appointment", "Measure up with the survey sheet, then build the quote. It's priced by the supplier in seconds and the customer moves to Quoted.") +
    `<div class="inline"><button class="btn pri" type="button" data-survey>📐 Survey sheet</button><button class="btn" type="button" data-buildq>${icon("plus", 16)} Build the quote</button><input type="datetime-local" id="apptIn" class="inp" value="${localInput(l.appointment_at)}"><button class="btn" type="button" id="apptB">${l.appointment_at ? "Change time" : "Book"}</button></div>` + end;
  const nxt = { quoted: "fu1", fu1: "fu2", fu2: "fu3" }[st];
  if (nxt) return head(`${stageLabel(nxt)} ${late ? "is overdue" : l.due ? "is due today" : "due " + when}`, `Your saved ${stageLabel(nxt).toLowerCase()} message ${S.integrations.email.connected ? "goes out by email automatically when it's due" : "is ready to send"}. Send it now, or ring ${fn} and log it.`) +
    `<div class="inline"><button class="btn pri" type="button" data-fu="${nxt}" data-send="1">✉ Email ${stageLabel(nxt).toLowerCase()} now</button><button class="btn wa" type="button" data-fu="${nxt}">WhatsApp it</button>
      <button class="btn" type="button" id="fuLog" data-next="${nxt}">✓ Log as done</button>${l.phone ? `<a class="btn" href="${telHref(l.phone)}">☎ Call</a>` : ""}</div>` + end;
  if (st === "fu3") return head("All three follow-ups done. Did they go ahead?", "Won moves them to Orders / Installation. Not ready yet? Put them on hold.") +
    `<div class="inline"><button class="btn ok" type="button" data-won>★ Won</button><button class="btn" type="button" data-stage2="on_hold">⏸ On hold</button><button class="btn bad" type="button" data-lost>✕ Lost</button></div>` + end;
  if (st === "on_hold") return head("On hold", `Parked for now. When ${fn} is ready, move them back to follow-ups or straight to won.`) +
    `<div class="inline"><button class="btn" type="button" data-stage2="fu1">↺ Back to follow-ups</button><button class="btn ok" type="button" data-won>★ Won</button></div>` + end;
  if (st === "survey" && isRoof()) return head(l.appointment_at && new Date(l.appointment_at) > Date.now() ? `Pre-start check ${fmtWhen(l.appointment_at)}` : "Pre-start check", `Won. Do the pre-start check on site (roof, access, scaffold, skip) and get ${fn} to sign on the phone. Then order the materials and book the scaffold.`) +
    `<div class="inline"><button class="btn pri" type="button" data-svform>📝 Pre-start check</button><button class="btn acc" type="button" data-orderform>▣ Materials order</button><input type="datetime-local" id="apptIn" class="inp" value="${localInput(l.appointment_at)}"><button class="btn" type="button" id="apptB">Book the visit</button></div>` + end;
  if (st === "survey") return head(l.appointment_at && new Date(l.appointment_at) > Date.now() ? `Survey ${fmtWhen(l.appointment_at)}` : "Book the survey", `Won, so it's survey time. The survey form is made from the quote: fill in sections A–D, measure every item and get the customer to sign on the phone. Then the order form goes to ${esc(S.cfg.supplier.short)}.`) +
    `<div class="inline"><button class="btn pri" type="button" data-svform>📝 Survey form A–D</button><button class="btn" type="button" data-survey>📐 Measurements</button><button class="btn acc" type="button" data-orderform>▣ Order form</button><input type="datetime-local" id="apptIn" class="inp" value="${localInput(l.appointment_at)}"><button class="btn" type="button" id="apptB">Book survey</button></div>` + end;
  if (st === "order" && isRoof()) return head(l.order ? `Materials ${l.order.ref}: ${{ confirmed: "ordered", in_production: "being picked", dispatched: "out for delivery", delivered: "delivered to site" }[l.order.status]}` : "Order the materials",
    l.order ? `Delivery ${fmtDate(l.order.delivery_date)}. Next, book the scaffold and skip and set the start date.` : "Check the materials list and send it to your merchant.") +
    `<div class="inline">${l.order ? `<button class="btn" type="button" data-orderform>View / amend materials</button><button class="btn" type="button" data-stage2="in_stock">→ Scaffold & skip booked</button>` : `<button class="btn acc" type="button" data-orderform>▣ Materials order</button>`}${fitInputs(l)}</div>` + end;
  if (st === "in_stock" && isRoof()) return head("Scaffold & skip booked: set the start date", `Pick the start date and the lead roofer. ${fn} gets an email confirming the date automatically.`) + `<div class="inline">${fitInputs(l, true)}</div>` + end;
  if (st === "order") return head(l.order ? `Order ${l.order.ref}: ${{ confirmed: "confirmed", in_production: "in production", dispatched: "out for delivery", delivered: "delivered" }[l.order.status]}` : "Send the order form",
    l.order ? `Delivery ${fmtDate(l.order.delivery_date)}. This moves to <b>In stock</b> by itself when ${esc(S.cfg.supplier.short)} delivers.` : "Fill in the full order form and send it to the supplier.") +
    `<div class="inline">${l.order ? `<button class="btn" type="button" data-orderform>View / amend order form</button>` : `<button class="btn acc" type="button" data-orderform>▣ Fill in the order form</button>`}${fitInputs(l)}</div>` + end;
  if (st === "in_stock") return head("In stock: book the fitting", `Pick a date and a fitter. ${fn} gets an email confirming the date automatically.`) + `<div class="inline">${fitInputs(l, true)}</div>` + end;
  if (st === "date_confirmed") return head(`Fitting ${l.fit_date ? fmtDate(l.fit_date) : ""}${l.fitter ? " · " + esc(l.fitter.name) : ""}`, "On the day, the fitter signs the job off from My day: signature, after photos and any snags.") +
    `<div class="inline"><button class="btn pri" type="button" data-signoff>✍ Sign off the job</button><button class="btn" type="button" data-snag>⚑ Log a snag</button>${fitInputs(l)}</div>` + end;
  if (st === "completed" && isRoof()) return head(l.fensa_done_at ? "Completed: guarantee issued" : `${CERT()}${l.fensaDays != null ? ` (${l.fensaDays <= 0 ? "overdue" : l.fensaDays + " days left"})` : ""}`,
    (l.fensa_done_at ? `Guarantee / certificate: <b>${esc(l.fensa_ref)}</b>.` : esc(S.cat.trade.certificate.hint)) + ((fi => fi ? ` <span class="pill st-won">🧾 ${esc(fi.number)} ${fi.sent_at ? "sent to " + fn : "made"} automatically</span>` : l.fensa_done_at ? " Next, send the invoice." : "")((l.invoices || []).find(i => i.data.kind === "final")))) +
    `<div class="inline">${l.fensa_done_at ? "" : `<input type="text" id="fensaIn" placeholder="Guarantee or certificate number" style="max-width:240px"><button class="btn pri" type="button" id="fensaB">Save</button><button class="btn" type="button" data-upload="cert">📎 Upload</button>`}
      <button class="btn ${l.fensa_done_at ? "acc" : ""}" type="button" data-stage2="invoice">→ Move to Payment: Invoice</button><button class="btn" type="button" data-snag>⚑ Log a snag</button></div>` + end;
  if (st === "completed") return head(l.fensa_done_at ? "Completed and registered" : `Register with FENSA / Certass${l.fensaDays != null ? ` (${l.fensaDays <= 0 ? "overdue" : l.fensaDays + " days left"})` : ""}`,
    l.fensa_done_at ? `Registered: <b>${esc(l.fensa_ref)}</b>. Next, send the invoice.` : "Installations must be registered within 30 days. Add the certificate number and upload the certificate here.") +
    `<div class="inline">${l.fensa_done_at ? "" : `<input type="text" id="fensaIn" placeholder="Certificate number" style="max-width:220px"><button class="btn pri" type="button" id="fensaB">Save</button><button class="btn" type="button" data-upload="cert">📎 Upload certificate</button>`}
      <button class="btn ${l.fensa_done_at ? "acc" : ""}" type="button" data-stage2="invoice">→ Move to Payment: Invoice</button><button class="btn" type="button" data-snag>⚑ Log a snag</button></div>` + end;
  if (st === "snags") return head(`${plural(l.openSnags, "snag")} to fix${l.snag_visit ? " · visit " + fmtWhen(l.snag_visit) : ""}`, "Book the visit, tick snags off as they're fixed, then move on to payment.") +
    `<div class="inline"><input type="datetime-local" id="snagVisit" class="inp" value="${localInput(l.snag_visit)}"><button class="btn" type="button" id="snagVisitB">Book visit</button><button class="btn" type="button" data-snag>⚑ Add snag</button><button class="btn ${l.openSnags ? "" : "acc"}" type="button" data-stage2="invoice">→ Payment: Invoice</button></div>` + end;
  if (st === "invoice") { const fi = (l.invoices || []).find(i => i.data.kind === "final");
    if (fi) return head(`Invoice ${esc(fi.number)} ${fi.sent_at ? "sent " + fmtDate(fi.sent_at) : "ready to send"}`, `${gbp(fi.data.balance)} due by ${fmtDate(fi.data.dueDate)}. ${fi.data.auto ? "It was made automatically from the quote" + (fi.sent_at ? " and emailed to " + fn + "." : ".") : ""} Reminders go out by themselves if it's late.`) +
      `<div class="inline"><a class="btn" href="/invoices/${fi.id}" target="_blank" rel="noopener">🧾 Open ${esc(fi.number)}</a><button class="btn ${fi.sent_at ? "" : "acc"}" type="button" data-invsend="${fi.id}">✉ ${fi.sent_at ? "Send again" : "Email it"}</button><button class="btn acc" type="button" data-stage2="check_payment">→ Check payment</button></div>` + end;
    return head("Send the invoice", `Type anything you want on it, like "£500 deposit paid, balance on completion", and the assistant drafts it for you to check.`) + invoiceMaker(l) + end; }
  if (st === "check_payment") return head("Check the payment has arrived", `${gbp(l.owed)} still owed. Tick payments off below as they land, or set up a payment plan.`) +
    `<div class="inline"><button class="btn pri" type="button" data-addpay="1">✓ Record a payment</button><button class="btn" type="button" data-plan>Set up a payment plan</button></div>` + end;
  if (st === "payment_plan") return head(l.nextAction ? `${esc(l.nextAction)}${l.dueAt ? " " + fmtDate(l.dueAt) : ""}` : "Payment plan", `${gbp(l.paid)} paid, ${gbp(l.owed)} to go.${l.latePayments ? ` <b style="color:var(--bad)">${l.latePayments} instalment${l.latePayments > 1 ? "s" : ""} late.</b>` : ""} When the last one's paid it moves to Complete automatically.`) +
    `<div class="inline"><button class="btn" type="button" data-addpay="1">✓ Record a payment</button>${l.phone ? `<a class="btn wa" href="${waHref(l.phone, `Hi ${firstName(l.name)}, just a reminder that your next payment is due. Thanks, ${acctName(S.account)}`)}" target="_blank" rel="noopener">WhatsApp a reminder</a>` : ""}</div>` + end;
  if (st === "complete") return head("Paid in full ✓", l.review_sent_at ? `Thank-you email and Google review request sent ${fmtDate(l.review_sent_at)}.` : "Send the thank-you email with your Google review link.") +
    `<div class="inline"><button class="btn" type="button" data-fu="complete" data-send="1">✉ ${l.review_sent_at ? "Resend" : "Send"} thank-you + review request</button></div>` + end;
  if (l.board === "other") return head(`${stageLabel(st)}${l.supplier_name ? " · " + esc(l.supplier_name) : ""}`, "Keep the other supplier's quote, order confirmation and photos in Files below, and notes in the timeline.") +
    `<div class="inline"><button class="btn" type="button" data-upload="quote">📎 Add a file</button></div>` + end;
  return "";
}
const fitInputs = (l, primary) => `<input type="date" id="fitIn" class="inp" value="${l.fit_date ? localInput(l.fit_date).slice(0, 10) : ""}" title="Fitting date"><select class="inp" id="fitBy" title="Fitter">${userOpts(l.fitter_id, ["Fitter", "Owner"])}</select><button class="btn ${primary ? "pri" : ""}" type="button" id="fitB">${l.fit_date ? "Update fitting" : "Book fitting"}</button>`;

/* ---------- cards ---------- */
function surveyCard(l) {
  const sv = l.survey;
  const measured = sv.filter(o => o.w && o.h).length;
  const size = o => o.w && o.h ? `${o.w}×${o.h}mm${o.qw && (o.qw !== o.w || o.qh !== o.h) ? ` <span class="muted">(quoted ${o.qw}×${o.qh})</span>` : ""}` : `<span style="color:var(--warn)">not measured yet</span>${o.qw ? ` <span class="muted">(quoted ${o.qw}×${o.qh})</span>` : ""}`;
  if (isRoof()) return l.board === "install" ? `<section class="card"><h2>Pre-start check <span class="muted" style="font:500 13px var(--body)">${l.survey_signed ? "✓ signed" : "not done yet"}</span></h2><div class="pad">
    <p class="muted" style="margin:0 0 8px">Roof, access, scaffold, skip and anything extra found, signed by the customer on the phone.</p>
    <div class="btns"><button class="btn ${l.survey_signed ? "" : "pri"}" type="button" data-svform>📝 ${l.survey_signed ? "Open pre-start check" : "Start pre-start check"}</button><a class="btn" href="/api/leads/${encodeURIComponent(l.ref)}/survey-pdf" target="_blank" rel="noopener">PDF</a></div></div></section>` : "";
  return `<section class="card"><h2>Survey <span class="muted" style="font:500 13px var(--body)">${sv.length ? `${measured} of ${plural(sv.length, "item")} measured` : "not done yet"}</span></h2><div class="pad">
    ${sv.length ? `<div class="svlist">${sv.map((o, i) => `<div class="svrow"><b>${i + 1}. ${esc(o.location || "Opening")}</b><span>${({ window: "Window", sash: "Sliding sash", composite: "Palladio door", backdoor: "Back door", french: "French doors", sliding: "Sliding doors", bifold: "Bi-fold", custom: "Other" }[o.type] || "Item")} · ${size(o)}${o.qty > 1 ? " ×" + o.qty : ""}</span>${(o.ticks || []).length ? `<span class="tags">${o.ticks.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</span>` : ""}${o.notes ? `<em>${esc(o.notes)}</em>` : ""}${o.photo ? `<a href="/files/${o.photo}/photo.jpg" target="_blank"><img src="/files/${o.photo}/photo.jpg" alt="Survey photo"></a>` : ""}</div>`).join("")}</div>`
      : `<p class="muted" style="margin:0 0 8px">${l.quote ? `Opens with every item from quote ${esc(l.quote.ref)} already filled in. Just measure, tick anything you spot and snap a photo.` : "Measure each window and door on site. It builds the quote for you."}</p>`}
    <div class="btns" style="margin-top:10px"><button class="btn ${sv.length ? "" : "pri"}" type="button" data-survey>📐 ${sv.length ? "Open measurements" : "Start measuring"}</button>${l.board === "install" ? `<button class="btn" type="button" data-svform>📝 Survey form A–D${l.survey_signed ? " ✓ signed" : ""}</button><a class="btn" href="/api/leads/${encodeURIComponent(l.ref)}/survey-pdf" target="_blank" rel="noopener">Survey PDF</a>` : ""}</div></div></section>`;
}
function specCard(l) {
  const s = l.order_spec;
  if (isRoof()) return `<section class="card"><h2>Materials order <span class="muted" style="font:500 13px var(--body)">${l.order ? "saved as " + l.order.ref : "draft"}${s.merchant && s.merchant.name ? " · " + esc(s.merchant.name) : ""}</span></h2><div class="pad">
    ${s.items.length ? `<table class="uprev" style="width:100%"><thead><tr><th>Material</th><th>For</th><th style="text-align:right">Qty</th></tr></thead><tbody>${s.items.map(it => `<tr><td>${esc(it.desc)}</td><td class="muted">${esc(it.location || "")}</td><td style="text-align:right;white-space:nowrap">${it.qty} ${esc(UNITW(it.unit))}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No materials on the list.</p>`}
    ${s.delivery ? `<p class="muted" style="margin:8px 0 0;font-size:13.5px">Deliver to ${esc(s.delivery.address)}${s.delivery.date ? " · " + esc(s.delivery.date) : ""}</p>` : ""}
    <div class="btns" style="margin-top:10px"><button class="btn" type="button" data-orderform>View / amend</button><a class="btn" href="/api/leads/${encodeURIComponent(l.ref)}/order-pdf" target="_blank" rel="noopener">Materials PDF</a></div></div></section>`;
  return `<section class="card"><h2>Order form <span class="muted" style="font:500 13px var(--body)">${l.order ? "sent as " + l.order.ref : "draft"}</span></h2><div class="pad">
    ${s.items.map((it, i) => `<div class="specrow"><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""}</b><span>${esc(it.desc || "")}</span><span class="muted">${[it.colourOut && `${it.colourOut} / ${it.colourIn}`, it.frameStyle, it.bead && it.bead + " bead", it.glass, it.pattern !== "Clear" && it.pattern, it.handle && it.handle + " handles", it.hardwareColour && it.hardwareColour + " hardware", it.hinges, it.sill && it.sill !== "None" && it.sill + " sill", it.trickleVents !== "None" && it.trickleVents, it.lock, it.letterplate && it.letterplate !== "None" && it.letterplate + " letterplate"].filter(Boolean).map(esc).join(" · ")}</span>${it.notes ? `<em>${esc(it.notes)}</em>` : ""}</div>`).join("")}
    ${s.delivery ? `<p class="muted" style="margin:8px 0 0;font-size:13.5px">Deliver to ${esc(s.delivery.address)}${s.delivery.contact ? " · " + esc(s.delivery.contact) + " " + esc(s.delivery.phone || "") : ""}${s.delivery.date ? " · preferred " + esc(s.delivery.date) : ""}</p>` : ""}
    <div class="btns" style="margin-top:10px"><button class="btn" type="button" data-orderform>View / amend</button><a class="btn" href="/api/leads/${encodeURIComponent(l.ref)}/order-pdf" target="_blank" rel="noopener">Order PDF</a></div></div></section>`;
}
function priceCard(l) {
  const sp = l.suggested;
  return `<section class="card"><h2>Quote &amp; price</h2><div class="pad">
    ${l.quote ? `<div class="li" style="border:1px solid var(--line);border-radius:10px;margin-bottom:12px"><div class="grow"><b>Quote ${l.quote.ref}</b><span>${esc(l.quote.summary)} · lead time ${l.quote.leadDays} working days</span></div>${pill(l.quote.status)}<a class="btn sm" href="#/quote/${l.quote.ref}">Open</a></div>`
      : `<div class="msg" style="background:var(--soft);margin-bottom:12px">No quote yet. ${isRoof() ? "Build one from your price list and the price and your cost are worked out as you go." : "Build one and your cost (Direct Trade frame + CCG glass) is worked out instantly."}</div>`}
    <div class="money">
      <label class="fld" style="margin:0"><span>Your price to customer (inc. VAT)</span><div style="display:flex;gap:6px"><input type="text" id="valIn" inputmode="decimal" value="${l.value || ""}" placeholder="£"><button class="btn" type="button" id="valB">Save</button></div></label>
      <div><span class="muted">Your cost (inc. VAT)</span><b class="num">${l.quote ? gbp(l.quote.cost) : "–"}</b></div>
      <div><span class="muted">Your profit (ex VAT)</span><b class="num" style="color:${l.margin > 0 ? "var(--ok)" : "inherit"}">${l.margin != null ? gbp(l.margin) : "–"}</b></div>
    </div>
    ${sp ? `<div class="suggest"><div><b>${sp.fromPriceList ? "Quote total" : "Price builder suggests"} ${gbp0(sp.price)}</b><span class="muted">${sp.fromPriceList ? `From your price list: ${gbp0(sp.exVat)} + VAT · cost ${gbp0(sp.supply)} · profit ${gbp0(sp.profit)} (${sp.marginPct}%)` : `Supply ${gbp0(sp.supply)} + fitting ${gbp0(sp.fitting)} + waste ${gbp0(sp.disposal)}${sp.extras ? " + extras " + gbp0(sp.extras) : ""} + ${sp.marginPct}% margin + VAT · profit ${gbp0(sp.profit)}`}</span></div>${Math.abs(sp.price - (l.value || 0)) > 1 ? `<button class="btn sm" type="button" id="useSp" data-v="${sp.price}">Use ${gbp0(sp.price)}</button>` : '<span class="pill st-won">In use</span>'}</div>` : ""}
    ${l.stage !== "lost" ? `<div class="btns" style="margin-top:12px"><button class="btn ${l.quote ? "" : "pri"}" type="button" data-buildq>${icon("plus", 16)} ${l.quote ? "Build a new quote" : "Build the quote"}</button>
      ${l.board === "prospects" ? `<button class="btn" type="button" id="propB">✍ ${l.proposal_token ? "Proposal link" : "Send proposal for e-signature"}</button><button class="btn" type="button" id="visB">Add visualiser pictures ${proTag}</button>` : ""}</div>` : ""}
    ${l.signed ? `<p class="good" style="margin:12px 0 0">✓ Proposal signed online by ${esc(l.signed_name)} on ${fmtDate(l.signed_at)}</p>` : ""}
  </div></section>`;
}
function paymentsCard(l) {
  const ps = l.payments || [];
  const today = new Date(new Date().toDateString());
  return `<section class="card"><h2>Payments <span class="muted" style="font:500 13px var(--body)">${gbp(l.paid)} paid · ${gbp(l.owed)} owed</span></h2><div class="pad">
    <div class="meter" style="margin-bottom:10px"><i style="width:${l.value ? Math.min(100, Math.round(l.paid / l.value * 100)) : 0}%;background:var(--ok)"></i></div>
    ${ps.length ? `<div class="list paylist">${ps.map(p => { const late = !p.paid_at && p.due_date && new Date(p.due_date) < today; return `<div class="li"><div class="grow"><b>${esc(p.label)} · ${gbp(p.amount)}</b><span>${p.paid_at ? `✓ Paid ${fmtDate(p.paid_at)}${p.method ? " · " + esc(p.method) : ""}` : p.due_date ? `${late ? '<strong style="color:var(--bad)">Late</strong>, was due' : "Due"} ${fmtDate(p.due_date)}` : "No due date"}</span></div>
      ${p.paid_at ? `<button class="btn sm" type="button" data-unpay="${p.id}">Undo</button>` : `<button class="btn sm ok" type="button" data-pay="${p.id}">✓ Paid</button>`}<button class="rm" type="button" data-delpay="${p.id}" aria-label="Remove">×</button></div>`; }).join("")}</div>` : `<p class="muted" style="margin:0">No payments recorded yet.</p>`}
    <div class="btns" style="margin-top:10px"><button class="btn sm" type="button" data-addpay="1">+ Payment</button><button class="btn sm" type="button" data-plan>Payment plan</button>${l.invoices && l.invoices.length ? l.invoices.map(i => `<a class="btn sm" href="/invoices/${i.id}" target="_blank" rel="noopener">🧾 ${i.data.kind === "deposit" ? "Deposit " : ""}${i.number}${i.sent_at ? " (sent)" : ""}${(i.data.reminders || []).length ? ` · ${i.data.reminders.length} reminder${i.data.reminders.length > 1 ? "s" : ""}` : ""}</a>${i.qb_at ? '<span class="pill st-won">✓ In QuickBooks</span>' : ""}`).join("") : ""}</div>
  </div></section>`;
}
function snagsCard(l) {
  return `<section class="card"><h2>Snags <span class="muted" style="font:500 13px var(--body)">${l.openSnags} open</span></h2><div class="pad">
    ${l.snags.length ? `<div class="list">${l.snags.map(s => `<label class="li snag ${s.done_at ? "done" : ""}"><input type="checkbox" data-snagt="${s.id}" ${s.done_at ? "checked" : ""}><div class="grow"><b style="white-space:normal">${esc(s.text)}</b><span>${s.done_at ? "Fixed " + fmtDate(s.done_at) : "Logged " + fmtDate(s.created_at)}</span></div>${s.photo ? `<a href="${s.photo}" target="_blank"><img class="thumb" src="${s.photo}" alt="Snag photo"></a>` : ""}</label>`).join("")}</div>` : `<p class="muted" style="margin:0">No snags. Nice work.</p>`}
    <div class="btns" style="margin-top:10px"><button class="btn sm" type="button" data-snag>⚑ Add snag</button></div></div></section>`;
}
function remakesCard(l) {
  if (isRoof()) return "";
  return `<section class="card"><h2>Remakes &amp; aftercare</h2><div class="pad">
    ${l.remakes.length ? l.remakes.map(r => `<div class="li" style="border:1px solid var(--line);border-radius:10px;margin-bottom:8px"><div class="grow"><b style="white-space:normal">${r.ref}: ${esc(r.issue)}${r.item ? " · " + esc(r.item) : ""}</b><span style="white-space:normal">${esc(r.detail || "")}${r.supplier_note ? ` · <b>${esc(S.cfg.supplier.short)}:</b> ${esc(r.supplier_note)}` : ""}</span></div><span class="pill st-${r.status === "resolved" ? "won" : r.status === "reported" ? "chased" : "sent"}">${esc(r.statusLabel)}</span>${r.photo ? `<a href="${r.photo}" target="_blank"><img class="thumb" src="${r.photo}" alt=""></a>` : ""}</div>`).join("")
      : `<p class="muted" style="margin:0 0 4px">Something damaged or wrong? Report it straight to ${esc(S.cfg.supplier.short)} with a photo and track the fix here.</p>`}
    <div class="btns" style="margin-top:8px"><button class="btn sm" type="button" id="remakeB">↺ Report a problem</button></div></div></section>`;
}
function filesCard(l) {
  const files = (l.files || []).filter(f => !["signoff"].includes(f.kind));
  const kindLabel = { doc: "Document", photo: "Photo", cert: "Certificate", guarantee: "Guarantee", quote: "Quote", after: "After photo", snag: "Snag", remake: "Remake", vis: "Visualiser", social: "Social" };
  return `<section class="card"><h2>Files <span class="muted" style="font:500 13px var(--body)">${files.length}</span></h2><div class="pad">
    ${files.length ? `<div class="files">${files.map(f => `<div class="file">${/^image\//.test(f.mime) ? `<a href="${f.url}" target="_blank"><img src="${f.url}" alt="${esc(f.name)}" loading="lazy"></a>` : `<a class="doc" href="${f.url}" target="_blank">${f.mime === "application/pdf" ? "PDF" : "FILE"}</a>`}<span>${esc(kindLabel[f.kind] || f.kind)}<br><small class="muted">${esc(f.name)}</small></span>${["doc", "photo", "cert", "guarantee", "quote"].includes(f.kind) ? `<button class="rm" type="button" data-delfile="${f.id}" aria-label="Delete file">×</button>` : ""}</div>`).join("")}</div>` : `<p class="muted" style="margin:0">Quotes, certificates, guarantees, photos: keep them all with the customer.</p>`}
    <div class="btns" style="margin-top:10px"><button class="btn sm" type="button" data-upload="doc">📎 Add document</button><button class="btn sm" type="button" data-upload="photo">📷 Add photos</button>${l.board === "install" || l.board === "payment" ? `<button class="btn sm" type="button" data-upload="guarantee">Guarantee</button>` : ""}</div></div></section>`;
}
function notesCard(l) {
  return `<section class="card"><h2>Notes &amp; activity</h2><div class="pad">
    <form id="nF"><div class="seg" id="nType" style="margin-bottom:8px">${[["note", "✎ Note"], ["call", "☎ Call"], ["email", "✉ Email"]].map(([k, t], i) => `<button type="button" data-nt="${k}" aria-pressed="${i === 0}">${t}</button>`).join("")}</div>
      <div class="voicewrap"><textarea id="nT" rows="2" placeholder="Add a note: what they said, measurements, access, anything to remember"></textarea>
        <button type="button" class="micbtn" id="micB" title="Voice note: talk and it types" aria-label="Voice note">🎙</button></div>
      <div id="voiceBar" class="voicebar" hidden></div>
      <div class="quickrow">${["Called, no answer", "Left a voicemail", "Sent the quote by email", "Thinking about it", "Wants to see samples"].map(t => `<button type="button" data-qn="${esc(t)}">${esc(t)}</button>`).join("")}</div>
      <div style="text-align:right;margin-top:8px"><button class="btn pri" type="submit">Add note</button></div></form>
    <div class="list tl">${l.events.map(e => `<div class="li"><span class="ev ${e.type === "won" ? "won" : e.type === "lost" ? "lost" : ["call", "snag", "remake"].includes(e.type) ? "chased" : ""}">${EVI[e.type] || "•"}</span><div class="grow"><b style="white-space:pre-wrap;font-weight:${["note", "call", "email", "voice"].includes(e.type) ? 500 : 700}">${esc(e.text)}</b><span>${{ call: "Call · ", email: "Email · ", note: "Note · ", voice: "Voice note · " }[e.type] || ""}${e.user_name ? esc(e.user_name) + " · " : ""}${new Date(e.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div></div>`).join("")}</div>
  </div></section>`;
}

/* ---------- wiring ---------- */
function wireLead(l) {
  const on = (sel, fn) => main.querySelectorAll(sel).forEach(b => b.onclick = e => fn(b, e));
  const after = () => pageLead(l.ref);
  on("#editL", () => leadForm(l));
  on("[data-stage]", b => b.dataset.stage === "order" && !l.order ? orderForm(l.ref, after) : go(l, "/stage", { stage: b.dataset.stage }, `Moved to ${stageLabel(b.dataset.stage)}`));
  on("[data-stage2]", b => go(l, "/stage", { stage: b.dataset.stage2 }, `Moved to ${stageLabel(b.dataset.stage2)}`));
  on("[data-invsend]", async b => { b.disabled = true; try { const r = await api(`/api/invoices/${b.dataset.invsend}/send`, { accountCode: S.account }); toast(r.sent ? "Invoice emailed" : r.status === "demo" ? "Demo customer: invoice marked as sent" : "Not sent: " + (r.reason || "")); after(); } catch (e) { toast(e.message); b.disabled = false; } });
  on("#wonB,[data-won]", () => go(l, "/stage", { stage: "won" }, "Won! Moved to Orders / Installation"));
  on("#lostB,[data-lost]", () => go(l, "/stage", { stage: "lost" }, "Moved to the Lost file"));
  on("#reopen", () => go(l, "/stage", { stage: l.quote ? "quoted" : "enquiry" }, "Reopened"));
  on("#moveB", () => moveTo(l, after));
  on("#valB", () => go(l, "", { value: $("#valIn").value }, "Price saved"));
  on("#useSp", b => go(l, "", { value: b.dataset.v }, "Price builder price used"));
  on("[data-buildq]", () => quoteForLead(l));
  on("[data-survey]", () => surveyForm(l));
  on("[data-svform]", () => surveyFormAD(l));
  on("[data-orderform]", () => orderForm(l.ref, after));
  on("#apptB", () => { const v = $("#apptIn").value; if (!v) return toast("Choose a date and time"); go(l, "/appointment", { when: new Date(v).toISOString() }, "Booked"); });
  on("#fitB", () => { const d = $("#fitIn").value; go(l, "/job", { fit_date: d ? new Date(d + "T08:00").toISOString() : "", fitter_id: $("#fitBy").value || null }, d ? "Fitting booked" : "Saved"); });
  on("#snagVisitB", () => { const v = $("#snagVisit").value; go(l, "/job", { snag_visit: v ? new Date(v).toISOString() : "" }, "Snag visit booked"); });
  on("#fensaB", () => go(l, "/job", { fensa_ref: $("#fensaIn").value }, isRoof() ? "Saved" : "FENSA registration saved"));
  on("#fuLog", b => go(l, "/stage", { stage: b.dataset.next }, `${stageLabel(b.dataset.next)} logged`));
  on("[data-fu]", async b => {
    const key = b.dataset.fu;
    if (b.dataset.send) { b.disabled = true; try { const r = await leadApi(`/${l.ref}/message`, { key, send: true, advance: true }); toast(r.sent ? "Email sent" : `Not sent: ${r.reason}`); pageLead(l.ref); } catch (e) { toast(e.message); b.disabled = false; } return; }
    const t = await leadApi(`/${l.ref}/message`, { key });
    window.open(waHref(l.phone, t.body), "_blank", "noopener");
    if ({ quoted: "fu1", fu1: "fu2", fu2: "fu3" }[l.stage] === key) setTimeout(() => go(l, "/stage", { stage: key, note: "sent on WhatsApp" }, `${stageLabel(key)} logged`), 400);
  });
  on("#mailB", () => emailForm(l));
  on("#accB", () => go(l, "", { access_notes: $("#accIn").value }, "Saved"));
  const os = $("#ownerSel"); if (os) os.onchange = () => go(l, "", { owner_id: os.value || null }, "Saved");
  const fs = $("#fitterSel"); if (fs) fs.onchange = () => go(l, "/job", { fitter_id: fs.value || null }, "Fitter saved");
  on("#propB", () => proposalModal(l));
  on("#visB", () => visPicker(l));
  on("[data-addpay]", () => paymentForm(l));
  on("[data-plan]", () => planForm(l));
  on("[data-pay]", b => go(l, `/payments/${b.dataset.pay}/paid`, { paid: true }, "Marked as paid"));
  on("[data-unpay]", b => go(l, `/payments/${b.dataset.unpay}/paid`, { paid: false }, "Marked unpaid"));
  on("[data-delpay]", b => { if (confirm("Remove this payment?")) go(l, `/payments/${b.dataset.delpay}/delete`, {}, "Removed"); });
  main.querySelectorAll("[data-snagt]").forEach(c => c.onchange = () => go(l, `/snags/${c.dataset.snagt}/toggle`, {}, c.checked ? "Snag fixed" : "Snag reopened"));
  on("[data-snag]", () => snagForm(l));
  on("#remakeB", () => remakeForm(l));
  on("[data-signoff]", () => signOffForm(l, after));
  on("[data-upload]", async b => {
    const kind = b.dataset.upload;
    const files = await pickFiles({ accept: kind === "photo" ? "image/*" : "image/*,application/pdf", multiple: true });
    for (const f of files) { try { await leadApi(`/${l.ref}/files`, { kind, name: f.name, dataUrl: f.dataUrl }); } catch (e) { toast(e.message); } }
    if (files.length) { toast(plural(files.length, "file") + " added"); pageLead(l.ref); }
  });
  on("[data-delfile]", b => { if (confirm("Delete this file?")) go(l, `/files/${b.dataset.delfile}/delete`, {}, "Deleted"); });
  if ($("#invDraft")) wireInvoiceMaker(l);
  // notes + voice
  let ntype = "note";
  on("[data-nt]", b => { ntype = b.dataset.nt; main.querySelectorAll("[data-nt]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); });
  on("[data-qn]", b => { const t = $("#nT"); t.value = (t.value ? t.value + ". " : "") + b.dataset.qn; t.focus(); if (/call|voicemail/i.test(b.dataset.qn)) main.querySelector('[data-nt="call"]').click(); if (/email/i.test(b.dataset.qn)) main.querySelector('[data-nt="email"]').click(); });
  $("#nF").onsubmit = e => { e.preventDefault(); const t = $("#nT").value.trim(); if (!t) return toast("Write a note first"); go(l, "/notes", { text: t, type: $("#nT").dataset.voice ? "voice" : ntype }, "Note added"); };
  wireVoice($("#micB"), $("#nT"), $("#voiceBar"), l);
}

/* ---------- voice notes: phone's speech-to-text, then AI tidies it ---------- */
function wireVoice(btn, ta, bar, l) {
  if (!btn) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { btn.title = "Voice notes need Chrome or Safari"; btn.onclick = () => toast("Voice notes need Chrome on Android/Chromebook or Safari on iPhone"); return; }
  let rec = null, base = "";
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = "en-GB"; rec.continuous = true; rec.interimResults = true;
    base = ta.value ? ta.value + " " : "";
    btn.classList.add("rec"); bar.hidden = false; bar.innerHTML = `<span class="recdot"></span> Listening… talk normally, then tap 🎙 again to stop`;
    rec.onresult = e => { let txt = ""; for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript; ta.value = base + txt; };
    rec.onerror = e => { toast(e.error === "not-allowed" ? "Allow the microphone to use voice notes" : "Voice note stopped"); };
    rec.onend = () => {
      rec = null; btn.classList.remove("rec");
      if (!ta.value.trim()) { bar.hidden = true; return; }
      ta.dataset.voice = "1";
      bar.innerHTML = `Got it. <button type="button" class="btn sm" id="tidyB">✨ Tidy with AI</button> <span class="muted">or edit it, then Add note</span>`;
      $("#tidyB").onclick = async () => { $("#tidyB").disabled = true; $("#tidyB").textContent = "Tidying…"; try { const r = await leadApi(`/${l.ref}/tidy`, { text: ta.value }); ta.value = r.text; bar.innerHTML = "✨ Tidied. Check it, then Add note."; } catch (e) { toast(e.message); bar.hidden = true; } };
    };
    rec.start();
  };
}

/* ============================================================================
   POP-UP FORMS
   ========================================================================== */
function quoteForLead(l, basket) {
  if (S.cat.trade && S.cat.trade.key === "roofing") { RF.lead = { ref: l.ref, name: l.name, address: l.address }; RF.job = `${l.name}${l.address ? ", " + l.address : ""}`.slice(0, 120); RF.basket = []; RF.draft = null; location.hash = "#/quote/new"; return; }
  B.lead = { ref: l.ref, name: l.name, address: l.address };
  B.account = S.account; B.basket = basket || []; B.job = `${l.name}${l.address ? ", " + l.address : ""}`.slice(0, 120);
  B.type = "window"; B.draft = newDraft("window"); B.step = 0;
  location.hash = "#/quote/new";
}
function quoteFromSurvey(l) {
  const items = l.survey.filter(o => o.w && o.h).map(o => {
    const base = { type: o.type, location: o.location, w: o.w, h: o.h, qty: o.qty || 1 };
    if (o.type === "window") { const cfg = S.cat.configs.find(c => c.id === (o.config || "2")); return { ...base, system: o.system || "rustique", config: cfg.id, openers: cfg.panes.map((p, i) => i === 0 ? (cfg.panes.length > 1 && p[1] === 0 && p[3] < .4 ? "th" : "shl") : "fixed"), colour: o.colour || "white", glass: S.cat.glass[o.glass] ? o.glass : "toughLam", pattern: o.pattern || "clear" }; }
    if (o.type === "composite") return { ...base, style: S.cat.doorStyles[o.style] ? o.style : "glazed", doorColour: S.cat.doorColours[o.doorColour] ? o.doorColour : "anthWhite", hardware: "chrome", threshold: "pvc", extras: [] };
    if (o.type === "bifold") return { ...base, range: "origin", colour: o.colour || "white", glass: "toughLam", pattern: "clear", panels: Math.max(2, Math.ceil(o.w / S.cat.products.bifold.panelWidth)) };
    return { ...base, colour: o.colour || "white", glass: "toughLam", pattern: "clear" };
  });
  if (!items.length) return toast("Add sizes to the survey first");
  toast(`${plural(items.length, "item")} loaded from the survey. Check them, then save.`);
  quoteForLead(l, items);
}

/* ---------- survey sheet (fills itself in from the quote) ---------- */
const SV_TICKS = ["Rotten sill", "Needs 150mm sill", "Make good inside", "Access issue", "Ladders / scaffold", "Fire escape needed", "Obscure glass", "Trickle vents"];
const svBlank = (last = {}) => ({ type: "window", location: "", config: "2", w: "", h: "", qty: 1, colour: last.colour || "white", glass: "toughLam", pattern: "clear", system: "rustique", notes: "", ticks: [] });
const svOpeners = o => { const cfg = S.cat.configs.find(c => c.id === (o.config || "2")); return cfg.panes.map((p, i) => i === 0 ? (cfg.panes.length > 1 && p[1] === 0 && p[3] < .4 ? "th" : "shl") : "fixed"); };
/** Survey photo button: shows the picture once it's taken, with a retake option. */
function svPhotoBtn(o, i) {
  const src = o.photoData || (o.photo ? `/files/${o.photo}/photo.jpg` : "");
  return src ? `<button type="button" class="svphoto" data-photo="${i}" title="Retake photo"><img class="svthumb" src="${src}" alt="Photo of this opening"><span>Retake</span></button>`
    : `<button type="button" class="btn sm" data-photo="${i}">📷 Photo</button>`;
}
async function surveyForm(l) {
  let start;
  try { start = await leadApi(`/${l.ref}/survey-start`); } catch (e) { return toast(e.message); }
  const rows = start.rows.length ? start.rows.map(r => ({ ...r, ticks: r.ticks || [] })) : [svBlank()];
  const ordered = !!l.order;
  const fit = isFitter();
  const back = () => (fit ? pageMyDay() : pageLead(l.ref));
  const colourOpts = (sel, door) => door ? Object.entries(S.cat.doorColours).map(([k, c]) => `<option value="${k}" ${sel === k ? "selected" : ""}>${esc(c.label)}</option>`).join("") : Object.entries(S.cat.colours).map(([k, c]) => `<option value="${k}" ${sel === k ? "selected" : ""}>${esc(c.label)}</option>`).join("");
  const limits = o => S.cat.products[o.type];
  const sizeWarn = o => { const P = limits(o); if (!o.w || !o.h || !P) return ""; const bad = []; if (+o.w < P.minW || +o.w > P.maxW) bad.push(`width ${P.minW}–${P.maxW}`); if (+o.h < P.minH || +o.h > P.maxH) bad.push(`height ${P.minH}–${P.maxH}`); return bad.length ? `<div class="msg bad svwarn">⚠ Outside what we can make: ${bad.join(", ")} mm</div>` : ""; };
  const pic = o => { try { const it = { ...o, w: +o.w || +o.qw || 1200, h: +o.h || +o.qh || 1000 }; if (it.type === "window" && !(it.openers && it.openers.length)) it.openers = svOpeners(it); if (it.type === "bifold" && !it.panels) it.panels = Math.max(2, Math.ceil(it.w / S.cat.products.bifold.panelWidth)); return NLDraw.item(it, S.cat, 120, 96, { mini: true }); } catch { return ""; } };
  const card = (o, i) => o.fromQuote ? `
    <div class="svcard svq" data-i="${i}">
      <div class="svpic">${pic(o)}</div>
      <div class="svbody">
        <div class="svhead"><b>${i + 1}. ${esc(o.location || "Item " + (i + 1))}${o.qty > 1 ? " ×" + o.qty : ""}</b><button type="button" class="rm" data-del="${i}" aria-label="Remove" title="Not needed after all">×</button></div>
        <div class="muted svdesc">${esc(o.desc || "")}</div>
        <div class="svgrid sv2"><label class="fld"><span>Width mm</span><input type="text" inputmode="numeric" data-f="w" value="${o.w || ""}" placeholder="${o.qw || ""}"></label><label class="fld"><span>Height mm</span><input type="text" inputmode="numeric" data-f="h" value="${o.h || ""}" placeholder="${o.qh || ""}"></label>
          <div class="svq-quoted">Quoted<br><b>${o.qw || "–"} × ${o.qh || "–"}</b></div></div>
        <div class="svwarnbox">${sizeWarn(o)}</div>
        <div class="toggles svticks">${SV_TICKS.map(t => `<button type="button" data-tick="${esc(t)}" aria-pressed="${(o.ticks || []).includes(t)}">${esc(t)}</button>`).join("")}</div>
        <div class="svfoot"><input type="text" data-f="notes" value="${esc(o.notes || "")}" placeholder="Anything else: condition, access, making good…">${svPhotoBtn(o, i)}</div>
      </div></div>` : `
    <div class="svcard" data-i="${i}">
      <div class="svhead"><b>${i + 1}</b><select class="inp" data-f="type">${[["window", "Window"], ["composite", "Front door"], ["french", "French doors"], ["bifold", "Bi-fold"]].map(([k, t]) => `<option value="${k}" ${o.type === k ? "selected" : ""}>${t}</option>`).join("")}</select>
        <input type="text" data-f="location" value="${esc(o.location || "")}" placeholder="Location, e.g. Kitchen"><span class="pill st-enquiry" title="Added on site">Extra</span><button type="button" class="rm" data-del="${i}" aria-label="Remove">×</button></div>
      <div class="svgrid"><label class="fld"><span>Width mm</span><input type="text" inputmode="numeric" data-f="w" value="${o.w || ""}"></label><label class="fld"><span>Height mm</span><input type="text" inputmode="numeric" data-f="h" value="${o.h || ""}"></label>
        <label class="fld"><span>Qty</span><input type="text" inputmode="numeric" data-f="qty" value="${o.qty || 1}"></label>
        ${o.type === "window" ? `<label class="fld"><span>Layout</span><select class="inp" data-f="config">${S.cat.configs.map(c => `<option value="${c.id}" ${o.config === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : o.type === "composite" ? `<label class="fld"><span>Style</span><select class="inp" data-f="style">${Object.entries(S.cat.doorStyles).map(([k, st]) => `<option value="${k}" ${o.style === k ? "selected" : ""}>${esc(st.label)}</option>`).join("")}</select></label>` : "<span></span>"}
        <label class="fld"><span>Colour</span><select class="inp" data-f="${o.type === "composite" ? "doorColour" : "colour"}">${colourOpts(o.type === "composite" ? o.doorColour : o.colour, o.type === "composite")}</select></label>
        ${o.type === "window" ? `<label class="fld"><span>Glass</span><select class="inp" data-f="glass">${Object.entries(S.cat.glass).map(([k, g]) => `<option value="${k}" ${o.glass === k ? "selected" : ""}>${esc(g.label)}</option>`).join("")}</select></label><label class="fld chk"><input type="checkbox" data-f="pattern" ${o.pattern === "obscure" ? "checked" : ""}> Obscure</label>` : ""}</div>
      <div class="svwarnbox">${sizeWarn(o)}</div>
      <div class="toggles svticks">${SV_TICKS.map(t => `<button type="button" data-tick="${esc(t)}" aria-pressed="${(o.ticks || []).includes(t)}">${esc(t)}</button>`).join("")}</div>
      <div class="svfoot"><input type="text" data-f="notes" value="${esc(o.notes || "")}" placeholder="Notes: condition, access, sills…">${svPhotoBtn(o, i)}</div>
    </div>`;
  const draw = () => {
    const fq = rows.some(r => r.fromQuote);
    modal(`<h3>Survey: ${esc(l.name)}</h3>
      <p class="muted" style="margin:0 0 10px">${fit ? `Measure each one (overall frame size in mm), tick anything you spot and snap a photo of each opening. Saving sends it to the office.` : fq ? `Filled in from quote <b>${esc(start.quoteRef)}</b>. Just measure each one (overall frame size in mm), tick anything you spot and snap a photo.${ordered ? "" : " Saving sends the sizes to " + esc(S.cfg.supplier.short) + " and re-prices it instantly."}` : "No quote yet, so add each opening here. Saving builds the quote and prices it instantly."}</p>
      <div class="svform">${rows.map(card).join("")}</div>
      <div class="btns svbtns"><button class="btn" type="button" id="svAdd">+ Add an item</button>
        <span class="btns"><button class="btn" type="button" data-close>Cancel</button>${ordered || fit ? `<button class="btn pri" type="button" id="svSave">Save survey</button>` : `<button class="btn" type="button" id="svSave">Save for now</button><button class="btn pri" type="button" id="svApply">Save &amp; ${start.quoteRef ? "update quote" : "build quote"}</button>`}</span></div>`, { wide: true });
    const box = $("#modalBox");
    box.querySelectorAll(".svcard").forEach(cardEl => {
      const i = +cardEl.dataset.i;
      cardEl.querySelectorAll("[data-f]").forEach(inp => inp.onchange = inp.oninput = e => {
        const f = inp.dataset.f; let v = inp.type === "checkbox" ? (inp.checked ? "obscure" : "clear") : inp.value;
        if (["w", "h", "qty"].includes(f)) { v = v.replace(/\D/g, "").slice(0, 4); if (inp.value !== v) inp.value = v; }
        rows[i][f] = v;
        if (f === "type" && e.type === "change") { rows[i] = { ...rows[i], config: v === "window" ? "2" : undefined, openers: undefined, glass: "toughLam" }; draw(); return; }
        if (f === "config" && e.type === "change") rows[i].openers = undefined;
        if (["w", "h"].includes(f)) { cardEl.querySelector(".svwarnbox").innerHTML = sizeWarn(rows[i]); const pc = cardEl.querySelector(".svpic"); if (pc) pc.innerHTML = pic(rows[i]); }
      });
      cardEl.querySelectorAll("[data-tick]").forEach(b => b.onclick = () => { const t = b.dataset.tick, arr = rows[i].ticks || (rows[i].ticks = []); const k = arr.indexOf(t); if (k >= 0) arr.splice(k, 1); else arr.push(t); b.setAttribute("aria-pressed", String(k < 0)); });
    });
    box.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { const r = rows[+b.dataset.del]; if (r.fromQuote && !confirm(`Remove "${r.location || "this item"}" from the job?`)) return; rows.splice(+b.dataset.del, 1); if (!rows.length) rows.push(svBlank()); draw(); });
    const wirePhoto = b => b.onclick = async () => { const [f] = await pickFiles({ capture: true }); if (!f) return; const i = +b.dataset.photo; rows[i].photoData = f.dataUrl; const t = document.createElement("div"); t.innerHTML = svPhotoBtn(rows[i], i); const nb = t.firstElementChild; b.replaceWith(nb); wirePhoto(nb); };
    box.querySelectorAll("[data-photo]").forEach(wirePhoto);
    $("#svAdd").onclick = () => { rows.push(svBlank(rows[rows.length - 1])); draw(); setTimeout(() => { const c = box.querySelectorAll(".svcard"); c[c.length - 1].scrollIntoView({ block: "nearest" }); c[c.length - 1].querySelector('[data-f="location"]').focus(); }, 30); };
    const save = async apply => {
      const btns = box.querySelectorAll(".svbtns button"); btns.forEach(b => (b.disabled = true));
      for (const r of rows) if (r.photoData) { try { const up = await leadApi(`/${l.ref}/files`, { kind: "photo", name: `survey-${(r.location || "opening").replace(/\W+/g, "-")}.jpg`, dataUrl: r.photoData }); r.photo = up.files[0].id; delete r.photoData; } catch (e) { toast(e.message); } }
      rows.forEach(r => { if (!r.fromQuote && r.type === "window" && !(r.openers && r.openers.length)) r.openers = svOpeners(r); });
      const keep = rows.filter(x => x.fromQuote || x.w || x.h || x.location);
      try { await leadApi(`/${l.ref}/survey`, { openings: keep }); }
      catch (e) { btns.forEach(b => (b.disabled = false)); return toast(e.message); }
      if (!apply) { closeModal(); toast(fit ? "Survey saved. The office has it" : "Survey saved"); return back(); }
      const missing = keep.filter(r => !r.w || !r.h);
      if (missing.length && !confirm(`${plural(missing.length, "item")} not measured yet (${missing.map(r => r.location || "unnamed").join(", ")}). Use the quoted sizes for ${missing.length > 1 ? "those" : "that one"}?`)) { btns.forEach(b => (b.disabled = false)); return; }
      try { const r = await leadApi(`/${l.ref}/survey/apply`, {}); surveyResult(l, r); }
      catch (e) { btns.forEach(b => (b.disabled = false)); toast(e.message); }
    };
    if ($("#svSave")) $("#svSave").onclick = () => save(false);
    if ($("#svApply")) $("#svApply").onclick = () => save(true);
  };
  draw();
}
/** After the survey updates the quote: show the price change and offer to update the customer's price. */
function surveyResult(l, r) {
  const ch = r.change, up = ch > 0;
  const sameSuggest = r.suggested == null || Math.abs(r.suggested - (r.value || 0)) < 1;
  modal(`<div class="svres ${ch == null || ch === 0 ? "" : up ? "up" : "down"}">${ch == null ? "✓" : ch === 0 ? "✓" : up ? "▲" : "▼"}</div>
    <h3>${ch == null ? `Quote ${esc(r.quoteRef)} built from the survey` : ch === 0 ? "Sizes updated, price unchanged" : `Supplier price ${up ? "up" : "down"} ${gbp(Math.abs(ch))}`}</h3>
    <p class="muted" style="margin:0 0 12px">${ch == null ? `${esc(S.cfg.supplier.short)} priced it at <b>${gbp(r.newCost)}</b>.` : `Quote ${esc(r.quoteRef)} is now v${r.version}: <b>${gbp(r.oldCost)}</b> → <b>${gbp(r.newCost)}</b>.`} The order form will use the surveyed sizes and your notes.</p>
    ${!sameSuggest ? `<div class="msg" style="background:var(--soft);margin-bottom:12px">Your price to ${esc(firstName(l.name))} is <b>${r.value ? gbp0(r.value) : "not set"}</b>. With the new supplier price, your price builder suggests <b>${gbp0(r.suggested)}</b>.</div>
      <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" id="srKeep">Keep ${r.value ? gbp0(r.value) : "as it is"}</button><button class="btn pri" type="button" id="srUse">Update to ${gbp0(r.suggested)}</button></div>`
    : `<div class="btns" style="justify-content:flex-end"><button class="btn pri" type="button" id="srKeep">Done</button></div>`}`);
  const done = () => { closeModal(); pageLead(l.ref); };
  $("#srKeep").onclick = done;
  if ($("#srUse")) $("#srUse").onclick = async () => { try { await leadApi(`/${l.ref}`, { value: r.suggested }); toast("Customer price updated"); } catch (e) { toast(e.message); } done(); };
}

/* ---------- full order form ---------- */
async function orderForm(ref, after) {
  let data;
  try { data = await leadApi(`/${ref}/order-form`); } catch (e) { return toast(e.message); }
  if (!data.quoteRef) { toast("Build the quote first, then the order form fills itself in"); const l = await leadApi(`/${ref}`); return quoteForLead(l); }
  if (isRoof()) return materialsOrder(ref, data, after);
  const spec = data.spec, O = data.options;
  let step = "items";
  const has = (i, k) => O[k] && O[k].length;
  const sel = (i, k, label) => has(i, k) ? `<label class="fld"><span>${label}</span><select class="inp" data-i="${i}" data-k="${k}">${(spec.items[i][k] && !O[k].includes(spec.items[i][k]) ? [spec.items[i][k], ...O[k]] : O[k]).map(v => `<option ${spec.items[i][k] === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>` : "";
  const txt = (i, k, label, ph = "") => `<label class="fld"><span>${label}</span><input type="text" data-i="${i}" data-k="${k}" value="${esc(spec.items[i][k] || "")}" placeholder="${ph}"></label>`;
  const sec = t => `<div class="ofsec">${t}</div>`;
  const itemHTML = (it, i) => {
    const t = it.type, win = t === "window", sash = t === "sash", dtDoor = t === "french" || t === "backdoor", pall = t === "composite", bif = t === "bifold", sld = t === "sliding";
    let f = "";
    if (t === "custom") f = sec("Supplier") + txt(i, "supplier", "Supplier") + `<p class="muted ofwide" style="margin:0">Not on the ${esc(S.cfg.supplier.short)} form. It's listed on a separate page of the order PDF.</p>`;
    else if (pall) f = sec("Palladio door") + txt(i, "colourOut", "Colour outside") + txt(i, "colourIn", "Colour inside") + sel(i, "opening", "Opening") + sel(i, "threshold", "Threshold") +
      sec("Hardware") + sel(i, "hardwareColour", "Hardware colour") + sel(i, "doorHandle", "Handle") + sel(i, "cylinder", "Cylinder") + sel(i, "letterplate", "Letterplate") + sel(i, "knocker", "Knocker") + sel(i, "numerals", "Numerals") + sel(i, "spyhole", "Spyhole") +
      `<p class="muted ofwide" style="margin:0">Palladio doors are ordered from Palladio, so this goes on its own page of the order PDF. <a href="${esc(S.cat.palladioDesigner)}" target="_blank" rel="noopener">Palladio designer</a></p>`;
    else {
      f = sec("Frame and colour") + sel(i, "frameStyle", "Frame style") + sel(i, "outer", "Outer frame") + sel(i, "bead", "Bead") + txt(i, "colourOut", "Colour outside") + txt(i, "colourIn", "Colour inside") + (bif ? txt(i, "ral", "RAL / colour") : "") +
        sec("Glass") + sel(i, "glass", "Glass") + sel(i, "pattern", "Pattern") + sel(i, "spacer", "Spacer bar") + (win || sash ? sel(i, "bars", "Bars") : "");
      if (win || sash) f += sec("Hardware and vents") + sel(i, "hardwareColour", "Hardware colour") + sel(i, "handle", "Handles") + (win ? sel(i, "hinges", "Hinges") + sel(i, "restrictors", "Restrictors") : "") + sel(i, "lockType", "Locking") + sel(i, "trickleVents", "Trickle vents") + sel(i, "ventPosition", "Vent position") + (win ? sel(i, "transomDrop", "Transom drop") + sel(i, "wer", "Energy rating") : "");
      if (dtDoor) f += sec("Door") + sel(i, "doorType", "Door type") + sel(i, "opening", "Opening") + sel(i, "midrail", "Midrail") + sel(i, "threshold", "Threshold") + txt(i, "panelLayout", "Panel / glazing layout") +
        sec("Door hardware") + sel(i, "hardwareColour", "Hardware colour") + sel(i, "doorHandle", "Handle") + sel(i, "cylinder", "Cylinder") + sel(i, "lock", "Lock") + sel(i, "doorHinge", "Hinges") + sel(i, "letterplate", "Letterplate") + sel(i, "dogbolts", "Dog bolts") + sel(i, "spyhole", "Spyhole") + sel(i, "trickleVents", "Trickle vents");
      if (sld) f += sec("Sliding door") + sel(i, "slider", "Slider") + txt(i, "panelLayout", "Panel layout (from outside)", "e.g. XO, OXXO") + sel(i, "hardwareColour", "Hardware colour") + sel(i, "cylinder", "Cylinder");
      if (bif) f += sec("Bi-fold (Stellar)") + sel(i, "bifoldConfig", "Configuration") + sel(i, "bifoldOpening", "Opening") + sel(i, "foldDirection", "Fold direction") + sel(i, "masterDoor", "Master door") + sel(i, "bifoldThreshold", "Threshold") + sel(i, "hardwareColour", "Hardware colour");
      f += sec("Cill and extras") + sel(i, "sill", "Cill") + sel(i, "drainage", "Drainage") + sel(i, "sillHorns", "Cill horns") + sel(i, "addOns", "Add-ons");
      if (win) f += `<details class="ofwide"><summary class="muted" style="cursor:pointer">Bay or bow window?</summary><div class="ofgrid">${sel(i, "bayStyle", "Bay style") + sel(i, "bayPoles", "Bay poles") + sel(i, "loadBearing", "Load bearing") + sel(i, "bowCanopy", "Bow canopy") + sel(i, "bayInsulated", "Insulated") + txt(i, "facets", "Facet sizes (mm)", "e.g. 600 / 1200 / 600") + txt(i, "stringLine", "String line / projection (mm)") + txt(i, "brickOpening", "Brick opening (mm)")}</div></details>`;
    }
    return `<details class="ofitem" ${i === 0 ? "open" : ""}><summary><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""} · ${it.w}×${it.h}mm</b><span class="muted">${esc(it.desc || "")}</span></summary>
      <div class="ofgrid">${f}
        <label class="fld ofwide"><span>Notes for the factory</span><input type="text" data-i="${i}" data-k="notes" value="${esc(it.notes || "")}" placeholder="e.g. Handing as drawing, match existing cill"></label>
      </div>
      ${spec.items.filter(x => x.type === t).length > 1 && !pall ? `<button type="button" class="btn sm" data-copy="${i}">Copy these choices to all the other ${{ window: "windows", sash: "sash windows", french: "French doors", backdoor: "back doors", bifold: "bi-folds", sliding: "sliding doors" }[t] || "matching items"}</button>` : ""}</details>`;
  };
  const draw = () => {
    if (step === "items") modal(`<h3>Order form <span class="muted" style="font:500 14px var(--body)">· ${esc(data.quoteRef)} · step 1 of 3</span></h3>
      <p class="muted" style="margin:0 0 10px">Filled in from the quote with your standard spec, in ${esc(S.cfg.supplier.short)}'s own words. Check each item. Glass comes from ${esc(S.cat.glassSupplier.short)}, so frames are ordered unglazed.</p>
      <div class="ofitems">${spec.items.map(itemHTML).join("")}</div>
      <div class="btns" style="justify-content:flex-end;margin-top:12px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="button" id="ofNext">Next: delivery →</button></div>`, { wide: true });
    if (step === "delivery") modal(`<h3>Order form <span class="muted" style="font:500 14px var(--body)">· step 2 of 3 · delivery</span></h3>
      <label class="fld"><span>Delivery address</span><input type="text" data-d="address" value="${esc(spec.delivery.address)}"></label>
      <div class="fields"><label class="fld"><span>Site contact</span><input type="text" data-d="contact" value="${esc(spec.delivery.contact)}"></label><label class="fld"><span>Contact phone</span><input type="text" data-d="phone" inputmode="tel" value="${esc(spec.delivery.phone)}"></label></div>
      <label class="fld"><span>Preferred delivery date (optional)</span><input type="date" data-d="date" value="${esc(spec.delivery.date)}" style="max-width:220px"></label>
      <label class="fld"><span>Access / delivery notes</span><textarea data-d="access" rows="2" placeholder="e.g. Narrow lane, no HGVs. Call 30 min before.">${esc(spec.delivery.access)}</textarea></label>
      <label class="fld"><span>Notes for ${esc(S.cfg.supplier.short)} (optional)</span><textarea data-d="notes" rows="2">${esc(spec.notes || "")}</textarea></label>
      <div class="btns" style="justify-content:space-between;margin-top:6px"><button class="btn" type="button" id="ofBack">← Items</button><button class="btn pri" type="button" id="ofNext">Next: review →</button></div>`, { wide: true });
    if (step === "review") modal(`<h3>Check and send <span class="muted" style="font:500 14px var(--body)">· step 3 of 3</span></h3>
      <div class="ofreview">${spec.items.map((it, i) => `<div class="specrow"><b>${i + 1}. ${esc(it.location || "Item")}${it.qty > 1 ? " ×" + it.qty : ""} · ${it.w}×${it.h}mm</b><span>${esc(it.desc || "")}</span>
        <span class="muted">${Object.entries(it).filter(([k, v]) => !["type", "location", "desc", "w", "h", "qty", "notes"].includes(k) && v && v !== "None" && v !== "No").map(([k, v]) => esc(String(v))).join(" · ")}</span>${it.notes ? `<em>${esc(it.notes)}</em>` : ""}</div>`).join("")}
        <p style="margin:10px 0 0"><b>Deliver to:</b> ${esc(spec.delivery.address || "–")} · ${esc(spec.delivery.contact || "")} ${esc(spec.delivery.phone || "")}${spec.delivery.date ? " · preferred " + esc(spec.delivery.date) : ""}</p>${spec.delivery.access ? `<p class="muted" style="margin:4px 0 0">${esc(spec.delivery.access)}</p>` : ""}</div>
      <div id="ofChk" style="margin-top:12px"></div>
      <label class="fld" style="margin-top:12px"><span>Email the order form to</span><input type="email" id="ofTo" value="${esc(data.ordersTo || S.cat.supplier.email)}"></label>
      <div class="btns" style="justify-content:space-between;margin-top:12px;flex-wrap:wrap"><button class="btn" type="button" id="ofBack">← Back</button>
        <span class="btns"><button class="btn" type="button" id="ofPdf">View order PDF</button><button class="btn" type="button" id="ofSave">Save, I'll send it myself</button><button class="btn acc" type="button" id="ofSend" style="padding:11px 18px">▣ Save &amp; email to ${esc(S.cfg.supplier.short)}</button></span></div>`, { wide: true });
    const box = $("#modalBox");
    if (step === "review" && typeof precheckInto === "function") precheckInto($("#ofChk"), data.quoteRef, spec);
    box.querySelectorAll("[data-k]").forEach(inp => inp.onchange = inp.oninput = () => { spec.items[+inp.dataset.i][inp.dataset.k] = inp.value; });
    box.querySelectorAll("[data-d]").forEach(inp => inp.onchange = inp.oninput = () => { if (inp.dataset.d === "notes") spec.notes = inp.value; else spec.delivery[inp.dataset.d] = inp.value; });
    box.querySelectorAll("[data-copy]").forEach(b => b.onclick = () => {
      const src = spec.items[+b.dataset.copy]; const keys = ["frameStyle", "outer", "bead", "glass", "spacer", "hardwareColour", "handle", "hinges", "restrictors", "lockType", "trickleVents", "ventPosition", "transomDrop", "wer", "sill", "drainage", "sillHorns", "addOns", "colourOut", "colourIn", "doorHandle", "cylinder", "lock", "doorHinge", "threshold"];
      spec.items.forEach(it => { if (it !== src && it.type === src.type) keys.forEach(k => { if (src[k] !== undefined) it[k] = src[k]; }); });
      toast("Copied to all matching items"); draw();
    });
    if ($("#ofNext")) $("#ofNext").onclick = () => { step = step === "items" ? "delivery" : "review"; draw(); };
    if ($("#ofBack")) $("#ofBack").onclick = () => { step = step === "review" ? "delivery" : "items"; draw(); };
    const place = async () => { await leadApi(`/${ref}/order`, { spec }); };
    if ($("#ofPdf")) $("#ofPdf").onclick = async () => { const w = window.open("", "_blank"); try { await leadApi(`/${ref}/order-spec`, { spec }).catch(() => {}); if (w) w.location = `/api/leads/${encodeURIComponent(ref)}/order-pdf?t=${Date.now()}`; } catch (e) { toast(e.message); } };
    if ($("#ofSave")) $("#ofSave").onclick = async () => { try { await place(); closeModal(); toast("Order saved. Download the PDF from the job to send it"); after(); } catch (e) { toast(e.message); } };
    if ($("#ofSend")) $("#ofSend").onclick = async () => { const b = $("#ofSend"); b.disabled = true; b.textContent = "Sending…";
      try { await place(); const r = await api(`/api/leads/${encodeURIComponent(ref)}/order-send`, { to: $("#ofTo").value });
        closeModal(); toast(r.sent ? `Order form emailed to ${r.to} with the PDF` : `Order saved. ${r.reason}`); if (!r.sent) window.open(`/api/leads/${encodeURIComponent(ref)}/order-pdf`, "_blank"); after();
      } catch (e) { toast(e.message); b.disabled = false; b.textContent = `Save & email to ${S.cfg.supplier.short}`; } };
  };
  draw();
}

/* ---------- roofing: materials order to the merchant ---------- */
function materialsOrder(ref, data, after) {
  const spec = data.spec; spec.items = spec.items || []; spec.merchant = spec.merchant || { name: "", email: "" }; spec.delivery = spec.delivery || {};
  const draw = () => {
    modal(`<h3>Materials order</h3><p class="muted" style="margin:0 0 10px">Made from the quote: every material line, added up across the job. Change any quantity, add anything else, then send it to your merchant.</p>
      <div style="overflow-x:auto"><table class="uprev" style="width:100%"><thead><tr><th>Material</th><th>For</th><th style="width:90px">Qty</th><th>Unit</th><th></th></tr></thead><tbody>
      ${spec.items.map((it, i) => `<tr><td><input type="text" data-m="${i}" data-k="desc" value="${esc(it.desc)}" style="width:100%"></td><td class="muted" style="font-size:12.5px">${esc(it.location || "")}</td><td><input type="text" inputmode="decimal" data-m="${i}" data-k="qty" value="${it.qty}" style="width:80px"></td><td>${esc(UNITW(it.unit) || "each")}</td><td><button class="rm" type="button" data-mx="${i}" aria-label="Remove">×</button></td></tr>`).join("")}</tbody></table></div>
      <button class="btn sm" type="button" id="moAdd" style="margin-top:8px">+ Add a material</button>
      <div class="fields" style="margin-top:12px"><label class="fld"><span>Merchant</span><input type="text" id="moMn" value="${esc(spec.merchant.name || "")}" placeholder="e.g. your local roofing merchant"></label><label class="fld"><span>Merchant's email</span><input type="email" id="moMe" value="${esc(spec.merchant.email || data.ordersTo || "")}"></label></div>
      <div class="fields"><label class="fld"><span>Deliver to</span><input type="text" id="moAd" value="${esc(spec.delivery.address || "")}"></label><label class="fld"><span>Delivery date wanted</span><input type="date" id="moDt" value="${esc(spec.delivery.date || "")}"></label></div>
      <label class="fld"><span>Notes for the merchant</span><textarea id="moNo" rows="2">${esc(spec.notes || "")}</textarea></label>
      <div class="btns" style="justify-content:space-between;margin-top:12px;flex-wrap:wrap"><button class="btn" type="button" id="moPdf">View PDF</button>
        <span class="btns"><button class="btn" type="button" id="moSave">Save, I'll send it myself</button><button class="btn acc" type="button" id="moSend">Save &amp; email to merchant</button></span></div>`, { wide: true });
    const box = $("#modalBox");
    box.querySelectorAll("[data-m]").forEach(i => i.oninput = () => { const it = spec.items[+i.dataset.m]; it[i.dataset.k] = i.dataset.k === "qty" ? i.value.replace(/[^0-9.]/g, "") : i.value; });
    box.querySelectorAll("[data-mx]").forEach(b => b.onclick = () => { read(); spec.items.splice(+b.dataset.mx, 1); draw(); });
    $("#moAdd").onclick = () => { read(); spec.items.push({ type: "material", desc: "", unit: "each", qty: 1, location: "" }); draw(); };
    const read = () => { spec.merchant = { name: $("#moMn").value, email: $("#moMe").value }; spec.delivery = { ...spec.delivery, address: $("#moAd").value, date: $("#moDt").value }; spec.notes = $("#moNo").value; };
    const place = async () => { read(); await leadApi(`/${ref}/order`, { spec }); };
    $("#moPdf").onclick = async () => { read(); const w = window.open("", "_blank"); await leadApi(`/${ref}/order-spec`, { spec }).catch(e => toast(e.message)); if (w) w.location = `/api/leads/${encodeURIComponent(ref)}/order-pdf?t=${Date.now()}`; };
    $("#moSave").onclick = async () => { try { await place(); closeModal(); toast("Materials order saved"); after && after(); } catch (e) { toast(e.message); } };
    $("#moSend").onclick = async () => { const b = $("#moSend"); b.disabled = true; b.textContent = "Sending…";
      try { await place(); const r = await api(`/api/leads/${encodeURIComponent(ref)}/order-send`, { to: $("#moMe").value });
        closeModal(); toast(r.sent ? `Materials order emailed to ${r.to} with the PDF` : `Saved. ${r.reason}`); if (!r.sent) window.open(`/api/leads/${encodeURIComponent(ref)}/order-pdf`, "_blank"); after && after();
      } catch (e) { toast(e.message); b.disabled = false; b.textContent = "Save & email to merchant"; } };
  };
  draw();
}

/* ---------- JJ installation survey form, sections A–D (like Paul's paper form) ---------- */
function sigPad(id, val) { return `<div class="sigpad"><canvas id="${id}" width="600" height="160" data-val="${val ? "1" : ""}"></canvas><button type="button" class="btn sm" data-clear="${id}">Clear</button></div>`; }
function wireSig(id, initial) {
  const c = document.getElementById(id); if (!c) return () => "";
  const x = c.getContext("2d"); x.lineWidth = 2.6; x.lineCap = "round"; x.strokeStyle = "#1d1f22";
  let dirty = false, down = false;
  if (initial) { const im = new Image(); im.onload = () => x.drawImage(im, 0, 0, c.width, c.height); im.src = initial; dirty = true; }
  const pos = e => { const r = c.getBoundingClientRect(), p = e.touches ? e.touches[0] : e; return [(p.clientX - r.left) * c.width / r.width, (p.clientY - r.top) * c.height / r.height]; };
  const start = e => { e.preventDefault(); down = true; dirty = true; const [a, b] = pos(e); x.beginPath(); x.moveTo(a, b); };
  const move = e => { if (!down) return; e.preventDefault(); const [a, b] = pos(e); x.lineTo(a, b); x.stroke(); };
  const end = () => (down = false);
  c.addEventListener("pointerdown", start); c.addEventListener("pointermove", move); window.addEventListener("pointerup", end);
  c.style.touchAction = "none";
  document.querySelector(`[data-clear="${id}"]`).onclick = () => { x.clearRect(0, 0, c.width, c.height); dirty = false; };
  return () => dirty ? c.toDataURL("image/png") : "";
}
async function surveyFormAD(l) {
  let d; try { d = await leadApi(`/${l.ref}/survey-form`); } catch (e) { return toast(e.message); }
  const f = d.form, crew = f.crew || "", fitters = (S.users || []).filter(u => u.role === "Fitter").map(u => u.name);
  const ta = (k, label, ph = "", rows = 2) => `<label class="fld"><span>${label}</span><textarea data-sf="${k}" rows="${rows}" placeholder="${ph}">${esc(f[k] || "")}</textarea></label>`;
  const SVB = isRoof() ? S.cat.trade.survey.b : [["existingMaterial", "Existing frames (material, condition)", "e.g. Timber, rotten cills"], ["wallReveal", "Wall and reveal", "e.g. Cavity, plaster reveals"], ["renderMatch", "Render / brick to match", ""], ["access", "Access", "e.g. Ladders front, scaffold rear"], ["internalMakingGood", "Internal making good", "e.g. Plaster and trims"], ["externalMakingGood", "External making good", "e.g. Silicone and trims"]];
  modal(`<h3>${isRoof() ? "Pre-start check" : "Installation survey"}: ${esc(l.name)}</h3><p class="muted" style="margin:0 0 10px">${isRoof() ? `Made from quote ${esc(l.quote_ref || "")}. Check the roof and site, list what's needed and get the customer to sign.` : `Made from quote ${esc(l.quote_ref || "")}. A page per item (sizes, glass and hardware per pane) comes from the measurements and the order form.`}</p>
    <div class="svad">
      <div class="ofsec">A · Customer and job</div>
      <p style="margin:0 0 6px"><b>${esc(l.name)}</b> · ${esc([l.address, l.postcode].filter(Boolean).join(", "))}${l.phone ? " · " + esc(l.phone) : ""}</p>
      <div class="fields"><label class="fld"><span>Surveyed by</span><input type="text" data-sf="surveyor" value="${esc(f.surveyor || (S.me && S.me.name) || "")}"></label>
        <label class="fld"><span>${isRoof() ? "Roofing crew" : "Fitting crew"}</span><input type="text" data-sf="crew" list="crewList" value="${esc(crew)}" placeholder="e.g. ${esc(fitters.slice(0, 2).join(" and ") || "the team")}"><datalist id="crewList">${fitters.map(n => `<option value="${esc(n)}">`).join("")}</datalist></label></div>
      <div class="ofsec">B · ${isRoof() ? "The roof and the site" : "Existing frames and finishes"}</div>
      <div class="fields">${SVB.map(([k, lab, ph]) => ta(k, lab, ph)).join("")}</div>
      <div class="ofsec">C · Materials and equipment</div>
      <div style="overflow-x:auto"><table class="uprev" style="width:100%"><thead><tr><th>Item</th><th>Detail</th><th>Qty</th><th>Ready / due</th></tr></thead><tbody>
        ${f.materials.map((m, i) => `<tr><td>${esc(m.item)}</td><td><input type="text" data-m="${i}" data-mk="detail" value="${esc(m.detail)}"></td><td><input type="text" data-m="${i}" data-mk="qty" value="${esc(m.qty)}" style="width:60px"></td><td><input type="text" data-m="${i}" data-mk="ready" value="${esc(m.ready)}" style="width:110px" placeholder="Ready / date"></td></tr>`).join("")}</tbody></table></div>
      <div class="ofsec">D · Notes and signatures</div>
      ${ta("notes", "Notes", "Anything the fitters or office need to know", 3)}
      <div class="fields"><div class="fld"><span>Customer signature${f.signedAt ? ` <span class="muted">(signed ${fmtDate(f.signedAt)})</span>` : ""}</span>${sigPad("sigC", f.customerSign)}<input type="text" data-sf="signedName" value="${esc(f.signedName || l.name || "")}" placeholder="Customer name"></div>
        <div class="fld"><span>Surveyor signature</span>${sigPad("sigS", f.surveyorSign)}</div></div>
    </div>
    <div class="btns" style="justify-content:space-between;margin-top:12px;flex-wrap:wrap"><a class="btn" href="/api/leads/${encodeURIComponent(l.ref)}/survey-pdf" target="_blank" rel="noopener">Survey PDF</a>
      <span class="btns"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="button" id="sfSave">Save survey form</button></span></div>`, { wide: true });
  const getC = wireSig("sigC", f.customerSign), getS = wireSig("sigS", f.surveyorSign);
  $("#sfSave").onclick = async () => {
    const body = { materials: f.materials.map(m => ({ ...m })) };
    $("#modalBox").querySelectorAll("[data-sf]").forEach(i => (body[i.dataset.sf] = i.value));
    $("#modalBox").querySelectorAll("[data-m]").forEach(i => (body.materials[+i.dataset.m][i.dataset.mk] = i.value));
    body.customerSign = getC(); body.surveyorSign = getS();
    try { await leadApi(`/${l.ref}/survey-form`, body); closeModal(); toast(body.customerSign ? "Survey form saved and signed" : "Survey form saved"); isFitter() ? pageMyDay() : pageLead(l.ref); } catch (e) { toast(e.message); }
  };
}

/* ---------- invoice maker (AI) ---------- */
function invoiceMaker(l) {
  return `<div class="invmaker"><textarea id="invNotes" rows="2" placeholder="e.g. £${Math.round(l.paid || 500)} deposit already paid. Balance due within 7 days. Add £120 for removing the old conservatory roof."></textarea>
    <div class="inline" style="margin-top:8px"><button class="btn acc" type="button" id="invDraft">✨ Draft the invoice ${proTag}</button>${l.invoices.length ? l.invoices.map(i => `<a class="btn sm" href="/invoices/${i.id}" target="_blank">🧾 ${i.number}</a>${i.qb_at ? '<span class="pill st-won">✓ In QuickBooks</span>' : ""}`).join("") : ""}</div>
    <div id="invOut"></div></div>`;
}
function wireInvoiceMaker(l) {
  let draft = null;
  const show = () => {
    const sub = draft.lines.reduce((s, x) => s + (+x.qty || 0) * (+x.unit || 0), 0), vat = sub * draft.vatRate, total = sub + vat, bal = total - (+draft.less || 0);
    $("#invOut").innerHTML = `<div class="invdraft"><div class="msg" style="background:var(--soft);margin-bottom:8px">Drafted from the job: agreed price, VAT and anything already paid. Check it, change anything you like, then save.</div>
      <table><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit ex VAT</th><th></th></tr></thead><tbody>${draft.lines.map((x, i) => `<tr><td><input type="text" data-li="${i}" data-lk="description" value="${esc(x.description)}"></td><td class="r"><input type="text" data-li="${i}" data-lk="qty" value="${x.qty}" style="width:56px"></td><td class="r"><input type="text" data-li="${i}" data-lk="unit" value="${(+x.unit).toFixed(2)}" style="width:100px"></td><td><button class="rm" type="button" data-ldel="${i}">×</button></td></tr>`).join("")}</tbody></table>
      <button class="btn sm" type="button" id="invAdd" style="margin-top:6px">+ Line</button>
      <div class="invtot"><span>Subtotal ${gbp(sub)}</span><span>VAT ${gbp(vat)}</span><span>Total ${gbp(total)}</span><label>Less paid £<input type="text" id="invLess" value="${(+draft.less || 0).toFixed(2)}" style="width:90px"></label><b>Balance ${gbp(bal)}</b></div>
      <label class="fld"><span>Notes on the invoice</span><textarea id="invN2" rows="3">${esc(draft.notes || "")}</textarea></label>
      <div class="btns"><button class="btn pri" type="button" id="invSave">Save invoice</button></div></div>`;
    $("#invOut").querySelectorAll("[data-lk]").forEach(inp => inp.oninput = () => { const x = draft.lines[+inp.dataset.li]; x[inp.dataset.lk] = inp.dataset.lk === "description" ? inp.value : +inp.value.replace(/[£,]/g, "") || 0; clearTimeout(inp._t); inp._t = setTimeout(() => { const f = document.activeElement; const id = f && f.dataset.li + "-" + f.dataset.lk; show(); if (id) { const n = $(`#invOut [data-li="${f.dataset.li}"][data-lk="${f.dataset.lk}"]`); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } }, 600); });
    $("#invOut").querySelectorAll("[data-ldel]").forEach(b => b.onclick = () => { draft.lines.splice(+b.dataset.ldel, 1); show(); });
    $("#invAdd").onclick = () => { draft.lines.push({ description: "", qty: 1, unit: 0 }); show(); };
    $("#invLess").oninput = e => { draft.less = +e.target.value.replace(/[£,]/g, "") || 0; };
    $("#invN2").oninput = e => { draft.notes = e.target.value; };
    $("#invSave").onclick = async () => {
      try { const r = await leadApi(`/${l.ref}/invoice`, draft); const inv = r.invoices[0];
        modal(`<h3>Invoice ${inv.number} saved</h3><p class="muted">Balance due ${gbp(inv.data.balance)}.</p><div class="btns" style="flex-direction:column;align-items:stretch">
          <a class="btn" href="/invoices/${inv.id}" target="_blank" rel="noopener">🧾 Open / print / save as PDF</a>
          ${l.email ? `<button class="btn pri" type="button" id="invSend">✉ Email it to ${esc(firstName(l.name))}</button>` : ""}<button class="btn" type="button" id="invMark">Mark as sent (I'll send it myself)</button>
          <button class="btn qb" type="button" id="invQb">Send to QuickBooks</button>
          <a class="muted" style="font-size:13px;text-align:center" href="/api/invoices/quickbooks.csv?account=${encodeURIComponent(S.account)}" download>or download every invoice as a QuickBooks import file</a></div>`);
        $("#invQb").onclick = async () => { const b = $("#invQb"); b.disabled = true; try { await api(`/api/invoices/${inv.id}/quickbooks`, { accountCode: S.account }); b.textContent = "✓ Sent to QuickBooks"; b.classList.add("ok"); toast("Invoice sent to QuickBooks"); } catch (e) { toast(e.message); b.disabled = false; } };
        const fin = async (path) => { try { const x = await api(path, { accountCode: S.account }); toast(x.sent === false ? `Not emailed: ${x.reason}. Marked as sent.` : "Done"); closeModal(); pageLead(l.ref); } catch (e) { toast(e.message); } };
        if ($("#invSend")) $("#invSend").onclick = () => fin(`/api/invoices/${inv.id}/send`);
        $("#invMark").onclick = () => fin(`/api/invoices/${inv.id}/mark-sent`);
      } catch (e) { toast(e.message); }
    };
  };
  $("#invDraft").onclick = async () => { const b = $("#invDraft"); b.disabled = true; b.textContent = "Drafting…"; try { draft = await leadApi(`/${l.ref}/invoice/draft`, { notes: $("#invNotes").value }); show(); } catch (e) { toast(e.message); } b.disabled = false; b.innerHTML = `✨ Redraft ${proTag}`; };
}

/* ---------- payments ---------- */
function paymentForm(l) {
  const next = (l.payments || []).find(p => !p.paid_at);
  modal(`<h3>Record a payment</h3><form id="payF"><div class="fields"><label class="fld"><span>What for</span><input type="text" name="label" value="${next ? esc(next.label) : l.paid ? "Balance" : "Deposit"}"></label>
    <label class="fld"><span>Amount £</span><input type="text" name="amount" inputmode="decimal" value="${next ? next.amount : l.owed || ""}"></label></div>
    <label class="fld chk"><input type="checkbox" name="paid" checked> Already received</label>
    <label class="fld"><span>Due date (if not received yet)</span><input type="date" name="due_date" style="max-width:220px"></label>
    <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri">Save</button></div></form>`);
  $("#payF").onsubmit = async e => { e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target)); fd.paid = !!fd.paid; if (next && fd.paid && +fd.amount === next.amount && fd.label === next.label) { closeModal(); return go(l, `/payments/${next.id}/paid`, { paid: true }, "Marked as paid"); } try { await leadApi(`/${l.ref}/payments`, fd); closeModal(); toast("Saved"); pageLead(l.ref); } catch (er) { toast(er.message); } };
}
function planForm(l) {
  const d = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
  modal(`<h3>Set up a payment plan</h3><p class="muted" style="margin:0 0 10px">${gbp(l.owed)} left to pay. Split it into monthly instalments, and late ones get flagged on the board and calendar.</p>
    <form id="planF"><div class="fields"><label class="fld"><span>Number of instalments</span><input type="text" name="count" inputmode="numeric" value="3"></label><label class="fld"><span>First instalment due</span><input type="date" name="start" value="${d}"></label></div>
    <label class="fld"><span>Extra deposit now (optional) £</span><input type="text" name="deposit" inputmode="decimal" placeholder="0"></label>
    <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri">Create plan</button></div></form>`);
  $("#planF").onsubmit = async e => { e.preventDefault(); try { await leadApi(`/${l.ref}/payments/plan`, Object.fromEntries(new FormData(e.target))); closeModal(); toast("Payment plan set up"); pageLead(l.ref); } catch (er) { toast(er.message); } };
}

/* ---------- snags, remakes, sign-off ---------- */
function snagForm(l, after = () => pageLead(l.ref)) {
  let photo = null;
  modal(`<h3>Log a snag</h3><form id="snF"><label class="fld"><span>What needs fixing?</span><input type="text" name="text" required placeholder="e.g. Bedroom window handle loose"></label>
    <button type="button" class="btn" id="snP">📷 Add photo</button> <span id="snPs" class="muted"></span>
    <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri">Save snag</button></div></form>`);
  $("#snP").onclick = async () => { const [f] = await pickFiles({ capture: true }); if (f) { photo = f.dataUrl; $("#snPs").textContent = "✓ Photo added"; } };
  $("#snF").onsubmit = async e => { e.preventDefault(); try { await leadApi(`/${l.ref}/snags`, { text: new FormData(e.target).get("text"), photo }); closeModal(); toast("Snag logged"); after(); } catch (er) { toast(er.message); } };
  setTimeout(() => $("#snF [name=text]").focus(), 30);
}
function remakeForm(l, after = () => pageLead(l.ref)) {
  let photo = null;
  const items = l.order_spec ? l.order_spec.items.map((it, i) => `${i + 1}. ${it.location || "Item"} (${it.desc || ""})`.slice(0, 150)) : [];
  modal(`<h3>Report a problem to ${esc(S.cfg.supplier.short)}</h3><p class="muted" style="margin:0 0 10px">It goes straight to the supplier as a remake request. You'll see their reply here.</p>
    <form id="rmF"><label class="fld"><span>Which item?</span><select class="inp" name="item"><option value="">Whole order / not sure</option>${items.map(x => `<option>${esc(x)}</option>`).join("")}</select></label>
    <div class="fld"><span>What's wrong?</span><div class="toggles">${S.crm.remakeIssues.map((x, i) => `<label class="tgl"><input type="radio" name="issue" value="${esc(x)}" ${i === 0 ? "checked" : ""}> ${esc(x)}</label>`).join("")}</div></div>
    <label class="fld"><span>Details</span><textarea name="detail" rows="2" placeholder="e.g. Crack in the bottom corner of the obscure unit, spotted when unloading"></textarea></label>
    <button type="button" class="btn" id="rmP">📷 Add photo</button> <span id="rmPs" class="muted"></span>
    <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button><button class="btn acc">Send to ${esc(S.cfg.supplier.short)}</button></div></form>`);
  $("#rmP").onclick = async () => { const [f] = await pickFiles({ capture: true }); if (f) { photo = f.dataUrl; $("#rmPs").textContent = "✓ Photo added"; } };
  $("#rmF").onsubmit = async e => { e.preventDefault(); try { await leadApi(`/${l.ref}/remakes`, { ...Object.fromEntries(new FormData(e.target)), photo }); closeModal(); toast(`Sent to ${S.cfg.supplier.short}`); after(); } catch (er) { toast(er.message); } };
}
function signOffForm(l, after) {
  const photos = [];
  modal(`<h3>Sign off: ${esc(l.name)}</h3><p class="muted" style="margin:0 0 10px">Hand the phone to the customer to check the work and sign. Add after photos too, and they can go on social media.</p>
    <label class="fld"><span>Customer name</span><input type="text" id="soName" value="${esc(l.name)}"></label>
    <label class="fld"><span>Signature</span><canvas id="soPad" class="sigpad"></canvas></label>
    <div class="btns"><button type="button" class="btn sm" id="soClr">Clear signature</button><button type="button" class="btn sm" id="soPh">📷 Add after photos</button><span id="soPs" class="muted" style="align-self:center"></span></div>
    <label class="fld" style="margin-top:10px"><span>Notes (optional)</span><input type="text" id="soNotes" placeholder="e.g. Customer very happy. Old frames taken away."></label>
    <div class="btns" style="justify-content:flex-end;margin-top:6px"><button class="btn" type="button" data-close>Cancel</button><button class="btn ok" type="button" id="soGo">✓ Sign off job</button></div>`);
  const pad = sigPad($("#soPad"));
  $("#soClr").onclick = () => pad.clear();
  $("#soPh").onclick = async () => { const fs = await pickFiles({ multiple: true, capture: false }); fs.forEach(f => photos.push(f.dataUrl)); $("#soPs").textContent = photos.length ? `✓ ${plural(photos.length, "photo")}` : ""; };
  $("#soGo").onclick = async () => {
    if (pad.empty()) return toast("Ask the customer to sign first");
    const b = $("#soGo"); b.disabled = true; b.textContent = "Saving…";
    try { await leadApi(`/${l.ref}/signoff`, { name: $("#soName").value, signature: pad.png(), photos, notes: $("#soNotes").value }); closeModal(); toast("Job signed off ✓"); after(); } catch (e) { toast(e.message); b.disabled = false; b.textContent = "✓ Sign off job"; }
  };
}

/* ---------- proposal, visualiser, email ---------- */
async function proposalModal(l) {
  let r; try { r = await leadApi(`/${l.ref}/proposal`, {}); } catch (e) { return toast(e.message); }
  const url = location.origin + "/p/" + r.proposal_token;
  if (!l.value) toast("Tip: set the customer's price first");
  const msg = `Hi ${firstName(l.name)}, here's your proposal from ${acctName(S.account)}. You can check everything and sign online: ${url}`;
  modal(`<h3>Proposal for ${esc(l.name)}</h3><p class="muted" style="margin:0">A branded page with the items, price${(l.files || []).some(f => f.kind === "vis") ? ", their house with the new windows" : ""}, an e-signature and a deposit button. When they sign, they move to <b>Won</b> automatically.</p>
    <div class="linkbox"><code>${esc(url)}</code><button class="btn sm" type="button" id="pCopy">Copy</button></div>
    <div class="btns" style="flex-direction:column;align-items:stretch">
      <a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Preview it</a>
      ${l.phone ? `<a class="btn wa" href="${waHref(l.phone, msg)}" target="_blank" rel="noopener">Send on WhatsApp</a>` : ""}
      ${l.email ? `<button class="btn pri" type="button" id="pMail">✉ Email it to ${esc(firstName(l.name))}</button>` : ""}</div>`);
  $("#pCopy").onclick = () => copy(url);
  if ($("#pMail")) $("#pMail").onclick = () => emailForm(l, { subject: `Your proposal from ${acctName(S.account)}`, body: `Hi ${firstName(l.name)},\n\nThank you for having us round. Your proposal is ready. You can check the details and sign online here:\n${url}\n\nAny questions, just reply to this email.\n\nThanks,\n${userName(S.user) || acctName(S.account)}` });
  pageLead(l.ref);
}
async function visPicker(l) {
  const data = await api(`/api/visualisations?account=${S.account}`);
  if (!data.items.length) { modal(`<h3>No visualisations yet</h3><p class="muted">Upload ${esc(firstName(l.name))}'s house photo in the Visualiser first, then add it here.</p><div class="btns"><a class="btn pri" href="#/visualiser" data-close>Open the Visualiser</a></div>`); return; }
  modal(`<h3>Add visualiser pictures to the proposal</h3><div class="gallery" style="padding:0">${data.items.map(v => `<button type="button" data-v="${v.id}"><img src="${v.after}" alt=""><span>${esc((S.cat.colours[v.colour] || {}).label || v.colour)}</span></button>`).join("")}</div>`);
  $("#modalBox").querySelectorAll("[data-v]").forEach(b => b.onclick = async () => { closeModal(); await go(l, "/vis", { visId: b.dataset.v }, "Added to the proposal"); });
}
function emailForm(l, pre = {}) {
  modal(`<h3>Email ${esc(l.name)}</h3>${S.integrations.email.connected ? "" : `<div class="msg" style="background:var(--soft);margin-bottom:8px">Email isn't connected yet, so this is saved to the timeline but not sent. Connect it in Settings.</div>`}
    <form id="emF"><label class="fld"><span>To</span><input type="text" name="to" value="${esc(l.email)}"></label><label class="fld"><span>Subject</span><input type="text" name="subject" value="${esc(pre.subject || "")}"></label>
    <label class="fld"><span>Message</span><textarea name="body" rows="8">${esc(pre.body || `Hi ${firstName(l.name)},\n\n\n\nThanks,\n${userName(S.user) || acctName(S.account)}`)}</textarea></label>
    <div class="btns" style="justify-content:flex-end"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri">Send</button></div></form>`);
  $("#emF").onsubmit = async e => { e.preventDefault(); try { const r = await leadApi(`/${l.ref}/email`, Object.fromEntries(new FormData(e.target))); closeModal(); toast(r.sent ? "Email sent" : `Saved, not sent: ${r.reason}`); pageLead(l.ref); } catch (er) { toast(er.message); } };
}
