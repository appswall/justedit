/* JustEdit: writes PDFs off the page's thread (the module 'pdfmake' in le-studio-lazy.js; used by le-studio-export-more.js and
   le-studio-export.js). One file, loaded twice: on the page it offers LE.pdfMake; in the worker it starts there it brings
   pdf-lib, fontkit and le-pdf-text.js and does the work, so the page never stops for reading 1.3 MB of code, for a font file or
   for packing letters. When the worker cannot start or stops, the page does the same work with the same code.

     LE.pdfMake.run('measure', { bytes, lines }, signal)    [{ miss, w }]: can the font set each line, and how wide (in ems)
     LE.pdfMake.run('write', { plans, faces, title }, signal)  bytes; plans from describe(), faces: { key: { bytes, alt, text, weight, italic } }
     LE.pdfMake.run('pictures', { parts, title }, signal)   bytes; parts: [{ bytes (a JPG), size: { w, h } in points }], a page each
     LE.pdfMake.run('shop', o, signal)                      LE.printShop.build(o)'s answer (le-printshop.js)
     LE.pdfMake.picture(canvas, { quality, photo, words, edge }, signal)   a canvas cut and packed for a PDF
     LE.pdfMake.strips(draw, ...)                           the same for a large page that is drawn strip by strip
     LE.pdfMake.warm()                                      starts the worker ahead of time
   signal: { cancelled }. Rejects with err.cancelled when it is set. */
