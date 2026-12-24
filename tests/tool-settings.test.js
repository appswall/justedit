/* Where the settings of a tool page are: the action bar first, then the settings, then the pages or photos.
   On a phone the choices must be in view before a long list, and the Tab key must follow the same order;
   on a computer the settings stay beside the list. */
const L = require('./lib/locked-pdf.js');
const cases = {};

/* The shape of the work area once files are in: tops of the bar, settings and list, and what the Tab key meets first. */
const places = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s), r = (e) => e.getBoundingClientRect();
  const bar = q('.tl-bar'), side = q('.tl-side'), list = q('.tl-list') || q('#grid') || q('.tl-results');
  const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  return {
    bar: r(bar).top, side: r(side).top, sideLeft: r(side).left, list: r(list).top, listRight: r(list).right, height: innerHeight,
    order: after(bar, side) && after(side, list), sticky: getComputedStyle(side).position
  };
});
/* Buttons and boxes of the settings that leave their frame sideways (rows that scroll inside themselves are fine). */
const outside = (page) => page.evaluate(() => Array.from(document.querySelectorAll('.tl-side .btn, .tl-side .tl-chip, .tl-side input:not([type=checkbox]):not([type=file])'))
  .filter((e) => e.offsetParent && !e.closest('.tl-scroll-row') && e.getBoundingClientRect().right > e.closest('.tl-side').getBoundingClientRect().right + 1).map((e) => e.textContent || e.id));
const smallFields = () => Array.from(document.querySelectorAll('#tool input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]), #tool select, #tool textarea')).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id + ' ' + getComputedStyle(e).fontSize);
async function thirty(browser, base, h, url, size) {
  const page = await h.open(browser, base, url, size);
  await page.setInputFiles('input[type=file]', L.upload('contract.pdf', await L.pages(30)));
  await page.waitForFunction(() => document.querySelectorAll('#grid > li').length === 30, null, { timeout: 30000 });
  await page.waitForTimeout(900); /* the page scrolls the tool into view */
  return page;
}

for (const [url, first] of [['/split-pdf/', '#mode'], ['/rotate-pdf/', '.rp-all'], ['/organize-pdf/', '.og-actions']]) {
  cases[url + ' with 30 pages on a phone: the choices are in view above the pages'] = async ({ browser, base, h }) => {
    const page = await thirty(browser, base, h, url, 'small');
    const p = await places(page);
    h.assert(p.order, 'bar, settings, pages in the markup, so the Tab key follows');
    h.assert(p.bar < p.side && p.side < p.list, 'bar, settings, pages on the screen: ' + JSON.stringify(p));
    const box = await page.locator(first).boundingBox();
    h.assert(box.y > 0 && box.y + box.height <= p.height, first + ' is wholly in view: ' + JSON.stringify(box));
    h.assert.equal((await outside(page)).join(), '', 'nothing sticks out of the settings');
    h.assert.equal((await page.evaluate(smallFields)).join(), '', 'fields under 16px, which an iPhone zooms in on');
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
  };
}
cases['split, rotate and organize on a computer: settings stay beside the pages and in view while scrolling'] = async ({ browser, base, h }) => {
  for (const url of ['/split-pdf/', '/rotate-pdf/', '/organize-pdf/']) {
    const page = await thirty(browser, base, h, url, 'desktop');
    const p = await places(page);
    h.assert(p.sideLeft > p.listRight && Math.abs(p.side - p.bar) < 4, url + ' settings beside: ' + JSON.stringify(p));
    h.assert.equal(p.sticky, 'sticky', url);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollBy(0, 500); });
    await page.waitForTimeout(200);
    const top = (await places(page)).side;
    h.assert(top >= 0 && top < 300, url + ' settings still in view after scrolling: ' + top);
    await page.context().close();
  }
};
cases['split on a phone: ways to split, quick picks, all pages after one, pages folded away when they are not needed'] = async ({ browser, base, h }) => {
  const page = await thirty(browser, base, h, '/split-pdf/', 'small');
  const btn = () => page.locator('#splitBtn').innerText();
  const chips = await page.$$eval('#mode .tl-chip', (l) => l.map((c) => { const r = c.getBoundingClientRect(); return [c.firstChild.textContent, Math.round(r.width), r.height >= 44]; }));
  h.assert.equal(chips.map((c) => c[0]).join(), 'Pick pages,One file per page,Every few pages');
  h.assert(chips.every((c) => c[2] && c[1] === chips[0][1] && c[1] > 200), 'full-width choices: ' + JSON.stringify(chips));
  const row = await page.$$eval('.sp-presets .tl-chip', (l) => l.map((c) => { const r = c.getBoundingClientRect(); return [r.top, r.height]; }));
  h.assert(row.every((r) => r[0] === row[0][0] && r[1] >= 44), 'quick picks in one row: ' + JSON.stringify(row));

  await page.locator('[data-n="26"] .tl-pg-pick').click();
  h.assert.equal(await btn(), 'Save 1 page as a PDF');
  await page.getByRole('button', { name: 'All pages after page 26' }).click();
  h.assert.equal(await page.inputValue('#ranges'), '26-30');
  h.assert.equal(await btn(), 'Save 5 pages as one PDF');
  h.assert(!await page.locator('#after').isVisible(), 'gone once every later page is picked');

  await page.click('#mode [data-v="each"]');
  h.assert.equal(await btn(), 'Make 30 PDFs');
  h.assert(!await page.locator('#grid').isVisible(), 'pages folded away');
  await page.getByRole('button', { name: 'Show pages' }).click();
  h.assert(await page.locator('#grid').isVisible(), 'and shown again');
  h.assert.equal(await page.locator('#showPages').innerText(), 'Hide pages');
  await page.click('#mode [data-v="ranges"]');
  h.assert(await page.locator('#grid').isVisible() && !await page.locator('#showPages').isVisible(), 'always there while picking');

  const r = await h.capture(page, () => page.click('#splitBtn'));
  h.assert.equal((await L.readPdf(page, r.buf)).length, 5);
  h.assert(await h.noOverflow(page), 'the page scrolls sideways');
  h.assert.noErrors(page);
};

