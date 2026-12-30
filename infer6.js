// Local inference only. Loads static, integrity-checked assets from the app directory.
const assets = [
  ['menu6.bin', 874496, 'dc28c3450fc266f01e331c1ec1ffdd4e96ac25923d63bd2d409a946b25c1fb17'],
  ['j6-0.bin', 15000000, 'a8579c260d6304b287c9f8f2bdd6693eb071ef8d656d4bc433a8122c565a1b2c'],
  ['j6-1.bin', 15000000, '88b89db71271af8efdbb1beba398cef4804e5f4f6fe525653085e601fa3efcb0'],
  ['j6-2.bin', 15000000, '4d2aa3ca6d6943bcfdcd9443679414da438245173f9571cef5cc6a5b89e28911'],
  ['j6-3.bin', 15000000, 'b7d833dab9c4559b065097064c0325ae0e49be65cd4626169ab70ebc3c624dbc'],
  ['j6-4.bin', 15000000, '45328922429bd82813b9c46818b540d0e5617906ee4d4687f0b8250ad87157fe'],
  ['j6-5.bin', 14117001, 'f6c3ed9f7b66f53f430359296238e950e878d2c26524095b9f6a2a68d2777913'],
];

const root = new URL('./', self.location.href).href;
const readyCache = 'joule-clip-v6-' + root;
let engine = null,
  menu,
  installed = false;
const status = (id, message) => self.postMessage({ id, message });
async function asset(cache, spec) {
  const [file, length, hash] = spec,
    url = root + file;
  let existing;
  try {
    existing = await cache?.match(url);
  } catch {}
  for (let attempt = 0; attempt < 2; attempt++) {
    const prior = attempt === 0 && existing;
    if (!prior && !attempt) continue;
    const response =
      prior ||
      (await fetch(url, {
        credentials: 'omit',
        mode: 'same-origin',
        redirect: 'error',
        cache: 'no-cache',
      }));
    if (!response.ok || response.redirected) continue;
    const block = await response.arrayBuffer();
    if (block.byteLength !== length) continue;
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', block));
    if (Array.from(sum, (v) => v.toString(16).padStart(2, '0')).join('') !== hash) continue;
    if (!prior && cache)
      try {
        await cache.put(url, new Response(block.slice(0)));
      } catch {
        installed = false;
      }
    return block;
  }
  throw Error('Missing model file');
}
async function init(id) {
  let cache;
  try {
    cache = await caches.open(readyCache);
  } catch {}
  installed = !!cache;
  menu = new Float32Array(await asset(cache, assets[0]));
  const weights = new Uint8Array(assets.slice(1).reduce((n, q) => n + q[1], 0));
  let offset = 0;
  for (let i = 1; i < assets.length; i++) {
    status(id, 'Preparing enhanced scan · ' + i + ' of ' + (assets.length - 1));
    const bytes = await asset(cache, assets[i]);
    weights.set(new Uint8Array(bytes), offset);
    offset += bytes.byteLength;
  }
  status(id, 'Starting the on-device model…');
  importScripts(root + 'ort.wasm.min.js');
  ort.env.wasm.wasmPaths = root;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  engine = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] });
}
async function run(data) {
  const area = 224 * 224,
    values = new Float32Array(3 * area);
  const means = [0.48145466, 0.4578275, 0.40821073],
    devs = [0.26862954, 0.26130258, 0.27577711];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < area; i++)
      values[j * area + i] = (data[4 * i + j] / 255 - means[j]) / devs[j];
  const input = new ort.Tensor('float32', values, [1, 3, 224, 224]);
  let output;
  try {
    output = (await engine.run({ pixel_values: input })).image_embeds;
    const row = output.data,
      len = Math.hypot(...row);
    if (row.length !== 512 || !Number.isFinite(len) || !len) throw Error('No visual embedding');
    const scores = [];
    for (let j = 0; j < menu.length; j += 512) {
      let cos = 0;
      for (let k = 0; k < 512; k++) cos += menu[j + k] * row[k];
      scores.push(cos / len);
    }
    return scores;
  } finally {
    input.dispose();
    output?.dispose();
  }
}
self.onmessage = async ({ data: { id, pixels } }) => {
  try {
    if (!engine) await init(id);
    const scores = [];
    for (const view of pixels) {
      status(
        id,
        scores.length
          ? `Checking part ${scores.length} of ${pixels.length - 1}…`
          : 'Looking at the whole photo…',
      );
      scores.push(view ? await run(view) : null);
    }
    self.postMessage({ id, scores, installed });
  } catch {
    self.postMessage({ id, failed: true });
  }
};
