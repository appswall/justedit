'use strict';
/* iPhone memory: LE.device.memoryGB/ios, the 16.7 MP photo ceiling on iOS, private-window notes, and big models not stored in a window that forgets. */
const crypto = require('crypto');
const pw = require('playwright');
const cases = {};

const PHONE = (() => {
  const d = Object.assign({}, pw.devices['iPhone 15'] || pw.devices['iPhone 14']);
  delete d.defaultBrowserType;
  return d;
})();
const NO_MEMORY = () => { try { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => undefined, configurable: true }); } catch (e) { /* kept */ } };

/* A page in its own context. opts: { phone, forgets (true/false), perf, path } */
async function mk(browser, base, o) {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', colorScheme: 'light' },
    o.phone ? PHONE : { viewport: { width: 1440, height: 900 } }));
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('le-photo-setup')) localStorage.setItem('le-photo-setup', '"seen"'); } catch (e) { /* storage blocked */ } });
  if (o.phone) await ctx.addInitScript(NO_MEMORY);
  if (o.forgets === true || o.forgets === false) await ctx.addInitScript((v) => { window.LE_FORGETS = v; }, o.forgets);
  if (o.perf) await ctx.addInitScript((m) => { try { localStorage.setItem('le-perf', m); } catch (e) { /* storage blocked */ } }, o.perf);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(30000);
  await page.goto(base + (o.path || '/studio/'), { waitUntil: 'load' });
  return { ctx, page };
}
async function studio(browser, base, o) {
  const m = await mk(browser, base, Object.assign({ path: '/studio/' }, o));
  await m.page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LE && window.LE.device);
  return m;
}
async function importPhoto(page, file) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-s=open]')]);
  await fc.setFiles(file);
  /* A photo of 24 MP and up first asks "Open a large photo" (the device-support check); Continue opens it. */
  const go = page.getByRole('button', { name: 'Continue', exact: true });
  await go.waitFor({ state: 'visible', timeout: 8000 }).then(() => go.click(), () => {});
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1, null, { timeout: 60000 });
  await page.waitForTimeout(400);
}
const held = (page) => page.evaluate(() => {
  const S = window.LEStudio.S, id = Object.keys(S.project.assets)[0], a = S.project.assets[id];
  return { w: a.width, h: a.height, area: a.width * a.height };
});

cases['memoryGB and ios: iPhone without deviceMemory is 6 GB iOS; desktop follows the browser'] = async ({ browser, base, h }) => {
  const p = await studio(browser, base, { phone: true });
  try {
    const r = await p.page.evaluate(() => ({ dm: navigator.deviceMemory, mem: window.LE.device.memoryGB(), ios: window.LE.device.ios(), ua: navigator.userAgent }));
    h.assert(r.dm === undefined, 'deviceMemory hidden: ' + r.dm);
    h.assert(/iPhone/.test(r.ua), 'iPhone user agent');
    h.assert(r.mem === 6, 'iPhone memoryGB is 6, got ' + r.mem);
    h.assert(r.ios === true, 'ios() true');
  } finally { await p.ctx.close(); }
  const d = await studio(browser, base, {});
  try {
    const r = await d.page.evaluate(() => ({ dm: navigator.deviceMemory, mem: window.LE.device.memoryGB(), ios: window.LE.device.ios() }));
    h.assert(r.mem === (r.dm === undefined ? null : r.dm), 'desktop memoryGB ' + r.mem + ' equals deviceMemory ' + r.dm);
    h.assert(r.ios === false, 'desktop ios() false');
  } finally { await d.ctx.close(); }
};

cases['iPhone: a 24 MP photo is held at or under 16.7 MP and the person is told'] = async ({ browser, base, h }) => {
  const file = await h.makeJpeg(browser, base, 6000, 4000, 'iphone-mem-6000x4000.jpg');
  const p = await studio(browser, base, { phone: true });
  try {
    await importPhoto(p.page, file);
    const a = await held(p.page);
    h.assert(a.area <= 16777216 && a.area > 15000000, 'held ' + a.w + 'x' + a.h + ' = ' + a.area);
    const t = await p.page.evaluate(() => document.body.innerText.match(/This photo was reduced to \d+ px wide to fit this device\./g) || []);
    h.assert(t.length === 1, 'one honest notice: ' + JSON.stringify(t));
  } finally { await p.ctx.close(); }
};

