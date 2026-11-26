/* ============================================================================
   PRICING ENGINE (JJ Windows). Works out what each item COSTS JJ:
     frame (Direct Trade, unglazed) + glass (CCG per m²) = one glazed cost.
   Fixed rules, same answer every time. The customer price is set by JJ on
   top of this (Customer quote). Never says "unglazed" anywhere.
   ========================================================================== */
const C = require("./catalog");

const CFG = Object.fromEntries(C.WINDOW_CONFIGS.map(c => [c.id, c]));
const r2 = n => Math.round(n * 100) / 100;
const gbp = n => "£" + Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
let PB = null; const book = () => (PB = PB || require("./jjprices")); // price book (learned from uploaded supplier paperwork)

/* ---------- shapes ---------- */
/** The panes of a window: its own drawn layout, or the standard design's. */
function panesOf(it) {
  if (Array.isArray(it.panes) && it.panes.length) return it.panes;
  return (CFG[it.config] || CFG["1"]).panes;
}
const isOpener = o => o && o !== "fixed";
function counts(it) {
  const ops = it.openers || [];
  return { n: panesOf(it).length, side: ops.filter(o => o === "shl" || o === "shr").length, top: ops.filter(o => o === "th").length, tt: ops.filter(o => o === "tt").length };
}
const signature = it => { const c = counts(it); return `${c.n}p-${c.side}s-${c.top}t-${c.tt}tt`; };

function bifoldPanels(it) {
  const p = +it.panels;
  if (p >= 2 && p <= 8) return p;
  return Math.max(2, Math.ceil((+it.w || 0) / C.PRODUCTS.bifold.panelWidth));
}
function slidingPanels(it) { const p = +it.panels; return p >= 2 && p <= 4 ? p : 2; }

/* kept for the supplier-side price list tools (not used by JJ) */
function gridFor(it) {
  const G = C.GRIDS || {};
  if (it.type === "window") return G[`window:${it.config}`] || G.window || null;
  if (it.type === "french" || it.type === "bifold") return G[it.type] || null;
  return null;
}
function gridCell(g, w, h) {
  const ci = g.widths.findIndex(x => w <= x), ri = g.heights.findIndex(x => h <= x);
  if (ci < 0 || ri < 0) return null;
  const v = g.prices[ri] && g.prices[ri][ci];
  return typeof v === "number" && v > 0 ? { price: v, w: g.widths[ci], h: g.heights[ri] } : null;
}

/** Returns a list of problems with an item (empty = OK). */
const RB = () => require("./roofbook");
/** A roofing item: one area of work (e.g. "Main roof") made of price-list lines. */
function roofItem(it) {
  const T = require("./trade"), book = RB().list();
  const x = { type: "roof", qty: 1, location: String(it.location || "").slice(0, 80), job: T.jobs[it.job] ? it.job : "custom", notes: String(it.notes || "").slice(0, 600) };
  const m = it.measure || {}; x.measure = RB().measure(m);
  x.lines = (Array.isArray(it.lines) ? it.lines : []).slice(0, 60).map(l => {
    const b = book[l.key] || {};
    return { key: String(l.key || "").slice(0, 60), section: l.section || b.section || "extra", label: String(l.label || b.label || "Item").slice(0, 160), unit: T.units[l.unit] ? l.unit : (b.unit || "each"),
      qty: Math.max(0, Math.round((+l.qty || 0) * 100) / 100), cost: l.cost != null && l.cost !== "" ? +l.cost : +(b.cost || 0), rate: l.rate != null && l.rate !== "" ? +l.rate : +(b.rate || 0), material: l.material != null ? !!l.material : !!b.material };
  }).filter(l => l.qty > 0);
  return x;
}
function validateItem(it) {
  const errs = [];
  if (it.type === "roof") { const x = roofItem(it); if (!x.lines.length) errs.push("Add at least one line with a quantity"); return errs; }
  if (it.type === "custom") {
    const cp = book().customProduct(it.product);
    if (!cp) return ["Unknown product"];
    if (!(+it.qty >= 1)) errs.push("Quantity must be at least 1");
    if (cp.rule !== "each" && !(+it.w > 0 && +it.h > 0)) errs.push("Add the width and height");
    return errs;
  }
  const P = C.PRODUCTS[it.type];
  if (!P) return ["Unknown product type"];
  const w = +it.w, h = +it.h;
  if (!(w >= P.minW && w <= P.maxW)) errs.push(`Width must be ${P.minW}–${P.maxW} mm for ${P.label.toLowerCase()}`);
  if (!(h >= P.minH && h <= P.maxH)) errs.push(`Height must be ${P.minH}–${P.maxH} mm for ${P.label.toLowerCase()}`);
  if (!(+it.qty >= 1)) errs.push("Quantity must be at least 1");
  if (it.type === "window") {
    if (!Array.isArray(it.panes) && !CFG[it.config]) errs.push("Choose a window design");
    if (!C.COLOURS[it.colour]) errs.push("Unknown colour");
  }
  if (it.type === "composite") {
    if (!C.DOOR_STYLES[it.style]) errs.push("Unknown door style");
    if (!C.DOOR_COLOURS[it.doorColour]) errs.push("Unknown door colour");
  }
  if (["french", "bifold", "sash", "sliding", "backdoor"].includes(it.type) && !C.COLOURS[it.colour]) errs.push("Unknown colour");
  if (it.type !== "composite" && it.glass && !C.GLASS[it.glass]) errs.push("Unknown glass");
  return errs;
}

