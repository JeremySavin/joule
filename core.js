/* Diary calculations. Dates are local calendar dates, not UTC timestamps. */
(() => {
  'use strict';
  const keys = ['kcal', 'p', 'c', 'f'];
  const date = (d = new Date()) =>
    [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  const offset = (s, n) => {
    const d = new Date(s + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return date(d);
  };
  const dates = (s, n) => Array.from({ length: n }, (_, i) => offset(s, 1 + i - n));
  const zero = () => ({ kcal: 0, p: 0, c: 0, f: 0 });
  const sum = (entries) =>
    entries.reduce((t, f) => {
      for (const k of keys) t[k] += (f[k] * f.grams) / 100;
      return t;
    }, zero());
  const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const round = (x) => Math.round(x * 10) / 10;
  const weights = (data, s, n = 7) =>
    dates(s, n)
      .map((d) => data.days[d]?.weight)
      .filter((w) => w > 0);
  const daily = () => ({ items: [], water: 0, weight: null, note: '', complete: false });
  function fresh() {
    return {
      v: 1,
      goals: {
        kcal: null,
        p: null,
        c: null,
        f: null,
        water: null,
        weight: null,
        pace: 0,
        custom: false,
      },
      days: {},
      saved: [],
      lastReview: null,
    };
  }
  function analyse(data, end) {
    const periods = [offset(end, -7), end].map((d) => {
      const days = dates(d, 7)
        .map((t) => data.days[t])
        .filter((v) => v?.complete && v.items.length);
      const w = weights(data, d);
      return {
        n: days.length,
        kg: mean(w),
        weighins: w.length,
        energy: mean(days.map((v) => sum(v.items).kcal)),
      };
    });
    const [a, b] = periods;
    const change = a.kg && b.kg ? Math.round((b.kg - a.kg) * 100) / 100 : null;
    const ready = periods.every((w) => w.n >= 5 && w.weighins >= 3);
    const g = data.goals,
      avg = ready ? Math.round((a.energy * a.n + b.energy * b.n) / (a.n + b.n)) : null;
    const recent = data.lastReview && offset(data.lastReview, 7) > end;
    const plan = data.goalSource;
    const currentKg = b.kg == null ? null : round(b.kg);
    const reached =
      g.weight != null &&
      currentKg != null &&
      ((g.pace < 0 && currentKg <= g.weight) || (g.pace > 0 && currentKg >= g.weight));
    // A bounded, optional adjustment to the user's own adult goal. Never infer
    // expenditure from a single weigh-in or translate kg directly into calories.
    let delta = 0,
      why = '';
    if (!g.custom) why = 'Choose your own daily targets first.';
    else if (plan?.weekly) why = 'Your weekly plan handles calorie adjustments.';
    else if (plan && plan.day > offset(end, -13))
      why = 'Allow 14 days on this plan. First review on ' + offset(plan.day, 13) + '.';
    else if (recent) why = 'Next review on ' + offset(data.lastReview, 7) + '.';
    else if (!ready) why = 'Each week needs five completed food diaries and three weigh-ins.';
    else if (reached) why = 'You have reached your goal weight. Review your pace in Goals.';
    else if (Math.abs(change) > 0.9)
      why =
        'Large weight swings can reflect fluid changes. Review the next week before changing targets.';
    else if (Math.abs(avg - g.kcal) > g.kcal * 0.1)
      why =
        'Your average intake differs from your target by more than 10%. Review your log before changing your goal.';
    else if (Math.abs(change - g.pace) < 0.15)
      why = 'Your weekly trend is close to the pace you selected.';
    else if (g.kcal < 1600 || g.kcal > 4500) why = 'Use your own plan to review this target.';
    else delta = change > g.pace ? -75 : 75;
    // Use the recent mean rather than the weight entered at profile setup.
    if (delta < 0 && data.profile && round(b.kg / (data.profile.height / 100) ** 2) <= 18.5) {
      delta = 0;
      why = 'Your recent weight is near or below a BMI of 18.5. Review your goal with a dietitian.';
    }
    if (delta && (g.kcal + delta < 1600 || g.kcal + delta > 4500)) {
      delta = 0;
      why = 'Review this target manually.';
    }
    return { periods, change, avg, ready, why, delta };
  }
  function normal(s) {
    return s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }
  function search(rows, q, limit = 40) {
    const query = normal(q);
    if (!query) return rows.slice(0, limit);
    const words = query.split(/\s+/);
    return rows
      .map((f, i) => {
        const name = normal(f.name),
          hay = name + ' ' + normal(f.tags || '');
        if (!words.every((t) => hay.includes(t))) return null;
        return {
          f,
          rank:
            (name === query
              ? 0
              : name.startsWith(query)
                ? 1
                : name.includes(query)
                  ? 2
                  : words.every((t) => name.includes(t))
                    ? 3
                    : 4) *
              1e5 +
            i,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.rank - b.rank)
      .slice(0, limit)
      .map((v) => v.f);
  }
  const num = (x, max, min = 0) => Number.isFinite(x) && x >= min && x <= max;
  const validDate = (d) =>
    typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && offset(d, 0) === d;
  function validate(x) {
    const fail = () => {
      throw Error('Invalid Tide backup. Your current diary is unchanged.');
    };
    const str = (s, len) => typeof s === 'string' && s.length <= len;
    function food(f) {
      if (
        !f ||
        !str(f.name, 300) ||
        !f.name.trim() ||
        !num(f.grams, 50000, 0.01) ||
        !keys.every((k) => num(f[k], 1e6))
      )
        fail();
      if (f.recipe != null) {
        const r = f.recipe;
        if (
          !Array.isArray(r.foods) ||
          r.foods.length === 0 ||
          !num(r.count, 200, 1) ||
          !num(r.weight, 50000)
        )
          fail();
        r.foods.forEach((v) => {
          if (v?.recipe != null) fail();
          food(v);
        });
      }
      if (f.tags != null && !str(f.tags, 1000)) fail();
      if (f.fibre != null && !num(f.fibre, 100)) fail();
      if (f.source != null && !str(f.source, 400)) fail();
      if (
        f.photo != null &&
        (!str(f.photo, 100000) || !/^data:image\/jpeg;base64,[a-zA-Z0-9+\/=]+$/.test(f.photo))
      )
        fail();
    }
    if (
      x?.v !== 1 ||
      !x.goals ||
      typeof x.days !== 'object' ||
      !x.days ||
      Array.isArray(x.days) ||
      !Array.isArray(x.saved)
    )
      fail();
    if (globalThis.Coach && !Coach.valid(x)) fail();
    const g = x.goals;
    if (
      !((!g.custom && g.kcal === null) || num(g.kcal, 20000, 1)) ||
      !['p', 'c', 'f', 'water'].every((k) => g[k] === null || num(g[k], 20000, 1)) ||
      !(g.weight === null || num(g.weight, 700, 1)) ||
      ![0, -0.25, 0.25, -0.5, 0.5].includes(g.pace) ||
      typeof g.custom !== 'boolean'
    )
      fail();
    if (x.lastReview !== null && !validDate(x.lastReview)) fail();
    if (x.profile != null) {
      const { training, activityAuto } = x.profile;
      if (
        !globalThis.Energy?.valid(x.profile) ||
        (training != null && !globalThis.Training?.valid(training)) ||
        (activityAuto !== undefined && typeof activityAuto !== 'boolean')
      )
        fail();
    }
    if (x.theme != null && !globalThis.Palette?.valid(x.theme)) fail();
    if (x.goalSource != null) {
      const { base, adjustment, day, weekly, macro, custom, adaptive, start, tuning, last } =
        x.goalSource;
      if (
        !num(base, 20000, 1) ||
        !num(adjustment, 500, -500) ||
        !validDate(day) ||
        (weekly !== undefined && typeof weekly !== 'boolean') ||
        (macro !== undefined && !['personal', 'split', 'keep', 'none'].includes(macro)) ||
        (macro === 'personal' && (!x.profile?.training || (weekly && !adaptive))) ||
        (custom != null && (!Number.isInteger(custom) || !num(custom, 500, 1))) ||
        (weekly && (!x.profile || !g.custom || macro === undefined)) ||
        (adaptive !== undefined && typeof adaptive !== 'boolean') ||
        (start !== undefined && (!validDate(start) || start > day)) ||
        (tuning !== undefined && (!Number.isInteger(tuning) || Math.abs(tuning) > 200)) ||
        (adaptive && (!weekly || !start || tuning === undefined || g.kcal !== base + adjustment))
      )
        fail();
      // A paused plan can retain its last review, including a maintenance switch
      // based on a week of weigh-ins before a food or weight trend was available.
      if (
        last != null &&
        (!validDate(last.day) ||
          last.day > day ||
          (start && last.day < start) ||
          !num(last.from, 6000, 1200) ||
          !num(last.to, 6000, 1200) ||
          !num(last.weight, 350, 35) ||
          !(last.avg === null || num(last.avg, 20000, 1)) ||
          !(last.change === null || num(last.change, 157.5, -157.5)))
      )
        fail();
    }
    if (!g.custom) Object.assign(g, { kcal: null, p: null, c: null, f: null, water: null });
    x.saved.forEach(food);
    for (const [d, v] of Object.entries(x.days)) {
      if (
        !validDate(d) ||
        !v ||
        !Array.isArray(v.items) ||
        !num(v.water, 100000) ||
        !str(v.note, 1000) ||
        !(v.weight === null || num(v.weight, 700, 1)) ||
        typeof v.complete !== 'boolean'
      )
        fail();
      if (
        v.target != null &&
        (!num(v.target.kcal, 20000, 1) ||
          (v.target.fibre != null && !num(v.target.fibre, 100, 1)) ||
          (v.target.water != null && !num(v.target.water, 20000, 1)) ||
          (v.target.training != null && typeof v.target.training !== 'boolean') ||
          !['p', 'c', 'f'].every((k) => v.target[k] == null || num(v.target[k], 20000, 1)))
      )
        fail();
      v.items.forEach((f) => {
        food(f);
        if (![0, 1, 2, 3].includes(f.meal)) fail();
      });
    }
    return x;
  }
  globalThis.Tide = {
    date,
    offset,
    dates,
    keys,
    zero,
    sum,
    mean,
    round,
    weights,
    daily,
    fresh,
    analyse,
    normal,
    search,
    validate,
  };
})();
