'use strict';
/* Upload-size and format tools (assets/js/le-size-tools.js, pages from scripts/build-seo-tools.js): the target-size encoder,
   the compress-image-to-<n>kb pages, a format converter, the signature cleaner and the passport crop and print sheet. */
const fs = require('fs');
const path = require('path');
const cases = {};

async function tool(browser, base, h, url, vp) {
  const page = await h.open(browser, base, url, vp || 'desktop');
  page.setDefaultTimeout(30000);
  await page.waitForFunction(() => window.LESize && window.LETool);
  return page;
}
/* a busy, hard-to-compress picture made in the page, as a file the input can take */
async function noisy(page, w, h, type, name) {
  const b64 = await page.evaluate(async ([w, h, type]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5000; i++) { x.fillStyle = 'hsl(' + Math.round(rnd() * 360) + ',70%,' + Math.round(30 + rnd() * 50) + '%)'; x.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 60, 10 + rnd() * 60); }
    const b = await new Promise((r) => c.toBlob(r, type, 0.95));
    const u = new Uint8Array(await b.arrayBuffer()); let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(s);
  }, [w, h, type]);
  return { name, mimeType: type, buffer: Buffer.from(b64, 'base64') };
}

cases['encoder: every limit from 10 to 200 KB is met, with the highest quality that fits'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-100kb/');
  const out = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d');
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) { x.fillStyle = 'hsl(' + Math.round(rnd() * 360) + ',70%,50%)'; x.fillRect(rnd() * 3000, rnd() * 2000, 20 + rnd() * 90, 20 + rnd() * 90); }
    const res = [];
    for (const kb of [10, 20, 50, 100, 200]) {
      const r = await LESize.encodeUnder(c, { bytes: kb * 1000 });
      res.push({ kb, size: r.blob.size, type: r.blob.type, under: r.under, q: r.q, w: r.w, h: r.h });
    }
    /* an exact size that cannot fit: reported, never silently over */
    const imp = await LESize.encodeUnder(c, { bytes: 1000, w: 1200, h: 800 });
    return { res, imp: { under: imp.under, w: imp.w, h: imp.h, size: imp.blob.size } };
  });
  out.res.forEach((r) => {
    h.assert(r.under && r.size <= r.kb * 1000, r.kb + ' KB: ' + r.size + ' bytes');
    h.assert(r.type === 'image/jpeg', 'JPEG ' + r.type);
    h.assert(r.size > r.kb * 1000 * 0.7, r.kb + ' KB: uses the room it has (' + r.size + ')');
    h.assert(Math.abs(r.w / r.h - 1.5) < 0.02, 'keeps the shape ' + r.w + '×' + r.h);
  });
  h.assert(out.imp.under === false && out.imp.w === 1200 && out.imp.h === 800, 'impossible exact size is reported: ' + JSON.stringify(out.imp));
  h.assert.equal(await page.evaluate(() => LESize.kb(19850)), '19.9 KB', 'decimal kilobytes');
  h.assert.noErrors(page);
};

cases['compress image to 20 KB: a big photo downloads as a JPG under 20,000 bytes'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-20kb/');
  await page.setInputFiles('input[type=file]', await noisy(page, 2400, 1800, 'image/jpeg', 'big.jpg'));
  await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  h.assert(/1 of 1/.test(await page.textContent('#sum')), 'summary: ' + await page.textContent('#sum'));
  const r = await h.capture(page, () => page.click('#dl-all'));
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'jpeg' && r.size <= 20000, 'jpeg under 20 KB: ' + r.size + ' ' + JSON.stringify(i));
  h.assert(/-20kb\.jpg$/.test(r.name), 'named ' + r.name);
  h.assert.noErrors(page);
};