(function (G) {
  'use strict';
  var LE = G.LE = G.LE || {}, WORKER = typeof document === 'undefined';
  if (LE.pdfMake) return;

  function seq(list, fn) { var chain = Promise.resolve(); list.forEach(function (x, i) { chain = chain.then(function () { return fn(x, i); }); }); return chain; }
  function rest() { return WORKER ? Promise.resolve() : new Promise(function (r) { setTimeout(r, 0); }); }
  function breather() { var t = performance.now(); return function () { return WORKER || performance.now() - t < 30 ? Promise.resolve() : rest().then(function () { t = performance.now(); }); }; }
  function mul(A, B) {
    return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  }
  var PDF_BLEND = { multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'color-dodge': 'ColorDodge', 'color-burn': 'ColorBurn', 'hard-light': 'HardLight', 'soft-light': 'SoftLight', difference: 'Difference', exclusion: 'Exclusion' };

  /* ---------- Pictures ---------- */
  function sheet(w, h) { if (WORKER) return new OffscreenCanvas(w, h); var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function jpeg(c, q) {
    return (c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: q }) : LE.toBlob(c, 'image/jpeg', q)).then(function (b) { return b.arrayBuffer(); }).then(function (b) { return new Uint8Array(b); });
  }
  function pack(u8) {
    if (typeof CompressionStream !== 'function') return Promise.resolve({ raw: u8 });
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer().then(function (b) { return { z: new Uint8Array(b) }; });
  }
  /* A page is rarely a whole number of pixels, so its last row and column are half see-through: filled from the pixels beside them. */
  function wholeEdge(cv) {
    var x = cv.getContext('2d'), w = cv.width, h = cv.height;
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'destination-over';
    x.drawImage(cv, w - 2, 0, 1, h, w - 1, 0, 1, h);
    x.drawImage(cv, 0, h - 2, w, 1, 0, h - 1, w, 1);
    x.restore();
    return cv;
  }
  /* A picture of a layer or a page, cut to what is drawn: { img, x, y, w, h } in its pixels, or null when nothing is. Its shape
     (how see-through each point is) goes beside its colours. Words and small art keep their exact colours; a photo, or a large
     piece of art, has them as a JPG, a tenth of the size. m: { b: a canvas or an ImageBitmap, quality, photo, words, edge }. */
  function layer(m) {
    var cv = m.b, quality = m.quality, photo = m.photo, words = m.words;
    if (cv.close) { cv = sheet(cv.width, cv.height); cv.getContext('2d').drawImage(m.b, 0, 0); m.b.close(); }
    if (m.edge) wholeEdge(cv);
    var W = cv.width, H = cv.height, src = cv.getContext('2d'), a = new Uint8Array(W * H), x0 = W, x1 = -1, y0 = H, y1 = -1, solid = true, STEP = Math.max(16, Math.floor(6e5 / W));
    function strips(from, to, fn) { var y = from; return (function next() { if (y >= to) return Promise.resolve(); var n = Math.min(STEP, to - y); fn(y, n); y += n; return rest().then(next); })(); }
    return strips(0, H, function (y, n) {
      var px = src.getImageData(0, y, W, n).data, o = y * W;
      for (var r = 0; r < n; r++) for (var c = 0; c < W; c++, o++) {
        var v = a[o] = px[(r * W + c) * 4 + 3];
        if (v) { if (c < x0) x0 = c; if (c > x1) x1 = c; if (y + r < y0) y0 = y + r; y1 = y + r; }
      }
    }).then(function () {
      if (x1 < 0) return null;
      var w = x1 - x0 + 1, h = y1 - y0 + 1, box = { x: x0, y: y0, w: w, h: h }, mask = w === W && h === H ? a : new Uint8Array(w * h);
      if (mask !== a) for (var r = 0; r < h; r++) mask.set(a.subarray((y0 + r) * W + x0, (y0 + r) * W + x0 + w), r * w);
      a = null;
      for (var i = 0; i < mask.length; i++) if (mask[i] !== 255) { solid = false; break; }
      var art = photo || (!words && w * h > 6e5), t, job;
      if (solid || art) {
        t = sheet(w, h);
        var x = t.getContext('2d');
        x.drawImage(cv, -x0, -y0);
        if (!solid) {   /* the colours run a few pixels past the shape, so no light or dark line shows along its edge */
          x.globalCompositeOperation = 'destination-over';
          [1, 3, 8, 16].forEach(function (k) { [[-k, 0], [k, 0], [0, -k], [0, k], [-k, -k], [k, -k], [-k, k], [k, k]].forEach(function (q) { x.drawImage(cv, q[0] - x0, q[1] - y0); }); });
        }
        x.globalCompositeOperation = 'destination-over';
        x.fillStyle = '#ffffff';
        x.fillRect(0, 0, w, h);
        job = jpeg(t, quality).then(function (bytes) { t.width = t.height = 1; return { bytes: bytes, type: 'jpeg', w: w, h: h }; });
      } else {
        var rgb = new Uint8Array(w * h * 3);
        job = strips(y0, y0 + h, function (y, n) {
          var px = src.getImageData(x0, y, w, n).data, o = (y - y0) * w * 3;
          for (var i = 0; i < px.length; i += 4) { rgb[o++] = px[i]; rgb[o++] = px[i + 1]; rgb[o++] = px[i + 2]; }
        }).then(function () { return pack(rgb); }).then(function (z) { return { type: 'rgb', pix: z, w: w, h: h }; });
      }
      return job.then(function (img) {
        box.img = img;
        return solid ? box : pack(mask).then(function (z) { img.mask = z; return box; });
      });
    });
  }
  /* A page that comes in strips from the top down (the page's thread draws one, and answers, before the next). */
  var sheets = {};
  function strip(m) {
    var c = sheets[m.key] || (sheets[m.key] = sheet(m.w, m.h));
    c.getContext('2d').drawImage(m.b, 0, m.y);
    if (m.b.close) m.b.close();
    return true;
  }
  function join(m) { var c = sheets[m.key]; delete sheets[m.key]; if (!c) throw new Error('no picture'); return layer(Object.assign({}, m, { b: c })).then(function (r) { c.width = c.height = 1; return r; }); }

  /* ---------- The work ---------- */
  function measure(m) {
    var fk = G.fontkit.create(m.bytes);
    return m.lines.map(function (t) {
      for (var j = 0; j < t.length; j++) { var cp = t.codePointAt(j); if (cp > 0xffff) j++; if (cp > 32 && !/[\u200b-\u200f\u2028-\u202e\u2060-\u2069]/.test(String.fromCodePoint(cp)) && !fk.hasGlyphForCodePoint(cp)) return { miss: true }; }
      return { w: fk.layout(t).advanceWidth / fk.unitsPerEm };
    });
  }
  /* The embedded faces for every text op: library fonts as subset TrueType, the standard Helvetica set when there is no font
     file (alt, Noto Sans, for letters Helvetica cannot write). */
  function pdfFaces(pdf, PL, faces) {
    var out = {};
    return seq(Object.keys(faces), function (k) {
      var f = faces[k];
      function lib(u8) {
        if (!u8) return Promise.reject(new Error('no file'));
        return Promise.resolve().then(function () {
          var fk = G.fontkit ? G.fontkit.create(u8) : null;
          return pdf.embedFont(u8, { subset: true }).then(function (font) {
            return { font: font, fk: fk, asc: fk ? fk.ascent / fk.unitsPerEm : 0.95, desc: fk ? -fk.descent / fk.unitsPerEm : 0.25 };
          });
        });
      }
      function std() {
        var n = f.weight >= 600 ? (f.italic ? 'HelveticaBoldOblique' : 'HelveticaBold') : (f.italic ? 'HelveticaOblique' : 'Helvetica');
        return pdf.embedFont(PL.StandardFonts[n]).then(function (font) { return { font: font, asc: 0.905, desc: 0.212, std: true }; });
      }
      return rest().then(function () { return lib(f.bytes); }).catch(function () { return std(); }).then(function (r) {
        if (r.std) {
          try { r.font.encodeText(f.text.replace(/\s+/g, ' ')); } catch (e) { return lib(f.alt).catch(function () { return r; }); }
        }
        return r;
      }).then(function (r) { out[k] = r; });
    }).then(function () { return out; });
  }
  /* Where the lines of a decorated text run, in text sizes below its middle: underline, strike-through or both. */
  function rules(op) { var r = []; if (op.underline) r.push(0.32); if (op.strike) r.push(0); return r; }
  /* The PDF library writes letters without the font's kerning. The line just drawn gets it: its Tj becomes a TJ with the same
     letters and the kerning between them, so it is as wide as on the page and is still one piece of text. */
  function kern(PL, pdf, page, face, s) {
    if (!face.fk) return;
    var run = face.fk.layout(s), hex = face.font.encodeText(s).asString(), ops = page.getContentStream().operators, n = run.glyphs.length, i;
    if (hex.length !== n * 4 || !run.positions.some(function (p, k) { return p.xAdvance !== run.glyphs[k].advanceWidth; })) return;
    var arr = PL.PDFArray.withContext(pdf.context), from = 0;
    for (i = 0; i < n; i++) {
      var d = run.positions[i].xAdvance - run.glyphs[i].advanceWidth;
      if (d && i < n - 1) { arr.push(PL.PDFHexString.of(hex.slice(from * 4, (i + 1) * 4))); arr.push(PL.PDFNumber.of(Math.round(-d / face.fk.unitsPerEm * 100000) / 100)); from = i + 1; }
    }
    arr.push(PL.PDFHexString.of(hex.slice(from * 4)));
    for (i = ops.length - 1; i >= 0; i--) if (ops[i].name === 'Tj') { ops[i] = PL.PDFOperator.of('TJ', [arr]); return; }
  }
  function safeText(face, ln) {
    if (!face.std) return ln.s;
    var t = '', k = ln.k;
    for (var i = 0; i < k.length; i++) { try { face.font.encodeText(k[i]); t += k[i]; } catch (e) { t += '?'; } }   /* one mark for one letter */
    return t;
  }

  /* plans: [{ plan, sz: { w, h } }] in page order. */
  function write(m) {
    var plans = m.plans, PL = G.PDFLib;
      return PL.PDFDocument.create().then(function (pdf) {
      if (G.fontkit) pdf.registerFontkit(G.fontkit);
      return pdfFaces(pdf, PL, m.faces).then(function (faces) {
        return seq(plans, function (p) {
          var plan = p.plan, sx = p.sz.w / plan.W, page = pdf.addPage([p.sz.w, p.sz.h]);
          var base = [sx, 0, 0, -sx, 0, p.sz.h], up = [1, 0, 0, -1, 0, 0];
          function open(m) { var f = mul(mul(base, m), up); page.pushOperators(PL.pushGraphicsState(), PL.concatTransformationMatrix(f[0], f[1], f[2], f[3], f[4], f[5])); }
          function close() { page.pushOperators(PL.popGraphicsState()); }
          function rgb(k) { return PL.rgb(k.r / 255, k.g / 255, k.b / 255); }
          /* words under a picture of them: a blank font, drawn unseen, each line as wide as it shows (le-pdf-text.js) */
          function unseen(ws) {
            var T = LE.pdfText, key = T && T.glyphless ? page.node.newFontDictionary('LeWords', T.glyphless(pdf)) : null;
            if (!key) return;
            open(ws.m);
            ws.lines.forEach(function (ln) {
              var s = T.asSeen ? T.asSeen(ln.s) : ln.s, stretch = Math.max(1, Math.min(1000, 100 * ln.w / (Array.from(s).length * 0.5 * ws.size)));
              page.pushOperators(PL.beginText(), PL.setTextRenderingMode(PL.TextRenderingMode.Invisible), PL.setFontAndSize(key, ws.size), PL.PDFOperator.of('Tz', [PL.PDFNumber.of(stretch)]),
                PL.setTextMatrix(1, 0, 0, 1, ln.x, -ln.y), PL.showText(PL.PDFHexString.of(T.hexOf(s, pdf))), PL.PDFOperator.of('Tz', [PL.PDFNumber.of(100)]), PL.endText());
            });
            close();
          }
          function bm(b) { return PDF_BLEND[b] ? { blendMode: PL.BlendMode[PDF_BLEND[b]] } : {}; }
          var jobs = Promise.resolve(), air = breather();
          if (plan.bg) {
            if (plan.bg.kind === 'color') page.drawRectangle({ x: 0, y: 0, width: p.sz.w, height: p.sz.h, color: rgb(plan.bg.c) });
            else if (plan.bg.kind === 'img') jobs = jobs.then(function () { return embedImg(pdf, plan.bg.img); }).then(function (im) { page.drawImage(im, { x: 0, y: 0, width: p.sz.w, height: p.sz.h }); });
          }
          plan.ops.forEach(function (op) {
            jobs = jobs.then(air).then(function () {
              if (op.kind === 'img') {
                return embedImg(pdf, op.img).then(function (im) {
                  open([1, 0, 0, 1, 0, 0]);
                  page.drawImage(im, Object.assign({ x: op.x, y: -(op.y + op.h), width: op.w, height: op.h, opacity: op.alpha }, bm(op.blend)));
                  close();
                  [].concat(op.words || []).forEach(unseen);
                });
              }
              if (op.kind === 'vec') {
                open(op.tf ? mul(op.m, [op.tf[0], 0, 0, op.tf[1], 0, 0]) : op.m);
                var o2 = Object.assign({ x: 0, y: 0, opacity: op.alpha * (op.fill ? op.fill.c.a : 1), borderOpacity: op.alpha * (op.stroke ? op.stroke.c.a : 1) }, bm(op.blend));
                if (op.fill) o2.color = rgb(op.fill.c);
                if (op.stroke) {
                  o2.borderColor = rgb(op.stroke.c); o2.borderWidth = op.stroke.w;
                  o2.borderLineCap = op.stroke.cap === 'butt' ? 0 : op.stroke.cap === 'square' ? 2 : 1;
                  if (op.stroke.dash) o2.borderDashArray = op.stroke.dash;
                  page.pushOperators(PL.setLineJoin(op.stroke.join === 'miter' ? 0 : op.stroke.join === 'bevel' ? 2 : 1));
                }
                if (op.fill || op.stroke) page.drawSvgPath(op.d, o2);
                close();
                return null;
              }
              if (op.kind === 'text') {
                var face = faces[op.faceKey];
                if (!face || !op.fill) return null;
                open(op.m);
                if (op.bold) page.pushOperators(PL.setTextRenderingMode(PL.TextRenderingMode.FillAndOutline), PL.setLineWidth(op.bold), PL.setLineJoin(0), PL.setStrokingColor(rgb(op.fill.c)));
                op.lines.forEach(function (ln) {
                  if (!ln.s) return;
                  var s = safeText(face, ln);
                  /* The file's own letter spacing goes between glyphs, so it would part a letter from its marks: text with marks
                     and spacing is written letter by letter. */
                  var bits = ln.sp && s === ln.s ? ln.bits : s, plain = bits === s;
                  var wide = function (t) { return face.font.widthOfTextAtSize(t, op.size); };
                  var tw = (plain ? wide(s) : bits.reduce(function (a, t) { return a + wide(t); }, 0)) + ln.sp * Math.max(0, bits.length - 1);
                  var kerned = op.base != null && plain && !ln.sp;   /* spaced letters have no kerning, on the page either */
                  if (kerned) tw = ln.w;
                  if (op.spacing) page.pushOperators(PL.setCharacterSpacing(plain ? ln.sp : 0));
                  var x = op.align === 'center' ? (op.w - tw) / 2 : op.align === 'right' ? op.w - tw : 0;
                  var baseY = ln.y + (op.base != null ? op.base : (face.asc - face.desc) / 2 * op.size);
                  var at = x;
                  (plain ? [s] : bits).forEach(function (t) {
                    page.drawText(t, Object.assign({ x: at, y: -baseY, size: op.size, font: face.font, color: rgb(op.fill.c), opacity: op.alpha * op.fill.c.a }, bm(op.blend)));
                    if (kerned) kern(PL, pdf, page, face, t);
                    if (!plain) at += wide(t) + ln.sp;
                  });
                  rules(op).forEach(function (k) {
                    var uy = ln.y + op.size * k;
                    page.drawLine({ start: { x: x, y: -uy }, end: { x: x + tw, y: -uy }, thickness: Math.max(1, op.size / 16), color: rgb(op.lineColor), opacity: op.alpha });
                  });
                });
                close();
              }
              return null;
            });
          });
          return jobs;
        }).then(function () {
          pdf.setTitle(String(m.title || 'Design').slice(0, 120));
          pdf.setCreator('JustEdit');
          pdf.setProducer('JustEdit');
          return pdf.save({ useObjectStreams: false });   // plain dictionaries: /Font and /FontFile2 stay readable by simple tools
        });
      });
    });
  }
  function embedImg(pdf, img) { return img.im || (img.im = embedOne(pdf, img)); }
  function embedOne(pdf, img) {
    var ctx = pdf.context, PL = G.PDFLib, N = PL.PDFName;
    function stream(z, space) {
      var d = { Type: 'XObject', Subtype: 'Image', Width: img.w, Height: img.h, ColorSpace: space, BitsPerComponent: 8 };
      return z.z ? ctx.stream(z.z, Object.assign(d, { Filter: 'FlateDecode' })) : ctx.flateStream(z.raw, d);
    }
    if (img.type !== 'rgb') {
      return (img.type === 'png' ? pdf.embedPng(img.bytes) : pdf.embedJpg(img.bytes)).then(function (im) {
        if (!img.mask) return im;
        return im.embed().then(function () { ctx.lookup(im.ref).dict.set(N.of('SMask'), ctx.register(stream(img.mask, 'DeviceGray'))); img.mask = null; return im; });
      });
    }
    var st = stream(img.pix, 'DeviceRGB');
    if (img.mask) st.dict.set(N.of('SMask'), ctx.register(stream(img.mask, 'DeviceGray')));
    img.pix = img.mask = null;
    /* the library draws it like a JPG of its own; the picture is in the file already */
    return Promise.resolve(PL.PDFImage.of(ctx.register(st), pdf, Object.assign(Object.create(PL.JpegEmbedder.prototype), { width: img.w, height: img.h, embedIntoContext: function (c, ref) { return Promise.resolve(ref); } })));
  }
  function pictures(m) {
    return G.PDFLib.PDFDocument.create().then(function (pdf) {
      return seq(m.parts, function (pt) {
        return pdf.embedJpg(pt.bytes).then(function (img) { pdf.addPage([pt.size.w, pt.size.h]).drawImage(img, { x: 0, y: 0, width: pt.size.w, height: pt.size.h }); });
      }).then(function () {
        pdf.setTitle(String(m.title || 'Design').slice(0, 120));
        pdf.setCreator('JustEdit');
        pdf.setProducer('JustEdit');
        return pdf.save();
      });
    });
  }
  /* The print shop file: the code is le-printshop.js itself, on the page and here. */
  function shop(m) { if (!LE.printShop && WORKER) G.importScripts('le-printshop.js'); return LE.printShop.write(m); }
  var WORK = { shop: shop, measure: measure, write: write, pictures: pictures, layer: layer, strip: strip, join: join };
  function work(op, m) { return Promise.resolve().then(function () { return WORK[op](m); }); }

  if (WORKER) {
    G.window = G;
    G.importScripts('../vendor/pdf-lib.min.js', '../vendor/fontkit.umd.min.js', 'le-pdf-text.js');
    G.onmessage = function (e) {
      var m = e.data;
      if (!m.op) return;
      work(m.op, m.data).then(function (r) {
        if (r instanceof Uint8Array && (r.byteOffset || r.byteLength !== r.buffer.byteLength)) r = r.slice();
        G.postMessage({ id: m.id, out: r }, r instanceof Uint8Array ? [r.buffer] : []);
      }, function (err) { G.postMessage({ id: m.id, error: String((err && err.message) || err) }); });
    };
    G.postMessage({ ready: true });
    return;
  }

  /* ---------- On the page ---------- */
  function rootUrl() { var r = document.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function cancelled() { var e = new Error('Cancelled'); e.cancelled = true; return e; }
  var W = null, dead = false, jobs = {}, n = 0, idle = 0;
  /* why: 'cancel' (this job only was not wanted), 'dead' (it does not work here: the page takes over), or let go when idle */
  function end(why) {
    if (why === 'dead') dead = true;
    if (W) { W.onmessage = W.onerror = null; W.terminate(); }
    W = null;
    clearTimeout(idle);
    Object.keys(jobs).forEach(function (k) { var j = jobs[k]; delete jobs[k]; j.no(new Error('The PDF worker stopped')); });
  }
  function start() {
    if (W || dead || typeof Worker !== 'function') return !!W;
    try { W = new Worker(rootUrl() + 'assets/js/le-pdf-make.js'); } catch (e) { dead = true; return false; }
    W.onerror = function () { end('dead'); };
    W.onmessage = function (e) { var j = jobs[e.data.id]; if (!j) return; delete jobs[e.data.id]; if (e.data.error) j.no(Object.assign(new Error(e.data.error), { said: true })); else j.ok(e.data.out); };
    return true;
  }
  /* Let go after a minute without work: it holds the two libraries. */
  function later() { clearTimeout(idle); idle = setTimeout(function () { if (Object.keys(jobs).length) later(); else end(); }, 60000); }
  function there(op, data, signal, lend) {
    return new Promise(function (ok, no) {
      if (!start()) { no(new Error('no worker')); return; }
      later();
      var id = ++n, watch = signal ? setInterval(function () { if (signal.cancelled) { delete jobs[id]; done(); no(cancelled()); end('cancel'); } }, 60) : 0;
      function done() { clearInterval(watch); }
      jobs[id] = { ok: function (r) { done(); ok(r); }, no: function (e) { done(); no(e); } };
      try { W.postMessage({ id: id, op: op, data: data }, lend || []); } catch (e) { delete jobs[id]; done(); no(e); }
    });
  }
  function libs() { return (LE.pdf && LE.pdf.ready ? Promise.resolve() : LE.lazy(rootUrl() + 'assets/js/le-pdf.js')).then(function () { return LE.pdf.ready(); }); }
  var bitmaps = typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
  LE.pdfMake = {
    warm: function () { if (start()) later(); },
    run: function (op, data, signal) {
      return there(op, data, signal).catch(function (err) {
        if (err.cancelled || err.said) throw err;   /* the work itself said no: it would again */
        return libs().then(function () { if (signal && signal.cancelled) throw cancelled(); return work(op, data); });
      });
    },
    /* A canvas as a picture for a PDF (layer above). The canvas is only copied here. */
    picture: function (cv, o, signal) {
      if (!bitmaps) return layer(Object.assign({ b: cv }, o));
      return createImageBitmap(cv).then(function (b) { return there('layer', Object.assign({ b: b }, o), signal, [b]); }).catch(function (err) {
        if (err.cancelled) throw err;
        if (err.said) bitmaps = false;   /* this browser has no canvas in a worker */
        return layer(Object.assign({ b: cv }, o));
      });
    },
    /* The same for a page drawn in strips: draw(each) calls each(canvas, y, w, h) for every strip, in order. Rejects when that
       cannot be done here: the caller then draws the page in one go. */
    canStrip: function () { return bitmaps && !dead && typeof Worker === 'function'; },
    strips: function (draw, o, signal) {
      var key = 's' + (++n);
      return draw(function (cv, y, w, h) {
        return createImageBitmap(cv).then(function (b) { return there('strip', { key: key, b: b, y: y, w: w, h: h }, signal, [b]); });
      }).then(function () { return there('join', Object.assign({ key: key }, o), signal); }).catch(function (err) { if (err.said) bitmaps = false; throw err; });
    },
    _end: end
  };
})(typeof window !== 'undefined' ? window : self);
