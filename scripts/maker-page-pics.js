/* The pictures of the maker pages (docs/SITE.md, "Maker pages"), drawn by the real makers in headless Chromium:
     assets/photos/pages/makers/<maker>/<style>.webp         every design a page shows, 360 to 560 px wide
     assets/photos/pages/makers/<maker>/<style>-back.webp    the back of the first designs, for two-sided makers
     assets/photos/pages/makers/doc-<kind>-<country>/<design>.webp   the documents
     assets/photos/pages/makers/<set>/step-1..3.webp         the wizard's own screens on a phone
     assets/photos/pages/makers/index.json                   set -> { v, src, w, h }
   Run after a maker's styles, samples or drawing change (tests/maker-pages.test.js says when), then build the pages:
     node scripts/maker-page-pics.js [--only=set,set] [--what=designs,steps] [--missing] */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const h = require('../tests/lib/harness');
const L = require('./maker-list');
const P = require('./build-maker-pages');

const ROOT = path.resolve(__dirname, '..');
const DEST = path.join(ROOT, 'assets/photos/pages/makers');
const arg = (k) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3).split(',').filter(Boolean) : null; };
const ONLY = arg('only'), WHAT = arg('what') || ['designs', 'steps'], MISSING = process.argv.includes('--missing');
const TODAY = '2026-11-12', QUALITY = 0.72;
/* the long edge: 560 px wide for a ticket, 440 for a card, 360 for an upright page */
const edge = (r) => Math.round(r > 2 ? 560 : r > 1.15 ? 440 : r > 0.86 ? 400 : r > 0.5 ? 360 / r : 640);
const b64 = `async (cv, q) => { const blob = await new Promise((r) => cv.toBlob(r, 'image/webp', q)); const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return { w: cv.width, h: cv.height, b: btoa(s) }; }`;

(async () => {
  const file = path.join(DEST, 'index.json');
  const index = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const sets = P.sets();
  Object.keys(index).forEach((k) => { if (!sets[k]) { delete index[k]; fs.rmSync(path.join(DEST, k), { recursive: true, force: true }); } });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  let files = 0, bytes = 0;
  const save = (dir, name, buf) => { fs.writeFileSync(path.join(dir, name), buf); files++; bytes += buf.length; };
  async function open(url, phone) {
    const c = await browser.newContext({ viewport: phone ? { width: 390, height: 760 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: !!phone, isMobile: !!phone, serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'en-US' });
    /* the welcome and the hints are for people, not for pictures */
    await c.addInitScript(() => { try { localStorage.setItem('le-theme', 'light'); localStorage.setItem('le-welcome', '{"at":1}'); } catch (e) {} });
    const page = await c.newPage();
    await page.clock.setFixedTime(new Date(TODAY + 'T10:00:00'));
    await page.goto(base + url);
    return page;
  }
  try {
    const want = Object.keys(sets).filter((k) => !ONLY || ONLY.includes(k));
    if (WHAT.includes('designs')) {
      let studio = null, pdf = null;
      for (const key of want) {
        const s = sets[key], dir = path.join(DEST, key);
        fs.mkdirSync(dir, { recursive: true });
        const names = [].concat(...s.styles.map((x, i) => [[x.id, 0]].concat(s.twoSided && i < P.BACKS ? [[x.id, 1]] : [])));
        const nameOf = ([id, side]) => id + (side ? '-back' : '') + '.webp';
        const all = crypto.createHash('sha1');
        let size = index[key] || {};
        if (s.make && !studio) {
          studio = await open('/studio/');
          await studio.waitForFunction(() => window.LEStudio && window.LE && LE.modules);
          await studio.evaluate(() => LE.modules.need('makers'));
          await studio.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.styleCanvas);
        }
        if (s.doc && !pdf) {
          pdf = await open('/pdf-studio/');
          await pdf.waitForFunction(() => window.LE && LE.modules);
          await pdf.evaluate(() => LE.modules.need('documents-render').then(() => LE.docsRender.designsReady()).then(() => LE.docsRender.drawReady()));
        }
        for (const n of names) {
          const f = path.join(dir, nameOf(n));
          if (MISSING && fs.existsSync(f) && size.w) { all.update(fs.readFileSync(f)); continue; }
          const out = s.make
            ? await studio.evaluate(`(async (a) => { await LE.makers.ready([a[0]]); return (${b64})(await LEStudioMakers.styleCanvas(a[0], a[1], a[2], a[4], a[3]), a[5]); })(${JSON.stringify([s.make, n[0], s.size, n[1], edge(s.ratio), QUALITY])})`)
            : await pdf.evaluate(`(async (a) => { const D = LE.docs, R = LE.docsRender, doc = D.sample(a[0], a[1]); doc.design = a[2]; doc.sampleMark = false; const res = await R.layout(doc, { single: true }), cv = document.createElement('canvas'); await R.paint(res.pages[0], cv, { width: a[3], label: a[2] }); const o = document.createElement('canvas'); o.width = a[3]; o.height = Math.round(a[3] * res.pages[0].height / res.pages[0].width) || Math.round(cv.height * a[3] / cv.width); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, o.width, o.height); return (${b64})(o, a[4]); })(${JSON.stringify([s.doc, s.country, n[0], 400, QUALITY])})`);
          const buf = Buffer.from(out.b, 'base64');
          save(dir, nameOf(n), buf); all.update(buf);
          if (!n[1]) size = { w: out.w, h: out.h };
        }
        const keep = new Set(names.map(nameOf).concat(['step-1.webp', 'step-2.webp', 'step-3.webp']));
        fs.readdirSync(dir).forEach((f) => { if (!keep.has(f)) fs.unlinkSync(path.join(dir, f)); });
        index[key] = Object.assign({}, index[key], { v: all.digest('hex').slice(0, 8), src: s.src, w: size.w, h: size.h });
        console.log(key, names.length, size.w + 'x' + size.h);
      }
      for (const p of [studio, pdf]) if (p) await p.context().close();
    }
    if (WHAT.includes('steps')) for (const key of want) {
      const s = sets[key], dir = path.join(DEST, key), shots = await steps(open, s);
      const v = crypto.createHash('sha1');
      shots.forEach((buf, i) => { save(dir, 'step-' + (i + 1) + '.webp', buf); v.update(buf); });
      index[key] = Object.assign({}, index[key], { steps: v.digest('hex').slice(0, 8) });
      console.log(key, 'steps', shots.map((b) => Math.round(b.length / 1024) + ' KB').join(' '));
    }
  } finally {
    await browser.close();
    server.close();
    const out = {};
    Object.keys(index).sort().forEach((k) => { out[k] = index[k]; });
    fs.mkdirSync(DEST, { recursive: true });
    fs.writeFileSync(file, '{\n' + Object.keys(out).map((k) => '  ' + JSON.stringify(k) + ': ' + JSON.stringify(out[k])).join(',\n') + '\n}\n');
  }
  console.log('Drew ' + files + ' pictures, ' + Math.round(bytes / 1024) + ' KB.');
})().catch((e) => { console.error(e); process.exit(1); });

