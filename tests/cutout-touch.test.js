'use strict';
/* The cut-out tools by finger (le-studio-cutout-tools.js): Outline (tap points, Close, a one-finger lasso), Colour and the
   object picker (Objects: tap a found person or thing, or draw a box, then Keep or Remove) at 360 x 740 and 390 x 844,
   upright and on their side. The controls sit in a dock under the photo (nothing over it), every control is labelled and
   at least 44 px, two fingers zoom without drawing, and each Apply, Keep and Remove is one undo step.
   The object cases use the real models (the object finder and the background remover on this site). */
const cases = {};

/* A synthetic 800 x 600 photo: blue backdrop, a red block (200…600 x 150…450). */
async function studio(browser, base, h, vp, opts) {
  const page = await h.open(browser, base, '/studio/', vp || 'phone', opts);
  await h.need(page, ['cutout']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudioCutout && window.LEStudioModes);
  await page.evaluate(async () => {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600;
    const x = cv.getContext('2d');
    x.fillStyle = '#2050D0'; x.fillRect(0, 0, 800, 600);
    x.fillStyle = '#D02020'; x.fillRect(200, 150, 400, 300);
    const b = await new Promise((r) => cv.toBlob(r, 'image/png'));
    await LEStudio.newFromPhoto(new File([b], 'blocks.png', { type: 'image/png' }));
    LEStudio.scene.select([LEStudio.scene.layers().find((q) => q.type === 'image').id]);
  });
  await page.waitForTimeout(300);
  return page;
}
async function withPhoto(browser, base, h, vp, url, opts) {
  const page = await h.open(browser, base, '/studio/', vp || 'phone', opts);
  await h.need(page, ['cutout']);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudioCutout && window.LEStudioModes);
  await page.evaluate(async (u) => {
    const b = await (await fetch(u)).blob();
    await LEStudio.newFromPhoto(new File([b], 'photo.webp', { type: b.type || 'image/webp' }));
    LEStudio.scene.select([LEStudio.scene.layers().find((q) => q.type === 'image').id]);
  }, url);
  await page.waitForTimeout(300);
  return page;
}
const layer = (page) => page.evaluate(() => LEStudio.scene.layers().find((x) => x.type === 'image'));
const state = (page) => page.evaluate(() => LEStudioCutoutTools.state());
const depth = (page) => page.evaluate(() => LEStudio.scene._hist.undo.length);
async function openTools(page, tool) {
  await page.evaluate(async (tool) => {
    if (!LE.cutoutKit) await LE.lazy('/assets/js/le-cutout-kit.js');
    if (!window.LEStudioCutoutTools) await LE.lazy('/assets/js/le-studio-cutout-tools.js');
    LEStudioCutoutTools.open(LEStudio.scene.layers().find((q) => q.type === 'image').id, tool);
  }, tool);
  await page.waitForSelector('.sxk-ov');
  await page.waitForTimeout(700);   /* the sheet goes down and the photo fits the room the dock leaves */
}
/* Photo pixel (0…800, 0…600) -> screen point, through the layer box and the view as they are now. */
const at = (page, px, py) => page.evaluate(([px, py]) => {
  const l = LEStudio.scene.layers().find((x) => x.type === 'image'), v = LEStudio.scene.view(), r = document.querySelector('.sxk-ov').getBoundingClientRect();
  return { x: r.left + v.panX + (l.x + px / 800 * l.w) * v.zoom, y: r.top + v.panY + (l.y + py / 600 * l.h) * v.zoom };
}, [px, py]);
/* The stored mask's alpha (0…1) at photo-unit points (0…1), each the mean of a small patch. */
const maskAt = (page, pts) => page.evaluate((pts) => {
  const l = LEStudio.scene.layers().find((x) => x.type === 'image'), m = l.cutout && LEStudio.mem[l.cutout.asset];
  if (!m) return null;
  const cv = m.canvas, x = cv.getContext('2d', { willReadFrequently: true });
  return pts.map((p) => {
    const d = x.getImageData(Math.max(0, Math.floor(p[0] * cv.width) - 2), Math.max(0, Math.floor(p[1] * cv.height) - 2), 5, 5).data;
    let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i];
    return s / (d.length / 4) / 255;
  });
}, pts);
const px = (x, y) => [x / 800, y / 600];
async function touch(page) {
  const client = await page.context().newCDPSession(page);
  return (type, pts) => client.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: p.id == null ? i : p.id })) });
}
/* One finger along the points. */
async function stroke(tp, pts) {
  await tp('touchStart', [pts[0]]);
  for (let i = 1; i < pts.length; i++) for (let k = 1; k <= 4; k++) await tp('touchMove', [{ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k / 4, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * k / 4 }]);
  await tp('touchEnd', []);
}
/* (Chrome's touch emulation drops the click of the first tap after a scripted touch stroke: spend it where it does nothing.) */
const spend = (page) => page.tap('.sxk-help', { timeout: 3000 }).catch(() => {});
const tapCmd = async (page, cmd) => { await page.tap('#sx-tool [data-cmd="' + cmd + '"]'); await page.waitForTimeout(60); };
const applied = (page) => page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return s && !s.busy; }, null, { timeout: 60000 });
/* The dock holds the controls and nothing lies over the photo; every control is labelled and finger-sized. */
async function dockChecks(page, h, what) {
  const ui = await page.evaluate(() => {
    const t = document.getElementById('sx-tool'), ov = document.querySelector('.sxk-ov'), dock = t.querySelector('.sxk-dock');
    const or = ov.getBoundingClientRect(), dr = dock ? dock.getBoundingClientRect() : null;
    const l = LEStudio.scene.layers().find((x) => x.type === 'image'), v = LEStudio.scene.view();
    const photo = { l: or.left + v.panX + l.x * v.zoom, t: or.top + v.panY + l.y * v.zoom, r: or.left + v.panX + (l.x + l.w) * v.zoom, b: or.top + v.panY + (l.y + l.h) * v.zoom };
    const vis = dock ? [...dock.querySelectorAll('button, input')].filter((b) => b.offsetParent && !b.closest('[hidden]')) : [];
    const shown = (s) => { const n = document.querySelector(s); return !!n && getComputedStyle(n).display !== 'none' && !n.hidden && n.getBoundingClientRect().height > 0; };
    const bar = document.querySelector('.sx-modebar'), br = bar && shown('.sx-modebar') ? bar.getBoundingClientRect() : null;
    /* anything of the studio's chrome lying over the photo */
    const over = [...document.querySelectorAll('.sxk-act, .sxk-tip, .sx-orail, .sx-panel, .sx-modebar, #sx-tool, .sx-foot, .sx-head')].filter((n) => {
      const r = n.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(n).display === 'none' || getComputedStyle(n).visibility === 'hidden') return false;
      return r.left < photo.r - 1 && r.right > photo.l + 1 && r.top < photo.b - 1 && r.bottom > photo.t + 1;
    }).map((n) => n.className || n.id);
    return { dock: !!dock && dr.height > 0, photo, ov: { l: or.left, t: or.top, r: or.right, b: or.bottom }, over,
      small: vis.filter((b) => { const r = (b.closest('label') || b).getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((b) => b.getAttribute('data-cmd') || b.getAttribute('data-sxk')),
      bare: vis.filter((b) => b.tagName === 'BUTTON' ? !(b.querySelector('span') && b.querySelector('span').textContent.trim() && b.querySelector('span').offsetParent) : !(b.closest('label').querySelector('span').textContent.trim() && b.closest('label').querySelector('span').offsetParent)).map((b) => b.getAttribute('data-cmd') || b.getAttribute('data-sxk')),
      cmds: vis.map((b) => b.getAttribute('data-cmd') || b.getAttribute('data-sxk')), help: (document.querySelector('.sxk-help') || {}).textContent || '', act: shown('.sxk-act'), tip: shown('.sxk-tip'), bar: !!br,
      drawn: (function (sc) { return sc._dz == null ? null : [sc._dz - sc._zoom, sc._dpx - sc._panX, sc._dpy - sc._panY, !!sc._held]; })(LEStudio.scene),
      touchAction: getComputedStyle(ov).touchAction, toolOver: t.scrollWidth - t.clientWidth, state: LEStudioCutoutTools.state().docked };
  });
  h.assert(ui.dock && ui.state, what + ': the dock shows');
  h.assert(!ui.act && !ui.tip, what + ': no buttons or tip over the photo');
  h.assert(!ui.over.length, what + ': nothing lies over the photo: ' + ui.over.join(', '));
  h.assert(ui.photo.t >= ui.ov.t - 1 && ui.photo.b <= ui.ov.b + 1 && ui.photo.l >= ui.ov.l - 1 && ui.photo.r <= ui.ov.r + 1, what + ': the whole photo is in view: ' + JSON.stringify([ui.photo, ui.ov]));
  h.assert(ui.photo.b - ui.photo.t >= 150, what + ': the photo keeps a useful height: ' + Math.round(ui.photo.b - ui.photo.t));
  h.assert(!ui.drawn || (Math.abs(ui.drawn[0]) < 1e-4 && Math.abs(ui.drawn[1]) < 0.6 && Math.abs(ui.drawn[2]) < 0.6 && !ui.drawn[3]), what + ': the photo is drawn where the outlines and the tint are drawn: ' + JSON.stringify(ui.drawn));
  h.assert(!ui.small.length, what + ': 44 px targets: ' + ui.small.join(', '));
  h.assert(!ui.bare.length, what + ': every control has a visible label: ' + ui.bare.join(', '));
  h.assert(ui.help.length > 10 && !/—/.test(ui.help), what + ': a line of help, no em dash: ' + ui.help);
  h.assert.equal(ui.touchAction, 'none', what + ': the photo area does not scroll or zoom the page');
  h.assert(ui.toolOver <= 1, what + ': the dock does not scroll sideways: ' + ui.toolOver);
  h.assert(await h.noOverflow(page), what + ': no sideways scroll');
  return ui;
}

async function outlineCase(browser, base, h, vp) {
  const page = await studio(browser, base, h, vp);
  await openTools(page, 'outline');
  const ui = await dockChecks(page, h, 'outline');
  h.assert(['cutkMenu', 'cutk:keep', 'cutk:remove', 'cutk:shut', 'cutk:pop', 'feather', 'cutk:clear', 'cutk:view', 'cutk:undo', 'cutk:apply'].every((c) => ui.cmds.includes(c)), 'Tool, Keep, Remove, Close, Back a point, Feather, Clear, Preview, Undo, Apply: ' + ui.cmds.join(' '));
  h.assert(ui.bar, 'Done and Cancel on the mode bar when upright');
  /* tap four points round the block, take one back, put it again, Close, Apply */
  const corners = [[250, 200], [550, 200], [550, 400], [250, 400]];
  for (const c of corners) { const p = await at(page, c[0], c[1]); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(60); }
  h.assert.equal((await state(page)).points, 4);
  h.assert(/4 points/.test((await state(page)).help), 'the help counts the points: ' + (await state(page)).help);
  await tapCmd(page, 'cutk:pop');
  h.assert.equal((await state(page)).points, 3, 'Back a point');
  { const p = await at(page, 250, 400); await page.touchscreen.tap(p.x, p.y); }
  await tapCmd(page, 'cutk:shut');
  let s = await state(page);
  h.assert(s.closed && s.points === 4, 'Close closes the outline: ' + JSON.stringify(s));
  const d0 = await depth(page);
  await tapCmd(page, 'cutk:apply');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && l.cutout.asset && !LEStudioCutoutTools.state().busy; }, null, { timeout: 60000 });
  h.assert.equal(await depth(page) - d0, 1, 'Apply is one undo step');
  let m = await maskAt(page, [px(400, 300), px(100, 100), px(700, 500)]);
  h.assert(m[0] > 0.9 && m[1] < 0.1 && m[2] < 0.1, 'kept inside the tapped outline: ' + m);
  /* Remove + a one-finger lasso */
  await tapCmd(page, 'cutk:remove');
  const tp = await touch(page);
  await stroke(tp, await Promise.all([[300, 250], [400, 250], [400, 350], [300, 350], [300, 260]].map((c) => at(page, c[0], c[1]))));
  s = await state(page);
  h.assert(s.closed && s.points >= 3 && s.mode === 'remove', 'the finger lasso closed an outline: ' + JSON.stringify(s));
  await spend(page);
  await tapCmd(page, 'cutk:apply');
  await page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return !s.busy && !s.closed; }, null, { timeout: 60000 });
  await page.waitForTimeout(200);
  m = await maskAt(page, [px(350, 300), px(500, 300)]);
  h.assert(m[0] < 0.1 && m[1] > 0.9, 'the lasso removed its inside only: ' + m);
  h.assert.equal(await depth(page) - d0, 2, 'two steps');
  /* Undo in the dock takes the lasso back */
  await tapCmd(page, 'cutk:undo');
  await page.waitForTimeout(400);
  m = await maskAt(page, [px(350, 300)]);
  h.assert(m[0] > 0.9, 'Undo brought it back: ' + m);
  /* Done leaves and keeps */
  await page.tap('.sx-modebar [data-mode-act="done"]');
  await page.waitForFunction(() => !LEStudioCutoutTools.state());
  h.assert((await layer(page)).cutout, 'the cut-out stays after Done');
  h.assert(!(await page.evaluate(() => document.getElementById('sx').classList.contains('is-kdock'))), 'the dock is gone');
  h.assert.noErrors(page);
}
cases['360 x 740: outline by finger in the dock: tap points, Back a point, Close, Apply; a one-finger lasso; Undo; Done'] = ({ browser, base, h }) => outlineCase(browser, base, h, 'small');
cases['390 x 844: outline by finger in the dock'] = ({ browser, base, h }) => outlineCase(browser, base, h, 'phone');

