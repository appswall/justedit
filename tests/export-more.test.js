'use strict';
/* Download > More options (le-studio-export-more.js): SVG, size in pixels, print resolution (PNG pHYs, JPG JFIF),
   PDF "Print quality" and "Small file" (selectable text, embedded fonts), selection only. The default path is untouched. */
const cases = {};
const DOWNLOAD = '#sx-panel-body .sxe-actions [data-act="download"]';

async function designWith(browser, base, h) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  const ids = await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 80, y: 80, w: 400, h: 260, fill: { type: 'solid', color: '#7457F0' }, stroke: { width: 6, color: '#222222' } },
    { type: 'shape', shape: 'ellipse', x: 600, y: 100, w: 300, h: 300, fill: { type: 'linear', colors: ['#E0668E', '#F5B042'], angle: 45 }, rotation: 20 },
    { type: 'text', text: 'Certificate of Merit', font: 'Inter', weight: 700, size: 72, x: 80, y: 500, w: 900, h: 100, color: '#17131F', align: 'center' },
    { type: 'text', text: 'Awarded to Priya Nair', font: 'Inter', weight: 400, size: 40, x: 80, y: 640, w: 900, h: 60, color: '#444444' }
  ]);
  await page.waitForTimeout(500);
  return { page, ids };
}
async function openMore(page, h) {
  await h.openPanel(page, 'export', { tab: 'image' });
  const fold = page.locator('#sx-panel-body .sx-fold-head, #sx-panel-body summary, #sx-panel-body button').filter({ hasText: /^More options/ }).first();
  const xo = page.locator('#sx-panel-body .sxe-xo');
  await xo.first().waitFor({ state: 'attached' });
  if (!(await xo.first().isVisible())) await fold.click();
  await page.waitForTimeout(150);
}
async function pick(page, name) { await page.locator('#sx-panel-body').getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(250); }
function chunks(buf) {
  const out = []; let p = 8;
  while (p + 12 <= buf.length) { const len = buf.readUInt32BE(p); out.push({ type: buf.slice(p + 4, p + 8).toString(), data: buf.slice(p + 8, p + 8 + len) }); p += 12 + len; }
  return out;
}
/* Two lists or values, compared as text. */
function same(h, a, b, msg) { h.assert.equal(JSON.stringify(a), JSON.stringify(b), msg); }
async function svgInfo(page, text) {
  return page.evaluate((t) => {
    const doc = new DOMParser().parseFromString(t, 'image/svg+xml');
    const err = doc.querySelector('parsererror');
    const root = doc.documentElement;
    return { error: err ? err.textContent.slice(0, 200) : '', root: root.nodeName, w: root.getAttribute('width'), h: root.getAttribute('height'), texts: [...doc.querySelectorAll('text')].map((x) => x.textContent), paths: doc.querySelectorAll('path').length, images: doc.querySelectorAll('image').length, fontFace: /@font-face/.test(t), gradients: doc.querySelectorAll('linearGradient').length, size: t.length };
  }, text);
}

cases['default download is unchanged: a PNG at 1x with no print density, and the new options sit under More options'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await h.openPanel(page, 'export', { tab: 'image' });
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click());
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'png' && i.w === d.width && i.h === d.height, 'PNG at page size ' + JSON.stringify(i));
  h.assert(!chunks(r.buf).some((c) => c.type === 'pHYs'), 'no pHYs in the default PNG');
  const inMore = await page.evaluate(() => { const x = document.querySelector('#sx-panel-body .sxe-xo'); return !!x && !!x.closest('.sx-fold, details, [data-fold], .sx-sec'); });
  h.assert(inMore, 'the extra controls are inside the More options fold');
  h.assert(!(await page.locator('#sx-panel-body .sxe-xo').first().isVisible()), 'collapsed by default');
  h.assert.noErrors(page);
};

