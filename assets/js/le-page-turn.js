/* JustEdit: turning a page by a quarter (deferred module "pageturn").

     LE.pageTurn(page, by) -> a new page document, or null

   `page` is a plain page ({ width, height, layers, ... }), `by` is 90, 180, 270 or -90 (clockwise). The page's sides swap and
   every layer turns with it about the middle of the page, so words stay on the same spot of the picture. Nothing is resized
   or cropped. The page given is not changed. No studio, no canvas: agents can call it on a stored page.

   A page whose layers are laid out for its shape (a collage, a carousel, a maker's page) is not turned: null. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  function r6(v) { return Math.round(v * 1e6) / 1e6 + 0; }
  LE.pageTurn = function (page, by) {
    by = ((Math.round(Number(by)) % 360) + 360) % 360;
    if (!page || !(page.width > 0) || !(page.height > 0) || by % 90 || page.collage || page.carousel || page.maker) return null;
    var d = JSON.parse(JSON.stringify(page)), W = page.width, H = page.height, odd = by % 180 !== 0;
    if (!by) return d;
    if (odd) { d.width = H; d.height = W; }
    (d.layers || []).forEach(function (l) {
      var cx = l.x + l.w / 2, cy = l.y + l.h / 2;
      var nx = by === 90 ? H - cy : by === 180 ? W - cx : cy;
      var ny = by === 90 ? cx : by === 180 ? H - cy : W - cx;
      /* a group is the upright box round its parts (they are in the same list and turn by themselves) */
      if (l.type === 'group') { if (odd) { var t = l.w; l.w = l.h; l.h = t; } } else l.rotation = r6(((Number(l.rotation) || 0) + by) % 360);
      l.x = r6(nx - l.w / 2);
      l.y = r6(ny - l.h / 2);
    });
    if (odd && d.print && d.print.w && d.print.h) { var pw = d.print.w; d.print.w = d.print.h; d.print.h = pw; }
    return d;
  };
})();
