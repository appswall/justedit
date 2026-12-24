'use strict';
/* The pet race (assets/js/le-phone-gate.js, docs/LOADING.md "Phones: the basic edits first") shows while an editor first
   loads on a phone, and never again after that. Owner, 19 December 2026: "Sometimes like in the selection of the expert
   mode photo looks, the pets load again, try to see if we can avoid that."

   What used to put it back, each a case here: any later load of the page before the offline worker serves it (the Expert
   link, a reload, the first minutes of a first visit, a private tab), the reload a new version makes, a studio opened after
   another one, and a file that failed on a later visit. Downloads are slowed in every case, so a load that asks the network
   takes long enough for a race to show if one were coming. */
const cases = {};

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
const DESKTOP = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };
const SLOW = 150;   /* ms added to every script and style */

/* One browser profile (its storage is kept from page to page, as on a real phone) with the gate on.
   o.long: the wait before a studio opened after another one shows the race (LE_GATE_LONG_MS).
   Every race that is put on a page is counted in the profile, across pages: `races`. */
async function profile(browser, o) {
  o = o || {};
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, o.device || PHONE));
  ctx.races = [];
  ctx.cues = [];
  await ctx.exposeBinding('__race', (src, what) => { (what === 'cue' ? ctx.cues : ctx.races).push(src.page.url()); });
  await ctx.addInitScript((x) => {
    if (x.gate) window.LE_PHONE_GATE = true;
    if (x.long != null) window.LE_GATE_LONG_MS = x.long;
    window.LE_LOAD_NO_WARM = true;
    try { localStorage.setItem('le-theme', 'light'); localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-studio-coach', '"done"'); } catch (e) { /* storage blocked */ }
    window.__held = 0;
    new MutationObserver((r) => r.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.id === 'le-gate') window.__race('race');
      if (n.id === 'le-gate-cue') window.__race('cue');
    }))).observe(document, { childList: true, subtree: true });
    /* The page under a race cannot be used (inert). Sampled every frame, so a short hold is seen too. */
    (function look() { if (document.body && document.body.inert) window.__held++; requestAnimationFrame(look); })();
    /* A page the offline worker serves (the real worker is blocked here): asked for with sessionStorage, so it can be
       switched on for the next load of the same tab. */
    let controlled = false;
    try { controlled = sessionStorage.getItem('test-controlled') === '1'; } catch (e) { /* storage blocked */ }
    if (controlled) {
      const never = () => new Promise(() => {});
      const sw = { controller: { state: 'activated', postMessage() {} }, ready: never(), register: never, getRegistration: () => Promise.resolve(undefined), getRegistrations: () => Promise.resolve([]), addEventListener() {}, removeEventListener() {} };
      Object.defineProperty(Navigator.prototype, 'serviceWorker', { get: () => sw, configurable: true });
    }
    if (x.noStorage) {
      const no = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
      ['getItem', 'setItem', 'removeItem'].forEach((k) => { Storage.prototype[k] = no; });
    }
  }, { gate: o.gate !== false, long: o.long, noStorage: !!o.noStorage });
  return ctx;
}
async function tab(ctx, o) {
  o = o || {};
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(30000);
  const delay = o.delay == null ? SLOW : o.delay;
  /* The loader itself is small and asked for first, in the head; everything else is slowed. */
  await page.route(/\.(js|css)(\?.*)?$/, async (r) => {
    const u = r.request().url();
    if (o.fail && o.fail.test(u)) { r.abort().catch(() => {}); return; }
    if (delay && !/le-phone-gate\.js/.test(u)) await new Promise((ok) => setTimeout(ok, delay));
    r.continue().catch(() => {});
  });
  return page;
}
const gateState = (page) => page.evaluate(() => (window.LE && window.LE.phoneGate ? window.LE.phoneGate.state() : null));
const waitGate = (page) => page.waitForFunction(() => window.LE && window.LE.phoneGate && window.LE.phoneGate.state().phase !== 'loading', null, { timeout: 90000 });
async function go(page, base, url) {
  await page.goto(base + url, { waitUntil: 'commit' });
  await waitGate(page);
  return gateState(page);
}
async function openPhoto(page) {
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.newFromPhoto);
  await page.evaluate(async () => {
    const r = await fetch('/assets/photos/collage/arch-02.jpg');
    const b = await r.blob();
    await window.LEStudio.newFromPhoto(new File([b], 'arch.jpg', { type: 'image/jpeg' }));
    const S = window.LEStudio, l = S.scene.layers().filter((x) => x.type === 'image')[0];
    S.scene.select([l.id]);
  });
}
const lookEntries = (page) => page.evaluate(() => {
  const l = window.LEStudio.scene.layers().filter((x) => x.type === 'image')[0];
  return ((l && l.fx) || []).filter((e) => /^look\./.test(e.id)).length;
});

