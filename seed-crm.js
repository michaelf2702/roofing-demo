/* ============================================================================
   Demo data for the installer CRM v2 (fictional people, 07700 900xxx numbers,
   @example.com emails so nothing is ever really sent to them).
   Runs once, the first time v2 starts, even on an existing database.
   ========================================================================== */
const D = require("./db");
const P = require("./pricing");
const CRM = require("./crm");
const db = D.db;

const DEMO = process.env.DEMO === "1"; // demo customers for showing the app (never on Paul's live app)
module.exports = function seedCrm({ seedInbox } = {}) {
  const seeded = CRM.kvGet("crm_version") === "2" && (!DEMO || db.prepare("SELECT COUNT(*) AS n FROM leads").get().n > 0);
  const DAY = 864e5, now = Date.now();
  let s = 7311; const rnd = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const pick = a => a[Math.floor(rnd() * a.length)];
  // keep made-up activity inside working hours and never in the future
  const wh = t => { const d = new Date(t); const h = d.getHours(); if (h < 8 || h >= 18) d.setHours(8 + ((h * 7 + d.getMinutes()) % 10)); return Math.min(d.getTime(), now - 20 * 6e4); };
  const ago = (d, h = 0) => new Date(wh(now - d * DAY - h * 36e5)).toISOString();
  const ahead = (d, hour = 10, min = 0) => { const x = new Date(now + d * DAY); x.setHours(hour, min, 0, 0); return x.toISOString(); };

  /* roofing jobs: built from the trade's job types and the roof measurements */
  const T = require("./trade"), RB = require("./roofbook");
  const roof = (job, location, m, extra = []) => () => {
    const me = RB.measure(m), book = RB.list(), J = T.jobs[job];
    const lines = J.lines.map(k => ({ key: k, qty: RB.qtyFor(k, book[k].unit, me, J.kind) })).filter(l => l.qty > 0).concat(extra.map(([k, q]) => ({ key: k, qty: q })));
    return { type: "roof", location, job, measure: m, lines };
  };
  const ITEMS = {
    reroofSemi: roof("reroof_tiles", "Main roof", { style: "gable", length: 8.5, depth: 7, pitch: 35 }),
    reroofHip: roof("reroof_tiles", "Main roof", { style: "hip", length: 10, depth: 7.5, pitch: 30 }),
    slate: roof("reroof_slate", "Main roof", { style: "gable", length: 7.2, depth: 6.8, pitch: 40 }, [["lead_flashing", 6]]),
    flatGarage: roof("flat_epdm", "Garage", { style: "flat", length: 5.5, depth: 3, pitch: 0 }),
    flatExt: roof("flat_grp", "Kitchen extension", { style: "flat", length: 4.2, depth: 3.6, pitch: 0 }, [["flat_insulation", 15.1]]),
    roofline: roof("roofline", "Front and back", { style: "gable", length: 8.5, depth: 7, pitch: 35 }),
    chimney: roof("chimney", "Chimney stack", { style: "gable", length: 8, depth: 7, pitch: 35 }, [["chimney_cowl", 1]]),
    repair: roof("repair", "Rear slope", { style: "gable", length: 8, depth: 7, pitch: 35 }, [["tile_replace", 12], ["ridge_repoint", 4]]),
  };
  const KIT = { "Re-roof (tiles)": ["reroofSemi", "reroofHip"], "Re-roof (slate)": ["slate"], "Flat roof": ["flatGarage", "flatExt"], Roofline: ["roofline"], Guttering: ["roofline"], Chimney: ["chimney"], "Roof repair": ["repair"], "Lead work": ["chimney"] };
  const EST = { "Re-roof (tiles)": 9000, "Re-roof (slate)": 11000, "Flat roof": 2800, "Roof repair": 450, Chimney: 1400, Roofline: 2600, Guttering: 900, "Lead work": 700, "Velux / roof windows": 1200, "Insurance work": 2000 };
  const PROS = ["appointment", "quoted", "fu1", "fu2", "fu3"];
  const INST = ["survey", "order", "in_stock", "date_confirmed", "completed", "snags"];
  const PAY = ["invoice", "check_payment", "payment_plan", "complete"];

  /** Walks a customer through every earlier stage so the timeline looks real. */
  function path(target, hasQuote) {
    if (target === "enquiry") return [];
    if (PROS.includes(target)) return PROS.slice(0, PROS.indexOf(target) + 1);
    if (target === "on_hold") return ["appointment", "quoted", "fu1", "fu2", "on_hold"];
    if (target === "lost") return hasQuote ? ["appointment", "quoted", "fu1", "lost"] : ["appointment", "lost"];
    const pre = ["appointment", "quoted", "fu1"];
    if (INST.includes(target)) return [...pre, ...INST.slice(0, INST.indexOf(target) + 1).filter(x => x !== "snags" || target === "snags")];
    return [...pre, "survey", "order", "in_stock", "date_confirmed", "completed", ...PAY.slice(0, PAY.indexOf(target) + 1)];
  }

  let phoneN = 100;
  function make(acct, users, x) {
    const [first, last] = [x.name.split(" ")[0], x.name.split(" ").pop()];
    const createdDays = x.days + (x.stage === "enquiry" ? 0 : x.span || (4 + Math.floor(rnd() * 8)));
    const created = ago(createdDays, 2 + rnd() * 5);
    const sales = users.find(u => u.role === "Sales") || users[0], fitter = users.filter(u => u.role === "Fitter");
    const l = CRM.createLead(acct.id, { name: x.name, phone: `07700 900${String(phoneN++).padStart(3, "0")}`, email: `${first.toLowerCase().replace(/[^a-z]/g, "")}.${last.toLowerCase().replace(/[^a-z]/g, "")}@example.com`,
      address: acct.town ? `${x.street}, ${acct.town}` : x.street, postcode: x.postcode || "", source: x.source, interests: x.interests, board: x.board, supplier_name: x.supplier, owner_id: sales && sales.id, note: x.note && !x.noteType && !x.noteLate ? x.note : "" }, { at: created });
    const row = CRM.rawLead(l.ref);
    CRM.setCols(row.id, { value: x.interests.reduce((t, i) => t + (EST[i] || 0), 0) || 2500 });
    if (x.board === "other") {
      const stages = ["o_requested", "o_quoted", "o_ordered", "o_delivered", "o_fitted", "o_complete"];
      const idx = stages.indexOf(x.stage);
      stages.slice(1, idx + 1).forEach((st, i) => CRM.setStage(l.ref, st, { at: ago(x.days + (idx - 1 - i) * 3, 1), quiet: true }));
      if (x.value) CRM.setCols(row.id, { value: x.value });
      if (x.note) CRM.addEvent(row.id, "note", x.note, ago(x.days, 0.5));
      CRM.setCols(row.id, { updated_at: ago(x.days, rnd() * 3) });
      return;
    }
    const items = x.items || (x.stage === "enquiry" || x.stage === "appointment" || (x.stage === "lost" && !x.withQuote) ? null : x.interests.flatMap(t => KIT[t] ? [pick(KIT[t])] : []));
    const steps = path(x.stage, !!(items && items.length));
    const stageTime = ago(x.days, 1);
    const t0 = new Date(created).getTime(), t1 = new Date(stageTime).getTime();
    steps.forEach((st, i) => {
      const at = new Date(wh(t0 + (t1 - t0) * ((i + 1) / steps.length))).toISOString();
      if (st === "appointment") {
        const ap = x.appt || (() => { const d = new Date(new Date(at).getTime() + 2 * DAY); d.setHours(9 + Math.floor(rnd() * 9), rnd() < 0.5 ? 0 : 30, 0, 0); return d.toISOString(); })();
        CRM.setCols(row.id, { appointment_at: ap });
        CRM.addEvent(row.id, "appointment", `Survey & measure booked for ${CRM.fmtWhen(ap)}`, at);
      }
      if (st === "quoted" && items && items.length) {
        const q = D.createQuote({ accountId: acct.id, jobRef: `${last} – ${x.street}`, items: items.map(k => typeof k === "string" ? ITEMS[k]() : k), status: "draft", at });
        D.setQuoteStatus(q.ref, "sent", "Quote sent");
        db.prepare("UPDATE quote_events SET created_at = ? WHERE quote_id = ? AND type = 'sent'").run(new Date(new Date(at).getTime() + 6e4).toISOString(), q.id);
        db.prepare("UPDATE quotes SET updated_at = ?, last_activity = ? WHERE id = ?").run(at, at, q.id);
        const sp = CRM.suggestedPrice(acct.id, q.ref);
        CRM.setCols(row.id, { quote_ref: q.ref, value: Math.round(sp.price * (x.priceAdj || 1) / 10) * 10 });
        CRM.addEvent(row.id, "quote", `Quote ${q.ref} saved`, at);
      }
      if (st === "survey" && x.signed) {
        CRM.setCols(row.id, { proposal_token: require("crypto").randomBytes(16).toString("hex"), signed_at: at, signed_name: x.name });
        CRM.addEvent(row.id, "won", `Proposal signed online by ${x.name}`, at);
      }
      if (st === "order" && row.quote_ref !== undefined) {
        const r = CRM.rawLead(l.ref);
        if (r.quote_ref) {
          const spec = CRM.defaultSpec(l.ref);
          spec.sentAt = at;
          const o = D.createOrderFromQuote(r.quote_ref, at, "confirmed", spec);
          CRM.setCols(row.id, { order_spec: JSON.stringify(spec) });
          CRM.addEvent(row.id, "order", `Materials order ${o.ref} sent to the merchant`, at);
          const ost = INST.indexOf(x.stage) > 1 || PAY.includes(x.stage) ? "delivered" : x.orderStatus || "confirmed";
          const deliv = ost === "delivered" ? new Date(Math.min(now - DAY, new Date(at).getTime() + 10 * DAY)).toISOString() : x.delivery || ahead(8, 8);
          db.prepare("UPDATE orders SET status = ?, delivery_date = ?, updated_at = ? WHERE id = ?").run(ost, deliv, at, o.id);
          if (ost !== "confirmed") CRM.addEvent(row.id, "order", `Merchant: materials ${o.ref} ${{ in_production: "being picked", dispatched: "out for delivery", delivered: "delivered to site" }[ost]}`, ost === "delivered" ? deliv : at);
        }
      }
      CRM.setStage(l.ref, st, { at, quiet: true, reason: x.reason });
    });
    if (x.note && (x.noteType || x.noteLate)) CRM.addEvent(row.id, x.noteType || "note", x.note, ago(x.days, 0.4));
    if (x.fit !== undefined) {
      const fd = x.fit >= 0 ? ahead(x.fit, 8) : ago(-x.fit);
      CRM.setCols(row.id, { fit_date: fd, fitter_id: (fitter[x.fitterIdx || 0] || {}).id || null });
      CRM.addEvent(row.id, "appointment", `Roofing job booked to start ${CRM.fmtDay(fd)}`, x.fit >= 0 ? ago(x.days, 0.8) : ago(-x.fit + 4, 1));
    }
    if (x.access) CRM.setCols(row.id, { access_notes: x.access });
    if (x.snags) { x.snags.forEach(t => db.prepare("INSERT INTO snags (lead_id, text, created_at) VALUES (?,?,?)").run(row.id, t, ago(x.days, 0.6))); if (x.snagVisit !== undefined) CRM.setCols(row.id, { snag_visit: ahead(x.snagVisit, 10) }); }
    if (x.fensaDone) CRM.setCols(row.id, { fensa_ref: `GTEE-${Math.floor(1000 + rnd() * 8999)}`, fensa_done_at: ago(Math.max(0, x.days - 3)) });
    if (x.fensaIn !== undefined) CRM.setCols(row.id, { fensa_due: ahead(x.fensaIn, 17) });
    const value = CRM.rawLead(l.ref).value;
    if (x.deposit) db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, paid_at, method, created_at) VALUES (?,?,?,?,?,?,?)").run(row.id, "Deposit", Math.round(value * 0.25), ago(x.days + 2), ago(x.days + 2), "Bank transfer", ago(x.days + 2));
    if (x.plan) {
      const dep = Math.round(value * 0.25), left = value - dep, n = x.plan.n, each = Math.round(left / n * 100) / 100;
      for (let i = 0; i < n; i++) { const due = new Date(now + (x.plan.first + i * 30) * DAY).toISOString(); const paid = i < x.plan.paid; db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, paid_at, method, created_at) VALUES (?,?,?,?,?,?,?)").run(row.id, `Instalment ${i + 1} of ${n}`, i === n - 1 ? Math.round((left - each * (n - 1)) * 100) / 100 : each, due, paid ? due : null, paid ? "Standing order" : null, ago(x.days)); }
      CRM.addEvent(row.id, "payment", `Payment plan set up: ${n} monthly instalments`, ago(x.days, 0.5));
    }
    if (x.paidAll) db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, paid_at, method, created_at) VALUES (?,?,?,?,?,?,?)").run(row.id, "Balance", value - Math.round(value * 0.25), ago(x.days), ago(x.days), "Bank transfer", ago(x.days));
    if (x.invoice) {
      const inv = CRM.saveInvoice(l.ref, { lines: [{ description: `Roofing work as quoted at ${x.street}${acct.town ? ", " + acct.town : ""}`, qty: 1, unit: Math.round(value / 1.2 * 100) / 100 }], less: x.deposit ? Math.round(value * 0.25) : 0, dueDays: 14, notes: require("./autoinv").payNote(require("./jjco").get(acct.id)), kind: "final", auto: true });
      const d = { ...inv.data, dueDate: new Date(new Date(ago(x.days + 1)).getTime() + 14 * DAY).toISOString() };
      db.prepare("UPDATE invoices SET created_at = ?, sent_at = ?, data = ? WHERE id = ?").run(ago(x.days + 1), x.invoice === "sent" ? ago(x.days) : null, JSON.stringify(d), inv.id);
      if (x.invoice === "sent") { const due = value - (x.deposit ? Math.round(value * 0.25) : 0); db.prepare("INSERT INTO payments (lead_id, label, amount, due_date, created_at) VALUES (?,?,?,?,?)").run(row.id, "Balance", due, d.dueDate, ago(x.days + 1)); CRM.addEvent(row.id, "invoice", `Invoice ${inv.number} emailed to the customer automatically`, ago(x.days)); }
    }
    if (x.review) CRM.setCols(row.id, { review_sent_at: ago(x.days) });
    CRM.setCols(row.id, { updated_at: ago(x.days, rnd() * 3) });
    return l.ref;
  }

  const CHORLEY = [
    // Enquiries & quotes
    { name: "Sarah Whitfield", street: "14 Westminster Road, Preston", postcode: "PR1 4JF", interests: ["Re-roof (tiles)"], source: "Website form", stage: "enquiry", days: 0, note: "Website form: tiles slipping on the back, thinks it needs a full re-roof. Semi-detached. Best to call after 5pm." },
    { name: "Imran Choudhry", street: "3 Bare Lane, Preston", interests: ["Flat roof"], source: "Facebook", stage: "enquiry", days: 1, note: "Garage flat roof leaking into the garage. Wants EPDM, saw our post." },
    { name: "Pat & Gordon Leigh", street: "27 Torrisholme Road, Blackburn", interests: ["Roof repair"], source: "Checkatrade", stage: "enquiry", days: 2, note: "Checkatrade lead. Water coming through the bedroom ceiling after the storm." },
    { name: "Becky Ashworth", street: "61 Lancaster Road, Preston", interests: ["Roofline", "Guttering"], source: "Instagram", stage: "appointment", days: 2, appt: ahead(1, 16), note: "Wants white fascias, soffits and new guttering all round. Detached." },
    { name: "Martin Kay", street: "8 Thornton Road, Preston", interests: ["Re-roof (slate)"], source: "Google", stage: "appointment", days: 1, appt: ahead(3, 11), note: "1930s semi, original slate. Wants it done properly in natural slate." },
    { name: "Helen Rigby", street: "19 Watling Street Road, Preston", interests: ["Re-roof (tiles)"], source: "Website", stage: "quoted", days: 1, items: ["reroofSemi"], note: "Measured up. Comparing with two other roofers. Quote sent by email." },
    { name: "Joanne Fisher", street: "5 Garstang Lane, Garstang", interests: ["Flat roof"], source: "Facebook", stage: "quoted", days: 2, items: ["flatExt"], note: "Kitchen extension, wants GRP with insulation before winter." },
    { name: "Tony Marsden", street: "42 Bolton Road, Chorley", interests: ["Chimney"], source: "Repeat customer", stage: "quoted", days: 4, items: ["chimney"], note: "We did his garage roof in 2023. Chimney needs repointing and new flashing." },
    { name: "Daniel & Amy Shaw", street: "88 Regent Road, Preston", interests: ["Re-roof (tiles)", "Roofline"], source: "Leaflet", stage: "fu1", days: 5, items: ["reroofHip", "roofline"], note: "Called, no answer. Left a voicemail.", noteType: "call" },
    { name: "Linda Gaskell", street: "12 Woodhill Lane, Preston", interests: ["Flat roof"], source: "Google", stage: "fu1", days: 2, items: ["flatGarage"], note: "Spoke to Linda. Waiting to hear back from her husband.", noteType: "call" },
    { name: "Steve Barlow", street: "33 Oxcliffe Road, Chorley", interests: ["Re-roof (tiles)"], source: "Checkatrade", stage: "fu2", days: 8, items: ["reroofSemi"], note: "Says we're £600 more than another quote. Explained the dry ridge and 10 year guarantee.", noteType: "call" },
    { name: "Margaret Unsworth", street: "7 Bold Street, Chorley", interests: ["Roofline"], source: "Referral", stage: "fu3", days: 6, items: ["roofline"], note: "Wants to wait until the new year.", noteType: "call" },
    { name: "Carl Jennings", street: "52 Preston New Road, Blackburn", interests: ["Re-roof (tiles)"], source: "Google", stage: "on_hold", days: 12, items: ["reroofHip"], note: "Waiting on an insurance decision. Call back in January.", noteType: "call" },
    { name: "Jason Moss", street: "18 Balmoral Road, Preston", interests: ["Flat roof"], source: "Google", stage: "lost", days: 6, withQuote: true, items: ["flatGarage"], reason: "Went with another company" },
    { name: "Eileen Crook", street: "4 Low Lane, Preston", interests: ["Velux / roof windows"], source: "Leaflet", stage: "lost", days: 12, reason: "Postponed / not going ahead" },
    { name: "Gary Fenton", street: "5 Ribbleton Lane, Preston", interests: ["Re-roof (tiles)"], source: "Website", stage: "lost", days: 4, withQuote: true, items: ["reroofSemi"], reason: "Went with another company" },
    { name: "Sue Marland", street: "23 Whalley Road, Blackburn", interests: ["Flat roof"], source: "Facebook", stage: "lost", days: 9, withQuote: true, items: ["flatGarage"], reason: "Price too high" },
    { name: "Dave & Lisa Crompton", street: "8 Wigan Road, Leyland", interests: ["Roofline"], source: "Checkatrade", stage: "lost", days: 15, withQuote: true, items: ["roofline"], reason: "Went with another company" },
    { name: "Harry Bamber", street: "40 Station Road, Chorley", interests: ["Re-roof (slate)"], source: "Google", stage: "lost", days: 21, reason: "Postponed / not going ahead" },
    { name: "Joanne Pickup", street: "17 Moor Lane, Preston", interests: ["Roof repair"], source: "Website", stage: "lost", days: 26, reason: "No reply after follow-ups" },
    { name: "Ian Duckworth", street: "2 Park Road, Blackburn", interests: ["Chimney"], source: "Leaflet", stage: "lost", days: 33, withQuote: true, items: ["chimney"], reason: "Price too high" },
    { name: "Karen Holt", street: "66 Church Street, Garstang", interests: ["Flat roof"], source: "Facebook", stage: "lost", days: 41, withQuote: true, items: ["flatExt"], reason: "Went with another company" },
    { name: "Mike Entwistle", street: "12 Bury Road, Leyland", interests: ["Re-roof (tiles)"], source: "Checkatrade", stage: "lost", days: 52, withQuote: true, items: ["reroofHip"], reason: "Price too high" },
    { name: "Angela Riley", street: "9 Fulwood Row, Preston", interests: ["Roofline"], source: "Instagram", stage: "lost", days: 64, reason: "No reply after follow-ups" },
    { name: "Phil Haworth", street: "31 Darwen Street, Blackburn", interests: ["Re-roof (tiles)"], source: "Google", stage: "lost", days: 77, withQuote: true, items: ["reroofSemi"], reason: "Went with another company" },
    { name: "Tracey Ashton", street: "4 Croston Road, Chorley", interests: ["Roof repair"], source: "Referral", stage: "lost", days: 95, reason: "Postponed / not going ahead" },
    { name: "Les Greenhalgh", street: "18 Longridge Road, Preston", interests: ["Flat roof"], source: "Website", stage: "lost", days: 120, withQuote: true, items: ["flatGarage"], reason: "Price too high" },
    { name: "Bev Kershaw", street: "7 Blackburn Road, Longridge", interests: ["Chimney"], source: "Google", stage: "lost", days: 150, reason: "Went with another company" },
    // Jobs
    { name: "Kevin O'Neill", street: "21 Ackenthwaite Road, Blackburn", interests: ["Re-roof (tiles)"], source: "Website", stage: "survey", days: 0, items: ["reroofSemi"], signed: true, deposit: true, appt: ahead(2, 9, 30), note: "Signed the quote online. Deposit paid.", noteLate: true },
    { name: "Rachel Turner", street: "50 Sefton Road, Preston", interests: ["Flat roof"], source: "Facebook", stage: "order", days: 1, items: ["flatGarage"], deposit: true, orderStatus: "confirmed", delivery: ahead(6, 8) },
    { name: "Paul & Sue Hindle", street: "9 Middleton Road, Chorley", interests: ["Re-roof (slate)"], source: "Referral", stage: "order", days: 7, items: ["slate"], deposit: true, orderStatus: "in_production", delivery: ahead(5, 8), fit: 8, fitterIdx: 0 },
    { name: "Gareth Price", street: "16 Main Road, Leyland", interests: ["Roofline"], source: "Google", stage: "order", days: 12, items: ["roofline"], deposit: true, orderStatus: "dispatched", delivery: ahead(1, 8), fit: 3, fitterIdx: 1 },
    { name: "Christine Hall", street: "2 Coastal Road, Preston", interests: ["Flat roof"], source: "Website", stage: "in_stock", days: 2, items: ["flatExt"], deposit: true },
    { name: "Fiona Dickinson", street: "11 Queens Drive, Preston", interests: ["Re-roof (tiles)", "Roofline"], source: "Checkatrade", stage: "date_confirmed", days: 4, items: ["reroofHip", "roofline"], deposit: true, fit: 0, fitterIdx: 1, access: "Scaffold up front and back. Skip on the drive. Dog in the back garden, keep the side gate shut." },
    { name: "Andrew Lomax", street: "45 Brookhouse Road, Longridge", interests: ["Chimney"], source: "Repeat customer", stage: "date_confirmed", days: 5, items: ["chimney"], deposit: true, fit: 2, fitterIdx: 0 },
    { name: "Nicola Bennett", street: "71 Russell Road, Preston", interests: ["Re-roof (tiles)"], source: "Checkatrade", stage: "completed", days: 5, items: ["reroofSemi"], deposit: true, fit: -5, fitterIdx: 0, fensaIn: 25 },
    { name: "Robert Ainsworth", street: "6 Clarendon Road, Blackburn", interests: ["Flat roof"], source: "Referral", stage: "completed", days: 26, span: 30, items: ["flatGarage"], deposit: true, fit: -26, fitterIdx: 1, fensaIn: 4 },
    { name: "Graham Holt", street: "30 Garstang Road, Preston", interests: ["Roofline"], source: "Facebook", stage: "snags", days: 3, items: ["roofline"], deposit: true, fit: -6, fitterIdx: 1, snags: ["Gutter joint dripping over the back door", "Soffit vent cover missing at the front"], snagVisit: 3 },
    // Payment
    { name: "Janet Pilling", street: "14 Euston Road, Preston", interests: ["Re-roof (tiles)"], source: "Google", stage: "invoice", days: 1, span: 40, items: ["reroofSemi"], deposit: true, fit: -3, fensaDone: true },
    { name: "Mark Sutcliffe", street: "77 Princes Crescent, Preston", interests: ["Chimney", "Roof repair"], source: "Referral", stage: "check_payment", days: 17, span: 45, items: ["chimney", "repair"], deposit: true, fit: -19, fensaDone: true, invoice: "sent" },
    { name: "The Okonkwo family", street: "3 Broadway, Preston", interests: ["Re-roof (slate)"], source: "Facebook", stage: "payment_plan", days: 40, span: 30, items: ["slate"], deposit: true, fit: -50, fensaDone: true, plan: { n: 4, first: -33, paid: 1 } },
    { name: "Brian Wood", street: "9 Hall Drive, Chorley", interests: ["Flat roof"], source: "Website", stage: "complete", days: 9, span: 50, items: ["flatExt"], deposit: true, paidAll: true, fit: -20, fensaDone: true, review: true },
    // Subcontract
    { board: "other", name: "Lisa Grant", street: "40 Carr Lane, Middleton", interests: ["Other"], source: "Referral", stage: "o_requested", days: 1, supplier: "Local plasterer", note: "Ceiling needs re-boarding after the leak. Asked the plasterer for a price." },
    { board: "other", name: "Tom Ellis", street: "19 Albert Road, Preston", interests: ["Insurance work"], source: "Google", stage: "o_quoted", days: 3, supplier: "Loss adjuster", value: 2850, note: "Insurance job. Adjuster's figure in: £2,850." },
  ];

  const FIRST = ["Sarah", "James", "Emma", "Mohammed", "Claire", "David", "Laura", "Chris", "Hannah", "Lee", "Zoe", "Ian", "Karen", "Ryan", "Aisha", "Mark"];
  const LAST = ["Wood", "Hargreaves", "Patel", "Brennan", "Firth", "Sutcliffe", "Akhtar", "Nuttall", "Pickles", "Robson", "Ellis", "Bates", "Kerr", "Hirst"];
  const ROADS = ["Moor Lane", "Station Road", "Victoria Street", "Manor Drive", "Church Lane", "Hall Road", "Westfield Avenue", "Queens Road", "Oak Grove", "Mill Street"];
  const TEAM = { FIRM: require("./jjteam").TEAM };
  const PHONES = require("./jjteam").PHONES;

  /* Keep the Chorley fitters busy: at least one booked fitting each, every working day left this week
     (next week from Saturday), so the fitter view, My week and damage reports always have real jobs to show.
     Safe to run again: it only adds a job where a fitter has none that day. */
  function topUpFitterWeek() {
    const acct = D.getAccount("FIRM"); if (!acct || !DEMO) return 0;
    const users = CRM.listUsers(acct.id), fitters = users.filter(u => u.role === "Fitter"); if (!fitters.length) return 0;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dow = today.getDay(); // 0 Sun … 6 Sat
    const days = [];
    if (dow === 0 || dow === 6) { const toMon = dow === 0 ? 1 : 2; for (let k = 0; k < 5; k++) days.push(toMon + k); }
    else for (let k = 0; k <= 5 - dow; k++) days.push(k);
    const POOL = [
      ["Alan & Jean Marsh", "22 Bolton Road, Preston", ["Re-roof (tiles)"], ["reroofSemi"]], ["Priya Shah", "9 Ashfield Avenue, Blackburn", ["Flat roof"], ["flatGarage"]],
      ["Neil Robinson", "15 Lytham Road, Chorley", ["Roofline"], ["roofline"]], ["Claire Hesketh", "4 Moss Lane, Leyland", ["Chimney"], ["chimney"]],
      ["Stuart Lang", "63 Pedder Street, Preston", ["Roof repair"], ["repair"]], ["Diane Croft", "28 Cumberland View, Chorley", ["Flat roof"], ["flatExt"]],
      ["Wayne & Kelly Ince", "11 Bradshaw Street, Blackburn", ["Re-roof (tiles)"], ["reroofHip"]], ["Mohammed Iqbal", "40 Everton Road, Preston", ["Roofline"], ["roofline"]],
      ["Ruth Gillett", "7 Dallas Road, Blackburn", ["Roof repair"], ["repair"]], ["Peter Holden", "52 Bay View Avenue, Garstang", ["Chimney"], ["chimney"]],
      ["Sam & Jo Rigg", "19 Hawthorn Road, Preston", ["Flat roof"], ["flatGarage"]], ["Lorraine Baxter", "3 Grasmere Road, Blackburn", ["Re-roof (slate)"], ["slate"]]];
    const busy = db.prepare("SELECT 1 FROM leads WHERE account_id = ? AND fitter_id = ? AND fit_date >= ? AND fit_date < ? AND stage != 'lost' LIMIT 1");
    let added = 0;
    days.forEach(k => fitters.forEach((f, fi) => {
      const d0 = new Date(today.getTime() + k * DAY), d1 = new Date(d0.getTime() + DAY);
      if (busy.get(acct.id, f.id, d0.toISOString(), d1.toISOString())) return;
      const used = new Set(db.prepare("SELECT name FROM leads WHERE account_id = ?").all(acct.id).map(r => r.name));
      const p = POOL.find(x => !used.has(x[0])) || [`${pick(FIRST)} ${pick(LAST)}`, `${1 + Math.floor(rnd() * 90)} ${pick(ROADS)}`, ["Roof repair"], ["repair"]];
      make(acct, users, { name: p[0], street: p[1], interests: p[2], items: p[3], source: pick(["Google", "Referral", "Facebook", "Checkatrade", "Website"]), stage: "date_confirmed", days: 2 + fi, deposit: true, fit: k, fitterIdx: fi });
      const r = db.prepare("SELECT id FROM leads WHERE account_id = ? AND name = ? ORDER BY id DESC").get(acct.id, p[0]);
      if (r) { const at = new Date(d0); at.setHours(fi ? 8 : 8, fi ? 30 : 0, 0, 0); CRM.setCols(r.id, { fit_date: at.toISOString() }); }
      added++;
    }));
    if (added) console.log(`[demo] added ${added} fitting${added > 1 ? "s" : ""} so both fitters have work every day this week`);
    return added;
  }
  if (seeded) { topUpFitterWeek(); return; }

  for (const acct of D.getAccounts()) {
    if (!CRM.listUsers(acct.id).length) {
      const team = TEAM[acct.code] || [[acct.contact, "Owner"], [`${pick(FIRST)} ${pick(LAST)}`, "Sales"], [`${pick(FIRST)} ${pick(LAST)}`, "Fitter"]];
      team.forEach(([name, role], i) => CRM.addUser(acct.id, { name, role, phone: PHONES[name] || `07700 9008${String(acct.id * 10 + i).padStart(2, "0")}` }));
    }
    const users = CRM.listUsers(acct.id);
    if (acct.code === "FIRM") { if (DEMO) CHORLEY.forEach(x => make(acct, users, x)); }
    else {
      const plan = ["enquiry", "enquiry", "appointment", "quoted", "quoted", "fu1", "fu2", "survey", "order", "date_confirmed", "invoice", "lost"];
      plan.forEach((stage, i) => {
        const ints = pick([["Windows"], ["Windows", "Front door"], ["Front door"], ["Bi-folds"], ["French doors"], ["Windows", "French doors"]]);
        make(acct, users, { name: `${pick(FIRST)} ${pick(LAST)}`, street: `${1 + Math.floor(rnd() * 90)} ${pick(ROADS)}`, interests: ints, source: pick(CRM.SOURCES), stage,
          days: stage === "enquiry" ? Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 9), deposit: ["survey", "order", "date_confirmed", "invoice"].includes(stage),
          appt: stage === "appointment" ? ahead(1 + Math.floor(rnd() * 4), 9 + Math.floor(rnd() * 8)) : undefined, fit: stage === "date_confirmed" ? 1 + Math.floor(rnd() * 5) : undefined,
          reason: stage === "lost" ? "Went with another company" : undefined, fensaDone: stage === "invoice" });
      });
    }
    if (seedInbox && DEMO) seedInbox(acct.id);
  }

  // A few extras for the Chorley demo
  const cwd = D.getAccount("FIRM");
  if (cwd && DEMO) {
    const u = CRM.listUsers(cwd.id);
    CRM.addCalEvent(cwd.id, { title: "Van MOT (Transit)", start: ahead(4, 9) });
    CRM.addCalEvent(cwd.id, { title: "Collect lead and slates from the merchant", start: ahead(1, 7, 30), user_id: (u.find(x => x.role === "Fitter") || {}).id });
  }
  CRM.kvSet("crm_version", "2");
  topUpFitterWeek();
};
