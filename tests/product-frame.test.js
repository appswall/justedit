'use strict';
/* Ready to sell (le-subject-frame.js): the sums themselves, and the Design Studio's four pictures under Remove background.
   The masks are drawn here, so no model is needed. Batch edit: batch-sell.test.js; the remover page: remover-sell.test.js;
   the command line: cli-cutout.test.js. */
const path = require('path');
const F = require(path.join(__dirname, '..', 'assets', 'js', 'le-subject-frame.js'));
const cases = {};
const near = (h, a, b, tol, what) => h.assert(Math.abs(a - b) <= tol, what + ': ' + a + ' is not within ' + tol + ' of ' + b);

function mask(w, hgt, boxes) {
  const a = new Uint8Array(w * hgt);
  boxes.forEach(([x, y, bw, bh, v]) => { for (let j = y; j < y + bh; j++) for (let i = x; i < x + bw; i++) a[j * w + i] = v || 255; });
  return a;
}

cases['the sums: specks ignored, a strap kept, a cut-off side stays at the edge, a trimmed picture is centred, turned photos'] = async ({ h }) => {
  const photo = { w: 1200, h: 1600 }, page = { photo, width: 2000, height: 2000 };
  let m = F.measure(mask(300, 400, [[180, 100, 60, 150], [5, 5, 6, 6], [200, 90, 2, 6]]), 300, 400);
  h.assert.equal(JSON.stringify([m.x * 300, m.y * 400, m.w * 300, m.h * 400].map(Math.round)), '[180,90,60,160]', 'a speck is left out, a strap over a small gap is in');
  h.assert.equal(m.ignored, 1);
  let p = F.place(m, page);
  h.assert.equal(p.subject.h, 1700, 'the longer side fills 85 %');
  near(h, p.subject.x + p.subject.w / 2, 1000, 0.01, 'middle across'); near(h, p.subject.y + p.subject.h / 2, 1000, 0.01, 'middle down');
  h.assert(p.enlarged && !p.touches.length, 'more than twice its pixels is said');
  /* the same product in a photo turned by a quarter lies across the page, centred */
  p = F.place(m, Object.assign({ rotation: 90 }, page));
  h.assert.equal(p.subject.w, 1700); near(h, p.subject.y + p.subject.h / 2, 1000, 0.01, 'turned: middle down');
  m = F.measure(mask(300, 400, [[180, 100, 60, 300]]), 300, 400);
  p = F.place(m, page);
  h.assert.equal(p.touches.join(), 'bottom'); near(h, p.y + p.h, 2000, 0.01, 'the photo edge is the page edge');
  p = F.place(m, Object.assign({ rotation: 90 }, page));
  h.assert.equal(p.touches.join(), 'left', 'a clockwise turn takes the bottom to the left'); near(h, p.subject.x, 0, 0.01, 'turned: against the left side');
  p = F.place(F.measure(mask(300, 400, [[0, 0, 300, 400]]), 300, 400), page);
  h.assert(!p.touches.length && p.subject.h === 1700, 'a picture trimmed to the product gets its space');
  /* the same mask at another size, as floats or as RGBA gives the same box */
  const f = new Float32Array(300 * 400), rgba = new Uint8Array(300 * 400 * 4), src = mask(300, 400, [[60, 80, 120, 200]]);
  src.forEach((v, i) => { f[i] = v / 255; rgba[i * 4 + 3] = v; });
  const box = (x) => JSON.stringify([x.x, x.y, x.w, x.h]);
  h.assert.equal(box(F.measure(f, 300, 400)), box(F.measure(src, 300, 400))); h.assert.equal(box(F.measure(rgba, 300, 400, { rgba: true })), box(F.measure(src, 300, 400)));
  h.assert.equal(F.measure(new Uint8Array(100), 10, 10), null, 'nothing kept');
  h.assert.equal(F.preset('nope'), null);
};

