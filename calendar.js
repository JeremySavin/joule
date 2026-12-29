// Local calendar arithmetic at noon keeps whole dates stable across daylight saving.
(() => {
  'use strict';

  function shift(day, n) {
    const first = new Date(day + 'T12:00:00');
    // Set the day in the same operation so 31 January advances to 1 February.
    first.setMonth(first.getMonth() + n, 1);
    return Tide.date(first);
  }

  function month(day) {
    const first = shift(day, 0);
    const last = Tide.offset(shift(day, 1), -1);
    const mondayIndex = (date) => (new Date(date + 'T12:00:00').getDay() + 6) % 7;
    const start = Tide.offset(first, -mondayIndex(first));
    const count = mondayIndex(first) + Number(last.slice(-2)) + 6 - mondayIndex(last);
    return Array.from({ length: count }, (_, i) => Tide.offset(start, i));
  }

  function score(entry, day, today) {
    const goal = entry?.target?.kcal;
    if (
      entry?.complete !== true ||
      !Array.isArray(entry.items) ||
      !entry.items.length ||
      !(day <= today) ||
      !Number.isFinite(goal) ||
      goal <= 0
    )
      return null;

    const consumed = Math.round(Tide.sum(entry.items).kcal);
    if (!Number.isFinite(consumed)) return null;
    return Math.round(Math.max(0, 100 - (Math.abs(consumed - goal) / goal) * 100));
  }

  globalThis.Calendar = Object.freeze({ month, shift, score });
})();