cases['iPhone in Quality mode keeps 6000x4000'] = async ({ browser, base, h }) => {
  const file = await h.makeJpeg(browser, base, 6000, 4000, 'iphone-mem-6000x4000.jpg');
  const p = await studio(browser, base, { phone: true, perf: 'quality' });
  try {
    await importPhoto(p.page, file);
    const a = await held(p.page);
    h.assert(a.w === 6000 && a.h === 4000, 'quality keeps the original: ' + a.w + 'x' + a.h);
  } finally { await p.ctx.close(); }
};

cases['desktop keeps 6000x4000'] = async ({ browser, base, h }) => {
  const file = await h.makeJpeg(browser, base, 6000, 4000, 'iphone-mem-6000x4000.jpg');
  const p = await studio(browser, base, {});
  try {
    await importPhoto(p.page, file);
    const a = await held(p.page);
    h.assert(a.w === 6000 && a.h === 4000, 'desktop keeps the original: ' + a.w + 'x' + a.h);
  } finally { await p.ctx.close(); }
};

cases['LE.safe.forgetNote says "private window" only for a big download in a window that forgets'] = async ({ browser, base, h }) => {
  const MB = 1048576;
  const yes = await studio(browser, base, { forgets: true });
  try {
    const r = await yes.page.evaluate((MB) => ({ big: window.LE.safe.forgetNote(60 * MB), small: window.LE.safe.forgetNote(10 * MB) }), MB);
    h.assert(/private window/.test(r.big), 'big note: ' + JSON.stringify(r.big));
    h.assert(r.small === '', 'small note empty: ' + JSON.stringify(r.small));
  } finally { await yes.ctx.close(); }
  const no = await studio(browser, base, { forgets: false });
  try {
    const r = await no.page.evaluate((MB) => ({ big: window.LE.safe.forgetNote(60 * MB), small: window.LE.safe.forgetNote(10 * MB) }), MB);
    h.assert(r.big === '' && r.small === '', 'normal window has no note: ' + JSON.stringify(r));
  } finally { await no.ctx.close(); }
};

/* A 51 MiB model through le-model-fetch: kept in Cache Storage in a normal window, used without storing where the window forgets. */
async function modelRun(browser, base, h, forgets) {
  const bytes = 53477376, key = 'assets/models/test/big.bin';
  const buf = Buffer.alloc(bytes);
  for (let i = 0; i < bytes; i += 4) buf.writeUInt32LE((Math.imul(i, 2654435761) >>> 0), i);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const p = await mk(browser, base, { forgets, path: '/studio/' });
  try {
    await p.page.route('**/' + key, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', body: buf }));
    await p.page.waitForFunction(() => window.LE && window.LE.safe);
    const url = base + '/' + key;
    const has = await p.page.evaluate(() => !!(window.LE.modelFetch));
    if (!has) await p.page.addScriptTag({ url: base + '/assets/js/le-model-fetch.js' });
    const r = await p.page.evaluate(async ([bytes, key, sha256, url]) => {
      const out = await window.LE.modelFetch.get({ id: 't', key: key, bytes: bytes, sha256: sha256, sources: [{ host: 'site', url: url }] });
      const c = await caches.open('le-models-v1');
      const hit = await c.match(new URL(key, location.origin + '/').href);
      return { len: (out.buf || out).byteLength, stored: !!hit };
    }, [bytes, key, sha256, url]);
    h.assert(r.len === bytes, 'the model came back whole: ' + r.len);
    return r;
  } finally { await p.ctx.close(); }
}
cases['a 51 MiB model is not put in Cache Storage where the window forgets'] = async ({ browser, base, h }) => {
  const r = await modelRun(browser, base, h, true);
  h.assert(r.stored === false, 'not stored in a window that forgets');
};
cases['a 51 MiB model is stored in Cache Storage in a normal window'] = async ({ browser, base, h }) => {
  const r = await modelRun(browser, base, h, false);
  h.assert(r.stored === true, 'stored in a normal window');
};

module.exports = cases;
