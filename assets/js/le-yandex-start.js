/* Yandex Games build: the pre-start screen (assets/css/le-yandex-start.css; linked by scripts/build-yandex.js).
   What happens when the game opens:
     1. This layer shows at once behind a splash: the clean start screen (four icons: Open a photo, Pick a size, Remove a
        background, Custom size; the designs kept on this device) and the inspiration feed at half height.
     2. The splash counts the start screen and the feed (designs database + gallery index + the first feed previews), in
        the form 14/26 · 54%. When they are ready, the splash hides and LE_YANDEX_START.feedReady resolves;
        assets/js/le-yandex.js calls LoadingAPI.ready() and GameplayAPI.start().
     3. The studio's styles and scripts (window.LE_YA_CSS, window.LE_YA_SCRIPTS) load behind the layer. The feed comes
        first: no studio file starts before the start screen is ready, and no new file starts while the feed scrolls.
     4. Choosing an icon, a feed preview or a saved design before the studio is ready shows the same splash with the
        studio progress (files and percent). When the studio has booted, the template (or layout) progress shows in the
        same card, then the layer closes and the choice opens.
     5. With no choice the layer stays until the person closes the feed. The start screen is the main page: the studio's
        own home is not shown in this build.
   scripts/build-yandex.js writes the two lists; without them this file does nothing. */
