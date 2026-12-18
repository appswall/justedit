'use strict';
/* The AI runs stay fluid on a phone (owner, 19 December 2026: "the animation over the photo while the AI works hangs a lot
   on phones"; "Do that for all AI features too"). Every model already runs in a worker; what held the page's thread was
   the work around it. Each case checks that a piece of that work now happens off the page's thread, that its result is
   the same as before, pixel for pixel, and that nothing was taken away. tools/ai-bench/run.js measures the effect
   (docs/AI-FLUID.md has the before and after numbers).

   - Module warm-up waits while an AI job runs (le-load.js hold, LE.aiWorking): each file it adds restyles the page.
   - Background removal: the mask's picture and its PNG are made in the engine's worker (le-bgremove-worker.js, rgba/png).
   - The scene reads no mask it knows is white with alpha (LEStudioCutout.storeMask marks it; le-objects.js cutoutAlpha).
   - Cut-out touch-ups (refine hair, clean colour, shift, smooth, hints, colour, shapes) and the Precise tools preview run in
     le-kit-worker.js: the same kit functions, the same pixels. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const HAVE_U2 = fs.existsSync(path.join(ROOT, 'assets/models/u2netp.onnx'));
const cases = {};

async function studioPhoto(browser, base, h, vp, photo) {
  const page = await h.open(browser, base, '/studio/', vp || 'desktop');
  await page.route(/huggingface\.co|hf\.co|agents\.justedit\.io/, (r) => r.abort());
  await h.need(page, ['cutout']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudioCutout);
  await page.evaluate(async (p) => {
    const b = await (await fetch('/assets/photos/collage/' + p + '.jpg')).blob();
    await LEStudio.newFromPhoto(new File([b], p + '.jpg', { type: 'image/jpeg' }));
    const l = LEStudio.scene.layers().find((x) => x.type === 'image');
    LEStudio.scene.select([l.id]);
  }, photo || 'people-07');
  await page.waitForTimeout(300);
  return page;
}
const imageId = (page) => page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image').id);
/* the alpha of a stored mask asset, as a plain array */
const maskAlpha = (page, id) => page.evaluate((i) => {
  const l = LEStudio.L(i), m = LEStudio.mem[l.cutout.asset].canvas, d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data;
  const a = []; for (let k = 3; k < d.length; k += 4) a.push(d[k]);
  return { w: m.width, h: m.height, a };
}, id);

cases['module warm-up waits while an AI job shows its working overlay, and carries on after it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await page.waitForFunction(() => window.LE && LE.modules && LE.modules.hold && LE.aiWorking && window.LEStudio && LEStudio.scene, null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__ahead = [];
    window.addEventListener('le-load', (e) => { if (e.detail.ahead && e.detail.state === 'loading') window.__ahead.push([performance.now(), e.detail.id]); });
    window.__job = LE.aiWorking(document.querySelector('.sx-stage') || document.body, { text: 'Removing background' });
    window.__t = performance.now();
    window.dispatchEvent(new Event('pointerdown'));   /* the warm-up starts at the first touch */
  });
  h.assert.equal(await page.evaluate(() => LE.modules.holding()), 1, 'the overlay holds the warm-up');
  await page.waitForTimeout(9000);
  const during = await page.evaluate(() => window.__ahead.length);
  const st = await page.evaluate(() => LE.modules.warmStatus());
  h.assert.equal(during, 0, 'no module was fetched ahead of use while the job ran: ' + JSON.stringify(await page.evaluate(() => window.__ahead)));
  await page.evaluate(() => { window.__t2 = performance.now(); window.__job.done(); });
  h.assert.equal(await page.evaluate(() => LE.modules.holding()), 0, 'done() lets go');
  if (st.skipped) { console.log('    (warm-up is off in this browser: ' + st.skipped + '; the resume half is not checked)'); return; }
  await page.waitForFunction(() => window.__ahead.some((x) => x[0] > window.__t2), null, { timeout: 20000 });
  h.assert.noErrors(page);
};