/* A photo of 1000 x 1250 with a blue product off to the right, cut out with a drawn mask. */
async function cutOut(browser, base, h, viewport) {
  const page = await h.open(browser, base, '/studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 1250;
    const g = c.getContext('2d');
    g.fillStyle = '#c9b7a0'; g.fillRect(0, 0, 1000, 1250); g.fillStyle = '#1d5fd0'; g.fillRect(600, 300, 250, 600);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
    await window.LEStudio.newFromPhoto(new File([b], 'shoe.jpg', { type: 'image/jpeg' }));
  });
  await h.openPanel(page, 'cutout');
  await page.waitForFunction(() => !!window.LEStudioCutout);
  await page.evaluate(async () => {
    const m = document.createElement('canvas'); m.width = 500; m.height = 625;
    m.getContext('2d').fillStyle = '#fff'; m.getContext('2d').fillRect(300, 150, 125, 300);
    const id = await window.LEStudioCutout.storeMask(m), c = window.LEStudio;
    c.patch(c.scene.layers()[0].id, { cutout: { asset: id, enabled: true, model: 'u2netp' } });
    c.renderPanel(true);
  });
  await page.waitForSelector('.sxc-sell-tile canvas');
  await page.waitForTimeout(300);
  return page;
}
const READ = `async (blob) => { const b = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (d[i + 3] > 128 && d[i + 2] - d[i] > 60) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); } }
  const at = (x, y) => [].slice.call(d, (y * c.width + x) * 4, (y * c.width + x) * 4 + 4).join(); return { w: c.width, h: c.height, box: [x0, y0, x1 - x0, y1 - y0], corners: [at(0, 0), at(c.width - 1, 0), at(0, c.height - 1), at(c.width - 1, c.height - 1)] }; }`;

cases['White square: 2000 x 2000, centred at 85 %, a JPG with pure white corners, one undo step back to the photo as it was'] = async ({ browser, base, h }) => {
  const page = await cutOut(browser, base, h);
  const before = await h.doc(page);
  await page.click('[data-sell="white-square"]');
  await page.waitForFunction(() => window.LEStudio.doc().width === 2000);
  const out = await page.evaluate(`(async () => { const r = await window.LEStudio.exportImage({ format: 'jpeg', quality: 0.92, scale: 1 }); const b = r && r.blob || r; return (${READ})(b); })()`);
  h.assert.equal(out.w + 'x' + out.h, '2000x2000'); h.assert(out.corners.every((c) => c === '255,255,255,255'), 'white corners: ' + out.corners.join(' '));
  near(h, out.box[3], 1700, 20, 'longer side'); near(h, out.box[0] + out.box[2] / 2, 1000, 20, 'middle across'); near(h, out.box[1] + out.box[3] / 2, 1000, 20, 'middle down');
  /* the download is the white picture, not a see-through one, and a new page size keeps the whole product */
  await page.click('.sxc-sell-dl');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'export' && window.LEStudio.S.exportOpts.format === 'jpeg' && !window.LEStudio.S.exportOpts.transparent);
  await page.evaluate(() => window.LEStudio.size.apply(1080, 1920, 'Story'));
  const box = await page.evaluate(() => { const l = window.LEStudio.scene.layers()[0]; return { crop: l.crop, w: l.w }; });
  h.assert.equal(box.crop.w, 1, 'a later size does not cut the product: ' + JSON.stringify(box));
  await page.evaluate(() => { window.LEStudio.scene.undo(); window.LEStudio.scene.undo(); });
  h.assert.equal(JSON.stringify(await h.doc(page)), JSON.stringify(before), 'undo brings back size, colour, place and shadow');
  h.assert(await page.evaluate(() => window.LEStudio.S.baseId === window.LEStudio.scene.layers()[0].id), 'and the photo is the page\'s own again');
  h.assert.noErrors(page);
};

