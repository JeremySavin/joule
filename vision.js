/* Local Food-101. No image pixels leave the browser. */
(() => {
  let loading;
  async function init() {
    if (!window.ort)
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = './ort.wasm.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.append(s);
      });
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = new URL('./', document.baseURI).href;
    return ort.InferenceSession.create(new URL('./food101.onnx', document.baseURI).href, {
      executionProviders: ['wasm'],
    });
  }
  function getInput(image, region) {
    const w = image.naturalWidth || image.width,
      h = image.naturalHeight || image.height;
    const [cx, cy, scale] = region;
    const s = Math.min(w, h) * scale,
      x = Math.min(Math.max(0, cx * w - s / 2), w - s),
      y = Math.min(Math.max(0, cy * h - s / 2), h - s);
    const canvas = document.createElement('canvas');
    canvas.height = canvas.width = 224;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, x, y, s, s, 0, 0, 224, 224);
    const pixels = ctx.getImageData(0, 0, 224, 224).data;
    const n = 224 * 224,
      array = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      array[i] = (pixels[i * 4] / 255 - 0.485) / 0.229;
      array[i + n] = (pixels[i * 4 + 1] / 255 - 0.456) / 0.224;
      array[i + n * 2] = (pixels[i * 4 + 2] / 255 - 0.406) / 0.225;
    }
    return array;
  }
  async function classify(image, region = [0.5, 0.5, 0.875]) {
    if (!loading)
      loading = init().catch((e) => {
        loading = null;
        throw e;
      });
    const session = await loading;
    const input = new ort.Tensor('float32', getInput(image, region), [1, 3, 224, 224]);
    const out = await session.run({ input });
    const logits = Array.from(out.output1.data);
    if (logits.length !== DISHES.length || !logits.every(Number.isFinite))
      throw Error('Model output is invalid.');
    const max = Math.max(...logits),
      exp = logits.map((x) => Math.exp(x - max)),
      total = exp.reduce((a, b) => a + b);
    return exp
      .map((e, i) => ({ food: DISHES[i], score: e / total }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }
  globalThis.Vision = { classify };
})();
