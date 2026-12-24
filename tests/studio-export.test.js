'use strict';
/* Export downloads (PNG/JPG/WebP/PDF), projects (autosave, reopen, .leproject round trip, versions, delete).
   Ported to the rebuilt export panel (le-studio-export.js: tabs Image · Every size · Slides · Replay, sticky actions):
   the primary Download is `.sxe-actions [data-act="download"]` on the Image tab. */
const cases = {};
const DOWNLOAD = '#sx-panel-body .sxe-actions [data-act="download"]';

async function exportPage(browser, base, h, file) {
  const page = await h.openPhotoDesign(browser, base, 'desktop', file || h.PHOTO(0));
  return page;
}
async function download(page, h, format, scale) {
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: format, exact: true }).click();
  if (scale) await page.locator('.sx-chip', { hasText: new RegExp('^' + scale + '×') }).click();
  await page.waitForTimeout(150);
  return h.capture(page, () => page.locator(DOWNLOAD).click());
}

/* ---------- export ---------- */
cases['export PNG at 1x and 2x: a real PNG of the page size and double size'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  const d = await h.doc(page);
  const a = await download(page, h, 'PNG', '1');
  const ia = h.imageInfo(a.buf);
  h.assert(a.size > 2000 && /\.png$/.test(a.name), 'non-empty .png: ' + a.name + ' ' + a.size);
  h.assert(ia.type === 'png' && ia.w === d.width && ia.h === d.height, 'PNG dimensions ' + JSON.stringify(ia) + ' vs ' + d.width + 'x' + d.height);
  const b = await download(page, h, 'PNG', '2');
  const ib = h.imageInfo(b.buf);
  h.assert(ib.w === d.width * 2 && ib.h === d.height * 2, '2x PNG ' + JSON.stringify(ib));
  h.assert(b.size > a.size, '2x is larger on disk');
  h.assert.noErrors(page);
};
cases['export JPG: a real JPEG with the page dimensions'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  const d = await h.doc(page);
  const r = await download(page, h, 'JPG', '1');
  const i = h.imageInfo(r.buf);
  h.assert(/\.jpg$/.test(r.name), 'extension .jpg: ' + r.name);
  h.assert(i.type === 'jpeg' && i.w === d.width && i.h === d.height, 'JPEG ' + JSON.stringify(i));
  h.assert(r.size > 2000, 'non-empty');
};
cases['export WebP: a real WebP with the page dimensions'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  const d = await h.doc(page);
  const r = await download(page, h, 'WebP', '1');
  const i = h.imageInfo(r.buf);
  h.assert(/\.webp$/.test(r.name), 'extension .webp: ' + r.name);
  h.assert(i.type === 'webp' && i.w === d.width && i.h === d.height, 'WebP ' + JSON.stringify(i));
};
cases['export PDF: a one-page PDF whose page ratio matches the design'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  const d = await h.doc(page);
  const r = await download(page, h, 'PDF', '1');
  h.assert(/\.pdf$/.test(r.name) && r.buf.slice(0, 5).toString() === '%PDF-', 'PDF header, name ' + r.name);
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 1, 'pages');
  const ratio = info.sizes[0][0] / info.sizes[0][1];
  h.assert(Math.abs(ratio - d.width / d.height) < 0.02, 'page ratio ' + ratio + ' vs ' + d.width / d.height);
};
cases['export a 3-page design as one PDF with 3 pages, and as a ZIP of images'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  await page.evaluate(() => { window.LEStudio.addPage(true); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.LEStudio.addPage(true); });
  await page.waitForTimeout(400);
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.getByText(/All 3 pages/).click();
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 3, 'PDF has 3 pages');
  await page.getByRole('button', { name: 'PNG', exact: true }).click();
  await page.getByText(/All 3 pages/).click();
  const z = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  h.assert(/\.zip$/.test(z.name) && z.buf.slice(0, 2).toString() === 'PK', 'a zip: ' + z.name);
  h.assert((z.buf.toString('latin1').match(/-page-\d\.png/g) || []).length >= 3, 'three page images inside the zip');
};
cases['Ctrl+E opens the export panel and the estimate line shows size and weight'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  await page.evaluate(() => window.LEStudio.scene.el.focus());
  await h.key(page, 'e', { ctrl: true });
  await page.waitForSelector('#sx-panel:not([hidden])');
  await page.waitForFunction(() => /\d+ × \d+ px/.test(document.getElementById('sx-panel-body').innerText), null, { timeout: 8000 });
  const t = await page.innerText('#sx-panel-body');
  h.assert(/ESTIMATED/i.test(t) && /\d+ × \d+ px/.test(t), 'estimate shown: ' + t.slice(0, 140));
};
cases['the Download button in the header opens Export and a download works'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  await page.click('#sx-head .sx-download');
  await page.waitForSelector(DOWNLOAD);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click());
  h.assert(r.size > 1000, 'something downloaded');
};
cases['export file name field sets the downloaded name'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  await h.openPanel(page, 'export', { tab: 'image' });
  /* The name sits under More options: shown open as a section when it holds two controls or fewer, otherwise a fold. */
  if (!(await page.locator('#sx-panel-body details[data-le-fold="export.options"]').evaluate((d) => d.open))) await page.click('#sx-panel-body details[data-le-fold="export.options"] > summary');
  await page.locator('#sx-panel-body input.sx-input[maxlength="80"]').fill('my launch post');
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click());
  h.assert(/^my[-_ ]launch[-_ ]post\.jpg$/i.test(r.name), 'name ' + r.name);
};

