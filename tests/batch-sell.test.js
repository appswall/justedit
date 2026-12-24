'use strict';
/* Batch edit, "Do this to every photo" (le-studio-batch.js): Remove background, Auto light and Same shape. The remover is
   stood in for by a drawn mask, so no model is needed; the place on the page is checked in product-frame.test.js. */
const cases = {};
async function batch(browser, base, h, viewport, n) {
  const page = await h.open(browser, base, '/studio/?tool=batch', viewport || 'desktop');
  await page.waitForFunction(() => window.LEStudioBatch && window.LEStudioBatch.isOpen(), null, { timeout: 20000 });
  await page.evaluate(async (count) => {
    await window.LE.lazy('../assets/js/le-bgremove.js');
    const bg = window.LE.bgRemove;
    window.__cuts = 0; window.__unloads = 0;
    bg.downloadSize = () => Promise.resolve({ bytes: 6e6 });
    bg.isCached = () => Promise.resolve(false);
    bg.support = () => Promise.resolve({ status: 'ok' });
    bg.prefetch = (id, on) => { on({ loaded: 3e6, total: 6e6 }); return Promise.resolve(); };
    const un = bg.unload; bg.unload = function () { window.__unloads++; return un.apply(this, arguments); };
    bg.cutout = (cv, o) => new Promise((ok, no) => {
      const t = setTimeout(() => {
        window.__cuts++;
        const px = cv.getContext('2d').getImageData(2, 2, 1, 1).data;
        if (px[0] > 200 && px[1] < 60) { const e = new Error('none'); e.code = 'no-subject'; e.coverage = 0; no(e); return; }   /* the red photo */
        const m = document.createElement('canvas'); m.width = 200; m.height = 160;
        m.getContext('2d').fillStyle = '#fff'; m.getContext('2d').fillRect(120, 40, 40, 80);
        ok({ mask: m, coverage: 0.1 });
      }, window.__slow || 20);
      o.signal.addEventListener('abort', () => { clearTimeout(t); const e = new Error('Stopped'); e.name = 'AbortError'; no(e); });
    });
    const files = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas'); c.width = 1000; c.height = 800;
      const g = c.getContext('2d'); g.fillStyle = i === 1 ? '#e01010' : '#8a8f80'; g.fillRect(0, 0, 1000, 800); g.fillStyle = '#1d5fd0'; g.fillRect(600, 200, 200, 400);
      files.push(new File([await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95))], 'p' + i + '.jpg', { type: 'image/jpeg' }));
    }
    await window.LEStudioBatch.addFiles(files);
  }, n || 3);
  return page;
}
const done = (page) => page.waitForFunction(() => !window.LEStudioBatch.state().job && window.LEStudioBatch.state().items.some((i) => i.res), null, { timeout: 30000 });

