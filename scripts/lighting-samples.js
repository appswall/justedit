/* Ready-made cards of the Lighting tab (/recipes/studio/, docs/LIGHTING.md): each look drawn on one of the page's sample photos
   by the page's real pipeline (scene map, depth map, plan, renderer) in headless Chromium. Writes assets/photos/lighting/<id>.webp
   (180 x 135) and <id>@2x.webp (360 x 270) and the map between the lightpics marks in assets/js/le-lighting.js.

   Run after adding or changing a look (tests/lighting.test.js fails until you do):
     node scripts/lighting-samples.js [--quality=0.76] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const h = require('../tests/lib/harness');
const ROOT = path.resolve(__dirname, '..'), DEST = path.join(ROOT, 'assets/photos/lighting'), SRC = path.join(ROOT, 'assets/js/le-lighting.js');
const Q = Number((process.argv.find((a) => a.startsWith('--quality=')) || '=0.76').split('=')[1]);
/* The sample photo that shows each look best. */
const ON = { balanced: 'street-03', 'golden-rim': 'people-07', sunbeams: 'nature-02', 'golden-street': 'street-03', 'warm-window': 'garden-05', 'teal-film': 'garden-05', autumn: 'people-07', emerald: 'nature-02', afterglow: 'garden-05', 'blue-hour': 'street-03', neon: 'street-03', 'cool-lamps': 'street-03', moonlight: 'garden-05', 'studio-key': 'people-07', lantern: 'people-07' };
const sha = (...b) => { const x = crypto.createHash('sha1'); b.forEach((v) => x.update(v)); return x.digest('hex').slice(0, 8); };
(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist'].concat(process.platform === 'win32' ? ['--use-angle=d3d11'] : []) });
  const map = {}; let bytes = 0, failed = 0, ids = [];
  try {
    const page = await h.open(browser, base, '/recipes/studio/', 'desktop');
    await page.waitForFunction(() => window.LERecipesPage && window.LERecipesPage.light);
    ids = await page.evaluate(() => window.LERecipesPage.light.lib().then(() => window.LE.lighting.looks.map((l) => l.id)));
    const done = ids.slice().sort((a, b) => ((ON[a] || 'street-03') < (ON[b] || 'street-03') ? -1 : 1));   /* one photo's looks in a row: it is read once */
    for (const id of done) {
      const o = await page.evaluate(async ([id, sample, q]) => {
        const r = await window.LERecipesPage.light.card(id, sample), cv = r.canvas;
        const small = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h); return c; };
        const enc = async (c) => { const u = new Uint8Array(await (await new Promise((k) => c.toBlob(k, 'image/webp', q))).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
        const d = small(1, 1).getContext('2d').getImageData(0, 0, 1, 1).data;
        return { notes: r.notes, col: [d[0], d[1], d[2]].map((v) => ('0' + v.toString(16)).slice(-2)).join(''), src: window.LE.lighting.look(id).plan.toString(), a: await enc(small(180, 135)), b: await enc(cv) };
      }, [id, ON[id] || 'street-03', Q]);
      if (o.notes.length) { console.error('  FAIL ' + id + ': ' + o.notes.join(' ')); failed++; continue; }
      const a = Buffer.from(o.a, 'base64'), b = Buffer.from(o.b, 'base64');
      fs.writeFileSync(path.join(DEST, id + '.webp'), a); fs.writeFileSync(path.join(DEST, id + '@2x.webp'), b);
      bytes += a.length + b.length; map[id] = [sha(a, b), ON[id] || 'street-03', o.col, sha(o.src.replace(/\r/g, ''))];
    }
  } finally { await browser.close(); server.close(); }
  if (failed) process.exit(1);
  const s = fs.readFileSync(SRC, 'utf8');
  fs.writeFileSync(SRC, s.replace(/(\/\* lightpics:start \*\/\r?\n)[\s\S]*?(\r?\n  \/\* lightpics:end \*\/)/, (m, p, q) => p + '  var PICS = ' + JSON.stringify(Object.fromEntries(Object.keys(map).sort((a, b) => ids.indexOf(a) - ids.indexOf(b)).map((k) => [k, map[k]]))).replace(/\],/g, '],\n    ') + ';' + q));
  console.log(Object.keys(map).length + ' lighting cards, ' + Math.round(bytes / 1024) + ' KB');
})().catch((e) => { console.error(e); process.exit(1); });
