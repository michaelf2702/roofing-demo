/* ============================================================================
   Company details used on quotes, order forms and invoices.
   Defaults come from trade.js; the office changes them in Settings → Company.
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const T = require("./trade").company;
const DEF = {
  name: T.name, address: T.address, phone: T.phone, mobile: T.mobile, postAddress: "", website: T.website,
  quoteEmail: T.email, supplierQuoteEmail: "", ordersEmail: T.email,
  supplierOrdersTo: T.merchantEmail || "", merchantName: T.merchantName || "", merchantEmail: T.merchantEmail || "", glassOrdersTo: "",
  companyNo: T.companyNo || "", vatNo: T.vatNo || "", fensa: T.scheme || "", hip: "",
  guarantee: T.guarantee, leadTime: T.leadTime, validDays: T.validDays, paymentTerms: T.paymentTerms,
  terms: "", depositType: "pct", depositValue: T.depositValue,
  bankName: T.bankName || "", sortCode: T.sortCode || "", accountNo: T.accountNo || "",
};
function legacy() { try { const s = require("./jjauth").legacyState(); return (s && s.co) || {}; } catch { return {}; } }
function get(accountId) {
  const a = accountId || (D.getAccount("FIRM") || {}).id;
  const s = a ? CRM.getSettings(a) : {};
  const L = legacy();
  const c = { ...DEF, ...Object.fromEntries(Object.entries(L).filter(([k, v]) => k in DEF && v)), ...Object.fromEntries(Object.entries(s.company || {}).filter(([k, v]) => !(v === "" && DEF[k]))) };
  if (!c.terms) { try { const st = require("./jjauth").legacyState(); const t = st && Array.isArray(st.terms) ? (st.terms.find(x => x.id === st.activeTerms) || st.terms[0]) : null; if (t && t.text && !/^Write your terms/i.test(t.text)) c.terms = t.text; } catch {} }
  return c;
}
function save(accountId, patch) {
  const cur = get(accountId), next = { ...cur };
  for (const k of Object.keys(DEF)) if (patch && k in patch) next[k] = k === "depositValue" ? Math.max(0, +patch[k] || 0) : String(patch[k] == null ? "" : patch[k]).slice(0, k === "terms" ? 8000 : 200);
  CRM.saveSettings(accountId, { company: next });
  return next;
}
const footer = c => [c.name, c.address, c.phone, c.quoteEmail, c.website].filter(Boolean).join(" · ") + "\n" + [c.companyNo && "Registered in England & Wales No. " + c.companyNo, c.vatNo && "VAT No. " + c.vatNo, c.fensa && c.fensa].filter(Boolean).join(" · ");
module.exports = { get, save, footer, DEF };
