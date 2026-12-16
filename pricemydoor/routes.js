/* PriceMyDoor shop: page, checkout and order emails.
   Mounted at /pricemydoor on the demo server for now; moves to pricemydoor.co.uk later.
   Settings (Render environment, all optional):
     PMD_STRIPE_SECRET   Stripe secret key (sk_test_... for testing, sk_live_... when live). Without it: demo checkout, no payment.
     PMD_EMAIL_ADDRESS   Gmail address that sends order emails
     PMD_EMAIL_PASSWORD  Gmail app password for it (never the normal password)
     PMD_ORDERS_TO       where new orders go (Paul's email)
     PMD_BASE_URL        e.g. https://demo.zelosluxai.com (used in Stripe return links)
   The server always recalculates prices from catalog.js; it never trusts the browser's totals. */
const path = require("path");
const C = require("./catalog");

const ORDERS = new Map(); // ref -> order (memory; emails are the record for now)
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const gbp = n => "£" + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

let transport = null;
function mailer() {
  if (transport !== null) return transport;
  const user = (process.env.PMD_EMAIL_ADDRESS || "").trim(), pass = (process.env.PMD_EMAIL_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) return (transport = false);
  try { transport = require("nodemailer").createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } }); }
  catch (e) { console.error("[pmd] mailer", e.message); transport = false; }
  return transport;
}
async function send(to, subject, html) {
  const t = mailer(); if (!t || !to) { console.log("[pmd] email not sent (not set up):", subject); return false; }
  try { await t.sendMail({ from: `PriceMyDoor <${process.env.PMD_EMAIL_ADDRESS}>`, to, subject, html }); return true; }
  catch (e) { console.error("[pmd] email", e.message); return false; }
}
function orderHtml(o, forShop) {
  const rows = o.basket.priced.map((p, i) => {
    const it = o.items[i];
    return `<tr><td style="padding:8px;border-bottom:1px solid #ddd"><b>${esc(p.qty)} × ${esc(p.brand)} ${esc(p.style)}</b><br>
      ${esc(it.w)} × ${esc(it.h)}mm · ${esc(it.colour)} (${esc(p.colourType)}) · glass: ${esc(it.glass || "n/a")} · hardware: ${esc(it.hardware)} · ${esc(it.threshold)} · ${esc(it.hinge)} hinged, opens ${esc(it.opens)}
      ${(it.extras || []).length ? "<br>Extras: " + esc(it.extras.join(", ")) : ""}</td><td style="padding:8px;border-bottom:1px solid #ddd;text-align:right">${gbp(p.total)}</td></tr>`;
  }).join("");
  const c = o.customer;
  return `<div style="font-family:Arial,sans-serif;max-width:640px">
  <h2 style="color:#1e3b33">${forShop ? "New order" : "Thanks for your order"} ${esc(o.ref)}${o.paid ? "" : o.demo ? " (TEST, not paid)" : " (awaiting payment)"}</h2>
  ${forShop ? "" : "<p>We've received your order. We'll check your sizes and confirm your delivery date by email.</p>"}
  <table style="width:100%;border-collapse:collapse">${rows}
  <tr><td style="padding:8px">Delivery (UK mainland)</td><td style="padding:8px;text-align:right">${gbp(o.basket.delivery)}</td></tr>
  <tr><td style="padding:8px"><b>Total inc VAT</b></td><td style="padding:8px;text-align:right"><b>${gbp(o.basket.total)}</b></td></tr></table>
  <h3>Deliver to</h3><p>${esc(c.name)}<br>${esc(c.address)}<br>${esc(c.town)} ${esc(c.postcode)}<br>${esc(c.phone)} · ${esc(c.email)}</p>
  ${c.notes ? `<p><b>Notes:</b> ${esc(c.notes)}</p>` : ""}</div>`;
}

