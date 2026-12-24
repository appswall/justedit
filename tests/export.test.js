'use strict';
/* Export panel: every old path still downloads the right file; share sheet, clipboard, every-size zip, privacy of the bytes. */
const fs = require('fs');

/* ---------- byte helpers (shared by carousel/replay tests) ---------- */
function dims(buf) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return { type: 'png', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xFF && buf[1] === 0xD8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xC0 && m <= 0xC3) return { type: 'jpeg', h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return { type: 'webp', w: buf.readUInt16LE(26) & 0x3FFF, h: buf.readUInt16LE(28) & 0x3FFF };
    if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { type: 'webp', w: (b & 0x3FFF) + 1, h: ((b >> 14) & 0x3FFF) + 1 }; }
    if (kind === 'VP8X') return { type: 'webp', w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  }
  if (buf.toString('ascii', 0, 4) === '%PDF') return { type: 'pdf' };
  return { type: 'unknown' };
}
/* Stored (uncompressed) zips, as LE.zip writes them. */
function unzip(buf) {
  const out = [];
  let i = 0;
  while (i + 30 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) {
    const size = buf.readUInt32LE(i + 18), nl = buf.readUInt16LE(i + 26), xl = buf.readUInt16LE(i + 28);
    const name = buf.toString('utf8', i + 30, i + 30 + nl);
    const data = buf.subarray(i + 30 + nl + xl, i + 30 + nl + xl + size);
    out.push({ name, data });
    i += 30 + nl + xl + size;
  }
  return out;
}
/* EXIF / XMP / GPS markers that a camera or editor would leave behind. */
function metadataMarkers(buf) {
  const found = [];
  const s = buf.toString('latin1');
  if (s.includes('Exif\u0000\u0000')) found.push('Exif');
  if (s.includes('http://ns.adobe.com/xap/')) found.push('XMP');
  if (s.includes('<x:xmpmeta')) found.push('xmpmeta');
  if (dims(buf).type === 'png' && (s.includes('eXIf') || s.includes('iTXtXML:com.adobe.xmp'))) found.push('png-meta');
  if (dims(buf).type === 'webp' && (s.includes('EXIF') || s.includes('XMP '))) found.push('webp-meta');
  return found;
}
async function grab(page, click) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]);
  const p = await dl.path();
  return { name: dl.suggestedFilename(), buf: fs.readFileSync(p) };
}
async function setOpts(page, o) {
  await page.evaluate((o) => { Object.assign(window.LEStudio.S.exportOpts, o); window.LEStudio.openPanel('export', { tab: 'image' }); }, o);
  await page.waitForTimeout(250);
}
const clickAct = (page, act) => () => page.click('#sx-panel-body .sxe-actions [data-act="' + act + '"]');

const cases = {};

/* Eight photos, each with another look, over a photo background, with a word and a blurred cover between them. */
async function eightPhotos(h, browser, base) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(async () => {
    const s = LEStudio.scene, looks = [{}, { crop: { x: 0.1, y: 0.05, w: 0.8, h: 0.7 } }, { adjust: { contrast: 20, brightness: 8 } }, { filter: { name: 'noir', intensity: 80 }, crop: { x: 0, y: 0, w: 0.6, h: 0.9 } },
      { cutout: { asset: 'mask', feather: 4, enabled: true } }, { cutout: { asset: 'mask', feather: 0, enabled: true, outline: { width: 8, color: '#ff0000' } }, adjust: { saturation: 30 } }, { adjust: { sharpness: 30 }, rotation: 12 }, { adjust: { blur: 5 }, opacity: 0.7 }];
    const cv = (w, hh, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d')); return c; };
    s.addAsset('mask', cv(600, 450, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(300, 225, 180, 0, 7); x.fill(); }));
    looks.forEach((o, i) => {
      s.addAsset('ph' + i, cv(1600, 1200, (x) => { for (let k = 0; k < 300; k++) { x.fillStyle = 'hsl(' + (k * 37 + i * 40) % 360 + ',70%,' + (30 + k % 40) + '%)'; x.fillRect((k * 97) % 1600, (k * 53) % 1200, 220, 160); } }));
      s.add(Object.assign({ type: 'image', id: 'im' + i, src: 'ph' + i, x: (i % 2) * 511.3 + 20, y: (i >> 1) * 260 + 10, w: 497.9, h: 250 }, o));
      if (i === 4) { s.add({ type: 'text', id: 'tx', text: 'Sale', x: 200, y: 300, w: 700, h: 220, size: 200, weight: 700 }); s.add({ type: 'shape', id: 'rd', shape: 'rect', x: 100, y: 200, w: 600, h: 300, redact: { mode: 'blur', amount: 0 } }); }
    });
    window.pxOf = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    window.differ = (a, b) => { let n = a.length === b.length ? 0 : -1; for (let i = 0; n >= 0 && i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++; return n; };
  });
  return page;
}

