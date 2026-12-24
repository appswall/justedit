/* JustEdit Lighting tab of the photo looks page (/recipes/studio/).  window.LE.lightingUI.mount(host api) -> { paint, sun }
 * Loaded by le-recipes-ui.js when the tab first opens. The plan itself is LE.lighting (le-lighting.js); this file only shows
 * what was found in the photo, the look cards drawn on it, the sun to drag and the sliders. docs/LIGHTING.md. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.lightingUI) return;
  /* key, label, min, max, step, rest, unit, when(analysis, plan) */
  var MAIN = [
    ['strength', 'Strength', 0, 150, 5, 100, '%', function (a, s) { return s.look; }],
    ['subject', 'People', -2, 2, 0.05, 0, 'EV', function (a) { return a.subject === 'person'; }],
    ['background', 'Background', -2, 2, 0.05, 0, 'EV', function () { return true; }],
    ['skyLight', 'Sky', -2, 2, 0.05, 0, 'EV', function (a) { return a.share.sky > 0.02; }],
    ['warmth', 'Warmth', -100, 100, 1, 0, '', function () { return true; }],
    ['shadows', 'Cast shadows', 0, 200, 5, 100, '%', function (a, s) { return s.sun && a.depth; }],
    ['softness', 'Shadow softness', 0, 100, 1, null, '%', function (a, s) { return s.sun && a.depth; }],
    ['rays', 'Sun rays', 0, 200, 5, 100, '%', function (a, s) { return s.sun; }],
    ['haze', 'Haze', 0, 200, 5, 100, '%', function (a, s) { return s.sun; }]
  ];
  var PART = [['light', 'Light', -2, 2, 0.05, 0, 'EV'], ['warmth', 'Warmth', -100, 100, 1, 0, ''], ['colour', 'Colour', -100, 100, 1, 0, '']];
  var PLACE = [['ahead', 'Behind the scene', 'Glow, and shadows towards you'], ['behind', 'Behind you', 'Faces lit from the front'], ['near', 'A lamp close by', 'Lights whoever is nearest']];
  /* id, name, what it does, shadows, softness (null: the look's own) */
  var SHADOWS = [['none', 'None', 0, null], ['soft', 'Soft', 100, 85], ['natural', 'Natural', 100, null], ['strong', 'Strong', 170, 8]];
  var MOOD = [['cool', 'Cooler', -45], ['own', 'As the look', 0], ['warm', 'Warmer', 45]];
  var ENDS = { strength: ['Gentle', 'Strong'], light: ['Darker', 'Brighter'], warmth: ['Cooler', 'Warmer'], colour: ['Greyer', 'More colour'] };
  var FEW = 6;   /* looks shown before "See all" (with Original among them once the photo is read) */
  /* The wait: a small landscape where the sun rises as the download comes in. It moves with transform and opacity only, so it
     stays smooth while the page or the models are busy. */
  var DAWN = '<div class="rx-dawn" aria-hidden="true"><i class="rx-dawn-day"></i><i class="rx-dawn-stars"></i><span class="rx-dawn-sun"><i></i></span>' +
    '<svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMax slice"><path d="M0 92 Q60 66 120 88 T250 80 T320 90 V150 H0Z" fill="#7C6FA8" opacity=".75"/><path d="M0 112 Q80 92 170 108 T320 104 V150 H0Z" fill="#3E4A6E"/>' +
    '<g class="rx-dawn-shade"><path d="M205 119 L213 119 L221 150 L197 150Z" fill="#141B33" opacity=".5"/><path d="M96 119 L104 119 L124 150 L76 150Z" fill="#141B33" opacity=".5"/></g>' +
    '<g fill="#1D2745"><circle cx="209" cy="95" r="4.6"/><path d="M203.5 102 q5.5-3.5 11 0 l-1.200 9 h-1.600 l-.7 9 h-4 l-.7-9 h-1.600Z"/><path d="M98 120 V104 h4 V120Z"/><circle cx="100" cy="93" r="13"/><circle cx="91" cy="99" r="8"/><circle cx="109" cy="99" r="8"/></g></svg></div>';
  /* A person on the ground with the light behind them: the four kinds of shadow, drawn. */
  function shadowArt(id) {
    var blur = id === 'soft' ? 3.2 : id === 'natural' ? 1.1 : 0, dark = { none: 0, soft: 0.3, natural: 0.42, strong: 0.72 }[id];
    return '<svg viewBox="0 0 80 60" aria-hidden="true"><defs><filter id="rx-lt-b-' + id + '" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="' + blur + '"/></filter></defs>' +
      '<rect width="80" height="60" fill="#FBE3B4"/><rect y="30" width="80" height="30" fill="#D9B98C"/><circle cx="60" cy="13" r="6" fill="#F7B733"/>' +
      '<path d="M37 41 L43 41 L30 60 L15 60 Z" fill="#33261A" opacity="' + dark + '"' + (blur ? ' filter="url(#rx-lt-b-' + id + ')"' : '') + '/>' +
      '<circle cx="40" cy="17" r="4" fill="#3B4A6B"/><path d="M35 23 q5 -3 10 0 l-1 11 h-1.5 l-0.5 8 h-4 l-0.5 -8 H36 Z" fill="#3B4A6B"/></svg>';
  }
  function text(v, unit) { var n = unit === 'EV' ? v.toFixed(2) : String(Math.round(v)); return unit === '%' ? n + '%' : (v > 0 ? '+' : '') + n; }

  function mount(A) {
    var L = LE.lighting, ST = A.state, host = A.host, esc = A.esc;
    var S = { step: 1, all: false, open: 'place', group: 'all', part: null, busy: false, pending: null, error: '', sig: '', q: [], run: false, sizes: null }, urls = {};
    function fold(id, title, body) {
      return '<section class="rx-lt-fold" id="rx-lt-f-' + id + '"><h3 class="rx-lt-fh"><button type="button" class="rx-lt-fb" data-open="' + id + '" aria-expanded="false" aria-controls="rx-lt-fp-' + id + '"><span class="rx-lt-ft" id="rx-lt-' + id + 'h">' + title + '</span><span class="rx-lt-fv" id="rx-lt-v-' + id + '"></span>' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></h3><div class="rx-lt-fp" id="rx-lt-fp-' + id + '" hidden>' + body + '</div></section>';
    }
    /* Two steps: pick a light from pictures, then make it yours by answering one question at a time. Every slider is still here,
       under "All sliders", for those who want them. */
    host.innerHTML =
      '<div id="rx-lt-intro"><p class="rx-hint">Finds each person, the sky, plants, ground and lamps in your photo, works out how far away they are, then lights each one by itself.</p>' +
        '<button type="button" class="btn btn-gold rx-lt-go" id="rx-lt-go">Find the light in this photo</button>' +
        '<p class="rx-muted-s rx-lt-size" id="rx-lt-size" aria-live="polite"></p></div>' +
      '<div class="rx-lt-wait" id="rx-lt-wait" hidden>' + DAWN + '<div class="rx-lt-wh"><b id="rx-lt-wt" role="status"></b><span id="rx-lt-wn"></span></div>' +
        '<div class="rx-lt-bar" id="rx-lt-bar" role="progressbar" aria-labelledby="rx-lt-wt" aria-valuemin="0" aria-valuemax="100"><i></i></div>' +
        '<p class="rx-hint" id="rx-lt-wp"></p><button type="button" class="btn btn-sm" id="rx-lt-stop">Stop</button></div>' +
      '<div class="rx-lt-steps" id="rx-lt-steps" role="group" aria-label="Steps" hidden><button type="button" data-step="1">1. Pick a light</button><button type="button" data-step="2">2. Make it yours</button></div>' +
      '<div id="rx-lt-s1">' +
        '<div class="rx-lt-found" id="rx-lt-found" hidden><p class="rx-lt-list" id="rx-lt-list"></p></div>' +
        '<div class="rx-chips rx-wrap" id="rx-lt-groups" role="group" aria-label="Kinds of light" hidden></div>' +
        '<div class="rx-looks" id="rx-lt-looks"></div>' +
        '<button type="button" class="btn rx-lt-more" id="rx-lt-more"></button>' +
        '<div class="rx-lt-next" id="rx-lt-next" hidden><button type="button" class="btn btn-gold" id="rx-lt-make">Next: make it yours</button></div></div>' +
      '<div id="rx-lt-tune" hidden><p class="rx-hint" id="rx-lt-now"></p><div id="rx-lt-power"></div>' +
        fold('place', 'Where the light is', '<div class="rx-lt-pics" id="rx-lt-place" role="group" aria-labelledby="rx-lt-placeh"></div><p class="rx-hint" id="rx-lt-sunhint"></p>') +
        fold('shadow', 'Shadows', '<div class="rx-lt-pics is-four" id="rx-lt-shadow" role="group" aria-labelledby="rx-lt-shadowh"></div>') +
        fold('mood', 'Warm or cool', '<div class="rx-lt-pics" id="rx-lt-mood" role="group" aria-labelledby="rx-lt-moodh"></div>') +
        fold('part', 'Light one person or part', '<p class="rx-hint">Tap the one you want to change.</p><div class="rx-lt-pics" id="rx-lt-parts" role="group" aria-labelledby="rx-lt-parth"></div><div id="rx-lt-part"></div>') +
        fold('main', 'All sliders', '<div id="rx-lt-main"></div>') +
        '<div class="rx-row rx-pad"><button type="button" class="btn btn-sm" id="rx-lt-reset">Undo my changes to this light</button></div></div>';
    function $(id) { return document.getElementById(id); }

    /* ---------- State ---------- */
    function opts() { return ST.light ? ST.light.opts : L.defaults(); }
    function touch() { if (!ST.light) ST.light = { look: null, on: true, opts: L.defaults() }; ST.light.on = true; return ST.light.opts; }
    function tidy() { if (ST.light && !ST.light.look && JSON.stringify(ST.light.opts) === JSON.stringify(L.defaults())) ST.light = null; }
    function sunIn() { var n = A.now(); if (!n || !ST.light || ST.light.on === false) return null; return L.plan(ST.light.look, n.an, ST.light.opts).filter(function (e) { return e.type === 'sun-light'; })[0] || null; }
    function draw(draft) { A.draw(draft); sun(); }
    function done() { tidy(); draw(false); A.commit(); }

    /* ---------- Reading the photo ---------- */
    /* The light is drawn by the graphics chip (WebGL 2). Asked once, before anything is downloaded. */
    function gl() { if (S.gl == null) { try { var c = document.createElement('canvas').getContext('webgl2'), x = c && c.getExtension('WEBGL_lose_context'); S.gl = !!c; if (x) x.loseContext(); } catch (e) { S.gl = false; } } return S.gl; }
    var NOGL = 'This browser cannot draw light effects because its graphics support (WebGL 2) is off. Turn on hardware acceleration in the browser settings, or try another browser.';
    function sizeLine() {
      var el = $('rx-lt-size');
      if (!gl()) { el.textContent = NOGL; $('rx-lt-go').disabled = true; return; }
      if (S.error) { el.textContent = S.error; return; }
      if (S.busy) return;
      var M = LE.maps;
      Promise.all([M.support('areas'), M.downloadSize('scene-areas'), M.downloadSize('depth-small')]).then(function (r) {
        if (S.busy || S.error) return;
        S.sup = r[0]; S.sizes = r;
        var mb = (r[1].model ? r[1].bytes : r[1].engine ? r[1].bytes : 0) + (r[2].model ? M.model('depth-small').files.depth.bytes : 0);
        if (r[0].status === 'unsupported') { el.textContent = 'This browser cannot read the light in a photo. ' + (r[0].reasons[0] || ''); $('rx-lt-go').disabled = true; return; }
        S.have = mb < 1e6;
        el.textContent = (S.have ? 'Ready on this device.' : 'One-time download of ' + Math.round(mb / 1e6) + ' MB, then it works offline.') + ' Your photo never leaves your device.';
        if (S.have && ST.photo && !A.now() && ST.tab === 'lighting') read();
      }, function () { el.textContent = 'Your photo never leaves your device.'; });
    }
    function read() {
      if (S.busy) return S.job;
      if (!ST.photo) return Promise.reject(new Error('Open a photo first.'));
      if (!gl()) { A.say(NOGL); return Promise.reject(new Error(NOGL)); }
      S.busy = true; S.error = '';
      var wave = null, key = ST.photoKey, down = S.have === false, gone = false;
      document.documentElement.classList.add('rx-lt-busy');
      wait('Getting ready', down ? 0 : null, '');
      paint();
      A.fxReady().then(function (FX) { return L.warm(FX); }).catch(function () {});   /* the light's programs build meanwhile */
      S.job = A.read(function (p) {
        if (gone) return;
        if (p.what === 'download') { wait('Downloading, one time only', p.fraction, Math.round(p.loaded / 1e6) + ' of ' + Math.round(p.total / 1e6) + ' MB'); return; }
        /* The photo itself shows the working wave only while it is being read, never during the download. */
        var t = p.what === 'depth' ? 'Measuring near and far' : 'Finding people, sky and ground';
        if (!wave) wave = A.working(t, 120); else wave.setText(t);
        wait(t, null, p.what === 'depth' ? 'Last step' : '');
      }).then(function (m) {
        if (m.depthError) A.say('Near and far could not be measured, so the sun is a little flatter.');
        return L.warm(null).catch(function () {}).then(function () { end(); paint(); draw(false); return m; });
      }).catch(function (e) {
        end();
        if (key === ST.photoKey) { S.error = S.stopped ? 'Stopped. Nothing was changed.' : navigator.onLine === false ? 'You are offline. The first use needs a connection.' : 'The light could not be read: ' + ((e && e.message) || 'try again.'); }
        paint(); S.stopped = false;
        throw e;
      });
      function end() { gone = true; S.busy = false; if (wave) wave.stop(); document.documentElement.classList.remove('rx-lt-busy'); }
      S.job.catch(function () {});
      return S.job;
    }
    /* f: 0 to 1 while downloading, null while the photo is being read. Text changes are announced, figures are not. */
    function wait(t, f, n) {
      var w = $('rx-lt-wait'), b = $('rx-lt-bar'), pc = f == null ? 100 : Math.round(f * 100);
      if ($('rx-lt-wt').textContent !== t) $('rx-lt-wt').textContent = t;
      $('rx-lt-wn').textContent = n; $('rx-lt-wp').textContent = f == null ? 'Your photo never leaves your device.' : 'You can keep using the other tabs. Next time it opens at once, even offline.';
      w.classList.toggle('is-reading', f == null); w.style.setProperty('--at', String(pc / 100));
      if (f == null) b.removeAttribute('aria-valuenow'); else b.setAttribute('aria-valuenow', String(pc));
    }
    $('rx-lt-stop').addEventListener('click', function () { S.stopped = true; A.stop(); });
    $('rx-lt-go').addEventListener('click', function () { read(); });

    /* ---------- Look cards: ready-made pictures before the photo is read, then drawn on the photo itself ---------- */
    function pic(id, x2) { var p = L.pics && L.pics[id]; return p ? A.root + 'assets/photos/lighting/' + id + (x2 ? '@2x' : '') + '.webp?v=' + p[0] : ''; }
    function list() {
      var n = A.now(), l = n && (!S.all || S.group === 'best') ? L.ranked(n.an) : L.looks;
      if (!S.all) {   /* the best few, and always the one that is on */
        var few = l.slice(0, n ? FEW - 1 : FEW), on = ST.light && ST.light.look && L.look(ST.light.look);
        return !on || few.indexOf(on) >= 0 ? few : few.slice(0, few.length - 1).concat(on);
      }
      return S.group === 'all' || S.group === 'best' ? l : l.filter(function (x) { return x.group === S.group; });
    }
    function groups() {
      var g = $('rx-lt-groups'), n = A.now();
      g.hidden = !n || !S.all;
      $('rx-lt-more').textContent = S.all ? 'Show fewer' : 'See all ' + L.looks.length + ' looks';
      $('rx-lt-more').setAttribute('aria-expanded', String(S.all));
      if (g.hidden) return;
      g.innerHTML = L.groups.filter(function (x) { return x.id !== 'best'; }).map(function (x) { return '<button type="button" class="rx-chip" data-g="' + x.id + '" aria-pressed="' + (S.group === x.id) + '">' + esc(x.label) + '</button>'; }).join('');
      g.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { S.group = b.dataset.g; groups(); cards(); }); });
    }
    $('rx-lt-more').addEventListener('click', function () { S.all = !S.all; S.group = 'all'; groups(); cards(); });
    function pump() {
      if (S.run) return;
      var j = S.q.shift(); if (!j) return;
      S.run = true;
      var next = function () { S.run = false; setTimeout(pump, 40); };   /* room for a tap between two pictures */
      j().then(next, next);
    }
    function show(tile, url) { var i = tile.querySelector('img.is-after'); i.onload = function () { tile.classList.add('is-ready'); }; i.src = url; }
    /* opts: the look with one thing changed (the picture choices of step 2). */
    function card(tile, look, key, opts) {
      if (urls[key]) { show(tile, urls[key]); return; }
      S.q.push(function () {
        var n = A.now(), b = A.before();
        if (!n || !b || !tile.isConnected || key.indexOf(n.geoKey + '|') !== 0) return Promise.resolve();
        var base = A.fitCard(b), fx = L.plan(look && look.id, n.an, opts).map(function (e) { return { type: e.type, on: true, amount: e.amount, blend: 'normal', mask: null, p: e.p }; });
        return A.render(base, { steps: [], fx: fx, metadata: {} }, { maps: n.geo }).then(function (r) {
          return new Promise(function (ok) { r.canvas.toBlob(function (bl) { r.canvas.width = 0; ok(bl); }, 'image/jpeg', 0.84); });
        }).then(function (bl) { if (!bl) { tile.classList.add('is-failed'); return; } urls[key] = URL.createObjectURL(bl); if (tile.isConnected) show(tile, urls[key]); });
      });
      pump();
    }
    function cardKey(id) { var n = A.now(); return n ? n.geoKey + '|' + id : ''; }
    function cards() {
      var grid = $('rx-lt-looks'), n = A.now(), l = list(), b = A.before(), sig = (n ? n.geoKey : 'demo') + '#' + l.map(function (x) { return x.id; }).join(',');
      if (sig === S.sig && grid.children.length) { pressed(); return; }
      if (S.geo !== (n ? n.geoKey : '')) { Object.keys(urls).forEach(function (k) { URL.revokeObjectURL(urls[k]); }); urls = {}; S.geo = n ? n.geoKey : ''; }
      S.sig = sig; S.q.length = 0; grid.innerHTML = '';
      grid.classList.toggle('is-photo', !!n);
      var ar = n && b ? Math.max(2 / 3, Math.min(16 / 9, b.width / b.height)) : 0;
      if (ar) grid.style.setProperty('--rx-card-ar', String(Math.round(ar * 1e4) / 1e4)); else grid.style.removeProperty('--rx-card-ar');
      grid.classList.toggle('is-tall', !!ar && ar < 0.95);
      if (n) {
        var none = document.createElement('button');
        none.type = 'button'; none.className = 'rx-tile'; none.dataset.id = '';
        none.innerHTML = '<span class="rx-tile-art"><img alt="" class="is-after"></span><span class="rx-tile-t"><span class="rx-tile-name">Original</span><span class="rx-tile-g">No lighting</span></span>';
        none.addEventListener('click', function () { ST.light = null; paint(); draw(false); A.commit(); });
        grid.appendChild(none);
        var c = A.fitCard(b); c.toBlob(function (bl) { if (bl) { var u = urls['none|' + sig] = URL.createObjectURL(bl); show(none, u); } }, 'image/jpeg', 0.84);
      }
      l.forEach(function (look, i) {
        var t = document.createElement('button');
        t.type = 'button'; t.className = 'rx-tile'; t.dataset.id = look.id; t.title = look.desc;
        t.setAttribute('aria-label', look.name + '. ' + look.desc);
        var g = L.groups.filter(function (x) { return x.id === look.group; })[0];
        t.innerHTML = '<span class="rx-tile-art"><img alt="" class="is-after" decoding="async"></span><span class="rx-tile-t"><span class="rx-tile-name">' + esc(look.name) + '</span><span class="rx-tile-g">' + esc(S.all && g ? g.label : look.desc) + '</span></span>';
        t.addEventListener('click', function () { choose(look.id, t); });
        grid.appendChild(t);
        if (n) card(t, look, cardKey(look.id));
        else if (pic(look.id)) { var im = t.querySelector('img'); im.onload = function () { t.classList.add('is-ready'); }; if (i > 7) im.loading = 'lazy'; im.srcset = pic(look.id) + ' 1x, ' + pic(look.id, true) + ' 2x'; im.src = pic(look.id); }
        else t.classList.add('is-failed');
      });
      pressed();
    }
    function pressed() {
      var on = S.pending != null ? S.pending : ST.light ? ST.light.look || (ST.light.opts ? null : '') : '';
      $('rx-lt-looks').querySelectorAll('.rx-tile').forEach(function (t) {
        t.setAttribute('aria-pressed', String(t.dataset.id === on));
        var b = S.pending != null && t.dataset.id === S.pending; t.classList.toggle('is-busy', b); if (b) t.setAttribute('aria-busy', 'true'); else t.removeAttribute('aria-busy');
      });
    }
    /* A card works at once: without a photo it opens the sample it shows, and a photo that was not read yet is read first. */
    function choose(id) {
      if (S.pending === id) return;
      S.pending = id; pressed();
      var p = L.pics && L.pics[id];
      (ST.photo ? Promise.resolve(true) : A.openSample(p ? p[1] : A.samples[0].id, true)).then(function (ok) { if (!ok) throw new Error('no photo'); return A.now() ? null : read(); }).then(function () {
        var keep = ST.light ? ST.light.opts : L.defaults(); keep.sun = null; keep.place = null; keep.softness = null;
        ST.light = { look: id, on: true, opts: keep };
        S.pending = null; S.open = 'place'; paint(); draw(false); A.commit();
      }).catch(function () { S.pending = null; paint(); });
    }

    /* ---------- Sliders ---------- */
    function slider(d, id, get, set) {
      var row = document.createElement('div');
      row.className = 'rx-sl';
      row.innerHTML = '<div class="rx-sl-top"><label for="' + id + '">' + esc(d[1]) + '</label><output></output><button type="button" class="rx-reset" aria-label="Reset ' + esc(d[1]) + '">Reset</button></div><input type="range" id="' + id + '" min="' + d[2] + '" max="' + d[3] + '" step="' + d[4] + '">' + (d[7] && d[7].length === 2 ? '<div class="rx-lt-ends" aria-hidden="true"><span>' + d[7][0] + '</span><span>' + d[7][1] + '</span></div>' : '');
      var inp = row.querySelector('input'), out = row.querySelector('output'), rst = row.querySelector('.rx-reset');
      function sync() { var v = get(); inp.value = String(v); out.textContent = text(v, d[6]); inp.setAttribute('aria-valuetext', text(v, d[6]) + (d[6] === 'EV' ? ' EV' : '')); row.classList.toggle('is-changed', v !== d[5]); rst.disabled = v === d[5]; }
      function reset() { set(d[5]); sync(); done(); }
      inp.addEventListener('input', function () { set(Number(inp.value)); sync(); draw(true); });
      inp.addEventListener('change', done);
      inp.addEventListener('dblclick', reset);
      rst.addEventListener('click', reset);
      sync();
      return row;
    }
    /* One person's own light belongs to this photo only: it is dropped when another photo opens. */
    /* Where a part's values live. Only a change (write) claims the people list for this photo. */
    function store(o, write) { if (!/^fig:/.test(S.part)) return [o.areas, S.part]; if (o.peopleOf !== ST.photoKey) { if (!write) return [{}, S.part.slice(4)]; o.people = {}; o.peopleOf = ST.photoKey; } return [o.people, S.part.slice(4)]; }
    /* One picture button: art is an <img> drawn on the photo, or a drawing. */
    function pick(o) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'rx-tile'; b.setAttribute('aria-pressed', String(!!o.on)); b.dataset[o.k] = o.v;
      b.innerHTML = '<span class="rx-tile-art">' + (o.art || '<img alt="" class="is-after">') + '</span><span class="rx-tile-t"><span class="rx-tile-name">' + esc(o.name) + '</span>' + (o.sub ? '<span class="rx-tile-g">' + esc(o.sub) + '</span>' : '') + '</span>';
      if (o.art) b.classList.add('is-ready');
      b.addEventListener('click', o.go);
      return b;
    }
    /* Fills a group once; after that only the pressed state follows, so nothing flickers and the focus stays. */
    function fill(id, sig, items, value) {
      var g = $(id);
      if (g._sig !== sig) { g._sig = sig; g.innerHTML = ''; items().forEach(function (b) { g.appendChild(b); }); }
      g.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String((b.dataset.at || b.dataset.sh || b.dataset.mood || b.dataset.p) === value)); });
    }
    function changed(b) { tune(); done(); if (b && b.isConnected) b.focus({ preventScroll: true }); }
    /* The photo dimmed, with this part in full colour. */
    function partArt(c) {
      var n = A.now(), key = n.geoKey + '|p|' + c.id;
      if (S.arts && S.arts[key]) return S.arts[key];
      var m = maskOf(c.id), src = A.before(), W = 180, H = 135, bx = { x: 0, y: 0, w: 1, h: 1 }, ar = src.width / src.height;
      if (c.box) {   /* close up on this one, and never past the photo's edge */
        var q = Math.min(1, W / H / ar, Math.max(0.2, c.box.w * 1.6, c.box.h * 1.25 * W / H / ar)); bx = { w: q, h: q * ar * H / W };
        bx.x = Math.max(0, Math.min(1 - bx.w, c.box.x + c.box.w / 2 - bx.w / 2)); bx.y = Math.max(0, Math.min(1 - bx.h, c.box.y + c.box.h / 2 - bx.h / 2));
      }
      else if (ar > W / H) { bx.w = W / H / ar; bx.x = Math.max(0, Math.min(1 - bx.w, (c.cx == null ? 0.5 : c.cx) - bx.w / 2)); }
      else { bx.h = ar * H / W; bx.y = Math.max(0, Math.min(1 - bx.h, (c.cy == null ? 0.5 : c.cy) - bx.h / 2)); }
      function crop(im) { var k = document.createElement('canvas'); k.width = W; k.height = H; var x = k.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, -bx.x / bx.w * W, -bx.y / bx.h * H, W / bx.w, H / bx.h); return k; }
      var a = crop(src), b = crop(m[0]), x = a.getContext('2d'), d = x.getImageData(0, 0, W, H), p = d.data, v = b.getContext('2d').getImageData(0, 0, W, H).data;
      for (var i = 0; i < p.length; i += 4) { var on = v[i + m[1]] / 255, g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) * 0.42 + 118; if (!p[i + 3]) g = 200; for (var k = 0; k < 3; k++) p[i + k] = p[i + k] * on + g * (1 - on); p[i + 3] = 255; }
      x.putImageData(d, 0, 0);
      if (!S.arts || S.artsOf !== n.geoKey) { S.arts = {}; S.artsOf = n.geoKey; }
      return (S.arts[key] = '<img alt="" class="is-after" src="' + a.toDataURL('image/jpeg', 0.85) + '">');
    }
    function step(v, focus) {
      S.step = v; A.panel.scrollTop = 0; steps(); tune();
      if (focus) $('rx-lt-steps').querySelector('[data-step="' + v + '"]').focus({ preventScroll: true });
    }
    function steps() {
      var n = A.now(); if (!n) S.step = 1;
      $('rx-lt-steps').hidden = !n; $('rx-lt-s1').hidden = S.step !== 1; $('rx-lt-tune').hidden = S.step !== 2;
      $('rx-lt-next').hidden = !(n && ST.light && ST.light.look);
      $('rx-lt-steps').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.step === S.step)); });
    }
    $('rx-lt-steps').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) step(+b.dataset.step); });
    $('rx-lt-make').addEventListener('click', function () { step(2, true); });
    host.querySelectorAll('.rx-lt-fb').forEach(function (b) { b.addEventListener('click', function () { S.open = S.open === b.dataset.open ? '' : b.dataset.open; tune(); if (S.open) $('rx-lt-f-' + S.open).scrollIntoView({ block: $('rx-lt-f-' + S.open).offsetHeight > A.panel.clientHeight - 40 ? 'start' : 'nearest' }); }); });
    function tune() {
      var n = A.now(); if (!n || S.step !== 2) return;
      var look = ST.light && ST.light.look && L.look(ST.light.look), s = sunIn(), st = { look: !!look, sun: !!s }, m = $('rx-lt-main'), foc = document.activeElement && document.activeElement.id, o = opts();
      $('rx-lt-now').textContent = look ? look.name + '. ' + look.desc : 'No look is on. You can still light one part of the photo.';
      var shows = { place: !!s, shadow: !!s && n.an.depth, mood: true, part: true, main: true };
      if (S.open && !shows[S.open]) S.open = 'part';
      Object.keys(shows).forEach(function (k) {
        var on = S.open === k; $('rx-lt-f-' + k).hidden = !shows[k]; $('rx-lt-fp-' + k).hidden = !on;
        $('rx-lt-f-' + k).querySelector('button').setAttribute('aria-expanded', String(on));
      });
      /* Strength is the one slider everybody gets. */
      var pw = $('rx-lt-power'); pw.innerHTML = '';
      function row(d, ends) { return slider(d.slice(0, 7).concat(ends ? [ends] : []), 'rx-lt-' + d[0], function () { return opts()[d[0]]; }, function (v) { touch()[d[0]] = v; }); }
      if (st.look) pw.appendChild(row(MAIN[0], ENDS.strength));

      var at = s ? s.p.place || 'ahead' : '', lk = n.geoKey + '|' + (look ? look.id : '');
      if (s) {
        $('rx-lt-v-place').textContent = PLACE.filter(function (q) { return q[0] === at; })[0][1];
        $('rx-lt-sunhint').textContent = at === 'near' ? 'Drag the Lamp button on the photo to move the light.' : 'Drag the Sun button on the photo to move the light. A lower sun throws longer shadows.';
      }
      if (s && S.open === 'place') fill('rx-lt-place', lk, function () {
        return PLACE.map(function (q) { var b = pick({ k: 'at', v: q[0], name: q[1], sub: q[2], go: function () { touch().place = q[0]; changed(b); } }); later(b, 'at-' + q[0], { place: q[0] }); return b; });
      }, at);

      var kind = SHADOWS.filter(function (q) { return o.shadows === q[2] && (q[2] === 0 || o.softness === q[3]); })[0];
      $('rx-lt-v-shadow').textContent = kind ? kind[1] : 'Your own';
      if (s && S.open === 'shadow') fill('rx-lt-shadow', 'drawn', function () {
        return SHADOWS.map(function (q) { var b = pick({ k: 'sh', v: q[0], name: q[1], art: shadowArt(q[0]), go: function () { var t = touch(); t.shadows = q[2]; t.softness = q[3]; changed(b); } }); return b; });
      }, kind ? kind[0] : '');

      var mood = MOOD.filter(function (q) { return q[2] === o.warmth; })[0];
      $('rx-lt-v-mood').textContent = mood ? mood[1] : o.warmth > 0 ? 'Warmer' : 'Cooler';
      if (S.open === 'mood') fill('rx-lt-mood', lk, function () {
        return MOOD.map(function (q) { var b = pick({ k: 'mood', v: q[0], name: q[1], go: function () { touch().warmth = q[2]; changed(b); } }); later(b, 'mood-' + q[0], { warmth: q[2] }); return b; });
      }, mood ? mood[0] : '');

      var each = n.an.people.length > 1 || n.an.people.some(function (p) { return p.kind !== 'Person'; }) ? n.an.people : [], last = each.length;
      var all = each.map(function (p) { return { id: 'fig:' + p.id, box: p.box, name: p.name, sub: last > 1 && p.order === 1 ? 'Nearest' : last > 1 && p.order === last ? 'Furthest' : '' }; }).concat(n.an.found.map(function (f) {
        return { id: f.id, name: f.id === 'person' && last ? 'All people' : f.name, cx: n.an.areas[f.id].cx, cy: n.an.areas[f.id].cy };
      }));
      if (S.part && !all.some(function (f) { return f.id === S.part; })) S.part = null;
      var mine = Object.keys(o.areas).length + (o.peopleOf === ST.photoKey ? Object.keys(o.people).length : 0);
      $('rx-lt-v-part').textContent = mine ? mine + ' changed' : '';
      if (S.open === 'part') {
        fill('rx-lt-parts', n.geoKey, function () {
          return all.map(function (f) { var b = pick({ k: 'p', v: f.id, name: f.name, sub: f.sub, art: partArt(f), go: function () { S.part = S.part === f.id ? null : f.id; tune(); if (S.part) { flash(S.part); $('rx-lt-part').scrollIntoView({ block: 'nearest' }); } } }); return b; });
        }, S.part);
        var pane = $('rx-lt-part'), who = all.filter(function (f) { return f.id === S.part; })[0]; pane.innerHTML = '';
        if (who) { var t = document.createElement('h4'); t.className = 'rx-lt-h4'; t.textContent = who.name; pane.appendChild(t); }
        if (S.part) PART.forEach(function (d) {
          pane.appendChild(slider(d.concat([ENDS[d[0]]]), 'rx-lt-p-' + d[0], function () { var w = store(opts()), a = w[0][w[1]]; return (a && a[d[0]]) || 0; }, function (v) {
            var q = touch(), w = store(q, true), a = w[0][w[1]] = w[0][w[1]] || {}; if (v) a[d[0]] = v; else delete a[d[0]]; if (!Object.keys(a).length) delete w[0][w[1]];
          }));
        });
      }

      m.innerHTML = '';
      if (S.open === 'main') MAIN.slice(1).forEach(function (d) {
        if (!d[7](n.an, st)) return;
        if (d[0] === 'softness') {   /* rests at the look's own value */
          var own = L.plan(ST.light.look, n.an, Object.assign({}, ST.light.opts, { softness: null })).filter(function (e) { return e.type === 'sun-light'; })[0], rest = Math.round((own && own.p.softness != null ? own.p.softness : 0.25) * 100);
          m.appendChild(slider(['softness', d[1], d[2], d[3], d[4], rest, d[6]], 'rx-lt-softness', function () { var v = opts().softness; return v == null ? rest : v; }, function (v) { touch().softness = v === rest ? null : v; }));
        } else m.appendChild(row(d));
      });
      $('rx-lt-reset').disabled = !ST.light || JSON.stringify(ST.light.opts) === JSON.stringify(L.defaults());
      if (foc && /^rx-lt-/.test(foc) && $(foc) && document.activeElement !== $(foc)) $(foc).focus({ preventScroll: true });
      function later(b, id, change) { setTimeout(function () { if (b.isConnected) card(b, look, lk + '|' + id, Object.assign(L.defaults(), change)); }, 0); }
    }
    $('rx-lt-reset').addEventListener('click', function () { if (!ST.light) return; ST.light.opts = L.defaults(); tidy(); paint(); draw(false); A.commit(); });

    /* The chosen part, marked over the photo for a moment. */
    var mark = null;
    function maskOf(id) { var fig = /^fig:/.test(id), i = fig ? +id.slice(4) : L.AREAS.indexOf(id); return [A.now().geo[(fig ? ['d', 'e'] : ['a', 'b', 'c'])[Math.floor(i / 3)]], i % 3]; }
    function flash(id) {
      var n = A.now(); if (!n) return;
      var q0 = maskOf(id), m = q0[0], i = q0[1], c = document.createElement('canvas');
      c.width = m.width; c.height = m.height; c.className = 'rx-lt-mark'; c.setAttribute('aria-hidden', 'true');
      var x = c.getContext('2d'); x.drawImage(m, 0, 0);
      var d = x.getImageData(0, 0, c.width, c.height), q = d.data;
      for (var k = 0; k < q.length; k += 4) { var v = q[k + i]; q[k] = 255; q[k + 1] = 176; q[k + 2] = 32; q[k + 3] = v * 0.62; }
      x.putImageData(d, 0, 0);
      if (mark) mark.remove(); mark = c; A.box.appendChild(c);
      setTimeout(function () { c.classList.add('is-out'); setTimeout(function () { c.remove(); if (mark === c) mark = null; }, 420); }, 900);
    }

    /* ---------- The sun on the photo ---------- */
    var knob = document.createElement('button');
    knob.type = 'button'; knob.className = 'rx-lt-sun'; knob.hidden = true; knob.textContent = 'Sun';
    knob.setAttribute('aria-label', 'Sun. Drag it, or use the arrow keys, to move the light');
    A.box.appendChild(knob);
    var drag = false;
    function place(x, y) { knob.style.left = Math.max(5, Math.min(95, x * 100)) + '%'; knob.style.top = Math.max(4, Math.min(96, y * 100)) + '%'; }
    function sun() { var s = ST.tab === 'lighting' ? sunIn() : null; knob.hidden = !s; if (s) { var w = s.p.place === 'near' ? 'Lamp' : 'Sun'; if (knob.textContent !== w) { knob.textContent = w; knob.setAttribute('aria-label', w + '. Drag it, or use the arrow keys, to move the light'); } } if (s && !drag) place(s.p.sun.x, s.p.sun.y); }
    function setSun(x, y) { x = Math.max(0, Math.min(1, x)); y = Math.max(0, Math.min(1, y)); touch().sun = { x: x, y: y }; place(x, y); }
    knob.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); e.stopPropagation(); drag = true; knob.focus(); try { knob.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } });
    knob.addEventListener('pointermove', function (e) { if (!drag) return; var r = A.box.getBoundingClientRect(); setSun((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); A.draw(true); });
    ['pointerup', 'pointercancel'].forEach(function (t) { knob.addEventListener(t, function () { if (!drag) return; drag = false; done(); tune(); }); });
    knob.addEventListener('click', function (e) { e.stopPropagation(); });
    knob.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], s = d && sunIn(); if (!s) return;
      e.preventDefault(); e.stopPropagation(); var k = e.shiftKey ? 0.1 : 0.02; setSun(s.p.sun.x + d[0] * k, s.p.sun.y + d[1] * k); done(); tune();
    });

    function paint() {
      var n = A.now(), has = !!ST.photo, crowd = n ? n.an.people.filter(function (p) { return p.kind === 'Person'; }).length : 0;
      $('rx-lt-intro').hidden = !!n || S.busy; $('rx-lt-wait').hidden = !S.busy;
      $('rx-lt-go').hidden = !has; $('rx-lt-found').hidden = !n;
      if (!n) {
        if (!has) { $('rx-lt-size').textContent = 'Choose a light to try it on a sample photo, or open your own photo first.'; if (ST.photoKey !== S.key) S.error = ''; }
        else { if (S.key !== ST.photoKey) { S.error = ''; S.key = ST.photoKey; } sizeLine(); }
      } else {
        var seen = n.an.found.slice().sort(function (a, b) { return b.share - a.share; }).map(function (f) { return (f.id === 'person' && crowd > 1 ? crowd + ' people' : f.name).toLowerCase(); });
        $('rx-lt-list').textContent = 'Found ' + (seen.length > 1 ? seen.slice(0, -1).join(', ') + ' and ' + seen[seen.length - 1] : seen[0] || 'the photo') + '. These suit it best:';
      }
      steps(); groups(); cards(); tune(); sun();
    }
    return { paint: paint, sun: sun, read: read, choose: choose, idle: function () { return !S.busy && !S.run && !S.q.length && S.pending == null; } };
  }
  LE.lightingUI = { mount: mount };
})();