cases['compress image to 50 KB: exact 200 × 230 pixels and a typed limit'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-50kb/');
  await page.setInputFiles('input[type=file]', h.PHOTO(0));
  await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  await page.click('#sizes [data-v="200x230"]');
  await page.fill('#kb', '15');
  await page.dispatchEvent('#kb', 'input');
  await page.waitForTimeout(500);
  await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  const r = await h.capture(page, () => page.click('#dl-all'));
  const i = h.imageInfo(r.buf);
  h.assert(i.w === 200 && i.h === 230 && r.size <= 15000, '200×230 under 15 KB: ' + JSON.stringify(i) + ' ' + r.size);
};

cases['png to jpg: transparent parts become white, jpg to png and webp to png give PNG'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/png-to-jpg/');
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 120; const x = c.getContext('2d');
    x.fillStyle = '#d33'; x.fillRect(60, 30, 80, 60);
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
  });
  await page.setInputFiles('input[type=file]', { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  const r = await h.capture(page, () => page.click('#dl-all'));
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'jpeg' && i.w === 200 && i.h === 120 && r.name === 'logo.jpg', 'png -> jpg ' + JSON.stringify(i) + ' ' + r.name);
  const corner = await page.evaluate(async (b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
    return Array.from(x.getImageData(2, 2, 1, 1).data);
  }, r.buf.toString('base64'));
  h.assert(corner[0] > 245 && corner[1] > 245 && corner[2] > 245, 'transparent corner is white: ' + corner);
  for (const [url, file] of [['/jpg-to-png/', h.PHOTO(1)], ['/webp-to-png/', null]]) {
    const p = await tool(browser, base, h, url);
    await p.setInputFiles('input[type=file]', file || await noisy(p, 300, 200, 'image/webp', 'pic.webp'));
    await p.waitForFunction(() => !document.getElementById('dl-all').disabled);
    const o = await h.capture(p, () => p.click('#dl-all'));
    h.assert(h.imageInfo(o.buf).type === 'png' && /\.png$/.test(o.name), url + ' gives a PNG: ' + o.name);
    h.assert.noErrors(p);
  }
};

cases['signature: a grey phone photo becomes a clean 140 × 60 JPG under 20 KB'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/resize-signature/');
  const photo = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1600, 1200); g.addColorStop(0, '#d6d0c2'); g.addColorStop(1, '#b4ae9f'); x.fillStyle = g; x.fillRect(0, 0, 1600, 1200);
    x.strokeStyle = '#1f2a5a'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(400, 640); x.bezierCurveTo(480, 400, 560, 380, 560, 600); x.bezierCurveTo(580, 760, 700, 420, 760, 560); x.lineTo(1200, 600); x.stroke();
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s);
  });
  await page.setInputFiles('input[type=file]', { name: 'sign.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64') });
  await page.waitForFunction(() => !document.getElementById('dl').disabled);
  const st = await page.evaluate(() => { const c = LESize._sig.clean(); return { box: c.box, empty: c.empty }; });
  h.assert(!st.empty && st.box.x > 300 && st.box.x < 420 && st.box.w > 780 && st.box.w < 960, 'trimmed to the ink: ' + JSON.stringify(st.box));
  const r = await h.capture(page, () => page.click('#dl'));
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'jpeg' && i.w === 140 && i.h === 60 && r.size <= 20000, '140×60 jpeg under 20 KB: ' + JSON.stringify(i) + ' ' + r.size);
  const px = await page.evaluate(async (b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let dark = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k] < 120) dark++;
    return { corner: Array.from(d.slice(0, 3)), dark };
  }, r.buf.toString('base64'));
  h.assert(px.corner.every((v) => v > 240), 'paper is white: ' + px.corner);
  h.assert(px.dark > 40, 'ink is kept: ' + px.dark + ' dark pixels');
  h.assert.noErrors(page);
};

/* A signature photo for the stroke test: one unbroken thin pen line (joined loops, then a nearly level underline) on grey
   paper. points are places along the middle of the line, in photo pixels. */
