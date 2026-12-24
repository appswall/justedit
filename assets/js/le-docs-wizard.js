/* JustEdit documents: the guided mode (PS.docs3.wizard), loaded on demand by le-docs-studio.js.
   One question per screen, big tappable answers, smart defaults. The page is always in view with the part being filled lit
   up: whole beside the question on a desktop, a close-up above it on a phone (tap it for the full page). The document
   opens already looking finished (the business profile plus the previous document of this kind, or sample data), so
   every step is optional: Back is always there, and "Skip to finish" goes straight to the PDF.
   It opens on a few big pictures of the document to pick a look from. Then, for a typical invoice: business, client, lines,
   dates and terms, payment (five questions), and the finished document with Download and Share. Every document type has its own short set (see STEPS). */
(function (global) {
  'use strict';

  var LE = global.LE || {}, PS = global.PS, D = LE.docs, R = LE.docsRender, d = global.document;
  if (!PS || !PS.docs3 || !D || !R || !d) return;

  var A = null, main = null;
  function st() { return A.st(); }
  function doc() { return A.st().doc; }
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || d).querySelectorAll(s)); }
  function esc(s) { return A.esc(s); }
  function h(t, c, html, a) { return A.h(t, c, html, a); }
  function btn(c, html, fn, a) { return A.btn(c, html, fn, a); }
  function setPath(o, p, v) { var ks = p.split('.'), last = ks.pop(); ks.forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; o = o[k]; }); o[last] = v; }

  var SALE_PAY = { 'tax-invoice': 1, invoice: 1, proforma: 1, quote: 1, estimate: 1, receipt: 1 };
  /* the questions for each type of document (at most five) */
  function steps(dc) {
    var k = dc.kind, K = D.KINDS[k] || {};
    if (k === 'rent-receipt') return ['people', 'rent'];
    if (k === 'letter') return ['from', 'to', 'letter'];
    if (K.items === 'payslip') return ['from', 'employee', 'period', 'earnings'];
    if (K.items === 'expense') return ['from', 'employee', 'items'];
    if (K.items === 'time') return ['from', 'to', 'employee', 'items'];
    if (K.items === 'statement') return ['from', 'to', 'items', 'stmt', 'pay'];
    if (K.items === 'delivery' || K.items === 'packing') return ['from', 'to', 'items', 'ship'];
    return SALE_PAY[k] ? ['from', 'to', 'items', 'when', 'pay'] : ['from', 'to', 'items', 'when'];
  }
  var TITLES = {
    from: function (dc) { return dc.kind === 'payslip' ? 'Which business is paying?' : dc.kind === 'purchase-order' ? 'Which business is ordering?' : 'Who is this from?'; },
    to: function (dc) { return { receipt: 'Who paid you?', 'purchase-order': 'Who are you ordering from?', 'delivery-note': 'Who receives the goods?', 'packing-list': 'Who receives the shipment?', statement: 'Which customer?', timesheet: 'Which client is it for?', letter: 'Who are you writing to?', quote: 'Who is the quote for?', estimate: 'Who is the estimate for?' }[dc.kind] || 'Who is it for?'; },
    items: function (dc) { var K = D.KINDS[dc.kind].items; return K === 'statement' ? 'Which invoices and payments?' : K === 'expense' ? 'What did you spend?' : K === 'time' ? 'What did you work on?' : K === 'packing' ? 'What is in the packages?' : K === 'delivery' ? 'What is being delivered?' : { quote: 'What are you quoting for?', estimate: 'What are you estimating?', receipt: 'What was paid for?', 'purchase-order': 'What are you ordering?', 'credit-note': 'What are you crediting?' }[dc.kind] || 'What are you billing for?'; },
    when: function (dc) { return { quote: 'How long is the price valid?', estimate: 'How long is it valid?', proforma: 'How long is it valid?', 'credit-note': 'Which invoice does it correct?', 'purchase-order': 'When do you need it?', receipt: 'When was it paid?' }[dc.kind] || 'When should they pay?'; },
    pay: function (dc) { return dc.kind === 'receipt' ? 'How did they pay?' : 'How should they pay you?'; },
    employee: function (dc) { return D.KINDS[dc.kind].items === 'time' ? 'Who did the work?' : 'Who is it for?'; },
    period: function () { return 'Which pay period?'; },
    earnings: function () { return 'Earnings and deductions'; },
    people: function () { return 'Who pays rent to whom?'; },
    rent: function () { return 'How much, and for which months?'; },
    letter: function () { return 'What do you want to say?'; },
    ship: function () { return 'How is it going?'; },
    stmt: function () { return 'Which period does it cover?'; }
  };
  var HINTS = {
    from: 'Your business details print at the top. Pick one, or set yours up in a minute.',
    to: 'Pick a recent client or add a new one.',
    items: 'Add each line. Prices and units you used before fill in by themselves.',
    when: 'The usual terms in your country are already picked.',
    pay: 'Customers can scan to pay when there is a payment code.',
    employee: 'Name and role, as they should print.',
    period: 'The month the pay is for, and when it was paid.',
    earnings: 'Enter the figures from your payroll.',
    people: 'You are the tenant; the landlord signs the receipt.',
    rent: 'One page per month, ready for an HRA claim.',
    letter: 'Leave an empty line between paragraphs.',
    ship: 'Only what the carrier needs.',
    stmt: 'The balance carried in, and where the statement starts.'
  };

  /* ---------- building blocks ---------- */
  function choices(list, cur, pick, opts) {
    opts = opts || {};
    var g = h('div', 'pdm-wz-choices' + (opts.cls ? ' ' + opts.cls : ''), null, { role: 'group', 'aria-label': opts.label || null });
    list.forEach(function (c) {
      var on = c.v === cur;
      var b = btn('pdm-wz-choice' + (on ? ' is-on' : ''), (c.icon ? '<span class="pdm-wz-ci">' + A.ic(c.icon) + '</span>' : '') + '<span class="pdm-wz-ct"><strong>' + esc(c.t) + '</strong>' + (c.s ? '<small>' + esc(c.s) + '</small>' : '') + '</span>' + (c.tag ? '<em class="pdm-wz-tag">' + esc(c.tag) + '</em>' : ''), function () { pick(c.v, c); }, { 'aria-pressed': String(on), 'data-v': c.v, 'data-le-help': c.help || opts.help || null });
      g.appendChild(b);
    });
    return g;
  }
  function chips(list, cur, pick, opts) {
    opts = opts || {};
    var g = h('div', 'pdm-wz-chips', null, { role: 'group', 'aria-label': opts.label || null, 'data-le-help': opts.help || null });
    list.forEach(function (c) { g.appendChild(btn('pdm-chip', esc(c[1]), function () { pick(c[0]); }, { 'aria-pressed': String(String(c[0]) === String(cur)), 'data-v': c[0] })); });
    return g;
  }
  function rerender() { render(main, A); }
  function moneyOf(dc) { return D.amountOf(dc); }

  /* ---------- steps ---------- */
  var STEP = {};
  function countryName(c) { var X = LE.profile && LE.profile.taxInfo ? LE.profile.taxInfo(c) : null; return (D.COUNTRIES[c] || {}).name || (X && X.name) || c; }
  /* the business: the shared profiles (several businesses), a quick setup, or the sample for now */
  STEP.from = function (body, dc) {
    var P = LE.profile, list = [];
    try { list = P && typeof P.list === 'function' ? P.list() || [] : []; } catch (e) { list = []; }
    var activeId = null;
    try { var a = P && P.active ? P.active() : null; activeId = typeof a === 'string' ? a : a && (a.id || a.key) || null; /* LE.profile.active() is the id */ } catch (e) { activeId = null; }
    var opts = [];
    /* a business with no name yet (the empty profile every device starts with) is not something to pick */
    list = list.filter(function (p) { return p && !p.empty && (p.name || p.legal); });
    if (activeId && !list.some(function (p) { return p.id === activeId; })) activeId = null;
    list.forEach(function (p) {
      var nm = p.name || p.legal;
      opts.push({ v: 'p:' + (p.id || nm), t: nm, s: p.country ? countryName(p.country) : 'Business profile', icon: 'shield', id: p.id });
    });
    var mine = dc.seller && dc.seller.name && !A.isSample('seller');
    /* the card of the business that is on the page is the one picked; one waiting for the country question comes first */
    var on = null, nm0 = function (x) { return String(x || '').trim().toLowerCase(); };
    if (st().abroad && activeId) on = 'p:' + activeId;
    else if (mine) {
      var act = null; try { act = activeId && P.toSeller ? P.toSeller().seller : null; } catch (e) { act = null; }
      if (act && nm0(act.name) === nm0(dc.seller.name)) on = 'p:' + activeId;
      else opts.some(function (o) { if (nm0(o.t) === nm0(dc.seller.name) || nm0(o.t) === nm0(dc.seller.trade)) on = o.v; return !!on; });
      if (!on) { opts.unshift({ v: 'own', t: dc.seller.name, s: String(dc.seller.address || '').split('\n').slice(-1)[0] || 'Your business', icon: 'shield' }); on = 'own'; }
    }
    opts.push({ v: 'setup', t: mine || opts.length ? 'Add another business' : 'Set up my business', s: 'Name, address and tax number, once', icon: 'plus', help: 'docs-wz-setup' });
    if (!mine) opts.push({ v: 'sample', t: 'Keep the sample for now', s: dc.seller.name && A.isSample('seller') ? dc.seller.name : 'An example business', icon: 'doc', tag: 'Sample' });
    var cur = on || (dc.seller.name ? 'sample' : '');
    body.appendChild(choices(opts, st().wiz.quick ? 'setup' : cur, function (v, c) {
      if (v === 'setup') {
        if (P && typeof P.setup === 'function') {
          Promise.resolve(P.setup({ where: 'documents', country: dc.country })).then(function (r) { if (r) A.refill(); else rerender(); }, function () {});
          return;
        }
        st().wiz.quick = true; rerender(); return;
      }
      st().wiz.quick = false;
      if (v === 'sample') { st().abroad = ''; rerender(); return; }
      if (c.id && P && typeof P.use === 'function') { try { P.use(c.id); } catch (e) {} A.refill(); return; }
      rerender();
    }, { label: 'Business', help: 'docs-wz-from' }));
    var abroad = A.otherCountry();
    if (abroad) { abroad.classList.add('is-first'); body.insertBefore(abroad, body.lastChild); } /* above the cards: seen on a phone without scrolling */
    else if (st().wiz.quick || (!mine && !list.length && st().wiz.edit)) quickSeller(body, dc);
    else if (mine) body.appendChild(btn('btn btn-sm btn-ghost pdm-wz-more', 'Edit these details', function () { st().wiz.quick = true; rerender(); }, { 'data-act': 'wz-edit-seller' }));
  };
  function quickSeller(body, dc) {
    var C = D.COUNTRIES[dc.country], box = h('div', 'pdm-wz-form');
    if (A.isSample('seller') && !st().wiz.clearedSeller) { dc.seller = {}; dc.logo = ''; st().wiz.clearedSeller = true; st().ownSeller = true; A.changed(); }
    box.appendChild(A.field('Business name', 'seller.name', { placeholder: 'Your business name' }));
    box.appendChild(A.field('Address', 'seller.address', { kind: 'textarea', rows: 3 }));
    if (C.ids.length && A.need('seller.ids') !== 'hidden') box.appendChild(A.field(C.ids[0][1], 'seller.' + C.ids[0][0], { idKey: C.ids[0][0], help: 'docs-id-' + C.ids[0][0] }));
    if (dc.country === 'IN') box.appendChild(A.field('State', 'seller.state', { kind: 'select', options: A.stateOptions(), help: 'docs-state' }));
    box.appendChild(A.field('Email', 'seller.email', { kind: 'email' }));
    box.appendChild(A.imageRow('Logo', 'logo', 'logoRatio', 'docs-logo'));
    box.appendChild(h('p', 'pdm-hint', 'Saved on this device when you download, so the next document starts with it.'));
    body.appendChild(box);
  }
  /* the client: recent clients first, or a new one; India's intra- or inter-state question only when it is unclear */
  STEP.to = function (body, dc) {
    var clients = D.store.clients().filter(function (c) { return !c.country || c.country === dc.country; });
    var recent = [];
    try { var r = LE.profile && LE.profile.recent ? LE.profile.recent('client') : null; if (Array.isArray(r)) recent = r.filter(function (x) { return x && x.name; }); } catch (e) { recent = []; }
    var seen = {}, list = [];
    recent.concat(clients).forEach(function (c) { var k = String(c.name).toLowerCase(); if (!seen[k]) { seen[k] = 1; list.push(c); } });
    list = list.slice(0, 6);
    var curName = dc.buyer && dc.buyer.name || '';
    var opts = list.map(function (c) { return { v: 'c:' + c.name, t: c.name, s: String(c.address || '').split('\n').slice(-1)[0] || c.email || '', icon: 'shield', c: c }; });
    if (curName && !seen[curName.toLowerCase()]) opts.unshift({ v: 'cur', t: curName, s: String(dc.buyer.address || '').split('\n').slice(-1)[0], icon: 'shield', tag: A.isSample('buyer') ? 'Sample' : '' });
    opts.push({ v: 'new', t: 'A new client', s: 'Name and address', icon: 'plus' });
    var cur = st().wiz.newClient ? 'new' : curName ? (seen[curName.toLowerCase()] ? 'c:' + list.filter(function (c) { return c.name.toLowerCase() === curName.toLowerCase(); })[0].name : 'cur') : 'new';
    body.appendChild(choices(opts, cur, function (v, c) {
      if (v === 'new') { st().wiz.newClient = true; st().wiz.inter = ''; dc.buyer = {}; if (dc.tax) dc.tax.pos = ''; A.changed(true); return; }
      st().wiz.newClient = false;
      if (c.c) { var b = {}; Object.keys(c.c).forEach(function (k) { if (k !== 'id' && k !== 'country' && k !== 'when') b[k] = c.c[k]; }); dc.buyer = b; if (dc.country === 'IN' && b.state && dc.tax) dc.tax.pos = b.state; }
      A.changed(true);
    }, { label: 'Client', help: 'docs-wz-to' }));
    if (cur === 'new' || st().wiz.editClient) {
      var C = D.COUNTRIES[dc.country], box = h('div', 'pdm-wz-form');
      box.appendChild(A.field('Name', 'buyer.name', { placeholder: dc.kind === 'purchase-order' ? 'Supplier name' : 'Client name' }));
      if (dc.kind !== 'timesheet') box.appendChild(A.field('Address', 'buyer.address', { kind: 'textarea', rows: 3 }));
      if (dc.country === 'IN' && A.need('buyer.taxId') !== 'hidden') box.appendChild(A.field('GSTIN (if registered)', 'buyer.gstin', { idKey: 'gstin', help: 'docs-id-gstin' }));
      else if (C.buyerId && A.need('buyer.taxId') === 'required') box.appendChild(A.field(C.buyerId, 'buyer.vat'));
      box.appendChild(A.field('Email', 'buyer.email', { kind: 'email' }));
      body.appendChild(box);
    } else if (curName) body.appendChild(btn('btn btn-sm btn-ghost pdm-wz-more', 'Edit this client', function () { st().wiz.editClient = true; rerender(); }, { 'data-act': 'wz-edit-client' }));
    /* India: CGST + SGST within the state, IGST across states. Read from the GSTINs or states; ask only if unclear. */
    if (dc.country === 'IN' && D.KINDS[dc.kind].items === 'sale' && dc.kind !== 'purchase-order') {
      var ss = (dc.seller && (dc.seller.state || String(dc.seller.gstin || '').slice(0, 2))) || '';
      var bs = (dc.buyer && (dc.buyer.state || String(dc.buyer.gstin || '').slice(0, 2))) || (dc.tax && dc.tax.pos) || '';
      if (ss && !/^\d{2}$/.test(bs)) {
        var sn = (D.IN_STATES.filter(function (x) { return x[0] === ss; })[0] || [ss, ss])[1];
        var q = h('div', 'pdm-wz-q', null, { 'data-le-help': 'docs-wz-interstate' });
        q.appendChild(h('p', 'pdm-wz-qt', esc('Is the client in ' + sn + '?')));
        q.appendChild(h('p', 'pdm-hint', 'Same state: CGST and SGST. Another state: IGST. We work it out; this only decides which.'));
        q.appendChild(chips([['same', 'Yes, ' + sn], ['other', 'No, another state']], st().wiz.inter || '', function (v) {
          st().wiz.inter = v;
          if (v === 'same') { dc.buyer.state = ss; dc.tax.pos = ss; }
          A.changed(true);
        }));
        if (st().wiz.inter === 'other') q.appendChild(A.field('Client’s state', 'buyer.state', { kind: 'select', options: A.stateOptions(), structural: true, onChange: function (v) { dc.tax.pos = v; } }));
        body.appendChild(q);
      }
    }
  };

  /* lines: quick add, the previous document's lines one tap away, prices and units remembered by description */
  function memoryIndex(dc) {
    var idx = {}, add = function (x) { if (x && x.description) idx[String(x.description).trim().toLowerCase()] = x; };
    try { D.store.drafts().filter(function (x) { return x.country === dc.country; }).slice(0, 40).reverse().forEach(function (x) { (x.items || []).forEach(add); }); } catch (e) {}
    var prev = D.previous(dc.kind, dc.country);
    if (prev && prev.items) prev.items.forEach(add);
    return idx;
  }
  STEP.items = function (body, dc) {
    var K = D.KINDS[dc.kind].items;
    if (K !== 'sale' && K !== 'delivery') return genericItems(body, dc, K);
    var C = D.COUNTRIES[dc.country], idx = memoryIndex(dc), t = null;
    var showCode = dc.country === 'IN' && A.need('items.code') !== 'hidden';
    var taxed = D.totals(dc).scheme !== 'none' && K === 'sale';
    var rates = C.tax.rates || [];
    var list = h('ol', 'pdm-wz-lines');
    try { t = D.totals(dc); } catch (e) { t = null; }
    dc.items.forEach(function (it, i) {
      if (folded(list, dc, i, it.description, [it.qty, it.unit].filter(Boolean).join(' ') + (K === 'sale' && it.price ? ' × ' + it.price : ''), t && K === 'sale' && t.lines[i] ? D.money(t.lines[i].net, dc) : '')) return;
      var li = h('li', 'pdm-wz-line');
      lineHead(li, dc, i);
      var row = h('div', 'pdm-wz-line-main pdm-wz-sale');
      row.appendChild(lineIn(it, 'description', 'What', 'wide', function (v) { remembered(it, v, idx); }));
      row.appendChild(lineIn(it, 'qty', 'Qty', 'num'));
      row.appendChild(lineIn(it, 'unit', 'Unit', 'short', null, 'pdm-wz-units'));
      if (K === 'sale') row.appendChild(lineIn(it, 'price', 'Price', 'num'));
      li.appendChild(row);
      var extra = h('div', 'pdm-wz-line-extra');
      if (showCode) extra.appendChild(lineIn(it, 'code', 'HSN/SAC', 'short'));
      if (taxed && rates.length && D.totals(dc).scheme !== 'ca') {
        extra.appendChild(h('span', 'pdm-wz-rl', esc(C.tax.label)));
        var curRate = it.rate === '' || it.rate == null ? C.tax.std : it.rate, usual = commonRates(dc, rates), showAll = rates.length <= usual.length || st().wiz.moreRates || usual.indexOf(String(curRate)) < 0;
        extra.appendChild(chips((showAll ? rates : usual).map(function (r) { return [r, r + '%']; }), curRate, function (v) { it.rate = v; A.changed(true); }, { label: C.tax.label + ' rate', help: 'docs-wz-rate' }));
        if (!showAll) extra.appendChild(btn('pdm-chip pdm-chip-more', 'More rates', function () { st().wiz.moreRates = true; rerender(); }, { 'data-act': 'wz-more-rates' }));
      }
      if (extra.children.length) li.appendChild(extra);
      list.appendChild(li);
    });
    body.appendChild(list);
    var terms = A.lineTerms && A.lineTerms(dc, D.KINDS[dc.kind]); if (terms) body.appendChild(terms);
    var dlu = h('datalist', null, null, { id: 'pdm-wz-units' });
    ['hour', 'day', 'month', 'pc', 'set', 'kg', 'm', 'job', 'page', 'Nos'].forEach(function (u) { dlu.appendChild(h('option', null, null, { value: u })); });
    body.appendChild(dlu);
    body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add a line</span>', function () {
      dc.items.push({ description: '', qty: '1', unit: '', price: '', rate: '', code: '' }); st().wiz.line = dc.items.length - 1; A.changed(true);
      setTimeout(function () { var all = $$('.pdm-wz-line', main); var last = all[all.length - 1]; var inp = last && $('textarea,input', last); if (inp) inp.focus(); }, 40);
    }, { 'data-act': 'wz-add-line' }));
    /* one tap: the lines of the last document of this kind that are not already here */
    var have = {};
    dc.items.forEach(function (x) { have[String(x.description || '').trim().toLowerCase()] = 1; });
    var prev = D.previous(dc.kind, dc.country), pool = prev && prev.items ? prev.items : [];
    if (!pool.length) pool = Object.keys(idx).map(function (k) { return idx[k]; }).slice(-6);
    pool = pool.filter(function (x) { return x && x.description && !have[String(x.description).trim().toLowerCase()]; }).slice(0, 6);
    if (pool.length) {
      var box = h('div', 'pdm-wz-recent', null, { 'data-le-help': 'docs-wz-recent-items' });
      box.appendChild(h('p', 'pdm-wz-qt', prev ? 'From your last ' + esc(D.kindTitle(dc.kind, dc.country).toLowerCase()) : 'Used before'));
      var g = h('div', 'pdm-wz-chips');
      pool.forEach(function (x) {
        g.appendChild(btn('pdm-chip pdm-wz-item', A.ic('plus') + '<span>' + esc(String(x.description).slice(0, 48)) + (x.price ? ' · ' + esc(x.price) : '') + '</span>', function () { addItem(dc, x); }, { 'data-item': String(x.description).slice(0, 60) }));
      });
      if (pool.length > 1) g.appendChild(btn('pdm-chip', 'Add all', function () { pool.forEach(function (x) { addItem(dc, x, true); }); A.changed(true); }, { 'data-act': 'wz-add-all' }));
      box.appendChild(g);
      body.appendChild(box);
    }
    if (t && K === 'sale') body.appendChild(h('p', 'pdm-wz-total', 'Total <strong>' + esc(D.money(t.total, dc)) + '</strong>' + (t.tax ? ' <small>incl. ' + esc(D.money(t.tax, dc)) + ' ' + esc(C.tax.label) + '</small>' : '')));
  };
  /* one line is open at a time; the others are a row to tap: what it is, how many, how much */
  function openLine(dc) { var w = st().wiz; if (!(w.line >= 0 && w.line < dc.items.length)) w.line = 0; return w.line; }
  function folded(list, dc, i, what, how, sum) {
    if (dc.items.length < 2 || i === openLine(dc)) return false;
    var li = h('li', 'pdm-wz-line is-shut');
    li.appendChild(btn('pdm-wz-shut', '<span class="pdm-wz-ct"><strong>' + esc(what || 'Line ' + (i + 1)) + '</strong>' + (how ? '<small>' + esc(how) + '</small>' : '') + '</span><b>' + esc(sum || '') + '</b><i>Edit</i>', function () { st().wiz.line = i; rerender(); var el = $('.pdm-wz-line:not(.is-shut)', main); if (el) el.scrollIntoView({ block: 'nearest' }); }, { 'aria-expanded': 'false', 'data-line': i }));
    list.appendChild(li);
    return true;
  }
  function lineHead(li, dc, i) {
    if (dc.items.length < 2) return;
    var hd = h('div', 'pdm-wz-line-head', '<span>Line ' + (i + 1) + ' of ' + dc.items.length + '</span>');
    hd.appendChild(btn('ps-ib has-label pdm-wz-x', A.ic('trash') + '<span>Remove</span>', function () { dc.items.splice(i, 1); st().wiz.line = Math.max(0, i - 1); A.changed(true); }, { 'aria-label': 'Remove line ' + (i + 1) }));
    li.appendChild(hd);
  }
  /* the rates most people use; the rest sit behind "More rates" */
  function commonRates(dc, rates) { var u = dc.country === 'IN' ? ['0', '5', '18'] : rates.slice(0, 3); return rates.filter(function (r) { return u.indexOf(String(r)) >= 0; }); }
  function addItem(dc, x, quiet) {
    var y = { description: x.description || '', qty: x.qty || '1', unit: x.unit || '', price: x.price || '', rate: x.rate || '', code: x.code || '' };
    if (dc.items.length === 1 && !String(dc.items[0].description || '').trim() && !String(dc.items[0].price || '').trim()) dc.items[0] = y; else dc.items.push(y);
    if (!quiet) A.changed(true);
  }
  function remembered(it, v, idx) {
    var m = idx[String(v || '').trim().toLowerCase()];
    if (!m) return;
    ['price', 'unit', 'rate', 'code'].forEach(function (k) { if (m[k] && !String(it[k] || '').trim()) it[k] = m[k]; });
    A.changed(true);
  }
  function lineIn(obj, key, label, kind, onBlur, list) {
    var id = 'pdm-wz-' + key + '-' + Math.random().toString(36).slice(2, 7);
    var w = h('div', 'pdm-field pdm-wz-lf pdm-wz-lf-' + kind);
    w.appendChild(h('label', null, esc(label), { for: id }));
    var el = kind === 'wide' ? h('textarea', 'input pdm-ta', null, { id: id, rows: '1' }) : h('input', 'input', null, { id: id, type: kind === 'date' ? 'date' : 'text', autocomplete: 'off', inputmode: kind === 'num' ? 'decimal' : null, list: list || null });
    el.value = obj[key] == null ? '' : obj[key];
    el.setAttribute('data-wz-key', key);
    el.addEventListener('input', function () { obj[key] = el.value; D.typedLine(obj, key, el.value); A.changed(); });
    if (onBlur) el.addEventListener('change', function () { onBlur(el.value); });
    w.appendChild(el);
    return w;
  }
  var GENERIC = {
    statement: [['date', 'Date', 'date'], ['ref', 'Reference', 'short'], ['description', 'What', 'wide'], ['debit', 'Invoiced', 'num'], ['credit', 'Paid', 'num']],
    expense: [['date', 'Date', 'date'], ['category', 'Category', 'short'], ['description', 'What', 'wide'], ['amount', 'Amount', 'num']],
    time: [['date', 'Date', 'date'], ['project', 'Task', 'wide'], ['hours', 'Hours', 'num']],
    packing: [['description', 'What', 'wide'], ['packages', 'Packages', 'num'], ['net', 'Net kg', 'num'], ['gross', 'Gross kg', 'num'], ['dims', 'L×W×H cm', 'short']]
  };
  function genericItems(body, dc, K) {
    var fields = GENERIC[K] || GENERIC.expense, list = h('ol', 'pdm-wz-lines');
    dc.items.forEach(function (it, i) {
      if (folded(list, dc, i, it.description || it.project || it.ref, [it.date && D.formatDate(it.date, dc.country), it.category || (it.description ? it.ref : '')].filter(Boolean).join(' · '), it.amount || it.debit || (it.credit ? '-' + it.credit : '') || (it.hours ? it.hours + ' h' : '') || (it.packages ? it.packages + ' pkg' : ''))) return;
      var li = h('li', 'pdm-wz-line'), row = h('div', 'pdm-wz-line-main pdm-wz-generic');
      lineHead(li, dc, i);
      fields.forEach(function (f) { row.appendChild(lineIn(it, f[0], f[1], f[2])); });
      li.appendChild(row);
      list.appendChild(li);
    });
    body.appendChild(list);
    body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add a line</span>', function () {
      var today = D.isoToday(), blankRow = { statement: { date: today }, expense: { date: today, category: 'Travel' }, time: { date: today }, packing: { packages: '1' } }[K] || {};
      dc.items.push(blankRow); st().wiz.line = dc.items.length - 1; A.changed(true);
    }, { 'data-act': 'wz-add-line' }));
    if (K === 'time') body.appendChild(A.field('Hourly rate (leave empty for hours only)', 'rate', { inputmode: 'decimal' }));
    if (K === 'expense') body.appendChild(A.field('Advance already received', 'advance', { inputmode: 'decimal' }));
    var m = moneyOf(dc);
    if (m) body.appendChild(h('p', 'pdm-wz-total', 'Total <strong>' + esc(m) + '</strong>'));
  }

  /* dates and terms: the country's usual terms already picked */
  STEP.when = function (body, dc) {
    var K = D.KINDS[dc.kind];
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field(dc.kind === 'receipt' ? 'Paid on' : 'Date', 'date', { kind: 'date', structural: true }));
    box.appendChild(A.field('Number', 'number', { help: 'docs-number' }));
    body.appendChild(box);
    if (K.due) {
      var days = D.daysBetween ? null : null;
      var cur = String(D.isoOk(dc.due) && D.isoOk(dc.date) ? Math.round((new Date(dc.due + 'T12:00:00') - new Date(dc.date + 'T12:00:00')) / 864e5) : '');
      void days;
      body.appendChild(h('p', 'pdm-wz-qt', 'Payment due'));
      body.appendChild(chips([['0', 'On receipt'], ['7', '7 days'], ['14', '14 days'], ['15', '15 days'], ['30', '30 days'], ['45', '45 days'], ['60', '60 days']].filter(function (x) { return dc.country === 'DE' ? x[0] !== '15' : x[0] !== '14'; }), cur, function (v) { dc.terms = v; dc.due = D.addDays(dc.date, Number(v)); A.changed(true); }, { label: 'Payment due', help: 'docs-wz-due' }));
      body.appendChild(A.field('Or pick a date', 'due', { kind: 'date', structural: true }));
    }
    if (K.valid) {
      var vcur = String(D.isoOk(dc.valid) && D.isoOk(dc.date) ? Math.round((new Date(dc.valid + 'T12:00:00') - new Date(dc.date + 'T12:00:00')) / 864e5) : '');
      body.appendChild(h('p', 'pdm-wz-qt', 'Valid for'));
      body.appendChild(chips([['15', '15 days'], ['30', '30 days'], ['60', '60 days'], ['90', '90 days']], vcur, function (v) { dc.valid = D.addDays(dc.date, Number(v)); A.changed(true); }, { label: 'Valid for', help: 'docs-wz-valid' }));
    }
    if (K.delivery) body.appendChild(A.field('Deliver by', 'deliveryDate', { kind: 'date' }));
    if (dc.kind === 'credit-note') {
      var cb = h('div', 'pdm-wz-form pdm-wz-two');
      cb.appendChild(A.field('Original invoice no.', 'original'));
      cb.appendChild(A.field('Its date', 'originalDate', { kind: 'date' }));
      body.appendChild(cb);
      body.appendChild(h('p', 'pdm-wz-qt', 'Why'));
      body.appendChild(chips([['Returned goods', 'Returned goods'], ['Price correction', 'Price correction'], ['Damaged in transit', 'Damaged'], ['Cancelled order', 'Cancelled']], dc.reason || '', function (v) { dc.reason = v; (dc.mine = dc.mine || {}).reason = true; A.changed(true); }, { label: 'Reason', help: 'docs-wz-reason' }));
    }
  };
  /* payment: UPI, IBAN or Pix from the profile, the payment code on by default where it applies */
  STEP.pay = function (body, dc) {
    if (dc.kind === 'receipt') {
      var modes = [['Cash', 'Cash'], ['Bank transfer', 'Bank transfer'], ['Card', 'Card'], ['Cheque', 'Cheque']];
      if (dc.country === 'IN') modes.splice(2, 0, ['UPI', 'UPI']);
      var cur = (/^Paid by (.+)$/.exec(dc.payment || '') || [])[1] || '';
      body.appendChild(chips(modes, cur, function (v) { dc.payment = 'Paid by ' + v; A.changed(true); }, { label: 'Paid by', help: 'docs-wz-paidby' }));
      body.appendChild(A.field('Details (optional)', 'payment', { kind: 'textarea', rows: 2, placeholder: 'e.g. Paid by bank transfer, ref. 4471' }));
      return;
    }
    var m = A.PAY_METHOD[dc.country];
    if (m && A.PAY_KINDS[dc.kind]) {
      if (!dc.payQr) dc.payQr = { on: true };
      var pf = A.payForm(dc);
      if (pf) body.appendChild(pf);
    }
    body.appendChild(A.field('Bank details', 'payment', { kind: 'textarea', rows: 3, placeholder: dc.country === 'IN' ? 'Bank, account no., IFSC' : 'Bank, account, IBAN or sort code', help: 'docs-wz-bank' }));
  };
  /* a few big pictures of this document: the one in use, then the gallery's own "Best for you". All designs are loaded
     first, so the picks and the count are the gallery's. */
  function looks(card, dc) {
    var g = h('div', 'pdm-wz-looks', null, { role: 'group', 'aria-label': 'Designs', 'data-le-help': 'docs-wz-look' });
    card.appendChild(g);
    if (LE.docsModern) { fillLooks(g, dc); return; }
    for (var i = 0; i < 6; i++) g.appendChild(h('div', 'pdm-wz-look', '<span class="pdm-wz-look-pv"><span class="skel"></span></span><span class="pdm-wz-look-n"></span>', { 'aria-hidden': 'true' }));
    var go = function () { if (!g.isConnected) return; g.innerHTML = ''; fillLooks(g, doc()); if (global.LEHelp && LEHelp.scan) try { LEHelp.scan(g); } catch (e) {} };
    R.designsReady().then(go, go);
  }
  function fillLooks(g, dc) {
    var ids = LE.docsModern ? LE.docsModern.best(dc) : [], jobs = [];
    ids = [dc.design].concat(ids.filter(function (x) { return x !== dc.design; }));
    ids.forEach(function (id) {
      var des = R.design(id);
      var b = btn('pdm-wz-look' + (id === dc.design ? ' is-on' : ''), '<span class="pdm-wz-look-pv"><span class="skel"></span></span><span class="pdm-wz-look-n"><strong>' + esc(des.name) + '</strong><em>' + A.ic('check') + 'Picked</em></span>', function () {
        if (dc.design === id) return;
        dc.design = id; if (des.group === 'Seasonal' && dc.greeting == null) dc.greeting = true;
        $$('.pdm-wz-look', g).forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
        A.changed(); /* the pictures stay as they are; only the page is drawn again */
      }, { 'aria-pressed': String(id === dc.design), 'data-design': id, 'data-le-help': 'docs-design-' + id });
      g.appendChild(b);
      jobs.push([id, $('.pdm-wz-look-pv', b)]);
    });
    g.appendChild(btn('pdm-wz-look pdm-wz-look-all' + (ids.length % 3 === 1 ? ' is-beside' : ''), '<span class="pdm-wz-look-pv">' + A.ic('palette') + '<strong>See all ' + R.DESIGNS.length + ' designs</strong></span>', function () { A.gallery(); }, { 'data-act': 'gallery', 'data-le-help': 'docs-gallery' }));
    /* live, in the person's own data, one after another */
    var base = D.clone(dc), chain = R.drawReady();
    base.sampleMark = false;
    jobs.forEach(function (j) {
      chain = chain.then(function () {
        if (!j[1].isConnected) return null;
        var x = D.clone(base), cv = global.document.createElement('canvas'); x.design = j[0];
        return R.layout(x, { single: true, turn: R.quietTurn }).then(function (res) {
          return R.quietTurn().then(function () { return j[1].isConnected ? R.paint(res.pages[0], cv, { width: j[1].clientWidth || 240, label: R.design(j[0]).name + ' design', turn: R.quietTurn }) : null; });
        }).then(function (ok) { if (ok && j[1].isConnected) { j[1].textContent = ''; j[1].appendChild(cv); } }).catch(function () {});
      });
    });
  }
  STEP.employee = function (body, dc) {
    var K = D.KINDS[dc.kind].items, box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Name', 'employee.name'));
    if (K === 'payslip') { box.appendChild(A.field('Employee ID', 'employee.id')); box.appendChild(A.field('Designation', 'employee.title')); }
    box.appendChild(A.field('Department', 'employee.department'));
    if (K === 'time' || K === 'expense') box.appendChild(A.field(K === 'time' ? 'Project' : 'Purpose', 'purpose'));
    if (K === 'time' || K === 'expense') box.appendChild(A.field('Period', 'period', { placeholder: 'e.g. 3–7 November' }));
    body.appendChild(box);
  };
  STEP.period = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Pay period', 'period', { kind: 'month' }));
    box.appendChild(A.field('Pay date', 'payDate', { kind: 'date' }));
    box.appendChild(A.field('Days paid', 'employee.days', { inputmode: 'decimal' }));
    box.appendChild(A.field('Bank account', 'employee.bank'));
    body.appendChild(box);
  };
  STEP.earnings = function (body, dc) {
    ['earnings', 'deductions'].forEach(function (list) {
      body.appendChild(h('p', 'pdm-wz-qt', list === 'earnings' ? 'Earnings' : 'Deductions'));
      var ol = h('ol', 'pdm-wz-lines');
      dc[list].forEach(function (row) { var li = h('li', 'pdm-wz-line'); var r = h('div', 'pdm-wz-line-main pdm-wz-pay'); r.appendChild(lineIn(row, 'label', 'Item', 'wide')); r.appendChild(lineIn(row, 'amount', 'Amount', 'num')); li.appendChild(r); ol.appendChild(li); });
      body.appendChild(ol);
      body.appendChild(btn('btn btn-sm pdm-add', A.ic('plus') + '<span>Add ' + (list === 'earnings' ? 'an earning' : 'a deduction') + '</span>', function () { dc[list].push({ label: '', amount: '' }); A.changed(true); }));
    });
    var m = moneyOf(dc);
    if (m) body.appendChild(h('p', 'pdm-wz-total', 'Net pay <strong>' + esc(m) + '</strong>'));
  };
  STEP.people = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Tenant (you)', 'rent.tenant'));
    box.appendChild(A.field('Landlord', 'rent.landlord', { onChange: function (v) { doc().seller.name = v; doc().sign = Object.assign({}, doc().sign, { name: v }); } }));
    box.appendChild(A.field('Landlord PAN (needed above ₹1,00,000 a year)', 'rent.landlordPan', { idKey: 'pan', help: 'docs-id-pan' }));
    body.appendChild(box);
    body.appendChild(A.field('Address of the rented home', 'rent.property', { kind: 'textarea', rows: 2 }));
  };
  STEP.rent = function (body, dc) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Monthly rent (₹)', 'rent.amount', { inputmode: 'decimal' }));
    box.appendChild(A.field('First month', 'rent.from', { kind: 'month' }));
    body.appendChild(box);
    body.appendChild(h('p', 'pdm-wz-qt', 'How many months (one page each)'));
    body.appendChild(chips([['1', '1'], ['3', '3'], ['6', '6'], ['12', '12']], (dc.rent && dc.rent.months) || '1', function (v) { dc.rent.months = v; A.changed(true); }, { label: 'Months', help: 'docs-wz-months' }));
    body.appendChild(h('p', 'pdm-wz-qt', 'Paid by'));
    body.appendChild(chips([['Bank transfer', 'Bank transfer'], ['UPI', 'UPI'], ['Cash', 'Cash'], ['Cheque', 'Cheque']], (dc.rent && dc.rent.mode) || '', function (v) { dc.rent.mode = v; A.changed(true); }, { label: 'Paid by' }));
  };
  STEP.letter = function (body) {
    body.appendChild(A.field('Subject', 'letter.subject'));
    body.appendChild(A.field('Salutation', 'letter.salutation', { placeholder: 'Dear Ms Reyes' }));
    body.appendChild(A.field('Letter', 'letter.body', { kind: 'textarea', rows: 8 }));
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Closing', 'letter.closing'));
    box.appendChild(A.field('Signed by', 'sign.name'));
    body.appendChild(box);
  };
  STEP.ship = function (body, dc) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('Carrier', 'ship.carrier'));
    if (D.KINDS[dc.kind].items === 'delivery') { box.appendChild(A.field('Vehicle no.', 'ship.vehicle')); box.appendChild(A.field('Delivery date', 'deliveryDate', { kind: 'date' })); }
    else { box.appendChild(A.field('Mode', 'ship.mode', { placeholder: 'Sea, air, road' })); box.appendChild(A.field('Port of loading', 'ship.from')); box.appendChild(A.field('Port of discharge', 'ship.to')); }
    body.appendChild(box);
  };
  STEP.stmt = function (body) {
    var box = h('div', 'pdm-wz-form pdm-wz-two');
    box.appendChild(A.field('From', 'periodFrom', { kind: 'date' }));
    box.appendChild(A.field('To (statement date)', 'date', { kind: 'date' }));
    box.appendChild(A.field('Balance brought forward', 'opening', { inputmode: 'decimal' }));
    body.appendChild(box);
  };

  /* ---------- screens ---------- */
  function intro(main, dc) {
    var t = D.kindTitle(dc.kind, dc.country).toLowerCase(), s = st();
    var card = h('section', 'pdm-wz pdm-wz-intro', null, { 'aria-labelledby': 'pdm-wz-h' });
    var resumed = s.source === 'resume', n = steps(dc).length;
    card.appendChild(h('p', 'pdm-wz-kicker', esc(resumed ? 'Picked up where you left off' : s.source === 'previous' ? 'Started from your last ' + t : 'Your new ' + t)));
    card.appendChild(h('h3', 'pdm-wz-h', esc(resumed ? 'Your ' + t + ' is as you left it' : 'Pick a look'), { id: 'pdm-wz-h', tabindex: '-1' }));
    if (resumed) {
      var rs = h('div', 'pdm-wz-resume');
      rs.appendChild(h('p', 'pdm-wz-sub', 'Your changes were saved on this device' + (dc.number ? ', as ' + esc(dc.number) : '') + '.'));
      rs.appendChild(btn('btn btn-sm btn-ghost', 'Start a new one', function () { if (A.startOver) A.startOver(); }, { 'data-act': 'wz-start-over' }));
      card.appendChild(rs);
    } else card.appendChild(h('p', 'pdm-wz-sub', esc('You can change it any time. Then ' + n + ' short questions' + (s.source === 'previous' ? '; the client, lines and terms from last time are filled in.' : ' and it is done.'))));
    looks(card, dc);
    var smp = A.sampleBox();
    if (smp) card.appendChild(smp);
    /* the quiet second way in: everything on one page */
    var quiet = h('div', 'pdm-wz-quiet');
    quiet.appendChild(btn('pdm-wz-link', 'Show all fields instead', function () { A.setMode('full'); }, { 'data-v': 'full', 'data-act': 'wz-to-full', 'data-le-help': 'docs-mode-full' }));
    quiet.appendChild(btn('pdm-wz-link', 'It looks right, finish', function () { s.wiz.step = n; rerender(); A.schedule(0); }, { 'data-v': 'finish', 'data-act': 'wz-finish', 'data-le-help': 'docs-wz-finish' }));
    card.appendChild(quiet);
    main.appendChild(card);
  }
  function stepView(main, id, i, list, dc) {
    var n = list.length, card = h('section', 'pdm-wz', null, { 'aria-labelledby': 'pdm-wz-h', 'data-step': id });
    /* one progress line; each part of it goes to its question */
    var pr = h('nav', 'pdm-wz-progress', null, { 'aria-label': 'Questions' });
    var ol = h('ol', 'pdm-wz-segs');
    list.forEach(function (x, k) {
      var li = h('li', k < i ? 'is-done' : k === i ? 'is-on' : '');
      li.appendChild(btn('', '', function () { s0().step = k; rerender(); A.schedule(0); }, { 'aria-label': 'Step ' + (k + 1) + ': ' + TITLES[x](dc), 'aria-current': k === i ? 'step' : null }));
      ol.appendChild(li);
    });
    pr.appendChild(ol);
    pr.appendChild(h('span', 'pdm-wz-count', 'Step ' + (i + 1) + ' of ' + n));
    card.appendChild(pr);
    card.appendChild(h('h3', 'pdm-wz-h', esc(TITLES[id](dc)), { id: 'pdm-wz-h', tabindex: '-1' }));
    if (HINTS[id]) card.appendChild(h('p', 'pdm-wz-sub', esc(HINTS[id])));
    var body = h('div', 'pdm-wz-body');
    STEP[id](body, dc);
    card.appendChild(body);
    /* the quiet ways out; Back and Next are in the bar below */
    var quiet = h('div', 'pdm-wz-quiet');
    if (i < n - 1) quiet.appendChild(btn('pdm-wz-link', 'Skip to finish', function () { s0().step = n; rerender(); A.schedule(0); }, { 'data-act': 'wz-skip', 'data-le-help': 'docs-wz-skip' }));
    quiet.appendChild(btn('pdm-wz-link', 'All fields', function () { A.setMode('full'); }, { 'data-act': 'wz-to-full', 'data-le-help': 'docs-mode-full' }));
    card.appendChild(quiet);
    card.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') { e.preventDefault(); go(1); } });
    /* the field being typed in is the part that lights up */
    card.addEventListener('focusin', function (e) { var el = e.target, p = el && el.getAttribute && (el.getAttribute('data-path') || el.getAttribute('data-wz-key')); s0().at = p ? el : null; if (st().last) mark(st().last); });
    main.appendChild(card);
  }
  function s0() { return st().wiz; }

  /* ---------- the page beside or above the question, with the part being filled lit up ---------- */
  var KEYS = { from: 'from', to: 'billTo', when: 'dueDate', pay: 'payment', items: 'description', employee: 'employee', period: 'payPeriod', earnings: 'earnings', ship: 'carrier', stmt: 'opening' };
  /* what the step prints: the words to look for on the drawn page */
  function wordsOf(id, dc) {
    var out = [], add = function (v) { String(v == null ? '' : v).split(/\r?\n/).forEach(function (x) { x = x.trim(); if (x.length > 1) out.push(x); }); };
    var party = function (p) { ['name', 'contact', 'address', 'email', 'phone', 'website', 'gstin', 'pan', 'vat', 'ein', 'abn'].forEach(function (k) { add(p && p[k]); }); };
    var date = function (v) { if (v) add(D.formatDate(v, dc.country, dc.dateStyle === 'long' ? 'long' : 'num')); };
    var r = dc.rent || {}, l = dc.letter || {}, e = dc.employee || {}, sh = dc.ship || {};
    if (id === 'from') party(dc.seller);
    else if (id === 'to') { party(dc.buyer); if (dc.shipTo) party(dc.shipTo); }
    else if (id === 'items') (dc.items || []).forEach(function (x) { add(x.description); add(x.project); add(x.dims); add(x.amount); });
    else if (id === 'when') { add(dc.number); date(dc.date); date(dc.due); date(dc.valid); date(dc.deliveryDate); }
    else if (id === 'pay') { add(dc.payment); add(dc.payQr && dc.payQr.on && (dc.payQr.upi || dc.payQr.iban || dc.payQr.pixKey)); }
    else if (id === 'employee') { ['name', 'id', 'title', 'department'].forEach(function (k) { add(e[k]); }); add(dc.purpose); }
    else if (id === 'period') { date(dc.payDate); add(e.days); add(e.bank); }
    else if (id === 'earnings') (dc.earnings || []).concat(dc.deductions || []).forEach(function (x) { add(x.label); add(x.amount); });
    else if (id === 'people') { add(r.tenant); add(r.landlord); add(r.landlordPan); }
    else if (id === 'rent') { add(r.amount); }
    else if (id === 'letter') { add(l.subject); add(l.salutation); add(l.body); add(l.closing); }
    else if (id === 'ship') { add(sh.carrier); add(sh.vehicle); add(sh.mode); add(sh.from); add(sh.to); date(dc.deliveryDate); }
    else if (id === 'stmt') { date(dc.periodFrom); date(dc.date); add(dc.opening); }
    return out;
  }
  function norm(s) { return String(s).toLowerCase().replace(/[\s\u00a0]+/g, ''); }
  /* where those words are: { page, x, y, w, h } in points, the largest group of them, or null */
  /* how wide a piece of text is drawn, the space between its letters included */
  function wide(o) { return R._internals.rawWidth(o.face, o.s) * o.size + (o.ls || 0) * Math.max(0, Array.from(o.s).length - 1); }
  function find(res, words, whole, pay) {
    var want = words.map(norm).filter(Boolean), best = null;
    res.pages.slice(0, 3).forEach(function (pg, pi) {
      if (best && whole) return;
      var hits = [];
      pg.ops.forEach(function (o) {
        if (o.t === 'path' && o.pay && pay) { var q = /^M([\d.]+) ([\d.]+)/.exec(o.d), nums = o.d.match(/H([\d.]+)/g), ys = o.d.match(/V([\d.]+)/g); if (q && nums && ys) hits.push({ x0: +q[1], y0: +q[2], x1: Math.max.apply(null, nums.map(function (v) { return +v.slice(1); })), y1: Math.max.apply(null, ys.map(function (v) { return +v.slice(1); })), n: 40 }); return; }
        if (o.t !== 'text' || o.wm || o.rot) return;
        var n = norm(o.s); if (n.length < 2) return;
        var ok = want.some(function (v) { return v === n || (n.length > 3 && v.indexOf(n) >= 0 && (n.length > 8 || v.indexOf(n) === 0 || v.slice(-n.length) === n)) || (v.length > 3 && n.indexOf(v) >= 0); });
        if (ok) hits.push({ x0: o.x, y0: o.y - o.size * (o.face && o.face.side ? 1.15 : 0.95), x1: o.x + wide(o), y1: o.y + o.size * 0.35, n: 1 + Math.min(12, n.length) });
      });
      hits.sort(function (a, b) { return a.y0 - b.y0; });
      var groups = [];
      hits.forEach(function (b) {
        var g = groups.filter(function (x) { return whole || (b.y0 - x.y1 < 14 && b.x0 - x.x1 < 30 && x.x0 - b.x1 < 30); })[0];
        if (!g) groups.push(Object.assign({ page: pi }, b));
        else { g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); g.n += b.n; }
      });
      groups.forEach(function (g) { if (!best || g.n > best.n * 1.05) best = g; });
    });
    /* a line that belongs to the block, such as the state under an address */
    if (best && !pay) res.pages[best.page].ops.filter(function (o) { return o.t === 'text' && !o.wm && !o.rot && Math.abs(o.x - best.x0) < 1; }).sort(function (a, b) { return a.y - b.y; }).forEach(function (o) {
      if (best.y1 - best.y0 > 24 && o.y > best.y1 && o.y - o.size * 0.95 - best.y1 < 3) { best.y1 = o.y + o.size * 0.3; best.x1 = Math.max(best.x1, o.x + wide(o)); }
    });
    return best ? { page: best.page, x: best.x0 - 6, y: best.y0 - 5, w: best.x1 - best.x0 + 12, h: best.y1 - best.y0 + 10 } : null;
  }
  /* The row of one line: its words, then everything else on the same rows of the table. A row starts at its own words and
     ends where the next line's words (or the line drawn under the row) begin. */
  function rowOf(res, dc, n) {
    var it = (dc.items || [])[n]; if (!it) return null;
    var words = [it.description, it.project, it.ref, it.category].filter(function (x) { return String(x || '').trim().length > 1; });
    if (!words.length) return null;
    var same = function (x) { return x && String(x.description || x.project || x.ref || '') === String(it.description || it.project || it.ref || ''); };
    var before = dc.items.slice(0, n).filter(same).length, seen = 0, first = norm(String(words[0]).split(/\r?\n/)[0]);
    for (var p = 0; p < res.pages.length; p++) {
      var ops = res.pages[p].ops.filter(function (o) { return o.t === 'text' && !o.wm && !o.rot; });
      for (var i = 0; i < ops.length; i++) {
        var o = ops[i], s = norm(o.s);
        if (s.length < 2 || first.indexOf(s) !== 0 || (s.length < first.length && s.length < 5) || seen++ < before) continue;
        var top = o.y - o.size, all = words.map(norm).join(' ');
        /* the wrapped rest of the description, straight below its first words */
        var end = o.y + o.size * 0.35, x0 = o.x, x1 = o.x, step = o.size * 2.2;
        for (var j = i + 1; j < ops.length; j++) { var q = ops[j]; if (Math.abs(q.x - o.x) < 1 && q.y > end - 1 && q.y - end < step && (all.indexOf(norm(q.s)) > 0 || q.size < o.size)) end = q.y + q.size * 0.35; else if (q.y > end + step) break; }
        var next = dc.items[n + 1], nw = next && norm(String(next.description || next.project || next.ref || '').split(/\r?\n/)[0]);
        /* stop at the rule under the row, so nothing of the sums is taken in */
        res.pages[p].ops.forEach(function (l) { if (l.t === 'line' && Math.abs(l.y1 - l.y2) < 0.5 && l.x1 <= o.x + 2 && l.x2 > o.x + 60 && l.y1 > o.y && l.y1 < end + 12) end = Math.min(end, l.y1 - 1); });
        ops.forEach(function (t) {
          if (t.y - t.size * 0.3 < top || t.y > end + 1 || (nw && t !== o && nw.length > 4 && norm(t.s) === nw && t.y > o.y)) return;
          if (!inTable(res, t, o)) return;
          x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x + wide(t));
        });
        return { page: p, x: x0 - 6, y: top - 3, w: x1 - x0 + 12, h: end - top + 7 };
      }
    }
    return null;
  }
  /* on the lines' own part of the page: some designs have a panel or a strip beside the table */
  function inTable(res, t, o) {
    var des = R.design(res.design), L = R.kit.LAYOUTS[des.layout], c = { x0: 0, x1: res.W, W: res.W, H: res.H, M: { l: 0, r: 0, t: 0, b: 0 }, doc: res.doc, D: des, col: {} };
    if (des.header === 'side') return t.x > (des.sideW || 176);
    if (L && L.geo) { c.x0 = des.margin || 48; c.x1 = res.W - c.x0; try { L.geo(c); } catch (e) { return true; } }
    void o;
    return t.x >= (c.ix != null ? c.ix : c.x0) - 2 && t.x <= c.x1 + 2;
  }
  function region(res) {
    var dc = res.doc, w = s0(), id = steps(st().doc)[w.step], el = w.at && w.at.isConnected ? w.at : null, r = null;
    if (!id) return null;
    if (el) {
      var v = el.type === 'date' ? (el.value ? D.formatDate(el.value, dc.country, dc.dateStyle === 'long' ? 'long' : 'num') : '') : el.tagName === 'SELECT' ? '' : el.value;
      if (el.getAttribute('data-wz-key')) { var it = dc.items && dc.items[openLine(st().doc)]; v = el.value && it && it.description ? it.description : ''; }
      if (String(v).trim().length > 1) r = find(res, String(v).split(/\r?\n/), true);
    }
    if (id === 'items') { var ln = rowOf(res, dc, openLine(st().doc)); if (ln) return ln; }
    r = r || find(res, wordsOf(id, dc), id === 'items' || id === 'earnings' || id === 'letter', id === 'pay');
    if (!r) { /* nothing typed yet: the place where it goes, by its label */
      var key = id === 'to' && R.kit.partyBlocks(dc)[0] ? R.kit.partyBlocks(dc)[0][0] : KEYS[id];
      if (key) r = find(res, [D.label(key, { lang: (D.COUNTRIES[dc.country] || {}).lang, labels: dc.labels || 'en' }).a], true);
    }
    return r;
  }
  /* called by the studio after each drawing of the page, and when another field is tapped */
  function mark(res) {
    var s = st(); if (!s || !A || !res || !res.pages) return;
    var r = null, W = A.W(), el = $('.pdm-lens', main);
    try { r = region(res); } catch (e) { r = null; }
    var figs = $$('.pdm-pages .pdm-page', W), key = r ? s0().step + ':' + [r.page, r.x, r.y, r.w, r.h].map(Math.round).join() : '';
    $$('.pdm-hl', W).forEach(function (x) { x.remove(); });
    var ring = function () { return h('span', 'pdm-hl' + (key !== s0().lit ? ' is-new' : ''), null, { 'aria-hidden': 'true', style: 'left:' + (r.x / res.W * 100) + '%;top:' + (r.y / res.H * 100) + '%;width:' + (r.w / res.W * 100) + '%;height:' + (r.h / res.H * 100) + '%' }); };
    if (r && figs[r.page]) {
      figs[r.page].appendChild(ring());
      if (r.page && key !== s0().lit) { var box = $('.pdm-pages', W); if (box.offsetParent) box.scrollTo({ top: figs[r.page].offsetTop - box.offsetTop }); }
    }
    if (el && el.getClientRects().length) lens(el, res, r, ring);
    s0().lit = key;
  }
  /* the close-up on a phone: the same page, moved and scaled so the lit part fills the strip */
  function lens(el, res, r, ring) {
    var page = $('.pdm-lens-page', el), pi = r ? r.page : 0, bw = el.clientWidth, bh = el.clientHeight, full = el.classList.contains('is-open');
    if (el.__res !== res || el.__pi !== pi) { page.innerHTML = R.toSVG(res.pages[pi], { width: res.W, label: 'Your page' }); el.__res = res; el.__pi = pi; page.style.width = res.W + 'px'; page.style.height = res.H + 'px'; }
    if (r) page.appendChild(ring());
    var k, x, y;
    if (full) { k = Math.min((bw - 24) / res.W, (bh - 88) / res.H); x = (bw - res.W * k) / 2; y = Math.max(12, (bh - 72 - res.H * k) / 2); }
    else {
      var b = r || { x: 0, y: 0, w: res.W, h: 120 };
      k = Math.max(bw / res.W, Math.min(1.35, bw / (b.w + 36), bh / (b.h + 24)));
      x = Math.min(0, Math.max(bw - res.W * k, bw / 2 - (b.x + b.w / 2) * k));
      y = Math.min(0, Math.max(bh - res.H * k, (b.h * k > bh - 56 ? 8 - b.y * k : (bh - 40) / 2 - (b.y + b.h / 2) * k)));
    }
    page.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')';
  }
  function lensEl(old) {
    if (old) { old.classList.remove('is-open'); return old; }
    var el = h('div', 'pdm-lens', '<div class="pdm-lens-page"></div>');
    var b = btn('pdm-lens-btn', A.ic('eye') + '<span>See the whole page</span>', function () {
      var on = el.classList.toggle('is-open');
      b.innerHTML = on ? '<span>Back to the question</span>' : A.ic('eye') + '<span>See the whole page</span>';
      b.setAttribute('aria-expanded', String(on));
      if (st().last) mark(st().last);
    }, { 'data-act': 'wz-page', 'aria-expanded': 'false', 'data-le-help': 'docs-wz-page' });
    el.appendChild(b);
    return el;
  }

  function done(main, dc) {
    var t = D.kindTitle(dc.kind, dc.country), s = st();
    var nMiss = A.checks ? A.checks(dc).filter(function (c) { return !c.ok && c.level === 'need'; }).length : 0;
    if (A.madeNote) A.madeNote(main);
    var card = h('section', 'pdm-wz pdm-wz-done', null, { 'aria-labelledby': 'pdm-wz-h' });
    card.appendChild(h('div', 'pdm-wz-ok', A.ic('check')));
    card.appendChild(h('h3', 'pdm-wz-h', esc(!nMiss && dc.sampleMark ? 'Almost ready, sample details left' : nMiss ? 'Almost ready, ' + nMiss + (nMiss === 1 ? ' thing' : ' things') + ' missing' : 'Your ' + t.toLowerCase() + ' is ready'), { id: 'pdm-wz-h', tabindex: '-1' }));
    var facts = [];
    if (dc.buyer && dc.buyer.name) facts.push('For ' + dc.buyer.name);
    var m = moneyOf(dc);
    if (m) facts.push(m);
    if (dc.due && D.KINDS[dc.kind].due) facts.push('due ' + D.formatDate(dc.due, dc.country));
    card.appendChild(h('p', 'pdm-wz-sub', esc(facts.join(' · ') || R.design(dc.design).name + ' design')));
    var smp = A.sampleBox('pdm-wz-warn');
    if (smp) card.appendChild(smp);
    /* what is missing, as "Almost ready, N things missing" with each item linking to its field; Download stays allowed */
    var todo = A.todo ? A.todo(A.checks(dc), true) : null;
    if (todo) card.appendChild(todo);
    var acts = h('div', 'pdm-wz-acts');
    var dl = btn('btn btn-primary pdm-go', A.ic('download') + '<span>Download PDF</span>', function () { A.download(dl); }, { 'data-act': 'docs-pdf', 'data-le-help': 'docs-pdf' });
    acts.appendChild(dl);
    if (A.canShare()) { var sh = btn('btn', A.ic('share') + '<span>Share</span>', function () { A.share(sh); }, { 'data-act': 'docs-share', 'data-le-help': 'share.documents' }); acts.appendChild(sh); }
    card.appendChild(acts);
    inlinePreview(card, dc, 'pdm-wz-done-pv');
    if (A.need('stamp') !== 'hidden') {
      card.appendChild(h('p', 'pdm-wz-qt', 'Stamp on the page'));
      card.appendChild(chips([['', 'None'], ['paid', 'Paid'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['draft', 'Draft']], dc.stamp || '', function (v) { dc.stamp = v; A.changed(true); }, { label: 'Stamp', help: 'docs-stamp' }));
    }
    card.appendChild(h('p', 'pdm-wz-qt', 'More'));
    /* the customer said yes: the next document, with the same lines and the same total */
    if (A.turns && A.turns().length) card.appendChild(btn('btn pdm-wz-turn', 'Turn into...', function () { A.turn(); }, { 'data-act': 'docs-turn', 'data-le-help': 'docs-turn' }));
    var more = h('div', 'pdm-wz-row');
    if (A.openInStudio) more.appendChild(btn('btn btn-sm btn-ghost', 'Edit in the PDF Studio', function (e) { A.openInStudio(e.currentTarget); }, { 'data-act': 'docs-studio' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Edit all fields', function () { A.setMode('full'); }, { 'data-act': 'wz-full', 'data-le-help': 'docs-mode-full' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Change the design', function () { A.gallery(); }, { 'data-act': 'wz-look' }));
    more.appendChild(btn('btn btn-sm btn-ghost', 'Make another', function () { A.openNew(dc.kind, dc.country, 'wizard'); }, { 'data-act': 'wz-another', 'data-le-help': 'docs-wz-another' }));
    card.appendChild(more);
    main.appendChild(card);
    s.wiz.finished = true;
  }
  /* on a phone the preview sits in the screen itself (on a desktop it is beside it) */
  function inlinePreview(card, dc, cls) {
    var box = h('div', 'pdm-wz-pv ' + cls, '<span class="skel"></span>', { 'aria-hidden': 'true' });
    card.appendChild(box);
    var phone = global.matchMedia ? global.matchMedia('(max-width: 900px)').matches : false;
    if (!phone) return;
    R.layout(D.clone(dc), { single: true }).then(function (res) { return R.webFonts(res).then(function () { if (box.isConnected) box.innerHTML = R.toSVG(res.pages[0], { width: res.pages[0].w, label: 'Preview' }); }); }).catch(function () { box.innerHTML = ''; });
  }

  /* ---------- navigation ---------- */
  function go(delta) {
    var s = st(), n = steps(s.doc).length;
    s.wiz.step = Math.max(-1, Math.min(n, s.wiz.step + delta));
    s.wiz.at = null; s.wiz.line = 0;
    s.wiz.newClient = false; s.wiz.editClient = false; s.wiz.quick = false;
    rerender();
    A.schedule(0);
  }
  function foot(dc) {
    var W = A.W(), acts = $('.pdm-foot-acts', W), msg = $('.pdm-foot-msg', W), s = st(), n = steps(dc).length, i = s.wiz.step;
    acts.innerHTML = '';
    if (i >= 0) acts.appendChild(btn('btn btn-ghost', A.ic('back') + '<span>Back</span>', function () { go(-1); }, { 'data-act': 'wz-back' }));
    if (i < 0) {
      acts.appendChild(btn('btn btn-primary pdm-go', '<span>Fill it in</span>' + A.ic('chevron'), function () { go(1); }, { 'data-act': 'wz-next' }));
    } else if (i < n) {
      acts.appendChild(btn('btn btn-primary pdm-go', '<span>' + (i === n - 1 ? 'Finish' : 'Next') + '</span>' + A.ic('chevron'), function () { go(1); }, { 'data-act': 'wz-next' }));
    } else {
      acts.appendChild(btn('btn btn-ghost', A.ic('save') + '<span>Save draft</span>', function () { A.saveDraft(false); }, { 'data-act': 'docs-save', 'data-le-help': 'docs-save' }));
    }
    if (msg) { msg.textContent = i < 0 ? 'Next: ' + n + ' short questions' : i < n ? 'Everything is optional and saved as you type.' : 'Done. Download it, or keep editing.'; msg.classList.remove('is-warn'); }
  }

  function render(el, api) {
    A = api; main = el;
    var s = st(), dc = s.doc, list = steps(dc), i = s.wiz.step;
    var keep = $('.pdm-body', A.W()).scrollTop, old = $('.pdm-lens', el), at = i >= 0 && i < list.length;
    if (s.wiz.at && !el.contains(s.wiz.at)) s.wiz.at = null;
    if (old) old.remove();
    el.innerHTML = '';
    var bar = h('div', 'pdm-modebar');
    var g = h('div', 'seg pdm-mode', null, { role: 'group', 'aria-label': 'How to fill it in' });
    [['wizard', 'Guided'], ['full', 'All fields']].forEach(function (m) { g.appendChild(btn('', esc(m[1]), function () { A.setMode(m[0]); }, { 'data-mode': m[0], 'aria-pressed': String(m[0] === 'wizard'), 'data-le-help': 'docs-mode-' + m[0] })); });
    bar.appendChild(g);
    el.appendChild(bar);
    if (at) el.appendChild(lensEl(old));
    if (i < 0) intro(el, dc);
    else if (i >= list.length) done(el, dc);
    else stepView(el, list[i], i, list, dc);
    foot(dc);
    if (s.last) mark(s.last);
    if (s.wiz.lastShown !== i) { s.wiz.lastShown = i; $('.pdm-body', A.W()).scrollTop = 0; setTimeout(function () { var hh = $('#pdm-wz-h', el); if (hh && d.activeElement === d.body) hh.focus({ preventScroll: true }); }, 20); }
    else $('.pdm-body', A.W()).scrollTop = keep;
  }

  PS.docs3.wizard = { render: render, steps: steps, go: go, mark: mark, version: 2 };
})(window);