cases['phone, Design Studio: the race shows on the first load only. The Expert link, a photo look and a reload bring no second one'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser);
  const page = await tab(ctx);
  const first = await go(page, base, '/studio/');
  h.assert(first.shown && ctx.races.length === 1, 'the first load shows the race once: ' + JSON.stringify(ctx.races));
  h.assert(await page.evaluate(() => window.__held > 0), 'and holds editing while it does');
  await page.waitForFunction(() => !document.getElementById('le-gate'));

  /* Opening Expert mode on a phone is a link (the home page, the Expert pages, search): the studio loads again. */
  const again = await go(page, base, '/studio/?mode=expert&tab=develop');
  h.assert.equal(again.phase, 'done', 'the basic set still comes: ' + JSON.stringify(again));
  h.assert(!again.shown, 'no race on the Expert link: ' + JSON.stringify(again));
  h.assert.equal(ctx.races.length, 1, 'still one race in all: ' + JSON.stringify(ctx.races));
  h.assert.equal(await page.evaluate(() => window.__held), 0, 'and the editor was never held');
  h.assert.equal(again.failed.join(','), '', 'nothing failed');
  const missing = await page.evaluate(() => ['photo', 'lookslib', 'looks', 'export'].filter((id) => !window.LE.modules.loaded(id)));
  h.assert.equal(missing.join(','), '', 'the basic set ran in the background');

  /* A photo look: its files are asked for when the panel opens (slowed here), with the panel's own wait, not the race. */
  await openPhoto(page);
  await h.openPanel(page, 'filters');
  await page.waitForSelector('#sx-panel-body .lk-card');
  await page.locator('#sx-panel-body .lk-card').first().click();
  await page.waitForFunction(() => { const l = window.LEStudio.scene.layers().filter((x) => x.type === 'image')[0]; return ((l && l.fx) || []).some((e) => /^look\./.test(e.id)); }, null, { timeout: 60000 });
  h.assert(await lookEntries(page) > 0, 'the look is on the photo');
  h.assert.equal(ctx.races.length, 1, 'no race for the look: ' + JSON.stringify(ctx.races));

  await page.reload({ waitUntil: 'commit' });
  await waitGate(page);
  h.assert(!(await gateState(page)).shown && ctx.races.length === 1, 'no race on a reload: ' + JSON.stringify(ctx.races));
  h.assert.equal(await page.evaluate(() => window.__held), 0, 'the reloaded editor was never held');
  h.assert.noErrors(page);
  await ctx.close();
};

