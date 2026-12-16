/* PriceMyDoor shop: brand pages, door builder with instant price, basket and checkout. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gbp = n => "£" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const B = PMD.BRANDS;
let basket = [];
try { basket = JSON.parse(localStorage.getItem("pmd_basket") || "[]"); } catch (e) {}
const save = () => { try { localStorage.setItem("pmd_basket", JSON.stringify(basket)); } catch (e) {} $("cartN").textContent = basket.reduce((a, b) => a + (+b.qty || 1), 0); };

const photo = (brand, style, hex) => `<div class="photo" style="background:linear-gradient(160deg,${hex || "#4a5560"},#1c1f24)"><span>Real ${esc(brand)} photo of ${esc(style)} to be added</span></div>`;
const firstColour = k => B[k].colours.find(c => c[2] !== "white") || B[k].colours[0];

function brandCards() {
  $("brandCards").innerHTML = Object.keys(B).map(k => { const b = B[k], c = firstColour(k);
    return `<a class="bcard" href="#brand-${k}">${photo(b.name, b.styles[0].name, c[1])}<h3>${esc(b.name)} ${b.demo ? '<span class="demo-b">Demo prices</span>' : ""}</h3><p>${esc(b.blurb)}</p><div class="from">From <b>${gbp(PMD.from(k))}</b> inc VAT</div><span class="btn">See ${esc(b.name)} doors</span></a>`; }).join("");
}

function brandView(k) {
  const b = B[k]; if (!b) return go("home");
  $("brandView").innerHTML = `<div class="crumb"><a href="#home">Home</a> › ${esc(b.name)}</div>
  <h2>${esc(b.name)} composite doors ${b.demo ? '<span class="demo-b">Demo prices</span>' : ""}</h2>
  <p class="sub">${esc(b.blurb)} Every door includes an Ultion 3-star lock. Lead time ${esc(b.lead.toLowerCase())}.</p>
  <div class="pills" style="margin-bottom:6px"><span class="tag" style="margin:0">${esc(b.facts.thickness)}</span><span class="tag" style="margin:0">U-value ${esc(b.facts.uvalue)}</span><span class="tag" style="margin:0">Guarantee: ${esc(b.facts.guarantee)}</span></div>
  <div class="sgrid">${b.styles.map(s => `<a class="scard" href="#door-${s.id}">${photo(b.name, s.name, firstColour(k)[1])}<h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><div class="from" style="margin-top:6px">From <b style="font-size:19px">${gbp(PMD.from(s.id))}</b></div></a>`).join("")}</div>`;
}

/* ---------- door builder ---------- */
let cur = null;
function doorView(id, editIdx) {
  const f = PMD.findStyle(id); if (!f) return go("home");
  const b = f.brand, s = f.style, z = b.size;
  cur = editIdx != null && basket[editIdx] ? Object.assign({}, basket[editIdx]) : { style: id, w: "", h: "", colour: firstColour(f.brandKey)[0], inside: "white", glass: "Clear", hardware: "Chrome", threshold: b.threshold[0][0], hinge: "Left", opens: "In", extras: [], qty: 1 };
  cur._edit = editIdx;
  const pills = (key, list) => `<div class="pills" data-k="${key}">${list.map(v => `<button type="button" data-v="${esc(v)}" class="${cur[key] === v ? "on" : ""}">${esc(v)}</button>`).join("")}</div>`;
  $("doorView").innerHTML = `<div class="crumb"><a href="#home">Home</a> › <a href="#brand-${f.brandKey}">${esc(b.name)}</a> › ${esc(s.name)}</div>
  <div class="cfg"><div class="left"><div id="pv"></div><p class="note">${esc(s.desc)} Lead time ${esc(b.lead.toLowerCase())}.</p></div>
  <div>
    <h2 style="margin-bottom:4px">${esc(b.name)} ${esc(s.name)}</h2>${b.demo ? '<span class="demo-b">Demo prices until the price list is confirmed</span>' : ""}
    <div class="opt" style="margin-top:12px"><h3>1. Your sizes (overall frame size, mm)</h3>
      <div class="row"><div><label>Width (${z.minW}–${z.maxW}mm)</label><input id="fw" inputmode="numeric" value="${esc(cur.w)}" placeholder="e.g. 920"></div><div><label>Height (${z.minH}–${z.maxH}mm)</label><input id="fh" inputmode="numeric" value="${esc(cur.h)}" placeholder="e.g. 2090"></div></div>
      <button class="link" type="button" id="mg" style="margin-top:8px">How to measure</button><div id="mgBox"></div></div>
    <div class="opt"><h3>2. Colour outside: <span id="cName">${esc(cur.colour)}</span></h3>
      <div class="sw" id="sw">${b.colours.map(c => `<button type="button" title="${esc(c[0])}" data-c="${esc(c[0])}" style="background:${c[1]}" class="${cur.colour === c[0] ? "on" : ""}"></button>`).join("")}</div>
      <div id="insideBox" style="margin-top:10px"><label>Colour inside</label>${pills("inside", ["white", "same"]).replace('>white<', '>White<').replace('>same<', '>Same as outside<')}</div></div>
    ${s.glazed ? `<div class="opt"><h3>3. Glass</h3>${pills("glass", PMD.GLASS.map(g => g[0]))}</div>` : ""}
    <div class="opt"><h3>${s.glazed ? 4 : 3}. Handle and hardware colour</h3>${pills("hardware", PMD.HARDWARE)}</div>
    <div class="opt"><h3>${s.glazed ? 5 : 4}. Hinges and opening (looking from outside)</h3>${pills("hinge", ["Left", "Right"])}<div style="height:8px"></div>${pills("opens", ["In", "Out"])}
      ${b.threshold.length > 1 ? `<label>Threshold</label>${pills("threshold", b.threshold.map(t => t[0]))}` : ""}</div>
    <div class="opt"><h3>Extras</h3><div class="pills" id="ex">${b.extras.map(e => `<button type="button" data-x="${esc(e[0])}" class="${cur.extras.includes(e[0]) ? "on" : ""}">${esc(e[0])}</button>`).join("")}</div></div>
    <div class="price" id="pr"></div>
  </div></div>`;
  $("fw").oninput = e => { cur.w = e.target.value.replace(/\D/g, ""); upd(); };
  $("fh").oninput = e => { cur.h = e.target.value.replace(/\D/g, ""); upd(); };
  $("sw").querySelectorAll("button").forEach(x => x.onclick = () => { cur.colour = x.dataset.c; $("sw").querySelectorAll("button").forEach(y => y.classList.toggle("on", y === x)); $("cName").textContent = cur.colour; upd(); });
  $("doorView").querySelectorAll(".pills[data-k]").forEach(p => p.querySelectorAll("button").forEach(x => x.onclick = () => { cur[p.dataset.k] = x.dataset.v; p.querySelectorAll("button").forEach(y => y.classList.toggle("on", y === x)); upd(); }));
  $("ex").querySelectorAll("button").forEach(x => x.onclick = () => { const n = x.dataset.x; cur.extras = cur.extras.includes(n) ? cur.extras.filter(e => e !== n) : cur.extras.concat(n); x.classList.toggle("on"); upd(); });
  $("mg").onclick = () => { $("mgBox").innerHTML = $("mgBox").innerHTML ? "" : `<div class="note" style="background:var(--paper);padding:10px 12px;border-radius:10px;margin-top:8px">Measure the brick opening width at the top, middle and bottom, and the height on the left, middle and right. Take the smallest of each and <b>take 10mm off</b> for the fitting gap. Enter that overall frame size here. We check every size before your door is made.</div>`; };
  upd();
}
function upd() {
  const f = PMD.findStyle(cur.style), col = f.brand.colours.find(c => c[0] === cur.colour) || f.brand.colours[0];
  $("insideBox").style.display = col[2] === "white" ? "none" : "";
  $("pv").innerHTML = photo(f.brand.name, f.style.name + " in " + cur.colour, col[1]);
  const p = PMD.price(cur);
  if (!cur.w || !cur.h) { $("pr").innerHTML = `<div class="ln"><span>From</span></div><div class="big">${gbp(PMD.from(cur.style))}</div><div class="ln"><span>Enter your width and height for your exact price.</span></div>`; return; }
  if (!p.ok) { $("pr").innerHTML = `<div class="big" style="font-size:22px">Check your sizes</div><div class="err">${esc(p.error)}</div>`; return; }
  $("pr").innerHTML = `<div class="ln"><span>Your price inc VAT</span>${p.demo ? '<span class="demo-b">Demo</span>' : ""}</div><div class="big">${gbp(p.total)}</div>
  ${p.lines.map(l => `<div class="ln"><span>${esc(l.label)}</span><span>${l.note ? esc(l.note) : gbp(l.price)}</span></div>`).join("")}
  <div class="ln" style="margin-top:6px"><span>Delivery to UK mainland added at checkout: ${gbp(PMD.CFG.delivery)} per order</span></div>
  <div class="row" style="margin-top:12px;align-items:center"><div class="qty"><button type="button" id="qm">−</button><b id="qn">${p.qty}</b><button type="button" id="qp">+</button><span style="font-size:13px;opacity:.8">doors</span></div>
  <button class="btn brass" id="add" type="button" style="width:100%">${cur._edit != null ? "Update basket" : "Add to basket"}</button></div>`;
  $("qm").onclick = () => { cur.qty = Math.max(1, (cur.qty || 1) - 1); upd(); };
  $("qp").onclick = () => { cur.qty = Math.min(10, (cur.qty || 1) + 1); upd(); };
  $("add").onclick = () => { const it = Object.assign({}, cur); const e = it._edit; delete it._edit; if (e != null) basket[e] = it; else basket.push(it); save(); go("basket"); };
}

