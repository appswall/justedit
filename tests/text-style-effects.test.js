/* Effects on a premade text style (Effects panel: assets/js/le-studio-panels.js, le-studio-tools.js, le-studio-textfx.js).
   A text layout ("Merry Christmas / & a happy new year") and a two-line text style are inserted as a group. A group is
   never drawn itself, so every look picked in Effects has to reach its members. Phones use real taps. */
const cases = {};

/* A finger on the phone sizes (the harness gives those touch), a mouse on desktop. */
const press = (page, loc) => (page.viewportSize().width < 700 ? loc.tap() : loc.click());
const state = (page) => page.evaluate(() => {
  const ls = window.LEStudio.scene.layers();
  const g = ls.find((l) => l.type === 'group');
  return { g: g || null, kids: g ? ls.filter((l) => l.groupId === g.id) : [], sel: window.LEStudio.scene.selection() };
});
/* A number for the picture the page draws: it changes when (and only when) something visible changes. */
const picture = (page) => page.evaluate(async () => {
  const cv = await window.LEStudio.scene.render(0.25);
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let s = 0;
  for (let i = 0; i < d.length; i++) s = (Math.imul(s, 31) + d[i]) >>> 0;
  return s;
});
const mid = (l) => ({ x: l.x + l.w / 2, y: l.y + l.h / 2 });

/* The Text panel with a layout added by a real tap or click on its card: the group is selected, as a person leaves it. */
async function withLayout(h, browser, base, vp, id) {
  const page = await h.newDesign(browser, base, vp, 'Instagram post');
  await h.openPanel(page, 'text');
  await page.waitForSelector('.tl-lib .tl-card', { timeout: 20000 });
  const card = page.locator('.tl-card[data-tl="' + id + '"]').first();
  if (!(await card.count())) {
    await press(page, page.locator('details[data-le-fold="text-layouts-seasonal"] > summary'));
    await page.waitForSelector('.tl-card[data-tl="' + id + '"]');
  }
  await press(page, card);
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'group'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  return page;
}
/* Effects from the bar over the canvas, the way it is reached with a group selected. */
async function openEffects(page) {
  await press(page, page.locator('.sx-tb[data-cmd="effects"]:visible').first());
  await page.waitForFunction(() => window.LEStudio.S.panel === 'effects' && document.querySelector('#sx-panel-body .sx-fx'), null, { timeout: 15000 });
  await page.waitForTimeout(400);
}
async function tile(page, sel, text) {
  const loc = text ? page.locator('#sx-panel-body ' + sel, { hasText: text }).first() : page.locator('#sx-panel-body ' + sel).first();
  await loc.waitFor({ state: 'attached', timeout: 15000 });
  await press(page, loc);
  await page.waitForTimeout(350);
}

