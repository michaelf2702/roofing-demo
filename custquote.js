/* ============================================================================
   CUSTOMER QUOTES (the firm → homeowner)
   - Landscape A4. Page 1 is the summary: each area/item with a drawing, price
     each and total (ex VAT), Quotation for / Prepared by / Site address, the
     terms (editable per quote), optional upgrades and Net / VAT / Total.
   - Then a page per area/item (roofing: the drawing, measurements and the
     scope of work, without line prices).
   - The firm's cost is on their screen only, never on the PDF.
   - The PDF opens as a real PDF and is attached when the quote is emailed.
   ========================================================================== */
const crypto = require("crypto");
const path = require("path");
const { PassThrough } = require("stream");
const PDFDocument = require("pdfkit");
const SVGtoPDF = require("svg-to-pdfkit");
const D = require("./db");
const C = require("./catalog");
const P = require("./pricing");
const CRM = require("./crm");
const CO = require("./jjco");
const Mail = require("./mailer");
global.window = global.window || global; require("./draw.js"); const NLDraw = global.window.NLDraw;

const db = D.db;
db.exec(`CREATE TABLE IF NOT EXISTS cust_quotes (
  quote_ref TEXT PRIMARY KEY, account_id INTEGER, data TEXT, token TEXT, sent_at TEXT, created_at TEXT, updated_at TEXT
)`);
const CAT = { configs: C.WINDOW_CONFIGS, openers: C.OPENERS, colours: C.COLOURS, glass: C.GLASS, patterns: C.PATTERNS, doorStyles: C.DOOR_STYLES, doorColours: C.DOOR_COLOURS, hardware: C.HARDWARE, products: C.PRODUCTS, pricing: C.PRICING, systems: C.SYSTEMS, backdoorStyles: C.BACKDOOR_STYLES, bifoldRanges: C.BIFOLD_RANGES };
const r2 = n => Math.round((+n || 0) * 100) / 100;
const gbp = n => "£" + r2(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ord = d => { const n = d.getDate(), s = [11, 12, 13].includes(n % 100) ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"; return `${n}${s} ${d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`; };
const clip = (s, n) => String(s == null ? "" : s).slice(0, n);
const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[£,\s]/g, "")); return isFinite(n) && n >= 0 ? r2(n) : null; };
const SERVICE = "Supply & Fit – Remove & replace";
const SERVICES = require("./trade").key === "roofing" ? ["Supply & fit", "Labour only", "Repair", "Insurance work"] : [SERVICE, "Supply & Fit – New opening", "Supply only", "Fit only"];

