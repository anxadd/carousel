/* Keeps a copy of the app so it opens without internet.
   Online it always uses the newest version. */
const NAME = 'carousel-7';
const FILES = ['./', 'index.html', 'cipher.js', 'tools.js', 'editor.js', 'folder.js', 'app.js', 'scene.js', 'three.min.js',
  'fonts/saira.woff2', 'fonts/jetbrains-mono.woff2', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('carousel-') && n !== NAME).map(n => caches.delete(n)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), kept = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!kept) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => kept), new Promise(ok => setTimeout(ok, 2500, kept))]).then(r => r.ok ? r : kept);
  })());
});
