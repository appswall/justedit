'use strict';
/* Makers, Create many, the brand kit and the collage builder from a person's side, mostly on a phone: work that survives a
   reload, a list that says it was read, a typo fixed from the preview, colours removed by tapping, and bars that do not
   crowd or contradict. */
const cases = {};

const CSV = ['Student Name,Class,Award'].concat(Array.from({ length: 40 }, (x, i) => ['Aarav Sharma', 'Diya Patel', 'Kabir Singh', 'Ananya Iyer'][i % 4] + ' ' + (i + 1) + ',Class ' + (5 + i % 3) + ',Science fair')).join('\n');

cases['documents: an unfinished invoice comes back after a reload, Start a new one starts fresh, and no empty "Business" is offered'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=documents&kind=tax-invoice&country=IN', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.pdm-wz-intro'));
  await page.click('[data-act="wz-next"]');
  await page.waitForFunction(() => document.querySelector('.pdm-wz[data-step]'));
  const from = await page.evaluate(() => [...document.querySelectorAll('.pdm-wz button')].map((b) => b.textContent.trim()));
  h.assert(!from.some((t) => /^Business\s*Business profile/.test(t)), 'the empty starting profile is not a choice: ' + JSON.stringify(from));
  h.assert(from.some((t) => /^Set up my business/.test(t)), 'a first visit offers Set up my business: ' + JSON.stringify(from));
  /* to the lines, change the first one, and reload at once (well inside the 2.5 s autosave) */
  for (let i = 0; i < 2; i++) { await page.click('[data-act="wz-next"]'); await page.waitForTimeout(300); }
  await page.waitForFunction(() => document.querySelector('.pdm-wz textarea'));
  await page.fill('.pdm-wz textarea', 'Plain cotton kurta');
  await page.waitForTimeout(250);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('.pdm-wz-intro'));
  const back = await page.evaluate(() => ({ kicker: document.querySelector('.pdm-wz-kicker').textContent, line: JSON.stringify(PS.docs3.state().doc.items[0]) }));
  h.assert(/Picked up where you left off/i.test(back.kicker), 'the intro says it was resumed: ' + back.kicker);
  h.assert(/Plain cotton kurta/.test(back.line), 'the changed line is back: ' + back.line);
  await page.click('[data-act="wz-start-over"]');
  await page.waitForFunction(() => !/Picked up/i.test(document.querySelector('.pdm-wz-kicker').textContent));
  h.assert(!/Plain cotton kurta/.test(JSON.stringify(await page.evaluate(() => PS.docs3.state().doc.items))), 'Start a new one opens a fresh document');
  h.assert.equal(await page.evaluate(() => LE.docs.store.drafts().length), 1, 'the resumed one stays saved on this device');
  /* Back forgets it: the next visit starts new */
  await page.click('.pdm-close');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('.pdm-wz-kicker'));
  h.assert(!/Picked up/i.test(await page.textContent('.pdm-wz-kicker')), 'after Back, a visit starts a new document');
  h.assert.noErrors(page);
};

async function certificateList(h, browser, base, vp) {
  const page = await h.open(browser, base, '/studio/?make=certificate&for=school', vp);
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.mk-many'));
  await page.click('.mk-many');
  await page.waitForFunction(() => { const b = window.LEStudioVariables && LEStudioVariables.bulk(); return b && b.step === 'list' && document.querySelector('#vx-paste'); }, null, { timeout: 30000 });
  await page.waitForTimeout(200);
  return page;
}

