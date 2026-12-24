/* JustEdit: the PNG writer behind LE.pngSmall (le-png-small.js), in a worker.
   In:  { id, blob, maxW, colors (2 to 256), dither, jpegQ }
   Out: { id, blob, w, h, colors, exact, photo, jpeg } or { id, error }
   A picture with few enough colours is written with exactly those. Otherwise the colours are reduced: a histogram of
   5- or 6-bit colour and 4-bit opacity boxes, median cut by spread, three rounds of k-means, and flat areas snapped back to their exact
   colour, so a white page stays white. Soft transparent edges keep their opacity (each palette entry has its own).
   Dithering is light Floyd-Steinberg and skips pixels whose colour is in the palette, so text and flat areas stay clean.
   photo: many different colours and nothing transparent; jpeg is then the size of the same picture as a JPEG at jpegQ. */
'use strict';

self.onmessage = function (e) {
  var m = e.data;
  make(m).then(function (r) { r.id = m.id; self.postMessage(r); }, function (x) { self.postMessage({ id: m.id, error: String((x && x.message) || x) }); });
};

async function make(m) {
  var bmp = await createImageBitmap(m.blob);
  var w = bmp.width, h = bmp.height;
  if (m.maxW > 0 && w > m.maxW) { h = Math.max(1, Math.round(h * m.maxW / w)); w = m.maxW; }
  var c = new OffscreenCanvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
  var im = ctx.getImageData(0, 0, w, h), px = new Uint32Array(im.data.buffer);
  var few = exact(px, m.colors), pal, idx, photo = false, jpeg = 0;
  if (few) { pal = few; idx = mapExact(px, few); }
  else {
    var H = histogram(px, 5);
    if (H.used < m.colors) H = histogram(px, 6);   /* few hues (a grey scan, say): finer boxes keep more of its shades */
    photo = H.opaque && H.used > 400 && H.runs < 0.35;   /* a screenshot has long runs of one colour; a photo has not */
    if (photo && m.jpegQ) { try { jpeg = (await c.convertToBlob({ type: 'image/jpeg', quality: m.jpegQ })).size; } catch (x) { jpeg = 0; } }
    pal = palette(H, m.colors);
    idx = m.dither ? mapDither(im.data, w, h, pal) : mapNear(px, pal);
  }
  c.width = c.height = 1; im = px = null;
  return { blob: await write(idx, w, h, pal), w: w, h: h, colors: pal.length, exact: !!few, photo: photo, jpeg: jpeg };
}

/* Pixels are read as one 32-bit number, lowest byte first: r, g, b, a. A fully transparent pixel is always 0. */
function exact(px, max) {
  var seen = new Map(), last = -1;
  for (var i = 0; i < px.length; i++) {
    var v = px[i] >>> 24 ? px[i] : 0;
    if (v === last) continue;
    last = v;
    if (!seen.has(v)) { if (seen.size === max) return null; seen.set(v, 1); }
  }
  return order([].slice.call(Array.from(seen.keys())));
}
/* See-through colours first, so the opacity list in the file stays short. */
function order(l) { return l.sort(function (a, b) { return (a >>> 24) - (b >>> 24) || lum(a) - lum(b); }); }
function lum(v) { return (v & 255) * 3 + (v >>> 8 & 255) * 6 + (v >>> 16 & 255); }
function mapExact(px, pal) {
  var at = new Map(), out = new Uint8Array(px.length), last = -1, li = 0;
  pal.forEach(function (v, i) { at.set(v, i); });
  for (var i = 0; i < px.length; i++) { var v = px[i] >>> 24 ? px[i] : 0; if (v !== last) { last = v; li = at.get(v); } out[i] = li; }
  return out;
}

