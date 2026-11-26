/* ============================================================================
   CATALOGUE: Jeffrey James Windows' products, options and cost rules.
   Costs are what JJ pays its suppliers (excluding VAT):
     - Frames: Direct Trade (Yorkshire) Ltd. They supply frames UNGLAZED.
     - Glass:  CCG Glass, Heysham. Priced per m² (0.3 m² minimum per unit).
     - Composite doors: Palladio (Profile Developments), JJ's own price list.
   Where it says demo: true, the real price hasn't come in yet. Paul can change
   any of these in Settings → Products & prices, and uploading Direct Trade
   quotes / order acknowledgements and CCG invoices keeps them up to date.
   ========================================================================== */

const SUPPLIER_WINDOWS = {
  name: "Direct Trade (Yorkshire) Ltd",
  short: "Direct Trade",
  initials: "DT",
  town: "Doncaster",
  phoneDisplay: "01302 880066",
  email: "orders@directtradeltd.co.uk",
  quotesEmail: "quotes@directtradeltd.co.uk",
  address: "Unit 3 Sandall Carr Industrial Estate, Sandall Carr Road, Kirk Sandall, Doncaster DN3 1QL",
  account: "JJW003",
  hours: "Mon–Fri",
};
const SUPPLIER = { name: "Roofing merchant", short: "Merchant", initials: "RM", email: "", phoneDisplay: "", account: "" };
const GLASS_SUPPLIER = { name: "CCG Glass", short: "CCG", phoneDisplay: "01524 851666", address: "The Sherwood Building, Field Road, Port of Heysham Ind Est, Heysham LA3 2XU", account: "J019" };

/* Window designs. Each pane = [x, y, width, height] as fractions of the frame.
   These are the standard ones; the designer can split any pane to make your own. */
const WINDOW_CONFIGS = [
  { id: "1",   name: "Single pane",               thumb: [800, 1000],  panes: [[0,0,1,1]] },
  { id: "t1",  name: "Top light over one",        thumb: [800, 1100],  panes: [[0,0,1,.33],[0,.33,1,.67]] },
  { id: "2",   name: "Two panes",                 thumb: [1200, 1000], panes: [[0,0,.5,1],[.5,0,.5,1]] },
  { id: "t2",  name: "Two over two",              thumb: [1200, 1100], panes: [[0,0,.5,.33],[.5,0,.5,.33],[0,.33,.5,.67],[.5,.33,.5,.67]] },
  { id: "s1t", name: "Side pane + top light over one", thumb: [1200, 1100], panes: [[0,0,.45,1],[.45,0,.55,.33],[.45,.33,.55,.67]] },
  { id: "3",   name: "Three panes",               thumb: [1600, 1000], panes: [[0,0,1/3,1],[1/3,0,1/3,1],[2/3,0,1/3,1]] },
  { id: "wc",  name: "Wide centre, two sides",    thumb: [1800, 1000], panes: [[0,0,.28,1],[.28,0,.44,1],[.72,0,.28,1]] },
  { id: "t3",  name: "Three over three",          thumb: [1600, 1100], panes: [[0,0,1/3,.33],[1/3,0,1/3,.33],[2/3,0,1/3,.33],[0,.33,1/3,.67],[1/3,.33,1/3,.67],[2/3,.33,1/3,.67]] },
  { id: "twc", name: "Top lights, wide centre",   thumb: [1800, 1100], panes: [[0,0,.28,.33],[.28,0,.44,1],[.72,0,.28,.33],[0,.33,.28,.67],[.72,.33,.28,.67]] },
  { id: "tc3", name: "Two sides + top light centre", thumb: [2000, 1100], panes: [[0,0,.28,1],[.28,0,.44,.33],[.28,.33,.44,.67],[.72,0,.28,1]] },
];

const OPENERS = {
  fixed: { label: "Fixed",                    code: "F",    price: 0 },
  shl:   { label: "Side hung · hinged left",  code: "SH-L", price: 0 },
  shr:   { label: "Side hung · hinged right", code: "SH-R", price: 0 },
  th:    { label: "Top hung",                 code: "TH",   price: 0 },
  tt:    { label: "Tilt & turn",              code: "T&T",  price: 0 },
};

/* Frame colours. model = which of Direct Trade's sample price sets it follows (see FRAME_MODELS).
   group: white | out (colour outside, white inside) | both (colour in and out) */
