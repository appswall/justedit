'use strict';
/* How a new version reaches a device (docs/LOADING.md, "Updates"): only changed files are downloaded, a download that was
   cut off goes on where it stopped, a full device keeps room for the person's work, and pages opened before stay offline.
   Each case runs its own server, which counts what the worker asks for and can answer slowly, wrongly or not at all. */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const build = require('../scripts/build.js');

const ROOT = build.ROOT;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const fileOf = (u) => u.slice(1);

/* state.source: a worker text to serve as it is; with state.commit, files that have left the site since that release still
   answer while it is served, and are gone (404) once state.source is null, as on the site. state.over: { path: Buffer } bytes the server sends instead of the file;
   state.sums: what the build says they are. state.gone: paths that answer 404. state.stopAfter: files served before the
   server stops answering. state.wait: ms before each answer. state.log: every path asked for. */
function fromCommit(commit, p) {
  try { return execFileSync('git', ['show', commit + ':' + fileOf(p.endsWith('/') ? p + 'index.html' : p)], { cwd: ROOT, maxBuffer: 64 * 1048576, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return null; }
}
function serve() {
  const state = { version: 'up-1', source: null, over: {}, sums: {}, gone: {}, stopAfter: Infinity, wait: 0, log: [] };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/sw.js') { res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' }); res.end(state.source || build.swSource({ version: state.version, sums: state.sums })); return; }
      if (state.log.length >= state.stopAfter) { res.destroy(); return; }
      state.log.push(p);
      const send = (code, buf) => setTimeout(() => { res.writeHead(code, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || (p.endsWith('/') ? TYPES['.html'] : 'application/octet-stream'), 'Cache-Control': 'no-store' }); res.end(buf); }, state.wait);
      if (state.gone[p]) { send(404, 'Not found'); return; }
      if (state.over[p]) { send(200, state.over[p]); return; }
      const file = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p);
      if (!file.startsWith(ROOT)) { send(403, ''); return; }
      fs.readFile(file, (err, buf) => { const old = err && state.source && state.commit ? fromCommit(state.commit, p) : null; if (err && !old) send(404, 'Not found'); else send(200, old || buf); });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, state, base: 'http://127.0.0.1:' + server.address().port }));
  });
}
async function device(browser, viewport) {
  const ctx = await browser.newContext({ serviceWorkers: 'allow', colorScheme: 'light', viewport: viewport || { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    window.LE_SW_NOW = true;
    window.LE_LOAD_NO_WARM = true;
    try { localStorage.setItem('le-photo-setup', '"seen"'); localStorage.setItem('le-makers-mode', '{"*":"full"}'); } catch (e) { /* storage blocked */ }
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'le-installed') localStorage.setItem('t-installed', JSON.stringify(Object.assign({}, e.data, { failed: e.data.failed.length })));
    });
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  return { ctx, page };
}
async function until(page, fn, ms, msg, arg) {
  const end = Date.now() + ms;
  for (;;) {
    if (await page.evaluate(fn, arg).catch(() => false)) return;
    if (Date.now() > end) throw new Error('Timed out: ' + msg);
    await new Promise((r) => setTimeout(r, 300));
  }
}
/* The one version on the device, and the page is served by it. */
const settled = (page, v, ms) => until(page, async (name) => {
  const ks = (await caches.keys()).filter((k) => k.indexOf('le-app-') === 0);
  return navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated' && ks.length === 1 && ks[0] === name;
}, ms || 120000, 'version ' + v + ' in use, alone', 'le-app-' + v);
const look = (page) => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())).catch(() => {});
const installed = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('t-installed') || 'null'));
const paths = (page, v) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).map((r) => new URL(r.url).pathname), 'le-app-' + v);
const text = (page, u) => page.evaluate((x) => fetch(x).then((r) => r.text()), u);
/* The release people have now: the last committed worker. */
function released() {
  const src = execFileSync('git', ['show', 'HEAD:sw.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1048576, stdio: ['ignore', 'pipe', 'ignore'] });
  const commit = execFileSync('git', ['log', '-1', '--format=%H', '--', 'sw.js'], { cwd: ROOT, encoding: 'utf8' }).trim();
  return { src, commit, version: /\}\)\("([^"]+)",/.exec(src)[1] };
}
/* A design with a photo, saved as the studio saves it, and read back from the device (after a reload, never from memory). */
const saveDesign = (page, id, mb) => page.evaluate(async ([i, size]) => {
  const buf = new Uint8Array(size * 1048576);
  for (let k = 0; k < buf.length; k += 65536) crypto.getRandomValues(buf.subarray(k, Math.min(buf.length, k + 65536)));
  const a = await LE.project.putAsset({ blob: new Blob([buf], { type: 'image/png' }), name: 'p.png', type: 'image/png', w: 100, h: 100 });
  localStorage.setItem('t-asset-' + i, a.id);
  await LE.project.save({ id: i, name: 'Kept ' + i, w: 100, h: 100, assets: { [a.id]: a }, layers: [], pages: [{ w: 100, h: 100, layers: [] }] });
}, [id, mb]);
const hasDesign = (page, id, mb) => page.evaluate(async ([i, size]) => {
  const d = await LE.project.open(i);
  const b = await LE.project.getAsset(localStorage.getItem('t-asset-' + i));
  return !!d && d.name === 'Kept ' + i && !!b && b.size === size * 1048576;
}, [id, mb]);