cases['background removal: the mask picture and its PNG come from the worker, the same pixels as before, and the studio stores that PNG as it is'] = async ({ browser, base, h }) => {
  if (!HAVE_U2) { console.log('    skip: model files not on disk (assets/models/u2netp.onnx)'); return; }
  const page = await studioPhoto(browser, base, h);
  await page.evaluate(() => LE.lazy('/assets/js/le-bgremove.js'));
  const r = await page.evaluate(async () => {
    const bg = LE.bgRemove, src = LEStudio.mem[LEStudio.scene.layers().find((x) => x.type === 'image').src].canvas;
    await bg.load('u2netp');
    const o = { refine: 'guided', harden: [0.2, 0.8], matte: true, despeckle: 0.03, maxSide: 1024, stats: true, maskOnly: true };
    const old = await bg.run(src, o), now = await bg.run(src, Object.assign({ rgba: true, png: true }, o));
    let diff = 0; for (let i = 0; i < old.mask.data.length; i++) if (old.mask.data[i] !== now.mask.data[i]) diff++;
    /* the PNG decodes to the same alpha */
    const im = await createImageBitmap(now.png), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, im.width, im.height).data; let pd = 0; for (let i = 3; i < d.length; i += 4) if (d[i] !== now.mask.data[i]) pd++;
    return { size: [old.width, old.height, now.width, now.height], diff, png: now.png && now.png.type, pd, oldPng: !!old.png };
  });
  h.assert(r.size[0] === r.size[2] && r.size[1] === r.size[3], 'same size: ' + JSON.stringify(r));
  h.assert.equal(r.diff, 0, 'mask bytes that differ between the page-built and the worker-built picture');
  h.assert(r.png === 'image/png' && r.pd === 0 && !r.oldPng, 'a PNG of the same alpha, only when asked: ' + JSON.stringify(r));
  /* the studio's run stores the worker's PNG: no encode of the mask on the page */
  const id = await imageId(page);
  const enc = await page.evaluate(async (i) => {
    let n = 0; const t = LE.toBlob; LE.toBlob = function (cv) { if (cv && cv.width > 0) n++; return t.apply(this, arguments); };
    const res = await LEStudioCutout.run(i, { quiet: true, model: 'u2netp', confirmed: true });
    LE.toBlob = t;
    const l = LEStudio.L(i), m = LEStudio.mem[l.cutout.asset];
    return { ok: !!(res && res.asset), encodes: n, marked: !!(m && m.canvas && m.canvas._leAlpha), bytes: m && m.meta && m.meta.bytes };
  }, id);
  h.assert(enc.ok && enc.encodes === 0 && enc.marked, 'cut-out stored with the worker\'s PNG, the mask marked white-with-alpha: ' + JSON.stringify(enc));
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);
};