cases['a page of eight photos drawn part by part has the same pixels as drawn all together, and few photos are held'] = async ({ browser, base, h }) => {
  const page = await eightPhotos(h, browser, base);
  const r = await page.evaluate(async () => {
    const s = LEStudio.scene, P = LE.Scene.prototype, out = [];
    await s.prepare(1);
    /* the plain way: every picture first, then one draw */
    const all = async (k) => {
      const bitmaps = {}, d = s.toJSON();
      for (const l of s._doc.layers) if (l.type === 'image') bitmaps[l.id] = await s._processImage(l, Math.max(1600, Math.ceil(Math.max(l.w, l.h) * k)), false);
      const c = document.createElement('canvas'); c.width = Math.round(d.width * k); c.height = Math.round(d.height * k);
      const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.setTransform(k, 0, 0, k, 0, 0);
      s._drawDocument(x, { preview: false, includeBackground: true, bitmaps });
      return pxOf(c);
    };
    for (const k of [1, 0.37, 2]) {
      const want = await all(k);
      const one = P._processImage, made = [], held = () => made.filter((x) => x.width > 1 && !Object.values(s._assets).some((a) => a.canvas === x)); let most = 0;
      P._processImage = function (l, m, preview) { return one.apply(this, arguments).then((c) => { if (!preview && c) { made.push(c); most = Math.max(most, held().reduce((n, x) => n + x.width * x.height, 0)); } return c; }); };
      const got = pxOf(await s.render(k));
      P._processImage = one;
      out.push({ k, differ: differ(want, got), made: made.length, most, left: held().length });
    }
    return out;
  });
  for (const x of r) {
    h.assert.equal(x.differ, 0, 'pixels that differ at ' + x.k + 'x');
    h.assert(x.made === 8 && x.most < 6e6 + 1600 * 1200 && x.left === 0, 'at most 6 MP and one photo held, all given back ' + JSON.stringify(x));
  }
  h.assert.noErrors(page);
};

cases['small photos and graphics are drawn in one go; a download breaks lines where the screen does, on the open page and the others'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async () => {
    const s = LEStudio.scene, P = LE.Scene.prototype, svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><circle cx="30" cy="30" r="28" fill="#c00"/></svg>';
    const text = 'FRIDAY 12 FEBRUARY 4 PM AT THE BANYAN COURTYARD', font = 'normal 700 30px "Inter"', width = (x) => { x.font = font; return LE.Scene.textWidth(x, text, 2); };
    await LE.fonts.load('Inter', 700, false);
    /* the interface's own letter spacing stays out of the canvas; put back by hand, the lines must still agree:
       a box between the width on the screen and the width in a file */
    const plain = width(s._ctx);
    s._ctx.canvas.style.letterSpacing = '-0.078px';
    const seen = width(s._ctx), file = width(document.createElement('canvas').getContext('2d'));
    for (let i = 0; i < 3; i++) s.add({ type: 'svg', id: 'g' + i, svg, x: i * 200, y: 20, w: 150, h: 150 });
    s.add({ type: 'text', id: 'tx', text, x: 10, y: 300, w: (seen + file) / 2, h: 100, size: 30, font: 'Inter', weight: 700, letterSpacing: 2 });
    await new Promise((r) => setTimeout(r, 600));
    let turn = 0; const lines = {}, turns = new Set(), one = P._drawLayer, draw = P._drawDocument, ch = new MessageChannel();
    let on = true; ch.port1.onmessage = () => { turn++; if (on) ch.port2.postMessage(0); }; ch.port2.postMessage(0);
    let who = 'open';
    P._drawDocument = function (c, o) { if (!o.preview) turns.add(turn); return draw.apply(this, arguments); };
    P._drawLayer = function (c, l, o) { const v = one.apply(this, arguments); if (l.id === 'tx' && !o.preview) lines[who] = this._textCache.tx.lines.length; return v; };
    await s.render(1);
    const parts = turns.size;
    const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:-9999px;width:96px;height:96px'; document.body.appendChild(el);
    const other = new LE.Scene({ el, width: 1080, height: 1080, still: true }); other.load(s.toJSON()); who = 'other';
    await other.render(1);
    on = false; P._drawDocument = draw; P._drawLayer = one; other.destroy(); el.remove();
    return { plain, seen, file, lines, screen: s._textCache.tx.lines.length, parts };
  });
  h.assert(Math.abs(r.file - r.plain) < 0.01, 'the page measures words as a file does ' + JSON.stringify(r));
  h.assert(r.file - r.seen > 1, 'the two widths differ, or this case proves nothing ' + JSON.stringify(r));
  h.assert(r.screen === 1 && r.lines.open === 1 && r.lines.other === 1, 'one line everywhere ' + JSON.stringify(r));
  h.assert.equal(r.parts, 1, 'drawn in one go');
  h.assert.noErrors(page);
};

