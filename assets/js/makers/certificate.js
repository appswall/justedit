/* Quick maker: certificates (award, completion, participation, appreciation, attendance). The recipient, the reason
   and the date are template fields, so Create many can fill one certificate per row of a class or staff list. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var KIND = {
    award: ['of Achievement', 'is proudly presented to'],
    completion: ['of Completion', 'This certifies that'],
    participation: ['of Participation', 'is presented to'],
    appreciation: ['of Appreciation', 'is presented with thanks to'],
    attendance: ['of Attendance', 'This certifies that']
  };
  var S = {
    classic: { bg: '#FBF6E9', ink: '#2A2118', muted: '#5C4E3C', accent: '#8C6A1E', head: 'Cinzel', headW: 700, caps: true, name: 'Great Vibes', nameW: 400, nameK: 1.3, body: 'EB Garamond', bodyK: 1.08, italic: true, frame: 14 },
    modern: { bg: '#FFFFFF', ink: '#14161B', muted: '#555B66', accent: '#2450D8', head: 'Inter Tight', headW: 700, name: 'Fraunces', nameW: 600, nameK: 0.86, body: 'Inter', left: true, frame: 11 },
    bold: { bg: '#FFFFFF', ink: '#16131C', muted: '#4A4654', accent: '#D8402B', head: 'Archivo Black', headW: 400, caps: true, name: 'Archivo Black', nameW: 400, nameK: 0.74, body: 'Work Sans', frame: 10 },
    academic: { bg: '#FFFFFF', ink: '#14284B', muted: '#44536E', accent: '#A9832F', head: 'Libre Baskerville', headW: 700, name: 'Playfair Display', nameW: 700, nameItalic: true, nameK: 0.9, body: 'Libre Baskerville', bodyK: 0.92, italic: true, frame: 14 },
    playful: { bg: '#FFF7DC', ink: '#2B2340', muted: '#5A5070', accent: '#E8553D', head: 'Fredoka', headW: 700, name: 'Baloo 2', nameW: 800, nameK: 0.95, body: 'Nunito', frame: 15 },
    dark: { bg: '#15171D', ink: '#F5F0E6', muted: '#C9C2B4', accent: '#D2AB62', head: 'Cormorant Garamond', headW: 600, caps: true, name: 'Playfair Display', nameW: 400, nameItalic: true, nameK: 0.92, body: 'Cormorant Garamond', bodyK: 1.18, italic: true, frame: 13 }
  };
  var LIST = [['name', 'reason', 'awarded'],
    ['Amara Okafor', 'for outstanding work in the science fair', '12 November 2026'], ['Leo Fernandes', 'for reading forty books this term', '12 November 2026'],
    ['Mei Tanaka', 'for kindness to every new classmate', '12 November 2026'], ['Yusuf Rahman', 'for the most improved handwriting', '12 November 2026'],
    ['Sofia Petrova', 'for leading the school choir', '12 November 2026'], ['Noah Williams', 'for full attendance all year', '12 November 2026'],
    ['Ananya Iyer', 'for first place in the maths challenge', '12 November 2026'], ['Kwame Mensah', 'for captaining the football team', '12 November 2026'],
    ['Isabella Rossi', 'for a brilliant history project', '12 November 2026'], ['Tomás García', 'for helping in the library every week', '12 November 2026'],
    ['Zoë van der Merwe', 'for creative writing', '12 November 2026'], ['Alexander Montgomery-Featherstonehaugh', 'for perseverance in swimming', '12 November 2026']];

  /* ---------- The looks (docs/MAKERS.md, "Luxury looks"): one layout driven by a look's colours, type and ornament ---------- */

  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color;
    if (v.accent) lk.accent = v.accent;
    var u = Math.min(W, H) / 100, wide = W > H, bg = X.under(C, lk);
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6);
    var P = lk.foil || acc, dark = C.isDark(bg);
    var foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var page = env.page(X.background(lk)), L = [], vals = {};
    var kind = KIND[v.kind] || KIND.award, head = v.title || 'Certificate', sub = v.title ? '' : kind[0];
    var left = !!lk.left, al = left ? 'left' : 'center', bk = lk.bodyK || 1, air = lk.airy ? 1.18 : 1;
    var inn = X.INNER[lk.orn] || 9, mx = (left ? Math.max(12, inn + 2) : inn + 4) * u * air, top = (inn + 1.5) * u * air, bottom = (inn + 0.5) * u;
    if (lk.orn === 'heavy') top = 14 * u;
    if (lk.orn === 'rules' || lk.orn === 'stripe-double') { top = 12 * u; bottom = 11 * u; }
    if (lk.orn === 'wave' || lk.orn === 'stripes') bottom = 14 * u;
    L.push(X.ornament(env, lk, { x: 0, y: 0, w: W, h: H }, 0, u, { P: P, acc: acc, ink: ink, bg: bg }));

    /* A crest over the words: a shield with the issuer's initials, laurels under it. */
    var crestH = 0;
    if (lk.orn === 'crest' || lk.orn === 'laurel') {
      var cw = 9 * u, ch = 11 * u, cA = X.art(env);
      if (lk.orn === 'crest') { cA.shield(W / 2, top + ch / 2, cw, ch, P, Math.max(1.2, 0.2 * u), ink); cA.laurel(W / 2, top + ch * 0.42, ch * 0.78, P, { leaves: 8, span: 1.9 }); }
      else { cA.laurel(W / 2, top + ch * 0.4, ch * 0.62, P, { leaves: 9, span: 2.2, leaf: ch * 0.12 }); }
      L.push(X.layer(env, cA, 'crest', 'Crest'));
      var ini = K.initials(v.issuer || v.name, 2) || 'A';
      L.push(env.text({ id: 'crest-mark', name: 'Crest initials', text: ini, x: W / 2 - cw * 0.4, y: top + ch * (lk.orn === 'crest' ? 0.12 : 0.18), w: cw * 0.8, h: ch * 0.6, font: lk.orn === 'crest' ? 'Cinzel' : lk.head, weight: 600, size: ch * 0.34, min: ch * 0.18, maxLines: 1, align: 'center', valign: 'middle',
        color: lk.orn === 'crest' ? C.ensure(lk.accent, ink, 4.6) : accText, fill: lk.orn === 'crest' ? X.foilFill(C, lk.foil, ink, 14) : foil }));
      crestH = ch + 2.6 * u;
    }

    /* Signatures and the seal along the foot. */
    var sigs = [[v.sig1name, v.sig1role], [v.sig2name, v.sig2role]].filter(function (s) { return s[0] || s[1]; });
    var sealKind = v.seal || 'seal', hasSeal = sealKind !== 'none';
    var sealW = (left && !wide ? 13 : 15) * u, sealH = sealKind === 'ribbon' ? sealW * 1.45 : sealW;
    var sw = (wide ? 28 : 25) * u, sigH = 11.6 * u;
    var footH = Math.max(sigs.length ? sigH : 0, hasSeal ? sealH : 0), footY = H - bottom - footH;
    var xs = [], sealX = (W - sealW) / 2;
    if (left) { xs = [mx, mx + sw + 6 * u]; sealX = W - mx - sealW; }
    else if (sigs.length === 2) { var off = (wide ? 36 : 25) * u; xs = [W / 2 - off - sw / 2, W / 2 + off - sw / 2]; }
    else if (sigs.length === 1 && hasSeal) { var o1 = (wide ? 24 : 18) * u; xs = [W / 2 - o1 - sw / 2]; sealX = W / 2 + o1 - sealW / 2; }
    else if (sigs.length === 1) xs = [(W - sw) / 2];
    var small = lk.small || lk.body;
    sigs.forEach(function (s, i) {
      var x = xs[i], y = H - bottom - sigH + 5.4 * u, n = i + 1;
      L.push(env.line({ id: 'sig-line-' + n, name: 'Signature line ' + n, x: x, y: y, w: sw, width: Math.max(2, 0.12 * u), color: lk.foil && dark ? C.ensure(X.foilTone(lk.foil), bg, 3) : muted }));
      y += 1.2 * u;
      if (s[0]) { var a = env.text({ id: 'sig-name-' + n, name: 'Signature name ' + n, text: s[0], x: x, y: y, w: sw, font: lk.body, weight: Math.max(500, lk.bodyW || 400), size: 2 * u * bk, min: 1.45 * u, maxLines: 2, lineHeight: 1.15, align: al, color: ink }); L.push(a); y += a.h + 0.2 * u; }
      if (s[1]) L.push(env.text({ id: 'sig-role-' + n, name: 'Signature role ' + n, text: s[1], x: x, y: y, w: sw, font: small, weight: 400, size: 1.5 * u, min: 1.25 * u, maxLines: 2, lineHeight: 1.2, uppercase: true, tracking: 0.14, align: al, color: muted }));
    });
    if (hasSeal) {
      var sA = new X.Art(sealW, sealH, env.random), r = sealW / 2 * 0.96;
      var sc = lk.foil ? lk.foil : acc, mk = lk.foil ? (dark ? bg : C.mix(bg, '#FFFFFF', 0.3)) : C.readable(acc, [bg, '#FFFFFF']);
      if (lk.orn === 'hairline' || lk.orn === 'swiss' || lk.orn === 'mono' || lk.orn === 'heavy') {
        sA.circle(sealW / 2, sealW / 2, r, ink, Math.max(1.5, 0.12 * u)); sA.circle(sealW / 2, sealW / 2, r * 0.86, ink, Math.max(1, 0.06 * u));
        sA.rosette(sealW / 2, sealW / 2, r * 0.6, ink, Math.max(0.6, 0.04 * u), { lobes: 16, copies: 6, rings: false, steps: 200 });
      } else sA.seal(sealW / 2, sealW / 2, r, sc, mk, { ribbon: sealKind === 'ribbon', tail: lk.foil ? sc : C.mix(acc, dark ? '#FFFFFF' : '#000000', 0.2) });
      L.push(env.svg({ id: 'seal', name: sealKind === 'ribbon' ? 'Ribbon' : 'Seal', x: sealX, y: H - bottom - footH + (footH - sealH) / 2, w: sealW, h: sealH, markup: sA.markup() }));
    }

    /* The words. */
    var titleCaps = lk.caps !== false && !!lk.caps;
    var headItems = [
      crestH ? { h: crestH, fixed: true, make: function () { return null; } } : null,
      v.logo ? { h: 9 * u, gap: 2.6 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } } : null,
      v.issuer ? { id: 'issuer', name: 'Issued by', text: v.issuer, font: small, weight: lk.orn === 'heavy' ? 700 : 500, size: 1.75 * u, min: 1.3 * u, maxLines: 2, uppercase: true, tracking: 0.26, color: lk.orn === 'heavy' ? C.readable(ink, ['#FFFFFF']) : accText, gap: 3.2 * u * air, input: 'issuer' } : null,
      { id: 'title', name: 'Title', text: head, font: lk.head, weight: lk.headW, size: (titleCaps ? 6.4 : 8) * u, min: 3 * u, maxLines: 2, uppercase: titleCaps, tracking: titleCaps ? (lk.track || 0.08) : -0.01, lineHeight: 1.06, color: foil ? accText : ink, fill: foil, gap: (sub ? 1.4 : 0) * u, input: 'title' },
      sub ? { id: 'subtitle', name: 'Kind', text: sub, font: small, weight: 500, size: 2.2 * u, min: 1.5 * u, maxLines: 1, uppercase: true, tracking: 0.3, color: accText } : null
    ];
    /* The heavy look sets the issuer in the black bar at the top, outside the stack. */
    if (lk.orn === 'heavy' && v.issuer) {
      L.push(env.text({ id: 'issuer', name: 'Issued by', text: v.issuer, x: 6 * u, y: 3 * u, w: W - 12 * u, h: 7 * u, font: small, weight: 700, size: 1.9 * u, min: 1.2 * u, maxLines: 1, uppercase: true, tracking: 0.26, valign: 'middle', color: C.readable(ink, ['#FFFFFF']) }));
      headItems[2] = null;
    }
    var nameFont = lk.name || lk.head, nk = lk.nameK || 1;
    var bodyItems = [
      { id: 'line', name: 'Line above the name', text: kind[1], font: lk.body, weight: lk.bodyW || 400, italic: !lk.left, size: 2.4 * u * bk, min: 1.5 * u, maxLines: 2, color: muted, gap: 1.8 * u },
      { id: 'name', name: 'Recipient', text: v.name, font: nameFont, weight: lk.nameW || 400, italic: !!lk.nameI, size: 9.2 * u * nk, min: 3.4 * u, maxLines: wide ? 1 : 2, lineHeight: 1.16, color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: 1.6 * u, field: 'name', input: 'name' },
      { h: Math.max(2, 0.2 * u), fixed: true, gap: 2.8 * u, make: function (x, y, w) {
        var rw = Math.min(w, (wide ? 44 : 40) * u), rx = left ? x : x + (w - rw) / 2, dA = X.art(env);
        if (left) dA.rule(rx, y, rx + rw * 0.4, y, P, Math.max(2, 0.3 * u));
        else if (lk.orn === 'hairline' || lk.orn === 'rules' || lk.orn === 'heavy') dA.rule(rx + rw * 0.3, y, rx + rw * 0.7, y, ink, Math.max(1.5, 0.1 * u));
        else dA.divider(rx + rw / 2, y, rw, P, Math.max(1.2, 0.1 * u), 0.7 * u);
        return X.layer(env, dA, 'rule', 'Rule');
      } },
      v.reason ? { id: 'reason', name: 'Reason', text: v.reason, font: lk.body, weight: lk.bodyW || 400, size: 2.45 * u * bk, min: 1.55 * u, maxLines: 6, lineHeight: 1.45, w: (wide ? 80 : 66) * u, color: ink, gap: 2.8 * u, field: 'reason', fallback: true, input: 'reason' } : null,
      v.date ? { id: 'date', name: 'Date', text: env.date.format(v.date, 'D MMMM YYYY'), font: small, weight: 500, size: 1.7 * u, min: 1.3 * u, maxLines: 1, uppercase: true, tracking: 0.22, color: muted, field: 'awarded', fallback: true } : null
    ];
    var sc0 = wide ? 1.1 : 1.26, nm = bodyItems[1];
    if (!wide && env.fit({ text: v.name, font: nm.font, weight: nm.weight, italic: nm.italic, size: nm.size * sc0, min: nm.size * sc0 * 0.6, maxLines: 1, w: W - 2 * mx }).lineCount === 1) { nm.maxLines = 1; nm.min = nm.size * 0.6; }
    var all = headItems.filter(Boolean);
    all[all.length - 1] = Object.assign({}, all[all.length - 1], { gap: 4.6 * u * air });
    var gapFoot = footH ? 3.4 * u : 0;
    var st = K.stack(env, { x: mx, y: top, w: W - 2 * mx, h: footY - gapFoot - top }, all.concat(bodyItems), { align: al, valign: 'middle', values: vals, scale: sc0 });
    page.layers = L.filter(Boolean).concat(st.layers);
    page.values = vals;
    return { name: 'Certificate — ' + v.name, pages: [page] };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). Formal without the frame: the recipient's name is
     always the largest reading line, one picture carries the design, and there is room to sign. ---------- */
  function sam(kind, name, reason, issuer, s1, r1, s2, r2) { return { kind: kind, name: name, reason: reason, issuer: issuer, sig1name: s1, sig1role: r1, sig2name: s2 || '', sig2role: r2 || '' }; }
  var MODERN = [
    { id: 'monument', name: 'Large name', tags: ['minimal', 'elegant'], hint: 'The recipient’s name as wide as the page, everything else small.', f: 'Instrument Serif', pal: { bg: '#F4F1EA', ink: '#1B1A17', a: '#A8321F' }, sample: sam('award', 'Amara Okafor', 'for outstanding work in the Year 6 science fair, and for helping every team finish on time', 'Riverside Primary School', 'Helen Marsh', 'Head teacher', 'David Osei', 'Class teacher') },
    { id: 'rays', name: 'Rays', tags: ['dark', 'elegant'], hint: 'Quiet rays spread from the seal across a deep blue page.', f: 'Fraunces', pal: { bg: '#12224F', ink: '#F5F1E6', a: '#FF8A5B' }, sample: sam('completion', 'Daniel Kim', 'has completed the twelve-week course in emergency first aid', 'Harbour Training', 'Ruth Adeyemi', 'Course leader', 'Paul Lind', 'Examiner') },
    { id: 'arch', name: 'Arch', tags: ['elegant', 'colourful'], hint: 'Everything stands inside one tall arch of colour.', f: 'Instrument Serif', pal: { bg: '#EFDFD0', ink: '#3A1A10', a: '#8E3B24' }, sample: sam('award', 'Sofia Petrova', 'for leading the city youth choir through its first season', 'Northgate Concert Hall', 'Clara Voss', 'Director', 'Ivan Moreau', 'Conductor') },
    { id: 'medal', name: 'Medal', tags: ['bold', 'playful'], hint: 'A large medal hangs from the top edge on its ribbon.', f: 'Bricolage Grotesque', pal: { bg: '#FFF8EA', ink: '#17204A', a: '#2338D6', c: '#FF7A2F' }, sample: sam('award', 'Kwame Mensah', 'for captaining the football team with courage and good humour', 'Eastfield Sports Club', 'Tom Briggs', 'Coach', 'Aisha Noor', 'Chair') },
    { id: 'waves', name: 'Waves', tags: ['minimal', 'elegant'], hint: 'Fine lines run down one side like the edge of a banknote.', f: 'Newsreader', pal: { bg: '#FFFFFF', ink: '#0F2A2E', a: '#0B7A75' }, sample: sam('completion', 'Lucía Hernández', 'has passed the advanced diploma in marine navigation', 'Institute of Sea Studies', 'Prof. E. Lindqvist', 'Rector', 'J. Okoro', 'Registrar') },
    { id: 'spine', name: 'Spine', tags: ['bold', 'dark'], hint: 'The word Certificate reads up a deep green column.', f: 'League Gothic', pal: { bg: '#10382C', ink: '#F4F1E4', a: '#C9F26B' }, sample: sam('completion', 'Tomas Verne', 'has completed eighty hours of practical horticulture', 'Field & Verge Gardens', 'Nell Hartley', 'Head gardener') },
    { id: 'horizon', name: 'Horizon', tags: ['colourful', 'elegant'], hint: 'The signatures rest in a round of warm colour.', f: 'Instrument Serif', pal: { bg: '#FBEBDD', ink: '#3B1220', a: '#E4502A' }, sample: sam('appreciation', 'Inês Duarte', 'for ten years of early mornings and open doors', 'Sol House', 'Amara Diallo', 'Founder', 'Rui Costa', 'Studio manager') },
    { id: 'initial', name: 'Giant letter', tags: ['bold', 'elegant'], hint: 'The first letter of your organisation, pale and very large.', f: 'Fraunces', pal: { bg: '#FBF3E8', ink: '#2A1512', a: '#B3261E' }, sample: sam('award', 'Ruben Achterberg', 'first prize in the regional wine tasting', 'Rosso Guild', 'Marta Conti', 'President', 'Leo Baart', 'Head judge') },
    { id: 'ripple', name: 'Ripple', tags: ['dark', 'elegant'], hint: 'Fine circles spread out from the seal in the corner.', f: 'Outfit', pal: { bg: '#2B1330', ink: '#F7ECEF', a: '#FF9E7A' }, sample: sam('award', 'Noor Rahimi', 'best original score, short film category', 'Quiet Room Awards', 'Hugo Lam', 'Jury chair') },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'classic'], hint: 'Fine lines, with each part in its own labelled cell.', f: 'Geist', pal: { bg: '#E9ECE6', ink: '#17211B', a: '#17211B' }, sample: sam('attendance', 'Leah Brandt', 'two days of lectures and workshops on timber structures', 'Building Forum Berlin', 'Otto Frank', 'Programme', 'Mina Schulz', 'Host') },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'Two bands of cut shapes hold the page like bookends.', f: 'Jost', pal: { bg: '#FFF6E6', ink: '#1F2A44', a: '#E5533D', c: '#F4B63F', d: '#2F7F79', e: '#F3D9C6' }, sample: sam('participation', 'Leo Fernandes', 'for building, breaking and rebuilding the tallest tower of the week', 'Casa Bloque Holiday Club', 'Paloma Ruiz', 'Club leader', 'Iker Sanz', 'Workshop') },
    { id: 'haze', name: 'Haze', tags: ['colourful', 'minimal'], hint: 'Soft pools of colour and one calm centred column.', f: 'Figtree', pal: { bg: '#FBE7D3', ink: '#1D1B26', a: '#FF7A45', c: '#7CC6C3', d: '#F9C74F' }, sample: sam('appreciation', 'Chloé Martin', 'with thanks for five years of care, patience and very good coffee', 'Osmia', 'Elio Santoro', 'Founder') }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { arch: { featured: 1 }, monument: { featured: 2 }, medal: { featured: 3 }, rays: { featured: 4 }, waves: { featured: 5 }, tiles: { featured: 6 },
    classic: { tags: ['classic', 'elegant'] }, modern: { tags: ['minimal'] }, bold: { tags: ['bold', 'colourful'] }, academic: { tags: ['classic', 'elegant'] }, playful: { tags: ['playful', 'colourful'] }, dark: { tags: ['dark', 'elegant'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], W = env.W, H = env.H, C = env.color, p = Object.assign({}, def.pal), head = def.f, u = Math.min(W, H) / 100, wide = W > H, m = 9 * u, R = W - m, B = H - m;
    if (v.accent) p.a = v.accent;
    var serif = head === 'Instrument Serif', small = { 'League Gothic': 'Barlow', Fraunces: 'Figtree', 'Instrument Serif': 'Jost', Newsreader: 'Newsreader' }[head] || head, hw = serif || head === 'League Gothic' ? 400 : 600;
    var vals = {}, P = new D.Side(env, K, vals), kind = KIND[v.kind] || KIND.award, title = v.title || 'Certificate ' + kind[0], first = D.firstLetter(v.issuer || title, 'C');
    var sig = [[v.sig1name, v.sig1role], [v.sig2name, v.sig2role]].filter(function (s) { return s[0] || s[1]; }), sealKind = v.seal || 'seal';
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function soft(ink, bg) { return C.readable(bg, [C.mix(ink, bg, 0.24), ink]); }
    function sm(id, name, text, color, o) { return Object.assign({ id: id, name: name, text: text, font: small, weight: 500, size: 2.5 * u, min: 1.5 * u, lines: 1, lh: 1.35, color: color, gap: 2.2 * u }, o); }
    var IT = {
      issuer: function (c, o) { return v.issuer ? sm('issuer', 'Issued by', v.issuer, c, Object.assign({ weight: 600, lines: 2, input: 'issuer' }, o)) : null; },
      title: function (c, o) { return sm('title', 'Title', title, c, Object.assign({ font: head, weight: hw, size: 5.6 * u, min: 3 * u, lines: 2, lh: 1.05, tr: hw === 400 ? 0 : -0.02, gap: 4 * u, input: 'title' }, o)); },
      line: function (c, o) { return sm('line', 'Line above the name', kind[1], c, Object.assign({ gap: 3.4 * u }, o)); },
      name: function (c, o) { return Object.assign({ id: 'name', name: 'Recipient', text: v.name, font: head, weight: hw, size: 12 * u, min: 4 * u, lines: 2, lh: 1.02, tr: hw === 400 ? -0.01 : -0.03, color: c, field: 'name', input: 'name', gap: 4 * u }, o); },
      reason: function (c, o) { return v.reason ? sm('reason', 'Reason', v.reason, c, Object.assign({ weight: 400, size: 2.9 * u, min: 1.7 * u, lines: 6, lh: 1.45, balance: true, field: 'reason', input: 'reason', gap: 3.4 * u }, o)) : null; },
      date: function (c, o) { return v.date ? sm('date', 'Date', env.date.format(v.date, 'D MMMM YYYY'), c, Object.assign({ field: 'awarded' }, o)) : null; }
    };
    function logo(x, y, w, h, al, va) { if (v.logo) P.push(K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al || 'left', valign: va || 'top' })); }
    /* The recipient's name filling a box, on as few lines as looks largest. */
    function bigName(o) {
      var spec = Object.assign(IT.name(o.color), o), s = P.big(spec), z = P.size(Object.assign({}, spec, { size: s, min: s }));
      return P.t(Object.assign({}, spec, { size: s, min: s * 0.6 }, o.centre ? { top: o.top + (o.h - z.h) / 2 } : null));
    }
    /* Signature lines side by side, or one over the other. Returns the top, with room to sign over the line. */
    function sign(o) {
      var n = sig.length, gap = 6 * u, w = o.stackd ? o.w : Math.min((o.w - gap * (n - 1)) / Math.max(n, 1), (o.max || 36) * u), hh = 0, tot = n * w + gap * (n - 1), c = o.color, bg = o.bg, y0 = o.base;
      if (!n) return o.base;
      function items(s) { return [s[0] ? sm('sig-name', 'Signature name', s[0], c, { weight: 600, size: 2.2 * u, lines: 2, lh: 1.2, gap: 1.5 * u }) : null, s[1] ? sm('sig-role', 'Signature role', s[1], soft(c, bg), { weight: 400, size: 2 * u, lines: 2, lh: 1.2 }) : null]; }
      var probe = new D.Side(env, K, {});
      sig.forEach(function (s) { hh = Math.max(hh, probe.stack(items(s), { x: 0, w: w, top: 0 }).h); });
      sig.forEach(function (s, i) {
        var x = o.stackd ? o.x : o.al === 'center' ? o.x + (o.w - tot) / 2 + i * (w + gap) : o.al === 'spread' ? (i ? o.x + o.w - w : o.x) : o.al === 'right' ? o.x + o.w - tot + i * (w + gap) : o.x + i * (w + gap), base = o.stackd ? o.base - (n - 1 - i) * (hh + 13 * u) : o.base, al = o.al === 'center' ? 'center' : 'left';
        P.rule(x, base - hh - 2.4 * u, w, C.mix(c, bg, 0.3), Math.max(2, 0.16 * u), { id: 'sig-line-' + (i + 1), name: 'Signature line ' + (i + 1) });
        P.stack(items(s), { x: x, w: w, al: al, top: base - hh }); y0 = Math.min(y0, base - hh - 2.4 * u);
      });
      return y0 - 8 * u;
    }
    /* A plain modern seal: a disc with a soft toothed edge, a ring and a star; as a ribbon it gets two tails. */
    function seal(cx, cy, r, color, bg) {
      if (sealKind === 'none') return false;
      var d = '', i, n = 28, mk = on(color, [bg, '#FFFFFF']), dk = C.mix(color, '#000000', 0.2), out = '', rib = sealKind === 'ribbon';
      if (rib) { cy -= r * 0.35; [-1, 1].forEach(function (k) { out += '<path d="M' + (cx + k * r * 0.1) + ' ' + cy + 'L' + (cx + k * r * 0.95) + ' ' + (cy + r * 0.3) + 'L' + (cx + k * r * 0.95) + ' ' + (cy + r * 2) + 'L' + (cx + k * r * 0.5) + ' ' + (cy + r * 1.66) + 'L' + (cx + k * r * 0.1) + ' ' + (cy + r * 2) + 'z" fill="' + dk + '"/>'; }); }
      for (i = 0; i < 2 * n; i++) { var q = i % 2 ? r * 0.94 : r, t = Math.PI * i / n; d += (i ? 'L' : 'M') + (cx + q * Math.cos(t)).toFixed(1) + ' ' + (cy + q * Math.sin(t)).toFixed(1); }
      out += '<path d="' + d + 'z" fill="' + color + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r * 0.74 + '" fill="none" stroke="' + mk + '" stroke-width="' + r * 0.045 + '"/><path d="' + K.starPath(cx, cy, r * 0.46, r * 0.2, 5) + '" fill="' + mk + '"/>';
      P.draw('seal', rib ? 'Ribbon' : 'Seal', cx - r * 1.05, cy - r * 1.05, r * 2.1, r * (rib ? 3.1 : 2.1), out);
      return true;
    }
    function one(it) { if (it) P.t(it); }
    var has = sealKind !== 'none', lh = v.logo ? 11 * u : 0;

    var DRAW = {
      monument: function () {
        var ac = C.ensure(p.a, p.bg, 3), y = m;
        logo(m, y, 40 * u, 9 * u);
        P.stack([IT.title(p.ink, { size: 6 * u, gap: 2.8 * u }), IT.issuer(p.ink, { weight: 500 })], { x: m, w: W * 0.6, top: y + lh });
        seal(R - 8 * u, m + 8 * u, 8 * u, ac, p.bg);
        var colW = wide ? W * 0.4 : W - 2 * m, st, y1;
        if (wide) { y1 = B - 22 * u; P.stack([IT.reason(p.ink), IT.date(p.ink, { weight: 600 })], { x: m, w: colW, top: y1, h: B - y1 }); sign({ x: W * 0.52, w: R - W * 0.52, base: B, color: p.ink, bg: p.bg, al: 'right' }); }
        else { st = sign({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: p.bg, al: 'spread' }); y1 = st - 30 * u; P.stack([IT.reason(p.ink), IT.date(p.ink, { weight: 600 })], { x: m, w: colW, top: y1, h: 28 * u }); }
        P.rule(m, y1 - 5.5 * u, W - 2 * m, p.ink, Math.max(2, 0.2 * u));
        var top = m + lh + 19 * u, n = bigName({ x: m, w: W - 2 * m, h: y1 - 12 * u - top - 6 * u, lines: wide ? 2 : 3, lh: 0.94, tr: -0.025, base: y1 - 12.5 * u, color: ac === p.ink ? p.ink : C.ensure(p.a, p.bg, 4.6) });
        P.t(IT.line(p.ink, { x: m, w: W - 2 * m, base: n.top - 4.4 * u }));
        return p.bg;
      },
      rays: function () {
        var cx = W / 2, cy = (wide ? 15 : 20) * u, n = 30, i, d = '', L = W + H, w1 = Math.PI / n * 0.5, tone = C.mix(p.bg, p.ink, 0.075), r = (wide ? 8 : 10) * u;
        for (i = 0; i < n; i++) { var t = i * 2 * Math.PI / n + w1; d += 'M' + cx + ' ' + cy + 'L' + (cx + L * Math.cos(t - w1)).toFixed(1) + ' ' + (cy + L * Math.sin(t - w1)).toFixed(1) + 'L' + (cx + L * Math.cos(t + w1)).toFixed(1) + ' ' + (cy + L * Math.sin(t + w1)).toFixed(1) + 'z'; }
        P.draw('rays', 'Rays', 0, 0, W, H, '<path d="' + d + '" fill="' + tone + '"/>');
        if (has) seal(cx, cy, r, p.a, p.bg); else P.circle(cx, cy, r * 0.4, p.a, { name: 'Centre' });
        logo(m, m, 30 * u, 10 * u);
        var y0 = cy + r + (sealKind === 'ribbon' ? 9 : 6.5) * u, y1 = sign({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: p.bg, al: wide ? 'spread' : 'center' }), w = wide ? W * 0.68 : W - 2 * m, ac = C.ensure(p.a, p.bg, 4.6);
        P.stack([IT.issuer(ac, { gap: 3.4 * u }), IT.title(p.ink, { size: 5 * u, gap: 5 * u }), IT.line(soft(p.ink, p.bg)), IT.name(p.ink, { size: (wide ? 11 : 13) * u, gap: 5 * u }), IT.reason(p.ink, { w: w * 0.84, x: (W - w * 0.84) / 2 }), IT.date(ac)], { x: (W - w) / 2, w: w, al: 'center', mid: (y0 + y1 + (wide ? 6 * u : 0)) / 2, h: y1 - y0 + (wide ? 6 * u : 0) });
        return p.bg;
      },
      arch: function () {
        var aw = wide ? W * 0.56 : W - 2 * m * 0.8, x = (W - aw) / 2, y = wide ? 6 * u : 7 * u, r = aw / 2, ry = wide ? r * 0.62 : r * 0.9, ink = on(p.a, [p.bg]), inn = aw - 2 * (wide ? 7 : 9) * u, ix = (W - inn) / 2;
        P.draw('arch', 'Arch', 0, 0, W, H, '<path d="M' + x + ' ' + H + 'V' + (y + ry) + 'A' + r + ' ' + ry + ' 0 0 1 ' + (x + aw) + ' ' + (y + ry) + 'V' + H + 'z" fill="' + p.a + '"/>');
        var y1 = H - 8 * u, top = y + (wide ? 9 : 15) * u;
        if (v.logo) { logo(W / 2 - 9 * u, top, 18 * u, 8 * u, 'center'); top += 10.5 * u; }
        if (wide) {
          var side = x - m - 5 * u, items = function (i) { var s = sig; sig = s[i] ? [s[i]] : []; if (sig.length) sign({ x: i ? W - m - side : m, w: side, base: B, color: p.ink, bg: p.bg, max: 60 }); sig = s; };
          items(0); items(1);
          one(IT.issuer(p.ink, { x: m, w: side, top: m, lines: 4 }));
          if (has) seal(R - 8 * u, m + 8 * u, 8 * u, p.a, p.bg); 
        } else {
          y1 = sign({ x: ix, w: inn, base: y1, color: ink, bg: p.a, al: 'center' }) - 1 * u;
          if (has) { seal(W / 2, y1 - 9 * u, 7.5 * u, ink, p.a); y1 -= 20 * u; }
        }
        P.stack([wide ? null : IT.issuer(ink, { gap: 4 * u }), IT.title(ink, { size: (wide ? 5.4 : 6.6) * u, w: inn * 0.8, x: (W - inn * 0.8) / 2, gap: (wide ? 5.5 : 7) * u }), IT.line(ink), IT.name(ink, { size: (wide ? 12.5 : 14) * u, lh: 0.96, lines: 3, gap: (wide ? 5 : 6) * u }), IT.reason(ink), IT.date(ink, { weight: 600 })], { x: ix, w: inn, al: 'center', mid: (top + y1) / 2, h: y1 - top });
        return p.bg;
      },
      medal: function () {
        var ac = p.a, r = (wide ? 25 : 17) * u, cx = wide ? W - 33 * u : W - m - r, cy = wide ? H * 0.6 : 41 * u, bw = r * 0.95, rib;
        rib = '<path d="M' + (cx - bw / 2) + ' 0H' + (cx + bw / 2) + 'V' + (cy - r * 0.7) + 'L' + cx + ' ' + (cy - r * 0.35) + 'L' + (cx - bw / 2) + ' ' + (cy - r * 0.7) + 'z" fill="' + ac + '"/><path d="M' + (cx - bw * 0.17) + ' 0H' + (cx + bw * 0.17) + 'V' + (cy - r * 0.5) + 'H' + (cx - bw * 0.17) + 'z" fill="' + C.mix(ac, '#FFFFFF', 0.72) + '"/>';
        P.draw('ribbon', 'Ribbon', cx - bw / 2, 0, bw, cy, rib);
        P.draw('medal', 'Medal', cx - r, cy - r, 2 * r, 2 * r, '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + p.c + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + r * 0.8 + '" fill="' + C.mix(p.c, '#FFFFFF', 0.24) + '"/><path d="' + K.starPath(cx, cy, r * 0.56, r * 0.25, 5) + '" fill="' + p.bg + '"/>');
        var w = wide ? cx - r - m - 8 * u : W - 2 * m, hwid = wide ? w : cx - r - m - 5 * u;
        logo(m, m, hwid, 9 * u);
        var y1 = sign({ x: m, w: w, base: B, color: p.ink, bg: p.bg, al: 'left' }), tC = C.ensure(ac, p.bg, 4.6);
        if (wide) P.stack([IT.issuer(tC, { gap: 3.6 * u }), IT.title(p.ink, { size: 5.4 * u, gap: 7 * u }), IT.line(p.ink), IT.name(p.ink, { size: 13 * u, weight: 800, lh: 0.94, tr: -0.045, gap: 5 * u }), IT.reason(p.ink), IT.date(p.ink, { weight: 700 })], { x: m, w: w, top: m + lh, h: y1 - m - lh - 2 * u });
        else { P.stack([IT.issuer(tC, { gap: 3.6 * u, lines: 3 }), IT.title(p.ink, { size: 6.4 * u, lines: 3 })], { x: m, w: hwid, top: m + lh, h: cy + r - m - lh }); P.stack([IT.line(p.ink), IT.name(p.ink, { size: 16 * u, weight: 800, lh: 0.92, tr: -0.045, gap: 6 * u }), IT.reason(p.ink, { size: 3.1 * u }), IT.date(p.ink, { weight: 700 })], { x: m, w: w, top: cy + r + 10 * u, h: y1 - cy - r - 13 * u }); }
        return p.bg;
      },
      waves: function () {
        var band = (wide ? 34 : 27) * u, x0 = W - band, ac = C.ensure(p.a, p.bg, 2.2), out = '', i, k, n = 34, cx = x0 + band / 2, cy = wide ? H * 0.5 : H * 0.36;
        for (i = 0; i < n; i++) { var d = '', a = i / (n - 1); for (k = 0; k <= 90; k++) { var y = H * k / 90, t = k / 90, env1 = 0.5 + 0.5 * Math.sin(t * Math.PI * 4 + 0.7), x = x0 + band * (0.06 + 0.88 * (0.5 + (a - 0.5) * (0.35 + 0.65 * env1))) + band * 0.055 * Math.sin(t * Math.PI * 8 + a * 5); d += (k ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } out += '<path d="' + d + '" fill="none" stroke="' + ac + '" stroke-width="' + 0.17 * u + '"/>'; }
        P.draw('waves', 'Wave lines', x0, 0, band, H, out);
        if (has) { P.circle(cx, cy, 12.5 * u, p.bg, { name: 'Clear round' }); seal(cx, cy, 9.6 * u, C.ensure(p.a, p.bg, 3), p.bg); }
        var w = x0 - m - 8 * u; logo(m, m, w, 9 * u);
        var y1 = sign({ x: m, w: w, base: B, color: p.ink, bg: p.bg, al: 'left' }), t0 = C.ensure(p.a, p.bg, 4.6), a1 = P.stack([IT.issuer(t0, { gap: 3.4 * u }), IT.title(p.ink, { weight: 500, size: 5.8 * u })], { x: m, w: w, top: m + lh });
        P.stack([IT.line(p.ink), IT.name(p.ink, { size: (wide ? 12.5 : 14) * u, weight: 500, lh: 0.98, gap: 5.4 * u }), IT.reason(p.ink), IT.date(t0, { weight: 600 })], { x: m, w: w, mid: (a1.base + y1) / 2 + 1 * u, h: y1 - a1.base - 9 * u });
        return p.bg;
      },
      spine: function () {
        var bw = W * (wide ? 0.25 : 0.27), ac = C.ensure(p.a, p.bg, 4.6), paper = '#FBFAF4', ink = p.bg, big = { id: 'title-tall', name: 'Tall title', text: v.title || 'Certificate', font: head, weight: 400, upper: true, lh: 0.88, color: ac, w: H - 12 * u, h: bw - 11 * u, lines: 2 }, s = P.big(big);
        P.rect(0, 0, bw, H, p.bg, { id: 'band', name: 'Column' });
        var z = P.size(Object.assign({}, big, { size: s, min: s })); P.turn(Object.assign({}, big, { size: s, min: s }), { x: (bw - z.h) / 2, y: 6 * u, w: z.h, h: H - 12 * u });
        var x = bw + 10 * u, w = R - x; logo(x, m, w * 0.6, 9 * u);
        var y1 = sign({ x: x, w: w - (has ? 21 * u : 0), base: B, color: ink, bg: paper, al: 'left', max: 30 });
        if (has) seal(R - 8 * u, B - (sealKind === 'ribbon' ? 13 : 8) * u, 8 * u, p.bg, paper);
        P.stack([IT.issuer(ink), v.title ? null : IT.title(ink, { font: small, weight: 600, size: 3.2 * u, lines: 1 })], { x: x, w: w, top: m + lh });
        var a = bigName({ x: x, w: w, top: H * 0.27 + lh * 0.5 + 6 * u, h: (wide ? 28 : 40) * u, lines: wide ? 2 : 3, upper: true, lh: 0.92, tr: 0, color: ink, max: 26 * u });
        P.t(IT.line(ink, { x: x, w: w, base: a.top - 4 * u }));
        P.stack([IT.reason(ink), IT.date(ink, { weight: 700 })], { x: x, w: w, top: a.base + 6 * u, h: y1 - a.base - 7 * u });
        return paper;
      },
      horizon: function () {
        var rise = (wide ? 33 : 44) * u, half = W * (wide ? 0.4 : 0.58), r = (half * half + rise * rise) / (2 * rise), ink = on(p.a, [p.ink]), cx = W / 2, w = wide ? W * 0.7 : W - 2 * m;
        P.circle(cx, H - rise + r, r, p.a, { name: 'Sun' });
        var sw = wide ? half * 1.24 : W * 0.72;
        sign({ x: cx - sw / 2, w: sw, base: H - 6.5 * u, color: ink, bg: p.a, al: has && sig.length > 1 ? 'spread' : 'center', max: has && sig.length > 1 ? (wide ? 26 : 24) : 36 });
        if (has) seal(cx, H - rise + (wide ? 13 : 15) * u, (wide ? 6.4 : 7.5) * u, p.bg, p.a);
        var top = m;
        if (v.logo) { logo(cx - 15 * u, top, 30 * u, 8 * u, 'center'); top += 10.5 * u; }
        P.stack([IT.issuer(p.ink, { gap: 3.4 * u }), IT.title(p.ink, { size: (wide ? 5.4 : 7) * u, gap: (wide ? 4.6 : 7) * u }), IT.line(p.ink, { gap: 3 * u }), IT.name(p.ink, { size: (wide ? 13 : 17) * u, lh: 0.95, gap: 4.4 * u }), IT.reason(p.ink, { x: cx - w * 0.41, w: w * 0.82, gap: 3 * u }), IT.date(C.ensure(p.a, p.bg, 4.6), { weight: 600 })], { x: cx - w / 2, w: w, al: 'center', top: wide ? top : null, mid: wide ? null : (top + H - rise) / 2, h: H - rise - top - 4 * u });
        return p.bg;
      },
      initial: function () {
        var cap = (wide ? 128 : 120) * u, g = D.glyphBox(first, head, 700, cap), tone = C.mix(p.bg, p.a, 0.17), ac = C.ensure(p.a, p.bg, 4.6), w = wide ? W * 0.66 : W - 2 * m;
        if (D.marked(first)) P.wholeGlyph(first, { x: W * (wide ? 0.5 : 0.3), y: 10 * u, w: W * (wide ? 0.5 : 0.7) - 8 * u, h: H - 20 * u }, { font: head, weight: 700, color: tone });
        else P.glyph(first, { font: head, weight: 700, capH: cap, x: Math.min(W - g.w * 0.8, W * (wide ? 0.5 : 0.36)), base: H + (wide ? 8 : 6) * u, color: tone });
        logo(m, m, w, 9 * u);
        P.stack([IT.title(ac, { size: 7 * u, gap: 3 * u }), IT.issuer(p.ink)], { x: m, w: w, top: m + lh });
        var y1 = sign({ x: m, w: wide ? W * 0.56 : w - (has ? 22 * u : 0), base: B, color: p.ink, bg: tone, al: 'left', max: 32 });
        if (has) seal(R - 9 * u, B - (sealKind === 'ribbon' ? 14 : 9) * u, 9 * u, C.ensure(p.a, p.bg, 3), p.bg);
        P.stack([IT.line(p.ink), IT.name(p.ink, { size: (wide ? 14 : 16) * u, lh: 0.96, tr: -0.035, lines: wide ? 2 : 3, gap: 5.4 * u }), IT.reason(p.ink, { w: Math.min(w, 86 * u) }), IT.date(p.ink, { weight: 700 })], { x: m, w: w, base: y1 - 3 * u, h: y1 - m - lh - 21 * u });
        return p.bg;
      },
      ripple: function () {
        var cx = W - (wide ? 24 : 22) * u, cy = H - 24 * u, i, n = Math.ceil(Math.hypot(cx, cy) / (4.3 * u)), out = '', ac = C.ensure(p.a, p.bg, 3);
        for (i = 3; i <= n; i++) out += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (i * 4.3 * u).toFixed(1) + '" fill="none" stroke="' + C.mix(p.bg, p.a, Math.max(0.1, 0.78 - i * 0.045)) + '" stroke-width="' + 0.2 * u + '"/>';
        P.draw('rings', 'Rings', 0, 0, W, H, out);
        if (has) seal(cx, cy, 9.4 * u, ac, p.bg); else P.circle(cx, cy, 5 * u, ac, { name: 'Centre' });
        var w = wide ? W * 0.62 : W - 2 * m, y1; logo(m, m, w, 9 * u);
        y1 = sign({ x: m, w: wide ? W * 0.56 : W - 2 * m - 34 * u, stackd: !wide && sig.length > 1, base: B, color: p.ink, bg: p.bg, al: 'left', max: 32 });
        var a = P.stack([IT.title(ac, { size: 5.4 * u, weight: 500, gap: 3 * u }), IT.issuer(p.ink, { weight: 400 })], { x: m, w: w, top: m + lh });
        P.stack([IT.line(p.ink), IT.name(p.ink, { size: (wide ? 13 : 15) * u, weight: 500, lh: 0.98, tr: -0.035, lines: wide ? 2 : 3, gap: 5.4 * u }), IT.reason(p.ink, { w: Math.min(w, 84 * u) }), IT.date(ac)], { x: m, w: w, mid: (a.base + y1) / 2, h: y1 - a.base - 8 * u });
        return p.bg;
      },
      ledger: function () {
        var t = Math.max(2, 0.18 * u), lab = C.ensure('#5E6862', p.bg, 4.6), y1 = (wide ? 24 : 30) * u + lh * 0.6, y3 = H - (wide ? 27 : 30) * u, y2 = y3 - (wide ? 20 : 34) * u, xs = wide ? [m, W * 0.36, W * 0.68] : [m, W / 2], ac = C.ensure(p.a, p.bg, 4.6);
        function label(s, x, y) { P.t({ id: 'label', name: 'Label', text: s, font: 'Geist Mono', weight: 400, size: 1.75 * u, min: 1.4 * u, lines: 1, x: x, w: 30 * u, top: y + 3 * u, color: lab }); }
        logo(m, m * 0.8, 40 * u, 8 * u);
        P.stack([IT.title(ac, { size: 7 * u, weight: 500, tr: -0.04, lines: 1, gap: 2.6 * u }), IT.issuer(p.ink, { weight: 400, lines: 1 })], { x: m, w: W - 2 * m - (has ? 20 * u : 0), base: y1 - 4.5 * u });
        [y1, y2, y3].forEach(function (y) { P.rule(0, y, W, p.ink, t); });
        if (has) seal(R - 7 * u, y1 / 2, Math.min(7 * u, y1 * 0.33), C.ensure(p.a, p.bg, 3), p.bg);
        label('Awarded to', m, y1);
        bigName({ x: m, w: W - 2 * m, top: y1 + 9 * u, h: y2 - y1 - 14 * u, centre: 1, weight: 500, tr: -0.045, lh: 0.98, lines: wide ? 2 : 3, color: ac, max: 30 * u });
        label('For', m, y2); P.stack([IT.reason(p.ink, { size: 2.7 * u })], { x: m, w: wide ? W * 0.68 - m - 6 * u : W - 2 * m, top: y2 + 7.6 * u, h: y3 - y2 - 10 * u });
        if (wide) { P.vrule(W * 0.68 - 4 * u, y2, H - y2, p.ink, t); P.vrule(W * 0.36 - 4 * u, y3, H - y3, p.ink, t); label('Date', W * 0.68, y2); one(IT.date(p.ink, { x: W * 0.68, w: R - W * 0.68, top: y2 + 7.6 * u, size: 2.7 * u })); }
        else { P.vrule(W / 2 - 4 * u, y3, H - y3, p.ink, t); one(IT.date(p.ink, { x: W / 2, w: R - W / 2, al: 'right', top: y2 + 3 * u, size: 2 * u })); }
        var cw = wide ? W * 0.32 - 10 * u : W / 2 - m - 6 * u, s = sig;
        s.forEach(function (sg, i) { label('Signed', xs[i], y3); sig = [sg]; sign({ x: xs[i], w: cw, base: H - 5 * u, color: p.ink, bg: p.bg, max: 60 }); }); sig = s;
        return p.bg;
      },
      tiles: function () {
        var cs = [p.a, p.ink, p.c, p.d, p.e], n = 6, s = Math.min(W, H) / n, word = v.issuer || title, x0, y0, x1, y1;
        if (wide) { P.tiles(0, 0, 1, n, s, word, cs, { id: 'tiles-left' }); P.tiles(W - s, 0, 1, n, s, word + '.', cs, { id: 'tiles-right' }); x0 = s + 9 * u; x1 = W - s - 9 * u; y0 = m; y1 = B; }
        else { P.tiles(0, 0, n, 1, s, word, cs, { id: 'tiles-top' }); P.tiles(0, H - s, n, 1, s, word + '.', cs, { id: 'tiles-foot' }); x0 = m; x1 = R; y0 = s + 9 * u; y1 = H - s - 8 * u; }
        var w = x1 - x0, ac = C.ensure(p.a, p.bg, 4.6), two = has && sig.length > 1;
        if (v.logo) { logo(W / 2 - 15 * u, y0, 30 * u, 8 * u, 'center'); y0 += 11 * u; }
        var f = sign({ x: x0, w: w, base: y1, color: p.ink, bg: p.bg, al: two ? 'spread' : has && sig.length ? 'left' : 'center', max: two ? 30 : 36 });
        if (has) { seal(two || !sig.length ? W / 2 : x1 - 8 * u, y1 - 8 * u, 7.6 * u, C.ensure(p.d, p.bg, 3), p.bg); f = Math.min(f, y1 - 18 * u); }
        P.stack([IT.issuer(ac, { gap: 3.6 * u }), IT.title(p.ink, { weight: 700, size: 5.8 * u, gap: 5 * u }), IT.line(p.ink), IT.name(ac, { size: (wide ? 12 : 15) * u, weight: 700, lh: 0.98, gap: 5 * u }), IT.reason(p.ink), IT.date(p.ink, { weight: 700 })], { x: x0, w: w, al: 'center', mid: (y0 + f) / 2, h: f - y0 - 1 * u });
        return p.bg;
      },
      haze: function () {
        P.mesh(0, 0, W, H, p.bg, [[p.d, 0.02, 0.05, 0.42], [p.a, 0.98, 0.02, 0.42], [p.c, 0.98, 0.98, 0.44], [C.mix(p.a, '#FFFFFF', 0.4), 0.05, 1, 0.42]]);
        var cx = W / 2, w = wide ? W * 0.76 : W - 2 * m, top = m, ink = p.ink;
        if (v.logo) logo(m, top, 26 * u, 9 * u);
        one(IT.issuer(ink, { x: cx - W * 0.25, w: W * 0.5, al: 'center', top: m + 1 * u }));
        var base = B, y1 = sign({ x: m, w: W - 2 * m, base: base, color: ink, bg: p.bg, al: 'spread', max: 30 });
        if (has) seal(cx, B - 9 * u, 7.6 * u, ink, p.bg);
        var y0 = m + (wide ? 8 : 16) * u;
        P.stack([IT.title(ink, { size: 4.2 * u, weight: 500, gap: (wide ? 6 : 10) * u }), IT.name(ink, { size: (wide ? 16 : 18) * u, weight: 500, lh: 0.96, tr: -0.055, gap: 6 * u }), IT.reason(ink, { x: cx - w * 0.38, w: w * 0.76 }), IT.date(ink, { weight: 600 })], { x: cx - w / 2, w: w, al: 'center', mid: (y0 + Math.min(y1, B - 18 * u)) / 2, h: Math.min(y1, B - 18 * u) - y0 - 2 * u });
        return p.bg;
      }
    };
    var bg = DRAW[env.style](), page = env.page(bg);
    /* Signature layers keep the ids the older designs use. */
    var cnt = {}; P.L.forEach(function (l) { if (l.id === 'sig-name' || l.id === 'sig-role') { cnt[l.id] = (cnt[l.id] || 0) + 1; l.name += ' ' + cnt[l.id]; l.id += '-' + cnt[l.id]; } });
    page.layers = P.L; page.values = vals;
    return { name: 'Certificate — ' + v.name, pages: [page] };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'certificate',
      name: 'Certificate',
      category: 'Business',
      summary: 'An award or completion certificate with signature lines and a seal, ready to print.',
      keywords: ['certificate', 'award', 'diploma', 'completion', 'participation', 'appreciation', 'attendance', 'school', 'class award', 'employee', 'course', 'print'],
      sizes: [K.paper('a4-landscape', 'A4 wide'), K.paper('letter-landscape', 'US wide'), K.paper('a4', 'A4 tall'), K.paper('letter', 'US tall'),
        { id: 'screen', name: 'Screen', w: 1600, h: 1131 }],
      inputs: [
        { key: 'kind', label: 'Certificate of', type: 'choice', default: 'award', options: [{ id: 'award', name: 'Achievement' }, { id: 'completion', name: 'Completion' }, { id: 'participation', name: 'Participation' }, { id: 'appreciation', name: 'Appreciation' }, { id: 'attendance', name: 'Attendance' }] },
        { key: 'name', label: 'Recipient', type: 'text', required: true, max: 60, placeholder: 'Amara Okafor' },
        { key: 'reason', label: 'For', type: 'longtext', max: 200, maxLines: 4, placeholder: 'for outstanding work in the science fair' },
        { key: 'date', label: 'Date', type: 'date', today: true },
        { key: 'issuer', label: 'Issued by', type: 'text', max: 60, placeholder: 'Riverside Primary School' },
        { key: 'sig1name', label: 'First signature: name', type: 'text', max: 36, placeholder: 'Helen Marsh' },
        { key: 'sig1role', label: 'First signature: role', type: 'text', max: 36, placeholder: 'Head teacher' },
        { key: 'sig2name', label: 'Second signature: name', type: 'text', max: 36 },
        { key: 'sig2role', label: 'Second signature: role', type: 'text', max: 36 },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'seal', label: 'Seal', type: 'choice', default: 'seal', options: [{ id: 'seal', name: 'Seal' }, { id: 'ribbon', name: 'Ribbon' }, { id: 'none', name: 'None' }] },
        { key: 'title', label: 'Your own title', type: 'text', max: 40, placeholder: 'Star of the Week', hint: 'Replaces “Certificate of …”.' },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'classic', name: 'Classic', hint: 'Cream paper, a gold double border with corner rosettes and a script name.' }, { id: 'modern', name: 'Modern', hint: 'White, a colour bar on the left and a clean sans.' },
        { id: 'bold', name: 'Bold', hint: 'A big colour block across the top and heavy capitals.' }, { id: 'academic', name: 'Academic', hint: 'Navy ink, a ruled border and a university serif.' },
        { id: 'playful', name: 'Playful', hint: 'Confetti, a dashed border and round friendly type.' }, { id: 'dark', name: 'Elegant dark', hint: 'Charcoal with fine gold lines and an italic name.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { kind: 'award', name: 'Amara Okafor', reason: 'for outstanding work in the Year 6 science fair, and for helping every team finish on time', date: '2026-11-12',
        issuer: 'Riverside Primary School', sig1name: 'Helen Marsh', sig1role: 'Head teacher', sig2name: 'David Osei', sig2role: 'Class teacher', seal: 'seal' }, styles: MODERN.reduce(function (o, m) { o[m.id] = m.sample; return o; }, {}) },
      ui: K.many('certificate', LIST),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, style = env.style;
        var T = Object.assign({}, S[style] || S.classic);
        if (v.accent) T.accent = v.accent;
        var u = Math.min(W, H) / 100, wide = W > H, vw = W / u, vh = H / u;
        var bg = T.bg, ink = T.ink, muted = C.readable(bg, [T.muted, ink]);
        var acc = C.ensure(T.accent, bg, 3), accText = C.ensure(T.accent, bg, 4.5);
        var page = env.page(bg), L = [], vals = {};
        var kind = KIND[v.kind] || KIND.award;
        var head = v.title || 'Certificate', sub = v.title ? '' : kind[0];
        var left = !!T.left, al = left ? 'left' : 'center', bk = T.bodyK || 1;
        var mx = (left ? 15 : T.frame + 3) * u, top = (T.frame + 1) * u, bottom = T.frame * u;
        function svg(id, name, inner) { return env.svg({ id: id, name: name, x: 0, y: 0, w: W, h: H, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vw.toFixed(2) + ' ' + vh.toFixed(2) + '">' + inner + '</svg>' }); }
        function frame(inset, sw, col, extra) { return '<rect x="' + inset + '" y="' + inset + '" width="' + (vw - 2 * inset).toFixed(2) + '" height="' + (vh - 2 * inset).toFixed(2) + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '"' + (extra || '') + '/>'; }

        /* Decoration, under everything. */
        var bandH = 0;
        if (style === 'classic') {
          var cor = '';
          [[5, 5], [vw - 5, 5], [5, vh - 5], [vw - 5, vh - 5]].forEach(function (p) { cor += '<circle cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="2.3" fill="' + bg + '" stroke="' + acc + '" stroke-width="0.35"/><circle cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="0.9" fill="' + acc + '"/>'; });
          L.push(svg('frame', 'Border', frame(5, 0.7, acc) + frame(6.5, 0.16, acc) + frame(9.6, 0.12, acc, ' stroke-dasharray="0.25 0.9"') + cor));
        } else if (style === 'modern') {
          L.push(env.rect({ id: 'bar', name: 'Accent bar', x: 0, y: 0, w: 4.2 * u, h: H, fill: acc }));
          L.push(env.rect({ id: 'bar-2', name: 'Accent block', x: 4.2 * u, y: H - 11 * u, w: 4.2 * u, h: 11 * u, fill: C.mix(acc, ink, 0.55) }));
        } else if (style === 'bold') {
          bandH = (wide ? 33 : 36) * u;
          L.push(env.rect({ id: 'band', name: 'Colour block', x: 0, y: 0, w: W, h: bandH, fill: accText }));
          L.push(env.rect({ id: 'band-foot', name: 'Colour strip', x: 0, y: H - 3 * u, w: W, h: 3 * u, fill: ink }));
        } else if (style === 'academic') {
          L.push(svg('frame', 'Border', frame(5, 1.1, ink) + frame(6.9, 0.22, acc) + frame(7.6, 0.1, acc)));
        } else if (style === 'playful') {
          var cols = [acc, '#2FA58E', '#F4B73E', '#5B8DEF'], conf = '';
          for (var i = 0; i < 40; i++) {
            var edge = i % 4, t = env.random(), d = 1.8 + env.random() * 4.2, r = 0.45 + env.random() * 0.7;
            var cx = edge === 0 ? t * vw : edge === 1 ? vw - d : edge === 2 ? t * vw : d, cy = edge === 0 ? d : edge === 1 ? t * vh : edge === 2 ? vh - d : t * vh;
            conf += i % 3 === 0 ? '<path d="' + K.starPath(cx, cy, r * 1.9, r * 0.8, 5) + '" fill="' + cols[i % 4] + '"/>' : '<circle cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) + '" r="' + r.toFixed(2) + '" fill="' + cols[i % 4] + '"/>';
          }
          L.push(svg('confetti', 'Confetti', conf));
          L.push(svg('frame', 'Border', frame(10, 0.55, '#2FA58E', ' rx="3.5" stroke-dasharray="2.6 1.7" stroke-linecap="round"')));
        } else {
          L.push(svg('frame', 'Border', frame(5, 0.28, acc) + frame(6.3, 0.1, acc) +
            '<path d="M' + (vw / 2 - 1.5).toFixed(2) + ' 5l1.5-1.5 1.5 1.5-1.5 1.5zM' + (vw / 2 - 1.5).toFixed(2) + ' ' + (vh - 5).toFixed(2) + 'l1.5-1.5 1.5 1.5-1.5 1.5z" fill="' + acc + '"/>'));
        }

        /* Signatures and the seal along the foot. */
        var sigs = [[v.sig1name, v.sig1role], [v.sig2name, v.sig2role]].filter(function (s) { return s[0] || s[1]; });
        var sealKind = v.seal || 'seal', hasSeal = sealKind !== 'none';
        var sealW = (left && !wide ? 13 : 14.5) * u, sealH = sealKind === 'ribbon' ? sealW * 1.4 : sealW;
        var sw = (wide ? 30 : 26) * u, sigH = 11.6 * u;
        var footH = Math.max(sigs.length ? sigH : 0, hasSeal ? sealH : 0), footY = H - bottom - footH;
        var xs = [], sealX = (W - sealW) / 2;
        if (left) { xs = [mx, mx + sw + 6 * u]; sealX = W - mx - sealW; }
        else if (sigs.length === 2) { var off = (wide ? 38 : 26) * u; xs = [W / 2 - off - sw / 2, W / 2 + off - sw / 2]; }
        else if (sigs.length === 1 && hasSeal) { var o1 = (wide ? 24 : 18) * u; xs = [W / 2 - o1 - sw / 2]; sealX = W / 2 + o1 - sealW / 2; }
        else if (sigs.length === 1) xs = [(W - sw) / 2];
        sigs.forEach(function (s, i) {
          var x = xs[i], y = H - bottom - sigH + 5.4 * u, n = i + 1;
          L.push(env.line({ id: 'sig-line-' + n, name: 'Signature line ' + n, x: x, y: y, w: sw, width: Math.max(2, 0.14 * u), color: muted }));
          y += 1.1 * u;
          if (s[0]) { var a = env.text({ id: 'sig-name-' + n, name: 'Signature name ' + n, text: s[0], x: x, y: y, w: sw, font: T.body, weight: 700, size: 2 * u * bk, min: 1.45 * u, maxLines: 2, lineHeight: 1.15, align: al, color: ink }); L.push(a); y += a.h + 0.2 * u; }
          if (s[1]) L.push(env.text({ id: 'sig-role-' + n, name: 'Signature role ' + n, text: s[1], x: x, y: y, w: sw, font: T.body, weight: 400, size: 1.75 * u * bk, min: 1.35 * u, maxLines: 2, lineHeight: 1.15, align: al, color: muted }));
        });
        if (hasSeal) {
          var sc = style === 'academic' ? ink : style === 'playful' ? '#F4B73E' : style === 'bold' ? ink : acc;
          var mark = style === 'academic' ? '#E9D9B0' : style === 'playful' ? T.ink : C.readable(sc, [bg, '#FFFFFF']);
          L.push(env.svg({ id: 'seal', name: sealKind === 'ribbon' ? 'Ribbon' : 'Seal', x: sealX, y: H - bottom - footH + (footH - sealH) / 2, w: sealW, h: sealH,
            markup: K.seal(sc, mark, sealKind === 'ribbon', style === 'academic' ? acc : C.mix(sc, style === 'dark' ? '#FFFFFF' : '#000000', 0.22)) }));
        }

        /* The words: one stack that shrinks together, the name as a field that fits its line. */
        var onBand = C.readable(accText, ['#FFFFFF']);
        var headItems = [
          v.logo ? { h: 9 * u, gap: 2.4 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } } : null,
          v.issuer ? { id: 'issuer', name: 'Issued by', text: v.issuer, font: T.body, weight: 700, size: 2 * u * bk, min: 1.4 * u, maxLines: 2, uppercase: true, tracking: 0.16, color: bandH ? onBand : accText, gap: 3 * u, input: 'issuer' } : null,
          { id: 'title', name: 'Title', text: head, font: T.head, weight: T.headW, size: (T.caps ? 6.6 : 7.6) * u, min: 3.2 * u, maxLines: 2, uppercase: !!T.caps, tracking: T.caps ? 0.07 : -0.01, lineHeight: 1.06, color: bandH ? onBand : ink, gap: (sub ? 1.3 : 0) * u, input: 'title' },
          sub ? { id: 'subtitle', name: 'Kind', text: sub, font: T.caps ? T.body : T.head, weight: 700, size: 2.7 * u * (T.caps ? bk : 1), min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.24, color: bandH ? onBand : accText } : null
        ];
        var bodyItems = [
          { id: 'line', name: 'Line above the name', text: kind[1], font: T.body, weight: 400, italic: !!T.italic, size: 2.5 * u * bk, min: 1.5 * u, maxLines: 2, color: muted, gap: 1.5 * u },
          { id: 'name', name: 'Recipient', text: v.name, font: T.name, weight: T.nameW, italic: !!T.nameItalic, size: 9.6 * u * T.nameK, min: 3.4 * u, maxLines: wide ? 1 : 2, lineHeight: 1.14, color: style === 'playful' || style === 'bold' ? accText : ink, gap: 1.3 * u, field: 'name', input: 'name' },
          { h: Math.max(2, 0.22 * u), fixed: true, gap: 2.6 * u, make: function (x, y, w) { var rw = Math.min(w, (wide ? 52 : 46) * u); return env.line({ id: 'rule', name: 'Rule', x: left ? x : x + (w - rw) / 2, y: y, w: rw, width: Math.max(2, 0.22 * u), color: acc }); } },
          v.reason ? { id: 'reason', name: 'Reason', text: v.reason, font: T.body, weight: 400, size: 2.55 * u * bk, min: 1.6 * u, maxLines: 6, lineHeight: 1.42, w: (wide ? 86 : 68) * u, color: ink, gap: 2.6 * u, field: 'reason', fallback: true, input: 'reason' } : null,
          v.date ? { id: 'date', name: 'Date', text: env.date.format(v.date, 'D MMMM YYYY'), font: T.body, weight: 700, size: 1.85 * u * bk, min: 1.4 * u, maxLines: 1, uppercase: true, tracking: 0.14, color: muted, field: 'awarded', fallback: true } : null
        ];
        /* A name stays on one line while it can shrink to 60 %; only then, on tall pages, it takes two. */
        var sc0 = wide ? 1.14 : 1.3, nm = bodyItems[1];
        if (!wide && env.fit({ text: v.name, font: nm.font, weight: nm.weight, italic: nm.italic, size: nm.size * sc0, min: nm.size * sc0 * 0.6, maxLines: 1, w: W - 2 * mx }).lineCount === 1) { nm.maxLines = 1; nm.min = nm.size * 0.6; }
        var gapFoot = footH ? 3.4 * u : 0, st;
        if (bandH) {
          L = L.concat(K.stack(env, { x: mx, y: 4.5 * u, w: W - 2 * mx, h: bandH - 9 * u }, headItems, { align: al, valign: 'middle', scale: wide ? 1.1 : 1.2 }).layers);
          st = K.stack(env, { x: mx, y: bandH + 4 * u, w: W - 2 * mx, h: footY - gapFoot - bandH - 4 * u }, bodyItems, { align: al, valign: 'middle', values: vals, scale: sc0 });
        } else {
          var all = headItems.filter(Boolean);
          all[all.length - 1] = Object.assign({}, all[all.length - 1], { gap: 4.4 * u });
          st = K.stack(env, { x: mx, y: top, w: W - 2 * mx, h: footY - gapFoot - top }, all.concat(bodyItems), { align: al, valign: 'middle', values: vals, scale: sc0 });
        }
        page.layers = L.concat(st.layers);
        page.values = vals;
        return { name: 'Certificate — ' + v.name, pages: [page] };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
