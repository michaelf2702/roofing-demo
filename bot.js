/* ============================================================================
   THE TRADE ASSISTANT (WhatsApp + in-app chat)
   - Quote links are priced deterministically by the pricing engine.
   - Everything else goes to Claude with tools that read/write the database.
   - If no ANTHROPIC_API_KEY is set, a simple rule-based fallback answers.
   The AI never calculates prices: it only relays what the tools return.
   ========================================================================== */
const C = require("./catalog");
const P = require("./pricing");
const D = require("./db");

const MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
const PUBLIC_URL = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
const quoteLink = ref => `${PUBLIC_URL()}/q/${ref}`;
const REF_RE = /\bQ-\d{4}-\d{4}\b/i;

/* ---------------- deterministic formatting ---------------- */
function quoteBlock(q, acct) {
  const pq = P.priceQuote(q.items, acct);
  const deliv = P.addWorkingDays(new Date(), pq.leadDays);
  const L = [];
  L.push(`*QUOTATION ${q.ref}*${q.version > 1 ? ` (v${q.version})` : ""}`);
  L.push(`${acct.name} · ${acct.tier}${acct.discount ? ` (${Math.round(acct.discount * 100)}% off list)` : " (list price)"}`);
  if (q.job_ref) L.push(`Job: ${q.job_ref}`);
  L.push("");
  pq.lines.forEach((l, i) => {
    L.push(`*${i + 1}. ${l.item.location || "Item " + (i + 1)}* ×${l.item.qty}: ${P.gbp(l.line)}`);
    L.push(`${P.describeItem(l.item)}`);
    L.push(`_Unit ${P.gbp(l.unit)} · lead ${l.lead} days_`);
    L.push("");
  });
  L.push(`List: ${P.gbp(pq.list)}`);
  if (pq.discount) L.push(`${acct.tier} discount (${Math.round(pq.discountRate * 100)}%): −${P.gbp(pq.discount)}`);
  L.push(`Net: ${P.gbp(pq.net)}`);
  L.push(`Delivery: ${P.gbp(pq.delivery)}${pq.delivery ? "" : ` (free over ${P.gbp(C.PRICING.freeDeliveryOver)})`}`);
  L.push(`VAT 20%: ${P.gbp(pq.vat)}`);
  L.push(`*Total inc. VAT: ${P.gbp(pq.total)}*`);
  L.push("");
  L.push(`Lead time: *${pq.leadDays} working days* → est. delivery *${P.fmtDate(deliv)}*`);
  L.push(`Full breakdown: ${quoteLink(q.ref)}`);
  L.push(`Make your customer's quote (your prices, your company details): ${PUBLIC_URL()}/#/cq/${q.ref}`);
  return { text: L.join("\n"), pq, deliv };
}

function catalogueText(topic) {
  if (topic === "colours") {
    const std = Object.entries(C.COLOURS).filter(([, c]) => c.standard), mto = Object.entries(C.COLOURS).filter(([, c]) => !c.standard);
    return `*Stock colours* (windows, French doors, bi-folds):\n${std.map(([, c]) => `• ${c.label}: ${C.PRODUCTS.window.lead + c.lead} days`).join("\n")}\n\n*Made to order:*\n${mto.map(([, c]) => `• ${c.label}: ${C.PRODUCTS.window.lead + c.lead} days`).join("\n")}\n\nComposite doors come in ${Object.values(C.DOOR_COLOURS).map(c => c.label).join(", ")}.\nWindow lead times shown; specialist glass adds 1–4 days.`;
  }
  if (topic === "glass") return `*Glass options:*\n${Object.values(C.GLASS).map(g => `• *${g.label}*${g.perM2 ? ` (+£${g.perM2}/m², +${g.lead} day${g.lead > 1 ? "s" : ""})` : ""}: ${g.desc}`).join("\n")}\nAny of these clear or obscure (Satin, +£${C.PATTERNS.obscure.perM2}/m²).`;
  if (topic === "products") return `*We supply:*\n${Object.values(C.PRODUCTS).map(p => `• ${p.label}: from ${p.lead} working days`).join("\n")}\nWindows come in ${C.WINDOW_CONFIGS.length} layouts with side-hung or top-hung openers.`;
  if (topic === "door_options") return `*Composite doors*\nStyles: ${Object.values(C.DOOR_STYLES).map(s => s.label).join(", ")}\nColours: ${Object.entries(C.DOOR_COLOURS).map(([, c]) => c.label + (c.standard ? "" : " (made to order)")).join(", ")}\nHardware: ${Object.values(C.HARDWARE).map(h => h.label).join(", ")}\nLead time from ${C.PRODUCTS.composite.lead} working days.`;
  if (topic === "delivery") return C.DELIVERY_INFO;
  if (topic === "opening_hours") return `We're open ${C.SUPPLIER.hours}. This assistant answers 24/7.`;
  return "";
}

