// Only cache public application assets, never diary records, account redirects or API requests.
const prefix = 'tide-' + self.registration.scope + '-',
  version = prefix + '3.0';
const files = [
  'index.html',
  'joule.ttf',
  'energy.js?v=3',
  'palette.js',
  'calendar.js',
  'app.css?v=3',
  'app.js?v=3',
  'vision.js',
  'tide.png?v=3',
  'tide.svg?v=3',
  'icons.js?v=3',
  'core.js?v=3',
  'foods.js',
  'usda.js',
  'dishes.js',
  'scan.js',
  'dm.woff2',
  'manifest.webmanifest?v=3',
];
const models = [
  'food101.onnx',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
  'ort.wasm.min.js',
];
const url = (s) => new URL(s, self.registration.scope).href;
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await Promise.all(
        files.map(async (file) => {
          const r = await fetch(url(file), { cache: 'reload' });
          if (
            r.ok &&
            !r.redirected &&
            (file === 'index.html' || !r.headers.get('content-type')?.includes('text/html'))
          )
            await cache.put(url(file), r);
        }),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((k) => k.startsWith(prefix) && k !== version)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const u = e.request.url;
  if (e.request.method !== 'GET') return;
  const root = u === url('./');
  if (!root && !files.concat(models).some((f) => u === url(f))) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(version),
        saved = await cache.match(root ? url('index.html') : u);
      if (e.request.mode === 'navigate') {
        try {
          return await fetch(e.request);
        } catch {
          if (saved) return saved;
          throw Error('Offline');
        }
      }
      if (saved) return saved;
      const r = await fetch(e.request);
      if (r.ok && !r.redirected && !r.headers.get('content-type')?.includes('text/html'))
        await cache.put(u, r.clone()).catch(() => {});
      return r;
    })(),
  );
});
