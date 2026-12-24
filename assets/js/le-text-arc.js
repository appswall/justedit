/* JustEdit: text on an arc (a text layer's `curve`, degrees of sweep), drawn for le-objects.js once it is loaded; it
   loads on the first draw of a curved text and before any export of one. The context is set to the layer's box. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.paintArc) return;
  LE.paintArc = function (ctx, layer, text, fill, spacing) {
    var sweep = (layer.curve || 0) * Math.PI / 180;
    text = text.replace(/\n/g, ' ');
    if (Math.abs(sweep) < 0.02 || !text) return;
    spacing = LE.textSpacing(text, spacing);
    var tw = LE.Scene.textWidth(ctx, text, spacing);
    if (tw < 1) return;
    var r = tw / Math.abs(sweep);
    var mid = sweep > 0 ? -Math.PI / 2 : Math.PI / 2;
    var cx = layer.w / 2 - Math.cos(mid) * r;
    var cy = layer.h / 2 - Math.sin(mid) * r;
    var dir = sweep > 0 ? 1 : -1;
    var angle = mid - (tw / 2) / r * dir;
    text = LE.textPieces(text);   /* whole letters; a joined (Arabic) word is one piece */
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var cw = ctx.measureText(ch).width;
      var step = cw + (i < text.length - 1 ? spacing : 0);
      var a = angle + (step / 2) / r * dir;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.rotate(a + (sweep > 0 ? Math.PI / 2 : -Math.PI / 2));
      ctx.textAlign = 'center';
      if (layer.stroke && layer.stroke.width) {
        ctx.lineWidth = layer.stroke.width;
        ctx.strokeStyle = layer.stroke.color || '#17131F';
        ctx.lineJoin = 'round';
        ctx.strokeText(ch, 0, 0);
      }
      if (fill) { ctx.fillStyle = fill; ctx.fillText(ch, 0, 0); }
      if (layer.underline || layer.strike) {
        ctx.shadowColor = 'transparent';
        LE.Scene.textRules(ctx, layer, -cw / 2, 0, cw);
      }
      ctx.restore();
      angle += step / r * dir;
    }
  };
})(typeof window !== 'undefined' ? window : this);
