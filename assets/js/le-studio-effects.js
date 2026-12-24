/* JustEdit studio: the Effects panel (shadow, outline, highlight, curve, corners, frame shape, blend) and the pieces of a
   puzzle or tile frame. Moved from le-studio-panels.js unchanged, so phones hold less before the first edit (docs/LOADING.md):
   P.effects there hands over to P._effects here. Loads with the studio tools (le-studio-lazy.js "fxpanel"). */
(function () {
  'use strict';
  var P = window.LEStudioPanels;
  if (!P || !P._u || !P._elData) return;
  var LE = window.LE, U = P._u, D = P._elData;
  var fold = P._fold, note = U.note, grid = U.grid, k = U.k, shapeThumb = U.shapeThumb, framesIn = D.framesIn, FRAME_GROUPS = D.FRAME_GROUPS;

  /* ---------- Effects ---------- */
  var BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Color dodge'], ['color-burn', 'Color burn'], ['hard-light', 'Hard light'], ['soft-light', 'Soft light'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity']];
  /* What a look is written to. A group is only a box round its members and is never drawn (le-objects.js, _drawLayer), so
     a shadow, an outline or a blend given to the group itself is kept in the design and shows nothing: that is what a
     text layout and a two-line text style are (le-studio-textlayouts.js, addCombo). The looks go to the members, as if
     they were picked together. `sel` is the selection as it is; `all` its drawn layers; `texts` the text among them. */
  function fxTargets(c, sel) {
    var layers = c.scene.layers(), all = [], seen = {}, grouped = false;
    function add(l) {
      if (!l || seen[l.id]) return;
      seen[l.id] = 1;
      if (l.type !== 'group') { all.push(l); return; }
      grouped = true;
      layers.forEach(function (m) { if (m.groupId === l.id) add(m); });
    }
    (sel || []).forEach(function (id) { add(c.L(id)); });
    return { sel: sel || [], grouped: grouped, all: all, texts: all.filter(function (l) { return l.type === 'text'; }) };
  }
  P._fxTargets = fxTargets;
  /* The ids to write to, the layer the controls show first (`cur = c.L(ids[0])` in the handlers reads the same one). */
  function idsFirst(list, first) {
    return [first.id].concat(list.filter(function (l) { return l.id !== first.id; }).map(function (l) { return l.id; }));
  }
  /* One look on several layers is one undo step. A slider's steps already join through their key. */
  function put(c, ids, p, key) {
    if (!key && ids.length > 1 && c.batch) c.batch(function () { c.patch(ids, p); });
    else c.patch(ids, p, key);
  }
  P._fxPut = put;
  /* Turn the selection to an angle. A group's members go round the middle the group had when the panel was drawn (the
     same sum as the turn handle), and the group remembers the angle. */
  function turn(c, sel, pivots, deg, key) {
    var run = function () {
      sel.forEach(function (id) {
        var g = c.L(id);
        if (!g) return;
        if (g.type !== 'group') { c.patch(id, { rotation: deg }, key); return; }
        var pv = pivots[id], d = deg - (g.rotation || 0);
        if (!pv || !d) return;
        var rad = d * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad);
        fxTargets(c, [id]).all.forEach(function (m) {
          var dx = m.x + m.w / 2 - pv.x, dy = m.y + m.h / 2 - pv.y;
          c.patch(m.id, { x: pv.x + dx * cs - dy * sn - m.w / 2, y: pv.y + dx * sn + dy * cs - m.h / 2, rotation: ((((m.rotation || 0) + d) % 360) + 360) % 360 }, key);
        });
        c.patch(id, { rotation: deg }, key);
      });
    };
    if (!key && c.batch) c.batch(run); else run();
  }
  P._effects = function (c, body) {
    var sel = c.sel();
    if (!sel.length) { body.appendChild(c.ui.empty('Select something', 'Effects apply to the selected text, photo, shape or sticker.')); return; }
    var tg = fxTargets(c, sel), top = c.L(sel[0]);
    if (tg.grouped && !tg.all.length) { body.appendChild(c.ui.empty('Nothing in this group', 'Effects apply to the text, photos and shapes inside a group.')); return; }
    /* With a group picked, the controls show its first text (its first layer when it has none) and write to them all. */
    var l = tg.grouped ? (tg.texts[0] || tg.all[0]) : top;
    var ids = tg.grouped ? idsFirst(tg.all, l) : sel;
    var textIds = tg.grouped ? (tg.texts.length ? idsFirst(tg.texts, tg.texts[0]) : []) : ids;
    if (tg.grouped) body.appendChild(note(c, tg.all.length > 1 ? 'A look you pick here goes to every part of this group. Ungroup to change one part by itself.' : 'A look you pick here goes to what is inside this group.', 'sx-fx-group-note'));
    var s1 = c.ui.section('Shadow');
    s1.setAttribute('data-le-help', 'effects.shadow');
    var g = grid('sx-grid-3');
    /* Text shows the shadow on "Aa"; a photo (or a shape, a sticker) on a small picture of itself, so the tile shows what it does. */
    var boxy = l.type !== 'text', thumb = l.type === 'image' && l.src ? c.thumbUrl(l.src) : null;
    c.SHADOWS.forEach(function (sh) {
      var on = JSON.stringify(l.shadow || null) === JSON.stringify(sh[2]);
      var s0 = sh[2], bs = s0 ? Math.round(s0.x / 3) + 'px ' + Math.round(s0.y / 3) + 'px ' + Math.round(s0.blur / 3) + 'px ' + s0.color : 'none';
      var art = boxy ? '<i class="sx-fx-box" style="box-shadow:' + bs + '"></i>' : '<i>Aa</i>';
      var b = c.h('<button type="button" class="sx-fx' + (boxy ? ' is-box' : '') + '" data-le-help="effects.shadow.' + sh[0] + '" aria-pressed="' + on + '"><span class="sx-fx-art sx-fx-' + sh[0] + '">' + art + '</span><small>' + sh[1] + '</small></button>');
      if (thumb) thumb.then(function (u) { var i = b.querySelector('.sx-fx-box'); if (u && i) i.style.backgroundImage = 'url("' + u + '")'; });
      b.onclick = function () { put(c, ids, { shadow: sh[2] ? Object.assign({}, sh[2], { blur: sh[2].blur * k(c), x: sh[2].x * k(c), y: sh[2].y * k(c) }) : null }); c.renderPanel(true); };
      g.appendChild(b);
    });
    s1.querySelector('.sx-sec-body').appendChild(g);
    if (l.shadow) {
      var sb = s1.querySelector('.sx-sec-body');
      sb.appendChild(c.ui.swatchBtn(l.shadow.color, 'Shadow color', function (b) {
        c.colorPop(b, { value: l.shadow.color, title: 'Shadow color', onChange: function (v, key) { var cur = c.L(ids[0]); put(c, ids, { shadow: Object.assign({}, cur.shadow, { color: v }) }, key); } });
      }));
      [['blur', 'Blur', 0, 120], ['x', 'Offset X', -100, 100], ['y', 'Offset Y', -100, 100]].forEach(function (d) {
        sb.appendChild(c.ui.slider({ label: d[1], min: d[2], max: d[3], value: Math.round(l.shadow[d[0]] / k(c)), onInput: function (v, key) {
          var cur = c.L(ids[0]);
          var next = Object.assign({}, cur.shadow);
          next[d[0]] = v * k(c);
          put(c, ids, { shadow: next }, key);
        } }));
      });
    }
    body.appendChild(s1);
    if (l.type === 'text') textEffects(c, body, textIds, l);
    if (l.type === 'image' && !tg.grouped) imageEffects(c, body, ids, l);
    var s3 = c.ui.section('Layer');
    var sb3 = s3.querySelector('.sx-sec-body');
    /* Transparency is the selection's own: what is inside a group fades with the group. */
    sb3.appendChild(help(c.ui.slider({ label: 'Transparency', min: 0, max: 100, value: Math.round((top.opacity == null ? 1 : top.opacity) * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { c.patch(sel, { opacity: v / 100 }, key); } }), 'effects.opacity'));
    body.appendChild(s3);
    /* Blend & rotation: every blend mode at once, each tile a real preview of that mode. */
    var s4 = c.ui.section('Blend & rotation');
    s4.setAttribute('data-le-help', 'effects.layer');
    var sb4 = s4.querySelector('.sx-sec-body');
    var bg4 = fxGrid('sxev-grid-4', 'Blend mode', 'effects.blend');
    BLENDS.forEach(function (b) {
      bg4.appendChild(fxTile(b[1], (l.blend || 'source-over') === b[0], function (x, w, h) {
        var gr = x.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, '#2F5D8A'); gr.addColorStop(0.5, '#E9B872'); gr.addColorStop(1, '#3C7A5A');
        x.fillStyle = gr; x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(w * 0.75, h * 0.3, h * 0.22, 0, 7); x.fill();
        x.globalCompositeOperation = b[0];
        x.fillStyle = '#E8505B'; x.font = '800 ' + Math.round(h * 0.55) + 'px system-ui, sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Aa', w / 2, h * 0.55);
      }, function () { put(c, ids, { blend: b[0] }); c.renderPanel(true); }, 'effects.blend.' + b[0]));
    });
    sb4.appendChild(bg4);
    var pivots = {};
    sel.forEach(function (id) { var g = c.L(id); if (g && g.type === 'group') pivots[id] = { x: g.x + g.w / 2, y: g.y + g.h / 2 }; });
    sb4.appendChild(help(c.ui.slider({ label: 'Rotation', min: -180, max: 180, value: Math.round(((top.rotation || 0) + 540) % 360 - 180), fmt: function (v) { return v + '°'; }, onInput: function (v, key) { turn(c, sel, pivots, (v + 360) % 360, key); } }), 'effects.rotation'));
    body.appendChild(s4);
  };
  function help(node, id) { node.setAttribute('data-le-help', id); return node; }
  /* Visual preset tiles: a small canvas drawn with the real effect, label below, pressed state. */
  function fxGrid(cls, label, helpId) {
    var g = document.createElement('div');
    g.className = 'sxev-grid ' + cls;
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
    if (helpId) g.setAttribute('data-le-help', helpId);
    return g;
  }
  function fxInk() {
    var cs = getComputedStyle(document.documentElement);
    return { text: (cs.getPropertyValue('--text') || '#17131F').trim() || '#17131F', primary: (cs.getPropertyValue('--primary') || '#6B4EFF').trim() || '#6B4EFF' };
  }
  function fxTile(label, on, draw, onClick, helpId) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sxev-tile';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (helpId) b.setAttribute('data-le-help', helpId);
    var cv = document.createElement('canvas');
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = 96, H = 60;
    cv.width = W * dpr; cv.height = H * dpr; cv.setAttribute('aria-hidden', 'true');
    var x = cv.getContext('2d');
    if (x) { x.scale(dpr, dpr); try { draw(x, W, H, fxInk()); } catch (e) {} }
    var s = document.createElement('small'); s.textContent = label;
    b.appendChild(cv); b.appendChild(s);
    b.onclick = onClick;
    return b;
  }
  function fxWord(x, w, h, size) { x.font = '800 ' + size + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; }
  var OUTLINES = [['none', 'None', 0, null], ['thin', 'Thin', 2, '#17131F'], ['bold', 'Bold', 5, '#17131F'], ['heavy', 'Heavy', 10, '#17131F'], ['white', 'White', 6, '#FFFFFF'], ['pop', 'Pop', 6, '#E8505B']];
  var HIGHLIGHTS = [
    ['none', 'None', null],
    ['line', 'Each line', { shape: 'line', radius: 12, padding: 18, padY: 0, soft: 0, opacity: 1, tilt: 0 }],
    ['block', 'One box', { shape: 'block', radius: 16, padding: 24, padY: 12, soft: 0, opacity: 1, tilt: 0 }],
    ['marker', 'Marker', { shape: 'marker', radius: 4, padding: 10, padY: 0, soft: 0, opacity: 0.9, tilt: 0 }],
    ['glow', 'Soft glow', { shape: 'block', radius: 999, padding: 30, padY: 16, soft: 28, opacity: 0.85, tilt: 0 }],
    ['tilt', 'Tilted', { shape: 'block', radius: 6, padding: 22, padY: 8, soft: 0, opacity: 1, tilt: -4 }]
  ];
  var CURVES = [['none', 'None', 0], ['gentle', 'Gentle', 100], ['arch', 'Arch', 200], ['round', 'Round', 320], ['dip', 'Dip', -160]];
  /* Each text makes room for its own bend, about its own middle (several can be bent at once: a group, or texts picked together). */
  function setCurve(c, ids, deg, key) {
    var run = function () {
      ids.forEach(function (id) {
        var cur = c.L(id);
        if (!cur) return;
        var p = { curve: deg };
        if (deg && cur.h < cur.w * 0.6) { p.h = cur.w * 0.8; p.y = cur.y - (p.h - cur.h) / 2; }
        c.patch(id, p, key);
      });
    };
    if (!key && ids.length > 1 && c.batch) c.batch(run); else run();
  }
  function textEffects(c, body, ids, l) {
    var st = l.stroke || { width: 0, color: '#17131F' };
    var s = c.ui.section('Outline');
    s.setAttribute('data-le-help', 'effects.outline');
    var sb = s.querySelector('.sx-sec-body');
    var og = fxGrid('sxev-grid-3', 'Outline style');
    var curW = Math.round((st.width || 0) / k(c));
    OUTLINES.forEach(function (o) {
      var on = o[2] ? (curW === o[2] && String(st.color).toUpperCase() === o[3]) : !curW;
      og.appendChild(fxTile(o[1], on, function (x, w, h, ink) {
        fxWord(x, w, h, 30);
        if (o[2]) { x.lineJoin = 'round'; x.lineWidth = o[2] * 1.2; x.strokeStyle = o[3]; x.strokeText('Aa', w / 2, h / 2 + 2); }
        x.fillStyle = o[3] === '#FFFFFF' || o[3] === '#E8505B' ? '#17131F' : (o[2] ? '#F2D594' : ink.text);
        if (o[3] === '#E8505B') x.fillStyle = '#FFFFFF';
        x.fillText('Aa', w / 2, h / 2 + 2);
      }, function () { put(c, ids, { stroke: o[2] ? { width: o[2] * k(c), color: o[3] } : null }); c.renderPanel(true); }, 'effects.outline.' + o[0]));
    });
    sb.appendChild(og);
    sb.appendChild(c.ui.slider({ label: 'Thickness', min: 0, max: 40, value: Math.round((st.width || 0) / k(c)), onInput: function (v, key) {
      var cur = c.L(ids[0]);
      var next = Object.assign({ color: '#17131F' }, cur.stroke || {}, { width: v * k(c) });
      put(c, ids, { stroke: v ? next : null }, key);
    } }));
    sb.appendChild(c.ui.swatchBtn(st.color, 'Outline color', function (b) {
      c.colorPop(b, { value: st.color, title: 'Outline color', onChange: function (v, key) { var cur = c.L(ids[0]); put(c, ids, { stroke: Object.assign({ width: 3 * k(c) }, cur.stroke || {}, { color: v }) }, key); } });
    }));
    body.appendChild(s);
    var bg = l.background;
    var s2 = c.ui.section('Highlight behind text');
    s2.setAttribute('data-le-help', 'effects.textbg');
    var b2 = s2.querySelector('.sx-sec-body');
    var hg = fxGrid('sxev-grid-3', 'Highlight style');
    var hlCol = bg ? bg.color : '#F2D594';
    HIGHLIGHTS.forEach(function (p) {
      var v = p[2], on;
      if (!v) on = !bg;
      else on = !!bg && (bg.shape || 'line') === v.shape && Math.round(bg.tilt || 0) === v.tilt && (Math.round((bg.soft || 0) / k(c)) > 0) === (v.soft > 0);
      hg.appendChild(fxTile(p[1], on, function (x, w, h, ink) {
        fxWord(x, w, h, 15);
        var lines = ['Big', 'news'], lh = 18, y0 = h / 2 - lh / 2 + 1;
        if (v) {
          x.save();
          x.globalAlpha = v.opacity;
          x.fillStyle = hlCol;
          if (v.soft) { x.shadowColor = hlCol; x.shadowBlur = 10; }
          x.translate(w / 2, h / 2); x.rotate(v.tilt * Math.PI / 180); x.translate(-w / 2, -h / 2);
          var rr = function (rx, ry, rw, rh, r) { r = Math.min(r, rh / 2, rw / 2); x.beginPath(); x.moveTo(rx + r, ry); x.arcTo(rx + rw, ry, rx + rw, ry + rh, r); x.arcTo(rx + rw, ry + rh, rx, ry + rh, r); x.arcTo(rx, ry + rh, rx, ry, r); x.arcTo(rx, ry, rx + rw, ry, r); x.closePath(); x.fill(); };
          if (v.shape === 'block') rr(w / 2 - 30, y0 - 12, 60, lh * 2 + 6, v.radius / 3);
          else lines.forEach(function (t, i) { var tw = x.measureText(t).width; var mk = v.shape === 'marker'; rr(w / 2 - tw / 2 - 5, y0 + i * lh - (mk ? 1 : 8), tw + 10, mk ? 8 : 16, v.radius / 3); });
          x.restore();
        }
        x.fillStyle = v ? '#17131F' : ink.text;
        lines.forEach(function (t, i) { x.fillText(t, w / 2, y0 + i * lh); });
      }, function () {
        if (!v) put(c, ids, { background: null });
        else put(c, ids, { background: { color: hlCol, shape: v.shape, radius: v.radius >= 999 ? 999 : v.radius * k(c), padding: v.padding * k(c), padY: v.padY * k(c), soft: v.soft * k(c), opacity: v.opacity, tilt: v.tilt } });
        c.renderPanel(true);
      }, 'effects.textbg.' + p[0]));
    });
    b2.appendChild(hg);
    if (bg) {
      b2.appendChild(c.ui.swatchBtn(bg.color, 'Highlight color', function (b) {
        c.colorPop(b, { value: bg.color, title: 'Highlight color', onChange: function (v, key) { var cur = c.L(ids[0]); put(c, ids, { background: Object.assign({}, cur.background, { color: v }) }, key); } });
      }));
      b2.appendChild(c.ui.slider({ label: 'Roundness', min: 0, max: 100, value: bg.radius >= 999 ? 100 : Math.round(bg.radius / k(c) / 0.6), onInput: function (v, key) { var cur = c.L(ids[0]); put(c, ids, { background: Object.assign({}, cur.background, { radius: v >= 100 ? 999 : v * 0.6 * k(c) }) }, key); } }));
      var setBg = function (o, key) { var cur = c.L(ids[0]); put(c, ids, { background: Object.assign({}, cur.background, o) }, key); };
      var shRow = c.h('<div class="sxtf-row"><span class="sxtf-lab">Shape</span></div>');
      b2.appendChild(shRow);
      LE.pk.chips(shRow, [{ id: 'line', label: 'Each line' }, { id: 'block', label: 'One box' }, { id: 'marker', label: 'Marker' }], { value: bg.shape || 'line', label: 'Highlight shape', onChange: function (id) { setBg({ shape: id }); c.renderPanel(true); } }).el.classList.add('sxtf-chips');
      b2.appendChild(c.ui.slider({ label: 'Spread sideways', min: 0, max: 120, value: Math.round(bg.padding / k(c)), onInput: function (v, key) { setBg({ padding: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Spread up and down', min: 0, max: 120, value: Math.round((bg.padY || 0) / k(c)), reset: 0, onInput: function (v, key) { setBg({ padY: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Softness', min: 0, max: 100, value: Math.round((bg.soft || 0) / k(c)), reset: 0, onInput: function (v, key) { setBg({ soft: v * k(c) }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Opacity', min: 5, max: 100, value: Math.round((bg.opacity == null ? 1 : bg.opacity) * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { setBg({ opacity: v / 100 }, key); } }));
      b2.appendChild(c.ui.slider({ label: 'Tilt', min: -15, max: 15, value: Math.round(bg.tilt || 0), reset: 0, fmt: function (v) { return v + '°'; }, onInput: function (v, key) { setBg({ tilt: v }, key); } }));
    }
    body.appendChild(s2);
    var s3 = c.ui.section('Curve');
    s3.setAttribute('data-le-help', 'effects.curve');
    var cg = fxGrid('sxev-grid-3', 'Curve preset');
    CURVES.forEach(function (cv) {
      cg.appendChild(fxTile(cv[1], Math.round(l.curve || 0) === cv[2], function (x, w, h, ink) {
        var word = 'CURVED', deg = cv[2];
        x.fillStyle = ink.text; fxWord(x, w, h, 14);
        if (!deg) { x.fillText(word, w / 2, h / 2); return; }
        var ang = Math.min(Math.abs(deg), 340) * Math.PI / 180, tot = x.measureText(word).width, r = tot / ang, up = deg > 0;
        var cy = up ? h * 0.3 + r : h * 0.7 - r;
        var a = -tot / r / 2;
        for (var i = 0; i < word.length; i++) {
          var cw = x.measureText(word[i]).width, mid = a + cw / r / 2;
          x.save(); x.translate(w / 2 + Math.sin(mid) * r, up ? cy - Math.cos(mid) * r : cy + Math.cos(mid) * r);
          x.rotate(up ? mid : -mid); x.fillText(word[i], 0, 0); x.restore();
          a += cw / r;
        }
      }, function () { setCurve(c, ids, cv[2]); c.renderPanel(true); }, 'effects.curve.' + cv[0]));
    });
    s3.querySelector('.sx-sec-body').appendChild(cg);
    s3.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Curve', min: -100, max: 100, value: Math.round((l.curve || 0) / 4), fmt: function (v) { return v; }, onInput: function (v, key) { setCurve(c, ids, v * 4, key); } }));
    body.appendChild(s3);
    ((P._hooks || {}).textEffects || []).forEach(function (f) { try { f(c, body, ids, l); } catch (e) { if (window.console) console.error(e); } });   /* a failing hook must not take the rest of the panel down. Poster type (le-studio-textfx.js) */
  }
  function imageEffects(c, body, ids, l) {
    var s = fold(c, 'Corners & border', 'effects.corners', { active: !!l.radius || !!(l.border && l.border.width) });
    var sb = s.querySelector('.sx-sec-body');
    var m = Math.min(l.w, l.h);
    sb.appendChild(help(c.ui.slider({ label: 'Corners', min: 0, max: 50, value: Math.round((l.radius || 0) / m * 100), fmt: function (v) { return v + '%'; }, onInput: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { radius: v / 100 * Math.min(cur.w, cur.h) }, key); } }), 'effects.radius'));
    var bd = l.border || { width: 0, color: '#FFFFFF' };
    sb.appendChild(help(c.ui.slider({ label: 'Border', min: 0, max: 60, value: Math.round((bd.width || 0) / k(c)), onInput: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { border: v ? Object.assign({ color: '#FFFFFF' }, cur.border || {}, { width: v * k(c) }) : null }, key); } }), 'effects.border'));
    sb.appendChild(c.ui.swatchBtn(bd.color, 'Border colour', function (b) {
      c.colorPop(b, { value: bd.color, title: 'Border colour', onChange: function (v, key) { var cur = c.L(ids[0]); c.patch(ids, { border: Object.assign({ width: 8 * k(c) }, cur.border || {}, { color: v }) }, key); } });
    }));
    body.appendChild(s);
    var s2 = fold(c, 'Frame shape', 'effects.mask', { help: 'effects.mask', active: !!l.mask && l.mask !== 'none' });
    var fb = s2.querySelector('.sx-sec-body');
    /* None first, with its word beside the icon; then each group under its name. */
    var off = c.h('<button type="button" class="sx-chip sx-frame-none" aria-pressed="' + (!l.mask || l.mask === 'none') + '">' + c.ic('x') + '<span>No frame</span></button>');
    off.onclick = function () { c.patch(ids, { mask: 'none', maskCells: '' }); c.renderPanel(true); };
    fb.appendChild(off);
    FRAME_GROUPS.forEach(function (fg) {
      fb.appendChild(c.h('<h4 class="sx-frame-group">' + c.esc(fg[1]) + '</h4>'));
      var g = grid('sx-grid-4'), here = false;
      framesIn(fg[0]).forEach(function (mk) {
        var sp = c.shapeSpec(mk[0]);
        if (l.mask === mk[0]) here = true;
        var b = c.h('<button type="button" class="sx-tile" aria-pressed="' + (l.mask === mk[0]) + '" aria-label="' + c.esc(mk[1]) + '" title="' + c.esc(mk[1]) + '">' + (sp ? '<span class="sx-frame-art">' + shapeThumb(c, sp, 40) + '</span>' : c.ic('frame')) + '</button>');
        /* another frame starts from its own pieces */
        b.onclick = function () { c.patch(ids, { mask: mk[0], maskCells: '' }); c.renderPanel(true); };
        g.appendChild(b);
      });
      fb.appendChild(g);
      /* the pieces of a puzzle or tile frame, right under its group (one photo selected) */
      if (here && ids.length === 1) { var ph = c.h('<div class="sx-pieces-slot"></div>'); fb.appendChild(ph); framePieces(c, ph); }
    });
    body.appendChild(s2);
  }
  /* ---------- The pieces of a puzzle or tile frame ----------
     Which pieces the selected photo shows (layer.maskCells: one character per piece, row by row, '1' shown, '0' hidden).
     A small plan of the frame: tap a piece to hide it or bring it back; Shuffle moves the hidden ones somewhere else;
     Show all brings every piece back. Drawn into `host` under the frames, in Edit photo > Frame shape and in
     Elements > Frames, and kept in step with the page (undo, another photo selected, another frame). */
  var PIECES = { host: null, bound: false };
  function pieceState(c, l) {
    var sp = l && l.type === 'image' && l.mask && l.mask !== 'none' ? c.shapeSpec(l.mask) : null;
    if (!sp || !sp.cells) return null;
    var g = sp.cells, n = g.cols * g.rows, shown = l.maskCells, i;
    if (typeof shown !== 'string' || shown.length !== n || shown.indexOf('1') < 0) {
      var a = [];
      for (i = 0; i < n; i++) a.push('1');
      g.missing.forEach(function (m) { a[m[0] * g.cols + m[1]] = '0'; });
      shown = a.join('');
    }
    return { cols: g.cols, rows: g.rows, n: n, shown: shown, hidden: n - shown.replace(/0/g, '').length };
  }
  /* The same number of hidden pieces in other places; from a full frame, about one piece in five. */
  function shufflePieces(st) {
    var k = Math.min(st.n - 1, st.hidden || Math.max(1, Math.round(st.n * 0.2))), out = st.shown;
    for (var t = 0; t < 12 && out === st.shown; t++) {
      var idx = [], a = [], i;
      for (i = 0; i < st.n; i++) { idx.push(i); a.push('1'); }
      for (i = 0; i < k; i++) { var j = i + Math.floor(Math.random() * (st.n - i)), sw = idx[i]; idx[i] = idx[j]; idx[j] = sw; a[idx[i]] = '0'; }
      out = a.join('');
    }
    return out;
  }
  function framePieces(c, host) {
    PIECES.host = host;
    if (!PIECES.bound && c.scene && c.scene.on) {
      PIECES.bound = true;
      var again = function () { var hst = PIECES.host; if (hst && hst.isConnected) drawPieces(c, hst); };
      c.scene.on('change', again); c.scene.on('history', again); c.scene.on('select', again);
    }
    drawPieces(c, host);
  }
  function drawPieces(c, host, focus, say) {
    var l = c.one(), st = pieceState(c, l), sig = st ? l.id + '|' + l.mask + '|' + st.shown : '';
    if (focus == null && !say && host.getAttribute('data-sig') === sig) return;
    host.setAttribute('data-sig', sig);
    host.innerHTML = '';
    if (!st) return;
    var box = c.h('<div class="sx-pieces" data-le-help="effects.pieces"><h4>Pieces that show</h4></div>');
    var ratio = Math.max(0.5, Math.min(2, (l.w / st.cols) / (l.h / st.rows)));
    var plan = c.h('<div class="sx-pieces-plan" role="group" aria-label="Pieces of the frame" style="grid-template-columns:repeat(' + st.cols + ',minmax(0,1fr));max-width:' + st.cols * 56 + 'px"></div>');
    var set = function (shown, at, words) { c.patch(l.id, { maskCells: shown }); drawPieces(c, host, at == null ? -1 : at, words); };
    for (var i = 0; i < st.n; i++) (function (k) {
      var on = st.shown.charAt(k) === '1';
      var b = c.h('<button type="button" class="sx-piece" aria-pressed="' + on + '" aria-label="Piece ' + (k + 1) + ' of ' + st.n + ', ' + (on ? 'shown' : 'hidden') + '" style="aspect-ratio:' + ratio.toFixed(3) + '"></button>');
      b.onclick = function () {
        if (on && st.n - st.hidden <= 1) { drawPieces(c, host, k, 'One piece always stays.'); return; }
        set(st.shown.slice(0, k) + (on ? '0' : '1') + st.shown.slice(k + 1), k);
      };
      plan.appendChild(b);
    })(i);
    box.appendChild(plan);
    var row = c.h('<div class="sx-row sx-pieces-acts"></div>');
    var sh = c.h('<button type="button" class="sx-chip" data-piece-act="shuffle">' + c.ic('shuffle') + '<span>Shuffle</span></button>');
    sh.onclick = function () { set(shufflePieces(st), -2); };
    var all = c.h('<button type="button" class="sx-chip" data-piece-act="all"' + (st.hidden ? '' : ' disabled') + '>' + c.ic('eye') + '<span>Show all</span></button>');
    all.onclick = function () { set(new Array(st.n + 1).join('1'), -2); };
    row.appendChild(sh); row.appendChild(all);
    box.appendChild(row);
    box.appendChild(c.h('<p class="sx-note is-muted" aria-live="polite">' + c.esc(say || (st.hidden ? st.hidden + ' of ' + st.n + ' hidden. Press a piece to hide it or bring it back.' : 'Press a piece to hide it. Shuffle chooses some for you.')) + '</p>'));
    host.appendChild(box);
    /* keep the keyboard where it was: on the piece just tapped, or on Shuffle */
    if (focus >= 0 && plan.children[focus]) plan.children[focus].focus({ preventScroll: true });
    else if (focus === -2) sh.focus({ preventScroll: true });
  }
  U.framePieces = framePieces;
})();
