/* JustEdit: framing a cut-out product (docs/AGENT-GUIDE.md "Ready to sell"). One set of sums for the studio's Ready to sell,
 * Batch edit, the background remover page, agent mode and the command line, so the same mask gives the same rectangle everywhere.
 * No page and no other file is needed (Node reads it too); only read() and render() touch a canvas.
 *
 *   LE.subjectFrame.measure(alpha, w, h, { rgba, region }) → m, or null for an empty mask
 *     alpha: one value a pixel (0…255, or 0…1 in a Float32Array), or RGBA bytes with rgba: true.
 *     region: { x, y, w, h } 0…1, the part of the photo that is used (a crop); all below is measured inside it.
 *     m: { x, y, w, h } the subject's box 0…1; points (its outer pixels, so a turned photo is measured exactly);
 *        edges { left, top, right, bottom } the photo edges it touches; foot { x, y } where it stands; share; ignored;
 *        pieces, largest (the biggest piece's part of what is kept); faint (the part of it that is only half kept, 0…1).
 *     Loose parts under 1 % of the subject are ignored. A part close to the subject (a strap with a thin gap) belongs to it.
 *   judge(m) → '' | 'little' | 'most' | 'faint' | 'pieces' | 'edge'     is this cut-out worth a second look, and why
 *   place(m, { photo: { w, h }, width, height, fill, rotation, flipX, flipY }) → { x, y, w, h, rotation, subject, scale, enlarged, touches }
 *     photo: the used part in photo pixels. fill: the subject's share of the page, 0.85 (its longer side against the page).
 *     x, y, w, h: the photo layer's box on the page (it turns about its middle, as layers do). A side where the photo cut the
 *     product off stays on that side of the page (a picture trimmed close, 3 or 4 sides, does not count). The product is never cut further. enlarged: more than 2x the photo's own pixels.
 *   shadow(kind, m, place) → { shadow, fx }     'none' | 'soft' (a layer shadow) | 'under' (the contact-shadow effect)
 *   tint({ data, width, height }) → '#RRGGBB'   a pale page colour picked from the product
 *   read(maskCanvas, region) → m                measure() of a canvas whose alpha is the mask
 *   render({ photo, mask, place, width, height, background, feather }) → canvas
 *   PRESETS, names(), preset(name) */