cases['an edit made while a page is being drawn is not in the picture; a layer alone prepares only its own photo'] = async ({ browser, base, h }) => {
  const page = await eightPhotos(h, browser, base);
  const r = await page.evaluate(async () => {
    const s = LEStudio.scene, P = LE.Scene.prototype, one = P._processImage;
    const before = pxOf(await s.render(1));
    let n = 0;
    P._processImage = function (l, m, preview) { if (!preview && ++n === 3) { s.update('tx', { x: 20, text: 'Changed' }); s.remove('im7'); s.setBackground({ type: 'color', color: '#ff0000' }); } return one.apply(this, arguments); };
    const during = pxOf(await s.render(1)), edited = n;
    n = -99;
    const seen = [];
    P._processImage = function (l, m, preview) { if (!preview) seen.push(l.id); return one.apply(this, arguments); };
    const word = await s.exportLayer('tx', 1), photo = await s.exportLayer('im1', 1);
    P._processImage = one;
    const after = pxOf(await s.render(1));
    return { during: differ(before, during), edited, after: differ(before, after) > 1000, seen, word: [word.width, word.height], photo: photo.width, live: s.layers().find((l) => l.id === 'tx').text };
  });
  h.assert(r.edited >= 3 && r.after && r.live === 'Changed', 'the edit happened ' + JSON.stringify(r));
  h.assert.equal(r.during, 0, 'the picture is the page as it was when the download began');
  h.assert.equal(r.seen.join(), 'im1', 'only the layer asked for is prepared');
  h.assert(r.word[0] > 100 && r.photo === 498, 'both pictures were made ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['the pages that are not open are exported without previews for a screen nobody sees'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.waitForFunction(() => window.LEStudio.pages, null, { timeout: 15000 });
  const r = await page.evaluate(async () => {
    const c = LEStudio, assets = {}, pages = [];
    for (let i = 0; i < 3; i++) {
      const cv = document.createElement('canvas'); cv.width = 3000 + i; cv.height = 2200; const x = cv.getContext('2d'); x.fillStyle = ['#c00000', '#00c000', '#0000c0'][i]; x.fillRect(0, 0, 3003, 2200);
      const m = await LE.project.putAsset({ blob: await new Promise((r) => cv.toBlob(r, 'image/jpeg')), name: i + '.jpg', type: 'image/jpeg', width: cv.width, height: 2200 });
      assets[m.id] = m;
      pages.push({ v: 1, width: 1080, height: 1080, background: { type: 'color', color: '#ffffff' }, layers: [{ type: 'image', id: 'im' + i, src: m.id, x: 40, y: 40, w: 1000, h: 1000 }] });
    }
    const pr = LE.project.create({ name: 'Three', width: 1080, height: 1080, pages, assets });
    await LE.project.save(pr); await c.openProject(pr.id);
    await new Promise((r) => setTimeout(r, 2500));
    const P = LE.Scene.prototype, one = P._processImage; let previews = 0, draws = 0; const d = P._draw;
    P._processImage = function (l, m, preview) { if (preview && this !== c.scene) previews++; return one.apply(this, arguments); };
    P._draw = function () { if (this !== c.scene) draws++; return d.apply(this, arguments); };
    const b = await c.exportImage({ format: 'jpeg', pages: 'all', scale: 1, dryRun: true });
    await new Promise((r) => setTimeout(r, 500));
    return { size: b && b.size, previews, draws };
  });
  h.assert(r.size > 10000, 'a zip was made ' + JSON.stringify(r));
  h.assert(r.previews === 0 && r.draws === 0, 'hidden scenes make no previews and draw no screen ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['a picture of 3 MP or more is written in a worker: the same bytes, one at a time, and a broken worker still gives a file'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const r = await page.evaluate(async () => {
    const cv = (w, hh, a) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'); for (let i = 0; i < 500; i++) { x.fillStyle = 'hsla(' + (i * 47) % 360 + ',70%,50%,' + a + ')'; x.fillRect((i * 131) % w, (i * 71) % hh, 300, 220); } return c; };
    const sha = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].map((v) => v.toString(16).padStart(2, '0')).join('') + ' ' + b.type;
    const paper = (c, k) => { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d', { willReadFrequently: true }); x.fillStyle = k; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); return o; };
    let sent = 0, open = 0, most = 0;
    const W = window.Worker, post = W.prototype.postMessage;   /* counted before the page's own handler goes on to the next */
    window.Worker = function (u, o) { const w = new W(u, o); w.addEventListener('message', (e) => { if (e.data && e.data.blob) open--; }); return w; };
    W.prototype.postMessage = function (m) { if (m && m.b && m.t) { sent++; most = Math.max(most, ++open); } return post.apply(this, arguments); };
    const out = { same: {}, sent: {} }, clear = cv(2400, 1600, 0.4), solid = paper(clear, '#e0f0ff');
    for (const [n, c] of [['clear', clear], ['solid', solid]]) for (const f of ['png', 'jpeg', 'webp']) {
      sent = 0;
      const got = await LE.exportImage(c, { format: f, quality: 0.8 });
      const want = await LE.toBlob(f === 'jpeg' ? paper(c, '#ffffff') : c, 'image/' + f, 0.8);
      out.same[n + ' ' + f] = await sha(got) === await sha(want); out.sent[n + ' ' + f] = sent;
    }
    sent = 0;
    out.back = await sha(await LE.exportImage(clear, { format: 'jpeg', quality: 0.8, background: '#204060' })) === await sha(await LE.toBlob(paper(clear, '#204060'), 'image/jpeg', 0.8));
    const big = sent; sent = 0;
    await LE.exportImage(cv(1080, 1350, 1), { format: 'png' });
    await LE.exportImage(clear, { format: 'jpeg', targetBytes: 200000 });
    const small = await LE.exportImage(clear, { format: 'jpeg', maxWidth: 800 }), bm = await createImageBitmap(small);
    out.page = { big, sent, w: bm.width, kept: clear.width };
    most = 0;
    await Promise.all([1, 2, 3].map(() => LE.exportImage(clear, { format: 'png' })));
    out.most = most;
    W.prototype.postMessage = function (m) { if (m && m.b && m.t) { setTimeout(() => this.onerror(new Event('error')), 20); return; } return post.apply(this, arguments); };
    const f = await LE.exportImage(clear, { format: 'jpeg', quality: 0.8 });
    out.broken = await sha(f) === await sha(await LE.toBlob(paper(clear, '#ffffff'), 'image/jpeg', 0.8));
    W.prototype.postMessage = post; window.Worker = W;
    return out;
  });
  h.assert(Object.values(r.same).every(Boolean) && r.back, 'the same bytes as written on the page ' + JSON.stringify(r.same));
  h.assert(Object.values(r.sent).every((n) => n === 1) && r.page.big === 1, 'each one written in the worker ' + JSON.stringify(r.sent));
  h.assert(r.page.sent === 0 && r.page.w === 800 && r.page.kept === 2400, 'small pictures, target sizes and small copies stay on the page; the caller\'s canvas is left alone ' + JSON.stringify(r.page));
  h.assert.equal(r.most, 1, 'one at a time');
  h.assert(r.broken, 'a worker that stops: the file is written on the page');
  h.assert.noErrors(page);
};