const COLOURS = {
  white:      { label: "White",                               out: "#f5f6f3", in: "#f5f6f3", model: "white",           group: "white", standard: true, lead: 0, pct: 0 },
  whiteGrain: { label: "White woodgrain in and out",          out: "#f1efe8", in: "#f1efe8", model: "whitegrain",      group: "white", lead: 0, pct: 0 },
  anthWhite:  { label: "Anthracite grey outside, white inside", out: "#383e45", in: "#f5f6f3", model: "grey_white",     group: "out", standard: true, lead: 0, pct: 0 },
  agateWhite: { label: "Agate grey outside, white woodgrain inside", out: "#8a8d85", in: "#f1efe8", model: "agate_whitegrain", group: "out", lead: 0, pct: 0 },
  blackWhite: { label: "Black outside, white inside",         out: "#1d1f22", in: "#f5f6f3", model: "grey_white",      group: "out", lead: 0, pct: 0 },
  anthBoth:   { label: "Anthracite grey in and out",          out: "#383e45", in: "#383e45", model: "golden_oak",      group: "both", lead: 0, pct: 0 },
  oak:        { label: "Golden oak in and out",               out: "#a86a31", in: "#a86a31", model: "golden_oak",      group: "both", lead: 0, pct: 0 },
  rosewood:   { label: "Rosewood in and out",                 out: "#5b2b23", in: "#5b2b23", model: "golden_oak",      group: "both", lead: 0, pct: 0 },
  oakWhite:   { label: "Golden oak outside, white inside",    out: "#a86a31", in: "#f5f6f3", model: "grey_white",      group: "out", lead: 0, pct: 0 },
  rosewoodWhite: { label: "Rosewood outside, white inside",   out: "#5b2b23", in: "#f5f6f3", model: "grey_white",      group: "out", lead: 0, pct: 0 },
};
// What "colour outside, white inside" and "colour in and out" mean on the extra-over options
const COLOUR_UPGRADE = { out: "anthWhite", both: "anthBoth" };

/* Direct Trade Rustique casement frame cost (unglazed, excl. VAT), worked out from their
   price sheet Q645561 (20 designs × 5 colours, 26 Nov 2026). Cost =
     base + perM × perimeter (m) + perPane × (panes − 1) + perSide × side openers + perTop × top openers
   Average difference from Direct Trade's own prices: about 6%. Uploading more of their quotes
   tightens it up (see jjprices.js). */
const FRAME_MODELS = {
  white:            { label: "White",                          base: -16.95, perM: 16.09, perPane: 13.11, perSide: 83.16, perTop: 51.96 },
  grey_white:       { label: "Grey on white",                  base: 6.33,   perM: 15.55, perPane: 21.59, perSide: 75.28, perTop: 36.46 },
  whitegrain:       { label: "White woodgrain in and out",     base: -1.25,  perM: 18.71, perPane: 22.02, perSide: 75.16, perTop: 36.11 },
  agate_whitegrain: { label: "Agate grey on white woodgrain",  base: -0.29,  perM: 17.93, perPane: 21.78, perSide: 74.26, perTop: 35.72 },
  golden_oak:       { label: "Golden oak in and out",          base: 12.68,  perM: 15.70, perPane: 25.28, perSide: 81.06, perTop: 38.41 },
};
// Tilt & turn sash (from 13 real Direct Trade orders, anthracite on white): about £152 + £13.70 per metre of frame
const TT_MODEL = { base: 138, perM: 12.4, colour: { white: 1, out: 1.10, both: 1.20 } };

/* Window systems. mult = cost multiplier on the Rustique frame price. */
const SYSTEMS = {
  rustique: { label: "Rustique 72mm (large outer, Ovolo bead)", short: "Rustique", mult: 1 },
  r7:       { label: "Residence 7 (R7)", short: "R7", mult: 1.8, demo: true },
  r9:       { label: "Residence 9 (R9)", short: "R9", mult: 2.0, demo: true },
};

/* CCG glass. perM2 = cost per m² of glass unit (0.3 m² minimum per unit).
   kgM2 = weight for CCG's energy surcharge (£0.14/kg). */
