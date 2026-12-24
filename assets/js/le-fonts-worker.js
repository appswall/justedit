/* JustEdit: le-fonts-sfnt.js off the page's thread. LE.fonts.bytes() sends the woff2 slices of one face and gets back the
   TrueType bytes. Making one weight of a variable font redraws every glyph (up to half a second on a slow phone), which must
   not stop a scroll. If this worker cannot start, le-fonts.js does the same work on the page. */
'use strict';
self.window = self;
importScripts('../vendor/fontkit.umd.min.js', '../vendor/woff2-decode.js', 'le-fonts-sfnt.js');
self.onmessage = function (e) {
  var m = e.data;
  Promise.all(m.files.map(function (b) { return self.LEFontSfnt.decode(b); })).then(function (ttfs) {
    var out = self.LEFontSfnt.build(ttfs, { wght: m.wght, opsz: m.opsz }), whole = out.byteOffset === 0 && out.byteLength === out.buffer.byteLength ? out : out.slice();
    self.postMessage({ id: m.id, bytes: whole }, [whole.buffer]);
  }).catch(function (err) { self.postMessage({ id: m.id, error: String((err && err.message) || err) }); });
};