async function layoutOnPhone(h, browser, base, vp) {
  const page = await withLayout(h, browser, base, vp, 'hs-christmas');
  let s = await state(page);
  h.assert(s.kids.length === 2 && s.kids.every((l) => l.type === 'text'), 'the style is a group of two texts');
  h.assert(s.sel.length === 1 && s.sel[0] === s.g.id, 'the group is what is selected');
  const mids0 = s.kids.map(mid);
  const p0 = await picture(page);
  await openEffects(page);
  h.assert(await page.locator('#sx-panel-body .sx-fx-group-note').count(), 'the panel says the looks go to the whole group');

  /* Glow: on both texts, and seen on the page */
  await tile(page, '.sx-fx', 'Glow');
  s = await state(page);
  h.assert(s.kids.every((l) => l.shadow && l.shadow.blur > 0 && !l.shadow.x && !l.shadow.y), 'Glow is on every text: ' + JSON.stringify(s.kids.map((l) => l.shadow || null)));
  h.assert(!s.g.shadow, 'nothing is left on the group, which is never drawn');
  const p1 = await picture(page);
  h.assert(p1 !== p0, 'the glow shows on the page');
  h.assert.equal(await page.locator('#sx-panel-body .sx-fx[aria-pressed="true"]', { hasText: 'Glow' }).count(), 1, 'the Glow tile shows as picked');

  /* Outline, then one undo takes it off both texts and keeps the glow */
  await tile(page, '[data-le-help="effects.outline.bold"]');
  s = await state(page);
  h.assert(s.kids.every((l) => l.stroke && l.stroke.width > 0), 'Outline is on every text');
  h.assert((await picture(page)) !== p1, 'the outline shows on the page');
  await page.evaluate(() => window.LEStudio.scene.undo());
  s = await state(page);
  h.assert(s.kids.every((l) => !l.stroke && l.shadow), 'one undo removes the outline from both and keeps the glow');

  /* Curve: each text bends where it is (it does not jump onto the other one) */
  await page.evaluate(() => window.LEStudio.renderPanel(true));
  await tile(page, '[data-le-help="effects.curve.arch"]');
  s = await state(page);
  h.assert(s.kids.every((l) => l.curve === 200), 'Curve is on every text: ' + s.kids.map((l) => l.curve));
  s.kids.forEach((l, i) => h.assert(Math.abs(mid(l).x - mids0[i].x) < 1.5 && Math.abs(mid(l).y - mids0[i].y) < 1.5, 'text ' + i + ' keeps its place: ' + JSON.stringify([mid(l), mids0[i]])));
  h.assert(s.kids.every((l) => l.x >= s.g.x - 1 && l.y >= s.g.y - 1 && l.x + l.w <= s.g.x + s.g.w + 1 && l.y + l.h <= s.g.y + s.g.h + 1), 'the group box still holds its texts');
  h.assert(s.sel.length === 1 && s.sel[0] === s.g.id, 'the group stays selected');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
}
cases['phone 390: Glow, Outline and Curve on the Merry Christmas text style reach both texts'] = ({ browser, base, h }) => layoutOnPhone(h, browser, base, 'phone');
cases['phone 360: Glow, Outline and Curve on the Merry Christmas text style reach both texts'] = ({ browser, base, h }) => layoutOnPhone(h, browser, base, 'small');

