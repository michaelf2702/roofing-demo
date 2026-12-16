/* PriceMyDoor catalogue and price rules. Shared by the shop page (browser) and the server,
   so the server always recalculates the price itself.
   TRADE PRICES ARE EXCLUDING VAT. Retail = trade × (1 + MARGIN), then VAT, then delivery.
   Palladio: Paul's Palladio list, July 2023 (must be confirmed before taking real orders).
   Rockdoor and Entrance: DEMO prices until their current trade lists arrive. */
(function (root) {
  const CFG = {
    margin: 0.35,          // 35% on top of trade (edit when Paul confirms)
    vat: 0.20,
    delivery: 95,          // per order, inc VAT, UK mainland (DEMO until confirmed)
    ultion: 0,             // Ultion cylinder included in every door price
    pricesLive: false,     // false = shop shows "demo prices" and takes test payments only
  };
  const COLOUR_TYPES = { white: "White both sides", colourWhite: "Colour outside, white inside", colourColour: "Colour both sides" };

  const BRANDS = {
    palladio: {
      name: "Palladio", maker: "Palladio Door Collection", priceSource: "Palladio list July 2023 (to confirm)", demo: false,
      blurb: "65mm monocoque slab moulded from real timber doors. Double rebated with two seals.",
      facts: { thickness: "65mm slab", uvalue: "0.85 solid · 0.98 glazed", guarantee: "To confirm" },
      size: { minW: 700, maxW: 1100, minH: 1800, maxH: 2300 }, lead: "About 5 weeks",
      styles: [
        { id: "pal-solid", name: "Solid", glazed: false, desc: "No glass. Maximum privacy and warmth.", trade: { white: 661, colourWhite: 730.5, colourColour: 761.5 } },
        { id: "pal-glazed", name: "Glazed", glazed: true, desc: "Glass in the door to light up the hall.", trade: { white: 787.5, colourWhite: 857, colourColour: 888 } },
        { id: "pal-cambridge", name: "Cambridge", glazed: true, desc: "Palladio's classic Cambridge design.", trade: { white: 905, colourWhite: 974.5, colourColour: 1005.5 } },
        { id: "pal-naples", name: "Naples / Giza back door", glazed: true, desc: "Back door with clear or obscure glass.", trade: { white: 724.5, colourWhite: 794, colourColour: 825 } },
        { id: "pal-ag-solid", name: "Avant Garde solid", glazed: false, desc: "Contemporary, 316 stainless steel one side.", trade: { white: 959, colourWhite: 1028.5, colourColour: 1059.5 } },
        { id: "pal-ag-glazed", name: "Avant Garde glazed", glazed: true, desc: "Contemporary glazed, 316 stainless one side.", trade: { white: 1085.5, colourWhite: 1155, colourColour: 1186 } },
      ],
      colours: [
        ["White", "#f2f3f0", "white"], ["Anthracite Grey", "#383e45", "colourWhite"], ["Agate Grey", "#8a8d85", "colourWhite"], ["Balmoral", "#2b2d2f", "colourWhite"],
        ["Blue", "#28406a", "colourWhite"], ["Bog Oak", "#3b2a20", "colourWhite"], ["Burgundy", "#5e1b22", "colourWhite"], ["Champagne", "#d8c7a3", "colourWhite"],
        ["Chartwell Green", "#b7c6ad", "colourWhite"], ["Cream", "#eee4c8", "colourColour"], ["Green", "#1f4a33", "colourWhite"], ["Light Oak", "#b98a52", "colourWhite"],
        ["Platinum Bronze", "#6d5a45", "colourWhite"], ["Quartz Grey", "#6c6f70", "colourWhite"], ["Red", "#8e1f25", "colourWhite"], ["Rosewood", "#5b2b23", "colourWhite"],
        ["Sage", "#8c9a83", "colourWhite"], ["Silver Grey", "#a5aaad", "colourWhite"], ["Windsor Grey", "#3f4c5a", "colourWhite"],
      ],
      threshold: [["PVC threshold", 0], ["StormGuard threshold", 30]],
      extras: [["Letterbox", 30], ["Door knocker", 17.5], ["Doctor's knocker", 99], ["Spy viewer", 6], ["House number", 5], ["Hinge protectors / dog bolts", 36], ["1200mm pull handle (pair)", 157], ["GU automatic lock", 366], ["Cill", 16.5]],
    },
    rockdoor: {
      name: "Rockdoor", maker: "Rockdoor (GAP)", priceSource: "DEMO prices", demo: true,
      blurb: "High-density core, 3mm PVC-U skins, aluminium-reinforced inner frame. PAS24 and Secured by Design.",
      facts: { thickness: "Sash up to 50mm, 70mm frame", uvalue: "0.83 solid", guarantee: "10 years door, frame and glass · 5 years locks" },
      size: { minW: 708, maxW: 1000, minH: 1748, maxH: 2300 }, lead: "About 3 weeks",
      styles: [
        { id: "rd-classic", name: "Classic", glazed: true, desc: "Traditional panelled door with a glazed top.", trade: { white: 720, colourWhite: 790, colourColour: 830 } },
        { id: "rd-vermont", name: "Vermont", glazed: true, desc: "Cottage style with a square glazed panel.", trade: { white: 760, colourWhite: 830, colourColour: 870 } },
        { id: "rd-aspen", name: "Aspen", glazed: true, desc: "Clean lines with a tall glass strip.", trade: { white: 780, colourWhite: 850, colourColour: 890 } },
        { id: "rd-hudson", name: "Hudson", glazed: true, desc: "Contemporary design with a side glass strip.", trade: { white: 820, colourWhite: 890, colourColour: 930 } },
        { id: "rd-manhattan", name: "Manhattan", glazed: false, desc: "Smooth, minimal and solid.", trade: { white: 740, colourWhite: 810, colourColour: 850 } },
        { id: "rd-vogue", name: "Vogue", glazed: true, desc: "Modern with cube glass.", trade: { white: 800, colourWhite: 870, colourColour: 910 } },
      ],
      colours: [["White", "#f2f3f0", "white"], ["Anthracite Grey", "#383e45", "colourWhite"], ["Black", "#1d1f21", "colourWhite"], ["Agate Grey", "#8a8d85", "colourWhite"], ["Pebble Grey", "#b7b2a6", "colourWhite"], ["Light Oak", "#b98a52", "colourWhite"], ["Blue", "#28406a", "colourWhite"], ["Red", "#8e1f25", "colourWhite"], ["Green", "#1f4a33", "colourWhite"]],
      threshold: [["Low threshold", 0]],
      extras: [["Letterbox", 35], ["Door knocker", 25], ["Spy viewer", 10], ["House number", 8], ["Steel security panel", 60]],
    },
    entrance: {
      name: "Entrance", maker: "Entrance Composite Door Solutions", priceSource: "DEMO prices", demo: true,
      blurb: "GRP composite with an LVL timber subframe and security board. Over 9,000 style combinations.",
      facts: { thickness: "To confirm", uvalue: "To confirm", guarantee: "To confirm" },
      size: { minW: 700, maxW: 1000, minH: 1800, maxH: 2250 }, lead: "About 3 weeks",
      styles: [
        { id: "en-eden", name: "Eden", glazed: true, desc: "Elegance Collection, timber-inspired smooth design.", trade: { white: 690, colourWhite: 755, colourColour: 795 } },
        { id: "en-essence", name: "Essence", glazed: false, desc: "Elegance Collection, solid and understated.", trade: { white: 660, colourWhite: 725, colourColour: 765 } },
        { id: "en-strata", name: "Strata", glazed: true, desc: "Edge Collection, contemporary architectural style.", trade: { white: 780, colourWhite: 845, colourColour: 885 } },
        { id: "en-vector", name: "Vector", glazed: true, desc: "Edge Collection, bold modern lines.", trade: { white: 790, colourWhite: 855, colourColour: 895 } },
        { id: "en-gemstone", name: "Gemstone traditional", glazed: true, desc: "Woodgrain door from the Gemstone Collection.", trade: { white: 650, colourWhite: 715, colourColour: 755 } },
      ],
      colours: [["White", "#f2f3f0", "white"], ["Anthracite Grey", "#383e45", "colourWhite"], ["Black", "#1d1f21", "colourWhite"], ["Chartwell Green", "#b7c6ad", "colourWhite"], ["Duck Egg Blue", "#a9c3c0", "colourWhite"], ["Golden Oak", "#a8722e", "colourWhite"], ["Red", "#8e1f25", "colourWhite"], ["Cream", "#eee4c8", "colourColour"]],
      threshold: [["Low threshold", 0]],
      extras: [["Letterbox", 30], ["Door knocker", 20], ["Spy viewer", 8], ["House number", 6]],
    },
  };
  const GLASS = [["Clear", 0], ["Obscure (privacy)", 0], ["Decorative", 45]];
  const HARDWARE = ["Chrome", "Black", "Gold", "Graphite"];

  const r2 = n => Math.round(n * 100) / 100;
  function findStyle(id) { for (const k in BRANDS) { const s = BRANDS[k].styles.find(x => x.id === id); if (s) return { brandKey: k, brand: BRANDS[k], style: s }; } return null; }
  /** Price one door. cfg = {style, w, h, colour, inside, glass, hardware, threshold, extras:[names], qty}. Returns {ok, error?, each, lines[], total} in £ inc VAT. */
  function price(c) {
    const f = findStyle(c.style); if (!f) return { ok: false, error: "Choose a door style" };
    const B = f.brand, S = f.style, w = +c.w, h = +c.h, z = B.size;
    if (!(w >= z.minW && w <= z.maxW)) return { ok: false, error: `Width must be ${z.minW}–${z.maxW}mm for ${B.name}` };
    if (!(h >= z.minH && h <= z.maxH)) return { ok: false, error: `Height must be ${z.minH}–${z.maxH}mm for ${B.name}` };
    const col = B.colours.find(x => x[0] === c.colour) || B.colours[0];
    let type = col[2]; if (type !== "white" && c.inside === "same") type = "colourColour"; if (col[2] === "white") type = "white";
    const lines = []; const add = (label, trade) => lines.push({ label, price: r2(trade * (1 + CFG.margin) * (1 + CFG.vat)) });
    add(`${B.name} ${S.name} door and frame, ${COLOUR_TYPES[type].toLowerCase()}`, S.trade[type]);
    lines.push({ label: "Ultion 3-star cylinder", price: 0, note: "Included" });
    const g = GLASS.find(x => x[0] === c.glass); if (S.glazed && g && g[1]) add(`${g[0]} glass`, g[1]);
    const t = B.threshold.find(x => x[0] === c.threshold); if (t && t[1]) add(t[0], t[1]);
    (c.extras || []).forEach(n => { const e = B.extras.find(x => x[0] === n); if (e) add(e[0], e[1]); });
    const each = r2(lines.reduce((a, l) => a + l.price, 0)), qty = Math.max(1, Math.min(10, parseInt(c.qty) || 1));
    return { ok: true, brand: B.name, style: S.name, each, qty, total: r2(each * qty), lines, colourType: COLOUR_TYPES[type], demo: !CFG.pricesLive || B.demo };
  }
  function from(styleOrBrand) { // "from" price for a style or brand, inc VAT
    const list = BRANDS[styleOrBrand] ? BRANDS[styleOrBrand].styles : [findStyle(styleOrBrand).style];
    return Math.min(...list.map(s => r2(s.trade.white * (1 + CFG.margin) * (1 + CFG.vat))));
  }
  function basketTotal(items) {
    const priced = items.map(price); if (priced.some(p => !p.ok)) return { ok: false, error: (priced.find(p => !p.ok) || {}).error };
    const goods = r2(priced.reduce((a, p) => a + p.total, 0)), delivery = items.length ? CFG.delivery : 0;
    return { ok: true, priced, goods, delivery, total: r2(goods + delivery), vatIncluded: r2((goods + delivery) - (goods + delivery) / (1 + CFG.vat)) };
  }
  const api = { CFG, BRANDS, GLASS, HARDWARE, COLOUR_TYPES, findStyle, price, from, basketTotal };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PMD = api;
})(typeof window !== "undefined" ? window : globalThis);