function row(ref) { return db.prepare("SELECT * FROM cust_quotes WHERE quote_ref = ?").get(ref); }
function blank(q, lead, co) {
  const addr = lead ? [lead.address, lead.postcode].filter(Boolean).join(", ") : "";
  return {
    customer: { name: lead ? lead.name || "" : "", address: addr, siteAddress: "", phone: lead ? lead.phone || "" : "", email: lead ? lead.email || "" : "" },
    prices: q.items.map(() => null), services: q.items.map(() => SERVICE), xo: q.items.map(() => ({})), extras: [], vat: "add", notes: "", markup: 60,
    terms: { leadTime: co.leadTime, guarantee: `Quotes guaranteed for ${co.validDays || 45} days`, payment: co.paymentTerms, product: co.guarantee ? `Guarantee: ${co.guarantee}` : "" },
    validDays: +co.validDays || 45
  };
}
/** Everything the screen and the PDF need. Costs are for the firm's screen only. */
function load(ref) {
  const q = D.getQuote(ref); if (!q) throw new Error("Quote not found");
  const acct = D.getAccount(q.account_id) || {};
  const co = CO.get(q.account_id);
  const lead = db.prepare("SELECT * FROM leads WHERE quote_ref = ? AND account_id = ?").get(q.ref, q.account_id) || null;
  const pq = P.priceQuote(q.items, acct), f = 1 - (pq.discountRate || 0);
  const r = row(q.ref);
  const base = blank(q, lead, co);
  let data = base; try { if (r) { const saved = JSON.parse(r.data || "{}"); data = { ...base, ...saved, customer: { ...base.customer, ...(saved.customer || {}) }, terms: { ...base.terms, ...(saved.terms || {}) } }; } } catch (e) {}
  data.prices = q.items.map((_, i) => (data.prices || [])[i] == null ? null : num(data.prices[i]));
  data.services = q.items.map((_, i) => (data.services || [])[i] || (q.items[i].type === "roof" ? "Supply & fit" : SERVICE));
  data.xo = q.items.map((_, i) => (data.xo || [])[i] || {});
  const items = pq.lines.map((l, i) => {
    const cost = r2(l.line * f), price = data.prices[i] != null ? data.prices[i] : (l.item.type === "roof" && l.sell != null ? r2(l.sell) : null), factor = price && cost ? price / cost : 1 + (+data.markup || 0) / 100;
    const xo = (l.extrasOver || []).map(x => {
      const s = data.xo[i][x.key] || {}, addCost = r2(x.add * (+l.item.qty || 1) * f);
      return { key: x.key, label: x.label, cost: addCost, show: s.show !== false, price: s.price != null ? num(s.price) : Math.round(addCost * factor), custom: s.price != null, demo: !!x.demo };
    });
    return { i, location: l.item.location || "", qty: +l.item.qty || 1, description: P.describeItem(l.item), product: productName(l.item), service: l.item.type === "roof" && data.services[i] === SERVICE ? "Supply & fit" : data.services[i], fromList: data.prices[i] == null && price != null,
      cost, costIncVat: r2(cost * (1 + C.PRICING.vat)), price, demo: !!l.demo, xo };
  });
  return { q, acct, co, lead, pq, data, items, row: r, supplier: { name: `${C.SUPPLIER.short} + ${C.GLASS_SUPPLIER.short}`, delivery: r2(pq.delivery), costNet: r2(pq.net + pq.delivery), costTotal: pq.total } };
}
function productName(it) {
  if (it.type === "roof") { const J = (require("./trade").jobs[it.job] || {}).label || "Roofing"; return J.replace(": ", "\n"); }
  const t = { window: `${(C.SYSTEMS[it.system] || C.SYSTEMS.rustique).short}\nCasement`, sash: "Sliding sash\nwindow", french: "French\ndoors", backdoor: "uPVC\nback door", composite: "Palladio\ncomposite door", sliding: "Sliding\npatio doors", bifold: `${(C.BIFOLD_RANGES[it.range] || {}).label || "Bi-fold"}\ndoors`, custom: "" };
  return t[it.type] != null ? t[it.type] : "";
}
/** Totals from the firm's prices. vat "add": prices are ex VAT. */
function totals(x) {
  const lines = x.items.map(it => it.price || 0).concat((x.data.extras || []).map(e => num(e.price) || 0));
  const sum = r2(lines.reduce((a, b) => a + b, 0)), v = C.PRICING.vat;
  if (x.data.vat === "inc") return { sub: r2(sum / (1 + v)), vat: r2(sum - sum / (1 + v)), total: sum, mode: "inc" };
  if (x.data.vat === "none") return { sub: sum, vat: 0, total: sum, mode: "none" };
  return { sub: sum, vat: r2(sum * v), total: r2(sum * (1 + v)), mode: "add" };
}
function save(ref, body) {
  const x = load(ref), b = body || {}, c = b.customer || {}, t = b.terms || {};
  const data = {
    customer: { name: clip(c.name, 100), address: clip(c.address, 240), siteAddress: clip(c.siteAddress, 240), phone: clip(c.phone, 30), email: clip(c.email, 120) },
    prices: x.items.map((it, i) => { const v = num((b.prices || [])[i]); return v != null && it.fromList && Math.abs(v - it.price) < 0.005 ? null : v; }),
    services: x.items.map((_, i) => clip((b.services || [])[i] || x.items[i].service || SERVICE, 80)),
    xo: x.items.map((it, i) => { const src = (b.xo || [])[i] || {}, o = {}; it.xo.forEach(e => { const s = src[e.key]; if (s) o[e.key] = { show: s.show !== false, price: s.price === "" || s.price == null ? null : num(s.price) }; }); return o; }),
    extras: (Array.isArray(b.extras) ? b.extras : []).slice(0, 20).map(e => ({ desc: clip(e && e.desc, 160), price: num(e && e.price) })).filter(e => e.desc || e.price),
    vat: ["inc", "add", "none"].includes(b.vat) ? b.vat : "add", notes: clip(b.notes, 2000), markup: Math.max(0, Math.min(500, +b.markup || 0)),
    terms: { leadTime: clip(t.leadTime, 120), guarantee: clip(t.guarantee, 120), payment: clip(t.payment, 200), product: clip(t.product, 200) },
    validDays: Math.max(1, Math.min(365, Math.round(+b.validDays || 45)))
  };
  const now = new Date().toISOString();
  if (x.row) db.prepare("UPDATE cust_quotes SET data = ?, updated_at = ? WHERE quote_ref = ?").run(JSON.stringify(data), now, x.q.ref);
  else db.prepare("INSERT INTO cust_quotes (quote_ref, account_id, data, token, created_at, updated_at) VALUES (?,?,?,?,?,?)").run(x.q.ref, x.q.account_id, JSON.stringify(data), crypto.randomBytes(12).toString("hex"), now, now);
  const y = load(ref), tt = totals(y);
  if (y.lead && tt.total) db.prepare("UPDATE leads SET value = ?, updated_at = ? WHERE id = ?").run(tt.total, now, y.lead.id);
  return view(y);
}
function view(x) {
  const t = totals(x), r = row(x.q.ref);
  return { ref: x.q.ref, job_ref: x.q.job_ref, company: { name: x.co.name, phone: x.co.phone, email: x.co.quoteEmail }, customer: x.data.customer, items: x.items, extras: x.data.extras, vat: x.data.vat, notes: x.data.notes,
    markup: x.data.markup, terms: x.data.terms, validDays: x.data.validDays, services: SERVICES, totals: t, supplier: x.supplier, lead: x.lead && { ref: x.lead.ref, name: x.lead.name },
    saved: !!r, sentAt: r && r.sent_at, priced: x.items.every(it => it.price != null), demo: x.items.some(it => it.demo) };
}