const GLASS = {
  toughLam:  { label: "Toughened / laminated (4T-18-6.8)",  code: "4T-18-6.8",  perM2: 68.33, kgM2: 27, lead: 0, desc: "Paul's standard: toughened inside, laminated outside. Safe in any location." },
  tough:     { label: "Toughened both panes (4T-20-4T)",     code: "4T-20-4T",   perM2: 60.77, kgM2: 20, lead: 0, desc: "Safety glass both sides. Breaks into small blunt pieces." },
  lamStd:    { label: "Laminated / standard (6.8-18-4)",     code: "6.8-18-4",   perM2: 77.33, kgM2: 27, lead: 0, desc: "Laminated pane holds together if broken." },
  lamTough:  { label: "Laminated / toughened (6.8-18-4T)",   code: "6.8-18-4T",  perM2: 86.23, kgM2: 27, lead: 0, desc: "Laminated security with a toughened pane." },
  tough6:    { label: "6mm toughened both (6T-16-6T)",       code: "6T-16-6T",   perM2: 91.10, kgM2: 30, lead: 0, desc: "Heavier unit for big doors and screens." },
  tough6Lam: { label: "6mm toughened / laminated (6T-16-6.8)", code: "6T-16-6.8", perM2: 86.84, kgM2: 32, lead: 0, desc: "Heavier unit, laminated one side." },
  annealed:  { label: "Standard annealed (4-20-4)",          code: "4-20-4",     perM2: 45,    kgM2: 20, lead: 0, demo: true, desc: "Basic double glazed unit. Not for critical locations." },
  triple:    { label: "Triple glazed (4T-12-4-12-4T)",        code: "4T-12-4-12-4T", perM2: 120, kgM2: 30, lead: 5, demo: true, triple: true, desc: "Three panes. Warmer and quieter." },
};
const GLASS_RULES = { minM2: 0.3, energyPerKg: 0.14, tripleFor: { toughLam: "triple", tough: "triple", lamStd: "triple", lamTough: "triple", tough6: "triple", tough6Lam: "triple", annealed: "triple" } };

const PATTERNS = {
  clear:      { label: "Clear", perM2: 0 },
  obscure:    { label: "Obscure (Stippolyte)", perM2: 17.90 },
  minster:    { label: "Obscure (Minster)", perM2: 17.90 },
  satin:      { label: "Obscure (Satin)", perM2: 17.90 },
  taffeta:    { label: "Obscure (Taffeta)", perM2: 17.90 },
};

/* Palladio composite doors: JJ's Palladio price list (July 2023, online order, excl. VAT).
   price = door leaf + frame with PVC threshold. */