(function (root, make) {
  var api = make();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && root.document) { root.LE = root.LE || {}; root.LE.subjectFrame = api; }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  var ON = 80, GRID = 256, PART = 0.01, NEAR = 3, EDGE = 0.004, FILL = 0.85, BIG = 2;
  var PRESETS = {
    'white-square': { label: 'White square', width: 2000, height: 2000, background: '#FFFFFF', fill: 85, shadow: 'none' },
    'white-shadow': { label: 'White with shadow', width: 2000, height: 2000, background: '#FFFFFF', fill: 85, shadow: 'soft' },
    'tall-3x4': { label: 'Tall 3:4', width: 1080, height: 1440, background: '#FFFFFF', fill: 85, shadow: 'none' },
    'soft-colour': { label: 'Soft colour', width: 2000, height: 2000, background: 'auto', fill: 85, shadow: 'soft' }
  };
  function r3(v) { return Math.round(v * 1000) / 1000 + 0; }
  function r4(v) { return Math.round(v * 1e4) / 1e4 + 0; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function measure(alpha, w, h, o) {
    o = o || {};
    var st = o.rgba ? 4 : 1, off = o.rgba ? 3 : 0, on = !o.rgba && alpha instanceof Float32Array ? ON / 255 : ON;
    var g = o.region || { x: 0, y: 0, w: 1, h: 1 };
    var X0 = clamp(Math.round(g.x * w), 0, w - 1), Y0 = clamp(Math.round(g.y * h), 0, h - 1);
    var rw = clamp(Math.round(g.w * w), 1, w - X0), rh = clamp(Math.round(g.h * h), 1, h - Y0);
    /* The mask as at most 256 cells a side: which cells hold any of it, and how much. */
    var c = Math.max(1, Math.ceil(Math.max(rw, rh) / GRID)), cw = Math.ceil(rw / c), ch = Math.ceil(rh / c);
    var n = new Uint32Array(cw * ch), total = 0, some = 0, half = 0, unit = !o.rgba && alpha instanceof Float32Array ? 255 : 1, x, y, i, row, v;
    for (y = 0; y < rh; y++) {
      row = ((Y0 + y) * w + X0) * st + off;
      var cy0 = ((y / c) | 0) * cw;
      for (x = 0; x < rw; x++) {
        v = alpha[row + x * st];
        if (v >= on) { n[cy0 + ((x / c) | 0)]++; total++; }
        v *= unit;
        if (v > 13) { some++; if (v < 242) half++; }
      }
    }
    if (!total) return null;
    /* Parts: cells that hang together, over a gap of two cells. */
    var part = new Int32Array(cw * ch), size = [0], stack = [], big = 0;
    for (i = 0; i < n.length; i++) {
      if (!n[i] || part[i]) continue;
      var id = size.length, sum = 0;
      part[i] = id; stack.push(i);
      while (stack.length) {
        var k = stack.pop(), kx = k % cw, ky = (k - kx) / cw;
        sum += n[k];
        for (var dy = -NEAR; dy <= NEAR; dy++) for (var dx = -NEAR; dx <= NEAR; dx++) {
          var nx = kx + dx, ny = ky + dy, q = ny * cw + nx;
          if (nx >= 0 && ny >= 0 && nx < cw && ny < ch && n[q] && !part[q]) { part[q] = id; stack.push(q); }
        }
      }
      size.push(sum);
      big = Math.max(big, sum);
    }
    var keep = size.map(function (s) { return s > 0 && (s === big || s >= big * PART); }), ignored = 0, area = 0;
    for (i = 1; i < size.length; i++) if (keep[i]) area += size[i]; else ignored++;
    var pieces = size.length - 1 - ignored;
    /* The exact outer pixels of what is kept, row by row. */
    var x0 = rw, x1 = -1, y0 = -1, y1 = -1, rows = [];
    for (y = 0; y < rh; y++) {
      row = ((Y0 + y) * w + X0) * st + off;
      var cr = ((y / c) | 0) * cw, l = -1, r = -1;
      for (x = 0; x < rw && l < 0; x++) if (alpha[row + x * st] >= on && keep[part[cr + ((x / c) | 0)]]) l = x;
      if (l < 0) continue;
      for (x = rw - 1; x >= l && r < 0; x--) if (alpha[row + x * st] >= on && keep[part[cr + ((x / c) | 0)]]) r = x;
      rows.push([y, l, r + 1]);
      if (l < x0) x0 = l;
      if (r > x1) x1 = r;
      if (y0 < 0) y0 = y;
      y1 = y;
    }
    var pts = new Float64Array(rows.length * 8), foot = 0, fn = 0, low = y1 - Math.max(1, Math.round((y1 - y0 + 1) * 0.03));
    rows.forEach(function (v, j) {
      pts.set([v[1] / rw, v[0] / rh, v[2] / rw, v[0] / rh, v[1] / rw, (v[0] + 1) / rh, v[2] / rw, (v[0] + 1) / rh], j * 8);
      if (v[0] >= low) { foot += (v[1] + v[2]) / 2; fn++; }
    });
    var ex = Math.max(1, Math.round(rw * EDGE)), ey = Math.max(1, Math.round(rh * EDGE));
    return {
      x: x0 / rw, y: y0 / rh, w: (x1 + 1 - x0) / rw, h: (y1 + 1 - y0) / rh, points: pts,
      edges: { left: x0 < ex, top: y0 < ey, right: x1 >= rw - ex, bottom: y1 >= rh - ey },
      foot: { x: foot / fn / rw, y: (y1 + 1) / rh }, share: r4(area / (rw * rh)), ignored: ignored,
      pieces: pieces, largest: r4(big / area), faint: r4(half / some)
    };
  }

  /* Measured on the stock product photos: a clean cut-out is half kept only along its rim (3 to 36 % of it, hair-thin
     things included); one the model was unsure of, 56 % and more. Two pieces are a pair of shoes, not a fault. A product that
     fills the photo both ways is a photo trimmed close to it: it meets the edges without being cut off. */
  function judge(m) {
    if (m.share < 0.06) return 'little';
    if (m.share > 0.85) return 'most';
    if (m.faint > 0.5) return 'faint';
    if (m.pieces > 2 && m.largest < 0.55) return 'pieces';
    var e = m.edges;
    return (e.left || e.top || e.right || e.bottom) && !(m.w > 0.95 && m.h > 0.95) ? 'edge' : '';
  }

  function place(m, o) {
    var W = o.width, H = o.height, pw = o.photo.w, ph = o.photo.h, f = clamp(o.fill == null ? FILL : o.fill, 0.05, 1);
    var deg = (((Number(o.rotation) || 0) % 360) + 360) % 360, t = deg * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
    var fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
    /* The subject's box as it is seen, in photo pixels from the photo's middle. */
    var bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (var i = 0; i < m.points.length; i += 2) {
      var a = (m.points[i] - 0.5) * pw * fx, b = (m.points[i + 1] - 0.5) * ph * fy, X = a * cos - b * sin, Y = a * sin + b * cos;
      if (X < bx0) bx0 = X;
      if (X > bx1) bx1 = X;
      if (Y < by0) by0 = Y;
      if (Y > by1) by1 = Y;
    }
    var sw = bx1 - bx0, sh = by1 - by0;
    /* The photo edges the product runs into, as they lie on the page: quarter turns only (after a small turn the edge is slanted). */
    var quarter = Math.round(deg / 90) % 4, square = Math.abs(deg - Math.round(deg / 90) * 90) < 0.05;
    var names = ['top', 'right', 'bottom', 'left'], at = {};
    names.forEach(function (e, j) {
      if (!m.edges[e]) return;
      if (e === 'left' || e === 'right') { if (o.flipX) j = (j + 2) % 4; } else if (o.flipY) j = (j + 2) % 4;
      at[names[(j + quarter) % 4]] = true;
    });
    var touches = names.filter(function (e) { return at[e]; });
    /* On three or four sides it is a picture trimmed to the product, not a product cut off by the photo. */
    if (!square || touches.length > 2) { at = {}; touches = touches.length > 2 ? [] : touches; }
    var pX = quarter % 2 ? ph : pw, pY = quarter % 2 ? pw : ph;   /* the photo's sides on the page */
    var wide = at.left && at.right, high = at.top && at.bottom;
    var sx = wide ? W / pX : W * f / sw, sy = high ? H / pY : H * f / sh;
    var s = Math.min(sx, sy);
    if (wide && s < sx - 1e-9) at.left = at.right = false;
    if (high && s < sy - 1e-9) at.top = at.bottom = false;
    var cx = at.left ? pX * s / 2 : at.right ? W - pX * s / 2 : W / 2 - (bx0 + bx1) / 2 * s;
    var cy = at.top ? pY * s / 2 : at.bottom ? H - pY * s / 2 : H / 2 - (by0 + by1) / 2 * s;
    return {
      x: r3(cx - pw * s / 2), y: r3(cy - ph * s / 2), w: r3(pw * s), h: r3(ph * s), rotation: deg,
      subject: { x: r3(cx + bx0 * s), y: r3(cy + by0 * s), w: r3(sw * s), h: r3(sh * s) },
      scale: r4(s), enlarged: s > BIG, touches: touches
    };
  }

  function shadow(kind, m, p) {
    var side = Math.max(p.subject.w, p.subject.h);
    var soft = { color: 'rgba(15,12,20,.30)', blur: r3(side * 0.035), x: 0, y: r3(side * 0.014) };
    if (kind === 'soft') return { shadow: soft, fx: null };
    if (kind !== 'under') return { shadow: null, fx: null };
    /* The effect lies along the layer's own bottom edge: under a turned photo it would hang on a side, so the plain shadow is used. */
    if (p.rotation) return { shadow: { color: 'rgba(15,12,20,.38)', blur: r3(side * 0.02), x: 0, y: r3(side * 0.02) }, fx: null };
    var h = p.subject.h;
    return { shadow: null, fx: { type: 'contact-shadow', p: { opacity: 0.8, distance: clamp(Math.round(h * 0.07), 1, 200), softness: clamp(Math.round(h * 0.012), 1, 100), squash: 0.3, anchor: { x: r4(m.foot.x), y: r4(m.foot.y) } } } };
  }

  /* The product's own colour, washed out. A grey, black or white product gets a warm off-white. */
  function tint(pic) {
    var d = pic.data, r = 0, g = 0, b = 0, n = 0;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      var hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]), k = hi ? (hi - lo) / hi * (hi - lo) / 255 : 0;
      r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; n += k;
    }
    var all = d.length / 4;
    if (!all || n / all < 0.0015) return '#F4F0EA';
    r /= n; g /= n; b /= n;
    var top = Math.max(r, g, b), low = Math.min(r, g, b), span = Math.max(1, top - low);
    /* the same hue between 226 and 250: pale enough for dark words and any product */
    return '#' + [r, g, b].map(function (v) { return ('0' + Math.round(226 + (v - low) / span * 24).toString(16)).slice(-2); }).join('').toUpperCase();
  }

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function read(cv, region) {
    var x = cv.getContext('2d', { willReadFrequently: true });
    return measure(x.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { rgba: true, region: region });
  }
  function render(o) {
    var out = canvas(o.width, o.height), g = out.getContext('2d'), p = o.place, clear = !o.background;
    var t = clear ? out : canvas(o.width, o.height), x = t.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(o.photo, p.x, p.y, p.w, p.h);
    if (o.mask) {
      x.globalCompositeOperation = 'destination-in';
      if (o.feather > 0.3) x.filter = 'blur(' + (o.feather / 2).toFixed(2) + 'px)';
      x.drawImage(o.mask, p.x, p.y, p.w, p.h);
      x.filter = 'none';
      x.globalCompositeOperation = 'source-over';
    }
    if (!clear) {
      g.fillStyle = o.background; g.fillRect(0, 0, out.width, out.height);
      g.drawImage(t, 0, 0);
      t.width = t.height = 1;
    }
    return out;
  }
  return {
    PRESETS: PRESETS, FILL: FILL, names: function () { return Object.keys(PRESETS); },
    preset: function (n) { return typeof n === 'string' && Object.prototype.hasOwnProperty.call(PRESETS, n) ? Object.assign({ id: n }, PRESETS[n]) : null; },
    judge: judge, measure: measure, place: place, shadow: shadow, tint: tint, read: read, render: render
  };
});
