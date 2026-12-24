'use strict';
/* The background remover's own page (le-tool-remover.js): several photos at once, the named backgrounds, the white square for
   shops and the two downloads pinned on a phone. A mask is drawn here, so no model is needed. */
const fs = require('fs');
const path = require('path');
const ST = path.join(__dirname, '..', 'assets', 'photos', 'stock');
const cases = {};
async function remover(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/background-remover/', viewport || 'small', { acceptDownloads: true });
  await page.waitForFunction(() => !!window.LERemoverPage);
  await page.route('**/le-bgremove.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.LE.bgRemove = { shared: true, ready: Promise.resolve(), models: () => [{ id: 'u2netp', label: 'Quick', listed: true, tier: 'standard', downloadMB: 6 }], model: () => ({ id: 'u2netp', label: 'Quick', downloadMB: 6 }), isCached: () => Promise.resolve(true), recommend: () => 'u2netp', past: () => ({}), unload() {}, downloadSize: () => Promise.resolve({ bytes: 0 }),
    cutout: (cv) => { const m = document.createElement('canvas'); m.width = 400; m.height = 400; m.getContext('2d').fillRect(250, 100, 50, 100); return Promise.resolve({ mask: m, coverage: 0.1 }); } };` }));
  return page;
}
cases['white square: a 2000 px JPG, the product centred on pure white; the downloads stay at the bottom of a phone; backgrounds have names'] = async ({ browser, base, h }) => {
  const page = await remover(browser, base, h);
  await page.setInputFiles('.tw-drop input', path.join(ST, 'product-tech', 'product-tech-001.webp'));
  await page.waitForFunction(() => window.LERemoverPage.state().mask && !window.LERemoverPage.state().busy);
  await page.evaluate(() => document.querySelector('.tw-view').scrollIntoView({ block: 'start' }));
  await page.waitForSelector('.tw-bar', { state: 'visible' });
  const bar = await page.evaluate(() => [...document.querySelectorAll('.tw-bar button')].map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, r.height >= 44, r.bottom <= innerHeight, r.right <= innerWidth].join(); }).join('|'));
  h.assert.equal(bar, 'Download PNG,true,true,true|White square,true,true,true');
  const names = await page.evaluate(() => [...document.querySelectorAll('.tw-bgs button')].map((b) => { const r = b.getBoundingClientRect(); return b.innerText.trim() + (r.width >= 44 && r.height >= 44 ? '' : ' small'); }).join('|'));
  h.assert.equal(names, 'See-through|White|Black|Cream|Pale blue|Pink|Mint|Blurred|Your colour');
  await h.noOverflow(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-bar-sq]')]);
  h.assert.equal(dl.suggestedFilename(), 'product-tech-001-white-square.jpg');
  const b64 = fs.readFileSync(await dl.path()).toString('base64');
  const r = await page.evaluate(async (b) => {
    const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b)).blob()), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); const at = (x, y) => [].slice.call(g.getImageData(x, y, 1, 1).data, 0, 3).join();
    return { size: im.width + 'x' + im.height, corners: [at(0, 0), at(1999, 0), at(0, 1999), at(1999, 1999)], above: at(1000, 130), inside: at(1000, 190) };
  }, b64);
  h.assert.equal(r.size, '2000x2000'); h.assert(r.corners.every((c) => c === '255,255,255') && r.above === '255,255,255' && r.inside !== '255,255,255', JSON.stringify(r));
  await page.evaluate(() => window.LERemoverPage.setTool('erase'));
  h.assert(!(await page.isVisible('.tw-bar')), 'the bar is out of the way while painting');
  h.assert.noErrors(page);
};
cases['several photos: Do all opens Batch edit with them and Remove background on; one photo opens as before'] = async ({ browser, base, h }) => {
  const page = await remover(browser, base, h);
  const files = [path.join(ST, 'product-tech', 'product-tech-001.webp'), path.join(ST, 'product-luxury', 'product-luxury-033.webp')];
  await page.setInputFiles('.tw-drop input', files);
  h.assert(/You chose 2 photos/.test(await page.textContent('.tw-many')), 'asks first');
  await page.click('[data-one]');
  await page.waitForFunction(() => window.LERemoverPage.state().mask);
  h.assert(!(await page.isVisible('.tw-many')));
  await page.goto(base + '/background-remover/'); await page.waitForFunction(() => !!window.LERemoverPage);
  await page.setInputFiles('.tw-drop input', files);
  await page.click('[data-all]');
  await page.waitForFunction(() => window.LEStudioBatch && window.LEStudioBatch.isOpen() && window.LEStudioBatch.state().step === 2, null, { timeout: 30000 });
  const s = await page.evaluate(async () => ({ n: window.LEStudioBatch.state().items.length, cut: window.LEStudioBatch.state().make.cut, left: !!(await window.LE.store.get('handoff-batch')), url: location.search }));
  h.assert.equal(JSON.stringify([s.n, s.cut, s.left]), '[2,true,false]'); h.assert(!/from=/.test(s.url), s.url);
  h.assert.noErrors(page);
};
module.exports = cases;
