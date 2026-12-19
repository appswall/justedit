/* The AI runs tools/ai-bench/run.js measures. Each: { id, url?, setup(ctx) -> prep | { skip }, run(ctx, prep), check?(ctx, out) -> problem | null }.
   ctx: { page, base, h, photo (a 4032 x 3024 JPEG), root }. A run returns when the feature has finished and its result is on screen. */
'use strict';
const fs = require('fs');
const path = require('path');

const has = (root, rel) => fs.existsSync(path.join(root, rel));

/* The studio with the 12 MP photo as the selected layer. */
async function photoLayer(ctx) {
  const { page, h, photo } = ctx;
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 30000 });
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.addPhoto(page, photo);
  const id = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image').slice(-1)[0]; c.scene.select([l.id]); return l.id; });
  await page.waitForFunction((i) => { const c = window.LEStudio, l = c.L(i), m = l && c.mem[l.src]; return !!(m && m.canvas); }, id, { timeout: 30000 });
  await page.waitForTimeout(800);
  return id;
}
/* The layer's on-screen box, inset a little, clipped to the viewport: where the working overlay shows. */
const layerRegion = (ctx, id) => () => ctx.page.evaluate((i) => {
  const r = window.LEStudio.scene.screenRect(i), vw = innerWidth, vh = innerHeight;
  const x = Math.max(0, r.x + r.width * 0.1), y = Math.max(0, r.y + r.height * 0.1), x2 = Math.min(vw, r.x + r.width * 0.9), y2 = Math.min(vh, r.y + r.height * 0.6);
  return { x, y, width: Math.max(8, x2 - x), height: Math.max(8, y2 - y) };
}, id);
/* Wait in the page for a condition, polling (works while the page is busy). */
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms || 240000, polling: 100 });

/* A photo of a given size from one of the site's pictures, as a file (for runs that would take minutes at 12 MP). */
async function sized(ctx, w, hgt) { return ctx.h.makeJpeg(ctx.page.context().browser(), ctx.base, w, hgt, 'aib-' + w + 'x' + hgt + '.jpg'); }
async function photoOf(ctx, file) {
  const { page, h } = ctx;
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene, null, { timeout: 30000 });
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length > 0);
  await h.addPhoto(page, file);
  const id = await page.evaluate(() => { const c = window.LEStudio, l = c.scene.layers().filter((x) => x.type === 'image').slice(-1)[0]; c.scene.select([l.id]); return l.id; });
  await page.waitForFunction((i) => { const c = window.LEStudio, l = c.L(i), m = l && c.mem[l.src]; return !!(m && m.canvas); }, id, { timeout: 30000 });
  await page.waitForTimeout(800);
  return id;
}
/* A full-screen editor's stage (the photo workspace or the background editor). */
const stageRegion = (ctx, sel) => () => ctx.page.evaluate((q) => {
  const r = document.querySelector(q).getBoundingClientRect();
  return { x: r.x + r.width * 0.15, y: r.y + r.height * 0.15, width: r.width * 0.7, height: r.height * 0.4 };
}, sel);
/* Hugging Face answers with the local copy of a model (the bench otherwise refuses every outside host). */
async function serveHF(ctx, match, rel) {
  const file = path.join(ctx.root, rel);
  await ctx.page.context().route('https://huggingface.co/**', (r) => match.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, body: 'no' }));
}
/* A stand-in worker for a model that is not on disk: it answers the engine's messages after `ms`, so everything the page
   does around the model is real. reply(msg) -> [payload, transfer]. Installed before the module makes its worker. */