cases['the scene skips reading a mask it knows is white with alpha, and still reads (and converts) a greyscale one'] = async ({ browser, base, h }) => {
  const page = await studioPhoto(browser, base, h, 'desktop', 'arch-01');
  const id = await imageId(page);
  const r = await page.evaluate(async (i) => {
    const c = LEStudio, l = c.L(i), ph = c.mem[l.src].canvas, W = ph.width, H = ph.height;
    /* a greyscale mask (black = remove the left half): the scene converts it by brightness */
    const g = document.createElement('canvas'); g.width = W; g.height = H; const gx = g.getContext('2d'); gx.fillStyle = '#000'; gx.fillRect(0, 0, W, H); gx.fillStyle = '#fff'; gx.fillRect(W / 2, 0, W / 2, H);
    let reads = 0; const gid = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h) { if (w === W && h === H && (this.canvas === g || this.canvas._leAlpha)) reads++; return gid.apply(this, arguments); };
    const done = async () => { await new Promise((ok) => setTimeout(ok, 400)); const e = await c.scene.exportLayer(i, 1); const d = e.getContext('2d').getImageData(0, 0, e.width, e.height).data; return [d[(Math.round(e.height / 2) * e.width + 5) * 4 + 3], d[(Math.round(e.height / 2) * e.width + e.width - 5) * 4 + 3]]; };
    await LEStudioCutout.storeMask(g).then((a) => { g._leAlpha = false; c.patch(i, { cutout: { asset: a, enabled: true, model: 'manual', feather: 0, refine: 'none', version: 1, outline: null } }); });
    const grey = await done(), greyReads = reads; reads = 0;
    /* a white mask with alpha made by the app: no read */
    const m = document.createElement('canvas'); m.width = W; m.height = H; const mx = m.getContext('2d'); mx.fillStyle = '#fff'; mx.fillRect(0, 0, W / 2, H);
    await LEStudioCutout.storeMask(m).then((a) => c.patch(i, { cutout: { asset: a, enabled: true, model: 'manual', feather: 0, refine: 'none', version: 1, outline: null } }));
    const alpha = await done();
    CanvasRenderingContext2D.prototype.getImageData = gid;
    return { grey, greyReads, alpha, alphaReads: reads };
  }, id);
  h.assert(r.grey[0] < 10 && r.grey[1] > 245 && r.greyReads >= 1, 'a greyscale mask is read and converted: ' + JSON.stringify(r));
  h.assert(r.alpha[0] > 245 && r.alpha[1] < 10 && r.alphaReads === 0, 'an app mask is used as it is, with no full read: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['cut-out touch-ups and the Precise tools preview run in a worker, with the same pixels as on the page'] = async ({ browser, base, h }) => {
  if (!HAVE_U2) { console.log('    skip: model files not on disk (assets/models/u2netp.onnx)'); return; }
  const page = await studioPhoto(browser, base, h);
  const id = await imageId(page);
  h.assert(await page.evaluate((i) => LEStudioCutout.run(i, { quiet: true, model: 'u2netp', confirmed: true }).then((r) => !!r), id), 'a cut-out to work on');
  await page.evaluate(() => LE.lazy('/assets/js/le-cutout-kit.js'));
  h.assert(await page.evaluate(() => LE.cutoutKit.offThread()), 'this browser runs touch-ups in the worker');
  const ops = [
    ['cutout.refine', { matte: true, decontaminate: true, shift: 0, smooth: 0, feather: 0 }],
    ['cutout.refine', { shift: 2, smooth: 3, matte: false, decontaminate: false, feather: 1 }],
    ['cutout.color', { at: null, color: [255, 255, 255], tolerance: 18, softness: 0.3, contiguous: false, feather: 0, units: 'page' }],
    ['cutout.shape', { polys: [[[10, 10], [200, 10], [200, 200]]], units: 'page', mode: 'remove', combine: 'subtract', feather: 2 }]
  ];
  for (const [op, spec] of ops) {
    /* the same operation twice from the same start: in the worker, then on the page */
    const r = await page.evaluate(async ([i, op, spec]) => {
      const c = LEStudio, K = LE.cutoutKit, start = c.L(i).cutout;
      let onPage = 0; const core = K.core[op]; K.core[op] = function () { onPage++; return core.apply(this, arguments); };
      const read = () => { const l = c.L(i), m = c.mem[l.cutout.asset].canvas, d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data, a = new Uint8Array(d.length / 4); for (let k = 0; k < a.length; k++) a[k] = d[k * 4 + 3]; return { a, src: l.src }; };
      const photo = (src) => { const p = c.mem[src].canvas; return p.getContext('2d').getImageData(0, 0, p.width, p.height).data; };
      const src0 = c.L(i).src;
      const off = await K.live(c, i, op, spec); const A = read(), offPage = onPage, pA = A.src !== src0 ? photo(A.src) : null;
      c.patch(i, { cutout: start, src: src0 });
      window.LE_KIT_ON_PAGE = true;
      const on = await K.live(c, i, op, spec); const B = read(), pB = B.src !== src0 ? photo(B.src) : null;
      window.LE_KIT_ON_PAGE = false; K.core[op] = core;
      c.patch(i, { cutout: start, src: src0 });
      let diff = A.a.length === B.a.length ? 0 : -1; if (diff === 0) for (let k = 0; k < A.a.length; k++) if (A.a[k] !== B.a[k]) diff++;
      let pdiff = 0; if (pA || pB) { if (!pA || !pB || pA.length !== pB.length) pdiff = -1; else for (let k = 0; k < pA.length; k++) if (pA[k] !== pB[k]) pdiff++; }
      return { offPage, diff, pdiff, n: A.a.length, info: [off && off.info, on && on.info].map((x) => JSON.stringify(x)) };
    }, [id, op, spec]);
    h.assert.equal(r.offPage, 0, op + ': the operation did not run on the page');
    h.assert.equal(r.diff, 0, op + ' ' + JSON.stringify(spec) + ': mask pixels that differ between the worker and the page (of ' + r.n + ')');
    h.assert.equal(r.pdiff, 0, op + ': photo pixels that differ (clean colour)');
    h.assert.equal(r.info[0], r.info[1], op + ': the same report');
  }
  /* the preview the studio shows: the same picture from the worker as from the page */
  const pv = await page.evaluate(async (i) => {
    const K = LE.cutoutKit, out = {};
    for (const show of ['tint', 'checker']) {
      const a = await K.preview({ id: i, show, max: 1400, canvas: true });
      const b = await K.preview({ id: i, show, max: 1400 });
      const im = await new Promise((ok) => { const x = new Image(); x.onload = () => ok(x); x.src = b.image; });
      const cb = document.createElement('canvas'); cb.width = b.width; cb.height = b.height; cb.getContext('2d').drawImage(im, 0, 0);
      const da = a.canvas.getContext('2d').getImageData(0, 0, a.width, a.height).data, db = cb.getContext('2d').getImageData(0, 0, b.width, b.height).data;
      let diff = 0; for (let k = 0; k < da.length; k++) if (da[k] !== db[k]) diff++;
      out[show] = { diff, size: [a.width, a.height, b.width, b.height], edge: [a.edgePixels, b.edgePixels], kept: [a.kept, b.kept], image: a.image };
    }
    return out;
  }, id);
  for (const k of Object.keys(pv)) {
    h.assert.equal(pv[k].diff, 0, 'preview ' + k + ': pixels that differ between the worker and the page ' + JSON.stringify(pv[k]));
    h.assert(pv[k].edge[0] === pv[k].edge[1] && pv[k].kept[0] === pv[k].kept[1] && pv[k].image === null, 'preview ' + k + ': same counts, no PNG made: ' + JSON.stringify(pv[k]));
  }
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);
};

