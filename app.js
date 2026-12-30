(() => {
  'use strict';
  const {
    date,
    offset,
    dates,
    sum,
    round,
    keys,
    mean,
    weights,
    daily,
    fresh,
    analyse,
    search,
    validate,
  } = Tide;
  const $ = (s) => document.querySelector(s),
    $$ = (s) => Array.from(document.querySelectorAll(s));
  const html = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
    );
  const ic = (n, z = 20) =>
    `<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[n] || ''}</svg>`;
  const fmt = (n) => Math.round(n).toLocaleString('en-AU'),
    label = (d, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
      new Date(d + 'T12:00:00').toLocaleDateString('en-AU', opts);
  const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'],
    macros = { p: 'Protein', c: 'Carbs', f: 'Fat' };
  const slot = () => {
    const h = new Date().getHours();
    return h < 11 ? 0 : h < 15 ? 1 : h < 18 ? 3 : 2;
  };
  const library = [...FOODS, ...DISHES, ...USDA];
  const storage = location.hostname.endsWith('.github.io') ? 'joule-diary-v1' : 'tide-v1',
    sheet = $('#sheet');
  let data = fresh(),
    raw = null,
    blocked = false,
    day = date(),
    tab = 'diary',
    period = 7,
    meal = slot(),
    cleanup = () => {},
    toastId,
    serial = 0;
  try {
    raw = localStorage.getItem(storage);
    if (raw) data = validate(JSON.parse(raw));
  } catch {
    blocked = true;
  }
  const getDay = (d = day) => data.days[d] || daily();
  function toast(s) {
    clearTimeout(toastId);
    $('#toast').classList.remove('show');
    if (sheet.open && $('#inlineStatus')) {
      const msg = $('#inlineStatus');
      msg.textContent = s;
      msg.hidden = false;
      toastId = setTimeout(() => (msg.hidden = true), 3200);
      return;
    }
    $('#toast').textContent = s;
    $('#toast').classList.add('show');
    toastId = setTimeout(() => $('#toast').classList.remove('show'), 3200);
  }
  function save(change, msg = '', dismiss = true, recover = false) {
    const next = structuredClone(data);
    const hasDay = !!next.days[day];
    next.days[day] ??= daily();
    change(next.days[day], next);
    if (
      !recover &&
      data.goalSource?.adaptive &&
      next.goalSource?.adaptive &&
      next.goalSource.day === data.goalSource.day &&
      next.goalSource.start === data.goalSource.start
    ) {
      const before = getDay(),
        after = next.days[day];
      if (after && (after.weight !== before.weight || (!before.complete && after.complete))) {
        const notification = Progress.apply(next, date());
        if (notification) msg = notification;
      }
    }
    if (!recover && !hasDay && JSON.stringify(next.days[day]) === JSON.stringify(daily()))
      delete next.days[day];
    try {
      if ((blocked && !recover) || localStorage.getItem(storage) !== raw) throw Error('reload');
      validate(next);
      const content = JSON.stringify(next);
      localStorage.setItem(storage, content);
      raw = content;
    } catch (e) {
      alert(
        e.message === 'reload'
          ? 'Storage unavailable or changed in another tab. Reload before editing.'
          : 'Not saved. Check the values or export a backup and free up browser space.',
      );
      return false;
    }
    data = next;
    blocked = false;
    if (dismiss) close();
    render();
    protect();
    if (msg) toast(msg);
    return true;
  }
  function stop() {
    cleanup();
    cleanup = () => {};
    serial++;
  }
  function close() {
    stop();
    sheet.close();
    sheet.innerHTML = '';
    document.body.classList.remove('modal');
  }
  function open(title, body, back) {
    stop();
    sheet.innerHTML = `<div class="sh"><div class="row">${back ? btn('back', ic('chevron-left'), 'mini', 'Go back') : ''}<h2 id="sheet-title">${html(title)}</h2></div>${btn('close', ic('x'), 'mini', 'Close')}</div><div id="inlineStatus" role="status" hidden></div><div class="inside">${body}</div>`;
    if (!sheet.open) sheet.showModal();
    document.body.classList.add('modal');
    if (back) $('[data-act="back"]').onclick = back;
    sheet.scrollTop = 0;
  }
  sheet.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet && e.clientX !== 0) {
      const r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        close();
    }
  });
  function btn(act, body, cls = '', aria = '', extra = '') {
    return `<button type="button" data-act="${act}" class="${cls}" ${aria ? `aria-label="${html(aria)}" title="${html(aria)}"` : ''} ${extra}>${body}</button>`;
  }
  const field = (name, title, v = '', type = 'number', attrs = '') =>
    `<label class="field">${title}<input type="${type}" name="${name}" value="${html(v)}" ${type === 'number' ? 'step="any" inputmode="decimal" min="0"' : ''} ${attrs}></label>`;
  const submit = (txt) => `<button class="primary fill" type="submit">${txt}</button>`;
  function bind(fn) {
    const f = $('#sheet form');
    f.onsubmit = (e) => {
      e.preventDefault();
      fn(Object.fromEntries(new FormData(f)), f);
    };
  }
  function mealSelect() {
    return `<label class="field">Meal<select id="meal">${meals.map((v, i) => `<option value="${i}" ${i === meal ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`;
  }
  document.addEventListener('change', (e) => {
    if (e.target.id === 'meal') meal = +e.target.value;
  });

  const themes = [
    ['Pistachio', '#f5f5ef', '#256650'],
    ['Midnight', '#101319', '#9bbafa'],
    ['Clay', '#f8f1ec', '#a34b31'],
    ['Amethyst', '#1b1623', '#d6a4fc'],
    ['Lagoon', '#eaf4f4', '#106678'],
    ['Graphite', '#131516', '#dad5bb'],
    ['Sunrise', '#fff3de', '#bb3d10'],
    ['Blue hour', '#101f39', '#75dcf5'],
    ['Cassis', '#281322', '#ffa9cc'],
  ];
  function setTheme(config) {
    const value = Palette.valid(config) ? config : Palette.defaults;
    const root = document.documentElement;
    for (const [name, v] of Object.entries(Palette.colours(value))) root.style.setProperty(name, v);
    root.style.colorScheme = Palette.dark(value) ? 'dark' : 'light';
    root.dataset.mode = Palette.dark(value) ? 'dark' : 'light';
    $('meta[name=theme-color]').content = value.bg;
  }
  function appearance() {
    const current = { ...(data.theme || Palette.defaults) };
    open(
      'Appearance',
      `<div class="sample"><div class="samplesum"><span>Joule <em>by Jeremy</em></span><i>${ic('flame', 21)}</i></div><div class="samplebase">Daily diary<span>${ic('plus', 18)} Add food</span></div></div>
      ${btn('dash', ic('sliders-horizontal', 17) + ' Customise dashboard', 'chip fill')}<h3>Colour themes</h3><div class="swatchlist">${themes.map(([name, bg, accent], i) => btn('theme:' + i, `<span style="background:${bg}"><i style="background:${accent}"></i></span>${name}`, 'swatch')).join('')}</div>
      <h3>Custom colours</h3>
      <div class="custompick">${[
        ['bg', 'Background'],
        ['accent', 'Accent'],
      ]
        .map(
          ([k, n]) =>
            `<label>${n}<input type="color" id="${k}" aria-label="${n} colour" value="${current[k]}"></label>`,
        )
        .join('')}</div>
      <p class="quiet">Text and buttons adapt to keep your colours readable.</p>
      ${btn('keep-theme', 'Save colours', 'primary fill') + btn('reset-theme', 'Reset to Pistachio', 'link fill')}`,
    );
    const pickers = [$('#bg'), $('#accent')];
    const change = (v) => {
      Object.assign(current, v);
      setTheme(current);
      pickers.forEach((n) => (n.value = current[n.id]));
      $$('.swatch').forEach((b, i) =>
        b.setAttribute(
          'aria-pressed',
          String(themes[i][1] === current.bg && themes[i][2] === current.accent),
        ),
      );
    };
    $$('.swatch').forEach(
      (b, i) => (b.onclick = () => change({ bg: themes[i][1], accent: themes[i][2] })),
    );
    pickers.forEach((n) => (n.oninput = () => change({ [n.id]: n.value })));
    $('[data-act="reset-theme"]').onclick = () => change(Palette.defaults);
    $('[data-act="keep-theme"]').onclick = () =>
      save((d, x) => {
        x.theme = { ...current };
      }, 'Colours saved');
    cleanup = () => setTheme(data.theme);
    change(current);
  }
  const activities = {
    inactive: 'Inactive',
    low: 'Low active',
    active: 'Active',
    very: 'Very active',
  };
  const infoActivity = {
    inactive: 'Daily routines with little extra activity.',
    low: 'Daily routines plus regular walking or similar movement.',
    active: 'Considerable movement at work or longer periods of moderate exercise.',
    very: 'Sustained physical work or substantial moderate and vigorous training.',
  };

  const jobs = {
    desk: 'Mostly seated',
    mixed: 'Sitting & standing',
    moving: 'On my feet',
    heavy: 'Heavy physical work',
  };
  const stepLine = (i) =>
    `<div class="setupsteps" aria-label="Step ${i} of 3">${['Profile', 'Training', 'Plan'].map((s, j) => `<span class="${j < i ? 'picked' : ''}">${s}</span>`).join('')}</div>`;
  function profile(draft) {
    const last = Object.keys(data.days)
      .filter((k) => k <= date() && getDay(k).weight)
      .sort()
      .pop();
    const latest = last ? getDay(last).weight : null;
    const p = draft || data.profile || {};
    const input = (name, title, value, min, max, step = 'any') =>
      `<label class="field">${title}<input name="${name}" type="number" required min="${min}" max="${max}" step="${step}" inputmode="${step === '1' ? 'numeric' : 'decimal'}" value="${html(value)}" placeholder="${min}–${max}"></label>`;
    open(
      data.profile ? 'My profile' : 'Set up profile',
      `<form id="profileForm">
      ${stepLine(1)}
      <div class="identity"><img src="./joule-96.png" class="mascot" alt=""><div><h3>Let’s build your plan</h3><small>Saved on this device</small></div></div>
      <div class="portiongrid">${input('age', 'Age (years)', p.age, 19, 100, '1')}<label class="field">Sex for equation<select required name="sex"><option value="">Choose…</option><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label></div>
      <div class="portiongrid">${input('height', 'Height (cm)', p.height, 120, 240)}${input('weight', 'Weight (kg)', p.weight ?? latest, 35, 350)}</div>
      ${latest ? btn('latest', `Use ${latest} kg from ${label(last)}`, 'link latest') : ''}
      <label class="check"><input type="checkbox" name="log" ${draft?.log ? 'checked' : ''}>${getDay(date()).weight ? 'Replace today’s weigh-in with this weight' : 'Also log this as today’s weigh-in'}</label>
      <p class="quiet">For adults aged 19+ outside pregnancy and breastfeeding. If you need a clinical diet, follow your care team’s targets.</p>
      ${submit('Continue to training') + btn('goals', 'Enter targets manually', 'link fill')}
    </form>`,
    );
    if (latest)
      $('[data-act=latest]').onclick = () => ($('#profileForm').elements.weight.value = latest);
    bind((o) =>
      routine(
        {
          age: +o.age,
          sex: o.sex,
          height: +o.height,
          weight: +o.weight,
          activity: p.activity,
          training: p.training,
          activityAuto: p.activityAuto,
        },
        !!o.log,
        draft?.plan,
        draft?.work,
      ),
    );
  }
  function routine(p, log = false, initial, work) {
    const t = work || p.training || {};
    const imported = dates(offset(date(), -1), 7)
      .map((k) => Health5.day(data.health, k).steps)
      .filter(Number.isFinite);
    const estimate = imported.length >= 4 ? Math.round(mean(imported)) : null;
    let sessions = t.gym ?? 0;
    const mode = work?.mode ?? (p.training && p.activityAuto === false ? p.activity : 'auto');
    open(
      'Your typical week',
      `<form id="routine">
      ${stepLine(2)}
      <h3>Daily movement</h3>
      <p class="quiet">Average work days and days off. Count each activity once.</p>
      <div class="portiongrid"><label class="field">Occupation<select name="occupation" required><option value="">Choose…</option>${Object.entries(
        jobs,
      )
        .map(
          ([k, s]) => `<option value="${k}" ${t.occupation === k ? 'selected' : ''}>${s}</option>`,
        )
        .join('')}</select></label>
      <label class="field">Steps per day<input type="number" inputmode="numeric" min="0" max="100000" step="1" required name="steps" placeholder="e.g. 8000" value="${html(t.steps)}"></label></div>
      ${estimate != null && estimate <= 100000 ? btn('steps5', ic('watch', 16) + ' Use ' + fmt(estimate) + ' steps/day', 'chip fill') + '<p class="quiet">Apple Health average from ' + imported.length + ' of the past 7 days, excluding today. Use it only if these were typical days.</p>' : ''}
      <h3>Strength sessions per week</h3>
      <div class="gymchoices" role="group" aria-label="Strength sessions per week">${Array.from({ length: 8 }, (_, i) => btn('gym:' + i, i, 'gymchoice', i + ' strength sessions')).join('')}</div>
      <div class="portiongrid"><label class="field">Min per session<input type="number" name="minutes" inputmode="numeric" step="1" min="10" max="240" required placeholder="e.g. 45" value="${html(t.minutes || '')}"></label><label class="field">Cardio min/week<input type="number" name="cardio" inputmode="numeric" step="1" min="0" max="1500" value="${html(t.cardio ?? 0)}" required></label></div>
      <p class="quiet routinehelp">Add moderate cardio beyond your recorded steps and lifting. Count vigorous minutes twice.</p>
      <label class="field">Activity level<select name="mode"><option value="auto">Estimate from my week</option>${Object.entries(
        activities,
      )
        .map(([k, s]) => `<option value="${k}">${s} · manual</option>`)
        .join('')}</select></label>
      <div class="liveactivity" id="liveactivity" aria-live="polite"></div>
      ${submit('Review my plan')}
      ${btn('simple', 'Use a basic activity level instead', 'link fill')}
    </form>`,
      () => profile({ ...p, log, plan: initial, work: read() }),
    );
    const form = $('#routine'),
      el = form.elements;
    el.mode.value = mode;
    const fromHealth = form.querySelector('[data-act=steps5]');
    if (fromHealth)
      fromHealth.onclick = () => {
        el.steps.value = estimate;
        refresh();
      };
    function read() {
      return {
        occupation: el.occupation.value,
        steps: el.steps.value === '' ? null : +el.steps.value,
        gym: sessions,
        minutes: sessions ? (el.minutes.value === '' ? null : +el.minutes.value) : 0,
        cardio: el.cardio.value === '' ? null : +el.cardio.value,
        mode: el.mode.value,
      };
    }
    function refresh() {
      el.minutes.disabled = !sessions;
      $$('.gymchoice').forEach((b, i) => b.setAttribute('aria-pressed', String(sessions === i)));
      const t = read();
      const a = Training.valid(t) ? (t.mode === 'auto' ? Training.activity(t) : t.mode) : null;
      $('#liveactivity').innerHTML =
        ic('activity', 21) +
        (a
          ? `<span><b>${activities[a]}</b> · ${fmt(Energy.maintenance({ ...p, activity: a }))} kcal maintenance</span>`
          : 'Add your routine to preview maintenance.');
    }
    $$('.gymchoice').forEach(
      (b, i) =>
        (b.onclick = () => {
          sessions = i;
          refresh();
        }),
    );
    form.oninput = refresh;
    form.onchange = refresh;
    refresh();
    bind(() => {
      const { mode, ...training } = read();
      if (!Training.valid(training)) return toast('Check your movement and training details.');
      profileReview(
        {
          ...p,
          training,
          activityAuto: mode === 'auto',
          activity: mode === 'auto' ? Training.activity(training) : mode,
        },
        log,
        initial,
      );
    });
    $('[data-act=simple]').onclick = () => simpleActivity(p, log, initial, read());
  }
  function simpleActivity(p, log, initial, work) {
    open(
      'Usual activity',
      `<form>${stepLine(2)}
      <label class="field">Usual activity<select required name="activity"><option value="">Choose…</option>${Object.entries(
        activities,
      )
        .map(([k, v]) => `<option value="${k}" ${p.activity === k ? 'selected' : ''}>${v}</option>`)
        .join('')}</select></label>
      <p id="activityHelp" class="quiet"></p>
      <p>Basic mode uses a fixed macro split or your manual targets. Add a training routine for protein based on body weight.</p>
      ${submit('Review my plan')}</form>`,
      () => routine(p, log, initial, work),
    );
    const el = $('#sheet select');
    el.onchange = () =>
      ($('#activityHelp').textContent =
        infoActivity[el.value] || 'Include work and exercise in your estimate.');
    el.onchange();
    bind(({ activity }) => {
      const { training, activityAuto, ...base } = p;
      profileReview({ ...base, activity }, log, initial);
    });
  }

  function evidence() {
    return `<details class="research"><summary>Science &amp; calculations</summary>
    <h3>Maintenance calories</h3><p>Joule uses the adult equations for your age, sex, height, weight and activity, rounded to 10 kcal. Steps and work often overlap, so Joule uses the higher movement band and factors in training time once. You can override this activity estimate.</p>
    <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html" target="_blank" rel="noopener noreferrer">Health Canada · energy equations ↗</a>
    <h3>Protein, fat and carbs</h3>
    <p>Personalised mode starts at 1.2, 1.4, 1.6 or 1.8 g/kg for 0, 1, 2–3 or 4+ strength sessions per week. Weight loss adds 0.2 g/kg. Joule caps protein at 200 g and 35% of calories and leaves room for fat and carbs. The daily target may be lower than the starting rate.</p>
    <p>Fat aims for 30% within a 20–35% range. Carbs use the remaining calories. Your split can differ from general population guidance, especially at higher protein intakes.</p>
    <a href="https://pubmed.ncbi.nlm.nih.gov/42867412/" target="_blank" rel="noopener noreferrer">ISSN · protein, training & weight loss ↗</a>
    <a href="https://www.eatforhealth.gov.au/nutrient-reference-values/chronic-disease/summary" target="_blank" rel="noopener noreferrer">Australian & New Zealand nutrient ranges ↗</a>
    <h3>Adjustments</h3>
    <p>Joule starts with 250 or 500 kcal per day for a weekly pace of 0.25 or 0.5 kg. Automatic deficits are limited to 20% of maintenance and 500 kcal. Actual results vary. The activity bands, protein steps and review limits are Joule’s estimates. The studies inform these choices without validating this specific algorithm.</p>
    <p>Automatic reviews compare three weeks of logged calories and average weights with your plan. Changes are limited to 75 kcal per week and 200 kcal from the recalculated plan, except when switching to maintenance at goal weight. Incomplete or inconsistent data can delay a change.</p>
    <a href="https://www.niddk.nih.gov/health-information/professionals/diabetes-discoveries-practice/nih-body-weight-planner" target="_blank" rel="noopener noreferrer">NIH · how weight changes over time ↗</a></details>`;
  }
  function proportions(g) {
    const total = 4 * g.p + 4 * g.c + 9 * g.f;
    if (!total || !g.p || !g.c || !g.f) return '';
    const a = (g.p * 400) / total,
      b = ((g.p + g.c) * 400) / total;
    return `<div class="targetmix" role="img" aria-label="Macro targets, ${macroLine(g)}"><div class="mixband" style="--a:${a}%;--b:${b}%"></div><div class="mixnames">${Object.entries(
      macros,
    )
      .map(([k, v]) => `<span class="${k}"><b>${round(g[k])} g</b>${v}</span>`)
      .join('')}</div></div>`;
  }
  function reviewPanel() {
    const s = data.goalSource;
    const active = !!(s?.adaptive && s.weekly);
    const last = s?.last;
    if (!active && !last) return '';
    const r = Progress.check(data, date());
    const totalKg = (x) => (x == null ? '—' : (x > 0 ? '+' : '') + x.toFixed(2) + ' kg/wk');
    return `<section class="panel inset adaptpanel"><div class="split"><h2>${ic('refresh-cw', 20)}Weekly review</h2><small class="autobadge">${active ? 'Automatic' : 'Paused'}</small></div>
      ${
        last
          ? `<div class="reviewresult"><small>${label(last.day)} · ${last.weight} kg average</small><b>${last.from === last.to ? 'Held at ' + fmt(last.to) : fmt(last.from) + ' → ' + fmt(last.to)} kcal</b>
       <small>${last.avg != null ? fmt(last.avg) + ' kcal logged per day · ' : ''}${totalKg(last.change)}</small></div>`
          : ''
      }
      ${
        active
          ? `<p class="quiet">Over 21 days · ${r.avg != null ? fmt(r.avg) + ' kcal/day' : 'Collecting intake'} · ${totalKg(r.change)}</p>
      <div class="weekmatrix">${r.weeks
        .map(
          (
            w,
            i,
          ) => `<div><small>${['Week 1', 'Week 2', 'Last 7 days'][i]}</small><strong>${w.kg == null ? '—' : round(w.kg) + ' kg'}</strong>
        <div class="minirow" aria-label="${w.n} completed days">${Array.from({ length: 5 }, (_, j) => `<i class="${w.n > j ? 'set' : ''}"></i>`).join('')}</div><small>${w.n} days logged</small>
        <div class="minirow weights" aria-label="${w.weighins} weigh-ins">${Array.from({ length: 3 }, (_, j) => `<i class="${w.weighins > j ? 'set' : ''}"></i>`).join('')}</div><small>${w.weighins} weigh-ins</small></div>`,
        )
        .join('')}</div>
        <p>${html(r.reason)}</p><p class="quiet">Each week needs 5 finished days and 3 weigh-ins. Reviews run at most once a week when you open Joule or log progress.</p>`
          : '<p>Automatic updates are paused. Review your current plan in Goals.</p>'
      }
      ${btn('goals', 'View my plan', 'chip') + evidence()}</section>`;
  }

  function weekStrip() {
    const today = date(),
      monday = offset(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
    return `<div class="weekrail" role="group" aria-label="Diary week">${dates(offset(monday, 6), 7)
      .map((key, i) => {
        const d = getDay(key),
          pts = Calendar.score(d, key, today);
        const has = d.items.length > 0;
        const tint =
          pts == null
            ? has
              ? 'partial'
              : 'blank'
            : pts >= 90
              ? 'good'
              : pts >= 75
                ? 'mid'
                : 'off';
        return btn(
          'jump:' + key,
          `<small>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</small><b>${+key.slice(-2)}</b><i></i>`,
          'weekday ' + tint + (key === today ? ' currentdate' : ''),
          label(key) + (pts != null ? ', score ' + pts : has ? ', logged' : ''),
          `aria-pressed="${key === day}"`,
        );
      })
      .join('')}</div>`;
  }
  function inspect(key = 'kcal') {
    const d = getDay(),
      totals = sum(d.items),
      g = d.complete && !d.target ? null : Coach.target(data, day);
    const names = { kcal: 'Energy', ...macros };
    if (!Object.hasOwn(names, key)) return;
    const u = key === 'kcal' ? 'kcal' : 'g',
      v = totals[key],
      target = g?.[key] || 0;
    const n = (x) => (key === 'kcal' ? fmt(x) : round(x));
    const byMeal = meals.map((m, i) => ({
      m,
      i,
      value: sum(d.items.filter((f) => f.meal === i))[key],
    }));
    const sorted = d.items
      .map((f, i) => ({ f, i, value: sum([f])[key] }))
      .filter((o) => o.value > 0)
      .sort((a, b) => b.value - a.value);
    open(
      label(day) + ' · ' + names[key],
      `<div class="detailtabs" role="group" aria-label="Nutrient">${Object.entries(names)
        .map(([k, s]) => btn('breakdown:' + k, s, '', '', `aria-pressed="${k === key}"`))
        .join('')}</div>
    <div class="insight"><div class="pie" style="--pct:${target ? Math.min((v / target) * 100, 100) : 0}%"><div>${target ? fmt((v / target) * 100) + '%' : ic(key === 'kcal' ? 'flame' : 'utensils', 22)}</div></div>
     <div><small>${names[key]} logged</small><b>${n(v)} ${u}</b><small>${target ? n(Math.abs(v - target)) + ' ' + u + (v > target ? ' over' : ' left') + ' · ' + fmt(target) + ' goal' : 'No target set'}</small></div></div>
    <div class="amounts">${byMeal.map(({ i, m, value }) => btn('meal:' + i, `<span>${m}</span><i><em style="width:${v ? (100 * value) / v : 0}%"></em></i><b>${n(value)} ${u}</b>`, 'foodbar', 'Add to ' + m)).join('')}</div>
    ${
      sorted.length
        ? `<h3>Top sources</h3>${sorted
            .slice(0, 5)
            .map(({ f, i, value }) =>
              btn(
                'edit:' + i,
                `<span>${html(f.name)}</span><b>${n(value)} ${u} ${ic('chevron-right', 14)}</b>`,
                'statrow split foodsource',
              ),
            )
            .join('')}`
        : `<p>Tap a meal above to add food and see how it contributes.</p>`
    }
    ${btn('add', ic('plus', 17) + 'Add food', 'primary fill')}`,
    );
  }
  function trainingCard() {
    const p = data.profile,
      t = p?.training,
      s = data.goalSource;
    return `<section class="panel inset routinesummary"><h2>${ic('dumbbell')}Training & activity</h2>
       ${
         t
           ? `<p>${jobs[t.occupation]} · ${activities[p.activity]}${p.activityAuto === false ? ' (manual)' : ''}</p>
       <div class="routinegrid"><div>${ic('activity', 18)}<b>${fmt(t.steps)}</b><small>steps/day</small></div><div>${ic('dumbbell', 18)}<b>${t.gym} × ${t.minutes}</b><small>min/week lifting</small></div><div>${ic('timer', 18)}<b>${t.cardio}</b><small>min/week cardio</small></div></div>`
           : '<p>Use your work, steps and training week to estimate activity and protein.</p>'
       }
       ${btn(p ? 'routine' : 'profile', t ? 'Edit training' : 'Add training', 'chip fill')}</section>`;
  }
  function dayGoals(g) {
    if (!g.custom) return '';
    const s = data.goalSource;
    const m = s?.macro;
    let caption =
      m === 'personal'
        ? 'Based on weight & strength training'
        : m === 'split'
          ? 'Fixed percentage split'
          : m === 'none'
            ? 'Tracking without macro targets'
            : 'Manual macro targets';
    if (s?.macro === 'personal' && data.profile?.training && g.p)
      caption = `${(g.p / data.profile.weight).toFixed(2)} g protein/kg · personalised`;
    return `<div class="goalhero"><small>${!s ? 'Manual daily target' : !g.pace ? 'Maintenance' : g.pace < 0 ? 'Weight loss' : 'Weight gain'}</small>
     <div class="value">${fmt(g.kcal)} <small>kcal/day</small></div>
     ${s ? `<small>${fmt(s.base)} maintenance ${s.adjustment === 0 ? '' : (s.adjustment < 0 ? '−' : '+') + ' ' + fmt(Math.abs(s.adjustment)) + ' kcal'}</small>` : ''}
     ${proportions(g)}<small>${caption}</small></div>`;
  }

  function profileReview(p, log, initial) {
    const g = data.goals,
      src = data.goalSource,
      base = Energy.maintenance(p);
    const hasMacro = ['p', 'c', 'f'].some((k) => g[k] != null);
    const sameMacros =
      g.custom && Object.entries(Energy.split(g.kcal)).every(([key, value]) => g[key] === value);
    const oldCustom =
      src &&
      src.custom === undefined &&
      src.adjustment &&
      Math.abs(src.adjustment) !== Math.abs(g.pace) * 1000
        ? Math.abs(src.adjustment)
        : null;
    const oldPlan = src?.custom ?? oldCustom;
    let direction =
      initial?.direction ??
      (src?.start
        ? Math.sign(g.pace)
        : Math.sign(g.pace) ||
          Math.sign(src?.adjustment ?? 0) ||
          (g.weight != null ? Math.sign(g.weight - p.weight) : 0));
    const personal = !!p.training;
    const keepManual =
      src?.macro === 'keep' || src?.macro === 'none' || (!src && g.custom && !sameMacros);
    const requested =
      initial?.macro ??
      (personal && !keepManual && !(src?.start && src.macro === 'split' && data.profile?.training)
        ? 'personal'
        : (src?.macro ?? (sameMacros ? 'split' : hasMacro ? 'keep' : g.custom ? 'none' : 'split')));
    const chosenMacro = requested === 'personal' && !personal ? 'split' : requested;
    const oldWeight = initial?.goalWeight ?? g.weight ?? '';
    const automatic =
      initial?.weekly ?? (personal && !data.profile?.training ? true : (src?.weekly ?? personal));
    const speeds = initial?.speed ?? (Math.abs(g.pace) || 0.25);
    const buttons = [
      [-1, 'Lose weight'],
      [0, 'Maintain'],
      [1, 'Gain weight'],
    ];
    const useCustom = initial?.useCustom ?? !!oldPlan;
    open(
      'Your calorie plan',
      `<form id="reviewProfile">${stepLine(3)}
      <div class="planchoices" role="group" aria-label="Weight goal">${buttons.map(([v, title]) => btn('direction:' + v, title, 'intent')).join('')}</div>
      <div id="goaloptions" class="portiongrid">
        <label class="field">Weekly pace<select name="speed"><option value="0.25">0.25 kg</option><option value="0.5">0.5 kg</option></select></label>
        <label class="field">Goal weight (kg)<input name="goalWeight" type="number" min="35" max="350" step="any" inputmode="decimal" placeholder="Optional" value="${html(oldWeight)}"></label>
      </div>
      <div id="suggested" class="estimate planestimate" aria-live="polite"></div>
      <label class="field planmode">Macro targets<select name="macro">${personal ? '<option value="personal">Personalised · weight & training</option>' : ''}<option value="split">Fixed · 25% protein, 45% carbs, 30% fat</option>${hasMacro ? '<option value="keep">Keep my current targets</option>' : ''}<option value="none">Track grams without targets</option></select></label>
      <label class="check weekcheck"><input type="checkbox" name="weekly" ${automatic ? 'checked' : ''}><span><b>Adjust automatically each week</b><small>Joule checks 3 weeks of intake and weight trends. Aim for 5 finished days and 3 weigh-ins each week. At goal weight it switches to maintenance.</small></span></label>
      ${submit('Save profile & use target')}
      <details class="planextra" ${useCustom ? 'open' : ''}><summary>Calorie adjustment</summary>
        <div id="customChoice"><label class="check"><input type="checkbox" name="useCustom" ${useCustom ? 'checked' : ''}>Set my own calorie adjustment</label>
        <label class="field" id="customAmount">Daily adjustment (kcal)<input name="amount" type="number" inputmode="numeric" min="1" max="500" step="1" value="${html(initial?.amount ?? oldPlan ?? '')}" placeholder="1–500"></label></div>
      </details>
      ${evidence()}
      ${btn('saveprofile', src?.weekly ? 'Save profile only & pause updates' : 'Save profile only', 'chip fill')}
    </form>`,
      () => (personal ? routine(p, log, options()) : simpleActivity(p, log, options())),
    );
    const form = $('#reviewProfile'),
      el = form.elements;
    el.speed.value = String(speeds);
    el.macro.value = chosenMacro === 'keep' && !hasMacro ? 'none' : chosenMacro;
    const options = () => ({
      direction,
      speed: +el.speed.value,
      goalWeight: el.goalWeight.value,
      amount: el.amount.value,
      macro: el.macro.value,
      useCustom: el.useCustom.checked,
      weekly: el.weekly.checked,
    });
    function calculate() {
      const o = options();
      const custom = direction && o.useCustom ? +o.amount : null;
      const weight = direction && o.goalWeight !== '' ? +o.goalWeight : null;
      if (
        weight !== null &&
        ((direction < 0 && weight > p.weight) || (direction > 0 && weight < p.weight))
      )
        return {
          error:
            direction < 0
              ? 'Choose a lower goal weight or leave it blank.'
              : 'Choose a higher goal weight or leave it blank.',
        };
      const plan = Energy.plan(p, direction * o.speed, weight, custom);
      if (plan.error) return plan;
      const unchanged = !!(
        src?.start &&
        g.custom &&
        g.pace === plan.pace &&
        g.weight === weight &&
        src.custom === custom &&
        base === src.base &&
        src.base + src.adjustment === g.kcal &&
        src.weekly === o.weekly &&
        JSON.stringify(p) === JSON.stringify(data.profile)
      );
      if (unchanged && !plan.reached) {
        plan.kcal = g.kcal;
        plan.adjustment = src.adjustment;
      }
      const macros =
        o.macro === 'personal'
          ? Training.macros(p, plan.kcal, plan.pace)
          : o.macro === 'split'
            ? Energy.split(plan.kcal)
            : o.macro === 'keep'
              ? { p: g.p, c: g.c, f: g.f }
              : { p: null, c: null, f: null };
      return {
        ...plan,
        p: macros.p,
        c: macros.c,
        f: macros.f,
        limited: macros.limited,
        rate: macros.rate,
        unchanged,
        weight,
        custom: plan.reached ? null : custom,
        macro: o.macro,
        weekly: o.weekly && !plan.reached,
      };
    }
    function update() {
      $$('.intent').forEach((b, i) =>
        b.setAttribute('aria-pressed', String(buttons[i][0] === direction)),
      );
      $('#goaloptions').hidden = !direction;
      el.goalWeight.disabled = !direction;
      el.speed.disabled = !direction;
      $('#customChoice').hidden = !direction;
      const custom = !!direction && el.useCustom.checked;
      $('#customAmount').hidden = !custom;
      el.amount.disabled = !custom;
      el.amount.required = custom;
      const next = calculate();
      const type = next.pace < 0 ? 'Weight loss' : next.pace > 0 ? 'Weight gain' : 'Maintenance';
      const math = next.adjustment
        ? `${fmt(base)} maintenance ${next.adjustment < 0 ? '−' : '+'} ${fmt(Math.abs(next.adjustment))} kcal`
        : `Estimated maintenance · ${fmt(base)} kcal`;
      $('#suggested').innerHTML = next.error
        ? `<small>Maintenance estimate · ${fmt(base)} kcal</small><p role="alert">${html(next.error)}</p>`
        : `<small>${type} · daily goal</small><div>${fmt(next.kcal)} <span>kcal</span></div><small>${math}</small>
         ${next.reached ? '<small>Goal reached. Weekly updates will pause.</small>' : ''}
         ${proportions(next)}${next.macro === 'personal' ? `<small>${next.limited ? 'Protein capped to leave room for fat and carbs.' : next.rate.toFixed(1) + ' g protein/kg · ' + p.training.gym + ' strength sessions/week'}</small>` : next.macro === 'keep' ? '<small>Current macro targets retained</small>' : ''}
         ${g.custom && g.kcal !== next.kcal ? `<small>Current goal · ${fmt(g.kcal)} kcal</small>` : ''}`;
      form.querySelector('[type="submit"]').disabled = !!next.error;
    }
    $$('.intent').forEach(
      (b, i) =>
        (b.onclick = () => {
          direction = buttons[i][0];
          el.useCustom.checked = false;
          update();
        }),
    );
    form.oninput = update;
    form.onchange = update;
    update();
    function store(use) {
      const next = calculate();
      if (use && next.error) return toast(next.error);
      const ok = save(
        (d, x) => {
          x.profile = { ...p };
          if (log) {
            x.days[date()] ??= daily();
            x.days[date()].weight = p.weight;
          }
          if (use) {
            const {
              adjustment,
              base,
              custom,
              macro,
              weekly,
              reached,
              limited,
              rate,
              unchanged,
              ...values
            } = next;
            x.goals = { ...x.goals, ...values, custom: true };
            x.goalSource =
              unchanged && !reached
                ? { ...src, macro }
                : {
                    base,
                    adjustment,
                    day: date(),
                    start: date(),
                    macro,
                    weekly,
                    adaptive: weekly,
                    tuning: 0,
                    custom,
                  };
          } else if (x.goalSource) {
            x.goalSource.weekly = false;
            x.goalSource.adaptive = false;
            if (x.goalSource.macro === 'personal') x.goalSource.macro = 'keep';
          }
        },
        use ? `Daily goal saved · ${fmt(next.kcal)} kcal` : 'Profile saved · targets unchanged',
      );
      if (ok && use) {
        day = date();
        changeTab('diary');
        if (getDay().target) toast('Plan saved. Finished days keep their original goals.');
      }
    }
    bind(() => store(true));
    $('[data-act=saveprofile]').onclick = () => store(false);
  }

  function snapshot(goals) {
    const { kcal, p, c, f, water, fibre, training } = goals;
    return { kcal, p, c, f, water, fibre, training };
  }
  function offerGoal(id, entry) {
    if (!entry.complete || !entry.items.length || entry.target || !data.goals.custom || id > date())
      return '';
    return btn(
      'assign:' + id,
      `Score this day against ${fmt(Coach.target(data, id, true).kcal)} kcal`,
      'chip fill',
    );
  }
  function finishDay() {
    const record = getDay();
    if (!record.items.length || day > date()) return;
    if (record.complete)
      return save((d) => {
        d.complete = false;
      }, 'Day reopened');
    const finish = (useGoal) => {
      const scored = record.target || useGoal;
      save(
        (d, x) => {
          d.complete = true;
          if (useGoal && !d.target) d.target = snapshot(Coach.target(x, day, true));
        },
        scored ? 'Day scored · check Calendar' : 'Day complete · no calorie goal saved',
      );
    };
    if (!record.target && data.goals.custom && day < date()) {
      open(
        'Finish ' + label(day),
        `<p>This date has no saved goal. Did your planned goal of ${fmt(Coach.target(data, day, true).kcal)} kcal apply that day?</p>${btn('useCurrent', 'Finish with this goal', 'primary fill')}${btn('skipGoal', 'Finish without a score', 'chip fill')}`,
      );
      $('[data-act=useCurrent]').onclick = () => finish(true);
      $('[data-act=skipGoal]').onclick = () => finish(false);
    } else finish(data.goals.custom);
  }
  function calendarView() {
    const today = date(),
      days = Calendar.month(selected),
      same = (d) => d.slice(0, 7) === selected.slice(0, 7);
    const points = (d) => Calendar.score(data.days[d], d, today);
    const scores = days
      .filter(same)
      .map(points)
      .filter((n) => n !== null);
    const completed = scores.length,
      good = scores.filter((n) => n >= 90).length;
    const detail = getDay(selected),
      score = points(selected),
      t = sum(detail.items),
      diff = score === null ? 0 : Math.round(t.kcal) - detail.target.kcal;
    const band = (n) => (n === null ? 'none' : n >= 90 ? 'hit' : n >= 75 ? 'near' : 'wide');
    const summary =
      score !== null
        ? `${score >= 90 ? 'On track · ' : ''}${diff === 0 ? 'Exactly on goal' : fmt(Math.abs(diff)) + ' kcal ' + (diff < 0 ? 'below goal' : 'above goal')}`
        : selected > today
          ? 'Future day'
          : !detail.items.length
            ? 'No food logged'
            : !detail.complete
              ? 'In progress · finish in Diary'
              : 'No target saved for this day';
    return `<div class="pagebar"><h1>Calendar</h1>${btn('thisMonth', 'Today', 'chip')}</div>
    <div class="calendarpage">
    <div class="panel month">
    <div class="split monthtop">${btn('month:-1', ic('chevron-left'), 'mini', 'Previous month')}<h2>${label(selected, { month: 'long', year: 'numeric' })}</h2>${btn('month:1', ic('chevron-right'), 'mini', 'Next month')}</div>
    <div class="gridcal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((v) => `<b>${v}</b>`).join('')}
      ${days
        .map((d) => {
          const n = points(d),
            logged = !!getDay(d).items.length;
          return btn(
            'select:' + d,
            `<span>${Number(d.slice(8))}</span><strong>${n ?? (logged ? '·' : '')}</strong>`,
            `cell ${same(d) ? '' : 'dim'} ${band(n)} ${d === today ? 'istoday' : ''} ${logged && n === null ? 'unscored' : ''}`,
            label(d, { day: 'numeric', month: 'long', year: 'numeric' }) +
              (n !== null ? ', score ' + n : logged ? ', unscored' : ', no entries'),
            `aria-pressed="${d === selected}"`,
          );
        })
        .join('')}</div>
    <div class="key"><span class="hit">90–100</span><span class="near">75–89</span><span class="wide">0–74</span><span>· Unscored log</span></div></div>
    <div class="calright">
    <section class="panel inset datedetail" aria-live="polite"><div class="split"><h2>${label(selected)}</h2><strong class="badge ${band(score)}">${score === null ? 'No score' : score + ' / 100'}</strong></div>
    <p>${summary}</p>
    ${detail.items.length ? `<div class="statrow split"><strong>Calories</strong><span>${fmt(t.kcal)}${score !== null ? ' / ' + fmt(detail.target.kcal) : ''} kcal</span></div><div class="statrow split"><strong>Protein</strong><span>${round(t.p)}${detail.target?.p ? ' / ' + detail.target.p : ''} g</span></div>` : ''}
    ${offerGoal(selected, detail)}${btn('day:' + selected, ic('book-open', 18) + 'Open diary', 'primary fill')}
    </section>
    <section class="panel inset"><h2>Monthly summary</h2><div class="monthstats"><div><strong>${completed ? Math.round(mean(scores)) : '—'}</strong><small>Average score</small></div><div><strong>${good}<small> / ${completed}</small></strong><small>Days on track</small></div></div>
    <details><summary>How is my score calculated?</summary><p>Finish a day with a calorie goal to save its score. The score starts at 100 and falls by one point for every 1% above or below the target, down to zero. A score of 90 or more counts as on track.</p><p>Only calories affect the score. It measures how close you were to your chosen goal. It says nothing about the quality of your diet. Unfinished days and days without a saved target are excluded.</p></details>
    ${!data.goals.custom ? btn('profile', 'Set up a calorie goal', 'chip fill') : ''}</section></div></div>`;
  }
  function contours() {
    return `<svg class="contours" viewBox="0 0 1000 260" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: 25 }, (_, i) => `<path d="M -30 ${154 + i * 6} C 180 ${310 + i * 4} 245 ${188 + i * 9} 470 ${212 + i * 2.6} S 755 ${316 - i * 2} 1060 ${-65 + i * 13}"/>`).join('')}</svg>`;
  }
  function energyCard(d, t, g) {
    const custom = g.custom,
      left = g.kcal - Math.round(t.kcal),
      pct = custom ? Math.min(100, (t.kcal / g.kcal) * 100) : 0,
      score = Calendar.score(d, day, date());
    return `<section class="summary ${custom ? 'hasgoal' : 'nog'}">
    ${contours()}
    <div class="balance">
    <button type="button" class="ring" data-act="breakdown:kcal" aria-label="Explore calories by meal">
    <svg viewBox="0 0 144 144" aria-hidden="true"><circle cx="72" cy="72" r="64" stroke="#ffffff28" stroke-width="7"/><circle cx="72" cy="72" r="64" stroke="var(--glow)" stroke-width="7" pathLength="100" stroke-linecap="round" stroke-dasharray="${custom ? pct || 0.001 : '0.0001'} 100" transform="rotate(-90 72 72)"/><circle cx="72" cy="72" r="53" stroke="#ffffff75" stroke-width="4" pathLength="120" stroke-dasharray="0.43 1.57"/></svg>
    <div><img class="ringbuddy" alt="" src="./joule-96.png">${custom ? `<b>${fmt((t.kcal / g.kcal) * 100)}%</b>` : '<small>Details</small>'}</div></button>
    <div class="balanceinfo"><span>${!custom ? 'Calories logged' : left < 0 ? 'Calories over goal' : 'Calories remaining'}</span><div class="big">${fmt(custom ? Math.abs(left) : t.kcal)}<small>kcal</small></div>
    ${custom ? `<div class="statpair"><div>Eaten<strong>${fmt(t.kcal)}</strong></div><button data-act="${d.target ? 'calendar' : 'goals'}">${d.target ? 'Day goal' : 'Daily goal'} ${ic(d.target ? 'calendar-days' : 'pencil', 13)}<strong>${fmt(g.kcal)}</strong></button></div>` : d.complete && data.goals.custom ? btn('calendar', 'No saved day goal', 'herocta') : btn('profile', ic('user-round', 16) + (data.profile ? 'Review profile' : 'Set up profile'), 'herocta')}</div>
    </div>
    <div class="macros">${Object.entries(macros)
      .map(
        ([
          k,
          name,
        ]) => `<button type="button" class="macro ${k}" aria-label="Explore ${name} by meal" data-act="breakdown:${k}"><div class="split"><span><i></i>${name}</span><span><b>${round(t[k])}</b>${custom && g[k] ? ' / ' + g[k] : ''} g</span></div>
    ${custom && g[k] ? `<div class="track"><i style="width:${Math.min(100, (t[k] / g[k]) * 100)}%"></i></div>` : ''}</button>`,
      )
      .join('')}</div>
    </section>
    ${score === null ? offerGoal(day, d) : btn('calendar', ic('calendar-check-2', 17) + `${score >= 90 ? 'On track' : 'Daily score'} · ${score}/100 · View calendar`, 'scorebar')}`;
  }

  function navi() {
    const items = [
      ['diary', 'book-open', 'Diary'],
      ['calendar', 'calendar-days', 'Calendar'],
      ['trends', 'chart-no-axes-combined', 'Trends'],
      ['foods', 'bookmark', 'My foods'],
      ['goals', 'target', 'Goals'],
    ];
    $('#head').innerHTML =
      `<div class="wrap head">${btn('diary', '<img class="logo" src="./joule-96.png" alt=""><span class="word">Joule<small>by Jeremy</small></span>', 'brand', 'Joule by Jeremy diary')}<nav>${items.map(([id, icon, name], i) => btn(id, ic(icon) + name, id === tab ? 'on' : '', '', id === tab ? 'aria-current="page"' : '')).join('')}</nav><div class="headtools">${btn('appearance', ic('palette', 21), 'headgear', 'Appearance') + btn('settings', ic('settings', 20), 'headgear', 'Settings and backups') + btn('profile', 'J', 'monogram', 'My profile')}</div></div>`;
  }
  function render() {
    setTheme(data.theme);
    document.documentElement.dataset.motion = data.layout?.motion === false ? 'off' : 'on';
    navi();
    $('#main').innerHTML =
      (blocked
        ? '<p class="warn">Storage unavailable. Enable site storage or restore a valid backup in Settings.</p>'
        : '') + { diary, trends, foods: myfoods, goals, calendar: calendarView }[tab]();
    if (tab === 'diary' && +$('.hydro').dataset.order > +$('.weight').dataset.order)
      $('.hydro').before($('.weight'));
    if (tab === 'diary')
      $('#date').onchange = (e) => {
        if (e.target.value) {
          day = e.target.value;
          render();
        }
      };
    if (tab === 'foods') listSearch($('#mine'), $('#savedList'), data.saved, 'saved');
    if (tab === 'trends') JouleCharts.bind($('#main'));
    if (tab === 'goals') goalsSetup();
  }
  function diary() {
    const d = getDay(),
      t = sum(d.items),
      g = Coach.target(data, day);
    const layout = Coach.savedLayout(data);
    const waterPct = g.custom && g.water ? Math.min(100, (d.water / g.water) * 100) : 0;
    const prev = Object.keys(data.days)
      .sort()
      .reverse()
      .find((k) => k < day && data.days[k].weight);
    const title =
      day === date()
        ? 'Today'
        : day === offset(date(), -1)
          ? 'Yesterday'
          : day === offset(date(), 1)
            ? 'Tomorrow'
            : label(day, { weekday: 'long' });
    return `<div class="pagebar"><div class="titlerow"><h1>${title}</h1><div class="datectrl">${btn('prev', ic('chevron-left', 17), '', 'Previous day')}<label class="datebox">${ic('calendar-days', 17)}${label(day, { day: 'numeric', month: 'short', year: 'numeric' })}<input id="date" type="date" value="${day}" aria-label="Choose date"></label>${btn('next', ic('chevron-right', 17), '', 'Next day')}</div></div><div class="row">${day !== date() ? btn('now', 'Today', 'subtle') : ''}${btn('add', ic('plus') + 'Add food', 'primary desktop')}</div></div>
  ${layout.includes('week') ? weekStrip() : ''}${energyCard(d, t, g)}
  ${dashCards(d, g)}
  <div class="short5">${btn('coach', ic('sparkles', 16) + ' Coach', 'link') + btn('scores', ic('chart-pie', 16) + ' Scores', 'link') + btn('dash', ic('sliders-horizontal', 16) + ' Layout', 'link')}</div>
  ${!data.profile && !data.goals.custom && Object.keys(data.days).length === 0 ? btn('settings', ic('download', 17) + 'Already using Joule? Restore a backup', 'link restoretip') : ''}
  <div class="workspace diarygrid">
  <div class="panel meals"><div class="split sect"><h2>Meals</h2>${btn('copy', ic('copy', 16) + 'Copy meals', 'link')}</div>
  ${meals
    .map((m, i) => {
      const items = d.items.filter((f) => f.meal === i),
        n = sum(items),
        pic = items.find((f) => f.photo)?.photo;
      return `<div class="mealgroup"><div class="mealhead">${btn('meal:' + i, `${pic ? `<img src="${pic}" width="55" height="55" alt="">` : `<i aria-hidden="true" class="tile food${i}">${['🍳', '🥗', '🍜', '🍓'][i]}</i>`}<div><h3>${m}</h3><span>${items.length ? fmt(n.kcal) + ' kcal · ' + round(n.p) + ' g protein' : 'No food logged'}</span></div>`, 'mealbutton')}${btn('meal:' + i, ic('plus', 21), 'plus', 'Add to ' + m)}</div>
      ${items.map((f) => btn('edit:' + d.items.indexOf(f), `<span>${html(f.name)}<small>${round(f.grams)} g</small></span><span>${fmt(sum([f]).kcal)} kcal ${ic('chevron-right', 15)}</span>`, 'entry')).join('')}</div>`;
    })
    .join('')}
  <div class="split footmeal">${btn('note', ic('notebook-pen', 17) + (d.note ? 'Edit note' : 'Add note'), 'link')}${day <= date() ? btn('done', ic(d.complete ? 'circle-check' : 'check', 17) + (d.complete ? 'Day complete' : 'Finish day'), d.complete ? 'chip done' : 'chip', '', d.items.length ? '' : 'disabled') : ''}</div>
  ${d.note ? `<p class="note">${html(d.note)}</p>` : ''}</div>
  <aside>
  <section class="panel tools"><h2>Quick log</h2><div class="quick">
  ${btn('add', `<i>${ic('search', 23)}</i>Search`, 'smallsearch')}
  ${btn('photo', `<i>${ic('camera', 25)}<em>${ic('sparkles', 14)}</em></i>AI photo`, 'photo')}
  ${btn('barcode', `<i>${ic('scan-barcode', 26)}</i>Barcode`, 'code')}
  ${btn('manual', `<i>${ic('zap', 23)}</i>Quick add`, 'quickadd')}
  </div></section>
  <section ${layout.includes('water') ? '' : 'hidden'} data-order="${layout.indexOf('water')}" class="panel hydro"  style="--level:${waterPct}%"><div class="split"><h2>${ic('droplet', 21)}Water</h2>${btn('water', ic('pencil', 16), 'mini', 'Edit water')}</div>
    <div class="waterline">${g.custom && g.water ? `<div class="waterorb ${!d.water ? 'emptywater' : waterPct >= 100 ? 'fullwater' : ''}" aria-hidden="true"><span>${fmt((100 * d.water) / g.water)}%</span></div>` : ''}<div class="value">${fmt(d.water)} <small>${g.custom && g.water ? '/ ' + fmt(g.water) + ' ' : ''}mL</small></div></div>
    <div class="cups" aria-hidden="true" ${g.custom && g.water ? '' : 'hidden'}>${Array.from({ length: 10 }, (_, i) => `<i style="--w:${Math.max(0, Math.min(100, (waterPct - 10 * i) * 10))}%"></i>`).join('')}</div>
    <div class="row waterbuttons">${btn('drink:-250', ic('minus', 16), 'chip', 'Remove 250 mL', d.water ? '' : 'disabled')}${[250, 500].map((v) => btn('drink:' + v, '+ ' + v + ' mL', 'chip')).join('')}</div>
  </section>
  <section ${layout.includes('weight') ? '' : 'hidden'} data-order="${layout.indexOf('weight')}" class="panel weight"><div class="split"><h2>${ic('scale', 21)}Body weight</h2>${btn('weight', ic(d.weight ? 'pencil' : 'plus', 19), 'plus', 'Log body weight')}</div><div class="value">${d.weight ?? (prev ? data.days[prev].weight : '—')} <small>kg</small></div><p class="muted">${d.weight ? 'Logged ' + label(day) : prev ? 'Last entry · ' + label(prev) : 'Add your first weigh-in'}</p></section>
  </aside></div>${g.custom || data.goals.custom ? '' : `<div class="hint">${ic('info', 16)} No goal set. ${btn('goals', 'Set targets manually', 'link')}</div>`}`;
  }
  function changeTab(t) {
    close();
    tab = t;
    render();
    window.scrollTo(0, 0);
  }
  function dailyNumber(type) {
    if (tab === 'trends') day = date();
    const w = type === 'weight',
      d = getDay();
    open(
      w ? 'Log body weight' : 'Water intake',
      `<form><p>${label(day)}</p>${field('value', w ? 'Weight (kg)' : 'Total water (mL)', w ? d.weight : d.water, 'number', w ? 'max="700" placeholder="Enter weight"' : 'required max="100000"')}${submit('Save')}${w && d.weight ? btn('removeweight', 'Remove weigh-in', 'danger fill') : ''}</form>`,
    );
    bind((o) => {
      if (w && +o.value < 1) return toast('Enter a weight in kg.');
      let note = '';
      const stored = save((v, x) => {
        v[type] = round(+o.value);
        if (w && day === date() && !x.goalSource?.adaptive) note = Energy.refresh(x, date());
      }, 'Saved');
      if (stored && note) toast(note);
    });
  }
  function note() {
    open(
      'Diary note',
      `<form><label class="field">${label(day)}<textarea name="note" placeholder="Hunger, training, sleep or anything worth remembering…" maxlength="1000">${html(getDay().note)}</textarea></label>${submit('Save note')}</form>`,
    );
    bind((o) => save((d) => (d.note = o.note.trim()), 'Note saved'));
  }
  function copy() {
    const available = Object.keys(data.days)
      .filter((d) => d !== day && getDay(d).items.length)
      .sort()
      .reverse();
    if (!available.length)
      return open(
        'Copy meals',
        '<p>Log food on another day first. You can then copy a whole day or pick individual meals.</p>' +
          btn('add', 'Add food', 'primary fill'),
      );
    open(
      'Copy meals',
      `<form><label class="field">From<select id="from">${available.map((d) => `<option value="${d}">${label(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</option>`).join('')}</select></label><div id="copyitems"></div>${submit('Add to ' + label(day))}<p>Copies are added alongside your existing entries.</p></form>`,
    );
    function update() {
      const src = getDay($('#from').value);
      $('#copyitems').innerHTML = meals
        .map((m, i) => {
          const a = src.items.filter((f) => f.meal === i);
          return a.length
            ? `<label class="check"><input type="checkbox" name="m${i}" checked>${m} · ${fmt(sum(a).kcal)} kcal</label>`
            : '';
        })
        .join('');
    }
    $('#from').onchange = update;
    update();
    bind((o) => {
      const items = getDay($('#from').value).items.filter((f) => o['m' + f.meal]);
      if (!items.length) return toast('Select a meal.');
      save((d) => {
        const suffix = '-' + Date.now().toString(36);
        d.items.push(...items.map(f => f.photoGroup ? {...f,photoGroup:f.photoGroup+suffix} : f));
        d.complete = false;
      }, 'Meals copied');
    });
  }
  function recent() {
    const names = new Set(),
      rows = [];
    for (const k of Object.keys(data.days).sort().reverse()) {
      for (const item of [...getDay(k).items].reverse()) {
        if (!names.has(item.name)) {
          names.add(item.name);
          rows.push(item);
        }
        if (rows.length === 24) return rows;
      }
    }
    return rows;
  }
  const findBox = (id, placeholder = 'Search foods or ingredients') =>
    `<label class="find">${ic('search')}<input type="search" id="${id}" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}"></label>`;
  const descr = (f) => f.source || ((f.tags || '').startsWith('usda ') ? 'USDA' : 'Estimate');
  const macroLine = (x) => `${round(x.p)} g protein · ${round(x.c)} g carbs · ${round(x.f)} g fat`;
  function listSearch(input, out, rows, mode, select) {
    function show() {
      const q = input.value.trim();
      const found = q ? search(rows, q) : rows.slice(0, mode === 'saved' ? rows.length : 18);
      out.innerHTML =
        (q
          ? ''
          : `<h4>${mode === 'saved' ? 'Saved foods & recipes' : mode === 'recent' ? 'Recent foods' : 'Suggested foods'}</h4>`) +
        found
          .map(
            (f, i) =>
              `<button type="button" class="foodrow" data-pick="${i}"><span>${html(f.name)}<small>${round(f.grams)} g · ${html(descr(f))}</small></span><b>${fmt(sum([f]).kcal)} kcal</b>${ic('plus', 17)}</button>`,
          )
          .join('') +
        (!found.length
          ? `<div class="empty">${ic(mode === 'saved' ? 'bookmark' : 'search', 28)}<h3>${q ? 'No matches' : 'Save your favourites here'}</h3><p>${q ? 'Try fewer words or add your own food.' : 'Bookmark any food while logging it or build a recipe.'}</p>${mode === 'saved' ? btn('add', 'Find food', 'chip') : mode === 'recipe' ? '' : btn('manual', 'Add manually', 'chip')}</div>`
          : '');
      out.querySelectorAll('[data-pick]').forEach(
        (b) =>
          (b.onclick = () => {
            const f = found[+b.dataset.pick];
            if (select) select(f);
            else {
              meal = slot();
              portion(f);
            }
          }),
      );
    }
    input.oninput = show;
    show();
  }
  function describe() {
    open(
      'Describe a meal',
      `<form>${mealSelect()}
   <label class="field">Foods and amounts<textarea required name="list" maxlength="750" placeholder="150 g chicken breast, 200 g white rice, 1 banana"></textarea></label>
   <p class="quiet">Type or use your keyboard’s dictation. Separate items with commas or new lines. A count such as “2 eggs” uses two standard portions.</p>
   ${submit('Find matches')}<div id="multi"></div></form>`,
      add,
    );
    const field = $('[name=list]'),
      out = $('#multi');
    field.oninput = () => (out.innerHTML = '');
    bind((o) => {
      const parts = o.list
        .trim()
        .split(/[\n,;+]|\s+(?:and|et)\s+/i)
        .map((s) => s.trim())
        .filter(Boolean);
      if (!parts.length || parts.length > 15) return toast('Enter between 1 and 15 foods.');
      const matches = parts.map((part) => {
        const m = part.match(
          /^(\d*\.?\d+)\s*(?:(kg|kilograms?|grams?|g|x|×)\b)?\s*(?:of\s+)?(.+)$/i,
        );
        const n = m ? Number(m[1]) : 1,
          unit = m?.[2]?.toLowerCase() || '',
          query = (m?.[3] || part).trim();
        const grams = /^(g|k)/.test(unit) ? n * (unit[0] === 'k' ? 1000 : 1) : null;
        const options = search([...data.saved, ...library], query, 8);
        return { part, options, amount: (i) => round(grams ?? options[i].grams * n) };
      });
      out.innerHTML =
        '<p>Review each match and its weight in grams.</p>' +
        matches
          .map((m, i) =>
            m.options.length
              ? `<div class="batch"><label class="field">${html(m.part)}<select data-match="${i}">${m.options.map((f, j) => `<option value="${j}">${html(f.name)}</option>`).join('')}</select></label><label class="field">Grams<input aria-label="Weight in grams for ${html(m.part)}" required min=".1" max="50000" step="any" type="number" inputmode="decimal" value="${m.amount(0)}"></label></div>`
              : `<p class="warn">No match for “${html(m.part)}”. Edit your list and try again.</p>`,
          )
          .join('');
      if (matches.some((m) => !m.options.length)) return;
      out.insertAdjacentHTML(
        'beforeend',
        `<div class="calcard" id="total"></div>${btn('batch', 'Log all foods', 'primary fill')}`,
      );
      const rows = $$('#multi .batch');
      const entries = () =>
        rows.map((row, i) => {
          const original = matches[i].options[+row.querySelector('select').value];
          return {
            ...original,
            meal,
            source: descr(original),
            grams: round(+row.querySelector('input').value),
          };
        });
      function recalc() {
        const z = sum(entries());
        $('#total').innerHTML = `<b>${fmt(z.kcal)} kcal</b><small>${macroLine(z)}</small>`;
      }
      rows.forEach((row, i) => {
        const input = row.querySelector('input');
        input.oninput = recalc;
        row.querySelector('select').onchange = (e) => {
          input.value = matches[i].amount(+e.target.value);
          recalc();
        };
      });
      recalc();
      $('[data-act=batch]').onclick = () => {
        if (!$('#sheet form').reportValidity()) return;
        const items = entries();
        if (
          save((d) => {
            d.items.push(...items);
            d.complete = false;
          }, 'Meal logged') &&
          tab !== 'diary'
        )
          changeTab('diary');
      };
      out.scrollIntoView({ block: 'nearest' });
    });
  }

  function add() {
    const r = recent(),
      all = [...data.saved, ...r, ...library],
      unique = Array.from(new Map(all.reverse().map((f) => [f.name, f])).values()).reverse();
    open(
      'Add food',
      `<div class="mealbar">${mealSelect()}<span>${label(day)}</span></div>${findBox('food', 'Search 5,000+ foods')}
  <div class="row methods">${btn('photo', ic('camera', 18) + 'AI photo', 'chip') + btn('barcode', ic('scan-barcode', 18) + 'Barcode', 'chip') + btn('manual', ic('zap', 17) + 'Manual', 'chip')}</div>
  <div class="describe">${btn('describe', ic('text-search', 17) + 'Describe a whole meal', 'link')}</div>
  <div class="segments">${['All', 'Recent', 'Saved'].map((v, i) => btn('filter:' + i, v, i === 0 ? 'active' : '')).join('')}</div><div id="results"></div>`,
    );
    const input = $('#food'),
      el = $('#results');
    function filter(i) {
      $$('#sheet .segments button').forEach((b, j) => b.classList.toggle('active', i === j));
      const source = [unique, r, data.saved][i];
      listSearch(input, el, source, ['all', 'recent', 'saved'][i], (f) => portion(f, -1, add));
      if (i === 1 && !r.length) el.innerHTML = '<p>Foods you log will appear here.</p>';
    }
    filter(0);
    $$('#sheet .segments button').forEach((b, i) => (b.onclick = () => filter(i)));
    input.focus();
  }
  function myfoods() {
    return `<div class="pagebar"><h1>My foods</h1>${btn('recipe', ic('plus') + 'New recipe', 'primary')}</div>
  <div class="workspace"><section class="panel inset">${findBox('mine', 'Search saved foods')}<div id="savedList"></div></section>
  <aside><div class="panel inset"><h2>${ic('chef-hat')}Recipe builder</h2><p>Combine ingredients, choose a yield and save nutrition per serving.</p>${btn('recipe', 'Build recipe', 'chip fill')}</div><div class="panel inset"><h2>Custom food</h2><p>Save a nutrition label or a regular meal.</p>${btn('custom', 'Create food', 'chip fill')}</div></aside></div>`;
  }
  function quantityFields(f) {
    const q = round(f.grams);
    return `<div class="portiongrid">${field('grams', 'Amount (g)', q, 'number', 'required max="50000"')}${mealSelect()}</div>
   <div class="row portions">${[0.5, 1, 1.5, 2].map((n) => btn('mult:' + n, n === 0.5 ? '½ serving' : n === 1 ? '1 serving' : n + '×', 'chip')).join('')}</div>
   <div class="calcard" id="calc"></div>`;
  }
  function setupQty(f) {
    const input = $('[name="grams"]');
    const calc = () => {
      const t = sum([{ ...f, grams: +input.value }]);
      $('#calc').innerHTML = `<b>${fmt(t.kcal)} kcal</b><small>${macroLine(t)}</small>`;
    };
    input.oninput = calc;
    calc();
    $$('[data-act^="mult:"]').forEach(
      (b) =>
        (b.onclick = () => {
          input.value = round(f.grams * +b.dataset.act.split(':')[1]);
          calc();
        }),
    );
  }
  function portion(f, index = -1, back, preview = '') {
    if (index >= 0) meal = f.meal;
    function saved() {
      return data.saved.includes(f)
        ? data.saved.indexOf(f)
        : data.saved.findIndex((a) => a.name === f.name && keys.every((k) => a[k] === f[k]));
    }
    open(
      index >= 0 ? 'Edit food' : 'Review food',
      `<form>
   ${preview ? `<img class="smallphoto" src="${preview}" alt="Meal">` : ''}
   <div class="split"><h3>${html(f.name)}</h3>${btn('star', '', 'mini', 'Save or remove favourite')}</div>
   <p class="quiet">${html(descr(f))} · ${round(f.grams)} g per portion · ${fmt(f.kcal)} kcal per 100 g</p>
   ${f.recipe && data.saved.includes(f) ? btn('editrecipe', ic('chef-hat', 17) + 'Edit recipe', 'link') : ''}
   ${f.fibre != null ? `<p class="quiet">${round(f.fibre)} g fibre per 100 g</p>` : ''}
   ${quantityFields(f)}
   ${f.photo || preview ? '<p class="quiet">Check ingredients and grams. Only a small thumbnail is kept with this entry.</p>' : ''}
   ${submit(index >= 0 ? 'Save changes' : 'Log food')}
   <div class="row">${btn('facts', 'Edit nutrition', 'link')}${index >= 0 ? btn('delete', 'Remove entry', 'danger') : ''}</div></form>`,
      back,
    );
    if ($('[data-act=editrecipe]')) $('[data-act=editrecipe]').onclick = () => recipe(f);
    setupQty(f);
    const star = $('[data-act="star"]');
    const show = () => {
      star.innerHTML = ic('bookmark', 22);
      star.setAttribute('aria-pressed', String(saved() !== -1));
      star.classList.toggle('marked', saved() !== -1);
    };
    show();
    star.onclick = () => {
      const i = saved();
      save(
        (d, x) => {
          if (i !== -1) x.saved.splice(i, 1);
          else {
            const { photo, photoGroup, meal, ...clean } = f;
            x.saved.unshift(clean);
          }
        },
        i === -1 ? 'Food saved' : 'Removed from favourites',
        false,
      );
      show();
    };
    $('[data-act=facts]').onclick = () =>
      manual({ ...f, grams: +$('[name=grams]').value || f.grams }, false, index, preview);
    bind((o) => {
      if (+o.grams < 0.1) return toast('Enter a portion in grams.');
      const record = { ...f, grams: round(+o.grams), meal, source: descr(f) };
      delete record.recipe;
      if (index < 0) delete record.photoGroup;
      if (preview) record.photo = preview;
      const ok = save(
        (d) => {
          if (index < 0) d.items.push(record);
          else d.items[index] = record;
          d.complete = false;
        },
        index < 0 ? 'Logged in ' + meals[meal] : 'Entry updated',
      );
      if (ok && tab !== 'diary') changeTab('diary');
    });
    if (index >= 0)
      $('[data-act=delete]').onclick = () => {
        save((d) => {
          d.items.splice(index, 1);
          d.complete = false;
        }, 'Entry removed');
      };
  }
  function manual(f = null, onlySave = false, index = -1, preview = '') {
    const base = !!f || onlySave;
    open(
      onlySave ? 'Create food' : f ? 'Edit nutrition' : 'Quick add',
      `<form>
   ${field('name', 'Food name', f?.name, 'text', 'required maxlength="120" placeholder="e.g. Turkey wrap"')}
   <div class="portiongrid"><label class="field">Label values<select name="basis"><option value="total">For the portion</option><option value="100" ${base ? 'selected' : ''}>Per 100 g</option></select></label>
   ${field('grams', 'Portion (g)', f?.grams ?? 100, 'number', 'required max="50000"')}</div>
   <div class="portiongrid">${field('kcal', 'Energy', f ? round(f.kcal) : '', 'number', 'required max="50000"')}<label class="field">Unit<select name="unit"><option>kcal</option><option>kJ</option></select></label></div>
   <div class="three">${Object.entries(macros)
     .map(([k, name]) =>
       field(k, name + ' (g)', f ? round(f[k]) : '', 'number', 'placeholder="0" max="5000"'),
     )
     .join('')}</div>
   ${field('fibre', 'Fibre (g)', f?.fibre ?? '', 'number', 'placeholder="Unknown" max="50000"')}
   ${onlySave ? '' : mealSelect()}<p class="quiet">Leave unknown macros blank to count them as zero.</p>
   ${submit(onlySave ? 'Save to my foods' : index >= 0 ? 'Update entry' : 'Log food')}</form>`,
      () => (f ? portion(f, index, null, preview) : onlySave ? close() : add()),
    );
    bind((o) => {
      const grams = round(+o.grams);
      if (grams < 0.1 || !o.name.trim()) return toast('Check the name and weight.');
      const r = { name: o.name.trim(), grams, source: 'Custom' };
      for (const k of keys)
        r[k] =
          (Number(o[k]) * (o.basis === '100' ? 1 : 100 / grams)) /
          (k === 'kcal' && o.unit === 'kJ' ? 4.184 : 1);
      if (o.fibre !== '') {
        r.fibre = Number(o.fibre) * (o.basis === '100' ? 1 : 100 / grams);
        if (r.fibre > 100) return toast('Fibre cannot exceed the portion weight.');
      }
      if (onlySave && data.saved.some((x) => x.name === r.name))
        return toast('Choose another name. This one is already saved.');
      if (onlySave) return save((d, x) => x.saved.unshift(r), 'Custom food saved');
      r.meal = meal;
      if (preview || f?.photo) r.photo = preview || f.photo;
      save((d) => {
        if (index < 0) d.items.push(r);
        else d.items[index] = r;
        d.complete = false;
      }, 'Food logged');
      if (!sheet.open) changeTab('diary');
    });
  }
  function recipe(existing = null) {
    const original = data.saved.indexOf(existing);
    open(
      existing ? 'Edit recipe' : 'Build recipe',
      `<form>${field('name', 'Recipe name', '', 'text', 'required maxlength="110" placeholder="e.g. Chicken burrito bowl"')}
   <div id="ingredients"></div>${findBox('lookup', 'Add an ingredient')}<div id="matches"></div>
   <div class="portiongrid">${field('yield', 'Servings', 2, 'number', 'required max="200"') + field('mass', 'Final weight (g)', '', 'number', 'max="50000" placeholder="Optional"')}</div>
   <p class="quiet">For cooked dishes, enter the total cooked weight. Otherwise we use the sum of ingredient weights.</p>
   <div class="calcard" id="recipeCalc"></div>${submit('Save recipe')}</form>`,
    );
    const foods = existing ? structuredClone(existing.recipe.foods) : [],
      input = $('#lookup'),
      out = $('#matches');
    if (existing) {
      $('[name=name]').value = existing.name;
      $('[name=yield]').value = existing.recipe.count;
      $('[name=mass]').value = existing.recipe.weight || '';
    }
    function totals() {
      const m = +$('[name=yield]').value || 1,
        t = sum(foods);
      keys.forEach((k) => (t[k] /= m));
      $('#recipeCalc').innerHTML =
        `<b>${fmt(t.kcal)} kcal per serving</b><small>${macroLine(t)}</small>`;
    }
    function display() {
      $('#ingredients').innerHTML = foods
        .map(
          (f, i) =>
            `<div class="ing"><span>${html(f.name)}</span><input aria-label="Grams of ${html(f.name)}" type="number" min=".1" max="50000" step="any" required value="${f.grams}" data-grams="${i}">g${btn('remove:' + i, ic('x', 15), 'mini', 'Remove ingredient')}</div>`,
        )
        .join('');
      $$('[data-grams]').forEach(
        (n, i) =>
          (n.oninput = () => {
            foods[i].grams = +n.value;
            totals();
          }),
      );
      $$('[data-act^="remove:"]').forEach(
        (b, i) =>
          (b.onclick = () => {
            foods.splice(i, 1);
            display();
          }),
      );
      totals();
    }
    const match = () => {
      if (input.value.trim().length < 2) {
        out.innerHTML = '';
        return;
      }
      const result = search([...data.saved, ...library], input.value, 5);
      out.innerHTML =
        result
          .map((f, i) => btn('ingredient:' + i, html(f.name) + ic('plus', 16), 'foodrow'))
          .join('') || '<p>No matches</p>';
      out.querySelectorAll('button').forEach(
        (b, i) =>
          (b.onclick = () => {
            foods.push({ ...result[i] });
            input.value = '';
            out.innerHTML = '';
            display();
          }),
      );
    };
    input.oninput = match;
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        out.querySelector('button')?.click();
      }
    };
    $('[name=yield]').oninput = totals;
    display();
    bind((o) => {
      const wt = +o.mass || foods.reduce((n, f) => n + f.grams, 0);
      if (!foods.length || !o.name.trim() || +o.yield < 1 || wt / +o.yield < 0.1)
        return toast('Add ingredients and check serving size.');
      const r = {
        name: o.name.trim(),
        grams: round(wt / +o.yield),
        source: 'Recipe',
        ...sum(foods),
      };
      for (const k of keys) r[k] *= 100 / wt;
      const fi = Fibre.info(foods);
      if (!fi.unknown) r.fibre = (100 * fi.grams) / wt;
      if (r.fibre > 100) return toast('Check the final cooked weight.');
      r.recipe = {
        count: +o.yield,
        weight: +o.mass,
        foods: foods.map(({ name, kcal, p, c, f, grams, fibre }) => ({
          name,
          kcal,
          p,
          c,
          f,
          grams,
          fibre,
        })),
      };
      if (data.saved.some((x, i) => i !== original && x.name === r.name))
        return toast('Choose another name. This one is already saved.');
      save((d, x) => {
        if (original === -1) x.saved.unshift(r);
        else x.saved[original] = r;
      }, 'Recipe saved');
    });
  }
  function barcode() {
    open(
      'Scan barcode',
      `<form><video id="video" muted playsinline autoplay></video><p id="message" role="status">Centre the barcode with the bars upright.</p>
    ${field('code', 'Barcode number', '', 'text', 'inputmode="numeric" maxlength="20" required placeholder="Or enter the digits here"')}
    ${submit('Find product')}${btn('manual', 'Enter nutrition manually', 'link fill')}
    <p class="quiet">Only the barcode goes to <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL</a>). Check the label, especially for drinks sold by volume.</p></form>`,
      add,
    );
    const video = $('#video'),
      msg = $('#message'),
      go = $('#sheet [type=submit]'),
      seq = serial;
    async function lookup(code) {
      cleanup();
      video.hidden = true;
      msg.textContent = 'Looking up the label…';
      go.disabled = true;
      $('[name=code]').value = code;
      try {
        const match = data.saved.find((f) => f.barcode === code) || (await Scanner.lookup(code));
        if (seq === serial) portion({ ...match, source: 'Open Food Facts' }, -1, barcode);
      } catch (e) {
        msg.textContent = e.message;
        go.disabled = false;
      }
    }
    bind((o) => lookup(o.code));
    cleanup = Scanner.start(video, lookup, (error) => {
      video.hidden = true;
      msg.textContent = error;
    });
  }
  function photo() {
    open('AI meal scan', '<div id="photoFlow"></div>', add);
    cleanup = JoulePhoto.start({
      root: $('#photoFlow'),
      data,
      setMemory: (value) =>
        save(
          (d, x) => {
            x.photoMemory = value;
          },
          '',
          false,
        ),
      sheet,
      exit: add,
      html,
      fmt,
      ic,
      macroLine,
      mealSelect,
      label: label(day, { day: 'numeric', month: 'short', year: 'numeric' }),
      rows: [...data.saved, ...recent(), ...library],
      onConfirm(items) {
        const ok = save(
          (d) => {
            d.items.push(...items.map((f) => ({ ...f, meal })));
            d.complete = false;
          },
          'Logged in ' + meals[meal] + ' · ' + fmt(sum(items).kcal) + ' kcal',
        );
        if (ok && tab !== 'diary') changeTab('diary');
        return ok;
      },
    });
  }
  function trends() {
    const end = date(),
      ds = dates(end, period),
      rows = ds.map((d) => {
        const v = getDay(d);
        return {
          day: d,
          weight: v.weight,
          target: v.target?.kcal ?? (v.complete ? null : Coach.target(data, d).kcal),
          complete: v.complete,
          ...(v.items.length ? sum(v.items) : {}),
        };
      });
    const done = rows.filter((v) => v.complete && v.kcal != null),
      r = analyse(data, end),
      avg = (k) => (done.length ? fmt(mean(done.map((v) => v[k]))) : '—');
    const wg = weights(data, end, period),
      change = r.change;
    return `<div class="pagebar"><h1>Trends</h1><div class="segments">${[7, 14, 30].map((n) => btn('period:' + n, n + 'D', period === n ? 'active' : '')).join('')}</div></div>
  ${reports()}<div class="twocol"><section class="panel inset"><h2>Average calories</h2><div class="value">${avg('kcal')} <small>kcal</small></div><p class="quiet">${done.length} completed day${done.length === 1 ? '' : 's'} · ${avg('p')} g protein per day</p>${JouleCharts.render(rows, 'kcal', data.goals.kcal)}<p class="quiet">Pale bars show incomplete days, excluded from averages.</p></section>
  <section class="panel inset"><h2>Weight trend</h2><div class="value">${wg.length ? round(mean(wg)) : '—'} <small>kg</small></div><p class="quiet">${period}-day mean · ${change == null ? '' : '· ' + (change > 0 ? '+' : '') + change + ' kg (last 7 vs previous 7)'}</p>${JouleCharts.render(rows, 'weight', data.goals.weight)}<p class="quiet">Chart shows individual weigh-ins.${data.goals.weight ? ' Goal ' + data.goals.weight + ' kg.' : ''}</p></section>
  ${
    reviewPanel() ||
    `<section class="panel inset"><h2>${ic('calendar-check-2')}Weekly check-in</h2>
  ${r.periods.map((p, i) => `<div class="split statrow"><b>${i ? 'Last 7 days' : 'Previous 7 days'}</b><small>${p.n} day${p.n === 1 ? '' : 's'} · ${p.weighins} weigh-in${p.weighins === 1 ? '' : 's'}</small></div>`).join('')}
  <p>${r.why || 'Your weight trend differs from your selected pace. You can review a small change to your daily goal.'}</p>
  ${r.avg != null ? `<p>Average logged intake over completed days · ${fmt(r.avg)} kcal</p>` : ''}
  ${r.delta ? btn('review', 'Review ' + (r.delta > 0 ? '+' : '') + r.delta + ' kcal', 'primary fill') : btn('goals', 'Review targets', 'chip')}
  <details><summary>How this works</summary><p>Finish each full day in Diary. Joule compares two seven-day weight averages to your chosen pace. After five complete days and three weigh-ins in each week, it may offer a 75 kcal change. It skips large swings, short logs and intakes far from your goal. You can apply the suggested change at most once a week. This rule only applies when automatic updates are off. When they’re on, Joule recalculates maintenance using your seven-day weight average and keeps your selected pace.</p></details></section>`
  }
  ${projection()}<section class="panel inset"><h2>Daily history</h2><div class="history">${rows
    .reverse()
    .map((v) =>
      btn(
        'day:' + v.day,
        `<b>${label(v.day)}</b><span>${v.kcal != null ? fmt(v.kcal) + ' kcal' : '—'} · ${v.weight ? v.weight + ' kg' : '—'} ${ic('chevron-right', 15)}</span>`,
        'split statrow',
      ),
    )
    .join('')}</div></section></div>`;
  }
  function goals() {
    const g = data.goals.custom
      ? data.goals
      : { kcal: null, c: null, p: null, f: null, water: null, weight: null, pace: 0 };
    const profileText = data.profile
      ? `${data.profile.height} cm · ${data.profile.weight} kg · ${activities[data.profile.activity]}`
      : 'Estimate maintenance and review your goal.';
    return `<div class="pagebar"><h1>Goals</h1></div><div class="workspace"><section class="panel inset">
  ${btn('profile', `<span class="monogram">J</span><span><b>${data.profile ? 'My profile' : 'Set up profile'}</b><small>${profileText}</small></span>${ic('chevron-right')}`, 'profilebar')}
    <section class="goalpreview">${g.custom ? dayGoals(g) : '<h2>Calculate your goal</h2><p>Add your profile and weekly routine for a personal calorie and macro estimate.</p>'}
      ${data.profile ? btn(data.profile.training ? 'plan' : 'routine', ic('sparkles', 18) + (data.profile.training ? 'Review my plan' : 'Personalise my plan'), 'primary fill') : btn('profile', 'Set up profile', 'primary fill')}
      ${data.goalSource?.weekly ? `<p class="quiet">${data.goalSource.adaptive ? 'Automatic reviews on · see Trends for your progress.' : 'Weight-only updates on. Save a new plan to include your food logs.'}</p>` : ''}
      ${btn('balance', ic('dumbbell', 17) + ' Training & rest days', 'chip fill')}
      ${data.routineDays?.length ? `<p class="quiet">The daily goal above is your weekly average. Training days · ${data.routineDays.map((i) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]).join(', ')}.</p>` : ''}
      ${evidence()}
    </section>
    <details class="manualgoals" ${data.profile ? '' : 'open'}><summary>Manual targets</summary>
    <form id="targets"><h2>Daily nutrition</h2><p>Water and macro goals are optional. Editing calories, goal weight or pace here switches to manual planning.</p>
  <div class="portiongrid">${field('kcal', 'Energy (kcal)', g.kcal, 'number', 'required max="20000"') + field('water', 'Water (mL)', g.water, 'number', 'placeholder="Optional" max="20000"')}</div>
  <div class="three">${Object.entries(macros)
    .map(([k, v]) => field(k, v + ' (g)', g[k], 'number', 'placeholder="Optional" max="2000"'))
    .join('')}</div>
  <div id="macrocheck" class="quiet"></div>
  <h2>Body weight</h2>
  <div class="portiongrid">${field('weight', 'Goal (kg)', g.weight ?? '', 'number', 'max="700" placeholder="Optional"')}
  <label class="field">Weekly pace<select name="pace">${[-0.5, -0.25, 0, 0.25, 0.5].map((n) => `<option value="${n}" ${n === g.pace ? 'selected' : ''}>${n ? (n > 0 ? '+' : '') + n + ' kg' : 'Maintain'}</option>`).join('')}</select></label></div>
  ${submit('Save targets')}</form></details></section>
  <aside>${trainingCard()}<div class="panel inset"><h2>${ic('chart-spline')}Progress</h2><p>Review average calories, weight trends and weekly changes.</p>${btn('trends', 'View trends', 'chip')}</div><div class="panel inset"><h2>Data & privacy</h2><p>Records stay in this browser. Export a backup to move your diary or protect it from storage loss.</p>${btn('settings', 'Settings & backups', 'chip')}</div></aside></div>`;
  }
  function goalsSetup() {
    const form = $('#targets');
    const values = () =>
      Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v === '' ? null : +v]));
    form.oninput = () => {
      const g = values(),
        cal = 4 * (g.p + g.c) + 9 * g.f;
      $('#macrocheck').textContent =
        !g.p || !g.c || !g.f
          ? ''
          : 'Macros add up to about ' +
            fmt(cal) +
            ' kcal.' +
            (Math.abs(cal - g.kcal) >= 50
              ? ' This differs from your calorie goal by ' + fmt(Math.abs(cal - g.kcal)) + ' kcal.'
              : '');
    };
    form.oninput();
    form.onsubmit = (e) => {
      e.preventDefault();
      const g = values();
      if (
        !g.kcal ||
        [...keys, 'water'].some((k) => g[k] !== null && g[k] < 1) ||
        (g.weight !== null && g.weight < 1)
      )
        return alert('Please use positive target values.');
      if (
        save((d, x) => {
          if (['kcal', 'pace', 'weight'].some((k) => x.goals[k] !== g[k])) x.goalSource = null;
          else if (x.goalSource && ['p', 'c', 'f'].some((k) => x.goals[k] !== g[k]))
            x.goalSource.macro = ['p', 'c', 'f'].some((k) => g[k]) ? 'keep' : 'none';
          x.goals = { ...g, custom: true };
        }, 'Targets saved')
      )
        changeTab('diary');
    };
  }
  function review() {
    const r = analyse(data, date()),
      g = data.goals;
    if (!r.delta) return toast('No change is due.');
    open(
      'Review your goal',
      `<p>7-day weight change · ${r.change} kg<br>Selected pace · ${g.pace} kg per week</p><div class="calcard"><small>Proposed daily calories</small><b>${fmt(g.kcal)} to ${fmt(g.kcal + r.delta)} kcal</b></div><p>${['personal', 'split'].includes(data.goalSource?.macro) ? 'Joule will recalculate your macro targets.' : 'Review your macros in Goals.'} Skip if fluid changes, travel or incomplete meals could explain the result.</p>${btn('apply', 'Apply change', 'primary fill') + btn('close', 'Keep current target', 'chip fill')}`,
    );
    $('[data-act=apply]').onclick = () =>
      save((d, x) => {
        x.goals.kcal += r.delta;
        if (x.goalSource?.macro === 'split') Object.assign(x.goals, Energy.split(x.goals.kcal));
        if (x.goalSource?.macro === 'personal') {
          const { p, c, f } = Training.macros(x.profile, x.goals.kcal, x.goals.pace);
          Object.assign(x.goals, { p, c, f });
        }
        x.goalSource = null;
        x.lastReview = date();
      }, 'Calorie goal updated');
  }
  function download(name, type, content) {
    const a = document.createElement('a');
    a.download = 'joule-' + date() + '.' + name;
    a.href = URL.createObjectURL(new Blob([content], { type }));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function backup() {
    open(
      'Settings & backups',
      `<div class="settingslinks">${btn('profile', ic('user-round') + 'My profile', 'chip') + btn('appearance', ic('palette') + 'Appearance', 'chip')}</div>
      <div class="settings5">${btn('dash', ic('sliders-horizontal') + ' Customise dashboard', 'chip fill') + btn('health', ic('watch') + ' Apple Health', 'chip fill') + btn('gallery', ic('image') + ' Progress photos', 'chip fill') + btn('balance', ic('dumbbell') + ' Training & rest days', 'chip fill')}</div>
      <h3>On this device</h3><p>Your diary and imported summaries stay in this browser. Clearing site data or reinstalling can erase them. Progress photos are separate and included only in encrypted backups.</p>
      ${btn('secure', ic('lock-keyhole') + ' Encrypted backups', 'primary fill')}
      <p class="quiet">Enable automatic copies here, then download a protected copy for safekeeping. The regular JSON and CSV files below are unencrypted.</p>
  ${btn('json', ic('download') + 'Download diary JSON', 'chip fill')}
  ${btn('csv', ic('file-text') + 'Export daily totals (CSV)', 'chip fill')}
  <label class="chip fill upload">${ic('upload')}Restore backup<input type="file" accept="application/json,.json" id="restore"></label>
  <h3>On your iPhone</h3><p>Tap Share in Safari, then Add to Home Screen. Turn on Open as Web App. If you’re moving from another address or browser, download a diary backup there and use Restore backup here before you start logging.</p>
  ${evidence()}<details><summary>How food estimates work</summary><p>Enhanced checks 410 foods using the whole plate and local details. Lite compares 101 dishes. Both run on this device. Free second opinion is optional. Only share a meal image after checking the preview and the recipient. Online providers may store the image and apply usage limits. You can select more than one food, describe ingredients and adjust cooking methods or portions. A suggested match can be wrong. Household weights are approximate and depend on preparation. Australian measures use 250 mL per cup and 20 mL per tablespoon. Portion weights and nutrients are estimates. Check mixed meals, sauces, oils and labels. This personal diary does not determine allergens or medical doses.</p><p>Local food data includes estimates and adapted <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener">USDA FoodData Central</a> survey entries. Barcode data comes from Open Food Facts. See <a href="./credits.txt" target="_blank">credits</a>.</p></details>`,
    );
    $('[data-act=json]').onclick = () =>
      download('json', 'application/json', blocked && raw ? raw : JSON.stringify(data));
    $('[data-act=csv]').onclick = () =>
      download(
        'csv',
        'text/csv',
        [
          'date,kcal,protein_g,carbs_g,fat_g,water_ml,weight_kg,finished,saved_goal_kcal,score,fibre_g',
          ...Object.keys(data.days)
            .sort()
            .map((k) => {
              const d = getDay(k),
                z = sum(d.items);
              return [
                k,
                ...keys.map((a) => round(z[a])),
                d.water,
                d.weight || '',
                d.complete,
                d.target?.kcal || '',
                Calendar.score(d, k, date()) ?? '',
                Fibre.info(d.items).unknown ? '' : round(Fibre.info(d.items).grams),
              ].join(',');
            }),
        ].join('\r\n'),
      );
    $('#restore').onchange = async (e) => {
      const file = e.target.files[0],
        seq = serial;
      if (!file) return;
      try {
        if (file.size > 12000000) throw Error();
        const x = JSON.parse(await file.text());
        if (seq === serial) restoreBundle(validate(x), false);
      } catch {
        alert('Could not read a valid Joule or Tide backup. No entries changed.');
      }
    };
  }
  // Optional widgets and insights use the same diary and immutable finished-day targets.
  const widgets = {
    coach: ['sparkles', 'Daily coach'],
    week: ['calendar-days', 'Week strip'],
    score: ['chart-pie', 'Nutrition scores'],
    activity: ['watch', 'Apple Health'],
    wins: ['trophy', 'Streak and badges'],
    water: ['droplet', 'Water'],
    weight: ['scale', 'Body weight'],
  };
  function dash() {
    const l = data.layout || {},
      order = [...Coach.savedLayout(data)],
      enabled = new Set(order);
    order.push(...Coach.sections.filter((k) => !enabled.has(k)));
    open(
      'Customise dashboard',
      `<form id="dashboardForm">
      ${field('nickname', 'Name for greetings', l.name || '', 'text', 'maxlength="40" placeholder="Optional"')}
      <div class="split"><h3>Diary cards</h3>${btn('appearance', ic('palette', 17) + ' Colours', 'link')}</div>
      <p class="quiet">Choose what to show. Use the arrows to move cards within the dashboard or sidebar. The week strip stays above your energy ring.</p>
      <div id="cardlist"></div>
      <label class="check"><input type="checkbox" name="motion" ${l.motion === false ? '' : 'checked'}> Animate the mascot and charts</label>
      ${submit('Save dashboard')}</form>`,
    );
    const refresh = () => {
      $('#cardlist').innerHTML = order
        .map((k, i) => {
          const [icon, name] = widgets[k],
            group = k === 'water' || k === 'weight' ? 'side' : k === 'week' ? 'week' : 'main';
          const row = order.filter((a) =>
            group === 'side'
              ? ['water', 'weight'].includes(a)
              : !['water', 'weight', 'week'].includes(a),
          );
          return `<div class="dashline"><label class="check"><input type="checkbox" value="${k}" ${enabled.has(k) ? 'checked' : ''}>${ic(icon, 17)}${name}</label>${
            group === 'week'
              ? ''
              : [-1, 1]
                  .map((n) => {
                    const dest = order.indexOf(row[row.indexOf(k) + n]);
                    return btn(
                      'reorder:' + i,
                      ic('chevron-down', 18),
                      'mini move' + (n < 0 ? ' up' : ''),
                      'Move ' + name + (n < 0 ? ' up' : ' down'),
                      `data-to="${dest}" ${dest < 0 ? 'disabled' : ''}`,
                    );
                  })
                  .join('')
          }</div>`;
        })
        .join('');
      $$('#cardlist input').forEach(
        (el) =>
          (el.onchange = () => (el.checked ? enabled.add(el.value) : enabled.delete(el.value))),
      );
      $$('#cardlist button').forEach(
        (el) =>
          (el.onclick = () => {
            const i = +el.dataset.act.split(':')[1],
              j = +el.dataset.to;
            if (j < 0) return;
            [order[i], order[j]] = [order[j], order[i]];
            refresh();
          }),
      );
    };
    refresh();
    bind((o) =>
      save((d, x) => {
        x.layout = {
          name: o.nickname.trim(),
          motion: !!o.motion,
          order: order.filter((k) => enabled.has(k)),
        };
      }, 'Dashboard saved'),
    );
  }
  function hello() {
    const h = new Date().getHours(),
      name = data.layout?.name;
    return day !== date()
      ? label(day)
      : `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}${name ? ', ' + html(name) : ''}`;
  }
  const buddy = (mood = 'rest') =>
    `<span class="buddy5 ${mood}" aria-hidden="true"><img src="./joule-96.png" alt="">${mood === 'done' ? ic('star', 17) : mood === 'lift' ? ic('bolt', 17) : ''}</span>`;
  function shortScore(id) {
    return `<div class="rings5">${Coach.metrics(data, id)
      .map(
        (m) =>
          `<div><div class="score5" style="--v:${m.score || 0}%"><b>${m.score ?? '–'}</b></div><small>${m.title}</small></div>`,
      )
      .join('')}</div>`;
  }
  function dashCards(d, g) {
    const [lead] = Coach.message(data, day),
      health = Health5.day(data.health, day);
    const dayTag =
      g.training == null || lead === 'Training day' ? '' : g.training ? 'Training' : 'Rest';
    const healthText = [
      health.steps != null ? fmt(health.steps) + ' steps' : '',
      health.minutes ? fmt(health.minutes) + ' min training' : '',
      health.sleepMinutes ? round(health.sleepMinutes / 60) + ' h sleep' : '',
      health.activeKcal ? fmt(health.activeKcal) + ' active kcal' : '',
    ].filter(Boolean);
    const cards = {
      coach: () =>
        btn(
          'coach',
          `${buddy(d.complete ? 'done' : g.training ? 'lift' : 'rest')}<span><small>${hello()}${dayTag ? ' · ' + dayTag : ''}</small><strong>${html(lead)}</strong><span>${d.complete ? 'See weekly report' : !g.custom ? 'Set up my plan' : 'Open coach & meal ideas'}</span></span>${ic('chevron-right')}`,
          'panel hello5',
        ),
      score: () =>
        btn(
          'scores',
          `<span class="split"><b>Nutrition scores</b>${ic('chevron-right', 17)}</span>${shortScore(day)}`,
          'panel scores5',
        ),
      activity: () =>
        healthText.length
          ? btn(
              'health',
              `${ic('watch', 21)}<span><b>Apple Health</b><small>${healthText.join(' · ')}</small></span>${ic('chevron-right', 18)}`,
              'panel compact5',
            )
          : '',
      wins: () => {
        const w = Coach.badges(data, date());
        return btn(
          'wins',
          `${ic('flame')}<span><b>${w.streak}-day streak</b><small>${w.items.filter((i) => i[2] >= i[3]).length} of ${w.items.length} badges earned</small></span>${ic('chevron-right')}`,
          'panel compact5',
        );
      },
    };
    const view = Coach.savedLayout(data)
      .map((k) => cards[k]?.() || '')
      .join('');
    return view ? `<section class="v5stack">${view}</section>` : '';
  }
  function scoreSheet(id = day) {
    const rows = Coach.metrics(data, id);
    open(
      'Nutrition scores',
      `<div class="split"><b>${label(id)}</b><small>${getDay(id).complete ? 'Day finished' : 'In progress'}</small></div>
      ${shortScore(id)}${rows
        .map(
          (
            m,
          ) => `<div class="measure5"><div class="split"><b>${m.title}</b><span>${m.missing ? '≥ ' : ''}${m.value}${m.goal ? ' / ' + m.goal : ''} ${m.unit}</span></div>
        <small>${m.missing ? `Fibre missing for ${m.missing} item(s). Edit nutrition to complete the score.` : m.score == null ? (m.goal ? 'Log a meal to see this score.' : 'No target saved.') : m.score + ' / 100'}</small></div>`,
        )
        .join('')}
      <p>Calories measure closeness to your target. Protein, water and fibre show progress up to 100%. Missing fibre is never counted as zero. These scores describe your log, not your health.</p>
      ${btn('balance', 'Set fibre & training days', 'chip fill') + btn('goals', 'Edit targets', 'link fill')}`,
    );
  }
  function balance() {
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      days = new Set(data.routineDays || []);
    open(
      'Training & rest days',
      `<form id="balance5"><p>Pick your regular training days. Joule shifts some carbohydrate calories to those days, keeping your protein and weekly calorie budget steady for a given plan.</p>
       <div class="week5">${names.map((n, i) => btn('weekday5:' + i, n, '', n)).join('')}</div>
       <div id="plan5" aria-live="polite"></div>
       ${btn('clear5', 'Use the same target every day', 'link fill')}
       <p class="quiet">The shift applies to days without saved targets. Calorie limits and carbohydrate availability may reduce it to zero. Finished days keep their original targets. Imported exercise never adds a second calorie allowance.</p>
       ${field('fibre', 'Daily fibre goal (g)', data.fibreGoal ?? '', 'number', 'max="100" placeholder="Use profile default"')}
       <p class="quiet">The <a href="https://www.eatforhealth.gov.au/nutrient-reference-values/nutrients/dietary-fibre" rel="noopener noreferrer" target="_blank">Australian adult reference</a> is 30 g for men and 25 g for women. Leave blank to use your profile.</p>
       ${submit('Save daily plan')}</form>`,
    );
    const update = () => {
      $$('.week5 button').forEach((b, i) => b.setAttribute('aria-pressed', String(days.has(i))));
      const x = { ...data, routineDays: [...days] };
      const targets = dates(date(), 7).map((id) => Coach.target(x, id, true)),
        rest = targets.find((g) => !g.training),
        gym = targets.find((g) => g.training);
      $('#plan5').innerHTML =
        !data.goals.custom || !data.goals.c
          ? '<p>Set a calorie and carbohydrate goal to enable the shift.</p>'
          : !gym
            ? `<div class="calcard"><small>Every day</small><b>${fmt(rest.kcal)} kcal</b></div>`
            : `<div class="planpair5">${[gym, rest].map((t, i) => `<div class="calcard"><small>${i ? 'Rest' : 'Training'} · ${i ? 7 - days.size : days.size} days</small><b>${fmt(t.kcal)} kcal</b><small>${round(t.c)} g carbs</small></div>`).join('')}</div><small>${gym.shift ? 'Weekly average · ' + fmt(x.goals.kcal) + ' kcal/day' : 'Daily targets held at your plan limits.'}</small>`;
    };
    $$('.week5 button').forEach(
      (b, i) =>
        (b.onclick = () => {
          if (days.has(i)) days.delete(i);
          else if (days.size < 6) days.add(i);
          else return toast('For seven training days, use the same target every day.');
          update();
        }),
    );
    $('[data-act=clear5]').onclick = () => {
      days.clear();
      update();
    };
    update();
    bind((o) => {
      if (o.fibre && +o.fibre < 1) return toast('Use at least 1 g, or leave the field blank.');
      save((d, x) => {
        x.routineDays = [...days].sort();
        x.fibreGoal = o.fibre ? +o.fibre : null;
      }, 'Daily plan saved');
    });
  }
  function coach() {
    const g = Coach.target(data, day),
      d = getDay(),
      [headline, tip] = Coach.message(data, day);
    const h = Health5.day(data.health, day),
      r = Coach.report(data, date());
    const extra = h.workout
      ? 'Apple Health shows a workout. Your plan already accounts for usual activity.'
      : '';
    const win = Coach.badges(data, date());
    open(
      'Joule coach',
      `<div class="hello5 coach5">${buddy(d.complete ? 'done' : g.training ? 'lift' : 'rest')}<span><small>${hello()}</small><strong>${html(headline)}</strong></span></div>
      <p>${html(tip)}</p>${extra ? `<p class="quiet">${extra}</p>` : ''}
      ${!g.custom && !d.complete ? btn('profile', 'Set up my plan', 'primary fill') : d.complete ? btn('report', 'See my weekly report', 'primary fill') : btn('ideas', ic('chef-hat') + ' Find meal ideas', 'primary fill')}
      ${btn('scores', shortScore(day), 'scores5 fill', 'See nutrition scores')}
      <h3>Last seven days</h3><p>${r.n} finished day${r.n === 1 ? '' : 's'} · ${win.streak}-day streak</p><p>${r.advice}</p>
      <div class="planpair5">${btn('balance', ic('dumbbell', 17) + ' Day plan', 'chip') + btn('report', ic('chart-spline', 17) + ' Weekly report', 'chip')}</div>
      <details><summary>How Joule coaches you</summary><p>The daily tips use your log and goals. A local nearest-neighbour model ranks meal ideas and recent meals by remaining energy, protein, carbs and fat. It learns from what you log. No diary or photos go to a chatbot.</p><p>These estimates are for general adult tracking. Check ingredients and your own dietary requirements.</p></details>`,
    );
  }
  function ideas(which = slot(), veg = false) {
    const options = Coach.suggest(data, day, which, veg);
    const g = Coach.target(data, day),
      remain = g.kcal - sum(getDay().items).kcal;
    open(
      'Meal ideas',
      `<div class="split"><b>${fmt(Math.max(0, remain))} kcal left</b><small>${label(day)}</small></div>
      <div class="detailtabs suggest5">${meals.map((m, i) => btn('choose5:' + i, m, '', '', `aria-pressed="${which === i}"`)).join('')}</div>
      <label class="check"><input type="checkbox" id="veggies" ${veg ? 'checked' : ''}>Vegetarian ideas only</label>
      <p class="quiet">Ranked for your remaining calories and macros. Tap to adjust the ingredients. Check for allergies.</p>
      ${options.map((o, i) => btn('plate5:' + i, `<i>${o.icon}</i><span><strong>${html(o.title)}</strong><small>${fmt(o.v.kcal)} kcal · ${macroLine(o.v)}</small><small>${o.prior ? 'Your diary · ' + label(o.prior) : o.foods.map((f) => html(f.name.split(',')[0])).join(' · ')}</small></span>${ic('chevron-right', 17)}`, 'meal5')).join('') || '<p>No matching portions in this range. You can still log any meal.</p>'}
      ${btn('add', 'Search all foods', 'chip fill')}`,
      coach,
    );
    $$('.suggest5 button').forEach((b, i) => (b.onclick = () => ideas(i, veg)));
    $('#veggies').onchange = (e) => ideas(which, e.target.checked);
    $$('.meal5').forEach((b, i) => (b.onclick = () => previewIdea(options[i], which, veg)));
  }
  function previewIdea(o, which, veg) {
    meal = which;
    open(
      'Review meal',
      `<form id="idea5"><h3>${html(o.title)}</h3><p>Edit portions in grams. Set an item to zero to leave it out.</p>
      ${o.foods.map((f, i) => `<label class="measure5 split"><span>${html(f.name)}</span><input aria-label="${html(f.name)} grams" required type="number" min="0" max="50000" inputmode="decimal" step="0.1" value="${round(f.grams)}"></label>`).join('')}
      <div class="calcard" id="mealTotal" aria-live="polite"></div>${mealSelect()}${submit('Confirm & log meal')}</form>`,
      () => ideas(which, veg),
    );
    const entries = () =>
      $$('#idea5 input')
        .map((b, i) => ({ ...o.foods[i], grams: round(+b.value), meal }))
        .filter((f) => f.grams > 0);
    const update = () => {
      const t = sum(entries()),
        fi = Fibre.info(entries());
      $('#mealTotal').innerHTML =
        `<b>${fmt(t.kcal)} kcal</b><small>${macroLine(t)}</small>${fi.unknown ? '' : `<small>${round(fi.grams)} g fibre</small>`}`;
      $('#idea5 [type=submit]').disabled = !entries().length;
    };
    $('#idea5').oninput = update;
    update();
    bind(() => {
      const items = entries();
      if (!items.length) return;
      save(
        (d) => {
          d.items.push(...items);
          d.complete = false;
        },
        'Meal added · ' + fmt(sum(items).kcal) + ' kcal',
      );
    });
  }

  function weekly(end = date()) {
    const r = Coach.report(data, end),
      prior = Coach.report(data, offset(end, -7));
    const names = ['Calories', 'Protein', 'Fibre', 'Water'];
    const trend = r.delta == null ? '—' : (r.delta > 0 ? '+' : '') + r.delta + ' kg';
    open(
      'Weekly report',
      `<div class="split weeknav5">${btn('older5', ic('chevron-left'), 'mini', 'Earlier week')}<b>${label(r.ids[0], { day: 'numeric', month: 'short' })} – ${label(end, { day: 'numeric', month: 'short', year: 'numeric' })}</b>${btn('newer5', ic('chevron-right'), 'mini', 'Later week', end === date() ? 'disabled' : '')}</div>
      <div class="week5">${r.ids.map((id) => btn('day:' + id, `<small>${label(id, { weekday: 'narrow' })}</small>${getDay(id).complete ? ic('check', 15) : id.slice(-2)}`, '', label(id), `aria-pressed="${!!getDay(id).complete}"`)).join('')}</div>
      <div class="goalhero"><small>${r.n} of 7 days finished</small><div class="value">${r.n ? fmt(r.kcal) : '—'} <small>kcal/day</small></div><small>${r.p ?? '—'} g protein/day · ${trend} weight change</small></div>
      <p class="quiet">${prior.n ? 'Previous 7 days · ' + fmt(prior.kcal) + ' kcal and ' + prior.p + ' g protein per day. ' : ''}Averages use finished food logs. Weight change compares weekly averages with at least three weigh-ins in each week.</p>
      <h3>Average daily scores</h3>
      ${r.averages.map((a, i) => `<div class="measure5"><div class="split"><b>${names[i]}</b><span>${a.n} day${a.n === 1 ? '' : 's'} · ${a.score == null ? '—' : a.score + '/100'}</span></div><div class="rail5"><i style="width:${a.score || 0}%"></i></div></div>`).join('')}
      <small>Only saved targets and complete values count.</small><p>${r.advice}</p>
      ${btn('wins', ic('trophy', 18) + ' View milestones', 'chip fill')}`,
    );
    $('[data-act=older5]').onclick = () => weekly(offset(end, -7));
    $('[data-act=newer5]').onclick = () => weekly(offset(end, 7));
  }
  function wins() {
    const w = Coach.badges(data, date());
    open(
      'Milestones',
      `<div class="hello5 coach5">${buddy(w.streak ? 'done' : 'rest')}<span><small>${w.days} finished day${w.days === 1 ? '' : 's'} · best streak ${w.best}</small><strong>${w.streak}-day streak</strong></span></div><p>Finish a food diary day to add it to your streak. Today stays open until midnight.</p>
      <div class="badges5">${w.items.map(([name, description, n, total, icon]) => `<div class="${n >= total ? 'earned' : ''}">${ic(icon, 28)}<strong>${name}</strong><small>${description}</small><div class="rail5"><i style="width:${Math.min(100, (100 * n) / total)}%"></i></div><small>${n >= total ? 'Unlocked' : n + ' / ' + total}</small></div>`).join('')}</div>`,
    );
  }
  function projection() {
    const f = Coach.forecast(data);
    return `<section class="panel inset"><h2>${ic('target')}Goal outlook</h2>${
      f.eta
        ? `<div class="value">${label(f.eta, { month: 'short', year: 'numeric' })}</div><p>About ${f.weeks} week${f.weeks === 1 ? '' : 's'} to ${data.goals.weight} kg at ${f.delta > 0 ? '+' : ''}${f.delta} kg per week.</p>`
        : `<p>${f.reason}</p>`
    }
      <small class="quiet">An estimate based on three weekly averages. Progress can change over time.</small></section>`;
  }
  function reports() {
    const stats = Coach.badges(data, date());
    return `<div class="reports5">${[
      ['report', 'chart-no-axes-column', 'Weekly report', 'See food and weight trends'],
      ['wins', 'trophy', 'Milestones', stats.streak + '-day streak'],
      ['gallery', 'image', 'Progress photos', 'Compare dates'],
      ['health', 'watch', 'Apple Health', 'Import activity & sleep'],
    ]
      .map(([a, i, n, t]) =>
        btn(a, `${ic(i)}<span><b>${n}</b><small>${t}</small></span>`, 'panel report5'),
      )
      .join('')}</div>`;
  }
  function healthPanel() {
    Health5.open({ day, open, save, data, html, fmt, ic, btn, toast, back: backup });
  }
  function photos() {
    Gallery5.open({
      open,
      html,
      ic,
      btn,
      toast,
      back: () => changeTab('trends'),
      changed: protect,
    });
  }
  async function getBundle() {
    if (blocked || localStorage.getItem(storage) !== raw)
      throw Error('Reload your diary before saving a backup.');
    const gallery = await Gallery5.all();
    if (blocked || localStorage.getItem(storage) !== raw)
      throw Error('Reload your diary before saving a backup.');
    return { joule: 5, diary: structuredClone(data), gallery };
  }
  function protect() {
    if (!blocked) Vault5.schedule(getBundle, toast);
  }
  function secure() {
    Vault5.open({
      open,
      html,
      ic,
      btn,
      back: backup,
      getBundle,
      restoreBundle: (b) => restoreBundle(b, true),
      toast,
    });
  }
  function restoreBundle(bundle, encrypted) {
    if (encrypted && bundle?.joule !== 5) throw Error('Invalid package');
    const hasGallery = encrypted && bundle?.joule === 5;
    const incoming = validate(hasGallery ? bundle.diary : bundle);
    if (hasGallery && !Gallery5.valid(bundle.gallery)) throw Error('Invalid gallery');
    const count = Object.keys(incoming.days).length;
    open(
      'Replace this diary?',
      `<p>This backup contains ${count} days and ${incoming.saved.length} saved foods. Restoring replaces your diary, settings and imported activity on this device.</p><p>${hasGallery ? 'It will also replace all progress photos with the ' + bundle.gallery.length + ' in this backup.' : 'Your separate progress photos will stay on this device.'}</p>
      ${btn('confirmimport', 'Replace diary', 'primary fill') + btn('close', 'Cancel', 'chip fill')}`,
    );
    const confirm = $('[data-act=confirmimport]'),
      seq = serial;
    confirm.onclick = async () => {
      confirm.disabled = true;
      let original,
        swapped = false;
      try {
        if (localStorage.getItem(storage) !== raw) throw Error('Stale diary');
        if (hasGallery) {
          const prospective = JSON.stringify(incoming);
          if (prospective.length > 12000000) throw Error('Oversize diary');
          if (prospective.length > (raw || '').length) {
            const key = storage + '-check-' + Date.now();
            try {
              localStorage.setItem(key, '0'.repeat(prospective.length - (raw || '').length));
            } finally {
              localStorage.removeItem(key);
            }
          }
          original = await Gallery5.all();
          if (seq !== serial) return;
          await Gallery5.replace(bundle.gallery);
          swapped = true;
        }
        if (
          seq !== serial ||
          !save(
            (_, next) => {
              for (const k of Object.keys(next)) delete next[k];
              for (const k of [
                'v',
                'days',
                'goals',
                'saved',
                'lastReview',
                'profile',
                'goalSource',
                'theme',
                'health',
                'photoMemory',
                'layout',
                'routineDays',
                'fibreGoal',
              ])
                if (Object.hasOwn(incoming, k)) next[k] = incoming[k];
            },
            'Backup restored',
            true,
            true,
          )
        ) {
          if (swapped) {
            await Gallery5.replace(original);
            swapped = false;
          }
          return;
        }
        swapped = false;
        day = date();
        changeTab('diary');
      } catch {
        if (swapped)
          try {
            await Gallery5.replace(original);
          } catch {
            alert(
              'Your progress photos could not be returned to their previous state. Restore your previous backup.',
            );
            return;
          }
        toast('Restore could not finish. Check storage space and reload.');
      } finally {
        confirm.disabled = false;
      }
    };
  }

  const actions = {
    dash,
    balance,
    coach,
    ideas: () => ideas(),
    scores: () => scoreSheet(),
    wins,
    report: () => weekly(),
    gallery: photos,
    health: healthPanel,
    secure,
    profile: () => profile(),
    routine: () => (data.profile ? routine(data.profile) : profile()),
    breakdown: inspect,
    jump: (id) => {
      day = id;
      render();
    },
    plan: () => (data.profile ? profileReview(data.profile, false) : profile()),
    appearance,
    calendar: () => {
      selected = tab === 'diary' ? day : date();
      changeTab('calendar');
    },
    month: (v) => {
      selected = Calendar.shift(selected, +v);
      render();
    },
    select: (v) => {
      selected = v;
      render();
      if (window.matchMedia('(max-width:760px)').matches)
        $('.datedetail').scrollIntoView({ block: 'nearest' });
    },
    thisMonth: () => {
      selected = date();
      render();
    },
    close,
    describe,
    diary: () => changeTab('diary'),
    trends: () => changeTab('trends'),
    foods: () => changeTab('foods'),
    goals: () => changeTab('goals'),
    prev: () => {
      day = offset(day, -1);
      render();
    },
    next: () => {
      day = offset(day, 1);
      render();
    },
    now: () => {
      day = date();
      render();
    },
    period: (i) => {
      period = +i;
      render();
    },
    day: (id) => {
      day = id;
      changeTab('diary');
    },
    add: () => {
      meal = slot();
      add();
    },
    meal: (i) => {
      meal = +i;
      add();
    },
    edit: (i) => portion(getDay().items[+i], +i),
    manual: () => manual(),
    custom: () => manual(null, true),
    recipe,
    barcode,
    photo,
    copy,
    note,
    settings: backup,
    review,
    weight: () => dailyNumber('weight'),
    water: () => dailyNumber('water'),
    removeweight: () => save((d) => (d.weight = null), 'Weigh-in removed'),
    drink: (v) => save((d) => (d.water = Math.max(0, d.water + Number(v))), 'Water updated'),
    done: finishDay,
    assign: (id) => {
      if (!offerGoal(id, getDay(id))) return;
      save(
        (d, x) => {
          x.days[id].target = snapshot(Coach.target(x, id, true));
        },
        'Goal saved for ' + label(id),
      );
    },
  };
  document.addEventListener('click', (e) => {
    const target = e.target.closest('button[data-act]');
    if (!target || target.disabled) return;
    const [a, v] = target.dataset.act.split(':');
    if (!sheet.open && ['manual', 'photo', 'barcode'].includes(a)) meal = slot();
    if (Object.hasOwn(actions, a)) actions[a](v);
  });
  function checkOnOpen() {
    if (blocked || sheet.open || !data.goalSource?.adaptive || !Progress.check(data, date()).ready)
      return;
    let note = '';
    const ok = save(
      (_, x) => {
        note = Progress.apply(x, date());
      },
      '',
      false,
    );
    if (ok && note) toast(note);
  }
  let lastToday = date();
  window.addEventListener('pageshow', () => {
    if (lastToday !== date() && day === lastToday && !sheet.open) {
      day = date();
      render();
    }
    lastToday = date();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && lastToday !== date() && !sheet.open) {
      if (day === lastToday) day = date();
      lastToday = date();
      render();
      checkOnOpen();
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === storage && !sheet.open) location.reload();
  });
  render();
  checkOnOpen();
  if ('serviceWorker' in navigator && location.protocol === 'https:')
    navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
