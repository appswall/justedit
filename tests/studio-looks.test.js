'use strict';
/* Small things a person sees in the editor: a design laid out again for its new shape (le-resize.js), the words panel,
   the offer after a cut-out is replaced, the crop label, Expert's heading, Redo on a phone on its side. */
const cases = {};
const JPG = '/assets/photos/collage/arch-0';

async function template(h, browser, base, id) {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(async (n) => { localStorage.setItem('le-studio-coach', 'done'); await window.LE.templates.apply(n, 'new'); }, id);
  await page.waitForTimeout(1200);
  return page;
}
const replace = (page, n) => page.evaluate(async (u) => { await window.LEStudio.replaceImage(new File([await (await fetch(u)).blob()], 'x.jpg', { type: 'image/jpeg' })); }, JPG + n + '.jpg');
const toast = (page) => page.evaluate(() => document.querySelector('#sx-toast').innerText);

cases['a design keeps its design at another shape: the photo covers the page, words stay on it and the first size gives the first design back'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addPhoto(page);
  await h.need(page, 'resize');
  const r = await page.evaluate(async () => {
    const c = window.LEStudio, d = c.doc(), im = c.scene.layers()[0], m = c.S.mem[im.src].canvas;
    c.scene.update(im.id, { x: 0, y: 0, w: d.width, h: d.height, crop: c.coverCrop(m.width, m.height, null, d.width, d.height, null) });
    c.scene.add({ type: 'shape', shape: 'rectangle', name: 'Band', x: 0, y: d.height - 260, w: d.width, h: 260, fill: '#112233' });
    c.scene.add({ type: 'text', name: 'Title', text: 'Summer sale', x: 80, y: d.height - 190, w: 800, h: 120, size: 90, color: '#ffffff' });
    c.syncProject();
    const flat = () => JSON.stringify(c.scene.layers().map((l) => [l.name, Math.round(l.x), Math.round(l.y), Math.round(l.w), Math.round(l.h), Math.round(l.size || 0)]));
    const first = flat(), out = [];
    for (const [W, H] of [[1080, 1920], [1920, 1080], [1584, 396], [2480, 3508]]) {
      c.size.apply(W, H, 'x');
      const L = c.scene.layers(), g = (n) => L.find((l) => l.name === n), p = L.find((l) => l.type === 'image'), b = g('Band'), t = g('Title');
      out.push({ W, H, w: c.doc().width, h: c.doc().height, cover: p.x <= 1 && p.y <= 1 && p.x + p.w >= W - 1 && p.y + p.h >= H - 1,
        band: Math.abs(b.y + b.h - H) < 3 && b.x <= 1 && b.x + b.w >= W - 1, on: t.y >= b.y - 1 && t.y + t.h <= b.y + b.h + 1 && t.x >= 0 && t.x + t.w <= W + 1 });
    }
    c.size.reset();
    return { out, same: flat() === first, first, now: flat() };
  });
  for (const o of r.out) h.assert(o.w === o.W && o.h === o.H && o.cover && o.band && o.on, JSON.stringify(o));
  h.assert(r.same, 'the first design is back: ' + r.first + ' / ' + r.now);
  h.assert.noErrors(page);
};

cases['the words panel names the headline and shows the new photo after Change photo; a replaced cut-out offers to remove the background, a photo does not'] = async ({ browser, base, h }) => {
  const page = await template(h, browser, base, 'shp-arches-sale');
  await page.evaluate(() => window.LEStudio.openPanel('words'));
  await page.waitForSelector('.sx-wd-photo img[src]');
  const img = () => page.evaluate(() => document.querySelector('.sx-wd-photo img').src);
  const before = await img();
  h.assert(/Headline/.test(await page.locator('#sx-panel-body').innerText()), 'the headline has its name');
  await page.evaluate(() => window.LEStudio.scene.select(['photo']));
  await replace(page, 1);
  h.assert(/had no background[\s\S]*Remove background/.test(await toast(page)), await toast(page));
  await page.waitForFunction((s) => document.querySelector('.sx-wd-photo img').src !== s, before, { timeout: 5000 });
  await replace(page, 2);
  h.assert(!/Remove background/.test(await toast(page)), 'no offer for an ordinary photo');
  h.assert.noErrors(page);
};