/** Fill in defaults (Paul's standard spec) so older/partial items always price. */
function normalise(it) {
  if (it.type === "roof") return roofItem(it);
  const P = C.PRODUCTS[it.type] || {};
  const x = { qty: 1, location: "", pattern: "clear", ...it };
  x.w = +x.w; x.h = +x.h; x.qty = Math.max(1, Math.round(+x.qty || 1));
  if (x.type !== "composite" && x.type !== "custom") {
    if (!C.GLASS[x.glass]) x.glass = P.glass || C.STANDARD_SPEC.glass;
    if (!C.PATTERNS[x.pattern]) x.pattern = x.pattern === "obscure" ? "obscure" : "clear";
    x.colour = C.COLOURS[x.colour] ? x.colour : (C.STANDARD_SPEC.colour);
  }
  if (x.type === "window") {
    if (Array.isArray(x.panes) && x.panes.length) { x.config = "custom"; x.panes = x.panes.map(p => p.map(v => Math.round(+v * 10000) / 10000)); }
    else { delete x.panes; if (!CFG[x.config]) x.config = "2"; }
    const n = panesOf(x).length;
    x.openers = Array.from({ length: n }, (_, i) => (x.openers && C.OPENERS[x.openers[i]] && x.openers[i]) || "fixed");
    x.system = C.SYSTEMS[x.system] ? x.system : C.STANDARD_SPEC.system;
    x.bars = !!x.bars;
  }
  if (x.type === "bifold") { x.panels = bifoldPanels(x); x.range = C.BIFOLD_RANGES[x.range] ? x.range : "origin"; }
  if (x.type === "sliding") x.panels = slidingPanels(x);
  if (x.type === "backdoor") x.style = C.BACKDOOR_STYLES[x.style] ? x.style : "half";
  if (x.type === "composite") {
    x.style = C.DOOR_STYLES[x.style] ? x.style : "glazed";
    x.doorColour = C.DOOR_COLOURS[x.doorColour] ? x.doorColour : "anthWhite";
    x.hardware = C.HARDWARE[x.hardware] ? x.hardware : "chrome";
    x.threshold = C.DOOR_FRAME.threshold[x.threshold] ? x.threshold : "pvc";
    x.extras = Array.isArray(x.extras) ? x.extras.filter(k => C.DOOR_EXTRAS[k]) : [];
  }
  return x;
}

function itemLead(it) {
  if (it.type === "custom" || it.type === "roof") return 10;
  const P = C.PRODUCTS[it.type];
  const g = C.GLASS[it.glass];
  return (P.lead || 15) + (g && g.lead || 0);
}

/* ---------- glass ---------- */
/** Approximate glass unit sizes (mm) for each pane: the frame cell less the profile (fixed panes lose
    less than opening sashes). Matches Direct Trade's glazing sizes to within a few mm. */