cases['Create many on a phone: no keyboard by itself, the chosen file is named on screen, "Row 3 of 40", and a name fixed from the preview'] = async ({ browser, base, h }) => {
  const page = await certificateList(h, browser, base, 'phone');
  h.assert(await page.evaluate(() => document.activeElement.id !== 'vx-paste'), 'the list box is not focused on a phone (that would open the keyboard)');
  await page.setInputFiles('.vx-drop input[type=file]', { name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForFunction(() => /Read students\.csv: 40 rows/.test(document.querySelector('.vx-drop .vx-status').textContent));
  const seen = await page.evaluate(() => {
    const s = document.querySelector('.vx-drop .vx-status').getBoundingClientRect(), next = document.querySelector('.vx-next').getBoundingClientRect();
    return { top: s.top, bottom: s.bottom, nextTop: next.top };
  });
  h.assert(seen.top >= 0 && seen.bottom <= seen.nextTop, 'what was read is on screen, above the Next button: ' + JSON.stringify(seen));
  for (const name of ['Next: which column is which', 'Next: check your rows', 'Next: preview']) {
    await page.getByRole('button', { name }).click();
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => document.querySelector('.vx-stepper output') && /of 40/.test(document.querySelector('.vx-stepper output').textContent));
  await page.click('.vx-stepper [data-d="1"]');
  await page.click('.vx-stepper [data-d="1"]');
  h.assert.equal(await page.textContent('.vx-stepper output'), 'Row 3 of 40 · Kabir Singh 3', 'the counter reads Row n of N, then the name');
  await page.click('[data-a="edit-row"]');
  const inp = page.locator('.vx-edit-box input').first();
  h.assert.equal(await inp.inputValue(), 'Kabir Singh 3', 'the row opens with its own words');
  await inp.fill('Kabir Singhania');
  await page.click('[data-a="save-row"]');
  await page.waitForFunction(() => /Kabir Singhania/.test(document.querySelector('.vx-stepper output').textContent));
  const r = await page.evaluate(() => ({ preview: LEStudio.scene._varPreview && LEStudio.scene._varPreview.name, cell: LEStudioVariables.bulk().table.rows[2][0], row: LEStudioVariables.bulk().rows[2].values.name, open: !!document.querySelector('.vx-edit-box input') }));
  h.assert.equal(r.preview, 'Kabir Singhania', 'the page shows the fixed name');
  h.assert.equal(r.cell, 'Kabir Singhania', 'the list itself is fixed, so the download has it');
  h.assert.equal(r.row, 'Kabir Singhania', 'the checked row is fixed');
  h.assert(!r.open, 'the edit box closes after saving');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['brand kit on a phone: colours are added and removed with labelled buttons and taps, plain role names, no jargon'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?make=certificate&for=school', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.mk-foot .mk-make'));
  await page.click('.mk-foot .mk-make');
  await page.waitForFunction(() => LEStudio.S.project && !document.querySelector('.mk-sheet'));
  await h.openPanel(page, 'brand');
  await page.waitForFunction(() => document.querySelector('.sx-kit-acts'));
  const first = await page.evaluate(() => ({ iconOnlyAdd: !!document.querySelector('.sx-sw.is-add'), add: !!document.querySelector('.sx-kit-add'), roles: [...document.querySelectorAll('.sx-kit-font .sx-eyebrow')].map((n) => getComputedStyle(n).textTransform === 'uppercase' ? n.textContent : n.textContent), text: document.querySelector('.sx-panel, .sx-panel-body, body').innerText }));
  h.assert(!first.iconOnlyAdd && first.add, 'adding a colour is a labelled button');
  h.assert.equal(first.roles.join(','), 'Headings,Subheadings,Body text', 'font roles in plain words');
  h.assert(!/ledger/i.test(first.text), 'no "project ledger"');
  await page.getByRole('button', { name: 'Add all colours from this design' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sx-sws.is-lg .sx-sw').length > 1);
  const n0 = await page.locator('.sx-sws.is-lg .sx-sw').count();
  await page.getByRole('button', { name: 'Remove colours' }).click();
  await page.waitForFunction(() => document.querySelector('.sx-sws.is-removing'));
  await page.locator('.sx-sws.is-lg .sx-sw').first().tap();
  await page.waitForFunction((n) => document.querySelectorAll('.sx-sws.is-lg .sx-sw').length === n - 1, n0);
  h.assert(await page.locator('.sx-sws.is-removing').count() === 1, 'still removing until Done');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.sx-sws.is-removing') && document.querySelector('.sx-kit-add'));
  h.assert.equal(await page.evaluate(() => LEStudioColor.kit().colors.length), n0 - 1, 'the kit lost exactly one colour');
  h.assert.noErrors(page);
};

cases['collage builder: with photos picked, the empty-cells count goes, so one button says what will happen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?tool=collage', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => document.querySelector('.sx-cl-go'));
  const sec = () => page.evaluate(() => { const hs = [...document.querySelectorAll('h3, h4, .sx-sec-h, .sx-sec-title')].filter((n) => /Or start with empty cells/.test(n.textContent)); return hs.length ? !!hs[0].offsetParent : false; });
  h.assert(await sec(), 'with no photos, empty cells are offered');
  const files = ['travel-08', 'still-02', 'people-07'].map((n) => require('path').join(__dirname, '..', 'assets', 'photos', 'collage', n + '.jpg'));
  await page.setInputFiles('input[type=file][multiple]:not(.sx-file):not(.sx-file-batch)', files);
  await page.waitForFunction(() => /Make collage · 3 photos/.test(document.querySelector('.sx-cl-go').textContent), null, { timeout: 30000 });
  h.assert(!(await sec()), 'with photos picked, the empty-cells count is gone');
  h.assert.noErrors(page);
};

cases['quick maker footer on phones: Make it runs the full width at the bottom, no Cancel, and the list button is at the end of the form'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await h.open(browser, base, '/studio/?make=certificate&for=school', vp);
    await page.waitForFunction(() => document.querySelector('.mk-body > .mk-many'));
    await page.waitForTimeout(350);
    const r = await page.evaluate(() => {
      const W = innerWidth, f = (s) => { const n = document.querySelector(s); const b = n.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, w: b.width, shown: !!n.offsetParent }; };
      return { W, make: f('.mk-foot .mk-make'), many: f('.mk-body > .mk-many'), form: document.querySelector('.mk-form').getBoundingClientRect().bottom, cancel: f('.mk-foot .mk-cancel') };
    });
    h.assert(r.make.w >= r.W - 48 && r.make.r <= r.W, vp + ': Make it is full width ' + JSON.stringify(r));
    h.assert(r.many.shown && r.many.t >= r.form - 1, vp + ': the list button comes after the last field');
    h.assert(!r.cancel.shown, vp + ': Cancel is left to Close in the header');
    h.assert.noErrors(page);
  }
  /* desktop keeps Cancel */
  const d = await h.open(browser, base, '/studio/?make=certificate&for=school', 'desktop');
  await d.waitForFunction(() => document.querySelector('.mk-foot .mk-cancel'));
  h.assert(await d.evaluate(() => !!document.querySelector('.mk-foot .mk-cancel').offsetParent), 'desktop: Cancel stays');
};

