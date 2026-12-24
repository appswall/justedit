/* JustEdit: Auto, the one-tap fix for a photo's light and colour. One copy for everybody: Edit photo, AI tools, Batch edit
 * and the agents. No page, no panel and no other file is needed.
 *
 *   LE.photoAuto.measure(picture)  picture: { data, width, height } (ImageData; a small copy, 160 px, is plenty)
 *     → { adjust: { exposure, shadows, contrast, vibrance, warmth, tint }, words: ['brighter', 'less yellow'], tone, cast }
 *     adjust holds only the Adjust sliders that need moving (the studio's own ranges), {} when the photo is fine.
 *   LE.photoAuto.say(words)        the line to show
 *   LE.photoAuto.run(c, layerId, { toggle })   the Design Studio's button: one undo step, the line, and with toggle a second
 *     tap that puts the photo back while Auto's values are still as it left them. on(c, id): is Auto on?
 *
 * What it never does: darken, touch a white backdrop, or add the same recipe to every photo. It reads percentiles, not the
 * average, because a product on white is meant to be bright. Sharpness is left alone: a small copy cannot tell. */
(function (root, make) {
  var api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.LE = root.LE || {}; root.LE.photoAuto = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function measure(pic) {
    var d = pic.data, hist = new Uint32Array(256), histM = new Uint32Array(256), n = 0, chroma = 0, i, r, g, b, l;
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;   /* the see-through part of a cut-out is no part of the photo */
      r = d[i]; g = d[i + 1]; b = d[i + 2];
      hist[Math.round(0.299 * r + 0.587 * g + 0.114 * b)]++;
      histM[Math.max(r, g, b)]++;   /* the strongest channel is the first to burn out */
      chroma += Math.max(r, g, b) - Math.min(r, g, b);
      n++;
    }
    var out = { adjust: {}, words: [], tone: null, cast: { warm: 0, green: 0 } };
    if (n < 16) return out;
    chroma /= n * 255;
    var at = function (q, of) { var t = q * n, c = 0; for (var k = 0; k < 256; k++) { c += (of || hist)[k]; if (c >= t) return k / 255; } return 1; };
    var tone = out.tone = { p1: at(0.01), p5: at(0.05), p50: at(0.5), p95: at(0.95), p99: at(0.99), chroma: chroma };
    var a = out.adjust;

    /* Dark: open it up, never so far that the brightest parts burn out. What exposure cannot give, Shadows gives. */
    var ev = 0;
    if (tone.p50 < 0.4) {
      var want = Math.log(0.44 / Math.max(0.06, tone.p50)) / Math.LN2 * 0.7;
      ev = clamp(Math.min(want, Math.log(0.985 / Math.max(0.05, at(0.995, histM))) / Math.LN2), 0, 0.9);
      ev = ev < 0.08 ? 0 : Math.round(ev * 100) / 100;
      var sh = Math.round(clamp((want - ev) * 8, 0, 8));
      if (ev) a.exposure = ev;
      if (sh >= 3) a.shadows = sh;
      if (ev || sh >= 3) out.words.push('brighter');
    }
    /* Flat: more contrast, as far as both ends have room. */
    var k = Math.pow(2, ev), range = (tone.p95 - tone.p5) * k;
    if (range < 0.6 && n > 64 && tone.p95 - tone.p5 > 0.04) {
      var hi = tone.p99 * k * 255 - 128, lo = 128 - tone.p1 * k * 255;
      var room = Math.min(hi > 0 ? 124 / hi : 9, lo > 0 ? 124 / lo : 9);
      var ct = Math.round(clamp(Math.min((0.6 - range) * 60, (room - 1) * 100), 0, 20));
      if (ct >= 3) { a.contrast = ct; out.words.push('clearer'); }
    }
    /* Dull, but not black and white. */
    if (chroma > 0.02 && chroma < 0.1) { a.vibrance = Math.round(8 + (0.1 - chroma) * 150); out.words.push('more colourful'); }

    /* The colour of the light. Two readings have to agree, or it is the subject that is coloured (leaves, a red wall): the
       brightest tenth, which should be near white, and nearly every other pixel leaning the same way. Half of it is taken
       out: warm light is often wanted. A clean white in the photo says that the light was white. */
    var top = at(0.9) * 255 - 1, br = 0, bg = 0, bb = 0, bn = 0, white = 0, sr = 0, sg = 0, sb = 0, sn = 0, warm = 0, cool = 0, green = 0, pink = 0;
    for (i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      r = d[i]; g = d[i + 1]; b = d[i + 2]; l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (Math.min(r, g, b) > 240) white++;
      if (l >= top) { br += r; bg += g; bb += b; bn++; }
      if (l < 38) continue;
      sr += r; sg += g; sb += b; sn++;
      var w = r - b, e = g - (r + b) / 2;
      if (w > l * 0.05) warm++; else if (w < -l * 0.05) cool++;
      if (e > l * 0.03) green++; else if (e < -l * 0.03) pink++;
    }
    if (bn && sn > n * 0.2 && white < n * 0.02) {
      var agree = function (x, y, share) { return x * y > 0 && share > sn * 0.85 ? (Math.abs(x) < Math.abs(y) ? x : y) : 0; };
      var wm = agree((br - bb) / bn, (sr - sb) / sn, (br > bb) ? warm : cool);
      var gm = agree((bg - (br + bb) / 2) / bn, (sg - (sr + sb) / 2) / sn, bg > (br + bb) / 2 ? green : pink);
      out.cast = { warm: wm, green: gm };
      /* these sliders move black as far as white: a photo with much black in it would turn blue in the shadows */
      var keep = clamp(1 - (1 - sn / n) * 5, 0, 1);
      wm *= keep; gm *= keep;
      /* a warmth step moves red and blue 1.15 levels apart each way; a tint step moves green one level */
      var wa = Math.abs(wm) < 22 ? 0 : Math.round(clamp(-wm / 2.3 / 2, -20, 20)), ti = Math.abs(gm) < 12 ? 0 : Math.round(clamp(-gm / 2, -8, 8));
      if (wa) { a.warmth = wa; out.words.push(wa < 0 ? 'less yellow' : 'less blue'); }
      if (ti) { a.tint = ti; if (!wa) out.words.push(ti < 0 ? 'less green' : 'less pink'); }
    }
    return out;
  }
  function say(words) { return words.length ? 'Auto: ' + words.join(', ') + '. Fine-tune with the sliders.' : 'This photo already looks good. Nothing changed.'; }
  /* In the studio. What each photo had before Auto, for the second tap (this visit only: undo has it too). */
  var had = {};
  function on(c, id) {
    var l = c.L(id), m = had[id];
    if (!l || !m || m.src !== l.src) return false;
    var a = l.adjust || {};
    return Object.keys(m.set).every(function (k) { return a[k] === m.set[k]; });
  }
  function run(c, id, o) {
    var l = c.L(id), m = l && c.mem[l.src], back = {};
    if (!m) return null;
    if (on(c, id)) {
      if (!o || !o.toggle) { c.toast(say([])); return null; }
      Object.keys(had[id].set).forEach(function (k) { var v = had[id].was[k]; back[k] = v == null ? null : v; });
      delete had[id];
      c.patch(id, { adjust: back });
      c.toast('Auto is off');
      return 'off';
    }
    var small = LE.fit(m.canvas, 160), r = measure(small.getContext('2d').getImageData(0, 0, small.width, small.height)), set = r.adjust;
    if (Object.keys(set).length) {
      had[id] = { src: l.src, was: Object.assign({}, l.adjust || {}), set: set };
      c.patch(id, { adjust: set });
    }
    /* o.said: asked for from AI tools, away from the sliders. It says what was done there, with Undo at hand. */
    if (o && o.said && Object.keys(set).length) c.toast(o.said + (r.words.length ? ': ' + r.words.join(', ') : ''), { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
    else c.toast(say(r.words));
    return r;
  }
  return { measure: measure, say: say, run: run, on: on };
});
