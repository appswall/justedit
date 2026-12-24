/* JustEdit: the print resolution written inside a picture file, so "actual size" in a print app is the real size.
   LE.dpi.png(bytes, dpi), LE.dpi.jpeg(bytes, dpi) -> bytes; LE.dpi.withDpi(blob, dpi) -> Promise<Blob> (PNG and JPG; anything
   else comes back as it was). The pixels are not touched. Used by the Design Studio's More options (le-studio-export-more.js)
   and the passport photo page (le-size-tools.js). ES2018, no dependencies. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.dpi) return;
  var crcTable = null;
  function crc32(u8, from, to) {
    if (!crcTable) { crcTable = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crcTable[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = from; i < to; i++) crc = crcTable[(crc ^ u8[i]) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  /* PNG: a pHYs chunk (pixels per metre, unit 1) straight after IHDR; any pHYs already there is dropped. */
  function pngDpi(u8, dpi) {
    if (!(u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47) || !(dpi > 0)) return u8;
    var ppm = Math.round(dpi / 0.0254), parts = [u8.subarray(0, 8)], pos = 8, done = false;
    var chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
    dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
    dv.setUint32(17, crc32(chunk, 4, 17));
    while (pos + 12 <= u8.length) {
      var len = new DataView(u8.buffer, u8.byteOffset + pos, 4).getUint32(0);
      var type = String.fromCharCode(u8[pos + 4], u8[pos + 5], u8[pos + 6], u8[pos + 7]);
      var end = pos + 12 + len;
      if (type !== 'pHYs') parts.push(u8.subarray(pos, end));
      if (type === 'IHDR' && !done) { parts.push(chunk); done = true; }
      pos = end;
    }
    var size = parts.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(size), at = 0;
    parts.forEach(function (p) { out.set(p, at); at += p.length; });
    return out;
  }
  /* JPEG: the JFIF header's units (1 = per inch) and density; a header is added when the encoder wrote none. */
  function jpegDpi(u8, dpi) {
    if (!(u8[0] === 0xFF && u8[1] === 0xD8) || !(dpi > 0)) return u8;
    var d = Math.min(65535, Math.round(dpi));
    var has = u8[2] === 0xFF && u8[3] === 0xE0 && u8[6] === 0x4A && u8[7] === 0x46 && u8[8] === 0x49 && u8[9] === 0x46 && u8[10] === 0;
    var out;
    if (has) out = new Uint8Array(u8);
    else {
      out = new Uint8Array(u8.length + 18);
      out.set(u8.subarray(0, 2), 0);
      out.set([0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0], 2);
      out.set(u8.subarray(2), 20);
    }
    out[13] = 1; out[14] = d >> 8; out[15] = d & 255; out[16] = d >> 8; out[17] = d & 255;
    return out;
  }
  function withDpi(blob, dpi) {
    if (!(dpi > 0) || !blob || (blob.type !== 'image/png' && blob.type !== 'image/jpeg')) return Promise.resolve(blob);
    return blob.arrayBuffer().then(function (buf) {
      var u8 = new Uint8Array(buf);
      return new Blob([blob.type === 'image/png' ? pngDpi(u8, dpi) : jpegDpi(u8, dpi)], { type: blob.type });
    });
  }

  LE.dpi = { png: pngDpi, jpeg: jpegDpi, withDpi: withDpi };
})(window);
