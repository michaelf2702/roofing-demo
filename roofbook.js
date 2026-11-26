/* ============================================================================
   ROOFING PRICE LIST + MEASURING
   - The firm's own price list: the trade.js demo list, with any prices the
     firm has changed, plus lines they've added themselves.
   - Measuring: roof plan length x depth + pitch + style -> slope area, ridge,
     hips, verges, eaves. Used to fill in quantities automatically.
   ========================================================================== */
const D = require("./db");
const T = require("./trade");
const db = D.db;
db.exec(`CREATE TABLE IF NOT EXISTS roof_prices (key TEXT PRIMARY KEY, data TEXT, updated_at TEXT)`);

const r2 = n => Math.round((+n || 0) * 100) / 100;
const r1 = n => Math.round((+n || 0) * 10) / 10;
const BASE = Object.fromEntries(T.priceList.map(([key, section, label, unit, cost, rate, material]) => [key, { key, section, label, unit, cost, rate, material, demo: true }]));

/** The live price list (demo defaults + the firm's changes + their own lines). */
function list() {
  const rows = db.prepare("SELECT key, data FROM roof_prices").all();
  const out = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, { ...v }]));
  for (const r of rows) {
    let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (d.deleted) { delete out[r.key]; continue; }
    out[r.key] = { ...(out[r.key] || { key: r.key, demo: false }), ...d, key: r.key, demo: false, own: !BASE[r.key] };
  }
  return out;
}
const SECTION_KEYS = T.sections.map(s => s[0]);
function saveLine(b) {
  const label = String(b.label || "").trim().slice(0, 120); if (!label) throw new Error("Give the line a name");
  const unit = T.units[b.unit] ? b.unit : "each", section = SECTION_KEYS.includes(b.section) ? b.section : "extra";
  const cost = r2(b.cost), rate = r2(b.rate);
  if (!(rate >= 0) || !(cost >= 0)) throw new Error("Check the prices");
  const key = /^[a-z0-9_]{2,40}$/.test(b.key || "") ? b.key : "own_" + label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 28) + "_" + Date.now().toString(36).slice(-4);
  db.prepare("INSERT INTO roof_prices (key, data, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
    .run(key, JSON.stringify({ section, label, unit, cost, rate, material: !!b.material }), new Date().toISOString());
  return list()[key];
}
function setPrices(values) {
  const now = new Date().toISOString(), cur = list();
  for (const [k, v] of Object.entries(values || {})) {
    if (!cur[k]) continue;
    const row = db.prepare("SELECT data FROM roof_prices WHERE key = ?").get(k);
    const d = row ? JSON.parse(row.data) : {};
    if (v.cost != null && v.cost !== "") d.cost = r2(v.cost); if (v.rate != null && v.rate !== "") d.rate = r2(v.rate);
    db.prepare("INSERT INTO roof_prices (key, data, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").run(k, JSON.stringify(d), now);
  }
  return list();
}
function removeLine(key) {
  if (BASE[key]) db.prepare("INSERT INTO roof_prices (key, data, updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").run(key, JSON.stringify({ deleted: true }), new Date().toISOString());
  else db.prepare("DELETE FROM roof_prices WHERE key = ?").run(key);
}
function resetLine(key) { if (BASE[key]) db.prepare("DELETE FROM roof_prices WHERE key = ?").run(key); }

/** Roof measurements from the plan size. Lengths in metres, pitch in degrees. */
function measure(m) {
  const style = ["gable", "hip", "leanto", "flat"].includes(m && m.style) ? m.style : "gable";
  const L = Math.max(0, +m.length || 0), W = Math.max(0, +m.depth || 0), pitch = style === "flat" ? 0 : Math.min(70, Math.max(5, +m.pitch || 35));
  const c = Math.cos(pitch * Math.PI / 180);
  const out = { style, length: L, depth: W, pitch, area: 0, ridge: 0, hip: 0, verge: 0, eaves: 0, abutment: 0, perimeter: r1(2 * (L + W)) };
  if (style === "flat") { out.area = r1(L * W); out.eaves = r1(L); out.verge = r1(2 * W); out.trims = r1(L + 2 * W); return out; }
  if (style === "leanto") { const raft = W / c; out.area = r1(L * raft); out.verge = r1(2 * raft); out.eaves = r1(L); out.abutment = r1(L); return out; }
  const raft = (W / 2) / c;
  if (style === "gable") { out.area = r1(L * W / c); out.ridge = r1(L); out.verge = r1(4 * raft); out.eaves = r1(2 * L); return out; }
  /* hip: same slope area as gable for an equal-pitch hipped roof */
  const hipLen = Math.sqrt(raft * raft + (W / 2) * (W / 2));
  out.area = r1(L * W / c); out.ridge = r1(Math.max(L - W, 0)); out.hip = r1(4 * hipLen); out.eaves = r1(2 * (L + W)); out.verge = 0;
  return out;
}
/** A sensible starting quantity for a line from the measurements. */
function qtyFor(key, unit, me, kind) {
  const waste = 1.1;
  if (!me || !me.area) return 1;
  if (kind === "roofline") { if (unit === "m") return r1(me.eaves || me.length); if (key === "downpipe") return 2; return 1; }
  if (unit === "m2") return r1(me.area * (/felt|battens|tiles|slate/.test(key) ? waste : 1));
  if (key === "dry_ridge") return r1(me.ridge);
  if (key === "dry_hip") return r1(me.hip);
  if (key === "dry_verge") return r1(me.verge);
  if (key === "eaves_vent") return r1(me.eaves);
  if (key === "flat_trims") return r1(me.trims || me.perimeter);
  if (key === "lead_flashing") return r1(me.abutment || 4);
  if (key === "scaffold_house") return me.style === "hip" ? 2 : 2;
  if (unit === "m") return r1(me.eaves || me.length);
  return 1;
}
module.exports = { list, saveLine, setPrices, removeLine, resetLine, measure, qtyFor, BASE };
