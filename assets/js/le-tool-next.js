/* JustEdit: "Do more with this file", the next step after a tool page has made a file (docs/SITE.md "The next step").
   Loaded only when a result is shown or a file arrives (?from=hub), by le-tool-ui.js (LETool) and le-tool-kit.js (LETW).

   LE.toolNext.row(files, opts)   -> a row of up to four labelled buttons for these files ([{ blob, name }] or Files), or null.
                                     opts.without: step ids to leave out ('password' after a password was taken off).
                                     The page's own tool is never offered. The row keeps its own hold on the files.
   LE.toolNext.share(file)        -> a Share button where the device can share this file, or null
   LE.toolNext.take(accept)       -> Promise of the files handed over to this page, as File objects, once; the record is
                                     deleted as it is read. .from is 'next' for a file from another tool's last step,
                                     .lost is true when a last step could not store it.
   LE.toolNext.line(list)         -> "photo.jpg is ready from the last step.", or how to go on when it could not come along
   Files travel in this browser's own storage (IndexedDB "localeditor" / "kv" / "handoff", the studios' record). Nothing is
   uploaded, and a password is never part of it. ES2018, no dependencies. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {}, doc = document;
  if (LE.toolNext) return;
  var MAX = 20, BIG = 2e6;
  var root = function () {
    var s = doc.querySelector('[data-tw][data-root]'), r = (s && s.getAttribute('data-root')) || doc.documentElement.getAttribute('data-root') || '';
    return r && r.charAt(r.length - 1) !== '/' ? r + '/' : r;
  };
  var I = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
  var SMALL = I('<path d="M4 14h6v6M20 10h-6V4M14 10l6-6M10 14l-6 6"/>');
  /* own: the pages that do this step themselves. one: a step that takes a single file. */
  var STEPS = {
    image: [
      { id: 'small', name: 'Make it smaller', to: 'image-compressor/', own: /^(image-compressor|compress-image-to-)/, ic: SMALL },
      { id: 'size', name: 'Resize', to: 'image-resizer/', own: /^(image-resizer|resize-signature|passport-size-photo-maker)/, ic: I('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 15l6-6M11 9h4v4"/>') },
      { id: 'pdf', name: 'Put in a PDF', to: 'jpg-to-pdf/', own: /^jpg-to-pdf/, ic: I('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M12 11v6M9 14h6"/>') },
      { id: 'bg', name: 'Remove background', to: 'background-remover/', own: /^(background-remover|resize-signature|passport-size-photo-maker)/, one: true, ic: I('<circle cx="12" cy="9" r="3.2"/><path d="M5.5 20c.6-3.6 3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/>') },
      { id: 'design', name: 'Add to a design', to: 'studio/', studio: true, one: true, ic: I('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4"/>') }
    ],
    pdf: [
      { id: 'small', name: 'Make it smaller', to: 'compress-pdf/', own: /^compress-pdf/, ic: SMALL },
      { id: 'sign', name: 'Sign it', to: 'pdf-studio/?panel=sign', studio: true, ic: I('<path d="M3 17c2.5-2 4-8 6.5-8 2.8 0-.8 8 2.2 8 2 0 2.6-3.5 4.6-3.5 1.6 0 1.7 2.5 4.7 2.5"/><path d="M3 21h18"/>') },
      { id: 'password', name: 'Add a password', to: 'password-protect-pdf/', own: /^password-protect-pdf/, ic: I('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') },
      { id: 'join', name: 'Join with another PDF', to: 'merge-pdf/', own: /^merge-pdf/, ic: I('<path d="M8 6h10a2 2 0 0 1 2 2v12"/><rect x="3" y="3" width="11" height="15" rx="2"/>') },
      { id: 'word', name: 'Turn it into Word', to: 'pdf-to-word/', own: /^pdf-to-word/, ic: I('<path d="M4 7h13M13 3l4 4-4 4M20 17H7M11 13l-4 4 4 4"/>') }
    ]
  };

  var CSS = '.le-next{grid-column:1/-1;display:grid;gap:8px;padding-top:16px;margin-top:4px;border-top:1px solid var(--line,rgba(0,0,0,.12))}' +
    '.le-next-h{margin:0!important;font-size:14px!important;font-weight:650;line-height:1.3;color:var(--ink)!important}' +
    '.le-next-l{display:grid;grid-template-columns:repeat(auto-fit,minmax(176px,1fr));gap:8px}' +
    '.le-next-l .btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;min-width:0;margin:0;padding:8px 12px;font-size:14px;line-height:1.2;white-space:normal;text-align:left}' +
    '.le-next-l .btn svg{flex:none;width:18px;height:18px}' +
    '.le-next-l .btn[aria-busy="true"]{opacity:.6}' +
    '.le-next-say{margin:0!important;font-size:14px}.le-next-say:empty{display:none}' +
    '.le-next-from{scroll-margin:96px 0 16px;margin:0 0 12px;padding:12px 16px;border-radius:12px;background:var(--surface-2,#f2f2f4);color:var(--ink);font-size:15px;line-height:1.4;overflow-wrap:anywhere}' +
    '@media (max-width:639px){.le-next-l{grid-template-columns:repeat(2,minmax(0,1fr))}.le-next-l .btn{justify-content:flex-start}}' +
    '@media (max-width:319px){.le-next-l{grid-template-columns:minmax(0,1fr)}}';
  function style() {
    if (doc.getElementById('le-next-css')) return;
    var s = doc.createElement('style'); s.id = 'le-next-css'; s.textContent = CSS; doc.head.appendChild(s);
  }

  function typeOf(f) { return String(f.type || (f.blob && f.blob.type) || '').toLowerCase(); }
  function kindOf(files) {
    if (!files.length || files.length > MAX) return '';
    if (files.every(function (f) { return /^image\/(jpeg|png|webp|avif)$/.test(typeOf(f)); })) return 'image';
    return files.length === 1 && typeOf(files[0]) === 'application/pdf' ? 'pdf' : '';
  }
  function slug() { return (/([^/]+)\/(?:index\.html)?$/.exec(location.pathname) || [])[1] || ''; }

  function stepsFor(files, without) {
    var kind = kindOf(files), here = slug(), size = files.reduce(function (n, f) { return n + (f.blob || f).size; }, 0);
    var l = (STEPS[kind] || []).filter(function (s) { return !(s.own && s.own.test(here)) && !(s.one && files.length > 1) && (without || []).indexOf(s.id) < 0; });
    /* A PDF that is already small has little to gain: signing and joining come first. */
    if (kind === 'pdf' && size <= BIG) l = l.filter(function (s) { return s.id !== 'small'; }).concat(l.filter(function (s) { return s.id === 'small'; }));
    return l.slice(0, 4);
  }

  /* ---------- The hand-off ---------- */
  function openDb() {
    return new Promise(function (res, rej) {
      if (!global.indexedDB) { rej(new Error('no IndexedDB')); return; }
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error || new Error('no IndexedDB')); };
      req.onsuccess = function () { res(req.result); };
    });
  }
  function put(files, studio) {
    var list = files.map(function (f) { return { blob: f.blob || f, name: f.name, type: typeOf(f) }; });
    var rec = { blob: list[0].blob, meta: { name: list[0].name, from: 'next', files: list }, at: Date.now() };
    var kv = LE.safe && LE.safe.kv;
    /* The shared store writes pictures as bytes where the browser refuses Blobs (Safari private windows). */
    return (kv ? kv.set('handoff', rec) : openDb().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(rec, 'handoff');
          tx.oncomplete = function () { db.close(); res(); };
          tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('not stored')); };
        } catch (e) { db.close(); rej(e); }
      });
    })).then(function () { if (studio) try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ } });
  }
  function cleanAddress() {
    try { localStorage.removeItem('le-handoff-at'); } catch (e) { /* storage blocked */ }
    try { var u = new URL(location.href); u.searchParams.delete('from'); u.searchParams.delete('step'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) { /* the address keeps its mark */ }
  }
  function fits(accept, type, name) {
    var a = String(accept || '').toLowerCase();
    if (!a) return true;
    type = type.toLowerCase(); name = name.toLowerCase();
    return a.split(',').some(function (p) {
      p = p.trim();
      return !!p && (p.charAt(0) === '.' ? name.slice(-p.length) === p : /\/\*$/.test(p) ? type.indexOf(p.slice(0, -1)) === 0 : type === p);
    });
  }
  function take(accept) {
    var lost = /[?&]step=lost(&|$)/.test(location.search);
    var none = function () { cleanAddress(); var l = []; l.lost = lost; return l; };
    if (lost) return Promise.resolve(none());
    return openDb().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var tx = db.transaction('kv', 'readwrite'), store = tx.objectStore('kv'), get = store.get('handoff'), v = null;
          get.onsuccess = function () { v = get.result; store.delete('handoff'); };
          tx.oncomplete = function () { db.close(); res(v); };
          tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('not read')); };
        } catch (e) { db.close(); rej(e); }
      });
    }).then(function (v) {
      if (LE.safe && LE.safe.unpack) v = LE.safe.unpack(v);   /* pictures written as bytes come back as Blobs */
      var raw = v && v.meta && Array.isArray(v.meta.files) ? v.meta.files : v && v.blob ? [{ blob: v.blob, name: v.meta && v.meta.name }] : [];
      var out = raw.filter(function (x) { return x && x.blob && fits(accept, String(x.type || x.blob.type || ''), String(x.name || '')); }).slice(0, 200).map(function (x) {
        return new File([x.blob], String(x.name || 'file').slice(0, 120), { type: x.type || x.blob.type || '' });
      });
      out.from = v && v.meta && v.meta.from;
      cleanAddress();
      return out;
    }).catch(none);
  }
  function line(list) {
    if (!list.lost && !(list.length && list.from === 'next')) return null;
    style();
    var p = doc.createElement('p');
    p.className = 'le-next-from'; p.setAttribute('role', 'status');
    p.textContent = list.lost ? 'This browser could not pass your file on. Choose the file you just saved: it is in your Downloads folder.'
      : list.length === 1 ? list[0].name + ' is ready from the last step.' : list.length + ' files are ready from the last step.';
    return p;
  }

  /* ---------- What a result shows ---------- */
  function row(files, opts) {
    files = [].slice.call(files || []).filter(function (f) { return f && (f.blob || f).size && f.name; });
    var steps = stepsFor(files, opts && opts.without);
    if (!steps.length) return null;
    style();
    var box = doc.createElement('div'), h = doc.createElement('p'), l = doc.createElement('div'), say = doc.createElement('p');
    box.className = 'le-next'; h.className = 'le-next-h'; l.className = 'le-next-l'; say.className = 'le-next-say';
    h.textContent = files.length > 1 ? 'Do more with these files' : 'Do more with this file';
    say.setAttribute('role', 'status');
    steps.forEach(function (s) {
      var b = doc.createElement('button'), t = doc.createElement('span');
      b.type = 'button'; b.className = 'btn'; b.setAttribute('data-next', s.id);
      b.innerHTML = s.ic; t.textContent = s.name; b.appendChild(t);
      b.addEventListener('click', function () {
        if (box.getAttribute('aria-busy') === 'true') return;
        box.setAttribute('aria-busy', 'true'); b.setAttribute('aria-busy', 'true');
        var url = root() + s.to, mark = function (q) { return url + (url.indexOf('?') < 0 ? '?' : '&') + q; };
        put(files, s.studio).then(function () {
          location.href = s.id === 'design' ? url : mark(s.studio ? 'from=convert' : 'from=hub');
        }, function () {
          /* The file did not travel (a browser that keeps nothing). It is in Downloads: say so here for a studio, and on
             the next page for a tool. */
          if (!s.studio) { location.href = mark('from=hub&step=lost'); return; }
          say.textContent = 'This browser could not pass your file on. Opening the studio: choose the file you just saved there.';
          setTimeout(function () { location.href = url; }, 1800);
        });
      });
      l.appendChild(b);
    });
    /* Back from the next page: the browser may show this one as it was left. */
    global.addEventListener('pageshow', function (e) { if (e.persisted) { box.removeAttribute('aria-busy'); [].forEach.call(l.children, function (b) { b.removeAttribute('aria-busy'); }); } });
    box.appendChild(h); box.appendChild(l); box.appendChild(say);
    return box;
  }
  function share(f) {
    var file = f, ok = false;
    try { if (!(f instanceof File)) file = new File([f.blob], f.name, { type: typeOf(f) }); ok = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { ok = false; }
    if (!ok) return null;
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.setAttribute('data-next', 'share'); b.textContent = 'Share';
    b.addEventListener('click', function () {
      b.disabled = true;
      navigator.share({ files: [file] }).catch(function (e) { if (e && e.name !== 'AbortError' && global.IT && IT.say) IT.say('Sharing did not work here. Download the file and share it from your Downloads folder.'); }).then(function () { b.disabled = false; });
    });
    return b;
  }

  LE.toolNext = { row: row, share: share, take: take, line: line, steps: function (files, without) { return stepsFor(files, without).map(function (s) { return s.id; }); } };
})(window);