const cases = {};

cases['an update downloads only the files that changed, and a file whose bytes are not the built ones is asked for again'] = async ({ browser, h }) => {
  const { server, state, base } = await serve();
  const { ctx, page } = await device(browser);
  const CSS = '/assets/css/home.css', ODD = '/assets/css/tools.css', LOST = '/assets/js/le-studio.js';
  try {
    const all = build.precacheList();
    await page.goto(base + '/', { waitUntil: 'load' });
    await settled(page, 'up-1');
    await page.waitForTimeout(1500);
    /* Only the version changed: nothing is downloaded, and everything is there. */
    state.log.length = 0; state.version = 'up-2';
    await look(page);
    await settled(page, 'up-2');
    await page.waitForLoadState('load'); await page.waitForTimeout(1500);
    h.assert.equal(state.log.filter((p) => all.includes('.' + p)).join(' '), '', 'no file of the app is asked for again');
    h.assert.equal(state.log.filter((p) => p.endsWith('/')).join(' '), '', 'and with no extra page opened before, no page either');
    let have = new Set(await paths(page, 'up-2'));
    h.assert.equal(all.filter((u) => !have.has(fileOf(u))).join(' '), '', 'every file is in the new version');
    let m = await installed(page);
    h.assert(m.version === 'up-2' && m.fetched === 0 && m.reused === all.length, 'the worker says so: ' + JSON.stringify(m));
    /* One style changed, one stored file was lost, and the server still sends an old copy of a third. */
    state.over[CSS] = Buffer.from('body { --t-release: 3; }'); state.sums['.' + CSS] = build.sumOf(state.over[CSS]);
    state.over[ODD] = Buffer.from('/* an edge that is behind */'); state.sums['.' + ODD] = build.sumOf('the new tools.css');
    await page.evaluate(async (u) => (await caches.open('le-app-up-2')).delete(u), LOST);
    state.log.length = 0; state.version = 'up-3';
    await look(page);
    await settled(page, 'up-3');
    await page.waitForLoadState('load'); await page.waitForTimeout(1500);
    h.assert.equal(state.log.filter((p) => all.includes('.' + p)).sort().join(' '), [CSS, ODD, LOST].sort().join(' '), 'exactly those three are asked for');
    h.assert(/--t-release: 3/.test(await text(page, CSS)), 'the page gets the new style');
    have = new Set(await paths(page, 'up-3'));
    h.assert(all.every((u) => have.has(fileOf(u))), 'the new version is whole, the lost file included');
    /* The server has caught up: only the file that was behind is asked for. */
    state.over[ODD] = Buffer.from('the new tools.css');
    state.log.length = 0; state.version = 'up-4';
    await look(page);
    await settled(page, 'up-4');
    await page.waitForLoadState('load'); await page.waitForTimeout(1500);
    h.assert.equal(state.log.filter((p) => all.includes('.' + p)).join(' '), ODD, 'the file that was not the built one is fetched again');
    h.assert.equal(await text(page, ODD), 'the new tools.css', 'and is now right');
    h.assert(!page.errors.length, 'no page errors: ' + page.errors.join(' | '));
  } finally { await ctx.close(); server.close(); }
};