cases['split on a phone: a second tap on the same spot of a page always takes the pick away, and the tick stays in sight'] = async ({ browser, base, h }) => {
  for (const [width, height] of [[280, 653], [360, 740]]) {
    const page = await thirty(browser, base, h, '/split-pdf/', 'small');
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    for (const at of [0.15, 0.5, 0.7, 0.93]) {
      const b = await page.evaluate(() => { const c = document.querySelector('[data-n="8"]'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top, h: r.height }; });
      await page.touchscreen.tap(b.x, b.y + b.h * at);
      await page.waitForTimeout(150);
      h.assert.equal(await page.inputValue('#ranges'), '8', width + ' px, first tap at ' + at);
      const top = await page.evaluate(() => { const c = document.querySelector('[data-n="8"]'), r = c.getBoundingClientRect(); return [[0.5, 0.2], [0.5, 0.5], [0.5, 0.9], [0.85, 0.15]].every((q) => { const e = document.elementFromPoint(r.left + r.width * q[0], r.top + r.height * q[1]); return e && c.contains(e) && !/All pages/.test(e.textContent); }); });
      h.assert(top, width + ' px: nothing lies over the picked page');
      await page.touchscreen.tap(b.x, b.y + b.h * at);
      await page.waitForTimeout(150);
      h.assert.equal(await page.inputValue('#ranges'), '', width + ' px, second tap at ' + at);
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['page numbers and watermark on a computer: the preview keeps the shape of the page'] = async ({ browser, base, h }) => {
  for (const url of ['/add-page-numbers/', '/watermark-pdf/']) {
    const page = await h.open(browser, base, url, 'desktop');
    await page.setInputFiles('input[type=file]', L.upload('contract.pdf', await L.pages(3)));
    await page.waitForFunction(() => document.querySelector('#cv').width > 400 && !document.querySelector('#go').disabled, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const r = await page.locator('#cv').boundingBox();
    h.assert(Math.abs(r.width / r.height - 595 / 842) < 0.01, url + ' ' + JSON.stringify(r));
    await page.context().close();
  }
};

/* ---------- photo tools ---------- */
const photos = (h, n) => Array.from({ length: n }, (_, i) => ({ name: 'photo-' + (i + 1) + '.jpg', mimeType: 'image/jpeg', buffer: require('fs').readFileSync(h.PHOTO(i % 4)) }));
/* page, its main control, one of the choices folded under "More options" */
const PHOTO_PAGES = [
  ['/compress-image-to-50kb/', '#kbs', '#sizes'], ['/image-compressor/', '#preset', '#mw'], ['/image-resizer/', '#w', '#fmt'],
  ['/image-converter/', '#fmt', '#bg'], ['/png-to-jpg/', '#fmt', '#bg'], ['/image-to-base64/', '#fmt', null]
];
async function twelve(browser, base, h, url, size, n) {
  const page = await h.open(browser, base, url, size);
  await page.setInputFiles('#tool input[type=file]', photos(h, n || 12));
  await page.waitForFunction((n) => document.querySelectorAll('#list > li').length === n && !document.querySelector('#list > .is-busy') && !document.querySelector('.tl-bar .btn-primary').disabled, n || 12, { timeout: 60000 });
  await page.waitForTimeout(900);
  return page;
}
for (const [url, main, more] of PHOTO_PAGES) {
  cases[url + ' with 12 photos on a phone: the main control is in view above small rows with labelled buttons'] = async ({ browser, base, h }) => {
    const page = await twelve(browser, base, h, url, 'small');
    const p = await places(page);
    h.assert(p.order && p.bar < p.side && p.side < p.list, 'bar, settings, photos, on the screen and for the Tab key: ' + JSON.stringify(p));
    const box = await page.locator(main).boundingBox();
    h.assert(box.y > 0 && box.y < p.height, main + ' starts in view: ' + JSON.stringify(box));
    const bad = await page.$$eval('#list button', (l) => l.filter((b) => b.offsetParent && (!b.innerText.trim() || b.getBoundingClientRect().height < 44)).map((b) => b.outerHTML.slice(0, 120)));
    h.assert.equal(bad.join('\n'), '', 'every button of a row has words and is 44 px tall');
    if (more) {
      h.assert(!await page.locator(more).isVisible(), more + ' is folded');
      await page.getByRole('button', { name: 'More options' }).click();
      h.assert(await page.locator(more).isVisible() && await page.getByRole('button', { name: 'Fewer options' }).isVisible(), more + ' opens');
    }
    h.assert.equal((await outside(page)).join(), '', 'nothing sticks out of the settings');
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
    await page.context().close();
  };
}
cases['/watermark-image/ on a phone: the whole preview and the watermark text are in view right after photos are added'] = async ({ browser, base, h }) => {
  for (const n of [1, 5]) {
    const page = await h.open(browser, base, '/watermark-image/', 'small');
    await page.setInputFiles('#tool input[type=file]', photos(h, n));
    await page.waitForFunction(() => document.querySelector('#name').textContent && !document.querySelector('.tl-bar .btn-primary').disabled, null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    const box = (s) => page.locator(s).boundingBox(), card = await box('.wm-stage'), cv = await box('#cv'), text = await box('#wmText');
    h.assert(text.y > card.y + card.height && text.y + text.height <= 740, n + ' photo(s): the text box is in view under the preview: ' + JSON.stringify(text));
    h.assert(card.y > 0 && cv.height > 100 && cv.y >= card.y && cv.y + cv.height <= card.y + card.height, n + ' photo(s): the whole picture shows, with the corner the mark is in: ' + JSON.stringify([card, cv]));
    const p = await places(page);
    h.assert(p.order && p.side < p.list, 'then the file and the other photos: ' + JSON.stringify(p));
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
    await page.context().close();
  }
};
cases['photo rows on a phone: tapping a picture opens it large, with the compare slider, and folds it again; one photo stays large'] = async ({ browser, base, h }) => {
  const page = await twelve(browser, base, h, '/image-compressor/', 'small', 3);
  const card = page.locator('#list > li').nth(1), size = async () => (await card.locator('.tl-card-media').boundingBox()).height;
  h.assert.equal(await size(), 72);
  h.assert(!await card.locator('input[type=range]').isVisible(), 'no slider on a small picture');
  await card.getByRole('button', { name: 'Larger picture: photo-2.jpg' }).click();
  h.assert(await size() > 250 && await card.locator('input[type=range]').isVisible(), 'large, with the slider');
  await card.getByRole('button', { name: 'Smaller picture: photo-2.jpg' }).click();
  h.assert.equal(await size(), 72);
  const r = await h.capture(page, () => card.getByRole('button', { name: 'Save photo-2.jpg' }).click());
  h.assert(/photo-2/.test(r.name) && r.size > 1000, 'Save saves that photo: ' + r.name);
  await card.getByRole('button', { name: 'Remove photo-2.jpg' }).click();
  await page.locator('#list > li').nth(1).getByRole('button', { name: /^Remove/ }).click();
  h.assert(await page.locator('#list > li .tl-card-media').first().evaluate((e) => e.getBoundingClientRect().height) > 200, 'the last photo is large');
  h.assert(!await page.locator('.tl-peek').first().isVisible(), 'and needs no button for it');
  h.assert.noErrors(page);
};
cases['photo tools on a computer: settings beside the photos, everything open, no More options button'] = async ({ browser, base, h }) => {
  for (const [url, , more] of PHOTO_PAGES) {
    const page = await twelve(browser, base, h, url, 'desktop', 6);
    const p = await places(page);
    h.assert(p.sideLeft > p.listRight && Math.abs(p.side - p.bar) < 4 && p.sticky === 'sticky' && p.order, url + ' settings beside: ' + JSON.stringify(p));
    if (more) h.assert(await page.locator(more).isVisible() && !await page.locator('.tl-opts-btn').isVisible(), url + ' ' + more + ' open');
    h.assert.noErrors(page);
    await page.context().close();
  }
};
for (const [url, stage, main] of [['/image-cropper/', '.cr-wrap', '#ar'], ['/image-filters/', '.fx-stage', '#presets'], ['/passport-size-photo-maker/', '#frame', '#zoom'], ['/resize-signature/', '#stage', '#sizes']]) {
  cases[url + ' on a phone: the picture takes about 45% of the screen at most and its main control is in view under it'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, url, 'small');
    await page.setInputFiles('#tool input[type=file]', photos(h, 1));
    await page.locator(main).waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(1500);
    const s = await page.locator(stage).boundingBox(), m = await page.locator(main).boundingBox();
    h.assert(s.height <= 740 * 0.46, 'picture: ' + JSON.stringify(s));
    h.assert(m.y >= s.y + s.height - 1 && m.y < 740, main + ' in view under the picture: ' + JSON.stringify(m));
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
  };
}

for (const [url, list, set, count] of [['/merge-pdf/', '#list', '#outName', 4], ['/pdf-to-jpg/', '#grid', '#dpi', 1]]) {
  cases[url + ' on a phone: the settings come before the list, on a computer they stand beside it'] = async ({ browser, base, h }) => {
    for (const vp of ['small', 'desktop']) {
      const page = await h.open(browser, base, url, vp);
      const pdf = await L.pages(count === 1 ? 12 : 2);
      await page.setInputFiles('#tool input[type=file]', Array.from({ length: count }, (_, i) => L.upload('file-' + i + '.pdf', pdf)));
      await page.locator(list + ' li').first().waitFor({ timeout: 30000 });
      const r = await page.evaluate(([l, s]) => { const a = document.querySelector(l).getBoundingClientRect(), b = document.querySelector(s).getBoundingClientRect(); return { listTop: a.top, listRight: a.right, setBottom: b.bottom, setLeft: b.left, order: !!(document.querySelector(s).compareDocumentPosition(document.querySelector(l)) & 4) }; }, [list, set]);
      h.assert(r.order && (vp === 'small' ? r.setBottom <= r.listTop : r.setLeft > r.listRight), vp + ': ' + JSON.stringify(r));
      h.assert(await h.noOverflow(page), 'the page scrolls sideways');
      h.assert.noErrors(page);
      await page.context().close();
    }
  };
}

module.exports = cases;