async function colourCase(browser, base, h, vp) {
  const page = await studio(browser, base, h, vp);
  await openTools(page, 'outline');
  /* the Tool menu names every tool with one plain line */
  await page.tap('#sx-tool [data-cmd="cutkMenu"]');
  await page.waitForSelector('.sx-pop [data-cmd="cutk:color"]');
  const menu = await page.evaluate(() => [...document.querySelectorAll('.sx-pop [data-cmd^="cutk:"]')].map((b) => [b.getAttribute('data-cmd'), b.querySelector('b').textContent, b.querySelector('small').textContent, b.getBoundingClientRect().height]));
  h.assert(menu.length === 8 && menu[0][0] === 'cutk:objects' && menu.every((r) => r[1] && r[2].length > 8 && r[3] >= 44), 'the Tool menu: ' + JSON.stringify(menu));
  await page.tap('.sx-pop [data-cmd="cutk:color"]');
  h.assert.equal((await state(page)).tool, 'color');
  const ui = await dockChecks(page, h, 'colour');
  h.assert(['tolerance', 'cutk:contig', 'feather', 'cutk:apply', 'cutk:undo'].every((c) => ui.cmds.includes(c)), 'Tolerance, Joined, Feather, Undo, Apply: ' + ui.cmds.join(' '));
  const names = await page.evaluate(() => [...document.querySelectorAll('.sxk-dock .sxk-range')].map((l) => l.querySelector('span').textContent + ' ' + l.querySelector('output').textContent));
  h.assert(names[0] === 'Tolerance 12' && names[1] === 'Feather 0', 'sliders show their name and value: ' + names.join(' | '));
  /* a finger on the backdrop picks its colour; Apply removes it */
  const p = await at(page, 60, 60);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(150);
  h.assert((await state(page)).sample, 'the tap picked the colour');
  h.assert(/Colour picked/.test((await state(page)).help), 'the help says what happens next: ' + (await state(page)).help);
  const d0 = await depth(page);
  await tapCmd(page, 'cutk:apply');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && l.cutout.asset && !LEStudioCutoutTools.state().busy; }, null, { timeout: 60000 });
  const m = await maskAt(page, [px(60, 60), px(740, 560), px(400, 300)]);
  h.assert(m[0] < 0.1 && m[1] < 0.1 && m[2] > 0.9, 'the backdrop colour went, the block stayed: ' + m);
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  /* Cancel leaves; the applied step stays */
  await page.tap('.sx-modebar [data-mode-act="cancel"]');
  await page.waitForFunction(() => !LEStudioCutoutTools.state());
  h.assert((await layer(page)).cutout, 'an applied step stays after Cancel');
  h.assert.noErrors(page);
}
cases['390 x 844: the Tool menu, and Colour by finger: tap the backdrop, labelled sliders, Apply'] = ({ browser, base, h }) => colourCase(browser, base, h, 'phone');
cases['360 x 740: Colour by finger in the dock'] = ({ browser, base, h }) => colourCase(browser, base, h, 'small');

