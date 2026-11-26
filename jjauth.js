/* ============================================================================
   JJ WINDOWS LOGINS
   Each person has their own password. Passwords, setup codes and sessions are
   kept in DATA_DIR/firm.json, the same file the first version of the app
   used, so everyone who has already set a password keeps it.
   - The first office login (Paul, Mark or Pauline) can set up without a code.
   - Everyone else needs a 6-digit setup code from the office (valid 48 hours).
   - 5 wrong tries locks that name for 5 minutes.
   - "Remember me" keeps you signed in for 30 days, otherwise 12 hours.
   The signed-in person decides who you are and what you can see: fitters get
   the fitter view only, and the server enforces it (see fitter.js).
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const D = require("./db");
const CRM = require("./crm");

const ACCOUNT = "FIRM";
const FILE = path.join(D.DATA_DIR, "firm.json");
const SECURE = process.env.NODE_ENV === "production";
const OFFICE_ROLES = ["Owner", "Office", "Sales", "Surveyor"];

let A;
function load() {
  try { A = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { A = {}; }
  for (const k of ["auth", "codes", "sessions", "fails"]) if (!A[k] || typeof A[k] !== "object") A[k] = {};
}
let t = null;
function save() {
  clearTimeout(t);
  t = setTimeout(() => { const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(A)); fs.renameSync(tmp, FILE); }, 50);
}
load();

const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString("hex");
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const cookies = req => { const o = {}; (req.headers.cookie || "").split(";").forEach(p => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; };

const acct = () => D.getAccount(ACCOUNT);
const team = () => { const a = acct(); return a ? CRM.listUsers(a.id) : []; };
const person = name => team().find(u => u.name === name);
const isOffice = u => !!u && OFFICE_ROLES.includes(u.role);
const anyOfficeSet = () => team().some(u => isOffice(u) && A.auth[u.name]);
const locked = n => { const f = A.fails[n]; return f && f.until && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 60000) : 0; };
const failed = n => { const f = A.fails[n] || { n: 0 }; f.n++; if (f.n >= 5) { f.until = Date.now() + 5 * 60000; f.n = 0; } A.fails[n] = f; save(); };
const lockMsg = n => `Too many tries. Wait ${n} minute${n > 1 ? "s" : ""}.`;

function sessionUser(req) {
  const tok = cookies(req).jjw; if (!tok) return null;
  const s = A.sessions[sha(tok)];
  if (!s || s.exp < Date.now() || !A.auth[s.user]) return null;
  return person(s.user) || null;
}
function startSession(res, name, remember) {
  const tok = crypto.randomBytes(32).toString("hex");
  const ttl = remember ? 30 * 864e5 : 12 * 3600e3;
  A.sessions[sha(tok)] = { user: name, exp: Date.now() + ttl };
  for (const k of Object.keys(A.sessions)) if (A.sessions[k].exp < Date.now()) delete A.sessions[k];
  save();
  res.setHeader("Set-Cookie", `jjw=${tok}; Path=/; HttpOnly; SameSite=Lax${SECURE ? "; Secure" : ""}${remember ? "; Max-Age=" + 30 * 86400 : ""}`);
}
function status() {
  return team().map(u => ({ name: u.name, role: u.role, office: isOffice(u), status: A.auth[u.name] ? "set" : (A.codes[u.name] && A.codes[u.name].exp > Date.now() ? "code" : "none") }));
}

function routes(app) {
  app.get("/api/auth/status", (req, res) => { const u = sessionUser(req); res.json({ people: status(), officeSet: anyOfficeSet(), me: u && u.name }); });
  app.post("/api/auth/login", (req, res) => {
    const b = req.body || {}, n = String(b.name || ""), u = person(n);
    if (!u || !A.auth[n]) return res.status(400).json({ error: "No password set yet. Ask the office for a setup code." });
    const lk = locked(n); if (lk) return res.status(429).json({ error: lockMsg(lk) });
    const a = A.auth[n];
    if (!safeEq(hashPw(String(b.password || ""), a.salt), a.hash)) { failed(n); return res.status(401).json({ error: "Wrong password." }); }
    A.fails[n] = { n: 0 }; startSession(res, n, !!b.remember); res.json({ ok: true, me: n });
  });
  app.post("/api/auth/setup", (req, res) => {
    const b = req.body || {}, n = String(b.name || ""), u = person(n), pw = String(b.password || "");
    if (!u) return res.status(400).json({ error: "Unknown name." });
    if (pw.length < 4) return res.status(400).json({ error: "Use at least 4 characters." });
    const lk = locked(n); if (lk) return res.status(429).json({ error: lockMsg(lk) });
    if (b.first) {
      if (!isOffice(u) || anyOfficeSet()) return res.status(400).json({ error: "Office logins are already set up. Ask the office for a setup code." });
    } else {
      const c = A.codes[n];
      if (!c || c.exp < Date.now()) return res.status(400).json({ error: "No valid setup code. Ask the office for a new one." });
      if (!safeEq(sha(n + ":" + String(b.code || "").trim()), c.hash)) { failed(n); return res.status(401).json({ error: "That code is not right." }); }
      delete A.codes[n];
      for (const k of Object.keys(A.sessions)) if (A.sessions[k].user === n) delete A.sessions[k];
    }
    const salt = crypto.randomBytes(16).toString("hex");
    A.auth[n] = { salt, hash: hashPw(pw, salt), set: Date.now() };
    startSession(res, n, !!b.remember); res.json({ ok: true, me: n });
  });
  const logout = (req, res) => { const tok = cookies(req).jjw; if (tok) { delete A.sessions[sha(tok)]; save(); } res.setHeader("Set-Cookie", "jjw=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"); };
  app.post("/api/auth/logout", (req, res) => { logout(req, res); res.json({ ok: true }); });
  app.get("/logout", (req, res) => { logout(req, res); res.redirect("/login"); });
}

/** Everything after this needs a signed-in person. Who you are comes from the session, never from the browser. */
function requireAuth(req, res, next) {
  const u = sessionUser(req);
  if (!u) {
    if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Please log in." });
    return res.redirect("/login");
  }
  req.jjUser = u;
  req.headers["x-user"] = String(u.id);
  if (req.query) req.query.account = ACCOUNT;
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) req.body.accountCode = ACCOUNT;
  next();
}

