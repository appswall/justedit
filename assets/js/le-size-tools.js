/* JustEdit upload-size and photo tools: the pages written by scripts/build-seo-tools.js
   (compress-image-to-<n>kb, <a>-to-<b> converters, resize-signature, passport-size-photo-maker).
   Load after app.js and le-tool-ui.js. Exposes window.LESize. ES2018, no dependencies.

   LESize.encodeUnder, LESize.fill and LESize.paint live in le-size-encode.js, which the pages load first.
   LESize.kb(bytes) -> "19.6 KB" in decimal kilobytes (1 KB = 1,000 bytes), the way the size targets are counted.
   LESize.mount(kind, el, cfg) -> mounts one tool: 'target' | 'convert' | 'signature' | 'passport'. */
(function (global) {
  'use strict';
  var S = global.LESize = global.LESize || {};
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var IT = global.IT || {};
  var T = global.LETool || {};

  /* ---------- Numbers ---------- */
  S.kb = function (b) {
    if (b == null || isNaN(b)) return '';
    if (b < 1000) return Math.round(b) + ' B';
    if (b < 1e6) { var k = b / 1000; return (k < 100 ? Math.round(k * 10) / 10 : Math.round(k)) + ' KB'; }
    return Math.round(b / 1e5) / 10 + ' MB';
  };
  S.mmToPx = function (mm, dpi) { return Math.round(mm / 25.4 * (dpi || 300)); };

  /* ---------- Canvas helpers (le-size-encode.js, loaded before this file) ---------- */
  var K = S.kit, dims = K.dims, canvas = K.canvas, work = K.work, toBlob = K.toBlob, paint = S.paint;
  /* Draws the part r {x,y,w,h} of src into ctx at dx, dy, dw × dh, shrinking in steps. A GPU canvas (most phones and
     desktops) reads four source pixels for each one it writes, whatever imageSmoothingQuality says, so one big shrink turns
     thin pen strokes into dashes. The uneven part of the shrink comes first, on a grid 2, 4, 8... times finer than ctx's own
     pixels; every step after it is an exact half, which averages each 2 × 2 block: even strokes, no gaps, no blur. */
  function drawShrunk(ctx, src, r, dx, dy, dw, dh) {
    var ratio = Math.max(r.w / dw, r.h / dh), z = 1;
    while (z * 2 < ratio) z *= 2;
    if (z === 1) { ctx.drawImage(src, r.x, r.y, r.w, r.h, dx, dy, dw, dh); return; }
    var x = Math.floor(dx), y = Math.floor(dy), w = Math.ceil(dx + dw) - x, h = Math.ceil(dy + dh) - y;
    var from = work(w * z, h * z), c = from.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, r.x, r.y, r.w, r.h, (dx - x) * z, (dy - y) * z, dw * z, dh * z);
    for (z /= 2; z > 1; z /= 2) {
      var half = work(w * z, h * z), m = half.getContext('2d');
      m.imageSmoothingQuality = 'high'; m.drawImage(from, 0, 0, w * z, h * z);
      from = half;
    }
    ctx.drawImage(from, x, y, w, h);
  }

  /* ---------- Shared bits for the apps ---------- */
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  function isImage(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name); }
  var why = T.why;
  /* IT.loadPixels hands an iPhone photo over as pixels, so it is only ever compressed once. */
  function load(file) { var f = IT.loadPixels || IT.loadImage; return f ? f(file) : new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  function base(name) { return IT.baseName ? IT.baseName(name) : String(name).replace(/\.[^.]+$/, ''); }
  function say(m) { if (IT.say) IT.say(m); }
  function dl(blob, name) { if (IT.download) IT.download(blob, name, { quiet: true }); }
  /* Hand finished pictures to the PDF Studio (each becomes a page there). Same record as LE.handoff in le-engine.js:
     IndexedDB "localeditor" / "kv" / "handoff", read once by pdf-studio/?from=convert. */
  S.toStudio = function (files) {
    files = (files || []).filter(function (f) { return f && f.blob; }).slice(0, 200);
    if (!files.length) return Promise.resolve(false);
    var kv = global.LE && global.LE.safe && global.LE.safe.kv;
    if (!kv && !global.indexedDB) { say('The pictures could not be passed to the PDF Studio. Download them and open them there.'); return Promise.resolve(false); }
    return (kv ? kv.set('handoff', { blob: files[0].blob, meta: { name: files[0].name, files: files }, at: Date.now() }) : new Promise(function (res, rej) {
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error); };
      req.onsuccess = function () {
        try {
          var tx = req.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ blob: files[0].blob, meta: { name: files[0].name, files: files }, at: Date.now() }, 'handoff');
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { rej(tx.error); };
        } catch (e) { rej(e); }
      };
    })).then(function () {
      try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {}
      global.location.href = (doc.documentElement.getAttribute('data-root') || '../') + 'pdf-studio/?from=convert';
      return true;
    }).catch(function () { say('The pictures could not be passed to the PDF Studio. Download them and open them there.'); return false; });
  };
  /* a quiet "Make a PDF" button beside Download, enabled while results are ready */
  function studioButton(root, ready) {
    var dlb = $('#dl-all', root);
    if (!dlb || $('#to-pdf', root)) return $('#to-pdf', root);
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'btn btn-quiet'; b.id = 'to-pdf'; b.disabled = true;
    b.textContent = 'Make a PDF';
    b.title = 'Open these pictures in the PDF Studio, one page each';
    b.addEventListener('click', function () { var r = ready(); if (r.length) { b.disabled = true; S.toStudio(r).then(function (ok) { if (!ok) b.disabled = false; }); } });
    dlb.parentNode.insertBefore(b, dlb);
    return b;
  }
  function canWebp() { try { var c = canvas(1, 1); return c.toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; } }
  S.canWebp = canWebp;
  function num(el, def) { var v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) && v > 0 ? v : def; }
  function chipsOf(el, cb) { return T.chips ? T.chips(el, cb) : { get: function () { return ''; }, set: function () {} }; }

  /* The size limit of a page: the buttons (one limit, or a range such as "10-20"), the At least and At most boxes and the
     message when they cannot be used. What the boxes show is what is checked: a number out of range or crossed limits set
     bad, and the page then offers no download. o: { kb, min, low, high (what At most may be), none (no limit is a choice), changed() }. */
  function limits(root, o) {
    var maxIn = $('#kb', root), minIn = $('#kbmin', root), err = $('#kb-err', root);
    var me = { kb: o.kb || 0, min: minIn ? o.min || 0 : 0, bad: false };
    var chips = chipsOf($('#kbs', root), function (v) {
      var r = /^([\d.]+)-([\d.]+)$/.exec(v);
      me.min = r ? +r[1] : 0; me.kb = r ? +r[2] : +v; fill(); read();
    });
    function fill() { if (maxIn) maxIn.value = me.kb || ''; if (minIn) minIn.value = me.min || ''; }
    /* A box as a number: 0 when it is empty, NaN when it holds something else. */
    function typed(el) { return el.value.trim() ? parseFloat(el.value.replace(',', '.')) : el.validity && el.validity.badInput ? NaN : 0; }
    var slow = 0;
    function read() {
      var max = maxIn ? typed(maxIn) : me.kb, min = minIn ? typed(minIn) : 0;
      var none = !max && !(maxIn && maxIn.value.trim()), any = o.none ? ', or leave it empty' : '';   /* an empty At most */
      var badMax = none ? !o.none || max !== 0 : !(max >= o.low && max <= o.high), badMin = !(min >= 0 && min <= o.high), cross = max > 0 && min > max;
      me.kb = max || 0; me.min = min || 0; me.bad = badMax || badMin || cross;
      var text = cross ? 'The At least number cannot be bigger than the At most number.' : badMax ? 'At most: use a number from ' + o.low + ' to ' + o.high + any + '.' :
        badMin ? 'At least: use a number from 1 to ' + o.high + ', or leave it empty.' : '';
      chips.set(me.bad ? '' : me.min ? me.min + '-' + me.kb : String(me.kb), true);
      if (minIn) minIn.setAttribute('aria-invalid', String(badMin || cross));
      if (maxIn) maxIn.setAttribute('aria-invalid', String(badMax));
      clearTimeout(slow);
      /* Too small may be the "2" of a "200" still being typed: Download is off at once, the words wait a moment. */
      if (text && !cross && !badMin && !(max > o.high)) slow = setTimeout(tell, 500, text); else tell(text);
      o.changed();
    }
    function tell(text) { if (err) { err.hidden = !text; err.textContent = text; } }
    if (maxIn) maxIn.addEventListener('input', read);
    if (minIn) minIn.addEventListener('input', read);
    me.bytes = function () { return Math.floor(me.kb * 1000); };
    /* at least 1 KB = 1,024 bytes where that fits, so a form that counts either way accepts the file */
    me.least = function () { var b = Math.ceil(me.min * 1024); return me.kb && b > me.bytes() ? Math.ceil(me.min * 1000) : b; };
    me.words = function () { return !me.min ? 'under ' + me.kb + ' KB' : me.kb ? 'between ' + me.min + ' and ' + me.kb + ' KB' : 'at least ' + me.min + ' KB'; };
    me.set = function (kb, min) { me.kb = kb; me.min = min || 0; fill(); read(); };
    me.filler = function () { return 'The picture was already at its best quality, so harmless filler was added to reach ' + me.min + ' KB.'; };
    fill(); var c = o.changed; o.changed = function () {}; read(); o.changed = c;
    return me;
  }

  /* =====================================================================
     1. Target size: compress-image-to-<n>kb
     ===================================================================== */
  function mountTarget(root, cfg) {
    var ui = T.app(root);
    var prefs = T.prefs('size-target', { size: 'keep', w: 0, h: 0 });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), list = $('#list', root);
    var items = [], ver = 0, running = false, timer = 0, pending = false;
    var lim = limits(root, { kb: cfg.kb || 100, low: 5, high: 5000, changed: function () { schedule(); } });
    var size = P.size, wIn = $('#pw', root), hIn = $('#ph', root), custom = $('#custom', root);
    if (P.w) wIn.value = P.w; if (P.h) hIn.value = P.h;
    var schips = chipsOf($('#sizes', root), function (v) { size = v; custom.hidden = v !== 'custom'; prefs.set({ size: v }); schedule(); });
    schips.set(size, true); custom.hidden = size !== 'custom';
    [wIn, hIn].forEach(function (el) { el.addEventListener('input', function () { prefs.set({ w: num(wIn, 0), h: num(hIn, 0) }); if (size === 'custom') schedule(); }); });
    var input = T.drop(drop, { accept: 'image/*', multiple: true, paste: true, onFiles: add });

    function box() {
      if (size === 'keep') return null;
      if (size === 'custom') { var w = Math.round(num(wIn, 0)), h = Math.round(num(hIn, 0)); return w >= 16 && h >= 16 && w <= 8000 && h <= 8000 ? { w: w, h: h } : null; }
      var m = /^(\d+)x(\d+)$/.exec(size); return m ? { w: +m[1], h: +m[2] } : null;
    }
    function schedule() {
      if (!items.length) return;
      pending = true; clearTimeout(timer);
      if (lim.bad) { hold(); return; }
      items.forEach(function (it) { it.dl.disabled = true; it.li.classList.add('is-busy'); });
      stats();
      timer = setTimeout(function () { timer = 0; run(true); }, 260);
    }
    /* The limits cannot be used: nothing runs, nothing can be saved, and no card keeps an answer to the old limits. */
    function hold() {
      ver++; timer = 0; pending = true;
      items.forEach(function (it) {
        it.dl.disabled = true; it.li.classList.remove('is-busy');
        if (it.li.classList.contains('is-error')) return;
        it.badge.textContent = '…'; it.badge.classList.add('is-flat'); it.meta.textContent = S.kb(it.file.size) + ' · check the size limit';
      });
      stats();
    }
    function add(files) {
      var imgs = files.filter(isImage);
      if (!imgs.length) { say(files.length === 1 ? 'That file is not a picture' : 'None of those files are pictures'); return; }
      if (imgs.length < files.length) say('Skipped ' + (files.length - imgs.length) + ' file(s) that are not pictures');
      imgs.forEach(function (f) { var it = card(f); items.push(it); list.appendChild(it.li); });
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      if (lim.bad) { hold(); return; }
      run(); stats();
    }
    function card(file) {
      var it = { file: file, ver: -1 };
      var li = doc.createElement('li'); li.className = 'tl-card is-busy'; li.style.setProperty('--i', String(items.length % 12));
      it.url0 = URL.createObjectURL(file);
      li.innerHTML = '<div class="tl-card-media"><img alt="" class="tl-sz-pic"><span class="tl-save is-flat">…</span></div>' +
        T.cardBody('');
      it.li = li; it.pic = $('img', li); it.pic.src = it.url0; it.badge = $('.tl-save', li); it.meta = $('.tl-card-meta', li);
      $('.tl-card-name', li).textContent = file.name; $('.tl-card-name', li).title = file.name;
      it.meta.textContent = S.kb(file.size) + ' · waiting…';
      it.dl = $('[data-a="dl"]', li); it.rm = $('[data-a="rm"]', li);
      T.cardActions(li, file.name);
      it.dl.addEventListener('click', function () { if (it.blob && !pending && !lim.bad) { dl(it.blob, outName(it)); say('Saved ' + outName(it)); } });
      it.rm.addEventListener('click', function () { remove(it); });
      return it;
    }
    function outName(it) {
      if (it.r && it.r.kept) return it.file.name;
      return base(it.file.name) + '-' + String(lim.kb).replace('.', '_') + 'kb.jpg';
    }
    function remove(it) {
      URL.revokeObjectURL(it.url0); if (it.url1) URL.revokeObjectURL(it.url1);
      it.li.remove(); items.splice(items.indexOf(it), 1);
      if (!items.length) reset(); else stats();
    }
    function reset() {
      items.forEach(function (it) { URL.revokeObjectURL(it.url0); if (it.url1) URL.revokeObjectURL(it.url1); });
      items = []; list.innerHTML = ''; app.hidden = true; drop.classList.remove('is-compact');
      ui.state('empty').step(1).progress(false); T.notice($('#note', root), null); stats();
    }
    async function run(bump) {
      if (bump) ver++;
      if (running) return; running = true;
      try {
        for (;;) {
          var my = ver, todo = items.filter(function (it) { return it.ver !== my; });
          for (var i = 0; i < todo.length; i++) { if (ver !== my) break; ui.progress(items.length - todo.length + i, items.length); await one(todo[i], my); }
          if (ver === my || lim.bad) break;
        }
      } finally { running = false; if (!timer) pending = false; stats(); }
    }
    async function one(it, my) {
      it.li.classList.add('is-busy'); it.li.classList.remove('is-error');
      it.meta.textContent = S.kb(it.file.size) + ' · fitting ' + lim.words() + '…';
      try {
        if (!it.img) it.img = await load(it.file);
        var b = box(), bytes = lim.bytes(), least = lim.least();
        var same = !b && it.file.size <= bytes && it.file.size >= least;
        var r = same ? { blob: it.file, q: 1, w: it.img.naturalWidth || it.img.width, h: it.img.naturalHeight || it.img.height, under: true, scaled: false, kept: true } : await S.encodeUnder(it.img, { bytes: bytes, minBytes: least, w: b && b.w, h: b && b.h });
        r.ok = r.under && r.blob.size >= least;
        if (items.indexOf(it) < 0 || ver !== my) return;
        it.blob = r.blob; it.ver = my; it.r = r;
        if (it.url1) URL.revokeObjectURL(it.url1);
        it.url1 = URL.createObjectURL(r.blob); it.pic.src = it.url1; it.pic.alt = 'Result: ' + it.file.name;
        it.badge.textContent = !r.under ? 'Over ' + lim.kb + ' KB' : !r.ok ? 'Below ' + lim.min + ' KB' : lim.min ? lim.min + ' to ' + lim.kb + ' KB' : 'Under ' + lim.kb + ' KB';
        it.badge.classList.toggle('is-flat', !r.ok);
        it.meta.innerHTML = '';
        var a = doc.createElement('s'); a.textContent = S.kb(it.file.size);
        var bb = doc.createElement('b'); bb.textContent = S.kb(r.blob.size);
        if (r.kept) it.meta.append(a, ' · ' + r.w + ' × ' + r.h + ' px', doc.createElement('br'), 'Already ' + lim.words() + ', left as it was.');
        else it.meta.append(a, ' → ', bb, (lim.min && r.ok ? ', ' + lim.words() : '') + ' · ' + r.w + ' × ' + r.h + ' px · quality ' + Math.round(r.q * 100) + '%');
        if (r.kept) {}
        else if (!r.under) it.meta.append(doc.createElement('br'), 'This pixel size cannot get under ' + lim.kb + ' KB. Pick “Keep shape” or a smaller size.');
        else if (r.filler) it.meta.append(doc.createElement('br'), lim.filler());
        else if (r.scaled) it.meta.append(doc.createElement('br'), 'Made smaller in pixels so it stays sharp.');
        it.dl.disabled = false;
      } catch (e) {
        it.ver = my; it.blob = null; it.dl.disabled = true; it.li.classList.add('is-error');
        it.badge.textContent = 'Can’t open'; it.badge.classList.add('is-flat'); it.meta.textContent = why(it.file, e);
      }
      it.li.classList.remove('is-busy');
    }
    function stats() {
      var done = items.filter(function (it) { return it.blob && it.ver === ver; });
      var busy = pending || (running && items.some(function (it) { return it.ver !== ver; }));
      var btn = $('#dl-all', root); btn.disabled = busy || lim.bad || !done.length;
      btn.textContent = done.length > 1 ? 'Download ' + done.length + ' photos (ZIP)' : 'Download';
      var tp = studioButton(root, function () { return items.filter(function (it) { return it.blob && it.ver === ver; }).map(function (it) { return { blob: it.blob, name: outName(it), type: it.blob.type || 'image/jpeg' }; }); });
      if (tp) tp.disabled = btn.disabled;
      var sum = $('#sum', root), n = items.length;
      if (!n) { sum.textContent = ''; $('#res', root).hidden = true; return; }
      if (lim.bad) { ui.progress(false).state('ready'); sum.textContent = 'Check the size limit'; $('#res', root).hidden = true; return; }
      if (busy) { sum.innerHTML = '<span>Fitting <b>' + n + ' photo' + (n > 1 ? 's' : '') + '</b> ' + lim.words() + '…</span>'; ui.state('working'); return; }
      ui.progress(false);
      var ok = done.filter(function (it) { return it.r && it.r.ok; }).length;
      sum.innerHTML = '<span><b>' + ok + ' of ' + n + '</b> ' + lim.words() + '</span>';
      var big = done.reduce(function (m, it) { return Math.max(m, it.blob.size); }, 0);
      $('#res', root).hidden = !done.length;
      if (T.countUp) T.countUp($('#res-v', root), big, function (v) { return S.kb(v); });
      $('#res-d', root).textContent = ok === n ? '✓ Every file fits' : (n - ok) + (lim.min ? ' file(s) do not fit' : ' file(s) too big');
      $('#res-m', root).style.setProperty('--v', String(Math.min(1, big / lim.bytes())));
      $('#res-f', root).textContent = 'Largest file of ' + n + ' · limit ' + lim.kb + ' KB (' + T.num(lim.bytes()) + ' bytes)';
      if (root.getAttribute('data-state') === 'working') { ui.state('ready'); T.announce(ok + ' of ' + n + ' ' + lim.words()); }
    }
    $('#dl-all', root).addEventListener('click', function () {
      var ready = items.filter(function (it) { return it.blob && it.ver === ver; });
      T.saveAll(ready.map(function (it) { return { blob: it.blob, name: outName(it) }; }), 'justedit-under-' + lim.kb + 'kb.zip');
      ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved ' + ready.length + ' photo' + (ready.length > 1 ? 's' : ''), text: 'Each one is ' + lim.words() + '. ' + T.where(ready.length), actions: [{ label: 'Add more photos', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate(ready.length > 1 ? 'Downloading ' + ready.length + ' photos' : 'Downloaded');
    });
    $('#clear', root).addEventListener('click', reset);
    S._target = { items: function () { return items; }, set: function (kb, min) { lim.set(kb, min); } };
  }

  /* =====================================================================
     2. Format converters: png-to-jpg, webp-to-png …
     ===================================================================== */
  function mountConvert(root, cfg) {
    var ui = T.app(root);
    var webp = canWebp();
    var prefs = T.prefs('convert-' + cfg.slug, { q: 92, bg: '#FFFFFF' });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), list = $('#list', root), q = $('#q', root), qv = $('#qv', root), bg = $('#bg', root);
    var to = cfg.to, items = [], ver = 0, running = false, timer = 0, pending = false;
    q.value = P.q; qv.textContent = P.q + '%'; bg.value = P.bg;
    var wb = $('#fmt [data-v="image/webp"]', root);
    if (!webp && wb) { wb.disabled = true; wb.title = 'This browser cannot save WebP'; if (to === 'image/webp') { to = 'image/png'; $('#webp-note', root).hidden = false; } }
    var fchips = chipsOf($('#fmt', root), function (v) { to = v; sync(); schedule(); });
    fchips.set(to, true);
    function sync() { $('#q-row', root).hidden = to === 'image/png'; $('#bg-row', root).hidden = to !== 'image/jpeg'; $('#dl-all', root).setAttribute('data-to', EXT[to]); }
    sync();
    q.addEventListener('input', function () { qv.textContent = q.value + '%'; schedule(); });
    q.addEventListener('change', function () { prefs.set({ q: +q.value }); });
    bg.addEventListener('input', function () { prefs.set({ bg: bg.value }); schedule(); });
    var input = T.drop(drop, { accept: cfg.accept || 'image/*,.heic,.heif', multiple: true, paste: true, onFiles: add, heic: 'keep' });
    function schedule() {
      if (!items.length) return;
      pending = true; items.forEach(function (it) { it.dl.disabled = true; it.li.classList.add('is-busy'); });
      stats(); clearTimeout(timer); timer = setTimeout(function () { timer = 0; run(true); }, 220);
    }
    function add(files) {
      var imgs = files.filter(isImage);
      if (!imgs.length) { say('Please choose picture files'); return; }
      imgs.forEach(function (f) { var it = card(f); items.push(it); list.appendChild(it.li); });
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      run(); stats();
    }
    function card(file) {
      var it = { file: file, ver: -1 };
      var li = doc.createElement('li'); li.className = 'tl-card tl-rows-card is-busy'; li.style.setProperty('--i', String(items.length % 12));
      li.innerHTML = '<div class="tl-card-media tl-sz-check"><img alt=""><span class="tl-save is-flat">…</span></div>' +
        T.cardBody('');
      it.li = li; it.pic = $('img', li); it.badge = $('.tl-save', li); it.meta = $('.tl-card-meta', li);
      $('.tl-card-name', li).textContent = file.name; $('.tl-card-name', li).title = file.name;
      it.meta.textContent = S.kb(file.size) + ' · waiting…';
      it.dl = $('[data-a="dl"]', li); it.rm = $('[data-a="rm"]', li);
      T.cardActions(li, file.name);
      it.dl.addEventListener('click', function () { if (it.blob && !pending) { dl(it.blob, outName(it)); say('Saved ' + outName(it)); } });
      it.rm.addEventListener('click', function () { if (it.url) URL.revokeObjectURL(it.url); it.li.remove(); items.splice(items.indexOf(it), 1); if (!items.length) reset(); else stats(); });
      return it;
    }
    function outName(it) { return base(it.file.name) + '.' + EXT[it.type || to]; }
    function reset() {
      items.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); });
      items = []; list.innerHTML = ''; app.hidden = true; drop.classList.remove('is-compact');
      ui.state('empty').step(1).progress(false); T.notice($('#note', root), null); stats();
    }
    async function run(bump) {
      if (bump) ver++;
      if (running) return; running = true;
      try {
        for (;;) {
          var my = ver, todo = items.filter(function (it) { return it.ver !== my; });
          for (var i = 0; i < todo.length; i++) { if (ver !== my) break; ui.progress(items.length - todo.length + i, items.length); await one(todo[i], my); }
          if (ver === my) break;
        }
      } finally { running = false; if (!timer) pending = false; stats(); }
    }
    async function one(it, my) {
      it.li.classList.add('is-busy'); it.li.classList.remove('is-error');
      try {
        /* A HEIC photo arrives as a canvas (about 50 MB for 12 megapixels), so a big batch reads it again when a setting
           changes instead of keeping every one in memory. An <img> the browser manages itself is kept. */
        var src = it.img || await load(it.file);
        if (!src.getContext || items.length <= 4) it.img = src;
        var d = dims(src), c = canvas(d.w, d.h), ctx = c.getContext('2d');
        if (to === 'image/jpeg') { ctx.fillStyle = bg.value || '#FFFFFF'; ctx.fillRect(0, 0, d.w, d.h); }
        ctx.drawImage(src, 0, 0, d.w, d.h);
        if (src.getContext && it.img !== src) src.width = src.height = 0;
        var blob = await toBlob(c, to, to === 'image/png' ? undefined : q.value / 100);
        if (!blob) throw new Error('encode');
        if (items.indexOf(it) < 0 || ver !== my) return;
        it.blob = blob; it.type = blob.type || to; it.ver = my;
        if (it.url) URL.revokeObjectURL(it.url);
        it.url = URL.createObjectURL(blob); it.pic.src = it.url; it.pic.alt = EXT[it.type].toUpperCase() + ' preview of ' + it.file.name;
        it.badge.textContent = EXT[it.type].toUpperCase();
        it.badge.classList.remove('is-flat');
        it.meta.innerHTML = '';
        var a = doc.createElement('span'); a.textContent = S.kb(it.file.size) + ' → ';
        var b = doc.createElement('b'); b.textContent = S.kb(blob.size);
        it.meta.append(a, b, ' · ' + d.w + ' × ' + d.h + ' px');
        it.dl.disabled = false;
      } catch (e) {
        it.ver = my; it.blob = null; it.dl.disabled = true; it.li.classList.add('is-error');
        it.badge.textContent = 'Can’t open'; it.badge.classList.add('is-flat'); it.meta.textContent = why(it.file, e);
      }
      it.li.classList.remove('is-busy');
    }
    function stats() {
      var done = items.filter(function (it) { return it.blob && it.ver === ver; });
      var busy = pending || (running && items.some(function (it) { return it.ver !== ver; }));
      var btn = $('#dl-all', root); btn.disabled = busy || !done.length;
      btn.textContent = done.length > 1 ? 'Download ' + done.length + ' files' + (T.zips && T.zips(done.length) ? ' (ZIP)' : '') : 'Download ' + EXT[to].toUpperCase();
      var tp = studioButton(root, function () { return items.filter(function (it) { return it.blob && it.ver === ver; }).map(function (it) { return { blob: it.blob, name: outName(it), type: it.blob.type }; }); });
      if (tp) tp.disabled = btn.disabled;
      var n = items.length, sum = $('#sum', root);
      if (!n) { sum.textContent = ''; return; }
      if (busy) { sum.innerHTML = 'Converting <b>' + n + '</b> to ' + EXT[to].toUpperCase() + '…'; ui.state('working'); return; }
      ui.progress(false);
      sum.innerHTML = '<span><b>' + done.length + ' of ' + n + '</b> ready as ' + EXT[to].toUpperCase() + '</span>';
      if (root.getAttribute('data-state') === 'working') { ui.state('ready'); T.announce(done.length + ' ready as ' + EXT[to].toUpperCase()); }
    }
    $('#dl-all', root).addEventListener('click', function () {
      var ready = items.filter(function (it) { return it.blob && it.ver === ver; });
      T.saveAll(ready.map(function (it) { return { blob: it.blob, name: outName(it) }; }), 'justedit-' + EXT[to] + '.zip');
      ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved ' + ready.length + ' file' + (ready.length > 1 ? 's' : ''), text: T.zips(ready.length) ? 'They are together in one ZIP file in your Downloads folder. Open it to see your pictures.' : 'Check your Downloads folder.', actions: [{ label: 'Convert more', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate('Converted');
    });
    $('#clear', root).addEventListener('click', reset);
  }

  /* =====================================================================
     3. Signature: trim, clean, size, KB limit
     ===================================================================== */
  /* Otsu's threshold on the luminance histogram: the split between paper and ink */
  function otsu(hist, total) {
    var sum = 0, i; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sB = 0, wB = 0, best = 0, t = 160;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; var wF = total - wB; if (!wF) break;
      sB += i * hist[i]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; t = i; }
    }
    return t;
  }
  /* cleans a signature photo: paper to white, ink to a solid colour, trimmed to the ink with a margin */
  S.cleanSignature = function (src, o) {
    o = o || {};
    var d = dims(src), scale = Math.min(1, 1800 / Math.max(d.w, d.h));
    var w = Math.max(1, Math.round(d.w * scale)), h = Math.max(1, Math.round(d.h * scale));
    var c = canvas(w, h), ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
    var im = ctx.getImageData(0, 0, w, h), p = im.data, n = w * h, lum = new Uint8Array(n), hist = new Uint32Array(256);
    for (var i = 0, j = 0; i < n; i++, j += 4) { var l = (p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114) | 0; lum[i] = l; hist[l]++; }
    /* uneven light: compare each pixel with its local paper level (a coarse max filter) */
    var auto = otsu(hist, n), thr = o.threshold != null ? o.threshold : Math.min(235, auto + 12);
    var ink = o.ink === 'blue' ? [16, 44, 140] : o.ink === 'black' ? [17, 17, 17] : null;
    var minX = w, minY = h, maxX = -1, maxY = -1, soft = 24;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var k = y * w + x, q = k * 4, L = lum[k];
        if (L >= thr) { p[q] = p[q + 1] = p[q + 2] = 255; continue; }
        var a = Math.min(1, (thr - L) / soft);
        if (a > 0.5) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        var r = ink ? ink[0] : Math.max(0, p[q] * 0.7), g = ink ? ink[1] : Math.max(0, p[q + 1] * 0.7), b = ink ? ink[2] : Math.max(0, p[q + 2] * 0.7);
        p[q] = Math.round(255 - (255 - r) * a); p[q + 1] = Math.round(255 - (255 - g) * a); p[q + 2] = Math.round(255 - (255 - b) * a);
      }
    }
    ctx.putImageData(im, 0, 0);
    if (maxX < 0) return { canvas: c, box: { x: 0, y: 0, w: w, h: h }, threshold: thr, auto: auto, empty: true };
    var pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06) + 4;
    var bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad), bw = Math.min(w, maxX + pad + 1) - bx, bh = Math.min(h, maxY + pad + 1) - by;
    return { canvas: c, box: { x: bx, y: by, w: bw, h: bh }, threshold: thr, auto: auto, empty: false };
  };
  /* fits the trimmed ink into a w × h box (contain, centred, white around it) */
  function containDraw(src, box) {
    return function (ctx, w, h) {
      var pad = 0.06, aw = w * (1 - pad * 2), ah = h * (1 - pad * 2), s = Math.min(aw / box.w, ah / box.h);
      var dw = box.w * s, dh = box.h * s;
      drawShrunk(ctx, src, box, (w - dw) / 2, (h - dh) / 2, dw, dh);
    };
  }
  function mountSignature(root) {
    var ui = T.app(root);
    var prefs = T.prefs('resize-signature', { size: '140x60', kb: 20, min: 0, ink: 'keep' });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), stage = $('#stage', root), out = $('#out', root);
    var thrIn = $('#thr', root), thrV = $('#thrv', root);
    var size = P.size, ink = P.ink, file = null, img = null, clean = null, result = null, timer = 0, busy = false, again = false;
    var sc = chipsOf($('#sizes', root), function (v) { size = v; $('#custom', root).hidden = v !== 'custom'; prefs.set({ size: v }); schedule(); });
    sc.set(size, true); $('#custom', root).hidden = size !== 'custom';
    var lim = limits(root, { kb: P.kb, min: P.min, low: 2, high: 2000, changed: function () { if (!lim.bad) prefs.set({ kb: lim.kb, min: lim.min }); schedule(); } });
    var ic = chipsOf($('#inks', root), function (v) { ink = v; prefs.set({ ink: v }); schedule(true); });
    ic.set(ink, true);
    thrIn.addEventListener('input', function () { thrV.textContent = thrIn.value; schedule(true); });
    $$('#pw, #ph', root).forEach(function (el) { el.addEventListener('input', function () { if (size === 'custom') schedule(); }); });
    var input = T.drop(drop, { accept: 'image/*', multiple: false, paste: true, onFiles: function (fs) { var f = fs.filter(isImage)[0]; if (!f) { say('Please choose a photo of your signature'); return; } open(f); } });
    async function open(f) {
      file = f; clean = null;
      try { img = await load(f); } catch (e) { T.notice($('#note', root), { kind: 'error', title: 'Could not open the photo', text: why(f, e) }); return; }
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      thrIn.dataset.auto = ''; schedule(true);
    }
    function box() {
      if (size === 'trim') return null;
      if (size === 'custom') { var w = Math.round(num($('#pw', root), 0)), h = Math.round(num($('#ph', root), 0)); return w >= 16 && h >= 16 && w <= 4000 && h <= 4000 ? { w: w, h: h } : null; }
      var m = /^(\d+)x(\d+)$/.exec(size); return m ? { w: +m[1], h: +m[2] } : null;
    }
    function schedule(reclean) {
      if (!img) return;
      if (reclean) clean = null;
      $('#dl', root).disabled = true; stage.classList.add('is-busy');
      clearTimeout(timer);
      if (lim.bad) { $('#meta', root).textContent = 'Check the size limit'; $('#res', root).hidden = true; return; }
      timer = setTimeout(go, 200);
    }
    async function go() {
      if (busy) { again = true; return; }
      busy = true;
      try {
        if (!clean) {
          var auto = !thrIn.dataset.auto;
          clean = S.cleanSignature(img, { threshold: auto ? null : +thrIn.value, ink: ink === 'keep' ? null : ink });
          if (auto) { thrIn.value = clean.threshold; thrV.textContent = clean.threshold; thrIn.dataset.auto = '1'; }
        }
        var b = box(), bytes = lim.bytes(), least = lim.least();
        var tw = b ? b.w : clean.box.w, th = b ? b.h : clean.box.h;
        result = await S.encodeUnder(clean.canvas, { bytes: bytes, minBytes: least, w: tw, h: th, draw: containDraw(clean.canvas, clean.box) });
        if (lim.bad) return;   /* the limits were changed while this one was being made */
        var u = URL.createObjectURL(result.blob);
        if (out.dataset.url) URL.revokeObjectURL(out.dataset.url);
        out.dataset.url = u; out.src = u; out.alt = 'Cleaned signature, ' + result.w + ' × ' + result.h + ' pixels';
        $('#meta', root).innerHTML = '';
        var bb = doc.createElement('b'); bb.textContent = S.kb(result.blob.size);
        var ok = result.under && result.blob.size >= least;
        $('#meta', root).append(bb, (lim.min && ok ? ', ' + lim.words() : '') + ' · ' + result.w + ' × ' + result.h + ' px · JPG');
        $('#res', root).hidden = false;
        if (T.countUp) T.countUp($('#res-v', root), result.blob.size, function (v) { return S.kb(v); });
        $('#res-d', root).textContent = ok ? '✓ ' + lim.words().replace(/^./, function (c) { return c.toUpperCase(); }) : (result.under ? 'Below ' + lim.min : 'Over ' + lim.kb) + ' KB';
        $('#res-m', root).style.setProperty('--v', String(Math.min(1, result.blob.size / bytes)));
        $('#res-f', root).textContent = clean.empty ? 'No ink was found: try moving the paper slider to the right.' : result.filler ? lim.filler() : 'Limit ' + lim.kb + ' KB (' + T.num(bytes) + ' bytes)';
        $('#dl', root).disabled = false; stage.classList.remove('is-busy');
        ui.state('ready');
        T.announce('Signature ready, ' + S.kb(result.blob.size));
      } catch (e) {
        T.notice($('#note', root), { kind: 'error', title: 'Could not make the signature', text: 'This browser could not save the picture. Try a smaller photo.' });
      } finally { busy = false; if (again) { again = false; go(); } }
    }
    $('#dl', root).addEventListener('click', function () {
      if (!result) return;
      var name = base(file.name) + '-signature-' + result.w + 'x' + result.h + '.jpg';
      dl(result.blob, name); ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved your signature', text: name + ', ' + S.kb(result.blob.size) + '. Check your Downloads folder.', actions: [{ label: 'Use another photo', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate('Downloaded');
    });
    $('#reset-thr', root).addEventListener('click', function () { thrIn.dataset.auto = ''; schedule(true); });
    $('#clear', root).addEventListener('click', function () { img = null; file = null; clean = null; result = null; app.hidden = true; drop.classList.remove('is-compact'); ui.state('empty').step(1); T.notice($('#note', root), null); });
    S._sig = { result: function () { return result; }, clean: function () { return clean; } };
  }

  /* =====================================================================
     4. Passport-size photo: crop to a preset, plain background, print sheet
     ===================================================================== */
  /* head: fraction of the photo height from chin to crown that the guide marks; top: gap above the crown */
  var PRESETS = {
    '35x45': { w: 35, h: 45, label: '35 × 45 mm', head: 0.76, top: 0.08 },
    '51x51': { w: 50.8, h: 50.8, label: '2 × 2 in', head: 0.6, top: 0.13 },
    '50x70': { w: 50, h: 70, label: '50 × 70 mm', head: 0.5, top: 0.14 },
    '33x48': { w: 33, h: 48, label: '33 × 48 mm', head: 0.66, top: 0.09 }
  };
  S.PRESETS = PRESETS;
  /* the print sheet: as many copies as fit (or n), 2 mm apart, with thin cut lines, centred. The paper is used upright or
     on its side, whichever holds more (4 × 6 in: 8 photos of 35 × 45 mm on its side, 3 mm from the edge). */
  function grid(p, w, h, margin) {
    var c = Math.max(1, Math.floor((w - margin * 2 + 2) / (p.w + 2) + 1e-6)), r = Math.max(1, Math.floor((h - margin * 2 + 2) / (p.h + 2) + 1e-6));
    return { cols: c, rows: r, max: c * r, w: w, h: h };
  }
  S.sheet = function (photo, preset, paper, n, dpi) {
    dpi = dpi || 300;
    var mm = function (v) { return v / 25.4 * dpi; };
    var P = paper === 'a4' ? { w: 210, h: 297, m: 8 } : { w: 101.6, h: 152.4, m: 3 };
    var up = grid(preset, P.w, P.h, P.m), side = grid(preset, P.h, P.w, P.m), g = side.max > up.max ? side : up;
    var W = Math.round(mm(g.w)), H = Math.round(mm(g.h)), gap = mm(2), margin = mm(P.m);
    var pw = mm(preset.w), ph = mm(preset.h), cols = g.cols, max = g.max, count = Math.max(1, Math.min(max, n || max));
    var usedRows = Math.ceil(count / cols), usedCols = Math.min(cols, count);
    var c = canvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    var x0 = (W - (usedCols * pw + (usedCols - 1) * gap)) / 2;
    /* a full sheet sits in the middle; a part-filled one starts at the top, so the rest of the paper can be used again */
    var y0 = usedRows === g.rows ? (H - (usedRows * ph + (usedRows - 1) * gap)) / 2 : margin;
    ctx.imageSmoothingQuality = 'high';
    for (var i = 0; i < count; i++) {
      var cx = x0 + (i % cols) * (pw + gap), cy = y0 + Math.floor(i / cols) * (ph + gap);
      ctx.drawImage(photo, Math.round(cx), Math.round(cy), Math.round(pw), Math.round(ph));
      ctx.strokeStyle = '#B8B8B8'; ctx.lineWidth = Math.max(1, dpi / 300);
      ctx.strokeRect(Math.round(cx) - 0.5, Math.round(cy) - 0.5, Math.round(pw) + 1, Math.round(ph) + 1);
    }
    return { canvas: c, count: count, max: max, cols: cols, rows: usedRows, mm: { w: g.w, h: g.h } };
  };
  /* one JPG as a one-page PDF of exactly mm.w × mm.h, so 100% in any print app is the real size */
  S.jpegPdf = function (blob, px, mm) {
    return blob.arrayBuffer().then(function (buf) {
      var parts = [], at = 0, offs = [], enc = new TextEncoder();
      var pt = function (v) { return String(Math.round(v / 25.4 * 72 * 1000) / 1000); }, w = pt(mm.w), h = pt(mm.h), draw = 'q ' + w + ' 0 0 ' + h + ' 0 0 cm /P Do Q';
      var add = function (x) { var b = typeof x === 'string' ? enc.encode(x) : new Uint8Array(x); parts.push(b); at += b.length; };
      var obj = function (head, body) { offs.push(at); add(offs.length + ' 0 obj\n' + head + '\n'); if (body) { add('stream\n'); add(body); add('\nendstream\n'); } add('endobj\n'); };
      add('%PDF-1.4\n%\u00e2\u00e3\n');
      obj('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
      obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
      obj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h + '] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>');
      obj('<< /Type /XObject /Subtype /Image /Width ' + px.w + ' /Height ' + px.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + buf.byteLength + ' >>', buf);
      obj('<< /Length ' + draw.length + ' >>', draw);
      var xref = at;
      add('xref\n0 ' + (offs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (o) { return ('000000000' + o).slice(-10) + ' 00000 n \n'; }).join(''));
      add('trailer\n<< /Size ' + (offs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
      return new Blob(parts, { type: 'application/pdf' });
    });
  };
  function mountPassport(root) {
    var ui = T.app(root);
    var prefs = T.prefs('passport-photo', { preset: '35x45', bg: '#FFFFFF', paper: '4x6', kb: 0, min: 0 });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), frame = $('#frame', root), pic = $('#pic', root), zoom = $('#zoom', root);
    var preset = PRESETS[P.preset] ? P.preset : '35x45', bgc = P.bg, paper = P.paper;
    var file = null, img = null, cut = null, st = { x: 0, y: 0, s: 1 }, fit = 1, rendered = null;
    var pc = chipsOf($('#presets', root), function (v) { preset = v; prefs.set({ preset: v }); layout(true); });
    pc.set(preset, true);
    var bc = chipsOf($('#bgs', root), function (v) { bgc = v; prefs.set({ bg: v }); paintPic(); });
    bc.set(bgc, true);
    var sc = chipsOf($('#papers', root), function (v) { paper = v; prefs.set({ paper: v }); sheetInfo(); });
    var many = $('#sheet-many', root);
    sc.set(paper, true);
    var lim = limits(root, { kb: P.kb, min: P.min, low: 5, high: 5000, none: true, changed: function () { if (!lim.bad) prefs.set({ kb: lim.kb, min: lim.min }); $('#dl', root).disabled = lim.bad; } });
    var input = T.drop(drop, { accept: 'image/*', multiple: false, paste: true, onFiles: function (fs) { var f = fs.filter(isImage)[0]; if (!f) { say('Please choose a photo'); return; } open(f); } });
    async function open(f) {
      file = f; cut = null; $('#cut-state', root).textContent = '';
      try { img = await load(f); } catch (e) { T.notice($('#note', root), { kind: 'error', title: 'Could not open the photo', text: why(f, e) }); return; }
      drop.classList.add('is-compact'); app.hidden = false; ui.state('ready').step(2); T.notice($('#note', root), null);
      $('#bg-cut', root).disabled = false;
      layout(true); paintPic();
    }
    function pr() { return PRESETS[preset]; }
    function minZoom() { return cut ? 0.6 : 1; }
    /* the frame keeps the preset's shape; the photo sits under it, panned and zoomed */
    function layout(reset) {
      var p = pr();
      frame.style.aspectRatio = p.w + ' / ' + p.h;
      $('#guide', root).style.setProperty('--head', String(p.head)); $('#guide', root).style.setProperty('--top', String(p.top));
      $('#size-l', root).textContent = p.label + ' · ' + S.mmToPx(p.w) + ' × ' + S.mmToPx(p.h) + ' px at 300 dpi';
      if (!img) return;
      requestAnimationFrame(function () {
        var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img), was = fit;
        fit = Math.max(fw / d.w, fh / d.h);
        if (!reset) { st.x *= fit / was; st.y *= fit / was; }   /* a phone turned on its side: the same crop in a frame of another size */
        if (reset) { st.s = 1; zoom.value = 1; st.x = 0; st.y = 0; }
        clamp(); place(); sheetInfo();
      });
    }
    function clamp() {
      var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img), k = fit * st.s;
      /* zoomed out past the frame (only with a plain background): the photo moves inside the frame instead */
      var mx = Math.abs(d.w * k - fw) / 2, my = Math.abs(d.h * k - fh) / 2;
      if (!cut) { mx = Math.max(0, (d.w * k - fw) / 2); my = Math.max(0, (d.h * k - fh) / 2); }
      st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y));
    }
    function place() { var k = fit * st.s; pic.style.transform = 'translate(-50%, -50%) translate(' + st.x + 'px,' + st.y + 'px) scale(' + k + ')'; }
    function paintPic() {
      if (!img) return;
      var d = dims(img), c = canvas(d.w, d.h), ctx = c.getContext('2d');
      if (cut) { ctx.fillStyle = bgc; ctx.fillRect(0, 0, d.w, d.h); ctx.drawImage(cut, 0, 0, d.w, d.h); }
      else ctx.drawImage(img, 0, 0, d.w, d.h);
      rendered = c;
      pic.width = d.w; pic.height = d.h; pic.getContext('2d').drawImage(c, 0, 0);
      $('#bg-row', root).classList.toggle('is-off', !cut);
      /* With a plain background the photo may be zoomed out past the frame: the colour fills the space, so a photo
         cropped close to the hair can get room above the head. With the original background it must cover the frame. */
      zoom.min = String(minZoom());
      frame.style.backgroundColor = cut ? bgc : '';
      if (st.s < minZoom()) { st.s = minZoom(); zoom.value = st.s; }
      if (fit) { clamp(); place(); }
    }
    zoom.addEventListener('input', function () { st.s = +zoom.value; clamp(); place(); });
    /* one finger or the mouse moves the photo; two fingers zoom it around the point between them and move it; the wheel and
       the slider zoom; the arrow keys move it */
    var pts = {}, drag = null;
    function grab() {
      var l = Object.keys(pts).map(function (k) { return pts[k]; });
      drag = !l.length ? null : { n: l.length, x: l.length > 1 ? (l[0].x + l[1].x) / 2 : l[0].x, y: l.length > 1 ? (l[0].y + l[1].y) / 2 : l[0].y, d: l.length > 1 ? Math.max(1, Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y)) : 0, sx: st.x, sy: st.y, s: st.s };
      if (drag && drag.n > 1) { var r = frame.getBoundingClientRect(); drag.ox = drag.x - r.left - r.width / 2; drag.oy = drag.y - r.top - r.height / 2; }
      frame.classList.toggle('is-drag', !!drag);
    }
    frame.addEventListener('pointerdown', function (e) {
      if (!img || Object.keys(pts).length > 1) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { frame.setPointerCapture(e.pointerId); } catch (x) { /* the finger is gone already */ }
      grab();
    });
    frame.addEventListener('pointermove', function (e) {
      if (!drag || !pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var l = Object.keys(pts).map(function (k) { return pts[k]; });
      if (drag.n < 2) { st.x = drag.sx + e.clientX - drag.x; st.y = drag.sy + e.clientY - drag.y; }
      else {
        st.s = Math.max(minZoom(), Math.min(4, drag.s * Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) / drag.d));
        var k = st.s / drag.s, mx = (l[0].x + l[1].x) / 2, my = (l[0].y + l[1].y) / 2;
        st.x = drag.ox - (drag.ox - drag.sx) * k + mx - drag.x; st.y = drag.oy - (drag.oy - drag.sy) * k + my - drag.y;
        zoom.value = st.s;
      }
      clamp(); place();
    });
    var end = function (e) { delete pts[e.pointerId]; grab(); };
    frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
    frame.addEventListener('wheel', function (e) { if (!img) return; e.preventDefault(); st.s = Math.max(minZoom(), Math.min(4, st.s * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); zoom.value = st.s; clamp(); place(); }, { passive: false });
    frame.addEventListener('keydown', function (e) {
      var m = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
      if (m && img) { e.preventDefault(); st.x += m[0]; st.y += m[1]; clamp(); place(); }
      if ((e.key === '+' || e.key === '=') && img) { st.s = Math.min(4, st.s + 0.1); zoom.value = st.s; clamp(); place(); }
      if (e.key === '-' && img) { st.s = Math.max(minZoom(), st.s - 0.1); zoom.value = st.s; clamp(); place(); }
    });
    window.addEventListener('resize', function () { if (img) layout(false); });
    /* the crop in source pixels, from what the frame shows */
    S._passportCrop = function () {
      var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img), k = fit * st.s;
      var cw = fw / k, ch = fh / k, cx = d.w / 2 - st.x / k, cy = d.h / 2 - st.y / k;
      return { x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch };
    };
    function photo() {
      var p = pr(), w = S.mmToPx(p.w), h = S.mmToPx(p.h), r = S._passportCrop();
      var src = rendered || img, d = dims(src);
      if (r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= d.w + 0.5 && r.y + r.h <= d.h + 0.5) return paint(src, w, h, { crop: r, bg: bgc });
      /* zoomed out: the whole photo is drawn where the frame shows it, on the background colour (a source rectangle
         outside the picture draws nothing in some Safari versions, so the destination is placed instead) */
      return paint(src, w, h, { bg: bgc, draw: function (ctx, W) { var k = W / r.w; ctx.drawImage(src, 0, 0, d.w, d.h, -r.x * k, -r.y * k, d.w * k, d.h * k); } });
    }
    S._passportPhoto = photo;
    function sheetInfo() {
      if (!img) return;
      var s = S.sheet(canvas(1, 1), pr(), paper, 0, 30), was = +many.value || 0;
      $('#sheet-n', root).textContent = s.max + ' photos fit on ' + paperName() + ' paper';
      if (many.options.length !== s.max) {
        many.textContent = '';
        for (var i = 0; i < s.max; i++) { var o = doc.createElement('option'); o.value = i; o.textContent = i ? String(i) : 'As many as fit (' + s.max + ')'; many.appendChild(o); }
        many.value = was < s.max ? was : 0;
      }
    }
    function paperName() { return paper === 'a4' ? 'A4' : '4 × 6 in'; }
    $('#bg-cut', root).addEventListener('click', async function () {
      var btn = this; if (!img) return;
      btn.disabled = true; btn.setAttribute('aria-busy', 'true');
      var stateEl = $('#cut-state', root);
      try {
        if (!global.LE || !LE.bgRemove) {
          stateEl.textContent = 'Loading the background remover…';
          await new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = (doc.documentElement.getAttribute('data-root') || '') + 'assets/js/le-bgremove.js'; s.onload = res; s.onerror = rej; doc.head.appendChild(s); });
        }
        var B = LE.bgRemove, id = 'u2net_human_seg-int8';
        if (B.isCached && !(await B.isCached(id)) && B.isCached('u2netp') && (await B.isCached('u2netp'))) id = 'u2netp';
        var r = await B.cutout(img, { model: id, onProgress: function (p) { var f = p && !p.stage && !p.cached && p.fraction != null ? p.fraction : null; stateEl.textContent = f != null && f < 1 ? 'Downloading the people model once: ' + Math.round(f * 100) + '%' : 'Finding the person…'; } });
        cut = B.applyMask(img, r.mask, dims(img).w, dims(img).h);
        stateEl.textContent = 'Background replaced. Pick a colour below. Zoom can now go below 1 to add space around the head.';
        if (bgc === '#FFFFFF' || !bgc) bc.set('#FFFFFF', true);
        paintPic();
      } catch (e) {
        var code = e && e.code;
        stateEl.textContent = code === 'offline' ? 'You are offline, and the people model is not on this device yet. Connect once and try again.' : code === 'no-subject' ? 'No person was found. Try a photo with your face and shoulders.' : code === 'memory' ? 'This device ran out of memory. Try a smaller photo.' : 'The background could not be replaced on this device. Stand in front of a plain light wall instead.';
      } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
    });
    $('#bg-keep', root).addEventListener('click', function () { cut = null; $('#cut-state', root).textContent = 'Original background kept.'; paintPic(); });
    $('#dl', root).addEventListener('click', async function () {
      if (!img) return;
      var c = photo(), name = base(file.name) + '-photo-' + preset + '.jpg', blob, r = null, W = c.width, H = c.height;
      if (lim.kb || lim.min) { r = await S.encodeUnder(c, { bytes: (lim.bytes() || 2e7) - 18, minBytes: lim.least(), w: c.width, h: c.height, crop: { x: 0, y: 0, w: c.width, h: c.height } }); blob = r.blob; if (!r.under) say('It could not get under ' + lim.kb + ' KB at this size'); }
      else blob = await toBlob(c, 'image/jpeg', 0.92);
      blob = await LE.dpi.withDpi(blob, 300);   /* at most 18 bytes more, left free above */
      dl(blob, name); ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved your photo', text: name + ', ' + W + ' × ' + H + ' px, ' + S.kb(blob.size) + (r && r.under && lim.min ? ', ' + lim.words() : '') + '.' + (r && r.filler ? ' ' + lim.filler() : '') });
      if (IT.celebrate) IT.celebrate('Downloaded');
    });
    async function sheet(btn, pdf) {
      if (!img || btn.getAttribute('aria-busy') === 'true') return;
      btn.setAttribute('aria-busy', 'true');
      try {
        var s = S.sheet(photo(), pr(), paper, +many.value || 0, 300), px = { w: s.canvas.width, h: s.canvas.height };
        var blob = await LE.dpi.withDpi(await toBlob(s.canvas, 'image/jpeg', 0.94), 300);
        s.canvas.width = s.canvas.height = 0;
        if (pdf) blob = await S.jpegPdf(blob, px, s.mm);
        var name = base(file.name) + '-print-' + (paper === 'a4' ? 'a4' : '4x6') + '-' + s.count + 'up.' + (pdf ? 'pdf' : 'jpg');
        dl(blob, name); ui.state('done').step(3);
        T.notice($('#note', root), { kind: 'done', title: 'Saved the print sheet', text: s.count + (s.count === 1 ? ' photo' : ' photos') + ' on ' + paperName() + ' paper' + (pdf ? '.' : ' at 300 dpi.') + ' Print at 100% (actual size), not “fit to page”.' });
      } catch (e) {
        T.notice($('#note', root), { kind: 'error', title: 'Could not make the print sheet', text: 'This browser ran out of memory. Close other tabs and try again.' });
      } finally { btn.removeAttribute('aria-busy'); }
    }
    $('#dl-sheet', root).addEventListener('click', function () { sheet(this, false); });
    $('#dl-sheet-pdf', root).addEventListener('click', function () { sheet(this, true); });
    $('#clear', root).addEventListener('click', function () { img = null; cut = null; app.hidden = true; drop.classList.remove('is-compact'); ui.state('empty').step(1); T.notice($('#note', root), null); });
  }

  S.mount = function (kind, el, cfg) {
    el = el || $('#tool');
    if (kind === 'target') return mountTarget(el, cfg || {});
    if (kind === 'convert') return mountConvert(el, cfg || {});
    if (kind === 'signature') return mountSignature(el, cfg || {});
    if (kind === 'passport') return mountPassport(el, cfg || {});
  };
})(window);
