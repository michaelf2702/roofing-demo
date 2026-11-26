/* ============================================================================
   JJ WINDOWS PAPERWORK (A4 PDFs)
   - Direct Trade order form: laid out like Direct Trade's own order forms,
     in their words, one block per frame with a drawing "viewed from outside".
     Palladio doors and anything else not from Direct Trade go on their own page.
   - Installation survey: Paul's paper form (sections A–D) on page 1, then a
     page per item with the drawing, measured size, spec checklist, glass and
     hardware per pane, and signatures, like the TommyTrinder surveyor report.
   ========================================================================== */
const path = require("path");
const PDFDocument = require("pdfkit");
const SVGtoPDF = require("svg-to-pdfkit");
const D = require("./db");
const C = require("./catalog");
const P = require("./pricing");
const CRM = require("./crm");
const CO = require("./jjco");
global.window = global.window || global; require("./draw.js"); const NLDraw = global.window.NLDraw;
const CAT = { configs: C.WINDOW_CONFIGS, openers: C.OPENERS, colours: C.COLOURS, glass: C.GLASS, patterns: C.PATTERNS, doorStyles: C.DOOR_STYLES, doorColours: C.DOOR_COLOURS, hardware: C.HARDWARE, products: C.PRODUCTS, systems: C.SYSTEMS, backdoorStyles: C.BACKDOOR_STYLES };
const INK = "#1d2226", MUT = "#5b666c", AMB = require("./trade").brand.accent, LINE = "#dfe3e6", SOFT = "#f4f6f7";
const ukDate = d => (isNaN(new Date(d)) ? new Date() : new Date(d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const FIELD_LABELS = {
  frameStyle: "System", outer: "Outer frame", bead: "Bead", glass: "Glass", pattern: "Pattern", spacer: "Spacer", hardwareColour: "Handle colour", handle: "Handle",
  hinges: "Hinges", restrictors: "Restrictors", lockType: "Locking", trickleVents: "Trickle vents", ventPosition: "Vent position", transomDrop: "Transom drop", wer: "Energy rating",
  sill: "Cill", drainage: "Drainage", sillHorns: "Cill horns", bars: "Bars", addOns: "Add-ons", doorType: "Door", opening: "Opening", midrail: "Midrail", threshold: "Threshold",
  doorHandle: "Door handle", cylinder: "Cylinder", lock: "Lock", doorHinge: "Hinge", letterplate: "Letterplate", knocker: "Knocker", numerals: "Numerals", spyhole: "Spyhole", dogbolts: "Dog bolts",
  slider: "Slider", panelLayout: "Panels (X slider, O fixed)", bifoldConfig: "Configuration", bifoldOpening: "Opening", foldDirection: "Folding", masterDoor: "Master door", bifoldThreshold: "Threshold",
  ral: "RAL / colour", bayStyle: "Bay / bow", facets: "Facets (width / angle / projection / height)", stringLine: "Internal string line width", brickOpening: "External brick opening width",
  bayPoles: "Poles", loadBearing: "Load bearing", bowCanopy: "Bow canopy", bayInsulated: "Insulated",
};
const SKIP = { bayStyle: "Not a bay", bayPoles: "None", loadBearing: "No", bowCanopy: "No", bayInsulated: "No", addOns: "None", sillHorns: "No horns", restrictors: "None", bars: "None", letterplate: "None", knocker: "No", numerals: "None", spyhole: "No", dogbolts: "No" };
const isDT = it => !["composite", "custom"].includes(it.type);

function logoHead(doc, co, title, sub) {
  try { doc.image(path.join(__dirname, "logo.png"), 40, 26, { width: 140 }); } catch (e) {}
  doc.font("Helvetica-Bold").fontSize(17).fillColor(INK).text(title, 200, 34, { width: 355, align: "right" });
  if (sub) doc.font("Helvetica").fontSize(9.5).fillColor(MUT).text(sub, 200, 56, { width: 355, align: "right" });
  doc.rect(40, 100, 515, 3).fill(AMB);
}
function footer(doc, co) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(7.5).fillColor(MUT).text(CO.footer(co), 40, 800, { width: 430, lineGap: 1, height: 30 });
    doc.text(`Page ${i + 1} of ${range.count}`, 470, 800, { width: 85, align: "right" });
  }
}
function drawItem(doc, it, x, y, w, h, opts = {}) {
  doc.roundedRect(x, y, w, h, 6).fill(SOFT);
  try { SVGtoPDF(doc, NLDraw.item(it, CAT, w, h, { dims: true, ...opts }), x, y, { width: w, height: h, assumePt: true }); } catch (e) {}
}
function box(doc, label, value, x, y, w, h) {
  doc.rect(x, y, w, h).lineWidth(.6).strokeColor("#c7ced2").stroke();
  doc.font("Helvetica-Bold").fontSize(7.5).fillColor(MUT).text(label, x + 5, y + 4, { width: w - 10 });
  doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(String(value || ""), x + 5, y + 15, { width: w - 10, height: h - 18, ellipsis: true });
}

