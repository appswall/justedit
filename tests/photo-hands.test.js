'use strict';
/* An opened photo behaves under the hand: turning turns the page with it, a crop leaves words where they were on the picture,
   two fingers move the view and not the photo, and Add is always in reach on a phone. */
const T = require('./lib/touch.js');
const cases = {};

/* A photo with a colour of its own in each corner, 480 x 640, no white in it. */
async function photo(page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 480; c.height = 640; const x = c.getContext('2d');
    x.fillStyle = '#336699'; x.fillRect(0, 0, 480, 640);
    [['#cc2222', 0, 0], ['#22aa22', 380, 0], ['#cc22cc', 0, 540], ['#cccc22', 380, 540]].forEach((q) => { x.fillStyle = q[0]; x.fillRect(q[1], q[2], 100, 100); });
    return c.toDataURL('image/png').split(',')[1];
  });
  return { name: 'sideways.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}
async function opened(browser, base, h, vp, o) {
  const page = await h.open(browser, base, '/studio/', vp || 'phone', o);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  const f = await photo(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(f);
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1 && !!window.LEStudio.S.baseId);
  await page.waitForTimeout(500);
  return page;
}
const doc = (page) => page.evaluate(() => window.LEStudio.scene.toJSON());
const near = (a, b, t) => Math.abs(a - b) <= t;
const caption = (page) => page.evaluate(() => {
  const s = window.LEStudio.scene, id = s.add({ type: 'text', text: 'Asha', x: 100, y: 80, w: 160, h: 40, size: 30, color: '#ffffff' });
  s._endHist(); s.select([window.LEStudio.S.baseId]); return id;
});
/* Where the middle of a layer lies on the picture itself (0..1 of the photo's own width and height). */
const onPhoto = (d, id, base) => {
  const p = d.layers.find((l) => l.id === base), l = d.layers.find((x) => x.id === id), r = -(p.rotation || 0) * Math.PI / 180;
  const dx = l.x + l.w / 2 - p.x - p.w / 2, dy = l.y + l.h / 2 - p.y - p.h / 2, x = dx * Math.cos(r) - dy * Math.sin(r) + p.w / 2, y = dx * Math.sin(r) + dy * Math.cos(r) + p.h / 2;
  return { x: p.crop.x + x / p.w * p.crop.w, y: p.crop.y + y / p.h * p.crop.h };
};
/* True when all of the page is on screen under the bars and no Fit button shows. */
const fitted = (page) => page.evaluate(() => {
  const c = window.LEStudio, r = c.scene.pageRect(), s = c.E.stage.getBoundingClientRect(), rail = document.getElementById('sx-objrail');
  const top = rail && !rail.hidden ? rail.getBoundingClientRect().bottom : s.top;
  return { ok: r.top >= top - 1 && r.left >= s.left && r.right <= s.right + 1 && r.bottom <= s.bottom + 1, auto: c.S.autoFit, big: Math.max(r.width / s.width, r.height / (s.bottom - top)) };
});

cases['Turn right on an opened photo turns the page: no paper shows, words stay on their spot, one undo, four turns are none'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h);
  const word = await caption(page), base0 = await page.evaluate(() => window.LEStudio.S.baseId), d0 = await doc(page);
  await h.openPanel(page, 'photo');
  await page.click('.ph-turns [data-id=rotate]');
  await page.waitForFunction(() => window.LEStudio.scene._doc.width === 640);
  await page.waitForTimeout(400);
  const d1 = await doc(page), a = onPhoto(d0, word, base0), b = onPhoto(d1, word, base0);
  h.assert.equal(d1.width + 'x' + d1.height, '640x480', 'the page turned');
  h.assert(near(a.x, b.x, 0.001) && near(a.y, b.y, 0.001), 'the words are on the same spot of the picture');
  const px = await page.evaluate(async () => {
    const c = await window.LEStudio.scene.render(1, {}), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let white = 0;
    const at = (u, v) => [].slice.call(x.getImageData(u, v, 1, 1).data, 0, 3).join();
    for (let i = 0; i < d.length; i += 4) { const X = (i / 4) % c.width, Y = Math.floor(i / 4 / c.width); if ((X < 3 || Y < 3 || X > c.width - 4 || Y > c.height - 4) && d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) white++; }
    return { white, tl: at(20, 20), tr: at(620, 20), bl: at(20, 460) };
  });
  h.assert.equal(px.white, 0, 'no white at the edges of the picture');
  h.assert.equal(px.tl + '/' + px.tr + '/' + px.bl, '204,34,204/204,34,34/204,204,34', 'turned clockwise, corners and all');
  const f = await fitted(page);
  h.assert(f.ok && f.auto, 'the turned page fits: ' + JSON.stringify(f));
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert.equal(JSON.stringify(await doc(page)), JSON.stringify(d0), 'one undo puts page, photo and words back');
  for (let i = 0; i < 4; i++) { await page.evaluate(() => window.LEStudio.turn(window.LEStudio.S.baseId, 90)); }
  h.assert.equal(JSON.stringify(await doc(page)), JSON.stringify(d0), 'four turns are none');
  h.assert.noErrors(page);
};

