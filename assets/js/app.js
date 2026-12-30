/* The studios' first paint block (docs/FEEDBACK.md, "The first paint of the studios"): this script runs once every
   stylesheet before it has arrived or failed, so the page under the block is styled and the block can go. */
(function () { var f = document.getElementById('le-first'); if (f) f.remove(); })();
/* Those pages link their stylesheets in the body, under that block. A stylesheet a script adds later goes to the head,
   which would put it BEFORE them, so it would lose to them wherever the two say the same thing equally strongly (44 px
   targets, focus rings). On such a page it goes after them instead: the order there always was. */
(function () {
  var l = document.querySelectorAll('body > link[rel="stylesheet"]'), end, add = document.head && document.head.appendChild;
  if (!l.length || !add) return;
  end = l[l.length - 1].parentNode.insertBefore(document.createComment('stylesheets added later'), l[l.length - 1].nextSibling);
  document.head.appendChild = function (x) {
    return x && end.parentNode && (x.tagName === 'STYLE' || (x.tagName === 'LINK' && /\bstylesheet\b/.test(x.rel))) ? end.parentNode.insertBefore(x, end) : add.call(document.head, x);
  };
})();
/* Outgoing-request recorder for the Private by design panel (assets/js/le-trust.js). It only counts: every call is passed
   on unchanged and nothing is ever blocked or delayed. Resource Timing already lists finished requests; this adds what
   it cannot see (WebSockets, requests that failed before an answer), and keeps the timing buffer large enough. */
(function () {
  'use strict';
  if (window.LE_NET) return;
  /* Fetches are noted when they start (Resource Timing reports one only after its whole body has arrived); p0 marks
     from when, so the panel does not count them twice. */
  var N = window.LE_NET = { t0: Date.now(), p0: window.performance && performance.now ? performance.now() : 0, extra: [] };
  var ping = function () { try { if (N.onextra) N.onextra(); } catch (e) {} };
  var note = function (kind, url, why) { var x = { kind: kind, url: String(url && url.url || url || ''), why: why || '', at: Date.now() }; try { if (N.extra.length < 2000) N.extra.push(x); } catch (e) {} ping(); return x; };
  try { if (performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(3000); } catch (e) {}
  try {
    var f0 = window.fetch;
    if (typeof f0 === 'function') window.fetch = function (input) { var x = note('fetch', input, 'sent'); var p = f0.apply(window, arguments); p.then(null, function (e) { if (!(e && e.name === 'AbortError')) { x.why = 'failed'; ping(); } }); return p; };
  } catch (e) {}
  try {
    var X = window.XMLHttpRequest && XMLHttpRequest.prototype, open0 = X && X.open, send0 = X && X.send;
    if (open0 && send0) {
      X.open = function (m, u) { this.__leUrl = u; return open0.apply(this, arguments); };
      X.send = function () { var x = this; try { x.addEventListener('error', function () { note('xhr', x.__leUrl, 'failed'); }); } catch (e) {} return send0.apply(this, arguments); };
    }
  } catch (e) {}
  try {
    var WS = window.WebSocket;
    if (typeof WS === 'function') {
      var W = function (url, protocols) { note('websocket', url, 'opened'); return arguments.length > 1 ? new WS(url, protocols) : new WS(url); };
      W.prototype = WS.prototype;
      ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { W[k] = WS[k]; });
      window.WebSocket = W;
    }
  } catch (e) {}
})();