function windowGlassUnits(it) {
  return panesOf(it).map((p, i) => {
    const op = isOpener(it.openers[i]);
    const w = Math.max(120, p[2] * it.w - (op ? 160 : 100)), h = Math.max(120, p[3] * it.h - (op ? 210 : 114));
    return { w: Math.round(w), h: Math.round(h) };
  });
}
function doorGlassUnits(it) {
  const P = C.PRODUCTS[it.type];
  if (it.type === "backdoor") { const g = C.BACKDOOR_STYLES[it.style].glazed; return g ? [{ w: it.w - 230, h: Math.round((it.h - 300) * g) }] : []; }
  if (it.type === "french") return [0, 1].map(() => ({ w: Math.round(it.w / 2 - 180), h: it.h - 330 }));
  if (it.type === "bifold") return Array.from({ length: it.panels }, () => ({ w: Math.round(it.w / it.panels - 190), h: it.h - 300 }));
  if (it.type === "sliding") return Array.from({ length: it.panels }, () => ({ w: Math.round(it.w / it.panels - 160), h: it.h - 260 }));
  if (it.type === "sash") return [0, 1].map(() => ({ w: it.w - 180, h: Math.round(it.h / 2 - 160) }));
  return [];
}
function glassUnits(it) { return it.type === "window" ? windowGlassUnits(it) : doorGlassUnits(it); }
/** CCG cost for the glass: per m² with a 0.3 m² minimum per unit, pattern extra, energy surcharge. */
function glassCost(it, glassKey) {
  const g = C.GLASS[glassKey || it.glass], pat = C.PATTERNS[it.pattern] || C.PATTERNS.clear;
  const units = glassUnits(it);
  let m2 = 0, charged = 0;
  units.forEach(u => { const a = (u.w * u.h) / 1e6; m2 += a; charged += Math.max(C.GLASS_RULES.minM2, a); });
  const glass = charged * g.perM2, pattern = charged * (pat.perM2 || 0), energy = m2 * (g.kgM2 || 20) * C.GLASS_RULES.energyPerKg;
  return { units: units.length, m2: r2(m2), charged: r2(charged), glass: r2(glass), pattern: r2(pattern), energy: r2(energy), total: r2(glass + pattern + energy) };
}

/* ---------- frames (Direct Trade, unglazed) ---------- */
function windowFrameModelCost(it, colourKey) {
  const col = C.COLOURS[colourKey || it.colour], m = C.FRAME_MODELS[col.model] || C.FRAME_MODELS.white;
  const c = counts(it), per = 2 * (it.w + it.h) / 1000;
  const v = m.base + m.perM * per + m.perPane * (c.n - 1) + m.perSide * (c.side + c.tt) + m.perTop * c.top + c.tt * 45;
  return Math.max(30, v);
}
function windowFrameCost(it, colourKey) {
  const ck = colourKey || it.colour, col = C.COLOURS[ck];
  const model = windowFrameModelCost(it, ck);
  const sys = C.SYSTEMS[it.system] || C.SYSTEMS.rustique;
  const fb = book().frameFor({ sig: signature(it), model: col.model, w: it.w, h: it.h, system: it.system || "rustique" }, model);
  const base = fb.exact != null ? fb.exact : model * fb.factor;
  return { cost: r2(base * sys.mult), exact: fb.exact != null, learned: fb.factor !== 1 && fb.exact == null, refs: fb.refs || 0 };
}
const groupOf = ck => (C.COLOURS[ck] || C.COLOURS.white).group;
function doorFrameCost(it, colourKey) {
  const P = C.PRODUCTS[it.type], g = groupOf(colourKey || it.colour), up = C.DOOR_COLOUR_UPLIFT[g] || 1;
  const per = 2 * (it.w + it.h) / 1000, area = it.w * it.h / 1e6;
  let v = 0;
  if (it.type === "french") v = P.base + P.perM * per;
  if (it.type === "backdoor") v = P.base + P.perM * per;
  if (it.type === "sash") v = P.base + P.perM2 * area;
  if (it.type === "sliding") v = P.base + P.perPanel * it.panels + P.perM2 * area;
  if (it.type === "bifold") return r2(C.BIFOLD_RANGES[it.range].perSash * it.panels); // aluminium: colour included
  return r2(v * up * book().typeFactor(it.type));
}