cases['with words on the page a new page is made; space and shadow change it; a phone shows four named tiles with no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await cutOut(browser, base, h, 'small');
  const ui = await page.evaluate(() => [...document.querySelectorAll('.sxc-sell-tile')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, w: r.width, h: r.height }; }));
  h.assert.equal(ui.map((u) => u.t).join('|'), 'White square|White with shadow|Tall 3:4|Soft colour');
  h.assert(ui.every((u) => u.w >= 44 && u.h >= 44), JSON.stringify(ui));
  await h.noOverflow(page);
  await page.evaluate(() => { const c = window.LEStudio; c.scene.add({ type: 'text', text: 'Sale', x: 40, y: 40, w: 300, h: 80, size: 60 }); c.scene.select([]); });
  const first = JSON.stringify((await h.doc(page)).layers);
  await page.evaluate(() => window.LEStudio.openPanel('cutout'));
  await page.evaluate(() => { const c = window.LEStudio; return window.LEStudioCutout.sell(c.scene.layers()[0].id, 'white-shadow'); });
  await page.waitForFunction(() => window.LEStudio.S.project.pages.length === 2 && window.LEStudio.doc().width === 2000);
  h.assert(/Made on a new page/.test(await page.textContent('#sx-toast, .sx-toast')), 'the message says so');
  h.assert.equal(JSON.stringify(await page.evaluate(() => window.LEStudio.S.project.pages[0].layers)), first, 'the first page is as it was');
  const l0 = await page.evaluate(() => window.LEStudio.scene.layers()[0]);
  h.assert(l0.shadow, 'a soft shadow');
  await page.waitForSelector('.sxc-sell-more input[type="range"]', { state: 'attached' });
  await page.evaluate(() => { const r = document.querySelector('.sxc-sell-more input[type="range"]'); r.value = 40; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  const l1 = await page.evaluate(() => window.LEStudio.scene.layers()[0]);
  near(h, l1.h / l0.h, 60 / 85, 0.01, '40 % space');
  await page.evaluate(() => [...document.querySelectorAll('.sxc-sell-shadow button')].find((b) => b.textContent === 'None').click());
  await page.waitForFunction(() => !window.LEStudio.scene.layers()[0].shadow);
  h.assert.noErrors(page);
};

cases['agents: cutout.frame puts the product exactly where the studio button does, in the app and in a file; one undo step'] = async ({ browser, base, h }) => {
  const page = await cutOut(browser, base, h);
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEAgent._internal.A.ready);
  const asked = page.evaluate(() => window.LEAgent.begin({ name: 'Test agent', task: 'Shop photo' }));
  await page.click('.sxa-ask [data-yes]');
  h.assert((await asked).ok);
  await page.evaluate(() => window.LEAgent._person.setSpeed('instant'));
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, id = c.scene.layers()[0].id, box = () => { const l = c.scene.layers()[0], d = c.doc(); return [l.x, l.y, l.w, l.h, d.width, d.height].map((v) => Math.round(v * 100) / 100).join(); };
    await window.LEStudioCutout.sell(id, 'white-square'); const button = box(); c.scene.undo();
    const start = box(), l = c.scene.layers()[0], cv = c.mem[l.cutout.asset].canvas;
    const file = { mask: cv.toDataURL('image/png'), src: c.mem[l.src].canvas.toDataURL('image/jpeg', 0.5) };
    const bad = await window.LEAgent.apply([{ op: 'cutout.frame', id, preset: 'nope' }]);
    const ok = await window.LEAgent.apply([{ op: 'cutout.frame', id }]);
    const agent = box(), base0 = c.S.baseId; c.scene.undo();
    return { button, start, agent, base0, back: box(), bad: JSON.stringify(bad.errors), ok: ok.ok, frame: ok.results && ok.results[0].frame, why: JSON.stringify(ok).slice(0, 300), file };
  });
  h.assert(r.ok, r.why);
  h.assert.equal(r.agent, r.button); h.assert.equal(r.back, r.start, 'one undo step'); h.assert.equal(r.base0, null, 'it downloads on white');
  h.assert(/white-square, white-shadow/.test(r.bad), r.bad);
  const L = require(path.join(__dirname, '..', 'assets', 'js', 'le-link.js'));
  const doc = { format: 'justedit-design', version: 1, pages: [{ width: 1000, height: 1250, layers: [{ id: 'p', type: 'image', src: r.file.src, x: 0, y: 0, w: 1000, h: 1250, cutout: { src: r.file.mask } }] }] };
  const f = L.applyOps(doc, [{ op: 'cutout.frame', id: 'p' }]);
  h.assert(f.ok, JSON.stringify(f.errors)); const p = f.doc.pages[0], l = p.layers[0];
  h.assert.equal([l.x, l.y, l.w, l.h, p.width, p.height].join(), r.button, 'the file gets the same place');
  h.assert.noErrors(page);
};