/* Storage that may say no (LE.safe). Browsers refuse storage in more ways than "full": Safari private windows and other
   short-lived profiles refuse to keep Blobs in IndexedDB ("Error preparing Blob/File data to be stored"), IndexedDB can
   be missing or throw when it is touched, its first open can stall (Safari), and a failed request can carry no error at
   all. Every module that keeps something goes through these helpers, so no failure is silent and none throws again:
     LE.safe.err(e, text)      always an Error with words a person can act on (.quota when the device is full)
     LE.safe.say(e, text)      its message
     LE.safe.pack(v)           a copy with every Blob/File turned into { leKind: 'bytes', type, buf, name, lastModified }
     LE.safe.unpack(v, depth)  the reverse, in place (records written either way read the same)
     LE.safe.idb()             the IndexedDB factory, or null when the browser has none or forbids it
     LE.safe.open(name, version, upgrade)   an open that never hangs and never rejects with nothing
     LE.safe.kv                the small "localeditor" / "kv" store tools use to hand work to a studio
     LE.safe.unsaved(reason)   says once (le-pwa.js shows it) that work is not being kept on this device
     LE.safe.ls                localStorage that never throws
   Existing records are never rewritten: the byte form is only written where a Blob was refused. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.safe) return;
  var KIND = 'bytes', DEPTH = 4;
  var FULL = 'This device is out of space for JustEdit. Download your work, then free up space in Storage.';
  var NOT_KEPT = 'That could not be saved on this device. Download your work to keep it.';
  function isBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
  function isPacked(v) { return !!v && typeof v === 'object' && v.leKind === KIND && !!v.buf && typeof v.buf.byteLength === 'number'; }
  function plain(v) { if (!v || typeof v !== 'object') return false; var p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; }
  function hasBlob(v, d) {
    d = d || 0;
    if (isBlob(v)) return true;
    if (!v || typeof v !== 'object' || d > DEPTH) return false;
    if (Array.isArray(v)) return v.some(function (x) { return hasBlob(x, d + 1); });
    if (!plain(v)) return false;
    return Object.keys(v).some(function (k) { return hasBlob(v[k], d + 1); });
  }
  function bytes(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(err(r.error, 'That file could not be read.')); };
      r.readAsArrayBuffer(blob);
    });
  }
  function pack(v, d) {
    d = d || 0;
    if (isBlob(v)) {
      return bytes(v).then(function (buf) {
        var o = { leKind: KIND, type: v.type || '', buf: buf };
        if (typeof File !== 'undefined' && v instanceof File) { o.name = v.name; o.lastModified = v.lastModified; }
        return o;
      });
    }
    if (!v || typeof v !== 'object' || d > DEPTH || !hasBlob(v, d)) return Promise.resolve(v);
    if (Array.isArray(v)) return Promise.all(v.map(function (x) { return pack(x, d + 1); }));
    var keys = Object.keys(v);
    return Promise.all(keys.map(function (k) { return pack(v[k], d + 1); })).then(function (vals) {
      var o = {};
      keys.forEach(function (k, i) { o[k] = vals[i]; });
      return o;
    });
  }
  function unpack(v, depth, d) {
    d = d || 0;
    if (depth == null) depth = DEPTH;
    if (isPacked(v)) {
      var opt = { type: v.type || '' };
      try {
        if (v.name != null && typeof File !== 'undefined') { if (v.lastModified) opt.lastModified = v.lastModified; return new File([v.buf], String(v.name), opt); }
        return new Blob([v.buf], opt);
      } catch (e) { return new Blob([v.buf], { type: v.type || '' }); }
    }
    if (!v || typeof v !== 'object' || d >= depth) return v;
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) if (v[i] && typeof v[i] === 'object') v[i] = unpack(v[i], depth, d + 1); return v; }
    if (plain(v)) Object.keys(v).forEach(function (k) { var x = v[k]; if (x && typeof x === 'object') v[k] = unpack(x, depth, d + 1); });
    return v;
  }
  /* Bytes a stored value holds, either way it was written (the storage manager counts with this). */
  function size(v) { return isBlob(v) ? v.size : isPacked(v) ? v.buf.byteLength : 0; }

  function isQuota(e) {
    if (!e) return false;
    var name = e.name || (e.target && e.target.error && e.target.error.name) || '';
    return !!e.quota || name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014 ||
      /quota|storage is full|not enough space|out of space|exceeded the storage/i.test(String((e && e.message) || ''));
  }
  /* An Error a person can read. Our own Errors pass through; a browser's storage error, an event, null or a bare value
     becomes plain words (the original is kept on .cause for the support log). */
  function err(e, text) {
    if (e && e.target && e.target.error) e = e.target.error;
    var dom = typeof DOMException !== 'undefined' && e instanceof DOMException;
    if (e instanceof Error && !dom) return e;
    var full = isQuota(e);
    var out = new Error(full ? FULL : (text || NOT_KEPT));
    if (full) { out.name = 'QuotaExceededError'; out.quota = true; }
    out.storage = true;
    if (e != null) out.cause = e;
    return out;
  }
  function say(e, text) { var m = err(e, text).message; return m ? String(m) : (text || NOT_KEPT); }

  function idb() { try { var f = window.indexedDB; return f && typeof f.open === 'function' ? f : null; } catch (e) { return null; } }
  /* Opens a database. Safari can leave the first open of a page unanswered: the factory is nudged first, the open is
     asked a second time after 1.5 s, and after `wait` ms the promise rejects with words (it never hangs). opts.blocked(fn)
     hears a version change held up by another tab. A connection that arrives after the promise settled is closed. */
  function open(name, version, upgrade, opts) {
    opts = opts || {};
    return new Promise(function (res, rej) {
      var f = idb();
      if (!f) { var no = new Error(opts.none || 'This browser is not keeping files right now.'); no.storage = true; no.none = true; rej(no); return; }
      var done = false, won = false, waiting = 0, timer, again;
      function stop() { clearTimeout(timer); clearTimeout(again); }
      function fail(e, text) { if (done) return; done = true; stop(); rej(err(e, text || opts.text || 'Storage on this device did not answer. Reload the page and try again.')); }
      function ask() {
        var req;
        try { req = version ? f.open(name, version) : f.open(name); } catch (e) { var x = err(e, opts.none || 'This browser is not keeping files right now.'); x.none = true; fail(x); return; }
        waiting++;
        req.onupgradeneeded = function () { try { if (upgrade) upgrade(req.result, req.transaction); } catch (e) { /* the open then fails by itself */ } };
        req.onblocked = function () { if (opts.blocked) opts.blocked(); };
        req.onsuccess = function () {
          var d = req.result;
          if (done) { if (!won && opts.late && opts.late(d) === true) return; try { d.close(); } catch (e) {} return; }
          done = won = true; stop(); res(d);
        };
        req.onerror = function (ev) { try { if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {} if (--waiting > 0) return; var x = err(req.error, opts.none || 'This browser is not keeping files right now.'); x.none = !x.quota; fail(x); };
      }
      try { if (f.databases) { var p = f.databases(); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* only a nudge */ }
      timer = setTimeout(function () { var x = new Error(opts.text || 'Storage on this device did not answer. Reload the page and try again.'); x.storage = true; x.stalled = true; fail(x); }, opts.wait || 8000);
      again = setTimeout(function () { if (!done) ask(); }, 1500);
      ask();
    });
  }
  /* One readwrite or readonly pass over stores of an open database. fn(tx) queues the requests and may return one whose
     result is the answer. Rejects with words; an error on a request is never lost. */
  function tx(d, stores, mode, fn, text) {
    return new Promise(function (res, rej) {
      var t, out, last = null;
      try { t = d.transaction(stores, mode || 'readonly'); out = fn(t); } catch (e) { rej(err(e, text)); return; }
      t.oncomplete = function () { res(out && typeof out === 'object' && 'result' in out ? out.result : out); };
      t.onerror = function (ev) { last = (ev && ev.target && ev.target.error) || t.error || last; };
      t.onabort = function () { rej(err(t.error || last, text)); };
    });
  }

  /* ---------- "localeditor" / "kv": work handed from a tool to a studio ---------- */
  var kvp = null;
  function kvDb() {
    if (!kvp) {
      kvp = open('localeditor', 1, function (d) { if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); });
      kvp.then(function (d) { d.onversionchange = function () { try { d.close(); } catch (e) {} kvp = null; }; d.onclose = function () { kvp = null; }; }, function () { kvp = null; });
    }
    return kvp;
  }
  var refused = false;
  function kvWrite(key, value) { return kvDb().then(function (d) { return tx(d, 'kv', 'readwrite', function (t) { t.objectStore('kv').put(value, key); }); }); }
  var kv = {
    set: function (key, value) {
      var blobs = hasBlob(value);
      if (blobs && refused) return pack(value).then(function (v) { return kvWrite(key, v); });
      return kvWrite(key, value).catch(function (e) {
        if (!blobs || (e && (e.none || e.stalled))) throw e;
        return pack(value).then(function (v) { return kvWrite(key, v); }).then(function (r) { refused = true; return r; });
      });
    },
    get: function (key) { return kvDb().then(function (d) { return tx(d, 'kv', 'readonly', function (t) { return t.objectStore('kv').get(key); }); }).then(function (v) { return unpack(v); }); },
    del: function (key) { return kvDb().then(function (d) { return tx(d, 'kv', 'readwrite', function (t) { t.objectStore('kv').delete(key); }); }); }
  };

  /* ---------- Not kept on this device ---------- */
  var told = {};
  /* reason: 'off' (the browser keeps nothing), 'failed' (saved work is there but its database would not open),
     'full' (no room), 'back' (the database opened after all: the 'failed' notice goes away). */
  function unsaved(reason) {
    if (reason === 'back') {
      if (LE.safe.state === 'failed') LE.safe.state = null;
      told.failed = false;
      try { window.dispatchEvent(new CustomEvent('le-unsaved', { detail: { reason: 'back' } })); } catch (e) { /* nothing to take away */ }
      return;
    }
    reason = reason === 'full' || reason === 'failed' ? reason : 'off';
    var rank = { off: 3, failed: 2, full: 1 };
    if (!(rank[LE.safe.state] > rank[reason])) LE.safe.state = reason;
    if (told[reason]) return;
    told[reason] = true;
    try { window.dispatchEvent(new CustomEvent('le-unsaved', { detail: { reason: reason } })); } catch (e) { /* le-pwa.js reads LE.safe.state when it arrives */ }
  }

  var ls = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { if (v == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, String(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { window.localStorage.removeItem(k); return true; } catch (e) { return false; } }
  };

  /* ---------- A window that forgets (private browsing) ----------
     Safari's private windows (and Firefox's) keep site storage in memory only: what a page stores counts against the phone's
     memory and is gone when the window closes, or sooner when Safari's storage process is ended for memory (which is how a
     208 MB model vanished after a crash on an iPhone). Two signs, either one enough: the private window's own refusal of the
     origin's file system (navigator.storage.getDirectory), or its refusal to keep a Blob in IndexedDB (seen by kv.set, or
     tried once here with a one-byte Blob). Chrome's incognito shows neither, so it counts as a normal window, as before.
       LE.safe.forgets()     Promise<boolean>, asked once per page (window.LE_FORGETS = true / false pins it, for tests)
       LE.safe.forgetsNow()  the answer so far (false until known), and starts the check
       LE.safe.forgetText    a sentence to add where a download says it is kept */
  var forgetP = null, forgetV = false;
  function opfsRefused() {
    try {
      if (!(navigator.storage && typeof navigator.storage.getDirectory === 'function') || !window.isSecureContext) return Promise.resolve(false);
      return navigator.storage.getDirectory().then(function () { return false; }, function () { return true; });
    } catch (e) { return Promise.resolve(false); }
  }
  /* Only Safari's engine (every iOS browser, Safari on a Mac) refuses Blobs in a private window; elsewhere nothing is written. */
  function webkitOnly() {
    var u = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(u) || (/AppleWebKit/.test(u) && !/Chrome|Chromium|Edg|Android|OPR/.test(u));
  }
  function blobRefused() {
    if (refused) return Promise.resolve(true);
    if (typeof Blob === 'undefined' || !webkitOnly() || !idb()) return Promise.resolve(false);
    var key = '__le-blob-check';
    return kv.set(key, new Blob(['1'])).then(function () { return kv.del(key).catch(function () {}); }, function () {}).then(function () { return refused; });
  }
  function forgets() {
    if (window.LE_FORGETS === true || window.LE_FORGETS === false) { forgetV = window.LE_FORGETS; return Promise.resolve(forgetV); }
    if (!forgetP) {
      forgetP = new Promise(function (resolve) {
        var done = false, finish = function (v) { if (done) return; done = true; forgetV = !!v; resolve(forgetV); };
        setTimeout(function () { finish(refused); }, 2500);   /* a stalled store (Safari's first open) never holds a download up */
        opfsRefused().then(function (o) {
          if (o) return finish(true);
          return blobRefused().then(finish);
        }).catch(function () { finish(refused); });
      });
    }
    return forgetP;
  }
  function forgetsNow() { forgets(); return window.LE_FORGETS === true || (window.LE_FORGETS !== false && (forgetV || refused)); }
  var FORGET_TEXT = 'This is a private window, which keeps nothing after it closes, so this downloads again next time. A normal window keeps it.';
  /* The sentence for a download of `bytes` (only models over 50 MB go unkept, le-model-fetch.js), with a leading space; '' otherwise. */
  function forgetNote(bytes) { return bytes > 50 * 1048576 && forgetsNow() ? ' ' + FORGET_TEXT : ''; }
  /* Asked early (when the page is idle), so the first download offer already knows. */
  try { (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(function () { forgets(); }); } catch (e) { /* asked on first use */ }

  LE.safe = {
    err: err, say: say, isQuota: isQuota, pack: pack, unpack: unpack, hasBlob: hasBlob, isPacked: isPacked, size: size,
    idb: idb, open: open, tx: tx, kv: kv, unsaved: unsaved, state: null, ls: ls,
    forgets: forgets, forgetsNow: forgetsNow, forgetNote: forgetNote, forgetText: FORGET_TEXT,
    refusesBlobs: function () { return refused; }, _refuse: function (v) { refused = v !== false; }
  };
})();

/* JustEdit shell. Existing tool pages keep the IT helpers they already call. */
(function () {
  'use strict';

  var root = document.documentElement;
  try {
    /* One rule on every page, error pages included: the studio follows the system when this person has not chosen a theme
       (Auto); other pages stay light unless Dark or Auto is chosen. A dark system alone never turns the other pages dark.
       The head snippet on each studio page applies the same rule before the first frame. */
    var saved = localStorage.getItem('le-theme') || localStorage.getItem('it-theme');
    if (!saved && (document.body.classList.contains('sx-body') || document.body.classList.contains('ps-body'))) saved = 'auto';
    if (saved === 'auto') saved = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    root.setAttribute('data-theme', saved === 'dark' ? 'dark' : 'light');
    /* Aqua is the default for anyone who has not chosen; Clear is the one theme with no attribute (the base token set). */
    var savedSkin = localStorage.getItem('le-skin') || 'aqua';
    if (savedSkin !== 'clear' && /^[a-z]+$/.test(savedSkin)) root.setAttribute('data-skin', savedSkin); else root.removeAttribute('data-skin');
  } catch (e) {}
  document.body.classList.add('le-ready');
  /* The low preview level (LE.perf, le-objects.js: a small device, or "Battery saver" chosen) is also an attribute, so
     styles can drop what is costly there (le-skins.css turns the glass blur off). Set once the page's scripts have run,
     and again when the person changes the setting. */
  (function () {
    function mark() {
      var P = window.LE && window.LE.perf, low = false;
      try { low = !!(P && P.level && P.level() === 'low'); } catch (e) {}
      if (low) root.setAttribute('data-perf', 'low'); else root.removeAttribute('data-perf');
      if (P && P.set && !P.set.__leAttr) {
        var set = P.set;
        P.set = function () { var r = set.apply(this, arguments); mark(); return r; };
        P.set.__leAttr = true;
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark); else setTimeout(mark, 0);
    window.addEventListener('load', mark);
  })();

  /* Canvas surround for the editors: light, mid or dark grey around the page, or follow the theme.
     Neutral greys only, so people judge their own colours fairly (docs/DESIGN.md, "Neutral chrome"). */
  var LEX = window.LE = window.LE || {};
  LEX.surround = {
    get: function () { try { return localStorage.getItem('le-surround') || 'auto'; } catch (e) { return 'auto'; } },
    set: function (v) {
      try { if (v === 'auto') localStorage.removeItem('le-surround'); else localStorage.setItem('le-surround', v); } catch (e) {}
      if (v === 'light' || v === 'mid' || v === 'dark') root.setAttribute('data-surround', v); else root.removeAttribute('data-surround');
    },
    /* One section for a studio settings panel: LE.surround.section(ctx, body). */
    section: function (c, body) {
      if (!c || !c.ui || !c.ui.section || !c.ui.seg) return;
      if (LEX.appearance && !body.querySelector('.ap')) LEX.appearance.section(c, body);
      var s = c.ui.section('Canvas surround');
      s.querySelector('.sx-sec-body').appendChild(c.ui.seg([['auto', 'Auto'], ['light', 'Light'], ['mid', 'Mid grey'], ['dark', 'Dark']], LEX.surround.get(), function (v) { LEX.surround.set(v); if (c.renderPanel) c.renderPanel(true); }));
      var p = document.createElement('p');
      p.className = 'sx-note';
      p.textContent = 'The grey around your page. Auto follows the theme, and uses mid grey in Expert, the fairest for judging colour.';
      s.querySelector('.sx-sec-body').appendChild(p);
      body.appendChild(s);
    }
  };
  LEX.surround.set(LEX.surround.get());

  /* Theme and skin flips are instant (docs/UI-CRAFT.md rule 16): html.is-theming turns transitions off for two frames. */
  var theming = function () { root.classList.add('is-theming'); var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); }; raf(function () { raf(function () { root.classList.remove('is-theming'); }); }); };
  /* Appearance: a theme (a token set, html[data-skin]) and a mode (light, dark or auto), both stored on this device.
     Themes never touch exports: designs and PDFs render from the document, not from the interface tokens. */
  /* The look of each theme lives in assets/css/le-skins.css (on top of the token table in app.css). Aqua is the default. */
  var SKINS = [
    { id: 'aqua', name: 'Aqua', note: 'Like a Mac: glass sidebars, system type, blue accents. The default.' },
    { id: 'clear', name: 'Clear', note: 'Scandinavian white: airy, round and quiet, a sage accent.' },
    { id: 'lapis', name: 'Lapis', note: 'Deep lapis and brass with serif headings, like a fine edition.' },
    { id: 'graphite', name: 'Graphite', note: 'Brutalist mono: square, dense, hard shadows, mono labels.' },
    { id: 'paper', name: 'Paper', note: 'Warm and tactile: cream stock, grain, serif headings.' },
    { id: 'contrast', name: 'Contrast', note: 'Accessibility first: bold, big, strongest contrast.' },
    { id: 'lumen', name: 'Lumen', note: 'Spatial glass that floats on a soft field, one glowing indigo.' },
    { id: 'folio', name: 'Folio', note: 'Editorial: serif headlines, numbered sections, fine rules.' }
  ];
  var DEFAULT_SKIN = 'aqua';
  var aplisteners = [];
  function lsGetA(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSetA(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function systemDark() { return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }
  /* The browser bar's colour. Reading a style while the page starts makes the browser work out the whole page at once, so
     the default theme's colours are known here (le-skins.css: --bar-solid, and --side in the studios) and the read that
     confirms them waits until the page is on screen. Other themes read theirs in the next frame, before it is shown. */
  var BAR = { light: ['#F6F6F8', '#ECECEE'], dark: ['#1E1E20', '#252527'] }, colorSoon = 0;
  function themeColor() {
    var meta = document.querySelector('meta[name="theme-color"]:not([media])'), known = root.getAttribute('data-skin') === 'aqua';
    if (!meta || !document.body) return;
    if (known) meta.setAttribute('content', BAR[root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'][/\b(sx|ps)-body\b/.test(document.body.className) ? 1 : 0]);
    if (document.hidden || !window.requestAnimationFrame) { setThemeColor(); return; }
    if (!colorSoon) colorSoon = requestAnimationFrame(function () { if (known) setTimeout(setThemeColor, 0); else setThemeColor(); });
  }
  function setThemeColor() {
    colorSoon = 0;
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta || !document.body) return;
    var cs = getComputedStyle(root), studio = document.body.classList.contains('sx-body') || document.body.classList.contains('ps-body');
    var c = (studio ? cs.getPropertyValue('--side') : cs.getPropertyValue('--bar-solid') || cs.getPropertyValue('--bg')).trim();
    if (c && /^#|^rgb/.test(c)) meta.setAttribute('content', c);
  }
  /* Aqua draws its own line icons from one sprite, fetched only while Aqua is on (assets/js/le-skin-icons.js).
     Until it arrives the rail icons wait (le-skins.css); if it cannot arrive, the shared icons show. */
  function skinIcons() {
    if (root.getAttribute('data-skin') !== 'aqua' || LEX.skinIcons || !document.head) return;
    LEX.skinIcons = { loading: true };
    var sc = document.createElement('script');
    sc.src = base() + 'assets/js/le-skin-icons.js'; sc.async = true;
    sc.onerror = function () { root.classList.add('le-aq-icons-off'); };
    document.head.appendChild(sc);
    setTimeout(function () { if (!root.classList.contains('le-aq-icons')) root.classList.add('le-aq-icons-off'); }, 1500);
  }
  function apChanged() {
    skinIcons();
    themeColor();
    aplisteners.forEach(function (fn) { try { fn(LEX.appearance.state()); } catch (e) {} });
    try { document.dispatchEvent(new CustomEvent('le-appearance', { detail: LEX.appearance.state() })); } catch (e) {}
  }
  LEX.appearance = {
    skins: SKINS,
    skin: function () { var k = lsGetA('le-skin'); return SKINS.some(function (x) { return x.id === k; }) ? k : DEFAULT_SKIN; },
    /* Nothing stored means Auto on the studio pages (they follow the system) and Light on the other pages. Auto is a choice and
       is stored as "auto", so it holds on every page. */
    mode: function () {
      var m = lsGetA('le-theme') || lsGetA('it-theme');
      if (!m) return document.body && (document.body.classList.contains('sx-body') || document.body.classList.contains('ps-body')) ? 'auto' : 'light';
      return m === 'dark' || m === 'auto' ? m : 'light';
    },
    state: function () { return { skin: LEX.appearance.skin(), mode: LEX.appearance.mode(), dark: root.getAttribute('data-theme') === 'dark' }; },
    setSkin: function (id) {
      if (!SKINS.some(function (x) { return x.id === id; })) return;
      lsSetA('le-skin', id);
      var apply = function () { theming(); if (id === 'clear') root.removeAttribute('data-skin'); else root.setAttribute('data-skin', id); apChanged(); };
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (document.startViewTransition && !calm) document.startViewTransition(apply); else apply();
    },
    setMode: function (m) {
      if (m !== 'light' && m !== 'dark') m = 'auto';
      lsSetA('le-theme', m); lsSetA('it-theme', null);
      theming(); root.setAttribute('data-theme', m === 'auto' ? (systemDark() ? 'dark' : 'light') : m);
      apChanged();
    },
    onChange: function (fn) { aplisteners.push(fn); },
    /* The picker, the studio section and the sheet load on first use (assets/js/le-appearance.js), off the blocking path. */
    load: function () {
      if (LEX.appearance._ready) return LEX.appearance._ready;
      LEX.appearance._ready = new Promise(function (res, rej) {
        var sc = document.createElement('script');
        sc.src = base() + 'assets/js/le-appearance.js';
        sc.onload = function () { res(LEX.appearance); };
        sc.onerror = function (e) { LEX.appearance._ready = null; rej(e); };
        document.head.appendChild(sc);
      });
      return LEX.appearance._ready;
    },
    section: function (c, body) {
      if (!c || !c.ui || !c.ui.section) return;
      var sec = c.ui.section('Appearance');
      var host = sec.querySelector('.sx-sec-body');
      host.innerHTML = '<div class="ap ap-loading" aria-busy="true"><span class="skel skel-row"></span><span class="skel skel-cards"></span></div>';
      body.insertBefore(sec, body.firstChild);
      LEX.appearance.load().then(function (A) { host.innerHTML = ''; host.appendChild(A.picker()); }).catch(function () { host.innerHTML = '<p class="ap-hint">Appearance could not load. Check the connection and open this panel again.</p>'; });
    },
    open: function () { LEX.appearance.load().then(function (A) { A.open(); }); }
  };
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var follow = function () { if (LEX.appearance.mode() === 'auto') { theming(); root.setAttribute('data-theme', systemDark() ? 'dark' : 'light'); apChanged(); } };
    if (mq.addEventListener) mq.addEventListener('change', follow); else if (mq.addListener) mq.addListener(follow);
  }

  skinIcons();

  /* Feedback for every press (assets/js/le-feedback.js + assets/css/le-feedback.css, docs/FEEDBACK.md): pressed, waiting,
     done, failed. Asked for after the first paint, or at the first touch or key if that comes sooner; never a blocking tag. */
  (function () {
    var done = false, EV = ['pointerdown', 'touchstart', 'keydown'];
    function go() {
      if (done) return;
      done = true;
      EV.forEach(function (k) { document.removeEventListener(k, go, true); });
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = base() + 'assets/css/le-feedback.css'; l.setAttribute('data-le-feedback', '');
      document.head.appendChild(l);
      var sc = document.createElement('script');
      sc.src = base() + 'assets/js/le-feedback.js'; sc.async = true;
      document.head.appendChild(sc);
    }
    EV.forEach(function (k) { document.addEventListener(k, go, true); });
    function painted() { (window.requestAnimationFrame || setTimeout)(function () { setTimeout(go, 0); }); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', painted); else painted();
  })();

  /* Clips: <video preload="none"><source data-src="x.webm"><source data-src="x.mp4"></video>. The sources are named only after
     the page's load event, when the clip is within 800 px of the screen: in WebKit a WebM source holds that event back, for
     good where the film cannot be read (Safari's spinner never stops). Safari gets the MP4 first. data-m is the path of the
     phone cut, used on a narrow screen unless motion or data is to be saved. A play() asked for before that starts then. */
  (function () {
    function attach(v) {
      var ss = [].slice.call(v.querySelectorAll('source[data-src]')), want = !v.paused;
      if (!ss.length) return;
      var m = v.getAttribute('data-m');
      if (m && !(matchMedia('(max-width: 600px)').matches && (v.hasAttribute('data-alt-video') || !matchMedia('(prefers-reduced-motion: reduce)').matches && !(navigator.connection && navigator.connection.saveData)))) m = '';
      if (/^Apple/.test(navigator.vendor || '')) ss.sort(function (a, b) { return (/mp4/.test(b.type) ? 1 : 0) - (/mp4/.test(a.type) ? 1 : 0); });
      ss.forEach(function (s) {
        var u = s.getAttribute('data-src');
        s.removeAttribute('data-src');
        s.src = m ? m + u.slice(u.lastIndexOf('.')) : u;
        v.appendChild(s);
      });
      v.load();
      if (want) { var q = v.play(); if (q && q.catch) q.catch(function () {}); }
    }
    function go() {
      var vs = [].filter.call(document.querySelectorAll('video'), function (v) { return v.querySelector('source[data-src]'); });
      if (!vs.length) return;
      if (!('IntersectionObserver' in window)) { vs.forEach(attach); return; }
      var io = new IntersectionObserver(function (x) { x.forEach(function (i) { if (i.isIntersecting) { io.unobserve(i.target); attach(i.target); } }); }, { rootMargin: '800px 0px' });
      vs.forEach(function (v) { io.observe(v); });
    }
    if (document.readyState === 'complete') go(); else window.addEventListener('load', function () { setTimeout(go, 0); });
  })();

  /* Icon micro-interactions (assets/css/le-icon-motion.css + assets/js/le-icon-motion.js): never on the first paint. They load
     when the page is idle after the load event, or at the first pointer or keyboard use, whichever comes first. */
  (function () {
    var done = false;
    function go() {
      if (done) return;
      done = true;
      ['pointermove', 'pointerdown', 'keydown'].forEach(function (k) { document.removeEventListener(k, go, true); });
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = base() + 'assets/css/le-icon-motion.css'; l.setAttribute('data-le-icon-motion', '');
      document.head.appendChild(l);
      var sc = document.createElement('script');
      sc.src = base() + 'assets/js/le-icon-motion.js'; sc.async = true;
      document.head.appendChild(sc);
    }
    ['pointermove', 'pointerdown', 'keydown'].forEach(function (k) { document.addEventListener(k, go, true); });
    function idle() { (window.requestIdleCallback || function (f) { setTimeout(f, 1200); })(go, { timeout: 4000 }); }
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);
  })();

  var IT = window.IT = window.IT || {};

  /* iPhone and iPad zoom the whole page when a field whose letters are under 16 px gets the focus, and leave it zoomed: a
     search field or a menu's find field then sits half off the screen. With maximum-scale iOS skips that zoom; a person's
     own pinch is not affected by it there. Other browsers do not zoom a field, so they are left alone. (The Design Studio
     does the same for itself in le-studio.js.) */
  (function () {
    var m = document.querySelector('meta[name="viewport"]'), ua = navigator.userAgent;
    if (m && (/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) && !/maximum-scale/.test(m.content)) m.content += ',maximum-scale=1';
  })();

  /* On an iPhone a tap on something that is not "clickable" (plain text, a picture, an empty part of the page) sends no
     click at all, unless an element above it listens for clicks; a listener on the document alone does not count. Every
     "a tap beside it closes it" on this site listens on the document, so on iPhone a menu or sheet stayed open when the
     page beside it was tapped (found in WebKit: the gallery's sheet, the PDF Studio's More grid). An empty listener on
     the root and the body makes every tap a click; app.css gives the body cursor: pointer on touch screens for the
     same reason (older iOS goes by that). Tap highlights are already off (app.css, body). */
  (function () {
    var noop = function () {};
    try {
      document.documentElement.addEventListener('click', noop);
      if (document.body) document.body.addEventListener('click', noop);
      else document.addEventListener('DOMContentLoaded', function () { document.body.addEventListener('click', noop); });
    } catch (e) { /* nothing to do */ }
  })();

  /* A dialog or popover that opens with an entrance ends up shown, whatever becomes of the entrance. Many of them start
     from opacity 0 and are held there by the animation itself until it runs: one rule that pauses animations (the home
     page rests what the search covers, and once paused the search with it), or a phone too busy to start the animation
     (WebKit keeps it "pending" at its first frame until the next picture is drawn; measured: up to a second on a loaded
     page) left the dialog open, modal and invisible. So an entrance of the box itself that has not ended 60 ms after
     its own length is ended there and then: the box is in its resting style. Checked again at 700 ms for an entrance
     that was added after the opening. An animation that repeats, or lasts over a second, is not an entrance. */
  (function () {
    function end(el, after) {
      if (!el || !el.isConnected || !el.getAnimations) return;
      var list;
      try { list = el.getAnimations(); } catch (e) { return; }
      list.forEach(function (a) {
        try {
          var t = a.effect && a.effect.getComputedTiming && a.effect.getComputedTiming();
          if (!t || !isFinite(t.endTime) || t.endTime > 1000 || a.playState === 'finished' || a.playState === 'idle') return;
          if (after) setTimeout(function () { try { if (el.isConnected && a.playState !== 'finished' && a.playState !== 'idle') a.finish(); } catch (e) {} }, t.endTime + 60);
          else a.finish();
        } catch (e) { /* an animation that cannot be ended is left as it is */ }
      });
    }
    function settle(el) {
      try { end(el, true); } catch (e) {}
      setTimeout(function () { end(el, false); }, 700);
    }
    /* A finger dragged on the dimmed part beside a modal dialog scrolled the page behind it (the touch lands on the
       dialog itself, outside its box). That drag now does nothing; drags inside the box scroll it as before. (Hiding the
       root's overflow instead loses the page's place: the body then becomes the scroller.) */
    function still(el) {
      if (el._leStill) return;
      el._leStill = true;
      try {
        el.addEventListener('touchmove', function (e) {
          var t = e.touches && e.touches[0];
          if (!t || e.target !== el || !e.cancelable) return;
          var r = el.getBoundingClientRect();
          if (t.clientX < r.left || t.clientX > r.right || t.clientY < r.top || t.clientY > r.bottom) e.preventDefault();
        }, { passive: false });
      } catch (e) { /* nothing to do */ }
    }
    function wrap(proto, name) {
      var f = proto && proto[name];
      if (typeof f !== 'function' || f._leSettle) return;
      proto[name] = function () { var r = f.apply(this, arguments); settle(this); if (name === 'showModal') still(this); return r; };
      proto[name]._leSettle = true;
    }
    try {
      if (window.HTMLDialogElement) { wrap(HTMLDialogElement.prototype, 'showModal'); wrap(HTMLDialogElement.prototype, 'show'); }
      if (window.HTMLElement) wrap(HTMLElement.prototype, 'showPopover');
    } catch (e) { /* an old browser: nothing to guard */ }
  })();

  /* A dialog that is a sheet from the bottom edge on a phone gets a grip, and it follows the finger by the shared sheet
     rules (LE.motion.drive in le-motion.js, loaded here the first time a sheet opens on a page without it): it rests at
     its own height, goes to full when it holds more, and pulled or flicked down it closes. Call on every opening.
       IT.sheet(dialog, { mq: '(max-width: 560px)', head: '.x-head', close: function () {} })
     The grip is added last and drawn over the top edge (code that fills the dialog's first child keeps working);
     scrolls: true when the box scrolls itself: the grip comes first and stays at the top. */
  var motionJob = null;
  IT.sheet = function (el, o) {
    if (!el || !window.matchMedia) return;
    var mq = window.matchMedia(o.mq);
    el.style.visibility = '';
    el.classList.toggle('le-is-sheet', mq.matches);
    if (!el.querySelector(':scope > .le-grip')) { var g = document.createElement('div'); g.className = 'le-grip'; g.setAttribute('aria-hidden', 'true'); if (o.scrolls) { g.classList.add('is-in'); el.insertBefore(g, el.firstChild); } else el.appendChild(g); }
    if (!mq.matches && !el._leSheetMq) return;
    if (!el._leSheetMq) { el._leSheetMq = mq; if (mq.addEventListener) mq.addEventListener('change', function () { el.classList.toggle('le-is-sheet', mq.matches); if (!mq.matches) { el.style.height = ''; el.style.maxHeight = ''; el.style.transform = ''; } }); }
    function bind() {
      LE.motion.drive(el, {
        handle: function (t) { return !!(t.closest && t.closest('.le-grip' + (o.head ? ', ' + o.head : ''))); },
        on: function () { return mq.matches && el.isConnected && (el.open !== false); },
        close: function () { el.style.visibility = 'hidden'; o.close(); }
      });
    }
    if (window.LE && LE.motion && LE.motion.drive) return bind();
    if (!motionJob) motionJob = new Promise(function (res) {
      var r = document.documentElement.getAttribute('data-root') || '';
      if (r && r.charAt(r.length - 1) !== '/') r += '/';
      var sc = document.createElement('script');
      sc.src = r + 'assets/js/le-motion.js';
      sc.onload = res; sc.onerror = function () { motionJob = null; };
      document.head.appendChild(sc);
    });
    motionJob.then(function () { if (window.LE && LE.motion && LE.motion.drive) bind(); });
  };

  /* One message at a time: a new one takes the place of the one on screen (this toast, the studio's, the Saved card). */
  function oneNote(from) { try { window.dispatchEvent(new CustomEvent('le-note', { detail: from })); } catch (e) {} }
  window.addEventListener('le-note', function (e) {
    var t = e.detail !== 'toast' && document.querySelector('.toast.show');
    if (t) t.classList.remove('show');
  });
  IT.toast = function (msg, ms) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.innerHTML = msg;
    el.classList.remove('is-done');
    oneNote('toast');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2400);
  };

  IT.say = function (msg, ms) {
    var el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.remove('is-done');
    oneNote('toast');
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, ms || 2400);
  };

  /* A finished job (saved, downloaded, cleaned): the toast with a small check (styles: app.css, "Completion moments"). */
  IT.celebrate = function (msg, ms) {
    if (!msg) return;
    IT.say(msg, ms || 2800);
    var el = document.querySelector('.toast');
    if (!el) return;
    el.classList.remove('is-done');
    void el.offsetWidth;
    el.classList.add('is-done');
    clearTimeout(el._d);
    el._d = setTimeout(function () { el.classList.remove('is-done'); }, (ms || 2800) + 300);
  };

  IT.formatBytes = function (b) {
    if (b == null || isNaN(b)) return '';
    var u = ['B', 'KB', 'MB', 'GB'], i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return (i ? (Math.round(b * 10) / 10) : Math.round(b)) + ' ' + u[i];
  };

  /* opts.quiet: the caller shows its own message (the studio says "Downloaded 1.5 MB" in its own toast). */
  IT.download = function (blobOrUrl, filename, opts) {
    var url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof blobOrUrl !== 'string') setTimeout(function () { URL.revokeObjectURL(url); }, 60000);   /* iPhone asks before it saves a file: the address has to live until the person answers */
    if (!(opts && opts.quiet)) {
      /* The done card (le-done.js, loaded on the first download): where the file went, Download again, Share. The toast stays the fallback. */
      if (typeof blobOrUrl === 'string' || !window.LE || !LE.done) {
        if (typeof blobOrUrl !== 'string') IT.loadDone(function () { if (window.LE && LE.done) LE.done.show({ name: filename || 'download', blob: blobOrUrl }); else IT.say('Download started'); });
        else IT.say('Download started');
      } else LE.done.show({ name: filename || 'download', blob: blobOrUrl });
    }
  };
  IT.loadDone = function (cb) {
    if (window.LE && LE.done) return cb();
    var me = document.querySelector('script[src*="assets/js/app.js"]');
    var src = me && me.getAttribute('src');
    if (!src) return cb();
    var s = document.createElement('script');
    s.src = src.replace(/app\.js.*$/, 'le-done.js');
    s.onload = s.onerror = function () { cb(); };
    document.head.appendChild(s);
  };
  /* Languages (docs/I18N.md). The runtime (assets/js/le-i18n.js) loads only when it is needed: a saved language other than
     English, a browser language we could offer, or the language picker opening. Everyone else never downloads it.
     Markup built here carries data-i18n attributes; IT.tr(root) translates it once the runtime is present. */
  var I18N_CODES = ',es,fr,de,pt,it,nl,hi,bn,ta,te,mr,ar,ur,id,tr,ru,pl,ja,ko,zh,vi,th,sw,';
  IT.loadI18n = function (cb) {
    if (window.LE && LE.i18n) { if (cb) cb(); return; }
    if (IT._i18nWait) { if (cb) IT._i18nWait.push(cb); return; }
    var me = document.querySelector('script[src*="assets/js/app.js"]');
    var src = me && me.getAttribute('src');
    if (!src) { if (cb) cb(); return; }
    var wait = IT._i18nWait = cb ? [cb] : [];
    var s = document.createElement('script');
    s.src = src.replace(/app\.js.*$/, 'le-i18n.js');
    s.onload = s.onerror = function () { IT._i18nWait = null; wait.forEach(function (f) { f(); }); };
    document.head.appendChild(s);
  };
  IT.wantsI18n = function () {
    try {
      var saved = localStorage.getItem('le-lang');
      if (saved) return saved !== 'en' && I18N_CODES.indexOf(',' + saved + ',') >= 0;
    } catch (e) { return false; }
    var l = String((navigator.languages && navigator.languages[0]) || navigator.language || '').toLowerCase().split('-')[0];
    if (l === 'in') l = 'id';
    return I18N_CODES.indexOf(',' + l + ',') >= 0;
  };
  IT.tr = function (scope) { if (window.LE && LE.i18n) LE.i18n.apply(scope || document); };
  /* The text for a key in the active language, else the English you pass (strings built in script). */
  IT.tt = function (key, en) { return window.LE && LE.i18n && LE.i18n.lang() !== 'en' ? LE.i18n.t(key) : en; };

  IT.copy = function (text) {
    var done = function () { IT.say('Copied'); };
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(done).catch(function () { IT.say('Could not copy'); return false; });
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { IT.say('Press Ctrl+C to copy'); }
    ta.remove();
  };

  IT.dropzone = function (el, opts) {
    opts = opts || {};
    var input = el.querySelector('input[type=file]');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      el.appendChild(input);
    }
    if (opts.accept) input.accept = opts.accept;
    /* Pickers that take photos also list iPhone photos: Windows' image filter can leave .heic out of "image/*". */
    if (opts.heic !== 'keep' && /(^|,)\s*image\/(\*|jpe?g)/.test(input.accept || '') && !/\.heic/i.test(input.accept)) input.accept += ',.heic,.heif';
    if (opts.multiple) input.multiple = true;
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    var emit = function (list) {
      var files = Array.prototype.slice.call(list || []);
      if (!files.length || !opts.onFiles) return;
      /* HEIC this browser cannot open arrives as a JPEG (opts.heic: 'keep' hands it over untouched). */
      if (opts.heic === 'keep' || !/(^|,)\s*image\//.test(input.accept || '')) { opts.onFiles(files); return; }
      IT.heicReady(files).then(function (out) { if (out.length) opts.onFiles(out); });
    };
    el.addEventListener('click', function (e) { if (e.target !== input) input.click(); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () { emit(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach(function (n) {
      el.addEventListener(n, function (e) { e.preventDefault(); el.classList.add('drag'); });
    });
    ['dragleave', 'drop'].forEach(function (n) {
      el.addEventListener(n, function (e) { e.preventDefault(); el.classList.remove('drag'); });
    });
    el.addEventListener('drop', function (e) { emit(e.dataTransfer && e.dataTransfer.files); });
    if (opts.paste) {
      document.addEventListener('paste', function (e) {
        var items = (e.clipboardData && e.clipboardData.files) || [];
        if (items.length) emit(items);
      });
    }
    return input;
  };

  function imgFrom(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('unreadable')); };
      img.src = url;
    });
  }
  /* A photo the browser cannot open itself is tried once more as HEIC (iPhone): Chrome, Edge and Firefox use the optional
     HEIC module (assets/js/le-heic.js, asks before its first download). */
  IT.loadImage = function (file) {
    return imgFrom(file).catch(function (err) {
      return IT.isHeic(file).then(function (yes) {
        if (!yes) throw err;
        return IT.heicToJpeg(file).then(imgFrom);
      });
    });
  };

  /* ---------- HEIC (iPhone photos) on every page ----------
     IT.isHeic(file)      -> Promise<boolean>, from the file's first bytes (ISO "ftyp" with a HEIC/HEIF brand), else its name
     IT.heicCanvas(file)  -> Promise<canvas> the photo's own pixels (rotation applied)
     IT.loadPixels(file)  -> Promise<img|canvas> like IT.loadImage, but a HEIC photo is not squeezed through a JPEG first
     IT.heicToJpeg(file)  -> Promise<File> a JPEG of the photo (rotation applied), named like the original with .jpg
     IT.heicReady(files)  -> Promise<files>: HEIC files this browser cannot decode become JPEGs, the rest pass through */
  var HEIC_BRAND = /^(heic|heix|heim|heis|hevc|hevx|hevm|hevs|mif1|msf1|mif2)$/, AVIF_BRAND = /^(avif|avis)$/;
  IT.isHeic = function (file) {
    if (!file || typeof file.slice !== 'function') return Promise.resolve(false);
    var byName = /\.(heic|heif)$/i.test(file.name || '') || /image\/hei[cf]/i.test(file.type || '');
    return file.slice(0, 64).arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf), s = function (i) { return String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]); };
      if (b.length < 16 || s(4) !== 'ftyp') return byName;
      var brands = [];
      for (var i = 8; i + 4 <= Math.min(b.length, 64); i += 4) if (i !== 12) brands.push(s(i));
      if (brands.some(function (x) { return AVIF_BRAND.test(x); })) return false;
      return brands.some(function (x) { return HEIC_BRAND.test(x); });
    }, function () { return byName; });
  };
  var heicJob = null;
  function heicModule() {
    if (window.LE && LE.heic && LE.heic.decode) return Promise.resolve(LE.heic);
    if (window.LE_HEIC_MODULE === false || typeof WebAssembly !== 'object' || typeof Worker !== 'function') return Promise.reject(new Error('This browser cannot open HEIC photos (iPhone format). Open it in Safari, or export it from Photos as JPG and try again.'));
    if (!heicJob) {
      heicJob = new Promise(function (res, rej) {
        var r = document.documentElement.getAttribute('data-root') || '';
        if (r && r.charAt(r.length - 1) !== '/') r += '/';
        var s = document.createElement('script');
        s.src = r + 'assets/js/le-heic.js';
        s.onload = function () { if (window.LE && LE.heic) res(LE.heic); else rej(new Error('HEIC photo support is not on this copy of the site.')); };
        s.onerror = function () { rej(new Error('HEIC photo support could not load.')); };
        document.head.appendChild(s);
      }).catch(function (e) { heicJob = null; throw e; });
    }
    return heicJob;
  }
  IT.heicCanvas = function (file) { return heicModule().then(function (H) { return H.decode(file); }); };
  IT.loadPixels = function (file) {
    return IT.isHeic(file).then(function (yes) {
      return yes ? imgFrom(file).catch(function () { return IT.heicCanvas(file); }) : IT.loadImage(file);
    });
  };
  IT.heicToJpeg = function (file) {
    return IT.heicCanvas(file).then(function (cv) {
      return new Promise(function (res, rej) {
        cv.toBlob(function (b) {
          if (!b) { rej(new Error('Could not convert that HEIC photo.')); return; }
          var name = IT.baseName(file.name || 'photo') + '.jpg';
          try { res(new File([b], name, { type: 'image/jpeg', lastModified: file.lastModified || Date.now() })); } catch (e) { b.name = name; res(b); }
        }, 'image/jpeg', 0.92);
      });
    });
  };
  /* Natively decodable HEIC (Safari) is left alone; the probe is a tiny decode. */
  var nativeHeic = null;
  function canDecodeNatively(file) {
    if (nativeHeic !== null) return Promise.resolve(nativeHeic);
    if (typeof createImageBitmap !== 'function') return Promise.resolve(false);
    return createImageBitmap(file).then(function (b) { if (b.close) b.close(); nativeHeic = true; return true; }, function () { nativeHeic = false; return false; });
  }
  IT.heicReady = function (files) {
    return Promise.all(files.map(function (f) {
      return IT.isHeic(f).then(function (yes) {
        if (!yes) return f;
        return canDecodeNatively(f).then(function (ok) {
          if (ok) return f;
          return IT.heicToJpeg(f).catch(function (e) { IT.say(e && e.message || 'That HEIC photo could not be opened.'); return null; });
        });
      });
    })).then(function (out) { return out.filter(Boolean); });
  };

  IT.canvasToBlob = function (canvas, type, quality) {
    return new Promise(function (res) { canvas.toBlob(function (b) { res(b); }, type || 'image/png', quality); });
  };

  IT.baseName = function (name) { return (name || 'file').replace(/\.[^.]+$/, ''); };

  var TOOLS = [
    ['Design Studio', 'studio/', 'Layers, text, collages, filters, every social size'],
    ['PDF Studio', 'pdf-studio/', 'Sign, fill, annotate, merge and reorder pages'],
    ['Convert to PDF', 'convert-to-pdf/', 'Word, Excel, PowerPoint, images and text to PDF'],
    ['Convert PDF to anything', 'convert-pdf/', 'PDF to Word, Excel, CSV, PowerPoint, JPG, PNG or text'],
    ['Photo looks', 'recipes/', 'Apply, edit and share a list of photo edits'],
    ['Image compressor', 'image-compressor/', 'Shrink a photo for the web or email'],
    ['Image resizer', 'image-resizer/', 'Change pixel size or use a social preset'],
    ['Image converter', 'image-converter/', 'JPG, PNG, WebP'],
    ['Crop', 'image-cropper/', 'Crop to a ratio or a free rectangle'],
    ['Rotate and flip', 'rotate-flip-image/', 'Turn or mirror a photo'],
    ['Filters', 'image-filters/', 'Brightness, contrast, and looks'],
    ['Watermark', 'watermark-image/', 'Stamp text or a logo'],
    ['Color palette', 'color-picker/', 'Pick colors from a photo'],
    ['Shape generator', 'svg-shape-generator/', 'SVG shapes, spirals and Bauhaus tiles from maths'],
    ['Pattern maker', 'pattern-maker/', 'Seamless stripes, polka dots, tiles and icon patterns'],
    ['Blur and sharpen', 'studio/?tool=blur', 'Soften or crisp a photo'],
    ['Background', 'studio/?tool=background', 'Crop, blur and dim a photo background'],
    ['Remove background', 'studio/?tool=cutout', 'Cut out a subject on this device (Beta)'],
    ['Redact', 'studio/?tool=redact', 'Box, pixelate or blur faces and text'],
    ['Collage', 'studio/?tool=collage', 'Arrange several photos'],
    ['Meme', 'studio/?tool=meme', 'Top and bottom captions'],
    ['Text', 'studio/?tool=text', 'Add words to a photo'],
    ['Frames', 'studio/?tool=frame', 'Border, padding, rounded corners'],
    ['Upscale', 'studio/?tool=upscale', 'Enlarge with sharpening'],
    ['Batch', 'studio/?tool=batch', 'Resize and export many photos'],
    ['Metadata', 'studio/?tool=metadata', 'Read or drop camera data'],
    ['Photo privacy check', 'photo-privacy/', 'What a photo reveals, removed in one tap'],
    ['Compare', 'studio/?tool=compare', 'Before and after'],
    ['Merge PDF', 'merge-pdf/', 'Combine PDFs'],
    ['Split PDF', 'split-pdf/', 'Extract pages'],
    ['JPG to PDF', 'jpg-to-pdf/', 'Images into one PDF'],
    ['PDF to JPG', 'pdf-to-jpg/', 'Each page as an image'],
    ['Rotate PDF', 'rotate-pdf/', 'Turn PDF pages'],
    ['Organize PDF', 'organize-pdf/', 'Reorder pages'],
    ['Page numbers', 'add-page-numbers/', 'Number PDF pages'],
    ['Watermark PDF', 'watermark-pdf/', 'Stamp a PDF'],
    ['Word counter', 'word-counter/', 'Count words and reading time'],
    ['Case converter', 'case-converter/', 'Change text case'],
    ['Text compare', 'text-diff/', 'See what changed'],
    ['QR code', 'qr-code-generator/', 'Make a QR code'],
    ['Password', 'password-generator/', 'Make a password'],
    ['JSON', 'json-formatter/', 'Format JSON'],
    ['Base64', 'base64-encoder/', 'Encode or decode'],
    ['Hash', 'hash-generator/', 'MD5 and SHA'],
    ['Units', 'unit-converter/', 'Convert units'],
    ['Color converter', 'color-converter/', 'HEX, RGB, HSL'],
    ['UUID', 'uuid-generator/', 'Generate IDs'],
    ['Favicon', 'favicon-generator/', 'App icons from an image'],
    ['Lorem ipsum', 'lorem-ipsum-generator/', 'Placeholder text'],
    ['Image to Base64', 'image-to-base64/', 'Data URLs'],
    ['Device check', 'device-check/', 'What works on this device and browser'],
    ['Verify a file', 'verify/', 'Check that a file matches its fingerprint'],
    ['Privacy and install', 'about/', 'How JustEdit keeps files on this device']
  ];

  /* Category hubs and feature pages: [title, href, tagline, icon or keywords]. Only live and beta entries. */
  /* BEGIN site index */
  var HUBS = [["Design Studio","photo/","Edit photos, make collages and posts","image"],["PDF and documents","pdf/","Sign, fill, merge and convert PDFs","pdf"],["Expert mode","expert/","Colour grading, RAW, retouching, effects and relighting","sliders"],["Photographers","photographers/","RAW, HDR, grading, retouching and relighting","camera"],["Social and creators","social/","Posts, stories and collages for every platform","sizes"],["Online sellers","sellers/","Product photos, catalogues, labels and pay posters","shop"],["Small business","business/","Brand kit, product photos and signed PDFs","shop"],["Office work","office/","Confidential PDFs: sign, merge, watermark","briefcase"],["Teachers","teachers/","Worksheets, forms and classroom displays","school"],["Privacy tools","privacy-tools/","Check photos and PDFs before you share them","shield"],["For AI agents","ai-agents/","Agent mode, command line, formats and guides","code"],["Every tool","tools/","Every single-step tool on one page","grid"]];
  var PAGES = [];   /* filled from assets/data/search.json when the search first opens */
  /* END site index */

  function base() {
    return root.getAttribute('data-root') || '';
  }

  function here() {
    var path = location.pathname.replace(/\/index\.html$/, '/');
    var bits = path.split('/').filter(Boolean);
    return bits[bits.length - 1] || '';
  }

  function icon(path) {
    var n = 'icon';
    for (var k in ICONS) if (ICONS[k] === path) { n = k; break; }
    return '<svg data-icon="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  var ICONS = {
    home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>',
    studio: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>',
    recipes: '<path d="M6 3h9l3 3v15H6z"/><path d="M15 3v4h4M8 12h8M8 16h5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.4"/><path d="m21 15-4.2-4.2a1.5 1.5 0 0 0-2.1 0L7 18"/>',
    pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    office: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-3.5-3.5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    crop: '<path d="M6 3v14a2 2 0 0 0 2 2h13"/><path d="M18 21V8a2 2 0 0 0-2-2H3"/>',
    resize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    filters: '<circle cx="9" cy="9" r="5.5"/><circle cx="15" cy="15" r="5.5"/>',
    background: '<path d="M12 3a9 9 0 1 0 0 18z" fill="currentColor" fill-opacity=".25"/><circle cx="12" cy="12" r="9"/>',
    collage: '<rect x="3" y="3" width="8" height="10" rx="2"/><rect x="13" y="3" width="8" height="6" rx="2"/><rect x="13" y="11" width="8" height="10" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    storage: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    merge: '<path d="M8 6h10a2 2 0 0 1 2 2v12"/><rect x="2" y="2" width="12" height="16" rx="2"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
    pdfstudio: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="m9.5 17 4.8-4.8a1.3 1.3 0 0 1 1.8 1.8L11.3 18.8 9 19.3z"/>',
    convert: '<path d="M4 7h11l-3-3M20 17H9l3 3"/><path d="M17 4h3v6M7 20H4v-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17v.01"/>',
    sizes: '<rect x="3" y="7" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="18" rx="1.5"/>',
    shop: '<path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>',
    school: '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>'
  };

  var markN = 0;
  function mark() {
    markN++;
    return ('<span class="le-mark" aria-hidden="true"><svg aria-hidden="true" focusable="false" viewBox="0 0 512 512"><defs><linearGradient id="leap-sb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1D2040"/><stop offset="1" stop-color="#121427"/></linearGradient><linearGradient id="leap-sc" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#FFF8EC"/><stop offset="1" stop-color="#EFE0C9"/></linearGradient><linearGradient id="leap-sd" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#C21E58"/><stop offset="1" stop-color="#FF9A5E"/></linearGradient></defs><g class="je-ink"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#leap-sb)"/></g><g class="je-cream" display="none"><path d="M256 0C51 0 0 51 0 256s51 256 256 256 256-51 256-256S461 0 256 0z" fill="url(#leap-sc)"/></g><g class="je-glyph"><path class="je-j" d="M152.5 473 154.7 464.1Q172.5 464.1 187.5 451.5Q202.6 438.9 210.1 408.3L269.1 197.3Q271.8 187.1 270.9 182.9Q270 178.6 264.7 178.6Q258 178.6 252.3 185.1Q246.5 191.5 240.7 206.6L230.5 233.6H222.1L234.5 199Q243.8 173.3 262.7 163.4Q281.5 153.4 301.5 153.4Q324.1 153.4 334 162.9Q344 172.4 344.9 186.9Q345.8 201.3 341.8 215.4L303.7 354.2Q297.5 380.4 289.9 398.1Q282.4 415.8 272.4 428.2Q262.5 440.6 248.3 450.8Q234.5 460.6 211.9 466.8Q189.3 473 152.5 473Z" fill="#fff"/><path d="M285.9 90Q285.9 66.1 301.5 54.5Q317 43 340 43Q359.5 43 369.5 50.5Q379.5 58.1 379.5 73.1Q379.5 94 363.7 106.6Q348 119.2 325 119.2Q305.9 119.2 295.9 111.7Q285.9 104.2 285.9 90Z" fill="url(#leap-sd)"/></g></svg></span>').replace(/leap-/g, 'leap' + markN + '-');   /* own ids per copy: a hidden first copy would blank the others */
  }

  function isCurrent(href) {
    var slug = here();
    if (href.indexOf('?') >= 0 || href.indexOf('#') >= 0) return false;
    var s = href.replace(/\/$/, '');
    return s ? s === slug : !slug;
  }

  /* The drawer: the whole menu, at every width. */
  function sideHTML() {
    var b = base();
    function item(href, name, ic, note, key, noteKey) {
      return '<a class="item" href="' + b + href + '"' + (isCurrent(href) ? ' aria-current="page"' : '') + '>' + icon(ICONS[ic] || ICONS.image) + '<span' + (key ? ' data-i18n="' + key + '"' : '') + '>' + name + '</span>' + (note ? '<small' + (noteKey ? ' data-i18n="' + noteKey + '"' : '') + '>' + note + '</small>' : '') + '</a>';
    }
    return '' +
      '<div class="le-side-head">' +
        '<a class="le-brand" href="' + (b || './') + '">' + mark() + '<span class="le-wordmark">justedit<span></span></span></a>' +
        '<button class="le-icon" type="button" data-menu-close aria-label="Close menu" data-i18n-attr="aria-label:nav.closeMenu">' + icon(ICONS.close) + '</button>' +
      '</div>' +
      '<nav class="le-nav" aria-label="All sections" data-i18n-attr="aria-label:drawer.label">' +
        '<div class="le-label" data-i18n="drawer.studios">Studios</div>' +
        item('', 'Home', 'home', '', 'drawer.home') +
        item('studio/', 'Design Studio', 'studio', '', 'drawer.photoStudio') +
        item('pdf-studio/', 'PDF Studio', 'pdfstudio', '', 'drawer.pdfStudio') +
        item('convert-to-pdf/', 'Convert to PDF', 'convert', '', 'drawer.convertToPdf') +
        item('convert-pdf/', 'Convert PDF to anything', 'convert', '', 'drawer.convertPdf') +
        item('recipes/', 'Photo looks', 'recipes', '', 'drawer.recipes') +
        /* Every app, maker and tool in its category (assets/data/apps.json), drawn when the menu first opens. */
        '<div class="le-label" id="le-apps-h" data-i18n="drawer.apps">Apps</div>' +
        '<div class="le-apps" data-le-apps role="group" aria-labelledby="le-apps-h">' +
          '<label class="le-apps-find">' + icon(ICONS.search) + '<input type="search" data-le-apps-q placeholder="Find an app: “shrink pdf”, “cut out”" aria-label="Find an app" data-i18n-attr="placeholder:drawer.findAppPh;aria-label:drawer.findApp" autocomplete="off" enterkeyhint="go"></label>' +
          '<div class="le-apps-list" data-le-apps-list aria-live="polite"><p class="le-apps-note" data-i18n="drawer.loading">Loading apps…</p></div>' +
        '</div>' +
        (HUBS.length ? '<div class="le-label" data-i18n="drawer.browse">Browse by need</div>' + HUBS.map(function (h) { return item(h[1], h[0], h[3]); }).join('') : item('#tools', 'Every tool', 'grid')) +
        '<div class="le-promise">' + icon(ICONS.shield) + '<span><strong data-i18n="drawer.promiseTitle">Nothing is uploaded</strong><span data-i18n="drawer.promiseBody">Your photos and PDFs are edited by this browser and stay on this device.</span></span></div>' +
      '</nav>' +
      '<div class="le-side-foot">' +
        '<button type="button" class="le-row" data-le-install>' + icon(ICONS.download) + '<span data-i18n="drawer.install">Install app</span><small data-i18n="drawer.worksOffline">Works offline</small></button>' +
        '<button type="button" class="le-row" data-le-storage>' + icon(ICONS.storage) + '<span data-i18n="drawer.storage">Storage on this device</span></button>' +
        '<button type="button" class="le-row" data-appearance>' + icon(ICONS.moon) + '<span data-i18n="header.appearance">Appearance</span><small data-ap-label></small></button>' +
        '<a class="le-row" href="' + b + 'help/">' + icon(ICONS.help) + '<span data-i18n="drawer.help">Help and guides</span><small data-i18n="drawer.helpSub">Step by step</small></a>' +
        '<a class="le-row" href="' + b + 'about/">' + icon(ICONS.info) + '<span data-i18n="drawer.about">Privacy and about</span></a>' +
        /* Powered by Evergrow (withevergrow.com), a new tab so open work stays put. */
        '<a class="le-row le-eg-row" href="https://withevergrow.com/" target="_blank" rel="noopener"><img src="' + b + 'assets/img/evergrow/evergrow-mark-64.webp" width="20" height="20" alt="" decoding="async"><span>Powered by Evergrow</span></a>' +
      '</div>';
  }

  /* The header is a floating pill whose contents follow the kind of page (docs/DESIGN.md, "Site header").
     Sections, in two groups: what you make (Photo, PDF, Convert), then the libraries (Tools, Recipes). */
  var NAV = [
    ['photo', 'Design', 'photo/', 'Design Studio: the studio, makers and photo tools', 'nav.photo'],
    ['pdf', 'PDF', 'pdf/', 'PDF and documents: the PDF Studio and PDF tools', 'nav.pdf'],
    ['convert', 'Convert', 'convert-to-pdf/', 'Convert files to PDF and PDF to anything', 'nav.convert'],
    null,
    ['tools', 'Tools', 'tools/', 'Every single-step tool on one page', 'nav.tools'],
    ['recipes', 'Photo looks', 'recipes/', 'One-tap photo looks for every occasion', 'nav.recipes']
  ];
  /* Pages that are a section, or a hub that belongs to one. */
  var SECTION_OF = {
    'photo': 'photo', 'photographers': 'photo', 'social': 'photo', 'sellers': 'photo', 'expert': 'photo',
    'pdf': 'pdf', 'office': 'pdf',
    'convert-to-pdf': 'convert', 'convert-pdf': 'convert',
    'tools': 'tools', 'recipes': 'recipes'
  };
  /* Tool pages (body[data-tl-cat]) by subject. */
  var SECTION_OF_CAT = { image: 'photo', pdf: 'pdf', text: 'tools', dev: 'tools' };
  /* The one primary action, by section. Pages in no section open the Design Studio. */
  var CTA = {
    photo: ['studio/', 'Start designing', 'cta.photoStudio'],
    pdf: ['pdf-studio/', 'Open PDF Studio', 'cta.pdfStudio'],
    recipes: ['recipes/studio/', 'Open recipe studio', 'cta.recipeStudio'],
    convert: ['pdf-studio/', 'Open PDF Studio', 'cta.pdfStudio'],
    '': ['studio/', 'Start designing', 'cta.photoStudio']
  };
  /* Where this page sits: body[data-le-section] wins, then the address, the tool category, then the breadcrumb's hub. */
  function navSection() {
    var body = document.body, slug = here();
    var own = body && body.getAttribute('data-le-section');
    if (own != null) return own;
    if (SECTION_OF[slug]) return SECTION_OF[slug];
    if (/\/recipes\//.test(location.pathname)) return 'recipes';
    var cat = body && body.getAttribute('data-tl-cat');
    if (cat && SECTION_OF_CAT[cat]) return SECTION_OF_CAT[cat];
    var crumb = document.querySelector('.pg-crumbs li:nth-child(2) a, .breadcrumbs a:nth-of-type(2)');
    var hub = crumb ? (crumb.getAttribute('href') || '').replace(/^(\.\.\/)+|^\//, '').replace(/[#?].*$/, '').replace(/\/$/, '') : '';
    return SECTION_OF[hub] || '';
  }
  IT.navSection = navSection;

  /* The header: brand, sections, search, theme, menu and the one primary action. */
  function topHTML() {
    var b = base(), sec = navSection(), cta = CTA[sec] || CTA[''];
    /* Never an action that opens the page you are on (the recipe studio). */
    if (new URL(b + cta[0], location.href).pathname === location.pathname.replace(/index\.html$/, '')) cta = CTA.photo;
    function link(n) {
      if (!n) return '<span class="le-links-sep" aria-hidden="true"></span>';
      var cur = isCurrent(n[2]) ? 'page' : n[0] === sec ? 'true' : '';
      return '<a href="' + b + n[2] + '" data-le-sec="' + n[0] + '" title="' + n[3] + '"' + (cur ? ' aria-current="' + cur + '"' : '') + (n[4] ? ' data-i18n="' + n[4] + '"' : '') + '>' + n[1] + '</a>';
    }
    /* "by" in handwriting: Caveat (OFL, assets/fonts/library/caveat) at weight 500, set as an outline so no font loads
       for four letters' worth of header. Baseline at 45.7 of 60 units; .le-by-logo's margin lines the logo up with it. */
    var BY_HAND = '<svg class="le-by-w" viewBox="0 0 50.8 60" width="12.7" height="15" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 45Q5 45 5 44Q4 44 4 43Q3 42 3 42Q3 42 3 41Q4 41 4 41Q4 41 4 41Q4 41 4 41Q5 41 5 41Q6 41 8 40Q10 39 13 37Q15 36 17 34Q19 31 20 30Q21 29 21 28Q21 27 21 26Q20 26 19 26Q17 26 15 27Q12 29 10 31Q9 32 7 34Q7 35 6 36Q5 37 5 38Q5 38 5 38Q5 39 4 39Q3 39 2 39Q2 39 2 39Q1 39 1 38Q1 37 0 37Q0 37 0 36Q-0 36 0 35Q0 34 1 33Q1 31 2 29Q2 27 3 25Q3 24 3 24Q3 24 4 23Q4 23 4 22Q4 21 4 20Q5 20 5 19Q5 19 6 18Q6 16 7 14Q7 14 8 13Q8 11 9 10Q9 8 10 7Q11 5 11 4Q12 2 13 1Q13 0 14 0Q14 -0 15 0Q15 0 16 1Q17 1 17 2Q17 2 17 2Q17 3 17 3Q17 4 16 6Q15 8 13 11Q12 15 10 18Q9 21 8 23Q8 26 7 28L7 29L8 27Q9 27 10 26Q11 25 12 24Q13 24 14 23Q15 23 16 22Q17 22 17 22Q17 22 18 22Q19 21 20 21Q22 21 23 22Q24 23 25 25Q26 26 25 28Q25 30 24 32Q24 32 24 32Q23 33 23 33Q23 34 22 35Q21 37 20 38Q18 39 17 40Q15 42 13 43Q11 44 10 44Q9 44 8 44Q7 45 7 45ZM28 60Q26 60 24 60Q22 60 20 59Q19 58 18 57Q18 56 19 55Q19 55 20 55Q21 54 21 55Q21 55 23 56Q24 56 26 56Q28 56 29 54Q31 53 31 51Q32 51 33 48Q35 46 36 44Q38 41 39 39Q39 38 39 38Q39 37 40 36Q40 35 40 35Q41 34 41 34Q41 33 41 32Q42 31 42 30Q43 29 44 27Q44 25 45 24Q46 22 46 21Q47 20 47 20Q48 20 48 20Q49 20 49 20Q50 21 51 22Q51 22 51 24Q50 25 49 27Q49 28 48 30Q47 31 47 31Q47 32 46 33Q46 34 45 35Q44 38 43 40Q42 41 42 43Q41 44 40 46Q39 49 37 51Q36 54 34 56Q33 56 32 57Q31 58 30 59Q29 59 28 60ZM37 43Q36 43 35 42Q34 41 33 40Q32 38 33 38Q33 37 33 37Q33 37 33 37Q32 37 32 36Q32 35 31 33Q31 31 31 29Q31 27 31 26Q32 25 32 23Q32 22 32 21Q32 20 32 19Q32 19 33 19Q35 18 36 20Q37 22 36 27Q36 29 36 32Q36 35 37 37Q37 39 39 40Q39 40 39 41Q39 41 39 42Q38 43 38 43Q37 43 37 43Z"/></svg>';
    return '' +
      /* The byline sits under the name inside the home link (plain text: links cannot nest) and never adds height. */
      '<a class="le-brand le-brand-by" href="' + (b || './') + '" aria-label="JustEdit by Evergrow, home" data-i18n-attr="aria-label:brand.home">' + mark() + '<span class="le-brand-t"><span class="le-wordmark">justedit<span></span></span><span class="le-by">' + BY_HAND + '<span class="le-by-logo">Evergrow</span></span></span></a>' +
      '<span class="le-top-title" aria-hidden="true"></span>' +
      '<nav class="le-links" aria-label="Sections" data-i18n-attr="aria-label:nav.sections">' + NAV.map(link).join('') + '</nav>' +
      '<span class="spacer"></span>' +
      '<button class="le-search" type="button" data-search aria-label="Search tools" data-i18n-attr="aria-label:header.search">' + icon(ICONS.search) + '<span data-i18n="header.search">Search tools</span><kbd>/</kbd><b class="le-ic-l" aria-hidden="true" data-i18n="header.searchShort">Search</b></button>' +
      '<button class="le-icon le-theme" type="button" data-appearance aria-label="Appearance" data-i18n-attr="aria-label:header.appearance" aria-haspopup="dialog"><span class="le-theme-icon-light">' + icon(ICONS.moon) + '</span><span class="le-theme-icon-dark">' + icon(ICONS.sun) + '</span></button>' +
      '<button class="le-icon le-menu" type="button" data-menu aria-label="Open menu" data-i18n-attr="aria-label:nav.openMenu" aria-expanded="false" aria-controls="le-drawer">' + icon(ICONS.menu) + '<b class="le-ic-l" aria-hidden="true" data-i18n="nav.menu">Menu</b></button>' +
      '<a class="btn btn-gold btn-sm le-cta" href="' + b + cta[0] + '"' + (cta[2] ? ' data-i18n="' + cta[2] + '"' : '') + '>' + cta[1] + '</a>';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function syncTheme() {
    var dark = root.getAttribute('data-theme') === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      if (b.classList.contains('le-icon')) b.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
    document.querySelectorAll('[data-theme-label]').forEach(function (s) { s.textContent = dark ? 'Light theme' : 'Dark theme'; });
    document.querySelectorAll('[data-ap-label]').forEach(function (s) { var st = LE.appearance.state(); s.textContent = (LE.appearance.skins.filter(function (k) { return k.id === st.skin; })[0] || {}).name + ' · ' + (st.mode === 'auto' ? IT.tt('appearance.auto', 'Auto') : dark ? IT.tt('appearance.dark', 'Dark') : IT.tt('appearance.light', 'Light')); });
    themeColor();
  }

  function mountShell() {
    var sideSlot = document.querySelector('.le-side[data-fill]');
    var topSlot = document.querySelector('.le-top[data-fill]');
    if (sideSlot) { sideSlot.innerHTML = sideHTML(); sideSlot.id = sideSlot.id || 'le-drawer'; }
    if (topSlot) topSlot.innerHTML = topHTML();
    if (document.body.classList.contains('le-built') || document.querySelector('.le-app')) { afterMount(); return; }
    var main = document.getElementById('main');
    if (!main) return;
    var app = document.createElement('div');
    app.className = 'le-app';
    var side = document.createElement('aside');
    side.className = 'le-side';
    side.id = 'le-drawer';
    side.setAttribute('aria-label', 'Menu');
    side.setAttribute('data-i18n-attr', 'aria-label:nav.menu');
    side.innerHTML = sideHTML();
    var wrap = document.createElement('div');
    wrap.className = 'le-main';
    var top = document.createElement('header');
    top.className = 'le-top';
    top.innerHTML = topHTML();
    var content = document.createElement('div');
    content.className = 'le-content';
    var scrim = document.createElement('button');
    scrim.className = 'le-scrim';
    scrim.type = 'button';
    scrim.hidden = true;
    scrim.tabIndex = -1;
    scrim.setAttribute('data-scrim', '');
    scrim.setAttribute('aria-label', 'Close menu');
    scrim.setAttribute('data-i18n-attr', 'aria-label:nav.closeMenu');
    var skip = document.querySelector('.skip');
    if (skip && skip.nextSibling) document.body.insertBefore(app, skip.nextSibling);
    else document.body.insertBefore(app, document.body.firstChild);
    app.appendChild(wrap);
    wrap.appendChild(top);
    wrap.appendChild(content);
    content.appendChild(main);
    var footer = document.querySelector('.site-footer');
    if (footer) content.appendChild(footer);
    app.appendChild(side);
    document.body.appendChild(scrim);
    afterMount();
  }

  /* First measurements wait until the first frame is on screen: the page has its layout by then, so reading it costs nothing. */
  function afterPaint(fn) {
    if (document.hidden || !window.requestAnimationFrame) setTimeout(fn, 0);
    else requestAnimationFrame(function () { setTimeout(fn, 0); });
  }
  function afterMount() {
    syncTheme();
    initDirectory();
  }

  var lastFocus = null;
  function setMenu(open) {
    var side = document.querySelector('.le-side');
    if (open === document.body.classList.contains('le-menu-open')) return;
    document.body.classList.toggle('le-menu-open', open);
    var scrim = document.querySelector('[data-scrim]');
    if (scrim) scrim.hidden = !open;
    document.querySelectorAll('[data-menu]').forEach(function (btn) { btn.setAttribute('aria-expanded', open ? 'true' : 'false'); });
    if (open) {
      drawApps();
      lastFocus = document.activeElement;
      var first = side && (side.querySelector('[aria-current="page"]') || side.querySelector('a, button'));
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 30);
    } else if (lastFocus && lastFocus.focus) {
      lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-menu]')) { setMenu(!document.body.classList.contains('le-menu-open')); return; }
    if (e.target.closest('[data-scrim], [data-menu-close]')) { setMenu(false); return; }
    if (e.target.closest('.le-nav a')) setMenu(false);

    var themeBtn = e.target.closest('[data-theme-toggle]');
    if (themeBtn) {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      theming(); root.setAttribute('data-theme', next);
      try { localStorage.setItem('le-theme', next); } catch (err) {}
      syncTheme();
      return;
    }
    if (e.target.closest('[data-appearance]')) { setMenu(false); LE.appearance.open(); return; }
    if (e.target.closest('[data-le-language]')) { e.preventDefault(); setMenu(false); openLanguage(); return; }

    var find = e.target.closest('[data-search]');
    if (find) openSearch(find);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setMenu(false);
    if (e.key === 'Tab' && document.body.classList.contains('le-menu-open')) {
      var side = document.querySelector('.le-side');
      var items = side ? [].slice.call(side.querySelectorAll('a[href], button:not([disabled]), input, summary')).filter(function (el) { return el.offsetParent !== null; }) : [];
      if (items.length) {
        var firstEl = items[0], lastEl = items[items.length - 1];
        if (!side.contains(document.activeElement)) { e.preventDefault(); firstEl.focus(); }
        else if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    }
    var tag = (e.target && e.target.tagName) || '';
    var typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    /* In the studio, Ctrl+K with something selected adds a link to it (le-studio-links.js); with nothing selected it searches. */
    var st = window.LEStudio, linking = !!(st && st.S && st.S.project && st.sel && st.sel().length);
    if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !linking))) {
      e.preventDefault();
      openSearch();
    }
  });

  /* Appearance, at the language list (the search's "Change language"; themes/#language does the same from any address). */
  function openLanguage() {
    LE.appearance.open();
    /* The dialog and its languages are files of their own, loaded on the first opening. */
    var left = 100;
    (function look() {
      var s = document.querySelector('#le-appearance[open] .ap-lang select');
      if (s) { s.scrollIntoView({ block: 'center' }); s.focus({ preventScroll: true }); } else if (left--) setTimeout(look, 60);
    })();
  }
  if (location.hash === '#language') window.addEventListener('load', openLanguage);

  /* Homepage tool directory: [data-tool-dir] holds a search field, category chips and groups of links. */
  function initDirectory() {
    var dir = document.querySelector('[data-tool-dir]');
    if (!dir || dir._le) return;
    dir._le = true;
    var input = dir.querySelector('[data-dir-search]');
    var chips = [].slice.call(dir.querySelectorAll('[data-dir-cat]'));
    var groups = [].slice.call(dir.querySelectorAll('[data-dir-group]'));
    var empty = dir.querySelector('[data-dir-empty]');
    var status = dir.querySelector('[data-dir-status]');
    /* Phones (the home page): a Popular group with its own chip is the first and only thing shown; the other chips work
       as tabs, one group at a time, and a search looks through every group. Wider screens never show Popular. */
    var popChip = dir.querySelector('[data-dir-cat="popular"]');
    var phone = popChip && window.matchMedia ? matchMedia('(max-width: 639px)') : null;
    var cat = phone && phone.matches ? 'popular' : 'all';
    /* The "Every tool" page only ([data-dir-more], scripts/build-pages.js): the same index and ranking as the header search,
       loaded when the box is first used. It takes away cards that only share a few letters, and lists up to six matches
       that have no card here: above the cards when its best match is one of them, else below. */
    var more = dir.querySelector('[data-dir-more]'), all = null, moreTop = null;
    function askIndex() { if (more && !all) loadFind().then(function (ix) { if (all) return; all = ix; apply(); if (input) input.dispatchEvent(new CustomEvent('le-dir')); }).catch(function () {}); }
    function clean(h) { return String(h || '').replace(/^(\.\.\/)+/, ''); }
    function paintMore(res, shown) {
      var rows = res ? res.items.filter(function (e) { return e.kind !== 'guide' && e.kind !== 'hub' && !shown[e.href]; }) : [];
      if (res && res.close && Object.keys(shown).length) rows = [];
      rows = rows.slice(0, 6);
      var first = res && res.items[0], lead = !!(rows.length && (first === rows[0] || !Object.keys(shown).length));
      var note = res && res.note;
      more.hidden = !rows.length && !note;
      if (more.hidden) { more.innerHTML = ''; return false; }
      more.innerHTML = (note ? '<div class="tl-note"><p>' + escapeHtml(note.say) + '</p><a class="btn" href="' + base() + escapeHtml(note.href) + '">' + escapeHtml(note.name) + '</a></div>' : '') +
        (rows.length ? '<h2 class="tl-more-h">' + (lead && !note ? 'Best matches' : 'More from JustEdit') + '</h2><ul class="tl-more-l">' + rows.map(function (e) {
          return '<li><a href="' + escapeHtml(hrefTo(e.href)) + '"' + actAttr(e) + '><b>' + escapeHtml(e.name) + '</b><span>' + escapeHtml(e.desc) + '</span></a></li>';
        }).join('') + '</ul>' : '');
      var top = lead || !!note;
      if (top !== moreTop) {
        moreTop = top;
        if (top) dir.querySelector('.pg-dir').insertBefore(more, dir.querySelector('[data-tl-fam]')); else dir.querySelector('.pg-dir').appendChild(more);
      }
      return true;
    }
    function press() { chips.forEach(function (o) { o.setAttribute('aria-pressed', o.getAttribute('data-dir-cat') === cat ? 'true' : 'false'); }); }
    function apply() {
      var words = (input ? input.value : '').trim().toLowerCase().split(/\s+/).filter(Boolean);
      var total = 0, res = all && words.length ? window.LEFind.search(all, input.value, { limit: 400 }) : null, inIndex = null, shown = {};
      if (res && res.items.length && !res.close) { inIndex = {}; res.items.forEach(function (e) { inIndex[e.href] = 1; }); }
      if (words.length) askIndex();
      dir.setAttribute('data-dir-now', words.length ? 'search' : cat);
      groups.forEach(function (g) {
        var id = g.getAttribute('data-dir-group');
        var inCat = id === 'popular' ? cat === 'popular' && !words.length : cat === 'all' || id === cat || (cat === 'popular' && words.length > 0);
        var n = 0;
        [].slice.call(g.querySelectorAll('li')).forEach(function (li) {
          var a = li.querySelector('[data-k]');
          var hay = a ? a.getAttribute('data-k') : '';
          var ok = inCat && words.every(function (w) { return hay.indexOf(w) >= 0; }) && !(inIndex && a && !inIndex[clean(a.getAttribute('href'))]);
          li.hidden = !ok;
          if (ok) { n++; if (more && a) shown[clean(a.getAttribute('href'))] = 1; }
        });
        g.hidden = n === 0;
        var count = g.querySelector('.hp-dir-label span');
        if (count) count.textContent = n;
        total += n;
      });
      var found = more ? paintMore(res, shown) : false;
      /* Nothing anywhere: the message, with every group still there to look through. */
      if (more && !total && !found && words.length) groups.forEach(function (g) {
        if (cat !== 'all' && g.getAttribute('data-dir-group') !== cat) return;
        g.hidden = false;
        [].forEach.call(g.querySelectorAll('li'), function (li) { li.hidden = false; });
        var c = g.querySelector('.hp-dir-label span');
        if (c) c.textContent = g.querySelectorAll('li').length;
      });
      if (empty) {
        empty.hidden = total > 0 || found;
        var q = empty.querySelector('[data-dir-query]');
        if (q) q.textContent = input ? input.value.trim() : '';
      }
      if (found) total += more.querySelectorAll('li').length;
      if (status) status.textContent = more && !total && words.length ? 'Nothing matches. Every tool is listed below.' : total + (total === 1 ? ' tool' : ' tools') + ' shown';
    }
    if (input) input.addEventListener('input', apply);
    if (input && more) input.addEventListener('focus', askIndex);
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        cat = c.getAttribute('data-dir-cat');
        press();
        apply();
        /* Phone tabs: the chosen tab comes into view in its row, and a tab picked further down the page starts its
           group from the top, under the row that sticks. */
        if (phone && phone.matches) {
          var row = c.parentNode;
          if (row.scrollTo) row.scrollTo({ left: Math.max(0, c.offsetLeft - 24), behavior: 'smooth' });
          var first = groups.filter(function (g) { return !g.hidden; })[0];
          var top = first ? first.getBoundingClientRect().top : 0;
          var dock = dir.querySelector('.hp-dir-bar') || row;
          var under = dock.getBoundingClientRect().bottom + 12;
          if (first && top < under) window.scrollTo(0, window.pageYOffset + top - under);
        }
      });
    });
    if (phone) {
      var swap = function () {
        if (phone.matches && cat === 'all') cat = 'popular';
        else if (!phone.matches && cat === 'popular') cat = 'all';
        else return;
        press();
        apply();
      };
      if (phone.addEventListener) phone.addEventListener('change', swap); else if (phone.addListener) phone.addListener(swap);
    }
    press();
    apply();
    /* Phones: while the search-and-tabs dock is stuck at the top of the list, the site header steps aside. */
    var bar = dir.querySelector('.hp-dir-bar'), rowEl = chips.length ? chips[0].parentNode : null, raf = 0, root = document.documentElement;
    function dock() {
      raf = 0;
      var on = false;
      if (phone && phone.matches && bar && getComputedStyle(bar).position === 'sticky') {
        var b = bar.getBoundingClientRect(), d = dir.getBoundingClientRect(), top = parseFloat(getComputedStyle(bar).top) || 0;
        on = b.top <= top + 1 && d.bottom > b.bottom + 24;
      }
      if (on !== root.hasAttribute('data-dir-dock')) { if (on) root.setAttribute('data-dir-dock', ''); else root.removeAttribute('data-dir-dock'); }
    }
    function edge() { if (rowEl) rowEl.classList.toggle('is-end', rowEl.scrollLeft + rowEl.clientWidth >= rowEl.scrollWidth - 4); }
    if (bar) {
      window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(dock); }, { passive: true });
      window.addEventListener('resize', function () { if (!raf) raf = requestAnimationFrame(dock); edge(); });
    }
    if (rowEl) rowEl.addEventListener('scroll', edge, { passive: true });
    afterPaint(function () { if (bar) dock(); edge(); });
  }

  /* ---------- Apps: the catalogue and its forgiving search (assets/js/le-find.js reads assets/data/apps.json) ----------
     Both load the first time the menu or the search opens. */
  var FIND = null, findWait = null;
  function loadFind() {
    if (FIND) return Promise.resolve(FIND);
    if (findWait) return findWait;
    findWait = new Promise(function (res, rej) {
      if (window.LEFind) { res(window.LEFind); return; }
      var sc = document.createElement('script');
      sc.src = base() + 'assets/js/le-find.js';
      sc.onload = function () { if (window.LEFind) res(window.LEFind); else rej(new Error('le-find')); };
      sc.onerror = rej;
      document.head.appendChild(sc);
    }).then(function (F) { return F.load(base()); }).then(function (ix) { FIND = ix; return ix; })
      .catch(function (e) { findWait = null; throw e; });
    return findWait;
  }
  IT.findApps = loadFind;
  function isGuide(e) { return e.kind === 'guide'; }
  /* An Expert mode feature's label: "Expert mode · Light". */
  function xpNote(e) { return 'Expert mode' + (e.catName && e.catName !== 'Expert mode' ? ' · ' + e.catName : ''); }
  /* A result's address (a direct answer may lie outside the site), and what an answer does in place: app.js opens the
     languages or the storage list over the page instead of leaving it. */
  function hrefTo(h) { return /^https?:/.test(h) ? h : base() + h; }
  function actAttr(e) { return e.act === 'storage' ? ' data-le-storage' : e.act === 'language' ? ' data-le-language' : /^https?:/.test(e.href) ? ' target="_blank" rel="noopener"' : ''; }
  var KIND_NOTE = { studio: 'Studio', hub: 'Browse by need', guide: 'Guide' };
  function appRow(e, withCat) {
    var note = withCat ? (e.kind === 'guide' ? 'Guide · ' + (e.catName || '') : e.kind === 'feature' ? xpNote(e) : e.catName || KIND_NOTE[e.kind] || '') : '';
    if (e.variants && e.variants.length) note = (note ? note + ' · ' : '') + 'also to ' + e.variants.slice(0, 3).join(', ') + (e.variants.length > 3 ? '…' : '');
    return '<a class="item le-sub" href="' + escapeHtml(hrefTo(e.href)) + '"' + actAttr(e) + (isCurrent(e.href) ? ' aria-current="page"' : '') + '><span>' + escapeHtml(e.name) + '</span>' + (note ? '<small>' + escapeHtml(note) + '</small>' : '') + '</a>';
  }
  /* A category's own page gets a row in its fold only when the drawer does not already list it (hubs, studios). */
  function inDrawer(href) { return /^(studio|pdf-studio|convert-to-pdf|convert-pdf|recipes)\/$/.test(href) || HUBS.some(function (h) { return h[1] === href; }); }
  function catHTML(c, open) {
    return '<details class="le-cat" data-cat="' + c.cat + '"' + (open ? ' open' : '') + '><summary>' + icon(ICONS[c.icon] || ICONS.grid) +
      '<span class="le-cat-name">' + escapeHtml(c.name) + '</span><span class="le-count" title="' + c.count + ' apps">' + c.count + '</span>' + icon(ICONS.chevron) + '</summary>' +
      '<div class="le-cat-items">' + c.items.map(function (e) { return appRow(e); }).join('') +
      (c.href && !inDrawer(c.href) ? '<a class="item le-sub le-cat-all" href="' + base() + c.href + '"><span>' + escapeHtml(c.name) + ' page</span></a>' : '') + '</div></details>';
  }
  var appsDrawn = false;
  function drawApps() {
    var list = document.querySelector('[data-le-apps-list]');
    if (!list || appsDrawn) return;
    appsDrawn = true;
    loadFind().then(function () {
      var q = document.querySelector('[data-le-apps-q]');
      paintApps(q ? q.value : '');
      if (q && !q._le) {
        q._le = true;
        q.addEventListener('input', function () { paintApps(q.value); });
        q.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          var a = document.querySelector('[data-le-apps-list] a');
          if (a) a.click();
        });
      }
    }).catch(function () {
      appsDrawn = false;
      list.innerHTML = '<p class="le-apps-note">The app list could not load. <a href="' + base() + 'tools/">See every tool</a></p>';
    });
  }
  /* No words: every category, closed, with its count (the one holding this page open). Words: the matching apps themselves,
     then the categories that match. */
  function paintApps(q) {
    var list = document.querySelector('[data-le-apps-list]');
    if (!list || !FIND) return;
    if (!String(q).trim()) {
      list.innerHTML = FIND.cats.map(function (c) { return catHTML(c, c.items.some(function (e) { return isCurrent(e.href); })); }).join('');
      return;
    }
    var r = window.LEFind.search(FIND, q, { limit: 40 });
    /* Help guides after the apps. */
    var ordered = r.items.filter(function (e) { return !isGuide(e); }).concat(r.items.filter(isGuide));
    var html = (r.pins || []).map(function (p) { return '<a class="item le-sub le-pin" href="' + base() + p.href + '"><span>' + escapeHtml(p.name) + '</span><small>' + escapeHtml(p.desc) + '</small></a>'; }).join('') +
      ordered.slice(0, 30).map(function (e) { return appRow(e, true); }).join('');
    if (r.cats.length) html += '<p class="le-apps-note">Categories</p>' + r.cats.slice(0, 4).map(function (c) { return catHTML(c, false); }).join('');
    if (r.note) html = '<p class="le-apps-note">' + escapeHtml(r.note.say) + '</p><a class="item le-sub" href="' + base() + escapeHtml(r.note.href) + '"><span>' + escapeHtml(r.note.name) + '</span></a>' + html;
    if (!html) html = '<p class="le-apps-note">No app matches “' + escapeHtml(q.trim()) + '”. Try one of these:</p>' + TRY.map(function (x) { return '<a class="item le-sub" href="' + base() + x[1].replace(/&/g, '&amp;') + '"><span>' + x[0] + '</span></a>'; }).join('');
    else if (r.close && !r.note) html = '<p class="le-apps-note">No exact match. The closest:</p>' + html;
    list.innerHTML = html;
  }

  /* In the Design Studio and the PDF Studio the search is the studio's own quick search (le-studio-search.js): only what
     that studio can do, with templates, photos, vectors, fonts and help. It loads the first time it opens. */
  var qsWait = null;
  function inStudio() { return !!(document.getElementById('ps-app') && window.PS) || !!(window.LEStudio && document.getElementById('sx')); }
  function loadStudioSearch() {
    if (window.LEStudioSearch) return Promise.resolve(window.LEStudioSearch);
    if (qsWait) return qsWait;
    qsWait = new Promise(function (res, rej) {
      if (!document.querySelector('link[data-le-qs]')) {
        var css = document.createElement('link');
        css.rel = 'stylesheet'; css.href = base() + 'assets/css/le-studio-search.css'; css.setAttribute('data-le-qs', '');
        document.head.appendChild(css);
      }
      var sc = document.createElement('script');
      sc.src = base() + 'assets/js/le-studio-search.js';
      sc.onload = function () { if (window.LEStudioSearch) res(window.LEStudioSearch); else rej(new Error('le-studio-search')); };
      sc.onerror = function () { qsWait = null; rej(new Error('le-studio-search')); };
      document.head.appendChild(sc);
    });
    return qsWait;
  }
  IT.studioSearch = loadStudioSearch;
  function openSearch(el) {
    setMenu(false);
    if (inStudio()) {
      if (window.LEStudioSearch && window.LEStudioSearch.open()) return;
      loadStudioSearch().then(function (S) { S.open(); }, function () { openSiteSearch(el); });
      return;
    }
    openSiteSearch(el);
  }
  /* The same for any other full-screen dialog with a field (the studios' search): while it is open on a phone it gets
     --seen-h and --seen-top, the height and top of what can be seen; its CSS sizes it by them (falling back to 100dvh).
       IT.seen(dialog, '(max-width: 640px)')   call on every opening; it lets go when the dialog closes */
  IT.seen = function (el, mq) {
    var vv = window.visualViewport;
    if (!el || !vv || el._leSeen) return;
    var set = el._leSeen = function () {
      if ((mq && !window.matchMedia(mq).matches) || vv.scale > 1.01) { el.style.removeProperty('--seen-h'); el.style.removeProperty('--seen-top'); return; }
      el.style.setProperty('--seen-h', Math.floor(vv.height) + 'px');
      el.style.setProperty('--seen-top', Math.max(0, Math.round(vv.offsetTop)) + 'px');
    };
    vv.addEventListener('resize', set); vv.addEventListener('scroll', set); window.addEventListener('resize', set);
    el.addEventListener('close', function off() {
      el.removeEventListener('close', off);
      vv.removeEventListener('resize', set); vv.removeEventListener('scroll', set); window.removeEventListener('resize', set);
      el._leSeen = null;
      el.style.removeProperty('--seen-h'); el.style.removeProperty('--seen-top');
    });
    set();
  };
  /* The site's own search window is le-site-search.js with its styles: loaded when the pointer or a finger comes down on
     Search, or once a site page is idle, so a phone's keyboard comes up with the tap. A studio asks for it only when its
     own search cannot load. */
  var SITE = null, ssWait = null, ssAsked = false;
  function loadSiteSearch() {
    if (ssWait) return ssWait;
    ssWait = new Promise(function (res, rej) {
      var bad = function () { ssWait = null; rej(new Error('le-site-search')); };
      var css = document.createElement('link'), sc = document.createElement('script'), left = 2;
      var ok = function () { if (--left) return; if (IT._siteSearch) res(SITE = IT._siteSearch); else bad(); };
      css.rel = 'stylesheet'; css.href = base() + 'assets/css/le-site-search.css'; css.onload = ok; css.onerror = function () { css.remove(); sc.remove(); bad(); };
      sc.src = base() + 'assets/js/le-site-search.js'; sc.onload = ok; sc.onerror = function () { css.remove(); sc.remove(); bad(); };
      document.head.appendChild(css); document.head.appendChild(sc);
    });
    return ssWait;
  }
  function openSiteSearch(el) {
    if (SITE) { SITE.open(); return; }
    if (ssAsked) return;   /* pressed again while it downloads: it opens once */
    ssAsked = true;
    var job = loadSiteSearch().then(function (S) { ssAsked = false; S.open(); }, function () { ssAsked = false; IT.say('Search did not download. Check your connection and try again.'); });
    if (el && LE.fb && LE.fb.track) LE.fb.track(job, el);
  }
  function warmSiteSearch() { if (!inStudio() && !document.getElementById('sx') && !document.getElementById('ps-app')) loadSiteSearch().catch(function () {}); }
  document.addEventListener('pointerdown', function (e) { if (e.target && e.target.closest && e.target.closest('[data-search]')) warmSiteSearch(); }, true);
  window.addEventListener('load', function () { if (window.requestIdleCallback) requestIdleCallback(warmSiteSearch, { timeout: 4000 }); else setTimeout(warmSiteSearch, 1500); });
  /* What le-site-search.js draws with. */
  IT._search = { base: base, escapeHtml: escapeHtml, hrefTo: hrefTo, actAttr: actAttr, xpNote: xpNote, loadFind: loadFind, find: function () { return FIND; }, tools: TOOLS, hubs: HUBS };

  /* The everyday jobs offered when nothing matches (here and in the search window). */
  var TRY = [['Edit a photo', 'studio/?tool=photo'], ['Make a photo smaller', 'image-compressor/'], ['Remove a background', 'background-remover/'], ['Sign a PDF', 'pdf-studio/?panel=sign'], ['Make a collage', 'collage-maker/'], ['Every tool', 'tools/']];
  IT._search.TRY = TRY;
  if (!window.LE_YANDEX && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    /* After the load event and the first idle moment: the offline download (the whole editor on a first visit) starts once
       the page has finished starting, not while it still is. */
    var swReg = null;
    window.addEventListener('load', function () {
      /* Phones: only what is opened (docs/LOADING.md). The worker cannot see the device, so a phone that never had the
         app leaves a note where the worker reads its other choices (le-packs-v1, ./__packs/app) before the worker is
         registered: { light: true, keep: [] }. The worker then downloads the shared files and the part this page belongs
         to, and each other part the first time it is used. A phone is what le-phone-gate.js calls one. A device that
         already has a worker, or a choice, is left exactly as it is. */
      var lightFirst = function () {
        try {
          var g = window.LE_PHONE_GATE;
          if (g == null) g = !navigator.webdriver && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600;
          if (!g || !window.caches || navigator.serviceWorker.controller) return Promise.resolve();
          var key = new URL((base() || './') + '__packs/app', location.href).href;
          return navigator.serviceWorker.getRegistration(base() || './').then(function (reg) {
            if (reg) return;
            return caches.open('le-packs-v1').then(function (c) {
              return c.match(key).then(function (hit) {
                if (hit) return;
                var at = Date.now();
                return c.put(key, new Response(JSON.stringify({ app: null, keep: [], light: true, at: at }), { headers: { 'content-type': 'application/json', 'x-le-at': String(at) } }));
              });
            });
          }).catch(function () {});
        } catch (e) { return Promise.resolve(); }
      };
      var go = function () { lightFirst().then(function () { return navigator.serviceWorker.register(base() + 'sw.js', { scope: base() || './', updateViaCache: 'none' }); }).then(function (r) { swReg = r; }).catch(function () {}); };
      var idle = function () { if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else setTimeout(go, 1000); };
      /* A page the worker already serves registers as before (that is only the check for a new version). A first visit
         waits until the page has gone quiet: no file of its own finished and no tap or key for 3 s, at most 15 s, or at
         once when the tab is hidden. On a slow link the whole-editor download would otherwise hold the connection just
         when the first taps need their own files. window.LE_SW_NOW = true skips the wait. */
      if (navigator.serviceWorker.controller || window.LE_SW_NOW) { idle(); return; }
      var done = false, t = 0, cap = 0, po = null;
      var evs = ['pointerdown', 'keydown'];
      var fire = function () {
        if (done) return;
        done = true;
        clearTimeout(t); clearTimeout(cap);
        if (po) try { po.disconnect(); } catch (e) {}
        document.removeEventListener('visibilitychange', vis);
        evs.forEach(function (n) { window.removeEventListener(n, arm, true); });
        idle();
      };
      var arm = function () { if (done) return; clearTimeout(t); t = setTimeout(fire, 3000); };
      var vis = function () { if (document.visibilityState === 'hidden') fire(); };
      cap = setTimeout(fire, 15000);
      try { po = new PerformanceObserver(arm); po.observe({ type: 'resource' }); } catch (e) { po = null; }
      document.addEventListener('visibilitychange', vis);
      evs.forEach(function (n) { window.addEventListener(n, arm, true); });
      if (document.visibilityState === 'hidden') fire(); else arm();
    });
    /* While a version downloads (a first visit, or an update behind an open page), say when this page needs the
       connection: a module is loading, or the person just tapped or typed. The worker then downloads on two lanes
       instead of six for the few seconds named (sw.js 'le-pace'); it is back to six by itself. */
    (function () {
      var loading = 0, last = 0, again = 0;
      function pace(ms) {
        var w = swReg && swReg.installing;
        if (!w) return;
        try { w.postMessage({ type: 'le-pace', busy: true, ms: ms }); } catch (e) {}
      }
      function tell() {
        clearTimeout(again);
        if (loading > 0) { pace(6000); again = setTimeout(tell, 4000); } else pace(1500);
      }
      window.addEventListener('le-load', function (e) {
        var st = e.detail && e.detail.state;
        if (st === 'loading') loading++; else if (loading > 0) loading--;
        tell();
      });
      ['pointerdown', 'keydown'].forEach(function (n) {
        window.addEventListener(n, function () {
          var now = Date.now();
          if (loading || now - last < 1500) return;
          last = now;
          pace(4000);
        }, true);
      });
    })();
  }

  window.addEventListener('offline', function () { IT.say('You are offline. Tools on this device keep working.'); });

  /* Long pages open in slices. The sections far below the first screen keep a placeholder height while the page starts, so
     the browser lays out what is on screen first; after that each one gets its layout by itself, in an idle moment. The
     finished page is exactly the same. Not when a page opens part way down (a link to a section, a reload, Back). */
  (function () {
    if (!window.requestIdleCallback || !window.CSS || !CSS.supports || !CSS.supports('contain-intrinsic-size', 'auto 1px') || location.hash) return;
    var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (!nav || nav.type !== 'navigate') return;
    var list = [].filter.call(document.querySelectorAll('#main .pg > section, #main .home > section, #main.pg > section, #main.home > section'), function (el) { return [].indexOf.call(el.parentNode.children, el) >= 2; });
    var foot = document.querySelector('.hp-foot');
    if (foot) list.push(foot);
    if (list.length < 3) return;
    list.forEach(function (el) { el.style.contentVisibility = 'auto'; el.style.containIntrinsicSize = 'auto ' + (el === foot ? 2200 : 800) + 'px'; });
    function next() {
      var el = list.shift();
      if (!el) return;
      el.style.contentVisibility = el.style.containIntrinsicSize = '';
      if (!el.getAttribute('style')) el.removeAttribute('style');
      requestIdleCallback(next, { timeout: 300 });
    }
    function start() { requestIdleCallback(next, { timeout: 1000 }); }
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
    window.addEventListener('beforeprint', function () { while (list.length) { var el = list.shift(); el.style.contentVisibility = el.style.containIntrinsicSize = ''; } });
  })();

  mountShell();
  /* The saved language (or an offer for a supported browser language) loads the runtime; it translates the page itself. */
  if (IT.wantsI18n()) IT.loadI18n();
  document.addEventListener('le-i18n', function () { syncTheme(); });

  LE.appearance.onChange(syncTheme);
  syncTheme();
  /* Large title that collapses into the bar: when the page's title scrolls away, its words appear in the top bar. */
  (function () {
    var h1 = document.querySelector('.pg-hero h1, .hero h1, .page-intro h1, main > section h1');
    var bar = document.querySelector('.le-top') || document.querySelector('.cvf-body .cv-top');
    if (!bar) return;
    /* The pill lifts (a shadow) once content passes beneath it. */
    var lifted = false;
    var lift = function () { var on = (window.scrollY || document.documentElement.scrollTop) > 2; if (on !== lifted) { lifted = on; bar.classList.toggle('is-scrolled', on); } };
    window.addEventListener('scroll', lift, { passive: true });
    /* Reading the scroll position here, while the page's scripts still run, made the browser lay the whole page out at
       once (one long task on long pages). */
    afterPaint(lift);
    if (!h1 || !bar.classList.contains('le-top') || !window.IntersectionObserver || document.querySelector('.hp-hero')) return;
    /* The title sits in the pill's own flow (beside the logo, before search and menu), so it can never cover them. */
    var t = bar.querySelector('.le-top-title');
    if (!t) { t = document.createElement('span'); t.className = 'le-top-title'; t.setAttribute('aria-hidden', 'true'); var brand = bar.querySelector('.le-brand'); bar.insertBefore(t, brand ? brand.nextSibling : bar.firstChild); }
    t.textContent = h1.textContent.replace(/\s+/g, ' ').trim();
    new IntersectionObserver(function (es) { bar.classList.toggle('is-titled', !es[0].isIntersecting); }, { rootMargin: '-64px 0px 0px 0px' }).observe(h1);
  })();
  /* On/off options on tool pages are switches (styled in app.css; Lapis keeps checkboxes). */
  document.querySelectorAll('.check > input[type="checkbox"]:not([role])').forEach(function (i) { i.setAttribute('role', 'switch'); });
})();

