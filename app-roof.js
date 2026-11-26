/* ============================================================================
   ROOFING: quote builder + price list
   Pick the job → measure the roof (length, depth, pitch, style) → the lines fill
   in from the price list with quantities worked out → change anything → add the
   area to the quote. Your cost and the customer price show as you go.
   ========================================================================== */
const RF = { draft: null, basket: [], job: "", lead: null, step: 0 };
const TR = () => S.cat.trade;
const BOOK = () => S.cat.roofPrices || {};
const UNIT = u => (TR().units || {})[u] || u;
const STYLE_LABEL = { gable: "Gable", hip: "Hipped", leanto: "Lean-to", flat: "Flat" };
const r1 = n => Math.round((+n || 0) * 10) / 10;

function rfMeasure(m) {
  const style = m.style || "gable", L = +m.length || 0, W = +m.depth || 0, pitch = style === "flat" ? 0 : Math.min(70, Math.max(5, +m.pitch || 35)), c = Math.cos(pitch * Math.PI / 180);
  const o = { style, length: L, depth: W, pitch, area: 0, ridge: 0, hip: 0, verge: 0, eaves: 0, abutment: 0, perimeter: r1(2 * (L + W)) };
  if (!L || !W) return o;
  if (style === "flat") return { ...o, area: r1(L * W), eaves: r1(L), verge: r1(2 * W), trims: r1(L + 2 * W) };
  if (style === "leanto") { const raft = W / c; return { ...o, area: r1(L * raft), verge: r1(2 * raft), eaves: r1(L), abutment: r1(L) }; }
  const raft = (W / 2) / c;
  if (style === "gable") return { ...o, area: r1(L * W / c), ridge: r1(L), verge: r1(4 * raft), eaves: r1(2 * L) };
  const hip = Math.sqrt(raft * raft + (W / 2) ** 2);
  return { ...o, area: r1(L * W / c), ridge: r1(Math.max(L - W, 0)), hip: r1(4 * hip), eaves: r1(2 * (L + W)) };
}
function rfQty(key, unit, me, kind) {
  if (!me || !me.area) return 1;
  if (kind === "roofline") { if (unit === "m") return r1(me.eaves || me.length); if (key === "downpipe") return 2; return 1; }
  if (unit === "m2") return r1(me.area * (/felt|battens|tiles|slate/.test(key) ? 1.1 : 1));
  const map = { dry_ridge: me.ridge, dry_hip: me.hip, dry_verge: me.verge, eaves_vent: me.eaves, flat_trims: me.trims || me.perimeter, lead_flashing: me.abutment || 4, scaffold_house: 2 };
  if (key in map) return r1(map[key]);
  if (unit === "m") return r1(me.eaves || me.length);
  return 1;
}
function rfNew(job) {
  const J = TR().jobs[job], m = J.kind === "flat" ? { style: "flat", length: "", depth: "", pitch: 0 } : { style: "gable", length: "", depth: "", pitch: 35 };
  return { type: "roof", job, location: J.kind === "flat" ? "Flat roof" : J.kind === "roofline" ? "Roofline" : J.kind === "item" ? J.label : "Main roof", measure: m, lines: [], touched: false };
}
/** Fill the lines in from the job's list and the measurements (keeps anything you've changed). */
function rfFill(d, force) {
  const J = TR().jobs[d.job], me = rfMeasure(d.measure), book = BOOK();
  if (d.touched && !force) { d.lines.forEach(l => { if (!l.edited) l.qty = rfQty(l.key, l.unit, me, J.kind); }); return; }
  const custom = d.lines.filter(l => l.own);
  d.lines = J.lines.filter(k => book[k]).map(k => ({ key: k, label: book[k].label, unit: book[k].unit, section: book[k].section, qty: rfQty(k, book[k].unit, me, J.kind), cost: book[k].cost, rate: book[k].rate, material: book[k].material, demo: book[k].demo })).filter(l => l.qty > 0).concat(custom);
}
const rfTotals = lines => ({ cost: lines.reduce((s, l) => s + (+l.qty || 0) * (+l.cost || 0), 0), sell: lines.reduce((s, l) => s + (+l.qty || 0) * (+l.rate || 0), 0) });