cases['phone, recipe studio: an Expert look brings no second race, and neither does the reload a new version makes'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser);
  const page = await tab(ctx);
  const first = await go(page, base, '/recipes/studio/');
  h.assert(first.shown && ctx.races.length === 1, 'the first load shows the race once: ' + JSON.stringify(ctx.races));
  await page.waitForFunction(() => !document.getElementById('le-gate'));

  await page.locator('#rx-samples .rx-sample').first().tap();
  await page.waitForSelector('#rx-compare.is-ready', { timeout: 30000 });
  await page.locator('#rx-groups button[data-group="expert"]').tap();
  const tile = page.locator('#rx-looks .rx-tile:not(.is-none)').first();
  await tile.waitFor();
  await tile.tap();
  await page.waitForFunction(() => /^#x-|^#pro-/.test(location.hash), null, { timeout: 60000 });
  await page.waitForFunction(() => !document.getElementById('rx-stage').classList.contains('is-busy'), null, { timeout: 60000 });
  h.assert.equal(ctx.races.length, 1, 'no race for the Expert look: ' + JSON.stringify(ctx.races));
  h.assert.equal(await page.evaluate(() => document.body.inert), false, 'the studio is usable');

  /* A new version takes over a page with nothing unsaved by reloading it (le-pwa.js). The page is then served by the
     offline worker, and files the old version fetched on use are not kept yet. */
  await page.evaluate(() => sessionStorage.setItem('test-controlled', '1'));
  await page.reload({ waitUntil: 'commit' });
  await waitGate(page);
  const st = await gateState(page);
  h.assert(st.controlled, 'the reloaded page counts as served by the worker');
  h.assert(!st.shown && ctx.races.length === 1, 'no race after the update reload: ' + JSON.stringify(st));
  h.assert.equal(await page.evaluate(() => window.__held), 0, 'and the studio was never held');
  h.assert.noErrors(page);
  await ctx.close();
};

cases['phone, a later visit that has to ask the network: a small cue that takes no taps, never the race'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser);
  const page = await tab(ctx);
  await go(page, base, '/studio/');
  h.assert.equal(ctx.races.length, 1, 'the first load');
  /* The second load, slower still. */
  const p2 = await tab(ctx, { delay: 400 });
  await p2.goto(base + '/studio/', { waitUntil: 'commit' });
  await p2.waitForSelector('#le-gate-cue', { timeout: 30000 });
  const cue = await p2.evaluate(() => {
    const c = document.getElementById('le-gate-cue'), r = c.getBoundingClientRect(), cs = getComputedStyle(c);
    return { h: r.height, w: r.width, taps: cs.pointerEvents, role: c.getAttribute('role'), text: c.textContent, inert: !!document.body.inert, race: !!document.getElementById('le-gate') };
  });
  h.assert(cue.h <= 8 && cue.taps === 'none', 'a thin bar that takes no taps: ' + JSON.stringify(cue));
  h.assert(cue.role === 'status' && /ready/i.test(cue.text) && !/—/.test(cue.text), 'it says what it is to a screen reader: ' + JSON.stringify(cue));
  h.assert(!cue.inert && !cue.race, 'the editor stays usable and there is no race');
  await waitGate(p2);
  await p2.waitForFunction(() => !document.getElementById('le-gate-cue'), null, { timeout: 5000 });
  h.assert.equal(ctx.races.length, 1, 'one race in all: ' + JSON.stringify(ctx.races));
  h.assert.equal(await p2.evaluate(() => window.__held), 0, 'never held');
  await ctx.close();
};

cases['phone, a later visit: a file of the basic set that fails does not put the race back, and its tool asks again when opened'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser);
  const page = await tab(ctx, { delay: 0 });
  await go(page, base, '/studio/');
  await page.close();
  const p2 = await tab(ctx, { delay: 0, fail: /le-studio-photo\.js/ });
  const st = await go(p2, base, '/studio/');
  h.assert.equal(st.phase, 'done', 'editing is open: ' + JSON.stringify(st));
  h.assert(st.failed.indexOf('photo editing') >= 0 || st.failed.indexOf('photo') >= 0, 'the missing file is noted: ' + st.failed.join(','));
  h.assert(!st.shown && ctx.races.length === (st.seen ? 1 : 0) && !(await p2.evaluate(() => !!document.getElementById('le-gate'))), 'no race and no error screen: ' + JSON.stringify(ctx.races));
  h.assert.equal(await p2.evaluate(() => window.__held), 0, 'never held');
  h.assert.equal(await p2.evaluate(() => window.LE.modules.state('photo')), 'error', 'the module is left for its tool to ask for again');
  await ctx.close();
};

