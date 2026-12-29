// Progress photos have their own store. They never enter the food classifier.
(() => {
  'use strict';
  const STORE = 'photos';
  const PREFIX = 'data:image/jpeg;base64,';
  const MAX_TOTAL = 40 * 1024 * 1024;
  const EDGE = 1280;
  const dateOK = (s) =>
    typeof s === 'string' &&
    /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const size = (rows) => rows.reduce((n, r) => n + r.photo.length, 0);
  const label = (day) =>
    new Date(day + 'T12:00').toLocaleDateString('en-AU', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  function jpegURL(value) {
    if (typeof value !== 'string' || value.length > 3 * 1024 * 1024 || !value.startsWith(PREFIX))
      return false;
    const payload = value.slice(PREFIX.length);
    if (!payload.length || payload.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload))
      return false;
    const raw = atob(payload);
    const byte = (i) => raw.charCodeAt(i);
    const word = (i) => byte(i) * 256 + byte(i + 1);
    if (word(0) !== 0xffd8 || word(raw.length - 2) !== 0xffd9) return false;
    // Require a JPEG frame within our canvas limit before handing it to an image decoder.
    let p = 2,
      frame = false;
    while (p + 4 < raw.length) {
      if (byte(p++) !== 255) return false;
      while (byte(p) === 255) p++;
      const marker = byte(p++),
        n = word(p);
      if (!Number.isInteger(n) || n < 2 || p + n > raw.length - 2) return false;
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const w = word(p + 5),
          h = word(p + 3);
        if (frame || n < 8 || !w || !h || w > EDGE || h > EDGE) return false;
        frame = true;
      }
      if (marker === 0xda) return frame && n >= 6 && p + n < raw.length - 2;
      p += n;
    }
    return false;
  }
  function valid(rows) {
    if (!Array.isArray(rows) || rows.length > 3000) return false;
    const seen = new Set();
    let total = 0;
    try {
      for (const row of rows) {
        if (
          !row ||
          !Object.hasOwn(row, 'day') ||
          !Object.hasOwn(row, 'photo') ||
          Object.keys(row).length !== 2 ||
          !dateOK(row.day) ||
          seen.has(row.day) ||
          (total += row.photo.length) > MAX_TOTAL ||
          !jpegURL(row.photo)
        )
          return false;
        seen.add(row.day);
      }
      return true;
    } catch {
      return false;
    }
  }

  function access(mode, run) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('joule-progress-v1', 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'day' });
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction(STORE, mode);
          let result, error;
          tx.oncomplete = () => resolve(result);
          tx.onabort = () => reject(error || tx.error || Error('Storage unavailable'));
          const abort = (e) => {
            error = e;
            tx.abort();
          };
          try {
            run(
              tx.objectStore(STORE),
              (v) => {
                result = v;
              },
              abort,
            );
          } catch (e) {
            abort(e);
          }
        } catch (e) {
          reject(e);
        } finally {
          db.close();
        }
      };
    });
  }
  function all() {
    return access('readonly', (store, done) => {
      const q = store.getAll();
      q.onsuccess = () => done(q.result);
    });
  }
  async function replace(rows) {
    if (!valid(rows)) throw Error('Invalid progress photos.');
    const clean = rows.map(({ day, photo }) => ({ day, photo }));
    await access('readwrite', (store) => {
      store.clear();
      for (const row of clean) store.add(row);
    });
  }
  class GalleryError extends Error {}
  function change(day, previous, photo) {
    if (!dateOK(day) || (photo !== null && !valid([{ day, photo }])))
      throw new GalleryError('Choose another image or date.');
    return access('readwrite', (store, done, abort) => {
      const q = store.getAll();
      q.onsuccess = () => {
        try {
          const rows = q.result;
          const old = rows.find((r) => r.day === day)?.photo;
          if (old !== previous)
            throw new GalleryError(
              'This date changed in another tab. Reopen your photos before editing.',
            );
          if (photo === null) {
            store.delete(day);
            return;
          }
          if (
            size(rows) - (old?.length || 0) + photo.length > MAX_TOTAL ||
            (!old && rows.length >= 3000)
          )
            throw new GalleryError(
              'Your photo collection is full. Save an encrypted backup before removing older images.',
            );
          store.put({ day, photo });
        } catch (e) {
          abort(e);
        }
      };
    });
  }

  async function compress(file) {
    if (
      !file.size ||
      file.size > 40 * 1024 * 1024 ||
      !/^(image\/(jpe?g|png|webp|heic|heif|avif))$/i.test(file.type)
    )
      throw new GalleryError('Choose a JPEG, PNG or compatible phone photo up to 40 MB.');
    const src = URL.createObjectURL(file);
    const canvas = document.createElement('canvas');
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const w = img.naturalWidth,
        h = img.naturalHeight;
      if (!w || !h) throw Error('Bad dimensions');
      const scale = Math.min(1, EDGE / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Re-encode pixels only. Never persist the source file, EXIF, GPS or filename.
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL('image/jpeg', 0.82);
      if (!jpegURL(photo)) throw Error('Encoding failed');
      return photo;
    } finally {
      URL.revokeObjectURL(src);
      canvas.width = canvas.height = 0;
    }
  }

  function show({ open, ic, back, changed, toast }) {
    let rows = [],
      before = '',
      after = '',
      mode = 'wipe';
    const button = (id, body, cls = 'chip') =>
      `<button type="button" data-gg="${id}" class="${cls}">${body}</button>`;
    const row = (day) => rows.find((v) => v.day === day);
    const photoLabel = (day) => `Progress photo taken on ${label(day)}`;
    const picker = `<div class="snapbuttons gg-pick">
      <label class="primary">${ic('camera', 19)}Camera<input type="file" accept="image/*" capture="user"></label>
      <label class="chip">${ic('image-plus', 19)}Choose photo<input type="file" accept="image/*"></label></div>`;
    const describe =
      'A compressed copy stays in this browser. Clearing site data can erase it. Encrypted backups include your progress photos.';
    function panel(body, prev = back) {
      open(
        'Progress photos',
        `<div id="gg">${body}<p id="gg-status" role="status" hidden></p></div>`,
        prev,
      );
      const root = document.getElementById('gg');
      const $ = (query) => root.querySelector(query);
      const click = (name, fn) => {
        $(`[data-gg="${name}"]`).onclick = fn;
      };
      const message = (s, error = false) => {
        const el = $('#gg-status');
        el.hidden = false;
        el.className = error ? 'warn' : 'quiet';
        el.textContent = s;
        if (error) el.scrollIntoView?.({ block: 'nearest' });
      };
      const asyncRun = async (status, fn, fallback) => {
        const controls = root.querySelectorAll('button,input,select');
        controls.forEach((el) => (el.disabled = true));
        message(status);
        try {
          await fn();
        } catch (e) {
          message(e instanceof GalleryError ? e.message : fallback, true);
        } finally {
          controls.forEach((el) => (el.disabled = false));
        }
      };
      const set = (query, day, src = row(day)?.photo) => {
        const img = $(query);
        img.alt = photoLabel(day);
        img.src = src;
      };
      return { root, $, click, message, asyncRun, set };
    }
    function bindPicker(ui, day, prev) {
      ui.root.querySelectorAll('.gg-pick input').forEach(
        (el) =>
          (el.onchange = () => {
            const file = el.files[0];
            el.value = '';
            if (!file) return;
            ui.asyncRun(
              'Preparing photo…',
              async () => {
                const photo = await compress(file);
                if (ui.root.isConnected) preview(day || Tide.date(), photo, prev);
              },
              'Couldn’t open this photo. Try a JPEG or PNG.',
            );
          }),
      );
    }
    function commit(ui, day, photo) {
      return ui.asyncRun(
        photo ? 'Saving photo…' : 'Removing photo…',
        async () => {
          await change(day, row(day)?.photo, photo);
          changed?.();
          if (!ui.root.isConnected) return;
          await load(photo ? day : null);
          toast?.(photo ? 'Progress photo saved' : 'Progress photo removed');
        },
        'Couldn’t change your photos. Check browser storage and try again.',
      );
    }
    function preview(day, photo, prev) {
      const ui = panel(
        `<div class="gg-preview"><img alt="New progress photo"></div>
        <label class="field">Photo date<input type="date" min="1900-01-01" max="${Tide.date()}" required></label>
        <p class="quiet">${describe}</p>
        ${button('save', 'Save photo', 'primary fill')}${button('cancel', 'Cancel', 'link fill')}`,
        prev,
      );
      ui.$('img').src = photo;
      const input = ui.$('input');
      input.value = day;
      function check() {
        ui.$('[data-gg=save]').textContent = row(input.value) ? 'Review replacement' : 'Save photo';
      }
      input.oninput = check;
      check();
      ui.click('cancel', prev);
      ui.click('save', () => {
        if (!input.reportValidity() || !dateOK(input.value)) return;
        if (!row(input.value)) return commit(ui, input.value, photo);
        const chosen = input.value;
        const confirm = panel(
          `<h3>Replace the photo from ${label(chosen)}?</h3>
          <div class="gg-replace"><div><img alt="Saved photo"><small>Saved</small></div><div><img alt="New photo"><small>New</small></div></div>
          <p>Only one photo fits each date. Replacing this copy is permanent. Older backups may still contain it.</p>
          ${button('keep', 'Keep saved photo', 'chip fill')}${button('replace', 'Replace saved photo', 'danger fill')}`,
          () => preview(chosen, photo, prev),
        );
        confirm.$('img').src = row(chosen).photo;
        confirm.$('img[alt="New photo"]').src = photo;
        confirm.click('keep', () => preview(chosen, photo, prev));
        confirm.click('replace', () => commit(confirm, chosen, photo));
      });
    }
    function manage(day) {
      const ui = panel(
        `<h3>${label(day)}</h3><div class="gg-preview"><img></div>
        <p class="quiet">Choose a replacement or save a photo for a different date.</p>
        ${picker}${button('remove', ic('trash-2', 18) + 'Remove photo', 'danger fill')}`,
        home,
      );
      ui.set('img', day);
      const prev = () => manage(day);
      bindPicker(ui, day, prev);
      ui.click('remove', () => {
        const confirm = panel(
          `<h3>Remove the photo from ${label(day)}?</h3>
          <p>This permanently removes the photo from your gallery. Older backups may still contain it.</p>
          ${button('keep', 'Keep photo', 'chip fill')}${button('delete', 'Delete this photo', 'danger fill')}`,
          prev,
        );
        confirm.click('keep', prev);
        confirm.click('delete', () => commit(confirm, day, null));
      });
    }
    function home() {
      const pair = rows.length > 1;
      const options = (list, chosen) =>
        list
          .map(
            ({ day }) =>
              `<option value="${day}" ${chosen === day ? 'selected' : ''}>${label(day)}</option>`,
          )
          .join('');
      const days = pair ? (Date.parse(after) - Date.parse(before)) / 86400000 : 0;
      const empty = `<div class="gg-empty">${ic('image-plus', 40)}<h3>Start a photo timeline</h3>
        <p>Save one photo per day. After two dates you can compare them with a slider or side by side.</p></div>`;
      const single =
        rows.length === 1
          ? `<div class="gg-title"><h3>${label(after)}</h3>${button('manage', ic('pencil', 16) + 'Manage', 'link')}</div>
        <div class="gg-preview"><img></div><p class="quiet">Add a second date to compare photos.</p>`
          : '';
      const both = pair
        ? `<div class="gg-title"><h3>${days} ${days === 1 ? 'day' : 'days'} apart</h3>
          <div class="segments">${button('wipe', 'Slider', mode === 'wipe' ? 'active' : '') + button('split', 'Side by side', mode === 'split' ? 'active' : '')}</div></div>
        <div class="gg-stage gg-${mode}">
          <div class="gg-pic"><img><span>Earlier</span></div><div class="gg-pic"><img><span>Later</span></div>
          ${
            mode === 'wipe'
              ? `<div class="gg-line" aria-hidden="true"><span>${ic('chevron-left', 16) + ic('chevron-right', 16)}</span></div>
            <input type="range" min="0" max="100" value="50" aria-label="Reveal earlier photo">`
              : ''
          }
        </div>
        <div class="gg-dates"><div><label class="field">Earlier<select id="gg-a">${options(rows.slice(0, -1), before)}</select></label>
          ${button('manageA', ic('pencil', 15) + 'Manage earlier', 'link')}</div>
          <div><label class="field">Later<select id="gg-b">${options(rows.slice(1), after)}</select></label>
          ${button('manageB', ic('pencil', 15) + 'Manage later', 'link')}</div></div>`
        : '';
      const ui = panel(`<div id="gg-display">${rows.length ? single + both : empty}</div>
        ${picker}<p class="quiet">For a consistent view, use the same spot, distance and lighting.</p>
        <details><summary>${rows.length} ${rows.length === 1 ? 'photo' : 'photos'} · ${(size(rows) / 1048576).toFixed(1)} of 40 MB</summary>
          <p class="quiet">${describe} Anyone using this browser can view the gallery. Progress photos stay separate from meal scans.</p></details>
        ${rows.length ? '' : '<p class="quiet">' + describe + '</p>'}`);
      bindPicker(ui, null, home);
      if (!rows.length) return;
      if (!pair) {
        ui.set('img', after);
        ui.click('manage', () => manage(after));
        return;
      }
      ui.set('.gg-pic:first-child img', before);
      ui.set('.gg-pic:nth-child(2) img', after);
      ui.click('manageA', () => manage(before));
      ui.click('manageB', () => manage(after));
      for (const type of ['wipe', 'split']) {
        ui.$(`[data-gg="${type}"]`).setAttribute('aria-pressed', String(mode === type));
        ui.click(type, () => {
          if (type !== mode) {
            mode = type;
            home();
          }
        });
      }
      ui.$('#gg-a').onchange = (e) => {
        before = e.target.value;
        if (after <= before) after = rows.at(-1).day;
        home();
      };
      ui.$('#gg-b').onchange = (e) => {
        after = e.target.value;
        if (before >= after) before = rows[0].day;
        home();
      };
      if (mode === 'wipe') {
        const input = ui.$('.gg-stage input'),
          stage = ui.$('.gg-stage');
        const set = () => {
          stage.style.setProperty('--divider', input.value + '%');
          input.setAttribute(
            'aria-valuetext',
            input.value + '% earlier, ' + (100 - input.value) + '% later',
          );
        };
        input.oninput = set;
        set();
        const move = (e) => {
          const rect = stage.getBoundingClientRect();
          input.value = Math.round((100 * (e.clientX - rect.left)) / rect.width);
          set();
        };
        input.onpointerdown = (e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.preventDefault();
          input.setPointerCapture(e.pointerId);
          move(e);
        };
        input.onpointermove = (e) => {
          if (input.hasPointerCapture(e.pointerId)) move(e);
        };
      }
    }
    async function load(day) {
      const ui = panel('<p>Opening your photos…</p>');
      try {
        rows = await all();
        if (!ui.root.isConnected) return;
        if (!valid(rows)) throw Error('Invalid stored photos');
        before = rows[0]?.day;
        after = rows.at(-1)?.day;
        if (day && row(day) && day > before) after = day;
        home();
      } catch {
        if (ui.root.isConnected)
          ui.message(
            'Your photos couldn’t be loaded. Check browser storage and reopen the gallery.',
            true,
          );
      }
    }
    return load();
  }
  globalThis.Gallery5 = Object.freeze({ open: show, all, valid, replace });
})();
