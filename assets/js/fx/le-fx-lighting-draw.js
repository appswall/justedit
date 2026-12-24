/* JustEdit: the drawing code of the scene lighting effects (le-fx-lighting.js explains them), loaded on first use. */
(function (global) {
  'use strict';
  var LE = global.LE, FX = LE && LE.fx;
  if (!FX || FX._lightDraw) return;
  var DRAW = {}, AREAS = ['person', 'sky', 'plants', 'ground', 'water', 'building', 'mountain', 'lamp', 'object'];

  /* Black body to linear sRGB, luminance 1, 6504 K = white (Kim et al. 2002; the same fit as le-fx-relight.js). */
  function kelvin(T) {
    T = Math.max(1667, Math.min(25000, T || 6500));
    var t = 1e3 / T, t2 = t * t, t3 = t2 * t, x = T <= 4000 ? -0.2661239 * t3 - 0.2343589 * t2 + 0.8776956 * t + 0.179910 : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t + 0.240390;
    var x2 = x * x, x3 = x2 * x, y = T <= 2222 ? -1.1063814 * x3 - 1.34811020 * x2 + 2.18555832 * x - 0.20219683 : T <= 4000 ? -0.9549476 * x3 - 1.37418593 * x2 + 2.09137015 * x - 0.16748867 : 3.0817580 * x3 - 5.87338670 * x2 + 3.75112997 * x - 0.37001483;
    var X = x / y, Z = (1 - x - y) / y;
    var c = [3.2404542 * X - 1.5371385 - 0.4985314 * Z, -0.9692660 * X + 1.8760108 + 0.0415560 * Z, 0.0556434 * X - 0.2040259 + 1.0572252 * Z].map(function (v) { return Math.max(v, 0); });
    var l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] || 1;
    return c.map(function (v) { return v / l; });
  }
  function maps(g) {
    var a = g.map('areas', { set: 'a' });
    if (!a || a.missing) { if (a) g.release(a); return null; }
    return { a: a, b: g.map('areas', { set: 'b' }), c: g.map('areas', { set: 'c' }) };
  }
  function drop(g, m) { g.release(m.a); g.release(m.b); g.release(m.c); }
  function lin(g, hex) { var c = g.rgb(hex, 'linear'); return [c[0], c[1], c[2]]; }

  var HEAD = 'uniform sampler2D u_a, u_b, u_c;\n';
  /* Rolls luminance off above 0.72 towards 1 and lets very bright colours drift to white, as film does. */
  var ROLL = 'vec3 roll(vec3 c){ c = max(c, 0.0); float l = luma(c); if (l > 0.72) { float t = 0.72 + 0.28 * (1.0 - exp(-(l - 0.72) / 0.28)); c *= t / l; l = t; } float m = max(c.r, max(c.g, c.b)); if (m > 1.0) { float k = clamp((m - 1.0) / max(m - l, 1e-4), 0.0, 1.0); c = mix(c, vec3(l), k); } return c; }\n';
  var LAB = 'vec3 mixLab(vec3 a, vec3 b, float t){ return max(fx_oklab_inv(mix(fx_oklab(a), fx_oklab(b), t)), 0.0); }\n';

  /* ---------- area-light ---------- */
  var AREA = HEAD + 'uniform float u_ev[9], u_wm[9], u_st[9]; uniform float u_hue;\n' +
    'vec4 fx(){ vec4 s = src(v_uv); float a = s.a; if (a <= 0.0) return s; vec3 c = max(s.rgb / a, 0.0);\n' +
    '  vec3 A = texture(u_a, v_uv).rgb, B = texture(u_b, v_uv).rgb, C = texture(u_c, v_uv).rgb; float w[9]; w[0] = A.r; w[1] = A.g; w[2] = A.b; w[3] = B.r; w[4] = B.g; w[5] = B.b; w[6] = C.r; w[7] = C.g; w[8] = C.b;\n' +
    '  float n = 1e-4, ev = 0.0, wm = 0.0, st = 0.0; for (int i = 0; i < 9; i++) { n += w[i]; ev += w[i] * u_ev[i]; wm += w[i] * u_wm[i]; st += w[i] * u_st[i]; } ev /= n; wm /= n; st /= n;\n' +
    '  float k = exp2(ev), l = luma(c); if (k > 1.0) c *= k / (1.0 + min(l, 1.0) * (k - 1.0)); else c *= k;\n' +
    '  if (abs(wm) > 1e-4) { float l0 = luma(c); vec3 q = c * exp(wm * vec3(0.34, 0.0, -0.46)); c = q * l0 / max(luma(q), 1e-6); }\n' +
    '  vec3 lab = fx_oklab(c); float ch = length(lab.yz); float g = st > 0.0 ? 1.0 + st * (1.0 - smoothstep(0.08, 0.3, ch) * 0.7) : 1.0 + st; lab.yz *= g;\n' +
    '  float pw = A.b / n * u_hue; if (abs(pw) > 1e-4 && ch > 1e-3) { float an = atan(lab.z, lab.y); float near = exp(-pow((an - 2.2) / 0.72, 2.0)); float t = pw > 0.0 ? pw * near * 0.6 : pw * near * max(an - 1.5, 0.0) * 1.1, cs = cos(t), sn = sin(t); lab.yz = mat2(cs, sn, -sn, cs) * lab.yz; if (pw > 0.0) lab.yz += pw * 0.042 * vec2(-0.95, 0.3) * (1.0 - exp(-pow((an - 0.75) / 0.7, 2.0)) * smoothstep(0.008, 0.035, ch)) * smoothstep(0.12, 0.35, lab.x) * (1.0 - smoothstep(0.72, 0.92, lab.x)); if (pw > 0.0) { float cg = length(lab.yz), lim = 0.125; if (cg > lim) lab.yz *= mix(1.0, (lim + (cg - lim) * 0.3) / cg, pw * (1.0 - exp(-pow((atan(lab.z, lab.y) - 0.75) / 0.6, 2.0)))); } }\n' +
    '  return vec4(max(fx_oklab_inv(lab), 0.0) * a, a); }';
  DRAW['area-light'] = function (g, p) {
    if (!Object.keys(p).some(function (k) { return p[k]; })) return;
    var m = maps(g); if (!m) return;
    function arr(s, d) { return new Float32Array(AREAS.map(function (x) { return (p[x + s] || 0) / d; })); }
    var out = g.pass(AREA, { u_a: m.a, u_b: m.b, u_c: m.c, u_ev: arr('Light', 1), u_wm: arr('Warmth', 100), u_st: arr('Colour', 100), u_hue: p.plantsHue / 100 });
    drop(g, m); return out;
  };

  /* ---------- sky-light ---------- */
  var SKYBASE = HEAD + 'vec4 fx(){ vec4 s = texture(u_src, v_uv); vec3 c = s.a > 0.0 ? s.rgb / s.a : vec3(0.0); float m = texture(u_a, v_uv).g; m = m * m; return vec4(c * m, m); }';
  var WATBASE = HEAD + 'vec4 fx(){ vec4 s = texture(u_src, v_uv); float l = s.a > 0.0 ? luma(s.rgb / s.a) : 0.0; vec3 b = texture(u_b, v_uv).rgb; return vec4(l * b.g, b.g, l * b.r, b.r); }';
  var SKY = HEAD + LAB + 'uniform sampler2D u_sb, u_wb; uniform vec3 u_z, u_h; uniform float u_amt, u_top, u_hor, u_det, u_ref, u_spill;\n' +
    'vec3 grad(float y){ return mixLab(u_z, u_h, pow(smoothstep(u_top, max(u_hor, u_top + 0.05), y), 1.25)); }\n' +
    'vec4 fx(){ vec4 s = src(v_uv); float a = s.a; if (a <= 0.0) return s; vec3 c = max(s.rgb / a, 0.0); vec2 q = clamp(boxUV(), 0.0, 1.0);\n' +
    '  vec3 A = texture(u_a, v_uv).rgb, B = texture(u_b, v_uv).rgb, C = texture(u_c, v_uv).rgb; vec4 sb = texture(u_sb, q); vec3 base = sb.rgb / max(sb.a, 1e-3);\n' +
    /* Sky between leaves and round thin things: near the sky, and the sky's own colour or brighter. */
    '  vec3 d = fx_oklab(c) - fx_oklab(base); float like = exp(-dot(d.yz, d.yz) * 48.0 - pow(min(d.x, 0.0), 2.0) * 26.0) * smoothstep(0.03, 0.2, sb.a);\n' +
    '  float edge = 1.0 - smoothstep(0.55, 0.97, A.r + (B.b + B.r) * 0.8); float w = clamp(max(A.g * (1.0 - smoothstep(0.35, 0.9, A.r) * (1.0 - like)), like * edge), 0.0, 1.0);\n' +
    '  float r = clamp((luma(c) + 0.01) / (luma(base) + 0.01), 0.02, 6.0); vec3 t = grad(q.y); vec3 cn = c / max(luma(c), 1e-4), bn = base / max(luma(base), 1e-4);\n' +
    '  vec3 nw = t * pow(r, u_det) * mix(vec3(1.0), clamp(cn / max(bn, 0.05), 0.3, 3.0), 0.35); vec3 o = mix(c, nw, w * u_amt);\n' +
    /* Everything under the sky takes its tint (luminance kept), water and ground most. */
    '  vec3 av = grad(mix(u_top, u_hor, 0.65)); vec3 tint = av / max(luma(av), 1e-4); float rest = 1.0 - w; float k = u_spill * rest * clamp(B.g * 1.2 + B.r * 0.9 + C.r * 1.1 + B.b * 0.7 + A.b * 0.5 + A.r * 0.4 + C.b * 0.6, 0.0, 1.0);\n' +
    '  vec3 tn = c * pow(max(tint, 0.02), vec3(0.75)); tn *= luma(c) / max(luma(tn), 1e-5); o = mix(o, mix(o, tn, rest), clamp(k, 0.0, 1.0));\n' +
    '  if (u_ref > 0.0) { vec4 wb = texture(u_wb, q); float my = clamp(u_hor - (q.y - u_hor) * 0.9, 0.0, 1.0); vec3 rc = grad(my);\n' +
    '    float rw = clamp((luma(c) + 0.004) / (wb.r / max(wb.g, 1e-3) + 0.004), 0.0, 5.0), rg = clamp((luma(c) + 0.004) / (wb.b / max(wb.a, 1e-3) + 0.004), 0.0, 5.0);\n' +
    '    o = mix(o, rc * 0.48 * rw, B.g * u_ref * 0.85 * rest); o = mix(o, rc * 0.4 * rg, B.r * u_ref * 0.45 * rest * smoothstep(0.0, 0.05, q.y - u_hor)); }\n' +
    '  return vec4(max(o, 0.0) * a, a); }';
  DRAW['sky-light'] = function (g, p) {
    if (!(p.amount > 0) && !(p.spill > 0) && !(p.reflect > 0)) return;
    var m = maps(g); if (!m) return;
    var B = Math.max(g.box.w, g.box.h);
    function base(frag) { return g.far({ maxSide: 384 }, function (w) { var mm = maps(w), h = w.pass(frag, { u_a: mm.a, u_b: mm.b, u_c: mm.c }), o = w.blur(B * 0.05, { source: h }); w.release(h); drop(w, mm); return o; }); }
    var sb = base(SKYBASE), wb = p.reflect > 0 ? base(WATBASE) : null;
    if (!sb) { drop(g, m); return; }
    var out = g.pass(SKY, { u_a: m.a, u_b: m.b, u_c: m.c, u_sb: sb, u_wb: wb || sb, u_z: lin(g, p.zenith), u_h: lin(g, p.horizon), u_amt: p.amount, u_top: p.top, u_hor: p.level, u_det: p.clouds, u_ref: p.reflect, u_spill: p.spill });
    drop(g, m); g.release(sb); if (wb) g.release(wb);
    return out;
  };

  /* ---------- The photo as a place ----------
     Units: image positions over the long side (x from the middle, y down); lengths in camera heights (about 1.5 m); X right, Y up, Z away.
     The depth model gives disparity up to a scale and a shift: 1/Z = al (d - d0). Flat ground seen by a level camera is 1/Z = (y - yh) / f,
     so a straight line fitted to the ground's disparity gives both, once the disparity of "endless" (the sky) or the horizon is known.
     Every pixel then has a position in space, and every figure a place on the ground. Results are kept per set of map pictures. */
  var GEO = typeof WeakMap === 'function' ? new WeakMap() : null, FOCAL = 0.95;
  FX.sceneGeometry = function (m, crop, box) {
    if (!m || !m.a || !m.b || !m.depth) return null;
    var key = crop.join() + '|' + (box[0] / box[1]).toFixed(3), kept = GEO && GEO.get(m.depth);
    if (kept && kept.key === key && kept.a === m.a && kept.d === m.d) return kept.geo;
    var L = Math.max(box[0], box[1]), ax = box[0] / L, ay = box[1] / L, w = Math.max(24, Math.round(176 * ax)), h = Math.max(24, Math.round(176 * ay)), n = w * h, i, j, k;
    function px(c, smooth) {
      if (!c) return null;
      var o = document.createElement('canvas'), cw = c.width, ch = c.height; o.width = w; o.height = h;
      var x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = smooth; x.drawImage(c, crop[0] * cw, crop[1] * ch, crop[2] * cw, crop[3] * ch, 0, 0, w, h);
      return x.getImageData(0, 0, w, h).data;
    }
    var A = px(m.a, true), B = px(m.b, true), D = px(m.d, true), E = px(m.e, true), Q = px(m.depth, false), d = new Float32Array(n), sky = [], pts = [], low = [];
    for (i = 0; i < n; i++) d[i] = (Q[i * 4] * 256 + Q[i * 4 + 1]) / 65535;
    for (i = 0; i < n; i++) {
      low.push(d[i]); if (A[i * 4 + 1] > 200) sky.push(d[i]);
      if (B[i * 4] + B[i * 4 + 1] > 190 && A[i * 4] < 30) pts.push([(Math.floor(i / w) + 0.5) / h * ay, ((i % w + 0.5) / w - 0.5) * ax, d[i], 1]);
    }
    function mid(l, q) { l.sort(function (p, r) { return p - r; }); return l.length ? l[Math.min(l.length - 1, Math.floor(l.length * q))] : 0; }
    var open = sky.length > n * 0.01, inf = open ? mid(sky, 0.5) : mid(low, 0.01), fit = null, top = 1e3, ground = false;
    if (pts.length > n * 0.015) {
      /* Least squares d = p0 + p1 y + p2 x, five rounds, points far from the line counting less each time. */
      for (var it = 0; it < 5; it++) {
        var S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
        pts.forEach(function (p) { var v = p[3]; S[0] += v; S[1] += v * p[0]; S[2] += v * p[1]; S[3] += v * p[0] * p[0]; S[4] += v * p[0] * p[1]; S[5] += v * p[1] * p[1]; S[6] += v * p[2]; S[7] += v * p[2] * p[0]; S[8] += v * p[2] * p[1]; });
        S[3] += 1e-5; S[5] += 1e-2 * S[0];
        var det = S[0] * (S[3] * S[5] - S[4] * S[4]) - S[1] * (S[1] * S[5] - S[4] * S[2]) + S[2] * (S[1] * S[4] - S[3] * S[2]); if (Math.abs(det) < 1e-9) break;
        fit = [(S[6] * (S[3] * S[5] - S[4] * S[4]) - S[1] * (S[7] * S[5] - S[4] * S[8]) + S[2] * (S[7] * S[4] - S[3] * S[8])) / det, (S[0] * (S[7] * S[5] - S[8] * S[4]) - S[6] * (S[1] * S[5] - S[4] * S[2]) + S[2] * (S[1] * S[8] - S[7] * S[2])) / det];
        fit[2] = (S[0] * (S[3] * S[8] - S[4] * S[7]) - S[1] * (S[1] * S[8] - S[2] * S[7]) + S[6] * (S[1] * S[4] - S[3] * S[2])) / det;
        pts.forEach(function (p) { var r = (p[2] - fit[0] - fit[1] * p[0] - fit[2] * p[1]) / 0.035; p[3] = 1 / (1 + r * r); });
      }
      var ys = pts.map(function (p) { return p[0]; }); top = mid(ys, 0.02); var bot = mid(ys, 0.98), good = pts.filter(function (p) { return p[3] > 0.4; }).length / pts.length;
      ground = !!fit && fit[1] > 0.15 && bot - top > 0.05 && good > 0.4;
    }
    var yh, al, d0;
    if (ground) {
      yh = open ? (inf - fit[0]) / fit[1] : 0.42 * ay;   /* endless is where the ground line meets the sky's disparity; indoors, eye level */
      yh = Math.max(-0.35, Math.min(yh, top - 0.012)); if (yh < 0.12 * ay) yh = yh * 0.5 + 0.12 * ay * 0.5;
      d0 = fit[0] + fit[1] * yh; al = 1 / (fit[1] * FOCAL);
    } else { yh = 0.42 * ay; al = 0.42; d0 = inf - 0.16 / al; }
    var figs = [];
    [D, E].forEach(function (M, s) {
      for (k = 0; k < 3; k++) {
        var on = [], rows = [], cnt = 0, fx = 0, mx = 0;
        if (M) for (i = 0; i < n; i++) if (M[i * 4 + k] > 128) { on.push(d[i]); rows.push(Math.floor(i / w)); cnt++; mx += i % w; }
        if (cnt < 4) { figs.push(null); continue; }
        var foot = mid(rows.slice(), 0.995), head = mid(rows.slice(), 0.005), c = 0, lowd = [];
        for (j = Math.max(0, Math.round(foot - (foot - head) * 0.12)); j <= foot; j++) for (i = 0; i < w; i++) if (M[(j * w + i) * 4 + k] > 128) { fx += i; c++; lowd.push(d[j * w + i]); }
        var yf = (foot + 1) / h * ay, seen = foot < h - 2, izd = Math.max(0.03, al * (mid(on, 0.5) - d0)), izf = (yf - yh) / FOCAL, iz = izd, stands = false;
        /* Standing on ground that shows: the feet say how far away. Hidden or cut-off feet: the depth map does. */
        if (ground && seen && izf > 0.02 && izf / izd > 0.55 && izf / izd < 1.8) { iz = izf; stands = true; }
        figs.push({ i: s * 3 + k, iz: iz, z: 1 / iz, x: ((c ? fx / c : mx / cnt) + 0.5) / w * ax - ax / 2, foot: stands ? yf : yh + FOCAL * iz, stands: stands, seen: seen, head: head / h * ay, share: cnt / n });
      }
    });
    var big = figs.filter(Boolean).sort(function (p, q) { return q.share - p.share; })[0], main = big ? big.z : ground ? 4 : 1 / Math.max(0.05, al * (mid(low, 0.7) - d0));
    var geo = { yh: yh, f: FOCAL, al: al, d0: d0, ground: ground, open: open, figures: figs, main: main, ax: ax, ay: ay };
    if (GEO) GEO.set(m.depth, { key: key, a: m.a, d: m.d, geo: geo });
    return geo;
  };
  /* Direction to the sun from where it is put on the picture. Ahead: the ray through that point. Behind the camera: its mirror. */
  function sunDir(G, sun, place) {
    var x = (sun.x - 0.5) * G.ax / G.f, y = Math.max(0.07, (G.yh - sun.y * G.ay) / G.f), z = place === 'behind' ? -1 : 1, l = Math.sqrt(x * x + y * y + z * z);
    return [x / l, y / l, z / l];
  }

  /* ---------- person-light ---------- */
  var PERSON = 'uniform sampler2D u_d, u_e; uniform float u_ev[6], u_wm[6], u_st[6];\n' +
    'vec4 fx(){ vec4 s = src(v_uv); float a = s.a; if (a <= 0.0) return s; vec3 c = max(s.rgb / a, 0.0); vec3 D = texture(u_d, v_uv).rgb, E = texture(u_e, v_uv).rgb; float w[6]; w[0] = D.r; w[1] = D.g; w[2] = D.b; w[3] = E.r; w[4] = E.g; w[5] = E.b;\n' +
    '  float n = 0.0, ev = 0.0, wm = 0.0, st = 0.0; for (int i = 0; i < 6; i++) { n += w[i]; ev += w[i] * u_ev[i]; wm += w[i] * u_wm[i]; st += w[i] * u_st[i]; } n = max(n, 1.0); ev /= n; wm /= n; st /= n;\n' +
    '  float k = exp2(ev), l = luma(c); if (k > 1.0) c *= k / (1.0 + min(l, 1.0) * (k - 1.0)); else c *= k;\n' +
    '  if (abs(wm) > 1e-4) { float l0 = luma(c); vec3 q = c * exp(wm * vec3(0.34, 0.0, -0.46)); c = q * l0 / max(luma(q), 1e-6); }\n' +
    '  if (abs(st) > 1e-4) { vec3 lab = fx_oklab(c); float ch = length(lab.yz); lab.yz *= st > 0.0 ? 1.0 + st * (1.0 - smoothstep(0.08, 0.3, ch) * 0.7) : 1.0 + st; c = max(fx_oklab_inv(lab), 0.0); }\n' +
    '  return vec4(c * a, a); }';
  DRAW['person-light'] = function (g, p) {
    if (!Object.keys(p).some(function (k) { return p[k]; })) return;
    var d = g.map('areas', { set: 'd' }), e = g.map('areas', { set: 'e' }), out;
    function arr(s, q) { return new Float32Array([1, 2, 3, 4, 5, 6].map(function (i) { return (p['p' + i + s] || 0) / q; })); }
    if (d && !d.missing) out = g.pass(PERSON, { u_d: d, u_e: e, u_ev: arr('Light', 1), u_wm: arr('Warmth', 100), u_st: arr('Colour', 100) });
    if (d) g.release(d); if (e) g.release(e);
    return out;
  };

  /* ---------- sun-light ---------- */
  /* Low resolution, whole picture. LOW: r blurred luminance later divided, g subject, b open (sky or far and bright). */
  var LOW = HEAD + 'uniform sampler2D u_dep; vec4 fx(){ vec4 s = texture(u_src, v_uv); float l = s.a > 0.0 ? luma(s.rgb / s.a) : 0.0; vec3 A = texture(u_a, v_uv).rgb; float C = texture(u_c, v_uv).b; float d = texture(u_dep, v_uv).r;\n' +
    '  float sub = clamp(A.r + C * smoothstep(0.45, 0.8, d) * 0.6, 0.0, 1.0); float open = max(A.g, (1.0 - sub) * smoothstep(0.75, 0.3, d)) * smoothstep(0.12, 0.6, l); return vec4(l, sub, open, d); }';
  var SHAFT = 'float ign0(){ return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }\n' +
    'uniform vec2 u_sun; vec4 fx(){ vec2 st = (u_sun - v_uv) / 56.0 * 0.92; vec2 q = v_uv + st * ign0(); float o = 0.0, w = 1.0, n = 0.0; for (int i = 0; i < 56; i++) { vec2 k = clamp(q, 0.0, 1.0); o += texture(u_src, k).b * w; n += w; w *= 0.972; q += st; } return vec4(o / n); }';
  /* Scene geometry shared by the passes below. P(): position of a surface with inverse distance iz seen at p. S(): unit vector to the light. */
  var SPACE = 'uniform vec2 u_asp; uniform float u_yh, u_f, u_al, u_d0, u_grd, u_near; uniform vec3 u_S, u_L;\n' +
    'vec2 toP(vec2 q){ return vec2((q.x - 0.5) * u_asp.x, q.y * u_asp.y); } vec2 toQ(vec2 p){ return vec2(p.x / u_asp.x + 0.5, p.y / u_asp.y); }\n' +
    'vec3 P(vec2 p, float iz){ float z = 1.0 / max(iz, 0.012); return vec3(p.x * z / u_f, 1.0 - (p.y - u_yh) * z / u_f, z); }\n' +
    'vec3 S(vec3 x){ return u_near > 0.5 ? normalize(u_L - x) : u_S; }\n' +
    'float ground(vec2 p, vec3 A, vec3 B){ return u_grd * clamp((B.r + B.g) / max(1.0 - A.r, 0.08), 0.0, 1.0) * smoothstep(0.0, 0.02, p.y - u_yh); }\n' +
    'float izAt(vec2 p, float d, float gw){ return max(mix(u_al * (d - u_d0), max(p.y - u_yh, 0.0) / u_f, gw), 0.012); }\n';
  /* Visibility of the light, traced in the scene. r: what lies behind the figures (ground, walls), g: the figures themselves (one figure can
     shade another), b: sky light left at the feet, a: shadows of trees, walls and things, marched through the depth map.
     A figure is an upright card on its spot on the ground, once facing the camera (exact outline, exact contact) and once facing the light
     (keeps its width when the light comes from the side). The half shadow widens with the distance to the card: w = t tan(sun radius). */
  var VIS = HEAD + SPACE + 'uniform sampler2D u_dep, u_f0, u_f1, u_f2, u_g0, u_g1, u_g2; uniform vec4 u_fig[6]; uniform float u_pen, u_march;\n' +
    'float card(int k, vec2 p, float w){ vec2 q = toQ(p); float in1 = smoothstep(-0.02, 0.01, q.x) * smoothstep(1.02, 0.99, q.x) * step(-0.05, q.y); q = clamp(q, 0.002, 0.998); float lv = w < 0.008 ? w / 0.008 : clamp(1.0 + log(w / 0.008) / 1.476, 1.0, 2.0); vec3 a, b;\n' +
    '  if (k < 3) { if (lv < 1.0) { a = texture(u_f0, q).rgb; b = texture(u_f1, q).rgb; } else { a = texture(u_f1, q).rgb; b = texture(u_f2, q).rgb; } } else { if (lv < 1.0) { a = texture(u_g0, q).rgb; b = texture(u_g1, q).rgb; } else { a = texture(u_g1, q).rgb; b = texture(u_g2, q).rgb; } }\n' +
    '  a = mix(a, b, lv < 1.0 ? lv : lv - 1.0); int j = k % 3; return (j == 0 ? a.r : j == 1 ? a.g : a.b) * in1; }\n' +
    'float hit(int k, vec3 x, vec3 s, float tmax){ vec4 F = u_fig[k]; float zk = 1.0 / F.x; vec2 K = vec2(F.y * zk / u_f, zk); float o = 0.0, t, h, w, sc = u_f / zk;\n' +
    '  if (abs(s.z) > 0.04) { t = (zk - x.z) / s.z; h = x.y + s.y * t; if (t > 0.015 && t < tmax && h > -0.02) { w = t * u_pen * sc; o = card(k, vec2((x.x + s.x * t) * sc, u_yh + (1.0 - h) * sc), w) * smoothstep(0.04, 0.2, abs(s.z)); } }\n' +
    '  float hl = length(s.xz); if (hl > 0.02) { vec2 nn = s.xz / hl, u = (s.z >= 0.0 ? 1.0 : -1.0) * vec2(nn.y, -nn.x); t = dot(K - x.xz, nn) / hl; h = x.y + s.y * t; if (t > 0.015 && t < tmax && h > -0.02) { float lat = dot(x.xz + s.xz * t - K, u); w = t * u_pen * sc; o = max(o, card(k, vec2(F.y + lat * sc, u_yh + (1.0 - h) * sc), w)); } }\n' +
    '  return clamp(o, 0.0, 1.0); }\n' +
    'float ign(){ return fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); }\n' +
    'vec4 fx(){ vec2 p = toP(v_uv); vec3 A = texture(u_a, v_uv).rgb, B = texture(u_b, v_uv).rgb; float d = texture(u_dep, v_uv).r, gw = ground(p, A, B), iz = izAt(p, d, gw); vec3 x = P(p, iz); if (gw > 0.5) x.y = 0.0; vec3 s = S(x); float tm = u_near > 0.5 ? length(u_L - x) : 1e4;\n' +
    '  vec3 D = texture(u_f0, v_uv).rgb, E = texture(u_g0, v_uv).rgb; float m[6]; m[0] = D.r; m[1] = D.g; m[2] = D.b; m[3] = E.r; m[4] = E.g; m[5] = E.b;\n' +
    '  float vb = 1.0, ao = 1.0; for (int k = 0; k < 6; k++) { if (u_fig[k].x <= 0.0) continue; vb *= 1.0 - hit(k, x, s, tm) * (1.0 - m[k]);\n' +
    /* Sky hidden by an upright body of radius r at distance e: the angle it fills, asin(r / e) / pi. */
    '    if (u_fig[k].z > 0.5) { float zk = 1.0 / u_fig[k].x; float e = length(x.xz - vec2(u_fig[k].y * zk / u_f, zk)), r = u_fig[k].w; ao *= 1.0 - gw * asin(min(r / max(e, r), 1.0)) / 3.1416 * smoothstep(5.0 * r, r, e); } }\n' +
    '  int me = -1; float best = 0.12; for (int k = 0; k < 6; k++) if (m[k] > best) { best = m[k]; me = k; }\n' +
    '  vec3 y = me < 0 ? x : P(p, u_fig[me].x); vec3 s2 = S(y); float vf = 1.0; for (int k = 0; k < 6; k++) if (k != me && u_fig[k].x > 0.0 && me >= 0) vf *= 1.0 - hit(k, y, s2, u_near > 0.5 ? length(u_L - y) : 1e4);\n' +
    '  float mo = 0.0; if (u_march > 0.0) { float t = 0.06 * (1.0 + 0.3 * ign()); for (int i = 0; i < 20; i++) { vec3 r = x + s * t; if (r.z < 0.15 || t > tm) break; vec2 q = toQ(vec2(r.x * u_f / r.z, u_yh + (1.0 - r.y) * u_f / r.z)); if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) break;\n' +
    '      float iq = u_al * (texture(u_dep, q).r - u_d0), rz = 1.0 / r.z, gap = (iq - rz) / rz; vec3 Aq = texture(u_a, q).rgb, Bq = texture(u_b, q).rgb; float body = clamp(Aq.b + Bq.b + texture(u_c, q).b, 0.0, 1.0); mo = max(mo, body * smoothstep(0.05, 0.16, gap) * smoothstep(1.1, 0.5, gap) * smoothstep(20.0, 12.0, float(i))); t *= 1.27; } }\n' +
    '  return vec4(vb, vf, ao, 1.0 - mo * u_march * mix(0.2, 1.0, gw)); }';
  /* Inverse distance split between what is behind the people (r, weight 1 - b) and the people (g, weight b), so a blur never mixes the two. */
  var IZ = HEAD + SPACE + 'uniform sampler2D u_dep; vec4 fx(){ vec2 p = toP(v_uv); vec3 A = texture(u_a, v_uv).rgb, B = texture(u_b, v_uv).rgb; float d = texture(u_dep, v_uv).r; float ib = izAt(p, d, ground(p, A, B)), ip = max(u_al * (d - u_d0), 0.012); return vec4(ib * (1.0 - A.r), ip * A.r, A.r, 1.0); }';
  var SUN = HEAD + ROLL + SPACE + 'uniform sampler2D u_low, u_n, u_ray, u_iz, u_vis; uniform vec2 u_sun; uniform vec3 u_col, u_amb; uniform float u_i, u_rim, u_haze, u_rays, u_shade, u_spread, u_relief, u_lm, u_e, u_shw, u_geo, u_main, u_back;\n' +
    'vec4 L(vec2 q){ return texture(u_low, clamp(q, 0.0, 1.0)); } vec4 Nn(vec2 q){ return texture(u_n, clamp(q, 0.0, 1.0)); } vec4 Z(vec2 q){ return texture(u_iz, clamp(q, 0.002, 0.998)); }\n' +
    /* Inverse square as it is up to the subject's distance, then bent over like film, so what is next to the lamp does not burn out. */
    'float soft(float x){ return x < 1.0 ? x : 1.0 + 0.6 * (1.0 - exp(-(x - 1.0) / 0.6)); }\n' +
    'float zb(vec4 t){ return t.r / max(1.0 - t.b, 0.02); } float zf(vec4 t){ return t.g / max(t.b, 0.02); }\n' +
    /* A flat surface has inverse distance linear in the picture, 1/Z = n.(x/f, -y/f, 1), so its normal follows from value and slope, exactly. */
    'vec3 nrm(float iz, vec2 g, vec2 p, float k){ vec3 n = vec3(u_f * g.x * k, -u_f * g.y * k, iz - (p.x * g.x + (p.y - u_yh) * g.y) * min(k, 1.0)); return -normalize(n + vec3(0.0, 0.0, 1e-5)); }\n' +
    'vec4 fx(){ vec4 s = src(v_uv); float a = s.a; if (a <= 0.0) return s; vec3 c = max(s.rgb / a, 0.0); vec2 q = clamp(boxUV(), 0.0, 1.0);\n' +
    '  vec3 A = texture(u_a, v_uv).rgb, B = texture(u_b, v_uv).rgb, C = texture(u_c, v_uv).rgb; vec4 lo = L(q); vec2 v = (u_sun - q) * u_asp; float d = length(v); vec2 dir = v / max(d, 1e-4); float l = luma(c), sky = A.g;\n' +
    '  float phase = u_back > 0.5 ? 0.25 : pow(1.0 + d * d / (u_spread * u_spread), -1.4);\n' +
    '  vec2 e = vec2(u_e) / u_asp; vec4 z0 = Z(q), zl = Z(q - vec2(e.x, 0.0)), zr = Z(q + vec2(e.x, 0.0)), zu = Z(q - vec2(0.0, e.y)), zd = Z(q + vec2(0.0, e.y)); vec2 p = toP(q); vec4 nw = Nn(q);\n' +
    '  vec2 mg = vec2(Nn(q + vec2(e.x, 0.0)).g - Nn(q - vec2(e.x, 0.0)).g, Nn(q + vec2(0.0, e.y)).g - Nn(q - vec2(0.0, e.y)).g); float ml = length(mg);\n' +
    '  float gw = ground(p, A, B), ib = zb(z0), ip = zf(z0); vec3 nb = nrm(ib, vec2(zb(zr) - zb(zl), zb(zd) - zb(zu)) / (2.0 * u_e), p, u_relief); nb = normalize(mix(nb, vec3(0.0, 1.0, 0.0), gw));\n' +
    /* People: the depth map's own relief, rounded off towards the outline where a body turns away from the camera. */
    '  vec3 np = nrm(ip, vec2(zf(zr) - zf(zl), zf(zd) - zf(zu)) / (2.0 * u_e), p, 1.7 * u_relief); vec2 er = ml > 1e-4 ? -mg / ml * smoothstep(0.02, 0.5, 1.0 - nw.g) * 1.1 : vec2(0.0); np = normalize(np + vec3(er.x, -er.y, 0.0));\n' +
    '  vec3 xb = P(p, ib), xp = P(p, ip); vec3 sb = S(xb), sp = S(xp); float kb = dot(nb, sb), kp = dot(np, sp);\n' +
    '  float leaf = A.b; float fb = mix(max(kb, 0.0), abs(kb) * 0.25 + 0.4, leaf); fb = mix(fb, sb.y / (sb.y + 0.22), gw); float fp = clamp((kp + 0.22) / 1.22, 0.0, 1.0);\n' +
    /* A light close by falls off with the square of the distance, measured in the scene and set to 1 at the main subject. */
    '  float ref = dot(u_L - vec3(0.0, 0.6, u_main), u_L - vec3(0.0, 0.6, u_main)); vec3 rb = u_L - xb, rp = u_L - xp; float qb = u_near > 0.5 ? soft(ref / max(dot(rb, rb), 0.04)) : 1.0, qp = u_near > 0.5 ? soft(ref / max(dot(rp, rp), 0.04)) : 1.0;\n' +
    '  vec2 vt = 1.5 / vec2(textureSize(u_vis, 0)); vec4 vs = texture(u_vis, q); float mv = (vs.a * 2.0 + texture(u_vis, q + vec2(vt.x, vt.y)).a + texture(u_vis, q + vec2(-vt.x, vt.y)).a + texture(u_vis, q + vec2(vt.x, -vt.y)).a + texture(u_vis, q - vt).a) / 6.0;\n' +
    '  float V = mix(1.0, mix(vs.r * mv, vs.g, A.r), u_shw), ao = mix(1.0, vs.b, u_shw * (1.0 - A.r));\n' +
    '  float lit = smoothstep(0.85, 1.9, (l + 0.01) / (lo.r + 0.02)) * smoothstep(0.02, 0.2, l); float fac = mix(fb * qb, fp * qp, A.r) * 0.75; float dl = clamp(lit * 0.55 * (1.0 - 0.7 * A.r) + fac, 0.0, 1.6) * V * mix(0.7 + 0.45 * phase, 1.0, u_near) * (1.0 - sky);\n' +
    '  vec3 o = c * mix(vec3(1.0), u_amb, clamp(u_shade * (1.0 - sky) * (1.0 - min(dl, 1.0)), 0.0, 1.0)); o *= ao * (1.0 - u_shw * (1.0 - V) * 0.42 * (1.0 - sky)); o *= 1.0 + u_col * u_i * dl * 1.7;\n' +
    /* Back light: just inside a person\'s outline, on the side of the sun, unless somebody stands in the way. Thin bright hair lets more through. */
    '  float side = ml > 1e-4 ? clamp(dot(-mg / ml, dir) * 0.7 + 0.45, 0.0, 1.0) : 0.0;\n' +
    '  float edge = A.r * smoothstep(0.02, 0.42, 1.0 - nw.g) * side * mix(1.0, vs.g, u_shw * 0.85); float thin = clamp(l / (lo.r + 0.03), 0.25, 2.6); o += u_col * u_rim * edge * (0.05 + l * 1.5 * thin + u_lm * 0.3 * thin) * (0.55 + phase) * (u_back > 0.5 ? 0.35 : 1.0) * qp;\n' +
    /* Air: what a ray of length z picks up is 1 - exp(-z / reach) (Beer and Lambert), with the sky as endless. */
    '  float far = mix(1.0 - exp(-mix(xb.z, xp.z, A.r) / max(2.4 * u_main, 7.5)), 1.0, sky); float f = clamp(u_haze * phase * mix(0.1 + 1.02 * far, 0.1 + 0.16 * far, smoothstep(0.1, 0.8, nw.g) * A.r) * (1.0 - 0.75 * u_near), 0.0, 0.92); vec3 fog = u_col * (0.35 + 0.65 * phase) * 0.72; o = o * (1.0 - f * 0.55) + fog * f;\n' +
    '  if (u_back < 0.5 && u_near < 0.5) { float core = min(u_haze * 6.0, 1.0) * exp(-d * d / (0.012 + 0.03 * u_spread)) * u_i * 0.3 * (1.0 - A.r * smoothstep(0.3, 0.9, nw.g)); o += u_col * core; }\n' +
    '  if (u_rays > 0.0) o += u_col * texture(u_ray, q).r * u_rays * 0.9 * (0.35 + phase) * (1.0 - 0.72 * A.r);\n' +
    '  return vec4(roll(o) * a, a); }';
  DRAW['sun-light'] = function (g, p) {
    if (!(p.intensity > 0) && !(p.shade > 0) && !(p.rim > 0) && !(p.haze > 0) && !(p.rays > 0) && !(p.shadows > 0)) return;
    var m = maps(g); if (!m) return;
    var B = Math.max(g.box.w, g.box.h), asp = [g.box.w / B, g.box.h / B], sun = [p.sun.x, p.sun.y], geo = g.sceneGeometry && g.sceneGeometry(), G = geo || { yh: 0.42 * asp[1], f: FOCAL, al: 0.42, d0: -0.38, ground: false, figures: [], main: 3, ax: asp[0], ay: asp[1] };
    var near = p.place === 'near', S = sunDir(G, p.sun, p.place), zl = G.main * 0.72;
    /* A lamp close by hangs a little in front of the main subject, on the line of sight through its spot on the picture. */
    var lamp = [(p.sun.x - 0.5) * G.ax * zl / G.f, Math.max(0.3, 1 - (p.sun.y * G.ay - G.yh) * zl / G.f), zl];
    var sp = { u_asp: asp, u_yh: G.yh, u_f: G.f, u_al: G.al, u_d0: G.d0, u_grd: G.ground ? 1 : 0, u_near: near ? 1 : 0, u_S: S, u_L: lamp };
    function uni(o) { Object.keys(sp).forEach(function (k) { o[k] = sp[k]; }); return o; }
    function low(sigma, side) { return g.far({ maxSide: side }, function (w) { var mm = maps(w), d = w.map('depth'), h = w.pass(LOW, { u_a: mm.a, u_b: mm.b, u_c: mm.c, u_dep: d }), o = w.blur(B * sigma, { source: h }); w.release(h); w.release(d); drop(w, mm); return o; }); }
    var lo = low(0.022, 512), nw = low(0.0065, 768), ray = null, vis = null, izt;
    if (!lo || !nw) { drop(g, m); return; }
    izt = g.far({ maxSide: 768 }, function (w) { var mm = maps(w), d = w.map('depth'), h = w.pass(IZ, uni({ u_a: mm.a, u_b: mm.b, u_c: mm.c, u_dep: d })), o = w.blur(B * 0.0075, { source: h }); w.release(h); w.release(d); drop(w, mm); return o; });
    if (p.rays > 0 && p.place === 'ahead') ray = g.far({ maxSide: 640 }, function (w) { var mm = maps(w), d = w.map('depth'), h = w.pass(LOW, { u_a: mm.a, u_b: mm.b, u_c: mm.c, u_dep: d }), r = w.pass(SHAFT, { u_src: h, u_sun: sun }), o = w.blur(B * 0.003, { source: r }); w.release(h); w.release(r); w.release(d); drop(w, mm); return o; });
    if (p.shadows > 0 && geo) vis = g.far({ maxSide: 1280 }, function (w) {
      var mm = maps(w), d = w.map('depth'), f0 = w.map('areas', { set: 'd' }), g0 = w.map('areas', { set: 'e' }), f1 = w.blur(B * 0.008, { source: f0 }), f2 = w.blur(B * 0.035, { source: f0 }), g1 = w.blur(B * 0.008, { source: g0 }), g2 = w.blur(B * 0.035, { source: g0 });
      var fig = new Float32Array(24); G.figures.forEach(function (f, i) { if (f) fig.set([f.iz, f.x, f.stands ? 1 : 0, 0.16], i * 4); });
      /* The sun's radius is 0.267 degrees, tan 0.0047; haze and big lamps spread it. */
      var o = w.pass(VIS, uni({ u_a: mm.a, u_b: mm.b, u_c: mm.c, u_dep: d, u_f0: f0, u_f1: f1, u_f2: f2, u_g0: g0, u_g1: g1, u_g2: g2, u_fig: fig, u_pen: 0.0047 + p.softness * p.softness * 0.2, u_march: 0.85 }));
      [f1, f2, g1, g2, f0, g0, d].forEach(function (x) { w.release(x); }); drop(w, mm); return o;
    });
    var am = lin(g, p.ambient), st = null; try { st = g.stats(); } catch (e) { st = null; }
    var lm = st && st.mean && typeof st.mean.luma === 'number' ? Math.max(0.02, FX.math.srgbToLinear(Math.min(1, Math.max(0, st.mean.luma)))) : 0.18;
    var out = g.pass(SUN, uni({ u_a: m.a, u_b: m.b, u_c: m.c, u_low: lo, u_n: nw, u_ray: ray || lo, u_iz: izt, u_vis: vis || lo, u_sun: sun, u_col: kelvin(p.temperature), u_amb: am, u_i: p.intensity, u_rim: p.rim, u_haze: p.haze, u_rays: ray ? p.rays : 0, u_shade: p.shade, u_spread: p.spread, u_relief: p.relief, u_lm: lm, u_e: 0.006, u_shw: vis ? p.shadows : 0, u_main: G.main, u_back: p.place === 'behind' ? 1 : 0 }));
    drop(g, m); [lo, nw, izt, ray, vis].forEach(function (x) { if (x) g.release(x); });
    return out;
  };

  /* ---------- lamp-light ---------- */
  var EMIT = 'float emit(vec3 c, vec3 A, vec3 B, vec3 C){ float m = max(c.r, max(c.g, c.b)); float other = clamp(1.0 - A.r * 1.5 - A.g - C.g, 0.0, 1.0); return smoothstep(0.3, 0.85, m) * clamp(C.g * 1.6 + other * u_wide * smoothstep(0.55, 0.95, m), 0.0, 1.0); }\n';
  var GAIN = 'uniform vec3 u_gain; uniform float u_calm, u_fill; vec3 neu(vec3 c){ float l = luma(c); c.b = max(c.b, c.g * u_fill); vec3 q = c * u_gain; q /= max(luma(q), 1e-6); return l * pow(max(q, 0.0), vec3(1.0 - 0.3 * u_calm)); }\n';
  var LGL = HEAD + 'uniform float u_wide, u_tint; uniform vec3 u_col;\n' + EMIT + GAIN + 'vec4 fx(){ vec4 s = texture(u_src, v_uv); vec3 c0 = s.a > 0.0 ? s.rgb / s.a : vec3(0.0); float e = emit(c0, texture(u_a, v_uv).rgb, texture(u_b, v_uv).rgb, texture(u_c, v_uv).rgb); vec3 c = neu(c0); return vec4(mix(c, u_col * luma(c), u_tint) * e, 1.0); }';
  var LAMP = HEAD + ROLL + 'uniform sampler2D u_g1, u_g2, u_g3; uniform float u_wide, u_tint, u_glow; uniform vec3 u_col;\n' + EMIT + GAIN +
    'vec4 fx(){ vec4 s = src(v_uv); float a = s.a; if (a <= 0.0) return s; vec3 c0 = max(s.rgb / a, 0.0); vec2 q = clamp(boxUV(), 0.0, 1.0); vec3 A = texture(u_a, v_uv).rgb; float e = emit(c0, A, texture(u_b, v_uv).rgb, texture(u_c, v_uv).rgb);\n' +
    '  vec3 c = neu(c0); float l = luma(c); vec3 lc = mix(u_col * l, vec3(l), smoothstep(0.55, 1.0, l) * 0.75); c = mix(c, lc, e * u_tint);\n' +
    '  vec3 gl = texture(u_g1, q).rgb * 0.45 + texture(u_g2, q).rgb * 0.6 + texture(u_g3, q).rgb * 0.9; c += gl * u_glow * (1.0 - 0.5 * A.r); return vec4(roll(c) * a, a); }';
  DRAW['lamp-light'] = function (g, p) {
    if (!(p.neutral > 0) && !(p.tint > 0) && !(p.glow > 0)) return;
    var m = maps(g); if (!m) return;
    var B = Math.max(g.box.w, g.box.h), k = lin(g, p.cast), kl = 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2] || 1, gain = k.map(function (v) { return Math.pow(Math.min(9, Math.max(0.3, kl / Math.max(v, 1e-3))), p.neutral); });
    /* A strong cast leaves little of the weakest channel, so what is put back is calmed towards grey, and blue that the sensor lost is filled in from green in the
     * proportion the light itself has. */
    var fill = k[2] < k[1] ? 0.86 * p.neutral * k[2] / Math.max(k[1], 1e-3) : 0;
    var calm = p.neutral * Math.min(1, Math.max(0, Math.log(Math.max(k[0], k[1], k[2]) / Math.max(Math.min(k[0], k[1], k[2]), 1e-3)) / 2.2));
    var c = lin(g, p.color), cl = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] || 1, col = c.map(function (v) { return v / cl; });
    var gl = [0.006, 0.024, 0.085].map(function (s) { return p.glow > 0 ? g.far({ maxSide: s < 0.01 ? 768 : 384 }, function (w) { var mm = maps(w), h = w.pass(LGL, { u_a: mm.a, u_b: mm.b, u_c: mm.c, u_wide: p.wide, u_tint: p.tint, u_col: col, u_gain: gain, u_calm: calm, u_fill: fill }), o = w.blur(B * s * p.size, { source: h }); w.release(h); drop(w, mm); return o; }) : null; });
    var out = g.pass(LAMP, { u_a: m.a, u_b: m.b, u_c: m.c, u_g1: gl[0] || m.a, u_g2: gl[1] || m.a, u_g3: gl[2] || m.a, u_glow: gl[0] ? p.glow : 0, u_wide: p.wide, u_tint: p.tint, u_col: col, u_gain: gain, u_calm: calm, u_fill: fill });
    drop(g, m); gl.forEach(function (h) { if (h) g.release(h); });
    return out;
  };
  FX._lightDraw = DRAW;
})(window);
