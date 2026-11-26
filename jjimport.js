/* ============================================================================
   ONE-OFF IMPORT from the first version of the JJ Windows app.
   Runs once on start-up. Customers become customers on the pipeline (with their
   notes, quote lines and history as a note), bookings go on the calendar.
   The old data file is left untouched (and is backed up by Render's disk).
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const AUTH = require("./jjauth");
const STAGE = { "Enquiry": "enquiry", "Survey booked": "appointment", "Quoted": "quoted", "Won": "won", "Fitted": "completed", "Paid": "complete" };

module.exports = function importLegacy() {
  if (AUTH.imported()) return;
  const st = AUTH.legacyState(), a = D.getAccount(AUTH.ACCOUNT);
  if (!a) return;
  if (!st) { AUTH.markImported(); return; }
  const users = CRM.listUsers(a.id), uid = n => (users.find(u => u.name === n) || {}).id || null;
  let jobs = 0, bookings = 0;
  const byOldId = {};
  for (const j of (st.jobs || []).slice().reverse()) {
    try {
      if (!j || (!j.name && !j.phone)) continue;
      const l = CRM.createLead(a.id, { name: String(j.name || "Customer").slice(0, 100), phone: j.phone || "", email: j.email || "", address: j.address || "", source: "Phone call", interests: ["Windows"], note: "" });
      byOldId[j.id] = l.ref; jobs++;
      const lines = (j.lines || []).map((x, i) => `${i + 1}. ${x.name || x.desc || "Item"}${x.w ? ` ${x.w}×${x.h}mm` : ""}${x.qty > 1 ? " ×" + x.qty : ""}${x.sell != null ? ` · £${x.sell}` : ""}`).join("\n");
      const hist = (j.history || []).map(h => `${h.when || ""} ${h.who || ""}: ${h.t || ""}`.trim()).join("\n");
      CRM.addNote(l.ref, `Brought over from the first version of the app (${j.ref || ""}, stage "${j.stage || "Enquiry"}").${j.notes ? "\nNotes: " + j.notes : ""}${lines ? "\nQuote lines:\n" + lines : ""}${hist ? "\nHistory:\n" + hist : ""}`);
      const target = STAGE[j.stage] || "enquiry";
      if (target !== "enquiry") try { CRM.setStage(l.ref, target, { quiet: true, note: "Imported" }); } catch (e) {}
    } catch (e) { console.error("[import] job", e.message); }
  }
  for (const b of st.bookings || []) {
    try {
      if (!b || !b.date) continue;
      const job = (st.jobs || []).find(j => j.id === b.jobId);
      const start = new Date(`${b.date}T${/^\d\d:\d\d$/.test(b.time || "") ? b.time : "09:00"}:00`);
      if (isNaN(start)) continue;
      const fitters = (b.fitters || []).join(", ");
      CRM.addCalEvent(a.id, { title: `${b.type || "Booking"}${job ? ": " + job.name : ""}${fitters ? " (" + fitters + ")" : ""}`.slice(0, 120), start: start.toISOString(), user_id: uid((b.fitters || [])[0]) });
      bookings++;
    } catch (e) { console.error("[import] booking", e.message); }
  }
  AUTH.markImported();
  if (jobs || bookings) console.log(`[import] brought over ${jobs} customer${jobs === 1 ? "" : "s"} and ${bookings} booking${bookings === 1 ? "" : "s"} from the first version`);
};
