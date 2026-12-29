// Colours are stored as six-digit sRGB values. Contrast is checked after rounding.
(() => {
  'use strict';
  const defaults = Object.freeze({ bg: '#f5f5ef', accent: '#256650' });
  const isHex = (s) => typeof s === 'string' && /^#[\da-f]{6}$/i.test(s);
  const valid = (o) =>
    !!o && typeof o === 'object' && !Array.isArray(o) && isHex(o.bg) && isHex(o.accent);
  const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, fraction) => a.map((x, i) => Math.round(x + (b[i] - x) * fraction));
  const black = [0, 0, 0],
    white = [255, 255, 255];

  function luminance(colour) {
    const [r, g, b] = colour.map((c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  // Where black and white text have equal contrast against a midtone.
  const crossover = Math.sqrt(1.05 * 0.05) - 0.05;
  const dark = (o) => luminance(rgb((valid(o) ? o : defaults).bg)) < crossover;

  // Find the nearest mix on a monotonic path to a known safe colour.
  function adjust(from, to, passes) {
    if (passes(from)) return from;
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (passes(mix(from, to, mid))) hi = mid;
      else lo = mid;
    }
    return mix(from, to, hi);
  }

  function hue([r, g, b]) {
    const max = Math.max(r, g, b),
      span = max - Math.min(r, g, b);
    if (span < 6) return 160; // Soft green secondary tones for greys.
    const sector = max === r ? (g - b) / span : max === g ? 2 + (b - r) / span : 4 + (r - g) / span;
    return (360 + sector * 60) % 360;
  }
  function hsl(h, s, l) {
    return [0, 8, 4].map((offset) => {
      const k = (h / 30 + offset + 12) % 12;
      return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    });
  }

  function colours(o) {
    const theme = valid(o) ? o : defaults;
    const bg = rgb(theme.bg),
      accent = rgb(theme.accent);
    const night = dark(theme),
      endpoint = night ? white : black;
    const h = hue(accent);
    // Preserve enough contrast for white text on raised dark surfaces, even
    // for saturated midtones right at the light/dark transition.
    const cap = (colour) => adjust(colour, bg, (c) => luminance(c) <= 1.05 / 4.51 - 0.05);
    const lightTint = mix(white, accent, 0.2).map((c, i) => Math.max(c, bg[i]));
    const surface = night ? cap(mix(bg, lightTint, 0.09)) : white;
    const pale = night ? cap(mix(surface, mix(accent, white, 0.25), 0.14)) : mix(white, accent, 0.1);
    const levels = [bg, surface, pale].map(luminance);
    const limit = night ? Math.max(...levels) : Math.min(...levels);
    function foreground(candidate, minimum = 4.51) {
      return adjust(candidate, endpoint, (c) => {
        const y = luminance(c);
        return (night ? y > limit : y < limit) && ratio(y, limit) >= minimum;
      });
    }
    const ink = foreground(night ? rgb('#f6faf8') : rgb('#152720'));
    const sub = foreground(night ? rgb('#bbc9c3') : rgb('#586761'));
    const button = foreground(accent, 3.05);
    const label = luminance(button) < crossover ? white : black;
    return {
      '--bg': theme.bg,
      '--surface': hex(surface),
      '--ink': hex(ink),
      '--sub': hex(sub),
      '--line': hex(mix(surface, ink, night ? 0.16 : 0.13)),
      '--pale': hex(pale),
      '--blue': hex(foreground(accent)),
      '--button': hex(button),
      '--btntext': hex(label),
      '--hero': hex(hsl(h + 5, 0.43, 0.124)),
      '--glow': hex(hsl(h - 77, 0.825, 0.753)),
    };
  }
  globalThis.Palette = { defaults, valid, dark, colours };
})();