function histogram(px, bits) {
  var SHIFT = 8 - bits, B2 = bits * 2, B3 = bits * 3, BOXES = 1 << B3 + 4, runs = 0;
  var n = new Uint32Array(BOXES), slot = new Int32Array(BOXES).fill(-1), used = 0, opaque = true, clear = 0, i, v, a;
  for (i = 0; i < px.length; i++) {
    v = px[i]; a = v >>> 24;
    if (i && v === px[i - 1]) runs++;
    if (a !== 255) { opaque = false; if (!a) { clear++; continue; } }
    var k = (v & 255) >> SHIFT | (v >>> 8 & 255) >> SHIFT << bits | (v >>> 16 & 255) >> SHIFT << B2 | a >> 4 << B3;
    if (!n[k]++) slot[k] = used++;
  }
  /* per box: the sums, and the colour most of its pixels have (majority vote) */
  var cnt = new Float64Array(used), r = new Float64Array(used), g = new Float64Array(used), b = new Float64Array(used), al = new Float64Array(used);
  var top = new Uint32Array(used), vote = new Int32Array(used);
  for (i = 0; i < px.length; i++) {
    v = px[i]; a = v >>> 24;
    if (!a) continue;
    var s = slot[(v & 255) >> SHIFT | (v >>> 8 & 255) >> SHIFT << bits | (v >>> 16 & 255) >> SHIFT << B2 | a >> 4 << B3];
    cnt[s]++; r[s] += v & 255; g[s] += v >>> 8 & 255; b[s] += v >>> 16 & 255; al[s] += a;
    if (top[s] === v) vote[s]++; else if (vote[s] === 0) { top[s] = v; vote[s] = 1; } else vote[s]--;
  }
  /* colours are compared as they show: weighted by how solid they are */
  for (s = 0; s < used; s++) { var c = cnt[s], o = al[s] / c / 255; r[s] = r[s] / c * o; g[s] = g[s] / c * o; b[s] = b[s] / c * o; al[s] = al[s] / c; }
  return { n: used, used: used, cnt: cnt, d: [r, g, b, al], top: top, vote: vote, opaque: opaque, clear: clear, runs: runs / px.length };
}