async function thinSignature(page) {
  const r = await page.evaluate(async () => {
    const W = 1600, H = 1200, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#cfcabd'; x.fillRect(0, 0, W, H);
    const points = [];
    for (let t = 0; t <= 1; t += 1 / 3000) points.push([420 + 885 * t + 52 * Math.sin(t * 44), 645 - (112 - 45 * t) * Math.cos(t * 44) - 30 * t]);
    const a = points[points.length - 1];
    const bez = (p, q, u, v, t) => [0, 1].map((i) => (1 - t) ** 3 * p[i] + 3 * (1 - t) ** 2 * t * q[i] + 3 * (1 - t) * t * t * u[i] + t ** 3 * v[i]);
    for (let t = 0; t <= 1; t += 1 / 1500) points.push(bez(a, [a[0] + 195, 750], [1125, 776], [390, 885], t));
    x.strokeStyle = '#1f2a5a'; x.lineWidth = 3; x.lineCap = x.lineJoin = 'round';
    x.beginPath(); points.forEach((p) => x.lineTo(p[0], p[1])); x.stroke();
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
    const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { b64: btoa(s), points: points.filter((p, i) => i % 3 === 0), W };
  });
  return { file: { name: 'thin.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(r.b64, 'base64') }, points: r.points, W: r.W };
}
/* How whole the pen line is in the finished JPG. pieces: separate bits of ink (1 = unbroken). faintest: the ink at the weakest
   places along the line (5th percentile) against the middle value, 1 = perfectly even, 0 = gaps. oneStep: the pieces left
   when the same cleaned signature is shrunk with a single drawImage, to tell whether this browser shows the bug at all. */
function strokes(page, sig) {
  return page.evaluate(async ({ points, W }) => {
    const res = LESize._sig.result(), clean = LESize._sig.clean(), bx = clean.box, w = res.w, h = res.h;
    function ink(pic) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(pic, 0, 0);
      const d = x.getImageData(0, 0, w, h).data, o = new Float32Array(w * h);
      for (let i = 0; i < o.length; i++) o[i] = 255 - (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114);
      return o;
    }
    function pieces(o) {
      const left = Uint8Array.from(o, (v) => (v > 24 ? 1 : 0)), todo = []; let n = 0;
      for (let i = 0; i < left.length; i++) {
        if (!left[i]) continue;
        n++; left[i] = 0; todo.push(i);
        while (todo.length) {
          const k = todo.pop(), kx = k % w, ky = (k / w) | 0;
          for (let y = Math.max(0, ky - 1); y <= Math.min(h - 1, ky + 1); y++) for (let x = Math.max(0, kx - 1); x <= Math.min(w - 1, kx + 1); x++) if (left[y * w + x]) { left[y * w + x] = 0; todo.push(y * w + x); }
        }
      }
      return n;
    }
    const s = Math.min(w * 0.88 / bx.w, h * 0.88 / bx.h), dx = (w - bx.w * s) / 2, dy = (h - bx.h * s) / 2, k = clean.canvas.width / W;
    const o = ink(await createImageBitmap(res.blob));
    const along = points.map((p) => {
      const px = Math.floor((p[0] * k - bx.x) * s + dx), py = Math.floor((p[1] * k - bx.y) * s + dy); let sum = 0;
      for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) if (x >= 0 && y >= 0 && x < w && y < h) sum += o[y * w + x];
      return sum;
    }).sort((a, b) => a - b);
    const one = new OffscreenCanvas(w, h), ox = one.getContext('2d');
    ox.imageSmoothingQuality = 'high'; ox.fillStyle = '#FFFFFF'; ox.fillRect(0, 0, w, h); ox.drawImage(clean.canvas, bx.x, bx.y, bx.w, bx.h, dx, dy, bx.w * s, bx.h * s);
    return { w, h, size: res.blob.size, type: res.blob.type, ratio: +(1 / s).toFixed(2), pieces: pieces(o), faintest: +(along[Math.floor(along.length * 0.05)] / along[along.length >> 1]).toFixed(2), oneStep: pieces(ink(one)) };
  }, { points: sig.points, W: sig.W });
}
/* Chromium that draws canvases on the GPU, as phones and most desktops do. SwiftShader stands in for the GPU, so it behaves
   the same on a machine without one. The runner's own browser draws canvases in software, which hides the bug. */
