/* ============================================================================
   JJ PRICE BOOK: keeps the cost prices up to date from real paperwork.
   - Direct Trade quotes and order acknowledgements (PDF): every frame on them
     (size, design, colour, price) becomes a reference price. A window that
     matches one exactly gets that price; similar designs are nudged towards
     what Direct Trade actually charged.
   - CCG glass invoices (PDF): each unit's price per m² updates the glass rates.
   - Paul's own changes in Settings (R7/R9, sash, sliding, bi-fold, glass…) and
     his own products are kept here too and applied over the catalogue.
   Uploads are read, shown for checking, and only saved when Paul says so.
   ========================================================================== */
const crypto = require("crypto");
const D = require("./db");
const C = require("./catalog");
const db = D.db;

db.exec(`CREATE TABLE IF NOT EXISTS price_refs (id INTEGER PRIMARY KEY, source TEXT, ref TEXT, sig TEXT, model TEXT, system TEXT, w INTEGER, h INTEGER, price REAL, label TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS glass_refs (id INTEGER PRIMARY KEY, source TEXT, code TEXT, pattern TEXT, qty INTEGER, w INTEGER, h INTEGER, area REAL, price REAL, rate REAL, created_at TEXT);
CREATE TABLE IF NOT EXISTS jj_kv (k TEXT PRIMARY KEY, v TEXT);`);
const kvGet = (k, d) => { const r = db.prepare("SELECT v FROM jj_kv WHERE k = ?").get(k); try { return r ? JSON.parse(r.v) : d; } catch { return d; } };
const kvSet = (k, v) => db.prepare("INSERT INTO jj_kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").run(k, JSON.stringify(v));
const nowISO = () => new Date().toISOString();
const r2 = n => Math.round(n * 100) / 100;
const median = a => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