cases['Edit photo says Cropped after a 1:1 crop, also after a reload; Undo says Not cropped'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addPhoto(page);
  const say = async () => { await page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers()[0].id]); c.openPanel('photo'); }); await page.waitForTimeout(500); return page.locator('#sx-panel-body').innerText(); };
  h.assert(/Not cropped/.test(await say()), 'as it came');
  await page.evaluate(() => { const c = window.LEStudio; c.scene.select([c.scene.layers()[0].id]); c.cmd('ratio:1'); });
  h.assert(!/Not cropped/.test(await say()), 'after the crop');
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert(/Not cropped/.test(await say()), 'after Undo');
  await page.evaluate(() => window.LEStudio.scene.redo());
  await page.evaluate(() => window.LEStudio.saveNow());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.S.project && window.LEStudio.scene.layers().length, null, { timeout: 15000 });
  h.assert(!/Not cropped/.test(await say()), 'after a reload');
  h.assert.noErrors(page);
};

cases['Expert names what is selected; a phone on its side shows Redo and nothing leaves the bar'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.addLayers(page, [{ type: 'shape', shape: 'rectangle', x: 100, y: 100, w: 300, h: 300, fill: '#ff0000' }]);
  await page.locator('.sx-mode button', { hasText: 'Expert' }).click();
  await page.waitForSelector('.xp-dev .xp-design, .xp-design', { timeout: 20000 });
  const t = await page.evaluate(() => { const e = document.querySelector('.xp-insp-ic'); return e.parentNode.innerText; });
  h.assert(/Shape/.test(t), 'heading: ' + JSON.stringify(t));
  const p2 = await h.newDesign(browser, base, 'phoneland', 'Instagram post');
  const r = await p2.evaluate(() => { const b = document.querySelector('#sx-head .sx-redo').getBoundingClientRect(); return { w: b.width, h: b.height, over: document.querySelector('#sx-head').scrollWidth - innerWidth }; });
  h.assert(r.w > 0 && r.h >= 44 && r.over <= 0, JSON.stringify(r));
};