cases['two fingers zoom and move the photo and draw nothing; a second finger drops the stroke the first began'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await openTools(page, 'outline');
  const tp = await touch(page);
  const z0 = await page.evaluate(() => LEStudio.scene.view().zoom);
  const a = await at(page, 350, 300), b = await at(page, 450, 300);
  await tp('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
  await tp('touchStart', [{ x: a.x, y: a.y, id: 1 }, { x: b.x, y: b.y, id: 2 }]);
  h.assert((await state(page)).pinching, 'two fingers start a pinch');
  for (let i = 1; i <= 6; i++) await tp('touchMove', [{ x: a.x - 8 * i, y: a.y, id: 1 }, { x: b.x + 8 * i, y: b.y, id: 2 }]);
  await tp('touchEnd', []);
  const z1 = await page.evaluate(() => LEStudio.scene.view().zoom);
  let s = await state(page);
  h.assert(z1 > z0 * 1.5, 'the pinch zoomed in: ' + z0 + ' -> ' + z1);
  h.assert(s.points === 0 && !s.closed && !s.pinching, 'the pinch drew nothing: ' + JSON.stringify(s));
  /* the point between the fingers stayed under them (within a few pixels) */
  const mid = await at(page, 400, 300);
  h.assert(Math.abs(mid.x - (a.x + b.x) / 2) < 6 && Math.abs(mid.y - a.y) < 6, 'zoomed about the fingers: ' + JSON.stringify(mid));
  /* one finger draws; a second lands: the stroke is dropped and nothing closes */
  const c = await at(page, 380, 280);
  await tp('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  for (let i = 1; i <= 5; i++) await tp('touchMove', [{ x: c.x + 6 * i, y: c.y + 4 * i, id: 1 }]);
  await tp('touchStart', [{ x: c.x + 30, y: c.y + 20, id: 1 }, { x: c.x + 90, y: c.y + 60, id: 2 }]);
  await tp('touchMove', [{ x: c.x + 20, y: c.y + 20, id: 1 }, { x: c.x + 100, y: c.y + 60, id: 2 }]);
  await tp('touchEnd', []);
  s = await state(page);
  h.assert(s.points === 0 && !s.closed, 'the half-drawn lasso was dropped: ' + JSON.stringify(s));
  h.assert(!(await layer(page)).cutout, 'nothing was applied');
  /* the page itself did not zoom or scroll */
  h.assert.equal(await page.evaluate(() => Math.round((window.visualViewport ? visualViewport.scale : 1) * 100) + ':' + window.scrollX + ':' + window.scrollY), '100:0:0');
  h.assert.noErrors(page);
};

/* On its side. 740 x 360 is the phone layout; 844 x 390 is wider than the phone layout (the studio's tablet layout) but
   too short for a bar over the photo, so the dock is used there too. Done and Cancel sit in the dock. */
async function sideCase(browser, base, h, W, H) {
  const page = await studio(browser, base, h, 'small', { viewport: { width: W, height: H } });
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-precise');
  await openTools(page, 'outline');
  h.assert(!(await page.evaluate(() => LEStudio.S.panel)), 'the panel steps aside for the dock');
  const ui = await dockChecks(page, h, W + ' x ' + H);
  h.assert(!ui.bar, 'the mode bar steps aside on a short screen');
  h.assert(ui.cmds.includes('cutk:done') && ui.cmds.includes('cutk:cancel') && ui.cmds.includes('cutk:apply'), 'Done, Cancel and Apply in the dock: ' + ui.cmds.join(' '));
  /* another tool changes the dock's height: the photo fits the new room, as tightly */
  await page.evaluate(() => LEStudioCutoutTools.set({ tool: 'color' }));
  await page.waitForTimeout(500);
  const ui2 = await dockChecks(page, h, W + ' x ' + H + ' with Colour');
  const room = ui2.ov.b - ui2.ov.t, tall = ui2.photo.b - ui2.photo.t, wide = ui2.photo.r - ui2.photo.l;
  h.assert(Math.abs(tall - (room - 16)) < 2 || Math.abs(wide - (ui2.ov.r - ui2.ov.l - 16)) < 2, 'the photo fills its room but for 8 px each side: ' + JSON.stringify([room, tall, wide]));
  /* a tap on the photo is the tool's (it picks the colour); it does not open the Edit photo panel */
  { const p = await at(page, 400, 300); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(600); }
  h.assert((await state(page)).sample && !(await page.evaluate(() => LEStudio.S.panel)), 'the tap picked a colour and no panel opened');
  await page.evaluate(() => LEStudioCutoutTools.set({ tool: 'outline' }));
  await page.waitForTimeout(400);
  const tp = await touch(page);
  await stroke(tp, await Promise.all([[250, 200], [550, 200], [550, 400], [250, 400], [250, 210]].map((c) => at(page, c[0], c[1]))));
  h.assert((await state(page)).closed, 'a finger lasso on its side');
  await spend(page);
  await tapCmd(page, 'cutk:apply');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'); return l.cutout && l.cutout.asset && !LEStudioCutoutTools.state().busy; }, null, { timeout: 60000 });
  const m = await maskAt(page, [px(400, 300), px(100, 100)]);
  h.assert(m[0] > 0.9 && m[1] < 0.1, 'kept inside the lasso: ' + m);
  await dockChecks(page, h, W + ' x ' + H + ' after Apply');
  await tapCmd(page, 'cutk:done');
  await page.waitForFunction(() => !LEStudioCutoutTools.state());
  h.assert((await layer(page)).cutout, 'Done keeps the cut-out');
  /* and Cancel in the dock leaves without applying a draft */
  await openTools(page, 'outline');
  await page.evaluate(() => LEStudioCutoutTools.lasso([[10, 10], [60, 10], [60, 60]]));
  const before = (await layer(page)).cutout.asset;
  await tapCmd(page, 'cutk:cancel');
  await page.waitForFunction(() => !LEStudioCutoutTools.state());
  h.assert.equal((await layer(page)).cutout.asset, before, 'Cancel dropped the draft');
  h.assert(!(await page.evaluate(() => /is-kdock|is-kshort/.test(document.getElementById('sx').className))), 'the dock classes are gone');
  h.assert.noErrors(page);
}
cases['on its side, 740 x 360: the dock with Done and Cancel, the photo in view, a finger lasso'] = ({ browser, base, h }) => sideCase(browser, base, h, 740, 360);
cases['on its side, 844 x 390: the dock with Done and Cancel, the photo in view, a finger lasso'] = ({ browser, base, h }) => sideCase(browser, base, h, 844, 390);

cases['desktop keeps its toolbar: tools side by side with Objects first, Apply on the canvas, no dock'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop');
  await openTools(page, 'outline');
  const ui = await page.evaluate(() => {
    const t = document.getElementById('sx-tool');
    return { dock: !!t.querySelector('.sxk-dock'), docked: LEStudioCutoutTools.state().docked, order: [...t.children].map((n) => n.getAttribute('data-cmd')).filter((c) => /^cutk:(objects|outline|box|hints|color|edges|brush|crop)$/.test(c || '')),
      apply: !!document.querySelector('.sxk-act [data-k="apply"]') && getComputedStyle(document.querySelector('.sxk-act')).display !== 'none', menu: !!t.querySelector('[data-cmd="cutkMenu"]') };
  });
  h.assert(!ui.dock && !ui.docked && !ui.menu && ui.apply, 'no dock on a desktop: ' + JSON.stringify(ui));
  h.assert.equal(ui.order.join(' '), 'cutk:objects cutk:outline cutk:box cutk:hints cutk:color cutk:edges cutk:brush cutk:crop');
  /* the number keys keep their tools; 8 is Objects */
  await page.keyboard.press('4');
  h.assert.equal((await state(page)).tool, 'color');
  h.assert.noErrors(page);
};

/* ---------- the object picker (real models) ---------- */
const PEOPLE = '/assets/photos/stock/campaign-people/campaign-people-06.webp';
async function modelsHere(page) {
  return page.evaluate(async () => {
    const ok = async (u) => { try { const r = await fetch(u, { method: 'HEAD' }); return r.ok; } catch (e) { return false; } };
    return (await ok('/assets/models/pro/detect/yolos_tiny_q8.onnx')) && (await ok('/assets/models/u2netp.onnx'));
  });
}
async function objectsCase(browser, base, h, vp, opts) {
  const page = await withPhoto(browser, base, h, vp, PEOPLE, opts);
  if (!(await modelsHere(page))) { console.log('skip: the object finder or the background remover model is not on disk'); return; }
  await page.route(/huggingface\.co/, (r) => r.abort());   /* the site's own copies */
  /* from the panel: "Pick objects" */
  await page.evaluate(() => LEStudio.openPanel('cutout'));
  await page.waitForSelector('.sxc-objects');
  await page.waitForFunction(() => { const b = document.querySelector('.sxc-objects'); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.click(); return true; });
  await page.waitForFunction(() => window.LEStudioCutoutTools && LEStudioCutoutTools.state() && LEStudioCutoutTools.state().objects, null, { timeout: 90000 });
  await page.waitForTimeout(500);
  let s = await state(page);
  h.assert.equal(s.tool, 'objects');
  const people = s.objects.map((o, i) => Object.assign({ i }, o)).filter((o) => o.label === 'person').sort((a, b) => a.box.x - b.box.x);
  h.assert(people.length === 2, 'two people found and outlined: ' + JSON.stringify(s.objects));
  h.assert(/found\. Tap one, then Keep or Remove/.test(s.help), 'help after finding: ' + s.help);
  const ui = await dockChecks(page, h, 'objects');
  h.assert(ui.cmds.includes('cutk:objkeep') && ui.cmds.includes('cutk:objremove') && ui.cmds.includes('cutk:undo') && !ui.cmds.includes('cutk:apply'), 'Keep, Remove and Undo; no Apply: ' + ui.cmds.join(' '));
  h.assert(await page.evaluate(() => document.querySelector('[data-cmd="cutk:objkeep"]').disabled && document.querySelector('[data-cmd="cutk:objremove"]').disabled), 'Keep and Remove wait for a pick');
  const A = people[0], B = people[1];
  /* a point on each person that the other's box does not hold */
  const pa = [A.box.x + A.box.w * 0.3, A.box.y + A.box.h * 0.45], pb = [B.box.x + B.box.w * 0.72, B.box.y + B.box.h * 0.45];
  const tapOn = async (o, fx) => {
    const p = await page.evaluate(([b, fx]) => { const K = LE.cutoutKit, l = LEStudio.scene.layers().find((x) => x.type === 'image'), v = LEStudio.scene.view(), r = document.querySelector('.sxk-ov').getBoundingClientRect(), q = K.nToPage(K.frame(l), b.x + b.w * fx, b.y + b.h * 0.45); return { x: r.left + v.panX + q[0] * v.zoom, y: r.top + v.panY + q[1] * v.zoom }; }, [o.box, fx]);
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(120);
  };
  /* tap the left person, Keep: only that person is in the cut-out */
  await tapOn(A, 0.3);
  s = await state(page);
  h.assert.equal(s.picked, A.i, 'the tap picked the left person');
  h.assert(/person picked/i.test(s.help), 'help names the pick: ' + s.help);
  const d0 = await depth(page);
  await tapCmd(page, 'cutk:objkeep');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'), s = LEStudioCutoutTools.state(); return l.cutout && l.cutout.asset && !s.busy && /kept/.test(s.note); }, null, { timeout: 120000 });
  let m = await maskAt(page, [pa, pb, [0.04, 0.04]]);
  h.assert(m[0] > 0.6 && m[1] < 0.3 && m[2] < 0.1, 'Keep: the left person only (left, right, backdrop): ' + m.map((v) => v.toFixed(2)));
  h.assert.equal(await depth(page) - d0, 1, 'Keep is one undo step');
  h.assert.equal((await state(page)).picked, null, 'the pick is cleared after Keep');
  /* the right person too */
  await tapOn(B, 0.72);
  h.assert.equal((await state(page)).picked, B.i, 'the tap picked the right person');
  await tapCmd(page, 'cutk:objkeep');
  await page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return !s.busy && s.picked == null; }, null, { timeout: 120000 });
  m = await maskAt(page, [pa, pb, [0.04, 0.04]]);
  h.assert(m[0] > 0.6 && m[1] > 0.6 && m[2] < 0.1, 'both kept: ' + m.map((v) => v.toFixed(2)));
  /* Remove the left person: the right one stays */
  await tapOn(A, 0.3);
  await tapCmd(page, 'cutk:objremove');
  await page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return !s.busy && /removed/.test(s.note); }, null, { timeout: 120000 });
  m = await maskAt(page, [pa, pb, [0.04, 0.04]]);
  h.assert(m[0] < 0.3 && m[1] > 0.6 && m[2] < 0.1, 'Remove: the left person went, the right one stayed: ' + m.map((v) => v.toFixed(2)));
  h.assert.equal(await depth(page) - d0, 3, 'three steps');
  /* Undo brings the left person back */
  await tapCmd(page, 'cutk:undo');
  await page.waitForTimeout(500);
  m = await maskAt(page, [pa, pb]);
  h.assert(m[0] > 0.6 && m[1] > 0.6, 'Undo took the Remove back: ' + m.map((v) => v.toFixed(2)));
  await dockChecks(page, h, 'objects after the steps');
  h.assert.noErrors(page.errors ? Object.assign(page, { errors: page.errors.filter((e) => !/ERR_FAILED/.test(String(e))) }) : page);
}
cases['Objects at 390 x 844: two people are outlined; tap one and Keep, tap the other and Keep, Remove one, Undo'] = ({ browser, base, h }) => objectsCase(browser, base, h, 'phone');
cases['Objects on a desktop: the same with a mouse-sized toolbar'] = async ({ browser, base, h }) => {
  const page = await withPhoto(browser, base, h, 'desktop', PEOPLE);
  if (!(await modelsHere(page))) { console.log('skip: the object finder or the background remover model is not on disk'); return; }
  await page.route(/huggingface\.co/, (r) => r.abort());
  await openTools(page, 'objects');
  await page.waitForFunction(() => LEStudioCutoutTools.state().objects, null, { timeout: 90000 });
  let s = await state(page);
  const people = s.objects.map((o, i) => Object.assign({ i }, o)).filter((o) => o.label === 'person').sort((a, b) => a.box.x - b.box.x);
  h.assert(people.length === 2, 'two people: ' + JSON.stringify(s.objects));
  h.assert(!s.docked && (await page.locator('#sx-tool > [data-cmd="cutk:objkeep"]').count()) === 1 && (await page.locator('#sx-tool > [data-cmd="cutk:objremove"]').count()) === 1, 'Keep and Remove on the toolbar');
  /* a mouse click picks; a click on the empty wall clears the pick */
  const pt = await page.evaluate((i) => LEStudioCutoutTools.objectPoint(i), people[1].i);
  const B = people[1], A = people[0];
  const far = await page.evaluate(([b]) => { const K = LE.cutoutKit, l = LEStudio.scene.layers().find((x) => x.type === 'image'), v = LEStudio.scene.view(), r = document.querySelector('.sxk-ov').getBoundingClientRect(), q = K.nToPage(K.frame(l), b.x + b.w * 0.72, b.y + b.h * 0.45), w = K.nToPage(K.frame(l), 0.04, 0.04); return { on: { x: r.left + v.panX + q[0] * v.zoom, y: r.top + v.panY + q[1] * v.zoom }, wall: { x: r.left + v.panX + w[0] * v.zoom, y: r.top + v.panY + w[1] * v.zoom } }; }, [B.box]);
  h.assert(pt && pt.x > 0, 'objectPoint gives a screen point');
  await page.mouse.click(far.on.x, far.on.y);
  h.assert.equal((await state(page)).picked, B.i);
  await page.mouse.click(far.wall.x, far.wall.y);
  h.assert.equal((await state(page)).picked, null, 'a click on nothing clears the pick');
  /* the keyboard: Tab steps through the objects, R removes */
  await page.mouse.click(far.on.x, far.on.y);
  const d0 = await depth(page);
  /* the mask work is not done on the page's thread (docs/AI-FLUID.md): the kit's own function is not called here */
  await page.evaluate(() => { const K = LE.cutoutKit, core = K.core['cutout.object']; window.__onPage = 0; K.core['cutout.object'] = function () { window.__onPage++; return core.apply(this, arguments); }; });
  await page.keyboard.press('r');
  await page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return !s.busy && /removed/.test(s.note); }, null, { timeout: 120000 });
  const pa = [A.box.x + A.box.w * 0.3, A.box.y + A.box.h * 0.45], pb = [B.box.x + B.box.w * 0.72, B.box.y + B.box.h * 0.45];
  const m = await maskAt(page, [pa, pb, [0.04, 0.04]]);
  /* no cut-out before: Remove takes the person out of the whole photo */
  h.assert(m[0] > 0.6 && m[1] < 0.3 && m[2] > 0.9, 'Remove on a whole photo: the right person went, the rest stayed: ' + m.map((v) => v.toFixed(2)));
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  h.assert.equal(await page.evaluate(() => (LE.cutoutKit.offThread() ? window.__onPage : 0)), 0, 'the object\'s mask was joined in the kit\'s worker');
  h.assert.noErrors(Object.assign(page, { errors: (page.errors || []).filter((e) => !/ERR_FAILED/.test(String(e))) }));
};

