/* ============================================================================
   SNAP A DRAWING → QUOTE (main app, installer and supplier New quote)
   An installer photographs a hand drawing / survey sheet (or drops a PDF).
   The AI reads it using Michael's drawing rules and returns quote items in the
   app's own format, mapped onto the supplier's layouts. Anything the layouts
   can't hold exactly (uneven panes, set transom heights, bead, locking…) is
   flagged and kept in the item's notes, never silently dropped.
   ========================================================================== */
const AI = require("./ai");
const C = require("./catalog");
const P = require("./pricing");

const ids = o => Object.entries(o).map(([k, v]) => `${k} (${v.label})`).join(", ");
const SYSTEM = () => `You read window and door survey sketches, drawings, emails and order sheets for a UK uPVC trade supplier, and turn them into quote items. Reply with JSON only:
{"jobRef":"customer name / address if written, else empty","items":[ITEM,...],"note":"one short line about anything you couldn't read, or empty"}
ITEM for a casement window: {"type":"window","config":LAYOUT_ID,"openers":[OPENER per pane in the layout's pane order],"w":mm,"h":mm,"qty":1,"location":"room if written","colour":COLOUR_ID,"glass":GLASS_ID,"pattern":"clear" or "obscure","notes":"anything the catalogue can't hold","flag":"what the installer should check, or empty"}
ITEM for a composite front door: {"type":"composite","style":DOOR_STYLE_ID,"doorColour":DOOR_COLOUR_ID,"hardware":HARDWARE_ID,"w":mm,"h":mm,"qty":1,"location":"","notes":"","flag":""}
ITEM for French doors or aluminium bi-folds: {"type":"french" or "bifold","w":mm,"h":mm,"qty":1,"colour":COLOUR_ID,"glass":GLASS_ID,"location":"","notes":"","flag":""}

LAYOUTS (id: name, panes in order):
${C.WINDOW_CONFIGS.map(c => `- ${c.id}: ${c.name}${c.id.startsWith("t") ? " (top lights above, then the bottom panes; panes listed top row left to right, then bottom row left to right)" : " (panes left to right)"} = ${c.panes.length} pane${c.panes.length > 1 ? "s" : ""}`).join("\n")}
OPENERS: ${ids(C.OPENERS)}
COLOURS: ${ids(C.COLOURS)}
GLASS: ${ids(C.GLASS)}
DOOR STYLES: ${ids(C.DOOR_STYLES)}
DOOR COLOURS: ${ids(C.DOOR_COLOURS)}
HARDWARE: ${ids(C.HARDWARE)}
SIZE LIMITS (mm): window ${C.PRODUCTS.window.minW}–${C.PRODUCTS.window.maxW} wide × ${C.PRODUCTS.window.minH}–${C.PRODUCTS.window.maxH} high; composite ${C.PRODUCTS.composite.minW}–${C.PRODUCTS.composite.maxW} × ${C.PRODUCTS.composite.minH}–${C.PRODUCTS.composite.maxH}; French ${C.PRODUCTS.french.minW}–${C.PRODUCTS.french.maxW} × ${C.PRODUCTS.french.minH}–${C.PRODUCTS.french.maxH}; bi-fold ${C.PRODUCTS.bifold.minW}–${C.PRODUCTS.bifold.maxW} × ${C.PRODUCTS.bifold.minH}–${C.PRODUCTS.bifold.maxH}.

HOW TO READ HAND DRAWINGS (the fitter's own rules; follow them exactly):
- The overall WIDTH is the number written along the BOTTOM of the frame. The overall HEIGHT is the number written down the RIGHT-HAND side.
- A smaller number written along the TOP is the width of ONE pane (the pane it sits over), not the overall width. The other pane(s) take the rest. E.g. 2000 at the bottom and 600 over the right pane = panes 1400 + 600.
- "50/50", "60/40", "1/3 2/3" written on a frame is how the width is SPLIT between panes, never a size. 50/50 = two equal panes.
- Vertical lines inside the frame split it into panes. A horizontal line across a pane is a TRANSOM (top light above, opener or fixed below). Two horizontal lines = two transoms (three sections).
- Openers are drawn as a "V" (two lines meeting at a point). The POINT of the V is the HINGE side: point at the top = top hung (th); point on the left = side hung, hinged left (shl); point on the right = side hung, hinged right (shr). A pane with no V is fixed. Read every pane and every section on its own; never guess from the room.
- If a transom height isn't written, assume a 400mm top section and say so in "flag". Sections must be at least 400mm (top and bottom).
- Notes written beside or under the drawings (colour, glass, bead, locking, handles) apply to EVERY item on the page unless they're clearly for one item. "Chartwell / White" = Chartwell outside, white inside. "obs" = obscure glass (pattern "obscure"); put the named pattern (e.g. Satin) in notes.
- Put anything the catalogue can't hold (e.g. "Ovolo bead", "top spec locking", a named obscure pattern) in that item's "notes" so nothing is lost.

MAPPING TO THE LAYOUTS (the supplier's layouts have fixed proportions):
- 1 pane = "1"; 2 panes = "2"; 3 equal panes = "3"; 3 panes with a wider centre = "wc". A top light over each pane = "t1", "t2", "t3", or "twc".
- If the panes are NOT equal (e.g. 1400 + 600, or 60/40), still use the layout with that many panes, put the real pane widths in "notes" (e.g. "Panes 1400 + 600 (left wider)") and say in "flag": "Uneven panes, check with the supplier".
- If a set transom height is written (e.g. 450), put it in notes ("Transom at 450mm") and flag it. If only SOME panes have a transom, use the top-light layout, set the top lights over panes without a transom to "fixed", and explain in "flag".
- More than 3 panes across, or anything you can't map: still return the closest item and explain clearly in "flag".
- Leave flag empty when you read something clearly. Only flag what really needs checking. British English.`;