/* Every maker in All fields on a 360 x 740 phone (makers-12): the first thing to fill in is on screen. */
cases['small phone: in All fields the first field of every maker is above the buttons, and the profile is offered once'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?make=quote', 'small');
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form(), null, { timeout: 60000 });
  const ids = await page.evaluate(() => LE.makers.ready().then((l) => l.map((m) => m.id))), bad = [];
  for (const id of ids) {
    await page.evaluate(() => document.querySelector('.mk-close').click());
    await page.waitForFunction(() => !document.querySelector('.mk-sheet'));
    await page.evaluate((i) => { LEStudioMakers.open(i, { mode: 'full' }); }, id);
    await page.waitForSelector('.mk-sheet .mk-form .mk-field[data-key]');
    await page.waitForFunction(() => { const s = document.querySelector('.mk-sheet'), t = getComputedStyle(document.querySelector('.mk-card-sheet')).transform; return s.classList.contains('is-on') && (t === 'none' || t === 'matrix(1, 0, 0, 1, 0, 0)'); });
    const r = await page.evaluate(() => {
      const vis = (n) => n.getBoundingClientRect().height > 0, f = document.querySelector('.mk-form .mk-field[data-key]'), foot = document.querySelector('.mk-foot').getBoundingClientRect().top;
      const c = [...f.querySelectorAll('input:not([type=file]), textarea, select, button')].find(vis), b = c.getBoundingClientRect(), whole = f.getBoundingClientRect();
      const chip = document.querySelector('.mk-switch .bp-chip'), modes = document.querySelector('.mk-modes');
      return { field: Math.round(whole.bottom), tall: whole.height > 130, control: Math.round(b.bottom), foot: Math.round(foot), asks: [...document.querySelectorAll('.mk-form .bp-prompt, .mk-form .mk-prof')].filter(vis).length,
        askTop: [...document.querySelectorAll('.mk-form .bp-prompt, .mk-form .mk-prof')].filter(vis).some((n) => n.getBoundingClientRect().top < whole.top),
        row: !chip || !modes || Math.abs(chip.getBoundingClientRect().top - modes.getBoundingClientRect().top) < 6, cancel: vis(document.querySelector('.mk-cancel')),
        low: [...document.querySelectorAll('.mk-switch .bp-chip, .mk-modes, .mk-fillbar button, .mk-close')].filter((n) => vis(n) && n.getBoundingClientRect().height < 43.5).map((n) => n.className) };
    });
    /* a list, or a row of pictures with its note, is taller than the space: its first control counts */
    if (r.control > r.foot || (!r.tall && r.field > r.foot)) bad.push(id + ' ' + JSON.stringify(r));
    if (r.asks > 1 || r.askTop || !r.row || r.cancel || r.low.length) bad.push(id + ' ' + JSON.stringify(r));
  }
  h.assert.equal(bad.join('\n'), '', 'every maker');
  h.assert(ids.length > 30, 'all makers were opened: ' + ids.length);
  h.assert.noErrors(page);
};

