// Health Canada, Dietary Reference Intakes for Energy (2023), adults aged 19+.
// https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html
// General adult maintenance estimates only. Pregnancy and lactation are outside scope.
(() => {
  'use strict';

  // Each row gives the intercept and multipliers for age (years), height (cm)
  // and weight (kg). Activity is already accounted for in each equation.
  const equations = {
    male: {
      inactive: [753.07, -10.83, 6.5, 14.1],
      low: [581.47, -10.83, 8.3, 14.94],
      active: [1004.82, -10.83, 6.52, 15.91],
      very: [-517.88, -10.83, 15.61, 19.11],
    },
    female: {
      inactive: [584.9, -7.01, 5.72, 11.71],
      low: [575.77, -7.01, 6.6, 12.14],
      active: [710.25, -7.01, 6.54, 12.34],
      very: [511.83, -7.01, 9.07, 12.56],
    },
  };

  const between = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;

  function valid(profile) {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return false;
    const { age, sex, height, weight, activity } = profile;
    return (
      between(age, 19, 100) &&
      between(height, 120, 240) &&
      between(weight, 35, 350) &&
      typeof sex === 'string' &&
      Object.hasOwn(equations, sex) &&
      typeof activity === 'string' &&
      Object.hasOwn(equations[sex], activity)
    );
  }

  function maintenance(profile) {
    if (!valid(profile)) throw new RangeError('Check age, sex, height, weight and activity.');
    const { age, sex, height, weight, activity } = profile;
    const [base, a, h, w] = equations[sex][activity];
    const kcal = base + a * age + h * height + w * weight;
    // Remove floating-point noise when the estimate is exactly between two tens.
    return Math.round(Number(kcal.toFixed(8)) / 10) * 10;
  }

  // Editable example distribution, independent of the maintenance estimate.
  function split(kcal) {
    if (!Number.isFinite(kcal) || kcal <= 0) throw new RangeError('Use a positive calorie target.');
    return {
      p: Math.round((kcal * 25) / 100 / 4),
      c: Math.round((kcal * 45) / 100 / 4),
      f: Math.round((kcal * 30) / 100 / 9),
    };
  }

  // Recompute from maintenance each time. Pace selects a starting offset,
  // not a promise about future weight change.
  function plan(profile, pace, targetWeight = null, custom = null) {
    if (!valid(profile))
      return { error: 'Check age, sex, height, weight and activity before calculating a goal.' };
    const base = maintenance(profile);
    const fail = (error) => ({ error, base });
    if (!between(base, 1200, 6000))
      return fail('This estimate is outside the calculator’s range. Review your measurements.');
    if (![0, -0.25, -0.5, 0.25, 0.5].includes(pace))
      return fail('Choose maintenance or a weekly change of 0.25 or 0.5 kg.');
    if (targetWeight !== null && !between(targetWeight, 35, 350))
      return fail('Use a goal weight from 35 to 350 kg, or leave it blank.');
    if (custom !== null && (!Number.isInteger(custom) || !between(custom, 1, 500)))
      return fail('Choose a whole number from 1 to 500 kcal for your adjustment.');
    const reached =
      targetWeight !== null &&
      pace !== 0 &&
      (pace < 0 ? profile.weight <= targetWeight : profile.weight >= targetWeight);
    if (!pace || reached) return { base, adjustment: 0, kcal: base, pace: 0, reached };
    let size = custom ?? Math.abs(pace) * 1000;
    if (pace < 0) {
      const lowest = Math.min(profile.weight, profile.weight + pace, targetWeight ?? Infinity);
      // Cross-multiply to include exact boundary values without dividing by a rounded height.
      if (lowest * 10000 <= 18.5 * profile.height ** 2 + 1e-7)
        return fail(
          'Weight loss is unavailable because your current, projected or goal BMI is 18.5 or lower. Review your goal with a dietitian.',
        );
      if (custom === null) size = Math.min(size, Math.floor(base / 50) * 10);
      if (base - size < 1600)
        return fail(
          'This would put your daily target below 1,600 kcal. Choose a smaller change or review your goal with a dietitian.',
        );
    }
    const adjustment = Math.sign(pace) * size;
    const kcal = base + adjustment;
    if (kcal > 6000) return fail('This exceeds the calculator’s 6,000 kcal limit. Review your goal.');
    return { base, adjustment, kcal, pace, reached: false };
  }

  // Called on the candidate diary before saving. Writes only the active plan.
  function refresh(data, today) {
    const source = data?.goalSource,
      goals = data?.goals,
      profile = data?.profile;
    const tide = globalThis.Tide;
    if (
      !tide ||
      source?.weekly !== true ||
      !goals?.custom ||
      !valid(profile) ||
      !['split', 'keep', 'none'].includes(source.macro) ||
      !data.days
    )
      return '';
    const dateOK = (value) =>
      typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && tide.offset(value, 0) === value;
    if (
      !dateOK(today) ||
      !dateOK(source.day) ||
      tide.offset(source.day, 7) > today ||
      !between(data.days[today]?.weight, 35, 350)
    )
      return '';
    const readings = tide
      .dates(today, 7)
      .map((day) => data.days[day]?.weight)
      .filter((value) => value != null);
    if (readings.length < 3 || !readings.every((v) => between(v, 35, 350))) return '';
    const weight = Math.round(Number(tide.mean(readings).toFixed(8)) * 10) / 10;
    // Use the review's existing trend limit and reject individual outlier weeks.
    if (
      Math.abs(weight - profile.weight) > 0.90000001 ||
      Math.max(...readings) - Math.min(...readings) > 2.00000001
    )
      return '';
    const result = plan({ ...profile, weight }, goals.pace, goals.weight, source.custom);
    if (result.error) return '';
    const { base, adjustment, kcal, pace, reached } = result;
    profile.weight = weight;
    Object.assign(source, { base, adjustment, day: today });
    Object.assign(goals, { kcal, pace });
    if (source.macro === 'split') Object.assign(goals, split(kcal));
    if (reached) {
      source.weekly = false;
      source.custom = null;
      return 'Weight goal reached · maintenance set to ' + kcal + ' kcal. Weekly updates paused.';
    }
    return 'Weekly update · ' + weight.toFixed(1) + ' kg average · ' + kcal + ' kcal per day';
  }

  globalThis.Energy = Object.freeze({ valid, maintenance, split, plan, refresh });
})();
