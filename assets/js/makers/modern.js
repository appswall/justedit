/* Shared drawing kit for the modern designs of the print and identity makers (business card, letterhead, loyalty card,
   voucher, certificate, ID badge, flyer, ticket). Not a maker: it registers nothing. It publishes LE.makers.modern and
   then runs whatever waits in LE.makers.modernWait, the same pattern as the print kit (docs/MAKERS.md, "Modern designs").

   The point of this file is optical placing: text sits by the top of its capitals and by its baseline, and large type is
   flush by its ink, not by its box, so a 20 mm letter and a 2 mm line share one edge. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;
  function r1(n) { return Math.round(n * 10) / 10; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function hash(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  /* Random numbers that depend on a word (the business name), so a pattern stays put while the rest is typed. */
  function rng(word) {
    var s = hash(word);
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- Glyph measures (in em), from the middle line LE.Scene draws text on ---------- */
  var ctx = null;
  function pen(font, weight, italic) {
    if (!ctx) ctx = document.createElement('canvas').getContext('2d');
    var css = LE.fonts && LE.fonts.css ? LE.fonts.css(font) : '"' + font + '"';
    ctx.font = (italic ? 'italic ' : 'normal ') + (weight || 400) + ' 200px ' + css;
    ctx.textBaseline = 'middle';
    return ctx;
  }
  /* Ink of a string at 1 em: l and r from the pen's start, up and down from the middle line. */
  function ink(text, font, weight, italic) {
    var m = pen(font, weight, italic).measureText(text);
    return { l: -m.actualBoundingBoxLeft / 200, r: m.actualBoundingBoxRight / 200, up: m.actualBoundingBoxAscent / 200, dn: m.actualBoundingBoxDescent / 200, adv: m.width / 200 };
  }

  /* ---------- One side of a piece ---------- */
  function Side(env, K, vals, W, H) { this.env = env; this.K = K; this.vals = vals || {}; this.L = []; this.C = env.color; this.W = W || env.W; this.H = H || env.H; }
  var S = Side.prototype;
  S.push = function (l) { var L = this.L; [].concat(l || []).forEach(function (x) { if (x) L.push(x); }); return l; };
  S.rect = function (x, y, w, h, fill, o) {
    /* Cut at the page: a panel never reaches the next piece of a sheet. */
    if (x < 0) { w += x; x = 0; } if (y < 0) { h += y; y = 0; }
    w = Math.max(1, Math.min(w, this.W - x)); h = Math.max(1, Math.min(h, this.H - y));
    return this.push(this.env.rect(Object.assign({ id: 'block', name: 'Colour block', x: x, y: y, w: w, h: h, fill: fill }, o)));
  };
  /* A round that runs off the page is a drawing cut at the page edge, so it never lands on the next piece of a sheet. */
  S.circle = function (cx, cy, r, fill, o) {
    o = Object.assign({ id: 'circle', name: 'Circle' }, o);
    if (cx - r >= 0 && cy - r >= 0 && cx + r <= this.W && cy + r <= this.H) return this.push(this.env.ellipse(Object.assign({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, fill: fill }, o)));
    return this.draw(o.id, o.name, cx - r, cy - r, 2 * r, 2 * r, '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r) + '" fill="' + fill + '"/>', '', o);
  };
  /* A drawing in page pixels, cropped to its own box and to the page. */
  S.draw = function (id, name, x, y, w, h, inner, defs, o) {
    var x2 = Math.min(this.W, x + w), y2 = Math.min(this.H, y + h);
    x = Math.max(0, x); y = Math.max(0, y); w = Math.max(1, x2 - x); h = Math.max(1, y2 - y);
    return this.push(this.env.svg({ blend: o && o.blend, opacity: o && o.opacity, id: id, name: name, x: x, y: y, w: w, h: h, markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + r1(x) + ' ' + r1(y) + ' ' + r1(w) + ' ' + r1(h) + '">' + (defs ? '<defs>' + defs + '</defs>' : '') + inner + '</svg>' }));
  };
  S.rule = function (x, y, w, color, t, o) { t = Math.max(1, t || 2); return this.rect(x, y - t / 2, w, t, color, Object.assign({ id: 'rule', name: 'Line' }, o)); };
  S.vrule = function (x, y, h, color, t, o) { t = Math.max(1, t || 2); return this.rect(x - t / 2, y, t, h, color, Object.assign({ id: 'rule', name: 'Line' }, o)); };

  function metrics(t) {
    var h = ink('H', t.font, t.weight, t.italic);
    return { cap: h.up + h.dn, up: h.up, dn: h.dn };
  }
  /* A number and the word it counts stay on one line: 7 pm, 9.30 am, 5 September, 40 Dock Street. */
  var MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?$/i;
  function split(lines, text) {
    for (var i = 0; i < lines.length - 1; i++) {
      var a = /(\S+)\s*$/.exec(lines[i]), b = /^\s*(\S+)/.exec(lines[i + 1]);
      if (!a || !b || text.toLowerCase().indexOf((a[1] + '\n' + b[1]).toLowerCase()) >= 0) continue;   /* a line break of the person's own */
      if ((/^[(\u2013-]?\d{1,3}([.:]\d\d)?$/.test(a[1]) && /^[^\d\s(+&\u00b7\u2013-]/.test(b[1])) || (/^\d{1,2}(st|nd|rd|th)$/.test(a[1]) && MONTH.test(b[1].replace(/,$/, ''))) || (MONTH.test(a[1]) && /^\d{1,2}(st|nd|rd|th)?,?$/.test(b[1]))) return i;
    }
    return -1;
  }
  /* Scripts whose letters carry marks over and under them (Hindi, Tamil, Arabic, Thai) or stand taller than Latin
     capitals. Their lines are measured by their ink, marks included, so nothing set above or below can touch them. */
  var MARKED = /[\u0590-\u109f\u1780-\u17ff\u2e80-\u9fff\ua8e0-\ua8ff\uac00-\ud7ff\uf900-\ufaff\ufb1d-\ufdff\ufe70-\ufefc]/;
  function marked(s) { return MARKED.test(String(s == null ? '' : s)); }
  /* The letters of a word as people see them: a consonant keeps its vowel sign and its half letters. */
  function letters(s) {
    s = String(s || '');
    var out = [];
    if (window.Intl && Intl.Segmenter) try { out = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), function (x) { return x.segment; }); } catch (e) { out = []; }
    if (!out.length) Array.from(s).forEach(function (ch) { if (out.length && /[\u0300-\u036f\u064b-\u065f\u0670\u0900-\u0903\u093a-\u094f\u0951-\u0957\u0962\u0963\u0981-\u0983\u09bc-\u09cd\u0a01-\u0a4d\u0abc-\u0acd\u0b3c-\u0b4d\u0b82\u0bbe-\u0bcd\u0c00-\u0c04\u0c3e-\u0c4d\u0cbc-\u0ccd\u0d3e-\u0d4d\u200c\u200d]/.test(ch)) out[out.length - 1] += ch; else out.push(ch); });
    /* Half letters (a virama) join the next one, whichever way the browser counts. */
    return out.reduce(function (a, g) { if (a.length && /[\u094d\u09cd\u0a4d\u0acd\u0b4d\u0c4d\u0ccd\u0d4d]\u200d?$/.test(a[a.length - 1])) a[a.length - 1] += g; else a.push(g); return a; }, []);
  }
  /* The first letter of a business, whole: "The Lantern" is L, and a Hindi word keeps the sign on its first letter. */
  function firstLetter(word, or) { return (letters(String(word || '').trim().replace(/^the\s+/i, ''))[0] || or || 'A').toUpperCase(); }

  /* The leading a block needs so that no tail (g, y) touches the letters or accents under it, in em. */
  function clear(f, o) {
    var c = pen(f.font, f.weight, f.italic), tr = (o.tr || 0) * 200, need = 0, al = o.al || 'left', rows = f.lines.map(function (ln) {
      ln = o.upper ? ln.toUpperCase() : ln;
      var out = [], x = 0;
      if (marked(ln)) { var q = c.measureText(ln), all = o.al === 'center' ? -q.width / 2 : o.al === 'right' ? -q.width : 0; return [[all - q.actualBoundingBoxLeft, all + q.actualBoundingBoxRight, q.actualBoundingBoxAscent, q.actualBoundingBoxDescent + 22]]; }
      Array.from(ln).forEach(function (ch) { var m = c.measureText(ch); if (ch.trim()) out.push([x - m.actualBoundingBoxLeft, x + m.actualBoundingBoxRight, m.actualBoundingBoxAscent, m.actualBoundingBoxDescent]); x += m.width + tr; });
      var off = al === 'center' ? -x / 2 : al === 'right' ? -x : 0;
      return out.map(function (q) { return [q[0] + off, q[1] + off, q[2], q[3]]; });
    });
    for (var i = 0; i < rows.length - 1; i++) rows[i].forEach(function (a) { rows[i + 1].forEach(function (b) { if (a[0] - 6 < b[1] && b[0] - 6 < a[1]) need = Math.max(need, a[3] + b[2]); }); });
    return need / 200 + 0.025;
  }
  function whole(f, spec) { return f.lines.join(' ').replace(/\s+/g, ' ').toUpperCase().trim() === String(spec.text == null ? '' : spec.text).replace(/\s+/g, ' ').toUpperCase().trim(); }
  /* Size, lines and the ink height (first capitals to last baseline) of a text spec, without making a layer. */
  S.size = function (o, scale) {
    scale = scale || 1;
    var spec = { id: o.id, name: o.name, text: o.text, w: o.w, font: o.font, weight: o.weight, italic: o.italic, size: o.size * scale, min: Math.min(o.size * scale, o.min || o.size * 0.6), maxLines: o.lines || 1,
      lineHeight: o.lh || 1.2, tracking: marked(o.text) ? 0 : o.tr || 0, uppercase: o.upper };   /* joined scripts come apart when letters are spaced */
    var f = this.env.fit(spec), n = f.lineCount, env = this.env, at = false;
    /* A word is never cut in two. An address with an @ that would get too small on one line breaks before the @;
       anything else steps down below its smallest size until its longest word fits. */
    if (!o.exact && !whole(f, spec)) {
      var str0 = String(o.text), a0 = str0.indexOf('@');
      if (a0 > 0 && !/\s/.test(str0)) {
        var two = Object.assign({}, spec, { text: str0.slice(0, a0) + '\n' + str0.slice(a0), maxLines: 2 }), g0 = env.fit(two);
        if (whole(g0, two)) { spec = two; f = g0; n = f.lineCount; at = true; }
      }
      for (var k0 = 0.94; k0 > 0.45 && !whole(f, spec); k0 -= 0.04) { spec.min = Math.min(spec.size, (o.min || o.size * 0.6) * k0); f = env.fit(spec); n = f.lineCount; }
    }
    /* An address that needs two lines breaks after a comma when it can. */
    if (o.comma && n > 1) {
      var best = null, str = String(o.text), at = -1;
      while ((at = str.indexOf(', ', at + 1)) >= 0) { var tx = str.slice(0, at + 1) + '\n' + str.slice(at + 2), g = env.fit(Object.assign({}, spec, { text: tx })); if (g.lineCount <= n && g.size >= f.size && (!best || g.textWidth < best.f.textWidth)) best = { f: g, text: tx }; }
      if (best) { f = best.f; n = f.lineCount; spec.text = best.text; }
    }
    if (n > 1) {
      var str2 = String(spec.text || ''), first = f, at2, tries = 0;
      /* Fits, with every word whole and every pair together? */
      var good = function (g) { return split(g.lines, str2) < 0 && g.lines.join(' ').replace(/\s+/g, ' ').toLowerCase() === str2.trim().replace(/\s+/g, ' ').toLowerCase(); };
      if (split(f.lines, str2) >= 0) {
        /* A narrower column moves the number down to its word; the text itself is not touched. */
        while (tries++ < 5 && (at2 = split(f.lines, str2)) >= 0) {
          var lw = env.fit(Object.assign({}, spec, { text: f.lines[at2], w: 1e5, size: f.size, min: f.size, maxLines: 1 })).textWidth;
          spec.w = Math.min(spec.w, lw) * 0.997; f = env.fit(spec);
        }
        if (!good(f) || f.size < first.size * 0.9) {
          /* That cost too much: keep the width and step the size down until the pair fits its line, else leave it as it was. */
          var g2 = null, k = 0.98;
          if (!o.exact) for (; k > 0.5; k -= 0.02) { g2 = env.fit(Object.assign({}, spec, { w: o.w, size: first.size * k, min: Math.min(spec.min, first.size * k) })); if (good(g2)) break; g2 = null; }
          if (g2 && (g2.size > f.size || !good(f))) { spec.w = o.w; f = g2; } else if (!good(f)) { spec.w = o.w; f = first; }
        }
      }
      n = f.lineCount;
      if (n > 1 && (spec.lineHeight < 1.12 || marked(str2))) { var lead = clear(f, o); if (lead > spec.lineHeight) { spec.lineHeight = r2(lead + 0.004); f = env.fit(spec); n = f.lineCount; } }
    }
    var m = metrics(f);
    if (marked(spec.text)) {
      var i0 = ink(f.lines[0] || ' ', f.font, f.weight, f.italic), i1 = ink(f.lines[n - 1] || ' ', f.font, f.weight, f.italic);
      m = { up: Math.max(m.up, i0.up), dn: Math.max(m.dn, i1.dn) };
      m.cap = m.up + m.dn;
    }
    return { at: at, spec: spec, f: f, m: m, n: n, size: f.size, h: ((n - 1) * f.lineHeight + m.cap) * f.size };
  };
  /* The largest size at which the words fill w x h (h: first capitals to last baseline), never breaking a word. */
  S.big = function (o) {
    var top = o.max || o.h * 2.2, low = o.min || top * 0.05, s = top, r = null, keep = Object.assign({}, o, { exact: 1 });
    while (s > low) {
      keep.size = s; keep.min = s; keep.lines = 99;
      r = this.size(keep);
      var whole = r.f.lines.join(' ').replace(/\s+/g, ' ') === String(o.upper ? String(o.text).toUpperCase() : o.text).trim().replace(/\s+/g, ' ');   /* no word was broken */
      if (r.h <= o.h && r.n <= (o.lines || 9) && whole && r.f.textWidth <= o.w && split(r.f.lines, String(o.text)) < 0) break;
      s *= 0.97;
    }
    return s;
  };
  /* How far a sized text (from size) reaches past its measured block, in px: accents over the first capitals, tails under
     the last baseline. A name set near a cut keeps both inside it. */
  S.over = function (z, upper) {
    var f = z.f, a = f.lines[0] || '', b = f.lines[f.lines.length - 1] || '';
    if (upper) { a = a.toUpperCase(); b = b.toUpperCase(); }
    return { up: Math.max(0, ink(a, f.font, f.weight, f.italic).up - z.m.up) * z.size, dn: Math.max(0, ink(b, f.font, f.weight, f.italic).dn - z.m.dn) * z.size };
  };
  /* Places a line or block of text. One of: top (the top of the capitals), base (the last baseline), mid (the middle of
     the capitals). ghost: a tone that is decoration, not reading matter. rot -90 or 90 turns it: see turn(). */
  S.t = function (o, scale) {
    if (o.text == null || String(o.text).trim() === '') return { h: 0, top: o.top, base: o.top, none: true };
    var z = this.size(o, scale), s = z.size, lh = z.f.lineHeight, m = z.m;
    var l = this.env.text(Object.assign({}, z.spec, { x: o.x, y: 0, size: s, min: s, align: o.al || 'left', color: o.color, opacity: o.opacity, blend: o.blend, stroke: o.stroke, fill: o.fill, balance: !!(o.balance && !o.field) }));
    var first = lh * s / 2 - m.up * s, last = (z.n - 1) * lh * s + lh * s / 2 + m.dn * s;
    var top = o.top != null ? o.top : o.base != null ? o.base - (last - first) : (o.mid || 0) - (last - first) / 2;
    l.y = r2(top - first);
    /* The fit wraps a hair early; the layer is made that narrow too, so at every zoom it breaks its lines where they were measured. */
    if (z.spec.w < o.w && (o.al === 'center' || o.al === 'right')) l.x = r2(l.x + (o.w - z.spec.w) * (o.al === 'center' ? 0.5 : 1));
    if (z.n > 1 && l.w >= Math.ceil(z.spec.w)) { var thin = l.w - Math.max(z.spec.w * 0.96, Math.min(z.spec.w * 0.9851, z.f.textWidth * 1.012 + 1)); l.w = r2(l.w - thin); l.x = r2(l.x + (o.al === 'center' ? thin / 2 : o.al === 'right' ? thin : 0)); }
    if (o.flush !== false && (o.al || 'left') === 'left' && o.text) {
      var c = String(o.upper ? o.text.toUpperCase() : o.text).charAt(0);
      l.x = r2(l.x - ink(c, l.font, l.weight, l.italic).l * s);
    }
    if (o.ghost) l.fill = { type: 'solid', color: o.color };
    if (o.field) this.K.field(l, o.field, this.vals, { fallback: o.fallback !== false && !z.at, min: Math.min(l.size, (o.min || l.size * 0.6) * 0.8) });
    this.push(l);
    return { l: l, size: s, n: z.n, top: top, base: top + z.h, h: z.h, w: z.f.textWidth, cap: m.cap * s };
  };
  /* Text turned a quarter: left (reads upwards) or right (reads downwards). box is where it stands on the page; o.w is
     not used. side: 'start' puts the first line's capitals on the box's near edge, 'end' the last baseline on the far one. */
  S.turn = function (o, box, side) {
    var up = o.rot !== 90, spec = Object.assign({}, o, { w: box.h, x: 0, top: 0 });
    delete spec.rot;
    var r = this.t(spec), l = r.l;
    if (!l) return r;
    var ct = -l.y, bl = ct + r.h, cx, cy;   /* capitals and baseline inside the layer */
    var a = side === 'end' ? box.x + box.w - (up ? bl : l.h - bl) : box.x - (up ? ct : l.h - bl);
    if (!up) a = side === 'end' ? box.x + box.w - (l.h - ct) : box.x - (l.h - bl);
    cx = a + l.h / 2;
    var off = -l.x;   /* how far the ink edge was pulled */
    cy = up ? box.y + box.h - l.w / 2 + off : box.y + l.w / 2 - off;
    if (o.al === 'right') cy = up ? box.y + l.w / 2 : box.y + box.h - l.w / 2;
    if (o.al === 'center') cy = box.y + box.h / 2;
    l.x = r2(cx - l.w / 2); l.y = r2(cy - l.h / 2); l.rotation = up ? -90 : 90;
    return r;
  };
  /* A column of texts, each set below the last by its gap (from baseline to the next capitals), shrunk together until it
     fits h. Items may be { space } or a text spec. */
  S.stack = function (items, o) {
    var self = this, s = 1, h = 0;
    items = items.filter(function (it) { return it && (it.space || (it.text != null && String(it.text).trim() !== '')); }).map(function (it) { return it.space ? it : Object.assign({ x: o.x, w: o.w, al: o.al }, it); });
    /* The space between two texts: the one asked for, or what the tails above (g, y) and the accents below need. */
    function between(gap, a, b, up) {
      if (!a) return gap;
      var o1 = self.over(a, up[0]), o2 = self.over(b, up[1]);
      return o1.dn || o2.up ? Math.max(gap, o1.dn + o2.up + 0.05 * Math.min(a.size, b.size)) : gap;
    }
    function height(k) {
      var y = 0, gap = 0, was = null, pu = false;
      items.forEach(function (it) { if (it.space) { gap += it.space * k; return; } var z = self.size(it, k); y += between(gap, was, z, [pu, it.upper]) + z.h; gap = (it.gap || 0) * k; was = z; pu = it.upper; });
      return y;
    }
    for (var i = 0; i < 30; i++) { h = height(s); if (!o.h || h <= o.h || s <= 0.45) break; s *= 0.95; }
    if (o.h && h > o.h * 1.02) {
      var worst = items.filter(function (it) { return it.input; }).sort(function (a, b) { return String(b.text).length - String(a.text).length; })[0];
      this.env.warn('input', 'There is more text than this size holds. Shorten this, or choose a larger size.', worst ? worst.input : '');
    }
    /* Lines marked even keep one size: the smallest any of them needed. */
    var ev = items.filter(function (it) { return it.even; }), least = ev.reduce(function (a, it) { return Math.min(a, self.size(it, s).size); }, 1e9);
    if (ev.some(function (it) { return self.size(it, s).size > least + 0.3; })) { ev.forEach(function (it) { it.size = least * 0.995 / s; }); h = height(s); }
    var y = o.top != null ? o.top : o.base != null ? o.base - h : o.mid - h / 2, top = y, gap = 0, last = null, was = null, pu = false;
    items.forEach(function (it) {
      if (it.space) { gap += it.space * s; return; }
      var z = self.size(it, s);
      last = self.t(Object.assign({}, it, { top: y + between(gap, was, z, [pu, it.upper]) }), s);
      was = z; pu = it.upper;
      y = last.base; gap = (it.gap || 0) * s;
    });
    return { top: top, base: items.length ? y : top, h: h, s: s };
  };
  /* A QR code: straight on the paper when that is light enough, else on a white tile. x, y, q include the quiet zone. */
  S.qr = function (text, x, y, q, o) {
    o = o || {};
    var C = this.C, bg = o.bg || '#FFFFFF', fg = o.fg || '#111111', bare = !o.tile && C.luminance(bg) > 0.55 && C.contrast(fg, bg) >= 7;
    if (!bare) { bg = '#FFFFFF'; if (C.contrast(fg, bg) < 7) fg = '#111111'; this.rect(x, y, q, q, '#FFFFFF', { id: 'qr-tile', name: 'Code tile', radius: o.radius || 0 }); }
    /* A code filled from a list is redrawn with four modules of quiet round it (le-variables.js), so it is drawn that way
       here too. On bare paper the quiet zone hangs outside x, y, q: the modules line up with the type. */
    var n = 57, Q = window.qrcode;
    if (bare && Q) { try { var probe = Q(0, 'M'); if (Q.stringToBytesFuncs && Q.stringToBytesFuncs['UTF-8']) Q.stringToBytes = Q.stringToBytesFuncs['UTF-8']; probe.addData(String(text || ' '), 'Byte'); probe.make(); n = probe.getModuleCount(); } catch (e) { /* too long: keep the usual size */ } }
    var out = bare ? q * 4 / n : 0;
    var code = this.env.qr(text, { id: 'qr', name: 'QR code', x: x - out, y: y - out, w: q + 2 * out, h: q + 2 * out, color: fg, background: bg, quiet: 4, level: 'M' });
    this.K.bind(code, o.key || 'qr');
    this.push(code);
    return { l: code, out: out };
  };
  S.photo = function (src, x, y, w, h, o) { return this.push(this.K.bind(this.env.photo(Object.assign({ id: 'photo', name: 'Photo', src: src, x: x, y: y, w: w, h: h, label: 'Your photo' }, o)), 'photo', 'cover')); };

  /* ---------- Shared pictures, each one idea ---------- */
  /* The family a letter is really drawn in: a Hindi letter is not in a Latin face, and measuring that face misplaces it. */
  function inFont(ch, o) { return M.fontFor && marked(ch) ? Object.assign({}, o, { font: M.fontFor(o.font, ch) }) : o; }
  /* A letter that must be seen whole (cut by an edge, a Hindi or Tamil letter reads as another one): the largest that
     fits the box, in its middle. */
  S.wholeGlyph = function (ch, box, o) {
    var g = glyphBox(ch, o.font, o.weight, 100, o.italic), k = Math.min(box.w / g.w, box.h / g.h);
    return this.glyph(ch, Object.assign({}, o, { capH: 100 * k, cx: box.x + box.w / 2, cy: box.y + box.h / 2 }));
  };
  /* One letter as a picture: its ink box is put at x, y with the given capital height. Returns the ink box. */
  S.glyph = function (ch, o) {
    o = inFont(ch, o);
    var g = ink(ch, o.font, o.weight, o.italic), s = o.capH / metrics({ font: o.font, weight: o.weight, italic: o.italic }).cap;
    var l = this.env.text({ id: o.id || 'letter', name: o.name || 'Letter', text: ch, x: 0, y: 0, w: g.adv * s * 1.6 + 10, font: o.font, weight: o.weight, italic: o.italic, size: s, min: s, maxLines: 1, lineHeight: 1.2, color: o.color, stroke: o.stroke, blend: o.blend, opacity: o.opacity });
    var iw = (g.r - g.l) * s, ih = (g.up + g.dn) * s;
    var ix = o.cx != null ? o.cx - iw / 2 : o.right != null ? o.right - iw : o.x, iy = o.cy != null ? o.cy - ih / 2 : o.base != null ? o.base - ih : o.y;
    l.x = r2(ix - g.l * s); l.y = r2(iy - (0.6 * s - g.up * s));
    l.fill = { type: 'solid', color: o.fillColor || o.color };
    this.push(l);
    return { x: ix, y: iy, w: iw, h: ih, size: s, l: l };
  };
  function glyphBox(ch, font, weight, capH, italic) {
    var q = inFont(ch, { font: font, weight: weight }); font = q.font; weight = q.weight;
    var g = ink(ch, font, weight, italic), s = capH / metrics({ font: font, weight: weight, italic: italic }).cap;
    return { w: (g.r - g.l) * s, h: (g.up + g.dn) * s };
  }
  /* A letter with fine lines running round it, like rings round a stone: strokes in turn of line and ground. */
  S.echo = function (ch, o) {
    for (var i = o.rings; i >= 1; i--) {
      var d = o.step * i * 2;
      this.glyph(ch, Object.assign({}, o, { id: 'ring', name: 'Ring line', color: o.line, fillColor: o.ground, stroke: { width: d + o.lw, color: o.line } }));
      this.glyph(ch, Object.assign({}, o, { id: 'ring', name: 'Ring space', color: o.line, fillColor: o.ground, stroke: { width: d - o.lw, color: o.ground } }));
    }
    return this.glyph(ch, Object.assign({}, o, { id: 'letter', name: 'Letter' }));
  };
  /* Soft pools of colour that run into each other. cols: ground first, then pools as [colour, x, y, r] in parts of the box. */
  S.mesh = function (x, y, w, h, ground, pools) {
    var defs = '', out = '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" fill="' + ground + '"/>', R = Math.max(w, h);
    pools.forEach(function (p, i) {
      defs += '<radialGradient id="pool' + i + '"><stop offset="0" stop-color="' + p[0] + '"/><stop offset="0.35" stop-color="' + p[0] + '" stop-opacity="0.82"/><stop offset="0.7" stop-color="' + p[0] + '" stop-opacity="0.28"/><stop offset="1" stop-color="' + p[0] + '" stop-opacity="0"/></radialGradient>';
      out += '<circle cx="' + r1(x + p[1] * w) + '" cy="' + r1(y + p[2] * h) + '" r="' + r1(p[3] * R) + '" fill="url(#pool' + i + ')"/>';
    });
    return this.draw('mesh', 'Soft colour', x, y, w, h, out, defs);
  };
  /* Height lines of an invented hill country. Returns path data for n levels. */
  function contours(x, y, w, h, word, o) {
    o = o || {};
    var rnd = rng(word), nx = o.nx || 70, ny = Math.max(12, Math.round(nx * h / w)), hills = [], i, j;
    for (i = 0; i < (o.hills || 9); i++) hills.push([rnd() * 1.2 - 0.1, rnd() * 1.2 - 0.1, 0.1 + rnd() * 0.22, (rnd() < 0.3 ? -0.7 : 1) * (0.5 + rnd() * 0.7), 0.6 + rnd() * 0.9]);
    var R = Math.max(w, h), g = [], lo = 1e9, hi = -1e9;
    for (j = 0; j <= ny; j++) { g[j] = []; for (i = 0; i <= nx; i++) {
      var px = i / nx * w / R, py = j / ny * h / R, v = 0.25 * Math.sin(px * 5 + 1) * Math.cos(py * 4);
      hills.forEach(function (q) { var dx = (px - q[0] * w / R), dy = (py - q[1] * h / R) * q[4]; v += q[3] * Math.exp(-(dx * dx + dy * dy) / (2 * q[2] * q[2])); });
      g[j][i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
    } }
    var n = o.levels || 14, out = [];
    for (var k = 1; k <= n; k++) {
      var lev = lo + (hi - lo) * k / (n + 1), segs = {}, starts = [];
      var pt = function (i1, j1, i2, j2) { var a = g[j1][i1], b = g[j2][i2], t = (lev - a) / ((b - a) || 1e-9); return r1(x + (i1 + (i2 - i1) * t) / nx * w) + ' ' + r1(y + (j1 + (j2 - j1) * t) / ny * h); };
      var add = function (a, b) { if (a === b) return; (segs[a] = segs[a] || []).push(b); (segs[b] = segs[b] || []).push(a); starts.push(a); };
      for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
        var c = (g[j][i] > lev ? 1 : 0) | (g[j][i + 1] > lev ? 2 : 0) | (g[j + 1][i + 1] > lev ? 4 : 0) | (g[j + 1][i] > lev ? 8 : 0);
        if (c === 0 || c === 15) continue;
        var T = function () { return pt(i, j, i + 1, j); }, Rr = function () { return pt(i + 1, j, i + 1, j + 1); }, B = function () { return pt(i, j + 1, i + 1, j + 1); }, Lf = function () { return pt(i, j, i, j + 1); };
        if (c === 1 || c === 14) add(Lf(), T()); else if (c === 2 || c === 13) add(T(), Rr()); else if (c === 4 || c === 11) add(Rr(), B()); else if (c === 8 || c === 7) add(B(), Lf());
        else if (c === 3 || c === 12) add(Lf(), Rr()); else if (c === 6 || c === 9) add(T(), B()); else if (c === 5) { add(Lf(), T()); add(Rr(), B()); } else { add(T(), Rr()); add(B(), Lf()); }
      }
      var d = '', take = function (a) { var b = segs[a] && segs[a].pop(); if (b) { var q = segs[b], at = q.indexOf(a); if (at >= 0) q.splice(at, 1); } return b; };
      starts.sort(function (a, b) { return (segs[a].length === 1 ? 0 : 1) - (segs[b].length === 1 ? 0 : 1); });
      starts.forEach(function (a) { var b = take(a), line = 'M' + a; if (!b) return; while (b) { line += 'L' + b; b = take(b); } d += line; });
      out.push(d);
    }
    return out;
  }
  S.contours = function (x, y, w, h, word, color, lw, o) {
    o = o || {};
    var d = contours(x, y, w, h, word, o);
    return this.draw('contours', 'Height lines', x, y, w, h, d.map(function (p, i) { return '<path d="' + p + '" fill="none" stroke="' + color + '" stroke-width="' + r1(i % 4 === 3 ? lw * 2 : lw) + '" stroke-linejoin="round"/>'; }).join(''));
  };
  /* Square tiles of quarter rounds, halves, leaves and dots in a few flat colours, dealt by the business name. */
  S.tiles = function (x, y, cols, rows, s, word, cs, o) {
    o = o || {};
    var rnd = rng(word), out = '', last = -1, lastG = -1;
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
      var X = x + i * s, Y = y + j * s, g, f, k;
      do g = Math.floor(rnd() * cs.length); while (g === lastG);
      do f = Math.floor(rnd() * cs.length); while (f === g);
      do k = Math.floor(rnd() * 6); while (k === last);
      lastG = g; last = k;
      var q = Math.floor(rnd() * 4), h = s / 2, rot = ' transform="rotate(' + q * 90 + ' ' + r1(X + h) + ' ' + r1(Y + h) + ')"';
      out += '<rect x="' + r1(X) + '" y="' + r1(Y) + '" width="' + r1(s + 0.6) + '" height="' + r1(s + 0.6) + '" fill="' + cs[g] + '"/>';
      var P = function (d) { return '<path d="' + d + '" fill="' + cs[f] + '"' + rot + '/>'; };
      if (k === 0) out += P('M' + r1(X) + ' ' + r1(Y) + 'h' + r1(s) + 'a' + r1(s) + ' ' + r1(s) + ' 0 0 1 ' + r1(-s) + ' ' + r1(s) + 'z');
      else if (k === 1) out += P('M' + r1(X) + ' ' + r1(Y + h) + 'a' + r1(h) + ' ' + r1(h) + ' 0 0 1 ' + r1(s) + ' 0z');
      else if (k === 2) out += '<circle cx="' + r1(X + h) + '" cy="' + r1(Y + h) + '" r="' + r1(s * 0.3) + '" fill="' + cs[f] + '"/>';
      else if (k === 3) out += P('M' + r1(X) + ' ' + r1(Y) + 'a' + r1(s) + ' ' + r1(s) + ' 0 0 1 ' + r1(s) + ' ' + r1(s) + 'a' + r1(s) + ' ' + r1(s) + ' 0 0 1 ' + r1(-s) + ' ' + r1(-s) + 'z');
      else if (k === 4) out += P('M' + r1(X) + ' ' + r1(Y) + 'h' + r1(s) + 'L' + r1(X) + ' ' + r1(Y + s) + 'z');
      else out += P('M' + r1(X) + ' ' + r1(Y) + 'a' + r1(h) + ' ' + r1(h) + ' 0 0 0 ' + r1(s) + ' 0zM' + r1(X) + ' ' + r1(Y + h) + 'a' + r1(h) + ' ' + r1(h) + ' 0 0 0 ' + r1(s) + ' 0z');
    }
    return this.draw(o.id || 'tiles', 'Tiles', x, y, cols * s, rows * s, out);
  };

  /* ---------- Print sheets for pieces whose artwork runs off the edge ----------
     Like K.sheets, but big type that leaves one piece never lands on the next: pieces are laid so that each covers what
     its neighbour spilled (spill: which way this side's artwork leaves, 'right' or 'left'; downwards is always covered),
     and white strips cover the paper round the block. */
  function sheets(env, K, o) {
    if (o.paper !== 'a4' && o.paper !== 'letter') return [];
    return o.sides.map(function (sd, n) {
      var src = [env.rect({ id: 'card-bg', name: o.piece || 'Card', x: 0, y: 0, w: o.W, h: o.H, fill: sd.bg })].concat(sd.layers), cells = [], b = o.bleed || 0;
      var pg = K.sheet(env, { paper: o.paper, trim: o.trim, bleed: b, gap: o.gap, back: n === 1, duplex: o.sides.length > 1, title: o.title, draw: function (x, y, i) { cells.push({ x: x, y: y, L: K.copy(src, x, y, i + 1) }); return []; } });
      var left = sd.spill === 'left', all = [], x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
      cells.sort(function (p, q) { return Math.abs(p.y - q.y) > 1 ? p.y - q.y : left ? q.x - p.x : p.x - q.x; });
      cells.forEach(function (c) { all = all.concat(c.L); x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + o.W); y1 = Math.max(y1, c.y + o.H); });
      var pw = pg.width, ph = pg.height;
      [[0, 0, pw + 2, y0], [0, y1, pw + 2, ph - y1 + 2], [0, 0, x0, ph + 2], [x1, 0, pw - x1 + 2, ph + 2]].forEach(function (q) { if (q[2] > 0 && q[3] > 0) all.push(env.rect({ id: 'margin', name: 'Paper margin', x: q[0], y: q[1], w: q[2], h: q[3], fill: '#FFFFFF' })); });
      /* Pieces set apart leave a strip between them that belongs to nobody: paper again. */
      if (o.gap != null && o.gap > 2 * b) {
        var uniq = function (k) { return cells.map(function (c) { return Math.round(c[k]); }).filter(function (q, i, a) { return a.indexOf(q) === i; }).sort(function (p, q) { return p - q; }); };
        uniq('x').slice(1).forEach(function (q) { all.push(env.rect({ id: 'gutter', name: 'Paper between', x: q - o.gap + 2 * b, y: y0, w: o.gap - 2 * b, h: y1 - y0, fill: '#FFFFFF' })); });
        uniq('y').slice(1).forEach(function (q) { all.push(env.rect({ id: 'gutter', name: 'Paper between', x: x0, y: q - o.gap + 2 * b, w: x1 - x0, h: o.gap - 2 * b, fill: '#FFFFFF' })); });
      }
      if (o.outline) cells.forEach(function (c, i) { all.push(env.rect({ id: 'outline-' + (i + 1), name: 'Cut line', x: c.x + b, y: c.y + b, w: o.W - 2 * b, h: o.H - 2 * b, fill: { type: 'none' }, stroke: { width: 2, color: o.outline } })); });
      pg.layers = all.concat(pg.layers);
      if (sd.vals) pg.values = sd.vals;
      return pg;
    });
  }

  /* The style list with the modern designs in front of the fold: the maker's own first style stays the default. */
  /* Filter words for the looks every print maker shares (luxe.js), and for the ones that repeat another look's layout in
     other colours, the look they repeat (near): the picker can put those last. */
  var LOOKS = { 'noir-gilt': 'dark elegant', 'private-bank': 'dark elegant >noir-gilt', 'engraved-ivory': 'elegant classic', 'emerald-salon': 'dark elegant >noir-gilt', 'bordeaux-reserve': 'dark elegant >noir-gilt',
    champagne: 'elegant >engraved-ivory', 'marble-atelier': 'elegant', 'midnight-sapphire': 'dark elegant >noir-gilt', 'atelier-blanc': 'minimal elegant', 'heritage-crest': 'elegant classic >engraved-ivory',
    corporate: 'classic minimal', scandi: 'minimal >corporate', deco: 'dark elegant', swiss: 'minimal bold', editorial: 'elegant classic', eco: 'classic >corporate', retro: 'colourful classic', tech: 'dark colourful',
    pastel: 'colourful playful', mono: 'minimal bold', botanical: 'elegant classic', zen: 'minimal >corporate', geometric: 'colourful playful', navy: 'classic >corporate', letterpress: 'classic >mono', coastal: 'classic >corporate',
    terracotta: 'colourful classic', varsity: 'classic bold >editorial', kraft: 'classic', neon: 'dark colourful >tech' };
  function look(id) { var w = (LOOKS[id] || '').split(' '), o = { tags: w.filter(function (x) { return x && x.charAt(0) !== '>'; }) }; w.forEach(function (x) { if (x.charAt(0) === '>') o.near = x.slice(1); }); return o; }
  function styles(list, modern, meta) {
    meta = meta || {};
    var out = list.slice(0, 1).concat(modern.map(function (s) { return Object.assign({ group: 'modern' }, s); }), list.slice(1));
    return out.map(function (s) { return Object.assign({}, LOOKS[s.id] ? look(s.id) : {}, s, meta[s.id] || {}); });
  }

  /* ---------- The family ----------
     One invented business per design: its palette (bg paper, ink type, a accent, c to e more flat colours), its typeface
     and its details. The makers share it, so a card, a letterhead and a voucher in one design belong together. */
  var FAMILY = {
    billboard: { pal: { bg: '#F3F0E9', ink: '#141310', a: '#D7380B' }, f: 'Inter Tight',
      sample: { name: 'Mara Lindqvist', role: 'Creative director', company: 'Studio Halden', phone: '+46 8 5550 142', email: 'mara@halden.example', site: 'halden.example', address: 'Bondegatan 21, Stockholm', tagline: 'Campaigns worth stopping for' } },
    initial: { pal: { bg: '#F6EFE6', ink: '#2A1512', a: '#B3261E' }, f: 'Fraunces',
      sample: { name: 'Ruben Achterberg', role: 'Wine buyer', company: 'Rosso Cantina', phone: '+31 20 555 0186', email: 'ruben@rosso.example', site: 'rosso.example', address: 'Haarlemmerdijk 88, Amsterdam', tagline: 'Small growers, honest bottles' } },
    spine: { pal: { bg: '#10382C', ink: '#F4F1E4', a: '#C9F26B' }, f: 'League Gothic',
      sample: { name: 'Tomas Verne', role: 'Landscape architect', company: 'Field & Verge', phone: '+44 161 496 0133', email: 'tomas@fieldverge.example', site: 'fieldverge.example', address: '9 Mill Yard, Manchester M4 6BF', tagline: 'Gardens for hard places' } },
    exhibit: { pal: { bg: '#FFFFFF', ink: '#121212', a: '#121212' }, f: 'Instrument Sans',
      sample: { name: 'Ines Corrado', role: 'Architect', company: 'Corrado Works', phone: '+39 02 5550 177', email: 'ines@corrado.example', site: 'corrado.example', address: 'Via Savona 14, Milano', tagline: 'Buildings that stay up late', photo: 'sample:arch-04' } },
    blocks: { pal: { bg: '#F7C8D4', ink: '#1A1533', a: '#2338D6', c: '#F2542D' }, f: 'Bricolage Grotesque',
      sample: { name: 'Yuki Tanabe', role: 'Illustrator', company: 'Paper Moon', phone: '+81 3 5550 0164', email: 'yuki@papermoon.example', site: 'papermoon.example', address: 'Shimokitazawa 2-9, Tokyo', tagline: 'Pictures for small readers' } },
    ledger: { pal: { bg: '#E9ECE6', ink: '#17211B', a: '#17211B' }, f: 'Geist',
      sample: { name: 'Leah Brandt', role: 'Structural engineer', company: 'Brandt Partner', phone: '+49 30 5550 118', email: 'leah@brandt.example', site: 'brandt.example', address: 'Torstrasse 44, 10119 Berlin', tagline: 'Calculated, then built' } },
    footnote: { pal: { bg: '#FFFFFF', ink: '#111111', a: '#E1251B' }, f: 'Hanken Grotesk',
      sample: { name: 'Callum Reyes', role: 'Copywriter', company: 'Small Print', phone: '+44 20 7946 0148', email: 'callum@smallprint.example', site: 'smallprint.example', address: '3 Lamb Street, London E1 6EA', tagline: 'Read to the end' } },
    horizon: { pal: { bg: '#F6D9C2', ink: '#3B1220', a: '#E4502A' }, f: 'Instrument Serif',
      sample: { name: 'Amara Diallo', role: 'Yoga teacher', company: 'Sol House', phone: '+351 21 555 0129', email: 'amara@solhouse.example', site: 'solhouse.example', address: 'Rua da Rosa 60, Lisboa', tagline: 'Morning practice, every day' } },
    repeat: { pal: { bg: '#4A0D2B', ink: '#FFE3EC', a: '#FF8FB4' }, f: 'Archivo',
      sample: { name: 'Dita Moravec', role: 'DJ and promoter', company: 'Late Shift', phone: '+420 2 5550 171', email: 'dita@lateshift.example', site: 'lateshift.example', address: 'Krymska 12, Praha', tagline: 'Doors at eleven' } },
    echo: { pal: { bg: '#12203F', ink: '#F1EEE4', a: '#E9B872' }, f: 'Outfit',
      sample: { name: 'Noor Rahimi', role: 'Sound engineer', company: 'Quiet Room', phone: '+44 117 496 0112', email: 'noor@quietroom.example', site: 'quietroom.example', address: '27 Dock Lane, Bristol BS1 4RW', tagline: 'Recording and mixing' } },
    haze: { pal: { bg: '#FBE7D3', ink: '#1D1B26', a: '#FF7A45', c: '#7CC6C3', d: '#F9C74F' }, f: 'Figtree',
      sample: { name: 'Elio Santoro', role: 'Perfumer', company: 'Osmia', phone: '+33 1 5550 0190', email: 'elio@osmia.example', site: 'osmia.example', address: '18 rue Oberkampf, Paris', tagline: 'Scent, made slowly' } },
    wordmark: { pal: { bg: '#D9F24B', ink: '#12140A', a: '#D9F24B' }, f: 'Lexend',
      sample: { name: 'Jonah Pike', role: 'Bike mechanic', company: 'Spoke', phone: '+1 503 555 0137', email: 'jonah@spoke.example', site: 'spoke.example', address: '410 Alder St, Portland OR', tagline: 'Repairs while you wait' } },
    admit: { pal: { bg: '#BCE3DA', ink: '#14231F', a: '#F2603C', c: '#BCE3DA' }, f: 'Barlow Condensed',
      sample: { name: 'Greta Falk', role: 'House manager', company: 'The Lantern Cinema', phone: '+45 3555 0121', email: 'greta@lantern.example', site: 'lantern.example', address: 'Nansensgade 5, København', tagline: 'Old films, good seats' } },
    codefirst: { pal: { bg: '#0F1115', ink: '#F5F6F7', a: '#7CF5C4' }, f: 'Space Grotesk',
      sample: { name: 'Kofi Mensah', role: 'App developer', company: 'Tiny Loops', phone: '+233 30 555 0155', email: 'kofi@tinyloops.example', site: 'tinyloops.example', address: 'Osu, Accra', tagline: 'Small apps that behave' } },
    slant: { pal: { bg: '#FFFFFF', ink: '#0B1B3A', a: '#FF5A1F' }, f: 'Archivo',
      sample: { name: 'Bruno Keller', role: 'Track coach', company: 'Sprint Lab', phone: '+41 44 555 0166', email: 'bruno@sprintlab.example', site: 'sprintlab.example', address: 'Letzigrund 4, Zürich', tagline: 'Faster by Friday' } },
    accordion: { pal: { bg: '#EAF2FF', ink: '#0B1E46', a: '#2F5BEA' }, f: 'Urbanist',
      sample: { name: 'Mei Castellan', role: 'Paper engineer', company: 'Fold & Co', phone: '+65 5550 0193', email: 'mei@foldco.example', site: 'foldco.example', address: '71 Keong Saik Rd, Singapore', tagline: 'Boxes, books and pop-ups' } },
    contour: { pal: { bg: '#EFE9DA', ink: '#23301F', a: '#56703F' }, f: 'Newsreader',
      sample: { name: 'Isla Drummond', role: 'Mountain guide', company: 'North Ridge', phone: '+44 1397 555 012', email: 'isla@northridge.example', site: 'northridge.example', address: 'Fort William, Highland', tagline: 'Walks above the treeline' } },
    tiles: { pal: { bg: '#FFF6E6', ink: '#1F2A44', a: '#E5533D', c: '#F4B63F', d: '#2F7F79', e: '#F3D9C6' }, f: 'Jost',
      sample: { name: 'Paloma Ruiz', role: 'Toy maker', company: 'Casa Bloque', phone: '+34 91 555 0144', email: 'paloma@bloque.example', site: 'bloque.example', address: 'Calle del Pez 30, Madrid', tagline: 'Wooden toys, made here' } },
    rollcall: { pal: { bg: '#DCE4F7', ink: '#101935', a: '#2140C8' }, f: 'Manrope',
      sample: { name: 'Hanna Vogt', role: 'Product designer', company: 'Vogt', phone: '+49 40 5550 173', email: 'hi@vogt.example', site: 'vogt.example', address: 'Hamburg', tagline: 'Useful things' } },
    corners: { pal: { bg: '#EDEBE6', ink: '#1B1B1A', a: '#1B1B1A' }, f: 'Instrument Serif',
      sample: { name: 'Anselm Roy', role: 'Ceramicist', company: 'Roy Pottery', phone: '+44 1736 555 019', email: 'anselm@roy.example', site: 'roy.example', address: 'St Ives, Cornwall', tagline: 'Fired twice' } },
    overprint: { pal: { bg: '#FBF7EE', ink: '#1E1B4B', a: '#FF5C4D', c: '#2E6BFF' }, f: 'Archivo Black',
      sample: { name: 'Otis Blythe', role: 'Printmaker', company: 'Double Press', phone: '+44 113 496 0155', email: 'otis@doublepress.example', site: 'doublepress.example', address: 'Sheaf Street, Leeds LS10 1HE', tagline: 'Two colours at a time' } }
  };
  /* The sample words of one design for one maker: only the keys it asks for, then its own. */
  function words(id, keys, own) { var o = {}, s = (FAMILY[id] || {}).sample || {}; keys.forEach(function (k) { if (s[k] != null) o[k] = s[k]; }); return Object.assign(o, own); }
  function family(list) { list.forEach(function (d) { var f = FAMILY[d.id]; if (f) { d.pal = d.pal || f.pal; d.f = d.f || f.f; } }); return list; }

  M.modern = { Side: Side, marked: marked, letters: letters, firstLetter: firstLetter, ink: ink, metrics: metrics, glyphBox: glyphBox, contours: contours, rng: rng, sheets: sheets, styles: styles, FAMILY: FAMILY, family: family, words: words };
  (M.modernWait || []).splice(0).forEach(function (fn) { fn(M.modern); });
})();