(function (global) {
  'use strict';
  var d = global.document;
  if (!global.LE_YANDEX || !global.LE_YA_SCRIPTS) return;

  var CSS_LIST = global.LE_YA_CSS || [];
  var SCRIPT_LIST = global.LE_YA_SCRIPTS || [];
  var TOTAL = CSS_LIST.length + SCRIPT_LIST.length;
  var ROOT = (d.documentElement.getAttribute('data-root') || './').replace(/\/?$/, '/');
  var READY_N = 12;   /* the feed previews that must be drawn before the game reports ready */
  var ID = /^[a-z0-9][a-z0-9-]{1,63}$/;
  var BG = /^[0-9a-f]{6}\.[0-9a-f]{6}$/;

  var TXT = {
    en: {
      brand: 'Ideas for creativity', create: 'Create', open: 'Open a photo', sizes: 'Pick a size',
      cutout: 'Remove a background', custom: 'Custom size', font: 'Create font', designs: 'History',
      templates: 'Templates', makers: 'Builders',
      justNow: 'Just now', yday: 'Yesterday',
      minAgo: function (n) { return n + ' min ago'; }, hAgo: function (n) { return n + ' h ago'; }, dAgo: function (n) { return n + ' d ago'; },
      loading: 'Loading…', opening: 'Opening the editor…', preparing: 'Finishing the studio…',
      template: 'Opening the template…', layout: 'Opening the layout…',
      count: function (n, t, p) { return n + '/' + t + ' · ' + p + '%'; },
      fail: 'The editor did not open. Check your connection and try again.'
    },
    ru: {
      brand: 'Идеи для творчества', create: 'Создать', open: 'Открыть фото', sizes: 'Выбрать размер',
      cutout: 'Удалить фон', custom: 'Свой размер', font: 'Создать шрифт', designs: 'История',
      templates: 'Шаблоны', makers: 'Конструкторы',
      justNow: 'Только что', yday: 'Вчера',
      minAgo: function (n) { return n + ' мин назад'; }, hAgo: function (n) { return n + ' ч назад'; }, dAgo: function (n) { return n + ' дн. назад'; },
      loading: 'Загрузка…', opening: 'Открываем редактор…', preparing: 'Завершаем загрузку студии…',
      template: 'Открываем шаблон…', layout: 'Открываем макет…',
      count: function (n, t, p) { return n + '/' + t + ' · ' + p + '%'; },
      fail: 'Редактор не открылся. Проверьте соединение и попробуйте ещё раз.'
    }
  };
  /* le-i18n sets its language once its dictionary has loaded, which can be after this layer is drawn: the saved choice
     or the browser language answers first, and a later language change redraws the words (retranslate). */
  function lang() {
    try { var x = global.LE && global.LE.i18n; if (x && x.lang && x.lang() !== 'en') return x.lang(); } catch (e) {}
    var c = '';
    try { c = global.localStorage.getItem('le-lang') || ''; } catch (e) {}
    if (!c) {
      var n = global.navigator || {}, l = (n.languages && n.languages.length) ? n.languages : [n.language || ''];
      for (var i = 0; i < l.length; i++) {
        var v = String(l[i] || '').toLowerCase().split('-')[0];
        if (v === 'ru' || v === 'be' || v === 'kk' || v === 'uk' || v === 'uz') { c = 'ru'; break; }
        if (v === 'en') { c = 'en'; break; }
      }
    }
    return c || 'en';
  }
  function T() { return lang().indexOf('ru') === 0 ? TXT.ru : TXT.en; }
  /* How long ago a design was made: "5 min ago" / "5 мин назад", then a date after a week. */
  function ago(ts) {
    ts = Number(ts) || 0;
    if (!ts) return '';
    var t = T(), s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return t.justNow;
    var m = Math.floor(s / 60); if (m < 60) return t.minAgo(m);
    var h = Math.floor(m / 60); if (h < 24) return t.hAgo(h);
    var dd = Math.floor(h / 24); if (dd === 1) return t.yday;
    if (dd < 7) return t.dAgo(dd);
    try { return new Date(ts).toLocaleDateString(lang().indexOf('ru') === 0 ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return t.dAgo(dd); }
  }
  function ic(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }
  var IC = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>',
    size: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 9.5h17M9.5 9.5v11"/>',
    cut: '<circle cx="12" cy="9" r="3.2"/><path d="M5.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M3 3h3M3 3v3M21 3h-3M21 3v3M3 21h3M3 21v-3M21 21h-3M21 21v-3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    font: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'
  };

  var S = {
    built: false, loaded: 0, failed: 0, done: false, studioReady: false, bootFailed: false, pending: null,
    stage: 'init', initLoaded: 0, initTotal: 0, firstBatch: 0,
    scrolling: 0, feedClosed: false, sheet: 'half', hidden: false, pick: null, ptTitle: null, totop: 0
  };
  var resolveFeed, feedSettled = false, resolveLoaded;
  var feedReady = new Promise(function (res) { resolveFeed = res; });
  var studioLoaded = new Promise(function (res) { resolveLoaded = res; });
  function settleFeed() { if (feedSettled) return; feedSettled = true; try { resolveFeed(); } catch (e) {} }
  /* One part of the start screen or the feed is ready (designs, gallery index, one first-batch preview). */
  function initOne() {
    S.initLoaded++;
    if (S.stage === 'init' && !S.pending && progEl && !progEl.hidden) updateProgress();
    if (S.initTotal && S.initLoaded >= S.initTotal) settleFeed();
  }

  global.LE_YANDEX_START = {
    feedReady: feedReady,
    studioLoaded: studioLoaded,
    active: function () { return S.built && !S.hidden; },
    reopen: reopen,
    studioReady: studioReady,
    state: function () { return { loaded: S.loaded, total: TOTAL, failed: S.failed, done: S.done, studioReady: S.studioReady, pending: S.pending ? S.pending.type : null, hidden: S.hidden }; }
  };

  var overlay, feedEl, sheetEl, headEl, bodyEl, panelEl, gridEl, designsGridEl, makersGridEl, progEl, pbarEl, fileEl, dsecEl, drowEl, totopEl;
  var cols = [], colH = [], colW = 160, order = [], oix = 0, shown = 0;

  /* ---------- Build the layer ---------- */
  function build() {
    var t = T();
    overlay = d.createElement('div');
    overlay.className = 'lys';
    overlay.id = 'le-ys';
    overlay.innerHTML =
      '<div class="lys-home"><div class="lys-inner">' +
        '<div class="lys-starts" role="group">' +
          '<button type="button" class="lys-start is-primary" data-a="open"><span class="lys-start-ic">' + ic(IC.photo) + '</span><b>' + t.open + '</b></button>' +
          '<button type="button" class="lys-start" data-a="sizes"><span class="lys-start-ic">' + ic(IC.size) + '</span><b>' + t.sizes + '</b></button>' +
          '<button type="button" class="lys-start" data-a="cutout"><span class="lys-start-ic">' + ic(IC.cut) + '</span><b>' + t.cutout + '</b></button>' +
          '<button type="button" class="lys-start" data-a="custom"><span class="lys-start-ic">' + ic(IC.plus) + '</span><b>' + t.custom + '</b></button>' +
          '<button type="button" class="lys-start" data-a="font"><span class="lys-start-ic">' + ic(IC.font) + '</span><b>' + t.font + '</b></button>' +
        '</div>' +
        '<section class="lys-designs" hidden><h2>' + t.designs + '</h2><div class="lys-drow"></div></section>' +
      '</div></div>' +
      '<div class="lys-feed"><div class="lys-sheet" role="dialog" aria-label="' + t.brand + '">' +
        '<header class="lys-head"><span class="lys-grip" aria-hidden="true"></span></header>' +
        '<nav class="lys-panel" aria-label="' + t.brand + '">' +
          '<button type="button" class="lys-panel-btn lys-theme" data-lys-theme aria-label="Theme">' + ic('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>') + '</button>' +
          '<button type="button" class="lys-tab is-on" data-lystab="templates"><span class="lys-tab-ic">' + ic(IC.size) + '</span><span class="lys-tab-label">' + t.templates + '</span></button>' +
          '<button type="button" class="lys-tab" data-lystab="makers"><span class="lys-tab-ic">' + ic(IC.photo) + '</span><span class="lys-tab-label">' + t.makers + '</span></button>' +
        '</nav>' +
        '<div class="lys-body">' +
          '<div class="lys-grid" data-lystab="templates"></div>' +
          '<div class="lys-grid" data-lystab="designs" hidden></div>' +
          '<div class="lys-grid" data-lystab="makers" hidden></div>' +
        '</div>' +
        '<button type="button" class="lys-totop" hidden aria-label="Top">' + ic('<path d="M12 19V5M5 12l7-7 7 7"/>') + '</button>' +
      '</div></div>' +
      '<div class="lys-progress" hidden><div class="lys-pbar" role="progressbar" aria-label="' + t.loading + '"><i class="lys-pfill"></i><b class="lys-prun"></b></div></div>' +
      '<input type="file" accept="image/*,.heic,.heif" multiple hidden>';
    d.body.appendChild(overlay);
    feedEl = overlay.querySelector('.lys-feed');
    sheetEl = overlay.querySelector('.lys-sheet');
    headEl = overlay.querySelector('.lys-head');
    panelEl = overlay.querySelector('.lys-panel');
    bodyEl = overlay.querySelector('.lys-body');
    gridEl = overlay.querySelector('.lys-grid[data-lystab="templates"]');
    designsGridEl = overlay.querySelector('.lys-grid[data-lystab="designs"]');
    makersGridEl = overlay.querySelector('.lys-grid[data-lystab="makers"]');
    totopEl = overlay.querySelector('.lys-totop');
    progEl = overlay.querySelector('.lys-progress');
    pbarEl = overlay.querySelector('.lys-pfill');
    fileEl = overlay.querySelector('input[type=file]');
    dsecEl = overlay.querySelector('.lys-designs');
    drowEl = overlay.querySelector('.lys-drow');
    retranslate();
    overlay.addEventListener('click', onClick);
    /* No browser context menu on the feed pictures (right click, long press). */
    overlay.addEventListener('contextmenu', function (e) { e.preventDefault(); }, true);
    fileEl.addEventListener('change', onFiles);
    d.addEventListener('keydown', onKey, true);
    wireSheet();
    setSheet('half', false);
    syncThemeIcon();
    updateTotop();
  }

  /* The few words of this layer, in the language that is active now. */
  function retranslate() {
    if (!overlay) return;
    var t = T();
    function say(sel, val) { var n = overlay.querySelector(sel); if (n) n.textContent = val; }
    say('.lys-start[data-a="open"] b', t.open);
    say('.lys-start[data-a="sizes"] b', t.sizes);
    say('.lys-start[data-a="cutout"] b', t.cutout);
    say('.lys-start[data-a="custom"] b', t.custom);
    say('.lys-start[data-a="font"] b', t.font);
    say('.lys-designs h2', t.designs);
    say('.lys-tab[data-lystab="templates"] .lys-tab-label', t.templates);
    say('.lys-tab[data-lystab="makers"] .lys-tab-label', t.makers);

    var sh = overlay.querySelector('.lys-sheet');
    if (sh) sh.setAttribute('aria-label', t.brand);
    var ages = overlay.querySelectorAll('[data-ago]');
    for (var i = 0; i < ages.length; i++) ages[i].textContent = ago(ages[i].getAttribute('data-ago'));
    var pbar = overlay.querySelector('.lys-pbar');
    if (pbar) pbar.setAttribute('aria-label', t.loading);
    if (progEl && !progEl.hidden) updateProgress();
  }

  /* ---------- The clean start screen: icons and the saved designs ---------- */
  function onStart(a) {
    if (a === 'open' || a === 'cutout') {
      S.pick = a;
      try { fileEl.value = ''; } catch (e) {}
      fileEl.click();
      return;
    }
    if (a === 'sizes') { request({ type: 'start', id: 'social' }); return; }
    if (a === 'custom') { request({ type: 'start', id: 'custom' }); return; }
    if (a === 'font') { openFontBlend(); return; }
  }
  /* Create font (assets/js/le-font-blend.js): the dialog opens over the start screen; the studio need not be loaded. */
  function openFontBlend() {
    var go = function () { if (global.LE && LE.fontBlend && LE.fontBlend.open) LE.fontBlend.open(); };
    if (global.LE && LE.fontBlend) { go(); return; }
    var s = d.createElement('script');
    s.src = ROOT + 'assets/js/le-font-blend.js';
    s.async = true;
    s.onload = go;
    s.onerror = function () { try { if (global.LEStudio && LEStudio.toast) LEStudio.toast(T().fail); } catch (e) {} };
    d.body.appendChild(s);
  }
  function onFiles() {
    var files = [].slice.call(fileEl.files || []);
    if (!files.length) return;
    var cut = S.pick === 'cutout';
    S.pick = null;
    request({ type: 'files', files: files, cutout: cut });
  }
  function thumbUrl(t) {
    if (!t) return '';
    try {
      if (typeof Blob !== 'undefined' && t instanceof Blob) return URL.createObjectURL(t);
      if (t.buf && typeof t.buf.byteLength === 'number') return URL.createObjectURL(new Blob([t.buf], { type: t.type || 'image/jpeg' }));
    } catch (e) {}
    return '';
  }
  /* Saved designs come from the small cards database (le-project.js), so no studio file has to load to show them. */
  function loadDesigns(count) {
    var drawn = false, counted = false;
    function countOne() { if (!count || counted) return; counted = true; initOne(); }
    function show(rows) {
      if (drawn || !rows || !rows.length) return;
      var list = rows.filter(function (c) { return c && c.id && c.kind !== 'pdf'; }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, 12);
      if (!list.length) return;
      drawn = true;
      drowEl.innerHTML = '';
      list.forEach(function (c) {
        var b = d.createElement('button');
        b.type = 'button'; b.className = 'lys-dcard'; b.setAttribute('data-design', String(c.id));
        var art = d.createElement('span'); art.className = 'lys-dart';
        var u = thumbUrl(c.thumb);
        if (u) { var im = d.createElement('img'); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; im.src = u; art.appendChild(im); }
        var nm = d.createElement('b'); nm.textContent = String(c.name || 'Untitled');
        var tg = d.createElement('small'); tg.setAttribute('data-ago', String(c.updatedAt || 0)); tg.textContent = ago(c.updatedAt || 0);
        b.appendChild(art); b.appendChild(nm); b.appendChild(tg);
        drowEl.appendChild(b);
      });
      dsecEl.hidden = false;
    }
    try {
      var req = global.indexedDB.open('le-project-cards');
      /* The same stores le-project.js makes, so this open never leaves the database without them. */
      req.onupgradeneeded = function () {
        var db = req.result;
        try {
          if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('vcards')) db.createObjectStore('vcards', { keyPath: 'id' }).createIndex('projectId', 'projectId');
        } catch (e) {}
      };
      req.onerror = function () { countOne(); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          if (!db.objectStoreNames.contains('cards')) { db.close(); countOne(); return; }
          var tx = db.transaction('cards', 'readonly');
          var rq = tx.objectStore('cards').getAll();
          rq.onsuccess = function () { show(rq.result || []); countOne(); };
          tx.oncomplete = function () { try { db.close(); } catch (e) {} };
          tx.onabort = tx.onerror = function () { try { db.close(); } catch (e) {} countOne(); };
        } catch (e) { try { db.close(); } catch (e2) {} countOne(); }
      };
    } catch (e) { countOne(); }
  }

  /* ---------- The feed ---------- */
  function wantCols() { var w = global.innerWidth || 1200; return w > 1199 ? 5 : w > 900 ? 4 : w > 760 ? 3 : 2; }
  function makeCols() {
    gridEl.innerHTML = ''; cols = []; colH = [];
    var n = wantCols();
    for (var i = 0; i < n; i++) { var c = d.createElement('div'); c.className = 'lys-col'; gridEl.appendChild(c); cols.push(c); colH.push(0); }
    colW = cols[0].clientWidth || Math.round(((global.innerWidth || 360) - 24 - (n - 1) * 10) / n);
  }
  function shortIx() { var b = 0; for (var i = 1; i < colH.length; i++) if (colH[i] < colH[b]) b = i; return b; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function previewSrc(t) { return ROOT + 'assets/data/templates/gallery/previews/s/' + t.id + '.webp' + (t.rev && /^[a-f0-9]{6,16}$/.test(t.rev) ? '?v=' + t.rev : ''); }
  function addBatch(n) {
    if (!cols.length) return;
    for (var i = 0; i < n; i++) {
      if (oix >= order.length) { shuffle(order); oix = 0; }
      var t = order[oix++];
      var b = d.createElement('button');
      b.type = 'button'; b.className = 'lys-card'; b.setAttribute('data-tpl', t.id);
      b.setAttribute('aria-label', t.name || t.id);
      b.style.aspectRatio = t.w + ' / ' + t.h;
      if (t.bg && BG.test(t.bg)) b.style.background = 'linear-gradient(#' + t.bg.replace('.', ',#') + ')';
      var im = d.createElement('img');
      im.alt = ''; im.decoding = 'async'; im.draggable = false; im.width = t.w; im.height = t.h;
      /* The whole first batch is counted by the splash, so every picture of it loads at once (the rest waits for the scroll). */
      if (shown < (S.firstBatch || READY_N)) { im.loading = 'eager'; try { im.fetchPriority = 'high'; } catch (e) {} } else im.loading = 'lazy';
      im.src = previewSrc(t);
      b.appendChild(im);
      var ci = shortIx();
      cols[ci].appendChild(b);
      colH[ci] += colW * (t.h / (t.w || 1)) + 10;
      shown++;
    }
  }
  function feedMore() {
    if (!order.length || S.sheet === 'closed' || !bodyEl) return;
    if (bodyEl.scrollTop + bodyEl.clientHeight < bodyEl.scrollHeight - 700) return;
    addBatch(24);
  }
  /* The first batch of previews is part of the start screen: every picture counts toward the splash progress. */
  function watchFirstPreviews() {
    var imgs = [].slice.call(gridEl.querySelectorAll('.lys-card img'), 0, S.firstBatch || READY_N);
    setTimeout(settleFeed, 6000);
    imgs.forEach(function (im) {
      if (im.complete) { initOne(); return; }
      var one = function () { initOne(); };
      im.addEventListener('load', one, { once: true });
      im.addEventListener('error', one, { once: true });
    });
  }
  function loadFeed() {
    var got;
    try {
      got = global.fetch(ROOT + 'assets/data/templates/gallery/index.json').then(function (r) { if (!r.ok) throw new Error('index'); return r.json(); });
    } catch (e) { initOne(); settleFeed(); return; }
    got.then(function (j) {
      initOne();
      /* The index names a size for each template; the width and height come from that size. */
      var sizes = {};
      ((j && j.sizes) || []).forEach(function (s) { if (s && ID.test(s.id || '') && s.w > 0 && s.h > 0) sizes[s.id] = s; });
      var list = ((j && j.templates) || []).map(function (t) {
        if (!t || !ID.test(t.id || '') || !sizes[t.size]) return null;
        var s = sizes[t.size];
        return { id: t.id, name: t.name || t.id, w: s.w, h: s.h, rev: t.rev || '', bg: t.bg || '', feat: +t.feat || 0, ultra: !!t.ultra };
      }).filter(Boolean);
      if (!list.length) { settleFeed(); return; }
      var feat = list.filter(function (t) { return t.feat; }).sort(function (a, b) { return a.feat - b.feat; });
      var ultra = list.filter(function (t) { return !t.feat && t.ultra; });
      var rest = list.filter(function (t) { return !t.feat && !t.ultra; });
      order = shuffle(feat).concat(shuffle(ultra), shuffle(rest));
      oix = 0; shown = 0;
      makeCols();
      addBatch(S.firstBatch || Math.max(24, wantCols() * 8));
      watchFirstPreviews();
      feedMore();
    }, function () { initOne(); settleFeed(); });
  }

  /* ---------- Switching the tabs of the feed ---------- */
  function readDesigns(cb) {
    var out = [];
    try {
      var req = global.indexedDB.open('le-project-cards');
      req.onupgradeneeded = function () {
        var db = req.result;
        try {
          if (!db.objectStoreNames.contains('cards')) db.createObjectStore('cards', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('vcards')) db.createObjectStore('vcards', { keyPath: 'id' }).createIndex('projectId', 'projectId');
        } catch (e) {}
      };
      req.onerror = function () { cb(out); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          if (!db.objectStoreNames.contains('cards')) { db.close(); cb(out); return; }
          var tx = db.transaction('cards', 'readonly');
          var rq = tx.objectStore('cards').getAll();
          rq.onsuccess = function () { out = rq.result || []; cb(out); };
          tx.oncomplete = function () { try { db.close(); } catch (e) {} };
          tx.onabort = tx.onerror = function () { try { db.close(); } catch (e) {} cb(out); };
        } catch (e) { try { db.close(); } catch (e2) {} cb(out); }
      };
    } catch (e) { cb(out); }
  }
  function fillDesignsGrid() {
    if (!designsGridEl || designsGridEl.dataset.loaded) return;
    designsGridEl.dataset.loaded = '1';
    readDesigns(function (rows) {
      var list = (rows || []).filter(function (c) { return c && c.id && c.kind !== 'pdf'; }).sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, 24);
      designsGridEl.innerHTML = '';
      list.forEach(function (c) {
        var b = d.createElement('button');
        b.type = 'button'; b.className = 'lys-dcard'; b.setAttribute('data-design', String(c.id));
        var art = d.createElement('span'); art.className = 'lys-dart';
        var u = (function (t) { try { if (typeof Blob !== 'undefined' && t instanceof Blob) return URL.createObjectURL(t); if (t.buf && typeof t.buf.byteLength === 'number') return URL.createObjectURL(new Blob([t.buf], { type: t.type || 'image/jpeg' })); } catch (e) {} return ''; })(c.thumb);
        if (u) { var im = d.createElement('img'); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; im.src = u; art.appendChild(im); }
        var nm = d.createElement('b'); nm.textContent = String(c.name || 'Untitled');
        var tg = d.createElement('small'); tg.setAttribute('data-ago', String(c.updatedAt || 0)); tg.textContent = ago(c.updatedAt || 0);
        b.appendChild(art); b.appendChild(nm); b.appendChild(tg);
        b.addEventListener('click', function () { request({ type: 'design', id: String(c.id) }); });
        designsGridEl.appendChild(b);
      });
    });
  }
  function fillMakersGrid() {
    if (!makersGridEl || makersGridEl.dataset.loaded) return;
    makersGridEl.dataset.loaded = '1';
    makersGridEl.innerHTML = '';
    /* Makers are drawn like the templates: a masonry of columns, scrolled vertically. */
    var mcols = [], mcolH = [];
    var n = wantCols();
    for (var ci = 0; ci < n; ci++) { var c = d.createElement('div'); c.className = 'lys-col'; makersGridEl.appendChild(c); mcols.push(c); mcolH.push(0); }
    var mcolW = (mcols[0] && mcols[0].clientWidth) || Math.round(((global.innerWidth || 360) - 24 - (n - 1) * 10) / n);
    fetch(ROOT + 'assets/data/makers-index.json').then(function (r) { if (!r.ok) throw new Error('makers'); return r.json(); }).then(function (j) {
      (Array.isArray(j) ? j : []).slice(0, 40).forEach(function (m) {
        var b = d.createElement('button');
        b.type = 'button'; b.className = 'lys-mcard';
        b.setAttribute('data-maker', String(m.id));
        b.setAttribute('aria-label', m.name || m.id);
        var art = d.createElement('span'); art.className = 'lys-mart';
        var im = d.createElement('img'); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; im.draggable = false;
        im.src = ROOT + 'assets/img/makers/' + encodeURIComponent(m.id) + '.webp';
        art.appendChild(im);
        var nm = d.createElement('b'); nm.textContent = String(m.name || m.id);
        b.appendChild(art); b.appendChild(nm);
        b.addEventListener('click', function () { request({ type: 'maker', id: String(m.id) }); });
        var short = 0;
        for (var i = 1; i < mcolH.length; i++) if (mcolH[i] < mcolH[short]) short = i;
        mcols[short].appendChild(b);
        mcolH[short] += mcolW + 10;
      });
    }).catch(function () {});
  }
  function switchTab(name) {
    if (name === 'home') name = 'templates';
    var panes = overlay.querySelectorAll('.lys-grid[data-lystab]');
    panes.forEach(function (p) { p.hidden = p.getAttribute('data-lystab') !== name; });
    if (name === 'templates') {
      if (!gridEl.children.length) {
        makeCols(); addBatch(Math.max(24, wantCols() * 8)); watchFirstPreviews();
      }
      feedMore();
    } else if (name === 'designs') fillDesignsGrid();
    else if (name === 'makers') fillMakersGrid();
  }

  /* ---------- The sheet: full, half, or folded to its panel (like the gallery feed) ----------
     Wheel or swipe down opens it (half, then full); wheel or swipe up folds it (first to half, then to the panel alone).
     A tap outside folds it to its panel. A tab opens it with that tab. ---------- */
  /* The folded sheet keeps the header's space above the panel, so the panel buttons are never cut at the bottom. */
  function closedH() { return Math.max(56, (panelEl ? panelEl.offsetHeight : 56) + (headEl ? headEl.offsetHeight : 18) + 2); }
  function halfH() { return Math.max(closedH() + 140, Math.round(global.innerHeight * 0.6)); }
  function fullH() { return Math.max(halfH() + 40, global.innerHeight - 8); }
  function setSheet(st, animate) {
    S.sheet = st;
    S.feedClosed = st === 'closed';
    if (!sheetEl) return;
    if (feedEl) feedEl.classList.toggle('is-closed', st === 'closed');
    sheetEl.classList.toggle('is-drag', animate === false);
    sheetEl.style.height = (st === 'full' ? fullH() : st === 'half' ? halfH() : closedH()) + 'px';
    if (animate === false) global.requestAnimationFrame(function () { if (sheetEl) sheetEl.classList.remove('is-drag'); });
  }
  function markScroll() { S.scrolling = Date.now(); }
  function updateTotop() { if (!totopEl || !bodyEl) return; totopEl.hidden = !(bodyEl.scrollTop > 220); }
  function isDark() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
  function toggleTheme() {
    var next = isDark() ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { global.localStorage.setItem('le-theme', next); } catch (e) {}
    syncThemeIcon();
  }
  function syncThemeIcon() {
    var btn = overlay && overlay.querySelector('[data-lys-theme]');
    if (!btn) return;
    btn.innerHTML = ic(isDark() ? '<path d="M12 3v1M12 20v1M4.22 4.22l.707.707M18.364 18.364l.707.707M1 12h1M22 12h1M4.22 19.78l.707-.707M18.364 5.636l.707-.707M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z"/>' : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
    btn.setAttribute('aria-label', isDark() ? 'Switch to light theme' : 'Switch to dark theme');
  }
  function wireSheet() {
    var drag = null;
    /* A drag starts on the header while the feed is open, and anywhere on the folded sheet (the panel): a swipe up
       opens the feed to half, then to full; a swipe down folds it back. */
    sheetEl.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      if (S.sheet !== 'closed' && !(e.target.closest && e.target.closest('.lys-head'))) return;
      drag = { id: e.pointerId, y: e.clientY, h: sheetEl.getBoundingClientRect().height, st: S.sheet, t: Date.now(), moved: false, cap: false };
    });
    sheetEl.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dy = drag.y - e.clientY;
      if (!drag.moved && Math.abs(dy) < 6) return;
      drag.moved = true;
      /* Capture only once the finger or pointer really moves: a plain tap must stay a click on the panel's button. */
      if (!drag.cap) { drag.cap = true; try { sheetEl.setPointerCapture(e.pointerId); } catch (er) {} }
      var h = Math.max(closedH(), Math.min(fullH(), drag.h + dy));
      sheetEl.classList.add('is-drag');
      sheetEl.style.height = h + 'px';
      var closed = h <= closedH() + 4;
      feedEl.classList.toggle('is-closed', closed);
      S.feedClosed = closed;
      markScroll();
      if (e.cancelable) e.preventDefault();
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d0 = drag; drag = null;
      sheetEl.classList.remove('is-drag');
      if (!d0.moved) return;
      S.swipeEndAt = Date.now();
      var h = sheetEl.getBoundingClientRect().height;
      var up = e && e.type === 'pointerup' ? (d0.y - e.clientY) : 0;
      var fast = (Date.now() - d0.t) < 260 && Math.abs(up) > 24;
      var target;
      if (fast) {
        if (up > 0) target = d0.st === 'closed' ? 'half' : d0.st === 'half' ? 'full' : 'full';
        else target = d0.st === 'full' ? 'half' : 'closed';
      } else {
        target = 'closed';
        var pts = [['closed', closedH()], ['half', halfH()], ['full', fullH()]], best = 1e9;
        pts.forEach(function (p) { var dd = Math.abs(p[1] - h); if (dd < best) { best = dd; target = p[0]; } });
        /* A short pull on the folded panel stays folded. */
        if (d0.st === 'closed' && up < 24) target = 'closed';
      }
      setSheet(target, true);
    }
    sheetEl.addEventListener('pointerup', endDrag);
    sheetEl.addEventListener('pointercancel', endDrag);
    /* The wheel works only over the feed itself: it scrolls the feed and opens or folds it (down opens, up at the top
       folds). The same works on a touch screen (see the touch handling below). */
    sheetEl.addEventListener('wheel', function (e) {
      if (S.pending || !sheetEl.contains(e.target)) return;
      markScroll();
      /* One step per wheel gesture: the burst of wheel events a trackpad or a mouse sends moves the sheet once. */
      if (Date.now() - (S.wheelAt || 0) < 420) return;
      var step = function (to) { S.wheelAt = Date.now(); if (e.cancelable) e.preventDefault(); setSheet(to, true); };
      if (e.deltaY > 0) {
        if (S.sheet === 'closed') step('half');
        else if (S.sheet === 'half' && bodyEl.scrollTop <= 0) step('full');
      } else if (e.deltaY < 0 && bodyEl.scrollTop <= 0) {
        if (S.sheet === 'full') step('half');
        else if (S.sheet === 'half') step('closed');
      }
    }, { passive: false });
    var lastScrollTop = 0;
    bodyEl.addEventListener('scroll', function () {
      markScroll();
      feedMore();
      updateTotop();
      var st = bodyEl.scrollTop;
      /* Scrolling down opens the half-height feed to full height. */
      if (S.sheet === 'half' && st > 8) setSheet('full', true);
      /* Scrolling back up to the top folds the full feed to half (the "top" button is ignored). */
      else if (S.sheet === 'full' && st <= 0 && lastScrollTop > 8 && Date.now() - (S.totop || 0) > 900) setSheet('half', true);
      lastScrollTop = st;
    }, { passive: true });
    if (totopEl) totopEl.addEventListener('click', function () { S.totop = Date.now(); try { bodyEl.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { bodyEl.scrollTop = 0; } });
    bodyEl.addEventListener('touchmove', markScroll, { passive: true });
    /* A pull down at the top of the feed folds it: full to half, half to its panel. */
    var touchStartY = null, touchStartSt = '';
    bodyEl.addEventListener('touchstart', function (e) { if (e.touches && e.touches.length) { touchStartY = e.touches[0].clientY; touchStartSt = S.sheet; } }, { passive: true });
    bodyEl.addEventListener('touchmove', function (e) {
      if (touchStartY == null || !e.touches || !e.touches.length) return;
      if (S.sheet === 'closed' || S.sheet !== touchStartSt || bodyEl.scrollTop > 0) { touchStartY = e.touches[0].clientY; touchStartSt = S.sheet; return; }
      if (e.touches[0].clientY - touchStartY > 56) {
        var from = touchStartSt; touchStartY = null;
        if (from === 'full') setSheet('half', true); else if (from === 'half') setSheet('closed', true);
      }
    }, { passive: true });
    bodyEl.addEventListener('touchend', function () { touchStartY = null; }, { passive: true });
    global.addEventListener('resize', function () {
      if (!sheetEl) return;
      sheetEl.classList.remove('is-drag');
      sheetEl.style.height = (S.sheet === 'full' ? fullH() : S.sheet === 'half' ? halfH() : closedH()) + 'px';
    });
  }
  /* Fold the feed to its panel (the panel stays at the bottom of the screen). */
  function closeFeed() {
    if (S.sheet === 'closed') return;
    setSheet('closed', true);
    if (progEl) progEl.hidden = true;
  }
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (Date.now() - (S.swipeEndAt || 0) < 260) return;
    if (t.closest('.lys-close')) { closeFeed(); return; }
    var th = t.closest('[data-lys-theme]');
    if (th) { toggleTheme(); return; }
    var tb = t.closest('.lys-tab');
    if (tb) {
      var tabs = overlay.querySelectorAll('.lys-tab');
      tabs.forEach(function (x) { x.classList.remove('is-on'); });
      tb.classList.add('is-on');
      switchTab(tb.getAttribute('data-lystab') || 'templates');
      if (S.sheet === 'closed') setSheet('half', true);
      return;
    }
    /* A tap on the panel opens the feed with the tab that is on. */
    if (S.sheet === 'closed' && t.closest('.lys-panel')) { setSheet('half', true); return; }
    var st = t.closest('.lys-start');
    if (st) { onStart(st.getAttribute('data-a')); return; }
    var dc = t.closest('.lys-dcard');
    if (dc) { request({ type: 'design', id: dc.getAttribute('data-design') }); return; }
    var cd = t.closest('.lys-card');
    if (cd) { request({ type: 'template', id: cd.getAttribute('data-tpl') }); return; }
    /* A tap outside the feed folds it to its panel (the progress card and an open feed keep it). */
    if (S.sheet === 'closed' || S.pending) return;
    if (t.closest('.lys-sheet') || t.closest('.lys-progress')) return;
    closeFeed();
  }
  function onKey(e) {
    if (S.hidden || e.key !== 'Escape' || S.pending) return;
    if (S.sheet !== 'closed') { e.preventDefault(); closeFeed(); }
  }

  /* ---------- The splash: progress of the start screen + feed, then of the studio, then of the chosen template ---------- */
  /* The splash is a blurred screen with one horizontal bar: the percent when the count is known, a moving bar otherwise. */
  function setProgress(title, text, p, wait) {
    if (!progEl) return;
    progEl.classList.toggle('is-wait', !!wait);
    /* The inner fill shows how much is left; the fast bar runs over it all the time. */
    pbarEl.style.width = (wait ? 0 : p) + '%';
    pbarEl.setAttribute('aria-valuenow', wait ? '' : String(p));
  }
  function showProgress() { if (!progEl) return; progEl.hidden = false; updateProgress(); }
  function showLoading() { if (!progEl) return; if (!S.pending) S.stage = 'init'; progEl.hidden = false; updateProgress(); }
  function updateProgress() {
    if (!progEl || progEl.hidden) return;
    if (S.bootFailed) { setProgress(T().fail, '', 100, false); return; }
    if (S.stage === 'template' || S.stage === 'maker') {
      setProgress(S.stage === 'template' ? T().template : T().layout, T().preparing, 0, true);
      return;
    }
    if (S.pending || S.stage === 'studio') {
      var loaded = Math.min(S.loaded, TOTAL), p = TOTAL ? Math.round(loaded / TOTAL * 100) : 100;
      var left = Math.max(0, TOTAL - loaded);
      setProgress(S.pending ? T().opening : T().loading, left > 0 ? T().count(loaded, TOTAL, p) : T().preparing, p, false);
      return;
    }
    var it = S.initTotal || 0, il = Math.min(S.initLoaded, it || S.initLoaded);
    var ip = it ? Math.min(100, Math.round(il / it * 100)) : 0;
    setProgress(T().loading, T().count(il, it, ip), ip, false);
  }
  function request(p) {
    if (S.hidden) return;
    S.pending = p;
    if (S.studioReady) { runPending(); return; }
    showProgress();
  }
  function studioReady() {
    if (S.studioReady) return;
    S.studioReady = true;
    if (S.pending) { runPending(); return; }
    /* The start screen stays the main page: nothing is hidden until a choice is made. */
  }
  function hideNow(instant) {
    if (S.hidden) return;
    S.hidden = true;
    S.stage = 'studio';
    if (d.documentElement.classList.contains('lys-locked')) d.documentElement.classList.remove('lys-locked');
    d.removeEventListener('keydown', onKey, true);
    if (!overlay) return;
    overlay.classList.add('is-out');
    var hide = function () { if (overlay) { overlay.style.display = 'none'; overlay.classList.remove('is-out'); } };
    if (instant) { hide(); return; }
    setTimeout(hide, 170);
  }
  function reopen() {
    if (!S.built || !overlay) return;
    S.stage = 'studio';
    if (!S.hidden) {
      /* Already on the start page: just make sure the feed is open at half height. */
      if (progEl) progEl.hidden = true;
      S.pending = null;
      setSheet('half', true);
      return;
    }
    S.hidden = false;
    overlay.style.display = '';
    overlay.classList.remove('is-out');
    d.documentElement.classList.add('lys-locked');
    d.addEventListener('keydown', onKey, true);
    S.pending = null;
    if (progEl) progEl.hidden = true;
    /* Return to the initial tab (Templates) on the main page. */
    try {
      var tabs = overlay.querySelectorAll('.lys-tab');
      tabs.forEach(function (x) { x.classList.remove('is-on'); });
      var t0 = overlay.querySelector('.lys-tab[data-lystab="templates"]');
      if (t0) t0.classList.add('is-on');
      switchTab('templates');
    } catch (e) {}
    setSheet('half', false);
    if (bodyEl) bodyEl.scrollTop = 0;
    if (totopEl) totopEl.hidden = true;
    S.totop = 0;
    loadDesigns();
    try { if (global.LEStudio && LEStudio.renderHead) LEStudio.renderHead(); } catch (e) {}
  }
  /* The start screen stays up until the builder form is drawn (so the empty studio never flashes behind it), then the
     layer closes. A builder closed without a design (Close, Cancel) brings the start screen back; a made design keeps
     the studio open. */
  function watchMaker() {
    var seen = false, t0 = Date.now(), done = false;
    var iv = setInterval(function () {
      if (done) return;
      var open = d.body.classList.contains('mk-open') || !!d.querySelector('.mk-sheet');
      if (open) {
        if (!seen) { seen = true; hideNow(true); }
        return;
      }
      if (!seen) { if (Date.now() - t0 > 8000) { done = true; clearInterval(iv); } return; }
      done = true;
      clearInterval(iv);
      setTimeout(function () {
        var c = global.LEStudio;
        if (!(c && c.S && c.S.project)) reopen();
      }, 350);
    }, 80);
  }
  function runMaker(p) {
    var go = function () {
      if (S.pending !== p) return;
      S.pending = null;
      S.stage = 'studio';
      if (progEl) progEl.hidden = true;
      try { if (global.LEStudioMakers && LEStudioMakers.open) LEStudioMakers.open(p.id); else hideNow(true); } catch (e) { fail(); }
      watchMaker();
    };
    var M = global.LE && global.LE.modules;
    if (global.LEStudioMakers && global.LEStudioMakers.open && M && M.loaded && M.loaded('makers')) { go(); return; }
    S.stage = 'maker';
    showProgress();
    if (M && M.need) M.need('makers').then(go, function () { S.pending = null; S.stage = 'studio'; if (progEl) progEl.hidden = true; fail(); });
    else go();
  }
  function runPending() {
    var p = S.pending;
    if (!p) return;
    if (p.type === 'template') { runTemplate(p); return; }
    if (p.type === 'maker') { runMaker(p); return; }
    S.pending = null;
    if (progEl) progEl.hidden = true;
    hideNow(true);
    act(p);
  }
  function runTemplate(p) {
    var go = function () {
      if (S.pending !== p) return;
      /* The template splash stays up until the template is applied and the design is open. */
      S.stage = 'template';
      showProgress();
      var finish = function () {
        if (S.pending !== p) return;
        S.pending = null;
        S.stage = 'studio';
        if (progEl) progEl.hidden = true;
        hideNow(true);
      };
      try { if (global.LE.templates && LE.templates.closeGallery) LE.templates.closeGallery(); } catch (e) {}
      var job = null;
      try { job = global.LE.templates.apply(p.id); } catch (e) { fail(); }
      if (job && typeof job.then === 'function') job.then(finish, function () { fail(); finish(); });
      else finish();
    };
    var M = global.LE && global.LE.modules;
    if (global.LE && global.LE.templates && M && M.loaded && M.loaded('templates')) { go(); return; }
    S.stage = 'template';
    showProgress();
    if (M && M.need) M.need('templates').then(go, function () { S.pending = null; S.stage = 'studio'; if (progEl) progEl.hidden = true; fail(); });
    else go();
  }
  function fail() {
    try { if (global.LEStudio && LEStudio.toast) LEStudio.toast(T().fail); } catch (e) {}
  }
  function openCutout() {
    var t0 = Date.now();
    var iv = setInterval(function () {
      var c = global.LEStudio;
      if (c && c.S && c.S.project && c.scene && c.scene.layers && c.scene.layers().length) {
        clearInterval(iv);
        try { c.openPanel(global.LEStudioPanels && global.LEStudioPanels.cutout ? 'cutout' : 'background'); } catch (e) {}
      } else if (Date.now() - t0 > 20000) clearInterval(iv);
    }, 200);
  }
  function act(p) {
    try {
      if (p.type === 'maker') {
        if (global.LEStudioMakers && LEStudioMakers.open) LEStudioMakers.open(p.id);
      } else if (p.type === 'start') {
        /* The studio's own start screen is not drawn in the Yandex build: open its size sheets directly. */
        var b = d.querySelector('#sx-start [data-start="' + p.id + '"]');
        if (b) b.click();
        else if (global.LE && LE.home) {
          var c = global.LEStudio, open = p.id === 'social' ? LE.home.sizeSheet : p.id === 'custom' ? LE.home.customSize : null;
          if (open) {
            open(c);
            /* A size sheet closed without a choice: the start screen comes back over the empty editor. */
            if (c && c.S) c.S.onModalClose = function () {
              setTimeout(function () {
                var m = d.getElementById('sx-modal');
                if (global.LE_YANDEX_START.state().hidden && !(c.S && c.S.project) && (!m || m.hidden)) LE_YANDEX_START.reopen();
              }, 260);
            };
          }
        }
      } else if (p.type === 'design') {
        if (global.LEStudio && LEStudio.openProject) { var r = LEStudio.openProject(p.id); if (r && r.catch) r.catch(function () {}); }
      } else if (p.type === 'files') {
        if (global.LEStudio && LEStudio.addFiles) Promise.resolve(LEStudio.addFiles(p.files)).then(function () { if (p.cutout) openCutout(); }, function () {});
      }
    } catch (e) {}
  }

  /* ---------- The studio behind the layer: feed first, then the files one by one ---------- */
  var chainStarted = false, si = 0;
  function checkDone() {
    if (S.done) return;
    if (si >= SCRIPT_LIST.length && S.loaded >= TOTAL) {
      S.done = true; try { resolveLoaded(); } catch (e) {}
      /* A studio file that failed (or a studio that did not boot): say so in the progress card instead of waiting. */
      setTimeout(function () {
        if (S.studioReady) return;
        S.bootFailed = true;
        if (progEl && !progEl.hidden) updateProgress();
      }, 3000);
    }
  }
  function oneDone() { S.loaded++; if (S.loaded > TOTAL) S.loaded = TOTAL; updateProgress(); checkDone(); }
  function feedBusy() { return !S.studioReady && !S.pending && Date.now() - S.scrolling < 450; }
  function nextScript() {
    if (si >= SCRIPT_LIST.length) { checkDone(); return; }
    if (feedBusy()) { setTimeout(nextScript, 120); return; }
    var src = SCRIPT_LIST[si++];
    if (/le-ru\.js$/.test(src)) { try { global.LE_YANDEX_STATE.ruGo = true; } catch (e) {} }
    var s = d.createElement('script');
    s.src = src; s.async = false; s.setAttribute('data-lys', '');
    var adv = function () { oneDone(); nextScript(); };
    s.onload = adv;
    s.onerror = function () { S.failed++; adv(); };
    d.body.appendChild(s);
  }
  function startChain() {
    if (chainStarted) return;
    chainStarted = true;
    CSS_LIST.forEach(function (href) {
      var l = d.createElement('link');
      l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-lys-css', '');
      l.onload = function () { oneDone(); };
      l.onerror = function () { S.failed++; oneDone(); };
      d.head.appendChild(l);
    });
    nextScript();
  }

  function start() {
    if (S.built) return;
    S.built = true;
    /* Start screen + feed: 1 designs database + 1 gallery index + the first batch of previews (24 on a phone = 26). */
    S.firstBatch = Math.max(24, wantCols() * 8);
    S.initTotal = 2 + S.firstBatch;
    build();
    d.documentElement.classList.add('lys-locked');
    d.addEventListener('le-i18n', function () { if (S.built && !S.hidden && overlay) retranslate(); });
    loadDesigns(true);
    /* The splash with the start screen and feed progress stays up until they are ready (game ready follows). */
    showLoading();
    var afterInit = function () {
      S.stage = 'studio';
      if (progEl && !S.pending) progEl.hidden = true; else updateProgress();
    };
    feedReady.then(afterInit, afterInit);
    loadFeed();
    if (TOTAL) feedReady.then(startChain, startChain);
    else { S.done = true; try { resolveLoaded(); } catch (e) {} }
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