cases['a turned photo is still the page: a square crop gives a square page, Resize fills it, the original size is on its side'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h, 'desktop');
  await page.evaluate(() => window.LEStudio.turn(window.LEStudio.S.baseId, -90));
  h.assert.equal(await page.evaluate(() => { const o = window.LEStudio.size.original(); return o.w + 'x' + o.h; }), '640x480', 'original size');
  await page.evaluate(() => window.LEStudio.size.apply(800, 500, 'x'));
  const cover = () => page.evaluate(() => !!window.LEStudio.scene.pagePhoto());
  h.assert(await cover(), 'after Resize the photo fills the page');
  await page.evaluate(() => window.LEStudio.scene.undo());
  await page.evaluate(() => { const c = window.LEStudio; c.startCrop(c.S.baseId); c.cropRatio(1.7778); });
  await page.click('.sx-modebar [data-mode-act="done"]');
  let d = await doc(page);
  h.assert(near(d.width / d.height, 1.7778, 0.02) && await cover(), '16:9 is wide as seen: ' + d.width + 'x' + d.height);
  await page.evaluate(() => { const c = window.LEStudio; c.startCrop(c.S.baseId); c.cropRatio(1); });
  await page.click('.sx-modebar [data-mode-act="done"]');
  d = await doc(page);
  h.assert(d.width === d.height && await cover(), 'square: ' + d.width + 'x' + d.height);
};

cases['a small photo, and an old design whose photo was turned without its page, keep the page they have'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h, 'desktop');
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, s = c.scene, b = c.S.baseId;
    const id = s.add({ type: 'image', src: c.L(b).src, x: 40, y: 40, w: 90, h: 120, crop: { x: 0, y: 0, w: 1, h: 1 } });
    await c.turn(id, 90);
    const small = [s._doc.width, s._doc.height, c.L(id).rotation, c.L(id).x].join();
    s.remove([id]);
    c.patch(b, { rotation: 90 });          /* as saved before pages turned */
    const was = JSON.stringify(s.toJSON());
    c.startCrop(b); s.setTool('select');   /* in and out of Crop, nothing changed */
    return { small, same: JSON.stringify(s.toJSON()) === was };
  });
  h.assert.equal(r.small, '480,640,90,40', 'the small photo turned in place');
  h.assert(r.same, 'the old design is untouched');
};