cases['every old format downloads a real file of the right type and pixel size, with no metadata'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['export', 'design']);
  const d = await h.doc(page);
  for (const [format, scale, type] of [['png', 1, 'png'], ['jpeg', 1, 'jpeg'], ['webp', 1, 'webp'], ['png', 2, 'png'], ['jpeg', 0.5, 'jpeg']]) {
    await setOpts(page, { format, scale, pages: 'current', transparent: false });
    const f = await grab(page, clickAct(page, 'download'));
    const m = dims(f.buf);
    h.assert.equal(m.type, type, format + ' type');
    h.assert.equal(m.w, Math.round(d.width * scale), format + ' width');
    h.assert.equal(m.h, Math.round(d.height * scale), format + ' height');
    h.assert(f.name.endsWith('.' + (format === 'jpeg' ? 'jpg' : format)), 'extension ' + f.name);
    h.assert.equal(metadataMarkers(f.buf).length, 0, format + ' carries no EXIF/XMP: ' + metadataMarkers(f.buf));
  }
  const est = await page.textContent('.sx-export-info strong');
  h.assert(/\d+ × \d+ px/.test(est), 'estimate shows size: ' + est);
  await page.evaluate(() => window.LEStudio.lsSet('le-studio-export', { format: 'png', quality: 0.92, scale: 1, transparent: false, pages: 'current' }));
  h.assert.noErrors(page);
};

