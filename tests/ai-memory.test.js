'use strict';
/* AI models within a phone's memory (docs/AI-MEMORY.md):
 *  - le-ai-lean.js starts a model with its weights read where they are (no copy): the same answers as the whole file.
 *  - LE.modelFetch.tryBest: the best setting first, one lighter try after a memory or engine failure, none after a download
 *    failure; a tab ended during the best setting starts lighter next time; a closed tab does not count.
 *  - LE.modelFetch.keepMs: a model leaves memory 3 s after use on a phone (6 GB or less, or an iPhone), 60 s elsewhere.
 *  - Object remover Best is offered without a graphics card (it runs on the processor, marked as slower).
 *  - Object remover Best: a first download is stored and let go before the model starts (read back from storage, as Try
 *    again does), and a failure just after it tries the graphics card once more; otherwise the retry is the processor.
 *  - The object remover lets its model go after the last fill (the real MI-GAN model, when this copy has it). */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SITE_MODEL = path.join(ROOT, 'assets', 'models', 'inpaint', 'migan-512.onnx');
const MIGAN = process.env.LE_MIGAN_MODEL && fs.existsSync(process.env.LE_MIGAN_MODEL) ? process.env.LE_MIGAN_MODEL : (fs.existsSync(SITE_MODEL) ? SITE_MODEL : '');

async function bare(browser, base, h, viewport, init) {
  const p = await h.open(browser, base, '/offline.html', viewport || 'desktop');
  if (init) await p.evaluate(init);
  return p;
}

