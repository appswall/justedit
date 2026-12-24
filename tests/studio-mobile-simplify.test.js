'use strict';
/* Mobile simplification (branch feat/mobile-simplify): on a phone, a selection shows one bottom bar (the selection
   toolbar stands in for the tab bar) and a pick on the canvas does not pop the Edit sheet up; Edit opens it on request.
   Done on the object column, or a tap on the empty canvas, brings the tabs back. Desktop is unchanged. */
const cases = {};

async function design(h, browser, base, vp) {
  const page = await h.studioWithSample(browser, base, vp);
  const id = await page.evaluate(() => {
    const S = window.LEStudio, d = S.scene.toJSON();
    const t = S.scene.add({ type: 'text', text: 'Hello there', size: d.width * 0.08, w: d.width * 0.6, h: d.width * 0.12, x: d.width * 0.2, y: d.height * 0.4 });
    S.scene.select([]);
    return t;
  });
  await page.waitForTimeout(300);
  return { page, id };
}
async function tap(page, id) {
  const r = await page.evaluate((i) => { const b = window.LEStudio.scene.screenRect(i); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; }, id);
  await page.touchscreen.tap(r.x, r.y);
  await page.waitForSelector('#sx-objrail:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(700);
}
const state = (page) => page.evaluate(() => {
  const tabs = document.getElementById('sx-tabs'), tool = document.getElementById('sx-tool').getBoundingClientRect();
  return { tabs: !!tabs.offsetParent && tabs.getBoundingClientRect().height > 0, toolBottom: Math.round(tool.bottom), vh: innerHeight, panel: window.LEStudio.S.panel, sel: window.LEStudio.sel().length };
});

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';
  cases[tag + ' a tap on the canvas: one bottom bar, no sheet; Edit opens it; Done brings the tabs back'] = async ({ browser, base, h }) => {
    const { page, id } = await design(h, browser, base, vp);
    let s = await state(page);
    h.assert(s.tabs, 'tabs before a selection');
    await tap(page, id);
    s = await state(page);
    h.assert.equal(s.sel, 1, 'selected');
    h.assert(!s.tabs, 'the tab bar steps aside for the selection toolbar');
    h.assert(s.toolBottom >= s.vh - 2, 'the selection toolbar is the bottom bar: ' + JSON.stringify(s));
    h.assert(!s.panel, 'no sheet popped up: ' + s.panel);
    /* Edit, on request */
    await page.locator('#sx-tool [data-cmd="font"], #sx-tool [data-cmd="more"]').first().waitFor();
    await page.evaluate(() => window.LEStudio.cmd('edit'));
    await page.waitForFunction(() => window.LEStudio.S.panel === 'edit', null, { timeout: 8000 });
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(300);
    /* Done: nothing selected, tabs back */
    await page.locator('#sx-objrail [data-cmd="objDone"]').click();
    await page.waitForTimeout(400);
    s = await state(page);
    h.assert(s.sel === 0 && s.tabs, 'Done clears the selection and the tabs are back: ' + JSON.stringify(s));
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  };
});

cases['phone: with something selected and a sheet up, Done in the sheet\'s title row lets go of it'] = async ({ browser, base, h }) => {
  const { page, id } = await design(h, browser, base, 'phone');
  for (const panel of ['effects', 'layers']) {
    await page.evaluate(([i, p]) => { const c = window.LEStudio; c.scene.select([i]); c.openPanel(p); c.sheet('half'); }, [id, panel]);
    await page.waitForFunction(() => { const b = document.querySelector('#sx-panel-head .sx-sheet-done'); return b && b.checkVisibility(); }, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    await page.locator('#sx-panel-head .sx-sheet-done').tap();
    await page.waitForTimeout(700);
    const s = await state(page);
    h.assert(s.sel === 0 && s.tabs && !s.panel, panel + ': nothing selected, no sheet, the tabs are back ' + JSON.stringify(s));
  }
  h.assert.noErrors(page);
};

cases['desktop: selecting still opens Edit beside the canvas, the rail and tabs are untouched'] = async ({ browser, base, h }) => {
  const { page, id } = await design(h, browser, base, 'desktop');
  const r = await page.evaluate((i) => { const b = window.LEStudio.scene.screenRect(i); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; }, id);
  await page.mouse.click(r.x, r.y);
  await page.waitForFunction(() => window.LEStudio.S.panel === 'edit', null, { timeout: 8000 });
  h.assert(!(await page.evaluate(() => document.getElementById('sx').classList.contains('is-objsel'))), 'no phone selection mode on desktop');
  h.assert.noErrors(page);
};

cases['390x844 More on a photo: a name keeps clear of its tile\'s edges ("Transparency")'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'phone');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => { const r = await fetch('/assets/photos/collage/arch-02.jpg'); await window.LEStudio.newFromPhoto(new File([await r.blob()], 'a.jpg', { type: 'image/jpeg' })); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const S = window.LEStudio; S.scene.select([S.scene.layers().find((l) => l.type === 'image').id]); });
  await page.locator('#sx-tool [data-cmd="more"]').first().tap();
  await page.waitForSelector('#sx-pop .sx-menu-phone');
  const tight = await page.evaluate(() => [...document.querySelectorAll('#sx-pop .sx-mtiles > button')].map((b) => {
    const t = [...b.childNodes].filter((n) => n.nodeType === 3 || n.tagName === 'SPAN').pop(); if (!t) return null;
    const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect(), o = b.getBoundingClientRect();
    return Math.min(r.left - o.left, o.right - r.right) < 4 ? b.textContent.trim() : null;
  }).filter(Boolean));
  h.assert.equal(tight.join(), '', 'names with no room at the sides');
  h.assert.noErrors(page);
};

