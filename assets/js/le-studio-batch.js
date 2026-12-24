/* JustEdit Design Studio: the batch maker (Apps → Batch, ?tool=batch). A full-screen step wizard over the studio:

     1 Import   files or whole folders (folder chooser, File System Access API, drag and drop of folders), HEIC through LE.load;
                every photo found is shown in a grid to select or leave out, with filters by type, size, orientation and name.
     2 Choose   a starting look: every recipe (yours, built-in, Expert), every filter (basic filters and the premium looks),
                the look of a photo in an existing design, or none. Each card is a live example on a sample or on your photo.
     3 Edit     build the workflow by editing one of the selected photos (light, colour, texture on top of the look).
     4 Review   the workflow is applied to all, one photo at a time (two on a fast computer), with progress and Cancel.
                Any photo opens for last-mile touch-ups of its own, or can be left out.
     5 Export   one zip (split in parts when very large) or file by file, names kept, folders kept.

   Plain data only: the workflow is recipe steps plus effect entries, the same ones the Recipes panel and the sneak peek
   kit use (LE.applySteps, LE.fx). Memory: originals stay as File objects; a full-size canvas exists only while one photo
   is drawn and is released before the next; results are encoded blobs, with small thumbnails.

   "Do this to every photo" (step 3; "Quick jobs" in step 2 preset it): S.make = { cut, on, color, auto, shape, fit, space }. With all
   of it off, a photo takes the same steps as before. Remove background is LE.bgRemove (one session for the whole run), the place
   on the page is LE.subjectFrame, Auto is LE.photoAuto measured for each photo. An item keeps its mask as a small PNG
   (it.mask), so another colour, shape or size does not run the model again; Fix cut-out paints on that mask.

   window.LEStudioBatch: open(c, opts), close(force), isOpen(), state(), addFiles(files), step(n), setMake(make), choose(source),
   setAdjust(adjust), apply(), cancel(), touch(index, adjust), skip(index, on), exportZip(), exportOne(index), prep(source). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels;
  if (!LE || !LE.recipes || !P) return;
  if (window.LEStudioBatch && window.LEStudioBatch.version) return;
  var R = LE.recipes;
  var d = document;

  var LIMITS = { found: 2000, run: 300, zipPart: 400 * 1024 * 1024, total: 900 * 1024 * 1024 };
  var STEPS = [['import', 'Import'], ['choose', 'Choose'], ['edit', 'Edit'], ['review', 'Review'], ['export', 'Export']];
  var IMG_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|heic|heif|bmp|tiff?)$/i;
  var FILTER_NAMES = { vivid: 'Vivid', warm: 'Warm', cool: 'Cool', cinematic: 'Cinematic', mono: 'Mono', film: 'Film', fade: 'Fade', golden: 'Golden', noir: 'Noir', portrait: 'Portrait', vintage: 'Vintage' };
  var TYPES = [['all', 'All types'], ['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP'], ['heic', 'HEIC'], ['other', 'Other']];
  var SIZES = [['any', 'Any size'], ['s', 'Under 1 MB'], ['m', '1–5 MB'], ['l', 'Over 5 MB']];
  var ORIENTS = [['any', 'Any shape'], ['landscape', 'Landscape'], ['portrait', 'Portrait'], ['square', 'Square']];
  var ADJ = [
    ['light', 'Light', [['exposure', 'Exposure', -100, 100, 1, 0.01], ['brightness', 'Brightness', -100, 100, 1], ['contrast', 'Contrast', -100, 100, 1], ['highlights', 'Highlights', -100, 100, 1], ['shadows', 'Shadows', -100, 100, 1]]],
    ['color', 'Colour', [['warmth', 'Warmth', -60, 60, 1], ['tint', 'Tint', -60, 60, 1], ['saturation', 'Saturation', -100, 100, 1], ['vibrance', 'Vibrance', -100, 100, 1]]],
    ['texture', 'Texture', [['sharpness', 'Sharpness', 0, 100, 1], ['vignette', 'Vignette', 0, 100, 1, 0.01], ['grain', 'Grain', 0, 100, 1, 0.5]]]
  ];

  /* ---------- small helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function h(html) { var t = d.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function fmtBytes(n) { return n >= 1048576 ? (Math.round(n / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function release(cv) { if (cv && cv.getContext && cv.width) { cv.width = 1; cv.height = 1; } else if (cv && cv.close) { try { cv.close(); } catch (e) { /* closed */ } } }
  function canvasOf(w, hgt) { var cv = d.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(hgt)); return cv; }
  function fitTo(src, max) {
    var w = src.width, hgt = src.height, s = Math.min(1, max / Math.max(w, hgt));
    var cv = canvasOf(w * s, hgt * s), g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, cv.width, cv.height);
    return cv;
  }
  function toBlob(cv, type, q) { return new Promise(function (res, rej) { cv.toBlob(function (b) { if (b) res(b); else rej(new Error('Could not encode')); }, type, q); }); }
  function tick() { return new Promise(function (res) { setTimeout(res, 0); }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function ic(c, name) { return c && c.ic ? c.ic(name) : ''; }
  function extOf(name) { var m = /\.([^.\/]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function kindOf(f) {
    var e = extOf(f.name), t = (f.type || '').toLowerCase();
    if (/jpe?g|jfif/.test(e) || t === 'image/jpeg') return 'jpeg';
    if (e === 'png' || t === 'image/png') return 'png';
    if (e === 'webp' || t === 'image/webp') return 'webp';
    if (/heic|heif/.test(e) || /heic|heif/.test(t)) return 'heic';
    return 'other';
  }
  function isImage(f) { return !!f && (/^image\//.test(f.type || '') || IMG_EXT.test(f.name || '')) && !/svg/.test(f.type || ''); }
  function strengthOf(wf) { var p = wf && wf.parameters && wf.parameters[0]; return p && typeof p.default === 'number' ? p.default : 75; }
  function perfLevel() { return LE.perf && LE.perf.level ? LE.perf.level() : 'mid'; }
  /* Work size: the longest edge a photo is drawn at. Original size up to what this kind of device handles well. */
  function ceiling() { var t = LE.device && LE.device.tier ? LE.device.tier() : 'modern'; return t === 'desktop' ? 8000 : t === 'older' ? 3072 : 5000; }
  function pool() { return perfLevel() === 'high' && (navigator.deviceMemory || 8) >= 8 ? 2 : 1; }
  function hasAdjust(a) { return Object.keys(a || {}).some(function (k) { return typeof a[k] === 'number' && a[k] !== 0; }); }
  function cleanAdjust(a) { var o = {}; Object.keys(a || {}).forEach(function (k) { if (typeof a[k] === 'number' && a[k] !== 0) o[k] = a[k]; }); return o; }
  function layerHasLook(l) {
    if (!l || l.type !== 'image') return false;
    var a = l.adjust || {};
    var adj = Object.keys(a).some(function (k) { return k !== 'recipe' && typeof a[k] === 'number' && a[k] && !(k === 'white' && a[k] === 255) && !(k === 'gamma' && a[k] === 1); });
    return adj || !!(l.filter && l.filter.name) || (l.fx || []).some(function (e) { return e && e.on !== false; });
  }
  function lookLabel(l) {
    var a = l.adjust || {}, out = [];
    if (a.recipe && a.recipe.name) out.push(a.recipe.name);
    if (l.filter && l.filter.name) out.push(FILTER_NAMES[l.filter.name] || l.filter.name);
    var n = Object.keys(a).filter(function (k) { return k !== 'recipe' && typeof a[k] === 'number' && a[k]; }).length;
    if (n) out.push(plural(n, 'adjustment'));
    var fx = (l.fx || []).filter(function (e) { return e && e.on !== false; }).length;
    if (fx) out.push(plural(fx, 'effect'));
    return out.join(' · ') || 'Edited';
  }

  /* ---------- the workflow engine ---------- */
  var prepCache = {};
  /* A source → Promise<{ steps, fx, name, notes, strength }>. Sources: "none", "r:<recipe id>", "f:<filter name>", "d:<n>" (a look
     taken from a design, S.designs[n]), "x:<n>" (an imported recipe file, S.imported[n]). */
  function prep(c, source, strength) {
    source = source || 'none';
    var key = source + '|' + strength;
    if (prepCache[key]) return prepCache[key];
    var p;
    var kind = source.slice(0, 2);
    if (source === 'none') p = Promise.resolve({ steps: [], fx: null, name: 'No look', notes: [] });
    else if (kind === 'f:') {
      var name = source.slice(2);
      p = Promise.resolve({ steps: [{ operation: 'filter', parameters: { name: name, intensity: strength == null ? 100 : strength } }], fx: null, name: FILTER_NAMES[name] || name, notes: [] });
    } else if (kind === 'd:') {
      var lk = S && S.designs[Number(source.slice(2))];
      if (!lk) p = Promise.reject(new Error('That look is no longer available.'));
      else {
        var s = strength == null ? 100 : strength;
        var adj = {};
        Object.keys(lk.adjust || {}).forEach(function (k) { var v = lk.adjust[k]; if (typeof v === 'number' && k !== 'white' && k !== 'gamma') adj[k] = v * s / 100; else if (typeof v === 'number') adj[k] = v; });
        var filter = lk.filter ? { name: lk.filter.name, intensity: Math.round((lk.filter.intensity == null ? 100 : lk.filter.intensity) * s / 100) } : null;
        var steps = R.lookSteps(adj, filter);
        var fx = (lk.fx || []).filter(function (e) { return e && e.on !== false; }).map(function (e) { var o = clone(e); o.amount = (typeof o.amount === 'number' ? o.amount : 1) * s / 100; return o; });
        p = (fx.length && LE.fxBoot ? LE.fxBoot.load(c && c.scene) : Promise.resolve()).then(function () { return { steps: steps, fx: fx.length ? fx : null, name: lk.name, notes: [] }; });
      }
    } else {
      var wf = kind === 'x:' ? S && S.imported[Number(source.slice(2))] : R.find(source.slice(2));
      if (!wf) p = Promise.reject(new Error('That recipe is not on this device.'));
      else {
        var st = strength == null ? strengthOf(wf) : strength;
        var R2 = LE.recipes2, SR = window.LEStudioRecipes;
        if (R2 && R2.isV2(wf)) {
          p = SR && SR.prepare ? SR.prepare(c, wf).then(function (rec) {
            var free = rec.entries.filter(function (e) { return !rec.maps.some(function (m) { return R2.needsMap(e, m); }); });
            var left = rec.entries.length - free.length;
            return { steps: R.prepare(rec.wf, { intensity: st, allowSkip: true }).steps, fx: R2.scale(free, st), name: wf.metadata.name,
              notes: rec.notes.concat(left ? [(left === 1 ? 'One effect was' : left + ' effects were') + ' left out: a batch has no depth or face map for each photo.'] : []) };
          }) : Promise.reject(new Error('Expert looks need the studio’s recipes.'));
        } else p = Promise.resolve({ steps: R.prepare(wf, { intensity: st, allowSkip: true }).steps, fx: null, name: wf.metadata.name, notes: [] });
      }
    }
    prepCache[key] = p;
    p.catch(function () { delete prepCache[key]; });
    return p;
  }
  function stepsOf(cv, steps, src) {
    if (!steps || !steps.length) return Promise.resolve(cv);
    /* in a worker where there is one: the same numbers, and the page keeps answering */
    return (LE.applyStepsAsync || LE.applySteps)(cv, steps).then(function (r) { if (r.canvas !== cv && cv !== src) release(cv); return r.canvas; });
  }
  /* src canvas → a new canvas with the look (its steps, then its effect entries), then each adjust object in turn. src is kept. */
  function pipe(src, pr, adjusts) {
    var p = stepsOf(src, pr && pr.steps, src);
    p = p.then(function (cv) {
      if (!pr || !pr.fx || !pr.fx.length || !(LE.fx && LE.fx.apply)) return cv;
      var out = LE.fx.apply(cv, { fx: pr.fx }), pad = (out._fx && out._fx.padPx) || 0;
      var res = canvasOf(cv.width, cv.height);
      res.getContext('2d').drawImage(out, -pad, -pad);
      if (cv !== src) release(cv);
      return res;
    });
    (adjusts || []).forEach(function (a) {
      if (!hasAdjust(a)) return;
      p = p.then(function (cv) { return stepsOf(cv, R.lookSteps(cleanAdjust(a), null), src); });
    });
    return p.then(function (cv) {
      if (cv !== src) return cv;
      var copy = canvasOf(src.width, src.height);
      copy.getContext('2d').drawImage(src, 0, 0);
      return copy;
    });
  }

  /* ---------- do this to every photo: background, light, shape ---------- */
  var SHAPES = [['original', 'Original', 0, 0], ['1:1', 'Square 1:1', 2000, 2000], ['4:5', 'Portrait 4:5', 1600, 2000], ['3:4', 'Tall 3:4', 1500, 2000], ['9:16', 'Story 9:16', 1125, 2000]];
  var MAKE = { cut: false, on: 'white', color: '#F2EFE9', auto: false, shape: 'original', fit: 'fit', space: 15 };
  var BG = { id: null, need: 0, listen: null };   /* the cut-out model for this visit and what it still downloads */
  function made() { var m = S.make; return m.cut || m.auto || m.shape !== 'original'; }
  /* Only what is in use: a choice behind a switch that is off changes no result. */
  function makeKey() {
    var m = S.make;
    return made() ? [m.cut && [m.on, m.on === 'color' && m.color, m.shape !== 'original' && m.space], m.auto, m.shape, !m.cut && m.shape !== 'original' && m.fit] : undefined;
  }
  function shapeOf(id) { return SHAPES.filter(function (x) { return x[0] === id; })[0] || SHAPES[0]; }
  function backOf() { return S.make.on === 'clear' ? null : S.make.on === 'color' ? S.make.color : '#FFFFFF'; }
  function phoneLike() { return LE.bgRemove && LE.bgRemove.device ? LE.bgRemove.device().tight || LE.bgRemove.device().mobile : perfLevel() === 'low'; }
  function stopped() { var e = new Error('Stopped'); e.name = 'AbortError'; return e; }
  /* The remover's script (no model yet) and the size of what the first run downloads. */
  function remover() {
    var had = LE.bgRemove && LE.bgRemove.shared ? Promise.resolve() : LE.lazy('../assets/js/le-bgremove.js');
    return had.then(function () { return Promise.resolve(LE.bgRemove.ready).catch(function () {}); }).then(function () {
      var bg = LE.bgRemove, list = bg.models().filter(function (m) { return m.listed && m.tier === 'standard'; });
      return Promise.all(list.map(function (m) { return bg.isCached(m.id).catch(function () { return false; }); })).then(function (have) {
        var ok = {}, small = 'u2netp';
        list.forEach(function (m, i) { if (have[i] && !bg.past(m.id).failed) ok[m.id] = true; });
        var id = bg.recommend({ people: false, cached: ok });
        BG.id = ok[id] ? id : small;
        return bg.downloadSize(BG.id);
      }).then(function (z) { BG.need = z.bytes; return bg; });
    });
  }
  function needMb() { return BG.need ? Math.max(1, Math.round(BG.need / 1e6)) : 0; }
  function maskCanvas(blob) {
    return createImageBitmap(blob).then(function (b) { var cv = canvasOf(b.width, b.height); cv.getContext('2d').drawImage(b, 0, 0); release(b); return cv; });
  }
  /* The photo's mask: the kept one, or made now from the whole photo. null: no clear subject, the background stays. */
  function maskFor(it, full, job) {
    if (it.mask) return maskCanvas(it.mask);
    if (it.noCut) return Promise.resolve(null);
    return remover().then(function (bg) {
      if (job.cancelled) throw stopped();
      return bg.cutout(full, { model: BG.id, signal: job.ac.signal, maxSide: phoneLike() ? 1024 : 2048, keepLoaded: true, onProgress: function (p) {
        if (p.stage !== 'running' && p.total && !p.cached) { job.say = 'Downloading ' + Math.max(1, Math.round(p.total / 1e6)) + ' MB, once only'; paintProgress(); }
        else if (p.stage === 'running') { job.say = ''; paintProgress(); }
      } });
    }).then(function (res) {
      return Promise.resolve(res.png || toBlob(res.mask, 'image/png')).then(function (b) {
        it.mask = b; it.cover = res.coverage; BG.need = 0;
        return res.mask;
      });
    }, function (e) {
      if (!e || e.code !== 'no-subject') throw e;
      it.noCut = true; it.cover = e.coverage;
      return null;
    });
  }
  function autoFor(src, mask) {
    var t = fitTo(src, 160), x = t.getContext('2d');
    if (mask) { x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0, t.width, t.height); }
    var a = LE.photoAuto.measure(x.getImageData(0, 0, t.width, t.height)).adjust;
    release(t);
    return a;
  }
  /* Why a finished cut-out is worth a look (LE.subjectFrame.judge), in the person's words. */
  var DOUBT = { little: 'Very little of the photo was kept.', most: 'Nearly all of the photo was kept.', faint: 'Parts of the product look faded.', pieces: 'Only loose pieces were kept.', edge: 'The product is cut off at the edge of the photo.' };
  /* The finished look on its background and shape. cv is let go. max: the longest side. → { cv, place, doubt } */
  function compose(cv, mask, it, max, fixed) {
    var m = S.make, F = LE.subjectFrame, sh = shapeOf(m.shape), w = cv.width, hgt = cv.height, out = null, pl = null, sub = m.cut && mask && F.read(mask);
    /* judged the same way with and without a shape; a cut-out fixed by hand has been looked at */
    var doubt = !m.cut || !mask || it.fixed ? '' : sub ? DOUBT[F.judge(sub)] || '' : DOUBT.little;
    if (m.cut && sh[2]) {
      var k = Math.min(1, max / Math.max(sh[2], sh[3])), W = Math.round(sh[2] * k), H = Math.round(sh[3] * k);
      if (sub) {
        pl = fixed || F.place(sub, { photo: { w: w, h: hgt }, width: W, height: H, fill: 1 - m.space / 100 });
      } else { var s = Math.min(W / w, H / hgt); pl = { x: (W - w * s) / 2, y: (H - hgt * s) / 2, w: w * s, h: hgt * s }; }
      out = F.render({ photo: cv, mask: sub ? mask : null, place: pl, width: W, height: H, background: sub ? backOf() : '#FFFFFF' });
    } else if (m.cut) {
      pl = { x: 0, y: 0, w: w, h: hgt };
      out = mask ? F.render({ photo: cv, mask: mask, place: pl, width: w, height: hgt, background: backOf() }) : null;
    } else if (sh[2]) {
      var r = sh[2] / sh[3], fill = m.fit === 'fill', wide = w / hgt > r;
      var cw = wide === fill ? Math.round(hgt * r) : w, ch = wide === fill ? hgt : Math.round(w / r), q = Math.min(1, max / Math.max(cw, ch));
      out = canvasOf(cw * q, ch * q);
      var g = out.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, out.width, out.height);
      g.drawImage(cv, (cw - w) / 2 * q, (ch - hgt) / 2 * q, w * q, hgt * q);
    }
    if (out) release(cv);
    return { cv: out || cv, place: pl, doubt: doubt };
  }
  /* src (kept) → the finished picture, at any size. mask: from maskFor(), or null. */
  function finish(src, mask, it, prp, adjusts, max) {
    return pipe(src, prp, (S.make.auto ? [autoFor(src, mask)] : []).concat(adjusts)).then(function (cv) { return compose(cv, mask, it, max); });
  }

  /* ---------- state ---------- */
  var S = null, UI = null, uid = 0, UI_KEY = null;
  function fresh(c, opts) {
    opts = opts || {};
    return {
      c: c, step: 0, items: [], filter: { type: 'all', size: 'any', orient: 'any', q: '' }, last: -1,
      source: opts.recipe && R.find(opts.recipe) ? 'r:' + opts.recipe : 'none', strength: null, adjust: {}, make: Object.assign({}, MAKE), editIdx: -1,
      tab: opts.recipe ? 'recipes' : 'recipes', cat: 'all', q: '', previewOn: 'photo', designs: [], imported: [],
      out: { format: 'keep', max: 0, quality: 0.9, folders: true, suffix: '' },
      job: null, ranKey: '', exported: false, touchIdx: -1, notes: [], skipped: 0, capped: 0, confirm: false
    };
  }
  function selected() { return S.items.filter(function (it) { return it.sel; }); }
  function workKey() { return JSON.stringify([S.source, S.strength, cleanAdjust(S.adjust)].concat(made() ? [makeKey()] : [])); }
  function keyOf(it) { return workKey() + outKey() + JSON.stringify(it.touch) + (it.fixed ? '|' + it.fixed : ''); }
  function outKey() { return JSON.stringify([S.out.format, S.out.max, S.out.quality]); }
  function curStrength() {
    if (S.strength != null) return S.strength;
    var k = S.source.slice(0, 2);
    if (k === 'r:' || k === 'x:') { var wf = k === 'x:' ? S.imported[Number(S.source.slice(2))] : R.find(S.source.slice(2)); return wf ? strengthOf(wf) : 75; }
    return 100;
  }
  function sourceName() {
    var k = S.source.slice(0, 2), v = S.source.slice(2);
    if (S.source === 'none') return 'No look';
    if (k === 'f:') return FILTER_NAMES[v] || v;
    if (k === 'd:') return (S.designs[Number(v)] || {}).name || 'Look from a design';
    var wf = k === 'x:' ? S.imported[Number(v)] : R.find(v);
    return wf ? wf.metadata.name : v;
  }

  /* ---------- import: files, folders, drops ---------- */
  function addFiles(list) {
    if (!S) return 0;
    var known = {};
    S.items.forEach(function (it) { known[it.path + '|' + it.size + '|' + it.file.lastModified] = 1; });
    var added = 0;
    (list || []).forEach(function (x) {
      var f = x && x.file ? x.file : x, path = (x && x.path) || (f && (f.webkitRelativePath || f.name)) || 'photo';
      if (!f || typeof f.size !== 'number') return;
      if (!isImage(f)) { S.skipped++; return; }
      var k = path + '|' + f.size + '|' + f.lastModified;
      if (known[k]) return;
      if (S.items.length >= LIMITS.found) { S.capped++; return; }
      known[k] = 1;
      S.items.push({ id: ++uid, file: f, name: f.name || path.split('/').pop(), path: path, kind: kindOf(f), size: f.size, w: 0, h: 0, sel: true, thumb: '', tstate: 0, res: null, touch: {}, skip: false, state: '' });
      added++;
    });
    if (added) { S.exported = false; S.ranKey = ''; }
    if (UI) { render(); queueThumbs(); }
    return added;
  }
  function walkEntry(entry, path, out, depth) {
    if (!entry || depth > 10 || out.length > LIMITS.found * 2) return Promise.resolve();
    if (entry.isFile) return new Promise(function (res) { entry.file(function (f) { out.push({ file: f, path: path + f.name }); res(); }, function () { res(); }); });
    if (!entry.isDirectory) return Promise.resolve();
    var reader = entry.createReader(), all = [];
    return new Promise(function (res) {
      (function more() {
        reader.readEntries(function (batch) {
          if (!batch.length) { res(all); return; }
          all = all.concat([].slice.call(batch)); more();
        }, function () { res(all); });
      })();
    }).then(function (kids) {
      return kids.reduce(function (p, k) { return p.then(function () { return walkEntry(k, path + entry.name + '/', out, depth + 1); }); }, Promise.resolve());
    });
  }
  function fromDrop(dt) {
    var items = dt && dt.items ? [].slice.call(dt.items) : [];
    var entries = items.map(function (i) { return i.webkitGetAsEntry ? i.webkitGetAsEntry() : null; }).filter(Boolean);
    if (!entries.length || !entries.some(function (e) { return e.isDirectory; })) return Promise.resolve([].slice.call((dt && dt.files) || []));
    var out = [];
    return entries.reduce(function (p, e) { return p.then(function () { return walkEntry(e, '', out, 0); }); }, Promise.resolve()).then(function () { return out; });
  }
  function walkHandle(dir, path, out, depth) {
    if (depth > 10 || out.length > LIMITS.found * 2) return Promise.resolve();
    var it = dir.values();
    function next() {
      return it.next().then(function (r) {
        if (r.done) return null;
        var hnd = r.value;
        var p = hnd.kind === 'file'
          ? (IMG_EXT.test(hnd.name) ? hnd.getFile().then(function (f) { out.push({ file: f, path: path + hnd.name }); }, function () {}) : Promise.resolve())
          : walkHandle(hnd, path + hnd.name + '/', out, depth + 1);
        return p.then(next);
      });
    }
    return next();
  }
  function pickFolder() {
    if (window.showDirectoryPicker && window.isSecureContext && !/Android|iPhone|iPad/i.test(navigator.userAgent || '')) {
      window.showDirectoryPicker({ mode: 'read' }).then(function (dir) {
        say('Reading “' + dir.name + '”…');
        var out = [];
        return walkHandle(dir, dir.name + '/', out, 0).then(function () { say(''); addFiles(out); });
      }).catch(function (err) { if (!err || err.name !== 'AbortError') { var inp = UI && UI.dlg.querySelector('[data-in="folder"]'); if (inp) inp.click(); } });
      return;
    }
    var inp = UI && UI.dlg.querySelector('[data-in="folder"]');
    if (inp) inp.click();
  }

  /* ---------- thumbnails and sizes (small, a couple at a time) ---------- */
  var thumbQ = [], thumbBusy = 0;
  function queueThumbs(first) {
    if (!S) return;
    var vis = first || [];
    var rest = S.items.filter(function (it) { return !it.tstate && vis.indexOf(it) < 0; });
    thumbQ = vis.filter(function (it) { return !it.tstate; }).concat(rest);
    pumpThumbs();
  }
  function pumpThumbs() {
    while (thumbBusy < pool() && thumbQ.length && S) {
      var it = thumbQ.shift();
      if (it.tstate) continue;
      thumbBusy++;
      makeThumb(it).then(function () { thumbBusy--; pumpThumbs(); }, function () { thumbBusy--; pumpThumbs(); });
    }
  }
  function makeThumb(it) {
    it.tstate = 1;
    var mine = S;
    var dec = window.createImageBitmap ? createImageBitmap(it.file).catch(function () { return null; }) : Promise.resolve(null);
    return dec.then(function (bmp) {
      if (!bmp) { it.tstate = 3; paintTile(it); return null; }
      it.w = bmp.width; it.h = bmp.height;
      var cv = fitTo(bmp, 240);
      release(bmp);
      return toBlob(cv, 'image/jpeg', 0.8).then(function (b) {
        release(cv);
        if (mine !== S) return;
        it.thumb = URL.createObjectURL(b);
        it.tstate = 2;
        paintTile(it);
        if (S.filter.orient !== 'any') paintCounts();
      });
    });
  }
  function orientOf(it) { if (!it.w) return ''; var r = it.w / it.h; return r > 1.05 ? 'landscape' : r < 0.95 ? 'portrait' : 'square'; }
  function shown(it) {
    var F = S.filter;
    if (F.type !== 'all' && it.kind !== F.type) return false;
    if (F.size === 's' && it.size >= 1048576) return false;
    if (F.size === 'm' && (it.size < 1048576 || it.size > 5 * 1048576)) return false;
    if (F.size === 'l' && it.size <= 5 * 1048576) return false;
    if (F.orient !== 'any' && orientOf(it) !== F.orient) return false;
    if (F.q && it.path.toLowerCase().indexOf(F.q) < 0) return false;
    return true;
  }

  /* ---------- the dialog ---------- */
  /* A modal dialog is drawn above everything else on the page, the studio's message bar included: while this one is open
     the bar moves inside it, so "Choose photos first" or "The zip could not be made" is seen, not hidden under it. */
  function liftToast(c, dlg) {
    var t = c && c.E && c.E.toast;
    if (!t || !dlg || t.parentNode === dlg) return;
    var home = t.parentNode, next = t.nextSibling;
    dlg.appendChild(t);
    dlg.addEventListener('close', function back() {
      dlg.removeEventListener('close', back);
      if (t.parentNode === dlg && home) home.insertBefore(t, next && next.parentNode === home ? next : null);
    });
  }
  function say(t) { var n = UI && UI.dlg.querySelector('.bw-live'); if (n) n.textContent = t; }
  /* Photos handed over by the background remover's page ("Do all 8"): one record, read once, with Remove background on. */
  function handed() {
    if (!/[?&]from=remover(&|$)/.test(location.search) || handed.done) return;
    handed.done = true;
    try { var u = new URL(location.href); u.searchParams.delete('from'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* the record is read once anyway */ }
    LE.store.get('handoff-batch').then(function (v) {
      var fs = v && v.meta && v.meta.files;
      LE.store.del('handoff-batch').catch(function () { /* read once anyway */ });
      if (!S || !UI) return null;
      S.make = Object.assign({}, MAKE, { cut: true });
      if (!fs || !fs.length || Date.now() - v.at > 36e5) { toast('Choose your photos again here. Remove background is already on.'); return null; }
      addFiles(fs);
      if (selected().length) go(2);
      return null;
    }).catch(function () { toast('Choose your photos again here.'); });
  }
  function open(c, opts) {
    c = c || window.LEStudio;
    opts = opts || {};
    if (UI && UI.dlg.isConnected) {
      if (opts.recipe && R.find(opts.recipe)) { S.source = 'r:' + opts.recipe; S.strength = null; }
      if (!UI.dlg.open) UI.dlg.showModal();
      liftToast(c, UI.dlg);
      render();
      return api;
    }
    S = fresh(c, opts);
    var dlg = h('<dialog class="bw" aria-labelledby="bw-title">' +
      '<div class="bw-shell">' +
      '<header class="bw-head"><div class="bw-titles"><h2 id="bw-title">Batch edit</h2><p class="bw-sub">Edit many photos at once. Everything stays on this device.</p></div>' +
      '<ol class="bw-steps" aria-label="Steps"></ol>' +
      '<button type="button" class="bw-x has-label" data-a="close" aria-label="Close batch edit" title="Close (Esc)">' + ic(c, 'x') + '<span>Close</span></button></header>' +
      '<div class="bw-body" tabindex="-1"></div>' +
      '<footer class="bw-foot"><button type="button" class="btn btn-ghost bw-back" data-a="back">' + ic(c, 'back') + '<span>Back</span></button>' +
      '<p class="bw-status" aria-live="polite"></p><span class="bw-live sr-only" aria-live="polite"></span>' +
      '<button type="button" class="btn btn-gold bw-next" data-a="next"><span>Next</span>' + ic(c, 'right') + '</button></footer>' +
      '<div class="bw-confirm" hidden role="alertdialog" aria-labelledby="bw-confirm-t"><p id="bw-confirm-t"></p><div><button type="button" class="btn btn-ghost" data-a="stay">Keep working</button><button type="button" class="btn btn-gold" data-a="discard">Close</button></div></div>' +
      '</div>' +
      '<input type="file" data-in="files" accept="image/*,.heic,.heif" multiple hidden>' +
      '<input type="file" data-in="folder" webkitdirectory directory multiple hidden>' +
      '<input type="file" data-in="recipe" accept="' + LE.files.accept('recipe') + '" hidden>' +
      '</dialog>');
    d.body.appendChild(dlg);
    UI = { dlg: dlg, body: dlg.querySelector('.bw-body') };
    dlg.querySelector('[data-in="files"]').onchange = function () { var fs = [].slice.call(this.files || []); this.value = ''; addFiles(fs); };
    dlg.querySelector('[data-in="folder"]').onchange = function () { var fs = [].slice.call(this.files || []); this.value = ''; addFiles(fs); };
    dlg.querySelector('[data-in="recipe"]').onchange = function () { var f = this.files && this.files[0]; this.value = ''; if (f) importRecipe(f); };
    dlg.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-a]');
      if (!a || !dlg.contains(a)) return;
      var k = a.getAttribute('data-a');
      if (k === 'close') requestClose();
      else if (k === 'stay') hideConfirm();
      else if (k === 'discard') close(true);
      else if (k === 'back') go(S.touchIdx >= 0 ? S.step : S.step - 1);
      else if (k === 'next') next();
    });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); onEsc(); });
    /* Esc is ours while the dialog is open (capture, before the studio's own keys): a touch-up goes back, else close. A
       slider's typed value keeps Esc for itself. The native cancel is a fallback (it is not always cancelable). */
    UI_KEY = function (e) {
      if (e.key !== 'Escape' || !UI || UI.dlg !== dlg || !dlg.open) return;
      if (e.target && e.target.classList && e.target.classList.contains('sx-val-in')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      onEsc();
    };
    window.addEventListener('keydown', UI_KEY, true);
    dlg.addEventListener('dragover', function (e) { if (S.step === 0 && e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); dlg.classList.add('is-drop'); } });
    dlg.addEventListener('dragleave', function (e) { if (e.target === dlg || !dlg.contains(e.relatedTarget)) dlg.classList.remove('is-drop'); });
    dlg.addEventListener('drop', function (e) {
      if (S.step !== 0) return;
      e.preventDefault(); dlg.classList.remove('is-drop');
      fromDrop(e.dataTransfer).then(addFiles);
    });
    dlg.addEventListener('close', function () { if (UI && UI.dlg === dlg && !UI.closing) close(true); });
    if (c && c.S) c.S.onBatchFiles = function (files) { if (!UI) open(c); addFiles(files); };
    dlg.showModal();
    liftToast(c, dlg);
    render();
    handed();
    setTimeout(function () { var b = dlg.querySelector('.bw-drop-btn'); if (b && dlg.open) b.focus({ preventScroll: true }); }, 40);
    return api;
  }
  function onEsc() {
    if (!S) return;
    if (S.confirm) { close(true); return; }
    if (S.touchIdx >= 0) { closeTouch(); return; }
    requestClose();
  }
  function requestClose() {
    if (!S) return;
    var work = S.job ? 'A batch is running. Close and stop it?' : (S.items.some(function (it) { return it.res && it.res.blob; }) && !S.exported) ? 'Close batch edit? Your edited photos have not been downloaded.' : '';
    if (!work) { close(true); return; }
    S.confirm = true;
    var box = UI.dlg.querySelector('.bw-confirm');
    box.querySelector('p').textContent = work + ' Press Esc again to close.';
    box.hidden = false;
    box.querySelector('[data-a="stay"]').focus();
  }
  function hideConfirm() { S.confirm = false; UI.dlg.querySelector('.bw-confirm').hidden = true; }
  function close(force) {
    if (!UI) return;
    if (!force) { requestClose(); return; }
    var dlg = UI.dlg, st = S;
    UI.closing = true;
    if (st && st.job) { st.job.cancelled = true; st.job.ac.abort(); }
    if (trial) { trial.cancelled = true; trial.ac.abort(); }
    fixEnd();
    if (BG.id && LE.bgRemove) LE.bgRemove.unload();
    if (st) st.items.forEach(function (it) { if (it.thumb) URL.revokeObjectURL(it.thumb); if (it.res && it.res.url) URL.revokeObjectURL(it.res.url); it.res = null; });
    if (cardIO) { cardIO.disconnect(); cardIO = null; }
    thumbQ = []; cardQ = [];
    if (UI_KEY) { window.removeEventListener('keydown', UI_KEY, true); UI_KEY = null; }
    if (dlg.open) dlg.close();
    dlg.remove();
    if (st && st.c && st.c.S && st.c.S.onBatchFiles) st.c.S.onBatchFiles = null;
    UI = null; S = null; prepCache = {};
    Object.keys(cardCache).forEach(function (k) { URL.revokeObjectURL(cardCache[k]); });
    cardCache = {};
    releaseEditSrc();
    if (srcSmall.cv) release(srcSmall.cv);
    srcSmall = { key: '', cv: null };
    if (touchSrc.cv) release(touchSrc.cv);
    touchSrc = { key: '', cv: null };
  }

  /* ---------- steps ---------- */
  function canGo(n) {
    if (n <= 0) return true;
    if (!selected().length) return false;
    if (n >= 3 && !S.items.some(function (it) { return it.sel && (it.res || it.state); }) && !S.job) return false;
    if (n >= 4 && (S.job || !doneItems().length)) return false;
    return true;
  }
  function go(n) {
    if (!S) return;
    if (S.touchIdx >= 0) { closeTouch(); return; }
    n = Math.max(0, Math.min(STEPS.length - 1, n));
    if (n > S.step && !canGo(n)) return;
    S.step = n;
    hideConfirm();
    render();
    UI.body.scrollTop = 0;
    var hd = UI.body.querySelector('h3');
    if (hd) { hd.setAttribute('tabindex', '-1'); try { hd.focus({ preventScroll: true }); } catch (e) { /* focus */ } }
  }
  function next() {
    if (S.step === 2) { apply(); go(3); return; }
    if (S.step === 3 && S.job) return;
    if (S.step === 4) { if (shares()) sharePhotos(); else if (exportItems().length === 1) exportOne(S.items.indexOf(exportItems()[0])); else exportZip(); return; }
    go(S.step + 1);
  }
  function render() {
    if (!UI || !S) return;
    var c = S.c;
    var ol = UI.dlg.querySelector('.bw-steps');
    ol.innerHTML = STEPS.map(function (s, i) {
      var st = i < S.step ? 'done' : i === S.step ? 'on' : '';
      return '<li class="bw-step' + (st ? ' is-' + st : '') + '"><button type="button" data-step="' + i + '"' + (i === S.step ? ' aria-current="step"' : '') + (i !== S.step && !canGo(i) ? ' disabled' : '') + '><span class="bw-n">' + (i < S.step ? ic(c, 'check') + '<i class="bw-no">' + (i + 1) + '</i>' : i + 1) + '</span><span class="bw-sl">' + s[1] + '</span></button></li>';
    }).join('');
    ol.querySelectorAll('[data-step]').forEach(function (b) { b.onclick = function () { var n = Number(b.getAttribute('data-step')); if (n === 3 && S.step < 3) { apply(); go(3); } else go(n); }; });
    UI.dlg.setAttribute('data-step', STEPS[S.step][0]);
    UI.body.innerHTML = '';
    if (cardIO) { cardIO.disconnect(); cardIO = null; }
    cardQ = [];
    [renderImport, renderChoose, renderEdit, renderReview, renderExport][S.step](c, UI.body);
    paintFoot();
    /* Content was replaced: focus never falls out of the dialog. */
    if (!UI.dlg.contains(d.activeElement)) try { UI.body.focus({ preventScroll: true }); } catch (e) { /* focus */ }
  }
  function paintFoot() {
    if (!UI) return;
    var back = UI.dlg.querySelector('.bw-back'), nx = UI.dlg.querySelector('.bw-next'), st = UI.dlg.querySelector('.bw-status');
    var n = selected().length;
    back.hidden = S.step === 0 && S.touchIdx < 0;
    back.querySelector('span').textContent = S.touchIdx >= 0 ? 'All photos' : 'Back';
    var label = ['Next: choose a look', 'Next: edit', 'Apply to ' + plural(n, 'photo') + (S.make.cut && needMb() ? ' (downloads ' + needMb() + ' MB once)' : ''), 'Next: export', shareLabel()][S.step];
    if (S.step === 0 && n) label = 'Next: choose a look';
    nx.querySelector('span').textContent = label;
    var want = S.step === 4 ? 'download' : 'right';
    if (nx.getAttribute('data-ic') !== want) { var svg = nx.querySelector('svg'); if (svg) svg.remove(); var ico = h('<i class="bw-ico">' + ic(S.c, want) + '</i>').firstChild; if (ico) { if (want === 'download') nx.insertBefore(ico, nx.firstChild); else nx.appendChild(ico); } nx.setAttribute('data-ic', want); }
    nx.disabled = (S.step < 3 && !n) || (S.step === 3 && (!!S.job || !doneItems().length)) || (S.step === 4 && (!!S.exporting || !exportItems().length));
    nx.hidden = S.touchIdx >= 0;
    var txt = '';
    if (S.step === 0) txt = S.items.length ? plural(n, 'photo') + ' selected of ' + S.items.length : '';
    else if (S.step < 3) txt = plural(n, 'photo') + ' · ' + sourceName();
    else if (S.step === 3) txt = S.job ? '' : plural(doneItems().length, 'photo') + ' ready';
    else txt = shares() ? '' : plural(exportItems().length, 'file') + ' to download';
    st.textContent = txt;
  }

  /* ---------- 1 Import ---------- */
  function renderImport(c, body) {
    var wrap = h('<section class="bw-import" aria-labelledby="bw-h-import"></section>');
    body.appendChild(wrap);
    var has = S.items.length > 0;
    var drop = h('<div class="bw-drop' + (has ? ' is-small' : '') + '">' +
      '<div class="bw-drop-art" aria-hidden="true">' + ic(c, 'batch') + '</div>' +
      '<div class="bw-drop-t"><h3 id="bw-h-import">' + (has ? 'Add more photos' : 'Choose the photos to edit') + '</h3><p>Pick files or a whole folder, or drop them here. JPG, PNG, WebP, HEIC and more. Folders inside folders are included.</p></div>' +
      '<div class="bw-drop-acts"><button type="button" class="btn btn-gold bw-drop-btn" data-pick="files">' + ic(c, 'image') + '<span>Choose photos</span></button>' +
      '<button type="button" class="btn btn-ghost" data-pick="folder">' + ic(c, 'file') + '<span>Choose a folder</span></button></div></div>');
    drop.querySelector('[data-pick="files"]').onclick = function () { UI.dlg.querySelector('[data-in="files"]').click(); };
    drop.querySelector('[data-pick="folder"]').onclick = pickFolder;
    wrap.appendChild(drop);
    var notes = [];
    if (S.skipped) notes.push(plural(S.skipped, 'file') + ' that ' + (S.skipped === 1 ? 'is' : 'are') + ' not a photo left out');
    if (S.capped) notes.push(S.capped + ' more not listed: up to ' + LIMITS.found + ' photos at a time');
    if (notes.length) wrap.appendChild(h('<p class="bw-note">' + esc(notes.join(' · ')) + '.</p>'));
    if (!has) return;

    var tools = h('<div class="bw-tools" role="group" aria-label="Filter photos">' +
      '<label class="bw-search">' + ic(c, 'search') + '<input type="search" placeholder="Filter by name or folder" aria-label="Filter by name or folder"></label>' +
      '<select class="bw-sel" data-f="type" aria-label="File type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>' +
      '<select class="bw-sel" data-f="size" aria-label="File size">' + SIZES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>' +
      '<select class="bw-sel" data-f="orient" aria-label="Orientation">' + ORIENTS.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + '</option>'; }).join('') + '</select>' +
      '</div>');
    var q = tools.querySelector('input');
    q.value = S.filter.q;
    q.oninput = function () { S.filter.q = q.value.trim().toLowerCase(); paintGrid(); };
    tools.querySelectorAll('select').forEach(function (s) {
      var k = s.getAttribute('data-f');
      s.value = S.filter[k];
      s.onchange = function () { S.filter[k] = s.value; paintGrid(); };
    });
    wrap.appendChild(tools);
    var bar = h('<div class="bw-selbar"><span class="bw-count" aria-live="polite"></span><span class="bw-selacts">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sel="all">Select all</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sel="none">Select none</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sel="invert">Invert</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-sel="clear">Remove all</button></span></div>');
    bar.querySelectorAll('[data-sel]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-sel');
        if (k === 'clear') { S.items.forEach(function (it) { if (it.thumb) URL.revokeObjectURL(it.thumb); }); S.items = []; S.ranKey = ''; render(); return; }
        S.items.forEach(function (it) { if (!shown(it)) return; it.sel = k === 'all' ? true : k === 'none' ? false : !it.sel; });
        paintGrid();
      };
    });
    wrap.appendChild(bar);
    var grid = h('<div class="bw-grid" role="group" aria-label="Photos found"></div>');
    wrap.appendChild(grid);
    UI.grid = grid;
    paintGrid();
  }
  function tileHtml(it) {
    var art = it.thumb ? '<img alt="" src="' + it.thumb + '">' : '<span class="bw-ph">' + (it.tstate === 3 ? esc(it.kind === 'heic' ? 'HEIC' : extOf(it.name).toUpperCase() || 'Photo') : '') + '</span>';
    var dir = it.path.indexOf('/') >= 0 ? it.path.slice(0, it.path.lastIndexOf('/')) : '';
    return '<span class="bw-art">' + art + '<i class="bw-tick" aria-hidden="true"></i></span><span class="bw-cap"><b>' + esc(it.name) + '</b><small>' + esc((dir ? dir + ' · ' : '') + fmtBytes(it.size) + (it.w ? ' · ' + it.w + '×' + it.h : '')) + '</small></span>';
  }
  function paintGrid() {
    if (!UI || !UI.grid || S.step !== 0) return;
    var grid = UI.grid;
    grid.innerHTML = '';
    var vis = [];
    S.items.forEach(function (it, i) {
      if (!shown(it)) return;
      vis.push(it);
      var b = h('<button type="button" class="bw-tile" role="checkbox" data-id="' + it.id + '" aria-checked="' + it.sel + '" title="' + esc(it.path) + '">' + tileHtml(it) + '</button>');
      b.onclick = function (e) {
        if (e.shiftKey && S.last >= 0) {
          var a = Math.min(S.last, i), z = Math.max(S.last, i), to = !it.sel;
          for (var j = a; j <= z; j++) if (shown(S.items[j])) S.items[j].sel = to;
          paintGrid();
        } else { it.sel = !it.sel; b.setAttribute('aria-checked', it.sel); paintCounts(); }
        S.last = i;
        S.ranKey = '';
      };
      grid.appendChild(b);
    });
    if (!vis.length) grid.appendChild(h('<p class="bw-empty">No photo matches these filters.</p>'));
    paintCounts();
    queueThumbs(vis.slice(0, 60));
  }
  function paintTile(it) {
    if (!UI) return;
    var b = UI.dlg.querySelector('.bw-tile[data-id="' + it.id + '"]');
    if (b) b.innerHTML = tileHtml(it);
    if (S.step === 3 && !it.res) paintReviewTile(it);   /* the photo itself until its edit is ready */
    if (S.filter.orient !== 'any' && S.step === 0) {
      if (b && !shown(it)) b.hidden = true;
    }
  }
  function paintCounts() {
    if (!UI) return;
    var n = S.items.filter(shown).length, sel = selected().length;
    var cnt = UI.dlg.querySelector('.bw-count');
    var unmeasured = S.filter.orient !== 'any' ? S.items.filter(function (it) { return !it.w && it.tstate !== 3; }).length : 0;
    if (cnt) cnt.textContent = 'Showing ' + n + ' of ' + S.items.length + ' · ' + sel + ' selected' + (unmeasured ? ' · measuring ' + unmeasured + '…' : '');
    paintFoot();
  }

  /* ---------- 2 Choose ---------- */
  var cardCache = {}, cardQ = [], cardBusy = false, cardIO = null, srcSmall = { key: '', cv: null }, samples = {};
  function firstSel() { return selected()[0] || null; }
  function sampleOf(kind) { if (!samples[kind]) samples[kind] = LE.fit(LE.sample(kind), 220); return samples[kind]; }
  /* The canvas the cards are drawn on: the first selected photo (small), or a sample. */
  function cardSource(kind) {
    var it = S.previewOn === 'photo' ? firstSel() : null;
    if (!it) return Promise.resolve({ key: 'sample-' + kind, cv: sampleOf(kind) });
    var key = 'p' + it.id;
    if (srcSmall.key === key) return Promise.resolve({ key: key, cv: srcSmall.cv });
    return LE.load(it.file).then(function (full) {
      var cv = fitTo(full, 220);
      release(full);
      if (srcSmall.cv) release(srcSmall.cv);
      srcSmall = { key: key, cv: cv };
      return srcSmall;
    }, function () { return { key: 'sample-' + kind, cv: sampleOf(kind) }; });
  }
  function catalogue(tab) {
    var out = [];
    var R2 = LE.recipes2;
    if (tab === 'recipes') {
      var mine = LE.userRecipes ? LE.userRecipes.all() : [];
      mine.forEach(function (wf) { out.push({ src: 'r:' + wf.metadata.id, name: wf.metadata.name, cat: 'mine', kind: wf.metadata.category === 'portrait' ? 'portrait' : 'scene', tags: (wf.metadata.tags || []).join(' ') }); });
      S.imported.forEach(function (wf, i) { out.push({ src: 'x:' + i, name: wf.metadata.name, cat: 'mine', kind: 'scene', tags: 'imported' }); });
      R.builtins.forEach(function (wf) { out.push({ src: 'r:' + wf.metadata.id, name: wf.metadata.name, cat: wf.metadata.category || 'other', kind: wf.metadata.category === 'portrait' ? 'portrait' : 'scene', tags: (wf.metadata.tags || []).join(' ') }); });
      (R2 ? R2.builtins : []).forEach(function (wf) {
        if (wf.expert && wf.expert.pack === 'looks') return;   /* the premium looks are under Filters */
        out.push({ src: 'r:' + wf.metadata.id, name: wf.metadata.name, cat: 'expert', kind: wf.metadata.category === 'portrait' ? 'portrait' : 'scene', tags: (wf.metadata.tags || []).join(' ') });
      });
    } else if (tab === 'filters') {
      Object.keys(LE.presets && LE.presets.filters || {}).forEach(function (n) { out.push({ src: 'f:' + n, name: FILTER_NAMES[n] || n, cat: 'basic', kind: n === 'portrait' ? 'portrait' : 'scene', tags: 'filter' }); });
      if (LE.looks && LE.looks.groups) LE.looks.groups().forEach(function (g) {
        LE.looks.list(g.id).forEach(function (l) { out.push({ src: 'r:' + LE.looks.recipeId(l.id), name: l.name, cat: g.id, kind: g.id === 'portrait' ? 'portrait' : 'scene', tags: (l.tags || []).join(' ') + ' ' + (l.summary || '') }); });
      });
    }
    var seen = {};
    return out.filter(function (x) { if (seen[x.src]) return false; seen[x.src] = 1; return x.src.slice(0, 2) !== 'r:' || !!R.find(x.src.slice(2)); });
  }
  function cats(tab, list) {
    var out = [['all', 'All']];
    if (tab === 'recipes') {
      if (list.some(function (x) { return x.cat === 'mine'; })) out.push(['mine', 'Yours']);
      if (list.some(function (x) { return x.cat === 'expert'; })) out.push(['expert', 'Expert']);
      (R.categories || []).forEach(function (ct) { if (list.some(function (x) { return x.cat === ct[0]; })) out.push(ct); });
    } else {
      out.push(['basic', 'Basic filters']);
      if (LE.looks && LE.looks.groups) LE.looks.groups().forEach(function (g) { out.push([g.id, g.name + ' looks']); });
    }
    return out;
  }
  function renderChoose(c, body) {
    var wrap = h('<section class="bw-choose" aria-labelledby="bw-h-choose"><div class="bw-lead"><h3 id="bw-h-choose">Choose a starting look</h3><p>Every card is a live example. Pick one, or start from no look and build your own in the next step.</p></div></section>');
    body.appendChild(wrap);
    var jobs = h('<div class="bw-quick" role="group" aria-label="Quick jobs"><p class="bw-sub-h">Quick jobs</p><div class="bw-quick-l">' +
      '<button type="button" class="bw-job" data-job="white">' + ic(c, 'image') + '<span><b>White background, square</b><small>For shops: the product centred on white</small></span></button>' +
      '<button type="button" class="bw-job" data-job="light">' + ic(c, 'wand') + '<span><b>Fix light on every photo</b><small>Each photo by its own light</small></span></button></div></div>');
    jobs.querySelectorAll('[data-job]').forEach(function (b) {
      b.onclick = function () {
        S.source = 'none'; S.strength = null; S.adjust = {}; S.ranKey = '';
        S.make = Object.assign({}, MAKE, b.getAttribute('data-job') === 'white' ? { cut: true, shape: '1:1' } : { auto: true });
        if (S.make.cut && S.out.format === 'keep') S.out.format = 'jpeg';   /* what shops take; Export still offers the others */
        go(2);
      };
    });
    wrap.appendChild(jobs);
    var top = h('<div class="bw-ctop"></div>');
    var tabs = h('<div class="bw-tabs" role="tablist" aria-label="Where the look comes from"></div>');
    [['recipes', 'Recipes'], ['filters', 'Filters'], ['design', 'From a design']].forEach(function (t) {
      var b = h('<button type="button" role="tab" class="bw-tab" aria-selected="' + (S.tab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + '</button>');
      b.onclick = function () { S.tab = t[0]; S.cat = 'all'; render(); };
      tabs.appendChild(b);
    });
    top.appendChild(tabs);
    if (S.tab !== 'design') {
      var on = h('<div class="bw-on" role="group" aria-label="Show examples on"><span>Examples on</span>' +
        '<button type="button" data-on="photo" aria-pressed="' + (S.previewOn === 'photo') + '">Your photo</button>' +
        '<button type="button" data-on="sample" aria-pressed="' + (S.previewOn === 'sample') + '">A sample</button></div>');
      on.querySelectorAll('button').forEach(function (b) { b.onclick = function () { S.previewOn = b.getAttribute('data-on'); render(); }; });
      top.appendChild(on);
    }
    wrap.appendChild(top);
    wrap.appendChild(strengthBar(c));
    if (S.tab === 'design') { renderDesigns(c, wrap); return; }

    var list = catalogue(S.tab);
    var tools = h('<div class="bw-tools"><label class="bw-search">' + ic(c, 'search') + '<input type="search" placeholder="Search ' + (S.tab === 'recipes' ? 'recipes' : 'filters and looks') + '" aria-label="Search"></label><div class="bw-chips" role="group" aria-label="Categories"></div></div>');
    var chips = tools.querySelector('.bw-chips');
    cats(S.tab, list).forEach(function (ct) {
      var b = h('<button type="button" class="bw-chip" aria-pressed="' + (S.cat === ct[0]) + '">' + esc(ct[1]) + '</button>');
      b.onclick = function () { S.cat = ct[0]; chips.querySelectorAll('.bw-chip').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); filter(); };
      chips.appendChild(b);
    });
    var q = tools.querySelector('input');
    q.value = S.q;
    q.oninput = function () { S.q = q.value.trim().toLowerCase(); filter(); };
    wrap.appendChild(tools);
    var grid = h('<div class="bw-cards" role="radiogroup" aria-label="Looks"></div>');
    wrap.appendChild(grid);
    var none = { src: 'none', name: 'No look', cat: '*', kind: 'scene', tags: 'original none' };
    [none].concat(list).forEach(function (x) {
      var b = h('<button type="button" role="radio" class="bw-card" data-src="' + esc(x.src) + '" aria-checked="' + (S.source === x.src) + '"><span class="bw-card-art"><span class="skel"></span></span><span class="bw-card-name">' + esc(x.name) + '</span></button>');
      b._x = x;
      b.onclick = function () { pick(x.src); grid.querySelectorAll('.bw-card').forEach(function (n) { n.setAttribute('aria-checked', n === b); }); };
      grid.appendChild(b);
    });
    function filter() {
      var any = false;
      grid.querySelectorAll('.bw-card').forEach(function (b) {
        var x = b._x;
        var ok = (x.cat === '*' || S.cat === 'all' || x.cat === S.cat) && (!S.q || (x.name + ' ' + x.tags).toLowerCase().indexOf(S.q) >= 0);
        b.hidden = !ok;
        if (ok) any = true;
      });
      empty.hidden = any;
    }
    var empty = h('<p class="bw-empty" hidden>Nothing matches. Try another word.</p>');
    wrap.appendChild(empty);
    filter();
    var foot = h('<div class="bw-cfoot"><button type="button" class="btn btn-ghost btn-sm">' + ic(c, 'file') + '<span>Import a recipe file…</span></button><span class="bw-note">Recipes are plain lists of edits (.jerecipe) and can never run code.</span></div>');
    foot.querySelector('button').onclick = function () { UI.dlg.querySelector('[data-in="recipe"]').click(); };
    wrap.appendChild(foot);
    lazyCards(grid);
  }
  function strengthBar(c) {
    var box = h('<div class="bw-picked" aria-live="polite"></div>');
    box.appendChild(h('<p><span>Look</span><b>' + esc(sourceName()) + '</b></p>'));
    if (S.source !== 'none') {
      box.appendChild(c.ui.slider({ label: 'Strength', min: 0, max: 100, value: curStrength(), reset: curStrength(), fmt: function (v) { return Math.round(v) + '%'; }, onInput: function (v) { S.strength = v; S.ranKey = ''; if (S.step === 2) paintEdit(); } }));
    }
    return box;
  }
  function pick(src) {
    S.source = src; S.strength = null; S.ranKey = '';
    var old = UI.body.querySelector('.bw-picked');
    if (old) old.parentNode.replaceChild(strengthBar(S.c), old);
    paintFoot();
  }
  function lazyCards(grid) {
    var nodes = [].slice.call(grid.querySelectorAll('.bw-card'));
    if (!window.IntersectionObserver) { nodes.forEach(enqueueCard); return; }
    cardIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { cardIO.unobserve(e.target); enqueueCard(e.target); } });
    }, { root: UI.body, rootMargin: '200px' });
    nodes.forEach(function (n) { cardIO.observe(n); });
  }
  function enqueueCard(n) { cardQ.push(n); pumpCards(); }
  function pumpCards() {
    if (cardBusy || !cardQ.length || !S) return;
    var n = cardQ.shift();
    if (!n.isConnected) { pumpCards(); return; }
    cardBusy = true;
    var x = n._x, mine = S;
    cardSource(x.kind).then(function (src) {
      var key = src.key + '|' + x.src;
      if (cardCache[key]) return cardCache[key];
      return prep(S.c, x.src, null).then(function (pr) { return pipe(src.cv, pr, []); }).then(function (cv) {
        return toBlob(cv, 'image/jpeg', 0.82).then(function (b) { release(cv); var u = URL.createObjectURL(b); if (mine === S) cardCache[key] = u; return u; });
      });
    }).then(function (url) {
      if (mine !== S) return;
      var art = n.querySelector('.bw-card-art');
      art.innerHTML = '<img alt="" src="' + url + '">';
      n.classList.add('is-ready');
    }, function () { var art = n.querySelector('.bw-card-art'); if (art) art.innerHTML = '<span class="bw-ph">Not available</span>'; n.classList.add('is-ready'); })
      .then(function () { cardBusy = false; return tick(); }).then(pumpCards);
  }
  function importRecipe(f) {
    f.text().then(function (t) {
      var v = R.validate(t);
      if (!v.ok) throw new Error(v.errors[0] || 'That is not a recipe.');
      S.imported.push(v.workflow);
      S.tab = 'recipes'; S.cat = 'mine';
      S.source = 'x:' + (S.imported.length - 1); S.strength = null;
      render();
    }).catch(function (err) { toast((err && err.message) || 'That file could not be read as a recipe.'); });
  }
  function toast(t) { if (S && S.c && S.c.toast) S.c.toast(t); else say(t); }

  /* From a design: the photos with a look in this design, then in the designs saved on this device. */
  function renderDesigns(c, wrap) {
    var box = h('<div class="bw-designs"><p class="bw-note">Copy the edit of a photo in one of your designs: its adjustments, filter, recipe and effects become the workflow.</p><div class="bw-dlist" role="radiogroup" aria-label="Looks from designs"></div><div class="bw-saved"></div></div>');
    wrap.appendChild(box);
    var dl = box.querySelector('.bw-dlist');
    function addLook(lk) {
      var i = S.designs.length;
      var have = S.designs.filter(function (x) { return x.sig === lk.sig; })[0];
      if (have) i = S.designs.indexOf(have); else S.designs.push(lk);
      return 'd:' + i;
    }
    function row(lk) {
      var src = addLook(lk);
      var b = h('<button type="button" role="radio" class="bw-drow" aria-checked="' + (S.source === src) + '">' + (lk.thumb ? '<img alt="" src="' + esc(lk.thumb) + '">' : '<span class="bw-ph">' + ic(c, 'image') + '</span>') + '<span><b>' + esc(lk.name) + '</b><small>' + esc(lk.label) + '</small></span></button>');
      b.onclick = function () { pick(src); dl.querySelectorAll('.bw-drow').forEach(function (n) { n.setAttribute('aria-checked', n === b); }); };
      dl.appendChild(b);
    }
    function looksOf(doc, name, thumb) {
      var out = [];
      (doc.pages || [{ layers: doc.layers || [] }]).forEach(function (pg) {
        (pg.layers || []).forEach(function (l) {
          if (!layerHasLook(l)) return;
          var a = clone(l.adjust || {}); delete a.recipe;
          out.push({ name: name + (l.name ? ' · ' + l.name : ''), label: lookLabel(l), adjust: a, filter: l.filter ? clone(l.filter) : null, fx: clone(l.fx || []), thumb: thumb || '', sig: JSON.stringify([a, l.filter || null, l.fx || []]) });
        });
      });
      return out;
    }
    var cur = c && c.scene && c.S && c.S.project ? looksOf({ layers: c.scene.layers() }, 'This design', '') : [];
    if (cur.length) { dl.appendChild(h('<p class="bw-sub-h">Open now</p>')); cur.forEach(row); }
    var saved = box.querySelector('.bw-saved');
    if (!LE.project || !LE.project.list) return;
    saved.innerHTML = '<p class="bw-sub-h">Saved on this device</p><div class="bw-dcards"><span class="skel skel-cards"></span></div>';
    LE.project.list().then(function (rows) {
      var host = saved.querySelector('.bw-dcards');
      host.innerHTML = '';
      rows = (rows || []).filter(function (r) { return !(c.S.project && r.id === c.S.project.id); }).slice(0, 40);
      if (!rows.length) { host.appendChild(h('<p class="bw-note">No other designs saved on this device yet.</p>')); if (!cur.length) dl.appendChild(h('<p class="bw-note">No photo with an edit in the open design.</p>')); return; }
      rows.forEach(function (r) {
        var b = h('<button type="button" class="bw-dcard">' + (r.thumb ? '<img alt="" src="' + esc(r.thumb) + '">' : '<span class="bw-ph"></span>') + '<span>' + esc(r.name || 'Untitled') + '</span></button>');
        b.onclick = function () {
          b.disabled = true;
          LE.project.open(r.id).then(function (doc) {
            var found = looksOf(doc, r.name || 'Untitled', r.thumb);
            b.disabled = false;
            if (!found.length) { toast('No photo in “' + (r.name || 'Untitled') + '” has an edit to copy.'); return; }
            found.forEach(row);
            pick('d:' + S.designs.indexOf(S.designs.filter(function (x) { return x.sig === found[0].sig; })[0]));
            dl.querySelectorAll('.bw-drow').forEach(function (n, i, all) { n.setAttribute('aria-checked', i === all.length - found.length); });
          }).catch(function (err) { b.disabled = false; toast((err && err.message) || 'That design could not be opened.'); });
        };
        host.appendChild(b);
      });
    }).catch(function () { saved.innerHTML = ''; });
  }

  /* ---------- 3 Edit: the workflow, made on one photo ---------- */
  var editSrc = { key: '', cv: null }, editToken = 0;
  function releaseEditSrc() { if (editSrc.cv) release(editSrc.cv); editSrc = { key: '', cv: null }; }
  function editMax() { var m = LE.perf && LE.perf.previewMax ? LE.perf.previewMax() : 1600; return Math.min(1400, m); }
  function editItem() {
    var sel = selected();
    if (!sel.length) return null;
    var it = S.items[S.editIdx];
    if (!it || !it.sel) { it = sel[0]; S.editIdx = S.items.indexOf(it); }
    return it;
  }
  function loadSmall(it, max, cache) {
    var key = it.id + '|' + max;
    if (cache && cache.key === key) return Promise.resolve(cache.cv);
    return LE.load(it.file).then(function (full) {
      var cv = full.width > max || full.height > max ? fitTo(full, max) : full;
      if (cv !== full) release(full);
      if (cache) { if (cache.cv && cache.cv !== cv) release(cache.cv); cache.key = key; cache.cv = cv; }
      return cv;
    });
  }
  function adjustUi(c, host, get, set) {
    ADJ.forEach(function (g) {
      var sec = h('<details class="bw-fold"' + (g[0] === 'light' || g[2].some(function (r) { return get()[r[0]]; }) ? ' open' : '') + '><summary>' + esc(g[1]) + '</summary><div class="bw-fold-b"></div></details>');
      var b = sec.querySelector('.bw-fold-b');
      g[2].forEach(function (r) {
        b.appendChild(c.ui.slider({ label: r[1], min: r[2], max: r[3], step: r[4], mul: r[5], value: get()[r[0]] || 0, reset: 0, onInput: function (v) { var a = Object.assign({}, get()); a[r[0]] = v; set(a); } }));
      });
      host.appendChild(sec);
    });
  }
  function renderEdit(c, body) {
    var it = editItem();
    var wrap = h('<section class="bw-edit" aria-labelledby="bw-h-edit">' +
      '<div class="bw-stage"><div class="bw-view"><canvas class="bw-canvas" aria-label="Preview of the workflow on this photo"></canvas><span class="bw-busy" hidden>Updating…</span></div>' +
      '<div class="bw-try" hidden></div><div class="bw-stage-row"><button type="button" class="btn btn-ghost btn-sm bw-hold" aria-pressed="false">' + ic(c, 'eye') + '<span>Hold to see the original</span></button><span class="bw-ename"></span></div>' +
      '<div class="bw-strip" role="radiogroup" aria-label="Photo to edit on"></div></div>' +
      '<div class="bw-side"><div class="bw-lead"><h3 id="bw-h-edit">Build the edit on one photo</h3><p>Tune it on any selected photo. The same steps are applied to all of them next.</p></div>' +
      '<div class="bw-make"></div><div class="bw-base"></div><div class="bw-adj"></div>' +
      '<div class="bw-flow"><p class="bw-sub-h">Workflow</p><ol class="bw-flow-l"></ol></div>' +
      '<button type="button" class="btn btn-ghost btn-sm bw-reset">' + ic(c, 'reset') + '<span>Reset edits</span></button></div></section>');
    body.appendChild(wrap);
    makeUi(c, wrap.querySelector('.bw-make'));
    wrap.querySelector('.bw-base').appendChild(strengthBar(c));
    var chg = h('<button type="button" class="btn btn-ghost btn-sm bw-change">Change look</button>');
    chg.onclick = function () { go(1); };
    wrap.querySelector('.bw-picked').appendChild(chg);
    adjustUi(c, wrap.querySelector('.bw-adj'), function () { return S.adjust; }, function (a) { S.adjust = cleanAdjust(a); S.ranKey = ''; paintEdit(); });
    wrap.querySelector('.bw-reset').onclick = function () { S.adjust = {}; S.make = Object.assign({}, MAKE); S.ranKey = ''; render(); };
    var hold = wrap.querySelector('.bw-hold');
    var down = function (e) { if (e) e.preventDefault(); hold.setAttribute('aria-pressed', 'true'); paintEdit(true); };
    var up = function () { if (hold.getAttribute('aria-pressed') !== 'true') return; hold.setAttribute('aria-pressed', 'false'); paintEdit(); };
    hold.addEventListener('pointerdown', down);
    hold.addEventListener('pointerup', up); hold.addEventListener('pointerleave', up); hold.addEventListener('pointercancel', up);
    hold.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); });
    hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') up(); });
    var strip = wrap.querySelector('.bw-strip');
    selected().slice(0, 60).forEach(function (s) {
      var b = h('<button type="button" role="radio" class="bw-thumb" aria-checked="' + (s === it) + '" aria-label="Edit on ' + esc(s.name) + '">' + (s.thumb ? '<img alt="" src="' + s.thumb + '">' : '<span class="bw-ph">' + esc(s.kind.toUpperCase()) + '</span>') + '</button>');
      b.onclick = function () { S.editIdx = S.items.indexOf(s); strip.querySelectorAll('.bw-thumb').forEach(function (n) { n.setAttribute('aria-checked', n === b); }); paintEdit(); };
      strip.appendChild(b);
    });
    paintEdit();
  }
  /* The switches. Options open directly under the one that needs them. */
  function makeUi(c, host) {
    var m = S.make;
    host.innerHTML = '<section class="bw-do" aria-labelledby="bw-do-h"><h4 id="bw-do-h">Do this to every photo</h4></section>';
    var box = host.firstChild;
    function set(k, v) { S.make[k] = v; S.ranKey = ''; }
    function sw(k, name, line, on) {
      var l = h('<label class="bw-sw" data-make="' + k + '"><span><b>' + name + '</b><small>' + line + '</small></span><input type="checkbox" role="switch"' + (on ? ' checked' : '') + '><i aria-hidden="true"></i></label>');
      l.querySelector('input').onchange = function () {
        if (k === 'shape') set('shape', this.checked ? '1:1' : 'original'); else set(k, this.checked);
        makeUi(c, host); paintEdit();
        var again = host.querySelector('[data-make="' + k + '"] input'); if (again) again.focus({ preventScroll: true });
      };
      box.appendChild(l);
    }
    function pick(k, label, list) {
      var row = h('<div class="bw-pick" role="group" aria-label="' + label + '"><span>' + label + '</span><div></div></div>');
      list.forEach(function (o) {
        var b = h('<button type="button" class="bw-chip" data-v="' + o[0] + '" aria-pressed="' + (m[k] === o[0]) + '">' + o[1] + '</button>');
        b.onclick = function () { set(k, o[0]); makeUi(c, host); paintEdit(); };
        row.lastChild.appendChild(b);
      });
      box.appendChild(row);
      return row;
    }
    sw('cut', 'Remove background', 'Best with one clear subject', m.cut);
    if (m.cut) {
      var on = pick('on', 'Put it on', [['clear', 'See-through'], ['white', 'White'], ['color', 'Colour']]);
      if (m.on === 'color') {
        var col = h('<label class="bw-color"><input type="color" value="' + m.color.toLowerCase() + '"><span>Choose the colour</span></label>');
        col.firstChild.oninput = function () { set('color', this.value.toUpperCase()); paintEdit(); };
        on.appendChild(col);
      }
      if (m.on === 'clear') box.appendChild(h('<p class="bw-note">See-through pictures are saved as PNG. A JPG cannot be see-through.</p>'));
    }
    sw('auto', 'Auto light and colour', 'Fixes each photo by its own light', m.auto);
    sw('shape', 'Same shape', 'Every picture the same shape', m.shape !== 'original');
    if (m.shape !== 'original') {
      pick('shape', 'Shape', SHAPES);
      if (m.cut) box.appendChild(c.ui.slider({ label: 'Space around it', min: 0, max: 40, value: m.space, reset: 15, fmt: function (v) { return Math.round(v) + '%'; }, onInput: function (v) { set('space', Math.round(v)); paintEdit(); } }));
      else pick('fit', 'How it fits', [['fit', 'Fit whole photo'], ['fill', 'Fill the shape']]);
    }
    if (m.cut && !BG.id) remover().then(function () { if (UI && S) { paintFoot(); if (S.step === 2) paintEdit(); } }, function () { toast('The background remover could not load. Check your connection.'); });
  }
  function flowList() {
    var out = [], mk = S.make;
    if (mk.cut) out.push('Remove background: ' + { clear: 'see-through', white: 'white', color: 'colour' }[mk.on]);
    if (mk.auto) out.push('Auto light and colour');
    if (mk.shape !== 'original') out.push(shapeOf(mk.shape)[1] + (mk.cut ? ', ' + mk.space + '% space' : mk.fit === 'fill' ? ', filled' : ', whole photo'));
    if (S.source !== 'none') out.push(sourceName() + (curStrength() !== 100 ? ' · ' + Math.round(curStrength()) + '%' : ''));
    ADJ.forEach(function (g) { g[2].forEach(function (r) { var v = S.adjust[r[0]]; if (v) out.push(r[1] + ' ' + (v > 0 && r[2] < 0 ? '+' : '') + Math.round(v / (r[5] || 1))); }); });
    return out;
  }
  var paintEditSoon = 0;
  function paintEdit(original) {
    if (!UI || S.step !== 2) return;
    var wrap = UI.body.querySelector('.bw-edit');
    if (!wrap) return;
    var fl = wrap.querySelector('.bw-flow-l');
    var steps = flowList();
    fl.innerHTML = steps.length ? steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') : '<li class="bw-none">No edits yet: photos are only resized or converted.</li>';
    paintFoot();
    clearTimeout(paintEditSoon);
    paintEditSoon = setTimeout(function () { drawEdit(original); }, original ? 0 : 60);
  }
  function drawEdit(original) {
    var it = editItem();
    var wrap = UI && UI.body.querySelector('.bw-edit');
    if (!it || !wrap) return;
    var token = ++editToken;
    var busy = wrap.querySelector('.bw-busy');
    busy.hidden = false;
    var pic = wrap.querySelector('.bw-canvas');
    if (LE.fb) LE.fb.work(pic, true);
    wrap.querySelector('.bw-ename').textContent = it.name;
    var tryIt = wrap.querySelector('.bw-try'), ask = S.make.cut && !it.mask && !it.noCut && !original && !trial;
    tryIt.hidden = !ask || !BG.id;
    if (!tryIt.hidden) {
      tryIt.innerHTML = '<button type="button" class="btn btn-sm">' + ic(S.c, 'image') + '<span>Preview on this photo' + (needMb() ? ' (downloads ' + needMb() + ' MB once)' : '') + '</span></button>';
      tryIt.firstChild.onclick = function () { tryCut(it); };
    }
    loadSmall(it, editMax(), editSrc).then(function (src) {
      if (original) return { cv: src, own: false };
      return prep(S.c, S.source, curStrength()).then(function (pr) {
        if (!made()) return pipe(src, pr, [S.adjust]);
        /* not cut out yet: the photo itself, in the shape */
        if (S.make.cut && !it.mask) return pipe(src, pr, (S.make.auto ? [autoFor(src)] : []).concat([S.adjust])).then(function (cv) { var o = compose(cv, null, it, editMax()); return o.cv; });
        return (S.make.cut ? maskCanvas(it.mask) : Promise.resolve(null)).then(function (mask) { return finish(src, mask, it, pr, [S.adjust], editMax()).then(function (o) { release(mask); return o.cv; }); });
      }).then(function (cv) { return { cv: cv, own: true }; });
    }).then(function (r) {
      if (token !== editToken || !UI) { if (r.own) release(r.cv); return; }
      var out = wrap.querySelector('.bw-canvas');
      out.width = r.cv.width; out.height = r.cv.height;
      if (!original && S.make.cut && !backOf() && it.mask) checks(out);
      out.getContext('2d').drawImage(r.cv, 0, 0);
      if (r.own) release(r.cv);
      busy.hidden = !trial;
      if (LE.fb && !trial) LE.fb.work(pic, false);
      out.setAttribute('data-ready', '1');
    }).catch(function (err) {
      if (token !== editToken) return;
      if (LE.fb) LE.fb.work(pic, false);
      busy.hidden = false;
      busy.textContent = (err && err.message) || 'This photo could not be read.';
    });
  }

  /* The cut-out of the photo in the preview, once, from a button that says what it downloads. */
  var trial = null;
  function tryCut(it) {
    if (trial || !S || S.job) return;
    var job = trial = { cancelled: false, ac: new AbortController(), trial: true }, mine = S;
    var busy = UI.body.querySelector('.bw-busy'), box = UI.body.querySelector('.bw-try');
    busy.hidden = false; busy.textContent = 'Removing the background…';
    box.hidden = false;
    box.innerHTML = '<button type="button" class="btn btn-sm"><span>Cancel</span></button>';
    box.firstChild.onclick = function () { job.cancelled = true; job.ac.abort(); };
    if (LE.fb) LE.fb.work(UI.body.querySelector('.bw-canvas'), true);
    job.paint = function () { if (busy.isConnected) busy.textContent = job.say || 'Removing the background…'; };
    LE.load(it.file).then(function (full) {
      if (job.cancelled) { release(full); throw stopped(); }
      return maskFor(it, full, job).then(function (m) { release(full); release(m); if (!m) toast('No clear subject found in this photo. Its background stays.'); }, function (e) { release(full); throw e; });
    }).catch(function (e) { if (!e || e.name !== 'AbortError') toast(cutWords(e)); }).then(function () {
      trial = null;
      if (mine === S && UI && S.step === 2) { busy.textContent = 'Updating…'; paintEdit(); paintFoot(); }
    });
  }
  function cutWords(e) {
    var c = e && e.code;
    return c === 'offline' || c === 'download' ? 'The background remover could not be downloaded. Check your connection and try again.' : c === 'quota' ? 'There is not enough free space on this device for the background remover.'
      : c === 'unsupported' ? 'This browser cannot remove backgrounds. A current Chrome, Edge, Safari or Firefox can.' : c === 'memory' ? 'This device ran out of memory. Close other tabs and try again.' : (e && e.message) || 'The background could not be removed.';
  }

  /* ---------- 4 Review: apply to all, touch up one ---------- */
  function doneItems() { return S.items.filter(function (it) { return it.sel && it.res && it.res.blob; }); }
  function exportItems() { return S.items.filter(function (it) { return it.sel && !it.skip && it.res && it.res.blob; }); }
  function outFormat(it) {
    var f = S.out.format;
    if (S.make.cut && S.make.on === 'clear' && it.mask) return f === 'webp' || (f === 'keep' && it.kind === 'webp') ? 'webp' : 'png';
    if (f !== 'keep') return f;
    return it.kind === 'png' ? 'png' : it.kind === 'webp' ? 'webp' : it.kind === 'jpeg' || it.kind === 'heic' ? 'jpeg' : 'png';
  }
  /* One photo at full size → { blob, url (thumbnail), w, h }. Only one or two full canvases exist at a time. */
  function renderFull(it, prp, job) {
    var max = S.out.max || ceiling(), info = {};
    job = job || { cancelled: false, ac: new AbortController() };
    return LE.load(it.file).then(function (full) {
      if (made()) {
        /* the smaller of what the photo has and what this device handles; the shape may ask for less */
        var small = full.width > ceiling() || full.height > ceiling() ? fitTo(full, ceiling()) : full;
        if (small !== full) release(full);
        if (job.cancelled) { release(small); throw stopped(); }
        stage(job, 0.15, S.make.cut && !it.mask ? 'Removing the background' : '');
        return (S.make.cut ? maskFor(it, small, job) : Promise.resolve(null)).then(function (mask) {
          if (job.cancelled) { release(mask); throw stopped(); }
          stage(job, 0.7, 'Finishing');
          return finish(small, mask, it, prp, [S.adjust, it.touch], max).then(function (o) {
            release(small); release(mask);
            info = { doubt: o.doubt, kept: S.make.cut && !mask, clear: S.make.cut && S.make.on === 'clear' && !!mask };
            if (S.make.shape !== 'original' || o.cv.width <= max && o.cv.height <= max) return o.cv;
            var t = fitTo(o.cv, max); release(o.cv); return t;
          }, function (e) { release(mask); throw e; });
        }).catch(function (e) { release(small); throw e; });
      }
      var src = full.width > max || full.height > max ? fitTo(full, max) : full;
      if (src !== full) release(full);
      return pipe(src, prp, [S.adjust, it.touch]).then(function (cv) { release(src); return cv; });
    }).then(function (cv) {
      var fmt = outFormat(it), key = keyOf(it);
      var w = cv.width, hh = cv.height;
      return LE.exportImage(cv, { format: fmt, quality: S.out.quality }).then(function (blob) {
        var th = fitTo(cv, 320);
        release(cv);
        return toBlob(th, info.clear ? 'image/png' : 'image/jpeg', 0.8).then(function (tb) { release(th); return Object.assign(info, { blob: blob, url: URL.createObjectURL(tb), w: w, h: hh, fmt: fmt, key: key }); });
      });
    });
  }
  function stage(job, part, say) { job.part = part; job.say = say; paintProgress(); }
  function setRes(it, res) {
    if (it.res && it.res.url) URL.revokeObjectURL(it.res.url);
    it.res = res;
  }
  /* Apply the workflow to every selected photo that is not ready for it yet. */
  function apply(only) {
    if (!S || S.job) return Promise.resolve(null);
    var list = only || selected().filter(function (it) { return !(it.res && it.res.key === keyOf(it)); });
    if (list.length > LIMITS.run) { S.notes = ['Up to ' + LIMITS.run + ' photos are edited in one go; the first ' + LIMITS.run + ' are done now. Apply again for the rest.']; list = list.slice(0, LIMITS.run); } else S.notes = [];
    var job = { cancelled: false, ac: new AbortController(), total: list.length, done: 0, failed: 0, current: '', make: made(), part: 0, say: '' };
    S.job = job;
    S.exported = false;
    list.forEach(function (it) { it.state = 'wait'; });
    if (S.step === 3) render();
    var mine = S;
    var gate = window.LE && LE.support && LE.support.gate ? function (run) { return LE.support.gate('studio.recipes', { title: 'Batch edit', run: run }); } : function (run) { return run(); };
    awake(job);
    var p = gate(function () {
      return modelFirst(list, job).then(function () { return prep(S.c, S.source, curStrength()); }).then(function (prp) {
        if (prp.notes && prp.notes.length) S.notes = S.notes.concat(prp.notes);
        var i = 0, bytes = 0;
        S.items.forEach(function (x) { if (x.res && x.res.blob && list.indexOf(x) < 0) bytes += x.res.blob.size; });
        function worker() {
          if (job.cancelled || mine !== S || i >= list.length) return Promise.resolve();
          if (bytes > LIMITS.total) { S.notes.push('Stopped to keep this device responsive: download these, then apply again for the rest.'); job.cancelled = true; return Promise.resolve(); }
          var it = list[i++];
          it.state = 'work'; job.current = it.name; job.part = 0; job.say = '';
          paintReviewTile(it); paintProgress();
          return renderFull(it, prp, job).then(function (res) {
            if (mine !== S) { URL.revokeObjectURL(res.url); return; }
            if (it.res && it.res.blob) bytes -= it.res.blob.size;
            bytes += res.blob.size;
            setRes(it, res); it.state = 'done';
          }, function (e) {
            if (e && e.name === 'AbortError') { it.state = 'wait'; job.done--; return; }   /* stopped: not a photo that failed */
            it.state = 'fail'; it.why = S.make.cut && e && e.code ? cutWords(e) : ''; job.failed++;
            /* what fails for one photo fails for all: say it once */
            if (e && /^(offline|download|quota|unsupported)$/.test(e.code || '')) { job.cancelled = true; S.notes.push(cutWords(e)); }
          }).then(function () {
            job.done++;
            paintReviewTile(it); paintProgress();
            return tick();
          }).then(worker);
        }
        var ws = [];
        for (var k = 0; k < Math.min(S.make.cut ? 1 : pool(), list.length); k++) ws.push(worker());
        return Promise.all(ws);
      });
    });
    return Promise.resolve(p).catch(function (err) { if (!err || err.name !== 'AbortError') toast(err && err.code ? cutWords(err) : (err && err.message) || 'The batch could not start.'); }).then(function () {
      if (job.lock) { try { job.lock.release(); } catch (e) { /* gone with the page */ } }
      job.over = true;
      if (job.used && LE.bgRemove) LE.bgRemove.unload();   /* the model leaves memory with the run */
      if (mine !== S) return null;
      list.forEach(function (it) { if (it.state === 'wait' || it.state === 'work') it.state = it.res ? 'done' : ''; });
      S.job = null;
      S.ranKey = workKey();
      if (job.done - job.failed > 0 && LE.support && LE.support.reportSuccess) LE.support.reportSuccess('studio.recipes');
      if (UI && S.step === 3 && S.touchIdx < 0) render(); else paintFoot();
      say(plural(job.done - job.failed, 'photo') + ' ready' + (job.failed ? ', ' + job.failed + ' could not be read' : '') + (job.cancelled ? ', stopped' : '') + '.');
      return job;
    });
  }
  /* The model comes down before the first photo, with its own progress, so a photo never waits half done. */
  function modelFirst(list, job) {
    if (!S.make.cut || !list.some(function (it) { return !it.mask && !it.noCut; })) return Promise.resolve();
    job.used = true;
    return remover().then(function (bg) {
      return Promise.resolve(bg.support(BG.id)).then(function (r) {
        if (r && r.status === 'unsupported') { var e = new Error('unsupported'); e.code = 'unsupported'; throw e; }
        if (job.cancelled) throw stopped();
        return bg.isCached(BG.id);
      }).then(function (have) {
        if (have) return null;
        job.fetching = true;
        return bg.prefetch(BG.id, function (p) { if (p.total) { job.got = (p.loaded || 0) / p.total; job.say = 'Downloading ' + Math.max(1, Math.round(p.total / 1e6)) + ' MB, once only · ' + Math.min(99, Math.round(job.got * 100)) + '%'; paintProgress(); } }, job.ac.signal)
          .then(function () { job.fetching = false; job.say = ''; BG.need = 0; });
      });
    });
  }
  /* A phone that goes to sleep stops the run. */
  function awake(job) {
    try { if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (l) { if (job.over) l.release(); else job.lock = l; }, function () { /* the line on the page says to keep it open */ }); } catch (e) { /* not here */ }
  }
  function cancel() { if (S && S.job) { S.job.cancelled = true; S.job.ac.abort(); paintProgress(); } }
  function paintProgress() {
    if (trial) { if (trial.paint) trial.paint(); return; }
    if (!UI || !S || S.step !== 3) return;
    var pr = UI.body.querySelector('.bw-prog');
    if (!pr) return;
    var j = S.job;
    pr.hidden = !j;
    if (!j) return;
    pr.querySelector('i').style.setProperty('--p', String(j.fetching ? j.got || 0 : j.total ? (j.done + (j.make ? j.part : 0)) / j.total : 0));   /* moved by transform (studio-batch.css) */
    pr.querySelector('.bw-prog-t').textContent = j.cancelled ? 'Stopping after this photo…' : j.fetching ? j.say : j.make ? 'Photo ' + Math.min(j.done + 1, j.total) + ' of ' + j.total + (j.say ? ' · ' + j.say : '') : 'Editing ' + Math.min(j.done + 1, j.total) + ' of ' + j.total + (j.current ? ' · ' + j.current : '');
  }
  function renderReview(c, body) {
    if (S.touchIdx >= 0) { renderTouch(c, body); return; }
    var sel = selected();
    var ready = doneItems().length;
    var wrap = h('<section class="bw-review" aria-labelledby="bw-h-review"><div class="bw-lead"><h3 id="bw-h-review">' + (S.job ? 'Applying to all photos' : 'Review your photos') + '</h3><p>' +
      (S.job ? (S.make.cut ? 'Keep this page open. ' : '') + 'One photo at a time on this device. You can cancel at any point; finished photos are kept.' : 'Open any photo for a last touch-up of its own, or leave it out of the download.') + '</p></div>' +
      '<div class="bw-prog" hidden><div class="bw-bar"><i></i></div><div class="bw-prog-row"><span class="bw-prog-t" aria-live="polite"></span><button type="button" class="btn btn-ghost btn-sm" data-r="cancel">Cancel</button></div></div>' +
      '<div class="bw-rsum"></div><div class="bw-grid bw-rgrid" role="list" aria-label="Edited photos"></div></section>');
    body.appendChild(wrap);
    wrap.querySelector('[data-r="cancel"]').onclick = cancel;
    var sum = wrap.querySelector('.bw-rsum');
    if (!S.job) {
      var failed = sel.filter(function (it) { return it.state === 'fail'; }).length;
      var waiting = sel.filter(function (it) { return !(it.res && it.res.blob) && it.state !== 'fail'; }).length;
      var stale = S.ranKey && S.ranKey !== workKey();
      var look = sel.filter(function (it) { return it.res && (it.res.doubt || it.res.kept) && !it.skip; }).length;
      var t = '<p>' + (look ? '<b class="bw-look">' + look + ' to check</b> · ' : '') + '<b>' + plural(ready, 'photo') + ' ready</b>' + (failed ? ' · ' + failed + ' could not be read' : '') + (waiting ? ' · ' + waiting + ' not edited yet' : '') + '</p>';
      sum.innerHTML = t;
      if (waiting || stale) {
        var again = h('<button type="button" class="btn btn-ghost btn-sm">' + ic(c, 'batch') + '<span>' + (stale ? 'Apply the changed edit to all' : 'Apply to the rest') + '</span></button>');
        again.onclick = function () { apply(); };
        sum.appendChild(again);
      }
    }
    if (S.notes.length) wrap.insertBefore(h('<p class="bw-note">' + esc(S.notes.join(' ')) + '</p>'), sum);
    var grid = wrap.querySelector('.bw-rgrid');
    sel.forEach(function (it) {
      var b = h('<div role="listitem" class="bw-rtile" data-id="' + it.id + '"></div>');
      grid.appendChild(b);
      paintReviewTile(it, b);
    });
    queueThumbs(sel.filter(function (it) { return !it.res; }).slice(0, 60));   /* opened here without the photo grid first (the remover page) */
    paintProgress();
  }
  function paintReviewTile(it, node) {
    if (!UI || S.step !== 3 || S.touchIdx >= 0) return;
    var b = node || UI.body.querySelector('.bw-rtile[data-id="' + it.id + '"]');
    if (!b) return;
    var c = S.c;
    var st = it.state === 'work' ? 'Editing…' : it.state === 'wait' ? 'Waiting' : it.state === 'fail' ? 'Could not read' : it.skip ? 'Left out' : it.res && it.res.kept ? 'Background kept' : it.res && it.res.doubt ? 'Check this one' : hasAdjust(it.touch) || it.fixed ? 'Touched up' : '';
    var fix = !!it.res && S.make.cut, why = it.res && it.res.kept ? 'No clear subject found.' : it.res && it.res.doubt || (it.state === 'fail' && it.why) || '';
    var img = it.res && it.res.url ? '<img alt="" src="' + it.res.url + '">' : it.thumb ? '<img alt="" class="is-before" src="' + it.thumb + '">' : '<span class="bw-ph">' + esc(it.kind.toUpperCase()) + '</span>';
    b.className = 'bw-rtile' + (it.skip ? ' is-skip' : '') + (it.res && it.res.clear ? ' is-clear' : '') + (made() ? ' is-made' : '') + (why && !it.skip ? ' is-check' : '') + (it.state ? ' is-' + it.state : '');
    if (it.state === 'work') setTimeout(function () { var a = it.state === 'work' && b.isConnected && b.querySelector('.bw-rart'); if (a && LE.fb) LE.fb.work(a, true); }, 120);   /* the wave (docs/FEEDBACK.md) */
    b.innerHTML = '<button type="button" class="bw-rart" ' + (it.res ? '' : 'disabled ') + 'aria-label="Touch up ' + esc(it.name) + '">' + img + (st ? '<em>' + esc(st) + '</em>' : '') + '</button>' +
      '<span class="bw-cap"><b>' + esc(it.name) + '</b>' + (why ? '<small class="bw-why">' + esc(why) + '</small>' : '') + '</span>' +
      '<span class="bw-racts"><button type="button" class="btn btn-ghost btn-sm" data-t="touch"' + (it.res ? '' : ' disabled') + '>' + ic(c, fix ? 'brush' : 'adjust') + '<span>' + (fix ? 'Fix cut-out' : 'Touch up') + '</span></button>' +
      '<label class="bw-keep"><input type="checkbox"' + (it.skip ? '' : ' checked') + (it.res ? '' : ' disabled') + '><span>Include</span></label></span>';
    var openIt = function () { openTouch(S.items.indexOf(it)); };
    b.querySelector('.bw-rart').onclick = openIt;
    b.querySelector('[data-t="touch"]').onclick = openIt;
    b.querySelector('input').onchange = function () { it.skip = !this.checked; paintReviewTile(it); paintFoot(); };
  }
  /* Touch-up: this photo only, on top of the batch edit. */
  var touchSrc = { key: '', cv: null }, touchToken = 0, touchBefore = null;
  function touchKey(it) { return JSON.stringify(it.touch || {}) + (it.fixed || ''); }
  /* Fix cut-out: a brush on the photo's mask. The place on the page stays still while painting and is worked out again
     when the photo is made. FIX: { it, mode, size, mask, photo (the finished look, not cut), place, w, h, undo [canvas], saving } */
  var FIX = null;
  function fixEnd() {
    var x = FIX, p = x && x.saving || Promise.resolve();
    FIX = null;
    if (x) p.then(function () { release(x.mask); release(x.photo); x.undo.forEach(release); });
    return p;
  }
  function fixSave() {
    var x = FIX;
    x.it.fixed = (x.it.fixed || 0) + 1; x.it.noCut = false;
    x.saving = (x.saving || Promise.resolve()).then(function () { return toBlob(x.mask, 'image/png'); }).then(function (b) { x.it.mask = b; });
  }
  /* the squares that stand for see-through, in the previews only */
  function checks(cv) {
    var t = canvasOf(32, 32), x = t.getContext('2d'), g = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#dcdce1'; x.fillRect(0, 0, 16, 16); x.fillRect(16, 16, 16, 16);
    g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, cv.width, cv.height);
  }
  function copyOf(cv) { var t = canvasOf(cv.width, cv.height); t.getContext('2d').drawImage(cv, 0, 0); return t; }
  function fixDraw() {
    var x = FIX, wrap = UI && UI.body.querySelector('.bw-touch');
    if (!x || !x.photo || !wrap) return;
    x.raf = 0;
    var out = wrap.querySelector('.bw-canvas'), g = out.getContext('2d'), p = x.place;
    var pic = LE.subjectFrame.render({ photo: x.photo, mask: x.mask, place: p, width: x.w, height: x.h, background: null });
    if (out.width !== x.w || out.height !== x.h) { out.width = x.w; out.height = x.h; }
    g.clearRect(0, 0, x.w, x.h);
    if (backOf()) { g.fillStyle = backOf(); g.fillRect(0, 0, x.w, x.h); } else checks(out);
    if (x.mode !== 'look') { g.globalAlpha = 0.35; g.drawImage(x.photo, p.x, p.y, p.w, p.h); g.globalAlpha = 1; }   /* what was taken away shows faintly */
    g.drawImage(pic, 0, 0);
    release(pic);
  }
  function fixUi(it, wrap) {
    var host = wrap.querySelector('.bw-fix'), view = wrap.querySelector('.bw-view'), cv = wrap.querySelector('.bw-canvas');
    host.innerHTML = '<div class="bw-on" role="group" aria-label="Fix the cut-out"><button type="button" data-f="look" aria-pressed="true">Look</button><button type="button" data-f="erase" aria-pressed="false">Erase</button><button type="button" data-f="keep" aria-pressed="false">Bring back</button></div>' +
      '<div class="bw-fix-more" hidden><div class="bw-fix-size"></div><button type="button" class="btn btn-ghost btn-sm" data-f="undo" disabled>' + ic(S.c, 'undo') + '<span>Undo</span></button></div>';
    FIX = { it: it, mode: 'look', size: 40, undo: [] };
    var ring = h('<span class="bw-ring" hidden aria-hidden="true"></span>');
    view.appendChild(ring);
    var undo = host.querySelector('[data-f="undo"]');
    function mode(m) {
      FIX.mode = m;
      host.querySelectorAll('.bw-on button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-f') === m)); });
      host.querySelector('.bw-fix-more').hidden = m === 'look';
      view.classList.toggle('is-paint', m !== 'look');
      ring.hidden = true;
      fixDraw();
    }
    host.querySelectorAll('.bw-on button').forEach(function (b) { b.onclick = function () { mode(b.getAttribute('data-f')); }; });
    host.querySelector('.bw-fix-size').appendChild(S.c.ui.slider({ label: 'Brush size', min: 8, max: 120, value: 40, reset: 40, onInput: function (v) { if (FIX) FIX.size = v; } }));
    undo.onclick = function () {
      var last = FIX && FIX.undo.pop();
      if (!last) return;
      release(FIX.mask); FIX.mask = last;
      undo.disabled = !FIX.undo.length;
      fixSave(); fixDraw();
    };
    var stroke = null;
    /* box: read once as the stroke starts */
    function boxOf() { var b = cv.getBoundingClientRect(), v = view.getBoundingClientRect(), k = Math.min(b.width / FIX.w, b.height / FIX.h); return { x: b.left + (b.width - FIX.w * k) / 2, y: b.top + (b.height - FIX.h * k) / 2, k: k, vx: v.left, vy: v.top }; }
    function dot(e) {
      var x = FIX, m = x.mask, g = m.getContext('2d'), b = stroke.box, p = x.place;
      var at = { x: ((e.clientX - b.x) / b.k - p.x) / p.w * m.width, y: ((e.clientY - b.y) / b.k - p.y) / p.h * m.height };
      g.save();
      g.globalCompositeOperation = x.mode === 'erase' ? 'destination-out' : 'source-over';
      g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = x.size / b.k / p.w * m.width;
      g.beginPath(); g.moveTo(stroke.x == null ? at.x : stroke.x, stroke.y == null ? at.y : stroke.y); g.lineTo(at.x + 0.01, at.y); g.stroke();
      g.restore();
      stroke.x = at.x; stroke.y = at.y;
      if (!x.raf) x.raf = requestAnimationFrame(fixDraw);
    }
    function ringAt(e, b) { ring.hidden = false; ring.style.width = ring.style.height = FIX.size + 'px'; ring.style.transform = 'translate(' + (e.clientX - b.vx - FIX.size / 2) + 'px,' + (e.clientY - b.vy - FIX.size / 2) + 'px)'; }
    view.addEventListener('pointerdown', function (e) {
      if (!FIX || FIX.mode === 'look' || !FIX.photo || stroke || e.button > 0) return;
      e.preventDefault();
      try { view.setPointerCapture(e.pointerId); } catch (x) { /* gone already */ }
      FIX.undo.push(copyOf(FIX.mask));
      if (FIX.undo.length > 6) release(FIX.undo.shift());
      stroke = { id: e.pointerId, box: boxOf() };
      ringAt(e, stroke.box); dot(e);
    });
    view.addEventListener('pointermove', function (e) { if (stroke && e.pointerId === stroke.id && FIX) { dot(e); ringAt(e, stroke.box); } });
    var up = function (e) { if (!stroke || e.pointerId !== stroke.id) return; stroke = null; ring.hidden = true; if (FIX) { undo.disabled = false; fixSave(); } };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  }
  /* The photo's finished look beside its mask, for the brush. */
  function fixLoad(it, src, prp, batchOnly) {
    var x = FIX;
    return (x.mask ? Promise.resolve(x.mask) : it.mask ? maskCanvas(it.mask) : Promise.resolve(null)).then(function (mask) {
      if (!mask) { var t = fitTo(src, 1024); mask = canvasOf(t.width, t.height); release(t); var g = mask.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, mask.width, mask.height); }
      return pipe(src, prp, (S.make.auto ? [autoFor(src, it.mask ? mask : null)] : []).concat(batchOnly ? [S.adjust] : [S.adjust, it.touch])).then(function (cv) {
        if (FIX !== x) { release(cv); if (x.mask !== mask) release(mask); return; }
        x.mask = mask;
        if (!x.place) {
          var o = compose(copyOf(cv), mask, it, editMax());
          x.w = o.cv.width; x.h = o.cv.height; x.place = o.place; release(o.cv);
        }
        if (x.photo) release(x.photo);
        x.photo = cv;
        fixDraw();
      });
    });
  }
  function openTouch(i) {
    var it = S.items[i];
    if (!it || !it.res || S.job) return;
    S.touchIdx = i;
    touchBefore = touchKey(it);
    if (S.step !== 3) S.step = 3;
    render();
  }
  function closeTouch() {
    var it = S.items[S.touchIdx];
    S.touchIdx = -1;
    if (touchSrc.cv) release(touchSrc.cv);
    touchSrc = { key: '', cv: null };
    var changed = it && touchKey(it) !== touchBefore, saved = fixEnd();
    render();
    if (changed) saved.then(function () { if (S) apply([it]); });
  }
  function renderTouch(c, body) {
    var it = S.items[S.touchIdx];
    var sel = selected().filter(function (x) { return x.res; });
    var pos = sel.indexOf(it);
    var wrap = h('<section class="bw-edit bw-touch" aria-labelledby="bw-h-touch">' +
      '<div class="bw-stage"><div class="bw-view"><canvas class="bw-canvas" aria-label="Preview of this photo"></canvas><span class="bw-busy" hidden>Updating…</span></div>' +
      '<div class="bw-stage-row"><button type="button" class="btn btn-ghost btn-sm" data-t="prev"' + (pos > 0 ? '' : ' disabled') + '>' + ic(c, 'back') + '<span>Previous</span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm bw-hold" aria-pressed="false">' + ic(c, 'eye') + '<span>Hold for the batch edit only</span></button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-t="next"' + (pos < sel.length - 1 ? '' : ' disabled') + '><span>Next</span>' + ic(c, 'right') + '</button></div>' + (S.make.cut ? '<div class="bw-fix"></div>' : '') + '</div>' +
      '<div class="bw-side"><div class="bw-lead"><h3 id="bw-h-touch">Touch up “' + esc(it.name) + '”</h3><p>These changes are for this photo only, on top of the batch edit. Esc or “All photos” goes back.</p></div>' +
      '<div class="bw-adj"></div>' +
      '<label class="bw-keep"><input type="checkbox"' + (it.skip ? '' : ' checked') + '><span>Include this photo in the download</span></label>' +
      '<div class="bw-row"><button type="button" class="btn btn-ghost btn-sm" data-t="reset">' + ic(c, 'reset') + '<span>Reset touch-ups</span></button>' +
      '<button type="button" class="btn btn-gold btn-sm" data-t="done">' + ic(c, 'check') + '<span>Done</span></button></div></div></section>');
    body.appendChild(wrap);
    fixEnd();
    if (S.make.cut) fixUi(it, wrap);
    adjustUi(c, wrap.querySelector('.bw-adj'), function () { return it.touch || {}; }, function (a) { it.touch = cleanAdjust(a); drawTouch(); });
    wrap.querySelector('.bw-keep input').onchange = function () { it.skip = !this.checked; };
    wrap.querySelector('[data-t="reset"]').onclick = function () { it.touch = {}; var keep = touchBefore; render(); touchBefore = keep; };
    wrap.querySelector('[data-t="done"]').onclick = closeTouch;
    var step = function (dlt) {
      var nx = sel[pos + dlt];
      if (!nx) return;
      var changed = touchKey(it) !== touchBefore, saved = fixEnd();
      if (changed) saved.then(function () { return S ? apply([it]) : null; }).then(function () { if (S) openTouch(S.items.indexOf(nx)); });
      else openTouch(S.items.indexOf(nx));
    };
    wrap.querySelector('[data-t="prev"]').onclick = function () { step(-1); };
    wrap.querySelector('[data-t="next"]').onclick = function () { step(1); };
    var hold = wrap.querySelector('.bw-hold');
    var down = function (e) { if (e) e.preventDefault(); hold.setAttribute('aria-pressed', 'true'); drawTouch(true); };
    var up = function () { if (hold.getAttribute('aria-pressed') !== 'true') return; hold.setAttribute('aria-pressed', 'false'); drawTouch(); };
    hold.addEventListener('pointerdown', down);
    hold.addEventListener('pointerup', up); hold.addEventListener('pointerleave', up); hold.addEventListener('pointercancel', up);
    hold.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e); });
    hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') up(); });
    drawTouch();
    paintFoot();
  }
  var drawTouchSoon = 0;
  function drawTouch(batchOnly) {
    clearTimeout(drawTouchSoon);
    drawTouchSoon = setTimeout(function () {
      var it = S && S.items[S.touchIdx];
      var wrap = UI && UI.body.querySelector('.bw-touch');
      if (!it || !wrap) return;
      var token = ++touchToken, busy = wrap.querySelector('.bw-busy'), pic = wrap.querySelector('.bw-canvas');
      busy.hidden = false;
      if (LE.fb) LE.fb.work(pic, true);
      loadSmall(it, editMax(), touchSrc).then(function (src) {
        return prep(S.c, S.source, curStrength()).then(function (pr) {
          var adj = batchOnly ? [S.adjust] : [S.adjust, it.touch];
          return FIX ? fixLoad(it, src, pr, batchOnly) : made() ? finish(src, null, it, pr, adj, editMax()).then(function (o) { return o.cv; }) : pipe(src, pr, adj);
        });
      }).then(function (cv) {
        if (!cv) { if (token === touchToken) { busy.hidden = true; if (LE.fb) LE.fb.work(pic, false); pic.setAttribute('data-ready', '1'); } return; }
        if (token !== touchToken || !UI) { release(cv); return; }
        var out = wrap.querySelector('.bw-canvas');
        out.width = cv.width; out.height = cv.height;
        out.getContext('2d').drawImage(cv, 0, 0);
        release(cv);
        busy.hidden = true;
        if (LE.fb) LE.fb.work(pic, false);
        out.setAttribute('data-ready', '1');
      }).catch(function () { if (LE.fb) LE.fb.work(pic, false); busy.textContent = 'This photo could not be read.'; });
    }, batchOnly ? 0 : 60);
  }

  /* ---------- 5 Export ---------- */
  function names() {
    var used = {}, out = {};
    var folders = S.out.folders && S.items.some(function (it) { return it.path.indexOf('/') >= 0; });
    exportItems().forEach(function (it) {
      var fmt = it.res.fmt || outFormat(it), ext = fmt === 'jpeg' ? (/^jpe?g$/.test(extOf(it.name)) ? extOf(it.name) : 'jpg') : fmt;
      var dir = folders && it.path.indexOf('/') >= 0 ? it.path.slice(0, it.path.lastIndexOf('/') + 1) : '';
      dir = dir.split('/').map(function (p) { return p.replace(/[\\:*?"<>|\x00-\x1f]+/g, '-').replace(/^\.+$/, '_'); }).join('/');
      var base = (it.name || 'photo').replace(/\.[^.]+$/, '').replace(/[\\\/:*?"<>|\x00-\x1f]+/g, '-').slice(0, 120) || 'photo';
      var n = dir + base + (S.out.suffix || ''), k = n, j = 2;
      while (used[(k + '.' + ext).toLowerCase()]) k = n + ' (' + (j++) + ')';
      used[(k + '.' + ext).toLowerCase()] = 1;
      out[it.id] = k + '.' + ext;
    });
    return out;
  }
  function staleOut() { return exportItems().filter(function (it) { return it.res.key !== keyOf(it); }); }
  function renderExport(c, body) {
    var items = exportItems();
    var wrap = h('<section class="bw-export" aria-labelledby="bw-h-export"><div class="bw-lead"><h3 id="bw-h-export">' + (shares() ? 'Save or share your photos' : 'Download your photos') + '</h3><p>' + (shares() ? 'Save them to this phone or send them to an app. Names are kept.' : 'One zip with every photo, or file by file. Names are kept; photos from folders keep their folders inside the zip.') + '</p></div>' +
      '<div class="bw-opts"></div><div class="bw-dl"></div><ul class="bw-files" aria-label="Files"></ul></section>');
    body.appendChild(wrap);
    var opts = wrap.querySelector('.bw-opts');
    var fmt = h('<label class="bw-f"><span>File type</span><select class="bw-sel"><option value="keep">Keep file type</option><option value="jpeg">JPG</option><option value="webp">WebP</option><option value="png">PNG</option></select></label>');
    fmt.querySelector('select').value = S.out.format;
    fmt.querySelector('select').onchange = function () { S.out.format = this.value; render(); };
    var size = h('<label class="bw-f"><span>Size</span><select class="bw-sel"><option value="0">Original size</option><option value="4096">Up to 4096 px</option><option value="2048">Up to 2048 px</option><option value="1600">Up to 1600 px</option><option value="1080">Up to 1080 px</option></select></label>');
    size.querySelector('select').value = String(S.out.max);
    size.querySelector('select').onchange = function () { S.out.max = Number(this.value); render(); };
    var qual = h('<label class="bw-f"><span>Quality</span><select class="bw-sel"><option value="0.95">Best</option><option value="0.9">High</option><option value="0.8">Smaller files</option></select></label>');
    qual.querySelector('select').value = String(S.out.quality);
    qual.querySelector('select').onchange = function () { S.out.quality = Number(this.value); render(); };
    var suf = h('<label class="bw-f"><span>Add to names <small>(optional)</small></span><input class="bw-in" maxlength="40" placeholder="-edited"></label>');
    suf.querySelector('input').value = S.out.suffix;
    suf.querySelector('input').oninput = function () { S.out.suffix = this.value.replace(/[\\\/:*?"<>|\x00-\x1f]+/g, '').slice(0, 40); paintFiles(); };
    opts.appendChild(fmt); opts.appendChild(size); opts.appendChild(qual); opts.appendChild(suf);
    if (S.items.some(function (it) { return it.path.indexOf('/') >= 0; })) {
      var fold = h('<label class="bw-keep"><input type="checkbox"' + (S.out.folders ? ' checked' : '') + '><span>Keep folders inside the zip</span></label>');
      fold.querySelector('input').onchange = function () { S.out.folders = this.checked; paintFiles(); };
      opts.appendChild(fold);
    }
    var dl = wrap.querySelector('.bw-dl');
    var stale = staleOut().length;
    var total = items.reduce(function (n, it) { return n + it.res.blob.size; }, 0);
    dl.innerHTML = '<p class="bw-dsum"><b>' + plural(items.length, 'photo') + '</b>' + (stale ? ' · ' + stale + ' will be redrawn with these settings' : ' · about ' + fmtBytes(total)) + '</p>' +
      '<div class="bw-prog" hidden><div class="bw-bar"><i></i></div><div class="bw-prog-row"><span class="bw-prog-t" aria-live="polite"></span><button type="button" class="btn btn-ghost btn-sm" data-x="cancel">Cancel</button></div></div>';
    dl.querySelector('[data-x="cancel"]').onclick = function () { if (S.exporting) S.exporting.cancelled = true; };
    if (shares() && items.length > 1) {
      var z = h('<div class="bw-zip"><button type="button" class="btn btn-ghost" data-x="zip">' + ic(c, 'download') + '<span>Download zip</span></button><span>Best for a computer.</span></div>');
      z.querySelector('button').onclick = exportZip;
      dl.appendChild(z);
    }
    if (!items.length) dl.innerHTML = '<p class="bw-empty">No photo to download. Go back and include some.</p>';
    paintFiles();
  }
  function paintFiles() {
    var ul = UI && UI.body.querySelector('.bw-files');
    if (!ul) return;
    var nm = names();
    ul.innerHTML = '';
    exportItems().forEach(function (it) {
      var li = h('<li class="bw-file"><img alt="" src="' + it.res.url + '"><span><b></b><small>' + esc(fmtBytes(it.res.blob.size) + ' · ' + it.res.w + '×' + it.res.h) + '</small></span><button type="button" class="btn btn-ghost btn-sm">' + ic(S.c, 'download') + '<span>Save</span></button></li>');
      li.querySelector('b').textContent = nm[it.id];
      li.querySelector('button').onclick = function () { exportOne(S.items.indexOf(it)); };
      ul.appendChild(li);
    });
  }
  function save(blob, name) {
    var c = S && S.c;
    if (c && c.download) { c.download(blob, name); return; }
    var a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  /* Redraws results made with other settings (one at a time), then calls fn. */
  function freshen(list, ex) {
    var todo = list.filter(function (it) { return it.res.key !== keyOf(it); });
    if (!todo.length) return Promise.resolve(true);
    return prep(S.c, S.source, curStrength()).then(function (prp) {
      var i = 0, mine = S;
      function one() {
        if (ex.cancelled || mine !== S || i >= todo.length) return Promise.resolve(!ex.cancelled);
        var it = todo[i++];
        ex.text = 'Redrawing ' + i + ' of ' + todo.length + ' · ' + it.name; ex.frac = (i - 1) / todo.length / 2; paintEx(ex);
        return renderFull(it, prp).then(function (res) { setRes(it, res); }, function () { /* keep the old one */ }).then(tick).then(one);
      }
      return one();
    });
  }
  function paintEx(ex) {
    var pr = UI && UI.body.querySelector('.bw-export .bw-prog');
    if (!pr) return;
    pr.hidden = !ex || ex.finished;
    if (!ex) return;
    pr.querySelector('i').style.setProperty('--p', String(Math.round((ex.frac || 0) * 100) / 100));
    pr.querySelector('.bw-prog-t').textContent = ex.text || '';
  }
  function exportZip() {
    if (!S || S.exporting) return Promise.resolve(null);
    var items = exportItems();
    if (!items.length) return Promise.resolve(null);
    var ex = S.exporting = { cancelled: false, frac: 0, text: 'Preparing…' };
    paintEx(ex); paintFoot();
    var mine = S, made = [];
    return freshen(items, ex).then(function (ok) {
      if (!ok || mine !== S) return null;
      var nm = names();
      var parts = [], cur = [], size = 0;
      items.forEach(function (it) {
        if (cur.length && size + it.res.blob.size > LIMITS.zipPart) { parts.push(cur); cur = []; size = 0; }
        cur.push(it); size += it.res.blob.size;
      });
      if (cur.length) parts.push(cur);
      var stem = (LE.recipes.slug ? LE.recipes.slug(sourceName(), 32) : '') || 'photos';
      var idx = 0;
      function next() {
        if (ex.cancelled || idx >= parts.length) return Promise.resolve();
        var part = parts[idx++];
        var files = [], k = 0;
        function read() {
          if (ex.cancelled || k >= part.length) return Promise.resolve();
          var it = part[k++];
          ex.frac = 0.5 + (idx - 1 + k / part.length) / parts.length / 2; ex.text = 'Packing ' + (files.length + 1) + ' of ' + part.length + (parts.length > 1 ? ' (zip ' + idx + ' of ' + parts.length + ')' : '');
          paintEx(ex);
          return it.res.blob.arrayBuffer().then(function (buf) { files.push({ name: nm[it.id], data: new Uint8Array(buf) }); }).then(read);
        }
        return read().then(function () {
          if (ex.cancelled) return null;
          var zip = LE.zip(files);
          files = null;
          var name = 'batch-' + stem + '-' + items.length + '-photos' + (parts.length > 1 ? '-part-' + idx : '') + '.zip';
          made.push({ name: name, size: zip.size, count: part.length, zip: zip });
          save(zip, name);
          return tick();
        }).then(next);
      }
      return next();
    }).then(function () {
      if (mine !== S) return null;
      S.exporting = null;
      if (made.length) S.exported = true;
      S.lastZip = made;
      if (UI && S.step === 4) render();
      if (made.length) toast('Saved to Downloads: ' + plural(items.length, 'photo') + ' in ' + plural(made.length, 'zip') + '.');
      return made;
    }, function (err) { if (mine === S) { S.exporting = null; paintFoot(); toast((err && err.message) || 'The zip could not be made.'); } return null; });
  }
  /* A phone that can hand pictures to other apps gets the pictures themselves (the gallery, WhatsApp), not a zip it cannot
     open: ten at a time, one tap each, as phones allow. */
  var GROUP = 10, GROUP_BYTES = 90 * 1024 * 1024;
  function shares() { return !!(window.matchMedia && window.matchMedia('(max-width: 640px), (hover: none) and (pointer: coarse)').matches && LE.share && LE.share.supported()); }
  function group() {
    var list = exportItems(), from = S.sent && S.sent < list.length ? S.sent : 0, out = [], size = 0;
    for (var i = from; i < list.length && out.length < GROUP; i++) { size += list[i].res.blob.size; if (out.length && size > GROUP_BYTES) break; out.push(list[i]); }
    return { from: from, items: out, all: list.length };
  }
  function shareLabel() {
    var n = exportItems().length;
    if (n === 1) return 'Save photo';
    if (!shares()) return 'Download zip';
    var g = group();
    return g.items.length === n ? 'Save or share photos' : g.from ? 'Next ' + g.items.length : 'Share photos 1 to ' + g.items.length;
  }
  function sharePhotos() {
    if (!S || S.exporting) return Promise.resolve(null);
    var g = group(), mine = S, ex = S.exporting = { cancelled: false, frac: 0, text: 'Preparing…' };
    if (!g.items.length) { S.exporting = null; return Promise.resolve(null); }
    var end = function (text) { if (mine !== S) return; S.exporting = null; if (UI && S.step === 4) render(); if (text) toast(text); };
    paintFoot();
    return freshen(g.items, ex).then(function (ok) {
      if (!ok || mine !== S) { end(); return null; }
      var nm = names();
      var files = g.items.map(function (it) { return new File([it.res.blob], nm[it.id].split('/').pop(), { type: it.res.blob.type }); });
      if (!LE.share.supported(files)) { end('These photos cannot be shared here. Save them one by one, or download the zip.'); return null; }
      return navigator.share({ files: files }).then(function () {
        S.exported = true; S.sent = g.from + g.items.length < g.all ? g.from + g.items.length : 0;
        end(S.sent ? 'Shared. ' + (g.all - S.sent) + ' more to go.' : 'Shared.');
        return files;
      });
    }).catch(function (err) {
      var n = err && err.name;
      /* closed by the person: nothing to say. Redrawing took longer than a tap lasts: the photos are ready now. */
      end(n === 'AbortError' ? '' : n === 'NotAllowedError' ? 'Your photos are ready. Tap the button once more.' : 'That did not work. Save the photos one by one, or download the zip.');
      return null;
    });
  }
  function exportOne(i) {
    var it = S && S.items[i];
    if (!it || !it.res) return Promise.resolve(null);
    var ex = { cancelled: false };
    return freshen([it], ex).then(function () {
      paintEx(null);
      if (S && S.step === 4) paintFiles();
      var nm = names()[it.id] || it.name;
      save(it.res.blob, nm.split('/').pop());
      toast('Saved to Downloads.');
      return { name: nm.split('/').pop(), size: it.res.blob.size };
    });
  }

  /* ---------- the Apps → Batch entry, ?tool=batch ---------- */
  (function wrapApps() {
    var spec = P.apps;
    if (!spec || typeof spec.render !== 'function' || spec.render.__leBatch) return;
    var orig = spec.render;
    var fn = function (c, body, o) {
      if (o && o.app === 'batch') {
        open(c, { recipe: o.recipe });
        var b = h('<div class="bw-stub"><p class="sx-note">Batch edit opens in its own window, over the studio.</p><button type="button" class="btn btn-gold">' + ic(c, 'batch') + '<span>Open batch edit</span></button></div>');
        b.querySelector('button').onclick = function () { open(c); };
        body.appendChild(b);
        setTimeout(function () { if (c.S.panel === 'apps' && c.S.panelOpts && c.S.panelOpts.app === 'batch') c.closePanel(); }, 0);
        return;
      }
      return orig.apply(this, arguments);
    };
    fn.__leBatch = true;
    spec.render = fn;
  })();

  var api = window.LEStudioBatch = {
    version: 1, limits: LIMITS,
    open: open, close: close, isOpen: function () { return !!(UI && UI.dlg.open); },
    state: function () { return S; },
    addFiles: addFiles, step: go, next: next,
    choose: function (src) { if (S) { pick(src); } },
    setAdjust: function (a) { if (S) { S.adjust = cleanAdjust(a); S.ranKey = ''; if (S.step === 2) render(); } },
    apply: apply, cancel: cancel,
    touch: function (i, a) { var it = S && S.items[i]; if (!it) return Promise.resolve(null); it.touch = cleanAdjust(a); return apply([it]); },
    openTouch: openTouch, closeTouch: closeTouch,
    setMake: function (m) { if (S) { S.make = Object.assign({}, S.make, m); S.ranKey = ''; render(); } },
    skip: function (i, on) { var it = S && S.items[i]; if (it) it.skip = on !== false; },
    exportZip: exportZip, exportOne: exportOne, names: function () { return S ? names() : {}; },
    prep: function (src, strength) { return prep(S ? S.c : window.LEStudio, src, strength); }, pipe: pipe
  };
})();
