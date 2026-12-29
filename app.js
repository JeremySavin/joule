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
      <h3>Colour themes</h3><div class="swatchlist">${themes.map(([name, bg, accent], i) => btn('theme:' + i, `<span style="background:${bg}"><i style="background:${accent}"></i></span>${name}`, 'swatch')).join('')}</div>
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
  const activities = { inactive: 'Inactive', low: 'Low active', active: 'Active', very: 'Very active' };
  const infoActivity = {
    inactive: 'Daily routines with little extra activity.',
    low: 'Daily routines plus regular walking or similar movement.',
    active: 'Considerable movement at work or longer periods of moderate exercise.',
    very: 'Sustained physical work or substantial moderate and vigorous training.',
  };
  function profile(draft) {
    const last = Object.keys(data.days)
      .filter((k) => k <= date() && getDay(k).weight)
      .sort()
      .pop();
    const latest = last ? getDay(last).weight : null;
    const p = draft || data.profile || {};
    const weight = p.weight ?? latest;
    const select = (name, title, list, value) =>
      `<label class="field">${title}<select name="${name}" required><option value="">Choose…</option>${Object.entries(
        list,
      )
        .map(([k, label]) => `<option value="${k}" ${value === k ? 'selected' : ''}>${label}</option>`)
        .join('')}</select></label>`;
    const num = (name, title, value, min, max, step = 'any') =>
      `<label class="field">${title}<input name="${name}" type="number" required min="${min}" max="${max}" step="${step}" inputmode="${step === '1' ? 'numeric' : 'decimal'}" value="${html(value)}" placeholder="${min}–${max}"></label>`;
    open(
      data.profile ? 'My profile' : 'Set up profile',
      `<form id="profileForm">
      <div class="identity"><span class="monogram">J</span><div><h3>My profile</h3><small>Stored on this device</small></div></div>
      <p>Use your measurements to estimate daily calories. You’ll review the result before applying it.</p>
      <div class="portiongrid">${num('age', 'Age (years)', p.age, 19, 100, '1')}${select('sex', 'Sex for equation', { male: 'Male', female: 'Female' }, p.sex)}</div>
      <div class="portiongrid">${num('height', 'Height (cm)', p.height, 120, 240)}${num('weight', 'Weight (kg)', weight, 35, 350)}</div>
      ${latest ? btn('latest', `Use ${latest} kg from ${label(last)}`, 'link latest') : ''}
      ${select('activity', 'Usual activity', activities, p.activity)}
      <p id="activityHelp" class="quiet"></p>
      <p class="quiet">Include work, walking and training across a typical week. Allow for days with different routines.</p>
      <label class="check"><input type="checkbox" name="log" ${draft?.log ? 'checked' : ''}>${getDay(date()).weight ? 'Replace today’s weigh-in with this weight' : 'Also log this as today’s weigh-in'}</label>
      <p class="quiet">For adults aged 19+ outside pregnancy and breastfeeding.</p>
      ${submit('Review estimate')}
      ${btn('goals', 'Enter targets manually', 'link fill')}
    </form>`,
    );
    const form = $('#profileForm');
    const showActivity = () =>
      ($('#activityHelp').textContent =
        infoActivity[form.elements.activity.value] ||
        'Choose the level that best describes your whole day.');
    form.elements.activity.onchange = showActivity;
    showActivity();
    if (latest) $('[data-act="latest"]').onclick = () => (form.elements.weight.value = latest);
    bind((o) => {
      const values = {
        age: +o.age,
        sex: o.sex,
        height: +o.height,
        weight: +o.weight,
        activity: o.activity,
      };
      if (!Energy.valid(values)) return toast('Check all profile fields.');
      profileReview(values, !!o.log, draft?.plan);
    });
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
      (Math.sign(g.pace) ||
        Math.sign(src?.adjustment ?? 0) ||
        (g.weight != null ? Math.sign(g.weight - p.weight) : 0));
    const chosenMacro =
      initial?.macro ??
      src?.macro ??
      (sameMacros ? 'split' : hasMacro ? 'keep' : g.custom ? 'none' : 'split');
    const oldWeight = initial?.goalWeight ?? g.weight ?? '';
    const automatic = initial?.weekly ?? src?.weekly ?? false;
    const speeds = initial?.speed ?? (Math.abs(g.pace) || 0.25);
    const buttons = [
      [-1, 'Lose weight'],
      [0, 'Maintain'],
      [1, 'Gain weight'],
    ];
    const useCustom = initial?.useCustom ?? !!oldPlan;
    open(
      'Your calorie plan',
      `<form id="reviewProfile">
      <div class="planchoices" role="group" aria-label="Weight goal">${buttons.map(([v, title]) => btn('direction:' + v, title, 'intent')).join('')}</div>
      <div id="goaloptions" class="portiongrid">
        <label class="field">Weekly pace<select name="speed"><option value="0.25">0.25 kg</option><option value="0.5">0.5 kg</option></select></label>
        <label class="field">Goal weight (kg)<input name="goalWeight" type="number" min="35" max="350" step="any" inputmode="decimal" placeholder="Optional" value="${html(oldWeight)}"></label>
      </div>
      <div id="suggested" class="estimate planestimate" aria-live="polite"></div>
      <label class="check weekcheck"><input type="checkbox" name="weekly" ${automatic ? 'checked' : ''}><span><b>Update weekly from weigh-ins</b><small>After 7 days, logging today’s weight can update your plan using at least 3 weigh-ins from the last week. At your goal, Joule switches to maintenance.</small></span></label>
      ${submit('Save profile & use target')}
      <details class="planextra" ${useCustom ? 'open' : ''}><summary>Macros & adjustments</summary>
        <label class="field">Macro targets<select name="macro"><option value="split">Recalculate • 25% protein, 45% carbs, 30% fat</option>${hasMacro ? '<option value="keep">Keep my current targets</option>' : ''}<option value="none">Track grams without targets</option></select></label>
        <div id="customChoice"><label class="check"><input type="checkbox" name="useCustom" ${useCustom ? 'checked' : ''}>Set my own calorie adjustment</label>
        <label class="field" id="customAmount">Daily adjustment (kcal)<input name="amount" type="number" inputmode="numeric" min="1" max="500" step="1" value="${html(initial?.amount ?? oldPlan ?? '')}" placeholder="1–500"></label></div>
      </details>
      <details class="explanation"><summary>How does this work?</summary>
      <p>Based on ${p.height} cm, ${p.weight} kg, age ${p.age} and your activity level (${activities[p.activity].toLowerCase()}). The <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html" target="_blank" rel="noopener">adult energy equation</a> estimates maintenance to the nearest 10 kcal.</p>
      <p>For a pace of 0.25 or 0.5 kg a week, Joule starts with 250 or 500 kcal a day. Automatic deficits are capped at 20% of maintenance. Your actual pace can vary. Macro targets are editable examples.</p>
      <p>Weekly updates use the seven-day average as your profile weight. Large swings or unusual readings pause recalculation. For adults aged 19+ outside pregnancy and breastfeeding.</p></details>
      ${btn('saveprofile', src?.weekly ? 'Save profile only & pause updates' : 'Save profile only', 'chip fill')}
    </form>`,
      () => profile({ ...p, log, plan: options() }),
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
      const macros =
        o.macro === 'split'
          ? Energy.split(plan.kcal)
          : o.macro === 'keep'
            ? { p: g.p, c: g.c, f: g.f }
            : { p: null, c: null, f: null };
      return {
        ...plan,
        ...macros,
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
         ${next.macro === 'split' ? `<small class="planmacros">${macroLine(next)}</small>` : next.macro === 'keep' ? '<small>Current macro targets retained</small>' : ''}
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
            const { adjustment, base, custom, macro, weekly, reached, ...values } = next;
            x.goals = { ...x.goals, ...values, custom: true };
            x.goalSource = { base, adjustment, day: date(), macro, weekly, custom };
          } else if (x.goalSource?.weekly) x.goalSource.weekly = false;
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
    const { kcal, p, c, f } = goals;
    return { kcal, p, c, f };
  }
  function offerGoal(id, entry) {
    if (!entry.complete || !entry.items.length || entry.target || !data.goals.custom || id > date())
      return '';
    return btn('assign:' + id, `Score this day against ${fmt(data.goals.kcal)} kcal`, 'chip fill');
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
          if (useGoal && !d.target) d.target = snapshot(x.goals);
        },
        scored ? 'Day scored · check Calendar' : 'Day complete · no calorie goal saved',
      );
    };
    if (!record.target && data.goals.custom && day < date()) {
      open(
        'Finish ' + label(day),
        `<p>This date has no saved goal. Did your current goal of ${fmt(data.goals.kcal)} kcal apply that day?</p>${btn('useCurrent', 'Finish with this goal', 'primary fill')}${btn('skipGoal', 'Finish without a score', 'chip fill')}`,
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
    <div class="ring">
    <svg viewBox="0 0 144 144" aria-hidden="true"><circle cx="72" cy="72" r="64" stroke="#ffffff28" stroke-width="7"/><circle cx="72" cy="72" r="64" stroke="var(--glow)" stroke-width="7" pathLength="100" stroke-linecap="round" stroke-dasharray="${custom ? pct || 0.001 : '0.0001'} 100" transform="rotate(-90 72 72)"/><circle cx="72" cy="72" r="53" stroke="#ffffff75" stroke-width="4" pathLength="120" stroke-dasharray="0.43 1.57"/></svg>
    <div>${ic('flame', custom ? 24 : 36)}${custom ? `<b>${fmt((t.kcal / g.kcal) * 100)}%</b>` : ''}</div></div>
    <div class="balanceinfo"><span>${!custom ? 'Calories logged' : left < 0 ? 'Calories over goal' : 'Calories remaining'}</span><div class="big">${fmt(custom ? Math.abs(left) : t.kcal)}<small>kcal</small></div>
    ${custom ? `<div class="statpair"><div>Eaten<strong>${fmt(t.kcal)}</strong></div><button data-act="${d.target ? 'calendar' : 'goals'}">${d.target ? 'Day goal' : 'Daily goal'} ${ic(d.target ? 'calendar-days' : 'pencil', 13)}<strong>${fmt(g.kcal)}</strong></button></div>` : d.complete && data.goals.custom ? btn('calendar', 'No saved day goal', 'herocta') : btn('profile', ic('user-round', 16) + (data.profile ? 'Review profile' : 'Set up profile'), 'herocta')}</div>
    </div>
    <div class="macros">${Object.entries(macros)
      .map(
        ([
          k,
          name,
        ]) => `<div class="macro ${k}"><div class="split"><span><i></i>${name}</span><span><b>${round(t[k])}</b>${custom && g[k] ? ' / ' + g[k] : ''} g</span></div>
    ${custom && g[k] ? `<div class="track"><i style="width:${Math.min(100, (t[k] / g[k]) * 100)}%"></i></div>` : ''}</div>`,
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
      `<div class="wrap head">${btn('diary', '<span class="logo">J</span><span class="word">Joule<small>by Jeremy</small></span>', 'brand', 'Joule by Jeremy diary')}<nav>${items.map(([id, icon, name], i) => btn(id, ic(icon) + name, id === tab ? 'on' : '', '', id === tab ? 'aria-current="page"' : '')).join('')}</nav><div class="headtools">${btn('appearance', ic('palette', 21), 'headgear', 'Appearance') + btn('settings', ic('settings', 20), 'headgear', 'Settings and backups') + btn('profile', 'J', 'monogram', 'My profile')}</div></div>`;
  }
  function render() {
    setTheme(data.theme);
    navi();
    $('#main').innerHTML =
      (blocked
        ? '<p class="warn">Storage unavailable. Enable site storage or restore a valid backup in Settings.</p>'
        : '') + { diary, trends, foods: myfoods, goals, calendar: calendarView }[tab]();
    if (tab === 'diary')
      $('#date').onchange = (e) => {
        if (e.target.value) {
          day = e.target.value;
          render();
        }
      };
    if (tab === 'foods') listSearch($('#mine'), $('#savedList'), data.saved, 'saved');
    if (tab === 'goals') goalsSetup();
  }
  function diary() {
    const d = getDay(),
      t = sum(d.items),
      g = d.target
        ? { ...data.goals, ...d.target, custom: true }
        : d.complete
          ? { ...data.goals, custom: false }
          : data.goals;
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
  ${energyCard(d, t, g)}
  ${!data.profile && !data.goals.custom && Object.keys(data.days).length === 0 ? btn('settings', ic('download', 17) + 'Already using Joule? Restore a backup', 'link restoretip') : ''}
  <div class="workspace diarygrid">
  <div class="panel meals"><div class="split sect"><h2>Meals</h2>${btn('copy', ic('copy', 16) + 'Copy meals', 'link')}</div>
  ${meals
    .map((m, i) => {
      const items = d.items.filter((f) => f.meal === i),
        n = sum(items),
        pic = items.find((f) => f.photo)?.photo;
      return `<div class="mealgroup"><div class="mealhead">${btn('meal:' + i, `${pic? `<img src="${pic}" width="55" height="55" alt="">` : `<i class="tile food${i}">${ic(['egg-fried','salad','cooking-pot','apple'][i],25)}</i>`}<div><h3>${m}</h3><span>${items.length ? fmt(n.kcal) + ' kcal · ' + round(n.p) + ' g protein' : 'No food logged'}</span></div>`, 'mealbutton')}${btn('meal:' + i, ic('plus', 21), 'plus', 'Add to ' + m)}</div>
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
  <section class="panel hydro"><div class="split"><h2>${ic('droplet', 21)}Water</h2>${btn('water', ic('pencil', 16), 'mini', 'Edit water')}</div>
    <div class="value">${fmt(d.water)} <small>${g.custom && g.water ? '/ ' + fmt(g.water) + ' ' : ''}mL</small></div>
    <div class="cups" aria-hidden="true" ${g.custom && g.water ? '' : 'hidden'}>${Array.from({ length: 10 }, (_, i) => `<i style="--w:${Math.max(0, Math.min(100, (waterPct - 10 * i) * 10))}%"></i>`).join('')}</div>
    <div class="row waterbuttons">${btn('drink:-250', ic('minus', 16), 'chip', 'Remove 250 mL', d.water ? '' : 'disabled')}${[250, 500].map((v) => btn('drink:' + v, '+ ' + v + ' mL', 'chip')).join('')}</div>
  </section>
  <section class="panel weight"><div class="split"><h2>${ic('scale', 21)}Body weight</h2>${btn('weight', ic(d.weight ? 'pencil' : 'plus', 19), 'plus', 'Log body weight')}</div><div class="value">${d.weight ?? (prev ? data.days[prev].weight : '—')} <small>kg</small></div><p class="muted">${d.weight ? 'Logged ' + label(day) : prev ? 'Last entry · ' + label(prev) : 'Add your first weigh-in'}</p></section>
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
        if (w && day === date()) note = Energy.refresh(x, date());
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
        d.items.push(...items);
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
        const m = part.match(/^(\d*\.?\d+)\s*(?:(kg|kilograms?|grams?|g|x|×)\b)?\s*(?:of\s+)?(.+)$/i);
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
            const { photo, meal, ...clean } = f;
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
      const r = { name: o.name.trim(), grams: round(wt / +o.yield), source: 'Recipe', ...sum(foods) };
      for (const k of keys) r[k] *= 100 / wt;
      r.recipe = {
        count: +o.yield,
        weight: +o.mass,
        foods: foods.map(({ name, kcal, p, c, f, grams }) => ({ name, kcal, p, c, f, grams })),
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
    open(
      'AI meal scan',
      `<div id="picwrap" hidden><img id="pic" alt="Your meal"><i id="focus"></i></div>
  <div class="snapstart">${ic('scan-line', 50)}<h3>Centre one dish in the frame</h3><p>Joule recognises 101 dishes on your device. It estimates calories using a typical serving. Check the portion before logging.</p></div>
  <div class="row snapbuttons"><label class="primary">${ic('camera')}Camera<input type="file" accept="image/*" capture="environment"></label><label class="chip">${ic('image')}Choose photo<input type="file" accept="image/*"></label></div>
  <div id="matches" role="status"></div>
  ${btn('fallback', 'Search foods instead', 'link fill')}<p class="quiet">First scan loads about 21 MB. Photos stay on this device. For a mixed plate, tap a different section to identify each dish separately.</p>`,
      add,
    );
    const seq = serial,
      img = $('#pic'),
      matches = $('#matches');
    let url,
      run = 0,
      thumb = '';
    cleanup = () => {
      if (url) URL.revokeObjectURL(url);
    };
    async function analysePhoto(region) {
      const job = ++run;
      matches.innerHTML = `<p class="row">${ic('loader-circle', 20)} Identifying your dish…</p>`;
      try {
        const ranks = await Vision.classify(img, region);
        if (seq !== serial || job !== run) return;
        const best = ranks[0].food,
          cal = fmt(sum([best]).kcal);
        matches.innerHTML =
          `<div class="calcard"><small>${ranks[0].score < 0.35 ? 'Low confidence · check the match' : 'Best match · check your portion'}</small><b>${html(best.name)} · ~${cal} kcal</b><small>Assuming ${best.grams} g · tap a match to adjust</small></div>` +
          ranks
            .map(({ food: f }, i) =>
              btn(
                'choice:' + i,
                `<span>${html(f.name)}<small>${f.grams} g</small></span><b>~${fmt(sum([f]).kcal)} kcal</b>${ic('chevron-right', 17)}`,
                'foodrow',
              ),
            )
            .join('');
        matches
          .querySelectorAll('button')
          .forEach(
            (b, i) =>
              (b.onclick = () =>
                portion({ ...ranks[i].food, source: 'Photo estimate' }, -1, photo, thumb)),
          );
      } catch {
        if (job === run)
          matches.innerHTML =
            '<p class="warn">Couldn’t load the photo model. Check your connection and try again in a recent version of Safari or Chrome, or search manually.</p>';
      }
    }
    img.onclick = (e) => {
      const r = img.getBoundingClientRect(),
        x = (e.clientX - r.x) / r.width,
        y = (e.clientY - r.y) / r.height;
      const s = Math.min(r.height, r.width) * 0.55,
        marker = $('#focus');
      marker.style.cssText = `display:block;width:${s}px;height:${s}px;left:${Math.min(Math.max(0, x * r.width - s / 2), r.width - s)}px;top:${Math.min(Math.max(0, y * r.height - s / 2), r.height - s)}px`;
      analysePhoto([x, y, 0.55]);
    };
    $$('.snapbuttons input').forEach(
      (input) =>
        (input.onchange = async () => {
          const file = input.files[0];
          if (!file) return;
          input.value = '';
          if (url) URL.revokeObjectURL(url);
          ++run;
          img.src = url = URL.createObjectURL(file);
          try {
            await img.decode();
            if (seq !== serial) return;
            $('.snapstart').hidden = true;
            $('#picwrap').hidden = false;
            $('#focus').style.display = 'none';
            const c = document.createElement('canvas');
            c.width = c.height = 110;
            const w = img.naturalWidth,
              h = img.naturalHeight,
              s = Math.min(w, h);
            c.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 110, 110);
            thumb = c.toDataURL('image/jpeg', 0.65);
            await analysePhoto();
          } catch {
            matches.textContent = 'Can’t read this image. Choose a JPEG or PNG photo.';
          }
        }),
    );
    $('[data-act=fallback]').onclick = () => {
      const photo = thumb;
      add();
      if (photo) {
        const el = $('#results');
        listSearch($('#food'), el, library, 'all', (f) => portion(f, -1, add, photo));
      }
    };
  }
  function plot(rows, k) {
    const w = k === 'weight',
      g = data.goals.custom ? data.goals[k] : null,
      vals = rows.map((v) => v[k]),
      good = vals.filter((x) => x != null);
    if (!good.length)
      return `<div class="empty">${ic(w ? 'scale' : 'chart-no-axes-column', 30)}<p>${w ? 'Add a weigh-in to start your chart.' : 'Log a meal to see your chart.'}</p>${btn(w ? 'weight' : 'add', w ? 'Log weight' : 'Log food', 'chip')}</div>`;
    const top = w ? Math.max(...good) + 0.5 : Math.max(...good, g, 1) * 1.12,
      low = w ? Math.min(...good) - 0.5 : 0;
    const x = (i) => ((i + 0.5) / period) * 480,
      y = (v) => 130 - (120 * (v - low)) / (top - low);
    const line = vals
      .map((v, i) => (v == null ? '' : x(i) + ',' + y(v)))
      .filter(Boolean)
      .join(' ');
    return `<svg class="plot" viewBox="0 0 480 140" aria-label="${w ? 'Weight' : 'Calories'} chart, daily values in history" role="img">
  ${[10, 50, 90, 130].map((h) => `<path d="M0 ${h}H480" stroke="var(--line)"/>`).join('')}
  ${w ? `<polyline points="${line}" stroke="var(--blue)" stroke-width="3" stroke-linejoin="round" fill="none"/>` : !g ? '' : `<path d="M0 ${y(g)}H480" stroke="var(--sub)" stroke-width="1.4" stroke-dasharray="6 5"/>`}
  ${vals.map((v, i) => (v == null ? '' : w ? `<circle cx="${x(i)}" cy="${y(v)}" r="4.3" fill="var(--blue)" stroke="white" stroke-width="1.5"><title>${label(rows[i].day)} · ${v} kg</title></circle>` : `<rect x="${x(i) - 125 / period}" y="${y(v)}" height="${130 - y(v)}" width="${250 / period}" rx="4" fill="${rows[i].complete ? 'var(--button)' : 'color-mix(in srgb,var(--button),var(--surface) 60%)'}"><title>${label(rows[i].day)} · ${fmt(v)} kcal</title></rect>`)).join('')}</svg>
  <div class="split quiet"><span>${label(rows[0].day)}</span><span>${w ? round(Math.min(...good)) + '–' + round(Math.max(...good)) + ' kg' : g ? 'Current goal ' + fmt(g) + ' kcal' : 'Calories logged'}</span><span>Today</span></div>`;
  }
  function trends() {
    const end = date(),
      ds = dates(end, period),
      rows = ds.map((d) => {
        const v = getDay(d);
        return {
          day: d,
          weight: v.weight,
          complete: v.complete,
          ...(v.items.length ? sum(v.items) : {}),
        };
      });
    const done = rows.filter((v) => v.complete && v.kcal != null),
      r = analyse(data, end),
      avg = (k) => (done.length ? fmt(mean(done.map((v) => v[k]))) : '—');
    const wg = weights(data, end),
      change = r.change;
    return `<div class="pagebar"><h1>Trends</h1><div class="segments">${[7, 14, 30].map((n) => btn('period:' + n, n + 'D', period === n ? 'active' : '')).join('')}</div></div>
  <div class="twocol"><section class="panel inset"><h2>Average calories</h2><div class="value">${avg('kcal')} <small>kcal</small></div><p class="quiet">${done.length} completed day${done.length === 1 ? '' : 's'} · ${avg('p')} g protein per day</p>${plot(rows, 'kcal')}<p class="quiet">Pale bars show incomplete days, excluded from averages.</p></section>
  <section class="panel inset"><h2>Weight trend</h2><div class="value">${wg.length ? round(mean(wg)) : '—'} <small>kg</small></div><p class="quiet">7-day mean ${change == null ? '' : '· ' + (change > 0 ? '+' : '') + change + ' kg vs previous week'}</p>${plot(rows, 'weight')}<p class="quiet">Chart shows individual weigh-ins.${data.goals.weight ? ' Goal ' + data.goals.weight + ' kg.' : ''}</p></section>
  <section class="panel inset"><h2>${ic('calendar-check-2')}Weekly check-in</h2>
  ${r.periods.map((p, i) => `<div class="split statrow"><b>${i ? 'Last 7 days' : 'Previous 7 days'}</b><small>${p.n} day${p.n === 1 ? '' : 's'} · ${p.weighins} weigh-in${p.weighins === 1 ? '' : 's'}</small></div>`).join('')}
  <p>${r.why || 'Your weight trend differs from your selected pace. You can review a small change to your daily goal.'}</p>
  ${r.avg != null ? `<p>Average logged intake over completed days · ${fmt(r.avg)} kcal</p>` : ''}
  ${r.delta ? btn('review', 'Review ' + (r.delta > 0 ? '+' : '') + r.delta + ' kcal', 'primary fill') : btn('goals', 'Review targets', 'chip')}
  <details><summary>How this works</summary><p>Finish each full day in Diary. Joule compares two seven-day weight averages to your chosen pace. After five complete days and three weigh-ins in each week, it may offer a 75 kcal change. It skips large swings, short logs and intakes far from your goal. You can apply the suggested change at most once a week. This rule only applies when automatic updates are off. When they’re on, Joule recalculates maintenance using your seven-day weight average and keeps your selected pace.</p></details></section>
  <section class="panel inset"><h2>Daily history</h2><div class="history">${rows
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
    <section class="goalpreview"><h2>${g.custom ? 'Daily goal' : 'Calculate your goal'}</h2>
      ${g.custom ? `<div class="value">${fmt(g.kcal)} <small>kcal</small></div>` : ''}
      ${data.goalSource ? `<p>${data.goalSource.adjustment === 0 ? 'Maintenance' : data.goalSource.adjustment < 0 ? 'Weight loss' : 'Weight gain'} · ${fmt(data.goalSource.base)} kcal maintenance${data.goalSource.adjustment !== 0 ? ' ' + (data.goalSource.adjustment < 0 ? '−' : '+') + ' ' + fmt(Math.abs(data.goalSource.adjustment)) + ' kcal' : ''}</p>` : '<p>Choose a goal and pace. Joule calculates the calories from your profile.</p>'}
      ${data.profile ? btn('plan', ic('sparkles', 18) + 'Calculate my goal', 'primary fill') : btn('profile', 'Set up profile', 'primary fill')}
      ${data.goalSource?.weekly ? `<p class="quiet">Weekly updates on · last calculation ${label(data.goalSource.day)}. Log a weigh-in today and two more in the same seven-day window. Changes take effect at most once a week.</p>` : ''}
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
  <aside><div class="panel inset"><h2>${ic('chart-spline')}Weekly reviews</h2><p>Pick your pace under Calculate my goal. Enable weekly updates to recalculate using your weight trend. You can also review progress in Trends.</p>${btn('trends', 'View trends', 'chip')}</div><div class="panel inset"><h2>Data & privacy</h2><p>Records stay in this browser. Export a backup to move your diary or protect it from storage loss.</p>${btn('settings', 'Settings & backups', 'chip')}</div></aside></div>`;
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
      `<p>7-day weight change · ${r.change} kg<br>Selected pace · ${g.pace} kg per week</p><div class="calcard"><small>Proposed daily calories</small><b>${fmt(g.kcal)} to ${fmt(g.kcal + r.delta)} kcal</b></div><p>${data.goalSource?.macro === 'split' ? 'Joule will recalculate your macro targets.' : 'Review your macros in Goals.'} Skip if fluid changes, travel or incomplete meals could explain the result.</p>${btn('apply', 'Apply change', 'primary fill') + btn('close', 'Keep current target', 'chip fill')}`,
    );
    $('[data-act=apply]').onclick = () =>
      save((d, x) => {
        x.goals.kcal += r.delta;
        if (x.goalSource?.macro === 'split') Object.assign(x.goals, Energy.split(x.goals.kcal));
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
      `<div class="settingslinks">${btn('profile', ic('user-round') + 'My profile', 'chip') + btn('appearance', ic('palette') + 'Appearance', 'chip')}</div><h3>On this device</h3><p>Your profile, meals, photos, notes and weight are stored only in this browser. Clearing site data, changing browsers or reinstalling may erase them. Save a backup regularly. Backups contain private data.</p>
  ${btn('json', ic('download') + 'Download full backup', 'primary fill')}
  ${btn('csv', ic('file-text') + 'Export daily totals (CSV)', 'chip fill')}
  <label class="chip fill upload">${ic('upload')}Restore backup<input type="file" accept="application/json,.json" id="restore"></label>
  <h3>On your iPhone</h3><p>Tap Share in Safari, then Add to Home Screen. Turn on Open as Web App. If you’re moving from another address or browser, download a full backup there and use Restore backup here before you start logging.</p>
  <details><summary>How food estimates work</summary><p>Food-101 identifies one of 101 dishes. Portion weights and nutrients are estimates. Check mixed meals, sauces, oils and labels. This personal diary does not determine allergens or medical doses.</p><p>Local food data includes estimates and adapted <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener">USDA FoodData Central</a> survey entries. Barcode data comes from Open Food Facts. See <a href="./credits.txt" target="_blank">credits</a>.</p></details>`,
    );
    $('[data-act=json]').onclick = () =>
      download('json', 'application/json', blocked && raw ? raw : JSON.stringify(data));
    $('[data-act=csv]').onclick = () =>
      download(
        'csv',
        'text/csv',
        [
          'date,kcal,protein_g,carbs_g,fat_g,water_ml,weight_kg,finished,saved_goal_kcal,score',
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
        const x = validate(JSON.parse(await file.text()));
        if (seq !== serial) return;
        open(
          'Replace this diary?',
          `<p>The selected backup contains ${Object.keys(x.days).length} days and ${x.saved.length} saved foods. Restoring replaces all entries on this device.</p>${btn('confirmimport', 'Replace diary', 'primary fill') + btn('close', 'Cancel', 'chip fill')}`,
        );
        $('[data-act=confirmimport]').onclick = () =>
          save(
            (d, next) =>
              Object.assign(next, {
                v: 1,
                days: x.days,
                goals: x.goals,
                saved: x.saved,
                lastReview: x.lastReview,
                profile: x.profile ?? null,
                goalSource: x.goalSource ?? null,
                theme: x.theme ?? null,
              }),
            'Backup restored',
            true,
            true,
          );
      } catch {
        alert('Could not read a valid Joule or Tide backup. No entries changed.');
      }
    };
  }
  const actions = {
    profile: () => profile(),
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
          x.days[id].target = snapshot(x.goals);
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
    }
  });
  window.addEventListener('storage', (e) => {
    if (e.key === storage && !sheet.open) location.reload();
  });
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:')
    navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