/* ---------- the right type, and under a size (le-size-encode.js) ---------- */
const typeOn = (page) => page.evaluate(() => document.querySelector('.sxe-types [aria-pressed="true"] span').textContent);
const infoLine = (page) => page.locator('#sx-panel-body .sx-export-info').innerText();
cases['a JPG photo is offered as JPG; so is one with words on it; flat colour and a type picked by hand keep PNG, also after a reload; the next design is not changed'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await typeOn(page), 'JPG', 'photo');
  await page.waitForFunction(() => [...document.querySelectorAll('.sxe-types small')].every((x) => /\d (KB|MB)/.test(x.textContent)), null, { timeout: 15000 });
  /* a scale is not a choice of type */
  await page.locator('.sxe-scales .sx-chip', { hasText: /^2×/ }).click();
  h.assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('le-studio-export')).format), 'png', 'kept on the device: the person\'s own type');
  await h.addLayers(page, [{ type: 'text', text: 'Sale', x: 40, y: 40, w: 300, h: 90, size: 60 }]);
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await typeOn(page), 'JPG', 'photo with words');
  const box = await page.evaluate(() => { const d = window.LEStudio.doc(); return { w: d.width, h: d.height }; });
  await h.addLayers(page, [{ type: 'shape', shape: 'rectangle', x: 0, y: 0, w: box.w, h: Math.round(box.h * 0.7), fill: '#ffcc00' }]);
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await typeOn(page), 'PNG', 'mostly flat colour');
  await page.evaluate(() => { window.LEStudio.scene.undo(); window.LEStudio.scene.undo(); });
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await typeOn(page), 'JPG', 'photo again');
  await page.getByRole('button', { name: 'PNG', exact: true }).click();
  await page.waitForTimeout(1800);
  const id = await page.evaluate(async () => { const c = window.LEStudio, p = c.S.project; await window.LE.project.save(p); return p.id; });
  await page.reload();
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate((i) => window.LEStudio.openProject(i), id);
  await page.waitForFunction((i) => window.LEStudio.S.project && window.LEStudio.S.project.id === i && window.LEStudio.scene.layers().length === 1, id);
  await h.openPanel(page, 'export', { tab: 'image' });
  h.assert.equal(await typeOn(page), 'PNG', 'the type picked for this design, after a reload');
  h.assert.noErrors(page);
};
cases['Under 200 KB: a 12 megapixel photo is saved at most 200,000 bytes big, as the panel says; without a limit nothing changes'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h, await h.makeJpeg(browser, base, 3000, 4000, 'studio-export-12mp.jpg'));
  await h.openPanel(page, 'export', { tab: 'image' });
  const plain = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const same = await page.evaluate(async () => { const c = window.LEStudio, cv = await c.scene.render(1), b = await window.LE.exportImage(cv, { format: 'jpeg', quality: 0.92 }); return b.size; });
  h.assert.equal(plain.size, same, 'no limit: the same file as ever');
  await page.locator('.sxe-limits .sx-chip', { hasText: 'Under 200 KB' }).click();
  await page.waitForFunction(() => /px · [\d.]+ KB/.test(document.querySelector('#sx-panel-body .sx-export-info strong').textContent), null, { timeout: 60000 });
  const said = await infoLine(page);
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000), i = h.imageInfo(r.buf);
  h.assert(i.type === 'jpeg' && r.size <= 200000 && r.size > 120000, 'size ' + r.size);
  h.assert(said.includes(i.w + ' × ' + i.h + ' px') && said.includes((r.size / 1024).toFixed(1).replace(/\.0$/, '')), said + ' / ' + JSON.stringify(i) + ' ' + r.size);
  h.assert(Math.abs(i.w / i.h - 0.75) < 0.01, 'shape kept');
  /* a limit no clear picture can meet is said, not hidden */
  await page.locator('.sxe-limits .sx-chip', { hasText: 'Other' }).click();
  await page.fill('.sxe-limit-own input', '5');
  await page.press('.sxe-limit-own input', 'Enter');
  await page.waitForFunction(() => /smallest clear file is/.test(document.querySelector('#sx-panel-body .sx-export-info').innerText), null, { timeout: 60000 });
  h.assert.noErrors(page);
};
cases['a PDF of all pages: one page canvas at a time, "Page 2 of 4", Cancel, and the same pages as before to the pixel'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h, await h.makeJpeg(browser, base, 1500, 2000, 'studio-export-pages.jpg'));
  await page.evaluate(async () => {
    const c = window.LEStudio;
    for (let i = 0; i < 3; i++) { c.addPage(true); await new Promise((r) => setTimeout(r, 250)); c.scene.add({ type: 'text', text: 'Page ' + (i + 2), x: 100, y: 200, w: 900, h: 240, size: 160, color: '#1133aa' }); }
    c.syncProject();
    const all = [], make = document.createElement.bind(document);
    document.createElement = function (t) { const e = make.apply(document, arguments); if (String(t).toLowerCase() === 'canvas') all.push(e); return e; };
    window.__peak = 0; window.__said = [];
    setInterval(() => { window.__peak = Math.max(window.__peak, all.filter((x) => x.width === 1500 && x.height === 2000).length); const t = document.querySelector('.sxe-progress span'); if (t && window.__said.indexOf(t.textContent) < 0) window.__said.push(t.textContent); }, 10);
  });
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  await page.getByText(/All 4 pages/).first().click();
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__peak = 0; });
  const r = await h.capture(page, () => page.locator(DOWNLOAD).click(), 60000);
  const seen = await page.evaluate(() => ({ peak: window.__peak, said: window.__said }));
  h.assert(seen.peak <= 1, 'full page canvases at once: ' + seen.peak);
  h.assert(seen.said.some((t) => /^Page [234] of 4$/.test(t)), 'progress: ' + seen.said.join(', '));
  const diff = await page.evaluate(async (b64) => {
    const c = window.LEStudio, cs = [], P = window.LE.pdf;
    for (const d of c.S.project.pages) cs.push(await c.hiddenRender(d, 1, { includeBackground: true }));
    const A = await P.open(new Uint8Array(await P.fromImages(cs, { pageSize: 'fit', margin: 0 }))), B = await P.open(Uint8Array.from(atob(b64), (x) => x.charCodeAt(0))), out = [A.pageCount, B.pageCount];
    for (let i = 0; i < A.pageCount; i++) {
      const a = await A.render(i, 0.75), b = await B.render(i, 0.75), x = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, y = b.getContext('2d').getImageData(0, 0, b.width, b.height).data;
      let n = a.width === b.width && a.height === b.height ? 0 : -1;
      for (let k = 0; n >= 0 && k < x.length; k++) if (x[k] !== y[k]) n++;
      out.push(n);
    }
    return out.join();
  }, r.buf.toString('base64'));
  h.assert.equal(diff, '4,4,0,0,0,0', 'pages, and pixels that differ on each');
  let saved = false;
  page.on('download', () => { saved = true; });
  await page.locator(DOWNLOAD).click();
  await page.locator('.sxe-progress button').click();
  await page.waitForFunction(() => !document.querySelector('.sxe-progress') && !document.querySelector('.sxe-actions [data-act="download"]').disabled, null, { timeout: 5000 });
  await page.waitForTimeout(400);
  h.assert(!saved, 'nothing is saved after Cancel');
  h.assert.noErrors(page);
};

