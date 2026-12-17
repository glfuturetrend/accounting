/* OMNIME ACCOUNTING — service worker. Makes the portal installable as a phone/desktop app.
   It never serves old copies of the app: every page and file still comes live from the server.
   Only when there is no internet does it show a short "you're offline" page. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Offline · OMNIME ACCOUNTING</title><body style="font-family:system-ui;background:#141517;color:#eceef0;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">' +
    '<div><h1 style="font-weight:600">You\'re offline</h1><p>OMNIME ACCOUNTING needs the internet to keep your books safe in the cloud.</p>' +
    '<button onclick="location.reload()" style="font:inherit;padding:10px 18px;border-radius:8px;border:0;background:#8B5CF6;color:#fff">Try again</button></div>',
    {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
});
