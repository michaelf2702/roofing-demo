/* ============================================================================
   SOCIAL POSTS (Pro): photos of up to 10 jobs → AI drafts 10 posts →
   scheduled → published automatically to a Facebook page and Instagram.
   Env (Meta Graph API, can be the same Meta app as WhatsApp):
     META_PAGE_ID, META_PAGE_TOKEN (a Page access token with pages_manage_posts),
     META_IG_USER_ID (Instagram Business account linked to that page; optional),
     META_GRAPH_VERSION (default v21.0), SOCIAL_ACCOUNT (installer code, default CWD-014)
   Images are served to Meta from unguessable public links (/pub/<token>).
   ========================================================================== */
const D = require("./db");
const CRM = require("./crm");
const AI = require("./ai");
const db = D.db;

const PUBLIC_URL = () => (process.env.PUBLIC_URL || "http://localhost:3000").replace(/\/$/, "");
const G = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v21.0"}`;
const configured = () => !!(process.env.META_PAGE_ID && process.env.META_PAGE_TOKEN);
const accountConnected = accountId => { if (!configured()) return false; const a = D.getAccount((process.env.SOCIAL_ACCOUNT || "FIRM").toUpperCase()); return !!a && a.id === accountId; };
const status = accountId => ({ connected: accountConnected(accountId), facebook: accountConnected(accountId), instagram: accountConnected(accountId) && !!process.env.META_IG_USER_ID });

const row = p => p && { ...p, photos: JSON.parse(p.photos || "[]").map(id => { const f = CRM.getFile(id); return f ? { id, url: f.url, publicUrl: f.publicUrl } : null; }).filter(Boolean) };
const list = accountId => db.prepare("SELECT * FROM social_posts WHERE account_id = ? ORDER BY COALESCE(scheduled_at, created_at) DESC LIMIT 100").all(accountId).map(row);
const get = (accountId, id) => row(db.prepare("SELECT * FROM social_posts WHERE id = ? AND account_id = ?").get(id, accountId));

/** jobs: [{ note, photos: [dataUrl…], leadRef? }] (max 10). Drafts one post per job. */
async function draftBatch(accountId, jobs) {
  const a = D.getAccount(accountId);
  const list = (Array.isArray(jobs) ? jobs : []).slice(0, 10).filter(j => (j.photos && j.photos.length) || (j.fileIds && j.fileIds.length));
  if (!list.length) throw new Error("Add photos for at least one job");
  const out = await Promise.all(list.map(async (j) => {
    const lead = j.leadRef ? CRM.rawLead(j.leadRef) : null;
    const ids = (j.fileIds || []).map(Number).filter(id => { const f = CRM.getFile(id); return f && f.account_id === accountId; });
    for (const [i, p] of (j.photos || []).slice(0, 10 - ids.length).entries()) ids.push(CRM.saveFile({ accountId, leadId: lead && lead.account_id === accountId ? lead.id : null, kind: "social", name: `post-${i + 1}.jpg`, dataUrl: p }).id);
    const first = j.photos && j.photos[0];
    const caption = await AI.caption({ company: a.name, town: a.town, note: String(j.note || "").slice(0, 300), image: first });
    const id = Number(db.prepare("INSERT INTO social_posts (account_id, lead_id, job_note, photos, caption, status, created_at) VALUES (?,?,?,?,?,'draft',?)")
      .run(accountId, lead && lead.account_id === accountId ? lead.id : null, String(j.note || "").slice(0, 300), JSON.stringify(ids.slice(0, 10)), caption, new Date().toISOString()).lastInsertRowid);
    return id;
  }));
  return out.map(id => get(accountId, id));
}

function update(accountId, id, { caption, scheduled_at }) {
  const p = get(accountId, id); if (!p) throw new Error("Post not found");
  if (p.status === "published") throw new Error("That post has already gone out");
  const cols = {};
  if (caption !== undefined) cols.caption = String(caption).slice(0, 2200);
  if (scheduled_at !== undefined) { const d = scheduled_at ? new Date(scheduled_at) : null; if (d && isNaN(d)) throw new Error("Choose a date"); cols.scheduled_at = d ? d.toISOString() : null; cols.status = d ? "scheduled" : "draft"; cols.error = null; }
  const k = Object.keys(cols); if (k.length) db.prepare(`UPDATE social_posts SET ${k.map(c => c + " = ?").join(", ")} WHERE id = ?`).run(...k.map(c => cols[c]), id);
  return get(accountId, id);
}
/** Schedules every draft: start date, time of day, every N days. */
function scheduleAll(accountId, { start, time, every }) {
  const [hh, mm] = String(time || "19:00").split(":").map(Number);
  const d0 = start ? new Date(start) : new Date(); d0.setHours(hh || 19, mm || 0, 0, 0);
  if (d0.getTime() < Date.now()) d0.setDate(d0.getDate() + 1);
  const n = Math.max(1, Math.min(7, +every || 1));
  const drafts = db.prepare("SELECT id FROM social_posts WHERE account_id = ? AND status = 'draft' ORDER BY id").all(accountId);
  drafts.forEach((p, i) => { const d = new Date(d0); d.setDate(d.getDate() + i * n); db.prepare("UPDATE social_posts SET scheduled_at = ?, status = 'scheduled', error = NULL WHERE id = ?").run(d.toISOString(), p.id); });
  CRM.saveSettings(accountId, { social: { time: `${String(hh || 19).padStart(2, "0")}:${String(mm || 0).padStart(2, "0")}`, every: n } });
  return drafts.length;
}
const remove = (accountId, id) => db.prepare("DELETE FROM social_posts WHERE id = ? AND account_id = ? AND status != 'published'").run(id, accountId);