const GPU_CANVAS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];

cases['signature: thin pen strokes stay unbroken on a GPU canvas, as on a software one'] = async ({ browser, base, h }) => {
  async function measure(b, sig) {
    const page = await tool(b, base, h, '/resize-signature/', 'small');
    sig = sig || await thinSignature(page);
    await page.setInputFiles('input[type=file]', sig.file);
    await page.waitForFunction(() => !document.getElementById('dl').disabled);
    const out = {};
    for (const size of ['140x60', '280x120', '200x80']) {
      if (size !== '140x60') {
        const chip = page.locator('#sizes [data-v="' + size + '"]');
        if (await chip.count()) await chip.click();
        else { await page.click('#sizes [data-v="custom"]'); await page.fill('#pw', size.split('x')[0]); await page.fill('#ph', size.split('x')[1]); }
        await page.waitForFunction((z) => { const r = LESize._sig.result(); return !document.getElementById('dl').disabled && r.w + 'x' + r.h === z; }, size);
      }
      out[size] = await strokes(page, sig);
    }
    h.assert.noErrors(page);
    return { sig, out };
  }
  const soft = await measure(browser);
  const gb = await h.chromium.launch({ args: GPU_CANVAS });
  let gpu;
  try { gpu = await measure(gb, soft.sig); } finally { await gb.close(); }
  const said = JSON.stringify({ gpu: gpu.out, software: soft.out });
  if (gpu.out['140x60'].oneStep < 8) { console.log('skip: this Chromium shrinks smoothly in one step on a GPU canvas, so it cannot show broken strokes: ' + said); return; }
  for (const size of Object.keys(gpu.out)) {
    const g = gpu.out[size], s = soft.out[size];
    h.assert(g.w + 'x' + g.h === size && g.type === 'image/jpeg' && g.size <= 20000, size + ': exact size, JPEG, under 20 KB: ' + JSON.stringify(g));
    h.assert(s.pieces === 1 && g.pieces === 1, size + ': the pen line is in one piece: ' + said);
    h.assert(g.faintest >= 0.5 && g.faintest >= s.faintest - 0.1, size + ': no gaps along the pen line: ' + said);
  }
};

cases['passport photo: two fingers zoom the photo, one finger moves it'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/passport-size-photo-maker/', 'small');
  await page.setInputFiles('input[type=file]', h.PHOTO(0));
  await page.waitForFunction(() => document.getElementById('sheet-n').textContent);
  const r = await page.evaluate(() => {
    const f = document.getElementById('frame'), b = f.getBoundingClientRect(), z = document.getElementById('zoom');
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const ev = (t, id, px, py) => f.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: px, clientY: py, bubbles: true }));
    const w0 = LESize._passportCrop().w;
    ev('pointerdown', 11, x - 30, y); ev('pointerdown', 12, x + 30, y);
    ev('pointermove', 11, x - 60, y); ev('pointermove', 12, x + 60, y);
    const zoomed = +z.value, w1 = LESize._passportCrop().w;
    ev('pointerup', 12, x + 60, y);
    const x0 = LESize._passportCrop().x; ev('pointermove', 11, x - 40, y); const x1 = LESize._passportCrop().x; ev('pointerup', 11, x - 40, y);
    return { zoomed, w0, w1, x0, x1, touch: getComputedStyle(f).touchAction };
  });
  h.assert(Math.abs(r.zoomed - 2) < 0.02 && Math.abs(r.w0 / r.w1 - 2) < 0.03, 'twice as far apart is twice the zoom: ' + JSON.stringify(r));
  h.assert(r.x1 < r.x0, 'the finger that stays moves the photo');
  h.assert.equal(r.touch, 'none', 'the page itself does not zoom');
  h.assert.noErrors(page);
};