cases['transparent PNG leaves the background out; PDF of all pages and the pages zip still work'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['export', 'design']);
  await page.evaluate(() => { const c = window.LEStudio; c.newDesign(400, 300, 'Clear test'); c.addText({ text: 'Hi', size: 40 }); });
  await page.waitForTimeout(300);
  await setOpts(page, { format: 'png', scale: 1, transparent: true, pages: 'current' });
  const t = await grab(page, clickAct(page, 'download'));
  const alpha = await page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const x = cv.getContext('2d'); x.drawImage(bmp, 0, 0);
    return x.getImageData(2, 2, 1, 1).data[3];
  }, t.buf.toString('base64'));
  h.assert.equal(alpha, 0, 'corner is transparent');
  await page.evaluate(() => window.LEStudio.addPage(true));
  await page.waitForTimeout(300);
  await setOpts(page, { format: 'pdf', scale: 1, transparent: false, pages: 'all' });
  const pdf2 = await grab(page, clickAct(page, 'download'));
  h.assert.equal(dims(pdf2.buf).type, 'pdf', 'pdf');
  h.assert(pdf2.name === 'clear-test.pdf', 'pdf name ' + pdf2.name);
  await setOpts(page, { format: 'pdf', pages: 'current' });
  const pdf1 = await grab(page, clickAct(page, 'download'));
  h.assert(pdf2.buf.length > pdf1.buf.length * 1.3, 'two-page pdf is bigger than one page');
  await setOpts(page, { format: 'png', pages: 'all', transparent: false });
  const z = await grab(page, clickAct(page, 'download'));
  const files = unzip(z.buf);
  h.assert.equal(files.length, 2, 'two pages in the zip');
  h.assert(files.every((f) => dims(f.data).w === 400 && dims(f.data).h === 300), 'pages are 400×300');
  h.assert.equal(files[0].name, 'clear-test-page-1.png');
  await page.evaluate(() => window.LEStudio.lsSet('le-studio-export', { format: 'png', quality: 0.92, scale: 1, transparent: false, pages: 'current' }));
  h.assert.noErrors(page);
};

cases['Copy image puts a PNG on the clipboard, and a refusal is explained'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop', { permissions: ['clipboard-read', 'clipboard-write'] });
  await h.need(page, ['export', 'design']);
  await setOpts(page, { format: 'jpeg', scale: 1 });
  await page.click('#sx-panel-body .sxe-row:has-text("Copy image")');
  await page.waitForFunction(() => /Copied/.test(document.getElementById('sx-toast').textContent), null, { timeout: 15000 });
  const clip = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const b = await items[0].getType('image/png');
    const bmp = await createImageBitmap(b);
    return { types: items[0].types, w: bmp.width, h: bmp.height };
  });
  const d = await h.doc(page);
  h.assert(clip.types.includes('image/png'), 'png on clipboard');
  h.assert(clip.w === d.width && clip.h === d.height, 'clipboard image is the page size');
  await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); });
  await page.click('#sx-panel-body .sxe-row:has-text("Copy image")');
  await page.waitForFunction(() => /Could not copy/.test(document.getElementById('sx-toast').textContent), null, { timeout: 10000 });
  /* No image clipboard at all: the row stays visible and says why. */
  await page.evaluate(() => { delete window.ClipboardItem; window.LEStudio.openPanel('export', { tab: 'image' }); });
  await page.waitForTimeout(200);
  const row = await page.textContent('#sx-panel-body .sxe-row:has-text("Copy image")');
  h.assert(/Not available in this browser/.test(row), 'explains: ' + row);
  await page.evaluate(() => window.LEStudio.lsSet('le-studio-export', { format: 'png', quality: 0.92, scale: 1, transparent: false, pages: 'current' }));
  h.assert.noErrors(page);
};

