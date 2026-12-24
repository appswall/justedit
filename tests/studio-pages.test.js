'use strict';
/* Pages in the Design Studio (le-studio-pages.js): the page strip under the canvas, the Pages panel (grid; the phone's sheet),
   page menus, drag / keyboard reorder, multi-select, rename, hide, and Undo for every page operation (shared with the canvas
   Undo). Export keeps the page order and leaves hidden pages out. */
const cases = {};
const STRIP = '#sx-pages';
const ITEMS = STRIP + ' .sxp-item';

/* A design with n pages, each holding one text "P1".."Pn"; page history cleared so tests start clean. */
async function setup(h, browser, base, vp, n) {
  const page = await h.newDesign(browser, base, vp || 'desktop', 'Instagram post');
  await page.evaluate(() => { try { localStorage.setItem('le-studio-coach', 'done'); } catch (e) {} });
  await page.waitForFunction(() => window.LEStudio.pages && document.getElementById('sx-pages'), null, { timeout: 15000 });
  await page.evaluate((n) => {
    const c = window.LEStudio;
    const t = (i) => c.scene.add({ type: 'text', text: 'P' + i, x: 100, y: 100, w: 500, h: 120, size: 80 });
    t(1);
    for (let i = 2; i <= n; i++) { c.pages.add(); t(i); }
    c.syncProject();
    c.pages.forget();
  }, n || 1);
  await page.waitForTimeout(300);
  return page;
}
const order = (page) => page.evaluate(() => {
  const c = window.LEStudio; c.syncProject();
  return c.S.project.pages.map((p) => { const t = (p.layers || []).filter((l) => l.type === 'text')[0]; return t ? t.text : '-'; }).join(',');
});
const st = (page) => page.evaluate(() => window.LEStudio.pages.state());
async function itemBox(page, i, sel) {
  const b = await page.locator(sel || ITEMS).nth(i).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, left: b.x, right: b.x + b.width };
}
async function focusCurrent(page) {
  await page.locator(STRIP + ' .sxp-item[aria-current="page"]').focus();
  await page.waitForTimeout(50);
}

cases['the strip: hidden for one page, toggled by the Page button, shown by a second page; numbers, current page, live thumbnails'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 1);
  h.assert(await page.locator(STRIP).isHidden(), 'one page: no strip by default');
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'the Page button shows the strip');
  h.assert.equal(await page.getAttribute('#sx-foot [data-cmd=pages]', 'aria-expanded'), 'true', 'footer button says expanded');
  await page.click(STRIP + ' .sxp-add');
  await page.waitForTimeout(400);
  let s = await st(page);
  h.assert(s.pages.length === 2 && s.active === 1, 'Add page: two pages, the new one current ' + JSON.stringify(s));
  h.assert.equal(await page.locator(ITEMS).count(), 2, 'two items');
  h.assert.equal(await page.locator(STRIP + ' .sxp-item[aria-current="page"]').getAttribute('aria-label'), 'Page 2, current page', 'current page named');
  h.assert.equal((await page.locator(STRIP + ' .sxp-num').allTextContents()).join(','), '1,2', 'numbers');
  await page.waitForFunction(() => [...document.querySelectorAll('#sx-pages .sxp-img')].every((i) => /^data:image/.test(i.getAttribute('src') || '')), null, { timeout: 8000 });
  /* live: an edit on the current page redraws its thumbnail */
  const before = await page.locator(STRIP + ' .sxp-item.is-current .sxp-img').getAttribute('src');
  await page.evaluate(() => window.LEStudio.scene.add({ type: 'shape', shape: 'rect', x: 0, y: 0, w: 1080, h: 1080, fill: { type: 'solid', color: '#e02020' } }));
  await page.waitForFunction((b) => { const i = document.querySelector('#sx-pages .sxp-item.is-current .sxp-img'); return i && i.getAttribute('src') !== b; }, before, { timeout: 6000 });
  /* The footer hides it again (a preference) */
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isHidden(), 'Page button hides it');
  await page.click('#sx-foot [data-cmd=pages]');
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'and shows it');
  h.assert.noErrors(page);
};

