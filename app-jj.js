/* ============================================================================
   JJ WINDOWS: Products & prices
   - Paul's standard spec (what goes on every window)
   - His own prices: glass per m², R7/R9, sash, doors, bi-folds (demo ones flagged)
   - Product manager: add anything else he sells
   - Upload a Direct Trade quote / order acknowledgement or a CCG invoice and
     the prices update themselves (he ticks what to use first)
   ========================================================================== */
const PR = { tab: "prices" };
async function pagePrices() {
  const office = S.me && S.me.office;
  const d = await api("/api/jj/prices");
  const tabs = [["prices", "My prices"], ["products", "Other products"], ["upload", "Update from paperwork"], ["refs", "Price history"]];
  main.innerHTML = `
  <div class="ph"><div><div class="eyebrow">Jeffrey James Windows</div><h1>Products &amp; prices</h1><p>Frames are priced from your ${esc(S.cat.supplier.short)} quotes (unglazed) and glass from ${esc(S.cat.glassSupplier.short)} per m², added together. Your customer never sees "unglazed".</p></div></div>
  <div class="seg tabs" style="margin-bottom:14px;flex-wrap:wrap">${tabs.map(([k, l]) => `<button type="button" data-pt="${k}" aria-pressed="${PR.tab === k}">${l}</button>`).join("")}</div>
  <div id="prBody"></div>`;
  main.querySelectorAll("[data-pt]").forEach(b => b.onclick = () => { PR.tab = b.dataset.pt; pagePrices(); });
  const body = $("#prBody");
  if (!office) { body.innerHTML = `<div class="card empty">Only the office can change prices.</div>`; return; }
  if (PR.tab === "prices") return pricesTab(body, d);
  if (PR.tab === "products") return productsTab(body, d);
  if (PR.tab === "upload") return uploadTab(body, d);
  return refsTab(body);
}
function pricesTab(body, d) {
  const sp = d.standardSpec, groups = {};
  d.editable.forEach(r => (groups[r.group] = groups[r.group] || []).push(r));
  body.innerHTML = `<div class="grid g2">
    <section class="card"><h2>Standard spec</h2><div class="pad"><p class="muted" style="margin:0 0 8px">Every new window starts with this. It goes on the order form to ${esc(S.cat.supplier.short)} and on the customer's technical pages.</p>
      <ul style="margin:0;padding-left:18px;line-height:1.8">${["frame", "bead", "locking", "vents", "hinges", "cill", "handles"].map(k => `<li>${esc(sp[k])}</li>`).join("")}<li>White inside and out</li><li>${esc(S.cat.glass[sp.glass].label)}</li></ul></div></section>
    <section class="card"><h2>How frames are priced</h2><div class="pad"><p style="margin:0 0 8px">Each window is matched against the windows on your ${esc(S.cat.supplier.short)} quotes and order acknowledgements: same design and size (to 5mm) uses that exact price, otherwise it works it out from the nearest ones.</p>
      <p class="muted" style="margin:0">${d.summary.refs} ${esc(S.cat.supplier.short)} prices on file. Upload new paperwork under <b>Update from paperwork</b> and it learns the new prices.</p></div></section>
  </div>
  ${Object.entries(groups).map(([g, rows]) => `<section class="card" style="margin-top:14px"><h2>${esc(g)}</h2><div class="pad"><div class="fields" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">
    ${rows.map(r => `<label class="fld pricef ${r.changed ? "changed" : ""}"><span>${esc(r.label)}${r.demo ? '<span class="demotag">DEMO</span>' : ""}</span><span class="pfx">${r.unit.startsWith("£") ? "<i>£</i>" : ""}<input data-ov="${esc(r.key)}" inputmode="decimal" value="${r.value}"></span><em>${esc(r.unit)}${r.changed ? ` · was ${r.base}` : ""}</em></label>`).join("")}</div></div></section>`).join("")}
  <div class="btns" style="margin-top:14px"><button class="btn pri" type="button" id="ovSave">Save my prices</button><span class="muted" style="align-self:center;font-size:13px">Clear a box to go back to the original price.</span></div>`;
  $("#ovSave").onclick = async () => {
    const values = {}; body.querySelectorAll("[data-ov]").forEach(i => { values[i.dataset.ov] = i.value.trim() === "" ? null : +i.value; });
    try { await api("/api/jj/prices", { values }); S.cat = await api("/api/catalog"); toast("Prices saved"); pagePrices(); } catch (e) { toast(e.message); }
  };
}
function productsTab(body, d) {
  const list = d.customProducts;
  body.innerHTML = `<div class="grid g2">
    <section class="card"><h2>Your other products</h2><div class="pad">${list.length ? `<div class="list">${list.map(p => `<div class="li"><div class="grow"><b>${esc(p.label)}</b><span>${gbp(p.cost)} ${p.rule === "m2" ? "per m²" : p.rule === "perM" ? "per metre" : "each"}${p.glass ? " + glass" : ""}${p.supplier ? " · " + esc(p.supplier) : ""}</span></div><button class="btn sm" type="button" data-ed="${p.key}">Edit</button><button class="rm" type="button" data-dp="${p.key}" aria-label="Delete">×</button></div>`).join("")}</div>` : `<p class="muted" style="margin:0">Nothing yet. Add roofline, conservatory roofs, porches, repairs, anything you sell. They appear under <b>Other product</b> in the quote builder.</p>`}</div></section>
    <section class="card"><h2 id="cpT">Add a product</h2><div class="pad"><form id="cpF">
      <input type="hidden" name="key">
      <label class="fld"><span>Name</span><input type="text" name="label" placeholder="e.g. Fascia and soffit" required></label>
      <div class="fields"><label class="fld"><span>Priced</span><select class="inp" name="rule"><option value="each">Each</option><option value="m2">Per m² (uses the width and height)</option><option value="perM">Per metre (uses the width)</option></select></label>
        <label class="fld"><span>What it costs you £ (ex VAT)</span><input type="text" name="cost" inputmode="decimal" required></label></div>
      <div class="fields"><label class="fld"><span>Supplier</span><input type="text" name="supplier" placeholder="e.g. Direct Trade"></label><label class="fld chk" style="align-self:end"><input type="checkbox" name="glass"> Add glass from ${esc(S.cat.glassSupplier.short)}</label></div>
      <label class="fld"><span>Notes</span><input type="text" name="notes"></label>
      <div class="btns"><button class="btn pri">Save product</button><button class="btn" type="reset" id="cpR">Clear</button></div></form></div></section></div>`;
  const f = $("#cpF");
  f.onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); v.glass = f.glass.checked; try { await api("/api/jj/products", v); S.cat = await api("/api/catalog"); toast("Product saved"); pagePrices(); } catch (er) { toast(er.message); } };
  $("#cpR").onclick = () => { f.key.value = ""; $("#cpT").textContent = "Add a product"; };
  body.querySelectorAll("[data-ed]").forEach(b => b.onclick = () => { const p = list.find(x => x.key === b.dataset.ed); ["key", "label", "rule", "cost", "supplier", "notes"].forEach(k => (f[k].value = p[k] == null ? "" : p[k])); f.glass.checked = !!p.glass; $("#cpT").textContent = "Edit " + p.label; f.label.focus(); });
  body.querySelectorAll("[data-dp]").forEach(b => b.onclick = async () => { if (!confirm("Delete this product? Quotes already made keep their price.")) return; await api(`/api/jj/products/${b.dataset.dp}/delete`, {}); S.cat = await api("/api/catalog"); pagePrices(); });
}
function uploadTab(body, d) {
  body.innerHTML = `<section class="card"><h2>Update prices from paperwork</h2><div class="pad">
    <p style="margin:0 0 10px">Upload a <b>${esc(S.cat.supplier.short)} quote or order acknowledgement</b> (unglazed) or a <b>${esc(S.cat.glassSupplier.short)} glass invoice</b> as a PDF. You'll see what it found and tick what to use.</p>
    <label class="dropzone"><b>📄 Choose a PDF</b><span class="muted">From your email or files</span><input type="file" id="upF" accept="application/pdf" hidden></label>
    <div id="upRes" style="margin-top:12px"></div></div></section>
    <section class="card" style="margin-top:14px"><h2>Recent uploads</h2><div class="pad">${d.summary.uploads.length || d.summary.glass.length ? `<div class="list">${d.summary.uploads.map(u => `<div class="li"><div class="grow"><b>${esc(u.source)} ${esc(u.ref)}</b><span>${plural(u.n, "price")} · ${ago(u.at)}</span></div></div>`).join("")}${d.summary.glass.map(u => `<div class="li"><div class="grow"><b>${esc(u.source)}</b><span>${plural(u.n, "glass line")} · ${ago(u.at)}</span></div></div>`).join("")}</div>` : `<p class="muted" style="margin:0">Nothing uploaded yet.</p>`}</div></section>`;
  $("#upF").onchange = async e => {
    const file = e.target.files[0]; e.target.value = ""; if (!file) return;
    const res = $("#upRes"); res.innerHTML = `<p class="muted">Reading ${esc(file.name)}…</p>`;
    try {
      const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
      const dr = await api("/api/jj/upload", { file: b64, name: file.name });
      const ccg = /CCG/.test(dr.kind);
      res.innerHTML = `<h3 style="margin:0 0 4px">${esc(dr.kind)} ${esc(dr.ref || "")}</h3>${dr.glazed ? `<div class="msg bad">This quote includes glass. Frame prices should come from unglazed quotes, so these are unticked.</div>` : ""}
        <div style="overflow-x:auto"><table class="uprev"><thead><tr><th>Use</th>${ccg ? "<th>Glass</th><th>Size</th><th>Qty</th><th>Price</th><th>£/m²</th><th>Now</th>" : "<th>Item</th><th>Size</th><th>Colour</th><th>Price each</th><th>Our formula</th>"}</tr></thead><tbody>
        ${dr.items.map((x, i) => `<tr><td><input type="checkbox" data-use="${i}" ${x.use ? "checked" : ""}></td>${ccg
          ? `<td>${esc(x.rawCode || x.code)}${x.pattern ? " " + esc(x.pattern) : ""}${x.glassKey ? "" : ' <span class="muted">(not one of yours)</span>'}</td><td>${x.w}×${x.h}</td><td>${x.qty}</td><td>${gbp(x.price)}</td><td><b>${gbp(x.rate)}</b></td><td>${x.current != null ? gbp(x.current) : "–"}</td>`
          : `<td>${esc(x.location || x.product || x.type)}<br><span class="muted">${esc(x.sig || x.type)}</span></td><td>${x.w}×${x.h}</td><td>${esc(x.colour || "")}</td><td><b>${gbp(x.price)}</b></td><td>${x.formula != null ? gbp(x.formula) : "–"}</td>`}</tr>`).join("")}</tbody></table></div>
        <div class="btns" style="margin-top:10px"><button class="btn pri" type="button" id="upGo">Use the ticked prices</button><button class="btn" type="button" id="upNo">Cancel</button></div>`;
      $("#upNo").onclick = () => (res.innerHTML = "");
      $("#upGo").onclick = async () => {
        const items = dr.items.map((x, i) => ({ i, use: res.querySelector(`[data-use="${i}"]`).checked }));
        try { const r = await api(`/api/jj/upload/${dr.id}/confirm`, { items }); S.cat = await api("/api/catalog"); toast(r.message || "Prices updated"); pagePrices(); } catch (er) { toast(er.message); }
      };
    } catch (er) { res.innerHTML = `<div class="msg bad">${esc(er.message)}</div>`; }
  };
}
async function refsTab(body) {
  const refs = await api("/api/jj/refs");
  body.innerHTML = `<section class="card"><h2>${esc(S.cat.supplier.short)} prices on file <span class="muted" style="font:500 13px var(--body)">${refs.length} shown, newest first</span></h2><div class="pad" style="overflow-x:auto">
    <table class="uprev"><thead><tr><th>From</th><th>Design</th><th>Size</th><th>Colour</th><th>Price</th><th></th></tr></thead><tbody>
    ${refs.map(r => `<tr><td>${esc(r.source || "")} ${esc(r.ref || "")}</td><td>${esc(r.label || "")}<br><span class="muted">${esc(r.sig)}</span></td><td>${r.w}×${r.h}</td><td>${esc(r.model)}</td><td><b>${gbp(r.price)}</b></td><td>${r.ref === "Q645561" ? "" : `<button class="rm" type="button" data-dr="${r.id}" aria-label="Delete">×</button>`}</td></tr>`).join("")}</tbody></table></div></section>`;
  body.querySelectorAll("[data-dr]").forEach(b => b.onclick = async () => { if (!confirm("Remove this price?")) return; await api(`/api/jj/refs/${b.dataset.dr}/delete`, {}); refsTab(body); });
}