async function graph(pathname, params) {
  const res = await fetch(`${G()}/${pathname}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...params, access_token: process.env.META_PAGE_TOKEN }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error((data.error && data.error.message) || `Meta error ${res.status}`);
  return data;
}
async function publish(p) {
  const urls = p.photos.map(x => PUBLIC_URL() + x.publicUrl);
  if (!urls.length) throw new Error("No photos");
  if (/localhost/.test(PUBLIC_URL())) throw new Error("PUBLIC_URL must be your live address so Facebook can fetch the photos");
  const page = process.env.META_PAGE_ID, ig = process.env.META_IG_USER_ID;
  let fbId = null, igId = null;
  if (urls.length === 1) fbId = (await graph(`${page}/photos`, { url: urls[0], caption: p.caption })).post_id;
  else {
    const media = []; for (const u of urls) media.push({ media_fbid: (await graph(`${page}/photos`, { url: u, published: false })).id });
    fbId = (await graph(`${page}/feed`, { message: p.caption, attached_media: media })).id;
  }
  if (ig) {
    let creation;
    if (urls.length === 1) creation = (await graph(`${ig}/media`, { image_url: urls[0], caption: p.caption })).id;
    else {
      const kids = []; for (const u of urls.slice(0, 10)) kids.push((await graph(`${ig}/media`, { image_url: u, is_carousel_item: true })).id);
      creation = (await graph(`${ig}/media`, { media_type: "CAROUSEL", children: kids.join(","), caption: p.caption })).id;
    }
    await new Promise(r => setTimeout(r, 3000)); // Instagram needs a moment to process the image
    igId = (await graph(`${ig}/media_publish`, { creation_id: creation })).id;
  }
  return { fbId, igId };
}
async function publishNow(accountId, id) {
  const p = get(accountId, id); if (!p) throw new Error("Post not found");
  if (!accountConnected(accountId)) throw new Error("Facebook and Instagram aren't connected yet");
  try {
    const r = await publish(p);
    db.prepare("UPDATE social_posts SET status = 'published', fb_id = ?, ig_id = ?, published_at = ?, error = NULL, scheduled_at = COALESCE(scheduled_at, ?) WHERE id = ?").run(r.fbId, r.igId, new Date().toISOString(), new Date().toISOString(), id);
  } catch (e) { db.prepare("UPDATE social_posts SET status = 'failed', error = ? WHERE id = ?").run(e.message.slice(0, 300), id); throw e; }
  return get(accountId, id);
}

let busy = false;
async function tick() {
  if (busy || !configured()) return; busy = true;
  try {
    const due = db.prepare("SELECT * FROM social_posts WHERE status = 'scheduled' AND scheduled_at <= ?").all(new Date().toISOString());
    for (const p of due) { if (!accountConnected(p.account_id)) continue; try { await publishNow(p.account_id, p.id); } catch (e) { console.error("[social] publish failed", e.message); } }
  } finally { busy = false; }
}

/** After-photos from completed jobs that haven't been posted yet. */
function suggestions(accountId) {
  return db.prepare(`SELECT l.ref, l.name, l.address, f.id AS file_id FROM files f JOIN leads l ON l.id = f.lead_id
    WHERE f.account_id = ? AND f.kind = 'after' AND f.id NOT IN (SELECT value FROM social_posts, json_each(social_posts.photos) WHERE social_posts.account_id = ?) ORDER BY f.created_at DESC LIMIT 40`).all(accountId, accountId)
    .reduce((acc, r) => { let j = acc.find(x => x.ref === r.ref); if (!j) acc.push(j = { ref: r.ref, name: r.name, address: r.address, photos: [] }); j.photos.push({ id: r.file_id, url: `/files/${r.file_id}/after.jpg` }); return acc; }, []);
}

module.exports = { configured, status, list, get, draftBatch, update, scheduleAll, remove, publishNow, tick, suggestions };