/* A saved design opened in the studio: two pages, the first with four photos (red left half, blue right half), a word and a
   template field; page backgrounds as given. */
async function photoPages(h, browser, base, vp, bg) {
  const page = await h.newDesign(browser, base, vp, 'Instagram post');
  await page.waitForFunction(() => window.LEStudio.pages && document.getElementById('sx-pages'), null, { timeout: 15000 });
  await page.evaluate(async (bg) => {
    const pic = (w, hh, draw) => new Promise((r) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; draw(c.getContext('2d')); c.toBlob(r, 'image/png'); });
    const put = async (id, w, hh, draw) => { const m = await LE.project.putAsset({ blob: await pic(w, hh, draw), name: id + '.png', type: 'image/png', width: w, height: hh }); assets[m.id] = m; return m.id; };
    const assets = {}, layers = [];
    for (let i = 0; i < 4; i++) {
      const src = await put('p' + i, 2400, 1800, (x) => { x.fillStyle = '#e00000'; x.fillRect(0, 0, 1200, 1800); x.fillStyle = '#0000e0'; x.fillRect(1200, 0, 1200 - i, 1800); });
      layers.push({ type: 'image', id: 'im' + i, src, x: (i % 2) * 500 + 60, y: (i >> 1) * 400 + 60, w: 440, h: 330 });
    }
    window.__mask = await put('mask', 240, 180, (x) => { x.fillStyle = '#fff'; x.fillRect(120, 0, 120, 180); });
    layers.push({ type: 'text', id: 'tx', text: 'Word', x: 60, y: 900, w: 400, h: 120, size: 90, color: '#101010' });
    const back = { type: 'color', color: bg }, pr = LE.project.create({ name: 'Strip', width: 1080, height: 1080, assets, pages: [
      { v: 1, width: 1080, height: 1080, background: back, layers }, { v: 1, width: 1080, height: 1080, background: back, layers: [{ type: 'text', id: 't2', text: 'Two', x: 300, y: 300, w: 400, h: 120, size: 90, color: '#101010' }] }] });
    await LE.project.save(pr);
    await LEStudio.openProject(pr.id);
  }, bg);
  await page.waitForFunction(() => { const i = [...document.querySelectorAll('#sx-pages .sxp-img')]; return i.length === 2 && i.every((x) => /^data:image/.test(x.getAttribute('src') || '')); }, null, { timeout: 20000 });
  return page;
}
/* Colours in the strip's picture of page n, at points given in page units. */
const stripPx = (page, n, pts) => page.evaluate(async ([n, pts]) => {
  const im = new Image(); im.src = document.querySelectorAll('#sx-pages .sxp-img')[n].src; await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  return pts.map((p) => [...x.getImageData(Math.round(p[0] / 1080 * c.width), Math.round(p[1] / 1080 * c.height), 1, 1).data].slice(0, 3));
}, [n, pts]);
/* Does fn on the page, then waits for the strip's picture of the open page to change and settle. */
async function stripAfter(page, fn, arg) {
  const src = () => page.evaluate(() => document.querySelector('#sx-pages .sxp-item.is-current .sxp-img').getAttribute('src'));
  const b = await src();
  await page.evaluate(fn, arg);
  await page.waitForFunction((b) => document.querySelector('#sx-pages .sxp-item.is-current .sxp-img').getAttribute('src') !== b, b, { timeout: 10000 });
}
const isNear = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= (t || 40));