cases['White background, square: one tap, then every photo is a centred 2000 px JPG; no subject keeps its background; the cut-out is made once'] = async ({ browser, base, h }) => {
  const page = await batch(browser, base, h, 'small');
  await page.evaluate(() => window.LEStudioBatch.step(1));
  await page.click('[data-job="white"]');
  await page.waitForFunction(() => /downloads 6 MB once/.test(document.querySelector('.bw-next').textContent));
  await h.noOverflow(page);
  const foot = await page.evaluate(() => { const r = document.querySelector('.bw-next').getBoundingClientRect(); return [r.left, r.right, r.height, innerWidth]; });
  h.assert(foot[0] >= 0 && foot[1] <= foot[3] && foot[2] >= 44, 'the button is on the screen: ' + foot);
  h.assert.equal(await page.evaluate(() => window.__cuts), 0, 'nothing runs before it is asked for');
  await page.click('.bw-next');
  await done(page);
  const r = await page.evaluate(async () => {
    const S = window.LEStudioBatch.state(), it = S.items[0], b = await createImageBitmap(it.res.blob), c = document.createElement('canvas');
    c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0);
    const at = (x, y) => [].slice.call(g.getImageData(x, y, 1, 1).data, 0, 3);
    return { size: S.items.map((i) => i.res.w + 'x' + i.res.h + i.res.fmt), corner: at(0, 0), mid: at(1000, 1000), top: at(1000, 175), above: at(1000, 125), kept: S.items.map((i) => !!i.res.kept), cuts: window.__cuts, unloads: window.__unloads, tile: document.querySelectorAll('.bw-rtile')[1].textContent };
  });
  h.assert.equal(r.size.join(), '2000x2000jpeg,2000x2000jpeg,2000x2000jpeg');
  h.assert.equal(r.corner.join(), '255,255,255');
  h.assert(r.mid[2] > 150 && r.mid[0] < 80 && r.top[0] < 80 && r.above.join() === '255,255,255', 'centred at 85 %: ' + JSON.stringify(r));
  h.assert.equal(r.kept.join(), 'false,true,false'); h.assert(/Background kept/.test(r.tile), r.tile);
  h.assert(r.unloads >= 1, 'the model leaves memory after the run');
  await page.evaluate(() => { window.LEStudioBatch.setMake({ shape: '4:5', on: 'clear' }); return window.LEStudioBatch.apply(); });
  await done(page);
  const r2 = await page.evaluate(() => ({ cuts: window.__cuts, out: window.LEStudioBatch.state().items.map((i) => i.res.w + 'x' + i.res.h + i.res.fmt).join(), names: Object.values(window.LEStudioBatch.names()).join() }));
  h.assert.equal(r2.cuts, r.cuts, 'another shape does not cut again');
  h.assert.equal(r2.out, '1600x2000png,1600x2000jpeg,1600x2000png', 'see-through is a PNG'); h.assert(/p0\.png/.test(r2.names), r2.names);
  h.assert.noErrors(page);
};

cases['the review shows each photo itself while it waits, not a grey JPEG tile'] = async ({ browser, base, h }) => {
  const page = await batch(browser, base, h, 'small', 5);
  await page.evaluate(() => { window.__slow = 60000; window.LEStudioBatch.step(1); });
  await page.click('[data-job="white"]');
  await page.click('.bw-next');
  await page.waitForFunction(() => document.querySelectorAll('.bw-rtile').length === 5 && document.querySelectorAll('.bw-rtile .bw-ph').length === 0, null, { timeout: 15000 });
  h.assert.equal(await page.evaluate(() => window.LEStudioBatch.state().items.filter((i) => i.res).length), 0, 'none is made yet');
  h.assert.noErrors(page);
};

cases['Fix cut-out: the brush erases, Undo takes it back, and only that photo is made again'] = async ({ browser, base, h }) => {
  const page = await batch(browser, base, h, 'phone');
  await page.evaluate(() => { window.LEStudioBatch.setMake({ cut: true, shape: '1:1' }); return window.LEStudioBatch.apply(); });
  await done(page);
  await page.evaluate(() => { window.__first = window.LEStudioBatch.state().items.map((i) => i.res.blob); window.LEStudioBatch.openTouch(0); });
  await page.waitForSelector('.bw-touch .bw-canvas[data-ready]');
  await page.click('[data-f="erase"]');
  const b = await (await page.$('.bw-view')).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  const mid = () => page.evaluate(() => { const c = document.querySelector('.bw-touch .bw-canvas'); return [].slice.call(c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data, 0, 3); });
  const solid = await mid();
  const stroke = async () => { await page.mouse.move(x - 40, y); await page.mouse.down(); await page.mouse.move(x, y); await page.mouse.move(x + 40, y); await page.mouse.up(); await page.waitForTimeout(120); };
  await stroke();
  h.assert((await mid())[0] > solid[0] + 60, 'erased: ' + solid + ' > ' + await mid());
  await page.click('[data-f="undo"]'); await page.waitForTimeout(120);
  h.assert.equal((await mid()).join(), solid.join(), 'undone');
  await stroke();
  await page.evaluate(() => window.LEStudioBatch.closeTouch());
  await page.waitForFunction(() => !window.LEStudioBatch.state().job && window.LEStudioBatch.state().items[0].res.blob !== window.__first[0]);
  h.assert(await page.evaluate(() => window.LEStudioBatch.state().items[2].res.blob === window.__first[2] && window.__cuts === 3), 'the others are kept');
  h.assert.noErrors(page);
};