cases['Objects at 360 x 740: nothing recognised on a plain picture, so a finger draws a box and Remove takes that thing out'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'small');
  if (!(await modelsHere(page))) { console.log('skip: the object finder or the background remover model is not on disk'); return; }
  await page.route(/huggingface\.co/, (r) => r.abort());
  await openTools(page, 'objects');
  await page.waitForFunction(() => LEStudioCutoutTools.state().objects, null, { timeout: 90000 });
  await page.waitForTimeout(400);
  let s = await state(page);
  h.assert(/box/.test(s.help), 'the help offers a box: ' + s.help);
  await dockChecks(page, h, 'objects, none found');
  const tp = await touch(page);
  const drawBox = async () => {
    const a = await at(page, 160, 110), b = await at(page, 640, 490);
    await stroke(tp, [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b]);
    await page.waitForTimeout(100);
  };
  /* whatever the finder made of a red block, the drawn box becomes the pick */
  await drawBox();
  s = await state(page);
  h.assert.equal(s.picked, -1, 'the drawn box is the pick');
  h.assert(/your box/i.test(s.help), 'help names the box: ' + s.help);
  await spend(page);
  const d0 = await depth(page);
  await tapCmd(page, 'cutk:objremove');
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'), s = LEStudioCutoutTools.state(); return l.cutout && l.cutout.asset && !s.busy && /removed/.test(s.note); }, null, { timeout: 120000 });
  let m = await maskAt(page, [px(400, 300), px(40, 40), px(760, 560)]);
  h.assert(m[0] < 0.2 && m[1] > 0.9 && m[2] > 0.9, 'the block went, the rest of the photo stayed: ' + m.map((v) => v.toFixed(2)));
  h.assert.equal(await depth(page) - d0, 1, 'one undo step');
  /* Keep it again: the block is back */
  await drawBox();
  await spend(page);
  await tapCmd(page, 'cutk:objkeep');
  await page.waitForFunction(() => { const s = LEStudioCutoutTools.state(); return !s.busy && /kept/.test(s.note); }, null, { timeout: 120000 });
  m = await maskAt(page, [px(400, 300), px(40, 40)]);
  h.assert(m[0] > 0.8 && m[1] > 0.9, 'Keep added the block back: ' + m.map((v) => v.toFixed(2)));
  h.assert.noErrors(Object.assign(page, { errors: (page.errors || []).filter((e) => !/ERR_FAILED/.test(String(e))) }));
};

