/* JustEdit PDF text that saves as it was typed. le-pdf.js loads this with the writer (LE.pdf.ready()); nothing runs before it is asked.
   pdf-lib writes the letters a font has, one after the other. It cannot join or stack letters (Hindi, Tamil, Bengali, Arabic...),
   it has no colour emoji, and a letter the font lacks becomes an empty box or stops the save. The plan for a text:

     'plain'    the font has every letter: written as always, not touched here.
     'letters'  a few letters are missing (the rupee sign, Polish, Greek...): those come from a library font, the rest stay.
     'picture'  letters that join or stack, emoji, or letters no font of ours has: the browser draws the line at 300 dpi or
                more, and the real words lie invisibly under it, so the page can still be searched and copied.

     LE.pdfText.fits(font, text)        can this pdf-lib font write it as it is?
     LE.pdfText.shaped(text)            does it need the browser (picture)?
     LE.pdfText.plan(doc, font, face, text, report)   the font to use: `font` itself, or a stand-in that measures like a font
                                        and is drawn with .draw(); face: { family, weight, italic, style: sans|serif|mono }.
     LE.pdfText.stand(doc, font, face, texts, report), .pick(font, text)   the same for many lines drawn without waiting.
     LE.pdfText.draw(page, standIn, text, { x, y, size, color, angle, opacity, blend, spacing })   x, y: start of the baseline.
     LE.pdfText.write(doc, page, text, o)   plan and draw in one step (o: x, y, size, color, angle, opacity, family, weight, italic).
     LE.pdfText.pictureOps(page, standIn, text, o)   the same as a list of operators, for a 'picture' stand-in.
     LE.pdfText.dress(doc, form, report)    how each answer of a form looks, for every script; the value is never changed.
     LE.pdfText.sides / cut             the same for a layout that splits its lines by font (le-docs-render.js, le-resume-render.js).
     LE.pdfText.glyphless(doc)          the font of the invisible words. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  if (LE.pdfText) return;

  var DPI = 300;
  function PL() { return global.PDFLib; }
  function N(s) { return PL().PDFName.of(s); }

  /* ---------- what a text needs ---------- */

  /* Letters that change with their neighbours or carry marks, and right-to-left scripts. */
  var SHAPED = /[\u0300-\u036f\u0590-\u08ff\u0900-\u109f\u1100-\u11ff\u135d-\u135f\u1700-\u18af\u1900-\u1cff\u1dc0-\u1dff\u20d0-\u20ff\ua800-\uabff\ufb1d-\ufdff\ufe00-\ufe0f\ufe20-\ufe2f\ufe70-\ufefe]|[\ud804-\ud806\ud838\ud83a-\ud83f]/;
  var UNSEEN = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;
  var RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe]|\ud83a/;

  function tidy(text) {
    text = String(text == null ? '' : text);
    if (/[^\u0000-\u024f]/.test(text)) { try { text = text.normalize('NFC'); } catch (e) {} }
    return text;
  }
  function shaped(text) { return SHAPED.test(tidy(text)); }
  /* Joiners matter to the browser; to a plain font they are letters it does not have. */
  function plain(text) { return tidy(text).replace(UNSEEN, '').replace(/\t/g, '    '); }

  function kitOf(font) { var f = font && font.embedder && font.embedder.font; return f && f.hasGlyphForCodePoint ? f : null; }
  function hasLetter(font, ch) {
    if (ch === '\n' || ch === '\r') return true;
    var kit = kitOf(font);
    if (kit) return kit.hasGlyphForCodePoint(ch.codePointAt(0));
    if (ch < ' ') return false;
    try { font.encodeText(ch); return true; } catch (e) { return false; }
  }
  function fits(font, text) {
    text = String(text == null ? '' : text);
    if (/^[\x20-\x7e\n]*$/.test(text) && !kitOf(font)) return true;
    if (shaped(text)) return false;
    var known = {};
    for (var ch of text) {
      if (known[ch]) continue;
      if (!hasLetter(font, ch)) return false;
      known[ch] = 1;
    }
    return true;
  }
  function winAnsiOk(text) {
    return /^[\x20-\x7e\xa0-\xff\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178]*$/.test(String(text == null ? '' : text));
  }

  /* ---------- letters from another library font ---------- */

  function styleOf(face) {
    if (face.style) return face.style;
    var f = String(face.family || '').toLowerCase();
    if (/courier|mono|code|consolas/.test(f)) return 'mono';
    if (/times|serif|georgia|garamond|merriweather|lora|tinos/.test(f) && !/sans/.test(f)) return 'serif';
    return 'sans';
  }
  /* The library's own faces first: they are kept for offline use. */
  function spares(face, text) {
    var serif = styleOf(face) === 'serif', list = serif ? ['Lora', 'Plus Jakarta Sans'] : ['Plus Jakarta Sans'];
    try {
      var miss = LE.fonts.missing('Plus Jakarta Sans', text);
      Object.keys(miss).forEach(function (s) { var f = LE.fonts.fallbackFor(s, serif ? 'serif' : 'sans'); if (f) list.push(f); });
    } catch (e) {}
    list.push(serif ? 'Noto Serif' : 'Noto Sans');
    return list.filter(function (f, i) { return list.indexOf(f) === i; });
  }
  async function spareFont(doc, family, face, text) {
    var got = doc.__leSpares || (doc.__leSpares = new Map());
    var buf = await LE.fonts.bytes(family, face.weight || 400, !!face.italic, text);
    if (got.has(buf)) return got.get(buf);
    if (!doc.__leFontkit) { doc.registerFontkit(global.fontkit); doc.__leFontkit = true; }
    var font = await doc.embedFont(await LE.pdf.fontFileForPdf(buf), { subset: true });
    got.set(buf, font);
    return font;
  }
  /* A library font that has all of `text`, or null. */
  async function whole(doc, face, text) {
    if (!LE.fonts || !LE.fonts.bytes) return null;
    try { await LE.fonts.ready(); } catch (e) { return null; }
    var list = spares(face, text);
    for (var i = 0; i < list.length; i++) {
      try {
        var f = await spareFont(doc, list[i], face, text);
        if (fits(f, text)) return f;
      } catch (e) { /* not on this device: the next one */ }
    }
    return null;
  }

  /* Stand-in 1: the letters `main` lacks come from `spare`. */
  function mixed(main, spare) {
    function runs(text) {
      var out = [], cur = null;
      for (var ch of plain(text)) {
        var f = hasLetter(main, ch) ? main : spare;
        if (cur && cur.font === f) cur.text += ch; else out.push(cur = { font: f, text: ch });
      }
      return out;
    }
    return {
      le: 'letters',
      name: main.name,
      runs: runs,
      widthOfTextAtSize: function (text, size) { return runs(text).reduce(function (w, r) { return w + r.font.widthOfTextAtSize(r.text, size); }, 0); },
      heightAtSize: function (size, o) { return main.heightAtSize(size, o); },
      encodeText: function () { throw new Error('encode through draw()'); }
    };
  }

  /* ---------- letters drawn by the browser ---------- */

  var pad = null;
  function padCtx() {
    if (!pad) { var c = document.createElement('canvas'); c.width = c.height = 36; pad = c.getContext('2d', { willReadFrequently: true }); }
    return pad;
  }
  /* Is this letter only a "no such letter" box on this device? It is, when it looks like a code no font has. */
  var boxes = {};
  function look(ch, font) {
    var g = padCtx();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 36, 36);
    g.font = font; g.textBaseline = 'alphabetic'; g.fillStyle = '#000';
    g.fillText(ch, 4, 26);
    var d = g.getImageData(0, 0, 36, 36).data, s = '';
    for (var i = 3; i < d.length; i += 4) s += d[i] > 100 ? 1 : 0;
    return s;
  }
  function boxed(text, css) {
    var font = '24px ' + css, seen = {}, n = 0, out = '';
    if (!boxes[font]) boxes[font] = [look('\udbff\udffd', font), look('\u0378', font)];
    for (var ch of tidy(text)) {
      if (ch <= '\u024f' || seen[ch] || /\s/.test(ch) || /[\u0300-\u036f\u200b-\u200f\u2060-\u206f\ufe00-\ufe0f\ufeff]/.test(ch) || /\p{M}/u.test(ch)) continue;
      seen[ch] = 1;
      if (++n > 80) break;
      if (boxes[font].indexOf(look(ch, font)) >= 0) out += ch;
    }
    return out;
  }
  /* The fonts the screen uses for this text; one more from the library when the device has none for the script. */
  async function cssFor(face, text) {
    var fam = String(face.family || 'Helvetica'), css, F = LE.fonts;
    if (/^(helvetica|arial|sans-serif)/i.test(fam)) css = 'Helvetica, Arial, sans-serif';
    else if (/^times|^serif$/i.test(fam)) css = '"Times New Roman", Times, serif';
    else if (/^courier|^monospace$/i.test(fam)) css = '"Courier New", Courier, monospace';
    else {
      /* loaded as the page on screen loads it, so the letters are the ones the person saw */
      try { if (F && F.load) await F.load(fam, face.weight || 400, !!face.italic); } catch (e) {}
      css = F && F.css ? F.css(fam) : '"' + fam.replace(/"/g, '') + '", sans-serif';
    }
    var lost = boxed(text, css);
    if (lost && F && F.missing) {
      try {
        await F.ready();
        var miss = F.missing('Plus Jakarta Sans', lost), scripts = Object.keys(miss);
        for (var i = 0; i < scripts.length; i++) {
          var extra = F.fallbackFor(scripts[i], styleOf(face) === 'serif' ? 'serif' : 'sans');
          if (!extra) continue;
          try { await F.load(extra, { weights: [face.weight || 400], text: text }); css = css + ', "' + extra + '"'; } catch (e) {}
        }
      } catch (e) {}
      lost = boxed(text, css);
    }
    return { css: css, lost: lost };
  }

  /* Stand-in 2: measured and drawn by the browser. */
  function browserFont(face, css, main) {
    var head = (face.italic ? 'italic ' : '') + (face.weight || 400) + ' ';
    function at(g, px) { g.font = head + px + 'px ' + css; }
    return {
      le: 'picture',
      name: String(face.family || ''),
      css: css,
      set: at,
      widthOfTextAtSize: function (text, size) { var g = padCtx(); at(g, size); return g.measureText(tidy(text)).width; }   /* at the size on screen, so lines break at the same words */,
      /* from the middle of a line down to its baseline, as the canvas of the page puts it */
      middle: function (size) {
        var g = padCtx(); at(g, 100);
        g.textBaseline = 'middle'; var a = g.measureText('H').actualBoundingBoxAscent;
        g.textBaseline = 'alphabetic'; var b = g.measureText('H').actualBoundingBoxAscent;
        return (b - a) * size / 100;
      },
      heightAtSize: function (size, o) {
        if (main) { try { return main.heightAtSize(size, o); } catch (e) {} }
        var g = padCtx(); at(g, 100);
        var m = g.measureText('Hg'), up = m.fontBoundingBoxAscent || 90, down = m.fontBoundingBoxDescent || 25;
        return (o && o.descender === false ? up : up + down) * size / 100;
      },
      encodeText: function () { throw new Error('encode through draw()'); }
    };
  }
  /* Pieces a line may be cut at: never inside a letter with its marks, or inside an emoji. */
  function clusters(text) {
    try { return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), function (s) { return s.segment; }); }
    catch (e) { return text.match(/[^\u200d]?(?:.[\u0300-\u036f\u0900-\u0903\u093a-\u094f\u0981-\u0983\u09bc-\u09cd\u0b82\u0bbe-\u0bcd\ufe0f\u200d]*)/gu) || Array.from(text); }
  }

  async function plan(doc, font, face, text, report) {
    if (fits(font, text)) return font;
    var t = plain(text);
    if (!shaped(text)) {
      if (fits(font, t)) return mixed(font, font);   /* only a tab or an unseen mark was in the way */
      var need = Array.from(new Set(Array.from(t).filter(function (ch) { return !hasLetter(font, ch); }))).join('');
      var spare = await whole(doc, face, need);
      if (spare) return mixed(font, spare);
    }
    return picture(face, text, report, font);
  }
  /* For a drawing with many lines that is laid out without waiting: stand() once with every text it will write, then pick()
     gives the font of each line: the one asked for, or the stand-in when that line has a letter it lacks. */
  async function stand(doc, font, face, texts, report) {
    var hard = (font.leHard || []).concat(texts.filter(function (s) { return s && !fits(font, s); }));
    if (hard.length === (font.leHard || []).length) return font;
    font.leHard = hard;
    font.leSpare = await plan(doc, font, face, hard.join(' '), report);
    return font;
  }
  function pick(font, text) { return font.leSpare && !fits(font, text) ? font.leSpare : font; }
  async function picture(face, text, report, main) {
    var c = await cssFor(face, text);
    if (c.lost && report) {
      var pages = report.lostWords || (report.lostWords = []), n = report.page || 1;
      if (pages.indexOf(n) < 0) pages.push(n);
    }
    return browserFont(face, c.css, main);
  }

  /* ---------- for pages laid out in runs (business documents, resumes) ----------
     Those layouts split a line by font. Letters none of their fonts has, and letters that join, get a run of their own in a
     "side" face, which the browser measures and draws, the same on the page shown and in the PDF. Its fonts are the
     device's own (sans or serif, like the design), or one from the library when the device has none for the script. */
  function unfit(text, covers) {
    var seen = {}, out = '';
    Array.from(tidy(text)).forEach(function (ch) { if (seen[ch] || /[\s\u0000-\u001f]/.test(ch)) return; seen[ch] = 1; if (SHAPED.test(ch) || !covers(ch.codePointAt(0))) out += ch; });
    return out;
  }
  /* chains: { role: [faces] }; spec(role) → [family, weight, italic]; gives each chain that needs one its .side, and says
     whether some letters are in no font at all */
  async function sides(chains, spec, covers, text) {
    var made = {}, lost = false;
    for (var role in chains) {
      var chain = chains[role], need = unfit(text, function (cp) { return chain.some(function (f) { return covers(f, cp); }); });
      if (!need) continue;
      var x = spec(role), css = LE.fonts && LE.fonts.css ? LE.fonts.css(x[0]) : '', serif = /(^|,)\s*serif/.test(css), key = [serif, x[1], !!x[2], need].join('|');
      if (!made[key]) {
        var report = {}, face = { family: serif ? 'Times' : 'Helvetica', weight: x[1], italic: !!x[2], style: serif ? 'serif' : 'sans' }, stand = await picture(face, need, report);
        made[key] = { side: true, family: x[0], css: stand.css, weight: x[1], italic: !!x[2], stand: stand, widths: new Map(), key: 'side|' + key, lost: !!report.lostWords };
      }
      chain.side = made[key]; chain.cuts = new Map();
      lost = lost || made[key].lost;
    }
    return lost;
  }
  /* a line → [{ s, side }]: the stretches the chain's fonts write, and those for its side face. Null: all of it as always. */
  function cut(chain, s, covers) {
    if (!chain.side) return null;
    if (chain.cuts.has(s)) return chain.cuts.get(s);
    var t = tidy(s), out = null, ok = function (ch) { return /[\s\u0000-\u001f]/.test(ch) || chain.some(function (f) { return covers(f, ch.codePointAt(0)); }); };
    if (RTL.test(t)) out = [{ s: t, side: true }];
    else {
      var cs = clusters(t), side = cs.map(function (c) { return SHAPED.test(c) || Array.from(c.replace(UNSEEN, '')).some(function (ch) { return !ok(ch); }); });
      if (side.indexOf(true) >= 0 || t.replace(UNSEEN, '') !== t) {
        /* spaces and marks between two such words go with them, so a line is not cut into more pictures than it needs */
        for (var i = 0, last = -1; i < cs.length; i++) {
          if (side[i]) { if (last >= 0) for (var j = last + 1; j < i; j++) side[j] = true; last = i; }
          else if (/[\p{L}\p{N}]/u.test(cs[i])) last = -1;
        }
        out = [];
        cs.forEach(function (c, i) {
          if (!side[i]) c = c.replace(UNSEEN, '');
          var p = out[out.length - 1];
          if (p && p.side === side[i]) p.s += c; else if (c) out.push({ s: c, side: side[i] });
        });
      }
    }
    if (chain.cuts.size > 5000) chain.cuts.clear();
    chain.cuts.set(s, out);
    return out;
  }
  function startsRtl(text) { return RTL.test(text) && /^[^A-Za-z\u00c0-\u024f]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe]/.test(text); }

  /* ---------- drawing ---------- */

  function rgbOf(color) {
    if (!color) return [0, 0, 0];
    if (Array.isArray(color)) return color.map(function (v) { return Math.round(v * 255); });
    if (color.red != null) return [color.red, color.green, color.blue].map(function (v) { return Math.round(v * 255); });
    if (color.gray != null) return [color.gray, color.gray, color.gray].map(function (v) { return Math.round(v * 255); });
    return [0, 0, 0];
  }
  function hex2(v) { return (v < 16 ? '0' : '') + v.toString(16); }
  /* A canvas as a PDF picture. One colour (text) needs only its outline: small, and sharp at any zoom the pixels allow.
     `rgb`: the colour it was drawn in. The canvas is given back. */
  function pixels(doc, canvas, rgb) {
    var w = canvas.width, h = canvas.height, d = canvas.getContext('2d').getImageData(0, 0, w, h).data, ctx = doc.context, P = PL();
    var alpha = new Uint8Array(w * h), one = true, i, j;
    canvas.width = canvas.height = 1;
    for (i = 0, j = 0; j < d.length; i++, j += 4) {
      var a = alpha[i] = d[j + 3];
      if (one && a > 160 && Math.abs(d[j] - rgb[0]) + Math.abs(d[j + 1] - rgb[1]) + Math.abs(d[j + 2] - rgb[2]) > 24) one = false;
    }
    var mask = ctx.register(ctx.flateStream(alpha, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
    var dict = { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, SMask: mask }, body;
    if (one) {
      dict.ColorSpace = ctx.obj(['Indexed', 'DeviceRGB', 0, P.PDFHexString.of(rgb.map(hex2).join(''))]);
      dict.BitsPerComponent = 1;
      body = new Uint8Array(Math.ceil(w / 8) * h);
    } else {
      dict.ColorSpace = 'DeviceRGB';
      dict.BitsPerComponent = 8;
      body = new Uint8Array(w * h * 3);
      for (i = 0, j = 0; j < d.length; j += 4) { body[i++] = d[j]; body[i++] = d[j + 1]; body[i++] = d[j + 2]; }
    }
    return ctx.register(ctx.flateStream(body, dict));
  }
  /* Pixels for each point: 300 dpi, less only for something as large as a page on a phone with little memory. */
  function scaleFor(w, h) {
    var low = false;
    try { low = LE.perf.level() === 'low'; } catch (e) {}
    return Math.min(DPI / 72, Math.sqrt((low ? 5e6 : 9e6) / Math.max(1, w * h)));
  }
  /* One line as a picture: { ref, x, y, w, h } in points, from the start of the baseline (y up). Kept per document. */
  function lineShot(doc, font, text, size, rgb, spacing) {
    var kept = doc.__leLines || (doc.__leLines = new Map()), key = [font.css, font.name, size, rgb.join(), spacing || 0, text].join('|');
    if (kept.has(key)) return kept.get(key);
    var g = padCtx();
    font.set(g, 100);
    var wide = font.widthOfTextAtSize(text, size) + Math.abs(spacing || 0) * text.length, k = scaleFor(wide + size, size * 2);
    font.set(g, size * k);
    var rtl = startsRtl(text);
    function dress(c) {
      font.set(c, size * k);
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      try { c.direction = rtl ? 'rtl' : 'ltr'; if (spacing && 'letterSpacing' in c) c.letterSpacing = (spacing * k) + 'px'; } catch (e) {}
    }
    g.save(); dress(g);
    var m = g.measureText(text);
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.restore();
    var left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + 2, right = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)) + 2;
    var up = Math.ceil(Math.max(1, m.actualBoundingBoxAscent)) + 2, down = Math.ceil(Math.max(0, m.actualBoundingBoxDescent)) + 2;
    var c = document.createElement('canvas');
    c.width = left + right; c.height = up + down;
    var x = c.getContext('2d', { willReadFrequently: true });
    dress(x);
    x.fillStyle = 'rgb(' + rgb.join() + ')';
    x.fillText(text, left, up);
    var shot = { w: c.width / k, h: c.height / k, x: -left / k, y: -down / k, width: m.width / k };
    shot.ref = pixels(doc, c, rgb);
    kept.set(key, shot);
    return shot;
  }

  /* The operators of one line as a picture, with its words beneath (o.quiet: without them, for a shadow or an outline). */
  function pictureOps(page, font, text, o) {
    text = tidy(text).replace(/[\r\n]+/g, ' ');
    if (!text.trim()) return [];
    var P = PL(), a = (o.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), size = o.size;
    var shot = lineShot(page.doc, font, text, size, rgbOf(o.color), o.spacing);
    /* o.words: { text, back } other words than the drawn ones, starting `back` further left; null: none */
    var said = o.words || { text: text, back: 0 };
    var ops = o.quiet || o.words === null ? [] : wordOps(page.doc, wordKey(page), said.text.replace(/[\u0000-\u001f\u007f]/g, ' '), { x: o.x - said.back * c, y: o.y - said.back * s, size: size, width: shot.width + said.back, angle: o.angle });
    var look = {};
    if (o.opacity != null && o.opacity < 0.999) look.opacity = o.opacity;
    if (o.blend) look.blendMode = o.blend;
    var gs = page.maybeEmbedGraphicsState(look);
    ops.push(P.pushGraphicsState());
    if (gs) ops.push(P.setGraphicsState(gs));
    ops.push(P.concatTransformationMatrix(shot.w * c, shot.w * s, -shot.h * s, shot.h * c, o.x + shot.x * c - shot.y * s, o.y + shot.x * s + shot.y * c),
      P.drawObject(page.node.newXObject('LeText', shot.ref)), P.popGraphicsState());
    return ops;
  }

  function draw(page, font, text, o) {
    var P = PL(), a = (o.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), size = o.size;
    if (font.le === 'picture') { page.pushOperators.apply(page, pictureOps(page, font, text, o)); return; }
    var at = 0;
    (font.le ? font.runs(text) : [{ font: font, text: text }]).forEach(function (r) {
      var opts = { x: o.x + at * c, y: o.y + at * s, size: size, font: r.font, color: o.color, rotate: P.degrees(o.angle || 0) };
      if (o.opacity != null && o.opacity < 0.999) opts.opacity = o.opacity;
      if (o.blend) opts.blendMode = o.blend;
      if (o.spacing) page.pushOperators(P.setCharacterSpacing(o.spacing));
      try { page.drawText(r.text, opts); } finally { if (o.spacing) page.pushOperators(P.setCharacterSpacing(0)); }
      at += r.font.widthOfTextAtSize(r.text, size) + (o.spacing || 0) * Array.from(r.text).length;
    });
  }
  async function write(doc, page, text, o) {
    var font = await plan(doc, await LE.pdf.embedFont(doc, o.family || 'Helvetica', o.weight || 400, !!o.italic, o.report), o, text, o.report);
    draw(page, font, text, o);
    return font.widthOfTextAtSize(text, o.size);
  }

  /* ---------- the invisible words ---------- */

  /* Tesseract's "GlyphLessFont" (Apache-2.0, tesseract-ocr/tesseract src/api/pdf_ttf.h): a 572-byte TrueType font whose every glyph is blank,
     with CID = UTF-16 code unit and an identity ToUnicode map. Text drawn in render mode 3 selects, searches and copies as Unicode. */
  var GLYPHLESS_TTF = 'AAEAAAAKAIAAAwAgT1MvMlbeyJQAAAEoAAAAYGNtYXAACgA0AAABkAAAAB5nbHlmFSJBJAAAAbgAAAAYaGVhZAt48WUAAACsAAAANmhoZWEMAgQCAAAA5AAAACRobXR4BAAAAAAAAYgAAAAIbG9jYQAMAAAAAAGwAAAABm1heHAABAAFAAABCAAAACBuYW1l8usW2gAAAdAAAABLcG9zdAABAAEAAAIcAAAAIAABAAAAAQAAsJRxEF8PPPUEBwgAAAAAAM+a/G4AAAAA1MOn8gAAAAAEAAgAAAAAEAACAAAAAAAAAAEAAAgA//8AAAQAAAAAAAQAAAEAAAAAAAAAAAAAAAAAAAACAAEAAAACAAQAAQAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAwAAAZAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAUAAQABAAAAAAAAAAAAAAAAAAAAAAAAAAAAR09PRwBAAAAAAAAB//8AAAABAAGAAAAAAAAAAAAAAAAAAAABAAAAAAAABAAAAAAAAAIAAQAAAAAAFAADAAAAAAAUAAYACgAAAAAAAAAAAAAAAAAMAAAAAQAAAAAEAAgAAAMAADEhESEEAPwACAAAAAADACoAAAADAAAABQAWAAAAAQAAAAAABQALABYAAwABBAkABQAWAAAAVgBlAHIAcwBpAG8AbgAgADEALgAwVmVyc2lvbiAxLjAAAAEAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAA=';
  var TOUNICODE = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo\n<<\n  /Registry (Adobe)\n  /Ordering (UCS)\n  /Supplement 0\n>> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
  function b64(s) { var bin = atob(s), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function glyphless(doc) {
    if (doc.__leGlyphless) return doc.__leGlyphless;
    var L = PL(), ctx = doc.context, ttf = ctx.register(ctx.stream(b64(GLYPHLESS_TTF), { Length1: 572 }));
    /* CIDToGIDMap: every code is glyph 1, the blank one */
    var map = new Uint8Array(131072);
    for (var i = 1; i < map.length; i += 2) map[i] = 1;
    var toUni = ctx.register(ctx.flateStream(TOUNICODE));
    doc.__leAstral = { ref: toUni, codes: new Map() };
    var desc = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'GlyphLessFont', Flags: 5, FontBBox: [0, 0, 500, 1000], ItalicAngle: 0, Ascent: 1000, Descent: -1, CapHeight: 1000, StemV: 80, FontFile2: ttf }));
    var cid = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont', CIDSystemInfo: { Registry: L.PDFString.of('Adobe'), Ordering: L.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, CIDToGIDMap: ctx.register(ctx.flateStream(map)), DW: 500 }));
    return (doc.__leGlyphless = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: toUni })));
  }
  /* The codes of a text in the blank font. An emoji is two units of UTF-16, but readers want one code for one letter: with
     `doc`, each such letter gets a code of its own from the surrogate range, which no other letter uses. */
  function hexOf(str, doc) {
    var out = '', far = doc && doc.__leAstral, fresh = false;
    function add(n) { out += ('000' + n.toString(16)).slice(-4); }
    Array.from(str).forEach(function (ch) {
      if (ch.length === 1 || !far) { for (var i = 0; i < ch.length; i++) add(ch.charCodeAt(i)); return; }
      var code = far.codes.get(ch);
      if (code == null && far.codes.size < 2048) { far.codes.set(ch, code = 0xd800 + far.codes.size); fresh = true; }
      add(code == null ? 0xfffd : code);
    });
    if (fresh) {
      var rows = Array.from(far.codes, function (e) { return '<' + e[1].toString(16) + '> <' + hexOf(e[0]) + '>'; }), map = '';
      for (var r = 0; r < rows.length; r += 100) map += Math.min(100, rows.length - r) + ' beginbfchar\n' + rows.slice(r, r + 100).join('\n') + '\nendbfchar\n';
      doc.context.assign(far.ref, doc.context.flateStream(TOUNICODE.replace(/1 beginbfrange[^]*?endbfrange\n/, '2 beginbfrange\n<0000> <D7FF> <0000>\n<E000> <FFFF> <E000>\nendbfrange\n' + map)));
    }
    return out;
  }
  /* Right-to-left text is stored in the order it is seen, as PDF text is; readers turn it back. Numbers and Latin words
     inside it keep their own direction. */
  function asSeen(text) {
    if (!RTL.test(text)) return text;
    var parts = text.match(/[A-Za-z0-9\u00c0-\u024f\u0660-\u0669\u06f0-\u06f9](?:[^\u0590-\u05ff\u0600-\u065f\u066a-\u06ef\u06fa-\u08ff\ufb1d-\ufdff\ufe70-\ufefe]*[A-Za-z0-9\u00c0-\u024f\u0660-\u0669\u06f0-\u06f9])?|[^]/gu) || [];
    if (/^[^\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe]*[A-Za-z\u00c0-\u024f]/.test(text)) {
      /* a Latin line with some Arabic or Hebrew in it: only those stretches turn */
      return text.replace(/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe](?:[^A-Za-z0-9\u00c0-\u024f]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefe])?/g, function (m) { return Array.from(m).reverse().join(''); });
    }
    return parts.reverse().join('');
  }
  function wordOps(doc, fontKey, text, o) {
    var L = PL(), a = (o.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), seen = asSeen(text);
    var stretch = Math.max(1, Math.min(1000, 100 * o.width / Math.max(0.01, Array.from(seen).length * 0.5 * o.size)));
    return [L.pushGraphicsState(), L.beginText(), L.setTextRenderingMode(L.TextRenderingMode.Invisible), L.setFontAndSize(fontKey, o.size), L.setTextHorizontalScaling ? L.setTextHorizontalScaling(stretch) : L.PDFOperator.of('Tz', [L.PDFNumber.of(+stretch.toFixed(2))]),
      L.setTextMatrix(c, s, -s, c, o.x, o.y), L.showText(L.PDFHexString.of(hexOf(seen, doc))), L.endText(), L.popGraphicsState()];
  }
  function wordKey(page) { return page.__leWordKey || (page.__leWordKey = page.node.newFontDictionary('LeWords', glyphless(page.doc))); }

  /* ---------- answers in a form ---------- */

  function textOfField(field) {
    var P = PL();
    if (field instanceof P.PDFTextField) return field.getText() || '';
    if (field instanceof P.PDFDropdown) return field.getSelected()[0] || '';
    return field.getOptions().join('\n');
  }
  function wrap(font, text, size, width) {
    var out = [];
    text.split(/\r\n|\r|\n/).forEach(function (para) {
      var line = '';
      para.split(/(\s+)/).forEach(function (w) {
        if (!w) return;
        if (line && w.trim() && font.widthOfTextAtSize(line + w, size) > width) { out.push(line.replace(/\s+$/, '')); line = ''; }
        if (!w.trim() && !line) return;
        if (font.widthOfTextAtSize(w, size) <= width) { line += w; return; }
        clusters(w).forEach(function (c) { if (line && font.widthOfTextAtSize(line + c, size) > width) { out.push(line); line = ''; } line += c; });
      });
      out.push(line.replace(/\s+$/, ''));
    });
    return out;
  }
  /* An answer Helvetica cannot write: pdf-lib draws the box (background, border, turning) around an empty answer, and the
     lines go into that drawing, in another font or as pictures with their words. */
  function ownLook(doc, field, font, text, helv) {
    var P = PL(), isText = field instanceof P.PDFTextField, blank = Object.create(field);
    if (isText) blank.getText = function () { return ''; }; else blank.getSelected = function () { return ['']; };
    var base = isText ? P.defaultTextFieldAppearanceProvider : P.defaultDropdownAppearanceProvider;
    var parts = [];
    var da = [field.acroField.getDefaultAppearance()].concat(field.acroField.getWidgets().map(function (w) { return w.getDefaultAppearance && w.getDefaultAppearance(); })).filter(Boolean).join('\n');
    var sizes = da.match(/([\d.]+)\s+Tf/g), asked = sizes ? parseFloat(sizes[sizes.length - 1]) : 0;
    var ink = /([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/.exec(da), grey = /(?:^|\s)([\d.]+)\s+g(?:\s|$)/.exec(da);
    var rgb = ink ? [ink[1], ink[2], ink[3]].map(function (v) { return Math.round(255 * Math.min(1, +v)); }) : grey ? [0, 0, 0].map(function () { return Math.round(255 * Math.min(1, +grey[1])); }) : [0, 0, 0];
    field.updateAppearances(helv, function (f, widget, fnt) {
      var ops = base(blank, widget, fnt), r = widget.getRectangle(), mk = widget.getAppearanceCharacteristics(), bs = widget.getBorderStyle();
      var turn = Math.abs((mk && mk.getRotation()) || 0) % 180 === 90, w = turn ? r.height : r.width, h = turn ? r.width : r.height;
      var edge = ((bs && bs.getWidth()) || 0) + 2, inW = Math.max(1, w - 2 * edge), inH = Math.max(1, h - 2 * edge);
      var many = isText && field.isMultiline(), size = asked, lines;
      if (!size) size = many ? 12 : Math.min(inH * 0.72, 12 * Math.max(1, h / 24));
      if (many) {
        lines = wrap(font, text, size, inW);
        while (!asked && size > 5 && lines.length * size * 1.3 > inH) { size -= 0.5; lines = wrap(font, text, size, inW); }
      } else {
        lines = [text.replace(/[\r\n]+/g, ' ')];
        var wide = font.widthOfTextAtSize(lines[0], size);
        if (!asked && wide > inW) size = Math.max(4, size * inW / wide);
      }
      var align = isText ? field.getAlignment() : 0, step = size * 1.3, up = font.heightAtSize(size, { descender: false }), all = font.heightAtSize(size);
      var y = many ? h - edge - up : (h - all) / 2 + (all - up);
      ops.push(P.pushGraphicsState(), P.rectangle(edge / 2, edge / 2, w - edge, h - edge), P.clip(), P.endPath());
      var xo = {};
      lines.forEach(function (line, n) {
        if (!line.trim()) return;
        var shot = font.le ? lineShot(doc, font, line, size, rgb, 0) : null, key = 'LeText' + n, lineW = shot ? shot.width : font.widthOfTextAtSize(line, size);
        var x = align === 1 ? (w - lineW) / 2 : align === 2 ? w - edge - lineW : edge, base2 = y - n * step;
        if (!shot) {
          ops.push(P.beginText(), P.setFillingRgbColor(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255), P.setFontAndSize('LeFont', size), P.setTextMatrix(1, 0, 0, 1, x, base2), P.showText(font.encodeText(line)), P.endText());
          return;
        }
        xo[key] = shot.ref;
        ops.push.apply(ops, wordOps(doc, 'LeWords', line, { x: x, y: base2, size: size, width: shot.width }));
        ops.push(P.pushGraphicsState(), P.concatTransformationMatrix(shot.w, 0, 0, shot.h, x + shot.x, base2 + shot.y), P.drawObject(key), P.popGraphicsState());
      });
      ops.push(P.popGraphicsState());
      parts.push(xo);
      return ops;
    });
    field.acroField.getWidgets().forEach(function (widget, i) {
      var ap = widget.getAppearances(), stream = ap && ap.normal;
      if (!stream || !stream.dict || !parts[i]) return;
      var res = stream.dict.lookup(N('Resources')), fonts = res && res.lookup(N('Font'));
      if (!res) return;
      if (!fonts) res.set(N('Font'), fonts = doc.context.obj({}));
      if (font.le) { res.set(N('XObject'), doc.context.obj(parts[i])); fonts.set(N('LeWords'), glyphless(doc)); }
      else fonts.set(N('LeFont'), font.ref);
    });
  }
  /* Before a form is saved or made flat. Only fields with letters Helvetica lacks are drawn here; pdf-lib does the rest as
     always. A save never stops because of a letter: the value is kept, and at worst the reader draws the field itself. */
  async function dress(doc, form, report) {
    var P = PL(), helv = null, asked = false;
    var fields = form.getFields().filter(function (f) { return f instanceof P.PDFTextField || f instanceof P.PDFDropdown || f instanceof P.PDFOptionList; });
    for (var i = 0; i < fields.length; i++) {
      var field = fields[i], text;
      if (!field.needsAppearancesUpdate()) continue;
      try { text = textOfField(field); } catch (e) { form.markFieldAsClean(field.ref); continue; }   /* formatted text: its own look stays */
      if (winAnsiOk(text.replace(/[\r\n]/g, ''))) continue;
      try {
        helv = helv || form.getDefaultFont();
        var list = field instanceof P.PDFOptionList, clean = list ? text : plain(text), face = { family: 'Helvetica', weight: 400 };
        var other = shaped(text) ? null : await whole(doc, face, clean);
        if (other && list) field.updateAppearances(other);
        else if (!list) ownLook(doc, field, other || await picture(face, text, report), other ? clean : tidy(text), helv);
        else throw new Error('a list in this script');
      } catch (e) {
        if (global.console) console.warn('[pdf] field ' + field.getName(), e);
        form.markFieldAsClean(field.ref);
        asked = true;
      }
    }
    if (asked) form.acroForm.dict.set(N('NeedAppearances'), P.PDFBool.True);
  }

  LE.pdfText = {
    fits: fits,
    shaped: shaped,
    winAnsiOk: winAnsiOk,
    plan: plan,
    stand: stand,
    pick: pick,
    picture: picture,
    draw: draw,
    write: write,
    pictureOps: pictureOps,
    rtl: function (text) { return RTL.test(text); },
    startsRtl: startsRtl,
    clusters: clusters,
    sides: sides,
    cut: cut,
    dress: dress,
    glyphless: glyphless,
    asSeen: asSeen,
    hexOf: hexOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
