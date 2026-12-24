/* Quick maker: loyalty stamp cards. Business-card size with bleed, a front with the business name and a back with
   5, 8 or 10 stamp slots and the reward. The holder's name and the card number are fields for Create many. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    cafe: { bg: '#F5EDE0', ink: '#3A2618', muted: '#6B5140', accent: '#B4532A', head: 'DM Serif Display', headW: 400, body: 'DM Sans', back: 'bg' },
    fresh: { bg: '#FFFFFF', ink: '#14301F', muted: '#4B6253', accent: '#177A4C', head: 'Plus Jakarta Sans', headW: 800, body: 'Plus Jakarta Sans', back: 'accent' },
    bold: { bg: '#16131C', ink: '#FFFFFF', muted: '#CFCBD8', accent: '#FFD23F', head: 'Archivo Black', headW: 400, caps: 1, headK: 0.86, body: 'Archivo', back: 'bg' },
    soft: { bg: '#FBEFF2', ink: '#3B2A38', muted: '#6C5767', accent: '#B8477A', head: 'Fraunces', headW: 700, body: 'Nunito', back: 'bg' }
  };
  var ICONS = [{ id: 'number', name: 'Numbers' }, { id: 'coffee', name: 'Cup' }, { id: 'star', name: 'Star' }, { id: 'heart', name: 'Heart' }, { id: 'scissors', name: 'Scissors' }, { id: 'paw-print', name: 'Paw' }, { id: 'pizza', name: 'Pizza' }];
  var LIST = [['name', 'no'], ['Amara Okafor', '0001'], ['Daniel Kim', '0002'], ['Fatima Al-Sayed', '0003'], ['George Papadopoulos', '0004'], ['Hye-jin Park', '0005'], ['Ibrahim Diallo', '0006'],
    ['Julia Nowak', '0007'], ['Kofi Boateng', '0008'], ['Lucía Hernández', '0009'], ['Mohammed Rahman', '0010'], ['Nadia Petrenko', '0011'], ['Oluwaseun Adeyemi-Williams', '0012']];

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks"): a house mark on the front, the stamps on the back ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color, mm = env.print.mm;
    if (v.accent) lk.accent = v.accent;
    var b = mm(env.size.id === 'card-us' ? 3.175 : 3), tw = W - 2 * b, th = H - 2 * b, T = { x: b, y: b, w: tw, h: th }, u = Math.min(tw, th) / 100;
    var bg = X.under(C, lk), dark = C.isDark(bg), lux = lk.group === 'luxury', small = lk.small || lk.body;
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc, foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var safe = Math.max(mm(5), ((X.INNER[lk.orn] || 0) + 3) * u), inner = { x: b + safe, y: b + safe, w: tw - 2 * safe, h: th - 2 * safe };
    var n = Math.max(5, Math.min(10, parseInt(v.stamps, 10) || 10)), reward = v.reward || 'Collect ' + n + ' stamps for a reward';
    var col = { P: P, acc: acc, ink: ink, bg: bg, compact: true }, left = !!lk.left;

    function front() {
      var vals = {}, L = [X.ornament(env, lk, T, b, u, col)], al = left ? 'left' : 'center';
      var mid = [];
      if (v.logo) mid.push({ h: mm(11), fixed: true, gap: mm(2), make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } });
      else if (lux) mid.push({ h: mm(11), fixed: true, gap: mm(1.6), make: function (x, y, w, h) {
        var r = h / 2, cx = left ? x + r : x + w / 2, cy = y + r, A = X.art(env), crest = lk.orn === 'crest';
        if (crest) A.shield(cx, cy, h * 0.8, h, P, Math.max(1.2, mm(0.12)), lk.ink); else if (lk.orn === 'laurel') A.laurel(cx, cy, r, P, { leaves: 10, span: 2.2, leaf: r * 0.18 }); else A.ring(cx, cy, r, P, Math.max(1.2, mm(0.1)), true);
        return [X.layer(env, A, 'mark-ornament', 'Monogram ring'), env.text({ id: 'monogram', name: 'Monogram', text: K.initials(v.business, 2) || 'A', x: cx - r * 0.8, y: cy - r * 0.62, w: r * 1.6, h: r * 1.24, font: crest ? 'Cinzel' : lk.head, weight: lk.headW || 400, size: r * 0.7, min: r * 0.3, maxLines: 1, align: 'center', valign: 'middle',
          color: crest ? C.ensure(lk.accent, lk.ink, 4.6) : accText, fill: crest ? X.foilFill(C, lk.foil, lk.ink, 14) : foil })];
      } });
      mid.push({ id: 'business', name: 'Business', text: v.business, font: lk.head, weight: lk.headW || 400, size: mm(lux ? 4.4 : 5.6), min: mm(2.8), maxLines: 2, lineHeight: 1.08, uppercase: !!lk.caps || lux, tracking: lk.caps || lux ? Math.max(0.14, lk.track || 0) : -0.01,
        color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: mm(1.2), input: 'business' });
      if (v.tagline) mid.push({ id: 'tagline', name: 'Line under the name', text: v.tagline, font: lk.body, weight: lk.bodyW || 400, italic: lux, size: mm(2.4), min: mm(1.8), maxLines: 2, color: muted, gap: mm(2.2), input: 'tagline' });
      mid.push({ id: 'kind', name: 'Card type', text: lux ? 'Privilege card' : 'Loyalty card', font: small, weight: 500, size: mm(1.9), min: mm(1.6), maxLines: 1, uppercase: true, tracking: 0.32, color: accText });
      L = L.concat(K.column(env, inner, al, { mid: mid, bottom: v.contact ? [{ id: 'contact', name: 'Address or website', text: v.contact, font: small, weight: 400, size: mm(1.95), min: mm(1.6), maxLines: 1, uppercase: lux, tracking: lux ? 0.1 : 0, color: muted }] : null }, vals, mm(1.6)));
      return { layers: L.filter(Boolean), bg: X.background(lk), values: vals };
    }
    function back() {
      var vals = {}, L = [X.ornament(env, lk, T, b, u, col)];
      var head = env.text({ id: 'reward', name: 'Reward', text: reward, x: inner.x, y: inner.y, w: inner.w, font: lk.name || lk.head, weight: lk.nameW || 400, italic: !!lk.nameI, size: mm(3.4 * Math.min(1.2, lk.nameK || 1)), min: mm(2.2), maxLines: 2, lineHeight: 1.1, align: 'center',
        color: foil && dark ? accText : ink, fill: foil && dark ? foil : null });
      L.push(head);
      var cols = n === 8 ? 4 : 5, rows = Math.ceil(n / cols), gap = mm(2), footH = mm(5.8);
      var gy = head.y + head.h + mm(2.2), gh = inner.y + inner.h - footH - mm(1.8) - gy;
      var d = Math.min((inner.w - gap * (cols - 1)) / cols, (gh - gap * (rows - 1)) / rows), gw = d * cols + gap * (cols - 1), gx = inner.x + (inner.w - gw) / 2, oy = gy + (gh - (d * rows + gap * (rows - 1))) / 2;
      var A = X.art(env), sw = Math.max(1.6, mm(0.16));
      for (var i = 0; i < n; i++) {
        var x = gx + (i % cols) * (d + gap), y = oy + Math.floor(i / cols) * (d + gap), last = i === n - 1, cx = x + d / 2, cy = y + d / 2;
        if (last) A.circle(cx, cy, d / 2, P);
        else if (lux) { A.circle(cx, cy, d / 2, P, sw); A.circle(cx, cy, d / 2 - mm(0.6), P, sw * 0.45); }
        else A.circle(cx, cy, d / 2, acc, sw, { dash: (mm(0.8)) + ' ' + (mm(0.6)) });
        var on = last ? C.readable(lk.foil ? C.mix(X.foilTone(lk.foil), '#FFFFFF', 0.1) : acc, [bg, '#111111', '#FFFFFF']) : C.ensure(C.mix(bg, ink, 0.6), bg, 4.5);
        if (last) L.push(env.icon('lucide:gift', { id: 'slot-icon-' + (i + 1), name: 'Reward', x: x + d * 0.27, y: y + d * 0.27, w: d * 0.46, h: d * 0.46, color: on, strokeWidth: 2 }));
        else if (v.icon && v.icon !== 'number') L.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: x + d * 0.3, y: y + d * 0.3, w: d * 0.4, h: d * 0.4, color: on, strokeWidth: 1.6 }));
        else L.push(env.text({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: lux ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i] : String(i + 1), x: x, y: y, w: d, h: d, font: lux ? lk.head : lk.body, weight: lux ? (lk.headW || 400) : 700, size: d * (lux ? 0.3 : 0.36), min: d * 0.18, maxLines: 1, align: 'center', valign: 'middle', color: on }));
        L.push(env.rect({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1), x: x, y: y, w: d, h: d, fill: { type: 'none' } }));
      }
      L.splice(2, 0, X.layer(env, A, 'stamps', 'Stamp rings'));
      var fy = inner.y + inner.h - footH, nw = v.number ? inner.w * 0.28 : 0, lw = inner.w - nw - (nw ? mm(3) : 0);
      L.push(env.text({ id: 'name-label', name: 'Name label', text: 'Name', x: inner.x, y: fy + footH - mm(3.1), w: mm(11), font: small, weight: 500, size: mm(1.7), min: mm(1.5), maxLines: 1, uppercase: true, tracking: 0.18, color: muted }));
      if (v.holder) L.push(K.field(env.text({ id: 'holder', name: 'Holder', text: v.holder, x: inner.x + mm(11), y: fy, w: lw - mm(11), h: footH - mm(0.6), font: lk.body, weight: 600, size: mm(2.6), min: mm(1.8), maxLines: 1, valign: 'bottom', color: ink }), 'name', vals, { min: mm(1.6) }));
      L.push(env.line({ id: 'name-line', name: 'Name line', x: inner.x + mm(11), y: fy + footH, w: lw - mm(11), width: Math.max(2, mm(0.12)), color: C.mix(bg, ink, 0.5) }));
      if (v.number) L.push(K.field(env.text({ id: 'number', name: 'Card number', text: v.number, x: inner.x + inner.w - nw, y: fy, w: nw, h: footH, font: 'JetBrains Mono', weight: 600, size: mm(2.4), min: mm(1.7), maxLines: 1, align: 'right', valign: 'bottom', color: muted }), 'no', vals, { min: mm(1.6) }));
      return { layers: L.filter(Boolean), bg: X.background(lk), values: vals };
    }
    var F = front(), B = back(), mark = dark ? '#FFFFFF' : '#1A1A1A';
    var pages = [F, B].map(function (sd) { var p = env.page(sd.bg); p.layers = sd.layers.concat(K.trimMarks(env, b, { color: mark })); p.values = sd.values; return p; });
    var flat = function (sd) { return { layers: sd.layers, bg: lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg, values: sd.values }; };
    return { name: 'Loyalty card — ' + v.business, pages: pages.concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: tw, h: th }, bleed: b, title: 'Loyalty cards', sides: [flat(F), flat(B)] })) };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). On a stamp card the stamps are the picture: every
     design is a different way to lay out 5, 8 or 10 places that are at least a thumb wide. ---------- */
  function sam(business, tagline, stamps, reward, icon, contact) { return { business: business, tagline: tagline, stamps: stamps, reward: reward, icon: icon, contact: contact }; }
  var MODERN = [
    { id: 'bigdots', name: 'Big dots', tags: ['bold', 'minimal'], hint: 'Stamps as large as the card allows, nearly touching.', f: 'Bricolage Grotesque', pal: { bg: '#F4E9DA', ink: '#2B1A12', a: '#D9482B' }, sample: sam('Ember Coffee', 'Roasted here every morning', '10', 'Your 10th coffee is free', 'coffee', '8 Quay Street · ember.example') },
    { id: 'checks', name: 'Checks', tags: ['bold', 'playful'], hint: 'Black and white squares to every edge, one red.', f: 'Archivo', pal: { bg: '#FFFFFF', ink: '#111111', a: '#E5322D' }, sample: sam('Corner Slice', 'Pizza by the square', '8', 'Every 8th slice is on us', 'pizza', '41 Orchard Road · cornerslice.example') },
    { id: 'numerals', name: 'Big numbers', tags: ['bold', 'dark'], hint: 'Tall numbers to stamp on, counting up to the reward.', f: 'League Gothic', pal: { bg: '#10382C', ink: '#F4F1E4', a: '#C9F26B' }, sample: sam('Field Salad Bar', 'Picked today, gone by two', '10', 'The 10th bowl is yours', 'number', '9 Mill Yard · fieldsalad.example') },
    { id: 'path', name: 'Winding path', tags: ['playful', 'colourful'], hint: 'One line winds from the first stamp to the reward.', f: 'Urbanist', pal: { bg: '#CFE4FF', ink: '#0B1E46', a: '#2F5BEA' }, sample: sam('Paws & Suds', 'Dog washing, no appointment', '10', 'A free wash after ten visits', 'paw-print', '71 Park Row · pawsandsuds.example') },
    { id: 'punch', name: 'Punch card', tags: ['playful', 'bold'], hint: 'Holes along the edges and the reward big in the middle.', f: 'Barlow Condensed', pal: { bg: '#F7C8D4', ink: '#3C0F2A', a: '#D81E5B' }, sample: sam('Salon Rosa', 'Cuts, colour and gossip', '10', 'Tenth cut half price', 'scissors', '60 Rose Lane · salonrosa.example') },
    { id: 'sunrise', name: 'Sunrise', tags: ['elegant', 'colourful'], hint: 'The stamps climb in an arc over a rising sun.', f: 'Instrument Serif', pal: { bg: '#F6D9C2', ink: '#3B1220', a: '#E4502A' }, sample: sam('Sol House', 'Morning practice, every day', '10', 'Ten classes, then one from us', 'number', 'Rua da Rosa 60 · solhouse.example') },
    { id: 'wordmark', name: 'Wordmark', tags: ['bold', 'minimal'], hint: 'Your name edge to edge, and stamps in two long pills.', f: 'Lexend', pal: { bg: '#D9F24B', ink: '#12140A', a: '#D9F24B' }, sample: sam('Spoke', 'Repairs while you wait', '8', 'A free service after eight visits', 'number', '410 Alder St · spoke.example') },
    { id: 'haze', name: 'Haze', tags: ['elegant', 'colourful'], hint: 'Linked rings over soft pools of colour.', f: 'Figtree', pal: { bg: '#FBE7D3', ink: '#1D1B26', a: '#FF7A45', c: '#7CC6C3', d: '#F9C74F' }, sample: sam('Osmia', 'Scent, made slowly', '8', 'A small bottle on your 8th visit', 'heart', '18 rue Oberkampf · osmia.example') },
    { id: 'flower', name: 'Flower', tags: ['playful', 'colourful'], hint: 'Each stamp is a petal; the last one finishes the flower.', f: 'Jost', pal: { bg: '#24513A', ink: '#FFF7E3', a: '#FFB3C7', c: '#FFD23F' }, sample: sam('Petal & Stem', 'Flowers from nearby fields', '10', 'Your 10th bunch is free', 'number', '3 Market Hall · petalstem.example') },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Fine lines and small numbers, nothing else.', f: 'Geist', pal: { bg: '#E9ECE6', ink: '#17211B', a: '#17211B' }, sample: sam('Brandt Books', 'New and nearly new', '10', 'Ten books in, one book out', 'number', 'Torstrasse 44 · brandtbooks.example') },
    { id: 'spine', name: 'Spine', tags: ['bold', 'dark'], hint: 'Name and reward turned on their side beside the stamps.', f: 'League Gothic', pal: { bg: '#1B1464', ink: '#FFFFFF', a: '#FF9F1C' }, sample: sam('Night Kiosk', 'Open until the last tram', '10', 'Tenth snack free', 'star', 'Platform 2 · nightkiosk.example') },
    { id: 'marks', name: 'Outlines', tags: ['playful', 'minimal'], hint: 'The chosen symbol drawn large, over and over, ready to stamp.', f: 'Hanken Grotesk', pal: { bg: '#FFFFFF', ink: '#143D8C', a: '#143D8C' }, sample: sam('Blue Cup', 'Filter coffee and toast', '8', 'The 8th cup is free', 'coffee', '27 Dock Lane · bluecup.example') }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { bigdots: { featured: 1 }, path: { featured: 2 }, checks: { featured: 3 }, flower: { featured: 4 }, sunrise: { featured: 5 }, marks: { featured: 6 },
    cafe: { tags: ['classic', 'elegant'] }, fresh: { tags: ['minimal', 'classic'] }, bold: { tags: ['bold', 'dark'] }, soft: { tags: ['elegant', 'classic'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], W = env.W, H = env.H, C = env.color, mm = env.print.mm, b = mm(env.size.id === 'card-us' ? 3.175 : 3), p = Object.assign({}, def.pal), head = def.f;
    if (v.accent) p.a = v.accent;
    var small = { 'League Gothic': 'Barlow', 'Barlow Condensed': 'Barlow', 'Instrument Serif': 'Jost' }[head] || head, m = mm(5), T = { x: b, y: b, w: W - 2 * b, h: H - 2 * b, r: W - b, b: H - b }, I = { x: b + m, y: b + m, w: T.w - 2 * m, h: T.h - 2 * m }, R = I.x + I.w, Bt = I.y + I.h;
    var n = Math.max(5, Math.min(10, parseInt(v.stamps, 10) || 10)), cols = n === 8 ? 4 : 5, rows = Math.ceil(n / cols), reward = v.reward || 'Collect ' + n + ' stamps for a reward';
    var hw = head === 'League Gothic' || head === 'Instrument Serif' ? 400 : 700;
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function sm(id, name, text, color, o) { return Object.assign({ id: id, name: name, text: text, font: small, weight: 500, size: mm(2.45), min: mm(1.7), lines: 1, lh: 1.3, color: color, input: id, gap: mm(1.5) }, o); }

    /* What goes in a place before it is stamped: its number, the chosen symbol, or a gift in the last one. */
    function mark(P, i, cx, cy, s, bg, o) {
      o = o || {};
      var last = i === n - 1, col = o.color || C.ensure(C.mix(bg, on(bg), 0.55), bg, last ? 4.6 : 4.5);
      if (last && !o.plain) P.push(env.icon('lucide:gift', { id: 'slot-icon-' + (i + 1), name: 'Reward', x: cx - s * 0.6, y: cy - s * 0.6, w: s * 1.2, h: s * 1.2, color: o.color || on(bg), strokeWidth: 1.9 }));
      else if (v.icon && v.icon !== 'number') P.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: cx - s / 2, y: cy - s / 2, w: s, h: s, color: col, strokeWidth: 1.7 }));
      else P.t({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: String(i + 1), font: head, weight: hw === 400 ? 400 : 600, size: s * (hw === 400 ? 1.15 : 0.95), min: s * 0.5, x: cx - s, w: s * 2, al: 'center', mid: cy, color: col });
    }
    function dot(P, i, cx, cy, d, fill, o) { P.push(env.ellipse(Object.assign({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1), x: cx - d / 2, y: cy - d / 2, w: d, h: d, fill: fill }, o))); }
    function box(P, i, x, y, w, h, fill, o) { P.rect(x, y, w, h, fill, Object.assign({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1) }, o)); }

    /* Whose card it is: a line to write on, or the printed name, and the card number. Baseline is the line. */
    function owner(P, x, w, y, color, bg, al) {
      var nw = v.number ? Math.min(w * 0.42, mm(16)) : 0, lab = C.readable(bg, [C.mix(color, bg, 0.22), color]);
      P.rule(x, y, w, C.mix(color, bg, 0.35), Math.max(2, mm(0.14)), { id: 'name-line', name: 'Name line' });
      if (v.holder) P.t({ id: 'holder', name: 'Holder', text: v.holder, font: small, weight: 600, size: mm(2.6), min: mm(1.5), lines: 1, x: x, w: w, al: al, base: y - mm(1.1), color: color, field: 'name' });
      P.t({ id: 'name-label', name: 'Name label', text: 'Name', font: small, weight: 500, size: mm(1.8), min: mm(1.5), lines: 1, x: x, w: w - nw, al: nw ? 'left' : al, top: y + mm(1.2), color: lab });
      if (v.number) P.t({ id: 'number', name: 'Card number', text: v.number, font: 'JetBrains Mono', weight: 600, size: mm(2), min: mm(1.2), lines: 1, x: x + w - nw, w: nw, al: 'right', top: y + mm(1.2), color: lab, field: 'no' });
    }
    /* The reward on the left and the owner's line on the right, over the stamps. Returns the y where stamps may start. */
    function top(P, bg, o) {
      o = o || {};
      var ink = o.ink || on(bg);
      P.stack([Object.assign({ id: 'reward', name: 'Reward', text: reward, font: head, weight: hw, size: mm(hw === 400 ? 5.6 : 4.1), min: mm(2.3), lines: 2, lh: 1.06, tr: hw === 400 ? 0 : -0.015, color: ink, balance: true, input: 'reward' }, o.spec)], { x: I.x, w: I.w * 0.56, top: I.y - mm(0.5), h: mm(8.4) });
      owner(P, I.x + I.w * 0.64, I.w * 0.36, I.y + mm(4.3), ink, bg);
      return I.y + mm(10.6);
    }
    /* Centres of the places in rows across a box, as far apart as they go. */
    function grid(x, y, w, h, max, up) {
      var gap = mm(1.6), d = Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows, max || 1e9), out = [], i, gx = cols > 1 ? (w - d * cols) / (cols - 1) : 0, gy = Math.min(gx, rows > 1 ? (h - d * rows) / (rows - 1) : 0), y0 = y + (up ? 0 : (h - d * rows - gy * (rows - 1)) / 2);
      for (i = 0; i < n; i++) out.push([x + d / 2 + (i % cols) * (d + gx), y0 + d / 2 + Math.floor(i / cols) * (d + gy)]);
      out.d = d; return out;
    }
    /* The business on the front: the logo or the name, then the line under it. */
    function brand(P, o) {
      var lh = v.logo ? mm(9) : 0, gap = v.logo ? mm(2.4) : 0, name = Object.assign({ id: 'business', name: 'Business', text: v.business, font: head, weight: hw, size: mm(hw === 400 ? 11 : 8), min: mm(2.6), lines: 2, lh: hw === 400 ? 0.95 : 1, tr: hw === 400 ? 0 : -0.025, color: o.color, gap: mm(2.3), input: 'business' }, o.spec);
      if (v.logo) name.size *= 0.62;
      var it = [name, v.tagline ? sm('tagline', 'Line under the name', v.tagline, o.soft || o.color, { lines: 2, size: mm(2.7) }) : null], h = o.h ? o.h - lh - gap : 0;
      var z = new D.Side(env, K, {}).stack(it, { x: 0, w: o.w, top: 0, h: h }).h, y = o.top != null ? o.top : o.base != null ? o.base - z - lh - gap : o.mid - (z + lh + gap) / 2;
      if (v.logo) P.push(K.logo(env, v.logo, { x: o.x, y: y, w: o.w, h: lh }, { align: o.al || 'left', valign: 'top' }));
      return P.stack(it, { x: o.x, w: o.w, al: o.al, top: y + lh + gap, h: h });
    }
    function contact(P, color, o) {
      if (!v.contact) return;
      var it = sm('contact', 'Address or website', v.contact, color, Object.assign({ x: I.x, w: I.w, base: Bt, lines: 2, size: mm(2.3) }, o));
      /* Two parts joined by a dot take a line each when they cannot share one. */
      if (it.lines > 1 && P.size(it).n > 1) it.text = v.contact.replace(' · ', '\n');
      P.t(it);
    }

    var DRAW = {
      bigdots: [function (P) {
        var ac = p.a, ink = on(ac, ['#FFFFFF', p.bg]), r = T.h * 0.82;
        P.circle(T.x + T.w * 0.36, T.y + T.h * 0.6, r, ac, { name: 'Big dot' });
        P.circle(T.x + T.w * 0.94, T.y + T.h * 0.16, T.h * 0.3, p.ink, { name: 'Small dot' });
        brand(P, { x: I.x, w: T.w * 0.36 + r - m - mm(9), mid: T.y + T.h * 0.52, color: ink });
        contact(P, ink, { w: T.w * 0.56 });
        return { bg: p.bg };
      }, function (P) {
        var y = top(P, p.bg), pad = mm(3), g = grid(T.x + pad, y, T.w - 2 * pad, T.b - pad - y);
        g.forEach(function (c, i) { var f = i === n - 1 ? p.a : C.mix(p.bg, p.ink, 0.11); dot(P, i, c[0], c[1], g.d, f); mark(P, i, c[0], c[1], g.d * 0.38, f); });
        return { bg: p.bg };
      }],
      checks: [function (P) {
        var s = T.h / 2, x0 = T.r - 2 * s, i, j;
        for (j = 0; j < 2; j++) for (i = 0; i < 2; i++) P.rect(x0 + i * s, j ? T.y + s : 0, s + (i ? b : 0), s + b, i === 1 && j === 0 ? p.a : (i + j) % 2 ? p.bg : p.ink, { id: 'square', name: 'Square' });
        var ic = v.icon && v.icon !== 'number' ? v.icon : 'star', q = s * 0.6;
        P.push(env.icon('lucide:' + ic, { id: 'picture', name: 'Picture', x: x0 + s * 1.5 - q / 2, y: T.y + s / 2 - q / 2, w: q, h: q, color: on(p.a, ['#FFFFFF']), strokeWidth: 1.6 }));
        var w = x0 - I.x - mm(3);
        brand(P, { x: I.x, w: w, top: I.y, color: p.ink, spec: { weight: 900, size: mm(7), lines: 3, lh: 0.94 }, h: I.h * 0.7 });
        contact(P, p.ink, { w: w, lines: 3 });
        return { bg: p.bg };
      }, function (P) {
        var y = top(P, p.bg), cw = T.w / cols, ch = (T.b - y) / rows;
        for (var i = 0; i < n; i++) {
          var c = i % cols, r = Math.floor(i / cols), f = i === n - 1 ? p.a : (c + r) % 2 ? p.bg : p.ink, x = c ? T.x + c * cw : 0;
          box(P, i, x, y + r * ch, (c === cols - 1 ? W : T.x + (c + 1) * cw) - x, ch + (r === rows - 1 ? b : 0), f);
          mark(P, i, T.x + (c + 0.5) * cw, y + (r + 0.5) * ch, Math.min(cw, ch) * 0.36, f);
        }
        P.rule(0, y, W, p.ink, Math.max(2, mm(0.2)));
        return { bg: p.bg };
      }],
      numerals: [function (P) {
        var ac = C.ensure(p.a, p.bg, 3.4), t = String(n), cap = T.h * 0.86, spec = { id: 'count', name: 'Number of stamps', text: t, font: head, weight: 400, color: ac, size: cap / D.metrics({ font: head, weight: 400 }).cap, lines: 1, w: W, x: 0, al: 'left' }, z = P.size(spec), x = T.r - z.f.textWidth - mm(3);
        P.t(Object.assign({}, spec, { x: x, w: z.f.textWidth * 1.05, base: T.b - T.h * 0.07, ghost: 1, lh: 1.1, min: spec.size }));
        var w = x - I.x - mm(3);
        brand(P, { x: I.x, w: w, top: I.y, color: p.ink, spec: { upper: true, lines: 3, lh: 0.9, size: mm(10) }, h: I.h * 0.72 });
        contact(P, p.ink, { w: w, lines: 3 });
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var y = top(P, p.bg, { ink: p.ink }), cw = (I.w + mm(4)) / cols, ch = (Bt + mm(2) - y) / rows, soft = C.mix(p.bg, p.a, 0.34), cap = Math.min(ch * 0.86, cw * 1.5), ic = v.icon && v.icon !== 'number';
        for (var i = 0; i < n; i++) {
          var cx = I.x - mm(2) + (i % cols + 0.5) * cw, cy = y + (Math.floor(i / cols) + 0.5) * ch, last = i === n - 1, s = cap / D.metrics({ font: head, weight: 400 }).cap;
          P.t({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: String(i + 1), font: head, weight: 400, size: s, min: s, x: cx - cw, w: cw * 2, al: 'center', mid: cy, color: last ? C.ensure(p.a, p.bg, 4.6) : soft, ghost: !last, lh: 1 });
          if (ic && !last) { var q = mm(3); P.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: cx + cw * 0.5 - q, y: cy - cap / 2, w: q, h: q, color: soft, strokeWidth: 2 })); }
          box(P, i, cx - cw / 2, cy - ch / 2, cw, ch, { type: 'none' });
        }
        return { bg: p.bg, mark: '#FFFFFF' };
      }],
      path: [function (P) {
        var r = T.h * 0.17, sw = T.h * 0.15;
        P.draw('path', 'Winding path', 0, 0, W, H, '<path d="M0 ' + (T.y + T.h * 0.66) + 'H' + (T.x + T.w * 0.62) + 'a' + r + ' ' + r + ' 0 0 0 0 ' + -2 * r + 'h' + -T.w * 0.02 + 'a' + r + ' ' + r + ' 0 0 1 0 ' + -2 * r + 'H' + W + '" fill="none" stroke="#FFFFFF" stroke-width="' + sw + '"/>');
        P.circle(T.x + T.w * 0.62, T.y + T.h * 0.66, sw * 0.95, p.a, { name: 'Stop' });
        var ic = v.icon && v.icon !== 'number' ? v.icon : 'star', q = sw * 1.05;
        P.push(env.icon('lucide:' + ic, { id: 'picture', name: 'Picture', x: T.x + T.w * 0.62 - q / 2, y: T.y + T.h * 0.66 - q / 2, w: q, h: q, color: on(p.a, ['#FFFFFF']), strokeWidth: 2 }));
        brand(P, { x: I.x, w: T.w * 0.44 - m, top: I.y, h: T.h * 0.42, color: p.ink, spec: { weight: 800, size: mm(7.6), lh: 0.96 } });
        contact(P, p.ink);
        return { bg: p.bg };
      }, function (P) {
        var y = top(P, p.bg), g = grid(I.x + mm(1), y + mm(0.6), I.w - mm(2) - (rows > 1 ? mm(3) : 0), T.b - mm(4) - y, mm(11.4)), d = g.d, pts = g.map(function (c, i) { return i < cols ? c : g[cols + (2 * cols - 1 - i)]; }), a = pts[0], e = pts[Math.min(cols, n) - 1], path = 'M0 ' + a[1] + 'H' + e[0];
        if (rows > 1) { var z = pts[n - 1], rr = (z[1] - e[1]) / 2; path += 'a' + rr + ' ' + rr + ' 0 0 1 0 ' + 2 * rr + 'H' + z[0]; }
        P.draw('path', 'Winding path', 0, 0, W, H, '<path d="' + path + '" fill="none" stroke="#FFFFFF" stroke-width="' + d * 0.5 + '" stroke-linecap="round"/>');
        pts.forEach(function (c, i) { var last = i === n - 1, f = last ? p.a : '#FFFFFF'; dot(P, i, c[0], c[1], d * (last ? 1.12 : 0.98), f, last ? null : { stroke: { width: mm(0.45), color: C.ensure(p.a, '#FFFFFF', 3) } }); mark(P, i, c[0], c[1], d * 0.4, f, last ? null : { color: C.ensure(p.a, '#FFFFFF', 4.6) }); });
        return { bg: p.bg };
      }],
      punch: [function (P) {
        var ink = on(p.a, ['#FFFFFF']), k = 6, d = mm(8), i;
        P.rect(0, 0, W, H, p.a, { id: 'ground', name: 'Ground' });
        for (i = 0; i < k; i++) { P.circle(T.x + T.w * (i + 0.5) / k, T.y, d / 2, p.bg, { id: 'hole', name: 'Hole' }); P.circle(T.x + T.w * (i + 0.5) / k, T.b, d / 2, p.bg, { id: 'hole', name: 'Hole' }); }
        brand(P, { x: I.x, w: I.w, al: 'center', mid: T.y + T.h * (v.contact ? 0.45 : 0.5), color: ink, spec: { upper: true, weight: 800, size: mm(12), lh: 0.9, tr: 0 }, h: I.h * 0.6 });
        contact(P, ink, { al: 'center', base: T.b - mm(7.2), lines: 1 });
        return { bg: p.a };
      }, function (P) {
        var per = rows > 1 ? cols : n, d = Math.min(mm(12.4), T.w / per - mm(1.8)), pad = mm(2.4), i;
        for (i = 0; i < n; i++) { var up = rows > 1 && i < cols, c = i % per, x = T.x + T.w * (c + 0.5) / per, y = up ? T.y + pad + d / 2 : T.b - pad - d / 2, last = i === n - 1, f = last ? p.a : '#FFFFFF'; dot(P, i, x, y, d, f); mark(P, i, x, y, d * 0.4, f); }
        var y0 = T.y + (rows > 1 ? pad + d + mm(3) : mm(6)), y1 = T.b - pad - d - mm(3), spec = { id: 'reward', name: 'Reward', text: reward, font: head, weight: 800, upper: true, lh: 0.92, color: C.readable(p.bg, [C.ensure(p.a, p.bg, 4.6), p.ink]), x: I.x, w: I.w, h: y1 - y0 - mm(9.4), lines: 2, al: 'center', max: mm(13), balance: true, input: 'reward' }, s = P.big(spec);
        P.t(Object.assign({}, spec, { size: s, min: s, top: y0 + (spec.h - P.size(Object.assign({}, spec, { size: s, min: s })).h) / 2 }));
        owner(P, T.x + T.w * 0.24, T.w * 0.52, y1 - mm(3), p.ink, p.bg);
        return { bg: p.bg };
      }],
      sunrise: [function (P) {
        var r = T.w * 0.3;
        P.circle(W / 2, T.b + r * 0.12, r, p.a, { name: 'Sun' });
        brand(P, { x: I.x, w: I.w, al: 'center', top: I.y + mm(0.5), color: p.ink, spec: { size: mm(10), lh: 0.95 }, h: T.b - r * 0.88 - I.y - mm(2) });
        contact(P, on(p.a), { al: 'center', x: W / 2 - r * 0.66, w: r * 1.32, lines: 3, base: Bt });
        return { bg: p.bg };
      }, function (P) {
        var d = mm(n === 10 ? 10.4 : n === 8 ? 12 : 13.4), cx = W / 2, cy = T.b - mm(2.4) - d / 2, r = Math.min(T.w / 2 - d / 2 - mm(1.6), cy - T.y - d / 2 - mm(2.4)), rx = T.w / 2 - d / 2 - mm(2), i, sunR = rx - d / 2 - mm(2), pts = [], k, ry = r;
        /* An oval arc, with the places the same step apart along it. */
        var fine = []; for (k = 0; k <= 400; k++) { var t = Math.PI * (1 - k / 400); fine.push([cx + rx * Math.cos(t), cy - ry * Math.sin(t)]); }
        var len = [0]; for (k = 1; k <= 400; k++) len.push(len[k - 1] + Math.hypot(fine[k][0] - fine[k - 1][0], fine[k][1] - fine[k - 1][1]));
        for (i = 0; i < n; i++) { var want = len[400] * i / (n - 1); for (k = 0; k < 400 && len[k] < want;) k++; pts.push(fine[k]); }
        var sy = ry - d / 2 - mm(2.2);
        P.draw('sun', 'Sun', cx - sunR, cy - sy, 2 * sunR, H - cy + sy, '<path d="M' + (cx - sunR) + ' ' + H + 'V' + cy + 'A' + sunR + ' ' + sy + ' 0 0 1 ' + (cx + sunR) + ' ' + cy + 'V' + H + 'z" fill="' + p.a + '"/>');
        pts.forEach(function (c, j) { var last = j === n - 1, f = last ? p.ink : '#FFFFFF'; dot(P, j, c[0], c[1], d, f); mark(P, j, c[0], c[1], d * 0.4, f); });
        var ink = on(p.a), w = sunR * 1.36;
        P.stack([{ id: 'reward', name: 'Reward', text: reward, font: head, weight: 400, size: mm(6), min: mm(2.6), lines: 2, lh: 1, al: 'center', color: ink, input: 'reward' }], { x: cx - w / 2, w: w, al: 'center', base: cy - mm(4.6), h: sy * 0.62 });
        owner(P, cx - w * 0.36, w * 0.72, cy + mm(2.6), ink, p.a);
        return { bg: p.bg };
      }],
      wordmark: [function (P) {
        var bg = p.a, ink = on(bg, [p.ink]), x = T.x + mm(3), spec = { id: 'business', name: 'Business', text: String(v.business).toLowerCase(), font: head, weight: 800, lh: 0.84, tr: -0.055, color: ink, x: x, w: T.r - mm(2) - x, h: T.h * 0.62, lines: 2, input: 'business' }, s = P.big(spec);
        P.t(Object.assign({}, spec, { size: s, min: s, base: T.b - mm(4.4) - (/[gjpqy]/.test(spec.text) ? s * 0.13 : 0) }));
        if (v.logo) P.push(K.logo(env, v.logo, { x: R - mm(18), y: I.y, w: mm(18), h: mm(8) }, { align: 'right', valign: 'top' }));
        P.stack([v.tagline ? sm('tagline', 'Line under the name', v.tagline, ink, { weight: 700, lines: 2 }) : null, v.contact ? sm('contact', 'Address or website', v.contact, ink, { lines: 2 }) : null], { x: x + mm(1), w: I.w * 0.68, top: I.y });
        return { bg: bg };
      }, function (P) {
        var y = top(P, p.ink, { ink: on(p.ink, [p.a]) }), g, pad = mm(1.5), x0 = I.x - mm(1), w0 = I.w + mm(2), hh = T.b - mm(4) - y, gap = mm(2.4), ph = Math.min((hh - gap * (rows - 1)) / rows, mm(16)), y0 = y + (hh - ph * rows - gap * (rows - 1)) / 2;
        for (var r = 0; r < rows; r++) P.rect(x0, y0 + r * (ph + gap), w0, ph, p.a, { id: 'pill', name: 'Long pill', radius: ph / 2 });
        for (var i = 0; i < n; i++) { g = ph - 2 * pad; var cx = x0 + ph / 2 + (w0 - ph) * (i % cols) / (cols - 1), cy = y0 + Math.floor(i / cols) * (ph + gap) + ph / 2, last = i === n - 1, f = last ? p.ink : C.mix(p.a, '#FFFFFF', 0.62); dot(P, i, cx, cy, g, f); mark(P, i, cx, cy, g * 0.4, f, last ? { color: C.ensure(p.a, p.ink, 4.6) } : null); }
        return { bg: p.ink, mark: '#FFFFFF' };
      }],
      haze: [function (P) {
        P.mesh(0, 0, W, H, p.bg, [[p.d, 0.05, 0.1, 0.5], [p.a, 0.95, 0.05, 0.5], [p.c, 0.95, 1, 0.5], [C.mix(p.a, '#FFFFFF', 0.4), 0.3, 1, 0.4]]);
        brand(P, { x: I.x, w: I.w, base: Bt - (v.contact ? mm(6.4) : 0), color: p.ink, spec: { weight: 600, size: mm(12), lines: 2, tr: -0.04, lh: 0.98 }, h: I.h * 0.72 });
        contact(P, p.ink);
        return { bg: p.bg };
      }, function (P) {
        P.mesh(0, 0, W, H, p.bg, [[p.c, 0.05, 0.05, 0.42], [p.d, 1, 0.1, 0.45], [p.a, 0.2, 1.05, 0.5], [C.mix(p.c, '#FFFFFF', 0.4), 0.95, 0.95, 0.35]]);
        var y = top(P, C.mix(p.bg, p.d, 0.4), { ink: p.ink, spec: { weight: 600 } }), ov = 0.13, d = Math.min((I.w + mm(2)) / (cols - ov * (cols - 1)), (T.b - mm(3) - y) / (rows - ov * (rows - 1))), step = d * (1 - ov), x0 = W / 2 - step * (cols - 1) / 2, y0 = (y + T.b - mm(3)) / 2 - step * (rows - 1) / 2;
        for (var i = 0; i < n; i++) { var cx = x0 + (i % cols) * step, cy = y0 + Math.floor(i / cols) * step, last = i === n - 1; dot(P, i, cx, cy, d, last ? p.ink : { type: 'none' }, { stroke: { width: mm(0.28), color: p.ink } }); mark(P, i, cx, cy, d * 0.34, last ? p.ink : '#FBD9B0', last ? null : { color: p.ink }); }
        return { bg: p.bg };
      }],
      flower: [function (P) {
        var cx = T.x + T.w * 0.78, cy = T.y + T.h * 0.5, r = T.h * 0.34, i, k = 10, pd = r * 0.74;
        for (i = 0; i < k; i++) P.circle(cx + r * 1.12 * Math.cos(i * 2 * Math.PI / k), cy + r * 1.12 * Math.sin(i * 2 * Math.PI / k), pd / 2 * 1.1, C.ensure(p.a, p.bg, 1.8), { id: 'petal', name: 'Petal' });
        P.circle(cx, cy, r * 0.62, p.c, { name: 'Centre' });
        var w = cx - r * 1.6 - I.x;
        brand(P, { x: I.x, w: w, top: I.y, color: p.ink, spec: { size: mm(8), lines: 3, lh: 0.96 }, h: I.h * 0.7 });
        contact(P, p.ink, { w: w, lines: 3 });
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var ro = T.h / 2 - mm(2.4), sn = Math.sin(Math.PI / n), d = Math.min(2 * ro * sn / (1 + sn) * 0.97, ro * 0.62), r = ro - d / 2, cx = T.r - mm(3.4) - ro, cy = T.y + T.h / 2, i;
        for (i = 0; i < n; i++) { var t = -Math.PI / 2 + (i + (n % 2 ? 0 : 0.5)) * 2 * Math.PI / n, x = cx + r * Math.cos(t), y = cy + r * Math.sin(t), last = i === n - 1, f = last ? '#FFFFFF' : p.a; dot(P, i, x, y, d, f); mark(P, i, x, y, d * 0.38, f); }
        P.circle(cx, cy, r - d / 2 - mm(0.8), p.c, { name: 'Centre' });
        P.push(env.icon('lucide:' + (v.icon && v.icon !== 'number' ? v.icon : 'flower-2'), { id: 'picture', name: 'Picture', x: cx - mm(4), y: cy - mm(4), w: mm(8), h: mm(8), color: on(p.c, [p.bg]), strokeWidth: 1.7 }));
        var w = cx - ro - I.x - mm(3);
        P.stack([{ id: 'reward', name: 'Reward', text: reward, font: head, weight: 700, size: mm(5.4), min: mm(2.4), lines: 5, lh: 1.02, color: p.ink, input: 'reward' }], { x: I.x, w: w, top: I.y, h: I.h - mm(12) });
        owner(P, I.x, w, Bt - mm(3), p.ink, p.bg);
        return { bg: p.bg, mark: '#FFFFFF' };
      }],
      ledger: [function (P) {
        var t = Math.max(2, mm(0.16)), y1 = T.y + T.h * 0.68, lab = C.ensure('#5E6862', p.bg, 4.6);
        brand(P, { x: I.x, w: I.w, top: I.y, color: C.ensure(p.a, p.bg, 4.6), soft: lab, spec: { weight: 500, size: mm(8.6), tr: -0.035 }, h: y1 - I.y - mm(3) });
        P.rule(0, y1, W, p.ink, t); P.vrule(T.x + T.w * 0.7, y1, H - y1, p.ink, t);
        contact(P, p.ink, { w: T.w * 0.7 - m - mm(3), top: y1 + mm(4.6), base: null, lines: 3 });
        P.t({ id: 'count', name: 'Number of stamps', text: n + ' stamps', font: 'Geist Mono', weight: 400, size: mm(2.3), min: mm(1.7), lines: 1, x: T.x + T.w * 0.7 + mm(3), w: T.w * 0.3 - mm(5), top: y1 + mm(4.6), color: p.ink });
        return { bg: p.bg };
      }, function (P) {
        var t = Math.max(2, mm(0.16)), y = top(P, p.bg, { spec: { weight: 500, tr: -0.02 } }), cw = T.w / cols, ch = (T.b - y) / rows, lab = C.ensure('#5E6862', p.bg, 4.6), i;
        for (i = 0; i < n; i++) {
          var c = i % cols, r = Math.floor(i / cols), last = i === n - 1, x = T.x + c * cw, yy = y + r * ch;
          box(P, i, x, yy, cw + (c === cols - 1 ? b : 0), ch + (r === rows - 1 ? b : 0), last ? p.ink : p.bg);
          if (last) mark(P, i, x + cw / 2, yy + ch / 2, Math.min(cw, ch) * 0.34, p.ink);
          else { P.t({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: String(i + 1), font: 'Geist Mono', weight: 400, size: mm(2.1), min: mm(1.6), lines: 1, x: c ? x + mm(1.6) : I.x - mm(1), w: cw * 0.5, top: yy + mm(1.9), color: lab }); if (v.icon && v.icon !== 'number') mark(P, i, x + cw / 2, yy + ch / 2 + mm(1), mm(4.6), p.bg, { color: C.mix(p.bg, p.ink, 0.4) }); }
        }
        for (i = 0; i < rows; i++) P.rule(0, y + i * ch, W, p.ink, t);
        for (i = 1; i < cols; i++) P.vrule(T.x + i * cw, y, H - y, p.ink, t);
        return { bg: p.bg };
      }],
      spine: [function (P) {
        var ac = p.a, band = T.w * 0.56, s0 = { id: 'business', name: 'Business', text: v.business, font: head, weight: 400, upper: true, lh: 0.88, color: C.ensure(ac, p.bg, 4.6), w: I.h + mm(1), h: band, lines: 3, input: 'business' }, s = P.big(s0), z = P.turn(Object.assign({}, s0, { size: s, min: s }), { x: I.x, y: I.y - mm(0.5), w: band, h: I.h + mm(1) }), x = I.x + z.h + mm(6);
        var a = v.logo ? { base: I.y + mm(9) } : { base: I.y - mm(2) };
        if (v.logo) P.push(K.logo(env, v.logo, { x: x, y: I.y, w: R - x, h: mm(9) }, { valign: 'top' }));
        if (v.tagline) P.t(sm('tagline', 'Line under the name', v.tagline, p.ink, { x: x, w: R - x, top: a.base + mm(2), lines: 5, size: mm(2.9), weight: 600 }));
        contact(P, p.ink, { x: x, w: R - x, lines: 5 });
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), band = T.w * 0.2, s0 = { id: 'reward', name: 'Reward', text: reward, font: head, weight: 400, upper: true, lh: 0.9, color: ink, w: I.h + mm(3), h: band, lines: 3, input: 'reward' }, s = P.big(s0), z = P.turn(Object.assign({}, s0, { size: s, min: s }), { x: I.x - mm(1), y: I.y - mm(1.5), w: band, h: I.h + mm(3) }), x = I.x + z.h + mm(4.4), w = T.r - mm(4) - x, g = grid(x, I.y, w, I.h - mm(9), 0, true), d = g.d;
        g.forEach(function (c, i) { var last = i === n - 1, f = last ? p.bg : '#FFFFFF'; box(P, i, c[0] - d / 2, c[1] - d / 2, d, d, f, { radius: d * 0.2 }); mark(P, i, c[0], c[1], d * 0.42, f, last ? null : { color: C.mix(p.bg, '#FFFFFF', 0.3) }); });
        owner(P, x, w, Bt - mm(2.4), ink, bg);
        return { bg: bg };
      }],
      marks: [function (P) {
        var ic = v.icon && v.icon !== 'number' ? v.icon : 'star', q = T.h * 1.12, ink = on(p.a, ['#FFFFFF']);
        P.rect(0, 0, W, H, p.a, { id: 'ground', name: 'Ground' });
        P.push(env.icon('lucide:' + ic, { id: 'picture', name: 'Large picture', x: T.r - q * 0.76, y: T.y - q * 0.02, w: q, h: q, color: C.mix(p.a, ink, 0.3), strokeWidth: 1.1 }));
        brand(P, { x: I.x, w: I.w * 0.66, top: I.y, color: ink, spec: { weight: 800, size: mm(9), lh: 0.96, tr: -0.035 }, h: I.h * 0.72 });
        contact(P, ink, { w: I.w * 0.66 });
        return { bg: p.a, mark: '#FFFFFF' };
      }, function (P) {
        var y = top(P, p.bg, { ink: p.ink, spec: { weight: 800, tr: -0.025 } }), g = grid(I.x - mm(1), y, I.w + mm(2), T.b - mm(3.6) - y, mm(16)), d = g.d, ic = v.icon && v.icon !== 'number' ? v.icon : 'star', ac = C.ensure(p.a, p.bg, 3);
        g.forEach(function (c, i) {
          var last = i === n - 1;
          if (last) { dot(P, i, c[0], c[1], d, p.a); mark(P, i, c[0], c[1], d * 0.44, p.a); return; }
          P.push(env.icon('lucide:' + ic, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: c[0] - d / 2, y: c[1] - d / 2, w: d, h: d, color: ac, strokeWidth: 1.15 }));
          box(P, i, c[0] - d / 2, c[1] - d / 2, d, d, { type: 'none' });
        });
        return { bg: p.bg };
      }]
    };
    var sides = DRAW[env.style].map(function (fn) { var P = new D.Side(env, K, {}), r = fn(P); return { layers: P.L, bg: r.bg, vals: P.vals, mark: r.mark || (C.isDark(r.bg) ? '#FFFFFF' : '#1A1A1A'), spill: 'right' }; });
    var pages = sides.map(function (sd) { var pg = env.page(sd.bg); pg.layers = sd.layers.concat(K.trimMarks(env, b, { color: sd.mark })); pg.values = sd.vals; return pg; });
    return { name: 'Loyalty card — ' + v.business, pages: pages.concat(D.sheets(env, K, { paper: v.paper, W: W, H: H, trim: { w: T.w, h: T.h }, bleed: b, title: 'Loyalty cards', sides: sides })) };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'loyaltycard',
      name: 'Loyalty card',
      category: 'Business',
      summary: 'A stamp card with 5, 8 or 10 stamps and a reward, front and back, with a print sheet.',
      keywords: ['loyalty card', 'stamp card', 'punch card', 'reward card', 'coffee card', 'cafe', 'salon', 'shop', 'buy 9 get 1 free', 'print'],
      sizes: [K.size('card-85x55', '85×55', 85, 55, 3), K.size('card-us', '3.5×2 in', 88.9, 50.8, 3.175)],
      maxPages: 4,
      inputs: [
        { key: 'business', label: 'Business', type: 'text', required: true, max: 36, placeholder: 'Harbour Coffee' },
        { key: 'tagline', label: 'Line under it', type: 'text', max: 50, placeholder: 'Roasted here every morning' },
        { key: 'stamps', label: 'Stamps', type: 'choice', default: '10', options: [{ id: '5', name: '5' }, { id: '8', name: '8' }, { id: '10', name: '10' }] },
        { key: 'reward', label: 'Reward', type: 'text', max: 60, placeholder: 'Your 10th coffee is free' },
        { key: 'icon', label: 'Stamp slots show', type: 'choice', default: 'number', options: ICONS },
        { key: 'contact', label: 'Address or website', type: 'text', max: 60, placeholder: '8 Quay Street · harbourcoffee.example' },
        { key: 'holder', label: 'Holder’s name', type: 'text', max: 40, hint: 'Leave empty for a line to write on. For named cards from a list, use the button below.' },
        { key: 'number', label: 'Card number', type: 'text', max: 12 },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'paper', label: 'Print sheets', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }] },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'cafe', name: 'Café', hint: 'Warm paper, a serif name and terracotta stamps.' }, { id: 'fresh', name: 'Fresh', hint: 'White and green with a colour band.' },
        { id: 'bold', name: 'Bold', hint: 'Black card, yellow stamps, heavy capitals.' }, { id: 'soft', name: 'Soft', hint: 'Blush pink with a gentle serif.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { business: 'Harbour Coffee', tagline: 'Roasted here every morning', stamps: '10', reward: 'Your 10th coffee is free', icon: 'coffee', contact: '8 Quay Street · harbourcoffee.example', paper: 'none' }, styles: MODERN.reduce(function (o, m) { o[m.id] = m.sample; return o; }, {}) },
      ui: K.many('loyaltycard', LIST, { holder: 0, number: 1 }, 1),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, mm = env.print.mm, style = env.style;
        var T = Object.assign({}, S[style] || S.cafe);
        if (v.accent) T.accent = v.accent;
        var b = mm(env.size.id === 'card-us' ? 3.175 : 3), pad = mm(5), hk = T.headK || 1;
        var inner = { x: b + pad, y: b + pad, w: W - 2 * (b + pad), h: H - 2 * (b + pad) };
        var n = Math.max(5, Math.min(10, parseInt(v.stamps, 10) || 10));
        var reward = v.reward || 'Collect ' + n + ' stamps for a reward';

        function side(isBack) {
          var bg = isBack && T.back === 'accent' ? T.accent : T.bg, vals = {}, L = [];
          var ink = C.readable(bg, [T.ink, '#FFFFFF']), muted = C.readable(bg, [T.muted, ink]), acc = C.ensure(isBack && T.back === 'accent' ? ink : T.accent, bg, 4.5);
          if (!isBack) {
            if (style === 'fresh') L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: H - b - mm(9), w: W, h: b + mm(9), fill: T.accent }));
            if (style === 'bold') L.push(env.rect({ id: 'band', name: 'Accent line', x: inner.x, y: inner.y, w: mm(12), h: mm(1.2), fill: acc }));
            var foot = style === 'fresh' ? C.readable(T.accent, ['#FFFFFF', T.ink]) : muted;
            L = L.concat(K.column(env, style === 'fresh' ? { x: inner.x, y: inner.y, w: inner.w, h: H - b - mm(9) - inner.y - mm(2) } : inner, style === 'bold' || style === 'fresh' ? 'left' : 'center', {
              mid: [
                v.logo ? { h: mm(12), fixed: true, gap: mm(2), make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: style === 'bold' || style === 'fresh' ? 'left' : 'center' }); } } : null,
                { id: 'business', name: 'Business', text: v.business, font: T.head, weight: T.headW, size: mm(7.4 * hk), min: mm(3.4), maxLines: 2, lineHeight: 1.05, uppercase: !!T.caps, color: ink, gap: mm(1.4), input: 'business' },
                v.tagline ? { id: 'tagline', name: 'Line under the name', text: v.tagline, font: T.body, weight: 400, size: mm(2.7), min: mm(2), maxLines: 2, color: muted, gap: mm(3), input: 'tagline' } : null,
                { id: 'kind', name: 'Card type', text: 'Loyalty card', font: T.body, weight: 700, size: mm(2.2), min: mm(1.8), maxLines: 1, uppercase: true, tracking: 0.2, color: acc }
              ]
            }, vals, mm(2)));
            if (v.contact) L.push(env.text({ id: 'contact', name: 'Address or website', text: v.contact, x: inner.x, y: H - b - mm(style === 'fresh' ? 7.6 : 8.4), w: inner.w, h: mm(4), font: T.body, weight: style === 'fresh' ? 700 : 400, size: mm(2.3), min: mm(1.8), maxLines: 1,
              align: style === 'bold' || style === 'fresh' ? 'left' : 'center', valign: 'middle', color: foot }));
            return { layers: L, bg: bg, values: vals };
          }
          /* The back: the reward, the slots, and who the card belongs to. */
          var cols = n === 8 ? 4 : 5, rows = Math.ceil(n / cols), gap = mm(2.2);
          var head = env.text({ id: 'reward', name: 'Reward', text: reward, x: inner.x, y: inner.y, w: inner.w, font: T.head, weight: T.headW, size: mm(3.6 * hk), min: mm(2.3), maxLines: 2, lineHeight: 1.1, uppercase: !!T.caps, align: 'center', color: ink });
          L.push(head);
          var footH = mm(6.2), gy = head.y + head.h + mm(2.6), gh = inner.y + inner.h - footH - mm(2) - gy;
          var d = Math.min((inner.w - gap * (cols - 1)) / cols, (gh - gap * (rows - 1)) / rows), gw = d * cols + gap * (cols - 1), gx = inner.x + (inner.w - gw) / 2, oy = gy + (gh - (d * rows + gap * (rows - 1))) / 2;
          for (var i = 0; i < n; i++) {
            var x = gx + (i % cols) * (d + gap), y = oy + Math.floor(i / cols) * (d + gap), last = i === n - 1;
            L.push(env.ellipse({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1), x: x, y: y, w: d, h: d, fill: last ? acc : { type: 'none' }, stroke: { width: Math.max(2, mm(0.25)), color: acc, dash: last ? null : [mm(0.9), mm(0.7)] } }));
            var on = last ? C.readable(acc, [bg, '#FFFFFF', '#111111']) : C.mix(bg, ink, 0.55);
            if (last) L.push(env.icon('lucide:gift', { id: 'slot-icon-' + (i + 1), name: 'Reward', x: x + d * 0.26, y: y + d * 0.26, w: d * 0.48, h: d * 0.48, color: on, strokeWidth: 2 }));
            else if (v.icon && v.icon !== 'number') L.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: x + d * 0.29, y: y + d * 0.29, w: d * 0.42, h: d * 0.42, color: on, strokeWidth: 1.8 }));
            else L.push(env.text({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: String(i + 1), x: x, y: y, w: d, h: d, font: T.body, weight: 700, size: d * 0.36, min: d * 0.2, maxLines: 1, align: 'center', valign: 'middle', color: C.ensure(on, bg, 4.5) }));
          }
          var fy = inner.y + inner.h - footH, nw = v.number ? inner.w * 0.28 : 0, lw = inner.w - nw - (nw ? mm(3) : 0);
          var lab = env.text({ id: 'name-label', name: 'Name label', text: 'Name', x: inner.x, y: fy + footH - mm(3.2), w: mm(11), font: T.body, weight: 700, size: mm(1.9), min: mm(1.6), maxLines: 1, uppercase: true, tracking: 0.14, color: muted });
          L.push(lab);
          if (v.holder) L.push(K.field(env.text({ id: 'holder', name: 'Holder', text: v.holder, x: inner.x + mm(11), y: fy, w: lw - mm(11), h: footH - mm(0.6), font: T.body, weight: 700, size: mm(2.8), min: mm(1.9), maxLines: 1, valign: 'bottom', color: ink }), 'name', vals, { min: mm(1.7) }));
          L.push(env.line({ id: 'name-line', name: 'Name line', x: inner.x + mm(11), y: fy + footH, w: lw - mm(11), width: Math.max(2, mm(0.15)), color: C.mix(bg, ink, 0.5) }));
          if (v.number) L.push(K.field(env.text({ id: 'number', name: 'Card number', text: v.number, x: inner.x + inner.w - nw, y: fy, w: nw, h: footH, font: 'JetBrains Mono', weight: 700, size: mm(2.6), min: mm(1.8), maxLines: 1, align: 'right', valign: 'bottom', color: muted }), 'no', vals, { min: mm(1.7) }));
          return { layers: L, bg: bg, values: vals };
        }

        var F = side(false), B = side(true), pages = [F, B].map(function (sd) {
          var p = env.page(sd.bg);
          p.layers = sd.layers.concat(K.trimMarks(env, b, { color: C.isDark(sd.bg) ? '#FFFFFF' : style === 'fresh' ? '#8A8A8A' : '#1A1A1A' }));
          p.values = sd.values;
          return p;
        });
        return { name: 'Loyalty card — ' + v.business, pages: pages.concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: W - 2 * b, h: H - 2 * b }, bleed: b, title: 'Loyalty cards', sides: [F, B] })) };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
