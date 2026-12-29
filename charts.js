// Self-contained charts. The day columns also carry the readout so the chart
// remains independent of the diary's active day and its mutable history array.
(() => {
  'use strict';
  const number = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 });
  const weekday = new Intl.DateTimeFormat('en-AU', { weekday: 'short' });
  const date = new Intl.DateTimeFormat('en-AU', { month: 'short', day: 'numeric' });
  const validGoal = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  let sequence = 0;

  function empty(weight) {
    const symbol = weight
      ? '<rect x="6" y="6" width="36" height="36" rx="10"/><path d="M14 16Q24 9 34 16L30 24Q24 21 18 24ZM24 22l3-5"/>'
      : '<circle cx="24" cy="24" r="12"/><path d="M4 10v8q3 5 6 0v-8M7 10v28M42 38V10q-6 5-5 16h5"/>';
    return `<div class="jc-empty">
      <svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbol}</svg>
      <strong>${weight ? 'No weigh-ins in this period' : 'No meals in this period'}</strong>
      <span>${weight ? 'Add a weight to start tracking changes.' : 'Log food to see your daily calories.'}</span>
      <button type="button" class="chip" data-act="${weight ? 'weight' : 'diary'}">${weight ? 'Log weight' : 'Open diary'}</button>
    </div>`;
  }

  // Four grid intervals. Keep the weight scale local to the weigh-ins so a
  // distant goal does not obscure a small week-to-week change.
  function scale(values, targets, weight) {
    const min = Math.min(...values),
      max = Math.max(...values);
    const range = weight ? Math.max(1, (max - min) * 1.25) : Math.max(1, max, ...targets) * 1.04;
    const power = 10 ** Math.floor(Math.log10(range / 4));
    const step =
      power * [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find((x) => x * power * 4 >= range);
    const low = weight ? Math.max(0, Math.round(((min + max) / 2 - 2 * step) * 100) / 100) : 0;
    return {
      ticks: Array.from({ length: 5 }, (_, i) => number.format(low + i * step)),
      position: (v) => (100 * (v - low)) / (4 * step),
    };
  }

  function area(days, position) {
    const id = 'jc-fill-' + ++sequence;
    const path = [],
      fill = [];
    let segment = [];
    // A missing weigh-in breaks a line. Single weigh-ins still have a dot.
    days.forEach(({ value }, i) => {
      if (value === null) return;
      segment.push(`${i + 0.5} ${100 - position(value)}`);
      if (days[i + 1]?.value != null) return;
      if (segment.length > 1) {
        const line = 'M' + segment.join('L');
        path.push(line);
        fill.push(line + `V100H${i + 1.5 - segment.length}Z`);
      }
      segment = [];
    });
    if (!path.length) return '';
    return `<svg class="jc-area" viewBox="0 0 ${days.length} 100" preserveAspectRatio="none">
      <defs><linearGradient id="${id}" x2="0%" y2="100%">
        <stop stop-color="var(--button)" stop-opacity=".28"/>
        <stop offset="100%" stop-color="var(--button)" stop-opacity=".015"/>
      </linearGradient></defs>
      <path d="${fill.join('')}" fill="url(#${id})"/>
      <path d="${path.join('')}" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" fill="none" vector-effect="non-scaling-stroke"/>
    </svg>`;
  }

  const arrow = (
    next,
  ) => `<button type="button" class="jc-step" aria-label="${next ? 'Next' : 'Previous'} day">
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" aria-hidden="true">
      <path d="${next ? 'M7 4l6 6-6 6' : 'M13 4l-6 6 6 6'}"/>
    </svg></button>`;

  function render(rows, key, goal = null) {
    const weight = key === 'weight',
      unit = weight ? 'kg' : 'kcal';
    const days = rows
      .filter((r) => /^\d{4}-\d\d-\d\d$/.test(r.day))
      .map((r) => {
        const d = new Date(r.day + 'T12:00:00');
        const value = Number.isFinite(r[key]) ? r[key] : null;
        const saved = validGoal(r.target?.kcal ?? r.target);
        const target = weight ? validGoal(goal) : (saved ?? (r.complete ? null : validGoal(goal)));
        const status = weight || value === null ? '' : r.complete ? 'Completed' : 'Incomplete';
        const targetText =
          target === null
            ? ''
            : `${weight || saved ? 'Goal' : 'Current goal'} ${number.format(target)} ${unit}`;
        return {
          day: r.day,
          value,
          target,
          complete: r.complete,
          label: weekday.format(d) + ', ' + date.format(d),
          tick: rows.length <= 7 ? weekday.format(d) : date.format(d),
          reading:
            value === null ? (weight ? 'No weigh-in' : 'No meals') : number.format(value) + ' ' + unit,
          detail: [status, targetText].filter(Boolean).join(' · '),
        };
      });
    const n = days.length;
    const values = days.map((d) => d.value).filter((v) => v !== null);
    if (!values.length) return empty(weight);
    const { position, ticks } = scale(
      values,
      days.map((d) => d.target ?? 0),
      weight,
    );
    const selected = days.map((d) => d.value !== null).lastIndexOf(true);
    const labels = n <= 7 ? days : [0, 1, 2, 3].map((i) => days[Math.round((i * (n - 1)) / 3)]);
    const columns = days
      .map((d, i) => {
        const y = d.target === null ? -1 : position(d.target);
        const goalLine = y >= 0 && y <= 100;
        return `<div class="jc-column${i === selected ? ' jc-selected' : ''}" data-day="${d.day}" data-label="${d.label}" data-reading="${d.reading}" data-detail="${d.detail}" data-line="${goalLine}">
        ${
          d.value === null
            ? ''
            : weight
              ? `<i class="jc-dot" style="bottom:${position(d.value)}%"></i>`
              : `<i class="jc-bar${d.complete ? '' : ' jc-partial'}" style="height:${position(d.value)}%"></i>`
        }
        ${goalLine ? `<i class="jc-goal" style="bottom:${y}%"></i>` : ''}
      </div>`;
      })
      .join('');
    return `<div class="jc-chart" data-days="${n}">
      <div class="jc-plot" tabindex="0" role="slider" aria-label="${weight ? 'Weight' : 'Calories'} by day" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${selected + 1}">
        <div class="jc-graph" aria-hidden="true">
          ${ticks.map((t, i) => `<div class="jc-grid" style="bottom:${i * 25}%"><span>${t}</span></div>`).join('')}
          ${weight ? area(days, position) : ''}${columns}
        </div>
        <div aria-hidden="true" class="jc-axis">${labels.map((d) => `<span>${d.tick}</span>`).join('')}</div>
      </div>
      <div class="jc-controls">${arrow(false)}
        <button type="button" class="jc-open" data-act="day:${days[selected].day}">
          <span class="jc-date"></span><strong></strong><span class="jc-detail"></span>
        </button>
      ${arrow(true)}</div>
    </div>`;
  }

  function bind(root) {
    root.querySelectorAll('.jc-chart').forEach((chart) => {
      if (chart.dataset.bound) return;
      chart.dataset.bound = 'true';
      const plot = chart.querySelector('.jc-plot'),
        graph = chart.querySelector('.jc-graph');
      const cols = chart.querySelectorAll('.jc-column'),
        end = cols.length - 1;
      const [prev, next] = chart.querySelectorAll('.jc-step');
      const open = chart.querySelector('.jc-open');
      let current;
      function select(index) {
        index = Math.max(0, Math.min(end, index));
        if (index === current) return;
        cols[current]?.classList.remove('jc-selected');
        current = index;
        cols[index].classList.add('jc-selected');
        const { day, label, reading, detail, line } = cols[index].dataset;
        plot.setAttribute('aria-valuenow', index + 1);
        const text = [label, reading, detail].filter(Boolean).join(', ');
        plot.setAttribute('aria-valuetext', text);
        open.setAttribute('aria-label', 'Open diary for ' + text);
        open.dataset.act = 'day:' + day;
        open.querySelector('.jc-date').textContent = label;
        open.querySelector('strong').textContent = reading;
        open.querySelector('.jc-detail').textContent = detail;
        open.classList.toggle('jc-show-line', line === 'true');
        prev.disabled = index === 0;
        next.disabled = index === end;
      }
      select(Number(plot.getAttribute('aria-valuenow')) - 1);
      prev.onclick = () => select(current - 1);
      next.onclick = () => select(current + 1);
      plot.onkeydown = (e) => {
        const keys = {
          ArrowLeft: current - 1,
          ArrowRight: current + 1,
          ArrowDown: current - 1,
          ArrowUp: current + 1,
          Home: 0,
          End: end,
        };
        if (!Number.isInteger(keys[e.key])) return;
        e.preventDefault();
        select(keys[e.key]);
      };
      const scrub = (e) => {
        const { left, width } = graph.getBoundingClientRect();
        if (width) select(Math.floor(((e.clientX - left) / width) * cols.length));
      };
      plot.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        plot.setPointerCapture(e.pointerId);
        scrub(e);
      };
      plot.onpointermove = (e) => {
        if (e.isPrimary && plot.hasPointerCapture(e.pointerId)) scrub(e);
      };
    });
  }

  globalThis.JouleCharts = { render, bind };
})();
