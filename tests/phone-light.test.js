'use strict';
/* Phones: only what is opened (docs/LOADING.md). A phone's first visit downloads the shared files and the part of the page
   it opened (for /studio/ the Design Studio, without the Expert workspace); every other part joins the first time it is
   used and then stays offline, across updates. Desktops, tablets and every device that already had the app are unchanged.
   Also: every size shown for the app is the size to download, with the space it takes behind "Space on this device".
   Worker cases run their own server so sw.js can be generated per test and a second version simulated. A phone here is a
   390 x 844 touch page with window.LE_PHONE_GATE = true (the gate is off under automation otherwise, as in phone-preload). */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const build = require('../scripts/build.js');

const ROOT = build.ROOT;
const MB = 1024 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };

/* state.source: a worker text to serve as it is (the last committed sw.js, standing in for the release before this one). */
function serveWorker() {
  const state = { version: 'light-1', source: null };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/sw.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(state.source || build.swSource({ version: state.version })); return; }
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': buf.length });
        res.end(buf);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, state, base: 'http://127.0.0.1:' + server.address().port }));
  });
}
/* gate: true (a phone), false (not one), or 'stored' (read from localStorage t-gate, so one context can be both in turn). */
async function device(browser, o) {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'allow', colorScheme: 'light' }, o.phone ? PHONE : { viewport: { width: 1440, height: 900 } }));
  await ctx.addInitScript((gate) => {
    window.LE_SW_NOW = true;
    window.LE_LOAD_NO_WARM = true;
    try {
      window.LE_PHONE_GATE = gate === 'stored' ? localStorage.getItem('t-gate') === '1' : gate;
      localStorage.setItem('le-photo-setup', '"seen"');
      if (!localStorage.getItem('le-makers-mode')) localStorage.setItem('le-makers-mode', '{"*":"full"}');
    } catch (e) { /* storage blocked */ }
  }, o.gate);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  return { ctx, page };
}
async function until(page, fn, ms, msg, arg) {
  const end = Date.now() + (ms || 15000);
  for (;;) {
    if (await page.evaluate(fn, arg).catch(() => false)) return;
    if (Date.now() > end) throw new Error('Timed out: ' + (msg || fn.toString().slice(0, 80)));
    await new Promise((r) => setTimeout(r, 400));
  }
}
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 45000 });
/* The names of what one version keeps, the note the worker reads, and whether Expert was used. */
const kept = (page, version) => page.evaluate(async (v) => {
  const name = 'le-app-' + v;
  const has = (await caches.keys()).includes(name);
  const keys = has ? (await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname) : [];
  const pk = await caches.open('le-packs-v1');
  const m = await pk.match(location.origin + '/__packs/app');
  return { keys, marker: m ? await m.json() : null, expert: !!(await pk.match(location.origin + '/__packs/expert')), caches: (await caches.keys()).filter((k) => k.indexOf('le-app-') === 0) };
}, version);
const pathOf = (u) => u.slice(1);
function lists() {
  const { parts } = build.appParts();
  const urls = (id) => parts[id].map((r) => r.u);
  const later = urls('design').filter((u) => build.LIGHT_LATER.test(u.slice(2)));
  const design = urls('design').filter((u) => later.indexOf(u) < 0);
  const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
  const laterRows = parts.design.filter((r) => later.indexOf(r.u) >= 0);
  return {
    core: urls('core'), design, pdf: urls('pdf'), tools: urls('tools'), later,
    size: {
      before: { raw: sum(build.packSizes().basic, 'raw') + sum(build.packSizes().expert, 'raw'), transfer: sum(build.packSizes().basic, 'transfer') + sum(build.packSizes().expert, 'transfer') },
      after: { raw: sum(parts.core, 'raw') + sum(parts.design, 'raw') - sum(laterRows, 'raw'), transfer: sum(parts.core, 'transfer') + sum(parts.design, 'transfer') - sum(laterRows, 'transfer') }
    }
  };
}
/* As the app writes sizes: one decimal under 10 MB. */
const fine = (n) => { n /= MB; return (n < 10 ? Math.max(0.1, Math.round(n * 10) / 10) : Math.round(n)) + ' MB'; };