/* ---------- basket ---------- */
function basketView() {
  const t = PMD.basketTotal(basket);
  if (!basket.length) { $("basketView").innerHTML = `<div class="crumb"><a href="#home">Home</a> › Basket</div><h2>Your basket is empty</h2><p class="sub">Choose a brand to build your door.</p><a class="btn" href="#home">Browse doors</a>`; return; }
  $("basketView").innerHTML = `<div class="crumb"><a href="#home">Home</a> › Basket</div><h2>Your basket</h2>
  <div class="cfg"><div>${basket.map((it, i) => { const p = PMD.price(it), f = PMD.findStyle(it.style), col = f.brand.colours.find(c => c[0] === it.colour) || f.brand.colours[0];
    return `<div class="bas">${photo("", "", col[1])}<div style="flex:1"><b style="color:var(--green)">${p.ok ? p.qty + " × " : ""}${esc(f.brand.name)} ${esc(f.style.name)}</b>
    <div class="note" style="margin-top:2px">${esc(it.w)} × ${esc(it.h)}mm · ${esc(it.colour)}${it.inside === "same" && col[2] !== "white" ? " both sides" : col[2] !== "white" ? " / white inside" : ""} · ${f.style.glazed ? esc(it.glass) + " glass · " : ""}${esc(it.hardware)} hardware · ${esc(it.hinge)} hinged, opens ${esc(it.opens).toLowerCase()}${it.extras.length ? " · " + esc(it.extras.join(", ")) : ""}</div>
    ${p.ok ? "" : `<div class="err">${esc(p.error)}</div>`}
    <div style="margin-top:8px;display:flex;gap:14px"><button class="link" data-e="${i}">Change</button><button class="link" data-r="${i}">Remove</button></div></div><b>${p.ok ? gbp(p.total) : ""}</b></div>`; }).join("")}
    <a class="btn ghost" href="#home">Add another door</a></div>
  <div class="tot">${t.ok ? `<div class="ln"><span>Doors</span><b>${gbp(t.goods)}</b></div><div class="ln"><span>Delivery (UK mainland)</span><b>${gbp(t.delivery)}</b></div><div class="ln" style="border-top:1px solid var(--line);margin-top:6px;padding-top:10px;font-size:19px"><span><b>Total</b></span><b>${gbp(t.total)}</b></div><div class="note">Includes VAT of ${gbp(t.vatIncluded)}</div><a class="btn brass" href="#checkout" style="width:100%;text-align:center;margin-top:12px">Checkout</a>` : `<div class="err">${esc(t.error)}</div>`}</div></div>`;
  $("basketView").querySelectorAll("[data-r]").forEach(b => b.onclick = () => { basket.splice(+b.dataset.r, 1); save(); basketView(); });
  $("basketView").querySelectorAll("[data-e]").forEach(b => b.onclick = () => { const i = +b.dataset.e; location.hash = "door-" + basket[i].style; setTimeout(() => doorView(basket[i].style, i), 0); });
}

