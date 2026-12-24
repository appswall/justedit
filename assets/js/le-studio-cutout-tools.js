/* JustEdit: "Precise tools" for the subject cut-out (loaded on first use from the Remove background panel).
 *
 * The same engine as agent mode (assets/js/le-cutout-kit.js), so a person gets what an agent gets:
 *   Objects   the photo's people and things are found (LE.detect, in its worker) and outlined; tap one, or drag a box round
 *             anything else, then Keep or Remove: the cut-out model runs on that object only and it is added to the cut-out
 *             or taken out of it (LEStudioCutout.run with "combine"); one undo step each
 *   Outline   click points (click the first point or press Enter to close) or drag a lasso; keep or remove; feather
 *   Box       drag a box around the subject; the model runs on that region only (sharper, nothing outside is kept)
 *   Hints     tap + on the subject and − on things that are not; the model runs first when there is no cut-out yet
 *   Colour    tap the backdrop; tolerance; only the joined area (contiguous) or that colour everywhere
 *   Edges     shift (contract / expand), smooth, "Refine hair" (colour-model edge matting), "Clean colour" (decontaminate)
 *   Brush     switches to Refine (le-studio-cutout.js: brush, pen, lasso, magic on one working mask)
 *   Crop      ratio presets around the middle, or the studio's crop handles
 * Every Apply is one undo step. The view shows removed areas tinted red with the edge in cyan, or the subject on a
 * checkerboard, or the plain design. The tools are the studio mode 'cutout-tools' (LEStudioModes): the mode bar's Done applies
 * a ready draft and leaves, Cancel and Esc leave and drop an unapplied draft (applied steps stay, each one undo step).
 *
 * Phones and other touch screens: every tool works with one finger (tap, or draw), two fingers zoom and move the photo, and
 * the controls sit in a dock under the photo (the toolbar's own place, grown to two rows: a line of help, the Tool menu and
 * the tool's labelled options, then Preview, Undo and Apply), so nothing lies over the photo.
 *
 * window.LEStudioCutoutTools: objects() · pick(i) · objectBox(box) · objectPoint(i) · objectApply('keep' | 'remove') · findObjects()
 *   · open(layerId, tool?) · close() · finish() (apply a ready draft, then close) · state() · apply() · set({ tool, box, mode, sign, feather, tolerance, contiguous, shift, smooth, view })
 *   · click(x, y) (page units, for tests and keyboard users) · points()
 */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  var K = function () { return LE.cutoutKit; };
  var T = null;
  var ICONS = {
    pen: '<path d="M4 20l1.2-4.6L15.6 5a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z"/><path d="M13.5 7l3.5 3.5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/>',
    boxsel: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    droplet: '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/>',
    cxObjects: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M10.2 9.2l5.3 2.6-2.3.8-.9 2.3z"/>'
  };
  var TOOLS = [['outline', 'Outline', 'pen'], ['box', 'Box', 'boxsel'], ['hints', 'Hints', 'target'], ['color', 'Colour', 'droplet'], ['edges', 'Edges', 'soft'], ['brush', 'Brush', 'brush'], ['crop', 'Crop', 'crop'], ['objects', 'Objects', 'cxObjects']];
  /* The order on screen (the number keys keep the order above), and one plain line each for the phone's Tool menu. */
  var SHOWN = ['objects', 'outline', 'box', 'hints', 'color', 'edges', 'brush', 'crop'].map(function (k) { return TOOLS.filter(function (t) { return t[0] === k; })[0]; });
  var ABOUT = { objects: 'Tap a person or thing to keep or remove it', outline: 'Draw round what to keep or remove', box: 'Draw a box round the subject', hints: 'Mark what is the subject and what is not',
    color: 'Remove a backdrop colour', edges: 'Tidy hair and edges', brush: 'Paint parts back in or out', crop: 'Trim the photo' };
  var DETECT = (function () { var s = document.querySelector('script[src*="le-studio-cutout-tools.js"]'); return s ? s.src.replace(/le-studio-cutout-tools\.js.*$/, 'le-detect.js') : '../assets/js/le-detect.js'; })();
  function mq(q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } }
  function coarse() { return mq('(pointer: coarse)') || (mq('(hover: none)') && 'ontouchstart' in window); }
  /* The dock: phones, and a touch screen too short for a bar over the photo (a phone on its side). */
  function docked(c) { return !!(c && c.isPhone && c.isPhone()) || (coarse() && window.innerHeight <= 520); }
  var CSS = (function () { var s = document.querySelector('script[src*="le-studio-cutout-tools.js"]'); return s ? s.src.replace(/assets\/js\/le-studio-cutout-tools\.js.*$/, 'assets/css/studio-cutout-tools.css') : '../assets/css/studio-cutout-tools.css'; })();
  function css() { if (document.querySelector('link[data-sxk]')) return; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = CSS; l.setAttribute('data-sxk', ''); document.head.appendChild(l); }
  function E(code, m, p) { var e = new Error(m); e.code = code; e.path = p; return e; }

  /* Names other places use for a tool (the Remove background editor says lasso / points). */
  var ALIAS = { lasso: 'outline', points: 'hints', colour: 'color', object: 'objects', select: 'objects' };
  function modes(c) { return (c && c.modes) || window.LEStudioModes || null; }
  function open(c, id, tool) {
    c = c || window.LEStudio;
    var l = c && c.L(id);
    if (!l || l.type !== 'image' || !l.src) return false;
    tool = ALIAS[tool] || tool;
    if (LE.fb && LE.fb.kit) LE.fb.kit(function () {});   /* the wave is at hand before Apply (docs/FEEDBACK.md) */
    /* Brush is the Refine mode of the cut-out module. */
    if (tool === 'brush') { if (T) close({ stay: true }); return window.LEStudioCutout ? window.LEStudioCutout.refine(id) : false; }
    if (!TOOLS.some(function (t) { return t[0] === tool; })) tool = 'outline';
    if (T) close({ stay: true });
    /* Refine is the other cut-out mode: keep its work and finish it quietly (no panel jump), then start here. */
    var st = window.LEStudioCutout && window.LEStudioCutout.state();
    if (st && st.brush) window.LEStudioCutout.brush.done({ stay: true });
    var md = modes(c);
    if (md) md.enter('cutout-tools', { label: 'Precise cut-out', icon: 'cutout', hint: hintFor(tool), doneLabel: 'Done', cancelLabel: 'Cancel', enter: false,
      done: function () { finish(); }, cancel: function () { close(); }, history: { can: canStep, go: step } });
    l = c.L(id);
    if (!l) { if (md) md.ended('cutout-tools'); return false; }
    css();
    Object.keys(ICONS).forEach(function (k) { if (c.I && !c.I[k]) c.I[k] = ICONS[k]; });
    T = { c: c, id: id, tool: tool, mode: 'keep', sign: 1, feather: 0, tolerance: 12, contiguous: true, shift: 0, smooth: 0,
      view: 'tint', pts: [], closed: false, box: null, hints: [], sample: null, down: null, busy: false, bmp: null, live: null, panelWas: c.S.panel,
      base: topStep(c), back: 0, ptrs: {}, pinch: null, obj: { status: 'idle', list: [], sel: null, custom: null, msg: '', note: '', need: null } };
    mount(c);
    bindZoom(c);
    if (docked(c) && c.S.panel) c.closePanel();   /* the dock is the controls: the sheet (or the floating panel on a short touch screen) steps aside */
    rebuild();
    c.renderToolbar();
    announce('Precise cut-out tools. ' + help());
    /* the photo fits the room the dock leaves (and the mode bar's place, where the dock holds Done and Cancel) */
    setTimeout(function () { if (T && docked(c) && c.S.autoFit && c.fit && !T.down && !T.pinch) { c.fit(); kfit(); draw(); } }, 80);
    if (tool === 'objects') findObjects();
    return true;
  }
  /* Undo here: the last point or hint first, then the last Apply (a step of the design). Steps from before the tools were
     opened are left alone: one of them could take away the photo being worked on. */
  function topStep(c) { var h = c.scene._hist, n = h && h.undo ? h.undo.length : 0; return n ? h.undo[n - 1] : null; }
  function drawn() { return !!T && ((T.tool === 'outline' && T.pts.length > 0) || (T.tool === 'hints' && T.hints.length > 0) || (T.tool === 'box' && !!T.box) || (T.tool === 'color' && !!T.sample)); }
  function canStep(w) {
    if (!T || T.busy) return false;
    var t = topStep(T.c), h = T.c.scene._hist;
    return w === 'undo' ? drawn() || (t !== null && t !== T.base) : T.back > 0 && h.redo.length > 0;
  }
  function step(w) {
    if (!T) return false;
    if (!canStep(w)) return true;
    if (w === 'undo' && drawn()) {
      if (T.tool === 'outline') { if (T.closed) T.closed = false; else T.pts.pop(); }
      else if (T.tool === 'hints') T.hints.pop();
      else if (T.tool === 'box') T.box = null; else { T.sample = null; T.live = null; }
      refreshBar(); draw();
      return true;
    }
    T.back += w === 'undo' ? 1 : -1;
    return false;   /* the design's own Undo or Redo */
  }
  function close(o) {
    if (!T) return;
    var c = T.c, id = T.id, was = T.panelWas;
    /* the dock goes: the page fits its usual room again (when the view still follows fit) */
    if (docked(c)) setTimeout(function () { if (!T && c.S.autoFit && c.fit && !c.S.pointer) c.fit(); }, 80);
    if (T.ro) T.ro.disconnect();
    if (T.ov) T.ov.remove();
    var r = document.getElementById('sx'); if (r) r.classList.remove('is-cutbrush', 'is-cuttools', 'is-kdock', 'is-kshort');
    T = null;
    var md = modes(c);
    if (md) md.ended('cutout-tools');
    c.renderToolbar();
    if ((o && o.stay) || (c.isPhone() && c.S.panel && c.S.panel !== 'cutout')) return;   /* (another panel was opened meanwhile: it stays) */
    if (c.scene._find(id) && (!c.isPhone() || was === 'cutout')) { c.scene.select([id]); c.openPanel('cutout'); }
    else if (c.S.panel === 'cutout') c.renderPanel(true);
  }
  /* Something Apply would use: a closed outline, a box, hints, a picked colour, or changed edge settings. */
  function ready() {
    if (!T) return false;
    return (T.tool === 'outline' && T.closed && T.pts.length >= 3) || (T.tool === 'box' && !!T.box && T.box.w >= 2 && T.box.h >= 2) ||
      (T.tool === 'hints' && T.hints.length > 0) || (T.tool === 'color' && !!T.sample) || (T.tool === 'edges' && !!(T.shift || T.smooth || T.matte || T.decon));
  }
  /* Done: apply a ready draft (one undo step), then leave. Resolves once closed. */
  function finish(o) {
    if (!T) return Promise.resolve(null);
    var p = ready() && !T.busy ? apply() : Promise.resolve(null);
    return Promise.resolve(p).then(function (r) { close(o); return r; }, function () { close(o); return null; });
  }
  function hintFor(t) {
    return { objects: 'Tap a person or thing · Keep or Remove', outline: 'Click points or drag a lasso · Apply keeps or removes inside', box: 'Drag a box around the subject · Apply', hints: 'Tap + on the subject, − on the rest · Apply',
      color: 'Tap the backdrop colour · Apply', edges: 'Shift, smooth or refine the edge · Apply', crop: 'Pick a shape or use the crop handles' }[t] || '';
  }
  function help() {
    var touch = coarse();
    if (T.tool === 'objects') return objectHelp(touch);
    if (!docked(T.c)) return helpWide();
    if (T.tool === 'outline' && T.closed) return 'Outline closed. Apply ' + (T.mode === 'keep' ? 'keeps' : 'removes') + ' what is inside it.';
    if (T.tool === 'outline') return T.pts.length ? T.pts.length + (T.pts.length === 1 ? ' point' : ' points') + '. Tap to add more, then Close. Or draw round it with one finger.' : 'Draw round the subject with one finger, or tap points round it. Two fingers zoom and move the photo.';
    if (T.tool === 'box') return T.box ? 'Box drawn. Apply cuts out what is inside it.' : 'Draw a box round the subject with one finger, then Apply. Only what is inside the box is kept.';
    if (T.tool === 'color' && T.sample) return 'Colour picked: the red area goes. Change the tolerance, then Apply.';
    if (T.tool === 'hints' && T.hints.length) return T.hints.length + (T.hints.length === 1 ? ' hint' : ' hints') + '. Add more, or Apply.';
    return helpWide();
  }
  function helpWide() {
    return { outline: 'Click points around the subject, or drag a lasso. Click the first point or press Enter to close, then Apply.',
      box: 'Drag a box around the subject, then Apply. Only what is inside the box is kept.',
      hints: 'Tap + on the subject and − on anything that is not, then Apply.', color: 'Tap the backdrop colour to remove, set the tolerance, then Apply.',
      edges: 'Shift, smooth or refine the edge, then Apply.', brush: '', crop: 'Pick a shape, or use the crop handles.' }[T.tool] || '';
  }
  function objectHelp(touch) {
    var O = T.obj, it = picked();
    if (O.need) return 'The background remover is needed once for this: a ' + (O.need.mb || 5) + ' MB download. It runs on this device; your photo is never uploaded.';
    if (O.status === 'finding') return 'Looking for people and things in the photo…';
    if (O.status === 'ask') return 'Finding objects needs a one-time ' + (O.mb || 9.7) + ' MB download. It runs on this device; your photo is never uploaded.';
    if (T.busy) return 'Working on ' + (it ? nameOf(it, true) : 'the cut-out') + '…';
    if (it) return cap(nameOf(it, true)) + ' picked. Keep it in the cut-out, or Remove it.';
    if (O.note) return O.note;
    if (O.status === 'error') return (O.msg || 'The object finder did not start.') + ' You can still ' + (touch ? 'draw' : 'drag') + ' a box round a thing.';
    if (O.status === 'ready' && !O.list.length) return 'No people or things were recognised. ' + (touch ? 'Draw' : 'Drag') + ' a box round what you mean, then Keep or Remove.';
    if (O.status === 'ready') return O.list.length + (O.list.length === 1 ? ' object' : ' objects') + ' found. Tap one, then Keep or Remove. Not outlined? ' + (touch ? 'Draw' : 'Drag') + ' a box round it.';
    return 'Tap a person or thing, then Keep or Remove.';
  }
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function nameOf(it, the) { return it.custom ? (the ? 'your box' : 'Your box') : (the ? 'the ' : '') + (it.label === 'tv' ? 'TV' : the ? it.label : cap(it.label)); }
  function picked() { var O = T && T.obj; return !O || O.sel == null ? null : O.sel === -1 ? O.custom : O.list[O.sel] || null; }
  function announce(t) { var a = T && T.ov && T.ov.querySelector('.sxk-live'); if (a) a.textContent = t; }

  /* ---------- overlay ---------- */
  function mount(c) {
    var ov = document.createElement('div');
    ov.className = 'sxc-brush sxk-ov';
    ov.setAttribute('role', 'application');
    ov.setAttribute('aria-label', 'Precise cut-out: click on the photo');
    ov.tabIndex = 0;
    ov.innerHTML = '<canvas></canvas><p class="sxk-live sx-sr" aria-live="polite"></p><p class="sxk-tip" aria-hidden="true"></p>' +
      '<div class="sxk-act" role="group" aria-label="Cut-out actions"><button type="button" class="btn btn-sm" data-k="undo" aria-label="Undo" title="Undo the last Apply">' + c.ic('undo') + '<span>Undo</span></button>' +
      '<button type="button" class="btn btn-gold btn-sm" data-k="apply">' + c.ic('check') + '<span>Apply</span></button></div>';
    var act = ov.querySelector('.sxk-act');
    act.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    act.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (!b) return; e.stopPropagation(); CMDS.cutk(c, b.getAttribute('data-k')); });
    if (window.ResizeObserver) { T.ro = new ResizeObserver(function () { size(); }); T.ro.observe(ov); }
    c.E.sceneEl.appendChild(ov);
    var root = document.getElementById('sx'); if (root) root.classList.add('is-cutbrush', 'is-cuttools');
    T.ov = ov; T.cv = ov.querySelector('canvas');
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'mousedown', 'dblclick', 'click', 'contextmenu'].forEach(function (t) { ov.addEventListener(t, function (e) { e.stopPropagation(); if (t === 'contextmenu') e.preventDefault(); }); });
    ov.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('.sxk-act')) return; down(e); }); ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', function (e) { if (!T) return; delete T.ptrs[e.pointerId]; T.down = null; T.pan = null; if (Object.keys(T.ptrs).length < 2) T.pinch = null; draw(); });
    ov.addEventListener('wheel', function (e) {
      e.preventDefault(); e.stopPropagation();
      var v = view(), p = local(e), z = Math.max(0.05, Math.min(32, v.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
      c.scene.setView(z, p.x - (p.x - v.panX) / v.zoom * z, p.y - (p.y - v.panY) / v.zoom * z); draw();
    }, { passive: false });
    size();
  }
  function size() { if (!T) return; var r = T.ov.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2); T.cv.width = Math.max(1, Math.round(r.width * d)); T.cv.height = Math.max(1, Math.round(r.height * d)); T.dpr = d; draw(); }
  function view() { return T.c.scene.view(); }
  function local(e) { var r = T.ov.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function toPage(p) { var v = view(); return [(p.x - v.panX) / v.zoom, (p.y - v.panY) / v.zoom]; }
  function toScr(pt) { var v = view(); return { x: v.panX + pt[0] * v.zoom, y: v.panY + pt[1] * v.zoom }; }
  /* Two fingers: their distance, and the point between them. */
  function pinchState() {
    var k = Object.keys(T.ptrs), a = T.ptrs[k[0]], b = T.ptrs[k[1]];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  function down(e) {
    if (!T) return;
    e.preventDefault();
    var touch = e.pointerType === 'touch', p = local(e);
    if (!touch) try { T.ov.focus({ preventScroll: true }); } catch (x) { /* ignore */ }   /* Enter and Backspace act on the outline, not a clicked button */
    try { T.ov.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    T.ptrs[e.pointerId] = p;
    var n = Object.keys(T.ptrs).length;
    /* a second finger: zoom and move the photo; the stroke the first finger began is dropped, not applied */
    if (n === 2) {
      var ps = pinchState(), v = view();
      T.down = null; T.pan = null;
      T.pinch = { d0: ps.d, z0: v.zoom, doc: { x: (ps.mid.x - v.panX) / v.zoom, y: (ps.mid.y - v.panY) / v.zoom } };
      draw(); return;
    }
    if (n > 2 || T.busy) return;
    if (e.button === 1 || (e.button === 2 && T.tool !== 'hints')) { T.pan = { x: p.x, y: p.y, v: view() }; return; }
    T.down = { p: p, lasso: null, neg: e.button === 2 || e.altKey, touch: touch };
  }
  function move(e) {
    if (!T) return;
    var p = local(e);
    if (T.ptrs[e.pointerId]) T.ptrs[e.pointerId] = p;
    if (T.pinch) {
      if (Object.keys(T.ptrs).length < 2) return;
      var ps = pinchState(), z = Math.max(0.05, Math.min(32, T.pinch.z0 * ps.d / T.pinch.d0));
      T.c.scene.setView(z, ps.mid.x - T.pinch.doc.x * z, ps.mid.y - T.pinch.doc.y * z); draw(); return;
    }
    if (T.pan) { T.c.scene.setView(T.pan.v.zoom, T.pan.v.panX + p.x - T.pan.x, T.pan.v.panY + p.y - T.pan.y); draw(); return; }
    T.hover = e.pointerType === 'touch' ? null : p;   /* a finger has no hover: no line from the last point to where it last was */
    var d = T.down, slop = d && d.touch ? 10 : 6;
    if (d && (T.tool === 'box' || T.tool === 'objects')) { if (Math.hypot(p.x - d.p.x, p.y - d.p.y) > slop) d.drag = [toPage(d.p), toPage(p)]; }
    if (d && T.tool === 'outline') {
      if (!d.lasso && Math.hypot(p.x - d.p.x, p.y - d.p.y) > slop) { d.lasso = [toPage(d.p)]; T.pts = []; T.closed = false; }
      if (d.lasso) { var last = toScr(d.lasso[d.lasso.length - 1]); if (Math.hypot(p.x - last.x, p.y - last.y) >= 2) d.lasso.push(toPage(p)); }
    }
    draw();
  }
  function up(e) {
    if (!T) return;
    delete T.ptrs[e.pointerId];
    if (T.pinch) { if (Object.keys(T.ptrs).length < 2) T.pinch = null; T.down = null; return; }
    if (T.pan) { T.pan = null; return; }
    var d = T.down; T.down = null;
    if (!d) return;
    if (T.tool === 'box') {
      if (d.drag) { setBox(d.drag[0], d.drag[1]); announce('Box drawn. Apply cuts out what is inside it.'); }
      draw(); refreshBar(); return;
    }
    if (T.tool === 'objects') {
      if (d.drag) objectBox(d.drag[0], d.drag[1]); else objectTap(toPage(d.p));
      draw(); refreshBar(); return;
    }
    if (d.lasso) { if (d.lasso.length >= 3) { T.pts = d.lasso; T.closed = true; announce('Outline closed with ' + d.lasso.length + ' points. Apply to use it.'); } draw(); refreshBar(); return; }
    click(toPage(d.p), d.neg, d.touch);
  }
  function setBox(a, b) { T.box = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) }; }
  function click(pt, neg, touch) {
    if (!T) return;
    if (T.tool === 'objects') { objectTap(pt); draw(); refreshBar(); return; }
    if (T.tool === 'outline') {
      if (T.closed) { T.pts = []; T.closed = false; }
      var first = T.pts[0] && toScr(T.pts[0]), s = toScr(pt);
      if (first && T.pts.length >= 3 && Math.hypot(s.x - first.x, s.y - first.y) <= (touch ? 26 : 14)) { T.closed = true; announce('Outline closed. Apply to use it.'); }
      else { T.pts.push(pt); announce(T.pts.length + ' points.'); }
    } else if (T.tool === 'hints') {
      T.hints.push({ p: pt, pos: neg ? T.sign < 0 : T.sign > 0 });
      announce((T.hints[T.hints.length - 1].pos ? 'Subject' : 'Not subject') + ' hint ' + T.hints.length + '.');
    } else if (T.tool === 'color') { T.sample = pt; colorLive(); announce('Colour picked. Apply removes it.'); }
    draw(); refreshBar();
  }

  /* ---------- Objects: find, pick, keep or remove ---------- */
  function lay() { return T.c.L(T.id) || T.c.scene._find(T.id); }
  /* A photo box (0…1 over the whole photo) → its four corners on the page. */
  function boxPage(b) { var f = K().frame(lay()); return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(function (n) { return K().nToPage(f, n[0], n[1]); }); }
  function findObjects(o) {
    if (!T || T.obj.status === 'finding') return Promise.resolve(null);
    var c = T.c, id = T.id, O = T.obj, l = c.L(id), mem = l && (c.S.mem || c.mem)[l.src];
    if (!mem || !mem.canvas) { O.status = 'error'; O.msg = 'This photo is still loading.'; refreshBar(); return Promise.resolve(null); }
    O.status = 'finding'; O.msg = ''; O.note = ''; T.busy = true; refreshBar(); draw();
    /* the detector and its model run in le-detect-worker.js; the wave over the photo shows it is working */
    var go = (LE.detect ? Promise.resolve() : LE.lazy(DETECT)).then(function () { return LE.detect.analyze(mem.canvas, { faces: false, minScore: 0.5, confirmed: !!(o && o.confirmed) }); });
    var job = LE.aiWhile ? LE.aiWhile(c, id, 'Finding objects', go).job : go;
    var mine = function () { return T && T.id === id && T.obj === O; };
    return job.then(function (r) {
      if (!mine()) return null;
      var cr = K().frame(c.L(id)).cr, list = [];
      (r.people || []).forEach(function (p) { list.push({ label: 'person', box: p.box, score: p.score }); });
      (r.objects || []).forEach(function (q) { list.push({ label: q.label === 'product' && q.cls ? q.cls : q.label, box: q.box, score: q.score }); });
      /* a "tie" inside a person is nearly always a stripe or a collar, and would take the taps meant for the person */
      list = list.filter(function (it) { return it.label !== 'tie' || !(r.people || []).some(function (p) { var b = it.box, q = p.box, ix = Math.max(0, Math.min(b.x + b.w, q.x + q.w) - Math.max(b.x, q.x)), iy = Math.max(0, Math.min(b.y + b.h, q.y + q.h) - Math.max(b.y, q.y)); return ix * iy > 0.7 * b.w * b.h; }); });
      /* what the crop hides is not offered, nor a speck too small to tap */
      list = list.filter(function (it) { var b = it.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2; return b.w * b.h >= 0.0015 && cx >= cr.x && cx <= cr.x + cr.w && cy >= cr.y && cy <= cr.y + cr.h; });
      list.sort(function (a, b) { return b.score - a.score; });
      list = list.slice(0, 16).sort(function (a, b) { return b.box.w * b.box.h - a.box.w * a.box.h; });   /* drawn large first, so a small one lies on top */
      O.list = list; O.status = 'ready'; O.sel = list.length === 1 ? 0 : null; T.busy = false;
      refreshBar(); draw();
      announce(list.length ? list.length + ' found: ' + list.map(function (it) { return nameOf(it); }).join(', ') + '. Tap one, then Keep or Remove.' : objectHelp(coarse()));
      return list;
    }, function (e) {
      if (!mine()) return null;
      T.busy = false;
      if (e && e.code === 'needs-download') { O.status = 'ask'; O.mb = e.downloadMB; }
      else { O.status = 'error'; O.msg = e && e.code === 'offline' ? 'You are offline, and the object finder is not on this device yet.' : 'The object finder did not start.'; }
      refreshBar(); draw(); announce(objectHelp(coarse()));
      return null;
    });
  }
  /* The smallest outlined object under the point; a second tap on the same spot moves to the next one under it. */
  function objectTap(pt) {
    var O = T.obj, n = K().toN(K().frame(lay()), pt, 'page'), hits = [];
    O.list.forEach(function (it, i) { var b = it.box; if (n[0] >= b.x && n[0] <= b.x + b.w && n[1] >= b.y && n[1] <= b.y + b.h) hits.push(i); });
    hits.sort(function (a, b) { return O.list[a].box.w * O.list[a].box.h - O.list[b].box.w * O.list[b].box.h; });
    var at = hits.indexOf(O.sel);
    O.sel = hits.length ? hits[(at + 1) % hits.length] : null;
    O.custom = null; O.note = ''; O.need = null;
    announce(objectHelp(coarse()));
  }
  function objectBox(a, b) {
    var O = T.obj, pb = K().boxToPhoto(K().frame(lay()), { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) }, 'page', '', null);
    if (!pb) return;
    O.custom = { custom: true, label: 'box', box: pb }; O.sel = -1; O.note = ''; O.need = null;
    announce(objectHelp(coarse()));
  }
  function grow(b, k) {
    var x0 = Math.max(0, b.x - b.w * k), y0 = Math.max(0, b.y - b.h * k), x1 = Math.min(1, b.x + b.w * (1 + k)), y1 = Math.min(1, b.y + b.h * (1 + k));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /* Keep or Remove the picked object: the cut-out model runs on its box only (LEStudioCutout.run: its worker, its download
     rules, the wave over the photo) and the result joins the cut-out. One undo step. A thing the model finds no edge for
     is kept or removed as its whole box, and the person is told. */
  function objectApply(how, o) {
    var it = picked();
    if (!T || T.busy || !it || !window.LEStudioCutout) return Promise.resolve(null);
    var c = T.c, id = T.id, O = T.obj, C = window.LEStudioCutout, keep = how !== 'remove', what = nameOf(it, true);
    var box = grow(it.box, it.custom ? 0 : 0.04), opts = { quiet: true, box: box, maskOnly: true, text: 'Finding ' + what };
    if (o && o.model) { opts.model = o.model; opts.confirmed = true; }
    O.need = null; O.note = ''; T.busy = true; refreshBar(); draw();
    var wholeBox = function () {
      var b = box, has = !!(c.L(id).cutout && c.L(id).cutout.asset);
      var spec = k.specs['cutout.shape']({ units: 'photo', points: [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], mode: keep ? 'keep' : 'remove', combine: keep ? (has ? 'add' : 'replace') : 'subtract' }, '', E);
      return wave(function () { return k.live(c, id, 'cutout.shape', spec); }).then(function (r2) { return done(r2, true); });
    };
    var done = function (r, whole) {
      if (!T || T.id !== id) return r;
      T.busy = false;
      if (r) { O.sel = null; O.custom = null; O.note = (whole ? cap(what) + ' has no clear edge, so the whole box was ' + (keep ? 'kept' : 'removed') + '. Brush tidies it.' : cap(what) + (keep ? ' kept.' : ' removed.')) + ' Tap another, or Done. Undo takes it back.'; }
      refreshBar(); rebuild(); announce(O.note || objectHelp(coarse()));
      return r;
    };
    var k = K(), wave = function (go) { return LE.aiWhile ? LE.aiWhile(c, id, 'Working on the cut-out', go).job : go(); };
    /* the other found objects that share this one's box: their part of it is not this object's (le-cutout-kit.js cutout.object) */
    var others = it.custom ? [] : O.list.filter(function (q) { return q !== it; }).map(function (q) { return { label: q.label, box: q.box }; });
    return C.run(id, opts).then(function (r) {
      if (!T || T.id !== id) return done(null);
      if (r && r.mask) return wave(function () { return k.live(c, id, 'cutout.object', { how: keep ? 'keep' : 'remove', pick: { label: it.label, box: it.box }, others: others }, r.mask); }).then(function (r2) { return r2 ? done(r2) : wholeBox(); });
      var er = C.state().error || {};
      if (er.code === 'needs-download') { O.need = { how: how, mb: er.downloadMB, model: er.model }; return done(null); }
      if (er.code !== 'no-subject') { O.note = er.code === 'offline' ? 'You are offline, and the background remover is not on this device yet.' : 'That did not work, and nothing changed. Try again, or draw a box round it.'; return done(null); }
      return wholeBox();
    }).catch(function () { if (T && T.id === id) { O.note = 'That did not work, and nothing changed.'; } return done(null); });
  }

  /* ---------- the preview: red tint / checkerboard of the committed cut-out ---------- */
  var seq = 0;
  function rebuild() {
    if (!T) return;
    var my = ++seq;
    if (T.view === 'off') { T.bmp = null; draw(); return; }
    K().preview({ id: T.id, show: T.view === 'checker' ? 'checker' : 'tint', max: 1400, canvas: true }).then(function (r) {
      if (!T || my !== seq || !r.ok) return;
      if (r.canvas) { T.bmp = r.canvas; draw(); return; }
      var img = new Image();
      img.onload = function () { if (T && my === seq) { T.bmp = img; draw(); } };
      img.src = r.image;
    });
  }
  function colorLive() {
    /* What Apply would remove, at preview size (the real run is full resolution). */
    if (!T || !T.sample) { if (T) T.live = null; return; }
    var c = T.c, l = c.L(T.id), mem = (c.S.mem || c.mem)[l.src];
    if (!mem || !mem.canvas) return;
    var f = K().frame(l), n = K().toN(f, T.sample, 'page'), ph = mem.canvas, cr = f.cr;
    var s = Math.min(1, 700 / Math.max(ph.width * cr.w, ph.height * cr.h)), w = Math.max(1, Math.round(ph.width * cr.w * s)), h = Math.max(1, Math.round(ph.height * cr.h * s));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(ph, cr.x * ph.width, cr.y * ph.height, cr.w * ph.width, cr.h * ph.height, 0, 0, w, h);
    var img = x.getImageData(0, 0, w, h), d = img.data;
    var sx = Math.max(0, Math.min(w - 1, Math.floor((n[0] - cr.x) / cr.w * w))), sy = Math.max(0, Math.min(h - 1, Math.floor((n[1] - cr.y) / cr.h * h)));
    var j0 = (sy * w + sx) * 4, col = [d[j0], d[j0 + 1], d[j0 + 2]];
    var rem = K().colorRemoval(d, w, h, col, T.tolerance, 0.3, T.contiguous ? [[sx, sy]] : null);
    for (var i = 0; i < rem.length; i++) { d[i * 4] = 255; d[i * 4 + 1] = 36; d[i * 4 + 2] = 48; d[i * 4 + 3] = Math.round(rem[i] * 170); }
    x.putImageData(img, 0, 0);
    T.live = cv;
    draw();
  }
  function frameDraw(x, img) {
    var v = view(), l = T.c.scene._find(T.id);
    if (!l || !img) return;
    x.save();
    x.translate(v.panX + (l.x + l.w / 2) * v.zoom, v.panY + (l.y + l.h / 2) * v.zoom);
    x.rotate((l.rotation || 0) * Math.PI / 180);
    if (l.flipX || l.flipY) x.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
    x.imageSmoothingEnabled = v.zoom * l.w / img.width < 2;
    x.drawImage(img, -l.w / 2 * v.zoom, -l.h / 2 * v.zoom, l.w * v.zoom, l.h * v.zoom);
    x.restore();
  }
  function draw() {
    if (!T || !T.cv) return;
    var x = T.cv.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, T.cv.width, T.cv.height); x.setTransform(T.dpr, 0, 0, T.dpr, 0, 0);
    /* while a touch-up works, the tint steps aside so the working wave over the photo is seen (it lies under this canvas) */
    if (T.bmp && T.tool !== 'crop' && !T.busy) frameDraw(x, T.bmp);
    if (T.live && T.tool === 'color') frameDraw(x, T.live);
    var pts = T.down && T.down.lasso ? T.down.lasso : T.pts;
    if (T.tool === 'outline' && pts.length) {
      x.beginPath();
      pts.forEach(function (pt, i) { var s = toScr(pt); if (i) x.lineTo(s.x, s.y); else x.moveTo(s.x, s.y); });
      if (T.closed) x.closePath(); else if (T.hover && !(T.down && T.down.lasso)) x.lineTo(T.hover.x, T.hover.y);
      if (T.closed) { x.fillStyle = T.mode === 'keep' ? 'rgba(27,127,84,.22)' : 'rgba(180,35,24,.22)'; x.fill(); }
      x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke();
      x.lineWidth = 1.5; x.strokeStyle = T.mode === 'keep' ? '#3DDC97' : '#FF5A6E'; x.stroke();
      if (!(T.down && T.down.lasso) && pts.length < 400) pts.forEach(function (pt, i) { var s = toScr(pt); x.beginPath(); x.arc(s.x, s.y, i === 0 && !T.closed ? 6 : 3.5, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#17131F'; x.stroke(); });
    }
    if (T.tool === 'hints') T.hints.forEach(function (h) {
      var s = toScr(h.p);
      x.beginPath(); x.arc(s.x, s.y, 11, 0, Math.PI * 2); x.fillStyle = h.pos ? '#1B7F54' : '#B42318'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke();
      x.fillStyle = '#fff'; x.fillRect(s.x - 5, s.y - 1.25, 10, 2.5); if (h.pos) x.fillRect(s.x - 1.25, s.y - 5, 2.5, 10);
    });
    if (T.tool === 'color' && T.sample) { var s2 = toScr(T.sample); x.beginPath(); x.arc(s2.x, s2.y, 9, 0, Math.PI * 2); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); x.lineWidth = 1.5; x.strokeStyle = '#17131F'; x.stroke(); }
    if (T.tool === 'objects' && lay()) drawObjects(x);
    var bb = T.tool === 'box' ? (T.down && T.down.drag ? { x: Math.min(T.down.drag[0][0], T.down.drag[1][0]), y: Math.min(T.down.drag[0][1], T.down.drag[1][1]), w: Math.abs(T.down.drag[1][0] - T.down.drag[0][0]), h: Math.abs(T.down.drag[1][1] - T.down.drag[0][1]) } : T.box) : null;
    if (bb) {
      var a0 = toScr([bb.x, bb.y]), a1 = toScr([bb.x + bb.w, bb.y + bb.h]);
      x.fillStyle = 'rgba(23,19,31,.35)';
      x.beginPath(); x.rect(0, 0, T.cv.width / T.dpr, T.cv.height / T.dpr); x.rect(a0.x, a0.y, a1.x - a0.x, a1.y - a0.y); x.fill('evenodd');
      x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeRect(a0.x, a0.y, a1.x - a0.x, a1.y - a0.y);
      x.lineWidth = 1.5; x.setLineDash([6, 4]); x.strokeStyle = '#3DDC97'; x.strokeRect(a0.x, a0.y, a1.x - a0.x, a1.y - a0.y); x.setLineDash([]);
    }
    var tip = T.ov.querySelector('.sxk-tip'); if (tip) tip.textContent = help();
  }
  /* The found objects as outlines with their names; the picked one filled. A box being dragged, and "your box". */
  function drawObjects(x) {
    var O = T.obj, sel = picked(), items = O.list.slice();
    if (O.custom) items.push(O.custom);
    if (T.down && T.down.drag) { var a = T.down.drag[0], b = T.down.drag[1]; items.push({ drag: true, pts: [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]] }); }
    var paint = function (it, on) {
      var pts = (it.pts || boxPage(it.box)).map(toScr);
      x.beginPath(); pts.forEach(function (s, i) { if (i) x.lineTo(s.x, s.y); else x.moveTo(s.x, s.y); }); x.closePath();
      if (on) { x.fillStyle = 'rgba(61,220,151,.24)'; x.fill(); }
      x.lineJoin = 'round'; x.lineWidth = on ? 5 : 4; x.strokeStyle = 'rgba(0,0,0,.55)'; x.stroke();
      x.setLineDash(on || it.drag ? [] : [7, 5]); x.lineWidth = on ? 3 : 2; x.strokeStyle = on || it.drag ? '#3DDC97' : '#fff'; x.stroke(); x.setLineDash([]);
      if (it.drag) return;
      /* the name, on a chip at the box's top left corner (inside the box when it touches the top) */
      var t = nameOf(it), top = pts.reduce(function (m, s) { return Math.min(m, s.y); }, Infinity), left = pts.reduce(function (m, s) { return Math.min(m, s.x); }, Infinity);
      x.font = '600 12px system-ui, -apple-system, "Segoe UI", sans-serif';
      var w = x.measureText(t).width + 14, hh = 22, cw = T.cv.width / T.dpr, cx = Math.max(4, Math.min(cw - w - 4, left)), cy = top - hh - 3 < 4 ? top + 4 : top - hh - 3;
      x.fillStyle = on ? '#1B7F54' : 'rgba(23,19,31,.86)';
      x.beginPath(); if (x.roundRect) x.roundRect(cx, cy, w, hh, 7); else x.rect(cx, cy, w, hh); x.fill();
      x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, cx + 7, cy + hh / 2 + 0.5); x.textBaseline = 'alphabetic';
    };
    items.forEach(function (it) { if (it !== sel) paint(it, false); });
    if (sel) paint(sel, true);
  }

  /* ---------- apply (one undo step each) ---------- */
  function apply() {
    if (!T || T.busy) return Promise.resolve(null);
    var c = T.c, id = T.id, l = c.L(id), k = K(), job;
    var has = !!(l && l.cutout && l.cutout.asset);
    /* the wave over the photo is painted before the work starts (docs/FEEDBACK.md) */
    var live = function (op, spec) { var go = function () { return k.live(c, id, op, spec); }; return LE.aiWhile ? LE.aiWhile(c, id, 'Working on the cut-out', go).job : go(); };
    try {
      if (T.tool === 'outline') {
        if (!T.closed || T.pts.length < 3) { announce('Close the outline first: click the first point or press Enter.'); return Promise.resolve(null); }
        var comb = T.mode === 'keep' ? (has ? 'add' : 'replace') : 'subtract';
        if (T.replace && T.mode === 'keep') comb = 'replace';
        job = live('cutout.shape', k.specs['cutout.shape']({ points: T.pts, mode: T.mode, combine: comb, feather: T.feather }, '', E)).then(function (r) { T.pts = []; T.closed = false; return r; });
      } else if (T.tool === 'box') {
        if (!T.box || T.box.w < 2 || T.box.h < 2) { announce('Drag a box around the subject first.'); return Promise.resolve(null); }
        var pb = k.boxToPhoto(k.frame(l), T.box, 'page', '', E);
        job = window.LEStudioCutout.run(id, { quiet: true, box: pb }).then(function (r) { if (T) T.box = null; return r; });
      } else if (T.tool === 'hints') {
        if (!T.hints.length) { announce('Tap the photo to add hints first.'); return Promise.resolve(null); }
        var s = k.specs['cutout.points']({ positive: T.hints.filter(function (h) { return h.pos; }).map(function (h) { return h.p; }), negative: T.hints.filter(function (h) { return !h.pos; }).map(function (h) { return h.p; }) }, '', E);
        var first = has ? Promise.resolve(true) : window.LEStudioCutout.run(id, { quiet: true });
        job = first.then(function (ok) { return ok ? live('cutout.points', s) : null; }).then(function (r) { T.hints = []; return r; });
      } else if (T.tool === 'color') {
        if (!T.sample) { announce('Tap the backdrop colour first.'); return Promise.resolve(null); }
        job = live('cutout.color', k.specs['cutout.color']({ at: T.sample, tolerance: T.tolerance, contiguous: T.contiguous, feather: T.feather }, '', E)).then(function (r) { T.sample = null; T.live = null; return r; });
      } else if (T.tool === 'edges') {
        if (!has) { announce('Make a cut-out first.'); return Promise.resolve(null); }
        var o = { shift: T.shift, smooth: T.smooth, matte: !!T.matte, decontaminate: !!T.decon, feather: T.feather };
        if (!o.shift && !o.smooth && !o.matte && !o.decontaminate && !o.feather) { var first = 'Move a slider, or tap Refine hair or Clean colour, then Apply.'; announce(first); c.toast(first); return Promise.resolve(null); }
        job = live('cutout.refine', k.specs['cutout.refine'](o, '', E)).then(function (r) { T.matte = false; T.decon = false; return r; });
      } else return Promise.resolve(null);
    } catch (e) { announce(e.message); c.toast(e.message); return Promise.resolve(null); }
    T.busy = true; refreshBar(); draw();
    return job.then(function (r) {
      if (!T) return r;
      T.busy = false; refreshBar(); rebuild();
      announce(r ? 'Applied. Undo is one step.' : 'Nothing changed.');
      return r;
    }, function (e) { if (T) { T.busy = false; refreshBar(); draw(); } c.toast('That did not work: ' + String(e && e.message || e).slice(0, 120)); });
  }
  function setTool(t) {
    if (!T) return;
    var c = T.c, id = T.id;
    /* Brush moves into Refine: a ready draft is applied first, then the tools close and Refine starts on the same photo. */
    if (t === 'brush') { finish({ stay: true }).then(function () { if (window.LEStudioCutout) window.LEStudioCutout.refine(id); }); return; }
    if (t === 'crop0') { close({ stay: true }); c.startCrop(id); return; }
    if (!TOOLS.some(function (q) { return q[0] === t; })) return;
    T.tool = t; T.down = null;
    var md = modes(c);
    if (md && md.update) md.update('cutout-tools', { hint: hintFor(t) });
    refreshBar(); draw(); announce(help());
    if (t === 'objects' && T.obj.status === 'idle') findObjects();
  }
  function refreshBar() {
    if (!T) return;
    T.c.renderToolbar();
    var a = T.ov && T.ov.querySelector('[data-k="apply"]');
    if (a) { a.hidden = T.tool === 'crop' || T.tool === 'objects'; a.disabled = T.busy; a.querySelector('span').textContent = T.busy ? 'Working…' : 'Apply'; }
  }

  /* ---------- toolbar ---------- */
  hook('toolbar', function (c) {
    if (!T) return null;
    function tb(cmd, icon, label, o) {
      o = o || {};
      return '<button type="button" class="sx-tb' + (o.text !== false ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" data-pri="' + (o.pri == null ? 2 : o.pri) + '" aria-label="' + c.esc(label) + '" title="' + c.esc(o.title || label) + '"' + (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (o.popup ? ' aria-haspopup="menu"' : '') + (o.disabled ? ' disabled' : '') + '>' + (icon ? c.ic(icon) : '') + '<span>' + c.esc(o.short || label) + '</span></button>';
    }
    function range(key, label, min, max, step, val) { return '<label class="sxc-size sxk-range" title="' + c.esc(label) + '"><span>' + c.esc(label) + '</span><input type="range" data-sxk="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + c.esc(label) + '"><output>' + val + '</output></label>'; }
    var ph = c.isPhone && c.isPhone(), dk = docked(c), cur = TOOLS.filter(function (t) { return t[0] === T.tool; })[0] || TOOLS[0];
    /* a phone on its side: the mode bar would take a third of the photo's height, so Done and Cancel sit in the dock */
    var short = dk && window.innerHeight <= 520;
    var root = document.getElementById('sx'); if (root) { root.classList.toggle('is-kdock', dk); root.classList.toggle('is-kshort', short); }
    T.short = short;
    /* Phones and the dock: one Tool menu button; wider screens: the tools side by side (their labels go first when space is short). */
    var h = ph || dk ? tb('cutkMenu', cur[2], 'Tool: ' + cur[1], { short: cur[1], pri: 1, popup: true, cls: 'sxk-toolbtn' }) :
      SHOWN.map(function (t) { return tb('cutk:' + t[0], t[2], t[1], { pressed: T.tool === t[0], pri: 1, title: t[1] + ' (' + (TOOLS.indexOf(t) + 1) + ')' }); }).join('');
    h += '<span class="sx-tb-sep" aria-hidden="true"></span>';
    var O = T.obj, it = picked();
    if (T.tool === 'objects') {
      if (O.need) h += tb('cutk:objget', 'download', 'Download the background remover and continue', { short: 'Download and continue', pri: 0, cls: 'sxk-wide' });
      else if (O.status === 'ask') h += tb('cutk:objfind:yes', 'download', 'Download the object finder', { short: 'Download object finder', pri: 0, cls: 'sxk-wide' });
      else h += tb('cutk:objkeep', 'restore', it ? 'Keep ' + nameOf(it, true) : 'Keep the picked object', { short: 'Keep', pri: 0, disabled: !it || T.busy, cls: 'sxk-keep' }) +
        tb('cutk:objremove', 'erase', it ? 'Remove ' + nameOf(it, true) : 'Remove the picked object', { short: 'Remove', pri: 0, disabled: !it || T.busy, cls: 'sxk-remove' }) +
        (O.status === 'error' || (O.status === 'ready' && !O.list.length) ? tb('cutk:objfind', 'reset', 'Look for objects again', { short: 'Look again', pri: 2, disabled: T.busy }) : '');
    }
    else if (T.tool === 'outline') h += tb('cutk:keep', 'restore', 'Keep inside', { short: 'Keep', pressed: T.mode === 'keep', pri: 1 }) + tb('cutk:remove', 'erase', 'Remove inside', { short: 'Remove', pressed: T.mode === 'remove', pri: 1 }) +
      (dk ? tb('cutk:shut', 'check', 'Close the outline', { short: 'Close', pri: 1, disabled: T.closed || T.pts.length < 3 }) + tb('cutk:pop', 'undo', 'Take back the last point', { short: 'Back a point', pri: 1, disabled: T.closed || !T.pts.length }) : '') +
      range('feather', 'Feather', 0, 20, 0.5, T.feather) + tb('cutk:clear', 'x', 'Clear the outline', { short: 'Clear', disabled: !T.pts.length });
    else if (T.tool === 'box') h += tb('cutk:clear', 'x', 'Clear the box', { short: 'Clear', disabled: !T.box });
    else if (T.tool === 'hints') h += tb('cutk:plus', 'plus', 'Subject (+)', { short: '+ Subject', pressed: T.sign > 0 }) + tb('cutk:minus', 'minus', 'Not subject (−)', { short: '− Not', pressed: T.sign < 0 }) +
      (dk ? tb('cutk:pop', 'undo', 'Take back the last hint', { short: 'Back a hint', pri: 1, disabled: !T.hints.length }) : '') + tb('cutk:clear', 'x', 'Clear hints', { short: 'Clear', disabled: !T.hints.length });
    else if (T.tool === 'color') h += range('tolerance', 'Tolerance', 0, 60, 1, T.tolerance) + tb('cutk:contig', 'link', 'Only the joined area', { short: 'Joined', pressed: T.contiguous }) + range('feather', 'Feather', 0, 20, 0.5, T.feather);
    else if (T.tool === 'edges') h += range('shift', 'Shift', -20, 20, 0.5, T.shift) + range('smooth', 'Smooth', 0, 10, 0.5, T.smooth) + tb('cutk:matte', 'sparkle', 'Refine hair and soft edges', { short: 'Refine hair', pressed: !!T.matte }) + tb('cutk:decon', 'droplet', 'Clean colour fringes', { short: 'Clean colour', pressed: !!T.decon });
    else if (T.tool === 'crop') h += ['1:1', '4:5', '3:4', '16:9', '9:16'].map(function (r) { return tb('cutk:ratio:' + r, null, 'Crop to ' + r, { short: r }); }).join('') + tb('cutk:crop0', 'crop', 'Crop handles', { short: 'Handles' });
    var viewBtn = tb('cutk:view', T.view === 'checker' ? 'grid' : 'eye', 'Preview: ' + (T.view === 'tint' ? 'red tint' : T.view === 'checker' ? 'checkerboard' : 'off'), { short: T.view === 'tint' ? 'Tint' : T.view === 'checker' ? 'Checker' : 'View off' });
    if (!dk) return h + '<span class="sx-tb-sep" aria-hidden="true"></span>' + viewBtn + '<span class="sx-grow"></span>';
    /* The dock: help, the tool and its options, then Preview, Undo and Apply. Nothing here lies over the photo. */
    var canUndo = canStep('undo'), noApply = T.tool === 'crop' || T.tool === 'objects';
    return '<div class="sxk-dock" role="group" aria-label="Cut-out tools"><p class="sxk-help" aria-hidden="true">' + c.esc(help()) + '</p>' +
      '<div class="sxk-row sxk-opts">' + h + '</div>' +
      '<div class="sxk-row sxk-go">' + viewBtn + tb('cutk:undo', 'undo', 'Undo the last step', { short: 'Undo', pri: 0, disabled: !canUndo || T.busy }) +
      (noApply ? '' : tb('cutk:apply', 'check', T.busy ? 'Working' : 'Apply', { short: T.busy ? 'Working…' : 'Apply', pri: 0, disabled: T.busy, cls: 'is-primary sxk-apply' })) +
      (short ? tb('cutk:cancel', 'x', 'Cancel: leave without applying', { short: 'Cancel', pri: 0 }) + tb('cutk:done', 'check', 'Done', { short: 'Done', pri: 0, cls: 'sxk-done' }) : '') + '</div></div>';
  });
  CMDS.cutkMenu = function (c, arg, el) {
    if (!T) return;
    c.openPop(el, '<div class="sx-menu sxk-menu" role="none">' + SHOWN.map(function (t) {
      return '<button type="button" role="menuitemradio" data-cmd="cutk:' + t[0] + '" aria-checked="' + (T.tool === t[0]) + '">' + c.ic(t[2]) + '<span class="sxk-mi"><b>' + c.esc(t[1]) + '</b><small>' + c.esc(ABOUT[t[0]]) + '</small></span></button>';
    }).join('') + '</div>', { cls: 'sx-pop-menu' });
  };
  CMDS.cutk = function (c, arg) {
    if (!T) return;
    if (c.closePop) c.closePop();
    var a = String(arg || '');
    if (TOOLS.some(function (t) { return t[0] === a; })) { setTool(a === 'crop' ? 'crop' : a); return; }
    if (a === 'crop0') { setTool('crop0'); return; }
    if (a.indexOf('ratio:') === 0) { K().live(c, T.id, 'image.crop', { ratio: a.slice(6) }).then(function () { rebuild(); draw(); }); return; }
    if (a === 'undo') { c.scene.undo(); return; }
    if (a === 'cancel') { var md0 = modes(c); if (md0 && md0.active() === 'cutout-tools') md0.leave('cutout-tools', 'cancel'); else close(); return; }
    if (a === 'objkeep' || a === 'objremove') { objectApply(a === 'objkeep' ? 'keep' : 'remove'); return; }
    if (a === 'objget') { var nd = T.obj.need; if (nd) objectApply(nd.how, { model: nd.model }); return; }
    if (a.indexOf('objfind') === 0) { T.obj.status = 'idle'; findObjects({ confirmed: a === 'objfind:yes' }); return; }
    if (a === 'shut') { if (T.tool === 'outline' && !T.closed && T.pts.length >= 3) { T.closed = true; announce('Outline closed. Apply to use it.'); } }
    else if (a === 'pop') { if (T.tool === 'outline' && !T.closed) T.pts.pop(); else if (T.tool === 'hints') T.hints.pop(); }
    else if (a === 'keep' || a === 'remove') T.mode = a;
    else if (a === 'plus') T.sign = 1; else if (a === 'minus') T.sign = -1;
    else if (a === 'clear') { T.pts = []; T.closed = false; T.box = null; T.hints = []; T.sample = null; T.live = null; T.obj.sel = null; T.obj.custom = null; }
    else if (a === 'contig') { T.contiguous = !T.contiguous; colorLive(); }
    else if (a === 'matte') T.matte = !T.matte; else if (a === 'decon') T.decon = !T.decon;
    else if (a === 'view') { T.view = T.view === 'tint' ? 'checker' : T.view === 'checker' ? 'off' : 'tint'; rebuild(); }
    else if (a === 'apply') { apply(); return; }
    else if (a === 'done') { finish(); return; }
    refreshBar(); draw();
  };
  document.addEventListener('input', function (e) {
    var k = e.target && e.target.getAttribute && e.target.getAttribute('data-sxk');
    if (!k || !T) return;
    T[k] = Number(e.target.value);
    var out = e.target.parentNode.querySelector('output'); if (out) out.textContent = e.target.value;
    if (k === 'tolerance') colorLive();
  });
  /* Keys while the tools are open, in the capture phase on window: ahead of the design engine's key handler, which would
     deselect the photo on Esc, delete it on Backspace and nudge it with the arrows. A key handled here goes no further. */
  function toolsKey(c, e) {
    var t = e.target;
    if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.getAttribute('data-sxk')) return false;
    if (t && t.isContentEditable) return false;
    var k = e.key;
    if (k === 'Escape') {
      e.preventDefault();
      if (c.E.pop && !c.E.pop.hidden) { c.closePop(); return true; }
      var md = modes(c);
      if (md && md.active() === 'cutout-tools') md.leave('cutout-tools', 'cancel'); else close();
      return true;
    }
    if (e.ctrlKey || e.metaKey) return false;   /* undo / redo go to the design: every Apply is one step */
    if (k === 'Enter' && t && t.closest && t.closest('button, a')) return false;   /* a button reached with the keyboard (a click hands focus back to the canvas) */
    if (k === 'Enter') { e.preventDefault(); if (T.tool === 'outline' && !T.closed && T.pts.length >= 3) { T.closed = true; draw(); refreshBar(); } else if (T.tool === 'objects') objectApply('keep'); else apply(); return true; }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); if (T.tool === 'outline' && T.pts.length && !T.closed) T.pts.pop(); else if (T.tool === 'hints') T.hints.pop(); draw(); refreshBar(); return true; }
    if (/^Arrow/.test(k)) { e.preventDefault(); return true; }
    if (/^[1-8]$/.test(k)) { setTool(TOOLS[+k - 1][0]); return true; }
    /* Objects by keyboard: Tab steps through the found ones, K keeps, R removes */
    if (T.tool === 'objects' && k === 'Tab' && T.obj.list.length && !(t && t.closest && t.closest('button, a, input'))) { e.preventDefault(); var n = T.obj.list.length, at = T.obj.sel == null || T.obj.sel < 0 ? (e.shiftKey ? 0 : -1) : T.obj.sel; T.obj.sel = (at + (e.shiftKey ? n - 1 : 1)) % n; T.obj.custom = null; draw(); refreshBar(); announce(objectHelp(false)); return true; }
    if (k === 'k' || k === 'K') { CMDS.cutk(c, T.tool === 'objects' ? 'objkeep' : 'keep'); return true; }
    if (k === 'r' || k === 'R') { CMDS.cutk(c, T.tool === 'objects' ? 'objremove' : 'remove'); return true; }
    if (k === '+' || k === '=') { CMDS.cutk(c, 'plus'); return true; }
    if (k === '-') { CMDS.cutk(c, 'minus'); return true; }
    if (k === 'v' || k === 'V') { CMDS.cutk(c, 'view'); return true; }
    if (k === '[' || k === ']') return true;   /* not the design's layer order */
    return false;
  }
  (function () {
    var s0 = window.LEStudio;
    if (s0 && s0.E && s0.E.tool) s0.E.tool.addEventListener('click', function (e) {
      if (!T || !(e.detail > 0) || (e.target.closest && e.target.closest('input, label, [aria-haspopup]'))) return;
      setTimeout(function () { if (T && T.ov && !(T.c.E.pop && !T.c.E.pop.hidden)) try { T.ov.focus({ preventScroll: true }); } catch (x) { /* ignore */ } }, 0);
    });
  })();
  window.addEventListener('keydown', function (e) {
    if (!T) return;
    var c = T.c;
    if (c.E.modal && !c.E.modal.hidden) return;
    if (toolsKey(c, e)) e.stopImmediatePropagation();
  }, true);
  /* Esc normally reaches the mode registry first (cancel: one press leaves, an unapplied draft is dropped); this is the fallback. */
  hook('escape', function () { if (!T) return false; close(); return true; });
  hook('change', function () { if (T && !T.busy) { if (!T.c.scene._find(T.id)) { close(); return; } rebuild(); } });
  window.addEventListener('resize', function () { if (T) { size(); T.c.renderToolbar(); } });
  hook('view', function () { if (T) draw(); });
  /* On a short screen the studio's own fit (24 px or more of air round the page) is followed by a tighter one, once it has
     finished: the scene says when its view changed. Bound once, when the tools first open. */
  var zoomBound = false;
  function bindZoom(c) {
    if (zoomBound || !c.scene || !c.scene.on) return;
    zoomBound = true;
    c.scene.on('zoom', function () {
      if (!T || !T.short || T.kfitting || T.kdue) return;
      T.kdue = true;
      Promise.resolve().then(function () { if (T) { T.kdue = false; kfit(); } });
    });
  }
  /* A phone on its side: the photo fits its room with 8 px to spare, as long as the view follows fit (not after a pinch). */
  function kfit() {
    if (!T || !T.short || T.pinch || T.pan || T.down) return;
    var c = T.c, el = c.E.sceneEl, d = c.scene._doc, cw = el.clientWidth, ch = el.clientHeight;
    if (!c.S.autoFit || !d || !d.width || !d.height || cw < 40 || ch < 40) return;
    var z = Math.max(0.05, Math.min(8, Math.min((cw - 16) / d.width, (ch - 16) / d.height))), v = view(), px = (cw - d.width * z) / 2, py = (ch - d.height * z) / 2;
    if (Math.abs(v.zoom - z) < 1e-4 && Math.abs(v.panX - px) < 0.5 && Math.abs(v.panY - py) < 0.5) return;
    var was = c.S.fitting;
    T.kfitting = true; c.S.fitting = true;
    try { c.scene.setView(z, px, py); } finally { c.S.fitting = was; T.kfitting = false; }
    draw();
  }

  window.LEStudioCutoutTools = {
    open: function (id, tool) { var c = window.LEStudio; return open(c, id || (c.one() || {}).id, tool); },
    close: function (o) { close(o); }, finish: finish, apply: apply, ready: ready,
    state: function () { return T ? { id: T.id, tool: T.tool, mode: T.mode, sign: T.sign, feather: T.feather, tolerance: T.tolerance, contiguous: T.contiguous, shift: T.shift, smooth: T.smooth, view: T.view, points: T.pts.length, closed: T.closed, box: T.box, hints: T.hints.length, sample: !!T.sample, busy: T.busy, preview: !!T.bmp,
      docked: docked(T.c), pinching: !!T.pinch, finding: T.obj.status === 'finding', objects: T.obj.status === 'ready' || T.obj.status === 'error' ? T.obj.list.map(function (it) { return { label: it.label, box: it.box }; }) : null,
      objectStatus: T.obj.status, picked: T.obj.sel, need: T.obj.need ? T.obj.need.how : null, note: T.obj.note, help: help() } : null; },
    /* Objects: the found list, picking one (-1 = "your box", null = none), where to tap it on screen, Keep or Remove it. */
    objects: function () { return T ? T.obj.list.map(function (it) { return { label: it.label, box: it.box }; }) : []; },
    findObjects: function (o) { return findObjects(o); },
    pick: function (i) { if (!T) return; T.obj.sel = i == null ? null : i; if (i !== -1) T.obj.custom = null; draw(); refreshBar(); },
    objectBox: function (b) { if (!T) return; T.obj.custom = { custom: true, label: 'box', box: { x: +b.x, y: +b.y, w: +b.w, h: +b.h } }; T.obj.sel = -1; draw(); refreshBar(); },
    objectPoint: function (i) { if (!T || !T.obj.list[i]) return null; var b = T.obj.list[i].box, f = K().frame(lay()), s = toScr(K().nToPage(f, b.x + b.w / 2, b.y + b.h / 2)), r = T.ov.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; },
    objectApply: function (how) { return objectApply(how); },
    set: function (o) { if (!T || !o) return; Object.keys(o).forEach(function (k) { if (k === 'tool') setTool(o.tool); else if (k === 'box') T.box = o.box ? { x: +o.box.x, y: +o.box.y, w: +o.box.w, h: +o.box.h } : null; else T[k] = o[k]; }); if (o.view) rebuild(); if (o.tolerance != null || o.contiguous != null) colorLive(); refreshBar(); draw(); },
    click: function (x, y, neg) { click([x, y], !!neg); },
    close0: function () { if (T) { T.closed = true; draw(); } },
    lasso: function (pts) { if (T) { T.pts = pts.slice(); T.closed = true; draw(); refreshBar(); } }
  };
})();
