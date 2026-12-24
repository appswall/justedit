'use strict';
/* What the Design Studio's pictures cost in memory (docs/ANIMATION-LOAD.md "Memory"): canvases and ImageBitmaps on the page,
   counted by h.countCanvases (tests/lib/harness.js), with generated 12 MP photos on a 390 x 844 phone. Every case prints the
   live and the peak megabytes and has a written budget. Budgets are for canvas bytes only, never for the process, which
   changes from run to run. Not counted: canvases inside workers and the pictures an <img> holds.
   A budget goes down when the code gets better. It never goes up to make a change pass. */
const cases = {};
const MP12 = 45.8;   /* one 4000 x 3000 picture, MB */

/* MB. Measured on 23 December 2026 with some room over it; "rise" budgets are over the resting level of the same page. */
const BUDGET = {
  oneRest: 55, oneDownload: 60, oneAfter: 10,
  eightRest: 455, eightDownload: 60, eightAfter: 10, layer: 10, hidden: 75, shownPeak: 60,
  strip: 10, stripAfter: 5,
  pagesRest: 415, pdf: 120
};
let photo = null;    /* the photo's bytes (base64), made once per process */
async function photoBytes(browser, base, h) {
  if (!photo) photo = require('fs').readFileSync(await h.makeJpeg(browser, base, 4000, 3000, 'je-memory-12mp-' + process.pid + '.jpg')).toString('base64');
  return photo;
}
/* A studio on a phone of `mem` GB with this design open. shape: { pages: n, photos: n on each page, text: true }.
   Every photo is its own file (two bytes after the end of the JPEG differ), so nothing is shared. */
async function studio(browser, base, h, mem, shape) {
  const bytes = await photoBytes(browser, base, h);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript((m) => {
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => m, configurable: true });
    window.LE_LOAD_NO_WARM = true;
    try { localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-studio-coach', 'done'); } catch (e) { /* storage blocked */ }
  }, mem);
  await h.countCanvases(ctx);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async ([b64, o]) => {
    const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), assets = {}, pages = [];
    for (let p = 0; p < o.pages; p++) {
      const layers = [];
      for (let i = 0; i < o.photos; i++) {
        const m = await LE.project.putAsset({ blob: new Blob([u, new Uint8Array([p, i, 7])], { type: 'image/jpeg' }), name: 'p' + p + '-' + i + '.jpg', type: 'image/jpeg', width: 4000, height: 3000 });
        assets[m.id] = m;
        layers.push({ type: 'image', id: 'im' + p + '-' + i, src: m.id, x: (i % 2) * 540, y: (i >> 1) * 340, w: 520, h: 330, crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.7 }, adjust: i === 2 ? { contrast: 20 } : {} });
      }
      layers.push({ type: 'text', id: 'tx' + p, text: 'Sale today', x: 60, y: 1100, w: 900, h: 120, size: 80, font: 'Inter', weight: 700 });
      pages.push({ v: 1, width: 1080, height: 1350, background: { type: 'color', color: '#ffffff' }, layers });
    }
    const pr = LE.project.create({ name: 'Memory', width: 1080, height: 1350, pages, assets });
    await LE.project.save(pr);
    await LEStudio.openProject(pr.id);
  }, [bytes, shape]);
  await ready(page);
  await page.waitForTimeout(1500);   /* the strip's first pictures, the autosave */
  return page;
}
/* Every photo of the open page has its picture for the screen. */
const ready = (page) => page.waitForFunction(() => { const s = window.LEStudio.scene, l = s.layers().filter((x) => x.type === 'image'); return l.every((x) => { const c = s._imageCache[x.id]; return c && c.canvas && !c.draft; }); }, null, { timeout: 40000 });
/* Runs fn(page) from rest. { rest, peak, rise, after }: MB at rest, at the highest, how much that is above rest, and how far
   above rest it stays afterwards, before any clean-up is forced. */