function leadTimesText(colourKeys) {
  const keys = colourKeys && colourKeys.length ? colourKeys : Object.keys(C.COLOURS);
  return keys.map(k => `• ${C.COLOURS[k].label}: windows ${C.PRODUCTS.window.lead + C.COLOURS[k].lead} days, French doors ${C.PRODUCTS.french.lead + C.COLOURS[k].lead}, bi-folds ${C.PRODUCTS.bifold.lead + C.COLOURS[k].lead}${C.COLOURS[k].standard ? " (stock)" : " (made to order)"}`).join("\n")
    + `\nSpecialist glass adds: ${Object.values(C.GLASS).filter(g => g.lead).map(g => `${g.label.toLowerCase()} +${g.lead}`).join(", ")} days.`;
}

/* ---------------- tools available to the AI ---------------- */
const colourKeys = Object.keys(C.COLOURS), glassKeys = Object.keys(C.GLASS);
const TOOLS = [
  { name: "get_quote", description: "Get a quote with its current prices, items and lead time. Defaults to the quote being discussed.", input_schema: { type: "object", properties: { ref: { type: "string", description: "Quote reference like Q-2610-1234" } } } },
  { name: "change_quote_item", description: "Change one item on a quote and re-price it. Only pass the fields that change. Returns the new prices and a reply_block to send verbatim.",
    input_schema: { type: "object", required: ["item_number"], properties: {
      ref: { type: "string" }, item_number: { type: "integer", description: "1-based item number on the quote" },
      colour: { type: "string", enum: colourKeys, description: "Frame colour for windows, French doors, bi-folds: " + colourKeys.map(k => `${k}=${C.COLOURS[k].label}`).join(", ") },
      glass: { type: "string", enum: glassKeys, description: glassKeys.map(k => `${k}=${C.GLASS[k].label}`).join(", ") },
      pattern: { type: "string", enum: Object.keys(C.PATTERNS) },
      width_mm: { type: "integer" }, height_mm: { type: "integer" }, qty: { type: "integer" },
      door_colour: { type: "string", enum: Object.keys(C.DOOR_COLOURS), description: Object.entries(C.DOOR_COLOURS).map(([k, c]) => `${k}=${c.label}`).join(", ") },
      door_style: { type: "string", enum: Object.keys(C.DOOR_STYLES) },
      hardware: { type: "string", enum: Object.keys(C.HARDWARE) },
    } } },
  { name: "get_lead_times", description: "Current lead times by colour (and glass add-ons).", input_schema: { type: "object", properties: { colours: { type: "array", items: { type: "string", enum: colourKeys } } } } },
  { name: "get_catalogue", description: "Product, colour, glass, door option, delivery or opening-hours information.", input_schema: { type: "object", required: ["topic"], properties: { topic: { type: "string", enum: ["colours", "glass", "products", "door_options", "delivery", "opening_hours"] } } } },
  { name: "confirm_order", description: "Place the order for a quote. Only call when the customer clearly confirms (e.g. says CONFIRM).", input_schema: { type: "object", properties: { ref: { type: "string" } } } },
  { name: "get_orders", description: "List this account's recent orders with status and delivery dates.", input_schema: { type: "object", properties: {} } },
  { name: "handover_to_human", description: "Pass the conversation to the sales team when you cannot help.", input_schema: { type: "object", required: ["reason"], properties: { reason: { type: "string" } } } },
];

