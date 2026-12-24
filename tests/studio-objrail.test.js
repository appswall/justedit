'use strict';
/* The phone's object toolbar (le-studio-objrail.js): a labelled bar while something is selected (a row across the top of the
   canvas when the phone is upright, a column on the left edge when it is on its side),
   with Delete, Duplicate, Effects, Opacity, Forward, Back, Lock and Layers, and the layered Effects list (select, hide and
   show, remove, reorder Expert effects). 390x844 and 360x740 with touch, landscape, dark; desktop never shows it. */
const cases = {};

/* A text layer with three effects (a bend, an outline and a shadow) over a real photo, selected by a tap on the canvas. */
async function setup(h, browser, base, vp, opts) {
  const page = await h.studioWithSample(browser, base, vp, opts);
  await page.evaluate(() => { const S = window.LEStudio; S.scene.remove(S.scene.layers().map((l) => l.id)); });
  await h.addPhoto(page, h.PHOTO(0));
  const id = await page.evaluate(() => {
    const S = window.LEStudio, d = S.scene.toJSON(), W = d.width, H = d.height;
    const img = S.scene.layers().find((l) => l.type === 'image');
    S.scene.update(img.id, { x: 0, y: 0, w: W, h: H });
    const t = S.scene.add({ type: 'text', text: 'OPEN TODAY', size: W * 0.1, w: W * 0.8, h: W * 0.15, x: W * 0.1, y: H * 0.35, align: 'center', color: '#FFD84D', weight: 900,
      shadow: { color: 'rgba(0,0,0,.5)', blur: 16, x: 4, y: 6 }, stroke: { width: 6, color: '#C2185B' }, tfx: { warp: { kind: 'arch', amount: 0.35 } } });
    S.scene.select([]);
    return t;
  });
  await page.waitForTimeout(300);
  return { page, id };
}
async function tapLayer(page, id) {
  const r = await page.evaluate((i) => { const b = window.LEStudio.scene.screenRect(i); return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }; }, id);
  await page.touchscreen.tap(r.x, r.y);
  await page.waitForSelector('#sx-objrail:not([hidden]) .sx-orail-b', { timeout: 15000 });
  await page.waitForTimeout(400);
}
const L = (page, id) => page.evaluate((i) => window.LEStudio.scene.toJSON().layers.find((l) => l.id === i) || null, id);
const railBtn = (page, cmd) => page.locator('#sx-objrail [data-cmd="' + cmd + '"]');
async function openEffects(page) {
  await railBtn(page, 'objFx').click();
  await page.waitForSelector('.sx-pop-ofx .sx-ofx', { timeout: 5000 });
}

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';

  cases[tag + ' object toolbar: shows on a selection as a row under the header, every button labelled and a real target, above the page, gone when nothing is selected'] = async ({ browser, base, h }) => {
    const { page, id } = await setup(h, browser, base, vp);
    h.assert(await page.locator('#sx-objrail').isHidden(), 'hidden before anything is selected');
    await tapLayer(page, id);
    const info = await page.evaluate(() => {
      const rail = document.getElementById('sx-objrail'), stage = document.getElementById('sx-stage');
      const rr = rail.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const btns = [...rail.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(); return { cmd: b.dataset.cmd || b.dataset.orail, label: (b.querySelector('span') || {}).textContent || '', w: r.width, h: r.height, full: b.querySelector('span').scrollWidth <= b.querySelector('span').clientWidth + 1 }; });
      return { btns, rr: { l: rr.left, r: rr.right, t: rr.top, b: rr.bottom }, sr: { l: sr.left, t: sr.top, b: sr.bottom }, fitLeft: window.LEStudio.S.fitLeft, fitTop: window.LEStudio.S.fitTop, top: rail.classList.contains('is-top'), orient: rail.getAttribute('aria-orientation') };
    });
    const cmds = info.btns.map((b) => b.cmd);
    ['del', 'dup', 'objFx', 'opacity', 'order:forward', 'order:backward', 'lock', 'layers', 'fold'].forEach((c) => h.assert(cmds.includes(c), 'has ' + c + ': ' + cmds));
    h.assert.equal(cmds[0], 'del', 'Delete is first');
    h.assert(info.btns.every((b) => b.label.trim().length > 1), 'every button has a visible label');
    h.assert(info.btns.every((b) => b.full), 'no label is cut short: ' + JSON.stringify(info.btns.filter((b) => !b.full).map((b) => b.label)));
    h.assert(info.btns.every((b) => b.w >= 44 && b.h >= 40), 'touch targets: ' + JSON.stringify(info.btns.filter((b) => b.w < 44 || b.h < 40)));
    h.assert(info.rr.l >= info.sr.l + 4 && info.rr.t >= info.sr.t && info.rr.b <= info.sr.b + 1, 'inside the canvas area: ' + JSON.stringify(info));
    h.assert(info.top && info.orient === 'horizontal', 'upright: a row across the top: ' + JSON.stringify(info));
    h.assert(info.rr.t - info.sr.t <= 16, 'the row sits just under the header: ' + JSON.stringify(info.rr));
    h.assert(info.fitTop >= info.rr.b - info.sr.t && !info.fitLeft, 'the page fits below the row, full width: ' + info.fitTop + ' / ' + info.fitLeft);
    /* the page itself starts below the row and keeps the width of the screen (minus the usual edge) */
    const pg = await page.evaluate(() => { const S = window.LEStudio; const r = S.scene.screenRect(S.scene.layers().find((l) => l.type === 'image').id); return { t: r.top, l: r.left, w: r.width }; });
    h.assert(pg.t >= info.rr.b, 'the page is not under the row: page ' + pg.t + ' row ' + info.rr.b);
    h.assert(pg.l <= 30, 'the page is not pushed sideways: ' + JSON.stringify(pg));
    /* more buttons than fit: the row swipes sideways (never the page) and every one can be reached */
    const reach = await page.locator('#sx-objrail').evaluate((r) => { r.scrollLeft = r.scrollWidth; const last = r.querySelector('[data-orail="fold"]').getBoundingClientRect(), rb = r.getBoundingClientRect(); return { ok: last.right <= rb.right + 1 && last.left >= rb.left - 1, more: r.classList.contains('is-more-up') }; });
    h.assert(reach.ok, 'the last button scrolls into view: ' + JSON.stringify(reach));
    await page.locator('#sx-objrail').evaluate((r) => { r.scrollLeft = 0; });
    /* arrow keys move across the row */
    await page.locator('#sx-objrail [data-cmd="del"]').focus();
    await page.keyboard.press('ArrowRight');
    h.assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-cmd')), 'dup', 'ArrowRight moves to the next button');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    const ink = await h.inkContrast(page, '#sx-objrail [data-cmd="dup"], #sx-objrail [data-cmd="del"]');
    h.assert(ink.length === 2 && ink.every((x) => x.ratio >= 4.5), 'label contrast in light: ' + JSON.stringify(ink));
    /* upright with a tall sheet (More): the column steps aside, and comes back when the sheet closes */
    await h.openPanel(page, 'more');
    await page.waitForFunction(() => document.getElementById('sx-objrail').hidden, null, { timeout: 5000 });
    h.assert(await page.evaluate(() => !window.LEStudio.S.fitLeft && !window.LEStudio.S.fitTop), 'no inset while the sheet is up');
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForFunction(() => !document.getElementById('sx-objrail').hidden, null, { timeout: 5000 });
    /* tap empty canvas: nothing selected, the column goes and the page gets its room back */
    await page.evaluate(() => window.LEStudio.scene.select([]));
    await page.waitForTimeout(300);
    h.assert(await page.locator('#sx-objrail').isHidden(), 'hidden when nothing is selected');
    h.assert(await page.evaluate(() => !window.LEStudio.S.fitLeft && !window.LEStudio.S.fitTop), 'inset released');
    h.assert.noErrors(page);
  };

  cases[tag + ' object toolbar: Delete, Duplicate, Forward, Back, Lock, Opacity and Layers run the studio commands (one undo each)'] = async ({ browser, base, h }) => {
    const { page, id } = await setup(h, browser, base, vp);
    await tapLayer(page, id);
    const ids = async () => (await h.doc(page)).layers.map((l) => l.id);
    await railBtn(page, 'dup').click();
    await page.waitForTimeout(250);
    let now = await ids();
    h.assert.equal(now.length, 3, 'duplicated');
    const copy = (await h.selection(page))[0];
    h.assert(copy && copy !== id, 'the copy is selected');
    await railBtn(page, 'order:backward').click();
    await page.waitForTimeout(200);
    now = await ids();
    h.assert(now.indexOf(copy) < now.indexOf(id), 'sent back below the original: ' + now);
    await railBtn(page, 'order:forward').click();
    await page.waitForTimeout(200);
    now = await ids();
    h.assert(now.indexOf(copy) > now.indexOf(id), 'brought forward again: ' + now);
    await railBtn(page, 'lock').click();
    await page.waitForTimeout(250);
    h.assert((await L(page, copy)).locked === true, 'locked');
    h.assert(await railBtn(page, 'del').isDisabled(), 'Delete waits for Unlock on a locked item');
    h.assert.equal(await railBtn(page, 'unlock').getAttribute('aria-pressed'), 'true', 'Unlock shows pressed');
    await railBtn(page, 'unlock').click();
    await page.waitForTimeout(250);
    h.assert((await L(page, copy)).locked === false, 'unlocked');
    await railBtn(page, 'del').click();
    await page.waitForTimeout(250);
    h.assert.equal((await ids()).length, 2, 'deleted with one tap');
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(200);
    h.assert.equal((await ids()).length, 3, 'one Undo brings it back');
    /* Opacity opens the studio's Transparency control as a sheet; Layers opens the layers list */
    await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
    await page.waitForTimeout(250);
    await railBtn(page, 'opacity').click();
    await page.waitForSelector('#sx-pop:not([hidden]) input[type=range]', { timeout: 5000 });
    h.assert(await page.locator('#sx-pop').evaluate((p) => p.classList.contains('is-sheet') && /Transparency/.test(p.textContent)), 'Transparency sheet');
    await page.evaluate(() => window.LEStudio.closePop());
    await page.waitForTimeout(200);
    await railBtn(page, 'layers').click();
    await page.waitForFunction(() => window.LEStudio.S.panel === 'layers', null, { timeout: 15000 });
    h.assert.noErrors(page);
  };

  cases[tag + ' Effects list: each effect is a row, front first; hide and show keep the value; remove is one undo; Edit opens its section'] = async ({ browser, base, h }) => {
    const { page, id } = await setup(h, browser, base, vp);
    await tapLayer(page, id);
    h.assert.equal(await railBtn(page, 'objFx').locator('.sx-orail-n').textContent(), '3', 'the badge counts the effects that are on');
    await openEffects(page);
    const names = await page.locator('.sx-ofx-row strong').allTextContents();
    h.assert.equal(JSON.stringify(names), JSON.stringify(['Bend', 'Outline', 'Shadow']), 'rows, front first');
    h.assert(await h.noOverflow(page), 'the sheet fits');
    /* every row action is a labelled target that fits on the row */
    const acts = await page.evaluate(() => [...document.querySelectorAll('.sx-ofx-act, .sx-ofx-main')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.textContent.trim(), w: r.width, h: r.height, r: r.right }; }));
    const vw = await page.evaluate(() => innerWidth);
    h.assert(acts.every((a) => a.t && a.h >= 44 && a.r <= vw), 'row actions: ' + JSON.stringify(acts.filter((a) => !a.t || a.h < 44 || a.r > vw)));
    const before = await L(page, id);
    /* hide the outline: off the drawing, kept in fxHidden, the row stays with Show */
    await page.locator('.sx-ofx-row', { hasText: 'Outline' }).locator('[data-ofx="toggle"]').click();
    await page.waitForTimeout(250);
    let l = await L(page, id);
    h.assert(!l.stroke, 'outline no longer drawn');
    h.assert.equal(JSON.stringify(l.fxHidden.stroke), JSON.stringify(before.stroke), 'its value is kept');
    h.assert(await page.locator('.sx-ofx-row.is-off', { hasText: 'Outline' }).count() === 1, 'row shows as hidden');
    h.assert(/Outline hidden/.test(await page.locator('.sx-ofx-status').textContent()), 'says what happened, in place');
    h.assert.equal(await railBtn(page, 'objFx').locator('.sx-orail-n').textContent(), '2', 'badge follows');
    await page.locator('.sx-ofx-row', { hasText: 'Outline' }).locator('[data-ofx="toggle"]').click();
    await page.waitForTimeout(250);
    l = await L(page, id);
    h.assert.equal(JSON.stringify(l.stroke), JSON.stringify(before.stroke), 'Show puts it back exactly');
    h.assert(!l.fxHidden, 'nothing left in the stash');
    /* hide a poster type look (part of tfx) and show it */
    await page.locator('.sx-ofx-row', { hasText: 'Bend' }).locator('[data-ofx="toggle"]').click();
    await page.waitForTimeout(250);
    l = await L(page, id);
    h.assert(!l.tfx && l.fxHidden.tfx.warp.kind === 'arch', 'bend hidden and kept: ' + JSON.stringify(l.tfx) + ' ' + JSON.stringify(l.fxHidden));
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(300);
    l = await L(page, id);
    h.assert(l.tfx && l.tfx.warp && !l.fxHidden, 'one Undo undoes the hide: ' + JSON.stringify(l.fxHidden));
    h.assert(await page.locator('.sx-ofx-row.is-off').count() === 0, 'the open list follows undo');
    /* remove the shadow */
    await page.locator('.sx-ofx-row', { hasText: 'Shadow' }).locator('[data-ofx="remove"]').click();
    await page.waitForTimeout(250);
    l = await L(page, id);
    h.assert(!l.shadow, 'shadow removed');
    h.assert.equal(await page.locator('.sx-ofx-row').count(), 2, 'two rows left');
    await page.evaluate(() => window.LEStudio.scene.undo());
    await page.waitForTimeout(250);
    h.assert((await L(page, id)).shadow, 'one Undo brings the shadow back');
    /* tap a row: the Effects panel opens on that effect's section */
    await page.locator('.sx-ofx-row', { hasText: 'Outline' }).locator('[data-ofx="edit"]').click();
    await page.waitForFunction(() => window.LEStudio.S.panel === 'effects', null, { timeout: 15000 });
    h.assert(await page.locator('#sx-pop').isHidden(), 'the list closes');
    await page.waitForSelector('#sx-panel-body [data-le-help="effects.outline"]', { timeout: 5000 });
    h.assert.noErrors(page);
  };
});