/* ---------- projects ---------- */
async function projectPage(browser, base, h) {
  const page = await h.openPhotoDesign(browser, base, 'desktop', h.PHOTO(1));
  await h.addLayers(page, [{ type: 'text', text: 'Saved text', x: 40, y: 40, w: 300, h: 80, size: 50, color: '#E0668E' }]);
  await page.waitForTimeout(300);
  return page;
}
cases['autosave: a project appears in the list, and reloading the page restores the same document'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  const before = await h.doc(page);
  const list = await h.savedProjects(page);
  h.assert.equal(list.length, 1, 'one saved project');
  h.assert(list[0].width === before.width && list[0].height === before.height && list[0].pages === 1, 'ledger entry ' + JSON.stringify(list[0]));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  h.assert(h.sameDoc(before, await h.doc(page)), 'document identical after reload');
  h.assert(await page.locator('#sx-start').isHidden(), 'start screen skipped');
  h.assert.noErrors(page);
};
cases['the start screen lists saved designs and clicking one reopens it identically'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  const before = await h.doc(page);
  await h.savedProjects(page);
  await page.evaluate(() => window.LEStudio.cmd('newDesign'));
  await page.waitForSelector('#sx-start:not([hidden])');
  await page.waitForSelector('.sh-designs-sec:not([hidden]) .sh-design .sh-card-art', { timeout: 8000 });
  await page.locator('.sh-design .sh-card-art').first().click();
  await page.waitForFunction(() => document.getElementById('sx-start').hidden);
  await page.waitForTimeout(700);
  h.assert(h.sameDoc(before, await h.doc(page)), 'identical after reopening from the list');
};
cases['Your designs panel: duplicate a design'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  await h.savedProjects(page);
  await h.openPanel(page, 'projects');
  await page.click('.sx-proj-more');
  await page.locator('#sx-pop button', { hasText: 'Duplicate' }).click();
  await page.waitForTimeout(800);
  h.assert.equal((await page.evaluate(() => window.LE.project.list())).length, 2, 'two projects after duplicate');
};
cases['design pack export then import gives back the same document; a file with the old name opens too'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  const before = await h.doc(page);
  const shot = () => page.evaluate(async () => (await window.LEStudio.scene.render(1)).toDataURL());
  const look = await shot();
  await h.openPanel(page, 'projects');
  const f = await h.capture(page, () => page.getByRole('button', { name: 'Export this design' }).click());
  h.assert(/\.jepack$/.test(f.name) && f.buf.slice(0, 2).toString() === 'PK', 'a zip named .jepack: ' + f.name);
  h.assert(f.size > 2000, 'non-empty');
  // start from a clean state, then import the file through the real chooser
  await page.evaluate(() => window.LEStudio.cmd('newDesign'));
  await page.waitForSelector('#sx-start:not([hidden])');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=import]')]);
  await fc.setFiles({ name: f.name.replace('.jepack', '.leproject'), mimeType: 'application/zip', buffer: f.buf });
  await page.waitForFunction(() => window.LEStudio.S.project && window.LEStudio.scene.layers().length === 2, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  const after = await h.doc(page);
  /* The sample photo has EXIF and IPTC blocks; they stay out of the pack, so the photo (the same pixels) has a new id. */
  const i = before.layers.findIndex((l) => l.type === 'image');
  h.assert(await page.evaluate((id) => !!window.LEStudio.S.project.assets[id], after.layers[i].src), 'the photo is there');
  h.assert.equal(await shot(), look, 'the same picture');
  after.layers[i].src = before.layers[i].src;
  h.assert(h.sameDoc(before, after), 'round trip equals the original: ' + JSON.stringify(after).slice(0, 200));
  h.assert.noErrors(page);
};
cases['version history: save a version, change the design, restore it'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  const v1 = await h.doc(page);
  await h.openPanel(page, 'history');
  await page.locator('input[aria-label="Version name"]').fill('Before the big change');
  await page.getByRole('button', { name: 'Save version' }).click();
  await page.waitForSelector('.sx-version:has-text("Before the big change")', { timeout: 8000 });
  await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 200, y: 200, w: 200, h: 200 }]);
  h.assert.equal((await h.doc(page)).layers.length, 3, 'changed after the snapshot');
  await page.locator('.sx-version', { hasText: 'Before the big change' }).click();
  await page.waitForSelector('#sx-bar [data-cmd=versionRestore]', { timeout: 8000 });
  h.assert.equal((await h.doc(page)).layers.length, 2, 'preview shows the old version');
  await page.click('#sx-bar [data-cmd=versionRestore]');
  await page.waitForTimeout(800);
  const now = await h.doc(page);
  h.assert(h.sameDoc(v1, now), 'restored document equals the version');
};
cases['version preview Cancel returns to the current design untouched'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  await h.openPanel(page, 'history');
  await page.getByRole('button', { name: 'Save version' }).click();
  await page.waitForSelector('.sx-version', { timeout: 8000 });
  await h.addLayers(page, [{ type: 'shape', shape: 'ellipse', x: 200, y: 200, w: 200, h: 200 }]);
  const cur = await h.doc(page);
  await page.locator('.sx-version').first().click();
  await page.waitForSelector('#sx-bar [data-cmd=versionCancel]', { timeout: 8000 });
  await page.click('#sx-bar [data-cmd=versionCancel]');
  await page.waitForTimeout(500);
  h.assert(h.sameDoc(cur, await h.doc(page)), 'cancel keeps the current document');
};
cases['delete a design from Your designs removes it from the list'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  await h.savedProjects(page);
  await h.openPanel(page, 'projects');
  await page.click('.sx-proj-more');
  await page.locator('#sx-pop button', { hasText: 'Delete' }).click();
  const confirm = page.locator('#sx-modal button', { hasText: /Delete/ });
  await confirm.first().waitFor({ state: 'visible', timeout: 5000 }).then(() => confirm.first().click(), () => {});
  /* The old waitForFunction here never waited (it does not await a Promise), so the check raced the delete. */
  await h.waitForAsync(page, () => window.LE.project.list().then((l) => l.length === 0), null, 8000);
  h.assert.equal((await page.evaluate(() => window.LE.project.list())).length, 0, 'gone from the ledger');
};
cases['a late autosave of a deleted design does not bring it back'] = async ({ browser, base, h }) => {
  const page = await projectPage(browser, base, h);
  await h.savedProjects(page);
  const n = await page.evaluate(async () => {
    const P = window.LE.project, p = window.LEStudio.S.project;
    const late = P.save(JSON.parse(JSON.stringify(p)));   /* an autosave already in flight */
    await P.remove(p.id);
    await late;
    await P.save(JSON.parse(JSON.stringify(p)));          /* a debounced one firing after the delete */
    await P.snapshot(p.id, '');
    return { list: (await P.list()).length, versions: (await P.versions(p.id)).length };
  });
  h.assert.equal(n.list, 0, 'gone from the ledger');
  h.assert.equal(n.versions, 0, 'no versions written for it');
};
cases['import of a corrupt .leproject shows a message and does not crash the studio'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=import]')]);
  await fc.setFiles({ name: 'broken.leproject', mimeType: 'application/zip', buffer: Buffer.from('this is not a zip file at all') });
  await page.waitForTimeout(1200);
  h.assert(await page.evaluate(() => !!window.LEStudio.scene), 'studio still alive');
  const t = await page.textContent('#sx-toast');
  h.assert(t && t.trim().length > 0, 'a message is shown: ' + t);
  h.assert(!(await page.evaluate(() => window.LEStudio.S.project)), 'no half-open project');
};

