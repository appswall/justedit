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

cases['desktop: selecting still opens Edit beside the canvas, the rail and tabs are untouched'] = async ({ browser, base, h }) => {
  const { page, id } = await design(h, browser, base, 'desktop');
  const r = await page.evaluate((i) => { const b = window.LEStudio.scene.screenRect(i); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; }, id);
  await page.mouse.click(r.x, r.y);
  await page.waitForFunction(() => window.LEStudio.S.panel === 'edit', null, { timeout: 8000 });
  h.assert(!(await page.evaluate(() => document.getElementById('sx').classList.contains('is-objsel'))), 'no phone selection mode on desktop');
  h.assert.noErrors(page);
};

module.exports = cases;