/* ---------- the item ---------- */
function priceItem(raw, opts = {}) {
  const it = normalise(raw);
  const parts = [];
  let demo = false;
  if (it.type === "roof") {
    const book = RB().list();
    const cost = r2(it.lines.reduce((s, l) => s + l.cost * l.qty, 0)), sell = r2(it.lines.reduce((s, l) => s + l.rate * l.qty, 0));
    it.lines.forEach(l => parts.push({ label: `${l.label} (${l.qty} ${require("./trade").units[l.unit]})`, v: r2(l.cost * l.qty), sell: r2(l.rate * l.qty) }));
    return { item: it, parts, unit: cost, line: cost, sell, lead: 10, extrasOver: [], demo: it.lines.some(l => (book[l.key] || {}).demo) };
  }
  if (it.type === "custom") {
    const cp = book().customProduct(it.product) || { label: "Product", rule: "each", cost: 0 };
    const area = it.w * it.h / 1e6;
    const v = cp.rule === "m2" ? cp.cost * Math.max(area, 0.3) : cp.rule === "perM" ? cp.cost * 2 * (it.w + it.h) / 1000 : cp.cost;
    parts.push({ label: cp.label, v: r2(v) });
    if (cp.glass) { const g = glassCost({ ...it, type: "window", config: "1", openers: ["fixed"], glass: it.glass || "toughLam" }); parts.push({ label: `Glass (${C.GLASS[it.glass || "toughLam"].code})`, v: g.total }); }
    const unit = r2(parts.reduce((s, x) => s + x.v, 0));
    return { item: it, parts, unit, line: r2(unit * it.qty), lead: 15, extrasOver: [], demo: !!cp.demo };
  }
  const P = C.PRODUCTS[it.type];
  if (P.demo) demo = true;
  if (it.type === "window") {
    const f = windowFrameCost(it);
    const sys = C.SYSTEMS[it.system];
    if (sys.demo) demo = true;
    parts.push({ label: `${sys.short} frame, ${C.COLOURS[it.colour].label.toLowerCase()} (${C.SUPPLIER.short})${f.exact ? " · from your last price" : ""}`, v: f.cost, frame: true });
  } else if (it.type === "composite") {
    const st = C.DOOR_STYLES[it.style], dc = C.DOOR_COLOURS[it.doorColour];
    parts.push({ label: `Palladio ${st.label.toLowerCase()} door & frame, ${dc.label}`, v: st.prices[dc.type] || st.prices.white, frame: true });
    const th = C.DOOR_FRAME.threshold[it.threshold]; if (th.add) parts.push({ label: th.label, v: th.add });
    it.extras.forEach(k => parts.push({ label: C.DOOR_EXTRAS[k].label, v: C.DOOR_EXTRAS[k].price }));
  } else {
    const label = it.type === "bifold" ? `${C.BIFOLD_RANGES[it.range].label}, ${it.panels} sashes` : it.type === "sliding" ? `${P.label}, ${it.panels} panels` : P.label;
    parts.push({ label: `${label}, ${C.COLOURS[it.colour].label.toLowerCase()}`, v: doorFrameCost(it), frame: true });
  }
  if (it.type !== "composite") {
    const g = glassCost(it);
    if (g.units) {
      if (C.GLASS[it.glass].demo) demo = true;
      parts.push({ label: `Glass: ${g.units} unit${g.units > 1 ? "s" : ""}, ${C.GLASS[it.glass].code} (${C.GLASS_SUPPLIER.short}, ${g.charged.toFixed(2)} m²)`, v: g.glass, glass: true });
      if (g.pattern) parts.push({ label: `${C.PATTERNS[it.pattern].label} glass`, v: g.pattern, glass: true });
      parts.push({ label: "Glass energy surcharge", v: g.energy, glass: true });
    }
  }
  const unit = r2(parts.reduce((s, x) => s + x.v, 0));
  const out = { item: it, parts, unit, line: r2(unit * it.qty), lead: itemLead(it), demo };
  if (!opts.noExtras) out.extrasOver = extrasOver(it, unit);
  return out;
}

/** The only extras JJ offers: triple glazing, colour outside / white inside, colour in and out.
    Each shows what it adds to this item's cost (per unit). */
function extrasOver(it, unit) {
  const ex = [];
  if (it.type === "composite" || it.type === "custom") return ex;
  const variant = patch => priceItem({ ...it, ...patch }, { noExtras: true }).unit;
  const g = C.GLASS[it.glass];
  if (!g.triple) { const t = C.GLASS_RULES.tripleFor[it.glass]; if (t) ex.push({ key: "triple", label: "Upgrade to triple glazing", add: r2(variant({ glass: t }) - unit), demo: !!C.GLASS[t].demo }); }
  if (it.type !== "bifold") {
    const grp = groupOf(it.colour);
    if (grp === "white") ex.push({ key: "colourOut", label: `Colour outside, white inside (${C.COLOURS[C.COLOUR_UPGRADE.out].label.split(" outside")[0].toLowerCase()})`, add: r2(variant({ colour: C.COLOUR_UPGRADE.out }) - unit) });
    if (grp !== "both") ex.push({ key: "colourBoth", label: `Colour in and out (${C.COLOURS[C.COLOUR_UPGRADE.both].label.split(" in and")[0].toLowerCase()})`, add: r2(variant({ colour: C.COLOUR_UPGRADE.both }) - unit) });
  }
  return ex.filter(e => e.add > 0);
}

