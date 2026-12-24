'use strict';
/* A list into a quick maker's design, and numbered runs without a list: columns are matched by meaning, a blank stays
   blank, sample words are never kept silently, Clear keeps what the person typed, 1,000 numbers do not freeze the page. */
const cases = {};

async function form(h, browser, base, maker, vp, opts) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudioMakers && window.LE.makers);
  await page.evaluate(([m, o]) => window.LEStudioMakers.open(m, o), [maker, Object.assign({ mode: 'wizard' }, opts)]);
  await page.waitForSelector('.mk-render', { timeout: 30000 });
  return page;
}
const last = (page) => page.evaluate(() => window.LEStudioMakers.step(2));
const go = (page) => page.evaluate(() => [...document.querySelectorAll('.vx-next')].pop().click());
const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText).join('\n'), sel);

cases['columns are matched by what they mean, on every maker that takes a list'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const r = await page.evaluate(async () => {
    await window.LE.varBoot.ready();
    const V = window.LE.variables, d = (k, t) => ({ key: k, type: t || 'text', label: V.labelOf(k) });
    const map = (cols, defs) => { const m = V.automap(cols, defs), o = {}; defs.forEach((x) => { o[x.key] = m[x.key] >= 0 ? cols[m[x.key]] : ''; }); return o; };
    return {
      cert: map(['Student Name', 'Class', 'Award Reason', 'Date'], [d('name'), d('reason'), d('awarded')]),
      ticket: map(['Guest', 'Seat No', 'Ticket No'], [d('no'), d('seat')]),
      voucher: map(['Recipient', 'Sender', 'Amount', 'Voucher Code'], [d('to'), d('from'), d('value'), d('code')]),
      badge: map(['Employee Name', 'Designation', 'Emp ID', 'Picture'], [d('name'), d('role'), d('id'), d('photo', 'image')]),
      card: map(['Full name', 'Job title', 'Mobile', 'E-mail'], [d('name'), d('role'), d('phone'), d('email')]),
      up: [V.countUp('A-0001', 99), V.countUp('GV-1001', 9), V.countUp('Row', 1)]
    };
  });
  h.assert.equal(JSON.stringify(r.cert), JSON.stringify({ name: 'Student Name', reason: 'Award Reason', awarded: 'Date' }));
  h.assert.equal(JSON.stringify(r.ticket), JSON.stringify({ no: 'Ticket No', seat: 'Seat No' }));
  h.assert.equal(JSON.stringify(r.voucher), JSON.stringify({ to: 'Recipient', from: 'Sender', value: 'Amount', code: 'Voucher Code' }));
  h.assert.equal(JSON.stringify(r.badge), JSON.stringify({ name: 'Employee Name', role: 'Designation', id: 'Emp ID', photo: 'Picture' }));
  h.assert.equal(JSON.stringify(r.card), JSON.stringify({ name: 'Full name', role: 'Job title', phone: 'Mobile', email: 'E-mail' }));
  h.assert.equal(r.up.slice(0, 2).join(' '), 'A-0100 GV-1010');
};