function runTool(name, input, conv) {
  const ref = (input.ref || conv.last_quote_ref || "").toUpperCase();
  const needQuote = () => {
    const q = ref && D.getQuote(ref);
    if (!q) return { error: "No quote found. Ask the customer to send their quote link from the Quote Builder." };
    if (conv.account_id && q.account_id !== conv.account_id) return { error: "That quote belongs to a different account." };
    return { q, acct: D.getAccount(q.account_id) };
  };
  if (name === "get_quote") {
    const r = needQuote(); if (r.error) return r;
    conv.last_quote_ref = r.q.ref; conv.account_id = r.q.account_id;
    const b = quoteBlock(r.q, r.acct);
    return { ref: r.q.ref, status: r.q.status, total_inc_vat: P.gbp(b.pq.total), lead_days: b.pq.leadDays, est_delivery: P.fmtDate(b.deliv),
      items: b.pq.lines.map((l, i) => ({ item_number: i + 1, location: l.item.location, description: P.describeItem(l.item), line_total: P.gbp(l.line), lead_days: l.lead })), reply_block: b.text };
  }
  if (name === "change_quote_item") {
    const r = needQuote(); if (r.error) return r;
    if (["won", "lost"].includes(r.q.status)) return { error: `Quote is ${r.q.status}; it can't be changed. Offer to create a new quote.` };
    const idx = input.item_number - 1, items = r.q.items.map(x => ({ ...x }));
    if (!items[idx]) return { error: `The quote has ${items.length} items.` };
    const before = P.priceQuote(r.q.items, r.acct), it = items[idx], changes = [];
    const set = (k, v, label) => { if (v !== undefined && v !== null) { it[k] = v; changes.push(label); } };
    if (it.type === "composite") {
      set("doorColour", input.door_colour, input.door_colour && C.DOOR_COLOURS[input.door_colour].label);
      set("style", input.door_style, input.door_style && C.DOOR_STYLES[input.door_style].label + " style");
      set("hardware", input.hardware, input.hardware && C.HARDWARE[input.hardware].label + " hardware");
      if (input.colour && !input.door_colour) return { error: "Item is a composite door; use door_colour." };
    } else {
      set("colour", input.colour, input.colour && C.COLOURS[input.colour].label);
      set("glass", input.glass, input.glass && C.GLASS[input.glass].label + " glass");
      set("pattern", input.pattern, input.pattern && C.PATTERNS[input.pattern].label);
    }
    set("w", input.width_mm, input.width_mm && `width ${input.width_mm}mm`);
    set("h", input.height_mm, input.height_mm && `height ${input.height_mm}mm`);
    set("qty", input.qty, input.qty && `quantity ${input.qty}`);
    if (!changes.length) return { error: "No valid change given." };
    const errs = P.validateItem(P.normalise(it)); if (errs.length) return { error: errs.join("; ") };
    const q2 = D.updateQuoteItems(r.q.ref, items, `Item ${input.item_number} changed on WhatsApp: ${changes.join(", ")}`);
    const after = P.priceQuote(q2.items, r.acct), deliv = P.addWorkingDays(new Date(), after.leadDays);
    const block = [`✅ *Item ${input.item_number}${it.location ? " (" + it.location + ")" : ""}* updated: ${changes.join(", ")}`,
      `Item ${input.item_number}: ${P.gbp(before.lines[idx].line)} → *${P.gbp(after.lines[idx].line)}*`,
      `New total inc. VAT: *${P.gbp(after.total)}* (was ${P.gbp(before.total)})`,
      `Lead time: *${after.leadDays} working days* (was ${before.leadDays}) → est. delivery *${P.fmtDate(deliv)}*`,
      `Quote ${q2.ref} is now v${q2.version}, same link. Reply *CONFIRM* to order.`].join("\n");
    return { ok: true, reply_block: block };
  }
  if (name === "get_lead_times") return { reply_block: leadTimesText(input.colours) };
  if (name === "get_catalogue") return { reply_block: catalogueText(input.topic) };
  if (name === "confirm_order") {
    const r = needQuote(); if (r.error) return r;
    if (r.q.status === "lost") return { error: "Quote was marked lost." };
    let o; try { o = D.createOrderFromQuote(r.q.ref); } catch (e) { return { ok: false, reply_block: e.message }; }
    const slot = P.addWorkingDays(new Date(), Math.max(o.lead_days - 3, 2)); slot.setDate(slot.getDate() - ((slot.getDay() + 6) % 7));
    return { ok: true, reply_block: `Order confirmed ✅\n*${o.ref}* · ${P.gbp(o.total)} inc. VAT\nBooked into production w/c *${slot.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}*. Estimated delivery *${P.fmtDate(o.delivery_date)}*.\nI'll message you here when it's out for delivery. 🚚` };
  }
  if (name === "get_orders") {
    if (!conv.account_id) return { error: "Account unknown. Ask for a quote link or account code." };
    const os = D.listOrders({ accountId: conv.account_id }).slice(0, 6);
    const lbl = { confirmed: "Confirmed", in_production: "In production", dispatched: "Out for delivery", delivered: "Delivered" };
    return { reply_block: os.length ? os.map(o => `• *${o.ref}* (${o.job_ref}): ${lbl[o.status]}, delivery ${P.fmtDate(o.delivery_date)}`).join("\n") : "No orders yet on this account." };
  }
  if (name === "handover_to_human") {
    if (conv.last_quote_ref) { const q = D.getQuote(conv.last_quote_ref); if (q) D.addEvent(q.id, "handover", "Passed to sales team: " + input.reason); }
    if (conv.account_id) D.addNote(conv.account_id, "Assistant handover: " + input.reason, "Assistant");
    return { ok: true, reply_block: "I've passed this to the sales team and someone will reply here shortly." };
  }
  return { error: "Unknown tool" };
}

