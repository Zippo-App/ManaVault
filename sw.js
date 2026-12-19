// ManaVault - service worker: rende il sito veloce e utilizzabile anche con rete scarsa.
// File del sito: prima la rete (così vedi subito gli aggiornamenti), poi la cache.
// Librerie CDN, simboli e immagini delle carte: prima la cache.
const CACHE = 'manavault-v1';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/store.js', 'js/ui.js', 'js/scryfall.js', 'js/matcher.js',
  'js/scanner.js', 'js/editor.js', 'js/home.js', 'js/collection.js', 'js/decks.js', 'js/settings.js', 'img/logo.svg', 'manifest.webmanifest', 'quiz.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'api.scryfall.com') return; // dati sempre freschi
  const longLived = url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'svgs.scryfall.io';
  if (longLived) {
    e.respondWith(caches.open(CACHE + '-assets').then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
  }
});
