/* JustEdit: more ways to export, loaded only when someone opens "More options" in Download and uses one of them
   (module 'exportmore' in le-studio-lazy.js). The default PNG / JPG / WebP / PDF path never loads this file.

     SVG                 shapes, lines, drawings and plain text become SVG elements (text with its fonts embedded as
                         @font-face); photos and anything the browser draws with effects become a picture per layer
     PDF                 "Print quality" and "Small file": selectable text in embedded subset fonts, vector shapes and
                         paths, a picture per layer only where a layer has effects, a photo, a gradient or a shadow
     print resolution    a DPI that sets the pixel size from the physical size, written as PNG pHYs and JPEG JFIF density
     custom pixel size   a width in pixels (height keeps the ratio)
     selection only      the chosen layers, cropped to them, on a transparent page

   Public: window.LEStudioExportMore
     make(c, o, xo, name)        -> Promise<[{ name, blob }]>  (one file per page, or one for a selection)
     run(c, o, xo, name)         make + download (one file, or a zip), resolves the items
     effectiveScale(c, o, xo, d) the export scale the size options ask for on page document d
     printSize(c, d)             { w, h } in millimetres: doc.print's paper, else 96 px to the inch
     pngDpi(bytes, dpi), jpegDpi(bytes, dpi), withDpi(blob, dpi)   density metadata
     selectionDoc(c)             { doc, count } for the selected layers, or null
   o: the panel's export options; xo: { selection, customW, dpi, pdfMode: '' | 'print' | 'small', fonts: bool }. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};

  /* ---------- Small helpers ---------- */
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function rootUrl() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function seq(list, fn) { var out = []; var chain = Promise.resolve(); list.forEach(function (x, i) { chain = chain.then(function () { return fn(x, i); }).then(function (r) { out.push(r); }); }); return chain.then(function () { return out; }); }
  function cancelled() { var e = new Error('Cancelled'); e.cancelled = true; return e; }

  var cctx = null;
  /* Any CSS colour -> { r, g, b (0-255), a (0-1), hex }. The canvas does the parsing. */
  function color(s) {
    if (!cctx) cctx = document.createElement('canvas').getContext('2d');
    cctx.fillStyle = '#000000';
    cctx.fillStyle = String(s || '#000000');
    var v = String(cctx.fillStyle), m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) { var n = parseInt(m[1], 16); return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255, a: 1, hex: v.toLowerCase() }; }
    m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,\/]+([\d.]+))?\s*\)$/.exec(v);
    if (!m) return { r: 0, g: 0, b: 0, a: 1, hex: '#000000' };
    var r = Math.round(+m[1]), g = Math.round(+m[2]), b = Math.round(+m[3]);
    function h2(x) { return (x < 16 ? '0' : '') + x.toString(16); }
    return { r: r, g: g, b: b, a: m[4] == null ? 1 : +m[4], hex: '#' + h2(r) + h2(g) + h2(b) };
  }

  /* ---------- Density metadata (le-dpi.js, shared with the passport photo page) ---------- */
  function pngDpi(u8, dpi) { return LE.dpi.png(u8, dpi); }
  function jpegDpi(u8, dpi) { return LE.dpi.jpeg(u8, dpi); }
  function withDpi(blob, dpi) { return LE.dpi.withDpi(blob, dpi); }

  /* ---------- Sizes ---------- */
  function pageSizePt(d) {
    var X = window.LEStudioExport;
    if (X && X.print && X.print.pageSize) return X.print.pageSize(d);
    return { w: d.width * 0.75, h: d.height * 0.75, print: false };
  }
  function printSize(c, d) { var s = pageSizePt(d); return { w: Math.round(s.w / 72 * 25.4), h: Math.round(s.h / 72 * 25.4), print: !!s.print }; }
  function effectiveScale(c, o, xo, d) {
    d = d || c.doc();
    xo = xo || {};
    if (xo.customW > 0) return xo.customW / d.width;
    if (xo.dpi > 0) return (pageSizePt(d).w / 72 * xo.dpi) / d.width;
    return o.scale || 1;
  }

  /* ---------- A hidden scene (the same way the studio renders a page that is not open) ---------- */
  function withScene(c, d, fn) {
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:96px;height:96px;pointer-events:none;';
    host.setAttribute('aria-hidden', 'true');
    document.body.appendChild(host);
    var sc = new LE.Scene({ el: host, width: d.width, height: d.height, still: true });
    Object.keys(c.S.mem).forEach(function (id) { sc.addAsset(id, c.S.mem[id].canvas); });
    sc.load(d);
    function done() { try { sc.destroy(); } catch (e) { /* gone already */ } host.remove(); }
    return Promise.resolve().then(function () { return fn(sc); }).then(function (r) { done(); return r; }, function (e) { done(); throw e; });
  }

  /* ---------- Geometry ---------- */
  function mul(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  function layerMatrix(l) {
    var a = (l.rotation || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
    var m = [cs, sn, -sn, cs, l.x + l.w / 2, l.y + l.h / 2];
    m = mul(m, [l.flipX ? -1 : 1, 0, 0, l.flipY ? -1 : 1, 0, 0]);
    return mul(m, [1, 0, 0, 1, -l.w / 2, -l.h / 2]);
  }
  function aabb(l) {
    var m = layerMatrix(l), xs = [], ys = [];
    [[0, 0], [l.w, 0], [l.w, l.h], [0, l.h]].forEach(function (p) { xs.push(m[0] * p[0] + m[2] * p[1] + m[4]); ys.push(m[1] * p[0] + m[3] * p[1] + m[5]); });
    return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
  }
  /* Room around a layer's box that its shadow, stroke or border can reach. */
  function pad(l) {
    var p = 2;
    if (l.shadow) p += num(l.shadow.blur, 16) * 1.6 + Math.max(Math.abs(num(l.shadow.x, 0)), Math.abs(num(l.shadow.y, 8)));
    if (l.stroke && l.stroke.width) p += l.stroke.width;
    if (l.border && l.border.width) p += l.border.width;
    if (l.type === 'path') p += (l.width || 4);
    return Math.ceil(p);
  }
  function transparentDoc(base, layers, w, h) {
    var d = Object.assign({}, base, { layers: layers, width: w, height: h, background: { type: 'color', color: '#ffffff' }, print: null });
    delete d.carousel;
    return d;
  }

  /* ---------- The selection as a page ---------- */
  function selectionDoc(c) {
    var ids = c.scene.selection();
    if (!ids.length) return null;
    var d = c.clone(c.doc());
    var byId = {};
    d.layers.forEach(function (l) { byId[l.id] = l; });
    function chosen(l) { var g = 0; while (l && g++ < 16) { if (ids.indexOf(l.id) >= 0) return true; l = l.groupId ? byId[l.groupId] : null; } return false; }
    var keep = {}, paint = [];
    d.layers.forEach(function (l) {
      if (!chosen(l)) return;
      keep[l.id] = 1;
      if (l.type !== 'group') paint.push(l);
      var up = l.groupId ? byId[l.groupId] : null, g = 0;
      while (up && g++ < 16) { keep[up.id] = 1; up = up.groupId ? byId[up.groupId] : null; }
    });
    if (!paint.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    paint.forEach(function (l) { var b = aabb(l), p = pad(l) - 2; x0 = Math.min(x0, b.x0 - p); y0 = Math.min(y0, b.y0 - p); x1 = Math.max(x1, b.x1 + p); y1 = Math.max(y1, b.y1 + p); });
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    var layers = d.layers.filter(function (l) { return keep[l.id]; });
    layers.forEach(function (l) { l.x = r3(l.x - x0); l.y = r3(l.y - y0); });
    var out = Object.assign({}, d, { layers: layers, width: Math.max(1, Math.ceil(x1 - x0)), height: Math.max(1, Math.ceil(y1 - y0)), print: null });
    delete out.carousel;
    return { doc: out, count: paint.length };
  }

  /* ---------- Describing a page: vector ops where we can, a picture per layer where we cannot ---------- */
  function expert(l) { return !!((l.fx && l.fx.length) || l.layerMask || l.transform || l.retouch || (l.raw && l.raw.source)); }
  /* 'none' | 'solid' | 'gradient' | 'complex' for a fill value. */
  function fillKind(f) {
    if (f == null) return 'solid';
    if (typeof f === 'string') return 'solid';
    if (f.type === 'none') return 'none';
    if (f.type === 'pattern' || f.type === 'rich') return 'complex';
    if (f.type === 'linear' || f.type === 'radial') return 'gradient';
    return 'solid';
  }
  function fillSpec(f, fallback) {
    if (f == null) return { kind: 'solid', c: color(fallback) };
    if (typeof f === 'string') return { kind: 'solid', c: color(f) };
    var k = fillKind(f);
    if (k === 'none') return null;
    var cols = f.colors && f.colors.length ? f.colors : (f.color ? [f.color] : ['#7457F0', '#E0668E']);
    if (k === 'gradient') return { kind: 'gradient', type: f.type, colors: cols.map(color), angle: num(f.angle, 0) };
    return { kind: 'solid', c: color(f.color || cols[0]) };
  }
  function blendName(b) { return !b || b === 'normal' || b === 'source-over' ? '' : String(b); }

  function shapeGeometry(L) {
    var spec = LE.Scene.shapeSpec(L.shape);
    var params = JSON.parse(JSON.stringify(L.params || {}));
    if (params.radius == null && L.radius) params.radius = L.radius;
    var strokeOnly = !!(spec && spec.strokeOnly) || L.shape === 'line';
    var evenodd = !!(spec && spec.fillRule === 'evenodd');
    var d = 'M0 0H' + L.w + 'V' + L.h + 'H0Z', ok = true;
    try { if (spec && spec.path) { var next = spec.path(L.w, L.h, params); if (next) d = next; } } catch (e) { d = 'M0 0H' + L.w + 'V' + L.h + 'H0Z'; }
    var tf = null;
    if (typeof d !== 'string') {
      var pp = L.params || {};
      if (L.shape === 'vector' && typeof pp.d === 'string' && pp.vw > 0 && pp.vh > 0 && !/[^MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]/.test(pp.d)) { d = pp.d; tf = [L.w / pp.vw, L.h / pp.vh]; evenodd = true; }
      else ok = false;
    }
    return ok ? { d: d, evenodd: evenodd, strokeOnly: strokeOnly, tf: tf } : null;
  }
  function strokeSpec(L, geo, fill) {
    var s = L.stroke;
    if (!((s && s.width) || geo.strokeOnly)) return null;
    var base = (s && s.color) || (typeof L.fill === 'string' ? L.fill : '#17131F');
    var k = geo.tf ? (geo.tf[0] + geo.tf[1]) / 2 : 1;
    return { w: ((s && s.width) || 4) / k, c: color(base), cap: (s && s.cap) || 'round', join: (s && s.join) || 'round', dash: s && s.dash && s.dash.length ? s.dash.map(function (v) { return v / k; }) : null };
  }
  function pathGeometry(L) {
    var pts = L.points || [];
    if (!pts.length) return null;
    var width = L.width || 4, c = color(L.color || '#17131F');
    if (pts.length === 1) {
      var r = width / 2, x = pts[0][0], y = pts[0][1];
      return { d: 'M' + r3(x - r) + ' ' + r3(y) + 'a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(2 * r) + ' 0a' + r3(r) + ' ' + r3(r) + ' 0 1 0 ' + r3(-2 * r) + ' 0Z', fill: { kind: 'solid', c: c }, stroke: null };
    }
    var mode = L.mode || 'pen', w = width;
    if (mode === 'pen') {
      var pr = null, uniform = true;
      pts.forEach(function (p) { var v = p[2] == null ? 0.5 : p[2]; if (pr == null) pr = v; else if (Math.abs(pr - v) > 0.02) uniform = false; });
      if (!uniform) return null;   /* pressure changes the width along the line: left as a picture */
      w = Math.max(0.5, width * (0.3 + 0.7 * Math.max(0, Math.min(1, pr))));
    }
    var d = 'M' + r3(pts[0][0]) + ' ' + r3(pts[0][1]);
    if ((L.smoothing == null ? (mode === 'pen' ? 0.55 : 0) : L.smoothing) > 0.05 && pts.length > 2) {
      for (var q = 1; q < pts.length - 1; q++) d += 'Q' + r3(pts[q][0]) + ' ' + r3(pts[q][1]) + ' ' + r3((pts[q][0] + pts[q + 1][0]) / 2) + ' ' + r3((pts[q][1] + pts[q + 1][1]) / 2);
      d += 'L' + r3(pts[pts.length - 1][0]) + ' ' + r3(pts[pts.length - 1][1]);
    } else for (var j = 1; j < pts.length; j++) d += 'L' + r3(pts[j][0]) + ' ' + r3(pts[j][1]);
    return { d: d, fill: null, stroke: { w: w, c: c, cap: 'round', join: 'round', dash: null } };
  }

  /* Text the PDF writer cannot set (docs/FONTS.md, "PDF"): Indic and related scripts, which stopped the whole download, and
     emoji, which came out as empty boxes. In a PDF these layers are pictures. */
  var NOT_IN_PDF = /[\u0900-\u0dff\u0f00-\u109f\u1700-\u17ff\u1900-\u1cff\ua800-\uabff\ufe0f\ud83c-\ud83e]/;
  /* What a layer becomes: 'text' | 'vec' | 'svgimg' | 'img' (a picture of it) | null (nothing to draw). */
  function classify(sc, L, target) {
    var pdf = target === 'pdf';
    if (L.type === 'image') return { kind: 'img' };
    if (expert(L) || (pdf && L.shadow)) return { kind: 'img' };
    if (L.type === 'svg') return pdf || typeof sc._svgMarkup !== 'function' ? { kind: 'img' } : { kind: 'svgimg' };
    if (L.type === 'text') {
      if (L.tfx || L.curve || L.background || (pdf && NOT_IN_PDF.test(L.text || ''))) return { kind: 'img' };
      var fk = fillKind(L.fill);
      if (fk === 'complex' || (pdf && (fk === 'gradient' || (L.stroke && L.stroke.width)))) return { kind: 'img' };
      return { kind: 'text' };
    }
    if (L.type === 'shape') {
      if (L.redact || L.shape === 'glyph' || L.shape === 'pathline') return { kind: 'img' };
      var fk2 = fillKind(L.fill);
      if (fk2 === 'complex' || (pdf && fk2 === 'gradient')) return { kind: 'img' };
      var geo = shapeGeometry(L);
      if (!geo) return { kind: 'img' };
      var fill = geo.strokeOnly ? null : fillSpec(L.fill, '#7457F0');
      if (pdf && geo.evenodd && fill) return { kind: 'img' };   /* pdf-lib fills non-zero only */
      return { kind: 'vec', d: geo.d, tf: geo.tf, evenodd: geo.evenodd, fill: fill, stroke: strokeSpec(L, geo, fill) };
    }
    if (L.type === 'path') {
      if (L.mode === 'pencil' || L.mode === 'calligraphy') return { kind: 'img' };
      var pg = pathGeometry(L);
      return pg ? { kind: 'vec', d: pg.d, tf: null, evenodd: false, fill: pg.fill, stroke: pg.stroke } : { kind: 'img' };
    }
    return { kind: 'img' };
  }

  /* Why a text layer is a picture in a PDF (told to agents, agentPdf below). */
  function whyPicture(L) {
    if (NOT_IN_PDF.test(L.text || '')) return /[\ufe0f\ud83c-\ud83e]/.test(L.text) ? 'emoji' : 'script';
    return L.curve ? 'curve' : 'effect';
  }
  /* Would these words come out wrong as text? The font file is read and its letters are laid out as the PDF writer will do it:
     no file, a missing letter, words of both directions in one line, or a line of another width -> the reason, else ''. */
  var kits = {};
  function cannotSet(ctx, L) {
    var e = LE.fonts && LE.fonts.find ? LE.fonts.find(L.font || '') : null;
    if (!e || !LE.fonts.bytes) return Promise.resolve('font');
    var text = String(L.text); if (L.uppercase) text = text.toUpperCase();
    if (/[\u0600-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/.test(text)) return Promise.resolve('script');   /* dots of joined letters land wrong, and the words come out in pieces */
    if (/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text) && text.split('\n').some(function (t) { return /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(t) && /[0-9A-Za-z\u00c0-\u052f(){}[\]]/.test(t); })) return Promise.resolve('direction');
    if (L.italic && !e.italic) return Promise.resolve('slant');
    var size = L.size || 32, w = L.weight || 400, opsz = optical(L), key = [e.family, w, L.italic ? 1 : 0, opsz, text].join('|');
    var lines = text.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
    return (kits[key] || (kits[key] = Promise.all([maker(), (LE.fonts.bytesOnly || LE.fonts.bytes)(e.family, w, !!L.italic, text, opsz || undefined)]).then(function (r) {
      return r[0].run('measure', { bytes: r[1] instanceof Uint8Array ? r[1] : new Uint8Array(r[1]), lines: lines });
    }))).then(function (set) {
      ctx.font = (L.italic ? 'italic ' : 'normal ') + w + ' ' + size + 'px ' + LE.Scene.fontFamily(L.font);
      for (var i = 0; i < lines.length; i++) {
        if (set[i].miss) return 'letters';
        var seen = LE.Scene.textWidth(ctx, lines[i], 0);
        if (Math.abs(seen - set[i].w * size) > Math.max(1, seen * 0.01)) return 'width';
      }
      return '';
    }).catch(function () { delete kits[key]; return 'font'; });
  }

  /* A picture canvas -> bytes: PNG when it has any transparency, JPEG otherwise. */
  function hasAlpha(cv) {
    var k = Math.min(1, 1024 / Math.max(cv.width, cv.height)), w = Math.max(1, Math.round(cv.width * k)), h = Math.max(1, Math.round(cv.height * k));
    var t = document.createElement('canvas');
    t.width = w; t.height = h;
    var x = t.getContext('2d');
    x.drawImage(cv, 0, 0, w, h);
    var data = x.getImageData(0, 0, w, h).data, a = false;
    for (var i = 3; i < data.length; i += 4) if (data[i] < 255) { a = true; break; }
    t.width = 1; t.height = 1;
    return a;
  }
  function encode(cv, quality, forceJpeg) {
    var png = !forceJpeg && hasAlpha(cv);
    return LE.exportImage(cv, { format: png ? 'png' : 'jpeg', quality: quality }).then(function (b) { return b.arrayBuffer(); }).then(function (buf) {
      return { bytes: new Uint8Array(buf), type: png ? 'png' : 'jpeg', w: cv.width, h: cv.height };
    });
  }
  function rest() { return new Promise(function (r) { setTimeout(r, 0); }); }
  /* breather()() lets the page answer when more than 30 ms went by since the last time. */
  function breather() { var t = performance.now(); return function () { return performance.now() - t < 30 ? Promise.resolve() : rest().then(function () { t = performance.now(); }); }; }
  function release(cv) { if (cv && cv.getContext) { cv.width = 1; cv.height = 1; } }

  /* The pictures at the bottom of a page, up to the last large one: { id: true }, or null when there is no large one. */
  function floor(sc, d) {
    var ids = {}, any = null;
    for (var i = 0; i < d.layers.length; i++) {
      var L = sc._filled(d.layers[i]);
      if (!L || L.type === 'group' || sc._hidden(L) || !(sc._opacity(L) > 0)) continue;
      if (L.type === 'text' || classify(sc, L, 'pdf').kind !== 'img') break;
      ids[L.id] = true;
      var b = aabb(L), w = Math.min(d.width, b.x1) - Math.max(0, b.x0), h = Math.min(d.height, b.y1) - Math.max(0, b.y0);
      if (w > 0 && h > 0 && w * h > d.width * d.height * 0.4) any = Object.assign({}, ids);
    }
    return any;
  }
  function sameBytes(a, b) { if (!a || !b) return !a === !b; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }   /* of one length */
  /* The same picture on many pages (a texture, a logo) is in the file once. seen: shared by the pages of one file. */
  function once(img, seen) {
    if (!seen) return img;
    function parts(q) { return [q.bytes, q.pix && q.pix.z, q.mask && q.mask.z]; }
    if ((img.pix && !img.pix.z) || (img.mask && !img.mask.z)) return img;
    var mine = parts(img), key = [img.type, img.w, img.h].concat(mine.map(function (u) { return u ? u.length : 0; })).join(), list = seen[key] || (seen[key] = []);
    for (var i = 0; i < list.length; i++) if (parts(list[i]).every(function (u, k) { return sameBytes(u, mine[k]); })) return list[i];
    list.push(img);
    return img;
  }
  /* A page, or what lies under its words, as one picture for a PDF. A large one is drawn in strips, so the page answers between them. */
  function pageOp(c, doc, k, opts, back) {
    var o = { quality: opts.quality, photo: true, edge: back };
    function op(r) { return r && { kind: 'img', x: r.x / r.W * doc.width, y: r.y / r.H * doc.height, w: r.w / r.W * doc.width, h: r.h / r.H * doc.height, alpha: 1, blend: '', img: once(r.img, opts.seen) }; }
    function whole(M) {
      return c.hiddenRender(doc, k, { includeBackground: back }).then(function (cv) {
        var W = cv.width, H = cv.height;
        return M.picture(cv, o, opts.signal).then(function (r) { release(cv); return op(r && Object.assign(r, { W: W, H: H })); });
      });
    }
    return maker().then(function (M) {
      if (!M.canStrip() || doc.width * doc.height * k * k < 2e6) return whole(M);
      var size = null;
      return M.strips(function (each) {
        return c.hiddenRender(doc, k, { includeBackground: back, strips: function (cv, y, w, h) { size = { W: w, H: h }; if (opts.part) opts.part(0.5 * y / h); return each(cv, y, w, h); } }).then(function (cv) { if (cv) return each(cv, 0, cv.width, cv.height).then(function () { size = { W: cv.width, H: cv.height }; release(cv); }); });
      }, o, opts.signal).then(function (r) { return op(r && Object.assign(r, size)); }, function (err) { if (err && err.cancelled) throw err; return whole(M); });
    });
  }
  /* Everything one page needs: { W, H, bg, ops }.
     opts: { target: 'svg' | 'pdf', scale (pixels per page unit for pictures), quality, background, selection } */
  function describe(c, d0, opts) {
    var target = opts.target;
    return withScene(c, d0, function (sc) {
      var d = sc._doc, W = d.width, H = d.height, base = sc.toJSON();
      var plan = { W: W, H: H, bg: null, ops: [], faces: {} };
      var rs = Math.max(0.1, Math.min(opts.scale, c.maxScale ? Math.max(c.maxScale(), 0.5) : opts.scale));
      var rscale = target === 'pdf' ? rs : rs;
      var vars = window.LE.varBoot && LE.varBoot.needs(d) ? LE.varBoot.ready(sc).then(function (V) { return V && V.prepare ? V.prepare(sc) : null; }, function () {}) : null;
      var ctx = document.createElement('canvas').getContext('2d');
      return Promise.resolve(vars).then(function () { return sc.letters(); }).then(function () {
        if (d.layers.some(function (l) { return l.type === 'adjust' || l.clip || (l.redact && l.visible !== false); })) {
          /* An adjustment or clipping layer changes what lies beneath it: the page is one picture. So is a page with a hidden
             part (redact), in every PDF and SVG: the words and the photo under the cover must not be in the file. */
          (opts.notes || []).push({ page: true, why: d.layers.some(function (l) { return l.redact; }) ? 'redact' : 'adjust', text: d.layers.some(function (l) { return l.type === 'text'; }) });
          var unseen = target !== 'pdf' || d.layers.some(function (l) { return l.redact; }) ? null :
            d.layers.map(function (l) { return sc._filled(l); }).filter(function (L) { return L && L.type === 'text' && !sc._hidden(L) && sc._opacity(L) > 0; }).map(function (L) { return wordsOf(ctx, L); });
          return (target === 'pdf' ? pageOp(c, base, rscale, opts, opts.background !== false) : c.hiddenRender(base, rscale, { includeBackground: opts.background !== false }).then(function (cv) {
            return encode(cv, opts.quality, opts.flat).then(function (img) { release(cv); return { kind: 'img', x: 0, y: 0, w: W, h: H, alpha: 1, blend: '', img: img }; });
          })).then(function (op) { if (op) { op.words = unseen; plan.ops.push(op); } plan.whole = true; });
        }
        /* A PDF: the photo or the texture that lies under everything else is one picture with the page behind it, not two. */
        var under = target === 'pdf' && opts.background !== false ? floor(sc, d) : null;
        var bgJob = Promise.resolve();
        var bg = d.background || { type: 'color', color: '#ffffff' };
        if (opts.background !== false) {
          if (under) {
            var low = Object.assign({}, base, { layers: base.layers.filter(function (l) { return under[l.id] || l.type === 'group'; }), print: null });
            /* the pages of a set often lie on the same texture: it is drawn once */
            var same = JSON.stringify([Object.assign({}, low, { id: 0, name: 0, layers: low.layers.filter(function (l) { return l.type !== 'group'; }).map(function (l) { return Object.assign({}, l, { id: 0, name: 0, groupId: 0 }); }), maker: 0 }), rscale]);
            var pages = opts.seen ? (opts.seen.pages || (opts.seen.pages = {})) : {};
            bgJob = (pages[same] || (pages[same] = pageOp(c, low, rscale, opts, true))).then(function (op) { if (op) plan.ops.push(Object.assign({}, op)); });
          } else if (bg.type === 'color' && !bg.spec) plan.bg = { kind: 'color', c: color(bg.color || '#ffffff') };
          else if (bg.type === 'gradient' && target === 'svg' && !(bg.spec && bg.spec.kind === 'rich')) plan.bg = { kind: 'gradient', type: bg.kind === 'radial' ? 'radial' : 'linear', colors: (bg.colors || ['#ffffff', '#E7E5EB']).map(color), angle: num(bg.angle, 0) };
          else {
            var bare = Object.assign({}, base, { layers: [], print: null });
            bgJob = target === 'pdf' ? pageOp(c, bare, rscale, opts, true).then(function (op) { if (op) plan.ops.push(op); }) : c.hiddenRender(bare, rscale, { includeBackground: true }).then(function (cv) {
              return encode(cv, opts.quality).then(function (img) { release(cv); plan.bg = { kind: 'img', img: img }; });
            });
          }
        }
        return bgJob.then(function () {
          var air = breather();
          return seq(d.layers, function (l, i) { return air().then(function () {
            if (opts.part) opts.part(0.5 + 0.5 * i / d.layers.length);
            var L = sc._filled(l);
            if (!L || L.type === 'group' || L.type === 'adjust' || sc._hidden(L) || (under && under[L.id])) return null;
            var alpha = sc._opacity(L);
            if (!(alpha > 0)) return null;
            var kind = classify(sc, L, target);
            var common = { alpha: alpha, blend: blendName(L.blend), m: layerMatrix(L), w: L.w, h: L.h, shadow: L.shadow || null };
            if (target === 'pdf' && L.type === 'text' && String(L.text || '').trim()) {
              return (kind.kind === 'text' ? cannotSet(ctx, L) : Promise.resolve(whyPicture(L))).then(function (why) {
                if (!why) return textOp(ctx, L, common, plan, true);
                (opts.notes || []).push({ layer: L.id, why: why });
                return imgOp(c, base, l, L, common, plan, rscale, opts, wordsOf(ctx, L));
              });
            }
            if (kind.kind === 'text') return textOp(ctx, L, common, plan);
            if (kind.kind === 'vec') { plan.ops.push(Object.assign(common, kind, { kind: 'vec' })); return null; }
            if (kind.kind === 'svgimg') {
              var markup = '';
              try { markup = sc._svgMarkup(L) || ''; } catch (e) { markup = ''; }
              if (markup) { plan.ops.push(Object.assign(common, { kind: 'svgimg', markup: markup })); return null; }
            }
            return imgOp(c, base, l, L, common, plan, rscale, opts);
          }); });
        });
      }).then(function () { return plan; });
    });
  }

  /* Fonts whose shapes change with the size they are drawn at (an "opsz" axis): the size in px, for LE.fonts.bytes. */
  var OPTICAL = /^(Bodoni Moda|Bricolage Grotesque|DM Sans|Fraunces|Inter|Literata|Merriweather|Newsreader|Nunito Sans|Source Serif 4)$/i;
  function optical(L) { return OPTICAL.test(L.font || '') ? Math.max(6, Math.min(144, Math.round(L.size || 32))) : 0; }
  /* A bold the font does not have is made by the browser: every letter gets an outline, thinner as the text grows (Skia). */
  function fakeBold(L) {
    var e = LE.fonts && LE.fonts.find ? LE.fonts.find(L.font || '') : null, size = L.size || 32;
    if (!e || !(e.weights || []).length || !((L.weight || 400) >= 600) || Math.max.apply(null, e.weights) >= 600) return 0;
    var t = Math.max(0, Math.min(1, (size - 9) / 27));
    return size * (1 / 24 + t * (1 / 32 - 1 / 24));
  }
  /* The words of a layer that is saved as a picture, line by line where they show: the PDF gets them unseen, so they can still be
     searched and copied. */
  function wordsOf(ctx, L) {
    var size = L.size || 32, lh = (L.lineHeight || 1.2) * size, text = String(L.text || ''), y = 0, out = [];
    if (L.uppercase) text = text.toUpperCase();
    ctx.font = (L.italic ? 'italic ' : 'normal ') + (L.weight || 400) + ' ' + size + 'px ' + LE.Scene.fontFamily(L.font);
    text.split('\n').forEach(function (p, pi) {
      var ls = LE.Scene.wrapText(ctx, p, Math.max(1, L.w), L.letterSpacing || 0);
      (ls.length ? ls : ['']).forEach(function (s) {
        var w = s.trim() ? LE.Scene.textWidth(ctx, s, L.letterSpacing || 0) : 0;
        if (w > 0) out.push({ s: s, w: w, x: L.align === 'center' ? (L.w - w) / 2 : L.align === 'right' ? L.w - w : 0, y: y + pi * (L.paraSpacing || 0) + lh / 2 + size * 0.35 });
        y += lh;
      });
    });
    return { m: layerMatrix(L), size: size, lines: out };
  }
  /* exact (every PDF): the paragraph spacing, the height of the line and the optical size are the page's own. */
  function textOp(ctx, L, common, plan, exact) {
    var text = String(L.text || '');
    if (L.uppercase) text = text.toUpperCase();
    var size = L.size || 32, spacing = L.letterSpacing || 0, weight = L.weight || 400, italic = !!L.italic;
    ctx.font = (italic ? 'italic ' : 'normal ') + weight + ' ' + size + 'px ' + LE.Scene.fontFamily(L.font);
    var lines = [], gaps = [], para = exact ? L.paraSpacing || 0 : 0;   /* as Scene._paintText: the extra space lands after each paragraph */
    if (para > 0) text.split('\n').forEach(function (p, pi) { var ls = LE.Scene.wrapText(ctx, p, Math.max(1, L.w), spacing); (ls.length ? ls : ['']).forEach(function (l) { lines.push(l); gaps.push(pi * para); }); });
    else lines = LE.Scene.wrapText(ctx, text, Math.max(1, L.w), spacing);
    var lh = (L.lineHeight || 1.2) * size;
    var out = lines.map(function (s, i) { return { s: s, sp: LE.textSpacing(s, spacing), w: s ? LE.Scene.textWidth(ctx, s, spacing) : 0, y: i * lh + (gaps[i] || 0) + lh / 2 }; });
    var opsz = exact ? optical(L) : 0, base = null;
    if (exact) {   /* where the page puts the baseline: the canvas sets lines by their middle */
      var up = ctx.measureText('H').actualBoundingBoxAscent;
      ctx.textBaseline = 'middle'; base = up - ctx.measureText('H').actualBoundingBoxAscent; ctx.textBaseline = 'alphabetic';
    }
    var key = (L.font || '') + '|' + weight + '|' + (italic ? 1 : 0) + (opsz ? '|' + opsz : '');
    var f = plan.faces[key] = plan.faces[key] || { family: L.font || '', weight: weight, italic: italic, text: '', opsz: opsz };
    if (f.text.length < 4000) f.text += text;
    plan.ops.push(Object.assign(common, {
      kind: 'text', base: base, bold: exact ? fakeBold(L) : 0, lines: out, size: size, lh: lh, spacing: spacing, align: L.align, faceKey: key, css: LE.Scene.fontFamily(L.font),
      fill: L.fill ? fillSpec(L.fill, '#17131F') : { kind: 'solid', c: color(L.color || '#17131F') },
      stroke: L.stroke && L.stroke.width ? { w: L.stroke.width, c: color(L.stroke.color || '#17131F') } : null,
      lineColor: color(L.color || '#17131F'), underline: !!L.underline, strike: !!L.strike
    }));
    return null;
  }

  /* The layer on its own, in page orientation, cropped to the page: a picture the size of its reach. */
  function imgOp(c, base, l, L, common, plan, rscale, opts, words) {
    var b = aabb(L), p = pad(L);
    if (L.type === 'text') { var ink = LE.textFx ? LE.textFx.inkPad(L) : {}; p += Math.ceil((L.size || 32) * 0.6 + Math.max(ink.t || 0, ink.b || 0)); }   /* marks and bends reach past the box */
    var x0 = Math.max(0, Math.floor(b.x0 - p)), y0 = Math.max(0, Math.floor(b.y0 - p));
    var x1 = Math.min(plan.W, Math.ceil(b.x1 + p)), y1 = Math.min(plan.H, Math.ceil(b.y1 + p));
    if (x1 <= x0 || y1 <= y0) return null;
    var lay = c.clone(l);
    lay.x = r3(l.x - x0); lay.y = r3(l.y - y0); lay.opacity = 1; lay.blend = 'normal'; lay.visible = true; delete lay.groupId; delete lay.locked;
    var sd = transparentDoc(base, [lay], x1 - x0, y1 - y0);
    return c.hiddenRender(sd, rscale, { includeBackground: false }).then(function (cv) {
      if (opts.target === 'pdf') return maker().then(function (M) { return M.picture(cv, { quality: opts.quality, photo: L.type === 'image', words: L.type === 'text' }, opts.signal); }).then(function (r) {
        var k = (x1 - x0) / cv.width, q = (y1 - y0) / cv.height;
        release(cv);
        if (r) plan.ops.push({ kind: 'img', x: x0 + r.x * k, y: y0 + r.y * q, w: r.w * k, h: r.h * q, alpha: common.alpha, blend: common.blend, img: once(r.img, opts.seen), words: words });
      });
      return encode(cv, opts.quality).then(function (img) {
        release(cv);
        plan.ops.push({ kind: 'img', x: x0, y: y0, w: x1 - x0, h: y1 - y0, alpha: common.alpha, blend: common.blend, img: img });
      });
    });
  }

  /* ---------- SVG ---------- */
  /* Where the lines of a decorated text run, in text sizes below its middle: underline, strike-through or both. */
  function rules(op) { var r = []; if (op.underline) r.push(0.32); if (op.strike) r.push(0); return r; }
  function b64(bytes) {
    var s = '', step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return btoa(s);
  }
  function mtx(m) { return 'matrix(' + m.map(r3).join(' ') + ')'; }
  function fontFaces(c, plan, embed) {
    if (!embed || !LE.fonts || typeof LE.fonts.bytes !== 'function' || !LE.fonts.find) return Promise.resolve('');
    var keys = Object.keys(plan.faces);
    return seq(keys, function (k) {
      var f = plan.faces[k], entry = LE.fonts.find(f.family);
      if (!entry) return '';
      return Promise.resolve(LE.fonts.bytes(entry.family, f.weight, f.italic, f.text)).then(function (bytes) {
        var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        return '@font-face{font-family:"' + entry.family.replace(/"/g, '') + '";font-weight:' + f.weight + ';font-style:' + (f.italic ? 'italic' : 'normal') + ';src:url(data:font/ttf;base64,' + b64(u8) + ') format("truetype");}';
      }, function () { return ''; });
    }).then(function (list) { return list.join('\n'); });
  }
  function toSvgString(c, plan, name, embedFonts) {
    var defs = [], gid = 0, body = [];
    function paint(f, w, h) {
      if (!f) return { a: 'fill="none"' };
      if (f.kind === 'solid') return { a: 'fill="' + f.c.hex + '"' + (f.c.a < 1 ? ' fill-opacity="' + r3(f.c.a) + '"' : '') };
      var id = 'g' + (++gid), cols = f.colors;
      var stops = cols.map(function (k, i) { return '<stop offset="' + r3(cols.length === 1 ? 0 : i / (cols.length - 1)) + '" stop-color="' + k.hex + '"' + (k.a < 1 ? ' stop-opacity="' + r3(k.a) + '"' : '') + '/>'; }).join('');
      if (f.type === 'radial') defs.push('<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + r3(w / 2) + '" cy="' + r3(h / 2) + '" r="' + r3(Math.max(w, h) / 2) + '">' + stops + '</radialGradient>');
      else {
        var ang = f.angle * Math.PI / 180, cx = w / 2, cy = h / 2, len = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang));
        defs.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + r3(cx - Math.cos(ang) * len / 2) + '" y1="' + r3(cy - Math.sin(ang) * len / 2) + '" x2="' + r3(cx + Math.cos(ang) * len / 2) + '" y2="' + r3(cy + Math.sin(ang) * len / 2) + '">' + stops + '</linearGradient>');
      }
      return { a: 'fill="url(#' + id + ')"' };
    }
    function strokeAttr(s) {
      if (!s) return '';
      return ' stroke="' + s.c.hex + '"' + (s.c.a < 1 ? ' stroke-opacity="' + r3(s.c.a) + '"' : '') + ' stroke-width="' + r3(s.w) + '"' + (s.cap ? ' stroke-linecap="' + s.cap + '"' : '') + (s.join ? ' stroke-linejoin="' + s.join + '"' : '') + (s.dash ? ' stroke-dasharray="' + s.dash.map(r3).join(' ') + '"' : '');
    }
    function wrap(op, inner, transform) {
      var outer = [];
      if (op.alpha < 1) outer.push('opacity="' + r3(op.alpha) + '"');
      if (op.blend) outer.push('style="mix-blend-mode:' + esc(op.blend) + '"');
      if (op.shadow) {
        var id = 'sh' + (++gid), sc = color(op.shadow.color || 'rgba(23,19,31,.35)');
        defs.push('<filter id="' + id + '" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feDropShadow dx="' + r3(num(op.shadow.x, 0)) + '" dy="' + r3(num(op.shadow.y, 8)) + '" stdDeviation="' + r3(num(op.shadow.blur, 16) / 2) + '" flood-color="' + sc.hex + '" flood-opacity="' + r3(sc.a) + '"/></filter>');
        outer.push('filter="url(#' + id + ')"');
      }
      var g = transform ? '<g transform="' + transform + '">' + inner + '</g>' : inner;
      return outer.length ? '<g ' + outer.join(' ') + '>' + g + '</g>' : g;
    }
    if (plan.bg) {
      if (plan.bg.kind === 'color') body.push('<rect width="' + plan.W + '" height="' + plan.H + '" ' + paint({ kind: 'solid', c: plan.bg.c }).a + '/>');
      else if (plan.bg.kind === 'gradient') body.push('<rect width="' + plan.W + '" height="' + plan.H + '" ' + paint(plan.bg, plan.W, plan.H).a + '/>');
      else body.push('<image width="' + plan.W + '" height="' + plan.H + '" preserveAspectRatio="none" href="data:image/' + plan.bg.img.type + ';base64,' + b64(plan.bg.img.bytes) + '"/>');
    }
    plan.ops.forEach(function (op) {
      if (op.kind === 'img') {
        body.push(wrap(op, '<image x="' + op.x + '" y="' + op.y + '" width="' + op.w + '" height="' + op.h + '" preserveAspectRatio="none" href="data:image/' + op.img.type + ';base64,' + b64(op.img.bytes) + '"/>'));
      } else if (op.kind === 'svgimg') {
        var mk = op.markup;
        if (!/\sxmlns=/.test(mk)) mk = mk.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
        body.push(wrap(op, '<image width="' + r3(op.w) + '" height="' + r3(op.h) + '" preserveAspectRatio="none" href="data:image/svg+xml;base64,' + b64(new TextEncoder().encode(mk)) + '"/>', mtx(op.m)));
      } else if (op.kind === 'vec') {
        var pf = paint(op.fill, op.w, op.h);
        var el = '<path d="' + esc(op.d) + '" ' + pf.a + (op.evenodd && op.fill ? ' fill-rule="evenodd"' : '') + strokeAttr(op.stroke) + '/>';
        if (op.tf) el = '<g transform="scale(' + r3(op.tf[0]) + ' ' + r3(op.tf[1]) + ')">' + el + '</g>';
        body.push(wrap(op, el, mtx(op.m)));
      } else if (op.kind === 'text') {
        var pt = paint(op.fill, op.w, op.h), sa = op.stroke ? ' stroke="' + op.stroke.c.hex + '" stroke-width="' + r3(op.stroke.w) + '" stroke-linejoin="round" paint-order="stroke"' : '';
        var out = '';
        op.lines.forEach(function (ln) {
          if (!ln.s) return;
          var x = op.align === 'center' ? (op.w - ln.w) / 2 : op.align === 'right' ? op.w - ln.w : 0;
          out += '<text x="' + r3(x) + '" y="' + r3(ln.y) + '" font-family="' + esc(op.css) + '" font-size="' + r3(op.size) + '" font-weight="' + (plan.faces[op.faceKey] ? plan.faces[op.faceKey].weight : 400) + '"' + (plan.faces[op.faceKey] && plan.faces[op.faceKey].italic ? ' font-style="italic"' : '') + (ln.sp ? ' letter-spacing="' + r3(ln.sp) + '"' : '') + ' dominant-baseline="central" xml:space="preserve" ' + pt.a + sa + '>' + esc(ln.s) + '</text>';
          rules(op).forEach(function (k) {
            var uy = ln.y + op.size * k;
            out += '<line x1="' + r3(x) + '" y1="' + r3(uy) + '" x2="' + r3(x + ln.w) + '" y2="' + r3(uy) + '" stroke="' + op.lineColor.hex + '" stroke-width="' + r3(Math.max(1, op.size / 16)) + '"/>';
          });
        });
        body.push(wrap(op, out, mtx(op.m)));
      }
    });
    return fontFaces(c, plan, embedFonts).then(function (css) {
      return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + plan.W + '" height="' + plan.H + '" viewBox="0 0 ' + plan.W + ' ' + plan.H + '">\n' +
        '<title>' + esc(name || 'Design') + '</title>\n' +
        '<defs>' + (css ? '<style>' + css.replace(/]]>/g, '') + '</style>' : '') + defs.join('') + '</defs>\n' + body.join('\n') + '\n</svg>\n';
    });
  }

  /* ---------- PDF ---------- */
  function pdfLibs() {
    var ready = LE.pdf && LE.pdf.ready ? LE.pdf.ready() : LE.lazy(rootUrl() + 'assets/js/le-pdf.js').then(function () { return LE.pdf.ready(); });
    return ready.then(function () { return window.PDFLib; });
  }
  /* plans: [{ plan, sz: { w, h } }] in page order. The font files are read here; the PDF is written in a worker (le-pdf-make.js). */
  function maker() { return LE.pdfMake ? Promise.resolve(LE.pdfMake) : (LE.modules && LE.modules.need ? LE.modules.need('pdfmake') : LE.lazy(rootUrl() + 'assets/js/le-pdf-make.js')).then(function () { return LE.pdfMake; }); }
  function fontFile(f, family) {
    var e = LE.fonts && LE.fonts.find ? LE.fonts.find(family) : null;
    if (!e || !LE.fonts.bytes) return Promise.resolve(null);
    return Promise.resolve((LE.fonts.bytesOnly || LE.fonts.bytes)(e.family, f.weight, f.italic, f.text, f.opsz || undefined)).then(function (b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }).catch(function () { return null; });
  }
  function toPdfBytes(c, plans, o) {
    var faces = {};
    plans.forEach(function (p) {
      Object.keys(p.plan.faces).forEach(function (k) { var f = p.plan.faces[k], a = faces[k] = faces[k] || { family: f.family, weight: f.weight, italic: f.italic, text: '', opsz: f.opsz }; if (a.text.length < 4000) a.text += f.text; });
      p.plan.ops.forEach(function (op) { if (op.kind === 'text') op.lines.forEach(function (ln) { if (ln.s) { ln.k = LE.textClusters(ln.s); ln.bits = ln.sp ? LE.textPieces(ln.s) : ln.s; } }); });
    });
    return Promise.all(Object.keys(faces).map(function (k) {
      var f = faces[k];
      return fontFile(f, f.family).then(function (b) {
        f.bytes = b;
        return b ? null : fontFile(f, 'Noto Sans').then(function (n) { f.alt = n; });   /* for characters Helvetica cannot write */
      });
    })).then(maker).then(function (M) {
      return M.run('write', { plans: plans, faces: faces, title: (c.S.project && c.S.project.name) || '' }, o && o.signal);
    });
  }

  /* ---------- Putting it together ---------- */
  function pageDocs(c, o, xo) {
    var p = c.S.project;
    c.syncProject();
    if (xo.selection) {
      var s = selectionDoc(c);
      return s ? [{ d: s.doc, label: 'selection', sel: true }] : null;
    }
    var idx = o.pages === 'all' && p.pages.length > 1 ? (c.exportPages ? c.exportPages() : p.pages.map(function (x, i) { return i; })) : [p.activePage];
    return idx.map(function (i) { return { d: p.pages[i], label: idx.length > 1 ? 'page-' + (i + 1) : '', index: i }; });
  }
  function itemName(name, entry, ext) { return name + (entry.label ? '-' + entry.label : '') + '.' + ext; }

  /* Before each page: stops when Cancel was pressed, and says which page is next. */
  function turn(o, i, n) { if (o.signal && o.signal.cancelled) throw cancelled(); if (o.onPage) o.onPage(i, n); }
  function makeRaster(c, o, xo, name, docs) {
    var fmt = o.format;
    var items = [];
    return seq(docs, function (e) {
      turn(o, items.length, docs.length);
      var scale = effectiveScale(c, o, xo, e.d);
      var cap = Math.min(scale, c.maxScale ? c.maxScale() : scale);
      if (e.sel) cap = Math.min(scale, 8);   /* a selection is small: allow the size asked for up to 8x */
      if (cap < scale - 1e-6) c.toast('Exported at ' + Math.round(e.d.width * cap) + ' × ' + Math.round(e.d.height * cap) + ' px, the largest this device can make.');
      var transparent = !!(o.transparent || e.sel) && fmt !== 'jpeg';
      function draw() { return c.hiddenRender(e.d, cap, { includeBackground: !transparent }); }
      /* Under a file size (Keep the file small): 64 bytes stay free for the dpi mark. */
      return (o.maxBytes ? window.LEStudioExport.fitPage(draw, Object.assign({}, o, { maxBytes: o.maxBytes - 64 })).then(function (r) { return r.blob; }) : draw().then(function (cv) {
        return LE.exportImage(cv, { format: fmt, quality: o.quality }).then(function (b) { release(cv); return b; });
      })).then(function (b) { return withDpi(b, xo.dpi || 0); }).then(function (blob) {
        if (o.maxBytes && blob.size > o.maxBytes) c.toast('The smallest clear file is ' + c.fmtBytes(blob.size) + '.');
        items.push({ name: itemName(name, e, blob.type === 'image/jpeg' ? 'jpg' : fmt), blob: blob });
      });
    }).then(function () { turn(o, docs.length, docs.length); return items; });
  }
  function makeSvg(c, o, xo, name, docs) {
    var k = 0;
    return seq(docs, function (e) {
      turn(o, k++, docs.length);
      var scale = Math.max(1, Math.min(2, o.scale || 1));
      return describe(c, e.d, { target: 'svg', scale: scale, quality: 0.92, background: !e.sel && !o.transparent }).then(function (plan) {
        return toSvgString(c, plan, name, xo.fonts !== false);
      }).then(function (svg) { return { name: itemName(name, e, 'svg'), blob: new Blob([svg], { type: 'image/svg+xml' }) }; });
    });
  }
  /* o.signal, o.onPage(i, n): as the other downloads, and i + 0.5 in the middle of a page. The items carry `pictured`: how many texts became pictures. A page that cannot
     be described (a font or a picture that fails) is one picture, as sharp as the rest. */
  function makePdf(c, o, xo, name, docs) {
    var small = xo.pdfMode === 'small', plans = [], pictured = 0, k = 0, seen = {};
    function stop() { if (o.signal && o.signal.cancelled) throw cancelled(); }
    return seq(docs, function (e) {
      stop();
      if (o.onPage) o.onPage(k++, docs.length);
      var part = o.onPage && function (f) { stop(); o.onPage(k - 1 + f, docs.length); };
      var notes = [], sz = pageSizePt(e.d), sx = sz.w / e.d.width;
      var dpi = small ? 110 : 300;
      return describe(c, e.d, { target: 'pdf', scale: dpi / 72 * sx, quality: small ? 0.7 : 0.92, flat: small, background: !e.sel, notes: notes, seen: seen, signal: o.signal, part: part }).catch(function (err) {
        if (err && err.cancelled) throw err;
        notes = [{ page: true, text: true }];
        return pageOp(c, e.d, Math.min(dpi / 72 * sx, c.maxScale ? Math.max(c.maxScale(), 0.5) : 4), { quality: small ? 0.7 : 0.92, seen: seen, signal: o.signal }, true).then(function (op) {
          return { W: e.d.width, H: e.d.height, bg: null, faces: {}, whole: true, ops: [op] };
        });
      }).then(function (plan) {
        plans.push({ plan: plan, sz: sz });
        notes.forEach(function (n) { if (n.layer || n.text) pictured++; });
        return new Promise(function (r) { setTimeout(r, 0); });
      });
    }).then(function () { stop(); if (o.onPage) o.onPage(docs.length, docs.length); return toPdfBytes(c, plans, o); }).then(function (bytes) {
      var PS = window.LEStudioPanels;   /* links on layers (le-studio-links.js): page positions only match a whole page */
      return !docs[0].sel && PS && PS._pdfLinks ? PS._pdfLinks(bytes, docs.map(function (e) { return e.d; })) : bytes;
    }).then(function (bytes) {
      stop();
      var items = [{ name: name + '.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) }];
      items.pictured = pictured;
      return items;
    });
  }
  /* One page as a PDF of its own at an exact paper size in mm, for the print shop file (le-printshop.js). */
  function pagePdf(c, d, mm) {
    var sz = { w: mm.w / 25.4 * 72, h: mm.h / 25.4 * 72 };
    return describe(c, d, { target: 'pdf', scale: Math.min(4, 300 / 72 * sz.w / d.width), quality: 0.92 }).then(function (plan) { return toPdfBytes(c, [{ plan: plan, sz: sz }], {}); });
  }
  /* How many texts on these pages are sure to be saved as a picture (their script, emoji, effects), without reading any font. */
  function pictured(docs) {
    var sc = window.LEStudio && window.LEStudio.scene;   /* a name or a date may be a field: what counts is what it shows */
    return docs.reduce(function (n, d) {
      return n + (d.layers || []).map(function (l) { return (sc && l.type === 'text' && sc._filled(l)) || l; }).filter(function (l) {
        return l.type === 'text' && l.visible !== false && String(l.text || '').trim() && (NOT_IN_PDF.test(l.text) || /[\u0600-\u08ff\ufb50-\ufdff\ufe70-\ufefc]/.test(l.text) || expert(l) || l.shadow || l.tfx || l.curve || l.background || (l.stroke && l.stroke.width) || /gradient|complex/.test(fillKind(l.fill)));
      }).length;
    }, 0);
  }

  /* The PDF an agent gets (LEAgent.export, `justedit render`, design_render): pages at their paper size, words as text.
     docs: [{ d: page document, index }]. o: { mode: 'text' | 'picture', scale (sharpness of the pictures, 1 as usual), title, signal }.
     Resolves { bytes, paper: ['210 x 297 mm', ...] by page, text: 'selectable' | 'picture' | 'none', warnings }. Words that cannot be set
     are a picture of the layer, and a warning names the layer. c needs S.mem, S.project.name, clone and hiddenRender. */
  var WHY = {
    script: 'its script needs letters joined in ways a PDF writer cannot do here', emoji: 'it has emoji', curve: 'it runs along a curve', effect: 'it has an effect, a shadow, an outline, a highlight or a gradient',
    font: 'its font has no file that can be put in a PDF', letters: 'its font lacks some of its letters', slant: 'its font has no italic, so the browser slants it', direction: 'it mixes right to left and left to right words', width: 'its letters would be spaced differently'
  };
  function agentPdf(c, docs, o) {
    o = o || {};
    var warnings = [], paper = [], picture = o.mode === 'picture', hadText = false, k = Math.max(0.05, Math.min(4, num(o.scale, 1)));
    function stop() { if (o.signal && o.signal.cancelled) throw cancelled(); }
    docs.forEach(function (e) {
      var s = pageSizePt(e.d);
      paper.push(Math.round(s.w / 72 * 25.4) + ' x ' + Math.round(s.h / 72 * 25.4) + ' mm');
      if (e.d.layers.some(function (l) { return l.type === 'text' && l.visible !== false && String(l.text || '').trim(); })) hadText = true;
    });
    var job;
    if (picture) {
      job = pdfLibs().then(function () {
        return LE.pdf.fromPages({ count: docs.length, metadata: { title: o.title }, isCancelled: function () { return !!(o.signal && o.signal.cancelled); }, page: function (i) {
          var d = docs[i].d, sz = pageSizePt(d);
          return c.hiddenRender(d, c.maxScale ? Math.min(k, c.maxScale(d)) : k, { includeBackground: true }).then(function (cv) {
            return LE.encode(cv, 'image/png').then(function (b) { release(cv); return { blob: b, width: sz.w, height: sz.h }; });
          });
        } });
      });
    } else {
      var plans = [], seen = {};
      job = seq(docs, function (e, i) {
        stop();
        var sz = pageSizePt(e.d), notes = [];
        return describe(c, e.d, { target: 'pdf', scale: Math.min(2, 300 / 72 * sz.w / e.d.width) * k, quality: 0.92, background: true, notes: notes, seen: seen }).then(function (plan) {
          plans.push({ plan: plan, sz: sz });
          notes.forEach(function (n) {
            if (n.page && !n.text) return;
            var at = e.index == null ? i : e.index;
            warnings.push(n.page ? { kind: 'pdf-picture', page: at, message: 'Page ' + at + ' is one picture in the PDF, ' + (n.why === 'redact' ? 'so nothing under its covered parts can be read' : 'because an adjustment or clipping layer changes what lies under it') + (n.why === 'redact' ? '. Its text cannot be selected.' : '. Its words can still be searched and copied.') }
              : { kind: 'pdf-picture', page: at, layer: n.layer, message: 'Text layer "' + n.layer + '" is a picture in the PDF, because ' + WHY[n.why] + '. It looks the same, and its words can still be searched and copied.' });
          });
        });
      }).then(function () { stop(); return toPdfBytes({ S: { project: { name: o.title } } }, plans, {}); }).then(function (bytes) {
        if (!plans.some(function (p) { return p.plan.ops.some(function (op) { return op.kind === 'text'; }); })) picture = true;
        return bytes;
      });
    }
    return job.then(function (bytes) { return { bytes: bytes, paper: paper, text: !hadText ? 'none' : picture ? 'picture' : 'selectable', warnings: warnings }; });
  }

  function make(c, o, xo, name) {
    xo = xo || {};
    if (!c.S.project) return Promise.resolve([]);
    var docs = pageDocs(c, o, xo);
    if (!docs) { c.toast('Select one or more layers first.'); return Promise.resolve([]); }
    name = c.safeName(name || (c.S.project && c.S.project.name) || 'design');
    if (o.format === 'svg') return makeSvg(c, o, xo, name, docs);
    if (o.format === 'pdf') return makePdf(c, o, xo, name, docs);
    return makeRaster(c, o, xo, name, docs);
  }
  function zipOf(items) {
    var files = [];
    return seq(items, function (it) { return it.blob.arrayBuffer().then(function (buf) { files.push({ name: it.name, data: new Uint8Array(buf) }); }); }).then(function () { return LE.zip(files); });
  }
  function run(c, o, xo, name) {
    return make(c, o, xo, name).then(function (items) {
      if (!items.length) return items;
      var base = c.safeName(name || (c.S.project && c.S.project.name) || 'design');
      var done = items.length === 1 ? Promise.resolve(items[0].blob).then(function (b) { c.download(b, items[0].name); return b; }) : zipOf(items).then(function (z) { c.download(z, base + '.zip'); return z; });
      return done.then(function (b) {
        try { LE.project.log('exported', c.S.project.id, { format: o.format, pages: items.length, bytes: b.size, more: true }); } catch (e) { /* the log is optional */ }
        return items;
      });
    });
  }

  window.LEStudioExportMore = {
    make: make, run: run, agentPdf: agentPdf, pagePdf: pagePdf, pictured: pictured, effectiveScale: effectiveScale, printSize: printSize, selectionDoc: selectionDoc,
    pngDpi: pngDpi, jpegDpi: jpegDpi, withDpi: withDpi,
    describe: function (c, d, opts) { return describe(c, d, opts); },
    svg: function (c, d, o) { return describe(c, d, { target: 'svg', scale: 2, quality: 0.92 }).then(function (plan) { return toSvgString(c, plan, (o && o.name) || 'Design', !o || o.fonts !== false); }); }
  };
})();
