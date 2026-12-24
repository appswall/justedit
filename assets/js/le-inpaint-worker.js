/* JustEdit object remover: worker (started by assets/js/le-inpaint.js only when someone removes something).
 *
 * Runs the fill model on onnxruntime-web (the processor for Quick, the graphics card for Best) and does the pixel work
 * around it (le-inpaint-core.js): the part of the photo around the hole goes in at 512 px, and the fill comes back at the
 * photo's own size with the photo's own grain, as a picture that is transparent everywhere outside the hole.
 *
 * Messages in:  { id, type: 'init', bytes, kind: 'migan' | 'lama', ep: 'wasm' | 'webgpu', ortBase, webgpuBase }
 *               { id, type: 'fill', width, height, data (RGBA), mask (Uint8, 255 = remove), feather }
 *               { id, type: 'fill', width, height, photo?: ImageBitmap, rect, mask: ImageBitmap, mrect, grow, feather, last }
 *                 -> { patch: ImageBitmap | null, at: [x, y] }   the finished photo around the hole (a copy of the photo is kept
 *                    from one part to the next until `last`; 'forget' lets it go)
 *               { id, type: 'dispose' }
 * Messages out: { id, ok, ... } and { type: 'progress', id, step }
 */
(function () {
  'use strict';
  try { importScripts('le-ai-engine.js'); } catch (e) { /* the engine then comes from its full file */ }
  try { importScripts('le-ai-lean.js'); } catch (e) { /* the model then starts the plain way */ }
  importScripts('le-inpaint-core.js');
  var C = self.LEInpaintCore, SIDE = 512;
  var ort = null, session = null, kind = 'migan', ep = 'wasm';

  function post(id, ok, payload, transfer) { var m = payload || {}; m.id = id; m.ok = ok; self.postMessage(m, transfer || []); }
  function explain(e) { return typeof e === 'number' ? 'ONNX Runtime error code ' + e + ' (usually out of memory)' : String(e && e.message || e); }

  async function init(m) {
    var t0 = performance.now();
    kind = m.kind; ep = m.ep;
    if (ep === 'webgpu') {
      var adapter = self.navigator.gpu && await self.navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('No graphics adapter');
      importScripts(m.webgpuBase + 'ort.webgpu.min.js');
      ort = self.ort;
      ort.env.wasm.wasmPaths = { mjs: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.module.js', wasm: m.webgpuBase + 'ort-wasm-simd-threaded.asyncify.wasm' };
    } else {
      importScripts(m.ortBase + 'ort.wasm.min.js');
      ort = self.ort;
      ort.env.wasm.wasmPaths = { mjs: m.ortBase + 'ort-wasm-simd-threaded.module.js', wasm: m.ortBase + 'ort-wasm-simd-threaded.wasm' };
    }
    ort.env.wasm.simd = true;
    ort.env.wasm.proxy = false;
    ort.env.wasm.numThreads = (self.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined') ? Math.min(4, self.navigator.hardwareConcurrency || 1) : 1;
    /* Fixing the batch size lets the engine work out every shape in LaMa's Fourier layers before it starts: the start drops
       from 49 s to 7 s on the same machine. */
    var opts = { executionProviders: [ep], graphOptimizationLevel: 'all', logSeverityLevel: 3 };
    if (kind === 'lama') opts.freeDimensionOverrides = { batch: 1, batch_size: 1 };
    if (self.LEAiEngine) await self.LEAiEngine.ready(ort.env.wasm.wasmPaths.wasm);
    /* le-ai-lean.js: the weights are read from this buffer where they are, not copied (518 MB became 83 MB for Best) */
    var bytes = m.bytes; m.bytes = null;
    session = self.LEAiLean ? await self.LEAiLean.create(ort, bytes, opts) : await ort.InferenceSession.create(new Uint8Array(bytes), opts);
    bytes = null;
    return { ep: ep, threads: ort.env.wasm.numThreads, ms: performance.now() - t0, inputs: session.inputNames, outputs: session.outputNames, lean: self.LEAiLean ? self.LEAiLean.last : null };
  }

  /* rgb: Float32 RGB 0..255 (SIDE x SIDE), hole: Uint8 (255 = fill). Returns Float32 RGB 0..255. */
  async function model(rgb, hole) {
    var n = SIDE * SIDE, i, feeds = {}, out = new Float32Array(n * 3);
    var names = session.inputNames, maskName = names.filter(function (x) { return /mask/i.test(x); })[0] || names[1], imgName = names.filter(function (x) { return x !== maskName; })[0];
    if (kind === 'migan') {   /* bytes in, bytes out; the mask is 255 = keep, 0 = fill */
      var a = new Uint8Array(n * 3), k = new Uint8Array(n);
      for (i = 0; i < n; i++) { a[i] = rgb[i * 3]; a[n + i] = rgb[i * 3 + 1]; a[2 * n + i] = rgb[i * 3 + 2]; k[i] = hole[i] > 127 ? 0 : 255; }
      feeds[imgName] = new ort.Tensor('uint8', a, [1, 3, SIDE, SIDE]);
      feeds[maskName] = new ort.Tensor('uint8', k, [1, 1, SIDE, SIDE]);
    } else {                  /* LaMa: 0..1 in, mask 1 = fill */
      var f = new Float32Array(n * 3), q = new Float32Array(n);
      for (i = 0; i < n; i++) { f[i] = rgb[i * 3] / 255; f[n + i] = rgb[i * 3 + 1] / 255; f[2 * n + i] = rgb[i * 3 + 2] / 255; q[i] = hole[i] > 127 ? 1 : 0; }
      feeds[imgName] = new ort.Tensor('float32', f, [1, 3, SIDE, SIDE]);
      feeds[maskName] = new ort.Tensor('float32', q, [1, 1, SIDE, SIDE]);
    }
    var res = await session.run(feeds), o = res[session.outputNames[0]], d = o.data, top = 0;
    if (kind === 'lama') { for (i = 0; i < d.length; i += 97) if (d[i] > top) top = d[i]; }
    var mul = kind === 'lama' && top <= 1.5 ? 255 : 1;   /* LaMa exports answer in 0..1 or in 0..255 */
    for (i = 0; i < n; i++) { out[i * 3] = d[i] * mul; out[i * 3 + 1] = d[n + i] * mul; out[i * 3 + 2] = d[2 * n + i] * mul; }
    if (o.dispose) o.dispose();
    return out;
  }

  async function fill(m) {
    var w = m.width, h = m.height, px = new Uint8ClampedArray(m.data), mask = new Uint8Array(m.mask), i, c;
    var say = function (step) { self.postMessage({ type: 'progress', id: m.id, step: step }); };
    var k = SIDE / Math.max(w, h), lw = Math.max(16, Math.min(SIDE, Math.round(w * k))), lh = Math.max(16, Math.min(SIDE, Math.round(h * k)));
    say('look');
    var rgb = new Float32Array(w * h * 3);
    for (i = 0; i < w * h; i++) for (c = 0; c < 3; c++) rgb[i * 3 + c] = px[i * 4 + c];
    /* The object must not bleed into the small picture: its pixels take the average of the photo around the hole first. */
    var av = [0, 0, 0], cnt = 0;
    var ring = C.grow(mask, w, h, Math.max(3, Math.round(Math.max(w, h) * 0.02)));
    for (i = 0; i < w * h; i++) if (ring[i] && mask[i] <= 127) { av[0] += px[i * 4]; av[1] += px[i * 4 + 1]; av[2] += px[i * 4 + 2]; cnt++; }
    if (!cnt) throw new Error('Nothing is left around the painted area to fill it from.');
    for (i = 0; i < w * h; i++) if (mask[i] > 127) for (c = 0; c < 3; c++) rgb[i * 3 + c] = av[c] / cnt;
    var low = C.resample(rgb, w, h, lw, lh, 3);
    rgb = null;
    var lm = C.resample(mask, w, h, lw, lh, 1), lowHole = new Uint8Array(lw * lh);
    for (i = 0; i < lowHole.length; i++) lowHole[i] = lm[i] > 2 ? 255 : 0;   /* any part of the hole counts */
    lowHole = C.grow(lowHole, lw, lh, 1);
    var sq = lw === SIDE && lh === SIDE ? low : C.square(low, lw, lh, SIDE, 3);
    /* The model gets a hole a few pixels wider than the one it fills: it blends its own border, and that blend is thrown away. */
    var sm = new Uint8Array(SIDE * SIDE), fm = C.square(C.grow(lowHole, lw, lh, 4), lw, lh, SIDE, 1);
    for (i = 0; i < sm.length; i++) sm[i] = fm[i];
    say('fill');
    var res = await model(sq, sm);
    /* The model's answer for the few pixels just outside the hole, which the photo knows too, says how far off its colours
       are there. That difference, spread smoothly across the hole, takes the step out of the edge. */
    var n2 = lw * lh, near = C.grow(lowHole, lw, lh, 2), off = new Float32Array(n2 * 3), own = new Uint8Array(n2), xx, yy, q, s;
    for (i = 0; i < n2; i++) if (near[i] > 127 && lowHole[i] <= 127) own[i] = 1;
    for (i = 0; i < n2; i++) {
      if (!own[i]) continue;
      var sum = [0, 0, 0], cn = 0, ix = i % lw, iy = (i - ix) / lw;
      for (yy = Math.max(0, iy - 3); yy <= Math.min(lh - 1, iy + 3); yy++) for (xx = Math.max(0, ix - 3); xx <= Math.min(lw - 1, ix + 3); xx++) {
        q = yy * lw + xx;
        if (!own[q]) continue;
        s = (yy * SIDE + xx) * 3; cn++;
        for (c = 0; c < 3; c++) sum[c] += low[q * 3 + c] - res[s + c];
      }
      for (c = 0; c < 3; c++) off[i * 3 + c] = Math.max(-36, Math.min(36, sum[c] / cn));
    }
    C.membrane(off, lw, lh, 3, lowHole, own);
    /* Plain surroundings (a sky, a studio backdrop, a wall): the smoothest fill is the right one, and a model's fill is not
       quite smooth. The more there is going on around the hole, the less of it. */
    var plain = Math.max(0, Math.min(1, (9 - C.roughness(low, lw, lh, lowHole, 14)) / 4)), flat = null;
    if (plain > 0) {
      flat = new Float32Array(low);
      for (i = 0; i < n2; i++) own[i] = lowHole[i] > 127 ? 0 : 1;
      C.membrane(flat, lw, lh, 3, lowHole, own);
    }
    /* the fill, back in the shape of the photo; everything known stays the photo's own */
    for (var y = 0; y < lh; y++) for (var x = 0; x < lw; x++) {
      var d = y * lw + x;
      if (lowHole[d] <= 127) continue;
      s = (y * SIDE + x) * 3;
      for (c = 0; c < 3; c++) { var v = res[s + c] + off[d * 3 + c]; low[d * 3 + c] = flat ? v + (flat[d * 3 + c] - v) * plain : v; }
    }
    res = null;
    say('detail');
    var big = C.resample(low, lw, lh, w, h, 3);
    var fine = C.detail({ rgb: px, w: w, h: h, hole: mask, low: low, lw: lw, lh: lh, lowHole: lowHole });
    var al = C.edge(mask, w, h, Math.max(1, m.feather || 2));
    var out = new Uint8ClampedArray(w * h * 4);
    for (i = 0; i < w * h; i++) {
      if (al[i] <= 0) continue;
      for (c = 0; c < 3; c++) out[i * 4 + c] = big[i * 3 + c] + fine[i * 3 + c];
      out[i * 4 + 3] = Math.round(al[i] * 255);
    }
    return out;
  }

  /* ---------- pictures in, a patch out (le-inpaint.js, where OffscreenCanvas works in a worker) ----------
     The page sends the photo once per fill and the painted mask, and says which square of each to look at and at what
     size. Here they are drawn exactly as the page drew them, read, the mask grown and filled, and the fill is laid on a
     copy of the photo the way the page laid it (source-atop, high-quality scaling). What comes back is only the finished
     patch around the hole and where it goes, so the page reads no pixels of a part (up to 9 MP) and does no scaled blend
     over a 12 MP photo. The copy here takes each patch too, so a later part sees the earlier fill, as on the page. */
  var work = null, wx = null;
  function drawn(b, r, w, h) {
    var c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(b, r[0], r[1], r[2], r[3], 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  }
  function box(d, w, h) {   /* le-inpaint.js box(): where the fill is not see-through */
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function forget() { if (work) work.width = work.height = 0; work = wx = null; }
  function fillPictures(m) {
    if (m.photo) {
      forget();
      work = new OffscreenCanvas(m.photo.width, m.photo.height); wx = work.getContext('2d', { willReadFrequently: true });
      wx.drawImage(m.photo, 0, 0);
      if (m.photo.close) m.photo.close();
    }
    if (!work) throw new Error('The photo was not sent');
    var W = work.width, H = work.height, w = m.width, h = m.height, v = m.rect;
    var px = drawn(work, v, w, h), md = drawn(m.mask, m.mrect, w, h), mk = new Uint8Array(w * h), i;
    if (m.mask.close) m.mask.close();
    for (i = 0; i < mk.length; i++) mk[i] = md[i * 4 + 3] > 100 ? 255 : 0;   /* le-inpaint.js maskPart */
    mk = C.grow(mk, w, h, m.grow);
    return fill({ id: m.id, width: w, height: h, data: px.buffer, mask: mk.buffer, feather: m.feather }).then(function (out) {
      var b = box(out, w, h), patch = null, at = null;
      if (b) {
        var q = w / v[2], pad = Math.ceil(2 / q) + 2;   /* the scaled fill's softest reach past its last opaque pixel */
        var X = Math.max(0, Math.floor(v[0] + b.x / q) - pad), Y = Math.max(0, Math.floor(v[1] + b.y / q) - pad);
        var X2 = Math.min(W, Math.ceil(v[0] + (b.x + b.w) / q) + pad), Y2 = Math.min(H, Math.ceil(v[1] + (b.y + b.h) / q) + pad);
        var oc = new OffscreenCanvas(w, h); oc.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
        var pc = new OffscreenCanvas(X2 - X, Y2 - Y), x = pc.getContext('2d');
        x.drawImage(work, X, Y, X2 - X, Y2 - Y, 0, 0, X2 - X, Y2 - Y);
        x.globalCompositeOperation = 'source-atop';   /* a see-through photo keeps its shape */
        x.imageSmoothingQuality = 'high';
        if (w === v[2] && h === v[3]) x.drawImage(oc, v[0] - X, v[1] - Y); else x.drawImage(oc, 0, 0, w, h, v[0] - X, v[1] - Y, v[2], v[3]);
        wx.save(); wx.globalCompositeOperation = 'copy'; wx.beginPath(); wx.rect(X, Y, X2 - X, Y2 - Y); wx.clip(); wx.drawImage(pc, X, Y); wx.restore();
        patch = pc.transferToImageBitmap(); at = [X, Y];
      }
      if (m.last) forget();
      post(m.id, true, { width: w, height: h, patch: patch, at: at }, patch ? [patch] : []);
    });
  }

  self.onmessage = function (e) {
    var m = e.data, job;
    if (m.type === 'init') job = init(m).then(function (r) { post(m.id, true, r); });
    else if (m.type === 'fill' && m.mask && m.mask.width) job = Promise.resolve().then(function () { if (!session) throw new Error('The AI model is not loaded'); return fillPictures(m); });
    else if (m.type === 'forget') { forget(); return; }
    else if (m.type === 'fill') job = Promise.resolve().then(function () { if (!session) throw new Error('The AI model is not loaded'); return fill(m); }).then(function (o) { post(m.id, true, { width: m.width, height: m.height, data: o.buffer }, [o.buffer]); });
    else if (m.type === 'dispose') job = (session && session.release ? session.release() : Promise.resolve()).then(function () { session = null; post(m.id, true, {}); });
    else return;
    job.catch(function (err) { post(m.id, false, { error: explain(err) }); });
  };
})();
