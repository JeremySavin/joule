// Portable, local-only backups. The browser keeps a public key for unattended saves.
// The private key only appears on disk wrapped under a key derived from the passphrase.
(() => {
  'use strict';
  const STORE = 'backups';
  const META = 'settings';
  const MAX_BYTES = 64 * 1024 * 1024;
  const MAX_HEADER = 16384;
  const utf = new TextEncoder();
  const text = new TextDecoder('utf-8', { fatal: true });
  const cipher = { name: 'AES-GCM', length: 256 };
  const rsa = { name: 'RSA-OAEP', hash: 'SHA-256' };
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  function decode(s, length) {
    if (typeof s !== 'string' || s.length > MAX_HEADER) throw Error('Invalid field');
    const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (length && bytes.length !== length) throw Error('Invalid length');
    return bytes;
  }
  const supported = () => !!globalThis.crypto?.subtle;
  const gcm = (iv, aad) => ({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 });
  const keyContext = utf.encode('Joule backup key v1');
  async function derive(phrase, salt) {
    const bytes = utf.encode(phrase);
    try {
      const material = await crypto.subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey(
        { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
        material,
        cipher,
        false,
        ['wrapKey', 'unwrapKey'],
      );
    } finally {
      bytes.fill(0);
    }
  }
  async function identity(phrase) {
    const salt = random(16),
      iv = random(12);
    const lock = await derive(phrase, salt);
    const pair = await crypto.subtle.generateKey(
      { ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ['wrapKey', 'unwrapKey'],
    );
    const wrapped = await crypto.subtle.wrapKey(
      'pkcs8',
      pair.privateKey,
      lock,
      gcm(iv, keyContext),
    );
    return {
      salt: encode(salt),
      iv: encode(iv),
      wrapped: encode(wrapped),
      publicKey: encode(await crypto.subtle.exportKey('spki', pair.publicKey)),
    };
  }

  // v1 has a short UTF-8 JSON header ending in LF and raw AES-GCM ciphertext.
  // Include the full header as authenticated data. All parameters are fixed by v1.
  async function pack(config, bundle, time) {
    if (!bundle || typeof bundle !== 'object') throw Error('Missing backup data');
    const { publicKey, salt, iv, wrapped } = config;
    const pk = await crypto.subtle.importKey('spki', decode(publicKey), rsa, false, ['wrapKey']);
    const key = await crypto.subtle.generateKey(cipher, true, ['encrypt']);
    const nonce = random(12);
    const head = utf.encode(
      JSON.stringify({
        format: 'Joule',
        v: 1,
        time,
        salt,
        iv,
        wrapped,
        key: encode(await crypto.subtle.wrapKey('raw', key, pk, rsa)),
        nonce: encode(nonce),
      }) + '\n',
    );
    const plain = utf.encode(JSON.stringify(bundle));
    try {
      if (plain.length > MAX_BYTES || head.length > MAX_HEADER) throw Error('Too large');
      const cipherText = await crypto.subtle.encrypt(gcm(nonce, head), key, plain);
      const output = new Uint8Array(head.length + cipherText.byteLength);
      output.set(head);
      output.set(new Uint8Array(cipherText), head.length);
      return output.buffer;
    } finally {
      plain.fill(0);
    }
  }
  async function unpack(buffer, phrase) {
    if (buffer.byteLength > MAX_HEADER + MAX_BYTES + 16) throw Error('Too large');
    const bytes = new Uint8Array(buffer);
    const count = bytes.subarray(0, MAX_HEADER).indexOf(10) + 1;
    if (!count || bytes.length <= count + 16) throw Error('Invalid file');
    const head = bytes.subarray(0, count);
    const h = JSON.parse(text.decode(head));
    if (h?.format !== 'Joule' || h.v !== 1) throw Error('Unknown format');
    const keyBag = decode(h.wrapped);
    const lock = await derive(phrase, decode(h.salt, 16));
    const priv = await crypto.subtle.unwrapKey(
      'pkcs8',
      keyBag,
      lock,
      gcm(decode(h.iv, 12), keyContext),
      rsa,
      false,
      ['unwrapKey'],
    );
    const key = await crypto.subtle.unwrapKey('raw', decode(h.key, 384), priv, rsa, cipher, false, [
      'decrypt',
    ]);
    const plain = await crypto.subtle.decrypt(
      gcm(decode(h.nonce, 12), head),
      key,
      bytes.subarray(count),
    );
    try {
      return JSON.parse(text.decode(plain));
    } finally {
      new Uint8Array(plain).fill(0);
    }
  }

  function database() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('joule-vault-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  // All mutations, including rotation and metadata, commit together. A failed
  // write leaves the previous backups in place.
  async function access(key = META, change) {
    const db = await database();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, change ? 'readwrite' : 'readonly');
        const store = tx.objectStore(STORE);
        const request = store.get(key);
        let result;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error || Error('Storage changed'));
        request.onsuccess = () => {
          result = request.result;
          if (!change) return;
          try {
            result = change(result, store);
            if (result == null) store.delete(key);
            else store.put(result, key);
          } catch {
            tx.abort();
          }
        };
      });
    } finally {
      db.close();
    }
  }
  const day = (time) => new Date(time).toDateString();
  const stamp = (time) =>
    new Date(time).toLocaleString('en-AU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    });
  const same = (a, b) => a?.config.salt === b?.config.salt && a?.revision === b?.revision;
  function rotate(previous, record, store) {
    // Keep two recent versions and a prior day where one is available.
    const next = [record, ...previous];
    if (next.length > 3) {
      const tail = next.splice(2);
      const keeper = tail.find((v) => day(v.time) !== day(record.time)) || tail[0];
      next.push(keeper);
      for (const v of tail) if (v.id !== keeper.id) store.delete(v.id);
    }
    return next;
  }
  async function write(getBundle, state, setup = false, manual = false) {
    const bundle = await getBundle();
    const time = Date.now();
    const file = await pack(state.config, bundle, time);
    const record = { time, id: encode(random(16)), size: file.byteLength };
    return access(META, (cur, store) => {
      if (setup ? !!cur : !same(cur, state) || !(cur.enabled || manual)) throw Error('Changed');
      const active = cur || state;
      store.add(file, record.id);
      return { ...active, failed: false, files: rotate(active.files, record, store) };
    });
  }

  // Start promptly (iOS may suspend a web app soon after the last edit).
  // Serialise snapshots, coalescing edits that arrive while encrypting.
  let pending, running;
  async function drain() {
    while (pending) {
      const { getBundle, toast } = pending;
      pending = null;
      let state;
      try {
        state = await access();
        if (state?.enabled) await write(getBundle, state);
      } catch {
        if (!state?.enabled) continue;
        await access(META, (cur) => {
          if (!same(cur, state)) throw Error('Changed');
          return { ...cur, failed: true };
        }).catch(() => {});
        toast?.('Encrypted backup failed. Check storage and try again in Settings.');
      }
    }
  }
  function schedule(getBundle, toast) {
    if (!supported() || !globalThis.indexedDB) return;
    pending = { getBundle, toast };
    if (!running)
      running = drain().finally(() => {
        running = null;
        if (pending) schedule(pending.getBundle, pending.toast);
      });
    return running;
  }

  function dashboard({ open, html, ic, back, getBundle, restoreBundle, toast }) {
    const action = (id, label, kind = 'chip') =>
      `<button type="button" data-vault="${id}" class="${kind} fill">${label}</button>`;
    const entry = (title, id, newKey = false) =>
      `<label class="field">${title}<input type="password" autocomplete="${newKey ? 'new-password' : 'current-password'}" spellcheck="false" autocapitalize="none" id="${id}" required ${newKey ? 'minlength="12"' : ''} maxlength="512"></label>`;
    const uploader = `<label class="chip fill upload">${ic('upload', 18)}Open an encrypted file<input id="vaultImport" type="file" accept=".joule,application/octet-stream" /></label>`;
    const protection =
      'Encryption covers backup copies only. Someone with access to your unlocked browser can still open your diary.';
    function view(body, previous = back) {
      open(
        'Encrypted backups',
        '<div id="vaultPanel">' + body + '<p role="status" hidden></p></div>',
        previous,
      );
      const panel = document.getElementById('vaultPanel');
      const $ = (selector) => panel.querySelector(selector);
      const message = (text, error = false) => {
        if (!panel.isConnected) return;
        const p = $('[role=status]');
        p.textContent = text;
        p.className = error ? 'warn' : 'quiet';
        p.hidden = false;
        if (error) p.scrollIntoView?.({ block: 'nearest' });
      };
      const button = (id, fn) => {
        const e = $(`[data-vault="${id}"]`);
        if (e) e.onclick = fn;
      };
      async function busy(
        status,
        fn,
        fail = 'Couldn’t save the backup. Check browser storage, then try again.',
      ) {
        const fields = panel.querySelectorAll('button,input');
        fields.forEach((f) => (f.disabled = true));
        message(status);
        try {
          await fn();
        } catch {
          message(fail, true);
        } finally {
          fields.forEach((f) => (f.disabled = false));
        }
      }
      return { panel, $, button, message, busy };
    }
    const home = () => dashboard({ open, html, ic, back, getBundle, restoreBundle, toast });
    function setup() {
      const ui = view(
        `<h3>Choose your passphrase</h3>
        <p>Use 12 or more characters. Keep a copy somewhere safe. Joule can’t recover a forgotten passphrase.</p>
        <form>${entry('New passphrase', 'vPass', true)}${entry('Repeat passphrase', 'vRepeat', true)}
        <p class="quiet">Backups include the diary, health imports and progress photos. ${protection}</p>
        <button class="primary fill" type="submit">Enable &amp; save first backup</button></form>`,
        home,
      );
      ui.$('form').onsubmit = (e) => {
        e.preventDefault();
        const a = ui.$('#vPass'),
          b = ui.$('#vRepeat');
        if (a.value.trim().length < 12) return ui.message('Use at least 12 characters.', true);
        if (a.value !== b.value) return ui.message('Passphrases differ. Check both entries.', true);
        const generating = identity(a.value);
        a.value = b.value = '';
        ui.busy('Preparing your first backup…', async () => {
          const config = await generating;
          if (!ui.panel.isConnected) return;
          await write(getBundle, { config, enabled: true, revision: 1, files: [] }, true);
          if (ui.panel.isConnected) home();
        });
      };
    }
    function unlock(description, getBytes, previous = home) {
      const ui = view(
        `<h3>Open a backup</h3><p>${html(description)}</p>
        <form>${entry('Backup passphrase', 'vUnlock')}<button class="primary fill" type="submit">Unlock &amp; review</button></form>
        <p class="quiet">Review the contents before confirming a restore. Opening a file leaves your diary unchanged.</p>`,
        previous,
      );
      ui.$('form').onsubmit = (e) => {
        e.preventDefault();
        ui.busy(
          'Opening backup…',
          async () => {
            let phrase = ui.$('#vUnlock').value;
            ui.$('#vUnlock').value = '';
            const bundle = await unpack(await getBytes(), phrase);
            phrase = '';
            if (!ui.panel.isConnected) return;
            try {
              await restoreBundle(bundle);
            } catch {
              ui.message('This backup contains invalid or unsupported data.', true);
            }
          },
          'Couldn’t unlock this backup. Check the passphrase and file.',
        );
      };
    }
    function select(file) {
      const ui = view(
        `<h3>${stamp(file.time)}</h3>
        <p>Save this encrypted copy to Files or another device. You’ll need its original passphrase to restore it.</p>
        ${action('download', ic('download', 18) + 'Download .joule file', 'primary')}
        ${action('unlock', 'Unlock &amp; review')}
        <p class="quiet">Opening a backup lets you review it before replacing the diary.</p>`,
        home,
      );
      const bytes = async () => {
        const content = await access(file.id);
        if (!content || content.byteLength !== file.size) throw Error('Unavailable');
        return content;
      };
      ui.button('unlock', () => unlock(stamp(file.time), bytes, () => select(file)));
      ui.button('download', () =>
        ui.busy(
          'Preparing encrypted file…',
          async () => {
            const content = await bytes();
            if (!ui.panel.isConnected) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
            a.download =
              'joule-' + new Date(file.time).toISOString().replace(/[.:]/g, '-') + '.joule';
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            ui.message('Choose where to save the encrypted file on your device.');
          },
          'This copy is no longer available. Go back and choose a recent backup.',
        ),
      );
    }
    function remove(state) {
      const ui = view(
        `<h3>Delete local backups?</h3><p>All encrypted copies stored by this browser will be permanently deleted. Save a file first if you need them. Your diary and downloaded files will stay where they are.</p>
      ${action('cancel', 'Keep backups', 'primary')}${action('purge', 'Delete all local backups', 'danger')}`,
        home,
      );
      ui.button('cancel', home);
      ui.button('purge', () =>
        ui.busy(
          'Removing backups…',
          async () => {
            await access(META, (cur, store) => {
              if (!same(cur, state) || cur.files[0]?.id !== state.files[0]?.id)
                throw Error('Changed');
              store.clear();
              return null;
            });
            if (ui.panel.isConnected) home();
          },
          'Backups changed. Open the list again.',
        ),
      );
    }
    function show(state, storage = true) {
      const header = `<div class="calcard"><b>${!storage ? 'Storage unavailable' : !state ? 'Automatic backups off' : state.enabled ? 'Automatic backups on' : 'Automatic backups paused'}</b>
      <small>${storage ? 'Up to three encrypted copies in this browser.' : 'You can still restore an encrypted file.'}</small></div>`;
      const note =
        '<p class="quiet">Clearing site data or losing this device can erase every local copy. Download a file regularly and save it separately.</p>';
      let body = header;
      if (!storage) body += '<p>Allow site storage to enable automatic backups.</p>';
      else if (!state)
        body += `<p>Joule can save your diary, progress photos and imported health data after each edit. Choose a passphrase to protect these copies.</p>${action('setup', 'Set up automatic backups', 'primary')}`;
      else {
        if (state.failed)
          body +=
            '<p class="warn">The last automatic backup failed. Check free space, then tap Back up now.</p>';
        body +=
          `<p class="quiet">Select a copy to download or restore it. Joule keeps the latest two versions and a previous day when available.</p>` +
          state.files
            .map(
              (file, i) =>
                `<button type="button" class="foodrow" data-vault="copy${i}"><span>${stamp(file.time)}<small>${i === 0 ? 'Latest · ' : ''}${file.size < 1048576 ? Math.ceil(file.size / 1024) + ' KB' : (file.size / 1048576).toFixed(1) + ' MB'}</small></span>${ic('chevron-right', 18)}</button>`,
            )
            .join('') +
          action('now', 'Back up now', 'primary') +
          action('toggle', state.enabled ? 'Pause automatic backups' : 'Resume automatic backups');
      }
      const ui = view(
        body +
          uploader +
          note +
          `<details><summary>Backup privacy</summary><p>${protection}</p><p>Copies stay here unless you download one. Up to 64 MB per backup. A deleted entry or photo may remain in older copies.</p>
        <p>Joule encrypts each copy with AES-256-GCM. A public key lets it save future versions without storing your passphrase. Files use RSA-OAEP and PBKDF2-SHA256 for key protection.</p>
        ${state ? '<p>To set a new passphrase, download any copies you need first. Then remove local backups and set up new ones.</p>' + action('remove', 'Remove local backups', 'danger') : ''}</details>`,
      );
      ui.$('#vaultImport').onchange = (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_HEADER + MAX_BYTES + 16 || file.size < 100)
          return ui.message('Choose an encrypted Joule backup up to 64 MB.', true);
        unlock(file.name, () => file.arrayBuffer());
      };
      ui.button('setup', setup);
      if (!state) return;
      state.files.forEach((record, i) => ui.button('copy' + i, () => select(record)));
      ui.button('remove', () => remove(state));
      ui.button('now', () =>
        ui.busy('Saving backup…', async () => {
          await write(getBundle, state, false, true);
          if (ui.panel.isConnected) home();
        }),
      );
      ui.button('toggle', () =>
        ui.busy(
          'Updating…',
          async () => {
            const next = await access(META, (cur) => {
              if (!same(cur, state)) throw Error('Changed');
              return { ...cur, revision: cur.revision + 1, enabled: !cur.enabled };
            });
            if (ui.panel.isConnected) show(next);
            if (next.enabled) schedule(getBundle, toast);
          },
          'Couldn’t update backups. Open the list again.',
        ),
      );
    }
    if (!supported()) {
      view(
        '<p>Encrypted backups need a secure connection and a browser with Web Crypto. Open Joule over HTTPS in a recent version of Safari or Chrome.</p>',
      );
      return;
    }
    const ui = view('<p role="status">Checking local backups…</p>');
    return Promise.resolve(running)
      .then(() => access())
      .then(
        (state) => {
          if (ui.panel.isConnected) show(state);
        },
        () => {
          if (ui.panel.isConnected) show(null, false);
        },
      );
  }
  globalThis.Vault5 = Object.freeze({ open: dashboard, schedule });
})();