/* The three screens of the guided form on a phone: choose a look, add the words, finish. */
async function steps(open, s) {
  const page = await open(s.make ? '/studio/?make=' + s.make + '&style=' + s.styles[0].id : '/pdf-studio/?panel=documents&kind=' + s.doc + '&country=' + s.country, true);
  const shots = [];
  const shot = async () => {
    await page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
    await page.waitForTimeout(500);
    const png = await page.screenshot();
    const out = await page.evaluate(`(async (src) => { const im = new Image(); im.src = src; await im.decode(); const cv = document.createElement('canvas'); cv.width = 560; cv.height = Math.round(560 * im.height / im.width); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height); return (${b64})(cv, 0.72); })(${JSON.stringify('data:image/png;base64,' + png.toString('base64'))})`);
    shots.push(Buffer.from(out.b, 'base64'));
  };
  try {
    if (s.make) {
      await page.waitForFunction(() => window.LEStudioMakers && LEStudioMakers.form && LEStudioMakers.form(), null, { timeout: 60000 });
      await page.evaluate(() => LEStudioMakers.mode('wizard'));
      for (let i = 0; i < 3; i++) {
        await page.evaluate((i) => LEStudioMakers.step(i), i);
        await page.waitForTimeout(i ? 1200 : 3500);
        await page.waitForFunction(() => !document.querySelector('.mk-style-thumb:not(.is-ready) img[loading=eager]'), null, { timeout: 5000 }).catch(() => {});
        await shot();
      }
    } else {
      await page.waitForSelector('.pdm-wz-looks', { timeout: 60000 });
      await page.waitForTimeout(5000);
      await shot();
      const intro = async (label) => { await page.evaluate((x) => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.textContent.trim().startsWith(x)).pop().click(), label); };
      await intro('Fill it in'); await page.waitForTimeout(2000); await shot();
      await intro('Skip to finish'); await page.waitForTimeout(3000); await shot();
    }
  } finally { await page.context().close(); }
  return shots;
}
