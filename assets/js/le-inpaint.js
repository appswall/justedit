/* JustEdit object remover: takes something out of a photo and fills in what was behind it, on this device.  window.LE.inpaint
 *
 * Loaded on demand (studio module "inpaintlib" in le-studio-lazy.js). Nothing here runs or downloads before that.
 *
 * Two tiers, each an AI fill model run by onnxruntime-web in a worker (le-inpaint-worker.js, pixel work in
 * le-inpaint-core.js):
 *   quick  MI-GAN (MIT), about 28 MB, on the processor. Runs on any device with WebAssembly SIMD.
 *   best   LaMa (Apache-2.0), about 208 MB, on the graphics card (WebGPU). Better at large areas and repeating patterns.
 *          Where the graphics card cannot run it, or it runs out of memory, Best runs once more on the processor: the same
 *          model and the same fill, only slower (LE.modelFetch.tryBest; docs/AI-MEMORY.md). A device whose tab was ended
 *          under the graphics card starts on the processor from then on. A first download is stored and let go before
 *          the model starts (fetchFirst), and a failure just after it tries the graphics card once more instead.
 * Only the painted area changes. Every other pixel of the photo is left exactly as it was.
 * The model leaves memory LE.modelFetch.keepMs() after the last fill (at once on a phone): the next fill starts it again.
 *
 *   LE.inpaint.TIERS                        -> { quick: {...}, best: {...} }
 *   LE.inpaint.status()                     -> Promise<{ quick: S, best: S }>
 *        S = { state: 'ready' | 'download' | 'unsupported', why, downloadBytes, modelBytes, cached }
 *   LE.inpaint.pick(status, wish)           -> { tier, note }   the tier to run: the wish when it can run here, else quick
 *   LE.inpaint.fill({ canvas, mask, tier, signal, onProgress })
 *        canvas: the photo (a canvas of your own: it is CHANGED in place, part by part)
 *        mask:   { data: Uint8Array, width, height }   above 127 = remove; may be smaller than the photo
 *        -> Promise<{ tier, note, ms, undo: [{ x, y, before: ImageData }] }>   put `before` back in reverse order to undo
 *        onProgress({ stage: 'download' | 'start' | 'fill', loaded, total, fraction, part, parts })
 *        Rejects with err.code = 'cancelled' | 'empty' | 'all' | 'download' | 'offline' | 'integrity' | 'memory' | 'engine' |
 *        'unsupported'. A rejected or cancelled run leaves the canvas as it was.
 *   LE.inpaint.prefetch(tier, onProgress, signal) / remove(tier) / unload()
 */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.inpaint) return;

  var CACHE = 'le-models-v1';
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var WORKER = new URL('le-inpaint-worker.js', me).href, CORE = new URL('le-inpaint-core.js', me).href, FETCHER = new URL('le-model-fetch.js', me).href;

  /* Model sources, in order (owner's rule, docs/DEPLOY.md "Model downloads"): Hugging Face pinned to a commit, then the
     backup copy on agents.justedit.io (docs/DEPLOY.md 4h). These files are too big for justedit.io itself, so it is not a
     source. Size and SHA-256 are checked after every download. `key` is only the file's name on this device. */
  var QUICK = {
    id: 'migan-512',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b/migan-512.onnx' }
    ],
    key: 'assets/models/inpaint/migan-512.onnx', bytes: 28079181,
    sha256: '6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b',
    label: 'Object remover (Quick)', licence: 'MIT (MI-GAN, Picsart AI Research)', source: 'github.com/Picsart-AI-Research/MI-GAN'
  };
  /* The larger model. It needs the graphics card: on a processor one fill takes minutes, so status() offers it only where
     WebGPU works. Keep `key` in the middle of each entry: scripts/build.js (scanModelCatalogue) splits the text half way
     between two keys to know which sources belong to which file. */
  var BEST = {
    id: 'lama-512',
    sources: [
      { host: 'huggingface', url: 'https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx' },
      { host: 'site', url: 'https://agents.justedit.io/models/1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6/lama-512.onnx' }
    ],
    key: 'assets/models/inpaint/lama-512.onnx', bytes: 208044816,
    sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
    label: 'Object remover (Best)', licence: 'Apache-2.0 (LaMa, Samsung AI Center)', source: 'github.com/advimman/lama'
  };
  var ENGINE = { wasm: 'assets/vendor/ort/ort-wasm-simd-threaded.wasm', gpu: 'assets/vendor/ort-webgpu/ort-wasm-simd-threaded.asyncify.wasm', wasmBytes: 1801878, gpuBytes: 4182412 };
  var TIERS = {
    quick: { id: 'quick', name: 'Quick', model: QUICK, kind: 'migan', ep: 'wasm', engine: ENGINE.wasm, engineBytes: ENGINE.wasmBytes },
    best: { id: 'best', name: 'Best', model: BEST, kind: 'lama', ep: 'webgpu', engine: ENGINE.gpu, engineBytes: ENGINE.gpuBytes }
  };
  [QUICK, BEST].forEach(function (m) { m.url = new URL(m.key, ROOT).href; });
  var SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  var MODEL_SIDE = 512;
  var MAX_VIEW = 9e6;     /* pixels: a bigger part of the photo is filled a little smaller and enlarged */

  (global.LE_SUPPORT_DEFS = global.LE_SUPPORT_DEFS || []).push(
    { id: 'studio.object-remover', name: 'Object remover', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker'], wants: ['device-memory-4gb'], memoryMB: 600, downloadMB: 28, engineMB: 2, note: 'Runs on the processor.' },
    { id: 'studio.object-remover-best', name: 'Object remover, Best', group: 'On-device AI', needs: ['wasm', 'wasm-simd', 'worker'], wants: ['webgpu', 'device-memory-8gb'], memoryMB: 1500, downloadMB: 208, engineMB: 4, note: 'Fastest with a graphics card. Without one it takes longer.' });
  function describe() {
    if (!global.LEPwa || typeof global.LEPwa.describeModel !== 'function') return;
    global.LEPwa.describeModel(QUICK.id, { name: 'Object remover (Quick)', about: 'MI-GAN (MIT)' });
    global.LEPwa.describeModel(BEST.id, { name: 'Object remover (Best)', about: 'LaMa (Apache-2.0)' });
  }
  if (global.LEPwa) describe(); else global.addEventListener('le-pwa-ready', describe, { once: true });

  function coded(msg, code) { var e = new Error(msg); e.code = code; return e; }
  function cancelled() { var e = coded('Cancelled', 'cancelled'); e.name = 'AbortError'; return e; }
  function isAbort(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function script(src) {
    if (LE.lazy) return LE.lazy(src);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function core() { return global.LEInpaintCore ? Promise.resolve(global.LEInpaintCore) : script(CORE).then(function () { return global.LEInpaintCore; }); }
  function fetcher() { return LE.modelFetch ? Promise.resolve(LE.modelFetch) : script(FETCHER).then(function () { return LE.modelFetch; }); }

  /* ---------- what can run here ---------- */
  var gpuP = null;
  function gpu() {
    if (gpuP) return gpuP;
    gpuP = Promise.resolve().then(function () {
      if (!navigator.gpu || typeof navigator.gpu.requestAdapter !== 'function') return { ok: false, why: 'This browser cannot use the graphics card for AI yet. A current Chrome or Edge can.' };
      return navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).then(function (a) {
        if (!a) {
          /* it answered before: gone for now (a driver that stopped), not missing */
          gpuP = null;
          var was = false; try { was = localStorage.getItem('le-gpu-ok') === '1'; } catch (e) { /* private window */ }
          if (was) return { ok: true, why: '' };
          return { ok: false, why: 'This device has no graphics card the browser can use.' };
        }
        try { localStorage.setItem('le-gpu-ok', '1'); } catch (e) { /* private window */ }
        var room = a.limits ? Math.min(a.limits.maxStorageBufferBindingSize || 0, a.limits.maxBufferSize || 0) / 1048576 : 0;
        if (room && room < 120) return { ok: false, why: 'The graphics card in this device does not have the room it needs.' };
        if (LE.perf && LE.perf.mode && LE.perf.mode() === 'saver') return { ok: false, saver: true, why: 'Battery saver is on in Settings. Switch it off to use Best.' };
        return { ok: true, why: '' };
      });
    }).catch(function () { gpuP = null; return { ok: true, why: '' }; });   /* no answer now: a try says what happens */
    return gpuP;
  }
  function base() {
    var simd = false;
    try { simd = typeof WebAssembly === 'object' && WebAssembly.validate(SIMD); } catch (e) { simd = false; }
    if (!simd) return 'This browser is too old for the object remover. A current Chrome, Edge, Firefox or Safari can run it.';
    if (typeof Worker !== 'function') return 'This browser cannot run background workers, which the object remover needs.';
    return '';
  }
  /* Under 4 GB, or an iPhone or iPad (Safari gives no figure; 6 GB is assumed, and a Safari page gets far less than Best's
     2 GB of that): Best is offered all the same, marked experimental. */
  function small() {
    var m = navigator.deviceMemory;
    if (m) return m < 4;
    return !!(LE.device && LE.device.ios && LE.device.ios());
  }
  /* What is remembered about Best: it never switches it off, it only stops it being picked by itself. */
  function past() {
    var h = LE.support && LE.support.history ? LE.support.history('studio.object-remover-best') : null;
    return h && h.fail ? { failed: true, crashed: !!h.crash } : { failed: false, crashed: false };
  }
  function cached(url) {
    if (!global.caches) return Promise.resolve(false);
    return caches.open(CACHE).then(function (c) { return c.match(url); }).then(function (r) { return !!r; }, function () { return false; });
  }
  function one(t) {
    var why = base();
    /* no graphics card for Best: it runs on the processor instead (slower), so only Battery saver turns it off */
    var can = why ? Promise.resolve(why) : t.ep === 'webgpu' ? gpu().then(function (g) { return g.ok || !g.saver ? '' : g.why; }) : Promise.resolve('');
    return Promise.all([can, cached(t.model.url), cached(new URL(t.engine, ROOT).href)]).then(function (r) {
      if (r[0]) return { state: 'unsupported', why: r[0], downloadBytes: 0, modelBytes: 0, cached: r[1] };
      /* deviceMemory is a guess (rounded, capped): Best is offered all the same, marked experimental. */
      var p = t.id === 'best' ? past() : {};
      return { state: r[1] ? 'ready' : 'download', why: '', failed: !!p.failed, crashed: !!p.crashed, experimental: t.ep === 'webgpu' && small(), modelBytes: r[1] ? 0 : t.model.bytes, downloadBytes: (r[1] ? 0 : t.model.bytes) + (r[2] ? 0 : t.engineBytes), cached: r[1] };
    });
  }
  function status() {
    return Promise.all([one(TIERS.quick), one(TIERS.best), gpu()]).then(function (r) {
      if (!r[2].ok && r[1].state !== 'unsupported') { r[1].experimental = true; r[1].processor = true; }   /* says it may be slower */
      return { quick: r[0], best: r[1] };
    });
  }
  function pick(s, wish) {
    if (wish === 'best' && s.best.state === 'unsupported') return { tier: 'quick', note: s.best.why + ' Quick was used instead.' };
    return { tier: wish === 'best' ? 'best' : 'quick', note: '' };
  }

  /* ---------- the model and its worker ---------- */
  var worker = null, loaded = null, seq = 0, pending = {}, onEngine = null;   /* onEngine: the AI engine's own download (le-ai-engine.js) */
  var idleT = null, busy = 0;
  /* After the last fill the model leaves memory (LE.modelFetch.keepMs(): at once on a phone, after a minute elsewhere). */
  function idle() {
    if (idleT) clearTimeout(idleT);
    var ms = LE.modelFetch && LE.modelFetch.keepMs ? LE.modelFetch.keepMs() : 60000;
    idleT = setTimeout(function () { idleT = null; if (worker && !busy && !Object.keys(pending).length) kill(); }, ms);
  }
  function kill(err) {
    if (idleT) { clearTimeout(idleT); idleT = null; }
    if (worker) { worker.terminate(); worker = null; }
    loaded = null;
    Object.keys(pending).forEach(function (k) { pending[k].reject(err || cancelled()); delete pending[k]; });
  }
  function start() {
    if (worker) return;
    worker = new Worker(WORKER);
    worker.onmessage = function (e) {
      var d = e.data, p = pending[d.id];
      if (d.type === 'engine') { if (onEngine) onEngine(d); return; }
      if (!p || d.type === 'progress') return;
      delete pending[d.id];
      if (d.ok) p.resolve(d); else p.reject(coded(d.error || 'The object remover stopped.', /memory|allocation|code \d+|out of/i.test(d.error || '') ? 'memory' : 'engine'));
    };
    worker.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); kill(coded((e && e.message) || 'The object remover stopped.', 'engine')); };
  }
  function call(type, payload, transfer) {
    start();
    return new Promise(function (resolve, reject) {
      var id = ++seq, msg = payload || {};
      pending[id] = { resolve: resolve, reject: reject };
      msg.id = id; msg.type = type;
      worker.postMessage(msg, transfer || []);
    });
  }
  async function bytesOf(t, onProgress, signal) {
    var F = await fetcher();
    try { return (await F.get(t.model, { onProgress: onProgress, signal: signal, root: ROOT })).buf; }
    catch (e) {
      if (isAbort(e)) throw cancelled();
      if (e.code === 'offline') e.message = 'You are offline, and the object remover has not been downloaded yet. Connect once, then it works offline.';
      throw e;
    }
  }
  async function load(t, onProgress, signal, given) {
    if (loaded === t.id + '@' + t.ep && worker) return;
    var bytes = given && given.byteLength ? given : await bytesOf(t, onProgress, signal);
    if (signal && signal.aborted) throw cancelled();
    if (onProgress) onProgress({ stage: 'start', fraction: 0 });
    if (worker) kill();
    onEngine = onProgress ? function (d) { onProgress(d.fraction >= 1 ? { stage: 'start', fraction: 0 } : { loaded: d.loaded, total: d.total, fraction: d.fraction, cached: false }); } : null;
    try {
      await call('init', { bytes: bytes, kind: t.kind, ep: t.ep, ortBase: new URL('assets/vendor/ort/', ROOT).href, webgpuBase: new URL('assets/vendor/ort-webgpu/', ROOT).href }, [bytes]);
    } catch (e) {
      if (!isAbort(e)) kill(e);
      throw e;
    } finally { onEngine = null; }
    loaded = t.id + '@' + t.ep;
  }

  /* ---------- the fill ---------- */
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  /* The painted area inside `view` at w x h, as one byte per pixel. */
  function maskPart(maskCv, sx, sy, view, w, h) {
    var c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(maskCv, view.x * sx, view.y * sy, view.w * sx, view.h * sy, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h);
    for (var i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] > 100 ? 255 : 0;
    return out;
  }
  /* Where a worker can draw (OffscreenCanvas), the parts go to it as pictures (le-inpaint-worker.js): the page reads none
     of a part's pixels (up to 9 MP each). window.LE_INPAINT_ON_PAGE keeps the old way. */
  function pictures() { return typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function' && !window.LE_INPAINT_ON_PAGE; }
  function maskCanvas(m) {
    var c = canvasOf(m.width, m.height), x = c.getContext('2d'), im = x.createImageData(m.width, m.height);
    for (var i = 0; i < m.data.length; i++) im.data[i * 4 + 3] = m.data[i];
    x.putImageData(im, 0, 0);
    return c;
  }
  /* A first download of Best is the heaviest moment of a run: the 208 MB file arrives, is checked and is stored, all in
     memory at once, and the model starting on top of that ended the first run on an iPhone, while Try again (the model
     read back from storage) worked. So a first download is stored and let go, the page waits a moment for that memory to
     be given back, and the model is then read back from storage, as Try again does. Where it could not be stored (no
     room), the downloaded bytes are used as they are, so nothing downloads twice.
       -> { fresh: this run downloaded it, stored: and it is now in storage, bytes: the file when it could not be stored } */
  var SETTLE_MS = 800;
  function settle() { return new Promise(function (r) { setTimeout(r, SETTLE_MS); }); }
  async function fetchFirst(F, o) {
    var t = TIERS.best;
    if ((worker && loaded && loaded.indexOf(t.id + '@') === 0) || (await cached(t.model.url))) return { fresh: false };
    var say = o.onProgress || function () {}, r;
    try { r = await F.get(t.model, { onProgress: function (q) { say({ stage: 'download', loaded: q.loaded, total: q.total, fraction: q.fraction, cached: q.cached }); }, signal: o.signal, root: ROOT }); }
    catch (e) {
      if (isAbort(e)) throw cancelled();
      if (e.code === 'offline') e.message = 'You are offline, and the object remover has not been downloaded yet. Connect once, then it works offline.';
      throw e;
    }
    if (r.cached || !(await cached(t.model.url))) return { fresh: !r.cached, stored: false, bytes: r.buf };
    r = null;
    await settle();
    return { fresh: true, stored: true };
  }
  /* The one lighter try: just after a first download that is now stored, Best once more on the graphics card with the
     model read back from storage (what Try again did); otherwise Best on the processor. */
  function retryOn(pre) { return pre && pre.fresh && pre.stored ? 'webgpu' : 'wasm'; }
  /* Best is watched (LE.support.guard): a tab it takes down is remembered, so it is asked about before it starts again. */
  /* Best: the graphics card first; when that fails for memory or the engine, once more on the processor (the same model,
     slower). Without a graphics card it starts on the processor. Either way the model then leaves memory (idle()). */
  function bestFill(o) {
    return Promise.all([fetcher(), gpu()]).then(async function (r) {
      var F = r[0], pre = await fetchFirst(F, o);
      var take = function () { var b = pre.bytes; pre.bytes = null; return b; };   /* unstored bytes go to the first start only */
      var on = function (ep) { return fillNow(Object.assign({}, o, { ep: ep, bytes: take() })); };
      if (!r[1].ok) return on('wasm');
      if (!F.tryBest) return on('webgpu');   /* an older le-model-fetch.js */
      return F.tryBest('inpaint-best', function () { return on('webgpu'); }, function () {
        if (o.signal && o.signal.aborted) return Promise.reject(cancelled());
        var ep = retryOn(pre);
        kill();
        return (ep === 'webgpu' ? settle() : Promise.resolve()).then(function () { return on(ep); });
      });
    });
  }
  function fill(o) {
    var S = LE.support, run;
    busy++;
    if (idleT) { clearTimeout(idleT); idleT = null; }
    if (!o || o.tier !== 'best') run = fillNow(o);
    else if (!S || !S.guard) run = bestFill(o);
    else run = S.guard('studio.object-remover-best', function () { return bestFill(o); }).then(function (r) { S.reportSuccess('studio.object-remover-best'); return r; });
    var done = function () { busy--; idle(); };
    return run.then(function (r) { done(); return r; }, function (e) { done(); throw e; });
  }
  async function fillNow(o) {
    var t0 = performance.now(), signal = o.signal, cv = o.canvas, m = o.mask, say = o.onProgress || function () {};
    if (signal && signal.aborted) throw cancelled();
    var C = await core(), W = cv.width, H = cv.height;
    var painted = 0;
    for (var i = 0; i < m.data.length; i++) if (m.data[i] > 127) painted++;
    if (!painted) throw coded('Paint over something first.', 'empty');
    if (painted > m.data.length * 0.8) throw coded('Almost the whole photo is painted, so there is nothing to fill it from. Paint a smaller area.', 'all');
    var s = await status(), p = pick(s, o.tier), t = TIERS[p.tier];
    if (s[p.tier].state === 'unsupported') throw coded(s[p.tier].why, 'unsupported');
    if (o.ep && o.ep !== t.ep) t = Object.assign({}, t, { ep: o.ep, engine: ENGINE.wasm, engineBytes: ENGINE.wasmBytes });   /* Best on the processor */
    var undo = [], x = cv.getContext('2d');
    var onAbort = function () { kill(cancelled()); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      await load(t, function (q) { say(q.stage === 'start' ? q : { stage: 'download', loaded: q.loaded, total: q.total, fraction: q.fraction, cached: q.cached }); }, signal, o.bytes);
      var edge = Math.max(2, Math.round(Math.max(W, H) * 0.0022));   /* the painted line plus a hair, so no outline of the object is left */
      var list = C.regions(m.data, m.width, m.height, { W: W, H: H, min: MODEL_SIDE, grow: edge * 2 });
      var mcv = maskCanvas(m), sx = m.width / W, sy = m.height / H, pics = pictures(), sent = false;
      for (var k = 0; k < list.length; k++) {
        if (signal && signal.aborted) throw cancelled();
        say({ stage: 'fill', part: k + 1, parts: list.length, fraction: k / list.length });
        var v = list[k].view, q = Math.min(1, Math.sqrt(MAX_VIEW / (v.w * v.h))), w = Math.max(1, Math.round(v.w * q)), h = Math.max(1, Math.round(v.h * q));
        var res, out, b;
        if (pics) {
          /* pictures to the worker: it draws, reads, grows and fills exactly as below, lays the fill on its copy of the photo
             the same way, and gives back the finished patch around the hole */
          var msg = { width: w, height: h, rect: [v.x, v.y, v.w, v.h], mrect: [v.x * sx, v.y * sy, v.w * sx, v.h * sy], grow: Math.max(1, Math.round(edge * q)), feather: Math.max(1, Math.round(edge * q)), last: k === list.length - 1 };
          msg.mask = await createImageBitmap(mcv);
          if (!sent) { msg.photo = await createImageBitmap(cv); sent = true; }
          res = await call('fill', msg, [msg.mask].concat(msg.photo ? [msg.photo] : []));
          if (res.patch) {
            /* the worker laid the fill on the photo already: the finished patch goes in as it is, and is what undo keeps */
            var pw = res.patch.width, ph = res.patch.height;
            undo.push({ x: res.at[0], y: res.at[1], before: x.getImageData(res.at[0], res.at[1], pw, ph) });
            x.save(); x.globalCompositeOperation = 'copy'; x.beginPath(); x.rect(res.at[0], res.at[1], pw, ph); x.clip();
            x.drawImage(res.patch, res.at[0], res.at[1]);
            x.restore();
            res.patch.close();
          }
          continue;
        } else {
          var part = canvasOf(w, h), px = part.getContext('2d', { willReadFrequently: true });
          px.imageSmoothingQuality = 'high';
          px.drawImage(cv, v.x, v.y, v.w, v.h, 0, 0, w, h);
          var img = px.getImageData(0, 0, w, h), mk = C.grow(maskPart(mcv, sx, sy, v, w, h), w, h, Math.max(1, Math.round(edge * q)));
          res = await call('fill', { width: w, height: h, data: img.data.buffer, mask: mk.buffer, feather: Math.max(1, Math.round(edge * q)) }, [img.data.buffer, mk.buffer]);
          out = canvasOf(w, h);
          out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(res.data), w, h), 0, 0);
          b = box(new Uint8ClampedArray(res.data), w, h);
        }
        /* only the hole's own box is kept for undo, and only painted pixels are drawn over */
        if (b) {
          var X = Math.max(0, Math.floor(v.x + b.x / q) - 1), Y = Math.max(0, Math.floor(v.y + b.y / q) - 1);
          var X2 = Math.min(W, Math.ceil(v.x + (b.x + b.w) / q) + 1), Y2 = Math.min(H, Math.ceil(v.y + (b.y + b.h) / q) + 1);
          undo.push({ x: X, y: Y, before: x.getImageData(X, Y, X2 - X, Y2 - Y) });
          x.save();
          x.globalCompositeOperation = 'source-atop';   /* a see-through photo keeps its shape */
          x.imageSmoothingQuality = 'high';
          if (q === 1) x.drawImage(out, v.x, v.y); else x.drawImage(out, 0, 0, w, h, v.x, v.y, v.w, v.h);
          x.restore();
        }
        if (out && out.close) out.close();
      }
      say({ stage: 'fill', part: list.length, parts: list.length, fraction: 1 });
      return { tier: p.tier, note: p.note, ms: Math.round(performance.now() - t0), undo: undo };
    } catch (e) {
      undo.reverse().forEach(function (u) { x.putImageData(u.before, u.x, u.y); });
      if (worker) try { worker.postMessage({ type: 'forget' }); } catch (e0) { /* gone */ }   /* the photo the worker kept for the parts */
      if (isAbort(e) || (signal && signal.aborted)) throw cancelled();
      if (!e.code) e.code = /memory|allocation/i.test((e && e.message) || '') ? 'memory' : 'engine';
      if (e.code === 'memory' || e.code === 'engine') kill(e);
      throw e;
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
  function box(d, w, h) {
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  LE.inpaint = {
    TIERS: TIERS, CACHE: CACHE, status: status, pick: pick, fill: fill, gpu: gpu,
    prefetch: function (tier, onProgress, signal) { return bytesOf(TIERS[tier] || TIERS.quick, onProgress, signal).then(function (b) { return { bytes: b.byteLength }; }); },
    remove: function (tier) { kill(); return global.caches ? caches.open(CACHE).then(function (c) { return c.delete((TIERS[tier] || TIERS.quick).model.url); }) : Promise.resolve(false); },
    unload: function () { if (worker) kill(); },
    _reset: function () { gpuP = null; },   /* tests */
    _alive: function () { return !!worker; },   /* tests: is a model in memory */
    _fetchFirst: fetchFirst, _retryOn: retryOn   /* tests */
  };
})(window);
