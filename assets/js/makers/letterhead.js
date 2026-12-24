/* Quick maker: letterhead on A4 or US Letter, with a matching compliment slip and envelope front as extra pages.
   The recipient's name and address are fields, so Create many addresses one letter per row of a list. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    classic: { ink: '#22201C', muted: '#5F5A52', accent: '#7A5C2E', head: 'Cormorant Garamond', headW: 700, caps: true, body: 'EB Garamond', bodyK: 1.1 },
    modern: { ink: '#15171C', muted: '#5A5F6B', accent: '#2450D8', head: 'Plus Jakarta Sans', headW: 800, body: 'Inter' },
    bold: { ink: '#16131C', muted: '#56525F', accent: '#0F4C5C', head: 'Archivo', headW: 800, body: 'Archivo' },
    minimal: { ink: '#1A1A1A', muted: '#5E5E5E', accent: '#C63D28', head: 'Inter Tight', headW: 700, body: 'Inter' },
    side: { ink: '#1C1B22', muted: '#5C5968', accent: '#5F7650', head: 'Sora', headW: 700, body: 'DM Sans' }
  };
  var LIST = [['name', 'address'],
    ['Ms Amara Okafor', '12 Mill Lane, Leeds LS1 4AB'], ['Mr Daniel Kim', '48 Harbour Road, Bristol BS1 5TT'], ['Dr Fatima Al-Sayed', '3 Orchard Close, Oxford OX2 6HN'],
    ['Mr George Papadopoulos', '27 Castle Street, Edinburgh EH2 3DN'], ['Ms Hye-jin Park', '9 Station Approach, Reading RG1 1LX'], ['Mr Ibrahim Diallo', '61 Park Avenue, Cardiff CF10 3AT'],
    ['Mrs Julia Nowak', '5 Riverside Walk, York YO1 9SL'], ['Mr Kofi Boateng', '110 High Street, Croydon CR0 1ND'], ['Ms Lucía Hernández', '22 Queen’s Gardens, Brighton BN1 4AR'],
    ['Mr Mohammed Rahman', '7 Chapel Lane, Bradford BD1 5DT'], ['Ms Nadia Petrenko', '34 Victoria Terrace, Newcastle upon Tyne NE1 4ST'], ['Professor Oluwaseun Adeyemi-Williams', 'Flat 4, 18 St Andrew’s Square, Glasgow G1 5PP']];
  var SAMPLE_BODY = 'Write your letter here. Tap this paragraph and type, or paste your own words over it.\n\nThe margins suit a standard business letter. Change the size, the font or the spacing like any other text, and add more paragraphs or a signature below.';

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks"). Dark looks print a band of their colour on light paper; the
     letter itself is always written on paper. ---------- */
  function buildLook(v, env, K, X, lk) {
    var C = env.color, mm = env.print.mm, us = env.size.id === 'letter';
    if (v.accent) lk.accent = v.accent;
    var dark = C.isDark(lk.bg), lux = lk.group === 'luxury';
    var paper = dark ? (lk.foil === 'silver' || lk.foil === 'platinum' ? '#F7F8FA' : '#FBF8F1') : lk.bg;
    var ink = C.ensure(dark ? '#1C1B1F' : lk.ink, paper, 9), muted = C.readable(paper, [C.ensure(dark ? C.mix(lk.bg, '#555555', 0.4) : lk.muted, paper, 4.8), ink]);
    var acc = C.ensure(lk.accent, paper, 3), accText = C.ensure(dark ? C.mix(lk.accent, lk.bg, 0.45) : lk.accent, paper, 4.8), P = lk.foil || acc;
    var band = dark ? (lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg) : null, bandBg = X.under(C, lk);
    var onBand = C.ensure(lk.ink, bandBg, 7), onBandSoft = C.readable(bandBg, [C.ensure(lk.muted, bandBg, 4.8), onBand]), bandAcc = C.ensure(lk.accent, bandBg, 4.8);
    var small = lk.small || lk.body, centre = !lk.left, al = centre ? 'center' : 'left', bk = lk.bodyK || 1;
    var contacts = [v.address, v.phone, v.email, v.site].filter(Boolean);
    var mono = K.initials(v.company, 2) || 'A';

    function dress(W, H, k, isSmall) {
      var L = [], u = mm(1) * k, uo = Math.min(W, H) / 100, ou = Math.min(uo, mm(2.2) * k), inn = dark ? 0 : (X.INNER[lk.orn] || 0) * ou;
      var mx = Math.max(22 * u, inn + 3 * ou), cw = W - 2 * mx, y0, y1, footContacts = centre || dark || isSmall || ['geo', 'swiss', 'enso', 'dot', 'stripes'].indexOf(lk.orn) >= 0;
      var colW = isSmall ? 0.72 : 1;
      if (!dark) {
        var o = X.ornament(env, lk, { x: 0, y: 0, w: W, h: H }, 0, ou, { P: P, acc: acc, ink: ink, bg: paper, compact: true, sparse: true, pw: W, ph: H });
        if (o) L.push(o);
      }
      var headTop = Math.max(14 * u, inn + 2 * ou, lk.orn === 'heavy' ? 13 * ou : 0), headH = dark ? 44 * u * (isSmall ? 0.8 : 1) : 0;
      if (dark) {
        L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: 0, w: W, h: headH, fill: band }));
        var bA = X.art(env, W, H);
        if (lk.orn === 'guilloche') bA.waves(0, headH * 0.18, W, headH * 0.64, P, Math.max(0.8, 0.06 * u), { lines: 6, opacity: 0.22, periods: 14 });
        if (lk.orn === 'deco') { bA.sunburst(W / 2, headH, headH * 0.3, headH * 1.1, 40, P, Math.max(1, 0.1 * u), Math.PI, Math.PI * 2); }
        if (lk.orn === 'dial') bA.rosette(W * 0.86, headH * 0.5, headH * 0.7, P, Math.max(0.7, 0.05 * u), { lobes: 26, copies: 12, opacity: 0.3, steps: 300 });
        if (lk.orn === 'laurel') bA.filigree(6 * u, 5 * u, W - 12 * u, headH - 10 * u, 9 * u, P, Math.max(1, 0.12 * u));
        bA.box(0, headH, W, Math.max(2, 0.7 * u), P);
        bA.box(0, H - 7 * u, W, 7 * u, lk.bg); bA.box(0, H - 7 * u - Math.max(2, 0.5 * u), W, Math.max(2, 0.5 * u), P);
        if (lk.grain) bA.grain(0, 0, W, headH, lk.grain, true);
        L.push(X.layer(env, bA, 'band-ornament', 'Ornament'));
      }
      var hc = dark ? onBand : ink, ha = dark ? bandAcc : accText, hfoil = lk.foil ? X.foilFill(C, lk.foil, dark ? bandBg : paper, 14) : null;
      var items = [];
      if (v.logo) items.push({ h: 14 * u * colW, gap: 2.4 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } });
      else if (lux) items.push({ h: 17 * u * colW, gap: 3 * u, make: function (x, y, w, h) {
        var r = h / 2, cx = centre ? x + w / 2 : x + r, cy = y + r, mA = X.art(env, W, H);
        if (lk.orn === 'crest') mA.shield(cx, cy, h * 0.78, h, P, Math.max(1.2, 0.18 * u), lk.ink);
        else if (lk.orn === 'laurel') mA.laurel(cx, cy + r * 0.05, r * 0.98, P, { leaves: 10, span: 2.2, leaf: r * 0.17 });
        else if (lk.orn === 'deco') mA.fan(cx, cy + r * 0.6, r * 1.1, P, Math.max(1, 0.12 * u), -1, 11);
        else mA.ring(cx, cy, r, P, Math.max(1.2, 0.14 * u), true);
        var crest = lk.orn === 'crest';
        return [X.layer(env, mA, 'mark-ornament', 'Monogram ring'), env.text({ id: 'monogram', name: 'Monogram', text: mono, x: cx - r * 0.8, y: cy - r * (crest ? 0.75 : 0.62), w: r * 1.6, h: r * 1.24, font: crest ? 'Cinzel' : lk.head, weight: lk.headW || 400, size: r * (lk.orn === 'deco' ? 0.62 : 0.72), min: r * 0.3, maxLines: 1, align: 'center', valign: 'middle',
          color: crest ? C.ensure(lk.accent, lk.ink, 4.6) : ha, fill: crest ? X.foilFill(C, lk.foil, lk.ink, 14) : hfoil })];
      } });
      if (!v.logo) items.push({ id: 'company', name: 'Company', text: v.company, font: lk.head, weight: lk.headW || 400, size: (lux ? 4.6 : 6) * u * colW, min: 2.8 * u, maxLines: 2, lineHeight: 1.1, uppercase: !!lk.caps || lux, tracking: lk.caps || lux ? Math.max(0.16, lk.track || 0) : -0.01,
        color: hfoil && dark ? ha : hc, fill: hfoil && dark ? hfoil : null, gap: 1.4 * u, input: 'company' });
      if (v.tagline) items.push({ id: 'tagline', name: 'Line under the name', text: v.tagline, font: lk.body, weight: lk.bodyW || 400, italic: lux || lk.id === 'editorial', size: 2.9 * u * bk * colW, min: 2 * u, maxLines: 2, color: dark ? onBandSoft : muted, input: 'tagline' });
      var hb = dark ? { x: mx, y: 6 * u, w: cw, h: headH - 12 * u } : { x: mx, y: headTop, w: centre || footContacts ? cw * (['geo', 'swiss', 'enso', 'dot', 'stripes'].indexOf(lk.orn) >= 0 ? 0.62 : 1) : cw * 0.58, h: 34 * u * colW };
      var st = K.stack(env, hb, items, { align: al, valign: dark ? 'middle' : 'top', clip: true });
      L = L.concat(st.layers);
      y0 = dark ? headH : st.bottom + 4 * u;
      if (!footContacts && contacts.length) {
        var cs = K.stack(env, { x: mx + cw * 0.6, y: headTop + 0.6 * u, w: cw * 0.4, h: 30 * u }, contacts.map(function (c, i) { return { id: 'contact', name: 'Contact line', text: c, font: lk.body, weight: lk.bodyW || 400, size: 2.6 * u * bk, min: 1.9 * u, maxLines: 2, lineHeight: 1.3, color: muted, gap: 0.5 * u, input: ['address', 'phone', 'email', 'site'][i] }; }), { align: 'right', valign: 'top' });
        L = L.concat(cs.layers);
        y0 = Math.max(y0, cs.bottom + 4 * u);
      }
      if (!dark) { var rA = X.art(env, W, H); if (centre) rA.divider(W / 2, y0, Math.min(cw, 60 * u), P, Math.max(1.4, 0.12 * u), 0.9 * u); else rA.rule(mx, y0, mx + 16 * u, y0, P, Math.max(2, 0.6 * u)); L.push(X.layer(env, rA, 'rule', 'Rule')); }
      /* The foot: the address line (when the head did not carry it) and the small print. */
      y1 = H - Math.max(dark ? 7 * u : 12 * u, inn) - 4 * u;
      var foot = [];
      if (footContacts && contacts.length) foot.push(env.text({ id: 'contact', name: 'Contact line', text: contacts.join('   ·   '), x: mx, y: 0, w: cw, font: small, weight: 400, size: 2.4 * u * (lk.small ? 1 : bk), min: 1.8 * u, maxLines: 2, lineHeight: 1.4, align: al, uppercase: lux && small !== lk.body, tracking: lux ? 0.08 : 0, color: muted, balance: true }));
      if (v.reg && !isSmall) foot.push(env.text({ id: 'reg', name: 'Small print', text: v.reg, x: mx, y: 0, w: cw, font: lk.body, weight: 400, size: 2.1 * u * bk, min: 1.7 * u, maxLines: 2, align: al, color: muted }));
      foot.forEach(function (l, i) { if (i) l.y = foot[i - 1].y + foot[i - 1].h + 0.8 * u; });
      if (foot.length) { env.place(foot, { x: mx, y: 0, w: cw, h: y1 }, 'bottom'); L = L.concat(foot); y1 = foot[0].y - 4 * u; }
      return { layers: L.filter(Boolean), x: mx, w: cw, y0: y0, y1: y1, u: u };
    }

    var W = env.W, H = env.H, page = env.page(paper), D = dress(W, H, 1), u = D.u, vals = {}, L = [];
    if (v.watermark) {
      var wd = Math.min(W, H) * 0.56;
      if (v.logo) { var wl = K.logo(env, v.logo, { x: (W - wd) / 2, y: (H - wd) / 2, w: wd, h: wd }, { align: 'center', id: 'watermark', name: 'Watermark' }); wl.opacity = 0.07; L.push(wl); }
      else { var wA = new X.Art(wd, wd, env.random); wA.rosette(wd / 2, wd / 2, wd * 0.44, dark ? lk.bg : acc, Math.max(1, wd * 0.0015), { lobes: 24, copies: 12, steps: 320 }); L.push(env.svg({ id: 'watermark', name: 'Watermark', x: (W - wd) / 2, y: H * 0.56 - wd / 2, w: wd, h: wd, opacity: 0.08, markup: wA.markup() })); }
    }
    L = L.concat(D.layers);
    var body = [
      v.date ? { id: 'date', name: 'Date', text: env.date.format(v.date, 'D MMMM YYYY'), font: lk.body, weight: lk.bodyW || 400, size: 3.8 * u * bk, min: 3 * u, maxLines: 1, color: ink, gap: 8 * u } : null,
      v.toName ? { id: 'to-name', name: 'Recipient', text: v.toName, font: lk.body, weight: 700, size: 3.8 * u * bk, min: 2.8 * u, maxLines: 1, color: ink, gap: 0.8 * u, field: 'name', w: D.w * 0.6 } : null,
      v.toAddress ? { id: 'to-address', name: 'Recipient’s address', text: v.toAddress, font: lk.body, weight: lk.bodyW || 400, size: 3.8 * u * bk, min: 2.8 * u, maxLines: 4, lineHeight: 1.4, color: ink, gap: 0, field: 'address', fallback: true, w: D.w * 0.5 } : null,
      v.toName || v.toAddress ? { h: 9 * u, make: function () { return null; } } : null,
      { id: 'greeting', name: 'Greeting', text: 'Dear ' + (v.toName || 'reader') + ',', font: lk.body, weight: lk.bodyW || 400, size: 3.8 * u * bk, min: 2.8 * u, maxLines: 1, color: ink, gap: 5 * u, w: D.w * 0.8 },
      { id: 'body', name: 'Your letter', text: SAMPLE_BODY, font: lk.body, weight: lk.bodyW || 400, size: 3.8 * u * bk, min: 3.1 * u, maxLines: 14, lineHeight: 1.55, color: C.ensure(C.mix(ink, paper, 0.38), paper, 4.6), gap: 7 * u, w: Math.min(D.w, 150 * u) },
      { id: 'closing', name: 'Closing', text: 'Yours sincerely,', font: lk.body, weight: lk.bodyW || 400, size: 3.8 * u * bk, min: 2.8 * u, maxLines: 1, color: ink }
    ];
    var st = K.stack(env, { x: D.x, y: D.y0 + 14 * u, w: D.w, h: D.y1 - D.y0 - 20 * u }, body, { align: 'left', valign: 'top', values: vals });
    st.layers.forEach(function (l) { if (l.id === 'greeting' && v.toName) { l.text = 'Dear {{name}},'; l.overflow = 'shrink'; l.minSize = Math.round(l.size * 0.7); } });
    page.layers = L.concat(st.layers);
    page.values = vals;
    var pages = [page];
    if (v.slip) {
      var sw = us ? 215.9 : 210, sh = us ? 93.1 : 99, sp = env.page(paper, { w: K.px(sw), h: K.px(sh), print: { paper: 'slip', w: sw, h: sh, dpi: 300 } });
      var SD = dress(sp.width, sp.height, 0.62, true);
      var wcy = SD.y0 + mm(3), wch = Math.max(mm(9), SD.y1 - wcy);
      var wc = env.text({ id: 'compliments', name: 'With compliments', text: 'With compliments', x: SD.x, y: wcy, w: SD.w, h: wch, font: lk.name || lk.head, weight: lk.nameW || 400, italic: !!lk.nameI, size: mm(6.4), min: mm(3),
        maxLines: 1, align: al, valign: 'middle', color: accText });
      sp.layers = SD.layers.concat([wc]);
      pages.push(sp);
    }
    if (v.envelope) {
      var ew = us ? 241.3 : 220, eh = us ? 104.8 : 110, ep = env.page(paper, { w: K.px(ew), h: K.px(eh), print: { paper: us ? 'envelope-10' : 'envelope-dl', w: ew, h: eh, dpi: 300 } });
      var EW = ep.width, EH = ep.height, ev = {}, m1 = mm(1);
      var ret = K.stack(env, { x: 12 * m1, y: 11 * m1, w: EW * 0.42, h: 30 * m1 }, [
        v.logo ? { h: 9 * m1, gap: 1.6 * m1, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: 'left' }); } }
          : { id: 'company', name: 'Company', text: v.company, font: lk.head, weight: lk.headW || 400, size: 3.4 * m1, min: 2.4 * m1, maxLines: 2, uppercase: !!lk.caps || lux, tracking: lk.caps || lux ? 0.16 : 0, color: accText, gap: 1 * m1 },
        v.address ? { id: 'return', name: 'Return address', text: v.address, font: lk.body, weight: lk.bodyW || 400, size: 2.6 * m1 * bk, min: 2 * m1, maxLines: 3, lineHeight: 1.3, color: muted } : null
      ], { align: 'left', valign: 'top' });
      var to = K.stack(env, { x: EW * 0.4, y: EH * 0.44, w: EW * 0.5, h: EH * 0.44 }, [
        { id: 'to-name', name: 'Recipient', text: v.toName || 'Recipient’s name', font: lk.body, weight: 700, size: 4.4 * m1 * bk, min: 3 * m1, maxLines: 2, color: ink, gap: 1 * m1, field: 'name' },
        { id: 'to-address', name: 'Recipient’s address', text: v.toAddress || 'Street, town and postcode', font: lk.body, weight: lk.bodyW || 400, size: 4.1 * m1 * bk, min: 2.8 * m1, maxLines: 4, lineHeight: 1.4, color: ink, field: 'address', fallback: true }
      ], { align: 'left', valign: 'top', values: ev });
      ep.layers = ret.layers.concat(to.layers, env.print.cutMarks({ name: 'Stamp guide', id: 'stamp-guide', outlines: [{ x: EW - 34 * m1, y: 10 * m1, w: 22 * m1, h: 26 * m1 }] }));
      var eA = X.art(env, EW, EH);
      if (dark) { eA.box(0, EH - 4 * m1, EW, 4 * m1, lk.bg); eA.box(0, EH - 4.4 * m1, EW, 0.4 * m1, P); } else eA.rule(12 * m1, EH - 8 * m1, EW - 12 * m1, EH - 8 * m1, P, Math.max(1.4, 0.12 * m1));
      ep.layers.unshift(X.layer(env, eA, 'envelope-ornament', 'Ornament'));
      ep.values = ev;
      pages.push(ep);
    }
    return { name: 'Letterhead — ' + v.company, pages: pages };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). Each is one drawing function that dresses a letter
     and, smaller, the compliment slip, and says where the clear paper is; envelope() gives the matching envelope. ---------- */
  var MODERN = [
    { id: 'billboard', name: 'Billboard', tags: ['bold', 'minimal'], hint: 'Your name across the full width, high on the page.' },
    { id: 'wordmark', name: 'Wordmark', tags: ['bold', 'colourful'], hint: 'Your name standing in a band of colour at the foot.' },
    { id: 'spine', name: 'Spine', tags: ['bold', 'dark'], hint: 'Your name reads up a tall column on the left.' },
    { id: 'initial', name: 'Giant letter', tags: ['bold', 'elegant'], hint: 'Your first letter, too big for the top corner.' },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Fine lines, with every detail in its own labelled cell.' },
    { id: 'blocks', name: 'Colour blocks', tags: ['colourful', 'bold'], hint: 'Three flat colours in uneven blocks across the top.' },
    { id: 'footnote', name: 'Footnote', tags: ['bold', 'minimal', 'playful'], hint: 'A star by your name, and your details as the footnote.' },
    { id: 'horizon', name: 'Horizon', tags: ['colourful', 'elegant'], hint: 'A round of colour rising from the foot of the page.' },
    { id: 'echo', name: 'Echo', tags: ['elegant', 'dark'], hint: 'Fine lines ripple out from your first letter on a dark band.' },
    { id: 'haze', name: 'Haze', tags: ['colourful', 'elegant'], hint: 'Soft colour at the top that melts into white paper.' },
    { id: 'contour', name: 'Contour', tags: ['elegant', 'classic'], hint: 'A strip of map lines down the right edge.' },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'One row of cut shapes, dealt from your business name.' },
    { id: 'accordion', name: 'Accordion', tags: ['colourful', 'playful'], hint: 'Folds of one colour at the foot, a detail on each.' },
    { id: 'slant', name: 'Slant', tags: ['bold', 'colourful'], hint: 'A sloping block of colour with your name on the edge.' },
    { id: 'corners', name: 'Four corners', tags: ['minimal', 'elegant'], hint: 'One small detail in each corner and a quiet page.' }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { initial: { featured: 1 }, wordmark: { featured: 2 }, horizon: { featured: 3 }, spine: { featured: 4 }, ledger: { featured: 5 }, haze: { featured: 6 },
    classic: { tags: ['classic', 'elegant'] }, modern: { tags: ['minimal', 'classic'] }, bold: { tags: ['bold', 'classic'] }, minimal: { tags: ['minimal'] }, side: { tags: ['colourful', 'classic'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], C = env.color, us = env.size.id === 'letter', p = Object.assign({}, def.pal), head = def.f, mm1 = env.print.mm(1);
    if (v.accent) p.a = v.accent;
    var small = { 'League Gothic': 'Barlow', Fraunces: 'Figtree', 'Instrument Serif': 'Jost' }[head] || head, word = v.company || 'Company';
    var first = D.firstLetter(word, 'A');
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function shade(i, n) { return i < n / 2 ? C.mix('#FFFFFF', p.a, 0.18 + 0.82 * i / (n / 2)) : C.mix(p.a, p.ink, (i - n / 2) / (n / 2) * 0.62); }

    /* What every design draws with, for a page of W x H px; u is a millimetre, k the scale of display type. */
    function kit(W, H, slip) {
      var u = mm1, m = slip ? 10 * u : 18 * u, G = { W: W, H: H, u: u, slip: slip, m: m, R: W - m, B: H - (slip ? 9 : 14) * u, w: W - 2 * m, vals: {} }, P = G.P = new D.Side(env, K, G.vals, W, H);
      G.sm = function (id, name, text, color, o) { return Object.assign({ id: id, name: name, text: text, font: small, weight: 500, size: 2.85 * u, min: 2 * u, lines: 1, lh: 1.32, color: color, input: id, gap: 1.75 * u }, o); };
      G.det = function (color, o) { return [['address', 'Address'], ['phone', 'Phone'], ['email', 'Email'], ['site', 'Website']].filter(function (r) { return v[r[0]]; }).map(function (r) { return G.sm(r[0], r[1], v[r[0]], color, Object.assign({ lines: 2, comma: r[0] === 'address', even: 1 }, o)); }); };
      /* The details side by side, at one size. */
      G.cols = function (items, o) {
        var n = items.length, gap = 5 * u, h = 0, s = 1e9, at;
        if (!n) return { top: o.top != null ? o.top : o.base, base: o.top != null ? o.top : o.base };
        /* The address is the long one: it gets the widest column. */
        var parts = items.map(function (it) { return it.id === 'address' && n > 1 ? 1.35 : 1; }), sum = parts.reduce(function (a, b) { return a + b; }, 0), x = o.x;
        items.forEach(function (it, i) { it.x = x; it.w = (o.w - gap * (n - 1)) * parts[i] / sum; x += it.w + gap; s = Math.min(s, P.size(it).size); });
        items.forEach(function (it) { it.size = s; it.min = s * 0.98; h = Math.max(h, P.size(it).h); });
        at = o.top != null ? o.top : o.base - h;
        items.forEach(function (it) { P.t(Object.assign({}, it, { top: at })); });
        return { top: at, base: at + h };
      };
      G.logo = function (x, y, w, h, al, va) { P.push(K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al || 'left', valign: va || 'top' })); };
      /* The business name at reading size, or the logo in its place, with the line under it. */
      G.brand = function (o) {
        var lh = o.logoH || (slip ? 10 : 15) * u, items = [v.logo ? { space: 0.01 } : Object.assign({ id: 'company', name: 'Company', text: word, font: head, weight: 700, size: (slip ? 5 : 7.4) * u, min: 3 * u, lines: 2, lh: 1.06, tr: -0.015, color: o.color, gap: 2.4 * u, input: 'company' }, o.spec), v.tagline ? G.sm('tagline', 'Line under the name', v.tagline, o.soft || o.color, Object.assign({ lines: 2, size: 3 * u }, o.tag)) : null];
        if (v.logo) G.logo(o.x, o.top, o.w, lh, o.al);
        return P.stack(items, { x: o.x, w: o.w, al: o.al, top: o.top + (v.logo ? lh + 3 * u : 0), h: o.h && o.h - (v.logo ? lh + 3 * u : 0) });
      };
      /* Small print along the foot. Returns the y the letter must stay above. */
      G.reg = function (o) {
        if (!v.reg || slip) return o.base;
        var r = P.t({ id: 'reg', name: 'Small print', text: v.reg, font: small, weight: 400, size: 2.15 * u, min: 1.7 * u, lines: 2, lh: 1.35, x: o.x, w: o.w, al: o.al, base: o.base, color: o.color, input: 'reg' });
        return r.top - 3 * u;
      };
      /* The largest size of a display line in a box, then the line itself. */
      G.big = function (o) { var s = P.big(o), z = P.size(Object.assign({}, o, { size: s, min: s })), c = z.m.cap * s; return { s: s, h: z.h, cap: c, over: P.over(z, o.upper), put: function (at) { return P.t(Object.assign({}, o, { size: s, min: s, max: null }, at)); } }; };
      return G;
    }

    var DRAW = {
      billboard: function (G) {
        var P = G.P, u = G.u, ac = C.ensure(p.a, '#FFFFFF', 4.6), x0 = G.m * 0.62;
        var b = G.big({ id: 'company', name: 'Company', text: word, font: head, weight: 800, lh: 0.84, tr: -0.042, color: ac, x: x0, w: G.W - x0 * 2, h: (G.slip ? 28 : 84) * u, lines: 2, input: 'company' }), r = b.put({ top: Math.max((G.slip ? 5 : 9) * u, b.over.up + (G.slip ? 4 : 6) * u) });
        var y = r.base + Math.max(b.cap * 0.24, b.over.dn + 3 * u) + (G.slip ? 5 : 9) * u, lw = G.w * (G.slip ? 0.34 : 0.24), x1 = G.m + G.w * (G.slip ? 0.42 : 0.31);
        if (v.logo) G.logo(x0, y, lw, 12 * u);
        var a = P.stack([v.tagline ? G.sm('tagline', 'Line under the name', v.tagline, p.ink, { weight: 700, lines: 3, gap: 4 * u }) : null].concat(G.det(p.ink, { lines: 3 })), { x: x0, w: lw, top: y + (v.logo ? 16 * u : 0), h: G.slip ? G.B - y - (v.logo ? 16 * u : 0) : 0 });
        return { x: x1, w: G.R - x1, y0: y, y1: G.reg({ x: x1, w: G.R - x1, base: G.B, color: '#5C5C5C' }), a: a };
      },
      wordmark: function (G) {
        var P = G.P, u = G.u, bh = (G.slip ? 34 : 66) * u, ink = on(p.a, [p.ink]), low = v.company ? word.toLowerCase() : word, x0 = G.m * 0.7;
        var b = G.big({ id: 'company', name: 'Company', text: low, font: head, weight: 800, lh: 0.82, tr: -0.055, color: ink, x: x0, w: G.W - 2 * x0, h: bh * (/[gjpqy]/.test(low) ? 0.56 : 0.66), lines: 2, input: 'company' });
        P.rect(0, G.H - bh, G.W, bh, p.a, { name: 'Colour band' });
        b.put({ base: G.H - Math.max(b.over.dn + (G.slip ? 4 : 7) * u, bh * 0.16) });
        var y = G.slip ? 9 * u : 15 * u, lh = v.logo ? (G.slip ? 13 : 17) * u : 0;
        if (v.logo) G.logo(x0, y, 40 * u, lh - 4 * u);
        var a = G.cols([v.tagline ? G.sm('tagline', 'Line under the name', v.tagline, p.ink, { weight: 700, lines: 3 }) : null].filter(Boolean).concat(G.det(p.ink, { lines: 3 })), { x: x0, w: G.W - 2 * x0, top: y + lh });
        return { x: x0, w: G.W - 2 * x0, y0: a.base + 4 * u, y1: G.reg({ x: x0, w: G.W - 2 * x0, base: G.H - bh - 5 * u, color: '#55564E' }) };
      },
      spine: function (G) {
        var P = G.P, u = G.u, bw = (G.slip ? 34 : 46) * u, ac = C.ensure(p.a, p.bg, 4.6);
        P.rect(0, 0, bw, G.H, p.bg, { id: 'band', name: 'Column' });
        var pad = (G.slip ? 6 : 9) * u, b = G.big({ id: 'company', name: 'Company', text: word, font: head, weight: 400, upper: true, lh: 0.88, color: ac, w: G.H - 2 * pad - (G.slip ? 0 : 20 * u), h: bw - 2 * pad, lines: 2, input: 'company', max: bw * 1.4 });
        P.turn({ id: 'company', name: 'Company', text: word, font: head, weight: 400, upper: true, lh: 0.88, color: ac, size: b.s, min: b.s, lines: 2, input: 'company' }, { x: (bw - b.h) / 2, y: pad, w: b.h, h: G.H - 2 * pad });
        var x = bw + (G.slip ? 9 : 14) * u, w = G.R - x, y = (G.slip ? 9 : 16) * u, lh = v.logo ? 16 * u : 0;
        if (v.logo) G.logo(x, y, 40 * u, 12 * u);
        var it = G.det(p.bg, { lines: 3 }), half = it.slice(0, 2), rest = it.slice(2), cw = w * 0.47;
        var a = P.stack([v.tagline ? G.sm('tagline', 'Line under the name', v.tagline, p.bg, { weight: 700, lines: 2, gap: 3 * u, w: w }) : null].concat(half), { x: x, w: cw, top: y + lh }), c = rest.length ? P.stack(rest, { x: x + w - cw, w: cw, base: a.base }) : a;
        return { x: x, w: w, y0: Math.max(a.base, c.base) + 4 * u, y1: G.reg({ x: x, w: w, base: G.B, color: '#55605A' }) };
      },
      initial: function (G) {
        var P = G.P, u = G.u, ac = C.ensure(p.a, '#FFFFFF', 3), cap = (G.slip ? 74 : 104) * u, g = D.glyphBox(first, head, 700, cap), x0 = Math.max(G.W - g.w * 0.86, G.W * 0.52);
        if (D.marked(first)) { x0 = G.W * 0.58; P.wholeGlyph(first, { x: x0, y: 8 * u, w: G.W - x0 - 10 * u, h: cap * 0.8 - 12 * u }, { font: head, weight: 700, color: ac }); }
        else P.glyph(first, { font: head, weight: 700, capH: cap, x: x0, y: -cap * 0.2, color: ac });
        var a = G.brand({ x: G.m, w: x0 - G.m - 8 * u, top: (G.slip ? 10 : 18) * u, color: p.ink, spec: { weight: 600 } });
        var y1 = (G.slip ? 74 * 0.8 : 104 * 0.8) * u, c;
        if (G.slip) { P.stack(G.det(p.ink), { x: G.m, w: x0 - G.m - 8 * u, base: G.B, h: G.B - a.base - 14 * u }); return { x: G.m, w: x0 - G.m - 8 * u, y0: a.base + 2 * u, y1: a.base + 14 * u, tight: 1 }; }
        c = P.stack(G.det(p.ink), { x: G.m, w: x0 - G.m - 8 * u, base: y1, h: y1 - a.base - 6 * u });
        return { x: G.m, w: G.w, y0: c.base + 2 * u, y1: G.reg({ x: G.m, w: G.w, base: G.B, color: '#6B5650' }) };
      },
      ledger: function (G) {
        var P = G.P, u = G.u, t = Math.max(2, 0.18 * u), ink = p.ink, lab = '#5E6862', y1 = (G.slip ? 30 : 44) * u, rh = (G.slip ? 17 : 19) * u, it = G.det(ink, { lines: 3 }), n = it.length;
        G.brand({ x: G.m, w: G.w, top: (G.slip ? 9 : 14) * u, h: y1 - (G.slip ? 13 : 19) * u, color: C.ensure(p.a, '#FFFFFF', 4.6), soft: lab, spec: { weight: 500, size: (G.slip ? 7 : 11) * u, tr: -0.035, lines: 1 }, logoH: (G.slip ? 8 : 12) * u });
        P.rule(0, y1, G.W, ink, t);
        if (n) P.rule(0, y1 + rh, G.W, ink, t);
        var parts = it.map(function (q) { return q.id === 'address' && n > 1 ? 1.5 : 1; }), sum = parts.reduce(function (a, b) { return a + b; }, 0), x = G.m;
        it.forEach(function (q, i) {
          var cw = (G.W - G.m) * parts[i] / sum;
          if (i) P.vrule(x, y1, rh, ink, t);
          var xx = x + (i ? 3 * u : 0), ww = Math.min(cw - (i ? 5 : 3) * u, G.R + 6 * u - xx);
          P.t({ id: 'label', name: 'Label', text: { address: 'At', phone: 'Tel', email: 'Mail', site: 'Web' }[q.id], font: 'Geist Mono', weight: 400, size: 2.2 * u, min: 1.8 * u, x: xx, w: ww, top: y1 + 3 * u, color: lab });
          P.t(Object.assign({}, q, { size: 2.6 * u, min: 1.75 * u, x: xx, w: ww, top: y1 + 7.6 * u, lh: 1.25 }));
          x += cw;
        });
        var yb = G.H - (G.slip ? 0 : 20 * u);
        if (!G.slip && v.reg) { P.rule(0, yb, G.W, ink, t); G.reg({ x: G.m, w: G.w, base: yb + 9 * u, color: lab }); }
        return { x: G.m, w: G.w, y0: y1 + (n ? rh : 0), y1: G.slip ? G.B : yb - 4 * u };
      },
      blocks: function (G) {
        var P = G.P, u = G.u, h = (G.slip ? 46 : 64) * u, x1 = G.W * 0.62, y1 = h * 0.62, ia = on(p.a, ['#FFFFFF']), ic = on(p.c, [p.ink]);
        P.rect(0, 0, x1, h, p.a, { name: 'Main block' });
        P.rect(x1, 0, G.W - x1, y1, p.bg, { name: 'Pale block' });
        P.rect(x1, y1, G.W - x1, h - y1, p.c, { name: 'Side block' });
        var b = { id: 'company', name: 'Company', text: word, font: head, weight: 700, size: (G.slip ? 11 : 16) * u, min: 4 * u, lines: 2, lh: 0.98, tr: -0.03, color: ia, input: 'company' };
        if (v.logo) G.logo(G.m, 9 * u, x1 - G.m - 8 * u, (G.slip ? 10 : 16) * u);
        P.stack([b], { x: G.m, w: x1 - G.m - 6 * u, base: h - 8 * u, h: h - (v.logo ? (G.slip ? 30 : 38) : 16) * u });
        P.stack(G.det(on(p.bg), { size: 2.7 * u }), { x: x1 + 6 * u, w: G.W - x1 - 12 * u, top: (G.slip ? 6 : 9) * u, h: y1 - (G.slip ? 10 : 15) * u });
        if (v.tagline) P.t(G.sm('tagline', 'Line under the name', v.tagline, ic, { weight: 700, x: x1 + 6 * u, w: G.W - x1 - 12 * u, mid: y1 + (h - y1) / 2, lines: 2, size: 3 * u }));
        return { x: G.m, w: G.w, y0: h, y1: G.reg({ x: G.m, w: G.w, base: G.B, color: '#5B5870' }) };
      },
      footnote: function (G) {
        var P = G.P, u = G.u, ac = C.ensure(p.a, '#FFFFFF', 3), r = (G.slip ? 34 : 58) * u, cx = G.W - r * 0.5, cy = G.H - r * 0.52, bar = r * 0.36, arms = '';
        for (var i = 0; i < 3; i++) arms += '<rect x="' + (cx - bar / 2) + '" y="' + (cy - r) + '" width="' + bar + '" height="' + 2 * r + '" fill="' + ac + '" transform="rotate(' + i * 60 + ' ' + cx + ' ' + cy + ')"/>';
        P.draw('star', 'Star', cx - r, cy - r, 2 * r, 2 * r, arms);
        var a = G.brand({ x: G.m, w: G.w * 0.8, top: (G.slip ? 10 : 18) * u, color: p.ink, spec: { size: (G.slip ? 6.4 : 10) * u, weight: 800, lh: 1, tr: -0.03 }, tag: { weight: 500 } });
        var fx = G.m, sx = fx + 5 * u, w = G.W - r * 1.6 - sx, s = 1.6 * u, by = G.reg({ x: sx, w: w, base: G.B, color: '#5C5C5C' });
        var c = P.stack(G.det(p.ink, { size: 2.7 * u }), { x: sx, w: w, base: by, h: (G.slip ? 34 : 40) * u });
        if (G.det(p.ink).length) { P.rule(fx, c.top - 5 * u, 30 * u, p.ink, 0.25 * u); var q = ''; for (i = 0; i < 3; i++) q += '<rect x="' + (fx + s - s * 0.18) + '" y="' + (c.top + s * 0.62 - s) + '" width="' + s * 0.36 + '" height="' + 2 * s + '" fill="' + ac + '" transform="rotate(' + i * 60 + ' ' + (fx + s) + ' ' + (c.top + s * 0.62) + ')"/>'; P.draw('star-small', 'Small star', fx - 0.2 * u, c.top - s, 2.6 * s, 3.4 * s, q); }
        return { x: G.m, w: G.w, y0: a.base + 2 * u, y1: Math.min(c.top - 9 * u, G.slip ? 1e9 : cy - r - 2 * u), slipW: G.W - r * 1.7 - G.m };
      },
      horizon: function (G) {
        var P = G.P, u = G.u, paper = C.mix(p.bg, '#FFFFFF', 0.62), rise = (G.slip ? 36 : 58) * u, half = G.W * (G.slip ? 0.36 : 0.56), r = (half * half + rise * rise) / (2 * rise), ink = on(p.a, [p.ink]), cx = G.W / 2;
        P.circle(cx, G.H - rise + r, r, p.a, { name: 'Sun' });
        var a = G.brand({ x: G.m, w: G.w, al: 'center', top: (G.slip ? 9 : 19) * u, color: p.ink, spec: { weight: 400, size: (G.slip ? 7.6 : 13) * u, lines: 1, lh: 1 } });
        P.stack(G.det(ink, { size: 2.8 * u }), { x: cx - half * 0.52, w: half * 1.04, al: 'center', base: G.H - (G.slip ? 6 : 17) * u, h: rise - (G.slip ? 13 : 32) * u });
        if (!G.slip && v.reg) P.t({ id: 'reg', name: 'Small print', text: v.reg, font: small, weight: 400, size: 2 * u, min: 1.6 * u, lines: 2, lh: 1.35, x: cx - half * 0.7, w: half * 1.4, al: 'center', base: G.H - 8 * u, color: ink, input: 'reg' });
        return { paper: paper, x: G.m, w: G.w, y0: a.base + 2 * u, y1: G.H - rise - (G.slip ? 1 : 2) * u, al: 'center' };
      },
      echo: function (G) {
        var P = G.P, u = G.u, h = (G.slip ? 44 : 66) * u, ac = C.ensure(p.a, p.bg, 3.2), cx = G.W - (G.slip ? 38 : 48) * u, cap = (G.slip ? 17 : 26) * u;
        P.rect(0, 0, G.W, h, p.bg, { id: 'band', name: 'Dark band' });
        P.echo(first, { font: head, weight: 600, capH: cap, cx: cx, cy: h / 2, color: ac, line: ac, ground: p.bg, rings: G.slip ? 9 : 13, step: 2.5 * u, lw: 0.28 * u });
        /* The rings run off the band: paper covers what falls below it. */
        P.rect(0, h, G.W, 30 * u, '#FFFFFF', { id: 'paper', name: 'Paper' });
        var w = cx - (G.slip ? 30 : 48) * u - G.m, a = G.brand({ x: G.m, w: w, top: (G.slip ? 8 : 14) * u, color: p.ink, soft: ac, h: h * 0.42, spec: { weight: 500, size: (G.slip ? 6 : 8.6) * u }, logoH: (G.slip ? 8 : 12) * u });
        P.stack(G.det(p.ink, { size: 2.7 * u, weight: 400 }), { x: G.m, w: w, base: h - (G.slip ? 7 : 11) * u, h: h - (G.slip ? 7 : 11) * u - a.base - 3 * u });
        return { x: G.m, w: G.w, y0: h, y1: G.reg({ x: G.m, w: G.w, base: G.B, color: '#5A6274' }), ink: p.bg };
      },
      haze: function (G) {
        var P = G.P, u = G.u, h = (G.slip ? 62 : 132) * u, d = '<linearGradient id="melt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.35" stop-color="#FFFFFF" stop-opacity="0.12"/><stop offset="0.72" stop-color="#FFFFFF" stop-opacity="0.72"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient>';
        P.mesh(0, 0, G.W, h, p.bg, [[p.d, 0.1, 0.02, 0.42], [p.a, 0.9, 0.05, 0.46], [p.c, 0.45, 0.42, 0.4], [C.mix(p.a, '#FFFFFF', 0.35), 0.08, 0.72, 0.34]]);
        P.draw('melt', 'Melt to paper', 0, 0, G.W, h + 1, '<rect width="' + G.W + '" height="' + (h + 1) + '" fill="url(#melt)"/>', d);
        var a = G.brand({ x: G.m, w: G.w * 0.86, top: (G.slip ? 10 : 20) * u, color: p.ink, spec: { size: (G.slip ? 9 : 17) * u, weight: 600, tr: -0.035, lh: 1 }, tag: { size: 3.4 * u } });
        var y = G.reg({ x: G.m, w: G.w, base: G.B, color: '#5D5B66' }), c = G.cols(G.det(p.ink), { x: G.m, w: G.w, base: y });
        return { x: G.m, w: G.w, y0: a.base + (G.slip ? 2 : 8) * u, y1: c.top - 5 * u };
      },
      contour: function (G) {
        var P = G.P, u = G.u, sw = (G.slip ? 44 : 50) * u, x = G.W - sw, paper = C.mix(p.bg, '#FFFFFF', 0.6), g = C.ensure(p.a, '#FFFFFF', 4.8), ink = on(g, ['#FFFFFF']), line = C.mix(g, ink, 0.5);
        P.rect(x, 0, sw, G.H, g, { id: 'band', name: 'Strip' });
        P.contours(x, 0, sw, G.H, word, line, 0.2 * u, { nx: 34, levels: 20, hills: 14 });
        var c = G.det(ink, { lines: 3, size: 2.7 * u, weight: 600 }), pad = 6 * u;
        if (c.length) {
          var probe = new D.Side(env, K, {}, G.W, G.H), z = probe.stack(c, { x: x, w: sw - 2 * pad, top: 0, h: G.H * 0.5 }), top = G.H - z.h - (G.slip ? 9 : 15) * u;
          P.rect(x, top - 6 * u, sw, G.H - top + 6 * u, g, { id: 'panel', name: 'Clear strip' });
          P.stack(c, { x: x + pad, w: sw - 2 * pad, top: top, h: G.H * 0.5 });
        }
        var w = x - G.m - 12 * u, a = G.brand({ x: G.m, w: w, top: (G.slip ? 10 : 18) * u, color: p.ink, soft: C.ensure(p.a, paper, 4.6), spec: { weight: 500, size: (G.slip ? 6.6 : 9.6) * u } });
        return { paper: paper, x: G.m, w: w, y0: a.base + 2 * u, y1: G.reg({ x: G.m, w: w, base: G.B, color: C.ensure('#6A6A58', paper, 4.8) }) };
      },
      tiles: function (G) {
        var P = G.P, u = G.u, n = G.slip ? 9 : 7, s = G.W / n;
        P.tiles(0, 0, n, 1, s, word, [p.a, p.ink, p.c, p.d, p.e]);
        var y = s + (G.slip ? 8 : 11) * u, a = G.brand({ x: G.m, w: G.w * 0.5, top: y, color: p.ink, spec: { size: (G.slip ? 5.6 : 8.4) * u }, tag: {} });
        var c = P.stack(G.det(p.ink, { size: 2.7 * u }), { x: G.m + G.w * 0.6, w: G.w * 0.4, top: y, h: G.slip ? 26 * u : 0 });
        return { x: G.m, w: G.w, y0: Math.max(a.base, c.base) + 1 * u, y1: G.reg({ x: G.m, w: G.w, base: G.B, color: '#5A6072' }) };
      },
      accordion: function (G) {
        var P = G.P, u = G.u, it = G.det(p.ink, { lines: 1, min: 1.8 * u }), n = Math.max(3, it.length), bh = (G.slip ? 8.4 : 12.5) * u, top = G.H - n * bh;
        for (var i = 0; i < n; i++) P.rect(0, top + i * bh, G.W, bh + (i < n - 1 ? 1 : 0), shade(i, n), { id: 'fold', name: 'Fold' });
        it.forEach(function (q, i) { P.t(Object.assign({}, q, { x: G.m, w: G.w, mid: top + (i + 0.5) * bh, size: (G.slip ? 2.9 : 3.5) * u, weight: 600, color: on(shade(i, n), [p.ink, '#FFFFFF']) })); });
        var a = G.brand({ x: G.m, w: G.w, top: (G.slip ? 10 : 18) * u, color: p.ink, soft: C.ensure(p.a, '#FFFFFF', 4.6), spec: { size: (G.slip ? 6.6 : 10.5) * u, weight: 700 } });
        return { x: G.m, w: G.w, y0: a.base + 2 * u, y1: G.reg({ x: G.m, w: G.w, base: top - 5 * u, color: '#56607A' }) };
      },
      slant: function (G) {
        var P = G.P, u = G.u, yl = (G.slip ? 47 : 84) * u, yr = (G.slip ? 14 : 26) * u, ang = Math.atan2(yr - yl, G.W), ink = on(p.a, [p.ink]), deg = ang * 180 / Math.PI;
        P.draw('wedge', 'Sloping block', 0, 0, G.W, yl + 1, '<path d="M0 0H' + G.W + 'V' + yr + 'L0 ' + yl + 'z" fill="' + p.a + '"/>');
        var b = G.big({ id: 'company', name: 'Company', text: word, font: head, weight: 900, upper: true, lh: 0.88, tr: -0.03, color: ink, w: G.w * 0.86, h: yl * 0.4, lines: 2, input: 'company' });
        /* The baseline of the last line runs just above the cut: placed flat round the turning point, then turned. */
        var r = b.put({ x: 0, w: G.w * 0.86, base: 0 }), l = r.l, rad = ang, gap = -(G.slip ? 2.4 : 4) * u, ox = G.m, oy = yl + Math.tan(ang) * G.m;
        var cx = l.x + l.w / 2, cy = l.y + l.h / 2 + gap; l.rotation = Math.round(deg * 100) / 100;
        l.x = ox + cx * Math.cos(rad) - cy * Math.sin(rad) - l.w / 2; l.y = oy + cx * Math.sin(rad) + cy * Math.cos(rad) - l.h / 2;
        if (v.logo) G.logo(G.m, 7 * u, 34 * u, (G.slip ? 8 : 14) * u);
        var cw = G.w * (G.slip ? 0.36 : 0.38), y = (G.slip ? 34 : 62) * u, items = [v.tagline ? G.sm('tagline', 'Line under the name', v.tagline, p.ink, { weight: 800, lines: 2, gap: 2.6 * u }) : null].concat(G.det(p.ink, { size: 2.6 * u }));
        var c = P.stack(items, { x: G.R - cw, w: cw, al: 'right', top: y, h: G.slip ? G.B - y : 40 * u });
        return { x: G.m, w: G.w, y0: Math.max(G.slip ? 0 : c.base, yl) - (G.slip ? 2 : 6) * u, y1: G.reg({ x: G.m, w: G.w, base: G.B, color: '#545D70' }), slipW: G.w * 0.6 };
      },
      corners: function (G) {
        var P = G.P, u = G.u, paper = C.mix(p.bg, '#FFFFFF', 0.45), y = (G.slip ? 10 : 15) * u, hw = G.w * 0.46, s = (G.slip ? 4.4 : 5.4) * u, o = { font: 'Instrument Serif', weight: 400, size: s, min: 2.6 * u, lines: 2, lh: 1.12 }, col = C.ensure(p.a, paper, 4.6), it = G.det(col, Object.assign({}, o, { even: 0 })), pick = function (ids) { return it.filter(function (q) { return ids.indexOf(q.id) >= 0; }); };
        var a = { base: y + s };
        if (v.logo) G.logo(G.m, y, hw, (G.slip ? 9 : 14) * u); else a = P.t(Object.assign({ id: 'company', name: 'Company', text: word, color: col, x: G.m, w: hw, top: y, input: 'company' }, o));
        if (v.tagline) P.t(Object.assign({ id: 'tagline', name: 'Line under the name', text: v.tagline, color: col, x: G.R - hw, w: hw, al: 'right', top: y, input: 'tagline' }, o));
        var rb = G.reg({ x: G.m, w: G.w, base: G.B, al: 'center', color: C.ensure('#6B6A66', paper, 4.8) }) - (v.reg && !G.slip ? 2 * u : 0);
        var l1 = P.stack(pick(['address']), { x: G.m, w: hw, base: rb }), l2 = P.stack(pick(['phone', 'email', 'site']).map(function (q) { q.lines = 1; q.gap = 2.2 * u; return q; }), { x: G.R - hw, w: hw, al: 'right', base: rb });
        return { paper: paper, x: G.m + (G.slip ? 0 : G.w * 0.12), w: G.w * (G.slip ? 1 : 0.76), y0: (v.logo ? y + 14 * u : a.base) + 4 * u, y1: Math.min(l1.top || rb, l2.top || rb) - 6 * u, al: 'center' };
      }
    };

    /* The envelope: the design's picture small on the left edge, the return address, the recipient in the postal window. */
    var EDGE = {
      billboard: function (G) { return 0; },
      wordmark: function (G) { G.P.rect(0, G.H - 14 * G.u, G.W, 14 * G.u, p.a, { id: 'band', name: 'Colour band' }); return 0; },
      spine: function (G) { var u = G.u, w = 24 * u, ac = C.ensure(p.a, p.bg, 4.6), b; G.P.rect(0, 0, w, G.H, p.bg, { id: 'band', name: 'Column' });
        b = G.big({ text: word, font: head, weight: 400, upper: true, lh: 0.88, w: G.H - 12 * u, h: w - 11 * u, lines: 2, color: ac });
        G.P.turn({ id: 'edge-name', name: 'Name on the column', text: word, font: head, weight: 400, upper: true, lh: 0.88, size: b.s, min: b.s, lines: 2, color: ac }, { x: (w - b.h) / 2, y: 6 * u, w: b.h, h: G.H - 12 * u }); return w; },
      initial: function (G) { var u = G.u; G.P.glyph(first, { font: head, weight: 700, capH: 66 * u, x: -7 * u, base: G.H + 13 * u, color: C.ensure(p.a, '#FFFFFF', 3) }); return 0; },
      ledger: function (G) { var t = Math.max(2, 0.18 * G.u); G.P.rule(0, G.H * 0.4, G.W, p.ink, t); G.P.vrule(G.W * 0.38, G.H * 0.4, G.H, p.ink, t); return 0; },
      blocks: function (G) { var w = 22 * G.u; G.P.rect(0, 0, w, G.H * 0.5, p.a); G.P.rect(0, G.H * 0.5, w, G.H * 0.3, p.bg); G.P.rect(0, G.H * 0.8, w, G.H * 0.2, p.c); return w; },
      footnote: function (G) { var r = 26 * G.u, cx = 15 * G.u, cy = G.H - 12 * G.u, q = '', b = r * 0.36; for (var i = 0; i < 3; i++) q += '<rect x="' + (cx - b / 2) + '" y="' + (cy - r) + '" width="' + b + '" height="' + 2 * r + '" fill="' + C.ensure(p.a, '#FFFFFF', 3) + '" transform="rotate(' + i * 60 + ' ' + cx + ' ' + cy + ')"/>'; G.P.draw('star', 'Star', cx - r, cy - r, 2 * r, 2 * r, q); return 0; },
      horizon: function (G) { G.P.circle(30 * G.u, G.H + 22 * G.u, 56 * G.u, p.a, { name: 'Sun' }); return 0; },
      echo: function (G) { var u = G.u, w = 34 * u; G.P.rect(0, 0, w, G.H, p.bg, { id: 'band', name: 'Dark band' }); G.P.echo(first, { font: head, weight: 600, capH: 13 * u, cx: w / 2, cy: G.H / 2, color: C.ensure(p.a, p.bg, 3.2), line: C.ensure(p.a, p.bg, 3.2), ground: p.bg, rings: 4, step: 2.1 * u, lw: 0.25 * u }); return w; },
      haze: function (G) { G.P.mesh(0, 0, G.W, G.H, '#FFFFFF', [[p.d, 0, 0.75, 0.2], [p.a, 0.02, 1.05, 0.24], [p.c, 0.2, 1.1, 0.18]]); return 0; },
      contour: function (G) { var w = 26 * G.u, g = C.ensure(p.a, '#FFFFFF', 4.8); G.P.rect(0, 0, w, G.H, g, { id: 'band', name: 'Strip' }); G.P.contours(0, 0, w, G.H, word, C.mix(g, '#FFFFFF', 0.34), 0.2 * G.u, { nx: 24, levels: 10 }); return w; },
      tiles: function (G) { var s = G.H / 5; G.P.tiles(0, 0, 1, 5, s, word, [p.a, p.ink, p.c, p.d, p.e]); return s; },
      accordion: function (G) { for (var i = 0; i < 4; i++) G.P.rect(i * 5.5 * G.u, 0, 5.5 * G.u + 1, G.H, shade(3 - i, 4), { id: 'fold', name: 'Fold' }); return 22 * G.u; },
      slant: function (G) { var a = 74 * G.u, b = 44 * G.u; G.P.draw('wedge', 'Sloping block', 0, G.H - b, a, b, '<path d="M0 ' + (G.H - b) + 'L' + a + ' ' + G.H + 'H0z" fill="' + p.a + '"/>'); return 0; },
      corners: function () { return 0; }
    };

    function pageOf(W, H, spec, slip) {
      var G = kit(W, H, slip), F = DRAW[env.style](G), pg = env.page(F.paper || '#FFFFFF', spec || undefined);
      return { G: G, F: F, pg: pg };
    }
    var one = pageOf(env.W, env.H, null, false), F = one.F, u = mm1, G = one.G, vals = G.vals, L = [], paper = F.paper || '#FFFFFF', ink = C.ensure(F.ink || p.ink, paper, 9);
    if (v.watermark) {
      if (v.logo) { var ws = 70 * u, wl = K.logo(env, v.logo, { x: F.x + (F.w - ws) / 2, y: (F.y0 + F.y1 - ws) / 2, w: ws, h: ws }, { align: 'center', id: 'watermark', name: 'Watermark' }); wl.opacity = 0.07; L.push(wl); }
      else { var wp = new D.Side(env, K, {}); wp.glyph(first, { id: 'watermark', name: 'Watermark', font: head, weight: 700, capH: 74 * u, cx: F.x + F.w / 2, cy: (F.y0 + F.y1) / 2 + 12 * u, color: C.mix(paper, p.a, 0.09) }); L = L.concat(wp.L); }
    }
    var bs = 3.7 * u, T = function (id, name, text, o) { return Object.assign({ id: id, name: name, text: text, font: small, weight: 400, size: bs, min: 2.8 * u, maxLines: 1, color: ink }, o); };
    var body = [
      v.date ? T('date', 'Date', env.date.format(v.date, 'D MMMM YYYY'), { gap: 7 * u }) : null,
      v.toName ? T('to-name', 'Recipient', v.toName, { weight: 700, gap: 0.8 * u, field: 'name', w: F.w * 0.7 }) : null,
      v.toAddress ? T('to-address', 'Recipient’s address', v.toAddress, { maxLines: 4, lineHeight: 1.4, field: 'address', fallback: true, w: Math.min(F.w * 0.7, 80 * u) }) : null,
      v.toName || v.toAddress ? { h: 8 * u, make: function () { return null; } } : null,
      T('greeting', 'Greeting', 'Dear ' + (v.toName || 'reader') + ',', { gap: 5 * u, w: F.w * 0.9 }),
      T('body', 'Your letter', SAMPLE_BODY, { min: 3 * u, maxLines: 18, lineHeight: 1.55, color: C.ensure(C.mix(ink, paper, 0.3), paper, 4.8), gap: 7 * u, w: Math.min(F.w, 144 * u) }),
      T('closing', 'Closing', 'Yours sincerely,')
    ];
    var y0 = F.y0 + 11 * u, st = K.stack(env, { x: F.x, y: y0, w: F.w, h: F.y1 - y0 }, body, { align: 'left', valign: 'top', values: vals });
    st.layers.forEach(function (l) { if (l.id === 'greeting' && v.toName) { l.text = 'Dear {{name}},'; l.overflow = 'shrink'; l.minSize = Math.round(l.size * 0.7); } });
    one.pg.layers = L.concat(G.P.L, st.layers); one.pg.values = vals;
    var pages = [one.pg];
    if (v.slip) {
      var sw = us ? 215.9 : 210, sh = us ? 93.1 : 99, sl = pageOf(K.px(sw), K.px(sh), { w: K.px(sw), h: K.px(sh), print: { paper: 'slip', w: sw, h: sh, dpi: 300 } }, true), sf = sl.F, wcw = sf.slipW || sf.w;
      sl.G.P.t({ id: 'compliments', name: 'With compliments', text: 'With compliments', font: head === 'League Gothic' ? small : head, weight: head === 'Instrument Serif' ? 400 : 600, size: 6.4 * u, min: 2.6 * u, lines: 1, x: sf.x, w: wcw, al: sf.al, mid: (sf.y0 + sf.y1) / 2, color: C.ensure(p.a, sf.paper || '#FFFFFF', 4.6) });
      sl.pg.layers = sl.G.P.L; pages.push(sl.pg);
    }
    if (v.envelope) {
      var ew = us ? 241.3 : 220, eh = us ? 104.8 : 110, ep = env.page('#FFFFFF', { w: K.px(ew), h: K.px(eh), print: { paper: us ? 'envelope-10' : 'envelope-dl', w: ew, h: eh, dpi: 300 } });
      var E = kit(ep.width, ep.height, true), inset = EDGE[env.style](E), rx = inset + 10 * u, rw = E.W * 0.5 - inset - 10 * u, ry = 10 * u;
      if (v.logo) { E.logo(rx, ry, Math.min(rw, 40 * u), 9 * u); ry += 12 * u; }
      E.P.stack([v.logo ? null : { id: 'company', name: 'Company', text: word, font: head, weight: head === 'Instrument Serif' || head === 'League Gothic' ? 400 : 700, size: (env.style === 'billboard' ? 9 : 4.4) * u, min: 2.6 * u, lines: 2, lh: 1.05, tr: env.style === 'billboard' ? -0.035 : 0, color: C.ensure(env.style === 'spine' ? p.bg : env.style === 'wordmark' ? p.ink : p.a, '#FFFFFF', 4.6), gap: 2.2 * u, input: 'company' },
        v.address ? E.sm('return', 'Return address', v.address, C.ensure(p.bg === '#FFFFFF' || C.luminance(p.ink) > 0.3 ? '#3A3A3A' : p.ink, '#FFFFFF', 7), { lines: 3, size: 2.5 * u, comma: true, input: 'address' }) : null], { x: rx, w: rw, top: ry, h: 22 * u });
      var to = K.stack(env, { x: E.W * 0.42, y: E.H * 0.46, w: E.W * 0.48, h: E.H * 0.4 }, [
        { id: 'to-name', name: 'Recipient', text: v.toName || 'Recipient’s name', font: small, weight: 700, size: 4.3 * u, min: 3 * u, maxLines: 2, color: '#161616', gap: 1 * u, field: 'name' },
        { id: 'to-address', name: 'Recipient’s address', text: v.toAddress || 'Street, town and postcode', font: small, weight: 400, size: 4 * u, min: 2.8 * u, maxLines: 4, lineHeight: 1.4, color: '#161616', field: 'address', fallback: true }
      ], { align: 'left', valign: 'top', values: E.vals });
      ep.layers = E.P.L.concat(to.layers, env.print.cutMarks({ name: 'Stamp guide', id: 'stamp-guide', outlines: [{ x: E.W - 34 * u, y: 10 * u, w: 22 * u, h: 26 * u }] }));
      ep.values = E.vals; pages.push(ep);
    }
    return { name: 'Letterhead — ' + v.company, pages: pages };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'letterhead',
      name: 'Letterhead',
      category: 'Business',
      summary: 'A letterhead with your details, plus a matching compliment slip and envelope front.',
      keywords: ['letterhead', 'letter', 'stationery', 'company paper', 'compliment slip', 'envelope', 'header', 'footer', 'business letter', 'print'],
      sizes: ['a4', 'letter'],
      maxPages: 3,
      inputs: [
        { key: 'company', label: 'Company or name', type: 'text', required: true, max: 50, placeholder: 'Northwind Studio' },
        { key: 'tagline', label: 'Line under the name', type: 'text', max: 60, placeholder: 'Brand and web design' },
        { key: 'address', label: 'Address', type: 'text', max: 100, placeholder: '14 Canal Street, Manchester M1 3HE' },
        { key: 'phone', label: 'Phone', type: 'text', max: 28, placeholder: '+44 20 7946 0101' },
        { key: 'email', label: 'Email', type: 'text', max: 48, placeholder: 'hello@northwind.example' },
        { key: 'site', label: 'Website', type: 'text', max: 48, placeholder: 'northwind.example' },
        { key: 'reg', label: 'Small print', type: 'text', max: 110, placeholder: 'Registered in England and Wales, company number 01234567' },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'toName', label: 'Recipient', type: 'text', max: 50, placeholder: 'Ms Amara Okafor' },
        { key: 'toAddress', label: 'Recipient’s address', type: 'text', max: 110, placeholder: '12 Mill Lane, Leeds LS1 4AB' },
        { key: 'date', label: 'Date', type: 'date', today: true },
        { key: 'watermark', label: 'Watermark', type: 'toggle', default: false },
        { key: 'slip', label: 'Compliment slip', type: 'toggle', default: false },
        { key: 'envelope', label: 'Envelope front', type: 'toggle', default: false },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'classic', name: 'Classic', hint: 'A centred serif name between fine double rules.' }, { id: 'modern', name: 'Modern', hint: 'Name on the left, contacts on the right, a short colour rule.' },
        { id: 'bold', name: 'Bold band', hint: 'A full-width colour band across the head and foot.' }, { id: 'minimal', name: 'Minimal', hint: 'A small accent mark and plenty of white.' }, { id: 'side', name: 'Side bar', hint: 'A colour bar down the left edge.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { company: 'Northwind Studio', tagline: 'Brand and web design', address: '14 Canal Street, Manchester M1 3HE', phone: '+44 20 7946 0101', email: 'hello@northwind.example', site: 'northwind.example',
        reg: 'Registered in England and Wales, company number 01234567', toName: 'Ms Amara Okafor', toAddress: '12 Mill Lane, Leeds LS1 4AB', date: '2026-11-12', watermark: false, slip: false, envelope: false },
        styles: MODERN.reduce(function (o, m) { o[m.id] = MD.words(m.id, ['company', 'tagline', 'address', 'phone', 'email', 'site']); return o; }, {}) },
      ui: K.many('letterhead', LIST, { toName: 0, toAddress: 1 }),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var C = env.color, mm = env.print.mm, style = env.style, us = env.size.id === 'letter';
        var T = Object.assign({}, S[style] || S.classic);
        if (v.accent) T.accent = v.accent;
        var ink = T.ink, muted = T.muted, acc = C.ensure(T.accent, '#FFFFFF', 4.5), on = C.readable(acc, ['#FFFFFF', ink]), bk = T.bodyK || 1;
        var contacts = [v.address, v.phone, v.email, v.site].filter(Boolean);

        /* Header and footer for a page of W × H px at scale k; returns the layers and the clear area between them. */
        function dress(W, H, k, small) {
          var L = [], u = mm(1) * k, mx = (style === 'side' ? 30 : 22) * u, rx = 22 * u, top = 14 * u, y0, y1 = H - 14 * u;
          function name(al, col, size) {
            return v.logo ? { h: 15 * u, gap: 2 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } }
              : { id: 'company', name: 'Company', text: v.company, font: T.head, weight: T.headW, size: (size || 6.4) * u, min: 3.2 * u, maxLines: 2, lineHeight: 1.08, uppercase: !!T.caps, tracking: T.caps ? 0.12 : -0.01, color: col || ink, gap: 1.2 * u, input: 'company' };
          }
          function tag(col) { return v.tagline ? { id: 'tagline', name: 'Line under the name', text: v.tagline, font: T.body, weight: 400, italic: style === 'classic', size: 3 * u * bk, min: 2.2 * u, maxLines: 2, color: col || muted, input: 'tagline' } : null; }
          function lines(col, size) { return contacts.map(function (c, i) { return { id: 'contact', name: 'Contact line', text: c, font: T.body, weight: 400, size: (size || 2.75) * u * bk, min: 2 * u, maxLines: 2, lineHeight: 1.3, color: col || muted, gap: 0.5 * u, input: ['address', 'phone', 'email', 'site'][i] }; }); }
          function oneLine(x, y, w, al, col) { return contacts.length ? env.text({ id: 'contact', name: 'Contact line', text: contacts.join('  ·  '), x: x, y: y, w: w, font: T.body, weight: 400, size: 2.75 * u * bk, min: 1.9 * u, maxLines: 2, lineHeight: 1.35, align: al, color: col || muted, balance: true }) : null; }
          function reg(x, y, w, al) { return v.reg && !small ? env.text({ id: 'reg', name: 'Small print', text: v.reg, x: x, y: y, w: w, font: T.body, weight: 400, size: 2.2 * u * bk, min: 1.8 * u, maxLines: 2, align: al, color: muted }) : null; }
          var cw = W - mx - rx, st, a, b2;
          if (style === 'classic') {
            st = K.stack(env, { x: mx, y: top, w: cw, h: 26 * u }, [name('center'), tag()], { align: 'center', valign: 'top' });
            L = L.concat(st.layers);
            y0 = st.bottom + 5 * u;
            L.push(env.line({ id: 'rule', name: 'Rule', x: mx, y: y0, w: cw, width: Math.max(2, 0.3 * u), color: acc }), env.line({ id: 'rule', name: 'Rule', x: mx, y: y0 + 1 * u, w: cw, width: Math.max(1, 0.1 * u), color: acc }));
            y0 += 1 * u;
            b2 = reg(mx, 0, cw, 'center'); a = oneLine(mx, 0, cw, 'center');
            env.place([a, b2].filter(Boolean).map(function (l, i, arr) { if (i) l.y = arr[0].y + arr[0].h + 0.8 * u; return l; }), { x: mx, y: 0, w: cw, h: y1 }, 'bottom');
            if (a) { L.push(env.line({ id: 'rule', name: 'Rule', x: W / 2 - 12 * u, y: a.y - 3.2 * u, w: 24 * u, width: Math.max(1, 0.12 * u), color: acc })); y1 = a.y - 3.2 * u; }
            L.push(a, b2);
          } else if (style === 'modern') {
            st = K.stack(env, { x: mx, y: top, w: cw * 0.56, h: 28 * u }, [name('left'), tag()], { align: 'left', valign: 'top' });
            a = K.stack(env, { x: mx + cw * 0.6, y: top + 0.6 * u, w: cw * 0.4, h: 30 * u }, lines(), { align: 'right', valign: 'top' });
            L = L.concat(st.layers, a.layers);
            y0 = Math.max(st.bottom, a.bottom) + 5 * u;
            L.push(env.rect({ id: 'rule', name: 'Accent line', x: mx, y: y0, w: 16 * u, h: 0.8 * u, fill: acc }));
            b2 = reg(mx, 0, cw, 'left');
            if (b2) { env.place([b2], { x: mx, y: 0, w: cw, h: y1 }, 'bottom'); L.push(b2); y1 = b2.y - 3 * u; }
          } else if (style === 'bold') {
            var bh = 36 * u;
            L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: 0, w: W, h: bh, fill: acc }));
            L = L.concat(K.stack(env, { x: mx, y: 7 * u, w: cw * 0.56, h: bh - 14 * u }, [name('left', on, 7), tag(on)], { align: 'left', valign: 'middle' }).layers);
            L = L.concat(K.stack(env, { x: mx + cw * 0.6, y: 7 * u, w: cw * 0.4, h: bh - 14 * u }, lines(on, 2.6), { align: 'right', valign: 'middle' }).layers);
            y0 = bh;
            L.push(env.rect({ id: 'strip', name: 'Colour strip', x: 0, y: H - 5 * u, w: W, h: 5 * u, fill: acc }));
            b2 = reg(mx, 0, cw, 'left');
            y1 = H - 10 * u;
            if (b2) { env.place([b2], { x: mx, y: 0, w: cw, h: y1 }, 'bottom'); L.push(b2); y1 = b2.y - 3 * u; }
          } else if (style === 'minimal') {
            L.push(env.rect({ id: 'mark', name: 'Accent mark', x: mx, y: top, w: 7 * u, h: 1 * u, fill: acc }));
            st = K.stack(env, { x: mx, y: top + 4 * u, w: cw, h: 24 * u }, [name('left', ink, 4.6), tag()], { align: 'left', valign: 'top' });
            L = L.concat(st.layers);
            y0 = st.bottom + 2 * u;
            b2 = reg(mx, 0, cw, 'left'); a = oneLine(mx, 0, cw, 'left');
            env.place([a, b2].filter(Boolean).map(function (l, i, arr) { if (i) l.y = arr[0].y + arr[0].h + 0.8 * u; return l; }), { x: mx, y: 0, w: cw, h: y1 }, 'bottom');
            L.push(a, b2);
            if (a || b2) y1 = (a || b2).y - 4 * u;
          } else {
            L.push(env.rect({ id: 'bar', name: 'Side bar', x: 0, y: 0, w: 14 * u, h: H, fill: acc }));
            st = K.stack(env, { x: mx, y: top, w: cw, h: 26 * u }, [name('left', ink, 6), tag(acc)], { align: 'left', valign: 'top' });
            L = L.concat(st.layers);
            y0 = st.bottom + 3 * u;
            a = K.stack(env, { x: mx, y: 0, w: cw, h: y1 }, (small ? [] : lines()).concat(v.reg && !small ? [{ id: 'reg', name: 'Small print', text: v.reg, font: T.body, weight: 400, size: 2.2 * u * bk, min: 1.8 * u, maxLines: 2, color: muted, gap: 0 }] : []), { align: 'left', valign: 'bottom' });
            if (small) { b2 = oneLine(mx, 0, cw, 'left'); if (b2) { env.place([b2], { x: mx, y: 0, w: cw, h: y1 }, 'bottom'); L.push(b2); y1 = b2.y - 3 * u; } }
            L = L.concat(a.layers);
            if (a.layers.length) y1 = a.top - 4 * u;
          }
          return { layers: L.filter(Boolean), x: mx, w: cw, y0: y0, y1: y1, u: u };
        }

        var W = env.W, H = env.H, page = env.page('#FFFFFF'), D = dress(W, H, 1), u = D.u, vals = {}, L = [];
        if (v.watermark) {
          var wd = Math.min(W, H) * 0.56;
          if (v.logo) { var wl = K.logo(env, v.logo, { x: (W - wd) / 2, y: (H - wd) / 2, w: wd, h: wd }, { align: 'center', id: 'watermark', name: 'Watermark' }); wl.opacity = 0.07; L.push(wl); }
          else L.push(env.svg({ id: 'watermark', name: 'Watermark', x: (W - wd) / 2, y: H * 0.58 - wd / 2, w: wd, h: wd, opacity: 0.06,
            markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="none" stroke="' + acc + '" stroke-width="2"/><circle cx="50" cy="50" r="41" fill="none" stroke="' + acc + '" stroke-width="0.8"/><circle cx="50" cy="50" r="27" fill="none" stroke="' + acc + '" stroke-width="5"/><circle cx="50" cy="50" r="9" fill="' + acc + '"/></svg>' }));
        }
        L = L.concat(D.layers);
        var body = [
          v.date ? { id: 'date', name: 'Date', text: env.date.format(v.date, 'D MMMM YYYY'), font: T.body, weight: 400, size: 3.9 * u * bk, min: 3 * u, maxLines: 1, color: ink, gap: 8 * u } : null,
          v.toName ? { id: 'to-name', name: 'Recipient', text: v.toName, font: T.body, weight: 700, size: 3.9 * u * bk, min: 2.8 * u, maxLines: 1, color: ink, gap: 0.8 * u, field: 'name', w: D.w * 0.6 } : null,
          v.toAddress ? { id: 'to-address', name: 'Recipient’s address', text: v.toAddress, font: T.body, weight: 400, size: 3.9 * u * bk, min: 2.8 * u, maxLines: 4, lineHeight: 1.4, color: ink, gap: 0, field: 'address', fallback: true, w: D.w * 0.5 } : null,
          v.toName || v.toAddress ? { h: 9 * u, make: function () { return null; } } : null,
          { id: 'greeting', name: 'Greeting', text: 'Dear ' + (v.toName || 'reader') + ',', font: T.body, weight: 400, size: 3.9 * u * bk, min: 2.8 * u, maxLines: 1, color: ink, gap: 5 * u, w: D.w * 0.8 },
          { id: 'body', name: 'Your letter', text: SAMPLE_BODY, font: T.body, weight: 400, size: 3.9 * u * bk, min: 3.2 * u, maxLines: 14, lineHeight: 1.55, color: C.ensure('#737780', '#FFFFFF', 4.6), gap: 7 * u, w: Math.min(D.w, 150 * u) },
          { id: 'closing', name: 'Closing', text: 'Yours sincerely,', font: T.body, weight: 400, size: 3.9 * u * bk, min: 2.8 * u, maxLines: 1, color: ink }
        ];
        var st = K.stack(env, { x: D.x, y: D.y0 + 14 * u, w: D.w, h: D.y1 - D.y0 - 20 * u }, body, { align: 'left', valign: 'top', values: vals });
        st.layers.forEach(function (l) { if (l.id === 'greeting' && v.toName) { l.text = 'Dear {{name}},'; l.overflow = 'shrink'; l.minSize = Math.round(l.size * 0.7); } });
        page.layers = L.concat(st.layers);
        page.values = vals;
        var pages = [page];

        if (v.slip) {
          var sw = us ? 215.9 : 210, sh = us ? 93.1 : 99, sp = env.page('#FFFFFF', { w: K.px(sw), h: K.px(sh), print: { paper: 'slip', w: sw, h: sh, dpi: 300 } });
          var SD = dress(sp.width, sp.height, 0.72, true);
          var wc = env.text({ id: 'compliments', name: 'With compliments', text: 'With compliments', x: SD.x, y: SD.y0, w: SD.w, h: Math.max(mm(8), SD.y1 - SD.y0), font: T.head, weight: T.caps ? 700 : T.headW, italic: style === 'classic', size: mm(5.4), min: mm(3),
            maxLines: 1, align: style === 'classic' ? 'center' : 'left', valign: 'middle', color: acc });
          sp.layers = SD.layers.concat([wc]);
          pages.push(sp);
        }
        if (v.envelope) {
          var ew = us ? 241.3 : 220, eh = us ? 104.8 : 110, ep = env.page('#FFFFFF', { w: K.px(ew), h: K.px(eh), print: { paper: us ? 'envelope-10' : 'envelope-dl', w: ew, h: eh, dpi: 300 } });
          var EW = ep.width, EH = ep.height, ev = {}, m1 = mm(1);
          var ret = K.stack(env, { x: 12 * m1, y: 11 * m1, w: EW * 0.42, h: 30 * m1 }, [
            v.logo ? { h: 9 * m1, gap: 1.6 * m1, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: 'left' }); } }
              : { id: 'company', name: 'Company', text: v.company, font: T.head, weight: T.headW, size: 3.6 * m1, min: 2.4 * m1, maxLines: 2, uppercase: !!T.caps, tracking: T.caps ? 0.12 : 0, color: acc, gap: 1 * m1 },
            v.address ? { id: 'return', name: 'Return address', text: v.address, font: T.body, weight: 400, size: 2.6 * m1 * bk, min: 2 * m1, maxLines: 3, lineHeight: 1.3, color: muted } : null
          ], { align: 'left', valign: 'top' });
          var to = K.stack(env, { x: EW * 0.4, y: EH * 0.44, w: EW * 0.5, h: EH * 0.44 }, [
            { id: 'to-name', name: 'Recipient', text: v.toName || 'Recipient’s name', font: T.body, weight: 700, size: 4.4 * m1 * bk, min: 3 * m1, maxLines: 2, color: ink, gap: 1 * m1, field: 'name' },
            { id: 'to-address', name: 'Recipient’s address', text: v.toAddress || 'Street, town and postcode', font: T.body, weight: 400, size: 4.1 * m1 * bk, min: 2.8 * m1, maxLines: 4, lineHeight: 1.4, color: ink, field: 'address', fallback: true }
          ], { align: 'left', valign: 'top', values: ev });
          ep.layers = ret.layers.concat(to.layers, env.print.cutMarks({ name: 'Stamp guide', id: 'stamp-guide', outlines: [{ x: EW - 34 * m1, y: 10 * m1, w: 22 * m1, h: 26 * m1 }] }));
          if (style === 'bold' || style === 'side') ep.layers.unshift(env.rect({ id: 'bar', name: 'Colour strip', x: 0, y: EH - 4 * m1, w: EW, h: 4 * m1, fill: acc }));
          ep.values = ev;
          pages.push(ep);
        }
        return { name: 'Letterhead — ' + v.company, pages: pages };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
