/* Quick maker: ID badges for staff, visitors, students and events. CR80 card and lanyard sizes, a slot punch guide,
   an optional back and print sheets. Name, role, ID number (also the QR code) and the photo are fields, so Create many
   makes one badge per row with photos matched by file name. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var KIND = { staff: ['Staff', '#1F5FBF'], visitor: ['Visitor', '#C96A12'], student: ['Student', '#23805A'], event: ['Attendee', '#6C45C4'] };
  var S = {
    clean: { bg: '#FFFFFF', ink: '#16181D', muted: '#555A65', head: 'Inter Tight', headW: 700, body: 'Inter' },
    band: { bg: '#FFFFFF', ink: '#14171F', muted: '#535864', head: 'Plus Jakarta Sans', headW: 800, body: 'Plus Jakarta Sans' },
    dark: { bg: '#15171C', ink: '#F4F2EC', muted: '#C3C0B8', head: 'Sora', headW: 700, body: 'Inter', dark: true },
    soft: { bg: '#FFFFFF', ink: '#2A2733', muted: '#5F5A6C', head: 'Nunito', headW: 800, body: 'Nunito', soft: true },
    bold: { bg: '#FFFFFF', ink: '#111111', muted: '#3C3C3C', head: 'Archivo Black', headW: 400, body: 'Archivo', nameK: 0.88 }
  };
  var LIST = [['name', 'role', 'id', 'photo'],
    ['Amara Okafor', 'Nurse', 'NW-00412', 'amara.jpg'], ['Daniel Kim', 'Reception', 'NW-00413', 'daniel.jpg'], ['Fatima Al-Sayed', 'Pharmacist', 'NW-00414', 'fatima.jpg'],
    ['George Papadopoulos', 'Facilities', 'NW-00415', 'george.jpg'], ['Hye-jin Park', 'Radiographer', 'NW-00416', 'hyejin.jpg'], ['Ibrahim Diallo', 'Porter', 'NW-00417', 'ibrahim.jpg'],
    ['Julia Nowak', 'Physiotherapist', 'NW-00418', 'julia.jpg'], ['Kofi Boateng', 'Security', 'NW-00419', 'kofi.jpg'], ['Lucía Hernández', 'Midwife', 'NW-00420', 'lucia.jpg'],
    ['Mohammed Rahman', 'IT Support', 'NW-00421', 'mohammed.jpg'], ['Nadia Petrenko', 'Administrator', 'NW-00422', 'nadia.jpg'], ['Oluwaseun Adeyemi-Williams', 'Consultant Anaesthetist', 'NW-00423', 'oluwaseun.jpg']];

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks") ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color, mm = env.print.mm, kind = KIND[v.kind] || KIND.staff, tall = H > W;
    if (v.accent) lk.accent = v.accent;
    var u = mm(1) * (tall ? Math.min(W / mm(54), H / mm(85.6)) : Math.min(W / mm(85.6), H / mm(54))), uo = Math.min(W, H) / 100;
    var bg = X.under(C, lk), dark = C.isDark(bg), lux = lk.group === 'luxury';
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc, small = lk.small || lk.body;
    var foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var pad = Math.max(5 * u, ((X.INNER[lk.orn] || 0) + 3) * uo), slotH = v.slot === false ? pad : Math.max(pad, 10 * u);
    var q = v.code !== false && v.idno ? (tall ? 14 : 12.5) * u : 0;
    /* The holder's kind: a foil rule and tracked capitals on luxury looks, a solid strip on the others. */
    var footH = lux ? 7 * u : 8 * u, strip = lux ? null : C.ensure(lk.accent, '#FFFFFF', 4.8), onStrip = strip ? C.readable(strip, ['#FFFFFF', lk.ink]) : null;

    function front(vals) {
      var L = [X.ornament(env, lk, { x: 0, y: 0, w: W, h: H - (strip ? footH : 0) }, 0, uo, { P: P, acc: acc, ink: ink, bg: bg, compact: true })];
      if (strip) L.push(env.rect({ id: 'foot', name: 'Footer', x: 0, y: H - footH, w: W, h: footH, fill: strip }));
      else { var fA = X.art(env); fA.divider(W / 2, H - footH - 0.4 * u, Math.min(W * 0.6, 34 * u), P, Math.max(1.4, 0.12 * u), 0.8 * u); L.push(X.layer(env, fA, 'foot-rule', 'Rule')); }
      L.push(env.text({ id: 'kind', name: 'Badge type', text: kind[0], x: pad, y: H - footH, w: W - 2 * pad, h: footH - (strip ? 0 : 1.6 * u), font: lux ? small : lk.head, weight: lux ? 500 : Math.max(600, lk.headW || 600), size: 2.9 * u, min: 1.9 * u, maxLines: 1, uppercase: true, tracking: lux ? 0.42 : 0.22,
        align: tall ? 'center' : 'left', valign: 'middle', color: strip ? onStrip : accText }));
      var al = tall ? 'center' : 'left';
      function brand() {
        return v.logo ? { h: 7 * u, gap: 2 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } }
          : v.org ? { id: 'org', name: 'Organisation', text: v.org, font: small, weight: 500, size: 2.4 * u, min: 1.7 * u, maxLines: 2, lineHeight: 1.15, uppercase: true, tracking: 0.24, color: accText, gap: 2.4 * u, input: 'org' } : null;
      }
      function who() {
        return [
          { id: 'name', name: 'Name', text: v.name, font: lk.name || lk.head, weight: lk.nameW || 400, italic: !!lk.nameI, size: 5.2 * u * Math.min(1.2, lk.nameK || 1), min: 2.8 * u, maxLines: 2, lineHeight: 1.08, color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: 1 * u, field: 'name', input: 'name' },
          v.role ? { id: 'role', name: 'Role', text: v.role, font: small, weight: 500, size: 2.3 * u, min: 1.7 * u, maxLines: 2, lineHeight: 1.2, uppercase: true, tracking: 0.16, color: muted, field: 'role', fallback: true, input: 'role' } : null
        ];
      }
      function photo(x, y, w, h) {
        var round = ['pastel', 'scandi', 'eco', 'coastal', 'zen', 'botanical'].indexOf(lk.id) >= 0, arch = lk.orn === 'arch' || lk.id === 'champagne' || lk.id === 'emerald-salon';
        var sp = { id: 'photo', name: 'Photo', src: v.photo, x: x, y: y, w: w, h: h, label: 'Photo', radius: round ? w * 0.5 : arch ? 0 : 1.2 * u };
        if (arch) sp.maskPath = 'M0 ' + h + 'V' + (w / 2) + 'A' + (w / 2) + ' ' + (w / 2) + ' 0 0 1 ' + w + ' ' + (w / 2) + 'V' + h + 'Z';
        if (round) sp.mask = 'ellipse';
        L.push(K.bind(env.photo(sp), 'photo', 'cover'));
        /* A fine foil keyline around the photo. */
        var kA = X.art(env), g = 0.9 * u;
        if (round) kA.add('<ellipse cx="' + (x + w / 2) + '" cy="' + (y + h / 2) + '" rx="' + (w / 2 + g) + '" ry="' + (h / 2 + g) + '" fill="none" stroke="' + kA.paint(P) + '" stroke-width="' + Math.max(1.4, 0.16 * u) + '"/>');
        else if (arch) kA.path('M' + (x - g) + ' ' + (y + h + g) + 'V' + (y + w / 2) + 'A' + (w / 2 + g) + ' ' + (w / 2 + g) + ' 0 0 1 ' + (x + w + g) + ' ' + (y + w / 2) + 'V' + (y + h + g) + 'Z', P, Math.max(1.4, 0.16 * u));
        else kA.frame(x - g, y - g, w + 2 * g, h + 2 * g, P, Math.max(1.4, 0.16 * u), { rx: 1.6 * u });
        L.push(X.layer(env, kA, 'photo-frame', 'Photo keyline'));
      }
      function details(x, y, w, h) {
        var tw = q ? w - q - 2.5 * u : w, rows = [], made = [], yy = 0;
        if (v.idno) rows.push(['id-label', 'ID', null], ['id', v.idno, 'id']);
        if (v.valid) rows.push(['valid-label', 'Valid until', null], ['valid', v.valid, null]);
        rows.forEach(function (r) {
          var lab = /label/.test(r[0]);
          var l = env.text({ id: r[0], name: lab ? r[1] + ' label' : r[0] === 'id' ? 'ID number' : 'Valid until', text: r[1], x: x, y: yy, w: tw, font: lab ? small : r[0] === 'id' ? 'JetBrains Mono' : lk.body, weight: lab ? 500 : 600,
            size: (lab ? 1.6 : 2.4) * u, min: (lab ? 1.4 : 1.7) * u, maxLines: 1, uppercase: lab, tracking: lab ? 0.2 : 0, color: lab ? muted : ink });
          if (r[2]) K.field(l, r[2], vals, { min: 1.5 * u });
          made.push(l); yy += l.h + (lab ? 0.15 : 1) * u;
        });
        env.place(made, { x: x, y: y, w: w, h: h }, 'bottom');
        var out = made;
        if (q) out = out.concat(K.qrTile(env, v.idno, x + w - q, y + h - q, q, { key: 'id', stroke: C.mix(bg, ink, 0.2) }));
        return out;
      }
      var detH = Math.max(q, (v.idno ? 5 : 0) * u + (v.valid ? 5 : 0) * u), box, pw, ph;
      /* Looks with a border along the foot keep the details clear of it. */
      var lift = ['rules', 'stripes', 'wave', 'stripe-double', 'deco', 'leaves', 'botanical', 'heavy', 'frame-thick', 'double-thin', 'arch', 'neon', 'stamp'].indexOf(lk.orn) >= 0 ? 4.5 * u : 0;
      if (tall) {
        box = { x: pad, y: slotH, w: W - 2 * pad, h: H - footH - slotH - 2.6 * u - lift };
        var top = K.stack(env, { x: box.x, y: box.y, w: box.w, h: 11 * u }, [brand()], { align: 'center', valign: 'top' });
        L = L.concat(top.layers);
        var py = top.layers.length ? top.bottom + 2.4 * u : box.y + 1 * u;
        pw = 24 * u; ph = 29 * u;
        var avail = box.y + box.h - detH - py;
        if (avail < ph + 15 * u) { ph = Math.max(16 * u, avail - 15 * u); pw = ph * 0.83; }
        photo((W - pw) / 2, py, pw, ph);
        L = L.concat(K.stack(env, { x: box.x, y: py + ph + 2.8 * u, w: box.w, h: box.y + box.h - detH - 2.2 * u - (py + ph + 2.8 * u) }, who(), { align: 'center', valign: 'top', values: vals }).layers);
        if (detH) L = L.concat(details(box.x, box.y + box.h - detH, box.w, detH));
      } else {
        ph = Math.min(28 * u, H - footH - slotH - 3 * u); pw = ph * 0.82;
        var px = pad, py2 = slotH + 0.6 * u;
        photo(px, py2, pw, ph);
        var tx = px + pw + 4.5 * u;
        box = { x: tx, y: slotH - 1 * u, w: W - pad - tx, h: H - footH - 2.6 * u - (slotH - 1 * u) - lift };
        L = L.concat(K.stack(env, { x: box.x, y: box.y, w: box.w, h: box.h - detH - 1.6 * u }, [brand()].concat(who()), { align: 'left', valign: 'top', values: vals }).layers);
        if (detH) L = L.concat(details(box.x, box.y + box.h - detH, box.w, detH));
      }
      return L.filter(Boolean);
    }
    function back(vals) {
      var L = [X.ornament(env, lk, { x: 0, y: 0, w: W, h: H }, 0, uo, { P: P, acc: acc, ink: ink, bg: bg, compact: true })];
      var items = [
        v.logo ? { h: 9 * u, gap: 3 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: 'center' }); } }
          : v.org ? { id: 'org', name: 'Organisation', text: v.org, font: small, weight: 500, size: 2.6 * u, min: 1.9 * u, maxLines: 2, uppercase: true, tracking: 0.24, color: accText, gap: 3 * u } : null,
        { id: 'backtext', name: 'Words for the back', text: v.backtext || 'If found, please return this badge to ' + (v.org || 'the address below') + '.', font: lk.body, weight: lk.bodyW || 400, size: 2.5 * u, min: 1.8 * u, maxLines: 8, lineHeight: 1.45, color: ink, gap: 4 * u, w: W - 2 * pad - 4 * u, input: 'backtext' },
        { h: 8 * u, gap: 1 * u, make: function (x, y, w, h) { var lw = Math.min(w, 40 * u); return env.line({ id: 'sign-line', name: 'Signature line', x: x + (w - lw) / 2, y: y + h, w: lw, width: Math.max(2, 0.16 * u), color: muted }); } },
        { id: 'sign-label', name: 'Signature label', text: 'Holder’s signature', font: small, weight: 500, size: 1.6 * u, min: 1.4 * u, maxLines: 1, uppercase: true, tracking: 0.2, color: muted }
      ];
      return L.concat(K.stack(env, { x: pad, y: slotH, w: W - 2 * pad, h: H - slotH - pad }, items, { align: 'center', valign: 'middle', values: vals }).layers).filter(Boolean);
    }
    function slot() {
      if (v.slot === false) return [];
      var sw = 14 * u, sh = 3 * u;
      return env.print.cutMarks({ name: 'Slot punch guide', id: 'slot-guide', color: dark ? '#FFFFFF' : '#6B6875', outlines: [{ x: (W - sw) / 2, y: 4 * u, w: sw, h: sh, radius: sh / 2 }] });
    }
    var fv = {}, bv = {}, F = front(fv), bgx = X.background(lk), p1 = env.page(bgx), pages = [p1], B = null;
    p1.layers = F.concat(slot()); p1.values = fv;
    if (v.back) { B = back(bv); var p2 = env.page(bgx); p2.layers = B.concat(slot()); p2.values = bv; pages.push(p2); }
    if (v.paper === 'a4' || v.paper === 'letter') {
      var cardFill = lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg;
      [[F, fv, false], B ? [B, bv, true] : null].filter(Boolean).forEach(function (side) {
        var src = [env.rect({ id: 'card-bg', name: 'Badge', x: 0, y: 0, w: W, h: H, fill: cardFill, stroke: { width: Math.max(1.5, mm(0.1)), color: C.mix(bg, ink, 0.25) } })].concat(side[0], slot());
        var pg = K.sheet(env, { paper: v.paper, trim: { w: W, h: H }, bleed: 0, gap: mm(4), back: side[2], duplex: !!B, title: 'ID badges', draw: function (x, y, i) { return K.copy(src, x, y, i + 1).concat(K.copy(src.filter(function (l) { return l.groupId; }).map(function (l) { var c = Object.assign({}, l); delete c.groupId; return c; }), x, y, 'g' + (i + 1))); } });
        pg.values = side[1];
        pages.push(pg);
      });
    }
    return { name: 'ID badge — ' + v.name, pages: pages };
  }

  /* ---------- Modern designs (docs/MAKERS.md, "Modern designs"). A badge is read across a room: the name takes the
     largest box there is, and what the holder is (staff, visitor) never shrinks to a footnote. ---------- */
  function sam(kind, org, name, role, idno, valid, photo) { return { kind: kind, org: org, name: name, role: role, idno: idno, valid: valid, photo: photo || '' }; }
  var MODERN = [
    { id: 'portrait', name: 'Portrait', tags: ['photo', 'bold'], hint: 'The photo runs to the edges, the name sits on solid colour.', f: 'Bricolage Grotesque', pal: { bg: '#0F4A4C', ink: '#F7F3E8', a: '#FFB84D' }, sample: sam('staff', 'Northwind Clinic', 'Amara Okafor', 'Nurse', 'NW-00412', '31 December 2027', 'sample:portrait-01') },
    { id: 'bigname', name: 'Big name', tags: ['bold', 'minimal'], hint: 'The name fills the badge. No photo needed.', f: 'League Gothic', pal: { bg: '#FFCE1F', ink: '#15130C', a: '#15130C' }, sample: sam('event', 'Open Type Days', 'Jonas Weber', 'Speaker', 'OT-118', '8 May 2027') },
    { id: 'arch', name: 'Arch', tags: ['photo', 'colourful'], hint: 'The photo stands in an arch on the bottom edge.', f: 'Bricolage Grotesque', pal: { bg: '#FFC4D3', ink: '#2A0F2E', a: '#5B1A5E' }, sample: sam('student', 'Lindholm Art School', 'Naomi Tesfaye', 'Printmaking', 'LA-2207', 'June 2028', 'sample:portrait-02') },
    { id: 'repeat', name: 'Repeat', tags: ['bold', 'colourful'], hint: 'What the holder is, repeated right across the badge.', f: 'Archivo', pal: { bg: '#FF5A2A', ink: '#1B0E08', a: '#FF5A2A' }, sample: sam('visitor', 'Harbour Works', 'Mei Tanaka', 'Guest of Ruth Adeyemi', 'V-0931', '12 November 2026') },
    { id: 'tiles', name: 'Tiles', tags: ['playful', 'colourful'], hint: 'Cut shapes in flat colours, with the photo as one of the tiles.', f: 'Jost', pal: { bg: '#FFF6E6', ink: '#1F2A44', a: '#E5533D', c: '#F4B63F', d: '#2F7F79', e: '#F3D9C6' }, sample: sam('staff', 'Casa Bloque', 'Grace Boateng', 'Workshop lead', 'CB-044', '2027', 'sample:portrait-03') },
    { id: 'haze', name: 'Haze', tags: ['colourful', 'elegant'], hint: 'Soft pools of colour under a light, large name.', f: 'Figtree', pal: { bg: '#FBE7D3', ink: '#1D1B26', a: '#FF7A45', c: '#7CC6C3', d: '#F9C74F' }, sample: sam('event', 'Slow Web Summit', 'Chloé Martin', 'Osmia Studio', 'SW-3021', '15 March 2027') },
    { id: 'round', name: 'Round', tags: ['photo', 'minimal'], hint: 'A very large round photo leaves the badge at one edge.', f: 'Figtree', pal: { bg: '#EFEBE1', ink: '#16211C', a: '#0E6B4C' }, sample: sam('staff', 'Field & Verge', 'Joyce Kamara', 'Head gardener', 'FV-017', '2028', 'sample:portrait-03') },
    { id: 'spine', name: 'Spine', tags: ['bold', 'photo'], hint: 'What the holder is reads up one side in tall letters.', f: 'League Gothic', pal: { bg: '#FFFFFF', ink: '#10131C', a: '#2338D6' }, sample: sam('visitor', 'Eastfield Data', 'Hana Bekele', 'Auditor', 'V-2250', '3 February 2027', 'sample:portrait-01') },
    { id: 'codefirst', name: 'Code first', tags: ['minimal', 'bold'], hint: 'A large code for quick check-in, the name right under it.', f: 'Inter Tight', pal: { bg: '#C7F23C', ink: '#11160A', a: '#11160A' }, sample: sam('event', 'Riverside Run', 'Kwame Mensah', 'Team Eastfield', 'RUN-4471', '9 August 2027') },
    { id: 'contour', name: 'Contour', tags: ['dark', 'elegant'], hint: 'Fine map lines on a dark badge.', f: 'Outfit', pal: { bg: '#10231F', ink: '#F0F5EE', a: '#7BE0B4' }, sample: sam('staff', 'Kestrel Mountain Guides', 'Inés Duarte', 'Lead guide', 'KM-008', 'October 2027') },
    { id: 'initial', name: 'Giant letter', tags: ['elegant', 'bold'], hint: 'The first letter of your organisation, far larger than the badge.', f: 'Fraunces', pal: { bg: '#B3261E', ink: '#FFF3E6', a: '#FFD9C2' }, sample: sam('staff', 'Rosso Cantina', 'Ruben Achterberg', 'Wine buyer', 'RC-021', '2027') },
    { id: 'ledger', name: 'Index', tags: ['minimal', 'photo'], hint: 'Fine lines, with each detail in its own labelled cell.', f: 'Geist', pal: { bg: '#E7EBE6', ink: '#17211B', a: '#17211B' }, sample: sam('student', 'Building Forum Berlin', 'Leah Brandt', 'Timber structures', 'BF-3310', 'March 2028', 'sample:portrait-02') }
  ];
  var BYID = {}; MODERN.forEach(function (m) { BYID[m.id] = m; });
  var META = { portrait: { featured: 1 }, bigname: { featured: 2 }, arch: { featured: 3 }, repeat: { featured: 4 }, tiles: { featured: 5 }, haze: { featured: 6 },
    clean: { tags: ['minimal', 'photo'] }, band: { tags: ['classic', 'photo'] }, dark: { tags: ['dark', 'photo'] }, soft: { tags: ['playful', 'photo'] }, bold: { tags: ['bold', 'photo'] } };

  function buildModern(v, env, K, D) {
    var def = BYID[env.style], id = def.id, W = env.W, H = env.H, C = env.color, mm = env.print.mm, tall = H > W, p = Object.assign({}, def.pal), head = def.f;
    var u = mm(1) * (tall ? Math.min(W / mm(54), H / mm(85.6)) : Math.min(W / mm(85.6), H / mm(54))), m = 5 * u, R = W - m, B = H - m, kind = (KIND[v.kind] || KIND.staff)[0];
    if (v.accent) { if (p.a === p.bg) p.bg = v.accent; p.a = v.accent; if (id === 'bigname' || id === 'codefirst') { p.bg = v.accent; p.a = p.ink = C.readable(v.accent, [p.ink, '#FFFFFF', '#111111']); } }
    var hw = head === 'League Gothic' ? 400 : 700, small = { 'League Gothic': 'Barlow', Fraunces: 'Figtree', 'Bricolage Grotesque': 'Bricolage Grotesque' }[head] || head;
    var slotOn = v.slot !== false, top = slotOn ? 11 * u : 6 * u, hasQr = v.code !== false && !!v.idno, half = W / 2 - 9 * u - m, word = v.org || v.name || kind, first = D.firstLetter(word, 'A');
    function on(bg, pref) { return C.readable(bg, [].concat(pref || [], p.ink, '#FFFFFF', '#111111')); }
    function soft(ink, bg) { return C.readable(bg, [C.mix(ink, bg, 0.22), ink]); }
    function sm(lid, name, text, color, o) { return Object.assign({ id: lid, name: name, text: text, font: small, weight: 600, size: 2.9 * u, min: 1.7 * u, lines: 1, lh: 1.18, color: color, gap: 2 * u }, o); }

    function front(vals) {
      var P = new D.Side(env, K, vals), ground = p.bg;
      /* The name filling its box on as many lines as makes it largest. */
      function name(o) {
        var spec = Object.assign({ id: 'name', name: 'Name', text: v.name, font: head, weight: hw, lh: 0.95, tr: hw === 400 ? 0 : -0.035, lines: 3, min: 3 * u, input: 'name' }, o), s = P.big(spec);
        if (o.cap) s = Math.min(s, o.cap * u);
        var z = P.size(Object.assign({}, spec, { size: s, min: s }));
        return P.t(Object.assign({}, spec, { size: s, min: s * 0.5, field: 'name' }, o.foot ? { top: null, base: o.top + o.h } : o.mid ? { top: o.top + (o.h - z.h) / 2, mid: null } : null));
      }
      function role(color, o) { return v.role ? P.t(sm('role', 'Role', v.role, color, Object.assign({ size: 3.5 * u, min: 2 * u, lines: 2, field: 'role', input: 'role' }, o))) : { top: o.base != null ? o.base : o.top, base: o.top != null ? o.top : o.base }; }
      function org(color, o) {
        if (v.logo) { var h = (o.lg || 7) * u, y = o.base != null ? o.base - h : o.top; P.push(K.logo(env, v.logo, { x: o.x, y: y, w: o.w, h: h }, { align: o.al || 'left', valign: 'top' })); return { top: y, base: y + h }; }
        return v.org ? P.t(sm('org', 'Organisation', v.org, color, Object.assign({ lines: 2, input: 'org' }, o))) : { top: o.base != null ? o.base : o.top, base: o.top != null ? o.top : o.base };
      }
      /* What the holder is, as a solid label. */
      function tag(o) {
        var h = (o.h || 6.6) * u, spec = { id: 'kind', name: 'Badge type', text: kind, font: small, weight: 700, size: h * 0.56, min: 2 * u, lines: 1, upper: true, tr: 0.04, w: o.w || 60 * u }, w = P.size(spec).f.textWidth + h * 0.95, x = o.right != null ? o.right - w : o.cx != null ? o.cx - w / 2 : o.x;
        P.rect(x, o.y, w, h, o.fill, { id: 'kind-tag', name: 'Badge type label', radius: o.round ? h / 2 : 0 });
        P.t(Object.assign({}, spec, { x: x, w: w, al: 'center', mid: o.y + h / 2, color: o.color }));
        return { x: x, w: w, base: o.y + h };
      }
      function kindText(color, o) { return P.t(Object.assign({ id: 'kind', name: 'Badge type', text: kind, font: small, weight: 700, size: 4 * u, min: 2.4 * u, lines: 1, upper: true, tr: 0.03, color: color }, o)); }
      /* Number, date and code. Returns the top of what it takes. */
      function info(o) {
        var q = hasQr ? (o.q || 15) * u : 0, bare = C.luminance(o.bg) > 0.55, items = [v.idno ? sm('id', 'ID number', v.idno, o.color, { font: 'JetBrains Mono', weight: 600, size: 2.8 * u, min: 1.4 * u, lines: 2, field: 'id', gap: 1.8 * u }) : null, v.valid ? sm('valid', 'Valid until', o.plain ? v.valid : 'Valid until ' + v.valid, soft(o.color, o.bg), { weight: 500, size: 2.1 * u, min: 1.5 * u, lines: 3 }) : null];
        if (q) P.qr(v.idno, o.left ? o.x : o.x + o.w - q, o.base - q, q, { bg: o.bg, fg: o.color, key: 'id' });
        var gap = q ? q + (bare ? 4.6 : 2.6) * u : 0, st = P.stack(items, { x: o.left ? o.x + gap : o.x, w: o.w - gap, base: o.base, h: 16 * u });
        return Math.min(o.base - q, st.top);
      }
      /* A round photo that leaves the badge: only the part on the badge is made, so a print sheet stays clean. */
      function disc(cx, cy, r) {
        var x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r), x1 = Math.min(W, cx + r), y1 = Math.min(H, cy + r), a = cx - x0, b = cy - y0;
        photo(x0, y0, x1 - x0, y1 - y0, { maskPath: 'M' + (a - r) + ' ' + b + 'A' + r + ' ' + r + ' 0 1 1 ' + (a + r) + ' ' + b + 'A' + r + ' ' + r + ' 0 1 1 ' + (a - r) + ' ' + b + 'Z' });
      }
      function photo(x, y, w, h, o) { P.photo(v.photo, x, y, w, h, Object.assign({ label: 'Photo' }, o)); }
      var has = !!v.photo, DRAW = {
        portrait: function () {
          if (tall) {
            var y0 = slotOn ? 10 * u : 0, y1 = H * 0.53; photo(0, y0, W, y1 - y0);
            tag({ x: m, y: y1 - 3.6 * u, fill: p.a, color: on(p.a), h: 7.2 });
            var q = hasQr ? 14.5 * u : 0, wl = W - 2 * m - (q ? q + 3 * u : 0); if (q) P.qr(v.idno, R - q, B - q, q, { bg: p.bg, fg: p.ink, key: 'id' });
            if (v.logo) P.push(K.logo(env, v.logo, { x: m, y: B - 5 * u, w: wl, h: 5 * u }, { align: 'left', valign: 'bottom' }));
            var st = P.stack([v.idno ? sm('id', 'ID number', v.idno, p.ink, { font: 'JetBrains Mono', size: 2.5 * u, min: 1.3 * u, field: 'id', gap: 1.7 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, soft(p.ink, p.bg), { weight: 500, size: 1.9 * u, min: 1.3 * u }) : null, v.org && !v.logo ? sm('org', 'Organisation', v.org, p.ink, { size: 2.3 * u, min: 1.4 * u, input: 'org' }) : null], { x: m, w: wl, base: B - (v.logo ? 6.6 * u : 0), h: 9 * u });
            var r = role(p.a === p.bg ? p.ink : C.ensure(p.a, p.bg, 4.6), { x: m, w: wl, base: st.top - 3 * u, size: 3.2 * u, lines: 1 });
            name({ x: m, w: W - 2 * m, top: y1 + 6.8 * u, h: Math.min(r.top - 2.6 * u, q ? B - q - 1.6 * u : 1e9) - y1 - 6.8 * u, lines: 2, cap: 10, mid: 1, color: p.ink });
          } else {
            var pw = W * 0.42, x = pw + 6 * u, w = R - x; photo(0, 0, pw, H);
            tag({ x: pw - 3.5 * u, y: slotOn ? 11 * u : m, fill: p.a, color: on(p.a), h: 7.2 });
            var t = (slotOn ? 11 * u : m) + 7.2 * u, y2 = info({ x: x, w: w, base: B, color: p.ink, bg: p.bg, q: 13 });
            org(p.ink, { x: W / 2 + 10 * u, w: R - W / 2 - 10 * u, al: 'right', top: m, size: 2.5 * u, lg: 5 });
            var r = role(C.ensure(p.a, p.bg, 4.6), { x: x, w: w, base: y2 - 3 * u, size: 3.2 * u });
            name({ x: x, w: w, top: t + 3.4 * u, h: r.top - t - 6.6 * u, lines: 2, cap: 12, mid: 1, color: p.ink });
          }
        },
        bigname: function () {
          var y2;
          if (tall) {
            var x0 = m; if (has) { photo(m, top, 15 * u, 15 * u, { mask: 'ellipse' }); x0 = m + 18 * u; }
            var k = tag({ x: x0, y: top, fill: p.a, color: on(p.a, [p.bg]), h: 6.6 }), o = org(p.ink, { x: x0, w: R - x0, top: k.base + 2.6 * u, size: 2.7 * u, lg: 5 });
            y2 = info({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: p.bg });
            var r = role(p.ink, { x: m, w: W - 2 * m, base: y2 - 4 * u, size: 4.2 * u }), t0 = Math.max(o.base, has ? top + 15 * u : 0) + 4.4 * u;
            name({ x: m, w: W - 2 * m, top: t0, h: r.top - t0 - 3.6 * u, upper: true, lh: 0.9, mid: 1, color: p.ink });
          } else {
            tag({ right: R, y: m, fill: p.a, color: on(p.a, [p.bg]), h: 6 }); org(p.ink, { x: m, w: half, top: m + 1 * u, size: 2.7 * u, lg: 5 });
            y2 = B - 13 * u; var ph = has ? 16 * u : 0; if (has) photo(m, B - 13 * u, 13 * u, 13 * u, { mask: 'ellipse' });
            info({ x: W * 0.52, w: R - W * 0.52, base: B, color: p.ink, bg: p.bg, q: 13 }); role(p.ink, { x: m + ph, w: W * 0.5 - m - ph, base: B, size: 4 * u });
            name({ x: m, w: W - 2 * m, top: 14.5 * u, h: y2 - 18.4 * u, upper: true, lh: 0.88, lines: 2, mid: 1, color: p.ink });
          }
        },
        arch: function () {
          function arch(x, y, w) { var h = H - y, r = w / 2; photo(x, y, w, h, { maskPath: 'M0 ' + h + 'V' + r + 'A' + r + ' ' + r + ' 0 0 1 ' + w + ' ' + r + 'V' + h + 'Z' }); }
          if (tall) {
            var ay = H * 0.47, aw = 28 * u, k = kindText(C.ensure(p.a, p.bg, 4.6), { x: m, w: W - 2 * m, top: top, size: 4 * u }), o = org(p.ink, { x: m, w: W - 2 * m, top: k.base + 2 * u, size: 2.6 * u, lines: 1, lg: 5 });
            arch(R - aw, ay, aw);
            var r = role(p.ink, { x: m, w: W - 2 * m - 4 * u, base: ay + (v.role && String(v.role).length > 16 ? -2 : 1) * u, size: 3.1 * u, lines: 1, min: 1.9 * u });
            name({ x: m, w: W - 2 * m, top: o.base + 3.4 * u, h: r.top - o.base - 6.4 * u, lines: 2, mid: 1, color: C.ensure(p.a, p.bg, 4.6) });
            var cw = W - aw - 2 * m - 3 * u, q = Math.min(cw, 14 * u), st = P.stack([v.idno ? sm('id', 'ID number', v.idno, p.ink, { font: 'JetBrains Mono', size: 2.2 * u, min: 1.3 * u, lines: 3, field: 'id' }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, p.ink, { weight: 500, size: 1.9 * u, min: 1.4 * u, lines: 4 }) : null], { x: m, w: cw, base: B, h: 14 * u });
            if (hasQr) P.qr(v.idno, m, st.top - 3.6 * u - q, q, { bg: p.bg, fg: '#111111', key: 'id' });
          } else {
            var aw2 = 31 * u, ax = R - aw2; arch(ax, 10 * u, aw2);
            var w = ax - m - 5 * u, y2 = info({ x: m, w: w, base: B, color: p.ink, bg: p.bg, q: 13, left: 1 }), k2 = kindText(C.ensure(p.a, p.bg, 4.6), { x: m, w: half, top: m, size: 4 * u }), r2 = role(p.ink, { x: m, w: w, base: y2 - 4 * u, size: 3.1 * u });
            var o2 = org(p.ink, { x: m, w: half, top: k2.base + 1.8 * u, size: 2.4 * u, lg: 4.4, lines: 1 });
            name({ x: m, w: w, top: o2.base + 3 * u, h: r2.top - o2.base - 5.8 * u, lines: 2, mid: 1, cap: 13, color: C.ensure(p.a, p.bg, 4.6) });
          }
        },
        repeat: function () {
          var card = '#FFFFFF', ink = '#17110E', txt = kind.toUpperCase(), cx = m * 0.8, cy = tall ? (has ? 26 : 35) * u : 21 * u, dim = C.mix(p.bg, on(p.bg), 0.16), lit = on(p.bg), s, one, i, k;
          var g = D.ink(txt + ' ', head, 900), rows = tall ? 8 : 6, pit = H / rows, cap = pit * 0.72; s = cap / D.metrics({ font: head, weight: 900 }).cap; one = (g.adv - 0.03 * (txt.length + 1)) * s;
          var fit = one > W * 0.98 ? W * 0.98 / one : 1; s *= fit; one *= fit; cap *= fit; if (fit < 1) { rows = Math.round(H / (cap * 1.36)); pit = H / rows; }
          var at = tall ? Math.max(1, Math.floor((cy - 2 * u) / pit) - 1) : 1, reps = Math.ceil(W / one) + 2, line = []; for (k = 0; k < reps; k++) line.push(txt);
          for (i = 0; i < rows; i++) {
            var base = i * pit + (pit + cap) / 2, odd = (i - at) % 2, half2 = odd ? txt.slice(Math.ceil(txt.length / 2)) + ' ' : '';
            P.t({ id: 'wall', name: 'Repeated word', text: half2 + line.join(' '), font: head, weight: 900, size: s, min: s, tr: -0.03, lines: 1, x: odd ? 0 : cx, w: one * (reps + 1), base: base, color: dim, ghost: 1 });
            if (i === at) { P.rect(cx - 0.6 * u, i * pit, Math.min(one - 0.12 * s, W), pit, p.bg, { id: 'clear', name: 'Clear space' }); P.t({ id: 'kind', name: 'Badge type', text: txt, font: head, weight: 900, size: s, min: s * 0.9, tr: -0.03, lines: 1, x: cx, w: Math.max(one, 10 * u), base: base, color: lit }); }
          }
          cy = Math.max(cy, (at + 1) * pit + 1.4 * u);
          P.rect(cx, cy, W - 2 * cx, H - cy - cx, card, { id: 'panel', name: 'White panel' });
          var x = cx + 4 * u, w = W - 2 * x, y1 = H - cx - 4 * u, ac = C.ensure(p.a, card, 4.6), pw = has ? (tall ? 13 : 0) * u : 0;
          if (tall) {
            if (has) photo(R - 3 * u - pw, cy + 3.6 * u, pw, pw, { radius: 0 });
            var o = org(ink, { x: x, w: w - (pw ? pw + 2 * u : 0), top: cy + 4.4 * u, size: 2.5 * u, lg: 5 }), t = Math.max(o.base, pw ? cy + 3.6 * u + pw : 0) + 3.4 * u, y2 = info({ x: x, w: w, base: y1, color: ink, bg: card, q: 13 }), r = role(ink, { x: x, w: w, base: y2 - 3 * u, size: 3 * u });
            name({ x: x, w: w, top: t, h: r.top - t - 2.6 * u, lines: 2, weight: 800, mid: 1, color: ac });
          } else {
            var ph = H - cy - cx, x2 = x, w2 = w; if (has) { photo(cx, cy, ph * 0.8, ph); x2 = cx + ph * 0.8 + 4 * u; w2 = W - cx - 4 * u - x2; }
            var qs = hasQr ? 13 * u : 0, wn = w2 - (qs ? qs + 3 * u : 0); if (qs) P.qr(v.idno, x2 + w2 - qs, y1 - qs, qs, { bg: card, fg: ink, key: 'id' });
            var st = P.stack([v.org && !v.logo ? sm('org', 'Organisation', v.org, ink, { size: 2.2 * u, input: 'org' }) : null, v.idno ? sm('id', 'ID number', v.idno, ink, { font: 'JetBrains Mono', size: 2.1 * u, min: 1.3 * u, field: 'id', gap: 1.6 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, ink, { weight: 500, size: 1.9 * u, min: 1.3 * u }) : null], { x: x2, w: wn, base: y1, h: 10 * u });
            if (v.logo) P.push(K.logo(env, v.logo, { x: x2 + w2 - 13 * u, y: cy + 3 * u, w: 13 * u, h: 5 * u }, { align: 'right', valign: 'top' }));
            var r3 = role(ink, { x: x2, w: wn, base: st.top - 2.6 * u, size: 2.8 * u, lines: 1 }); name({ x: x2, w: v.logo || qs ? wn : w2, top: cy + 3.6 * u, h: r3.top - cy - 6 * u, lines: 2, weight: 800, mid: 1, color: ac });
          }
        },
        tiles: function () {
          var cs = [p.a, p.ink, p.c, p.d, p.e], ac = C.ensure(p.a, p.bg, 4.6), s;
          if (tall) {
            s = W / 5; P.tiles(0, 0, 5, 3, s, word, cs); if (has) photo(2 * s, s, 2 * s, 2 * s);
            var y0 = 3 * s + 4.4 * u, k = kindText(ac, { x: m, w: W * 0.5, top: y0, size: 3.6 * u }); org(p.ink, { x: W * 0.5, w: R - W * 0.5, al: 'right', top: y0, size: 2.4 * u, lg: 4.4 });
            var y2 = info({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: p.bg, q: 13.5 }), r = role(p.ink, { x: m, w: W - 2 * m, base: y2 - 3 * u, size: 3.2 * u });
            name({ x: m, w: W - 2 * m, top: k.base + 3.8 * u, h: r.top - k.base - 6.4 * u, lines: 2, mid: 1, color: p.ink });
          } else {
            s = H / 4; P.tiles(0, 0, 2, 4, s, word, cs); if (has) photo(0, s, 2 * s, 2 * s);
            var x = 2 * s + 6 * u, w = R - x, y3 = info({ x: x, w: w, base: B, color: p.ink, bg: p.bg, q: 13 }), k3 = kindText(ac, { x: x, w: w * 0.5, top: top, size: 3.6 * u }); org(p.ink, { x: x + w * 0.5, w: w * 0.5, al: 'right', top: top, size: 2.3 * u, lg: 4.4 });
            var r3 = role(p.ink, { x: x, w: w, base: y3 - 3 * u, size: 3 * u }); name({ x: x, w: w, top: k3.base + 4.4 * u, h: r3.top - k3.base - 7.2 * u, lines: 2, mid: 1, color: p.ink });
          }
        },
        haze: function () {
          P.mesh(0, 0, W, H, p.bg, [[p.d, 0, 0.06, 0.45], [p.a, 1, 0.12, 0.46], [p.c, 0.95, 0.92, 0.46], [C.mix(p.a, '#FFFFFF', 0.4), 0.05, 0.8, 0.36]]);
          var base = C.mix(p.bg, '#FFFFFF', 0.3), t = top;
          if (tall) {
            if (has) { photo(m, t, 20 * u, 20 * u, { mask: 'ellipse' }); }
            var o = org(p.ink, { x: has ? m + 23 * u : m, w: has ? W - 2 * m - 23 * u : W - 2 * m, top: t, size: 2.9 * u, lg: 6 }), y2 = info({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: base }), y1 = Math.max(o.base, has ? t + 20 * u : 0), k = kindText(p.ink, { x: m, w: W - 2 * m, base: y2 - 4.4 * u, size: 3.4 * u, upper: false, tr: 0, weight: 600 }), r = role(p.ink, { x: m, w: W - 2 * m, base: k.top - 2.4 * u, size: 3.4 * u, weight: 500 });
            name({ x: m, w: W - 2 * m, top: y1 + 4 * u, h: r.top - y1 - 7.6 * u, weight: 500, tr: -0.055, foot: 1, color: p.ink });
          } else {
            org(p.ink, { x: m, w: half, top: m, size: 2.8 * u, lg: 5 }); kindText(p.ink, { x: W / 2 + 9 * u, w: half, al: 'right', top: m, size: 3.4 * u, upper: false, tr: 0, weight: 600 });
            var x = m; if (has) { photo(m, B - 21 * u, 21 * u, 21 * u, { mask: 'ellipse' }); x = m + 24 * u; }
            info({ x: W * 0.55, w: R - W * 0.55, base: B, color: p.ink, bg: base, q: 13 }); role(p.ink, { x: x, w: W * 0.53 - x, base: B, size: 3.4 * u, weight: 500 });
            name({ x: x, w: R - x, top: 13 * u, h: B - 29.5 * u, lines: has ? 2 : 2, weight: 500, tr: -0.055, mid: 1, color: p.ink });
          }
        },
        round: function () {
          var ac = C.ensure(p.a, p.bg, 4.6);
          if (tall) {
            var r = 21.5 * u, cx = W - 14 * u, cy = (slotOn ? 26 : 19) * u; disc(cx, cy, r);
            var y0 = cy + r, q = hasQr ? 14.5 * u : 0, wl = W - 2 * m - (q ? q + 4.6 * u : 0); kindText(ac, { x: m, w: 22 * u, base: y0 - 0.5 * u, size: 3.8 * u });
            if (q) P.qr(v.idno, R - q, B - q, q, { bg: p.bg, fg: p.ink, key: 'id' });
            if (v.logo) P.push(K.logo(env, v.logo, { x: m, y: top, w: 11 * u, h: 6 * u }, { align: 'left', valign: 'top' }));
            var st = P.stack([v.role ? sm('role', 'Role', v.role, ac, { size: 3 * u, min: 1.7 * u, field: 'role', input: 'role', gap: 2.4 * u }) : null, v.org && !v.logo ? sm('org', 'Organisation', v.org, p.ink, { size: 2.3 * u, min: 1.4 * u, input: 'org', gap: 2.4 * u }) : null, v.idno ? sm('id', 'ID number', v.idno, p.ink, { font: 'JetBrains Mono', size: 2.3 * u, min: 1.3 * u, field: 'id', gap: 1.7 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, soft(p.ink, p.bg), { weight: 500, size: 1.9 * u, min: 1.3 * u }) : null], { x: m, w: wl, base: B, h: 16 * u });
            var yb = Math.min(st.top, B - q); name({ x: m, w: W - 2 * m, top: y0 + 3.6 * u, h: yb - y0 - 7 * u, lines: 2, mid: 1, color: p.ink });
          } else {
            var r2 = 29 * u, cx2 = 9 * u, cy2 = H * 0.5; disc(cx2, cy2, r2);
            var x = cx2 + r2 + 4 * u, w = R - x, y3 = info({ x: x, w: w, base: B, color: p.ink, bg: p.bg, q: 13 }), k2 = kindText(ac, { x: W / 2 + 9 * u, w: half, al: 'right', top: m, size: 3.8 * u }), o2 = org(p.ink, { x: x, w: w, top: top + 1 * u, size: 2.5 * u, lg: 4.4 });
            var r4 = role(p.ink, { x: x, w: w, base: y3 - 3 * u, size: 3.1 * u }); name({ x: x, w: w, top: o2.base + 3.6 * u, h: r4.top - o2.base - 6.4 * u, lines: 2, mid: 1, color: p.ink });
          }
        },
        spine: function () {
          var bw = tall ? 16 * u : 17 * u, oa = on(p.a, ['#FFFFFF']), spec = { id: 'kind', name: 'Badge type', text: kind, font: head, weight: 400, upper: true, lh: 0.9, lines: 1, color: oa, w: H - 8 * u, h: bw - 5 * u }, s = P.big(spec), z = P.size(Object.assign({}, spec, { size: s, min: s }));
          P.rect(0, 0, bw, H, p.a, { id: 'band', name: 'Column' }); P.turn(Object.assign({}, spec, { size: s, min: s }), { x: (bw - z.h) / 2, y: 4 * u, w: z.h, h: H - 8 * u });
          var x = bw + 4.4 * u, w = R - x + 1 * u, y2 = info({ x: x, w: w, base: B, color: p.ink, bg: p.bg, q: tall ? 14 : 13 });
          if (tall) {
            var ph = 27 * u; photo(x, top, 22 * u, ph); var r = role(p.ink, { x: x, w: w, base: y2 - 3 * u, size: 3 * u }), t = top + ph + 4 * u;
            org(C.ensure(p.a, p.bg, 4.6), { x: x + 24.4 * u, w: Math.max(6 * u, W - x - 26 * u), top: top, size: 2 * u, min: 1.4 * u, lines: 4, lg: 5 });
            name({ x: x, w: w, top: t, h: r.top - t - 3 * u, upper: true, lh: 0.92, lines: 2, mid: 1, color: p.ink });
          } else {
            var pw = 20 * u, px = R - pw + 1 * u; photo(px, top, pw, 22 * u); var w2 = px - x - 4 * u, o = org(C.ensure(p.a, p.bg, 4.6), { x: x, w: Math.min(w2, W / 2 - 9 * u - x), top: m + 0.5 * u, size: 2.3 * u, lg: 4.4 }), r2 = role(p.ink, { x: x, w: w2, base: Math.max(y2 - 3 * u, top + 22 * u), size: 3 * u });
            var t2 = Math.max(o.base + 3 * u, 11 * u); name({ x: x, w: w2, top: t2, h: r2.top - t2 - 2.8 * u, upper: true, lh: 0.92, lines: 2, mid: 1, color: p.ink });
          }
        },
        codefirst: function () {
          if (tall) {
            var q = (has ? 25.5 : 30) * u, k = tag({ cx: W / 2, y: top, fill: p.ink, color: on(p.ink, [p.bg]), h: 6.6, round: 1 }), y = k.base + 5.4 * u;
            if (has) { photo(W - m - 13 * u, y, 13 * u, 13 * u, { mask: 'ellipse' }); }
            if (hasQr) P.qr(v.idno, has ? m : (W - q) / 2, y, q, { bg: p.bg, fg: '#111111', key: 'id' });
            var y1 = hasQr ? y + q + 6 * u : y, al = has ? 'left' : 'center', st = P.stack([v.org && !v.logo ? sm('org', 'Organisation', v.org, p.ink, { size: 2.5 * u, input: 'org' }) : null, v.idno ? sm('id', 'ID number', v.idno + '', p.ink, { font: 'JetBrains Mono', size: 2.3 * u, min: 1.4 * u, field: 'id', gap: 1.7 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, p.ink, { weight: 500, size: 2.1 * u, min: 1.4 * u }) : null], { x: m, w: W - 2 * m, al: al, base: B, h: 12 * u }), yl = st.top;
            if (v.logo) { yl -= 7.4 * u; P.push(K.logo(env, v.logo, { x: m, y: yl, w: W - 2 * m, h: 5 * u }, { align: al, valign: 'top' })); }
            var r = role(p.ink, { x: m, w: W - 2 * m, al: al, base: yl - 3.4 * u, size: 3.2 * u, lines: 1 }); name({ x: m, w: W - 2 * m, al: al, top: y1, h: r.top - y1 - 2.8 * u, lines: 2, weight: 800, mid: 1, color: p.ink });
          } else {
            var q2 = 32 * u, qy = B - q2, x = hasQr ? m + q2 + 7 * u : m, w = R - x;
            if (hasQr) P.qr(v.idno, m, qy, q2, { bg: p.bg, fg: '#111111', key: 'id' }); org(p.ink, { x: m, w: half, top: m, size: 2.6 * u, lg: 5 });
            tag({ right: R, y: m, fill: p.ink, color: on(p.ink, [p.bg]), h: 6, round: 1 }); if (has) photo(R - 12 * u, B - 12 * u, 12 * u, 12 * u, { mask: 'ellipse' });
            var st2 = P.stack([v.idno ? sm('id', 'ID number', v.idno, p.ink, { font: 'JetBrains Mono', size: 2.5 * u, min: 1.4 * u, field: 'id' }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, p.ink, { weight: 500, size: 2.1 * u, min: 1.4 * u, lines: 2 }) : null], { x: x, w: w - (has ? 14 * u : 0), base: B, h: 9 * u });
            var r2 = role(p.ink, { x: x, w: w - (has ? 14 * u : 0), base: st2.top - 3.4 * u, size: 3.2 * u }); name({ x: x, w: w, top: 14 * u, h: r2.top - 17 * u, lines: 2, weight: 800, mid: 1, color: p.ink });
          }
        },
        contour: function () {
          P.contours(0, 0, W, H, word, C.mix(p.bg, p.a, 0.3), 0.14 * u, { levels: 13, hills: 7 });
          plain(p.bg, C.ensure(p.a, p.bg, 4.6), { mask: 'ellipse' });
        },
        initial: function () {
          var cap = (tall ? 100 : 84) * u, tone = C.mix(p.bg, '#000000', 0.16);
          if (v.accent && id === 'initial') { ground = p.bg = v.accent; tone = C.mix(p.bg, '#000000', 0.16); p.ink = on(p.bg, ['#FFFFFF']); p.a = p.ink; }
          if (D.marked(first)) P.wholeGlyph(first, { x: W * (tall ? 0.12 : 0.4), y: 4 * u, w: W * (tall ? 0.88 : 0.6) - 3 * u, h: H - 8 * u }, { font: head, weight: 700, color: tone });
          else P.glyph(first, { font: head, weight: 700, capH: cap, x: W * (tall ? 0.2 : 0.42), base: cap, color: tone });
          plain(tone, C.ensure(p.a, tone, 4.6), {});
        },
        ledger: function () {
          var t = Math.max(2, 0.16 * u), lab = C.ensure('#5E6862', p.bg, 4.6), ac = C.ensure(p.a, p.bg, 4.6);
          function label(s, x, y) { P.t({ id: 'label', name: 'Label', text: s, font: 'Geist Mono', weight: 400, size: 1.75 * u, min: 1.5 * u, lines: 1, x: x, w: 20 * u, top: y + 2.4 * u, color: lab }); }
          function cell(key, title, text, x, y, w, o) { if (!text) return; label(title, x, y); P.t(sm(key, title, text, p.ink, Object.assign({ x: x, w: w, top: y + 6 * u, size: 2.7 * u, min: 1.5 * u, weight: 500, lines: 2 }, o))); }
          if (tall) {
            var y0 = slotOn ? 10 * u : 0, y1 = y0 + 30 * u, y2 = y1 + 20 * u, y3 = y2 + 9 * u, xm = W * 0.55; photo(0, y0, xm, y1 - y0); if (y0) P.rule(0, y0, W, p.ink, t);
            kindText(ac, { x: xm + 3 * u, w: W - xm - 5 * u, base: y1 - 3.4 * u, size: 3.6 * u, upper: false, tr: -0.02, weight: 600 }); org(p.ink, { x: xm + 3 * u, w: W - xm - 5 * u, top: y0 + 4 * u, size: 2.3 * u, weight: 500, lines: 3, lg: 5 });
            P.vrule(xm, y0, y1 - y0, p.ink, t); [y1, y2].forEach(function (y) { P.rule(0, y, W, p.ink, t); }); P.rule(0, y3 + 2.4 * u, xm, p.ink, t); P.vrule(xm, y2, H - y2, p.ink, t);
            label('Name', m * 0.7, y1); name({ x: m * 0.7, w: W - m * 1.4, top: y1 + 6.4 * u, h: y2 - y1 - 9.6 * u, lines: 2, weight: 600, tr: -0.045, mid: 1, color: ac });
            if (v.role) { label('Role', m * 0.7, y2); P.stack([sm('role', 'Role', v.role, p.ink, { size: 2.7 * u, min: 1.5 * u, weight: 500, lines: 2, field: 'role' })], { x: m * 0.7, w: xm - m * 1.2, top: y2 + 6 * u, h: y3 + 2.4 * u - y2 - 6 * u - 1.4 * u }); } cell('id', 'Number', v.idno, m * 0.7, y3 + 2.4 * u, xm - m * 1.2, { field: 'id', font: 'Geist Mono', lines: 1, size: 2.5 * u, min: 1.3 * u });
            if (v.valid) P.t(sm('valid', 'Valid until', 'Valid until ' + v.valid, lab, { weight: 500, size: 1.75 * u, min: 1.25 * u, lines: 2, x: m * 0.7, w: xm - m * 1.2, top: y3 + 11 * u }));
            if (hasQr) { var q = 15.5 * u; P.qr(v.idno, xm + (W - xm - q) / 2, y2 + (H - y2 - q) / 2, q, { bg: p.bg, fg: p.ink, key: 'id' }); }
          } else {
            var x1 = 29 * u, h1 = 14 * u, h2 = 33 * u, x2 = W - 21 * u, q4 = 14.5 * u; photo(0, 0, x1, H); P.vrule(x1, 0, H, p.ink, t);
            org(p.ink, { x: W / 2 + 9.5 * u, w: R - W / 2 - 8 * u, al: 'right', top: 4.4 * u, size: 2.2 * u, weight: 500, lg: 5 }); kindText(ac, { x: x1 + 3.4 * u, w: W / 2 - 1 * u - x1, base: h1 - 3 * u, size: 3.4 * u, upper: false, tr: -0.02, weight: 600, max: 3 });
            P.rule(x1, h1, W - x1, p.ink, t); P.rule(x1, h2, W - x1, p.ink, t); P.vrule(x2, h2, H - h2, p.ink, t);
            name({ x: x1 + 3.4 * u, w: R - x1 - 3.4 * u, top: h1 + 3.4 * u, h: h2 - h1 - 6.8 * u, lines: 2, weight: 600, tr: -0.045, mid: 1, color: ac });
            var w3 = x2 - x1 - 6 * u; P.stack([v.role ? sm('role', 'Role', v.role, p.ink, { size: 3 * u, lines: 2, field: 'role', input: 'role', gap: 2.4 * u }) : null, v.idno ? sm('id', 'ID number', v.idno, p.ink, { font: 'Geist Mono', weight: 500, size: 2.4 * u, min: 1.3 * u, field: 'id', gap: 1.7 * u }) : null, v.valid ? sm('valid', 'Valid until', 'Valid until ' + v.valid, lab, { weight: 500, size: 1.9 * u, min: 1.3 * u }) : null], { x: x1 + 3.4 * u, w: w3, mid: (h2 + H) / 2, h: H - h2 - 6 * u });
            if (hasQr) P.qr(v.idno, x2 + (W - x2 - q4) / 2, h2 + (H - h2 - q4) / 2, q4, { bg: p.bg, fg: p.ink, key: 'id' });
          }
        }
      };
      /* Name at the foot of its space, label at the top: the quiet arrangement over a picture ground. */
      function plain(bg, ac, po) {
        var t = top, y2;
        if (tall) {
          var x = m; if (has) { photo(m, t, 20 * u, 20 * u, po); x = m + 23.4 * u; }
          var k = kindText(ac, { x: x, w: R - x, top: t, size: 3.8 * u }), o = org(p.ink, { x: x, w: R - x, top: k.base + 2.4 * u, size: 2.7 * u, lg: 5 }), y1 = Math.max(o.base, has ? t + 20 * u : 0) + 4.4 * u;
          y2 = info({ x: m, w: W - 2 * m, base: B, color: p.ink, bg: p.bg }); var r = role(ac, { x: m, w: W - 2 * m, base: y2 - 4 * u, size: 3.4 * u });
          name({ x: m, w: W - 2 * m, top: y1, h: r.top - y1 - 3.4 * u, foot: 1, color: p.ink });
        } else {
          kindText(ac, { x: m, w: half, top: m, size: 3.8 * u }); org(p.ink, { x: W / 2 + 9 * u, w: half, al: 'right', top: m, size: 2.5 * u, lg: 5 });
          var x3 = m; if (has) { photo(m, 14 * u, 21 * u, H - 14 * u - m, po.mask ? { radius: 10.5 * u } : po); x3 = m + 25 * u; }
          y2 = info({ x: Math.max(x3, W * 0.5), w: R - Math.max(x3, W * 0.5), base: B, color: p.ink, bg: p.bg, q: 13 });
          var r2 = role(ac, { x: x3, w: has ? R - x3 : W * 0.46 - m, base: has ? y2 - 3 * u : B, size: 3.4 * u }), yb = has ? r2.top - 3 * u : y2 - 4 * u;
          name({ x: x3, w: R - x3, top: 14 * u, h: yb - 14 * u, lines: 2, mid: 1, color: p.ink });
        }
      }
      DRAW[id]();
      return { layers: P.L, bg: ground };
    }

    function back(vals) {
      var P = new D.Side(env, K, vals), g = { repeat: p.bg, haze: p.bg, contour: p.bg, initial: p.bg, portrait: p.a, tiles: p.d, ledger: p.bg, bigname: p.ink, codefirst: p.ink }[id] || p.a, ink = on(g, ['#FFFFFF', p.bg]), body = g, ts = 0;
      if (id === 'haze') { P.mesh(0, 0, W, H, p.bg, [[p.a, 0, 0.1, 0.5], [p.d, 1, 0.9, 0.5], [p.c, 0.9, 0, 0.4]]); ink = p.ink; }
      else if (id === 'contour') { P.contours(0, 0, W, H, word + ' back', C.mix(p.bg, p.a, 0.22), 0.14 * u, { levels: 13, hills: 7 }); body = C.mix(p.bg, p.a, 0.22); }
      else if (id === 'initial') { body = C.mix(p.bg, '#000000', 0.16); if (D.marked(first)) P.wholeGlyph(first, { x: 4 * u, y: 4 * u, w: W - 8 * u, h: H - 8 * u }, { font: head, weight: 700, color: body }); else P.glyph(first, { font: head, weight: 700, capH: 92 * u, x: W * 0.12, base: 92 * u, color: body }); }
      else if (id === 'tiles') { ts = W / (tall ? 4 : 10); P.tiles(0, H - ts, tall ? 4 : 10, 1, ts, word + '.', [p.a, p.ink, p.c, p.bg, p.e]); }
      ink = C.contrast(ink, g) >= 4.5 && C.contrast(ink, body) >= 4.5 ? ink : on(body);
      var foot = id === 'tiles' ? H - ts - 4 * u : B - 1 * u, sh = 8 * u, y = top;
      if (v.logo) { P.push(K.logo(env, v.logo, { x: m, y: y, w: W - 2 * m, h: 8 * u }, { align: 'left', valign: 'top' })); y += 11 * u; }
      P.t(sm('sign-label', 'Signature label', 'Holder’s signature', ink, { size: 2 * u, weight: 500, x: m, w: W - 2 * m, base: foot }));
      P.rect(m, foot - 3.4 * u - sh, tall ? W - 2 * m : 46 * u, sh, '#FFFFFF', { id: 'sign-strip', name: 'Signature strip' });
      var y1 = foot - 7.4 * u - sh;
      P.stack([v.org && !v.logo ? sm('org', 'Organisation', v.org, ink, { font: head, weight: hw, size: (hw === 400 ? 8 : 6) * u, min: 3 * u, lines: 3, lh: 1, gap: 4.4 * u }) : null, sm('backtext', 'Words for the back', v.backtext || 'If found, please return this badge to ' + (v.org || 'the address below') + '.', ink, { weight: 500, size: 2.9 * u, min: 1.8 * u, lines: 9, lh: 1.42, input: 'backtext' })], { x: m, w: Math.min(W - 2 * m, 62 * u), top: y, h: y1 - y });
      return { layers: P.L, bg: g };
    }
    function slot(flat, bg) {
      if (!slotOn) return [];
      var sw = 14 * u, sh = 3 * u, L = env.print.cutMarks({ name: 'Slot punch guide', id: 'slot-guide', color: C.readable(bg, ['#6B6875', '#FFFFFF', '#111111']), outlines: [{ x: (W - sw) / 2, y: 4 * u, w: sw, h: sh, radius: sh / 2 }] });
      return flat ? L.filter(function (l) { return l.type !== 'group'; }).map(function (l) { var c = Object.assign({}, l); delete c.groupId; return c; }) : L;
    }
    var fv = {}, bv = {}, F = front(fv), Bk = v.back ? back(bv) : null, pages = [], sides = [];
    [[F, fv], Bk ? [Bk, bv] : null].filter(Boolean).forEach(function (s) {
      var pg = env.page(s[0].bg); pg.layers = s[0].layers.concat(slot(false, s[0].bg)); pg.values = s[1]; pages.push(pg);
      sides.push({ layers: s[0].layers.concat(slot(true, s[0].bg)), bg: s[0].bg, vals: s[1] });
    });
    return { name: 'ID badge — ' + v.name, pages: pages.concat(D.sheets(env, K, { paper: v.paper, W: W, H: H, trim: { w: W, h: H }, gap: mm(4), title: 'ID badges', piece: 'Badge', outline: C.mix(F.bg, C.readable(F.bg, ['#111111', '#FFFFFF']), 0.25), sides: sides })) };
  }

  function go(K, X, MD) {
    MD.family(MODERN);
    M.register({
      id: 'idbadge',
      name: 'ID badge',
      category: 'Business',
      summary: 'Staff, visitor, student and event badges with a photo, an ID code and a print sheet.',
      keywords: ['id badge', 'id card', 'staff badge', 'visitor pass', 'student card', 'event badge', 'lanyard', 'name badge', 'cr80', 'photo id', 'pass'],
      sizes: [K.size('cr80-tall', 'Card tall', 54, 85.6), K.size('cr80-wide', 'Card wide', 85.6, 54), K.size('lanyard-a6', 'Lanyard A6', 105, 148), K.size('lanyard-4x3', 'Lanyard 4×3', 101.6, 76.2)],
      maxPages: 4,
      inputs: [
        { key: 'kind', label: 'Badge for', type: 'choice', default: 'staff', options: [{ id: 'staff', name: 'Staff' }, { id: 'visitor', name: 'Visitor' }, { id: 'student', name: 'Student' }, { id: 'event', name: 'Event' }] },
        { key: 'org', label: 'Organisation or event', type: 'text', max: 40, placeholder: 'Northwind Clinic' },
        { key: 'name', label: 'Name', type: 'text', required: true, max: 40, placeholder: 'Amara Okafor' },
        { key: 'role', label: 'Role, class or company', type: 'text', max: 40, placeholder: 'Nurse' },
        { key: 'idno', label: 'ID number', type: 'text', max: 24, placeholder: 'NW-00412' },
        { key: 'valid', label: 'Valid until', type: 'text', max: 28, placeholder: '31 December 2027' },
        { key: 'photo', label: 'Photo', type: 'photo' },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'code', label: 'ID number as a QR code', type: 'toggle', default: true },
        { key: 'slot', label: 'Slot punch guide', type: 'toggle', default: true, hint: 'A dashed outline where the lanyard slot goes. Turn off for card printers.' },
        { key: 'back', label: 'Back side', type: 'toggle', default: false },
        { key: 'backtext', label: 'Words for the back', type: 'longtext', max: 220, maxLines: 5, placeholder: 'This badge stays the property of the organisation. If found, please return it to reception.' },
        { key: 'paper', label: 'Print sheet', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }] },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: MD.styles(X.styles([{ id: 'clean', name: 'Clean', hint: 'White badge, a colour strip that says who the holder is.' }, { id: 'band', name: 'Colour band', hint: 'A colour band across the top with the photo over it.' },
        { id: 'dark', name: 'Dark', hint: 'A dark badge with a thin accent line.' }, { id: 'soft', name: 'Soft', hint: 'A tinted badge with a round photo.' }, { id: 'bold', name: 'Bold', hint: 'A big colour block and heavy type.' }]), MODERN.map(function (m) { return { id: m.id, name: m.name, hint: m.hint, tags: m.tags }; }), META),
      sample: { values: { kind: 'staff', org: 'Northwind Clinic', name: 'Amara Okafor', role: 'Nurse', idno: 'NW-00412', valid: '31 December 2027', photo: 'sample:portrait-01', code: true, slot: true, back: false, paper: 'none' }, styles: MODERN.reduce(function (o, m) { o[m.id] = m.sample; return o; }, {}) },
      ui: K.many('idbadge', LIST, { idno: 2 }, 0, { input: 'idno', key: 'id', start: 'ID-0001', noun: 'badge', nouns: 'badges' }),
      build: function (v, env) {
        if (BYID[env.style]) return buildModern(v, env, K, MD);
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, mm = env.print.mm, style = env.style;
        var T = Object.assign({}, S[style] || S.clean), kind = KIND[v.kind] || KIND.staff;
        var accent = v.accent || kind[1], tall = H > W;
        var u = mm(1) * (tall ? Math.min(W / mm(54), H / mm(85.6)) : Math.min(W / mm(85.6), H / mm(54)));
        var bg = style === 'soft' ? C.mix(accent, '#FFFFFF', 0.9) : T.bg, ink = T.ink, muted = C.readable(bg, [T.muted, ink]);
        var acc = C.ensure(accent, bg, 4.5), on = C.readable(acc, ['#FFFFFF', '#111111']);
        var pad = 5 * u, nk = T.nameK || 1, label = kind[0];

        function front(vals) {
          var L = [], footH = 8 * u, slotH = v.slot === false ? 4 * u : 9.5 * u;
          var headOn = style === 'band' || style === 'bold';
          /* Blocks of colour, then the footer strip that says who the holder is. */
          if (style === 'band') L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: 0, w: W, h: tall ? H * 0.36 : 13 * u, fill: acc }));
          if (style === 'bold') L.push(env.rect({ id: 'band', name: 'Colour block', x: 0, y: 0, w: tall ? W : W * 0.36, h: tall ? H * 0.44 : H, fill: acc }));
          if (style === 'dark') L.push(env.rect({ id: 'band', name: 'Accent line', x: 0, y: 0, w: W, h: 1.6 * u, fill: acc }));
          L.push(env.rect({ id: 'foot', name: 'Footer', x: 0, y: H - footH, w: W, h: footH, fill: style === 'bold' ? ink : acc }));
          var footInk = style === 'bold' ? C.readable(ink, ['#FFFFFF']) : on;
          L.push(env.text({ id: 'kind', name: 'Badge type', text: label, x: pad, y: H - footH, w: W - 2 * pad, h: footH, font: T.head, weight: T.headW, size: 3.3 * u, min: 2 * u, maxLines: 1, uppercase: true, tracking: 0.2, align: tall ? 'center' : 'left', valign: 'middle', color: footInk }));

          var orgInk = style === 'band' || (style === 'bold' && tall) ? on : acc, pw, ph, px, py, box, q = v.code !== false && v.idno ? (tall ? 15.5 : 13.5) * u : 0;
          function brand(al) {
            return v.logo ? { h: 8 * u, gap: 2.6 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } }
              : v.org ? { id: 'org', name: 'Organisation', text: v.org, font: T.head, weight: T.headW, size: 3.1 * u, min: 2 * u, maxLines: 2, lineHeight: 1.1, color: orgInk, gap: 2.8 * u, input: 'org' } : null;
          }
          function photo(x, y, w, h) {
            var p = env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: x, y: y, w: w, h: h, label: 'Photo', mask: T.soft ? 'ellipse' : 'none', radius: T.soft ? 0 : 1.6 * u,
              border: headOn || T.soft ? { width: 0.9 * u, color: '#FFFFFF' } : null });
            return K.bind(p, 'photo', 'cover');
          }
          function who(al) {
            return [
              { id: 'name', name: 'Name', text: v.name, font: T.head, weight: T.headW, size: 5.2 * u * nk, min: 2.9 * u, maxLines: 2, lineHeight: 1.08, color: ink, gap: 1 * u, field: 'name', input: 'name' },
              v.role ? { id: 'role', name: 'Role', text: v.role, font: T.body, weight: 400, size: 3 * u, min: 2.1 * u, maxLines: 2, lineHeight: 1.2, color: muted, field: 'role', fallback: true, input: 'role' } : null
            ];
          }
          /* ID number and validity beside the code, along the bottom. */
          function details(x, y, w, h, al) {
            var out = [], tw = q ? w - q - 2.5 * u : w, tx = al === 'right' || !q ? x : x, rows = [];
            if (v.idno) rows.push(['id-label', 'ID', null], ['id', v.idno, 'id']);
            if (v.valid) rows.push(['valid-label', 'Valid until', null], ['valid', v.valid, null]);
            var yy = 0, made = [];
            rows.forEach(function (r) {
              var lab = /label/.test(r[0]);
              var l = env.text({ id: r[0], name: lab ? r[1] + ' label' : r[0] === 'id' ? 'ID number' : 'Valid until', text: r[1], x: tx, y: yy, w: tw, font: lab ? T.body : r[0] === 'id' ? 'JetBrains Mono' : T.body, weight: 700,
                size: (lab ? 1.75 : 2.6) * u, min: (lab ? 1.5 : 1.8) * u, maxLines: 1, uppercase: lab, tracking: lab ? 0.14 : 0, color: lab ? muted : ink });
              if (r[2]) K.field(l, r[2], vals, { min: 1.6 * u });
              made.push(l);
              yy += l.h + (lab ? 0.15 : 1.1) * u;
            });
            env.place(made, { x: x, y: y, w: w, h: h }, 'bottom');
            out = out.concat(made);
            if (q) out = out.concat(K.qrTile(env, v.idno, x + w - q, y + h - q, q, { key: 'id', stroke: C.mix(bg, ink, 0.2) }));
            return out;
          }
          var detH = Math.max(q, (v.idno ? 5.2 : 0) * u + (v.valid ? 5.2 : 0) * u);
          if (tall) {
            box = { x: pad, y: slotH, w: W - 2 * pad, h: H - footH - slotH - 3.4 * u };
            pw = 25 * u; ph = 31 * u;
            var top = K.stack(env, { x: box.x, y: box.y, w: box.w, h: 12 * u }, [brand('center')], { align: 'center', valign: 'top' });
            L = L.concat(top.layers);
            py = top.layers.length ? top.bottom + 2.6 * u : box.y + 1 * u;
            var avail = box.y + box.h - detH - py;
            if (avail < ph + 16 * u) { ph = Math.max(18 * u, avail - 16 * u); pw = ph * 0.81; }
            L.push(photo((W - pw) / 2, py, pw, ph));
            L = L.concat(K.stack(env, { x: box.x, y: py + ph + 2.6 * u, w: box.w, h: box.y + box.h - detH - 2.4 * u - (py + ph + 2.6 * u) }, who('center'), { align: 'center', valign: 'top', values: vals }).layers);
            if (detH) L = L.concat(details(box.x, box.y + box.h - detH, box.w, detH));
          } else {
            var bold = style === 'bold', colW = bold ? W * 0.36 : 0;
            pw = 23 * u; ph = 28.5 * u;
            if (bold) { px = (colW - pw) / 2; py = (H - footH - ph) / 2 + 2 * u; }
            else { px = pad; py = slotH + (style === 'band' ? 4.5 : 3.5) * u; ph = Math.min(ph, H - footH - py - 3 * u); pw = ph * 0.81; }
            L.push(photo(px, py, pw, ph));
            var tx = bold ? colW + pad : px + pw + 4.5 * u, ty = bold ? slotH : (style === 'band' ? 13 * u + 2.6 * u : slotH + 1 * u);
            box = { x: tx, y: ty, w: W - pad - tx, h: H - footH - 3 * u - ty };
            if (style === 'band') L = L.concat(K.stack(env, { x: px, y: slotH - 2.4 * u, w: W - px - pad, h: 13 * u - slotH + 1.4 * u }, [Object.assign({}, brand('left') || {}, { gap: 0 })].filter(function (i) { return i.make || i.text; }), { align: 'left', valign: 'middle' }).layers);
            var items = (style === 'band' ? [] : [brand('left')]).concat(who('left'));
            L = L.concat(K.stack(env, { x: box.x, y: box.y, w: box.w, h: box.h - detH - 2 * u }, items, { align: 'left', valign: 'top', values: vals }).layers);
            if (detH) L = L.concat(details(box.x, box.y + box.h - detH, box.w, detH));
          }
          return L;
        }
        function back(vals) {
          var L = [], items = [
            v.logo ? { h: 9 * u, gap: 3 * u, make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: 'center' }); } }
              : v.org ? { id: 'org', name: 'Organisation', text: v.org, font: T.head, weight: T.headW, size: 3.6 * u, min: 2.2 * u, maxLines: 2, color: acc, gap: 3 * u } : null,
            { id: 'backtext', name: 'Words for the back', text: v.backtext || 'If found, please return this badge to ' + (v.org || 'the address below') + '.', font: T.body, weight: 400, size: 2.6 * u, min: 1.9 * u, maxLines: 8, lineHeight: 1.4, color: ink, gap: 4 * u, w: W - 2 * pad - 4 * u, input: 'backtext' },
            { h: 8 * u, gap: 1 * u, make: function (x, y, w, h) { var lw = Math.min(w, 44 * u); return env.line({ id: 'sign-line', name: 'Signature line', x: x + (w - lw) / 2, y: y + h, w: lw, width: Math.max(2, 0.18 * u), color: muted }); } },
            { id: 'sign-label', name: 'Signature label', text: 'Holder’s signature', font: T.body, weight: 700, size: 1.8 * u, min: 1.5 * u, maxLines: 1, uppercase: true, tracking: 0.14, color: muted }
          ];
          L.push(env.rect({ id: 'foot', name: 'Footer', x: 0, y: H - 3 * u, w: W, h: 3 * u, fill: acc }));
          return L.concat(K.stack(env, { x: pad, y: 10 * u, w: W - 2 * pad, h: H - 18 * u }, items, { align: 'center', valign: 'middle', values: vals }).layers);
        }
        function slot() {
          if (v.slot === false) return [];
          var sw = 14 * u, sh = 3 * u;
          return env.print.cutMarks({ name: 'Slot punch guide', id: 'slot-guide', color: C.readable(style === 'band' || (style === 'bold' && tall) ? acc : bg, ['#6B6875', '#FFFFFF']), outlines: [{ x: (W - sw) / 2, y: 4 * u, w: sw, h: sh, radius: sh / 2 }] });
        }

        var fv = {}, bv = {}, F = front(fv), p1 = env.page(bg), pages = [p1], B = null;
        p1.layers = F.concat(slot());
        p1.values = fv;
        if (v.back) { B = back(bv); var p2 = env.page(bg); p2.layers = B.concat(slot()); p2.values = bv; pages.push(p2); }
        if (v.paper === 'a4' || v.paper === 'letter') {
          [[F, fv, false], B ? [B, bv, true] : null].filter(Boolean).forEach(function (side) {
            var src = [env.rect({ id: 'card-bg', name: 'Badge', x: 0, y: 0, w: W, h: H, fill: bg, stroke: { width: Math.max(1.5, mm(0.1)), color: C.mix(bg, ink, 0.25) } })].concat(side[0], slot());
            var pg = K.sheet(env, { paper: v.paper, trim: { w: W, h: H }, bleed: 0, gap: mm(4), back: side[2], duplex: !!B, title: 'ID badges', draw: function (x, y, i) { return K.copy(src, x, y, i + 1).concat(K.copy(src.filter(function (l) { return l.groupId; }).map(function (l) { var c = Object.assign({}, l); delete c.groupId; return c; }), x, y, 'g' + (i + 1))); } });
            pg.values = side[1];
            pages.push(pg);
          });
        }
        return { name: 'ID badge — ' + v.name, pages: pages };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe || !M.modern) return; started = true; go(M.kit, M.luxe, M.modern); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); (M.modernWait = M.modernWait || []).push(boot); boot();
})();