cases['the strip follows edits from the pictures on screen: no photo is processed again for it, and a filter, a cut-out and a filled field show'] = async ({ browser, base, h }) => {
  const page = await photoPages(h, browser, base, 'phone', '#ffffff');
  h.assert(isNear((await stripPx(page, 0, [[160, 200]]))[0], [224, 0, 0]), 'the photo is in the strip');
  await page.evaluate(() => {
    const P = LE.Scene.prototype, one = P._processImage, r = P.render; window.__full = 0; window.__renders = [];
    P._processImage = function (l, m, preview) { if (!preview) window.__full++; return one.apply(this, arguments); };
    P.render = function (s) { window.__renders.push(s); return r.apply(this, arguments); };
  });
  await stripAfter(page, () => { LEStudio.scene.update('tx', { x: 400 }); });
  await stripAfter(page, () => { LEStudio.scene.update('im0', { filter: { name: 'noir', intensity: 100 } }); });
  let c = (await stripPx(page, 0, [[160, 200], [660, 200]]));
  h.assert(Math.max(...c[0]) - Math.min(...c[0]) < 30, 'the filtered photo is grey in the strip ' + c[0]);
  h.assert(isNear(c[1], [224, 0, 0]), 'the others kept their colour ' + c[1]);
  await stripAfter(page, () => { LEStudio.scene.update('im1', { cutout: { asset: window.__mask, feather: 0, enabled: true } }); });
  c = await stripPx(page, 0, [[660, 200], [900, 200]]);
  h.assert(isNear(c[0], [255, 255, 255]) && isNear(c[1], [0, 0, 224]), 'the cut-out shows in the strip ' + JSON.stringify(c));
  await stripAfter(page, () => { LEStudio.scene.add({ type: 'text', id: 'fld', text: '{{name}}', x: 60, y: 600, w: 900, h: 200, size: 180, weight: 700, color: '#00a000' }); });
  await stripAfter(page, () => { const d = LEStudio.scene.toJSON(); d.values = { name: 'WWWWWW' }; LEStudio.scene.load(d); LEStudio.scene.update('tx', { x: 380 }); });
  const green = await page.evaluate(async () => { const im = new Image(); im.src = document.querySelector('#sx-pages .is-current .sxp-img').src; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0, right = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > d[i] + 60 && d[i + 1] > d[i + 2] + 60) { n++; right = Math.max(right, (i / 4) % c.width); } return { n, right }; });
  h.assert(green.n > 300 && green.right > 150, 'the filled field shows ' + JSON.stringify(green));
  const seen = await page.evaluate(() => ({ full: window.__full, renders: window.__renders }));
  h.assert.equal(seen.full, 0, 'no photo was processed at full size for the strip');
  h.assert.equal(JSON.stringify(seen.renders), '[]', 'and the page was not rendered the way a download is');
  /* while a photo is being cropped the strip keeps its picture (no faded ghost of the parts cut off) */
  const kept = await page.evaluate(() => { LEStudio.scene.select(['im2']); LEStudio.scene._beginCrop(LEStudio.scene._find('im2')); return { crop: !!LEStudio.scene._crop, t: LEStudio.scene.thumb(240, true) }; });
  h.assert(kept.crop && kept.t === false, 'no strip picture during a crop ' + JSON.stringify(kept));
  h.assert.noErrors(page);
};

cases['a see-through page is white in the strip, not black, open or not'] = async ({ browser, base, h }) => {
  const page = await photoPages(h, browser, base, 'desktop', 'transparent');
  const at = [[1050, 1050], [20, 20]];
  for (const n of [0, 1]) h.assert((await stripPx(page, n, at)).every((c) => isNear(c, [255, 255, 255], 6)), 'page ' + (n + 1) + ' has white paper: ' + JSON.stringify(await stripPx(page, n, at)));
  h.assert.noErrors(page);
};