cases['Objects never start a download by themselves: the finder asks first, and nothing is fetched before Objects opens'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'phone');
  await openTools(page, 'outline');
  const before = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name));
  h.assert(!before.some((u) => /le-detect|yolos|le-bgremove-worker/.test(u)), 'nothing of the object finder before Objects is opened: ' + before.filter((u) => /le-detect|yolos/.test(u)));
  /* a download policy that asks (docs/DOWNLOADS.md): the dock offers the download with its size and the privacy line */
  await page.evaluate(async () => {
    await LE.lazy('/assets/js/le-detect.js');
    const real = LE.detect.analyze;
    window.__asked = 0;
    LE.detect.analyze = function (src, o) { if (!(o && o.confirmed)) { window.__asked++; const e = new Error('needs the person to approve'); e.code = 'needs-download'; e.downloadMB = 9.2; return Promise.reject(e); } window.__confirmed = true; return Promise.resolve({ ok: true, people: [], objects: [{ label: 'cup', box: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, score: 0.9 }] }); };
    window.__real = real;
  });
  await page.tap('#sx-tool [data-cmd="cutkMenu"]');
  await page.tap('.sx-pop [data-cmd="cutk:objects"]');
  await page.waitForFunction(() => LEStudioCutoutTools.state().objectStatus === 'ask');
  let s = await state(page);
  h.assert(/9\.2 MB/.test(s.help) && /never uploaded/.test(s.help), 'the ask names the size and that the photo stays: ' + s.help);
  h.assert(await page.locator('#sx-tool [data-cmd="cutk:objfind:yes"]').count() === 1 && !(await page.locator('#sx-tool [data-cmd="cutk:objkeep"]').count()), 'one Download button, no Keep or Remove yet');
  await dockChecks(page, h, 'objects, asking');
  await tapCmd(page, 'cutk:objfind:yes');
  await page.waitForFunction(() => LEStudioCutoutTools.state().objectStatus === 'ready');
  s = await state(page);
  h.assert(await page.evaluate(() => window.__confirmed === true && window.__asked === 1), 'the finder ran only after the tap on Download');
  h.assert(s.objects.length === 1 && s.picked === 0, 'the only object found is picked at once: ' + JSON.stringify(s));
  h.assert.noErrors(page);
};

