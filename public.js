/* ============================================================================
   Pages the installer's customers see (no login):
   - /p/:token          Homeowner proposal: items, price, visualiser pictures,
                        e-signature and deposit button (test payment in the demo)
   - /enquire/:code     Website enquiry form → new Prospect
   Plus the printable invoice (behind login) and its email version.
   ========================================================================== */
const C = require("./catalog");
const P = require("./pricing");
const D = require("./db");
const CRM = require("./crm");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const gbp = n => "£" + Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gbp0 = n => "£" + Math.round(n || 0).toLocaleString("en-GB");
const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700&display=swap">`;
const base = (brand) => `
:root{--brand:${brand};--fg:#17222b;--muted:#5b6a74;--line:#dde3e5;--bg:#f2f4f3;--ok:#1e7a4a;--accent:#d9752b}
*{box-sizing:border-box}html,body{margin:0}body{background:var(--bg);color:var(--fg);font:16px/1.55 Barlow,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:760px;margin:0 auto;padding:0 16px 60px}
header.top{background:var(--brand);color:#fff;padding:22px 0 26px;margin-bottom:-14px}
header.top .wrap{padding-bottom:0}
header.top b{font:700 26px/1.1 'Barlow Condensed',sans-serif;letter-spacing:.02em;display:block}
header.top span{opacity:.85;font-size:14px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px;margin-top:14px}
h1{font:700 30px/1.1 'Barlow Condensed',sans-serif;margin:0 0 4px}
h2{font:700 21px/1.2 'Barlow Condensed',sans-serif;margin:0 0 10px}
.muted{color:var(--muted)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;padding:13px 20px;font:700 16px Barlow,sans-serif;cursor:pointer;text-decoration:none;color:#fff;background:var(--brand)}
.btn.ok{background:var(--ok)}.btn.acc{background:var(--accent)}
.btn:disabled{opacity:.5;cursor:not-allowed}
input,textarea,select{width:100%;font:inherit;border:1.5px solid #cfd8dd;border-radius:10px;padding:11px 12px;background:#fff}
input:focus,textarea:focus{outline:none;border-color:var(--brand)}
label{display:block;font-weight:700;font-size:14px;margin:12px 0 4px}
.err{background:#f9e5e2;color:#b03a2e;border-radius:10px;padding:10px 12px;margin-top:10px;font-weight:600}
.good{background:#e2f2e8;color:var(--ok);border-radius:10px;padding:12px 14px;font-weight:600}
@media print{.noprint{display:none!important}body{background:#fff}.card{border:0}}`;

