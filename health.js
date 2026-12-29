// Only whitelisted daily numbers leave the parsers. No raw export, identifier or location is kept.
(() => {
  'use strict';
  const limits = {
    steps: 200000,
    minutes: 1440,
    activeKcal: 30000,
    sleepMinutes: 1440,
    rhr: 300,
    hrv: 1000,
  };
  const map = (obj) => !!obj && typeof obj === 'object' && !Array.isArray(obj);
  const isDay = (d) =>
    typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Tide.offset(d, 0) === d;
  const inRange = (key, x) =>
    Object.hasOwn(limits, key) && Number.isFinite(x) && x >= 0 && x <= limits[key];
  function valid(h) {
    if (h == null) return true;
    if (!map(h) || Object.keys(h).some((key) => key !== 'apple')) return false;
    if (!Object.hasOwn(h, 'apple')) return true;
    return (
      map(h.apple) &&
      Object.keys(h.apple).length <= 365 &&
      Object.entries(h.apple).every(
        ([d, row]) =>
          isDay(d) &&
          map(row) &&
          Object.keys(row).length > 0 &&
          Object.entries(row).every(([key, x]) => inRange(key, x)),
      )
    );
  }
  function day(h, d) {
    const fields = h?.apple?.[d] ?? {};
    return { ...fields, workout: fields.minutes > 0 };
  }
  function num(x) {
    if (typeof x === 'number') return x;
    if (typeof x !== 'string') return NaN;
    const s = x.trim();
    return /^\d+(?:\.\d+)?$/.test(s) ? Number(s) : NaN;
  }
  function set(table, d, key, value) {
    if (!d || !inRange(key, value)) return;
    const factor = key === 'hrv' ? 10 : 1;
    const n = Math.round(value * factor) / factor;
    if (!n && ['sleepMinutes', 'minutes', 'rhr', 'hrv'].includes(key)) return;
    (table[d] ??= {})[key] = n;
  }
  function mergeApple(h, rows) {
    if (!valid(h)) throw Error('Check existing summaries.');
    const old = h?.apple || {};
    const dates = Array.from(new Set([...Object.keys(old), ...Object.keys(rows)]))
      .sort()
      .slice(-365);
    const joined = Object.fromEntries(dates.map((d) => [d, { ...old[d], ...rows[d] }]));
    const result = { apple: joined };
    if (!valid(result)) throw Error('Could not verify the daily totals.');
    return result;
  }
  function local(s) {
    const d = String(s || '')
      .trim()
      .slice(0, 10);
    return isDay(d) ? d : null;
  }
  function timestamp(s) {
    if (!s) return NaN;
    const str = String(s)
      .trim()
      .replace(/^(\d{4}-\d\d-\d\d) /, '$1T')
      .replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2');
    return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(str) ? str : str + 'Z');
  }
  // Merge overlapping sessions, including repeated exports and Watch/app copies.
  function interval(store, d, start, end, mins) {
    if (!d || !Number.isFinite(start)) return;
    if (Number.isFinite(mins) && mins > 0)
      end = Math.min(Number.isFinite(end) ? end : Infinity, start + mins * 60000);
    if (!Number.isFinite(end) || end <= start || end - start > 86400000) return;
    (store[d] ??= []).push([start, end]);
  }
  function durations(table, store, key) {
    for (const [d, list] of Object.entries(store)) {
      let until = -Infinity,
        total = 0;
      for (const [start, end] of list.sort((a, b) => a[0] - b[0])) {
        total += Math.max(0, end - Math.max(start, until));
        until = Math.max(until, end);
      }
      set(table, d, key, total / 60000);
    }
  }
  // Read just the relevant start tags in bounded chunks. The XML is never rendered or evaluated.
  async function parseApple(file, from, to, progress = () => true) {
    const rows = {},
      sessions = {},
      asleep = {},
      sums = {},
      activity = {},
      variability = {},
      decoder = new TextDecoder();
    let carry = '',
      samples = 0,
      opened = false,
      closed = false;
    const first = Tide.offset(from, -1);
    function sample(tag, kind) {
      if (
        kind === 'Record' &&
        !/Identifier(?:StepCount|ActiveEnergyBurned|RestingHeartRate|HeartRateVariabilitySDNN|SleepAnalysis)["']/.test(
          tag,
        )
      )
        return;
      const when = /(?:startDate|dateComponents)=["'](\d{4}-\d\d-\d\d)/.exec(tag)?.[1];
      if (!when || when < first || when > to) return;
      if (++samples > 1200000) throw Error('Too many samples. Try a shorter import period.');
      const a = Object.create(null);
      for (const m of tag.matchAll(/\s(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))
        a[m[1]] = m[2] ?? m[3];
      const d = local(a.startDate || a.dateComponents);
      if (!d) return;
      if (a.type === 'HKCategoryTypeIdentifierSleepAnalysis') {
        if (!/^HKCategoryValueSleepAnalysisAsleep(?:Core|REM|Deep|Unspecified)?$/.test(a.value))
          return;
        const wake = local(a.endDate);
        if (!wake) return;
        const group = Number(a.endDate.slice(11, 13)) >= 18 ? Tide.offset(wake, 1) : wake;
        if (group >= from && group <= to)
          interval(asleep, group, timestamp(a.startDate), timestamp(a.endDate));
        return;
      }
      if (d < from || d > to) return;
      if (kind === 'Workout') {
        const mins =
          num(a.duration) * ({ min: 1, s: 1 / 60, hr: 60, h: 60 }[a.durationUnit] ?? NaN);
        interval(sessions, d, timestamp(a.startDate), timestamp(a.endDate), mins);
        return;
      }
      const kcal = (x, u) =>
        /^kcal$/i.test(u) || u === 'Cal' ? num(x) : /^kJ$/i.test(u) ? num(x) / 4.184 : NaN;
      if (kind === 'ActivitySummary') {
        const total = kcal(a.activeEnergyBurned, a.activeEnergyBurnedUnit);
        if (inRange('activeKcal', total)) activity[d] = total;
        return;
      }
      if (a.type === 'HKQuantityTypeIdentifierRestingHeartRate') {
        set(rows, d, 'rhr', num(a.value));
        return;
      }
      if (a.type === 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN' && a.unit === 'ms') {
        const n = num(a.value);
        const time = timestamp(a.startDate);
        if (inRange('hrv', n) && n > 0 && Number.isFinite(time))
          (variability[d] ??= new Map()).set(time, n);
        return;
      }
      const step = a.type === 'HKQuantityTypeIdentifierStepCount';
      if (!step && a.type !== 'HKQuantityTypeIdentifierActiveEnergyBurned') return;
      const key = step ? 'steps' : 'activeKcal',
        value = step ? num(a.value) : kcal(a.value, a.unit);
      if (!inRange(key, value) || !value) return;
      // Numeric timestamps avoid pinning large XML strings in memory. For duplicate
      // samples from the same source at the same instant, retain only the largest.
      const source = (a.sourceName || 'Health').slice(0, 128);
      const time = timestamp(a.startDate);
      if (!Number.isFinite(time)) return;
      const bucket = ((sums[d] ??= {})[key] ??= new Map());
      if (!bucket.has(source)) bucket.set(source, new Map());
      const counts = bucket.get(source);
      counts.set(time, Math.max(value, counts.get(time) || 0));
    }
    const reader = file.stream().getReader();
    let scanned = 0,
      wall = Date.now(),
      finished = false,
      prev = -1;
    try {
      while (true) {
        const pct = Math.floor((100 * scanned) / file.size) || 0;
        if (pct !== prev && progress(pct) === false) throw Error('Cancelled');
        prev = pct;
        const { done, value } = await reader.read();
        if (done) {
          finished = true;
          break;
        }
        scanned += value.byteLength;
        if (scanned > file.size) throw Error('Unexpected file size.');
        if (Date.now() - wall > 55) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          wall = Date.now();
          if (progress(pct) === false) throw Error('Cancelled');
        }
        const part = carry + decoder.decode(value, { stream: true });
        opened ||= /<HealthData(?:\s|>)/.test(part);
        closed ||= /<\/HealthData\s*>/.test(part);
        const end = part.lastIndexOf('>') + 1;
        carry = part.slice(end);
        if (carry.length > 2097152)
          throw Error('Unexpected XML structure. Choose the original export.xml.');
        for (const match of part
          .slice(0, end)
          .matchAll(/<(Record|Workout|ActivitySummary)\s[^<>]*>/g))
          sample(match[0], match[1]);
      }
      if (scanned !== file.size)
        throw Error('The export appears incomplete. Try saving it to Files again.');
    } finally {
      if (!finished) await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    for (const [d, readings] of Object.entries(variability))
      set(rows, d, 'hrv', Tide.mean([...readings.values()]));
    if (!opened || !closed)
      throw Error('Choose the complete Apple Health export.xml from your unzipped export.');
    for (const [d, buckets] of Object.entries(sums)) {
      for (const [key, bucket] of Object.entries(buckets)) {
        // Never sum simultaneous iPhone and Watch streams. Take one daily source.
        let best = 0;
        for (const source of bucket.values()) {
          let n = 0;
          for (const value of source.values()) n += value;
          if (inRange(key, n)) best = Math.max(best, n);
        }
        if (best > 0) set(rows, d, key, best);
      }
    }
    for (const [d, kcal] of Object.entries(activity)) set(rows, d, 'activeKcal', kcal);
    durations(rows, sessions, 'minutes');
    durations(rows, asleep, 'sleepMinutes');
    return rows;
  }

  const display = {
    steps: ['Steps', ''],
    minutes: ['Workout', ' min'],
    sleepMinutes: ['Sleep', ''],
    activeKcal: ['Active energy', ' kcal'],
    rhr: ['Resting HR', ' bpm'],
    hrv: ['HRV · SDNN', ' ms'],
  };
  const shortDate = (d) =>
    new Date(d + 'T12:00:00').toLocaleDateString('en-AU', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  function show(options) {
    const { open, save, data, ic, back } = options;
    const joined = data.health || {};
    const allDays = Object.keys(joined.apple || {}).sort();
    const latest = allDays.at(-1);
    const selected = allDays.includes(options.day) ? options.day : latest;
    const go = () => show(options);
    const format = (key, value) =>
      key === 'sleepMinutes'
        ? `${Math.floor(value / 60)}h ${Math.round(value % 60)}m`
        : value.toLocaleString('en-AU', { maximumFractionDigits: 1 }) + display[key][1];
    function summary(d, h) {
      const row = day(h, d);
      const grid = Object.entries(display)
        .filter(([k]) => row[k] != null)
        .map(([k, [name]]) => `<div><small>${name}</small><b>${format(k, row[k])}</b></div>`)
        .join('');
      const week = Tide.dates(d, 7).map((t) => day(h, t));
      const means = ['steps', 'sleepMinutes', 'activeKcal', 'rhr']
        .map((k) => {
          const a = week.flatMap((r) => (r[k] != null ? [r[k]] : []));
          if (a.length < 2) return '';
          const mean = Math.round(Tide.mean(a));
          const ceiling = Math.max(1, ...a);
          const bars = week
            .map(
              (r) =>
                `<i style="height:${r[k] == null ? 0 : Math.max(4, (r[k] * 100) / ceiling)}%"></i>`,
            )
            .join('');
          const readings = week
            .map((r) => (r[k] == null ? 'no reading' : format(k, r[k])))
            .join(', ');
          return `<div><span>${format(k, mean)} ${{ steps: 'steps', sleepMinutes: 'asleep', activeKcal: 'active', rhr: 'resting HR' }[k]} <small>· ${a.length}/7</small></span><div class="h5bars" role="img" aria-label="Last seven days, ${display[k][0]}. ${readings}">${bars}</div></div>`;
        })
        .filter(Boolean);
      return `<div class="h5grid">${grid}</div>${means.length ? `<div class="h5week"><b>7-day averages</b>${means.join('')}</div>` : ''}`;
    }
    function preview(rows) {
      const dates = Object.keys(rows).sort();
      if (!dates.length)
        throw Error(
          'No supported entries in that period. Try a longer range or check the file type.',
        );
      const end = dates.at(-1);
      const merged = mergeApple(joined, rows);
      const name = 'Apple Health';
      const count = dates.length;
      open(
        'Review import',
        `<div class="h5">
        <h3>${name} · ${count} ${count === 1 ? 'day' : 'days'}</h3><p>${shortDate(dates[0])} – ${shortDate(end)}</p>
<b>Latest day</b>${summary(end, { apple: rows })}
<p class="quiet">Joule keeps up to 365 days of summaries. New values replace matching daily figures. This import stays on your device.</p>
        <button class="primary fill" id="h5save">Save daily summaries</button>
        <button class="link fill" id="h5cancel">Cancel</button></div>`,
        go,
      );
      document.querySelector('#h5cancel').onclick = go;
      document.querySelector('#h5save').onclick = () => {
        if (
          save(
            (_, x) => {
              x.health = merged;
            },
            'Imported ' + name + ' summaries',
          )
        )
          show({ ...options, data: { ...data, health: merged } });
      };
    }
    const status = (n) => {
      const dates = Object.keys(joined[n] || {}).sort();
      return dates.length
        ? `<small>${dates.length} ${dates.length === 1 ? 'day' : 'days'} · latest ${shortDate(dates.at(-1))}</small>`
        : '';
    };
    open(
      'Health & activity',
      `<div class="h5">
      ${
        latest
          ? `<div class="h5title"><h3>Daily activity</h3><select aria-label="Activity date" id="h5date">${allDays
              .slice()
              .reverse()
              .map(
                (t) =>
                  `<option value="${t}" ${t === selected ? 'selected' : ''}>${shortDate(t)}</option>`,
              )
              .join('')}</select></div><div id="h5out">${summary(selected, joined)}</div>
<details><summary>How activity is counted</summary><p>Joule uses the day’s highest step total from a single source to avoid adding iPhone and Watch totals together. Active energy uses the Health activity summary when available. These estimates may differ from Apple’s merged figures.</p><p>Workouts use their start date. Overlapping times count once. Sleep after 6 pm counts towards the following day. HRV is the mean of recorded SDNN samples.</p></details>`
          : ''
      }
<h3>${ic('upload', 18)} Apple Health &amp; Watch</h3>
<p class="quiet">Import steps, workouts, active energy, sleep, resting heart rate and HRV. Only daily summaries are saved with the diary and its backups.</p>
      <label class="field">Include<select id="h5period"><option value="30">Last 30 days</option><option value="90" selected>Last 90 days</option><option value="365">Last year</option></select></label>
<div class="h5box"><h3>From your iPhone</h3>${status('apple')}
<p>In Apple Health, tap your profile, then <strong>Export All Health Data</strong>. Save to Files and select the ZIP here. You can also unzip it in Files and select <strong>export.xml</strong>.</p>
<label class="primary fill upload">${ic('upload', 17)} Choose Health ZIP or XML<input type="file" accept=".zip,application/zip,.xml,text/xml,application/xml" id="h5apple"></label>
<p class="quiet">Keep Joule open while it reads the file. Repeat the import whenever you want to update your activity.</p></div>
      <progress id="h5progress" aria-label="Reading your activity" hidden max="100"></progress>
      <p class="quiet" id="h5message" role="status"></p>
      ${latest ? '<button class="danger fill" id="h5remove">Clear activity summaries</button>' : ''}
      </div>`,
      back,
    );
    const $ = (s) => document.querySelector('#h5' + s);
    if ($('date'))
      $('date').onchange = (e) => {
        $('out').innerHTML = summary(e.target.value, joined);
      };
    if ($('remove'))
      $('remove').onclick = () => {
        open(
          'Clear activity summaries?',
          `<p>Remove Apple Health summaries from this diary? Your meals, targets and original files stay as they are. Existing backups may still contain these summaries.</p><button id="h5clear" class="danger fill">Clear summaries</button><button id="h5keep" class="chip fill">Keep summaries</button>`,
          go,
        );
        $('keep').onclick = go;
        $('clear').onclick = () =>
          save((_, x) => {
            delete x.health;
          }, 'Activity summaries cleared');
      };
    $('apple').onchange = async (e) => {
      const files = Array.from(e.target.files);
      if (!files.length) return;
      e.target.value = '';
      const message = $('message'),
        bar = $('progress'),
        to = Tide.date(),
        from = Tide.offset(to, 1 - Number($('period').value));
      const lock = (state) => {
        for (const x of document.querySelectorAll('.h5 input, .h5 select, .h5 button'))
          x.disabled = state;
      };
      lock(true);
      bar.hidden = false;
      bar.removeAttribute('value');
      message.textContent = 'Reading on your device…';
      message.scrollIntoView?.({ block: 'nearest' });
      try {
        let file = files[0];
        if (/\.zip$/i.test(file.name)) {
          if (!globalThis.HealthZip) throw Error('Unzip in Files, then choose export.xml.');
          file = await HealthZip.open(file);
        } else if (!/\.xml$/i.test(file.name))
          throw Error('Choose your Apple Health export ZIP or export.xml.');
        const rows = await parseApple(file, from, to, (pct) => {
          const msg = `Reading Apple Health · ${pct}%`;
          bar.value = pct;
          if (message.textContent !== msg) message.textContent = msg;
          return message.isConnected;
        });
        if (message.isConnected) preview(rows);
      } catch (err) {
        if (message.isConnected) {
          bar.hidden = true;
          message.textContent =
            err.name === 'Error'
              ? err.message
              : 'Unable to read the export. Check the file and try again.';
          lock(false);
        }
      }
    };
  }
  globalThis.Health5 = Object.freeze({
    open: show,
    valid,
    day,
    mergeApple,
    parseApple,
  });
})();