const cases = {};

cases['the build names what a phone leaves for later, and every other device still gets every file'] = async ({ h }) => {
  const L = lists();
  h.assert(L.later.length > 5 && L.later.includes('./assets/js/expert/expert.js') && L.later.includes('./assets/css/expert.css'), 'the Expert workspace waits for its first use on a phone: ' + L.later.length);
  h.assert(!L.later.some((u) => /\/fx\//.test(u)) && L.design.includes('./assets/js/fx/le-fx-gl.js'), 'the effect renderer is not left for later: Filters and looks use it for the basic edits');
  const pj = build.partsJSON();
  h.assert.equal(pj.parts.design.later.count, L.later.length, 'packs.json carries the sizes of what waits');
  h.assert(pj.parts.design.later.transfer > 0 && pj.parts.design.later.raw > pj.parts.design.later.transfer, 'with a download size and a size on the device');
  h.assert.equal(pj.apps.design.transfer, pj.parts.core.transfer + pj.parts.design.transfer, 'the app sizes themselves are unchanged (a desktop installs the whole studio)');
  const src = build.swSource({ version: 't' });
  h.assert(src.includes('"later":["./assets/css/expert.css"'), 'the worker is told which files wait');
  h.assert.equal(JSON.stringify(build.precacheList()), JSON.stringify(build.precacheListFor('suite')), 'the whole list is what it was');
  /* The figures for the report: a phone's first visit to the Design Studio, before and after. */
  console.log('    phone first download, before: ' + fine(L.size.before.raw) + ' stored, ' + fine(L.size.before.transfer) + ' to download; after: ' + fine(L.size.after.raw) + ' stored, ' + fine(L.size.after.transfer) + ' to download');
  h.assert(L.size.after.transfer < L.size.before.transfer * 0.75, 'a phone opening the Design Studio downloads well under the whole editor');
};

cases['a phone opening the Design Studio keeps the shared files and the Design Studio only, and works offline'] = async ({ browser, h }) => {
  const { server, base } = await serveWorker();
  const { ctx, page } = await device(browser, { phone: true, gate: true });
  try {
    const L = lists();
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await controlled(page);
    const want = L.core.length + L.design.length;
    await until(page, async (n) => { const ks = await caches.keys(); if (!ks.includes('le-app-light-1')) return false; return (await (await caches.open('le-app-light-1')).keys()).length >= n; }, 90000, 'the phone download finished', Math.floor(want * 0.97));
    await page.waitForTimeout(2500);   /* what the page loaded before the worker was in charge is kept too */
    const k = await kept(page, 'light-1');
    h.assert(k.marker && k.marker.light === true && k.marker.keep.join() === 'design', 'the note says: a phone, keeping the Design Studio: ' + JSON.stringify(k.marker));
    h.assert.equal(k.caches.length, 1, 'one version on the device');
    ['/studio/', '/assets/js/le-studio.js', '/assets/js/fx/le-fx-gl.js', '/assets/js/app.js', '/offline.html', '/'].forEach((u) => h.assert(k.keys.includes(u), 'kept: ' + u));
    ['/pdf-studio/', '/assets/js/le-pdf-studio.js', '/assets/js/expert/expert.js', '/assets/css/expert.css'].forEach((u) => h.assert(!k.keys.includes(u), 'not downloaded yet: ' + u));
    const other = k.keys.filter((u) => L.pdf.concat(L.tools, L.later).map(pathOf).includes(u));
    h.assert(!other.length, 'no file of the PDF Studio, the tools or the Expert workspace: ' + other.slice(0, 5).join(' '));
    h.assert(k.keys.length <= want + 40 && k.keys.length < build.precacheList().length * 0.8, 'the count is the Design Studio, not the whole editor: ' + k.keys.length + ' of ' + build.precacheList().length);
    h.assert(!k.expert, 'Expert was not used');
    /* Offline: the studio opens, and every module that loads on demand comes from this device. */
    await ctx.setOffline(true);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => !!(window.LEStudio && window.LEStudio.scene), null, { timeout: 30000 });
    const mods = await page.evaluate(() => LE.modules.needAll(LE.modules.list().map((m) => m.id)).then(() => LE.modules.list().filter((m) => !m.loaded).map((m) => m.id), (e) => 'failed: ' + e.message));
    h.assert(Array.isArray(mods) && !mods.length, 'every deferred studio module loads offline: ' + JSON.stringify(mods));
    h.assert(await page.evaluate(() => !!(LE.fxBoot && LE.fxBoot.load) && LE.fxBoot.load().then(() => true, () => false)), 'the effect renderer loads offline');
    /* The PDF Studio was never opened: the offline page says so, as for a studio that is not kept. */
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    h.assert(/The PDF Studio is not kept offline on this device/.test(await page.textContent('body')), 'the PDF Studio says politely that it is not here yet');
    const errs = page.errors.filter((e) => !/Failed to fetch|NetworkError|Load failed/.test(e));
    h.assert(!errs.length, 'no page errors: ' + errs.join(' | '));
  } finally { await ctx.close(); server.close(); }
};

cases['on a phone the PDF Studio, the tools and Expert mode download the first time they are used, and stay through an update'] = async ({ browser, h }) => {
  const { server, state, base } = await serveWorker();
  const { ctx, page } = await device(browser, { phone: true, gate: true });
  try {
    const L = lists();
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await controlled(page);
    await until(page, async (n) => (await caches.keys()).includes('le-app-light-1') && (await (await caches.open('le-app-light-1')).keys()).length >= n, 90000, 'the phone download finished', Math.floor((L.core.length + L.design.length) * 0.97));
    /* Open the PDF Studio: the whole part joins, not only the files this visit asked for. */
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    await until(page, async (list) => { const c = await caches.open('le-app-light-1'); const have = (await c.keys()).map((r) => new URL(r.url).pathname); return list.every((u) => have.includes(u)); }, 60000, 'the PDF Studio part downloaded',
      L.pdf.filter((u) => !/\/assets\/data\/[\w\/-]+\.json$/.test(u)).map(pathOf));
    let k = await kept(page, 'light-1');
    h.assert.equal(k.marker.keep.join(), 'design,pdf', 'the PDF Studio is kept from now on');
    h.assert(k.marker.light === true, 'still a phone that keeps what it opens');
    h.assert(!k.keys.includes(pathOf(L.tools.filter((u) => /\.js$/.test(u))[0])), 'the tools are still not here');
    await ctx.setOffline(true);
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    h.assert(await page.evaluate(() => !/not on this device yet/i.test(document.body.textContent) && !!document.querySelector('script[src*="le-pdf-studio"]')), 'the PDF Studio opens offline after its first use');
    await ctx.setOffline(false);
    /* A file of the Expert workspace is asked for (Expert mode switched on): the rest of it follows and is remembered. */
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => !!(window.LEStudio && window.LEStudio.scene), null, { timeout: 30000 });
    await page.evaluate(() => fetch('../assets/js/expert/expert.js').then((r) => r.text()));
    await until(page, async (list) => { const have = (await (await caches.open('le-app-light-1')).keys()).map((r) => new URL(r.url).pathname); return list.every((u) => have.includes(u)); }, 30000, 'the Expert workspace downloaded', L.later.map(pathOf));
    k = await kept(page, 'light-1');
    h.assert(k.expert, 'Expert is remembered for later versions');
    /* A tool page that is part of the tools: the tools join. */
    const tool = L.tools.filter((u) => /^\.\/[\w-]+\/$/.test(u))[0];
    h.assert(tool, 'a tools page to open');
    await page.goto(base + pathOf(tool), { waitUntil: 'load' });
    await until(page, async () => { const m = await (await caches.open('le-packs-v1')).match(location.origin + '/__packs/app'); return m && (await m.json()).keep.join() === 'design,pdf,tools'; }, 20000, 'the tools are kept');
    /* The page's own copy of the choice follows the worker's. */
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.LE && LE.downloads && LE.downloads.__real, null, { timeout: 20000 });
    await page.evaluate(() => LE.downloads.ready);
    await until(page, () => LE.downloads.keep().light && LE.downloads.keep().expert && LE.downloads.keep().keep.length === 3, 10000, 'the page knows what is kept');
    /* A new version: it downloads what this phone keeps, Expert included now, and takes over by itself. */
    state.version = 'light-2';
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await until(page, async () => { const r = await navigator.serviceWorker.getRegistration(); if (r && r.waiting) r.waiting.postMessage({ type: 'le-skip-waiting' }); return (await caches.keys()).includes('le-app-light-2') && !(await caches.keys()).includes('le-app-light-1'); }, 120000, 'the new version took over');
    const v2 = await kept(page, 'light-2');
    ['/studio/', '/pdf-studio/', '/assets/js/le-pdf-studio.js', '/assets/js/expert/expert.js', '/assets/css/expert.css', pathOf(tool)].forEach((u) => h.assert(v2.keys.includes(u), 'the new version keeps ' + u));
    h.assert(v2.marker.light === true && v2.marker.keep.length === 3 && v2.expert, 'the choice survives the update: ' + JSON.stringify(v2.marker));
  } finally { await ctx.close(); server.close(); }
};