cases['the studio, Batch edit and the remover page put the same product in the same rectangle'] = async ({ browser, base, h }) => {
  /* one photo and one mask through all three; read off the three finished 2000 x 2000 pictures */
  const page = await cutOut(browser, base, h);
  const given = await page.evaluate(async () => {
    const c = window.LEStudio, l = c.scene.layers()[0];
    return { photo: c.mem[l.src].canvas.toDataURL('image/png'), mask: c.mem[l.cutout.asset].canvas.toDataURL('image/png') };
  });
  await page.evaluate(() => window.LEStudioCutout.sell(window.LEStudio.scene.layers()[0].id, 'white-square'));
  const studio = await page.evaluate(`(async () => { const r = await window.LEStudio.exportImage({ format: 'jpeg', quality: 0.95, scale: 1 }); return (${READ})(r && r.blob || r); })()`);
  await page.goto(base + '/studio/?tool=batch');
  await page.waitForFunction(() => window.LEStudioBatch && window.LEStudioBatch.isOpen());
  const batch = await page.evaluate(`(async (g) => { const B = window.LEStudioBatch, blob = async (u) => (await fetch(u)).blob();
    B.addFiles([new File([await blob(g.photo)], 'shoe.png', { type: 'image/png' })]); B.state().items[0].mask = await blob(g.mask);
    B.setMake({ cut: true, shape: '1:1' }); await B.apply(); return (${READ})(B.state().items[0].res.blob); })(${JSON.stringify(given)})`);
  await page.close();
  const rem = await h.open(browser, base, '/background-remover/', 'desktop', { acceptDownloads: true });
  await rem.waitForFunction(() => !!window.LERemoverPage);
  await rem.route('**/le-bgremove.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.LE.bgRemove = { shared: true, ready: Promise.resolve(), models: () => [], model: () => ({ id: 'u2netp', label: 'Quick', downloadMB: 6 }), isCached: () => Promise.resolve(true), recommend: () => 'u2netp', past: () => ({}), unload() {}, cutout: () => Promise.resolve({ mask: window.__mask, coverage: 0.1 }) };` }));
  await rem.evaluate(async (g) => {
    const b = await createImageBitmap(await (await fetch(g.mask)).blob()), m = document.createElement('canvas'); m.width = b.width; m.height = b.height; m.getContext('2d').drawImage(b, 0, 0); window.__mask = m;
    window.LERemoverPage.open(new File([await (await fetch(g.photo)).blob()], 'shoe.png', { type: 'image/png' }));
  }, given);
  await rem.waitForFunction(() => window.LERemoverPage.state().mask && !window.LERemoverPage.state().busy);
  const [dl] = await Promise.all([rem.waitForEvent('download'), rem.click('[data-tw-square]')]);
  const b64 = require('fs').readFileSync(await dl.path()).toString('base64');
  const remover = await rem.evaluate(`(async () => (${READ})(await (await fetch('data:image/jpeg;base64,${b64}')).blob()))()`);
  const all = JSON.stringify({ studio: studio.box, batch: batch.box, remover: remover.box });
  [batch, remover].forEach((o) => { h.assert.equal(o.w + 'x' + o.h, '2000x2000'); o.box.forEach((v, i) => near(h, v, studio.box[i], 2, all)); });
  h.assert.noErrors(rem);
};

module.exports = cases;
