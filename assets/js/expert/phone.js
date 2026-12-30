/* JustEdit Expert mode on a phone (under 768 px). Loaded by workspace.js the first time Expert opens at that size; a tablet
 * or a computer never fetches it.
 *
 *   The photo is the hero. The bottom bar is Expert's own tab bar, in the simple studio's pattern: Light, Colour, Looks,
 *   Retouch, Mask, Effects, More. A tab opens a compact sheet (the studio's bottom sheet at its peek) that shows ONE control
 *   at a time: a row of chips to step between them, the control itself with a large readout (the control kit's own slider,
 *   curve, wheels...), and one line in plain words about what it does. Swipe the control area to step; double-tap resets.
 *   Depth is one tap away, never removed: "All light tools" opens the full inspector, More holds every category, tool,
 *   Layers, the histogram and History.
 *
 *   Press and hold the photo: the original shows until the finger lifts. Canvas tools (heal, the mask brush...) paint with
 *   one finger; two fingers pan and zoom (brush.js). Their options are real sliders in the sheet (tools.js, opt()).
 *
 *   Everything writes through X.panel bindings and X.doc, as the inspector does: one drag is one undo step. */
(function (global) {
  'use strict';
  var LE = global.LE, X = LE && LE.expert;
  if (!X || !X.workspace) return;
  var h = X.h, esc = X.esc, C = X.controls, W = X.workspace;
  var P = X.phone = {};
  var c = null, root = null, env = null, dock = null, cur = null, offs = [], lastRoot = 'light';

  var TABS = [['light', 'Light', 'sun'], ['colour', 'Colour', 'color'], ['looks', 'Looks', 'film'], ['retouch', 'Retouch', 'portrait'],
    ['mask', 'Mask', 'mask'], ['effects', 'Effects', 'fx'], ['more', 'More', 'grid']];
  var TITLES = { light: 'Light', colour: 'Colour', looks: 'Looks', retouch: 'Retouch', mask: 'Mask', effects: 'Effects', more: 'More tools', detail: 'Detail' };

  /* The short sets a tab opens on: [effect id, parameter (or '*' for the whole card), label, one line in plain words]. */
  var QUICK = {
    light: { cat: 'light', all: 'All light tools', steps: [
      ['develop.basic', 'exposure', 'Exposure', 'Makes the whole photo brighter or darker.'],
      ['develop.basic', 'contrast', 'Contrast', 'More or less difference between light and dark.'],
      ['develop.basic', 'highlights', 'Highlights', 'Bring back detail in the brightest parts, or lift them.'],
      ['develop.basic', 'shadows', 'Shadows', 'Open up the dark parts, or deepen them.'],
      ['develop.basic', 'whites', 'Whites', 'Sets how bright the brightest point is.'],
      ['develop.basic', 'blacks', 'Blacks', 'Sets how dark the darkest point is.'],
      ['curves', 'curve', 'Curves', 'Curves: fine-tune light and dark. Drag the line up to brighten, down to darken.']] },
    colour: { cat: 'colour', all: 'All colour tools', steps: [
      ['white-balance', 'temperature', 'Warmth', 'Cooler and bluer, or warmer and more golden.'],
      ['white-balance', 'tint', 'Tint', 'Fixes a green or a pink cast.'],
      ['develop.basic', 'vibrance', 'Vibrance', 'Lifts dull colours and goes easy on skin.'],
      ['develop.basic', 'saturation', 'Saturation', 'Stronger or weaker colour everywhere.'],
      ['hsl', 'mixer', 'Colour mixer', 'Colour mixer: change one colour at a time, such as a bluer sky.'],
      ['color-grading', '*', 'Colour grading', 'Colour grading: tint the shadows, mid-tones and highlights.']] },
    detail: { cat: 'detail', all: 'All detail tools', back: 'more', steps: [
      ['sharpen', 'amount', 'Sharpen', 'Crisper edges.'],
      ['clarity', 'amount', 'Clarity', 'Adds punch to the mid-tones. Lower it for a softer look.'],
      ['texture', 'amount', 'Texture', 'Brings out fine detail, or smooths it.'],
      ['dehaze', 'amount', 'Dehaze', 'Cuts through haze and fog.'],
      ['noise-reduction', 'luminance', 'Noise', 'Smooths the grain of a photo taken in low light.']] }
  };
  var FX_FIRST = ['vignette', 'grain', 'glow', 'fade', 'soft-focus', 'bloom', 'halation', 'light-leak', 'sun-glow', 'duotone', 'tilt-shift', 'iris-blur', 'haze', 'color-wash'];
  var RETOUCH_TOOLS = [['heal', 'Heal', 'Paint over a spot or a blemish to remove it.'], ['clone', 'Clone', 'Copies one part of the photo over another.'],
    ['patch', 'Patch', 'Draw around an area, then drag it onto a clean part.'], ['redeye', 'Red-eye', 'Tap a pupil to fix it.'],
    ['dodge', 'Lighten', 'Dodge and burn: paint to lighten or darken.'], ['liquify', 'Reshape', 'Liquify: push parts of the photo with your finger.']];
  var RETOUCH_FX = [['portrait-retouch', 'Portrait'], ['skin-smoothing', 'Smooth skin'], ['eye-enhance', 'Eyes'], ['teeth-whitening', 'Teeth'], ['blemish-removal', 'Blemishes']];
  var TOOL_HINT = { brush: 'Paint with one finger. Two fingers pan and zoom. A lower hardness gives a softer edge.', gradient: 'Drag across the photo: the mask fades along the line.',
    light: 'Drag the light to where it should shine from.', crop: 'Drag the corners, then choose Done.' };
  RETOUCH_TOOLS.forEach(function (t) { TOOL_HINT[t[0]] = t[2]; });
  var MASK_KINDS = [['asset', 'Paint', 'brush'], ['linear', 'Fade', 'linear'], ['radial', 'Circle', 'radial'], ['subject', 'Subject', 'subject'], ['luma', 'Brightness', 'luma'], ['color', 'One colour', 'color']];

  function target() {
    if (!c) return null;
    var ids = c.sel(); if (ids.length === 1) return ids[0];
    var b = c.S.project && c.targetImage && c.targetImage(); return b ? b.id : null;
  }
  function open(ph, more) { if (env) env.open(Object.assign({ ph: ph }, more || {})); }
  function rootOf(o) { return !o ? null : o.ph ? (TITLES[o.ph] && o.ph !== 'detail' ? o.ph : o.from || 'more') : 'more'; }
  function toolIcon(t) { return /^\s*</.test(t.icon || '') ? '<svg class="xp-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + t.icon + '</svg>' : X.ic(t.icon || 'fx'); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function sheetTo(name) { requestAnimationFrame(function () { if (c && c.S.panel === 'expert' && c.sheet && c.sheet() !== name) c.sheet(name); }); }
  function empty(body, text) { body.appendChild(h('<p class="xp-ph-empty">' + esc(text) + '</p>')); }
  function chip(label, cls, attrs) { return h('<button type="button" class="xp-ph-chip' + (cls ? ' ' + cls : '') + '"' + (attrs || '') + '><span>' + esc(label) + '</span></button>'); }
  function tile(label, icon, cls) { return h('<button type="button" class="xp-ph-tile' + (cls ? ' ' + cls : '') + '"><span class="xp-ph-tile-ic">' + icon + '</span><span class="xp-ph-tile-lb">' + esc(label) + '</span></button>'); }
  function scroller(cls, label) { return h('<div class="xp-ph-row ' + cls + '" role="group" aria-label="' + esc(label) + '"></div>'); }

  /* ---------- One control at a time ---------- */
  /* A step is one entry of a registration's ui.controls (a parameter, or a group such as the three colour wheels). */
  function stepsOf(def) {
    var params = def.params || {}, used = {}, out = [], acts = [];
    function one(it) {
      var key = typeof it === 'string' ? it : it.param, ps = params[key];
      if (!ps || used[key]) return;
      used[key] = 1;
      if (ps.ui && ps.ui.hidden) return;
      var type = (typeof it === 'object' && it.control) || (ps.ui && ps.ui.control) || X.panel.DEFAULT[ps.type];
      if (!type || !C.has(type)) return;
      out.push({ def: def, item: it, keys: [key], label: (typeof it === 'object' && it.label) || X.panel.labelOf(key, ps), hint: ps.help || ps.hint || '', when: typeof it === 'object' ? it.when : null, tall: !/^(number|bool|choice|color|seed|angle)$/.test(ps.type) });
    }
    ((def.ui && def.ui.controls) || Object.keys(params)).forEach(function (it) {
      if (typeof it === 'string' || it.param) { one(it); return; }
      if (it.row) { it.row.forEach(one); return; }
      if (it.action) { acts.push(it); return; }
      if (it.control === 'wheels' || it.control === 'mixer' || it.control === 'line') {
        var keys = it.control === 'mixer' ? [].concat((it.rows || {}).r || [], (it.rows || {}).g || [], (it.rows || {}).b || []) : (it.params || []).concat(it.balance || [], it.blending || []);
        keys = keys.filter(function (k) { return params[k]; });
        keys.forEach(function (k) { used[k] = 1; });
        if (keys.length) out.push({ def: def, item: it, keys: keys, label: it.label || (it.control === 'wheels' ? 'Colour wheels' : it.control === 'mixer' ? 'Mixer' : 'Guide'), hint: '', tall: true });
      }
    });
    Object.keys(params).forEach(function (k) { one(k); });
    return { steps: out, actions: acts };
  }
  function quickSteps(q) {
    var out = [];
    q.steps.forEach(function (s) {
      var def = X.def(s[0]); if (!def) return;
      if (s[1] === '*') { out.push({ def: def, item: '*', keys: Object.keys(def.params || {}), label: s[2], hint: s[3], tall: true }); return; }
      var st = stepsOf(def).steps.filter(function (x) { return x.keys.length === 1 && x.keys[0] === s[1]; })[0];
      if (st) { st.label = s[2]; st.hint = s[3]; st.when = null; out.push(st); }
    });
    return out;
  }
  function subDef(st) {
    if (st.item === '*') return st.def;
    var params = {}, it = st.item;
    st.keys.forEach(function (k) { params[k] = st.def.params[k]; });
    if (it && typeof it === 'object' && it.when) { it = Object.assign({}, it); delete it.when; }
    if (it && typeof it === 'object' && it.param) it = Object.assign({}, it, { label: st.label });
    else if (typeof it === 'string') it = { param: it, label: st.label };
    return { id: st.def.id, name: st.def.name, params: params, ui: { controls: [it], handles: st.def.ui && st.def.ui.handles } };
  }
  function changed(st, id) {
    var e = id && X.doc.firstOfType(id, st.def.id);
    if (!e || e.on === false) return false;
    return st.keys.some(function (k) { var ps = st.def.params[k]; return e.p && e.p[k] !== undefined && !same(e.p[k], X.paramDefault(ps)); });
  }
  function shown(st, id) {
    if (!st.when) return true;
    var e = id && X.doc.firstOfType(id, st.def.id), w = st.when;
    return Object.keys(w).every(function (k) { var ps = st.def.params[k], v = e && e.p && e.p[k] !== undefined ? e.p[k] : X.paramDefault(ps); return Array.isArray(w[k]) ? w[k].indexOf(v) >= 0 : v === w[k]; });
  }
  var remembered = {};   /* the step each view was left on */
  /* opts: { key, steps, actions, lead: [chip nodes before], tail: [chip nodes after], fallback: text } */
  function stepper(body, o) {
    var id = target(), steps = o.steps, built = null, idx = -1;
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-steps"></div>');
    var chips = scroller('xp-ph-chips', 'Controls'), oneEl = h('<div class="xp-ph-one" data-sheet-nodrag></div>'), hint = h('<p class="xp-ph-hint" aria-live="polite"></p>');
    (o.lead || []).forEach(function (n) { chips.appendChild(n); });
    var nodes = steps.map(function (st, i) {
      var b = chip(st.label, 'is-step', ' role="tab" aria-selected="false"');
      b.appendChild(h('<i class="xp-ph-dot" aria-hidden="true"></i>'));
      b.addEventListener('click', function () { show(i, true); });
      chips.appendChild(b);
      return b;
    });
    (o.tail || []).forEach(function (n) { chips.appendChild(n); });
    wrap.appendChild(chips); wrap.appendChild(oneEl); wrap.appendChild(hint);
    body.appendChild(wrap);
    function paint() {
      var tid = target();
      nodes.forEach(function (b, i) {
        b.classList.toggle('is-changed', changed(steps[i], tid));
        b.hidden = !shown(steps[i], tid);
        b.setAttribute('aria-selected', i === idx ? 'true' : 'false');
      });
    }
    function show(i, byHand) {
      if (!steps.length) return;
      i = Math.max(0, Math.min(steps.length - 1, i));
      if (i === idx && built) return;
      var dir = i > idx ? 1 : -1, st = steps[i];
      if (built) built.destroy();
      idx = i; remembered[o.key] = st.def.id + '/' + st.keys[0];
      oneEl.innerHTML = '';
      built = X.panel.build(subDef(st), X.panel.bindFirst(st.def, target));
      built.el.classList.add('xp-ph-ctl');
      if (byHand && !X.reduced()) { built.el.classList.add(dir > 0 ? 'is-from-r' : 'is-from-l'); }
      oneEl.appendChild(built.el);
      oneEl.classList.toggle('is-tall', !!st.tall);
      hint.textContent = st.hint || X.inspector.summary(st.def) || '';
      paint();
      if (nodes[i].scrollIntoView && byHand) nodes[i].scrollIntoView({ inline: 'center', block: 'nearest', behavior: X.reduced() ? 'auto' : 'smooth' });
      sheetTo(st.tall ? 'half' : 'peek');
      if (st.def.ui && st.def.ui.handles && id) X.emit('fx-select', { layerId: id, type: st.def.id, fxId: null });
    }
    /* Swipe the control area (not the slider itself) to step to the next or the previous control. */
    var sx = 0, sy = 0, sid = null;
    oneEl.addEventListener('pointerdown', function (e) {
      sid = null;
      if (e.pointerType === 'mouse' || (e.target.closest && e.target.closest('.xp-track, .xp-num, button, input, select, canvas, svg, [role="slider"], .xp-curve, .xp-wheel, .xp-bands'))) return;
      sid = e.pointerId; sx = e.clientX; sy = e.clientY;
    });
    /* Once the finger clearly goes sideways the swipe is ours: the browser is told, so it starts no gesture of its own
       (one would swallow the next tap). */
    oneEl.addEventListener('touchmove', function (e) {
      var t = e.touches && e.touches[0];
      if (sid == null || !t || !e.cancelable) return;
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) e.preventDefault();
    }, { passive: false });
    oneEl.addEventListener('pointercancel', function (e) { if (e.pointerId === sid) sid = null; });
    oneEl.addEventListener('pointerup', function (e) {
      if (e.pointerId !== sid) return;
      sid = null;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      var j = idx, tid = target();
      do { j += dx < 0 ? 1 : -1; } while (steps[j] && !shown(steps[j], tid));
      if (steps[j]) show(j, true);
    });
    var start = 0, want = o.start || remembered[o.key];
    if (want) steps.forEach(function (st, i) { if (st.def.id + '/' + st.keys[0] === want || st.def.id === want) { if (!start || st.def.id + '/' + st.keys[0] === want) start = i; } });
    if (steps.length) show(start, false); else { oneEl.remove(); hint.textContent = o.fallback || ''; }
    return {
      sync: function () { if (target() !== id) return false; if (built) built.refresh(); paint(); return true; },
      destroy: function () { if (built) built.destroy(); built = null; },
      index: function () { return idx; }, show: show
    };
  }
  function linkChip(label, fn, cls) { var b = chip(label, cls || 'is-link'); b.addEventListener('click', fn); return b; }
  function backChip(to, label) { var b = chip(label, 'is-back'); b.insertBefore(h(X.ic('chev', 'xp-ph-back-ic')), b.firstChild); b.setAttribute('aria-label', 'Back to ' + label); b.addEventListener('click', function () { open(to); }); return b; }
  function actionChips(def, acts) {
    return acts.map(function (it) {
      var b = X.panel.build({ id: def.id, name: def.name, params: {}, ui: { controls: [it] } }, X.panel.bindFirst(def, target)).el.querySelector('button');
      if (b) b.className = 'xp-ph-chip is-act';
      return b;
    }).filter(Boolean);
  }

  /* ---------- Views ---------- */
  var VIEWS = {};
  function quickView(name) {
    return function (body, o) {
      var q = QUICK[name], steps = quickSteps(q);
      if (!target()) { empty(body, 'Open a photo to edit it here.'); return null; }
      var lead = q.back ? [backChip(q.back, TITLES[q.back] || 'More')] : [];
      return stepper(body, { key: name, steps: steps, start: o.step, lead: lead, tail: [linkChip(q.all, function () { env.classic('adjust', { cat: q.cat }); })], fallback: 'These controls are still loading.' });
    };
  }
  VIEWS.light = quickView('light');
  VIEWS.colour = quickView('colour');
  VIEWS.detail = quickView('detail');

  /* One effect: its controls one at a time. */
  VIEWS.fx = function (body, o) {
    var def = X.def(o.fx), id = target();
    if (!def || !id) { empty(body, 'Open a photo to edit it here.'); return null; }
    var s = stepsOf(def), from = o.from || 'effects';
    var rm = linkChip('Remove', function () {
      var e = X.doc.firstOfType(target(), def.id);
      if (e) X.doc.removeFx(target(), e.id, X.gesture());
      open(from);
    }, 'is-danger');
    return stepper(body, { key: 'fx:' + def.id, steps: s.steps, start: o.step, lead: [backChip(from, TITLES[from] || 'Back')], tail: actionChips(def, s.actions).concat([rm, linkChip('All options', function () { env.classic('adjust', { reveal: def.id }); })]),
      fallback: X.inspector.summary(def) });
  };
  function openFx(defId, from) {
    var id = target(), def = X.def(defId);
    if (!id || !def) return;
    if (!X.doc.firstOfType(id, defId)) X.doc.addFx(id, defId, {}, X.gesture());
    X.inspector.touch && X.inspector.touch(defId);
    open('fx', { fx: defId, from: from });
  }
  function fxTiles(row, list, from) {
    var id = target();
    list.forEach(function (d) {
      var t = tile(d._label || d.name, X.ic(X.inspector.iconOf(d)));
      t.setAttribute('data-fx', d.id);
      t.title = X.inspector.summary(d) || d.name;
      if (id && X.doc.firstOfType(id, d.id)) t.classList.add('is-on');
      t.addEventListener('click', function () { openFx(d.id, from); });
      row.appendChild(t);
    });
  }
  function paintTiles(row) {
    var id = target();
    [].forEach.call(row.querySelectorAll('[data-fx]'), function (t) { t.classList.toggle('is-on', !!(id && X.doc.firstOfType(id, t.getAttribute('data-fx')))); });
  }
  VIEWS.effects = function (body) {
    var id = target();
    if (!id) { empty(body, 'Open a photo to add effects to it.'); return null; }
    var all = X.defs().filter(function (d) { return X.inspector.catOf(d).id === 'creative'; }), seen = {}, list = [];
    FX_FIRST.forEach(function (k) { var d = X.def(k); if (d && !seen[k]) { seen[k] = 1; list.push(d); } });
    all.forEach(function (d) { if (!seen[d.id]) { seen[d.id] = 1; list.push(d); } });
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-tiles"></div>'), row = scroller('xp-ph-tilerow', 'Effects');
    fxTiles(row, list, 'effects');
    var allT = tile('All effects', X.ic('search'), 'is-link');
    allT.addEventListener('click', function () { env.classic('adjust', { cat: 'home' }); });
    row.appendChild(allT);
    wrap.appendChild(row);
    wrap.appendChild(h('<p class="xp-ph-hint">Choose an effect, then set how strong it is. A dot marks the ones on this photo.</p>'));
    body.appendChild(wrap);
    return { sync: function () { if (target() !== id) return false; paintTiles(row); return true; }, destroy: function () {} };
  };

  /* Looks: ready-made colour looks (the LUT effect's built-in looks), with a small picture of each on this photo. */
  var thumbs = { key: '', map: {}, job: 0 };
  function lookThumbs(row, id) {
    var l = X.doc.layer(id), key = id + '|' + (l && l.src || '');
    if (thumbs.key !== key) thumbs = { key: key, map: {}, job: thumbs.job + 1 };
    var job = thumbs.job, items = [].slice.call(row.querySelectorAll('[data-look]'));
    function put(b, cv) { var s = b.querySelector('.xp-ph-look-im'); if (s && cv) { s.innerHTML = ''; s.appendChild(cv); } }
    function next() {
      if (job !== thumbs.job || !c || !row.isConnected) return;
      /* An AI job is working on the photo: the small pictures wait for it (docs/AI-FLUID.md). */
      if (document.querySelector('.le-wave, .le-shim')) { setTimeout(next, 900); return; }
      var b = items.shift(); if (!b) return;
      var look = b.getAttribute('data-look');
      if (thumbs.map[look]) { put(b, thumbs.map[look].cloneNode ? copy(thumbs.map[look]) : null); next(); return; }
      var d = c.doc(), L = d.layers.filter(function (x) { return x.id === id; })[0];
      if (!L || !c.hiddenRender) return;
      L.fx = (L.fx || []).filter(function (e) { return e.type !== 'lut'; });
      if (look !== 'none') L.fx.push(X.doc.newEntry('lut', { look: look }));
      var scale = Math.max(0.02, 132 / Math.max(d.width, d.height));
      X.idle(function () {
        if (job !== thumbs.job || !c) return;
        c.hiddenRender(d, scale, { small: true }).then(function (cv) { if (job !== thumbs.job) return; thumbs.map[look] = cv; put(b, copy(cv)); next(); }, function () { next(); });
      }, 120);
    }
    function copy(cv) { var n = document.createElement('canvas'); n.width = cv.width; n.height = cv.height; n.getContext('2d').drawImage(cv, 0, 0); return n; }
    next();
  }
  VIEWS.looks = function (body) {
    var id = target(), def = X.def('lut');
    if (!id) { empty(body, 'Open a photo to try a look on it.'); return null; }
    if (!def || !def.params.look) { empty(body, 'Looks are still loading.'); return null; }
    var B = X.panel.bindFirst(def, target), opts = def.params.look.options || [];
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-looks"></div>'), row = scroller('xp-ph-lookrow', 'Looks'), amt = h('<div class="xp-ph-one" data-sheet-nodrag></div>'), built = null;
    function curLook() { var e = X.doc.firstOfType(target(), 'lut'); return e && e.on !== false && e.p && e.p.look ? e.p.look : 'none'; }
    opts.forEach(function (op) {
      var v = typeof op === 'object' ? op.value : op, label = typeof op === 'object' ? op.label : op;
      var b = h('<button type="button" class="xp-ph-look" data-look="' + esc(v) + '" aria-pressed="false"><span class="xp-ph-look-im" aria-hidden="true"></span><span class="xp-ph-look-lb">' + esc(v === 'none' ? 'Original' : label) + '</span></button>');
      b.addEventListener('click', function () {
        var e = X.doc.firstOfType(target(), 'lut');
        if (v === 'none') { if (e) X.doc.removeFx(target(), e.id, X.gesture()); }
        else B.writeMany({ look: v }, X.gesture());
        paint();
      });
      row.appendChild(b);
    });
    function paint() {
      var v = curLook();
      [].forEach.call(row.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-look') === v ? 'true' : 'false'); });
      amt.hidden = v === 'none';
      if (built) built.refresh();
    }
    built = X.panel.build({ id: 'lut', name: def.name, params: { intensity: def.params.intensity }, ui: { controls: [{ param: 'intensity', label: 'Strength' }] } }, B);
    built.el.classList.add('xp-ph-ctl');
    amt.appendChild(built.el);
    wrap.appendChild(row); wrap.appendChild(amt);
    wrap.appendChild(h('<p class="xp-ph-hint">A look changes the colours in one tap. Strength sets how much of it you see.</p>'));
    body.appendChild(wrap);
    paint();
    lookThumbs(row, id);
    return { sync: function () { if (target() !== id) return false; paint(); return true; }, destroy: function () { if (built) built.destroy(); } };
  };

  VIEWS.retouch = function (body) {
    var id = target();
    if (!id) { empty(body, 'Open a photo to retouch it.'); return null; }
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-tiles"></div>'), row = scroller('xp-ph-tilerow', 'Retouch tools');
    RETOUCH_TOOLS.forEach(function (r) {
      var t = X.tools.get(r[0]); if (!t || t.placeholder) return;
      var b = tile(r[1], toolIcon(t));
      b.setAttribute('data-tool', r[0]); b.title = r[2];
      b.addEventListener('click', function () { X.tools.activate(r[0]); });
      row.appendChild(b);
    });
    fxTiles(row, RETOUCH_FX.map(function (r) { var d = X.def(r[0]); return d ? Object.assign(Object.create(d), { _label: r[1] }) : null; }).filter(Boolean), 'retouch');
    var allT = tile('All retouch', X.ic('grid'), 'is-link');
    allT.addEventListener('click', function () { env.classic('adjust', { cat: 'retouch' }); });
    row.appendChild(allT);
    wrap.appendChild(row);
    wrap.appendChild(h('<p class="xp-ph-hint">Pick a tool, then paint on the photo with one finger. Two fingers pan and zoom.</p>'));
    body.appendChild(wrap);
    return { sync: function () { if (target() !== id) return false; paintTiles(row); return true; }, destroy: function () {} };
  };

  /* A canvas tool is active: its options as sliders, and the way back. Done (here or on the bar over the photo) ends it. */
  VIEWS.tool = function (body, o) {
    var t = X.tools.get(o.tool), from = o.from || 'retouch', key = 'tool:' + o.tool;
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-tool"></div>'), bar = scroller('xp-ph-chips', 'Tool options');
    var back = chip(TITLES[from] || 'Back', 'is-back');
    back.insertBefore(h(X.ic('chev', 'xp-ph-back-ic')), back.firstChild);
    back.setAttribute('aria-label', 'Finish and go back to ' + (TITLES[from] || 'the tools'));
    back.addEventListener('click', function () { X.tools.activate('move'); });
    bar.appendChild(back);
    var node = X.tools.optionsNode ? X.tools.optionsNode() : null;
    var rows = node ? [].slice.call(node.querySelectorAll('.xp-opt-row')) : [];
    var one = h('<div class="xp-ph-one xp-ph-opts" data-sheet-nodrag></div>'), extras = h('<div class="xp-ph-extras"></div>');
    var chips = rows.map(function (r, i) {
      var b = chip((r.querySelector('.xp-lbl') || {}).textContent || 'Option', 'is-step', ' role="tab" aria-selected="false"');
      b.addEventListener('click', function () { pick(i); });
      bar.appendChild(b);
      return b;
    });
    function pick(i) {
      rows.forEach(function (r, j) { r.hidden = j !== i; });
      chips.forEach(function (b, j) { b.setAttribute('aria-selected', j === i ? 'true' : 'false'); });
      remembered[key] = i;
    }
    if (node) {
      [].slice.call(node.children).forEach(function (n) { if (!n.classList.contains('xp-opt-row')) extras.appendChild(n); });
      one.appendChild(node);
    }
    /* Every button says what it is: an icon-only pair (Paint, Erase) gets its words. */
    [].forEach.call(extras.querySelectorAll('button'), function (b) {
      if (b.textContent.trim()) return;
      var words = String(b.getAttribute('aria-label') || b.title || '').replace(/\s*\(.*\)\s*$/, '');
      if (words) b.appendChild(h('<span class="xp-ph-word">' + esc(words) + '</span>'));
    });
    var done = chip('Done', 'is-done'); done.addEventListener('click', function () { X.tools.activate('move'); });
    extras.appendChild(done);
    wrap.appendChild(bar);
    if (rows.length) { wrap.appendChild(one); pick(Math.min(rows.length - 1, remembered[key] || 0)); }
    wrap.appendChild(extras);
    if (!rows.length) wrap.appendChild(h('<p class="xp-ph-hint">' + esc(TOOL_HINT[o.tool] || (t ? t.label : '')) + '</p>'));
    body.appendChild(wrap);
    return { sync: function () { return true; }, destroy: function () {} };
  };

  /* Mask: where this layer shows. Big tiles add a part; the switch shows the mask in red over the photo. */
  VIEWS.mask = function (body) {
    var id = target();
    if (!id) { empty(body, 'Open a photo to mask it.'); return null; }
    var wrap = h('<div class="xp-ph xp-ph-mask"></div>'), top = h('<div data-sheet-row class="xp-ph xp-ph-masktop"></div>'), row = scroller('xp-ph-tilerow', 'Add to the mask'), ctl = null;
    function mask() { return X.doc.getMask(id, null); }
    /* A Subject mask needs a cut-out on this layer; without one it would cover everything. */
    function subjectReady() { var lay = X.doc.layer(id); return !!(lay && lay.type === 'image' && lay.cutout && lay.cutout.asset); }
    function add(kind) {
      if (kind === 'subject' && !subjectReady()) { if (c && c.toast) c.toast('Remove the background first, then add Subject.'); return; }
      var m = X.clone(mask()) || { parts: [] };
      m.parts.push(X.maskPart(kind));
      X.doc.setMask(id, null, m, X.gesture());
      if (kind === 'asset') X.emit('paint-mask', { layerId: id, fxId: null, part: m.parts.length - 1, erase: false });
      else sheetTo('peek');   /* the photo and its handles first; the parts list is below, a pull away */
    }
    MASK_KINDS.forEach(function (k) {
      if (!X.MASK_KINDS || !X.MASK_KINDS[k[0]]) return;
      var b = tile(k[1], X.ic(k[2]));
      b.setAttribute('data-mask-kind', k[0]);
      b.addEventListener('click', function () { add(k[0]); });
      row.appendChild(b);
    });
    top.appendChild(row);
    var show = X.lsGet('le-expert-mask-view', 'overlay') !== 'off';
    var sw = h('<label class="xp-ph-switch"><span>Show the mask in red</span><button type="button" role="switch" class="xp-toggle-btn" aria-checked="' + show + '" aria-label="Show the mask in red over the photo"><i></i></button></label>');
    sw.querySelector('button').addEventListener('click', function () {
      show = !show;
      X.lsSet('le-expert-mask-view', show ? 'overlay' : 'off');
      this.setAttribute('aria-checked', show ? 'true' : 'false');
      build();
    });
    top.appendChild(sw);
    var host = h('<div class="xp-ph-maskparts"></div>');
    wrap.appendChild(top); wrap.appendChild(host);
    var hint = h('<p class="xp-ph-hint"></p>');
    top.appendChild(hint);
    function build() {
      if (ctl) ctl.destroy();
      host.innerHTML = '';
      ctl = C.create('mask', {
        label: 'Layer mask', value: mask(), layerId: function () { return id; }, fxId: null,
        sample: function () { return null; },
        onInput: function (m, k) { X.doc.setMask(id, null, m, k); },
        onCommit: function (m, k) { X.doc.setMask(id, null, m, k); },
        onPaint: function (i, erase) { X.emit('paint-mask', { layerId: id, fxId: null, part: i, erase: erase }); }
      });
      host.appendChild(ctl.el);
      paint();
    }
    function paint() {
      var m = mask(), n = m && m.parts ? m.parts.length : 0;
      sw.hidden = !n; host.hidden = !n;
      hint.textContent = n ? 'Drag the handles on the photo. Pull this sheet up to soften, invert or remove a part.' : 'A mask keeps part of the photo and hides the rest. Paint it, or start from a fade, a circle or the subject.';
    }
    body.appendChild(wrap);
    build();
    return { sync: function () { if (target() !== id) return false; if (ctl) ctl.set(mask()); paint(); return true; }, destroy: function () {
      if (ctl) ctl.destroy(); ctl = null;
      /* the mask's on-canvas handles leave with its panel */
      try { if (X.canvas && X.canvas.attached && X.canvas.attached()) X.canvas.handles({ layerId: id, points: [] }).destroy(); } catch (e) { /* no handle layer */ }
      if (X.handles && X.handles.sync) X.handles.sync();
    } };
  };

  /* More: big tiles first, then labelled groups (the phone menu pattern). Every category, tool and pane is here. */
  VIEWS.more = function (body) {
    var wrap = h('<div data-sheet-row class="xp-ph xp-ph-more sx-menu-phone"></div>');
    function tiles(list) {
      var g = h('<div class="sx-mtiles"></div>');
      list.forEach(function (t) { var b = h('<button type="button" data-xp-more="' + esc(t[0]) + '">' + X.ic(t[2]) + '<span>' + esc(t[1]) + '</span></button>'); b.addEventListener('click', t[3]); g.appendChild(b); });
      return g;
    }
    function group(label, rows) {
      var g = h('<div class="sx-mgroup" role="group" aria-label="' + esc(label) + '"><div class="sx-mgroup-h">' + esc(label) + '</div><div class="sx-mrows"></div></div>'), host = g.querySelector('.sx-mrows');
      rows.forEach(function (r) { var b = h('<button type="button" data-xp-more="' + esc(r[0]) + '">' + r[2] + '<span>' + esc(r[1]) + '</span></button>'); b.addEventListener('click', r[3]); host.appendChild(b); });
      return g;
    }
    function cat(id) { return function () { env.classic('adjust', { cat: id }); }; }
    wrap.appendChild(tiles([
      ['detail', 'Detail', 'gem', function () { open('detail'); }],
      ['crop', 'Crop', 'crop', function () { X.tools.activate('crop'); }],
      ['lens', 'Lens and blur', 'aperture', cat('lens')],
      ['relight', 'Relight', 'bulb', cat('relight')],
      ['composite', 'Shadows', 'shadow', cat('composite')],
      ['layers', 'Layers', 'layers', function () { env.classic('layers'); }],
      ['scopes', 'Histogram', 'scopes', function () { env.classic('scopes'); }],
      ['history', 'History', 'history', cat('history')]
    ]));
    wrap.appendChild(group('Your edits', [
      ['active', 'Edits on this photo', X.ic('stack'), cat('active')],
      ['split', W.compare() === 'split' ? 'Stop comparing' : 'Compare side by side', X.ic('split'), function () { W.compare(W.compare() === 'split' ? 'off' : 'split'); c.closePanel(); }],
      ['search', 'Search every effect', X.ic('search'), cat('home')]
    ]));
    var skip = { move: 1, hand: 1, zoom: 1, crop: 1, brush: 1 };
    RETOUCH_TOOLS.forEach(function (r) { skip[r[0]] = 1; });
    var tools = X.tools.list().filter(function (t) { return !t.hidden && !t.placeholder && !skip[t.id]; });
    if (tools.length) wrap.appendChild(group('Tools', tools.map(function (t) { return [t.id, t.label, toolIcon(t), function () { X.tools.activate(t.id); }]; })));
    wrap.appendChild(group('Workspace', [
      ['simple-tools', 'Simple studio tools', X.ic('grid'), function () { c.openPanel('more'); }],
      ['simple', 'Back to Simple mode', X.ic('adjust'), function () { c.mode('simple'); }]
    ]));
    body.appendChild(wrap);
    return { sync: function () { return true; }, destroy: function () {} };
  };

  /* ---------- The sheet (workspace.js asks for these) ---------- */
  P.title = function (o) { return o.ph === 'fx' ? ((X.def(o.fx) || {}).name || 'Effect') : o.ph === 'tool' ? ((X.tools.get(o.tool) || {}).label || 'Tool') : TITLES[o.ph] || 'Expert'; };
  P.sheet = function (o) { return o.ph === 'more' ? 'half' : 'peek'; };
  /* Renders a view into the sheet; what it returns stands where the inspector stands for the workspace (sync, target...). */
  P.render = function (cc, body, o) {
    if (cur) { cur.destroy(); cur = null; }
    var fn = VIEWS[o.ph] || VIEWS.light, v = null;
    body.classList.add('xp-ph-body');
    try { v = fn(body, o); } catch (err) { console.error(err); empty(body, 'This panel could not open. Close it and try again.'); }
    cur = v || { sync: function () { return target() == null; }, destroy: function () {} };
    lastRoot = rootOf(o) || lastRoot;
    /* A tab's own sheet needs no title row: the pressed tab below names it, and the photo gets that room. */
    var sheetEl = document.getElementById('sx-panel');
    if (sheetEl) sheetEl.classList.toggle('xp-ph-bare', !!TITLES[o.ph] && o.ph !== 'more' && o.ph !== 'detail');
    var facade = {
      target: target,
      sync: function () { if (cur && cur.sync() === false && c && c.S.panel === 'expert') cc.renderPanel(); },
      syncNow: function () { facade.sync(); },
      rebuild: function () { if (c && c.S.panel === 'expert') cc.renderPanel(); },
      destroy: function () { if (cur) cur.destroy(); cur = null; body.classList.remove('xp-ph-body'); if (sheetEl) sheetEl.classList.remove('xp-ph-bare'); },
      open: function (section) { if (/mask/i.test(String(section))) open('mask'); },
      reveal: function (id) { if (!X.def(id)) return false; open('fx', { fx: id, from: lastRoot === 'more' ? 'effects' : lastRoot }); return true; },
      cats: catIds, cat: P.cat, focusSearch: function () { return false; }
    };
    return { develop: facade };
  };
  /* Every category of the full develop list, opened by name (links, the tour): the list itself, on that page. */
  function catIds() { return X.inspector ? X.inspector.cats().map(function (x) { return x.id; }) : []; }
  P.cat = function (id) { if (env && id && catIds().indexOf(id) >= 0) env.classic('adjust', { cat: id }); };
  P.mark = function () {
    if (!dock || !c) return;
    var o = c.S.panel === 'expert' ? c.S.panelOpts : null, r = c.S.panel && c.S.panel !== 'expert' ? 'more' : rootOf(o);
    [].forEach.call(dock.querySelectorAll('[data-xp-tab]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-xp-tab') === r ? 'true' : 'false'); });
  };

  /* ---------- Press and hold the photo: the original, until the finger lifts ---------- */
  function bindHold() {
    var st = c.E.stage, timer = 0, pid = null, x0 = 0, y0 = 0, on = false, down = 0, sel0 = null;
    function quiet() { clearTimeout(timer); timer = 0; }
    function end() {
      quiet(); pid = null;
      if (!on) return;
      on = false;
      W.compare('off');
      root.classList.remove('xp-holding');
      var keep = sel0; sel0 = null;
      setTimeout(function () { if (c && keep && !same(c.sel(), keep)) c.scene.select(keep); }, 0);   /* the hold is a look, not a pick */
    }
    function fire() {
      timer = 0;
      if (!c || !W.active() || X.tools.active() !== 'move' || c.S.editing) return;
      var s = c.scene, g = s._gesture;
      if (g && g.moved) return;
      if (s._longTimer) { clearTimeout(s._longTimer); s._longTimer = 0; }   /* this press shows the original; it is not the menu's */
      if (g) g.long = false;
      on = true;
      root.classList.add('xp-holding');
      W.compare('before');
    }
    function onDown(e) {
      down++;
      if (down > 1 || e.pointerType === 'mouse' || !c.S.project || X.tools.active() !== 'move') { end(); return; }
      if (!e.target.closest || !e.target.closest('.sx-scene') || e.target.closest('button, a, input, [role="slider"], .xp-handle, .xp-compare .xp-divider')) return;
      if (W.compare() !== 'off') return;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; sel0 = c.sel().slice();
      quiet(); timer = setTimeout(fire, 360);
    }
    function onMove(e) { if (e.pointerId === pid && !on && timer && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 12) quiet(); }
    function onUp(e) { down = Math.max(0, down - 1); if (e.pointerId === pid || !down) end(); }
    st.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    offs.push(function () { end(); st.removeEventListener('pointerdown', onDown, true); window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onUp, true); });
  }

  /* ---------- Two fingers pan and zoom while a canvas tool has the photo (one finger paints) ----------
     A tool's layer takes every touch, so the scene never sees the pinch: it is done here, on the scene's own view. */
  function bindPinch() {
    var st = c.E.stage, pts = {}, base = null;
    function ids() { return Object.keys(pts); }
    function toolOn() { return X.tools.active() !== 'move' && !!st.querySelector('.xp-toollayer.is-on'); }
    function measure() {
      var k = ids(), a = pts[k[0]], b = pts[k[1]], r = c.E.sceneEl.getBoundingClientRect();
      return { d: Math.max(8, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top };
    }
    var apply = X.rafThrottle(function () {
      if (!base || ids().length !== 2 || !c) return;
      var m = measure(), z = X.clamp(base.z * m.d / base.d, 0.05, 8);
      c.scene.setView(z, m.x - (base.x - base.px) / base.z * z, m.y - (base.y - base.py) / base.z * z);
    });
    function onDown(e) {
      if (e.pointerType !== 'touch') return;
      if (!toolOn()) { pts = {}; base = null; return; }
      pts[e.pointerId] = [e.clientX, e.clientY];
      if (ids().length === 2) { var m = measure(), v = c.scene.view(); base = { d: m.d, x: m.x, y: m.y, z: v.zoom, px: v.panX, py: v.panY }; }
      else if (ids().length > 2) base = null;
    }
    function onMove(e) { if (!pts[e.pointerId]) return; pts[e.pointerId] = [e.clientX, e.clientY]; if (base) { e.preventDefault(); apply(); } }
    function onUp(e) { if (!pts[e.pointerId]) return; delete pts[e.pointerId]; if (ids().length < 2) base = null; }
    st.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    offs.push(function () { st.removeEventListener('pointerdown', onDown, true); window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true); window.removeEventListener('pointercancel', onUp, true); });
  }

  /* ---------- Build and take down (workspace.js relayout) ---------- */
  P.build = function (e) {
    env = e; c = e.ctx; root = e.root;
    X.phoneUI = true;
    root.setAttribute('data-xp-ph', '1');
    dock = h('<nav class="xp-tabs xp-dock" aria-label="Expert tools"></nav>');
    TABS.forEach(function (t) {
      var b = h('<button type="button" class="sx-rail-btn" data-xp-tab="' + t[0] + '" aria-pressed="false"><span class="sx-rail-ic">' + X.ic(t[2]) + '</span><span class="sx-rail-lb">' + t[1] + '</span></button>');
      b.addEventListener('click', function () {
        var o = c.S.panel === 'expert' ? c.S.panelOpts : null;
        if (X.tools.active() !== 'move' && X.tools.active() !== 'crop') X.tools.activate('move');
        if (rootOf(o) === t[0] && o && o.ph === t[0]) { c.closePanel(); P.mark(); return; }
        open(t[0]);
      });
      dock.appendChild(b);
    });
    root.appendChild(dock);
    bindHold();
    bindPinch();
    /* A canvas tool opens its own sheet (options as sliders); back to Move returns to where it was picked. */
    var toolSheet = function (id) {
      if (!c || !W.active() || W.size() !== 'phone') return;
      var o = c.S.panel === 'expert' ? c.S.panelOpts : null;
      if (id && id !== 'move' && id !== 'crop') { open('tool', { tool: id, from: o && o.ph === 'tool' ? o.from : id === 'brush' || id === 'gradient' ? 'mask' : lastRoot === 'mask' || lastRoot === 'more' ? lastRoot : 'retouch' }); }
      else if (o && o.ph === 'tool') { if (id === 'crop') c.closePanel(); else open(o.from || 'retouch'); }
      else if (id === 'crop' && c.S.panel === 'expert') c.closePanel();
    };
    var offTool = X.on('tool', toolSheet);
    if (typeof offTool === 'function') offs.push(offTool);
    /* A clean canvas to start on: the one photo is what every panel edits anyway, so its handles and toolbar wait for a tap. */
    var ids = c.sel(), main = c.S.project && c.targetImage && c.targetImage();
    if (ids.length === 1 && main && ids[0] === main.id && c.scene.layers().length === 1) c.scene.select([]);
    if (!X.lsGet('le-expert-phone-tip', 0)) {
      X.lsSet('le-expert-phone-tip', 1);
      c.toast('Pick a tool below. Press and hold the photo to see the original.', { ms: 6000 });
    }
    P.mark();
    /* A tool picked before this layout was here gets its sheet now. */
    var act = X.tools.active();
    if (act && act !== 'move' && act !== 'crop') toolSheet(act);
  };
  P.teardown = function () {
    offs.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
    offs = [];
    if (cur) { cur.destroy(); cur = null; }
    if (dock) dock.remove();
    dock = null;
    X.phoneUI = false;
    if (root) { root.classList.remove('xp-holding'); root.removeAttribute('data-xp-ph'); }
  };
  P.open = open;
  P.views = function () { return Object.keys(VIEWS); };
})(window);