/* large photos */
cases['a large (4000x3000) photo opens, keeps its shape and exports as a valid PNG'] = async ({ browser, base, h }) => {
  const file = await h.makeJpeg(browser, base, 4000, 3000);
  const page = await h.openPhotoDesign(browser, base, 'desktop', file);
  const d = await h.doc(page);
  h.assert(d.width >= 1000 && d.width / d.height > 1.3 && d.width / d.height < 1.36, 'page keeps the 4:3 shape: ' + d.width + 'x' + d.height);
  const r = await download(page, h, 'PNG', '1');
  const i = h.imageInfo(r.buf);
  h.assert(i.type === 'png' && i.w === d.width && i.h === d.height, 'export matches the page ' + JSON.stringify(i));
  h.assert.noErrors(page);
};
cases['a 4000x3000 photo exported at 1x keeps its original pixel size (QA-015)'] = async ({ browser, base, h }) => {
  const file = await h.makeJpeg(browser, base, 4000, 3000);
  const page = await h.openPhotoDesign(browser, base, 'desktop', file);
  const r = await download(page, h, 'PNG', '1');
  const i = h.imageInfo(r.buf);
  h.assert(i.w >= 4000 && i.h >= 3000, 'exported ' + i.w + 'x' + i.h + ' from a 4000x3000 original');
};

