// Only public assets belonging to this installation. No diary or photo data.
const prefix = 'tide-' + self.registration.scope + '-';
const version = prefix + '6.0';
const files = [
  'index.html',
  'manifest.webmanifest?v=5',
  'joule-96.png',
  'joule-180.png',
  'joule-192.png',
  'joule-512.png',
  'dm.woff2',
  'joule.ttf',
  'app.css?v=5',
  'experience.css?v=5',
  'charts.css?v=5',
  'daily.css?v=5',
  'gallery.css?v=5',
  'health.css?v=5',
  'photo6.css?v=6',
  'icons.js?v=5',
  'foods.js',
  'dishes.js',
  'usda.js',
  'scan.js?v=5',
  'energy.js?v=5',
  'palette.js',
  'calendar.js',
  'core.js?v=5',
  'vision.js?v=5',
  'training.js?v=5',
  'progress.js?v=5',
  'charts.js?v=5',
  'healthzip.js?v=5',
  'health.js?v=5',
  'fibre.js?v=5',
  'coach.js?v=5',
  'memory.js?v=5',
  'vault.js?v=5',
  'gallery.js?v=5',
  'menu6.js?v=6',
  'plate6.js?v=6',
  'portion6.js?v=6',
  'hints6.js?v=6',
  'guided-photo.js?v=6',
  'app.js?v=6',
  'infer6.js?v=6',
];
// Download the Lite model and shared runtime only on first use. The inference
// worker verifies and stores its own binary files. Leave those requests alone.
const models = [
  'food101.onnx',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
  'ort.wasm.min.js',
];
const url = (s) => new URL(s, self.registration.scope).href;
const assets = new Map([...files, ...models].map((file) => [url(file), file]));
assets.set(url('./'), 'index.html');

function usable(r, file) {
  if (r?.status !== 200 || r.redirected) return false;
  const type = (r.headers.get('content-type') || '').toLowerCase();
  if (file === 'index.html') return type.includes('text/html');
  if (type.includes('text/html')) return false;
  if (/\.m?js(\?|$)/.test(file)) return /(?:java|ecma)script/.test(type);
  if (/\.css(\?|$)/.test(file)) return type.includes('text/css');
  return true;
}

async function install() {
  const replies = await Promise.all(
    files.map(async (file) => {
      const r = await fetch(url(file), { cache: 'reload', redirect: 'error' });
      if (!usable(r, file)) throw Error('Incomplete app update: ' + file);
      if (file === 'index.html') {
        const markup = await r.clone().text();
        if (!markup.includes('</html>') ||
            files.some((f) => f.endsWith('?v=6') && f !== 'infer6.js?v=6' &&
              !markup.includes('./' + f + '"')))
          throw Error('Waiting for the new app shell');
      } else if (file.endsWith('?v=6') && !(await r.clone().text()).trim()) {
        throw Error('Empty app asset: ' + file);
      }
      return r;
    }),
  );
  const cache = await caches.open(version);
  await Promise.all(files.map((file, i) => cache.put(url(file), replies[i])));

  // The runtime and Lite classifier are unchanged. Keep previous downloads
  // on upgrade even if a newer, partially installed cache lacks one of them.
  const known = await caches.keys();
  const prior = await Promise.all(
    ['5.0', '4.0', '3.0']
      .map((v) => prefix + v)
      .filter((k) => known.includes(k))
      .map((k) => caches.open(k)),
  );
  for (const file of models) {
    for (const old of prior) {
      const r = await old.match(url(file), { ignoreVary: true });
      if (usable(r, file)) {
        await cache.put(url(file), r);
        break;
      }
    }
  }
  await self.skipWaiting();
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await Promise.all(
        (await caches.keys())
          .filter((k) => k.startsWith(prefix) && /^\d+\.\d+$/.test(k.slice(prefix.length)) && k !== version)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  ),
);

async function serve(request, file) {
  let cache, saved;
  try {
    cache = await caches.open(version);
    saved = await cache.match(url(file), { ignoreVary: true });
  } catch {
    return fetch(request);
  }
  // The service worker updates the entire shell together. Do not mix a new
  // index with assets from an older deployment or wait on a dead connection.
  if (saved) return saved;
  const reply = await fetch(request);
  if (file !== 'index.html' && usable(reply, file))
    await cache.put(url(file), reply.clone()).catch(() => {});
  return reply;
}

self.addEventListener('fetch', (e) => {
  const request = e.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const file = assets.get(request.url);
  if (!file || (request.mode === 'navigate' && file !== 'index.html')) return;
  e.respondWith(serve(request, file));
});
