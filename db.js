/* ============================================================================
   DATABASE (SQLite, built into Node 22+). One file: data/northline.db
   Seeded with fictional installer accounts, quotes and orders on first run.
   ========================================================================== */
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const { priceQuote, addWorkingDays, normalise } = require("./pricing");
const C = require("./catalog");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, "firm.db");
const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

db.exec(`
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE, name TEXT, tier TEXT, discount REAL,
  contact TEXT, phone TEXT, email TEXT, town TEXT, pro INTEGER DEFAULT 0, created_at TEXT
);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id), text TEXT, author TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY, ref TEXT UNIQUE, account_id INTEGER REFERENCES accounts(id), job_ref TEXT,
  status TEXT, items TEXT, version INTEGER DEFAULT 1, source TEXT, created_at TEXT, updated_at TEXT, last_activity TEXT
);
CREATE TABLE IF NOT EXISTS quote_events (
  id INTEGER PRIMARY KEY, quote_id INTEGER REFERENCES quotes(id), type TEXT, text TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, ref TEXT UNIQUE, quote_id INTEGER REFERENCES quotes(id), account_id INTEGER REFERENCES accounts(id),
  status TEXT, total REAL, lead_days INTEGER, delivery_date TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS conversations (
  channel TEXT PRIMARY KEY, account_id INTEGER, messages TEXT, last_quote_ref TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS visualisations (
  id INTEGER PRIMARY KEY, account_id INTEGER, colour TEXT, style TEXT, prompt TEXT,
  before_file TEXT, after_file TEXT, status TEXT, error TEXT, created_at TEXT
);
`);