cases['a hidden part (redact): no PDF or SVG holds the words or the photo under the cover, and the panel says so'] = async ({ browser, base, h }) => {
  const page = await exportPage(browser, base, h);
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, sc = c.scene, d = c.doc();
    sc.add({ type: 'text', id: 'open', text: 'HELLO THERE', font: 'Inter', size: 60, x: 20, y: 20, w: 600, h: 80 });
    sc.add({ type: 'text', id: 'secret', text: 'PIN 4711', font: 'Inter', size: 60, x: 20, y: 200, w: 600, h: 80 });
    await window.LE.modules.need('exportmore');
    if (!window.LE.pdf) await window.LE.lazy('/assets/js/le-pdf.js');
    await window.LE.pdf.ready();
    const X = window.LEStudioExportMore, out = {};
    const words = async (blob) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      const pdf = await window.pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise, tc = await (await pdf.getPage(1)).getTextContent();
      return tc.items.map((i) => i.str).join('');
    };
    const all = async () => ({
      print: await words((await X.make(c, { format: 'pdf', scale: 1 }, { pdfMode: 'print' }, 'a'))[0].blob),
      small: await words((await X.make(c, { format: 'pdf', scale: 1 }, { pdfMode: 'small' }, 'a'))[0].blob),
      svg: await (await X.make(c, { format: 'svg', scale: 1 }, {}, 'a'))[0].blob.text()
    });
    const before = await all();
    sc.add({ type: 'shape', id: 'cover', shape: 'rect', x: 0, y: 180, w: Math.min(d.width, 700), h: 130, redact: { mode: 'solid', amount: 0, color: '#17131F' } });
    const after = await all(), seen = (v) => /4711/.test(v);
    sc.update('cover', { visible: false });
    const plan = await X.describe(c, c.doc(), { target: 'pdf', scale: 1, quality: 0.9 });
    sc.update('cover', { visible: true });
    return { before: [before.print, before.small, before.svg].map(seen), after: [after.print, after.small, after.svg].map(seen), pics: (after.svg.match(/<image /g) || []).length, texts: /<text/.test(after.svg), offCover: plan.ops.some((o) => o.kind === 'text') };
  });
  h.assert.equal(JSON.stringify(r.before), '[true,true,true]', 'without a cover the words are in the file');
  h.assert.equal(JSON.stringify(r.after), '[false,false,false]', 'with a cover they are not');
  h.assert(r.pics === 1 && !r.texts, 'one picture, the covered photo is not a second one: ' + JSON.stringify(r));
  h.assert(r.offCover, 'a cover that is switched off leaves the text as text');
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.locator('#sx-panel-body').getByRole('button', { name: /^PDF/ }).first().click();
  const print = page.locator('#sx-panel-body').getByRole('button', { name: 'Print quality', exact: true });
  if (!(await print.isVisible())) await page.locator('#sx-panel-body .sx-fold-head, #sx-panel-body summary, #sx-panel-body button').filter({ hasText: /^More options/ }).first().click();
  await print.click();
  await page.waitForFunction(() => (document.querySelector('#sx-panel-body').textContent.match(/Nothing under the cover is in the file/g) || []).length === 2, null, { timeout: 5000 });   /* the PDF and the SVG line */
  h.assert(!/Text stays text|text stay vectors/.test(await page.textContent('#sx-panel-body')), 'nothing promises text you can select');
  await page.waitForTimeout(600);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  h.assert.noErrors(page);
};

