/* Shared SVG drawings of windows and doors (used by the app and the public quote page). */
(function (g) {
  function isDark(hex) {
    const n = parseInt(String(hex).slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * gg + 0.114 * b) / 255 < 0.5;
  }
  const DEFS = `<defs><linearGradient id="nlG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3f1f9"/><stop offset=".55" stop-color="#c8e2f1"/><stop offset="1" stop-color="#b3d5ea"/></linearGradient>
    <pattern id="nlO" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#e6eef3"/><circle cx="1.5" cy="1.5" r="1" fill="#cbd9e2"/><circle cx="4.5" cy="4.5" r="1" fill="#cbd9e2"/></pattern></defs>`;
  const svgOpen = (W, H) => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" style="font-family:Barlow,system-ui,sans-serif;max-width:100%;height:auto">${DEFS}`;

  function fit(w, h, W, H, o) {
    const L = o.dims ? 50 : 3, R = o.dims ? 14 : 3, T = o.dims ? 12 : 3, B = o.dims ? 38 : 3;
    const s = Math.min((W - L - R) / w, (H - T - B) / h);
    const ww = w * s, hh = h * s;
    return { s, ww, hh, ox: L + ((W - L - R) - ww) / 2, oy: T + ((H - T - B) - hh) / 2 };
  }
  function dims(f, wLabel, hLabel) {
    const { ox, oy, ww, hh } = f, dy = oy + hh + 16, dx = ox - 18, c = "#6b7a88";
    return `<g stroke="${c}" stroke-width="1"><line x1="${ox}" y1="${dy}" x2="${ox + ww}" y2="${dy}"/><line x1="${ox}" y1="${dy - 5}" x2="${ox}" y2="${dy + 5}"/><line x1="${ox + ww}" y1="${dy - 5}" x2="${ox + ww}" y2="${dy + 5}"/>
      <line x1="${dx}" y1="${oy}" x2="${dx}" y2="${oy + hh}"/><line x1="${dx - 5}" y1="${oy}" x2="${dx + 5}" y2="${oy}"/><line x1="${dx - 5}" y1="${oy + hh}" x2="${dx + 5}" y2="${oy + hh}"/></g>
      <rect x="${ox + ww / 2 - 34}" y="${dy - 9}" width="68" height="18" fill="#fff"/><text x="${ox + ww / 2}" y="${dy + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#33475b">${wLabel} mm</text>
      <g transform="translate(${dx} ${oy + hh / 2}) rotate(-90)"><rect x="-34" y="-9" width="68" height="18" fill="#fff"/><text y="4" text-anchor="middle" font-size="12" font-weight="700" fill="#33475b">${hLabel} mm</text></g>`;
  }
  const clampMM = (v, d, lo = 300, hi = 6000) => Math.min(hi, Math.max(lo, +v || d));
  const obscure = it => it.pattern && it.pattern !== "clear";
  const glassRect = (x, y, w, h, it, stroke) => `<rect class="glass" x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" fill="url(#${obscure(it) ? "nlO" : "nlG"})" stroke="${stroke}" stroke-width=".6"/>`;
  const bars = (x, y, w, h, colr, sw) => `<g stroke="${colr}" stroke-width="${sw}"><line x1="${x + w / 2}" y1="${y}" x2="${x + w / 2}" y2="${y + h}"/><line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}"/></g>`;
  const flipOp = t => (t === "shl" ? "shr" : t === "shr" ? "shl" : t);

  /** Window. o: {dims, labels, interactive, mini} */
  function windowSVG(it, cat, W, H, o = {}) {
    const cfg0 = cat.configs.find(c => c.id === it.config);
    const cfg = Array.isArray(it.panes) && it.panes.length ? { panes: it.panes, thumb: [1200, 1100] } : cfg0; if (!cfg) return "";
    const w = clampMM(it.w, cfg.thumb[0]), h = clampMM(it.h, cfg.thumb[1]);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col0 = cat.colours[it.colour] || cat.colours.white;
    const col = o.inside ? { out: col0.in || col0.out } : col0;
    const stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const fr = Math.max(o.mini ? 2.4 : 5, 68 * s), mu = fr * 0.85, sa = Math.max(o.mini ? 1.8 : 3.5, 46 * s);
    const ix = ox + fr, iy = oy + fr, iw = ww - 2 * fr, ih = hh - 2 * fr;
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" rx="1.5" fill="${col.out}" stroke="${stroke}"/>`;
    const panes = o.inside ? cfg.panes.map(([fx, fy, fw, fh]) => [1 - fx - fw, fy, fw, fh]) : cfg.panes;
    panes.forEach(([fx, fy, fw, fh], i) => {
      const x0 = ix + fx * iw + (fx > 0.001 ? mu / 2 : 0), x1 = ix + (fx + fw) * iw - (fx + fw < 0.999 ? mu / 2 : 0);
      const y0 = iy + fy * ih + (fy > 0.001 ? mu / 2 : 0), y1 = iy + (fy + fh) * ih - (fy + fh < 0.999 ? mu / 2 : 0);
      const type = o.inside ? flipOp((it.openers && it.openers[i]) || "fixed") : (it.openers && it.openers[i]) || "fixed";
      let gx = x0, gy = y0, gw = x1 - x0, gh = y1 - y0;
      let p = `<g class="pane${o.interactive ? " hit" : ""}" data-pane="${i}">`;
      if (type !== "fixed") { p += `<rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" fill="${col.out}" stroke="${stroke}" stroke-width=".9"/>`; gx += sa; gy += sa; gw -= 2 * sa; gh -= 2 * sa; }
      else { const b = o.mini ? .6 : 1.5; gx += b; gy += b; gw -= 2 * b; gh -= 2 * b; }
      p += glassRect(gx, gy, gw, gh, it, stroke);
      if (it.bars && gw > 20) p += bars(gx, gy, gw, gh, col.out, Math.max(1, 18 * s));
      if (!o.mini && !obscure(it) && gw > 30 && gh > 30) p += `<path d="M${gx + gw * .12} ${gy + gh * .32} L${gx + gw * .32} ${gy + gh * .12} M${gx + gw * .12} ${gy + gh * .46} L${gx + gw * .46} ${gy + gh * .12}" stroke="#fff" stroke-width="2" opacity=".6" stroke-linecap="round"/>`;
      let d = "";
      if (type === "shl") d = `M${gx} ${gy} L${gx + gw} ${gy + gh / 2} L${gx} ${gy + gh}`;
      if (type === "shr") d = `M${gx + gw} ${gy} L${gx} ${gy + gh / 2} L${gx + gw} ${gy + gh}`;
      if (type === "th") d = `M${gx} ${gy} L${gx + gw / 2} ${gy + gh} L${gx + gw} ${gy}`;
      if (type === "tt") d = `M${gx + gw} ${gy} L${gx} ${gy + gh / 2} L${gx + gw} ${gy + gh} M${gx} ${gy + gh} L${gx + gw / 2} ${gy} L${gx + gw} ${gy + gh}`;
      if (d) p += `<path d="${d}" fill="none" stroke="#24405c" stroke-width="${o.mini ? .8 : 1.4}" ${o.mini ? "" : 'stroke-dasharray="6 4"'}/>`;
      if (o.labels) p += `<circle cx="${gx + 12}" cy="${gy + 12}" r="9" fill="#2f3337"/><text x="${gx + 12}" y="${gy + 15.5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">${i + 1}</text>`;
      if (!o.mini && it.glass && cat.glass[it.glass] && !["standard", "toughLam"].includes(it.glass) && gw > 24) p += `<text x="${gx + gw - 5}" y="${gy + gh - 6}" text-anchor="end" font-size="10" font-weight="800" fill="#24405c" opacity=".75">${cat.glass[it.glass].code}</text>`;
      if (!o.mini && type !== "fixed" && gw > 44 && cat.openers[type]) p += `<text x="${gx + gw / 2}" y="${gy + (type === "th" ? 14 : gh / 2 + 4)}" text-anchor="middle" font-size="10" font-weight="700" fill="#24405c">${cat.openers[type].code}</text>`;
      out += p + `</g>`;
    });
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }

  function compositeSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 920), h = clampMM(it.h, 2090);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const dc0 = cat.doorColours[it.doorColour] || Object.values(cat.doorColours)[0];
    const inHex = { White: "#f2f3f0", Cream: "#efe8d2" }[(String(dc0.label).match(/on (White|Cream)$/) || [])[1]];
    const dc = o.inside && dc0.type !== "colourColour" ? "#f2f3f0" : o.inside && inHex ? inHex : dc0.hex;
    const stroke = isDark(dc) ? "#0e1114" : "#8e979f";
    const fr = Math.max(o.mini ? 2 : 4, 60 * s);
    const lx = ox + fr, ly = oy + fr, lw = ww - 2 * fr, lh = hh - fr;
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="#f5f6f3" stroke="#8e979f"/>`;
    out += `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" fill="${dc}" stroke="${stroke}"/>`;
    const st = { glazed: "half", cambridge: "cottage", naples: "naples", agSolid: "ag", agGlazed: "agg" }[it.style] || it.style || "solid", pad = lw * 0.16;
    const panel = (x, y, w2, h2) => `<rect x="${x}" y="${y}" width="${w2}" height="${h2}" fill="none" stroke="${isDark(dc) ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.18)"}" stroke-width="${o.mini ? .6 : 1.5}" rx="1"/>`;
    const gl = (x, y, w2, h2) => glassRect(x, y, w2, h2, { pattern: "obscure" }, stroke);
    if (st === "solid") { out += panel(lx + pad, ly + lh * .08, lw - 2 * pad, lh * .36) + panel(lx + pad, ly + lh * .56, lw - 2 * pad, lh * .36); }
    if (st === "half") { out += gl(lx + pad, ly + lh * .07, lw - 2 * pad, lh * .38) + panel(lx + pad, ly + lh * .56, lw - 2 * pad, lh * .36); }
    if (st === "quarter") { out += gl(lx + lw * .3, ly + lh * .08, lw * .4, lh * .14) + panel(lx + pad, ly + lh * .3, lw - 2 * pad, lh * .25) + panel(lx + pad, ly + lh * .62, lw - 2 * pad, lh * .3); }
    if (st === "cottage") {
      const gx = lx + pad, gy = ly + lh * .07, gw = lw - 2 * pad, gh = lh * .3, b = Math.max(1, 30 * s);
      out += gl(gx, gy, gw, gh) + `<line x1="${gx + gw / 2}" y1="${gy}" x2="${gx + gw / 2}" y2="${gy + gh}" stroke="${dc}" stroke-width="${b}"/><line x1="${gx}" y1="${gy + gh / 2}" x2="${gx + gw}" y2="${gy + gh / 2}" stroke="${dc}" stroke-width="${b}"/>`;
      out += panel(lx + pad, ly + lh * .46, (lw - 2 * pad) / 2 - 2, lh * .46) + panel(lx + lw / 2 + 2, ly + lh * .46, (lw - 2 * pad) / 2 - 2, lh * .46);
    }
    if (st === "naples") { out += gl(lx + pad, ly + lh * .07, lw - 2 * pad, lh * .6) + panel(lx + pad, ly + lh * .74, lw - 2 * pad, lh * .18); }
    if (st === "ag") { out += panel(lx + pad, ly + lh * .08, lw - 2 * pad, lh * .84); }
    if (st === "agg") { out += gl(lx + lw * .46, ly + lh * .08, lw * .12, lh * .84); }
    const hw = { chrome: "#c9ced3", black: "#111", gold: "#c9a43a", graphite: "#55595e" }[it.hardware] || "#c9ced3";
    if (st === "ag" || st === "agg") { out += `<rect x="${lx + lw * .12}" y="${ly + lh * .25}" width="${Math.max(2, lw * .045)}" height="${lh * .5}" rx="2" fill="#c9ced3"/>`; if (o.dims) out += dims(f, +it.w || w, +it.h || h); return out + `</svg>`; }
    out += `<rect x="${lx + lw - lw * .14}" y="${ly + lh * .5}" width="${Math.max(2, lw * .05)}" height="${lh * .1}" rx="1" fill="${hw}"/>`;
    out += `<rect x="${lx + lw * .3}" y="${ly + lh * .505}" width="${lw * .4}" height="${Math.max(1.5, lh * .025)}" rx="1" fill="${hw}"/>`;
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }

  function frenchSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 1500), h = clampMM(it.h, 2100);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col = inCol(cat.colours[it.colour] || cat.colours.white, o), stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const fr = Math.max(o.mini ? 2 : 4, 60 * s), sa = Math.max(o.mini ? 2 : 5, 90 * s);
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="${col.out}" stroke="${stroke}"/>`;
    const lw = (ww - 2 * fr) / 2;
    [0, 1].forEach(i => {
      const x = ox + fr + i * lw, y = oy + fr, h2 = hh - fr * 1.6;
      out += `<rect x="${x}" y="${y}" width="${lw}" height="${h2}" fill="${col.out}" stroke="${stroke}" stroke-width=".9"/>`;
      out += glassRect(x + sa, y + sa, lw - 2 * sa, h2 - sa * 2.6, it, stroke);
      out += `<rect x="${i ? x + sa * .3 : x + lw - sa * .7}" y="${y + h2 * .48}" width="${Math.max(2, sa * .4)}" height="${h2 * .08}" rx="1" fill="#c9ced3"/>`;
    });
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }

  function bifoldSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 3600), h = clampMM(it.h, 2100);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col = inCol(cat.colours[it.colour] || cat.colours.anthWhite, o), stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const n = Math.max(2, +it.panels || Math.ceil(w / 900));
    const fr = Math.max(o.mini ? 1.6 : 3, 45 * s), sa = Math.max(o.mini ? 1.2 : 2.5, 50 * s);
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="${col.out}" stroke="${stroke}"/>`;
    const pw = (ww - 2 * fr) / n;
    for (let i = 0; i < n; i++) {
      const x = ox + fr + i * pw, y = oy + fr, h2 = hh - 2 * fr;
      out += `<rect x="${x}" y="${y}" width="${pw}" height="${h2}" fill="${col.out}" stroke="${stroke}" stroke-width=".7"/>`;
      out += glassRect(x + sa, y + sa, pw - 2 * sa, h2 - 2 * sa, it, stroke);
      if (!o.mini) out += `<path d="M${x + pw * .2} ${y + h2 - 14} L${x + pw * .5} ${y + h2 - 24} L${x + pw * .8} ${y + h2 - 14}" fill="none" stroke="#24405c" stroke-width="1" opacity=".55"/>`;
    }
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }

  function sashSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 900), h = clampMM(it.h, 1500);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col = inCol(cat.colours[it.colour] || cat.colours.white, o), stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const fr = Math.max(o.mini ? 2.4 : 5, 70 * s), sa = Math.max(o.mini ? 2 : 4, 55 * s);
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="${col.out}" stroke="${stroke}"/>`;
    const ix = ox + fr, iw = ww - 2 * fr, ih = (hh - 2 * fr) / 2;
    [0, 1].forEach(i => {
      const y = oy + fr + i * ih;
      out += `<rect x="${ix}" y="${y}" width="${iw}" height="${ih}" fill="${col.out}" stroke="${stroke}" stroke-width=".9"/>` + glassRect(ix + sa, y + sa, iw - 2 * sa, ih - 2 * sa, it, stroke);
      if (it.bars) out += bars(ix + sa, y + sa, iw - 2 * sa, ih - 2 * sa, col.out, Math.max(1, 18 * s));
    });
    if (!o.mini) out += `<path d="M${ox + ww / 2} ${oy + hh * .62} l0 -${hh * .2} m-6 6 l6 -6 l6 6" fill="none" stroke="#24405c" stroke-width="1.4"/>`;
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }
  function slidingSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 2400), h = clampMM(it.h, 2100);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col = inCol(cat.colours[it.colour] || cat.colours.white, o), stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const n = Math.max(2, Math.min(4, +it.panels || 2)), fr = Math.max(o.mini ? 2 : 4, 55 * s), sa = Math.max(o.mini ? 1.6 : 3, 60 * s);
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="${col.out}" stroke="${stroke}"/>`;
    const pw = (ww - 2 * fr) / n;
    for (let i = 0; i < n; i++) {
      const x = ox + fr + i * pw, y = oy + fr, h2 = hh - 2 * fr;
      out += `<rect x="${x}" y="${y}" width="${pw}" height="${h2}" fill="${col.out}" stroke="${stroke}" stroke-width=".8"/>` + glassRect(x + sa, y + sa, pw - 2 * sa, h2 - 2 * sa, it, stroke);
      const slider = n === 2 ? i === 0 : (n === 3 ? i !== 1 : i === 1 || i === 2);
      if (!o.mini && slider) { const cx = x + pw / 2, cy = y + h2 / 2, d = i < n / 2 ? 1 : -1; out += `<path d="M${cx - 18 * d} ${cy} L${cx + 18 * d} ${cy} m${-6 * d} -6 l${6 * d} 6 l${-6 * d} 6" fill="none" stroke="#24405c" stroke-width="1.4"/>`; }
    }
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }
  function backdoorSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 900), h = clampMM(it.h, 2050);
    const f = fit(w, h, W, H, o), { s, ww, hh, ox, oy } = f;
    const col = inCol(cat.colours[it.colour] || cat.colours.white, o), stroke = isDark(col.out) ? "#0e1114" : "#8e979f";
    const fr = Math.max(o.mini ? 2 : 4, 60 * s), sa = Math.max(o.mini ? 2 : 5, 95 * s);
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="${col.out}" stroke="${stroke}"/>`;
    const x = ox + fr, y = oy + fr, lw = ww - 2 * fr, lh = hh - fr * 1.6;
    out += `<rect x="${x}" y="${y}" width="${lw}" height="${lh}" fill="${col.out}" stroke="${stroke}" stroke-width=".9"/>`;
    const g = (cat.backdoorStyles && cat.backdoorStyles[it.style] || { glazed: .35 }).glazed;
    if (g) out += glassRect(x + sa, y + sa, lw - 2 * sa, (lh - 2 * sa) * g / .7, it, stroke);
    if (g < .6) out += `<rect x="${x + sa}" y="${y + sa + (g ? (lh - 2 * sa) * g / .7 + sa : 0)}" width="${lw - 2 * sa}" height="${Math.max(0, lh - 2 * sa - (g ? (lh - 2 * sa) * g / .7 + sa : 0))}" fill="none" stroke="${isDark(col.out) ? "rgba(255,255,255,.2)" : "rgba(0,0,0,.18)"}" stroke-width="1.2"/>`;
    out += `<rect x="${x + lw - sa * .8}" y="${y + lh * .48}" width="${Math.max(2, sa * .35)}" height="${lh * .08}" rx="1" fill="#c9ced3"/>`;
    if (o.dims) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }
  function customSVG(it, cat, W, H, o = {}) {
    const w = clampMM(it.w, 1000, 100), h = clampMM(it.h, 1000, 100);
    const f = fit(w, h, W, H, o), { ww, hh, ox, oy } = f;
    let out = svgOpen(W, H) + `<rect x="${ox}" y="${oy}" width="${ww}" height="${hh}" fill="#eef0ef" stroke="#8e979f" stroke-dasharray="5 4"/>`;
    if (!o.mini) out += `<text x="${ox + ww / 2}" y="${oy + hh / 2 + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="#5b666c">${String(it.label || "Product").replace(/[<&]/g, "")}</text>`;
    if (o.dims && it.w) out += dims(f, +it.w || w, +it.h || h);
    return out + `</svg>`;
  }

  function inCol(c, o) { return o && o.inside && c.in ? { ...c, out: c.in } : c; }
  /* ---- roofs: a simple elevation of the house with its roof style, to scale-ish ---- */
  function roofSVG(it, cat, W, H, o) {
    const m = it.measure || {}, style = m.style || (it.job && /flat/.test(it.job) ? "flat" : "gable");
    const job = it.job || "", keys = (it.lines || []).map(l => l.key).join(" ");
    const cover = /flat_epdm/.test(keys) ? "#2c2f33" : /flat_grp/.test(keys) ? "#4f5860" : /flat_felt/.test(keys) ? "#34373b" : /slate/.test(keys) ? "#4b5662" : /clay/.test(keys) ? "#a5533a" : "#7d4e3c";
    const course = /flat/.test(style) ? null : /slate/.test(keys) ? "#6b7682" : "#9c6a55";
    const pitch = style === "flat" ? 0 : Math.min(60, Math.max(15, +m.pitch || 35)), tan = Math.tan(pitch * Math.PI / 180);
    const len = +m.length || 8, dep = +m.depth || 7;
    const P = o.mini ? 2 : o.dims ? 26 : 8, B = o.dims ? 34 : P;
    /* house width on screen = gable: depth; hip/flat/leanto: length */
    const span = style === "gable" ? dep : len;
    const rise = style === "flat" ? 0.35 : style === "leanto" ? dep * tan : (dep / 2) * tan;
    const wallH = style === "flat" ? 2.7 : 5.2;
    const totW = span, totH = wallH + rise + (/chimney/.test(job + keys) && style !== "flat" ? 1.2 : 0);
    const sc = Math.min((W - 2 * P) / totW, (H - P - B) / totH);
    const ox = (W - span * sc) / 2, base = H - B, wallTop = base - wallH * sc, roofTop = wallTop - rise * sc;
    const X = v => ox + v * sc, ov = 0.25 * sc;
    let roof = [], out = svgOpen(W, H);
    if (style === "gable") roof = [[X(0) - ov, wallTop], [X(span / 2), roofTop], [X(span) + ov, wallTop]];
    else if (style === "hip") { const r = Math.max(len - dep, 0) / 2; roof = [[X(0) - ov, wallTop], [X(span / 2 - r), roofTop], [X(span / 2 + r), roofTop], [X(span) + ov, wallTop]]; }
    else if (style === "leanto") roof = [[X(0), roofTop], [X(span) + ov, wallTop], [X(0), wallTop]];
    else roof = [[X(0) - ov, wallTop], [X(0) - ov, wallTop - 0.35 * sc], [X(span) + ov, wallTop - 0.35 * sc], [X(span) + ov, wallTop]];
    /* chimney behind the roof */
    if (/chimney/.test(job + keys) && style !== "flat") { const cx = style === "hip" ? X(span * 0.68) : X(span * 0.66), cw = 0.7 * sc, top = roofTop - 1.1 * sc; out += `<rect x="${cx}" y="${top}" width="${cw}" height="${wallTop - top - (wallTop - roofTop) * 0.25}" fill="#b07455" stroke="#2f3337" stroke-width="1.2"/><rect x="${cx - 2}" y="${top - 3}" width="${cw + 4}" height="4" fill="#8a8f94"/>`; }
    /* walls */
    out += `<rect x="${X(0)}" y="${wallTop}" width="${span * sc}" height="${wallH * sc}" fill="#efe6da" stroke="#2f3337" stroke-width="1.4"/>`;
    if (!o.mini) {
      const win = (cx, cy, w, h) => `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" fill="#cfe3ef" stroke="#2f3337" stroke-width="1"/><line x1="${cx}" y1="${cy - h / 2}" x2="${cx}" y2="${cy + h / 2}" stroke="#2f3337" stroke-width=".8"/>`;
      const n = Math.max(1, Math.round(span / 3.5));
      for (let i = 0; i < n; i++) { const cx = X(span * (i + 0.5) / n); if (style !== "flat") out += win(cx, wallTop + wallH * sc * 0.27, 1.1 * sc, 1.0 * sc); out += i === Math.floor(n / 2) && style !== "leanto" ? `<rect x="${cx - 0.45 * sc}" y="${base - 2.05 * sc}" width="${0.9 * sc}" height="${2.05 * sc}" fill="#5a6d7a" stroke="#2f3337" stroke-width="1"/>` : win(cx, base - wallH * sc * (style === "flat" ? 0.55 : 0.3), 1.1 * sc, 1.0 * sc); }
    }
    /* roof covering + tile courses */
    const pts = roof.map(p => p.join(",")).join(" ");
    out += `<polygon points="${pts}" fill="${cover}" stroke="#1f2326" stroke-width="1.4" stroke-linejoin="round"/>`;
    if (course && !o.mini) {
      const step = Math.max(5, 0.32 * sc), ys = [];
      for (let y = wallTop - step; y > roofTop + 2; y -= step) ys.push(y);
      ys.forEach(y => { const xs = []; for (let i = 0; i < roof.length; i++) { const [x1, y1] = roof[i], [x2, y2] = roof[(i + 1) % roof.length]; if ((y - y1) * (y - y2) < 0) xs.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1)); } xs.sort((a, b) => a - b); if (xs.length >= 2) out += `<line x1="${xs[0] + 1}" y1="${y}" x2="${xs[xs.length - 1] - 1}" y2="${y}" stroke="${course}" stroke-width=".9"/>`; });
    }
    /* fascia + gutter */
    if (style !== "leanto") out += `<rect x="${X(0) - ov}" y="${wallTop - 2}" width="${span * sc + 2 * ov}" height="${o.mini ? 2 : 5}" fill="#ffffff" stroke="#2f3337" stroke-width=".8"/>`;
    if (!o.mini && /gutter|fascia|roofline/.test(job + keys)) out += `<rect x="${X(0) - ov}" y="${wallTop + 3}" width="${span * sc + 2 * ov}" height="5" rx="2" fill="#f4f4f4" stroke="#2f3337" stroke-width=".8"/><rect x="${X(span) - 4}" y="${wallTop + 6}" width="4" height="${wallH * sc - 8}" fill="#f4f4f4" stroke="#2f3337" stroke-width=".6"/>`;
    /* dimensions */
    if (o.dims) {
      const lab = style === "gable" ? `${dep} m (gable end)` : `${len} m`;
      out += `<line x1="${X(0)}" y1="${base + 12}" x2="${X(span)}" y2="${base + 12}" stroke="#2f3337" stroke-width="1"/><line x1="${X(0)}" y1="${base + 6}" x2="${X(0)}" y2="${base + 18}" stroke="#2f3337"/><line x1="${X(span)}" y1="${base + 6}" x2="${X(span)}" y2="${base + 18}" stroke="#2f3337"/>`;
      out += `<text x="${(X(0) + X(span)) / 2}" y="${base + 28}" text-anchor="middle" font-size="12" font-weight="700" fill="#2f3337">${lab}</text>`;
      if (style !== "flat") out += `<text x="${X(span) + ov + 6}" y="${wallTop - 6}" font-size="12" font-weight="700" fill="#2f3337">${pitch}°</text>`;
      if (m.area) out += `<text x="${W - 6}" y="${16}" text-anchor="end" font-size="12" font-weight="700" fill="#2f3337">${m.area} ${o.pdf ? "sq m" : "m²"} roof</text>`;
    }
    return out + "</svg>";
  }
  function item(it, cat, W, H, o = {}) {
    if (!it) return "";
    if (it.type === "roof") return roofSVG(it, cat, W, H, o);
    if (it.type === "sash") return sashSVG(it, cat, W, H, o);
    if (it.type === "sliding") return slidingSVG(it, cat, W, H, o);
    if (it.type === "backdoor") return backdoorSVG(it, cat, W, H, o);
    if (it.type === "custom") return customSVG(it, cat, W, H, o);
    if (it.type === "composite") return compositeSVG(it, cat, W, H, o);
    if (it.type === "french") return frenchSVG(it, cat, W, H, o);
    if (it.type === "bifold") return bifoldSVG(it, cat, W, H, o);
    return windowSVG(it, cat, W, H, o);
  }
  g.NLDraw = { roof: roofSVG, item, window: windowSVG, composite: compositeSVG, french: frenchSVG, bifold: bifoldSVG, sash: sashSVG, sliding: slidingSVG, backdoor: backdoorSVG, custom: customSVG, isDark };
})(window);
