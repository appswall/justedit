/* JustEdit: the Pattern studio, the page /pattern-maker/studio/. One of the studio family: it stands on the shared lab shell
   (LE.lab, docs/STUDIO-LAB.md) and shares its page dress (gradient-studio.css, .gst-) with the Gradient studio. It brings the
   product's pattern makers together in one place; each kind is still drawn and edited by the code that owns it:
     icons and emoji   LE.patternMaker (le-pattern-maker.js) as part of this page (its `host` option), drawn by LE.motif
     geometric         LE.assets.patterns() (dots, stripes, gingham…), through LE.patternTiles
     tiles and nature  nine families of the Shape studio (LE.shapes), through LE.patternTiles

   Layout, in the order of the decisions:
     Library (left)   Patterns | Icon sets | Icons; a search over every pattern, and chips.
     Stage (centre)   the name and size, the live picture, and a bar: Shuffle, Undo, Redo, Zoom in, Save.
     Settings (right) what the kind can change: icons and their style, layout, spacing, size, rotation, colours.
     Footer           Copy CSS, picture size, Download (tile PNG, tile SVG, whole picture) and Add to design.
   Phone: the picture on top, a pull-up sheet with five tabs (Patterns, Icons, Colours, Adjust, More), one bar at the bottom.

   Keys: Ctrl/Cmd+Z undo, Shift+Ctrl/Cmd+Z or Ctrl+Y redo, R shuffle, Escape closes the menu or the library slide-over.
   Deep links: ?pattern=<id> (any ready-made pattern or icon set), ?q=<words> (a search), ?from=maker (the pattern the quick maker
   on /pattern-maker/ left in sessionStorage "le-pattern-carry").
   localStorage: "le-pattern-studio" (the last pattern and size), "le-pattern-favs" (saved geometric and tile patterns, up to 200);
   saved icon patterns go to My patterns ("le-my-patterns"), the list the Design Studio shows too.

   window.LEPatternStudio = { get(), open(id), size(), setSize(w, h), state(), undo(), redo(), shuffle(), saved(), save(), css(), tile(kind),
     png(), record(), tab(name), lib(name), search(text), ready, sheet } (for tests and agents). */