const cases = {
  'the lean start gives the same answer as the whole file, without copying the weights': async ({ browser, base, h }) => {
    const p = await bare(browser, base, h);
    await p.addScriptTag({ url: base + '/assets/vendor/ort/ort.wasm.min.js' });
    await p.addScriptTag({ url: base + '/assets/js/le-ai-lean.js' });
    const r = await p.evaluate(async (b) => {
      ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
      ort.env.wasm.wasmPaths = { mjs: b + '/assets/vendor/ort/ort-wasm-simd-threaded.module.js', wasm: b + '/assets/vendor/ort/ort-wasm-simd-threaded.wasm' };
      const buf = await (await fetch(b + '/assets/models/u2netp.onnx')).arrayBuffer();
      const side = 320, n = 3 * side * side, x = new Float32Array(n);
      for (let i = 0; i < n; i++) x[i] = ((i * 2654435761) >>> 0) / 4294967296 - 0.5;
      const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
      const run = async (s) => { const o = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, side, side]) }); return Array.from(o[s.outputNames[0]].data); };
      const sp = LEAiLean.split(buf);
      const plain = await run(await ort.InferenceSession.create(new Uint8Array(buf), opts));
      const lean = await run(await LEAiLean.create(ort, buf, opts));
      const last = LEAiLean.last;
      let diff = 0; for (let i = 0; i < plain.length; i++) diff = Math.max(diff, Math.abs(plain[i] - lean[i]));
      let threw = false; try { LEAiLean.split(new Uint8Array([8, 1, 18, 200])); } catch (e) { threw = true; }
      window.LE_AI_LEAN = false;
      await LEAiLean.create(ort, buf, opts);
      const off = LEAiLean.last.split;
      window.LE_AI_LEAN = undefined;
      return { file: buf.byteLength, graph: sp.graph.length, moved: sp.moved, same: sp.data.buffer === buf, last, diff, n: plain.length, threw, off };
    }, base);
    h.assert(r.n > 1000, 'output size ' + r.n);
    h.assert.equal(r.diff, 0, 'the lean start answers differently');
    h.assert(r.last.split && r.last.moved > 10, 'the weights were not read in place: ' + JSON.stringify(r.last));
    h.assert(r.graph < r.file / 10, 'the rewritten index is ' + r.graph + ' bytes of ' + r.file);
    h.assert(r.same, 'the weights are not the downloaded buffer itself');
    h.assert(r.threw, 'a file that is not a model was read');
    h.assert.equal(r.off, false, 'LE_AI_LEAN = false still split');
    h.assert.noErrors(p);
  },

  'the best setting first, one lighter try after a memory failure, none after a download failure': async ({ browser, base, h }) => {
    const p = await bare(browser, base, h);
    await p.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
    const r = await p.evaluate(async () => {
      localStorage.clear();
      const F = LE.modelFetch, calls = [];
      const fail = (code) => () => { calls.push('best:' + code); const e = new Error('x'); e.code = code; return Promise.reject(e); };
      const light = () => { calls.push('light'); return Promise.resolve({ ok: true }); };
      const a = await F.tryBest('t1', fail('memory'), light);
      const b = await F.tryBest('t2', fail('engine'), light);
      let c = null; try { await F.tryBest('t3', fail('download'), light); } catch (e) { c = e.code; }
      let d = null; try { await F.tryBest('t4', fail('memory'), () => { calls.push('light-fails'); const e = new Error('y'); e.code = 'memory'; return Promise.reject(e); }); } catch (e) { d = e.code; }
      const ok = await F.tryBest('t5', () => Promise.resolve({ best: true }), light);
      return { a, b, c, d, ok, calls, left: Object.keys(localStorage).filter((k) => /^le-ai-run:/.test(k)) };
    });
    h.assert(r.a.lighter && r.b.lighter, 'lighter try not marked: ' + JSON.stringify([r.a, r.b]));
    h.assert.equal(r.c, 'download', 'a download failure was retried');
    h.assert.equal(r.d, 'memory', 'a failed lighter try is not reported');
    h.assert(r.ok.best && !r.ok.lighter);
    h.assert.equal(JSON.stringify(r.calls), JSON.stringify(['best:memory', 'light', 'best:engine', 'light', 'best:download', 'best:memory', 'light-fails']));
    h.assert.equal(JSON.stringify(r.left), JSON.stringify([]), 'run markers left behind');
  },

  'a tab ended during the best setting starts lighter next time; a tab closed by the person does not': async ({ browser, base, h }) => {
    const p = await bare(browser, base, h);
    await p.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
    /* a run that never ended, left by a page that is gone */
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('le-ai-run:crash', '1'); });
    const r = await p.evaluate(async () => {
      const F = LE.modelFetch, seen = [];
      const best = () => { seen.push('best'); return Promise.resolve({}); }, light = () => { seen.push('light'); return Promise.resolve({}); };
      await F.tryBest('crash', best, light);
      await F.tryBest('crash', best, light);   /* remembered */
      await F.tryBest('fresh', best, light);
      return { seen, kept: !!localStorage.getItem('le-ai-light:crash') };
    });
    h.assert.equal(JSON.stringify(r.seen), JSON.stringify(['light', 'light', 'best']));
    h.assert(r.kept, 'the lighter start is not remembered');
    /* closing the tab mid-run (pagehide) clears its marker, so the next page starts with the best setting */
    const q = await bare(browser, base, h);
    await q.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
    const left = await q.evaluate(() => {
      localStorage.clear();
      LE.modelFetch.tryBest('closing', () => new Promise(() => {}), () => Promise.resolve({}));
      const during = localStorage.getItem('le-ai-run:closing');
      window.dispatchEvent(new Event('pagehide'));
      return { during, after: localStorage.getItem('le-ai-run:closing') };
    });
    h.assert.equal(left.during, '1', 'no marker while the best setting runs');
    h.assert.equal(left.after, null, 'a closed tab counts as a crash');
  },

  'a model leaves memory 3 s after use on a phone or an iPhone, after a minute on a computer': async ({ browser, base, h }) => {
    const p = await bare(browser, base, h);
    await p.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
    const r = await p.evaluate(() => {
      const F = LE.modelFetch, out = {}, nav = Object.getPrototypeOf(navigator);
      const set = (mem, ua) => {
        Object.defineProperty(navigator, 'deviceMemory', { configurable: true, get: () => mem });
        Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
      };
      const save = LE.device;
      LE.device = null;   /* the fallback of a page without LE.device.memoryGB */
      set(8, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0'); out.computer = F.keepMs();
      set(4, 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile'); out.phone4 = F.keepMs();
      set(undefined, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'); out.iphone = F.keepMs();
      set(undefined, 'Mozilla/5.0 (X11; Linux x86_64) Firefox/133.0'); out.unknown = F.keepMs();
      window.LE_MODEL_KEEP_MS = 5; out.forced = F.keepMs(); delete window.LE_MODEL_KEEP_MS;
      LE.device = { memoryGB: () => 6 }; out.device6 = F.keepMs();
      LE.device = save;
      delete navigator.deviceMemory; delete navigator.userAgent; void nav;
      return out;
    });
    h.assert.equal(JSON.stringify(r), JSON.stringify({ computer: 60000, phone4: 3000, iphone: 3000, unknown: 60000, forced: 5, device6: 3000 }));
  },

  'Object remover Best is offered without a graphics card, on the processor and marked as slower': async ({ browser, base, h }) => {
    const p = await h.open(browser, base, '/studio/', 'desktop');
    await p.evaluate(() => { try { Object.defineProperty(navigator, 'gpu', { configurable: true, get: () => undefined }); } catch (e) { /* read-only */ } });
    await p.waitForFunction(() => window.LE && LE.modules && LE.modules.need);
    await p.evaluate(() => LE.modules.need('inpaintlib'));
    const s = await p.evaluate(() => { LE.inpaint._reset(); return LE.inpaint.status(); });
    h.assert(s.best.state !== 'unsupported', 'Best is switched off without a graphics card: ' + s.best.why);
    h.assert(s.best.processor && s.best.experimental, 'not marked as slower: ' + JSON.stringify(s.best));
    h.assert.equal(s.quick.state === 'unsupported', false);
  },

  'Object remover Best: a first download is stored and let go before the model starts; a failure just after it tries the graphics card again': async ({ browser, base, h }) => {
    const p = await h.open(browser, base, '/studio/', 'desktop');
    await p.waitForFunction(() => window.LE && LE.modules && LE.modules.need);
    await p.evaluate(() => LE.modules.need('inpaintlib'));
    const r = await p.evaluate(async () => {
      const I = LE.inpaint, url = I.TIERS.best.model.url, c = await caches.open(I.CACHE);
      await c.delete(url);
      let calls = 0, said = 0;
      const storing = { get: async () => { calls++; await c.put(url, new Response('x')); return { buf: new ArrayBuffer(8), cached: false }; } };
      const noRoom = { get: async () => { calls++; return { buf: new ArrayBuffer(8), cached: false }; } };
      const t0 = performance.now();
      const a = await I._fetchFirst(storing, { onProgress: () => { said++; } });
      const waited = performance.now() - t0;
      const b = await I._fetchFirst(storing, {});           /* stored now: nothing is fetched here */
      const callsAfterB = calls;
      await c.delete(url);
      const d = await I._fetchFirst(noRoom, {});
      await c.delete(url);
      return { a: { fresh: a.fresh, stored: a.stored, bytes: !!a.bytes }, waited, b: b.fresh, callsAfterB,
        d: { fresh: d.fresh, stored: d.stored, bytes: d.bytes && d.bytes.byteLength },
        retry: [I._retryOn(a), I._retryOn(b), I._retryOn(d), I._retryOn(null)] };
    });
    h.assert(r.a.fresh && r.a.stored && !r.a.bytes, 'a stored first download was not let go: ' + JSON.stringify(r.a));
    h.assert(r.waited >= 700, 'no pause after the first download (' + Math.round(r.waited) + ' ms)');
    h.assert.equal(r.b, false, 'a stored model counted as a first download');
    h.assert.equal(r.callsAfterB, 1, 'a stored model was fetched again before the start');
    h.assert(r.d.fresh && !r.d.stored && r.d.bytes === 8, 'a model with no room to store was not handed on: ' + JSON.stringify(r.d));
    h.assert.equal(JSON.stringify(r.retry), JSON.stringify(['webgpu', 'wasm', 'wasm', 'wasm']), 'the one retry');
    h.assert.noErrors(p);
  },

  'a large cut-out model that runs out of memory tries once with the light 512 px model, which is never listed': async ({ browser, base, h }) => {
    const p = await bare(browser, base, h);
    await p.addScriptTag({ url: base + '/assets/js/le-bgremove.js' });
    await p.addScriptTag({ url: base + '/assets/js/le-bgremove-pro.js' });
    const r = await p.evaluate(async () => {
      const bg = LE.bgRemove, tried = [];
      const light = bg.model('birefnet-lite-512');
      bg.load = (id) => { tried.push(id); if (id === 'birefnet-lite-512') return Promise.resolve({}); const e = new Error('out of memory'); e.code = 'memory'; return Promise.reject(e); };
      bg.run = () => Promise.resolve({ mask: new ImageData(8, 8), width: 8, height: 8, png: null, stats: { coverage: 0.5 } });
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
      const out = await bg.cutout(cv, { model: 'birefnet' });
      let wasm = null; tried.length = 0;
      bg.load = (id) => { tried.push(id); const e = new Error('out of memory'); e.code = 'memory'; return Promise.reject(e); };
      try { await bg.cutout(cv, { model: 'u2netp' }); } catch (e) { wasm = e.code; }
      return { model: out.model, retried: out.retried, listed: light && light.listed, size: light && light.size, ids: LE.bgRemovePro.ids, menu: bg.models().filter((m) => m.listed).map((m) => m.id), wasmTried: tried, wasm };
    });
    h.assert.equal(r.model, 'birefnet-lite-512', 'the light model did not take over');
    h.assert(r.retried, 'not marked as a retry');
    h.assert.equal(r.size, 512);
    h.assert.equal(r.listed, false, 'the light model is listed');
    h.assert(r.ids.indexOf('birefnet-lite-512') < 0 && r.menu.indexOf('birefnet-lite-512') < 0, 'the light model is offered: ' + JSON.stringify([r.ids, r.menu]));
    h.assert(r.wasmTried.indexOf('birefnet-lite-512') < 0, 'a processor model fell back to the graphics-card one: ' + JSON.stringify(r.wasmTried));
  },

  'the object remover lets its model go after the last fill (the real MI-GAN model, when this copy has it)': async ({ browser, base, h }) => {
    if (!MIGAN) return console.log('       skip: no MI-GAN model (assets/models/inpaint/migan-512.onnx or LE_MIGAN_MODEL)');
    const p = await h.open(browser, base, '/studio/', 'desktop');
    await p.context().route('https://huggingface.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/octet-stream', body: fs.readFileSync(MIGAN), headers: { 'access-control-allow-origin': '*' } }));
    await p.waitForFunction(() => window.LE && LE.modules && LE.modules.need);
    await p.evaluate(() => LE.modules.need('inpaintlib'));
    const r = await p.evaluate(async () => {
      window.LE_MODEL_KEEP_MS = 300;
      const W = 320, H = 240, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#3a7bd5'); g.addColorStop(1, '#f2c94c'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = '#d33'; x.fillRect(140, 100, 40, 40);
      const m = new Uint8Array(W * H); for (let y = 95; y < 145; y++) for (let i = 135; i < 185; i++) m[y * W + i] = 255;
      const res = await LE.inpaint.fill({ canvas: cv, mask: { data: m, width: W, height: H }, tier: 'quick' });
      const right = LE.inpaint._alive();
      await new Promise((ok) => setTimeout(ok, 900));
      return { tier: res.tier, right, later: LE.inpaint._alive() };
    });
    h.assert.equal(r.tier, 'quick');
    h.assert(r.right, 'the model was gone straight after the fill');
    h.assert.equal(r.later, false, 'the model is still in memory after the quiet spell');
  }
};
module.exports = cases;