cases['a crop from the top left leaves words and groups on the same part of the picture, the page fits, undo and redo fit too'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h);
  const word = await caption(page);
  const ids = await page.evaluate(() => {
    const c = window.LEStudio, s = c.scene;
    const a = [s.add({ type: 'shape', shape: 'rect', x: 200, y: 300, w: 40, h: 40 }), s.add({ type: 'shape', shape: 'rect', x: 260, y: 340, w: 40, h: 40 })];
    const g = s.group(a); s.add({ type: 'shape', shape: 'rect', x: 4, y: 4, w: 30, h: 30, name: 'corner' }); s._endHist(); c.S.baseId && s.select([c.S.baseId]); return a.concat([g]);
  });
  const b0 = await page.evaluate(() => window.LEStudio.S.baseId), d0 = await doc(page), n0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await page.evaluate((id) => window.LEStudio.startCrop(id), b0);
  await page.waitForTimeout(400);
  const nw = await h.handleBox(page, 'nw', '.le-crop'), fingers = await T.real(page), G = T.gestures(page, fingers);
  await G.drag(nw, { x: nw.x + 40, y: nw.y + 32 });
  await page.click('.sx-modebar [data-mode-act="done"]');
  await page.waitForTimeout(700);
  const d1 = await doc(page);
  h.assert(d1.width < 460 && d1.height < 620, 'the page is the crop: ' + d1.width + 'x' + d1.height);
  [word].concat(ids).forEach((id) => {
    const a = onPhoto(d0, id, b0), b = onPhoto(d1, id, b0);
    h.assert(near(a.x * 480, b.x * 480, 1) && near(a.y * 640, b.y * 640, 1), id + ' moved on the picture: ' + JSON.stringify([a, b]));
  });
  h.assert(await page.locator('.sx-toast', { hasText: '1 item is now outside the page' }).count(), 'the piece left outside is named');
  let f = await fitted(page);
  h.assert(f.ok && f.auto && f.big > 0.8, 'the page fits after the crop: ' + JSON.stringify(f));
  h.assert.equal(await page.locator('.sx-stage-chips [data-cmd=fit]').count(), 0, 'no Fit button');
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), n0 + 1, 'one undo step');
  await page.evaluate(() => { window.LEStudio.scene.undo(); });   /* (after a zoom by hand the view stays: studio-shapes) */
  await page.waitForTimeout(300);
  h.assert.equal(JSON.stringify(await doc(page)), JSON.stringify(d0), 'undo restores all of it');
  f = await fitted(page);
  h.assert(f.ok && f.auto, 'fits after undo');
  await page.evaluate(() => { window.LEStudio.scene.redo(); });
  await page.waitForTimeout(300);
  f = await fitted(page);
  h.assert(f.ok && f.auto && (await doc(page)).width === d1.width, 'fits after redo');
  h.assert.noErrors(page);
};

cases['fingers on the opened photo move the view: a pinch zooms, a swipe at fit does nothing, a swipe when zoomed in pans; Move, words and a cut-out still go with the finger'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h), fingers = await T.real(page), G = T.gestures(page, fingers);
  const b0 = await page.evaluate(() => window.LEStudio.S.baseId), st = () => page.evaluate(() => { const s = window.LEStudio.scene, r = s.pageRect(); return { d: JSON.stringify(s.toJSON()), z: s.zoom(), x: s._panX, y: s._panY, u: s._hist.undo.length, r: { l: r.left, t: r.top, w: r.width, h: r.height } }; });
  let a = await st();
  const mid = () => ({ x: a.r.l + a.r.w / 2, y: a.r.t + a.r.h / 2 });
  for (const sel of [[b0], []]) {
    await page.evaluate((i) => window.LEStudio.scene.select(i), sel);
    await page.waitForTimeout(500);
    a = await st();
    await G.drag(mid(), { x: mid().x + 65, y: mid().y + 70 });
    const b = await st();
    h.assert(b.d === a.d && b.u === a.u && b.x === a.x && b.z === a.z, 'a swipe at fit changes nothing');
  }
  h.assert.equal(await page.locator('.sx-toast', { hasText: 'To move the photo' }).count(), 1, 'said once how to move it');
  await page.evaluate((i) => window.LEStudio.scene.select([i]), b0);
  await page.waitForTimeout(500);
  a = await st();
  await G.pinch(mid(), 60, 150);
  let b = await st();
  h.assert(b.d === a.d && b.z > a.z * 2 && b.u === a.u, 'a pinch zooms the view: ' + a.z + ' to ' + b.z);
  await G.drag(mid(), { x: mid().x + 40, y: mid().y + 50 });
  const c = await st();
  h.assert(c.d === a.d && near(c.x - b.x, 40, 14) && near(c.y - b.y, 50, 16), 'zoomed in, one finger pans: ' + [c.x - b.x, c.y - b.y]);
  await page.evaluate(() => window.LEStudio.fit());
  await page.waitForTimeout(200);
  const mv = await h.handleBox(page, 'move');
  await G.drag(mv, { x: mv.x + 30, y: mv.y + 20 });
  b = await st();
  h.assert(b.d !== a.d && b.u === a.u + 1, 'the Move handle moves the photo, one undo step');
  a = b;
  await G.drag(mid(), { x: mid().x + 40, y: mid().y + 40 });
  b = await st();
  h.assert(b.d !== a.d, 'a photo that was moved is a thing again: a finger drags it');
  await page.evaluate(() => { const s = window.LEStudio.scene; while (s.canUndo()) s.undo(); });
  const word = await page.evaluate(() => { const s = window.LEStudio.scene, i = s.add({ type: 'text', text: 'Sale', x: 140, y: 260, w: 200, h: 90, size: 80, color: '#fff' }); s._endHist(); return i; });
  await page.waitForTimeout(500);
  a = await st();
  await G.drag(mid(), { x: mid().x + 40, y: mid().y + 40 });
  h.assert((await page.evaluate((i) => window.LEStudio.L(i).x, word)) > 160, 'words on the photo are dragged');
  await page.evaluate(([i, w]) => { const c2 = window.LEStudio, cv = document.createElement('canvas'); cv.width = 48; cv.height = 64; cv.getContext('2d').fillRect(8, 8, 32, 48); c2.scene.remove([w]); c2.scene.addAsset('m', cv); c2.patch(i, { cutout: { enabled: true, asset: 'm', model: 'manual' } }); c2.scene.select([i]); }, [b0, word]);
  await page.waitForTimeout(600);
  a = await st();
  await G.drag(mid(), { x: mid().x + 40, y: mid().y + 40 });
  h.assert((await page.evaluate((i) => window.LEStudio.L(i).x, b0)) > 20, 'a cut-out subject is dragged');
  h.assert.noErrors(page);
};

