// Guarda o app no celular para funcionar sem internet dentro do mercado.
const VERSION = 'cc-v17';
const SHELL = [
  './', './index.html', './privacidade.html', './css/app.css', './manifest.webmanifest',
  './js/app.js', './js/store.js', './js/seed.js', './js/pricing.js', './js/tagparser.js', './js/camera.js', './js/label.js', './js/places.js', './fonts/big-shoulders-display-latin-700-normal.woff2', './fonts/big-shoulders-display-latin-800-normal.woff2', './fonts/public-sans-latin-400-normal.woff2', './fonts/public-sans-latin-500-normal.woff2', './fonts/public-sans-latin-600-normal.woff2', './fonts/public-sans-latin-700-normal.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg', './icons/icon-natal.svg', './icons/apple-touch-icon.png',
  './vendor/zxing/barcode-ponyfill.js', './vendor/zxing/zxing_reader.wasm',
  './vendor/tesseract/tesseract.min.js', './vendor/tesseract/worker.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const isVendor = url.pathname.includes('/vendor/');
  if (isVendor) {
    // Bibliotecas pesadas: cache primeiro
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    })));
    return;
  }
  // Código do app: rede primeiro, sem cache do navegador (pega atualizações na hora); cache se estiver offline
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html'))));
});