cases['from the released version: an update cut off halfway leaves the old one working offline, then goes on where it stopped; designs stay'] = async ({ browser, h }) => {
  const { server, state, base } = await serve();
  const { ctx, page } = await device(browser);
  const old = released();
  state.source = old.src; state.commit = old.commit;
  try {
    const all = build.precacheList();
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await settled(page, old.version);
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    await saveDesign(page, 'up-design', 2);
    /* A slow line that dies after 400 files: the server stops answering, and the browser stops the worker. */
    state.source = null; state.version = 'up-9'; state.wait = 20; state.log.length = 0; state.stopAfter = 400;
    look(page);
    await until(page, async () => (await caches.has('le-app-up-9')) && (await (await caches.open('le-app-up-9')).keys()).length > 250, 60000, 'the new version is partly here');
    await until(page, async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing; }, 60000, 'the cut-off download ended');
    await ctx.setOffline(true);
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    h.assert(await page.evaluate(() => !!document.querySelector('script[src*="le-pdf-studio"]')), 'the released version is still in use, and whole');
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await page.evaluate(() => !!navigator.serviceWorker.controller), 'served by its worker');
    h.assert(await hasDesign(page, 'up-design', 2), 'offline after the cut, the design opens with its photo');
    await ctx.setOffline(false);
    /* The line is back. */
    state.stopAfter = Infinity; state.wait = 0; state.log.length = 0;
    await look(page);
    await settled(page, 'up-9');
    await until(page, async (n) => (await (await caches.open('le-app-up-9')).keys()).length >= n, 60000, 'the rest arrived', all.length);
    await ctx.setOffline(true);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await hasDesign(page, 'up-design', 2), 'the design is there in the new version, offline');
    h.assert.equal(state.log.length < all.length, true, 'files that had arrived were not downloaded again: ' + state.log.length + ' of ' + all.length);
  } finally { await ctx.close(); server.close(); }
};

/* A device with little room: the browser refuses writes past the limit (its own estimate() does not say so). */
async function quota(page, base, mb) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Storage.overrideQuotaForOrigin', mb ? { origin: base, quotaSize: mb * 1e6 } : { origin: base });
  return async () => (await cdp.send('Storage.getUsageAndQuota', { origin: base })).usage;
}

cases['a nearly full phone keeps the must-have files, leaves room for a design, and says so'] = async ({ browser, h }) => {
  const { server, state, base } = await serve();
  const { ctx, page } = await device(browser, { width: 360, height: 740 });
  try {
    const usage = await quota(page, base, 30);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await until(page, () => !!localStorage.getItem('t-installed'), 120000, 'the first download ended');
    const m = await installed(page);
    h.assert(m.short === true && m.failed > 0, 'the worker says it did not all fit: ' + JSON.stringify(m));
    h.assert(await usage() <= 24e6, 'at most 80 % of the space is used: ' + (await usage()));
    const have = await paths(page, 'up-1');
    h.assert.equal(build.CRITICAL.filter((u) => !have.includes(fileOf(u))).join(' '), '', 'every must-have file is kept');
    await until(page, () => /Partly saved for offline use/.test(document.body.innerText), 30000, 'the notice');
    const words = await page.evaluate(() => document.body.innerText);
    h.assert(words.includes('This device is low on space, so only the main parts are kept. The rest opens while you are online.') && !/Ready to use offline/.test(words), 'the notice tells the truth');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    /* Pages opened from now on do not eat the room that was left. */
    const before = await usage();
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await usage() < before + 1.5e6, 'opening other pages stores no more app files: ' + before + ' to ' + (await usage()));
    await saveDesign(page, 'full-design', 2);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await hasDesign(page, 'full-design', 2), 'a design with a 2 MB photo is saved on the device');
    /* The next version on the same device: it arrives, and the design is untouched. */
    state.version = 'up-2'; state.log.length = 0;
    await look(page);
    await settled(page, 'up-2');
    await page.waitForLoadState('load');
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await hasDesign(page, 'full-design', 2), 'and is there after an update');
  } finally { await ctx.close(); server.close(); }
};

