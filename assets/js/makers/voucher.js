/* Quick maker: gift vouchers and coupons. DL, A6 and a share size; a value or an offer, to and from, a code (also as
   a QR code), terms and a valid-until line. To, from, value and code are fields for Create many. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    classic: { bg: '#FBF6E9', ink: '#2A2118', muted: '#5C4E3C', accent: '#8C6A1E', head: 'Playfair Display', headW: 700, body: 'EB Garamond', bodyK: 1.14, frame: 1 },
    modern: { bg: '#FFFFFF', ink: '#15171C', muted: '#555B66', accent: '#2450D8', head: 'Plus Jakarta Sans', headW: 800, body: 'Inter', panel: 1 },
    festive: { bg: '#8E1B2B', ink: '#FFF6E8', muted: '#F3DCC8', accent: '#F2C46D', head: 'Fraunces', headW: 700, body: 'Nunito', dots: 1 },
    minimal: { bg: '#FFFFFF', ink: '#1A1A1A', muted: '#5E5E5E', accent: '#1A1A1A', head: 'Inter Tight', headW: 700, body: 'Inter' },
    dark: { bg: '#16171C', ink: '#F3EFE7', muted: '#C4BFB4', accent: '#D2AB62', head: 'Cormorant Garamond', headW: 700, headK: 1.15, body: 'Jost', frame: 1 }
  };
  var LIST = [['to', 'from', 'value', 'code'],
    ['Amara', 'Daniel', '£50', 'GV-1001'], ['Mei', 'the Tanaka family', '£25', 'GV-1002'], ['Yusuf', 'Sofia', '£100', 'GV-1003'], ['Noah', 'Grandma', '£20', 'GV-1004'],
    ['Ananya', 'Kwame', 'One facial', 'GV-1005'], ['Isabella', 'Tomás', '£75', 'GV-1006'], ['Zoë', 'all of us at work', '£40', 'GV-1007'], ['Leo', 'Mum and Dad', '£30', 'GV-1008'],
    ['Hannah', 'Rafael', 'Two massages', 'GV-1009'], ['Omar', 'Grace', '£60', 'GV-1010'], ['Lukas', 'Chloé', '£15', 'GV-1011'], ['Alexandra Montgomery-Featherstonehaugh', 'Bo', '£250', 'GV-1012']];

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks") ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color;
    if (v.accent) lk.accent = v.accent;
    var u = Math.min(W / 180, H / 99), uo = Math.min(W, H) / 100, bg = X.under(C, lk), dark = C.isDark(bg), lux = lk.group === 'luxury', small = lk.small || lk.body;
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc, foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var bk = lk.bodyK || 1, L = [], vals = {};
    var panel = !lux && ['corporate', 'swiss', 'tech', 'neon', 'geometric', 'retro', 'varsity', 'mono'].indexOf(lk.id) >= 0;
    var inn = (X.INNER[lk.orn] || 6) * uo, pad = Math.max(9 * u, inn + 3 * uo), split = W * 0.66;
    L.push(X.ornament(env, lk, { x: 0, y: 0, w: panel ? split : W, h: H }, 0, uo, { P: P, acc: acc, ink: ink, bg: bg, compact: true }));
    var pbg = panel ? C.ensure(lk.accent2 && lk.id === 'neon' ? '#1A1626' : lk.accent, '#FFFFFF', lk.id === 'mono' ? 12 : 4.8) : bg;
    var pInk = panel ? C.readable(pbg, ['#FFFFFF', lk.ink]) : ink, pMuted = panel ? C.readable(pbg, [C.mix(pInk, pbg, 0.2), pInk]) : muted;
    if (panel) L.push(env.rect({ id: 'panel', name: 'Colour panel', x: split, y: 0, w: W - split, h: H, fill: pbg }));
    else { var dA = X.art(env); dA.rule(split, pad, split, H - pad, lux ? P : C.mix(bg, ink, 0.4), Math.max(1.2, 0.18 * u), lux ? null : (1.2 * u) + ' ' + (1.2 * u)); if (lux) dA.lozenge(split, H / 2, 1.1 * u, P); L.push(X.layer(env, dA, 'divider', 'Divider')); }

    function toFrom(x, y, w, h) {
      var out = [], cw = (w - 6 * u) / 2;
      [['To', v.to, 'to'], ['From', v.from, 'from']].forEach(function (r, i) {
        var cx = x + i * (cw + 6 * u);
        var lab = env.text({ id: r[2] + '-label', name: r[0] + ' label', text: r[0], x: cx, y: y, w: cw, font: small, weight: 500, size: 2.1 * u, min: 1.7 * u, maxLines: 1, uppercase: true, tracking: 0.24, color: accText });
        out.push(lab);
        if (r[1]) out.push(K.field(env.text({ id: r[2], name: r[0], text: r[1], x: cx, y: y + lab.h + 0.6 * u, w: cw, font: lux ? (lk.name || lk.head) : lk.body, italic: lux && !!lk.nameI, weight: lux ? (lk.nameW || 400) : 500, size: 4 * u * bk, min: 2.4 * u, maxLines: 1, color: ink }), r[2], vals, { min: 2 * u }));
        out.push(env.line({ id: r[2] + '-line', name: r[0] + ' line', x: cx, y: y + h - 0.3 * u, w: cw, width: Math.max(2, 0.14 * u), color: C.mix(bg, ink, 0.45) }));
      });
      return out;
    }
    var al = lux || lk.airy ? 'center' : 'left';
    var left = { x: pad, y: pad, w: split - pad - 6 * u, h: H - 2 * pad };
    L = L.concat(K.column(env, left, al, {
      top: [
        v.logo ? { h: 9 * u, gap: 2.2 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } }
          : v.business ? { id: 'business', name: 'Business', text: v.business, font: lux ? small : lk.head, weight: lux ? 500 : (lk.headW || 700), size: (lux ? 2.6 : 4) * u, min: 2 * u, maxLines: 1, uppercase: lux || !!lk.caps, tracking: lux ? 0.3 : (lk.caps ? 0.1 : 0), color: lux ? accText : ink, gap: 1.4 * u, input: 'business' } : null,
        { id: 'title', name: 'Title', text: v.title || 'Gift voucher', font: lux ? (lk.name || lk.head) : small, weight: lux ? (lk.nameW || 400) : 600, italic: lux && !!lk.nameI, size: (lux ? 4.2 : 2.5) * u, min: 2 * u, maxLines: 1, uppercase: !lux, tracking: lux ? 0 : 0.24, color: lux ? ink : accText, input: 'title' }
      ],
      mid: [
        { id: 'value', name: 'Value', text: v.value, font: lk.head, weight: lk.headW || 400, size: 18 * u, min: 6 * u, maxLines: 2, lineHeight: 1.02, tracking: lk.caps ? 0.02 : -0.01, uppercase: !!lk.caps,
          color: foil ? accText : ink, fill: foil, gap: 1 * u, field: 'value', fallback: true, input: 'value' },
        v.offer ? { id: 'offer', name: 'Line under the value', text: v.offer, font: lk.body, weight: lk.bodyW || 400, italic: lux, size: 3.4 * u * bk, min: 2.3 * u, maxLines: 2, color: muted, input: 'offer' } : null
      ],
      bottom: [{ h: 9.5 * u, make: toFrom }]
    }, vals, 3 * u));
    var px = split + 6 * u, pw = W - px - (panel ? 7 * u : pad), q = v.code && v.qr !== false ? Math.min(pw * 0.68, 28 * u) : 0;
    L = L.concat(K.column(env, { x: px, y: pad, w: pw, h: H - 2 * pad }, 'center', {
      top: [
        q ? { h: q, gap: 2.2 * u, make: function (x, y, w, h) { return K.qrTile(env, v.code, x + (w - h) / 2, y, h, { key: 'code', stroke: panel ? null : C.mix(bg, ink, 0.2) }); } } : null,
        v.code ? { id: 'code-label', name: 'Code label', text: 'Voucher code', font: small, weight: 500, size: 1.9 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.22, color: pMuted, gap: 0.5 * u } : null,
        v.code ? { id: 'code', name: 'Code', text: v.code, font: 'JetBrains Mono', weight: 600, size: 3.8 * u, min: 2.1 * u, maxLines: 1, color: pInk, gap: 2.4 * u, field: 'code', input: 'code' } : null,
        v.valid ? { id: 'valid', name: 'Valid until', text: 'Valid until ' + v.valid, font: lk.body, weight: 600, size: 2.4 * u * bk, min: 1.8 * u, maxLines: 2, color: pInk, input: 'valid' } : null
      ],
      bottom: [v.terms ? { id: 'terms', name: 'Terms', text: v.terms, font: lk.body, weight: lk.bodyW || 400, size: 2 * u * bk, min: 1.6 * u, maxLines: 7, lineHeight: 1.35, color: pMuted, input: 'terms' } : null]
    }, vals, 2 * u));
    var page = env.page(X.background(lk));
    page.layers = L.filter(Boolean);
    page.values = vals;
    var fill = lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg;
    return { name: 'Voucher — ' + v.value, pages: [page].concat(K.sheets(env, { paper: env.size.print ? v.paper : 'none', W: W, H: H, trim: { w: W, h: H }, gap: env.print.mm(4), title: 'Gift vouchers', outline: C.mix(bg, ink, 0.25), sides: [{ layers: page.layers, bg: fill, values: vals }] })) };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). A voucher is a present first: the value is the
     picture, and who, the code and the small print share one quiet column or row. ---------- */
  function sam(business, value, offer, to, from, code) { return { business: business, value: value, offer: offer, to: to, from: from, code: code }; }
  var MODERN = [
    { id: 'billboard', name: 'Billboard', tags: ['bold', 'minimal'], hint: 'The value as large as the paper, standing on the bottom edge.', sample: sam('Studio Halden', '£50', 'towards any print in the shop', 'Mara', 'Jonas', 'GV-1001') },
    { id: 'ribbon', name: 'Ribbon', tags: ['playful', 'colourful'], hint: 'Two bands and a bow, like a wrapped present.', f: 'Fraunces', pal: { bg: '#0F4C3A', ink: '#FFF6EA', a: '#FF9EBB', c: '#F27BA0' }, sample: sam('The Gift Room', '£40', 'to spend on anything here', 'Amara', 'Daniel', 'GV-1002') },
    { id: 'envelope', name: 'Envelope', tags: ['elegant', 'classic'], hint: 'A folded flap and a wax seal with your first letter.', f: 'Fraunces', pal: { bg: '#F3E6D3', ink: '#3A1F14', a: '#B5362B', c: '#E4CDAF' }, sample: sam('Rosso Cantina', '€75', 'for dinner, wine or both', 'Ruben', 'Sofia', 'GV-1003') },
    { id: 'stub', name: 'Tear-off', tags: ['playful', 'colourful'], hint: 'A coupon with punched edges and a stub for the code.', f: 'Barlow Condensed', pal: { bg: '#BCE3DA', ink: '#14231F', a: '#F2603C' }, sample: sam('The Lantern Cinema', 'Two seats', 'any film, any evening', 'Greta', 'the Falk family', 'GV-1004') },
    { id: 'burst', name: 'Burst', tags: ['bold', 'playful'], hint: 'The value inside a big spiky star.', f: 'Archivo', pal: { bg: '#1F3FD6', ink: '#FFFFFF', a: '#FFD60A' }, sample: sam('Pocket Records', '20% off', 'every record in the shop', '', '', 'VINYL20') },
    { id: 'horizon', name: 'Horizon', tags: ['colourful', 'elegant'], hint: 'The value resting in a round of colour.', sample: sam('Sol House', '€60', 'six morning classes', 'Amara', 'Inês', 'GV-1006') },
    { id: 'spine', name: 'Spine', tags: ['bold', 'dark'], hint: 'The value turned on its side in tall letters.', sample: sam('Field & Verge', '£100', 'towards plants, pots and planting', 'Tomas', 'everyone at work', 'GV-1007') },
    { id: 'haze', name: 'Haze', tags: ['elegant', 'colourful'], hint: 'Soft pools of colour under a light, large value.', sample: sam('Osmia', 'One facial', 'sixty minutes, any weekday', 'Chloé', 'Elio', 'GV-1008') },
    { id: 'blocks', name: 'Colour blocks', tags: ['colourful', 'bold'], hint: 'Four flat colours, one for each thing to know.', sample: sam('Paper Moon', '£25', 'on books for small readers', 'Yuki', 'Grandma', 'GV-1009') },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'A wall of cut shapes with the code on a card.', sample: sam('Casa Bloque', '€30', 'for wooden toys, made here', 'Leo', 'Paloma', 'GV-1010') },
    { id: 'repeat', name: 'Repeat', tags: ['bold', 'colourful'], hint: 'The value printed over and over, once in the light.', sample: sam('Late Shift', '$80', 'at the bar or on the door', 'Dita', 'the band', 'GV-1011') },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Fine lines, each detail in its own labelled cell.', sample: sam('Brandt Books', '€45', 'new and nearly new', 'Leah', 'Otto', 'GV-1012') }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { ribbon: { featured: 1 }, billboard: { featured: 2 }, envelope: { featured: 3 }, haze: { featured: 4 }, stub: { featured: 5 }, burst: { featured: 6 },
    classic: { tags: ['classic', 'elegant'] }, modern: { tags: ['minimal', 'classic'] }, festive: { tags: ['colourful', 'classic'] }, minimal: { tags: ['minimal'] }, dark: { tags: ['dark', 'elegant'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], W = env.W, H = env.H, C = env.color, p = Object.assign({}, def.pal), head = def.f, u = Math.min(W / 180, H / 99);
    if (v.accent) p.a = v.accent;
    var small = { 'League Gothic': 'Barlow', 'Barlow Condensed': 'Barlow', 'Instrument Serif': 'Jost', Fraunces: 'Figtree' }[head] || head, hw = head === 'League Gothic' || head === 'Instrument Serif' ? 400 : 700;
    var m = 9 * u, R = W - m, B = H - m, vals = {}, P = new D.Side(env, K, vals), title = v.title || 'Gift voucher', word = v.business || title, first = D.firstLetter(word, 'G');
    var hasQr = !!v.code && v.qr !== false;
    if (v.code) vals.code = v.code;
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function soft(ink, bg) { return C.readable(bg, [C.mix(ink, bg, 0.24), ink]); }
    function sm(id, name, text, color, o) { return Object.assign({ id: id, name: name, text: text, font: small, weight: 500, size: 3 * u, min: 1.9 * u, lines: 1, lh: 1.3, color: color, input: id, gap: 2 * u }, o); }
    /* The value filling a box: a price on one line, or words on up to three. */
    function value(o) {
      var spec = Object.assign({ id: 'value', name: 'Value', text: v.value, font: head, weight: hw, lh: 0.92, tr: hw === 400 ? 0 : -0.035, lines: 3, input: 'value' }, o), s = P.big(spec), z = P.size(Object.assign({}, spec, { size: s, min: s }));
      return P.t(Object.assign({}, spec, { size: s, min: s * 0.98, field: 'value' }, o.sink != null ? { base: o.base + z.m.cap * s * o.sink } : null, o.centre ? { top: o.top + (o.h - z.h) / 2 } : null));
    }
    /* Whose shop it is, and what this is. */
    function brand(o) {
      var lh = v.logo ? (o.logoH || 11) * u : 0;
      if (v.logo) P.push(K.logo(env, v.logo, { x: o.x, y: o.top, w: o.w, h: lh }, { align: o.al || 'left', valign: 'top' }));
      return P.stack([v.logo || !v.business ? null : sm('business', 'Business', v.business, o.color, { font: head, weight: hw === 400 ? 400 : 700, size: (hw === 400 ? 6.4 : 4.8) * u, min: 2.6 * u, lines: 2, lh: 1.05, gap: 2.3 * u }), sm('title', 'Title', title, o.soft || o.color, { size: 3.1 * u }), o.offer && v.offer ? sm('offer', 'Line under the value', v.offer, o.color, { lines: 2, size: 3.1 * u }) : null],
        { x: o.x, w: o.w, al: o.al, top: o.top + (lh ? lh + 3 * u : 0), h: o.h && o.h - (lh ? lh + 3 * u : 0) });
    }
    function offer(color, o) { return v.offer ? P.t(sm('offer', 'Line under the value', v.offer, color, Object.assign({ size: 3.8 * u, min: 2.4 * u, lines: 2, lh: 1.25 }, o))) : { base: o.top != null ? o.top : o.base, top: o.base != null ? o.base : o.top }; }
    /* One line to fill in, printed or by hand: the word sits on it, its label under it. */
    function who(key, x, w, y, color, bg) {
      var label = key === 'to' ? 'To' : 'From';
      if (v[key]) P.t({ id: key, name: label, text: v[key], font: small, weight: 600, size: 3.9 * u, min: 2 * u, lines: 1, x: x, w: w, base: y - 1.7 * u, color: color, field: key });
      P.rule(x, y, w, C.mix(color, bg, 0.3), Math.max(2, 0.2 * u), { id: key + '-line', name: label + ' line' });
      P.t({ id: key + '-label', name: label + ' label', text: label, font: small, weight: 500, size: 2.3 * u, min: 1.8 * u, lines: 1, x: x, w: w, top: y + 1.6 * u, color: soft(color, bg) });
    }
    /* The code: its square and, beside or under it, the number and the date. Returns the top it takes. */
    function code(o) {
      var q = hasQr ? o.q : 0, side = o.under ? 0 : q + 5 * u, bare = !o.tile && C.luminance(o.bg) > 0.55, ink = o.color, items = [
        v.code ? sm('code', 'Code', v.code, ink, { font: 'JetBrains Mono', weight: 600, size: 3.5 * u, min: 1.8 * u, field: 'code', gap: 2.2 * u }) : null,
        v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, soft(ink, o.bg), { lines: 2, size: 2.5 * u, min: 1.8 * u }) : null];
      if (o.under) {
        var t = P.stack(items, { x: o.x, w: o.w, al: o.al, base: o.base }), top = items.some(Boolean) ? t.top - (bare ? Math.max(3 * u, q * 0.2 + 0.6 * u) : 3 * u) : o.base;
        if (q) { P.qr(v.code, o.al === 'center' ? o.x + (o.w - q) / 2 : o.al === 'right' ? o.x + o.w - q : o.x, top - q, q, { bg: o.bg, fg: ink, key: 'code', tile: o.tile }); top -= q; }
        return top;
      }
      if (q) P.qr(v.code, o.x, o.base - q, q, { bg: o.bg, fg: ink, key: 'code' });
      P.stack(items, { x: o.x + (q ? side : 0), w: o.w - (q ? side : 0), base: o.base });
      return o.base - Math.max(q, 9 * u);
    }
    function terms(color, bg, o) { return v.terms ? P.t(sm('terms', 'Terms', v.terms, soft(color, bg), Object.assign({ weight: 400, size: 2.15 * u, min: 1.7 * u, lines: 6, lh: 1.38 }, o))) : { top: o.base, base: o.base }; }
    /* The quiet column: who it is for at the top, the code and the small print at the foot. */
    function column(x, w, color, bg, o) {
      o = o || {};
      var y0 = o.top || m, y1 = o.base || B, step = Math.min(15.5 * u, (y1 - y0) * 0.19);
      who('to', x, w, y0 + 5.6 * u, color, bg); who('from', x, w, y0 + 5.6 * u + step, color, bg);
      var t = terms(color, bg, { x: x, w: w, base: y1 });
      code({ x: x, w: w, q: Math.min(24 * u, t.top - y0 - step - 17 * u), base: t.top - (v.terms ? 5 * u : 0), color: color, bg: bg });
    }
    /* The same as a row along the foot. */
    function row(x, w, y1, color, bg) {
      var q = hasQr ? 19 * u : 0, tw = w * 0.3, a = (w - q - tw - 14 * u) / 2;
      who('to', x, a, y1 - 5.4 * u, color, bg); who('from', x + a + 6 * u, a, y1 - 5.4 * u, color, bg);
      var tx = x + 2 * a + 12 * u, tt = w - 2 * a - 12 * u - (q ? q + 4 * u : 0), t = terms(color, bg, { x: tx, w: tt, base: y1, lines: 6, size: 2 * u });
      P.stack([v.code ? sm('code', 'Code', v.code, color, { font: 'JetBrains Mono', weight: 600, size: 3.2 * u, min: 1.8 * u, field: 'code', gap: 2 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, color, { size: 2.3 * u, min: 1.6 * u, lines: 2 }) : null], { x: tx, w: tt, base: t.top - (v.terms ? 3 * u : 0) });
      if (q) P.qr(v.code, x + w - q, y1 - q, q, { bg: bg, fg: color, key: 'code' });
      return y1 - Math.max(q, 19 * u);
    }
    var tallish = H / u > 112;

    var DRAW = {
      billboard: function () {
        var x1 = W * 0.67, ac = C.ensure(p.a, p.bg, 4.6), x0 = m * 0.8;
        var a = brand({ x: m, w: x1 - m - 12 * u, top: m, color: p.ink, offer: true });
        value({ x: x0, w: x1 - x0 - 8 * u, h: H - a.base - 14 * u, base: H - 7 * u, sink: 0, color: ac, weight: 800, tr: -0.055, lh: 0.84 });
        column(x1, R - x1, p.ink, p.bg);
        return p.bg;
      },
      ribbon: function () {
        var vx = W * 0.3, vw = 15 * u, hy = H * (tallish ? 0.37 : 0.4), hh = 15 * u, cx = vx + vw / 2, cy = hy + hh / 2, dk = C.mix(p.a, '#000000', 0.16), s = 1.18 * u;
        P.rect(vx, 0, vw, H, p.a, { id: 'ribbon', name: 'Ribbon down' }); P.rect(0, hy, W, hh, p.a, { id: 'ribbon', name: 'Ribbon across' });
        var g = function (d, f) { return '<path d="' + d + '" fill="' + f + '"/>'; }, X = function (x) { return (cx + x * s).toFixed(1); }, Y = function (y) { return (cy + y * s).toFixed(1); }, loop = function (k) { return 'M' + X(0) + ' ' + Y(0) + 'C' + X(k * 8) + ' ' + Y(-17) + ' ' + X(k * 27) + ' ' + Y(-21) + ' ' + X(k * 27) + ' ' + Y(-7) + 'C' + X(k * 27) + ' ' + Y(5) + ' ' + X(k * 10) + ' ' + Y(6) + ' ' + X(0) + ' ' + Y(0) + 'z'; }, inn = function (k) { return 'M' + X(k * 3) + ' ' + Y(-2) + 'C' + X(k * 9) + ' ' + Y(-11) + ' ' + X(k * 20) + ' ' + Y(-14) + ' ' + X(k * 20) + ' ' + Y(-7) + 'C' + X(k * 20) + ' ' + Y(-1) + ' ' + X(k * 10) + ' ' + Y(1) + ' ' + X(k * 3) + ' ' + Y(-2) + 'z'; }, tail = function (k) { return 'M' + X(0) + ' ' + Y(0) + 'L' + X(k * 20) + ' ' + Y(17) + 'L' + X(k * 14.5) + ' ' + Y(17.6) + 'L' + X(k * 11) + ' ' + Y(22) + 'L' + X(k * -1) + ' ' + Y(4) + 'z'; };
        P.draw('bow', 'Bow', cx - 34 * u, cy - 27 * u, 68 * u, 56 * u, g(tail(1), p.c) + g(tail(-1), p.c) + g(loop(1), p.c) + g(loop(-1), p.c) + g(inn(1), dk) + g(inn(-1), dk) + '<rect x="' + X(-4.6) + '" y="' + Y(-5) + '" width="' + (9.2 * s).toFixed(1) + '" height="' + (10 * s).toFixed(1) + '" rx="' + (3.4 * s).toFixed(1) + '" fill="' + p.a + '"/>');
        var x = cx + 31 * u, y2 = hy + hh, bx = vx + vw + 8 * u;
        brand({ x: x, w: R - x, top: m, h: hy - m - 3 * u, color: p.ink });
        var ac = C.ensure(p.a, p.bg, 4.6), cw = (R - bx - 6 * u) / 2, vv;
        if (tallish) {
          vv = value({ x: bx + 14 * u, w: R - bx - 14 * u, top: y2 + 9 * u, h: (H - y2) * 0.36, lines: 2, color: ac });
          offer(p.ink, { x: bx + 14 * u, w: R - bx - 14 * u, top: vv.base + 3.6 * u, lines: 1, size: 3.3 * u, min: 2 * u });
          who('to', bx, cw, B - 5.4 * u, p.ink, p.bg); who('from', bx + cw + 6 * u, cw, B - 5.4 * u, p.ink, p.bg);
        } else {
          var fx = R - 42 * u, of = offer(p.ink, { x: x - 6 * u, w: fx - x, base: B, lines: 2, size: 3.1 * u, min: 1.9 * u });
          value({ x: x - 6 * u, w: fx - x, top: y2 + 9 * u, h: of.top - y2 - 14 * u, lines: 3, color: ac });
          who('to', fx, R - fx, B - 21 * u, p.ink, p.bg); who('from', fx, R - fx, B - 5.4 * u, p.ink, p.bg);
        }
        var lw = vx - m - 7 * u, q = Math.min(lw, 25 * u);
        terms(p.ink, p.bg, { x: m, w: vx - m - 12 * u, top: m, lines: 9, size: 1.95 * u, min: 1.6 * u });
        code({ x: m, w: lw, q: q, under: 1, base: B, color: p.ink, bg: p.bg });
        return p.bg;
      },
      envelope: function () {
        var fy = H * (tallish ? 0.47 : 0.43), r = (tallish ? 11.5 : 9.5) * u, seal = '', i, n = 26, wob = D.rng(word), cx = W / 2, sink = on(p.a, ['#FFFFFF', p.bg]);
        P.draw('flap', 'Envelope flap', 0, 0, W, fy + 2 * u, '<path d="M0 0H' + W + 'L' + cx + ' ' + fy + 'z" fill="' + p.c + '"/>');
        for (i = 0; i <= n; i++) { var t = i / n * 2 * Math.PI, rr = i === n ? 0 : r * (1 + 0.075 * Math.sin(t * 5 + 1) + 0.05 * (wob() - 0.5)); if (i < n) seal += (i ? 'L' : 'M') + (cx + rr * Math.cos(t)).toFixed(1) + ' ' + (fy - 2 * u + rr * Math.sin(t)).toFixed(1); }
        P.draw('seal', 'Wax seal', cx - r * 1.2, fy - 2 * u - r * 1.2, r * 2.4, r * 2.4, '<path d="' + seal + 'z" fill="' + p.a + '" stroke="' + p.a + '" stroke-width="' + 2 * u + '" stroke-linejoin="round"/><circle cx="' + cx + '" cy="' + (fy - 2 * u) + '" r="' + r * 0.76 + '" fill="none" stroke="' + C.mix(p.a, '#000000', 0.22) + '" stroke-width="' + 0.7 * u + '"/>');
        P.glyph(first, { font: head, weight: 600, capH: r * 0.64, cx: cx, cy: fy - 2 * u, color: sink, id: 'seal-letter', name: 'Letter on the seal' });
        brand({ x: W * 0.26, w: W * 0.48, al: 'center', top: 8 * u, h: fy - r - 14 * u, color: C.ensure(p.ink, p.c, 7), logoH: 9 });
        var q = hasQr ? 21 * u : 0, side = W * 0.27, vw = W - 2 * side - 16 * u, vt = fy + r + 3 * u, vh = B - vt - (v.offer ? 8.4 * u : 0);
        value({ x: (W - vw) / 2, w: vw, al: 'center', top: vt, h: vh, centre: 1, lines: 2, color: C.ensure(p.a, p.bg, 4.6), weight: 600 });
        offer(p.ink, { x: (W - vw) / 2, w: vw, al: 'center', base: B - 0.5 * u, lines: 1, size: 3.1 * u, min: 1.8 * u });
        who('to', m, side - m, B - 21 * u, p.ink, p.bg); who('from', m, side - m, B - 5.4 * u, p.ink, p.bg);
        var tx = W - side;
        code({ x: tx, w: side - m, q: q, under: 1, al: 'right', base: B, color: p.ink, bg: p.bg });
        terms(p.ink, p.bg, { x: m, w: side - m - 6 * u, base: B - 33 * u, size: 1.85 * u, min: 1.6 * u, lines: 7 });
        return p.bg;
      },
      stub: function () {
        var x1 = W * 0.7, ia = on(p.a, [p.ink]), k = Math.round(H / (9 * u)), i, d = '';
        P.rect(x1, 0, W - x1, H, p.a, { id: 'stub', name: 'Stub' });
        for (i = 0; i < 40; i++) d += '<circle cx="' + x1 + '" cy="' + (H * (i + 0.5) / 40).toFixed(1) + '" r="' + 0.55 * u + '" fill="#FFFFFF"/>';
        P.draw('perforation', 'Perforation', x1 - u, 0, 2 * u, H, d);
        for (i = 0; i < k; i++) { P.circle(0, H * (i + 0.5) / k, 2.6 * u, '#FFFFFF', { id: 'bite', name: 'Punched edge' }); P.circle(W, H * (i + 0.5) / k, 2.6 * u, '#FFFFFF', { id: 'bite', name: 'Punched edge' }); }
        var x = m + 3 * u, w = x1 - x - 9 * u, a = brand({ x: x, w: w, top: m, color: p.ink }), y = B - 5.4 * u, cw = (w - 6 * u) / 2;
        who('to', x, cw, y, p.ink, p.bg); who('from', x + cw + 6 * u, cw, y, p.ink, p.bg);
        var b1 = y - 13 * u, o = offer(p.ink, { x: x, w: w, base: b1, lines: 1 }), y0 = a.base + 6 * u, y2 = (v.offer ? o.top - 4 * u : b1);
        value({ x: x, w: w, top: y0, h: y2 - y0, centre: 1, upper: true, weight: 800, tr: -0.01, lines: 2, lh: 0.88, color: p.ink });
        var sx = x1 + 7 * u, sw = W - sx - 7.5 * u, t = terms(ia, p.a, { x: sx, w: sw, base: B, lines: 7, size: 2.05 * u });
        code({ x: sx, w: sw, q: Math.min(sw, t.top - m - 20 * u, 32 * u), under: 1, base: t.top - 5 * u, color: ia, bg: p.a });
        return p.bg;
      },
      burst: function () {
        var x1 = W * 0.67, r = Math.min(H * 0.6, x1 * 0.5 - 3 * u), cx = x1 * 0.5 - 2 * u, cy = H * 0.5, n = 22, d = '', i, ia = on(p.a, ['#111111']);
        for (i = 0; i < 2 * n; i++) { var q = i % 2 ? r * 0.83 : r, t = Math.PI * i / n + 0.07; d += (i ? 'L' : 'M') + (cx + q * Math.cos(t)).toFixed(1) + ' ' + (cy + q * Math.sin(t)).toFixed(1); }
        P.draw('burst', 'Star', cx - r, cy - r, 2 * r, 2 * r, '<path d="' + d + 'z" fill="' + p.a + '"/>');
        var h = r * (v.offer ? 0.82 : 1.05), w = r * 1.34, z = value({ x: cx - w / 2, w: w, al: 'center', top: cy - r * 0.62, h: h, centre: 1, weight: 900, upper: true, tr: -0.04, lh: 0.86, color: ia, lines: 2 });
        offer(ia, { x: cx - r * 0.55, w: r * 1.1, al: 'center', top: Math.max(z.base + 5 * u, cy + r * 0.3), lines: 2, weight: 700, size: 3.6 * u });
        var a = brand({ x: x1, w: R - x1, top: m, color: p.ink, h: 22 * u });
        column(x1, R - x1, p.ink, p.bg, { top: a.base + 7 * u });
        return p.bg;
      },
      horizon: function () {
        var side = W * 0.22, half = W / 2 - side - 3 * u, r = Math.min(half, H * 0.72), cx = W / 2, cy = H - (tallish ? 26 * u : 0), ink = on(p.a, ['#FFFFFF', p.ink]);
        P.circle(cx, cy, r, p.a, { name: 'Sun' });
        brand({ x: cx - W * 0.28, w: W * 0.56, al: 'center', top: m, h: cy - r - m - 3 * u, color: p.ink, logoH: 8 });
        value({ x: cx - r * 0.72, w: r * 1.44, al: 'center', top: cy - r * 0.68, h: r * 0.36, centre: 1, lines: 2, lh: 0.95, color: ink });
        offer(ink, { x: cx - r * 0.72, w: r * 1.44, al: 'center', top: cy - r * 0.68 + r * 0.36 + 5 * u, lines: 2, size: 3.4 * u });
        who('to', m, side - m, B - 21 * u, p.ink, p.bg); who('from', m, side - m, B - 5.4 * u, p.ink, p.bg);
        code({ x: W - side, w: side - m, q: 21 * u, under: 1, al: 'right', base: B, color: p.ink, bg: p.bg });
        terms(p.ink, p.bg, { x: m, w: side - m, top: m + 0.4 * u, lines: 9, size: 1.9 * u, min: 1.6 * u });
        return p.bg;
      },
      spine: function () {
        var ac = C.ensure(p.a, p.bg, 4.6), band = W * 0.31, s0 = { id: 'value', name: 'Value', text: v.value, font: head, weight: 400, upper: true, lh: 0.88, color: ac, w: H - 2 * m * 0.8, h: band, lines: 2, input: 'value' }, s = P.big(s0);
        var z = P.turn(Object.assign({}, s0, { size: s, min: s * 0.98, field: 'value' }), { x: m * 0.9, y: m * 0.8, w: band, h: H - 2 * m * 0.8 }), x = m * 0.9 + z.h + 11 * u, x1 = W * 0.68, w = x1 - x - 9 * u;
        brand({ x: x, w: w, top: m, color: p.ink });
        offer(p.ink, { x: x, w: w, base: B, lines: 4, size: 4.6 * u, weight: 600, lh: 1.16 });
        P.vrule(x1 - 5 * u, m, H - 2 * m, C.mix(p.ink, p.bg, 0.6), 0.2 * u);
        column(x1, R - x1, p.ink, p.bg);
        return p.bg;
      },
      haze: function () {
        P.mesh(0, 0, W, H, p.bg, [[p.d, 0.02, 0.05, 0.42], [p.a, 0.62, -0.05, 0.4], [p.c, 0.98, 0.4, 0.38], [C.mix(p.a, '#FFFFFF', 0.35), 0.25, 1.05, 0.4]]);
        var a = brand({ x: m, w: W * 0.5, top: m, color: p.ink }), base = C.mix(p.bg, '#FFFFFF', 0.4), y = row(m, W - 2 * m, B, p.ink, base);
        offer(p.ink, { x: W * 0.6, w: R - W * 0.6, top: m + 0.4 * u, al: 'right', lines: 3, size: 3.4 * u });
        value({ x: m, w: W - 2 * m, top: a.base + 7 * u, h: y - a.base - 14 * u, centre: 1, lines: 1, weight: 500, tr: -0.055, color: p.ink });
        return p.bg;
      },
      blocks: function () {
        var x1 = W * 0.56, y1 = H * 0.62, x2 = W * 0.78, ia = on(p.a, ['#FFFFFF']), ic = on(p.c, [p.ink]), dk = p.ink, id = on(dk, ['#FFFFFF', p.bg]);
        P.rect(0, 0, x1, y1, p.a, { name: 'Value block' }); P.rect(x1, 0, W - x1, y1, p.bg, { name: 'Pale block' }); P.rect(0, y1, x2, H - y1, p.c, { name: 'Side block' }); P.rect(x2, y1, W - x2, H - y1, dk, { name: 'Dark block' });
        value({ x: m, w: x1 - m - 7 * u, top: m, h: y1 - m - 8 * u, centre: 1, color: ia, weight: 800, tr: -0.045, lines: 2 });
        var x = x1 + 7 * u, w = R - x;
        brand({ x: x, w: w, top: m, color: on(p.bg), h: y1 * 0.45 });
        offer(on(p.bg), { x: x, w: w, base: y1 - 7 * u, lines: 3, size: 3.4 * u });
        var wy = B - 5.4 * u, cw = (x2 - m - 20 * u) / 2; who('to', m, cw, wy, ic, p.c); who('from', m + cw + 7 * u, cw, wy, ic, p.c);
        terms(ic, p.c, { x: m, w: x2 - m - 13 * u, top: y1 + 6.4 * u, lines: 3, size: 2 * u });
        var bw = W - x2, q = hasQr ? Math.min(H - y1 - (v.valid ? 19 : 14) * u, 24 * u) : 0, tx = x2 + 6 * u;
        code({ x: tx, w: bw - 11 * u, q: q, under: 1, base: H - 5 * u, color: id, bg: dk });
        return p.a;
      },
      tiles: function () {
        var n = 5, s = H / n, cols = Math.max(3, Math.round(W * 0.3 / s)), x1 = W - cols * s, cs = [p.a, p.ink, p.c, p.d, p.e];
        P.tiles(x1, 0, cols, n, s, word, cs);
        var q = hasQr ? 24 * u : 0, cw = cols * s - 1.0 * s, ch = q + (v.valid ? 19 : 13) * u, x = x1 + (cols * s - cw) / 2, y = (H - ch) / 2;
        if (v.code || v.valid) { P.rect(x, y, cw, ch, '#FFFFFF', { id: 'code-card', name: 'Code card' }); code({ x: x + 5 * u, w: cw - 10 * u, q: q, under: 1, base: y + ch - 5 * u, color: p.ink, bg: '#FFFFFF', tile: 1 }); }
        var w = x1 - m - 9 * u, a = brand({ x: m, w: w, top: m, color: p.ink }), t = terms(p.ink, p.bg, { x: m, w: w, base: B, lines: 3 }), wy = t.top - (v.terms ? 11 : 5.4) * u, cw2 = (w - 6 * u) / 2;
        who('to', m, cw2, wy, p.ink, p.bg); who('from', m + cw2 + 6 * u, cw2, wy, p.ink, p.bg);
        var o = offer(p.ink, { x: m, w: w, base: wy - 13 * u, lines: 1 }), y2 = v.offer ? o.top - 4.4 * u : wy - 13 * u;
        value({ x: m, w: w, top: a.base + 6 * u, h: y2 - a.base - 6 * u, centre: 1, lines: 2, color: C.ensure(p.a, p.bg, 4.6), weight: 700 });
        return p.bg;
      },
      repeat: function () {
        var ac = C.ensure(p.a, p.bg, 4.6), ph = 40 * u, area = H - ph, cap = area / 3.7, s = cap / D.metrics({ font: head, weight: 900 }).cap, txt = String(v.value).toUpperCase(), g = D.ink(txt + '  ', head, 900), one = (g.adv - 0.02 * (txt.length + 2)) * s, fit = one > W * 0.9 ? W * 0.9 / one : 1, i, dim = C.mix(p.bg, p.a, 0.2);
        s *= fit; cap *= fit; one *= fit;
        var rows = Math.max(3, Math.round(area / (cap * 1.23))), pit = area / rows, reps = Math.ceil(W / one) + 1, lit = Math.floor(rows / 2);
        for (i = 0; i < rows; i++) {
          var base = i * pit + pit * 0.5 + cap / 2, off = (i - lit) % 2 ? one * 0.5 : 0, k, txts = [];
          for (k = 0; k < reps; k++) txts.push(txt);
          P.t({ id: 'echo', name: 'Repeated value', text: txts.join('  '), font: head, weight: 900, size: s, min: s, tr: -0.02, lines: 1, x: m - off, w: one * (reps + 1), base: base, color: dim, ghost: 1 });
          if (i === lit) { var lx = m + (one * 2 < W * 0.8 ? one : 0); P.rect(lx - 1 * u, i * pit, one, pit, p.bg, { id: 'clear', name: 'Clear space' }); P.t({ id: 'value', name: 'Value', text: txt, font: head, weight: 900, size: s, min: s * 0.98, tr: -0.02, lines: 1, x: lx, w: Math.min(one * 1.02, R - lx), base: base, color: ac, field: 'value', input: 'value' }); }
        }
        var ink = on(p.a, [p.bg]), y0 = H - ph;
        P.rect(0, y0, W, ph, p.a, { id: 'foot', name: 'Foot block' });
        var bw = W * 0.24;
        brand({ x: m, w: bw, top: y0 + 7.5 * u, color: ink, h: ph - 14 * u, offer: true, logoH: 8 });
        row(m + bw + 8 * u, W - 2 * m - bw - 8 * u, H - 7.5 * u, ink, p.a);
        return p.bg;
      },
      ledger: function () {
        var t = Math.max(2, 0.2 * u), y1 = H * 0.52, y2 = y1 + (H - y1) * 0.46, lab = C.ensure('#5E6862', p.bg, 4.6), x2 = W * 0.76, ac = C.ensure(p.a, p.bg, 4.6), cells, i;
        value({ x: m, w: W * 0.6 - m, top: m, h: y1 - m - 9 * u, centre: 1, weight: 500, tr: -0.05, color: ac, lines: 2 });
        brand({ x: W * 0.64, w: R - W * 0.64, top: m, color: p.ink, soft: lab, offer: true, h: y1 - m - 6 * u });
        P.rule(0, y1, W, p.ink, t); P.rule(0, y2, x2, p.ink, t); P.vrule(x2, y1, H - y1, p.ink, t); P.vrule(x2 / 2, y1, H - y1, p.ink, t);
        function label(tx, x, y) { P.t({ id: 'label', name: 'Label', text: tx, font: 'Geist Mono', weight: 400, size: 2.3 * u, min: 1.8 * u, lines: 1, x: x, w: 40 * u, top: y + 3.6 * u, color: lab }); }
        cells = [['To', 'to', m, y1], ['From', 'from', x2 / 2 + 4 * u, y1], ['Code', 'code', m, y2]];
        for (i = 0; i < 3; i++) { var c = cells[i], cw = (c[2] < x2 / 2 ? x2 / 2 : x2) - c[2] - 4 * u; if (c[1] === 'code' && !v.code) continue; label(c[0], c[2], c[3]); if (v[c[1]]) P.t({ id: c[1], name: c[0], text: v[c[1]], font: c[1] === 'code' ? 'Geist Mono' : small, weight: 500, size: 4 * u, min: 2.1 * u, lines: 1, x: c[2], w: cw, top: c[3] + 10 * u, color: p.ink, field: c[1] }); }
        if (v.valid) P.t(sm('valid', 'Valid until', 'Valid until ' + v.valid, p.ink, { x: m, w: x2 / 2 - m - 4 * u, top: y2 + 16.4 * u, size: 2.2 * u, min: 1.6 * u }));
        terms(p.ink, p.bg, { x: x2 / 2 + 4 * u, w: x2 / 2 - 8 * u, top: y2 + 3.8 * u, base: null, size: 2 * u, lines: 6 });
        if (hasQr) { var q = Math.min(W - x2 - 14 * u, H - y1 - 14 * u); P.qr(v.code, x2 + (W - x2 - q) / 2, y1 + (H - y1 - q) / 2, q, { bg: p.bg, fg: p.ink, key: 'code' }); }
        return p.bg;
      }
    };
    var bg = DRAW[env.style](), page = env.page(bg);
    page.layers = P.L; page.values = vals;
    return { name: 'Voucher — ' + v.value, pages: [page].concat(D.sheets(env, K, { paper: env.size.print ? v.paper : 'none', W: W, H: H, trim: { w: W, h: H }, gap: env.print.mm(4), title: 'Gift vouchers', piece: 'Voucher', outline: C.mix(bg, C.readable(bg, ['#111111', '#FFFFFF']), 0.25), sides: [{ layers: P.L, bg: bg, vals: vals }] })) };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'voucher',
      name: 'Gift voucher',
      category: 'Business',
      summary: 'A gift voucher or coupon with a value, a code and terms, ready to print or send.',
      keywords: ['gift voucher', 'gift certificate', 'coupon', 'gift card', 'voucher', 'discount', 'offer', 'salon', 'shop', 'print'],
      sizes: [K.size('dl', 'DL', 210, 99), K.size('a6-wide', 'A6', 148, 105), { id: 'share', name: 'Share', w: 1600, h: 900 }],
      maxPages: 2,
      inputs: [
        { key: 'title', label: 'Title', type: 'text', max: 28, placeholder: 'Gift voucher', default: 'Gift voucher' },
        { key: 'value', label: 'Value or offer', type: 'text', required: true, max: 24, placeholder: '£50' },
        { key: 'offer', label: 'Line under it', type: 'text', max: 70, placeholder: 'towards any treatment' },
        { key: 'business', label: 'Business', type: 'text', max: 40, placeholder: 'Willow Day Spa' },
        { key: 'to', label: 'To', type: 'text', max: 40, hint: 'Leave empty for a line to write on.' },
        { key: 'from', label: 'From', type: 'text', max: 40 },
        { key: 'code', label: 'Code', type: 'text', max: 20, placeholder: 'GV-1001' },
        { key: 'qr', label: 'Code as a QR code too', type: 'toggle', default: true },
        { key: 'valid', label: 'Valid until', type: 'text', max: 30, placeholder: '31 December 2027' },
        { key: 'terms', label: 'Terms', type: 'longtext', max: 200, maxLines: 3, placeholder: 'Not exchangeable for cash. One voucher per visit.' },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'paper', label: 'Print sheet', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }] },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'classic', name: 'Classic', hint: 'Cream with a gold border and a serif value.' }, { id: 'modern', name: 'Modern', hint: 'White with a colour panel for the code.' },
        { id: 'festive', name: 'Festive', hint: 'Deep red with confetti, for the holidays.' }, { id: 'minimal', name: 'Minimal', hint: 'Black on white, nothing extra.' }, { id: 'dark', name: 'Dark', hint: 'Charcoal with a gold border.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { title: 'Gift voucher', value: '£50', offer: 'towards any treatment', business: 'Willow Day Spa', to: 'Amara', from: 'Daniel', code: 'GV-1001', qr: true, valid: '31 December 2027',
        terms: 'Not exchangeable for cash. One voucher per visit. Please book ahead and bring this voucher with you.', paper: 'none' }, styles: MODERN.reduce(function (o, m) { o[m.id] = m.sample; return o; }, {}) },
      ui: K.many('voucher', LIST, { to: 0, from: 1, code: 3 }, 0, { input: 'code', key: 'code', start: 'GV-1001', noun: 'voucher', nouns: 'vouchers', always: true }),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, style = env.style;
        var T = Object.assign({}, S[style] || S.classic);
        if (v.accent) T.accent = v.accent;
        var u = Math.min(W / 180, H / 99), bg = T.bg, ink = T.ink, muted = C.readable(bg, [T.muted, ink]), acc = C.ensure(T.accent, bg, 4.5);
        var bk = T.bodyK || 1, hk = T.headK || 1, pad = (T.frame ? 11 : 9) * u, split = W * 0.67, L = [], vals = {};
        var panelBg = T.panel ? acc : bg, pInk = T.panel ? C.readable(acc, ['#FFFFFF', ink]) : ink, pMuted = T.panel ? pInk : muted;

        if (T.panel) L.push(env.rect({ id: 'panel', name: 'Colour panel', x: split, y: 0, w: W - split, h: H, fill: acc }));
        if (T.dots) {
          var d = '';
          for (var i = 0; i < 46; i++) { var x = env.random() * 180, y = env.random() < 0.5 ? env.random() * 6 : H / u - env.random() * 6; d += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (0.5 + env.random() * 1.1).toFixed(2) + '" fill="' + (i % 3 ? T.accent : '#FFFFFF') + '" opacity="' + (0.35 + env.random() * 0.5).toFixed(2) + '"/>'; }
          L.push(env.svg({ id: 'dots', name: 'Confetti', x: 0, y: 0, w: W, h: H, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + (W / u).toFixed(1) + ' ' + (H / u).toFixed(1) + '">' + d + '</svg>' }));
        }
        if (T.frame) L.push(env.rect({ id: 'frame', name: 'Border', x: 4.5 * u, y: 4.5 * u, w: W - 9 * u, h: H - 9 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.35 * u), color: acc } }));
        if (!T.panel) L.push(env.svg({ id: 'divider', name: 'Divider', x: split - u, y: pad, w: 2 * u, h: H - 2 * pad,
          markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 100" preserveAspectRatio="none"><path d="M1 0V100" stroke="' + C.mix(bg, ink, 0.45) + '" stroke-width="0.25" stroke-dasharray="1.2 1.2" fill="none"/></svg>' }));

        function toFrom(x, y, w, h) {
          var out = [], cw = (w - 6 * u) / 2;
          [['To', v.to, 'to'], ['From', v.from, 'from']].forEach(function (r, i) {
            var cx = x + i * (cw + 6 * u);
            var lab = env.text({ id: r[2] + '-label', name: r[0] + ' label', text: r[0], x: cx, y: y, w: cw, font: T.body, weight: 700, size: 2.3 * u * bk, min: 1.8 * u, maxLines: 1, uppercase: true, tracking: 0.16, color: acc });
            out.push(lab);
            if (r[1]) out.push(K.field(env.text({ id: r[2], name: r[0], text: r[1], x: cx, y: y + lab.h + 0.6 * u, w: cw, font: T.body, weight: 400, size: 4 * u * bk, min: 2.4 * u, maxLines: 1, color: ink }), r[2], vals, { min: 2 * u }));
            out.push(env.line({ id: r[2] + '-line', name: r[0] + ' line', x: cx, y: y + h - 0.3 * u, w: cw, width: Math.max(2, 0.18 * u), color: C.mix(bg, ink, 0.5) }));
          });
          return out;
        }
        var left = { x: pad, y: pad, w: split - pad - 6 * u, h: H - 2 * pad };
        L = L.concat(K.column(env, left, 'left', {
          top: [
            v.logo ? { h: 10 * u, gap: 2.4 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: 'left' }); } }
              : v.business ? { id: 'business', name: 'Business', text: v.business, font: T.head, weight: T.headW, size: 4.4 * u * hk, min: 2.6 * u, maxLines: 1, color: ink, gap: 1.6 * u, input: 'business' } : null,
            { id: 'title', name: 'Title', text: v.title || 'Gift voucher', font: T.body, weight: 700, size: 2.7 * u * bk, min: 2 * u, maxLines: 1, uppercase: true, tracking: 0.24, color: acc, input: 'title' }
          ],
          mid: [
            { id: 'value', name: 'Value', text: v.value, font: T.head, weight: T.headW, size: 19 * u * hk, min: 6 * u, maxLines: 2, lineHeight: 1.02, tracking: -0.01, color: ink, gap: 1 * u, field: 'value', fallback: true, input: 'value' },
            v.offer ? { id: 'offer', name: 'Line under the value', text: v.offer, font: T.body, weight: 400, size: 3.7 * u * bk, min: 2.4 * u, maxLines: 2, color: muted, input: 'offer' } : null
          ],
          bottom: [{ h: 9.5 * u, make: toFrom }]
        }, vals, 3 * u));

        var px = split + 6 * u, pw = W - px - (T.panel ? 7 * u : pad), q = v.code && v.qr !== false ? Math.min(pw * 0.72, 30 * u) : 0;
        L = L.concat(K.column(env, { x: px, y: pad, w: pw, h: H - 2 * pad }, 'center', {
          top: [
            q ? { h: q, gap: 2.4 * u, make: function (x, y, w, h) { return K.qrTile(env, v.code, x + (w - h) / 2, y, h, { key: 'code', stroke: T.panel ? null : C.mix(bg, ink, 0.2) }); } } : null,
            v.code ? { id: 'code-label', name: 'Code label', text: 'Voucher code', font: T.body, weight: 700, size: 2 * u * bk, min: 1.7 * u, maxLines: 1, uppercase: true, tracking: 0.16, color: pMuted, gap: 0.5 * u } : null,
            v.code ? { id: 'code', name: 'Code', text: v.code, font: 'JetBrains Mono', weight: 700, size: 4 * u, min: 2.2 * u, maxLines: 1, color: pInk, gap: 2.6 * u, field: 'code', input: 'code' } : null,
            v.valid ? { id: 'valid', name: 'Valid until', text: 'Valid until ' + v.valid, font: T.body, weight: 700, size: 2.5 * u * bk, min: 1.9 * u, maxLines: 2, color: pInk, input: 'valid' } : null
          ],
          bottom: [v.terms ? { id: 'terms', name: 'Terms', text: v.terms, font: T.body, weight: 400, size: 2.1 * u * bk, min: 1.7 * u, maxLines: 7, lineHeight: 1.35, color: pMuted, input: 'terms' } : null]
        }, vals, 2 * u));
        if (panelBg && v.code) vals.code = v.code;

        var page = env.page(bg);
        page.layers = L;
        page.values = vals;
        var pages = [page].concat(K.sheets(env, { paper: env.size.print ? v.paper : 'none', W: W, H: H, trim: { w: W, h: H }, gap: env.print.mm(4), title: 'Gift vouchers', outline: C.mix(bg, ink, 0.25), sides: [{ layers: L, bg: bg, values: vals }] }));
        return { name: 'Voucher — ' + v.value, pages: pages };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