cases['phone, a second studio after the first: no race when its own files are in soon, the race when it is a long first download'] = async ({ browser, base, h }) => {
  /* In soon: the shared files are on the device already. */
  const quick = await profile(browser, { long: 20000 });
  const a = await tab(quick, { delay: 0 });
  await go(a, base, '/studio/');
  h.assert.equal(quick.races.length, 1, 'the Design Studio first');
  const st = await go(a, base, '/recipes/studio/#x-teal-orange');
  h.assert(!st.shown && quick.races.length === 1, 'the recipe studio opens with no race: ' + JSON.stringify(st));
  h.assert.equal(await a.evaluate(() => window.__held), 0, 'and is never held');
  await quick.close();

  /* A long first download of the second studio is still a first load: the race, as before. */
  const slow = await profile(browser, { long: 300 });
  const b = await tab(slow, { delay: 0 });
  await go(b, base, '/studio/');
  await b.close();
  const c = await tab(slow, { delay: 500 });
  const s2 = await go(c, base, '/pdf-studio/');
  h.assert(s2.shown && slow.races.length === 2, 'the PDF Studio\'s long first download shows it: ' + JSON.stringify(s2));
  h.assert(await c.evaluate(() => window.__held > 0), 'and holds editing until the reader is in');
  /* ...and only that once. */
  const s3 = await go(c, base, '/pdf-studio/');
  h.assert(!s3.shown && slow.races.length === 2, 'not on the next load: ' + JSON.stringify(slow.races));
  await slow.close();
};

cases['phone with storage blocked: every load is a first load, as before, with no errors'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser, { noStorage: true });
  const page = await tab(ctx, { delay: 60 });
  const st = await go(page, base, '/recipes/studio/');
  h.assert.equal(st.phase, 'done', 'the gate finishes: ' + JSON.stringify(st));
  h.assert(st.shown && ctx.races.length === 1, 'the race shows');
  h.assert(!page.errors.some((e) => /le-phone-gate|phoneGate/.test(e)), 'the gate throws nothing: ' + page.errors.join(' | '));
  await ctx.close();
};

cases['desktop: Expert mode and a photo look with slow downloads never show the race'] = async ({ browser, base, h }) => {
  const ctx = await profile(browser, { device: DESKTOP, gate: false });
  const page = await tab(ctx, { delay: 60 });
  const asked = [];
  page.on('request', (r) => { if (/le-phone-gate\.js/.test(r.url())) asked.push(r.url()); });
  await page.goto(base + '/studio/', { waitUntil: 'load' });
  await openPhoto(page);
  await page.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
  await page.click('[data-cmd="mode:expert"]');
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active(), null, { timeout: 60000 });
  /* The looks join the develop panel once their file and the effect renderer are in (asked for here as the idle warm-up
     would; both downloads are slowed). */
  await page.evaluate(() => { window.LE.modules.need('lookslib').catch(() => {}); if (window.LE.fxBoot) window.LE.fxBoot.load(); });
  await page.waitForFunction(() => window.LE.expert.defs().some((d) => /^looks-/.test(d.id)), null, { timeout: 60000 });
  /* (the panel takes a late registration in on the next change of the document: the photo is picked again) */
  await page.evaluate(() => { const S = window.LEStudio, l = S.scene.layers().filter((x) => x.type === 'image')[0]; S.scene.select([]); S.scene.select([l.id]); });
  await page.waitForSelector('#xp-right .xp-cat[data-cat="x-looks"]', { timeout: 60000 });
  await page.click('#xp-right .xp-cat[data-cat="x-looks"]');
  const look = page.locator('#xp-right .xp-page:not([hidden]) .xp-action:visible').first();
  await look.waitFor({ timeout: 30000 });
  await look.click();
  await page.waitForFunction(() => { const l = window.LEStudio.scene.layers().filter((x) => x.type === 'image')[0]; return ((l && l.fx) || []).some((e) => /^look\./.test(e.id)); }, null, { timeout: 60000 });
  h.assert(await lookEntries(page) > 0, 'the look is on the photo');
  h.assert.equal(ctx.races.length + ctx.cues.length, 0, 'no race and no cue on a desktop');
  h.assert.equal(asked.length, 0, 'the loader file is never asked for');
  h.assert(!(await page.evaluate(() => !!(window.LE && window.LE.phoneGate))), 'and never runs');
  await ctx.close();
};

module.exports = cases;