cases['a full-page photo keeps its subject in a banner: the watch and the couple are there, words are not on them, the words panel shows one photo, a new photo covers the page, the first size is back'] = async ({ browser, base, h }) => {
  /* the share of the subject on the page, and the most a word lies on it, over all pieces of the photo */
  const look = (page) => page.evaluate(() => {
    const c = window.LEStudio, L = c.scene.layers(), p = L.find((l) => l.id === 'photo'), m = LE.resize.look(c.S.mem[p.src].canvas), s = window.__sub;
    let n = 0, all = 0; const pts = [];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.on[y * s.w + x]) { all++; const X = ((s.X + x + 0.5) / m.w - p.crop.x) / p.crop.w, Y = ((s.Y + y + 0.5) / m.h - p.crop.y) / p.crop.h; if (X >= 0 && X <= 1 && Y >= 0 && Y <= 1) { n++; pts.push([p.x + X * p.w, p.y + Y * p.h]); } }
    const words = L.filter((l) => l.type === 'text').map((t) => { const b = { x0: t.x, y0: t.y, x1: t.x + t.w, y1: t.y + t.h }; return pts.filter((q) => q[0] > b.x0 && q[0] < b.x1 && q[1] > b.y0 && q[1] < b.y1).length; });
    return { kept: n / all, on: Math.max(...words) / Math.max(1, n), n: L.length, sides: c.sidesOf(L, p).length };
  });
  const flat = () => JSON.stringify(window.LEStudio.scene.layers().map((l) => [l.id, l.x, l.y, l.w, l.h, l.size, l.crop]));
  for (const [name, W, H] of [['cp-arc-watch', 1584, 396], ['pp-engagement', 1584, 396], ['cp-power-dressing', 1920, 1080]]) {
    const page = await template(h, browser, base, name);
    await h.need(page, 'resize');
    const first = await page.evaluate(flat);
    await page.evaluate(([W, H]) => { const c = window.LEStudio, p = c.scene.layers().find((l) => l.id === 'photo'); window.__sub = LE.resize.subject(LE.resize.look(c.S.mem[p.src].canvas), p.crop); c.size.apply(W, H, 'x'); }, [W, H]);
    const r = await look(page);
    h.assert(r.kept > 0.6 && r.on < 0.05, name + ' ' + JSON.stringify(r));
    if (name === 'cp-power-dressing') {
      h.assert(r.sides > 0, 'its wall goes on: ' + JSON.stringify(r));
      h.assert(await page.evaluate(() => { window.LEStudio.openPanel('words'); return new Promise((ok) => setTimeout(() => ok(document.querySelectorAll('.sx-wd-photo').length), 800)); }) === 1, 'one photo in the words panel');
      const n = await page.evaluate(() => window.LEStudio.scene.layers().length);
      await page.evaluate(() => window.LEStudio.scene.select(['photo']));
      await replace(page, 1);
      const p = await page.evaluate(() => { const c = window.LEStudio, L = c.scene.layers(), q = L.find((l) => l.id === 'photo'); return { x: q.x, w: q.w, h: q.h, n: L.length }; });
      h.assert(p.x === 0 && p.w === W && p.h === H && p.n === n - r.sides, 'the new photo covers the page: ' + JSON.stringify(p));
      await page.evaluate(() => window.LEStudio.scene.undo());
      h.assert((await look(page)).sides === r.sides, 'one Undo');
    }
    await page.evaluate(() => window.LEStudio.size.reset());
    h.assert(await page.evaluate(flat) === first, name + ': the first design is back');
    h.assert.noErrors(page);
  }
};

cases['on a slow line a size pressed right away still resizes, once: one undo step, no error'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await page.evaluate(() => { window.LE_LOAD_NO_WARM = true; });
  let asked = 0, go; const held = new Promise((r) => { go = r; });
  await page.route('**/le-resize.js*', async (r) => { asked++; await held; await r.continue(); });
  h.assert(await page.evaluate(() => !window.LE.resize), 'the module is not there at the start');
  await h.addPhoto(page);
  await page.evaluate(() => { const c = window.LEStudio; c.scene.add({ type: 'text', name: 'Title', text: 'Summer sale', x: 80, y: 80, w: 800, h: 120, size: 90, color: '#ffffff' }); c.openPanel('design', { tab: 'sizes' }); });
  const size = () => page.evaluate(() => { const d = window.LEStudio.doc(); return d.width + 'x' + d.height; });
  const steps = () => page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  const was = await size(), n = await steps();
  const press = page.locator('.rc-item[data-size]:not(.is-same)').first();
  await press.waitFor();
  await press.click();
  await press.click();   /* and again, as people do */
  await page.waitForTimeout(900);
  h.assert(asked === 1 && await size() === was, 'it waits: ' + asked + ' ' + await size());
  h.assert(/Getting the new size ready/.test(await toast(page)), 'and says so: ' + await toast(page));
  go();
  await page.waitForFunction((w) => { const d = window.LEStudio.doc(); return d.width + 'x' + d.height !== w; }, was, { timeout: 10000 });
  await page.waitForTimeout(400);
  h.assert(await steps() === n + 1, 'one undo step: ' + n + ' to ' + await steps());
  h.assert(/Resized to/.test(await toast(page)), await toast(page));
  await page.evaluate(() => window.LEStudio.scene.undo());
  h.assert(await size() === was, 'undone: ' + await size());
  h.assert.noErrors(page);
};

module.exports = cases;