cases['print resolution 300: PNG gets pHYs (11811 px/m) and the pixel size follows the paper size; JPG gets JFIF 300 dpi'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await openMore(page, h);
  await pick(page, '300');
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  const phys = chunks(r.buf).find((c) => c.type === 'pHYs');
  h.assert(phys, 'pHYs chunk present');
  h.assert.equal(phys.data.readUInt32BE(0), 11811, 'x pixels per metre');
  h.assert.equal(phys.data.readUInt32BE(4), 11811, 'y pixels per metre');
  h.assert.equal(phys.data[8], 1, 'unit is the metre');
  const want = Math.round(d.width * 0.75 / 72 * 300);
  h.assert(Math.abs(i.w - want) <= 1, 'width ' + i.w + ' vs ' + want + ' (96 px to the inch at 300 dpi)');
  await page.getByRole('button', { name: 'JPG', exact: true }).click();
  await page.waitForTimeout(250);
  const j = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const b = j.buf;
  h.assert(b[0] === 0xff && b[1] === 0xd8, 'a JPEG');
  const at = b.indexOf(Buffer.from('JFIF\0'));
  h.assert(at > 0 && at < 12, 'JFIF header up front');
  h.assert.equal(b[at + 7], 1, 'units: per inch');
  h.assert.equal(b.readUInt16BE(at + 8), 300, 'x density');
  h.assert.equal(b.readUInt16BE(at + 10), 300, 'y density');
  h.assert.noErrors(page);
};

cases['custom pixel width keeps the ratio'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await openMore(page, h);
  const w = page.locator('[data-xo="width"]');
  await w.fill('540');
  await w.dispatchEvent('change');
  await page.waitForTimeout(300);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  h.assert.equal(i.w, 540, 'width');
  h.assert(Math.abs(i.h - Math.round(540 * d.height / d.width)) <= 1, 'height keeps the ratio: ' + i.h);
  h.assert.noErrors(page);
};

cases['SVG: parses, keeps text as text, shapes as paths, embeds the font'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await openMore(page, h);
  const r = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  h.assert(/\.svg$/.test(r.name), 'named .svg: ' + r.name);
  const txt = r.buf.toString('utf8');
  const s = await svgInfo(page, txt);
  h.assert(!s.error, 'parses as XML: ' + s.error);
  h.assert.equal(s.root, 'svg', 'root element');
  h.assert(s.texts.includes('Certificate of Merit') && s.texts.includes('Awarded to Priya Nair'), 'text stays text: ' + JSON.stringify(s.texts));
  h.assert(s.paths >= 2, 'shapes are paths: ' + s.paths);
  h.assert(s.gradients >= 1, 'the gradient stays a gradient');
  h.assert(s.fontFace, 'fonts embedded with @font-face');
  h.assert(s.images === 0, 'no pictures needed for this design: ' + s.images);
  h.assert.noErrors(page);
};

cases['SVG without embedded fonts is smaller and has no @font-face'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await openMore(page, h);
  const a = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  await page.locator('#sx-panel-body .sxe-xo').getByText('Embed fonts in SVG').click();
  await page.waitForTimeout(200);
  const b = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const sb = await svgInfo(page, b.buf.toString('utf8'));
  h.assert(!sb.fontFace && b.size < a.size, 'smaller without fonts: ' + b.size + ' vs ' + a.size);
};

cases['SVG: a photo is embedded as an image, an effect layer becomes a picture, the rest stays vector'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.addLayers(page, [{ type: 'text', text: 'Hello vector', font: 'Inter', size: 60, x: 40, y: 40, w: 600, h: 80, color: '#ffffff' }]);
  await page.waitForTimeout(400);
  await openMore(page, h);
  const r = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const s = await svgInfo(page, r.buf.toString('utf8'));
  h.assert(!s.error, 'parses: ' + s.error);
  h.assert(s.images >= 1, 'the photo is an <image>: ' + s.images);
  h.assert(s.texts.includes('Hello vector'), 'text is still text');
};

cases['PDF Print quality: selectable text, embedded font, correct page size'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await pick(page, 'Print quality');
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 90000);
  h.assert(r.buf.slice(0, 5).toString() === '%PDF-', 'a PDF');
  const raw = r.buf.toString('latin1');
  h.assert(/\/Type\s*\/Font\b/.test(raw) || /\/Font\b/.test(raw), 'has /Font');
  h.assert(/\/FontFile2|\/FontFile3/.test(raw) || /\/Subtype\s*\/(TrueType|CIDFontType2|Type0)/.test(raw), 'an embedded font program');
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 1, 'one page');
  h.assert(/Certificate of Merit/.test(info.text) && /Priya Nair/.test(info.text), 'text can be read back (selectable): ' + info.text.slice(0, 120));
  const d = await h.doc(page);
  h.assert(Math.abs(info.sizes[0][0] / info.sizes[0][1] - d.width / d.height) < 0.02, 'page ratio');
  h.assert.noErrors(page);
};

