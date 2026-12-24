/* JustEdit documents: draws a laid-out page (le-docs-render.js) as a picture (LE.docsPaint), for the design gallery and the
   pictures in the guided form. The same file is the worker that does the drawing.
   Why not SVG: each font that arrives makes the browser style and lay out all the live text of the page again, over a second
   once fifty designs were on screen. Why a worker: a font added there never touches the page at all, and the page's thread
   only hands over the finished picture. The worker draws with the very font bytes the layout was measured with.
   Where a worker cannot draw text (older browsers) the page draws, in turns of about 10 ms. */
(function (global) {
  'use strict';

  function box(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    g.beginPath();
    if (!r) { g.rect(x, y, w, h); return; }
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  /* ops → a 2D context, k pixels to the point. nameOf(op) is the CSS family. until(): true when the turn is over; answers
     the index to go on from, or -1 when the page is finished */
  function begin(g, W, H, k) {
    g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
    g.setTransform(k, 0, 0, k, 0, 0);
    try { g.fontKerning = 'none'; g.textRendering = 'geometricPrecision'; } catch (e) { /* older engines */ }
  }
  function draw(g, ops, from, nameOf, ims, until) {
    var spaced = 'letterSpacing' in g, i = from;
    function ink(op, p) {
      if (op.fill) { g.fillStyle = op.fill; if (p) g.fill(p); else g.fill(); }
      if (op.stroke) { g.strokeStyle = op.stroke; g.lineWidth = op.sw; if (p) g.stroke(p); else g.stroke(); }
    }
    while (i < ops.length) {
      var op = ops[i++];
      g.globalAlpha = op.alpha != null && op.alpha < 1 ? op.alpha : 1;
      if (op.t === 'rect') { box(g, op.x, op.y, op.w, op.h, op.r); ink(op); }
      else if (op.t === 'line') { g.beginPath(); g.setLineDash(op.dash || []); g.moveTo(op.x1, op.y1); g.lineTo(op.x2, op.y2); g.strokeStyle = op.color; g.lineWidth = op.w; g.stroke(); g.setLineDash([]); }
      else if (op.t === 'circle') { g.beginPath(); g.arc(op.cx, op.cy, op.r, 0, Math.PI * 2); ink(op); }
      else if (op.t === 'path') { g.lineCap = g.lineJoin = 'round'; ink(op, new Path2D(op.d)); g.lineCap = 'butt'; g.lineJoin = 'miter'; }
      else if (op.t === 'diamond') { g.beginPath(); g.moveTo(op.cx, op.cy - op.r); g.lineTo(op.cx + op.r, op.cy); g.lineTo(op.cx, op.cy + op.r); g.lineTo(op.cx - op.r, op.cy); g.closePath(); ink(op); }
      else if (op.t === 'text') {
        var ls = op.ls || 0, f = op.face || {};
        g.font = (f.weight || 400) + ' ' + op.size + 'px ' + nameOf(op); g.fillStyle = op.color;
        if (op.rot) { g.save(); g.translate(op.x, op.y); g.rotate(op.rot * Math.PI / 180); g.translate(-op.x, -op.y); }
        if (spaced) g.letterSpacing = ls + 'px';
        if (ls && !spaced) { var x = op.x; Array.from(op.s).forEach(function (ch) { g.fillText(ch, x, op.y); x += g.measureText(ch).width + ls; }); }
        else if (f.side && global.document) sideText(g, op, op.x, op.y);
        else g.fillText(op.s, op.x, op.y);
        if (op.rot) g.restore();
      } else if (op.t === 'img') {
        var im = ims[op.preview || op.src];
        if (im) {
          var s = op.fit === 'fill' ? 0 : Math.min(op.w / im.width, op.h / im.height), w = s ? im.width * s : op.w, h = s ? im.height * s : op.h;
          g.drawImage(im, op.x + (op.w - w) / 2, op.y + (op.h - h) / 2, w, h);
        }
      }
      if (until && i < ops.length && until()) return i;
    }
    return -1;
  }

  /* ---------- the worker ---------- */
  if (!global.document) {
    var faces = {}, n = 0;
    global.onmessage = function (e) {
      var m = e.data;
      Promise.all(m.fonts.map(function (f) {
        var F = faces[f.key] = { name: 'f' + (++n) }, face = new FontFace(F.name, f.bytes, { weight: String(f.weight) });
        return (F.job = face.load().then(function () { global.fonts.add(face); }));
      }).concat(m.uses.map(function (k) { return faces[k] && faces[k].job; }))).then(function () {
        var cv = new OffscreenCanvas(m.w, m.h), g = cv.getContext('2d');
        begin(g, m.w, m.h, m.k);
        draw(g, m.ops, 0, function (op) { return op.face.css || faces[op.face.key].name; }, m.ims);
        var b = cv.transferToImageBitmap();
        global.postMessage({ id: m.id, bitmap: b }, [b]);
      }).catch(function (err) { global.postMessage({ id: m.id, error: String((err && err.message) || err) }); });
    };
    return;
  }

  /* ---------- the page ---------- */
  var LE = global.LE = global.LE || {}, d = global.document;
  if (LE.docsPaint) return;
  var SRC = (d.currentScript && d.currentScript.src) || '', wk = null, dead = !(global.Worker && global.OffscreenCanvas && global.FontFace && global.createImageBitmap && global.ImageBitmapRenderingContext) || !SRC, jobs = {}, seq = 0, sent = {}, idle = 0;
  function stop(broken) {
    if (broken) dead = true;
    if (wk) wk.terminate();
    wk = null; sent = {};
    Object.keys(jobs).forEach(function (k) { var j = jobs[k]; delete jobs[k]; j.no(new Error('The drawing worker stopped')); });
  }
  function inWorker(page, W, H, k, ims) {
    return new Promise(function (ok, no) {
      if (!wk) {
        wk = new Worker(SRC);
        wk.onerror = function () { stop(true); };
        wk.onmessage = function (e) { var j = jobs[e.data.id]; if (!j) return; delete jobs[e.data.id]; if (e.data.bitmap) j.ok(e.data.bitmap); else j.no(new Error(e.data.error)); };
      }
      clearTimeout(idle);
      idle = setTimeout(function rest() { if (Object.keys(jobs).length) idle = setTimeout(rest, 30000); else stop(); }, 30000); /* gives its fonts back */
      var fonts = [], uses = {}, ops = page.ops.map(function (op) {
        if (op.t !== 'text') return op;
        var f = op.face;
        if (!f.std) { uses[f.key] = 1; if (!sent[f.key]) { sent[f.key] = 1; fonts.push({ key: f.key, weight: f.weight, bytes: f.bytes }); } }
        return { t: 'text', x: op.x, y: op.y, s: op.s, size: op.size, color: op.color, ls: op.ls, rot: op.rot, alpha: op.alpha, face: { key: f.key, weight: f.weight, css: f.css || null } };
      });
      var id = ++seq;
      jobs[id] = { ok: ok, no: no };
      try { wk.postMessage({ id: id, w: W, h: H, k: k, ops: ops, fonts: fonts, uses: Object.keys(uses), ims: ims }); } catch (e) { delete jobs[id]; no(e); }
    });
  }

  /* decoded once each: the same logo is on every design */
  var pics = {}, picN = 0;
  function picture(src) {
    if (pics[src]) return pics[src];
    if (picN > 16) { pics = {}; picN = 0; }
    picN++;
    return (pics[src] = new Promise(function (ok) {
      var im = new Image();
      im.onload = function () { if (global.createImageBitmap && !dead) global.createImageBitmap(im).then(ok, function () { ok(im); }); else ok(im); };
      im.onerror = function () { ok(null); };
      im.src = src;
    }));
  }
  /* letters the browser itself joins (le-pdf-text.js, a "side" face): drawn here, where their fonts are, and handed to the
     worker as small pictures */
  function sideWords(page, k, ims) {
    if (!page.ops.some(function (q) { return q.t === 'text' && q.face && q.face.side; })) return page;
    var n = 0;
    return Object.assign({}, page, { ops: page.ops.map(function (q) {
      if (q.t !== 'text' || !q.face || !q.face.side || q.rot) return q;
      var up = q.size * 1.5, w = q.w + q.size, h = q.size * 2.3, cv = new OffscreenCanvas(Math.ceil(w * k), Math.ceil(h * k)), g = cv.getContext('2d'), id = 'side' + (++n);
      g.setTransform(k, 0, 0, k, 0, 0);
      sideText(g, q, q.size * 0.5, up);
      ims[id] = cv.transferToImageBitmap();
      return { t: 'img', src: id, fit: 'fill', x: q.x - q.size * 0.5, y: q.y - up, w: cv.width / k, h: cv.height / k, alpha: q.alpha };
    }) });
  }
  function sideText(g, q, x, y) {
    g.font = (q.face.weight || 400) + ' ' + q.size + 'px ' + q.face.css; g.fillStyle = q.color; g.fontKerning = 'auto'; g.textAlign = 'left';
    g.direction = global.LE && LE.pdfText && LE.pdfText.startsRtl(q.s) ? 'rtl' : 'ltr';
    g.fillText(q.s, x, y);
    g.direction = 'ltr'; g.fontKerning = 'none';
  }

  /* one page on a canvas, o.width CSS pixels wide. o.turn(): the next quiet moment; o.fonts(): loads the page's fonts for the
     slow way. Resolves with the canvas. */
  function paint(page, cv, o) {
    o = o || {};
    var k = (o.width || page.w) * Math.min(2, Math.max(1, global.devicePixelRatio || 1)) / page.w, W = Math.max(1, Math.round(page.w * k)), H = Math.max(1, Math.round(page.h * k));
    var turn = o.turn || function () { return Promise.resolve(); }, srcs = {};
    page.ops.forEach(function (q) { if (q.t === 'img') srcs[q.preview || q.src] = null; });
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.label || 'Document preview');
    return Promise.all(Object.keys(srcs).map(function (s) { return picture(s).then(function (im) { srcs[s] = im; }); })).then(function () {
      if (dead) throw new Error('no worker');
      return inWorker(sideWords(page, k, srcs), W, H, k, srcs);
    }).then(function (b) { return turn().then(function () { cv.width = W; cv.height = H; cv.getContext('bitmaprenderer').transferFromImageBitmap(b); return cv; }); }, function () {
      return Promise.resolve(o.fonts ? o.fonts() : null).then(turn).then(function () {
        cv.width = W; cv.height = H;
        var g = cv.getContext('2d'), at = 0;
        if (!g) return cv;
        begin(g, W, H, k);
        return (function some() {
          var t0 = performance.now();
          at = draw(g, page.ops, at, function (op) { return op.face.css || "'" + op.face.family + "'"; }, srcs, function () { return performance.now() - t0 > 10; });
          return at < 0 ? cv : turn().then(some);
        })();
      });
    });
  }

  LE.docsPaint = { version: 1, paint: paint, stop: stop, inWorker: function () { return !dead; } };
})(typeof self !== 'undefined' ? self : this);
