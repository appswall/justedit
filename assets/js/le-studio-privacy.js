/* JustEdit: studio privacy tools. See docs/ROADMAP.md (2.7).
   Redact: a shape layer with `redact: { mode: 'solid' | 'pixelate' | 'blur', amount, color }` (rendered by
   LE.Scene, see "Redaction" in le-objects.js) that hides whatever is beneath it, in the preview and in every export.
   Entry points: Elements panel card, a "Redact" button on the photo toolbar, a toolbar for a selected redaction and
   the Redact panel. "Hide for good" takes what is under the covers out of the design, its undo steps, versions and photos
   (see "Hide for good" below). Also adds a privacy summary to Apps → Metadata (lazy-loads le-privacy.js).
   Public: window.LEStudioPrivacy. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.Scene) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var MODES = [['solid', 'Box'], ['pixelate', 'Pixelate'], ['blur', 'Blur']];
  var MODE_NAME = { solid: 'Box', pixelate: 'Pixelate', blur: 'Blur' };
  var INKS = ['#17131F', '#000000', '#FFFFFF', '#5E5967', '#B42318'];
  var ICONS = {
    redact: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/><rect x="9.2" y="9.2" width="5.6" height="5.6" fill="currentColor" stroke="none"/>',
    rbox: '<rect x="3.5" y="7" width="17" height="10" rx="1.5" fill="currentColor"/>',
    rpix: '<path d="M4 4h5v5H4zM9 9h6v6H9zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z" fill="currentColor" stroke="none" opacity=".85"/><rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/>',
    rblur: '<circle cx="12" cy="12" r="8.5" opacity=".35"/><circle cx="12" cy="12" r="5.5" opacity=".6"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>',
    oval: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
    rect: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/>',
    bake: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.4 2.4 4.6-4.8"/>'
  };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function isRedact(l) { return !!(l && l.type === 'shape' && l.redact); }
  function redactions(c) { return c.scene.layers().filter(isRedact); }
  function selRedact(c) { var l = c.one && c.one(); return isRedact(l) ? l : null; }
  function tbtn(c, cmd, icon, label, o) {
    o = o || {};
    return '<button type="button" class="sx-tb' + (o.text ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" aria-label="' + c.esc(o.aria || label) + '" title="' + c.esc(o.title || label) + '"' + (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + '>' + (icon ? c.ic(icon) : '') + (o.text ? '<span>' + c.esc(label) + '</span>' : '') + '</button>';
  }

  /* ---------- Adding ---------- */
  function addRedact(c, box, mode, shape) {
    mode = mode === 'blur' || mode === 'pixelate' ? mode : 'solid';
    var n = redactions(c).length + 1;
    var id = c.scene.add({
      type: 'shape', shape: shape === 'ellipse' ? 'ellipse' : 'rect', name: 'Hidden part ' + n,
      x: Math.round(box.x), y: Math.round(box.y), w: Math.max(4, Math.round(box.w)), h: Math.max(4, Math.round(box.h)),
      fill: { type: 'solid', color: '#17131F' },
      redact: { mode: mode, amount: 0, color: lsGet('le-redact-color', '#17131F') }
    });
    lsSet('le-redact-mode', mode);
    if (c.markDirty) c.markDirty();
    return id;
  }
  function defaultBox(c, at) {
    var d = c.doc();
    var s = Math.round(Math.min(d.width, d.height) * 0.28);
    var w = s, h = Math.round(s * 0.6);
    var cx = at ? at.x : d.width / 2, cy = at ? at.y : d.height / 2;
    var t = c.one && c.one();
    if (!at && t && t.type === 'image') { cx = t.x + t.w / 2; cy = t.y + t.h / 2; }
    return { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
  }

  /* Draw-a-box: an overlay on the stage; drag to place, tap to drop a default box. It is a studio mode ("redact"):
     the mode bar shows what is being drawn and Cancel; Esc, Cancel, or a second click on the same kind stop it. */
  var DRAW = null;
  function startDraw(c, mode) {
    if (!c.S.project) { c.toast('Open a design or a photo first.'); return; }
    stopDraw();
    mode = mode || lsGet('le-redact-mode', 'solid');
    if (c.isPhone && c.isPhone() && c.closePanel) c.closePanel();
    c.scene.select([]);
    var stage = c.E.stage;
    var ov = c.h('<div class="sxp-draw" role="application" aria-label="Drag over what you want to hide"><i class="sxp-draw-box" hidden></i></div>');
    stage.appendChild(ov);
    var box = ov.querySelector('.sxp-draw-box');
    var start = null;
    DRAW = { c: c, el: ov, mode: mode };
    if (c.modes) c.modes.enter('redact', { label: MODE_NAME[mode] + ': drag over what to hide', icon: 'eye', cancel: stopDraw });
    function local(e) { var r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY }; }
    ov.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      start = local(e);
      try { ov.setPointerCapture(e.pointerId); } catch (err) {}
      box.hidden = false;
      paint(start, start);
    });
    ov.addEventListener('pointermove', function (e) { if (start) paint(start, local(e)); });
    ov.addEventListener('pointerup', function (e) {
      if (!start) return;
      var end = local(e);
      var a = start;
      start = null;
      finish(c, a, end, mode);
    });
    ov.addEventListener('pointercancel', function () { start = null; box.hidden = true; });
    function paint(a, b) {
      box.style.left = Math.min(a.x, b.x) + 'px';
      box.style.top = Math.min(a.y, b.y) + 'px';
      box.style.width = Math.abs(b.x - a.x) + 'px';
      box.style.height = Math.abs(b.y - a.y) + 'px';
    }
  }
  function finish(c, a, b, mode) {
    var pr = c.scene.pageRect();
    var d = c.doc();
    function toDoc(p) { return { x: (p.cx - pr.left) / pr.width * d.width, y: (p.cy - pr.top) / pr.height * d.height }; }
    var p = toDoc(a), q = toDoc(b);
    var rect;
    if (Math.abs(b.x - a.x) < 8 && Math.abs(b.y - a.y) < 8) rect = defaultBox(c, p);
    else rect = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
    stopDraw();
    addRedact(c, rect, mode);
    c.toast(mode === 'solid' ? 'Hidden' : 'Hidden. Box is safest for text and numbers.');
  }
  function stopDraw() {
    if (!DRAW) return false;
    var c = DRAW.c;
    DRAW.el.remove();
    DRAW = null;
    if (c && c.modes) c.modes.ended('redact');
    return true;
  }

  /* ---------- Changing ---------- */
  function setRedact(c, id, patch) {
    var l = c.scene.layer(id);
    if (!isRedact(l)) return;
    var next = Object.assign({}, l.redact, patch);
    c.scene.update(id, { redact: next });
    if (patch.mode) lsSet('le-redact-mode', patch.mode);
    if (patch.color) lsSet('le-redact-color', patch.color);
    if (c.markDirty) c.markDirty();
  }

  /* ---------- Apply permanently ---------- */
  function matrixOf(l) {
    return new DOMMatrix().translate(l.x + l.w / 2, l.y + l.h / 2).rotate(l.rotation || 0).scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1).translate(-l.w / 2, -l.h / 2);
  }
  function aabb(l) {
    var m = matrixOf(l);
    var xs = [], ys = [];
    [[0, 0], [l.w, 0], [l.w, l.h], [0, l.h]].forEach(function (p) { var q = m.transformPoint(new DOMPoint(p[0], p[1])); xs.push(q.x); ys.push(q.y); });
    return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
  }
  function overlaps(a, b) { return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1; }
  /* ---------- Hide for good ----------
     For every page with covers, whatever a cover lies over loses the covered part:
       - a photo (also cropped, cut out, in a group) keeps its layer and its look: it points at a copy of the photo with the
         cover painted in, and its cut-out mask no longer shows the outline of what was there;
       - words, shapes, drawings, and photos with other pictures behind them (art, layer masks, clips) that are wholly
         covered go; what still shows of one that is partly covered stays as a picture in its place;
       - the photo of the page background becomes a picture of the background with the cover painted in;
       - a cover itself becomes an ordinary shape (Box) or a picture (Pixelate, Blur): nothing is under it any more.
     Everything is made first and put in at once; nothing changes when a picture cannot be made or the design was edited
     meanwhile. Then the design forgets: its undo steps, earlier versions and sizes, the forms its tables and maker pages were
     made from, photos it no longer shows, its list picture. That cannot be undone, and the dialog says so. */
  var HIDE = { busy: false, t: 0 };
  function plural(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }
  function listed(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function idsIn(v) { return JSON.stringify(v || null).match(/\b[a-f0-9]{64}\b/g) || []; }
  function copy(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function pagesOf(c) { return c.S.project ? c.S.project.pages.map(function (pg, i) { return i === c.S.project.activePage ? c.doc() : pg; }) : []; }
  function isCover(l) { return isRedact(l) && l.visible !== false; }
  /* A photo that needs nothing but its picture (and its cut-out mask) to be drawn. */
  function plainPhoto(l) {
    if (l.type !== 'image' || !l.src || l.clip || l.art) return false;
    var own = {}, cut = l.cutout || {};
    [l.src, cut.asset, cut.base].forEach(function (id) { if (id) own[id] = 1; });
    return idsIn(l).every(function (id) { return own[id]; });
  }
  /* What lies under covers on a page: { covers, units: [{ layers, over, kind }], background }. A layer clipped to the one
     below it goes with that one. */
  function under(d) {
    var ls = d.layers || [], covers = [], units = [], bg = d.background || {};
    ls.forEach(function (l, i) { if (isCover(l)) covers.push({ l: l, i: i, box: aabb(l) }); });
    if (!covers.length) return { covers: [], units: [], background: false };
    ls.forEach(function (l, i) {
      if (l.type === 'group' || l.type === 'adjust' || isRedact(l)) return;
      var last = units[units.length - 1];
      if (l.clip && last && l.visible !== false) { last.layers.push(l); return; }
      units.push({ layers: [l], i: i });
    });
    units = units.filter(function (u) {
      u.over = covers.filter(function (k) { return k.i > u.i && u.layers.some(function (l) { return overlaps(aabb(l), k.box); }); }).map(function (k) { return k.l; });
      var l = u.layers[0];
      u.kind = l.visible === false ? 'hidden' : u.layers.length === 1 && plainPhoto(l) ? 'photo' : l.type === 'text' ? 'text' : l.type === 'image' ? 'picture' : 'shape';
      return u.over.length > 0;
    });
    return { covers: covers.map(function (k) { return k.l; }), units: units, background: bg.type === 'image' && !!bg.src && !bg.spec };
  }
  /* The whole design: { covers, under, what: "2 texts and 1 photo", done: parts already hidden for good }. */
  function plan(c) {
    var n = { photo: 0, text: 0, shape: 0, hidden: 0, bg: 0 }, out = { covers: 0, done: 0 };
    pagesOf(c).forEach(function (d) {
      var u = under(d);
      out.covers += u.covers.length;
      u.units.forEach(function (x) { n[x.kind === 'picture' ? 'photo' : x.kind]++; });
      if (u.background) n.bg++;
      (d.layers || []).forEach(function (l) { if (!l.redact && /^Hidden part\b/.test(l.name || '')) out.done++; });
    });
    out.under = n.photo + n.text + n.shape + n.hidden + n.bg;
    out.what = listed([n.text && plural(n.text, 'text'), n.photo && plural(n.photo, 'photo'), n.shape && plural(n.shape, 'shape'), n.bg && plural(n.bg, 'page background'), n.hidden && plural(n.hidden, 'hidden layer')].filter(Boolean));
    return out;
  }

  /* --- pictures --- */
  function canvasOf(w, h) { var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w)); cv.height = Math.max(1, Math.round(h)); return cv; }
  function letGo(cv) { if (cv) { cv.width = 1; cv.height = 1; } }
  /* A picture made here, stored and ready to draw. The name ends in -redacted: the check of what leaves in a file reads it. */
  function keep(c, cv, name, type, source) {
    return new Promise(function (res) { cv.toBlob(res, type, 0.92); }).then(function (blob) {
      if (!blob) throw new Error('A picture could not be made.');
      return LE.project.putAsset({ blob: blob, name: name + (type === 'image/png' ? '.png' : '.jpg'), type: type, width: cv.width, height: cv.height, source: source });
    }).then(function (meta) {
      c.mem[meta.id] = { meta: meta, canvas: cv, saved: true, at: Date.now() };
      c.scene.addAsset(meta.id, cv);
      return meta;
    });
  }
  /* The covers, painted in the space of a photo's own pixels. */
  function onPhoto(cv, l, over, paint) {
    var x = cv.getContext('2d'), crop = l.crop || { x: 0, y: 0, w: 1, h: 1 };
    var m = new DOMMatrix().translate(crop.x * cv.width, crop.y * cv.height).scale(cv.width * crop.w / l.w, cv.height * crop.h / l.h).multiply(matrixOf(l).inverse());
    over.forEach(function (r) { x.save(); x.setTransform(m); paint(x, r); x.restore(); });
  }
  function solid(r, color) { return Object.assign({}, r, { redact: { mode: 'solid', amount: 0, color: color || '#FFFFFF' } }); }
  function bakePhoto(c, l, over) {
    var mem = c.mem[l.src];
    if (!mem || !mem.canvas) throw new Error('A photo in this design is not on this device.');
    var meta = mem.meta || {}, png = /png|webp|gif/i.test(meta.type || ''), cv = canvasOf(mem.canvas.width, mem.canvas.height);
    cv.getContext('2d').drawImage(mem.canvas, 0, 0);
    onPhoto(cv, l, over, function (x, r) { LE.Scene.paintRedact(x, r, {}); });
    var name = String(meta.name || 'photo').replace(/\.[^.]+$/, '').replace(/(-redacted)+$/, '') + '-redacted';
    return keep(c, cv, name, png ? 'image/png' : 'image/jpeg', meta.source).then(function (made) {   /* the credit and licence of a free or stock photo stay with it */
      var out = copy(l), mask = l.cutout && l.cutout.asset && c.mem[l.cutout.asset];
      out.src = made.id;
      if (!l.cutout) return out;
      delete out.cutout.base;
      if (!mask || !mask.canvas) return out;
      var mv = canvasOf(mask.canvas.width, mask.canvas.height);
      mv.getContext('2d').drawImage(mask.canvas, 0, 0);
      onPhoto(mv, l, over, function (x, r) { LE.Scene.paintRedact(x, solid(r), {}); });
      return keep(c, mv, (mask.meta && mask.meta.name || 'background-removal-mask').replace(/\.[^.]+$/, ''), 'image/png').then(function (mm) { out.cutout.asset = mm.id; return out; });
    });
  }
  function scaleFor(c, d) {
    var most = Math.max(d.width, d.height), here = c.doc(), k = c.maxScale() * Math.max(here.width, here.height) / most;
    return Math.max(0.1, Math.min(k, 4, Math.max(1, 4096 / most)));
  }
  function coverMask(d, covers, s) {
    var cv = canvasOf(d.width * s, d.height * s), x = cv.getContext('2d');
    covers.forEach(function (r) { x.setTransform(s, 0, 0, s, 0, 0); LE.Scene.paintRedact(x, solid(r), {}); });
    return cv;
  }
  /* Where a picture has something in it, read from a small copy: { n: points, x0, y0, x1, y1 } in its own pixels, or null. */
  function inked(cv, least) {
    var k = Math.min(1, 900 / Math.max(cv.width, cv.height)), t = canvasOf(cv.width * k, cv.height * k), x = t.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(cv, 0, 0, t.width, t.height);
    var a = x.getImageData(0, 0, t.width, t.height).data, w = t.width, b = { n: 0, x0: w, y0: t.height, x1: -1, y1: -1 };
    for (var i = 3, p = 0; i < a.length; i += 4, p++) {
      if (a[i] <= least) continue;
      var px = p % w, py = (p - px) / w;
      b.n++;
      if (px < b.x0) b.x0 = px; if (px > b.x1) b.x1 = px; if (py < b.y0) b.y0 = py; if (py > b.y1) b.y1 = py;
    }
    var X = cv.width / w, Y = cv.height / t.height;
    letGo(t);
    if (!b.n) return null;
    return { n: b.n, x0: Math.max(0, Math.floor((b.x0 - 2) * X)), y0: Math.max(0, Math.floor((b.y0 - 2) * Y)), x1: Math.min(cv.width, Math.ceil((b.x1 + 3) * X)), y1: Math.min(cv.height, Math.ceil((b.y1 + 3) * Y)) };
  }
  function cutTo(cv, b) { var out = canvasOf(b.x1 - b.x0, b.y1 - b.y0); out.getContext('2d').drawImage(cv, -b.x0, -b.y0); return out; }
  function pictureLayer(c, l, meta, b, s, name) {
    var out = { id: c.newId('l'), type: 'image', name: name, src: meta.id, x: b.x0 / s, y: b.y0 / s, w: (b.x1 - b.x0) / s, h: (b.y1 - b.y0) / s, crop: { x: 0, y: 0, w: 1, h: 1 }, opacity: l.opacity == null ? 1 : l.opacity, blend: l.blend || 'source-over', groupId: l.groupId || null, locked: !!l.locked };
    if (l.anim) out.anim = copy(l.anim);
    return out;
  }
  /* What shows of a layer (or of a clipped set) outside the covers. → null: untouched, []: gone, [layer]: its picture. */
  function leftOver(c, d, u, s) {
    var base = u.layers[0], alone = copy(d);
    alone.layers = u.layers.map(function (l, i) { var o = copy(l); o.groupId = null; if (!i) { o.opacity = 1; o.blend = 'source-over'; delete o.clip; } delete o.anim; return o; });
    alone.background = { type: 'color', color: 'transparent' };
    ['maker', 'collage', 'carousel', 'anim'].forEach(function (k) { delete alone[k]; });
    return c.hiddenRender(alone, s, { includeBackground: false }).then(function (cv) {
      var mask = coverMask(d, u.over, s), hit = canvasOf(cv.width, cv.height), x = hit.getContext('2d'), b;
      x.drawImage(cv, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(mask, 0, 0, cv.width, cv.height);
      var touched = inked(hit, 2);
      letGo(hit);
      if (!touched) { letGo(mask); letGo(cv); return null; }
      x = cv.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-out';
      x.drawImage(mask, 0, 0, cv.width, cv.height);
      letGo(mask);
      b = inked(cv, 24);   /* (the soft edge of a cover the size of the layer is not a visible part) */
      if (!b) { letGo(cv); return []; }
      var part = cutTo(cv, b);
      letGo(cv);
      return keep(c, part, 'visible-part-redacted', 'image/png').then(function (m) { return [pictureLayer(c, base, m, b, s, 'Visible part')]; });
    });
  }
  /* A Pixelate or Blur cover as the picture it shows; a Box as a plain shape. */
  function flatCover(c, d, r, s) {
    if (r.redact.mode === 'solid') {
      var o = copy(r);
      o.fill = { type: 'solid', color: r.redact.color || '#17131F' }; o.stroke = null; o.opacity = 1; o.blend = 'source-over'; o.shadow = null;
      delete o.redact;
      if (!/^Hidden part\b/.test(o.name || '')) o.name = 'Hidden part';
      return Promise.resolve(o);
    }
    var upTo = copy(d);
    upTo.layers = upTo.layers.slice(0, d.layers.indexOf(r) + 1);
    delete upTo.anim;
    return c.hiddenRender(upTo, s, {}).then(function (cv) {
      var mask = coverMask(d, [r], s), x = cv.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(mask, 0, 0, cv.width, cv.height);
      letGo(mask);
      var b = inked(cv, 2);
      if (!b) { letGo(cv); return null; }
      var part = cutTo(cv, b);
      letGo(cv);
      return keep(c, part, 'hidden-part-redacted', 'image/png').then(function (m) {
        var l = pictureLayer(c, { groupId: r.groupId, locked: r.locked }, m, b, s, /^Hidden part\b/.test(r.name || '') ? r.name : 'Hidden part');
        l.id = r.id;
        return l;
      });
    });
  }
  function bakeBackground(c, d, covers, s) {
    var alone = copy(d);
    alone.layers = [];
    ['maker', 'collage', 'carousel', 'anim'].forEach(function (k) { delete alone[k]; });
    return c.hiddenRender(alone, s, {}).then(function (cv) {
      var x = cv.getContext('2d'), a = x.getImageData(0, 0, 1, 1).data[3];
      covers.forEach(function (r) { x.save(); x.globalCompositeOperation = 'source-over'; x.setTransform(cv.width / d.width, 0, 0, cv.height / d.height, 0, 0); LE.Scene.paintRedact(x, r, { pageW: d.width, pageH: d.height }); x.restore(); });
      return keep(c, cv, 'page-photo-redacted', a === 255 ? 'image/jpeg' : 'image/png').then(function (m) { return { type: 'image', src: m.id, fit: 'cover' }; });
    });
  }

  /* --- one page: { doc, touched: [ids], photos, fields: [keys] } or null when it has no covers --- */
  function hidePage(c, d) {
    var u = under(d), s = scaleFor(c, d), swap = {}, touched = [], photos = 0, bg = null, jobs = Promise.resolve();
    if (!u.covers.length) return Promise.resolve(null);
    var next = function (fn) { jobs = jobs.then(fn).then(function (v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 0); }); }); };   /* one at a time, the page answers in between */
    u.covers.forEach(function (r) { next(function () { return flatCover(c, d, r, s).then(function (l) { swap[r.id] = l ? [l] : []; }); }); });
    u.units.forEach(function (x) {
      next(function () {
        var mine = x.layers.map(function (l) { return l.id; });
        if (x.kind === 'hidden') { swap[mine[0]] = []; touched.push(mine[0]); return null; }
        if (x.kind === 'photo') return bakePhoto(c, x.layers[0], x.over).then(function (l) { swap[l.id] = [l]; touched.push(l.id); photos++; });
        return leftOver(c, d, x, s).then(function (list) {
          if (!list) return;
          mine.forEach(function (id, i) { swap[id] = i ? [] : list; touched.push(id); });
        });
      });
    });
    if (u.background) next(function () { return bakeBackground(c, d, u.covers, s).then(function (b) { bg = b; photos++; }); });
    return jobs.then(function () {
      var out = copy(d), by = {}, gone = {}, fields = [];
      out.layers = [].concat.apply([], out.layers.map(function (l) { return swap[l.id] || [l]; }));
      if (bg) out.background = bg;
      d.layers.forEach(function (l) { by[l.id] = l; });
      touched.forEach(function (id) { for (var g = by[id] && by[id].groupId; g && !gone[g]; g = by[g] && by[g].groupId) gone[g] = 1; });
      out.layers.forEach(function (l) {   /* a chart or table is redrawn from its data, and its name can be its title */
        if (l.type === 'group' && gone[l.id]) { if (l.chart) { delete l.chart; l.name = 'Group'; } }
      });
      for (var n = -1; n !== out.layers.length;) {   /* empty groups go, from the inside out */
        n = out.layers.length;
        out.layers = out.layers.filter(function (l) { return l.type !== 'group' || out.layers.some(function (k) { return k.groupId === l.id; }); });
      }
      if (touched.length) delete out.maker;   /* the form a maker page was filled in with */
      if (out.collage && touched.some(function (id) { return by[id].slot && (swap[id] || []).every(function (l) { return !l.slot; }); })) delete out.collage;
      if (out.values && touched.length) {
        var words = JSON.stringify(out.layers);
        Object.keys(out.values).forEach(function (k) { if (words.indexOf('{{' + k) < 0 && JSON.stringify(d.layers).indexOf('{{' + k) >= 0) { delete out.values[k]; fields.push(k); } });
        if (!Object.keys(out.values).length) delete out.values;
      }
      return { doc: out, touched: touched, photos: photos, fields: fields, background: !!bg };
    });
  }

  function forgetCopies(c, res) {
    var p = c.S.project, st = (p.meta && p.meta.studio) || {}, used = {}, gone = [];
    p.sizeHistory = [];
    st.anchor = null;
    res.forEach(function (r) {
      if (!r) return;
      r.touched.forEach(function (id) { ['fx', 'qr', 'icons'].forEach(function (k) { if (st[k]) delete st[k][id]; }); });
      if (Array.isArray(st.variables)) st.variables = st.variables.filter(function (v) { return r.fields.indexOf(v.key) < 0 || JSON.stringify(p.pages).indexOf('{{' + v.key) >= 0; });
    });
    if (st.baseId && !p.pages.some(function (pg) { return pg.layers.some(function (l) { return l.id === st.baseId; }); })) { st.baseId = null; c.S.baseId = null; }
    idsIn([p.pages, p.meta]).forEach(function (id) { used[id] = 1; });
    Object.keys(p.assets || {}).forEach(function (id) {
      if (used[id]) return;
      delete p.assets[id];
      gone.push(id);
    });
    idsIn(p.pages).forEach(function (id) { if (!p.assets[id] && c.mem[id] && c.mem[id].meta) p.assets[id] = c.mem[id].meta; });
    c.scene._clipboard = [];
    if (c.pages && c.pages.wipe) c.pages.wipe();
    else { var h = c.scene._hist; h.undo = []; h.redo = []; h.uSel = []; h.rSel = []; h.base = null; h.key = null; c.onHistory({ canUndo: false, canRedo: false }); }
    if (window.LEAgent && LEAgent.forget) LEAgent.forget();
    c.S.pageThumbs = {};
    gone.forEach(function (id) { delete c.mem[id]; if (c.scene.removeAsset) c.scene.removeAsset(id); });
    return gone;
  }
  /* The list picture, drawn from the design as it is now. */
  function newThumb(c) {
    var p = c.S.project, d = c.doc();
    return c.hiddenRender(d, Math.min(1, 360 / Math.max(d.width, d.height)), { small: true }).then(function (cv) {
      var x = cv.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);   /* paper: a JPEG has no see-through */
      return LE.toBlob(cv, 'image/jpeg', 0.8).then(function (b) { letGo(cv); c.S.thumbs[p.id] = b; return LE.project.setThumb(p.id, b); });
    });
  }
  /* → { baked: layers and backgrounds changed, assets: [new], dropped: [photos no longer in the design], shared: how many of those another
     design still uses }, or { baked: 0, error } with nothing changed. */
  function hideForGood(c) {
    if (HIDE.busy || !c.S.project) return Promise.resolve({ baked: 0, error: true });
    if (c.scene._commitEdit) c.scene._commitEdit(true);
    if (c.modes && c.modes.active && c.modes.active()) c.modes.leave(null, 'done');
    HIDE.busy = true;
    c.syncProject();
    var p = c.S.project, before = JSON.stringify(p.pages), had = Object.keys(p.assets), res = [], sel = c.sel();
    var ready = [c.ensureAssets(LE.project.assetIds(p)), LE.modules && LE.modules.need && !LE.redactFx && /"mode":"(pixelate|blur)"/.test(before) ? LE.lazy ? LE.lazy(redactSrc()) : null : null];
    var work = Promise.all(ready).then(function () {
      return p.pages.reduce(function (q, pg) { return q.then(function () { return hidePage(c, copy(pg)); }).then(function (r) { res.push(r); }); }, Promise.resolve());
    }).then(function () {
      c.syncProject();
      if (c.S.project !== p || c.S.preview || JSON.stringify(p.pages) !== before) throw new Error('The design was changed in the meantime. Nothing was hidden yet. Please try again.');
      p.pages.forEach(function (pg, i) { if (res[i]) { var o = res[i].doc; Object.keys(pg).forEach(function (k) { if (!(k in o) || k === 'layers' || k === 'background') delete pg[k]; }); Object.assign(pg, o); } });
      var gone = null;
      if (res[p.activePage]) c.replaceDoc(p.pages[p.activePage], false);
      c.syncProject();
      gone = forgetCopies(c, res);
      c.scene.select(sel.filter(function (id) { return c.scene.layer(id); }));
      c.markDirty();
      c.S.lastSnap = Date.now();   /* no version while the old ones go */
      var id = p.id, t0 = Date.now(), note = '', shared = [];
      return c.saveNow().then(function () {
        if (c.S.noSave) return null;   /* an agent session without a store */
        if (!c.S.savedAt || c.S.savedAt.id !== p.id || c.S.savedAt.t < t0) {   /* the store refused: what is saved is still the old design */
          note = 'Hidden for good on this page, but it could not be saved. The saved design still has what is underneath. Free some space, then make any change to save it.';
          return null;
        }
        if (p.id !== id) note = 'Hidden for good in this copy. The design in your other tab still has what is underneath.';
        return LE.project.forget(p.id, gone).then(function (left) { shared = left; return newThumb(c); });
      }).then(function () {
        return {
          baked: res.reduce(function (n, r) { return n + (r ? r.touched.length + (r.background ? 1 : 0) : 0); }, 0),
          assets: Object.keys(p.assets).filter(function (id) { return had.indexOf(id) < 0; }), dropped: gone, shared: shared.length, note: note
        };
      }, function () {   /* the design is changed and saved, the tidying after it was not finished */
        return { baked: 1, assets: [], dropped: gone, shared: 0, note: 'Hidden for good in this design, but its earlier versions could not all be deleted. Delete them in Version history.' };
      });
    });
    return work.then(function (r) {
      HIDE.busy = false;
      if (c.renderPanel && c.S.panel === 'redact') c.renderPanel(true);
      c.renderToolbar();
      c.toast(r.note ? r.note : 'Hidden for good' + (r.shared ? '. Another design of yours still uses the original photo.' : ''), r.note ? { ms: 12000 } : undefined);
      return r;
    }, function (err) {
      HIDE.busy = false;
      c.toast((err && err.message) || 'Could not hide it for good. Nothing was changed.');
      return { baked: 0, error: true };
    });
  }
  function redactSrc() {
    var me = document.querySelector('script[src*="le-studio-privacy.js"]');
    return me ? me.src.replace(/le-studio-privacy\.js/, 'le-redact.js') : '../assets/js/le-redact.js';
  }
  function confirmBake(c) {
    var pl = plan(c), body = c.h('<div class="sxp-confirm"></div>');
    var say = function (t, cls) { var p = document.createElement('p'); p.textContent = t; if (cls) p.className = cls; body.appendChild(p); return p; };
    if (pl.under) {
      say('What is under your covers is removed from this design: ' + pl.what + '. The part of an item that still shows stays, as a picture or in its photo.');
      say('This cannot be undone. The Undo steps, the earlier versions and the photos this design does not show are deleted too, because they can hold what you hid.');
      say('Need the original later? Choose Cancel, make a copy of the design first, and keep that copy to yourself.', 'sxp-muted');
    } else say('Nothing is under a cover in this design yet.');
    var row = c.h('<div class="sxp-confirm-row"><button type="button" class="btn btn-ghost">Cancel</button><button type="button" class="btn sxp-danger">Hide for good</button></div>');
    row.firstChild.onclick = function () { c.closeModal(); };
    row.lastChild.disabled = !pl.under;
    row.lastChild.onclick = function () {
      var b = row.lastChild;
      if (b.disabled) return;
      b.disabled = true; b.textContent = 'Hiding…'; b.setAttribute('aria-busy', 'true');
      row.firstChild.hidden = true;
      hideForGood(c).then(function () { if (row.isConnected) c.closeModal(); });
    };
    body.appendChild(row);
    c.openModal('Hide for good?', body);
  }
  /* After undo, a photo that was dropped from the project comes back: put its record back too. */
  function restoreAssets(c) {
    var p = c.S && c.S.project;
    if (!p || !p.assets) return;
    var d = c.doc();
    (d.layers || []).forEach(function (l) {
      if (l.type === 'image' && l.src && !p.assets[l.src] && c.mem[l.src] && c.mem[l.src].meta) p.assets[l.src] = c.mem[l.src].meta;
    });
  }

  /* ---------- Panel ---------- */
  function honesty(c, pl) {
    var done = !pl.covers && pl.done > 0;
    var n = c.h('<div class="sxp-honest"><p><b>Downloads are safe.</b> ' + (done ? 'Nothing is left under the parts you hid.' : 'Nothing under a cover is in a picture, a PDF or a video you download.') + '</p><p></p></div>');
    n.lastChild.innerHTML = done ? '<b>The design is safe to share too.</b> What was under the hidden parts is gone from the saved design, its earlier versions and its Undo steps.' :
      pl.under ? '<b>The saved design still has what is underneath.</b> Before you share the design file or a template link, use Hide for good.' :
      '<b>The saved design keeps what you cover.</b> Before you share the design file or a template link, use Hide for good.';
    return n;
  }
  /* "Before you share": what is true of the design as it is now. Drawn again after a change, without the rest of the panel. */
  function stateRow(c, box) {
    box = box || (c.S.panel === 'redact' && c.E.panelBody.querySelector('.sxp-before'));
    if (!box || !c.S.project) return;
    var pl = plan(c), here = redactions(c).length, had = box.contains(document.activeElement);
    box.textContent = '';
    box.appendChild(honesty(c, pl));
    var b = c.h('<button type="button" class="btn sx-block sxp-bake" data-cmd="redactBake">' + c.ic('bake') + '<span>Hide for good</span></button>');
    b.disabled = !pl.under;
    box.appendChild(b);
    var st = document.createElement('p');
    st.className = 'sxp-muted sxp-state';
    st.textContent = pl.covers ? plural(here, 'hidden part') + ' on this page' + (pl.covers > here ? ', ' + pl.covers + ' in the design' : '') + (pl.under ? ', over ' + pl.what + '.' : ', with nothing underneath.') :
      pl.done ? plural(pl.done, 'part') + (pl.done === 1 ? ' is' : ' are') + ' hidden for good.' : 'Nothing is hidden in this design yet.';
    box.appendChild(st);
    if (had && !b.disabled) b.focus({ preventScroll: true });
  }
  function addButtons(c) {
    var g = c.h('<div class="sxp-modes" role="group" aria-label="Hide something"></div>');
    [['solid', 'Box', 'rbox', 'Safest for text'], ['pixelate', 'Pixelate', 'rpix', 'Faces, plates'], ['blur', 'Blur', 'rblur', 'Faces, backgrounds']].forEach(function (m) {
      var b = c.h('<button type="button" class="sxp-mode" data-mode="' + m[0] + '" data-le-help="redact.' + m[0] + '">' + c.ic(m[2]) + '<b>' + m[1] + '</b><small>' + m[3] + '</small></button>');
      b.onclick = function () { if (DRAW && DRAW.mode === m[0]) stopDraw(); else startDraw(c, m[0]); };   /* a second click stops */
      g.appendChild(b);
    });
    return g;
  }
  /* Nothing on the page yet: one clear way in, not tools that cannot work. */
  function nothingToHide(c) {
    if (!c.S.project) return true;
    var bg = c.doc().background || {};
    return !c.scene.layers().length && !(bg.type === 'image' && bg.src);
  }
  function emptyPanel(c, body) {
    var n = c.h('<div class="sxp-empty" data-le-help="redact.entry"><h3>Open a photo to hide parts of it</h3><p>Cover a face, a number plate, a name or an ID number before you share the photo.</p>' +
      '<button type="button" class="btn btn-primary sxp-open" data-cmd="openPhoto">' + c.ic('image') + '<span>Open a photo</span></button>' +
      '<p class="sxp-muted">Hiding something in a PDF? <a href="' + ((document.documentElement.getAttribute('data-root') || '') + 'redact-pdf/') + '">Open PDF redaction</a></p></div>');
    body.appendChild(n);
  }
  P.redact = {
    title: 'Hide parts', eyebrow: 'Privacy',
    render: function (c, body) {
      if (nothingToHide(c)) { emptyPanel(c, body); return; }
      var l = selRedact(c);
      if (l) {
        var r = l.redact;
        var s1 = c.ui.section('This hidden part');
        s1.setAttribute('data-le-help', 'redact.' + r.mode);
        var b1 = s1.querySelector('.sx-sec-body');
        b1.appendChild(c.ui.seg(MODES, r.mode, function (v) { setRedact(c, l.id, { mode: v }); c.renderPanel(true); }, 'sx-seg-fill sxp-seg'));
        var tip = document.createElement('p');
        tip.className = 'sxp-tip' + (r.mode === 'solid' ? '' : ' is-warn');
        tip.textContent = r.mode === 'solid' ? 'A solid box is the safest choice for text, numbers and plates.' : 'Good for faces. For text and numbers, a solid Box is safer.';
        b1.appendChild(tip);
        if (r.mode !== 'solid') {
          var eff = Math.round(LE.Scene.redactSize(l));
          b1.appendChild(hpp(c.ui.slider({
            label: r.mode === 'blur' ? 'Blur strength' : 'Block size', min: 0, max: 200, step: 2, value: r.amount, reset: 0,
            fmt: function (v) { return v ? v + ' px' : 'Auto (' + eff + ' px)'; },
            onInput: function (v, key) { var cur = c.scene.layer(l.id); if (!cur) return; c.scene.update(l.id, { redact: Object.assign({}, cur.redact, { amount: v }) }, { coalesce: key }); },
            onEnd: function () { if (c.markDirty) c.markDirty(); }
          }), 'redact.strength'));
          var fl = document.createElement('p');
          fl.className = 'sxp-muted';
          fl.textContent = 'Values below the safe minimum for this size are raised automatically.';
          b1.appendChild(fl);
        } else {
          var sw = c.h('<div class="sxp-inks" role="group" aria-label="Box colour"></div>');
          INKS.forEach(function (ink) {
            var b = c.h('<button type="button" class="sxp-ink" aria-label="Box colour ' + ink + '" aria-pressed="' + (ink.toLowerCase() === String(r.color).toLowerCase()) + '"><i style="background:' + ink + '"></i></button>');
            b.onclick = function () { setRedact(c, l.id, { color: ink }); c.renderPanel(true); };
            sw.appendChild(b);
          });
          b1.appendChild(sw);
        }
        b1.appendChild(c.ui.seg([['rect', 'Rectangle', 'rect'], ['ellipse', 'Oval', 'oval']], l.shape === 'ellipse' ? 'ellipse' : 'rect', function (v) { c.scene.update(l.id, { shape: v }); if (c.markDirty) c.markDirty(); }, 'sx-seg-fill sxp-seg'));
        body.appendChild(s1);
      }
      var s2 = c.ui.section(l ? 'Add another' : 'Hide something');
      var b2 = s2.querySelector('.sx-sec-body');
      b2.appendChild(addButtons(c));
      var hint = document.createElement('p');
      hint.className = 'sxp-muted';
      hint.textContent = 'Pick one, then drag over a face, a plate, a name or a number. Tap instead of dragging to drop a box.';
      b2.appendChild(hint);
      body.appendChild(s2);
      var s3 = c.ui.section('Before you share');
      s3.setAttribute('data-le-help', 'redact.bake');
      var b3 = s3.querySelector('.sx-sec-body');
      b3.appendChild(c.h('<div class="sxp-before"></div>'));
      body.appendChild(s3);
      stateRow(c, b3.querySelector('.sxp-before'));
    }
  };

  function hpp(n, id) { if (n && n.setAttribute) n.setAttribute('data-le-help', id); return n; }

  /* ---------- Entry points ---------- */
  var OLD_EL = P.elements;
  if (OLD_EL && typeof OLD_EL.render === 'function') {
    P.elements = Object.assign({}, OLD_EL, {
      render: function (c, body, o) {
        OLD_EL.render.call(OLD_EL, c, body, o);
        var card = c.h('<div class="sxp-entry"><div class="sxp-entry-text" data-le-help="redact.entry"><b>Hide parts</b><small>Hide faces, plates, names and numbers before you post</small></div></div>');
        card.appendChild(addButtons(c));
        /* The Elements home keeps a place for it under the categories (le-studio-elements.js); a category hides it. */
        var slot = body.querySelector('[data-el-slot="tools"]');
        var bar = body.querySelector('.sx-sticky');
        if (slot) slot.appendChild(card);
        else if (bar && bar.nextSibling) body.insertBefore(card, bar.nextSibling); else body.appendChild(card);
      }
    });
  }
  CMDS.redactStart = function (c, arg, el) { if (DRAW && el && el.closest && el.closest('#sx-tool')) { stopDraw(); return; } startDraw(c, arg || null); };
  CMDS.redactAdd = function (c, arg) { addRedact(c, defaultBox(c), arg || lsGet('le-redact-mode', 'solid')); };
  CMDS.redactMode = function (c, arg) { var l = selRedact(c); if (l) setRedact(c, l.id, { mode: arg }); };
  CMDS.redactShape = function (c) { var l = selRedact(c); if (l) { c.scene.update(l.id, { shape: l.shape === 'ellipse' ? 'rect' : 'ellipse' }); if (c.markDirty) c.markDirty(); } };
  CMDS.redactPanel = function (c) { c.openPanel('redact'); };
  CMDS.redactBake = function (c) { confirmBake(c); };

  hook('init', function (c) { Object.keys(ICONS).forEach(function (k) { if (c.I && !c.I[k]) c.I[k] = ICONS[k]; }); });
  hook('toolbar-add', function (c, kind) {
    if (kind !== 'image') return '';
    return '<span class="sx-tb-sep" aria-hidden="true"></span>' + tbtn(c, 'redactStart', 'redact', 'Redact', { text: true, title: 'Blur, pixelate or box out part of the photo' });
  });
  hook('toolbar', function (c, kind, l) {
    if (kind !== 'shape' || !isRedact(l)) return null;
    var r = l.redact;
    var sep = '<span class="sx-tb-sep" aria-hidden="true"></span>';
    return '<span class="sx-tb-label sxp-tb-label">' + c.ic('redact') + 'Hidden part</span>' +
      MODES.map(function (m) { return tbtn(c, 'redactMode:' + m[0], m[0] === 'solid' ? 'rbox' : m[0] === 'pixelate' ? 'rpix' : 'rblur', m[1], { text: true, pressed: r.mode === m[0] }); }).join('') + sep +
      tbtn(c, 'redactShape', l.shape === 'ellipse' ? 'rect' : 'oval', l.shape === 'ellipse' ? 'Make it a rectangle' : 'Make it an oval') +
      tbtn(c, 'redactPanel', 'adjust', 'Strength and colour', { text: true, title: 'Strength, colour and Hide for good' }) + sep +
      tbtn(c, 'dup', 'copy', 'Duplicate (Ctrl+D)') + tbtn(c, 'del', 'trash', 'Delete (Del)') + sep +
      tbtn(c, 'redactBake', 'bake', 'Hide for good', { text: true });
  });
  hook('escape', function () { return stopDraw(); });
  hook('page', function () { stopDraw(); });
  hook('history', function (c) { restoreAssets(c); });
  hook('change', function (c) { if (c.S.panel === 'redact' && !HIDE.busy) { clearTimeout(HIDE.t); HIDE.t = setTimeout(function () { stateRow(c); }, 250); } });
  hook('select', function (c) { if (c.S.panel === 'redact' && c.renderPanel) c.renderPanel(true); });

  /* ---------- Apps → Metadata: privacy summary and a link to the full check ---------- */
  function loadPrivacy() {
    if (LE.privacy) return Promise.resolve(LE.privacy);
    if (loadPrivacy.p) return loadPrivacy.p;
    var me = document.querySelector('script[src*="le-studio-privacy.js"]');
    var src = me ? me.src.replace(/le-studio-privacy\.js.*$/, 'le-privacy.js') : '../assets/js/le-privacy.js';
    loadPrivacy.p = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { if (LE.privacy) res(LE.privacy); else rej(new Error('not loaded')); };
      s.onerror = function () { loadPrivacy.p = null; rej(new Error('not loaded')); };
      document.head.appendChild(s);
    });
    return loadPrivacy.p;
  }
  var OLD_APPS = P.apps;
  if (OLD_APPS && typeof OLD_APPS.render === 'function') {
    P.apps = Object.assign({}, OLD_APPS, {
      render: function (c, body, o) {
        OLD_APPS.render.call(OLD_APPS, c, body, o);
        if (!o || o.app !== 'metadata') return;
        var img = c.targetImage && c.targetImage();
        var box = c.h('<div class="sxp-meta"></div>');
        body.appendChild(box);
        var link = c.h('<a class="btn btn-ghost sx-block sxp-link" href="../photo-privacy/" target="_blank" rel="noopener">' + c.ic('shield') + '<span>Open the photo privacy check</span></a>');
        if (!img || !img.src) { box.appendChild(link); return; }
        Promise.all([loadPrivacy(), LE.project.getAsset(img.src)]).then(function (pair) {
          if (!pair[1]) throw new Error('missing');
          return pair[0].inspect(pair[1]);
        }).then(function (rep) {
          var sum = document.createElement('p');
          sum.className = 'sxp-sum';
          sum.textContent = rep.summary;
          box.appendChild(sum);
          var chips = c.h('<div class="sxp-chips"></div>');
          rep.groups.forEach(function (g) {
            if (g.id === 'file') return;
            var n = g.items.filter(function (i) { return !i.derived; }).length;
            if (!n) return;
            var chip = document.createElement('span');
            chip.className = 'sxp-chip';
            chip.textContent = g.title + ' · ' + n;
            chips.appendChild(chip);
          });
          if (chips.childNodes.length) box.appendChild(chips);
          box.appendChild(link);
        }).catch(function () { box.appendChild(link); });
      }
    });
  }

  window.LEStudioPrivacy = {
    add: function (box, mode, shape) { return addRedact(window.LEStudio, box || defaultBox(window.LEStudio), mode, shape); },
    set: function (id, patch) { setRedact(window.LEStudio, id, patch || {}); },
    startDraw: function (mode) { startDraw(window.LEStudio, mode); },
    stopDraw: stopDraw,
    drawing: function () { return !!DRAW; },
    /* photos: layers of this page a cover lies over; background: this page's photo background is covered; covers, under
       and what: the whole design. */
    plan: function () { var c = window.LEStudio, p = plan(c), d = c.doc(); return { photos: under(d).units.filter(function (u) { return u.kind === 'photo'; }).map(function (u) { return u.layers[0].id; }), background: under(d).background, covers: p.covers, under: p.under, what: p.what }; },
    bake: function () { return hideForGood(window.LEStudio); },
    confirmBake: function () { confirmBake(window.LEStudio); },
    redactions: function () { return redactions(window.LEStudio); }
  };
})();