cases['SVG and PDF: Hindi and accents keep their marks, Arabic its joins, and both lines show, as on the page'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addLayers(page, [
    { type: 'text', text: 'दिवाली की', font: 'Noto Sans Devanagari', size: 60, x: 40, y: 40, w: 900, h: 80, color: '#111111', letterSpacing: 6 },
    { type: 'text', text: 'مرحبا بكم', font: 'Noto Sans Arabic', size: 60, x: 40, y: 200, w: 900, h: 80, color: '#111111', letterSpacing: 6 },
    { type: 'text', text: 'cafe\u0301', font: 'Inter', size: 60, x: 40, y: 520, w: 900, h: 80, color: '#111111', letterSpacing: 6 },
    { type: 'text', text: '\ud83c\udf89 Party', font: 'Inter', size: 60, x: 40, y: 680, w: 900, h: 80, color: '#111111' },
    { type: 'text', text: 'Plain', font: 'Inter', size: 60, x: 40, y: 360, w: 900, h: 80, color: '#111111', letterSpacing: 6, underline: true, strike: true }
  ]);
  await h.openPanel(page, 'export', { tab: 'image' });
  await openMore(page, h);
  const svg = (await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000)).buf.toString('utf8');
  const v = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return { texts: [...d.querySelectorAll('text')].map((x) => [x.textContent, x.getAttribute('letter-spacing')]), lines: d.querySelectorAll('line').length }; }, svg);
  same(h, v.texts, [['दिवाली की', '6'], ['مرحبا بكم', null], ['cafe\u0301', '6'], ['\ud83c\udf89 Party', null], ['Plain', '6']], 'SVG: Arabic is not spaced');
  h.assert.equal(v.lines, 2, 'SVG: underline and strike-through');
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await pick(page, 'Print quality');
  await page.evaluate(async () => {   /* what is written into the file */
    const W = window.Worker;   /* on the page, where the calls can be watched: the same code as in the worker */
    window.Worker = function (u, o) { if (/le-pdf-make/.test(u)) throw new Error('no worker'); return new W(u, o); };
    if (window.LE.pdfMake) window.LE.pdfMake._end();
    if (!window.LE.pdf) await window.LE.lazy('/assets/js/le-pdf.js');
    await window.LE.pdf.ready();
    window.__pdf = { text: [], lines: 0, pictures: 0 };
    const P = window.PDFLib.PDFPage.prototype, t = P.drawText, l = P.drawLine, m = P.drawImage;
    P.drawImage = function () { window.__pdf.pictures++; return m.apply(this, arguments); };
    P.drawText = function (s) { window.__pdf.text.push(s); return t.apply(this, arguments); };
    P.drawLine = function () { window.__pdf.lines++; return l.apply(this, arguments); };
  });
  const pdf = await h.capture(page, () => page.locator(DOWNLOAD).click(), 90000);
  h.assert(pdf.buf.slice(0, 5).toString() === '%PDF-', 'a PDF');
  const p = await page.evaluate(() => window.__pdf);
  same(h, p.text, ['c', 'a', 'f', 'e\u0301', 'Plain'], 'PDF: spaced accents letter by letter, the rest in one go');
  h.assert.equal(p.pictures, 3, 'PDF: Hindi, Arabic and emoji, which the PDF writer cannot set as the page does, are pictures');
  const read = (await h.pdfRead(browser, base, pdf.buf)).text;
  for (const w of ['दिवाली', 'مرحبا', 'Party']) h.assert(read.includes(w), 'the words of a picture can still be searched: ' + w + ' in ' + read);
  h.assert.equal(p.lines, 2, 'PDF: underline and strike-through');
  h.assert.noErrors(page);
};

cases['PDF Small file is smaller than Print quality when the page holds a photo, and keeps its text'] = async ({ browser, base, h }) => {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(0));
  await h.addLayers(page, [{ type: 'text', text: 'Annual report', font: 'Inter', size: 64, x: 40, y: 40, w: 700, h: 90, color: '#ffffff' }]);
  await page.waitForTimeout(400);
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.waitForTimeout(250);
  await openMore(page, h);
  await pick(page, 'Print quality');
  const big = await h.capture(page, () => page.locator(DOWNLOAD).click(), 120000);
  await pick(page, 'Small file');
  const small = await h.capture(page, () => page.locator(DOWNLOAD).click(), 120000);
  h.assert(small.size < big.size, 'small ' + small.size + ' < print ' + big.size);
  const info = await h.pdfRead(browser, base, small.buf);
  h.assert(/Annual report/.test(info.text), 'text still selectable in the small file: ' + info.text.slice(0, 80));
};

