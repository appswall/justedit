/* JustEdit: pictures of a page for le-objects.js (docs/CANVAS-MEMORY.md): LE.Scene render, exportLayer and prepare, and the
   sticker outline of a cut-out. Loaded on first use. f is a copy of the scene with its own copy of the document, so an edit
   made while a picture is drawn is not half in it.
   A page is drawn one big photo at a time: the photo is made, drawn on the page's canvas, and its working canvas given back
   before the next. Holding every photo's full-size copy until the end took a gigabyte for eight photos. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.renderer) return;
  function H() { return LE.Scene._fx; }
  function positive(v) { v = Number(v); return v > 0 && isFinite(v) ? v : 1; }
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function drop(c) { if (c && typeof c.getContext === 'function') { c.width = 1; c.height = 1; } }
  /* Lets the page answer and draw, when it has been held for 40 ms. Not a timer: those wait a second in a hidden tab. */
  function breather() {
    var last = now();
    return function () {
      if (now() - last < 40) return Promise.resolve();
      return new Promise(function (go) {
        var c = new MessageChannel();
        c.port1.onmessage = function () { c.port1.close(); last = now(); go(); };
        c.port2.postMessage(0);
      });
    };
  }

  /* The letters of every text, and the font that stands in for a script its own font lacks (Hindi in Inter): every picture of a page
     waits for them here (PNG, JPG, WebP, PDF, Every size, slides, GIF, video, print, thumbnails). Without this a download made soon
     after the page opened has them in the device's own font. A font that does not come (offline) is waited for WAIT ms, once, and
     fontWord() then says which letters the device drew. */
  var WAIT = 5000, asked = {}, late = {};
  function ask(font, text, weight, italic, raw) {
    var key = [font, weight, italic ? 1 : 0, text].join('|');
    if (asked[key]) return asked[key];
    var q = asked[key] = { at: now(), key: key, font: font, text: text, raw: raw };
    function said(r) {
      q.done = true;
      delete asked[key];
      delete late[key];
      var bad = !r ? [{ family: font }] : (r.main === false ? [{ family: font }] : []).concat(r.fallbacks.filter(function (x) { return !x.available; }));
      if (bad.length) late[key] = { font: font, raw: raw, bad: bad };
    }
    q.job = LE.fonts.prepare(font, text, { weight: weight, italic: italic }).then(said, function () { said(null); });
    return q;
  }
  function letters(f) {
    var F = LE.fonts, M = LE.modules, list = [];
    /* A download pressed at once may come before the font code itself (the studio loads it with the first text). */
    if (!F && M && M.has && M.has('fontorig') && f._doc.layers.some(function (l) { return l.type === 'text'; })) {
      return Promise.race([M.need('fontorig').catch(function () {}), new Promise(function (go) { setTimeout(go, WAIT); })]).then(function () { return LE.fonts ? letters(f) : null; });
    }
    var own = Promise.resolve(f._prepareFonts());
    if (!F || !F.prepare) return own;
    f._doc.layers.forEach(function (l) {
      if (l.type !== 'text' || !l.font) return;
      var L = f._filled(l), t = L ? String(L.text || '') : '';
      if (t.trim()) list.push(ask(L.font, L.uppercase ? t.toUpperCase() : t, L.weight || 400, !!L.italic, l.text));
    });
    if (!list.length) return own;
    var left = list.reduce(function (m, q) { return Math.max(m, WAIT - (now() - q.at)); }, 0), timer;
    return Promise.race([Promise.all([own].concat(list.map(function (q) { return q.job; }))), new Promise(function (go) { timer = setTimeout(go, left); })]).then(function () {
      clearTimeout(timer);
      list.forEach(function (q) {
        if (q.done) return;
        var miss = Object.keys(F.missing ? F.missing(q.font, q.text) : {});
        late[q.key] = { font: q.font, raw: q.raw, bad: miss.length ? miss.map(function (s) { return { script: s }; }) : [{ family: q.font }] };
      });
    });
  }
  /* One line for a design (pages(): its pages) whose letters could not all be had, or ''. */
  function fontWord(pages) {
    var out = [], all = Object.keys(late), names = (LE.fonts && LE.fonts.labels && LE.fonts.labels.script) || {}, json = all.length ? JSON.stringify(pages()) : '';
    all.forEach(function (k) {
      var q = late[k];
      if (json.indexOf('"font":' + JSON.stringify(q.font)) < 0 || json.indexOf(JSON.stringify(q.raw)) < 0) return;
      q.bad.forEach(function (x) { var s = x.script ? names[x.script] || x.script : q.font; if (out.indexOf(s) < 0) out.push(s); });
    });
    return out.length ? out.join(' and ') + ' letters use this device\u2019s own font, because the right one did not load. Check your connection and download again.' : '';
  }

  /* What a draw of the page needs besides its pictures: field values, fonts, drawing code, gradients, motifs. */
  function prepare(f, scale) {
    var V = LE.varBoot.needs(f._doc) ? LE.varBoot.ready(f).then(function (v) { return v && v.prepare ? v.prepare(f) : null; }, function () {}) : null;
    return Promise.resolve(V).then(function () {
      var jobs = [letters(f)], d = f._doc, j = JSON.stringify(d);
      function need(re, file, have) { if (re.test(j)) jobs.push(H().part(file, 0, have).catch(function () {})); }
      if (LE.fxBoot) jobs.push(LE.fxBoot.prepare(f));
      jobs.push(LE.motifBoot.prepare(f));
      need(/"mode":"(blur|pixelate)"/, 'le-redact.js', LE.redactFx);
      need(/"curve":-?[1-9]/, 'le-text-arc.js', LE.paintArc);
      need(/"tfx":\{|"curve":-?[1-9]/, 'le-text-fx.js', LE.paintTextFx);
      need(/"shape":"pathline"|"mode":"(pencil|calligraphy)"/, 'le-lines.js', LE.lines);
      if (/"kind":"rich"/.test(j)) jobs.push(LE.gradBoot.load().then(function (G) { return G.prepareDoc(d, scale); }, function () {}));
      return Promise.all(jobs);
    });
  }

  /* The full-size picture of a photo or graphic layer, put into bitmaps[id]. lend: a photo with nothing to change is the
     photo itself, not a copy of it (drawn, never written to). */
  function picture(f, layer, scale, bitmaps, lend) {
    if (layer.type === 'svg') return f._rasterSvg(layer, Math.max(2, scale)).then(function (img) { bitmaps[layer.id] = img; });
    if (layer.type !== 'image') return Promise.resolve();
    var rec = f._assets[layer.src];
    return Promise.resolve(rec && rec.ready).then(function () {
      var c = rec && H().canvas(rec);
      var edge = c ? Math.max(c.width, c.height) : 256;
      var target = Math.min(8192, Math.max(Math.ceil(Math.max(layer.w, layer.h) * scale), Math.min(edge, 8192)));
      return f._processImage(lend ? Object.assign({}, layer, { _lend: true }) : layer, target, false);
    }).then(function (bmp) { bitmaps[layer.id] = bmp; }, function () { bitmaps[layer.id] = null; });
  }
  /* Gives a photo's working canvas back, unless it is the photo itself or the effect renderer's. */
  function giveBack(f, layer, bitmaps) {
    var c = bitmaps[layer.id], rec = f._assets[layer.src];
    if (!c || layer.type !== 'image' || (LE.fxBoot && LE.fxBoot.needs(layer))) return;
    bitmaps[layer.id] = null;
    if (!rec || c !== H().canvas(rec)) drop(c);
  }
  function giveBackground(bitmaps) {
    var b = bitmaps[H().bg];
    if (b && b.id === 'export') drop(b.img);
    bitmaps[H().bg] = null;
  }
  var HOLD = 6000000;   /* pixels of photos and graphics held before they are drawn */
  function size(p) { p = p && p.img ? p.img : p; return p ? (p.naturalWidth || p.width || 0) * (p.naturalHeight || p.height || 0) : 0; }
  function shown(f, layer) { return !!layer && layer.visible !== false && layer.type !== 'group' && !f._hidden(layer) && f._opacity(layer) > 0; }

  function render(f, scale, opts) {
    opts = opts || {};
    scale = positive(scale);
    var d = f._doc, w = Math.max(1, Math.round(d.width * scale)), h = Math.max(1, Math.round(d.height * scale));
    var tier = LE.device && LE.device.tier ? LE.device.tier() : 'desktop', edge = 16384;
    var area = tier === 'desktop' ? 120000000 : tier === 'modern' ? 48000000 : 17000000;
    if (w > edge || h > edge || w * h > area) {
      var fit = Math.min(edge / w, edge / h, Math.sqrt(area / (w * h)));
      w = Math.max(1, Math.round(w * fit));
      h = Math.max(1, Math.round(h * fit));
      scale *= fit;
    }
    /* Effects and clips read or join other layers, and a photo may blend with them: those pages get all their pictures first. */
    var together = !!(LE.fxBoot && LE.fxBoot.needs(d)) || d.layers.some(function (l) { return l.type === 'image' && !/^(normal|source-over)$/.test(l.blend || 'normal'); });
    var bitmaps = {}, back = opts.includeBackground !== false, rest = breather(), c, ctx, draw;
    /* opts.strips(canvas, y, w, h): the page goes there strip by strip, top to bottom, and render resolves null (a page whose layers
       read each other still comes as one canvas). One canvas of strips.pixels, or 0.3 megapixels, is used again for each, and the page answers in between. */
    function inStrips() {
      return d.layers.reduce(function (chain, l) {
        return chain.then(function () { var one = f._filled(l); return shown(f, one) ? picture(f, one, scale, bitmaps, true) : null; }).then(rest);
      }, rest()).then(function () {
        var n = Math.max(32, Math.floor((opts.strips.pixels || 3e5) / w)), y = 0, s = document.createElement('canvas'), x;
        s.width = w;
        return (function next() {
          if (y >= h) { s.width = s.height = 1; d.layers.forEach(function (l) { giveBack(f, l, bitmaps); }); giveBackground(bitmaps); return null; }
          s.height = Math.min(n, h - y);   /* also clears it */
          x = s.getContext('2d');
          x.imageSmoothingEnabled = true;
          x.imageSmoothingQuality = 'high';
          x.setTransform(scale, 0, 0, scale, 0, -y);
          f._drawDocument(x, { preview: false, includeBackground: back, bitmaps: bitmaps, from: 0, to: d.layers.length });
          var at = y;
          y += s.height;
          return Promise.resolve(opts.strips(s, at, w, h)).then(function () { return new Promise(function (go) { var ch = new MessageChannel(); ch.port1.onmessage = function () { ch.port1.close(); go(); }; ch.port2.postMessage(0); }); }).then(next);
        })();
      });
    }
    return prepare(f, scale).then(function () {
      return back ? f._prepareBg(scale) : null;
    }).then(function (pic) {
      if (pic) bitmaps[H().bg] = pic;
      if (together) return Promise.all(d.layers.map(function (l) { l = f._filled(l); return l ? picture(f, l, scale, bitmaps) : null; }));
    }).then(function () {
      if (opts.strips && !together) return inStrips();
      c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw = function (from, to, bg) { f._drawDocument(ctx, { preview: false, includeBackground: bg, bitmaps: bitmaps, from: from, to: to }); };
      if (together) {
        draw(0, d.layers.length, back);
        d.layers.forEach(function (l) { giveBack(f, l, bitmaps); });
        giveBackground(bitmaps);
        return c;
      }
      /* Small pictures are held and drawn in one go: a browser that draws a page in parts smooths some round corners a
         little differently. A big photo is drawn, and given back, before the next one is made. */
      var from = 0, held = size(bitmaps[H().bg]), done = [];
      function flush(to) {
        if (!from && back) draw(0, 0, true);
        draw(from, to, false);
        done.forEach(function (one) { giveBack(f, one, bitmaps); });
        giveBackground(bitmaps);
        back = false;
        from = to;
        held = 0;
        done = [];
      }
      if (held >= HOLD) flush(0);
      return d.layers.reduce(function (chain, l, i) {
        return chain.then(function () {
          var one = f._filled(l);
          if (!shown(f, one)) return;
          return picture(f, one, scale, bitmaps, true).then(function () {
            done.push(one);
            held += size(bitmaps[one.id]);
            if (held >= HOLD) flush(i + 1);
            return rest();
          });
        });
      }, rest()).then(function () { flush(d.layers.length); return c; });
    });
  }

  function exportLayer(f, id, scale) {
    var layer = f._find(id), bitmaps = {}, own = Object.create(f);
    scale = positive(scale);
    if (!layer || layer.type === 'group') return Promise.resolve(null);
    own._doc = Object.assign({}, f._doc, { layers: [layer], background: null });   /* what this layer needs, not the page */
    return prepare(own, scale).then(function () {
      var one = f._filled(layer);
      return one ? picture(f, one, scale, bitmaps, true) : null;
    }).then(function () {
      var w = Math.max(1, Math.round(layer.w * scale)), h = Math.max(1, Math.round(layer.h * scale));
      if (w > 8192 || h > 8192 || w * h > 16000000) {
        var fit = Math.min(8192 / w, 8192 / h, Math.sqrt(16000000 / (w * h)));
        w = Math.max(1, Math.round(w * fit));
        h = Math.max(1, Math.round(h * fit));
        scale *= fit;
      }
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      var ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      var o = { preview: false, bitmaps: bitmaps, local: true };
      if (!(LE.fxBoot && LE.fxBoot.local(f, ctx, layer, o))) f._drawLayer(ctx, layer, o);   /* draw-time effects of a non-photo layer */
      giveBack(f, layer, bitmaps);
      return c;
    });
  }

  /* Sticker outline: a solid band of `width` px around everything at least half opaque (chamfer distance transform). */
  function outline(canvas, width, color) {
    if (!(width >= 0.5)) return canvas;
    var w = canvas.width, h = canvas.height, n = w * h, x, y, i;
    var d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    var dist = new Float32Array(n), BIG = 1e7, D = Math.SQRT2;
    for (i = 0; i < n; i++) dist[i] = d[i * 4 + 3] >= 128 ? 0 : BIG;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var v = dist[i];
      if (!v) continue;
      if (x > 0 && dist[i - 1] + 1 < v) v = dist[i - 1] + 1;
      if (y > 0) {
        if (dist[i - w] + 1 < v) v = dist[i - w] + 1;
        if (x > 0 && dist[i - w - 1] + D < v) v = dist[i - w - 1] + D;
        if (x < w - 1 && dist[i - w + 1] + D < v) v = dist[i - w + 1] + D;
      }
      dist[i] = v;
    }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) {
      i = y * w + x;
      var u = dist[i];
      if (!u) continue;
      if (x < w - 1 && dist[i + 1] + 1 < u) u = dist[i + 1] + 1;
      if (y < h - 1) {
        if (dist[i + w] + 1 < u) u = dist[i + w] + 1;
        if (x < w - 1 && dist[i + w + 1] + D < u) u = dist[i + w + 1] + D;
        if (x > 0 && dist[i + w - 1] + D < u) u = dist[i + w - 1] + D;
      }
      dist[i] = u;
    }
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var octx = out.getContext('2d');
    octx.fillStyle = color || '#ffffff';
    octx.fillRect(0, 0, 1, 1);
    var rgb = octx.getImageData(0, 0, 1, 1).data;
    var band = octx.createImageData(w, h), b = band.data;
    for (i = 0; i < n; i++) {
      var a = width + 0.5 - dist[i];
      if (a <= 0) continue;
      var j = i * 4;
      b[j] = rgb[0]; b[j + 1] = rgb[1]; b[j + 2] = rgb[2]; b[j + 3] = a >= 1 ? rgb[3] : Math.round(a * rgb[3]);
    }
    octx.putImageData(band, 0, 0);
    octx.drawImage(canvas, 0, 0);
    return out;
  }

  LE.renderer = { render: render, exportLayer: exportLayer, prepare: prepare, letters: letters, fontWord: fontWord, outline: outline };
})();