/* ---------------- proposal ---------------- */
function proposalPage(l) {
  const a = D.getAccount(l.account_id), s = CRM.getSettings(l.account_id);
  const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
  const vis = CRM.leadFiles(l.id).filter(f => f.kind === "vis");
  const pays = CRM.listPayments(l.id);
  const dep = pays.find(p => p.label === "Deposit");
  const depositAmt = dep ? dep.amount : Math.round((l.value || 0) * s.price.depositPct / 100);
  const first = String(l.name).split(/\s|&/)[0];
  const items = q ? q.items.map((it, i) => `<div class="it"><div class="dw" data-item='${esc(JSON.stringify(it))}'></div><div><b>${esc(it.location || "Item " + (i + 1))}${it.qty > 1 ? " ×" + it.qty : ""}</b><div class="muted" style="font-size:14.5px">${esc(P.describeItem(it))}</div></div></div>`).join("") : `<p class="muted">Full specification to follow after the survey.</p>`;
  const pairs = []; for (let i = 0; i < vis.length; i += 2) pairs.push([vis[i], vis[i + 1]]);
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Your proposal from ${esc(a.name)}</title><meta property="og:title" content="Your proposal from ${esc(a.name)}"><meta property="og:description" content="${esc(l.address || "")}">
${FONTS}<style>${base(s.brand.colour)}
.it{display:grid;grid-template-columns:110px 1fr;gap:14px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.it:first-of-type{border-top:0}
.dw{background:#f5f7f8;border-radius:10px;display:grid;place-items:center;min-height:90px;padding:4px}
.price{display:flex;justify-content:space-between;align-items:baseline;gap:10px;background:var(--brand);color:#fff;border-radius:12px;padding:14px 16px;margin-top:12px}
.price b{font:700 32px 'Barlow Condensed',sans-serif}
.ba{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ba figure{margin:0}.ba img{width:100%;border-radius:10px;display:block}.ba figcaption{font-size:13px;color:var(--muted);text-align:center}
canvas{width:100%;height:170px;border:2px dashed #b9c6cc;border-radius:12px;background:#fff;touch-action:none;display:block}
.steps{display:flex;gap:8px;margin:6px 0 0;font-size:13.5px;color:var(--muted);flex-wrap:wrap}.steps span{background:#eef2f4;border-radius:99px;padding:3px 10px}.steps .on{background:var(--brand);color:#fff}
.test{font-size:13px;background:#fff7df;color:#8a5b00;border:1px solid #f1dc9c;border-radius:10px;padding:8px 10px;margin-top:10px}
@media(max-width:520px){.it{grid-template-columns:84px 1fr}.ba{grid-template-columns:1fr}}
</style></head><body>
<header class="top"><div class="wrap"><b>${esc(a.name)}</b><span>${esc(s.brand.tagline || "")}</span></div></header>
<main class="wrap">
  <section class="card"><h1>Hi ${esc(first)}, here's your proposal</h1>
    <p class="muted" style="margin:0">${esc(l.address || "")} · prepared ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
    <div class="steps"><span class="${l.signed_at ? "" : "on"}">1. Check the details</span><span class="${l.signed_at && !(dep && dep.paid_at) ? "on" : ""}">2. Sign</span><span class="${dep && dep.paid_at ? "on" : ""}">3. Pay deposit</span></div></section>
  <section class="card"><h2>What we'll fit</h2>${items}
    <div class="price"><span>Total, supplied and fitted<br><small style="opacity:.85">including VAT</small></span><b>${gbp0(l.value)}</b></div>
    ${depositAmt ? `<p class="muted" style="margin:10px 0 0">Deposit to book your installation: <b style="color:var(--fg)">${gbp0(depositAmt)}</b>. The balance is due when the job is complete.</p>` : ""}</section>
  ${pairs.length ? `<section class="card"><h2>Your home, with the new windows</h2>${pairs.map(([b, af]) => `<div class="ba" style="margin-bottom:10px"><figure><img src="${b.publicUrl}" alt="Your home now"><figcaption>Now</figcaption></figure>${af ? `<figure><img src="${af.publicUrl}" alt="With new windows"><figcaption>With your new windows</figcaption></figure>` : ""}</div>`).join("")}<p class="muted" style="font-size:13px;margin:0">Computer-generated preview to help you picture the finish.</p></section>` : ""}
  <section class="card" id="sign">
    ${l.signed_at ? `<div class="good">✓ Signed by ${esc(l.signed_name)} on ${new Date(l.signed_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Thank you!</div>
      ${dep && !dep.paid_at ? `<h2 style="margin-top:16px">Pay your deposit</h2><p class="muted">Secure your installation date with a ${gbp0(dep.amount)} deposit.</p><button class="btn acc" id="pay">Pay ${gbp0(dep.amount)} deposit</button><div class="test">Demo: this is a test payment. No card is charged.</div><div id="perr"></div>`
        : dep && dep.paid_at ? `<div class="good" style="margin-top:10px">✓ Deposit of ${gbp0(dep.amount)} received. We'll be in touch to book your survey.</div>` : ""}`
    : `<h2>Happy to go ahead?</h2><p class="muted" style="margin-top:-4px">Type your name and sign below to accept this proposal.</p>
      <label for="nm">Full name</label><input id="nm" autocomplete="name" value="${esc(l.name)}">
      <label>Signature <span class="muted" style="font-weight:500">(draw with your finger or mouse)</span></label><canvas id="pad"></canvas>
      <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap"><button class="btn ok" id="go">✓ Accept and sign</button><button class="btn" style="background:#fff;color:var(--fg);border:1.5px solid var(--line)" id="clr" type="button">Clear</button></div>
      <p class="muted" style="font-size:13px">By signing you accept this proposal and ${esc(a.name)}'s terms. You'll be asked for a deposit next.</p><div id="err"></div>`}
  </section>
  <p class="muted" style="text-align:center;font-size:13.5px;margin-top:18px">Questions? Call ${esc(a.contact || "")} on ${esc(a.phone || "")} or reply to our email.</p>
</main>
<script src="/shared/draw.js"></script>
<script>
fetch("/shared/catalog.json").then(r=>r.json()).then(cat=>{document.querySelectorAll(".dw").forEach(el=>{try{el.innerHTML=NLDraw.item(JSON.parse(el.dataset.item),cat,104,86,{mini:true})}catch(e){}})});
const T=${JSON.stringify(l.proposal_token)};
const pad=document.getElementById("pad");
if(pad){const ctx=pad.getContext("2d");let drawn=0,down=false,last=null;
 const size=()=>{const r=pad.getBoundingClientRect();pad.width=r.width*2;pad.height=r.height*2;ctx.scale(2,2);ctx.lineWidth=2.4;ctx.lineCap="round";ctx.strokeStyle="#17222b"};size();
 const pt=e=>{const r=pad.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]};
 pad.addEventListener("pointerdown",e=>{down=true;last=pt(e);pad.setPointerCapture(e.pointerId)});
 pad.addEventListener("pointermove",e=>{if(!down)return;const p=pt(e);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();last=p;drawn++});
 pad.addEventListener("pointerup",()=>down=false);
 document.getElementById("clr").onclick=()=>{ctx.clearRect(0,0,pad.width,pad.height);drawn=0};
 document.getElementById("go").onclick=async()=>{const err=document.getElementById("err");err.innerHTML="";
  if(drawn<8){err.innerHTML='<div class="err">Please sign in the box first.</div>';return}
  const b=document.getElementById("go");b.disabled=true;b.textContent="Signing…";
  const r=await fetch("/p/"+T+"/sign",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({name:document.getElementById("nm").value,signature:pad.toDataURL("image/png")})});
  const d=await r.json().catch(()=>({}));if(!r.ok){err.innerHTML='<div class="err">'+(d.error||"Something went wrong")+'</div>';b.disabled=false;b.textContent="✓ Accept and sign";return}
  location.hash="sign";location.reload()}}
const pay=document.getElementById("pay");
if(pay)pay.onclick=async()=>{pay.disabled=true;pay.textContent="Processing…";const r=await fetch("/p/"+T+"/pay",{method:"POST"});if(r.ok){location.hash="sign";location.reload()}else{pay.disabled=false;document.getElementById("perr").innerHTML='<div class="err">Payment failed. Please try again.</div>'}};
</script></body></html>`;
}

/* ---------------- website enquiry form ---------------- */
function enquiryPage(a, { done = false, error = "" } = {}) {
  const s = CRM.getSettings(a.id);
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Get a free quote · ${esc(a.name)}</title>${FONTS}<style>${base(s.brand.colour)}
.tg{display:flex;flex-wrap:wrap;gap:8px}.tg label{margin:0;font-weight:600;border:1.5px solid var(--line);border-radius:99px;padding:7px 13px;cursor:pointer;display:flex;gap:6px;align-items:center;font-size:14.5px}
.tg input{width:auto;margin:0}.two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:520px){.two{grid-template-columns:1fr}}
.hp{position:absolute;left:-9999px}
</style></head><body>
<header class="top"><div class="wrap"><b>${esc(a.name)}</b><span>${esc(s.brand.tagline || "")}</span></div></header>
<main class="wrap"><section class="card">
${done ? `<h1>Thanks, we've got your enquiry</h1><p>We'll be in touch shortly to arrange a free, no-obligation visit.</p><p class="muted">${esc(a.name)} · ${esc(a.phone || "")}</p>`
: `<h1>Get a free quote</h1><p class="muted" style="margin-top:0">Tell us a little about your home and we'll call you back to arrange a free survey.</p>
${error ? `<div class="err">${esc(error)}</div>` : ""}
<form method="post">
<label for="n">Your name *</label><input id="n" name="name" required autocomplete="name">
<div class="two"><div><label for="p">Phone *</label><input id="p" name="phone" required inputmode="tel" autocomplete="tel"></div><div><label for="e">Email</label><input id="e" name="email" type="email" autocomplete="email"></div></div>
<label for="ad">Address</label><input id="ad" name="address" autocomplete="street-address">
<label for="pc">Postcode</label><input id="pc" name="postcode" autocomplete="postal-code" style="max-width:200px">
<label>What are you interested in?</label><div class="tg">${CRM.INTERESTS.filter(i => i !== "Other").map(i => `<label><input type="checkbox" name="interests" value="${esc(i)}"> ${esc(i)}</label>`).join("")}</div>
<label for="m">Anything else?</label><textarea id="m" name="note" rows="3" placeholder="${require("./trade").key === "roofing" ? "e.g. Tiles slipping on the back, 1930s semi" : "e.g. 6 windows and a back door, 1930s semi"}"></textarea>
<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn" style="margin-top:16px;width:100%">Send my enquiry</button>
<p class="muted" style="font-size:13px">We'll only use your details to contact you about your enquiry.</p></form>`}
</section></main></body></html>`;
}

/* ---------------- invoice ---------------- */
function invoiceHtml(inv, { forEmail = false } = {}) {
  const l = CRM.leadById(inv.lead_id), a = D.getAccount(inv.account_id), s0 = CRM.getSettings(inv.account_id), d = inv.data;
  const co = require("./jjco").get(inv.account_id), TB = require("./trade").brand || {}, s = { ...s0, brand: { ...s0.brand, colour: TB.colour || "#2b2f33" } }, ACC = TB.accent || "#f5a800";
  const logo = (process.env.PUBLIC_URL || "").replace(/\/$/, "") + "/logo.png";
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Invoice ${esc(inv.number)} · ${esc(a.name)}</title>
${forEmail ? "" : FONTS}<style>${forEmail ? "" : base(s.brand.colour)}
.inv{background:#fff;max-width:760px;margin:20px auto;padding:28px;border:1px solid #dde3e5;border-radius:12px;font-family:Barlow,Arial,sans-serif;color:#17222b}
.hd{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;border-bottom:4px solid ${ACC};padding-bottom:14px}
.ft{margin-top:22px;border-top:1px solid #dde3e5;padding-top:10px;font-size:12px;color:#5b6a74;text-align:center}
.hd b.co{font:700 26px 'Barlow Condensed',Arial,sans-serif;color:${s.brand.colour}}
.tt{font:700 30px 'Barlow Condensed',Arial,sans-serif;text-align:right}
table{width:100%;border-collapse:collapse;margin-top:18px;font-size:15px}th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#5b6a74;border-bottom:1px solid #dde3e5;padding:8px 6px}
td{padding:9px 6px;border-bottom:1px solid #eef1f2;vertical-align:top}.r{text-align:right;white-space:nowrap}
.tot{margin-left:auto;max-width:300px;margin-top:12px}.tot div{display:flex;justify-content:space-between;padding:4px 6px}.tot .g{background:${s.brand.colour};color:#fff;border-radius:8px;font-weight:700;font-size:18px;padding:9px 10px;margin-top:6px}
.nt{white-space:pre-wrap;color:#3d4c59;margin-top:20px;font-size:14.5px;border-top:1px solid #dde3e5;padding-top:12px}
</style></head><body style="margin:0;background:#f2f4f3">
${forEmail ? "" : `<div class="noprint" style="max-width:760px;margin:16px auto 0;padding:0 16px;display:flex;gap:8px"><button class="btn" onclick="print()">Print or save as PDF</button></div>`}
<div class="inv">
 <div class="hd"><div><img src="${esc(logo)}" alt="${esc(co.name)}" style="height:62px;display:block;margin-bottom:6px"><div style="color:#5b6a74;font-size:14px"><b style="color:#17222b">${esc(co.name)}</b><br>${esc(co.address || "")}<br>${esc(co.phone || "")}${co.mobile ? " · " + esc(co.mobile) : ""}<br>${esc(co.quoteEmail || "")}${co.website ? " · " + esc(co.website) : ""}</div></div>
  <div><div class="tt">${d.kind === "deposit" ? "DEPOSIT INVOICE" : "INVOICE"}</div><div style="text-align:right;font-size:14px">${esc(inv.number)}<br>Date: ${new Date(inv.created_at).toLocaleDateString("en-GB")}<br>Due: ${new Date(d.dueDate).toLocaleDateString("en-GB")}</div></div></div>
 <div style="margin-top:14px;font-size:14.5px"><b>Bill to</b><br>${esc(d.to.name)}<br>${esc(d.to.address || "")}${d.to.postcode ? "<br>" + esc(d.to.postcode) : ""}</div>
 <table><thead><tr><th>Description</th><th class="r">Qty</th><th class="r">Unit (ex VAT)</th><th class="r">Amount</th></tr></thead><tbody>
 ${d.lines.map(x => `<tr><td>${esc(x.description)}</td><td class="r">${x.qty}</td><td class="r">${gbp(x.unit)}</td><td class="r">${gbp(x.qty * x.unit)}</td></tr>`).join("")}</tbody></table>
 <div class="tot"><div><span>Subtotal</span><span>${gbp(d.sub)}</span></div><div><span>VAT ${Math.round(d.vatRate * 100)}%</span><span>${gbp(d.vat)}</span></div><div><span>Total</span><span>${gbp(d.total)}</span></div>
 ${d.less ? `<div><span>Less paid</span><span>−${gbp(d.less)}</span></div>` : ""}<div class="g"><span>Balance due</span><span>${gbp(d.balance)}</span></div></div>
 ${co.sortCode && co.accountNo && !/Sort code/.test(d.notes || "") ? `<div class="nt"><b>How to pay</b>\nBank transfer to ${esc(co.bankName || co.name)} · Sort code ${esc(co.sortCode)} · Account ${esc(co.accountNo)}\nReference: ${esc(inv.number)}</div>` : ""}
 ${d.notes ? `<div class="nt">${esc(d.notes)}</div>` : ""}
 ${co.guarantee ? `<div class="nt"><b>Guarantee:</b> ${esc(co.guarantee)}${co.terms ? "\n\n" + esc(co.terms) : ""}</div>` : co.terms ? `<div class="nt">${esc(co.terms)}</div>` : ""}
 <div class="ft">${esc([co.name, co.companyNo && "Company no. " + co.companyNo, co.vatNo && "VAT no. " + co.vatNo, co.fensa && "FENSA " + co.fensa, co.hip && "HIP " + co.hip].filter(Boolean).join(" · "))}${co.postAddress ? "<br>Correspondence: " + esc(co.postAddress) : ""}</div>
</div></body></html>`;
}

module.exports = { proposalPage, enquiryPage, invoiceHtml, esc };
