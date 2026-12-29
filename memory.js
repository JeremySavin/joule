// Compare only the small meal thumbnails that are already in this diary.
// Nothing is stored separately, so editing or deleting a food also changes its suggestion.
(() => {
  'use strict';
  const edge = 110,
    grid = 7,
    cells = grid * grid;
  const valid = (flag) => flag === undefined || typeof flag === 'boolean';
  const isThumb = (s) =>
    typeof s === 'string' &&
    s.length < 100001 &&
    /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(s);

  function describe(rgba) {
    if (rgba?.length !== edge * edge * 4) return null;
    // Compare the layout, tint and local contrast, downweighting the edges of the plate.
    const tiles = Array.from({ length: cells }, () => ({ l: 0, rg: 0, bg: 0, sq: 0, n: 0 }));
    let total = 0,
      energy = 0;
    for (let row = 0, i = 0; row < edge; row++) {
      for (let col = 0; col < edge; col++, i += 4) {
        const tile =
          tiles[Math.floor((row * grid) / edge) * grid + Math.floor((col * grid) / edge)];
        const r = rgba[i],
          g = rgba[i + 1],
          b = rgba[i + 2],
          l = (r + 2 * g + b) / 4;
        tile.l += l;
        tile.rg += r - g;
        tile.bg += b - g;
        tile.sq += l * l;
        tile.n++;
        total += l;
        energy += l * l;
      }
    }
    const mean = total / (edge * edge);
    if (energy / (edge * edge) - mean * mean < 100) return null;
    return {
      mean,
      tiles: tiles.map((t) => {
        const l = t.l / t.n;
        return {
          l: l - mean,
          rg: t.rg / t.n,
          bg: t.bg / t.n,
          sd: Math.sqrt(Math.max(0, t.sq / t.n - l * l)),
        };
      }),
    };
  }

  function distance(a, b) {
    if (!a || !b) return Infinity;
    let closest = Infinity;
    for (let rotation = 0; rotation < 4; rotation++) {
      let sum = 0,
        count = 0;
      for (let i = 0; i < cells; i++) {
        const x = i % grid,
          y = Math.floor(i / grid);
        const u = a.tiles[i];
        const j = [i, x * grid + grid - 1 - y, cells - 1 - i, (grid - 1 - x) * grid + y][rotation];
        const v = b.tiles[j];
        const w = x && x < grid - 1 && y && y < grid - 1 ? 2 : 1;
        const tint = Math.abs(u.rg - v.rg) + Math.abs(u.bg - v.bg);
        sum += w * (Math.abs(u.l - v.l) + 0.7 * tint + 0.7 * Math.abs(u.sd - v.sd));
        count += w;
      }
      closest = Math.min(closest, sum / count);
    }
    return closest + Math.max(0, Math.abs(a.mean - b.mean) - 18) * 0.35;
  }

  function recent(days) {
    const seen = new Set(),
      out = [];
    const today = Tide.date();
    for (const day of Object.keys(days).sort().reverse()) {
      if (day > today) continue;
      const items = days[day].items;
      for (let i = items.length - 1; i >= 0; i--) {
        const food = items[i];
        if (!isThumb(food?.photo) || seen.has(food.photo)) continue;
        seen.add(food.photo);
        out.push({ day, food });
        if (out.length >= 36) return out;
      }
    }
    return out;
  }

  async function extract(photo, ctx) {
    if (!isThumb(photo)) return null;
    const image = new Image();
    image.src = photo;
    await image.decode();
    if (image.naturalWidth !== edge || image.naturalHeight !== edge) return null;
    ctx.drawImage(image, 0, 0);
    return describe(ctx.getImageData(0, 0, edge, edge).data);
  }

  async function match(thumb, days, current) {
    const candidates = recent(days);
    if (!candidates.length || !current()) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = edge;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const query = await extract(thumb, ctx);
    if (!query) return null;
    // Small exposure, zoom and framing changes are expected. A match
    // must clear the threshold even if only one old photo is available.
    let closest = 38,
      best = null;
    for (const candidate of candidates) {
      if (!current()) return null;
      try {
        const d = distance(query, await extract(candidate.food.photo, ctx));
        if (d < closest) {
          closest = d;
          best = candidate;
          if (d === 0) break;
        }
      } catch {
        /* Skip a corrupt thumbnail and continue with the remaining entries. */
      }
    }
    return current() ? best : null;
  }
  globalThis.JouleMemory = Object.freeze({ valid, match, describe, distance });
})();