cases['Precise tools: while a touch-up works the tint steps aside so the working wave over the photo is seen, and comes back after'] = async ({ browser, base, h }) => {
  if (!HAVE_U2) { console.log('    skip: model files not on disk (assets/models/u2netp.onnx)'); return; }
  const page = await studioPhoto(browser, base, h, 'phone');
  const id = await imageId(page);
  await page.evaluate((i) => LEStudioCutout.run(i, { quiet: true, model: 'u2netp', confirmed: true }), id);
  await page.evaluate((i) => LE.lazy('/assets/js/le-cutout-kit.js').then(() => LE.lazy('/assets/js/le-studio-cutout-tools.js')).then(() => LEStudioCutoutTools.open(i, 'edges')), id);
  await page.waitForFunction(() => LEStudioCutoutTools.state() && LEStudioCutoutTools.state().preview, null, { timeout: 20000 });
  /* the tools' canvas: how much of it is painted, sampled while the touch-up runs and after */
  const painted = () => page.evaluate(() => { const cv = document.querySelector('.sxk canvas, [class*="sxk"] canvas'); if (!cv) return -1; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let k = 3; k < d.length; k += 16) if (d[k]) n++; return n; });
  const before = await painted();
  await page.evaluate(() => { LEStudio.cmd('cutk:matte'); window.__ap = LEStudioCutoutTools.apply(); });
  await page.waitForFunction(() => LEStudioCutoutTools.state().busy, null, { timeout: 5000 });
  const during = await painted();
  const wave = await page.evaluate(() => !!document.querySelector('.le-wave.is-on, .le-shim'));
  await page.evaluate(() => window.__ap);
  await page.waitForFunction(() => LEStudioCutoutTools.state().preview && !LEStudioCutoutTools.state().busy, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  const after = await painted();
  h.assert(before > 1000 && during < before * 0.2 && after > 1000, 'tint shown, stepped aside while busy, shown again: ' + JSON.stringify({ before, during, after }));
  h.assert(wave, 'the working wave is over the photo');
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);
};

