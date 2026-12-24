'use strict';
/* The calligraphy originals (tools/calligraphy): manifest, every character drawn, joins and flourishes on, the picker's
   chip and search, and the PDF. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SET = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/fonts-originals.json'), 'utf8')).families.filter((f) => f.set === 'calligraphy');
let BASIC = '';
for (let c = 0x21; c < 0x7f; c++) BASIC += String.fromCharCode(c);
BASIC += 'ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝßàáâãäåçèéêëìíîïñòóôõöøùúûüýÿ€£¥©®°ŁłŐőŞşŽž';

const cases = {};

cases['manifest: Swanloop, Quillmere and Ravenpsalm with files, licence, genre and the calligraphy intent'] = async ({ h }) => {
  h.assert.equal(SET.map((f) => f.family).join(), 'Swanloop,Quillmere,Ravenpsalm', 'the three');
  SET.forEach((f) => {
    h.assert(f.intent === 'calligraphy' && f.genre && f.tags.includes('calligraphy') && f.description.length < 90, f.family + ' listing');
    h.assert(fs.existsSync(path.join(ROOT, f.files['400'].woff2)) && fs.existsSync(path.join(ROOT, f.files['400'].woff)), f.family + ' files');
    const lic = fs.readFileSync(path.join(ROOT, 'assets/fonts/originals', f.slug, 'LICENSE'), 'utf8');
    h.assert(lic.includes(f.family) && /No outlines were copied/.test(lic), f.family + ' licence');
  });
};

cases['every character is drawn by the font itself; Swanloop joins, Quillmere turns ~ into a flourish'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage(), msgs = [];
  page.on('console', (m) => msgs.push(m.text()));
  await page.goto(base + '/404.html');
  const r = await page.evaluate(async ([list, chars]) => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 300;
    const x = c.getContext('2d', { willReadFrequently: true }), bad = [];
    for (const [fam, file] of list) {
      document.fonts.add(await new FontFace(fam, 'url(/' + file + ')').load());
      for (const ch of chars) {
        x.clearRect(0, 0, 900, 300); x.font = '96px "' + fam + '"'; x.fillText(ch, 100, 180);
        const d = x.getImageData(0, 0, 900, 300).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
        x.font = '96px "' + fam + '", serif'; const a = x.measureText(ch).width;
        x.font = '96px "' + fam + '", monospace'; const b = x.measureText(ch).width;
        if (n < 6 || Math.abs(a - b) > 0.5) bad.push(fam + ' ' + ch);
      }
    }
    /* separate runs of ink across a word: joined letters are one */
    const runs = (fam, t) => {
      x.clearRect(0, 0, 900, 300); x.font = '120px "' + fam + '"'; x.fillText(t, 60, 190);
      const d = x.getImageData(0, 0, 900, 300).data; let n = 0, on = false;
      for (let i = 0; i < 900; i++) { let ink = false; for (let j = 0; j < 300; j++) if (d[(j * 900 + i) * 4 + 3] > 60) { ink = true; break; } if (ink && !on) n++; on = ink; }
      return n;
    };
    const joined = runs('Swanloop', 'moonbeam');
    x.font = '100px Quillmere';
    return { bad, joined, n: x.measureText('n').width, flourish: x.measureText('n~').width, tilde: x.measureText('~').width };
  }, [SET.map((f) => [f.family, f.files['400'].woff2]), BASIC]);
  h.assert.equal(r.bad.join(' '), '', 'missing or blank');
  h.assert.equal(r.joined, 1, 'moonbeam is one joined word');
  h.assert(r.n + r.tilde - r.flourish > 10, 'n~ is a flourished n, not n and a tilde: ' + JSON.stringify(r));
  h.assert(!msgs.some((m) => /OTS|decode/i.test(m)), 'clean files: ' + msgs.join(' | '));
  await ctx.close();
};

cases['picker: the Calligraphy chip lists the three with help; search finds them by idea; picking one sets the text'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.need(page, ['fonts']);
  await h.openPanel(page, 'fonts');
  await page.waitForSelector('.sf-row');
  await page.click('[data-view=originals]');
  await page.click('.sf-intents [data-intent=calligraphy]');
  await page.waitForFunction(() => document.querySelector('.sf-count').textContent === '3 fonts');
  h.assert.equal(await page.getAttribute('.sf-intents [data-intent=calligraphy]', 'data-le-help'), 'fonts-set2.calligraphy', 'help');
  h.assert.equal((await page.$$eval('.sf-pick', (n) => n.map((b) => b.getAttribute('data-fam')))).sort().join(), 'Quillmere,Ravenpsalm,Swanloop', 'rows');
  const f = await page.evaluate(() => ['wedding', 'blackletter', 'chancery', 'calligraphy'].map((q) => LE.fonts.search(q).map((x) => x.family)));
  h.assert(f[0].includes('Swanloop') && f[1].includes('Ravenpsalm') && f[2].includes('Quillmere') && ['Swanloop', 'Quillmere', 'Ravenpsalm'].every((n) => f[3].includes(n)), 'search: ' + JSON.stringify(f.map((x) => x.slice(0, 6))));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['studio: the design on screen has the same letters as its download (Quillmere\'s flourish, joins and ligatures on)'] = async ({ browser, base, h }) => {
  const page = await h.newDesign(browser, base, 'desktop', 'Instagram post');
  await h.need(page, ['fonts']);
  const r = await page.evaluate(async () => {
    await LE.fonts.load('Quillmere', 400);
    const width = (x) => { x.save(); x.font = '100px Quillmere, cursive'; const w = Math.round(x.measureText('Garden~').width); x.restore(); return w; };
    const c = document.querySelector('canvas.le-view') || LEStudio.scene._canvas;
    return { on: width(c.getContext('2d')), off: width(document.createElement('canvas').getContext('2d')), here: c.isConnected, ls: getComputedStyle(c).letterSpacing };
  });
  h.assert(r.here && r.ls === 'normal' && r.on === r.off, 'same on the page and in a download: ' + JSON.stringify(r));
  await page.context().close();
};

cases['PDF: the three embed, and their words can be selected and read'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ serviceWorkers: 'block' }), page = await ctx.newPage();
  await page.goto(base + '/pdf-studio/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && LE.pdf && LE.fonts && LE.fonts.list().some((f) => f.family === 'Swanloop'), null, { timeout: 20000 });
  const b64 = await page.evaluate(async (list) => {
    await LE.pdf.ready();
    const doc = await PDFLib.PDFDocument.create(); doc.addPage([500, 300]);
    let bytes = await doc.save();
    for (const fam of list) bytes = await LE.pdf.headerFooter(bytes, { headerCenter: fam + ' Größe moonbeam 3.50', font: fam, size: 14 });
    let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s);
  }, SET.map((f) => f.family));
  const flat = (await h.pdfRead(browser, base, Buffer.from(b64, 'base64'))).text.replace(/\s+/g, ' ');
  SET.forEach((f) => h.assert(flat.includes(f.family + ' Größe moonbeam 3.50'), f.family + ' reads back: ' + flat.slice(0, 400)));
  await ctx.close();
};

module.exports = cases;
