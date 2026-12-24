/* Quick maker: business cards. Front and back as two pages with 3 mm (0.125 in) bleed and crop marks, an optional QR
   contact card, and print sheets that register when printed on both sides. Name, role, phone and email are fields. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    minimal: { bg: '#FFFFFF', ink: '#15171C', muted: '#555B66', accent: '#2450D8', head: 'Inter Tight', headW: 700, body: 'Inter', back: 'accent' },
    split: { bg: '#FFFFFF', ink: '#14232B', muted: '#4C5A62', accent: '#0F4C5C', head: 'Plus Jakarta Sans', headW: 700, body: 'Plus Jakarta Sans', back: 'accent' },
    monogram: { bg: '#F7F3EC', ink: '#2B2622', muted: '#5E554C', accent: '#8A5A2B', head: 'Playfair Display', headW: 700, body: 'Lato', back: 'ink' },
    photo: { bg: '#FFFFFF', ink: '#1B1B1F', muted: '#56565E', accent: '#C63D28', head: 'DM Sans', headW: 700, body: 'DM Sans', back: 'ink' },
    centred: { bg: '#FFFFFF', ink: '#23262B', muted: '#5A5F66', accent: '#5F7650', head: 'Cormorant Garamond', headW: 700, nameK: 1.28, body: 'Jost', roleCaps: true, back: 'accent' },
    dark: { bg: '#16171C', ink: '#F3EFE7', muted: '#C4BFB4', accent: '#D2AB62', head: 'Sora', headW: 600, nameK: 0.94, body: 'Inter', back: 'bg' },
    stripe: { bg: '#FFFFFF', ink: '#191B22', muted: '#565A66', accent: '#F2B441', head: 'Archivo', headW: 700, body: 'Archivo', roleCaps: true, back: 'accent' },
    qr: { bg: '#FFFFFF', ink: '#101114', muted: '#54575F', accent: '#1E8E6A', head: 'Space Grotesk', headW: 700, body: 'Space Grotesk', back: 'ink' }
  };
  var LIST = [['name', 'role', 'phone', 'email', 'qr'],
    ['Priya Nair', 'Founder', '+44 20 7946 0101', 'priya@northwind.example', 'https://northwind.example/priya'], ['Daniel Okoye', 'Head of Design', '+44 20 7946 0102', 'daniel@northwind.example', 'https://northwind.example/daniel'],
    ['Hannah Schmidt', 'Operations Manager', '+44 20 7946 0103', 'hannah@northwind.example', 'https://northwind.example/hannah'], ['Rafael Costa', 'Account Director', '+44 20 7946 0104', 'rafael@northwind.example', 'https://northwind.example/rafael'],
    ['Aiko Sato', 'Senior Engineer', '+44 20 7946 0105', 'aiko@northwind.example', 'https://northwind.example/aiko'], ['Omar Haddad', 'Sales Lead', '+44 20 7946 0106', 'omar@northwind.example', 'https://northwind.example/omar'],
    ['Grace Mwangi', 'Finance Manager', '+44 20 7946 0107', 'grace@northwind.example', 'https://northwind.example/grace'], ['Lukas Novak', 'Product Manager', '+44 20 7946 0108', 'lukas@northwind.example', 'https://northwind.example/lukas'],
    ['Chloé Laurent', 'Marketing Manager', '+44 20 7946 0109', 'chloe@northwind.example', 'https://northwind.example/chloe'], ['Arjun Mehta', 'Customer Success', '+44 20 7946 0110', 'arjun@northwind.example', 'https://northwind.example/arjun'],
    ['Sinéad O’Connor-Fitzgerald', 'Chief Technology Officer', '+44 20 7946 0111', 'sinead@northwind.example', 'https://northwind.example/sinead'], ['Bo Li', 'Intern', '+44 20 7946 0112', 'bo@northwind.example', 'https://northwind.example/bo']];
  /* What the code holds: the contact card, the website, or nothing. Pure, so tests can assert it. */
  function payload(v, kit) {
    v = v || {};
    if (v.qr === 'none') return '';
    if (v.qr === 'site') return kit.link(v.site);
    return kit.vcard(v);
  }

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks"): front with the person, back with the house's mark ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color, mm = env.print.mm;
    if (v.accent) lk.accent = v.accent;
    var b = mm(env.size.id === 'card-us' ? 3.175 : 3), tw = W - 2 * b, th = H - 2 * b, T = { x: b, y: b, w: tw, h: th };
    var u = Math.min(tw, th) / 100, wide = tw > th * 1.2, bg = X.under(C, lk), dark = C.isDark(bg);
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc;
    var foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null, small = lk.small || lk.body, lux = lk.group === 'luxury';
    var code = payload(v, K), left = !!lk.left || (wide && !lux && !lk.airy), al = left ? 'left' : 'center';
    var safe = Math.max(mm(5), ((X.INNER[lk.orn] || 0) + 3) * u), inner = { x: b + safe, y: b + safe, w: tw - 2 * safe, h: th - 2 * safe };
    if (lk.orn === 'band-left') { inner.x += 4 * u; inner.w -= 4 * u; }
    var mono = K.initials(v.company || v.name, v.company ? 2 : 2) || 'A';

    function front(vals) {
      var L = [X.ornament(env, lk, T, b, u, { P: P, acc: acc, ink: ink, bg: bg, compact: true })];
      var top = [
        v.logo ? { h: mm(7), fixed: true, gap: mm(1), make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } }
          : v.company ? { id: 'company', name: 'Company', text: v.company, font: small, weight: 500, size: mm(1.9), min: mm(1.6), maxLines: 2, uppercase: true, tracking: 0.26, color: accText, input: 'company' } : null
      ];
      var mid = [
        { id: 'name', name: 'Name', text: v.name, font: lk.name || lk.head, weight: lk.nameW || 400, italic: !!lk.nameI, size: mm(4.6 * (lk.nameK ? Math.min(1.25, lk.nameK) : 1)), min: mm(2.7), maxLines: 2, lineHeight: 1.1,
          color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: mm(1), field: 'name', input: 'name' },
        v.role ? { id: 'role', name: 'Role', text: v.role, font: small, weight: 500, size: mm(1.95), min: mm(1.6), maxLines: 2, uppercase: true, tracking: 0.2, color: muted, field: 'role', fallback: true, input: 'role' } : null
      ];
      var rows = [['phone', 'Phone', v.phone, 1], ['email', 'Email', v.email, 1], ['site', 'Website', v.site, 0], ['address', 'Address', v.address, 0]].filter(function (r) { return r[2]; });
      var bottom = rows.map(function (r) {
        return { id: r[0], name: r[1], text: r[2], font: lk.body, weight: lk.bodyW || 400, size: mm(2.15 * (lk.bodyK || 1)), min: mm(1.75), maxLines: r[0] === 'address' ? 2 : 1, balance: r[0] === 'address', lineHeight: 1.3, color: r[0] === 'address' ? muted : ink, gap: mm(0.35), field: r[3] ? r[0] : null, fallback: true, input: r[0] };
      });
      if (wide && left && rows.length) {
        /* Name on the left, contacts stacked on the right: the classic two-column card. */
        L = L.concat(K.column(env, { x: inner.x, y: inner.y, w: inner.w * 0.54, h: inner.h }, 'left', { top: top, bottom: mid }, vals, mm(1.5)));
        L = L.concat(K.column(env, { x: inner.x + inner.w * 0.58, y: inner.y, w: inner.w * 0.42, h: inner.h }, 'right', { bottom: bottom }, vals, mm(1.5)));
      } else {
        mid.push({ h: mm(0.4), fixed: true, gap: mm(0.6), make: function (x, y, w) {
          var dA = X.art(env), rw = Math.min(w, mm(14)), cx = left ? x + rw / 2 : x + w / 2;
          if (left) dA.rule(x, y + mm(1), x + mm(8), y + mm(1), P, Math.max(2, mm(0.18)));
          else dA.divider(cx, y + mm(1), rw, P, Math.max(1.4, mm(0.08)), mm(0.55));
          return X.layer(env, dA, 'rule', 'Rule');
        } }, { h: mm(1.4), fixed: true, make: function () { return null; } });
        L = L.concat(K.column(env, inner, al, { top: top, mid: mid, bottom: bottom }, vals, mm(1.6)));
      }
      return { layers: L, mark: dark ? '#FFFFFF' : '#1A1A1A', bg: X.background(lk) };
    }
    function back(vals) {
      /* Dark and luxury looks keep their ground; the others turn to their colour. */
      var same = dark || lux || ['kraft', 'zen', 'botanical'].indexOf(lk.id) >= 0 || lk.bg2, bbg = same ? bg : C.ensure(lk.accent, '#FFFFFF', 4.8);
      var bink = same ? ink : C.readable(bbg, ['#FFFFFF', lk.ink]), bsoft = C.readable(bbg, [same ? muted : C.mix(bink, bbg, 0.22), bink]);
      var bP = same ? P : bink, bfoil = same && lk.foil ? X.foilFill(C, lk.foil, bbg, 14) : null;
      var L = [env.rect({ id: 'back-bg', name: 'Background', x: 0, y: 0, w: W, h: H, fill: same && lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : bbg })];
      var A = X.art(env), hasQr = !!code;
      var cw = hasQr && wide ? inner.w - Math.min(inner.h * 0.9, mm(24)) - mm(4) : inner.w;
      var r = Math.min(cw, inner.h) * (hasQr && !wide ? 0.24 : 0.34), cx = inner.x + cw / 2, cy = inner.y + (hasQr && !wide ? inner.h * 0.24 : inner.h * 0.42);
      if (same && lux) {
        var o = lk.orn, thin = Math.max(1.2, mm(0.1));
        if (o === 'guilloche') A.waves(-b, cy - r * 1.3, W + 2 * b, r * 2.6, bP, Math.max(0.8, mm(0.05)), { lines: 7, opacity: 0.35 });
        if (o === 'dial' || o === 'guilloche' || o === 'engraved') A.rosette(cx, cy, r * 1.05, bP, Math.max(0.7, mm(0.05)), { lobes: 22, copies: 11, opacity: 0.55, steps: 300 });
        if (o === 'dial') A.sunburst(cx, cy, r * 1.2, r * 1.5, 96, bP, Math.max(0.6, mm(0.04)));
        if (o === 'deco') { A.sunburst(cx, cy, r * 1.1, r * 2.4, 48, bP, Math.max(0.8, mm(0.06))); A.circle(cx, cy, r * 1.02, bP, thin); }
        if (o === 'double' || o === 'hairline-double' || o === 'marble') A.ring(cx, cy, r, bP, thin * 1.4, true);
        if (o === 'laurel') A.laurel(cx, cy - r * 0.05, r * 1.08, bP, { leaves: 11, span: 2.2, leaf: r * 0.17 });
        if (o === 'crest') A.shield(cx, cy, r * 1.5, r * 1.8, bP, thin * 1.6, C.mix(lk.ink, '#000000', 0.1));
        if (o === 'marble') A.marble(-b, -b, W + 2 * b, H + 2 * b, '#9A9792', u * 0.5, 6);
        if (o === 'hairline') A.rule(cx - r * 0.5, cy + r * 0.75, cx + r * 0.5, cy + r * 0.75, bink, thin);
        if (o !== 'hairline' && o !== 'marble') A.frame(b + 3.4 * u, b + 3.4 * u, tw - 6.8 * u, th - 6.8 * u, bP, thin);
        if (lk.grain) A.grain(0, 0, W, H, lk.grain, C.isDark(bbg));
      } else if (!same && ['geo', 'blobs', 'stripes', 'swiss', 'wave', 'leaves', 'botanical'].indexOf(lk.orn) >= 0) {
        A.circle(W * 0.92, H * 0.1, Math.min(W, H) * 0.32, bink, 0, { opacity: 0.12 });
        A.circle(W * 0.06, H * 0.96, Math.min(W, H) * 0.22, bink, 0, { opacity: 0.08 });
      } else if (same) {
        L.push(X.ornament(env, lk, T, b, u, { P: P, acc: acc, ink: ink, bg: bg, compact: true }));
      }
      L.push(X.layer(env, A, 'back-ornament', 'Ornament'));
      var crest = lux && lk.orn === 'crest';
      var markFont = lk.orn === 'crest' ? 'Cinzel' : lk.head, markCol = crest ? C.ensure(lk.accent, lk.ink, 4.6) : same ? accText : bink;
      var markFill = crest ? X.foilFill(C, lk.foil, lk.ink, 14) : bfoil;
      var markBox = { x: cx - r * 0.78, y: cy - r * (crest ? 0.62 : 0.6), w: r * 1.56, h: r * 1.2 };
      var words = [];
      if (v.logo) L.push(K.logo(env, v.logo, { x: cx - r, y: cy - r * 0.7, w: r * 2, h: r * 1.4 }, { align: 'center' }));
      else L.push(env.text({ id: 'monogram', name: 'Monogram', text: mono, x: markBox.x, y: markBox.y, w: markBox.w, h: markBox.h, font: markFont, weight: lk.headW || 400, italic: false,
        size: r * (lk.orn === 'hairline' ? 0.7 : 0.62), min: r * 0.3, maxLines: 1, align: 'center', valign: 'middle', tracking: 0.04, color: markCol, fill: markFill }));
      var below = cy + r * (lk.orn === 'deco' ? 1.3 : lk.orn === 'laurel' ? 1.15 : crest ? 1.05 : 1.12);
      if (v.company) words.push({ id: 'back-company', name: 'Company', text: v.company, font: small, weight: 500, size: mm(2.1), min: mm(1.6), maxLines: 2, uppercase: true, tracking: 0.28, color: same ? (foil ? accText : ink) : bink, gap: mm(0.8), input: 'company' });
      if (v.tagline) words.push({ id: 'tagline', name: 'Line', text: v.tagline, font: lk.body, weight: lk.bodyW || 400, italic: lux, size: mm(2.1), min: mm(1.7), maxLines: 2, lineHeight: 1.3, color: bsoft, input: 'tagline' });
      var wb = { x: inner.x, y: below, w: cw, h: Math.max(mm(3), inner.y + inner.h - below - (hasQr && !wide ? Math.min(inner.w * 0.5, mm(17)) + mm(2) : 0)) };
      L = L.concat(K.stack(env, wb, words, { align: 'center', valign: 'top', values: vals, clip: true }).layers);
      if (hasQr) {
        var q = wide ? Math.min(inner.h * 0.9, mm(24)) : Math.min(inner.w * 0.5, mm(17)), qx = wide ? inner.x + inner.w - q : inner.x + (inner.w - q) / 2, qy = wide ? inner.y + (inner.h - q) / 2 : inner.y + inner.h - q;
        L = L.concat(K.qrTile(env, code, qx, qy, q, { key: 'qr' }));
        vals.qr = code;
      }
      return { layers: L, mark: C.isDark(bbg) ? '#FFFFFF' : '#1A1A1A', bg: same ? X.background(lk) : bbg };
    }
    var fv = {}, bv = {}, F = front(fv), B = back(bv);
    var p1 = env.page(F.bg), p2 = env.page(B.bg);
    p1.layers = F.layers.filter(Boolean).concat(K.trimMarks(env, b, { color: F.mark, guides: v.guides, safe: mm(3) }));
    p2.layers = B.layers.filter(Boolean).concat(K.trimMarks(env, b, { color: B.mark, guides: v.guides, safe: mm(3), id: 'crop-marks' }));
    p1.values = fv; p2.values = bv;
    var pages = [p1, p2];
    if (v.paper === 'a4' || v.paper === 'letter') {
      [[F, fv, false], [B, bv, true]].forEach(function (side) {
        var src = [env.rect({ id: 'card-bg', name: 'Card', x: 0, y: 0, w: W, h: H, fill: typeof side[0].bg === 'string' ? side[0].bg : { type: 'linear', angle: 160, colors: side[0].bg.colors } })].concat(side[0].layers.filter(Boolean).filter(function (l) { return l.id !== 'back-bg'; }));
        var pg = K.sheet(env, { paper: v.paper, trim: { w: tw, h: th }, bleed: b, back: side[2], duplex: true, title: 'Business cards', draw: function (x, y, i) { return K.copy(src, x, y, i + 1); } });
        pg.values = side[1];
        pages.push(pg);
      });
    }
    return { name: 'Business card — ' + v.name, pages: pages };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs") ----------
     Each is one idea, drawn on both sides. pal: the ground, the ink, a (the colour the person can change) and others.
     sample: its own invented business, so the picker shows twenty businesses and not one business twenty times. */
  /* Palette, typeface and sample words of each come from the family list in modern.js. */
  var MODERN = [
    { id: 'billboard', name: 'Billboard', tags: ['bold', 'minimal'], hint: 'Your name as large as the card allows, standing on the bottom edge.' },
    { id: 'initial', name: 'Giant letter', tags: ['bold', 'elegant'], hint: 'The first letter of your business, taller than the card.' },
    { id: 'spine', name: 'Spine', tags: ['bold', 'dark'], hint: 'Your name turned on its side, like the spine of a book.' },
    { id: 'exhibit', name: 'Exhibit', tags: ['photo', 'minimal'], hint: 'A photo to every edge with a small caption, like a print on a gallery wall.' },
    { id: 'blocks', name: 'Colour blocks', tags: ['colourful', 'bold'], hint: 'Three flat colours in uneven blocks, one job each.' },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Every detail in its own labelled cell on a fine grid.' },
    { id: 'footnote', name: 'Footnote', tags: ['bold', 'minimal', 'playful'], hint: 'One oversized star, and you are the footnote it points to.' },
    { id: 'horizon', name: 'Horizon', tags: ['colourful', 'elegant'], hint: 'A single round of colour rising from the bottom edge.' },
    { id: 'repeat', name: 'Repeat', tags: ['bold', 'colourful'], hint: 'Your name printed again and again, once in the light.' },
    { id: 'echo', name: 'Echo', tags: ['elegant', 'dark'], hint: 'Fine lines that ripple out from your first letter.' },
    { id: 'haze', name: 'Haze', tags: ['colourful', 'elegant'], hint: 'Soft pools of colour behind crisp type.' },
    { id: 'wordmark', name: 'Wordmark', tags: ['bold', 'minimal'], hint: 'Your business name in lower case, edge to edge.' },
    { id: 'admit', name: 'Admit one', tags: ['playful', 'colourful'], hint: 'A ticket with a tear-off stub and two punched edges.' },
    { id: 'codefirst', name: 'Code first', tags: ['bold', 'dark'], hint: 'The code fills one side of the card, ready to scan.' },
    { id: 'slant', name: 'Slant', tags: ['bold', 'colourful'], hint: 'Two colours cut on a slope, with the name riding the edge.' },
    { id: 'accordion', name: 'Accordion', tags: ['colourful', 'playful'], hint: 'Folds of one colour from light to deep, a detail on each.' },
    { id: 'contour', name: 'Contour', tags: ['elegant', 'classic'], hint: 'Height lines from a map, drawn from your business name.' },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'A pattern of cut shapes that is different for every business name.' },
    { id: 'rollcall', name: 'Roll call', tags: ['bold', 'minimal'], hint: 'Every detail at the same large size, line under line.' },
    { id: 'corners', name: 'Four corners', tags: ['minimal', 'elegant'], hint: 'One small word in each corner and a lot of quiet between.' },
    { id: 'overprint', name: 'Overprint', tags: ['colourful', 'playful'], hint: 'Two giant initials in two inks, darker where they cross.' }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });

  /* The best six, in the order the picker leads with, and the filter words of this maker's own older designs. */
  var META = { initial: { featured: 1 }, blocks: { featured: 2 }, wordmark: { featured: 3 }, echo: { featured: 4 }, exhibit: { featured: 5 }, haze: { featured: 6 },
    minimal: { tags: ['minimal', 'classic'] }, split: { tags: ['bold', 'classic'] }, monogram: { tags: ['elegant', 'classic'] }, photo: { tags: ['photo', 'classic'] }, centred: { tags: ['elegant', 'classic', 'minimal'] },
    dark: { tags: ['dark', 'elegant'] }, stripe: { tags: ['colourful', 'classic'] }, qr: { tags: ['bold', 'minimal'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], W = env.W, H = env.H, C = env.color, mm = env.print.mm, b = mm(env.size.id === 'card-us' ? 3.175 : 3);
    var p = Object.assign({}, def.pal), T = { x: b, y: b, w: W - 2 * b, h: H - 2 * b }, m = mm(5);
    if (v.accent) p.a = v.accent;
    var I = { x: b + m, y: b + m, w: T.w - 2 * m, h: T.h - 2 * m }, wide = T.w > T.h * 1.2, tall = T.h > T.w * 1.2, R = I.x + I.w, Bt = I.y + I.h;
    var code = payload(v, K), word = v.company || v.name, head = def.f, cut = Math.max(2, mm(0.18));
    var first = D.firstLetter(word, 'A');
    var cap = v.qr === 'site' ? 'Visit the website' : 'Save my contact';
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function side(vals) { return new D.Side(env, K, vals); }
    /* The small type of a card: 7 to 8 pt, the way a printed card sets it. */
    function sm(id, name, text, color, o) { return Object.assign({ id: id, name: name, text: text, font: o && o.f || head, weight: 500, size: mm(2.55), min: mm(1.85), lines: 1, lh: 1.32, color: color, input: id, gap: mm(1.45) }, o); }
    function contact(color, o) {
      return [['phone', 'Phone', 1], ['email', 'Email', 1], ['site', 'Website', 0], ['address', 'Address', 0]].filter(function (r) { return v[r[0]]; }).map(function (r) {
        return sm(r[0], r[1], v[r[0]], color, Object.assign({ lines: r[0] === 'address' ? 2 : 1, comma: r[0] === 'address', field: r[2] ? r[0] : null, even: 1, min: mm(1.7) }, o));
      });
    }
    function nameOf(o) { return Object.assign({ id: 'name', name: 'Name', text: v.name, font: head, weight: 700, size: mm(5), min: mm(2.6), lines: 2, lh: 1.08, field: 'name', input: 'name', gap: mm(1.6) }, o); }
    function role(color, o) { return v.role ? sm('role', 'Role', v.role, color, Object.assign({ lines: 2, field: 'role' }, o)) : null; }
    /* The logo when there is one, else the business name. anchor: top or base. */
    function brand(P, o) {
      if (v.logo) {
        var lh = o.logoH || mm(8), y = o.top != null ? o.top : o.base != null ? o.base - lh : o.mid - lh / 2;
        P.push(K.logo(env, v.logo, { x: o.al === 'center' ? o.x + (o.w - Math.min(o.w, mm(30))) / 2 : o.x, y: y, w: Math.min(o.w, mm(30)), h: lh }, { align: o.al === 'center' ? 'center' : 'left', valign: o.base != null ? 'bottom' : 'top' }));
        return { top: y, base: y + lh, h: lh };
      }
      return v.company ? P.t(sm('company', 'Company', v.company, o.color, Object.assign({ weight: 600, lines: 2 }, o))) : { top: o.top, base: o.top != null ? o.top : o.base, h: 0, none: true };
    }
    /* A back's code with its caption under it. Returns the left edge and top it takes. */
    function codeAt(P, x, y, q, bg, fg, o) {
      if (!code) return;
      o = o || {};
      P.qr(code, x, y, q, { bg: bg, fg: fg });
      P.vals.qr = code;
      if (o.caption !== false) P.t({ id: 'qr-caption', name: 'Code caption', text: cap, font: o.f || head, weight: 500, size: mm(2.1), min: mm(1.6), x: x, w: q, top: y + q + mm(1.7), al: o.al, color: o.color || on(bg), flush: true });
    }
    var Q = wide ? mm(24) : mm(tall ? 25 : 24);

    var DRAW = {
      billboard: [function (P) {
        var ac = C.ensure(p.a, p.bg, 4.6), hN = T.h * (wide ? 0.6 : tall ? 0.5 : 0.54), wN = T.x + T.w - I.x - mm(2.6);
        var bt = brand(P, { x: I.x, w: I.w * (wide ? 0.44 : 1), top: I.y, color: p.ink }), dn = (bt.none ? 0 : bt.h + mm(3.4));
        var spec = nameOf({ x: I.x, w: wN, weight: 800, lh: 0.86, tr: -0.038, color: ac, h: hN, lines: 3 }), s = P.big(spec);
        /* The name stands just inside the cut, its tails too, and leaves the details room to be read. */
        var r, ov, need = wide ? mm(14) : mm(20), i = 0;
        do { r = P.size(Object.assign({}, spec, { size: s, min: s })); ov = P.over(r); if (T.h - Math.max(mm(3.4), ov.dn + mm(2)) - r.h - Math.max(mm(3.4), ov.up + mm(1.6)) - (I.y - T.y) >= need) break; s *= 0.96; } while (i++ < 20);
        var n = P.t(Object.assign({}, spec, { size: s, min: s, base: T.y + T.h - Math.max(mm(3.4), ov.dn + mm(2)) }));
        var room = n.top - Math.max(mm(3.4), ov.up + mm(1.6)) - I.y, cs = [role(p.ink)].concat(contact(p.ink));
        if (wide) P.stack(cs.slice(0, 5), { x: I.x + I.w * 0.52, w: I.w * 0.48, top: I.y, h: room });
        else P.stack(cs, { x: I.x, w: I.w, top: I.y + dn, h: room - dn });
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), spec = { id: 'back-company', name: 'Company', text: word, font: head, weight: 800, lh: 0.86, tr: -0.038, color: ink, x: I.x, w: T.x + T.w - I.x - mm(2.6), h: T.h * (wide ? 0.48 : 0.42), lines: 3 }, s = P.big(spec);
        var z, ov, top, i = 0;
        /* Above the code, or clear of it at the side. */
        do { z = P.size(Object.assign({}, spec, { size: s, min: s })); ov = P.over(z); top = T.y + Math.max(mm(3.4), ov.up + mm(2)); if (!code || top + z.h + ov.dn < Bt - Q * 0.86 - mm(1.5) || I.x + z.f.textWidth < R - Q * 0.86 - mm(2)) break; s *= 0.97; } while (i++ < 25);
        P.t(Object.assign({}, spec, { size: s, min: s, top: top }));
        if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { x: I.x, w: code && wide ? I.w - Q - mm(5) : I.w * (code ? 0.42 : 1), base: Bt, lines: 4, size: mm(3) }));
        codeAt(P, R - Q * 0.86, Bt - Q * 0.86, Q * 0.86, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      initial: [function (P) {
        var ac = C.ensure(p.a, p.bg, 3.2), at = tall ? 0 : T.w * (wide ? 0.49 : 0.5), capH = tall ? T.h * 0.62 : T.h * (wide ? 1.16 : 0.92), g = D.glyphBox(first, head, 700, capH);
        var min = tall ? T.w * 0.95 : (T.w - at) * 0.98; if (g.w < min) capH *= Math.min(1.35, min / g.w);
        if (D.marked(first)) P.wholeGlyph(first, tall ? { x: I.x, y: T.y + T.h * 0.52, w: I.w, h: Bt - T.y - T.h * 0.52 } : { x: T.x + at + mm(2), y: I.y, w: R - T.x - at - mm(2), h: I.h }, { font: head, weight: 700, color: ac });
        else P.glyph(first, { font: head, weight: 700, capH: capH, x: tall ? T.x + m : T.x + at, y: tall ? T.y + T.h * 0.52 : T.y + T.h * (wide ? 0.13 : 0.34), color: ac });
        var cw = tall ? I.w : at - m - mm(2.5);
        var a = P.stack([nameOf({ weight: 600, color: p.ink, size: mm(4.9) }), role(p.ink, { f: 'Figtree' })], { x: I.x, w: tall ? I.w : cw, top: I.y });
        var h = tall ? T.y + T.h * 0.49 - a.base - mm(4) : Bt - a.base - mm(3), low = [v.company || v.logo ? { space: mm(0) } : null].concat(contact(p.ink, { f: 'Figtree', lines: 2 }));
        if (!v.logo && v.company) low.splice(1, 0, sm('company', 'Company', v.company, p.ink, { f: 'Figtree', weight: 700, lines: 2 }));
        if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: a.base + mm(3), w: cw, h: mm(7) }, { valign: 'top' }));
        P.stack(low, tall ? { x: I.x, w: I.w, top: a.base + mm(v.logo ? 12 : 4), h: h } : { x: I.x, w: cw, base: Bt, h: h - (v.logo ? mm(9) : 0) });
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), soft = C.mix(bg, ink, 0.13);
        if (D.marked(first)) P.wholeGlyph(first, { x: T.x + T.w * (wide ? 0.3 : 0.12), y: T.y + T.h * 0.08, w: T.w * (wide ? 0.66 : 0.84), h: T.h * 0.84 }, { font: head, weight: 700, color: soft, name: 'Large letter' });
        else P.glyph(first, { font: head, weight: 700, capH: T.h * (tall ? 1.05 : 1.7), x: T.x + T.w * (wide ? 0.18 : 0.12), y: tall ? T.y + T.h * 0.2 : T.y - b * 0.95, color: soft, name: 'Large letter' });
        var tw = wide && code ? I.w - Q - mm(6) : I.w;
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 600, size: mm(6.4), min: mm(3), lines: 3, lh: 1.06, color: ink, gap: mm(2.6) }, v.tagline ? sm('tagline', 'Line', v.tagline, ink, { f: 'Figtree', lines: 3 }) : null], { x: I.x, w: tw, top: I.y, h: wide ? I.h : I.h - Q - mm(8) });
        if (code) codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      spine: [function (P) {
        var ac = C.ensure(p.a, p.bg, 4.6), band = T.w * (tall ? 0.36 : wide ? 0.46 : 0.4), spec = nameOf({ weight: 400, upper: true, lh: 0.87, tr: 0, color: ac, lines: 3, w: I.h, h: band, rot: -90 });
        var s = P.big(spec), x0 = I.x + Math.max(0, P.over(P.size(Object.assign({}, spec, { size: s, min: s })), true).up - mm(1.8)), r = P.turn(Object.assign({}, spec, { size: s, min: s }), { x: x0, y: I.y, w: band, h: I.h }), x = x0 + r.h + mm(5), w = R - x;
        var top = [v.company && !v.logo ? sm('company', 'Company', v.company, p.ink, { f: 'Barlow', weight: 700, lines: 3 }) : null, role(p.ink, { f: 'Barlow', lines: 3 })];
        var a = v.logo ? brand(P, { x: x, w: w, top: I.y }) : null;
        a = P.stack(top, { x: x, w: w, top: a ? a.base + mm(2.4) : I.y });
        P.stack(contact(p.ink, { f: 'Barlow', lines: 2 }), { x: x, w: w, base: Bt, h: Bt - a.base - mm(3) });
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), band = code ? (wide ? I.w - Q - mm(5) : tall ? T.w * 0.38 : I.w * 0.4) : I.w * (v.tagline ? 0.62 : 1);
        var spec = { id: 'back-company', name: 'Company', text: word, font: head, weight: 400, upper: true, lh: 0.87, color: ink, lines: 4, w: I.h, h: band, rot: -90 }, s = P.big(spec);
        var x0 = I.x + Math.max(0, P.over(P.size(Object.assign({}, spec, { size: s, min: s })), true).up - mm(1.8)), r = P.turn(Object.assign({}, spec, { size: s, min: s }), { x: x0, y: I.y, w: band, h: I.h }), x = x0 + r.h + mm(5);
        if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { f: 'Barlow', weight: 600, x: x, w: R - x, top: I.y, lines: 5, min: mm(1.4) }));
        var q = Math.min(Q, R - x);
        codeAt(P, R - q, Bt - q, q, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      exhibit: [function (P) {
        P.photo(v.photo, 0, 0, W, H, { focus: { x: 0.45, y: 0.5 } });
        var cw = wide ? T.w * 0.46 : T.w * 0.66, items = [nameOf({ size: mm(3.5), min: mm(2.4), weight: 600, color: p.ink, gap: mm(1.3) }), role(p.ink, { size: mm(2.4) }), v.company && !v.logo ? sm('company', 'Company', v.company, C.ensure('#6A6A6A', '#FFFFFF', 4.6), { size: mm(2.4) }) : null];
        var pad = mm(3.2), probe = new D.Side(env, K, {}), z = probe.stack(items, { x: 0, w: cw - 2 * pad - b - mm(1.8), top: 0 }), lg = v.logo ? mm(8) : 0, ch = z.h + 2 * pad + lg, y = T.y + T.h - mm(5) - ch, x0 = T.x + mm(5);
        P.rect(x0, y, cw, ch, '#FFFFFF', { id: 'caption', name: 'Caption card' });
        if (v.logo) P.push(K.logo(env, v.logo, { x: x0 + pad, y: y + pad, w: cw - 2 * pad, h: mm(6) }, { valign: 'top' }));
        P.stack(items, { x: x0 + pad, w: cw - 2 * pad, top: y + pad + lg });
        return { bg: '#8C8C8A', mark: '#FFFFFF' };
      }, function (P) {
        var ink = p.ink, big = { id: 'back-company', name: 'Company', text: word, font: head, weight: 600, size: mm(5.4), min: mm(3), lines: 3, lh: 1.08, tr: -0.02, color: ink, gap: mm(2) };
        var tw = wide && code ? I.w - Q - mm(6) : I.w, a = P.stack([big, v.tagline ? sm('tagline', 'Line', v.tagline, C.ensure('#6A6A6A', '#FFFFFF', 4.6), { lines: 2 }) : null], { x: I.x, w: tw, top: I.y });
        var c = contact(ink, { lines: 2 });
        if (!tall) P.stack(c, { x: I.x, w: code ? I.w - Q - mm(4) : tw, base: Bt, h: wide || !code ? Bt - a.base - mm(3) : Q });
        else P.stack(c, { x: I.x, w: I.w, top: a.base + mm(4), h: Bt - (code ? Q + mm(4) : 0) - a.base - mm(4) });
        codeAt(P, tall ? I.x : R - Q, Bt - Q, Q, '#FFFFFF', ink, { caption: false });
        return { bg: '#FFFFFF', mark: '#1A1A1A' };
      }],
      blocks: [function (P) {
        var x1 = wide ? T.x + T.w * 0.3 : T.x + T.w * 0.36, y1 = T.y + T.h * (wide ? 0.62 : tall ? 0.56 : 0.56), ia = on(p.a, ['#FFFFFF']), ic = on(p.c, [p.ink]);
        P.rect(0, 0, W, H, p.bg, { id: 'ground', name: 'Pale block' });
        P.rect(x1, 0, W - x1, y1, p.a, { name: 'Main block' });
        P.rect(0, tall ? T.y + T.h * 0.34 : T.y + T.h * 0.38, x1, H, p.c, { name: 'Side block' });
        var g = mm(4), nw = R + mm(1) - x1 - g;
        P.stack([nameOf({ weight: 700, size: mm(wide ? 7.4 : 6.2), min: mm(2.8), lh: 1, tr: -0.02, color: ia, lines: 3 })], { x: x1 + g, w: nw, base: y1 - g, h: y1 - I.y - g });
        if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: I.y, w: x1 - I.x - mm(2.5), h: mm(9) }, { valign: 'top' }));
        else if (v.company) P.t(sm('company', 'Company', v.company, p.ink, { weight: 700, x: I.x, w: x1 - I.x - mm(2), top: I.y, lines: 4, lh: 1.16, size: mm(3) }));
        if (v.role) P.t(role(ic, { x: I.x, w: x1 - I.x - mm(2), base: Bt, lines: 5, lh: 1.16, weight: 600 }));
        P.stack(contact(p.ink, { lines: tall ? 2 : 1, gap: mm(1.25) }), { x: x1 + g, w: nw, base: Bt, h: Bt - y1 - mm(3.6) });
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var ia = on(p.a, ['#FFFFFF']), q = Q, x1 = wide ? R - q - mm(5) : T.x + T.w * 0.36, y1 = wide ? T.y + T.h * 0.3 : Bt - q - mm(5);
        P.rect(0, 0, W, H, p.a, { id: 'ground', name: 'Main block' });
        P.rect(x1, y1, W - x1, H - y1, p.bg, { name: 'Pale block' });
        P.rect(x1, 0, W - x1, y1, p.c, { name: 'Side block' });
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 700, size: mm(7), min: mm(2.6), lines: 4, lh: 1, tr: -0.02, color: ia, gap: mm(2.4) }, v.tagline ? sm('tagline', 'Line', v.tagline, ia, { lines: 5, size: mm(2.8) }) : null], { x: I.x, w: x1 - I.x - mm(3), top: I.y, h: I.h });
        codeAt(P, R - q, Bt - q, q, p.bg, on(p.bg), { caption: false });
        return { bg: p.a, mark: '#8A8A8A' };
      }],
      ledger: [function (P) {
        var ink = p.ink, ac = C.ensure(p.a, p.bg, 4.6), mono = 'Geist Mono', lab = C.readable(p.bg, [C.mix(ink, p.bg, 0.32), ink]);
        var rows = contact(ink, { size: mm(2.5) }), cols = wide ? 2 : tall ? 1 : 2, n = Math.ceil(rows.length / cols), top = T.y + T.h * (wide ? 0.44 : tall ? 0.36 : 0.44), rh = (T.y + T.h - top) / Math.max(n, 1), cw = T.w / cols;
        var y0 = I.y;
        if (v.logo) { P.push(K.logo(env, v.logo, { x: R - mm(20), y: I.y, w: mm(20), h: mm(8) }, { align: 'right', valign: 'top' })); }
        P.stack([nameOf({ weight: 500, size: mm(wide ? 6.2 : 5.6), lh: 1.02, tr: -0.03, color: ac, gap: mm(2) }), role(ink, { size: mm(2.7) }), v.company && !v.logo ? sm('company', 'Company', v.company, lab, { size: mm(2.7) }) : null], { x: I.x, w: v.logo ? I.w - mm(23) : I.w, top: y0, h: top - y0 - mm(3) });
        for (var i = 0; i < n; i++) P.rule(0, top + i * rh, W, ink, cut);
        if (cols === 2 && rows.length > 1) P.vrule(T.x + cw, top, H - top, ink, cut);
        rows.forEach(function (r, k) {
          var cx = k % cols, cy = Math.floor(k / cols), x = cx ? T.x + cw + mm(3) : I.x, w = (cx ? R : cols === 2 ? T.x + cw - mm(2) : R) - x, y = top + cy * rh;
          P.t({ id: 'label', name: 'Label', text: { phone: 'Tel', email: 'Mail', site: 'Web', address: 'At' }[r.id], font: mono, weight: 400, size: mm(1.95), min: mm(1.6), x: x, w: w, top: y + mm(2.3), color: lab });
          P.t(Object.assign({}, r, { x: x, w: w, top: y + mm(5.4), lines: r.id === 'phone' ? 1 : 2, lh: 1.2, min: mm(1.7) }));
        });
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        var bg = p.ink === p.a ? p.ink : p.a, ink = on(bg, [p.bg]), lab = C.readable(bg, [C.mix(ink, bg, 0.3), ink]), q = Q, line = C.mix(ink, bg, 0.45);
        var x1 = wide ? T.x + T.w - q - mm(10) : T.x + T.w, y1 = wide ? T.y + T.h * 0.44 : T.y + T.h - q - mm(10);
        P.rule(0, y1, wide ? x1 : W, line, cut);
        if (wide) P.vrule(x1, 0, H, line, cut);
        P.t({ id: 'back-company', name: 'Company', text: word, font: head, weight: 500, size: mm(5.6), min: mm(2.6), lines: 3, lh: 1.04, tr: -0.03, color: ink, x: I.x, w: x1 - I.x - mm(4), top: I.y });
        if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { x: I.x, w: (wide ? x1 : W - b - q - mm(7)) - I.x - mm(4), top: y1 + mm(wide ? 3 : 5), lines: 4 }));
        if (code) { codeAt(P, wide ? x1 + mm(5) : R - q, wide ? T.y + (T.h - q) / 2 : Bt - q, q, bg, ink, { caption: false }); P.t({ id: 'qr-caption', name: 'Code caption', text: cap, font: 'Geist Mono', weight: 400, size: mm(1.95), min: mm(1.6), x: I.x, w: (wide ? x1 : R - q) - I.x - mm(3), base: Bt, lines: 2, color: lab }); }
        return { bg: bg, mark: ink };
      }],
      footnote: [function (P) {
        var ac = C.ensure(p.a, p.bg, 3), r = wide ? T.h * 0.56 : T.w * (tall ? 0.56 : 0.43), cx = T.x + T.w * (wide ? 0.82 : 0.79), cy = T.y + T.h * (wide ? 0.38 : tall ? 0.36 : 0.29);
        star(P, cx, cy, r, ac);
        brand(P, { x: I.x, w: I.w * (wide ? 0.42 : tall ? 0.62 : 0.36), top: I.y, color: p.ink, weight: 700, size: mm(3), lines: 3, lh: 1.15 });
        var ix = I.x + mm(4.2), cs = contact(p.ink), w = wide ? T.w * 0.46 : cx - r * 0.22 - ix, nw = wide ? cx - r * 0.96 - ix : w;   /* name and role end where the star begins */
        var body = P.stack([nameOf({ weight: 700, size: mm(3.7), min: mm(2.5), color: p.ink, gap: mm(1.35), w: nw, lines: 3 }), role(p.ink, { w: nw }), { space: mm(1.5) }].concat(cs), { x: ix, w: w, base: Bt, h: wide ? I.h * 0.62 : Bt - T.y - T.h * (tall ? 0.64 : 0.56) });
        star(P, I.x + mm(1.25), body.top + mm(1.25), mm(1.55), ac, 'mark');
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, ['#FFFFFF']), r = T.h * (wide ? 0.95 : tall ? 0.6 : 0.8);
        star(P, T.x + T.w * (wide ? 0.2 : 0.1), T.y + T.h * (wide ? 0.72 : 0.16), r, C.mix(bg, '#000000', 0.13));
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 700, size: mm(6), min: mm(3), lines: 3, lh: 1.04, tr: -0.02, color: ink, gap: mm(2.4) }, v.tagline ? sm('tagline', 'Line', '* ' + v.tagline, ink, { lines: 3, size: mm(2.8), input: 'tagline' }) : null], { x: I.x, w: wide && code ? I.w - Q - mm(5) : I.w, base: wide || !code ? Bt : Bt - Q - mm(6), h: I.h - (wide || !code ? 0 : Q + mm(6)) });
        codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      horizon: [function (P) {
        var r = wide ? T.w * 0.6 : T.w * 0.78, cy = T.y + T.h * (wide ? 0.5 : tall ? 0.5 : 0.5) + r, ia = on(p.a, ['#FFFFFF', p.ink]);
        P.circle(T.x + T.w / 2, cy, r, p.a, { name: 'Sun' });
        var cx = T.x + T.w / 2, tw = I.w * (wide ? 0.8 : 0.96), hw = wide ? T.w * 0.5 : T.w * 0.62;
        var a = brand(P, { x: cx - tw / 2, w: tw, top: I.y, color: p.ink, al: 'center', f: 'Jost', weight: 500, size: mm(2.5), lines: 1, logoH: mm(6) });
        P.stack([nameOf({ weight: 400, size: mm(wide ? 7.6 : 7.4), min: mm(3), lh: 0.98, color: p.ink, gap: mm(1.9) }), role(p.ink, { f: 'Jost', size: mm(2.7) })], { x: cx - tw / 2, w: tw, al: 'center', mid: ((a.none ? I.y : a.base) + cy - r) / 2, h: cy - r - (a.none ? I.y : a.base) - mm(5.5) });
        P.stack(contact(ia, { f: 'Jost', lines: 2, gap: mm(1.3), size: mm(2.6) }), { x: cx - hw / 2, w: hw, al: 'center', base: Bt, h: Bt - (cy - r) - mm(wide ? 5 : 7.5) });
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, ['#FFFFFF', p.ink]), r = wide ? T.w * 0.6 : T.w * 0.78, cx = T.x + T.w / 2;
        /* The sun has risen: its lower edge hangs from the top of the back. */
        P.circle(cx, T.y + T.h * (wide ? 0.42 : 0.4) - r, r, p.bg, { name: 'Sky' });
        var cy = T.y + T.h * (wide ? 0.42 : 0.4);
        P.t({ id: 'back-company', name: 'Company', text: word, font: head, weight: 400, size: mm(7.4), min: mm(3), lines: 2, lh: 0.98, color: on(p.bg), al: 'center', x: cx - T.w * 0.33, w: T.w * 0.66, mid: T.y + (cy - T.y) * 0.44 });
        if (code) {
          var q = wide ? mm(21) : Q, y = Bt - q;
          codeAt(P, wide ? R - q : cx - q / 2, y, q, bg, ink, { caption: false });
          if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, wide ? { f: 'Jost', x: I.x, w: I.w - q - mm(5), base: Bt, lines: 3, size: mm(3) } : { f: 'Jost', x: I.x, w: I.w, al: 'center', base: y - mm(3), lines: 2 }));
        } else if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { f: 'Jost', x: I.x, w: I.w, al: 'center', base: Bt, lines: 2, size: mm(3) }));
        return { bg: bg, mark: '#8A8A8A' };
      }],
      repeat: [function (P) {
        /* Rows of the name from the top edge down. In the second row it is lit, once and in full; everything else is tone. */
        var ac = C.ensure(p.a, p.bg, 4.6), name = String(v.name).toUpperCase(), tone = C.mix(p.bg, ac, 0.27), high = D.marked(name), tr = high ? 0 : -0.03;
        var probe = P.size({ text: name, font: head, weight: 900, size: 100, min: 100, tr: tr, w: 1e5 }), one = Math.max(0.5, high ? probe.f.textWidth / 100 : D.ink(name, head, 900).adv + tr * name.length), s = Math.min(mm(tall ? 9 : 12.5), (T.w - mm(high ? 10 : 8)) / one), cp = high ? probe.h / 100 * s : D.metrics({ font: head, weight: 900 }).cap * s;
        var area = T.h * (wide ? 0.64 : tall ? 0.58 : 0.57), n = high ? Math.max(2, Math.floor(area / (cp * 1.1))) : Math.max(3, Math.round(area / (cp * 1.26))), step = area / n, more = new Array(Math.ceil(W / (one * s)) + 2).join(' ' + name);
        for (var i = 0; i < n; i++) {
          var y1 = T.y + area - (n - i) * step + (step - cp), x1 = i === 1 ? I.x + (one + 0.24) * s : I.x;
          P.t({ id: 'repeat', name: 'Repeated name', text: (i === 1 ? '' : name) + more, font: head, weight: 900, size: s, min: s, tr: tr, x: x1, w: W * 9, top: y1, color: tone, ghost: true });
          if (i === 1) P.t(nameOf({ weight: 900, upper: true, tr: tr, lh: 1, lines: 1, size: s, min: s * 0.7, x: I.x, w: W, top: y1, color: ac }));
        }
        var y = T.y + area + mm(4.4), hh = Bt - y, half = (I.w - mm(4)) / 2;
        var l = [v.company && !v.logo ? sm('company', 'Company', v.company, p.ink, { weight: 700, lines: 2 }) : null, role(p.ink, { lines: 2 })];
        if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: y, w: half, h: mm(6) }, { valign: 'top' }));
        if (wide) { P.stack(l, { x: I.x, w: half * 0.9, base: Bt, h: hh - (v.logo ? mm(8) : 0) }); P.stack(contact(p.ink, { gap: mm(1.2) }), { x: I.x + half + mm(4), w: half, base: Bt, h: hh }); }
        else P.stack(l.concat(contact(p.ink, { gap: mm(1.1) })), { x: I.x, w: I.w, base: Bt, h: hh - (v.logo ? mm(8) : 0) });
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), tone = C.mix(bg, ink, 0.12), t = String(word).toUpperCase(), len = D.ink(t, head, 900).adv, s = mm(wide ? 9.6 : 9), step = mm(wide ? 8.4 : 7.9), k = Math.ceil(W * 1.25 / ((len + 0.3) * s)) + 1, row = new Array(k + 1).join(t + ' ').trim(), odd = row.slice(Math.floor(t.length / 2));
        /* Every other row starts part way in: at a whole word where letters hold on to their signs and to each other. */
        if (D.marked(t)) { var ws = t.split(/\s+/), hf = Math.ceil(ws.length / 2); odd = ws.length > 1 ? ws.slice(hf).join(' ') + ' ' + row : row; step = Math.max(step, P.size({ text: t, font: head, weight: 900, size: s, min: s, w: 1e5 }).h + mm(1)); }
        for (var y = T.y - mm(1), i = 0; y < H; y += step, i++) P.t({ id: 'repeat', name: 'Repeated name', text: i % 2 ? odd : row, font: head, weight: 900, size: s, min: s, tr: -0.02, x: mm(0.4), w: W * 6, top: y, color: tone, ghost: true });
        /* A clear panel holds the name once in full, the line and the code. */
        var q = code ? Q : 0, pw = Math.min(T.w - mm(10), mm(wide ? 46 : 42)), its = [{ id: 'back-company', name: 'Company', text: word, font: head, weight: 900, upper: true, size: mm(4.4), min: mm(2), lines: 2, lh: 1, tr: -0.02, color: ink, gap: mm(1.8) }, v.tagline ? sm('tagline', 'Line', v.tagline, ink, { weight: 600, lines: 2, size: mm(2.3), min: mm(1.6) }) : null];
        var wp = pw - mm(6), probe = new D.Side(env, K, {}), z = probe.stack(its, { x: 0, w: wp, al: 'center', top: 0, h: mm(12) }), ph = z.h + mm(8) + (q ? q + mm(3) : 0), py = (H - ph) / 2;
        P.rect((W - pw) / 2, py, pw, ph, bg, { id: 'qr-frame', name: 'Clear space' });
        P.stack(its, { x: (W - wp) / 2, w: wp, al: 'center', top: py + mm(4), h: mm(12) });
        codeAt(P, (W - q) / 2, py + mm(7) + z.h, q, bg, ink, { caption: false });
        return { bg: bg, mark: ink, spill: 'right' };
      }],
      echo: [function (P) {
        var ac = C.ensure(p.a, p.bg, 3), capH = wide ? T.h * 0.36 : tall ? T.w * 0.42 : T.w * 0.3, cx = wide ? T.x + T.w * 0.7 : tall ? T.x + T.w * 0.5 : T.x + T.w * 0.64, cy = wide ? T.y + T.h * 0.5 : tall ? T.y + T.h * 0.3 : T.y + T.h * 0.34;
        P.echo(first, { font: head, weight: 500, capH: capH, cx: cx, cy: cy, rings: tall ? 9 : wide ? 11 : 8, step: mm(1.75), lw: mm(0.2), line: ac, ground: p.bg, color: ac });
        if (wide) {
          var w = T.w * 0.44 - m - mm(1.5); P.rect(0, 0, T.x + T.w * 0.44, H, p.bg, { id: 'panel', name: 'Clear side' });
          var a = P.stack([nameOf({ weight: 500, color: p.ink, size: mm(4.8) }), role(C.ensure(ac, p.bg, 4.6))], { x: I.x, w: w, top: I.y });
          var bl = contact(p.ink, { lines: 2, weight: 400 }); if (v.company && !v.logo) bl.unshift(sm('company', 'Company', v.company, C.ensure(ac, p.bg, 4.6), { lines: 2 }));
          if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: a.base + mm(3), w: w, h: mm(7) }, { valign: 'top' }));
          P.stack(bl, { x: I.x, w: w, base: Bt, h: Bt - a.base - mm(v.logo ? 12 : 4) });
        } else {
          var y = T.y + T.h * (tall ? 0.585 : 0.62);
          P.rect(0, y, W, H - y, p.bg, { id: 'panel', name: 'Clear side' });
          var both = [nameOf({ weight: 500, color: p.ink, size: mm(4.6) }), role(C.ensure(ac, p.bg, 4.6))], c = contact(p.ink, { weight: 400 });
          if (tall) P.stack(both.concat([{ space: mm(1.6) }], c), { x: I.x, w: I.w, base: Bt, h: Bt - y - mm(3) });
          else { P.stack(both, { x: I.x, w: I.w * 0.46, base: Bt, h: Bt - y - mm(2) }); P.stack(c, { x: I.x + I.w * 0.5, w: I.w * 0.5, base: Bt, h: Bt - y - mm(2) }); }
          if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: I.y, w: mm(16), h: mm(7) }, { valign: 'top' }));
        }
        return { bg: p.bg, mark: '#FFFFFF' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]);
        P.echo(first, { font: head, weight: 500, capH: T.h * (tall ? 0.24 : D.marked(first) ? 0.26 : 0.42), cx: wide ? T.x + T.w * (D.marked(first) ? 0.16 : 0.06) : T.x + T.w * (D.marked(first) ? 0.8 : 0.98), cy: T.y + T.h * (wide ? (D.marked(first) ? 0.78 : 0.98) : 0.82), rings: D.marked(first) ? 5 : wide ? 13 : 12, step: mm(wide ? 1.9 : 1.75), lw: mm(0.18), line: C.mix(bg, ink, 0.5), ground: bg, color: C.mix(bg, ink, 0.5) });
        return Object.assign(plainBack(P, bg, ink, 'Outfit', { wt: 500 }), { spill: wide ? 'left' : 'right' });
      }],
      haze: [function (P) {
        P.mesh(0, 0, W, H, p.bg, [[p.d, 0.15, 0.1, 0.5], [p.c, 0.98, 0.95, 0.62], [p.a, 0.86, 0.02, 0.5], [C.mix(p.a, '#FFFFFF', 0.35), 0.35, 0.9, 0.4]]);
        brand(P, { x: I.x, w: I.w * 0.6, top: I.y, color: p.ink, weight: 700, size: mm(3) });
        if (wide) {
          P.stack([nameOf({ weight: 600, size: mm(6.6), lh: 1, tr: -0.03, color: p.ink }), role(p.ink, { size: mm(2.8) })], { x: I.x, w: I.w * 0.5, base: Bt, h: I.h - mm(9) });
          P.stack(contact(p.ink, { lines: 2 }), { x: I.x + I.w * 0.56, w: I.w * 0.44, base: Bt, h: I.h });
        } else P.stack([nameOf({ weight: 600, size: mm(6.6), lh: 1, tr: -0.03, color: p.ink }), role(p.ink, { size: mm(2.8) }), { space: mm(2.6) }].concat(contact(p.ink, { lines: 2 })), { x: I.x, w: I.w, base: Bt, h: I.h - mm(9) });
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        P.mesh(0, 0, W, H, p.bg, [[p.c, 0.05, 0.1, 0.55], [p.a, 0.2, 1, 0.55], [p.d, 0.95, 0.2, 0.55], [C.mix(p.c, '#FFFFFF', 0.4), 0.8, 0.95, 0.4]]);
        return plainBack(P, null, p.ink, head, { wt: 600, tile: true, tr: -0.03 });
      }],
      wordmark: [function (P) {
        var bg = p.a, ink = on(bg, [p.ink]), t = String(word).toLowerCase(), w = T.w - mm(5), spec = { id: v.company ? 'company' : 'name-mark', name: 'Company', text: t, font: head, weight: 700, tr: -0.06, lh: 0.84, lines: 3, color: ink, x: T.x + mm(2.5), w: w, h: T.h * (wide ? 0.52 : 0.44), max: mm(60) };
        var s = P.big(spec), z = P.size(Object.assign({}, spec, { size: s, min: s })), desc = /[gjpqy]/.test(t) ? 0.0 : 0;
        var r = P.t(Object.assign({}, spec, { size: s, min: s, base: T.y + T.h - mm(/[gjpqy]/.test(t) ? 7.6 : 4) - desc * z.m.cap }));
        if (v.logo) P.push(K.logo(env, v.logo, { x: R - mm(16), y: I.y, w: mm(16), h: mm(9) }, { align: 'right', valign: 'top' }));
        var room = r.top - (/[bdfhklt]/.test(t) ? mm(2) : -z.m.cap * s * 0.2) - I.y - mm(2.5), l = [nameOf({ weight: 600, size: mm(3.3), min: mm(2.4), color: ink, gap: mm(1.4) }), role(ink, { weight: 400, size: mm(2.4) })], c = contact(ink, { weight: 400, size: mm(2.4) });
        if (wide) { P.stack(l, { x: I.x - mm(2), w: I.w * (v.logo ? 0.38 : 0.45), top: I.y - mm(1), h: room }); P.stack(c, { x: I.x + I.w * 0.5 - (v.logo ? mm(6) : 0), w: I.w * 0.5 + mm(1) - (v.logo ? mm(13) : 0), top: I.y - mm(1), h: room }); }
        else P.stack(l.concat([{ space: mm(1.4) }], c), { x: I.x - mm(1), w: I.w - (v.logo ? mm(18) : 0), top: I.y - mm(1), h: room });
        return { bg: bg, mark: ink };
      }, function (P) {
        var bg = p.ink, a = C.ensure(p.a, bg, 4.6), ch = first.toLowerCase(), g = D.glyphBox(ch, head, 700, T.h), gh = T.h * (wide ? 1.25 : tall ? 0.66 : 0.6);
        /* A wide letter (m, w) stops short of the words and the code beside it. */
        if (wide) gh = Math.min(gh, T.h * (R - Q - mm(2) - (T.x - mm(6))) / g.w);
        if (D.marked(ch)) P.wholeGlyph(ch, wide ? { x: I.x, y: I.y, w: R - Q - mm(3) - I.x, h: I.h } : { x: I.x, y: I.y, w: I.w, h: T.h * 0.5 }, { font: head, weight: 700, color: a, name: 'Large letter' });
        else P.glyph(ch, { font: head, weight: 700, capH: gh, x: T.x - mm(wide ? 6 : 4), y: T.y + T.h * (wide ? 0.02 : -0.03), color: a, name: 'Large letter' });
        var q = Q;
        if (code) { P.rect(R - q - mm(3), Bt - q - mm(3), W, H, bg, { id: 'qr-frame', name: 'Clear space' }); codeAt(P, R - q + mm(1), Bt - q + mm(1), q, bg, a, { caption: false }); }
        /* The letter is cut by the edge, so the name stands beside it in full. */
        var its = [sm('back-company', 'Company', word, '#FFFFFF', { weight: 700, lines: 3, lh: 1.12, size: mm(3.3), min: mm(1.9), input: 'company', gap: mm(1.8) }), v.tagline ? sm('tagline', 'Line', v.tagline, '#FFFFFF', { lines: 4, lh: 1.2, weight: 400 }) : null];
        if (wide) P.stack(its, { x: R - q + mm(1), w: q, top: I.y - mm(1), h: Bt - q - I.y - mm(1.5) });
        else P.stack(its, { x: I.x, w: code ? R - q - I.x - mm(3) : I.w, base: Bt + mm(1), h: T.h * 0.3 });
        return { bg: bg, mark: '#FFFFFF', spill: 'left' };
      }],
      admit: [function (P) {
        var bg = p.a, ink = on(bg, [p.ink]), pale = p.c, stub = wide ? T.w * 0.26 : T.h * 0.24, r = mm(3.4), body = 'Barlow';
        var sx = wide ? T.x + T.w - stub : 0, sy = wide ? 0 : T.y + T.h - stub, ip = on(pale);
        P.rect(0, 0, W, H, pale, { id: 'ground', name: 'Ticket' });
        if (wide) P.rect(sx, 0, W - sx, H, bg, { id: 'stub', name: 'Stub' }); else P.rect(0, sy, W, H - sy, bg, { id: 'stub', name: 'Stub' });
        /* Perforation and two punched notches. */
        var d = '', dot = mm(0.55), gap = mm(1.9), k;
        if (wide) for (k = T.y + r + gap; k < T.y + T.h - r - gap / 2; k += gap) d += '<circle cx="' + sx.toFixed(1) + '" cy="' + k.toFixed(1) + '" r="' + dot.toFixed(1) + '"/>';
        else for (k = T.x + r + gap; k < T.x + T.w - r - gap / 2; k += gap) d += '<circle cx="' + k.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + dot.toFixed(1) + '"/>';
        var notch = wide ? [[sx, T.y], [sx, T.y + T.h]] : [[T.x, sy], [T.x + T.w, sy]];
        notch.forEach(function (n) { d += '<circle cx="' + n[0].toFixed(1) + '" cy="' + n[1].toFixed(1) + '" r="' + r.toFixed(1) + '"/>'; });
        P.draw('perforation', 'Perforation', 0, 0, W, H, '<g fill="#FFFFFF">' + d + '</g>');
        var bw = (wide ? sx - r - mm(1.5) : R) - I.x, bb = wide ? Bt : sy - r - mm(1.5);
        var a = brand(P, { x: I.x, w: bw, top: I.y, color: ip, f: body, weight: 700, size: mm(2.7) });
        var sp = nameOf({ weight: 700, upper: true, lh: 0.94, color: ip, x: I.x, w: bw, h: (bb - I.y) * (wide ? 0.4 : 0.4), lines: 3, max: mm(17) }), s = P.big(sp), n = P.t(Object.assign({}, sp, { size: s, min: s, top: (a.none ? I.y : a.base) + mm(3.6) }));
        var c = contact(ip, { f: body, gap: mm(1.15), size: mm(2.5) });
        /* Two columns, one size. */
        if (wide && c.length > 2) { var cz = c.reduce(function (z, it, i) { return Math.min(z, P.size(Object.assign({}, it, { w: bw * (i < 2 ? 0.52 : 0.44) })).size); }, mm(2.5)); c.forEach(function (it) { it.size = cz; }); }
        if (wide && c.length > 2) { P.stack(c.slice(0, 2), { x: I.x, w: bw * 0.52, base: bb, h: bb - n.base - mm(2.5) }); P.stack(c.slice(2), { x: I.x + bw * 0.56, w: bw * 0.44, base: bb, h: bb - n.base - mm(2.5) }); }
        else P.stack(c, { x: I.x, w: bw, base: bb, h: bb - n.base - mm(2.5) });
        var rt = { id: 'role', name: 'Role', text: v.role || word, font: head, weight: 700, upper: true, lh: 0.98, color: ink, lines: 3, field: v.role ? 'role' : null, input: 'role' };
        if (wide) { var zone = { x: sx + mm(5), y: I.y, w: stub - mm(9), h: I.h }, q = Object.assign({}, rt, { w: zone.h, h: zone.w }), z = P.big(q); P.turn(Object.assign({}, q, { size: z, min: z }), zone); }
        else { var q2 = Object.assign({}, rt, { x: I.x, w: I.w, h: stub - mm(9) }), z2 = P.big(q2); P.t(Object.assign({}, q2, { size: z2, min: z2, mid: sy + stub / 2 })); }
        return { bg: pale, mark: '#8A8A8A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.ink]), sp = { id: 'back-company', name: 'Company', text: word, font: head, weight: 700, upper: true, lh: 0.92, color: ink, x: I.x, w: wide && code ? I.w - Q - mm(5) : I.w, h: wide ? I.h * 0.74 : I.h - Q - mm(12), lines: 4, max: mm(20) }, s = P.big(sp);
        var r = P.t(Object.assign({}, sp, { size: s, min: s, top: I.y }));
        if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { f: 'Barlow', weight: 600, x: I.x, w: sp.w, lines: 2, size: mm(2.9), base: wide ? Bt : null, top: wide ? null : r.base + mm(3) }));
        codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      codefirst: [function (P) {
        var text = code || K.vcard(v), a = C.ensure(p.a, p.bg, 7), panel = wide ? T.h + 2 * b : null, q;
        if (wide) {
          var px = W - panel; q = T.h - mm(9); P.rect(px, 0, panel, H, a, { name: 'Code panel' });
          P.qr(text, px + b + mm(1.5) + (panel - 2 * b - mm(1.5) - q) / 2 - mm(0.75), T.y + (T.h - q) / 2, q, { bg: a, fg: '#0F1115' });
          var w = px - I.x - mm(3), nm = nameOf({ weight: 700, size: mm(4.6), min: mm(2.2), lh: 1.04, tr: -0.02, color: p.ink, lines: 4 }), t = P.stack([nm, role(a, { lines: 4, lh: 1.2, size: Math.min(mm(2.3), P.size(Object.assign({ w: w }, nm)).size) })], { x: I.x, w: w, top: I.y });
          if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: Bt - mm(8), w: w, h: mm(8) }, { valign: 'bottom' }));
          else if (v.company) P.t(sm('company', 'Company', v.company, p.ink, { x: I.x, w: w, base: Bt, lines: 4, lh: 1.2, size: mm(2.3) }));
          void t;
        } else {
          q = T.w - mm(9); var ph = b + q + mm(9);
          if (!tall) { q = T.w * 0.62; ph = b + q + mm(8); }
          P.rect(0, 0, W, ph, a, { name: 'Code panel' });
          P.qr(text, tall ? T.x + (T.w - q) / 2 : I.x - mm(1), T.y + mm(4.5) - (tall ? 0 : mm(0.5)), q, { bg: a, fg: '#0F1115' });
          if (!tall && v.company) P.turn({ id: 'company', name: 'Company', text: v.company, font: head, weight: 700, size: mm(4.4), min: mm(2.2), lines: 2, lh: 1.05, color: '#0F1115', rot: 90 }, { x: I.x + q, y: T.y + mm(4), w: R + mm(1) - I.x - q, h: q }, 'end');
          P.stack([nameOf({ weight: 700, size: mm(4.6), min: mm(2.4), lh: 1.04, tr: -0.02, color: p.ink }), role(a), tall && v.company && !v.logo ? sm('company', 'Company', v.company, p.ink) : null], { x: I.x, w: I.w, mid: (ph + T.y + T.h) / 2, h: H - b - mm(4) - ph - mm(4) });
        }
        P.vals.qr = text;
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var a = p.a, ink = on(a, ['#0F1115']);
        if (wide) P.rect(0, 0, T.x + T.w * 0.34, H, p.bg, { name: 'Dark panel' });
        var x = wide ? T.x + T.w * 0.34 + mm(5) : I.x, w = R - x;
        if (wide && !v.logo) { var sp = { id: 'back-company', name: 'Company', text: word, font: head, weight: 700, color: C.ensure(a, p.bg, 4.6), lines: 3, lh: 0.98, w: I.h, h: T.w * 0.34 - mm(12), max: mm(12) }, s = P.big(sp); P.turn(Object.assign({}, sp, { size: s, min: s }), { x: I.x, y: I.y, w: T.w * 0.34 - mm(10), h: I.h }); }
        else var bb = brand(P, { x: I.x, w: wide ? T.w * 0.26 : I.w, top: I.y, color: ink, weight: 700, size: mm(5), lines: 3, lh: 1.05 });
        if (v.tagline) P.t(sm('tagline', 'Line', v.tagline, ink, { x: x, w: w, top: wide ? I.y : Math.max(I.y + mm(tall ? 18 : 14), bb && bb.base ? bb.base + mm(2.4) : 0), lines: 3, weight: 700, size: mm(3.6), lh: 1.16 }));
        P.stack(contact(ink, { lines: 2, size: mm(2.7) }), { x: x, w: w, base: Bt, h: I.h * 0.6 });
        return { bg: a, mark: '#8A8A8A' };
      }],
      slant: [function (P) {
        /* The cut rises from left to right; the name sits on it at the same angle. */
        var deg = wide ? -14 : tall ? -24 : -18, k = Math.tan(-deg * Math.PI / 180), ym = T.y + T.h * (wide ? 0.6 : 0.56), ink = p.ink, ia = on(p.a, ['#FFFFFF', p.ink]);
        var yl = ym + k * W / 2, yr = ym - k * W / 2;
        P.draw('slope', 'Slope', 0, 0, W, H, '<path d="M0 0H' + W + 'V' + yr.toFixed(1) + 'L0 ' + yl.toFixed(1) + 'Z" fill="' + p.a + '"/>');
        var w = wide ? T.w * 0.86 : (T.w - mm(18)) / Math.cos(deg * Math.PI / 180), sp = nameOf({ weight: 900, italic: false, upper: true, tr: -0.03, lh: 0.9, color: ia, lines: 2, w: w, h: T.h * (wide ? 0.34 : 0.26) * (D.marked(v.name) ? 0.84 : 1), max: mm(16) }), s = P.big(sp), r = P.t(Object.assign({}, sp, { size: s, min: s, x: 0, top: 0, flush: false })), l = r.l;
        /* Turn the block about its middle, its baseline just above the cut, its left end at the margin. */
        var an = deg * Math.PI / 180, bl = -l.y + r.h - l.h / 2 + mm(3), ux = Math.cos(an), uy = Math.sin(an), sx = T.x + Math.max(mm(wide ? 7 : 8), -uy * (r.h + mm(3)) + mm(4)), sy = yl - k * sx;
        var cx = sx + ux * l.w / 2 + Math.sin(an) * bl * 1, cy = sy + uy * l.w / 2 - Math.cos(an) * bl;
        l.x = cx - l.w / 2; l.y = cy - l.h / 2; l.rotation = deg;
        brand(P, { x: I.x, w: I.w * 0.5, top: I.y, color: ia, weight: 800, size: mm(2.9), lines: 2 });
        var cw = wide ? I.w * 0.46 : I.w * 0.8, cs = [role(ink, { weight: 700 })].concat(contact(ink, { gap: mm(1.25) }));
        P.stack(cs, { x: R - cw, w: cw, al: 'right', base: Bt, h: Bt - (yl - k * (wide ? R - cw * 0.8 : R - cw * 0.6)) - mm(3) });
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var bg = p.ink, k = Math.tan((wide ? 14 : 20) * Math.PI / 180), ym = T.y + T.h * 0.2, yl = ym + k * W / 2, yr = ym - k * W / 2;
        P.draw('slope', 'Slope', 0, 0, W, H, '<path d="M0 ' + H + 'H' + W + 'V' + (yr + T.h * 0.5).toFixed(1) + 'L0 ' + (yl + T.h * 0.5).toFixed(1) + 'Z" fill="' + p.a + '"/>');
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 900, upper: true, size: mm(7), min: mm(3), lines: 3, lh: 0.96, tr: -0.03, color: '#FFFFFF', gap: mm(2.2) }, v.tagline ? sm('tagline', 'Line', v.tagline, '#FFFFFF', { lines: 2, size: mm(2.8) }) : null], { x: I.x, w: code && wide ? I.w - Q - mm(4) : I.w, top: I.y, h: I.h * 0.52 });
        codeAt(P, R - Q, Bt - Q, Q, p.a, on(p.a), { caption: false });
        return { bg: bg, mark: '#8A8A8A' };
      }],
      accordion: [function (P) {
        var cs = contact(p.ink), n = cs.length, tones = [], i, folds = Math.max(n, 3), nameW = wide ? 0.44 : 0, w0 = T.w * nameW, fw = (T.w - w0) / folds;
        for (i = 0; i < folds; i++) { var t = i / Math.max(1, folds - 1); tones.push(t < 0.5 ? C.mix('#FFFFFF', p.a, 0.24 + t * 0.9) : C.mix(p.a, p.ink, (t - 0.5) * 0.9)); }
        if (wide) {
          for (i = 0; i < folds; i++) { var x = T.x + w0 + i * fw; P.rect(x, 0, (i === folds - 1 ? W - x : fw + 1), H, tones[i], { id: 'fold', name: 'Fold' }); }
          cs.forEach(function (c, j) { var x = T.x + w0 + j * fw, ic = on(tones[j]), z = P.size(Object.assign({}, c, { w: I.h, lines: 2, lh: 1.12, size: mm(3.1), min: mm(1.9) })); P.turn(Object.assign({}, c, { color: ic, lines: 2, lh: 1.12, size: mm(3.1), min: mm(1.9), weight: 600, rot: -90 }), { x: x + (fw - z.h) / 2, y: I.y, w: fw, h: I.h }); });
          var nw = T.x + w0 - mm(4) - I.x, a = P.stack([nameOf({ weight: 700, size: mm(6), lh: 1, tr: -0.02, color: p.ink, lines: 3 }), role(p.ink, { lines: 3, lh: 1.2 })], { x: I.x, w: nw, top: I.y, h: I.h * 0.66 });
          void a; brand(P, { x: I.x, w: nw, base: Bt, color: p.ink, weight: 700, size: mm(2.8), lines: 2 });
        } else {
          var y0 = T.y + T.h * (tall ? 0.44 : 0.46), fh = (T.y + T.h - y0) / folds;
          for (i = 0; i < folds; i++) { var y = y0 + i * fh; P.rect(0, y, W, i === folds - 1 ? H - y : fh + 1, tones[i], { id: 'fold', name: 'Fold' }); }
          cs.forEach(function (c, j) { P.t(Object.assign({}, c, { color: on(tones[j]), x: I.x, w: I.w, mid: y0 + (j + 0.5) * fh, size: mm(3), min: mm(1.8), weight: 600, lines: 2, lh: 1.14 })); });
          var top = brand(P, { x: I.x, w: I.w, top: I.y, color: p.ink, weight: 700, size: mm(2.8), lines: 1, logoH: mm(6) });
          P.stack([nameOf({ weight: 700, size: mm(6.6), lh: 1, tr: -0.02, color: p.ink }), role(p.ink)], { x: I.x, w: I.w, base: y0 - mm(4), h: y0 - mm(4) - (top.none ? I.y : top.base + mm(3)) });
        }
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var bg = C.mix(p.a, p.ink, 0.45), ink = on(bg, ['#FFFFFF']), n = 5, i;
        for (i = 0; i < n; i++) {
          var t = i / (n - 1), tone = t < 0.5 ? C.mix('#FFFFFF', p.a, 0.24 + t * 0.9) : C.mix(p.a, p.ink, (t - 0.5) * 0.9);
          if (wide) P.rect(i ? T.x + T.w * 0.05 * i : 0, 0, W, H, tone, { id: 'fold', name: 'Fold' }); else P.rect(0, i ? T.y + T.h * 0.04 * i : 0, W, H, tone, { id: 'fold', name: 'Fold' });
        }
        var x = wide ? T.x + T.w * 0.2 + mm(5) : I.x, top = wide ? I.y : T.y + T.h * 0.16 + mm(5), w = R - x;
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 700, size: mm(6), min: mm(2.8), lines: 3, lh: 1, tr: -0.02, color: ink, gap: mm(2.2) }, v.tagline ? sm('tagline', 'Line', v.tagline, ink, { lines: 3 }) : null], { x: x, w: wide && code ? w - Q - mm(4) : w, top: top, h: wide ? I.h : I.h - Q - mm(16) });
        codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, bg, ink, { caption: false });
        return { bg: bg, mark: '#8A8A8A' };
      }],
      contour: [function (P) {
        var ac = C.ensure(p.a, p.bg, 1.9), bodyF = 'DM Sans';
        P.contours(0, 0, W, H, word, ac, mm(0.13), { levels: wide ? 17 : 18 });
        /* A map's title block: a clear box on the sheet that holds the words. */
        var cs = contact(p.ink, { f: bodyF, size: mm(2.4) }), bw = wide ? T.w * 0.5 : T.w - mm(10), pad = mm(3.6);
        var items = [v.company && !v.logo ? sm('company', 'Company', v.company, C.ensure(p.a, p.bg, 4.6), { f: bodyF, weight: 600 }) : null, { space: mm(0.8) }, nameOf({ weight: 500, size: mm(5.2), color: p.ink, lh: 1.02 }), role(p.ink, { f: bodyF }), { space: mm(1.8) }].concat(cs);
        var probe = new D.Side(env, K, {}), lim = T.h * (wide ? 0.82 : 0.74), z = probe.stack(items, { x: 0, w: bw - 2 * pad, top: 0, h: lim - 2 * pad }), lg = v.logo ? mm(8) : 0, bh = z.h + 2 * pad + lg, x = T.x + mm(5), y = T.y + T.h - mm(5) - bh;
        P.rect(x, y, bw, bh, p.bg, { id: 'title-block', name: 'Title block' });
        if (v.logo) P.push(K.logo(env, v.logo, { x: x + pad, y: y + pad, w: bw - 2 * pad, h: mm(6) }, { valign: 'top' }));
        P.stack(items, { x: x + pad, w: bw - 2 * pad, top: y + pad + lg, h: lim - 2 * pad });
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        var bg = C.contrast(p.a, '#FFFFFF') >= 4.5 ? p.a : p.a, ink = on(bg, [p.bg]);
        P.contours(0, 0, W, H, word, C.mix(bg, ink, 0.26), mm(0.13), { levels: 17 });
        return plainBack(P, bg, ink, head, { wt: 500, body: bodyFont('DM Sans'), size: 7 });
      }],
      tiles: [function (P) {
        var cs = [p.a, p.c, p.d, p.ink, p.e], rows = wide ? 3 : 3, s, cols, x, w, y0;
        if (wide) { s = H / rows; cols = 2; s = H / 3; P.tiles(0, 0, 2, 3, s, word, cs); x = s * 2 + mm(5); w = R - x; y0 = I.y; }
        else { cols = tall ? 3 : 4; s = W / cols; rows = tall ? 2 : 2; P.tiles(0, 0, cols, rows, s, word, cs); x = I.x; w = I.w; y0 = s * rows + mm(5); }
        var ac = C.ensure(p.a, p.bg, 4.6), up = [nameOf({ weight: 600, size: mm(5.4), lh: 1.02, color: p.ink }), role(ac)], c = contact(p.ink, { lines: wide || tall ? 2 : 1, gap: mm(1.25) });
        if (v.logo) { P.push(K.logo(env, v.logo, { x: x, y: y0, w: w, h: mm(7) }, { valign: 'top' })); y0 += mm(9.5); } else if (v.company) c.unshift(sm('company', 'Company', v.company, p.ink, { weight: 700, lines: 1 }));
        if (!wide && !tall) { P.stack(up, { x: x, w: w * 0.46, top: y0, h: Bt - y0 }); P.stack(c, { x: x + w * 0.5, w: w * 0.5, top: y0, h: Bt - y0 }); }
        else { var a = P.stack(up, { x: x, w: w, top: y0 }); P.stack(c, { x: x, w: w, base: Bt, h: Bt - a.base - mm(3) }); }
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var cs = [p.a, p.c, p.d, p.ink, p.e], n = wide ? 5 : tall ? 3 : 4, s = W / n, rows = Math.ceil(H / s), y = (H - rows * s) / 2;
        P.tiles(0, y, n, rows, s, word + ' back', cs);
        var q = Q, cw = (wide ? q * 2 + mm(9) : q + mm(8)), ch = q + mm(8) + (wide ? 0 : mm(10)), cx = (W - cw) / 2, cy = (H - ch) / 2;
        if (!code) { cw = T.w * 0.62; cx = (W - cw) / 2; ch = mm(20); cy = (H - ch) / 2; }
        P.rect(cx, cy, cw, ch, p.bg, { id: 'label', name: 'Label' });
        var tw = code && wide ? cw - q - mm(11) : cw - mm(8);
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: head, weight: 600, size: mm(4.6), min: mm(2.2), lines: 3, lh: 1.04, color: p.ink, gap: mm(1.8) }, v.tagline && (wide || !code) ? sm('tagline', 'Line', v.tagline, p.ink, { lines: 4, lh: 1.24 }) : null], { x: cx + mm(4), w: tw, top: cy + mm(4), h: code && !wide ? mm(7) : ch - mm(8) });
        codeAt(P, cx + cw - q - mm(4), cy + ch - q - mm(4), q, p.bg, p.ink, { caption: false });
        return { bg: p.bg, mark: '#8A8A8A' };
      }],
      rollcall: [function (P) {
        var ac = C.ensure(p.a, p.bg, 4.6), rows = [['name', v.name, 1], ['role', v.role, 1], ['company', v.logo ? '' : v.company, 0], ['phone', v.phone, 1], ['email', v.email, 1], ['site', v.site, 0], ['address', v.address, 0]].filter(function (r) { return r[1]; });
        var top = I.y - mm(0.5), bot = Bt + mm(0.5), n = rows.length, wt = 700, m0 = D.metrics({ font: head, weight: wt }), pitch = (bot - top) / n, s = Math.min(mm(9.5), n > 1 ? (bot - top) / ((n - 1) * 1.12 + m0.cap) : mm(9.5)), wide1 = 0;
        if (v.logo) { P.push(K.logo(env, v.logo, { x: R - mm(18), y: I.y, w: mm(18), h: mm(9) }, { align: 'right', valign: 'top' })); }
        rows.forEach(function (r) { wide1 = Math.max(wide1, Math.min(D.ink(r[1], head, wt).adv - 0.035 * r[1].length, 14.5)); });
        s = Math.min(s, (I.w - (v.logo ? mm(20) : 0)) * 0.97 / wide1); void pitch;
        var step = n > 1 ? Math.min((bot - top - m0.cap * s) / (n - 1), s * 1.3) : 0;
        /* Hindi, Tamil or Arabic among the rows: each takes the height its marks need, the same space between them all. */
        if (rows.some(function (r) { return D.marked(r[1]); })) {
          P.stack(rows.map(function (r, i) { return { id: r[0], name: r[0] === 'site' ? 'Website' : r[0].charAt(0).toUpperCase() + r[0].slice(1), text: r[1], font: head, weight: wt, tr: -0.035, size: s, min: Math.min(s, mm(1.7)), lines: 1, lh: 1.2, gap: s * 0.42, even: 1, color: i === 0 ? ac : p.ink, field: r[2] ? r[0] : null, input: r[0] }; }), { x: I.x, w: I.w - (v.logo ? mm(20) : 0), top: top, h: bot - top });
          return { bg: p.bg, mark: '#1A1A1A' };
        }
        rows.forEach(function (r, i) {
          P.t({ id: r[0], name: r[0] === 'site' ? 'Website' : r[0].charAt(0).toUpperCase() + r[0].slice(1), text: r[1], font: head, weight: wt, tr: -0.035, size: s, min: Math.min(s, mm(1.7)), lines: 1, lh: 1.2, color: i === 0 ? ac : p.ink, x: I.x, w: I.w - (v.logo && i < 3 ? mm(20) : 0), top: top + i * step, field: r[2] ? r[0] : null, input: r[0] });
        });
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        var bg = p.a, ink = on(bg, [p.bg]), sp = { id: 'back-company', name: 'Company', text: [word, v.tagline].filter(Boolean).join('. ') + (v.tagline ? '.' : ''), font: head, weight: 700, tr: -0.035, lh: 1.12, color: ink, x: I.x, w: wide && code ? I.w - Q - mm(5) : I.w, h: wide || !code ? I.h : I.h - Q - mm(5), lines: 9, max: mm(9.5) }, s = P.big(sp);
        P.t(Object.assign({}, sp, { size: s, min: s, top: I.y - mm(0.5) }));
        codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, bg, ink, { caption: false });
        return { bg: bg, mark: ink };
      }],
      corners: [function (P) {
        var ink = p.ink, cw = I.w * 0.5 - mm(2), f = { size: mm(wide ? 4 : tall ? 3.3 : 3.7), min: mm(2), weight: 400, lh: 1.08, lines: 3 }, xr = R - cw;
        P.t(nameOf(Object.assign({}, f, { x: I.x, w: cw, top: I.y, color: C.ensure(p.a, p.bg, 4.6) })));
        if (v.role) P.t(role(ink, Object.assign({}, f, { x: xr, w: cw, al: 'right', top: I.y })));
        if (v.logo) P.push(K.logo(env, v.logo, { x: W / 2 - mm(9), y: H / 2 - mm(6), w: mm(18), h: mm(12) }, { align: 'center' }));
        else if (v.company) P.t(sm('company', 'Company', v.company, ink, { size: mm(2.3), f: 'Instrument Sans', weight: 500, al: 'center', x: W / 2 - I.w * 0.3, w: I.w * 0.6, mid: H / 2, lines: 2 }));
        var bl = [v.address ? 'address' : null, v.phone ? 'phone' : null].filter(Boolean), br = [v.email ? 'email' : null, v.site ? 'site' : null].filter(Boolean);
        var pick = function (ids, al, x) { var c = contact(ink, Object.assign({}, f, { al: al, lines: 3, gap: mm(1.7) })).filter(function (r) { return ids.indexOf(r.id) >= 0; }); if (c.length) P.stack(c, { x: x, w: cw, al: al, base: Bt, h: I.h * 0.36 }); };
        pick(bl, 'left', I.x); pick(br, 'right', xr);
        return { bg: p.bg, mark: '#1A1A1A' };
      }, function (P) {
        var bg = p.ink === p.a ? p.ink : p.a, ink = on(bg, [p.bg]), q = Q * 0.94;
        codeAt(P, W / 2 - q / 2, H / 2 - q / 2, q, bg, ink, { caption: false });
        var f = { size: mm(wide ? 4 : 3.7), min: mm(2.2), weight: 400, lh: 1.08, lines: 4 };
        P.t(Object.assign({ id: 'back-company', name: 'Company', text: word, font: head, color: ink, x: I.x, w: code && wide ? (I.w - q) / 2 - mm(3) : I.w, top: I.y }, f));
        if (v.tagline) P.t(Object.assign(sm('tagline', 'Line', v.tagline, ink, f), { x: code && wide ? W / 2 + q / 2 + mm(3) : I.x, w: code && wide ? (I.w - q) / 2 - mm(3) : I.w, base: Bt, al: 'right' }));
        return { bg: bg, mark: ink };
      }],
      overprint: [function (P) {
        var ls = K.initials(word, 2) || 'A', l1 = D.letters(ls)[0], l2 = D.letters(ls)[1] || D.letters(String(v.name).toUpperCase())[1] || l1, capH = wide ? T.h * 0.9 : T.w * (tall ? 0.86 : 0.72), g1 = D.glyphBox(l1, head, 400, capH), g2 = D.glyphBox(l2, head, 400, capH), over = Math.min(g1.w, g2.w) * 0.36, tw = g1.w + g2.w - over, lim = wide ? T.w * 0.56 : T.w - mm(9), k = Math.min(1, lim / tw), tallest = Math.max(g1.h, g2.h), high = D.marked(l1 + l2);
        if (high) k = Math.min(k, (wide ? T.h * 0.82 : T.w * 0.8) / (tallest * 1.08));   /* letters that stand taller than capitals stay on the card */
        var gh = (high ? tallest : capH) * k; capH *= k; var x = T.x + T.w - tw * k - mm(4.5), y = wide ? T.y + (T.h - gh) / 2 - mm(1) : T.y + mm(4.5), dy = gh * 0.08;
        P.glyph(l1, { font: head, weight: 400, capH: capH, x: x, y: y - (wide ? dy / 2 : 0), color: p.a, name: 'First letter' });
        P.glyph(l2, { font: head, weight: 400, capH: capH, x: x + (g1.w - over) * k, y: y + (wide ? dy : dy * 1.4), color: p.c, name: 'Second letter', blend: 'multiply' });
        var w = wide ? x - I.x - mm(3) : I.w, bf = 'Archivo';
        if (wide) {
          var a = P.stack([nameOf({ font: bf, weight: 700, size: mm(4.3), min: mm(2.3), color: p.ink, lines: 3 }), role(p.ink, { f: bf, lines: 3, lh: 1.2 })], { x: I.x, w: w, top: I.y });
          var c = contact(p.ink, { f: bf, lines: 2, size: mm(2.4) }); if (v.company && !v.logo) c.unshift(sm('company', 'Company', v.company, p.ink, { f: bf, weight: 700, lines: 2, size: mm(2.4) }));
          if (v.logo) P.push(K.logo(env, v.logo, { x: I.x, y: a.base + mm(2.5), w: w, h: mm(6) }, { valign: 'top' }));
          P.stack(c, { x: I.x, w: w, base: Bt, h: Bt - a.base - mm(v.logo ? 10 : 3) });
        } else {
          var yb = y + gh + dy * 1.4 + mm(4), l = [nameOf({ font: bf, weight: 700, size: mm(4.6), color: p.ink }), role(p.ink, { f: bf })], c2 = contact(p.ink, { f: bf, gap: mm(1.2) });
          if (v.company && !v.logo) c2.unshift(sm('company', 'Company', v.company, p.ink, { f: bf, weight: 700 }));
          if (tall) P.stack(l.concat([{ space: mm(1.4) }], c2), { x: I.x, w: I.w, base: Bt, h: Bt - yb });
          else { P.stack(l, { x: I.x, w: I.w * 0.44, base: Bt, h: Bt - yb }); P.stack(c2, { x: I.x + I.w * 0.5, w: I.w * 0.5, base: Bt, h: Bt - yb }); }
        }
        return { bg: p.bg, mark: '#8A8A8A' };
      }, function (P) {
        var r = T.h * (wide ? 0.62 : 0.4), y = T.y + T.h * (wide ? 0.5 : 0.2);
        P.circle(T.x + T.w * 0.18, y, r, p.a, { name: 'First ink' });
        P.circle(T.x + T.w * (wide ? 0.5 : 0.86), y, r, p.c, { name: 'Second ink', blend: 'multiply' });
        var ink = on(p.bg);
        if (code) { P.rect(R - Q - mm(3), wide ? 0 : Bt - Q - mm(3), W, H * 2, p.bg, { id: 'panel', name: 'Clear side' }); codeAt(P, R - Q, Bt - Q, Q, p.bg, ink, { caption: false }); }
        else P.rect(0, Bt - mm(12), W, H, p.bg, { id: 'panel', name: 'Clear side' });
        var tw = code ? I.w - Q - mm(5) : I.w;
        P.stack([{ id: 'back-company', name: 'Company', text: word, font: 'Archivo', weight: 700, size: mm(3.6), min: mm(2.2), lines: 3, lh: 1.06, color: ink, gap: mm(1.6) }, v.tagline ? sm('tagline', 'Line', v.tagline, ink, { f: 'Archivo', lines: 4, lh: 1.2, size: mm(2.4) }) : null], wide && code ? { x: R - Q, w: Q, top: I.y, h: I.h - Q - mm(4) } : { x: I.x, w: tw, base: Bt, h: code ? Q : mm(9) });
        return { bg: p.bg, mark: '#8A8A8A' };
      }]
    };
    function bodyFont(f) { return f; }
    /* A six-armed star, cut from three bars. */
    function star(P, cx, cy, r, color, id) {
      var w = r * 0.36, out = '';
      for (var i = 0; i < 3; i++) out += '<rect x="' + (cx - w / 2).toFixed(1) + '" y="' + (cy - r).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (2 * r).toFixed(1) + '" transform="rotate(' + (i * 60) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')"/>';
      P.draw(id || 'star', id ? 'Small star' : 'Star', cx - r * 1.03, cy - r * 1.03, r * 2.06, r * 2.06, '<g fill="' + color + '">' + out + '</g>');
    }
    /* Company, line and code on a quiet ground: the back of designs whose front does the talking. */
    function plainBack(P, bg, ink, font, o) {
      o = o || {};
      var tw = wide && code ? I.w - Q - mm(6) : I.w;
      P.stack([{ id: 'back-company', name: 'Company', text: word, font: font, weight: o.wt, size: mm(o.size || 6.6), min: mm(3), lines: 3, lh: 1.02, tr: o.tr || -0.01, color: ink, gap: mm(2.4) }, v.tagline ? sm('tagline', 'Line', v.tagline, ink, { lines: 3, size: mm(2.8), f: o.body || font, weight: 400 }) : null], { x: I.x, w: tw, top: I.y, h: wide || !code ? I.h : I.h - Q - mm(7) });
      codeAt(P, wide ? R - Q : I.x, Bt - Q, Q, o.tile ? '#888888' : bg, ink, { caption: false });
      return { bg: bg || p.bg, mark: ink };
    }

    var sides = DRAW[def.id].map(function (fn, i) {
      var vals = {}, P = side(vals), r = fn(P) || {}, pg = env.page(r.bg || p.bg);
      pg.layers = P.L.concat(K.trimMarks(env, b, { color: r.mark, guides: v.guides, safe: mm(3), id: 'crop-marks' }));
      pg.values = vals;
      return { page: pg, layers: P.L, bg: r.bg || p.bg, vals: vals, spill: r.spill, i: i };
    });
    var pages = sides.map(function (s) { return s.page; }).concat(D.sheets(env, K, { paper: v.paper, W: W, H: H, trim: { w: T.w, h: T.h }, bleed: b, title: 'Business cards', sides: sides }));
    return { name: 'Business card - ' + v.name, pages: pages };
  }

  function go(K, X, D) {
    D.family(MODERN);
    M.cardPayload = function (v) { return payload(v, K); };
    M.register({
      id: 'businesscard',
      name: 'Business card',
      category: 'Business',
      summary: 'Front and back with bleed and crop marks, a QR contact card, and a print sheet.',
      keywords: ['business card', 'visiting card', 'name card', 'contact card', 'vcard', 'qr', 'bleed', 'print', 'card', 'networking'],
      sizes: [K.size('card-85x55', '85×55', 85, 55, 3), K.size('card-us', '3.5×2 in', 88.9, 50.8, 3.175), K.size('card-90x54', '90×54', 90, 54, 3), K.size('card-square', 'Square', 65, 65, 3), K.size('card-tall', 'Tall', 55, 85, 3)],
      maxPages: 4,
      inputs: [
        { key: 'name', label: 'Name', type: 'text', required: true, max: 40, placeholder: 'Priya Nair' },
        { key: 'role', label: 'Role', type: 'text', max: 44, placeholder: 'Founder' },
        { key: 'company', label: 'Company', type: 'text', max: 40, placeholder: 'Northwind Studio' },
        { key: 'phone', label: 'Phone', type: 'text', max: 28, placeholder: '+44 20 7946 0101' },
        { key: 'email', label: 'Email', type: 'text', max: 48, placeholder: 'priya@northwind.example' },
        { key: 'site', label: 'Website', type: 'text', max: 48, placeholder: 'northwind.example' },
        { key: 'address', label: 'Address', type: 'text', max: 80, placeholder: '14 Canal Street, Manchester M1 3HE' },
        { key: 'tagline', label: 'Line for the back', type: 'text', max: 60, placeholder: 'Brand and web design' },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'photo', label: 'Photo', type: 'photo', hint: 'Used by the Photo style.' },
        { key: 'qr', label: 'QR code', type: 'choice', default: 'vcard', options: [{ id: 'vcard', name: 'Contact card' }, { id: 'site', name: 'Website' }, { id: 'none', name: 'None' }], hint: 'A contact card saves your details to a phone. It goes on the back.' },
        { key: 'guides', label: 'Trim and safe-area guides', type: 'toggle', default: false, hint: 'Dashed lines for checking. Turn off before you print.' },
        { key: 'paper', label: 'Print sheets', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }], hint: 'Adds a sheet of fronts and a sheet of backs with cut marks, for printing on both sides.' },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: D.styles(X.styles([{ id: 'minimal', name: 'Minimal', hint: 'White, a short colour rule, the logo on the right.' }, { id: 'split', name: 'Split colour', hint: 'A colour panel with initials or the logo beside the details.' },
        { id: 'monogram', name: 'Monogram', hint: 'Initials in a double ring on warm paper.' }, { id: 'photo', name: 'Photo', hint: 'Your photo fills one side of the card.' },
        { id: 'centred', name: 'Centred', hint: 'Everything centred under the logo, a quiet serif name.' }, { id: 'dark', name: 'Dark', hint: 'Charcoal card with a gold accent.' },
        { id: 'stripe', name: 'Side stripe', hint: 'A bright stripe along one edge.' }, { id: 'qr', name: 'Large QR', hint: 'A big contact code on the front.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { name: 'Priya Nair', role: 'Founder', company: 'Northwind Studio', phone: '+44 20 7946 0101', email: 'priya@northwind.example', site: 'northwind.example',
        address: '14 Canal Street, Manchester M1 3HE', tagline: 'Brand and web design', photo: 'sample:portrait-02', qr: 'vcard', paper: 'none' }, styles: MODERN.reduce(function (o, m) { o[m.id] = D.words(m.id, ['name', 'role', 'company', 'phone', 'email', 'site', 'address', 'tagline', 'photo']); return o; }, {}) },
      ui: K.many('businesscard', LIST),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, D);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, mm = env.print.mm, style = env.style;
        var T = Object.assign({}, S[style] || S.minimal);
        if (v.accent) T.accent = v.accent;
        var b = mm(env.size.id === 'card-us' ? 3.175 : 3), tw = W - 2 * b, th = H - 2 * b;
        var wide = tw > th * 1.2, pad = mm(5);
        var inner = { x: b + pad, y: b + pad, w: tw - 2 * pad, h: th - 2 * pad };
        var code = payload(v, K), nk = T.nameK || 1;

        function ident(ink, acc, kicker) {
          return [
            kicker && v.company && !v.logo ? { id: 'company', name: 'Company', text: v.company, font: T.body, weight: 700, size: mm(2.3), min: mm(1.8), maxLines: 2, uppercase: true, tracking: 0.14, color: acc, gap: mm(1.6), input: 'company' } : null,
            { id: 'name', name: 'Name', text: v.name, font: T.head, weight: T.headW, size: mm(4.7 * nk), min: mm(2.9), maxLines: 2, lineHeight: 1.08, tracking: -0.005, color: ink, gap: mm(0.9), field: 'name', input: 'name' },
            v.role ? { id: 'role', name: 'Role', text: v.role, font: T.body, weight: T.roleCaps ? 700 : 400, size: mm(T.roleCaps ? 2.25 : 2.7), min: mm(1.8), maxLines: 2, uppercase: !!T.roleCaps, tracking: T.roleCaps ? 0.14 : 0, color: acc, field: 'role', fallback: true, input: 'role' } : null
          ];
        }
        function contact(ink) {
          return [['phone', 'Phone', v.phone, 1], ['email', 'Email', v.email, 1], ['site', 'Website', v.site, 0], ['address', 'Address', v.address, 0]].map(function (r) {
            return r[2] ? { id: r[0], name: r[1], text: r[2], font: T.body, weight: 400, size: mm(2.5), min: mm(1.9), maxLines: r[0] === 'address' ? 2 : 1, balance: r[0] === 'address', lineHeight: 1.28, color: ink, gap: mm(0.5),
              field: r[3] ? r[0] : null, fallback: true, input: r[0] } : null;
          });
        }
        function brand(ink, hmm, big) {
          if (v.logo) return [{ h: mm(hmm || 9), fixed: true, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: this.al }); }, al: 'left' }];
          return v.company ? [{ id: 'company', name: 'Company', text: v.company, font: T.head, weight: T.headW, size: mm(big ? 5.2 * nk : 3.1 * nk), min: mm(2.1), maxLines: 3, lineHeight: 1.1, color: ink, input: 'company' }] : [];
        }
        function aligned(items, al) { items.forEach(function (it) { if (it && it.make) it.al = al; }); return items; }
        function col(box, al, parts, vals) { ['top', 'mid', 'bottom'].forEach(function (k) { if (parts[k]) aligned(parts[k], al); }); return K.column(env, box, al, parts, vals, mm(2)); }
        function rule(acc, w) { return { h: mm(0.45), fixed: true, gap: mm(2), make: function (x, y, bw) { var rw = mm(w || 9); return env.rect({ id: 'rule', name: 'Rule', x: this.al === 'center' ? x + (bw - rw) / 2 : x, y: y, w: rw, h: mm(0.45), fill: acc }); } }; }

        function front(vals) {
          var L = [], bg = T.bg, ink = T.ink, acc = C.ensure(T.accent, bg, 4.5), muted = C.readable(bg, [T.muted, ink]);
          var markCol = C.isDark(bg) ? '#FFFFFF' : '#1A1A1A', s, box, q;
          if (style === 'split') {
            var on = C.readable(T.accent, ['#FFFFFF', T.ink]);
            if (wide) {
              s = b + tw * 0.37;
              L.push(env.rect({ id: 'panel', name: 'Colour panel', x: 0, y: 0, w: s, h: H, fill: T.accent }));
              L = L.concat(col({ x: b + pad, y: inner.y, w: s - b - 2 * pad, h: inner.h }, 'left', { mid: v.logo || v.company ? brand(on, 11) : [{ id: 'mark', name: 'Initials', text: K.initials(v.name), font: T.head, weight: T.headW, size: mm(11), min: mm(5), maxLines: 1, color: on }] }, vals));
              L = L.concat(col({ x: s + pad, y: inner.y, w: W - b - pad - s - pad, h: inner.h }, 'left', { top: ident(ink, acc), bottom: contact(muted) }, vals));
            } else {
              s = b + th * 0.34;
              L.push(env.rect({ id: 'panel', name: 'Colour panel', x: 0, y: 0, w: W, h: s, fill: T.accent }));
              L = L.concat(col({ x: inner.x, y: inner.y, w: inner.w, h: s - inner.y - pad * 0.8 }, 'left', { mid: v.logo || v.company ? brand(on, 10) : [{ id: 'mark', name: 'Initials', text: K.initials(v.name), font: T.head, weight: T.headW, size: mm(10), min: mm(5), maxLines: 1, color: on }] }, vals));
              L = L.concat(col({ x: inner.x, y: s + pad * 0.8, w: inner.w, h: H - b - pad - s - pad * 0.8 }, 'left', { top: ident(ink, acc), bottom: contact(muted) }, vals));
            }
            markCol = '#8A8A8A';
          } else if (style === 'monogram') {
            var d = wide ? Math.min(inner.h * 0.68, mm(25)) : Math.min(inner.w * 0.42, mm(22));
            var cx = wide ? inner.x : inner.x + (inner.w - d) / 2, cy = wide ? inner.y + (inner.h - d) / 2 : inner.y;
            if (v.logo) L.push(K.logo(env, v.logo, { x: cx, y: cy, w: d, h: d }, { align: 'center' }));
            else {
              L.push(env.ellipse({ id: 'ring', name: 'Ring', x: cx, y: cy, w: d, h: d, fill: { type: 'none' }, stroke: { width: mm(0.35), color: acc } }));
              L.push(env.ellipse({ id: 'ring-2', name: 'Ring', x: cx + mm(1.1), y: cy + mm(1.1), w: d - mm(2.2), h: d - mm(2.2), fill: { type: 'none' }, stroke: { width: mm(0.12), color: acc } }));
              var it = env.text({ id: 'mark', name: 'Initials', text: K.initials(v.name), x: cx + d * 0.14, y: cy, w: d * 0.72, h: d, font: T.head, weight: 700, size: d * 0.44, min: d * 0.2, maxLines: 1, align: 'center', valign: 'middle', color: acc });
              L.push(it);
            }
            box = wide ? { x: inner.x + d + mm(6), y: inner.y, w: inner.w - d - mm(6), h: inner.h } : { x: inner.x, y: inner.y + d + mm(4), w: inner.w, h: inner.h - d - mm(4) };
            L = L.concat(col(box, wide ? 'left' : 'center', { mid: ident(ink, acc, true).concat([{ h: mm(1.6), fixed: true, make: function () { return null; } }], contact(muted)) }, vals));
          } else if (style === 'photo') {
            s = wide ? b + tw * 0.38 : b + th * 0.42;
            var ph = env.photo(wide ? { id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: s, h: H, label: 'Your photo' } : { id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: s, label: 'Your photo' });
            L.push(K.bind(ph, 'photo', 'cover'));
            box = wide ? { x: s + pad, y: inner.y, w: W - b - pad - s - pad, h: inner.h } : { x: inner.x, y: s + pad * 0.8, w: inner.w, h: H - b - pad - s - pad * 0.8 };
            L = L.concat(col(box, 'left', { top: ident(ink, acc, true), bottom: contact(muted) }, vals));
            markCol = '#8A8A8A';
          } else if (style === 'centred') {
            L = L.concat(col(inner, 'center', { top: brand(ink, 8), mid: ident(ink, acc).concat([{ h: mm(1.8), fixed: true, make: function () { return null; } }, rule(acc, 8)]), bottom: contact(muted) }, vals));
          } else if (style === 'dark') {
            if (wide) {
              L = L.concat(col({ x: inner.x, y: inner.y, w: inner.w * 0.46, h: inner.h }, 'left', { top: brand(acc, 9), bottom: ident(ink, acc) }, vals));
              L = L.concat(col({ x: inner.x + inner.w * 0.48, y: inner.y, w: inner.w * 0.52, h: inner.h }, 'right', { bottom: contact(muted) }, vals));
            } else L = L.concat(col(inner, 'left', { top: brand(acc, 9), mid: ident(ink, acc), bottom: contact(muted) }, vals));
          } else if (style === 'stripe') {
            s = mm(6.5);
            var onS = C.readable(T.accent, [T.ink, '#FFFFFF']);
            if (wide) {
              L.push(env.rect({ id: 'stripe', name: 'Stripe', x: 0, y: 0, w: b + s, h: H, fill: T.accent }));
              box = { x: b + s + pad, y: inner.y, w: W - b - pad - (b + s + pad), h: inner.h };
              L = L.concat(col({ x: box.x, y: box.y, w: box.w * 0.62, h: box.h }, 'left', { top: ident(ink, acc), bottom: contact(muted) }, vals));
              L = L.concat(col({ x: box.x + box.w * 0.64, y: box.y, w: box.w * 0.36, h: box.h }, 'right', { top: brand(ink, 9) }, vals));
            } else {
              L.push(env.rect({ id: 'stripe', name: 'Stripe', x: 0, y: 0, w: W, h: b + s, fill: T.accent }));
              L = L.concat(col({ x: inner.x, y: b + s + pad * 0.8, w: inner.w, h: H - b - pad - (b + s + pad * 0.8) }, 'left', { top: brand(ink, 9), mid: ident(ink, acc), bottom: contact(muted) }, vals));
            }
            markCol = C.isDark(onS) ? '#1A1A1A' : '#8A8A8A';
          } else if (style === 'qr') {
            var text = code || K.vcard(v);
            if (wide) {
              q = Math.min(inner.h, inner.w * 0.42);
              L = L.concat(K.qrTile(env, text, inner.x + inner.w - q, inner.y + (inner.h - q) / 2, q, { key: 'qr', stroke: C.mix(bg, ink, 0.18) }));
              L = L.concat(col({ x: inner.x, y: inner.y, w: inner.w - q - mm(4), h: inner.h }, 'left', { top: ident(ink, acc, true), bottom: contact(muted) }, vals));
            } else {
              q = Math.min(inner.w * 0.7, inner.h * 0.44);
              L = L.concat(col(inner, 'left', { top: ident(ink, acc, true), mid: [{ h: q, make: function (x, y, w, h) { return K.qrTile(env, text, x, y, h, { key: 'qr', stroke: C.mix(bg, ink, 0.18) }); } }], bottom: contact(muted) }, vals));
            }
            vals.qr = text;
          } else {
            if (wide) {
              L = L.concat(col({ x: inner.x, y: inner.y, w: inner.w * 0.62, h: inner.h }, 'left', { top: ident(ink, acc).concat([{ h: mm(2), fixed: true, make: function () { return null; } }, rule(acc, 9)]), bottom: contact(muted) }, vals));
              L = L.concat(col({ x: inner.x + inner.w * 0.64, y: inner.y, w: inner.w * 0.36, h: inner.h }, 'right', { top: brand(ink, 9) }, vals));
            } else L = L.concat(col(inner, 'left', { top: brand(ink, 9), mid: ident(ink, acc).concat([{ h: mm(2), fixed: true, make: function () { return null; } }, rule(acc, 9)]), bottom: contact(muted) }, vals));
          }
          return { layers: L, mark: markCol, bg: bg };
        }
        function back(vals) {
          var bg = T.back === 'accent' ? T.accent : T.back === 'ink' ? T.ink : T.bg;
          var ink = C.readable(bg, ['#FFFFFF', T.ink, '#16131C']), soft = C.readable(bg, [C.mix(ink, bg, 0.25), ink]);
          var L = [env.rect({ id: 'back-bg', name: 'Background', x: 0, y: 0, w: W, h: H, fill: bg })];
          var hasQr = !!code && style !== 'qr';
          var words = brand(style === 'dark' ? C.ensure(T.accent, bg, 4.5) : ink, 12, true);
          if (!words.length) words = [{ id: 'back-name', name: 'Name', text: v.name, font: T.head, weight: T.headW, size: mm(5 * nk), min: mm(2.6), maxLines: 2, lineHeight: 1.1, color: ink }];
          words[words.length - 1].gap = mm(1.6);
          if (v.tagline) words.push({ id: 'tagline', name: 'Line', text: v.tagline, font: T.body, weight: 400, size: mm(2.6), min: mm(1.9), maxLines: 2, lineHeight: 1.3, color: soft, gap: mm(1), input: 'tagline' });
          if (v.site && (style === 'qr' || !hasQr || v.qr === 'vcard')) words.push({ id: 'back-site', name: 'Website', text: v.site, font: T.body, weight: 700, size: mm(2.4), min: mm(1.9), maxLines: 1, color: ink });
          var cap = { id: 'qr-caption', name: 'Code caption', text: v.qr === 'site' ? 'Visit the website' : 'Save my contact', font: T.body, weight: 700, size: mm(2), min: mm(1.7), maxLines: 2, uppercase: true, tracking: 0.12, color: soft };
          if (!hasQr) L = L.concat(col(inner, 'center', { mid: words }, vals));
          else if (wide) {
            var q = Math.min(inner.h * 0.86, mm(27)), qx = inner.x + inner.w - q, qy = inner.y + (inner.h - q - mm(4.4)) / 2;
            L = L.concat(K.qrTile(env, code, qx, qy, q, { key: 'qr' }));
            L.push(env.text(Object.assign({}, cap, { x: qx, y: qy + q + mm(1.4), w: q, align: 'center', maxLines: 1 })));
            L = L.concat(col({ x: inner.x, y: inner.y, w: inner.w - q - mm(5), h: inner.h }, 'left', { mid: words }, vals));
          } else {
            var q2 = Math.min(inner.w * 0.66, inner.h * 0.42, mm(28));
            L = L.concat(col(inner, 'center', { mid: words.concat([{ h: mm(3), fixed: true, make: function () { return null; } },
              { h: q2, fixed: true, gap: mm(1.6), make: function (x, y, w, h) { return K.qrTile(env, code, x + (w - h) / 2, y, h, { key: 'qr' }); } }, cap]) }, vals));
          }
          if (hasQr) vals.qr = code;
          return { layers: L, mark: C.isDark(bg) ? '#FFFFFF' : '#1A1A1A', bg: bg };
        }

        var fv = {}, bv = {}, F = front(fv), B = back(bv);
        var p1 = env.page(F.bg), p2 = env.page(B.bg);
        p1.layers = F.layers.concat(K.trimMarks(env, b, { color: F.mark, guides: v.guides, safe: mm(3) }));
        p2.layers = B.layers.concat(K.trimMarks(env, b, { color: B.mark, guides: v.guides, safe: mm(3), id: 'crop-marks' }));
        p1.values = fv; p2.values = bv;
        var pages = [p1, p2];
        if (v.paper === 'a4' || v.paper === 'letter') {
          [[F, fv, false], [B, bv, true]].forEach(function (side) {
            var src = side[2] ? [env.rect({ id: 'card-bg', name: 'Card', x: 0, y: 0, w: W, h: H, fill: side[0].bg })].concat(side[0].layers.slice(1)) : [env.rect({ id: 'card-bg', name: 'Card', x: 0, y: 0, w: W, h: H, fill: side[0].bg })].concat(side[0].layers);
            var pg = K.sheet(env, { paper: v.paper, trim: { w: tw, h: th }, bleed: b, back: side[2], duplex: true, title: 'Business cards',
              draw: function (x, y, i) { return K.copy(src, x, y, i + 1); } });
            pg.values = side[1];
            pages.push(pg);
          });
        }
        return { name: 'Business card — ' + v.name, pages: pages };
      }
    });
  }
  /* Needs the print kit, the look library and the modern drawing kit; they load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