cases['390x844 Effects list: Expert effects can be reordered, hidden (on: false) and removed; a photo lists its filter and border'] = async ({ browser, base, h }) => {
  const { page, id } = await setup(h, browser, base, 'phone');
  await page.evaluate((i) => window.LEStudio.scene.update(i, { fx: [{ id: 'a1', type: 'glow', p: {} }, { id: 'b2', type: 'noise', p: {} }] }), id);
  await tapLayer(page, id);
  await openEffects(page);
  let rows = await page.locator('.sx-ofx-row strong').allTextContents();
  h.assert.equal(rows.length, 5, 'two Expert effects and three others: ' + rows);
  /* the last fx entry is drawn last, so it is first in the list */
  const order = async () => (await L(page, id)).fx.map((e) => e.id);
  h.assert.equal(JSON.stringify(await order()), '["a1","b2"]', 'stack as stored');
  h.assert(await page.locator('.sx-ofx-row').nth(0).locator('[data-ofx="up"]').isDisabled(), 'the front one cannot go up');
  await page.locator('.sx-ofx-row').nth(0).locator('[data-ofx="down"]').click();
  await page.waitForTimeout(250);
  h.assert.equal(JSON.stringify(await order()), '["b2","a1"]', 'moved down the list = earlier in the stack');
  await page.locator('.sx-ofx-row').nth(0).locator('[data-ofx="toggle"]').click();
  await page.waitForTimeout(250);
  h.assert.equal((await L(page, id)).fx.find((e) => e.id === 'a1').on, false, 'hidden with the format\'s own switch');
  await page.locator('.sx-ofx-row').nth(0).locator('[data-ofx="remove"]').click();
  await page.waitForTimeout(250);
  h.assert.equal(JSON.stringify(await order()), '["b2"]', 'removed');
  h.assert(await page.locator('.sx-ofx-row [data-ofx="up"]').count() === 0, 'no reorder buttons for a single Expert effect');
  /* a photo: filter and border rows; hide keeps them */
  await page.locator('#sx-pop .sx-pop-x').click();
  const img = await page.evaluate(() => { const S = window.LEStudio, im = S.scene.layers().find((l) => l.type === 'image'); S.scene.update(im.id, { filter: { name: 'vintage', intensity: 80 }, border: { width: 12, color: '#FFFFFF' } }); S.scene.select([im.id]); return im.id; });
  await page.waitForTimeout(400);
  await openEffects(page);
  rows = await page.locator('.sx-ofx-row strong').allTextContents();
  h.assert(rows.includes('Filter') && rows.includes('Border'), 'photo rows: ' + rows);
  await page.locator('.sx-ofx-row', { hasText: 'Filter' }).locator('[data-ofx="toggle"]').click();
  await page.waitForTimeout(250);
  const p = await L(page, img);
  h.assert(!p.filter && p.fxHidden.filter.name === 'vintage', 'filter hidden and kept: ' + JSON.stringify(p.fxHidden));
  h.assert.noErrors(page);
};