/** Routes for a signed-in person: who am I, change my password, office makes setup codes. */
function privateRoutes(app) {
  app.get("/api/auth/me", (req, res) => { const u = req.jjUser; res.json({ id: u.id, name: u.name, role: u.role, office: isOffice(u), account: ACCOUNT, people: isOffice(u) ? status() : undefined }); });
  app.post("/api/auth/password", (req, res) => {
    const u = req.jjUser, b = req.body || {}, a = A.auth[u.name];
    if (!a || !safeEq(hashPw(String(b.current || ""), a.salt), a.hash)) { failed(u.name); return res.status(401).json({ error: "Current password is wrong." }); }
    if (String(b.password || "").length < 4) return res.status(400).json({ error: "Use at least 4 characters." });
    const salt = crypto.randomBytes(16).toString("hex"); A.auth[u.name] = { salt, hash: hashPw(String(b.password), salt), set: Date.now() }; save();
    res.json({ ok: true });
  });
  app.post("/api/auth/code", (req, res) => {
    const u = req.jjUser; if (!isOffice(u)) return res.status(403).json({ error: "Office only." });
    const n = String((req.body || {}).name || ""); if (!person(n) || n === u.name) return res.status(400).json({ error: "Pick someone else." });
    const code = String(crypto.randomInt(100000, 1000000));
    A.codes[n] = { hash: sha(n + ":" + code), exp: Date.now() + 48 * 3600e3, by: u.name }; save();
    res.json({ code, name: n, phone: (person(n) || {}).phone || "" });
  });
}

/** Data the first version of the app saved (company details, customers, bookings), for the one-off import. */
const legacyState = () => (A.state && typeof A.state === "object" ? A.state : null);
const markImported = () => { A.importedToV2 = new Date().toISOString(); save(); };
const imported = () => !!A.importedToV2;

/** Demo copies only (DEMO=1): every team member logs in with the password "demo". */
function demoLogins() {
  if (process.env.DEMO !== "1") return;
  for (const u of team()) if (!A.auth[u.name]) { const salt = crypto.randomBytes(16).toString("hex"); A.auth[u.name] = { salt, hash: hashPw("demo", salt), set: Date.now() }; }
  save();
}
module.exports = { demoLogins, routes, requireAuth, privateRoutes, ACCOUNT, isOffice, legacyState, markImported, imported, sessionUser };
