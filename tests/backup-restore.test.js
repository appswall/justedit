/* Back up everything and restore it (assets/js/le-restore.js, backup() in le-pwa-more.js): a backup from this version and
   one packed the old way come back whole on another device, nothing is overwritten or doubled, damage is named. */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const F = require('../assets/js/le-files.js');
const PHOTO = fs.readFileSync(path.join(__dirname, 'fixtures', 'privacy', 'full.jpg')).toString('base64');
const SHEET = 'dialog.lp-restore[open]';

async function studio(browser, base, h, vp) {
  const page = await h.open(browser, base, '/studio/', vp || 'small');
  page.setDefaultTimeout(20000);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEPwa);
  return page;
}
/* Three designs: one with a photo, two with words. */
const fill = (page) => page.evaluate(async (b64) => {
  const c = LEStudio, bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
  for (const n of ['Shop poster', 'Price list', 'Birthday card']) {
    await c.newDesign(400, 300, n);
    if (n === 'Shop poster') await c.addFiles([new File([bytes], 'shop.jpg', { type: 'image/jpeg' })]);
    else c.scene.add({ type: 'text', text: n + ' text', x: 20, y: 20, width: 200, height: 40 });
    await c.saveNow();
  }
  return (await LE.project.list()).length;
}, PHOTO);
/* Real clicks: Storage, Back up everything, and the tick when asked. */
async function backUp(page, h, details) {
  await page.evaluate(() => LEPwa.openStorage());
  const f = await h.capture(page, async () => {
    await page.click('dialog.lp-storage .lp-safe [data-lp-backup]');
    if (details !== undefined) { if (details) await page.check('dialog.lp-backup [data-part="details"]'); await page.click('dialog.lp-backup [data-go]'); }
  });
  await page.evaluate(() => LEPwa.closeStorage());
  return f;
}
async function choose(page, name, buffer) {
  await page.evaluate(() => LEPwa.openStorage());
  await page.waitForFunction(() => window.LE && LE.restore && LE.restore.choose);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('dialog.lp-storage [data-lp-restore]')]);
  await fc.setFiles({ name, mimeType: 'application/zip', buffer });
  await page.waitForSelector(SHEET);
}
async function restore(page, name, buffer) {
  await choose(page, name, buffer);
  await page.click(SHEET + ' [data-go]');
  await page.waitForSelector(SHEET + ' [data-lp-close].lp-btn');
  const text = await page.innerText(SHEET);
  await page.click(SHEET + ' .lp-actions [data-lp-close]');
  await page.evaluate(() => LEPwa.closeStorage()).catch(() => {});
  return text;
}
const saved = (page) => page.evaluate(async () => {
  const out = [];
  for (const r of await LE.project.list()) {
    const p = await LE.project.open(r.id), photos = Object.keys(p.assets || {});
    let bytes = 0;
    for (const id of photos) bytes += ((await LE.project.getAsset(id)) || { size: 0 }).size;
    out.push({ name: r.name, photos: photos.length, bytes, layers: p.pages[0].layers.length, words: p.pages[0].layers.map((l) => l.text || '').join('') });
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : 1));
});
/* A stored zip, as LE.zip writes it. */
function zip(files, method) {
  const parts = [], dir = []; let at = 0;
  for (const [name, raw] of files) {
    const n = Buffer.from(name), data = method ? zlib.deflateRawSync(raw) : raw, crc = zlib.crc32 ? zlib.crc32(raw) : 0;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt16LE(method || 0, 8); l.writeUInt32LE(crc, 14); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(raw.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(method || 0, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return Buffer.concat(parts.concat(d, e));
}
const inside = async (buf) => Object.entries(await F.unzip(buf, { what: 'backup' })).map(([n, d]) => [n, Buffer.from(d)]);

const cases = {};

cases['the Restore button has a restore icon, not the "opens outside" arrow'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, h);
  await page.evaluate(() => LEPwa.openStorage());
  const d = await page.locator('dialog.lp-storage [data-lp-restore] svg').evaluate((s) => [...s.querySelectorAll('path')].map((p) => p.getAttribute('d')).join(' '));
  h.assert(!/M14 4h6v6/.test(d) && d.length > 0, 'icon: ' + d);
  h.assert.noErrors(page);
};

cases['three designs and a photo come back on another phone, and a second restore adds nothing'] = async ({ browser, base, h }) => {
  const a = await studio(browser, base, h);
  h.assert.equal(await fill(a), 3);
  const before = await saved(a), f = await backUp(a, h);
  h.assert(/^justedit-backup-.*\.zip$/.test(f.name) && before[2].photos === 1 && before[2].bytes > 1000, JSON.stringify(before));
  const b = await studio(browser, base, h);
  await choose(b, f.name, f.buf);
  const box = await b.evaluate((s) => { const d = document.querySelector(s); return { side: d.scrollWidth <= d.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth, small: [].filter.call(d.querySelectorAll('button, label'), (e) => e.getBoundingClientRect().height < 44).length, text: d.innerText }; }, SHEET);
  h.assert(box.side && !box.small && /3 designs/.test(box.text), JSON.stringify(box));
  await b.click(SHEET + ' [data-lp-close]');
  await b.waitForSelector(SHEET, { state: 'detached' });
  let said = await restore(b, f.name, f.buf);
  h.assert(/Backup restored/.test(said) && /Restored 3 designs/.test(said), said);
  h.assert.equal(JSON.stringify(await saved(b)), JSON.stringify(before), 'the same designs, words and photos');
  said = await restore(b, f.name, f.buf);
  h.assert(/already on this device/.test(said), said);
  h.assert.equal((await saved(b)).length, 3, 'no doubles');
  /* A design changed since the backup keeps its place; the older one is added once beside it. */
  await b.evaluate(async () => { const r = (await LE.project.list()).find((x) => x.name === 'Price list'); await LEStudio.openProject(r.id); LEStudio.scene.add({ type: 'text', text: ' NEW', x: 5, y: 5, width: 90, height: 30 }); await LEStudio.saveNow(); });
  await restore(b, f.name, f.buf);
  await restore(b, f.name, f.buf);
  const now = (await saved(b)).map((x) => x.name + ':' + x.words);
  h.assert(now.length === 4 && now.some((x) => /^Price list:.* NEW$/.test(x)) && now.some((x) => /^Price list \(restored\):Price list text$/.test(x)), now.join(' | '));
  h.assert.noErrors(a); h.assert.noErrors(b);
};

cases['a backup from the released version, opened from the Design Studio, restores'] = async ({ browser, base, h }) => {
  const a = await studio(browser, base, h);
  await fill(a);
  /* What backup() wrote before le-restore.js: designs/, recipes/ and a note, no list pictures and no settings/. */
  const b64 = await a.evaluate(async () => {
    const enc = new TextEncoder(), files = [{ name: 'README.txt', data: enc.encode('JustEdit backup') }];
    for (const r of await LE.project.list()) files.push({ name: 'designs/' + r.name.toLowerCase().replace(/ /g, '-') + '.jepack', data: new Uint8Array(await (await LE.project.exportFile(await LE.project.open(r.id))).arrayBuffer()) });
    await LE.modules.need('recipelist');
    const wf = JSON.parse(JSON.stringify(LE.recipes.builtins[0])); wf.metadata.id = 'my-warm-look'; wf.metadata.name = 'My warm look';
    files.push({ name: 'recipes/my-warm-look.jerecipe', data: enc.encode(JSON.stringify(Object.assign({}, wf, { format: 'justedit-recipe' }))) });
    const u = new Uint8Array(await LE.zip(files).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s);
  });
  const old = Buffer.from(b64, 'base64'), b = await studio(browser, base, h);
  const [fc] = await Promise.all([b.waitForEvent('filechooser'), b.evaluate(() => LEStudio.pickFiles('project'))]);
  await fc.setFiles({ name: 'justedit-backup-2026-12-22.zip', mimeType: 'application/zip', buffer: old });
  await b.click(SHEET + ' [data-go]');
  await b.click(SHEET + ' [data-see]');
  await b.waitForFunction(() => LEStudio.S.panel === 'projects');
  h.assert.equal(JSON.stringify(await saved(b)), JSON.stringify(await saved(a)));
  h.assert(await b.evaluate(() => LE.userRecipes.all().some((r) => r.metadata.id === 'my-warm-look')), 'the saved look is back');
  /* Zipped again by hand on a computer: inside a folder, and packed. */
  const again = zip((await inside(old)).map(([n, d]) => ['justedit-backup/' + n, d]), 8), c = await studio(browser, base, h);
  h.assert(/Restored 3 designs/.test(await restore(c, 'backup.zip', again)));
  h.assert.equal(JSON.stringify(await saved(c)), JSON.stringify(await saved(a)));
};

cases['a damaged design is named and the others come back; a file cut short gives what it still holds'] = async ({ browser, base, h }) => {
  const a = await studio(browser, base, h);
  await fill(a);
  const f = await backUp(a, h), files = await inside(f.buf);
  const bad = files.map(([n, d]) => { if (!/price-list/.test(n)) return [n, d]; const x = Buffer.from(d); x.fill(0, 40, 400); return [n, x]; });
  const b = await studio(browser, base, h);
  const said = await restore(b, 'b.zip', zip(bad));
  h.assert(/Not everything was restored/.test(said) && /Could not be restored: “price-list”/.test(said) && /Restored 2 designs/.test(said), said);
  h.assert.equal((await saved(b)).map((x) => x.name).join(), 'Birthday card,Shop poster');
  /* Broken off in the middle of the last design. */
  const c = await studio(browser, base, h), whole = zip(files), cut = whole.readUInt32LE(whole.length - 6) - 60;
  await choose(c, 'cut.zip', whole.subarray(0, cut));
  h.assert(/end of this file is missing/.test(await c.innerText(SHEET)));
  await c.click(SHEET + ' [data-go]');
  await c.waitForSelector(SHEET + ' .lp-actions [data-lp-close]');
  h.assert(/Restored 2 designs/.test(await c.innerText(SHEET)) && /Could not be restored: “/.test(await c.innerText(SHEET)), await c.innerText(SHEET));
  h.assert.equal((await saved(c)).length, 2);
};

cases['business details and the brand kit: only when ticked, never a key, and never over what is here without a yes'] = async ({ browser, base, h }) => {
  const a = await studio(browser, base, h);
  await fill(a);
  await a.evaluate(async () => {
    localStorage.setItem('le-stock-keys', JSON.stringify({ pexels: 'APIKEY-PROBE' }));
    localStorage.setItem('le-business-profiles', JSON.stringify({ v: 2, active: 'p-abc123', profiles: [{ id: 'p-abc123', name: 'Asha Stores', accountNo: 'BANK-PROBE' }] }));
    localStorage.setItem('le-docs-v1', JSON.stringify({ v: 1, business: {}, clients: [{ id: 'client-1', name: 'CLIENT-PROBE' }], drafts: [], counters: { invoice: 41 }, patterns: {}, prefs: {} }));
    localStorage.setItem('le-pdf-details', JSON.stringify({ phone: 'DETAILS-PROBE' }));
    await LE.project.saveBrandKit({ name: 'Asha', colors: ['#aa3300'], fonts: [], logos: Object.keys((await LE.project.open((await LE.project.list()).find((x) => x.name === 'Shop poster').id)).assets) });
    await new Promise((res) => { const r = indexedDB.open('le-signatures', 1); r.onupgradeneeded = () => r.result.createObjectStore('signatures', { keyPath: 'id' }); r.onsuccess = () => { const t = r.result.transaction('signatures', 'readwrite'); t.objectStore('signatures').put({ id: 'sig1', name: 'Me', kind: 'draw', png: 'data:image/png;base64,iVBORw0KGgo=', createdAt: 1 }); t.oncomplete = () => { r.result.close(); res(); }; }; });
  });
  const plain = await backUp(a, h, false), full = await backUp(a, h, true), has = (f, s) => f.buf.includes(s);
  h.assert(!has(plain, 'BANK-PROBE') && !has(plain, 'CLIENT-PROBE') && !has(plain, 'DETAILS-PROBE') && !has(plain, 'settings/details') && has(plain, 'settings/brand-kit.json'), 'unticked: no details');
  h.assert(has(full, 'BANK-PROBE') && has(full, 'CLIENT-PROBE') && has(full, 'DETAILS-PROBE') && !has(full, 'APIKEY-PROBE') && !has(plain, 'APIKEY-PROBE'), 'ticked: details, never a key');
  const b = await studio(browser, base, h);
  await choose(b, full.name, full.buf);
  await Promise.all([b.waitForEvent('load'), (async () => { await b.click(SHEET + ' [data-go]'); await b.click(SHEET + ' .lp-actions [data-lp-close]'); })()]);
  await b.waitForFunction(() => window.LE && LE.project && window.LEPwa);
  const got = await b.evaluate(async () => ({ docs: JSON.parse(localStorage.getItem('le-docs-v1')), who: localStorage.getItem('le-business-profiles'), kit: await LE.project.brandKit(), key: localStorage.getItem('le-stock-keys'),
    sig: await new Promise((res) => { const r = indexedDB.open('le-signatures'); r.onsuccess = () => { r.result.transaction('signatures').objectStore('signatures').getAll().onsuccess = (e) => { r.result.close(); res(e.target.result.length); }; }; }) }));
  h.assert(got.docs.counters.invoice === 41 && got.docs.clients[0].name === 'CLIENT-PROBE' && /BANK-PROBE/.test(got.who) && got.kit.colors[0] === '#aa3300' && got.kit.logos.length === 1 && got.sig === 1 && !got.key, JSON.stringify(got));
  /* Details are here now: the tick starts off and says what it replaces. */
  await b.evaluate(() => { const d = JSON.parse(localStorage.getItem('le-docs-v1')); d.counters.invoice = 55; localStorage.setItem('le-docs-v1', JSON.stringify(d)); });
  await choose(b, full.name, full.buf);
  h.assert(!(await b.isChecked(SHEET + ' [data-part="details"]')) && /Replaces the business details/.test(await b.innerText(SHEET)));
  await b.click(SHEET + ' [data-go]');
  await b.waitForSelector(SHEET + ' .lp-actions [data-lp-close]');
  h.assert.equal(await b.evaluate(() => JSON.parse(localStorage.getItem('le-docs-v1')).counters.invoice), 55, 'kept');
};

cases['a full device: says so, claims only what was kept, and the rest comes back later'] = async ({ browser, base, h }) => {
  const a = await studio(browser, base, h);
  const big = await a.evaluate(async () => {
    const enc = [];
    for (let k = 0; k < 4; k++) {
      await LEStudio.newDesign(900, 900, 'Big ' + k);
      const c = document.createElement('canvas'); c.width = c.height = 900; const x = c.getContext('2d'), d = x.createImageData(900, 900); for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, i + 65536)); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0);
      await LEStudio.addFiles([new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'n' + k + '.png', { type: 'image/png' })]);
      await LEStudio.saveNow();
    }
    return enc.length;
  });
  h.assert.equal(big, 0);
  const f = await backUp(a, h), b = await studio(browser, base, h), cdp = await b.context().newCDPSession(b), origin = base;
  const use = await cdp.send('Storage.getUsageAndQuota', { origin });
  await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: Math.round(use.usage + 6e6) });
  const said = await restore(b, f.name, f.buf), n = Number((/Restored (\d) design/.exec(said) || [])[1]);
  h.assert(/ran out of space/.test(said) && /Not everything/.test(said) && n < 4, said);
  await b.reload(); await b.waitForFunction(() => window.LE && LE.project && window.LEPwa);
  const kept = await saved(b);
  h.assert(kept.length === n && kept.every((x) => x.bytes > 1e6), 'what it claims is really here: ' + JSON.stringify(kept));
  await cdp.send('Storage.overrideQuotaForOrigin', { origin });
  await restore(b, f.name, f.buf);
  h.assert.equal((await saved(b)).length, 4);
};

module.exports = cases;
