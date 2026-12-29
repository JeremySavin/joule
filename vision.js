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
  function crop(image, region) {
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
    return ctx.getImageData(0, 0, 224, 224).data;
  }

  // Ignore a few bright specks, borders and sensor noise. Using each channel
  // separately still accepts colourful subjects of similar brightness.
  function blank(pixels) {
    const count = pixels.length / 4;
    for (let channel = 0; channel < 3; channel++) {
      const hist = new Uint32Array(256);
      for (let i = channel; i < pixels.length; i += 4) hist[pixels[i]]++;
      let lo = 0, hi = 255, below = 0, above = 0;
      while (below + hist[lo] <= count * 0.03) below += hist[lo++];
      while (above + hist[hi] <= count * 0.03) above += hist[hi--];
      if (hi - lo >= 16) return false;
    }
    return true;
  }

  function getInput(pixels) {
    const n = 224 * 224,
      array = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      array[i] = (pixels[i * 4] / 255 - 0.485) / 0.229;
      array[i + n] = (pixels[i * 4 + 1] / 255 - 0.456) / 0.224;
      array[i + n * 2] = (pixels[i * 4 + 2] / 255 - 0.406) / 0.225;
    }
    return array;
  }
  async function infer(pixels) {
    if (!loading)
      loading = init().catch((e) => {
        loading = null;
        throw e;
      });
    const session = await loading;
    const input = new ort.Tensor('float32', getInput(pixels), [1, 3, 224, 224]);
    const out = await session.run({ input });
    const logits = Array.from(out.output1.data);
    if (logits.length !== DISHES.length || !logits.every(Number.isFinite))
      throw Error('Model output is invalid.');
    const max = Math.max(...logits),
      exp = logits.map((x) => Math.exp(x - max)),
      total = exp.reduce((a, b) => a + b);
    return exp.map((value) => value / total);
  }

  function topFive(scores) {
    return scores
      .map((score, i) => ({ food: DISHES[i], score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  }

  async function classify(image, region = [0.5, 0.5, 0.875]) {
    return topFive(await infer(crop(image, region)));
  }

  async function compare(image, region) {
    const [x, y, size = 0.55] = region ?? [0.5, 0.5, 0.875];
    if (![x, y, size].every(Number.isFinite) || size <= 0 || size > 1)
      throw new RangeError('Select a point inside the photo.');
    const scales = [size, size === 1 ? 0.9 : Math.min(1, size * 1.2), size * 0.8];
    const weights = [0.55, 0.25, 0.2];
    const totals = DISHES.map(() => 0);
    const leaders = new Set();
    let weak = false, weight = 0;
    // Run one crop at a time and combine full distributions before ranking.
    // Closely related views are a cross-check, not independent measurements.
    for (let i = 0; i < scales.length; i++) {
      const pixels = crop(image, [x, y, scales[i]]);
      if (blank(pixels)) {
        if (!i)
          return {
            ranks: [],
            uncertain: true,
            reason: 'Too little detail. Try a closer, well-lit photo of the food.',
          };
        weak = true;
        continue;
      }
      const scores = await infer(pixels);
      const high = Math.max(...scores);
      leaders.add(scores.indexOf(high));
      if (high < 0.35) weak = true;
      weight += weights[i];
      scores.forEach((score, j) => (totals[j] += weights[i] * score));
    }
    const ranks = topFive(totals.map((v) => v / weight));
    let reason = '';
    if (leaders.size > 1) reason = 'Different crops suggest different foods. Check the matches.';
    else if (weak || ranks[0].score < 0.5 || ranks[0].score - ranks[1].score < 0.2)
      reason = 'No clear match. Check the options or search for the food.';
    return { ranks, uncertain: !!reason, reason };
  }
  globalThis.Vision = { classify, compare };
})();