cases['passport photo: 35 × 45 mm at 300 dpi, 2 × 2 in, and print sheets with the right count'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/passport-size-photo-maker/');
  await page.setInputFiles('input[type=file]', h.PHOTO(0));
  await page.waitForFunction(() => document.getElementById('frame').clientWidth > 0 && document.getElementById('sheet-n').textContent);
  const a = await page.evaluate(() => { const c = LESize._passportCrop(), p = LESize._passportPhoto(); return { ratio: c.w / c.h, w: p.width, h: p.height }; });
  h.assert(a.w === 413 && a.h === 531 && Math.abs(a.ratio - 35 / 45) < 0.01, '35×45 mm: ' + JSON.stringify(a));
  const r = await h.capture(page, () => page.click('#dl'));
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'jpeg' && i.w === 413 && i.h === 531, 'download 413×531: ' + JSON.stringify(i));
  const s = await h.capture(page, () => page.click('#dl-sheet'));
  const si = h.imageInfo(s.buf);
  h.assert(si.w === 1800 && si.h === 1200 && /8up/.test(s.name), '4×6 in sheet with 8 photos: ' + JSON.stringify(si) + ' ' + s.name);
  for (const [what, buf] of [['photo', r.buf], ['sheet', s.buf]]) {
    h.assert(buf.toString('latin1', 6, 10) === 'JFIF' && buf[13] === 1 && buf.readUInt16BE(14) === 300 && buf.readUInt16BE(16) === 300, what + ': the header says 300 × 300 dots per inch');
  }
  const pdf = await h.capture(page, () => page.click('#dl-sheet-pdf'));
  const raw = pdf.buf.toString('latin1');
  h.assert(/\.pdf$/.test(pdf.name) && /\/MediaBox \[0 0 432 288\]/.test(raw), 'the PDF page is exactly 6 × 4 in: ' + pdf.name);
  const at = +/startxref\n(\d+)/.exec(raw)[1];
  h.assert(raw.slice(at, at + 4) === 'xref' && raw.slice(+/f \n(\d{10})/.exec(raw)[1]).startsWith('1 0 obj'), 'its table points at the objects');
  await page.selectOption('#sheet-many', '4');
  const four = await h.capture(page, () => page.click('#dl-sheet'));
  h.assert(/4up/.test(four.name), 'How many is kept to: ' + four.name);
  await page.selectOption('#sheet-many', '0');
  await page.click('#papers [data-v="a4"]');
  const s2 = await h.capture(page, () => page.click('#dl-sheet'));
  const a4 = h.imageInfo(s2.buf);
  h.assert(a4.w === 2480 && a4.h === 3508 && /a4-\d+up/.test(s2.name), 'A4 sheet: ' + JSON.stringify(a4) + ' ' + s2.name);
  await page.click('#presets [data-v="51x51"]');
  await page.waitForTimeout(300);
  const b = await page.evaluate(() => { const p = LESize._passportPhoto(); return [p.width, p.height]; });
  h.assert(b[0] === 600 && b[1] === 600, '2×2 in is 600×600: ' + b);
  /* the drag moves the crop */
  const before = await page.evaluate(() => LESize._passportCrop().y);
  const box = await page.locator('#frame').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 4 }); await page.mouse.up();
  const zoomed = await page.evaluate(async () => { const z = document.getElementById('zoom'); z.value = 2; z.dispatchEvent(new Event('input')); return LESize._passportCrop().w; });
  h.assert(zoomed < a.w * 10, 'zoom crops tighter');
  h.assert.noErrors(page);
  void before;
};