cases['upscale: the photo goes to the worker as a picture and comes back as one (no whole-photo read or write on the page), with the same pixels'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.modules && window.LEStudio && LEStudio.scene, null, { timeout: 20000 });
  await page.evaluate(() => LE.modules.need('upscalelib'));
  const r = await page.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('/assets/photos/collage/arch-01.jpg')).blob());
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d').drawImage(im, 0, 0);
    const big = []; const g = CanvasRenderingContext2D.prototype.getImageData, p = CanvasRenderingContext2D.prototype.putImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h) { if (w * h >= 640 * 480) big.push('get ' + w + 'x' + h); return g.apply(this, arguments); };
    CanvasRenderingContext2D.prototype.putImageData = function (d) { if (d.width * d.height >= 640 * 480) big.push('put ' + d.width + 'x' + d.height); return p.apply(this, arguments); };
    const now = await LE.upscale.run(c, { factor: 2, method: 'classic' });
    const onPicture = big.slice();
    CanvasRenderingContext2D.prototype.getImageData = g; CanvasRenderingContext2D.prototype.putImageData = p;
    window.LE_UPSCALE_ON_PAGE = true;
    const old = await LE.upscale.run(c, { factor: 2, method: 'classic' });
    window.LE_UPSCALE_ON_PAGE = false;
    const a = now.canvas.getContext('2d').getImageData(0, 0, now.width, now.height).data, b = old.canvas.getContext('2d').getImageData(0, 0, old.width, old.height).data;
    let diff = a.length === b.length ? 0 : -1; if (!diff) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    return { onPicture, size: [now.width, now.height, old.width, old.height], diff };
  });
  h.assert.equal(r.onPicture.length, 0, 'whole-photo reads or writes on the page: ' + r.onPicture.join(', '));
  h.assert(r.size[0] === 1280 && r.size[1] === 960 && r.size[2] === 1280, 'the enlarged size: ' + JSON.stringify(r.size));
  h.assert.equal(r.diff, 0, 'values that differ between the picture path and the page path');
  h.assert.noErrors(page);
};

cases['the working overlay\'s files arrive at an idle moment once an AI tool is on the page, before its first run'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await page.waitForFunction(() => window.LE && LE.modules && window.LEStudio && LEStudio.scene && LE.fb, null, { timeout: 20000 });
  h.assert(!(await page.evaluate(() => !!document.querySelector('link[href*="le-orb.css"]'))), 'not on the page at first');
  await page.evaluate(() => LE.modules.need('cutout'));
  await page.waitForFunction(() => !!document.querySelector('link[href*="le-orb.css"]') && !!LE.orb, null, { timeout: 15000 });
  h.assert.noErrors(page);
};

