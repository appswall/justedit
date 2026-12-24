'use strict';
/* "frame" of cutout (command line and MCP) → the design operation cutout.frame. The preset names, sizes and checks live with
   the operation (assets/js/le-subject-frame.js, le-cutout-kit.js), so an unknown name is answered there with the list. */
function op(o, LEError) {
  let f = o.frame;
  if (typeof f === 'string') {
    const m = /^\s*(\d{2,5})\s*[x×]\s*(\d{2,5})\s*$/i.exec(f);
    f = m ? { width: Number(m[1]), height: Number(m[2]) } : { preset: f };
  }
  if (!f || typeof f !== 'object' || Array.isArray(f)) throw new LEError('invalid', '"frame" is a preset name (white-square), a size (1200x1500) or { "preset", "width", "height", "fill", "shadow" }.');
  const out = { op: 'cutout.frame', id: 'photo' };
  ['preset', 'width', 'height', 'fill', 'shadow'].forEach((k) => { const v = f[k] != null ? f[k] : k === 'fill' || k === 'shadow' ? o[k] : undefined; if (v != null) out[k] = v; });
  const bg = f.background != null ? f.background : o.background;
  if (bg != null) out.background = bg;
  if (!out.preset && out.width == null && out.height == null) out.preset = 'white-square';
  return out;
}
module.exports = { op };