cases['small phone: scrolling makes the preview small without moving the form, See it larger shows it over the form'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/?make=flyer', 'small');
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form() && LEStudioMakers.form().canvas.querySelector('canvas'), null, { timeout: 60000 });
  await page.waitForTimeout(700);
  const at = () => page.evaluate(() => { const b = document.querySelector('.mk-body'), p = document.querySelector('.mk-preview').getBoundingClientRect(), f = document.querySelector('.mk-form').getBoundingClientRect(), l = document.querySelector('.mk-larger'), lr = l.getBoundingClientRect(); return { pv: Math.round(p.height), form: Math.round(f.top + b.scrollTop), y: Math.round(b.scrollTop), words: lr.height ? l.textContent : '', lh: lr.height }; });
  const scroll = async (y) => { await page.evaluate((v) => { document.querySelector('.mk-body').scrollTop = v; }, y); await page.waitForTimeout(120); };
  const a = await at();
  h.assert(a.pv > 200 && !a.words, 'full size at the top: ' + JSON.stringify(a));
  await scroll(140);
  const b = await at();
  h.assert(b.pv === 150 && b.y === 140 && b.form === a.form && b.words === 'See it larger' && b.lh >= 44, 'small, and the form did not move: ' + JSON.stringify([a, b]));
  await page.click('.mk-larger');
  await page.waitForTimeout(120);
  const c = await at();
  h.assert(c.pv > 400 && c.y === 140 && c.form === a.form && c.words === 'Make it smaller', 'large, over the form: ' + JSON.stringify(c));
  await scroll(220);
  h.assert.equal((await at()).pv, 150, 'the next scroll makes it small');
  await scroll(0);
  h.assert.equal((await at()).pv, a.pv, 'and the top brings it back');
  h.assert.noErrors(page);
};

/* people-02, 03 and 04 in the sample photos are gas masks: the ID badge's nurse was one (makers-6). */
cases['samples: no maker, fallback or picker offers the gas mask photos, the new ones are small, and a design that names one still opens'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), MASK = /(^|[^-\w])people-0[234]\b/;
  ['le-studio-makers.js', 'le-mini-picker.js', 'le-studio-templates.js'].concat(fs.readdirSync(path.join(ROOT, 'assets/js/makers')).map((f) => 'makers/' + f)).forEach((f) =>
    h.assert(!MASK.test(fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8').replace(/sample:/g, ' ')), f + ' names a gas mask photo'));
  h.assert(!MASK.test((/EXAMPLES = \[.*\]/.exec(fs.readFileSync(path.join(ROOT, 'assets/js/le-studio-collage.js'), 'utf8')) || [''])[0]), 'the collage catalogue shows none');
  ['portrait-01', 'portrait-02', 'portrait-03', 'pet-01'].forEach((n) => { const b = fs.statSync(path.join(ROOT, 'assets/photos/collage', n + '.jpg')).size; h.assert(b > 8000 && b < 40 * 1024, n + ' is ' + b + ' bytes'); });
  const page = await h.open(browser, base, '/studio/?make=idbadge', 'small');
  await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form() && LEStudioMakers.form().canvas.querySelector('canvas'), null, { timeout: 60000 });
  const r = await page.evaluate(async () => {
    await LE.lazy('../assets/js/le-stock-local.js');
    const S = LE.stockLocal, names = [];
    /* every category without the library, as on a copy that lacks it */
    for (const c of ['portrait-business', 'portrait-lifestyle', 'kids-family', 'pets', 'fashion', 'no-such-cat']) for (let i = 0; i < 60; i++) names.push(S.resolve('stock:' + c + '#' + i));
    return { sample: LEStudioMakers.form().values.photo, masks: names.filter((u) => /collage\/people-0[234]/.test(u)) };
  });
  h.assert.equal(r.sample, 'sample:portrait-01', 'the badge shows a person');
  h.assert.equal(r.masks.length, 0, 'fallbacks: ' + r.masks.slice(0, 3));
  /* a design saved before still names people-03: it draws that photo */
  const old = await page.evaluate(async () => {
    const M = LE.makers, img = async (id) => { const c = document.createElement('canvas'), b = await createImageBitmap(await (await fetch('/assets/photos/collage/' + id.slice(7) + '.jpg')).blob()); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); return c; };
    LEStudioMakers.close(); await new Promise((r) => setTimeout(r, 400));
    LEStudioMakers.open('idbadge', { values: { name: 'Old Badge', photo: 'sample:people-03' } });
    for (let i = 0; i < 80 && !(LEStudioMakers.form() && LEStudioMakers.form().canvas.querySelector('canvas')); i++) await new Promise((r) => setTimeout(r, 100));
    const F = LEStudioMakers.form(), c = await img(F.values.photo);
    return { photo: F.values.photo, drawn: !!F.canvas.querySelector('canvas'), w: c.width, h: c.height };
  });
  h.assert(old.photo === 'sample:people-03' && old.drawn && old.w === 423, 'the old photo is still there: ' + JSON.stringify(old));
  h.assert.noErrors(page);
};

module.exports = cases;