cases['hidden effects survive the project file cleaner and the open design format, and only checked values are kept'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  const out = await page.evaluate(() => {
    const S = window.LEStudio;
    const id = S.scene.add({ type: 'text', text: 'Hi', fxHidden: { shadow: { color: '#000', blur: 9, x: 1, y: 2 }, stroke: { width: 3, color: '#123456' }, curve: 120, tfx: { warp: { kind: 'wave', amount: 0.5 } }, junk: { a: 1 }, filter: { name: 'x' } } });
    const l = S.scene.toJSON().layers.find((x) => x.id === id);
    const bad = window.LE.Scene.fxHiddenOf({ shadow: 'no', stroke: { width: 'NaN', color: '<script>' }, tfx: { warp: { kind: 'evil' } } }, 'text');
    return { l: l.fxHidden, bad, shape: window.LE.Scene.fxHiddenOf({ background: { color: '#fff' }, stroke: { width: 2, color: '#000', dash: [4, 2] } }, 'shape') };
  });
  h.assert(out.l && out.l.shadow.blur === 9 && out.l.stroke.color === '#123456' && out.l.curve === 120 && out.l.tfx.warp.kind === 'wave', 'kept: ' + JSON.stringify(out.l));
  h.assert(!('junk' in out.l) && !('filter' in out.l), 'unknown keys and other types\' keys dropped: ' + JSON.stringify(out.l));
  h.assert(out.bad && out.bad.stroke.width === 0 && out.bad.stroke.color === '#17131F' && !out.bad.tfx && !out.bad.shadow, 'bad values made safe: ' + JSON.stringify(out.bad));
  h.assert(out.shape && !out.shape.background && out.shape.stroke.dash.join() === '4,2', 'shape keeps a border, never a text highlight: ' + JSON.stringify(out.shape));
  /* the open format: read from a file and written back */
  await h.need(page, 'design');
  const rt = await page.evaluate(async () => {
    const D = window.LE.design;
    const file = JSON.stringify({ format: 'localeditor-design', version: 1, pages: [{ width: 400, height: 300, layers: [{ id: 't', type: 'text', text: 'Hi', x: 10, y: 10, w: 200, h: 40, fxHidden: { stroke: { width: 3, color: '#123456' }, junk: 1 } }] }] });
    const ok = await D.parse(file);
    const out = ok.ok ? D.stringify(ok.project).text : '';
    return { read: ok.ok ? ok.project.pages[0].layers[0].fxHidden : ok.errors, back: /"fxHidden":\{"stroke":\{"width":3,"color":"#123456"\}\}/.test(out.replace(/\s/g, '')), keys: D.layerKeys().includes('fxHidden') };
  });
  h.assert(rt.read && rt.read.stroke && rt.read.stroke.color === '#123456' && !('junk' in rt.read), 'read from a design file: ' + JSON.stringify(rt.read));
  h.assert(rt.back, 'written back to the file');
  h.assert(rt.keys, 'a known layer key');
  h.assert.noErrors(page);
};

