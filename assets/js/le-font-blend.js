/* Kanva: Create font — a blend of two Kanva originals (assets/css/le-font-blend.css).
   Open with LE.fontBlend.open(). The person picks a first and a second original; the middle font is the average of
   their letter shapes, and the slider leans it to the first (0) or the second (100).

   How it works: both family faces (the weight nearest Regular) are fetched, the woff2 is decoded to TrueType with the
   vendored decoder (assets/vendor/woff2-decode.js) and read with fontkit (assets/vendor/fontkit.umd.min.js). Every
   letter contour is flattened, turned to the same winding, resampled to the same number of points and aligned by its
   start point; a blend is the point-by-point average of the two contours and their advance widths. The blended glyphs
   become a small TrueType font (assets/js/le-fonts-sfnt.js writes the tables) and are registered with FontFace under a
   fresh name on every change, so the preview is real text in the blended font. Nothing is saved to the library. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var d = global.document;
  var K = 72;                 /* points per contour after resampling */
  var SAMPLE = 'Hamburgefonstiv';

  function root() {
    var r = (d.documentElement && d.documentElement.getAttribute('data-root')) || '';
    if (r && r.charAt(r.length - 1) !== '/') r += '/';
    return r;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function abs(rel) { return new URL(root() + rel, d.baseURI).href; }

  /* ---------- Scripts and style, loaded the first time the dialog opens ---------- */
  var scripts = {};
  function loadScript(rel) {
    if (scripts[rel]) return scripts[rel];
    scripts[rel] = new Promise(function (resolve, reject) {
      var s = d.createElement('script');
      s.src = abs(rel);
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { delete scripts[rel]; reject(new Error('Could not load ' + rel)); };
      (d.head || d.documentElement).appendChild(s);
    });
    return scripts[rel];
  }
  function ensureStyle() {
    var links = d.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i++) if (/le-font-blend\.css/.test(links[i].getAttribute('href') || '')) return;
    var l = d.createElement('link');
    l.rel = 'stylesheet';
    l.href = abs('assets/css/le-font-blend.css');
    l.setAttribute('data-le-font-blend', '');
    (d.head || d.documentElement).appendChild(l);
  }
  function ensureBase() {
    ensureStyle();
    if (global.LE.fontsOriginals && global.LEFontSfnt && global.fontkit && global.LEWoff2Decompress) return Promise.resolve();
    return Promise.all([
      loadScript('assets/js/le-fonts-originals.js'),
      loadScript('assets/vendor/woff2-decode.js'),
      loadScript('assets/js/le-fonts-sfnt.js'),
      loadScript('assets/vendor/fontkit.umd.min.js')
    ]);
  }

  /* ---------- Families and faces ---------- */
  function originals() {
    var O = global.LE && LE.fontsOriginals;
    if (!O || !O.list) return [];
    return O.list().filter(function (m) { return m && m.family; });
  }
  function faceOf(family) {
    var O = global.LE && LE.fontsOriginals;
    var meta = O && O.find ? O.find(family) : null;
    if (!meta || !meta.files) return null;
    var keys = Object.keys(meta.files), best = null, bestD = Infinity;
    keys.forEach(function (k) {
      if (/i$/.test(k)) return;                       /* upright face */
      var dist = Math.abs(parseInt(k, 10) - 400);
      if (dist < bestD) { bestD = dist; best = k; }
    });
    if (!best) best = keys[0];
    return meta.files[best] && meta.files[best].woff2 ? { key: best, woff2: meta.files[best].woff2 } : null;
  }
  var fontCache = {};
  function loadFace(family) {
    if (fontCache[family]) return fontCache[family];
    var f = faceOf(family);
    if (!f) return Promise.reject(new Error('No font file for ' + family));
    fontCache[family] = fetch(abs(f.woff2)).then(function (res) {
      if (!res.ok) throw new Error('Font file failed (' + res.status + ')');
      return res.arrayBuffer();
    }).then(function (buf) {
      return global.LEWoff2Decompress(new Uint8Array(buf));
    }).then(function (ttf) {
      var font = global.fontkit.create(ttf);
      return { family: family, font: font, ttf: ttf, upem: font.unitsPerEm || 1000, chars: null };
    });
    fontCache[family].catch(function () { delete fontCache[family]; });
    return fontCache[family];
  }

  /* ---------- Outlines: path -> normalized contours of K points ---------- */
  function area(pts) {
    var s = 0;
    for (var i = 0, n = pts.length; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return s / 2;
  }
  function centroid(pts) {
    var x = 0, y = 0;
    pts.forEach(function (p) { x += p[0]; y += p[1]; });
    return [x / pts.length, y / pts.length];
  }
  function flatten(path, scale) {
    var out = [], cur = null, x = 0, y = 0, cmds = (path && path.commands) || [];
    function push(px, py) { if (cur) cur.push([px * scale, py * scale]); }
    function steps(x0, y0, x1, y1, x2, y2) {
      var dd = Math.abs(x1 - x0) + Math.abs(y1 - y0) + Math.abs(x2 - x1) + Math.abs(y2 - y1);
      return Math.max(3, Math.min(24, Math.ceil(dd / 18)));
    }
    for (var i = 0; i < cmds.length; i++) {
      var c = cmds[i], a = c.args || [];
      if (c.command === 'moveTo') { cur = [[a[0] * scale, a[1] * scale]]; out.push(cur); x = a[0]; y = a[1]; }
      else if (c.command === 'lineTo') { push(a[0], a[1]); x = a[0]; y = a[1]; }
      else if (c.command === 'quadraticCurveTo') {
        var n = steps(x, y, a[0], a[1], a[2], a[3]);
        for (var j = 1; j <= n; j++) {
          var t = j / n, u = 1 - t;
          push(u * u * x + 2 * u * t * a[0] + t * t * a[2], u * u * y + 2 * u * t * a[1] + t * t * a[3]);
        }
        x = a[2]; y = a[3];
      } else if (c.command === 'bezierCurveTo') {
        var m = steps(x, y, a[0], a[1], a[4], a[5]) + 2;
        for (var k = 1; k <= m; k++) {
          var tt = k / m, uu = 1 - tt;
          push(uu * uu * uu * x + 3 * uu * uu * tt * a[0] + 3 * uu * tt * tt * a[2] + tt * tt * tt * a[4],
               uu * uu * uu * y + 3 * uu * uu * tt * a[1] + 3 * uu * tt * tt * a[3] + tt * tt * tt * a[5]);
        }
        x = a[4]; y = a[5];
      }
    }
    return out.filter(function (c) { return c && c.length > 2; });
  }
  function clean(pts) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = out[out.length - 1];
      if (!q || Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.05) out.push(p);
    }
    if (out.length > 1) {
      var f = out[0], l = out[out.length - 1];
      if (Math.abs(f[0] - l[0]) + Math.abs(f[1] - l[1]) <= 0.05) out.pop();
    }
    return out;
  }
  function resample(pts) {
    var n = pts.length, seg = [], cum = [0], total = 0, i;
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      var dd = Math.sqrt((q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]));
      seg.push(dd); total += dd; cum.push(total);
    }
    if (!(total > 0)) return null;
    var step = total / K, out = [], j = 0;
    for (var k = 0; k < K; k++) {
      var target = k * step;
      while (j < n - 1 && cum[j + 1] < target) j++;
      var a = pts[j], b = pts[(j + 1) % n];
      var f = seg[j] > 0 ? (target - cum[j]) / seg[j] : 0;
      if (f < 0) f = 0; else if (f > 1) f = 1;
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    return out;
  }
  function normalize(path, scale) {
    var raw = flatten(path, scale), list = [], i;
    for (i = 0; i < raw.length; i++) {
      var c = clean(raw[i]);
      if (c.length < 3) continue;
      var r = resample(c);
      if (!r) continue;
      var sa = area(r);
      if (Math.abs(sa) < 0.75) continue;
      var ct = centroid(r);
      list.push({ pts: r, sa: sa, area: Math.abs(sa), cx: ct[0], cy: ct[1] });
    }
    if (!list.length) return [];
    var big = list[0];
    for (i = 1; i < list.length; i++) if (list[i].area > big.area) big = list[i];
    if (big.sa < 0) list.forEach(function (x) { x.pts.reverse(); x.sa = -x.sa; });
    list.sort(function (a, b) { return b.area - a.area; });
    return list;
  }
  function glyphData(F, cp) {
    if (!F.chars) {
      F.chars = {};
      try { (F.font.characterSet || []).forEach(function (c) { F.chars[c] = 1; }); } catch (e) {}
    }
    if (!F.chars[cp]) return null;
    var g;
    try { g = F.font.glyphForCodePoint(cp); } catch (e) { return null; }
    if (!g) return null;
    var scale = 1000 / (F.upem || 1000);
    return { adv: (g.advanceWidth || 0) * scale, contours: normalize(g.path, scale) };
  }
  function collapse(x, y) {
    var out = [];
    for (var i = 0; i < K; i++) out.push([x, y]);
    return out;
  }
  function align(b, a) {
    var n = a.length, best = 0, bestD = Infinity;
    for (var s = 0; s < n; s++) {
      var dd = 0;
      for (var j = 0; j < n; j++) {
        var q = b[(j + s) % n], p = a[j], dx = q[0] - p[0], dy = q[1] - p[1];
        dd += dx * dx + dy * dy;
        if (dd >= bestD) break;
      }
      if (dd < bestD) { bestD = dd; best = s; }
    }
    return best ? b.slice(best).concat(b.slice(0, best)) : b;
  }
  function glyphOf(pair, ch) {
    if (Object.prototype.hasOwnProperty.call(pair.glyphs, ch)) return pair.glyphs[ch];
    var cp = ch.codePointAt ? ch.codePointAt(0) : ch.charCodeAt(0);
    var a = glyphData(pair.a, cp), b = glyphData(pair.b, cp);
    if (!a && !b) return (pair.glyphs[ch] = null);
    if (!a) a = b;
    if (!b) b = a;
    var A = a.contours, B = b.contours, n = Math.max(A.length, B.length), outA = [], outB = [];
    for (var i = 0; i < n; i++) {
      var ca = A[i] || null, cb = B[i] || null;
      if (ca && cb) { outA.push(ca.pts); outB.push(align(cb.pts, ca.pts)); }
      else if (ca) { outA.push(ca.pts); outB.push(collapse(ca.cx, ca.cy)); }
      else { outA.push(collapse(cb.cx, cb.cy)); outB.push(cb.pts); }
    }
    return (pair.glyphs[ch] = { A: outA, B: outB, advA: a.adv, advB: b.adv });
  }
  function glyphAt(g, t) {
    var out = [];
    for (var i = 0; i < g.A.length; i++) {
      var a = g.A[i], b = g.B[i], pts = [];
      for (var j = 0; j < K; j++) pts.push([a[j][0] + (b[j][0] - a[j][0]) * t, a[j][1] + (b[j][1] - a[j][1]) * t]);
      if (Math.abs(area(pts)) < 0.6) continue;
      out.push(pts.map(function (p) { return { x: Math.round(p[0]), y: Math.round(p[1]), on: true }; }));
    }
    return { contours: out, adv: g.advA + (g.advB - g.advA) * t };
  }

  /* ---------- TrueType writer (tables from the first face; one glyph per letter of the text) ---------- */
  function Writer() { this.b = []; }
  Writer.prototype.u16 = function (v) { v &= 0xFFFF; this.b.push((v >> 8) & 255, v & 255); };
  Writer.prototype.i16 = function (v) { this.u16(v < 0 ? v + 65536 : v); };
  Writer.prototype.u32 = function (v) { v = v >>> 0; this.b.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); };
  Writer.prototype.done = function () { return new Uint8Array(this.b); };
  function set16(b, o, v) { if (v < 0) v += 65536; b[o] = (v >> 8) & 255; b[o + 1] = v & 255; }
  function set32(b, o, v) { b[o] = (v >>> 24) & 255; b[o + 1] = (v >>> 16) & 255; b[o + 2] = (v >>> 8) & 255; b[o + 3] = v & 255; }
  function concat(list) {
    var n = 0, i;
    for (i = 0; i < list.length; i++) n += list[i].length;
    var out = new Uint8Array(n), at = 0;
    for (i = 0; i < list.length; i++) { out.set(list[i], at); at += list[i].length; }
    return out;
  }
  function buildTtf(F, glyphs, order) {
    var S = global.LEFontSfnt, raw = S.tables(F.ttf), k = (F.upem || 1000) / 1000;
    var cmap = {}, gids = [{ contours: [], adv: 0 }];
    order.forEach(function (ch) {
      var g = glyphs[ch];
      var cs = g.contours.map(function (c) { return c.map(function (p) { return { x: Math.round(p.x * k), y: Math.round(p.y * k), on: true }; }); });
      gids.push({ contours: cs, adv: Math.round(g.adv * k) });
      cmap[ch.codePointAt ? ch.codePointAt(0) : ch.charCodeAt(0)] = gids.length - 1;
    });
    var nG = gids.length;
    var parts = [], loca = new Writer(), hmtx = new Writer(), off = 0;
    var bbox = [Infinity, Infinity, -Infinity, -Infinity], maxPts = 0, maxCont = 0, advMax = 0, minL = 0, minR = 0, maxExt = 0, first = true;
    gids.forEach(function (gl) {
      var e = S.encodeGlyph(gl.contours);
      loca.u32(off); parts.push(e.data); off += e.data.length;
      var adv = Math.max(0, gl.adv), lsb = e.data.length ? e.xMin : 0;
      hmtx.u16(adv); hmtx.i16(lsb);
      if (adv > advMax) advMax = adv;
      if (e.data.length) {
        bbox[0] = Math.min(bbox[0], e.xMin); bbox[1] = Math.min(bbox[1], e.yMin);
        bbox[2] = Math.max(bbox[2], e.xMax); bbox[3] = Math.max(bbox[3], e.yMax);
        var rsb = adv - e.xMax;
        if (first) { minL = lsb; minR = rsb; maxExt = e.xMax; first = false; }
        else { minL = Math.min(minL, lsb); minR = Math.min(minR, rsb); maxExt = Math.max(maxExt, e.xMax); }
        maxPts = Math.max(maxPts, e.points); maxCont = Math.max(maxCont, gl.contours.length);
      }
    });
    loca.u32(off);
    var head = raw.head.slice(); set32(head, 8, 0);
    if (bbox[0] !== Infinity) { set16(head, 36, bbox[0]); set16(head, 38, bbox[1]); set16(head, 40, bbox[2]); set16(head, 42, bbox[3]); }
    set16(head, 50, 1);
    var hhea = raw.hhea.slice();
    set16(hhea, 10, advMax); set16(hhea, 12, minL); set16(hhea, 14, minR); set16(hhea, 16, maxExt); set16(hhea, 34, nG);
    var maxp = raw.maxp.slice();
    set16(maxp, 4, nG); set16(maxp, 6, maxPts); set16(maxp, 8, maxCont); set16(maxp, 10, 0); set16(maxp, 12, 0);
    if (maxp.length >= 32) { set16(maxp, 26, 0); set16(maxp, 28, 0); set16(maxp, 30, 0); }
    var post = new Uint8Array(32); set32(post, 0, 0x00030000);
    var tables = { head: head, hhea: hhea, maxp: maxp, hmtx: hmtx.done(), glyf: concat(parts), loca: loca.done(), cmap: S.encodeCmap(cmap), post: post };
    if (raw.name) tables.name = raw.name;
    if (raw['OS/2']) { var os2 = raw['OS/2'].slice(); set16(os2, 4, 400); tables['OS/2'] = os2; }
    return S.writeSfnt(tables);
  }

  /* ---------- Pairs ---------- */
  var pairs = {};
  function ensurePair(a, b) {
    var key = a + '\u0001' + b;
    if (pairs[key]) return pairs[key];
    pairs[key] = Promise.all([loadFace(a), loadFace(b)]).then(function (r) {
      return { a: r[0], b: r[1], glyphs: {} };
    });
    pairs[key].catch(function () { delete pairs[key]; });
    return pairs[key];
  }

  /* ---------- The dialog ---------- */
  var UI = null, ST = { token: 0, gen: 0, pairKey: '', pairP: null, face: null, timer: 0, lastFocus: null, open: false };

  function makeDialog() {
    var wrap = d.createElement('div');
    wrap.className = 'kfb';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'kfb-title');
    wrap.innerHTML =
      '<div class="kfb-card">' +
        '<header class="kfb-head"><h2 id="kfb-title">Create font</h2>' +
          '<button type="button" class="kfb-x" aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>' +
        '<p class="kfb-lead">Pick two Kanva originals. Their middle font is the average of the two letter shapes; the slider leans it to the first or the second font.</p>' +
        '<div class="kfb-picks">' +
          '<label class="kfb-field"><span>First font</span><select class="kfb-sel kfb-a" aria-label="First font"></select></label>' +
          '<label class="kfb-field"><span>Second font</span><select class="kfb-sel kfb-b" aria-label="Second font"></select></label>' +
        '</div>' +
        '<div class="kfb-stage">' +
          '<p class="kfb-hint" role="status">Choose the first and the second font.</p>' +
          '<div class="kfb-result" hidden>' +
            '<div class="kfb-preview"><span class="kfb-preview-text"></span></div>' +
            '<div class="kfb-slider">' +
              '<span class="kfb-end kfb-end-a"></span>' +
              '<input type="range" class="kfb-range" min="0" max="100" step="1" value="50" aria-label="Balance: left is the first font, right is the second font">' +
              '<span class="kfb-end kfb-end-b"></span>' +
            '</div>' +
            '<p class="kfb-balance" aria-live="polite"></p>' +
            '<label class="kfb-textrow"><span>Preview text</span><input type="text" class="kfb-text" maxlength="60" spellcheck="false" autocomplete="off" value="' + SAMPLE + '"></label>' +
            '<p class="kfb-msg" role="status"></p>' +
          '</div>' +
        '</div>' +
      '</div>';
    return wrap;
  }
  function q(sel, r) { return (r || UI.root).querySelector(sel); }

  function fillSelects() {
    var list = originals().slice().sort(function (a, b) { return a.family.localeCompare(b.family); });
    var html = '<option value="">Choose a font…</option>' + list.map(function (m) {
      return '<option value="' + esc(m.family) + '">' + esc(m.family) + '</option>';
    }).join('');
    UI.a.innerHTML = html;
    UI.b.innerHTML = html;
    UI.a.value = '';
    UI.b.value = '';
  }

  function showHint(text) {
    if (!UI) return;
    UI.result.hidden = true;
    UI.hint.hidden = false;
    UI.hint.textContent = text;
    ST.pairKey = '';
    ST.pairP = null;
    ST.token++;
  }

  function plain(text, font) {
    if (!UI) return;
    UI.previewText.textContent = text;
    UI.previewText.style.fontFamily = '"' + font + '", sans-serif';
  }

  function run() {
    if (!UI || !ST.open) return;
    var a = UI.a.value, b = UI.b.value;
    if (!a || !b) { showHint('Choose the first and the second font.'); return; }
    if (a === b) { showHint('Choose two different fonts.'); return; }
    var text = UI.text.value || 'Kanva';
    var token = ++ST.token;
    UI.hint.hidden = true;
    UI.result.hidden = false;
    UI.endA.textContent = a;
    UI.endB.textContent = b;
    var key = a + '\u0001' + b;
    if (ST.pairKey !== key) { ST.pairKey = key; ST.pairP = ensurePair(a, b); }
    var t = Number(UI.slider.value) / 100;
    UI.balance.textContent = 'First ' + (100 - Math.round(t * 100)) + '% · Second ' + Math.round(t * 100) + '%';
    if (ST.msg) ST.msg = '';
    UI.msg.textContent = 'Building the blend…';
    ST.pairP.then(function (pair) {
      if (token !== ST.token || !ST.open) return;
      var order = [], seen = {}, glyphs = {}, chars = Array.from ? Array.from(text) : text.split('');
      chars.forEach(function (ch) {
        if (seen[ch]) return;
        seen[ch] = 1;
        var g = glyphOf(pair, ch);
        if (!g) return;
        order.push(ch);
        glyphs[ch] = glyphAt(g, t);
      });
      if (!order.length) { UI.msg.textContent = 'These fonts have none of the letters in the preview text.'; return; }
      order.sort(function (x, y) { return (x.codePointAt ? x.codePointAt(0) : x.charCodeAt(0)) - (y.codePointAt ? y.codePointAt(0) : y.charCodeAt(0)); });
      var ttf;
      try { ttf = buildTtf(pair.a, glyphs, order); } catch (err) { UI.msg.textContent = 'This blend could not be built.'; return; }
      var gen = ++ST.gen, name = 'Kanva Blend ' + gen;
      var face;
      try { face = new FontFace(name, ttf); } catch (err) { UI.msg.textContent = 'This browser cannot show the blended font.'; return; }
      return face.load().then(function (f) {
        if (token !== ST.token || gen !== ST.gen || !ST.open) return;
        if (ST.face) { try { d.fonts.delete(ST.face); } catch (e) {} }
        d.fonts.add(f);
        ST.face = f;
        plain(text, name);
        UI.msg.textContent = '';
      }, function () {
        if (token === ST.token) UI.msg.textContent = 'The blended font could not be shown.';
      });
    }).catch(function (err) {
      if (token === ST.token) UI.msg.textContent = 'This blend could not be built' + (navigator.onLine === false ? '. Connect to the internet and try again.' : '.');
    });
  }
  function schedule() {
    clearTimeout(ST.timer);
    ST.timer = setTimeout(run, 40);
  }

  function close() {
    if (!ST.open || !UI) return;
    ST.open = false;
    ST.token++;
    clearTimeout(ST.timer);
    if (ST.face) { try { d.fonts.delete(ST.face); } catch (e) {} ST.face = null; }
    if (UI.root && UI.root.parentNode) UI.root.parentNode.removeChild(UI.root);
    d.documentElement.classList.remove('kfb-lock');
    d.removeEventListener('keydown', onKey, true);
    var last = ST.lastFocus;
    UI = null;
    ST.pairKey = ''; ST.pairP = null;
    if (last && last.focus && last.isConnected) { try { last.focus(); } catch (e) {} }
  }
  function onKey(e) {
    if (!ST.open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }

  function open() {
    if (ST.open) return;
    ST.open = true;
    ST.lastFocus = d.activeElement;
    var w = makeDialog();
    d.body.appendChild(w);
    UI = {
      root: w, a: q('.kfb-a', w), b: q('.kfb-b', w), slider: q('.kfb-range', w), text: q('.kfb-text', w),
      hint: q('.kfb-hint', w), result: q('.kfb-result', w), preview: q('.kfb-preview', w), previewText: q('.kfb-preview-text', w),
      endA: q('.kfb-end-a', w), endB: q('.kfb-end-b', w), balance: q('.kfb-balance', w), msg: q('.kfb-msg', w), x: q('.kfb-x', w)
    };
    d.documentElement.classList.add('kfb-lock');
    UI.x.onclick = close;
    w.addEventListener('click', function (e) { if (e.target === w) close(); });
    d.addEventListener('keydown', onKey, true);
    UI.a.onchange = schedule;
    UI.b.onchange = schedule;
    UI.slider.oninput = schedule;
    UI.text.oninput = schedule;
    UI.hint.hidden = false;
    UI.result.hidden = true;
    UI.result.hidden = true;
    ensureBase().then(function () {
      if (!ST.open || !UI) return;
      fillSelects();
      UI.a.focus();
    }, function () {
      if (UI) { UI.hint.hidden = false; UI.hint.textContent = 'The font list could not be loaded. Check your connection and try again.'; }
    });
  }

  LE.fontBlend = { open: open, close: close };
  global.LE = LE;
})(window);
