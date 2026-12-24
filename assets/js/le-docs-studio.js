/* JustEdit documents, part 3 of 3: the "Documents" area of the PDF Studio.
   A panel (PS.panels.documents) with a country picker (suggested from the browser's language), the document types
   and saved drafts; each opens a full-height workbench: form on the left, live preview on the right (a tab on phones),
   a gallery of every design drawn with the person's own data, the requirements check, save and PDF export.
   Needs le-docs-core.js and le-docs-render.js (loaded first by the PDF Studio's loader map). */
(function (global) {
  'use strict';

  var LE = global.LE || {}, PS = global.PS, D = LE.docs, R = LE.docsRender, d = global.document;
  if (!PS || !PS.panels || !D || !R || !d) return;

  var ICONS = {
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    shield: '<path d="M12 3 4 6v6c0 4.4 3.4 8.3 8 9 4.6-.7 8-4.6 8-9V6z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="15.5" cy="10" r="1.2"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>'
  };
  function ic(n) { return '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || ICONS.doc) + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function h(tag, cls, html, attrs) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); }); return n; }
  function btn(cls, html, fn, attrs) { var b = h('button', cls, html, Object.assign({ type: 'button' }, attrs || {})); if (fn) b.addEventListener('click', fn); return b; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function say(m, ms) { if (PS.say) PS.say(m, ms); }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function setPath(o, p, v) { var ks = p.split('.'), last = ks.pop(); ks.forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); o[last] = v; }
  var fid = 0;

  /* ---------- the panel ---------- */

  var COMMON_KINDS = ['tax-invoice', 'invoice', 'quote', 'receipt', 'payslip'];
  function country() {
    var p = D.store.prefs();
    return D.COUNTRIES[p.country] ? p.country : D.suggestCountry();
  }
  function countrySelect(value, onPick, id) {
    var s = h('select', 'input pdm-country', null, { id: id || ('pdm-c' + (++fid)), 'data-le-help': 'docs-country', 'aria-label': 'Country' });
    D.COUNTRY_ORDER.forEach(function (c) { s.appendChild(h('option', null, esc(D.COUNTRIES[c].name), { value: c })); });
    s.value = value;
    s.addEventListener('change', function () { onPick(s.value); });
    return s;
  }
  PS.panels.documents = {
    title: 'Business documents', icon: 'file', tone: 'amber', snap: 'full', noDoc: true,
    build: function (pane) { renderPanel(pane); },
    show: function (pane) { renderPanel(pane); }
  };
  function renderPanel(pane) {
    /* keep what other modules put at the top of the pane (the business-profile row and its first-run card) */
    var kept = $$(':scope > .bp-docs-row, :scope > .bp-prompt', pane);
    pane.innerHTML = '';
    kept.forEach(function (n) { pane.appendChild(n); });
    var cc = country();
    pane.appendChild(h('p', 'ps-note ps-lead', 'Invoices, tax invoices, quotes, payslips and more, laid out for your country, with real text in the PDF.'));
    /* the country is already chosen (last used, else the browser's language); changing it is one tap away */
    var row = h('div', 'pdm-field pdm-country-row');
    var sel = countrySelect(cc, function (c) { D.store.prefs({ country: c }); pane._pdmMore = false; renderPanel(pane); }, 'pdm-panel-country');
    var cname = (D.COUNTRIES[cc] || {}).name || cc;
    var line = h('p', 'pdm-country-line', 'Made for <strong>' + esc(cname) + '</strong>: its tax rules, currency and paper size.');
    var chg = btn('btn btn-sm btn-ghost pdm-country-change', 'Not ' + esc(cname) + '? Change country', function () { row.classList.add('is-open'); sel.hidden = false; chg.hidden = true; sel.focus(); }, { 'data-act': 'docs-country-change' });
    sel.hidden = true;
    row.appendChild(h('label', 'sr-only', 'Country', { for: 'pdm-panel-country' }));
    row.appendChild(line); row.appendChild(chg); row.appendChild(sel);
    pane.appendChild(row);
    /* the few types most people need first; everything else sits behind "More types" */
    var all = D.kindsFor(cc), common = COMMON_KINDS.filter(function (k) { return all.indexOf(k) >= 0; }).slice(0, 5);
    var kindBtn = function (k) { return btn('pdm-kind', '<strong>' + esc(D.kindTitle(k, cc)) + '</strong><small>' + esc(D.KINDS[k].blurb) + '</small>', function () { openNew(k, cc); }, { 'data-kind': k, 'data-le-help': 'docs-kind-' + k }); };
    pane.appendChild(h('h4', 'pdm-panel-h', 'What do you want to make?'));
    var top = h('div', 'pdm-kinds');
    common.forEach(function (k) { top.appendChild(kindBtn(k)); });
    pane.appendChild(top);
    var rest = all.filter(function (k) { return common.indexOf(k) < 0; });
    if (rest.length) {
      var more = h('div', 'pdm-more-kinds');
      var groups = {};
      rest.forEach(function (k) { var g = D.KINDS[k].group; (groups[g] = groups[g] || []).push(k); });
      Object.keys(groups).forEach(function (g) {
        more.appendChild(h('h4', 'pdm-panel-h', esc(g)));
        var grid = h('div', 'pdm-kinds');
        groups[g].forEach(function (k) { grid.appendChild(kindBtn(k)); });
        more.appendChild(grid);
      });
      more.hidden = !pane._pdmMore;
      var mb = btn('btn btn-sm pdm-more-btn', pane._pdmMore ? 'Fewer types' : 'More types (' + rest.length + ')', function () { pane._pdmMore = !pane._pdmMore; renderPanel(pane); }, { 'data-act': 'docs-more-kinds', 'aria-expanded': String(!!pane._pdmMore) });
      pane.appendChild(mb);
      pane.appendChild(more);
    }
    var list = h('section', 'pdm-list', null, { 'aria-labelledby': 'pdm-list-h' });
    pane.appendChild(list);
    /* a long list is drawn in a task of its own, so opening the panel stays quick on a slow phone */
    if (D.store.rows().length > ROWS) setTimeout(function () { if (list.isConnected) renderList(list, pane); }, 0); else renderList(list, pane);
    pane.appendChild(h('p', 'pdm-private', ic('shield') + '<span>A document maker, not accounting or tax software. Check local requirements with your accountant. Everything stays on this device.</span>'));
  }
  /* "My documents": all of them, twenty at a time, with a search once there are more than a handful. Only the rows on
     the page are drawn and added up, so 200 documents open as fast as 20. */
  var ROWS = 20;
  function renderList(box, pane) {
    var all = D.store.rows(), n = all.length;
    box.innerHTML = '';
    box.hidden = !n;
    if (!n) return;
    box.appendChild(h('h4', 'pdm-panel-h', 'My documents', { id: 'pdm-list-h' }));
    box.appendChild(h('p', 'pdm-list-note', 'Saved on this device.' + (n >= D.store.maxDrafts - 20 ? ' ' + n + ' of ' + D.store.maxDrafts + '. When it is full, the oldest one makes room for a new one, so download the ones you must keep.' : '')));
    var ul = h('ul', 'pdm-drafts'), more = btn('btn pdm-list-more', '', function () { var k = ul.children.length; pane._pdmN = k + ROWS; draw(); var next = ul.children[k]; if (next) $('button', next).focus({ preventScroll: true }); }, { 'data-act': 'docs-list-more' });
    var none = h('p', 'pdm-list-note', '', { role: 'status' });
    if (n > 5) {
      var q = h('input', 'input pdm-list-q', null, { type: 'search', placeholder: 'Search by name or number', 'aria-label': 'Search my documents by name or number', autocomplete: 'off', 'data-le-help': 'docs-list-search' });
      q.value = pane._pdmQ || '';
      q.addEventListener('input', function () { pane._pdmQ = q.value; pane._pdmN = ROWS; draw(); });
      box.appendChild(q);
    } else pane._pdmQ = '';
    function draw() {
      var rows = D.store.rows(pane._pdmQ), show = Math.max(ROWS, pane._pdmN || 0);
      ul.innerHTML = '';
      rows.slice(0, show).forEach(function (r) { ul.appendChild(draftRow(r, box, pane)); });
      var left = rows.length - Math.min(show, rows.length);
      more.hidden = !left;
      more.textContent = 'Show ' + Math.min(ROWS, left) + ' more (' + left + ' left)';
      none.textContent = rows.length ? '' : 'Nothing here with that name or number.';
    }
    box.appendChild(ul); box.appendChild(none); box.appendChild(more);
    draw();
  }
  function draftRow(r, box, pane) {
    var li = h('li', 'pdm-draft'), title = D.kindTitle(r.kind, r.country), sum = D.store.amount(r.id);
    var sub = [title + (r.number ? ' ' + r.number : '')];
    if (D.isoOk(r.date)) sub.push(D.formatDate(r.date, r.country));
    if (r.country !== country()) sub.push((D.COUNTRIES[r.country] || {}).name || r.country);
    if (r.sample) sub.push('Sample');
    li.appendChild(btn('pdm-draft-open', '<strong>' + esc(r.name || 'No name yet') + '</strong>' + (sum ? '<b class="pdm-draft-sum">' + esc(sum) + '</b>' : '') + '<small>' + esc(sub.join(' · ')) + '</small>',
      function () { var doc = D.store.draft(r.id); if (doc) openEditor(doc); }, { 'data-draft': r.id }));
    var acts = h('div', 'pdm-draft-acts');
    if (D.turns(r).length) acts.appendChild(btn('pdm-draft-act', 'Turn into...', function () { var doc = D.store.draft(r.id); if (doc) turnSheet(doc); }, { 'data-act': 'docs-turn', 'data-le-help': 'docs-turn', 'aria-label': 'Turn ' + (title + ' ' + r.number).trim() + ' into another document' }));
    acts.appendChild(btn('pdm-draft-act', 'Delete', function () {
      if (!global.confirm('Delete ' + (title + ' ' + r.number).trim() + (r.name ? ' for ' + r.name : '') + ' from this device? This cannot be undone.')) return;
      D.store.removeDraft(r.id); renderList(box, pane);
    }, { 'data-act': 'docs-delete', 'aria-label': 'Delete ' + (title + ' ' + r.number).trim() }));
    li.appendChild(acts);
    return li;
  }
  /* ---------- "Turn into...": a quotation into an invoice, an invoice into a receipt ---------- */

  /* The sheet with the types that make sense: from the bottom on a phone, in the middle on a wider screen. */
  function turnSheet(doc) {
    var kinds = D.turns(doc), prev = d.activeElement, was = D.kindTitle(doc.kind, doc.country);
    if (!kinds.length) return;
    var back = h('div', 'pdm-turn', null, { role: 'presentation' });
    var box = h('div', 'pdm-turn-box', null, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pdm-turn-h' });
    box.appendChild(h('h3', null, esc('Turn this ' + was.toLowerCase() + ' into'), { id: 'pdm-turn-h' }));
    box.appendChild(h('p', 'pdm-turn-p', esc('A new document with the same lines. Your ' + was.toLowerCase() + (doc.number ? ' ' + doc.number : '') + ' stays as it is.')));
    kinds.forEach(function (k) {
      box.appendChild(btn('pdm-turn-row', '<strong>' + esc(D.kindTitle(k, doc.country)) + '</strong><small>' + esc(D.KINDS[k].blurb) + '</small>', function () { done(); turnInto(doc, k); }, { 'data-turn': k }));
    });
    box.appendChild(btn('btn pdm-turn-x', 'Close', done, { 'data-act': 'turn-close' }));
    back.appendChild(box);
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); return; }
      if (e.key !== 'Tab') return;
      var all = $$('button', box), i = all.indexOf(d.activeElement);
      if (i < 0 || (e.shiftKey ? i === 0 : i === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
    }
    function done() {
      global.removeEventListener('keydown', key, true);
      back.remove();
      if (prev && prev.isConnected) try { prev.focus({ preventScroll: true }); } catch (e) {}
    }
    /* on the window, before the workbench's own Escape, which would close the document */
    global.addEventListener('keydown', key, true);
    back.addEventListener('click', function (e) { if (e.target === back) done(); });
    d.body.appendChild(back);
    $('button', box).focus({ preventScroll: true });
  }
  /* The source is saved as it is; the new document is saved too and opens, on the finished screen in the guided mode. */
  function turnInto(doc, kind) {
    if (st && st.doc.id === doc.id) { if (st.dirty || !D.store.draft(doc.id)) saveDraft(true); doc = D.clone(st.doc); }
    var own1 = st ? st.ownSeller : null, mode = (st ? st.mode : D.store.prefs().mode) === 'full' ? 'full' : 'wizard', nd = D.convert(doc, kind);
    var a = D.KINDS[doc.kind], m = D.sameMoney(doc, nd), what;
    if (D.KINDS[kind].items !== a.items) what = 'Same goods, no prices.';
    else if (m.same) what = 'Same lines, same total.' + (kind === 'receipt' ? ' It says paid in full.' : kind === 'credit-note' ? ' Lower the lines if you credit only a part.' : '');
    else what = 'The total is ' + m.now + ', it was ' + m.was + (m.field ? ', because ' + m.field + ' could not be carried over' : '') + '. Check it before you send it.';
    D.store.touch(doc.id); /* with a full store the source is never the one that makes room */
    openEditor(nd, true, { mode: mode, source: 'turned', ownSeller: own1 != null ? own1 : !nd.sampleMark });
    st.made = { from: D.kindTitle(doc.kind, doc.country).toLowerCase(), no: doc.number || '', what: what, ok: m.same, terms: !!((a.valid || kind === 'receipt' || kind === 'credit-note') && nd.terms_text) };
    st.keys = { '*': 1 };
    if (mode === 'wizard') st.wiz = { step: 99 }; /* past the last question: the finished screen */
    st.dirty = true;
    saveDraft(true);
    renderForm();
    /* after openEditor's own focus on Back: the note that says what was made */
    setTimeout(function () { var p = W && $('.pdm-made > p', W); if (p) p.focus({ preventScroll: true }); }, 60);
    return st;
  }
  /* On the new document: what it was made from, and the terms that were written for the quotation, to read once. */
  function madeNote(main) {
    var m = st.made;
    if (!m) return;
    var box = h('section', 'pdm-made' + (m.ok ? '' : ' is-warn'), null, { 'aria-label': 'Where this document comes from' });
    box.appendChild(h('p', null, esc(D.kindTitle(st.doc.kind, st.doc.country) + ' ' + (st.doc.number || '') + ' made from ' + (m.no || 'your ' + m.from) + '. ' + m.what), { role: 'status', tabindex: '-1' }));
    if (m.terms) {
      var f = field('Terms, written for your ' + m.from + '. Do they still fit?', 'terms_text', { kind: 'textarea', rows: 3 });
      box.appendChild(f);
    }
    box.appendChild(btn('btn', 'Looks right', function () { st.made = null; box.remove(); }, { 'data-act': 'made-ok' }));
    main.appendChild(box);
  }

  function refreshPanel() { var p = $('.ps-pane[data-pane="documents"]'); if (p) renderPanel(p); }

  /* ---------- workbench ---------- */

  var W = null, st = null;
  function workbench() {
    if (W) return W;
    W = h('section', 'pdm-work', '', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pdm-title', hidden: '' });
    W.innerHTML = '<header class="pdm-head"><button class="ps-ib has-label pdm-close" type="button" aria-label="Back to the studio">' + ic('back') + '<span>Back</span></button>' +
      '<div class="pdm-head-text"><h2 id="pdm-title"></h2><p class="pdm-head-sub">' + ic('shield') + '<span>Made on this device. Nothing is uploaded.</span></p></div>' +
      '<div class="seg pdm-tabs" role="tablist" aria-label="View"><button type="button" role="tab" data-view="form" aria-selected="true" aria-pressed="true">Edit</button><button type="button" role="tab" data-view="preview" aria-selected="false" aria-pressed="false">Preview</button></div></header>' +
      '<div class="pdm-body" data-view="form"><div class="pdm-main"></div><aside class="pdm-side" aria-label="Preview"><div class="pdm-pv-bar"><span class="pdm-pv-info" aria-live="polite"></span></div><div class="pdm-pages"></div></aside></div>' +
      '<footer class="pdm-foot"><p class="pdm-foot-msg" aria-live="polite"></p><div class="pdm-foot-acts"></div></footer>';
    d.body.appendChild(W);
    $('.pdm-close', W).addEventListener('click', close);
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && W && !W.hidden && !$('.pdm-gallery:not([hidden]), .pdm-ask', W)) { e.stopPropagation(); close(); } }, true);
    $$('.pdm-tabs button', W).forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        $('.pdm-body', W).setAttribute('data-view', v);
        $$('.pdm-tabs button', W).forEach(function (x) { var on = x === b; x.setAttribute('aria-selected', String(on)); x.setAttribute('aria-pressed', String(on)); });
        if (v === 'preview') schedule(0);
      });
    });
    return W;
  }
  function close() {
    if (!W) return;
    if (st && st.dirty) saveDraft(true);
    forgetOpen();
    st = null;
    W.hidden = true;
    d.body.classList.remove('pdm-open');
    refreshPanel();
  }

  /* opts: { mode: 'wizard' | 'full', source: 'previous' | 'sample' | 'profile', ownSeller } */
  function openEditor(doc, fresh, opts) {
    opts = opts || {};
    var w = workbench();
    doc = D.adoptSample(D.sanitize(doc));
    st = { doc: doc, dirty: false, timer: null, seq: 0, last: null, fresh: !!fresh, mode: opts.mode === 'wizard' ? 'wizard' : 'full', source: opts.source || '', ownSeller: !D.sampleParts(doc).some(function (p) { return p.id === 'seller'; }), wiz: { step: opts.mode === 'wizard' ? -1 : 0 } };
    trackKinds(!fresh, !fresh && opts.source !== 'resume');
    w.hidden = false;
    d.body.classList.add('pdm-open');
    $('.pdm-body', w).setAttribute('data-view', 'form');
    $$('.pdm-tabs button', w).forEach(function (x) { var on = x.getAttribute('data-view') === 'form'; x.setAttribute('aria-selected', String(on)); x.setAttribute('aria-pressed', String(on)); });
    if (PS.isPhone && PS.isPhone() && PS.setSheet) PS.setSheet('closed');
    renderForm();
    schedule(0);
    setTimeout(function () { var f = $('.pdm-close', w); if (f) try { f.focus({ preventScroll: true, focusVisible: !coarse() }); } catch (e) { f.focus(); } }, 30);
    return st;
  }
  function coarse() { try { return global.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  /* The document being edited is remembered, so a reload, a closed tab or a phone that dropped the page in the background
     brings the person back to it instead of a fresh sample. Pressing Back or downloading forgets it. */
  var RESUME_MS = 3 * 24 * 3600 * 1000;
  function forgetOpen() { try { if (D.store.prefs().openDraft) D.store.prefs({ openDraft: '' }); } catch (e) {} }
  function unfinished(kind, country) {
    var id = ''; try { id = D.store.prefs().openDraft || ''; } catch (e) { id = ''; }
    var dr = id ? D.store.draft(id) : null;
    if (!dr || dr.kind !== kind || dr.country !== country || !(Date.now() - (dr.updated || 0) < RESUME_MS)) return null;
    return dr;
  }
  /* A new document that already looks finished: the active business, plus the previous document of this kind (client,
     lines, terms), else sample data marked "Sample". Opens in the person's last mode (the wizard the first time). */
  function openNew(kind, country, mode, fresh) {
    var cc = country || (function () { var p = D.store.prefs(); return D.COUNTRIES[p.country] ? p.country : D.suggestCountry(); })();
    var pre = D.prefill(D.kindsFor(cc).indexOf(kind) >= 0 ? kind : 'invoice', cc);
    try { D.store.prefs({ country: cc }); } catch (e) {} /* the country used last is the one offered next time */
    var m = mode || D.store.prefs().mode || 'wizard';
    /* only on a fresh visit: "Make another" (an editor already open) always means a new document */
    var dr = fresh === false || st ? null : unfinished(pre.doc.kind, cc);
    if (dr) {
      var s1 = openEditor(dr, false, { mode: m, source: 'resume' });
      /* the guided intro says so itself; a toast there would sit on the Start button */
      if (m !== 'wizard') say('Picked up where you left off. Your changes were saved on this device.', 4000);
      return s1;
    }
    return openEditor(pre.doc, true, { mode: m, source: pre.source, ownSeller: pre.source === 'previous' ? true : !!pre.ownSeller });
  }
  /* "Start a new one" from a resumed document: the draft stays in the list, a new document opens */
  function startOver() {
    if (!st) return;
    var k = st.doc.kind, cc = st.doc.country, m = st.mode;
    if (st.dirty) saveDraft(true);
    forgetOpen();
    return openNew(k, cc, m, false);
  }
  function lazyLoad(path) {
    var root = ''; try { root = d.documentElement.getAttribute('data-root') || ''; } catch (e) {}
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    return LE.lazy ? Promise.resolve(LE.lazy(root + path)) : Promise.reject(new Error('loader missing'));
  }

  function changed(structural) {
    if (!st) return;
    st.dirty = true;
    D.markSample(st.doc);
    st.ownSeller = !isSample('seller');
    if (structural) renderForm(); else drawSamples();
    schedule(260);
    clearTimeout(st.autosave);
    st.autosave = setTimeout(function () { if (st && st.dirty) saveDraft(true); }, 2500);
  }

  /* ---------- form building blocks ---------- */

  /* a plain-language line next to each technical term */
  var PLAIN_IDS = { gstin: 'GSTIN: the 15-character GST number on your registration certificate. Leave it empty if you are not registered.', pan: 'PAN: the 10-character tax number on the PAN card.', vat: 'VAT number: your tax registration number, if you have one.' };
  function lineTerms(doc, K) {
    var t = [];
    if (K.items === 'sale' || K.items === 'delivery') {
      if (doc.country === 'IN') t.push('HSN/SAC: the tax code for what you sell. Ask your accountant if unsure.');
      t.push('Unit: how you count it, such as Nos (numbers), kg, set or hour.');
    }
    return t.length ? h('p', 'pdm-plain pdm-plain-lines', esc(t.join(' '))) : null;
  }
  function field(label, path, opts) {
    opts = opts || {};
    var id = 'pdm-f' + (++fid);
    var wrap = h('div', 'pdm-field' + (opts.cls ? ' ' + opts.cls : ''));
    wrap.appendChild(h('label', null, esc(label), { for: id }));
    var el, v = getPath(st.doc, path);
    if (opts.kind === 'textarea') { el = h('textarea', 'input pdm-ta', null, { id: id, rows: String(opts.rows || 3) }); el.value = v == null ? '' : v; }
    else if (opts.kind === 'select') {
      el = h('select', 'input', null, { id: id });
      opts.options.forEach(function (o) { el.appendChild(h('option', null, esc(o[1]), { value: o[0] })); });
      el.value = v == null ? (opts.dflt || '') : v;
    } else {
      el = h('input', 'input', null, { id: id, type: opts.kind || 'text', autocomplete: 'off', spellcheck: opts.kind ? null : 'false' });
      el.value = v == null ? '' : v;
      if (opts.inputmode) el.setAttribute('inputmode', opts.inputmode);
      if (opts.list) el.setAttribute('list', opts.list);
    }
    if (opts.placeholder) el.placeholder = opts.placeholder;
    if (opts.help) el.setAttribute('data-le-help', opts.help);
    el.setAttribute('data-path', path);
    el.addEventListener(opts.kind === 'select' ? 'change' : 'input', function () {
      setPath(st.doc, path, el.value);
      D.typed(st.doc, path, el.value);
      if (opts.onChange) opts.onChange(el.value);
      validate(wrap, el.value);
      changed(!!opts.structural);
    });
    wrap.appendChild(el);
    var hint = h('p', 'pdm-hint', esc(opts.hint || ''));
    if (!opts.hint) hint.hidden = true;
    wrap.appendChild(hint);
    if (path === 'number') { wrap.appendChild(h('div', 'pdm-clash', null, { role: 'status' })); drawClash(wrap); }
    if (opts.idKey && PLAIN_IDS[opts.idKey]) wrap.appendChild(h('p', 'pdm-plain', esc(PLAIN_IDS[opts.idKey])));
    function validate(wr, val) {
      if (!opts.idKey) return;
      var ok = D.idOk(opts.idKey, val, st.doc.country);
      wr.classList.toggle('is-bad', ok === false);
      el.setAttribute('aria-invalid', ok === false ? 'true' : 'false');
      hint.hidden = ok !== false;
      hint.textContent = ok === false ? 'Check this: ' + (D.idHint(opts.idKey) || 'the format looks wrong') + '.' : '';
    }
    validate(wrap, el.value);
    return wrap;
  }
  /* "Tax Invoice INV-2026-0001"; on a narrow phone the number alone is shown, the type stays for a screen reader */
  function drawTitle() {
    var no = String(st.doc.number || '').trim();
    $('#pdm-title', W).innerHTML = '<span class="pdm-t-kind">' + esc(D.kindTitle(st.doc.kind, st.doc.country)) + '</span>' + (no ? ' <span class="pdm-t-no">' + esc(no) + '</span>' : '');
  }
  /* under the Number field: another saved document already has this number. Said, never refused. */
  function drawClash(wrap) {
    var box = $('.pdm-clash', wrap), c = D.store.numberTaken(st.doc), key = c ? c.number + '|' + c.id + '|' + c.next : '';
    if (!box || (box.getAttribute('data-clash') || '') === key) return;
    box.setAttribute('data-clash', key);
    box.innerHTML = '';
    if (!c) return;
    box.appendChild(h('p', 'pdm-clash-t', esc(clashText(c) + ' Use ' + c.next + '?')));
    box.appendChild(btn('btn', esc('Use ' + c.next), function () { st.doc.number = c.next; changed(true); }, { 'data-act': 'use-number' }));
  }
  function clashText(c) { return c.number + ' is already used for ' + (c.name || 'another document') + '.'; }
  function check(label, path, opts) {
    opts = opts || {};
    var id = 'pdm-f' + (++fid);
    var wrap = h('div', 'pdm-check');
    var el = h('input', null, null, { id: id, type: 'checkbox', 'data-path': path, 'data-le-help': opts.help });
    el.checked = !!getPath(st.doc, path);
    el.addEventListener('change', function () { setPath(st.doc, path, el.checked); changed(!!opts.structural); });
    wrap.appendChild(el);
    wrap.appendChild(h('label', null, esc(label), { for: id }));
    return wrap;
  }
  function seg(label, path, options, opts) {
    opts = opts || {};
    var wrap = h('div', 'pdm-field');
    var lid = 'pdm-l' + (++fid);
    wrap.appendChild(h('span', 'pdm-label', esc(label), { id: lid }));
    var g = h('div', 'seg pdm-seg', null, { role: 'group', 'aria-labelledby': lid, 'data-le-help': opts.help });
    var v = getPath(st.doc, path);
    options.forEach(function (o) {
      var b = btn('', esc(o[1]), function () {
        $$('button', g).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        setPath(st.doc, path, o[0]);
        changed(!!opts.structural);
      }, { 'aria-pressed': String(o[0] === v), 'data-v': o[0] });
      g.appendChild(b);
    });
    wrap.appendChild(g);
    return wrap;
  }
  function section(title, sub, help) {
    var s = h('section', 'pdm-sec', null, help ? { 'data-le-help': help } : null);
    s.appendChild(h('h3', 'pdm-sec-title', esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '')));
    return s;
  }
  function fold(title, id, children, desc, open) {
    var list = children.filter(Boolean);
    if (!list.length) return null;
    var f = h('details', 'le-fold pdm-fold', null, { 'data-le-fold': 'docs-' + id, 'data-le-fold-desc': desc || null });
    if (open) f.setAttribute('open', '');
    f.appendChild(h('summary', null, esc(title)));
    var box = h('div', 'pdm-fold-body');
    list.forEach(function (c) { box.appendChild(c); });
    f.appendChild(box);
    return f;
  }
  function grid(children, cls) { var list = children.filter(Boolean); if (!list.length) return null; var g = h('div', 'pdm-grid' + (cls ? ' ' + cls : '')); list.forEach(function (c) { g.appendChild(c); }); return g; }
  function add(parent, nodes) { (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { if (n) parent.appendChild(n); }); }

  /* ---------- what this business needs: LE.profile.needs(key, ctx) with Documents' own rules as the fallback ----------
     'required' fields are open, 'suggested' ones go in the section's "More details" fold, 'hidden' ones are left out.
     A field the law asks for on this document is never hidden, whatever the profile says. */
  var PAYABLE = { 'tax-invoice': 1, invoice: 1, proforma: 1, quote: 1, estimate: 1 };
  function fallbackNeed(key, doc) {
    var K = D.KINDS[doc.kind] || {}, C = D.COUNTRIES[doc.country] || {}, c = doc.country, k = doc.kind, sale = K.items === 'sale';
    var gstDoc = c === 'IN' && (k === 'tax-invoice' || k === 'credit-note' || k === 'proforma' || k === 'delivery-note');
    var R = 'required', S = 'suggested', X = 'hidden'; // R is local here: the renderer is LE.docsRender
    switch (key) {
      case 'seller.ids': return K.tax || gstDoc ? R : (K.items === 'payslip' || k === 'letter' || k === 'rent-receipt') ? S : C.tax && C.tax.scheme !== 'none' && sale ? R : S;
      case 'seller.state': return c !== 'IN' ? X : gstDoc ? R : S;
      case 'seller.moreIds': case 'seller.contact': case 'logo': return S;
      case 'buyer.address': return k === 'receipt' || k === 'letter' ? S : R;
      case 'buyer.taxId': return c === 'IN' ? (k === 'tax-invoice' || k === 'credit-note' ? R : sale || k === 'delivery-note' ? S : X) : C.buyerId && (sale || K.items === 'statement') ? S : X;
      case 'buyer.state': return c !== 'IN' ? X : gstDoc ? R : sale ? S : X;
      case 'buyer.contact': return S;
      case 'shipTo': return sale || K.items === 'delivery' || K.items === 'packing' ? S : X;
      case 'due': return K.due ? R : X;
      case 'valid': return K.valid ? R : X;
      case 'deliveryDate': return K.delivery ? R : X;
      case 'supplyDate': return k === 'tax-invoice' || k === 'invoice' ? (C.eu || c === 'GB' || c === 'JP' ? R : S) : X;
      case 'placeOfSupply': return gstDoc ? R : X;
      case 'province': return C.tax && C.tax.scheme === 'ca' && sale ? R : X;
      case 'reference': case 'pattern': return S;
      case 'currency': return sale || K.items === 'statement' ? S : X;
      case 'fx': return doc.currency && doc.currency !== C.cur ? R : X;
      case 'irn': return c === 'IN' && k === 'tax-invoice' ? S : X;
      case 'items.code': return gstDoc && k !== 'proforma' ? R : (doc.items || []).some(function (x) { return String(x.code || '').trim(); }) ? S : X;
      case 'items.discount': return (doc.items || []).some(function (x) { return String(x.discount || '').trim(); }) ? R : S;
      case 'discount': case 'shipping': return sale ? S : X;
      case 'paid': return k === 'invoice' || k === 'tax-invoice' ? S : X;
      case 'taxOptions': return sale ? S : X;
      case 'payment': return PAYABLE[k] || k === 'receipt' ? R : k === 'credit-note' || k === 'purchase-order' ? S : K.items === 'statement' ? R : X;
      case 'payQr': return PAYABLE[k] && PAY_METHOD[c] ? R : X;
      case 'notes': return k === 'letter' ? X : S;
      case 'terms': return sale ? S : X;
      case 'sign': return c === 'IN' || k === 'letter' || k === 'rent-receipt' || K.items === 'payslip' || k === 'receipt' ? R : S;
      case 'signature': case 'footer': return S;
      case 'labels': return C.lang ? S : X;
      case 'einvoice': return einvoiceFormats(doc).length ? S : X;
      case 'stamp': return sale && k !== 'purchase-order' ? S : X;
      case 'watermark': return S;
      case 'media': return LE.docsRender.design(doc.design).media ? S : X;
      default: return S;
    }
  }
  function need(key) {
    var doc = st.doc, mine = fallbackNeed(key, doc), theirs = null;
    try {
      if (LE.profile && typeof LE.profile.needs === 'function') theirs = LE.profile.needs(key, { country: doc.country, kind: doc.kind, doc: doc, design: doc.design });
    } catch (e) { theirs = null; }
    if (theirs !== 'required' && theirs !== 'suggested' && theirs !== 'hidden') theirs = null;
    if (mine === 'required') return 'required';
    return theirs || mine;
  }
  /* sort nodes into the open part and the "More details" fold: [[key, node], …] → { open: [], more: [] } */
  function bucket(list) {
    var out = { open: [], more: [] };
    list.forEach(function (p) { if (!p || !p[1]) return; var n = p[0] ? need(p[0]) : 'required'; if (n === 'required') out.open.push(p[1]); else if (n === 'suggested') out.more.push(p[1]); });
    return out;
  }

  /* ---------- the form ---------- */

  function stateOptions() { return [['', 'Choose a state']].concat(D.IN_STATES.map(function (s) { return [s[0], s[0] + ' · ' + s[1]]; })); }

  /* two modes, switchable any time: a few questions (wizard) or the whole form with only what this business needs */
  function modeBar(main) {
    var bar = h('div', 'pdm-modebar');
    var g = h('div', 'seg pdm-mode', null, { role: 'group', 'aria-label': 'How to fill it in' });
    [['wizard', 'Guided'], ['full', 'All fields']].forEach(function (m) {
      g.appendChild(btn('', esc(m[1]), function () { setMode(m[0]); }, { 'data-mode': m[0], 'aria-pressed': String(st.mode === m[0]), 'data-le-help': 'docs-mode-' + m[0] }));
    });
    bar.appendChild(g);
    bar.appendChild(h('span', 'pdm-mode-note', esc(st.mode === 'wizard' ? 'One question at a time' : 'Only what your business needs is open')));
    main.appendChild(bar);
    return bar;
  }
  /* The sample details that are left, named, with one tap to clear them. The same box in both modes; it follows every
     keystroke and goes when the last part is replaced (D.sampleParts). */
  function isSample(id) { return D.sampleParts(st.doc).some(function (p) { return p.id === id; }); }
  function sampleBox(cls) {
    if (!st.doc.sampleMark) return null;
    var b = h('div', 'pdm-sample' + (cls ? ' ' + cls : ''));
    fillSample(b);
    return b;
  }
  function fillSample(b) {
    var parts = D.sampleParts(st.doc), key = parts.map(function (p) { return p.id; }).join();
    if (b.getAttribute('data-left') === key) return;
    b.setAttribute('data-left', key);
    b.innerHTML = '';
    b.appendChild(h('span', 'pdm-sample-tag', 'Sample'));
    b.appendChild(h('p', null, 'Still example details: <strong>' + esc(listOf(parts.map(function (p, i) { return i ? lower(p.name) : p.name; }))) + '</strong>. Type over them, or clear them in one tap. What you typed stays.'));
    b.appendChild(btn('btn btn-sm', 'Clear sample', function () { clearLeft(); }, { 'data-act': 'clear-sample', 'data-le-help': 'docs-clear-sample' }));
  }
  function lower(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function listOf(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function drawSamples() { $$('.pdm-sample', W).forEach(function (b) { if (st.doc.sampleMark) fillSample(b); else b.remove(); }); }
  function clearLeft(ids) { st.doc = D.clearParts(st.doc, ids); if (st.wiz) st.wiz.line = 0; changed(true); }

  function renderForm() {
    if (!st) return;
    W.setAttribute('data-mode', st.mode);
    renderActions();
    drawTitle();
    if (st.mode === 'wizard') { renderWizard(); return; }
    renderFull();
  }
  function renderWizard() {
    var main = $('.pdm-main', W);
    var go = function () { if (st && st.mode === 'wizard' && PS.docs3.wizard) { PS.docs3.wizard.render(main, wizApi); if (global.LEHelp && LEHelp.scan) try { LEHelp.scan(main); } catch (e) {} } };
    if (PS.docs3.wizard) return go();
    main.innerHTML = '<div class="pdm-pv-wait" role="status" aria-busy="true"><span class="skel"></span></div>';
    lazyLoad('assets/js/le-docs-wizard.js').then(go, function () { setMode('full'); });
  }
  function setMode(m) {
    if (!st || (m !== 'wizard' && m !== 'full')) return;
    st.mode = m;
    D.store.prefs({ mode: m });
    renderForm();
    schedule(0);
  }

  function renderFull() {
    var doc = st.doc, C = D.COUNTRIES[doc.country], K = D.KINDS[doc.kind];
    var main = $('.pdm-main', W);
    var scroll = $('.pdm-body', W).scrollTop;
    main.innerHTML = '';
    modeBar(main);
    madeNote(main);
    var smp = sampleBox(); if (smp) main.appendChild(smp);

    /* type and country */
    var top = h('div', 'pdm-top');
    var kf = h('div', 'pdm-field');
    var kid = 'pdm-kind-' + (++fid);
    kf.appendChild(h('label', null, 'Document', { for: kid }));
    var ks = h('select', 'input', null, { id: kid, 'data-le-help': 'docs-kind' });
    D.kindsFor(doc.country).forEach(function (k) { ks.appendChild(h('option', null, esc(D.kindTitle(k, doc.country)), { value: k })); });
    ks.value = doc.kind;
    ks.addEventListener('change', function () { switchKind(ks.value); });
    kf.appendChild(ks);
    var cf = h('div', 'pdm-field');
    var cid = 'pdm-cc-' + (++fid);
    cf.appendChild(h('label', null, 'Country', { for: cid }));
    cf.appendChild(countrySelect(doc.country, switchCountry, cid));
    top.appendChild(kf); top.appendChild(cf);
    if (D.turns(doc).length) {
      var tr = h('div', 'pdm-turn-line');
      tr.appendChild(btn('btn', 'Turn into...', function () { turnSheet(st.doc); }, { 'data-act': 'docs-turn', 'data-le-help': 'docs-turn' }));
      tr.appendChild(h('p', 'pdm-hint', 'Makes a second document with the same lines and keeps this one.'));
      top.appendChild(tr);
    }
    main.appendChild(top);

    /* design */
    var des = R.design(doc.design);
    var s0 = section('Design', des.name + ' · ' + des.group, 'docs-design');
    var drow = h('div', 'pdm-design-row');
    var mini = h('div', 'pdm-design-mini', null, { 'aria-hidden': 'true' });
    drow.appendChild(mini);
    drow.appendChild(btn('btn btn-sm', ic('palette') + '<span>Choose a design</span>', openGallery, { 'data-act': 'gallery', 'data-le-help': 'docs-gallery' }));
    s0.appendChild(drow);
    var acc = h('div', 'pdm-field');
    var aid = 'pdm-acc-' + (++fid);
    acc.appendChild(h('label', null, 'Accent colour', { for: aid }));
    var ar = h('div', 'pdm-acc');
    var ai = h('input', 'pdm-color', null, { id: aid, type: 'color', 'data-le-help': 'docs-accent' });
    ai.value = doc.accent || R.palette(des, {}).accent;
    ai.addEventListener('input', function () { st.doc.accent = ai.value.toUpperCase(); changed(); });
    ar.appendChild(ai);
    ar.appendChild(btn('btn btn-sm btn-ghost', 'Design’s own', function () { st.doc.accent = ''; changed(true); }));
    acc.appendChild(ar);
    var dmore = bucket([
      [null, seg('Paper', 'paper', [['A4', 'A4'], ['Letter', 'US Letter']], { help: 'docs-paper' })],
      ['labels', C.lang ? seg('Labels', 'labels', [['en', 'English'], ['local', D.LANGS[C.lang]], ['both', 'Both']], { help: 'docs-labels' }) : null]
    ]);
    add(s0, grid(dmore.open));
    var marks = [];
    if (need('stamp') !== 'hidden') marks.push(field('Stamp', 'stamp', { kind: 'select', options: [['', 'None'], ['paid', 'Paid'], ['received', 'Received'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['draft', 'Draft'], ['copy', 'Copy'], ['void', 'Void']], help: 'docs-stamp', structural: true }));
    if (need('watermark') !== 'hidden') marks.push(field('Watermark', 'watermark', { placeholder: 'e.g. DRAFT, COPY, CONFIDENTIAL', help: 'docs-watermark' }));
    if (need('media') !== 'hidden') marks.push(field('Header photo or texture', 'media', { kind: 'select', options: MEDIA_OPTIONS, help: 'docs-media', structural: true }));
    var inSeason = R.seasonOn(global.LE_DOCS_TODAY);
    var seasonBox = fold('Seasonal touches', 'season', [
      check('Add a season’s greeting', 'greeting', { help: 'docs-seasonal-greeting', structural: true }),
      st.doc.greeting ? field('Greeting', 'greetingText', { kind: 'textarea', rows: 2, placeholder: D.greeting(doc.country, doc.labels) }) : null,
      field('Corner motif', 'seasonMotif', { kind: 'select', options: [['', 'None'], ['snow', 'Snowflake'], ['holly', 'Holly']], help: 'docs-seasonal-motif' })
    ], 'A greeting and a small winter motif');
    if (inSeason || des.group === 'Seasonal') seasonBox.setAttribute('open', '');
    s0.appendChild(seasonBox);
    add(s0, fold('More design options', 'design', [acc, grid(dmore.more), grid(marks), check('Print-friendly: no page tint or texture', 'printSafe', { help: 'docs-print', structural: true }), seg('Dates', 'dateStyle', [['num', D.formatDate(D.isoToday(), doc.country)], ['long', D.formatDate(D.isoToday(), doc.country, 'long')]], { help: 'docs-dates' })], 'Colour, stamp, watermark, photo, print'));
    main.appendChild(s0);
    drawMini(mini);

    if (doc.kind === 'rent-receipt') { rentForm(main); return finish(main, scroll); }

    /* from: a compact card when the business profile already holds it */
    var fromTitle = doc.kind === 'payslip' ? 'Employer' : doc.kind === 'purchase-order' ? 'Your business (buyer)' : doc.kind === 'expense-report' || doc.kind === 'timesheet' ? 'Company' : 'From';
    var s1 = section(fromTitle, null, 'docs-from');
    var sellerFields = function () {
      var ids = C.ids.slice(0, 2).map(function (id) { return field(id[1], 'seller.' + id[0], { idKey: id[0], help: 'docs-id-' + id[0] }); });
      var b1 = bucket([['seller.ids', grid(ids)], ['seller.state', doc.country === 'IN' ? field('State', 'seller.state', { kind: 'select', options: stateOptions(), help: 'docs-state' }) : null]]);
      var more = [field('Email', 'seller.email', { kind: 'email' }), field('Phone', 'seller.phone', { kind: 'tel' }), field('Website', 'seller.website')];
      C.ids.slice(2).forEach(function (id) { more.push(field(id[1], 'seller.' + id[0], { idKey: id[0] })); });
      var out = [field('Business name', 'seller.name', { placeholder: 'Your business name' }), field('Address', 'seller.address', { kind: 'textarea', rows: 3 })].concat(b1.open);
      out.push(fold('More details', 'from', b1.more.concat([grid(more), imageRow('Logo', 'logo', 'logoRatio', 'docs-logo'), btn('btn btn-sm btn-ghost pdm-remember', 'Remember these details on this device', rememberMe, { 'data-le-help': 'docs-remember' })]), 'Contact, more registration numbers and logo'));
      return out;
    };
    if (doc.seller && doc.seller.name && !st.editSeller && !isSample('seller')) {
      var card = h('div', 'pdm-who', null, { 'data-le-help': 'docs-from-card' });
      card.appendChild(h('div', 'pdm-who-logo', doc.logo ? '<img alt="" src="' + esc(doc.logo) + '">' : '<span>' + esc(initialsOf(doc.seller.name)) + '</span>'));
      var idl = C.ids.slice(0, 1).map(function (id) { return doc.seller[id[0]] ? id[1] + ' ' + doc.seller[id[0]] : ''; }).filter(Boolean).join(' · ');
      card.appendChild(h('div', 'pdm-who-text', '<strong>' + esc(doc.seller.name) + '</strong><small>' + esc([String(doc.seller.address || '').split(/\n/)[0], idl].filter(Boolean).join(' · ') || 'Your business') + '</small>'));
      card.appendChild(btn('btn btn-sm btn-ghost', 'Edit', function () { st.editSeller = true; renderForm(); }, { 'data-act': 'edit-seller' }));
      s1.appendChild(card);
      if (C.ids.length && !doc.seller[C.ids[0][0]] && need('seller.ids') === 'required') s1.appendChild(field(C.ids[0][1], 'seller.' + C.ids[0][0], { idKey: C.ids[0][0], help: 'docs-id-' + C.ids[0][0] }));
      if (profileSwitcher(s1)) { /* mounted */ }
    } else add(s1, sellerFields());
    var ab = otherCountry(); if (ab) s1.appendChild(ab);
    main.appendChild(s1);

    /* to */
    if (K.items !== 'payslip' && K.items !== 'expense') {
      var toTitle = { quote: 'Prepared for', estimate: 'Prepared for', receipt: 'Received from', 'purchase-order': 'Supplier', 'delivery-note': 'Consignee', 'packing-list': 'Consignee', statement: 'Customer', timesheet: 'Client', letter: 'Recipient', 'credit-note': 'Customer' }[doc.kind] || 'Bill to';
      var s2 = section(toTitle, null, 'docs-to');
      var clients = D.store.clients().filter(function (c) { return !c.country || c.country === doc.country; });
      var nameF = field('Name', 'buyer.name', { list: clients.length ? 'pdm-clients' : null });
      if (clients.length) {
        var dl = h('datalist', null, null, { id: 'pdm-clients' });
        clients.forEach(function (c) { dl.appendChild(h('option', null, null, { value: c.name })); });
        nameF.appendChild(dl);
        $('input', nameF).addEventListener('change', function (e) {
          var c = clients.filter(function (x) { return x.name === e.target.value; })[0];
          if (c) { var b = {}; Object.keys(c).forEach(function (k) { if (k !== 'id' && k !== 'country') b[k] = c[k]; }); st.doc.buyer = b; if (doc.country === 'IN' && b.state && st.doc.tax) st.doc.tax.pos = b.state; changed(true); }
        });
      }
      s2.appendChild(nameF);
      if (doc.kind !== 'timesheet') {
        var bids = [];
        if (doc.country === 'IN') { bids.push(['buyer.taxId', field('GSTIN', 'buyer.gstin', { idKey: 'gstin', help: 'docs-id-gstin' })]); bids.push(['buyer.state', field('State', 'buyer.state', { kind: 'select', options: stateOptions(), structural: true })]); }
        else if (C.buyerId && doc.kind !== 'letter') bids.push(['buyer.taxId', field(C.buyerId, 'buyer.vat')]);
        var b2 = bucket([['buyer.address', field('Address', 'buyer.address', { kind: 'textarea', rows: 3 })]].concat(bids).concat([
          ['buyer.contact', field('Contact person', 'buyer.contact')], ['buyer.contact', field('Email', 'buyer.email', { kind: 'email' })],
          ['shipTo', grid([field('Ship to: name', 'shipTo.name'), field('Ship to: address', 'shipTo.address', { kind: 'textarea', rows: 2 })])]]));
        add(s2, b2.open);
        add(s2, fold('More details', 'to', b2.more, 'Tax number, contact and delivery address'));
      }
      main.appendChild(s2);
    }

    /* people */
    if (K.items === 'payslip' || K.items === 'expense' || K.items === 'time') {
      var sp = section(K.items === 'payslip' ? 'Employee' : K.items === 'time' ? 'Worker' : 'Employee', null, 'docs-employee');
      var pe = [field('Name', 'employee.name'), field(K.items === 'payslip' ? 'Employee ID' : 'Department', K.items === 'payslip' ? 'employee.id' : 'employee.department')];
      if (K.items === 'payslip') { pe.push(field('Designation', 'employee.title')); pe.push(field('Department', 'employee.department')); }
      add(sp, grid(pe));
      if (K.items === 'payslip') {
        var extra = doc.country === 'IN' ? [['pan', 'PAN'], ['uan', 'UAN']] : doc.country === 'GB' ? [['ni', 'NI number'], ['taxCode', 'Tax code']] : [];
        add(sp, fold('More details', 'employee', [grid(extra.map(function (x) { return field(x[1], 'employee.' + x[0]); }).concat([field('Bank account', 'employee.bank'), field('Days paid', 'employee.days', { inputmode: 'decimal' })]))], 'Ids, bank and days paid'));
      }
      main.appendChild(sp);
    }

    /* details */
    var s3 = section('Details', null, 'docs-details');
    var det = [[null, field('Number', 'number', { help: 'docs-number', onChange: drawTitle })], [null, field('Date', 'date', { kind: 'date' })]];
    det.push(['due', field('Due date', 'due', { kind: 'date', help: 'docs-due' })]);
    det.push(['valid', field('Valid until', 'valid', { kind: 'date' })]);
    det.push(['deliveryDate', field('Delivery date', 'deliveryDate', { kind: 'date' })]);
    det.push(['supplyDate', field(doc.country === 'GB' ? 'Tax point (date of supply)' : 'Date of supply', 'supplyDate', { kind: 'date', help: 'docs-supply' })]);
    if (doc.kind === 'credit-note') { det.push([null, field('Original invoice no.', 'original')]); det.push([null, field('Original invoice date', 'originalDate', { kind: 'date' })]); }
    if (K.items === 'payslip') { det.push([null, field('Pay period', 'period', { kind: 'month' })]); det.push([null, field('Pay date', 'payDate', { kind: 'date' })]); }
    if (K.items === 'expense' || K.items === 'time') { det.push([null, field('Period', 'period', { placeholder: 'e.g. 3–7 November' })]); det.push([null, field(K.items === 'time' ? 'Project' : 'Purpose', 'purpose')]); }
    if (K.items === 'statement') { det.push([null, field('Period from', 'periodFrom', { kind: 'date' })]); det.push([null, field('Opening balance', 'opening', { inputmode: 'decimal' })]); }
    det.push(['placeOfSupply', field('Place of supply', 'tax.pos', { kind: 'select', options: stateOptions(), structural: true, help: 'docs-pos' })]);
    det.push(['province', C.tax.scheme === 'ca' ? field('Province of supply', 'tax.province', { kind: 'select', options: Object.keys(D.CA_PROVINCES).map(function (k) { return [k, D.CA_PROVINCES[k].name + ' (' + D.CA_PROVINCES[k].parts.map(function (p) { return p[0] + ' ' + p[1] + '%'; }).join(' + ') + ')']; }), structural: true, help: 'docs-province' }) : null]);
    det.push(['reference', field('Reference / your order no.', 'reference')]);
    det.push(['pattern', field('Number pattern', '__pattern', { help: 'docs-pattern', hint: 'Tokens: {YYYY} {YY} {MM} {FY} and {####} for the sequence. Each year (or financial year) counts from 1.' })]);
    var curOpts = Object.keys(D.CURRENCIES).map(function (k) { return [k, k + ' · ' + D.CURRENCIES[k].name]; });
    det.push(['currency', field('Currency', 'currency', { kind: 'select', options: curOpts, structural: true, help: 'docs-currency' })]);
    det.push(['fx', field('Exchange rate: 1 ' + doc.currency + ' = ? ' + C.cur, 'fxRate', { inputmode: 'decimal', help: 'docs-fx' })]);
    det.push(['irn', field('IRN (if you e-invoice on the IRP)', 'irn')]);
    if (doc.kind === 'credit-note') det.push([null, field('Reason', 'reason', { placeholder: 'e.g. Returned goods, price correction' })]);
    if (K.items === 'packing' || K.items === 'delivery') {
      det.push([null, field('Carrier', 'ship.carrier')]);
      if (K.items === 'delivery') { det.push(['reference', field('Vehicle no.', 'ship.vehicle')]); det.push(['reference', field('Purpose', 'ship.purpose', { placeholder: doc.country === 'IN' ? 'Job work, supply on approval, branch transfer…' : '' })]); }
      else { det.push([null, field('Mode', 'ship.mode', { placeholder: 'Sea, air, road' })]); det.push(['reference', field('Port of loading', 'ship.from')]); det.push(['reference', field('Port of discharge', 'ship.to')]); det.push(['reference', field('Incoterms', 'ship.incoterms', { placeholder: 'FOB, CIF, DAP…' })]); }
    }
    var b3 = bucket(det);
    add(s3, grid(b3.open));
    var fdet = fold('More details', 'details', [grid(b3.more)], 'Reference, numbering, currency and dates');
    add(s3, fdet);
    main.appendChild(s3);
    var pat = $('[data-path="__pattern"]', s3);
    if (pat) {
      pat.value = D.store.pattern(doc.kind);
      pat.addEventListener('change', function () { D.store.pattern(doc.kind, pat.value); st.doc.number = D.store.peekNumber(doc.kind, st.doc.date); changed(true); });
    }

    /* lines */
    if (K.items !== 'none') main.appendChild(linesSection());

    /* money */
    if (K.items === 'sale') main.appendChild(moneySection());
    if (K.items === 'expense') { var se = section('Advance'); se.appendChild(field('Advance already received', 'advance', { inputmode: 'decimal' })); main.appendChild(se); }
    if (K.items === 'time') { var stt = section('Billing'); stt.appendChild(field('Hourly rate (leave empty for hours only)', 'rate', { inputmode: 'decimal' })); main.appendChild(stt); }

    if (doc.kind === 'letter') {
      var sl = section('Letter', null, 'docs-letter');
      sl.appendChild(field('Subject', 'letter.subject'));
      sl.appendChild(field('Salutation', 'letter.salutation', { placeholder: 'Dear Ms Reyes' }));
      sl.appendChild(field('Letter', 'letter.body', { kind: 'textarea', rows: 10, hint: 'Leave an empty line between paragraphs.' }));
      add(sl, grid([field('Closing', 'letter.closing'), field('Your reference', 'letter.yourRef'), field('Enclosures', 'letter.enclosures')]));
      main.appendChild(sl);
    }

    /* notes, payment, signature */
    var s5 = section(doc.kind === 'letter' ? 'Signature' : 'Payment, notes and signature', null, 'docs-notes');
    var b5 = bucket([
      ['payment', doc.kind !== 'letter' && (K.items === 'sale' || K.items === 'statement') ? field('Payment details', 'payment', { kind: 'textarea', rows: 3, placeholder: doc.country === 'IN' ? 'Bank, account no., IFSC, UPI id' : 'Bank, account, IBAN or sort code' }) : null],
      ['payQr', doc.kind !== 'letter' ? payForm(doc) : null],
      ['sign', grid([field('Signed by', 'sign.name'), field('Title', 'sign.title', { placeholder: doc.country === 'IN' ? 'Authorised signatory' : 'Director' })])],
      ['notes', doc.kind !== 'letter' ? field('Notes', 'notes', { kind: 'textarea', rows: 2 }) : null],
      ['terms', K.items === 'sale' ? field('Terms and conditions', 'terms_text', { kind: 'textarea', rows: 4 }) : null],
      ['signature', imageRow('Signature', 'signature', 'signRatio', 'docs-signature')],
      ['footer', field('Footer line', 'footer', { placeholder: 'Shown at the foot of every page' })]
    ]);
    add(s5, b5.open);
    add(s5, fold('More details', 'sign', b5.more, 'Notes, terms, signature image and footer'));
    main.appendChild(s5);
    if (need('einvoice') !== 'hidden') { var ei = einvoiceSection(doc); if (ei) main.appendChild(ei); }
    finish(main, scroll);
  }
  var MEDIA_OPTIONS = [['', 'The design’s own'], ['none', 'None (plain colour)'], ['stock:texture-paper-marble#0', 'White marble'], ['stock:texture-paper-marble#1', 'Black and gold marble'], ['stock:texture-paper-marble#2', 'Cotton paper'],
    ['stock:texture-paper-marble#4', 'Green onyx'], ['stock:texture-paper-marble#8', 'Terrazzo'], ['stock:texture-paper-marble#11', 'Emerald velvet'], ['stock:luxury-backdrop#10', 'Ivory silk'],
    ['stock:abstract-gradient#3', 'Champagne waves'], ['stock:abstract-gradient#9', 'Midnight to teal'], ['stock:abstract-gradient#11', 'Navy and gold marbling'], ['stock:architecture#3', 'Terracotta arch'], ['stock:nature-botanical#1', 'Monstera shadow']];
  function initialsOf(name) { return String(name || '').replace(/\(.*?\)/g, '').split(/\s+/).filter(function (w) { return /^[A-Za-z0-9À-￿]/.test(w) && !/^(pvt|ltd|llc|inc|gmbh|llp|the|and|&)$/i.test(w); }).slice(0, 2).map(function (w) { return Array.from(w)[0]; }).join('').toUpperCase() || '·'; }
  /* the shared profile switcher (several businesses), when le-profile.js offers one */
  function profileSwitcher(parent) {
    if (!LE.profile || typeof LE.profile.mountSwitcher !== 'function') return false;
    var list = []; try { list = LE.profile.list ? LE.profile.list() || [] : []; } catch (e) { list = []; }
    if (list.length < 2) return false;
    var box = h('div', 'pdm-switcher', null, { 'data-le-help': 'docs-profile-switch' });
    parent.appendChild(box);
    try { LE.profile.mountSwitcher(box, { onChange: function () { refill(); } }); } catch (e) { box.remove(); return false; }
    return true;
  }
  /* The active business changed: take its details into this document. A business in another country than the document's
     is not mixed in: the person is asked first, in plain words (otherCountry). */
  function business() { var p = null; try { p = LE.profile && LE.profile.get ? LE.profile.get() : null; } catch (e) { p = null; } return p && (p.legal || p.name) ? p : null; }
  function refill() {
    if (!st) return;
    var p = business();
    st.abroad = p && p.country && p.country !== st.doc.country && D.COUNTRIES[p.country] ? p.country : '';
    if (st.abroad) { renderForm(); return; }
    var fresh = D.blank(st.doc.kind, st.doc.country);
    if (fresh.seller && fresh.seller.name) takeSeller(st.doc, fresh); else if (p) hereAnyway(p);
    changed(true);
  }
  /* the name, address and contact of a business from elsewhere, on this country's document; its tax numbers belong to
     its own country and stay out */
  function hereAnyway(p) {
    var t = LE.profile.toSeller(p), s = {};
    ['name', 'address', 'email', 'phone', 'website'].forEach(function (k) { if (t.seller[k]) s[k] = t.seller[k]; });
    takeSeller(st.doc, { seller: s, logo: t.logo || '', signature: t.signature || '', accent: t.accent || '', payQr: null });
  }
  function inCountry(c) { var n = (D.COUNTRIES[c] || {}).name || c; return /^(United|Netherlands)/.test(n) ? 'the ' + n : n; }
  function otherCountry() {
    var p = business(), c = st.abroad;
    if (!c || !p || p.country !== c) return null;
    var t = D.kindTitle(st.doc.kind, st.doc.country).toLowerCase(), here = st.doc.country;
    var box = h('div', 'pdm-abroad', null, { role: 'status', 'data-le-help': 'docs-from' });
    box.appendChild(h('p', null, '<strong>' + esc(p.name || p.legal) + '</strong> is in ' + esc(inCountry(c)) + ', and this ' + esc(t) + ' is made for ' + esc(inCountry(here)) + '. Switch it, so the tax, the currency and the paper are right?'));
    var row = h('div', 'pdm-abroad-acts');
    row.appendChild(btn('btn btn-primary', 'Switch to ' + esc(D.COUNTRIES[c].name), function () { st.abroad = ''; toCountry(c); }, { 'data-act': 'abroad-switch' }));
    row.appendChild(btn('btn', 'Keep ' + esc(D.COUNTRIES[here].name), function () { st.abroad = ''; hereAnyway(p); changed(true); }, { 'data-act': 'abroad-keep' }));
    box.appendChild(row);
    return box;
  }
  /* The open document made for another country. While it is still the sample, that country's own sample takes its place,
     with the person's business on it; else what was typed is carried over (switchCountry). */
  function toCountry(c) {
    var old = st.doc, left = D.sampleParts(old).map(function (p) { return p.id; }), fresh = st.fresh && !old.issuedAt && old.smp && ['buyer', 'lines', 'employee', 'rent', 'letter'].every(function (x) { return left.indexOf(x) >= 0 || !D.sampleParts(D.sample(old.kind, old.country)).some(function (p) { return p.id === x; }); });
    if (fresh && D.kindsFor(c).indexOf(old.kind) >= 0) {
      D.store.prefs({ country: c });
      var nd = D.prefill(old.kind, c).doc;
      nd.id = old.id; nd.design = old.design;
      st.doc = nd; trackKinds(false, false); changed(true);
    } else switchCountry(c);
    var C = D.COUNTRIES[c];
    say('Now made for ' + inCountry(c) + ': ' + (C.tax && C.tax.scheme !== 'none' && C.tax.label ? C.tax.label + ', ' : '') + D.CURRENCIES[st.doc.currency].name + ' and ' + (st.doc.paper === 'Letter' ? 'US Letter' : 'A4') + ' paper.', 4500);
  }
  /* the business of `fresh` in this document, with its own payment code; its details are the person's, not sample ones */
  function takeSeller(doc, fresh) {
    ['seller', 'logo', 'logoRatio', 'signature', 'signRatio', 'accent'].forEach(function (k) { doc[k] = fresh[k]; });
    if (fresh.payQr) doc.payQr = fresh.payQr;
    if (fresh.seller && fresh.seller.name) (doc.mine = doc.mine || {}).seller = true;
  }

  /* ---------- payment code (le-docs-pay.js): UPI in India, EPC QR for SEPA transfers, Pix in Brazil ---------- */
  var PAY_KINDS = { 'tax-invoice': 1, invoice: 1, proforma: 1, quote: 1, estimate: 1 };
  var PAY_METHOD = { IN: 'upi', DE: 'epc', FR: 'epc', NL: 'epc', BR: 'pix' };
  function payForm(doc) {
    var m = PAY_METHOD[doc.country];
    if (!m || !PAY_KINDS[doc.kind]) return null;
    if (!doc.payQr) doc.payQr = {};
    var title = m === 'upi' ? 'Print a UPI payment code' : m === 'epc' ? 'Print a bank-transfer QR code (EPC)' : 'Print a Pix code';
    var box = h('div', 'pdm-paycode' + (doc.payQr.on ? ' is-on' : ''));
    box.appendChild(check(title, 'payQr.on', { help: 'docs-paycode', structural: true }));
    if (!doc.payQr.on) { box.appendChild(h('p', 'pdm-hint', esc(m === 'upi' ? 'Customers scan it with any UPI app; the amount and invoice number are filled in for them.' : m === 'epc' ? 'Customers scan it with their banking app; IBAN, amount and invoice number are filled in.' : 'Customers scan or paste it in their bank app; the amount is filled in.'))); return box; }
    var f = [];
    if (m === 'upi') f.push(field('UPI ID', 'payQr.upi', { placeholder: 'shopname@okbank', help: 'docs-paycode-id' }));
    if (m === 'epc') { f.push(field('IBAN', 'payQr.iban', { placeholder: doc.country + '00 0000 0000 0000 0000 00', help: 'docs-paycode-id' })); f.push(field('BIC (optional)', 'payQr.bic', { placeholder: 'ABCDDEFFXXX' })); }
    if (m === 'pix') { f.push(field('Pix key', 'payQr.pixKey', { placeholder: 'CNPJ, e-mail, +55… or random key', help: 'docs-paycode-id' })); f.push(field('City', 'payQr.city', { placeholder: 'Sao Paulo' })); }
    f.push(field('Name on the account', 'payQr.name', { placeholder: (doc.seller && doc.seller.name) || 'Your business name' }));
    box.appendChild(grid(f));
    box.appendChild(h('p', 'pdm-hint', esc((m === 'upi' ? 'Use the UPI ID your bank or UPI app shows. ' : '') + 'The code holds the amount due and the document number, and is test-scanned before you download.')));
    return box;
  }

  /* ---------- e-invoice files (le-docs-einvoice.js, loaded on demand) ---------- */
  function einvoiceFormats(doc) {
    var k = doc.kind, c = doc.country, out = [];
    if ((c === 'DE' || c === 'FR' || c === 'NL') && (k === 'invoice' || k === 'tax-invoice' || k === 'credit-note')) out.push('facturx');
    if (c === 'DE' && (k === 'invoice' || k === 'tax-invoice')) out.push('xrechnung');
    if (c === 'IN' && (k === 'tax-invoice' || k === 'credit-note')) out.push('irp');
    return out;
  }
  var EINV = {
    facturx: ['Factur-X / ZUGFeRD PDF', 'docs-einv-facturx', 'A PDF/A-3 with the invoice data inside (EN 16931). Opens like any PDF; accounting software reads the data.'],
    xrechnung: ['XRechnung XML', 'docs-einv-xrechnung', 'For German public-sector buyers and portals. Needs the buyer reference (Leitweg-ID).'],
    irp: ['GST e-invoice JSON (for the IRP)', 'docs-einv-irp', 'For businesses that must e-invoice: upload this file on the e-invoice portal (IRP) or through your GSP. The portal returns the IRN and the signed QR code.']
  };
  function einvoiceSection(doc) {
    var fm = einvoiceFormats(doc);
    if (!fm.length) return null;
    var s = section('E-invoice files', 'optional', 'docs-einvoice');
    s.classList.add('pdm-einv');
    s.appendChild(h('p', 'pdm-note', esc('Made on this device from the figures above. Nothing is sent, uploaded or registered: you send or upload the file yourself.')));
    if (fm.indexOf('xrechnung') >= 0 || fm.indexOf('facturx') >= 0) s.appendChild(grid([field('Buyer reference (Leitweg-ID)', 'buyerRef', { help: 'docs-buyerref', placeholder: fm.indexOf('xrechnung') >= 0 ? '04011000-12345-67' : 'Optional' }), field('Buyer e-mail (electronic address)', 'buyer.email', { kind: 'email' })]));
    var list = h('div', 'pdm-einv-acts');
    fm.forEach(function (f) {
      var b = btn('pdm-einv-btn', ic('download') + '<span><strong>' + esc(EINV[f][0]) + '</strong><small>' + esc(EINV[f][2]) + '</small></span>', function () { sampleAsk('download').then(function (ok) { if (ok) exportEinvoice(f, b, false); }); }, { 'data-einv': f, 'data-le-help': EINV[f][1] });
      list.appendChild(b);
    });
    s.appendChild(list);
    s.appendChild(h('div', 'pdm-einv-out', '', { 'aria-live': 'polite' }));
    return s;
  }
  function exportEinvoice(fmt, b, force) {
    if (!st) return Promise.resolve(null);
    var doc = D.clone(st.doc), out = $('.pdm-einv-out', W);
    if (b) b.disabled = true;
    return R.einvoiceReady().then(function (E) {
      if (fmt === 'facturx') return E.facturx(doc).then(function (r) { return { name: r.name, blob: new Blob([r.bytes], { type: 'application/pdf' }), check: r.check, size: r.bytes.length }; });
      var r = E.build(fmt, doc);
      return { name: r.name, blob: new Blob([r.text], { type: r.mime }), check: r.check, size: r.text.length };
    }).then(function (r) {
      PS.docs3.lastEinvoice = { fmt: fmt, name: r.name, ok: r.check.ok, errors: r.check.errors.slice(0, 20), size: r.size };
      if (out) out.innerHTML = '';
      if (!r.check.ok && !force) {
        if (out) {
          out.appendChild(h('p', 'pdm-einv-msg is-warn', esc('Fix these first, so the file is accepted:')));
          var ul = h('ul', 'pdm-checks');
          r.check.errors.slice(0, 12).forEach(function (e) { ul.appendChild(h('li', 'pdm-chk is-miss', ic('alert') + '<span>' + esc(e) + '</span>')); });
          out.appendChild(ul);
          out.appendChild(btn('btn btn-sm btn-ghost', 'Download anyway', function () { exportEinvoice(fmt, null, true); }, { 'data-einv-force': fmt }));
        }
        return r;
      }
      if (global.IT && IT.download) IT.download(r.blob, r.name);
      if (out) out.appendChild(h('p', 'pdm-einv-msg', ic('check') + '<span>' + esc('Downloaded ' + r.name + (r.check.ok ? '. The structure and sums check out.' : '. It has problems, so a portal may refuse it.')) + '</span>'));
      say('Downloaded ' + r.name, 3000);
      return r;
    }).catch(function (e) {
      if (out) out.innerHTML = '<p class="pdm-einv-msg is-warn" role="alert">' + esc('The file could not be made: ' + (e && e.message ? e.message : e)) + '</p>';
    }).then(function (r) { if (b) b.disabled = false; return r; });
  }
  function finish(main, scroll) {
    main.appendChild(requirements());
    $('.pdm-body', W).scrollTop = scroll;
    if (global.LEHelp && LEHelp.scan) try { LEHelp.scan(main); } catch (e) {}
  }

  function rentForm(main) {
    var s = section('Rent', null, 'docs-rent');
    s.appendChild(grid([field('Tenant (you)', 'rent.tenant'), field('Landlord', 'rent.landlord', { onChange: function (v) { st.doc.seller = Object.assign({}, st.doc.seller, { name: v }); st.doc.sign = Object.assign({}, st.doc.sign, { name: v }); } }), field('Landlord PAN', 'rent.landlordPan', { idKey: 'pan', help: 'docs-id-pan' }), field('Monthly rent (₹)', 'rent.amount', { inputmode: 'decimal' })]));
    s.appendChild(field('Address of the rented home', 'rent.property', { kind: 'textarea', rows: 2 }));
    s.appendChild(grid([field('First month', 'rent.from', { kind: 'month' }), field('Number of months (one page each)', 'rent.months', { kind: 'select', options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (n) { return [String(n), String(n)]; }) }), field('Paid by', 'rent.mode', { placeholder: 'Bank transfer, UPI, cash, cheque' }), field('Receipt date', 'date', { kind: 'date' })]));
    main.appendChild(s);
    var s2 = section('Landlord’s signature');
    s2.appendChild(field('Signed by', 'sign.name'));
    s2.appendChild(imageRow('Signature', 'signature', 'signRatio', 'docs-signature'));
    main.appendChild(s2);
  }

  /* line items: a card per line (works the same on a phone) */
  var LINE_FIELDS = {
    sale: function (doc) {
      var C = D.COUNTRIES[doc.country], f = [['description', 'Description', 'wide'], ['qty', 'Qty', 'num'], ['unit', 'Unit', 'short'], ['price', 'Unit price', 'num']];
      if (doc.country === 'IN' || doc.items.some(function (x) { return x.code; })) f.splice(1, 0, ['code', doc.country === 'IN' ? 'HSN/SAC' : 'Item code', 'short']);
      var t = D.totals(doc);
      if (t.scheme === 'ca') f.push(['rate', 'Tax', 'sel', [['std', 'GST/HST + PST'], ['gst', 'GST/HST only'], ['0', 'Exempt']]]);
      else if (t.scheme !== 'none') f.push(['rate', (C.tax.label === 'Sales tax' ? 'Tax' : C.tax.label) + ' %', 'num', null, 'pdm-rates']);
      if (need('items.discount') === 'required' || (st && st.showDisc)) f.push(['discount', 'Discount', 'num', null, null, 'e.g. 10% or 25.00']);
      if (doc.country === 'JP') f.push(['reduced', 'Reduced rate ※', 'bool']);
      return f;
    },
    delivery: function (doc) { return [['description', 'Description', 'wide'], ['code', doc.country === 'IN' ? 'HSN' : 'Item code', 'short'], ['qty', 'Qty', 'num'], ['unit', 'Unit', 'short'], ['price', doc.country === 'IN' ? 'Value (optional)' : 'Value (optional)', 'num']]; },
    packing: function () { return [['description', 'Description', 'wide'], ['marks', 'Marks / box no.', 'short'], ['hs', 'HS code', 'short'], ['qty', 'Quantity', 'short'], ['packages', 'Packages', 'num'], ['net', 'Net kg', 'num'], ['gross', 'Gross kg', 'num'], ['dims', 'L×W×H cm', 'short']]; },
    statement: function () { return [['date', 'Date', 'date'], ['ref', 'Reference', 'short'], ['description', 'Description', 'wide'], ['debit', 'Invoiced', 'num'], ['credit', 'Paid', 'num']]; },
    expense: function () { return [['date', 'Date', 'date'], ['category', 'Category', 'short', null, 'pdm-cats'], ['description', 'Description', 'wide'], ['amount', 'Amount', 'num']]; },
    time: function () { return [['date', 'Date', 'date'], ['project', 'Task', 'wide'], ['hours', 'Hours', 'num'], ['rate', 'Rate (if different)', 'num']]; }
  };
  function blankLine(kind) {
    var today = D.isoToday();
    return { sale: { description: '', qty: '1', price: '' }, delivery: { description: '', qty: '1' }, packing: { description: '', packages: '1' }, statement: { date: today }, expense: { date: today, category: 'Travel' }, time: { date: today } }[kind] || {};
  }
  function linesSection() {
    var doc = st.doc, K = D.KINDS[doc.kind];
    if (K.items === 'payslip') {
      var sp = section('Earnings and deductions', 'Enter the figures from your payroll', 'docs-payslip');
      ['earnings', 'deductions'].forEach(function (list) {
        sp.appendChild(h('h4', 'pdm-sub', list === 'earnings' ? 'Earnings' : 'Deductions'));
        doc[list].forEach(function (row, i) {
          var r = h('div', 'pdm-pay');
          r.appendChild(lineInput(doc[list], i, 'label', 'Item', 'wide'));
          r.appendChild(lineInput(doc[list], i, 'amount', 'Amount', 'num'));
          r.appendChild(lineInput(doc[list], i, 'ytd', 'Year to date', 'num'));
          r.appendChild(btn('ps-ib pdm-x', ic('trash'), function () { doc[list].splice(i, 1); changed(true); }, { 'aria-label': 'Remove ' + (row.label || 'row') }));
          sp.appendChild(r);
        });
        sp.appendChild(btn('btn btn-sm pdm-add', ic('plus') + '<span>Add ' + (list === 'earnings' ? 'an earning' : 'a deduction') + '</span>', function () { doc[list].push({ label: '', amount: '' }); changed(true); }));
      });
      var pt = D.payslipTotals(doc);
      sp.appendChild(h('p', 'pdm-sum', 'Gross ' + esc(D.money(pt.gross, doc)) + ' · deductions ' + esc(D.money(pt.totalDeductions, doc)) + ' · <strong>net ' + esc(D.money(pt.net, doc)) + '</strong>'));
      return sp;
    }
    var s = section(K.items === 'statement' ? 'Transactions' : K.items === 'time' ? 'Hours' : K.items === 'expense' ? 'Expenses' : K.items === 'packing' ? 'Packages' : 'Lines', null, 'docs-lines');
    var fields = LINE_FIELDS[K.items](doc);
    var C = D.COUNTRIES[doc.country];
    if (C.tax.rates.length) { var dl = h('datalist', null, null, { id: 'pdm-rates' }); C.tax.rates.forEach(function (r) { dl.appendChild(h('option', null, null, { value: r })); }); s.appendChild(dl); }
    if (K.items === 'expense') { var dc = h('datalist', null, null, { id: 'pdm-cats' }); ['Travel', 'Meals', 'Lodging', 'Fuel and mileage', 'Supplies', 'Software', 'Phone and internet', 'Entertainment', 'Other'].forEach(function (r) { dc.appendChild(h('option', null, null, { value: r })); }); s.appendChild(dc); }
    var list = h('ol', 'pdm-lines');
    doc.items.forEach(function (it, i) {
      var li = h('li', 'pdm-line');
      var g = h('div', 'pdm-line-grid');
      fields.forEach(function (f) { g.appendChild(lineInput(doc.items, i, f[0], f[1], f[2], f[3], f[4], f[5])); });
      li.appendChild(g);
      var acts = h('div', 'pdm-line-acts');
      acts.appendChild(h('span', 'pdm-line-no', String(i + 1)));
      if (i > 0) acts.appendChild(btn('ps-ib', ic('up'), function () { var a = doc.items; var t = a[i - 1]; a[i - 1] = a[i]; a[i] = t; changed(true); }, { 'aria-label': 'Move line ' + (i + 1) + ' up' }));
      acts.appendChild(btn('ps-ib', ic('copy'), function () { doc.items.splice(i + 1, 0, Object.assign({}, doc.items[i])); changed(true); }, { 'aria-label': 'Duplicate line ' + (i + 1) }));
      if (doc.items.length > 1) acts.appendChild(btn('ps-ib', ic('trash'), function () { doc.items.splice(i, 1); changed(true); }, { 'aria-label': 'Remove line ' + (i + 1) }));
      li.appendChild(acts);
      list.appendChild(li);
    });
    s.appendChild(list);
    var terms = lineTerms(doc, K); if (terms) s.appendChild(terms);
    var la = h('div', 'pdm-line-tools');
    la.appendChild(btn('btn btn-sm pdm-add', ic('plus') + '<span>Add a line</span>', function () { if (doc.items.length >= 300) return; doc.items.push(blankLine(K.items)); changed(true); setTimeout(function () { var all = $$('.pdm-line', W); var last = all[all.length - 1]; if (last) { var inp = $('input,select', last); if (inp) inp.focus(); } }, 30); }, { 'data-act': 'add-line' }));
    if (K.items === 'sale' && need('items.discount') === 'suggested') la.appendChild(btn('btn btn-sm btn-ghost', st.showDisc ? 'Hide line discounts' : 'Line discounts', function () { st.showDisc = !st.showDisc; renderForm(); }, { 'data-act': 'line-disc', 'data-le-help': 'docs-line-discount', 'aria-pressed': String(!!st.showDisc) }));
    s.appendChild(la);
    return s;
  }
  function lineInput(arr, i, key, label, kind, options, list, ph) {
    var id = 'pdm-f' + (++fid);
    var wrap = h('div', 'pdm-field pdm-lf pdm-lf-' + (kind || 'text'));
    if (kind === 'bool') {
      var cb = h('input', null, null, { id: id, type: 'checkbox' });
      cb.checked = !!arr[i][key];
      cb.addEventListener('change', function () { arr[i][key] = cb.checked; changed(); });
      var w2 = h('div', 'pdm-check pdm-lf');
      w2.appendChild(cb); w2.appendChild(h('label', null, esc(label), { for: id }));
      return w2;
    }
    wrap.appendChild(h('label', null, esc(label), { for: id }));
    var el;
    if (kind === 'sel') { el = h('select', 'input', null, { id: id }); options.forEach(function (o) { el.appendChild(h('option', null, esc(o[1]), { value: o[0] })); }); el.value = arr[i][key] || options[0][0]; }
    else if (kind === 'wide') { el = h('textarea', 'input pdm-ta pdm-desc', null, { id: id, rows: '1' }); el.value = arr[i][key] || ''; }
    else { el = h('input', 'input', null, { id: id, type: kind === 'date' ? 'date' : 'text', autocomplete: 'off' }); el.value = arr[i][key] == null ? '' : arr[i][key]; if (kind === 'num') el.setAttribute('inputmode', 'decimal'); if (list) el.setAttribute('list', list); }
    if (ph) el.placeholder = ph;
    el.setAttribute('data-line', i); el.setAttribute('data-key', key);
    el.addEventListener(kind === 'sel' ? 'change' : 'input', function () { arr[i][key] = el.value; D.typedLine(arr[i], key, el.value); changed(); });
    wrap.appendChild(el);
    return wrap;
  }

  function moneySection() {
    var doc = st.doc, C = D.COUNTRIES[doc.country];
    var t = D.totals(doc);
    var s = section('Totals and tax', null, 'docs-totals');
    var bm = bucket([['discount', field('Discount on the total', 'discount', { placeholder: 'e.g. 5% or 100.00', inputmode: 'decimal', help: 'docs-discount' })], ['shipping', field('Shipping', 'shipping', { inputmode: 'decimal' })],
      ['paid', field('Already paid', 'paid', { inputmode: 'decimal' })]]);
    add(s, grid(bm.open));
    add(s, fold('More details', 'money', [grid(bm.more)], 'Discount, shipping and part payments', !!(doc.discount || doc.shipping || doc.paid)));
    var adv = [];
    if (t.scheme !== 'none' && t.scheme !== 'ca') adv.push(check('Prices include ' + C.tax.label, 'tax.inclusive', { help: 'docs-inclusive' }));
    if (C.rc || doc.country === 'IN') adv.push(check(doc.country === 'IN' ? 'Tax payable on reverse charge' : 'Reverse charge (customer accounts for VAT)', 'tax.reverseCharge', { help: 'docs-rc', structural: true }));
    var reasons = [['', 'Normal']];
    if (C.eu) reasons.push(['ic', 'Intra-EU supply of goods (exempt)']);
    if (C.small) reasons.push(['small', 'Small business, no VAT (' + C.small + ')']);
    if (t.scheme !== 'none') { reasons.push(['export', 'Export']); reasons.push(['exempt', 'Exempt supply']); }
    if (reasons.length > 1) adv.push(field('Tax treatment', 'tax.reason', { kind: 'select', options: reasons, structural: true, help: 'docs-reason' }));
    if (doc.tax && doc.tax.reason === 'exempt') adv.push(field('Exemption wording', 'tax.reasonText', { placeholder: 'e.g. Exempt under Schedule 9' }));
    if (t.scheme !== 'none') adv.push(field('Tax rounding', 'tax.rounding', { kind: 'select', options: [['', 'Country default'], ['half', 'Nearest'], ['down', 'Down'], ['up', 'Up']], help: 'docs-rounding' }));
    if (t.scheme !== 'none') adv.push(field('Shipping tax rate %', 'shippingRate', { inputmode: 'decimal', placeholder: 'Highest line rate' }));
    adv.push(check('Round the total to a whole ' + (doc.currency === 'INR' ? 'rupee' : 'unit'), 'roundTotal', { help: 'docs-roundtotal' }));
    adv.push(check('Show the amount in words', 'words', { help: 'docs-words' }));
    if (C.tax.scheme === 'none') adv.unshift(check('Add tax lines', 'tax.on', { structural: true, help: 'docs-taxon' }));
    if (need('taxOptions') !== 'hidden') add(s, fold('Tax options', 'tax', adv, 'Inclusive prices, reverse charge, rounding, words'));
    s.appendChild(h('div', 'pdm-sum', totalsSummary(doc)));
    return s;
  }
  function totalsSummary(doc) {
    var t = D.totals(doc), out = [];
    out.push('<span>Subtotal <b>' + esc(D.money(t.subtotal, doc)) + '</b></span>');
    t.groups.forEach(function (g) { if (g.amount || t.groups.length > 1) out.push('<span>' + esc(g.label + ' ' + D.formatRate(g.rate)) + ' <b>' + esc(D.money(g.amount, doc)) + '</b></span>'); });
    out.push('<span class="pdm-sum-total">Total <b>' + esc(D.money(t.total, doc)) + '</b></span>');
    if (t.errors.length) out.push('<span class="pdm-sum-err">' + t.errors.length + ' amount' + (t.errors.length > 1 ? 's' : '') + ' could not be read</span>');
    return out.join('');
  }

  /* What is still missing, as plain to-do items. Each names the field it sits in (a path, or "items:key" for the lines). */
  var TODO = {
    items: ['Add a description to every line', 'items:description'], seller: ['Add your business name', 'seller.name'], number: ['Add a document number', 'number'],
    date: ['Add the date of issue', 'date'], sellerAddress: ['Add your address', 'seller.address'], buyer: ['Add the customer’s name', 'buyer.name'],
    buyerAddress: ['Add the customer’s address', 'buyer.address'], gstin: ['Add your GSTIN', 'seller.gstin'], hsn: ['Add an HSN or SAC code to every line', 'items:code'],
    pos: ['Choose the place of supply', 'tax.pos'], vat: ['Add your VAT number', 'seller.vat'], supply: ['Add the date of supply', 'supplyDate'], abn: ['Add your ABN', 'seller.abn'],
    bn: ['Add your GST/HST number', 'seller.bn'], trn: ['Add your TRN', 'seller.trn'], gstReg: ['Add your GST registration number', 'seller.gstReg'], jpReg: ['Add your registration number', 'seller.jpReg'],
    tenant: ['Add the tenant’s name', 'rent.tenant'], property: ['Add the address of the rented home', 'rent.property'], rentAmount: ['Add the monthly rent', 'rent.amount'],
    landlordPan: ['Add the landlord’s PAN', 'rent.landlordPan'], original: ['Add the number of the invoice it corrects', 'original'], fx: ['Add an exchange rate', 'fxRate']
  };
  function todoOf(c) {
    var t = TODO[c.id];
    if (t) return { text: t[0], at: t[1] };
    var x = String(c.text || '');
    return { text: /^(Your|The|A|An)\s/.test(x) ? 'Add ' + x.charAt(0).toLowerCase() + x.slice(1) : x, at: c.at || '' };
  }
  function allChecks(doc) {
    var c = D.store.numberTaken(doc);
    return D.check(doc).concat(c ? [{ id: 'numberTaken', ok: false, level: 'need', at: 'number', text: clashText(c) + ' Use ' + c.next + '?' }] : [], LE.docsPay ? LE.docsPay.check(doc) : []);
  }
  /* Take the person to the field: the full form opens first when the guided one is showing. */
  function goToField(at) {
    if (!st || !at) return;
    function find() {
      var m = /^items:(\w+)$/.exec(at), els, n = /^(items|earnings|deductions)\.(\d+)(?:\.(\w+))?$/.exec(at);
      if (n) { els = $$((n[1] === 'items' ? '.pdm-line' : '.pdm-pay') + ' [data-line="' + n[2] + '"]' + (n[3] ? '[data-key="' + n[3] + '"]' : ''), W); return els[n[1] === 'deductions' ? els.length - 1 : 0]; }
      if (m) { els = $$('.pdm-line [data-key="' + m[1] + '"]', W); return els.filter(function (e) { return !String(e.value || '').trim(); })[0] || els[0]; }
      return $('[data-path="' + at.replace(/"/g, '') + '"]', W);
    }
    if (st.mode === 'wizard') setMode('full');
    setTimeout(function () {
      var el = find();
      if (!el) return;
      for (var p = el.parentNode; p && p !== W; p = p.parentNode) if (p.tagName === 'DETAILS') p.open = true;
      el.scrollIntoView({ block: 'center' });
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }, 40);
  }
  /* "Almost ready, N things missing" with a to-do item per missing need; null when nothing is missing. Download stays allowed. */
  function todoBlock(checks, noHeading) {
    var miss = checks.filter(function (c) { return !c.ok && c.level === 'need'; });
    if (!miss.length) return null;
    var box = h('div', 'pdm-todo', null, { 'data-todo': String(miss.length) });
    if (!noHeading) box.appendChild(h('h4', 'pdm-todo-h', 'Almost ready, ' + miss.length + (miss.length === 1 ? ' thing' : ' things') + ' missing'));
    var ul = h('ul', 'pdm-checks pdm-todo-list');
    miss.forEach(function (c) {
      var t = todoOf(c), li = h('li', 'pdm-chk is-miss');
      li.setAttribute('data-check', c.id);
      li.insertAdjacentHTML('beforeend', ic('alert'));
      if (t.at) li.appendChild(btn('pdm-todo-go', esc(t.text), function () { goToField(t.at); }, { 'data-go': t.at }));
      else li.appendChild(h('span', null, esc(t.text)));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    box.appendChild(h('p', 'pdm-todo-note', 'You can still download it as it is.'));
    return box;
  }
  function requirements() {
    var doc = st.doc, all = allChecks(doc);
    var s = section('Check before you send', null, 'docs-check');
    s.classList.add('pdm-req');
    var todo = todoBlock(all);
    if (todo) s.appendChild(todo);
    var list = h('ul', 'pdm-checks');
    all.forEach(function (c) {
      var li = h('li', 'pdm-chk ' + (c.ok ? 'is-ok' : c.level === 'need' ? 'is-miss' : 'is-tip'), (c.ok ? ic('check') : ic('alert')) + '<span>' + esc(c.text) + '</span>');
      li.setAttribute('data-check', c.id);
      list.appendChild(li);
    });
    s.appendChild(list);
    D.notes(doc.country, doc.kind).forEach(function (n) { s.appendChild(h('p', 'pdm-note', esc(n))); });
    return s;
  }
  function refreshLive() {
    var req = $('.pdm-req', W);
    if (req) req.parentNode.replaceChild(requirements(), req);
    $$('[data-path="number"]', W).forEach(function (el) { drawClash(el.parentNode); });
    var sum = $('.pdm-sec[data-le-help="docs-totals"] .pdm-sum', W);
    if (sum) sum.innerHTML = totalsSummary(st.doc);
    var ps = $('.pdm-sec[data-le-help="docs-payslip"] .pdm-sum', W);
    if (ps) { var pt = D.payslipTotals(st.doc); ps.innerHTML = 'Gross ' + esc(D.money(pt.gross, st.doc)) + ' · deductions ' + esc(D.money(pt.totalDeductions, st.doc)) + ' · <strong>net ' + esc(D.money(pt.net, st.doc)) + '</strong>'; }
  }

  /* images: logo and the person's own signature or stamp */
  function shrink(file, max) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = d.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var x = c.getContext('2d');
        x.drawImage(img, 0, 0, c.width, c.height);
        var png = c.toDataURL('image/png');
        if (png.length > 900000) png = c.toDataURL('image/jpeg', 0.88);
        resolve({ src: png, ratio: c.width / c.height });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
      img.src = url;
    });
  }
  function imageRow(label, key, ratioKey, help) {
    var row = h('div', 'pdm-img', null, { 'data-le-help': help });
    var has = st.doc[key];
    row.appendChild(h('div', 'pdm-img-box', has ? '<img alt="" src="' + esc(st.doc[key]) + '">' : ic('image')));
    var acts = h('div', 'pdm-img-acts');
    acts.appendChild(btn('btn btn-sm', has ? 'Replace ' + label.toLowerCase() : 'Add ' + label.toLowerCase(), function () {
      PS.pickFiles('image/png,image/jpeg,image/webp', false).then(function (files) {
        if (!files || !files.length) return;
        return shrink(files[0], key === 'logo' ? 720 : 600).then(function (r) { st.doc[key] = r.src; st.doc[ratioKey] = Math.round(r.ratio * 1000) / 1000; changed(true); });
      }).catch(function (e) { say((e && e.message) || 'That image could not be read.', 4000); });
    }, { 'data-img': key }));
    if (has) acts.appendChild(btn('btn btn-sm btn-ghost', 'Remove', function () { st.doc[key] = ''; changed(true); }));
    acts.appendChild(h('p', 'pdm-hint', key === 'signature' ? 'Your own signature or company stamp, on a white or clear background.' : 'PNG or JPEG. A wide logo works best.'));
    row.appendChild(acts);
    return row;
  }

  function rememberMe() {
    if (isSample('seller')) { say('These are still the example business’s details. Type yours first.', 4000); return; }
    var pq = st.doc.payQr || {};
    var s = Object.assign({}, st.doc.seller, { country: st.doc.country, logo: st.doc.logo, signature: st.doc.signature, logoRatio: st.doc.logoRatio, signRatio: st.doc.signRatio, upi: pq.upi || '', iban: pq.iban || '', bic: pq.bic || '', pixKey: pq.pixKey || '', payCity: pq.city || '' });
    var prof = D.store.profiles().filter(function (p) { return p.country === st.doc.country; })[0];
    if (prof) s.id = prof.id;
    say(D.store.saveProfile(s) ? 'Your details are saved on this device for new ' + D.COUNTRIES[st.doc.country].name + ' documents.' : 'This browser’s storage is full. Remove old drafts and try again.', 4000);
  }

  /* The Document menu. A document that has not gone out stays one document while its type is tried: the same id, one
     row in My documents, no reference to itself, and going back gives the first type its own number, dates and lines
     again, with what was typed in between. It is left alone, and the other type becomes a second document, when
     - it went out (issuedAt), was saved with Save draft (doc.kept) or was opened from My documents, or
     - its lines were typed and the other type has no place for them.
     st.was: the types seen so far, each { doc, fixed, listed, keys, own, at }. st.base: the document as it was when its
     type was opened; st.keys: the fields typed in it since it was begun ('*': all of them). st.own: its lines are its
     own, not a copy of the lines of another type. */
  function trackKinds(typed, listed) {
    st.was = {}; st.base = copyDoc(st.doc); st.keys = typed ? { '*': 1 } : {}; st.own = true;
    st.listed = !!listed; st.fixed = !!(listed || st.doc.kept);
  }
  /* the pictures are shared, not copied: a logo can be a megabyte of text */
  function copyDoc(doc) { var c = D.clone(doc); c.logo = doc.logo; c.signature = doc.signature; return c; }
  function linesOf(kind) { return D.KINDS[kind].items; }
  /* would typed lines be left out in the other type? */
  function leavesOut(e, k) {
    if (linesOf(e.doc.kind) === linesOf(k)) return false;
    var typed = Object.keys(e.keys);
    return typed.some(function (f) { return f !== 'number' && !D.carries(e.doc.kind, k, f); }) ||
      !!(e.own && typed.length && (e.doc.items || []).some(function (x) { return x.description; }));
  }
  function switchKind(k) {
    var old = st.doc, was = st.was, now = D.changes(st.base, old);
    if (k === old.kind) return;
    now.forEach(function (f) { st.keys[f] = 1; });
    var fixed = st.fixed || !!old.issuedAt;
    Object.keys(was).forEach(function (x) {
      var e = was[x];
      if (fixed && e.doc.id === old.id) { delete was[x]; return; } /* this id is the kept document's now */
      if (e.doc.issuedAt) return;                                  /* what went out is not changed from another type */
      e.doc = D.carry(st.base, old, e.doc);
      now.forEach(function (f) { if (D.carries(old.kind, x, f)) e.keys[f] = 1; });
    });
    var me = was[old.kind] = { doc: copyDoc(old), fixed: fixed, listed: st.listed, keys: st.keys, own: st.own, at: st.hops = (st.hops || 0) + 1 };
    var back = was[k], to = back, left = leavesOut(me, k);
    if (!to) {
      /* from the type in front of the person; from an earlier one when only that has the lines this type needs */
      var from = me, lk = linesOf(k), fits = function (x) { return linesOf(x) === lk || (lk === 'delivery' && linesOf(x) === 'sale'); };
      if (!fits(old.kind)) Object.keys(was).forEach(function (x) { if (fits(x) && (from === me || was[x].at > from.at)) from = was[x]; });
      var src = from.doc, nd = D.convert(src, k), same = !from.fixed && !leavesOut(from, k);
      if (!src.issuedAt && !from.listed) { /* never sent: nothing to refer to, but what it referred to itself stays */
        ['reference', 'madeFrom'].forEach(function (f) { nd[f] = lk === 'sale' || lk === 'delivery' ? src[f] || '' : ''; });
        delete nd.original; delete nd.originalDate;
      }
      if (same) nd.id = src.id;
      to = { doc: nd, fixed: false, listed: false, keys: same ? Object.assign({}, from.keys) : {}, own: same && from.own };
    }
    var edited = !!(back && back.doc.issuedAt && back.doc.id !== old.id && Object.keys(st.keys).length), kept = null;
    if (fixed || left || edited) {
      kept = st.dirty || !D.store.draft(old.id) ? saveDraft(true) : old;
      D.store.touch(old.id);
    } else if (to.doc.id !== old.id) D.store.removeDraft(old.id); /* only tried on the way */
    st.doc = to.doc; st.base = copyDoc(to.doc); st.made = null;
    st.fixed = to.fixed; st.listed = to.listed; st.keys = to.keys; st.own = to.own;
    changed(true);
    var name = D.kindTitle(old.kind, old.country).toLowerCase();
    if (kept && left && !(linesOf(old.kind) === 'sale' && linesOf(k) === 'delivery')) say('This type has lines of its own, so yours were left out. Your ' + name + ' is saved in My documents.', 6000);
    else if (kept && edited) say('Your ' + name + (old.number ? ' ' + old.number : '') + ', with your changes, is saved in My documents.', 6000);
  }
  function switchCountry(c) {
    D.store.prefs({ country: c });
    var keep = st.doc;
    var nd = D.blank(D.kindsFor(c).indexOf(keep.kind) >= 0 ? keep.kind : 'invoice', c);
    nd.design = keep.design; nd.paper = D.COUNTRIES[c].paper; nd.items = D.KINDS[nd.kind].items === D.KINDS[keep.kind].items ? keep.items.map(function (x) { var y = Object.assign({}, x); y.rate = ''; return y; }) : nd.items;
    if (!nd.seller.name) { nd.seller = keep.seller; nd.logo = keep.logo; nd.logoRatio = keep.logoRatio; }
    else nd.mine = { seller: true };
    if (keep.smp) nd.smp = true;
    if (keep.mine) nd.mine = Object.assign({}, keep.mine, nd.mine);
    nd.buyer = keep.buyer; nd.sign = keep.sign; if (!nd.signature) { nd.signature = keep.signature; nd.signRatio = keep.signRatio; } nd.accent = keep.accent || nd.accent;
    st.doc = D.sanitize(nd);
    trackKinds(true, false);
    changed(true);
  }

  /* ---------- preview ---------- */

  function schedule(ms) {
    if (!st) return;
    clearTimeout(st.timer);
    st.timer = setTimeout(preview, ms == null ? 260 : ms);
  }
  function preview() {
    if (!st) return;
    var my = ++st.seq, doc = D.clone(st.doc);
    var box = $('.pdm-pages', W), info = $('.pdm-pv-info', W);
    if (!box.children.length) box.innerHTML = '<div class="pdm-pv-wait" role="status" aria-busy="true"><span class="skel"></span></div>';
    refreshLive();
    R.layout(doc).then(function (res) {
      if (!st || my !== st.seq) return null;
      return R.webFonts(res).then(function () { return res; });
    }).then(function (res) {
      if (!res || !st || my !== st.seq) return;
      st.last = res;
      box.innerHTML = '';
      res.pages.forEach(function (p, i) {
        var fig = h('figure', 'pdm-page');
        fig.innerHTML = R.toSVG(p, { width: p.w, label: 'Page ' + (i + 1) + ' of ' + res.pages.length });
        box.appendChild(fig);
      });
      if (st.mode === 'wizard' && PS.docs3.wizard && PS.docs3.wizard.mark) PS.docs3.wizard.mark(res);
      info.textContent = res.pages.length + ' page' + (res.pages.length > 1 ? 's' : '') + ' · ' + (doc.paper === 'Letter' ? 'US Letter' : 'A4') + ' · ' + R.design(doc.design).name;
      var warn = res.warnings.map(function (w) { return w.text; });
      var miss = D.check(doc).filter(function (c) { return !c.ok && c.level === 'need'; });
      var msg = $('.pdm-foot-msg', W);
      if (st.mode !== 'wizard') msg.textContent = warn.length ? warn[0] : miss.length ? miss.length + ' thing' + (miss.length > 1 ? 's' : '') + ' to check: ' + miss[0].text + (miss.length > 1 ? '…' : '') : 'Ready. Check the figures, then download.';
      msg.classList.toggle('is-warn', !!(warn.length || miss.length));
      W.setAttribute('data-ready', '1');
    }).catch(function (e) {
      if (!st || my !== st.seq) return;
      box.innerHTML = '';
      box.appendChild(h('p', 'ps-note le-load-error', 'The preview did not draw: ' + esc((e && e.message) || e), { role: 'alert' }));
    });
  }
  function drawMini(el) {
    var doc = D.clone(st.doc);
    R.layout(doc, { single: true }).then(function (res) { return R.webFonts(res).then(function () { el.innerHTML = R.toSVG(res.pages[0], { width: 66 }); }); }).catch(function () {});
  }

  /* ---------- design gallery (le-docs-gallery.js) ---------- */

  function openGallery() {
    return Promise.all([PS.docs3.designs || lazyLoad('assets/js/le-docs-gallery.js'), R.designsReady ? R.designsReady() : null]).then(function () { if (st) PS.docs3.designs.open(wizApi); },
      function () { say('The designs did not load. Check your connection and try again.', 5000); });
  }

  /* ---------- actions ---------- */

  function renderActions() {
    var acts = $('.pdm-foot-acts', W);
    acts.innerHTML = '';
    if (st && st.mode === 'wizard') return; /* the wizard draws Back, Skip and Next here */
    acts.appendChild(btn('btn btn-ghost', ic('save') + '<span>Save draft</span>', function () { saveDraft(false); }, { 'data-act': 'docs-save', 'data-le-help': 'docs-save' }));
    if (PS.shareFiles) acts.appendChild(btn('btn btn-ghost', ic('share') + '<span>Share</span>', function () { shareAsked(); }, { 'data-act': 'docs-share', 'data-le-help': 'share.documents' }));
    acts.appendChild(btn('btn btn-ghost', ic('doc') + '<span>Edit in the PDF Studio</span>', function (e) { studioAsked(e.currentTarget); }, { 'data-act': 'docs-studio' }));
    acts.appendChild(btn('btn btn-primary pdm-go', ic('download') + '<span>Download PDF</span>', function () { downloadAsked(); }, { 'data-act': 'docs-pdf', 'data-le-help': 'docs-pdf' }));
  }
  /* a finished document is remembered (LE.profile.remember when the profile module offers it, and Documents' own
     memory), so the next one of this kind starts from its client, lines and terms */
  function rememberDoc(doc) {
    if (!doc || doc.sampleMark) return;
    var m = D.memoryOf(doc);
    try { D.store.remember(doc.kind, doc.country, m); } catch (e) {}
    try { if (LE.profile && typeof LE.profile.remember === 'function') LE.profile.remember(doc.kind, m); } catch (e) {}
  }
  /* The document left this page (downloaded, shared, opened in the PDF Studio): its number is used, once, and the
     document and the customer are saved. `doc` is the copy the file was made from; by now another one may be open.
     A file that still says SAMPLE uses no number, and its invented customer is not remembered. */
  function issued(doc) {
    var other = st && st.doc.kind !== doc.kind, seen = other && st.was[doc.kind], live = null, d1;
    /* its type was changed while the file was being made: what went out becomes a document of its own */
    if (seen && seen.doc.id !== doc.id) seen = null;
    d1 = D.store.draft(doc.id);
    if ((other && st.doc.id === doc.id) || (d1 && d1.kind !== doc.kind)) {
      if (other && st.doc.id === doc.id) { st.keys = {}; st.own = false; }
      doc.id = D.uid('doc'); if (seen) seen.doc.id = doc.id;
      d1 = null;
    }
    if (st && st.doc.id === doc.id) live = st.doc;
    d1 = live || d1 || doc;
    if (!doc.sampleMark) {
      if (!d1.issuedAt || d1.issuedNo !== doc.number) D.store.useNumber(doc.kind, doc.number, doc.date);
      d1.issuedAt = d1.issuedAt || Date.now();
      d1.issuedNo = doc.number;
      if (seen) { seen.doc.issuedAt = d1.issuedAt; seen.doc.issuedNo = d1.issuedNo; seen.fixed = true; }
      if (doc.buyer && doc.buyer.name && D.KINDS[doc.kind].items !== 'payslip') D.store.saveClient(Object.assign({}, doc.buyer, { country: doc.country }));
    }
    var ok = live ? saveDraft(true) : D.store.saveDraft(d1);
    if (live || D.store.prefs().openDraft === doc.id) forgetOpen();
    rememberDoc(doc);
    if (st) refreshLive(); /* another new document may be open with the number that was just used */
    return !!ok;
  }
  /* Share (WhatsApp, Mail…) through LE.share: a name people recognise ("Tax invoice INV-0042 Sharma Traders.pdf") and a
     caption with the number and the total. Falls back to a download where files cannot be shared. */
  function shareDoc(b) {
    if (!st) return Promise.resolve();
    b = b || $('[data-act="docs-share"]', W);
    if (b) b.disabled = true;
    var doc = D.clone(st.doc);
    return R.pdf(doc).then(lettersOk).then(function (out) {
      if (!out) return null;
      var t = '', cap = '';
      try { t = D.title(doc.kind, doc.country, 'en').a; } catch (e) {}
      var nm = [t, doc.number, doc.buyer && doc.buyer.name].filter(function (x) { return x && String(x).trim(); }).join(' ');
      try {
        var tot = D.totals ? D.totals(doc) : null;
        var money = tot && tot.total != null && D.money ? D.money(tot.total, doc) : '';
        cap = [t + (doc.number ? ' ' + doc.number : ''), doc.seller && doc.seller.name ? 'from ' + doc.seller.name : '', money ? '· ' + money : ''].filter(Boolean).join(' ');
      } catch (e) { cap = nm; }
      return PS.shareFiles([{ blob: new Blob([out.bytes], { type: 'application/pdf' }), name: nm ? nm + '.pdf' : out.name }], { title: nm || out.name.replace(/\.pdf$/i, ''), text: cap });
    }).then(function (r) { if (r === 'shared' || r === 'downloaded') issued(doc); return r; }) /* closing the share sheet uses nothing */
      .catch(function (e) { say('The PDF could not be made: ' + (e && e.message ? e.message : e), 6000); })
      .then(function () { if (b) b.disabled = false; });
  }
  function saveDraft(quiet) {
    if (!st) return null;
    if (!quiet) st.doc.kept = st.fixed = true; /* saved on purpose: a change of type leaves it as it is */
    var saved = D.store.saveDraft(st.doc);
    if (!saved) { say('This browser’s storage is full. Remove old drafts or the logo, then save again.', 5000); return null; }
    st.dirty = false;
    try { D.store.prefs({ openDraft: saved.id }); } catch (e) {}
    var gone = D.store.dropped;
    if (gone) { D.store.dropped = null; say('This device keeps ' + D.store.maxDrafts + ' documents. The oldest one, ' + (D.kindTitle(gone.kind, gone.country) + ' ' + gone.number).trim() + (gone.name ? ' for ' + gone.name : '') + ', made room for this one.', 7000); }
    else if (!quiet) say('Saved on this device.', 2500);
    return saved;
  }
  /* the finished PDF opens in the PDF Studio itself, to sign, stamp, merge or annotate it */
  function openInStudio(b) {
    if (!st) return Promise.resolve();
    if (b) b.disabled = true;
    var doc = D.clone(st.doc);
    return R.pdf(doc).then(lettersOk).then(function (out) {
      if (!out) return null;
      issued(doc);
      var file = new File([out.bytes], out.name, { type: 'application/pdf' });
      close();
      if (PS.openPanel) PS.openPanel('');
      return PS.addFiles([file]);
    }).catch(function (e) { say('The PDF could not be made: ' + (e && e.message ? e.message : e), 6000); })
      .then(function () { if (b) b.disabled = false; });
  }
  /* Sample details still in the document: named and asked about before the file leaves, never refused. One tap clears
     them. When that leaves nothing out that the page needs, the file is made at once; else the person is taken back to
     fill the gaps. verb: what was asked for ("download", "share", "open"). */
  var NEEDED = { seller: 1, buyer: 1, lines: 1, employee: 1, rent: 1, letter: 1, original: 1 };
  function sampleAsk(verb) {
    if (!st) return Promise.resolve(false);
    D.markSample(st.doc);
    if (!st.doc.sampleMark) return Promise.resolve(true);
    verb = verb || 'download';
    return new Promise(function (resolve) {
      var me = st, prev = d.activeElement;
      var back = h('div', 'pdm-ask', null, { role: 'presentation' });
      var dlg = h('div', 'pdm-ask-box', null, { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'pdm-ask-h', 'aria-describedby': 'pdm-ask-p' });
      function done(ok) { back.remove(); if (prev && prev.isConnected) try { prev.focus({ preventScroll: true }); } catch (e) {} resolve(ok && st === me); }
      function draw(first) {
        var parts = D.sampleParts(st.doc);
        if (!parts.length) { changed(true); done(true); return; }
        var gaps = parts.some(function (p) { return NEEDED[p.id]; }), Verb = verb.charAt(0).toUpperCase() + verb.slice(1);
        dlg.innerHTML = '';
        dlg.appendChild(h('h3', null, 'This still has sample details', { id: 'pdm-ask-h' }));
        dlg.appendChild(h('p', null, 'The page says SAMPLE until they are gone.', { id: 'pdm-ask-p' }));
        var ul = h('ul', 'pdm-ask-list');
        parts.forEach(function (p) {
          var li = h('li', null, '<span><strong>' + esc(p.name) + ':</strong> ' + esc(p.text) + '</span>', { 'data-part': p.id });
          if (!p.hard) li.appendChild(btn('btn btn-sm btn-ghost', 'It is mine', function () { D.keepPart(st.doc, p.id); st.dirty = true; draw(); }, { 'data-act': 'sample-mine', 'aria-label': 'It is mine: ' + p.name }));
          ul.appendChild(li);
        });
        dlg.appendChild(ul);
        var row = h('div', 'pdm-ask-acts');
        var clear = btn('btn btn-primary', gaps ? 'Clear them' : 'Clear them and ' + verb, function () {
          clearLeft();
          done(!gaps);
          if (!gaps) return;
          say('Cleared. Now add your own details.', 4000);
          var miss = allChecks(st.doc).filter(function (c) { return !c.ok && c.level === 'need'; })[0], to = miss && todoOf(miss).at;
          if (st.mode !== 'wizard' && to) goToField(to);
        }, { 'data-act': 'sample-clear' });
        row.appendChild(btn('btn', Verb + ' anyway', function () { done(true); }, { 'data-act': 'sample-anyway' }));
        row.appendChild(btn('btn', 'Edit details', function () { var to = parts[0].at[0]; done(false); setTimeout(function () { goToField(to); }, 20); }, { 'data-act': 'sample-edit' }));
        row.appendChild(clear);
        dlg.appendChild(row);
        if (first !== true) { D.markSample(st.doc); drawSamples(); }
        clear.focus({ preventScroll: true });
      }
      back.appendChild(dlg);
      back.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); done(false); return; }
        if (e.key !== 'Tab') return;
        var all = $$('button', dlg), i = all.indexOf(d.activeElement);
        if (i < 0 || (e.shiftKey ? i === 0 : i === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
      });
      back.addEventListener('click', function (e) { if (e.target === back) done(false); });
      (W || d.body).appendChild(back);
      draw(true);
    });
  }
  /* Letters or fonts that are missing on this device are told before the file is saved. */
  function lettersOk(out) {
    var w = (out.warnings || []).filter(function (x) { return x.id === 'letters' || x.id === 'fonts' || x.id === 'cjk'; })[0];
    if (!w) return Promise.resolve(out);
    return new Promise(function (resolve) {
      var back = h('div', 'pdm-ask', null, { role: 'presentation' }), box = h('div', 'pdm-ask-box', '<h3 id="pdm-let-h">' + (w.id === 'fonts' ? 'The design’s fonts are missing' : 'Some letters cannot be shown') + '</h3><p id="pdm-let-p">' + esc(w.text) + '</p>', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'pdm-let-h', 'aria-describedby': 'pdm-let-p' });
      var done = function (ok) { back.remove(); resolve(ok ? out : null); }, row = h('div', 'pdm-ask-acts');
      row.appendChild(btn('btn', 'Do not save', function () { done(false); }, { 'data-act': 'letters-no' }));
      row.appendChild(btn('btn btn-primary', 'Save anyway', function () { done(true); }, { 'data-act': 'letters-yes' }));
      box.appendChild(row); back.appendChild(box);
      back.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } if (e.key === 'Tab') { e.preventDefault(); var all = $$('button', row); all[d.activeElement === all[0] ? 1 : 0].focus(); } });
      (W || d.body).appendChild(back);
      row.lastChild.focus({ preventScroll: true });
    });
  }
  function downloadAsked(b) { return sampleAsk('download').then(function (ok) { return ok ? download(b) : null; }); }
  function shareAsked(b) { return sampleAsk('share').then(function (ok) { return ok ? shareDoc(b) : null; }); }
  function studioAsked(b) { return sampleAsk('open').then(function (ok) { return ok ? openInStudio(b) : null; }); }
  function download(b) {
    if (!st) return Promise.resolve();
    b = b || $('[data-act="docs-pdf"]', W);
    if (b) b.disabled = true;
    var doc = D.clone(st.doc);
    /* a payment code is test-scanned (jsQR) before the file is saved; a code that does not read is reported */
    var pay = LE.docsPay && LE.docsPay.payload(doc);
    var scan = pay && pay.text ? LE.docsPay.selfTest(pay.text).catch(function () { return null; }) : Promise.resolve(null);
    return scan.then(function (ok) {
      if (PS.docs3) PS.docs3.lastScan = ok;
      if (ok === false) say('The payment code did not read back in a test scan. Check the ID and try again.', 6000);
      return R.pdf(doc);
    }).then(lettersOk).then(function (out) {
      if (!out) return;
      var blob = new Blob([out.bytes], { type: 'application/pdf' });
      if (global.IT && IT.download) IT.download(blob, out.name);
      PS.docs3 && (PS.docs3.lastPdf = { name: out.name, size: out.bytes.length, pages: out.pages });
      if (issued(doc)) say('Downloaded ' + out.name + (out.warnings.length ? '. ' + out.warnings[0].text : ''), 4000);
    }).catch(function (e) {
      say('The PDF could not be made: ' + (e && e.message ? e.message : e), 6000);
    }).then(function () { if (b) b.disabled = false; });
  }

  /* ---------- entry points ---------- */

  function deepLink() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    if (q.get('panel') !== 'documents') return;
    var k = q.get('kind') || q.get('type'), c = q.get('country');
    if (c && D.COUNTRIES[c.toUpperCase()]) D.store.prefs({ country: c.toUpperCase() });
    var mode = q.get('mode') === 'full' || q.get('mode') === 'wizard' ? q.get('mode') : null;
    if (k && D.KINDS[k]) setTimeout(function () { openLinked(k, country(), mode, q.get('design')); }, 60);
  }
  /* A page's link names a design (?design=) and may bring a typed name (sessionStorage, never the address): that is a new
     document; an unfinished one stays in the list. The design then leaves the address and this history entry keeps what
     was asked for, with the time. So a reload brings back the document worked on since, or the same fresh one. */
  function openLinked(k, cc, mode, design) {
    var h = global.history, ask = null, n = '', s, dr;
    try {
      /* a tab opened from the page has no sessionStorage: le-maker-page.js left the name for it for two minutes */
      var left = JSON.parse(localStorage.getItem('le-docs-name') || 'null');
      localStorage.removeItem('le-docs-name');
      n = String(sessionStorage.getItem('le-docs-name') || (left && Date.now() - left.at < 120000 && left.v) || '').slice(0, 120); sessionStorage.removeItem('le-docs-name');
    } catch (e) {}
    if (design || n) {
      ask = { kind: k, design: design || '', name: n, at: Date.now() };
      try {
        var u = new URL(global.location.href); u.searchParams.delete('design');
        h.replaceState(Object.assign({}, h.state, { leDoc: ask }), '', u.pathname + u.search + u.hash);
      } catch (e) {}
    } else {
      try { ask = h.state && h.state.leDoc; } catch (e) {}
      dr = ask && ask.kind === k ? unfinished(k, cc) : null;
      if (!ask || ask.kind !== k || dr && (dr.updated || 0) >= ask.at) return openNew(k, cc, mode);
    }
    s = openNew(k, cc, mode, false);
    if (!s) return s;
    if (ask.name) { s.doc.seller = Object.assign({}, s.doc.seller, { name: ask.name }); if (k === 'rent-receipt' && s.doc.rent) s.doc.rent.landlord = ask.name; }
    R.designsReady().catch(function () {}).then(function () { if (st !== s) return; if (ask.design && R.design(ask.design).id === ask.design) s.doc.design = ask.design; renderForm(); schedule(0); });
    return s;
  }

  /* what the wizard (le-docs-wizard.js) uses: the state, the builders and the actions of this workbench */
  var wizApi = {
    lineTerms: lineTerms,     st: function () { return st; }, W: function () { return W; }, changed: changed, schedule: schedule, setMode: setMode, renderForm: renderForm,
    h: h, btn: btn, ic: ic, esc: esc, field: field, check: check, need: need, say: say, isSample: isSample, sampleBox: sampleBox, refill: refill, otherCountry: otherCountry, stateOptions: stateOptions,
    download: downloadAsked, openInStudio: studioAsked, share: function (b) { return shareAsked(b); }, todo: todoBlock, checks: allChecks, goToField: goToField, canShare: function () { return !!PS.shareFiles; }, saveDraft: saveDraft, remember: rememberDoc,
    turns: function () { return D.turns(st.doc); }, turn: function () { turnSheet(st.doc); }, madeNote: madeNote,
    gallery: openGallery, close: close, openNew: openNew, startOver: startOver, PAY_METHOD: PAY_METHOD, PAY_KINDS: PAY_KINDS, imageRow: imageRow, payForm: payForm, lazy: lazyLoad
  };
  PS.docs3 = { open: openEditor, openNew: openNew, startOver: startOver, close: close, state: function () { return st; }, gallery: openGallery, download: download, preview: function () { schedule(0); }, einvoice: exportEinvoice,
    setMode: setMode, need: need, fallbackNeed: function (k) { return st ? fallbackNeed(k, st.doc) : null; }, api: wizApi };
  /* the payment-code module is small; load it now so the form and the check know about it */
  if (R.payReady) R.payReady().then(function () { if (st && W && !W.hidden) { renderForm(); schedule(0); } }).catch(function () {});
  function flush() { if (st && st.dirty) { clearTimeout(st.autosave); saveDraft(true); } }
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flush(); });
  global.addEventListener('pagehide', flush);
  deepLink();
})(window);
