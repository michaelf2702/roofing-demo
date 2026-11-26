/* ============================================================================
   JJ WINDOWS: extra routes on top of the Northline installer platform.
   Company details · prices & products · price uploads (Direct Trade / CCG) ·
   Direct Trade order form PDF + email · installation survey form + PDF.
   ========================================================================== */
const { PassThrough } = require("stream");
const C = require("./catalog");
const CRM = require("./crm");
const CO = require("./jjco");
const PB = require("./jjprices");
const DOCS = require("./jjdocs");
const Mail = require("./mailer");
const D = require("./db");

const accountId = () => (D.getAccount("FIRM") || {}).id;
const run = fn => async (req, res) => { try { const r = await fn(req, res); if (r !== undefined && !res.headersSent) res.json(r); } catch (e) { if (!res.headersSent) res.status(e.status || 400).json({ error: e.message }); } };
const office = req => { const u = req.jjUser; if (!u || u.role === "Fitter") { const e = new Error("Office only"); e.status = 403; throw e; } return u; };
/** Run a PDF writer into a Buffer (for email attachments). */
function pdfBuffer(write) {
  return new Promise((resolve, reject) => {
    const pt = new PassThrough(), chunks = [];
    pt.on("data", c => chunks.push(c)); pt.on("end", () => resolve(Buffer.concat(chunks))); pt.on("error", reject);
    try { write(pt); } catch (e) { reject(e); }
  });
}

module.exports = function jjRoutes(app) {
  /* roofing price list */
  const RB = require("./roofbook");
  app.get("/api/roof/prices", run(() => RB.list()));
  app.post("/api/roof/prices", run(req => { office(req); return RB.setPrices((req.body || {}).values); }));
  app.post("/api/roof/lines", run(req => { office(req); return RB.saveLine(req.body || {}); }));
  app.post("/api/roof/lines/:key/delete", run(req => { office(req); RB.removeLine(req.params.key); return { ok: true }; }));
  app.post("/api/roof/lines/:key/reset", run(req => { office(req); RB.resetLine(req.params.key); return RB.list(); }));
  app.post("/api/roof/measure", run(req => RB.measure(req.body || {})));

  /* company details (quotes, order forms, invoices) */
  app.get("/api/company", run(() => CO.get(accountId())));
  app.post("/api/company", run(req => { office(req); return CO.save(accountId(), req.body || {}); }));

  /* prices & products */
  app.get("/api/jj/prices", run(() => ({ editable: PB.editable(), customProducts: PB.customProducts(), summary: PB.summary(), standardSpec: C.STANDARD_SPEC })));
  app.post("/api/jj/prices", run(req => { office(req); return { editable: PB.setOverrides(req.body && req.body.values) }; }));
  app.post("/api/jj/products", run(req => { office(req); return { customProducts: PB.saveCustomProduct(req.body || {}) }; }));
  app.post("/api/jj/products/:key/delete", run(req => { office(req); return { customProducts: PB.deleteCustomProduct(req.params.key) }; }));
  app.get("/api/jj/refs", run(() => PB.listRefs()));
  app.post("/api/jj/refs/:id/delete", run(req => { office(req); PB.deleteRef(req.params.id); return { ok: true }; }));
  app.post("/api/jj/upload", run(async req => { office(req); return PB.readUpload(req.body && req.body.file, req.body && req.body.name); }));
  app.post("/api/jj/upload/:id/confirm", run(req => { office(req); return PB.confirmUpload(req.params.id, req.body && req.body.items); }));

  /* Direct Trade order form */
  app.post("/api/leads/:ref/order-spec", run(req => { office(req); return { spec: CRM.saveOrderSpec(req.params.ref, req.body && req.body.spec) }; }));
  app.get("/api/leads/:ref/order-pdf", run((req, res) => { const x = DOCS.loadOrder(req.params.ref); DOCS.orderPdf(x, res); }));
  app.post("/api/leads/:ref/order-send", run(async req => {
    office(req);
    const x = DOCS.loadOrder(req.params.ref);
    const roofing = require("./trade").key === "roofing";
    const to = String((req.body && req.body.to) || (x.spec.merchant && x.spec.merchant.email) || x.co.merchantEmail || x.co.supplierOrdersTo || C.SUPPLIER.email || "").trim();
    if (!Mail.validEmail(to)) throw new Error("Check the email address");
    const buf = await pdfBuffer(s => DOCS.orderPdf(x, s));
    const name = `Order ${x.order ? x.order.ref : x.l.ref} ${x.l.name.replace(/[^\w ]/g, "")}.pdf`;
    const subject = roofing ? `Materials order from ${x.co.name}: ${x.l.name}` : `Order from ${x.co.name} (${C.SUPPLIER.account}): ${x.l.name}`;
    const text = `Hello,\n\nPlease find our order attached for ${x.l.name}${x.order ? " (our ref " + x.order.ref + ")" : ""}.\nPlease send the order acknowledgement to ${x.co.ordersEmail || x.co.quoteEmail}.\n\nMany thanks,\n${req.jjUser.name}\n${x.co.name}\n${x.co.phone}`;
    if (!Mail.configured()) return { sent: false, reason: "Email isn't connected yet, so download the PDF and send it from your phone instead." };
    const r = await Mail.send({ accountId: x.l.account_id, to, subject, text, attachments: [{ filename: name, content: buf, contentType: "application/pdf" }], leadId: x.l.id });
    if (!r.sent) return { sent: false, reason: r.reason };
    CRM.addEvent(x.l.id, "order", roofing ? `Materials order emailed to ${to} with the PDF` : `Order form emailed to ${C.SUPPLIER.short} (${to}) with the PDF`, new Date().toISOString(), req.jjUser.id);
    return { sent: true, to };
  }));

  /* installation survey form (sections A–D) */
  app.get("/api/leads/:ref/survey-form", run(req => ({ form: CRM.getSurveyForm(req.params.ref), materials: CRM.SURVEY_MATERIALS })));
  app.post("/api/leads/:ref/survey-form", run(req => ({ form: CRM.saveSurveyForm(req.params.ref, req.body || {}, req.jjUser && req.jjUser.id) })));
  app.get("/api/leads/:ref/survey-pdf", run((req, res) => { DOCS.surveyPdf(req.params.ref, res); }));
};
module.exports.pdfBuffer = pdfBuffer;