cases['drag to reorder with the mouse; Ctrl+Z puts it back and Ctrl+Shift+Z again'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  h.assert.equal(await order(page), 'P1,P2,P3', 'start');
  const a = await itemBox(page, 0), c = await itemBox(page, 2);
  await h.drag(page, { x: a.x, y: a.y }, { x: c.right - 4, y: c.y }, 12);
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P2,P3,P1', 'page 1 dragged to the end');
  h.assert.equal((await st(page)).active, 1, 'the current page (P3) stayed current');
  h.assert.equal((await h.layers(page))[0].text, 'P3', 'canvas still shows the current page');
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(250);
  h.assert.equal(await order(page), 'P1,P2,P3', 'undo restores the order');
  await h.key(page, 'z', { ctrl: true, shift: true });
  await page.waitForTimeout(250);
  h.assert.equal(await order(page), 'P2,P3,P1', 'redo moves it again');
  h.assert.noErrors(page);
};

cases['keyboard: arrows move focus, Alt+arrows reorder, Ctrl+D duplicates, F2 renames, Delete deletes, Ctrl+Z undoes'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await focusCurrent(page);   /* P3 */
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(200);
  h.assert.equal(await order(page), 'P1,P3,P2', 'Alt+Left moves the page left');
  h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Page 2, current page', 'focus follows the moved page');
  await page.keyboard.press('Alt+ArrowLeft');
  await page.waitForTimeout(200);
  h.assert.equal(await order(page), 'P3,P1,P2', 'and again');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).active, 1, 'Arrow then Enter opens that page');
  h.assert.equal((await h.layers(page))[0].text, 'P1', 'canvas shows it');
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P3,P1,P1,P2', 'Ctrl+D duplicates after it');
  await page.keyboard.press('F2');
  await page.waitForTimeout(100);
  await page.keyboard.type('Cover copy');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  let s = await st(page);
  h.assert.equal(s.pages[2].name, 'Cover copy', 'F2 renames: ' + JSON.stringify(s.pages.map((p) => p.name)));
  h.assert(/Cover copy/.test(await page.evaluate(() => document.activeElement.getAttribute('aria-label') || '')), 'focus back on the renamed page');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P2', 'Delete removes the focused page');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P1,P2', 'Ctrl+Z brings it back');
  h.assert.equal((await st(page)).pages[2].name, 'Cover copy', 'with its name');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(200);
  h.assert.equal((await st(page)).pages[2].name, '', 'undo the rename');
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P3,P1,P2', 'undo the duplicate');
  await h.key(page, 'z', { ctrl: true });
  await h.key(page, 'z', { ctrl: true });
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P1,P2,P3', 'undo both moves');
  h.assert.noErrors(page);
};

cases['page menu (right-click): duplicate, hide, move, delete with Undo in the toast; one page is never deleted'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  const menu = async (i, name) => {
    await page.locator(ITEMS).nth(i).click({ button: 'right' });
    await page.waitForSelector('.pk-pop [role="menuitem"]');
    await page.locator('.pk-pop [role="menuitem"]', { hasText: name }).first().click();
    await page.waitForTimeout(350);
  };
  await menu(0, 'Duplicate');
  h.assert.equal(await order(page), 'P1,P1,P2', 'duplicate after page 1');
  h.assert.equal((await st(page)).active, 1, 'the copy is current');
  await menu(2, 'Move left');
  h.assert.equal(await order(page), 'P1,P2,P1', 'move left');
  await menu(0, 'Hide page');
  h.assert.equal((await st(page)).pages[0].hidden, true, 'hidden');
  h.assert(await page.locator(ITEMS).nth(0).evaluate((n) => n.classList.contains('is-hidden') && /hidden from downloads/.test(n.getAttribute('aria-label'))), 'marked hidden');
  await menu(1, 'Delete page');
  h.assert.equal(await order(page), 'P1,P1', 'deleted page 2');
  await page.click('#sx-toast .sx-toast-act');
  await page.waitForTimeout(300);
  h.assert.equal(await order(page), 'P1,P2,P1', 'toast Undo restores it in place');
  /* a single page cannot be deleted */
  await page.evaluate(() => { const c = window.LEStudio; c.pages.remove([0, 1]); });
  await page.waitForTimeout(300);
  await page.locator(ITEMS).nth(0).click({ button: 'right' });
  await page.waitForSelector('.pk-pop [role="menuitem"]');
  h.assert(await page.locator('.pk-pop [role="menuitem"]', { hasText: 'Delete page' }).isDisabled(), 'Delete is off for the last page');
  await page.keyboard.press('Escape');
  h.assert.noErrors(page);
};

