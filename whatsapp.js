/* ============================================================================
   WHATSAPP (Meta WhatsApp Cloud API)
   Env: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN,
        WHATSAPP_APP_SECRET (optional, verifies Meta's signature),
        WHATSAPP_GRAPH_VERSION (default v21.0)
   ========================================================================== */
const crypto = require("crypto");
const bot = require("./bot");

const GRAPH = () => `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || "v21.0"}/${process.env.WHATSAPP_PHONE_NUMBER_ID}`;
const configured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
const seen = new Set(); // Meta can deliver the same message more than once

async function graph(body) {
  const res = await fetch(`${GRAPH()}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
    body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
  });
  if (!res.ok) console.error("[whatsapp] send failed", res.status, (await res.text()).slice(0, 400));
  return res.ok;
}
const sendText = (to, text) => graph({ to, type: "text", text: { preview_url: true, body: text.slice(0, 4000) } });
const markRead = id => graph({ status: "read", message_id: id });

/** GET /webhook: Meta's one-off verification handshake */
function verify(req, res) {
  const ok = req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] && req.query["hub.verify_token"] === process.env.WHATSAPP_VERIFY_TOKEN;
  if (ok) return res.status(200).send(req.query["hub.challenge"]);
  res.sendStatus(403);
}

function signatureOk(req) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // optional during setup
  const sig = req.get("x-hub-signature-256") || "";
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(req.rawBody || "").digest("hex");
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

/** POST /webhook: incoming messages. Acknowledge fast, then reply. */
async function receive(req, res) {
  if (!signatureOk(req)) return res.sendStatus(401);
  res.sendStatus(200);
  try {
    for (const entry of req.body.entry || []) for (const ch of entry.changes || []) {
      for (const m of (ch.value && ch.value.messages) || []) {
        if (seen.has(m.id)) continue; seen.add(m.id); if (seen.size > 2000) seen.clear();
        const from = m.from;
        let text = m.type === "text" ? m.text.body : m.type === "button" ? m.button.text : m.type === "interactive" ? (m.interactive.button_reply || m.interactive.list_reply || {}).title : null;
        if (configured()) markRead(m.id).catch(() => {});
        if (!text) { if (configured()) await sendText(from, "Thanks! I can only read text messages at the moment. Send your quote link or type your question."); continue; }
        const replies = await bot.handleMessage(`wa:${from}`, text, { phone: from });
        for (const r of replies) { if (configured()) await sendText(from, r); else console.log(`[whatsapp:not configured] → ${from}:\n${r}\n`); }
      }
    }
  } catch (e) { console.error("[whatsapp] error", e); }
}

module.exports = { verify, receive, sendText, configured };