cases['390x844 a tall story: the row would cover the page, so the page moves below it; Done gives the room back'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.evaluate(() => { const c = window.LEStudio; c.scene.resizePage(1080, 1920); c.fit(); });
  await page.waitForTimeout(300);
  const [, t] = await h.addLayers(page, [
    { type: 'shape', shape: 'rectangle', x: 0, y: 0, w: 1080, h: 1920, fill: { type: 'solid', color: '#1E6B45' } },
    { type: 'text', text: 'Story time', x: 140, y: 860, w: 800, h: 160, size: 120 }
  ]);
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.waitForTimeout(500);
  const c = await h.centerOf(page, t);
  await page.touchscreen.tap(c.x, c.y);
  await page.waitForSelector('#sx-objrail:not([hidden]) .sx-orail-b', { timeout: 15000 });
  await page.waitForTimeout(700);
  const g = await page.evaluate(() => { const S = window.LEStudio, r = document.getElementById('sx-objrail').getBoundingClientRect(), p = S.scene.pageRect(); return { railB: r.bottom, pageT: p.top, pageB: p.bottom, vh: innerHeight }; });
  h.assert(g.pageT >= g.railB, 'the page is below the row: ' + JSON.stringify(g));
  await page.locator('#sx-objrail [data-cmd="objDone"]').click();
  await page.waitForTimeout(700);
  h.assert(await page.evaluate(() => !window.LEStudio.S.fitTop && !window.LEStudio.sel().length), 'Done: nothing selected, no inset');
  h.assert.noErrors(page);
};

