/* JustEdit: back up everything, and restore a backup (docs/LOADING.md). Loaded on first use by le-pwa-more.js: the Storage
   sheet, Your designs, "Open a backup" in the Design Studio, LEPwa.saveBackup() and LEPwa.restore(file).

   A backup is one zip:
     designs/<name>.jepack        one design pack each (LE.project.exportFile)
     recipes/<id>.jerecipe        saved recipes
     settings/brand-kit.json      colours, fonts, styles, logo ids      (backup({ brand: true }))
     settings/logos/<sha256>.png  the logos
     settings/details.json        business details, clients, invoices, saved form details, signatures (backup({ details: true }))
   Backups made before December 2026 hold only designs/ and recipes/ and restore the same way.

   The zip is never read whole: its list comes from the end of the file, then one design at a time is cut out of it and goes
   through the same gate as any design pack (LE.project.readFile). Nothing on the device is overwritten: the same design is
   skipped, a design that differs is added beside it as "Name (restored)". API keys are never written to a backup. */
(function () {
  'use strict';
  var C = window.LEPwa && window.LEPwa._core, M = C && window.LEPwa._more, ui = M && M.ui;
  if (!ui || (window.LE && LE.restore && LE.restore.read)) return;
  var esc = C.esc, plural = C.plural, toast = C.toast;
  var MB = 1048576, ENTRY_LIMIT = 600 * MB, MAX_ENTRIES = 20000;

  /* What "my business details" means: these keys and no others, so a key for a photo library can never slip in. */
  var DETAIL_KEYS = ['le-business-profiles', 'le-business-profile', 'le-business-recent', 'le-docs-v1', 'le-pdf-details', 'le-pdf-details-maps', 'le-pdf-workflows', 'le-mini-profile'];
  var RECIPE_LISTS = [{ key: 'le-user-recipes', max: 60 }, { key: 'le-user-recipes-2', max: 40 }];

  /* The text in the active language (docs/I18N.md), where there is one. */
  function tt(k, en) { return window.IT && IT.tt ? IT.tt(k, en) : en; }
  function fail(message, code) { var e = new Error(message); e.code = code || ''; return e; }
  function buffer(blob) { return blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer(); }
  function part(file, a, b) { return buffer(file.slice(a, b)).then(function (x) { return new Uint8Array(x); }); }
  function text(u8) { return new TextDecoder().decode(u8); }
  function view(u8) { return new DataView(u8.buffer, u8.byteOffset, u8.byteLength); }

  /* ---------- The zip's list, without reading the zip ---------- */
  /* → { entries: [{ name, local, raw, cut }], cut }. cut: the end of the file is missing (a copy that was broken off), so the
     list is rebuilt from the front and everything before the break can still be restored. */
  async function directory(file) {
    var tailAt = Math.max(0, file.size - 65557), tail = await part(file, tailAt, file.size), tv = view(tail), end = -1;
    /* The design packs inside are zips too, each with an end record of its own: ours is the one whose list ends where it starts. */
    for (var i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tv.getUint32(i, true) === 0x06054b50 && tv.getUint32(i + 12, true) + tv.getUint32(i + 16, true) === tailAt + i) { end = i; break; }
    if (end < 0) return fromFront(file);
    var count = tv.getUint16(end + 10, true), size = tv.getUint32(end + 12, true), at = tv.getUint32(end + 16, true);
    if (count > MAX_ENTRIES || size > 32 * MB || tv.getUint16(end + 8, true) !== count) throw fail('This backup is damaged, so it was not opened.');
    var dir = await part(file, at, at + size), dv = view(dir), off = 0, out = [];
    for (var n = 0; n < count; n++) {
      if (off + 46 > dir.length || dv.getUint32(off, true) !== 0x02014b50) throw fail('This backup is damaged, so it was not opened.');
      var nameEnd = off + 46 + dv.getUint16(off + 28, true), next = nameEnd + dv.getUint16(off + 30, true) + dv.getUint16(off + 32, true);
      if (next > dir.length) throw fail('This backup is damaged, so it was not opened.');
      out.push({ name: text(dir.subarray(off + 46, nameEnd)), method: dv.getUint16(off + 10, true), packed: dv.getUint32(off + 20, true), size: dv.getUint32(off + 24, true), local: dv.getUint32(off + 42, true), raw: dir.slice(off, next) });
      off = next;
    }
    return { entries: out, cut: false };
  }
  async function fromFront(file) {
    var at = 0, out = [];
    while (at + 30 < file.size && out.length < MAX_ENTRIES) {
      var h = await part(file, at, at + 30), v = view(h);
      if (v.getUint32(0, true) !== 0x04034b50) break;
      var flags = v.getUint16(6, true), packed = v.getUint32(18, true), nameEnd = at + 30 + v.getUint16(26, true), start = nameEnd + v.getUint16(28, true);
      if ((flags & 8) || v.getUint16(8, true) !== 0) break;   /* sizes after the data, or packed again: nothing to go by */
      out.push({ name: text(await part(file, at + 30, nameEnd)), method: 0, packed: packed, size: packed, local: at, raw: null, cut: start + packed > file.size });
      at = start + packed;
    }
    if (!out.length) throw fail('This file is not a JustEdit backup.', 'not-zip');
    return { entries: out, cut: true };
  }
  /* One file of the zip. Ours are stored, so this is a slice of the backup and nothing is copied; a backup that was zipped
     again by hand is unpacked by the ordinary reader (LE.files.unzip), one entry at a time, with all its limits. */
  async function entryBlob(file, e) {
    var damaged = function () { return fail('It is damaged.', 'damaged'); };
    if (e.cut || e.packed > ENTRY_LIMIT || e.size > ENTRY_LIMIT) throw damaged();
    var h = await part(file, e.local, e.local + 30);
    if (h.length < 30 || view(h).getUint32(0, true) !== 0x04034b50) throw damaged();
    var start = e.local + 30 + view(h).getUint16(26, true) + view(h).getUint16(28, true);
    if (start + e.packed > file.size) throw damaged();
    if (e.method === 0) return file.slice(start, start + e.packed);
    var raw = e.raw.slice(), endRec = new Uint8Array(22), ev = view(endRec), lead = start - e.local + e.packed;
    view(raw).setUint32(42, 0, true);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, raw.length, true); ev.setUint32(16, lead, true);
    var got = await LE.files.unzip(await buffer(new Blob([file.slice(e.local, e.local + lead), raw, endRec])), { what: 'backup', limits: { entryBytes: ENTRY_LIMIT, zipBytes: ENTRY_LIMIT } });
    return new Blob([got[e.name]]);
  }
  function readJson(file, e, bytes) {
    return entryBlob(file, e).then(function (b) {
      if (b.size > bytes) throw fail('It is too large.');
      return buffer(b);
    }).then(function (b) {
      var r = LE.files.parseJson(text(new Uint8Array(b)), { bytes: bytes, depth: 40 });
      if (!r.ok || !r.data || typeof r.data !== 'object') throw fail('It is damaged.', 'damaged');
      return r.data;
    });
  }

  /* What a file holds. → { file, designs, recipes, brand, logos, details, lost, cut, pack }. pack: it is one design pack. */
  async function read(file) {
    await C.needProject(); await LE.project.gate();
    if (!file || !file.size) throw fail('This file is empty.');
    var dir = await directory(file);
    var out = { file: file, designs: [], recipes: [], brand: null, logos: {}, details: null, lost: 0, cut: dir.cut, pack: false };
    dir.entries.forEach(function (e) {
      if (/(?:^|\/)(?:__MACOSX\/|\._)|\/$/.test(e.name)) return;
      var base = e.name.split('/').pop(), kind = LE.files.kindOfName(base), m;
      if (e.name === 'project.json') out.pack = true;
      else if (kind && kind.kind === 'pack') out.designs.push(e);
      else if (kind && kind.kind === 'recipe') out.recipes.push(e);
      else if (/(?:^|\/)settings\/brand-kit\.json$/.test(e.name)) out.brand = e;
      else if (/(?:^|\/)settings\/details\.json$/.test(e.name)) out.details = e;
      else if ((m = /(?:^|\/)settings\/logos\/([a-f0-9]{64})\.[a-z]{2,5}$/.exec(e.name))) out.logos[m[1]] = e;
      else if (/-could-not-export\.txt$/.test(base)) out.lost++;
    });
    if (out.pack) { out.designs = [{ name: file.name || 'design.jepack', whole: true }]; out.recipes = []; out.brand = out.details = null; }
    return out;
  }

  /* ---------- Putting things back ---------- */
  /* The device kept it: asked of the database itself, because a photo that did not fit is held in memory only. */
  function kept(store, ids) {
    var missing = 0;
    return ui.tx(store, 'readonly', function (s) {
      ids.forEach(function (id) { s.count(id).onsuccess = function (e) { if (!e.target.result) missing++; }; });
    }).then(function () { if (missing) throw fail('This device has no room left.', 'full'); });
  }
  function isFull(err) { return !!err && (err.code === 'full' || err.quota || window.LEPwa.isQuotaError(err)); }

  /* Two designs are the same when everything a person made is the same: dates, the page that was open, the name and what the
     browser measured about a photo do not count. */
  var IGNORE = { id: 1, name: 1, createdAt: 1, updatedAt: 1, activePage: 1, assets: 1 };
  function sorted(v) {
    if (Array.isArray(v)) return v.map(sorted);
    if (!v || typeof v !== 'object') return v;
    var o = {};
    Object.keys(v).sort().forEach(function (k) { o[k] = sorted(v[k]); });
    return o;
  }
  function print(doc) {
    var o = {};
    Object.keys(doc).forEach(function (k) { if (!IGNORE[k]) o[k] = doc[k]; });
    var s = Object.assign({}, doc.meta && doc.meta.studio), g = s.guides;
    if (g && !(g.x || []).length && !(g.y || []).length) delete s.guides;
    o.meta = s;
    o.photos = Object.keys(doc.assets || {}).sort();
    return JSON.stringify(sorted(o));
  }
  function printStored(doc) {
    var r = LE.project.validate(JSON.parse(JSON.stringify(doc)));
    return print(r.ok ? r.project : doc);
  }
  /* → 'added' | 'copy' (another version of it is here) | 'same' (it is here already). */
  async function putDesign(blob) {
    var P = LE.project, res = await P.readFile(blob), doc = res.project, i, id, a;
    var ids = Object.keys(res.blobs), data = Object.keys(res.data || {});
    for (i = 0; i < ids.length; i++) {
      id = ids[i]; a = doc.assets[id];
      await P.putAsset({ blob: res.blobs[id], name: a.name, type: a.type, width: a.width, height: a.height, source: a.source });
      delete res.blobs[id];
    }
    for (i = 0; i < data.length; i++) await P.putAsset({ blob: res.data[data[i]], name: doc.data[data[i]].name, type: doc.data[data[i]].type });
    await kept('assets', ids.concat(data));
    var mine = print(doc), first = doc.id, n = 0, old;
    /* The id of a restored copy comes from what is in it, so restoring the same backup again finds that copy. */
    while ((old = await ui.tx('projects', 'readonly', function (s) { return s.get(doc.id); }))) {
      if (printStored(old.doc) === mine) return 'same';
      doc.id = 'd' + (await P.hash(new TextEncoder().encode(first + '|' + (++n) + '|' + mine))).slice(0, 24);
    }
    if (n) doc.name = doc.name.slice(0, 140) + ' (restored)';
    await P.save(doc, { thumb: res.thumb, revive: true });
    await kept('projects', [doc.id]);
    return n ? 'copy' : 'added';
  }
  function list(key) { var l = C.lsGet(key, []); return Array.isArray(l) ? l : []; }
  function keep(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { throw fail('This device has no room left.', 'full'); }
  }
  function recipeId(r) { return r && r.metadata && typeof r.metadata.id === 'string' ? r.metadata.id : ''; }
  function putRecipe(r) {
    if (!LE.files.is(r, 'recipe') || !recipeId(r)) throw fail('It is not a recipe.');
    var to = RECIPE_LISTS[/^2(\.|$)/.test(String(r.version)) ? 1 : 0], have = list(to.key), id = recipeId(r), n = 1;
    var body = function (x) { var y = JSON.parse(JSON.stringify(x)); delete y.format; if (y.metadata) { delete y.metadata.id; delete y.metadata.name; } return JSON.stringify(sorted(y)); };
    var mine = body(r), at = function (x) { return have.filter(function (h) { return recipeId(h) === x; })[0]; }, old;
    while ((old = at(r.metadata.id))) {
      if (body(old) === mine) return 'same';
      r.metadata.id = id.slice(0, 40) + '-restored' + (n > 1 ? '-' + n : ''); n++;
    }
    if (have.length >= to.max) throw fail('The list of saved recipes is full.');
    if (n > 1) r.metadata.name = String(r.metadata.name || 'Recipe').slice(0, 60) + ' (restored)';
    keep(to.key, have.concat([r]));
    return n > 1 ? 'copy' : 'added';
  }
  async function putBrand(plan) {
    var kit = await readJson(plan.file, plan.brand, 2 * MB), ids = (Array.isArray(kit.logos) ? kit.logos : []).filter(function (id) { return has(plan.logos, id); });
    for (var i = 0; i < ids.length; i++) {
      var b = await entryBlob(plan.file, plan.logos[ids[i]]), u8 = new Uint8Array(await buffer(b)), pic = LE.files.checkImage(u8);
      if (!pic.ok || (await LE.project.hash(u8.buffer)) !== ids[i]) throw fail('A logo is damaged.', 'damaged');
      await LE.project.putAsset({ blob: new Blob([u8], { type: pic.type }), name: 'Logo', type: pic.type, width: pic.width, height: pic.height });
    }
    await kept('assets', ids);
    kit.logos = ids;
    await LE.project.saveBrandKit(kit);
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  async function putDetails(plan) {
    var d = await readJson(plan.file, plan.details, 60 * MB), v = d.values && typeof d.values === 'object' ? d.values : {};
    var rows = (Array.isArray(d.signatures) ? d.signatures : []).slice(0, 200).filter(function (s) {
      return s && typeof s.id === 'string' && s.id.length < 80 && typeof s.png === 'string' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(s.png);
    }).map(function (s) { return { id: s.id, name: LE.files.name(s.name || 'Signature', 80), kind: String(s.kind || 'draw').slice(0, 10), png: s.png, points: Array.isArray(s.points) ? s.points : null, createdAt: Number(s.createdAt) || Date.now() }; });
    var before = {}, keys = DETAIL_KEYS.filter(function (k) { return has(v, k) && v[k] && typeof v[k] === 'object'; });
    if (rows.length) await signatures(rows);
    keys.forEach(function (k) { before[k] = localStorage.getItem(k); });
    var write = function () { keys.forEach(function (k) { keep(k, v[k]); }); };
    try { write(); } catch (err) {
      keys.forEach(function (k) { try { if (before[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, before[k]); } catch (e) {} });
      throw err;
    }
    /* A page that is open holds the old details and may write them once more as it closes: these go in last. */
    window.addEventListener('pagehide', function () { try { write(); } catch (e) {} });
  }
  /* The signature store (le-pdf.js). No rows: read them all. Rows: add the ones that are not here. */
  function signatures(rows) {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { resolve([]); return; }
      var req, made = false, no = function () { reject(fail('Your saved signatures could not be opened.')); };
      try { req = indexedDB.open('le-signatures', rows ? 1 : undefined); } catch (e) { if (rows) no(); else resolve([]); return; }
      req.onupgradeneeded = function () { made = true; if (rows) req.result.createObjectStore('signatures', { keyPath: 'id' }); };
      req.onerror = req.onblocked = function () { if (rows) no(); else resolve([]); };
      req.onsuccess = function () {
        var d = req.result, out = [];
        if (!d.objectStoreNames.contains('signatures')) { d.close(); if (made) try { indexedDB.deleteDatabase('le-signatures'); } catch (e) {} resolve([]); return; }
        var t = d.transaction('signatures', rows ? 'readwrite' : 'readonly'), s = t.objectStore('signatures');
        if (rows) rows.forEach(function (r) { s.count(r.id).onsuccess = function (e) { if (!e.target.result) s.put(r); }; });
        else s.getAll().onsuccess = function (e) { out = e.target.result || []; };
        t.oncomplete = function () { d.close(); resolve(out); };
        t.onabort = t.onerror = function () { d.close(); if (rows) reject(fail('This device has no room left.', 'full')); else resolve([]); };
      };
    });
  }

  function hasDetails() { return DETAIL_KEYS.some(function (k) { try { return !!localStorage.getItem(k); } catch (e) { return false; } }); }
  function hasBrand(k) { return !!k && !!(k.colors.length || k.fonts.length || k.logos.length || k.styles.colors.length || k.styles.text.length); }

  /* ---------- The extra files of a backup ---------- */
  async function extras(opts) {
    var enc = new TextEncoder(), files = [], json = function (name, v) { files.push({ name: name, data: enc.encode(JSON.stringify(v)) }); };
    if (opts.brand) {
      var kit = await LE.project.brandKit();
      if (hasBrand(kit)) {
        for (var i = 0; i < kit.logos.length; i++) {
          var b = await LE.project.getAsset(kit.logos[i]).catch(function () { return null; }), u8 = b && new Uint8Array(await buffer(b)), pic = u8 && LE.files.imageInfo(u8);
          if (pic) files.push({ name: 'settings/logos/' + kit.logos[i] + '.' + pic.type.replace('image/', '').replace('jpeg', 'jpg'), data: u8 });
        }
        json('settings/brand-kit.json', kit);
      }
    }
    if (opts.details) {
      var values = {};
      DETAIL_KEYS.forEach(function (k) { var v = C.lsGet(k, null); if (v && typeof v === 'object') values[k] = v; });
      json('settings/details.json', { format: 'justedit-backup-details', version: 1, values: values, signatures: await signatures() });
    }
    return files;
  }

  /* ---------- Back up everything: one question, and only when there are details to ask about ---------- */
  async function saveBackup() {
    var details = false, sig = await signatures();
    if (hasDetails() || sig.length) {
      details = await new Promise(function (resolve) {
        var d = ui.sheet('lp-backup', 'Back up everything'), answer = null;
        d.firstChild.innerHTML = ui.headHTML('Back up everything', 'One file with every design, your saved recipes and your brand kit.') +
          '<div class="lp-apps">' + tick('details', false, 'Include my business details', 'Business details, clients, invoices, saved form details and signatures. Keep the file private if you tick this.') + '</div>' +
          '<div class="lp-actions"><button type="button" class="lp-btn" data-lp-close>Cancel</button><button type="button" class="lp-btn lp-primary" data-go>Save backup</button></div>';
        ui.bindClose(d);
        d.querySelector('[data-go]').onclick = function () { answer = d.querySelector('input').checked; d.close(); };
        d.addEventListener('close', function () { resolve(answer); });
        ui.showModal(d);
      });
      if (details === null) return null;
    }
    toast(tt('backup.packing', 'Packing every design…'));
    var x;
    try { x = await M.backup({ brand: true, details: details }); } catch (err) { console.warn(err); toast(tt('backup.failed', 'The backup could not be made.')); return null; }
    if (!x.designs && !x.recipes && !x.extras && !x.failed.length) { toast(tt('backup.none', 'Nothing to back up yet.')); return x; }
    C.download(x.blob, 'justedit-backup-' + new Date().toISOString().slice(0, 10) + '.zip');
    var said = 'Backed up ' + plural(x.designs, 'design') + (x.recipes ? ' and ' + plural(x.recipes, 'recipe') : '') + '.';
    if (x.failed.length) said += ' Not in the backup: ' + names(x.failed) + '.';
    else if (x.partial.length) said += ' A photo is missing from ' + names(x.partial) + '.';
    toast(said);
    return x;
  }
  function names(l) { return l.slice(0, 3).map(function (n) { return '“' + n + '”'; }).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : ''); }
  function tick(id, on, title, small) {
    return '<label class="lp-app"><input type="checkbox" data-part="' + id + '"' + (on ? ' checked' : '') + '><span class="lp-app-tx"><b>' + esc(title) + '</b><small>' + esc(small) + '</small></span></label>';
  }

  /* ---------- Restore a backup ---------- */
  /* opts.pack(): the file is one design pack with the name .zip; the Design Studio opens it as it always did. */
  async function open(file, opts) {
    opts = opts || {};
    var plan, kit = null;
    try {
      plan = await read(file);
      if (plan.pack && opts.pack) return opts.pack();
      if (!plan.designs.length && !plan.recipes.length && !plan.brand && !plan.details) throw fail('This file is not a JustEdit backup.');
      await LE.project.list();
      if (LE.project.storage() === 'memory') throw fail('This browser is not keeping files right now, so a backup cannot be restored here. Private windows and blocked site data do that.');
      kit = await LE.project.brandKit();
    } catch (err) { console.warn(err); toast(err && err.message && typeof err.code === 'string' ? err.message : 'This backup could not be opened. Choose the file again.'); return null; }
    var mine = hasDetails(), brand = hasBrand(kit);
    var d = ui.sheet('lp-restore', 'Restore a backup');
    d.firstChild.innerHTML = ui.headHTML('Restore this backup?', esc(LE.files.name(file.name || 'Backup', 80))) +
      '<div class="lp-apps">' +
      (plan.designs.length ? tick('designs', true, plural(plan.designs.length, 'design'), 'Added to your designs. Nothing already here is replaced.') : '') +
      (plan.recipes.length ? tick('recipes', true, plural(plan.recipes.length, 'saved recipe'), 'Added to your saved recipes.') : '') +
      (plan.brand ? tick('brand', !brand, 'Brand kit', brand ? 'Replaces the brand kit on this device.' : 'Your colours, fonts and logos.') : '') +
      (plan.details ? tick('details', !mine, 'Business details', mine ? 'Replaces the business details, clients and invoices on this device.' : 'Business details, clients, invoices, saved form details and signatures.') : '') + '</div>' +
      (plan.cut ? '<p class="lp-note">The end of this file is missing, so it may not hold everything. What is in it can still be restored.</p>' : '') +
      (plan.lost ? '<p class="lp-note">' + plural(plan.lost, 'design') + ' could not be packed when this backup was made.</p>' : '') +
      '<div class="lp-actions"><button type="button" class="lp-btn" data-lp-close>Cancel</button><button type="button" class="lp-btn lp-primary" data-go>Restore</button></div>';
    ui.bindClose(d);
    var go = d.querySelector('[data-go]'), picked = function () { var o = {}; [].forEach.call(d.querySelectorAll('[data-part]'), function (i) { if (i.checked) o[i.getAttribute('data-part')] = 1; }); return o; };
    d.addEventListener('change', function () { go.disabled = !Object.keys(picked()).length; });
    go.disabled = !Object.keys(picked()).length;
    var done = new Promise(function (resolve) {
      d.addEventListener('close', function () { if (!d._run) resolve(null); });
      go.onclick = function () { d._run = true; run(d, plan, picked()).then(resolve); };
    });
    ui.showModal(d);
    return done;
  }
  async function run(d, plan, want) {
    var designs = want.designs ? plan.designs : [], total = designs.length, stop = false;
    var out = { added: 0, copies: 0, same: 0, recipes: 0, brand: false, details: false, failed: [], full: false, stopped: false };
    d.firstChild.innerHTML = '<header class="lp-head"><div><h2>Restoring your backup</h2><p>Keep this page open until it is done.</p></div></header>' +
      '<p class="lp-note" role="status" data-say></p><progress max="' + Math.max(1, total) + '" value="0" aria-label="Designs restored" style="width:100%;accent-color:var(--primary)"></progress>' +
      '<div class="lp-actions"><button type="button" class="lp-btn" data-stop>Stop</button></div>';
    var say = d.querySelector('[data-say]'), bar = d.querySelector('progress'), stopBtn = d.querySelector('[data-stop]');
    stopBtn.onclick = function () { stop = true; stopBtn.disabled = true; stopBtn.textContent = 'Stopping…'; };
    d.addEventListener('close', function () { stop = true; });
    /* An update that arrives now waits: le-pwa.js never reloads a page with a busy editor. */
    var free = window.LEPwa.registerEditor({ name: 'Restore', isBusy: function () { return true; } });
    var title = function (e) { return LE.files.name(e.name.split('/').pop().replace(/\.(jepack|leproject|jerecipe|leworkflow|zip)$/i, ''), 60); };
    var failed = function (e, err) { console.warn('Not restored', e.name, err); if (isFull(err)) out.full = true; else out.failed.push(title(e)); };
    try {
      for (var i = 0; i < total && !stop && !out.full; i++) {
        say.textContent = 'Restoring ' + (i + 1) + ' of ' + plural(total, 'design');
        try {
          var r = await putDesign(designs[i].whole ? plan.file : await entryBlob(plan.file, designs[i]));
          out[r === 'same' ? 'same' : 'added']++;
          if (r === 'copy') out.copies++;
        } catch (err) { failed(designs[i], err); }
        bar.value = i + 1;
      }
      out.left = total - out.added - out.same - out.failed.length;
      if (want.recipes && !stop) for (var j = 0; j < plan.recipes.length; j++) {
        try { if (putRecipe(await readJson(plan.file, plan.recipes[j], 2000000)) !== 'same') out.recipes++; } catch (err2) { failed(plan.recipes[j], err2); }
      }
      if (want.brand && !stop) try { await putBrand(plan); out.brand = true; } catch (err3) { failed({ name: 'Brand kit' }, err3); }
      if (want.details && !stop) try { await C.saveEditors(); await putDetails(plan); out.details = true; } catch (err4) { failed({ name: 'Business details' }, err4); }
    } finally { free(); }
    out.stopped = stop;
    C.emit('storage-change', { category: 'projects' });
    report(d, out, total);
    return out;
  }
  function report(d, out, total) {
    var bits = [];
    if (total) bits.push(out.added || !out.same ? 'Restored ' + plural(out.added, 'design') + '.' : 'Every design in this backup is already on this device.');
    if (out.added && out.same) bits.push(plural(out.same, 'design') + (out.same === 1 ? ' was' : ' were') + ' already here.');
    if (out.copies) bits.push((out.copies === 1 ? 'One was' : out.copies + ' were') + ' changed since the backup, so the older version was added beside it as “(restored)”.');
    if (out.recipes) bits.push('Restored ' + plural(out.recipes, 'saved recipe') + '.');
    if (out.brand) bits.push('Restored your brand kit.');
    if (out.details) bits.push('Restored your business details.');
    if (!bits.length && !out.failed.length && !out.full) bits.push(out.stopped ? 'Nothing was restored.' : 'Everything in this backup is already on this device.');
    if (out.failed.length) bits.push('Could not be restored: ' + names(out.failed) + '.');
    if (out.full) bits.push('This device ran out of space' + (out.left > 0 ? ', so ' + plural(out.left, 'design') + (out.left === 1 ? ' was' : ' were') + ' not restored' : '') + '. Free up space, then restore the same file again. What is already here is skipped.');
    else if (out.stopped && out.left > 0) bits.push('Stopped before ' + plural(out.left, 'design') + '. Restore the same file again to add the rest.');
    var ok = !out.failed.length && !out.full && !(out.stopped && out.left > 0);
    /* Pages keep these details in memory, so they are read again from the start. */
    var again = function () { location.reload(); };
    if (!d.open) { toast(bits.join(' ')); if (out.details) setTimeout(again, 1500); return; }
    d.firstChild.innerHTML = ui.headHTML(ok ? 'Backup restored' : 'Not everything was restored') + '<div role="status">' + bits.map(function (b) { return '<p class="lp-note">' + esc(b) + '</p>'; }).join('') + '</div>' +
      '<div class="lp-actions">' + (out.full ? '<button type="button" class="lp-btn" data-free>Free up space</button>' : '') + '<button type="button" class="lp-btn' + (out.added ? '' : ' lp-primary') + '" data-lp-close>Done</button>' +
      (out.added ? '<button type="button" class="lp-btn lp-primary" data-see>See your designs</button>' : '') + '</div>';
    var see = d.querySelector('[data-see]'), room = d.querySelector('[data-free]'), going = false;
    if (see) see.onclick = function () {
      going = !!out.details || !window.LEStudio;
      d.close(); M.closeStorage();
      if (going) location.href = C.BASE + 'studio/?tool=your-designs'; else LEStudio.openPanel('projects');
    };
    if (room) room.onclick = function () { d.close(); M.openStorage({ free: true }); };
    d.addEventListener('close', function () { if (out.details && !going) again(); });
    (see || d.querySelector('.lp-actions [data-lp-close]')).focus();
  }
  /* The file chooser of "Restore a backup". Call it from the click itself. */
  function choose() {
    var i = document.createElement('input');
    i.type = 'file';
    i.accept = '.zip,.jepack,.leproject,application/zip,application/x-zip-compressed';
    i.onchange = function () { if (i.files && i.files[0]) open(i.files[0]); };
    i.click();
  }

  window.LE = window.LE || {};
  LE.restore = { open: open, choose: choose, read: read, extras: extras, saveBackup: saveBackup };
})();