function priceQuote(items, account) {
  const discountRate = account ? account.discount || 0 : 0;
  const lines = items.map(i => priceItem(i));
  const list = r2(lines.reduce((s, l) => s + l.line, 0));
  const sell = r2(lines.reduce((s, l) => s + (l.sell != null ? l.sell : 0), 0));
  const discount = r2(list * discountRate);
  const net = r2(list - discount);
  const delivery = 0;
  const vat = r2((net + delivery) * C.PRICING.vat);
  const total = r2(net + delivery + vat);
  const leadDays = lines.length ? Math.max(...lines.map(l => l.lead)) : 0;
  return { lines, list, sell, discountRate, discount, net, delivery, vat, total, leadDays, demo: lines.some(l => l.demo) };
}

function addWorkingDays(d, n) {
  const x = new Date(d);
  while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() % 6 !== 0) n--; }
  return x;
}
const fmtDate = d => new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** Short one-line description of an item, used by the UI, PDFs and the bot. Never says "unglazed". */
function designName(it) {
  if (it.config === "custom" || Array.isArray(it.panes)) return `${plural(panesOf(it).length, "pane")} (own design)`;
  return (CFG[it.config] || CFG["1"]).name.toLowerCase();
}
function openerText(it) {
  const ops = (it.openers || []).filter(isOpener);
  if (!ops.length) return "all fixed";
  const t = {};
  ops.forEach(o => { const k = o === "shl" || o === "shr" ? "side opener" : o === "th" ? "top opener" : "tilt & turn"; t[k] = (t[k] || 0) + 1; });
  return Object.entries(t).map(([k, n]) => plural(n, k)).join(", ");
}
function describeItem(raw) {
  const it = normalise(raw);
  if (it.type === "roof") { const T = require("./trade"), me = it.measure; return `${(T.jobs[it.job] || T.jobs.custom).label}${me && me.area ? `, ${me.area} m² roof` : ""}, ${plural(it.lines.length, "line")}`; }
  const glass = () => `${C.GLASS[it.glass].label.split(" (")[0].toLowerCase()} glass${it.pattern !== "clear" ? `, ${C.PATTERNS[it.pattern].label.toLowerCase()}` : ""}`;
  const col = () => C.COLOURS[it.colour].label;
  if (it.type === "window") return `${C.SYSTEMS[it.system].short} window, ${designName(it)}, ${it.w}×${it.h}mm, ${openerText(it)}, ${col()}, ${glass()}`;
  if (it.type === "sash") return `Sliding sash window, ${it.w}×${it.h}mm, ${col()}, ${glass()}`;
  if (it.type === "french") return `French doors, ${it.w}×${it.h}mm, ${col()}, ${glass()}`;
  if (it.type === "backdoor") return `uPVC back door, ${C.BACKDOOR_STYLES[it.style].label.toLowerCase()}, ${it.w}×${it.h}mm, ${col()}${C.BACKDOOR_STYLES[it.style].glazed ? ", " + glass() : ""}`;
  if (it.type === "bifold") return `${C.BIFOLD_RANGES[it.range].label}, ${it.panels} sashes, ${it.w}×${it.h}mm, ${col()}, ${glass()}`;
  if (it.type === "sliding") return `Sliding patio doors, ${it.panels} panels, ${it.w}×${it.h}mm, ${col()}, ${glass()}`;
  if (it.type === "composite") return `Palladio composite door, ${C.DOOR_STYLES[it.style].label}, ${it.w}×${it.h}mm, ${C.DOOR_COLOURS[it.doorColour].label}, ${C.HARDWARE[it.hardware].label} hardware`;
  if (it.type === "custom") { const cp = book().customProduct(it.product); return `${cp ? cp.label : "Product"}${it.w ? `, ${it.w}×${it.h}mm` : ""}`; }
  return "Item";
}

module.exports = { roofItem, gridFor, gridCell, priceItem, priceQuote, validateItem, normalise, describeItem, itemLead, addWorkingDays, fmtDate, gbp, plural, r2, CFG,
  panesOf, counts, signature, glassUnits, glassCost, windowFrameModelCost, openerText, designName, extrasOver };