/* ---------------- the PDF ---------------- */
const W = 841.89, H = 595.28, INK = "#2b2f33", MUT = "#6b747b", LINE = "#d6dbde", GOLD = "#f5a800", SOFT = "#f6f7f8";
function specRows(it) {
  const S = C.STANDARD_SPEC, col = C.COLOURS[it.colour] || {}, gl = C.GLASS[it.glass] || {}, pat = C.PATTERNS[it.pattern] || {};
  const glass = `Double glazed ${gl.label ? "(" + gl.label.split(" (")[0] + ")" : ""}${gl.triple ? "" : ""} – ${pat.label || "Clear"}`.replace("Double glazed (Triple", "(Triple");
  const colour = col.label || "";
  const size = `${it.w} × ${it.h} mm (width × height)`;
  if (it.type === "window") return [["Frame", (C.SYSTEMS[it.system] || {}).label || S.frame], ["Bead", S.bead], ["Openers", P.openerText(it)], ["Hinges", S.hinges], ["Locking", S.locking], ["Handles", S.handles], ["Trickle vents", S.vents], ["Cill", S.cill], ["Colour", colour], ["Glass", glass], ["Georgian bars", it.bars ? "Yes" : ""], ["Size", size]];
  if (it.type === "composite") { const st = C.DOOR_STYLES[it.style] || {}, dc = C.DOOR_COLOURS[it.doorColour] || {}; return [["Door", `Palladio composite, ${st.label || ""}`], ["Colour", dc.label], ["Hardware", (C.HARDWARE[it.hardware] || {}).label], ["Threshold", (C.DOOR_FRAME.threshold[it.threshold] || {}).label], ["Extras", (it.extras || []).map(k => (C.DOOR_EXTRAS[k] || {}).label).filter(Boolean).join(", ")], ["Locking", "Multi-point locking"], ["Size", size]]; }
  if (it.type === "custom") return [["Size", it.w ? size : ""]];
  return [["Product", P.describeItem(it).split(",")[0]], it.panels ? ["Panels", String(it.panels)] : ["", ""], ["Locking", "Multi-point locking"], ["Colour", colour], ["Glass", glass], ["Size", size]];
}
function header(doc, x, page, pages) {
  try { doc.image(path.join(__dirname, "logo.png"), 28, 18, { height: 46 }); } catch (e) {}
  const ref = "Q-" + x.q.ref.replace(/^Q-?/i, "");
  const created = new Date((x.row && x.row.updated_at) || Date.now());
  const k = [["Reference:", ref], ["Date:", ord(created)], ["Total Items:", String(x.items.length)], ["Page:", `${page} of ${pages}`]];
  k.forEach(([a, b], i) => { doc.font("Helvetica-Bold").fontSize(8).fillColor(INK).text(a, 680, 20 + i * 11, { width: 60, lineBreak: false }); doc.font("Helvetica").text(b, 742, 20 + i * 11, { width: 75, lineBreak: false }); });
  doc.rect(28, 72, W - 56, 3).fill(GOLD);
}
function foot(doc, x) {
  doc.font("Helvetica").fontSize(6.5).fillColor(MUT).text("Please note: images shown are for illustrative purposes and dimensions are illustrative. Printers and screens cannot be relied on to show colours accurately.", 28, H - 28, { width: 470, lineBreak: false });
  const c = x.co; doc.text([c.name, c.companyNo && "Co. No. " + c.companyNo, c.vatNo && "VAT " + c.vatNo, c.fensa && "FENSA " + c.fensa].filter(Boolean).join(" · "), 500, H - 28, { width: W - 528, align: "right", lineBreak: false });
}
function drawSvg(doc, it, x, y, w, h, opts) { try { SVGtoPDF(doc, NLDraw.item(it, CAT, w, h, opts), x, y, { width: w, height: h, assumePt: true }); } catch (e) {} }
function grid(doc, x, y, w, h) {
  doc.save(); doc.lineWidth(.3).strokeColor("#eceff1");
  for (let gx = x; gx <= x + w; gx += 12) doc.moveTo(gx, y).lineTo(gx, y + h);
  for (let gy = y; gy <= y + h; gy += 12) doc.moveTo(x, gy).lineTo(x + w, gy);
  doc.stroke(); doc.restore();
}
const ROWS_P1 = 6, ROWS_MORE = 7, ROW_H = 62;
function pdf(x, out) {
  const { q, data, items, co } = x, t = totals(x), cust = data.customer || {}, terms = data.terms || {};
  const extras = (data.extras || []).filter(e => e.desc || e.price);
  const sumRows = items.length + extras.length;
  const sumPages = sumRows <= ROWS_P1 ? 1 : 1 + Math.ceil((sumRows - ROWS_P1) / ROWS_MORE);
  const pages = sumPages + items.length;
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 0, info: { Title: `Quotation Q-${q.ref} · ${co.name}`, Author: co.name } });
  doc.pipe(out);
  let page = 1;
  /* ---- summary page(s) ---- */
  const L = 28, LW = 480, RX = 528, RW = W - 28 - RX;
  const rows = items.map(it => ({ it })).concat(extras.map(e => ({ e })));
  let ri = 0;
  for (let sp = 0; sp < sumPages; sp++) {
    if (sp) doc.addPage({ size: "A4", layout: "landscape", margin: 0 });
    header(doc, x, page, pages);
    doc.rect(L, 84, W - 56, H - 84 - 40).lineWidth(.8).strokeColor(LINE).stroke();
    doc.moveTo(RX - 8, 84).lineTo(RX - 8, H - 40).stroke();
    doc.font("Helvetica-Bold").fontSize(13).fillColor(INK).text(sp ? "Project Summary (continued)" : "Project Summary", L + 10, 94);
    doc.font("Helvetica-Bold").fontSize(8).text("Each", L + 330, 92, { width: 65, align: "right" }).text("Total", L + 405, 92, { width: 65, align: "right" });
    doc.font("Helvetica").fontSize(6.5).fillColor(MUT).text("(excl. VAT)", L + 330, 102, { width: 65, align: "right" }).text("(excl. VAT)", L + 405, 102, { width: 65, align: "right" });
    let y = 118; const lim = sp ? ROWS_MORE : ROWS_P1;
    for (let k = 0; k < lim && ri < rows.length; k++, ri++) {
      const r = rows[ri];
      if (r.it) {
        const it = r.it, qi = q.items[it.i];
        doc.rect(L + 10, y, 56, 52).fill(SOFT);
        drawSvg(doc, qi, L + 10, y, 56, 52, { mini: true });
        doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(`${it.i + 1}. ${it.location || "Item " + (it.i + 1)}`, L + 76, y + 2, { width: 150 });
        doc.font("Helvetica").fontSize(8).fillColor(INK).text(`Quantity: `, L + 76, y + 15, { continued: true }).font("Helvetica-Bold").text(String(it.qty));
        doc.font("Helvetica").fontSize(8).fillColor(MUT).text(it.service, L + 76, y + 27, { width: 160 });
        doc.font("Helvetica").fontSize(8).fillColor(INK).text(it.product, L + 240, y + 2, { width: 90 });
        const each = it.price != null ? it.price / it.qty : null;
        doc.text(each != null ? gbp(each) : "–", L + 330, y + 2, { width: 65, align: "right" }).text(it.price != null ? gbp(it.price) : "–", L + 405, y + 2, { width: 65, align: "right" });
      } else {
        doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(r.e.desc || "Extra", L + 76, y + 2, { width: 250 });
        doc.font("Helvetica").fontSize(8).text(r.e.price != null ? gbp(r.e.price) : "–", L + 405, y + 2, { width: 65, align: "right" });
      }
      y += r.it ? ROW_H : 26;
    }
    if (sp === 0) {
      /* right panel: customer / prepared by */
      const cx = RX, half = RW / 2 - 6;
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text("Quotation for:", cx, 94);
      doc.font("Helvetica").fontSize(8.5).text([cust.name, ...(String(cust.address || "").split(/,\s*/)), cust.phone, cust.email].filter(Boolean).join("\n") || "–", cx, 106, { width: half, lineGap: 1 });
      const px = cx + half + 12;
      doc.font("Helvetica-Bold").text("Prepared by:", px, 94);
      doc.font("Helvetica").text(`${co.name}\n${co.phone}${co.mobile ? " · " + co.mobile : ""}\n${co.quoteEmail}`, px, 106, { width: half, lineGap: 1 });
      doc.font("Helvetica-Bold").text("Site address:", px, 150);
      doc.font("Helvetica").text(cust.siteAddress || cust.address || "As above", px, 162, { width: half, lineGap: 1 });
      /* options (extra over) */
      const opts = []; items.forEach(it => it.xo.filter(o => o.show && o.price).forEach(o => opts.push([`${it.i + 1}. ${it.location || "Item " + (it.i + 1)}: ${o.label.replace(/^Upgrade to /, "")}`, o.price])));
      let oy = 232;
      doc.moveTo(RX - 8, 222).lineTo(W - 28, 222).strokeColor(LINE).stroke();
      if (opts.length) {
        doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text("Optional upgrades (extra over, excl. VAT, not included in the total)", cx, oy, { width: RW }); oy += 14;
        opts.slice(0, 9).forEach(([a, p]) => { doc.font("Helvetica").fontSize(8).fillColor(INK).text(a, cx, oy, { width: RW - 70, lineBreak: false, ellipsis: true }); doc.text("+" + gbp(p), W - 28 - 70, oy, { width: 62, align: "right" }); oy += 12; });
        if (opts.length > 9) { doc.fillColor(MUT).text(`+ ${opts.length - 9} more on request`, cx, oy); oy += 12; }
      }
      /* terms */
      const ty = 392;
      doc.moveTo(RX - 8, ty - 10).lineTo(W - 28, ty - 10).strokeColor(LINE).stroke();
      let yy = ty;
      const term = (a, b) => { if (!b) return; doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text(a + " ", cx, yy, { continued: true, width: RW }).font("Helvetica").text(b, { width: RW }); yy = doc.y + 3; };
      term("Lead time:", terms.leadTime); term("Guarantee:", terms.guarantee); term("Payment terms:", terms.payment); if (terms.product) { doc.font("Helvetica").fontSize(8.5).text(terms.product, cx, yy, { width: RW }); yy = doc.y + 3; }
      if (data.notes) { doc.font("Helvetica").fontSize(8).fillColor(MUT).text(data.notes, cx, yy + 2, { width: RW, height: 470 - yy, ellipsis: true }); }
      /* totals */
      const by = 478;
      doc.moveTo(RX - 8, by - 8).lineTo(W - 28, by - 8).strokeColor(LINE).stroke();
      const tr = (a, b, big, yv) => { doc.font("Helvetica-Bold").fontSize(big ? 14 : 9).fillColor(INK).text(a, cx, yv, { width: 150 }); doc.font(big ? "Helvetica-Bold" : "Helvetica").text(b, W - 28 - 160, yv, { width: 150, align: "right" }); };
      if (t.mode === "none") tr("Total Price:", gbp(t.total), true, by + 30);
      else { tr("Net Price:", gbp(t.sub), false, by); tr(`VAT (${Math.round(C.PRICING.vat * 100)}%):`, gbp(t.vat), false, by + 13); tr("Total Price:", gbp(t.total), true, by + 30); }
      doc.rect(cx, by + 52, RW - 8, 3).fill(GOLD);
    }
    foot(doc, x); page++;
  }
  /* ---- technical pages ---- */
  items.forEach(it => {
    const qi = q.items[it.i];
    if (qi.type === "roof") { roofPage(doc, x, it, P.normalise(qi), page, pages); page++; return; }
    doc.addPage({ size: "A4", layout: "landscape", margin: 0 });
    header(doc, x, page, pages);
    doc.rect(L, 84, W - 56, 20).fill(SOFT);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Technical detail: ", L + 8, 90, { continued: true }).font("Helvetica").text(`${it.i + 1} – ${it.location || "Item " + (it.i + 1)} – ${it.service}`);
    doc.font("Helvetica-Bold").text(`Quantity: ${it.qty}`, W - 28 - 120, 90, { width: 112, align: "right" });
    grid(doc, L, 108, W - 56, 270);
    const dw = 330, dh = 236;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Viewed from outside", L + 40, 114, { width: dw, align: "center" }).text("Viewed from inside", W / 2 + 20, 114, { width: dw, align: "center" });
    drawSvg(doc, qi, L + 40, 132, dw, dh, { dims: true });
    drawSvg(doc, qi, W / 2 + 20, 132, dw, dh, { dims: true, inside: true });
    doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text(it.product.replace("\n", " ") || it.description.split(",")[0], L + 4, 388);
    const rowsS = specRows(qi).filter(r => r[0] && r[1]);
    const cols = 3, per = Math.ceil(rowsS.length / cols), cw = (W - 56) / cols;
    rowsS.forEach(([a, b], k) => { const c = Math.floor(k / per), rr = k % per; const xx = L + 4 + c * cw, yy = 408 + rr * 24; doc.font("Helvetica-Bold").fontSize(8).fillColor(INK).text(a + ":", xx, yy, { width: 72 }); doc.font("Helvetica").text(b, xx + 74, yy, { width: cw - 84, height: 22, ellipsis: true }); });
    const xo = it.xo.filter(o => o.show && o.price);
    if (xo.length) doc.font("Helvetica-Bold").fontSize(8).fillColor(INK).text("Options for this item: ", L + 4, H - 56, { continued: true, width: W - 64 }).font("Helvetica").text(xo.map(o => `${o.label} +${gbp(o.price)}`).join("   ·   "));
    foot(doc, x); page++;
  });
  doc.end();
}
/** Roofing: one page per area: the drawing, the measurements and the scope of work (no line prices). */
function roofPage(doc, x, it, qi, page, pages) {
  const T = require("./trade"), L = 28;
  doc.addPage({ size: "A4", layout: "landscape", margin: 0 });
  header(doc, x, page, pages);
  doc.rect(L, 84, W - 56, 20).fill(SOFT);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Scope of work: ", L + 8, 90, { continued: true }).font("Helvetica").text(`${it.i + 1} – ${it.location || "Area " + (it.i + 1)} – ${(T.jobs[qi.job] || {}).label || ""}`);
  grid(doc, L, 108, 360, 260);
  drawSvg(doc, qi, L + 10, 116, 340, 220, { dims: !!(qi.measure && qi.measure.area), pdf: true });
  const me = qi.measure || {}, facts = [];
  if (me.area) { facts.push(["Roof style", { gable: "Gable", hip: "Hipped", leanto: "Lean-to", flat: "Flat" }[me.style]], ["Plan size", `${me.length} m × ${me.depth} m`]); if (me.style !== "flat") facts.push(["Pitch", me.pitch + "°"]); facts.push(["Roof area", me.area + " sq m"]); if (me.ridge) facts.push(["Ridge", me.ridge + " m"]); if (me.hip) facts.push(["Hips", me.hip + " m"]); if (me.verge) facts.push(["Verges", me.verge + " m"]); }
  facts.forEach(([a, b], k) => { const yy = 346 + Math.floor(k / 2) * 14, xx = L + 4 + (k % 2) * 180; doc.font("Helvetica-Bold").fontSize(8).fillColor(INK).text(a + ":", xx, yy, { width: 62 }); doc.font("Helvetica").text(b, xx + 64, yy, { width: 110 }); });
  /* scope of work, grouped */
  let y = 112; const sx = L + 380, sw = W - 28 - sx;
  doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text("What we'll do", sx, y); y += 20;
  T.sections.forEach(([k, label]) => {
    const ls = qi.lines.filter(l => (l.section || "extra") === k); if (!ls.length || y > H - 80) return;
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUT).text(label.toUpperCase(), sx, y, { characterSpacing: .5 }); y += 13;
    ls.forEach(l => { if (y > H - 70) return; const q = l.unit === "m2" ? `${l.qty} sq m` : l.unit === "m" ? `${l.qty} m` : l.unit === "day" ? `${l.qty} day${l.qty === 1 ? "" : "s"}` : `${l.qty}`; doc.font("Helvetica").fontSize(9).fillColor(INK).text("•  " + l.label, sx, y, { width: sw - 80 }); doc.text(q, sx + sw - 76, y, { width: 76, align: "right" }); y = Math.max(doc.y, y + 12) + 2; });
    y += 5;
  });
  if (qi.notes) { doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Notes: ", sx, y + 4, { continued: true, width: sw }).font("Helvetica").text(qi.notes, { width: sw }); }
  doc.font("Helvetica-Bold").fontSize(11).fillColor(INK).text(`Price for this area: ${it.price != null ? gbp(it.price) + " + VAT" : "–"}`, L + 4, H - 64);
  foot(doc, x);
}
function pdfBuffer(x) { return new Promise((res, rej) => { const s = new PassThrough(), ch = []; s.on("data", c => ch.push(c)); s.on("end", () => res(Buffer.concat(ch))); s.on("error", rej); pdf(x, s); }); }
function sendPdf(x, res, download) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${download ? "attachment" : "inline"}; filename="Quotation ${x.q.ref}.pdf"`);
  pdf(x, res);
}

function share(x, base) {
  const r = row(x.q.ref); if (!r) throw new Error("Save the quote first");
  const link = `${base}/cq/${r.token}.pdf`, t = totals(x), c = x.data.customer || {}, parts = String(c.name || "").trim().split(/\s+/).filter(Boolean);
  const first = !parts.length ? "there" : /^(mr|mrs|ms|miss|dr|mx)\.?$/i.test(parts[0]) ? (parts.length > 1 ? parts[0] + " " + parts[parts.length - 1] : "there") : parts[0];
  return {
    link, to: c.email || "", phone: c.phone || "",
    subject: `Your quotation from ${x.co.name}`,
    body: `Hi ${first},\n\nThank you for your enquiry. Please find your quotation attached: ${gbp(t.total)}${t.mode === "add" ? " including VAT" : ""}.\n\nYou can also view it here: ${link}\n\nAny questions at all, just reply or give us a call on ${x.co.phone}.\n\nKind regards,\n${require("./trade").company.contact || ""}\n${x.co.name}\n${x.co.website || ""}`,
    whatsapp: `Hi ${first}, here's your quotation from ${x.co.name}: ${gbp(t.total)}${t.mode === "add" ? " inc VAT" : ""}. ${link}`
  };
}
const baseUrl = req => (process.env.PUBLIC_URL || ((req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0] + "://" + req.get("host"))).replace(/\/$/, "");