const DOOR_STYLES = {
  solid:    { label: "Solid",                        glazed: 0,    prices: { white: 661.00, colourWhite: 730.50, colourColour: 761.50 }, desc: "No glass. Maximum privacy." },
  glazed:   { label: "Glazed",                       glazed: 0.30, prices: { white: 787.50, colourWhite: 857.00, colourColour: 888.00 }, desc: "Glass in the door. Lets light into the hall." },
  cambridge:{ label: "Cambridge",                    glazed: 0.30, prices: { white: 905.00, colourWhite: 974.50, colourColour: 1005.50 }, desc: "Palladio's Cambridge style." },
  naples:   { label: "Naples / Giza (back door)",    glazed: 0.40, prices: { white: 724.50, colourWhite: 794.00, colourColour: 825.00 }, desc: "Back door with clear or obscure glass." },
  agSolid:  { label: "Avant Garde solid (316 stainless)",  glazed: 0,    prices: { white: 959.00, colourWhite: 1028.50, colourColour: 1059.50 }, desc: "Avant Garde, stainless one side." },
  agGlazed: { label: "Avant Garde glazed (316 stainless)", glazed: 0.25, prices: { white: 1085.50, colourWhite: 1155.00, colourColour: 1186.00 }, desc: "Avant Garde glazed, stainless one side." },
};
// Palladio standard frame colours (outside on inside). type: white | colourWhite | colourColour
const DOOR_COLOURS = {
  whiteWhite:    { label: "White on White", hex: "#f2f3f0", type: "white", standard: true, price: 0, lead: 0 },
  anthWhite:     { label: "Anthracite on White", hex: "#383e45", type: "colourWhite", standard: true, price: 0, lead: 0 },
  anthAnth:      { label: "Anthracite on Anthracite", hex: "#383e45", type: "colourColour", standard: true, price: 0, lead: 0 },
  anthCream:     { label: "Anthracite on Cream", hex: "#383e45", type: "colourColour", price: 0, lead: 0 },
  agateWhite:    { label: "Agate Grey on White", hex: "#8a8d85", type: "colourWhite", price: 0, lead: 0 },
  agateAgate:    { label: "Agate Grey on Agate Grey", hex: "#8a8d85", type: "colourColour", price: 0, lead: 0 },
  blackWhite:    { label: "Balmoral on White", hex: "#2b2d2f", type: "colourWhite", price: 0, lead: 0 },
  balmoral:      { label: "Balmoral on Balmoral", hex: "#2b2d2f", type: "colourColour", price: 0, lead: 0 },
  blueWhite:     { label: "Blue on White", hex: "#28406a", type: "colourWhite", price: 0, lead: 0 },
  blueBlue:      { label: "Blue on Blue", hex: "#28406a", type: "colourColour", price: 0, lead: 0 },
  bogOakWhite:   { label: "Bog Oak on White", hex: "#3b2a20", type: "colourWhite", price: 0, lead: 0 },
  bogOak:        { label: "Bog Oak on Bog Oak", hex: "#3b2a20", type: "colourColour", price: 0, lead: 0 },
  burgundyWhite: { label: "Burgundy on White", hex: "#5e1b22", type: "colourWhite", price: 0, lead: 0 },
  champagneWhite:{ label: "Champagne on White", hex: "#d8c7a3", type: "colourWhite", price: 0, lead: 0 },
  chartwellWhite:{ label: "Chartwell on White", hex: "#b7c6ad", type: "colourWhite", price: 0, lead: 0 },
  chartwellCream:{ label: "Chartwell on Cream", hex: "#b7c6ad", type: "colourColour", price: 0, lead: 0 },
  creamCream:    { label: "Cream on Cream", hex: "#eee4c8", type: "colourColour", price: 0, lead: 0 },
  greenWhite:    { label: "Green on White", hex: "#1f4a33", type: "colourWhite", price: 0, lead: 0 },
  greenGreen:    { label: "Green on Green", hex: "#1f4a33", type: "colourColour", price: 0, lead: 0 },
  lightOakWhite: { label: "Light Oak on White", hex: "#b98a52", type: "colourWhite", price: 0, lead: 0 },
  platBronze:    { label: "Platinum Bronze on White", hex: "#6d5a45", type: "colourWhite", price: 0, lead: 0 },
  quartzWhite:   { label: "Quartz Grey on White", hex: "#6c6f70", type: "colourWhite", price: 0, lead: 0 },
  quartzQuartz:  { label: "Quartz Grey on Quartz Grey", hex: "#6c6f70", type: "colourColour", price: 0, lead: 0 },
  redWhite:      { label: "Red on White", hex: "#8e1f25", type: "colourWhite", price: 0, lead: 0 },
  redRed:        { label: "Red on Red", hex: "#8e1f25", type: "colourColour", price: 0, lead: 0 },
  rosewoodWhite: { label: "Rosewood on White", hex: "#5b2b23", type: "colourWhite", price: 0, lead: 0 },
  rosewood:      { label: "Rosewood on Rosewood", hex: "#5b2b23", type: "colourColour", price: 0, lead: 0 },
  sageWhite:     { label: "Sage on White", hex: "#8c9a83", type: "colourWhite", price: 0, lead: 0 },
  silverWhite:   { label: "Silver Grey on White", hex: "#a5aaad", type: "colourWhite", price: 0, lead: 0 },
  windsorWhite:  { label: "Windsor on White", hex: "#3f4c5a", type: "colourWhite", price: 0, lead: 0 },
};
const DOOR_FRAME = { threshold: { pvc: { label: "PVC threshold", add: 0 }, stormguard: { label: "StormGuard threshold", add: 30 } } };
// Palladio extras (from the price list)
const HARDWARE = {
  chrome:   { label: "Chrome",     price: 0 },
  black:    { label: "Black",      price: 0 },
  gold:     { label: "Gold",       price: 0 },
  graphite: { label: "Graphite",   price: 0 },
};
const DOOR_EXTRAS = {
  letterbox:   { label: "Letterbox", price: 30 },
  knocker:     { label: "Door knocker", price: 17.5 },
  doctorKnocker: { label: "Doctor's knocker", price: 99 },
  spyview:     { label: "Spy viewer", price: 6 },
  numeral:     { label: "Numeral", price: 5 },
  securityCyl: { label: "Security cylinder", price: 34.5 },
  thumbturn:   { label: "Thumbturn cylinder", price: 12 },
  hingeProt:   { label: "Hinge protectors / dog bolts", price: 36 },
  pullBar:     { label: "1200mm pull handle (pair)", price: 157 },
  gu:          { label: "GU automatic lock", price: 366 },
  cill:        { label: "Cill", price: 16.5 },
  kickStrip:   { label: "Kick strip (per metre)", price: 14 },
};

