/* JustEdit: shared parts for the working tools on feature pages (site.json "tool", scripts/build-pages.js toolHTML).
   window.LETW:
     h(html), esc(s), bytes(n), say(el, msg)
     drop(o) -> { el, reset() }     a drop zone: o { title, sub, button, accept, multiple, onFiles(files), samples: [{ src, thumb?, alt }] }
     load(src) -> Promise           a script once (relative to the site root, from the section's data-root)
     handOff(blob, meta) -> Promise the studios' hand-off record (IndexedDB "localeditor" / "kv" / "handoff"), then le-handoff-at
     next(host, file, without)       Share (first in the host's .tw-actions, where the device can) and "Do more with this file"
                                     (le-tool-next.js) under a finished result; file { blob, name }
     open(url)                       go to a studio page (url relative to the site root)
     save(blob, name)                download a file
     busy(name, isBusy)              tell the site's updater (le-pwa.js) this page holds work, so a new version never reloads it mid-edit
   Nothing is uploaded: files are read in this tab and handed to the studio through this browser's own storage. */
(function () {
  'use strict';
  var ROOT = (function () { var s = document.querySelector('[data-tw]'); return (s && s.getAttribute('data-root')) || '../'; })();
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function bytes(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function say(el, msg) { if (!el) return; el.textContent = msg; }
  var loaded = {};
  function load(src) { return loadUrl(new URL(ROOT + src, location.href).href, src); }
  function loadUrl(url, src) {
    if (loaded[url]) return loaded[url];
    loaded[url] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = url; s.async = false;
      s.onload = function () { res(); }; s.onerror = function () { delete loaded[url]; rej(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[url];
  }
  var LE = window.LE = window.LE || {};
  /* The engines ask LE.lazy for their parts with paths relative to the page (as a script tag would read them). */
  if (typeof LE.lazy !== 'function') LE.lazy = function (src) { return loadUrl(new URL(String(src), location.href).href, src); };
  var UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function drop(o) {
    var el = h('<div class="tw-drop" role="button" tabindex="0"><span class="tw-drop-ic">' + UP + '</span><p class="tw-drop-h"></p><p class="tw-drop-s"></p><span class="btn btn-gold"></span>' +
      '<input type="file" hidden></div>');
    el.querySelector('.tw-drop-h').textContent = o.title;
    el.querySelector('.tw-drop-s').textContent = o.sub || '';
    el.querySelector('.btn').textContent = o.button || 'Choose a file';
    el.setAttribute('aria-label', o.title + '. ' + (o.button || 'Choose a file'));
    var inp = el.querySelector('input');
    if (o.accept) inp.accept = o.accept;
    inp.multiple = !!o.multiple;
    var from = null, came = 0;
    function take(list) { if (from && came++) { from.remove(); from = null; } var fs = [].slice.call(list || []).filter(Boolean); if (fs.length) o.onFiles(o.multiple ? fs : [fs[0]]); }
    el.addEventListener('click', function (e) { if (e.target.closest('.tw-samples')) return; inp.value = ''; inp.click(); });
    el.addEventListener('keydown', function (e) { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); inp.value = ''; inp.click(); } });
    inp.addEventListener('change', function () { take(inp.files); });
    ['dragenter', 'dragover'].forEach(function (t) { el.addEventListener(t, function (e) { e.preventDefault(); el.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { el.addEventListener(t, function (e) { e.preventDefault(); if (t === 'drop' || e.target === el) el.classList.remove('is-over'); }); });
    el.addEventListener('drop', function (e) { take(e.dataTransfer && e.dataTransfer.files); });
    if (o.samples && o.samples.length) {
      var row = h('<div class="tw-samples"><span>Or try a sample:</span></div>');
      var note = h('<p class="tw-sample-note" role="status" aria-live="polite"></p>');
      o.samples.forEach(function (s) {
        var b = h('<button type="button" class="tw-sample"><img alt="" loading="lazy" decoding="async"></button>');
        b.querySelector('img').src = ROOT + (s.thumb || s.src);
        b.setAttribute('aria-label', 'Try the sample: ' + s.alt);
        b.onclick = function (e) {
          e.stopPropagation();
          if (row.getAttribute('aria-busy') === 'true') return;
          row.setAttribute('aria-busy', 'true'); b.classList.add('is-loading');
          note.textContent = 'Opening the sample photo…';
          var done = function () { row.removeAttribute('aria-busy'); b.classList.remove('is-loading'); note.textContent = ''; };
          fetch(ROOT + s.src).then(function (r) { if (!r.ok) throw new Error('sample'); return r.blob(); }).then(function (bl) { done(); o.onFiles([new File([bl], s.src.split('/').pop(), { type: bl.type || 'image/jpeg' })]); },
            function () { done(); note.textContent = 'The sample did not open. Check your connection, or choose a photo of your own.'; });
        };
        row.appendChild(b);
      });
      el.appendChild(row);
      el.appendChild(note);
    }
    /* Paste a picture anywhere on the page. */
    if (o.paste) document.addEventListener('paste', function (e) {
      if (!el.isConnected || el.hidden || /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
      var it = [].slice.call((e.clipboardData && e.clipboardData.files) || []);
      if (it.length) { e.preventDefault(); take(it); }
    });
    /* A file handed over by a hub or another tool's last step (?from=hub), opened once. */
    if (/[?&]from=hub(&|$)/.test(location.search) && !handed) {
      handed = true;
      load('assets/js/le-tool-next.js').then(function () { return LE.toolNext.take(o.accept || ''); }).then(function (list) {
        var said = LE.toolNext.line(list);
        if (said) el.parentNode.insertBefore(said, el);
        if (list.length) { from = said; take(list); }
        if (said) said.scrollIntoView({ block: 'nearest' });
      }).catch(function () { /* the drop zone is still there */ });
    }
    return { el: el, input: inp, pick: function () { inp.value = ''; inp.click(); } };
  }
  var handed = false;
  function next(host, file, without) {
    return load('assets/js/le-tool-next.js').then(function () {
      if (!host.isConnected) return;
      var sh = LE.toolNext.share(file), acts = host.querySelector('.tw-actions'), row = LE.toolNext.row([file], { without: without });
      if (sh && acts) acts.insertBefore(sh, acts.firstChild);
      if (row) host.appendChild(row);
    }).catch(function () { /* the download is there; only the shortcuts are missing */ });
  }
  /* key: another record than the studio's own ("handoff-batch" is read by Batch edit) */
  function handOff(blob, meta, key) {
    var kv = window.LE && window.LE.safe && window.LE.safe.kv;
    var mark = function () { if (key) return; try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ } };
    if (kv) return kv.set(key || 'handoff', { blob: blob, meta: meta || {}, at: Date.now() }).then(mark);
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no IndexedDB')); return; }
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error || new Error('no IndexedDB')); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ blob: blob, meta: meta || {}, at: Date.now() }, key || 'handoff');
          tx.oncomplete = function () { db.close(); mark(); res(); };
          tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('not stored')); };
        } catch (e) { db.close(); rej(e); }
      };
    });
  }
  function open(url) { location.href = ROOT + url; }
  function save(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function busy(name, isBusy) {
    var reg = function (P) { if (P && P.registerEditor) P.registerEditor({ name: name, isBusy: isBusy }); };
    window.LEPwa ? reg(window.LEPwa) : window.addEventListener('le-pwa-ready', function () { reg(window.LEPwa); }, { once: true });
  }
  function baseName(n) { return String(n || 'file').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'file'; }
  /* A page button marked data-tw-pick (the hero's and the phone's bottom action, scripts/build-pages.js) opens the file chooser
     of the tool's drop zone straight away, so the first tap on the page is already the job. With work in the tool (no drop
     zone on screen) or without this script it is a plain link to the tool. A chosen file brings the tool into view. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('a[data-tw-pick]');
    if (!b || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var tool = document.getElementById('tool'), zone = tool && tool.querySelector('.tw-drop'), inp = zone && zone.querySelector('input[type=file]');
    if (!inp || !zone.getClientRects().length) return;
    e.preventDefault();
    inp.addEventListener('change', function () {
      if (!inp.files || !inp.files.length) return;
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      try { tool.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' }); } catch (x) { tool.scrollIntoView(); }
    }, { once: true });
    inp.value = ''; inp.click();
  });
  window.LETW = { root: ROOT, h: h, esc: esc, bytes: bytes, say: say, drop: drop, load: load, handOff: handOff, next: next, open: open, save: save, busy: busy, baseName: baseName };
})();