function publicRoutes(app) {
  app.get("/cq/:token.pdf", (req, res) => {
    const r = /^[a-f0-9]{24}$/.test(req.params.token) ? db.prepare("SELECT quote_ref FROM cust_quotes WHERE token = ?").get(req.params.token) : null;
    if (!r) return res.status(404).send("Quotation not found");
    try { sendPdf(load(r.quote_ref), res, false); } catch (e) { res.status(404).send("Quotation not found"); }
  });
}
function privateRoutes(app) {
  const run = fn => (req, res) => { try { res.json(fn(req)); } catch (e) { res.status(400).json({ error: e.message }); } };
  app.get("/api/custquote/:ref", run(req => view(load(req.params.ref))));
  app.post("/api/custquote/:ref", run(req => save(req.params.ref, req.body)));
  app.get("/api/custquote/:ref/pdf", (req, res) => { try { sendPdf(load(req.params.ref), res, req.query.dl === "1"); } catch (e) { res.status(404).send(e.message); } });
  app.get("/api/custquote/:ref/share", run(req => share(load(req.params.ref), baseUrl(req))));
  app.post("/api/custquote/:ref/send", async (req, res) => {
    try {
      const x = load(req.params.ref), s = share(x, baseUrl(req)), how = req.body && req.body.how === "whatsapp" ? "whatsapp" : "email";
      let sent = false, reason = "";
      if (how === "email") {
        if (!Mail.validEmail(s.to)) reason = "Add the customer's email address first";
        else if (!Mail.configured()) reason = "Email isn't set up yet (Settings → Email)";
        else {
          const buf = await pdfBuffer(x);
          const r = await Mail.send({ accountId: x.q.account_id, to: s.to, subject: s.subject, text: s.body, leadId: x.lead && x.lead.id, attachments: [{ filename: `Quotation ${x.q.ref}.pdf`, content: buf, contentType: "application/pdf" }] }).catch(e => ({ sent: false, error: e.message }));
          sent = !!r.sent; if (!sent) reason = r.reason || r.error || "The email didn't go";
        }
      }
      if (sent || how === "whatsapp") {
        db.prepare("UPDATE cust_quotes SET sent_at = ? WHERE quote_ref = ?").run(new Date().toISOString(), x.q.ref);
        if (x.lead) try { CRM.addNote(x.lead.ref, `Quotation sent to the customer by ${how === "whatsapp" ? "WhatsApp" : "email with the PDF attached"} (${gbp(totals(x).total)})`, "note"); } catch (e) {}
      }
      res.json({ ok: true, sent, how, reason, link: s.link });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
}
module.exports = { publicRoutes, privateRoutes, load, save, totals, pdfBuffer };
