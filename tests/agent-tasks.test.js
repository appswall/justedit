'use strict';
/* Realistic agent tasks through browser agent mode (window.LEAgent), end to end: an Instagram post from a photo with a
   headline exported as PNG and copied to a story size (page.sizes), the cut-out's last polish in one step (cutout.clean),
   and twelve certificates from rows (bulk). docs/AGENT-COVERAGE.md lists what each channel covers. */
const cases = {};

async function session(browser, base, h) {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await h.need(page, ['agentui']);
  await page.waitForFunction(() => window.LEAgent && window.LEStudio && LEAgent._internal.A.ready);
  const p = page.evaluate(() => LEAgent.begin({ name: 'Test agent', task: 'Launch post' }));
  await page.click('.sxa-ask [data-yes]');
  const r = await p;
  h.assert(r.ok, 'begin failed: ' + JSON.stringify(r));
  await page.evaluate(() => LEAgent._person.setSpeed('instant'));
  return page;
}
const apply = (page, ops, o) => page.evaluate(([ops, o]) => LEAgent.apply(ops, o || {}), [ops, o]);
const dataUrlOf = (page, url) => page.evaluate(async (url) => {
  const b = await (await fetch(url)).blob();
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
}, url);
const pngSize = (dataUrl) => { const b = Buffer.from(String(dataUrl).split(',')[1], 'base64'); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };

