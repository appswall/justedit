/* JustEdit: one design laid out again for another page size.

     LE.resize.page(page, W, H, opts) -> a new page document (the page given is not changed)
     LE.resize.scale(layer, s)        -> a layer and its lengths made s times as large, in place
     LE.resize.look(canvas)           -> where the subject of a photo is, for cropping (cached per canvas)

   The one rule for Design → Resize, Copy to more sizes, Export → Every size, the agent operations in the studio
   (le-agent.js) and design files on the command line (le-link.js, which loads this file in Node: no DOM is needed).

   How it works:
     1. What covers the page covers the new page; a photo is cropped again round its subject.
     2. What lies on a panel, a card or a picture belongs to it and moves with it.
     3. The rest is cut into rows and columns at the empty space between things (an XY cut). Near things stay near, wide
        spaces take up the difference, edges and margins are kept, and everything has ONE scale, so the type keeps its order.
     4. When the shape changes a lot, a column may be set as two or three columns, or a row as a column, if that lets the
        whole design be clearly larger.
     5. Art on an edge stays on that edge.

   opts: natural(layer) -> { w, h } of a picture · look(layer) -> LE.resize.look of it · done { id: true } layers the caller
   has placed itself · rescale(layer, s) effect lengths. */
(function (root, make) {
  'use strict';
  var api = make(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LE = root.LE || {}; root.LE.resize = api; }
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';
  var AX = ['x', 'y'];
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r3(v) { return Math.round(v * 1000) / 1000 + 0; }
  function r6(v) { return Math.round(v * 1e6) / 1e6 + 0; }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function other(ax) { return ax === 'x' ? 'y' : 'x'; }

  /* ---------- A layer and its lengths, s times as large ---------- */
  function scale(l, s, rescale) {
    if (num(l.w)) l.w = r3(l.w * s);
    if (num(l.h)) l.h = r3(l.h * s);
    if (l.shadow && typeof l.shadow === 'object') ['blur', 'x', 'y'].forEach(function (k) { if (num(l.shadow[k])) l.shadow[k] = r3(l.shadow[k] * s); });
    if (rescale) rescale(l, s);
    if (num(l.radius)) l.radius = r3(l.radius * s);
    if (l.border && num(l.border.width)) l.border.width = r3(l.border.width * s);
    if (l.stroke && num(l.stroke.width)) l.stroke.width = r3(l.stroke.width * s);
    if (l.type === 'text') {
      ['size', 'maxSize', 'minSize', 'letterSpacing'].forEach(function (k) { if (num(l[k])) l[k] = r3(l[k] * s); });
      if (l.background && num(l.background.padding)) l.background.padding = r3(l.background.padding * s);
      if (l.background && num(l.background.radius) && l.background.radius < 999) l.background.radius = r3(l.background.radius * s);
    } else if (l.type === 'shape') {
      if (l.stroke && Array.isArray(l.stroke.dash)) l.stroke.dash = l.stroke.dash.map(function (d) { return r3(d * s); });
      if (l.params && num(l.params.radius)) l.params.radius = r3(l.params.radius * s);
    } else if (l.type === 'path') {
      if (Array.isArray(l.points)) l.points = l.points.map(function (p) { return [r3(p[0] * s), r3(p[1] * s)].concat(p.slice(2)); });
      if (num(l.width)) l.width = r3(l.width * s);
    }
    return l;
  }

  /* ---------- How much room the words really take ---------- */
  var mctx = null;
  function lines(l, w) {
    var S = root && root.LE && root.LE.Scene, t = String(l.text == null ? '' : l.text), size = l.size || 48;
    if (l.uppercase) t = t.toUpperCase();
    if (S && S.wrapText && typeof document !== 'undefined') {
      if (!mctx) { var c = document.createElement('canvas'); c.width = c.height = 8; mctx = c.getContext('2d'); }
      if (mctx) {
        mctx.font = (l.italic ? 'italic ' : 'normal ') + (l.weight || 400) + ' ' + size + 'px ' + S.fontFamily(l.font);
        var ls = S.wrapText(mctx, t, w, l.letterSpacing || 0), mx = 0;
        ls.forEach(function (x) { mx = Math.max(mx, S.textWidth(mctx, x, l.letterSpacing || 0)); });
        return { n: ls.length, w: mx };
      }
    }
    /* No canvas (a design file in Node): a plain estimate. */
    var cw = size * (/anton|bebas|league|oswald|condensed/i.test(l.font || '') ? 0.42 : 0.55) + (l.letterSpacing || 0), n = 0, wide = 0;
    t.split('\n').forEach(function (p) { var pw = p.length * cw, k = Math.max(1, Math.ceil(pw / Math.max(1, w * 0.97))); n += k; wide = Math.max(wide, k > 1 ? w : pw); });
    return { n: n, w: Math.min(w, wide) };
  }
  function plainText(l) { return l.type === 'text' && !l.curve && !l.tfx && !(l.rotation % 360); }
  function inkOf(l) {
    var b = { x0: Math.min(l.x, l.x + l.w), y0: Math.min(l.y, l.y + l.h), x1: Math.max(l.x, l.x + l.w), y1: Math.max(l.y, l.y + l.h) };
    if (plainText(l)) {
      var m = lines(l, l.w), pad = l.background ? (l.background.padding || 0) : 0, iw = Math.min(l.w, m.w + pad * 2), ih = Math.min(l.h, m.n * (l.size || 48) * (l.lineHeight || 1.2) + pad * 2);
      if (iw > 0) { b.x0 = l.align === 'right' ? l.x + l.w - iw : l.align === 'center' ? l.x + (l.w - iw) / 2 : l.x; b.x1 = b.x0 + iw; }
      if (ih > 0) b.y1 = b.y0 + ih;
    } else if (l.rotation % 360) {
      var a = l.rotation * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = l.w * c + l.h * s, h = l.w * s + l.h * c, cx = l.x + l.w / 2, cy = l.y + l.h / 2;
      b = { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 };
    }
    return b;
  }

  /* ---------- Where the subject of a photo is ---------- */
  var looks = typeof WeakMap === 'function' ? new WeakMap() : null;
  function look(cv) {
    if (!cv || !cv.width || typeof document === 'undefined') return null;
    var hit = looks && looks.get(cv);
    if (hit) return hit;
    var k = 72 / Math.max(cv.width, cv.height), w = Math.max(4, Math.round(cv.width * k)), h = Math.max(4, Math.round(cv.height * k));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true }), px;
    try { x.drawImage(cv, 0, 0, w, h); px = x.getImageData(0, 0, w, h).data; } catch (e) { return null; }
    c.width = c.height = 0;
    var lum = new Float32Array(w * h), m = new Float32Array(w * h), i, X, Y;
    for (i = 0; i < w * h; i++) lum[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) * px[i * 4 + 3] / 255;
    for (Y = 0; Y < h; Y++) for (X = 0; X < w; X++) {
      i = Y * w + X;
      var r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], a = px[i * 4 + 3] / 255;
      var e = Math.abs(lum[i] * 4 - lum[Y * w + Math.max(0, X - 1)] - lum[Y * w + Math.min(w - 1, X + 1)] - lum[Math.max(0, Y - 1) * w + X] - lum[Math.min(h - 1, Y + 1) * w + X]) / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      var skin = r > 80 && r > g && g > b * 0.85 && r - b > 18 && r - b < 130 && g / r > 0.55 && g / r < 0.92 ? 1 : 0;
      m[i] = (Math.min(1, e) + skin * 0.6 + (mx ? (mx - mn) / mx : 0) * 0.08) * a;
    }
    var thin = 0; for (i = 0; i < w * h; i++) if (px[i * 4 + 3] < 128) thin++;
    var out = { w: w, h: h, m: m, px: px, clear: thin > w * h * 0.03 };   /* clear: a cut-out, never cropped */
    if (looks) looks.set(cv, out);
    return out;
  }
  /* The main thing in the part of a photo that is shown: what is not made of the colours along its sides and top.
     → { x0, y0, x1, y1 } (0 to 1 of the photo), its mask and size, or null: a texture, a landscape or a frame of flowers
     has no such thing. */
  function subject(map, crop) {
    if (!map || !map.px || map.clear) return null;
    var X0 = Math.round(crop.x * map.w), Y0 = Math.round(crop.y * map.h), X1 = Math.min(map.w, Math.round((crop.x + crop.w) * map.w)), Y1 = Math.min(map.h, Math.round((crop.y + crop.h) * map.h)), w = X1 - X0, h = Y1 - Y0, px = map.px;
    if (w < 8 || h < 8) return null;
    var key = [X0, Y0, X1, Y1].join(), memo = map.subs || (map.subs = {});
    if (key in memo) return memo[key];
    memo[key] = null;
    function dist(i, c) { var r = px[i] - c[0], g = px[i + 1] - c[1], b = px[i + 2] - c[2]; return Math.sqrt(r * r * 0.9 + g * g * 1.2 + b * b * 0.9); }
    var pal = [], n = 0, x, y, i, q;
    function side(x, y) {
      var i = ((Y0 + y) * map.w + X0 + x) * 4, hit = null, d = 20;
      pal.forEach(function (c) { var e = dist(i, c); if (e < d) { d = e; hit = c; } });
      if (hit) hit[3]++; else pal.push([px[i], px[i + 1], px[i + 2], 1]);
      n++;
    }
    for (y = 0; y < h; y++) { side(0, y); side(1, y); side(w - 1, y); side(w - 2, y); }
    for (x = 2; x < w - 2; x++) { side(x, 0); side(x, 1); }
    pal = pal.filter(function (c) { return c[3] >= n * 0.02; });
    var on = new Uint8Array(w * h), lab = new Int32Array(w * h), parts = [], es = [];
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) es.push(map.m[(Y0 + y) * map.w + X0 + x]);
    var line = Math.max(0.05, es.slice().sort(function (a, b) { return a - b; })[Math.floor(es.length * 0.5)] * 5);   /* an outline, for this photo */
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = ((Y0 + y) * map.w + X0 + x) * 4;
      var d = 999; for (q = 0; q < pal.length; q++) d = Math.min(d, dist(i, pal[q]));
      d *= 1 + clamp((60 - (px[i] + px[i + 1] + px[i + 2]) / 3) / 60, 0, 1);   /* dark on dark */
      if (d > 30 || (d > 16 && map.m[i / 4] > 0.18) || (d > 8 && map.m[i / 4] > line)) on[y * w + x] = 1;
    }
    /* Light on a wall or a floor changes little by little: that is still background. */
    var go = [];
    for (i = 0; i < w * h; i++) if (!on[i]) go.push(i);
    while (go.length) {
      var g = go.pop(), gx = g % w, gy = (g - gx) / w;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (v) {
        var a = gx + v[0], b = gy + v[1], k = b * w + a;
        if (a < 0 || b < 0 || a >= w || b >= h || !on[k]) return;
        var p1 = ((Y0 + gy) * map.w + X0 + gx) * 4, p2 = ((Y0 + b) * map.w + X0 + a) * 4;
        if (map.m[p2 / 4] < Math.min(line, 0.1) && dist(p2, [px[p1], px[p1 + 1], px[p1 + 2]]) < 12) { on[k] = 0; go.push(k); }
      });
    }
    for (i = 0; i < w * h; i++) {
      if (!on[i] || lab[i]) continue;
      var id = parts.length + 1, st = [i], c = { id: id, n: 0, x0: w, y0: h, x1: 0, y1: 0 }; lab[i] = id;
      while (st.length) {
        var j = st.pop(), jx = j % w, jy = (j - jx) / w;
        c.n++; c.x0 = Math.min(c.x0, jx); c.x1 = Math.max(c.x1, jx + 1); c.y0 = Math.min(c.y0, jy); c.y1 = Math.max(c.y1, jy + 1);
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var a = jx + dx, b = jy + dy, k = b * w + a; if (a >= 0 && b >= 0 && a < w && b < h && on[k] && !lab[k]) { lab[k] = id; st.push(k); } }
      }
      parts.push(c);
    }
    parts.sort(function (a, b) { return b.n - a.n; });
    if (!parts.length || parts[0].n < w * h * 0.012) return null;
    var keep = parts.filter(function (c) { return c.n >= parts[0].n * 0.25; }), ids = {}, o = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    keep.forEach(function (c) { ids[c.id] = 1; o.n += c.n; o.x0 = Math.min(o.x0, c.x0); o.y0 = Math.min(o.y0, c.y0); o.x1 = Math.max(o.x1, c.x1); o.y1 = Math.max(o.y1, c.y1); });
    for (i = 0; i < w * h; i++) on[i] = on[i] && ids[lab[i]] ? 1 : 0;
    /* A frame of flowers or a scatter has nothing in its middle; a thing has. */
    var ix0 = o.x0 + (o.x1 - o.x0) * 0.25, ix1 = o.x1 - (o.x1 - o.x0) * 0.25, iy0 = o.y0 + (o.y1 - o.y0) * 0.25, iy1 = o.y1 - (o.y1 - o.y0) * 0.25, ie = 0, ic = 0, id2 = 0, all = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var e2 = map.m[(Y0 + y) * map.w + X0 + x]; all += e2; if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) { ie += e2; id2 += on[y * w + x]; ic++; } }
    var stats = { fill: o.n / Math.max(1, (o.x1 - o.x0) * (o.y1 - o.y0)), mid: id2 / Math.max(1, ic), busy: ie / Math.max(1, ic) / Math.max(1e-6, all / (w * h)) };
    var f = stats.fill, mid = stats.mid, bu = stats.busy, wide = o.x1 - o.x0 >= w * 0.94 && o.y1 - o.y0 < h * 0.62 && (o.y0 <= 1 || o.y1 >= h - 1);
    if ((o.x0 <= 1 || o.x1 >= w - 1) && (o.y0 <= 1 || o.y1 >= h - 1) && o.n < w * h * 0.3 && o.y1 - o.y0 < h * 0.75 && bu < 1.3) wide = true;   /* a spray of flowers in a corner is decoration */
    var sure = !wide && keep.length < 4 && ((f >= 0.2 && mid >= 0.2 && bu >= 1.3) || (f >= 0.09 && mid >= 0.15 && bu >= 1.6) || (f >= 0.33 && mid >= 0.5 && bu >= 0.6) || (f >= 0.5 && mid >= 0.8 && bu >= 0.4));
    return (memo[key] = { sure: sure, stats: stats, x0: (X0 + o.x0) / map.w, y0: (Y0 + o.y0) / map.h, x1: (X0 + o.x1) / map.w, y1: (Y0 + o.y1) / map.h, n: o.n, share: o.n / (w * h), parts: keep.length, colours: pal.length, on: on, X: X0, Y: Y0, w: w, h: h });
  }
  /* From where to where the subject reaches, when the picture is quiet above it. */
  function topOf(map, crop) {
    var a = Math.floor(crop.y * map.h), z = Math.min(map.h, Math.ceil((crop.y + crop.h) * map.h)), l = Math.floor(crop.x * map.w), r = Math.min(map.w, Math.ceil((crop.x + crop.w) * map.w)), rows = [], all = 0;
    for (var q = a; q < z; q++) { var s = 0; for (var p = l; p < r; p++) s += map.m[q * map.w + p]; rows.push(s); all += s; }
    var mean = all / Math.max(1, rows.length), i = 0, j = rows.length - 1;
    while (i < j && rows[i] < mean * 0.45) i++;
    while (j > i && rows[j] < mean * 0.45) j--;
    return i >= 2 ? { y0: (a + i) / map.h, y1: (a + j + 1) / map.h } : null;
  }
  /* The part of an iw × ih picture shown in a W × H box: as much of it as `crop` showed, round the subject. */
  function recrop(crop, iw, ih, W, H, map, inside, words) {   /* inside: nothing outside `crop` is shown (a person
     cropped it); words: boxes (0 to 1 of W × H) that should not lie on busy parts */
    crop = crop && num(crop.w) && crop.w > 0 && crop.h > 0 ? crop : { x: 0, y: 0, w: 1, h: 1 };
    var T = W / H * ih / iw, area = crop.w * crop.h, w = Math.sqrt(area * T), h = w / T, f = inside ? Math.max(w / crop.w, h / crop.h) : Math.max(w, h, 1);
    w /= f; h /= f;
    var cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2, x = clamp(cx - w / 2, 0, 1 - w), y = clamp(cy - h / 2, 0, 1 - h);
    if (map && h < crop.h * 0.75) y = clamp(crop.y + (crop.h - h) * 0.3, 0, 1 - h);   /* heads are in the upper part */
    var top = map && h < crop.h * 0.75 ? topOf(map, crop) : null, pull = 0.4;
    /* A person or a product before a plain wall, taller than the new picture: from the head down, not the middle of it. */
    if (top && top.y1 - top.y0 > h * 0.8) { y = clamp(top.y0 - h * 0.08, 0, 1 - h); pull = 2.5; }
    if (map && (w < crop.w * 0.97 || h < crop.h * 0.97)) {
      /* Something is cut off: slide the window inside what was shown, to where most of the subject is. */
      var x0 = Math.min(x, crop.x), x1 = Math.max(x, crop.x + crop.w - w), y0 = Math.min(y, crop.y), y1 = Math.max(y, crop.y + crop.h - h), best = -Infinity, N = 12;
      if (w >= crop.w * 0.97) x0 = x1 = x;
      if (h >= crop.h * 0.97) y0 = y1 = y;
      var all = 0; for (var z = 0; z < map.m.length; z++) all += map.m[z];
      var mean = all / map.m.length;
      for (var a = 0; a <= (x1 > x0 ? N : 0); a++) for (var b = 0; b <= (y1 > y0 ? N : 0); b++) {
        var X = x0 + (x1 - x0) * a / N, Y = y0 + (y1 - y0) * b / N, sum = 0;
        var px0 = Math.floor(X * map.w), px1 = Math.min(map.w, Math.ceil((X + w) * map.w)), py0 = Math.floor(Y * map.h), py1 = Math.min(map.h, Math.ceil((Y + h) * map.h));
        for (var q = py0; q < py1; q++) for (var p = px0; p < px1; p++) {
          var dx = Math.abs(((p + 0.5) / map.w - X) / w - 0.5) * 2, dy = Math.abs(((q + 0.5) / map.h - Y) / h - 0.5) * 2;
          sum += map.m[q * map.w + p] * (1.15 - 0.5 * Math.max(dx * dx, dy * dy));
        }
        sum *= Math.max(0, 1 - 0.4 * Math.abs(X - x) / Math.max(w, 0.01) - pull * Math.abs(Y - y) / Math.max(h, 0.01));
        (words || []).forEach(function (t) {   /* nothing busy under the words */
          var wx0 = Math.floor((X + t.x0 * w) * map.w), wx1 = Math.ceil((X + t.x1 * w) * map.w), wy0 = Math.floor((Y + t.y0 * h) * map.h), wy1 = Math.ceil((Y + t.y1 * h) * map.h), bad = 0;
          for (var v = Math.max(0, wy0); v < Math.min(map.h, wy1); v++) for (var u = Math.max(0, wx0); u < Math.min(map.w, wx1); u++) bad += Math.max(0, map.m[v * map.w + u] - mean * 0.5);
          sum -= bad * 1.7;
        });
        if (sum > best) { best = sum; cx = X; cy = Y; }
      }
      x = clamp(cx, 0, 1 - w); y = clamp(cy, 0, 1 - h);
    }
    return { x: r6(x), y: r6(y), w: r6(w), h: r6(h) };
  }

  /* ---------- What is on the page ---------- */
  function boxOf(list) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    list.forEach(function (i) { b.x0 = Math.min(b.x0, i.box.x0); b.y0 = Math.min(b.y0, i.box.y0); b.x1 = Math.max(b.x1, i.box.x1); b.y1 = Math.max(b.y1, i.box.y1); });
    return b;
  }
  function len(b, ax) { return b[ax + '1'] - b[ax + '0']; }
  function area(b) { return Math.max(0, len(b, 'x')) * Math.max(0, len(b, 'y')); }
  function over(a, b) { return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)); }
  var isClear = function (l) { return !!l.cutout; };   /* set for each page() call */
  function boxy(l) { return !(l.rotation % 360) && !(l.type === 'image' && isClear(l)) && ((l.type === 'shape' && (l.shape === 'rectangle' || l.shape === 'rounded-rectangle' || l.shape === 'square')) || (l.type === 'image' && !l.maskPath && (!l.mask || l.mask === 'none' || l.mask === 'rectangle' || l.mask === 'rounded'))); }
  /* Which sides a thing may be stretched along. region: the page, or the panel it lies on. */
  function stretchOf(it, region) {
    var l = it.l, b = it.box, tx = len(region, 'x') * 0.01, ty = len(region, 'y') * 0.01, s = { x: false, y: false };
    /* A drawing from side to side stays that wide, in its own shape. */
    if (l.type === 'svg' && !it.group && !(l.rotation % 360) && b.x0 <= region.x0 + tx && b.x1 >= region.x1 - tx) { s.x = true; return s; }
    if (it.group || !boxy(l)) return s;
    if (it.abut >= 3) { s.x = s.y = true; return s; }
    var L = b.x0 <= region.x0 + tx, R = b.x1 >= region.x1 - tx, T = b.y0 <= region.y0 + ty, B = b.y1 >= region.y1 - ty, fx = len(b, 'x') / len(region, 'x'), fy = len(b, 'y') / len(region, 'y');
    s.x = L && R; s.y = T && B;
    if (((L && R) || (T && B) || ((L || R) && (T || B))) && area(b) >= area(region) * 0.1 && Math.min(fx, fy) >= 0.18) s.x = s.y = true;
    /* A sheet or a frame a little smaller than the page keeps its margin all round. */
    if (fx >= 0.8 && fy >= 0.8 && (l.type !== 'image' || it.kids.length || area(region) > area(b) * 1.6)) s.x = s.y = true;
    /* A photo as wide or as high as the text area may show more or less of itself. */
    if (l.type === 'image' && !it.kids.length && !it.comp.length && !s.x && !s.y && ((fx >= 0.8 && fy >= 0.2) || (fy >= 0.8 && fx >= 0.2))) s.x = s.y = s.pic = true;
    return s;
  }
  function loose(it) { return !it.owned; }   /* small art that goes with another thing is in that thing's `comp` */
  function eachDeep(it, f) { f(it); it.kids.filter(loose).forEach(function (k) { eachDeep(k, f); }); it.comp.forEach(function (k) { eachDeep(k, f); }); if (it.pins) it.pins.forEach(function (k) { eachDeep(k, f); }); }
  function shift(it, dx, dy) { eachDeep(it, function (i) { i.box.x0 += dx; i.box.x1 += dx; i.box.y0 += dy; i.box.y1 += dy; }); }
  function copy(it) { return { l: it.l, z: it.z, box: { x0: it.box.x0, y0: it.box.y0, x1: it.box.x1, y1: it.box.y1 }, kids: it.kids.filter(loose).map(copy), comp: it.comp.map(copy), pins: it.pins && it.pins.map(copy), pin: it.pin, group: it.group, abut: it.abut, foot: it.foot, tw: it.tw, th: it.th, owned: it.owned, out: null }; }
  function hasPic(it) { var p = false; eachDeep(it, function (i) { if (!i.group && i.l.type === 'image') p = true; }); return p; }
  function hasText(it) { var p = false; eachDeep(it, function (i) { if (!i.group && i.l.type === 'text') p = true; }); return p; }
  function soft(it) { return !it.kids.length && !it.group && (it.l.type === 'shape' || it.l.type === 'svg' || it.l.type === 'icon' || it.l.type === 'path'); }

  /* ---------- Rows and columns ---------- */
  function cuts(items, ax, page, least) {
    if (least == null) least = -Infinity;
    var a = ax + '0', b = ax + '1', list = items.slice().sort(function (p, q) { return p.box[a] - q.box[a] || p.box[b] - q.box[b]; }), out = [[list[0]]], end = list[0].box[b], last = len(list[0].box, ax), gap = 0;
    for (var i = 1; i < list.length; i++) {
      var n = list[i], g = n.box[a] - end, tol = Math.min(len(n.box, ax), last) * 0.18;
      if (g >= -Math.min(tol, len(page, ax) * 0.04) && g >= least) { gap = Math.max(gap, g); out.push([n]); last = len(n.box, ax); } else { out[out.length - 1].push(n); last = Math.max(last, len(n.box, ax)); }
      end = Math.max(end, n.box[b]);
    }
    return { groups: out, gap: gap / len(page, ax) };
  }
  function leaf(list, box, region) { return { items: list, box: box, region: region }; }
  function tree(items, box, page, region, want) {   /* want: the way to cut first, when both can be done */
    region = region || box;
    items = items.filter(loose);
    if (items.length < 2) return leaf(items, box, region);
    var y = cuts(items, 'y', page), x = cuts(items, 'x', page), ax = null;
    if (y.groups.length > 1 && x.groups.length > 1) ax = want || (y.gap * len(page, 'y') >= x.gap * len(page, 'x') ? 'y' : 'x');
    else if (y.groups.length > 1) ax = 'y';
    else if (x.groups.length > 1) ax = 'x';
    if (ax === 'x' && x.groups.length > 2 && x.gap > 0) x = cuts(items, 'x', page, x.gap * len(page, 'x') * 0.35);   /* side by side: the wide spaces first */
    if (!ax) {
      /* Nothing to cut between: small art goes with what it lies on, and then it is tried again. */
      var arts = items.filter(soft).sort(function (p, q) { return area(p.box) - area(q.box); });
      for (var i = 0; i < arts.length; i++) {
        var host = null, most = 0;
        items.forEach(function (h) { if (h !== arts[i]) { var o = over(h.box, arts[i].box); if (o > most) { most = o; host = h; } } });
        if (!host) continue;
        arts[i].owned = true;
        host.comp.push(arts[i]);
        return tree(items, box, page, region);
      }
      return apart(items, box, page, region) || leaf(items, box, region);
    }
    var node = { main: ax, box: box, region: region, kids: [] };
    (ax === 'y' ? y : x).groups.forEach(function (g) {
      var t = boxOf(g), nb = ax === 'y' ? { x0: box.x0, x1: box.x1, y0: t.y0, y1: t.y1 } : { x0: t.x0, x1: t.x1, y0: box.y0, y1: box.y1 };
      node.kids.push(tree(g, nb, page, region));
    });
    if (ax === 'y') tables(node, page, region);
    return node;
  }
  /* Words beside or above a picture whose corner reaches between them (a cut-out person): still two things. */
  function apart(items, box, page, region) {
    var p = items.filter(hasPic), t = items.filter(function (i) { return p.indexOf(i) < 0; }), more = true, ex = len(page, 'x') * 0.01, ey = len(page, 'y') * 0.01;
    if (!p.length || !t.some(hasText)) return null;
    while (more) {   /* the shapes behind and beside the picture belong to it */
      var u = boxOf(p); more = false;
      t = t.filter(function (i) {
        if ((!i.group && i.l.type === 'text') || i.box.x1 < u.x0 - ex || i.box.x0 > u.x1 + ex || i.box.y1 < u.y0 - ey || i.box.y0 > u.y1 + ey) return true;
        p.push(i); more = true; return false;
      });
    }
    if (!t.length || t.some(function (a) { return p.some(function (b) { return over(a.box, b.box) > area(a.box) * 0.3; }); })) return null;
    var a = boxOf(t), b = boxOf(p), hit = null;
    [['y', a, b, t, p], ['y', b, a, p, t], ['x', a, b, t, p], ['x', b, a, p, t]].forEach(function (c) {
      var ax = c[0], o = c[1][ax + '1'] - c[2][ax + '0'];
      if (c[1][ax + '0'] >= c[2][ax + '0'] || c[1][ax + '1'] >= c[2][ax + '1'] || o > Math.min(len(a, ax), len(b, ax)) * 0.5) return;
      if (!hit || o < hit.o) hit = { o: o, ax: ax, g: [c[3], c[4]] };
    });
    if (!hit) return null;
    return { main: hit.ax, box: box, region: region, kids: hit.g.map(function (g) {
      var u = boxOf(g), nb = hit.ax === 'y' ? { x0: box.x0, x1: box.x1, y0: u.y0, y1: u.y1 } : { x0: u.x0, x1: u.x1, y0: box.y0, y1: box.y1 };
      return tree(g, nb, page, region);
    }) };
  }
  /* Numbers over their labels, side by side: rows that share their columns are one table, so the columns stay in line. */
  function tables(node, page, region) {
    for (var i = 0; i + 1 < node.kids.length; i++) {
      var a = node.kids[i], b = node.kids[i + 1];
      if (a.main !== 'x' || b.main !== 'x' || a.kids.length !== b.kids.length || b.box.y0 - a.box.y1 > len(page, 'y') * 0.04) continue;
      var both = itemsOf(a).concat(itemsOf(b)), x = cuts(both, 'x', page);
      if (x.groups.length !== a.kids.length || x.groups.some(function (g) { return g.length < 2; })) continue;
      var box = { x0: node.box.x0, x1: node.box.x1, y0: a.box.y0, y1: b.box.y1 };
      node.kids.splice(i, 2, { main: 'x', box: box, region: region, kids: x.groups.map(function (g) { var u = boxOf(g); return tree(g, { x0: u.x0, x1: u.x1, y0: box.y0, y1: box.y1 }, page, region); }) });
      i--;
    }
  }
  function alignOf(list) {
    var t = list.length === 1 && !list[0].group && list[0].l.type === 'text' && !(list[0].l.rotation % 360) && !list[0].l.curve ? list[0].l.align || 'left' : null;
    return t === 'center' || t === 'justify' ? null : t;
  }
  function itemsOf(node) { return node.items ? node.items : node.kids.reduce(function (a, k) { return a.concat(itemsOf(k)); }, []); }

  /* ---------- Fitting: one scale k for all ---------- */
  function Fit(page) {
    var T = Math.min(len(page, 'x'), len(page, 'y')) * 0.04, tol = { x: len(page, 'x') * 0.01, y: len(page, 'y') * 0.01 };
    function gapMin(g, ax) { return g < -tol[ax] || (g < 0) ? g : Math.min(g, T); }
    function subOf(it) { return it.sub || (it.sub = tree(it.kids, it.box, page, it.box)); }
    function st(node) {   /* what a leaf may do, in the box it lies in */
      if (node.st) return node.st;
      var u = boxOf(node.items), s = { x: false, y: false, u: u };
      node.items.forEach(function (it) { var q = stretchOf(it, node.region); it.st = q; AX.forEach(function (ax) { if (q[ax] && len(it.box, ax) >= len(u, ax) * 0.98) s[ax] = true; }); });
      return (node.st = s);
    }
    function weight(node, ax) {
      if (node.items) { var s = st(node); return s[ax] && len(s.u, ax) > len(page, ax) * 0.18 ? len(s.u, ax) * (node.items.some(function (i) { return i.kids.length; }) ? 0.7 : 1.5) : 0; }
      var w = node.kids.map(function (k) { return weight(k, ax); });
      return node.main === ax ? w.reduce(function (a, b) { return a + b; }, 0) : Math.max.apply(null, w);
    }
    function sizeMin(node, k, ax) {
      var s = st(node), n = len(s.u, ax) * k;
      if (!s[ax]) return n;
      var need = 0;
      node.items.forEach(function (it) {
        if (!it.st[ax]) { need = Math.max(need, len(it.box, ax) * k); return; }
        var own = len(it.box, ax) * k * (len(it.box, ax) > len(page, ax) * 0.18 ? (it.l.type === 'image' ? (it.st.pic ? 0.75 : 0.55) : 0.4) : 1);
        need = Math.max(need, own, it.kids.length ? needs(subOf(it), k, ax) : 0);
      });
      return need;
    }
    function gapsOf(node, ax) {
      var a = ax + '0', b = ax + '1', g = [], at = node.box[a];
      node.kids.forEach(function (c) { g.push(c.box[a] - at); at = c.box[b]; });
      g.push(node.box[b] - at);
      return g;
    }
    function needs(node, k, ax) {
      if (node.items) {
        if (!node.items.length) return 0;
        var s = st(node), a = s.u[ax + '0'] - node.box[ax + '0'], b = node.box[ax + '1'] - s.u[ax + '1'];
        return sizeMin(node, k, ax) + (gapMin(a, ax) + gapMin(b, ax)) * k;
      }
      if (node.main !== ax) return Math.max.apply(null, node.kids.map(function (c) { return needs(c, k, ax); }));
      return node.kids.reduce(function (t, c) { return t + needs(c, k, ax); }, 0) + gapsOf(node, ax).reduce(function (t, g) { return t + gapMin(g, ax) * k; }, 0);
    }
    function fits(node, W, H, k) { return needs(node, k, 'x') <= W * 1.0005 && needs(node, k, 'y') <= H * 1.0005; }
    function best(node, W, H, cap) {
      if (fits(node, W, H, cap)) return cap;
      var lo = 0, hi = cap;
      for (var i = 0; i < 16; i++) { var m = (lo + hi) / 2; if (fits(node, W, H, m)) lo = m; else hi = m; }
      return lo;
    }
    /* Room shared out along one side: parts { nat, min, w }. */
    function share(parts, room) {
      var nat = 0, min = 0, w = 0;
      parts.forEach(function (p) { nat += p.nat; min += p.min; w += p.w; });
      if (nat > room) { var t = nat - min > 1e-6 ? clamp((nat - room) / (nat - min), 0, 1) : 0; return parts.map(function (p) { return p.nat - (p.nat - p.min) * t; }); }
      var extra = room - nat;
      if (w <= 0) { var free = parts.filter(function (p) { return p.gap && p.nat > 0; }); if (!free.length) free = [parts[parts.length - 1]]; return parts.map(function (p) { return p.nat + (free.indexOf(p) >= 0 ? extra / free.length : 0); }); }
      return parts.map(function (p) { return p.nat + extra * p.w / w; });
    }
    /* A margin of the old page (box long) on the new one (room long). */
    function margin(g, box, room, k) { return g <= box * 0.01 ? g * k : g <= box * 0.15 ? g * clamp(room / box, k, k * 1.5) : page.spread ? box * 0.15 * clamp(room / box, k, k * 1.5) + (g - box * 0.15) * k : g / box * room; }
    /* A thing n long inside a box: middle stays middle, an edge stays an edge, a margin stays a margin. */
    function along(b0, b1, u0, u1, F0, F1, n, k, align) {
      var box = b1 - b0, a = u0 - b0, b = b1 - u1, room = F1 - F0, tol0 = box * 0.01, p;
      var pinA = a <= tol0 && b > tol0, pinB = b <= tol0 && a > tol0;
      if (align !== 'left' && align !== 'right' && !pinA && !pinB && Math.abs(a - b) <= box * 0.06) return F0 + (room - n) / 2 + (a - b) / 2 * k;
      if (align === 'left' || pinA || (align !== 'right' && !pinB && a < b)) { p = F0 + margin(a, box, room, k); if (b > tol0) p = Math.min(p, Math.max(F1 - n - gapMin(b, 'x') * k, F0 + gapMin(a, 'x') * k)); return p; }
      p = F1 - margin(b, box, room, k) - n; if (a > tol0) p = Math.max(p, Math.min(F0 + gapMin(a, 'x') * k, F1 - n - gapMin(b, 'x') * k));
      return p;
    }
    /* A rule or a mark that starts where the words start stays in line with them. */
    function inLine(list) { return list.length === 1 && soft(list[0]) && (page.starts || []).some(function (v) { return Math.abs(v - list[0].box.x0) <= tol.x; }); }
    /* A picture in the middle with a badge at its side is in the middle, though the two together are not. */
    function middle(node, u) {
      if (node.items.length < 2 || u.x0 <= node.box.x0 + tol.x || u.x1 >= node.box.x1 - tol.x) return false;
      var m = node.items.slice().sort(function (p, q) { return area(q.box) - area(p.box); })[0].box;
      return Math.abs((m.x0 + m.x1) - (node.box.x0 + node.box.x1)) <= len(node.box, 'x') * 0.03 && len(node.box, 'x') > len(u, 'x') * 1.02;
    }
    function rigid(it, ox, oy, nx, ny, k) {   /* it and all on it, the point (ox, oy) of the old page going to (nx, ny) */
      eachDeep(it, function (i) { var b = i.box; i.k = k; i.full = null; i.out = { x0: nx + (b.x0 - ox) * k, y0: ny + (b.y0 - oy) * k, x1: nx + (b.x1 - ox) * k, y1: ny + (b.y1 - oy) * k }; });
    }
    function put(it, R, k, s) {
      if (!s.x && !s.y) { rigid(it, it.box.x0, it.box.y0, R.x0, R.y0, k); return; }
      it.k = k; it.out = R; it.full = { x: s.x, y: s.y };
      if (it.kids.length) place(subOf(it), R, k);
      (it.pins || []).forEach(function (c) {   /* a mark in each corner of a frame */
        var o = {};
        AX.forEach(function (ax) { var q = c.pin[ax]; o[ax] = q.end ? R[ax + '1'] - (q.d + len(c.box, ax)) * k : R[ax + '0'] + q.d * k; });
        rigid(c, c.box.x0, c.box.y0, o.x, o.y, k);
      });
      it.comp.forEach(function (c) {
        var o = {};
        AX.forEach(function (ax) { var t = ((c.box[ax + '0'] + c.box[ax + '1']) / 2 - it.box[ax + '0']) / len(it.box, ax); o[ax] = R[ax + '0'] + t * len(R, ax) - len(c.box, ax) * k / 2; });
        rigid(c, c.box.x0, c.box.y0, o.x, o.y, k);
      });
    }
    /* On a page far wider (or higher) than the design things do not drift apart: they stay a group in the middle. */
    function firmly(node, ax) {   /* something here reaches from side to side */
      if (node.items) return st(node)[ax] && !node.items.every(function (i) { return i.st.pic; });
      return node.kids.some(function (c) { return firmly(c, ax); });
    }
    function hold(node, F, k, ax) {
      if (firmly(node, ax)) return F;
      var most = len(node.box, ax) * k * (page.spread || 1.9), room = len(F, ax), u = boxOf(itemsOf(node)), t = tol[ax];
      if (room <= most || u[ax + '0'] <= node.region[ax + '0'] + t || u[ax + '1'] >= node.region[ax + '1'] - t) return F;
      var o = { x0: F.x0, y0: F.y0, x1: F.x1, y1: F.y1 };
      o[ax + '0'] += (room - most) / 2; o[ax + '1'] -= (room - most) / 2;
      return o;
    }
    function markY(node) { node.heldY = true; if (node.kids) node.kids.forEach(markY); }
    function mark(node) { node.held = true; if (node.kids) node.kids.forEach(mark); }
    function place(node, F, k) {
      if (!node.held && (node.items || node.main === 'x' || !firmly(node, 'x'))) { F = hold(node, F, k, 'x'); mark(node); }
      if (!node.heldY && node.box.y0 <= node.region.y0 && node.box.y1 >= node.region.y1 && !firmly(node, 'y')) { F = hold(node, F, k, 'y'); markY(node); }
      if (node.items) {
        if (!node.items.length) return;
        var s = st(node), u = s.u, U = {};
        AX.forEach(function (ax) {
          var a = ax + '0', b = ax + '1', n = len(u, ax) * k;
          if (s[ax]) { var g = share([{ nat: Math.max(0, margin(u[a] - node.box[a], len(node.box, ax), len(F, ax), k)), min: Math.max(0, gapMin(u[a] - node.box[a], ax)) * k, w: 0 }, { nat: Math.max(n, sizeMin(node, k, ax)), min: sizeMin(node, k, ax), w: 1 }, { nat: Math.max(0, margin(node.box[b] - u[b], len(node.box, ax), len(F, ax), k)), min: Math.max(0, gapMin(node.box[b] - u[b], ax)) * k, w: 0 }], len(F, ax)); U[a] = F[a] + g[0] + Math.min(0, u[a] - node.box[a]) * k; U[b] = F[b] - g[2] - Math.min(0, node.box[b] - u[b]) * k; }
          else if (ax === 'x' && middle(node, u)) { U[a] = (F.x0 + F.x1) / 2 + (u.x0 - (node.box.x0 + node.box.x1) / 2) * k; U[b] = U[a] + n; }
          else { U[a] = along(node.box[a], node.box[b], u[a], u[b], F[a], F[b], n, k, ax === 'x' ? alignOf(node.items) || (inLine(node.items) ? 'left' : null) : null); U[b] = U[a] + n; }
        });
        node.items.forEach(function (it) {
          var R = {}, q = { x: false, y: false };
          AX.forEach(function (ax) {
            var a = ax + '0', b = ax + '1', m = len(it.box, ax);
            if (s[ax] && it.st[ax] && m >= len(u, ax) * 0.98) { R[a] = U[a]; R[b] = U[b]; q[ax] = true; return; }
            var spare = len(u, ax) - m, t = s[ax] && spare > 1e-6 ? (it.box[a] - u[a]) / spare : null;
            R[a] = t == null ? U[a] + (it.box[a] - u[a]) * k : U[a] + t * (len(U, ax) - m * k);
            R[b] = R[a] + m * k;
          });
          if (it.st.pic && q.x && q.y) {   /* a photo in the layout changes its shape by a part only */
            var was = len(it.box, 'x') / len(it.box, 'y'), now = len(R, 'x') / len(R, 'y'), lim = 1.55, cut = now > was * lim ? 'x' : now < was / lim ? 'y' : null;
            if (cut) {
              var n2 = cut === 'x' ? len(R, 'y') * was * lim : len(R, 'x') / was * lim, left = it.box[cut + '0'] - node.box[cut + '0'], right = node.box[cut + '1'] - it.box[cut + '1'], sp = len(R, cut) - n2;
              var f = Math.abs(left - right) <= len(node.box, cut) * 0.06 ? (cut === 'x' && page.left ? 0 : 0.5) : left < right ? 0 : 1;
              R[cut + '0'] += sp * f; R[cut + '1'] = R[cut + '0'] + n2;
            }
          }
          put(it, R, k, q);
        });
        return;
      }
      var ax = node.main, a0 = ax + '0', parts = [], g = gapsOf(node, ax);
      function gp(v, edge) { return { gap: true, nat: v * k, min: gapMin(v, ax) * k, w: v <= tol[ax] ? 0 : edge && v <= len(page, ax) * 0.15 ? v * 0.35 : v <= T * 0.6 ? 0 : Math.max(v * 0.5, v - T) }; }
      /* Along a row the outer margins are the same as those of the things above and below it. */
      var firm = ax === 'x' && g.slice(1, -1).some(function (v) { return v > T; });
      function outer(v, last) { var q = gp(v, true); if ((firm || (ax === 'x' && !last)) && v > tol[ax] && v <= len(node.box, ax) * 0.15) { q.nat = margin(v, len(node.box, ax), len(F, ax), k); q.min = Math.min(q.min, q.nat); q.w = 0; } return q; }
      parts.push(outer(g[0]));
      node.kids.forEach(function (c, i) { var w = weight(c, ax), need = needs(c, k, ax); parts.push({ nat: Math.max(need, len(c.box, ax) * k), min: need, w: w }); parts.push(i === node.kids.length - 1 ? outer(g[i + 1], true) : gp(g[i + 1])); });
      var got = share(parts, len(F, ax)), at = F[a0];
      node.kids.forEach(function (c, i) {
        at += got[i * 2];
        var n = got[i * 2 + 1], R = { x0: F.x0, y0: F.y0, x1: F.x1, y1: F.y1 };
        R[a0] = at; R[ax + '1'] = at + n;
        place(c, R, k);
        at += n;
      });
    }
    return { best: best, place: place, needs: needs, T: T };
  }

  /* ---------- Set another way: a column as columns, a row as a column ---------- */
  function restack(groups, ax, page, target) {   /* groups: [[item]] put one after another along ax; returns the new page box */
    var cr = other(ax), F = Fit(page), M = Math.min(len(page, 'x'), len(page, 'y')) * 0.065, all = 0, total = 0;
    var info = groups.map(function (g) {
      var u = boxOf(g), panel = len(u, ax) >= len(page, ax) * 0.98 && g.every(function (i) { var q = stretchOf(i, page); return q.x && q.y; });
      total += area(u);
      if (!panel) { all = Math.max(all, len(u, cr) + 2 * M); return { g: g, u: u, panel: false, n: len(u, ax) }; }
      var sub = tree(g, u, page, u);
      all = Math.max(all, F.needs(sub, 1, cr));
      return { g: g, u: u, panel: true, sub: sub, n: 0 };
    });
    var ratio = ax === 'x' ? target.w / target.h : target.h / target.w;   /* along : across on the new page */
    if (info.every(function (i) { return i.panel; })) all = Math.max(all, Math.sqrt(total / ratio));
    var at = 0;
    var left = groups.some(function (g) { return g.some(function (i) { return !i.group && i.l.type === 'text' && (i.l.align || 'left') === 'left'; }); });
    info.forEach(function (i, n) {
      var prev = info[n - 1], tc = len(page, cr) * 0.01, touch = i.u[cr + '1'] >= page[cr + '1'] - tc && i.u[cr + '0'] > page[cr + '0'] + tc;
      var end = !i.panel && i.u[ax + '1'] >= page[ax + '1'] - len(page, ax) * 0.01;
      var G = i.panel && (!prev || prev.panel) ? 0 : !prev && !i.panel && i.u[ax + '0'] <= page[ax + '0'] + len(page, ax) * 0.01 ? 0 : M;
      at += G;
      if (i.panel) {
        i.n = Math.max(area(i.u) / all, F.needs(i.sub, 1, ax), all * 0.3);
        var R = {}; R[ax + '0'] = at; R[ax + '1'] = at + i.n; R[cr + '0'] = 0; R[cr + '1'] = all;
        F.place(i.sub, R, 1);
        i.g.filter(loose).forEach(function (it) { eachDeep(it, function (q) { q.box = q.out; q.out = null; q.sub = null; q.full = null; }); });
      } else {
        var free = all - len(i.u, cr), c0 = touch ? free : cr === 'x' && left ? M : free / 2, d = {};
        d[ax] = at - i.u[ax + '0']; d[cr] = c0 - i.u[cr + '0'];
        i.g.forEach(function (it) { shift(it, d.x, d.y); });
      }
      at += i.n;
      if (n === info.length - 1 && !i.panel && !end) at += M;
    });
    var out = { x0: 0, y0: 0, x1: 0, y1: 0 }; out[ax + '1'] = at; out[cr + '1'] = all;
    return out;
  }
  function band(node, page, ax) { return node.items && node.items.length === 1 && len(node.box, ax) < len(page, ax) * 0.18 && stretchOf(node.items[0], page)[other(ax)]; }

  /* All the ways worth trying: [{ items, page, bonus }]. */
  function ways(items, page, W, H) {
    var list = [{ items: items.map(copy), page: page, bonus: 1 }], R = (W / H) / (len(page, 'x') / len(page, 'y'));
    if (R < 1.3 && R > 1 / 1.3) return list;
    /* Inside a sheet or a frame that fills the page, it is what lies on the sheet that is set again. */
    function inner(its) {
      var chain = [], cur = its, box = page;
      for (;;) {
        var t = tree(cur, box, page, null, want), only = t.items && t.items.length === 1 && t.items[0], s = only && stretchOf(only, box);
        if (!only || !s.x || !s.y || !only.kids.length || area(only.box) < area(box) * 0.6) return { chain: chain, items: cur, box: box, node: t };
        chain.push(only); box = only.box; cur = only.kids;
      }
    }
    var big = 0;
    items.forEach(function (it) { eachDeep(it, function (q) { if (!q.group && q.l.type === 'text') big = Math.max(big, q.l.size || 0); }); });
    /* Every part needs something to look at (a picture or large words), a headline is not cut in two, and the widest space is
       the best place to cut. */
    function heavy(it) { var h = false; eachDeep(it, function (q) { if (!q.group && (q.l.type === 'image' || (q.l.type === 'text' && (q.l.size || 0) >= big * 0.42))) h = true; }); return h; }
    function sense(groups, m) {
      var f = 1, a = m + '0', b = m + '1', most = 0, gaps = [];
      groups.forEach(function (g, i) {
        if (m === 'y' && !g.some(function (k) { return itemsOf(k).some(heavy); })) f *= 0.72;
        g.forEach(function (k, q) { if (q) most = Math.max(most, k.box[a] - g[q - 1].box[b]); });
        if (!i) return;
        var p = groups[i - 1][groups[i - 1].length - 1], n = g[0], gap = n.box[a] - p.box[b], tp = itemsOf(p), tn = itemsOf(n);
        gaps.push(gap); most = Math.max(most, gap);
        if (gap >= 0 && gap < Math.max(len(page, m) * 0.05, big * 0.5) && !tp.some(hasPic) && !tn.some(hasPic) && tp.some(heavy) && tn.some(heavy)) f *= 0.55;
      });
      gaps.forEach(function (g) { f *= 0.9 + 0.1 * clamp(g / Math.max(1, most), 0, 1); });
      return f;
    }
    var worth = 1;
    function add(make, bonus) {
      worth = 1;
      var its = items.map(copy), c = inner(its), nb = make(c);
      if (!nb) return;
      var W0 = { x0: 0, y0: 0, x1: len(nb, 'x'), y1: len(nb, 'y') }, box = page, pads = [];
      c.chain.forEach(function (s) { pads.push([s.box.x0 - box.x0, s.box.y0 - box.y0, box.x1 - s.box.x1, box.y1 - s.box.y1]); box = s.box; });
      for (var i = c.chain.length - 1; i >= 0; i--) {
        var s = c.chain[i], p = pads[i];
        var ox = s.box.x0, oy = s.box.y0;
        s.box = W0;
        s.comp.forEach(function (q) { shift(q, W0.x0 - ox, W0.y0 - oy); });
        shift(s, p[0], p[1]);
        W0 = { x0: 0, y0: 0, x1: s.box.x1 + p[2], y1: s.box.y1 + p[3] };
      }
      W0.spread = 1.4;
      list.push({ items: its, page: W0, bonus: bonus * worth });
    }
    var want = R > 1 ? 'y' : 'x';
    var probe = inner(items.map(copy)).node, n = probe.kids ? probe.kids.length : 0, target = { w: W, h: H };
    /* The groups of a node, joined at the given places; bands at the top and the bottom stay where they are. */
    function split(c, ax, assign) {
      var kids = c.node.kids, m = c.node.main, a = m + '0', b = m + '1', head = [], foot = [], mid = kids.slice();
      if (ax !== m) { while (mid.length > 1 && band(mid[0], c.box, m)) head.push(mid.shift()); while (mid.length > 1 && band(mid[mid.length - 1], c.box, m)) foot.unshift(mid.pop()); }
      var groups = assign(mid);
      if (!groups || groups.length < 2 || groups.some(function (g) { return !g.length; })) return null;
      worth = sense(groups, m);
      var hs = head.map(function (k) { return itemsOf(k)[0]; }), fs = foot.map(function (k) { return itemsOf(k)[0]; });
      var nb = restack(groups.map(function (g) { return g.reduce(function (t, k) { return t.concat(itemsOf(k)); }, []); }), ax, c.box, target), cr = other(m), top = 0;
      function strip(it, at) { var d = {}, n0 = len(it.box, m); d[m] = at - it.box[a]; d[cr] = (len(nb, cr) - len(it.box, cr)) / 2 - it.box[cr + '0']; it.kids.filter(loose).forEach(function (q) { shift(q, d.x, d.y); }); it.comp.concat(it.pins || []).forEach(function (q) { shift(q, d.x, d.y); }); it.box[a] = at; it.box[b] = at + n0; it.box[cr + '0'] = 0; it.box[cr + '1'] = len(nb, cr); return n0; }
      hs.forEach(function (it) { top += strip(it, top); });
      if (top) groups.forEach(function (g) { g.forEach(function (k) { itemsOf(k).forEach(function (it) { var d = { x: 0, y: 0 }; d[m] = top; shift(it, d.x, d.y); }); }); });
      nb[b] += top;
      fs.forEach(function (it) { nb[b] += strip(it, nb[b]); });
      return nb;
    }
    function pic(k) { return itemsOf(k).some(hasPic); }
    if (n > 1 && R > 1 && probe.main === 'y') {
      for (var i = 1; i < n; i++) (function (i) { add(function (c) { return split(c, 'x', function (mid) { return i < mid.length ? [mid.slice(0, i), mid.slice(i)] : null; }); }, 0.84); })(i);
      /* The words on one side, the pictures on the other. */
      add(function (c) { return split(c, 'x', function (mid) { var p = mid.filter(pic), t = mid.filter(function (k) { return !pic(k); }); return p.length && t.length ? (pic(mid[0]) ? [p, t] : [t, p]) : null; }); }, 0.95);
      if (R > 2 && n > 2 && n < 9) for (i = 1; i < n - 1; i++) for (var j = i + 1; j < n; j++) (function (i, j) { add(function (c) { return split(c, 'x', function (mid) { return j < mid.length ? [mid.slice(0, i), mid.slice(i, j), mid.slice(j)] : null; }); }, 0.76); })(i, j);
    }
    if (n > 1 && R < 1 && probe.main === 'x') add(function (c) { return split(c, 'y', function (mid) { return mid.map(function (k) { return [k]; }); }); }, R < 0.6 ? 1.05 : 0.86);
    if (n > 1 && R < 1 && probe.main === 'y') probe.kids.forEach(function (row, i) {
      if (row.main !== 'x' || row.kids.length > 5) return;
      add(function (c) {   /* one row of a column set as a column of its own */
        var node = c.node.kids[i], old = boxOf(itemsOf(node)), its = itemsOf(node);
        var nb = restack(node.kids.map(itemsOf), 'y', c.box, target), u = boxOf(its), d = len(u, 'y') - len(old, 'y');
        its.forEach(function (it) { shift(it, 0, old.y0 - u.y0); });
        c.node.kids.forEach(function (k, q) { if (q > i) itemsOf(k).forEach(function (it) { shift(it, 0, d); }); });
        var w = len(nb, 'x'), dx = c.box.x0 + (len(c.box, 'x') - w) / 2;
        if (!its.some(function (it) { return !it.group && it.l.type === 'text' && (it.l.align || 'left') === 'left'; })) its.forEach(function (it) { shift(it, dx, 0); });
        return { x0: 0, y0: 0, x1: len(c.box, 'x'), y1: len(c.box, 'y') + d };
      }, 0.88);
    });
    /* Long words on a page that is wider now: fewer, longer lines. */
    if (R > 1) (function () {
      var its = items.map(copy), wide = len(page, 'x') * R, any = false, c = tree(its, page, page);
      if (c.main !== 'y') return;
      var up = 0;
      c.kids.forEach(function (k) {
        var it = k.items && k.items.length === 1 && k.items[0], d = 0;
        itemsOf(k).forEach(function (q) { shift(q, 0, -up); });
        if (it && !it.group && !it.kids.length && !it.comp.length && plainText(it.l)) {
          var l = it.l, m = lines(l, l.w);
          if (m.n > 1) {
            var nw = Math.min(l.w * Math.min(R, 2.2), wide * 0.86), m2 = lines(l, nw);
            if (m2.n < m.n) { d = (m.n - m2.n) * l.size * (l.lineHeight || 1.2); it.tw = nw; it.th = Math.max(l.h - d, m2.n * l.size * (l.lineHeight || 1.2)); var cx = (it.box.x0 + it.box.x1) / 2; it.box.x1 = it.box.x0 + Math.max(m2.w, 1); if (l.align === 'center') { var hw = m2.w / 2; it.box.x0 = cx - hw; it.box.x1 = cx + hw; } else if (l.align === 'right') { it.box.x0 = l.x + l.w - m2.w; it.box.x1 = l.x + l.w; } it.box.y1 -= d; any = true; }
          }
        }
        up += d;
      });
      if (!any) return;
      var add2 = wide - len(page, 'x');
      its.forEach(function (it) { var b = it.box, cx = (b.x0 + b.x1) / 2 - page.x0, w = len(page, 'x'), s = stretchOf(it, page); if (s.x && b.x0 <= page.x0 + w * 0.01) { it.box.x1 += add2; return; } if (Math.abs(cx - w / 2) < w * 0.06) shift(it, add2 / 2, 0); else if (b.x0 - page.x0 > page.x1 - b.x1) shift(it, add2, 0); });
      list.push({ items: its, page: { x0: 0, y0: 0, x1: wide, y1: len(page, 'y') - up }, bonus: 0.96 });
    })();
    return list;
  }

  /* ---------- A photo page whose subject would be lost ---------- */
  function shown(sub, c, part) {   /* how much of the subject (or of its upper part) the crop c shows */
    var n = 0, all = 0, on = sub.on, map = sub.map, end = part ? (sub.y0 + (sub.y1 - sub.y0) * part) * map.h - sub.Y : sub.h;
    for (var y = 0; y < end; y++) for (var x = 0; x < sub.w; x++) if (on[y * sub.w + x]) { all++; var X = (sub.X + x + 0.5) / map.w, Y = (sub.Y + y + 0.5) / map.h; if (X >= c.x && X <= c.x + c.w && Y >= c.y && Y <= c.y + c.h) n++; }
    return n / Math.max(1, all);
  }
  function under(sub, c, R, b) {   /* the share of the box b (page) that lies on the subject, the crop c being shown in R */
    var n = 0, map = sub.map, N = 12, M = 6;
    for (var j = 0; j < M; j++) for (var i = 0; i < N; i++) {
      var X = c.x + (b.x0 + (b.x1 - b.x0) * (i + 0.5) / N - R.x0) / len(R, 'x') * c.w, Y = c.y + (b.y0 + (b.y1 - b.y0) * (j + 0.5) / M - R.y0) / len(R, 'y') * c.h;
      var x = Math.floor(X * map.w) - sub.X, y = Math.floor(Y * map.h) - sub.Y;
      if (X >= c.x && X <= c.x + c.w && Y >= c.y && Y <= c.y + c.h && x >= 0 && y >= 0 && x < sub.w && y < sub.h && sub.on[y * sub.w + x]) n++;
    }
    return n / (N * M);
  }
  /* The pieces that carry a photo's background on to the page's edges: the same photo, mirrored, under these names. */
  var SIDES = { x: ['Background left', 'Background right'], y: ['Background above', 'Background below'] };
  function sidesOf(layers, l) {
    return l && l.type === 'image' && l.src ? layers.filter(function (q) { return q !== l && q.type === 'image' && q.src === l.src && (q.flipX || q.flipY) && SIDES[q.flipX ? 'x' : 'y'].indexOf(q.name) >= 0; }) : [];
  }
  /* A page that was laid out that way, about to be laid out again: the photo covers it first, as it did. */
  function joined(src, opts) {
    var ls = src.layers || [], s0 = ls.filter(function (q) { return q.type === 'image' && (q.flipX || q.flipY) && SIDES[q.flipX ? 'x' : 'y'].indexOf(q.name) >= 0; });
    if (!s0.length) return src;
    var i = ls.map(function (q) { return s0.indexOf(q) < 0 && sidesOf(ls, q).length > 0; }).indexOf(true), n = i >= 0 && opts.natural && opts.natural(ls[i]);
    if (!n) return src;
    var gone = sidesOf(ls, ls[i]).map(function (q) { return ls.indexOf(q); }), d = clone(src), l = d.layers[i], W = src.width || 1080, H = src.height || 1080;
    l.x = 0; l.y = 0; l.w = W; l.h = H; l.crop = recrop(null, n.w, n.h, W, H, opts.look && opts.look(ls[i]));
    d.layers = d.layers.filter(function (q, z) { return gone.indexOf(z) < 0; });
    return d;
  }
  /* a: the page as laid out. Returns it, or the page with the photo shown another way.
     1. The same crop size, moved.  2. The whole first view, its background carried on at the sides.  3. The subject on one
     side, the words on the other; the background carried on, or a panel in the photo's own colour if it is busy. */
  function keepSubject(src, a, W, H, opts, it) {
    var i = src.layers.indexOf(it.l0), l0 = it.l0, l = a.layers[i], n = opts.natural && opts.natural(l0), map = opts.look && opts.look(l0), w0 = src.width || 1080, h0 = src.height || 1080;
    if (i < 0 || !n || !map || !map.px || (l0.rotation % 360) || l0.flipX || l0.flipY || (l0.adjust && l0.adjust.blur > 5)) return a;   /* a blurred photo is a backdrop */
    var c0 = (opts.photo && opts.photo.id === l0.id && opts.photo.crop) || l0.crop || recrop(null, n.w, n.h, l0.w, l0.h), sub = subject(map, c0);
    if (!sub || !sub.sure || !l.crop) return a;
    sub.map = map;
    var page0 = { x0: l0.x, y0: l0.y, x1: l0.x + l0.w, y1: l0.y + l0.h }, full = { x0: 0, y0: 0, x1: W, y1: H }, idx = [], flow = [], shades = [], ok = true;
    /* Do the words stand on a box or a picture of their own? */
    function on(z, b, solid) { return src.layers.some(function (h, hz) { return hz < z && hz !== i && !(solid && shades.indexOf(hz) >= 0) && h.type !== 'text' && h.type !== 'group' && num(h.w) && area(inkOf(h)) < w0 * h0 * 0.9 && over(inkOf(h), b) > area(b) * 0.86; }); }
    src.layers.forEach(function (q, z) {
      if (z === i || q.type === 'group' || !num(q.x) || !num(q.y) || !num(q.w) || !num(q.h) || q.hidden) return;
      var b = inkOf(q), cov = q.type === 'adjust' || (q.type !== 'text' && b.x0 <= w0 * 0.02 && b.y0 <= h0 * 0.02 && b.x1 >= w0 * 0.98 && b.y1 >= h0 * 0.98);
      if (cov) return;
      /* a soft shade along an edge, there for the words, stays on its edge */
      if (q.type === 'shape' && len(b, 'x') >= w0 * 0.98 && q.fill && [].concat(q.fill.colors || [], (q.fill.stops || []).map(function (t) { return t.color; })).some(function (t) { return t === 'transparent' || /^rgba\(.*,\s*0?\.?0*\)$/.test(t || ''); })) { shades.push(z); return; }
      flow.push(z);
      if (q.type === 'text') idx.push({ z: z, was: under(sub, c0, page0, b), bare: !on(z, b, true), hosted: on(z, b) });
      else if (b.x0 <= w0 * 0.005 || b.y0 <= h0 * 0.005 || b.x1 >= w0 * 0.995 || b.y1 >= h0 * 0.995) ok = false;   /* bands and edge art have their own places */
    });
    function worse(d, c, R) {   /* the word that lies more on the subject than it did */
      var m = 0; idx.forEach(function (t) { if (!t.hosted) m = Math.max(m, under(sub, c, R, inkOf(d.layers[t.z])) - t.was); }); return m;
    }
    var kept = shown(sub, l.crop), bad = worse(a, l.crop, full);
    if (opts.debug) opts.debug('photo: kept ' + kept.toFixed(2) + ' words+' + bad.toFixed(2) + (ok ? '' : ' edgeart') + ' top25 ' + shown(sub, l.crop, 0.25).toFixed(2) + ' top40 ' + shown(sub, l.crop, 0.4).toFixed(2) + ' col ' + sub.colours + ' parts ' + sub.parts + ' f/m/b ' + [sub.stats.fill, sub.stats.mid, sub.stats.busy].map(function (v) { return v.toFixed(2); }) + ' touch ' + [sub.x0 <= c0.x + 0.03, sub.x1 >= c0.x + c0.w - 0.03, sub.y0 <= c0.y + 0.03, sub.y1 >= c0.y + c0.h - 0.03].map(Number).join(''));
    if (kept >= 0.6 && (bad <= 0.3 || sub.colours > 12)) return a;   /* before a busy wall it is not certain enough what the words lie on */
    /* A person who already runs out of the picture, shown from the head down with nothing new on them: a good crop as it is. */
    var L1 = sub.x0 <= c0.x + 0.03, R1 = sub.x1 >= c0.x + c0.w - 0.03, B1 = sub.y1 >= c0.y + c0.h - 0.03;
    if (L1 && R1 && sub.stats.fill < 0.34 && sub.colours > 9) return a;   /* bits of a place, not a thing */
    if (kept >= 0.3 && bad <= 0.3 && (L1 || R1 || B1) && shown(sub, l.crop, 0.25) >= 0.45 && shown(sub, l.crop, 0.4) >= 0.55) return a;
    /* 1 */
    var c = l.crop, pick = null, N = 16;
    for (var p = 0; p <= N; p++) for (var q = 0; q <= N; q++) {
      var t = { x: c0.x + (c0.w - c.w) * p / N, y: c0.y + (c0.h - c.h) * q / N, w: c.w, h: c.h };
      if (t.x < -1e-6 || t.y < -1e-6 || t.x + t.w > 1 + 1e-6 || t.y + t.h > 1 + 1e-6) continue;
      var kp = shown(sub, t);
      if (kp < Math.max(0.8, kept - 0.02)) continue;
      var wo = worse(a, t, full), sc = kp - wo * 3 - 0.3 * (Math.abs(t.x - c.x) + Math.abs(t.y - c.y));
      if (wo <= 0.02 && (!pick || sc > pick.sc)) pick = { sc: sc, c: t };
    }
    if (pick) { l.crop = { x: r6(clamp(pick.c.x, 0, 1 - c.w)), y: r6(clamp(pick.c.y, 0, 1 - c.h)), w: c.w, h: c.h }; if (opts.debug) opts.debug('photo: moved'); return a; }
    /* The photo is laid along the long side of the new page: ax. */
    var ax = W / H > (c0.w * n.w) / (c0.h * n.h) ? 'x' : 'y', cr = other(ax), D = { x: W, y: H }, dim = { x: 'w', y: 'h' }, A = dim[ax], C = dim[cr], P = { x: n.w, y: n.h };
    /* A strip beside the subject, from -> to (0 to 1 of the photo along ax): is it quiet, so that it can go on? */
    var uneven = 0, rough = 0;   /* along the strip, and from line to line */
    function quiet(from, to, v0, v1, times) {
      var a0 = Math.round(from * map[A]), a1 = Math.round(to * map[A]), b0 = Math.round(v0 * map[C]), b1 = Math.round(v1 * map[C]), e = 0, dv = 0, nn = 0, ro = 0, was = null;
      if (a1 - a0 < 1) return false;
      for (var b = b0; b < b1; b++) {
        var s = [0, 0, 0], u, k, j;
        for (u = a0; u < a1; u++) { j = ax === 'x' ? b * map.w + u : u * map.w + b; e += map.m[j]; nn++; for (k = 0; k < 3; k++) s[k] += map.px[j * 4 + k]; }
        s = s.map(function (v) { return v / (a1 - a0); });
        if (was) ro += (Math.abs(s[0] - was[0]) + Math.abs(s[1] - was[1]) + Math.abs(s[2] - was[2])) / 3;
        was = s;
        for (u = a0; u < a1; u++) { j = ax === 'x' ? b * map.w + u : u * map.w + b; for (k = 0; k < 3; k++) dv += Math.abs(map.px[j * 4 + k] - s[k]) / 3; }
      }
      e /= Math.max(1, nn); dv /= Math.max(1, nn); uneven = dv; rough = ro / Math.max(1, b1 - b0 - 1);
      if (opts.debug) opts.debug('photo: strip ' + (a1 - a0) + ' wide, busy ' + e.toFixed(3) + ', uneven ' + dv.toFixed(1) + ', rough ' + rough.toFixed(2) + ', ' + times.toFixed(1) + ' times');
      if (times > 1.6 && rough > 2.6) return false;   /* clouds, leaves: drawn out they would be streaks */
      return e < 0.1 && (times <= 1.05 ? dv < 30 : dv * Math.min(times, 6) < 40);
    }
    /* A template's photo trimmed evenly to the page has more of itself to show; a crop a person made is kept. */
    var ext = clone(c0); if (Math.abs(c0[ax] + c0[A] / 2 - 0.5) < 0.01 && c0[C] >= 0.99) { ext[ax] = 0; ext[A] = 1; }
    var sb = { x0: sub.x0, x1: sub.x1, y0: sub.y0, y1: sub.y1 };
    /* Where the photo goes: z page units a photo pixel, at: the page place of the photo's start along ax, v0: the first row shown. */
    function plan(z, at, v0) {
      var o = { z: z, layers: [], ok: true }, s0 = at, s1 = at + ext[A] * P[ax] * z, vis0 = Math.max(0, s0), vis1 = Math.min(D[ax], s1), vh = D[cr] / (P[cr] * z);
      function mk(a0, a1, f0, f1, flip, name) { var L = { crop: {}, flip: flip, name: name }; L[ax] = a0; L[A] = a1 - a0; L[cr] = 0; L[C] = D[cr]; L.crop[ax] = f0; L.crop[A] = f1 - f0; L.crop[cr] = v0; L.crop[C] = Math.min(vh, 1 - v0); return L; }
      function f(v) { return ext[ax] + (v - s0) / (P[ax] * z); }
      o.photo = mk(vis0, vis1, f(vis0), f(vis1));
      [[s0, 0], [D[ax] - s1, 1]].forEach(function (g) {
        if (g[0] <= 0.5) return;
        var free = (g[1] ? ext[ax] + ext[A] - sb[ax + '1'] : sb[ax + '0'] - ext[ax]) - 0.015, need = g[0] / (P[ax] * z), use = Math.min(free, need), e0 = g[1] ? ext[ax] + ext[A] - use : ext[ax];
        if (free < 0.012) { o.ok = false; o[g[1] ? 'end' : 'start'] = true; return; }
        /* Longer than what there is: only the outer, even part of it is drawn out, so nothing is seen twice. */
        var even = null, px1 = 1.01 / map[A];
        for (var u = use; need / use > 1.05 && u * map[A] >= 3; u *= 0.75) { var t = g[1] ? ext[ax] + ext[A] - u : ext[ax]; if (quiet(t, t + u, v0, v0 + vh, need / u) && uneven < 1.2) { even = u; break; } }
        if (even) use = even; else if (need / use > 2 && use * map[A] < 2.9) { o.ok = false; o[g[1] ? 'end' : 'start'] = true; return; }
        e0 = g[1] ? ext[ax] + ext[A] - use : ext[ax];
        if (!quiet(e0, e0 + Math.max(use, px1), v0, v0 + vh, need / use)) { o.ok = false; o[g[1] ? 'end' : 'start'] = true; return; }
        o.layers.push(g[1] ? mk(s1 - 1, D[ax], e0, e0 + use, true, SIDES[ax][1]) : mk(0, s0 + 1, e0, e0 + use, true, SIDES[ax][0]));
      });
      return o;
    }
    function build(d, pl) {
      var ph = d.layers[i], more = pl.layers.map(function (L, k) {
        var m = clone(ph); m.id = (String(ph.id).slice(0, 38) + '-side' + (k + 1)); m.name = L.name; delete m.slot; m[ax === 'x' ? 'flipX' : 'flipY'] = true;
        m.x = r3(L.x); m.y = r3(L.y); m.w = r3(L.w); m.h = r3(L.h); m.crop = { x: r6(L.crop.x), y: r6(L.crop.y), w: r6(L.crop.w), h: r6(L.crop.h) };
        return m;
      }), L = pl.photo;
      ph.x = r3(L.x); ph.y = r3(L.y); ph.w = r3(L.w); ph.h = r3(L.h); ph.crop = { x: r6(L.crop.x), y: r6(L.crop.y), w: r6(L.crop.w), h: r6(L.crop.h) };
      shades.forEach(function (z) { var q = src.layers[z], m = d.layers[z]; m.x = r3(q.x * W / w0); m.w = r3(q.w * W / w0); m.y = r3(q.y * H / h0); m.h = r3(q.h * H / h0); });   /* a shade runs along the whole edge */
      if (pl.fill) d.background = { type: 'color', color: pl.fill };
      Array.prototype.splice.apply(d.layers, [i, 0].concat(more));
      groupsFit(d);
      return d;
    }
    function rectOf(L) { return { x0: L.x, y0: L.y, x1: L.x + L.w, y1: L.y + L.h }; }
    /* 2 */
    var z1 = D[cr] / (c0[C] * P[cr]), change = D[ax] / (c0[A] * P[ax] * z1), pl;
    if (change < 1.7) {
      pl = plan(z1, (D[ax] - ext[A] * P[ax] * z1) / 2, c0[cr]);
      if (pl.ok && worse(a, pl.photo.crop, rectOf(pl.photo)) <= 0.12) { if (opts.debug) opts.debug('photo: whole view'); return build(a, pl); }
    }
    /* 3 */
    if (!ok || !flow.length || (ax === 'y' && (L1 || R1))) return a;   /* on a tall page only a thing that stands free in its photo */
    var most = ax === 'x' ? 0.54 : 0.5, S = { x: sb.x1 - sb.x0, y: sb.y1 - sb.y0 }, pad = Math.min(W, H) * 0.07;
    var z = Math.min(D[cr] * 0.84 / (S[cr] * P[cr]), D[ax] * most / (S[ax] * P[ax])); z = Math.max(z, z1);
    function from(v) { return S[cr] > v ? sb[cr + '0'] - v * 0.05 : (sb[cr + '0'] + sb[cr + '1']) / 2 - v / 2; }   /* all of it, or from the head down */
    var vh = D[cr] / (P[cr] * z), cut1 = sb[cr + '1'] >= c0[cr] + c0[C] - 0.03, v0 = cut1 ? c0[cr] + c0[C] - vh : clamp(from(vh), c0[cr], c0[cr] + c0[C] - vh);
    /* The words go where they were, seen from the subject. */
    var wx = 0, wa = 0; idx.forEach(function (t) { var b = inkOf(src.layers[t.z]), q = Math.max(1, area(b)); wa += q; wx += q * (b[ax + '0'] + b[ax + '1']) / 2; });
    var sc0 = page0[ax + '0'] + ((sb[ax + '0'] + sb[ax + '1']) / 2 - c0[ax]) / c0[A] * len(page0, ax), first = !wa || wx / wa <= sc0 + len(page0, ax) * 0.04, len1 = ext[A] * P[ax] * z, s0 = (sb[ax + '0'] - ext[ax]) * P[ax] * z, s1 = (sb[ax + '1'] - ext[ax]) * P[ax] * z, at, best = null;
    if (first) { at = D[ax] - pad * 1.4 - s1; pl = plan(z, at, v0); if (!pl.ok && pl.end) { at = D[ax] - len1; pl = plan(z, at, v0); } if (at + len1 > D[ax] && at + len1 - D[ax] < pad) { at = D[ax] - len1; pl = plan(z, at, v0); } }
    else { at = pad * 1.4 - s0; pl = plan(z, at, v0); if (!pl.ok && pl.start) { at = 0; pl = plan(z, at, v0); } if (at < 0 && -at < pad) { at = 0; pl = plan(z, at, v0); } }
    var room = { x0: 0, y0: 0, x1: W, y1: H };
    if (pl.ok) { if (first) room[ax + '1'] = at + s0 - pad * 0.3; else room[ax + '0'] = at + s1 + pad * 0.3; best = 'side'; }
    else {
      if (kept >= 0.6 && bad <= 0.4) return a;
      /* a panel in the colour the words were set on */
      var tone = {}, inks = [];
      idx.forEach(function (t) {
        var q = src.layers[t.z], b = inkOf(q), col = /^#([0-9a-f]{6})/i.exec(typeof q.color === 'string' ? q.color : '');
        if (t.bare && !(q.background && q.background.color)) inks.push(col ? [0, 2, 4].map(function (k) { return parseInt(col[1].substr(k, 2), 16); }) : [255, 255, 255]);
        for (var u = 0; u < 60; u++) {
          var X = c0.x + (b.x0 + (b.x1 - b.x0) * ((u % 12) + 0.5) / 12 - page0.x0) / len(page0, 'x') * c0.w, Y = c0.y + (b.y0 + (b.y1 - b.y0) * (Math.floor(u / 12) + 0.5) / 5 - page0.y0) / len(page0, 'y') * c0.h;
          add(clamp(Math.floor(X * map.w), 0, map.w - 1), clamp(Math.floor(Y * map.h), 0, map.h - 1), 2);
        }
      });
      function add(x, y, n) { var j = (y * map.w + x) * 4, key = [0, 1, 2].map(function (k) { return Math.round(map.px[j + k] / 36); }).join(), v = tone[key] || (tone[key] = [0, 0, 0, 0]); v[0] += map.px[j] * n; v[1] += map.px[j + 1] * n; v[2] += map.px[j + 2] * n; v[3] += n; }
      for (var gy = sub.Y; gy < sub.Y + sub.h; gy += 2) for (var gx = sub.X; gx < sub.X + sub.w; gx += 2) if (!sub.on[(gy - sub.Y) * sub.w + gx - sub.X]) add(gx, gy, 0.5);
      function lum(c) { return [0.2126, 0.7152, 0.0722].reduce(function (t, w, k) { var v = c[k] / 255; return t + w * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }, 0); }
      var rgb = null, most2 = 0;
      Object.keys(tone).forEach(function (k) {
        var v = tone[k], c = [v[0] / v[3], v[1] / v[3], v[2] / v[3]], b1 = lum(c), con = inks.reduce(function (low, k) { var a1 = lum(k); return Math.min(low, (Math.max(a1, b1) + 0.05) / (Math.min(a1, b1) + 0.05)); }, 21), mx = Math.max.apply(null, c), mn = Math.min.apply(null, c), sc = v[3] * clamp(con / 4, 0.02, 1) * (0.5 + 1.2 * (mx - mn) / 255);
        if (con >= 2.1 && sc > most2) { most2 = sc; rgb = c; }
      });
      if (!rgb) return a;
      var len2 = clamp(c0[A] * P[ax] * z1, D[ax] * 0.2, D[ax] * 0.56);
      if (S[cr] < c0[C] * 0.8) len2 = Math.max(len2, Math.min(D[ax] * 0.46, c0[A] * P[ax] * Math.min(D[cr] * 0.9 / (S[cr] * P[cr]), z1 * 1.8)));
      var za = Math.max(z1, len2 / (c0[A] * P[ax])), vh2 = D[cr] / (P[cr] * za), v2 = clamp(from(vh2), c0[cr], c0[cr] + c0[C] - vh2), wide = Math.min(c0[A], len2 / (P[ax] * za)), a2 = clamp((sb[ax + '0'] + sb[ax + '1']) / 2 - wide / 2, c0[ax], c0[ax] + c0[A] - wide), L = { crop: {} };
      L[ax] = first ? D[ax] - len2 : 0; L[A] = len2; L[cr] = 0; L[C] = D[cr]; L.crop[ax] = a2; L.crop[A] = wide; L.crop[cr] = v2; L.crop[C] = vh2;
      pl = { photo: L, layers: [], fill: '#' + rgb.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join('') };
      if (first) room[ax + '1'] = D[ax] - len2; else room[ax + '0'] = len2;
      best = 'panel';
    }
    if (shown(sub, pl.photo.crop) < Math.max(0.6, kept)) { if (opts.debug) opts.debug('photo: no better, ' + best + ' ' + shown(sub, pl.photo.crop).toFixed(2)); return a; }
    if (len(room, 'x') < W * 0.25 || len(room, 'y') < H * 0.25) return a;
    /* Bent words reach out of their box. */
    if (ax === 'x' && idx.some(function (t) { var f = src.layers[t.z].tfx; return f && (f.warp || f.echo); })) { room.y0 = H * 0.07; room.y1 = H * 0.97; }
    var part = clone(src); part.layers = flow.map(function (z) { return clone(src.layers[z]); });
    var o2 = Object.assign({}, opts, { moved: true, photo: null, debug: null }), laid = page(part, len(room, 'x'), len(room, 'y'), o2), d = clone(a);
    flow.forEach(function (z, k) { var m = laid.layers[k]; m.x = r3(m.x + room.x0); m.y = r3(m.y + room.y0); d.layers[z] = m; });
    if (worse(d, pl.photo.crop, rectOf(pl.photo)) > 0.3) return a;
    function big(q) { return idx.reduce(function (m, t) { return Math.max(m, num(q.layers[t.z].size) ? q.layers[t.z].size : 0); }, 0); }
    if (big(d) < big(a) * 0.55) { if (opts.debug) opts.debug('photo: the words would be too small'); return a; }
    if (opts.debug) opts.debug('photo: ' + best + ' ' + JSON.stringify(room));
    return build(d, pl);
  }

  /* ---------- The page ---------- */
  function page(src, W, H, opts) {
    if (opts && opts.look) src = joined(src, opts);
    var d = page1(src, W, H, opts), w0 = src.width || 1080, h0 = src.height || 1080, sx = W / w0, sy = H / h0;
    if (!opts || !opts.look || opts.moved || Math.abs(sx / sy - 1) < 0.05) return d;
    var ph = (d.layers || []).length === (src.layers || []).length && (src.layers || []).filter(function (l) { return l.type === 'image' && num(l.x) && num(l.w) && num(l.y) && num(l.h) && !l.hidden && l.x <= w0 * 0.02 && l.y <= h0 * 0.02 && l.x + l.w >= w0 * 0.98 && l.y + l.h >= h0 * 0.98; });
    if (!ph || ph.length !== 1) return d;
    return keepSubject(src, d, Math.round(W), Math.round(H), opts, { l0: ph[0] });
  }
  function page1(src, W, H, opts) {
    opts = opts || {};
    isClear = function (l) { var m = !l.cutout && opts.look && l.type === 'image' && opts.look(l); return !!(l.cutout || (m && m.clear)); };
    var d = clone(src), w0 = src.width || 1080, h0 = src.height || 1080;
    W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
    d.width = W; d.height = H;
    if (W === w0 && H === h0) return d;
    var pg = { x0: 0, y0: 0, x1: w0, y1: h0 }, sx = W / w0, sy = H / h0, s = Math.min(sx, sy), mean = Math.sqrt(sx * sy), done = opts.done || {}, rescale = opts.rescale || null;
    var items = [], art = [], covers = [], same = Math.abs(sx / sy - 1) < 0.002;
    (d.layers || []).forEach(function (l, z) {
      if (l.type === 'group' || done[l.id] || !num(l.x) || !num(l.y) || !num(l.w) || !num(l.h)) return;
      if (same) return;
      var it = { l: l, z: z, box: inkOf(l), kids: [], comp: [], group: false, out: null }, b = it.box, e = 0.02;
      if (l.type === 'adjust' || (l.type !== 'text' && l.type !== 'icon' && b.x0 <= w0 * e && b.y0 <= h0 * e && b.x1 >= w0 * (1 - e) && b.y1 >= h0 * (1 - e))) covers.push(it); else items.push(it);
    });
    function natural(l) { var n = opts.natural && opts.natural(l); return n && n.w > 0 && n.h > 0 ? n : null; }
    function set(l, x, y, w, h) { l.x = r3(x); l.y = r3(y); l.w = r3(w); l.h = r3(h); }
    function crop(l, w, h, keep) {
      var n = natural(l);
      if (n) l.crop = recrop(l.crop, n.w, n.h, w, h, opts.look && opts.look(l), false, keep);
      else if (Math.abs((w / h) / (l.w / l.h) - 1) > 0.01) { delete l.crop; if (!l.fit) l.fit = 'cover'; }   /* the file opens it with a crop that covers its box */
    }
    if (same) {   /* the same shape, larger or smaller */
      d.layers.forEach(function (l) { if (l.type === 'group' || done[l.id]) return; var x = l.x, y = l.y; scale(l, s, rescale); if (num(x)) l.x = r3(x * sx); if (num(y)) l.y = r3(y * sy); });
      groupsFit(d);
      return d;
    }
    /* 2. What lies on what. Layers the person grouped stay together. */
    var by = {};
    items.forEach(function (it) { if (it.l.groupId) (by[it.l.groupId] = by[it.l.groupId] || []).push(it); });
    Object.keys(by).forEach(function (g) {
      var list = by[g], b = boxOf(list);
      if (list.length < 2 || area(b) > w0 * h0 * 0.6) return;
      items = items.filter(function (it) { return list.indexOf(it) < 0; });
      items.push({ l: { type: 'group' }, z: Math.max.apply(null, list.map(function (i) { return i.z; })), box: b, kids: list, comp: [], group: true, out: null });
    });
    items.forEach(function (it) { it.foot = it.box.y1 >= h0 * 0.99; });
    var tops = [];
    /* A ring or a faint shape running off the page is art behind the words, not something they lie on. */
    function hollow(h, it) {
      var l = h.l, b = h.box, f = l.fill;
      if (l.type === 'image' || boxy(l) || !(b.x0 <= 0 || b.y0 <= 0 || b.x1 >= w0 || b.y1 >= h0)) return false;
      return it.l.type === 'image' || soft(it) || (num(l.opacity) && l.opacity < 0.4) || l.shape === 'ring' || (l.type === 'shape' && (!f || f === 'none' || f === 'transparent' || f.type === 'none'));
    }
    items.slice().sort(function (a, b) { return a.z - b.z; }).forEach(function (it) {
      var host = null, a = Math.max(1, area(it.box));
      items.forEach(function (h) {
        if (h === it || h.group || hollow(h, it) || h.z > it.z || h.l.type === 'text' || h.l.type === 'icon' || h.l.type === 'path') return;
        var ha = area(h.box);
        if (ha < a * 1.02 || (ha === a && h.z > it.z)) return;
        if (over(h.box, it.box) / Math.max(1, over(pg, it.box) || a) < 0.86) return;
        if (!host || ha < area(host.box)) host = h;
      });
      if (host) host.kids.push(it); else tops.push(it);
    });
    /* The same small mark in three or four corners belongs to the corners. */
    items.forEach(function (h) {
      var b = h.box, by = {};
      if (h.kids.length < 4 || !boxy(h.l)) return;
      h.kids.forEach(function (c) {
        var pin = {};
        if (!soft(c)) return;
        AX.forEach(function (ax) {
          var n = len(b, ax), a = c.box[ax + '0'] - b[ax + '0'], z = b[ax + '1'] - c.box[ax + '1'];
          if (len(c.box, ax) < n * 0.14 && Math.min(a, z) < n * 0.12) pin[ax] = { end: z < a, d: Math.min(a, z) };
        });
        if (!pin.x || !pin.y) return;
        c.pinTry = pin;
        var key = c.l.type + (c.l.shape || '') + Math.round(c.l.w); (by[key] = by[key] || {})[(pin.x.end ? 'r' : 'l') + (pin.y.end ? 'b' : 't')] = c;
      });
      Object.keys(by).forEach(function (key) {
        var at = Object.keys(by[key]);
        if (at.length < 3) return;
        h.pins = h.pins || [];
        at.forEach(function (k) { var c = by[key][k]; c.pin = c.pinTry; h.pins.push(c); h.kids.splice(h.kids.indexOf(c), 1); });
      });
    });
    /* Pictures and colour fields set edge to edge (a mosaic) fill the page together. */
    var tiles = tops.filter(function (t) { return !t.group && boxy(t.l) && !t.l.radius && len(t.box, 'x') >= w0 * 0.18 && len(t.box, 'y') >= h0 * 0.12; });
    tiles.forEach(function (t) {
      var b = t.box, ex = w0 * 0.025, ey = h0 * 0.025, n = 0;
      function met(ax, at, side) {
        var o = other(ax), e = ax === 'x' ? ex : ey;
        if (side ? at >= (ax === 'x' ? w0 : h0) - e : at <= e) return true;
        return tiles.some(function (q) { return q !== t && Math.abs(q.box[ax + (side ? '0' : '1')] - at) <= e && Math.min(q.box[o + '1'], b[o + '1']) - Math.max(q.box[o + '0'], b[o + '0']) > Math.min(len(b, o), len(q.box, o)) * 0.6; });
      }
      AX.forEach(function (ax) { if (met(ax, b[ax + '0'], 0)) n++; if (met(ax, b[ax + '1'], 1)) n++; });
      t.abut = n;
    });
    /* 5. Art on an edge, with nothing on it, is kept apart: it stays on its edge. */
    var flow = tops.filter(function (it) {
      var b = it.box, L = b.x0 <= w0 * 0.01, R = b.x1 >= w0 * 0.99, T = b.y0 <= h0 * 0.01, B = b.y1 >= h0 * 0.99;
      if (!soft(it) || !(L || R || T || B)) return true;
      if (boxy(it.l) && ((L && R) || (T && B))) return true;
      art.push({ it: it, L: L, R: R, T: T, B: B });
      return false;
    });
    /* Confetti, stars, snow: a scatter of small pieces is spread over the new page and does not steer the layout. */
    function bit(it) { return soft(it) && !it.comp.length && area(it.box) < w0 * h0 * 0.0012 && len(it.box, 'x') < w0 * 0.05 && len(it.box, 'y') < h0 * 0.05; }
    if (flow.filter(bit).length >= 12) flow = flow.filter(function (it) { if (!bit(it)) return true; art.push({ it: it }); return false; });
    /* A picture made of many drawn pieces stays one picture. */
    (function () {
      var rest = flow.filter(function (it) { return soft(it) && it.l.type === 'svg'; }), ex = w0 * 0.02, ey = h0 * 0.02;
      while (rest.length) {
        var set1 = [rest.shift()], more = true;
        while (more) {
          more = false;
          for (var i = rest.length - 1; i >= 0; i--) if (set1.some(function (a) { var p = a.box, q = rest[i].box; return p.x0 - ex < q.x1 && q.x0 - ex < p.x1 && p.y0 - ey < q.y1 && q.y0 - ey < p.y1; })) { set1.push(rest.splice(i, 1)[0]); more = true; }
        }
        var b = boxOf(set1);
        if (set1.length < 5 || area(b) > w0 * h0 * 0.75) continue;
        flow = flow.filter(function (it) { return set1.indexOf(it) < 0; });
        flow.push({ l: { type: 'group' }, z: Math.min.apply(null, set1.map(function (i) { return i.z; })), box: b, kids: set1, comp: [], group: true, out: null });
      }
    })();
    /* 3 and 4. The layout with the largest scale. */
    var texts = d.layers.filter(function (l) { return l.type === 'text'; }), left = texts.filter(function (l) { return (l.align || 'left') === 'left'; }).length > texts.length / 2;
    var cap = mean, pick = null, k = s;
    /* A sheet lying on the photo (a paper held up, a screen) moves and grows with the photo, if all of it still fits. */
    var scene = {};
    function show(t) { return t.items ? '(' + t.items.map(function (i) { return i.l.id || 'group'; }).join('+') + ')' : t.main + '[' + t.kids.map(show).join(' ') + ']'; }
    function deep(it) { var n = 0; eachDeep(it, function () { n++; }); return n; }
    (function () {
      var photo = covers.filter(function (c) { return c.l.type === 'image' && !(c.l.rotation % 360) && natural(c.l); })[0], n = photo && natural(photo.l), cr = photo && (photo.l.crop || { x: 0, y: 0, w: 1, h: 1 });
      var sheets = flow.filter(function (f) { return !f.group && deep(f) > 4 && f.l.type !== 'text' && boxy(f.l) && !f.l.radius && area(f.box) > w0 * h0 * 0.2 && f.box.x0 > w0 * 0.02 && f.box.x1 < w0 * 0.98 && f.box.y0 > h0 * 0.02 && f.box.y1 < h0 * 0.98; });
      if (!photo || sheets.length !== 1 || covers.length > 2) return;
      var u = photo.l.w / (cr.w * n.w), b = sheets[0].box, q = Math.max(W / (n.w * u), H / (n.h * u), s);   /* u: page units per photo pixel */
      if (len(b, 'x') * q > W * 0.92 || len(b, 'y') * q > H * 0.92) return;
      var everything = boxOf(flow);
      function at(ax, R, r0, full, c0) {   /* where the new page starts on the old one */
        var b = len(everything, ax) * q <= R * 0.97 ? everything : sheets[0].box, mid = (b[ax + '0'] + b[ax + '1']) / 2, rel = clamp((mid - 0) / r0, 0.3, 0.7), lo = -c0, hi = full - c0 - R / q, v = clamp(mid - rel * R / q, lo, Math.max(lo, hi)), m = Math.min(R * 0.04 / q, (R / q - len(b, ax)) / 2);
        return clamp(v, Math.max(lo, b[ax + '1'] + m - R / q), Math.min(Math.max(lo, hi), b[ax + '0'] - m));
      }
      var X = at('x', W, w0, n.w * u, cr.x * n.w * u + (0 - photo.l.x)), Y = at('y', H, h0, n.h * u, cr.y * n.h * u + (0 - photo.l.y));
      if (!isFinite(X + Y) || (b.x0 - X) * q < 0 || (b.x1 - X) * q > W || (b.y0 - Y) * q < 0 || (b.y1 - Y) * q > H) return;
      scene = { photo: photo, q: q, x: (X - photo.l.x) / u + cr.x * n.w, y: (Y - photo.l.y) / u + cr.y * n.h, w: W / q / u, h: H / q / u };
      flow.forEach(function (f) {
        eachDeep(f, function (i) {
          if (i.group) return;
          var l = i.l, ob = inkOf(l), nx = (l.x - X) * q, ny = (l.y - Y) * q;
          scale(l, q, rescale);
          var m = Math.min(W, H) * 0.04, ix0 = nx + (ob.x0 - l.x) * 0, iw = len(ob, 'x') * q, ih = len(ob, 'y') * q, dx = (ob.x0 - src.layers[i.z].x) * q, dy = (ob.y0 - src.layers[i.z].y) * q;
          ix0 = nx + dx;
          if (f !== sheets[0] && iw < W - 2 * m) ix0 = clamp(ix0, m, W - m - iw);
          var iy0 = ny + dy; if (f !== sheets[0] && ih < H - 2 * m) iy0 = clamp(iy0, m, H - m - ih);
          l.x = r3(ix0 - dx); l.y = r3(iy0 - dy);
        });
      });
      k = q;
    })();
    if (flow.length && !scene.photo) {
      ways(flow, pg, W, H).forEach(function (w) {
        w.items.forEach(function (it) { eachDeep(it, function (q) { q.sub = null; }); });
        w.page.left = left;
        w.page.starts = [];
        w.items.forEach(function (it) { eachDeep(it, function (q) { if (!q.group && plainText(q.l) && (q.l.align || 'left') === 'left') w.page.starts.push(q.box.x0); }); });
        var F = Fit(w.page), t = tree(w.items, w.page, w.page), fit = F.best(t, W, H, cap * 1.08), sc = Math.min(fit, cap) * w.bonus, u = boxOf(itemsOf(t));
        /* a narrow column in the middle of a wide page (a flat one on a high page) is worth less */
        var wideNow = sx > sy, full = clamp((wideNow ? len(u, 'x') / W : len(u, 'y') / H) * Math.min(fit, cap) / 0.6, 0, 1);
        if (sx / sy > 1.3 || sy / sx > 1.3) sc *= 0.78 + 0.22 * full;
        if (opts.debug) opts.debug([w.bonus.toFixed(2), fit.toFixed(2), sc.toFixed(3), Math.round(w.page.x1) + 'x' + Math.round(w.page.y1), show(t)].join(' '));
        if (!pick || sc > pick.score * 1.001) pick = { score: sc, fit: fit, F: F, t: t };
      });
      k = Math.min(cap, Math.max(pick.fit * 0.95, Math.min(pick.fit, s)));
      pick.F.place(pick.t, { x0: 0, y0: 0, x1: W, y1: H }, k);
      itemsOf(pick.t).forEach(function (top) {
        eachDeep(top, function (it) {
          if (it.group || !it.out) return;
          var l = it.l, o = it.out, ob = inkOf(l), full = it.full;
          if (full && (full.x || full.y)) {
            var nw = len(o, 'x'), nh = len(o, 'y');
            if (l.type === 'svg') { var sw = nw / l.w, sh = l.h * Math.min(sw, it.k * 1.7); scale(l, it.k, rescale); set(l, o.x0, it.foot ? o.y1 - sh : o.y0, nw, sh); return; }
            if (l.type === 'image') crop(l, nw, nh);
            scale(l, it.k, rescale);
            set(l, o.x0, o.y0, nw, nh);
            return;
          }
          it.rows = plainText(l) && !it.tw ? lines(l, l.w).n : 0;
          if (it.tw) { ob = { x0: l.align === 'right' ? l.x + it.tw - len(it.box, 'x') : l.align === 'center' ? l.x + (it.tw - len(it.box, 'x')) / 2 : l.x, y0: l.y }; l.w = it.tw; l.h = it.th; }
          var dx = l.x - ob.x0, dy = l.y - ob.y0;
          scale(l, it.k, rescale);
          l.x = r3(o.x0 + dx * it.k); l.y = r3(o.y0 + dy * it.k);
          if (plainText(l)) { trim(l, len(o, 'x'), W); keepLines(l, it.tw ? 0 : it.rows); }
        });
      });
    }
    /* Art drawn inside larger art (the rings of a rainbow) moves and grows with it. */
    art.sort(function (p, q) { return area(q.it.box) - area(p.it.box); });
    art.forEach(function (a, i) {
      if (!(a.L || a.R || a.T || a.B) || boxy(a.it.l)) return;
      for (var j = 0; j < i && !a.host; j++) if (!art[j].host && (art[j].L || art[j].R || art[j].T || art[j].B) && !boxy(art[j].it.l) && over(art[j].it.box, a.it.box) > area(a.it.box) * 0.9) a.host = art[j];
    });
    art.forEach(function (a) {
      var it = a.it, l = it.l, b = it.box, wide = a.L && a.R, tall = a.T && a.B, q = wide ? Math.max(sx, k * 0.9) : tall ? Math.max(sy, k * 0.9) : Math.min(mean, k * 1.25);
      if (wide && tall) q = Math.max(sx, sy);
      if (wide || tall) q = Math.min(q, Math.max(1.8 * k, wide ? sx : sy));
      var bw = len(b, 'x') * q, bh = len(b, 'y') * q, x, y;
      x = wide ? (W - bw) * (w0 - len(b, 'x') ? clamp(b.x0 / (w0 - len(b, 'x')), 0, 1) : 0.5) : a.L ? b.x0 * q : a.R ? W - bw + (b.x1 - w0) * q : (b.x0 + b.x1) / 2 / w0 * W - bw / 2;
      y = tall ? (H - bh) * (h0 - len(b, 'y') ? clamp(b.y0 / (h0 - len(b, 'y')), 0, 1) : 0.5) : a.T ? b.y0 * q : a.B ? H - bh + (b.y1 - h0) * q : (b.y0 + b.y1) / 2 / h0 * H - bh / 2;
      /* Art from side to side keeps to its part of the page: what is too much of it runs off its edge, not under the words. */
      if (wide && !tall && a.B !== a.T && bh > len(b, 'y') / h0 * H * 1.1) y = a.B ? b.y0 / h0 * H : b.y1 / h0 * H - bh;
      if (a.host) { q = a.host.q; x = a.host.x + (b.x0 - a.host.it.box.x0) * q; y = a.host.y + (b.y0 - a.host.it.box.y0) * q; wide = tall = false; }
      if (wide && !tall && a.B && !a.T) {   /* words that stood above it still do */
        var low = 0;
        d.layers.forEach(function (t, z) { if (t.type !== 'text' || done[t.id] || !num(t.y)) return; if (inkOf(src.layers[z]).y1 <= b.y0 + h0 * 0.01) low = Math.max(low, inkOf(t).y1); });
        if (low > y) y = Math.min(low + H * 0.02, Math.max(y, H * 0.85));
      }
      if (tall && !wide && a.L !== a.R && bw > len(b, 'x') / w0 * W * 1.1) x = a.R ? b.x0 / w0 * W : b.x1 / w0 * W - bw;
      a.q = q; a.x = x; a.y = y;
      var dx = l.x - b.x0, dy = l.y - b.y0;
      scale(l, q, rescale);
      l.x = r3(x + dx * q); l.y = r3(y + dy * q);
    });
    /* 1. What covers the page, now that it is known where the words are. */
    var words = [];
    d.layers.forEach(function (l) { if (l.type === 'text' && !done[l.id] && num(l.x) && num(l.y) && num(l.w) && num(l.h)) { var q = inkOf(l); words.push({ x0: q.x0 / W, y0: q.y0 / H, x1: q.x1 / W, y1: q.y1 / H }); } });
    covers.forEach(function (it) {
      var l = it.l;
      if (it === scene.photo) { var n0 = natural(l), z = scene.q; l.crop = { x: r6(scene.x / n0.w), y: r6(scene.y / n0.h), w: r6(scene.w / n0.w), h: r6(scene.h / n0.h) }; scale(l, z, rescale); set(l, 0, 0, W, H); return; }
      if (l.type === 'image' && !(l.rotation % 360)) { var ox = Math.min(0, l.x) * mean, oy = Math.min(0, l.y) * mean, ow = Math.max(0, l.x + l.w - w0) * mean, oh = Math.max(0, l.y + l.h - h0) * mean, nw = W - ox + ow, nh = H - oy + oh; crop(l, nw, nh, words); var a = l.w, b = l.h; scale(l, mean, rescale); l.w = a; l.h = b; set(l, ox, oy, nw, nh); return; }
      if (l.type === 'shape' && !(l.rotation % 360) || l.type === 'adjust') { var x = l.x * sx, y = l.y * sy, w = l.w * sx, h = l.h * sy; scale(l, mean, rescale); set(l, x, y, w, h); return; }
      var c = Math.max(sx, sy), cx = (l.x + l.w / 2) / w0 * W, cy = (l.y + l.h / 2) / h0 * H;   /* drawings keep their shape */
      scale(l, c, rescale); set(l, cx - l.w / 2, cy - l.h / 2, l.w, l.h);
    });
    /* A layer with no numbers for its place only keeps its share of the page. */
    d.layers.forEach(function (l) {
      if (l.type === 'group' || done[l.id] || (num(l.x) && num(l.y) && num(l.w) && num(l.h))) return;
      if (num(l.x)) l.x = r3(l.x * sx);
      if (num(l.y)) l.y = r3(l.y * sy);
      scale(l, s, rescale);
    });
    groupsFit(d);
    return d;
  }
  /* A text box wider than its words does not hang over the page's edge. */
  function trim(l, ink, W) {
    var min = ink * 1.06 + 4, m = W * 0.02;
    if (l.w <= min) return;
    if (l.align === 'center') { var c = l.x + l.w / 2, half = Math.max(min / 2, Math.min(l.w / 2, c - m, W - m - c)); l.x = r3(c - half); l.w = r3(half * 2); }
    else if (l.align === 'right') { var r = l.x + l.w, w = Math.max(min, Math.min(l.w, r - m)); l.x = r3(r - w); l.w = r3(w); }
    else l.w = r3(Math.max(min, Math.min(l.w, W - m - l.x)));
  }
  /* Letters do not get smaller quite evenly: a line that just fitted must not break in two. */
  function keepLines(l, n) {
    if (!n || lines(l, l.w).n <= n) return;
    for (var i = 1; i <= 4; i++) {
      var add = l.w * 0.012;
      l.x = r3(l.x - (l.align === 'center' ? add / 2 : l.align === 'right' ? add : 0)); l.w = r3(l.w + add);
      if (lines(l, l.w).n <= n) return;
    }
  }
  function groupsFit(d) {
    (d.layers || []).forEach(function (g) {
      if (g.type !== 'group') return;
      var kids = d.layers.filter(function (l) { return l.groupId === g.id && l.type !== 'group' && num(l.x) && num(l.y) && num(l.w) && num(l.h); });
      if (!kids.length) return;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      kids.forEach(function (k) { x0 = Math.min(x0, k.x); y0 = Math.min(y0, k.y); x1 = Math.max(x1, k.x + k.w); y1 = Math.max(y1, k.y + k.h); });
      g.x = r3(x0); g.y = r3(y0); g.w = r3(x1 - x0); g.h = r3(y1 - y0);
    });
  }
  return { page: page, scale: scale, look: look, subject: subject, sidesOf: sidesOf, recrop: recrop, groups: groupsFit };
});
