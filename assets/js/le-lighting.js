/* JustEdit lighting director: reads a photo and plans its light.  window.LE.lighting  (docs/LIGHTING.md)
 *
 *   maps(canvas, { onProgress, signal })  -> a scene map and a depth map made on this device (LE.maps), ready for LE.fx.apply
 *   analyse(canvas, maps)                 -> what is in the photo and how it is lit: a share, light level and colour for each area,
 *                                            back light, night, haze, colour cast, horizon, and where the light comes from
 *   plan(lookId, analysis, options)       -> plain effect entries (fx/le-fx-lighting.js and the grading effects), at most 12
 *   geo(maps, steps)                      -> the same maps after turning, flipping and cropping, without running a model again
 * A look here is a plan, not a fixed list of numbers: "Golden back light" puts the sun where the photo's own light comes from, lifts a
 * dark subject by the amount it is short of, and leaves the sky step out when there is no sky. Nothing leaves the device. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.lighting) return;
  var AREAS = ['person', 'sky', 'plants', 'ground', 'water', 'building', 'mountain', 'lamp', 'object'];
  var WORDS = { person: 'People', sky: 'Sky', plants: 'Plants', ground: 'Ground', water: 'Water', building: 'Buildings', mountain: 'Mountains', lamp: 'Lamps', object: 'Other things' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function disp(v) { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + Math.round(disp(v) * 255).toString(16)).slice(-2); }).join(''); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function size(s) { return { w: s.naturalWidth || s.width, h: s.naturalHeight || s.height }; }
  function data(src, w, h, smooth) { var c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = smooth !== false; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }

  /* ---------- Maps ---------- */
  /* { a, b, c, depth: canvases, share, depthOk }. The depth map is wanted, not needed: when it cannot be made the light is flatter.
     Both downloads run side by side and are told as one: onProgress({ what: 'download' | 'areas' | 'depth', loaded, total, fraction }). */
  function makeMaps(src, o) {
    o = o || {};
    var M = LE.maps; if (!M || !M.areas) return Promise.reject(new Error('The scene map is not on this page.'));
    var got = {}, stage = 'areas', want = o.depth !== false, loading = { areas: false, depth: false };
    function tell(what) {
      if (!o.onProgress) return;
      var l = 0, t = 0; ['areas', 'depth'].forEach(function (k) { if (got[k]) { l += got[k][0]; t += got[k][1]; } });
      o.onProgress({ what: what, loaded: l, total: t, fraction: t ? Math.min(1, l / t) : 0 });
    }
    function heard(k) {
      return function (p) {
        if (p.stage === 'download' && p.cached !== true) { if (p.total) got[k] = [p.loaded, p.total]; loading[k] = p.fraction < 1; if (k === stage || loading[stage]) tell('download'); }
        else if (k === stage) { loading[k] = false; tell(k); }
      };
    }
    var ask = { signal: o.signal, quiet: o.quiet, confirmed: o.confirmed };
    function using(k) { return Object.assign({ onProgress: heard(k) }, ask); }
    return Promise.all([M.downloadSize('scene-areas'), want ? M.downloadSize('depth-small') : null].map(function (p) { return Promise.resolve(p).catch(function () { return null; }); })).then(function (z) {
      /* The whole size is known from the start, so the figure never jumps back. */
      ['areas', 'depth'].forEach(function (k, i) { if (z[i] && z[i].model) { got[k] = [0, sizeOf(k === 'areas' ? 'scene-areas' : 'depth-small')]; loading[k] = true; } });
      if (loading.areas || loading.depth) tell('download');
      var ahead = want && loading.depth && M.fetchAhead ? M.fetchAhead(['depth-small'], using('depth')).then(function () { loading.depth = false; }) : Promise.resolve();
      ahead.catch(function () { loading.depth = false; });   /* told below, when the depth map is asked for */
      return M.areas(src, using('areas')).then(function (r) {
        var p = M.pack.areas(r), out = { a: p.a, b: p.b, c: p.c, d: p.d || null, e: p.e || null, people: (r.figures || []).map(function (f, i) { return { id: i, name: f.name }; }), depth: null, share: r.share, model: r.model, timings: { areas: r.timings } };
        if (!want) return out;
        stage = 'depth'; tell(loading.depth ? 'download' : 'depth');
        return ahead.catch(function (e) { if (cancelled(e)) throw e; }).then(function () { return M.depthMap(src, using('depth')); }).then(function (d) { out.depth = d.canvas; out.timings.depth = d.result.timings; return out; }, function (e) {
          if (cancelled(e)) throw e;
          out.depthError = (e && e.message) || 'no depth'; return out;
        });
      });
    });
  }
  function cancelled(e) { return !!e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function sizeOf(id) { var f = LE.maps.model(id).files; return Object.keys(f).reduce(function (a, k) { return a + (f[k].bytes || 0); }, 0); }
  /* Builds the graphics programs of every look beside the page, while the models download, so the first picture appears without a
     freeze. A made-up scene with a bit of everything stands in for the photo. */
  var warmed = null;
  function warm(FX) {
    if (warmed || !FX || !FX.warm) return warmed || Promise.resolve(0);
    var W = 48, H = 36, pic = canvas(W, H), m = {}, x = pic.getContext('2d', { willReadFrequently: true });
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9cf'); g.addColorStop(0.5, '#eed'); g.addColorStop(1, '#453'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    var spots = { person: [18, 14, 6, 16], sky: [0, 0, W, 14], plants: [0, 14, 12, 6], ground: [0, 24, W, 12], water: [30, 20, 18, 4], building: [26, 8, 8, 12], lamp: [38, 10, 3, 3], object: [38, 24, 4, 4], mountain: [12, 16, 5, 6] };
    ['a', 'b', 'c', 'd'].forEach(function (k, n) {
      m[k] = canvas(W, H); var c = m[k].getContext('2d', { willReadFrequently: true }), d = c.createImageData(W, H);
      for (var i = 0; i < W * H; i++) { d.data[i * 4 + 3] = 255; for (var q = 0; q < 3; q++) { var s = n < 3 ? spots[AREAS[n * 3 + q]] || [44, q * 4, 3, 3] : q ? null : spots.person, px = i % W, py = Math.floor(i / W); d.data[i * 4 + q] = s && px >= s[0] && px < s[0] + s[2] && py >= s[1] && py < s[1] + s[3] ? 255 : 0; } }
      c.putImageData(d, 0, 0);
    });
    m.depth = canvas(W, H); var z = m.depth.getContext('2d', { willReadFrequently: true }), dd = z.createImageData(W, H);
    for (var i = 0; i < W * H; i++) { dd.data[i * 4] = Math.max(8, Math.round(Math.floor(i / W) / H * 240)); dd.data[i * 4 + 3] = 255; } z.putImageData(dd, 0, 0);
    m.e = null; m.people = [{ id: 0, name: 'Person' }]; m.share = {};
    var an, how = forRender(m), n = 0, list = LOOKS.slice();
    warmed = new Promise(function (r) { setTimeout(r, 0); }).then(function () { an = analyse(pic, m); return next(); });
    function next() {
      var l = list.shift(); if (!l) return n;
      var fx = plan(l.id, an).map(function (e) { return { type: e.type, on: true, amount: e.amount, blend: 'normal', mask: null, p: e.p }; });
      return Promise.resolve(FX.needs ? FX.needs(fx) : null).then(function () { return FX.warm(pic, Object.assign({ fx: fx, box: { w: W, h: H } }, how)); }).then(function (k) { n += k; return new Promise(function (r) { setTimeout(r, 16); }); }).then(next);
    }
    warmed.catch(function () {});
    return warmed;
  }
  /* What LE.fx.apply takes: a layer with these maps and the function that finds their pictures. */
  function forRender(m) {
    if (!m) return {};
    var A = { 'lt-a': m.a, 'lt-b': m.b, 'lt-c': m.c, 'lt-d': m.depth, 'lt-f1': m.d, 'lt-f2': m.e }, l = { areas: { asset: 'lt-a', b: { asset: 'lt-b' }, c: { asset: 'lt-c' } } };
    if (m.d) l.areas.d = { asset: 'lt-f1' }; if (m.e) l.areas.e = { asset: 'lt-f2' };
    if (m.depth) l.depth = { asset: 'lt-d', width: m.depth.width, height: m.depth.height, orientation: 'near=1' };
    return { layer: { maps: l }, assets: function (id) { return A[id] || null; } };
  }
  /* Turns by 90 degrees, flips and crops, pixel for pixel: the depth map keeps two bytes in two channels, so it is never smoothed. */
  function geoOne(c, steps) {
    if (!c) return c;
    steps.forEach(function (s) {
      var p = s.parameters || {}, w = c.width, h = c.height, o, x;
      if (s.operation === 'rotate') {
        var d = ((Math.round((p.degrees || 0) / 90) * 90) % 360 + 360) % 360; if (!d) return;
        o = canvas(d % 180 ? h : w, d % 180 ? w : h); x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.translate(o.width / 2, o.height / 2); x.rotate(d * Math.PI / 180); x.drawImage(c, -w / 2, -h / 2);
      } else if (s.operation === 'flip') {
        o = canvas(w, h); x = o.getContext('2d'); x.imageSmoothingEnabled = false;
        if (p.axis === 'vertical') { x.translate(0, h); x.scale(1, -1); } else { x.translate(w, 0); x.scale(-1, 1); }
        x.drawImage(c, 0, 0);
      } else if (s.operation === 'crop') {
        var cw = Math.max(1, Math.round((p.w == null ? 1 : p.w) * w)), ch = Math.max(1, Math.round((p.h == null ? 1 : p.h) * h));
        o = canvas(cw, ch); x = o.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(c, -Math.round((p.x || 0) * w), -Math.round((p.y || 0) * h));
      } else return;
      c = o;
    });
    return c;
  }
  function geo(m, steps) {
    if (!m || !steps || !steps.length) return m;
    var o = {}; Object.keys(m).forEach(function (k) { o[k] = m[k]; });
    ['a', 'b', 'c', 'd', 'e', 'depth'].forEach(function (k) { o[k] = geoOne(m[k], steps); });
    return o;
  }

  /* ---------- Reading the photo ---------- */
  function pct(list, q) { return list.length ? list[Math.min(list.length - 1, Math.max(0, Math.floor(q * (list.length - 1))))] : 0; }
  function analyse(src, m) {
    var s = size(src), k = 192 / Math.max(s.w, s.h), w = Math.max(8, Math.round(s.w * k)), h = Math.max(8, Math.round(s.h * k)), n = w * h, i, a;
    var px = data(src, w, h), P = ['a', 'b', 'c'].map(function (q) { return data(m[q], w, h); }), dp = m.depth ? data(m.depth, w, h, false) : null;
    var st = {}, L = new Float32Array(n), all = [], X = new Float32Array(n), W = new Float32Array(9), sum = [0, 0, 0];
    AREAS.forEach(function (q) { st[q] = { share: 0, light: 0, level: 0, rgb: [0, 0, 0], cx: 0, cy: 0, blown: 0, green: 0 }; });
    var rowSky = new Float32Array(h), rowWater = new Float32Array(h), lampRGB = [0, 0, 0], lampW = 0, sunX = 0, sunY = 0, sunW = 0, sunV = 0, lr = [0, 0, 0, 0], brightRGB = [0, 0, 0], brightW = 0, far = 0, farN = 0;
    for (i = 0; i < n; i++) {
      var r = lin(px[i * 4]), g = lin(px[i * 4 + 1]), b = lin(px[i * 4 + 2]), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      L[i] = l; X[i] = disp(l); all.push(X[i]); sum[0] += r; sum[1] += g; sum[2] += b;
    }
    all.sort(function (p, q) { return p - q; });
    var p2 = pct(all, 0.02), p50 = pct(all, 0.5), p98 = pct(all, 0.98), hot = Math.max(0.5, pct(all, 0.985));
    for (i = 0; i < n; i++) {
      var x = (i % w + 0.5) / w, y = (Math.floor(i / w) + 0.5) / h, R = lin(px[i * 4]), G = lin(px[i * 4 + 1]), B = lin(px[i * 4 + 2]);
      for (a = 0; a < 9; a++) {
        var v = P[Math.floor(a / 3)][i * 4 + a % 3] / 255; W[a] = v; if (v < 0.02) continue;
        var t = st[AREAS[a]]; t.share += v; t.light += v * L[i]; t.level += v * X[i]; t.rgb[0] += v * R; t.rgb[1] += v * G; t.rgb[2] += v * B; t.cx += v * x; t.cy += v * y; if (X[i] > 0.96) t.blown += v; if (G > R * 1.02 && G > B) t.green += v;
      }
      var row = Math.floor(i / w); rowSky[row] += W[1] / w; rowWater[row] += W[4] / w;
      if (W[7] > 0.5 && X[i] > 0.5) { lampRGB[0] += R; lampRGB[1] += G; lampRGB[2] += B; lampW++; }
      if (X[i] > p50 && X[i] < 0.93) { brightRGB[0] += R; brightRGB[1] += G; brightRGB[2] += B; brightW++; }
      if (X[i] >= hot && W[0] < 0.3 && W[7] < 0.3) { var q2 = Math.pow(X[i], 4) * (y < 0.6 ? 1 : 0.15); sunX += q2 * x; sunY += q2 * y; sunV += q2 * (x * x + y * y); sunW += q2; }
      if (dp && W[0] < 0.2) { far += 1 - dp[i * 4] / 255; farN++; }
    }
    /* Which side of the person is brighter, when there is one big enough to read. */
    var pc = st.person.share ? st.person.cx / st.person.share : 0.5;
    for (i = 0; i < n; i++) { var pv = P[0][i * 4] / 255; if (pv < 0.5) continue; var side = (i % w + 0.5) / w < pc ? 0 : 2; lr[side] += L[i]; lr[side + 1]++; }
    AREAS.forEach(function (q) { var z = st[q], d = z.share || 1; z.light = z.light / d; z.rgb = z.rgb.map(function (c) { return c / d; }); z.cx /= d; z.cy /= d; z.blown /= d; z.green /= d; z.share = z.share / n; z.level /= d; });
    function has(q, min) { return st[q].share > (min || 0.02); }
    var horizon = null;
    for (i = 0; i < h; i++) if (rowSky[i] > 0.18) horizon = (i + 1) / h;
    var skyEnd = horizon;
    if (has('water', 0.04)) for (i = 0; i < h; i++) if (rowWater[i] > 0.4) { horizon = i / h; break; }
    var left = lr[1] ? lr[0] / lr[1] : 0, right = lr[3] ? lr[2] / lr[3] : 0, bias = left + right > 0 ? (right - left) / (right + left) : 0;
    var sx = sunW ? sunX / sunW : 0.5, sy = sunW ? sunY / sunW : 0.2;
    var bg = 0, bn = 0; AREAS.forEach(function (q) { if (q !== 'person') { bg += st[q].light * st[q].share; bn += st[q].share; } }); bg = bn ? bg / bn : 0;
    var sr = brightRGB.map(function (c) { return c / (brightW || 1); }), sl = 0.2126 * sr[0] + 0.7152 * sr[1] + 0.0722 * sr[2] || 1e-4;
    var night = p50 < 0.3 && !(has('sky', 0.05) && st.sky.level > 0.45), subject = has('person', 0.012) ? 'person' : has('object', 0.03) ? 'object' : null;
    /* The sun of the plan: on the side the photo is lit from; off the frame at the top unless the brightest place is really open light. */
    var lightX = Math.abs(bias) > 0.12 && Math.abs(sx - 0.5) < 0.2 ? (bias > 0 ? 0.92 : 0.08) : sx;
    var spreadOf = sunW ? Math.sqrt(Math.max(0, sunV / sunW - sx * sx - sy * sy)) : 1;
    var seen = sy < 0.45 && hot > 0.9 && all[Math.floor(n * 0.94)] < 0.9 && spreadOf < 0.2 && st.lamp.share < 0.01;   /* a small, very bright place: the sun or its gap */
    var warm = Math.log((sr[0] + 0.002) / (sr[2] + 0.002));
    var an = { width: s.w, height: s.h, areas: st, share: {}, horizon: horizon, skyEnd: skyEnd, p2: p2, p50: p50, p98: p98, flat: clamp((0.62 - (p98 - p2)) / 0.35, 0, 1), night: night, subject: subject, subjectLight: subject ? st[subject].level : p50, backgroundLight: disp(bg),
      backlit: subject === 'person' && bg > st.person.light * 2.2, warm: warm, cast: sr.map(function (c, j) { return clamp(c / sl * 0.6 * (j === 1 ? 1 + 0.05 * clamp(warm, 0, 3) : 1), 0.02, 1); }), castStrong: Math.abs(warm) > 1.3, lampRGB: lampW ? lampRGB.map(function (c) { return c / lampW; }) : null, sun: { x: r2(seen ? sx : lightX > 0.5 ? Math.max(0.86, lightX) : Math.min(0.14, lightX)), y: r2(seen ? sy : 0.02), seen: seen }, depth: !!dp, far: farN ? far / farN : 0.5 };
    AREAS.forEach(function (q) { an.share[q] = st[q].share; });
    an.people = figures(m, L, X, dp, w, h); an.hard = hardShade(P[1], L, n);
    an.found = AREAS.filter(function (q) { return st[q].share > (q === 'person' || q === 'lamp' ? 0.006 : 0.02); }).map(function (q) { return { id: q, name: WORDS[q], share: st[q].share }; });
    return an;
  }

  /* Each person or thing by itself: where it is, how it is lit and how near it stands (1 = nearest). Numbered from left to right. */
  function figures(m, L, X, dp, w, h) {
    var out = [], n = w * h, i;
    [m.d, m.e].forEach(function (c, s) {
      if (!c) return;
      var px = data(c, w, h);
      for (var k = 0; k < 3; k++) {
        var t = 0, light = 0, level = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, z = [];
        for (i = 0; i < n; i++) { var v = px[i * 4 + k] / 255; if (v < 0.5) continue; var x = i % w, y = Math.floor(i / w); t++; light += L[i]; level += X[i]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (dp) z.push((dp[i * 4] * 256 + dp[i * 4 + 1]) / 65535); }
        if (t < 6) continue;
        z.sort(function (p, q) { return p - q; });
        var id = s * 3 + k, who = (m.people || []).filter(function (p) { return p.id === id; })[0];
        out.push({ id: id, kind: who ? who.name : 'Person', share: t / n, light: light / t, level: level / t, near: z.length ? pct(z, 0.5) : 0.5, box: { x: x0 / w, y: y0 / h, w: (x1 + 1 - x0) / w, h: (y1 + 1 - y0) / h } });
      }
    });
    out.sort(function (p, q) { return p.box.x + p.box.w / 2 - q.box.x - q.box.w / 2; });
    var count = {}; out.forEach(function (p) { count[p.kind] = (count[p.kind] || 0) + 1; p.name = p.kind + ' ' + count[p.kind]; });
    out.forEach(function (p) { if (count[p.kind] === 1) p.name = p.kind; });
    out.slice().sort(function (p, q) { return q.near - p.near; }).forEach(function (p, r) { p.order = r + 1; });
    return out;
  }
  /* 0..1: how strongly the ground already shows sun and shade, so a new shadow is not laid over an old one at full strength. */
  function hardShade(B, L, n) { var g = []; for (var i = 0; i < n; i++) if (B[i * 4] > 190) g.push(L[i]); if (g.length < n * 0.01) return 0; g.sort(function (p, q) { return p - q; }); return clamp((Math.log((pct(g, 0.9) + 0.004) / (pct(g, 0.1) + 0.004)) / Math.LN2 - 1.6) / 2.4, 0, 1); }
  /* The sun's colour by its height: the lower, the more air its light crosses (Kasten and Young 1989) and the more blue is lost on the way. */
  function sunHeight(an, y) { return Math.atan(Math.max(0.03, ((an.horizon == null ? 0.42 : an.horizon) - y) * an.height / Math.max(an.width, an.height)) / 0.95) * 180 / Math.PI; }
  function sunKelvin(deg) { var air = 1 / (Math.sin(deg * Math.PI / 180) + 0.50572 * Math.pow(deg + 6.07995, -1.6364)); return 1900 + 3900 * Math.exp(-0.09 * (air - 1)); }

  /* ---------- Building blocks ---------- */
  function e(type, p, amount) { return { type: type, amount: amount == null ? 1 : amount, p: p }; }
  function wheel(h, s, l) { return { h: h, a: s, l: l || 0 }; }
  /* EV that brings an area from its level to a target level (display 0..1) through area-light's shoulder, limited. */
  function toward(level, target, lo, hi, k) { var a = Math.max(lin(level * 255), 2e-3), b = Math.max(lin(target * 255), 1e-4), ev = Math.log(b > a ? b * (1 - a) / (a * (1 - b)) : b / a) / Math.LN2 * (k == null ? 0.85 : k); return r2(clamp(ev, lo, hi)); }
  /* Black and white points back to the ends when the photo is flat or hazy. */
  function levels(an, k) {
    var b = clamp((an.p2 - 0.03) * k, 0, 0.35), w = clamp(1 - (0.95 - an.p98) * k * 0.8, 0.6, 1);
    if (b < 0.015 && w > 0.985) return null;
    return e('curves', { curve: { master: [[0, 0], [r2(b), 0.012], [r2(w), 0.975], [1, 1]] } });
  }
  function scurve(k) { return e('curves', { curve: { master: [[0, 0], [0.22, r2(0.22 - 0.07 * k)], [0.5, 0.5], [0.78, r2(0.78 + 0.06 * k)], [1, 1]] } }); }
  function grade(sh, mid, hi, blend, bal) { return e('color-grading', { shadows: sh, midtones: mid || wheel(0, 0), highlights: hi, blending: blend == null ? 60 : blend, balance: bal || 0 }); }
  function vig(an, amt) { var p = an.subject ? an.areas[an.subject] : null; return e('vignette', { amount: -amt, style: 'highlight', midpoint: 38, roundness: 10, feather: 88, highlights: 35, color: '#000000', center: { x: r2(p ? clamp(p.cx, 0.2, 0.8) : 0.5), y: r2(p ? clamp(p.cy, 0.2, 0.75) : 0.48) } }); }
  /* Where the horizon colour sits: the lowest sky that shows, a little above the true horizon when buildings or trees hide it. */
  function skyLevel(an) { return an.horizon == null ? 0.6 : Math.max(0.15, an.skyEnd == null ? an.horizon : Math.min(an.horizon, an.skyEnd + 0.03)); }
  function sky(an, z, h, amount, more) {
    var lv = skyLevel(an);
    return Object.assign(e('sky-light', Object.assign({ amount: an.share.sky > 0.01 ? amount : 0, zenith: z, horizon: h, top: r2(Math.min(0, lv - 0.7)), level: r2(lv), clouds: an.areas.sky.blown > 0.5 ? 1.5 : 1.15, reflect: 0, spill: 0 }, more || {})), {});
  }
  /* An open sky is one big light, so shafts and haze are held back there: they belong to gaps between things. */
  function sun(an, p) {
    var o = clamp(an.share.sky * 2.2, 0, 0.8);
    if (p.rim && an.subject === 'person') p.rim = r2(p.rim * clamp(an.share.person / 0.08, 0.2, 1));   /* a small figure has an outline only a few pixels wide */
    if (p.rays) p.rays = r2(p.rays * (1 - o)); if (p.haze) p.haze = r2(p.haze * (1 - o * 0.6));
    if (p.shadows) p.shadows = r2(p.shadows * (1 - 0.55 * an.hard));
    return e('sun-light', Object.assign({ sun: { x: an.sun.x, y: an.sun.y }, temperature: 3600, spread: 0.6, relief: 1 }, p));
  }
  var none = [0, 0, 0];
  function hsl(list) { return e('hsl', { mixer: [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { var b = list[i] || none; return { h: b[0], s: b[1], l: b[2] }; }) }); }   /* red orange yellow green aqua blue purple magenta */
  /* Warmth that takes a person out of blue shade towards a natural ratio of red to blue. */
  function skin(an, plus) { var c = an.areas.person.rgb, r = Math.log((c[0] + 0.002) / (c[2] + 0.002)); return Math.round(clamp((0.55 - r) * 80, 0, 60) + (plus || 0)); }
  function subj(an, target, lo, hi) { an.aim = target; return an.subject === 'person' ? toward(an.subjectLight, target, lo, hi) : 0; }

  /* ---------- The looks ----------
     fits(an) 0..1 says how well a photo suits the look; the page shows the best first. */
  var LOOKS = [
    { id: 'balanced', name: 'Balanced daylight', group: 'day', desc: 'Lifts the subject, clears haze and evens the light.', fits: function (an) { return 0.62 + an.flat * 0.35 + (an.backlit ? 0.12 : 0) - (an.night ? 0.4 : 0); },
      plan: function (an) {
        var warm = an.warm < 0.12 ? 12 : 3, lv = an.flat > 0.5;
        return [levels(an, 0.85), e('area-light', { personLight: subj(an, lv ? 0.44 : 0.48, -0.3, 1.6), personWarmth: skin(an, warm), skyLight: an.areas.sky.level > 0.75 ? -0.45 : 0, skyColour: 22, plantsWarmth: warm + 12, plantsHue: -20, plantsColour: 8, plantsLight: toward(an.areas.plants.level, 0.42, -0.2, 0.7), groundWarmth: warm, groundLight: toward(an.areas.ground.level, 0.45, -0.3, 0.6), waterColour: 14, buildingWarmth: warm / 2, objectColour: 8 }),
          an.share.sky > 0.03 ? sky(an, '#4f92cf', '#d3e6ee', 0.55, { spill: 0.05, clouds: 1.4 }) : null, scurve(0.25), e('vibrance', { amount: 10, protect: 85 })];
      } },
    { id: 'golden-rim', name: 'Golden back light', group: 'sun', desc: 'A low sun behind the person: glowing hair, warm air, deeper background.', fits: function (an) { return (an.subject === 'person' ? 0.7 : 0.2) + (an.share.person > 0.12 ? 0.25 : 0) - (an.night ? 0.3 : 0); },
      plan: function (an) {
        return [levels(an, 0.6), e('area-light', { personLight: subj(an, 0.42, -0.35, 0.8), personWarmth: 20, personColour: 4, skyWarmth: 60, skyLight: -0.5, plantsHue: -48, plantsWarmth: 42, plantsLight: -0.55, plantsColour: 8, groundWarmth: 48, groundLight: -0.4, buildingWarmth: 42, buildingLight: -0.6, waterWarmth: 45, mountainWarmth: 40, objectWarmth: 38, objectLight: -0.55, lampWarmth: 30 }),
          sun(an, { intensity: 0.85, temperature: 3000, shadows: 0.85, softness: 0.25, rim: 2.2, haze: 0.27, rays: 0.6, shade: 0.35, ambient: '#b9a08c', spread: 0.52 }),
          grade(wheel(28, 0.09), wheel(36, 0.05), wheel(46, 0.12)), scurve(0.35), vig(an, 14)];
      } },
    { id: 'sunbeams', name: 'Sun through leaves', group: 'sun', desc: 'Clears the haze, deepens greens and lets sun rays in from the light side.', fits: function (an) { return 0.25 + an.share.plants * 1.1 + an.flat * 0.2 - (an.night ? 0.3 : 0); },
      plan: function (an) {
        return [levels(an, 1), e('area-light', { personLight: subj(an, 0.5, -0.2, 0.8), personWarmth: 8, plantsLight: -0.35, plantsColour: 24, plantsWarmth: 14, plantsHue: 8, groundLight: -0.15, groundWarmth: 12, objectLight: -0.3, skyLight: -0.2 }),
          sun(an, { intensity: 0.7, temperature: 4300, shadows: 0.8, softness: 0.25, rim: 1.0, haze: 0.12, rays: 0.8, shade: 0.22, ambient: '#a5b7ad', spread: 0.42 }), scurve(0.35), e('vibrance', { amount: 12, protect: 90 })];
      } },
    { id: 'golden-street', name: 'Golden street', group: 'sun', desc: 'Hard low sun pours gold over the ground; the shade goes deep and rich.', fits: function (an) { return 0.25 + an.share.building * 0.5 + an.share.ground * 0.9 + (an.sun.seen ? 0.25 : 0) - (an.night && !an.sun.seen ? 0.2 : 0); },
      plan: function (an) {
        return [e('area-light', { groundWarmth: 42, groundColour: 24, groundLight: 0.2, buildingWarmth: 26, buildingLight: -0.3, buildingColour: 14, objectWarmth: 26, objectLight: -0.25, personWarmth: 22, personLight: subj(an, 0.42, -0.2, 0.7), plantsWarmth: 35, plantsHue: -35, skyWarmth: 55, lampWarmth: 35, waterWarmth: 40 }),
          sun(an, { intensity: an.sun.seen ? 1.1 : 1.3, temperature: 3300, shadows: 1, softness: 0.12, rim: 1.4, haze: an.sun.seen ? 0.12 : 0.18, rays: an.sun.seen ? 0.3 : 0.45, shade: 0.5, ambient: '#a29894', spread: an.sun.seen ? 0.32 : 0.45 }), scurve(0.9), grade(wheel(18, 0.1, -0.01), wheel(34, 0.06), wheel(45, 0.14), 55), e('vibrance', { amount: 16, protect: 60 })];
      } },
    { id: 'warm-window', name: 'Warm window', group: 'studio', desc: 'Late window light: brings a dark face up and keeps the mood.', fits: function (an) { return (an.subject === 'person' ? 0.5 : 0.2) + (an.subjectLight < 0.32 ? 0.35 : 0) + (an.share.sky < 0.03 ? 0.1 : -0.2); },
      plan: function (an) {
        return [e('area-light', { personLight: subj(an, 0.42, 0, 2.4), personWarmth: 14, personColour: 6, objectLight: toward(an.areas.object.level, 0.3, -0.5, 1.5), objectWarmth: 26, buildingLight: toward(an.areas.building.level, 0.27, -0.6, 1.3), buildingWarmth: 26, plantsLight: toward(an.areas.plants.level, 0.32, -0.5, 1.4), plantsWarmth: 25, groundWarmth: 20, skyWarmth: 35 }),
          sun(an, { place: 'near', intensity: 0.75, temperature: 3300, shadows: 0.6, softness: 0.5, rim: 0.6, haze: 0.07, shade: 0.16, ambient: '#b394a0', spread: 0.8, relief: 1.6 }), grade(wheel(345, 0.09, 0.012), wheel(30, 0.03), wheel(42, 0.1)), scurve(0.35), vig(an, 14)];
      } },
    { id: 'teal-film', name: 'Teal sky film', group: 'film', desc: 'A soft teal sky, cream highlights and a warm lifted subject.', fits: function (an) { return 0.25 + Math.min(0.5, an.share.sky * 1.3) + (an.backlit ? 0.2 : 0) - (an.night ? 0.3 : 0); },
      plan: function (an) {
        return [e('area-light', { personLight: subj(an, an.backlit ? 0.46 : 0.4, -0.2, 2.6), personWarmth: skin(an, 16), personColour: 16, buildingWarmth: 20, buildingLight: toward(an.areas.building.level, 0.3, -0.2, 0.5), objectWarmth: 28, plantsWarmth: 22, plantsHue: -16, groundWarmth: 24 }),
          sky(an, '#74b9b8', '#e9ebd8', 0.88, { clouds: 1.6, spill: 0, level: 1.1, top: 0 }), grade(wheel(350, 0.09, 0.012), wheel(36, 0.05), wheel(52, 0.12), 60), e('curves', { curve: { master: [[0, 0.035], [0.25, 0.23], [0.6, 0.62], [1, 0.965]] } }), e('film-grain', { amount: 10, size: 1.3, roughness: 50, color: 6, response: 75, seed: 7 })];
      } },
    { id: 'autumn', name: 'Autumn gold', group: 'day', desc: 'Leaves turn gold and rust, skies stay clear, people keep their colour.', fits: function (an) { return 0.25 + an.share.plants * 0.85 - (an.night ? 0.3 : 0); },
      plan: function (an) {
        return [levels(an, 0.7), e('area-light', { plantsHue: -88, plantsWarmth: 26, plantsColour: 32, plantsLight: toward(an.areas.plants.level, 0.46, -0.1, 0.7), groundWarmth: 24, groundLight: toward(an.areas.ground.level, 0.42, -0.2, 0.6), groundColour: 10, personWarmth: 8, personLight: subj(an, 0.46, -0.2, 0.9), buildingWarmth: 14, mountainWarmth: 10, objectWarmth: 14 }),
          sky(an, '#5fa9d2', '#d8ecec', 0.6, { clouds: 1.4 }), sun(an, { intensity: 0.22, temperature: 4200, shadows: 0.5, softness: 0.4, rim: 0.25, haze: 0.03, shade: 0.2, ambient: '#a3adc0' }), hsl([[4, 14, 0], [0, 12, 2], [-4, 16, 4]]), scurve(0.5)];
      } },
    { id: 'emerald', name: 'Emerald and red', group: 'film', desc: 'Deep emerald greens against vivid reds, clean whites.', fits: function (an) { return 0.2 + an.share.plants * 0.9 - (an.night ? 0.2 : 0); },
      plan: function (an) {
        return [levels(an, 0.8), e('area-light', { plantsHue: 92, plantsColour: 34, plantsLight: toward(an.areas.plants.level, 0.4, -0.3, 0.6), personLight: subj(an, 0.5, -0.2, 1), personWarmth: 6, objectLight: toward(an.areas.object.level, 0.42, 0, 0.6), objectWarmth: 12, groundWarmth: 16, groundLight: 0.15, waterColour: 20, waterWarmth: -14, buildingColour: 8 }),
          sky(an, '#8fd3cf', '#eef8f4', 0.5, { clouds: 1.3 }), hsl([[4, 34, 6], [-8, 26, 4], [6, -8, 0], [18, 6, -6], [6, 4, 0]]), grade(wheel(172, 0.07), wheel(0, 0), wheel(165, 0.03)), scurve(0.75)];
      } },
    { id: 'afterglow', name: 'Afterglow', group: 'sky', desc: 'Indigo to magenta after sunset; water and wet sand mirror the sky.', fits: function (an) { return 0.15 + an.share.sky * 1.0 + an.share.water * 1.4 - (an.subject === 'person' && an.share.person > 0.4 ? 0.3 : 0); },
      plan: function (an) {
        return [e('area-light', { personLight: an.share.person > 0.15 ? subj(an, 0.33, -0.8, 0.8) : -0.35, skyLight: 0, waterLight: -0.5, groundLight: -1.05, plantsLight: -1.15, buildingLight: -0.95, mountainLight: -1.1, objectLight: -0.9, plantsColour: -12 }),
          sky(an, '#1b2a6b', '#ff8a5e', 0.94, { reflect: 0.8, spill: 0.4, clouds: 1.4, top: r2(skyLevel(an) - 0.27) }), grade(wheel(262, 0.13), wheel(300, 0.05), wheel(12, 0.08), 60), hsl([[-4, 14, 0], [-8, 14, 0], null, null, null, [4, 14, -4], [6, 18, 0], [0, 16, 0]]), scurve(0.35)];
      } },
    { id: 'blue-hour', name: 'Blue hour', group: 'sky', desc: 'Dusk settles: cool blue air, and every lamp warm against it.', fits: function (an) { return 0.25 + an.share.sky * 0.9 + (an.share.sky > 0.04 ? an.share.building * 0.45 + an.share.lamp * 3 : 0); },
      plan: function (an) {
        var dark = an.night ? 0.2 : 1;
        return [e('area-light', { personLight: r2(-0.55 * dark), skyLight: 0, plantsLight: -1.2 * dark, groundLight: -1.1 * dark, buildingLight: -1.05 * dark, waterLight: -0.9 * dark, mountainLight: -1.2 * dark, objectLight: -1 * dark, lampLight: 0.4, personWarmth: -14, plantsWarmth: -45, groundWarmth: -48, buildingWarmth: -42, objectWarmth: -36, waterWarmth: -50, mountainWarmth: -50, plantsColour: -20 }),
          sky(an, '#14306b', '#8fa6cf', 0.93, { reflect: 0.6, spill: 0.5 }), e('lamp-light', { color: '#ffb765', tint: 0.75, glow: 0.75, size: 1.2, wide: 0.35 }), grade(wheel(222, 0.12), wheel(226, 0.05), wheel(35, 0.04)), scurve(0.3)];
      } },
    { id: 'neon', name: 'Neon night', group: 'night', desc: 'Acid yellow and teal signs glow over inky blue shadows.', fits: function (an) { return 0.15 + (an.night ? 0.6 : 0) + an.share.building * 0.25 + an.share.lamp * 2; },
      plan: function (an) {
        return [e('area-light', { personLight: subj(an, 0.27, -0.5, 0.9), personWarmth: 6, buildingLight: an.night ? 0.05 : -1.2, objectLight: an.night ? 0 : -1.1, groundLight: an.night ? -0.1 : -1.3, plantsLight: an.night ? -0.2 : -1.4, skyLight: an.night ? 0 : -2.4, skyWarmth: -60, buildingColour: 42, objectColour: 42, lampColour: 40, groundColour: 30, skyColour: 20 }),
          e('lamp-light', { color: '#e8f03c', tint: 0.5, glow: 0.22, size: 1, wide: 0.85 }), hsl([[-4, 22, 4], [16, 14, 0], [18, 26, 4], [14, 24, 0], [-6, 34, 6], [-14, 28, 0], [0, 10, 0], [-6, 20, 0]]), grade(wheel(222, 0.2, -0.012), wheel(170, 0.05), wheel(66, 0.12), 45, -10), scurve(1.2)];
      } },
    { id: 'cool-lamps', name: 'Cool lamps', group: 'night', desc: 'Takes the orange out of indoor light and turns the lamps crisp and cool.', fits: function (an) { return 0.15 + (an.castStrong && an.warm > 0 ? 0.65 : 0) + an.share.lamp * 3 + (an.night ? 0.12 : 0); },
      plan: function (an) {
        var k = clamp((an.warm - 0.1) / 1.5, 0.15, 1);
        return [e('lamp-light', { cast: hex(an.cast), neutral: r2(0.35 + 0.57 * k), color: '#c9f4ff', tint: 0.85, glow: 0.55, size: 1.1, wide: 0.45 }),
          e('area-light', { personLight: subj(an, 0.42, -0.2, 2), personWarmth: 6, personColour: -4, buildingLight: toward(an.areas.building.level, 0.46, 0, 1.2), buildingColour: -45, buildingWarmth: -12, objectLight: 0.3, objectColour: -8, groundColour: -25 }), grade(wheel(205, 0.09, 0.008), wheel(0, 0), wheel(195, 0.05)), scurve(0.3)];
      } },
    { id: 'moonlight', name: 'Moonlight', group: 'night', desc: 'Turns day into a clear, silver-blue night.', fits: function (an) { return 0.2 + an.share.sky * 0.4 + an.share.mountain * 0.3 + an.share.water * 0.4 + (an.night ? 0.05 : 0); },
      plan: function (an) {
        var d = an.night ? 0.25 : 1;
        return [e('area-light', { personLight: r2(-1.1 * d), plantsLight: -2.1 * d, groundLight: -1.9 * d, buildingLight: -1.8 * d, waterLight: -1.6 * d, mountainLight: -2 * d, objectLight: -1.8 * d, lampLight: 0.2, personWarmth: -38, personColour: -30, plantsWarmth: -72, plantsColour: -45, groundWarmth: -72, groundColour: -40, buildingWarmth: -65, buildingColour: -40, waterWarmth: -70, mountainWarmth: -70, objectWarmth: -62, objectColour: -38 }),
          sky(an, '#060d22', '#2b4670', 0.95, { reflect: 0.55, spill: 0.35, clouds: 1.1 }), sun(an, { intensity: 0.8, temperature: 9500, shadows: 0.85, softness: 0.15, rim: 1.3, haze: 0.06, shade: 0.1, ambient: '#8fa3c4', spread: 0.7 }), e('lamp-light', { color: '#ffc27a', tint: 0.6, glow: 0.6, wide: 0.1 })];
      } },
    { id: 'long-shadows', name: 'Long shadows', group: 'sun', desc: 'A low sun behind the scene throws long shadows towards you.', fits: function (an) { return 0.15 + Math.min(0.45, an.share.ground * 1.6) + (an.people.length ? 0.25 : 0) + an.flat * 0.1 - an.hard * 0.35 - (an.night ? 0.4 : 0); },
      plan: function (an) {
        var h = an.horizon == null ? 0.4 : an.horizon, x = an.sun.x > 0.5 ? 0.8 : 0.2;
        return [levels(an, 0.6), e('area-light', { personLight: subj(an, 0.38, -0.4, 0.8), personWarmth: 14, groundWarmth: 30, groundLight: -0.05, groundColour: 14, skyWarmth: 40, skyLight: -0.35, plantsWarmth: 34, plantsHue: -30, plantsLight: -0.45, buildingWarmth: 26, buildingLight: -0.4, waterWarmth: 34, mountainWarmth: 20, objectWarmth: 22, objectLight: -0.35 }),
          sun(an, { sun: { x: x, y: r2(Math.max(0.03, h - 0.2)) }, intensity: 1.15, temperature: 3200, shadows: 1, softness: 0.1, rim: 2, haze: 0.2, rays: 0.25, shade: 0.5, ambient: '#8c97b8', spread: 0.42 }), grade(wheel(228, 0.1, -0.005), wheel(34, 0.05), wheel(44, 0.13), 55), scurve(0.5), e('vibrance', { amount: 8, protect: 80 })];
      } },
    { id: 'last-light', name: 'Last light', group: 'sun', desc: 'The sun sets behind you: warm faces, shadows falling away, a cool deep sky.', fits: function (an) { return 0.25 + (an.subject === 'person' ? 0.3 : 0) + Math.min(0.25, an.share.sky) - (an.backlit ? 0.3 : 0) - (an.night ? 0.4 : 0); },
      plan: function (an) {
        return [e('area-light', { personLight: subj(an, 0.42, -0.4, 0.9), personWarmth: 12, plantsLight: -0.6, plantsWarmth: 14, plantsHue: -18, groundLight: -0.55, buildingLight: -0.5, objectLight: -0.45, waterLight: -0.4, mountainLight: -0.4 }),
          sky(an, '#33508f', '#f0b79c', 0.85, { reflect: 0.4, spill: 0.12, clouds: 1.3 }), sun(an, { place: 'behind', sun: { x: an.sun.x > 0.5 ? 0.86 : 0.14, y: 0.08 }, intensity: 0.75, temperature: 3100, shadows: 0.85, softness: 0.18, rim: 0.3, haze: 0.06, shade: 0.45, ambient: '#8398c8' }), grade(wheel(232, 0.1), wheel(20, 0.04), wheel(38, 0.12), 60), scurve(0.45), vig(an, 10)];
      } },
    { id: 'lantern', name: 'Lantern', group: 'night', desc: 'Night falls and one warm lamp lights whoever stands nearest to it.', fits: function (an) { return 0.15 + (an.subject === 'person' ? 0.35 : 0) + Math.min(0.2, an.people.length * 0.07) + (an.night ? 0.2 : 0); },
      plan: function (an) {
        var d = an.night ? 0.25 : 1, near = an.people.slice().sort(function (p, q) { return p.order - q.order; })[0], b = near && near.box, x = b ? (b.x + b.w / 2 > 0.5 ? b.x - 0.08 : b.x + b.w + 0.08) : 0.3;
        /* Everyone starts in the dark at the same level; the lamp then does the rest by distance. */
        return [e('area-light', { personLight: toward(an.subject === 'person' ? an.subjectLight : 0.4, 0.23, -2.2, 0.6), plantsLight: -2 * d, groundLight: -1.7 * d, buildingLight: -1.7 * d, objectLight: -1.6 * d, waterLight: -1.8 * d, mountainLight: -2.2 * d, plantsWarmth: -45, groundWarmth: -25, buildingWarmth: -28, objectWarmth: -20, personWarmth: 4, plantsColour: -30 }),
          sky(an, '#070d20', '#1d2c4e', 0.95, { spill: 0.12 }), sun(an, { place: 'near', sun: { x: r2(clamp(x, 0.06, 0.94)), y: r2(b ? clamp(b.y + b.h * 0.22, 0.12, 0.6) : 0.4) }, intensity: 2.3, temperature: 2300, shadows: 1, softness: 0.3, rim: 0.6, haze: 0.1, shade: 0.3, ambient: '#7f8db4', spread: 0.35, relief: 1.4 }), grade(wheel(226, 0.12), wheel(30, 0.04), wheel(40, 0.1), 50), scurve(0.35), vig(an, 16)];
      } },
    { id: 'studio-key', name: 'Studio key light', group: 'studio', desc: 'One soft key on the subject, a clean rim, and the background falls away.', fits: function (an) { return an.subject === 'person' ? 0.55 + Math.min(0.3, an.share.person) : an.subject ? 0.35 : 0.1; },
      plan: function (an) {
        var bg = { sky: -1.9, plants: -1.4, ground: -1.3, water: -1.3, building: -1.2, mountain: -1.5, lamp: -0.4, object: an.subject === 'object' ? 0.4 : -0.9 }, p = { personLight: subj(an, 0.45, -0.2, 1.2), personWarmth: skin(an, 3) };
        Object.keys(bg).forEach(function (k) { p[k + 'Light'] = bg[k]; if (k !== 'object' || an.subject !== 'object') p[k + 'Colour'] = -20; });
        return [e('area-light', p), sun(an, { place: 'near', intensity: 0.55, temperature: 5400, shadows: 0.7, softness: 0.45, rim: 1.2, haze: 0, shade: 0.28, ambient: '#9aa3b5', spread: 1.1, relief: 2 }), scurve(0.5), grade(wheel(222, 0.05), wheel(0, 0), wheel(42, 0.04)), vig(an, 22)];
      } }
  ];
  /* Every list runs from the most striking look to the most everyday one. "Best for this photo" adds how well the photo suits each. */
  var ORDER = ['golden-rim', 'afterglow', 'long-shadows', 'golden-street', 'blue-hour', 'sunbeams', 'last-light', 'lantern', 'autumn', 'moonlight', 'studio-key', 'neon', 'teal-film', 'warm-window', 'emerald', 'cool-lamps', 'balanced'];
  LOOKS.sort(function (a, b) { return ORDER.indexOf(a.id) - ORDER.indexOf(b.id); });
  var GROUPS = [{ id: 'best', label: 'Best for this photo' }, { id: 'all', label: 'All' }, { id: 'sun', label: 'Sun' }, { id: 'sky', label: 'Sky' }, { id: 'night', label: 'Night' }, { id: 'studio', label: 'Studio' }, { id: 'film', label: 'Film' }, { id: 'day', label: 'Day' }];
  function find(id) { return LOOKS.filter(function (l) { return l.id === id; })[0] || null; }
  function ranked(an) { return LOOKS.map(function (l) { return { look: l, fit: l.fits(an) + 0.3 * (1 - LOOKS.indexOf(l) / LOOKS.length) }; }).sort(function (a, b) { return b.fit - a.fit; }).map(function (x) { return x.look; }); }

  /* Ready-made card pictures (node scripts/lighting-samples.js): look -> [version, sample photo, mean colour, plan hash]. */
  /* lightpics:start */
  var PICS = {"golden-rim":["1de6bfb8","people-07","a0694b","ffb8e6dc"],
    "afterglow":["b2073cb6","garden-05","d78e75","612a9868"],
    "long-shadows":["b2a84ce2","street-03","9a5d25","1490ac4e"],
    "golden-street":["60e8320a","street-03","92450d","cc32d469"],
    "blue-hour":["a0d2c23e","street-03","4e361a","9f2aaa98"],
    "sunbeams":["258a2c0b","nature-02","b26548","300a68d8"],
    "last-light":["8fbb3668","street-03","6e3a13","d83ea684"],
    "lantern":["cd8a3be0","people-07","a35a3d","91201580"],
    "autumn":["13e4dce2","people-07","a97158","4c2727f4"],
    "moonlight":["9e35b191","garden-05","7e7e8f","98b6e146"],
    "studio-key":["81651461","people-07","a0745e","af5bd89f"],
    "neon":["cb44dd28","street-03","4f1f04","50214cae"],
    "teal-film":["76cf2a6e","garden-05","ecbe94","f670ec34"],
    "warm-window":["b2ae4f84","garden-05","fab57e","67bd9a22"],
    "emerald":["1d93ee55","nature-02","af2002","9038aad1"],
    "cool-lamps":["4fd8f3e7","street-03","8c6e52","a8dbb742"],
    "balanced":["cd51124a","street-03","a8671d","77407b33"]};
  /* lightpics:end */

  /* options: { strength 0..150 (100), warmth -100..100, subject / background / skyLight (EV), rays 0..200 (100), haze 0..200 (100), shadows 0..200 (100), softness 0..100 | null (the look's own), place: 'ahead' | 'behind' | 'near' | null,
     people: { 0: { light, warmth, colour }, … } by figure id (peopleOf: the photo they belong to), sun: { x, y } | null, areas: { person: { light, warmth, colour }, … } } */
  function defaults() { return { strength: 100, warmth: 0, subject: 0, background: 0, skyLight: 0, rays: 100, haze: 100, shadows: 100, softness: null, place: null, sun: null, areas: {}, people: {}, peopleOf: null }; }
  function plan(id, an, o) {
    var L = find(id); if (!an) return [];
    o = Object.assign(defaults(), o || {});
    an.aim = null;
    var list = L ? L.plan(an).filter(Boolean) : [], k = clamp(o.strength, 0, 150) / 100;
    var area = list.filter(function (x) { return x.type === 'area-light'; })[0];
    list.forEach(function (x) {
      if (x.type === 'sun-light') {
        if (o.place) x.p.place = o.place;
        if (o.sun) {
          if (x.p.place !== 'near') x.p.temperature = Math.round(clamp(x.p.temperature * sunKelvin(sunHeight(an, o.sun.y)) / sunKelvin(sunHeight(an, x.p.sun.y)), 1900, 12000) / 50) * 50;
          x.p.sun = { x: r2(o.sun.x), y: r2(o.sun.y) };
        }
        x.p.shadows = r2(clamp((x.p.shadows || 0) * Math.min(1, o.shadows / 100) + Math.max(0, o.shadows - 100) / 100 * (1 - (x.p.shadows || 0)), 0, 1)); if (o.softness != null) x.p.softness = r2(clamp(o.softness / 100, 0, 1));
        x.p.rays = r2(clamp((x.p.rays || 0) * o.rays / 100 + (x.p.rays ? 0 : Math.max(0, o.rays - 100) / 100 * 0.6), 0, 2)); x.p.haze = r2(clamp((x.p.haze || 0) * o.haze / 100 + (x.p.haze ? 0 : Math.max(0, o.haze - 100) / 100 * 0.3), 0, 1));
        if (k > 1) { x.p.intensity = r2(Math.min(3, x.p.intensity * k)); x.p.rim = r2(Math.min(4, (x.p.rim || 0) * k)); }
      }
      if (k < 1) x.amount = r2(x.amount * k);
    });
    if (area) {
      if (k > 1) Object.keys(area.p).forEach(function (q) { area.p[q] *= k; });
    }
    /* People apart from each other: whoever is darker than the rest is brought part of the way to the look's level, and the other way round. */
    var ppl = (an.people || []).filter(function (p) { return p.kind === 'Person'; }), even = {};
    if (area && ppl.length > 1 && an.aim != null) ppl.forEach(function (p) { var v = r2(clamp((toward(p.level, an.aim, -3, 3) - toward(an.subjectLight, an.aim, -3, 3)) * 0.55, -0.6, 0.9) * k); if (Math.abs(v) > 0.07) even['p' + (p.id + 1) + 'Light'] = v; });
    if (Object.keys(even).length) list.splice(list.indexOf(area) + 1, 0, e('person-light', even));
    var mine = {}; Object.keys(o.people || {}).forEach(function (i) { var z = o.people[i] || {}; [['light', 'Light', 4], ['warmth', 'Warmth', 100], ['colour', 'Colour', 100]].forEach(function (q) { if (z[q[0]]) mine['p' + (+i + 1) + q[1]] = r2(clamp(z[q[0]], -q[2], q[2])); }); });
    if (Object.keys(mine).length) list.push(e('person-light', mine));
    /* The person's own changes: a second pass, so the look's strength does not scale them. */
    var own = {}, any = false;
    function add(q, v) { if (v) { own[q] = (own[q] || 0) + v; any = true; } }
    AREAS.forEach(function (q) {
      add(q + 'Light', q === 'person' ? o.subject : q === 'sky' ? o.skyLight : o.background); add(q + 'Warmth', o.warmth);
      var z = o.areas && o.areas[q]; if (z) { add(q + 'Light', z.light); add(q + 'Warmth', z.warmth); add(q + 'Colour', z.colour); }
    });
    if (any) list.push(e('area-light', own));
    list.forEach(function (x) {
      if (x.type !== 'area-light') return;
      Object.keys(x.p).forEach(function (q) { var m = /Light$/.test(q) ? 4 : 100; x.p[q] = r2(clamp(x.p[q], -m, m)); if (!x.p[q]) delete x.p[q]; });
    });
    return list.filter(function (x) { return x.amount > 0 && (x.type !== 'area-light' || Object.keys(x.p).length); });
  }

  LE.lighting = { AREAS: AREAS.slice(), WORDS: WORDS, looks: LOOKS, pics: PICS, groups: GROUPS, look: find, ranked: ranked, defaults: defaults, maps: makeMaps, warm: warm, forRender: forRender, geo: geo, turn: geoOne, analyse: analyse, plan: plan };
})(window);