/* ---------- Paul's own prices (Settings → Products & prices) ---------- */
const BASE = JSON.parse(JSON.stringify({ SYSTEMS: C.SYSTEMS, GLASS: C.GLASS, PRODUCTS: C.PRODUCTS, BIFOLD_RANGES: C.BIFOLD_RANGES, PATTERNS: C.PATTERNS, COLOUR_UPLIFT: C.DOOR_COLOUR_UPLIFT }));
/** Every number Paul can change, with where it lives. */
function editable() {
  const rows = [];
  Object.entries(BASE.SYSTEMS).forEach(([k, v]) => k !== "rustique" && rows.push({ key: `SYSTEMS.${k}.mult`, group: "Window systems", label: `${v.short}: price compared with Rustique (1 = same, 1.8 = 80% dearer)`, unit: "×", base: v.mult, demo: !!v.demo }));
  Object.entries(BASE.GLASS).forEach(([k, v]) => rows.push({ key: `GLASS.${k}.perM2`, group: "Glass (CCG, per m²)", label: v.label, unit: "£/m²", base: v.perM2, demo: !!v.demo }));
  rows.push({ key: "PATTERNS.obscure.perM2", group: "Glass (CCG, per m²)", label: "Obscure glass extra", unit: "£/m²", base: BASE.PATTERNS.obscure.perM2 });
  rows.push({ key: "PRODUCTS.sash.base", group: "Sliding sash", label: "Sliding sash: fixed part", unit: "£", base: BASE.PRODUCTS.sash.base, demo: true });
  rows.push({ key: "PRODUCTS.sash.perM2", group: "Sliding sash", label: "Sliding sash: per m²", unit: "£/m²", base: BASE.PRODUCTS.sash.perM2, demo: true });
  rows.push({ key: "PRODUCTS.french.base", group: "Doors (Direct Trade, white)", label: "French doors: fixed part", unit: "£", base: BASE.PRODUCTS.french.base });
  rows.push({ key: "PRODUCTS.french.perM", group: "Doors (Direct Trade, white)", label: "French doors: per metre of frame", unit: "£/m", base: BASE.PRODUCTS.french.perM });
  rows.push({ key: "PRODUCTS.backdoor.base", group: "Doors (Direct Trade, white)", label: "Back door: fixed part", unit: "£", base: BASE.PRODUCTS.backdoor.base });
  rows.push({ key: "PRODUCTS.sliding.base", group: "Sliding patio doors", label: "Sliding doors: fixed part", unit: "£", base: BASE.PRODUCTS.sliding.base, demo: true });
  rows.push({ key: "PRODUCTS.sliding.perPanel", group: "Sliding patio doors", label: "Sliding doors: per panel", unit: "£", base: BASE.PRODUCTS.sliding.perPanel, demo: true });
  Object.entries(BASE.BIFOLD_RANGES).forEach(([k, v]) => rows.push({ key: `BIFOLD_RANGES.${k}.perSash`, group: "Bi-folds (per sash, before glass)", label: v.label, unit: "£", base: v.perSash }));
  rows.push({ key: "COLOUR_UPLIFT.out", group: "Doors (Direct Trade, white)", label: "Doors: colour outside, white inside", unit: "×", base: BASE.COLOUR_UPLIFT.out });
  rows.push({ key: "COLOUR_UPLIFT.both", group: "Doors (Direct Trade, white)", label: "Doors: colour in and out", unit: "×", base: BASE.COLOUR_UPLIFT.both });
  const ov = kvGet("overrides", {});
  return rows.map(r => ({ ...r, value: ov[r.key] != null ? ov[r.key] : r.base, changed: ov[r.key] != null, demo: r.demo && ov[r.key] == null }));
}
function target(key) {
  const [grp, a, b] = key.split(".");
  const obj = { SYSTEMS: C.SYSTEMS, GLASS: C.GLASS, PRODUCTS: C.PRODUCTS, BIFOLD_RANGES: C.BIFOLD_RANGES, PATTERNS: C.PATTERNS, COLOUR_UPLIFT: C.DOOR_COLOUR_UPLIFT }[grp];
  if (!obj) return null;
  if (b === undefined) return { o: obj, f: a };
  return obj[a] ? { o: obj[a], f: b, parent: obj[a] } : null;
}
function applyOverrides() {
  const ov = kvGet("overrides", {});
  // reset to the catalogue values first, then apply Paul's
  editable().forEach(r => { const t = target(r.key); if (!t) return; t.o[t.f] = r.base; if (t.parent && "demo" in BASE_DEMO(r.key)) t.parent.demo = BASE_DEMO(r.key).demo; });
  Object.entries(ov).forEach(([k, v]) => { const t = target(k); if (t && typeof v === "number" && isFinite(v) && v >= 0) { t.o[t.f] = v; if (t.parent && "demo" in t.parent) t.parent.demo = false; } });
  // the pattern extra is the same for every obscure pattern
  Object.values(C.PATTERNS).forEach(p => { if (p !== C.PATTERNS.clear) p.perM2 = C.PATTERNS.obscure.perM2; });
}
function BASE_DEMO(key) { const [grp, a] = key.split("."); const o = BASE[grp] && BASE[grp][a]; return o && typeof o === "object" ? { demo: !!o.demo } : {}; }
function setOverrides(map) {
  const ov = kvGet("overrides", {}), keys = new Set(editable().map(r => r.key));
  Object.entries(map || {}).forEach(([k, v]) => {
    if (!keys.has(k)) return;
    if (v === null || v === "") delete ov[k]; else { const n = Math.round(+v * 1000) / 1000; if (isFinite(n) && n >= 0 && n < 100000) ov[k] = n; }
  });
  kvSet("overrides", ov); applyOverrides(); return editable();
}

/* ---------- Paul's own products (anything not in the catalogue yet) ---------- */
function customProducts() { return kvGet("custom_products", []); }
function customProduct(key) { return customProducts().find(p => p.key === key) || null; }
function saveCustomProduct(b) {
  const label = String(b.label || "").trim().slice(0, 80); if (!label) throw new Error("Give the product a name");
  const rule = ["each", "m2", "perM"].includes(b.rule) ? b.rule : "each";
  const cost = Math.round((+b.cost || 0) * 100) / 100; if (!(cost > 0)) throw new Error("Put in what it costs you");
  const list = customProducts();
  const key = b.key && list.some(p => p.key === b.key) ? b.key : "cp_" + crypto.randomBytes(4).toString("hex");
  const p = { key, label, rule, cost, glass: !!b.glass, supplier: String(b.supplier || "").slice(0, 60), notes: String(b.notes || "").slice(0, 300) };
  const i = list.findIndex(x => x.key === key); if (i >= 0) list[i] = p; else list.push(p);
  kvSet("custom_products", list); return list;
}
function deleteCustomProduct(key) { kvSet("custom_products", customProducts().filter(p => p.key !== key)); return customProducts(); }