cases['phone 360: a two-line text style takes the presets, Poster type looks and a blend, each text in its own size'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'small', 'Instagram post');
  await h.openPanel(page, 'text');
  await page.locator('.sx-combo', { hasText: 'Minimal editorial' }).first().tap();
  await page.waitForFunction(() => window.LEStudio.scene.layers().some((l) => l.type === 'group'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  let s = await state(page);
  h.assert(s.kids.length === 2 && s.kids[0].size > s.kids[1].size * 2, 'a big line and a small line');
  const mids0 = s.kids.map(mid);
  await openEffects(page);

  /* Text effects presets (le-studio-tools.js): sized from each text, so the small line is not swamped */
  await tile(page, '.sx-tfx', 'Neon');
  s = await state(page);
  h.assert(s.kids.every((l) => l.shadow && l.shadow.blur > 0 && !l.shadow.x), 'Neon is on every text');
  h.assert(s.kids[0].shadow.blur > s.kids[1].shadow.blur * 2, 'each glow fits its own text size: ' + s.kids.map((l) => l.shadow.blur));
  await tile(page, '.sx-tfx', 'None');
  s = await state(page);
  h.assert(s.kids.every((l) => !l.shadow && !l.stroke && !l.background), 'None clears every text');

  /* Highlight behind text */
  await tile(page, '[data-le-help="effects.textbg.block"]');
  s = await state(page);
  h.assert(s.kids.every((l) => l.background && l.background.shape === 'block'), 'Highlight is on every text');

  /* Poster type (le-studio-textfx.js): a look, and one that changes each text's box */
  await tile(page, '.sxtf-tile', 'Lean');
  s = await state(page);
  h.assert(s.kids.every((l) => l.tfx && l.tfx.skew === -12), 'Lean is on every text');
  await tile(page, '.sxtf-tile', 'Fit to width');
  s = await state(page);
  h.assert(s.kids.every((l) => l.tfx && l.tfx.stack), 'Fit to width is on every text');
  s.kids.forEach((l, i) => h.assert(Math.abs(mid(l).y - mids0[i].y) < 1.5, 'text ' + i + ' stays where it was: ' + mid(l).y + ' / ' + mids0[i].y));

  /* Blend: on the texts (a group has no ink of its own to blend) */
  const p0 = await picture(page);
  await tile(page, '[data-le-help="effects.blend.difference"]');
  s = await state(page);
  h.assert(s.kids.every((l) => l.blend === 'difference'), 'the blend is on every text');
  h.assert((await picture(page)) !== p0, 'the blend shows on the page');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['desktop: the same looks on a text style, and Rotation turns the whole group about its middle'] = async ({ browser, base, h }) => {
  const page = await withLayout(h, browser, base, 'desktop', 'hs-christmas');
  await openEffects(page);
  await tile(page, '.sx-fx', 'Glow');
  await tile(page, '[data-le-help="effects.outline.thin"]');
  let s = await state(page);
  h.assert(s.kids.every((l) => l.shadow && l.shadow.blur > 0 && l.stroke && l.stroke.width > 0), 'Glow and Outline are on every text');
  const pivot = mid(s.g), before = s.kids.map(mid);
  h.assert(before[0].y < pivot.y && before[1].y > pivot.y, 'the title sits over the small line');
  const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  const rot = page.locator('#sx-panel-body .sx-slider', { hasText: 'Rotation' }).locator('input[type=range]');
  await rot.fill('45');
  await page.waitForTimeout(150);
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'a move of the slider is one undo step for the whole group');
  await rot.fill('90');   /* a second move goes on from where the first one left the group */
  await page.waitForTimeout(250);
  s = await state(page);
  h.assert(s.kids.every((l) => Math.round(l.rotation) === 90), 'every text is turned: ' + s.kids.map((l) => l.rotation));
  h.assert.equal(Math.round(s.g.rotation), 90, 'the group remembers its angle');
  const after = s.kids.map(mid);
  /* a quarter turn clockwise about the middle: what was above is now to the right, at the middle's height */
  s.kids.forEach((l, i) => {
    const want = { x: pivot.x - (before[i].y - pivot.y), y: pivot.y + (before[i].x - pivot.x) };
    h.assert(Math.abs(after[i].x - want.x) < 2 && Math.abs(after[i].y - want.y) < 2, 'text ' + i + ' went round the middle: ' + JSON.stringify([after[i], want]));
  });
  /* Transparency stays on the group: its members fade with it */
  await page.locator('#sx-panel-body .sx-slider', { hasText: 'Transparency' }).locator('input[type=range]').fill('40');
  await page.waitForTimeout(200);
  s = await state(page);
  h.assert(Math.abs(s.g.opacity - 0.4) < 0.01, 'transparency is the group\'s: ' + s.g.opacity);
  h.assert.noErrors(page);
};

cases['one text and loose texts picked together still work, and Curve keeps each one in its place'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'phone', 'Instagram post');
  const [a, b] = await h.addLayers(page, [
    { type: 'text', text: 'Headline', x: 140, y: 200, w: 800, h: 140, size: 120, color: '#17131F' },
    { type: 'text', text: 'a smaller line', x: 240, y: 760, w: 600, h: 60, size: 44, color: '#17131F' }
  ]);
  await h.select(page, [a]);
  await h.openPanel(page, 'effects');
  h.assert.equal(await page.locator('#sx-panel-body .sx-fx-group-note').count(), 0, 'no group note for one text');
  await tile(page, '.sx-fx', 'Glow');
  let ls = await h.layers(page);
  h.assert(ls[0].shadow && ls[0].shadow.blur > 0 && !ls[1].shadow, 'Glow on the one selected text only');
  await h.select(page, [a, b]);
  await h.openPanel(page, 'effects');
  const before = ls.map(mid);
  await tile(page, '[data-le-help="effects.curve.arch"]');
  ls = await h.layers(page);
  h.assert(ls.every((l) => l.curve === 200), 'Curve on both');
  ls.forEach((l, i) => h.assert(Math.abs(mid(l).y - before[i].y) < 1.5 && Math.abs(mid(l).x - before[i].x) < 1.5, 'text ' + i + ' keeps its place: ' + JSON.stringify([mid(l), before[i]])));
  await page.evaluate(() => window.LEStudio.scene.undo());
  ls = await h.layers(page);
  h.assert(ls.every((l) => !l.curve), 'one undo straightens both');
  h.assert.noErrors(page);
};

module.exports = cases;