cases['Refine on a phone: the slider keeps its name, Undo is labelled, and the object toolbar is not under the mode bar'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'small');
  await page.waitForFunction(() => !!document.querySelector('.sx-orail') || !!(window.LE && LE.objRail), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => LEStudioCutout.refine(LEStudio.scene.layers().find((q) => q.type === 'image').id, { manual: true }));
  await page.waitForSelector('.sxc-refine-ov');
  await page.waitForTimeout(600);
  const ui = await page.evaluate(() => {
    const t = document.getElementById('sx-tool'), lab = t.querySelector('.sxc-range span'), lr = lab.getBoundingClientRect(), tr = t.getBoundingClientRect(), undo = t.querySelector('[data-cmd="cutUndo"] span');
    const rail = document.querySelector('.sx-orail'), rr = rail ? rail.getBoundingClientRect() : null;
    return { label: lab.textContent, shown: getComputedStyle(lab).display !== 'none' && lr.height > 0 && lr.top >= tr.top && lr.bottom <= tr.bottom + 0.5, undo: undo && undo.offsetParent ? undo.textContent : '',
      rail: !!(rr && rr.width && rr.height && getComputedStyle(rail).display !== 'none'), over: t.scrollWidth - t.clientWidth, input: t.querySelector('.sxc-range input').getBoundingClientRect().height };
  });
  h.assert(ui.label === 'Size' && ui.shown, 'the slider shows its name inside the bar: ' + JSON.stringify(ui));
  h.assert.equal(ui.undo, 'Undo');
  h.assert(!ui.rail, 'the object toolbar steps aside while refining');
  h.assert(ui.over <= 1 && ui.input >= 44, 'the bar still fits, the slider keeps 44 px: ' + JSON.stringify(ui));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