/* ---------------- Direct Trade order form ---------------- */
function loadOrder(ref) {
  const l = CRM.getLead(ref, true); if (!l) throw new Error("Customer not found");
  const spec = l.order_spec || CRM.defaultSpec(ref);
  if (!spec || !spec.items || !spec.items.length) throw new Error("Fill in the order form first");
  const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
  return { l, spec, q, order: l.order, co: CO.get(l.account_id) };
}
/** Roofing: a plain materials order to the merchant. */
function materialsPdf(x, out) {
  const { l, spec, order, co } = x, T = require("./trade");
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, info: { Title: `Materials order · ${l.name}` } });
  if (out.setHeader) { out.setHeader("Content-Type", "application/pdf"); out.setHeader("Content-Disposition", `inline; filename="Materials order ${l.name.replace(/[^\w ]/g, "")}.pdf"`); }
  doc.pipe(out);
  const m = spec.merchant || {};
  logoHead(doc, co, "MATERIALS ORDER", `${m.name ? "To " + m.name : ""}${m.email ? "\n" + m.email : ""}`);
  let y = 112; const dl = spec.delivery || {}, cw = 515 / 3;
  box(doc, "From", co.name, 40, y, cw, 32); box(doc, "Our order no", order ? order.ref : "", 40 + cw, y, cw, 32); box(doc, "Job", l.name, 40 + 2 * cw, y, cw, 32); y += 32;
  box(doc, "Deliver to", dl.address || "", 40, y, cw * 2, 32); box(doc, "Date wanted", dl.date ? ukDate(dl.date) : "", 40 + 2 * cw, y, cw, 32); y += 32;
  box(doc, "Contact on site", `${co.name} · ${co.phone}${co.mobile ? " · " + co.mobile : ""}`, 40, y, cw * 2, 32); box(doc, "Date of order", ukDate((order && order.created_at) || spec.sentAt || new Date()), 40 + 2 * cw, y, cw, 32); y += 44;
  const cols = [[40, 300, "Material"], [340, 135, "For"], [475, 80, "Quantity"]];
  cols.forEach(([x0, w, t]) => { doc.rect(x0, y, w, 18).fill("#e9edef"); doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text(t, x0 + 5, y + 5, { width: w - 10 }); }); y += 18;
  const unit = u => ({ m2: "sq m", m: "m", day: "days" }[u] || "");
  spec.items.forEach(it => {
    if (y > 740) { doc.addPage(); y = 50; }
    [[40, 300, it.desc], [340, 135, it.location || ""], [475, 80, `${it.qty} ${unit(it.unit)}`]].forEach(([x0, w, t]) => { doc.rect(x0, y, w, 22).lineWidth(.5).strokeColor("#c7ced2").stroke(); doc.font(x0 === 40 ? "Helvetica-Bold" : "Helvetica").fontSize(9).fillColor(INK).text(String(t || ""), x0 + 5, y + 7, { width: w - 10, height: 12, ellipsis: true }); });
    y += 22;
  });
  y += 14;
  if (spec.notes) { doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("Notes", 40, y); doc.font("Helvetica").fontSize(9.5).text(spec.notes, 40, y + 14, { width: 515 }); y = doc.y + 10; }
  doc.font("Helvetica").fontSize(8.5).fillColor(MUT).text("Quantities include an allowance for waste on tiles, slates, membrane and battens. Please confirm prices and the delivery date by email.", 40, Math.min(y + 6, 760), { width: 515 });
  footer(doc, co);
  doc.end();
}
function orderPdf(x, out) {
  if (x.spec.items.some(it => it.type === "material") || require("./trade").key === "roofing") return materialsPdf(x, out);
  const { l, spec, q, order, co } = x;
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, info: { Title: `Order ${order ? order.ref : l.ref} · ${co.name}` } });
  if (out.setHeader) { out.setHeader("Content-Type", "application/pdf"); out.setHeader("Content-Disposition", `inline; filename="Direct Trade order ${l.name.replace(/[^\w ]/g, "")}.pdf"`); }
  doc.pipe(out);
  logoHead(doc, co, "ORDER", `To ${C.SUPPLIER.name}\n${C.SUPPLIER.address}\nOrders: ${co.supplierOrdersTo || C.SUPPLIER.email} · ${C.SUPPLIER.phoneDisplay}`);
  let y = 112;
  const dl = spec.delivery || {};
  const cw = 515 / 3;
  box(doc, "Company name", co.name, 40, y, cw, 32); box(doc, "Account", C.SUPPLIER.account, 40 + cw, y, cw, 32); box(doc, "Ref", l.name, 40 + 2 * cw, y, cw, 32); y += 32;
  box(doc, "Invoice address", co.address, 40, y, cw * 2, 32); box(doc, "Date of order", ukDate((order && order.created_at) || spec.sentAt || new Date()), 40 + 2 * cw, y, cw, 32); y += 32;
  box(doc, "Delivery address", dl.address || co.address, 40, y, cw * 2, 32); box(doc, "Date required", dl.date || "", 40 + 2 * cw, y, cw, 32); y += 32;
  box(doc, "Tel no", co.phone, 40, y, cw, 32); box(doc, "Mobile no", co.mobile, 40 + cw, y, cw, 32); box(doc, "Our order no", order ? order.ref : "", 40 + 2 * cw, y, cw, 32); y += 40;
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#a36d00").text("ALL ITEMS VIEWED FROM OUTSIDE", 40, y); y += 14;

  const dtItems = spec.items.map((it, i) => ({ it, i })).filter(({ it }) => isDT(it));
  const other = spec.items.map((it, i) => ({ it, i })).filter(({ it }) => !isDT(it));
  const block = ({ it, i }) => {
    const qi = q && q.items[i] ? { ...q.items[i], w: it.w || q.items[i].w, h: it.h || q.items[i].h } : null;
    const lines = Object.keys(FIELD_LABELS).filter(k => it[k] && SKIP[k] !== it[k]).map(k => [FIELD_LABELS[k], it[k]]);
    lines.unshift(["Colour", `${it.colourOut || "White"} outside / ${it.colourIn || "White"} inside`]);
    const rows = Math.ceil(lines.length / 2), h = Math.max(132, 46 + rows * 12 + (it.notes ? 28 : 0));
    if (y + h > 770) { doc.addPage(); y = 50; }
    if (qi) drawItem(doc, qi, 40, y, 132, 122);
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(`${i + 1}. ${it.location || "Item"}`, 184, y + 2, { width: 250 });
    doc.font("Helvetica-Bold").fontSize(11).text(`Qty ${it.qty || 1}   W ${it.w} × H ${it.h} mm`, 380, y + 2, { width: 175, align: "right" });
    doc.font("Helvetica").fontSize(8.5).fillColor(MUT).text(it.desc || "", 184, y + 17, { width: 371 });
    let yy = doc.y + 4;
    for (let r = 0; r < rows; r++) {
      [lines[r * 2], lines[r * 2 + 1]].forEach((ln, c) => { if (!ln) return; const xx = 184 + c * 186; doc.font("Helvetica-Bold").fontSize(7.8).fillColor(MUT).text(ln[0], xx, yy, { width: 70 }); doc.font("Helvetica").fontSize(8.3).fillColor(INK).text(String(ln[1]), xx + 72, yy, { width: 112, height: 11, ellipsis: true }); });
      yy += 12;
    }
    if (it.notes) { doc.font("Helvetica-Oblique").fontSize(8.5).fillColor("#7a4f00").text(`Comments / extras: ${it.notes}`, 184, yy + 2, { width: 371 }); yy = doc.y; }
    y = Math.max(y + 132, yy + 12);
    doc.moveTo(40, y - 6).lineTo(555, y - 6).lineWidth(.5).strokeColor(LINE).stroke();
  };
  dtItems.forEach(block);
  if (y + 120 > 790) { doc.addPage(); y = 50; }
  if (spec.notes) { doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text("Notes", 40, y); doc.font("Helvetica").fontSize(9).fillColor(MUT).text(spec.notes, 40, y + 13, { width: 515 }); y = doc.y + 10; }
  if (dl.access) { doc.font("Helvetica-Bold").fontSize(9.5).fillColor(INK).text("Delivery notes", 40, y); doc.font("Helvetica").fontSize(9).fillColor(MUT).text(dl.access, 40, y + 13, { width: 515 }); y = doc.y + 10; }
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(INK).text("FRAMES WILL BE MANUFACTURED TO STANDARD SPECIFICATION UNLESS OTHERWISE INDICATED", 40, y + 4, { width: 515 });
  doc.font("Helvetica").fontSize(8).fillColor(MUT).text("I confirm the details on this order are correct and instruct Direct Trade to manufacture to these specifications. I have read and agree to the terms and conditions of sale.", 40, doc.y + 4, { width: 515 });
  y = doc.y + 18;
  ["Signed", "Print", "Order taken by"].forEach((t, k) => { const xx = 40 + k * 175; doc.moveTo(xx, y + 14).lineTo(xx + 160, y + 14).lineWidth(.6).strokeColor("#9aa4a9").stroke(); doc.font("Helvetica").fontSize(8).fillColor(MUT).text(t, xx, y + 17); });
  if (other.length) {
    doc.addPage(); y = 50;
    doc.font("Helvetica-Bold").fontSize(15).fillColor(INK).text("Not from Direct Trade", 40, y);
    doc.font("Helvetica").fontSize(9.5).fillColor(MUT).text("Order these separately (Palladio doors through the Palladio online designer / order form).", 40, y + 20, { width: 515 }); y += 44;
    other.forEach(block);
  }
  footer(doc, co);
  doc.end();
}