/* ---------- frame reference prices ---------- */
const P = () => require("./pricing");
const typeFactor = type => { const f = kvGet("type_factors", {}); return f[type] || 1; };
/** For one window: an exact Direct Trade price if we've had this exact frame, otherwise a factor that
    moves the formula towards what they charged for the same design. */
function frameFor(q, modelCost) {
  const refs = db.prepare("SELECT * FROM price_refs WHERE sig = ? AND model = ? AND system = ?").all(q.sig, q.model, q.system || "rustique");
  const exact = refs.filter(r => Math.abs(r.w - q.w) <= 5 && Math.abs(r.h - q.h) <= 5).sort((a, b) => b.id - a.id)[0];
  if (exact) return { exact: exact.price, factor: 1, refs: refs.length };
  if (!refs.length) return { factor: 1, refs: 0 };
  const ratios = refs.map(r => r.price / modelFor(r)).filter(x => isFinite(x) && x > 0.3 && x < 3);
  const f = median(ratios);
  // blend towards 1 when there are only a few references
  const weight = Math.min(1, ratios.length / 3);
  return { factor: f ? Math.round((1 + (f - 1) * weight) * 1000) / 1000 : 1, refs: refs.length };
}
function modelFor(r) {
  const [n, s, t, tt] = r.sig.match(/\d+/g).map(Number);
  const it = { w: r.w, h: r.h, openers: [...Array(s).fill("shl"), ...Array(t).fill("th"), ...Array(tt).fill("tt"), ...Array(Math.max(0, n - s - t - tt)).fill("fixed")], panes: Array.from({ length: n }, () => [0, 0, 1, 1]), colour: modelColour(r.model) };
  return P().windowFrameModelCost(it, it.colour);
}
const modelColour = m => Object.keys(C.COLOURS).find(k => C.COLOURS[k].model === m) || "white";
function addRef(r) {
  return db.prepare("INSERT INTO price_refs (source, ref, sig, model, system, w, h, price, label, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(r.source || "", r.ref || "", r.sig, r.model, r.system || "rustique", r.w, r.h, r.price, r.label || "", nowISO());
}
function listRefs() { return db.prepare("SELECT * FROM price_refs ORDER BY id DESC LIMIT 400").all(); }
function deleteRef(id) { db.prepare("DELETE FROM price_refs WHERE id = ?").run(+id); }

/* The 20 sample windows on Direct Trade quote Q645561 (26 Nov 2026), in all 5 colours. */
const SAMPLES = [
  [600, 1200, "1p-0s-0t-0tt"], [900, 1800, "1p-0s-0t-0tt"], [900, 2100, "1p-0s-0t-0tt"], [600, 1050, "2p-0s-1t-0tt"], [900, 1050, "2p-0s-1t-0tt"], [1200, 1050, "2p-0s-1t-0tt"], [1200, 1800, "2p-0s-1t-0tt"],
  [1200, 1200, "2p-1s-0t-0tt"], [1800, 1200, "2p-1s-0t-0tt"], [1800, 1200, "3p-2s-0t-0tt"], [1200, 1500, "2p-1s-0t-0tt"], [1800, 1500, "3p-2s-0t-0tt"], [1200, 1200, "3p-1s-1t-0tt"], [1800, 1200, "5p-2s-2t-0tt"],
  [1800, 1200, "5p-0s-2t-0tt"], [1200, 1200, "2p-2s-0t-0tt"], [1800, 1400, "4p-0s-2t-0tt"], [2450, 1200, "3p-2s-0t-0tt"], [2050, 1200, "4p-2s-1t-0tt"],
];
const SAMPLE_PRICES = {
  white: [39.43, 54.26, 70.01, 102.25, 121.29, 138.59, 149.23, 150.32, 173.15, 271.40, 173.73, 313.96, 213.84, 381.70, 239.59, 251.92, 234.10, 288.25, 342.74],
  grey_white: [55.30, 79.59, 85.65, 112.15, 135.42, 152.50, 167.64, 176.75, 194.48, 294.89, 191.46, 318.25, 232.25, 395.61, 258.11, 250.39, 242.48, 314.09, 359.57],
  whitegrain: [59.90, 82.66, 97.76, 116.62, 140.02, 162.19, 178.35, 177.42, 204.75, 302.55, 202.33, 345.88, 233.05, 403.17, 273.07, 269.56, 261.93, 326.23, 368.47],
  agate_whitegrain: [57.70, 79.42, 94.20, 114.54, 137.17, 158.47, 173.89, 173.41, 199.82, 296.75, 197.57, 338.92, 229.04, 395.65, 267.73, 265.28, 256.66, 319.41, 360.89],
  golden_oak: [57.43, 82.88, 89.32, 125.09, 149.16, 167.01, 183.11, 191.52, 209.98, 322.25, 207.01, 346.79, 258.08, 423.61, 285.59, 280.59, 269.51, 342.22, 388.05],
};
function seedSamples() {
  if (kvGet("samples_seeded", false)) return;
  Object.entries(SAMPLE_PRICES).forEach(([model, prices]) => SAMPLES.forEach(([w, h, sig], i) => addRef({ source: "Direct Trade quote", ref: "Q645561", sig, model, w, h, price: prices[i], label: `Sample window ${i + 1}` })));
  kvSet("samples_seeded", true);
}

/* ---------- reading uploaded PDFs ---------- */
let pdfParse = null;
async function pdfText(buf) {
  pdfParse = pdfParse || require("pdf-parse/lib/pdf-parse.js");
  const d = await pdfParse(buf);
  return d.text || "";
}
const MODEL_FROM = (ext, int) => {
  const e = String(ext || "").toLowerCase(), i = String(int || "").toLowerCase();
  const white = s => /^white\b/.test(s) && !/grain|woodgrain/.test(s);
  if (white(e) && white(i)) return "white";
  if (/white/.test(e) && /grain/.test(e) && /grain/.test(i)) return "whitegrain";
  if (/agate/.test(e)) return "agate_whitegrain";
  if (white(i) || /white/.test(i)) return "grey_white";
  return "golden_oak";
};
/** Split a run of digits like "4861056" into a glass width and height that fit inside the frame. */
function splitWH(digits, fw, fh) {
  const out = [];
  for (let k = 2; k < digits.length - 1; k++) { const w = +digits.slice(0, k), h = +digits.slice(k); if (w >= 80 && h >= 80 && w <= fw && h <= fh && digits[k] !== "0") out.push({ w, h }); }
  return out[0] || null;
}
/** Direct Trade quote or order acknowledgement → frames. */
function parseDirectTrade(text) {
  const ref = (/Quote No\s*(Q\d+)/.exec(text) || /Job No\s*(\w+)/.exec(text) || [])[1] || "";
  const kind = /Order Acknowledgement/i.test(text) ? "Direct Trade order" : "Direct Trade quote";
  // each item's text ends with "Viewed Outside" (vents and extras come before its frame specification)
  const blocks = text.split(/Viewed (?:Outside|Inside)/).slice(0, -1);
  const items = [];
  for (const b of blocks) {
    const size = /Overall Size:\s*(\d+)\s*x\s*(\d+)/.exec(b); const prices = [...b.matchAll(/£([\d,]+\.\d\d)/g)];
    if (!size || !prices.length || !/Frame Specification/.test(b)) continue;
    const price = prices[prices.length - 1];
    const w = +size[1], h = +size[2];
    const prod = (/(RUSTIQUE[^\n]*?)(?:\s+-|\n)/.exec(b) || [])[1] || "";
    const ext = (/EXT:\s*([^\n]+)/.exec(b) || [])[1] || "", int = (/INT:\s*([^\n]+)/.exec(b) || [])[1] || "";
    const loc = (/Location:\s*(.+?)(?=\s*(?:Colour:|EXT:|\n|$))/.exec(b) || [])[1] || "";
    const qty = +((/(\d+)Qty:/.exec(b) || [])[1] || 1);
    const glass = []; let glazed = false;
    const gd = b.slice(b.indexOf("Glazing Details"));
    if (gd && !/Unglazed/i.test(gd) && /@/.test(gd)) glazed = true;
    for (const m of gd.matchAll(/@\s+(\d+)(?:\s+(\d+))?x(\d+)/g)) {
      const wh = m[2] ? { w: +m[1], h: +m[2] } : splitWH(m[1], w, h);
      if (wh) for (let k = 0; k < +m[3]; k++) glass.push(wh);
    }
    const vents = [...b.matchAll(/(\d+)[ \t]*X[ \t]*\d{4}[^\n]*Vent External/g)].reduce((s, m) => s + +m[1], 0) + [...b.matchAll(/Vent External[^\n]*?(\d)[ \t]+X/g)].reduce((s, m) => s + +m[1], 0);
    let type = "window";
    if (/TILT\/TURN/i.test(prod)) type = "tt"; else if (/Open OUT F/i.test(prod)) type = "french"; else if (/Open IN Door|Door/i.test(prod)) type = "backdoor";
    const n = Math.max(1, glass.length);
    let sig;
    if (type === "tt") sig = `${n}p-0s-0t-${Math.min(1, n)}tt`;
    else { const ops = Math.min(n, vents); const top = Math.min(ops, glass.filter(g => g.h <= 300).length); sig = `${n}p-${ops - top}s-${top}t-0tt`; }
    items.push({ type, w, h, qty, price: Math.round(+price[1].replace(/,/g, "") / Math.max(1, qty) * 100) / 100, glazed, sig, model: MODEL_FROM(ext, int), colour: `${ext.trim()} / ${int.trim()}`, location: loc.replace(/\s+/g, " ").trim(), product: prod.trim(), ref, source: kind });
  }
  return { kind, ref, items };
}
/** CCG glass invoice → glass units with their price per m². */
function parseCCG(text) {
  const lines = text.split(/\n/), items = [];
  const inv = (/INVOICE\s*\n\s*(\d+)/.exec(text) || [])[1] || "";
  lines.forEach((ln, i) => {
    const m = /^(\d{1,2}(?:\.\d)?T?-\d{1,2}[a-z]*-\d{1,2}(?:\.\d)?T?(?:-\d{1,2}[a-z]*-\d{1,2}(?:\.\d)?T?)?)\s+([\d.]+)\s+\d+\S*\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+[\d.]+\s*$/.exec(ln.trim());
    if (!m) return;
    const [, code, area, qty, w, h, price] = m; const desc = (lines[i + 1] || "") + " " + (lines[i - 1] || "");
    const pattern = /Minster|Stippolyte|Satin|Taffeta|Obscure|Opal|Cotswold|Contora|Mayflower|Digital|Charcoal|Everglade|Florielle|Pelerine|Autumn|Oak|Sycamore/i.exec(desc);
    const special = /Lead|Bevel|Design|Edgetech|Georgian|Bar|NOTCHED|Shaped|Sandblast/i.test(desc);
    const a = +area, q = +qty, p = +price;
    if (a > 0 && q > 0 && p > 0) items.push({ code: code.replace(/bk|s$/g, "").replace(/(\d)(bk|s)-/, "$1-"), rawCode: code, area: a, qty: q, w: +w, h: +h, price: p, rate: r2(p / (q * a)), pattern: pattern ? pattern[0] : "", special, ref: inv });
  });
  return { kind: "CCG glass invoice", ref: inv, items };
}
const GLASS_BY_CODE = () => Object.fromEntries(Object.entries(C.GLASS).map(([k, g]) => [g.code.replace(/bk|s(?=-)/g, ""), k]));
const normCode = c => c.replace(/(\d)(bk|s)(?=-)/g, "$1").replace(/-(\d{2})bk-/, "-$1-");

/** Read an upload (PDF as base64) and return what we found, ready for Paul to check. */
async function readUpload(b64, filename) {
  const buf = Buffer.from(String(b64 || "").replace(/^data:[^,]*,/, ""), "base64");
  if (buf.length < 100) throw new Error("That file looks empty");
  if (buf.slice(0, 4).toString() !== "%PDF") throw new Error("Upload the PDF Direct Trade or CCG sent you");
  const text = await pdfText(buf);
  let res;
  if (/Direct Trade/i.test(text) && /Overall Size/i.test(text)) res = parseDirectTrade(text);
  else if (/CCG|Lancashire Double Glazing|Make-up/i.test(text)) res = parseCCG(text);
  else throw new Error("I couldn't tell what this is. It needs to be a Direct Trade quote / order acknowledgement or a CCG glass invoice.");
  if (!res.items.length) throw new Error("I couldn't read any prices off that PDF.");
  const id = crypto.randomBytes(6).toString("hex");
  const draft = { id, filename: String(filename || "").slice(0, 120), ...res, at: nowISO() };
  if (res.kind === "CCG glass invoice") {
    const map = GLASS_BY_CODE();
    draft.items = draft.items.map(x => { const key = map[normCode(x.code)]; const g = key && C.GLASS[key]; return { ...x, glassKey: key || null, current: g ? g.perM2 : null, use: !!key && !x.special && !x.pattern }; });
  } else {
    draft.items = draft.items.map(x => {
      let now = null;
      if (x.type === "window" || x.type === "tt") { now = modelFor({ ...x }); }
      return { ...x, formula: now ? r2(now) : null, use: !x.glazed && (x.type === "window" || x.type === "tt" || x.type === "french" || x.type === "backdoor") };
    });
  }
  drafts.set(id, draft); setTimeout(() => drafts.delete(id), 6 * 3600e3).unref();
  return draft;
}
const drafts = new Map();
/** Save the checked lines. items: [{i, use, sig?}] */
function confirmUpload(id, picks) {
  const d = drafts.get(id); if (!d) throw new Error("That upload has expired. Upload it again.");
  const by = new Map((picks || []).map(p => [+p.i, p]));
  let frames = 0, glass = 0, doors = [];
  d.items.forEach((x, i) => {
    const p = by.get(i) || { use: x.use };
    if (!p.use) return;
    if (d.kind === "CCG glass invoice") {
      if (!x.glassKey) return;
      db.prepare("INSERT INTO glass_refs (source, code, pattern, qty, w, h, area, price, rate, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)").run(`CCG ${d.ref}`, x.glassKey, x.pattern || "", x.qty, x.w, x.h, x.area, x.price, x.rate, nowISO());
      glass++;
    } else if (x.type === "window" || x.type === "tt") {
      addRef({ source: d.kind, ref: d.ref, sig: p.sig && /^\d+p-\d+s-\d+t-\d+tt$/.test(p.sig) ? p.sig : x.sig, model: x.model, w: x.w, h: x.h, price: x.price, label: x.location });
      frames++;
    } else doors.push(x);
  });
  // glass: the latest rates win (median of the last 10 plain units of each type)
  if (glass) {
    const ov = kvGet("overrides", {});
    Object.keys(C.GLASS).forEach(k => {
      const rates = db.prepare("SELECT rate FROM glass_refs WHERE code = ? AND pattern = '' ORDER BY id DESC LIMIT 10").all(k).map(r => r.rate);
      if (rates.length) ov[`GLASS.${k}.perM2`] = r2(median(rates));
    });
    kvSet("overrides", ov); applyOverrides();
  }
  // doors: nudge French / back door prices towards what Direct Trade charged
  if (doors.length) {
    const tf = kvGet("type_factors", {}); const PR = P();
    ["french", "backdoor"].forEach(t => {
      const ds = doors.filter(x => x.type === t); if (!ds.length) return;
      const ratios = ds.map(x => { const grp = x.model === "white" ? "white" : x.model === "golden_oak" ? "both" : "out"; const ck = Object.keys(C.COLOURS).find(k => C.COLOURS[k].group === grp); const it = PR.normalise({ type: t, w: x.w, h: x.h, colour: ck }); const f = PR.priceItem(it, { noExtras: true }).parts.find(p => p.frame); return x.price / (f.v / (tf[t] || 1)); });
      tf[t] = r2(median(ratios));
    });
    kvSet("type_factors", tf);
  }
  drafts.delete(id);
  const parts = [frames && `${frames} frame price${frames > 1 ? "s" : ""}`, glass && `${glass} glass line${glass > 1 ? "s" : ""}`, doors.length && `${doors.length} door${doors.length > 1 ? "s" : ""}`].filter(Boolean);
  return { frames, glass, doors: doors.length, message: parts.length ? `Updated from ${parts.join(", ")}` : "Nothing was ticked" };
}

function summary() {
  return {
    refs: db.prepare("SELECT COUNT(*) AS n FROM price_refs").get().n,
    uploads: db.prepare("SELECT source, ref, COUNT(*) AS n, MAX(created_at) AS at FROM price_refs WHERE ref != 'Q645561' GROUP BY source, ref ORDER BY at DESC LIMIT 20").all(),
    glass: db.prepare("SELECT source, COUNT(*) AS n, MAX(created_at) AS at FROM glass_refs GROUP BY source ORDER BY at DESC LIMIT 20").all(),
    typeFactors: kvGet("type_factors", {}),
  };
}

seedSamples();
applyOverrides();

module.exports = { frameFor, typeFactor, customProducts, customProduct, saveCustomProduct, deleteCustomProduct, editable, setOverrides, applyOverrides, readUpload, confirmUpload, listRefs, deleteRef, summary, parseDirectTrade, parseCCG, kvGet, kvSet };
