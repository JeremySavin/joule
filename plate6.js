// Local plate recognition. Menu indices refer to the bundled catalog, never the diary.
(() => {
  'use strict';
  const foods = [...FOODS, ...DISHES, ...USDA];
  const labels = Menu6.filter((n) => n >= 0)
    .map((n) => foods[n].name)
    .sort();
  const groups = [
    /^pizza\b/i,
    /^(filet mignon|beef steak)/i,
    /^(carrot, raw|carrots, cooked)/i,
    /^(cappuccino|flat white|latte)/i,
    /^(white|brown) rice,/i,
    /^(salmon avocado sushi|chicken avocado sushi|sushi)/i,
    /^(white|multigrain|wholemeal|sourdough) bread/i,
    /^(hamburger|beef cheeseburger)/i,
    /^(chicken )?caesar salad/i,
    /^mushrooms,/i,
    /^(baby )?spinach,/i,
    /^(sweetcorn kernels|corn, cooked)/i,
    /^kale,/i,
    /^(chicken thigh, cooked|chicken breast, cooked|roast chicken)/i,
    /^tea, hot/i,
  ];
  const noDetail = () => ({
    ranks: [],
    uncertain: true,
    reason: 'Too little detail. Try a closer, well-lit photo or describe the meal.',
  });
  // Cosines aren't probabilities. Give priority to the overall image, while
  // preserving local peaks from smaller foods in separate parts of the frame.
  function rank(scores) {
    const main = scores[0];
    if (!main) return noDetail();
    const views = scores.filter(Boolean);
    if (!views.every((v) => v.length === Menu6.length && v.every(Number.isFinite)))
      throw Error('Incompatible model');
    const best = (v, food) => Math.max(...v.filter((_, i) => Menu6[i] >= 0 === food));
    if (best(main, true) < 0.205 || best(main, false) >= best(main, true)) {
      return {
        ranks: [],
        uncertain: true,
        reason: 'No clear food in this view. Tap a food to zoom in, or describe it below.',
      };
    }
    const crops = views.slice(1).filter((v) => best(v, true) > best(v, false));
    const options = Menu6.map((n, i) => {
      if (n < 0) return null;
      const f = foods[n],
        whole = main[i],
        peak = Math.max(whole, ...crops.map((v) => v[i]));
      const score =
        scores.length === 2 && crops.length
          ? 0.6 * whole + 0.4 * crops[0][i]
          : Math.max(0.72 * whole + 0.28 * peak, peak - 0.012);
      const group = groups.findIndex((re) => re.test(f.name));
      return { food: f, score, group: group < 0 ? f.name : group, detail: peak - whole > 0.017 };
    })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    const seen = new Set(),
      ranks = [];
    for (const o of options) {
      if (seen.has(o.group)) continue;
      seen.add(o.group);
      ranks.push(o);
      if (ranks.length === 5) break;
    }
    const uncertain = ranks[0].score < 0.255 || ranks[0].score - ranks[1].score < 0.012;
    return { ranks, uncertain };
  }
  function frames(image, region) {
    const w = image.naturalWidth,
      h = image.naturalHeight,
      s = Math.min(w, h);
    if (!s) throw Error('No photo');
    const box = document.createElement('canvas');
    box.width = box.height = 224;
    const ctx = box.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    const regions = region
      ? [
          [region[0] * w, region[1] * h, 0.38],
          [region[0] * w, region[1] * h, 0.56],
        ]
      : [
          [w / 2, h / 2, 1],
          ...[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([x, y]) => [w / 2 + x * 0.19 * s, h / 2 + y * 0.19 * s, 0.51]),
        ];
    const result = regions.map(([x, y, k]) => {
      const side = Math.round(k * s),
        start = (p, length) => Math.round(Math.min(Math.max(0, p - side / 2), length - side));
      ctx.clearRect(0, 0, 224, 224);
      ctx.drawImage(image, start(x, w), start(y, h), side, side, 0, 0, 224, 224);
      const bytes = ctx.getImageData(0, 0, 224, 224).data;
      for (let c = 0; c < 3; c++) {
        let sum = 0,
          sq = 0,
          n = bytes.length / 4;
        for (let j = c; j < bytes.length; j += 4) {
          sum += bytes[j];
          sq += bytes[j] * bytes[j];
        }
        if (sq / n - (sum / n) ** 2 > 36) return bytes;
      }
      return null;
    });
    box.width = box.height = 1;
    return result;
  }
  let worker,
    serial = 0,
    busy,
    timeout;
  function cancel() {
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
    if (busy) busy(new Error('Scan cancelled'));
    busy = null;
  }
  async function compare(image, region, status) {
    if (busy) cancel();
    const pixels = frames(image, region);
    if (!pixels[0]) return noDetail();
    clearTimeout(timeout);
    const id = ++serial;
    if (!worker) worker = new Worker('./infer6.js?v=6');
    return new Promise((resolve, reject) => {
      busy = reject;
      const fail = () => {
        if (busy && serial === id) cancel();
      };
      const tick = () => {
        clearTimeout(timeout);
        timeout = setTimeout(fail, 90000);
      };
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (data.id !== id || !busy) return;
        if (data.message) {
          tick();
          status(data.message);
          return;
        }
        if (data.failed) {
          fail();
          return;
        }
        try {
          const result = rank(data.scores);
          busy = null;
          clearTimeout(timeout);
          timeout = setTimeout(cancel, 60000);
          resolve({ ...result, installed: data.installed });
        } catch {
          fail();
        }
      };
      tick();
      try {
        worker.postMessage(
          { id, pixels },
          pixels.filter(Boolean).map((v) => v.buffer),
        );
      } catch {
        fail();
      }
    });
  }
  async function ready() {
    try {
      const key = 'joule-clip-v6-' + new URL('./', document.baseURI).href;
      if (!(await caches.has(key))) return false;
      return (await (await caches.open(key)).keys()).length === 7;
    } catch {
      return false;
    }
  }
  globalThis.Plate6 = Object.freeze({ compare, cancel, ready, rank, labels });
})();