(function (global) {
  'use strict';
  var doc = document, IT = global.IT || {};
  var host = doc.getElementById('pst');
  var LE = global.LE = global.LE || {};
  var T = LE.patternTiles, LAB = LE.lab, S = LE.shapes;
  if (!host || !T || !LAB || !S || !LE.assets) return;

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } return v; }
  function media(q) { return !!(global.matchMedia && matchMedia(q).matches); }
  var ROOT = doc.documentElement.getAttribute('data-root') || '../../';

  var ICON = {
    shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    star: '<path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1 6L12 17l-5.35 2.85 1-6L3.3 9.6l6-.9z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>',
    library: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>'
  };
  function icon(n, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; }
  function button(label, o) {
    o = o || {};
    var b = el('button', 'sx-lab-btn' + (o.kind ? ' is-' + o.kind : '') + (o.size ? ' is-' + o.size : '') + (o.cls ? ' ' + o.cls : ''));
    b.type = 'button';
    if (o.id) b.id = o.id;
    b.innerHTML = (o.icon ? icon(o.icon) : '') + '<span class="gst-bl">' + esc(label) + '</span>';
    if (o.title) b.title = o.title;
    if (o.run) b.addEventListener('click', function (e) { o.run(e, b); });
    return b;
  }
  function setLabel(b, t) { var s = b.querySelector('.gst-bl'); if (s) s.textContent = t; }

  /* ---------- What there is to pick ---------- */
  var SIZES = [[1080, 1080, 'Square, 1080 × 1080'], [1920, 1080, 'Wide, 1920 × 1080'], [1080, 1350, 'Portrait post, 1080 × 1350'], [1080, 1920, 'Story, 1080 × 1920'],
    [2560, 1440, 'Desktop wallpaper, 2560 × 1440'], [1170, 2532, 'Phone wallpaper, 1170 × 2532'], [2480, 3508, 'A4 sheet, 2480 × 3508']];
  var KINDS = [['all', 'All'], ['tiles', 'Tiles and nature'], ['geo', 'Geometric'], ['looks', 'Icons'], ['classic', 'Classic'], ['saved', 'Saved']];
  var FIRST = 'bauhaus-blue';

  /* ---------- State: st.kind says whose the pattern is; an icon pattern lives in the maker (mk.spec), the others in st.spec ---------- */
  var KEY = 'le-pattern-studio', FAV = 'le-pattern-favs', CARRY = 'le-pattern-carry';
  var st = { kind: 'shape', spec: T.shapeSpec(FIRST), name: T.shapeById[FIRST].name, pick: FIRST, size: SIZES[0].slice(0, 2) };
  var base = clone(st.spec), mk = null, touched = false, zoom = false, quiet = 0;
  var data = { sets: [], looks: [], classic: [] };
  function spec() { return st.kind === 'motif' ? (mk ? mk.spec : st.spec) : st.spec; }
  function sizeFix(s) { return s && s.length === 2 ? [clamp(Math.round(+s[0]) || 1080, 16, 8000), clamp(Math.round(+s[1]) || 1080, 16, 8000)] : null; }
  var saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(function () { store(KEY, { kind: st.kind, spec: spec(), name: st.name, pick: st.pick, size: st.size }); }, 300); }

  /* Undo and redo over every kind. mark(key): one step for a run of changes with the same key (a slider, a colour being picked). */
  var past = [], future = [], lastKey = '', lastAt = 0;
  function snap() { return clone({ kind: st.kind, spec: spec(), name: st.name, pick: st.pick, size: st.size, base: base }); }
  function mark(key) {
    var now = Date.now(), run = key && /^(sl:|col|bg)/.test(key) && key === lastKey && now - lastAt < 1200;
    lastAt = now;
    if (run) return;
    lastKey = key || '';
    past.push(snap()); if (past.length > 80) past.shift();
    future = []; touched = true; histUI();
  }
  function applySnap(s) {
    st.name = s.name; st.pick = s.pick; st.size = s.size; base = s.base; lastKey = '';
    put(s.kind, s.spec);
  }
  function undo() { if (!past.length) return; future.push(snap()); applySnap(past.pop()); say('Undone.'); }
  function redo() { if (!future.length) return; past.push(snap()); applySnap(future.pop()); say('Redone.'); }

  /* ---------- The page shell: header, the three panes, footer ---------- */
  host.innerHTML = '';
  host.classList.add('gst-page', 'pst-page');
  var top = el('header', 'gst-top');
  top.innerHTML = '<a class="gst-brand" href="' + ROOT + '" aria-label="JustEdit home"><img src="' + ROOT + 'assets/icons/icon.svg" alt="" width="28" height="28"></a>' +
    '<nav class="gst-crumb" aria-label="Breadcrumb"><a href="../">Pattern maker</a><span aria-hidden="true">/</span><b class="gst-title">Pattern studio</b></nav>' +
    '<p class="gst-top-sub">Pick a pattern, make it yours, then download the tile or add it to a design.</p><span class="gst-grow"></span>';
  var acts = el('div', 'gst-top-acts');
  var themeBtn = button('Dark theme', { icon: 'moon', kind: 'ghost', cls: 'gst-theme' });
  themeBtn.setAttribute('data-theme-toggle', ''); themeBtn.querySelector('.gst-bl').setAttribute('data-theme-label', '');
  acts.appendChild(themeBtn); top.appendChild(acts);
  var root = el('div', 'sx-lab gst-root pst-root sxpm');
  var tabs = el('div', 'sx-lab-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Pattern controls');
  var libPane = el('aside', 'sx-lab-lib'); libPane.setAttribute('aria-label', 'Library');
  var stage = el('section', 'sx-lab-stage'); stage.setAttribute('aria-label', 'Preview');
  var canvasBox = el('div', 'sx-lab-stage-canvas'); canvasBox.id = 'pst-stage'; canvasBox.tabIndex = -1;
  var bar = el('div', 'sx-lab-stagebar'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Pattern');
  var insp = el('aside', 'sx-lab-insp'); insp.setAttribute('aria-label', 'Settings');
  stage.appendChild(canvasBox); stage.appendChild(bar);
  root.appendChild(libPane); root.appendChild(stage); root.appendChild(tabs); root.appendChild(insp);
  var foot = el('footer', 'gst-foot pst-foot');
  var footLeft = el('div', 'sx-lab-foot-left'), footRight = el('div', 'sx-lab-foot-right');
  foot.appendChild(footLeft); foot.appendChild(footRight);
  host.appendChild(top); host.appendChild(root); host.appendChild(foot);
  function openLib(on) { root.classList.toggle('lib-open', on !== false); }

  /* Phone tabs: Patterns and Icons are the library's lists; Colours, Adjust and More are the settings, one group at a time. */
  var TABS = [['patterns', 'Patterns'], ['icons', 'Icons'], ['colours', 'Colours'], ['adjust', 'Adjust'], ['more', 'More']], sheet = null, moreSec = null;
  function isLib(n) { return n === 'patterns' || n === 'icons'; }
  function tabUI(name) {
    root.setAttribute('data-gtab', name);
    root.setAttribute('data-tab', isLib(name) ? 'library' : 'settings');
    [].forEach.call(tabs.children, function (b) { var on = b.getAttribute('data-gtab') === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  }
  function tab(name, focus) {
    if (!TABS.some(function (t) { return t[0] === name; })) return;
    var was = root.getAttribute('data-gtab');
    tabUI(name);
    if (focus) { var fb = tabs.querySelector('[aria-selected="true"]'); if (fb) fb.focus(); }
    if (name === 'more' || name === 'adjust') [].forEach.call(insp.querySelectorAll('details'), function (d) { if (name === 'more' ? d.dataset.sec === 'more' : /^(size|layout|spacing|rotation)$/.test(d.dataset.sec)) d.open = true; });
    if (was !== name) { insp.scrollTop = 0; root.classList.remove('is-top-away'); }
    if (name === 'icons' && libTab === 'looks') setLib('sets');
    else if (name === 'patterns' && libTab !== 'looks') setLib('looks');
  }
  TABS.forEach(function (t, i) {
    var b = el('button', null, t[1]); b.type = 'button'; b.id = 'pst-tab-' + t[0]; b.setAttribute('data-gtab', t[0]); b.setAttribute('role', 'tab');
    b.addEventListener('click', function () { tab(t[0]); if (sheet && sheet.at() === 'peek') sheet.go('half'); });
    b.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
      if (j == null) return;
      e.preventDefault(); tab(TABS[(j + TABS.length) % TABS.length][0], true);
    });
    tabs.appendChild(b);
  });

  /* ---------- Status line ---------- */
  var status = el('span', 'sx-lab-status gst-status'); status.id = 'pst-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  var sayT = 0;
  function say(msg) { status.textContent = msg; clearTimeout(sayT); sayT = setTimeout(function () { status.textContent = ''; }, 5000); }
  function tell(msg) { say(msg); if (IT.toast) IT.toast(msg); }   /* something the person must see on a phone too */
  function morph(b, text) {
    var span = b.querySelector('.gst-bl') || b, was = span.getAttribute('data-was') || span.textContent;
    span.setAttribute('data-was', was); span.textContent = text; b.classList.add('is-done');
    clearTimeout(b._t); b._t = setTimeout(function () { span.textContent = span.getAttribute('data-was'); span.removeAttribute('data-was'); b.classList.remove('is-done'); }, 1500);
  }

  /* ---------- Icon patterns: the pattern maker's own code, fetched once the page has drawn its first picture ---------- */
  function script(name) {
    return new Promise(function (ok, no) {
      var s = doc.createElement('script'); s.src = ROOT + 'assets/js/' + name; s.async = false;
      s.onload = ok; s.onerror = function () { s.remove(); no(new Error(name)); };
      doc.head.appendChild(s);
    });
  }
  var makerJob = null;
  function needMaker() {
    if (makerJob) return makerJob;
    makerJob = Promise.all(['le-files.js', 'le-objects.js', 'le-project.js', 'le-studio-patterns.js'].map(script)).then(function () {
      var P = global.LEStudioPanels = global.LEStudioPanels || {};
      if (!P._u) {
        var urls = {}, n = 0;
        P._u = { svgUrl: function (id, color) {
          var k = id + '|' + (color || '');
          if (urls[k]) return urls[k];
          if (++n > 600) { Object.keys(urls).forEach(function (x) { URL.revokeObjectURL(urls[x]); }); urls = {}; n = 0; }
          return (urls[k] = URL.createObjectURL(new Blob([LE.assets.svg(id, color ? { color: color } : {})], { type: 'image/svg+xml' })));
        } };
      }
      return script('le-pattern-maker.js');
    }).then(function () { return Promise.all([LE.patternMaker.sets(), LE.motifBoot.load(null)]); }).then(function (r) {
      data.sets = r[0].sets; data.looks = r[0].gallery;
      mk = LE.patternMaker.open(ctx, { spec: LE.patternMaker.blank(), host: hostOfMaker });
      mk.touched = false; mk.sets = data.sets;
      /* the phone's sheet is as tall as the patterns need, not raised by the longer icon lists */
      [].forEach.call(libPane.querySelectorAll('.sxpm-lp'), function (x) { x.setAttribute('data-no-measure', ''); });
      return mk;
    });
    makerJob.catch(function () { makerJob = null; });
    return makerJob;
  }
  function gone() { tell('The icon patterns did not load. Check your connection, then try again.'); }

  /* What the maker asks of the studio it is in (docs/PATTERNS.md "The maker in a page"). */
  var colorIn = el('input', 'pst-color'); colorIn.type = 'color'; colorIn.id = 'pst-color'; colorIn.tabIndex = -1; colorIn.setAttribute('aria-hidden', 'true');
  root.appendChild(colorIn);
  var onColor = null;
  colorIn.addEventListener('input', function () { if (onColor) onColor(colorIn.value.toUpperCase()); });
  function colorPop(anchor, o) {
    var r = anchor.getBoundingClientRect(), b = root.getBoundingClientRect();
    colorIn.style.left = clamp(r.left - b.left, 0, Math.max(0, b.width - 40)) + 'px'; colorIn.style.top = (r.bottom - b.top - 4) + 'px';
    colorIn.value = /^#[0-9a-f]{6}$/i.test(o.value) ? o.value : '#FFFFFF';
    colorIn.setAttribute('aria-label', o.title || 'Colour');
    onColor = o.onChange;
    try { if (colorIn.showPicker) colorIn.showPicker(); else colorIn.click(); } catch (e) { colorIn.click(); }
  }
  var gesture = 0;
  function slider(o) {
    var f = el('div', 'sx-lab-field gst-slider'), row = el('div', 'gst-slider-h'), id = 'pst-s' + (++slider.n);
    var l = el('label', null, o.label), out = el('output', null, o.fmt ? o.fmt(o.value) : String(o.value)), i = el('input');
    l.htmlFor = id; out.setAttribute('for', id);
    i.type = 'range'; i.id = id; i.min = o.min; i.max = o.max; i.step = o.step || 1; i.value = o.value;
    row.appendChild(l); row.appendChild(out); f.appendChild(row); f.appendChild(i);
    i.addEventListener('input', function () { out.textContent = o.fmt ? o.fmt(+i.value) : i.value; o.onInput(+i.value, gesture); });
    i.addEventListener('change', function () { gesture++; if (o.onEnd) o.onEnd(+i.value); });
    if (o.reset != null) { l.title = 'Double-click to reset'; l.addEventListener('dblclick', function () { i.value = o.reset; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); if (LE.rangeFill) LE.rangeFill(i); }); }
    f.input = i;
    return f;
  }
  slider.n = 0;
  var ctx = {
    h: function (m) { var t = doc.createElement('template'); t.innerHTML = m.trim(); return t.content.firstChild; },
    ic: function (n) { return icon(n, 'sx-ic'); }, esc: esc, L: function () { return null; }, doc: function () { return { width: st.size[0], height: st.size[1] }; },
    scene: null, S: {}, ui: { slider: slider }, toast: tell, colorPop: colorPop, closeModal: function () {}, renderPanel: function () {}
  };
  var makerBox = el('div', 'pst-box'), ownBox = el('div', 'pst-box');
  makerBox.id = 'pst-maker'; ownBox.id = 'pst-own';
  insp.appendChild(makerBox); insp.appendChild(ownBox);
  var libTop = el('div', 'sx-lab-pane-top pst-libtop');
  function part() { return el('div'); }   /* parts of the dialog this page draws itself: kept off the page */
  var hostOfMaker = {
    lab: { root: root, card: root, lib: libPane, insp: makerBox, stage: part(), canvas: part(), stagebar: part(), footLeft: part(), footRight: part(), actions: part(), primary: null,
      tab: function (n) { tab(n === 'library' ? 'icons' : 'adjust'); }, openLib: openLib },
    libTop: libTop, scroller: insp,
    changed: function () {
      if (quiet || !mk) return;
      if (st.kind !== 'motif') return;
      show();
    },
    busy: function (on) { busy(on); },
    /* A change made in the maker: this page's undo keeps what was there before, then the picture is the maker's. */
    mark: function (key) { if (quiet) return; mark(key); if (st.kind !== 'motif') { st.kind = 'motif'; kindUI(); } if (!/^sl:/.test(key || '')) nameMotif(key); },
    onLib: function (v) { if (v && libTab !== v) { libTab = v; libUI(); } },
    say: say, saved: function (id) { st.pick = id; st.name = mk.spec.name; favUI(); if (libTab === 'looks') drawLib(); capUI(); }
  };
  function nameMotif(key) {
    if (key === 'shuffle' || key === 'reset') return;
    st.pick = '';
    if (/^(set|surprise|items)$/.test(key)) st.name = key === 'surprise' ? 'Surprise' : 'My pattern';
    if (key === 'set') setTimeout(function () { var s = data.sets.filter(function (x) { return x.id === mk.spec.maker.set; })[0]; if (s) { st.name = s.name; capUI(); } }, 0);
  }
  var busyN = 0;
  function busy(on) { busyN = Math.max(0, busyN + (on ? 1 : -1)); if (!on && !busyN) render(); if (LE.fb && LE.fb.work) LE.fb.work(canvas, busyN > 0); else art.classList.toggle('is-busy', busyN > 0); }

  /* ---------- Library ---------- */
  var libTab = 'looks', group = 'all';
  var libSeg = LAB.seg(libTop, [['looks', 'Patterns'], ['sets', 'Icon sets'], ['icons', 'Icons']], 'looks', function (v) { setLib(v); });
  libSeg.el.setAttribute('aria-label', 'Library'); libSeg.el.id = 'pst-lib';
  /* a phone picks Patterns or Icons on its tabs; under Icons this switch stays */
  var iconSeg = LAB.seg(libTop, [['sets', 'Icon sets'], ['icons', 'All icons']], 'sets', function (v) { setLib(v); });
  iconSeg.el.classList.add('pst-iconseg'); iconSeg.el.setAttribute('aria-label', 'Icons');
  var search = el('div', 'sx-lab-search'); search.innerHTML = icon('search');
  var q = el('input'); q.type = 'search'; q.id = 'pst-q'; q.placeholder = 'Search patterns'; q.autocomplete = 'off'; q.setAttribute('enterkeyhint', 'search'); q.setAttribute('aria-label', 'Search patterns');
  search.appendChild(q); libTop.appendChild(search);
  var gBox = el('div', 'sx-lab-chips'); gBox.id = 'pst-groups'; gBox.setAttribute('role', 'group'); gBox.setAttribute('aria-label', 'Show');
  KINDS.forEach(function (k) { var b = el('button', 'sx-lab-chip', k[1]); b.type = 'button'; b.setAttribute('data-g', k[0]); b.setAttribute('aria-pressed', String(k[0] === 'all')); gBox.appendChild(b); });
  gBox.addEventListener('click', function (e) { var b = e.target.closest('[data-g]'); if (!b) return; group = b.getAttribute('data-g'); libUI(); drawLib(); libPane.scrollTop = 0; });
  libTop.appendChild(gBox);
  var lib = el('div', 'gst-lib'); lib.id = 'pst-list';
  var empty = el('div', 'sx-lab-empty gst-empty'); empty.id = 'pst-empty'; empty.hidden = true;
  libPane.appendChild(libTop); libPane.appendChild(lib); libPane.appendChild(empty);
  function libUI() {
    libSeg.set(libTab); if (libTab !== 'looks') iconSeg.set(libTab);
    root.setAttribute('data-lib', libTab);
    search.hidden = gBox.hidden = lib.hidden = libTab !== 'looks';
    if (libTab !== 'looks') empty.hidden = true;
    [].forEach.call(gBox.children, function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-g') === group)); });
    var g = root.getAttribute('data-gtab');
    if (g && isLib(g)) tabUI(libTab === 'looks' ? 'patterns' : 'icons');
  }
  function setLib(v) {
    libTab = v; libUI();
    if (v === 'looks') { if (mk) mk.showLib(''); drawLib(); libPane.scrollTop = 0; return Promise.resolve(); }
    var wait = null;
    if (!mk) { wait = el('p', 'sx-lab-empty pst-wait', 'Loading the icons…'); libPane.appendChild(wait); }
    return needMaker().then(function () { if (wait) wait.remove(); if (libTab === v) mk.showLib(v); }, function () { if (wait) wait.remove(); gone(); setLib('looks'); });
  }
  var qT = 0;
  q.addEventListener('input', function () { clearTimeout(qT); qT = setTimeout(function () { drawLib(); libPane.scrollTop = 0; }, 80); });

  function geoItem(g) { return { key: g.id, kind: 'geo', group: 'geo', name: g.name, sub: g.group, words: 'geometric ' + g.words }; }
  function shapeItem(s) { return { key: s.id, kind: 'shape', group: 'tiles', name: s.name, sub: T.families[s.family].name, words: 'tiles geometric nature ' + s.words + ' ' + s.family }; }
  function setOf(id) { return data.sets.filter(function (x) { return x.id === id; })[0]; }
  function lookItem(g) { var s = setOf(g.set); return { key: g.id, kind: 'look', group: 'looks', name: g.name, sub: s ? s.name : 'Icons', look: g, words: 'icons ' + g.style + ' ' + (s ? s.group + ' ' + s.icons.join(' ') : '') }; }
  function classicItem(p) { return { key: p.id, kind: 'classic', group: 'classic', name: p.name, sub: p.group, spec: p.spec, words: 'classic emoji ' + p.spec.motifs.map(function (m) { return (m.ref || '').replace(/^.*[:/]/, ''); }).join(' ') }; }
  function setItem(s) { return { key: s.id, kind: 'set', group: 'sets', name: s.name, sub: s.icons.length + ' icons', set: s, words: 'icon set ' + s.group + ' ' + s.icons.join(' ') }; }
  function savedItems() {
    var mine = global.LEStudioPatterns ? LEStudioPatterns.mine().map(function (m) { return { key: m.id, kind: 'mine', group: 'saved', name: m.name, sub: 'Icons', spec: m.spec, words: '' }; }) : [];
    return favs.map(function (f) { return { key: f.id, kind: 'fav', group: 'saved', name: f.name, sub: T.name(f.spec), spec: f.spec, words: '' }; }).concat(mine);
  }
  function plain(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-_]/g, ' '); }
  /* Words people type around the name of a pattern, not part of it. */
  var FILLER = { pattern: 1, patterns: 1, seamless: 1, repeat: 1, repeating: 1, background: 1, backgrounds: 1, wallpaper: 1, print: 1, the: 1, a: 1, and: 1 };
  function match(list, text) {
    var all = plain(text).split(/\s+/).filter(Boolean), words = all.filter(function (w) { return !FILLER[w]; });
    if (!words.length) return list;
    return list.map(function (it, i) {
      var name = plain(it.name), hay = ' ' + name + ' ' + plain(it.sub) + ' ' + plain(it.words), sc = 0;
      var ok = words.every(function (w) { var s1 = w.length > 3 ? w.replace(/s$/, '') : w; if (hay.indexOf(' ' + s1) < 0) return false; sc += name.indexOf(s1) === 0 ? 3 : name.indexOf(s1) > 0 ? 2 : 0; return true; });
      return ok ? { it: it, sc: sc, i: i } : null;
    }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc || a.i - b.i; }).map(function (x) { return x.it; });
  }
  function libItems() {
    if (group === 'saved') return match(savedItems(), q.value);
    var list = T.shapes.map(shapeItem).concat(T.geo.map(geoItem), data.looks.map(lookItem), data.classic.map(classicItem));
    if (group !== 'all') list = list.filter(function (x) { return x.group === group; });
    else if (q.value.trim()) list = list.concat(data.sets.map(setItem));
    return match(list, q.value);
  }
  var tileIO = 'IntersectionObserver' in global ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { tileIO.unobserve(e.target); if (e.target._draw) e.target._draw(); } }); }, { rootMargin: '240px 0px' }) : null;
  function later(b, fn) { b._draw = fn; if (tileIO) tileIO.observe(b); else fn(); }
  function tilePic(pic, s) {
    var t = T.tile(s); if (!t) return;
    var k = s.kind === 'pattern' ? Math.max(0.3, Math.min(0.5, 40 / t.w)) : 118 / t.w;
    pic.style.background = 'url("' + T.dataUrl(t.svg) + '") 0 0 / ' + Math.round(t.w * k) + 'px';
    pic.classList.remove('is-loading');
  }
  var shown = 0;
  function tile(it) {
    var b = el('button', 'sx-lab-tile gst-pick'); b.type = 'button'; b.setAttribute('data-key', it.key); b.setAttribute('data-kind', it.kind);
    b.setAttribute('aria-pressed', String(it.key === st.pick));
    b.setAttribute('aria-label', it.name + ', ' + it.sub);
    var pic = el('span', 'sx-lab-tile-pic is-loading');
    b.appendChild(pic); b.appendChild(el('span', 'sx-lab-tile-name', it.name)); b.appendChild(el('span', 'sx-lab-tile-sub', it.sub));
    var n = shown++, ready = function () { pic.classList.remove('is-loading'); };
    if (it.kind === 'shape' || it.kind === 'geo') {
      var p = T.pics.p[it.key], live = function () { later(b, function () { tilePic(pic, it.kind === 'geo' ? T.geoSpec(it.key) : T.shapeSpec(it.key)); }); };
      if (p) {
        var im = el('img', 'pst-ready'); im.alt = ''; im.width = p[2]; im.height = p[3]; im.decoding = 'async'; im.loading = n < 6 ? 'eager' : 'lazy';
        pic.style.backgroundColor = p[1]; im.onload = ready; im.onerror = function () { im.remove(); live(); };
        im.src = ROOT + 'assets/img/previews/patterntiles/' + it.key + '.webp?v=' + p[0]; pic.appendChild(im);
      } else live();
    } else if (it.kind === 'fav') later(b, function () { tilePic(pic, it.spec); });
    else {
      /* icon patterns: the pictures the pattern maker and the Background panel already have, drawn live when there is none */
      var i = el('i', 'sxpm-pic'); pic.appendChild(i);
      var draw = it.kind === 'look' ? function () { LE.patternMaker.paintLook(ctx, i, LE.patternMaker.specOfLook(it.look, data.sets), 240, 180).then(ready); }
        : it.kind === 'set' ? function () { LE.patternMaker.paintLook(ctx, i, setLook(it.set, 4), 240, 180).then(ready); }
          : function () { LE.patternMaker.paintThumb(ctx, i, it.spec, 240, 180).then(ready); };
      if (it.kind === 'look' && LE.patternMaker.readyLook(i, it.key, false, draw)) ready();
      else if (it.kind === 'classic' && LEStudioPatterns.tilePic(i, it.key, draw)) { i.classList.add('is-in'); ready(); }
      else later(b, draw);
    }
    b.addEventListener('click', function () { pick(it); });
    return b;
  }
  function setLook(s, n) {
    var sp = LE.patternMaker.blank();
    sp.layout = 'halfdrop'; sp.size = 0.09; sp.spacing = 0.6; sp.colors = s.look.colors.slice(); sp.bg = s.look.bg; sp.name = s.name;
    sp.maker.set = s.id; sp.maker.n = Math.min(n, s.icons.length); sp.maker.palette = '';
    sp.maker.items = s.icons.slice(0, n).map(function (x) { return 'wi:' + x; });
    return sp;
  }
  function drawLib() {
    if (libTab !== 'looks') return;
    var list = libItems(), text = q.value.trim();
    if (tileIO) tileIO.disconnect();
    lib.innerHTML = ''; shown = 0;
    q.placeholder = media('(max-width: 760px)') ? 'Search' : 'Search patterns';
    var secs = text ? [['Results', list]] : group === 'saved' ? [['Saved on this device', list]]
      : [['Tiles and nature', 'tiles'], ['Geometric', 'geo'], ['Made from icons', 'looks'], ['Classic', 'classic']].map(function (s) { return [s[0], list.filter(function (x) { return x.group === s[1]; })]; });
    secs.forEach(function (s) {
      if (!s[1].length) return;
      var sec = el('section', 'sx-lab-group'), h = el('h3');
      h.appendChild(el('span', null, s[0])); h.appendChild(el('small', null, s[1].length + (group === 'saved' ? ' saved' : s[1].length === 1 ? ' pattern' : ' patterns')));
      sec.appendChild(h);
      var grid = el('div', 'sx-lab-tiles');
      s[1].forEach(function (it) {
        if (it.group !== 'saved') { grid.appendChild(tile(it)); return; }
        var card = el('div', 'gst-card'); card.appendChild(tile(it));
        var rm = button('Remove', { size: 'sm', kind: 'ghost', cls: 'gst-unsave', run: function () { unsave(it.key); say('Removed from saved.'); } }); rm.setAttribute('aria-label', 'Remove ' + it.name + ' from saved');
        card.appendChild(rm); grid.appendChild(card);
      });
      sec.appendChild(grid); lib.appendChild(sec);
    });
    empty.hidden = list.length > 0; empty.innerHTML = '';
    if (list.length) return;
    if (group === 'saved' && !text) {
      empty.appendChild(el('p', null, 'Nothing saved yet. Save, under the picture, keeps the pattern on this device.'));
      empty.appendChild(button('Save this pattern', { icon: 'star', run: function () { toggleSave(); } }));
    } else if ((group === 'looks' || group === 'classic') && !mk) empty.appendChild(el('p', null, 'Loading the icon patterns…'));
    else {
      empty.appendChild(el('p', null, 'No ready-made pattern matches. Make one from icons instead.'));
      empty.appendChild(button('Search icons for “' + text.slice(0, 24) + '”', { icon: 'search', cls: 'pst-iconsearch', run: function () {
        setLib('icons').then(function () { var f = libTop.querySelector('.sxpm-subtop:not([hidden]) input[type="search"]'); if (f) { f.value = text; f.dispatchEvent(new Event('input')); f.focus(); } });
      } }));
    }
  }
  function markLib() { [].forEach.call(lib.querySelectorAll('.gst-pick'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-key') === st.pick)); }); }

  /* Puts a pattern on the stage. put() shows it as it is; pick() is a choice from the library, and undoes as one step. */
  function put(kind, s) {
    if (kind !== 'motif') { st.kind = kind; st.spec = T.clean(s) || st.spec; kindUI(); show(); return Promise.resolve(); }
    return needMaker().then(function () {
      quiet++;
      st.kind = 'motif';
      var job = mk.load(s);
      quiet--;
      kindUI(); show();
      return job;
    }, function () { gone(); });
  }
  function pick(it, silent) {
    var s = it.kind === 'geo' ? T.geoSpec(it.key) : it.kind === 'shape' ? T.shapeSpec(it.key) : it.kind === 'look' ? LE.patternMaker.specOfLook(it.look, data.sets) : it.kind === 'set' ? setLook(it.set, 8) : clone(it.spec);
    if (!s) return Promise.resolve();
    if (!silent) mark('pick' + Date.now());
    st.name = it.name; st.pick = it.key; base = clone(s);
    var job = put(it.kind === 'geo' ? 'pattern' : it.kind === 'shape' ? 'shape' : it.kind === 'fav' ? s.kind : 'motif', s);
    openLib(false);
    if (!silent) { say(it.name + ' is on the stage.'); swap(); }
    return job;
  }
  function find(id) {
    if (T.geoById[id]) return geoItem(T.geoById[id]);
    if (T.shapeById[id]) return shapeItem(T.shapeById[id]);
    return data.looks.filter(function (x) { return x.id === id; }).map(lookItem)[0] || data.classic.filter(function (x) { return x.id === id; }).map(classicItem)[0] || data.sets.filter(function (x) { return x.id === id; }).map(setItem)[0] || null;
  }

  /* ---------- Stage ---------- */
  var cap = el('div', 'gst-cap');
  cap.innerHTML = '<p class="gst-cap-k"><b id="pst-name"></b><span class="gst-meta" id="pst-meta"></span></p>';
  stage.insertBefore(cap, canvasBox);
  var $name = cap.querySelector('#pst-name'), $meta = cap.querySelector('#pst-meta');
  var art = el('div', 'gst-art pst-art'); art.id = 'pst-art';
  var canvas = el('canvas', 'gst-canvas'); canvas.setAttribute('role', 'img');
  var note = el('p', 'pst-note', 'Pick a few icons to start your pattern.'); note.hidden = true;
  art.appendChild(canvas); art.appendChild(note); canvasBox.appendChild(art);
  var bLib = button('Library', { icon: 'library', cls: 'gst-libbtn', kind: 'ghost', run: function () { openLib(!root.classList.contains('lib-open')); } });
  var bShuf = button('Shuffle', { id: 'gst-rand', icon: 'shuffle', kind: 'ghost', title: 'A new look for this pattern (R)', run: function () { shuffle(); } });
  var bUndo = button('Undo', { id: 'pst-undo', icon: 'undo', kind: 'ghost', title: 'Undo (Ctrl+Z)', run: function () { undo(); } });
  var bRedo = button('Redo', { id: 'pst-redo', icon: 'redo', kind: 'ghost', title: 'Redo (Shift+Ctrl+Z)', run: function () { redo(); } });
  var bZoom = button('Zoom in', { id: 'pst-zoom', icon: 'search', kind: 'ghost', cls: 'pst-zoom', run: function () { zoom = !zoom; setLabel(bZoom, zoom ? 'Zoom out' : 'Zoom in'); bZoom.setAttribute('aria-pressed', String(zoom)); render(); } });
  bZoom.setAttribute('aria-pressed', 'false');
  var bFav = button('Save', { id: 'pst-fav', icon: 'star', kind: 'ghost', title: 'Save this pattern on this device', run: function () { toggleSave(); } });
  bFav.setAttribute('aria-pressed', 'false');
  function sep() { var s = el('span', 'sx-lab-sep'); s.setAttribute('aria-hidden', 'true'); return s; }
  [bLib, bShuf, bUndo, bRedo, sep(), bZoom, bFav].forEach(function (x) { bar.appendChild(x); });
  function histUI() { bUndo.disabled = !past.length; bRedo.disabled = !future.length; }
  function fit() {
    var cs = getComputedStyle(canvasBox);
    var aw = canvasBox.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0), ah = canvasBox.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    if (aw < 2 || ah < 2) return;
    var k = Math.min(aw / st.size[0], ah / st.size[1]);
    art.style.width = Math.max(2, Math.floor(st.size[0] * k)) + 'px'; art.style.height = Math.max(2, Math.floor(st.size[1] * k)) + 'px';
  }
  var seq = 0, raf = 0;
  function render() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
  function draw() {
    var r = art.getBoundingClientRect(), dpr = Math.min(2, global.devicePixelRatio || 1), W = st.size[0], H = st.size[1], my = ++seq;
    var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr)), z = zoom ? 2.5 : 1, k = w / W;
    function size() { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
    if (st.kind !== 'motif') {
      note.hidden = true;
      var x0 = canvas.getContext('2d');
      T.paint(x0, st.spec, W, H, k * z, function () { if (my !== seq) return false; size(); return true; }).then(function (ok) { if (ok) art.setAttribute('data-drawn', String(my)); }, function () { say('This pattern could not be drawn.'); });
      return;
    }
    if (busyN > 0) return;   /* its icons are on their way: the last picture stays until they are here */
    var s = LE.Scene.motifOf(spec()), x = canvas.getContext('2d');
    note.hidden = !!(s && s.motifs.length);
    if (!s || !s.motifs.length) { size(); x.fillStyle = spec().bg || '#FFFFFF'; x.fillRect(0, 0, w, h); return; }
    LE.motifBoot.load(null).then(function (M) {
      var go = function () {
        if (my !== seq) return;
        size(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
        x.setTransform(k * z, 0, 0, k * z, -k * z * (W - W / z) / 2, -k * z * (H - H / z) / 2);
        M.paint(x, s, W, H, {}); x.setTransform(1, 0, 0, 1, 0, 0);
        art.setAttribute('data-drawn', String(my));
      };
      M.ready(s).then(go);
    });
  }
  function swap() { if (media('(prefers-reduced-motion: reduce)')) return; art.classList.remove('is-swap'); void art.offsetWidth; art.classList.add('is-swap'); }
  if ('ResizeObserver' in global) { new ResizeObserver(render).observe(art); new ResizeObserver(fit).observe(canvasBox); }
  else global.addEventListener('resize', function () { fit(); render(); });
  function kindName() { return st.kind === 'motif' ? 'Icons' : T.name(st.spec); }
  function capUI() {
    var t = kindName();
    $name.textContent = st.name && st.name !== t ? st.name + ' · ' + t : t;
    $meta.textContent = st.size[0] + ' × ' + st.size[1] + ' px';
    canvas.setAttribute('aria-label', (st.name || t) + ', a repeating pattern');
  }
  /* After any change: the picture, the caption, Save, the library's mark, the CSS. */
  function show() { render(); arrangeUI(); capUI(); favUI(); markLib(); histUI(); codeUI(); save(); }

  /* ---------- Settings of the geometric and tile patterns (icon patterns: the maker's own) ---------- */
  function sec(title, id, o) { var b = LAB.section(ownBox, title, o); b.parentNode.dataset.sec = id; return b; }
  function set(s, key) { var c = T.clean(s); if (!c) return; mark(key); st.spec = c; show(); }
  function well(parent, label, value, onChange) {
    var b = el('button', 'pst-well'); b.type = 'button';
    var i = el('i'); i.style.background = value; b.appendChild(i); b.appendChild(el('span', null, label));
    b.setAttribute('aria-label', label + ', ' + value + '. Change');
    b.addEventListener('click', function () { colorPop(b, { value: value, title: label, onChange: function (v) { value = v; i.style.background = v; onChange(v); } }); });
    parent.appendChild(b);
    return b;
  }
  function palettes(parent, list, cur, onPick) {
    var pals = el('div', 'sxpm-pals'); pals.setAttribute('role', 'group');
    list.forEach(function (p) {
      var t = el('button', 'sxpm-pal'); t.type = 'button'; t.setAttribute('data-pal', p.id); t.setAttribute('aria-pressed', String(p.id === cur));
      var bars = el('span', 'sxpm-bars'); bars.setAttribute('aria-hidden', 'true');
      p.colors.forEach(function (c) { bars.appendChild(el('i')).style.background = c; });
      t.appendChild(bars); t.appendChild(el('span', null, p.name));
      t.addEventListener('click', function () { onPick(p); ownUI(); });
      pals.appendChild(t);
    });
    LAB.field(parent, 'Colour sets', pals);
  }
  function sizeSec() {
    var z = sec('Size', 'size', { reset: function () { var n = clone(st.spec); n.scale = base && base.scale || 1; set(n, 'reset' + Date.now()); ownUI(); } });
    z.appendChild(slider({ label: 'Pattern size', min: 25, max: 400, step: 5, value: Math.round(st.spec.scale * 100), reset: 100, fmt: function (v) { return v + '%'; }, onInput: function (v, g) { var n = clone(st.spec); n.scale = v / 100; set(n, 'sl:scale:' + g); } }));
  }
  function ownUI() {
    var at = insp.scrollTop;
    ownBox.innerHTML = '';
    if (st.kind === 'pattern') geoUI(); else if (st.kind === 'shape') shapeUI();
    insp.scrollTop = at;
  }
  function geoUI() {
    var s = st.spec, b = sec('Colours', 'colours', { key: true, reset: function () { var g = T.geoSpec(st.spec.id), n = clone(st.spec); n.fg = g.fg; n.bg = g.bg; set(n, 'reset' + Date.now()); ownUI(); } });
    var row = el('div', 'pst-wells');
    var edit = function (k) { return function (v) { var n = clone(st.spec); n[k] = v; set(n, 'col' + k); }; };
    well(row, 'Pattern', s.fg, edit('fg')).id = 'pst-fg';
    well(row, 'Background', s.bg === T.CLEAR ? '#FFFFFF' : s.bg, edit('bg')).id = 'pst-bg';
    b.appendChild(row);
    var r2 = el('div', 'sx-lab-row');
    r2.appendChild(button('Swap', { icon: 'swap', size: 'sm', id: 'pst-swap', title: 'Swap the two colours', run: function () { var n = clone(st.spec); if (n.bg === T.CLEAR) n.bg = '#FFFFFF'; var t = n.fg; n.fg = n.bg; n.bg = t; set(n, 'swap' + Date.now()); ownUI(); } }));
    var clear = button('No background', { size: 'sm', id: 'pst-clear', title: 'See-through between the shapes, for PNG and SVG tiles', run: function () { var n = clone(st.spec); n.bg = n.bg === T.CLEAR ? T.geoSpec(n.id).bg : T.CLEAR; set(n, 'clear' + Date.now()); ownUI(); } });
    clear.setAttribute('aria-pressed', String(s.bg === T.CLEAR));
    r2.appendChild(clear); b.appendChild(r2);
    palettes(b, T.pairs.map(function (p) { return { id: p[1] + p[2], name: p[0], colors: [p[2], p[1]], fg: p[1], bg: p[2] }; }), s.fg + s.bg, function (p) { var n = clone(st.spec); n.fg = p.fg; n.bg = p.bg; set(n, 'pal' + Date.now()); });
    sizeSec();
  }
  function shapeUI() {
    var s = st.spec, F = S.byId[s.family], line = F.kind === 'line';
    var b = sec('Colours', 'colours', { key: true, reset: function () { if (base && base.kind === 'shape' && base.family === st.spec.family) { var n = clone(st.spec); n.style = clone(base.style); set(n, 'reset' + Date.now()); ownUI(); } } });
    palettes(b, S.palettes.map(function (p) { return { id: p.id, name: p.name, colors: [p.bg].concat(p.colors.slice(0, 3)), pal: p }; }), s.style.palette, function (p) { var n = clone(st.spec); Object.assign(n.style, T.paletteStyle(p.pal, n.family)); set(n, 'pal' + Date.now()); });
    var row = el('div', 'pst-wells');
    var edit = function (fn) { return function (v) { var n = clone(st.spec); n.style.palette = ''; fn(n.style, v); set(n, 'col' + row.children.length); }; };
    if (line) well(row, 'Line', s.style.stroke, edit(function (o, v) { o.stroke = v; }));
    else (s.style.fill === 'palette' ? s.style.colors.slice(0, s.family === 'tiles' ? 3 : 4) : s.style.colors.slice(0, 1)).forEach(function (c, i) { well(row, 'Colour ' + (i + 1), c, edit(function (o, v) { o.colors[i] = v; })); });
    well(row, 'Background', s.style.bg, edit(function (o, v) { o.bg = v; }));
    LAB.field(b, 'Your colours', row, { hint: 'Tap a colour to change it.' });

    var l = sec(T.name(s), 'layout', { reset: function () { if (base && base.kind === 'shape' && base.family === st.spec.family) { var n = clone(st.spec); n.p = clone(base.p); n.seed = base.seed; set(n, 'reset' + Date.now()); ownUI(); } } });
    F.params.forEach(function (p) {
      var fam = T.families[s.family];
      if (p.id === 'shape' && fam.fit === 'mirror') return;   /* always the full square: it has to meet itself */
      var change = function (v, key) { var n = clone(st.spec); n.p[p.id] = v; set(n, key || p.id + Date.now()); };
      if (p.id === 'count') {
        LAB.field(l, 'Grid', LAB.seg(null, [2, 3, 4, 5, 6, 8].map(function (n) { return [n * n, n + ' × ' + n]; }), s.p.count, function (v) { change(+v); }).el);
        return;
      }
      if (p.options) {
        if (p.options.length <= 4 && !p.visual) { LAB.field(l, p.label, LAB.seg(null, p.options, s.p[p.id], function (v) { change(v); }).el); return; }
        var sel = el('select', 'sx-lab-select'); sel.id = 'pst-p-' + p.id;
        p.options.forEach(function (o) { sel.appendChild(new Option(o[1], o[0])); });
        sel.value = String(s.p[p.id]);
        sel.addEventListener('change', function () { var o = p.options.filter(function (x) { return String(x[0]) === sel.value; })[0]; if (o) change(o[0]); });
        LAB.field(l, p.label, sel);
        return;
      }
      var heavy = !!F.heavy, t = 0;
      l.appendChild(slider({ label: p.label, min: p.min, max: p.max, step: p.step, value: s.p[p.id], reset: p.def, fmt: function (v) { return p.fmt === 'pct' ? Math.round(v * 100) + '%' : p.fmt === 'deg' ? v + '°' : String(Math.round(v * 1000) / 1000); },
        onInput: function (v, g) { if (!heavy) { change(v, 'sl:' + p.id + ':' + g); return; } clearTimeout(t); t = setTimeout(function () { change(v, 'sl:' + p.id + ':' + g); }, 120); } }));
    });
    /* a pattern in strict order gets its colours or turns shuffled: the setting above then says so */
    l.appendChild(button('New arrangement', { icon: 'shuffle', size: 'sm', id: 'pst-arrange', title: 'The same pattern, laid out differently', run: function () {
      var n = T.arrange(st.spec), p = JSON.stringify(st.spec.p); if (!n) return;
      set(n, 'seed' + Date.now());
      if (JSON.stringify(n.p) !== p) { ownUI(); var b = document.getElementById('pst-arrange'); if (b) b.focus({ preventScroll: true }); }
    } }));
    arrangeUI();
    sizeSec();
  }
  /* New arrangement only where something can move (not Ripples, or one shape in one colour all turned the same way). */
  function arrangeUI() { var b = document.getElementById('pst-arrange'); if (b) b.style.display = T.canArrange(st.spec) ? '' : 'none'; }
  function kindUI() {
    root.setAttribute('data-kind', st.kind);
    makerBox.hidden = st.kind !== 'motif'; ownBox.hidden = st.kind === 'motif';
    if (st.kind !== 'motif') ownUI();
  }
  function shuffle() {
    if (st.kind === 'motif') { if (!mk) return; mk.shuffle(); swap(); say('A new look. Your icons stay. Undo goes back.'); return; }
    var n = T.random(st.spec); if (!n) return;
    mark('shuffle' + Date.now()); st.spec = n; st.pick = '';
    ownUI(); show(); swap(); say('A new look. Undo goes back.');
  }

  /* ---------- Saved ---------- */
  var favs = (store(FAV) || []).filter(function (f) { return f && f.id && f.spec && T.clean(f.spec); }).slice(0, 200);
  function keyOf(s) { s = clone(s) || {}; delete s.id0; delete s.name; if (s.kind === 'motif') { delete s.id; delete s.maker; s = LE.Scene.motifOf(s) || {}; delete s.id; } return JSON.stringify(s); }
  function savedId() {
    var k;
    if (st.kind !== 'motif') { k = keyOf(st.spec); return (favs.filter(function (f) { return keyOf(f.spec) === k; })[0] || {}).id || ''; }
    if (!mk || !global.LEStudioPatterns) return '';
    k = keyOf(mk.spec);
    return (LEStudioPatterns.mine().filter(function (m) { return keyOf(m.spec) === k; })[0] || {}).id || '';
  }
  var favT = 0;
  function favUI() { clearTimeout(favT); favT = setTimeout(function () { var on = !!savedId(); bFav.setAttribute('aria-pressed', String(on)); setLabel(bFav, on ? 'Saved' : 'Save'); }, 60); }
  function unsave(id) {
    if (favs.some(function (f) { return f.id === id; })) { favs = favs.filter(function (f) { return f.id !== id; }); store(FAV, favs); }
    else { var list = store('le-my-patterns'); if (Array.isArray(list)) store('le-my-patterns', list.filter(function (x) { return !x || x.id !== id; })); }
    favUI(); drawLib();
  }
  function toggleSave() {
    var id = savedId();
    if (id) { unsave(id); say('Removed from saved.'); return Promise.resolve(false); }
    if (st.kind !== 'motif') {
      favs.unshift({ id: 'fav-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: st.name || kindName(), spec: clone(st.spec), at: Date.now() });
      favs = favs.slice(0, 200);
      if (!store(FAV, favs)) { favs.shift(); tell('There is no room left to save patterns on this device.'); return Promise.resolve(false); }
      favUI(); drawLib(); say('Saved on this device. Find it under Saved.');
      return Promise.resolve(true);
    }
    return mk.final().then(function (s) {
      if (!s) return false;
      var ok = LEStudioPatterns.addMine({ toast: say }, s, st.name);
      favUI(); drawLib(); if (ok) say('Saved on this device. Find it under Saved, and in the Design Studio’s My patterns.');
      return !!ok;
    });
  }

  /* ---------- More: your own size, the CSS, the theme ---------- */
  var moreBody = LAB.section(insp, 'Size and code', { open: false });
  moreSec = moreBody.parentNode; moreSec.id = 'pst-sec-more'; moreSec.dataset.sec = 'more';
  var sizeBox = el('div', 'sx-lab-field gst-ownsize pst-ownsize');
  sizeBox.innerHTML = '<span class="sx-lab-label">Your own size</span><div class="sx-lab-row"><label class="gst-num"><span>Width</span><input class="sx-lab-input" type="number" min="16" max="8000" step="1" inputmode="numeric" id="pst-w"></label><label class="gst-num"><span>Height</span><input class="sx-lab-input" type="number" min="16" max="8000" step="1" inputmode="numeric" id="pst-h"></label></div><p class="sx-lab-hint">Up to 8000 px a side.</p>';
  moreBody.appendChild(sizeBox);
  var codeField = el('div', 'sx-lab-field');
  codeField.innerHTML = '<span class="sx-lab-label">CSS code</span>';
  var code = el('pre', 'gst-code'); code.id = 'pst-code'; code.tabIndex = 0; code.setAttribute('aria-label', 'CSS for this pattern');
  codeField.appendChild(code); moreBody.appendChild(codeField);
  var t2 = button('Dark theme', { icon: 'moon', cls: 'gst-wide gst-theme-more' }); t2.setAttribute('data-theme-toggle', ''); t2.querySelector('.gst-bl').setAttribute('data-theme-label', '');
  /* the page can open dark: the words say what a press does from the start */
  if (document.documentElement.getAttribute('data-theme') === 'dark') [themeBtn, t2].forEach(function (b) { b.querySelector('.gst-bl').textContent = 'Light theme'; });
  moreBody.appendChild(t2);
  var keys = el('p', 'sx-lab-hint gst-keys');
  keys.innerHTML = 'Keys: <kbd>R</kbd> shuffle, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>Shift</kbd>+<kbd>Ctrl</kbd>+<kbd>Z</kbd> redo.';
  moreBody.appendChild(keys);
  moreBody.appendChild(el('p', 'sx-lab-hint gst-private', 'Works offline. Your bills, IDs, and photos never leave your device. Saved patterns stay on this device too.'));
  moreSec.addEventListener('toggle', function () { codeUI(); });
  var codeT = 0;
  function codeUI() { clearTimeout(codeT); if (moreSec.open) codeT = setTimeout(function () { css().then(function (t) { code.textContent = t.length > 700 ? t.slice(0, 700) + '…' : t; }, function (e) { code.textContent = e.message; }); }, 150); }

  /* ---------- What comes out: CSS, one tile, the whole picture ---------- */
  function motif() {
    return mk.final().then(function (s) {
      if (!s) throw new Error('Pick a few icons first.');
      return LE.motifBoot.load(null).then(function (M) { return M.ready(s).then(function () { return { M: M, s: s }; }); });
    });
  }
  function css() {
    if (st.kind !== 'motif') return Promise.resolve(T.css(st.spec));
    return motif().then(function (o) {
      var t = o.M.tileOf(o.s), svg = o.M.tileSvg(o.s, { size: Math.max(t.pl.pw, t.pl.ph), bg: !o.s.bg2 });
      if (svg.length > 150000) throw new Error('This pattern has too much detail for CSS. Download the tile instead.');
      return 'background-color: ' + o.s.bg + ';\nbackground-image: url("' + T.dataUrl(svg) + '")' + (o.s.bg2 ? ', linear-gradient(' + Math.round(o.s.bgAngle || 135) + 'deg, ' + o.s.bg + ', ' + o.s.bg2 + ')' : '') + ';\nbackground-size: ' + Math.round(t.pl.pw) + 'px ' + Math.round(t.pl.ph) + 'px' + (o.s.bg2 ? ', cover' : '') + ';';
    });
  }
  function blobOf(cv, type) { return new Promise(function (ok, no) { cv.toBlob(function (b) { if (b) ok(b); else no(new Error('That picture could not be made. Try a smaller size.')); }, type || 'image/png'); }); }
  function sheetOf(w, h) { var cv = el('canvas'); cv.width = w; cv.height = h; return cv; }
  function svgBlob(t) { return new Blob([t], { type: 'image/svg+xml' }); }
  /* One tile. A geometric tile is a single dot or stripe, so its PNG holds four by four of them; it repeats all the same. */
  function tileOut(kind) {
    if (st.kind === 'motif') return motif().then(function (o) { return kind === 'svg' ? svgBlob(o.M.tileSvg(o.s, { size: 1024 })) : o.M.tileCanvas(o.s, { size: 1024 }).then(blobOf); });
    var s = T.clean(st.spec);
    if (kind === 'svg') return Promise.resolve(svgBlob(T.tile(s).svg));
    var z = T.sizeOf(s), n = s.kind === 'pattern' ? 4 : 1, k = 1024 / (n * z.w), cv = sheetOf(1024, Math.round(n * z.h * k)), x = cv.getContext('2d');
    return T.paint(x, s, 1080, 1080, k).then(function () { return blobOf(cv); });
  }
  function png() {
    var W = st.size[0], H = st.size[1];
    if (st.kind !== 'motif') { var cv = sheetOf(W, H); return T.paint(cv.getContext('2d'), st.spec, W, H, 1).then(function () { return blobOf(cv); }); }
    return motif().then(function (o) { var c2 = sheetOf(W, H); o.M.paint(c2.getContext('2d'), o.s, W, H, { export: true }); return blobOf(c2); });
  }
  function fileBase() { return 'pattern-' + (String(st.name || kindName()).normalize('NFD').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'mine'); }
  function download(blob, name) {
    if (IT.download) return IT.download(blob, name, { quiet: true });
    var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function legacyCopy(text) {
    var t = doc.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; doc.body.appendChild(t); t.select();
    var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { /* refused below */ } t.remove();
    return ok ? Promise.resolve() : Promise.reject(new Error('This browser does not allow copying here. The CSS is under Size and code.'));
  }
  function copy(text) { return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); }) : legacyCopy(text); }

  var bCopy = button('Copy CSS', { id: 'pst-copy', icon: 'copy', title: 'Copy the CSS for a website', run: function (e, b) { css().then(copy).then(function () { morph(b, 'Copied!'); say('CSS copied. Paste it into a style sheet.'); }, function (err) { tell(err.message); }); } });
  var sizeWrap = el('label', 'gst-sizewrap'); sizeWrap.appendChild(el('span', 'gst-sr', 'Picture size'));
  var sizeSel = el('select', 'sx-lab-select gst-size'); sizeSel.id = 'pst-size';
  SIZES.forEach(function (s, i) { sizeSel.appendChild(new Option(s[2], String(i))); });
  var ownOpt = new Option('Your own size', 'custom'); sizeSel.appendChild(ownOpt); sizeWrap.appendChild(sizeSel);
  var dlWrap = el('div', 'pst-dlwrap');
  var bDl = button('Download', { id: 'pst-dl', icon: 'download', cls: 'gst-dl', run: function () { menuOn(menu.hidden); } });
  bDl.setAttribute('aria-haspopup', 'menu'); bDl.setAttribute('aria-expanded', 'false');
  var menu = el('div', 'sxpm-menu pst-menu'); menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Download'); menu.hidden = true;
  var OUT = [['tile-png', 'Tile (PNG)', 'One piece that repeats, 1024 px', function () { return tileOut('png'); }, '-tile.png'], ['tile-svg', 'Tile (SVG)', 'Sharp at any size, for print and web', function () { return tileOut('svg'); }, '-tile.svg'], ['picture', 'Whole picture (PNG)', '', png, '.png']];
  OUT.forEach(function (o) {
    var b = el('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.setAttribute('data-out', o[0]);
    b.appendChild(el('b', null, o[1])); b.appendChild(el('small', null, o[2]));
    b.addEventListener('click', function () { menuOn(false); bDl.focus(); output(o); });
    menu.appendChild(b);
  });
  menu.addEventListener('keydown', function (e) {
    var l = [].slice.call(menu.children), i = l.indexOf(doc.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus(); }
    else if (e.key === 'Tab') menuOn(false);
  });
  function menuOn(on) { menu.hidden = !on; bDl.setAttribute('aria-expanded', String(on)); if (on) { menu.lastChild.lastChild.textContent = st.size[0] + ' × ' + st.size[1] + ' px, filled with the pattern'; menu.firstChild.focus(); } }
  doc.addEventListener('pointerdown', function (e) { if (!menu.hidden && !dlWrap.contains(e.target)) menuOn(false); });
  var outBusy = false;
  function output(o) {
    if (outBusy) return Promise.resolve();
    outBusy = true; bDl.setAttribute('aria-busy', 'true'); say('Making your file…');
    var name = fileBase() + (o[0] === 'picture' ? '-' + st.size.join('x') : '') + o[4];
    return o[3]().then(function (b) { download(b, name); morph(bDl, 'Saved'); say('Saved to Downloads: ' + name); }, function (err) { tell(err && err.message ? err.message : 'That file could not be made. Try a smaller size.'); })
      .then(function () { outBusy = false; bDl.removeAttribute('aria-busy'); });
  }
  dlWrap.appendChild(bDl); dlWrap.appendChild(menu);
  [bCopy, sizeWrap, dlWrap].forEach(function (x) { footLeft.appendChild(x); });
  var ADD = 'Open the Design Studio with this pattern as the page background';
  var bAdd = button('Add to design', { id: 'gst-add', icon: 'plus', kind: 'primary', title: ADD, run: function () { add(); } });
  footRight.appendChild(status); footRight.appendChild(bAdd);
  var headAdd = button('Add to design', { id: 'pst-add-head', icon: 'plus', kind: 'primary', cls: 'gst-add-head', title: ADD, run: function () { add(); } });
  acts.appendChild(headAdd);

  var wIn = sizeBox.querySelector('#pst-w'), hIn = sizeBox.querySelector('#pst-h');
  sizeSel.addEventListener('change', function () {
    if (sizeSel.value === 'custom') { tab('more'); moreSec.open = true; if (sheet && sheet.at() === 'peek') sheet.go('half'); wIn.focus({ preventScroll: true }); moreSec.scrollIntoView({ block: 'nearest' }); sizeUI(); return; }
    var s = SIZES[+sizeSel.value]; setSize(s[0], s[1]);
  });
  [wIn, hIn].forEach(function (i) { i.addEventListener('change', function () { setSize(+wIn.value, +hIn.value); }); i.addEventListener('keydown', function (e) { if (e.key === 'Enter') i.blur(); }); });
  function sizeUI() {
    if (doc.activeElement !== wIn) wIn.value = st.size[0];
    if (doc.activeElement !== hIn) hIn.value = st.size[1];
    var idx = -1; SIZES.forEach(function (s, i) { if (s[0] === st.size[0] && s[1] === st.size[1]) idx = i; });
    sizeSel.value = idx >= 0 ? String(idx) : 'custom';
    ownOpt.textContent = idx >= 0 ? 'Your own size' : 'Your own size, ' + st.size.join(' × ');
    fit();
  }
  function setSize(w, h) { var n = sizeFix([w, h]); if (n.join() === st.size.join()) { sizeUI(); return; } mark('size' + Date.now()); st.size = n; sizeUI(); show(); }

  /* ---------- Add to design: the pattern as the page background of a new design, at the same size ----------
     Icon and geometric patterns go as their own data, so Background › Patterns opens them again; a tile pattern goes as one
     vector picture over the page (the Design Studio has no such background). le-studio.js addHandoffPattern reads it. */
  function record() {
    var meta = { kind: 'pattern', name: st.name || 'Pattern', w: st.size[0], h: st.size[1], from: 'pattern-studio' };
    if (st.kind === 'motif') return mk.final().then(function (s) { if (!s) throw new Error('Pick a few icons first.'); meta.spec = s; return { blob: null, meta: meta, at: Date.now() }; });
    if (st.kind === 'pattern') { meta.spec = clone(st.spec); if (meta.spec.bg === T.CLEAR) meta.spec.bg = '#FFFFFF'; }
    else {
      meta.svg = T.page(st.spec, st.size[0], st.size[1]); meta.bg = st.spec.style.bg;
      /* very detailed (thousands of cells): a picture is lighter than its outlines */
      if (meta.svg.length > 180000) return png().then(function (b) { return { blob: b, meta: { name: fileBase() + '.png', from: 'pattern-studio' }, at: Date.now() }; });
    }
    return Promise.resolve({ blob: null, meta: meta, at: Date.now() });
  }
  function toStudio() {
    return record().then(function (rec) {
      return LE.safe.kv.set('handoff', rec).then(function () { try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ } return rec; });
    });
  }
  function add() {
    if (bAdd.disabled) return;
    bAdd.disabled = headAdd.disabled = true;
    toStudio().then(function () { touched = false; location.assign(ROOT + 'studio/?tool=pattern-maker'); }, function (e) {
      bAdd.disabled = headAdd.disabled = false;
      tell(e && /icons first/.test(e.message) ? e.message : 'This browser could not pass the pattern to the Design Studio. Download the picture and add it there.');
    });
  }
  global.addEventListener('pageshow', function (e) { if (e.persisted) bAdd.disabled = headAdd.disabled = false; });

  /* ---------- Keys ---------- */
  function typing(t) { return t && (/TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|color|button)$/.test(t.type))); }
  doc.addEventListener('keydown', function (e) {
    var t = e.target, mod = e.ctrlKey || e.metaKey, k = e.key;
    if (k === 'Escape') { if (!menu.hidden) { e.preventDefault(); menuOn(false); bDl.focus(); } else if (root.classList.contains('lib-open')) { e.preventDefault(); openLib(false); } return; }
    if (typing(t)) return;
    if (mod && !e.altKey && (k === 'z' || k === 'Z')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && !e.altKey && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    if (!mod && !e.altKey && (k === 'r' || k === 'R')) { e.preventDefault(); shuffle(); }
  });

  /* ---------- Start: a link's pattern, the quick maker's, the last one on this device, or the first look ---------- */
  var params = new URLSearchParams(location.search), wantId = (params.get('pattern') || '').slice(0, 60), start = null;
  (function () {
    var it = wantId && find(wantId);
    if (it) { start = function () { return pick(it, true); }; return; }
    if (wantId) { start = function () { return needMaker().then(needClassic).then(function () { var x = find(wantId); if (x) return pick(x, true); }); }; return; }
    var last = null;
    if (params.get('from') === 'maker') { try { last = JSON.parse(sessionStorage.getItem(CARRY) || 'null'); sessionStorage.removeItem(CARRY); } catch (e) { last = null; } }
    last = last && last.spec ? last : store(KEY);
    if (!last || !last.spec) return;
    st.size = sizeFix(last.size) || st.size;
    var known = { name: typeof last.name === 'string' ? last.name.slice(0, 60) : '', pick: typeof last.pick === 'string' ? last.pick : '' };
    if (last.spec.kind === 'motif') { start = function () { st.name = known.name; st.pick = known.pick; base = clone(last.spec); return put('motif', last.spec); }; return; }
    var c = T.clean(last.spec);
    if (c) start = function () { st.name = known.name; st.pick = known.pick; base = clone(c); return put(c.kind, c); };
  })();
  var classicJob = null;
  function needClassic() { return classicJob || (classicJob = LEStudioPatterns.presets().then(function (l) { data.classic = l; }, function () { classicJob = null; })); }

  tabUI('patterns'); libUI(); kindUI(); histUI();
  if (LAB.sheet) sheet = LAB.sheet(root, libPane, stage, tabs, insp, true);
  if (sheet && sheet.at() && global.innerHeight < 620) sheet.go('peek');
  if (params.get('q')) q.value = params.get('q').slice(0, 60);
  var ready = Promise.resolve(start ? start() : show()).then(function () { sizeUI(); });
  sizeUI(); capUI(); drawLib();
  touched = false; past = []; histUI();
  host.setAttribute('data-state', 'ready');
  /* The icon patterns after the first picture: their list joins the library when it is here. */
  var all = ready.then(function () { return needMaker(); }).then(needClassic).then(function () { if (libTab === 'looks' && lib.scrollHeight) { var y = libPane.scrollTop; drawLib(); libPane.scrollTop = y; } favUI(); host.setAttribute('data-icons', 'ready'); }, function () { host.setAttribute('data-icons', 'missing'); drawLib(); });
  /* A changed pattern is work: a site update (le-pwa.js) waits rather than reloading it away. */
  (function () {
    var reg = function (P) { if (P && P.registerEditor) P.registerEditor({ name: 'Pattern studio', isBusy: function () { return touched; } }); };
    if (global.LEPwa) reg(global.LEPwa); else global.addEventListener('le-pwa-ready', function () { reg(global.LEPwa); }, { once: true });
  })();

  global.LEPatternStudio = {
    get: function () { return clone(spec()); }, open: function (id) { var it = find(id); return it ? pick(it) : Promise.resolve(); },
    size: function () { return st.size.slice(); }, setSize: setSize,
    state: function () { return { kind: st.kind, name: st.name, pick: st.pick, undo: past.length, redo: future.length, tab: root.getAttribute('data-gtab'), lib: libTab, group: group, zoom: zoom, geo: T.geo.length, tiles: T.shapes.length, looks: data.looks.length, classic: data.classic.length, sets: data.sets.length }; },
    undo: undo, redo: redo, shuffle: shuffle, saved: savedItems, save: toggleSave, css: css, tile: tileOut, png: png, record: record, toStudio: toStudio,
    tab: tab, lib: setLib, search: function (t) { q.value = t || ''; if (libTab !== 'looks') setLib('looks'); else drawLib(); return [].map.call(lib.querySelectorAll('.gst-pick'), function (b) { return b.getAttribute('data-key'); }); },
    ready: ready, all: all, sheet: sheet, maker: function () { return mk; }
  };
})(window);
