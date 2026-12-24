/* JustEdit: a picture saved under a file size. Shared by the upload-size pages (le-size-tools.js), the Download panel's
   "Keep the file small" and the assistants' export({ maxBytes }). Loaded on first use in the studio (module "sizeencode").
   Also runs as a worker: the studio starts this same file with new Worker(). ES2018, no dependencies.

   LESize.encodeUnder(src, o) -> Promise<{ blob, q, w, h, under, scaled }>
       Saves src (an <img>, ImageBitmap or canvas) as JPEG (o.type) at most o.bytes bytes: the highest quality that fits
       (binary search, 8 steps), and when even quality o.minQ does not fit and the size is free, a smaller picture.
       o.minBytes: the file is also at least this big (some forms refuse smaller ones): quality 95 to 100% first, then more of
       the original's pixels when the size is free, then harmless filler (LESize.fill); the result has { enough, filler }.
       o: { bytes, minBytes, w, h (exact output size, cover-cropped unless o.crop), crop {x,y,w,h} in source pixels, maxEdge
            (2400), minEdge (none), type ('image/jpeg'), bg ('#FFFFFF', 'none' keeps it see-through), minQ (0.5),
            maxQ (0.95), draw(ctx, w, h) (custom painter) }
   LESize.fit(src, o) -> the same answer for a finished page: { bytes, type, quality, bg }. The page at the person's own
       quality when that is small enough already; else a lower quality, down to 60%; else fewer pixels, down to 320 on the
       longer side. under: false when even that is too big (blob is then the smallest clear file).
   LESize.fitPage(draw, o, signal) -> LESize.fit in a worker, so the page goes on. draw() gives (a promise of) the page's
       canvas; it is let go as soon as the worker has its picture, and drawn again on this thread if the worker fails.
       signal.cancelled stops at once (an error with cancelled: true). */