function pageRoofBuilder() {
  if (!RF.draft) RF.draft = rfNew("reroof_tiles");
  const jobs = TR().jobs;
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Quote builder</div><h1>New roofing quote</h1><p>Pick the job, measure the roof and the price list fills in the quantities. Change anything, then add the area to the quote.</p></div></div>
  ${RF.lead ? `<div class="banner leadban">Quoting for <b>${esc(RF.lead.name)}</b>${RF.lead.address ? " · " + esc(RF.lead.address) : ""}. <a href="#/leads/${RF.lead.ref}">Back to customer</a> <button type="button" class="btn sm" id="rfUnlink">Not for this customer</button></div>` : ""}
  <div class="builder rfb">
    <section class="card wiz">
      <div class="types rftypes" role="group" aria-label="Job">${Object.entries(jobs).map(([k, j]) => `<button type="button" data-job="${k}" aria-pressed="${RF.draft.job === k}">${NLDraw.item({ type: "roof", job: k, measure: { style: j.kind === "flat" ? "flat" : k === "reroof_tiles" ? "hip" : "gable", length: 8, depth: 7, pitch: 35 }, lines: j.lines.map(x => ({ key: x })) }, S.cat, 54, 40, { mini: true })}${esc(j.label)}</button>`).join("")}</div>
      <div class="sbody" id="rfBody"></div>
      <div class="wfoot"><span class="muted" id="rfMsg" style="align-self:center;font-size:13px"></span><button class="btn acc" type="button" id="rfAdd">Add to quote ＋</button></div>
    </section>
    <div class="grid" style="align-content:start">
      <section class="card preview"><h2><span id="rfT">Area</span><span class="muted" id="rfS" style="font:500 13px var(--body)"></span></h2><div class="pv" id="rfPv"></div><div class="costbox" id="rfCost"></div></section>
      <section class="card basket"><h2>Quote <span class="muted" id="rfCount" style="font:500 13px var(--body)"></span></h2>
        <div class="pad" style="padding-bottom:6px"><label class="fld"><span>Job reference</span><input type="text" id="rfJob" placeholder="e.g. Smith, 12 Marine Road" value="${esc(RF.job || (RF.lead ? RF.lead.name : ""))}"></label></div>
        <div id="rfList"></div>
        <div class="wfoot"><span class="muted" style="font-size:13px;align-self:center" id="rfTot"></span><button class="btn pri" type="button" id="rfSave">Save quote</button></div></section>
    </div>
  </div>`;
  main.querySelectorAll("[data-job]").forEach(b => b.onclick = () => { const keep = RF.draft.measure; RF.draft = rfNew(b.dataset.job); const J = jobs[b.dataset.job]; if (keep.length && (J.kind === "flat") === (keep.style === "flat")) RF.draft.measure = { ...keep }; rfFill(RF.draft, true); main.querySelectorAll("[data-job]").forEach(x => x.setAttribute("aria-pressed", String(x === b))); rfRender(); });
  $("#rfJob").oninput = e => (RF.job = e.target.value);
  $("#rfAdd").onclick = rfAdd;
  $("#rfSave").onclick = rfSave;
  if ($("#rfUnlink")) $("#rfUnlink").onclick = () => { RF.lead = null; RF.job = ""; pageRoofBuilder(); };
  rfFill(RF.draft, !RF.draft.touched && !RF.draft.lines.length);
  rfRender(); rfBasket();
}
function rfRender() {
  const d = RF.draft, J = TR().jobs[d.job], m = d.measure, me = rfMeasure(m), book = BOOK();
  const secs = TR().sections, bySec = {};
  d.lines.forEach((l, i) => (bySec[l.section || "extra"] = bySec[l.section || "extra"] || []).push([l, i]));
  const measuring = J.kind !== "item";
  $("#rfBody").innerHTML = `
    <label class="fld"><span>Area name (shows on the quote)</span><input type="text" id="rfLoc" value="${esc(d.location)}" placeholder="e.g. Main roof, Garage, Rear extension"></label>
    <div class="ofsec">${measuring ? "Measure the roof" : "Measurements (optional)"}</div>
    <div class="seg rfstyle" style="flex-wrap:wrap;margin-bottom:10px">${(J.kind === "flat" ? ["flat"] : ["gable", "hip", "leanto"]).map(s => `<button type="button" data-style="${s}" aria-pressed="${m.style === s}">${STYLE_LABEL[s]}</button>`).join("")}</div>
    <div class="fields" style="grid-template-columns:repeat(3,1fr)">
      <label class="fld"><span>${m.style === "gable" ? "Length (ridge side)" : "Length"} m</span><input type="text" inputmode="decimal" id="rfL" value="${esc(m.length)}" placeholder="e.g. 8.5"></label>
      <label class="fld"><span>${m.style === "leanto" ? "Projection" : "Depth (front to back)"} m</span><input type="text" inputmode="decimal" id="rfW" value="${esc(m.depth)}" placeholder="e.g. 7"></label>
      ${m.style === "flat" ? `<div></div>` : `<label class="fld"><span>Pitch °</span><input type="text" inputmode="numeric" id="rfP" value="${esc(m.pitch)}" list="rfPitches"><datalist id="rfPitches">${[15, 22.5, 30, 35, 40, 45, 50].map(p => `<option value="${p}">`).join("")}</datalist></label>`}
    </div>
    <p class="hint" style="margin:2px 0 10px">${rfHint(me)}</p>
    <div class="ofsec">Lines <span class="muted" style="font-weight:500;text-transform:none;letter-spacing:0">quantity · your price each · line total (ex VAT)</span></div>
    <div id="rfLines"></div>
    <div class="rfadd">
      <select class="inp" id="rfPick"><option value="">+ Add a line from your price list…</option>${secs.map(([k, label]) => { const opts = Object.values(book).filter(p => p.section === k); return opts.length ? `<optgroup label="${esc(label)}">${opts.map(p => `<option value="${esc(p.key)}">${esc(p.label)} · ${gbp(p.rate)} ${UNIT(p.unit)}</option>`).join("")}</optgroup>` : ""; }).join("")}</select>
      <button type="button" class="btn sm" id="rfOwn">+ One-off line</button>
      ${d.touched ? `<button type="button" class="btn sm" id="rfReset">Start the lines again</button>` : ""}
    </div>
    <label class="fld" style="margin-top:10px"><span>Notes for this area (shows on the quote)</span><textarea id="rfNotes" rows="2" placeholder="e.g. Existing ridge tiles reused where sound">${esc(d.notes || "")}</textarea></label>`;
  const body = $("#rfBody");
  body.querySelectorAll("[data-style]").forEach(b => b.onclick = () => { m.style = b.dataset.style; rfFill(d); rfRender(); });
  const num = (el, k) => { el.oninput = () => { el.value = el.value.replace(/[^0-9.]/g, ""); m[k] = el.value; rfFill(d); rfLive(); }; };
  num($("#rfL"), "length"); num($("#rfW"), "depth"); if ($("#rfP")) num($("#rfP"), "pitch");
  $("#rfLoc").oninput = e => { d.location = e.target.value; rfPreview(); };
  $("#rfNotes").oninput = e => (d.notes = e.target.value);
  $("#rfPick").onchange = e => { const p = book[e.target.value]; e.target.value = ""; if (!p) return; d.lines.push({ key: p.key, label: p.label, unit: p.unit, section: p.section, qty: rfQty(p.key, p.unit, rfMeasure(m), J.kind), cost: p.cost, rate: p.rate, material: p.material, demo: p.demo, edited: true }); d.touched = true; rfLinesRender(); rfPreview(); };
  $("#rfOwn").onclick = rfOwnLine;
  if ($("#rfReset")) $("#rfReset").onclick = () => { d.touched = false; d.lines = []; rfFill(d, true); rfRender(); };
  rfLinesRender(); rfPreview();
}
/** Redraw just the lines (so typing in the size boxes never loses your place). */
function rfLinesRender() {
  const d = RF.draft, secs = TR().sections, bySec = {}, box = $("#rfLines"); if (!box) return;
  d.lines.forEach((l, i) => (bySec[l.section || "extra"] = bySec[l.section || "extra"] || []).push([l, i]));
  box.innerHTML = `<div class="rflines">${secs.filter(([k]) => bySec[k]).map(([k, label]) => `<div class="rfsec">${esc(label)}</div>${bySec[k].map(([l, i]) => `<div class="rfline">
        <span class="rfl">${esc(l.label)}${l.demo ? '<span class="demotag">DEMO</span>' : ""}</span>
        <span class="rfq"><input type="text" inputmode="decimal" data-q="${i}" value="${l.qty}" aria-label="Quantity"><em>${UNIT(l.unit)}</em></span>
        <span class="rfr"><i>£</i><input type="text" inputmode="decimal" data-r="${i}" value="${l.rate}" aria-label="Price each"></span>
        <b class="rft">${gbp((+l.qty || 0) * (+l.rate || 0))}</b>
        <button class="rm" type="button" data-x="${i}" aria-label="Remove line">×</button></div>`).join("")}`).join("") || `<p class="muted">No lines yet. Add one below.</p>`}</div>`;
  box.querySelectorAll("[data-q]").forEach(i => i.oninput = () => { const l = d.lines[+i.dataset.q]; l.qty = i.value.replace(/[^0-9.]/g, ""); l.edited = true; d.touched = true; rfRow(i, l); rfPreview(); });
  box.querySelectorAll("[data-r]").forEach(i => i.oninput = () => { const l = d.lines[+i.dataset.r]; l.rate = i.value.replace(/[^0-9.]/g, ""); d.touched = true; rfRow(i, l); rfPreview(); });
  box.querySelectorAll("[data-x]").forEach(b => b.onclick = () => { d.lines.splice(+b.dataset.x, 1); d.touched = true; rfLinesRender(); rfPreview(); });
}
function rfHint(me) {
  return me.area ? `<b>${me.area} m²</b> of roof${me.ridge ? ` · ridge ${me.ridge} m` : ""}${me.hip ? ` · hips ${me.hip} m` : ""}${me.verge ? ` · verges ${me.verge} m` : ""}${me.eaves ? ` · eaves ${me.eaves} m` : ""}. Measured on plan; the pitch is added for you.` : "Type the plan size from the ground, a drawing or Google Earth. The roof area, ridge, hips and verges are worked out for you.";
}
function rfRow(input, l) { const row = input.closest(".rfline"); if (row) row.querySelector(".rft").textContent = gbp((+l.qty || 0) * (+l.rate || 0)); }
function rfLive() {
  const hint = $("#rfBody .hint"); if (hint) hint.innerHTML = rfHint(rfMeasure(RF.draft.measure));
  rfLinesRender(); rfPreview();
}
function rfPreview() {
  const d = RF.draft, me = rfMeasure(d.measure), t = rfTotals(d.lines);
  $("#rfT").textContent = `${d.location || "Area"} `;
  $("#rfS").textContent = TR().jobs[d.job].label;
  $("#rfPv").innerHTML = NLDraw.item({ ...d, measure: me }, S.cat, 520, 300, { dims: !!me.area });
  const margin = t.sell - t.cost;
  $("#rfCost").innerHTML = d.lines.length ? `<div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-end">
    <div><div class="muted" style="font-size:12.5px">Customer price (ex VAT)</div><div class="big">${gbp(t.sell)}</div><div class="muted" style="font-size:12.5px">${gbp(t.sell * 1.2)} inc VAT</div></div>
    <div><div class="muted" style="font-size:12.5px">Your cost</div><div style="font:700 18px var(--display)">${gbp(t.cost)}</div></div>
    <div><div class="muted" style="font-size:12.5px">Your margin</div><div style="font:700 18px var(--display);color:${margin >= 0 ? "var(--ok)" : "var(--bad)"}">${gbp(margin)}${t.sell ? ` (${Math.round(margin / t.sell * 100)}%)` : ""}</div></div></div>
    ${d.lines.some(l => l.demo) ? `<p class="muted" style="font-size:12.5px;margin:6px 0 0">Lines marked DEMO use demo prices. Set your own in <a href="#/prices">Price list</a>.</p>` : ""}` : `<span class="muted">Add some lines to see the price.</span>`;
  $("#rfMsg").textContent = d.lines.length ? `${plural(d.lines.length, "line")}` : "";
  $("#rfAdd").disabled = !d.lines.some(l => +l.qty > 0);
}
function rfOwnLine() {
  modal(`<h3>One-off line</h3><p class="muted" style="margin:0 0 8px">Just for this quote. To keep it for next time, add it to your Price list.</p>
    <div class="fields" style="grid-template-columns:1fr"><label class="fld"><span>Description</span><input type="text" id="ooL" placeholder="e.g. Replace rotten rafter feet"></label></div>
    <div class="fields" style="grid-template-columns:repeat(2,1fr)">
      <label class="fld"><span>Section</span><select class="inp" id="ooS">${TR().sections.map(([k, l]) => `<option value="${k}" ${k === "extra" ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      <label class="fld"><span>Unit</span><select class="inp" id="ooU">${Object.entries(TR().units).map(([k, l]) => `<option value="${k}" ${k === "item" ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld"><span>Quantity</span><input type="text" inputmode="decimal" id="ooQ" value="1"></label>
      <label class="fld"><span>Your price each £ (ex VAT)</span><input type="text" inputmode="decimal" id="ooR"></label>
      <label class="fld"><span>What it costs you £ (optional)</span><input type="text" inputmode="decimal" id="ooC"></label>
      <label class="fld chk" style="align-self:end"><input type="checkbox" id="ooM"> It's a material (goes on the materials order)</label></div>
    <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="button" id="ooGo">Add line</button></div>`);
  $("#ooGo").onclick = () => {
    const label = $("#ooL").value.trim(), rate = +$("#ooR").value; if (!label || !(rate >= 0) || $("#ooR").value === "") return toast("Add a description and a price");
    RF.draft.lines.push({ key: "oneoff_" + Date.now().toString(36), own: true, label, unit: $("#ooU").value, section: $("#ooS").value, qty: +$("#ooQ").value || 1, rate, cost: +$("#ooC").value || 0, material: $("#ooM").checked, edited: true });
    RF.draft.touched = true; closeModal(); rfLinesRender(); rfPreview();
  };
}
function rfItem(d) {
  return { type: "roof", job: d.job, location: d.location, notes: d.notes || "", measure: { style: d.measure.style, length: +d.measure.length || 0, depth: +d.measure.depth || 0, pitch: +d.measure.pitch || 0 },
    lines: d.lines.filter(l => +l.qty > 0).map(l => ({ key: l.key, label: l.label, unit: l.unit, section: l.section, qty: +l.qty, rate: +l.rate, cost: +l.cost || 0, material: !!l.material })), qty: 1 };
}
function rfAdd() {
  const it = rfItem(RF.draft); if (!it.lines.length) return;
  RF.basket.push(it); RF.draft = rfNew(RF.draft.job); rfFill(RF.draft, true);
  toast("Added to quote"); pageRoofBuilder();
}
function rfBasket() {
  $("#rfCount").textContent = plural(RF.basket.length, "area");
  $("#rfSave").disabled = !RF.basket.length;
  $("#rfList").innerHTML = RF.basket.length ? RF.basket.map((it, i) => { const t = rfTotals(it.lines); return `<div class="bi"><div class="th">${NLDraw.item({ ...it, measure: rfMeasure(it.measure) }, S.cat, 60, 46, { mini: true })}</div><div class="tx"><b>${i + 1}. ${esc(it.location || "Area")}</b><span>${esc(TR().jobs[it.job].label)} · ${plural(it.lines.length, "line")}</span></div><b>${gbp(t.sell)}</b><button class="rm" type="button" data-rm="${i}" aria-label="Remove">×</button></div>`; }).join("")
    : `<div class="empty" style="padding:18px">Nothing added yet. Build an area on the left and press <b>Add to quote</b>. Add more areas (e.g. garage, chimney) to the same quote.</div>`;
  $("#rfList").querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { RF.basket.splice(+b.dataset.rm, 1); rfBasket(); });
  const t = RF.basket.reduce((a, it) => { const x = rfTotals(it.lines); return { cost: a.cost + x.cost, sell: a.sell + x.sell }; }, { cost: 0, sell: 0 });
  $("#rfTot").innerHTML = RF.basket.length ? `Customer price <b>${gbp(t.sell)}</b> + VAT · margin ${gbp(t.sell - t.cost)}` : "";
}
async function rfSave() {
  const btn = $("#rfSave"); btn.disabled = true; btn.textContent = "Saving…";
  try {
    const q = await api("/api/quotes", { accountCode: "FIRM", jobRef: RF.job || (RF.lead ? RF.lead.name : ""), items: RF.basket, leadRef: RF.lead ? RF.lead.ref : undefined });
    RF.basket = []; RF.job = ""; const lead = RF.lead; RF.lead = null; RF.draft = null;
    modal(`<div style="width:44px;height:44px;border-radius:50%;background:var(--ok-soft);color:var(--ok);display:grid;place-items:center;font-size:22px;font-weight:800;margin-bottom:10px">✓</div>
      <h3>Quote ${q.ref} saved</h3><p class="muted" style="margin:0">${plural(q.items.length, "area")}${q.job_ref ? " · " + esc(q.job_ref) : ""}. Customer price <b>${gbp(q.pricing.sell)}</b> + VAT.</p>
      <p style="margin:10px 0 0">Next, check it over and send it to your customer.</p>
      <div class="btns" style="flex-direction:column;align-items:stretch;margin-top:12px">
        <a class="btn acc" href="#/cq/${q.ref}" data-close style="padding:12px">Customer quote: check and send</a>
        ${q.lead ? `<a class="btn pri" href="#/leads/${q.lead.ref}" data-close>Back to ${esc(q.lead.name)}</a>` : ""}</div>`);
    pageRoofBuilder();
  } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = "Save quote"; }
}

/* ============================================================================
   PRICE LIST
   ========================================================================== */
async function pageRoofPrices() {
  const office = S.me && S.me.office;
  const book = await api("/api/roof/prices"); S.cat.roofPrices = book;
  const secs = TR().sections, rows = Object.values(book);
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">${esc((S.co || {}).name || "")}</div><h1>Price list</h1><p>What each line costs you and what you charge, ex VAT. The quote builder uses these. Lines marked DEMO are starting prices: change them to your own.</p></div>
    ${office ? `<div class="btns"><button class="btn pri" type="button" id="plAdd">+ Add a line</button></div>` : ""}</div>
  ${office ? "" : `<div class="card empty">Only the office can change prices.</div>`}
  ${office ? secs.map(([k, label]) => { const list = rows.filter(r => r.section === k); return list.length ? `<section class="card" style="margin-bottom:14px"><h2>${esc(label)}</h2><div class="pad" style="overflow-x:auto"><table class="uprev pricetbl" style="width:100%"><thead><tr><th>Line</th><th>Unit</th><th>Your cost £</th><th>You charge £</th><th>Margin</th><th></th></tr></thead><tbody>
    ${list.map(r => `<tr><td>${esc(r.label)}${r.demo ? '<span class="demotag">DEMO</span>' : ""}${r.material ? ' <span class="muted" style="font-size:12px">· material</span>' : ""}</td><td>${UNIT(r.unit)}</td>
      <td><input data-c="${esc(r.key)}" inputmode="decimal" value="${r.cost}"></td><td><input data-r="${esc(r.key)}" inputmode="decimal" value="${r.rate}"></td>
      <td class="muted">${r.rate ? Math.round((r.rate - r.cost) / r.rate * 100) + "%" : "–"}</td>
      <td style="white-space:nowrap"><button class="btn sm" type="button" data-ed="${esc(r.key)}">Edit</button> <button class="rm" type="button" data-del="${esc(r.key)}" aria-label="Remove">×</button></td></tr>`).join("")}</tbody></table></div></section>` : ""; }).join("") : ""}
  ${office ? `<div class="btns" style="position:sticky;bottom:12px"><button class="btn acc" type="button" id="plSave" style="padding:12px 18px">Save prices</button></div>` : ""}`;
  if (!office) return;
  $("#plSave").onclick = async () => {
    const values = {};
    main.querySelectorAll("[data-c]").forEach(i => { values[i.dataset.c] = { ...(values[i.dataset.c] || {}), cost: i.value }; });
    main.querySelectorAll("[data-r]").forEach(i => { values[i.dataset.r] = { ...(values[i.dataset.r] || {}), rate: i.value }; });
    try { S.cat.roofPrices = await api("/api/roof/prices", { values }); toast("Prices saved"); pageRoofPrices(); } catch (e) { toast(e.message); }
  };
  $("#plAdd").onclick = () => plForm({});
  main.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => plForm(book[b.dataset.ed]));
  main.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { if (!confirm("Remove this line from your price list? Quotes already made keep it.")) return; await api(`/api/roof/lines/${encodeURIComponent(b.dataset.del)}/delete`, {}); pageRoofPrices(); });
}
function plForm(p) {
  modal(`<h3>${p.key ? "Edit line" : "Add a line"}</h3>
    <div class="fields" style="grid-template-columns:1fr"><label class="fld"><span>Description (shows on quotes)</span><input type="text" id="plL" value="${esc(p.label || "")}"></label></div>
    <div class="fields" style="grid-template-columns:repeat(2,1fr)">
      <label class="fld"><span>Section</span><select class="inp" id="plS">${TR().sections.map(([k, l]) => `<option value="${k}" ${k === (p.section || "extra") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      <label class="fld"><span>Unit</span><select class="inp" id="plU">${Object.entries(TR().units).map(([k, l]) => `<option value="${k}" ${k === (p.unit || "each") ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fld"><span>Your cost £ (ex VAT)</span><input type="text" inputmode="decimal" id="plC" value="${p.cost != null ? p.cost : ""}"></label>
      <label class="fld"><span>You charge £ (ex VAT)</span><input type="text" inputmode="decimal" id="plR" value="${p.rate != null ? p.rate : ""}"></label>
      <label class="fld chk"><input type="checkbox" id="plM" ${p.material ? "checked" : ""}> Material (goes on the materials order)</label></div>
    <div class="btns" style="justify-content:flex-end;margin-top:10px"><button class="btn" type="button" data-close>Cancel</button><button class="btn pri" type="button" id="plGo">Save</button></div>`);
  $("#plGo").onclick = async () => {
    try { await api("/api/roof/lines", { key: p.key, label: $("#plL").value, section: $("#plS").value, unit: $("#plU").value, cost: $("#plC").value, rate: $("#plR").value, material: $("#plM").checked }); closeModal(); toast("Saved"); pageRoofPrices(); }
    catch (e) { toast(e.message); }
  };
}
