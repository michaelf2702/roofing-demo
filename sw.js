/* JJ Windows phone app: a small service worker so the app can be installed on a phone.
   It never caches data: everything comes live from the server. If the phone is offline
   it shows a short "no signal" page instead of the browser's error. */
const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>No signal</title><body style="margin:0;font:16px system-ui,sans-serif;background:#2b2f33;color:#fff;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px">
<div><h1 style="font-size:22px">No signal</h1><p>JJ Windows needs an internet connection. It'll pick up where you left off once you're back online.</p>
<button onclick="location.reload()" style="font:inherit;padding:10px 18px;border-radius:8px;border:0;background:#f5a800;color:#1d1f22">Try again</button></div>`;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return; // let everything else go straight to the network
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } })));
});