cases['Share hands files to the share sheet when it can, and falls back to download otherwise'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await h.need(page, ['export', 'design']);
  await page.evaluate(() => {
    window.__shared = [];
    navigator.canShare = (d) => !!(d && d.files && d.files.length);
    navigator.share = (d) => { window.__shared.push({ n: d.files.length, type: d.files[0].type, name: d.files[0].name, size: d.files[0].size }); return Promise.resolve(); };
  });
  await setOpts(page, { format: 'png', scale: 1, pages: 'current' });
  const gold = await page.getAttribute('#sx-panel-body .sxe-actions .btn-gold', 'data-act');
  h.assert.equal(gold, 'share', 'on a phone that can share, Share is the gold action');
  await page.click('#sx-panel-body [data-act="share"]');
  await page.waitForFunction(() => window.__shared.length === 1, null, { timeout: 15000 });
  const s = await page.evaluate(() => window.__shared[0]);
  h.assert(s.n === 1 && s.type === 'image/png' && s.name === 'sample-scene.png' && s.size > 1000, 'shared one PNG: ' + JSON.stringify(s));
  /* The user closes the sheet: nothing is downloaded, no error. */
  const r = await page.evaluate(async () => { navigator.share = () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })); return LEStudioExport.share(window.LEStudio, [new Blob(['x'], { type: 'image/png' })]); });
  h.assert.equal(r, 'cancelled');
  /* No file sharing: Share stays visible, says what it will do, downloads the file and then offers Copy image and the
     WhatsApp Web hint (LE.share, le-share.js; tests/share.test.js covers the sheet). */
  await page.evaluate(() => { delete navigator.canShare; navigator.canShare = undefined; window.LEStudio.openPanel('export', { tab: 'image' }); });
  await page.waitForTimeout(250);
  h.assert.equal(await page.getAttribute('#sx-panel-body .sxe-actions .btn-gold', 'data-act'), 'download', 'Download is gold without share');
  h.assert(await page.isVisible('#sx-panel-body [data-act="share"]'), 'Share still visible');
  const f = await grab(page, () => page.click('#sx-panel-body [data-act="share"]'));
  h.assert.equal(dims(f.buf).type, 'png', 'fallback downloaded the PNG');
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="fallback"] a[data-lsh-wa]');
  h.assert.equal(await page.$$eval('.sx-modal-card', (m) => m.filter((x) => x.offsetParent).length), 0, 'only one sheet explains it');
  await page.click('dialog.lsh-sheet [data-lsh-close]');
  const api = await page.evaluate(() => LEStudioExport.share(window.LEStudio, [new Blob(['x'], { type: 'image/png' })]));
  h.assert.equal(api, 'unsupported');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['Every size: a zip of N correctly sized, correctly named images; the open page is untouched'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['export', 'design']);
  await page.evaluate(() => window.LEStudio.lsSet('le-studio-export-sizes', { ids: ['ig-post', 'ig-story', 'yt-thumb'], custom: [], format: 'jpeg' }));
  const before = JSON.stringify(await h.doc(page));
  await h.openPanel(page, 'export', { tab: 'sizes' });
  await page.waitForFunction(() => document.querySelectorAll('.sxe-thumb.is-ready').length === 3, null, { timeout: 20000 });
  /* Custom size from the form. */
  await page.fill('.sxe-custom input >> nth=0', '640');
  await page.fill('.sxe-custom input >> nth=1', '200');
  await page.click('.sxe-custom button[type="submit"]');
  await page.waitForFunction(() => document.querySelectorAll('.sxe-thumb.is-ready').length === 4, null, { timeout: 20000 });
  const z = await grab(page, clickAct(page, 'download'));
  h.assert.equal(z.name, 'sample-scene-sizes.zip');
  const files = unzip(z.buf);
  const got = files.map((f) => f.name + ':' + dims(f.data).w + 'x' + dims(f.data).h).sort();
  h.assert.equal(JSON.stringify(got), JSON.stringify([
    'sample-scene-custom-640x200.jpg:640x200',
    'sample-scene-instagram-post-1080x1080.jpg:1080x1080',
    'sample-scene-story-reel-1080x1920.jpg:1080x1920',
    'sample-scene-youtube-thumbnail-1280x720.jpg:1280x720'
  ]), 'zip contents');
  h.assert(files.every((f) => metadataMarkers(f.data).length === 0), 'no metadata in size exports');
  h.assert.equal(JSON.stringify(await h.doc(page)), before, 'open document unchanged');
  /* Adjust one size: the override changes only that size. */
  await page.click('.sxe-thumb >> nth=0');
  await page.waitForSelector('.sxe-detail img[src^="blob:"]');
  await page.click('.sxe-focal button >> nth=0');
  await page.click('.sx-modal-card button:has-text("Done")');
  await page.waitForTimeout(200);
  h.assert(/adjusted/.test(await page.textContent('.sxe-thumb >> nth=0')), 'marked adjusted');
  /* API with progress and cancel. */
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, seen = [];
    const out = await LEStudioExport.renderSizes(c, [{ w: 300, h: 300, name: 'Tiny' }, c.SIZES[0]], { format: 'png', onProgress: (i, n) => seen.push(i + '/' + n) });
    const sig = { cancelled: true };
    let cancelled = false;
    try { await LEStudioExport.renderSizes(c, [c.SIZES[0]], { signal: sig }); } catch (e) { cancelled = !!e.cancelled; }
    return { names: out.map((o) => o.name + ' ' + o.width + 'x' + o.height + ' ' + o.blob.type), seen, cancelled };
  });
  h.assert.equal(r.names[0], 'sample-scene-tiny-300x300.png 300x300 image/png');
  h.assert(r.seen.join() === '0/2,1/2,2/2', 'progress ' + r.seen);
  h.assert(r.cancelled, 'cancel stops the run');
  h.assert.equal(JSON.stringify(await h.doc(page)), before, 'still unchanged');
  await page.evaluate(() => localStorage.removeItem('le-studio-export-sizes'));
  h.assert.noErrors(page);
};