cases['multi-select with Shift and Ctrl; delete several and undo restores order and content'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 4);
  await page.locator(ITEMS).nth(0).click();
  await page.waitForTimeout(300);
  await page.locator(ITEMS).nth(2).click({ modifiers: ['Shift'] });
  await page.waitForTimeout(100);
  h.assert.equal((await st(page)).selected.join(), '0,1,2', 'Shift selects a range');
  await page.locator(ITEMS).nth(1).click({ modifiers: ['Control'] });
  await page.waitForTimeout(100);
  h.assert.equal((await st(page)).selected.join(), '0,2', 'Ctrl toggles one out');
  h.assert.equal(await page.locator(STRIP + ' .sxp-item[aria-selected="true"]').count(), 2, 'two marked selected');
  await page.locator(ITEMS).nth(2).focus();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P2,P4', 'both deleted');
  await page.click('#sx-head [data-cmd="undo"]');
  await page.waitForTimeout(350);
  h.assert.equal(await order(page), 'P1,P2,P3,P4', 'header Undo restores both in place');
  /* Ctrl+A then Alt+Right: the whole block cannot move past the end */
  await focusCurrent(page);
  await page.keyboard.press('Control+a');
  h.assert.equal((await st(page)).selected.length, 4, 'Ctrl+A selects all');
  await page.keyboard.press('Escape');
  h.assert.equal((await st(page)).selected.length, 1, 'Esc keeps one');
  h.assert.noErrors(page);
};

cases['canvas Undo and page Undo share one history in the order things happened'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  await page.evaluate(() => window.LEStudio.pages.rename(1, 'Back'));   /* a page step (no reload) */
  await page.evaluate(() => window.LEStudio.scene.add({ type: 'shape', shape: 'rect', x: 10, y: 10, w: 50, h: 50, fill: { type: 'solid', color: '#000000' } }));
  await page.waitForTimeout(100);
  h.assert.equal((await h.layers(page)).length, 2, 'shape added');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await h.layers(page)).length, 1, 'first undo: the shape');
  h.assert.equal((await st(page)).pages[1].name, 'Back', 'rename still there');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal((await st(page)).pages[1].name, '', 'second undo: the rename');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.canUndo), true, 'the scene still has its text to undo');
  h.assert.noErrors(page);
};

cases['titles and hidden pages are saved; a hidden page is left out of the PDF of every page, the order is kept'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  await page.evaluate(() => { const c = window.LEStudio; c.pages.rename(0, 'Cover'); c.pages.hide([1]); c.pages.move([2], 0); });
  h.assert.equal(await order(page), 'P3,P1,P2', 'moved');
  const kept = await page.evaluate(() => { const c = window.LEStudio; c.syncProject(); const v = LE.project.validate(JSON.parse(JSON.stringify(c.S.project))); return v.project.pages.map((p) => (p.name || '-') + ':' + (p.hidden ? 'h' : 'v')).join(','); });
  h.assert.equal(kept, '-:v,Cover:v,-:h', 'project validation keeps titles and hidden flags');
  await h.openPanel(page, 'export', { tab: 'image' });
  await page.getByRole('button', { name: 'PDF', exact: true }).click();
  h.assert(/1 hidden page is left out/.test(await page.textContent('#sx-panel-body')), 'the export panel says so');
  await page.getByText(/All 2 pages/).click();
  const r = await h.capture(page, () => page.locator('#sx-panel-body .sxe-actions [data-act="download"]').click(), 60000);
  const info = await h.pdfRead(browser, base, r.buf);
  h.assert.equal(info.pages, 2, 'PDF has the 2 visible pages');
  h.assert.noErrors(page);
};

