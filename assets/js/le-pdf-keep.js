/* PDFs kept on this device (LE.pdfKeep): the PDF Studio's "Recent PDFs", and what the storage manager shows of them.
   Each open PDF is a session of its own, so opening another file never touches the one before.

   In the "localeditor" / "kv" store:
     pdfstudio-recent-<id>   the row of the list: { id, at, name, pages, bytes, edited, locked, docs: [file keys], rev }
     pdfstudio-s-<id>        the work itself: pages, marks, form values, pictures, tools
     pdfstudio-doc-<key>     a file: { name, bytes: File | Blob (or bytes, from older versions), locked }
     pdfstudio-session       the one session versions before December 2026 kept; list() turns it into a row
   edited: true while there is work that was never downloaded. Such a session is only removed when the person says so.
   Files of protected PDFs are always the protected ones (le-pdf-studio.js); no password is ever passed to this file.

     list()                       the rows, newest first
     read(id)                     { row, body } or null
     file(key)                    a file record or null
     putFile(key, record)         stores a file (before the save() that names it)
     save(id, rev, row, body)     -> { id, rev } | { missing: [keys] } (put those files again, then save again)
     remove(ids)                  rows, work and every file no other row uses, in one step
     room(rows, id, bytes)        what has to go so that this one fits: { drop: [rows], ask: row | null } */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pdfKeep) return;
  var ROW = 'pdfstudio-recent-', BODY = 'pdfstudio-s-', DOC = 'pdfstudio-doc-', OLD = 'pdfstudio-session', MAX = 5, MB = 1048576;
  var opened = null;
  function db() {
    if (!opened) {
      opened = LE.safe.open('localeditor', 1, function (d) { if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); });
      opened.then(function (d) { d.onversionchange = function () { try { d.close(); } catch (e) {} opened = null; }; d.onclose = function () { opened = null; }; }, function () { opened = null; });
    }
    return opened;
  }
  function range(p) { return IDBKeyRange.bound(p, p + '\uffff'); }
  /* One pass over the store. fn(store, done): done(value) is the answer, given when everything it queued is written. */
  function pass(mode, fn) {
    return db().then(function (d) {
      var out;
      return LE.safe.tx(d, 'kv', mode, function (t) { fn(t.objectStore('kv'), function (v) { out = v; }); }).then(function () { return out; });
    });
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* Is there work in it, from its contents alone (a session from an older version does not say)? */
  function hasWork(b) {
    var t = b.docTools || {}, seen = {};
    if ((b.docs || []).length > 1 || Object.keys(b.formValues || {}).some(function (k) { return Object.keys(b.formValues[k] || {}).length; })) return true;
    if (t.pageNumbers || t.watermark || t.headerFooter || t.bates || t.metadata || t.flatten || (t.compress && t.compress !== 'none')) return true;
    return (b.pages || []).some(function (r, i) {
      var twice = seen[r.pageIndex];
      seen[r.pageIndex] = 1;
      return r.blank || r.rotation || r.pfb || twice || r.pageIndex !== i || (r.scene && r.scene.layers && r.scene.layers.length);
    });
  }
  /* The session an older version left (or an old tab still open wrote since) becomes a row of its own. Its files stay where they are. */
  function adopt() {
    return pass('readwrite', function (s) {
      s.get(OLD).onsuccess = function (e) {
        var b = e.target.result;
        if (!b) return;
        if (!b.pages || !b.pages.length) { s.delete(OLD); return; }
        s.getAll(range(ROW)).onsuccess = function (ev) {
          var docs = (b.docs || []).slice(), same = ev.target.result.filter(function (r) { return r.was && r.docs.slice().sort().join() === docs.slice().sort().join(); })[0];
          var id = same ? same.id : newId(), size = 0, left = docs.length;
          var write = function () {
            s.put(b, BODY + id);
            s.put({ id: id, at: b.at || Date.now(), name: b.name || 'document.pdf', pages: b.pages.length, bytes: size, edited: hasWork(b), locked: false, docs: docs, rev: (same ? same.rev : 0) + 1, was: 'one' }, ROW + id);
            s.delete(OLD);
          };
          if (!left) { write(); return; }
          docs.forEach(function (k) { s.get(DOC + k).onsuccess = function (x) { var f = x.target.result; size += (f && f.bytes && (f.bytes.size || f.bytes.byteLength || (f.bytes.buf && f.bytes.buf.byteLength))) || 0; if (!--left) write(); }; });
        };
      };
    });
  }
  /* Files left by a tab that was closed between storing a file and naming it. A day old at least (the key holds when it was
     opened), so a file another tab is storing now is never taken. */
  function sweep(s, rows) {
    var used = {};
    rows.forEach(function (r) { r.docs.forEach(function (k) { used[DOC + k] = 1; }); });
    s.getAllKeys(range(DOC)).onsuccess = function (e) {
      e.target.result.forEach(function (k) {
        var m = /-doc-doc-([0-9a-z]+)-/.exec(k);
        if (!used[k] && m && Date.now() - parseInt(m[1], 36) > 864e5) s.delete(k);
      });
    };
  }
  function list() {
    return adopt().then(function () {
      return pass('readwrite', function (s, done) { s.getAll(range(ROW)).onsuccess = function (e) { done(e.target.result); sweep(s, e.target.result); }; });
    }).then(function (rows) { return rows.sort(function (a, b) { return b.at - a.at; }); });
  }
  function read(id) {
    return pass('readonly', function (s, done) {
      s.get(ROW + id).onsuccess = function (e) { var row = e.target.result; if (row) s.get(BODY + id).onsuccess = function (ev) { if (ev.target.result) done({ row: row, body: ev.target.result }); }; };
    });
  }
  function save(id, rev, row, body) {
    return pass('readwrite', function (s, done) {
      var missing = [], left = row.docs.length;
      row.docs.forEach(function (k) { s.count(DOC + k).onsuccess = function (e) { if (!e.target.result) missing.push(k); if (!--left) go(); }; });
      if (!left) go();
      function go() {
        if (missing.length) { done({ missing: missing }); return; }
        s.getAll(range(ROW)).onsuccess = function (e) {
          var rows = e.target.result, mine = rows.filter(function (r) { return r.id === id; })[0];
          /* Another tab wrote this session since: this copy becomes its own row, so neither replaces the other. */
          if (mine && mine.rev !== rev) { id = newId(); mine = null; }
          row.id = id;
          row.rev = (mine ? mine.rev : 0) + 1;
          s.put(body, BODY + id);
          s.put(row, ROW + id);
          if (mine) drop(s, rows.filter(function (r) { return r.id !== id; }).concat([row]), mine.docs);
          done({ id: id, rev: row.rev });
        };
      }
    });
  }
  /* Files of `docs` that no row in `rows` names go. */
  function drop(s, rows, docs) {
    docs.forEach(function (k) { if (!rows.some(function (r) { return r.docs.indexOf(k) >= 0; })) s.delete(DOC + k); });
  }
  function remove(ids) {
    return pass('readwrite', function (s) {
      s.getAll(range(ROW)).onsuccess = function (e) {
        var rows = e.target.result, gone = rows.filter(function (r) { return ids.indexOf(r.id) >= 0; }), stay = rows.filter(function (r) { return ids.indexOf(r.id) < 0; });
        gone.forEach(function (r) { s.delete(ROW + r.id); s.delete(BODY + r.id); drop(s, stay, r.docs); });
      };
    });
  }

  /* How much all kept PDFs may hold: by the device, and never more than a quarter of what this browser gives the site. */
  function limit() {
    var gb = global.navigator && navigator.deviceMemory || 4, most = (gb <= 2 ? 150 : gb <= 4 ? 300 : 800) * MB;
    var est = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null);
    return est.then(function (e) { return e && e.quota ? Math.min(most, e.quota / 4) : most; });
  }
  /* The oldest downloaded ones go first, by count and by size. Work that was never downloaded does not go by count at all, and by
     size only after the person has said yes (ask). */
  function room(rows, id, bytes, max) {
    var others = rows.filter(function (r) { return r.id !== id; }).sort(function (a, b) { return a.at - b.at; });
    var total = others.reduce(function (n, r) { return n + r.bytes; }, bytes), out = { drop: [], ask: null }, n = others.length + 1;
    others.forEach(function (r) { if (!r.edited && (n > MAX || total > max)) { out.drop.push(r); n--; total -= r.bytes; } });
    if (total > max) out.ask = others.filter(function (r) { return r.edited; })[0] || null;
    return out;
  }

  LE.pdfKeep = {
    MAX: MAX, DOC: DOC, list: list, read: read, save: save, remove: remove, room: room, limit: limit, newId: newId, hasWork: hasWork,
    file: function (key) { return LE.safe.kv.get(DOC + key).then(function (v) { return v || null; }); },
    putFile: function (key, rec) { return LE.safe.kv.set(DOC + key, rec); }
  };
})(window);