/* Touch up by hand: every Undo and Redo is one stroke, and the working mask stays out of the design as saved. */
for (const vp of ['desktop', 'phone']) cases['touch up by hand, ' + vp + ': the header, the bar and Ctrl+Z step through the strokes; with none left the photo and its look stay; no temporary mask is saved'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, vp);
  await page.waitForFunction(() => LEStudio.pages);
  const stroke = (x, mode) => page.evaluate(([x, mode]) => { const l = LEStudio.scene.layers().find((q) => q.type === 'image'); LEStudioCutout.brush.stroke([[l.x + l.w * x, l.y + l.h * 0.3], [l.x + l.w * x, l.y + l.h * 0.7]], { mode, size: 40, hard: true }); }, [x, mode]);
  const n = () => page.evaluate(() => { const b = LEStudioCutout.state().brush; return b ? b.undo + '/' + b.redo : 'off'; });
  await page.evaluate(() => LEStudioCutout.refine());
  await page.waitForSelector('.sxc-brush');
  await stroke(0.05, 'erase');
  await page.evaluate(() => LEStudioCutout.brush.done());
  await page.waitForFunction(() => { const l = LEStudio.scene.layers().find((q) => q.type === 'image'); return l.cutout && /^[a-f0-9]{64}$/.test(l.cutout.asset); });
  await page.evaluate(() => { LEStudio.closePanel(); const l = LEStudio.scene.layers().find((q) => q.type === 'image'); LEStudio.patch(l.id, { filter: { name: 'noir', intensity: 80 }, shadow: { color: '#000000', blur: 20, x: 0, y: 10 } }); LEStudio.scene.setBackground({ type: 'color', color: '#ffeedd' }); LEStudio.scene.select([l.id]); });
  const look = await page.evaluate(() => JSON.stringify(LEStudio.doc())), steps = await depth(page);
  await page.evaluate(() => LEStudioCutout.refine());
  await page.waitForSelector('.sxc-brush');
  h.assert.equal(await page.evaluate(() => JSON.stringify(LEStudio.doc())), look, 'the design as text is unchanged by opening the brush');
  const U = '#sx-head [data-cmd="undo"]', R = '#sx-head [data-cmd="redo"]';
  h.assert(await page.locator(U).isDisabled(), 'no stroke: Undo is off');
  await stroke(0.3, 'erase'); await stroke(0.5, 'erase'); await stroke(0.7, 'erase');
  h.assert.equal(await n(), '3/0');
  await page.click(U); h.assert.equal(await n(), '2/1', 'header Undo: one stroke');
  await h.key(page, 'z', { ctrl: true }); h.assert.equal(await n(), '1/2', 'Ctrl+Z: one stroke');
  await h.key(page, 'z', { ctrl: true, shift: true }); h.assert.equal(await n(), '2/1', 'Ctrl+Shift+Z: one stroke');
  if (await page.locator(R).isVisible()) await page.click(R); else await page.evaluate(() => LEStudio.cmd('redo'));
  h.assert.equal(await n(), '3/0', 'Redo: one stroke');
  await page.evaluate(() => { for (let i = 0; i < 6; i++) LEStudio.cmd('undo'); });
  h.assert.equal(await n(), '0/3', 'more Undo than strokes: still in the brush, nothing else happens');
  h.assert.equal(await page.evaluate(() => LEStudioModes.active()), 'cutout-refine');
  await page.evaluate(() => LEStudio.cmd('redo'));
  /* saved in the middle of it */
  const saved = await page.evaluate(async () => { LEStudio.scene.setBackground({ type: 'color', color: '#ddeeff' }); await LEStudio.saveNow({ snapshot: true }); await new Promise((r) => setTimeout(r, 400)); const id = LEStudio.S.project.id; return JSON.stringify([await LE.project.open(id), await LE.project.versions(id), LEStudio.scene._hist.undo]); });
  h.assert(!/cutout-live/.test(saved), 'the working mask is in no save, version or undo step');
  h.assert.equal(await n(), '1/2', 'the brush goes on after a save');
  await page.evaluate(() => LEStudioCutout.brush.done());
  await page.waitForFunction((d) => LEStudio.scene._hist.undo.length === d + 2, steps);
  await page.click(U); await page.click(U);
  h.assert.equal(await page.evaluate(() => JSON.stringify(LEStudio.doc())), look, 'after Done, Undo takes the touch-up back as one step, with the look kept');
  h.assert.noErrors(page);
};

