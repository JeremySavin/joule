// A scan is a temporary draft. Only the last, explicit confirmation writes to the diary.
(() => {
  'use strict';
  const { sum, round, search } = Tide;
  const extras = [
    'Olive oil',
    'Butter',
    'Mayonnaise',
    'Tomato sauce',
    'Vinaigrette',
    'Cheddar cheese',
    'BBQ sauce',
    'Basil pesto',
  ]
    .map((name) => FOODS.find((f) => f.name === name))
    .filter(Boolean);
  function start({
    root,
    sheet,
    exit,
    html,
    fmt,
    ic,
    macroLine,
    mealSelect,
    label,
    rows,
    data,
    setMemory,
    onConfirm,
  }) {
    const canMatch = Boolean(
      globalThis.JouleMemory && data?.days && typeof setMemory === 'function',
    );
    let useMemory = canMatch && data.photoMemory === true;
    const $ = (selector) => root.querySelector(selector);
    const button = (id, text, cls = 'chip', attr = '') =>
      `<button type="button" class="${cls}" data-photo="${id}" ${attr}>${text}</button>`;
    const click = (id, fn) => {
      $(`[data-photo="${id}"]`).onclick = fn;
    };
    const plate = [];
    let live = true,
      job = 0,
      url = '',
      thumb = '',
      last,
      committed = false;
    const corpus = Array.from(
      new Map([...rows].reverse().map((f) => [f.name, f])).values(),
    ).reverse();
    root.innerHTML = `<div id="scanSteps"></div>
      <div id="picwrap" hidden><img id="pic" alt="Your meal"><i id="focus"></i></div>
      <div id="scanBody"></div>`;
    const image = $('#pic'),
      panel = $('#scanBody'),
      pic = $('#picwrap');
    const back = sheet.querySelector('[data-act="back"]');
    const heading = (name, description = '') =>
      `<h3 tabindex="-1">${html(name)}</h3>${description ? `<p class="quiet">${html(description)}</p>` : ''}`;
    const summary = (list) =>
      `<div class="calcard" aria-live="polite"><b>~${fmt(sum(list).kcal)} kcal</b><small>${macroLine(sum(list))}</small></div>`;
    const badge = () =>
      `<div class="photolabel"><img src="${thumb}" alt="Meal"><span>${plate.length ? `${plate.length} ${plate.length === 1 ? 'item' : 'items'} · ~${fmt(sum(plate).kcal)} kcal` : 'Your photo'}<small>${html(label)}</small></span></div>`;
    function view(step, content, previous, showPic = false) {
      ++job;
      $('#scanSteps').innerHTML = step
        ? `<div class="setupsteps">${['Food', 'Portion', 'Extras', 'Confirm'].map((s, i) => `<span class="${step === i + 1 ? 'picked' : ''}" ${step === i + 1 ? 'aria-current="step"' : ''}>${s}</span>`).join('')}</div>`
        : '';
      pic.hidden = !showPic;
      back.onclick = () => previous();
      panel.innerHTML = content;
      sheet.scrollTop = 0;
      panel.querySelector('h3')?.focus({ preventScroll: true });
    }
    function release() {
      if (url) URL.revokeObjectURL(url);
      url = thumb = '';
      image.removeAttribute('src');
      $('#focus').style.display = 'none';
      last = null;
    }
    function capture() {
      release();
      view(
        0,
        `<div class="snapstart">
        <div class="scanmark"><img src="./joule-96.png" alt="">${ic('scan-line', 66)}</div>
        ${heading('What’s on your plate?', 'Photograph your food from above in good light. Include the edges of the plate.')}
        </div><div class="row snapbuttons"><label class="primary">${ic('camera')}Camera<input type="file" accept="image/*" capture="environment"></label><label class="chip">${ic('image')}Choose photo<input type="file" accept="image/*"></label></div>
        <p class="quiet" role="status" id="loadStatus">Your photo stays on this device. The first scan downloads about 21 MB. You’ll confirm each food and portion.</p>
        ${canMatch ? `<label class="check weekcheck"><input id="useMemory" type="checkbox" ${useMemory ? 'checked' : ''}><span><b>Photo memory</b><small>Look for a similar dish in your last 36 meal photos on this device. You’ll review the food and portion each time.</small></span></label>` : ''}
        ${button('search', 'Search 5,000+ foods instead', 'link fill')}
        <details class="scaninfo"><summary>What can the camera recognise?</summary><p>The camera checks ${DISHES.length} dish categories. Search the food list if yours is missing. It can’t weigh food or see hidden ingredients.</p>
        <div class="catlist">${DISHES.map((f) => `<span>${html(f.name)}</span>`).join('')}</div></details>`,
        exit,
      );
      click('search', exit);
      if (canMatch) {
        const box = $('#useMemory');
        box.onchange = () => {
          if (setMemory(box.checked) === true) useMemory = box.checked;
          else {
            box.checked = useMemory = false;
            $('#loadStatus').textContent =
              'Couldn’t save the setting. Photo memory is off for this scan.';
          }
        };
      }
      panel.querySelectorAll('input[type="file"]').forEach(
        (input) =>
          (input.onchange = async () => {
            const file = input.files[0];
            if (!file) return;
            input.value = '';
            release();
            const request = ++job;
            $('#loadStatus').textContent = 'Opening your photo…';
            image.src = url = URL.createObjectURL(file);
            try {
              await image.decode();
              if (!live || request !== job) return;
              const canvas = document.createElement('canvas');
              canvas.width = canvas.height = 110;
              const w = image.naturalWidth,
                h = image.naturalHeight,
                s = Math.min(w, h);
              canvas
                .getContext('2d')
                .drawImage(image, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 110, 110);
              thumb = canvas.toDataURL('image/jpeg', 0.65);
            } catch {
              if (live && request === job) {
                release();
                $('#loadStatus').textContent = 'Couldn’t open this image. Try a JPEG or PNG photo.';
              }
              return;
            }
            await compare();
          }),
      );
    }
    function prior() {
      if (plate.length) sides();
      else capture();
    }
    function pickAnother() {
      $('#focus').style.display = 'none';
      last = null;
      choices();
    }
    async function compare(region) {
      view(
        1,
        `<div role="status" class="scanbusy">${ic('loader-circle', 22)} Comparing views of your food…</div>`,
        prior,
        true,
      );
      const request = job;
      // Extras are scanned as crops. They should never inherit the main-dish shortcut.
      const memory =
        useMemory && !region && !plate.length
          ? JouleMemory.match(thumb, data.days, () => live && job === request && useMemory).catch(
              () => null,
            )
          : null;
      let result;
      try {
        result = await Vision.compare(image, region);
      } catch {
        result = {
          ranks: [],
          uncertain: true,
          reason:
            'The photo model couldn’t load. Go online for the initial download, or search for a food below.',
        };
      }
      const remembered = await memory;
      if (!live || job !== request) return;
      last = { ...result, remembered };
      choices();
    }
    image.onclick = (e) => {
      const r = image.getBoundingClientRect();
      if (!r.width || !r.height || pic.hidden) return;
      const x = (e.clientX - r.x) / r.width,
        y = (e.clientY - r.y) / r.height;
      const s = Math.min(r.height, r.width) * 0.55;
      $('#focus').style.cssText =
        `display:block;width:${s}px;height:${s}px;left:${Math.min(Math.max(0, x * r.width - s / 2), r.width - s)}px;top:${Math.min(Math.max(0, y * r.height - s / 2), r.height - s)}px`;
      compare([x, y, 0.55]);
    };
    function foodRow(f, i, sub) {
      return button(
        'food' + i,
        `<span>${html(f.name)}<small>${html(sub)}</small></span><b>~${fmt(sum([f]).kcal)} kcal</b>${ic('chevron-right', 17)}`,
        'foodrow',
      );
    }
    function choices() {
      const ranks = last?.ranks ?? [];
      const remembered = last?.remembered;
      const old = remembered?.food;
      const priorDate = old
        ? new Date(remembered.day + 'T12:00:00').toLocaleDateString('en-AU', {
            day: 'numeric',
            month: 'short',
          })
        : '';
      const title = last
        ? last.uncertain
          ? 'Which food is it?'
          : `Is this ${ranks[0].food.name.toLowerCase()}?`
        : 'Which part of the plate?';
      const info = last?.uncertain
        ? last.reason || 'Check these suggestions or search below.'
        : 'Tap a food in the photo to scan it separately. Amounts are typical servings.';
      view(
        1,
        `${old ? `<div class="plateitems"><div>${button('remembered', `<img src="${html(old.photo)}" alt="" width="45" height="45" style="border-radius:13px"><span><small>From your diary · ${html(priorDate)}</small>${html(old.name)}<small>Review previous portion · ${round(old.grams)} g</small></span>${ic('chevron-right', 17)}`, 'plateedit')}</div></div>` : ''}
        ${heading(title, info)}
        ${button('lookup', ic('search', 18) + 'Find another food', 'chip fill')}
        ${ranks.map(({ food }, i) => foodRow(food, i, `${!i && !last.uncertain ? 'Best guess · ' : ''}${food.grams} g`)).join('')}
        ${plate.length ? button('cancel', 'Back to my plate', 'link fill') : button('retake', 'Choose another photo', 'link fill')}`,
        prior,
        true,
      );
      if (old) click('remembered', () => amount(old, choices, -1, 'Photo memory'));
      ranks.forEach(({ food }, i) =>
        click('food' + i, () => amount(food, choices, -1, 'Photo estimate')),
      );
      click('lookup', () => lookup(choices));
      click(plate.length ? 'cancel' : 'retake', prior);
    }
    function lookup(previous, index = -1) {
      view(
        1,
        `${badge()}${heading('What did you have?', 'Search your saved meals and the full food list.')}
        <label class="find">${ic('search')}<input type="search" autocomplete="off" placeholder="Search 5,000+ foods" aria-label="Search 5,000+ foods"></label>
        <div id="scanResults"></div>`,
        previous,
      );
      const input = $('input[type=search]');
      function render() {
        const found = search(corpus, input.value, 20);
        $('#scanResults').innerHTML =
          found.map((f, i) => foodRow(f, i, `${round(f.grams)} g`)).join('') ||
          '<p>Try a shorter food name or search by ingredient.</p>';
        found.forEach((f, i) =>
          click('food' + i, () => amount(f, () => lookup(previous, index), index)),
        );
      }
      input.oninput = render;
      render();
      input.focus();
    }

    function amount(food, previous, index = -1, source = food.source || 'Food search') {
      const base = food.grams,
        editing = index >= 0;
      view(
        2,
        `${badge()}${heading('How much did you eat?')}
        <div class="scanfood"><strong>${html(food.name)}</strong> ${button('change', 'Change food', 'link')}</div>
        <p class="quiet">${editing ? 'Adjust the weight of this item.' : source === 'Photo memory' ? `You logged ${round(base)} g last time. Check the dish and adjust the amount for this meal.` : `One suggested portion is ${round(base)} g. Use the weight you ate if you know it.`}</p>
        <label class="field">Amount (g)<input id="scanGrams" type="number" inputmode="decimal" step="any" min="0.1" max="50000" required value="${round(base)}"></label>
        <div class="row portions">${[0.5, 1, 1.5, 2].map((n, i) => button('mult' + i, ['½×', '1×', '1½×', '2×'][i], 'chip', `aria-label="${n} times ${round(base)} grams"`)).join('')}</div>
        <div id="scanEstimate"></div>
        ${button('accept', editing ? 'Update portion' : 'Add to plate', 'primary fill')}
        <p class="quiet">Only the final confirmation saves your meal.</p>`,
        previous,
      );
      const input = $('#scanGrams');
      const current = () => ({
        name: food.name,
        kcal: food.kcal,
        p: food.p,
        c: food.c,
        f: food.f,
        ...(Number.isFinite(food.fibre) && food.fibre >= 0 ? { fibre: food.fibre } : {}),
        grams: round(input.valueAsNumber),
        source,
      });
      function refresh() {
        const ok =
          input.validity.valid &&
          Number.isFinite(input.valueAsNumber) &&
          input.valueAsNumber >= 0.1;
        $('#scanEstimate').innerHTML = ok
          ? summary([current()])
          : '<p role="alert">Enter a portion from 0.1 to 50,000 g.</p>';
        $('[data-photo="accept"]').disabled = !ok;
        [0.5, 1, 1.5, 2].forEach((n, i) =>
          $(`[data-photo="mult${i}"]`).setAttribute(
            'aria-pressed',
            String(round(n * base) === input.valueAsNumber),
          ),
        );
      }
      [0.5, 1, 1.5, 2].forEach((n, i) =>
        click('mult' + i, () => {
          input.value = round(n * base);
          refresh();
        }),
      );
      input.oninput = refresh;
      refresh();
      click('change', () => lookup(() => amount(food, previous, index, source), index));
      click('accept', () => {
        if (!input.reportValidity()) return;
        if (editing) plate[index] = current();
        else plate.push(current());
        sides();
      });
    }
    function plateList() {
      return `<div class="plateitems">${plate
        .map(
          (f, i) => `<div>
        ${button('edit' + i, `<span>${html(f.name)}<small>${f.grams} g · ~${fmt(sum([f]).kcal)} kcal</small></span>${ic('pencil', 16)}`, 'plateedit', `aria-label="Edit ${html(f.name)}, ${f.grams} grams"`)}
        ${button('remove' + i, ic('x', 17), 'mini', `aria-label="Remove ${html(f.name)}"`)}
      </div>`,
        )
        .join('')}</div>`;
    }
    function bindPlate(previous) {
      plate.forEach((f, i) => {
        click('edit' + i, () => amount(f, previous, i));
        click('remove' + i, () => {
          plate.splice(i, 1);
          if (!plate.length) {
            $('#focus').style.display = 'none';
            compare();
          } else previous();
        });
      });
    }
    function sides() {
      view(
        3,
        `${badge()}${heading('Any sides, oils or sauces?', 'Only add extras missing from the estimate. Prepared foods may already include cooking oil or dressing.')}
        ${plateList()}
        <div class="scanpair">${button('another', ic('scan-line', 17) + 'Scan a side') + button('lookup', ic('search', 17) + 'Add food')}</div>
        <div class="extralist">${extras
          .filter((f) => !plate.some((x) => x.name === f.name))
          .map((f) => button('extra' + extras.indexOf(f), '+ ' + html(f.name)))
          .join('')}</div>
        ${button('review', 'Review my plate', 'primary fill')}`,
        () => amount(plate.at(-1), sides, plate.length - 1),
      );
      bindPlate(sides);
      click('lookup', () => lookup(sides));
      click('another', pickAnother);
      extras.forEach((f, i) => {
        if ($(`[data-photo="extra${i}"]`)) click('extra' + i, () => amount(f, sides, -1, 'Extra'));
      });
      click('review', review);
    }
    function review() {
      view(
        4,
        `${badge()}${heading('Does this look right?', 'Tap a food to change it. Check the portions and any extras before logging.')}
        ${plateList()}${summary(plate)}${mealSelect()}
        ${button('editplate', 'Add another item', 'link fill')}
        ${button('confirm', 'Confirm & log meal', 'primary fill')}
        <p class="quiet">Estimates only. A small thumbnail stays with the first item on this device.</p>`,
        sides,
      );
      bindPlate(review);
      click('editplate', sides);
      click('confirm', () => {
        if (!live || committed || !plate.length) return;
        committed = true;
        const entries = plate.map((f, i) => (i ? { ...f } : { ...f, photo: thumb }));
        if (!onConfirm(entries)) committed = false;
      });
    }
    capture();
    return () => {
      live = false;
      ++job;
      release();
    };
  }
  globalThis.JoulePhoto = Object.freeze({ start });
})();