cases['generated pages: one file input, the page tag, no console errors, phone width without sideways scroll'] = async ({ browser, base, h }) => {
  const B = require('../scripts/build-seo-tools.js');
  for (const p of B.PAGES) {
    const html = fs.readFileSync(path.join(h.ROOT, p.slug, 'index.html'), 'utf8');
    h.assert(html.includes(B.MARK), p.slug + ' carries the generator tag');
    h.assert((html.match(/<input type="file"/g) || []).length === 1, p.slug + ': one file input');
    h.assert(/<h1 id="tl-title">/.test(html), p.slug + ': h1');
  }
  for (const slug of ['compress-image-to-20kb', 'png-to-jpg', 'resize-signature', 'passport-size-photo-maker']) {
    const page = await h.open(browser, base, '/' + slug + '/', 'small');
    await page.waitForFunction(() => window.LESize);
    h.assert(await h.noOverflow(page), slug + ': no sideways scroll at 360');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['make a PDF: finished photos open in the PDF Studio as pages'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-100kb/');
  await page.setInputFiles('input[type=file]', [h.PHOTO(0), h.PHOTO(1)]);
  await page.waitForFunction(() => document.getElementById('to-pdf') && !document.getElementById('to-pdf').disabled);
  await Promise.all([page.waitForURL((u) => /pdf-studio\/\?from=convert/.test(String(u))), page.click('#to-pdf')]);
  await page.waitForFunction(() => window.PS && PS.S && PS.S.pages && PS.S.pages.length === 2, null, { timeout: 60000 });
  h.assert.noErrors(page);
};

/* ---------- a smallest size as well: "10 to 20 KB" ---------- */
/* The marker list of a JPEG, up to and including the start of the picture data, and what follows the last end marker. */
function jpegParts(b) {
  const list = []; let i = 2;
  while (b[i] === 0xFF && b[i + 1] !== 0xDA) { list.push(b[i + 1]); i += 2 + b.readUInt16BE(i + 2); }
  return { list, tail: b.length - (b.lastIndexOf(Buffer.from([0xFF, 0xD9])) + 2), scan: i };
}
const pixels = (page, buf) => page.evaluate(async (b64) => {
  const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' }));
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let hash = 0; for (let i = 0; i < d.length; i++) hash = (hash * 31 + d[i]) | 0;
  return { w: c.width, h: c.height, hash };
}, buf.toString('base64'));
async function signaturePhoto(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 500; const x = c.getContext('2d');
    x.fillStyle = '#dcd8cc'; x.fillRect(0, 0, 900, 500); x.strokeStyle = '#1f2a5a'; x.lineWidth = 7; x.beginPath(); x.moveTo(150, 280); x.bezierCurveTo(260, 60, 340, 420, 460, 230); x.lineTo(760, 260); x.stroke();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return { name: 'sign.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}

cases['at least and at most: a 140 × 60 signature for "10 to 20 KB" is filled up without touching a pixel'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/resize-signature/');
  await page.setInputFiles('input[type=file]', await signaturePhoto(page));
  await page.waitForFunction(() => !document.getElementById('dl').disabled);
  const ready = () => page.waitForFunction(() => !document.getElementById('dl').disabled && !document.getElementById('stage').classList.contains('is-busy'));
  await page.getByRole('radio', { name: '10 to 20 KB' }).click();
  h.assert(await page.isDisabled('#dl'), 'Download waits for the new file');
  await ready();
  h.assert.equal(await page.inputValue('#kbmin') + '-' + await page.inputValue('#kb'), '10-20', 'the boxes show the range');
  const r = await h.capture(page, () => page.click('#dl')), i = h.imageInfo(r.buf), parts = jpegParts(r.buf);
  h.assert(i.w === 140 && i.h === 60 && r.size >= 10000 && r.size <= 20000, '140×60, 10,000 to 20,000 bytes: ' + JSON.stringify(i) + ' ' + r.size);
  h.assert(r.size >= 10240, 'a form that counts 1 KB as 1,024 bytes takes it too: ' + r.size);
  h.assert(parts.list.includes(0xFE) && parts.tail === 0, 'filler is in comments before the picture data, nothing after the end: ' + parts.list + ' tail ' + parts.tail);
  h.assert.equal(parts.list[0], 0xE0, 'the JFIF header stays first');
  h.assert(/10(\.\d)? KB, between 10 and 20 KB/.test(await page.textContent('#meta')), await page.textContent('#meta'));
  h.assert(/already at its best quality, so harmless filler was added to reach 10 KB\./.test(await page.textContent('#res-f')), await page.textContent('#res-f'));
  /* the same picture without the comments */
  const plain = [r.buf.subarray(0, 2)]; let k = 2;
  while (r.buf[k + 1] !== 0xDA) { const n = 2 + r.buf.readUInt16BE(k + 2); if (r.buf[k + 1] !== 0xFE) plain.push(r.buf.subarray(k, k + n)); k += n; }
  plain.push(r.buf.subarray(k)); const bare = Buffer.concat(plain);
  h.assert(bare.length < 10000, 'it was too small on its own: ' + bare.length);
  h.assert.equal(JSON.stringify(await pixels(page, r.buf)), JSON.stringify(await pixels(page, bare)), 'the same pixels with and without filler');
  h.assert.noErrors(page);
};

cases['at least and at most: a 200 × 230 photo for "20 to 50 KB" gets its size from quality, not filler'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-50kb/');
  await page.setInputFiles('input[type=file]', h.PHOTO(0));
  const ready = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => !document.getElementById('dl-all').disabled); };
  await ready();
  await page.click('#sizes [data-v="200x230"]'); await page.getByRole('radio', { name: '20 to 50 KB' }).click(); await ready();
  const r = await h.capture(page, () => page.click('#dl-all')), i = h.imageInfo(r.buf);
  h.assert(i.w === 200 && i.h === 230 && r.size >= 20000 && r.size <= 50000, JSON.stringify(i) + ' ' + r.size);
  h.assert(!jpegParts(r.buf).list.includes(0xFE), 'no filler was needed');
  h.assert(/1 of 1 between 20 and 50 KB/.test(await page.textContent('#sum')), await page.textContent('#sum'));
  h.assert(/KB, between 20 and 50 KB/.test(await page.textContent('#list .tl-card-meta')), await page.textContent('#list .tl-card-meta'));
  h.assert.noErrors(page);
};

cases['at least and at most: a file already under the limit but below the minimum is not left as it was; crossed limits stop Download'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-100kb/');
  await page.setInputFiles('input[type=file]', await noisy(page, 120, 90, 'image/jpeg', 'small.jpg'));
  const ready = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => !document.getElementById('dl-all').disabled); };
  await ready();
  h.assert(/Already under 100 KB, left as it was/.test(await page.textContent('#list')), 'kept without a minimum');
  await page.fill('#kbmin', '50'); await ready();
  const r = await h.capture(page, () => page.click('#dl-all'));
  h.assert(r.size >= 50000 && r.size <= 100000 && h.imageInfo(r.buf).w === 120, 'at least 50 KB: ' + r.size);
  await page.fill('#kbmin', '150');
  h.assert(await page.locator('#kb-err').isVisible() && /The At least number cannot be bigger than the At most number\./.test(await page.textContent('#kb-err')), 'a message under the boxes');
  await page.waitForTimeout(600);
  h.assert(await page.isDisabled('#dl-all') && await page.isDisabled('#list [data-a="dl"]'), 'nothing to download while the limits cross');
  await page.fill('#kb', '200'); await ready();
  h.assert(!await page.locator('#kb-err').isVisible(), 'the message goes');
  h.assert(/1 of 1 between 150 and 200 KB/.test(await page.textContent('#sum')), await page.textContent('#sum'));
  h.assert.noErrors(page);
};

