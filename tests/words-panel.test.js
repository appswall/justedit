/* "Change the words" (le-studio-words.js): one list of a design's texts, filled in from the business profile. */
const cases = {};
async function open(browser, base, h, vp, profile, init) {
  const page = await h.open(browser, base, '/studio/', vp);
  if (init) { await page.addInitScript(init); await page.reload({ waitUntil: 'networkidle' }); }
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['templates']);
  await page.evaluate(() => { window.LE.templates.apply('tr-pest-new-customer', 'new'); });
  await page.waitForSelector('.sx-toast-act', { timeout: 20000 });
  if (profile) await page.evaluate((p) => window.LE.modules.need('profile').then(() => { window.LE.profile.set(p); }), profile);
  return page;
}
const texts = (page) => page.evaluate(() => window.LEStudio.scene.layers().filter((l) => l.type === 'text').map((l) => l.text));
for (const vp of ['small', 'desktop']) {
  cases[vp + ': the message after a template opens leads to every text in order, typing changes the page, Enter goes on; nothing loads before'] = async ({ browser, base, h }) => {
    const page = await open(browser, base, h, vp);
    const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').filter((r) => /studio-words|le-profile/.test(r.name)).length);
    h.assert.equal(await loaded(), 0, 'nothing fetched yet');
    h.assert(/Change the words/.test(await page.locator('.sx-toast-act').innerText()), 'the message offers it');
    await page.locator('.sx-toast-act').click();
    await page.waitForSelector('.sx-wd-in');
    await page.waitForTimeout(700);
    const f = await page.evaluate(() => [...document.querySelectorAll('.sx-wd-f')].filter((n) => !n.closest('details:not([open])')).map((n) => { const t = n.querySelector('textarea'), r = t.getBoundingClientRect(); return { label: n.querySelector('label').textContent, v: t.value, h: r.height, fs: parseFloat(getComputedStyle(t).fontSize), w: r.right <= innerWidth }; }));
    h.assert.equal(f.length, 9, 'the nine texts, not the numbers: ' + JSON.stringify(f));
    h.assert(f.every((x) => x.h >= 44 && x.fs >= 16 && x.w), 'finger sized, no zoom: ' + JSON.stringify(f));
    h.assert.equal(f[0].label, 'Business name');
    h.assert(f.some((x) => x.label === 'Phone' && x.v === '(555) 016-2203') && f.some((x) => x.label === 'Website' && x.v === 'sentinelhomepest.com'), 'named by what they are: ' + f.map((x) => x.label));
    const head = page.locator('.sx-wd-in').nth(f.findIndex((x) => /off your first/.test(x.v)));
    await head.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('Grand Diwali clearance sale now on for every home in the city');
    await page.waitForTimeout(200);
    const l = await page.evaluate(() => { const c = window.LEStudio, x = c.scene.layers().find((y) => /Diwali/.test(y.text || '')); return { size: x.size, max: x.maxSize, long: c.scene.wordsTooLong(x), said: [...document.querySelectorAll('.sx-wd-long')].some((n) => !n.hidden), ring: !!document.querySelector('.sx-wd-ring') }; });
    h.assert(l.size < l.max && !l.long && !l.said && l.ring, 'on the page, inside its place, outlined: ' + JSON.stringify(l));
    await page.keyboard.type(' and every village around it, all week long, '.repeat(12));
    await page.waitForTimeout(200);
    h.assert(await head.evaluate((t) => !t.parentNode.querySelector('.sx-wd-long').hidden), 'far too long: it says so under the field');
    const at = await page.evaluate(() => document.activeElement.id);
    await page.keyboard.press('Enter');
    h.assert((await page.evaluate(() => document.activeElement.id)) !== at && /wd-/.test(await page.evaluate(() => document.activeElement.id)), 'Enter goes to the next text');
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(200);
    h.assert(/off your first/.test((await texts(page)).join()) && /off your first/.test(await head.inputValue()), 'one undo for the typing, and the list follows');
    h.assert.noErrors(page);
  };
}
/* Typing on an upright phone: the page stays in view, half above and half sheet, whichever way the keyboard takes room. */
for (const kind of ['android', 'iphone']) {
  cases['typing on an upright phone keeps the sheet at half and the text in view above it (' + kind + ')'] = async ({ browser, base, h }) => {
    /* Safari's keyboard only shortens visualViewport; Android's shortens the window */
    const page = await open(browser, base, h, 'small', null, kind === 'iphone' && (() => {
      const t = new EventTarget(); let kb = 0;
      const fake = { get height() { return innerHeight - kb; }, get width() { return innerWidth; }, offsetTop: 0, offsetLeft: 0, scale: 1, addEventListener: t.addEventListener.bind(t), removeEventListener: t.removeEventListener.bind(t) };
      Object.defineProperty(window, 'visualViewport', { get: () => fake, configurable: true });
      window.__kb = (px) => { kb = px; t.dispatchEvent(new Event('resize')); };
    }));
    await page.locator('.sx-toast-act').click();
    await page.waitForSelector('.sx-wd-in');
    await page.waitForTimeout(700);
    const i = await page.evaluate(() => [...document.querySelectorAll('.sx-wd-in')].findIndex((t) => /off your first/.test(t.value)));
    await page.locator('.sx-wd-in').nth(i).tap();
    await page.waitForTimeout(500);
    if (kind === 'android') await page.setViewportSize({ width: 360, height: 420 });
    else await page.evaluate(() => window.__kb(320));
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const c = window.LEStudio, f = document.activeElement.getBoundingClientRect(), p = document.querySelector('#sx-panel').getBoundingClientRect(), t = c.scene.screenRect(document.activeElement.getAttribute('data-id'));
      return { sheet: c.S.sheet, panel: p.top, bottom: p.bottom, field: [f.top, f.bottom], text: [t.top, t.bottom], head: document.querySelector('#sx-head').getBoundingClientRect().bottom };
    });
    const msg = JSON.stringify(r);
    h.assert(r.sheet === 'half' && r.panel > 160 && r.panel < 260, 'about half of the 420 px above the keyboard: ' + msg);
    h.assert(r.text[0] >= r.head - 1 && r.text[1] <= r.panel, 'the text being typed is above the sheet: ' + msg);
    h.assert(r.field[0] >= r.panel && r.field[1] <= 421, 'the field is above the keyboard: ' + msg);
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(500);
    h.assert(await page.locator('.sx-tabs').isVisible(), 'the bars are back when typing ends');
    h.assert.noErrors(page);
  };
}
cases['Use my business details fills only what is certain, as one undo step; the page toolbar opens the list too'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, 'small', { name: 'Test Bakery', phone: '+44 20 7946 0999', website: 'https://testbakery.example.com/', email: 'hi@testbakery.example.com' });
  await page.evaluate(() => { window.LEStudio.scene.select([]); });
  await page.waitForTimeout(400);
  await page.locator('#sx-tool [data-cmd=words]').click();
  const before = await texts(page);
  await page.locator('.sx-wd-fill').click();
  await page.waitForTimeout(300);
  const t = await texts(page);
  h.assert(t.includes('Test Bakery') && t.includes('+44 20 7946 0999') && t.includes('testbakery.example.com'), t.join(' | '));
  h.assert.equal(t.filter((x, i) => x !== before[i]).length, 3, 'nothing else changed');
  h.assert(/Filled in 3 of 9 texts\. Check the rest\./.test(await page.locator('#sx-toast, .toast.is-on').first().innerText()), 'it says how many');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await texts(page)).join(), before.join(), 'one undo');
  h.assert.noErrors(page);
};
cases['what counts as a phone number, a web address and a name'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, 'desktop');
  const r = await page.evaluate(async () => {
    await LE.modules.need('words');
    const w = window.LEStudioPanels._words, d = (t, id) => w.details(t, id).map((x) => x.kind + ':' + x.text).join();
    const me = { name: 'Asha & Co', phone: '01234 567890', website: 'asha.example.com', email: 'a@asha.example.com' };
    return { date: d('20 12 2027') + d('12-12-2027') + d('2026 - 2027') + d('£10 000 000') + d('8am - 1pm'), foot: d('northlineauto.com  ·  (555) 013-7712', 'foot-r'), mail: d('hello@sundaybakery.se'), code: d('fetch.io', 'bgcode-1'),
      m: w.matches([{ id: 'foot', text: 'NORTHLINEAUTO.COM · (555) 013-7712' }, { id: 'x', text: 'Northline Auto' }, { id: 'h1', text: 'Sale' }], me) };
  });
  h.assert.equal(r.date + r.code, '', 'dates, sums, times and code are left alone');
  h.assert.equal(r.foot, 'website:northlineauto.com,phone:(555) 013-7712');
  h.assert.equal(r.mail, 'email:hello@sundaybakery.se');
  h.assert.equal(JSON.stringify(r.m), JSON.stringify({ foot: 'ASHA.EXAMPLE.COM · 01234 567890', x: 'Asha & Co' }));
};
module.exports = cases;