/* ---------- checkout ---------- */
function checkoutView() {
  const t = PMD.basketTotal(basket); if (!basket.length || !t.ok) return go("basket");
  const f = (id, label, type, ph) => `<div><label>${label}</label><input id="c_${id}" type="${type || "text"}" ${ph ? `placeholder="${ph}"` : ""} autocomplete="${{ name: "name", email: "email", phone: "tel", address: "address-line1", town: "address-level2", postcode: "postal-code" }[id] || "off"}"></div>`;
  $("checkoutView").innerHTML = `<div class="crumb"><a href="#home">Home</a> › <a href="#basket">Basket</a> › Checkout</div><h2>Checkout</h2>
  <div class="cfg"><form id="co" onsubmit="return false">
    <h3 style="color:var(--green)">Delivery details</h3>
    <div class="row">${f("name", "Full name")}${f("phone", "Phone", "tel")}</div>
    ${f("email", "Email", "email")}
    ${f("address", "Address")}
    <div class="row">${f("town", "Town")}${f("postcode", "Postcode")}</div>
    <div><label>Delivery notes (optional)</label><textarea id="c_notes" rows="2" placeholder="e.g. access, best days"></textarea></div>
    <label style="display:flex;gap:10px;align-items:flex-start;color:var(--ink);font-weight:600;margin-top:14px"><input type="checkbox" id="c_agree" style="width:auto;margin-top:4px"> I've checked my measurements. I understand my doors are made to measure, so they can't be returned unless faulty, and they need fitting by me or my fitter.</label>
    <div id="coErr"></div>
    <button class="btn brass" id="pay" style="width:100%;margin-top:14px">Pay ${gbp(t.total)} securely</button>
    <p class="note">You'll be taken to Stripe's secure payment page. Card details never touch our site.</p>
  </form>
  <div class="tot">${t.priced.map(p => `<div class="ln"><span>${p.qty} × ${esc(p.brand)} ${esc(p.style)}</span><b>${gbp(p.total)}</b></div>`).join("")}<div class="ln"><span>Delivery</span><b>${gbp(t.delivery)}</b></div><div class="ln" style="font-size:19px;border-top:1px solid var(--line);margin-top:6px;padding-top:10px"><b>Total inc VAT</b><b>${gbp(t.total)}</b></div></div></div>`;
  $("pay").onclick = async () => {
    const c = {}; ["name", "phone", "email", "address", "town", "postcode", "notes"].forEach(k => c[k] = $("c_" + k).value.trim()); c.agree = $("c_agree").checked;
    $("pay").disabled = true; $("pay").textContent = "Please wait…"; $("coErr").innerHTML = "";
    try {
      const r = await fetch("api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: basket, customer: c }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || "Something went wrong");
      if (j.demo) { basket = []; save(); }
      location.href = j.url;
    } catch (e) { $("coErr").innerHTML = `<div class="err">${esc(e.message)}</div>`; $("pay").disabled = false; $("pay").textContent = `Pay ${gbp(t.total)} securely`; }
  };
}
function doneView(ref) {
  basket = []; save();
  $("doneView").innerHTML = `<div style="text-align:center;padding:50px 0"><div style="font-size:54px">✓</div><h2>Thanks, your order is in</h2><p class="sub" style="margin:8px auto 18px">Your order number is <b>${esc(ref)}</b>. We'll check your sizes and specification and email you to confirm your delivery date.</p><a class="btn" href="#home">Back to the shop</a></div>`;
}

/* ---------- router ---------- */
function go(h) { location.hash = h; }
function route() {
  const h = (location.hash || "#home").slice(1);
  let v = "home";
  if (h.startsWith("brand-")) { v = "brand"; brandView(h.slice(6)); }
  else if (h.startsWith("door-")) { v = "door"; doorView(h.slice(5)); }
  else if (h === "basket") { v = "basket"; basketView(); }
  else if (h === "checkout") { v = "checkout"; checkoutView(); }
  else if (h.startsWith("done-")) { v = "done"; doneView(h.slice(5)); }
  document.querySelectorAll(".view").forEach(x => x.classList.toggle("on", x.id === "v-" + v));
  if (v !== "home" || h === "home") window.scrollTo(0, 0);
}
brandCards(); save(); route();
window.addEventListener("hashchange", route);
}