module.exports = (app, express) => {
  const dir = __dirname;
  app.use("/pricemydoor", express.static(dir, { index: "index.html", setHeaders: r => r.setHeader("Cache-Control", "no-cache") }));

  app.post("/pricemydoor/api/checkout", express.json({ limit: "200kb" }), async (req, res) => {
    try {
      const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 20) : [];
      const c = req.body.customer || {};
      const need = ["name", "email", "phone", "address", "town", "postcode"];
      const miss = need.filter(k => !String(c[k] || "").trim());
      if (!items.length) return res.status(400).json({ error: "Your basket is empty" });
      if (miss.length) return res.status(400).json({ error: "Please fill in: " + miss.join(", ") });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) return res.status(400).json({ error: "Please check your email address" });
      if (!c.agree) return res.status(400).json({ error: "Please confirm your measurements and the terms" });
      const basket = C.basketTotal(items); if (!basket.ok) return res.status(400).json({ error: basket.error });
      const ref = "PMD-" + Date.now().toString(36).toUpperCase().slice(-6);
      const customer = {}; need.concat(["notes"]).forEach(k => customer[k] = String(c[k] || "").slice(0, 300));
      const key = process.env.PMD_STRIPE_SECRET;
      const order = { ref, items, customer, basket, created: new Date().toISOString(), paid: false, demo: !key };
      ORDERS.set(ref, order);
      const base = (process.env.PMD_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
      if (!key) { // demo: no payment taken
        send(process.env.PMD_ORDERS_TO, `TEST order ${ref} · ${gbp(basket.total)}`, orderHtml(order, true));
        return res.json({ url: `${base}/pricemydoor/#done-${ref}`, demo: true });
      }
      const f = new URLSearchParams();
      f.append("mode", "payment"); f.append("customer_email", customer.email);
      f.append("success_url", `${base}/pricemydoor/api/paid?ref=${ref}&s={CHECKOUT_SESSION_ID}`);
      f.append("cancel_url", `${base}/pricemydoor/#basket`);
      f.append("metadata[ref]", ref);
      basket.priced.forEach((p, i) => {
        f.append(`line_items[${i}][quantity]`, p.qty); f.append(`line_items[${i}][price_data][currency]`, "gbp");
        f.append(`line_items[${i}][price_data][unit_amount]`, Math.round(p.each * 100));
        f.append(`line_items[${i}][price_data][product_data][name]`, `${p.brand} ${p.style} composite door (${items[i].w} x ${items[i].h}mm, ${items[i].colour})`);
      });
      const d = basket.priced.length;
      f.append(`line_items[${d}][quantity]`, 1); f.append(`line_items[${d}][price_data][currency]`, "gbp");
      f.append(`line_items[${d}][price_data][unit_amount]`, Math.round(basket.delivery * 100));
      f.append(`line_items[${d}][price_data][product_data][name]`, "Delivery, UK mainland");
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" }, body: f });
      const j = await r.json(); if (!r.ok) { console.error("[pmd] stripe", j.error && j.error.message); return res.status(502).json({ error: "Card payment isn't available right now. Please try again shortly." }); }
      order.session = j.id; return res.json({ url: j.url });
    } catch (e) { console.error("[pmd] checkout", e); res.status(500).json({ error: "Something went wrong. Please try again." }); }
  });

  // Stripe sends the customer back here after paying; we check with Stripe before marking it paid.
  app.get("/pricemydoor/api/paid", async (req, res) => {
    const o = ORDERS.get(String(req.query.ref || "")); const key = process.env.PMD_STRIPE_SECRET;
    if (o && key && !o.paid && req.query.s === o.session) {
      try {
        const r = await fetch("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(o.session), { headers: { Authorization: "Bearer " + key } });
        const j = await r.json();
        if (j.payment_status === "paid") {
          o.paid = true;
          send(process.env.PMD_ORDERS_TO, `PAID order ${o.ref} · ${gbp(o.basket.total)}`, orderHtml(o, true));
          send(o.customer.email, `Your PriceMyDoor order ${o.ref}`, orderHtml(o, false));
        }
      } catch (e) { console.error("[pmd] confirm", e.message); }
    }
    res.redirect(302, `/pricemydoor/#done-${encodeURIComponent(String(req.query.ref || ""))}`);
  });
};