cases['phone: every export tab fits 360 px with the primary action in reach'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'small');
  await h.need(page, ['export', 'design']);
  for (const tab of ['image', 'sizes', 'slides', 'replay']) {
    await h.openPanel(page, 'export', { tab });
    await page.waitForTimeout(300);
    h.assert(await h.noOverflow(page), tab + ': no sideways scroll');
    const box = await page.locator('#sx-panel-body .sxe-actions .btn-gold').boundingBox();
    h.assert(box && box.height >= 44, tab + ': gold action is 44px+');
    h.assert(box.y + box.height <= 740 && box.y > 740 / 2, tab + ': gold action in the lower half, on screen (' + Math.round(box.y) + ')');
    const small = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 27 && !b.closest('.sx-seg') && !b.classList.contains('sxe-slide-x')).map((b) => b.textContent.trim()).slice(0, 3));
    h.assert.equal(small.length, 0, tab + ': tiny buttons ' + small);
  }
  h.assert.noErrors(page);
};

cases['template link row appears when the share dialog exists'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await h.need(page, ['export', 'design']);
  await page.evaluate(() => { window.LE.design = window.LE.design || {}; window.__opened = 0; window.LE.design.openShare = () => { window.__opened++; }; window.LEStudio.openPanel('export', { tab: 'image' }); });
  await page.waitForTimeout(200);
  await page.click('#sx-panel-body .sxe-ways-s');   /* under More ways to save */
  await page.click('#sx-panel-body .sxe-row:has-text("Share as template link")');
  h.assert.equal(await page.evaluate(() => window.__opened), 1);
  h.assert(/no camera metadata/.test(await page.textContent('#sx-panel-body .sxe-privacy')), 'privacy line');
  h.assert.noErrors(page);
};

module.exports = cases;
Object.defineProperty(module.exports, '_lib', { value: { dims, unzip, metadataMarkers, grab }, enumerable: false });
