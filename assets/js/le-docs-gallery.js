/* JustEdit documents: the design gallery (PS.docs3.designs), loaded on demand by le-docs-studio.js.
   One row of plain filters, then the designs drawn in the person's own data: "Best for you" first, then Modern, then the
   rest. The design in use is always in sight and marked. A tap tries a design next to the one in use (two pages side by
   side on a laptop; on a phone a full page that is swiped from design to design); the main button names it ("Use Tiles"). */
(function (global) {
  'use strict';

  var LE = global.LE || {}, PS = global.PS, D = LE.docs, R = LE.docsRender, d = global.document;
  if (!PS || !PS.docs3 || !D || !R || !d) return;

  var A = null, G = null, S = null; /* the studio's api, the dialog, what this opening shows */
  function $(s, r) { return (r || G).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || G).querySelectorAll(s)); }
  function st() { return A && A.st(); }
  function wide() { return global.matchMedia ? global.matchMedia('(min-width: 901px)').matches : true; }

  /* filters: [group, the word people see, the tag that also counts] */
  var FILTERS = [['All', 'All'], ['Best', 'Best for you'], ['Modern', 'Modern'], ['Minimal', 'Simple', 'minimal'], ['Bold', 'Bold', 'bold'], ['Corporate', 'Business'], ['Luxury', 'Elegant'], ['Creative', 'Creative', 'playful'], ['Classic', 'Classic', 'classic'], ['Seasonal', 'Holidays']];
  var ORDER = ['Modern', 'Minimal', 'Corporate', 'Bold', 'Luxury', 'Creative', 'Classic', 'Seasonal'];
  var BLURB = { Best: 'Picked for your business and this document', Seasonal: 'Festive, still clear for tax and print', Luxury: 'Marble, velvet, gold and fine serifs', Corporate: 'Clear and confident, for firms and finance', Minimal: 'Quiet type and plenty of white space',
    Creative: 'Studios, architects and makers', Bold: 'Big type and strong colour', Classic: 'Traditional and trusted', Modern: 'New page layouts, each one different' };
  function word(g) { var f = FILTERS.filter(function (x) { return x[0] === g; })[0]; return f ? f[1] : g; }
  function fits(des, g) {
    var f = FILTERS.filter(function (x) { return x[0] === g; })[0];
    return g === 'All' || (g === 'Best' ? S.best.indexOf(des.id) >= 0 : des.group === g || !!(f && f[2] && des.tags && des.tags.indexOf(f[2]) >= 0));
  }

  /* ---------- drawing: one design at a time, each in small turns (R.quietTurn: never while a finger scrolls or swipes).
     What the person looks at goes first, a card that has scrolled away is dropped from the queue, and each design is laid
     out once while the gallery is open. Pages are canvases, so a new font never lays out the drawn ones again. ---------- */
  function ask(el, id, width, first) { /* first: 2 the page being looked at, 1 its neighbours, 0 a card */
    if (el.getAttribute('data-shows') === id) return;
    el.setAttribute('data-shows', id);
    S.queue = S.queue.filter(function (q) { return q.el !== el; });
    S.queue.push({ el: el, id: id, width: width, first: first || 0 });
    work();
  }
  function unask(el) { /* scrolled away before it was drawn */
    var n = S.queue.length;
    S.queue = S.queue.filter(function (q) { return q.el !== el; });
    if (S.queue.length < n) el.removeAttribute('data-shows');
  }
  function empty(el) { var c = $('canvas', el); if (c) { c.width = c.height = 0; } el.removeAttribute('data-shows'); el.classList.remove('is-drawn'); el.innerHTML = '<span class="skel"></span>'; }
  function work() {
    var s = S; if (s.busy) return;
    s.busy = true;
    R.drawReady().then(function next() {
      if (s !== S) return;
      var q = null; s.queue.forEach(function (x) { if (!q || x.first > q.first) q = x; });
      if (!q) { s.busy = false; return; }
      s.queue.splice(s.queue.indexOf(q), 1);
      if (!q.el.isConnected) { next(); return; }
      pageOf(s, q.id).then(function (p) { return R.quietTurn().then(function () { return p; }); }).then(function (p) {
        if (s !== S || !p || !q.el.isConnected || q.el.getAttribute('data-shows') !== q.id) return null;
        var cv = d.createElement('canvas');
        return R.paint(p, cv, { width: q.width, label: R.design(q.id).name + ' design', turn: R.quietTurn }).then(function () {
          if (s !== S || q.el.getAttribute('data-shows') !== q.id) { cv.width = cv.height = 0; return; }
          var was = $('canvas', q.el); if (was) was.width = was.height = 0;
          q.el.textContent = ''; q.el.appendChild(cv); q.el.classList.add('is-drawn');
          if (q.el.parentNode.classList.contains('pdm-card')) G.setAttribute('data-drawn', String(++s.drawn));
        });
      }).catch(function () {}).then(next);
    });
  }
  function pageOf(s, id) {
    if (s.pages[id]) return Promise.resolve(s.pages[id]);
    var doc = D.clone(s.base); doc.design = id;
    return R.layout(doc, { single: true, turn: R.quietTurn }).then(function (res) { return (s.pages[id] = res.pages[0]); });
  }

  function build() {
    G = A.h('div', 'pdm-gallery', '', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pdm-gal-title', hidden: '' });
    G.innerHTML = '<div class="pdm-gal-head"><h3 id="pdm-gal-title">Choose a design</h3><div class="pdm-gal-chips" role="group" aria-label="Show"></div><button type="button" class="btn btn-ghost pdm-gal-x">' + A.ic('x') + '<span>Close</span></button></div>' +
      '<div class="pdm-gal-grid" role="list"></div>' +
      '<aside class="pdm-gal-pane" aria-label="The design you are looking at"></aside>' +
      '<button type="button" class="pdm-gal-bar"></button>';
    A.W().appendChild(G);
    $('.pdm-gal-x').addEventListener('click', close);
    $('.pdm-gal-bar').addEventListener('click', function () { if (S) view(st().doc.design); });
    G.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if ($('.pdm-gal-view')) endView(); else close();
    });
    var chips = $('.pdm-gal-chips');
    FILTERS.forEach(function (f) { chips.appendChild(A.btn('pdm-chip', A.esc(f[1]), function (e) { filter(f[0]); var b = e.currentTarget; if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }, { 'data-g': f[0], 'data-le-help': 'docs-gallery-' + f[0].toLowerCase() })); });
  }
  function filter(g) {
    S.filter = g;
    $$('.pdm-gal-chips .pdm-chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-g') === g)); });
    $$('.pdm-card').forEach(function (c) { c.hidden = !fits(R.design(c.getAttribute('data-design')), g); });
    $$('.pdm-shelf-h').forEach(function (x) { x.hidden = g !== 'All'; });
    $('.pdm-gal-grid').scrollTop = 0;
  }

  function open(api) {
    A = api;
    if (!st()) return;
    if (!G || !G.isConnected) build();
    stopWatching();
    var doc = st().doc, base = D.clone(doc);
    base.sampleMark = false;
    if (!base.seller.name) { var smp = D.sample(base.kind, base.country); base.seller = smp.seller; base.buyer = base.buyer.name ? base.buyer : smp.buyer; if (!base.items.some(function (x) { return x.description; })) base.items = smp.items; }
    var season = R.seasonOn(global.LE_DOCS_TODAY); /* mid-November to early January by this device's date */
    S = { base: base, pages: {}, queue: [], busy: false, best: LE.docsModern ? LE.docsModern.best(doc) : [], filter: 'All', from: d.activeElement, drawn: 0 };
    G.setAttribute('data-shelf', season ? 'on' : 'off');
    G.setAttribute('data-drawn', '0');
    /* each design has one card: the best for this person, then (in season) the holidays, then the groups */
    var shelves = [['Best', S.best.map(function (id) { return R.design(id); })]];
    (season ? ['Seasonal'].concat(ORDER.filter(function (g) { return g !== 'Seasonal'; })) : ORDER).forEach(function (g) {
      var list = R.DESIGNS.filter(function (x) { return x.group === g && S.best.indexOf(x.id) < 0; });
      var rank = function (x) { return x.modern ? 0 : x.premium ? 1 : 2; };
      shelves.push([g, list.filter(function (x) { return rank(x) === 0; }).concat(list.filter(function (x) { return rank(x) === 1; }), list.filter(function (x) { return rank(x) === 2; }))]);
    });
    var grid = $('.pdm-gal-grid');
    grid.innerHTML = '';
    var cards = [];
    shelves.forEach(function (sh) {
      if (!sh[1].length) return;
      var g = sh[0], now = g === 'Seasonal' && season;
      grid.appendChild(A.h('h4', 'pdm-shelf-h', A.esc(now ? 'Season’s designs' : word(g)) + ' <small>' + A.esc(BLURB[g] || '') + '</small>', { 'data-shelf': now ? 'seasonal' : g === 'Best' ? 'best' : 'group-' + g.toLowerCase(), 'data-le-help': now ? 'docs-shelf' : null }));
      sh[1].forEach(function (des) {
        var c = A.btn('pdm-card', '<span class="pdm-card-pv"><span class="skel"></span></span><span class="pdm-card-name"><strong>' + A.esc(des.name) + '</strong><em class="pdm-card-on"></em></span>', function () { if (wide()) attempt(des.id); else view(des.id); },
          { 'data-design': des.id, 'data-group': des.group, role: 'listitem', 'data-le-help': 'docs-design-' + des.id });
        c.addEventListener('dblclick', function () { if (wide()) use(des.id); });
        grid.appendChild(c); cards.push(c);
      });
    });
    mark();
    G.hidden = false;
    /* covered by the gallery: not laid out again for every new font */
    S.under = $$('.pdm-body', A.W()).map(function (b) { var t = b.scrollTop; b.classList.add('is-under'); return [b, t]; });
    filter('All');
    attempt(doc.design);
    S.io = watch(cards, grid);
    $('.pdm-gal-x').focus({ preventScroll: true });
    if (global.LEHelp && LEHelp.scan) try { LEHelp.scan(G); } catch (e) {}
  }
  function watch(cards, root) {
    var w = 0, pv = function (c) { return $('.pdm-card-pv', c); };
    var draw = function (c) { if (!w) w = pv(c).clientWidth || 220; ask(pv(c), c.getAttribute('data-design'), w, 0); };
    if (!global.IntersectionObserver) { cards.forEach(draw); return null; }
    var near = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) draw(e.target); else if (S) unask(pv(e.target)); }); }, { root: root, rootMargin: '300px' });
    /* a few screens away the picture is let go; coming back only paints it again */
    var far = new IntersectionObserver(function (es) { es.forEach(function (e) { var x = pv(e.target); if (!e.isIntersecting && x.classList.contains('is-drawn')) empty(x); }); }, { root: root, rootMargin: '2400px' });
    cards.forEach(function (c) { near.observe(c); far.observe(c); });
    return { disconnect: function () { near.disconnect(); far.disconnect(); } };
  }
  /* the design in use: its card, and the bar at the foot of a phone */
  function mark() {
    var id = st().doc.design, bar = $('.pdm-gal-bar');
    $$('.pdm-card').forEach(function (c) { var on = c.getAttribute('data-design') === id; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); $('.pdm-card-on', c).innerHTML = on ? A.ic('check') + 'In use' : ''; });
    bar.innerHTML = '<span class="pdm-gal-thumb"></span><span class="pdm-gal-bar-t"><small>In use now</small><strong>' + A.esc(R.design(id).name) + '</strong></span>' + A.ic('chevron');
    if (!wide()) ask($('.pdm-gal-thumb'), id, 34, 0);
  }

  /* ---------- a laptop: the design in use beside the one being tried ---------- */
  function sheet(id, cap, cls) { return '<figure class="pdm-try ' + cls + '"><figcaption>' + A.esc(cap) + '</figcaption><span class="pdm-try-pv" data-id="' + id + '"><span class="skel"></span></span></figure>'; }
  function attempt(id) {
    var cur = st().doc.design, pane = $('.pdm-gal-pane'), des = R.design(id), same = id === cur;
    S.tried = id;
    $$('.pdm-card').forEach(function (c) { c.classList.toggle('is-try', !same && c.getAttribute('data-design') === id); });
    pane.setAttribute('data-tried', id);
    pane.innerHTML = '<div class="pdm-try-row' + (same ? ' is-one' : '') + '">' + (same ? '' : sheet(cur, 'Now: ' + R.design(cur).name, 'is-before')) + sheet(id, same ? 'In use now' : 'New: ' + des.name, 'is-after') + '</div>' +
      '<div class="pdm-try-text"><h4>' + A.esc(des.name) + '</h4><p>' + A.esc(des.hint || '') + '</p></div>';
    var acts = A.h('div', 'pdm-try-acts');
    if (same) acts.appendChild(A.h('p', 'pdm-try-tip', 'Tap a design to see it beside this one.'));
    else acts.appendChild(A.btn('btn', 'Keep ' + A.esc(R.design(cur).name), function () { attempt(cur); }, { 'data-act': 'gal-keep' }));
    acts.appendChild(A.btn('btn btn-primary', same ? 'Keep ' + A.esc(des.name) : 'Use ' + A.esc(des.name), function () { use(id); }, { 'data-act': 'gal-use' }));
    pane.appendChild(acts);
    if (wide()) $$('.pdm-try-pv', pane).forEach(function (el) { ask(el, el.getAttribute('data-id'), el.clientWidth || 360, 2); });
  }
  function use(id) {
    var s = st(); if (!s) return;
    var des = R.design(id), was = s.doc.design;
    close();
    if (was === id) return;
    s.doc.design = id;
    if (des.group === 'Seasonal' && s.doc.greeting == null) s.doc.greeting = true;
    A.changed(true);
  }

  /* ---------- a phone: one page at a time, swiped from design to design ---------- */
  function view(id) {
    endView(true);
    var ids = $$('.pdm-card').filter(function (c) { return !c.hidden; }).map(function (c) { return c.getAttribute('data-design'); });
    if (ids.indexOf(id) < 0) ids.unshift(id);
    var cur = st().doc.design, v = A.h('div', 'pdm-gal-view');
    v.innerHTML = '<div class="pdm-gv-head"></div><div class="pdm-gv-track" tabindex="-1">' + ids.map(function (x) { return '<div class="pdm-gv-slide" data-id="' + x + '"><span class="pdm-gv-pv"><span class="skel"></span></span></div>'; }).join('') + '</div>' +
      '<div class="pdm-gv-foot"><div class="pdm-gv-text" aria-live="polite"><strong></strong><small></small></div><div class="pdm-gv-acts"></div></div>';
    var head = $('.pdm-gv-head', v), track = $('.pdm-gv-track', v), slides = $$('.pdm-gv-slide', v), i = ids.indexOf(id), w = 1, pw = 300, tick = 0, mine = false;
    head.appendChild(A.btn('btn btn-ghost', A.ic('back') + '<span>All designs</span>', function () { endView(); }, { 'data-act': 'gal-back' }));
    head.appendChild(A.h('span', 'pdm-gv-n', ''));
    var cmp = A.btn('btn btn-sm pdm-gv-cmp', '', function () { mine = !mine; show(); }, { 'data-act': 'gal-compare' });
    head.appendChild(cmp);
    var acts = $('.pdm-gv-acts', v), step = function (n) { return function () { var to = Math.max(0, Math.min(ids.length - 1, i + n)); track.scrollTo({ left: to * w, behavior: calm() ? 'auto' : 'smooth' }); }; };
    var prev = A.btn('ps-ib', A.ic('back'), step(-1), { 'aria-label': 'Previous design', 'data-act': 'gal-prev' }), next = A.btn('ps-ib', A.ic('chevron'), step(1), { 'aria-label': 'Next design', 'data-act': 'gal-next' });
    var go = A.btn('btn btn-primary', '', function () { use(ids[i]); }, { 'data-act': 'gal-use' });
    acts.appendChild(prev); acts.appendChild(go); acts.appendChild(next);
    function show() {
      var des = R.design(ids[i]), same = des.id === cur;
      if (same) mine = false;
      v.setAttribute('data-shown', des.id);
      $('.pdm-gv-n', v).textContent = (i + 1) + ' of ' + ids.length;
      $('.pdm-gv-text strong', v).textContent = mine ? 'Yours now: ' + R.design(cur).name : des.name;
      $('.pdm-gv-text small', v).textContent = mine ? 'Tap “Show new” to go back to ' + des.name + '.' : same ? 'This is the design in use.' : des.hint || '';
      go.textContent = (same ? 'Keep ' : 'Use ') + des.name; /* always names what it does, also while yours is shown */
      cmp.textContent = mine ? 'Show new' : 'Show mine'; cmp.setAttribute('aria-pressed', String(mine)); cmp.style.visibility = same ? 'hidden' : '';
      prev.disabled = i === 0; next.disabled = i === ids.length - 1;
      /* the page in view and its neighbours are drawn; the ones far away are let go */
      slides.forEach(function (sl, k) {
        var pv = $('.pdm-gv-pv', sl), far = Math.abs(k - i);
        if (far <= 1) ask(pv, k === i && mine ? cur : ids[k], pw, far ? 1 : 2);
        else { unask(pv); if (far > 2 && pv.classList.contains('is-drawn')) empty(pv); }
      });
    }
    G.appendChild(v);
    var size = function () { w = track.clientWidth || 1; pw = $('.pdm-gv-pv', slides[i]).clientWidth || pw; track.scrollLeft = i * w; };
    size(); show();
    track.addEventListener('scroll', function () {
      if (tick) return;
      tick = global.requestAnimationFrame(function () { tick = 0; var k = Math.max(0, Math.min(ids.length - 1, Math.round(track.scrollLeft / w))); if (k !== i) { i = k; mine = false; show(); } });
    }, { passive: true });
    v.__size = size; global.addEventListener('resize', size);
    v.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') step(-1)(); else if (e.key === 'ArrowRight') step(1)(); });
    go.focus({ preventScroll: true });
  }
  function calm() { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function endView(quiet) {
    var v = G && $('.pdm-gal-view'); if (!v) return;
    global.removeEventListener('resize', v.__size);
    var id = v.getAttribute('data-shown');
    v.remove();
    if (!quiet) { var c = $$('.pdm-card').filter(function (x) { return x.getAttribute('data-design') === id; })[0]; if (c && !c.hidden) { c.scrollIntoView({ block: 'nearest' }); c.focus({ preventScroll: true }); } }
  }

  function stopWatching() { if (S && S.io) S.io.disconnect(); }
  function close() {
    if (!G || G.hidden) return;
    endView(true); stopWatching();
    var back = S && S.from;
    ((S && S.under) || []).forEach(function (x) { x[0].classList.remove('is-under'); x[0].scrollTop = x[1]; });
    S = null;
    G.hidden = true;
    $('.pdm-gal-grid').innerHTML = ''; $('.pdm-gal-pane').innerHTML = ''; /* ninety drawn pages are let go */
    var b = back && back.isConnected ? back : $('[data-act="gallery"]', A.W()); if (b) b.focus();
  }

  PS.docs3.designs = { open: open, close: close, version: 1 };
})(window);
