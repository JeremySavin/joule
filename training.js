// A starting estimate for the activity category and adjustable adult macros.
// The category feeds the existing maintenance calculation once. No extra
// exercise calories are added. These thresholds are product heuristics.
(() => {
  'use strict';
  const jobBand = Object.freeze({ desk: 0, mixed: 1, moving: 2, heavy: 4 });
  const integer = (v, low, high) => Number.isInteger(v) && v >= low && v <= high;

  function valid(t) {
    return (
      !!t &&
      typeof t === 'object' &&
      !Array.isArray(t) &&
      typeof t.occupation === 'string' &&
      Object.hasOwn(jobBand, t.occupation) &&
      integer(t.steps, 0, 100000) &&
      integer(t.gym, 0, 7) &&
      integer(t.minutes, t.gym > 0 ? 10 : 0, 240) &&
      integer(t.cardio, 0, 1500)
    );
  }

  function activity(t) {
    if (!valid(t)) throw new RangeError('Check your work, steps and training details.');
    // Work often supplies many of the recorded steps, so count only the higher band.
    const steps = [5000, 7500, 10000, 12500, 17500].filter((n) => t.steps >= n).length;
    const daily = Math.max(steps, jobBand[t.occupation]);
    // Strength sessions include rest. Cardio excludes ordinary walking.
    const minutes = t.cardio + 0.5 * t.gym * Math.min(90, t.minutes);
    const extra = [75, 225, 375, 600, 900].filter((n) => minutes >= n).length;
    const score = daily + extra;
    return score >= 5 ? 'very' : score >= 3 ? 'active' : score >= 1 ? 'low' : 'inactive';
  }

  function macros(profile, kcal, pace = 0) {
    if (
      !valid(profile?.training) ||
      !Number.isFinite(profile.weight) ||
      profile.weight < 35 ||
      profile.weight > 350 ||
      !Number.isFinite(kcal) ||
      kcal < 1200 ||
      kcal > 6000 ||
      ![0, -0.25, 0.25, -0.5, 0.5].includes(pace)
    )
      throw new RangeError('Check your weight, training, calorie goal and weekly pace.');
    const sessions = profile.training.gym;
    const tenths = sessions >= 4 ? 18 : sessions >= 2 ? 16 : sessions === 1 ? 14 : 12;
    const rate = (tenths + (pace < 0 ? 2 : 0)) / 10;
    const wanted = Math.round(Number((profile.weight * rate).toFixed(8)));

    // Keep fat in the 20–35% range even after rounding to whole grams.
    // Round the carbohydrate reserve up so that it survives whole-gram rounding.
    const minFat = Math.ceil(kcal / 45);
    const maxFat = Math.floor((kcal * 35) / 900);
    const carbReserve = Math.ceil((kcal * 45) / 400);
    const available = Math.floor((kcal - minFat * 9) / 4) - carbReserve;
    const p = Math.min(wanted, 200, Math.floor((kcal * 35) / 400), available);
    // Prefer 30% fat. Shift slightly towards fat for low protein shares,
    // or towards carbs for higher protein shares.
    const remaining = kcal - 4 * p;
    const idealFat = Math.max(Math.round(kcal / 30), Math.ceil((remaining - kcal * 0.65) / 9));
    const f = Math.max(
      minFat,
      Math.min(maxFat, idealFat, Math.floor((remaining - 4 * carbReserve) / 9)),
    );
    const c = Math.round((remaining - 9 * f) / 4);
    return { p, c, f, rate, limited: p < wanted };
  }

  globalThis.Training = Object.freeze({ valid, activity, macros });
})();