/* Light first load (docs/LOADING.md): the install, device-support and download code below is not needed for the first
   paint, so it loads after the load event when the main thread is idle, or at once when the address asks for it.
   window.__leLate(fn, urgent) runs fn then. */
(function () {
  'use strict';
  if (window.__leLate) return;
  var queue = [], ran = false;
  function run() { if (ran) return; ran = true; queue.splice(0).forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function go() { if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 400 }); else setTimeout(run, 150); }
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
  window.__leLate = function (fn, urgent) { if (urgent || ran) fn(); else queue.push(fn); };
  window.__leLate.now = run;
})();

/* Install, updates and storage manager: loads le-pwa.js and le-pwa.css on every page.
   The install prompt can fire before le-pwa.js arrives, so it is kept here until then. */
(function () {
  'use strict';
  if (window.__lePwaLoader) return;
  window.__lePwaLoader = true;
  if (window.LE_YANDEX) return;   /* Yandex Games build: no install prompt, no offline worker */
  var early = window.__lePwaEarly = { prompt: null, installed: false };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); early.prompt = e; });
  window.addEventListener('appinstalled', function () { early.installed = true; early.prompt = null; });
  var base = document.documentElement.getAttribute('data-root') || '';
  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = base + 'assets/css/le-pwa.css';
    document.head.appendChild(css);
    var js = document.createElement('script');
    js.src = base + 'assets/js/le-pwa.js';
    js.async = true;
    document.head.appendChild(js);
  }
  /* Addresses that need it at once: ?install=, ?storage=1, #storage, a shared file. */
  var urgent = /[?&](install|storage|share-target|shared)=/.test(location.search) || location.hash === '#storage';
  window.__leLate(load, urgent);
  /* Install app or Storage tapped before it arrived: load it now and do what was asked. */
  window.addEventListener('click', function (e) {
    if (window.LEPwa || !e.target || !e.target.closest) return;
    var inst = e.target.closest('[data-le-install], .le-install, .install-btn'), st = !inst && e.target.closest('[data-le-storage]');
    if (!inst && !st) return;
    e.preventDefault();
    load();
    window.addEventListener('le-pwa-ready', function () { if (inst) window.LEPwa.install(); else window.LEPwa.openStorage(); }, { once: true });
  }, true);
})();