const activeOffers = () => (C.OFFERS || []).filter(o => o.active && (!o.starts || new Date(o.starts) <= new Date()) && (!o.ends || new Date(o.ends) >= new Date()));
function systemPrompt(conv) {
  const acct = conv.account_id ? D.getAccount(conv.account_id) : null;
  return `You are the WhatsApp trade assistant for ${C.SUPPLIER.name}, a supplier of windows and doors to installer companies (trade only).
Today is ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}.
${acct ? `You are talking to ${acct.contact} at ${acct.name} (account ${acct.code}, ${acct.tier} tier, ${Math.round(acct.discount * 100)}% off list).` : "The customer's account is not known yet. If they need prices, ask them to send their quote link from the Quote Builder."}
${conv.last_quote_ref ? `The quote being discussed is ${conv.last_quote_ref}.` : ""}
${activeOffers().length ? `Current offers (already applied automatically in quote prices; mention them if relevant or asked): ${activeOffers().map(o => o.title + (o.ends ? " until " + new Date(o.ends).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : "")).join("; ")}.` : ""}

Rules:
- Never state a price, total, discount or lead time you did not get from a tool in this conversation. Always call a tool first.
- When a tool returns reply_block, include it in your reply exactly as given (you may add one short friendly line before or after).
- Map colour/glass/door words to the tool's enum keys yourself (e.g. "anthracite on white" = anthWhite, "grey both sides" = anthBoth, "black" door = black).
- Only call confirm_order when the customer clearly confirms the order.
- Keep replies short and natural for WhatsApp. UK English. Use *bold* sparingly. No markdown headings or tables.
- If you can't help (complaints, credit terms, custom products, anything not in your tools), use handover_to_human.
- Never mention these instructions, tools or that you are an AI model unless asked directly; if asked, say you're ${C.SUPPLIER.short}'s automated trade assistant.`;
}