cases['a list with no date: the date is left empty, the check names it and the unused column, sample words only when asked for'] = async ({ browser, base, h }) => {
  const page = await form(h, browser, base, 'certificate');
  await last(page);
  await page.click('.mk-many');
  await page.waitForSelector('.vx-drop input[type=file]', { state: 'attached', timeout: 30000 });
  await page.setInputFiles('.vx-drop input[type=file]', { name: 'class.csv', mimeType: 'text/csv', buffer: Buffer.from('Student Name,Class,Award Reason\nAnanya Rao,6B,for reading 10 books\nBen Hughes,6A,for kindness\n') });
  await page.waitForFunction(() => /2 rows/.test((document.querySelector('.vx-drop .vx-status') || {}).textContent || ''), null, { timeout: 20000 });
  await go(page);
  await page.waitForSelector('.vx-map-row');
  const note = await text(page, '.vx-view .vx-status');
  h.assert(/Not used: Class/.test(note) && /Left empty: Date awarded/.test(note), 'the match step says so: ' + note);
  const opts = await page.evaluate(() => [...document.querySelectorAll('.vx-map-row')].map((r) => [...r.querySelectorAll('option')].map((o) => o.textContent)).pop());
  h.assert(opts.some((o) => /^Keep the sample words: /.test(o)) && opts[0] === 'Leave empty', 'keeping the sample is its own choice: ' + opts.join(' | '));
  await go(page);
  await page.waitForSelector('.vx-gaps');
  const gaps = await text(page, '.vx-view');
  h.assert(/Not used from your list\s+Class/.test(gaps) && /Left empty on every one\s+Date awarded/.test(gaps) && !/nothing to fix/.test(gaps), gaps);
  /* the empty blank draws nothing: no sample date on the page */
  const drawn = await page.evaluate(async () => {
    const c = window.LEStudio, b = window.LEStudioVariables.bulk();
    const lay = c.scene.toJSON().layers.filter((l) => l.type === 'text' && /awarded/.test(l.text || ''))[0];
    const f = window.LE.variables.fillText(lay.text, b.rows[0].values, { blank: b.blank });
    return { text: typeof f === 'string' ? f : f && f.text, blank: b.blank };
  });
  h.assert.equal(String(drawn.text || '').trim(), '', 'the date is empty, not the sample: ' + JSON.stringify(drawn));
  /* asked for, the sample words stay and are named */
  await page.click('.vx-gaps button');
  await page.waitForSelector('.vx-map-row select');
  await page.evaluate(() => { const s = [...document.querySelectorAll('.vx-map-row select')].pop(); s.value = 'keep'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await go(page);
  await page.waitForSelector('.vx-gaps .is-sample');
  h.assert(/Date awarded/.test(await text(page, '.vx-gaps .is-sample')), 'the check names the sample words that would print');
  h.assert.noErrors(page);
};

cases['Clear takes the sample words only: what was typed on the maker\u2019s page stays, and Undo brings the sample back'] = async ({ browser, base, h }) => {
  /* What le-maker-page.js leaves when a name is typed on /business-card-maker/ (that page is only built at release). */
  const page = await h.open(browser, base, '/tools/', 'desktop');
  await page.evaluate(() => new Promise((ok) => { const s = document.createElement('script'); s.src = '../assets/js/le-profile.js'; s.onload = ok; document.head.appendChild(s); }));
  await page.evaluate(() => { window.LE.profile.remember('maker.businesscard', { name: 'Asha Verma' }); sessionStorage.setItem('le-maker-typed.businesscard', 'name'); });
  await page.goto(base + '/studio/?make=businesscard');
  await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form && window.LEStudioMakers.form(), null, { timeout: 60000 });
  await page.waitForSelector('.mk-clear');
  const val = () => page.evaluate(() => { const v = window.LEStudioMakers.form().values; return [v.name, v.role || '', v.email || '']; });
  const before = await val();
  h.assert(before[0] === 'Asha Verma' && before[1], 'a typed name over sample words: ' + before);
  h.assert(!/From last time/.test(await text(page, '.mk-field[data-key="name"]')), 'typed just now is not "From last time"');
  await page.click('.mk-clear');
  h.assert.equal(JSON.stringify(await val()), JSON.stringify(['Asha Verma', '', '']));
  await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Undo' && b.offsetParent && !b.closest('.st-top, header')).pop().click());
  h.assert.equal(JSON.stringify(await val()), JSON.stringify(before));
};

cases['numbered tickets with no spreadsheet: a live example, 1,000 without freezing, Cancel, and a real file'] = async ({ browser, base, h }) => {
  const page = await form(h, browser, base, 'ticket');
  await last(page);
  await page.waitForSelector('.mk-count');
  await page.fill('.mk-count input[type=number]', '100');
  h.assert(/A-0001 to A-0100/.test(await text(page, '.mk-count')), await text(page, '.mk-count'));
  await page.fill('.mk-count input[type=number]', '1000');
  await page.click('.mk-count-go');
  await page.waitForSelector('.vx-kinds', { timeout: 60000 });
  h.assert(/1,?000 tickets, A-0001 to A-1000/.test(await text(page, '.vx-view')), 'the run is spelled out');
  await go(page);
  await page.waitForFunction(() => /\d+ of 1,?000/.test((document.querySelector('.vx-progress') || {}).textContent || ''), null, { timeout: 60000 });
  /* the page keeps answering while it works */
  const lag = await page.evaluate(async () => { let worst = 0; for (let i = 0; i < 40; i++) { const t = performance.now(); await new Promise((r) => setTimeout(r, 0)); worst = Math.max(worst, performance.now() - t); } return worst; });
  h.assert(lag < 600, 'longest wait while making tickets: ' + Math.round(lag) + ' ms');
  await page.click('.vx-progress [data-a=cancel]');
  await page.waitForFunction(() => /Nothing was downloaded/.test(document.body.innerText), null, { timeout: 20000 });
  /* a short run downloads */
  await page.evaluate(() => window.LEStudioVariables.numbered({ key: 'no', start: 'A-0098', n: 3, noun: 'ticket' }));
  await page.waitForFunction(() => /A-0098 to A-0100/.test((document.querySelector('.vx-view') || {}).innerText || ''));
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), go(page)]);
  h.assert(/\.pdf$/.test(d.suggestedFilename()), d.suggestedFilename());
  h.assert.noErrors(page);
};