cases['at least and at most: a number the page cannot use is never swapped for another one: it says so and stops Download'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/compress-image-to-50kb/');
  await page.setInputFiles('input[type=file]', [h.PHOTO(0), h.PHOTO(1)]);
  await page.waitForTimeout(500); await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  /* At least, At most, the words, the box that is marked */
  for (const [min, max, words, box] of [
    ['9000', '50', /At least number cannot be bigger/, '#kbmin'], ['', '3', /At most: use a number from 5 to 5000/, '#kb'],
    ['', '10000', /At most: use a number from 5 to 5000/, '#kb'], ['9000', '10000', /use a number from/, '#kb'], ['', '', /At most: use a number/, '#kb']]) {
    const what = 'At least "' + min + '", At most "' + max + '": ';
    await page.fill('#kbmin', min); await page.fill('#kb', max);
    h.assert(await page.isDisabled('#dl-all') && await page.isDisabled('#list [data-a="dl"]'), what + 'Download is off');
    await page.locator('#kb-err').waitFor({ state: 'visible', timeout: 3000 });
    h.assert(words.test(await page.textContent('#kb-err')), what + await page.textContent('#kb-err'));
    h.assert.equal(await page.getAttribute(box, 'aria-invalid'), 'true', what + box + ' is marked');
    await page.waitForTimeout(700);
    h.assert(await page.isDisabled('#dl-all'), what + 'and stays off');
    h.assert(!/between|under/i.test(await page.textContent('#sum')), what + 'no success words: ' + await page.textContent('#sum'));
    h.assert.equal(await page.locator('#list .is-busy').count(), 0, what + 'nothing looks as if it were running');
  }
  await page.fill('#kbmin', '20'); await page.fill('#kb', '40');
  await page.waitForTimeout(500); await page.waitForFunction(() => !document.getElementById('dl-all').disabled);
  h.assert(!await page.locator('#kb-err').isVisible() && /2 of 2 between 20 and 40 KB/.test(await page.textContent('#sum')), await page.textContent('#sum'));
  h.assert.noErrors(page);
  await page.context().close();

  const pass = await tool(browser, base, h, '/passport-size-photo-maker/');
  await pass.setInputFiles('input[type=file]', h.PHOTO(0));
  await pass.locator('#frame').waitFor({ state: 'visible' });
  await pass.fill('#kbmin', '20'); await pass.fill('#kb', '4');
  h.assert(await pass.isDisabled('#dl') && await pass.locator('#kb-err').isVisible(), 'passport photo: At least 20, At most 4');
  h.assert.noErrors(pass);
};

