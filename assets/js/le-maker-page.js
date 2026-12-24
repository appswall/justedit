/* JustEdit: the pages of the makers and the business documents (scripts/build-maker-pages.js, docs/SITE.md "Maker pages").
   The wall's filters, the hero's Pause, and "type your name": the real maker draws the name on three designs. Nothing of the
   maker downloads until the person first uses the box. The name never goes into an address: a maker keeps it as "what you
   typed last time" (LE.profile.remember, the same place the form itself uses), a document takes it from sessionStorage.
   A new tab does not get this tab's sessionStorage, so for one the name also waits a moment in localStorage. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, ROOT = root.getAttribute('data-root') || '../';
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }

  /* ---------- Hero: Pause, kept for the whole site like the home page's ---------- */
  (function () {
    var b = $('[data-mp-pause]');
    if (!b || !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var KEY = 'le-home-still', still = false;
    try { still = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage blocked */ }
    function paint() { root.classList.toggle('lh-still', still); b.lastChild.textContent = still ? 'Play' : 'Pause'; b.setAttribute('aria-label', (still ? 'Play' : 'Pause') + ' the moving designs'); $('path', b).setAttribute('d', still ? 'M8 5.5v13l10-6.5z' : 'M9 5v14M15 5v14'); }
    b.removeAttribute('aria-pressed');
    b.addEventListener('click', function () { still = !still; try { if (still) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) { /* this page only */ } paint(); });
    paint(); b.hidden = false;
  })();

  /* ---------- The wall ---------- */
  (function () {
    var wall = $('[data-mp-wall]'), chips = $('[data-mp-chips]'), all = $('[data-mp-all]'), grid = $('#mp-grid'), say = $('[data-mp-count]');
    if (!wall || !grid) return;
    var cut = grid.classList.contains('is-cut'), items = $$('li', grid);
    if (all) {
      all.hidden = false;
      all.addEventListener('click', function () {
        cut = false; grid.classList.remove('is-cut'); all.hidden = true;
        var a = $('a', items[12]); if (a) a.focus({ preventScroll: true });
        say.textContent = 'Showing all ' + items.length + ' designs';
      });
    }
    if (!chips) return;
    chips.hidden = false;
    chips.addEventListener('click', function (e) {
      var b = e.target.closest('.mp-chip'); if (!b) return;
      var tag = b.getAttribute('data-tag'), n = 0;
      $$('.mp-chip', chips).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      grid.classList.toggle('is-cut', cut && !tag);
      items.forEach(function (li) { var on = !tag || (' ' + li.getAttribute('data-t') + ' ').indexOf(' ' + tag + ' ') >= 0; li.hidden = !on; if (on) n++; });
      if (all) all.hidden = !cut || !!tag;
      say.textContent = 'Showing ' + (cut && !tag ? 12 : n) + ' designs';
    });
  })();

  /* ---------- Type your name ---------- */
  var box = $('[data-mp-try]');
  if (!box) return;
  var T = JSON.parse($('[data-mp-data]', box).textContent), input = $('#mp-name'), note = $('[data-mp-say]', box), slots = $$('.mp-slot', box);
  var STAY = 'It stays on this device.', job = null, typed = false, timer = 0, turn = 0, at = 0, photos = {};
  function say(s) { if (note.textContent !== s) note.textContent = s; }
  function name() { return input.value.replace(/\s+/g, ' ').trim(); }
  function script(f) {
    return new Promise(function (ok, no) { var s = d.createElement('script'); s.src = /\//.test(f) ? f : ROOT + 'assets/js/' + f; s.async = false; s.onload = ok; s.onerror = function () { s.remove(); no(new Error(f)); }; d.head.appendChild(s); });
  }
  function rest() { return new Promise(function (ok) { setTimeout(ok, 0); }); }
  var FILES = T.make ? ['le-engine.js', 'le-objects.js', 'le-fonts.js', 'le-fonts-originals.js', 'le-assets.js', 'le-makers.js', 'le-profile.js']
    : ['le-fonts.js', 'le-fonts-originals.js', 'le-docs-core.js', 'le-docs-render.js'];
  function load() {
    if (job) return job;
    /* the documents need only a loader from the studio's own files (le-objects.js sets the same one) */
    var LE = window.LE = window.LE || {}, got = {};
    if (!T.make && !LE.lazy) LE.lazy = function (u) { u = String(u); return got[u] || (got[u] = script(u)); };
    job = Promise.all(FILES.map(script)).then(function () {
      return T.make ? LE.makers.ready([T.make]) : LE.docsRender.designsReady().then(function () { return LE.docsRender.drawReady(); });
    }).then(function () { own(); });
    job.catch(function () { job = null; });
    return job;
  }
  /* A business already set up on this device fills the maker's form first, so the box shows the same name. */
  function own() {
    if (typed || !T.make || !LE.profile || !LE.profile.forMaker) return;
    var v = (LE.profile.forMaker(LE.makers.get(T.make)) || {})[T.key];
    if (typeof v === 'string' && v && !input.value) { input.value = v; say('From your business details on this device.'); later(0); }
  }

  /* The sample photos some designs show, as the maker's form loads them. */
  function photo(id) {
    if (photos[id]) return photos[id];
    var url = /^sample:/.test(id) ? Promise.resolve(ROOT + 'assets/photos/collage/' + id.slice(7).replace(/[^\w-]/g, '') + '.jpg')
      : LE.lazy(ROOT + 'assets/js/le-stock-local.js').then(function () { return LE.stockLocal.load(); }).then(function () { return LE.stockLocal.resolve(id.replace(/^stock:([\w-]+)\.(\d+)$/, 'stock:$1#$2')); }).then(function (r) { var f = typeof r === 'string' ? r : r && (r.url || r.src || r.file); return f && (/^(https?:|blob:|data:|\/)/.test(f) ? f : ROOT + String(f).replace(/^\.?\//, '')); });
    photos[id] = url.then(function (u) { return fetch(u); }).then(function (r) { if (!r.ok) throw new Error('photo'); return r.blob(); }).then(createImageBitmap).then(function (bm) {
      var c = d.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); bm.close(); return c;
    }).catch(function () { return null; });
    return photos[id];
  }
  function drawMaker(style, words, px) {
    var M = LE.makers, m = M.get(T.make), v = JSON.parse(JSON.stringify(m.sample.values || {})), by = m.sample.styles && m.sample.styles[style], want = [], images = {};
    if (by) Object.keys(by).forEach(function (k) { if (by[k] == null) delete v[k]; else v[k] = by[k]; });
    v[T.key] = words;
    m.inputs.forEach(function (i) { if (/^photos?$/.test(i.type) && v[i.key]) want = want.concat(v[i.key]); });
    return Promise.all(want.map(function (id) { return photo(id).then(function (c) { if (c) images[id] = c; }); })).then(function () {
      return M.build(T.make, v, { images: images, style: style, size: T.size });
    }).then(rest0).then(function (out) { return M.renderPage(out.pages[0], { images: images, maxEdge: px, finished: true }); });
  }
  function rest0(x) { return rest().then(function () { return x; }); }
  function drawDoc(style, words, px) {
    var D = LE.docs, R = LE.docsRender, doc = D.sample(T.doc, T.country || country());
    doc.design = style; doc.sampleMark = false;
    if (T.doc === 'rent-receipt') { doc.rent.landlord = words; doc.sign.name = words; }
    doc.seller = Object.assign({}, doc.seller, { name: words });
    return R.layout(doc, { single: true, turn: R.quietTurn }).then(function (res) {
      var cv = d.createElement('canvas');
      return R.paint(res.pages[0], cv, { width: px, label: style, turn: R.quietTurn }).then(function () { return cv; });
    });
  }
  function country() {
    var p = LE.docs.store.prefs().country, c = p && LE.docs.COUNTRIES[p] ? p : LE.docs.suggestCountry();
    return LE.docs.kindsFor(c).indexOf(T.doc) >= 0 ? c : 'US';
  }
  function clear(slot) {
    slot.classList.remove('is-in');
    $$('canvas', slot).forEach(function (c) { c.width = c.height = 0; c.remove(); });
  }
  function show(slot, cv) {
    clear(slot);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', name() + ' on the ' + $('b', slot).textContent + ' design');
    $('.mp-paper', slot).appendChild(cv);
    void cv.offsetWidth;
    slot.classList.add('is-in');
  }
  function draw() {
    var me = ++turn, words = name();
    if (!words) { slots.forEach(clear); say(STAY); return; }
    say(window.LE && LE.makers || window.LE && LE.docsRender ? 'Drawing it now.' : 'Getting the maker ready.');
    load().then(function () {
      var wide = 0, bad = 0;
      slots.forEach(function (s) { wide = Math.max(wide, $('.mp-paper', s).clientWidth); });
      var img = $('img', slots[0]), k = Math.min(2, window.devicePixelRatio || 1), w = Math.min(880, Math.round(wide * k)), edge = Math.round(w * Math.max(1, img.height ? img.getAttribute('height') / img.getAttribute('width') : 1));
      /* one design at a time; a newer name drops what is left of the older one */
      return slots.reduce(function (p, slot) {
        return p.then(rest).then(function () {
          if (me !== turn) return null;
          var style = slot.getAttribute('data-style');
          return (T.make ? drawMaker(style, words, edge) : drawDoc(style, words, w)).then(function (cv) {
            if (me !== turn) { cv.width = cv.height = 0; return; }
            show(slot, cv);
          }, function () { bad++; });
        });
      }, Promise.resolve()).then(function () { if (me === turn) say(bad === slots.length ? 'That did not draw. The maker itself still works: pick a design.' : 'Here it is. Pick one and it goes with you.'); });
    }, function () { if (me === turn) say('The maker did not download. Check your connection and try again.'); });
  }
  function later(ms) { clearTimeout(timer); timer = setTimeout(draw, ms); }
  input.addEventListener('focus', function () { load().catch(function () {}); }, { once: true });
  input.addEventListener('input', function () { typed = true; later(420); });
  $('[data-mp-form]', box).addEventListener('submit', function (e) { e.preventDefault(); if (!name()) { input.focus(); say('Type a name first.'); return; } input.blur(); later(0); });
  var more = $('[data-mp-next]', box);
  if (more) more.addEventListener('click', function () {
    at = (at + 3) % T.styles.length;
    slots.forEach(function (s, i) {
      var x = T.styles[(at + i) % T.styles.length], a = $('.mp-slot-use', s);
      clear(s); s.setAttribute('data-style', x[0]);
      $('img', s).src = '../' + x[2]; $('b', a).textContent = x[1]; a.href = '../' + T.link + x[0];
    });
    if (name()) later(0);
  });

  /* The name goes along with any link to this maker on the page. */
  function carry(e) {
    var w = name();
    if (!w || !typed) return;
    /* opening in a new tab (Ctrl, Cmd or Shift click, middle button, the right-click menu): read once, within two minutes */
    var away = e.type !== 'click' || e.ctrlKey || e.metaKey || e.shiftKey;
    function hand(key, value) { sessionStorage.setItem(key, value); if (away) localStorage.setItem(key, JSON.stringify({ v: value, at: Date.now() })); }
    try {
      if (T.make) {
        if (!window.LE || !LE.profile || !LE.profile.remember) return;
        var one = {}, was = (LE.profile.recent('maker.' + T.make, 1) || [])[0] || {};
        one[T.key] = w;
        LE.profile.remember('maker.' + T.make, Object.assign({}, was, one));
        hand('le-maker-typed.' + T.make, T.key);   /* before the saved profile, in this visit */
      } else hand('le-docs-name', w);
    } catch (e) { /* storage blocked: the maker opens with its sample */ }
  }
  var path = T.make ? 'make=' + T.make : 'panel=documents';
  ['click', 'auxclick', 'contextmenu'].forEach(function (t) {
    d.addEventListener(t, function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a && a.getAttribute('href').indexOf(path) >= 0) carry(e); }, true);
  });
})();
