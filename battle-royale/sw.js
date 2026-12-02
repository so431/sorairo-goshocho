/* PRISM DROP Service Worker
   - 起動に必要なファイルを事前キャッシュ → 機内モードでもホーム画面から起動できる
   - 自サイトのGETはキャッシュ優先、裏でネットワーク更新（stale-while-revalidate）
   - リリース時は VERSION を上げると古いキャッシュが消える
   - 親ディレクトリの別PWA（sorairo-*）のキャッシュには触れない */
const VERSION = 'v1.0.0';
const CACHE = 'prism-drop-' + VERSION;
const PRECACHE = [
  './', './index.html', './manifest.json', './vendor/three.module.min.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('prism-drop-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
      const network = fetch(req).then(res => {
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      if (cached) { e.waitUntil(network); return cached; }
      const res = await network;
      if (res) return res;
      if (req.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
      return Response.error();
    })
  );
});