['small', 'phone'].forEach((vp) => {
  cases[vp + ': Add is on screen beside the photo tools, also when they are folded; six named tiles; Add, Text and one types'] = async ({ browser, base, h }) => {
    const page = await opened(browser, base, h, vp);
    const add = page.locator('#sx-objrail-add');
    await add.waitFor({ state: 'visible' });
    const seen = () => add.evaluate((n) => { const r = n.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { in: r.left >= 0 && r.right <= innerWidth, w: r.width, h: r.height, top: n.contains(e), text: n.textContent }; });
    let s = await seen();
    h.assert(s.in && s.top && s.w >= 44 && s.h >= 44 && s.text === 'Add', 'Add: ' + JSON.stringify(s));
    const order = await page.evaluate(() => [].map.call(document.querySelectorAll('#sx-objrail button'), (b) => b.dataset.cmd || b.dataset.orail));
    h.assert(order[0] === 'dup' && order.slice(-2).join() === 'del,fold', 'on the main photo Delete waits at the end: ' + order);
    await page.evaluate(() => { const r = document.getElementById('sx-objrail'); r.scrollLeft = r.scrollWidth; });
    await page.click('#sx-objrail [data-orail=fold]');
    await page.waitForTimeout(300);
    s = await seen();
    h.assert(s.in && s.top && s.h >= 44, 'folded: ' + JSON.stringify(s));
    await add.tap();
    await page.waitForSelector('.sx-pop-oadd.is-on');
    await page.waitForTimeout(400);
    const tiles = await page.evaluate(() => [].map.call(document.querySelectorAll('.sx-oadd-b'), (b) => { const r = b.getBoundingClientRect(); return { t: b.textContent, ok: r.height >= 88 && r.bottom <= innerHeight && r.right <= innerWidth }; }));
    h.assert.equal(tiles.map((t) => t.t).join(), 'Text,Sticker,Photo,Shape,Draw,Your logo');
    h.assert(tiles.every((t) => t.ok), 'all in view: ' + JSON.stringify(tiles));
    await page.tap('[data-add=text]');
    await page.waitForFunction(() => !!window.LEStudio.scene._editing);
    const t = (await doc(page)).layers.slice(-1)[0];
    h.assert(t.type === 'text' && t.x >= 0 && t.x + t.w <= 480, 'words on the photo, being typed');
    h.assert.noErrors(page);
  };
});
cases['Add, Your logo: the brand kit logo comes in small at the lower right; without one the Brand kit opens'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h);
  const go = async () => { await page.tap('#sx-objrail-add'); await page.tap('[data-add=logo]'); };
  await go();
  await page.waitForFunction(() => window.LEStudio.S.panel === 'brand');
  await page.evaluate(async () => { const c = window.LEStudio; await LE.project.saveBrandKit(Object.assign({}, await LE.project.brandKit(), { logos: [c.L(c.S.baseId).src] })); });
  await page.waitForFunction(async () => (await LE.project.list()).length > 0);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await page.evaluate(async () => { const c = window.LEStudio, l = await LE.project.list(); await c.openProject(l[0].id); c.closePanel(); c.scene.select([c.S.baseId]); });
  await go();
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 2);
  const l = (await doc(page)).layers[1];
  h.assert(near(l.w, 86.4, 1) && l.x + l.w < 480 && l.x > 340 && l.y + l.h < 640 && l.y > 480, 'the logo: ' + JSON.stringify([l.x, l.y, l.w, l.h]));
};

