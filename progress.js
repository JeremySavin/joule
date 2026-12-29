// Opt-in plan reviews. Calendar windows use the same local dates as the diary.
// This is a conservative feedback rule, not a measurement of energy expenditure.
(() => {
  'use strict';
  const between = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
  const dateOK = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Tide.offset(s, 0) === s;
  const tenth = (v) => Math.round(Number(v.toFixed(8)) * 10) / 10;

  function review(data, today) {
    const source = data?.goalSource,
      goals = data?.goals;
    const weeks = [];
    const result = { ready: false, reason: '', weeks, avg: null, change: null, delta: 0, weight: null };
    const skip = (reason) => ({ result: { ...result, reason } });
    if (!dateOK(today)) return skip('Check the review date.');
    const start = dateOK(source?.start) ? source.start : null;
    const logged = [],
      targets = [];
    let inconsistent = false;
    const ranges = [];
    for (const ago of [14, 7, 0]) {
      const energy = [],
        readings = [],
        goalsAtLog = [];
      for (const day of Tide.dates(Tide.offset(today, -ago), 7)) {
        if (start && day < start) continue;
        const entry = data?.days?.[day];
        if (!entry) continue;
        if (entry.weight != null) readings.push(entry.weight);
        if (entry.complete !== true || !entry.items?.length) continue;
        const kcal = Tide.sum(entry.items).kcal;
        const target = entry.target?.kcal ?? goals?.kcal;
        if (!between(kcal, 1, 20000) || !between(target, 1, 20000)) {
          inconsistent = true;
          continue;
        }
        if (!between(kcal / target, 0.5, 1.5)) inconsistent = true;
        energy.push(kcal);
        goalsAtLog.push(target);
        logged.push(kcal);
        targets.push(target);
      }
      const validWeights = readings.every((v) => between(v, 35, 350));
      const kg = validWeights ? Tide.mean(readings) : null;
      const spread = readings.length ? Math.max(...readings) - Math.min(...readings) : 0;
      ranges.push(!validWeights || spread > 2.0000001);
      const mean = Tide.mean(energy);
      if (energy.length && Math.abs(mean / Tide.mean(goalsAtLog) - 1) > 0.1250001) inconsistent = true;
      weeks.push({ n: energy.length, weighins: readings.length, kg, energy: mean });
    }
    const [first, middle, last] = weeks;
    result.avg = logged.length ? Math.round(Tide.mean(logged)) : null;
    result.weight = last.kg == null ? null : tenth(last.kg);
    if (first.kg != null && last.kg != null) result.change = Math.round((last.kg - first.kg) * 50) / 100;

    if (source?.adaptive !== true || source.weekly !== true) return skip('Adaptive reviews are off.');
    if (
      !goals?.custom ||
      !Energy.valid(data.profile) ||
      !start ||
      !dateOK(source.day) ||
      source.day < start ||
      !['personal', 'split', 'keep', 'none'].includes(source.macro) ||
      (source.macro === 'personal' && !globalThis.Training?.valid(data.profile.training)) ||
      !Number.isInteger(source.tuning) ||
      Math.abs(source.tuning) > 200 ||
      !between(goals.kcal, 1200, 6000) ||
      goals.kcal !== source.base + source.adjustment
    )
      return skip('Review your profile and save a new plan.');
    if (today < Tide.offset(source.day, 7)) return skip('Allow seven days between reviews.');
    if (last.weighins < 3) return skip('Log at least three weights in the latest seven days.');
    const weight = result.weight;
    const elapsedWeeks =
      today >= Tide.offset(source.day, 21) ? 3 : today >= Tide.offset(source.day, 14) ? 2 : 1;
    if (
      ranges[2] ||
      weight == null ||
      Math.abs(weight - data.profile.weight) > 0.9 * elapsedWeeks + 1e-7
    )
      return skip('Recent weights changed sharply. Check your entries and allow more time.');

    const profile = { ...data.profile, weight };
    const plan = Energy.plan(profile, goals.pace, goals.weight, source.custom);
    if (plan.error) return skip(plan.error);
    function accept(kcal, reason) {
      const delta = kcal - goals.kcal;
      return { result: { ...result, reason, ready: true, delta }, plan, profile };
    }
    // Ending a cut or gain at goal is a switch to maintenance, not another
    // gradual adjustment. It needs a stable week of weights, not 21 food logs.
    if (plan.reached) return accept(plan.base, 'Goal weight reached. Switch to maintenance.');
    if (today < Tide.offset(start, 20)) return skip('Allow 21 calendar days on this plan.');
    if (weeks.some((w) => w.n < 5 || w.weighins < 3))
      return skip('Each week needs five completed food diaries and three weigh-ins.');
    if (ranges.some(Boolean))
      return skip('Check the spread of your weigh-ins before adjusting calories.');

    const prior = middle.kg - first.kg,
      recent = last.kg - middle.kg;
    const unstable =
      Math.max(Math.abs(prior), Math.abs(recent)) > 0.9000001 || Math.abs(prior - recent) > 0.7500001;
    if (unstable) return skip('Weekly weight trends are too variable for an adjustment.');
    const expected = Tide.mean(targets);
    const intakeGap = Tide.mean(logged) - expected;
    if (
      inconsistent ||
      Math.abs(intakeGap) > expected * 0.1 ||
      Math.abs(result.avg - goals.kcal) > goals.kcal * 0.1
    )
      return skip('Review incomplete or unusual portions and log closer to your goal before adjusting.');

    // If eating above goal already explains slow loss (or below goal explains
    // slow gain), correct for that gap before considering any further change.
    const error = goals.pace - result.change;
    const direction = Math.abs(error) < 0.15 ? 0 : Math.sign(error);
    const allowance = Math.max(0, 75 + Math.min(0, Math.round(direction * intakeGap)));
    const requested = goals.kcal + direction * allowance;
    const min = Math.max(
      1600,
      plan.base - Math.min(500, Math.floor(plan.base * 0.2)),
      plan.kcal - 200,
      goals.kcal - 75,
      goals.pace > 0 ? plan.base : 0,
    );
    const max = Math.min(
      6000,
      plan.base + 500,
      plan.kcal + 200,
      goals.kcal + 75,
      goals.pace < 0 ? plan.base : Infinity,
    );
    if (min > max || goals.kcal < 1600)
      return skip('The current plan needs a manual review before changing calories.');
    const kcal = Math.min(max, Math.max(min, requested));
    if ((kcal - goals.kcal) * direction < 0 || (!direction && kcal !== goals.kcal))
      return skip('Review your profile and targets before another adjustment.');
    if (kcal < goals.kcal && tenth(weight / (profile.height / 100) ** 2) <= 18.5)
      return skip('Review your weight goal with a dietitian before reducing calories.');
    return accept(
      kcal,
      kcal === goals.kcal
        ? 'Keep your current calorie target.'
        : 'Your three-week trend and logged intake support a small adjustment.',
    );
  }

  function check(data, today) {
    return review(data, today).result;
  }

  function apply(data, today) {
    const source = data?.goalSource;
    if (source?.weekly !== true || source.adaptive !== true) return '';
    const { result, profile, plan } = review(data, today);
    if (!result.ready) return '';
    const { weight, change, avg, delta } = result;
    const from = data.goals.kcal,
      to = from + delta;
    const goals = { ...data.goals, kcal: to, pace: plan.pace };
    if (source.macro === 'personal') {
      const values = globalThis.Training?.macros(profile, to, plan.pace);
      if (!values || !['p', 'c', 'f'].every((k) => between(values[k], 1, 20000))) return '';
      const { p, c, f } = values;
      Object.assign(goals, { p, c, f });
    } else if (source.macro === 'split') Object.assign(goals, Energy.split(to));
    else if (source.macro === 'none') Object.assign(goals, { p: null, c: null, f: null });

    const next = {
      ...source,
      day: today,
      base: plan.base,
      adjustment: to - plan.base,
      tuning: to - plan.kcal,
      last: { day: today, from, to, avg, change, weight },
    };
    if (plan.reached) Object.assign(next, { weekly: false, adaptive: false, custom: null });
    // Replace only the active objects. Historical day targets remain intact.
    Object.assign(data, { profile, goals, goalSource: next });
    if (plan.reached) return 'Weight goal reached · ' + to + ' kcal maintenance. Weekly updates paused.';
    return (
      'Weekly review · ' +
      weight.toFixed(1) +
      ' kg average · ' +
      to +
      (delta ? ' kcal per day' : ' kcal unchanged')
    );
  }

  globalThis.Progress = Object.freeze({ check, apply });
})();
