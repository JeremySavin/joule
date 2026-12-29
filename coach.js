// Local targets, reports and a nearest-neighbour meal recommender. No prompts or diary data leave this browser.
(() => {
  'use strict';
  const { sum, round, mean, offset, dates, weights, date } = Tide;
  const sections = ['coach', 'week', 'score', 'water', 'weight', 'activity', 'wins'];
  const defaults = ['coach', 'week', 'water', 'weight', 'activity'];
  const savedLayout = (x) => x.layout?.order || defaults;
  const isDay = (id) =>
    typeof id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(id) && offset(id, 0) === id;
  function valid(x) {
    const l = x.layout;
    return (
      (l == null ||
        (typeof l === 'object' &&
          Array.isArray(l.order) &&
          l.order.length === new Set(l.order).size &&
          l.order.every((v) => sections.includes(v)) &&
          typeof l.name === 'string' &&
          l.name.length <= 40 &&
          typeof l.motion === 'boolean')) &&
      (x.routineDays == null ||
        (Array.isArray(x.routineDays) &&
          x.routineDays.length <= 6 &&
          new Set(x.routineDays).size === x.routineDays.length &&
          x.routineDays.every((a) => Number.isInteger(a) && a >= 0 && a <= 6))) &&
      (x.fibreGoal == null ||
        (Number.isFinite(x.fibreGoal) && x.fibreGoal >= 1 && x.fibreGoal <= 100)) &&
      (x.photoMemory == null || typeof x.photoMemory === 'boolean') &&
      (x.health == null || !!globalThis.Health5?.valid(x.health))
    );
  }
  function target(x, id, ignoreSaved = false) {
    const g = x.goals,
      r = x.routineDays || [],
      n = r.length;
    const fibre =
      x.fibreGoal ?? (x.profile?.sex === 'male' ? 30 : x.profile?.sex === 'female' ? 25 : null);
    const weekday = (new Date(id + 'T12:00:00').getDay() + 6) % 7;
    const training = n ? r.includes(weekday) : null;
    const d = x.days[id];
    if (!ignoreSaved && d?.target)
      return {
        ...g,
        p: null,
        c: null,
        f: null,
        water: null,
        fibre: null,
        training: null,
        ...d.target,
        custom: true,
      };
    if (!ignoreSaved && d?.complete)
      return { custom: false, training: null, water: null, fibre: null };
    const base = { ...g, fibre, training, shift: 0 };
    if (!n || n >= 7 || !g.custom || !g.c || !g.kcal) return base;
    // Each training day receives one share for every rest day. Rest days each give n shares.
    const maintenance = x.goalSource?.base;
    let floor = Math.max(1600, g.c ? g.kcal - 4 * Math.max(0, g.c - 130) : 0);
    let ceiling = 6000;
    if (maintenance) {
      floor = Math.max(floor, maintenance - 500, maintenance * 0.8, g.pace > 0 ? maintenance : 0);
      ceiling = Math.min(ceiling, maintenance + 500, g.pace < 0 ? maintenance : 6000);
    }
    if (x.goalSource?.macro === 'personal') {
      if (g.p) floor = Math.max(floor, (4 * g.p) / 0.35);
      if (g.f) {
        floor = Math.max(floor, (9 * g.f) / 0.35);
        ceiling = Math.min(ceiling, (9 * g.f) / 0.2);
      }
    }
    const unit = Math.max(
      0,
      Math.floor(Math.min(5, (g.kcal - floor) / (4 * n), (ceiling - g.kcal) / (4 * (7 - n)))),
    );
    const carbs = unit * (training ? 7 - n : -n);
    return { ...base, kcal: g.kcal + 4 * carbs, c: g.c + carbs, shift: 4 * carbs };
  }
  function metrics(x, id) {
    const d = x.days[id] || Tide.daily(),
      t = sum(d.items),
      g = target(x, id),
      fi = Fibre.info(d.items);
    const ratio = (v, t) => (t ? Math.min(100, Math.max(0, Math.round((v * 100) / t))) : null);
    const results = [
      ['Calories', t.kcal, g.custom ? g.kcal : null, 'kcal'],
      ['Protein', t.p, g.custom ? g.p : null, 'g'],
      ['Fibre', fi.grams, g.fibre, 'g'],
      ['Water', d.water, g.custom ? g.water : null, 'mL'],
    ];
    return results.map(([title, value, goal, unit], i) => {
      const missing = i === 2 ? fi.unknown : 0;
      let score = ratio(value, goal);
      if (!i && goal)
        score = d.items.length
          ? Math.round(Math.max(0, 100 - (Math.abs(Math.round(value) - goal) / goal) * 100))
          : null;
      if (missing) score = null;
      return { title, value: round(value), goal, unit, score, missing };
    });
  }
  function badges(x, end = date()) {
    const done = Object.keys(x.days)
      .filter((d) => isDay(d) && d <= end && x.days[d].complete && x.days[d].items.length)
      .sort();
    let best = 0,
      run = 0,
      prev = '';
    for (const d of done) {
      run = prev && offset(prev, 1) === d ? run + 1 : 1;
      best = Math.max(run, best);
      prev = d;
    }
    const streak = prev === end || prev === offset(end, -1) ? run : 0;
    const days = done.length;
    return {
      best,
      streak,
      days,
      items: [
        ['First finish', 'Finish your first diary day', days, 1, 'star'],
        ['On a roll', 'Three days in a row', best, 3, 'flame'],
        ['Full week', 'Seven days in a row', best, 7, 'trophy'],
        ['Regular', 'Finish 30 days', days, 30, 'calendar-check-2'],
        ['Century', 'Finish 100 days', days, 100, 'badge-check'],
        ['Recipe box', 'Save three foods or recipes', x.saved.length, 3, 'chef-hat'],
      ],
    };
  }
  function forecast(x, end = date()) {
    const weeks = [-14, -7, 0].map((n) => weights(x, offset(end, n), 7));
    const fail = (reason) => ({ reason });
    const goal = x.goals.weight;
    if (!goal) return fail('Add a goal weight under Goals to see a projection.');
    if (weeks.some((a) => a.length < 3))
      return fail('Log three weights in each of the last three weeks to see a projection.');
    const [a, b, c] = weeks.map(mean),
      delta = (c - a) / 2;
    if (
      Math.abs(goal - c) < 0.1 ||
      (x.goals.pace < 0 && c <= goal) ||
      (x.goals.pace > 0 && c >= goal)
    )
      return fail('Your latest weekly average has reached your goal. Review your plan.');
    if (x.profile?.height && goal < c && goal * 10000 <= 18.5 * x.profile.height ** 2)
      return fail('Review your goal with a dietitian before projecting weight loss.');
    if (
      Math.max(Math.abs(a - b), Math.abs(b - c)) > 0.900001 ||
      Math.abs(delta) < 0.1 ||
      Math.abs(delta) > 0.9 ||
      Math.abs(a - 2 * b + c) > 0.75 ||
      weeks.some((a) => Math.max(...a) - Math.min(...a) > 2) ||
      Math.sign(goal - c) !== Math.sign(delta)
    )
      return fail('There isn’t a steady trend towards your goal yet.');
    const duration = (goal - c) / delta;
    if (duration > 52) return fail('Your goal is too far ahead for a useful short-term estimate.');
    return {
      eta: offset(end, Math.ceil(duration * 7)),
      delta: round(delta),
      weeks: Math.ceil(duration),
      current: round(c),
    };
  }
  function report(x, end) {
    const ids = dates(end, 7);
    const full = ids.filter((id) => x.days[id]?.complete && x.days[id].items.length);
    const totals = full.map((id) => sum(x.days[id].items));
    const perDay = full.map((id) => metrics(x, id));
    const averages = Array.from({ length: 4 }, (_, i) => {
      const all = perDay.map((r) => r[i]).filter((r) => r.score != null);
      return {
        n: all.length,
        score: all.length ? Math.round(mean(all.map((r) => r.score))) : null,
      };
    });
    const w = weights(x, end),
      before = weights(x, offset(end, -7));
    const delta = w.length >= 3 && before.length >= 3 ? round(mean(w) - mean(before)) : null;
    const advice =
      full.length < 4
        ? 'Finish full days to make this comparison more useful.'
        : averages[1].n >= 3 && averages[1].score < 85
          ? 'Try a protein source with a meal you already enjoy.'
          : averages[2].n >= 3 && averages[2].score < 85
            ? 'Try adding fruit, beans or vegetables to a regular meal.'
            : averages[3].n >= 3 && averages[3].score < 75
              ? 'Check that you logged drinks throughout the day.'
              : averages[0].n >= 3 && averages[0].score < 85
                ? 'Check serving sizes and regular extras before changing your target.'
                : 'Keep recording your usual meals. Compare the next full week before changing anything.';
    return {
      ids,
      n: full.length,
      kcal: totals.length ? Math.round(mean(totals.map((t) => t.kcal))) : null,
      p: totals.length ? round(mean(totals.map((t) => t.p))) : null,
      averages,
      delta,
      advice,
    };
  }

  // Portion templates are candidates, never logged without a review.
  const choices = [
    [
      'Salmon rice bowl',
      '🍣',
      'Salmon, grilled',
      135,
      'White rice, cooked',
      155,
      'Edamame, cooked',
      65,
      'Cucumber, raw',
      80,
    ],
    [
      'Chicken & rice bowl',
      '🍚',
      'Chicken breast, cooked',
      145,
      'Brown rice, cooked',
      160,
      'Broccoli, steamed',
      110,
      'Avocado',
      40,
    ],
    [
      'Steak & sweet potato',
      '🍠',
      'Beef steak, grilled',
      130,
      'Sweet potato, baked plain',
      180,
      'Green beans, steamed',
      100,
    ],
    [
      'Tuna & bean salad',
      '🥗',
      'Tuna in springwater, drained',
      110,
      'Kidney beans, drained',
      100,
      'Tomato, raw',
      100,
      'Avocado',
      50,
    ],
    [
      'Tofu quinoa bowl',
      '🥬',
      'Tofu, firm',
      150,
      'Quinoa, cooked',
      140,
      'Edamame, cooked',
      80,
      'Baby spinach, raw',
      50,
    ],
    [
      'Eggs on avo toast',
      '🍳',
      'Wholemeal bread',
      70,
      'Avocado',
      50,
      'Egg, boiled',
      100,
      'Tomato, raw',
      60,
    ],
    [
      'Chickpea & feta bowl',
      '🥙',
      'Chickpeas, canned and drained',
      140,
      'Feta',
      40,
      'Cucumber, raw',
      100,
      'Tomato, raw',
      65,
      'Baby spinach, raw',
      40,
    ],
    [
      'Berry yoghurt bowl',
      '🫐',
      'Greek yoghurt, high protein',
      200,
      'Raspberries',
      75,
      'Chia seeds',
      10,
      'Almonds',
      15,
    ],
    ['Yoghurt & berries', '🍓', 'Greek yoghurt, high protein', 150, 'Strawberries', 80],
    ['Banana & peanut butter', '🍌', 'Banana', 110, 'Peanut butter', 15],
    [
      'Cottage cheese on toast',
      '🍞',
      'Cottage cheese',
      100,
      'Wholemeal bread',
      35,
      'Cucumber, raw',
      35,
    ],
    ['Apple & almonds', '🍎', 'Apple', 120, 'Almonds', 14],
    ['Edamame pot', '🫛', 'Edamame, cooked', 110],
    ['Strawberries', '🍓', 'Strawberries', 150],
    [
      'Grilled chicken salad',
      '🥗',
      'Chicken breast, cooked',
      115,
      'Cucumber, raw',
      90,
      'Tomato, raw',
      90,
      'Baby spinach, raw',
      40,
    ],
    ['Egg & spinach plate', '🍳', 'Egg, boiled', 100, 'Baby spinach, raw', 70, 'Tomato, raw', 70],
  ];
  const safeNames = new Set(
    [
      ...FOODS,
      ...DISHES,
      ...USDA.filter((f) => {
        const id = Number(f.tags.split(' ')[2]);
        return id < 2710616 || id > 2710705;
      }),
    ]
      .filter(
        (f) =>
          !/(wine|whisky|whiskey|vodka|brandy|liqueur|beer|cider|tequila|cocktail|alcohol)/i.test(
            f.name,
          ),
      )
      .map((f) => f.name),
  );
  function suggest(x, id, slot, veg = false) {
    const g = target(x, id),
      d = x.days[id] || Tide.daily(),
      t = sum(d.items);
    if (!g.custom || d.complete || g.kcal - t.kcal < 30) return [];
    const left = g.kcal - t.kcal,
      budget = Math.min(left, slot === 3 ? 310 : Math.max(350, g.kcal * 0.34));
    const desired = {
      kcal: budget,
      p: g.p ? Math.min(Math.max(g.p - t.p, 0), budget * 0.095) : null,
      c: g.c ? Math.min(Math.max(g.c - t.c, 0), budget * 0.17) : null,
      f: g.f ? Math.min(Math.max(g.f - t.f, 0), budget * 0.045) : null,
    };
    const options = [];
    for (const [title, icon, ...a] of choices) {
      const foods = [];
      for (let i = 0; i < a.length; i += 2) {
        const f = FOODS.find((f) => f.name === a[i]);
        if (f) foods.push({ ...f, grams: a[i + 1] });
      }
      if (foods.length !== a.length / 2) continue;
      if (veg && foods.some((f) => /Salmon|Chicken|Beef|Tuna/.test(f.name))) continue;
      options.push({ title, icon, foods });
    }
    // Find previously confirmed meals nearest to today's remaining energy and macros.
    // The day and meal slot are used only as a tie-breaker; old photos are never copied.
    const seen = new Set();
    if (!veg) {
      for (const prior of Object.keys(x.days)
        .filter((k) => k < id && k >= offset(id, -60))
        .sort()
        .reverse()) {
        const entry = x.days[prior];
        if (!entry.complete) continue;
        for (let m = 0; m < 4; m++) {
          const foods = entry.items
            .filter((f) => f.meal === m)
            .map(({ photo, meal, recipe, ...food }) => food);
          if (!foods.length || foods.length > 8 || foods.some((f) => !safeNames.has(f.name)))
            continue;
          const key = foods
            .map((f) => f.name)
            .sort()
            .join('|');
          if (seen.has(key)) continue;
          seen.add(key);
          options.push({
            foods,
            title: foods[0].name + (foods.length > 1 ? ' + ' + (foods.length - 1) : ''),
            icon: '↻',
            prior,
            match: m === slot,
          });
        }
      }
    }
    const results = [];
    for (const o of options) {
      const tot = sum(o.foods);
      if (tot.kcal < 25) continue;
      let best;
      for (const scale of o.prior ? [1] : [0.5, 0.75, 1, 1.25, 1.5]) {
        const foods = o.foods.map((f) => ({ ...f, grams: round(scale * f.grams) })),
          v = sum(foods);
        if (v.kcal > left || v.kcal > budget * 1.35 || foods.some((f) => f.grams < 0.1)) continue;
        const distance = Object.keys(desired).reduce(
          (n, k) =>
            desired[k] == null
              ? n
              : n +
                { kcal: 3, p: 2, c: 0.55, f: 0.6 }[k] *
                  ((v[k] - desired[k]) /
                    Math.max(1, budget / { kcal: 1, p: 10, c: 6, f: 20 }[k])) **
                    2,
          0,
        );
        const cost =
          distance + Math.abs(1 - scale) * 0.12 - (o.prior ? (o.match ? 0.16 : 0.06) : 0);
        if (!best || cost < best.cost) best = { ...o, foods, v, cost };
      }
      if (best) results.push(best);
    }
    return results.sort((a, b) => a.cost - b.cost).slice(0, 5);
  }
  function message(x, id) {
    const d = x.days[id] || Tide.daily(),
      g = target(x, id),
      t = sum(d.items);
    const left = Math.round((g.kcal || 0) - t.kcal);
    if (d.complete)
      return ['Day complete', 'Your diary is saved. See how your week is shaping up.'];
    if (!g.custom)
      return [
        'Start with your goals',
        'Add your profile and training to personalise your daily plan.',
      ];
    if (!d.items.length)
      return [
        g.training ? 'Training day' : 'Ready for your first meal?',
        g.training && g.shift
          ? 'Your plan moves ' + g.shift / 4 + ' g of carbs here from rest days.'
          : 'Log a meal or pick a suggestion based on your targets.',
      ];
    if (left <= 0)
      return [
        'You’ve reached your energy target',
        'Keep logging as usual. One day is only one part of your weekly trend.',
      ];
    const p = g.p ? Math.round(g.p - t.p) : null;
    const text = p > 0 ? ' · ' + p + ' g protein left' : g.p ? ' · protein target met' : '';
    const fi = Fibre.info(d.items);
    const prompt =
      p > 0 && p * 4 > left
        ? 'The remaining protein won’t fit that estimate. Treat both targets as guides.'
        : g.fibre && !fi.unknown && fi.grams < g.fibre && p <= 0
          ? 'A meal with beans, fruit or vegetables could add fibre.'
          : 'Explore portions that fit the rest of your day.';
    return [left.toLocaleString('en-AU') + ' kcal left' + text, prompt];
  }
  globalThis.Coach = Object.freeze({
    target,
    sections,
    defaults,
    savedLayout,
    valid,
    metrics,
    badges,
    forecast,
    report,
    suggest,
    message,
  });
})();