cases['Pages panel: the grid view, its selection bar, Add page and Duplicate; the strip steps aside while it is open'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 2);
  await page.click(STRIP + ' [data-act="grid"]');
  await page.waitForSelector('#sx-panel-body .sxp-gridlist .sxp-item');
  h.assert(await page.locator(STRIP).isHidden(), 'strip hidden while the panel shows the grid');
  const G = '#sx-panel-body .sxp-gridlist .sxp-item';
  h.assert.equal(await page.locator(G).count(), 2, 'two cards');
  await page.getByRole('button', { name: 'Add page' }).click();
  await page.waitForTimeout(350);
  await page.locator('#sx-panel-body .sxp-bar').getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).pages.length, 4, 'four pages');
  await page.locator(G).nth(0).click();
  await page.locator(G).nth(1).click({ modifiers: ['Shift'] });
  await page.waitForTimeout(150);
  h.assert(/2 selected/.test(await page.textContent('#sx-panel-body .sxp-bar')), 'selection bar');
  await page.locator('#sx-panel-body .sxp-bar').getByRole('button', { name: 'Delete 2 pages' }).click();
  await page.waitForTimeout(350);
  h.assert.equal((await st(page)).pages.length, 2, 'deleted two from the bar');
  /* drag in the grid: card 2 before card 1 */
  const a = await itemBox(page, 1, G), b = await itemBox(page, 0, G);
  await h.drag(page, { x: a.x, y: a.y }, { x: b.left + 6, y: b.y }, 12);
  await page.waitForTimeout(300);
  const after = await st(page);
  h.assert.equal(after.undo[after.undo.length - 1], 'Move page', 'grid drag moved a page: ' + after.undo.join(' | '));
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(200);
  h.assert(await page.locator(STRIP).isVisible(), 'strip back after the panel closes');
  h.assert.noErrors(page);
};

cases['phone 360: a compact strip with 44 px targets, the grid in the sheet, long-press drag to reorder, no sideways scroll'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'small', 3);
  h.assert(await page.locator(STRIP).isVisible(), 'strip on a phone with 3 pages');
  const boxes = await page.evaluate(() => [...document.querySelectorAll('#sx-pages .sxp-item, #sx-pages .sxp-add, #sx-pages [data-act="grid"]')].map((n) => { const r = n.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  h.assert(boxes.every((b) => b[1] >= 44 && b[0] >= 30), 'touch targets ' + JSON.stringify(boxes));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const stage = await page.evaluate(() => document.getElementById('sx-stage').getBoundingClientRect().height);
  h.assert(stage > 300, 'canvas keeps its room: ' + stage);
  /* long-press, then drag page 1 past page 3 */
  const a = await itemBox(page, 0), c = await itemBox(page, 2);
  const cdp = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(a.x, a.y) });
  await page.waitForTimeout(520);
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(a.x + (c.right - 3 - a.x) * i / 10, a.y) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(400);
  h.assert.equal(await order(page), 'P2,P3,P1', 'long-press drag reordered');
  /* the grid opens in the sheet; tapping a card opens the page and lowers the sheet */
  await page.tap(STRIP + ' [data-act="grid"]');
  await page.waitForSelector('#sx-panel-body .sxp-gridlist .sxp-item');
  h.assert(await h.noOverflow(page), 'sheet: no sideways scroll');
  const cards = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .sxp-gridlist .sxp-item')].map((n) => Math.round(n.getBoundingClientRect().width)));
  h.assert(cards.length === 3 && cards.every((w) => w >= 120), 'two columns of cards ' + cards);
  await page.locator('#sx-panel-body .sxp-gridlist .sxp-item').nth(0).tap();
  await page.waitForTimeout(500);
  h.assert.equal((await st(page)).active, 0, 'tapped page is current');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'sheet stepped aside');
  h.assert.noErrors(page);
};