function palette(H, max) {
  var want = max - (H.clear ? 1 : 0), d = H.d, W = [1, 1.4, 0.8, 1.2], ids = new Int32Array(H.n), i, k, a;
  for (i = 0; i < H.n; i++) ids[i] = i;
  function box(from, to) {
    var best = { from: from, to: to, axis: 0, score: -1, at: 0 };
    if (to - from < 2) return best;
    for (var ax = 0; ax < 4; ax++) {
      var v = d[ax], sum = 0, sq = 0, c = 0;
      for (var j = from; j < to; j++) { var w = H.cnt[ids[j]], x = v[ids[j]]; c += w; sum += w * x; sq += w * x * x; }
      var spread = (sq - sum * sum / c) * W[ax];
      if (spread > best.score) { best.score = spread; best.axis = ax; best.at = sum / c; }
    }
    return best;
  }
  var boxes = [box(0, H.n)];
  while (boxes.length < want) {
    var bi = -1, bs = 1e-6;
    for (i = 0; i < boxes.length; i++) if (boxes[i].score > bs) { bs = boxes[i].score; bi = i; }
    if (bi < 0) break;
    var B = boxes[bi], v = d[B.axis], lo = B.from, hi = B.to - 1;
    while (lo <= hi) { if (v[ids[lo]] <= B.at) lo++; else { var t = ids[lo]; ids[lo] = ids[hi]; ids[hi] = t; hi--; } }
    if (lo === B.from || lo === B.to) { B.score = 0; continue; }
    boxes[bi] = box(B.from, lo); boxes.push(box(lo, B.to));
  }
  var K = boxes.length, C = [0, 1, 2, 3].map(function () { return new Float64Array(K); }), own = new Int32Array(H.n);
  boxes.forEach(function (b, bi2) { for (var j = b.from; j < b.to; j++) own[ids[j]] = bi2; });
  for (var round = 0; round < 4; round++) {
    var c = new Float64Array(K), S = [0, 1, 2, 3].map(function () { return new Float64Array(K); });
    for (i = 0; i < H.n; i++) { k = own[i]; c[k] += H.cnt[i]; for (a = 0; a < 4; a++) S[a][k] += H.cnt[i] * d[a][i]; }
    for (k = 0; k < K; k++) if (c[k]) for (a = 0; a < 4; a++) C[a][k] = S[a][k] / c[k];
    if (round === 3) break;
    for (i = 0; i < H.n; i++) {
      var bd = Infinity;
      for (k = 0; k < K; k++) {
        var x0 = d[0][i] - C[0][k], x1 = d[1][i] - C[1][k], x2 = d[2][i] - C[2][k], x3 = d[3][i] - C[3][k], q = x0 * x0 * W[0] + x1 * x1 * W[1] + x2 * x2 * W[2] + x3 * x3 * W[3];
        if (q < bd) { bd = q; own[i] = k; }
      }
    }
  }
  /* a flat area (one exact colour with more than a third of an entry's pixels) keeps that exact colour */
  var lead = new Int32Array(K).fill(-1);
  for (i = 0; i < H.n; i++) { k = own[i]; if (H.vote[i] * 3 > c[k] && (lead[k] < 0 || H.vote[i] > H.vote[lead[k]])) lead[k] = i; }
  var out = new Map();
  if (H.clear) out.set(0, 1);
  for (k = 0; k < K; k++) {
    if (!c[k]) continue;
    if (lead[k] >= 0) { out.set(H.top[lead[k]], 1); continue; }
    var A = Math.max(1, Math.min(255, Math.round(C[3][k]))), o = 255 / A;
    var by = function (z) { return Math.max(0, Math.min(255, Math.round(z * o))); };
    out.set((by(C[0][k]) | by(C[1][k]) << 8 | by(C[2][k]) << 16 | A << 24) >>> 0, 1);
  }
  return order(Array.from(out.keys()));
}

/* Nearest palette entry, with a cache of colours already looked up. */
function finder(pal) {
  var K = pal.length, R = new Float32Array(K), G = new Float32Array(K), B = new Float32Array(K), A = new Float32Array(K);
  pal.forEach(function (v, i) { var a = v >>> 24, o = a / 255; R[i] = (v & 255) * o; G[i] = (v >>> 8 & 255) * o; B[i] = (v >>> 16 & 255) * o; A[i] = a; });
  var key = new Uint32Array(65536), val = new Uint8Array(65536), full = new Uint8Array(65536);
  return function (v) {
    var h = (Math.imul(v, 0x9E3779B1) >>> 16);
    if (full[h] && key[h] === v) return val[h];
    var a = v >>> 24, o = a / 255, r = (v & 255) * o, g = (v >>> 8 & 255) * o, b = (v >>> 16 & 255) * o, bi = 0, bd = Infinity;
    for (var i = 0; i < K; i++) {
      var x = r - R[i], y = g - G[i], z = b - B[i], t = a - A[i], q = x * x + y * y * 1.4 + z * z * 0.8 + t * t * 1.2;
      if (q < bd) { bd = q; bi = i; if (!q) break; }
    }
    key[h] = v; val[h] = bi; full[h] = 1;
    return bi;
  };
}
function mapNear(px, pal) {
  var near = finder(pal), out = new Uint8Array(px.length), last = -1, li = 0;
  for (var i = 0; i < px.length; i++) { var v = px[i] >>> 24 ? px[i] : 0; if (v !== last) { last = v; li = near(v); } out[i] = li; }
  return out;
}
function mapDither(p, w, h, pal) {
  var near = finder(pal), out = new Uint8Array(w * h), row = new Float32Array((w + 2) * 3), next = new Float32Array((w + 2) * 3), F = 0.6;
  var cl = function (x) { return x < 0 ? 0 : x > 255 ? 255 : x | 0; };
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, a = p[i + 3], e = (x + 1) * 3;
      if (!a) { out[i >> 2] = near(0); continue; }
      var raw = (p[i] | p[i + 1] << 8 | p[i + 2] << 16 | a << 24) >>> 0, k = near(raw);
      if (pal[k] === raw) { out[i >> 2] = k; continue; }   /* the colour is there: nothing to spread, nothing taken in */
      var r = p[i] + row[e], g = p[i + 1] + row[e + 1], b = p[i + 2] + row[e + 2];
      k = near((cl(r + 0.5) | cl(g + 0.5) << 8 | cl(b + 0.5) << 16 | a << 24) >>> 0);
      out[i >> 2] = k;
      var v = pal[k], er = (r - (v & 255)) * F, eg = (g - (v >>> 8 & 255)) * F, eb = (b - (v >>> 16 & 255)) * F;
      if (Math.abs(er) + Math.abs(eg) + Math.abs(eb) > 60) continue;   /* a hard edge, not a gradient */
      row[e + 3] += er * 0.4375; row[e + 4] += eg * 0.4375; row[e + 5] += eb * 0.4375;
      next[e - 3] += er * 0.1875; next[e - 2] += eg * 0.1875; next[e - 1] += eb * 0.1875;
      next[e] += er * 0.3125; next[e + 1] += eg * 0.3125; next[e + 2] += eb * 0.3125;
      next[e + 3] += er * 0.0625; next[e + 4] += eg * 0.0625; next[e + 5] += eb * 0.0625;
    }
    var t = row; row = next; next = t; next.fill(0);
  }
  return out;
}

