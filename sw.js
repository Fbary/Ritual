// Service worker: rende il gioco installabile e giocabile offline.
// I file del sito (pagina, script, stili) vanno sempre prima in rete: dopo ogni deploy si caricano tutti nuovi insieme,
// senza mischiare file vecchi e nuovi. La cache serve solo quando si è offline.
// Le risorse di altri siti (font) e la libreria three.js, che non cambiano, vengono servite subito dalla cache.
const CACHE = 'ritual-v106';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'vendor/three.min.js',
               'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const put = (req, res) => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const stable = url.origin !== location.origin || url.pathname.includes('/vendor/');
  if (req.mode === 'navigate') {              // pagina: rete, poi cache se offline (il gioco sotto 'index.html', le altre pagine col loro nome)
    const page = /\/(index\.html)?$/.test(url.pathname) ? 'index.html' : req;
    e.respondWith(fetch(req).then(res => put(page, res)).catch(() => caches.match(page)));
  } else if (!stable) {                        // script, stili, icone del sito: rete, poi cache se offline
    e.respondWith(fetch(req).then(res => put(req, res)).catch(() => caches.match(req)));
  } else {                                     // font e three.js: cache subito, aggiornamento in background
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(res => put(req, res)).catch(() => hit);
      return hit || net;
    }));
  }
});
