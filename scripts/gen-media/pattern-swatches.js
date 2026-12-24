/* Squares of the product's own patterns for the pattern maker's hero (scripts/gen-media/hero-art.py, a_pattern_maker), drawn by
   the pattern studio itself so the picture shows what it really makes.
     node scripts/gen-media/pattern-swatches.js <folder> <id>[@size] ...     -> <folder>/<id>.png, 1000 x 1000
   id: any ?pattern= id of the studio (bauhaus-blue, gingham, g-moonlight…); size: how large the pattern is, 1 as in the studio. */
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../../tests/lib/harness');

(async () => {
  const [dir, ...ids] = process.argv.slice(2);
  fs.mkdirSync(dir, { recursive: true });
  const { server, base } = await h.serve();
  const browser = await h.chromium.launch();
  try {
    const page = await h.open(browser, base, '/pattern-maker/studio/', 'desktop', { deviceScaleFactor: 1 });
    await page.evaluate(() => window.LEPatternStudio.all);
    for (const x of ids) {
      const [id, k] = x.split('@');
      const b64 = await page.evaluate(async ([i, z]) => {
        const S = window.LEPatternStudio;
        S.setSize(Math.round(1080 / z), Math.round(1080 / z));
        await S.open(i);
        const im = await createImageBitmap(await S.png()), cv = document.createElement('canvas');
        cv.width = cv.height = 1000;
        const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, 1000, 1000);
        return cv.toDataURL('image/png').split(',')[1];
      }, [id, Number(k) || 1]);
      fs.writeFileSync(path.join(dir, id + '.png'), Buffer.from(b64, 'base64'));
    }
  } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