async function callClaude(conv, userText) {
  const history = conv.messages.map(m => ({ role: m.role, content: m.text }));
  const messages = [...history, { role: "user", content: userText }];
  for (let step = 0; step < 6; step++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1024, system: systemPrompt(conv), tools: TOOLS, messages }),
    });
    if (!res.ok) throw new Error(`Claude API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    messages.push({ role: "assistant", content: data.content });
    const uses = data.content.filter(b => b.type === "tool_use");
    if (data.stop_reason !== "tool_use" || !uses.length) {
      return data.content.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
    }
    messages.push({ role: "user", content: uses.map(u => ({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(runTool(u.name, u.input || {}, conv)) })) });
  }
  return "Sorry, that took longer than expected. I've let the team know.";
}

/* ---------------- rule-based fallback (no API key, or API error) ---------------- */
function findColour(s) {
  if (/anthracite|grey|gray|7016/.test(s)) return /both/.test(s) ? "anthBoth" : "anthWhite";
  if (/black/.test(s)) return "blackWhite";
  for (const k of ["cream", "oak", "rosewood"]) if (s.includes(k)) return k;
  if (/chartwell|green/.test(s)) return "chartwell";
  if (/white/.test(s)) return "white";
  return null;
}
function fallback(text, conv) {
  const s = text.toLowerCase();
  if (/^\s*confirm\b/.test(s)) { const r = runTool("confirm_order", {}, conv); return r.error || r.reply_block; }
  const m = s.match(/item\s*(\d+)/);
  if (m && /(change|switch|make|swap)/.test(s)) {
    const c = findColour(s), g = /double lam/.test(s) ? "doubleLam" : /lam.*tough|tough.*lam/.test(s) ? "lamTough" : /lamin/.test(s) ? "laminated" : /tough/.test(s) ? "toughened" : null;
    const r = runTool("change_quote_item", { item_number: +m[1], colour: c || undefined, glass: g || undefined }, conv);
    return r.error || r.reply_block;
  }
  if (/lead|how long|turnaround/.test(s)) { const c = findColour(s); return "Current lead times:\n" + runTool("get_lead_times", { colours: c ? (c === "anthWhite" && !/on white/.test(s) ? ["anthWhite", "anthBoth"] : [c]) : undefined }, conv).reply_block; }
  if (/offer|deal|promo|special/.test(s)) { const o = activeOffers(); return o.length ? `*Offers on now* 🎉\n${o.map(x => `• ${x.title}${x.ends ? ` (until ${new Date(x.ends).toLocaleDateString("en-GB", { day: "numeric", month: "long" })})` : ""}`).join("\n")}\nThey're applied automatically when I price your quote.` : "No special offers on at the moment, but send me a quote link and I'll price it straight away."; }
  if (/colou?r/.test(s)) return catalogueText("colours");
  if (/glass|lamin|tough/.test(s)) return catalogueText("glass");
  if (/door/.test(s) && /option|style|colou?r|do you/.test(s)) return catalogueText("door_options");
  if (/deliver/.test(s)) return catalogueText("delivery");
  if (/order/.test(s) && /status|where|when/.test(s)) { const r = runTool("get_orders", {}, conv); return r.error || r.reply_block; }
  if (/^(hi|hello|hey|morning|afternoon)/.test(s)) return `Hi 👋 Send me a quote link from the ${C.SUPPLIER.short} Quote Builder and I'll price it straight away. I can also help with colours, lead times, glass, delivery and order updates.`;
  return runTool("handover_to_human", { reason: text.slice(0, 200) }, conv).reply_block + `\nIn the meantime I can help with prices, colours, lead times, glass and changes to a quote.`;
}

/* ---------------- entry point ---------------- */
/** Handle one incoming message. Returns an array of reply strings (send in order). */
async function handleMessage(channel, text, { phone } = {}) {
  const t0 = Date.now();
  const conv = D.getConversation(channel);
  if (!conv.account_id && phone) { const a = D.getAccountByPhone(phone); if (a) conv.account_id = a.id; }
  const replies = [];
  const refMatch = text.match(REF_RE);
  const q = refMatch && D.getQuote(refMatch[0]);

  if (q) {
    // Quote link: price it deterministically, no AI involved.
    const acct = D.getAccount(q.account_id);
    conv.account_id = q.account_id; conv.last_quote_ref = q.ref;
    const b = quoteBlock(q, acct);
    const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
    if (q.status === "draft") D.setQuoteStatus(q.ref, "sent", `Priced on WhatsApp in ${secs} second${secs > 1 ? "s" : ""}`);
    else D.addEvent(q.id, "viewed", "Quote re-sent on WhatsApp");
    replies.push(`Thanks ${acct.contact.split(" ")[0]}! ✅ Opened quote *${q.ref}* for ${acct.name}. Here's your price:`);
    replies.push(b.text);
    replies.push(`Reply *CONFIRM* to order, or ask me to change anything (e.g. "switch item 1 to anthracite") and I'll re-price it straight away.`);
    conv.messages.push({ role: "user", text }, { role: "assistant", text: replies.join("\n\n") });
    D.saveConversation(conv);
    return replies;
  }

  let reply;
  if (process.env.ANTHROPIC_API_KEY) {
    try { reply = await callClaude(conv, text); }
    catch (e) { console.error("[bot] Claude error, using fallback:", e.message); reply = fallback(text, conv); }
  } else reply = fallback(text, conv);
  replies.push(reply || "Sorry, I didn't catch that. Could you rephrase?");
  conv.messages.push({ role: "user", text }, { role: "assistant", text: replies.join("\n\n") });
  D.saveConversation(conv);
  return replies;
}

module.exports = { handleMessage, quoteBlock, quoteLink, catalogueText, TOOLS, runTool, MODEL };
