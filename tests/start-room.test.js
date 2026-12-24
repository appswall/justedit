'use strict';
/* What left the first load on 23 December 2026 (docs/LOADING.md "Room at the start"), pressed at once on a slow line: a look
   on a phone before the effect renderer is in, the site's search window, the start screen's results page. Each waits with
   something on screen, does what was asked once, and can be tried again after a failed download.
   LE_SHOTS=<folder> keeps a picture of each wait and result. */
const path = require('path');
const cases = {};
const shot = (page, name) => (process.env.LE_SHOTS ? page.screenshot({ path: path.join(process.env.LE_SHOTS, name + '.png') }) : null);
/* Holds back the files that match until release(); fail: they do not arrive at all while true. */
async function hold(page, re) {
  const g = { fail: false, asked: 0 };
  let open;
  const gate = new Promise((ok) => { open = ok; });
  g.release = () => open();
  await page.route(re, async (r) => {
    g.asked++;
    if (g.fail) { r.abort().catch(() => {}); return; }
    await gate;
    r.continue().catch(() => {});
  });
  return g;
}

cases['phone: editing starts without the effect renderer; a look pressed before it is in waits with its loading shape, is drawn when it arrives, and is one undo step'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { window.LE_PHONE_GATE = true; window.LE_LOAD_NO_WARM = true; });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push('pageerror: ' + e.message));
  const fx = await hold(p, /\/assets\/js\/fx\//);
  await p.goto(base + '/studio/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.LE && LE.phoneGate && LE.phoneGate.state().phase === 'done', null, { timeout: 60000 });
  h.assert(await p.evaluate(() => !(LE.fx && LE.fx.register)), 'editing is open and the renderer is not in');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-s=open]')]);
  await fc.setFiles(h.PHOTO(1));
  await p.waitForFunction(() => { const s = LEStudio.scene, l = s.layers()[0], c = l && s._imageCache[l.id]; return c && c.canvas; }, null, { timeout: 30000 });
  await p.evaluate(() => { LEStudio.scene.select([LEStudio.scene.layers()[0].id]); });
  await h.openPanel(p, 'filters');
  await p.waitForSelector('#sx-panel-body .lk-card');
  const colour = () => p.evaluate(() => { const s = LEStudio.scene, c = s._imageCache[s.layers()[0].id].canvas, o = document.createElement('canvas'); o.width = o.height = 8; const x = o.getContext('2d'); x.drawImage(c, 0, 0, 8, 8); return [...x.getImageData(0, 0, 8, 8).data].join(); });
  const plain = await colour();
  await p.locator('#sx-panel-body .lk-card[data-look]').nth(1).click();
  const looks = () => p.evaluate(() => (LEStudio.scene.layers()[0].fx || []).filter((e) => /^look\./.test(e.id)).length);
  h.assert(await looks() > 0, 'the look is on the photo at once');
  h.assert.equal(await p.locator('#sx-panel-body .lk-card.is-ready').count(), 0, 'its cards still show their loading shape');
  await shot(p, 'phone-look-waiting');
  fx.release();
  await p.waitForSelector('#sx-panel-body .lk-card.is-ready', { timeout: 30000 });
  await p.waitForFunction((was) => { const s = LEStudio.scene, e = s._imageCache[s.layers()[0].id]; if (!e || !e.canvas) return false; const o = document.createElement('canvas'); o.width = o.height = 8; const x = o.getContext('2d'); x.drawImage(e.canvas, 0, 0, 8, 8); return [...x.getImageData(0, 0, 8, 8).data].join() !== was; }, plain, { timeout: 30000 });
  await shot(p, 'phone-look-drawn');
  await p.evaluate(() => LEStudio.scene.undo());
  h.assert.equal(await looks(), 0, 'one undo takes the look off');
  h.assert.equal(p.errors.join(' | '), '', 'no errors');
  await ctx.close();
};

cases['site search pressed twice before its files are in opens once, ready to type; after a failed download the next press works'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push('pageerror: ' + e.message));
  const s = await hold(p, /le-site-search\.(js|css)/);
  s.fail = true;
  await p.goto(base + '/tools/', { waitUntil: 'load' });
  await p.waitForSelector('[data-search]');
  await p.keyboard.press('/');
  await p.waitForFunction(() => /Search did not download/.test((document.querySelector('.toast') || {}).textContent || ''));
  h.assert.equal(await p.locator('dialog.le-sx').count(), 0, 'nothing half open');
  await shot(p, 'site-search-failed');
  s.fail = false;
  await p.locator('[data-search]:visible').first().click();
  await p.keyboard.press('Control+k');
  await shot(p, 'site-search-waiting');
  s.release();
  await p.waitForSelector('dialog.le-sx[open]');
  await p.keyboard.type('gradient');
  await p.waitForSelector('dialog.le-sx .sx-body a');
  h.assert.equal(await p.locator('dialog.le-sx').count(), 1, 'one window');
  h.assert.equal(await p.inputValue('dialog.le-sx input'), 'gradient', 'the field had the focus');
  h.assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('dialog.le-sx')).borderRadius), '28px', 'its styles were there first');
  await shot(p, 'site-search-open');
  h.assert.equal(p.errors.join(' | '), '', 'no errors');
  await ctx.close();
};

cases['start screen search: the results page opens at once with row shapes, says when it did not download, and Try again brings the results'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const s = await hold(page, /le-studio-home-results\.js/);
  s.fail = true;
  await page.waitForSelector('.sh-search input');
  await page.evaluate(() => { window.LE_LOAD_NO_WARM = true; });
  await page.fill('.sh-search input', 'launch');
  await page.press('.sh-search input', 'Enter');
  await page.waitForSelector('.sh-sr-body [role=alert] button');
  h.assert.equal(await page.textContent('#sh-sr-title'), 'Results for “launch”');
  await shot(page, 'home-results-failed');
  s.fail = false;
  await page.click('.sh-sr-body [role=alert] button');
  await page.waitForSelector('.sh-sr-body [aria-busy] .sh-sr-sk');
  h.assert.equal(await page.textContent('.sh-sr-n'), 'Searching…');
  await shot(page, 'home-results-waiting');
  s.release();
  await page.waitForSelector('.sh-sr-sec[data-g="templates"] .sh-tpl', { timeout: 30000 });
  h.assert.equal(await page.locator('.sh-sr-body > .sh-sr-rows[aria-busy]').count(), 0, 'the shapes are gone');
  await page.waitForTimeout(300);
  await shot(page, 'home-results-open');
};

module.exports = cases;
