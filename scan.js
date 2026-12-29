// The camera is opened only by start(). Only lookup() sends a barcode off-device.
(() => {
  'use strict';

  const formats = ['ean_13', 'ean_8', 'upc_a'];
  const decoderURL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
  const integrity = 'sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB';
  let decoderLoad;

  // GTIN check digit, counted from the right. Leading zeroes are significant.
  function valid(code) {
    if (!/^(?:\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return false;
    let sum = 0;
    for (let i = code.length - 1, weight = 1; i >= 0; i--, weight = 4 - weight) {
      sum += Number(code[i]) * weight;
    }
    return sum % 10 === 0;
  }

  function loadDecoder() {
    if (globalThis.ZXing) return Promise.resolve(globalThis.ZXing);
    if (!decoderLoad) {
      decoderLoad = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.crossOrigin = 'anonymous';
        script.integrity = integrity;
        script.referrerPolicy = 'no-referrer';
        script.src = decoderURL;
        const timer = setTimeout(() => finish(false), 10000);
        function finish(ok) {
          clearTimeout(timer);
          script.onload = script.onerror = null;
          script.remove();
          if (ok && globalThis.ZXing) resolve(globalThis.ZXing);
          else reject(new Error('The barcode reader could not load. Check your connection or type the barcode.'));
        }
        script.onload = () => finish(true);
        script.onerror = () => finish(false);
        document.head.appendChild(script);
      }).catch(error => {
        decoderLoad = undefined; // allow a new scan after a network failure
        throw error;
      });
    }
    return decoderLoad;
  }

  async function softwareReader() {
    const z = await loadDecoder();
    const reader = new z.MultiFormatReader();
    const types = formats.map(format => z.BarcodeFormat[format.toUpperCase()]);
    reader.setHints(new Map([[z.DecodeHintType.POSSIBLE_FORMATS, types]]));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    return video => {
      // Only the middle strip is needed for a horizontal retail barcode.
      const w = video.videoWidth, h = video.videoHeight;
      const strip = Math.min(h, Math.round(w * 0.4));
      if (!w || !strip) return;
      const width = Math.min(1280, w);
      const height = Math.round(strip * width / w);
      if (width !== canvas.width) canvas.width = width;
      if (height !== canvas.height) canvas.height = height;
      ctx.drawImage(video, 0, (h - strip) / 2, w, strip, 0, 0, width, height);
      const source = new z.HTMLCanvasElementLuminanceSource(canvas);
      const bitmap = new z.BinaryBitmap(new z.HybridBinarizer(source));
      try { return reader.decodeWithState(bitmap).getText(); }
      catch { return undefined; } // no readable code in this frame
    };
  }

  async function nativeReader() {
    const Detector = globalThis.BarcodeDetector;
    if (!Detector) return;
    try {
      const supported = await Detector.getSupportedFormats();
      if (!supported.includes('ean_13')) return;
      const detector = new Detector({ formats: formats.filter(f => supported.includes(f)) });
      return async video => (await detector.detect(video)).find(hit => valid(hit.rawValue))?.rawValue;
    } catch { return undefined; }
  }

  function start(video, onDigits, onError) {
    let stopped = false, stream, frameTimer, timeout;
    const release = source => source?.getTracks().forEach(track => track.stop());
    const onHide = () => {
      if (document.hidden && stream) fail('Scan paused. Open the camera again or type the barcode.');
    };

    function stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(frameTimer);
      clearTimeout(timeout);
      globalThis.removeEventListener?.('pagehide', stop);
      globalThis.document?.removeEventListener('visibilitychange', onHide);
      release(stream);
      if (stream && video.srcObject === stream) {
        video.pause();
        video.srcObject = null;
      }
    }
    function fail(message) {
      if (stopped) return;
      stop();
      onError(message);
    }

    async function scan() {
      if (globalThis.isSecureContext === false || !globalThis.navigator?.mediaDevices?.getUserMedia) {
        return fail('Camera unavailable. Open the app over HTTPS or type the barcode.');
      }
      globalThis.addEventListener?.('pagehide', stop);
      globalThis.document?.addEventListener('visibilitychange', onHide);
      timeout = setTimeout(() => fail('Camera timed out. Try again or type the barcode.'), 30000);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
        });
        // Permission can arrive after the user has already closed the sheet.
        if (stopped) return release(stream);
        stream.getTracks().forEach(track => track.addEventListener?.('ended', () =>
          fail('The camera stopped. Try again or type the barcode.'), { once: true }));
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;
        await video.play();
      } catch (error) {
        return fail(error.name === 'NotAllowedError'
          ? 'Allow camera access in your browser settings or type the barcode.'
          : 'Could not start the camera. Close other camera apps or type the barcode.');
      }
      if (stopped) return;
      let read = await nativeReader();
      if (stopped) return;
      let native = !!read;
      if (!read) read = await softwareReader();
      if (stopped) return;
      clearTimeout(timeout);
      timeout = setTimeout(() => fail('No barcode detected. Try better light or type the barcode.'), 45000);

      async function frame() {
        if (stopped) return;
        let code;
        if (video.readyState >= 2) {
          try { code = await read(video); }
          catch {
            if (stopped) return;
            if (!native) return fail('Could not read this camera. Type the barcode instead.');
            native = false;
            try { read = await softwareReader(); }
            catch (error) { return fail(error.message); }
          }
        }
        if (stopped) return;
        if (code && valid(code)) {
          stop();
          onDigits(code);
        } else {
          frameTimer = setTimeout(frame, native ? 130 : 220);
        }
      }
      await frame();
    }

    // Always return a stop function before either callback can run.
    Promise.resolve().then(() => !stopped && scan()).catch(error =>
      fail(error.message || 'Scan unavailable. Type the barcode instead.'));
    return stop;
  }

  function number(value) {
    if (typeof value === 'string' && value.trim()) value = Number(value);
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }

  function parse(product, barcode) {
    const n = product.nutriments ?? {};
    const p = number(n.proteins_100g), c = number(n.carbohydrates_100g), f = number(n.fat_100g);
    const kj = number(n['energy-kj_100g']) ?? number(n.energy_100g);
    const kcal = number(n['energy-kcal_100g']) ?? (kj === undefined ? undefined : Math.round(kj / 4.184));
    if (kcal === undefined || kcal > 1000 || [p, c, f].some(x => x === undefined || x > 100) ||
        p + c + f > 105 || (kcal === 0 && p + c + f > 1)) {
      throw new Error('Nutrition data is missing or inconsistent. Add the values from the label manually.');
    }
    const text = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    const label = text(product.product_name_en) || text(product.product_name) || 'Product ' + barcode;
    const brand = text(product.brands).split(',')[0].trim();
    const name = (brand && !label.toLowerCase().includes(brand.toLowerCase())
      ? label + ' · ' + brand : label).slice(0, 100);
    const portion = number(product.serving_quantity);
    const grams = portion > 0 && portion <= 2000 ? portion : 100;
    const fibre=number(n.fiber_100g);
    return { name, kcal, p, c, f, grams, barcode, ...(fibre!=null&&fibre<=100?{fibre}:{}) };
  }

  // Open Food Facts uses a 15 product reads/minute/IP budget. No background polling.
  const requests = [];
  async function lookup(code) {
    const barcode = String(code ?? '').replace(/[\s-]/g, '');
    if (!valid(barcode)) throw new Error('Check the barcode digits. Enter the full number printed below the bars.');
    if (globalThis.navigator?.onLine === false) {
      throw new Error('Barcode lookup needs internet. Search saved foods or add this item manually.');
    }
    const now = Date.now();
    while (requests.length && requests[0] <= now - 60000) requests.shift();
    const busy = 'Too many lookups. Wait a minute or add this item manually.';
    if (requests.length >= 15) throw new Error(busy);
    requests.push(now);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    // Browser clients cannot reliably override User-Agent. Pass the application
    // name in query parameters and let the browser identify its origin.
    const fields = 'product_name,product_name_en,brands,nutriments,serving_quantity';
    const url = 'https://world.openfoodfacts.org/api/v2/product/' + barcode
      + '?fields=' + fields + '&app_name=Tide&app_version=1.0';
    const missing = 'No matching product. Check the digits or add this food manually.';
    const unavailable = 'Open Food Facts is unavailable. Check your connection or add this food manually.';
    let response, data;
    try {
      response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (response.ok) data = await response.json();
    } catch {
      throw new Error(controller.signal.aborted
        ? 'Barcode lookup timed out. Try again or add this food manually.' : unavailable);
    } finally {
      clearTimeout(timeout);
    }
    if (response.status === 429) throw new Error(busy);
    if (response.status === 404) throw new Error(missing);
    if (!response.ok) throw new Error(unavailable);
    if (!data?.product || Number(data.status) === 0) throw new Error(missing);
    return parse(data.product, barcode);
  }

  globalThis.Scanner = Object.freeze({ start, lookup });
})();