cases['selection only: exports just the selected layers, cropped, as PNG and SVG'] = async ({ browser, base, h }) => {
  const { page, ids } = await designWith(browser, base, h);
  const d = await h.doc(page);
  await page.evaluate((id) => window.LEStudio.scene.select([id]), ids[2]);
  await page.waitForTimeout(200);
  await openMore(page, h);
  await page.locator('#sx-panel-body .sxe-xo').getByText('Selected layers only').click();
  await page.waitForTimeout(300);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'png', 'png');
  h.assert(i.w < d.width && i.h < 200 && i.w >= 880, 'cropped to the text box: ' + JSON.stringify(i));
  const s = await h.capture(page, () => page.locator('[data-xo="svg"]').click(), 60000);
  const info = await svgInfo(page, s.buf.toString('utf8'));
  h.assert(!info.error && info.texts.length === 1 && info.texts[0] === 'Certificate of Merit' && info.paths === 0, 'only the selected text: ' + JSON.stringify(info.texts));
  h.assert.noErrors(page);
};

cases['Print quality and Small file: Hindi and emoji words are pictures that can still be searched, the panel says so, and a round photo keeps its see-through corners'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addLayers(page, [
    { type: 'shape', shape: 'rect', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'solid', color: '#0B6E4F' } },
    { type: 'text', text: 'प्रिया शर्मा', font: 'Noto Sans Devanagari', size: 70, x: 60, y: 60, w: 900, h: 100, color: '#ffffff' },
    { type: 'text', text: 'Plain words', font: 'Inter', size: 70, x: 60, y: 260, w: 900, h: 100, color: '#ffffff' }
  ]);
  await h.addPhoto(page);
  const r = await page.evaluate(async () => {
    const c = LEStudio;
    await LE.modules.need('exportmore');
    const im = c.scene.layers().find((l) => l.type === 'image');
    c.scene.update(im.id, { x: 200, y: 450, w: 500, h: 500, crop: null, radius: 250 });
    c.syncProject();
    if (!LE.pdf) await LE.lazy('/assets/js/le-pdf.js');
    await LE.pdf.ready();
    const out = {};
    for (const mode of ['print', 'small']) {
      const items = await LEStudioExportMore.make(c, { format: 'pdf', pages: 'current' }, { pdfMode: mode }, 'a');
      const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await items[0].blob.arrayBuffer()), isEvalSupported: false }).promise, pg = await pdf.getPage(1);
      const words = (await pg.getTextContent()).items.map((i) => i.str).join(' ');
      const v = pg.getViewport({ scale: 1 }), pc = document.createElement('canvas'); pc.width = v.width; pc.height = v.height;
      await pg.render({ canvasContext: pc.getContext('2d'), viewport: v }).promise;
      const at = (X, Y) => [...pc.getContext('2d').getImageData(Math.round(X * v.width / 1080), Math.round(Y * v.height / 1080), 1, 1).data].slice(0, 3);
      out[mode] = { pictured: items.pictured, words, corner: at(210, 460), middle: at(450, 700) };
    }
    return out;
  });
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 14);
  for (const m of ['print', 'small']) {
    h.assert.equal(r[m].pictured, 1, m + ': one text is a picture');
    h.assert(/प्रिया/.test(r[m].words) && /Plain words/.test(r[m].words), m + ': every word can be searched: ' + r[m].words);
    h.assert(near(r[m].corner, [11, 110, 79]), m + ': no box round the photo ' + r[m].corner);
    h.assert(!near(r[m].middle, [11, 110, 79]), m + ': the photo is there ' + r[m].middle);
  }
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await openMore(page, h);
  await pick(page, 'Print quality');
  const line = page.locator('#sx-panel-body .sxe-aspic');
  await line.waitFor({ state: 'visible' });
  h.assert(/^One text is saved as a picture/.test(await line.textContent()), 'the panel says so');
  h.assert.noErrors(page);
};