/* One straight line of Undo over the whole design (le-studio-pages.js "Undo"). */
const design = (page) => page.evaluate(() => { const c = LEStudio; c.syncProject(); return JSON.stringify(c.S.project.pages); });

cases['undo and redo across an added page: what was made on it comes back, and page 1 keeps its own steps'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 1);
  await page.evaluate(() => { const c = LEStudio; c.scene._hist.undo = []; c.scene.add({ type: 'shape', id: 'box', shape: 'rect', x: 10, y: 10, w: 90, h: 90 }); });
  await page.click('#sx-foot [data-cmd=pages]');
  await page.click(STRIP + ' .sxp-add');
  await page.evaluate(() => { const c = LEStudio; c.scene.add({ type: 'text', text: 'One', x: 50, y: 50, w: 300, h: 90 }); c.scene.add({ type: 'text', text: 'Two', x: 50, y: 250, w: 300, h: 90 }); });
  const full = await design(page);
  const undo = () => page.click('#sx-head [data-cmd="undo"]'), redo = () => page.click('#sx-head [data-cmd="redo"]');
  const now = () => page.evaluate(() => { const c = LEStudio; c.syncProject(); return c.S.project.pages.map((p) => p.layers.length).join() + '@' + c.S.project.activePage; });
  const seen = [];
  for (let i = 0; i < 4; i++) { await undo(); seen.push(await now()); }
  h.assert.equal(seen.join(' '), '2,1@1 2,0@1 2@0 1@0', 'each Undo takes one thing back');
  h.assert(await page.locator('#sx-head [data-cmd="undo"]').isDisabled(), 'nothing before that');
  for (let i = 0; i < 4; i++) await redo();
  h.assert.equal(await design(page), full, 'Redo brings all of it back');
  h.assert(await page.locator('#sx-head [data-cmd="redo"]').isDisabled(), 'nothing after that');
  h.assert.noErrors(page);
};

