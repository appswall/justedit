/* JustEdit: the cut-out kit's mask work, off the page's thread. Started by le-cutout-kit.js (live(), "Precise tools", agent
 * touch-ups) the first time a touch-up runs where OffscreenCanvas can encode; elsewhere the kit does the same work on the page.
 *
 * Everything that used to hold the page for seconds on a phone happens here: reading the photo's and the mask's pixels at up to
 * 4096 px a side, the mask operation itself (le-cutout-kit.js CORE: refine hair, clean colour, shift, smooth, hints, colour,
 * clean, shapes, brush strokes), the mask's statistics and both PNG encodes. The page is sent pictures (ImageBitmap) and gets
 * back two pictures and two files: no pixel loop and no encode is left on its side. The arithmetic is the kit's own, so the
 * result is the same as on the page.
 *
 *   in:  { id, op, f, w, h, s, mask: ImageBitmap | null, extra?: ImageBitmap, photo: ImageBitmap | null, photoKey }  (photo: kept until { op: 'forget' };
 *        extra: a second mask some operations take, cutout.object's model mask of one object)
 *        { id, op: 'preview', photo?, photoKey, mask, rect, mrect, W2, H2, scale, show, smoothPhoto, smoothMask } -> { bitmap, edge, stats }
 *   out: { id, ok, empty?, info, stats, mask: { blob, bitmap }, photo?: { blob, bitmap } }   or { id, ok: false, error }
 */
'use strict';
self.importScripts('le-cutout-kit.js');
var K = self.LECutoutKit;

/* the picture drawn at w x h the way the kit draws it on the page (smoothing on, high quality), and its pixels */
function pixels(bmp, w, h) {
  var c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
/* le-cutout-kit.js alphaPlane: the alpha, or the brightness of a mask with no transparency at all */
function plane(bmp, w, h) {
  var d = pixels(bmp, w, h), n = w * h, a = new Float32Array(n), opaque = true, i;
  for (i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
  for (i = 0; i < n; i++) a[i] = opaque ? (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 : d[i * 4 + 3] / 255;
  return a;
}
/* le-cutout-kit.js planeCanvas: white, alpha = the mask */
function maskRgba(a) {
  var d = new Uint8ClampedArray(a.length * 4);
  for (var i = 0; i < a.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; var v = a[i]; d[i * 4 + 3] = Math.round((v < 0 ? 0 : v > 1 ? 1 : v) * 255); }
  return d;
}
/* a PNG file and a picture of the same pixels */
function picture(rgba, w, h) {
  var c = new OffscreenCanvas(w, h), x = c.getContext('2d');
  x.putImageData(new ImageData(rgba, w, h), 0, 0);
  return c.convertToBlob({ type: 'image/png' }).then(function (blob) { return { blob: blob, bitmap: c.transferToImageBitmap() }; });
}

/* the last photo sent, by asset id: the page sends it once for a touch-up and the previews after it, and says when to forget it */
var kept = { key: '', bmp: null };
function photoOf(m) {
  if (m.photo) { if (kept.bmp && kept.bmp !== m.photo && kept.bmp.close) kept.bmp.close(); kept = { key: m.photoKey || '', bmp: m.photo }; }
  if (!kept.bmp || (m.photoKey && kept.key !== m.photoKey)) throw new Error('The photo was not sent');
  return kept.bmp;
}
/* le-cutout-kit.js preview(), the studio's view: the region drawn at W2 x H2, the mask read the same way, then previewPaint */
function preview(m) {
  var photo = photoOf(m), W2 = m.W2, H2 = m.H2, n = W2 * H2, a = new Float32Array(n), i;
  var c = new OffscreenCanvas(W2, H2), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = m.smoothPhoto; x.imageSmoothingQuality = 'high';
  x.drawImage(photo, m.rect[0], m.rect[1], m.rect[2], m.rect[3], 0, 0, W2, H2);
  var img = x.getImageData(0, 0, W2, H2), d = img.data;
  if (m.mask) {
    var mc = new OffscreenCanvas(W2, H2), mx = mc.getContext('2d', { willReadFrequently: true });
    mx.imageSmoothingEnabled = m.smoothMask; mx.imageSmoothingQuality = 'high';
    mx.drawImage(m.mask, m.mrect[0], m.mrect[1], m.mrect[2], m.mrect[3], 0, 0, W2, H2);
    if (m.mask.close) m.mask.close();
    var md = mx.getImageData(0, 0, W2, H2).data, opaque = true;
    for (i = 3; i < md.length; i += 4) if (md[i] < 255) { opaque = false; break; }
    for (i = 0; i < n; i++) a[i] = opaque ? (0.299 * md[i * 4] + 0.587 * md[i * 4 + 1] + 0.114 * md[i * 4 + 2]) / 255 : md[i * 4 + 3] / 255;
  } else a.fill(1);
  var edge = K.previewPaint(d, a, W2, H2, m.show, m.scale);
  x.putImageData(img, 0, 0);
  var bitmap = c.transferToImageBitmap();
  self.postMessage({ id: m.id, ok: true, bitmap: bitmap, edge: edge, stats: K.stats(a) }, [bitmap]);
}

self.onmessage = function (e) {
  var m = e.data, id = m.id;
  if (m.op === 'forget') { if (kept.bmp && kept.bmp.close) kept.bmp.close(); kept = { key: '', bmp: null }; return; }
  Promise.resolve().then(function () {
    if (m.op === 'preview') return preview(m);
    var run = K.core[m.op];
    if (!run) throw new Error('Unknown touch-up: ' + m.op);
    var rgb = null;
    var ctx = { f: m.f, w: m.w, h: m.h, base: m.mask ? plane(m.mask, m.w, m.h) : null, extra: m.extra ? plane(m.extra, m.w, m.h) : null,
      rgb: function () { if (!rgb) rgb = pixels(photoOf(m), m.w, m.h); return rgb; } };
    if (m.mask && m.mask.close) m.mask.close();
    if (m.extra && m.extra.close) m.extra.close();
    var out = run(ctx, m.s);
    if (!out) return self.postMessage({ id: id, ok: true, empty: true });
    var photo = out.info.photo;
    delete out.info.photo;
    var stats = K.stats(out.a);
    return picture(maskRgba(out.a), m.w, m.h).then(function (mask) {
      return (photo ? picture(photo instanceof Uint8ClampedArray && photo.byteOffset === 0 && photo.length === m.w * m.h * 4 ? photo : new Uint8ClampedArray(photo), m.w, m.h) : Promise.resolve(null)).then(function (ph) {
        var t = [mask.bitmap];
        if (ph) t.push(ph.bitmap);
        self.postMessage({ id: id, ok: true, info: out.info, stats: stats, mask: mask, photo: ph }, t);
      });
    });
  }).catch(function (err) {
    if (m.mask && m.mask.close) m.mask.close();
    if (m.extra && m.extra.close) m.extra.close();
    self.postMessage({ id: id, ok: false, error: String((err && err.message) || err) });
  });
};
