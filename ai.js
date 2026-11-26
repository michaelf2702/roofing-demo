/* ============================================================================
   Small helper for the AI features that write words (never prices):
   invoice wording, tidying voice notes, social media captions.
   Falls back to simple templates when no ANTHROPIC_API_KEY is set.
   ========================================================================== */
const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
const on = () => !!process.env.ANTHROPIC_API_KEY;

async function ask({ system, content, maxTokens = 1200, model }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: model || MODEL(), max_tokens: maxTokens, system, messages: [{ role: "user", content }] }),
  });
  if (!res.ok) throw new Error(`AI service error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
}
/** Pulls the first JSON object/array out of a reply. */
function json(text) {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/); const t = m ? m[1] : text;
  const start = t.search(/[[{]/); if (start < 0) throw new Error("No JSON in reply");
  return JSON.parse(t.slice(start, Math.max(t.lastIndexOf("}"), t.lastIndexOf("]")) + 1));
}

/* ---------- invoice ---------- */
async function draftInvoice({ company, lead, items, paid, notes }) {
  const price = lead.value || 0;
  const fallback = () => {
    const exVat = Math.round(price / 1.2 * 100) / 100;
    return { lines: [{ description: `${require("./trade").key === "roofing" ? "Roofing work: " + (items || "as quoted") : "Supply and fit " + (items || "windows and doors")} at ${lead.address || "your property"}`, qty: 1, unit: exVat }], vatRate: 0.2, less: paid, dueDays: 14,
      notes: (notes ? notes + "\n\n" : "") + "Payment by bank transfer please, quoting the invoice number. Thank you for your custom." };
  };
  if (!on()) return { ...fallback(), ai: false };
  const system = `You write invoices for a UK ${require("./trade").key === "roofing" ? "roofing" : "window and door installation"} company. Reply with JSON only:
{"lines":[{"description":string,"qty":number,"unit":number}],"vatRate":0.2 or 0,"less":number,"dueDays":number,"notes":string}
Rules: "unit" is the price EXCLUDING VAT per unit. The agreed price to the customer INCLUDING VAT is given; unless the installer's notes say otherwise, the lines must add up to exactly that price ex VAT (price / 1.2) and VAT is 20%. "less" is money already paid (deposit etc.). Use the installer's notes for extra lines, discounts, payment terms and wording. Keep descriptions clear and professional, British English. Notes should cover payment terms and bank-transfer reference.`;
  const content = `Company: ${company}\nCustomer: ${lead.name}, ${lead.address || ""}\nWork: ${items || (require("./trade").key === "roofing" ? "roofing work" : "windows and doors")}\nAgreed price inc VAT: £${price}\nAlready paid: £${paid}\nInstaller's notes: ${notes || "(none)"}`;
  try {
    const j = json(await ask({ system, content, maxTokens: 900 }));
    if (!Array.isArray(j.lines) || !j.lines.length) throw new Error("no lines");
    return { lines: j.lines.map(l => ({ description: String(l.description || ""), qty: +l.qty || 1, unit: +l.unit || 0 })), vatRate: j.vatRate === 0 ? 0 : 0.2, less: +j.less || 0, dueDays: +j.dueDays || 14, notes: String(j.notes || ""), ai: true };
  } catch (e) { console.error("[ai] invoice", e.message); return { ...fallback(), ai: false }; }
}

/* ---------- voice notes ---------- */
async function tidyNotes(raw, context = "") {
  const t = String(raw || "").trim(); if (!t) return "";
  if (!on()) return t.charAt(0).toUpperCase() + t.slice(1);
  try {
    return await ask({ system: `You tidy a ${require("./trade").key === "roofing" ? "roofer" : "window fitter"}'s spoken site notes` + " into clear, short notes for a CRM. Keep every fact, measurement and number exactly. Use short lines or bullet points (•). British English. No preamble, just the notes.", content: `${context ? "Customer: " + context + "\n" : ""}Spoken notes: ${t}`, maxTokens: 600 });
  } catch (e) { console.error("[ai] tidy", e.message); return t; }
}

/* ---------- social posts ---------- */
async function caption({ company, town, note, image }) {
  const fallback = `Another happy customer${town ? " in " + town : ""}! ${note ? note.replace(/\.$/, "") + "." : (require("./trade").key === "roofing" ? "Another roof finished this wee" : "New windows and doors fitted this wee")+"k."} Thinking about upgrading your home? Get in touch with ${company} for a free, no-obligation quote. 🏡\n\n${require("./trade").key === "roofing" ? "#Roofing #NewRoof #HomeImprovement" : "#NewWindows #CompositeDoors #HomeImprovement"}${town ? " #" + town.replace(/\W/g, "") : ""} #LocalBusiness`;
  if (!on()) return fallback;
  const content = [];
  if (image) { const m = /^data:(image\/\w+);base64,(.+)$/.exec(image); if (m) content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }); }
  content.push({ type: "text", text: `Company: ${company}\nTown: ${town || ""}\nJob note from the installer: ${note || "(none)"}\nWrite the post.` });
  try {
    return await ask({ system: `You write Facebook and Instagram posts for a local UK ${require("./trade").key === "roofing" ? "roofing company" : "window and door installer"}` + " showing off a finished job. Friendly, proud, not salesy; 2–4 short sentences, one or two emojis at most, a soft call to action, then 5–8 relevant hashtags including the town. Describe only what's in the photo or the note; never invent prices or customer names. Reply with the post text only.", content, maxTokens: 400 });
  } catch (e) { console.error("[ai] caption", e.message); return fallback; }
}

module.exports = { on, ask, json, draftInvoice, tidyNotes, caption };