/* uPVC door panel styles for Direct Trade back doors */
const BACKDOOR_STYLES = {
  glazed: { label: "Fully glazed", glazed: 0.65 },
  half:   { label: "Half glazed, panel below", glazed: 0.35 },
  panel:  { label: "Solid panel", glazed: 0 },
};

/* Bi-fold ranges: cost per sash, unglazed (Paul, 26 Nov 2026). Glass added per m². */
const BIFOLD_RANGES = {
  origin: { label: "Origin bi-fold", perSash: 900 },
  framex: { label: "Frame X bi-fold", perSash: 500 },
};

/* Product types. Sizes in mm. glass: default glass for the type. */
const PRODUCTS = {
  window:    { label: "uPVC casement window", lead: 15, minW: 300, maxW: 3600, minH: 300, maxH: 2600, glass: "toughLam" },
  sash:      { label: "Sliding sash window", base: 380, perM2: 160, lead: 30, minW: 400, maxW: 1500, minH: 600, maxH: 2400, glass: "toughLam", demo: true },
  french:    { label: "uPVC French doors", base: 600, perM: 10, lead: 15, minW: 900, maxW: 1900, minH: 1800, maxH: 2400, glass: "tough", glassFactor: 0.62 },
  backdoor:  { label: "uPVC back door", base: 470, perM: 4, lead: 15, minW: 700, maxW: 1100, minH: 1800, maxH: 2300, glass: "tough" },
  composite: { label: "Palladio composite door", lead: 25, minW: 700, maxW: 1100, minH: 1800, maxH: 2300 },
  sliding:   { label: "Sliding patio doors", base: 650, perPanel: 180, perM2: 40, lead: 25, minW: 1200, maxW: 4500, minH: 1800, maxH: 2400, glass: "tough6", glassFactor: 0.8, demo: true },
  bifold:    { label: "Aluminium bi-fold doors", lead: 35, minW: 1200, maxW: 6000, minH: 1800, maxH: 2500, panelWidth: 900, glass: "tough6", glassFactor: 0.72 },
};
// Colour on doors (Direct Trade door prices are white; these are the uplifts seen on their orders)
const DOOR_COLOUR_UPLIFT = { white: 1, out: 1.08, both: 1.15 };

/* Paul's standard spec: every new window starts like this. */
const STANDARD_SPEC = {
  system: "rustique",
  colour: "white",
  glass: "toughLam",
  pattern: "clear",
  frame: "Large outer Rustique 72mm",
  bead: "Ovolo bead",
  locking: "Top spec locking (MKII shootbolt)",
  vents: "2500 trickle vents",
  hinges: "Side openers: fire-escape (egress) restrictor hinges, bottom hinge easy clean",
  cill: "180mm cill",
  handles: "Inline locking handles",
};

const PRICING = {
  vat: 0.20,
  delivery: 0,
  freeDeliveryOver: 0,
  quoteValidDays: 45,
  chaseAfterDays: 3,
};

const DELIVERY_INFO = "Direct Trade deliver to the yard; glass from CCG Heysham.";
const OFFERS = [];
const GRIDS = {};

module.exports = {
  GRIDS, OFFERS, SUPPLIER, GLASS_SUPPLIER, WINDOW_CONFIGS, OPENERS, COLOURS, COLOUR_UPGRADE, FRAME_MODELS, TT_MODEL, SYSTEMS, GLASS, GLASS_RULES, PATTERNS,
  DOOR_STYLES, DOOR_COLOURS, DOOR_FRAME, HARDWARE, DOOR_EXTRAS, BACKDOOR_STYLES, BIFOLD_RANGES, PRODUCTS, DOOR_COLOUR_UPLIFT, STANDARD_SPEC, PRICING, DELIVERY_INFO,
};
