// Only cache public application assets, never diary records, account redirects or API requests.
const prefix = 'tide-' + self.registration.scope + '-',
  version = prefix + '5.0';
const files = [
  'index.html',
  'healthzip.js?v=5',
  'health.js?v=5',
  'fibre.js?v=5',
  'coach.js?v=5',
  'memory.js?v=5',
  'vault.js?v=5',
  'gallery.js?v=5',
  'daily.css?v=5',
  'gallery.css?v=5',
  'health.css?v=5',

  'joule.ttf',
  'energy.js?v=5',
  'palette.js',
  'calendar.js',
  'app.css?v=5',
  'app.js?v=5',
  'guided-photo.js?v=5',
  'vision.js?v=5',
  'training.js?v=5',
  'progress.js?v=5',
  'charts.js?v=5',
  'experience.css?v=5',
  'charts.css?v=5',
  'joule-96.png',
  'joule-180.png',
  'joule-192.png',
  'joule-512.png',
  'icons.js?v=5',
  'core.js?v=5',
  'foods.js',
  'usda.js',
  'dishes.js',
  'scan.js?v=5',
  'dm.woff2',
  'manifest.webmanifest?v=5',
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
            !r.ok ||
            r.redirected ||
            (file !== 'index.html' && r.headers.get('content-type')?.includes('text/html'))
          )
            throw Error('Incomplete app update');
          if (file === 'index.html' && !(await r.clone().text()).includes('./app.js?v=5'))
            throw Error('Waiting for the new app shell');
          await cache.put(url(file), r);
        }),
      );
      // v3 through v5 ship the same offline classifier. Only carry over files
      // that have already been requested on this device.
      const prior = prefix + ((await caches.keys()).includes(prefix + '4.0') ? '4.0' : '3.0');
      if ((await caches.keys()).includes(prior)) {
        const old = await caches.open(prior);
        for (const model of models) {
          const response = await old.match(url(model));
          if (
            response?.ok &&
            !response.redirected &&
            !response.headers.get('content-type')?.includes('text/html')
          )
            await cache.put(url(model), response);
        }
      }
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