// Columns added after the first release (safe to run on an existing database)
const addCol = (table, col, type) => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`); };
addCol("orders", "spec", "TEXT");
// Other modules (the installer CRM) listen for supplier order changes
const hooks = { orderStatus: [], beforeOrder: [], orderCreated: [] };
const nowISO = () => new Date().toISOString();
const parseQuote = q => q && ({ ...q, items: JSON.parse(q.items) });

/* ---------------- accounts ---------------- */
const getAccounts = () => db.prepare("SELECT * FROM accounts ORDER BY name").all();
const getAccount = idOrCode => db.prepare("SELECT * FROM accounts WHERE id = ? OR code = ?").get(Number(idOrCode) || -1, String(idOrCode));
const getAccountByPhone = phone => {
  const digits = String(phone).replace(/\D/g, "").slice(-10);
  if (!digits) return null;
  return getAccounts().find(a => String(a.phone || "").replace(/\D/g, "").slice(-10) === digits) || null;
};
const addNote = (accountId, text, author = "Supplier") =>
  db.prepare("INSERT INTO notes (account_id, text, author, created_at) VALUES (?,?,?,?)").run(accountId, text, author, nowISO());
const getNotes = accountId => db.prepare("SELECT * FROM notes WHERE account_id = ? ORDER BY created_at DESC").all(accountId);

/* ---------------- quotes ---------------- */
function nextRef(prefix, date = new Date()) {
  const yymm = String(date.getFullYear()).slice(2) + String(date.getMonth() + 1).padStart(2, "0");
  for (;;) {
    const ref = `${prefix}-${yymm}-${Math.floor(1000 + Math.random() * 9000)}`;
    const t = prefix === "Q" ? "quotes" : "orders";
    if (!db.prepare(`SELECT 1 FROM ${t} WHERE ref = ?`).get(ref)) return ref;
  }
}
function addEvent(quoteId, type, text, at = nowISO()) {
  db.prepare("INSERT INTO quote_events (quote_id, type, text, created_at) VALUES (?,?,?,?)").run(quoteId, type, text, at);
  db.prepare("UPDATE quotes SET last_activity = ? WHERE id = ?").run(at, quoteId);
}
function createQuote({ accountId, jobRef, items, source = "app", status = "draft", at = nowISO() }) {
  const ref = nextRef("Q", new Date(at));
  const info = db.prepare("INSERT INTO quotes (ref, account_id, job_ref, status, items, version, source, created_at, updated_at, last_activity) VALUES (?,?,?,?,?,1,?,?,?,?)")
    .run(ref, accountId, jobRef || "", status, JSON.stringify(items.map(normalise)), source, at, at, at);
  addEvent(Number(info.lastInsertRowid), "created", `Quote created in the ${source === "app" ? "Quote Builder" : source}`, at);
  return getQuote(ref);
}
const getQuote = ref => parseQuote(db.prepare("SELECT * FROM quotes WHERE ref = ?").get(String(ref).toUpperCase()));
function listQuotes({ accountId, status } = {}) {
  let sql = "SELECT * FROM quotes WHERE 1=1"; const args = [];
  if (accountId) { sql += " AND account_id = ?"; args.push(accountId); }
  if (status) { sql += " AND status = ?"; args.push(status); }
  return db.prepare(sql + " ORDER BY created_at DESC").all(...args).map(parseQuote);
}
function updateQuoteItems(ref, items, eventText) {
  const q = getQuote(ref); if (!q) return null;
  db.prepare("UPDATE quotes SET items = ?, version = version + 1, updated_at = ? WHERE id = ?").run(JSON.stringify(items.map(normalise)), nowISO(), q.id);
  addEvent(q.id, "changed", eventText || "Quote changed");
  return getQuote(ref);
}
function setQuoteStatus(ref, status, eventText) {
  const q = getQuote(ref); if (!q) return null;
  db.prepare("UPDATE quotes SET status = ?, updated_at = ? WHERE id = ?").run(status, nowISO(), q.id);
  addEvent(q.id, status, eventText || `Marked as ${status}`);
  return getQuote(ref);
}
const getEvents = quoteId => db.prepare("SELECT * FROM quote_events WHERE quote_id = ? ORDER BY created_at DESC, id DESC").all(quoteId);

/* ---------------- orders ---------------- */
function createOrderFromQuote(ref, at = nowISO(), status = "confirmed", spec = null) {
  const q = getQuote(ref); if (!q) return null;
  const existing = db.prepare("SELECT * FROM orders WHERE quote_id = ?").get(q.id);
  if (existing) return existing;
  hooks.beforeOrder.forEach(fn => fn(q)); // e.g. account on stop → throws
  const acct = getAccount(q.account_id);
  const pq = priceQuote(q.items, acct);
  const oref = q.ref.replace(/^Q-/, "ORD-");
  const delivery = addWorkingDays(new Date(at), pq.leadDays).toISOString();
  db.prepare("INSERT INTO orders (ref, quote_id, account_id, status, total, lead_days, delivery_date, created_at, updated_at, spec) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(oref, q.id, q.account_id, status, pq.total, pq.leadDays, delivery, at, at, spec ? JSON.stringify(spec) : null);
  db.prepare("UPDATE quotes SET status = 'won', updated_at = ? WHERE id = ?").run(at, q.id);
  addEvent(q.id, "won", `Order ${oref} confirmed`, at);
  const created = db.prepare("SELECT * FROM orders WHERE ref = ?").get(oref);
  hooks.orderCreated.forEach(fn => { try { fn(created); } catch (e) { console.error("[order created hook]", e.message); } });
  return created;
}
function listOrders({ accountId } = {}) {
  const sql = "SELECT o.*, q.ref AS quote_ref, q.job_ref FROM orders o JOIN quotes q ON q.id = o.quote_id" + (accountId ? " WHERE o.account_id = ?" : "") + " ORDER BY o.created_at DESC";
  return accountId ? db.prepare(sql).all(accountId) : db.prepare(sql).all();
}
const getOrder = ref => db.prepare("SELECT o.*, q.ref AS quote_ref, q.job_ref FROM orders o JOIN quotes q ON q.id = o.quote_id WHERE o.ref = ?").get(String(ref).toUpperCase());
function setOrderStatus(ref, status) {
  const o = getOrder(ref); if (!o) return null;
  db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(status, nowISO(), o.id);
  const labels = { confirmed: "Order confirmed", in_production: "Order in production", dispatched: "Order out for delivery", delivered: "Order delivered" };
  addEvent(o.quote_id, "order", `${labels[status] || status} (${o.ref})`);
  const updated = getOrder(ref);
  hooks.orderStatus.forEach(fn => { try { fn(updated); } catch (e) { console.error("[order hook]", e.message); } });
  return updated;
}

/* ---------------- conversations (bot memory) ---------------- */
function getConversation(channel) {
  const c = db.prepare("SELECT * FROM conversations WHERE channel = ?").get(channel);
  return c ? { ...c, messages: JSON.parse(c.messages) } : { channel, account_id: null, messages: [], last_quote_ref: null };
}
function saveConversation(c) {
  const msgs = c.messages.slice(-30);
  db.prepare(`INSERT INTO conversations (channel, account_id, messages, last_quote_ref, updated_at) VALUES (?,?,?,?,?)
    ON CONFLICT(channel) DO UPDATE SET account_id=excluded.account_id, messages=excluded.messages, last_quote_ref=excluded.last_quote_ref, updated_at=excluded.updated_at`)
    .run(c.channel, c.account_id || null, JSON.stringify(msgs), c.last_quote_ref || null, nowISO());
}
const resetConversation = channel => db.prepare("DELETE FROM conversations WHERE channel = ?").run(channel);

/* ---------------- visualisations ---------------- */
const addVisualisation = v => Number(db.prepare("INSERT INTO visualisations (account_id, colour, style, prompt, before_file, after_file, status, error, created_at) VALUES (?,?,?,?,?,?,?,?,?)")
  .run(v.account_id, v.colour, v.style, v.prompt, v.before_file, v.after_file || null, v.status, v.error || null, nowISO()).lastInsertRowid);
const updateVisualisation = (id, f) => db.prepare("UPDATE visualisations SET after_file = ?, status = ?, error = ? WHERE id = ?").run(f.after_file || null, f.status, f.error || null, id);
const listVisualisations = accountId => db.prepare("SELECT * FROM visualisations WHERE account_id = ? ORDER BY created_at DESC LIMIT 30").all(accountId);
const countVisualisationsThisMonth = accountId => {
  const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
  return db.prepare("SELECT COUNT(*) AS n FROM visualisations WHERE account_id = ? AND status = 'done' AND created_at >= ?").get(accountId, start.toISOString()).n;
};

/* ============================================================================
   SEED: fictional installer accounts and a realistic history of quotes/orders
   ========================================================================== */
function seed() {
  if (db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n > 0) return;
  db.prepare("INSERT INTO accounts (code, name, tier, discount, contact, phone, email, town, pro, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("FIRM", require("./trade").company.name, "Standard", 0, require("./trade").company.contact, require("./trade").company.phone, require("./trade").company.email, "", 1, new Date().toISOString());
}
seed();

module.exports = {
  db, DATA_DIR, nowISO, hooks, addCol,
  getAccounts, getAccount, getAccountByPhone, addNote, getNotes,
  createQuote, getQuote, listQuotes, updateQuoteItems, setQuoteStatus, getEvents, addEvent,
  createOrderFromQuote, listOrders, getOrder, setOrderStatus,
  getConversation, saveConversation, resetConversation,
  addVisualisation, updateVisualisation, listVisualisations, countVisualisationsThisMonth,
};