/* Device support checks (LE.support): loads le-support.js and le-support.css on every page. Features may push
   their definitions onto window.LE_SUPPORT_DEFS before it arrives. See docs/SUPPORT.md. */
(function () {
  'use strict';
  if (window.__leSupportLoader) return;
  window.__leSupportLoader = true;
  window.LE_SUPPORT_DEFS = window.LE_SUPPORT_DEFS || [];
  var base = document.documentElement.getAttribute('data-root') || '';
  window.__leLate(function () {
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = base + 'assets/css/le-support.css';
    document.head.appendChild(css);
    var js = document.createElement('script');
    js.src = base + 'assets/js/le-support.js';
    js.async = true;
    document.head.appendChild(js);
  });
})();

/* Download policy and packs (LE.downloads): loads le-downloads.js and le-downloads.css on every page. See docs/DOWNLOADS.md. */
(function () {
  'use strict';
  if (window.__leDownloadsLoader) return;
  window.__leDownloadsLoader = true;
  var base = document.documentElement.getAttribute('data-root') || '';
  window.__leLate(function () {
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = base + 'assets/css/le-downloads.css';
    document.head.appendChild(css);
    var js = document.createElement('script');
    js.src = base + 'assets/js/le-downloads.js';
    js.async = true;
    document.head.appendChild(js);
  });
})();