cases['an update on a phone that keeps only the Design Studio downloads only that, and takes over'] = async ({ browser, h }) => {
  const { server, state, base } = await serveWorker();
  const { ctx, page } = await device(browser, { phone: true, gate: true });
  try {
    const L = lists();
    const want = Math.floor((L.core.length + L.design.length) * 0.97);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await controlled(page);
    await until(page, async (n) => (await caches.keys()).includes('le-app-light-1') && (await (await caches.open('le-app-light-1')).keys()).length >= n, 90000, 'the phone download finished', want);
    state.version = 'light-2';
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await until(page, async (n) => (await caches.keys()).includes('le-app-light-2') && (await (await caches.open('le-app-light-2')).keys()).length >= n, 90000, 'the next version downloaded', want);
    /* Nobody is asked anything: with no unsaved work the new version takes over by itself. */
    await until(page, async () => { const ks = await caches.keys(); return ks.includes('le-app-light-2') && !ks.includes('le-app-light-1'); }, 60000, 'the new version took over by itself');
    const v2 = await kept(page, 'light-2');
    h.assert(v2.keys.includes('/studio/') && v2.keys.includes('/assets/js/le-studio.js'), 'the Design Studio is in the new version');
    ['/pdf-studio/', '/assets/js/le-pdf-studio.js', '/assets/js/expert/expert.js'].forEach((u) => h.assert(!v2.keys.includes(u), 'the update did not bring ' + u));
    h.assert(v2.keys.length < build.precacheList().length * 0.8, 'the update is the Design Studio, not the whole editor: ' + v2.keys.length);
    await ctx.setOffline(true);
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await page.waitForFunction(() => !!(window.LEStudio && window.LEStudio.scene), null, { timeout: 30000 });
  } finally { await ctx.close(); server.close(); }
};