cases['Same shape without a cut-out, Auto for each photo, Cancel stops at once; switches off leave the photo as it was'] = async ({ browser, base, h }) => {
  const page = await batch(browser, base, h);
  const run = (m) => page.evaluate(async (mk) => { window.LEStudioBatch.setMake(mk); await window.LEStudioBatch.apply(); return window.LEStudioBatch.state().items.map((i) => i.res.w + 'x' + i.res.h).join(); }, m);
  h.assert.equal(await run({ shape: '1:1', fit: 'fit' }), '1000x1000,1000x1000,1000x1000');
  h.assert.equal(await run({ fit: 'fill' }), '800x800,800x800,800x800');
  h.assert.equal(await run({ shape: 'original', auto: true }), '1000x800,1000x800,1000x800');
  h.assert.equal(await run({ auto: false }), '1000x800,1000x800,1000x800');
  h.assert.equal(await page.evaluate(() => window.__cuts), 0);
  const ms = await page.evaluate(async () => {
    window.__slow = 5000; window.LEStudioBatch.setMake({ cut: true }); const p = window.LEStudioBatch.apply();
    await new Promise((r) => setTimeout(r, 700)); const t = performance.now(); window.LEStudioBatch.cancel(); await p; return performance.now() - t;
  });
  h.assert(ms < 300, 'cancel took ' + ms + ' ms');
  h.assert.noErrors(page);
};
cases['a poor cut-out says "Check this one" and why, with a shape and without; a clean one and a photo trimmed to its product do not'] = async ({ browser, base, h }) => {
  const page = await batch(browser, base, h, 'phone', 1);
  const why = (draw, shape) => page.evaluate(async ([src, sh]) => {
    const B = window.LEStudioBatch, it = B.state().items[0];
    const m = document.createElement('canvas'); m.width = 500; m.height = 400;
    const g = m.getContext('2d'); g.fillStyle = '#fff'; new Function('g', src)(g);
    it.mask = await new Promise((r) => m.toBlob(r, 'image/png'));
    B.setMake({ cut: true, shape: sh }); B.state().ranKey = ''; it.res = null;
    await B.apply(); B.step(3);
    const c = document.querySelector('.bw-rtile'), w = c.querySelector('.bw-why');
    return [(c.querySelector('em') || {}).textContent || '', w ? w.textContent : '', document.querySelector('.bw-rsum p').textContent.split(' · ')[0]].join('|');
  }, [draw, shape]);
  const cut = 'The product is cut off at the edge of the photo.', bad = (t) => 'Check this one|' + t + '|1 to check';
  for (const shape of ['original', '1:1']) {
    h.assert.equal(await why('g.fillRect(150, 100, 150, 200)', shape), '||1 photo ready', 'clean, ' + shape);
    h.assert.equal(await why('g.fillRect(4, 4, 200, 392); g.fillRect(200, 0, 100, 400); g.fillRect(0, 150, 500, 100)', shape), '||1 photo ready', 'trimmed close, ' + shape);
    h.assert.equal(await why('g.fillRect(100, 100, 100, 200); g.fillRect(300, 100, 100, 200)', shape), '||1 photo ready', 'a pair, ' + shape);
    h.assert.equal(await why('g.fillRect(300, 100, 200, 200)', shape), bad(cut), 'one edge, ' + shape);
    h.assert.equal(await why('g.globalAlpha = 0.6; g.fillRect(150, 100, 150, 200)', shape), bad('Parts of the product look faded.'), 'faded, ' + shape);
    h.assert.equal(await why('[[40, 40], [240, 40], [40, 240], [240, 240]].forEach((p) => g.fillRect(p[0], p[1], 90, 90))', shape), bad('Only loose pieces were kept.'), 'pieces, ' + shape);
    h.assert.equal(await why('g.fillRect(200, 200, 40, 40)', shape), bad('Very little of the photo was kept.'), 'little, ' + shape);
    h.assert.equal(await why('g.fillRect(10, 10, 480, 380)', shape), bad('Nearly all of the photo was kept.'), 'most, ' + shape);
  }
  await h.noOverflow(page);
  h.assert.noErrors(page);
};
module.exports = cases;