cases['Instagram post from a photo with a headline, exported as PNG and copied to a story size (page.sizes)'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await dataUrlOf(page, '/assets/photos/collage/arch-01.jpg');
  const old = await page.evaluate(() => LEStudio.scene.layers().map((l) => l.id));
  let r = await apply(page, [{ op: 'page.resize', width: 1080, height: 1350, scaleContent: false }].concat(old.length ? [{ op: 'remove', ids: old }] : []), { label: 'Fresh page' });
  h.assert(r.ok, JSON.stringify(r.errors));
  r = await apply(page, [
    { op: 'add', layer: { id: 'hero', type: 'image', src, x: 0, y: 0, w: 1080, h: 1350, fit: 'cover' } },
    { op: 'add', layer: { id: 'scrim', type: 'shape', shape: 'rectangle', fill: { type: 'linear', colors: ['#00000000', '#000000CC'], angle: 90 }, x: 0, y: 675, w: 1080, h: 675 } },
    { op: 'add', layer: { id: 'title', type: 'text', text: 'Meet the team', font: 'Anton', size: 130, color: '#FFFFFF', x: 'center', y: 1000, w: '86%', h: 220, fit: 'shrink', align: 'center' } }
  ], { label: 'Photo and headline' });
  h.assert(r.ok, JSON.stringify(r.errors));
  const png = await page.evaluate(() => LEAgent.export({ format: 'png' }));
  h.assert(png.ok && pngSize(png.dataUrl || png.url || png.data).w === 1080, 'PNG export: ' + JSON.stringify(png).slice(0, 200));
  r = await apply(page, [{ op: 'page.sizes', sizes: ['ig-story', '1280x720'] }], { label: 'Story and wide copies' });
  h.assert(r.ok, JSON.stringify(r.errors));
  const made = r.results ? r.results[0] : r.summary;
  const s = await page.evaluate(() => LEAgent.state());
  h.assert.equal(s.pages.length, 3, 'three pages');
  h.assert(s.pages[1].width === 1080 && s.pages[1].height === 1920 && s.pages[2].width === 1280, JSON.stringify(s.pages));
  const story = s.design.pages[1].layers, byId = Object.fromEntries(story.map((l) => [l.id, l]));
  h.assert(byId['hero-2'] && byId['hero-2'].w === 1080 && byId['hero-2'].h === 1920, 'the photo covers the story page: ' + JSON.stringify(byId['hero-2'] && [byId['hero-2'].x, byId['hero-2'].y, byId['hero-2'].w, byId['hero-2'].h]));
  h.assert(byId['scrim-2'] && Math.abs(byId['scrim-2'].y + byId['scrim-2'].h - 1920) < 1 && byId['scrim-2'].w === 1080, 'the bottom fade stays at the bottom, full width: ' + JSON.stringify(byId['scrim-2']));
  h.assert(byId['title-2'], 'title copied with id title-2: ' + JSON.stringify(made).slice(0, 300));
  const all = await page.evaluate(() => LEAgent.export({ format: 'pdf', pages: 'all' }));
  h.assert(all.ok && all.pages === 3 && all.text === 'selectable' && all.papers.length === 3 && all.paper === '286 x 357 mm', 'PDF of every page: ' + JSON.stringify(Object.assign({}, all, { dataUrl: '' })));
  const words = await page.evaluate(async (u) => { if (!LE.pdf) await LE.lazy('/assets/js/le-pdf.js'); const d = await LE.pdf.open(await (await fetch(u)).arrayBuffer()); const t = []; for (let i = 0; i < d.pageCount; i++) t.push(await d.text(i)); return JSON.stringify(t); }, all.dataUrl);
  h.assert.equal((words.match(/"text":"Meet the team/g) || []).length, 3, 'the headline is text on every page: ' + words.slice(0, 300));
  const bad = await apply(page, [{ op: 'page.sizes', sizes: ['ig-storyy'] }, { op: 'page.sizes' }]);
  h.assert(!bad.ok && bad.errors.length === 2 && /Did you mean/.test(bad.errors[0].message), JSON.stringify(bad.errors));
  h.assert.noErrors(page);
};

cases['browser names: shipped photos by word and as stock:<id>, papers with a print size, did you mean, and every catalog a hint names exists'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h), cat = (k, q) => page.evaluate(([k, q]) => LEAgent.catalog(k, q), [k, q]);
  const ph = await cat('photos', 'coffee');
  h.assert(ph.ok && ph.items.length > 3 && /^stock:/.test(ph.items[0].ref), JSON.stringify(ph).slice(0, 300));
  let r = await apply(page, [{ op: 'page.resize', size: 'a5' }, { op: 'add', layer: { id: 'cup', type: 'image', src: ph.items[0].ref, x: 0, y: 0, w: 800, h: 600, fit: 'cover' } }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const s = await page.evaluate(() => { const d = LEStudio.doc(), l = d.layers.find((x) => x.id === 'cup'), m = LEStudio.S.mem[l.src]; return { w: d.width, h: d.height, print: d.print, photo: m && m.canvas.width }; });
  h.assert(s.w === 1748 && s.h === 2480 && s.print.w === 148 && s.print.h === 210 && s.photo > 300, JSON.stringify(s));
  r = await apply(page, [{ op: 'add', layer: { type: 'image', src: 'stock:pets-0011' } }, { op: 'make', maker: 'business-card', values: {} }, { op: 'page.resize', size: 'ig-storyy' }]);
  h.assert(!r.ok && r.errors.length === 3 && /pets-011/.test(r.errors[0].message) && /businesscard/.test(r.errors[1].message) && /ig-story/.test(r.errors[2].message), JSON.stringify(r.errors));
  h.assert((await cat('makers', 'visiting card')).items[0].id === 'businesscard' && (await cat('fonts', 'hindi')).items.some((f) => f.name === 'Noto Sans Devanagari') && (await cat('sizes', 'legal')).items[0].width === 2550, 'everyday words');
  /* every catalogue named in a message exists here */
  const src = await (await page.request.get(base + '/assets/js/le-agent.js')).text();
  const kinds = [...new Set([...src.matchAll(/catalog\(["']([a-z]+)["']/g)].map((m) => m[1]).concat((await page.evaluate(() => LEAgent.catalog('nothing').then((x) => x.message))).split('Kinds: ')[1].replace('.', '').split(', ')))];
  for (const k of kinds) { const x = await cat(k, ''); h.assert(!/Unknown catalog/.test(x.message || ''), k + ' is named in a hint: ' + x.message); }
  h.assert(kinds.length > 12, kinds.join());
};

cases['page.turn in the open tab is one undo step; an agent\'s new words are fitted to their box as in the studio'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h), at = () => page.evaluate(() => { const d = LEStudio.doc(), t = d.layers.find((l) => l.id === 'head'); return { w: d.width, h: d.height, size: t.size, th: t.h, rot: t.rotation || 0 }; });
  let r = await apply(page, [{ op: 'page.resize', width: 1080, height: 1350 }, { op: 'add', layer: { id: 'head', type: 'text', text: 'Sale', font: 'Inter', size: 160, x: 90, y: 100, w: 700, h: 200, fit: 'shrink' } }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const a = await at();
  await apply(page, [{ op: 'update', id: 'head', set: { text: 'A much longer headline that needs far less room each' } }]);
  const b = await at();
  const studio = await page.evaluate(() => { const c = LEStudio; c.scene.update('head', { text: 'Sale' }); c.scene.update('head', { text: 'A much longer headline that needs far less room each' }); return c.scene.layers().find((l) => l.id === "head").size; });
  h.assert(b.size < a.size * 0.7 && b.th === 200 && Math.abs(b.size - studio) < 0.5, 'the size the studio gives: ' + JSON.stringify([a, b, studio]));
  r = await apply(page, [{ op: 'page.turn', by: -90 }]);
  const c = await at();
  h.assert(r.ok && c.w === 1350 && c.h === 1080 && c.rot === 270, JSON.stringify([r.errors, c]));
  await page.evaluate(() => LEStudio.scene.undo());
  h.assert.equal((await at()).w, 1080, 'one undo turns it back');
  h.assert.noErrors(page);
};

cases['export: gif and mp4, one file per size, and a picture under maxBytes; the design is not changed'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const ex = (o) => page.evaluate(async (o) => {
    const r = await LEAgent.export(o), all = r.files || [r];
    for (const f of all) if (f.dataUrl) {
      const b = await (await fetch(f.dataUrl)).blob(); f.type = b.type; f.real = b.size;
      if (/^image/.test(b.type)) { const m = await createImageBitmap(b); f.w = m.width; f.h = m.height; }
      if (b.type === 'image/gif') { const u = new Uint8Array(await b.arrayBuffer()); let n = 0; for (let i = 0; i + 3 < u.length; i++) if (u[i] === 0x21 && u[i + 1] === 0xF9 && u[i + 2] === 4) n++; f.blocks = n; }
      delete f.dataUrl;
    }
    return r;
  }, o);
  let r = await apply(page, [{ op: 'page.resize', width: 1080, height: 1350 }, { op: 'add', layer: { id: 'head', type: 'text', text: 'Hello', size: 160, x: 90, y: 100, w: 700 } }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  r = await ex({ format: 'gif' });
  const op = JSON.parse(/(\{"op":"update".*?\}\}\})/.exec(r.message)[1]);
  h.assert(!r.ok && op.id === 'head', 'the example names a layer of this page: ' + r.message);
  const still = await page.evaluate(() => JSON.stringify(LEStudio.doc()));
  r = await ex({ format: 'gif', size: 'small', animate: 'pop' });
  h.assert(r.ok && r.type === 'image/gif' && r.h === 320 && r.height === 320 && r.blocks > 1 && r.length >= 2, 'animate: ' + JSON.stringify(r));
  h.assert.equal(await page.evaluate(() => JSON.stringify(LEStudio.doc())), still, 'only in the film');
  h.assert((await apply(page, [op])).ok, 'the example works');
  r = await ex({ format: 'mp4', size: 'small' });
  h.assert(r.ok ? r.type === 'video/mp4' && r.width === 480 && r.length > 1 : r.code === 'mp4-unavailable' && /gif/.test(r.message), JSON.stringify(r));
  r = await ex({ sizes: ['ig-post', 'ig-story', '1200x628'] });
  h.assert.equal(JSON.stringify(r.files.map((f) => [f.w, f.h])), '[[1080,1080],[1080,1920],[1200,628]]', JSON.stringify(r));
  h.assert.equal(await page.evaluate(() => LEStudio.S.project.pages.length), 1, 'no page was added');
  r = await ex({ maxBytes: '12 KB' });
  h.assert(r.ok && r.type === 'image/jpeg' && r.real <= 12000 && r.w === r.width, JSON.stringify(r));
  r = await ex({ format: 'png', maxBytes: 50000 });
  h.assert(!r.ok && /jpeg or webp/.test(r.message), r.message);
  const an = await page.evaluate(() => LEAgent.catalog('animations', 'typewriter'));
  h.assert(an.ok && an.items.length === 2, JSON.stringify(an));
  h.assert.equal(await page.locator('.sxe-agentjob').count(), 0, 'the progress card is gone');
  /* the person stops a film with Cancel */
  r = await page.evaluate(() => {
new MutationObserver((l, me) => { const b = document.querySelector('.sxe-agentjob button'); if (b) { me.disconnect(); b.click(); } }).observe(document.body, { childList: true, subtree: true });
    return LEAgent.export({ format: 'gif', size: 'full' });
  });
  h.assert(!r.ok && r.code === 'interrupted', JSON.stringify(r).slice(0, 200));
  h.assert.noErrors(page);
  /* a browser without an encoder says so */
  const p2 = await session(browser, base, h);
  await apply(p2, [{ op: "page.resize", width: 400, height: 400 }, { op: 'add', layer: { id: 'x', type: 'shape', shape: 'ellipse', x: 0, y: 0, w: 90, h: 90 } }]);
  r = await p2.evaluate(() => { window.VideoEncoder = undefined; window.MediaRecorder = undefined; return LEAgent.export({ format: 'mp4', animate: 'rise' }); });
  h.assert(!r.ok && r.code === 'mp4-unavailable' && /"gif"/.test(r.message), JSON.stringify(r).slice(0, 300));
};

cases['cut-out polish in one step: cutout.clean drops specks and fills pinholes, one undo step'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  /* a photo (orange disc on a varied backdrop) and a model-like mask with stray specks and pinholes */
  const made = await page.evaluate(() => {
    const W = 600, H = 400, mk = (fn) => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), img = x.createImageData(W, H); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) fn(img.data, (y * W + i) * 4, i, y); x.putImageData(img, 0, 0); return cv.toDataURL('image/png'); };
    const photo = mk((d, j, i, y) => { const inD = (i - 300) ** 2 + (y - 200) ** 2 < 130 ** 2; d[j] = inD ? 230 : 40 + (i % 50); d[j + 1] = inD ? 120 : 160; d[j + 2] = inD ? 40 : 90 + (y % 40); d[j + 3] = 255; });
    const specks = [[30, 30], [560, 40], [40, 360], [570, 370], [100, 200], [520, 200], [300, 30], [300, 380], [150, 60], [450, 340]];
    const holes = [[300, 200], [260, 170], [340, 230]];
    const mask = mk((d, j, i, y) => {
      let a = (i - 300) ** 2 + (y - 200) ** 2 < 130 ** 2 ? 255 : 0;
      if (specks.some(([sx, sy]) => Math.abs(i - sx) <= 3 && Math.abs(y - sy) <= 3)) a = 255;
      if (holes.some(([hx, hy]) => Math.abs(i - hx) <= 1 && Math.abs(y - hy) <= 1)) a = 0;
      d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = a;
    });
    return { photo, mask, specks, holes };
  });
  let r = await apply(page, [{ op: 'add', layer: { id: 'p', type: 'image', src: made.photo, x: 240, y: 340, w: 600, h: 400 } }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  r = await apply(page, [{ op: 'image.cutout', id: 'p', mask: made.mask }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const d0 = await page.evaluate(() => LEStudio.scene._hist.undo.length);
  r = await apply(page, [{ op: 'cutout.clean', id: 'p' }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const res = r.results ? r.results[0] : null;
  h.assert(res && res.removedParts === made.specks.length && res.filledHoles === made.holes.length, 'cleaned: ' + JSON.stringify(res && { removedParts: res.removedParts, filledHoles: res.filledHoles, keptGaps: res.keptGaps }));
  h.assert(res.feedback && res.feedback.metrics.islands.count === 0 && res.feedback.metrics.holes.count === 0, 'feedback after: ' + JSON.stringify(res.feedback && res.feedback.metrics && [res.feedback.metrics.islands, res.feedback.metrics.holes]));
  h.assert.equal(await page.evaluate(() => LEStudio.scene._hist.undo.length), d0 + 1, 'one undo step');
  h.assert.noErrors(page);
};

cases['twelve certificates from rows through LEAgent.bulk (PDF, one page per row)'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  let r = await apply(page, [{ op: 'make', maker: 'certificate', values: {} }]);
  if (!r.ok) {
    r = await apply(page, [{ op: 'add', layer: { id: 'who', type: 'text', text: '{{name}}', size: 90, x: 'center', y: 400, w: '80%', h: 140, fit: 'shrink', align: 'center' } }]);
  } else {
    const ids = await page.evaluate(() => LEStudio.scene.layers().filter((l) => l.type === 'text').map((l) => l.id));
    r = await apply(page, [{ op: 'update', id: ids[0], set: { text: '{{name}}' } }]);
  }
  h.assert(r.ok, JSON.stringify(r.errors));
  const rows = ['Ana', 'Ben', 'Chen', 'Dara', 'Eli', 'Fatima', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kofi', 'Lena'].map((name) => ({ name }));
  const dry = await page.evaluate((rows) => LEAgent.bulk({ rows, output: 'pdf', dryRun: true }), rows);
  h.assert(dry.ok && dry.rows === 12 && dry.mapping.name === 'name', JSON.stringify(dry).slice(0, 300));
  const out = await page.evaluate((rows) => LEAgent.bulk({ rows, output: 'pdf' }), rows);
  h.assert(out.ok && out.count === 12 && out.file && /pdf/.test(out.file.type), JSON.stringify(out).slice(0, 300));
  const pdf = Buffer.from(out.file.data, 'base64').toString('latin1');
  h.assert.equal((pdf.match(/\/Type\s*\/Page[^s]/g) || []).length, 12, 'twelve pages');
  h.assert.noErrors(page);
};

cases['PDF Studio agent mode: the person allows it, sees each change in the bar and undoes it there (sign, fill)'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path');
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  const b64 = fs.readFileSync(path.join(__dirname, 'fixtures', 'pdf-bulk', 'form-template.pdf')).toString('base64');
  await page.waitForFunction(() => window.PS && PS.addFiles && window.LEPdfAgent);
  await page.evaluate(async (b) => { await LE.pdf.ready(); const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Form.pdf', { type: 'application/pdf' })]); }, b64);
  let r = await page.evaluate(() => LEPdfAgent.run('sign', { text: 'Ana Silva' }));
  h.assert(!r.ok && r.code === 'no-session', 'nothing before begin: ' + JSON.stringify(r));
  /* the consent sheet: the person presses Allow */
  const p = page.evaluate(() => LEPdfAgent.begin({ name: 'Test agent', task: 'Sign and fill the form' }));
  await page.waitForSelector('dialog[open] .ps-dlg-foot button[type=submit]');
  const sheet = await page.evaluate(() => { const dl = document.querySelector('dialog[open]'); return { title: dl.querySelector('h2').textContent, text: dl.textContent, buttons: [...dl.querySelectorAll('button')].map((b) => b.textContent) }; });
  h.assert(sheet.title === 'Let an assistant work on this PDF?' && sheet.buttons.join() === 'Not now,Allow' && /Sign and fill the form/.test(sheet.text) && !/—/.test(sheet.text), JSON.stringify(sheet));
  await page.click('dialog[open] .ps-dlg-foot button[type=submit]');
  r = await p;
  h.assert(r.ok, JSON.stringify(r));
  const s0 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s0.ok && s0.pages === 1 && s0.fields.some((f) => f.name === 'name'), JSON.stringify(s0).slice(0, 300));
  const undo0 = await page.evaluate(() => PS.H.undo.length);
  r = await page.evaluate(() => LEPdfAgent.run('fill', { values: { name: 'Ana Silva', employee_id: 'E-17' } }));
  h.assert(r.ok, JSON.stringify(r));
  const s1 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s1.fields.find((f) => f.name === 'name').value === 'Ana Silva', 'the field is filled: ' + JSON.stringify(s1.fields));
  r = await page.evaluate(() => LEPdfAgent.run('sign', { text: 'Ana Silva', page: 1 }));
  h.assert(r.ok && r.report.signed.page === 1, JSON.stringify(r));
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), undo0 + 2, 'two undo steps in the studio\'s own history');
  const bar = await page.evaluate(() => { const b = document.querySelector('.ps-agentbar'); return b && { text: b.textContent, role: b.getAttribute('role'), undo: !b.querySelector('[data-agent-undo]').hidden }; });
  h.assert(bar && /Test agent: Signed page 1/.test(bar.text) && bar.role === 'status' && bar.undo, JSON.stringify(bar));
  /* the person undoes the signature from the bar */
  await page.click('.ps-agentbar [data-agent-undo]');
  h.assert.equal(await page.evaluate(() => PS.H.undo.length), undo0 + 1, 'the signature is undone');
  const s2 = await page.evaluate(() => LEPdfAgent.state());
  h.assert(s2.undone.length === 1 && s2.fields.find((f) => f.name === 'name').value === 'Ana Silva', 'the fill stays: ' + JSON.stringify(s2).slice(0, 300));
  r = await page.evaluate(() => LEPdfAgent.run('protect', { password: 'x' }));
  h.assert(!r.ok && r.code === 'unsupported' && /pdf_tools/.test(r.message), JSON.stringify(r));
  /* Stop assistant ends the session */
  await page.click('.ps-agentbar [data-agent-stop]');
  r = await page.evaluate(() => LEPdfAgent.run('rotate', {}));
  h.assert(!r.ok && r.code === 'no-session', JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['PDF Studio agent mode: numbers the pages and reads them; the offer to read a scan waits while the bar is there (360 px)'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path');
  const page = await h.open(browser, base, '/pdf-studio/', 'small');
  await page.waitForFunction(() => window.PS && PS.addFiles && window.LEPdfAgent);
  const b64 = fs.readFileSync(path.join(__dirname, '..', 'assets', 'samples', 'pdf', 'invoice.pdf')).toString('base64');
  await page.evaluate(async (b) => {
    await LE.pdf.ready();
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 1100;
    const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 1100); x.fillStyle = '#222'; x.font = '40px serif'; x.fillText('Scanned words', 80, 200);
    const scan = await LE.pdf.fromImages([cv], { pageSize: 'a4', margin: 0 });
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    await PS.addFiles([new File([await LE.pdf.insert(bin, scan)], 'Mixed.pdf', { type: 'application/pdf' })]);
  }, b64);
  await page.waitForSelector('.por-offer:not([hidden])', { timeout: 20000 });
  const p = page.evaluate(() => LEPdfAgent.begin({ name: 'Test agent', task: 'Number the pages' }));
  await page.click('dialog[open] .ps-dlg-foot button[type=submit]');
  await p;
  const seen = () => page.evaluate(() => { const vis = (s) => { const e = document.querySelector(s); return !!(e && e.getClientRects().length); }; return { bar: vis('.ps-agentbar'), offer: vis('.por-offer') }; });
  const now = await seen();
  h.assert(now.bar && !now.offer, 'the bar has the place: ' + JSON.stringify(now));
  let r = await page.evaluate(() => LEPdfAgent.run('text', {}));
  h.assert(r.ok && r.report.pages[0].text.untrusted && /INV-0042/.test(r.report.pages[0].text.text) && r.report.pages[1].scanned, JSON.stringify(r).slice(0, 400));
  const undo0 = await page.evaluate(() => PS.H.undo.length);
  r = await page.evaluate(() => LEPdfAgent.run('number', { format: 'Page n of N' }));
  h.assert(r.ok && await page.evaluate(() => PS.H.undo.length) === undo0 + 1, 'one undo step: ' + JSON.stringify(r));
  h.assert(/Test agent: Added page numbers\./.test(await page.evaluate(() => document.querySelector('.ps-agentbar').textContent)), 'the bar says so');
  r = await page.evaluate(() => LEPdfAgent.run('text', { pages: '1' }));
  h.assert(/Page 1 of 2/.test(r.report.pages[0].text.text), 'the number is on the page');
  /* a page that cannot be saved is named, in plain words */
  r = await page.evaluate(async () => { const was = PS.buildPdf; PS.buildPdf = () => Promise.reject(Object.assign(new Error('Page 2 could not be saved.'), { code: 'page-failed', pages: [2] })); const x = await LEPdfAgent.run('number', {}); PS.buildPdf = was; return x; });
  h.assert(!r.ok && r.code === 'page-failed' && r.pages.join() === '2' && r.message === 'Page 2 could not be saved.', JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['browser routes: qr.add, shape.generate, catalog shapegen, and online stock search only after the person turned it on'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  let r = await apply(page, [{ op: 'qr.add', id: 'qr', text: 'https://example.com/menu', size: 280, x: 'right', y: 'bottom' }, { op: 'shape.generate', id: 'art', preset: 'tiles-cobalt', w: 400, x: 40, y: 40 }]);
  h.assert(r.ok, JSON.stringify(r.errors));
  const ls = await page.evaluate(() => LEStudio.scene.layers().filter((l) => l.id === 'qr' || l.id === 'art').map((l) => ({ id: l.id, type: l.type, w: l.w, h: l.h })));
  h.assert(ls.length === 2 && ls.every((l) => l.type === 'svg' && l.w > 0 && l.h > 0), JSON.stringify(ls));
  const cat = await page.evaluate(() => LEAgent.catalog('shapegen', 'bauhaus', { detail: true }));
  h.assert(cat.ok && cat.mixes.length >= 1 && cat.mixes[0].use.op === 'shape.generate', JSON.stringify(cat).slice(0, 200));
  r = await apply(page, [{ op: 'shape.generate', mix: 'bauhaus' }]);
  h.assert(!r.ok && /Did you mean "mix-bauhaus-burst"/.test(r.errors[0].message), JSON.stringify(r.errors));
  /* online libraries: off until the person turns them on; nothing is sent before */
  let sent = 0;
  await page.route(/api\.openverse\.org/, (route) => { sent++; route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result_count: 1, page_count: 1, results: [{ id: 'ov-1', title: 'Red apple', url: 'https://live.staticflickr.com/1/apple.jpg', thumbnail: 'https://api.openverse.org/v1/images/ov-1/thumb/', width: 800, height: 600, creator: 'A. Person', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/', foreign_landing_url: 'https://www.flickr.com/photos/x/1', source: 'flickr', provider: 'flickr' }] }) }); });
  await page.evaluate(() => { try { localStorage.removeItem('le-online-libs'); } catch (e) {} });
  r = await page.evaluate(() => LEAgent.catalog('stock', 'apple'));
  h.assert(!r.ok && r.code === 'consent' && sent === 0, 'off: ' + JSON.stringify(r) + ' sent ' + sent);
  await page.evaluate(() => LE.stock.setConsent('allow'));
  r = await page.evaluate(() => LEAgent.catalog('stock', 'apple'));
  h.assert(r.ok && r.items.length === 1 && r.items[0].license && r.items[0].use.op === 'add' && sent === 1, JSON.stringify(r).slice(0, 400));
  h.assert.noErrors(page);
};

cases['LEAgent: a photo added in one batch is cropped and filled in the next; export takes a page and refuses one that is not there; menu rows as objects'] = async ({ browser, base, h }) => {
  const page = await session(browser, base, h);
  const src = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; c.getContext('2d').fillRect(0, 0, 150, 200); return c.toDataURL('image/png'); });
  const ok = async (ops) => { const r = await apply(page, ops); h.assert(r.ok, JSON.stringify(r.errors || r)); };
  await ok([{ op: 'page.resize', width: 600, height: 400 }, { op: 'add', layer: { id: 'hero', type: 'image', src, x: 0, y: 0, w: 600, h: 400 } }, { op: 'add', layer: { id: 'title', type: 'text', text: 'Hello', x: 40, y: 100, w: 400 } }]);
  await ok([{ op: 'image.crop', id: 'hero', box: { x: 0, y: 0, w: 0.5, h: 0.5 }, units: 'photo' }]);
  await ok([{ op: 'text.behind', text: 'title', photo: 'hero', mask: src }]);
  await ok([{ op: 'image.fill', id: 'hero', src }]);
  await ok([{ op: 'page.add', id: 'two', width: 200, height: 100 }]);
  const ex = (o) => page.evaluate((o) => LEAgent.export(o).then((r) => { delete r.dataUrl; return r; }), o);
  let r = await ex({ pages: 99 });
  h.assert(!r.ok && /There is no page .99.*0 to 1/.test(r.message), JSON.stringify(r));
  r = await ex({ pages: 0 });
  h.assert(r.ok && r.width === 600, 'page 0, not the open one: ' + JSON.stringify(r));
  r = await ex({ pages: 1, scale: 9 });
  h.assert(r.ok && r.width === 800 && /lowered to 4/.test(JSON.stringify(r.warnings)), 'a scale that was lowered is said: ' + JSON.stringify(r));
  await ok([{ op: 'make', maker: 'menu', newPage: true, values: { business: 'Asha', items: [{ name: 'Tea', price: '2.50' }] } }]);
  const text = await page.evaluate(() => JSON.stringify(LEStudio.doc()));
  h.assert(/Tea/.test(text) && !/object Object/.test(text), 'the dish is words');
  h.assert.noErrors(page);
};

module.exports = cases;