/* Pictures load calmly (app.css, "Every picture the pages add"): each <img> a page adds waits hidden over a shimmer on its
   tile until it loads, then fades in; one that fails hides and its tile shows a picture icon. One watcher for the site and
   the studio, so cards need no code of their own. An image already loaded is left alone; data-noskel opts out. */
(function () {
  'use strict';
  if (window.__leImgWait || !window.MutationObserver || !document.addEventListener) return;
  window.__leImgWait = true;
  /* The tile: the picture's own box when it sits nearly alone in it (a card's art, a grid cell), not a whole list. */
  function tile(img) {
    var p = img.parentNode;
    if (p && p.tagName === 'PICTURE') p = p.parentNode;
    return p && p.nodeType === 1 && p !== document.body && p.childElementCount <= 4 ? p : null;
  }
  function settle(img, bad) {
    var t = tile(img);
    if (img.classList.contains('le-iw') && !bad) img.classList.add('le-in');
    img.classList.remove('le-iw');
    img.classList.toggle('le-ib', bad);
    if (t) { t.classList.remove('le-iwp', 'le-iws'); t.classList.toggle('le-ibp', bad); }
  }
  /* le-iws (app.css): the sweep moved by transform, on tiles that are positioned, clip and have ::before free. Once a frame. */
  var upq = [], upRaf = 0;
  function upgrade() {
    upRaf = 0;
    var list = upq, ok = []; upq = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      if (!t.classList.contains('le-iwp') || !t.isConnected) continue;
      var cs = getComputedStyle(t);
      if (cs.position === 'static' || cs.overflowX === 'visible' || cs.overflowY === 'visible' || cs.display === 'inline' || cs.display === 'contents') continue;
      var bc = getComputedStyle(t, '::before').content; if (bc && bc !== 'none' && bc !== 'normal') continue;
      ok.push(t);
    }
    for (var j = 0; j < ok.length; j++) ok[j].classList.add('le-iws');
  }
  function waitOn(t) {
    t.classList.add('le-iwp');
    if (t.classList.contains('le-iws')) return;
    upq.push(t);
    if (!upRaf) upRaf = window.requestAnimationFrame ? requestAnimationFrame(upgrade) : setTimeout(upgrade, 16);
  }
  function watch(img) {
    if (img.__leIw || img.hasAttribute('data-noskel')) return;
    img.__leIw = 1;
    var src = img.getAttribute('src') || img.getAttribute('srcset');
    if (src && img.complete) { if (!img.naturalWidth && !/\.svg(\?|#|$)/i.test(src)) settle(img, true); return; }
    img.classList.add('le-iw');
    var t = tile(img);
    if (t) waitOn(t);
  }
  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'IMG') watch(node);
    else if (node.firstElementChild) { var list = node.getElementsByTagName('img'); for (var i = 0; i < list.length; i++) watch(list[i]); }
  }
  /* load and error do not bubble; listening in the capture phase sees every picture's. A new src that loads clears a failure;
     a new src on a picture that showed fine keeps it showing (live previews swap theirs often). */
  document.addEventListener('load', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.__leIw) settle(t, false); }, true);
  document.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.__leIw && (t.getAttribute('src') || t.getAttribute('srcset'))) settle(t, true); }, true);
  new MutationObserver(function (recs) {
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i];
      if (r.type === 'attributes') { var im = r.target; if (im.__leIw && !im.complete && im.classList.contains('le-ib')) { im.classList.remove('le-ib'); im.classList.add('le-iw'); var t = tile(im); if (t) waitOn(t); } continue; }
      for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  scan(document.documentElement);
})();

