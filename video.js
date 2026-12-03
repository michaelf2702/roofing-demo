/* ============================================================================
   PUBLIC VIDEO PAGE: /video
   The 2-minute walkthrough, a "try it yourself" button and a way to get in
   touch. Linked from the outreach email (demo.zelosluxai.com/video).
   Change the contact details below.
   ========================================================================== */
const path = require("path");
const CONTACT = {
  name: "Michael",
  company: "Zeloslux",
  email: process.env.CONTACT_EMAIL || "michael@zelosluxhq.co.uk",
  phone: process.env.CONTACT_PHONE || "07831 662024",
  website: "zelosluxai.com",
  booking: process.env.BOOKING_URL || "https://calendly.com/zelosluxai/30min",
};
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function page() {
  const mail = `mailto:${CONTACT.email}?subject=${encodeURIComponent("Roofing app: let's have a call")}&body=${encodeURIComponent("Hi Michael,\n\nI've watched the video. A good time to ring me is:\n\nMy number:\n\nThanks,\n")}`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The roofing app: 2-minute video · ${esc(CONTACT.company)}</title><meta name="robots" content="noindex">
<style>
*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif;background:#f2f4f3;color:#17222b}
.top{background:#1f3a4d;color:#fff;padding:14px 20px;font-weight:700;letter-spacing:.02em}.top span{color:#e0662b}
main{max-width:980px;margin:0 auto;padding:28px 18px 40px}
h1{font-size:clamp(26px,4.2vw,40px);line-height:1.15;margin:0 0 10px}p.lead{font-size:18px;color:#3d4c59;margin:0 0 20px;max-width:760px}
video{width:100%;border-radius:14px;background:#000;box-shadow:0 10px 30px rgba(0,0,0,.18)}
.btns{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0}
.btn{display:inline-block;padding:14px 20px;border-radius:10px;font-weight:700;font-size:17px;text-decoration:none}
.pri{background:#e0662b;color:#fff}.sec{background:#fff;color:#1f3a4d;border:2px solid #1f3a4d}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:8px}
.card{background:#fff;border-radius:12px;padding:16px 18px;border:1px solid #dde3e5}.card b{display:block;font-size:17px;margin-bottom:4px}
.card span{color:#3d4c59;font-size:15px;line-height:1.45}
.note{font-size:14px;color:#5b6a74;margin-top:26px}
</style></head><body>
<div class="top">${esc(CONTACT.company)} <span>·</span> software for tradespeople</div>
<main>
<h1>Quote, invoice and run every roofing job from your phone</h1>
<p class="lead">A 2-minute walk through a real job: a measured quote, the deposit invoice, the materials order, and the final invoice going out on its own.</p>
<video controls playsinline preload="metadata" poster="/roofing-demo.jpg"><source src="/roofing-demo.mp4" type="video/mp4"></video>
<div class="btns"><a class="btn pri" href="${esc(CONTACT.booking || mail)}" target="_blank" rel="noopener">Book a 15-minute call</a><a class="btn sec" href="/login">Try it yourself</a></div>
<p style="margin:-8px 0 20px;color:#5b6a74">To try it: tap <b>Dan</b> and use the password <b>demo</b>. It's a made-up firm, so press anything you like.</p>
<div class="grid">
 <div class="card"><b>Quotes in minutes</b><span>Type the roof size and pitch. It prices it from your own price list and sends a proper PDF.</span></div>
 <div class="card"><b>Invoices itself</b><span>Deposit when you win the job, final invoice when it's done, reminders if they're late.</span></div>
 <div class="card"><b>Runs the job</b><span>Materials order to your merchant, scaffold and skip, calendar, guarantee and snags.</span></div>
 <div class="card"><b>Your roofers' phones</b><span>Each roofer sees their own day and what's being done. No prices.</span></div>
</div>
<p class="note">${esc(CONTACT.name)} · ${esc(CONTACT.company)} · ${esc(CONTACT.website)}${CONTACT.phone ? " · " + esc(CONTACT.phone) : ""} · <a href="mailto:${esc(CONTACT.email)}">${esc(CONTACT.email)}</a></p>
</main></body></html>`;
}

module.exports = function (app) {
  app.get("/video", (_req, res) => res.send(page()));
  app.get("/roofing-demo.mp4", (_req, res) => res.sendFile(path.join(__dirname, "roofing-demo.mp4")));
  app.get("/roofing-demo.jpg", (_req, res) => res.sendFile(path.join(__dirname, "roofing-demo.jpg")));
};