(function (global) {
  'use strict';
  var S = global.LESize = global.LESize || {};
  var SELF = global.document && global.document.currentScript ? global.document.currentScript.src : '';

  var doc = global.document;   /* none in a worker */
  function dims(src) { return { w: src.naturalWidth || src.videoWidth || src.width || 1, h: src.naturalHeight || src.videoHeight || src.height || 1 }; }
  function canvas(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  /* an OffscreenCanvas where there is one: its convertToBlob is not deferred to idle time like toBlob, which matters for
     the dozen quick saves a size search makes */
  function work(w, h) {
    if (typeof OffscreenCanvas === 'function') { try { var o = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); if (o.getContext('2d') && o.convertToBlob) return o; } catch (e) {} }
    return canvas(w, h);
  }
  function toBlob(c, type, q) {
    if (c.convertToBlob) return c.convertToBlob(q == null ? { type: type } : { type: type, quality: q }).catch(function () { return null; });
    return new Promise(function (res) {
      if (c.toBlob) c.toBlob(function (b) { res(b); }, type, q);
      else res(null);
    });
  }
  /* the part of the source that fills a w × h box: o.crop, else a centred cover crop */
  function coverRect(sw, sh, w, h) {
    var r = w / h, cw = sw, ch = sw / r;
    if (ch > sh) { ch = sh; cw = sh * r; }
    return { x: (sw - cw) / 2, y: (sh - ch) / 2, w: cw, h: ch };
  }
  function paint(src, w, h, o) {
    var c = o.dom ? canvas(w, h) : work(w, h), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (o.bg !== 'none') { ctx.fillStyle = o.bg || '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height); }
    if (o.draw) { o.draw(ctx, c.width, c.height); return c; }
    var d = dims(src), r = o.crop || (o.fixed ? coverRect(d.w, d.h, w, h) : { x: 0, y: 0, w: d.w, h: d.h });
    /* big reductions in two halving steps keep thin lines (signatures, text) from breaking up */
    var from = src, fx = r.x, fy = r.y, fw = r.w, fh = r.h;
    while (fw > c.width * 2.5 && fh > c.height * 2.5) {
      var mid = work(fw / 2, fh / 2), m = mid.getContext('2d');
      m.imageSmoothingQuality = 'high'; m.drawImage(from, fx, fy, fw, fh, 0, 0, mid.width, mid.height);
      from = mid; fx = 0; fy = 0; fw = mid.width; fh = mid.height;
    }
    ctx.drawImage(from, fx, fy, fw, fh, 0, 0, c.width, c.height);
    return c;
  }
  S.paint = paint;
  /* A JPEG made exactly `bytes` long with comment segments, which every reader skips. They go before the picture data, after
     the APPn headers (JFIF and Exif must come first); nothing is ever put after the end of the picture. */
  S.fill = async function (blob, bytes) {
    var need = bytes - blob.size;
    if (need <= 0) return blob;
    var u = new Uint8Array(await blob.arrayBuffer()), at = 2, parts = [];
    if (u[0] !== 0xFF || u[1] !== 0xD8) return blob;
    while (at + 4 < u.length && u[at] === 0xFF && u[at + 1] >= 0xE0 && u[at + 1] <= 0xEF) at += 2 + (u[at + 2] << 8 | u[at + 3]);
    for (need = Math.max(4, need); need > 0;) {
      var n = Math.min(need, 65537);   /* marker and length: 4 bytes, then up to 65,533 */
      if (need - n > 0 && need - n < 4) n -= 4;
      var seg = new Uint8Array(n).fill(0x20);
      seg[0] = 0xFF; seg[1] = 0xFE; seg[2] = (n - 2) >> 8; seg[3] = (n - 2) & 255;
      parts.push(seg); need -= n;
    }
    return new Blob([u.subarray(0, at)].concat(parts, [u.subarray(at)]), { type: blob.type });
  };
  /* r fits under target but is smaller than o.minBytes. c: the canvas it was saved from; d: the size of the original. */
  async function reach(src, r, c, d, o, target) {
    var best = r;
    var top = async function (cv, lo) {   /* the highest quality from lo up that still fits */
      var got = null, hi = 1, b = await toBlob(cv, o.type, 1);
      if (b && b.size <= target) return { blob: b, q: 1 };
      for (var i = 0; i < 6; i++) { var q = (lo + hi) / 2; b = await toBlob(cv, o.type, q); if (b && b.size <= target) { got = { blob: b, q: q }; lo = q; } else hi = q; }
      return got;
    };
    var keep = function (g, cv) { if (g && g.blob.size > best.blob.size) best = { blob: g.blob, q: g.q, w: cv.width, h: cv.height }; };
    keep(await top(c, r.q), c);
    for (var k = 0; k < 4 && best.blob.size < o.minBytes && !o.fixed && c.width < d.w; k++) {
      var f = Math.min(d.w / c.width, Math.max(1.05, Math.sqrt((o.minBytes + target) / 2 / best.blob.size)));
      var w = c.width * f, h = c.height * f; c.width = c.height = 1;
      c = paint(src, w, h, o); keep(await top(c, 0.7), c);
    }
    c.width = c.height = 1;
    var filler = 0;
    if (best.blob.size < o.minBytes && o.type === 'image/jpeg') {
      var full = await S.fill(best.blob, o.minBytes);
      if (full.size <= target) { filler = full.size - best.blob.size; best.blob = full; }
    }
    return Object.assign({}, r, best, { enough: best.blob.size >= o.minBytes, filler: filler, scaled: !o.fixed && (best.w !== d.w || best.h !== d.h) });
  }

  S.encodeUnder = async function (src, o) {
    o = Object.assign({ type: 'image/jpeg', bg: '#FFFFFF', minQ: 0.5 }, o || {});
    var target = Math.max(1000, o.bytes || 100000);
    var d = o.crop ? { w: o.crop.w, h: o.crop.h } : dims(src);
    var fixed = !!(o.w && o.h);
    var w = fixed ? o.w : d.w, h = fixed ? o.h : d.h;
    var edge = o.maxEdge || 2400, maxQ = Math.min(0.95, o.maxQ || 0.95), startQ = Math.min(0.7, maxQ);
    if (!fixed && Math.max(w, h) > edge) { var f0 = edge / Math.max(w, h); w = Math.round(w * f0); h = Math.round(h * f0); }
    var oo = Object.assign({}, o, { fixed: fixed });
    /* o.minEdge: the longer side is never made smaller than this. When nothing fits there, the answer is that size at o.minQ. */
    var minE = !fixed && o.minEdge ? Math.min(o.minEdge, Math.max(w, h)) : 0;
    function resize(k) { k = Math.max(k, minE / Math.max(w, h)); w = Math.max(16, Math.round(w * k)); h = Math.max(16, Math.round(h * k)); }
    var last = null;
    for (var round = 0; round < 14; round++) {
      if (c) c.width = c.height = 1;
      var c = paint(src, w, h, oo);
      var best = null, lo = 0.05, hi = maxQ, low = null, atFloor = minE && Math.max(w, h) <= minE;
      /* one probe at 70%: far too big means fewer pixels first (one save per step, not a whole search) */
      var probe = await toBlob(c, o.type, startQ);
      if (!probe) throw new Error('encode');
      if (!fixed && probe.size > target * 2.4 && Math.max(w, h) > (minE || 64)) {
        var fp = Math.max(0.3, Math.min(0.92, Math.sqrt(target * 1.25 / probe.size)));
        resize(fp);
        continue;
      }
      if (probe.size <= target) { best = { blob: probe, q: startQ }; lo = startQ; } else hi = startQ;
      var top = best ? await toBlob(c, o.type, maxQ) : null;
      if (top && top.size <= target) best = { blob: top, q: maxQ };
      else {
        if (top) hi = maxQ;
        for (var i = 0; i < 6; i++) {
          var mid = (lo + hi) / 2, b = await toBlob(c, o.type, mid);
          if (b.size <= target) { best = { blob: b, q: mid }; lo = mid; } else { hi = mid; low = b; }
        }
      }
      if (atFloor && !(best && best.q >= o.minQ)) {
        var clear = await toBlob(c, o.type, o.minQ);
        return { blob: clear, q: o.minQ, w: c.width, h: c.height, under: clear.size <= target, scaled: c.width !== d.w || c.height !== d.h };
      }
      if (best && (best.q >= o.minQ - 1e-6 || fixed || Math.max(w, h) <= 64)) {
        var fits = { blob: best.blob, q: best.q, w: c.width, h: c.height, under: true, scaled: !fixed && (c.width !== d.w || c.height !== d.h) };
        return o.minBytes > best.blob.size && o.minBytes <= target ? reach(src, fits, c, d, oo, target) : fits;
      }
      if (!best) {
        var floor = await toBlob(c, o.type, 0.05);
        last = { blob: floor, q: 0.05, w: c.width, h: c.height };
        if (fixed || Math.max(w, h) <= 32) return Object.assign(last, { under: floor.size <= target, scaled: false });
        var f = Math.max(0.35, Math.min(0.9, Math.sqrt(target / floor.size) * 0.9));
        resize(f);
      } else {
        /* fits only below minQ: a slightly smaller picture usually looks better than a blocky one */
        last = { blob: best.blob, q: best.q, w: c.width, h: c.height };
        resize(0.85);
      }
    }
    return Object.assign(last, { under: last.blob.size <= target, scaled: true });
  };

  S.fit = async function (src, o) {
    var type = o.type || 'image/jpeg', q = o.quality == null ? 0.92 : o.quality, d = dims(src), bg = type === 'image/jpeg' ? '#ffffff' : o.bg || 'none';
    var c = paint(src, d.w, d.h, { bg: bg }), own = await toBlob(c, type, q);
    c.width = c.height = 1;
    if (!own) throw new Error('Could not encode that format in this browser.');
    if (own.type !== type) return S.fit(src, Object.assign({}, o, { type: 'image/jpeg' }));   /* no WebP writer here (Safari): JPG */
    if (own.size <= o.bytes) return { blob: own, q: q, w: d.w, h: d.h, under: true, scaled: false };
    return S.encodeUnder(src, { bytes: o.bytes, type: type, bg: bg, minQ: Math.min(0.6, q), maxQ: q, maxEdge: Infinity, minEdge: 320 });
  };
  function stopped() { var e = new Error('Cancelled'); e.cancelled = true; return e; }
  S.fitPage = function (draw, o, signal) {
    signal = signal || {};
    function check(v) { if (signal.cancelled) throw stopped(); return v; }
    function here() { return Promise.resolve(draw()).then(function (cv) { check(); return S.fit(cv, o).then(function (r) { cv.width = cv.height = 1; return check(r); }); }); }
    if (!SELF || typeof OffscreenCanvas !== 'function' || !global.Worker || !global.createImageBitmap) return here();
    return Promise.resolve(draw()).then(function (cv) {
      return global.createImageBitmap(cv).then(function (bmp) { cv.width = cv.height = 1; return bmp; });
    }).then(function (bmp) {
      check();
      return new Promise(function (res, rej) {
        var w = new Worker(SELF), t = setInterval(function () { if (signal.cancelled) end(rej, stopped()); }, 100);
        function end(fn, v) { clearInterval(t); w.terminate(); fn(v); }
        w.onmessage = function (e) { if (e.data.r) end(res, e.data.r); else end(rej, new Error(e.data.err)); };
        w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); end(rej, new Error('worker')); };
        w.postMessage({ bmp: bmp, o: { bytes: o.bytes, type: o.type, quality: o.quality, bg: o.bg } }, [bmp]);
      });
    }).then(null, function (e) { if (e && e.cancelled) throw e; return here(); });
  };

  S.kit = { dims: dims, canvas: canvas, work: work, toBlob: toBlob };
  if (!global.document && typeof global.postMessage === 'function') global.onmessage = function (e) {
    S.fit(e.data.bmp, e.data.o).then(function (r) { global.postMessage({ r: r }); }, function (x) { global.postMessage({ err: String(x && x.message || x) }); });
  };
})(typeof window !== 'undefined' ? window : self);