/* ---------------- Installation survey ---------------- */
function surveyPdf(ref, out) {
  const l = CRM.getLead(ref, true); if (!l) throw new Error("Customer not found");
  const co = CO.get(l.account_id), f = CRM.getSurveyForm(ref) || {};
  const q = l.quote_ref ? D.getQuote(l.quote_ref) : null;
  const sv = (l.survey && l.survey.length ? l.survey : (q ? q.items : [])).map(o => P.normalise({ ...o, w: o.w || o.qw, h: o.h || o.qh }));
  const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, info: { Title: `Survey · ${l.name}` } });
  if (out.setHeader) { out.setHeader("Content-Type", "application/pdf"); out.setHeader("Content-Disposition", `inline; filename="Survey ${l.name.replace(/[^\w ]/g, "")}.pdf"`); }
  doc.pipe(out);
  const T = require("./trade"), roofing = T.key === "roofing";
  logoHead(doc, co, roofing ? "PRE-START CHECK" : "WINDOW AND DOOR\nINSTALLATION SURVEY");
  let y = 114;
  const sec = t => { doc.rect(40, y, 4, 16).fill(AMB); doc.font("Helvetica-Bold").fontSize(11.5).fillColor(INK).text(t, 50, y + 2); y += 22; };
  const count = (pred) => sv.filter(pred).reduce((s, o) => s + (o.qty || 1), 0);
  const summary = [count(o => ["window", "sash"].includes(o.type)) && `${count(o => ["window", "sash"].includes(o.type))} windows`, count(o => !["window", "sash", "custom"].includes(o.type)) && `${count(o => !["window", "sash", "custom"].includes(o.type))} doors`].filter(Boolean).join(", ");
  sec(roofing ? "A  Customer and job details" : "A  Customer and installation details");
  box(doc, "Customer name", l.name, 40, y, 300, 32); box(doc, "Telephone", l.phone, 340, y, 215, 32); y += 32;
  box(doc, "Installation address", [l.address, l.postcode].filter(Boolean).join(", "), 40, y, 515, 32); y += 32;
  box(doc, roofing ? "Work summary" : "Work summary and number of windows / doors", roofing ? (q ? q.items.map(it => `${it.location || "Area"}: ${(T.jobs[it.job] || {}).label || ""}`).join("; ") : "") : summary, 40, y, 360, 32); box(doc, "Crew", f.crew, 400, y, 155, 32); y += 42;
  if (roofing) {
    sec("B  The roof and the site");
    const b = T.survey.b; for (let k = 0; k < b.length; k += 2) { box(doc, b[k][1], f[b[k][0]], 40, y, 257, 44); if (b[k + 1]) box(doc, b[k + 1][1], f[b[k + 1][0]], 297, y, 258, 44); y += 44; }
  } else {
  sec("B  Existing frames and agreed finishes");
  [["Existing material and internal / external beads", f.existingMaterial, "Wall and reveal construction / condition", f.wallReveal], ["Pebbledash / render colour, texture and match", f.renderMatch, "Height access, scaffold, lifting equipment and crew needs", f.access], ["Internal making good, boards, plaster, tiles and trims", f.internalMakingGood, "External making good, trims, render and brickwork", f.externalMakingGood]]
    .forEach(([a, av, b, bv]) => { box(doc, a, av, 40, y, 257, 44); box(doc, b, bv, 297, y, 258, 44); y += 44; });
  }
  y += 10; sec("C  Materials and equipment to take");
  const cols = [[40, 130, "Item"], [170, 255, roofing ? "Detail" : "Size / colour / profile / detail / opening ref"], [425, 50, "Qty"], [475, 80, "Ready / due"]];
  cols.forEach(([x, w, t]) => { doc.rect(x, y, w, 16).fill("#e9edef"); doc.font("Helvetica-Bold").fontSize(7.8).fillColor(INK).text(t, x + 4, y + 4, { width: w - 8 }); }); y += 16;
  (f.materials || CRM.SURVEY_MATERIALS.map(item => ({ item }))).forEach(m => {
    [[40, 130, m.item], [170, 255, m.detail], [425, 50, m.qty], [475, 80, m.ready]].forEach(([x, w, t]) => { doc.rect(x, y, w, 20).lineWidth(.5).strokeColor("#c7ced2").stroke(); doc.font(x === 40 ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).fillColor(INK).text(String(t || ""), x + 4, y + 6, { width: w - 8, height: 12, ellipsis: true }); });
    y += 20;
  });
  y += 10; sec("D  Notes");
  doc.rect(40, y, 515, 90).lineWidth(.6).strokeColor("#c7ced2").stroke();
  doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(f.notes || "", 46, y + 6, { width: 503, height: 80 });
  y += 100;
  const sig = (label, img, name, x) => { if (img) try { doc.image(Buffer.from(img.split(",")[1], "base64"), x, y, { fit: [160, 44] }); } catch (e) {} doc.moveTo(x, y + 48).lineTo(x + 240, y + 48).lineWidth(.6).strokeColor("#9aa4a9").stroke(); doc.font("Helvetica").fontSize(8).fillColor(MUT).text(`${label}${name ? ": " + name : ""}`, x, y + 52); };
  if (y + 70 < 790) { sig("Customer", f.customerSign, f.signedName, 40); sig("Surveyor", f.surveyorSign, f.surveyor, 315); if (f.signedAt) doc.text(`Signed ${ukDate(f.signedAt)}`, 40, y + 63); }
  // a page per item (windows and doors only; a roofing job's scope is on the quote)
  if (!roofing) sv.forEach((it, i) => {
    doc.addPage(); let yy = 40;
    doc.font("Helvetica-Bold").fontSize(13).fillColor(INK).text(`Item ${i + 1} of ${sv.length}   ${it.location || ""}`, 40, yy);
    doc.font("Helvetica").fontSize(9.5).fillColor(MUT).text(`${l.name} · Supply & fit, remove & replace${it.qty > 1 ? ` · quantity ${it.qty}` : ""}`, 40, yy + 18); yy += 40;
    drawItem(doc, it, 40, yy, 250, 230, { labels: true });
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUT).text("VIEWED FROM OUTSIDE", 40, yy + 234);
    if (it.type !== "custom") { drawItem(doc, it, 305, yy, 250, 230, { inside: true }); doc.font("Helvetica-Bold").fontSize(9).fillColor(MUT).text("VIEWED FROM INSIDE", 305, yy + 234); }
    yy += 254;
    doc.font("Helvetica").fontSize(10.5).fillColor(INK).text(P.describeItem(it), 40, yy, { width: 515 }); yy = doc.y + 8;
    const spec = [];
    if (it.type === "window" || it.type === "sash") spec.push(["System / frame", `${(C.SYSTEMS[it.system] || C.SYSTEMS.rustique).label}`], ["Bead", "Ovolo"], ["Cill", "180mm"], ["Locking", "Top spec (MKII shootbolt)"], ["Trickle vents", "2500"], ["Hinges", "Side openers egress restrictor, bottom hinge easy clean"]);
    if (it.type !== "composite" && it.type !== "custom") spec.push(["Colour", C.COLOURS[it.colour].label], ["Glass", `${C.GLASS[it.glass].label}${it.pattern !== "clear" ? ", " + C.PATTERNS[it.pattern].label : ""}`]);
    if (it.type === "composite") spec.push(["Door", `Palladio ${C.DOOR_STYLES[it.style].label}`], ["Colour", C.DOOR_COLOURS[it.doorColour].label], ["Hardware", C.HARDWARE[it.hardware].label]);
    spec.push(["Measured size", `${it.w} × ${it.h} mm`]);
    spec.forEach(([k, v], n) => { const xx = 40 + (n % 2) * 258, ry = yy + Math.floor(n / 2) * 16; doc.rect(xx, ry + 2, 8, 8).lineWidth(.6).strokeColor("#7d878c").stroke(); doc.font("Helvetica-Bold").fontSize(8.5).fillColor(MUT).text(k, xx + 13, ry + 1, { width: 85 }); doc.font("Helvetica").fontSize(8.8).fillColor(INK).text(String(v), xx + 98, ry + 1, { width: 155, height: 11, ellipsis: true }); });
    yy += Math.ceil(spec.length / 2) * 16 + 10;
    if (it.type === "window") {
      const units = P.glassUnits(it);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("Glass and hardware per pane", 40, yy); yy += 15;
      [["Pane", 50], ["Opener", 110], ["Glass", 205], ["Approx. glass size", 105], ["Handle / hinge", 45]].reduce((x, [t, w]) => { doc.rect(x, yy, w, 14).fill("#e9edef"); doc.font("Helvetica-Bold").fontSize(7.5).fillColor(INK).text(t, x + 3, yy + 3, { width: w - 6 }); return x + w; }, 40); yy += 14;
      it.openers.forEach((op, k) => {
        const hw = (it.hw && it.hw[k]) || (op === "fixed" ? "" : op === "th" ? "Handle" : "Handle, egress/EC");
        [[50, String(k + 1)], [110, C.OPENERS[op].label], [205, C.GLASS[it.glass].code + (it.pattern !== "clear" ? " " + C.PATTERNS[it.pattern].label : "")], [105, units[k] ? `${units[k].w} × ${units[k].h}` : ""], [45, hw ? "☐" : ""]]
          .reduce((x, [w, t]) => { doc.rect(x, yy, w, 15).lineWidth(.4).strokeColor("#c7ced2").stroke(); doc.font("Helvetica").fontSize(8).fillColor(INK).text(t, x + 3, yy + 4, { width: w - 6, height: 10, ellipsis: true }); return x + w; }, 40);
        yy += 15;
      });
      yy += 8;
    }
    const raw = (l.survey || [])[i] || {};
    const notes = [...(raw.ticks || []), raw.notes].filter(Boolean).join(". ");
    doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("Surveyor notes", 40, yy); doc.rect(40, yy + 14, 515, 54).lineWidth(.6).strokeColor("#c7ced2").stroke();
    doc.font("Helvetica").fontSize(9.5).fillColor(INK).text(notes, 46, yy + 20, { width: 503, height: 44 });
  });
  footer(doc, co);
  doc.end();
}

module.exports = { loadOrder, orderPdf, surveyPdf, FIELD_LABELS };