cases['from the released version on a device it filled up: the update still arrives, and a design can be saved'] = async ({ browser, h }) => {
  const { server, state, base } = await serve();
  const d = await device(browser, { width: 360, height: 740 }), ctx = d.ctx;
  let page = d.page;
  const old = released();
  state.source = old.src; state.commit = old.commit;
  try {
    let usage = await quota(page, base, 30);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await settled(page, old.version);
    await page.waitForTimeout(1500);
    h.assert(await usage() > 27e6, 'the released version filled the space: ' + (await usage()));
    /* The next visit, with the new release on the site: the page and the worker of the first one are gone. */
    await page.close();
    page = await ctx.newPage();
    usage = await quota(page, base, 30);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.stopAllWorkers');
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    state.source = null; state.version = 'up-9';
    await look(page);
    await settled(page, 'up-9');
    await page.waitForLoadState('load');
    /* Its own files are gone now, so the rest is fetched once more, and the room is left again. */
    await until(page, async () => { const r = await (await caches.open('le-packs-v1')).match('/__packs/rest/up-9'); const n = r && await r.json(); return !!n && n.again === false; }, 90000, 'the rest was fetched after the takeover');
    h.assert(await usage() <= 24e6, 'at most 80 % of the space is used: ' + (await usage()));
    const have = await paths(page, 'up-9');
    h.assert.equal(build.CRITICAL.filter((u) => !have.includes(fileOf(u))).join(' '), '', 'every must-have file is kept');
    h.assert(have.length > 300, 'and most of the studio: ' + have.length);
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    await saveDesign(page, 'full-design', 2);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.project && window.LEStudio && LEStudio.scene, null, { timeout: 30000 });
    h.assert(await hasDesign(page, 'full-design', 2), 'a design with a 2 MB photo is saved');
  } finally { await ctx.close(); server.close(); }
};

cases['a page that was opened stays available offline through updates; one that is gone from the site is dropped quietly'] = async ({ browser, h }) => {
  const { server, state, base } = await serve();
  const { ctx, page } = await device(browser);
  const GST = '/gst-invoice-format/', GONE = '/invoice-maker/';
  const left = () => page.evaluate(async () => { const r = await (await caches.open('le-packs-v1')).match('/__packs/visited'); return r ? r.json() : null; });
  const visit = async (u) => { await page.goto(base + u, { waitUntil: 'load' }); await page.waitForTimeout(1500); };
  const old = released();
  state.source = old.src; state.commit = old.commit;
  try {
    h.assert(![GST, GONE].some((u) => build.precacheList().includes('.' + u)), 'neither page is part of the download');
    await page.goto(base + '/', { waitUntil: 'load' });
    await settled(page, old.version);
    await visit(GST); await visit(GONE); await visit('/');
    for (const v of ['up-9', 'up-10']) {
      if (v === 'up-10') state.gone[GONE] = true;
      state.source = null; state.version = v; state.log.length = 0;
      await look(page);
      await settled(page, v);
      await page.waitForLoadState('load');
      await until(page, async () => { const c = await caches.open('le-packs-v1'); return !(await c.match('/__packs/visited')); }, 60000, v + ': the visited pages were saved again');
      const have = await paths(page, v);
      h.assert(have.includes(GST), v + ' keeps the page that was opened');
      h.assert.equal(have.includes(GONE), v === 'up-9', v + ': the other page is kept until the site drops it');
      h.assert(state.log.filter((p) => p === GST).length === 1, v + ': asked for once');
    }
    await ctx.setOffline(true);
    await page.goto(base + GST, { waitUntil: 'load' });
    h.assert(!/^Offline/.test(await page.title()), 'the page opens offline: ' + await page.title());
    const missing = await page.evaluate(async () => {
      const out = [];
      for (const e of document.querySelectorAll('link[rel="stylesheet"][href], script[src]')) { const r = await fetch(e.href || e.src).catch(() => null); if (!r || !r.ok) out.push(e.href || e.src); }
      return out;
    });
    h.assert.equal(missing.join(' '), '', 'with its styles and scripts');
    /* A page that is not kept: true words, where the build writes the offline page and in the strings. */
    const LEAD = 'You are offline, and this page is not saved on this device. Everything below is saved and works without a connection.';
    h.assert(fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8').includes('data-i18n="offline.lead">' + LEAD + '<'), 'the offline page');
    h.assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/i18n/en.json'), 'utf8'))['offline.lead'], LEAD, 'the strings');
    h.assert.equal(await left(), null, 'nothing is owed any more');
    const errs = page.errors.filter((e) => !/Failed to fetch|NetworkError|Load failed/.test(e));
    h.assert(!errs.length, 'no page errors: ' + errs.join(' | '));
  } finally { await ctx.close(); server.close(); }
};

module.exports = cases;