/* ---------- The file ---------- */
var CRC = null;
function crc(parts) {
  if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; CRC[n] = c >>> 0; } }
  var x = 0xFFFFFFFF;
  parts.forEach(function (u) { for (var i = 0; i < u.length; i++) x = CRC[(x ^ u[i]) & 255] ^ x >>> 8; });
  return (x ^ 0xFFFFFFFF) >>> 0;
}
function chunk(name, data) {
  var t = new Uint8Array([name.charCodeAt(0), name.charCodeAt(1), name.charCodeAt(2), name.charCodeAt(3)]), len = new Uint8Array(4), sum = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length); new DataView(sum.buffer).setUint32(0, crc([t, data]));
  return [len, t, data, sum];
}
async function write(idx, w, h, pal) {
  var bits = pal.length <= 2 ? 1 : pal.length <= 4 ? 2 : pal.length <= 16 ? 4 : 8, per = 8 / bits, line = Math.ceil(w / per);
  var raw = new Uint8Array((line + 1) * h);   /* filter 0 on every line: the best one for a palette */
  for (var y = 0, o = 0, i = 0; y < h; y++) {
    o++;
    if (bits === 8) { raw.set(idx.subarray(i, i + w), o); i += w; }
    else for (var x = 0; x < w; x++, i++) raw[o + (x / per | 0)] |= idx[i] << 8 - bits * (x % per + 1);
    o += line;
  }
  var z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  var head = new Uint8Array(13), dv = new DataView(head.buffer), plte = new Uint8Array(pal.length * 3), clear = 0;
  dv.setUint32(0, w); dv.setUint32(4, h); head[8] = bits; head[9] = 3;
  pal.forEach(function (v, k) { plte[k * 3] = v & 255; plte[k * 3 + 1] = v >>> 8 & 255; plte[k * 3 + 2] = v >>> 16 & 255; if (v >>> 24 < 255) clear = k + 1; });
  var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])].concat(chunk('IHDR', head), chunk('PLTE', plte));
  if (clear) parts = parts.concat(chunk('tRNS', new Uint8Array(pal.slice(0, clear).map(function (v) { return v >>> 24; }))));
  return new Blob(parts.concat(chunk('IDAT', z), chunk('IEND', new Uint8Array(0))), { type: 'image/png' });
}
