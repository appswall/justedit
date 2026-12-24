/* Quick maker: event tickets with a tear-off stub and a perforation line. The ticket number (also the QR code) and the
   seat are fields, so Create many makes a numbered run from a list. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    classic: { bg: '#FBF6E9', ink: '#2A2118', muted: '#5C4E3C', accent: '#9B2C2C', head: 'Playfair Display', headW: 800, body: 'Lora', frame: 1 },
    bold: { bg: '#FFD23F', ink: '#16131C', muted: '#3A3542', accent: '#16131C', head: 'Anton', headW: 400, caps: 1, headK: 1.12, body: 'Work Sans' },
    dark: { bg: '#15171D', ink: '#F5F0E6', muted: '#C9C2B4', accent: '#E0B15C', head: 'Bebas Neue', headW: 400, caps: 1, headK: 1.25, body: 'Inter' },
    minimal: { bg: '#FFFFFF', ink: '#15171C', muted: '#555B66', accent: '#2450D8', head: 'Inter Tight', headW: 800, body: 'Inter' }
  };
  var LIST = [['no', 'seat']].concat([['A-0001', 'Row A, seat 1'], ['A-0002', 'Row A, seat 2'], ['A-0003', 'Row A, seat 3'], ['A-0004', 'Row A, seat 4'], ['B-0005', 'Row B, seat 1'], ['B-0006', 'Row B, seat 2'],
    ['B-0007', 'Row B, seat 3'], ['B-0008', 'Row B, seat 4'], ['C-0009', 'Standing'], ['C-0010', 'Standing'], ['C-0011', 'Standing'], ['VIP-0012', 'Balcony box 2, seat 14']]);

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks"): an opera or gala ticket on luxury looks ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color, mm = env.print.mm;
    if (v.accent) lk.accent = v.accent;
    var u = H / 55, uo = H / 100, bg = X.under(C, lk), dark = C.isDark(bg), lux = lk.group === 'luxury', small = lk.small || lk.body;
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc, foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var stubW = Math.max(mm(34), W * 0.25), sx = W - stubW, L = [], vals = {}, code = v.code || 'A-0001';
    var stubFill = !lux && ['corporate', 'swiss', 'tech', 'neon', 'retro', 'mono', 'varsity', 'geometric', 'kraft'].indexOf(lk.id) >= 0;
    var sbg = stubFill ? C.ensure(lk.id === 'kraft' ? lk.ink : lk.accent, '#FFFFFF', lk.id === 'mono' ? 12 : 4.8) : bg;
    var sInk = stubFill ? C.readable(sbg, ['#FFFFFF', lk.ink]) : ink, sAcc = stubFill ? sInk : accText;
    var inn = Math.min(X.INNER[lk.orn] || 6, 10) * uo, pad = Math.max(6 * u, inn + 3 * uo) + (['arch', 'leaves', 'botanical'].indexOf(lk.orn) >= 0 ? 5 * uo : 0);
    L.push(X.ornament(env, lk, { x: 0, y: 0, w: sx, h: H }, 0, uo, { P: P, acc: acc, ink: ink, bg: bg, compact: true }));
    if (stubFill) L.push(env.rect({ id: 'stub-bg', name: 'Stub', x: sx, y: 0, w: stubW, h: H, fill: sbg }));
    else if (lux) { var sA = X.art(env); sA.frame(sx + 2.4 * u, 2.4 * u, stubW - 4.8 * u, H - 4.8 * u, P, Math.max(1.2, 0.14 * u)); sA.frame(sx + 3.2 * u, 3.2 * u, stubW - 6.4 * u, H - 6.4 * u, P, Math.max(1, 0.06 * u)); if (lk.grain) sA.grain(sx, 0, stubW, H, lk.grain, dark); L.push(X.layer(env, sA, 'stub-frame', 'Stub border')); }
    /* The perforation: a dashed line with a notch at each end. */
    L.push(env.svg({ id: 'perforation', name: 'Perforation', x: sx - 2 * u, y: 0, w: 4 * u, h: H,
      markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 55" preserveAspectRatio="none"><path d="M2 3.2V51.8" stroke="' + C.mix(bg, ink, 0.5) + '" stroke-width="0.3" stroke-dasharray="1.1 1" fill="none"/><circle cx="2" cy="0" r="1.9" fill="#FFFFFF"/><circle cx="2" cy="55" r="1.9" fill="#FFFFFF"/></svg>' }));
    var when = [v.date ? env.date.format(v.date, lux ? 'dddd D MMMM YYYY' : 'ddd D MMMM YYYY') : '', v.time].filter(Boolean).join('  ·  ');
    var al = lux ? 'center' : 'left';
    function fact(label, value, key, x, y, w) {
      var a = env.text({ id: key + '-label', name: label + ' label', text: label, x: x, y: y, w: w, font: small, weight: 500, size: 1.6 * u, min: 1.4 * u, maxLines: 1, uppercase: true, tracking: 0.2, align: al, color: muted });
      var b = env.text({ id: key, name: label, text: value, x: x, y: y + a.h + 0.3 * u, w: w, font: key === 'no' ? 'JetBrains Mono' : lk.body, weight: 600, size: 2.8 * u, min: 1.8 * u, maxLines: 1, align: al, color: ink });
      return [a, b];
    }
    var main = { x: pad + (lk.orn === 'band-left' ? 3 * uo : 0), y: pad, w: sx - 2 * pad - (lk.orn === 'band-left' ? 3 * uo : 0), h: H - 2 * pad };
    L = L.concat(K.column(env, main, al, {
      top: [
        v.tagline ? { id: 'tagline', name: 'Line under the event', text: v.tagline, font: small, weight: 500, size: 2 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.26, color: accText, gap: 1.4 * u, input: 'tagline' } : null,
        { id: 'event', name: 'Event', text: v.event, font: lux ? (lk.name || lk.head) : lk.head, weight: lux ? (lk.nameW || 400) : (lk.headW || 400), italic: lux && !!lk.nameI, size: 8.6 * u * (lux ? Math.min(1.15, lk.nameK || 1) : 1), min: 3.8 * u, maxLines: 2, lineHeight: 1.04,
          uppercase: !lux && !!lk.caps, tracking: !lux && lk.caps ? 0.04 : -0.01, color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: 1.6 * u, input: 'event' },
        when ? { id: 'when', name: 'Date and time', text: when, font: lk.body, weight: 600, size: 2.7 * u, min: 1.9 * u, maxLines: 1, color: ink, gap: 0.6 * u } : null,
        v.venue ? { id: 'venue', name: 'Venue', text: v.venue, font: lk.body, weight: lk.bodyW || 400, italic: lux, size: 2.5 * u, min: 1.8 * u, maxLines: 1, color: muted, input: 'venue' } : null
      ],
      bottom: [{ h: 6.4 * u, make: function (x, y, w) {
        var out = [], cols = [v.seat ? ['Seat', v.seat, 'seat', 0.5] : null, v.price ? ['Price', v.price, 'price', 0.2] : null, ['Ticket', code, 'no', 0.3]].filter(Boolean), cx = x;
        var total = cols.reduce(function (a, c) { return a + c[3]; }, 0);
        cols.forEach(function (c) {
          var cw = w * c[3] / total, f = fact(c[0], c[1], c[2], cx, y, cw - 2 * u);
          if (c[2] === 'seat') K.field(f[1], 'seat', vals, { fallback: true, min: 1.6 * u });
          if (c[2] === 'no') K.field(f[1], 'no', vals, { min: 1.6 * u });
          out = out.concat(f); cx += cw;
        });
        return out;
      } }]
    }, vals, 2 * u));
    var sb = { x: sx + 4.5 * u, y: pad * 0.9, w: stubW - 4.5 * u - pad * 0.8, h: H - 1.8 * pad }, q = v.qr !== false ? Math.min(sb.w, sb.h - 14 * u, 25 * u) : 0;
    L = L.concat(K.column(env, sb, 'center', {
      top: [{ id: 'admit', name: 'Admit one', text: 'Admit one', font: lux ? small : lk.head, weight: lux ? 500 : (lk.headW || 400), size: (lux ? 2.3 : 3.2) * u, min: 1.8 * u, maxLines: 1, uppercase: true, tracking: lux ? 0.34 : 0.12, color: sAcc }],
      mid: q ? [{ h: q, make: function (x, y, w, h) { return K.qrTile(env, code, x + (w - h) / 2, y, h, { key: 'no', stroke: stubFill ? null : C.mix(bg, ink, 0.2) }); } }] : [],
      bottom: [{ id: 'stub-no', name: 'Ticket number', text: code, font: 'JetBrains Mono', weight: 600, size: 3 * u, min: 1.8 * u, maxLines: 1, color: sInk, field: 'no' },
        !q && v.seat ? { id: 'stub-seat', name: 'Seat', text: v.seat, font: lk.body, weight: 400, size: 2.3 * u, min: 1.7 * u, maxLines: 2, color: stubFill ? sInk : muted } : null]
    }, vals, 1.4 * u));
    var page = env.page(X.background(lk));
    page.layers = L.filter(Boolean);
    page.values = vals;
    var fill = lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg;
    return { name: 'Ticket — ' + v.event, pages: [page].concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: W, h: H }, gap: mm(4), title: 'Tickets', outline: C.mix(bg, ink, 0.25), sides: [{ layers: page.layers, bg: fill, values: vals }] })) };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). A ticket is two objects: the part you keep, with one
     big thing on it, and the stub the door reads in a second. The number is on both. ---------- */
  function sam(event, tagline, date, time, venue, seat, price, code) { return { event: event, tagline: tagline, date: date, time: time, venue: venue, seat: seat, price: price, code: code }; }
  var MODERN = [
    { id: 'billboard', name: 'Billboard', tags: ['bold', 'minimal'], hint: 'The event’s name as tall as the ticket allows.', f: 'League Gothic', pal: { bg: '#FF4F1F', ink: '#1A0B05', a: '#1A0B05' }, sample: sam('Night Market', 'Twenty stalls, one long table', '2027-06-12', 'From 6 pm', 'Canal Yard', 'Standing', '£5', 'NM-0214') },
    { id: 'disc', name: 'Disc', tags: ['dark', 'playful'], hint: 'A record that the tear line cuts in two.', f: 'Archivo', pal: { bg: '#FF8FB3', ink: '#1C0713', a: '#1C0713', c: '#FFE14D' }, sample: sam('Late Shift Live', 'Four bands, one room', '2027-03-19', 'Doors 8 pm', '40 Dock Street', 'Standing', '$18', 'LS-0077') },
    { id: 'daynumber', name: 'Big date', tags: ['minimal', 'bold'], hint: 'The day of the month fills one side like a calendar leaf.', f: 'Inter Tight', pal: { bg: '#F2F0EA', ink: '#10100E', a: '#1F3FD6' }, sample: sam('Open Studio Weekend', 'Thirty makers, one building', '2027-05-08', '10 am to 5 pm', 'Tannery Row', 'Any time', '€12', 'OS-1180') },
    { id: 'horizon', name: 'Horizon', tags: ['colourful', 'elegant'], hint: 'A low sun over a dark strip that carries the facts.', f: 'Instrument Serif', pal: { bg: '#FBD9C0', ink: '#3B1220', a: '#E4502A' }, sample: sam('Sunset Concert', 'Strings on the lawn', '2027-07-03', 'Gates 7 pm', 'Victoria Park, East Lawn', 'Picnic area B', '£24', 'SC-0415') },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'A wall of cut shapes at the start of the ticket.', f: 'Jost', pal: { bg: '#FFF6E6', ink: '#1F2A44', a: '#E5533D', c: '#F4B63F', d: '#2F7F79', e: '#F3D9C6' }, sample: sam('Family Fun Day', 'Rides, crafts and a very big cake', '2027-08-21', '11 am to 4 pm', 'Meadow Hall', 'Admits four', '£16', 'FD-0032') },
    { id: 'repeat', name: 'Repeat', tags: ['bold', 'dark'], hint: 'The event’s name printed over and over, once in the light.', f: 'Archivo', pal: { bg: '#10142B', ink: '#FFFFFF', a: '#C6F24E' }, sample: sam('Cup Final', 'Eastfield v Harbour Town', '2027-05-29', 'Kick-off 3 pm', 'Riverside Ground', 'Block C, row 4, seat 18', '£22', 'CF-5521') },
    { id: 'seatfirst', name: 'Seat first', tags: ['minimal', 'classic'], hint: 'The seat is the largest thing, so nobody hunts for it.', f: 'Bricolage Grotesque', pal: { bg: '#C9DCFF', ink: '#0E1B3D', a: '#0E1B3D' }, sample: sam('The Glass Orchard', 'A play in two acts', '2027-02-11', 'Curtain 7.30 pm', 'Lantern Theatre', 'Row C 14', '£31', 'GO-3014') },
    { id: 'haze', name: 'Haze', tags: ['colourful', 'elegant'], hint: 'Soft pools of colour from edge to edge.', f: 'Figtree', pal: { bg: '#FBE7D3', ink: '#1D1B26', a: '#FF7A45', c: '#7CC6C3', d: '#F9C74F' }, sample: sam('Slow Web Summit', 'Two days on a calmer internet', '2027-03-14', 'From 9 am', 'Osmia Hall', 'Full pass', '€140', 'SW-3021') },
    { id: 'slant', name: 'Slant', tags: ['bold', 'colourful'], hint: 'Two flat colours meet on a slope.', f: 'Archivo', pal: { bg: '#FFD60A', ink: '#14110A', a: '#E0261B' }, sample: sam('Comedy Cellar', 'Six acts and a surprise', '2027-01-22', 'Doors 7 pm', 'Under the Arches', 'Table 9', '$15', 'CC-0909') },
    { id: 'spine', name: 'Spine', tags: ['minimal', 'bold'], hint: 'The ticket number climbs the stub in tall letters.', f: 'League Gothic', pal: { bg: '#FFFFFF', ink: '#10231F', a: '#0A7A4B' }, sample: sam('Garden Tour', 'Four walled gardens', '2027-05-17', '11 am to 4 pm', 'Aldous House', 'Group 2', '£9', 'GT-061') },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Fine lines, with each fact in its own labelled cell.', f: 'Geist', pal: { bg: '#E7EBE6', ink: '#17211B', a: '#17211B' }, sample: sam('Timber in the City', 'An evening of short talks', '2027-10-15', '7 pm', 'Building Forum, Hall B', 'Row 6, seat 2', '€20', 'TC-0602') }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { disc: { featured: 1 }, billboard: { featured: 2 }, daynumber: { featured: 3 }, horizon: { featured: 4 }, tiles: { featured: 5 }, repeat: { featured: 6 },
    classic: { tags: ['classic'] }, bold: { tags: ['bold', 'colourful'] }, dark: { tags: ['dark', 'elegant'] }, minimal: { tags: ['minimal'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], id = def.id, W = env.W, H = env.H, C = env.color, mm = env.print.mm, p = Object.assign({}, def.pal), head = def.f, u = H / 55, sw = Math.max(mm(34), W * 0.25), sx = W - sw, m = 6 * u, B = H - m, R = sx - 6.5 * u, code = v.code || 'A-0001';
    if (v.accent) { if (id === 'billboard' || id === 'disc' || id === 'seatfirst') { p.bg = v.accent; p.ink = C.readable(v.accent, [p.ink, '#FFFFFF', '#111111']); p.a = p.ink; } else p.a = v.accent; }
    var hw = head === 'League Gothic' || head === 'Instrument Serif' ? 400 : 800, small = { 'League Gothic': 'Barlow', 'Instrument Serif': 'Jost' }[head] || head, vals = {}, P = new D.Side(env, K, vals), hasQr = v.qr !== false;
    var when = [v.date ? env.date.format(v.date, 'ddd D MMMM YYYY') : '', v.time].filter(Boolean).join(', ');
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function soft(ink, bg) { return C.readable(bg, [C.mix(ink, bg, 0.2), ink]); }
    function sm(lid, name, text, color, o) { return Object.assign({ id: lid, name: name, text: text, font: small, weight: 600, size: 3 * u, min: 1.6 * u, lines: 1, lh: 1.18, color: color, gap: 1.9 * u }, o); }
    function fill(o) {
      var spec = Object.assign({ id: 'event', name: 'Event', text: v.event, font: head, weight: hw, lh: 0.92, tr: hw === 400 ? 0 : -0.04, lines: 2, min: 3 * u, input: 'event' }, o), s = P.big(spec);
      if (o.cap) s = Math.min(s, o.cap * u);
      var z = P.size(Object.assign({}, spec, { size: s, min: s }));
      return P.t(Object.assign({}, spec, { size: s, min: s * 0.6 }, o.foot ? { top: null, base: o.top + o.h } : o.mid ? { top: o.top + (o.h - z.h) / 2, mid: null } : null));
    }
    function tagline(color, o) { return v.tagline ? P.t(sm('tagline', 'Line under the event', v.tagline, color, Object.assign({ input: 'tagline' }, o))) : { top: o.base != null ? o.base : o.top, base: o.top != null ? o.top : o.base }; }
    /* Seat, price and number, each under its label. Returns the top. */
    function cells(o) {
      var list = [v.seat && !o.noSeat ? ['Seat', v.seat, 'seat', 0.46] : null, v.price ? ['Price', v.price, 'price', 0.22] : null, ['Ticket', code, 'no', 0.32]].filter(Boolean), sum = list.reduce(function (a, c) { return a + c[3]; }, 0), x = o.x, lab = soft(o.color, o.bg);
      list.forEach(function (c) {
        var w = o.w * c[3] / sum - 2.4 * u;
        P.t(sm(c[2] === 'no' ? 'no' : c[2], c[0], c[1], o.color, { font: c[2] === 'no' ? 'JetBrains Mono' : small, size: 3 * u, min: 1.5 * u, x: x, w: w, base: o.base, field: c[2] === 'price' ? null : c[2] }));
        P.t(sm(c[2] + '-label', c[0] + ' label', c[0], lab, { weight: 500, size: 1.9 * u, min: 1.5 * u, x: x, w: w, base: o.base - 4 * u }));
        x += o.w * c[3] / sum;
      });
      return o.base - 5.6 * u;
    }
    /* When and where over the cells. */
    function facts(o) {
      var t = cells(o), st = P.stack([when ? sm('when', 'Date and time', when, o.color, { size: 3.2 * u, weight: 700 }) : null, v.venue ? sm('venue', 'Venue', v.venue, o.color, { size: 3 * u, weight: 500, input: 'venue' }) : null], { x: o.x, w: o.w, base: t - 3.6 * u });
      return st.top;
    }
    /* What the door keeps: admit one, the code, the number. */
    function stub(color, bg, o) {
      o = o || {};
      var x = sx + 5 * u, w = W - x - 5 * u, n = P.t(sm('stub-no', 'Ticket number', code, color, { font: 'JetBrains Mono', weight: 700, size: 3.4 * u, x: x, w: w, al: 'center', base: H - 5.4 * u, field: 'no' })), a = P.t(sm('admit', 'Admit one', 'Admit one', color, { font: head, weight: hw, size: (hw === 400 ? 5.4 : 3.8) * u, x: x, w: w, al: 'center', top: 5.4 * u }));
      if (hasQr) { var q = Math.min(w, n.top - a.base - 6.4 * u, 27 * u); P.qr(code, x + (w - q) / 2, (a.base + n.top - q) / 2, q, { bg: bg, fg: color, key: 'no', tile: o.tile }); }
      else if (v.seat) P.stack([sm('stub-seat', 'Seat', v.seat, color, { size: 4.4 * u, lines: 3 })], { x: x, w: w, al: 'center', mid: (a.base + n.top) / 2, h: n.top - a.base - 6 * u });
    }
    var DRAW = {
      billboard: function () {
        P.rect(sx, 0, sw, H, p.ink, { id: 'stub-bg', name: 'Stub' });
        var c = cells({ x: m, w: R - m, base: B, color: p.ink, bg: p.bg }), l = P.t(sm('when', 'Date and time', [when, v.venue].filter(Boolean).join(', '), p.ink, { size: 3.1 * u, x: m, w: R - m, base: c - 3.4 * u, lines: 1, min: 1.7 * u })); if (!when && !v.venue) l = { top: c - 3.4 * u };
        var t = tagline(p.ink, { x: m, w: R - m, top: m * 0.9, size: 3 * u });
        fill({ x: m, w: R - m, top: t.base + 3 * u, h: l.top - t.base - 6.4 * u, upper: true, lh: 0.87, mid: 1, color: p.ink }); stub(on(p.ink, [p.bg]), p.ink);
        return p.bg;
      },
      disc: function () {
        var r = 24.5 * u, cx = sx, cy = H / 2, i, out = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + p.a + '"/>', groove = C.mix(p.a, p.bg, 0.22);
        for (i = 0; i < 8; i++) out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * (0.94 - i * 0.063)).toFixed(1) + '" fill="none" stroke="' + groove + '" stroke-width="' + 0.16 * u + '"/>';
        out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r * 0.36 + '" fill="' + p.c + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r * 0.05 + '" fill="' + p.a + '"/>';
        var w = sx - r - m - 4 * u, t = facts({ x: m, w: w, base: B, color: p.ink, bg: p.bg }), g = tagline(p.ink, { x: m, w: w, base: t - 3.6 * u, size: 3 * u });
        P.draw('disc', 'Record', cx - r, cy - r, 2 * r, 2 * r, out);
        fill({ x: m, w: w, top: m, h: g.top - m - 3.6 * u, weight: 900, tr: -0.045, color: p.ink, lines: 3 });
        /* The stub: the code stands on the record's own label colour, clear of the disc. */

        var x = sx + 4 * u, sw2 = W - x - 4 * u;
        if (hasQr) { var q2 = Math.min(19 * u, W - sx - 11 * u); P.rect(W - 4 * u - q2, (H - q2) / 2, q2, q2, '#FFFFFF', { id: 'qr-tile', name: 'Code tile' }); P.qr(code, W - 4 * u - q2, (H - q2) / 2, q2, { bg: '#FFFFFF', fg: '#111111', key: 'no', tile: 1 }); }
        P.t(sm('admit', 'Admit one', 'Admit one', p.ink, { weight: 900, size: 2.9 * u, x: x + 8.5 * u, w: sw2 - 8.5 * u, al: 'right', top: 4.6 * u })); P.t(sm('stub-no', 'Ticket number', code, p.ink, { font: 'JetBrains Mono', weight: 700, size: 2.9 * u, x: x + 8.5 * u, w: sw2 - 8.5 * u, al: 'right', base: H - 4.6 * u, field: 'no' }));
        return p.bg;
      },
      daynumber: function () {
        var ac = C.ensure(p.a, p.bg, 4.6), bw = Math.min(46 * u, sx * 0.42), oa = on(p.a, ['#FFFFFF']);
        P.rect(0, 0, bw, H, p.a, { id: 'date-block', name: 'Date block' });
        if (v.date) {
          var mo = P.t(sm('month', 'Month', env.date.format(v.date, 'MMMM'), oa, { size: 4.6 * u, weight: 700, x: 5 * u, w: bw - 10 * u, top: 5.4 * u }));
          fill({ id: 'day', name: 'Day', text: env.date.format(v.date, 'D'), input: 'date', x: 4.4 * u, w: bw - 8.8 * u, top: mo.base + 4 * u, h: H - mo.base - 9.4 * u, lines: 1, weight: 900, tr: -0.07, foot: 1, color: oa });
        } else fill({ id: 'admit-big', name: 'Admit one', text: 'Admit one', input: null, x: 5 * u, w: bw - 10 * u, top: 6 * u, h: H - 12 * u, color: oa });
        var x = bw + 6 * u, w = R - x, t = facts({ x: x, w: w, base: B, color: p.ink, bg: p.bg }), g = tagline(p.ink, { x: x, w: w, base: t - 3.4 * u, size: 2.8 * u, weight: 500 });
        fill({ x: x, w: w, top: m * 0.95, h: g.top - m - 3.2 * u, lines: 3, color: ac }); stub(p.ink, p.bg);
        return p.bg;
      },
      horizon: function () {
        var y1 = 35 * u, r = 25 * u, cx = sx - 27 * u, ig = on(p.ink, [p.bg]);
        P.draw('sun', 'Sun', cx - r, y1 - r, 2 * r, r, '<path d="M' + (cx - r) + ' ' + y1 + 'A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + y1 + 'z" fill="' + p.a + '"/>');
        P.rect(0, y1, W, H - y1, p.ink, { id: 'ground', name: 'Ground' });
        var w = cx - r - m - 3 * u, c = cells({ x: m, w: R - m, base: B + 0.6 * u, color: ig, bg: p.ink });
        P.t(sm('when', 'Date and time', [when, v.venue].filter(Boolean).join(', '), ig, { size: 3 * u, x: m, w: R - m, base: c - 2.6 * u, min: 1.6 * u, input: 'venue' }));
        var g = tagline(p.ink, { x: m, w: w, base: y1 - 4 * u, size: 2.9 * u, lines: 2 }); fill({ x: m, w: w, top: m, h: g.top - m - 3.6 * u, lines: 3, lh: 0.88, tr: -0.015, color: p.ink });
        /* The stub is half sky, half ground as well: the code sits on the line. */
        var x = sx + 5 * u, sw2 = W - x - 5 * u, q = Math.min(25 * u, sw2);
        P.t(sm('admit', 'Admit one', 'Admit one', p.ink, { font: head, weight: 400, size: 5.4 * u, x: x, w: sw2, al: 'center', top: 5.4 * u }));
        if (hasQr) P.qr(code, x + (sw2 - q) / 2, 14 * u, q, { bg: '#FFFFFF', fg: '#111111', key: 'no', tile: 1 }); else if (v.seat) P.stack([sm('stub-seat', 'Seat', v.seat, p.ink, { size: 4 * u, lines: 3 })], { x: x, w: sw2, al: 'center', top: 15 * u, h: 16 * u });
        P.t(sm('stub-no', 'Ticket number', code, ig, { font: 'JetBrains Mono', weight: 700, size: 3.4 * u, x: x, w: sw2, al: 'center', base: H - 5.4 * u, field: 'no' }));
        return p.bg;
      },
      tiles: function () {
        var s = H / 4, x = 2 * s + 6 * u, w = R - x, ac = C.ensure(p.a, p.bg, 4.6); P.tiles(0, 0, 2, 4, s, v.event, [p.a, p.ink, p.c, p.d, p.e]);
        var t = facts({ x: x, w: w, base: B, color: p.ink, bg: p.bg }), g = tagline(p.ink, { x: x, w: w, base: t - 3.4 * u, size: 2.8 * u }); fill({ x: x, w: w, top: m * 0.95, h: g.top - m - 3.2 * u, lines: 2, color: ac }); stub(p.ink, p.bg);
        return p.bg;
      },
      repeat: function () {
        var txt = String(v.event).toUpperCase(), w = R - m + 2 * u, top = 0, area = 35 * u, ac = C.ensure(p.a, p.bg, 4.6), dim = C.mix(p.bg, p.a, 0.17), g = D.ink(txt, head, 900), mk = D.marked(txt), s = w / (mk ? g.adv * 1.04 : g.adv - 0.04 * txt.length), k = mk ? g.up + g.dn : D.metrics({ font: head, weight: 900 }).cap, cap, n, i;
        /* Marks above and below the letters: the lines are spaced by the ink, not by the capitals. */
        s = Math.min(s, area / 3.75 / k); cap = s * k; n = Math.max(3, Math.floor(area / (cap * 1.22))); var pit = area / n, lit = Math.floor(n / 2), one = g.adv * s * 0.96, reps = one < w * 0.6 ? Math.ceil(w / one) : 1, line = txt; for (i = 1; i < reps; i++) line += '  ' + txt;
        for (i = 0; i < n; i++) { var b = top + i * pit + (pit + cap) / 2 - (mk ? g.dn * s : 0); if (i !== lit || reps > 1) P.t({ id: 'echo', name: 'Repeated name', text: reps > 1 && i !== lit ? line : txt, font: head, weight: 900, size: s, min: s, tr: -0.04, lines: 1, x: m, w: Math.max(w, one * reps * 1.3), base: b, color: i === lit ? p.bg : dim, ghost: 1 }); if (i === lit) P.t({ id: 'event', name: 'Event', text: txt, font: head, weight: 900, size: s, min: s * 0.96, tr: -0.04, lines: 1, x: m, w: w + 3 * u, base: b, color: ac, input: 'event' }); }
        P.rect(0, area, sx, H - area, p.a, { id: 'foot', name: 'Fact strip' }); P.rect(sx, 0, sw, H, p.bg, { id: 'stub-bg', name: 'Stub' });
        var ia = on(p.a, [p.bg]), c = cells({ x: m, w: R - m, base: H - 4.6 * u, color: ia, bg: p.a }); P.t(sm('when', 'Date and time', [v.tagline, when, v.venue].filter(Boolean).join(', '), ia, { size: 2.9 * u, x: m, w: R - m, base: c - 2.4 * u, min: 1.35 * u, input: 'tagline' }));
        stub(on(p.bg, ['#FFFFFF']), p.bg);
        return p.bg;
      },
      seatfirst: function () {
        var big = v.seat || code, key = v.seat ? 'seat' : 'no', w = R - m, c = P.t(sm('no', 'Ticket number', code, p.ink, { font: 'JetBrains Mono', size: 3 * u, x: m + w * 0.66, w: w * 0.34, al: 'right', base: B, field: 'no' })), st = P.stack([when ? sm('when', 'Date and time', when, p.ink, { size: 3.2 * u, weight: 700 }) : null, v.venue ? sm('venue', 'Venue', v.venue, p.ink, { size: 3 * u, weight: 500, input: 'venue' }) : null], { x: m, w: w * 0.62, base: B });
        if (v.price) P.t(sm('price', 'Price', v.price, p.ink, { size: 3.2 * u, weight: 700, x: m + w * 0.66, w: w * 0.34, al: 'right', base: c.top - 1.9 * u }));
        var e = P.stack([sm('event', 'Event', v.event, p.ink, { size: 5.6 * u, min: 2.6 * u, weight: 800, tr: -0.03, input: 'event', gap: 2 * u }), v.tagline ? sm('tagline', 'Line under the event', v.tagline, p.ink, { size: 2.8 * u, weight: 500, input: 'tagline' }) : null], { x: m, w: w, top: m * 0.95 });
        P.rule(m, e.base + 3.4 * u, w, p.ink, 0.3 * u);
        fill({ id: 'seat', name: v.seat ? 'Seat' : 'Ticket number', text: big, input: key === 'seat' ? 'seat' : 'code', field: key, x: m, w: w, top: e.base + 6.6 * u, h: Math.min(st.top, B - 7 * u) - e.base - 10.4 * u, lines: 2, mid: 1, tr: -0.055, color: p.ink });
        P.rect(sx, 0, sw, H, p.ink, { id: 'stub-bg', name: 'Stub' }); stub(on(p.ink, [p.bg]), p.ink);
        return p.bg;
      },
      haze: function () {
        P.mesh(0, 0, W, H, p.bg, [[p.d, 0.02, 0.1, 0.3], [p.a, 0.42, -0.1, 0.28], [p.c, 0.72, 1.05, 0.3], [C.mix(p.a, '#FFFFFF', 0.35), 0.98, 0, 0.24]]);
        var t = facts({ x: m, w: R - m, base: B, color: p.ink, bg: C.mix(p.bg, '#FFFFFF', 0.3) }), g = tagline(p.ink, { x: m, w: R - m, top: m, size: 3 * u, weight: 500 }); fill({ x: m, w: R - m, top: g.base + 3.4 * u, h: t - g.base - 7.6 * u, mid: 1, weight: 500, tr: -0.055, color: p.ink }); stub(p.ink, C.mix(p.bg, '#FFFFFF', 0.4), { tile: 1 });
        return p.bg;
      },
      slant: function () {
        var x1 = sx * 0.72, x2 = sx * 0.54, oa = on(p.a, ['#FFFFFF']); P.draw('slope', 'Slope', 0, 0, x1, H, '<path d="M0 0H' + x1 + 'L' + x2 + ' ' + H + 'H0z" fill="' + p.a + '"/>'); P.rect(sx, 0, sw, H, p.ink, { id: 'stub-bg', name: 'Stub' });
        var w = x2 - m + 2 * u, g = tagline(oa, { x: m, w: x2 - m - 4 * u, base: B, size: 2.9 * u, lines: 2 }); fill({ x: m, w: w, top: m, h: g.top - m - 4 * u, lines: 3, weight: 900, upper: true, lh: 0.9, tr: -0.045, color: oa });
        var x = x1 + 2 * u, ww = R + 2 * u - x; P.stack([when ? sm('when', 'Date and time', when, p.ink, { size: 3.4 * u, weight: 800, lines: 3 }) : null, v.venue ? sm('venue', 'Venue', v.venue, p.ink, { size: 2.9 * u, lines: 2, input: 'venue' }) : null], { x: x, w: ww, al: 'right', top: m, h: 22 * u });
        P.stack([v.seat ? sm('seat', 'Seat', v.seat, p.ink, { size: 3.6 * u, weight: 800, lines: 2, field: 'seat', gap: 2 * u }) : null, sm('no', 'Ticket number', code, p.ink, { font: 'JetBrains Mono', size: 2.8 * u, field: 'no', gap: 2 * u }), v.price ? sm('price', 'Price', v.price, p.ink, { size: 3.4 * u, weight: 800 }) : null], { x: x2 + 9 * u, w: R + 2 * u - x2 - 9 * u, al: 'right', base: B, h: 16 * u });
        stub(on(p.ink, [p.bg]), p.ink);
        return p.bg;
      },
      spine: function () {
        var ac = C.ensure(p.a, p.bg, 4.6), oa = on(p.a, ['#FFFFFF']), q = hasQr ? 14.5 * u : 0, bx = sx + 4.5 * u, bw = sw - 8.5 * u - (q ? q + 2.4 * u : 0), sp = { id: 'stub-no', name: 'Ticket number', text: code, font: head, weight: 400, lines: 1, color: oa, w: H - 9 * u, h: bw }, s = P.big(sp), z = P.size(Object.assign({}, sp, { size: s, min: s }));
        P.rect(sx, 0, sw, H, p.a, { id: 'stub-bg', name: 'Stub' }); P.turn(Object.assign({}, sp, { size: s, min: s * 0.4, field: 'no' }), { x: bx + (bw - z.h) / 2, y: 4.5 * u, w: z.h, h: H - 9 * u });
        if (q) { P.qr(code, W - 4 * u - q, H - 5 * u - q, q, { bg: p.a, fg: oa, key: 'no', tile: 1 }); P.t(sm('admit', 'Admit one', 'Admit one', oa, { font: head, weight: 400, size: 6.6 * u, lines: 2, lh: 0.94, x: W - 4 * u - q, w: q, al: 'left', top: 5 * u })); }
        var t = facts({ x: m, w: R - m, base: B, color: p.ink, bg: p.bg }), g = tagline(p.ink, { x: m, w: R - m, base: t - 3.6 * u, size: 3 * u }); fill({ x: m, w: R - m, top: m, h: g.top - m - 3.4 * u, upper: true, lh: 0.88, color: ac });
        return p.bg;
      },
      ledger: function () {
        var t = Math.max(2, 0.17 * u), lab = C.ensure('#5E6862', p.bg, 4.6), y1 = 27 * u, y2 = 41 * u, x1 = sx * 0.52, x2 = sx * 0.4, x3 = sx * 0.66, ac = C.ensure(p.a, p.bg, 4.6);
        function cell(label, text, lid, x, y, w, o) { if (!text) return; P.t({ id: lid + '-label', name: label + ' label', text: label, font: 'Geist Mono', weight: 400, size: 1.8 * u, min: 1.5 * u, lines: 1, x: x, w: w, top: y + 2.8 * u, color: lab }); P.stack([sm(lid, label, text, p.ink, Object.assign({ weight: 500, size: 3.1 * u, lines: 2, lh: 1.12 }, o))], { x: x, w: w, top: y + 6.6 * u, h: 6 * u }); }
        var g = tagline(p.ink, { x: m, w: R - m, base: y1 - 4 * u, size: 2.8 * u, weight: 400 }); fill({ x: m, w: R - m, top: m * 0.9, h: g.top - m * 0.9 - 3.4 * u, weight: 500, tr: -0.05, color: ac });
        P.rule(0, y1, sx, p.ink, t); P.rule(0, y2, sx, p.ink, t); P.vrule(x1, y1, y2 - y1, p.ink, t); P.vrule(x2, y2, H - y2, p.ink, t); P.vrule(x3, y2, H - y2, p.ink, t);
        cell('When', when, 'when', m, y1, x1 - m - 3 * u); cell('Where', v.venue, 'venue', x1 + 3.4 * u, y1, sx - x1 - 8 * u, { input: 'venue' });
        cell('Seat', v.seat, 'seat', m, y2, x2 - m - 3 * u, { field: 'seat' }); cell('Price', v.price, 'price', x2 + 3.4 * u, y2, x3 - x2 - 6 * u); cell('Ticket', code, 'no', x3 + 3.4 * u, y2, sx - x3 - 7 * u, { font: 'Geist Mono', field: 'no', lines: 1 });
        stub(p.ink, p.bg);
        return p.bg;
      }
    };
    var bg = DRAW[id](), page = env.page(bg), dark = { billboard: 1, seatfirst: 1, slant: 1 }[id];
    /* The perforation: a dashed line with a notch at each end, over everything. */
    P.push(env.svg({ id: 'perforation', name: 'Perforation', x: sx - 2 * u, y: 0, w: 4 * u, h: H, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 55" preserveAspectRatio="none"><path d="M2 3.2V51.8" stroke="' + (id === 'disc' ? '#FFFFFF' : dark ? C.mix(bg, p.ink, 0.35) : C.mix(bg, C.readable(bg, ['#111111', '#FFFFFF']), 0.55)) + '" stroke-width="0.34" stroke-dasharray="1.1 1" fill="none"/><circle cx="2" cy="0" r="1.9" fill="#FFFFFF"/><circle cx="2" cy="55" r="1.9" fill="#FFFFFF"/></svg>' }));
    page.layers = P.L; page.values = vals;
    return { name: 'Ticket — ' + v.event, pages: [page].concat(D.sheets(env, K, { paper: v.paper, W: W, H: H, trim: { w: W, h: H }, gap: mm(4), title: 'Tickets', piece: 'Ticket', outline: C.mix(bg, C.readable(bg, ['#111111', '#FFFFFF']), 0.25), sides: [{ layers: P.L, bg: bg, vals: vals }] })) };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'ticket',
      name: 'Event ticket',
      category: 'Events',
      summary: 'A ticket with a tear-off stub, a number and a QR code, ready for a numbered run.',
      keywords: ['ticket', 'event ticket', 'raffle ticket', 'admission', 'concert', 'school play', 'numbered tickets', 'stub', 'entry pass', 'print'],
      sizes: [K.size('ticket-140', '140×55', 140, 55), K.size('ticket-us', '5.5×2 in', 139.7, 50.8), K.size('ticket-180', '180×70', 180, 70)],
      maxPages: 2,
      inputs: [
        { key: 'event', label: 'Event', type: 'text', required: true, max: 48, placeholder: 'Winter Concert' },
        { key: 'tagline', label: 'Line under it', type: 'text', max: 60, placeholder: 'Riverside School Orchestra' },
        { key: 'date', label: 'Date', type: 'date' },
        { key: 'time', label: 'Time', type: 'text', max: 24, placeholder: 'Doors 6.30 pm' },
        { key: 'venue', label: 'Venue', type: 'text', max: 60, placeholder: 'Main Hall, Riverside School' },
        { key: 'seat', label: 'Seat or zone', type: 'text', max: 26, placeholder: 'Row A, seat 1' },
        { key: 'price', label: 'Price', type: 'text', max: 14, placeholder: '£8' },
        { key: 'code', label: 'Ticket number', type: 'text', max: 14, placeholder: 'A-0001', default: 'A-0001' },
        { key: 'qr', label: 'Number as a QR code', type: 'toggle', default: true },
        { key: 'paper', label: 'Print sheet', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }] },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'classic', name: 'Classic', hint: 'Cream with a red border and a serif title.' }, { id: 'bold', name: 'Bold', hint: 'Yellow with a black stub and condensed capitals.' },
        { id: 'dark', name: 'Dark', hint: 'Night-black with gold condensed capitals.' }, { id: 'minimal', name: 'Minimal', hint: 'White with a blue edge.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { event: 'Winter Concert', tagline: 'Riverside School Orchestra', date: '2026-12-11', time: 'Doors 6.30 pm', venue: 'Main Hall, Riverside School', seat: 'Row A, seat 1', price: '£8', code: 'A-0001', qr: true, paper: 'none' }, styles: MODERN.reduce(function (o, m) { o[m.id] = m.sample; return o; }, {}) },
      ui: K.many('ticket', LIST, { seat: 1 }, 0, { input: 'code', key: 'no', start: 'A-0001', noun: 'ticket', nouns: 'tickets', always: true }),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, mm = env.print.mm, style = env.style;
        var T = Object.assign({}, S[style] || S.classic);
        if (v.accent) { if (style === 'bold') T.bg = v.accent; else T.accent = v.accent; }
        var u = H / 55, bg = T.bg, ink = C.readable(bg, [T.ink, '#FFFFFF']), muted = C.readable(bg, [T.muted, ink]), acc = C.ensure(T.accent, bg, 4.5);
        var hk = T.headK || 1, pad = 6 * u, stubW = Math.max(mm(34), W * 0.25), sx = W - stubW, L = [], vals = {};
        var code = v.code || 'A-0001';

        if (T.frame) L.push(env.rect({ id: 'frame', name: 'Border', x: 2.6 * u, y: 2.6 * u, w: W - 5.2 * u, h: H - 5.2 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.3 * u), color: acc } }));
        if (style === 'bold') L.push(env.rect({ id: 'stub-bg', name: 'Stub', x: sx, y: 0, w: stubW, h: H, fill: ink }));
        if (style === 'minimal') L.push(env.rect({ id: 'bar', name: 'Accent bar', x: 0, y: 0, w: 2.2 * u, h: H, fill: acc }));
        /* The perforation: a dashed line with a notch at each end. */
        L.push(env.svg({ id: 'perforation', name: 'Perforation', x: sx - 2 * u, y: 0, w: 4 * u, h: H,
          markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 55" preserveAspectRatio="none"><path d="M2 3.2V51.8" stroke="' + (style === 'bold' ? C.mix(bg, ink, 0.6) : C.mix(bg, ink, 0.55)) + '" stroke-width="0.3" stroke-dasharray="1.1 1" fill="none"/><circle cx="2" cy="0" r="1.9" fill="#FFFFFF"/><circle cx="2" cy="55" r="1.9" fill="#FFFFFF"/></svg>' }));

        var when = [v.date ? env.date.format(v.date, 'ddd D MMMM YYYY') : '', v.time].filter(Boolean).join('  ·  ');
        function fact(label, value, key, x, y, w) {
          var a = env.text({ id: key + '-label', name: label + ' label', text: label, x: x, y: y, w: w, font: T.body, weight: 700, size: 1.75 * u, min: 1.5 * u, maxLines: 1, uppercase: true, tracking: 0.16, color: muted });
          var b = env.text({ id: key, name: label, text: value, x: x, y: y + a.h + 0.3 * u, w: w, font: key === 'no' ? 'JetBrains Mono' : T.body, weight: 700, size: 3 * u, min: 1.9 * u, maxLines: 1, color: ink });
          return [a, b];
        }
        var main = { x: pad + (style === 'minimal' ? 2 * u : 0), y: pad, w: sx - 2 * pad - (style === 'minimal' ? 2 * u : 0), h: H - 2 * pad };
        L = L.concat(K.column(env, main, 'left', {
          top: [
            v.tagline ? { id: 'tagline', name: 'Line under the event', text: v.tagline, font: T.body, weight: 700, size: 2.2 * u, min: 1.7 * u, maxLines: 1, uppercase: true, tracking: 0.16, color: acc, gap: 1.4 * u, input: 'tagline' } : null,
            { id: 'event', name: 'Event', text: v.event, font: T.head, weight: T.headW, size: 9.2 * u * hk, min: 4 * u, maxLines: 2, lineHeight: 1.02, uppercase: !!T.caps, tracking: T.caps ? 0.02 : -0.01, color: ink, gap: 1.6 * u, input: 'event' },
            when ? { id: 'when', name: 'Date and time', text: when, font: T.body, weight: 700, size: 2.9 * u, min: 2 * u, maxLines: 1, color: ink, gap: 0.6 * u } : null,
            v.venue ? { id: 'venue', name: 'Venue', text: v.venue, font: T.body, weight: 400, size: 2.7 * u, min: 1.9 * u, maxLines: 1, color: muted, input: 'venue' } : null
          ],
          bottom: [{ h: 6.6 * u, make: function (x, y, w) {
            var out = [], cols = [v.seat ? ['Seat', v.seat, 'seat', 0.5] : null, v.price ? ['Price', v.price, 'price', 0.2] : null, ['Ticket', code, 'no', 0.3]].filter(Boolean), cx = x;
            var total = cols.reduce(function (a, c) { return a + c[3]; }, 0);
            cols.forEach(function (c) {
              var cw = w * c[3] / total, f = fact(c[0], c[1], c[2], cx, y, cw - 2 * u);
              if (c[2] === 'seat') K.field(f[1], 'seat', vals, { fallback: true, min: 1.6 * u });
              if (c[2] === 'no') K.field(f[1], 'no', vals, { min: 1.6 * u });
              out = out.concat(f); cx += cw;
            });
            return out;
          } }]
        }, vals, 2 * u));

        /* The stub the door keeps: admit one, the number again, and the code. */
        var sInk = style === 'bold' ? C.readable(ink, [bg, '#FFFFFF']) : ink, sMuted = style === 'bold' ? sInk : muted;
        var sb = { x: sx + 4.5 * u, y: pad, w: stubW - 4.5 * u - pad * 0.9, h: H - 2 * pad }, q = v.qr !== false ? Math.min(sb.w, sb.h - 14 * u, 26 * u) : 0;
        L = L.concat(K.column(env, sb, 'center', {
          top: [{ id: 'admit', name: 'Admit one', text: 'Admit one', font: T.head, weight: T.headW, size: 3.6 * u * hk, min: 2.2 * u, maxLines: 1, uppercase: true, tracking: 0.12, color: style === 'bold' ? sInk : acc }],
          mid: q ? [{ h: q, make: function (x, y, w, h) { return K.qrTile(env, code, x + (w - h) / 2, y, h, { key: 'no', stroke: style === 'bold' ? null : C.mix(bg, ink, 0.2) }); } }] : [],
          bottom: [{ id: 'stub-no', name: 'Ticket number', text: code, font: 'JetBrains Mono', weight: 700, size: 3.2 * u, min: 1.8 * u, maxLines: 1, color: sInk, field: 'no' },
            !q && v.seat ? { id: 'stub-seat', name: 'Seat', text: v.seat, font: T.body, weight: 400, size: 2.4 * u, min: 1.7 * u, maxLines: 2, color: sMuted } : null]
        }, vals, 1.6 * u));

        var page = env.page(bg);
        page.layers = L;
        page.values = vals;
        return { name: 'Ticket — ' + v.event, pages: [page].concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: W, h: H }, gap: mm(4), title: 'Tickets', outline: C.mix(bg, ink, 0.25), sides: [{ layers: L, bg: bg, values: vals }] })) };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