/* the real object remover worker with onnxruntime replaced (tests/fixtures/ai/fake-ort.js): only the model is not real */
async function fakeEngine(page) {
  await page.context().route('**/assets/vendor/ort/ort.wasm.min.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'tests/fixtures/ai/fake-ort.js')) }));
}
cases['object remover: the parts go to the worker as pictures and the finished patch comes back, the same photo as on the page, and Undo restores it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await fakeEngine(page);
  await page.waitForFunction(() => window.LE && LE.modules && window.LEStudio && LEStudio.scene, null, { timeout: 20000 });
  await page.evaluate(() => LE.modules.need('inpaintlib'));
  await page.evaluate(() => LE.lazy('/assets/js/le-model-fetch.js'));
  const r = await page.evaluate(async () => {
    LE.inpaint.status = () => Promise.resolve({ quick: { state: 'ready', why: '', downloadBytes: 0, modelBytes: 0, cached: true }, best: { state: 'unsupported', why: 'no', downloadBytes: 0, modelBytes: 0, cached: false } });
    const g = LE.modelFetch.get; LE.modelFetch.get = (e, o) => /inpaint/.test(e.key || '') ? Promise.resolve({ buf: new ArrayBuffer(8), cached: true }) : g(e, o);
    const im = await createImageBitmap(await (await fetch('/assets/photos/collage/people-07.jpg')).blob());
    const read = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const one = async (W, H, paint, limit) => {
      const photo = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(im, 0, 0, W, H); return c; };
      const mw = Math.round(W / 4), mh = Math.round(H / 4), md = new Uint8Array(mw * mh); paint(md, mw, mh);
      const big = []; const gi = CanvasRenderingContext2D.prototype.getImageData;
      CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h) { if (w * h > limit) big.push(w + 'x' + h); return gi.apply(this, arguments); };
      const a = photo(), ra = await LE.inpaint.fill({ canvas: a, mask: { data: md, width: mw, height: mh }, tier: 'quick' });
      CanvasRenderingContext2D.prototype.getImageData = gi;
      window.LE_INPAINT_ON_PAGE = true;
      const b = photo(), rb = await LE.inpaint.fill({ canvas: b, mask: { data: md, width: mw, height: mh }, tier: 'quick' });
      window.LE_INPAINT_ON_PAGE = false;
      const da = read(a), db = read(b), d0 = read(photo());
      let diff = 0, changed = 0, maxd = 0, where = []; for (let i = 0; i < da.length; i++) { if (da[i] !== db[i]) { diff++; maxd = Math.max(maxd, Math.abs(da[i] - db[i])); if (where.length < 6) where.push([((i / 4) | 0) % W, ((i / 4 / W) | 0), i % 4, da[i], db[i]]); } if (da[i] !== d0[i]) changed++; }
      window.__dbg = { maxd, where, undo: ra.undo.map((u) => [u.x, u.y, u.before.width, u.before.height]) };
      const x = a.getContext('2d'); ra.undo.slice().reverse().forEach((u) => x.putImageData(u.before, u.x, u.y));
      const du = read(a); let left = 0; for (let i = 0; i < du.length; i++) if (du[i] !== d0[i]) left++;
      return { diff, changed, left, big, n: da.length, parts: [ra.undo.length, rb.undo.length], dbg: window.__dbg };
    };
    /* a large hole on a 10.8 MP photo: its square is over 9 MP, so it is scaled down for the model and back up */
    const scaled = await one(3600, 3000, (md, mw, mh) => { for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if ((x - mw / 2) ** 2 / (mw * 0.3) ** 2 + (y - mh / 2) ** 2 / (mh * 0.3) ** 2 < 1) md[y * mw + x] = 255; }, 9.5e6);
    /* two small holes far apart: two parts, one after the other */
    const two = await one(1600, 2400, (md, mw) => { for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) md[y * mw + x] = 255; for (let y = 540; y < 560; y++) for (let x = 350; x < 370; x++) md[y * mw + x] = 255; }, 1.6e6);
    return { scaled, two };
  });
  const da0 = (q) => q.n;
  for (const k of ['scaled', 'two']) {
    const q = r[k];
    h.assert(q.changed > 1000, k + ': the fill changed the photo: ' + JSON.stringify(q));
    /* unscaled: the same bytes; scaled up into the photo, Skia may round its high-quality blend one step differently on a
       smaller canvas (a few values in a million, never more than 1 of 255) */
    if (k === 'scaled') h.assert(q.dbg.maxd <= 1 && q.diff < da0(q) * 1e-5, k + ': only rounding differs from the page\'s own fill: ' + JSON.stringify({ diff: q.diff, dbg: q.dbg }));
    else h.assert.equal(q.diff, 0, k + ': values that differ between the worker\'s patches and the page\'s own fill ' + JSON.stringify(q.dbg));
    h.assert.equal(q.left, 0, k + ': values Undo did not restore');
    h.assert.equal(q.big.length, 0, k + ': the page read no part of the photo: ' + q.big.join(', '));
  }
  h.assert(r.scaled.parts[0] === 1 && r.two.parts[0] === 2 && r.two.parts[1] === 2, 'one part, then two: ' + JSON.stringify([r.scaled.parts, r.two.parts]));
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);
};