/* Slider fill. The filled part of every custom slider track is a gradient that stops at a CSS variable (--t in the studio
   and its dialogs, --p in PDF Studio and the Shape studio, --v in the panel kit). The variable used to be written only by
   the sliders that some helper built, so a hand-made <input type="range"> stayed filled to its 50% default while its knob
   and number moved. It is written here for every range input on every page: when one appears, on input and change, when
   code sets .value (no event fires for that), and when min, max, step or value attributes change. The stop is measured
   along the knob's travel (half a knob in from each end), so the fill ends under the middle of the knob.
   LE.rangeFill(input) paints one now; LE.rangeFill.at(fraction) gives the stop for a 0..1 position (for a zero mark). */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.rangeFill || typeof document === 'undefined') return;
  function at(f) {
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    return 'calc(var(--thumb, 18px) / 2 + ' + (Math.round(f * 100000) / 100000) + ' * (100% - var(--thumb, 18px)))';
  }
  function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
  function paint(inp) {
    if (!inp || inp.type !== 'range') return;
    var lo = num(inp.min, 0), hi = num(inp.max, 100), v = num(inp.value, lo);
    var f = hi > lo ? (v - lo) / (hi - lo) : 0;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    var rtl = document.documentElement.dir === 'rtl' || (inp.closest && !!inp.closest('[dir="rtl"]'));
    var key = f + (rtl ? 'r' : '');
    if (inp.__leFill === key) return;
    inp.__leFill = key;
    var stop = at(f), st = inp.style;
    st.setProperty('--t', stop); st.setProperty('--p', stop); st.setProperty('--v', stop);
    if (rtl) st.setProperty('--ta', '270deg'); else if (st.getPropertyValue('--ta')) st.removeProperty('--ta');
  }
  paint.at = at;
  LE.rangeFill = paint;
  function onEvent(e) { var t = e.target; if (t && t.tagName === 'INPUT' && t.type === 'range') paint(t); }
  document.addEventListener('input', onEvent, true);
  document.addEventListener('change', onEvent, true);
  /* value set from code: Reset, a preset, a style change */
  try {
    var proto = window.HTMLInputElement && window.HTMLInputElement.prototype;
    ['value', 'valueAsNumber'].forEach(function (name) {
      var d = proto && Object.getOwnPropertyDescriptor(proto, name);
      if (!d || !d.set || !d.configurable) return;
      Object.defineProperty(proto, name, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, v); if (this.type === 'range') paint(this); } });
    });
    ['stepUp', 'stepDown'].forEach(function (name) {
      var fn = proto && proto[name];
      if (typeof fn !== 'function') return;
      proto[name] = function () { var r = fn.apply(this, arguments); if (this.type === 'range') paint(this); return r; };
    });
  } catch (e) { /* a browser that will not have these wrapped still paints on input, change and when a slider appears */ }
  function scan(n) {
    if (!n || n.nodeType !== 1) return;
    if (n.tagName === 'INPUT') { paint(n); return; }
    if (!n.firstElementChild) return;
    var list = n.getElementsByTagName('input');
    for (var i = 0; i < list.length; i++) if (list[i].type === 'range') paint(list[i]);
  }
  if (window.MutationObserver) {
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var r = recs[i];
        if (r.type === 'attributes') { if (r.target.tagName === 'INPUT') { r.target.__leFill = null; paint(r.target); } continue; }
        for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['min', 'max', 'step', 'value', 'type'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { scan(document.documentElement); });
  scan(document.documentElement);
})();

/* Horizontal scroll with the mouse wheel: containers that scroll sideways (rows, chips, filters) move horizontally
   when the wheel turns over them, so a mouse can reach what overflows. */
(function () {
  document.addEventListener('wheel', function (e) {
    var el = e.target;
    while (el && el !== document.documentElement) {
      var cs = (window.getComputedStyle ? getComputedStyle(el) : null);
      if (cs && (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          var before = el.scrollLeft;
          el.scrollLeft += e.deltaY;
          if (el.scrollLeft !== before) e.preventDefault();
        }
        return;
      }
      el = el.parentElement;
    }
  }, { passive: false });
})();
