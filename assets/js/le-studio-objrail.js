/* JustEdit studio: the phone's object toolbar (deferred module "objrail", loaded by le-studio-lazy.js on the first selection
   on a phone). A slim labelled bar while something is selected: a row across the top of the canvas, just under the header,
   when the phone is upright (width is what limits the page there, and the left edge is the system's back swipe), and a
   column on the left edge when it is on its side (height is short there). Either way the common object
   actions are one tap away: Delete, Duplicate, Behind (when items are stacked where you tapped: selects the one under it),
   Effects, Opacity, Forward, Backward, Lock and Layers. Every button runs the
   studio's own command (the same ones the toolbar's More and the right-click menu use), so nothing here is a second copy.

   Effects opens a layered view of the selected object's effects: each effect (shadow, outline, highlight, gradient colour,
   curve, the poster type looks, a photo's filter and border, and any Expert effects) is one row, top drawn in front. A row
   can be opened in the Effects panel, hidden and shown again, removed, and (Expert effects, whose order changes the look)
   moved up or down. A hidden effect's value is kept in layer.fxHidden (le-objects.js), so Show puts it back exactly and it
   survives saving. Every change is one undo step.

   The page fits below the row or beside the column (S.fitTop / S.fitLeft, read by fit() in le-studio.js), the way it
   already fits above the sheet. "Hide" folds the bar into a small Tools tab (remembered in localStorage 'le-objrail-folded'). Desktop is unchanged. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE) return;

  var C = null, rail = null, tab = null, lastKey = '', fitDue = null, popOpen = false, status = '';
  var FOLD_KEY = 'le-objrail-folded';
  var TYPE_WORD = { text: 'text', image: 'photo', shape: 'shape', svg: 'graphic', path: 'drawing', group: 'group' };

  function esc(s) { return C ? C.esc(s) : String(s); }
  function ic(n) { return C.ic(n); }
  function folded() { return !!(C && C.lsGet(FOLD_KEY, false)); }

  /* ---------- When the column shows ---------- */
  function wanted() {
    if (!C || !C.isPhone() || !C.S.project) return false;
    var root = document.getElementById('sx');
    if (root && root.classList.contains('is-start')) return false;
    if (!C.sel().length || C.S.editing || C.S.preview || C.scene.tool() !== 'select') return false;
    /* Upright, a sheet pulled up past its peek (More, Text, a tall panel) means the person is working in the sheet: the
       column steps aside so the page keeps its room, and is back when the sheet goes down. On its side, short columns. */
    var h = C.E.stage.clientHeight, snap = C.sheet ? C.sheet() : null;
    if (portrait()) return !(snap && snap !== 'peek') && h >= ROW + 200;
    return h >= 72;
  }

  function btn(cmd, icon, label, o) {
    o = o || {};
    return '<button type="button" class="sx-orail-b' + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" aria-label="' + esc(o.aria || label) + '"' +
      (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (o.disabled ? ' disabled' : '') + (o.popup ? ' aria-haspopup="dialog"' : '') + '>' +
      ic(icon) + '<span>' + esc(label) + '</span>' + (o.badge ? '<b class="sx-orail-n" aria-hidden="true">' + esc(o.badge) + '</b>' : '') + '</button>';
  }

  function railHtml(ids) {
    var one = ids.length === 1 ? C.L(ids[0]) : null;
    var locked = ids.every(function (id) { var x = C.L(id); return x && x.locked; });
    var n = one ? effects(one).filter(function (r) { return r.on; }).length : 0;
    return btn('del', 'trash', 'Delete', { cls: 'is-danger', aria: locked ? 'Delete (unlock first)' : 'Delete', disabled: locked }) +
      btn('dup', 'copy', 'Duplicate') +
      (behind(ids) ? btn('objBehind', 'hand', 'Behind', { aria: 'Select the item behind' }) : '') +
      (one && one.type !== 'group' ? btn('objFx', 'sparkle', 'Effects', { aria: 'Effects on this ' + (TYPE_WORD[one.type] || 'item') + (n ? ', ' + n + ' on' : ''), popup: true, badge: n ? String(n) : '' }) : '') +
      btn('opacity', 'opacity', 'Opacity', { aria: 'Transparency', popup: true }) +
      btn('order:forward', 'front', 'Forward', { aria: 'Bring forward' }) +
      btn('order:backward', 'back2', 'Backward', { aria: 'Send backward' }) +
      btn(locked ? 'unlock' : 'lock', locked ? 'lock' : 'unlock', locked ? 'Unlock' : 'Lock', { pressed: locked }) +
      btn('layers', 'layers', 'Layers', { aria: 'All layers' }) +
      btn('objDone', 'check', 'Done', { aria: 'Done: back to adding things' }) +
      '<button type="button" class="sx-orail-b sx-orail-fold" data-orail="fold" aria-label="Hide these tools">' + ic('x') + '<span>Hide</span></button>';
  }

  function build() {
    if (rail) return;
    rail = document.createElement('div');
    rail.className = 'sx-orail';
    rail.id = 'sx-objrail';
    rail.setAttribute('role', 'toolbar');
    rail.setAttribute('aria-orientation', 'vertical');
    rail.setAttribute('aria-label', 'Selected item');
    rail.hidden = true;
    tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'sx-orail-tab';
    tab.id = 'sx-objrail-tab';
    tab.setAttribute('data-orail', 'unfold');
    tab.setAttribute('aria-label', 'Show the tools for the selected item');
    tab.hidden = true;
    tab.innerHTML = ic('chev') + '<span>Tools</span>';
    C.E.stage.appendChild(rail);
    C.E.stage.appendChild(tab);
    /* The studio's click delegation on #sx runs each button's data-cmd; the column is outside the scene, so a tap here is
       never a canvas tap. */
    rail.addEventListener('click', function (e) {
      var f = e.target.closest('[data-orail="fold"]');
      if (f) { C.lsSet(FOLD_KEY, true); update(true); try { tab.focus({ preventScroll: true }); } catch (er) {} }
    });
    tab.addEventListener('click', function () {
      C.lsSet(FOLD_KEY, false); update(true);
      var first = rail.querySelector('button:not([disabled])');
      if (first) try { first.focus({ preventScroll: true }); } catch (er) {}
    });
    /* Arrow keys move along the bar (across when it is a row, down when it is a column). */
    rail.addEventListener('keydown', function (e) {
      var across = rail.classList.contains('is-top');
      var next = across ? 'ArrowRight' : 'ArrowDown', prev = across ? 'ArrowLeft' : 'ArrowUp';
      if (e.key !== next && e.key !== prev && e.key !== 'Home' && e.key !== 'End') return;
      var list = [].slice.call(rail.querySelectorAll('button:not([disabled])'));
      var i = list.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      var j = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (i + (e.key === next ? 1 : -1) + list.length) % list.length;
      list[j].focus();
    });
    rail.addEventListener('scroll', edges, { passive: true });
  }

  /* Soft fades at the ends while more buttons are scrolled out of view (the row on a narrow phone, a short column). */
  function edges() {
    if (!rail) return;
    var across = rail.classList.contains('is-top');
    rail.classList.toggle('is-more-up', across ? rail.scrollLeft > 2 : rail.scrollTop > 2);
    rail.classList.toggle('is-more-down', across ? rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2 : rail.scrollTop + rail.clientHeight < rail.scrollHeight - 2);
  }

  /* A short canvas (a phone on its side, the sheet open) cannot hold one column: the buttons go into a few short columns
     instead (a grid that flows down then across), so every one stays on screen without scrolling. A tall canvas keeps the
     single column, scrolling if it must. */
  var ROW = 48;
  function portrait() { return window.innerHeight >= window.innerWidth; }
  function layout() {
    var top = portrait();
    rail.classList.toggle('is-top', top);
    tab.classList.toggle('is-top', top);
    rail.setAttribute('aria-orientation', top ? 'horizontal' : 'vertical');
    /* upright: a row under the header (and under the size bar when that is showing at the top of the canvas) */
    var bar = C.E.bar, under = bar && !bar.hidden && bar.offsetHeight ? bar.offsetTop + bar.offsetHeight + 8 : 8;
    rail.style.top = top ? under + 'px' : '';
    tab.style.top = top ? (under - 8) + 'px' : '';
    if (top) { rail.classList.remove('is-wrap'); rail.style.gridTemplateRows = ''; return; }
    var n = rail.querySelectorAll('.sx-orail-b').length;
    var room = C.E.stage.clientHeight - 16 - 10;
    var per = Math.max(1, Math.floor(room / ROW));
    var wrap = !portrait() && per <= 5 && per < n;
    rail.classList.toggle('is-wrap', wrap);
    rail.style.gridTemplateRows = wrap ? 'repeat(' + per + ', ' + ROW + 'px)' : '';
  }

  /* The page fits below the row or beside the column: insets the studio's fit() reads. The page only moves when the bar
     would actually cover it (most designs have room to spare above and beside them), so what was just tapped stays under
     the finger; and only when the view follows fit (not after the person zoomed in by hand). */
  var shrunk = false;
  function covers(left, top) {
    var pr = C.scene.pageRect ? C.scene.pageRect() : null;
    if (!pr) return true;
    var sr = C.E.stage.getBoundingClientRect();
    return (top > 0 && pr.top < sr.top + top - 4) || (left > 0 && pr.left < sr.left + left - 4);
  }
  function setInset(left, top) {
    left = Math.round(left || 0); top = Math.round(top || 0);
    if ((C.S.fitLeft || 0) === left && (C.S.fitTop || 0) === top) return;
    C.S.fitLeft = left; C.S.fitTop = top;
    clearTimeout(fitDue);
    fitDue = setTimeout(function () {
      if (!C.S.autoFit || C.S.pointer) return;
      var need = left || top ? covers(left, top) : shrunk;
      if (!need) return;
      shrunk = !!(left || top);
      C.fit();
    }, 40);
  }

  /* One bottom bar at a time: while something is selected on a phone, the selection toolbar takes the tab bar's place
     (the tabs come back with Done or a tap on the empty canvas). */
  function selMode() {
    var root = document.getElementById('sx');
    if (!root) return;
    var on = !!(C.isPhone() && C.S.project && C.sel().length && !root.classList.contains('is-start'));
    if (root.classList.contains('is-objsel') === on) return;
    /* Picking something: the tab bar steps aside and the canvas grows, but the page stays where it is (le-studio.js
       holdView reads S.selGrow), so the thing just tapped does not jump. Done: the tabs come back and the page refits. */
    if (on) C.S.selGrow = Date.now();
    root.classList.toggle('is-objsel', on);
    if (!on) setTimeout(function () { if (C.S.autoFit && !C.S.pointer) { shrunk = false; C.fit(); } }, 60);
  }
  function update(force) {
    if (!C) return;
    build();
    selMode();
    var show = wanted();
    var fold = folded();
    if (!show) {
      rail.hidden = true; tab.hidden = true; lastKey = '';
      setInset(0);
      if (popOpen) closeFx();
      return;
    }
    tab.hidden = !fold;
    rail.hidden = fold;
    if (fold) { setInset(0); return; }
    var ids = C.sel();
    var key = ids.join(',') + '|' + ids.map(function (id) { var x = C.L(id); return x ? (x.locked ? 'L' : '') + JSON.stringify([x.shadow, x.stroke, x.background, x.fill && x.fill.type, x.curve, x.tfx, x.filter, x.border, x.fx && x.fx.map(function (e) { return e.on; })]) : ''; }).join(',') + (behind(ids) ? '|B' : '');
    if (force || key !== lastKey) {
      var had = rail.contains(document.activeElement) ? document.activeElement.getAttribute('data-cmd') || document.activeElement.getAttribute('data-orail') : null;
      rail.innerHTML = railHtml(ids);
      lastKey = key;
      if (had) { var tw = rail.querySelector('[data-cmd="' + had + '"], [data-orail="' + had + '"]'); if (tw) try { tw.focus({ preventScroll: true }); } catch (e) {} }
    }
    layout();
    requestAnimationFrame(function () {
      if (rail.hidden) return;
      edges();
      var sr = C.E.stage.getBoundingClientRect(), rr = rail.getBoundingClientRect();
      if (rail.classList.contains('is-top')) setInset(0, rr.bottom - sr.top + 8);
      else setInset(rr.right - sr.left + 8, 0);
    });
  }

  /* ---------- The layered view of the selected object's effects ---------- */
  var WARP_NAME = { flag: 'Flag', wave: 'Wave', arch: 'Arch', valley: 'Valley', bulge: 'Bulge', rise: 'Rise' };
  var TFX_PARTS = [
    ['echo', 'Echo copies'], ['repeat', 'Repeated band'], ['rough', 'Worn print'], ['skew', 'Lean'], ['warp', 'Bend'], ['ring', 'Round badge'], ['stack', 'Fit each line to the width']
  ];
  var HELP = { shadow: 'effects.shadow', stroke: 'effects.outline', background: 'effects.textbg', curve: 'effects.curve', tfx: 'effects.postertype', border: 'effects.corners' };

  function fxName(type) {
    var d = LE.fx && LE.fx.get ? LE.fx.get(type) : null;
    if (d && d.name) return d.name;
    var w = String(type || 'effect').replace(/[.\-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  function rgbaWord(c) { return typeof c === 'string' ? c : ''; }

  /* Every effect on a layer, front first. A row: { key, name, note, on, kind: 'field' | 'tfx' | 'fx', field, part, id, swatch } */
  function effects(l) {
    var out = [], hid = l.fxHidden || {};
    function field(k, name, note, sw) {
      var live = k === 'curve' ? !!l.curve : k === 'fill' ? !!(l.fill && typeof l.fill === 'object') : !!(l[k] && (k !== 'stroke' && k !== 'border' || l[k].width));
      if (live) out.push({ key: k, kind: 'field', field: k, name: name, note: note(l[k]), on: true, swatch: sw ? sw(l[k]) : '' });
      else if (hid[k] != null) out.push({ key: k, kind: 'field', field: k, name: name, note: note(hid[k]), on: false, swatch: sw ? sw(hid[k]) : '' });
    }
    /* Expert effects run in list order, so the last one is in front. */
    var fx = l.fx || [];
    for (var i = fx.length - 1; i >= 0; i--) {
      var e = fx[i];
      out.push({ key: 'fx:' + e.id, kind: 'fx', id: e.id, index: i, name: fxName(e.type), note: e.amount != null && e.amount < 1 ? Math.round(e.amount * 100) + '% strength' : 'Expert effect', on: e.on !== false });
    }
    if (l.type === 'text') {
      var tf = l.tfx || {}, htf = hid.tfx || {};
      TFX_PARTS.forEach(function (p) {
        var v = tf[p[0]] != null ? tf[p[0]] : htf[p[0]];
        if (v == null || v === false) return;
        var note = p[0] === 'warp' ? (WARP_NAME[v.kind] || 'Bend') + ', ' + Math.round(Math.abs(v.amount) * 100) + '%' : p[0] === 'skew' ? Math.round(v) + '°' : p[0] === 'echo' ? v.count + ' copies' : p[0] === 'repeat' ? v.rows + (v.rows === 1 ? ' row' : ' rows') : 'Poster type';
        out.push({ key: 'tfx:' + p[0], kind: 'tfx', part: p[0], name: p[1], note: note, on: tf[p[0]] != null });
      });
      field('curve', 'Curve', function (v) { return (v > 0 ? 'Arch, ' : 'Dip, ') + Math.round(Math.abs(v) / 4); });
      field('fill', 'Gradient colour', function (v) { return v && v.type === 'radial' ? 'Radial' : v && v.type === 'rich' ? 'Picture fill' : 'Linear'; },
        function (v) { return v && v.colors ? 'linear-gradient(90deg,' + v.colors.slice(0, 4).map(rgbaWord).join(',') + ')' : ''; });
      field('stroke', 'Outline', function (v) { return Math.round(v.width) + ' px'; }, function (v) { return v.color; });
    }
    if (l.type === 'shape') field('stroke', 'Border', function (v) { return Math.round(v.width) + ' px'; }, function (v) { return v.color; });
    if (l.type === 'image') {
      field('filter', 'Filter', function (v) { return String(v.name).replace(/^\w/, function (c) { return c.toUpperCase(); }) + (v.intensity != null && v.intensity < 100 ? ', ' + Math.round(v.intensity) + '%' : ''); });
      field('border', 'Border', function (v) { return Math.round(v.width) + ' px'; }, function (v) { return v.color; });
    }
    field('shadow', 'Shadow', function (v) { return 'Blur ' + Math.round(v.blur || 0); }, function (v) { return v.color; });
    if (l.type === 'text') field('background', 'Highlight behind text', function (v) { return v.shape === 'block' ? 'One box' : v.shape === 'marker' ? 'Marker' : 'Each line'; }, function (v) { return v.color; });
    return out;
  }

  /* One undo step for a change made of several patches (a field cleared, then its new value). */
  function step(fn) { C.batch(fn); }
  function stash(l, k, v) {
    var h = Object.assign({}, l.fxHidden || {});
    if (v == null) delete h[k]; else h[k] = v;
    C.scene.update(l.id, { fxHidden: null });
    if (Object.keys(h).length) C.scene.update(l.id, { fxHidden: h });
  }
  function setTfx(l, next) {
    C.scene.update(l.id, { tfx: null });
    var t = LE.Scene && LE.Scene.tfxOf ? LE.Scene.tfxOf(next) : next;
    if (t) C.scene.update(l.id, { tfx: t });
  }
  function offValue(k) { return k === 'curve' ? 0 : null; }

  function toggle(l, r) {
    if (r.kind === 'fx') {
      var fx = (l.fx || []).map(function (e) { return e.id === r.id ? Object.assign({}, e, { on: !r.on }) : e; });
      C.patch(l.id, { fx: fx });
    } else if (r.kind === 'tfx') {
      var tf = Object.assign({}, l.tfx || {}), htf = Object.assign({}, (l.fxHidden || {}).tfx || {});
      step(function () {
        if (r.on) { htf[r.part] = tf[r.part]; delete tf[r.part]; } else { tf[r.part] = htf[r.part]; delete htf[r.part]; }
        setTfx(l, tf);
        stash(C.L(l.id), 'tfx', Object.keys(htf).length ? htf : null);
      });
    } else {
      var k = r.field;
      step(function () {
        if (r.on) {
          var keep = JSON.parse(JSON.stringify(l[k]));
          var off = {}; off[k] = null; C.scene.update(l.id, off);
          if (k === 'curve') { off[k] = 0; C.scene.update(l.id, off); }
          stash(C.L(l.id), k, keep);
        } else {
          var back = JSON.parse(JSON.stringify((l.fxHidden || {})[k]));
          var on = {}; on[k] = null; C.scene.update(l.id, on);   /* replaced whole, never merged into what is there */
          on[k] = back; C.scene.update(l.id, on);
          stash(C.L(l.id), k, null);
        }
      });
    }
    status = r.name + (r.on ? ' hidden. Show brings it back.' : ' shown.');
  }

  function removeRow(l, r) {
    if (r.kind === 'fx') {
      C.patch(l.id, { fx: (l.fx || []).filter(function (e) { return e.id !== r.id; }) });
    } else if (r.kind === 'tfx') {
      step(function () {
        var tf = Object.assign({}, l.tfx || {}); delete tf[r.part];
        setTfx(l, tf);
        var htf = Object.assign({}, (l.fxHidden || {}).tfx || {}); delete htf[r.part];
        stash(C.L(l.id), 'tfx', Object.keys(htf).length ? htf : null);
      });
    } else {
      step(function () {
        var p = {}; p[r.field] = null; C.scene.update(l.id, p);
        if (r.field === 'curve') { p.curve = offValue('curve'); C.scene.update(l.id, p); }
        stash(C.L(l.id), r.field, null);
      });
    }
    status = r.name + ' removed. Undo brings it back.';
  }

  function move(l, r, dir) {
    var fx = (l.fx || []).slice(), i = r.index, j = i + (dir === 'up' ? 1 : -1);   /* up the list = later in the stack = in front */
    if (j < 0 || j >= fx.length) return;
    var t = fx[i]; fx[i] = fx[j]; fx[j] = t;
    C.patch(l.id, { fx: fx });
  }

  /* Open the row's own controls: the Effects panel at its section (the colour picker for a gradient, Filters for a filter). */
  function editRow(l, r) {
    closeFx();
    if (r.kind === 'field' && r.field === 'fill') { var sw = C.E.tool.querySelector('[data-cmd="textColor"]'); if (sw) { sw.click(); return; } }
    if (r.kind === 'field' && r.field === 'filter') { C.openPanel('filters'); return; }
    C.openPanel('effects');
    var id = r.kind === 'tfx' ? HELP.tfx : HELP[r.field];
    if (!id) return;
    var tries = 0;
    (function seek() {
      var sec = C.E.panelBody && C.E.panelBody.querySelector('[data-le-help="' + id + '"]');
      if (sec) { try { sec.scrollIntoView({ block: 'start', behavior: C.reduced && C.reduced() ? 'auto' : 'smooth' }); } catch (e) { sec.scrollIntoView(); } return; }
      if (++tries < 20) setTimeout(seek, 100);
    })();
  }

  function fxBody(l) {
    var rows = effects(l), lk = !!l.locked;
    var word = TYPE_WORD[l.type] || 'item';
    var body = document.createElement('div');
    body.className = 'sx-ofx';
    var reorderable = (l.fx || []).length > 1;
    if (!rows.length) {
      body.innerHTML = '<p class="sx-ofx-empty">No effects on this ' + esc(word) + ' yet. Add a shadow, an outline or another look, then each one shows here as a layer.</p>';
    } else {
      body.innerHTML = '<p class="sx-ofx-note">' + (rows.length === 1 ? 'One effect' : rows.length + ' effects') + ' on this ' + esc(word) + '. The top one is drawn in front.' + (lk ? ' Unlock it to change them.' : '') + '</p>' +
        '<ol class="sx-ofx-list" aria-label="Effects, front first">' + rows.map(function (r, i) {
          var canMove = r.kind === 'fx' && reorderable;
          return '<li class="sx-ofx-row' + (r.on ? '' : ' is-off') + '" data-row="' + i + '">' +
            '<button type="button" class="sx-ofx-main" data-ofx="edit" aria-label="Change ' + esc(r.name) + '"' + (lk ? ' disabled' : '') + '>' +
              '<i class="sx-ofx-sw' + (r.swatch ? '' : ' is-none') + '" aria-hidden="true"' + (r.swatch ? ' style="background:' + esc(r.swatch) + '"' : '') + '></i>' +
              '<span class="sx-ofx-txt"><strong>' + esc(r.name) + '</strong><small>' + esc(r.on ? r.note : 'Hidden. ' + r.note) + '</small></span></button>' +
            '<span class="sx-ofx-acts">' +
              (canMove ? '<button type="button" class="sx-ofx-act" data-ofx="up" aria-label="Move ' + esc(r.name) + ' up"' + (lk || r.index === (l.fx.length - 1) ? ' disabled' : '') + '>' + ic('front') + '<span>Up</span></button>' +
                '<button type="button" class="sx-ofx-act" data-ofx="down" aria-label="Move ' + esc(r.name) + ' down"' + (lk || r.index === 0 ? ' disabled' : '') + '>' + ic('back2') + '<span>Down</span></button>' : '') +
              '<button type="button" class="sx-ofx-act" data-ofx="toggle" aria-pressed="' + !r.on + '" aria-label="' + (r.on ? 'Hide ' : 'Show ') + esc(r.name) + '"' + (lk ? ' disabled' : '') + '>' + ic(r.on ? 'eye' : 'eyeOff') + '<span>' + (r.on ? 'Hide' : 'Show') + '</span></button>' +
              '<button type="button" class="sx-ofx-act is-danger" data-ofx="remove" aria-label="Remove ' + esc(r.name) + '"' + (lk ? ' disabled' : '') + '>' + ic('trash') + '<span>Remove</span></button>' +
            '</span></li>';
        }).join('') + '</ol>';
    }
    body.insertAdjacentHTML('beforeend', '<p class="sx-ofx-status" role="status">' + esc(status) + '</p><div class="sx-ofx-foot"><button type="button" class="btn btn-primary sx-ofx-add" data-ofx="add"' + (lk ? ' disabled' : '') + '>' + ic('sparkle') + '<span>' + (rows.length ? 'Add or change effects' : 'Add an effect') + '</span></button>' +
      '<button type="button" class="btn sx-ofx-layers" data-ofx="layers">' + ic('layers') + '<span>All layers</span></button></div>');
    body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ofx]');
      if (!b || b.disabled) return;
      e.stopPropagation();
      var cur = C.one();
      if (!cur) { closeFx(); return; }
      var what = b.getAttribute('data-ofx');
      if (what === 'add') { closeFx(); C.openPanel('effects'); return; }
      if (what === 'layers') { closeFx(); C.openPanel('layers', { tab: 'layers' }); return; }
      var li = b.closest('[data-row]');
      var r = li ? effects(cur)[Number(li.getAttribute('data-row'))] : null;
      if (!r) return;
      if (what === 'edit') { editRow(cur, r); return; }
      if (what === 'toggle') toggle(cur, r);
      else if (what === 'remove') removeRow(cur, r);
      else if (what === 'up' || what === 'down') move(cur, r, what);
      redrawFx(what, r.key);
    });
    return body;
  }

  function anchor() { return rail && rail.querySelector('[data-cmd="objFx"]'); }
  function openFx(el) {
    var l = C.one();
    if (!l) return;
    status = '';
    C.openPop(el || anchor(), fxBody(l), { title: 'Effects on this ' + (TYPE_WORD[l.type] || 'item'), cls: 'sx-pop-ofx' });
    popOpen = true;
  }
  function closeFx() { if (popOpen && C.E.pop.classList.contains('sx-pop-ofx')) C.closePop(); popOpen = false; }
  /* Redraw the open list in place (after a change, undo or redo), keeping focus on the same control of the same effect. */
  function redrawFx(what, key) {
    if (!popOpen || C.E.pop.hidden || !C.E.pop.classList.contains('sx-pop-ofx')) { popOpen = false; return; }
    var l = C.one();
    var bodyEl = C.E.pop.querySelector('.sx-pop-body');
    if (!l || !bodyEl) { closeFx(); return; }
    var scroll = bodyEl.scrollTop;
    bodyEl.innerHTML = '';
    bodyEl.appendChild(fxBody(l));
    bodyEl.scrollTop = scroll;
    if (what && key) {
      var rows = effects(l), i = -1;
      rows.forEach(function (r, n) { if (r.key === key) i = n; });
      var target = i >= 0 ? bodyEl.querySelector('[data-row="' + i + '"] [data-ofx="' + (what === 'remove' ? 'toggle' : what) + '"]') : null;
      if (!target || target.disabled) target = bodyEl.querySelector('[data-ofx="add"]');
      if (target) try { target.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  /* ---------- Behind: an item under another, one tap away ----------
     The point of the last plain tap on the canvas (no drag), or the middle of the selection when it was picked some other
     way. When more than one item is stacked there, Behind selects the next one down, and from the last one back to the
     front, so each tap goes one layer deeper. Locked items count: once selected, the column offers Unlock. */
  var tapAt = null, downAt = null;
  function stackAt(ids) {
    if (!C || ids.length !== 1 || !C.scene.layersAt) return null;
    var p = tapAt;
    if (!p || p.sel !== ids[0] && p.sel !== '*') {
      var l = C.L(ids[0]);
      if (!l) return null;
      p = { x: l.x + l.w / 2, y: l.y + l.h / 2 };
    }
    var list = C.scene.layersAt(p.x, p.y);
    return list.indexOf(ids[0]) >= 0 && list.length > 1 ? list : null;
  }
  function behind(ids) { return !!stackAt(ids); }
  CMDS.objBehind = function (c) {
    if (!C) C = c;
    var ids = C.sel(), list = stackAt(ids);
    if (!list) return;
    var next = list[(list.indexOf(ids[0]) + 1) % list.length];
    if (tapAt) tapAt.sel = '*';   /* keep going down from the same point */
    C.scene.select([next]);
    if (tapAt) tapAt.sel = next;
  };
  function trackTaps(c) {
    var el = c.scene.el;
    el.addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
    window.addEventListener('pointerup', function (e) {
      var d = downAt; downAt = null;
      if (!d || !c.isPhone() || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || Date.now() - d.t > 600 || !el.contains(e.target)) return;
      var r = el.getBoundingClientRect(), p = c.scene._cssToDoc(e.clientX - r.left, e.clientY - r.top);
      setTimeout(function () { var s = c.sel(); tapAt = { x: p.x, y: p.y, sel: s.length === 1 ? s[0] : null }; update(true); }, 0);
    }, true);
  }

  /* Done: nothing selected, so the tab bar (Templates, Elements, Text, Photos, More) is back. */
  CMDS.objDone = function (c) { if (!C) C = c; C.closePop(); C.scene.select([]); };

  CMDS.objFx = function (c, arg, el) {
    if (!C) C = c;
    if (popOpen && !C.E.pop.hidden && C.E.pop.classList.contains('sx-pop-ofx')) { closeFx(); return; }
    openFx(el);
  };

  /* ---------- Wiring ---------- */
  function start(c) {
    if (C) return;
    C = c;
    var sc = c.scene;
    sc.on('select', function () { update(); if (popOpen) redrawFx(); });
    trackTaps(c);
    sc.on('change', function () { setTimeout(function () { update(); if (popOpen) redrawFx(); }, 0); });
    sc.on('edit-text', function () { setTimeout(update, 0); });
    sc.on('tool', function () { setTimeout(update, 0); });
    var later = c.debounce ? c.debounce(function () { update(); }, 120) : function () { update(); };
    window.addEventListener('resize', later);
    /* the stage grows and shrinks with the sheet: the column's shape follows at once, the rest a moment later */
    if (window.ResizeObserver) new ResizeObserver(function () { if (rail && !rail.hidden) layout(); later(); }).observe(c.E.stage);
    var root = document.getElementById('sx');
    if (root && window.MutationObserver) new MutationObserver(later).observe(root, { attributes: true, attributeFilter: ['class'] });
    update(true);
  }
  (H.init = H.init || []).push(start);
  /* Arrived after the studio started: start now with the studio's context. */
  if (window.LEStudio && window.LEStudio.scene) start(window.LEStudio);
  LE.objRail = { update: function () { update(true); }, effects: function (l) { return effects(l); }, open: function () { openFx(); } };
})();
