/* 先联网拿最新的，没网时才用手机里存的那一份。所以你更新网站后，大家重新打开就是新版。 */
const CACHE = 'night-v2';
const FILES = ['./', 'room.js', 'soothe.js', 'call.js', 'ringtone.mp3', 'cry.mp3', 'baby.png', 'three.min.js', 'story.json', 'cards.json', 'manifest.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'call-flag').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  if (r.headers.has('range') || new URL(r.url).pathname.includes('/api/')) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
    if (res.ok){ const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(r, copy))); }
    return res;
  }).catch(async () => (await caches.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? caches.match('./') : Response.error())));
});

/* ---------- 来电通知 ---------- */
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('Baby', { body: '来电，点这里查看', icon: 'baby.png', tag: 'baby-call', renotify: true }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    await (await caches.open('call-flag')).put('tapped', new Response(String(Date.now())));
    const [win] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (win){ win.postMessage('call'); return win.focus(); }
    return self.clients.openWindow('./?call=1');
  })());
});