cases['landscape 740x360 and dark theme: the column stays on screen (short columns when the canvas is short) and reads in both themes'] = async ({ browser, base, h }) => {
  const { page, id } = await setup(h, browser, base, 'small', { viewport: { width: 740, height: 360 }, colorScheme: 'dark' });
  await page.evaluate(() => { try { localStorage.setItem('le-theme', 'dark'); } catch (e) {} document.documentElement.setAttribute('data-theme', 'dark'); });
  await tapLayer(page, id);
  /* the sheet slides up after the tap: wait until the canvas stops changing size */
  await page.waitForFunction(() => { const h = document.getElementById('sx-stage').clientHeight; const ok = window.__lastH === h; window.__lastH = h; return ok; }, null, { polling: 300, timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(200);
  const box = await page.evaluate(() => {
    const rail = document.getElementById('sx-objrail'), st = document.getElementById('sx-stage').getBoundingClientRect();
    const all = [...rail.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    const cs = getComputedStyle(rail.querySelector('[data-cmd="dup"]'));
    return { rects: all.map((r) => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]), st: [st.top, st.bottom], inside: all.every((r) => r.top >= st.top - 1 && r.bottom <= st.bottom + 1 && r.right <= innerWidth), wrap: rail.classList.contains('is-wrap'), color: cs.color, bg: getComputedStyle(rail).backgroundColor, n: all.length };
  });
  h.assert(box.inside, 'every button on screen: ' + JSON.stringify(box));
  h.assert(box.wrap, 'short columns on a short canvas');
  h.assert(await page.evaluate(() => { const r = document.getElementById('sx-objrail'); return !r.classList.contains('is-top') && r.getAttribute('aria-orientation') === 'vertical' && window.LEStudio.S.fitLeft > 0 && !window.LEStudio.S.fitTop; }), 'on its side: a column on the left, the page beside it');
  h.assert(await page.locator('#sx-objrail [data-cmd="dup"] span').evaluate((s) => s.scrollWidth <= s.clientWidth + 1), 'labels whole');
  /* the glass background is translucent: measure against the stage colour behind it */
  const c = (await h.inkContrast(page, '#sx-objrail [data-cmd="dup"], #sx-objrail [data-cmd="del"]'));
  h.assert(c.length === 2 && c.every((x) => x.ratio >= 4.5), 'label contrast in dark: ' + JSON.stringify(c));
  h.assert.noErrors(page);
};

cases['desktop: no object column (the mini bar stays), and Hide folds the phone column into a Tools tab that remembers'] = async ({ browser, base, h }) => {
  const d = await h.studioWithSample(browser, base, 'desktop');
  await d.evaluate(() => { const S = window.LEStudio; S.scene.select([S.scene.layers()[S.scene.layers().length - 1].id]); });
  await d.waitForTimeout(600);
  h.assert(await d.locator('#sx-objrail:not([hidden])').count() === 0, 'no column on desktop');
  const { page, id } = await setup(h, browser, base, 'phone');
  await tapLayer(page, id);
  /* nothing taken away: the toolbar's More still lists Delete */
  await page.locator('#sx-tool [data-cmd="more"]').click();
  await page.waitForSelector('#sx-pop [data-cmd="del"]');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.LEStudio.closePop());
  await page.locator('#sx-objrail [data-orail="fold"]').click();
  await page.waitForTimeout(250);
  h.assert(await page.locator('#sx-objrail').isHidden() && await page.locator('#sx-objrail-tab').isVisible(), 'folded to a tab');
  h.assert.equal((await page.locator('#sx-objrail-tab').textContent()).trim(), 'Tools', 'the tab is labelled');
  h.assert(await page.evaluate(() => !window.LEStudio.S.fitLeft && !window.LEStudio.S.fitTop), 'the page has its room back');
  h.assert(await page.evaluate(() => { const t = document.getElementById('sx-objrail-tab').getBoundingClientRect(), st = document.getElementById('sx-stage').getBoundingClientRect(); return t.top - st.top <= 2 && t.height >= 44 && document.getElementById('sx-objrail-tab').classList.contains('is-top'); }), 'upright: the tab hangs from the top, a real target');
  await page.evaluate(() => window.LEStudio.scene.select([]));
  await page.waitForTimeout(200);
  h.assert(await page.locator('#sx-objrail-tab').isHidden(), 'no tab without a selection');
  await page.evaluate((i) => window.LEStudio.scene.select([i]), id);
  await page.waitForTimeout(300);
  h.assert(await page.locator('#sx-objrail-tab').isVisible(), 'remembers it is folded');
  await page.locator('#sx-objrail-tab').click();
  await page.waitForTimeout(250);
  h.assert(await page.locator('#sx-objrail').isVisible(), 'unfolded');
  h.assert.noErrors(page);
};

['phone', 'small'].forEach((vp) => {
  const tag = vp === 'phone' ? '390x844' : '360x740';
  cases[tag + ' items behind: Behind steps down the stack where you tapped and back to the front; a long press lists every item there'] = async ({ browser, base, h }) => {
    const { page, id } = await setup(h, browser, base, vp);
    const photo = await page.evaluate(() => window.LEStudio.scene.layers().find((l) => l.type === 'image').id);
    await tapLayer(page, id);
    h.assert(await railBtn(page, 'objBehind').count() === 1, 'Behind shows over a stack');
    const b = await railBtn(page, 'objBehind').boundingBox();
    h.assert(b.height >= 44 && b.width >= 44, 'Behind is a real target');
    await railBtn(page, 'objBehind').click();
    await page.waitForTimeout(250);
    h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([photo]), 'the photo behind the text is selected');
    await railBtn(page, 'objBehind').click();
    await page.waitForTimeout(250);
    h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([id]), 'and back to the front');
    /* a tap where only the photo is: nothing stacked, no Behind */
    const corner = await page.evaluate((i) => { const r = window.LEStudio.scene.screenRect(i); return { x: r.left + 12, y: r.bottom - 12 }; }, photo);
    await page.touchscreen.tap(corner.x, corner.y);
    await page.waitForTimeout(400);
    h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([photo]), 'tapping the bare photo selects it');
    h.assert(await railBtn(page, 'objBehind').count() === 0, 'no Behind with nothing under it');
    /* long press on the text: "Items here" lists the text and the photo, front first, the selected one ticked */
    const p = await page.evaluate((i) => { const r = window.LEStudio.scene.screenRect(i); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }, id);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1 }] });
    await page.waitForTimeout(800);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForSelector('.sx-ctx-sheet .pk-menu-row');
    const here = await page.evaluate(() => [...document.querySelectorAll('.sx-ctx-sheet .pk-menu-row')].filter((r) => /^pickHere:/.test((r._it || {}).cmd || '')).map((r) => ({ t: r.textContent.trim(), on: r.getAttribute('aria-checked'), h: r.getBoundingClientRect().height })));
    h.assert.equal(here.length, 2, 'two items here: ' + JSON.stringify(here));
    const selNow = await h.selection(page);
    h.assert(selNow.includes(id), 'the pressed text is selected: ' + selNow);
    const selIds = await h.selection(page);
    h.assert(/OPEN TODAY/.test(here[0].t) && here[0].on === 'true' && (here[1].on === 'true') === selIds.includes(photo), 'the text first; what is selected is ticked: ' + JSON.stringify(here));
    h.assert(here.every((r) => r.h >= 44), 'rows are 44 px');
    h.assert(await page.locator('.sx-ctx-sheet .sx-ctx-h', { hasText: 'Items here' }).count() === 1, 'the list is labelled');
    await page.waitForTimeout(600);
    h.assert(await page.locator('.sx-ctx-sheet').count() === 1, 'the menu stays open after the finger lifts');
    const row2 = page.locator('.sx-ctx-sheet .pk-menu-row', { hasText: here[1].t }).first();
    await row2.click({ timeout: 5000 }).catch(async (e) => { throw new Error('row click: ' + e.message.split('\n').slice(0, 12).join(' | ')); });
    await page.waitForTimeout(300);
    h.assert.equal(JSON.stringify(await h.selection(page)), JSON.stringify([photo]), 'picked the photo from the list');
    await cdp.detach().catch(() => {});
    h.assert.noErrors(page);
  };
});

