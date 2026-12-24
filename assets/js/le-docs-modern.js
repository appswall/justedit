/* JustEdit documents: the Modern designs (LE.docsModern), loaded on demand by le-docs-render.js with the premium ones.
   The other designs change the header and the colours of one page plan. Each design here has a page plan of its own: where
   the amount, the names, the lines and the payment code sit. A plan is { geo, page, header, foot }:
     geo(ctx)          the columns of the page, what is kept free at the foot
     page(ctx, first)  what lies under a page (a panel, a strip of paper, a rail)
     header(ctx)       everything above the lines; answers { meta, parties, payTop } for what it has printed
     foot(ctx)         what sits at the foot of the last page
   with table styles (stack: one line per item with its details below it) and totals styles (hero, card, slim, banner).
   The bodies in le-docs-render.js still print every legal field, tax line and total, so nothing can go missing here.
   Text on a fill picks its own ink by contrast (4.5:1), the accent colour and the logo always apply, and every fill has a
   plain fallback for black-and-white printing. ctx.gap() opens up or tightens with the length of the document. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var R = LE.docsRender, D = LE.docs;
  if (!R || !R.kit || !D || LE.docsModern) return;
  var K = R.kit, mix = R.mix, contrast = R.contrast, inkOn = R.inkOn;

  /* ---------------------------------------------------------------------------------------------------------------
     Colour on fills
     --------------------------------------------------------------------------------------------------------------- */
  function solid(c) { for (var i = 0; i < 12 && contrast(c, inkOn(c)) < 4.7; i++) c = mix(c, inkOn(c) === '#FFFFFF' ? '#000000' : '#FFFFFF', 0.06); return c; }
  function quiet(ink, bg, t) { t = t || 0.24; var m = mix(ink, bg, t); while (t > 0.02 && contrast(m, bg) < 4.7) { t -= 0.03; m = mix(ink, bg, Math.max(0, t)); } return m; }
  /* the inks for text on a fill: { bg, ink, muted } */
  function on(bg) { bg = solid(bg); var i = inkOn(bg); return { bg: bg, ink: i, muted: quiet(i, bg) }; }
  function page(ctx) { return { bg: ctx.col.paper || '#FFFFFF', ink: ctx.col.ink, muted: ctx.col.muted }; }
  function tint(ctx, t) { var bg = mix(ctx.col.accent, '#FFFFFF', t); return { bg: bg, ink: ctx.col.ink, muted: quiet(ctx.col.ink, bg, 0.3) }; }
  function big(ctx) { return contrast(ctx.col.accent, ctx.col.paper || '#FFFFFF') >= 3 ? ctx.col.accent : ctx.col.ink; } /* the accent as large type */

  /* ---------------------------------------------------------------------------------------------------------------
     Pieces every plan uses. y is the top of a piece; each answers the height it took.
     --------------------------------------------------------------------------------------------------------------- */
  function fit(ctx, s, o, maxW, min) { var w = ctx.width(s, o); return w > maxW ? Math.max(min || 6, o.size * maxW / w * 0.99) : o.size; }
  function line(ctx, x, base, s, f, size, color, o) { return ctx.text(x, base, s, Object.assign({ f: f, size: size, color: color }, o || {})); }
  function title(ctx) { var t = ctx.title; return t.a ? t.a + (t.b ? ' / ' + t.b : '') : ''; }
  function headline(ctx) { return title(ctx) || sellerName(ctx); }
  function number(ctx) { return String(ctx.doc.number || '').trim(); }
  function sellerName(ctx) { return (ctx.doc.seller || {}).name || 'Your business name'; }
  function lab(ctx, key) { return K.metaLabel(ctx, key).a; }
  /* the one figure a document is about */
  function hero(ctx) {
    var doc = ctx.doc, k = doc.kind, items = (D.KINDS[k] || {}).items, t;
    if (k === 'rent-receipt') return { label: 'Rent received', value: ctx.money(K.rentAmount(doc)) };
    if (items === 'sale') {
      t = D.totals(doc);
      if (k === 'receipt') return { label: ctx.L('received').a, value: ctx.money(t.paid) };
      if (k === 'invoice' || k === 'tax-invoice') return { label: ctx.L(t.paid ? 'balanceDue' : 'totalDue').a, value: ctx.money(t.due) };
      return { label: ctx.L('total').a, value: ctx.money(t.total) };
    }
    if (items === 'statement') return { label: ctx.L('closing').a, value: ctx.money(D.statementTotals(doc).closing) };
    if (items === 'payslip') return { label: ctx.L('netPay').a, value: ctx.money(D.payslipTotals(doc).net) };
    if (items === 'expense') return { label: ctx.L('reimburse').a, value: ctx.money(D.expenseTotals(doc).due) };
    if (items === 'time') { t = D.timeTotals(doc); return t.billable ? { label: ctx.L('total').a, value: ctx.money(t.amount) } : { label: ctx.L('totalHours').a, value: D.formatNumber(t.hours, 2, D.styleOf(doc)) }; }
    return null;
  }
  /* the date that matters: due, valid until, deliver by, else the date of the document */
  function when(ctx) {
    var rows = K.metaRows(ctx), pick = null;
    ['dueDate', 'validUntil', 'deliveryDate', 'issueDate', 'date'].some(function (key) { pick = rows.filter(function (r) { return r[0] === key; })[0]; return pick; });
    return pick ? { key: pick[0], label: lab(ctx, pick[0]), value: pick[1] } : null;
  }
  /* logo (on a white tile when it sits on a fill), answers its height */
  function logo(ctx, x, y, maxW, maxH, fill, right) {
    if (!ctx.doc.logo) return 0;
    var s = K.logoSize(ctx, maxW, maxH), lx = right ? x - s.w : x;
    if (fill) ctx.rect(lx, y, s.w + 12, s.h + 12, { fill: '#FFFFFF', r: 4 });
    ctx.image(ctx.doc.logo, lx + (fill ? 6 : 0), y + (fill ? 6 : 0), s.w, s.h);
    return s.h + (fill ? 12 : 0);
  }
  /* the logo and the name of the business */
  function brand(ctx, x, y, w, size, C, o) {
    o = o || {};
    if (o.lead && !title(ctx)) return logo(ctx, x, y, Math.min(w, 170), o.logoH || 40, o.fill); /* a letter: the name is the headline */
    var h = o.noLogo ? 0 : logo(ctx, x, y, Math.min(w, 170), o.logoH || 40, o.fill);
    if (h) h += 9;
    return h + ctx.para(x, y + h, sellerName(ctx), { f: o.f || 'display', size: size, color: C.ink, ls: o.ls || 0 }, w, 1.16);
  }
  function sellerLines(ctx, w) {
    var s = ctx.doc.seller || {}, out = String(s.address || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var add = function (list) { /* short ones share a line when it fits */
      var cur = '';
      list.filter(Boolean).forEach(function (v) { var t = cur ? cur + '  ·  ' + v : v; if (cur && ctx.width(t, { size: ctx.bs }) > w) { out.push(cur); cur = v; } else cur = t; });
      if (cur) out.push(cur);
    };
    add([s.email, s.phone, s.website && String(s.website).replace(/^https?:\/\//i, '')]);
    add(K.sellerIds(ctx));
    return out;
  }
  function lines(ctx, x, y, w, list, C) { var yy = y; list.forEach(function (l) { yy += ctx.para(x, yy, l, { size: whole(ctx, l, 'body', ctx.bs, w, 6), color: C.muted }, w, 1.42); }); return yy - y; }
  function small(ctx, x, y, s, C) { ctx.text(x, y + 6.4, s, { f: 'label', size: 7.2, color: C.muted }); return 13; }
  /* the longest word sets the size, so a number or a date never breaks in the middle */
  function whole(ctx, s, f, size, w, min) { var m = size; String(s).split(/\s+/).forEach(function (x) { m = Math.min(m, /@|[a-z]\.[a-z]{2}/i.test(x) ? ctx.linkSize(x, { f: f, size: size }, w) : fit(ctx, x, { f: f, size: size }, w, min || 5.6)); }); return m; }
  /* a named person or business: small label, name, address and ids */
  function who(ctx, x, y, w, key, p, which, C) {
    var h = small(ctx, x, y, ctx.Ls(key), C), n = K.honor(ctx, (p && p.name) || '');
    if (n) h += ctx.para(x, y + h, n, { f: 'bold', size: ctx.bs + 1, color: C.ink }, w, 1.3);
    return h + lines(ctx, x, y + h, w, K.partyLines(ctx, p, which), C);
  }
  function from(ctx, x, y, w, C, named) {
    var h = small(ctx, x, y, ctx.Ls('from'), C);
    if (named) h += ctx.para(x, y + h, sellerName(ctx), { f: 'bold', size: ctx.bs + 1, color: C.ink }, w, 1.3);
    return h + lines(ctx, x, y + h, w, sellerLines(ctx, w), C);
  }
  /* facts under one another: label left, value right; a long value takes the next line */
  function facts(ctx, x, y, w, rows, C) {
    var yy = y, step = ctx.bs * 1.62;
    rows.forEach(function (r) {
      var l = K.metaLabel(ctx, r[0]), lt = l.b ? l.a + ' / ' + l.b : l.a, lo = { size: ctx.bs - 0.3 }, lw = ctx.width(lt, lo);
      if (lw + ctx.width(r[1], { f: 'bold' }) + 8 <= w) { ctx.text(x, yy + ctx.bs, lt, { size: lo.size, color: C.muted }); ctx.text(x + w, yy + ctx.bs, r[1], { f: 'bold', color: C.ink, align: 'right' }); yy += step; }
      else {
        yy += ctx.para(x, yy, lt, { size: lo.size, color: C.muted }, w, 1.4);
        yy += ctx.para(x, yy, r[1], { f: 'bold', color: C.ink }, w, 1.4) + 3;
      }
    });
    return yy - y;
  }
  /* facts in a grid: label over value, n to a row */
  function grid(ctx, x, y, w, rows, n, C, o) {
    o = o || {};
    if (!rows.length) return 0;
    n = Math.max(1, Math.min(n, rows.length));
    var cw = w / n, yy = y, rh = 0;
    rows.forEach(function (r, i) {
      if (i && i % n === 0) { yy += rh + 9; rh = 0; }
      var cx = x + (i % n) * cw, l = lab(ctx, r[0]);
      ctx.text(cx, yy + 6.4, l, { f: 'label', size: fit(ctx, l, { f: 'label', size: 7.2 }, cw - 8, 5.4), color: C.muted });
      rh = Math.max(rh, 11 + ctx.para(cx, yy + 11, r[1], { f: 'bold', size: o.size || ctx.bs + 0.6, color: C.ink }, cw - 10, 1.3));
    });
    return yy + rh - y;
  }
  /* columns side by side, as wide as each other: functions (x, w) that answer a height */
  function columns(ctx, x, w, list, space) {
    list = list.filter(Boolean); space = space || 22;
    var cw = (w - space * (list.length - 1)) / Math.max(1, list.length), h = 0;
    list.forEach(function (fn, i) { h = Math.max(h, fn(x + i * (cw + space), cw) || 0); });
    return h;
  }
  /* from, to (and ship to), facts: the usual row under a headline */
  function people(ctx, x, y, w, C, o) {
    o = o || {};
    var rows = K.metaRows(ctx).filter(function (r) { return !(o.skip && o.skip.indexOf(r[0]) >= 0); });
    var list = [o.noFrom || (!o.named && !sellerLines(ctx, w).length) ? null : function (cx, cw) { return from(ctx, cx, y, cw, C, o.named); }];
    K.partyBlocks(ctx.doc).forEach(function (b) { list.push(function (cx, cw) { return who(ctx, cx, y, cw, b[0], b[1], b[2], C); }); });
    if (rows.length) list.push(function (cx, cw) { return facts(ctx, cx, y, cw, rows, C); });
    return columns(ctx, x, w, list, o.space);
  }
  /* the payment code on its own white tile, S points wide; the title and the hint under it when asked */
  function code(ctx, x, y, S, C, words) {
    var p = K.payOf(ctx);
    if (!p) return 0;
    var qr, ink = contrast(ctx.col.ink, '#FFFFFF') >= 9 ? ctx.col.ink : '#111111';
    try { qr = LE.docsPay.qrPath(p.text, x + 2, y + 2, S - 4); } catch (e) { ctx.warnings.push({ id: 'pay', text: 'The payment code could not be drawn: ' + ((e && e.message) || e) }); return 0; }
    ctx.rect(x, y, S, S, { fill: '#FFFFFF', r: ctx.D.radius ? 6 : 0 });
    ctx.op({ t: 'path', d: qr.d, fill: ink, pay: true });
    if (!words) return S;
    ctx.text(x + (words === 'left' ? 0 : S / 2), y + S + 10, p.title, { f: 'bold', size: fit(ctx, p.title, { f: 'bold', size: 8 }, S + 10, 6), color: C.ink, align: words === 'left' ? 'left' : 'center' });
    return S + 14;
  }
  /* draw something, then put a fill under it once its height is known */
  function over(ctx, fn, box) {
    var at = ctx.page.ops.length, pg = ctx.page, h = fn();
    var b = box(h); if (b) pg.ops.splice(at, 0, Object.assign({ t: 'rect', stroke: null, sw: 0.6, r: 0 }, b));
    return h;
  }
  /* logo and name on the left, the kind of document and its number on the right */
  function masthead(ctx, y, o) {
    o = o || {};
    var x0 = ctx.x0, x1 = o.x1 || ctx.x1, w = x1 - x0, C = o.C || page(ctx), t = title(ctx), n = o.noNumber ? '' : number(ctx), s = o.size || 13;
    var h = brand(ctx, x0, y, w * 0.56, s, C, { fill: o.fill, lead: o.lead });
    if (t) line(ctx, x1, y + s * 0.92, t, 'bold', fit(ctx, t, { f: 'bold', size: s }, w * 0.4), C.ink, { align: 'right' });
    if (n) line(ctx, x1, y + s * 0.92 + (t ? 13 : 0), n, 'body', ctx.bs, C.muted, { align: 'right' });
    return Math.max(h, 28);
  }

  /* ---------------------------------------------------------------------------------------------------------------
     Tables: one line per item, its details under it, the amount alone on the right
     --------------------------------------------------------------------------------------------------------------- */
  K.TABLES.stack = function (ctx, cols, rows, o) {
    var c = ctx.col, x0 = o.x0 != null ? o.x0 : ctx.x0, x1 = o.x1 != null ? o.x1 : ctx.x1, w = x1 - x0, D0 = ctx.D;
    var size = o.small ? Math.max(7, ctx.bs - 0.9) : ctx.bs, last = cols[cols.length - 1], main = cols.filter(function (k) { return k.flex; })[0] || cols[0];
    var fig = !o.small && D0.figure ? D0.figure * (ctx.room < 1 ? 0.84 : 1) : size + (o.small ? 0 : 0.8), ds = fig > 13 ? size + 2.4 : size + (o.small ? 0 : 0.5);
    var hasNum = !o.small && D0.count, nw = hasNum ? 34 : 0, dash = D0.sep === 'dash' ? [2, 2.4] : null, pad = (o.small ? 4 : 6.5) * (o.small ? 1 : ctx.room);
    function head() {
      var y = ctx.y;
      ctx.text(x0 + nw, y + 8, main.label.a, { f: 'label', size: 7.2, color: c.muted });
      ctx.text(x1, y + 8, last.label.a, { f: 'label', size: 7.2, color: c.muted, align: 'right' });
      ctx.hline(x0, x1, y + 14, dash ? c.ink : D0.sep === 'none' ? c.rule : c.ink, dash ? 0.6 : 0.8, dash);
      ctx.y = y + 14;
    }
    ctx.ensure(60);
    head();
    var count = 0;
    rows.forEach(function (r, ri) {
      var cell = r.cells, sub = r.sub || {}, amt = String(cell[last.key] == null ? '' : cell[last.key]), bits = [];
      var aw = amt ? ctx.width(amt, { f: fig > 13 ? 'display' : 'bold', size: fig }) : 0, tw = w - nw - Math.min(aw, w * 0.6) - 14;
      if (cell.qty && cell.price) bits.push(cell.qty + ' × ' + cell.price);
      cols.forEach(function (k) {
        var v = cell[k.key];
        if (k === last || k === main || k.key === 'no' || v == null || v === '' || (cell.qty && cell.price && (k.key === 'qty' || k.key === 'price'))) return;
        bits.push(k.label.a + ' ' + v + (sub[k.key] ? ' (' + sub[k.key] + ')' : ''));
      });
      var head1 = ctx.wrap(String(cell[main.key] || ''), { f: 'bold', size: ds }, tw), det = [], cur = '';
      bits.forEach(function (b) { b = b.replace(/ /g, '\u00A0'); var t = cur ? cur + '  ·  ' + b : b; if (cur && ctx.width(t, { size: size - 0.5 }) > tw) { det.push(cur); cur = b; } else cur = t; });
      if (cur) det = det.concat(ctx.wrap(cur, { size: size - 0.5 }, tw));
      if (sub[main.key]) det = det.concat(ctx.wrap(sub[main.key], { size: size - 0.5 }, tw));
      var th = head1.length * ds * 1.28 + det.length * (size - 0.5) * 1.42, rh = Math.max(th, fig) + pad * 2;
      if (ctx.y + rh > ctx.bottom()) { ctx.newPage(); head(); }
      var y = ctx.y + pad;
      if (hasNum && !r.strong) { count++; line(ctx, x0, y + ds * 0.92, ('0' + count).slice(-2), 'display', ds, big(ctx)); }
      head1.forEach(function (l, i) { ctx.text(x0 + nw, y + ds * 0.92 + i * ds * 1.28, l, { f: 'bold', size: ds }); });
      det.forEach(function (l, i) { ctx.text(x0 + nw, y + head1.length * ds * 1.28 + (size - 0.5) * (0.95 + i * 1.42), l, { size: size - 0.5, color: c.muted }); });
      if (amt) line(ctx, x1, y + fig * (fig > 13 ? 0.78 : 0.92), amt, fig > 13 ? 'display' : 'bold', aw > w * 0.6 ? fig * w * 0.6 / aw : fig, c.ink, { align: 'right' });
      ctx.y += rh;
      if (ri < rows.length - 1 && D0.sep !== 'none') ctx.hline(x0, x1, ctx.y, c.rule, 0.5, dash);
    });
    if (D0.sep !== 'none') ctx.hline(x0, x1, ctx.y, dash ? c.ink : c.rule, 0.6, dash);
    ctx.y += o.after == null ? ctx.gap(12) : o.after;
    return { cols: cols };
  };

  /* ---------------------------------------------------------------------------------------------------------------
     Totals
     --------------------------------------------------------------------------------------------------------------- */
  function sumLines(ctx, rows, x0, x1, y, C, o) {
    o = o || {};
    rows.forEach(function (r) {
      var l = r.label != null ? r.label : ctx.Ls(r.key), vw = ctx.width(r.value, { f: 'bold' }), ls = ctx.wrap(l, { size: ctx.bs }, Math.max(60, x1 - x0 - vw - 12));
      ls.forEach(function (s, i) { ctx.text(x0, y + ctx.bs + i * ctx.bs * 1.3, s, { f: r.strong ? 'bold' : 'body', color: r.strong ? C.ink : C.muted }); });
      ctx.text(x1, y + ctx.bs, r.value, { f: r.strong ? 'bold' : 'body', color: r.muted ? C.muted : C.ink, align: 'right' });
      y += ctx.bs * (1.72 + (ls.length - 1) * 1.3);
    });
    return y;
  }
  function sumLab(ctx, r) { return r.label != null ? r.label : ctx.Ls(r.key); }
  function parts(rows) { var i = rows.map(function (r) { return !!r.grand; }).indexOf(true); return i < 0 ? { a: rows, g: null, b: [] } : { a: rows.slice(0, i), g: rows[i], b: rows.slice(i + 1) }; }
  function leftOf(ctx, o, y, w) { ctx.leftY = 0; if (o.left) o.left(ctx.x0, y, w); return ctx.leftY || y; }

  /* the total as the biggest thing on the page, under a heavy rule */
  K.TOTALS.hero = function (ctx, rows, o) {
    var p = parts(rows), c = ctx.col, w = ctx.x1 - ctx.x0, sw = Math.min(236, w * 0.46), s = (ctx.D.sum || 38) * (ctx.room < 1 ? 0.8 : 1);
    ctx.ensure(rows.length * ctx.bs * 1.75 + s + 40);
    var y0 = ctx.y, y = sumLines(ctx, p.a, ctx.x1 - sw, ctx.x1, y0, page(ctx));
    y = Math.max(y, leftOf(ctx, o, y0, w - sw - 28)) + ctx.gap(8);
    if (p.g) {
      if (y + s + 26 > ctx.bottom()) { ctx.newPage(); y = ctx.y; }
      if (ctx.D.sep !== 'none') { ctx.rect(ctx.x0, y, w, 2.4, { fill: c.ink }); y += 2.4 + 8; }
      var l = sumLab(ctx, p.g), lw = ctx.width(l, { f: 'bold', size: 11 }), vs = fit(ctx, p.g.value, { f: 'display', size: s }, w - lw - 24, 14);
      line(ctx, ctx.x0, y + 11, l, 'bold', 11, c.ink);
      line(ctx, ctx.x1, y + vs * 0.8, p.g.value, 'display', vs, big(ctx), { align: 'right', ls: ctx.D.tight ? -vs * 0.03 : 0 });
      y += Math.max(vs, 14) + 8;
    }
    if (p.b.length) y = sumLines(ctx, p.b, ctx.x1 - sw, ctx.x1, y, page(ctx));
    ctx.y = y + 10; ctx.leftY = 0;
  };
  /* all the sums on one solid card */
  K.TOTALS.card = function (ctx, rows, o) {
    var p = parts(rows), w = ctx.x1 - ctx.x0, cw = Math.min(268, w * 0.52), x = ctx.x1 - cw, C = on(ctx.col.band || ctx.col.accent), in0 = x + 18, in1 = ctx.x1 - 18;
    ctx.ensure(rows.length * ctx.bs * 1.8 + 74);
    var y0 = ctx.y;
    var h = over(ctx, function () {
      var y = sumLines(ctx, p.a, in0, in1, y0 + 16, C) + 6;
      if (p.g) {
        ctx.hline(in0, in1, y, quiet(C.ink, C.bg, 0.6), 0.5); y += 10;
        var vs = fit(ctx, p.g.value, { f: 'display', size: 22 }, in1 - in0, 12);
        line(ctx, in0, y + 7, sumLab(ctx, p.g), 'bold', fit(ctx, sumLab(ctx, p.g), { f: 'bold', size: ctx.bs }, in1 - in0), C.muted);
        line(ctx, in1, y + 13 + vs * 0.86, p.g.value, 'display', vs, C.ink, { align: 'right' });
        y += 13 + vs + 6;
      }
      if (p.b.length) y = sumLines(ctx, p.b, in0, in1, y, C) + 4;
      return y - y0 + 10;
    }, function (hh) { return { x: x, y: y0, w: cw, h: hh, fill: C.bg, r: ctx.D.radius || 0 }; });
    var ly = leftOf(ctx, o, y0 + 2, x - ctx.x0 - 26);
    ctx.y = Math.max(y0 + h, ly) + 14;
  };
  /* a narrow page: sums over the full width, the payment details under them */
  K.TOTALS.slim = function (ctx, rows, o) {
    var p = parts(rows), w = ctx.x1 - ctx.x0, c = ctx.col, dash = ctx.D.sep === 'dash' ? [2, 2.4] : null;
    ctx.ensure(rows.length * ctx.bs * 1.75 + 48);
    var y = sumLines(ctx, p.a, ctx.x0, ctx.x1, ctx.y, page0(ctx)) + 5;
    if (p.g) {
      ctx.hline(ctx.x0, ctx.x1, y, c.ink, dash ? 0.6 : 1.4, dash); y += 9;
      var l = sumLab(ctx, p.g), lw = ctx.width(l, { f: 'bold', size: 11 }), vs = fit(ctx, p.g.value, { f: 'display', size: 25 }, w - lw - 14, 12);
      line(ctx, ctx.x0, y + 14, l, 'bold', 11, c.ink); line(ctx, ctx.x1, y + 16, p.g.value, 'display', vs, c.ink, { align: 'right' });
      y += 27;
      ctx.hline(ctx.x0, ctx.x1, y, c.ink, dash ? 0.6 : 1.4, dash); y += 8;
    }
    if (p.b.length) y = sumLines(ctx, p.b, ctx.x0, ctx.x1, y, page0(ctx)) + 4;
    ctx.y = y + ctx.gap(6);
    if (o.left) {
      ctx.ensure(74);
      ctx.leftY = 0; o.left(ctx.x0, ctx.y, w); ctx.y = Math.max(ctx.y, ctx.leftY) + 2; ctx.leftY = 0;
    }
  };
  /* text on the strip of white paper, whatever colour the page is */
  function page0(ctx) { return { bg: '#FFFFFF', ink: ctx.col.ink, muted: ctx.col.muted }; }
  /* the amounts run down a hanging banner that ends in the total */
  K.TOTALS.banner = function (ctx, rows, o) {
    var p = parts(rows), bw = ctx.colW, C = on(ctx.col.band), x = ctx.x1 - bw, w = x - ctx.x0, in1 = ctx.x1 - 11;
    if (!bw) return K.TOTALS.hero(ctx, rows, o);
    ctx.ensure(rows.length * ctx.bs * 1.8 + 74);
    var y0 = ctx.y - 4, y = y0, lw = Math.min(190, w * 0.46);
    function put(list) {
      list.forEach(function (r) {
        var ls = ctx.wrap(sumLab(ctx, r), { size: ctx.bs }, lw);
        ls.forEach(function (s, i) { ctx.text(x - 14, y + ctx.bs + i * ctx.bs * 1.3, s, { f: r.strong ? 'bold' : 'body', color: r.strong ? ctx.col.ink : ctx.col.muted, align: 'right' }); });
        ctx.text(in1, y + ctx.bs, r.value, { f: r.strong ? 'bold' : 'body', size: fit(ctx, r.value, { f: r.strong ? 'bold' : 'body', size: ctx.bs }, bw - 16), color: C.ink, align: 'right' });
        y += ctx.bs * (1.75 + (ls.length - 1) * 1.3);
      });
    }
    put(p.a);
    if (p.g) {
      var vs = fit(ctx, p.g.value, { f: 'display', size: 21 }, bw - 20, 9);
      y += 9; line(ctx, x - 14, y + 13, sumLab(ctx, p.g), 'bold', 12, ctx.col.ink, { align: 'right' });
      line(ctx, in1, y + 9 + vs * 0.36, p.g.value, 'display', vs, C.ink, { align: 'right' }); y += 27;
    }
    put(p.b);
    y += 14;
    if (ctx.banner) { ctx.banner.h = y - ctx.banner.y; ctx.banner = null; }
    ctx.bannerEnd = true;
    ctx.y = Math.max(y, leftOf(ctx, o, y0 + 4, w - lw - 30)) + 14;
  };

  /* ---------------------------------------------------------------------------------------------------------------
     The page plans
     --------------------------------------------------------------------------------------------------------------- */
  var L = K.LAYOUTS, ALL = { meta: true, parties: true };
  function saleLike(ctx) { return /^(sale|time|expense)$/.test((D.KINDS[ctx.doc.kind] || {}).items); }
  function under(ctx, y, v) { ctx.y = y + ctx.gap(v == null ? 20 : v); }

  /* Amount first: what is owed, when, and the code to pay it, before anything else */
  L.amount = {
    header: function (ctx) {
      var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t, C = page(ctx), H = hero(ctx), W = when(ctx), S = K.payOf(ctx) ? 104 : 0;
      y += masthead(ctx, y, { lead: true }) + ctx.gap(28);
      var top = y, vw = w - (S ? S + 30 : 0);
      if (H) {
        line(ctx, x0, y + 11, H.label, 'body', 12.5, C.muted); y += 20;
        var s = fit(ctx, H.value, { f: 'display', size: 72, ls: -2.4 }, vw, 24);
        line(ctx, x0 - s * 0.04, y + s * 0.78, H.value, 'display', s, big(ctx), { ls: -2.4 * s / 72 }); y += s * 0.86 + 12;
        if (W) { ctx.text(x0, y + 11, W.label + ' ', { size: 12.5, color: C.muted }); ctx.text(x0 + ctx.width(W.label + '  ', { size: 12.5 }), y + 11, W.value, { f: 'bold', size: 12.5 }); y += 18; }
      } else { var hl = headline(ctx); line(ctx, x0, y + 36, hl, 'display', fit(ctx, hl, { f: 'display', size: 48, ls: -1 }, w, 20), big(ctx), { ls: -1 }); y += 50; }
      if (S) y = Math.max(y, top + code(ctx, x1 - S, top, S, C, 'left'));
      y += ctx.gap(20);
      ctx.rect(x0, y, w, 3, { fill: ctx.col.ink }); y += 3 + ctx.gap(15);
      y += people(ctx, x0, y, w, C);
      under(ctx, y);
      return { meta: true, parties: true, payTop: !!S };
    }
  };

  /* Index: every label hangs in one column on the left, all content on one line down the page */
  L.index = {
    geo: function (ctx) { ctx.ix = ctx.x0; ctx.x0 = ctx.ix + 118; ctx.fx0 = ctx.ix; },
    header: function (ctx) {
      var ix = ctx.ix, x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t, C = page(ctx), c = ctx.col, H = hero(ctx), t = title(ctx);
      if (t) { line(ctx, x0 - 1.5, y + 27, t, 'display', fit(ctx, t, { f: 'display', size: 36, ls: -1 }, w, 18), c.ink, { ls: -1 }); }
      var lh = logo(ctx, ix, y + 3, 100, 34); if (!lh) ctx.rect(ix, y + 3, 24, 24, { fill: c.accent });
      y += Math.max(lh, 34) + ctx.gap(24);
      function row(label, fn) {
        ctx.hline(ix, x1, y, c.ink, 0.6); y += 9;
        ctx.wrap(label, { f: 'label', size: 8 }, x0 - ix - 14).forEach(function (l, i) { ctx.text(ix, y + 7.5 + i * 10, l, { f: 'label', size: 8, color: big(ctx) === c.ink || contrast(c.accent, C.bg) < 4.5 ? c.ink : c.accent }); });
        y += Math.max(12, fn(y)) + ctx.gap(12);
      }
      function named(name, list) { return function (y0) { var half = (w - 20) / 2, a = ctx.para(x0, y0 - 1, name, { f: 'bold', size: ctx.bs + 1.6 }, half, 1.3), b = lines(ctx, x0 + half + 20, y0, half, list, C); return Math.max(a, b); }; }
      row(ctx.Ls('from'), named(sellerName(ctx), sellerLines(ctx, (w - 20) / 2)));
      K.partyBlocks(ctx.doc).forEach(function (b) { row(ctx.Ls(b[0]), named(K.honor(ctx, (b[1] || {}).name || ''), K.partyLines(ctx, b[1], b[2]))); });
      var rows = K.metaRows(ctx);
      if (rows.length) row(ctx.Ls('reference'), function (y0) { return grid(ctx, x0, y0, w, rows, 4, C); });
      var S = K.payOf(ctx) ? 84 : 0;
      if (H) row(H.label, function (y0) {
        if (S) { code(ctx, x1 - S, y0, S, C); ctx.text(x1 - S - 12, y0 + 8, K.payOf(ctx).title, { f: 'bold', size: 8, align: 'right' }); }
        var s = fit(ctx, H.value, { f: 'display', size: 36, ls: -0.8 }, w - (S ? S + 90 : 0), 16); line(ctx, x0 - 1, y0 + s * 0.74, H.value, 'display', s, c.ink, { ls: -0.8 }); return Math.max(S, s * 0.86); });
      ctx.hline(ix, x1, y, c.ink, 0.6);
      ctx.y = y + ctx.gap(10);
      return { meta: true, parties: true, payTop: !!(S && H) };
    }
  };

  /* the one word that says what the document is: "Statement of account" → Statement, "Delivery note" → Delivery */
  function shortTitle(t) {
    if (t.length <= 12 || !/ /.test(t)) return t;
    var w = t.split(' ');
    return / (of|de|di|do|da|des|du) /i.test(t) || /^(delivery|packing|expense|purchase|timesheet)\b/i.test(t) ? w[0] : w[w.length - 1];
  }
  /* Oversize: the name of the document, too big for the page */
  L.oversize = {
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, C = page(ctx), t = ctx.title.a || K.initials(sellerName(ctx)), y;
      t = shortTitle(t); /* one word, the full title is printed below; a letter has the initials of the business */
      if (ctx.title.a && /^(Tax invoice|Proforma invoice)$/i.test(ctx.title.a)) t = ctx.title.a.split(' ')[1].replace(/^./, function (m) { return m.toUpperCase(); });
      var s = Math.min(230, 100 * (ctx.W + 14 - x0) / Math.max(1, ctx.width(t, { f: 'display', size: 100, ls: -5 }))), base = s * 0.55;
      line(ctx, x0 - s * 0.05, base, t, 'display', s, big(ctx), { ls: -s * 0.05 });
      y = Math.max(base, 30) + (/[gjpqyç,]/.test(t) ? s * 0.2 : 0) + ctx.gap(30);
      var hh = brand(ctx, x0, y, w * 0.5, 15, C), H = hero(ctx), W = when(ctx), rx = x0 + w * 0.5 + 11;
      if (title(ctx)) line(ctx, rx, y + 13, title(ctx), 'bold', fit(ctx, title(ctx), { f: 'bold', size: 15 }, w * 0.5 - 11, 9), C.ink);
      if (number(ctx)) line(ctx, rx, y + 28, number(ctx), 'body', fit(ctx, number(ctx), { size: 12 }, w * 0.5 - 24 - (H ? ctx.width(H.value, { f: 'bold', size: 12 }) : 0)), C.muted);
      if (H) { line(ctx, ctx.x1, y + 28, H.value, 'bold', 12, C.ink, { align: 'right' }); void W; }
      y += Math.max(hh, 34) + ctx.gap(20);
      y += people(ctx, x0, y, w, C, { skip: ['number'] });
      under(ctx, y);
      return ALL;
    }
  };

  /* Summary strip: who, to whom, number, date and total on one bar across the page */
  L.strip = {
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), A = on(ctx.col.accent), B = on(ctx.col.band), H = hero(ctx), W = when(ctx), t = headline(ctx);
      line(ctx, x0 - 1, y + 30, t, 'display', fit(ctx, t, { f: 'display', size: 38, ls: -1 }, w * (ctx.doc.logo ? 0.66 : 1), 18), C.ink, { ls: -1 });
      logo(ctx, ctx.x1, y, 130, 38, false, true);
      y += 38 + ctx.gap(24);
      var bw = H ? Math.max(150, Math.min(190, ctx.width(H.value, { f: 'display', size: 22 }) + 36 + (ctx.W - ctx.x1))) : 0, inner = ctx.W - bw - x0;
      var cells = title(ctx) ? [[ctx.L('from').a, sellerName(ctx), 1.3]] : [], pb = K.partyBlocks(ctx.doc)[0];
      if (pb && pb[1] && pb[1].name) cells.push([ctx.L(pb[0]).a, pb[1].name, 1.3]);
      if (number(ctx)) cells.push([ctx.L('number').a, number(ctx), 1.25]);
      if (W) cells.push([W.label, W.value, 1]);
      else if (!title(ctx)) { var sd = ctx.doc.seller || {}; if (sd.phone) cells.push(['Phone', sd.phone, 1]); if (sd.email) cells.push(['E-mail', sd.email, 1.4]); }
      var sum = cells.reduce(function (a, x) { return a + x[2]; }, 0), h = 0, cx = x0;
      over(ctx, function () {
        cells.forEach(function (x) {
          var cw = inner * x[2] / sum - 12;
          ctx.text(cx, y + 20, x[0], { f: 'label', size: fit(ctx, x[0], { f: 'label', size: 7.2 }, cw, 5.4), color: A.muted });
          h = Math.max(h, ctx.para(cx, y + 26, x[1], { f: 'bold', size: whole(ctx, x[1], 'bold', ctx.width(x[1], { f: 'bold', size: 10.5 }) > cw * 1.9 ? 8.6 : 10.5, cw), color: A.ink }, cw, 1.22));
          cx += inner * x[2] / sum;
        });
        h = Math.max(68, h + 42);
      }, function () { return { x: 0, y: y, w: ctx.W, h: h, fill: A.bg }; });
      if (H) {
        ctx.rect(ctx.W - bw, y, bw, h, { fill: B.bg });
        line(ctx, ctx.W - bw + 18, y + 20, H.label, 'label', 7.2, B.muted);
        var s = fit(ctx, H.value, { f: 'display', size: 22 }, bw - 18 - (ctx.W - ctx.x1), 11);
        line(ctx, ctx.W - bw + 18, y + h / 2 + s * 0.5 + 4, H.value, 'display', s, B.ink);
      }
      y += h + ctx.gap(20);
      y += people(ctx, x0, y, w, C, { skip: ['number'] });
      under(ctx, y);
      return ALL;
    }
  };

  /* Tiles: everything on its own white card */
  L.tiles = {
    geo: function (ctx) { ctx.x0 = 40; ctx.x1 = ctx.W - 40; ctx.M.t = 30; ctx.M.b = 46; },
    page: function (ctx) { if (!ctx.col.paper && ctx.doc.printSafe) ctx.col.tile = null; },
    header: function (ctx) {
      var a = 26, b = ctx.W - 26, w = b - a, g = 10, y = ctx.M.t - 4, C = page0(ctx), c = ctx.col, A = on(c.accent), H = hero(ctx), W = when(ctx), t = title(ctx), r = ctx.D.radius;
      function tile(x, y0, tw, h, fill) { return { x: x, y: y0, w: tw, h: h, fill: fill || '#FFFFFF', stroke: c.paper || fill ? null : c.rule, r: r }; }
      var hw = H ? w * 0.4 : 0, lw = w - (H ? hw + g : 0), h1 = 0, y0 = y, at = ctx.page.ops.length;
      h1 = 16 + brand(ctx, a + 16, y + 16, lw - 32, 17, C) + 6;
      h1 += lines(ctx, a + 16, y + h1, lw - 32, sellerLines(ctx, lw - 32), C) + 14;
      /* a rent receipt's sender is often only a name: the card says which period it is for, and which home */
      if (ctx.doc.kind === 'rent-receipt' && ctx.rentMonth) {
        line(ctx, a + 16, y + h1 + 8, lab(ctx, 'period'), 'body', 9, C.muted);
        line(ctx, a + 16, y + h1 + 27, ctx.rentMonth, 'display', fit(ctx, ctx.rentMonth, { f: 'display', size: 17 }, lw - 32, 9), C.ink);
        h1 += 36;
        var home = String((ctx.doc.rent || {}).property || '').trim();
        if (home) h1 += ctx.para(a + 16, y + h1, home, { f: 'body', size: 9.5, color: C.muted }, lw - 32, 1.35);
        h1 += 14;
      }
      h1 = Math.max(h1, 108);
      ctx.page.ops.splice(at, 0, Object.assign({ t: 'rect', sw: 0.6 }, tile(a, y0, lw, h1)));
      if (H) {
        var hx = a + lw + g;
        ctx.rect(hx, y, hw, h1, { fill: A.bg, r: r });
        line(ctx, hx + 16, y + 25, H.label, 'body', 9.5, A.muted);
        var s = fit(ctx, H.value, { f: 'display', size: 32, ls: -1 }, hw - 32, 14);
        line(ctx, hx + 16, y + 34 + s * 0.8, H.value, 'display', s, A.ink, { ls: -1 });
        if (W) { line(ctx, hx + 16, y + h1 - 16, W.label, 'body', 9, A.muted); line(ctx, hx + hw - 16, y + h1 - 16, W.value, 'bold', 9, A.ink, { align: 'right' }); }
      }
      y += h1 + g;
      var rows = K.metaRows(ctx), pbs = K.partyBlocks(ctx.doc), list = [], hh = 0;
      if (t || rows.length) list.push(function (x, cw) { var y1 = y + 14; if (t) { line(ctx, x + 16, y1 + 11, t, 'display', fit(ctx, t, { f: 'display', size: 14 }, cw - 32, 8), C.ink); y1 += 22; } return y1 - y + facts(ctx, x + 16, y1, cw - 32, rows, C) + 10; });
      pbs.forEach(function (p) { list.push(function (x, cw) { return 14 + who(ctx, x + 16, y + 14, cw - 32, p[0], p[1], p[2], C) + 14; }); });
      if (list.length) {
        var n = list.length, cw = (w - g * (n - 1)) / n;
        at = ctx.page.ops.length;
        hh = columns(ctx, a, w, list, g);
        for (var i = 0; i < n; i++) ctx.page.ops.splice(at + i, 0, Object.assign({ t: 'rect', sw: 0.6 }, tile(a + i * (cw + g), y, cw, hh)));
        y += hh + g;
      }
      ctx.y = y + 8;
      return ALL;
    }
  };

  /* Ground: the colour lies at the foot of the page and carries the total, the date and the payment code */
  function lastPage(ctx) { return (ctx.page = ctx.pages[ctx.pages.length - 1]); }
  L.ground = {
    geo: function (ctx) { ctx.footH = 158; ctx.reserve = ctx.footH - ctx.M.b + 12; },
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), t = title(ctx);
      var bh = brand(ctx, x0, y, w * 0.52, 21, C, { ls: -0.4 });
      if (t) line(ctx, ctx.x1, y + 18, t, 'display', fit(ctx, t, { f: 'display', size: 21, ls: -0.4 }, w * 0.44, 11), big(ctx), { align: 'right', ls: -0.4 });
      y += Math.max(26, bh) + ctx.gap(28);
      y += people(ctx, x0, y, w, C);
      under(ctx, y, 24);
      return { meta: true, parties: true, payTop: !!K.payOf(ctx) };
    },
    foot: function (ctx) {
      var pg = lastPage(ctx), A = on(ctx.col.accent), h = ctx.footH, y = ctx.H - h, H = hero(ctx), W = when(ctx), S = K.payOf(ctx) ? 98 : 0, x0 = ctx.x0, w = ctx.x1 - x0 - (S ? S + 28 : 0);
      ctx.rect(0, y, ctx.W, h, { fill: A.bg });
      if (H) {
        line(ctx, x0, y + 32, H.label, 'body', 12, A.muted);
        var s = fit(ctx, H.value, { f: 'display', size: 54, ls: -1.8 }, w, 20);
        line(ctx, x0 - s * 0.04, y + 42 + s * 0.8, H.value, 'display', s, A.ink, { ls: -1.8 * s / 54 });
        if (W) line(ctx, x0 + w, y + 32, W.label + '  ' + W.value, 'bold', 10, A.ink, { align: 'right' });
      } else line(ctx, x0, y + 60, sellerName(ctx), 'display', fit(ctx, sellerName(ctx), { f: 'display', size: 30 }, w, 14), A.ink);
      if (S) code(ctx, ctx.x1 - S, y + 18, S, A);
      pg.footInk = A.muted;
    }
  };

  /* Headline: two lines of very large type and no lines or boxes at all */
  L.headline = {
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), t = title(ctx) || sellerName(ctx), n = number(ctx);
      y += brand(ctx, x0, y, w * 0.7, 11, C, { f: 'bold', lead: true }) + ctx.gap(40);
      if (!title(ctx)) n = ''; /* a letter: its reference is printed with the date */
      var s = Math.min(fit(ctx, t, { f: 'display', size: 66, ls: -3 }, w, 22), n ? fit(ctx, n, { f: 'display', size: 66, ls: -3 }, w, 22) : 66), ls = -3 * s / 66;
      line(ctx, x0 - s * 0.05, y + s * 0.75, t, 'display', s, C.ink, { ls: ls }); y += s * 0.98;
      if (n) { line(ctx, x0 - s * 0.05, y + s * 0.75, n, 'display', s, ctx.doc.accent ? big(ctx) : ctx.col.second || big(ctx), { ls: ls }); y += s; }
      y += ctx.gap(28);
      y += people(ctx, x0, y, w, C, { skip: ['number'] });
      under(ctx, y, 30);
      return ALL;
    }
  };

  /* Till: a strip of paper with the lines and the sums, the rest of the page beside it */
  function heavy(ctx) { return !/^(sale|time)$/.test((D.KINDS[ctx.doc.kind] || {}).items); }
  L.till = {
    geo: function (ctx) {
      ctx.stripX = 40; ctx.stripW = heavy(ctx) ? 372 : 316;
      ctx.M.t = 44; ctx.x0 = ctx.stripX + 22; ctx.x1 = ctx.stripX + ctx.stripW - 22; ctx.narrow = !heavy(ctx);
    },
    page: function (ctx, first) {
      var plain = !ctx.col.paper;
      ctx.strip = ctx.rect(ctx.stripX, 0, ctx.stripW, ctx.H, { fill: '#FFFFFF', stroke: plain ? ctx.col.rule : null });
      void first;
    },
    header: function (ctx) {
      var rx = ctx.stripX + ctx.stripW + 26, rw = ctx.W - rx - 34, y = ctx.M.t, P = page(ctx), W0 = page0(ctx), H = hero(ctx), W = when(ctx), t = title(ctx), n = number(ctx);
      /* beside the strip */
      var ry = y - 4;
      if (t) ry += ctx.para(rx, ry, t, { f: 'display', size: rw < 140 ? 17 : 24, color: P.ink }, rw, 1.08) + 6;
      if (n) ry += ctx.para(rx, ry, n, { size: ctx.bs + 1, color: P.muted }, rw, 1.3);
      ry += ctx.gap(20);
      ry += from(ctx, rx, ry, rw, P, true) + ctx.gap(14);
      K.partyBlocks(ctx.doc).forEach(function (b) { ry += who(ctx, rx, ry, rw, b[0], b[1], b[2], P) + ctx.gap(14); });
      ry += facts(ctx, rx, ry, rw, K.metaRows(ctx).filter(function (r) { return r[0] !== 'number'; }), P) + ctx.gap(16);
      var S = K.payOf(ctx) && ry + 130 < ctx.H - 60 ? 100 : 0;
      if (S) code(ctx, rx, ry, S, P, 'left');
      /* on the strip */
      y += brand(ctx, ctx.x0, y - 6, ctx.x1 - ctx.x0, 15, W0) + ctx.gap(8);
      if (H) {
        line(ctx, ctx.x0, y + 9, H.label, 'body', 9, W0.muted); y += 14;
        var s = fit(ctx, H.value, { f: 'display', size: 40, ls: -1.6 }, ctx.x1 - ctx.x0, 16);
        line(ctx, ctx.x0 - 1, y + s * 0.8, H.value, 'display', s, W0.ink, { ls: -1.6 * s / 40 }); y += s;
        if (W) { line(ctx, ctx.x0, y + 9, W.label + ' ' + W.value, 'body', 9, W0.muted); y += 14; }
      }
      under(ctx, y, 10);
      return { meta: true, parties: true, payTop: !!S };
    },
    foot: function (ctx) {
      /* torn off under the last line */
      lastPage(ctx);
      var y = Math.min(ctx.H - 40, Math.max(ctx.y, 0) + 12), r = ctx.strip, n = 26, w = ctx.stripW / n, d = 'M' + r.x + ' ' + (y - 1), i;
      if (!ctx.col.paper) return; /* print-friendly: an outline, no tear */
      r.h = y;
      for (i = 0; i < n; i++) d += 'L' + R.n2(r.x + w * (i + 0.5)) + ' ' + R.n2(y + 6) + 'L' + R.n2(r.x + w * (i + 1)) + ' ' + (y - 1);
      ctx.op({ t: 'path', d: d + 'Z', fill: '#FFFFFF', box: [r.x, y - 1, r.x + r.w, y + 6] });
    }
  };

  /* Rail: a band of colour down the left edge with the name of the document reading up it */
  L.rail = {
    geo: function (ctx) { ctx.rail = 92; ctx.x0 = ctx.rail + 32; },
    page: function (ctx, first) {
      var A = on(ctx.col.accent), t = ctx.title.a || sellerName(ctx);
      ctx.rect(0, 0, ctx.rail, ctx.H, { fill: A.bg });
      if (!first) return;
      var s = Math.min(82, 100 * (ctx.H - 90) / Math.max(1, ctx.width(t, { f: 'display', size: 100, ls: -3 })));
      ctx.text(ctx.rail / 2 + s * 0.36, ctx.H - 42, t, { f: 'display', size: s, ls: -3 * s / 100, color: A.ink, rot: -90 });
    },
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), H = hero(ctx);
      y += masthead(ctx, y, { size: 16 }) + ctx.gap(24);
      y += people(ctx, x0, y, w, C, { skip: ['number'], space: 18 });
      void H;
      under(ctx, y, 24);
      return ALL;
    }
  };

  /* Numeral: the number of the document as the picture on the page */
  L.numeral = {
    header: function (ctx) {
      var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, C = page(ctx), k = ctx.doc.kind, m = /^(letter|rent-receipt|statement|packing-list|payslip)$/.test(k) ? null : /(\d+)\D*$/.exec(number(ctx)), /* these are not known by their number ("01" says nothing): the initials of the business instead */
        n = m ? m[1].replace(/^0+(?=\d)/, '') : K.initials(sellerName(ctx)), t = title(ctx), y = ctx.M.t;
      if (n.length === 1 && m) n = '0' + n;
      if (n.length > 5) n = n.slice(-4);
      var s = Math.min(292, 100 * w * 0.62 / Math.max(1, ctx.width(n, { f: 'display', size: 100, ls: -5 })));
      line(ctx, x1 + s * 0.04, y + s * 0.71, n, 'display', s, big(ctx), { align: 'right', ls: -s * 0.05 });
      var lw = w * 0.36, ly = y + brand(ctx, x0, y, lw, 13, C) + 6;
      ly += lines(ctx, x0, ly, lw, sellerLines(ctx, lw), C);
      if (t) { ly = Math.max(ly + 14, y + s * 0.71 - 32); ly += ctx.para(x0, ly, t, { f: 'display', size: 22, ls: -0.5 }, lw, 1.08); }
      y = Math.max(y + s * 0.72, ly) + ctx.gap(20);
      y += people(ctx, x0, y, w, C, { noFrom: true });
      under(ctx, y);
      return ALL;
    }
  };

  /* Figures: the amounts of the lines as large as headlines */
  L.figures = {
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), t = title(ctx), rows = K.metaRows(ctx);
      var h = brand(ctx, x0, y, w * 0.3 - 16, 12, C, { f: 'bold' }), cx = x0 + w * 0.34;
      if (t) { h = Math.max(h, ctx.para(cx, y, t, { f: 'bold', size: 12 }, w * 0.32, 1.16)); }
      if (number(ctx)) line(ctx, ctx.x1, y + 11, number(ctx), 'bold', 12, C.ink, { align: 'right' });
      y += Math.max(h, 14) + ctx.gap(20);
      ctx.hline(x0, ctx.x1, y, ctx.col.ink, 0.8); y += 12;
      var lw = w * 0.3 - 12, h1 = sellerLines(ctx, lw).length ? from(ctx, x0, y, lw, C) : 0, h2 = columns(ctx, cx, w * 0.66, K.partyBlocks(ctx.doc).map(function (b) { return function (px, pw) { return who(ctx, px, y, pw, b[0], b[1], b[2], C); }; }).concat(rows.length ? [function (px, pw) { return facts(ctx, px, y, pw, rows.filter(function (r) { return r[0] !== 'number'; }), C); }] : []), 18);
      y += Math.max(h1, h2);
      under(ctx, y, 26);
      return ALL;
    }
  };

  /* Half: the upper part of the page in one deep colour, the lines on white below */
  L.half = {
    header: function (ctx) {
      var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, A = on(ctx.col.band), H = hero(ctx), W = when(ctx), t = headline(ctx), y = 40, S = K.payOf(ctx) ? 92 : 0;
      over(ctx, function () {
        y += brand(ctx, x0, y, w * 0.56, 14, A, { fill: true, f: 'bold', lead: true });
        if (number(ctx)) line(ctx, x1, 53, number(ctx), 'bold', 11, A.ink, { align: 'right' });
        y += ctx.gap(30);
        var top = y, s;
        if (t) { s = fit(ctx, t, { f: 'display', size: 58, ls: -1.5 }, w - (S ? S + 28 : 0), 22); line(ctx, x0 - 2, y + s * 0.78, t, 'display', s, A.ink, { ls: -1.5 }); y += s * 0.98 + 6; }
        if (H) {
          var hs = fit(ctx, H.value, { f: 'display', size: 25 }, w * 0.5, 12);
          line(ctx, x0, y + 18, H.value, 'display', hs, A.ink);
          if (W) line(ctx, x0 + ctx.width(H.value, { f: 'display', size: hs }) + 14, y + 17, W.label + '  ' + W.value, 'body', 10.5, A.muted);
          y += 26;
        }
        if (S) y = Math.max(y, top + code(ctx, x1 - S, top, S, A));
        y += ctx.gap(28);
        y += people(ctx, x0, y, w, A, { skip: ['number'] }) + ctx.gap(22);
        return y;
      }, function (h) { return { x: 0, y: 0, w: ctx.W, h: h, fill: A.bg }; });
      under(ctx, y, 20);
      return { meta: true, parties: true, payTop: !!S };
    }
  };

  /* Side total: the lines on the left, a pale panel on the right with the total, the dates and the code */
  L.side = {
    geo: function (ctx) { ctx.panel = heavy(ctx) ? 172 : 204; ctx.x1 = ctx.W - ctx.panel - 24; ctx.narrow = !heavy(ctx); },
    page: function (ctx) { if (ctx.col.paper !== null || !ctx.doc.printSafe) ctx.rect(ctx.W - ctx.panel, 0, ctx.panel, ctx.H, { fill: tint(ctx, 0.88).bg }); else ctx.vline(ctx.W - ctx.panel, 0, ctx.H, ctx.col.rule, 0.8); },
    header: function (ctx) {
      var px = ctx.W - ctx.panel + 20, pw = ctx.panel - 20 - 34, T0 = tint(ctx, 0.88), C = page(ctx), H = hero(ctx), W = when(ctx), py = ctx.M.t, S = K.payOf(ctx) ? Math.min(pw, 132) : 0, w = ctx.x1 - ctx.x0, y = ctx.M.t;
      if (H) {
        line(ctx, px, py + 9, H.label, 'body', 10, T0.muted); py += 16;
        var s = fit(ctx, H.value, { f: 'display', size: 34, ls: -1 }, pw, 12);
        line(ctx, px - 1, py + s * 0.8, H.value, 'display', s, contrast(ctx.col.accent, T0.bg) >= 3 ? ctx.col.accent : T0.ink, { ls: -1 * s / 34 }); py += s + 4;
        if (W) { ctx.text(px, py + 9, W.label + ' ' + W.value, { size: fit(ctx, W.label + ' ' + W.value, { size: 9.5 }, pw), color: T0.ink }); py += 14; }
        py += ctx.gap(16);
      }
      if (S) py += code(ctx, px, py, S, T0, 'left') + ctx.gap(18);
      K.metaRows(ctx).forEach(function (r) {
        ctx.text(px, py + 6.4, lab(ctx, r[0]), { f: 'label', size: 7.2, color: T0.muted });
        py += 10 + ctx.para(px, py + 10, r[1], { f: 'bold', size: ctx.bs + 0.4, color: T0.ink }, pw, 1.35) + ctx.gap(7);
      });
      var letter = !title(ctx);
      if (letter) py += from(ctx, px, py, pw, T0); /* a letter: the panel is the letterhead */
      var t = headline(ctx), h = brand(ctx, ctx.x0, y, w, 14, C, { f: 'bold', lead: true });
      y += h + ctx.gap(26);
      if (t) { var ts = fit(ctx, t, { f: 'display', size: 42, ls: -1.4 }, w, 18); line(ctx, ctx.x0 - 1.5, y + ts * 0.76, t, 'display', ts, C.ink, { ls: -1.4 }); y += ts * 0.9 + ctx.gap(20); }
      y += columns(ctx, ctx.x0, w, [letter || !sellerLines(ctx, w).length ? null : function (x, cw) { return from(ctx, x, y, cw, C); }].concat(K.partyBlocks(ctx.doc).slice(0, 1).map(function (b) { return function (x, cw) { return who(ctx, x, y, cw, b[0], b[1], b[2], C); }; })), 18);
      K.partyBlocks(ctx.doc).slice(1).forEach(function (b) { y += ctx.gap(12); y += who(ctx, ctx.x0, y, w, b[0], b[1], b[2], C); });
      under(ctx, y);
      return { meta: true, parties: true, payTop: !!S };
    }
  };

  /* Spot: one large disc of colour holds the total */
  L.spot = {
    header: function (ctx) {
      var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t, C = page(ctx), A = on(ctx.col.accent), H = hero(ctx), W = when(ctx), t = title(ctx), r = 132, cx = ctx.W - 128, cy = 112;
      ctx.circle(cx, cy, r, { fill: A.bg });
      if (H) {
        line(ctx, cx, cy - 18, H.label, 'body', 11, A.ink, { align: 'center' });
        var s = fit(ctx, H.value, { f: 'display', size: 42, ls: -1.4 }, r * 1.52, 14);
        line(ctx, cx, cy + 8 + s * 0.42, H.value, 'display', s, A.ink, { align: 'center', ls: -1.4 * s / 44 });
        if (W) line(ctx, cx, cy + 56, W.label + ' ' + W.value, 'bold', fit(ctx, W.label + ' ' + W.value, { f: 'bold', size: 9.5 }, r * 1.4), A.ink, { align: 'center' });
      } else line(ctx, cx, cy + 34, K.initials(sellerName(ctx)), 'display', 90, A.ink, { align: 'center' });
      var lw = cx - r - x0 - 14;
      y += brand(ctx, x0, y, lw, 13, C, { f: 'bold' }) + ctx.gap(38);
      if (t) y += ctx.para(x0 - 1.5, y, t, { f: 'display', size: fit(ctx, t.split(' ').sort(function (a, b) { return b.length - a.length; })[0], { f: 'display', size: 50, ls: -2 }, lw, 18), ls: -2 }, lw + 4, 0.98) + 6;
      if (number(ctx)) { line(ctx, x0, y + 13, number(ctx), 'body', 13, C.muted); y += 18; }
      y = Math.max(y, cy + r) + ctx.gap(22);
      y += people(ctx, x0, y, w, C, { skip: ['number'] });
      under(ctx, y);
      return ALL;
    }
  };

  /* Blocks: the top of the page is a wall of coloured fields */
  L.blocks = {
    header: function (ctx) {
      var A = on(ctx.col.accent), B = on(ctx.col.band), c1 = tint(ctx, 0.8), c2 = { bg: ctx.col.block, ink: ctx.col.ink, muted: quiet(ctx.col.ink, ctx.col.block, 0.3) }, W = ctx.W, H = hero(ctx), D1 = when(ctx), t = title(ctx) || sellerName(ctx), m = 26;
      var wa = W * 0.6, h1 = Math.max(132, 72 + ctx.paraHeight(t, { f: 'display', size: 44, ls: -1.6 }, W * 0.6 - ctx.x0 - m, 0.98)), y, h2 = 0, pbs = K.partyBlocks(ctx.doc), rows = K.metaRows(ctx);
      ctx.rect(0, 0, wa, h1, { fill: A.bg });
      var th = whole(ctx, t, 'display', 44, wa - ctx.x0 - m, 18);
      if (title(ctx)) line(ctx, ctx.x0, 40, sellerName(ctx), 'bold', fit(ctx, sellerName(ctx), { f: 'bold', size: 11 }, wa - ctx.x0 - m, 7), A.ink);
      var thh = ctx.paraHeight(t, { f: 'display', size: th, ls: -1.6 }, wa - ctx.x0 - m, 0.98);
      ctx.para(ctx.x0 - 1.5, h1 - 20 - thh, t, { f: 'display', size: th, ls: -1.6, color: A.ink }, wa - ctx.x0 - m, 0.98);
      ctx.rect(wa, 0, W - wa, h1, { fill: B.bg });
      if (H) {
        line(ctx, wa + m, 40, H.label, 'body', 11, B.muted);
        var s = fit(ctx, H.value, { f: 'display', size: 34, ls: -1 }, ctx.x1 - wa - m, 14);
        line(ctx, wa + m, h1 - 26, H.value, 'display', s, B.ink, { ls: -1 * s / 34 });
        if (D1) line(ctx, wa + m, 55, D1.label + ' ' + D1.value, 'body', fit(ctx, D1.label + ' ' + D1.value, { size: 10 }, ctx.x1 - wa - m), B.ink);
      } else if (number(ctx)) line(ctx, wa + m, h1 - 26, number(ctx), 'display', fit(ctx, number(ctx), { f: 'display', size: 24 }, ctx.x1 - wa - m, 11), B.ink);
      y = h1;
      var cells = [[function (x, w) { var k = logo(ctx, x, y + 18, w, 30); return (k ? k + 10 : 0) + from(ctx, x, y + 18 + (k ? k + 10 : 0), w, c1, true); }, c1]];
      pbs.forEach(function (b, i) { cells.push([function (x, w) { return who(ctx, x, y + 18, w, b[0], b[1], b[2], i ? c1 : c2); }, i ? c1 : c2]); });
      if (rows.length) cells.push([function (x, w) { return facts(ctx, x, y + 18, w, rows, pbs.length > 1 ? c2 : c1); }, pbs.length > 1 ? c2 : { bg: tint(ctx, 0.9).bg, ink: ctx.col.ink, muted: c1.muted }]);
      /* the seams line up with the wall above when there are three fields */
      var n = cells.length, edges = n === 3 ? [0, W * 0.34, wa + 6 * 0, W] : n === 2 ? [0, wa, W] : cells.map(function (x, i) { return W * i / n; }).concat([W]), at = ctx.page.ops.length;
      cells.forEach(function (x, i) { var a = i ? edges[i] + 18 : ctx.x0, b = i === n - 1 ? ctx.x1 : edges[i + 1] - 14; h2 = Math.max(h2, x[0](a, b - a)); });
      h2 += 36;
      cells.forEach(function (x, i) { ctx.page.ops.splice(at + i, 0, { t: 'rect', x: edges[i], y: y, w: edges[i + 1] - edges[i], h: h2, fill: x[1].bg, stroke: null, sw: 0.6, r: 0 }); });
      under(ctx, y + h2, 22);
      return ALL;
    }
  };

  /* Initial: the first letter of the business fills a square in the corner; a logo takes its place */
  L.initial = {
    header: function (ctx) {
      var A = on(ctx.col.accent), C = page(ctx), S = 178, x = S + 30, w = ctx.x1 - x, t = title(ctx), y = ctx.M.t - 6, name = sellerName(ctx);
      if (ctx.doc.logo) {
        ctx.rect(0, 0, S, S, { fill: tint(ctx, 0.86).bg });
        var ls = K.logoSize(ctx, S - 48, S - 60); ctx.image(ctx.doc.logo, (S - ls.w) / 2, (S - ls.h) / 2, ls.w, ls.h);
      } else {
        ctx.rect(0, 0, S, S, { fill: A.bg });
        var ch = Array.from(K.initials(name))[0] || '·', lw = ctx.width(ch, { f: 'display', size: 100 }), s = Math.min(190, 100 * (S - 40) / Math.max(20, lw));
        line(ctx, S / 2, S / 2 + s * 0.35, ch, 'display', s, A.ink, { align: 'center' });
      }
      y += ctx.para(x, y, name, { f: 'display', size: 20, ls: -0.4 }, w, 1.12) + 5;
      y += lines(ctx, x, y, w, sellerLines(ctx, w), C);
      if (t) line(ctx, x, Math.max(S - 4, y + 34), t, 'display', fit(ctx, t, { f: 'display', size: 34, ls: -1 }, w, 16), big(ctx), { ls: -1 });
      y = Math.max(S, y + 38) + ctx.gap(24);
      y += people(ctx, ctx.x0, y, ctx.x1 - ctx.x0, C, { noFrom: true });
      under(ctx, y);
      return ALL;
    }
  };

  /* Sentence: the document says what it is in one line of large serif type */
  L.sentence = {
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), H = hero(ctx), W = when(ctx), k = ctx.doc.kind, pb = K.partyBlocks(ctx.doc)[0], to = pb && pb[1] && pb[1].name, a = big(ctx), en = ctx.labels === 'en' || !ctx.lang;
      y += masthead(ctx, y, { size: 12, noNumber: true, lead: true }) + ctx.gap(34);
      var seg = [], t = title(ctx);
      if (t) seg.push([t + (number(ctx) ? ' ' : ''), C.ink]);
      if (number(ctx) && t) seg.push([number(ctx), a]);
      if (to && t) { seg.push([en ? ' for ' : ', ', C.ink]); seg.push([to, a]); }
      if (seg.length) seg.push(['. ', C.ink]);
      if (H) {
        seg.push([H.value, a]);
        var dt = W ? W.value : '', say = !en || !W ? ' ' + H.label.toLowerCase() + (W ? ', ' + W.label.toLowerCase() + ' ' : '') : { dueDate: ' is due on ', validUntil: ', valid until ', deliveryDate: ', to deliver by ' }[W.key] || (k === 'receipt' ? ' received on ' : ' ' + H.label.toLowerCase() + ' on ');
        seg.push([say, C.ink]); if (W) seg.push([dt, a]); seg.push(['.', C.ink]);
      }
      if (!t) seg = [[sellerName(ctx), a]];
      var s = 33, all;
      var flow = function (size, draw) { /* words of several colours on common lines */
        var cx = x0, by = y + size * 0.8, rows = 1;
        seg.map(function (g) { return g[0].split(/( )/).map(function (word) { return [word, g[1]]; }); }).reduce(function (p, q) { return p.concat(q); }, []).filter(function (q) { return q[0]; }).reduce(function (p, q) {
          var l = p[p.length - 1]; if (l && q[0] !== ' ' && l[0][0] !== ' ') l.push(q); else p.push([q]); return p; }, []).forEach(function (word) {
          var ww = word.reduce(function (n, q) { return n + ctx.width(q[0] === ' ' ? '\u00A0' : q[0], { f: 'display', size: size }); }, 0);
          if (word[0][0] !== ' ' && cx > x0 && cx + ww > x0 + w) { cx = x0; by += size * 1.16; rows++; }
          word.forEach(function (q) { var qw = ctx.width(q[0] === ' ' ? '\u00A0' : q[0], { f: 'display', size: size }); if (draw && q[0] !== ' ') ctx.text(cx, by, q[0], { f: 'display', size: size, color: q[1] }); cx += qw; });
        });
        return rows * size * 1.16;
      };
      all = flow(s); while (all > s * 1.16 * 4.2 && s > 18) { s -= 2; all = flow(s); }
      y += flow(s, true) + ctx.gap(30);
      ctx.hline(x0, ctx.x1, y, ctx.col.ink, 0.6); y += 13;
      y += people(ctx, x0, y, w, C);
      under(ctx, y, 24);
      return ALL;
    }
  };

  /* Timeline: from the day it was issued to the day it is due, drawn as one thick line */
  L.timeline = {
    header: function (ctx) {
      var x0 = ctx.x0, x1 = ctx.x1, w = x1 - x0, y = ctx.M.t, C = page(ctx), A = on(ctx.col.accent), H = hero(ctx), t = headline(ctx), rows = K.metaRows(ctx);
      var pick = function (keys) { return rows.filter(function (r) { return keys.indexOf(r[0]) >= 0; })[0]; };
      var a = pick(['issueDate', 'date']), b = pick(['dueDate', 'validUntil', 'deliveryDate']);
      y += masthead(ctx, y, { size: 14, lead: true }) + ctx.gap(34);
      if (!b) return plainTop(ctx, y, a, H, t, rows); /* nothing runs from one date to another: no line */
      var h = 46, end = x1 - (H && b ? Math.min(210, Math.max(150, ctx.width(H.value, { f: 'display', size: 22 }) + 60)) : 0), T0 = tint(ctx, 0.82);
      ctx.rect(x0, y, w, h, { fill: T0.bg, r: h / 2 });
      if (b) ctx.rect(x0, y, end - x0 + h / 2, h, { fill: A.bg, r: h / 2 });
      else ctx.rect(x0, y, H ? Math.max(120, w * 0.5) : w, h, { fill: A.bg, r: h / 2 });
      ctx.circle(x0 + h / 2, y + h / 2, 8, { fill: A.ink });
      if (b) ctx.circle(end, y + h / 2, 8, { fill: A.ink });
      if (H) { var s = fit(ctx, H.value, { f: 'display', size: 22 }, x1 - end - h / 2 - 22, 9), hv = b ? x1 - 18 : x1 - 20; line(ctx, hv, y + h / 2 + s * 0.35, H.value, 'display', s, T0.ink, { align: 'right' }); }
      if (t) line(ctx, x0 + h / 2 + 22, y + h / 2 + 5, t, 'bold', fit(ctx, t, { f: 'bold', size: 14 }, H ? 150 : w - 80, 8), A.ink);
      if (b) { var days = Math.round((new Date(iso(ctx, b[0]) + 'T12:00:00') - new Date(ctx.doc.date + 'T12:00:00')) / 864e5); if (days > 0 && (ctx.labels === 'en' || !ctx.lang)) line(ctx, end - 20, y + h / 2 + 3.5, days + (days === 1 ? ' day' : ' days'), 'body', 10, A.ink, { align: 'right' }); }
      y += h + 10;
      if (a) { small(ctx, x0 + 14, y, lab(ctx, a[0]), C); line(ctx, x0 + 14, y + 21, a[1], 'bold', 12, C.ink); }
      if (b) { ctx.text(end, y + 6.4, lab(ctx, b[0]), { f: 'label', size: 7.2, color: C.muted, align: 'center' }); line(ctx, end, y + 21, b[1], 'bold', 12, C.ink, { align: 'center' }); }
      if (H) { ctx.text(x1 - 18, y + 6.4, H.label, { f: 'label', size: b ? fit(ctx, H.label, { f: 'label', size: 7.2 }, x1 - end - 60, 5) : 7.2, color: C.muted, align: 'right' }); }
      y += 28 + ctx.gap(22);
      y += people(ctx, x0, y, w, C, { skip: ['number', a && a[0], b && b[0]] });
      under(ctx, y);
      return ALL;
    }
  };
  /* the timeline's top for a document with one date: the title, what it is about, and a short stroke of the colour */
  function plainTop(ctx, y, a, H, t, rows) {
    var x0 = ctx.x0, w = ctx.x1 - x0, C = page(ctx), vs = H ? fit(ctx, H.value, { f: 'display', size: 30, ls: -0.8 }, w * 0.42, 14) : 0, letter = !title(ctx);
    void rows;
    ctx.rect(x0, y, 56, 9, { fill: on(ctx.col.accent).bg, r: 4.5 }); y += 9 + 16;
    var s = fit(ctx, t, { f: 'display', size: letter ? 26 : 36, ls: -1 }, w - (H ? w * 0.42 + 20 : 0), 16);
    line(ctx, x0 - 1, y + s * 0.78, t, 'display', s, C.ink, { ls: -1 });
    if (H) { line(ctx, ctx.x1, y + vs * 0.78, H.value, 'display', vs, big(ctx), { align: 'right', ls: -0.8 }); ctx.text(ctx.x1, y - 12, H.label, { f: 'label', size: 7.4, color: C.muted, align: 'right' }); }
    y += Math.max(s, vs) + ctx.gap(20);
    if (!letter) y += people(ctx, x0, y, w, C, { skip: ['number'] });
    else y += people(ctx, x0, y, w, C, { skip: ['number', a && a[0]] });
    under(ctx, y);
    return ALL;
  }
  function iso(ctx, key) { var d0 = ctx.doc; return { dueDate: d0.due, validUntil: d0.valid, deliveryDate: d0.deliveryDate }[key] || d0.date; }

  /* what the slip is for: money, goods that arrived (signed and sent back), or nothing (a letter has none) */
  function slipFor(ctx) { var k = ctx.doc.kind; return k === 'delivery-note' || k === 'packing-list' ? 'goods' : k !== 'letter' ? 'money' : ''; }
  /* Slip: a payment slip to cut off at the foot of the page */
  L.slip = {
    geo: function (ctx) { ctx.footH = 178; ctx.reserve = slipFor(ctx) ? ctx.footH - ctx.M.b + 12 : 0; },
    header: function (ctx) {
      var x0 = ctx.x0, w = ctx.x1 - x0, y = ctx.M.t, C = page(ctx), t = title(ctx);
      if (t) line(ctx, x0 - 1, y + 26, t, 'display', fit(ctx, t, { f: 'display', size: 34, ls: -0.6 }, w * 0.52, 16), C.ink, { ls: -0.6 });
      var rx = x0 + w * 0.56, h = brand(ctx, rx, y, w * 0.44, 13, C, { f: 'bold' }) + 3;
      h += lines(ctx, rx, y + h, w * 0.44, sellerLines(ctx, w * 0.44), C);
      if (number(ctx)) line(ctx, x0, y + 45, number(ctx), 'body', 12, C.muted);
      y += Math.max(54, h) + ctx.gap(22);
      y += people(ctx, x0, y, w, C, { noFrom: true, skip: ['number'] });
      under(ctx, y);
      return { meta: true, parties: true, payTop: !!K.payOf(ctx) };
    },
    foot: function (ctx) {
      var use = slipFor(ctx); if (!use) return;
      lastPage(ctx);
      var x0 = ctx.x0, x1 = ctx.x1, h = ctx.footH, y = ctx.H - h, H = hero(ctx), W = when(ctx), S = K.payOf(ctx) ? 100 : 0, T0 = tint(ctx, 0.9), pb = K.partyBlocks(ctx.doc)[0], w = x1 - x0 - (S ? S + 26 : 0);
      ctx.rect(0, y, ctx.W, h, { fill: ctx.doc.printSafe ? '#FFFFFF' : T0.bg });
      ctx.hline(0, ctx.W, y, ctx.col.ink, 1, [5, 4]);
      for (var i = 0; i < 2; i++) ctx.circle(i ? ctx.W : 0, y, 9, { fill: ctx.col.paper || '#FFFFFF' });
      var cells = [[ctx.L('from').a, sellerName(ctx)]];
      if (pb && pb[1] && pb[1].name) cells.push([ctx.L(pb[0]).a, pb[1].name]);
      if (number(ctx)) cells.push([ctx.L('number').a, number(ctx)]);
      if (W) cells.push([W.label, W.value]);
      var cw = [0.3, 0.3, 0.22, 0.18], cx = x0, tot = cw.slice(0, cells.length).reduce(function (a, b) { return a + b; }, 0);
      cells.forEach(function (c0, j) {
        var ww = w * cw[j] / tot - 10;
        ctx.text(cx, y + 28, c0[0], { f: 'label', size: fit(ctx, c0[0], { f: 'label', size: 7.2 }, ww, 5.2), color: T0.muted });
        ctx.wrap(c0[1], { f: 'bold', size: 8.6 }, ww).slice(0, 3).forEach(function (l, q) { ctx.text(cx, y + 40 + q * 10.6, l, { f: 'bold', size: 8.6, color: T0.ink }); });
        cx += w * cw[j] / tot;
      });
      if (H) {
        line(ctx, x0, y + 86, H.label, 'body', 10.5, T0.muted);
        var s = fit(ctx, H.value, { f: 'display', size: 34, ls: -0.8 }, w, 16);
        line(ctx, x0 - 1, y + 92 + s * 0.8, H.value, 'display', s, contrast(ctx.col.accent, T0.bg) >= 3 ? ctx.col.accent : T0.ink, { ls: -0.8 });
      }
      if (use === 'goods') ['receivedBy', 'signature', 'date'].forEach(function (key, j) {
        var ww = w / 3, sx = x0 + j * ww;
        ctx.hline(sx, sx + ww - 18, y + 112, T0.ink, 0.7);
        ctx.text(sx, y + 124, ctx.L(key).a, { size: 8, color: T0.muted });
      });
      if (S) code(ctx, x1 - S, y + 20, S, T0);
      ctx.page.footInk = T0.muted;
    }
  };

  /* Banner: a ribbon of colour hangs down the page, holds the facts, then every amount, and ends in the total */
  L.banner = {
    geo: function (ctx) { ctx.bw = 118; ctx.colW = saleLike(ctx) && !(ctx.doc.kind === 'timesheet' && !D.timeTotals(ctx.doc).billable) ? ctx.bw : 0; },
    page: function (ctx, first) {
      if (!first && (!ctx.colW || ctx.bannerEnd)) return;
      var y = first ? 0 : ctx.M.t + 24;
      ctx.banner = ctx.rect(ctx.x1 - ctx.bw, y, ctx.bw, ctx.bottom() + 12 - y, { fill: on(ctx.col.band).bg });
    },
    header: function (ctx) {
      var x0 = ctx.x0, bx = ctx.x1 - ctx.bw, w = bx - x0 - 24, B = on(ctx.col.band), C = page(ctx), y = ctx.M.t, by = 36, t = title(ctx);
      var bits = K.metaRows(ctx);
      if (!t) { var dd = ctx.doc; if (number(ctx)) bits.push(['number', number(ctx)]); bits.push(['date', ctx.date(D.isoOk(dd.date) ? dd.date : D.isoToday())]); } /* a letter */
      bits.forEach(function (r) {
        var l = lab(ctx, r[0]);
        ctx.text(bx + 12, by + 6, l, { f: 'label', size: fit(ctx, l, { f: 'label', size: 7 }, ctx.bw - 20, 5.2), color: B.muted });
        by += 10 + ctx.para(bx + 12, by + 9, r[1], { f: 'bold', size: ctx.bs + 0.2, color: B.ink }, ctx.bw - 22, 1.3) + ctx.gap(6);
      });
      y += brand(ctx, x0, y, w, 13, C, { f: 'bold' }) + ctx.gap(26);
      if (t) { var s = fit(ctx, t, { f: 'display', size: 60, ls: -1.4 }, w, 20); line(ctx, x0 - 2, y + s * 0.78, t, 'display', s, C.ink, { ls: -1.4 }); y += s * 0.92 + ctx.gap(22); }
      var pbs = K.partyBlocks(ctx.doc);
      y += columns(ctx, x0, w, [!sellerLines(ctx, w).length ? null : function (x, cw) { return from(ctx, x, y, cw, C); }].concat(pbs.map(function (b) { return function (x, cw) { return who(ctx, x, y, cw, b[0], b[1], b[2], C); }; })), 18);
      y = Math.max(y, by);
      if (!ctx.colW) { ctx.banner.h = y + 14; ctx.banner = null; ctx.bannerEnd = true; y += 14; }
      under(ctx, y);
      return ALL;
    }
  };

  Object.keys(L).forEach(function (k) { if (L[k].header) K.HEADERS['m-' + k] = L[k].header; });

  /* ---------------------------------------------------------------------------------------------------------------
     The designs
     --------------------------------------------------------------------------------------------------------------- */
  function F(display, dw, body, bw, strong, sw, label, lw) { return { display: [display, dw || 400], body: [body, bw || 400], bold: [strong || body, sw || 600], label: [label || body, lw || 500] }; }
  var LAB = { caps: false, ls: 0, size: 7.4, color: 'muted' };
  function M(id, name, layout, tags, persona, hint, fonts, c, more) {
    return Object.assign({ id: id, name: name, group: 'Modern', modern: true, premium: true, layout: layout, header: 'm-' + layout, tags: tags, persona: persona, hint: hint, fonts: fonts,
      c: Object.assign({ faint: '#63666D' }, c), label: LAB, title: { size: 28, ls: 0, caps: false }, table: 'bare', totals: 'stack', body: 9, margin: 44 }, more || {});
  }
  var NEW = [
    M('due', 'Amount first', 'amount', ['minimal', 'bold'], ['freelance', 'saas', 'tech', 'consulting'], 'What is owed, by when, and the code to pay it, before anything else.',
      F('Inter Tight', 700, 'Inter', 400, 'Inter', 600), { ink: '#101312', muted: '#4F5754', accent: '#0B7A4B', rule: '#DDE2E0', soft: '#F1F5F3' }),
    M('halves', 'Half page', 'half', ['dark', 'bold'], ['agency', 'consulting', 'finance', 'saas'], 'A deep block of colour on top, a clean white table below.',
      F('Bricolage Grotesque', 700, 'Inter', 400, 'Inter', 600), { ink: '#14201D', muted: '#4B5955', accent: '#0F3D36', rule: '#DAE1DF', soft: '#EFF4F3', band: '#0F3D36' }, { totals: 'card', radius: 0 }),
    M('oversize', 'Oversize', 'oversize', ['bold', 'playful'], ['agency', 'creative', 'design', 'events'], 'One giant word runs off the top of the page.',
      F('Inter Tight', 800, 'Inter Tight', 400, 'Inter Tight', 600), { ink: '#141210', muted: '#57514C', accent: '#E8430F', rule: '#E3DEDA', soft: '#FBF1EC' }, { table: 'thick', totals: 'hero', sum: 34, tight: true }),
    M('tally', 'Side total', 'side', ['minimal', 'colourful'], ['saas', 'tech', 'retail', 'freelance'], 'The lines on the left, the total and the payment code in a panel on the right.',
      F('Manrope', 700, 'Manrope', 400, 'Manrope', 700), { ink: '#131A2B', muted: '#4C566C', accent: '#2447C5', rule: '#DDE2ED', soft: '#EEF2FC' }, { table: 'stack', totals: 'slim', body: 8.8 }),
    M('ground', 'Colour base', 'ground', ['bold', 'colourful'], ['food', 'wellness', 'retail', 'design'], 'White above, and a broad band at the foot that holds the total.',
      F('Bricolage Grotesque', 700, 'DM Sans', 400, 'DM Sans', 600), { ink: '#1D1714', muted: '#5C534D', accent: '#B4361E', rule: '#E8DFD9', soft: '#FAF1ED' }, { table: 'stack' }),
    M('spot', 'Big circle', 'spot', ['playful', 'colourful'], ['creative', 'events', 'food', 'wellness'], 'The total sits inside one large circle.',
      F('Outfit', 600, 'Outfit', 400, 'Outfit', 600), { ink: '#1A1A1A', muted: '#565656', accent: '#F5B81C', rule: '#E6E3DA', soft: '#FDF6E1' }, { table: 'stack', body: 9.4 }),
    M('till', 'Till receipt', 'till', ['playful', 'colourful'], ['food', 'retail', 'events', 'creative'], 'A strip of receipt paper on a coloured page.',
      F('Space Grotesk', 700, 'IBM Plex Mono', 400, 'IBM Plex Mono', 600, 'IBM Plex Mono', 400), { ink: '#17211B', muted: '#46544B', accent: '#1E5B3A', faint: '#4A574F', rule: '#CBD3CD', soft: '#EDF3EE', paper: '#CFE3D2' }, { table: 'stack', totals: 'slim', sep: 'dash', body: 8 }),
    M('index', 'Index', 'index', ['minimal', 'classic'], ['architecture', 'design', 'consulting', 'law'], 'Every label in one column on the left, on a strict grid.',
      F('Hanken Grotesk', 600, 'Hanken Grotesk', 400, 'Hanken Grotesk', 600), { ink: '#111111', muted: '#535353', accent: '#C4281B', rule: '#D6D6D6', soft: '#F4F4F4' }, { totals: 'stack', accentTotal: false }),
    M('rail', 'Upright title', 'rail', ['bold', 'colourful'], ['logistics', 'construction', 'agency', 'events'], 'The title reads up a wide band of colour on the left edge.',
      F('Archivo', 800, 'Archivo', 400, 'Archivo', 600), { ink: '#10162B', muted: '#4D556B', accent: '#2B3FD6', rule: '#DCE0EC', soft: '#EFF1FC' }, { table: 'thick', totals: 'hero', sum: 36, tight: true }),
    M('numeral', 'Big number', 'numeral', ['bold', 'minimal'], ['design', 'architecture', 'creative', 'freelance'], 'The invoice number, as large as a poster.',
      F('Archivo Black', 400, 'Archivo', 400, 'Archivo', 600), { ink: '#121212', muted: '#545454', accent: '#CE3271', rule: '#E0E0E0', soft: '#FBEFF4' }, { accentTotal: true }),
    M('strip', 'Summary bar', 'strip', ['colourful', 'minimal'], ['logistics', 'travel', 'finance', 'health'], 'From, to, number, date and total on one bar across the page.',
      F('Figtree', 700, 'Figtree', 400, 'Figtree', 600), { ink: '#0E1F2B', muted: '#465966', accent: '#0A6E82', rule: '#D8E3E7', soft: '#ECF5F7', band: '#0B2A3A' }),
    M('tiles', 'Tiles', 'tiles', ['minimal', 'playful'], ['saas', 'tech', 'health', 'retail'], 'Each part of the page on its own rounded card.',
      F('Plus Jakarta Sans', 700, 'Plus Jakarta Sans', 400, 'Plus Jakarta Sans', 600), { ink: '#171923', muted: '#4E5364', accent: '#3A4AD8', rule: '#E2E4EC', soft: '#F0F2F8', paper: '#E7E9F0', tile: '#FFFFFF', band: '#171923' }, { table: 'tile', totals: 'card', radius: 12, body: 8.8 }),
    M('headline', 'Headline', 'headline', ['minimal', 'bold'], ['design', 'agency', 'consulting', 'freelance'], 'Two lines of very large type. No boxes, no lines.',
      F('Hanken Grotesk', 700, 'Hanken Grotesk', 400, 'Hanken Grotesk', 600), { ink: '#0D0D0D', muted: '#555555', accent: '#1C1C1C', second: '#7D7D7D', rule: '#E9E9E9', soft: '#F5F5F5' }, { table: 'stack', sep: 'none', totals: 'hero', sum: 44, tight: true, body: 9.4 }),
    M('blocks', 'Colour blocks', 'blocks', ['colourful', 'playful'], ['creative', 'events', 'food', 'architecture'], 'The top of the page is a wall of flat colour.',
      F('Syne', 700, 'DM Sans', 400, 'DM Sans', 600), { ink: '#1B1720', muted: '#554E5C', accent: '#E4572E', rule: '#E4DFE2', soft: '#FBF0EC', band: '#2B2350', block: '#F3C969' }, { table: 'thick' }),
    M('sentence', 'Sentence', 'sentence', ['elegant', 'minimal'], ['law', 'boutique', 'consulting', 'wedding'], 'Says what is owed in one line of large serif type.',
      F('Newsreader', 400, 'Inter', 400, 'Inter', 600), { ink: '#1C1B19', muted: '#5A5751', accent: '#8A4B1F', rule: '#E2DDD4', soft: '#F6F1E9', paper: '#FCFAF6' }, { table: 'stack', totals: 'hero', sum: 34, body: 8.8, margin: 52 }),
    M('figures', 'Large figures', 'figures', ['minimal', 'elegant'], ['architecture', 'finance', 'design', 'fashion'], 'A numbered list where every amount is large and easy to read.',
      F('Instrument Sans', 500, 'Instrument Sans', 400, 'Instrument Sans', 600), { ink: '#16181A', muted: '#555B60', accent: '#1F5F8B', rule: '#D9DDE0', soft: '#F0F4F7' }, { table: 'stack', figure: 23, count: true, totals: 'hero', sum: 46, tight: true, margin: 48 }),
    M('banner', 'Banner', 'banner', ['bold', 'elegant'], ['fashion', 'boutique', 'hospitality', 'events'], 'A ribbon of colour runs down the amounts and ends in the total.',
      F('DM Serif Display', 400, 'DM Sans', 400, 'DM Sans', 600), { ink: '#22141A', muted: '#604F56', accent: '#7C1D3F', rule: '#E6DCE0', soft: '#F8EFF2', band: '#7C1D3F' }, { table: 'column', totals: 'banner' }),
    M('initial', 'Initial', 'initial', ['bold', 'elegant'], ['boutique', 'law', 'hospitality', 'food'], 'The first letter of your business, or your logo, fills the corner.',
      F('Fraunces', 600, 'DM Sans', 400, 'DM Sans', 600), { ink: '#17231A', muted: '#4F5D53', accent: '#2C5E3F', rule: '#DBE2DC', soft: '#EFF4F0' }, { totals: 'stack', accentTotal: true }),
    M('timeline', 'Timeline', 'timeline', ['playful', 'colourful'], ['agency', 'freelance', 'health', 'tech'], 'One thick line from the day of issue to the day it is due.',
      F('Sora', 700, 'Sora', 400, 'Sora', 600), { ink: '#1A1626', muted: '#575165', accent: '#C2356B', rule: '#E6E1EB', soft: '#FAEFF4' }, { body: 8.6 }),
    M('slip', 'Payment slip', 'slip', ['classic', 'minimal'], ['health', 'construction', 'retail', 'finance'], 'A slip at the foot of the page to cut off and pay with.',
      F('Schibsted Grotesk', 700, 'Schibsted Grotesk', 400, 'Schibsted Grotesk', 600), { ink: '#141B22', muted: '#4D5863', accent: '#145DA0', rule: '#DAE1E8', soft: '#EDF4FA' }, { table: 'thick' })
  ];
  R.addDesigns(NEW);

  /* Six designs to start from: what suits the kind of business, then the document, then a calm spread of styles. */
  var FIT = { receipt: ['till', 'spot'], quote: ['sentence', 'figures'], estimate: ['sentence', 'figures'], proforma: ['strip', 'halves'], letter: ['initial', 'halves', 'rail'], payslip: ['strip', 'tiles', 'index'], 'purchase-order': ['strip', 'rail'],
    'delivery-note': ['rail', 'index'], 'packing-list': ['rail', 'index'], statement: ['figures', 'strip'], timesheet: ['tiles', 'index'], 'expense-report': ['tiles', 'index'], 'rent-receipt': ['initial', 'halves'], 'credit-note': ['index', 'strip'] };
  function best(doc) {
    var kind = '', a;
    try { a = LE.profile && LE.profile.get ? LE.profile.get() : null; kind = String(a && (a.kind || a.businessKind || a.type || a.industry) || '').toLowerCase(); } catch (e) { kind = ''; }
    var mine = kind ? NEW.filter(function (x) { return x.persona.some(function (p) { return kind.indexOf(p) >= 0; }); }).map(function (x) { return x.id; }) : [];
    var fit = FIT[doc.kind] || (doc.payQr && doc.payQr.on ? ['due', 'tally'] : ['due', 'halves']), old = LE.docsDesigns ? LE.docsDesigns.suggest(kind) : [];
    var out = [fit[0], mine[0], old[0], fit[1], mine[1], old[1], 'halves', 'tiles', 'due', old[2], 'initial'];
    return out.filter(function (x, i) { return x && out.indexOf(x) === i && R.design(x).id === x; }).slice(0, 6);
  }

  LE.docsModern = { version: 1, ids: NEW.map(function (x) { return x.id; }), hero: hero, best: best };
})(typeof window !== 'undefined' ? window : globalThis);