cases['390x844 menus: toolbar More and the long-press sheet lead with big tiles, then labelled groups; nothing is lost'] = async ({ browser, base, h }) => {
  const { page, id } = await design(h, browser, base, 'phone');
  await tap(page, id);
  /* every command the old flat list offered is still in the menu */
  const want = await page.evaluate(() => { const out = []; window.LEStudio.actions(window.LEStudio.sel()).forEach((g) => g.items.forEach((it) => { if (it.ctx) return; (it.sub && !it.cmd ? it.sub : [it]).forEach((x) => out.push(x.cmd)); })); return out; });
  await page.locator('#sx-tool [data-cmd="more"]').first().tap();
  await page.waitForSelector('#sx-pop .sx-menu-phone');
  const m = await page.evaluate(() => {
    const p = document.getElementById('sx-pop');
    const tiles = [...p.querySelectorAll('.sx-mtiles.is-obj > button')].map((b) => b.dataset.cmd);
    const heads = [...p.querySelectorAll('.sx-mgroup-h')].map((n) => n.textContent.trim());
    const all = [...p.querySelectorAll('button[data-cmd]')].map((b) => b.dataset.cmd);
    const boxes = [...p.querySelectorAll('.sx-mtiles > button, .sx-mrows > button')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, r: r.right, txt: b.textContent.trim(), pic: !!b.querySelector('svg') }; });
    return { tiles, heads, all, boxes, vw: innerWidth, menu: p.getAttribute('role') };
  });
  h.assert.equal(JSON.stringify(m.tiles), JSON.stringify(['dup', 'lock', 'del']), 'Duplicate, Lock and Delete lead as tiles');
  h.assert(m.heads.includes('Arrange') && m.heads.some((t) => /^More for this text$/.test(t)), 'labelled groups: ' + m.heads);
  h.assert(want.every((c) => m.all.includes(c)), 'every command kept: missing ' + want.filter((c) => !m.all.includes(c)));
  h.assert(m.boxes.every((b) => b.h >= 44 && b.r <= m.vw + 1 && b.txt && b.pic), 'labelled 44 px targets with a picture, on screen: ' + JSON.stringify(m.boxes.filter((b) => b.h < 44 || b.r > m.vw + 1 || !b.txt || !b.pic)));
  h.assert.equal(m.menu, 'menu', 'still announced as a menu');
  await page.evaluate(() => window.LEStudio.closePop());
  /* long press: tiles row then labelled groups */
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.waitForTimeout(600);
  const r = await page.evaluate((i) => { const b = window.LEStudio.scene.screenRect(i); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; }, id);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 1 }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForSelector('.sx-ctx-sheet .sx-ctx-tiles .is-tile');
  const lp = await page.evaluate(() => ({ tiles: [...document.querySelectorAll('.sx-ctx-tiles .is-tile')].map((b) => b.textContent.trim()), heads: [...document.querySelectorAll('.sx-ctx-h.is-group')].map((n) => n.textContent.trim()) }));
  h.assert(['Cut', 'Copy', 'Duplicate', 'Delete'].every((t) => lp.tiles.includes(t)), 'everyday actions as tiles: ' + lp.tiles);
  h.assert(lp.heads.includes('Arrange'), 'groups named: ' + lp.heads);
  await page.waitForTimeout(450);
  const n0 = (await h.layers(page)).length;
  await page.locator('.sx-ctx-tiles .is-tile', { hasText: 'Duplicate' }).click();
  await page.waitForFunction((n) => window.LEStudio.scene.layers().length === n + 1, n0);
  await cdp.detach().catch(() => {});
  h.assert.noErrors(page);
};

module.exports = cases;