/* ---- words keep their place (text-2) ---- */
async function template(browser, base, h, id, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'small');
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  await h.need(page, ['templates']);
  await page.evaluate((i) => window.LE.templates.apply(i, 'new'), id);
  await page.waitForTimeout(1200);
  return page;
}
cases['a longer headline typed into a template stays in its box and comes back when it is shortened; one undo; the design file keeps it'] = async ({ browser, base, h }) => {
  const page = await template(browser, base, h, 'shp-pebble-supper');
  const t0 = await page.evaluate(() => window.LEStudio.scene.layers().find((l) => l.type === 'text' && /Sunday/.test(l.text)));
  h.assert(t0 && t0.size === 104, 'the headline: ' + JSON.stringify(t0));
  const L = () => page.evaluate((i) => window.LEStudio.L(i), t0.id);
  await page.evaluate((i) => window.LEStudio.startTextEdit(i), t0.id);
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Grand Diwali clearance sale now on');
  await page.waitForTimeout(200);
  let t = await L();
  h.assert(t.h === t0.h && t.w === t0.w && t.y === t0.y, 'the box is the same: ' + [t0.h, t.h]);
  h.assert(t.size < 104 && t.size >= 104 * 0.4, 'smaller letters: ' + t.size);
  const shown = await page.evaluate(() => { const c = window.LEStudio.scene, e = c._editor; return { font: parseFloat(e.style.fontSize) / c.zoom(), over: e.scrollHeight / c.zoom() }; });
  h.assert(near(shown.font, t.size, 0.1) && shown.over <= t0.h * 1.12, 'the words being typed show the same size: ' + JSON.stringify(shown));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Sunday supper');
  await page.waitForTimeout(200);
  t = await L();
  h.assert.equal(t.size, 104, 'the first words at the first size');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Grand Diwali clearance sale now on');
  await page.evaluate(() => window.LEStudio.scene._commitEdit());
  const file = await page.evaluate(async (i) => {
    await LE.modules.need('design');
    const c = window.LEStudio, p = JSON.parse(JSON.stringify(c.S.project)); p.pages = [c.scene.toJSON()];
    const r = await LE.design.parse(LE.design.stringify(p, { images: 'ids' }).text, {}), l = r.project.pages[0].layers.find((x) => x.text === c.L(i).text), was = c.L(i);
    return [l.size - was.size, l.maxSize, l.overflow, l.h - was.h].join();
  }, t0.id);
  h.assert.equal(file, '0,104,shrink,0', 'through the design file and back');
  const back = await page.evaluate((i) => { window.LEStudio.scene.undo(); return window.LEStudio.L(i); }, t0.id);
  h.assert.equal(back.text + back.size, t0.text + t0.size, 'one undo: words and size');
  /* by hand: a new full size, and the box makes room for it */
  await page.evaluate((i) => window.LEStudio.patch(i, { size: 160 }), t0.id);
  t = await L();
  h.assert(t.size === 160 && t.maxSize === 160 && t.h > t0.h, 'a size chosen by hand stays: ' + JSON.stringify([t.size, t.maxSize, t.h]));
  h.assert.noErrors(page);
};
cases['words that never asked for it do not change: an old design, an added heading and curved words grow as before'] = async ({ browser, base, h }) => {
  const page = await opened(browser, base, h, 'desktop');
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, s = c.scene, mk = (o) => { const i = s.add(Object.assign({ type: 'text', text: 'Hi', x: 20, y: 20, w: 200, h: 40, size: 40 }, o)); s._endHist(); return i; };
    const ids = [mk({}), mk({ overflow: 'shrink' }), mk({ overflow: 'shrink', maxSize: 40, curve: 90 })];
    ids.forEach((i) => c.patch(i, { text: 'A great many more words than fit in this box of mine' }));
    return ids.map((i) => c.L(i).size);
  });
  h.assert.equal(r.join(), '40,40,40');
};

module.exports = cases;
