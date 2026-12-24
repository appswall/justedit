/* Shape warp keeps its detail (assets/js/fx/le-fx-retouch.js, the fuse hook in le-fx-gl.js). Each case warps a picture whose
   exact warp is known (a sum of sines defined in linear light) and compares the render with that exact result inside the
   ellipse: rmse in 8-bit levels, and "detail", the render's high-frequency energy over the exact result's (1 = all kept).
   Before this change: one warp kept 87 to 91 % (rmse 6.5 to 8), two 80 % (rmse 10.7), three 77 % (rmse 11.4), every hard
   edge rang, and a wide stack on a large picture fell back to half resolution. */
'use strict';
const fx = require('./lib/fx');
const cases = {};

async function measure(page, sets) {
  return page.evaluate((sets) => {
    const W = 640, H = 480;
    const F = [[0.07, 0.03, 0.3], [0.13, -0.09, 1.1], [0.21, 0.05, 2.0], [0.29, 0.11, 0.7], [0.36, -0.02, 2.6], [0.03, 0.31, 1.7], [0.11, 0.24, 0.2]];
    const P = (x, y) => { let v = 0; for (const f of F) v += Math.sin(2 * Math.PI * (f[0] * x + f[1] * y) + f[2]); const c = Math.max(0, Math.min(1, 0.5 + 0.8 * v / F.length)); return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
    const draw = (fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = Math.round(Math.max(0, Math.min(1, fn(i + 0.5, j + 0.5))) * 255), k = (j * W + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; im.data[k + 3] = 255; }
      x.putImageData(im, 0, 0); return c; };
    /* The effect's backward map, as documented in le-fx-retouch.js. */
    const map = (p, x, y) => {
      const cx = p.center.x * W, cy = p.center.y * H, rx = p.rx * W, ry = p.ry * H, th = (p.rotation || 0) * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
      const dx = x - cx, dy = y - cy, lx = dx * cs + dy * sn, ly = -dx * sn + dy * cs, r2 = (lx / rx) ** 2 + (ly / ry) ** 2;
      if (r2 >= 1) return [x, y];
      const w = (1 - r2) ** 2, a = p.amount / 200;
      if (p.mode === 'scale') return [x - dx * a * w, y - dy * a * w];
      if (p.mode === 'squeeze') { const lo = lx * (1 - a * w); return [cx + lo * cs - ly * sn, cy + lo * sn + ly * cs]; }
      const v = a * 2 * rx * w, an = (p.angle || 0) * Math.PI / 180; return [x - Math.cos(an) * v, y - Math.sin(an) * v];
    };
    const src = draw(P);
    const err = (a, b) => { const p = a.getContext('2d').getImageData(0, 0, W, H).data, q = b.getContext('2d').getImageData(0, 0, W, H).data; let s = 0, n = 0, hp = 0, hq = 0;
      for (let j = 2; j < H - 2; j++) for (let i = 2; i < W - 2; i++) { const k = (j * W + i) * 4, dx = (i + 0.5) / W - 0.5, dy = (j + 0.5) / H - 0.5; if (dx * dx + dy * dy > 0.12) continue;
        const e = p[k] - q[k]; s += e * e; n++;
        const lap = (d) => Math.abs(4 * d[k] - d[k - 4] - d[k + 4] - d[k - W * 4] - d[k + W * 4]); hp += lap(p); hq += lap(q); }
      return { rmse: +Math.sqrt(s / n).toFixed(2), detail: +(hp / hq).toFixed(3) }; };
    const out = {};
    for (const k in sets) {
      const got = window.LE.fx.apply(src, { fx: sets[k].map((p) => ({ type: 'shape-warp', p })) });
      out[k] = err(got, draw((x, y) => { let q = [x, y]; for (let i = sets[k].length - 1; i >= 0; i--) q = map(sets[k][i], q[0], q[1]); return P(q[0], q[1]); }));
    }
    return out;
  }, sets);
}
const E = { center: { x: 0.5, y: 0.5 }, rx: 0.35, ry: 0.35, rotation: 0, angle: 0 };
const W1 = (mode, amount, more) => Object.assign({ mode, amount }, E, more || {});

cases['one warp: every mode keeps at least 93 % of the detail and stays close to the exact warp'] = async ({ browser, base, h }) => {
  const page = await fx.page(browser, base);
  const r = await measure(page, { 'narrow -30': [W1('squeeze', -30)], 'widen 30': [W1('squeeze', 30)], 'bloat 40': [W1('scale', 40)], 'pinch -40': [W1('scale', -40)], 'shift 30': [W1('shift', 30, { angle: 20 })], 'tiny 3': [W1('squeeze', 3)], 'rotated 40': [W1('scale', 40, { rotation: 30, rx: 0.3, ry: 0.2 })] });
  for (const k in r) {
    h.assert(r[k].detail >= 0.93, k + ' keeps the detail: ' + JSON.stringify(r[k]));
    h.assert(r[k].rmse <= 6, k + ' is close to the exact warp: ' + JSON.stringify(r[k]));
  }
  h.assert.noErrors(page);
};

cases['stacked warps resample once: two and three entries are as sharp as one'] = async ({ browser, base, h }) => {
  const page = await fx.page(browser, base);
  const r = await measure(page, {
    one: [W1('squeeze', -30)],
    two: [W1('squeeze', -30), W1('scale', 30)],
    three: [W1('squeeze', -20), W1('scale', 20), W1('shift', 15, { angle: 90 })],
    nine: Array.from({ length: 9 }, (_, i) => W1(['squeeze', 'scale', 'shift'][i % 3], 6 + i, { angle: i * 40 }))
  });
  for (const k of ['two', 'three', 'nine']) {
    h.assert(r[k].detail >= 0.93, k + ' warps keep the detail: ' + JSON.stringify(r[k]));
    h.assert(r[k].rmse <= Math.max(6, r.one.rmse * 1.25), k + ' warps are as close as one: ' + JSON.stringify(r[k]) + ' vs ' + JSON.stringify(r.one));
  }
  /* A stack broken by an entry that is not plain (half amount) still renders, in two runs around it. */
  const broken = await page.evaluate(() => {
    const c = window.fxT.card(256, 192), FX = window.LE.fx, p = { mode: 'scale', amount: 40, center: { x: 0.5, y: 0.5 }, rx: 0.3, ry: 0.3 };
    const a = FX.apply(c, { fx: [{ type: 'shape-warp', p }, { type: 'shape-warp', p, amount: 0.5 }, { type: 'shape-warp', p }] });
    const b = FX.apply(c, { fx: [{ type: 'shape-warp', p }, { type: 'shape-warp', p }] });
    const d = (x) => Array.from(x.getContext('2d').getImageData(128, 80, 1, 1).data);
    return { a: d(a), b: d(b), w: a.width };
  });
  h.assert(broken.w === 256 && broken.a.join() !== broken.b.join(), 'a half-amount entry between two warps is drawn on its own: ' + JSON.stringify(broken));
  h.assert.noErrors(page);
};

cases['hard edges and cut-outs: no halo and no fringe'] = async ({ browser, base, h }) => {
  const page = await fx.page(browser, base);
  const r = await page.evaluate(() => {
    const W = 640, H = 480, FX = window.LE.fx, p = { mode: 'scale', amount: 40, center: { x: 0.5, y: 0.5 }, rx: 0.35, ry: 0.35 };
    const E = document.createElement('canvas'); E.width = W; E.height = H; const ex = E.getContext('2d');
    ex.fillStyle = 'rgb(40,40,40)'; ex.fillRect(0, 0, W, H); ex.translate(W / 2, H / 2); ex.rotate(0.3); ex.fillStyle = 'rgb(215,215,215)'; ex.fillRect(-120, -90, 240, 180);
    for (let k = 0; k < 12; k++) ex.fillRect(-200 + k * 30, 110, 12, 40);
    const d = FX.apply(E, { fx: [{ type: 'shape-warp', p }] }).getContext('2d').getImageData(0, 0, W, H).data; let ring = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] < 37 || d[i] > 218) ring++;
    const C = document.createElement('canvas'); C.width = W; C.height = H; const cx = C.getContext('2d'); cx.fillStyle = 'rgb(230,230,230)'; cx.beginPath(); cx.arc(W / 2, H / 2, 130, 0, 7); cx.fill();
    const cd = FX.apply(C, { fx: [{ type: 'shape-warp', p }] }).getContext('2d').getImageData(0, 0, W, H).data; let fringe = 0, seen = 0;
    for (let i = 0; i < cd.length; i += 4) { if (cd[i + 3] > 20) seen++; if (cd[i + 3] > 20 && cd[i] < 200) fringe++; }
    return { ring, fringe, seen };
  });
  h.assert.equal(r.ring, 0, 'no pixel over- or undershoots a warped hard edge');
  h.assert(r.seen > 50000 && r.fringe === 0, 'a warped cut-out keeps its colour to the edge: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['a wide stack on a 12 MP picture renders at full resolution'] = async ({ browser, base, h }) => {
  const page = await fx.page(browser, base);
  const r = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const x = c.getContext('2d');
    for (let i = 0; i < 200; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,50%)'; x.fillRect((i * 97) % 4000, (i * 61) % 3000, 300, 200); }
    const FX = window.LE.fx, before = JSON.stringify(FX.status().warnings || {});
    const fxl = [0, 1, 2].map((k) => ({ type: 'shape-warp', p: { mode: ['squeeze', 'scale', 'shift'][k], amount: 30, center: { x: 0.5, y: 0.5 }, rx: 0.3, ry: 0.3 } }));
    const out = FX.apply(c, { fx: fxl });
    return { w: out.width, h: out.height, before, after: JSON.stringify(FX.status().warnings || {}) };
  });
  h.assert(r.w === 4000 && r.h === 3000, 'the result keeps the picture size');
  h.assert(r.after.indexOf('reduced resolution') < 0, 'and is not rendered at reduced resolution: ' + r.after);
  h.assert.noErrors(page);
};

module.exports = cases;