async function fakeWorker(page, match, ms, replyFn) {
  await page.evaluate(([src, ms, fn]) => {
    const Real = window.__RealWorker || window.Worker, reply = new Function('m', 'return (' + fn + ')(m)');
    window.__RealWorker = Real;
    window.Worker = function (url, o) {
      if (!new RegExp(src).test(String(url))) return new Real(url, o);
      const me = { onmessage: null, onerror: null, terminate() { me.dead = true; }, addEventListener(t, f) { if (t === 'message') me.onmessage = f; }, removeEventListener() {} };
      me.postMessage = (m) => setTimeout(() => { if (me.dead) return; const r = reply(m); if (r && me.onmessage) me.onmessage({ data: r[0] }); }, m.type === 'init' ? 50 : ms);
      return me;
    };
  }, [match.source, ms, replyFn.toString()]);
}

/* The object remover open on the 12 MP photo, with the real worker and a stand-in engine (tests/fixtures/ai/fake-ort.js), a
   stroke painted over part of it. */
async function eraserReady(ctx) {
  const id = await photoLayer(ctx);
  const { page } = ctx;
  await page.evaluate(() => LE.modules.need('inpaintlib'));
  await page.evaluate(() => LE.lazy('/assets/js/le-model-fetch.js'));
  await page.evaluate(() => {
    LE.inpaint.status = () => Promise.resolve({ quick: { state: 'ready', why: '', downloadBytes: 0, modelBytes: 0, cached: true }, best: { state: 'unsupported', why: 'no graphics card', downloadBytes: 0, modelBytes: 0, cached: false } });
    const g = LE.modelFetch.get; LE.modelFetch.get = (e, o) => /inpaint/.test(e.key || '') ? Promise.resolve({ buf: new ArrayBuffer(8), cached: true }) : g(e, o);
  });
  /* the real worker, with a stand-in engine in place of onnxruntime (tests/fixtures/ai/fake-ort.js): only the model is not real */
  await page.context().route('**/assets/vendor/ort/ort.wasm.min.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ctx.root, 'tests/fixtures/ai/fake-ort.js')) }));
  await page.evaluate(() => window.LEStudio.cmd('eraseObjects'));
  await until(page, () => window.LEStudioEraser && window.LEStudioEraser.state().open && window.LEStudioEraser.state().status, null, 30000);
  await page.evaluate(() => { const s = LEStudioEraser.state().size; LEStudioEraser.set({ size: 90 }); LEStudioEraser.stroke([[s[0] * 0.3, s[1] * 0.4], [s[0] * 0.5, s[1] * 0.45], [s[0] * 0.6, s[1] * 0.55]]); });
  await page.waitForTimeout(800);
  return { id, stub: true, region: stageRegion(ctx, '.bench-stage') };
}

module.exports = [
  {
    id: 'cutout (Quick model)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/u2netp.onnx')) return { skip: 'assets/models/u2netp.onnx not on disk' };
      const id = await photoLayer(ctx);
      /* the model is fetched once before the measured run, as on a second use */
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-bgremove.js').then(() => LE.bgRemove.prefetch('u2netp')));
      return { id, region: layerRegion(ctx, id) };
    },
    run: (ctx, p) => ctx.page.evaluate((id) => LEStudioCutout.run(id, { quiet: true, model: 'u2netp', confirmed: true }), p.id),
    check: (ctx, out) => out && out.asset ? null : 'no cut-out made'
  },
  {
    id: 'cutout touch-up: Refine hair',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/u2netp.onnx')) return { skip: 'assets/models/u2netp.onnx not on disk' };
      const id = await photoLayer(ctx);
      const ok = await ctx.page.evaluate((i) => LEStudioCutout.run(i, { quiet: true, model: 'u2netp', confirmed: true }), id);
      if (!ok) return { skip: 'no cut-out to touch up' };
      await ctx.page.evaluate((i) => LE.lazy('/assets/js/le-cutout-kit.js').then(() => LE.lazy('/assets/js/le-studio-cutout-tools.js')).then(() => LEStudioCutoutTools.open(i, 'edges')), id);
      await until(ctx.page, () => window.LEStudioCutoutTools.state() && window.LEStudioCutoutTools.state().tool === 'edges' && !window.LEStudioCutoutTools.state().busy, null, 30000);
      await ctx.page.waitForTimeout(1500);
      return { id, region: layerRegion(ctx, id) };
    },
    run: async (ctx) => {
      await ctx.page.evaluate(() => LEStudio.cmd('cutk:matte'));
      return ctx.page.evaluate(() => LEStudioCutoutTools.apply().then(() => null));
    }
  },
  {
    /* Painting by hand on a cut-out (docs/ANIMATION-LOAD.md): a finger stroke of about a second over a 12 MP photo's mask. */
    id: 'refine brush: a stroke on a 12 MP cut-out',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/u2netp.onnx')) return { skip: 'assets/models/u2netp.onnx not on disk' };
      const id = await photoLayer(ctx);
      const ok = await ctx.page.evaluate((i) => LEStudioCutout.run(i, { quiet: true, model: 'u2netp', confirmed: true }), id);
      if (!ok) return { skip: 'no cut-out to refine' };
      await ctx.page.evaluate((i) => LEStudioCutout.refine(i), id);
      await ctx.page.waitForSelector('.sxc-refine-ov');
      await ctx.page.evaluate(() => LEStudioCutout.brush.set({ mode: 'erase', size: 60 }));
      await ctx.page.waitForTimeout(1200);
      return { id };
    },
    run: async (ctx) => {
      const { page } = ctx;
      const r = await page.evaluate(() => { const b = document.querySelector('.sxc-refine-ov').getBoundingClientRect(); return { x: b.left + b.width * 0.25, y: b.top + b.height * 0.35, w: b.width * 0.5, h: b.height * 0.3 }; });
      await page.mouse.move(r.x, r.y);
      await page.mouse.down();
      for (let i = 1; i <= 36; i++) { await page.mouse.move(r.x + r.w * i / 36, r.y + r.h * Math.sin(i / 5)); await page.waitForTimeout(25); }
      await page.mouse.up();
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    }
  },
  {
    id: 'background editor (open + run)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/u2netp.onnx')) return { skip: 'assets/models/u2netp.onnx not on disk' };
      const id = await photoLayer(ctx);
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-bgremove.js').then(() => LE.bgRemove.prefetch('u2netp')));
      await ctx.page.evaluate(() => { try { localStorage.setItem('le-cutout-model', '"u2netp"'); } catch (e) { /* */ } });
      return { id };
    },
    run: async (ctx, p) => {
      await ctx.page.evaluate((id) => { window.__ed = LEStudioCutout.editor({ layer: id }); }, p.id);
      await until(ctx.page, () => window.LEStudioCutoutEditor && LEStudioCutoutEditor.state().open && LEStudioCutoutEditor.state().ready && !LEStudioCutoutEditor.state().busy);
    }
  },
  {
    id: 'text behind subject',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/u2netp.onnx')) return { skip: 'assets/models/u2netp.onnx not on disk' };
      const id = await photoLayer(ctx);
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-bgremove.js').then(() => LE.bgRemove.prefetch('u2netp')));
      return { id, region: stageRegion(ctx, '.sxtb-stage') };
    },
    regionLate: true,
    run: async (ctx) => {
      await ctx.page.evaluate(() => window.LEStudio.cmd('photoTextBehind'));
      await until(ctx.page, () => { const g = document.querySelector('.sxtb-go'); return g && !g.disabled; });
    }
  },
  {
    id: 'upscale Standard 2x (1600x1200)',
    async setup(ctx) {
      const id = await photoOf(ctx, await sized(ctx, 1600, 1200));
      await ctx.page.evaluate(() => LE.modules.need('upscale'));
      await ctx.page.evaluate(() => window.LEStudio.openPanel('apps', { app: 'upscale' }));
      await until(ctx.page, () => document.querySelector('.sxu-go'), null, 30000);
      await ctx.page.evaluate(() => { const S = window.LEStudioUpscale.state; S.factor = 2; S.method = 'classic'; window.LEStudio.renderPanel(true); });
      await ctx.page.waitForTimeout(600);
      return { id, region: layerRegion(ctx, id) };
    },
    run: async (ctx) => {
      await ctx.page.evaluate(() => document.querySelector('.sxu-go').click());
      await until(ctx.page, () => window.LEStudioUpscale.state.result && !window.LEStudioUpscale.state.job);
    }
  },
  {
    id: 'upscale AI 2x (320x240)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/upscale/realesr-general-x4v3.onnx')) return { skip: 'the upscale model is not on disk' };
      await serveHF(ctx, /x4v3|general/, 'assets/models/upscale/realesr-general-x4v3.onnx');
      const id = await photoOf(ctx, await sized(ctx, 320, 240));
      await ctx.page.evaluate(() => LE.modules.need('upscale'));
      await ctx.page.evaluate(() => window.LEStudio.openPanel('apps', { app: 'upscale' }));
      await until(ctx.page, () => document.querySelector('.sxu-go'), null, 30000);
      await ctx.page.evaluate(() => { const S = window.LEStudioUpscale.state; S.factor = 2; S.method = 'ai'; window.LEStudio.renderPanel(true); });
      /* the model is downloaded and checked before the measured run */
      await ctx.page.evaluate(() => LE.upscale.status && LE.upscale.prefetch ? LE.upscale.prefetch() : null).catch(() => {});
      await ctx.page.waitForTimeout(600);
      return { id, region: layerRegion(ctx, id) };
    },
    run: async (ctx) => {
      await ctx.page.evaluate(() => document.querySelector('.sxu-go').click());
      await until(ctx.page, () => (window.LEStudioUpscale.state.result || window.LEStudioUpscale.state.error) && !window.LEStudioUpscale.state.job, null, 400000);
      const err = await ctx.page.evaluate(() => window.LEStudioUpscale.state.error && window.LEStudioUpscale.state.error.message);
      if (err) throw new Error(err);
    }
  },
  {
    id: 'enhance photo (Quick, 1x, 640x480)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/upscale/realesr-general-x4v3.onnx')) return { skip: 'the upscale model is not on disk' };
      await serveHF(ctx, /x4v3|general/, 'assets/models/upscale/realesr-general-x4v3.onnx');
      const id = await photoOf(ctx, await sized(ctx, 640, 480));
      return { id, region: stageRegion(ctx, '.bench-stage') };
    },
    run: async (ctx) => {
      await ctx.page.evaluate(() => window.LEStudio.cmd('enhancePhoto'));
      await until(ctx.page, () => window.LEStudioEnhance && LEStudioEnhance.state().open && LEStudioEnhance.state().status, null, 60000);
      await ctx.page.evaluate(() => LEStudioEnhance.set({ light: 40, clean: 100, size: 1, tier: 'quick' }));
      const r = await ctx.page.evaluate(() => LEStudioEnhance.run());
      if (!r) throw new Error('no result: ' + await ctx.page.textContent('.bench-status'));
      await ctx.page.evaluate(() => LEStudioEnhance.result());
    },
    /* the stage only exists once the editor is open: measure the overlay from the run's start anyway */
    regionLate: true
  },
  {
    id: 'enhance photo: open + light (12 MP)',
    async setup(ctx) {
      const id = await photoLayer(ctx);
      return { id, region: stageRegion(ctx, '.bench-stage') };
    },
    regionLate: true,
    run: async (ctx) => {
      await ctx.page.evaluate(() => window.LEStudio.cmd('enhancePhoto'));
      await until(ctx.page, () => window.LEStudioEnhance && LEStudioEnhance.state().open && LEStudioEnhance.state().status && LEStudioEnhance.state().report, null, 120000);
      await ctx.page.evaluate(() => LEStudioEnhance.set({ light: 60, clean: 0, size: 1 }));
      await ctx.page.evaluate(() => LEStudioEnhance.result().then(() => null));
    }
  },
  {
    id: 'object remover (12 MP, stand-in model)',
    setup: eraserReady,
    run: async (ctx) => {
      await ctx.page.evaluate(() => LEStudioEraser.remove().then(() => null));   /* (its answer holds undo pixels: not sent back here) */
      await until(ctx.page, () => !LEStudioEraser.state().busy && LEStudioEraser.state().removed);
    }
  },
  {
    /* After a run: Use photo keeps the full-size result in the design (docs/ANIMATION-LOAD.md). */
    id: 'object remover: Use photo (12 MP)',
    async setup(ctx) {
      const p = await eraserReady(ctx);
      await ctx.page.evaluate(() => LEStudioEraser.remove().then(() => null));
      await until(ctx.page, () => !LEStudioEraser.state().busy && LEStudioEraser.state().removed);
      await ctx.page.waitForTimeout(800);
      return p;
    },
    run: async (ctx) => {
      const ok = await ctx.page.evaluate(() => LEStudioEraser.use().then((m) => !!m));
      if (!ok) throw new Error('Use photo gave nothing');
    }
  },
  /* Text reading's page preparation (PaddleOCR) on a 9 MP scan, the step before the line finder: on the page (the way it was
     before) and in the reader's worker. The models are not needed for this step. */
  ...['page', 'worker'].map((where) => ({
    id: 'text reading: prepare 9 MP (' + where + ')',
    async setup(ctx) {
      await ctx.page.waitForFunction(() => window.LE && LE.lazy && window.LEStudio, null, { timeout: 30000 });
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-ocr-paddle.js'));
      await ctx.page.evaluate(() => {
        const c = document.createElement('canvas'); c.width = 2600; c.height = 3460; const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 2600, 3460); g.addColorStop(0, '#f4f1ea'); g.addColorStop(1, '#8c877c'); x.fillStyle = g; x.fillRect(0, 0, 2600, 3460);
        x.save(); x.translate(1300, 1730); x.rotate(1.8 * Math.PI / 180); x.translate(-1300, -1730); x.fillStyle = '#1a1a1a'; x.font = '44px serif';
        for (let i = 0; i < 56; i++) x.fillText('A shaded, tilted page of text to read, line ' + i, 160, 200 + i * 58);
        x.restore(); window.__scan = c;
        if (LE.ocrPaddle._prep) return LE.ocrPaddle._prep.worker(document.createElement('canvas'), {}, 1280).catch(() => null);   /* the worker started */
      });
      return {};
    },
    run: (ctx) => ctx.page.evaluate((w) => w === 'worker' ? LE.ocrPaddle._prep.worker(window.__scan, {}, 1280).then(() => null) : Promise.resolve(LE.ocrPaddle._prep ? LE.ocrPaddle._prep.page(window.__scan, {}) : null).then(() => null), where)
  })),
  {
    id: 'depth map (12 MP)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/maps/depth_anything_v2_small_q4.onnx')) return { skip: 'depth model not on disk' };
      const id = await photoLayer(ctx);
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-maps.js'));
      return { id, region: layerRegion(ctx, id) };
    },
    run: (ctx, p) => ctx.page.evaluate((id) => LE.maps.generate(window.LEStudio.scene, id, 'depth').then(() => null), p.id)
  },
  {
    id: 'face maps (12 MP)',
    async setup(ctx) {
      if (!has(ctx.root, 'assets/models/maps/face_landmarks.onnx')) return { skip: 'face models not on disk' };
      const id = await photoLayer(ctx);
      await ctx.page.evaluate(() => LE.lazy('/assets/js/le-maps.js'));
      return { id, region: layerRegion(ctx, id) };
    },
    run: (ctx, p) => ctx.page.evaluate((id) => LE.maps.generate(window.LEStudio.scene, id, 'face').then(() => null), p.id)
  }
];
module.exports.photoLayer = photoLayer;
module.exports.until = until;
module.exports.layerRegion = layerRegion;