cases['a desktop, and a touch tablet, still download the whole editor on the first visit'] = async ({ browser, h }) => {
  const { server, base } = await serveWorker();
  const all = build.precacheList();
  try {
    for (const o of [{ phone: false, gate: undefined, name: 'desktop' }, { phone: true, gate: false, name: 'not a phone by the gate' }]) {
      const { ctx, page } = await device(browser, o);
      try {
        await page.goto(base + '/studio/', { waitUntil: 'load' });
        await controlled(page);
        await until(page, async (n) => (await caches.keys()).includes('le-app-light-1') && (await (await caches.open('le-app-light-1')).keys()).length >= n, 120000, o.name + ': the whole editor downloaded', Math.floor(all.length * 0.97));
        const k = await kept(page, 'light-1');
        h.assert(!k.marker, o.name + ': no note is left: ' + JSON.stringify(k.marker));
        ['/studio/', '/pdf-studio/', '/assets/js/le-pdf-studio.js', '/assets/js/expert/expert.js', '/assets/css/expert.css'].forEach((u) => h.assert(k.keys.includes(u), o.name + ' keeps ' + u));
      } finally { await ctx.close(); }
    }
  } finally { server.close(); }
};

cases['a phone that had the app before this release keeps everything, and the new worker takes over from the previous one'] = async ({ browser, h }) => {
  /* The last committed worker stands in for the release people have now. */
  let previous = '';
  try { previous = execFileSync('git', ['show', 'HEAD:sw.js'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * MB, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { /* not a git checkout */ }
  if (!previous) { console.log('skip: no committed sw.js to stand in for the previous release'); return; }
  const old = (/var CACHE = 'le-app-' \+ VERSION;/.test(previous) && /\}\)\("([^"]+)",/.exec(previous) || [])[1];
  h.assert(old, 'the previous worker names its version');
  const { server, state, base } = await serveWorker();
  state.source = previous;
  const { ctx, page } = await device(browser, { phone: true, gate: 'stored' });
  try {
    /* Before this release there was no phone note: the first visit kept the whole editor. */
    await page.goto(base + '/studio/', { waitUntil: 'load' });
    await controlled(page);
    await until(page, async (v) => { const ks = await caches.keys(); return ks.includes('le-app-' + v) && (await (await caches.open('le-app-' + v)).keys()).length > 400; }, 120000, 'the previous release installed', old);
    await until(page, async (v) => (await (await caches.open('le-app-' + v)).keys()).some((r) => /\/pdf-studio\/$/.test(r.url)), 60000, 'the previous release kept the PDF Studio', old);
    /* The release with this change arrives, and the phone is now recognised as one. */
    await page.evaluate(() => localStorage.setItem('t-gate', '1'));
    state.source = null;
    state.version = 'light-9';
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await until(page, async () => { const ks = await caches.keys(); return ks.includes('le-app-light-9') && ks.filter((k) => k.indexOf('le-app-') === 0).length === 1; }, 150000, 'the new release took over by itself');
    const k = await kept(page, 'light-9');
    h.assert(!k.marker, 'no note is written for a device that already had the app: ' + JSON.stringify(k.marker));
    ['/studio/', '/pdf-studio/', '/assets/js/le-pdf-studio.js', '/assets/js/expert/expert.js'].forEach((u) => h.assert(k.keys.includes(u), 'still kept after the update: ' + u));
    h.assert(k.keys.length >= build.precacheList().length * 0.97, 'the whole editor, as before: ' + k.keys.length);
    await ctx.setOffline(true);
    await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
    h.assert(await page.evaluate(() => !/not on this device yet/i.test(document.body.textContent)), 'the PDF Studio still opens offline');
  } finally { await ctx.close(); server.close(); }
};

/* ---- Sizes: the download first, the space behind a disclosure ---- */
async function ready(page) {
  await page.waitForFunction(() => window.LEPwa && window.LE && LE.downloads && LE.downloads.__real, null, { timeout: 15000 });
  await page.evaluate(() => LE.downloads.ready);
}
function fakePrompt(page) {
  return page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => Promise.resolve();
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
  });
}
/* A phone that keeps what it opens, without a worker: the note is where the worker would read it. */
async function lightPhone(h, browser, base, url) {
  const page = await h.open(browser, base, url, 'phone');
  await page.evaluate(async () => {
    const c = await caches.open('le-packs-v1');
    await c.put(location.origin + '/__packs/app', new Response(JSON.stringify({ app: null, keep: ['design'], light: true, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  await ready(page);
  await page.waitForFunction(() => LE.downloads.keep().light);
  return page;
}

cases['the install chooser shows the size to download, with the space on the device behind a disclosure'] = async ({ browser, base, h }) => {
  const pk = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/packs.json'), 'utf8'));
  h.assert(pk.parts.design.later && pk.parts.design.later.count > 0, 'packs.json is stale: run node scripts/build.js');
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    await ready(page);
    await fakePrompt(page);
    await page.evaluate(() => LEPwa.install());
    await page.waitForSelector('dialog.lp-choose[open]');
    await page.waitForFunction(() => /MB/.test(document.querySelector('[data-lp-size="pdf"]').textContent));
    const rows = await page.$$eval('dialog.lp-choose .lp-app-mb', (l) => l.map((x) => x.textContent));
    h.assert(rows.length === 3 && rows.every((t) => /^About [\d.]+ MB to download · /.test(t)), vp + ': the size to download for each choice: ' + rows.join(' | '));
    h.assert(rows[0].includes('About ' + fine(pk.apps.suite.transfer) + ' to download') && rows[1].includes(fine(pk.apps.design.transfer)) && rows[2].includes(fine(pk.apps.pdf.transfer)), vp + ': the figures are the packs.json download sizes: ' + rows.join(' | '));
    h.assert(!rows.some((t) => t.includes(fine(pk.apps.suite.raw))), vp + ': the stored size is not the first figure');
    /* The disclosure: closed, labelled, 44 px, and it follows the choice. */
    const d = page.locator('dialog.lp-choose details.ld-space');
    h.assert.equal(await d.count(), 1, vp + ': one disclosure');
    h.assert(!(await d.evaluate((x) => x.open)), vp + ': closed until asked for');
    h.assert.equal((await d.locator('summary').textContent()).trim(), 'Space on this device');
    h.assert((await d.locator('summary').boundingBox()).height >= 44, vp + ': a 44 px target');
    await d.locator('summary').click();
    let t = await d.textContent();
    h.assert(t.includes('About ' + fine(pk.apps.suite.raw) + ' once it is saved here'), vp + ': the stored size of the whole app: ' + t);
    ['Shared app files', 'Design Studio', 'PDF Studio', 'Tools and pages'].forEach((w) => h.assert(t.includes(w), vp + ': the breakdown names ' + w));
    h.assert(t.includes(fine(pk.parts.core.raw)) && t.includes(fine(pk.parts.tools.raw)), vp + ': with the size of each part');
    await page.locator('dialog.lp-choose label[data-lp-app="pdf"]').click();
    await page.waitForFunction(() => !/Tools and pages/.test(document.querySelector('dialog.lp-choose details.ld-space').textContent));
    t = await d.textContent();
    h.assert(await d.evaluate((x) => x.open), vp + ': it stays open when the choice changes');
    h.assert(t.includes('About ' + fine(pk.apps.pdf.raw) + ' once it is saved here') && !/Design Studio/.test(t), vp + ': the PDF Studio alone: ' + t);
    h.assert(await h.noOverflow(page), vp + ': no sideways scroll');
    h.assert(!/\u2014/.test(await page.textContent('dialog.lp-choose')), 'no em dash');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['on a phone the sizes are that phone\'s real download: the Expert workspace is named as waiting, not counted'] = async ({ browser, base, h }) => {
  const pk = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/packs.json'), 'utf8'));
  const later = pk.parts.design.later;
  const first = { transfer: pk.parts.core.transfer + pk.parts.design.transfer - later.transfer, raw: pk.parts.core.raw + pk.parts.design.raw - later.raw };
  const page = await lightPhone(h, browser, base, '/studio/');
  const fd = await page.evaluate(() => LE.downloads.firstDownload());
  h.assert.equal(fd.bytes, first.transfer, 'the first download is the shared files and the Design Studio without the Expert workspace');
  h.assert.equal(fd.raw, first.raw);
  h.assert(fd.light && fd.later && fd.holds.map((p) => p.id).join() === 'core,design', JSON.stringify(fd));
  /* The chooser. */
  await fakePrompt(page);
  await page.evaluate(() => LEPwa.install());
  await page.waitForSelector('dialog.lp-choose[open]');
  await page.waitForFunction(() => /MB/.test(document.querySelector('[data-lp-size="design"]').textContent));
  h.assert((await page.textContent('[data-lp-size="design"]')).includes('About ' + fine(first.transfer) + ' to download'), 'the Design Studio choice shows this phone\'s download');
  h.assert((await page.textContent('[data-lp-size="suite"]')).includes('About ' + fine(pk.apps.suite.transfer) + ' to download'), 'everything is everything');
  await page.locator('dialog.lp-choose label[data-lp-app="design"]').click();
  const d = page.locator('dialog.lp-choose details.ld-space');
  await d.locator('summary').click();
  const t = await d.textContent();
  h.assert(t.includes('About ' + fine(first.raw) + ' once it is saved here'), 'the space this phone uses: ' + t);
  h.assert(/Expert mode workspace \([\d.]+ MB to download\) is saved the first time you use it\./.test(t), 'what waits is named with its size: ' + t);
  await page.locator('dialog.lp-choose [data-lp-close]').first().click();
  /* The Downloads sheet. */
  await page.evaluate(() => { LE.downloads.open(); });
  await page.waitForSelector('dialog.ld-settings-sheet[open] [data-ld-part="design"]', { timeout: 15000 });
  const keep = await page.textContent('dialog.ld-settings-sheet [data-ld-keep]');
  h.assert(/^Kept offline so far: Design Studio\. The rest is saved the first time you open it · about [\d.]+ MB to download$/.test(keep) && keep.includes(fine(first.transfer)), 'the summary gives the download: ' + keep);
  h.assert(!/on this device/.test(keep), 'the stored size is not in the first line');
  const sp = page.locator('dialog.ld-settings-sheet details.ld-space');
  h.assert.equal(await sp.count(), 1);
  h.assert(!(await sp.evaluate((x) => x.open)), 'closed until asked for');
  await sp.locator('summary').click();
  const st = await sp.textContent();
  h.assert(st.includes('About ' + fine(first.raw) + ' once it is saved here') && /Shared app files/.test(st) && /Design Studio/.test(st) && !/PDF Studio/.test(st), 'the stored size and what it holds: ' + st);
  h.assert((await page.textContent('dialog.ld-settings-sheet [data-ld-part="design"] .ld-mb')).trim() === Math.max(1, Math.round((pk.parts.design.transfer - later.transfer) / MB)) + ' MB', 'the Design Studio row is this phone\'s download');
  h.assert(await h.noOverflow(page), 'no sideways scroll at 390 px');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['the Downloads sheet on a desktop: the download first, the space behind the disclosure'] = async ({ browser, base, h }) => {
  const pk = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/packs.json'), 'utf8'));
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await ready(page);
  await page.evaluate(() => { LE.downloads.open(); });
  await page.waitForSelector('dialog.ld-settings-sheet[open] [data-ld-part="design"]', { timeout: 15000 });
  const keep = await page.textContent('dialog.ld-settings-sheet [data-ld-keep]');
  h.assert.equal(keep, 'Everything is kept offline · about ' + fine(pk.apps.suite.transfer) + ' to download');
  const sp = page.locator('dialog.ld-settings-sheet details.ld-space');
  h.assert(!(await sp.evaluate((x) => x.open)), 'closed until asked for');
  await sp.locator('summary').focus();
  await page.keyboard.press('Enter');
  h.assert(await sp.evaluate((x) => x.open), 'opens from the keyboard');
  const st = await sp.textContent();
  h.assert(st.includes('About ' + fine(pk.apps.suite.raw) + ' once it is saved here') && /Tools and pages/.test(st) && !/first time you use it/.test(st), 'the whole editor and its four parts: ' + st);
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;