cases['the Download panel comes in parts: every option is built at once, Download first, and a press right away works'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.newDesign(browser, base, vp, 'Instagram post');
    await h.need(page, ['export']);
    const r = await page.evaluate(async () => {
      const c = LEStudio, B = () => document.querySelector('#sx-panel-body'), out = {};
      c.S.exportOpts.format = 'png';
      let got = 0; const dl = c.download; c.download = () => { got++; };
      const ex = c.exportImage; c.exportImage = function (o) { got++; return Promise.resolve(null); };
      c.openPanel('export', { tab: 'image' });
      out.first = B().querySelectorAll('.sxe-next').length; out.text0 = B().textContent;
      B().querySelector('.sxe-actions [data-act="download"], .sxe-actions [data-act="share"]');
      B().querySelector('.sxe-actions [data-act="download"]').click();
      out.pressed = got;
      const t = performance.now();
      while (B().querySelector('.sxe-next, .sxe-fill') && performance.now() - t < 5000) await new Promise((q) => requestAnimationFrame(q));
      out.left = B().querySelectorAll('.sxe-next, .sxe-fill').length; out.kids = [...B().children].filter((k) => getComputedStyle(k).display === 'none' && !k.matches('.sxe-next')).length;
      const bar = B().querySelector('.sxe-actions').getBoundingClientRect(); out.bar = bar.height > 40 && bar.bottom <= innerHeight + 1;
      c.renderPanel(true); out.again = B().querySelectorAll('.sxe-next').length;   /* a choice made in the panel: drawn whole */
      c.exportImage = ex; c.download = dl;
      return out;
    });
    h.assert(r.first > 3, 'the first frame is small ' + JSON.stringify(r.first));
    h.assert(/File type/.test(r.text0) && /More ways to save/.test(r.text0), 'everything is built at once');
    h.assert.equal(r.pressed, 1, 'Download works in the same moment');
    h.assert(r.left === 0 && r.again === 0, 'nothing stays hidden ' + JSON.stringify(r));
    h.assert(r.bar || vp === 'phone', 'the bar is in view');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a sharp PDF of many pages shows its page and Cancel in the bar with Download; Cancel saves nothing'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.need(page, ['export', 'exportmore', 'pdfmake']);
  await page.evaluate(() => {
    const c = LEStudio, d = c.doc(), p = c.S.project;
    d.layers.push({ id: 'w', type: 'text', text: 'Page', font: 'Inter', size: 90, x: 60, y: 200, w: 900, h: 120, color: '#111111' }); c.replaceDoc(d, true); c.syncProject();
    for (let i = 0; i < 5; i++) p.pages.push(Object.assign(JSON.parse(JSON.stringify(c.doc())), { id: 'pg' + i }));
    c.S.exportOpts.format = 'pdf'; c.S.exportOpts.pages = 'all';
    c.lsSet('le-studio-export-more', { pdfMode: 'print' }); c.S._xo = null;
    window.__got = []; c.download = (b, n) => __got.push(n);
    window.__seen = []; const M = LE.modules;
    const hide = c.hiddenRender; c.hiddenRender = function () { const a = arguments; return new Promise((q) => setTimeout(q, 40)).then(() => hide.apply(c, a)); };
    new MutationObserver(() => { const n = document.querySelector('.sxe-actions > .sxe-progress'); if (n) { const r = n.getBoundingClientRect(), t = n.querySelector('span').textContent; if (r.bottom <= innerHeight && r.height > 30 && __seen.indexOf(t) < 0) __seen.push(t); if (window.__stopAt && t === window.__stopAt) { window.__stopAt = ''; n.querySelector('button').click(); } } }).observe(document.body, { childList: true, subtree: true, characterData: true });
    c.openPanel('export', { tab: 'image' });
    window.__stopAt = 'Page 3 of 6';
  });
  await page.click('.sxe-actions [data-act="download"]');
  await page.waitForFunction(() => /Cancelled/.test(document.querySelector('.sx-toast').textContent) && !document.querySelector('.sxe-progress') && !document.querySelector('.sxe-actions [data-act="download"]').disabled);
  await page.waitForTimeout(500);
  h.assert.equal(await page.evaluate(() => __got.length), 0, 'nothing was saved');
  await page.evaluate(() => { __seen.length = 0; });
  await page.click('.sxe-actions [data-act="download"]');
  await page.waitForFunction(() => __got.length === 1);
  const seen = await page.evaluate(() => __seen);
  h.assert(seen.indexOf('Page 1 of 6') >= 0 && seen.indexOf('Page 6 of 6') >= 0, 'the pages are counted, in view: ' + seen.join());
  h.assert.noErrors(page);
};

module.exports = cases;