cases['the first selection: the handles are up at once, the bar was made ready before and follows a frame later, and picking reads no layout for it'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  await page.evaluate(() => { const s = window.LEStudio.scene; s.add({ type: 'shape', shape: 'rect', x: 200, y: 300, w: 500, h: 200, fill: { type: 'solid', color: '#2266aa' } }); s.select([]); });
  await page.waitForFunction(() => !!window.LE.objRail, null, { timeout: 20000 });   /* nothing was ever picked by hand: it came in idle time */
  await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => {
    const S = window.LEStudio, s = S.scene, stage = document.getElementById('sx-stage'), rail = document.getElementById('sx-objrail');
    let reads = 0;
    const ih = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    Object.defineProperty(window, 'innerHeight', { configurable: true, get() { if (/objrail/.test(new Error().stack)) reads++; return ih.get.call(window); } });
    const ch = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');
    Object.defineProperty(stage, 'clientHeight', { configurable: true, get() { if (/objrail/.test(new Error().stack)) reads++; return ch.get.call(stage); } });
    s.select([s.layers()[s.layers().length - 1].id]);
    const now = { handles: s.el.querySelector('.le-sel').classList.contains('is-on'), rail: !rail.hidden, reads };
    await new Promise((ok) => setTimeout(ok, 900));
    delete stage.clientHeight; Object.defineProperty(window, 'innerHeight', ih);
    return { now, later: !rail.hidden, words: [...rail.querySelectorAll('button')].filter((b) => getComputedStyle(b).display !== 'none').length };
  });
  h.assert.equal(JSON.stringify(r.now), JSON.stringify({ handles: true, rail: false, reads: 0 }), 'in the same moment');
  h.assert(r.later && r.words >= 10, 'then the whole bar: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

module.exports = cases;