cases['enhance photo: the light pass (preview and full size) runs in its worker on pictures, with the same pixels as on the page'] = async ({ browser, base, h }) => {
  const page = await studioPhoto(browser, base, h, 'desktop', 'people-07');
  await page.evaluate(() => LE.modules.need('enhancelib'));
  const r = await page.evaluate(async () => {
    const ph = LEStudio.mem[LEStudio.scene.layers().find((x) => x.type === 'image').src].canvas;
    const rep = LE.enhance.analyse(ph), copy = () => { const c = document.createElement('canvas'); c.width = ph.width; c.height = ph.height; c.getContext('2d', { willReadFrequently: true }).drawImage(ph, 0, 0); return c; };
    let onPage = 0; const core = window.LEEnhanceCore || (LE.enhanceCore); const L = core.light; core.light = function () { onPage++; return L.apply(this, arguments); };
    const a = await LE.enhance.light(copy(), rep, 70, true), b = await LE.enhance.light(copy(), rep, 70);
    const worker = onPage;
    window.LE_ENHANCE_ON_PAGE = true;
    const c = await LE.enhance.light(copy(), rep, 70, true);
    window.LE_ENHANCE_ON_PAGE = false; core.light = L;
    const px = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const da = px(a), db = px(b), dc = px(c), d0 = px(copy());
    let ab = 0, ac = 0, ch = 0; for (let i = 0; i < da.length; i++) { if (da[i] !== db[i]) ab++; if (da[i] !== dc[i]) ac++; if (da[i] !== d0[i]) ch++; }
    return { worker, ab, ac, ch };
  });
  h.assert.equal(r.worker, 0, 'the light pass ran on the page while the worker could do it');
  h.assert(r.ch > 1000, 'the light pass changed the photo: ' + JSON.stringify(r));
  h.assert(r.ab === 0 && r.ac === 0, 'the preview, the full pass and the page\'s own pass give the same pixels: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['every studio AI progress bar moves by transform and opacity only (the compositor runs it while the page is busy)'] = async ({ h }) => {
  const css = ['studio-cutout', 'studio-upscale', 'studio-bench', 'studio-textfx', 'studio-ai'].map((n) => [n, fs.readFileSync(path.join(ROOT, 'assets/css/' + n + '.css'), 'utf8')]);
  const js = ['le-studio-cutout-editor', 'le-studio-textfx', 'le-studio-upscale', 'le-studio-bench', 'le-studio-ai', 'le-studio-cutout'].map((n) => [n, fs.readFileSync(path.join(ROOT, 'assets/js/' + n + '.js'), 'utf8')]);
  const bad = [];
  for (const [n, src] of css.concat(js)) {
    if (/transition\s*:\s*width/.test(src)) bad.push(n + ': a width transition');
    /* a bar's share set as a width (the editor and poster type set --p now) */
    if (/(bar|Bar)[^;\n]{0,80}\.style\.width\s*=/.test(src)) bad.push(n + ': a bar sized by style.width');
    const kf = src.match(/@keyframes\s+[\w-]*(bar|slide|Ind|ind|busy)[\w-]*\s*\{[^@]*?\}\s*\}/g) || [];
    kf.forEach((k) => { const props = (k.match(/[{;]\s*([a-z-]+)\s*:/g) || []).map((x) => x.replace(/[{;:\s]/g, '')); if (props.some((p) => p !== 'transform' && p !== 'opacity')) bad.push(n + ': ' + k.slice(0, 60)); });
  }
  h.assert.equal(bad.length, 0, 'progress bars moved by something other than transform or opacity: ' + bad.join(' | '));
};

cases['text reading: the page is prepared in the reader\'s worker (shading, skew, the line finder\'s input), the same pixels as on the page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.lazy && window.LEStudio, null, { timeout: 20000 });
  await page.evaluate(() => LE.lazy('/assets/js/le-ocr-paddle.js'));
  const r = await page.evaluate(async () => {
    /* a shaded, tilted page of text: the preparation flattens it and turns it straight */
    const c = document.createElement('canvas'); c.width = 2400; c.height = 3200; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 2400, 3200); g.addColorStop(0, '#f4f1ea'); g.addColorStop(1, '#8c877c'); x.fillStyle = g; x.fillRect(0, 0, 2400, 3200);
    x.save(); x.translate(1200, 1600); x.rotate(2.2 * Math.PI / 180); x.translate(-1200, -1600); x.fillStyle = '#1a1a1a'; x.font = '42px serif';
    for (let i = 0; i < 52; i++) x.fillText('The quick brown fox jumps over the lazy dog ' + i + ' and keeps on running', 160, 200 + i * 56);
    x.restore();
    const big = []; const gi = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (a, b, w, hh) { if (w * hh > 2e6) big.push(w + 'x' + hh); return gi.apply(this, arguments); };
    const off = await LE.ocrPaddle._prep.worker(c, {}, 1280);
    CanvasRenderingContext2D.prototype.getImageData = gi;
    const on = LE.ocrPaddle._prep.page(c, {});
    const a = off.canvas.getContext('2d').getImageData(0, 0, off.canvas.width, off.canvas.height).data, b = on.canvas.getContext('2d').getImageData(0, 0, on.canvas.width, on.canvas.height).data;
    let diff = a.length === b.length ? 0 : -1; if (!diff) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    /* the line finder's input, as the page makes it */
    const dc = document.createElement('canvas'); dc.width = off.ds.w; dc.height = off.ds.h; const dx = dc.getContext('2d', { willReadFrequently: true }); dx.imageSmoothingEnabled = true; dx.imageSmoothingQuality = 'high'; dx.drawImage(on.canvas, 0, 0, dc.width, dc.height);
    const dd = dx.getImageData(0, 0, dc.width, dc.height).data; let ddiff = 0; for (let i = 0; i < dd.length; i++) if (dd[i] !== off.det[i]) ddiff++;
    const p1 = off.toSrc(100, 100), p2 = on.toSrc(100, 100);
    return { diff, ddiff, skew: [off.skew, on.skew], flat: [off.flattened, on.flattened], big, map: [p1, p2] };
  });
  h.assert(r.skew[0] !== 0 && r.skew[0] === r.skew[1] && r.flat[0] === true && r.flat[1] === true, 'shading flattened and skew found the same way: ' + JSON.stringify(r));
  h.assert.equal(r.diff, 0, 'prepared page values that differ between the worker and the page');
  h.assert.equal(r.ddiff, 0, 'line finder input values that differ');
  h.assert.equal(JSON.stringify(r.map[0]), JSON.stringify(r.map[1]), 'the same way back to the source');
  h.assert.equal(r.big.length, 0, 'the page read no large picture: ' + r.big.join(', '));
  h.assert.noErrors(page, [/ERR_FAILED/, /status of 404/]);
};

module.exports = cases;
