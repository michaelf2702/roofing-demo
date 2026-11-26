/* Public quote page at /q/:ref (the link that gets sent on WhatsApp). */
const C = require("./catalog");
const P = require("./pricing");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = function quotePage(q, acct) {
  const pq = P.priceQuote(q.items, acct);
  const deliv = P.addWorkingDays(new Date(), pq.leadDays);
  const units = q.items.reduce((s, i) => s + (+i.qty || 1), 0);
  const ogDesc = `${P.plural(q.items.length, "item")} · ${P.plural(units, "unit")}${q.job_ref ? " · " + q.job_ref : ""} · ${acct.name}`;
  const rows = pq.lines.map((l, i) => `
    <article class="item">
      <div class="draw" data-item='${esc(JSON.stringify(l.item))}'></div>
      <div class="body">
        <div class="row"><b>${i + 1}. ${esc(l.item.location || "Item " + (i + 1))} ×${l.item.qty}</b><b>${P.gbp(l.line)}</b></div>
        <p class="spec">${esc(P.describeItem(l.item))}</p>
        ${l.parts.map(p => `<div class="row sub"><span>${esc(p.label)}</span><span>${P.gbp(p.v)}</span></div>`).join("")}
        <div class="row sub strong"><span>Unit price · lead ${l.lead} working days</span><span>${P.gbp(l.unit)}</span></div>
      </div>
    </article>`).join("");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quote ${esc(q.ref)} · ${esc(C.SUPPLIER.name)}</title>
<meta property="og:title" content="Quote ${esc(q.ref)} · ${esc(C.SUPPLIER.name)}">
<meta property="og:description" content="${esc(ogDesc)}">
<meta property="og:type" content="website">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700&display=swap">
<style>
:root{--bg:#f2f4f3;--card:#fff;--fg:#17222b;--muted:#5b6a74;--line:#dfe4e2;--brand:#123a5a;--accent:#d9752b}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 Barlow,system-ui,sans-serif}
header{background:var(--brand);color:#fff;padding:18px 20px}header .w{max-width:760px;margin:0 auto;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
.logo{font:700 20px 'Barlow Condensed',sans-serif;letter-spacing:.06em}main{max-width:760px;margin:0 auto;padding:20px 16px 40px;display:flex;flex-direction:column;gap:14px}
h1{font:700 30px/1.1 'Barlow Condensed',sans-serif;margin:0}.meta{color:var(--muted)}
.item{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;display:grid;grid-template-columns:120px minmax(0,1fr);gap:14px}
.draw{background:#f6f8f9;border-radius:8px;display:grid;place-items:center;min-height:100px}.spec{margin:2px 0 6px;color:var(--muted);font-size:14px}
.row{display:flex;justify-content:space-between;gap:10px;font-variant-numeric:tabular-nums}.sub{font-size:13.5px;color:var(--muted)}.strong{font-weight:600;color:var(--fg);margin-top:2px}
.tot{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:4px}
.grand{background:var(--brand);color:#fff;border-radius:8px;padding:10px 12px;margin-top:6px;font-size:18px}
.lead{display:grid;grid-template-columns:1fr 1fr;gap:10px}.lead div{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px}
.lead small{display:block;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.06em;font-size:11px}
footer{color:var(--muted);font-size:12.5px;text-align:center}
@media(max-width:520px){.item{grid-template-columns:1fr}}
</style></head><body>
<header><div class="w"><span class="logo">${esc(C.SUPPLIER.name.toUpperCase())}</span><span>${esc(acct.name)} · ${esc(acct.code)}</span></div></header>
<main>
  <div><h1>Quotation ${esc(q.ref)}${q.version > 1 ? ` <small>(v${q.version})</small>` : ""}</h1>
  <div class="meta">${q.job_ref ? esc(q.job_ref) + " · " : ""}${P.plural(q.items.length, "item")} · ${acct.tier} account · valid ${C.PRICING.quoteValidDays} days</div></div>
  ${rows}
  <section class="tot">
    <div class="row"><span>List subtotal</span><span>${P.gbp(pq.list)}</span></div>
    ${pq.discount ? `<div class="row"><span>${esc(acct.tier)} discount (${Math.round(pq.discountRate * 100)}%)</span><span>−${P.gbp(pq.discount)}</span></div>` : ""}
    <div class="row"><span>Net</span><span>${P.gbp(pq.net)}</span></div>
    <div class="row"><span>Delivery</span><span>${P.gbp(pq.delivery)}</span></div>
    <div class="row"><span>VAT 20%</span><span>${P.gbp(pq.vat)}</span></div>
    <div class="row grand"><b>Total inc. VAT</b><b>${P.gbp(pq.total)}</b></div>
  </section>
  <section class="lead"><div><small>Lead time</small><b>${pq.leadDays} working days</b></div><div><small>Est. delivery</small><b>${P.fmtDate(deliv)}</b></div></section>
  <footer>Demo system. ${esc(C.SUPPLIER.name)} is a fictional company and all prices are illustrative.</footer>
</main>
<script src="/shared/draw.js"></script>
<script>
fetch('/shared/catalog.json').then(r=>r.json()).then(cat=>{document.querySelectorAll('.draw').forEach(el=>{const it=JSON.parse(el.dataset.item);el.innerHTML=NLDraw.item(it,cat,110,90);});}).catch(()=>{});
</script>
</body></html>`;
};