async function measure(page, h, name, act) {
  await h.collect(page);
  const rest = (await h.canvasMB(page, true)).live;
  await act();
  const end = await h.canvasMB(page);
  const r = { rest, peak: end.peak, rise: Math.round((end.peak - rest) * 10) / 10, after: Math.round((end.live - rest) * 10) / 10 };
  console.log('    memory: ' + name + ': rest ' + r.rest + ' MB, peak ' + r.peak + ' MB (+' + r.rise + '), after ' + (r.after < 0 ? '' : '+') + r.after + ' MB');
  return r;
}
const within = (h, name, got, max) => h.assert(got <= max, name + ': ' + got + ' MB, budget ' + max + ' MB');
/* The real Download, without the file dialog. */
const download = (page, o) => page.evaluate((x) => window.LEStudio.exportImage(Object.assign({ dryRun: true }, x)).then((b) => new Promise((r) => setTimeout(() => r(b && b.size), 300))), o);

cases['one photo of 12 MP on a 2 GB phone: at rest, and while it is downloaded'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 2, { pages: 1, photos: 1 });
  const m = await measure(page, h, 'one photo, download', async () => { h.assert(await download(page, { format: 'jpeg' }) > 10000, 'a file was made'); });
  within(h, 'at rest', m.rest, BUDGET.oneRest);
  within(h, 'more while downloading', m.rise, BUDGET.oneDownload);
  within(h, 'kept after the download', m.after, BUDGET.oneAfter);
  h.assert.noErrors(page);
};

cases['eight photos on a page (4 GB phone): at rest, a download, one layer as a picture, and the tab hidden then shown'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 4, { pages: 1, photos: 8 });
  const m = await measure(page, h, '8 photos, download', async () => { h.assert(await download(page, { format: 'jpeg' }) > 10000, 'a file was made'); });
  within(h, 'at rest', m.rest, BUDGET.eightRest);
  within(h, 'more while downloading', m.rise, BUDGET.eightDownload);
  within(h, 'kept after the download, with no clean-up forced', m.after, BUDGET.eightAfter);
  const one = await measure(page, h, 'one text layer as a picture', () => page.evaluate(() => window.LEStudio.scene.exportLayer('tx0', 1).then((c) => c.width)));
  within(h, 'one text layer as a picture', one.rise, BUDGET.layer);
  /* Hidden for a while, the memory guard (le-pwa.js) lets the drawn pictures go; shown again, they are made again. */
  await page.waitForFunction(() => window.LEPwa && window.LEPwa.releaseMemory, null, { timeout: 15000 });
  const rest = m.rest;
  await page.evaluate(() => { window.LEPwa.releaseMemory(); });
  await h.collect(page);
  const hidden = (await h.canvasMB(page, true)).live;
  await page.evaluate(() => window.LEPwa.restoreMemory());
  await ready(page);
  const back = await h.canvasMB(page);
  await h.collect(page);
  const shown = (await h.canvasMB(page)).live;
  console.log('    memory: 8 photos, hidden ' + hidden + ' MB, shown again ' + shown + ' MB (peak ' + back.peak + ')');
  within(h, 'hidden, more than the photos themselves', hidden - 8 * MP12, BUDGET.hidden);
  within(h, 'shown again, more than before', shown - rest, 10);
  within(h, 'the peak on the way back, more than at rest', back.peak - rest, BUDGET.shownPeak);
  h.assert.noErrors(page);
};

cases['two pages with four photos each: moving a word updates the page strip'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 4, { pages: 2, photos: 4 });
  const m = await measure(page, h, 'an edit in a design of 2 pages', async () => {
    const pic = () => page.evaluate(() => document.querySelector('#sx-pages .sxp-item.is-current .sxp-img').src);
    const before = await pic();
    await page.evaluate(() => window.LEStudio.scene.update('tx0', { x: 90 }));
    await page.waitForFunction((b) => document.querySelector('#sx-pages .sxp-item.is-current .sxp-img').src !== b, before, { timeout: 20000 });
  });
  within(h, 'more while the strip updates', m.rise, BUDGET.strip);
  within(h, 'kept after', m.after, BUDGET.stripAfter);
  h.assert.noErrors(page);
};

cases['eight pages with a photo each: the PDF of every page'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 4, { pages: 8, photos: 1 });
  const m = await measure(page, h, '8 pages, PDF', async () => { h.assert(await download(page, { format: 'pdf', pages: 'all' }) > 10000, 'a file was made'); });
  within(h, 'at rest', m.rest, BUDGET.pagesRest);
  within(h, 'more while the PDF is made', m.rise, BUDGET.pdf);
  h.assert.noErrors(page);
};
module.exports = cases;
