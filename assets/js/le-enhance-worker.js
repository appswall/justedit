/* JustEdit photo enhancer: worker for the full-size light and colour pass (loaded by assets/js/le-enhance.js).
 * In:  { id, type: 'light', width, height, data (RGBA buffer), report, k }   or the same with bitmap (an ImageBitmap) in place of data
 * Out: { id, ok, data }   or { id, ok, bitmap }   or { id, ok: false, error }
 * The AI models run in le-upscale-worker.js. */
(function () {
  'use strict';
  importScripts('le-enhance-core.js');
  self.onmessage = function (e) {
    var m = e.data;
    try {
      /* a picture in (m.bitmap), a picture out: the page neither reads nor writes the pixels (le-enhance.js light) */
      if (m.bitmap) {
        var c = new OffscreenCanvas(m.width, m.height), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(m.bitmap, 0, 0); if (m.bitmap.close) m.bitmap.close();
        var im = x.getImageData(0, 0, m.width, m.height);
        self.LEEnhanceCore.light(im, m.report, m.k);
        x.putImageData(im, 0, 0);
        var b = c.transferToImageBitmap();
        self.postMessage({ id: m.id, ok: true, bitmap: b }, [b]);
        return;
      }
      var px = new Uint8ClampedArray(m.data);
      self.LEEnhanceCore.light({ data: px, width: m.width, height: m.height }, m.report, m.k);
      self.postMessage({ id: m.id, ok: true, data: px.buffer }, [px.buffer]);
    } catch (err) { self.postMessage({ id: m.id, ok: false, error: String(err && err.message || err) }); }
  };
})();
