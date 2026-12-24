/* The rows people see most: a word's capitals and its icon share a middle, neighbours share a baseline, the two ends of a
   button have the same space. Read from the font's own numbers and the drawing's box, so it holds on any system's font. */
'use strict';
const cases = {};

/* Runs in the page: every button of `sel` with its icon beside its word. */
function rows(sel) {
  const x = document.createElement('canvas').getContext('2d'), out = [];
  for (const b of document.querySelectorAll(sel)) {
    const r = b.getBoundingClientRect(), w = document.createTreeWalker(b, 4);
    if (!r.width || getComputedStyle(b).visibility === 'hidden') continue;
    let n, t = null, end = 0;
    while ((n = w.nextNode())) {
      if (!n.data.trim()) continue;
      const q = document.createRange(); q.selectNodeContents(n);
      const k = q.getBoundingClientRect();
      if (k.width > 4) { t = t || { k, g: getComputedStyle(n.parentElement) }; end = k.right; }
    }
    if (!t) continue;
    const face = (px) => { x.font = t.g.fontWeight + ' ' + px + 'px ' + t.g.fontFamily; return x.measureText('H'); };
    const base = t.k.top + face(parseFloat(t.g.fontSize)).fontBoundingBoxAscent, cap = face(1000).actualBoundingBoxAscent * parseFloat(t.g.fontSize) / 1000;
    const o = { name: b.textContent.trim().slice(0, 18), size: parseFloat(t.g.fontSize), cap, base, low: base - cap / 2 - (r.top + r.height / 2) };
    const s = b.querySelector('svg'), i = s && s.getBoundingClientRect();
    if (i && i.width && i.right <= t.k.left + 2) {
      const c = [...s.querySelectorAll('path, rect, circle, line, polyline, polygon, ellipse, use')].map((e) => e.getBoundingClientRect()).filter((e) => e.width || e.height);
      o.icon = i.height; o.off = base - cap / 2 - (i.top + i.height / 2);
      o.left = Math.min(...c.map((e) => e.left)) - r.left; o.right = r.right - end;
    }
    out.push(o);
  }
  return out;
}
function check(h, list, where, least, ends) {
  h.assert(list.length >= least, where + ': found ' + list.length + ' buttons');
  const bad = [];
  for (const o of list) {
    if (Math.abs(o.low) > 1) bad.push(o.name + ' sits ' + o.low.toFixed(2) + ' px off its middle');
    if (o.icon && Math.abs(o.off) > 1) bad.push(o.name + ' is ' + o.off.toFixed(2) + ' px off its icon');
    if (o.icon && o.icon > o.cap * 1.8) bad.push(o.name + ': a ' + o.icon + ' px icon beside ' + o.cap.toFixed(1) + ' px capitals');
    if (ends && o.icon && Math.abs(o.left - o.right) > 2) bad.push(o.name + ': ' + o.left.toFixed(1) + ' px before, ' + o.right.toFixed(1) + ' px after');
  }
  const b = list.map((o) => o.base);
  if (Math.max(...b) - Math.min(...b) > 1.01) bad.push('baselines differ by ' + (Math.max(...b) - Math.min(...b)).toFixed(2) + ' px');
  h.assert(!bad.length, where + ': ' + bad.join('; '));
}

cases['Design Studio on a computer: header, toolbar and bottom bar are each one straight line'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const s = LEStudio.scene; s.select([s.layers()[0].id]); });
  await page.waitForFunction(() => document.querySelectorAll('#sx-tool .sx-tb.has-text').length > 3);
  await page.evaluate(() => document.fonts.ready);
  check(h, await page.evaluate(rows, '#sx-head :is(.sx-designs-btn, .sx-iconbtn.has-label:not(.le-qs-btn), .sx-share, .sx-download)'), 'header', 4, true);
  check(h, await page.evaluate(rows, '#sx-tool .sx-tb.has-text:not(.sx-tb-more)'), 'toolbar', 4, true);
  check(h, await page.evaluate(rows, '#sx-foot .sx-footbtn'), 'bottom bar', 4, true);
  h.assert.noErrors(page);
};

/* A field's text is not a text node, so its line is read from the picture: the lowest row of letters that is well filled
   (the baseline; tails of g and p are thin). */
async function inkLine(page, box) {
  const png = (await page.screenshot({ clip: box })).toString('base64');
  return box.y + await page.evaluate(async (b64) => {
    const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const g = new OffscreenCanvas(im.width, im.height).getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data, n = [];
    for (let y = 0; y < im.height; y++) { let k = 0; for (let x = 0; x < im.width; x++) { const i = (y * im.width + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 420) k++; } n.push(k); }
    const most = Math.max(...n); let low = 0; n.forEach((k, y) => { if (k > most * 0.4) low = y; });
    return low;
  }, png);
}

cases['Design Studio on a computer: the design name shares its line with the button beside it'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.evaluate(() => { const i = document.querySelector('#sx-head .sx-name input'); i.value = 'Sample scene'; i.blur(); return document.fonts.ready; });
  const box = (sel) => page.locator(sel).first().boundingBox();
  const name = await box('#sx-head .sx-name input'), word = await box('#sx-head .sx-designs-btn');
  const a = await inkLine(page, { x: name.x + 4, y: name.y, width: name.width - 8, height: name.height });
  const b = await inkLine(page, { x: word.x + 30, y: word.y, width: word.width - 34, height: word.height });
  h.assert.equal(a, b, 'the two baselines');
  h.assert.noErrors(page);
};

cases['PDF Studio and a tool page on a computer: the top bar and the header are straight'] = async ({ browser, base, h }) => {
  const pdf = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await pdf.evaluate(() => document.fonts.ready);
  check(h, await pdf.evaluate(rows, '.ps-top .ps-ib.has-label:not(.le-qs-btn)'), 'PDF Studio', 2, false);
  const tool = await h.open(browser, base, '/image-compressor/', 'desktop');
  await tool.evaluate(() => document.fonts.ready);
  check(h, await tool.evaluate(rows, 'header .btn, header .le-search'), 'site header', 2, false);
  h.assert.noErrors(tool);
};

cases['Design Studio on a phone: a button keeps the letters it was given'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await page.evaluate(() => { const s = LEStudio.scene; s.select([s.layers()[0].id]); });
  await page.waitForSelector('.sx-orail-b');
  /* ".sx button { font: inherit }" once beat every one-class button: 13px regular in place of 10.5px semibold. */
  const r = await page.evaluate(() => [...document.querySelectorAll('.sx-orail-b')].map((b) => { const g = getComputedStyle(b); return g.fontSize + ' ' + g.fontWeight; }));
  h.assert(r.length > 3 && r.every((v) => v === '10.5px 600'), 'object toolbar letters: ' + [...new Set(r)].join(', '));
  h.assert.noErrors(page);
};

module.exports = cases;