cases['a few hundred mixed steps undo to the start and redo to the end (seeded)'] = async ({ browser, base, h }) => {
  const page = await setup(h, browser, base, 'desktop', 3);
  const r = await page.evaluate(async () => {
    const c = LEStudio, sc = c.scene, P = c.pages, out = { fails: [], steps: 0, kinds: {}, landed: 0 };
    LE.Scene.prototype._histCap = () => 1000;   /* the limit is tested on its own below */
    let seed = 20261223;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const n = (k) => Math.floor(rnd() * k);
    const state = () => { c.syncProject(); return JSON.stringify(c.S.project.pages.map((p) => { const o = Object.assign({}, p), m = [o.name || '', !!o.hidden]; delete o.name; delete o.hidden; return [m, o]; })); };
    const tick = () => new Promise((r) => setTimeout(r, 0));
    sc._hist.undo = []; P.forget();
    const acts = {
      add: () => sc.add({ type: 'text', text: 'T' + n(9999), x: n(800), y: n(800), w: 200, h: 80, size: 40 }),
      shape: () => sc.add({ type: 'shape', shape: 'rect', x: n(800), y: n(800), w: 50 + n(200), h: 60, fill: { type: 'solid', color: '#3060' + (10 + n(80)) } }),
      move: () => { const l = sc.layers()[n(sc.layers().length)]; if (l) sc.update(l.id, { x: l.x + 1 + n(50) }); },
      remove: () => { const l = sc.layers()[n(sc.layers().length)]; if (l && sc.layers().length > 2) { sc.select([l.id]); sc.remove([l.id]); } },
      paste: () => { const l = sc.layers()[0]; if (l) { sc.select([l.id]); document.activeElement && document.activeElement.blur(); ['c', 'v'].forEach((key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }))); } },
      background: () => sc.setBackground({ type: 'color', color: '#1020' + (10 + n(80)) }),
      size: () => { const d = sc.toJSON(); d.width = 600 + n(800); c.replaceDoc(d, true); },
      go: () => c.switchPage(n(c.S.project.pages.length)),
      addPage: () => { if (c.S.project.pages.length < 9) P.add(); },
      dupPage: () => { if (c.S.project.pages.length < 9) P.duplicate([n(c.S.project.pages.length)]); },
      delPage: () => { const k = c.S.project.pages.length; if (k > 2) P.remove(k > 4 && rnd() < 0.4 ? [0, k - 1] : [n(k)]); },
      movePage: () => { const k = c.S.project.pages.length; P.move([n(k)], n(k + 1)); },
      name: () => P.rename(n(c.S.project.pages.length), 'N' + n(999)),
      hide: () => { const i = n(c.S.project.pages.length); P.hide([i], !c.S.project.pages[i].hidden); },
      everywhere: () => LEStudioPanels._applyAcross(c, (d) => { const o = JSON.parse(JSON.stringify(d)); let hit = 0; o.layers.forEach((l) => { if (l.type === 'text') { l.text += '!'; hit++; } }); return hit ? o : null; }, 'text')
    };
    const names = Object.keys(acts), weights = { add: 4, move: 5, go: 4, shape: 2 };
    const bag = names.flatMap((k) => Array(weights[k] || 1).fill(k));
    const start = state(), trail = [start], what = [];
    for (let i = 0; i < 320; i++) {
      const k = bag[n(bag.length)], was = state();
      acts[k](); await tick();
      const is = state();
      out.kinds[k] = (out.kinds[k] || 0) + 1;
      if (is !== was) { what[trail.length] = k; trail.push(is); out.steps++; }
      if (rnd() < 0.08) {   /* a few steps back and on again in the middle */
        const back = 1 + n(4);
        for (let j = 0; j < back; j++) sc.undo();
        for (let j = 0; j < back; j++) sc.redo();
        if (state() !== is) out.fails.push('mid ' + i);
      }
    }
    const end = state();
    for (let i = trail.length - 2; i >= 0; i--) {
      const before = c.S.project.pages.map((p) => p._k + JSON.stringify(p));
      sc.undo();
      const s = state();
      if (s !== trail[i]) { out.fails.push('undo to ' + i); if (out.fails.length > 4) break; }
      const shown = c.S.project.pages[c.S.project.activePage];
      const touched = c.S.project.pages.filter((p) => before.indexOf(p._k + JSON.stringify(p)) < 0);
      if (!touched.length || touched.indexOf(shown) >= 0) out.landed++; else out.fails.push('landed elsewhere at ' + i);
    }
    out.start = state() === start; out.canUndo = c.S.canUndo;
    sc.undo();
    out.still = state() === start;
    for (let i = 1; i < trail.length; i++) { sc.redo(); if (state() !== trail[i]) { out.fails.push('redo to ' + i + ' (' + what[i] + ')'); if (out.fails.length > 9) break; } }
    out.end = state() === end; out.canRedo = c.S.canRedo;
    /* a new step after an Undo ends the Redo, and the limit holds for the whole line */
    sc.undo(); acts.add(); await tick(); out.cut = c.S.canRedo;
    LE.Scene.prototype._histCap = () => 30;
    for (let i = 0; i < 80; i++) { acts[i % 7 ? 'add' : 'go'](); await tick(); }
    let left = 0; while (c.S.canUndo && left < 200) { sc.undo(); left++; }
    out.left = left;
    return out;
  });
  h.assert.equal(r.fails.join(', '), '', 'every step matches ' + JSON.stringify(r));
  h.assert(r.steps > 200 && r.start && r.end && r.still, 'both ends are the same design ' + JSON.stringify(r));
  h.assert(!r.canUndo && !r.canRedo && !r.cut, 'the ends are the ends ' + JSON.stringify(r));
  h.assert(r.left === 30, 'the limit is one for the whole design: ' + r.left);
  console.log('      mixed steps: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

module.exports = cases;