const VALID = { window: 1, composite: 1, french: 1, bifold: 1 };
const pick = (o, v, d) => (o[v] ? v : d);
const clip = (s, n) => String(s == null ? "" : s).trim().slice(0, n);

/** Turn the AI's items into clean app items. Returns { items, flags, skipped }. */
function clean(list) {
  const items = [], flags = [], skipped = [];
  (Array.isArray(list) ? list : []).slice(0, 30).forEach((r, k) => {
    if (!r || !VALID[r.type]) { skipped.push(`Item ${k + 1}: couldn't tell what it is`); return; }
    const it = { type: r.type, w: Math.round(+r.w || 0), h: Math.round(+r.h || 0), qty: Math.max(1, Math.min(50, Math.round(+r.qty || 1))), location: clip(r.location, 60) };
    if (r.type === "window") {
      it.config = C.WINDOW_CONFIGS.some(c => c.id === r.config) ? r.config : "2";
      const n = C.WINDOW_CONFIGS.find(c => c.id === it.config).panes.length;
      it.openers = Array.from({ length: n }, (_, i) => pick(C.OPENERS, (r.openers || [])[i], "fixed"));
    }
    if (r.type !== "composite") { it.colour = pick(C.COLOURS, r.colour, "white"); it.glass = pick(C.GLASS, r.glass, "standard"); it.pattern = r.pattern === "obscure" ? "obscure" : "clear"; }
    else { it.style = pick(C.DOOR_STYLES, r.style, "solid"); it.doorColour = pick(C.DOOR_COLOURS, r.doorColour, "anthracite"); it.hardware = pick(C.HARDWARE, r.hardware, "chrome"); }
    if (clip(r.notes, 300)) it.notes = clip(r.notes, 300);
    const x = P.normalise(it), errs = P.validateItem(x);
    const name = `${k + 1}. ${it.location || (r.type === "window" ? "Window" : r.type === "composite" ? "Front door" : r.type === "french" ? "French doors" : "Bi-folds")}`;
    if (errs.length) { skipped.push(`${name} (${it.w || "?"}×${it.h || "?"}mm): ${errs.join("; ")}. Add it by hand.`); return; }
    items.push(x);
    if (clip(r.flag, 300)) flags.push(`${name}: ${clip(r.flag, 300)}`);
  });
  return { items, flags, skipped };
}

async function read({ file, text }) {
  if (!AI.on()) throw new Error("The AI reader isn't switched on (no API key), so add the items by hand");
  const content = [];
  const m = /^data:([\w/+.-]+);base64,(.+)$/s.exec(String(file || ""));
  if (m) {
    if (m[1] === "application/pdf") content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: m[2] } });
    else if (/^image\/(jpeg|png|gif|webp)$/.test(m[1])) content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } });
    else throw new Error("Use a photo (JPG or PNG) or a PDF");
    if (m[2].length > 14e6) throw new Error("That file's too big. Try a smaller photo");
  }
  if (clip(text, 8000)) content.push({ type: "text", text: "Written by the installer:\n" + clip(text, 8000) });
  if (!content.length) throw new Error("Add a photo, a PDF or some text");
  content.push({ type: "text", text: "Read this and return the JSON." });
  const strong = process.env.AB_MODEL || "claude-sonnet-5";
  let j;
  try { j = AI.json(await AI.ask({ system: SYSTEM(), content, maxTokens: 6000, model: strong })); }
  catch (e1) { console.error("[quoteread] " + strong, e1.message); j = AI.json(await AI.ask({ system: SYSTEM(), content, maxTokens: 4000 })); }
  if (!j || typeof j !== "object") throw new Error("Couldn't read that one. Try a clearer photo, taken straight on");
  const out = clean(j.items);
  return { jobRef: clip(j.jobRef, 120), note: clip(j.note, 300), ...out };
}

function routes(app) {
  app.post("/api/quotes/read", async (req, res) => {
    try { res.json(await read(req.body || {})); }
    catch (e) { res.status(400).json({ error: e.message }); }
  });
}
module.exports = { routes, read, clean, SYSTEM };