cases['Hindi, Tamil and Arabic: signs above and below the letters never touch the next line'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['makers', 'design']);
  await page.waitForFunction(() => window.LE.makers);
  const bad = await page.evaluate(async () => {
    const M = window.LE.makers, out = [];
    const words = { hi: ['अनन्या कृष्णमूर्ति', 'मुख्य संपादक', 'राष्ट्रीय हिंदी सम्मेलन'], ta: ['முத்துலட்சுமி கிருஷ்ணமூர்த்தி', 'நிறுவனர்', 'ஸ்ரீ மீனாட்சி இனிப்பு'], ar: ['عبد الرحمن المنصوري', 'المدير العام', 'مؤسسة النخيل'] };
    const D = () => M.modern;
    await M.ready(['businesscard']);
    if (D().letters('कृष्ण').join('|') !== 'कृ|ष्ण') out.push('letters: ' + D().letters('कृष्ण').join('|'));
    const m = M.get('businesscard');
    for (const k of Object.keys(words)) for (const st of ['initial', 'horizon', 'contour', 'tiles', 'accordion', 'wordmark']) {
      const w = words[k], r = await M.build('businesscard', { name: w[0], role: w[1], company: w[2], phone: '+91 98765 43210', email: 'namaste@annapurna.example' }, { style: st, size: m.sizes[0].id });
      const pg = r.pages[0], masks = [];
      for (const l of pg.layers.filter((x) => x.type === 'text' && !(x.fill && x.fill.type === 'solid'))) {
        const d = JSON.parse(JSON.stringify(pg)); d.layers = [JSON.parse(JSON.stringify(l))]; d.background = { type: 'none' };
        const cv = await M.renderPage(d, { images: {}, maxEdge: 700 }), p = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, q = new Uint8Array(cv.width * cv.height);
        for (let i = 0; i < q.length; i++) { let n = 0; for (let c = 0; c < 4; c++) n += Math.abs(p[i * 4 + c] - p[c]); if (n > 90) q[i] = 1; }
        masks.push([l.id, q, cv.width]); cv.width = 1;
      }
      for (let i = 0; i < masks.length; i++) for (let j = i + 1; j < masks.length; j++) {
        const A = masks[i][1], B = masks[j][1], W = masks[i][2]; let n = 0;
        for (let p = W; p < A.length - W; p++) if (A[p] && (B[p] || B[p + W] || B[p - W])) n++;
        if (n > 2) out.push(k + ' ' + st + ': ' + masks[i][0] + ' touches ' + masks[j][0]);
      }
    }
    return out;
  });
  h.assert(!bad.length, bad.join('\n'));
};

cases['phone: matches show right under the search box while typing, and the tick row is not cut'] = async ({ browser, base, h }) => {
  for (const [dir, q] of [['tools', 'visiting card'], ['photo', 'crop'], ['pdf', 'merge']]) {
    const page = await h.open(browser, base, '/' + dir + '/', 'small');
    await page.click('[data-hs-hq]');
    await page.keyboard.type(q, { delay: 30 });
    await page.waitForSelector('.hs-hits a');
    const r = await page.evaluate(() => { const i = document.querySelector('[data-hs-hq]').getBoundingClientRect(), a = document.querySelector('.hs-hits a').getBoundingClientRect(); return { top: i.top, gap: a.top - i.bottom, bottom: a.bottom, tall: a.height, wide: document.documentElement.scrollWidth, focus: document.activeElement.matches('[data-hs-hq]') }; });
    h.assert(r.top >= 0 && r.gap >= 0 && r.gap < 40 && r.bottom < 400 && r.tall >= 44 && r.wide <= 360 && r.focus, dir + ': ' + JSON.stringify(r));
    await page.keyboard.press('Escape');
    h.assert(await page.evaluate(() => !document.querySelector('.is-finding')), dir + ': Escape brings the page back');
    await page.context().close();
  }
  for (const u of ['unit-converter', 'color-converter', 'password-generator']) {
    const page = await h.open(browser, base, '/' + u + '/', 'small');
    const r = await page.evaluate(() => { const t = document.querySelector('.tl-trust'); return [t.scrollWidth, t.clientWidth]; });
    h.assert(r[0] <= r[1] + 1, u + ': the tick row fits, ' + r);
    await page.context().close();
  }
};

module.exports = cases;
