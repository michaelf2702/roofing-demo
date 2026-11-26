/* Privacy policy and data deletion pages (Meta needs these links to publish the app). */
const C = require("./catalog");
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ${C.SUPPLIER.name}</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:720px;margin:0 auto;padding:32px 18px;color:#1d2a33;background:#f7f8f6}h1{font-size:28px;margin:0 0 6px}h2{font-size:19px;margin:26px 0 6px}p,li{color:#33424c}small{color:#6a7880}</style></head><body>${body}</body></html>`;
const updated = "20 October 2026";
module.exports = app => {
  app.get("/privacy", (_req, res) => res.send(page("Privacy policy", `
<h1>Privacy policy</h1><small>${C.SUPPLIER.name} trade platform · last updated ${updated}</small>
<p>This is a demonstration trade platform. It is used to show window and door suppliers how quoting, ordering, WhatsApp pricing and installer tools can work. The products, prices and most accounts in it are made up.</p>
<h2>What we collect</h2><ul>
<li>Messages you send to our WhatsApp number, and your WhatsApp phone number, so the assistant can reply.</li>
<li>Details you type into the app or an enquiry form: names, phone numbers, email addresses, addresses, notes and photos.</li>
<li>Emails in a connected mailbox, if the business using the app connects one.</li>
<li>Posts and photos the business chooses to publish to its own Facebook Page or Instagram account.</li></ul>
<h2>How we use it</h2><p>Only to run the features you use: replying to messages, pricing quotes, managing jobs, sending the emails and posts you ask for. We do not sell data or use it for advertising.</p>
<h2>Who processes it</h2><p>The app runs on Render (hosting). Messages may be processed by Anthropic (AI replies), Meta (WhatsApp, Facebook and Instagram) and Replicate (visualiser images), only to provide those features.</p>
<h2>How long we keep it</h2><p>Demo data is reset from time to time. Anything else is kept only while it is needed for the feature it was collected for.</p>
<h2>Your rights</h2><p>You can ask to see, correct or delete your data at any time. See <a href="/data-deletion">data deletion</a> or email the contact below.</p>
<h2>Contact</h2><p>Zeloslux · ${process.env.PRIVACY_EMAIL || process.env.EMAIL_ADDRESS || "see the contact details on our Facebook Page"}</p>`)));
  app.get("/data-deletion", (_req, res) => res.send(page("Data deletion", `
<h1>Deleting your data</h1><small>${C.SUPPLIER.name} trade platform</small>
<p>To have your data deleted (for example your WhatsApp number and messages), send the word <b>DELETE</b> to our WhatsApp number, or email ${process.env.PRIVACY_EMAIL || process.env.EMAIL_ADDRESS || "the contact on our Facebook Page"} with your phone number.</p>
<p>We delete it within 30 days and confirm when it is done.</p>`)));
};