cases['precise tools: Undo takes back points, then this visit\'s Apply, never what came before'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h, 'desktop');
  const before = await layer(page), d0 = await depth(page);
  await openTools(page, 'outline');
  await page.evaluate(() => LEStudio.cmd('undo'));
  h.assert(await layer(page), 'the photo is still there');
  await page.evaluate(() => LEStudioCutoutTools.set({ pts: [[100, 100], [400, 100], [400, 400]] }));
  await page.evaluate(() => LEStudio.cmd('undo'));
  h.assert.equal((await state(page)).points, 2, 'one point back');
  await page.evaluate(() => { const l = LEStudio.scene.layers()[0]; LEStudioCutoutTools.lasso([[l.x + 50, l.y + 50], [l.x + l.w - 50, l.y + 50], [l.x + l.w - 50, l.y + l.h - 50]]); return LEStudioCutoutTools.apply(); });
  h.assert((await layer(page)).cutout, 'applied');
  await page.evaluate(() => LEStudio.cmd('undo'));
  h.assert.equal(JSON.stringify(await layer(page)), JSON.stringify(before), 'Apply taken back');
  await page.evaluate(() => LEStudio.cmd('undo'));
  h.assert(await depth(page) === d0 && await state(page), 'and nothing more');
  await page.evaluate(() => LEStudio.cmd('redo'));
  h.assert((await layer(page)).cutout, 'Redo applies it again');
  h.assert.noErrors(page);
};

module.exports = cases;