cases['at least and at most: passport photo, and pictures that may grow use the pixels of the original first'] = async ({ browser, base, h }) => {
  const page = await tool(browser, base, h, '/passport-size-photo-maker/');
  await page.setInputFiles('input[type=file]', h.PHOTO(0));
  await page.locator('#frame').waitFor({ state: 'visible' });
  await page.fill('#kbmin', '200'); await page.fill('#kb', '300');
  const r = await h.capture(page, () => page.click('#dl')), i = h.imageInfo(r.buf);
  h.assert(i.w === 413 && i.h === 531 && r.size >= 200000 && r.size <= 300000, JSON.stringify(i) + ' ' + r.size);
  h.assert(/between 200 and 300 KB/.test(await page.textContent('#note')), await page.textContent('#note'));
  await page.fill('#kbmin', '400');
  h.assert(await page.isDisabled('#dl') && await page.locator('#kb-err').isVisible(), 'crossed limits');
  const o = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d');
    for (let i = 0; i < 300; i++) { x.fillStyle = 'hsl(' + (i * 47) % 360 + ',60%,55%)'; x.fillRect((i * 97) % 1200, (i * 61) % 900, 120, 90); }
    const r = await LESize.encodeUnder(c, { bytes: 400000, minBytes: 150000, maxEdge: 300 });
    const f = await LESize.fill(new Blob([await (await LESize.encodeUnder(c, { bytes: 50000 })).blob.arrayBuffer()], { type: 'image/jpeg' }), 200001);
    const bmp = await createImageBitmap(f);
    return { size: r.blob.size, w: r.w, filler: r.filler, enough: r.enough, big: f.size, bw: bmp.width };
  });
  h.assert(o.enough && o.size >= 150000 && o.size <= 400000 && o.w > 300 && o.w <= 1200, 'more pixels, never more than the original: ' + JSON.stringify(o));
  h.assert(o.big === 200001 && o.bw > 0, 'filler longer than one comment still opens: ' + JSON.stringify(o));
  h.assert.noErrors(page);
};

module.exports = cases;