cases['PDFs are written in a worker: the page never loads the library, Cancel stops it, and without a worker the file is the same'] = async ({ browser, base, h }) => {
  const make = async (blocked) => {
    const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
    if (blocked) await page.evaluate(() => { const W = window.Worker; window.Worker = function (u, o) { if (/le-pdf-make/.test(u)) throw new Error('no worker here'); return new W(u, o); }; });
    await h.addLayers(page, [
      { type: 'shape', shape: 'rect', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'linear', colors: ['#E0668E', '#F5B042'], angle: 45 } },
      { type: 'text', text: 'Quiet page', font: 'Inter', size: 90, x: 60, y: 200, w: 900, h: 120, color: '#111111', shadow: { x: 4, y: 4, blur: 10, color: '#00000066' } },
      { type: 'text', text: 'Sharp words', font: 'Inter', size: 60, x: 60, y: 500, w: 900, h: 90, color: '#111111' }
    ]);
    await h.need(page, ['export', 'exportmore']);
    const r = await page.evaluate(async () => {
      const c = LEStudio, X = LEStudioExportMore;
      const b = (await X.make(c, { format: 'pdf', pages: 'current' }, { pdfMode: 'print' }, 'a'))[0].blob, lib = !!window.PDFLib;
      const sig = { cancelled: false }, t = performance.now();
      const p = X.make(c, { format: 'pdf', pages: 'current', signal: sig }, { pdfMode: 'print' }, 'a').then(() => 'made', (e) => e.cancelled ? 'cancelled' : String(e));
      sig.cancelled = true;
      const end = await p, ms = performance.now() - t;
      const again = (await X.make(c, { format: 'pdf', pages: 'current' }, { pdfMode: 'print' }, 'a'))[0].blob.size;
      const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      return { lib, end, ms, again, size: b.size, b64: btoa(s) };
    });
    const read = await h.pdfRead(browser, base, Buffer.from(r.b64, 'base64'));
    h.assert(/Quiet page/.test(read.text) && /Sharp words/.test(read.text), 'every word is there: ' + read.text);
    h.assert.equal(r.end, 'cancelled', 'Cancel stops it');
    h.assert(r.ms < 3000, 'soon: ' + r.ms);
    h.assert(Math.abs(r.again - r.size) < 50, 'and the next one is whole');
    await page.context().close();
    return r;
  };
  const there = await make(false), here = await make(true);
  h.assert(!there.lib, 'the page did not load the PDF library');
  h.assert(here.lib, 'without a worker the page does it');
  h.assert(Math.abs(there.size - here.size) < there.size * 0.02, 'the same file: ' + there.size + ' and ' + here.size);
};

cases['a page drawn in strips is the page drawn in one go'] = async ({ browser, base, h }) => {
  const { page } = await designWith(browser, base, h);
  await h.addPhoto(page);
  const r = await page.evaluate(async () => {
    const c = LEStudio, d = c.doc(), k = 1.7, sheet = document.createElement('canvas');
    let n = 0;
    const each = (cv, y, w, hh) => { if (!n++) { sheet.width = w; sheet.height = hh; } sheet.getContext('2d').drawImage(cv, 0, y); };
    const none = await c.hiddenRender(d, k, { strips: each }), whole = await c.hiddenRender(d, k);
    const a = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data, b = whole.getContext('2d').getImageData(0, 0, whole.width, whole.height).data;
    let off = 0; for (let i = 0; i < b.length; i++) if (Math.abs(a[i] - b[i]) > 12) off++;
    return { n, none: none === null, same: a.length === b.length, off: off / b.length };
  });
  h.assert(r.none && r.same && r.n > 3, 'several strips make the whole size ' + JSON.stringify(r));
  h.assert(r.off < 0.0005, 'and the same picture ' + r.off);
  h.assert.noErrors(page);
};

cases['links on layers are in a sharp PDF and in a picture PDF of a paper size'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addLayers(page, [{ type: 'text', text: 'Visit us', font: 'Inter', size: 90, x: 60, y: 200, w: 900, h: 120, color: '#111111', link: { url: 'https://example.com/shop' } }]);
  await h.need(page, ['export', 'exportmore']);
  const r = await page.evaluate(async () => {
    const c = LEStudio, out = {}, had = !!window.PDFLib;
    const links = async (b) => (await (await (await window.pdfjsLib.getDocument({ data: new Uint8Array(await b.arrayBuffer()), isEvalSupported: false }).promise).getPage(1)).getAnnotations()).map((a) => a.url || a.unsafeUrl);
    const sharp = (await LEStudioExportMore.make(c, { format: 'pdf', pages: 'current' }, { pdfMode: 'print' }, 'a'))[0].blob;
    out.sharp = await links(sharp);
    const d = c.doc(); d.print = { v: 1, paper: 'square', w: 210, h: 210, dpi: 300 }; c.replaceDoc(d, true);
    c.lsSet('le-studio-export-more', { printMode: '' }); c.S._xo = null;
    out.picture = await links(await c.exportImage({ format: 'pdf', pages: 'current', dryRun: true, name: 'x' }));
    return Object.assign(out, { had });
  });
  h.assert(!r.had, 'the library was not on the page before');
  h.assert.equal(JSON.stringify(r.sharp), '["https://example.com/shop"]', 'sharp');
  h.assert.equal(JSON.stringify(r.picture), '["https://example.com/shop"]', 'picture');
};

module.exports = cases;
