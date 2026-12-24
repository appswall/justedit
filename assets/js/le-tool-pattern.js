/* JustEdit: the Pattern maker on its own page (/pattern-maker/). The quick version of the Pattern studio
   (/pattern-maker/studio/, le-pattern-studio.js): pick a geometric or tile pattern, change its colours and size, download the
   repeating tile (PNG, SVG), copy the CSS or save a whole picture. Drawn by LE.patternTiles (le-pattern-tiles.js), in the layout of the
   Gradient maker's page (le-tool-pages.css, .tw-grad .gs-). Patterns made from icons open in the studio. "Open the full studio" takes
   the pattern along (sessionStorage "le-pattern-carry"). "Open in Design Studio" hands it over (IndexedDB "localeditor" / "kv" / "handoff",
   meta.kind 'pattern'). Nothing leaves the device and nothing is stored here. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="pattern"]');
  if (!root) return;
  var app = root.querySelector('[data-tw-app]'), LE = window.LE = window.LE || {}, T = LE.patternTiles, SH = LE.shapes;
  if (!T || !SH || !LE.assets || !app) return;
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var BASE = root.getAttribute('data-root') || '../', STUDIO_URL = (root.getAttribute('data-studio') || '../studio/') + '?tool=pattern-maker';
  var SIZES = [[1080, 1080, 'Square, 1080 × 1080'], [1920, 1080, 'Wide, 1920 × 1080'], [1080, 1350, 'Portrait post, 1080 × 1350'], [1080, 1920, 'Story, 1080 × 1920'],
    [2560, 1440, 'Desktop wallpaper, 2560 × 1440'], [1170, 2532, 'Phone wallpaper, 1170 × 2532'], [2480, 3508, 'A4 sheet, 2480 × 3508']];
  /* The gallery starts with a mix of both kinds; Show all has the rest. */
  var FIRST = ['bauhaus-blue', 'polka', 'leaf-weave', 'gingham', 'coral', 'stripes', 'clay-arches', 'checker', 'night-cuts', 'hearts', 'pebbles', 'chevron', 'cool-blooms', 'diamonds', 'ripples', 'diagonal-wide', 'pill-rows', 'triangles'];
  /* Patterns made from icons (LE.patternMaker's looks, assets/data/pattern-sets.json): they open in the studio. */
  var ICON_LOOKS = [['g-moonlight', 'Moonlight'], ['g-coffee-break', 'Coffee break'], ['g-xmas-eve', 'Christmas eve'], ['g-puppy-love', 'Puppy love'], ['g-island-hop', 'Island hop']];
  var PANELS = [['style', 'Pattern', 'Pattern', 'Tap a pattern to start with it.'], ['colours', 'Colours', 'Colours', 'Pick a set, or change one colour at a time.'],
    ['adjust', 'Adjust', 'Adjust', 'How large it repeats, and how it is laid out.'], ['out', 'Download', 'Use it elsewhere', 'A whole picture, the CSS, or a new design.']];

  /* ---------- State ---------- */
  function lookOf(id) { return T.shapeById[id] || T.geoById[id]; }
  function specOf(id) { return T.shapeById[id] ? T.shapeSpec(id) : T.geoSpec(id); }
  var S = { spec: specOf(FIRST[0]), pick: FIRST[0], name: lookOf(FIRST[0]).name, size: SIZES[0].slice(0, 2), busy: false, touched: false };

  /* ---------- Layout ---------- */
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function panel(i, inner) {
    var p = PANELS[i];
    return '<section class="gs-panel" id="gs-panel-' + p[0] + '" data-gs-panel="' + p[0] + '" aria-labelledby="gs-h-' + p[0] + '"><div class="gs-h"><span class="gs-n" aria-hidden="true">' + (i + 1) + '</span><h3 class="tw-sec-h" id="gs-h-' + p[0] + '">' + p[2] + '</h3><p class="gs-sub">' + p[3] + '</p></div>' + inner + '</section>';
  }
  app.innerHTML = '';
  var ui = h('<div class="tw-grad gs tw-pat">' +
    '<div class="gs-top">' +
      '<div class="gs-bar"><p class="gs-bar-l"><b>Quick maker</b><span class="tw-size-l" data-tp-name></span></p>' +
      '<a class="tw-chip gs-full" data-gs-full href="studio/?from=maker"><span>Open the full studio</span>' + ARROW + '</a>' +
      '<button type="button" class="tw-chip gs-shuffle" data-tp-shuffle><span>Surprise me</span></button></div>' +
      '<div class="gs-ground" data-gs-ground><div class="tw-stage" data-tw-stage><canvas class="tw-canvas" role="img" aria-label="Your pattern"></canvas></div></div>' +
      '<div class="gs-tabs" role="tablist" aria-label="Pattern controls">' + PANELS.map(function (p, i) {
        return '<button type="button" class="gs-tab" role="tab" id="gs-tab-' + p[0] + '" data-gs-tab="' + p[0] + '" aria-controls="gs-panel-' + p[0] + '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? 0 : -1) + '">' + p[1] + '</button>';
      }).join('') + '</div>' +
    '</div>' +
    '<div class="tw-side gs-side">' +
      panel(0, '<div class="gs-group"><h4 class="tw-sub-h">Geometric, tiles and nature</h4><div class="tw-presets" data-tp-presets role="list"></div><button type="button" class="tw-chip gs-more" data-gs-more aria-expanded="false"></button></div>' +
        '<div class="gs-group"><h4 class="tw-sub-h">Made from icons, in the full studio</h4><div class="tw-presets is-all tp-icons" data-tp-icons role="list"></div></div>') +
      panel(1, '<div class="tp-sets" data-tp-sets role="group" aria-label="Colour sets"></div><div class="gs-group"><h4 class="tw-sub-h">Your colours</h4><div class="tp-wells" data-tp-wells></div></div>') +
      panel(2, '<div class="tw-sliders"><label class="tw-range"><span>Pattern size</span><input type="range" min="25" max="400" step="5" data-tp-scale><output data-tp-scale-o></output></label></div><button type="button" class="tw-chip gs-more" data-tp-arrange>New arrangement</button>') +
      panel(3, '<div class="tw-size"><label class="tw-select"><span>Picture size</span><select data-tp-size></select></label></div><button type="button" class="btn tw-dl" data-tp-png>Download picture (PNG)</button>' +
        '<div class="gs-group"><h4 class="tw-sub-h">CSS code</h4><pre class="tw-code" data-tp-code tabindex="0" aria-label="CSS for this pattern"></pre></div>' +
        '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in Design Studio</span>' + ARROW + '</button><p class="tw-note">Keep going with it as a page background: add text, photos and shapes.</p></div>') +
    '</div>' +
    '<div class="gs-dock tw-out" role="group" aria-label="Download the tile">' +
      '<div class="tw-actions"><button type="button" class="btn btn-gold tw-dl gs-png" data-tp-tile><span>Download tile</span><small aria-hidden="true">PNG, 1024 px</small></button>' +
      '<button type="button" class="btn tw-dl" data-tp-svg aria-label="Tile as SVG"><span class="tp-long">Tile as&nbsp;</span>SVG</button><button type="button" class="btn tw-dl" data-tw-css>Copy CSS</button></div>' +
      '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p></div></div>');
  app.appendChild(ui);
  function q(s) { return ui.querySelector(s); }
  var stage = q('[data-tw-stage]'), ground = q('[data-gs-ground]'), canvas = q('.tw-canvas'), status = q('[data-tw-status]'), code = q('[data-tp-code]');

  /* ---------- Tabs on narrow screens, as on the Gradient maker's page ---------- */
  var tabBtns = [].slice.call(ui.querySelectorAll('.gs-tab')), panelEls = [].slice.call(ui.querySelectorAll('.gs-panel'));
  var narrow = window.matchMedia ? window.matchMedia('(max-width: 959px)') : { matches: false }, tabNow = 'style';
  function showTab(id, focus) {
    tabNow = id;
    var tabs = ui.classList.contains('is-tabs'), gr = ui.getBoundingClientRect(), tr = q('.gs-top').getBoundingClientRect(), pinned = tabs && gr.top < tr.top - 1;
    tabBtns.forEach(function (b) { var on = b.getAttribute('data-gs-tab') === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    panelEls.forEach(function (p) {
      var n = p.getAttribute('data-gs-panel'), on = n === id;
      p.hidden = tabs && !on; p.classList.toggle('is-on', tabs && on);
      if (tabs) p.setAttribute('role', 'tabpanel'); else p.removeAttribute('role');
      p.setAttribute('aria-labelledby', (tabs ? 'gs-tab-' : 'gs-h-') + n);
    });
    if (pinned) window.scrollTo(0, (window.pageYOffset || 0) + gr.top - tr.top);
  }
  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-gs-tab')); });
    b.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabBtns.length - 1 : null;
      if (j == null) return;
      e.preventDefault(); showTab(tabBtns[(j + tabBtns.length) % tabBtns.length].getAttribute('data-gs-tab'), true);
    });
  });
  function applyMode() { ui.classList.toggle('is-tabs', !!narrow.matches); showTab(tabNow); }
  if (narrow.addEventListener) narrow.addEventListener('change', applyMode); else if (narrow.addListener) narrow.addListener(applyMode);

  /* ---------- The gallery ---------- */
  var presets = q('[data-tp-presets]'), order = FIRST.concat(T.shapes.concat(T.geo).map(function (x) { return x.id; }).filter(function (id) { return FIRST.indexOf(id) < 0; }));
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target._draw(); } }); }, { rootMargin: '200px 0px' }) : null;
  function css(pic, id) {
    var s = specOf(id), t = T.tile(s), k = s.kind === 'pattern' ? clamp(40 / t.w, 0.3, 0.5) : 100 / t.w;
    pic.style.background = 'url("' + T.dataUrl(t.svg) + '") 0 0 / ' + Math.round(t.w * k) + 'px';
  }
  order.forEach(function (id) {
    var x = lookOf(id), b = h('<button type="button" class="tw-preset" role="listitem" aria-pressed="false"><i class="tw-pic" aria-hidden="true"></i><span></span></button>');
    b.querySelector('span').textContent = x.name; b.setAttribute('data-id', id);
    var ready = T.pics.p[id], pic = b.querySelector('i');
    b._draw = function () { if (ready) pic.style.backgroundImage = 'url("' + BASE + 'assets/img/previews/patterntiles/' + id + '.webp?v=' + ready[0] + '")'; else css(pic, id); b.classList.add('is-drawn'); };
    if (ready) pic.style.backgroundColor = ready[1];
    b.addEventListener('click', function () { S.pick = id; S.name = x.name; set(specOf(id)); });
    presets.appendChild(b);
    if (io) io.observe(b); else b._draw();
  });
  ICON_LOOKS.forEach(function (l) {
    var a = h('<a class="tw-preset" role="listitem"><i class="tw-pic" aria-hidden="true"></i><span></span></a>');
    a.href = 'studio/?pattern=' + l[0]; a.querySelector('span').textContent = l[1];
    a._draw = function () { a.querySelector('i').style.backgroundImage = 'url("' + BASE + 'assets/img/previews/patterns/' + l[0] + '.webp")'; a.classList.add('is-drawn'); };
    q('[data-tp-icons]').appendChild(a);
    if (io) io.observe(a); else a._draw();
  });
  var more = q('[data-gs-more]');
  function moreUI(all) { presets.classList.toggle('is-all', all); more.setAttribute('aria-expanded', String(all)); more.textContent = all ? 'Show fewer' : 'Show all ' + order.length; }
  more.addEventListener('click', function () { moreUI(!presets.classList.contains('is-all')); });
  moreUI(false);

  /* ---------- Colours ---------- */
  function setsOf() {
    if (S.spec.kind === 'pattern') return T.pairs.map(function (p) { return { id: p[1] + p[2], name: p[0], colors: [p[2], p[1]], on: p[1] === S.spec.fg && p[2] === S.spec.bg, use: function (n) { n.fg = p[1]; n.bg = p[2]; } }; });
    return SH.palettes.map(function (p) { return { id: p.id, name: p.name, colors: [p.bg].concat(p.colors.slice(0, 3)), on: p.id === S.spec.style.palette, use: function (n) { Object.assign(n.style, T.paletteStyle(p, n.family)); } }; });
  }
  function wellsOf() {
    var s = S.spec;
    if (s.kind === 'pattern') return [['Pattern', s.fg, function (n, v) { n.fg = v; }], ['Background', s.bg, function (n, v) { n.bg = v; }]];
    var line = SH.byId[s.family].kind === 'line', out = line ? [['Line', s.style.stroke, function (n, v) { n.style.stroke = v; }]]
      : s.style.colors.slice(0, s.style.fill === 'palette' ? (s.family === 'tiles' ? 3 : 4) : 1).map(function (c, i) { return ['Colour ' + (i + 1), c, function (n, v) { n.style.colors[i] = v; }]; });
    return out.concat([['Background', s.style.bg, function (n, v) { n.style.bg = v; }]]);
  }
  function drawColours() {
    var box = q('[data-tp-sets]'), wells = q('[data-tp-wells]');
    box.innerHTML = ''; wells.innerHTML = '';
    setsOf().forEach(function (p) {
      var b = h('<button type="button" class="tp-set"><span class="tp-bars" aria-hidden="true"></span><span></span></button>');
      b.setAttribute('aria-pressed', String(!!p.on)); b.lastChild.textContent = p.name;
      p.colors.forEach(function (c) { var i = document.createElement('i'); i.style.background = c; b.firstChild.appendChild(i); });
      b.addEventListener('click', function () { var n = clone(S.spec); p.use(n); set(n); });
      box.appendChild(b);
    });
    wellsOf().forEach(function (w) {
      var l = h('<label class="tp-well"><input type="color"><span></span></label>'), i = l.firstChild;
      l.lastChild.textContent = w[0]; i.value = w[1];
      i.addEventListener('input', function () { var n = clone(S.spec); if (n.style) n.style.palette = ''; w[2](n, i.value.toUpperCase()); set(n, true); });
      i.addEventListener('change', function () { drawColours(); });
      wells.appendChild(l);
    });
  }

  /* ---------- Size, arrangement, surprise ---------- */
  var scale = q('[data-tp-scale]'), scaleO = q('[data-tp-scale-o]'), arrange = q('[data-tp-arrange]');
  scale.addEventListener('input', function () { var n = clone(S.spec); n.scale = scale.value / 100; set(n, true); });
  arrange.addEventListener('click', function () { var n = T.arrange(S.spec); if (n) set(n, true); });
  q('[data-tp-shuffle]').addEventListener('click', function () {
    var id = S.pick; while (id === S.pick) id = order[Math.floor(Math.random() * order.length)];
    S.pick = id; S.name = lookOf(id).name; set(Math.random() < 0.5 ? T.random(specOf(id)) : specOf(id));
  });
  var sizeSel = q('[data-tp-size]');
  SIZES.forEach(function (s, i) { sizeSel.appendChild(new Option(s[2], String(i))); });
  sizeSel.addEventListener('change', function () { S.size = SIZES[+sizeSel.value].slice(0, 2); fit(); render(); });

  /* ---------- The picture ---------- */
  function fit() {
    var cs = getComputedStyle(ground), aw = ground.clientWidth - 2 * (parseFloat(cs.paddingLeft) || 0), ah = ground.clientHeight - 2 * (parseFloat(cs.paddingTop) || 0);
    if (aw < 2 || ah < 2) return;
    stage.style.width = aw + 'px'; stage.style.height = ah + 'px';   /* a pattern has no edges: it fills the room there is */
  }
  var seq = 0, raf = 0;
  function render() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
  function draw() {
    var r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), my = ++seq;
    if (r.width < 2) return;
    var side = Math.max(480, Math.min(720, r.width)), k = side / 1080 * dpr, w = Math.round(r.width * dpr), hh = Math.round(r.height * dpr);
    /* drawn as on a page 1080 px wide, seen at a comfortable size */
    T.paint(canvas.getContext('2d'), S.spec, Math.max(1080, w / k), Math.max(1080, hh / k), k, function () { if (my !== seq) return false; canvas.width = w; canvas.height = hh; return true; }).catch(function () { say('This pattern could not be drawn.'); });
  }
  if ('ResizeObserver' in window) new ResizeObserver(function () { fit(); render(); }).observe(ground); else window.addEventListener('resize', function () { fit(); render(); });
  function set(spec, live) {
    var c = T.clean(spec); if (!c) return;
    S.spec = c;
    if (root.classList.contains('is-ready')) S.touched = true;
    if (!live) drawColours();
    if (document.activeElement !== scale) scale.value = Math.round(c.scale * 100);
    scaleO.textContent = Math.round(c.scale * 100) + '%';
    if (LE.rangeFill) LE.rangeFill(scale);
    arrange.hidden = !T.canArrange(c);
    q('[data-tp-name]').textContent = S.name;
    canvas.setAttribute('aria-label', S.name + ', a repeating pattern');
    [].forEach.call(presets.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-id') === S.pick)); });
    var t = T.css(c); code.textContent = t.length > 600 ? t.slice(0, 600) + '…' : t;
    render();
  }

  /* ---------- What comes out ---------- */
  function say(msg) { status.textContent = msg; clearTimeout(say.t); say.t = setTimeout(function () { status.textContent = ''; }, 4000); }
  function base() { return 'pattern-' + S.name.normalize('NFD').replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase(); }
  function save(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    say('Saved to Downloads: ' + name);
  }
  function png(btn, w, hh, W, H, k, name) {
    if (S.busy) return;
    S.busy = true; btn.setAttribute('aria-busy', 'true'); say('Making your PNG…');
    var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
    T.paint(cv.getContext('2d'), S.spec, W, H, k).then(function () { return new Promise(function (ok) { cv.toBlob(ok, 'image/png'); }); })
      .then(function (b) { if (!b) throw new Error('empty'); save(b, name); }).catch(function () { say('That picture could not be made. Try a smaller size.'); })
      .then(function () { S.busy = false; btn.removeAttribute('aria-busy'); });
  }
  q('[data-tp-tile]').addEventListener('click', function () {
    /* a geometric tile is one dot or stripe, so the file holds four by four of them; it repeats all the same */
    var z = T.sizeOf(S.spec), n = S.spec.kind === 'pattern' ? 4 : 1, k = 1024 / (n * z.w);
    png(this, 1024, Math.round(n * z.h * k), 1080, 1080, k, base() + '-tile.png');
  });
  q('[data-tp-png]').addEventListener('click', function () { png(this, S.size[0], S.size[1], S.size[0], S.size[1], 1, base() + '-' + S.size.join('x') + '.png'); });
  q('[data-tp-svg]').addEventListener('click', function () { save(new Blob([T.tile(S.spec).svg], { type: 'image/svg+xml' }), base() + '-tile.svg'); });
  var cssBtn = q('[data-tw-css]');
  cssBtn.addEventListener('click', function () {
    var text = T.css(S.spec), done = function () { cssBtn.classList.add('is-done'); cssBtn.textContent = 'Copied!'; say('CSS copied. Paste it into a style sheet.'); setTimeout(function () { cssBtn.classList.remove('is-done'); cssBtn.textContent = 'Copy CSS'; }, 1600); };
    var old = function () {
      var t = document.createElement('textarea'), ok = false; t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (e) { /* said below */ } t.remove();
      if (ok) done(); else say('This browser does not allow copying here. Download the SVG tile instead.');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
  });

  var studioBtn = q('[data-tw-studio]');
  studioBtn.addEventListener('click', function () {
    if (studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var meta = { kind: 'pattern', name: S.name, w: S.size[0], h: S.size[1], from: 'pattern-page' };
    if (S.spec.kind === 'pattern') meta.spec = clone(S.spec); else { meta.svg = T.page(S.spec, S.size[0], S.size[1]); meta.bg = S.spec.style.bg; }
    var kv = LE.safe && LE.safe.kv;
    (kv ? kv.set('handoff', { blob: null, meta: meta, at: Date.now() }) : Promise.reject(new Error('no storage'))).then(function () {
      try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ }
      S.touched = false; location.href = STUDIO_URL;
    }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the pattern to the studio. Download the picture and add it there.');
    });
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) studioBtn.removeAttribute('aria-busy'); });
  q('[data-gs-full]').addEventListener('click', function () {
    try { sessionStorage.setItem('le-pattern-carry', JSON.stringify({ spec: S.spec, name: S.name, pick: S.pick, size: S.size, at: Date.now() })); } catch (e) { /* the studio opens on its last pattern */ }
    S.touched = false;
  });

  applyMode();
  fit();
  set(S.spec);
  root.classList.add('is-ready');
  /* A changed pattern is work: a site update (le-pwa.js) waits rather than reloading it away. */
  (function () {
    var reg = function (P) { if (P && P.registerEditor) P.registerEditor({ name: 'Pattern maker', isBusy: function () { return !!S.touched; } }); };
    if (window.LEPwa) reg(window.LEPwa); else window.addEventListener('le-pwa-ready', function () { reg(window.LEPwa); }, { once: true });
  })();
  /* For tests and agents: what is on the page now. */
  window.LEPatternPage = { spec: function () { return clone(S.spec); }, set: function (s) { set(s); }, pick: function () { return S.pick; } };
})();
