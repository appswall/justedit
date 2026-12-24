/* PDF Studio saving: a failed or stuck save never hangs behind the progress (it closes and says so, and Cancel stops
   it), saved copies get names that say what changed (contract-signed.pdf, form-filled.pdf, ten-numbered.pdf), split
   files sort in page order (ten-page-01.pdf ... ten-page-10.pdf), and a damaged PDF gets a message that stays. */
'use strict';
const O = require('./lib/pdf-objects.js');

async function studio(h, browser, base, viewport, name) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
  await page.evaluate(async (name) => {
    await LE.pdf.ready();
    const d = await PDFLib.PDFDocument.create();
    for (let i = 0; i < 10; i++) { const p = d.addPage([595, 842]); p.drawText('Page ' + (i + 1), { x: 50, y: 750, size: 30 }); }
    await PS.addFiles([new File([await d.save()], name || 'ten.pdf', { type: 'application/pdf' })]);
  }, name);
  await page.waitForFunction(() => PS.S.pages.length === 10);
  return page;
}
async function saveName(page, fn) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.evaluate(fn || (() => PS.save()))]);
  return { name: dl.suggestedFilename(), path: await dl.path() };
}
const TEXT_LAYER = { id: 't1', type: 'text', name: 'Text', text: 'Hello', x: 50, y: 50, w: 200, h: 30, size: 14, font: 'Plus Jakarta Sans', weight: 400, color: '#000000', rotation: 0, opacity: 1, visible: true };
const cases = {};

cases['a save that fails closes the progress and says so in a message that stays'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await studio(h, browser, base, vp, 'contract.pdf');
    await page.evaluate((l) => {
      PS.S.pages[0].scene = { layers: [l] };
      LE.pdf.build = () => Promise.reject(new Error('Code generation from strings disallowed for this context'));
      window.__res = 'pending';
      PS.save().then((r) => { window.__res = r === null ? 'null' : 'bytes'; });
    }, TEXT_LAYER);
    await page.waitForSelector('dialog[open]');
    h.assert.equal(await page.isVisible('#ps-progress'), false, vp + ': progress closed');
    const text = await page.textContent('dialog[open]');
    h.assert(/Could not add text to this PDF\. Reload the page and try again, or save without the text\./.test(text), vp + ': plain message: ' + text);
    h.assert(!/—/.test(text), 'no em dash');
    await page.waitForTimeout(5000);
    h.assert(await page.isVisible('dialog[open]'), vp + ': the message stays until it is closed');
    h.assert.equal(await page.evaluate(() => window.__res), 'null');
    await page.close();
  }
};

cases['Cancel stops a save that never answers'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'contract.pdf');
  await page.evaluate((l) => {
    PS.S.pages[0].scene = { layers: [l] };
    LE.pdf.build = () => new Promise(() => {});
    window.__res = 'pending';
    PS.save().then((r) => { window.__res = r === null ? 'null' : 'bytes'; });
  }, TEXT_LAYER);
  await page.waitForSelector('#ps-progress:not([hidden])');
  await page.click('#ps-progress .ps-prog-cancel');
  await page.waitForFunction(() => window.__res !== 'pending', null, { timeout: 3000 });
  h.assert.equal(await page.evaluate(() => window.__res), 'null', 'save gave up');
  h.assert.equal(await page.isVisible('#ps-progress'), false, 'progress closed');
  h.assert.equal(await page.$('dialog[open]'), null, 'a cancel is not an error');
};

cases['saved names say what changed; a typed name is kept'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'ten.pdf');
  h.assert.equal((await saveName(page)).name, 'ten.pdf', 'nothing changed: the same name');
  await page.evaluate(() => { PS.S.docTools.pageNumbers = { position: 'bc', format: 'n', start: 1, size: 10, margin: 28, color: '#333333', font: 'Helvetica' }; });
  h.assert.equal((await saveName(page)).name, 'ten-numbered.pdf');
  await page.evaluate(() => {
    PS.S.docTools.pageNumbers = null;
    const c = document.createElement('canvas'); c.width = 120; c.height = 40;
    PS.S.assets.sigtest = c;
    PS.S.pages[0].scene = { layers: [{ id: 's1', type: 'image', name: 'Signature', src: 'sigtest', x: 50, y: 50, w: 120, h: 40, rotation: 0, opacity: 1, visible: true, crop: { x: 0, y: 0, w: 1, h: 1 } }] };
  });
  h.assert.equal((await saveName(page)).name, 'ten-signed.pdf');
  await page.evaluate(() => { const n = document.querySelector('#ps-name'); n.value = 'final copy.pdf'; n.dispatchEvent(new Event('change')); });
  h.assert.equal((await saveName(page)).name, 'final copy.pdf', 'a typed name wins');

  const form = await h.open(browser, base, '/pdf-studio/', 'desktop');
  await form.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
  await form.evaluate(async () => { const b = new Uint8Array(await (await fetch('/tests/fixtures/pdf-office/form.pdf')).arrayBuffer()); await LE.pdf.ready(); await PS.addFiles([new File([b], 'form.pdf', { type: 'application/pdf' })]); });
  await form.evaluate(() => PS.openPanel('forms'));
  await form.waitForSelector('.ps-formhead');
  const before = await form.textContent('.ps-formhead');
  await form.fill('.ps-formlist input[type=text]', 'Jane');
  const after = await form.textContent('.ps-formhead');
  const n = (s) => +(/(\d+) of/.exec(s) || [])[1];
  h.assert.equal(n(after), n(before) + 1, 'the filled counter follows typing: ' + before + ' -> ' + after);
  h.assert.equal((await saveName(form)).name, 'form-filled.pdf');
  h.assert.noErrors(page);
};

cases['split files are zero-padded so they sort in page order'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'ten.pdf');
  const z = await saveName(page, () => PS.splitRanges('1,2,3,4,5,6,7,8,9,10'));
  h.assert.equal(z.name, 'ten-split.zip');
  const names = [...new Set((require('fs').readFileSync(z.path).toString('latin1').match(/ten-page-\d+\.pdf/g) || []))];
  h.assert.equal(names.length, 10, 'ten files: ' + names.join(' '));
  h.assert.equal(names[0], 'ten-page-01.pdf');
  h.assert.equal(names[9], 'ten-page-10.pdf');
  h.assert.equal(names.slice().sort().join(','), names.join(','), 'alphabetical order is page order');
  const one = await saveName(page, () => { PS.S.sel = {}; PS.S.sel[PS.S.pages[2].uid] = 1; PS.extractSelected(); });
  h.assert.equal(one.name, 'ten-page-03.pdf');
};

cases['a damaged PDF gets a message that stays until it is closed'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/pdf-studio/', vp);
    await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
    await page.evaluate(() => PS.addFiles([new File([new TextEncoder().encode('%PDF-1.4 not really a pdf')], 'broken.pdf', { type: 'application/pdf' })]));
    await page.waitForSelector('dialog[open]');
    const text = await page.textContent('dialog[open]');
    h.assert(/This file is not a valid PDF, so it could not be opened\. Try exporting it again from the program that made it\./.test(text), vp + ': ' + text);
    h.assert(/broken\.pdf/.test(text), 'names the file');
    await page.waitForTimeout(5000);
    h.assert(await page.isVisible('dialog[open]'), vp + ': still there after five seconds');
    await page.close();
  }
};

/* ---------- what a saved file holds: read object by object in Node (tests/lib/pdf-objects.js) ---------- */

async function empty(h, browser, base, viewport) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'desktop');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf && PS.addFiles);
  return page;
}
/* Opens files ([{ name, buf }]) in the studio, as a person who picks them. */
async function openFiles(page, files) {
  await page.evaluate(async (list) => {
    await LE.pdf.ready();
    await PS.addFiles(list.map((f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: 'application/pdf' })));
  }, files.map((f) => ({ name: f.name, b64: f.buf.toString('base64') })));
}
async function savedBytes(page, fn) { return require('fs').readFileSync((await saveName(page, fn)).path); }
const titles = (list) => list.map((n) => n.title + '@' + n.page + (n.kids.length ? '(' + titles(n.kids) + ')' : '')).join(' ');

cases['a deleted page leaves nothing in the saved file: words, links and bookmarks go with it'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base);
  await openFiles(page, [{ name: 'report.pdf', buf: await O.make.report({ thirdTitle: 'SECRETWORD plan' }) }]);
  await page.evaluate(() => PS.deletePages([PS.S.pages[2].uid]));
  const out = await savedBytes(page);
  h.assert(!/SECRETWORD/.test(await O.everything(out)), 'the words of page 3 are not in the file');
  h.assert.equal(await O.pageObjects(out), 3, 'three pages and no hidden fourth');
  h.assert.equal(JSON.stringify(await O.links(out)), JSON.stringify([[1, 2, 'uri'], [], []]), 'links to page 3 are gone, the others follow');
  h.assert.equal(titles(await O.outline(out)), 'Chapter one@0(Part two@1) Chapter four – Übersicht@2');
  /* the same for the script calls and for a split */
  const b64 = (await O.make.report({ thirdTitle: 'SECRETWORD plan' })).toString('base64');
  const other = await page.evaluate(async (b) => {
    const u = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), s = (x) => { let r = ''; for (let i = 0; i < x.length; i += 8192) r += String.fromCharCode.apply(null, x.subarray(i, i + 8192)); return btoa(r); };
    return { remove: s(await LE.pdf.deletePages(u.slice(), [2])), extract: s(await LE.pdf.extract(u.slice(), '1-2, 4')), split: s((await LE.pdf.split(u.slice(), '1-2; 3; 4'))[0]) };
  }, b64);
  for (const k of Object.keys(other)) h.assert(!/SECRETWORD/.test(await O.everything(Buffer.from(other[k], 'base64'))), k + ': the words are gone too');
  h.assert.noErrors(page);
};

cases['a saved copy keeps bookmarks, links, title, author, language and page labels, and they follow the pages'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base);
  const src = await O.make.report();
  await openFiles(page, [{ name: 'report.pdf', buf: src }]);
  const same = await savedBytes(page);
  h.assert.equal(JSON.stringify(await O.outline(same)), JSON.stringify(await O.outline(src)), 'the same bookmarks');
  h.assert.equal(JSON.stringify(await O.links(same)), JSON.stringify([[1, 2, 3, 'uri'], [2], [], []]));
  const doc = await O.load(same);
  h.assert.equal(doc.getTitle() + '|' + doc.getAuthor() + '|' + doc.catalog.lookup(O.N('Lang')).decodeText(), 'Yearly report|Asha Rao|en-GB');
  h.assert(/\/S \/r/.test(String(doc.catalog.lookup(O.N('PageLabels')))), 'roman page label kept');
  await page.evaluate(() => { const p = PS.S.pages; p.unshift(p.splice(2, 1)[0]); });
  const moved = await savedBytes(page);
  h.assert.equal(titles(await O.outline(moved)), 'Chapter one@1(Part two@2(Detail three@0)) Chapter four – Übersicht@3');
  h.assert.equal(JSON.stringify(await O.links(moved)), JSON.stringify([[], [2, 0, 3, 'uri'], [0], []]));
  h.assert.noErrors(page);

  const two = await empty(h, browser, base);
  await openFiles(two, [{ name: 'alpha.pdf', buf: await O.make.report({ name: 'A' }) }, { name: 'beta.pdf', buf: await O.make.report({ name: 'B' }) }]);
  const merged = await O.outline(await savedBytes(two));
  h.assert.equal(merged.map((n) => n.title + '@' + n.page + ' ' + n.kids[0].title).join(', '), 'alpha@0 A one, beta@4 B one', 'one group for each file');
};

cases['a redacted word does not come back through a bookmark or the title'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base);
  await openFiles(page, [{ name: 'report.pdf', buf: await O.make.report({ thirdTitle: 'About SECRETWORD', title: 'The SECRETWORD plan' }) }]);
  await page.evaluate(() => { PS.S.pages[2].scene = { layers: [{ id: 'r1', type: 'shape', shape: 'rectangle', name: 'Redaction', redact: true, x: 40, y: 110, w: 260, h: 50, fill: '#000000', rotation: 0, opacity: 1, visible: true }] }; });
  const out = await savedBytes(page);
  h.assert(!/SECRETWORD/.test(await O.everything(out)), 'gone from the page, the bookmark and the title');
  h.assert.equal(titles(await O.outline(out)), 'Chapter one@0(Part two@1(Page 3@2)) Chapter four – Übersicht@3');
  const said = await page.textContent('dialog[open]');
  h.assert(/title had words you covered/.test(said) && /bookmark was renamed/.test(said), 'the person is told: ' + said);
};

cases['fonts and pictures are stored once: 200 pages stay the size they were, also numbered and through the agent watermark'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base);
  const src = await O.make.shared(200);
  await openFiles(page, [{ name: 'long.pdf', buf: src }]);
  await page.waitForFunction(() => PS.S.pages.length === 200);
  const plain = await savedBytes(page);
  h.assert(plain.length <= src.length * 1.15, 'no edits: ' + src.length + ' -> ' + plain.length);
  await page.evaluate(() => { PS.S.docTools.pageNumbers = { position: 'bc', format: 'n', start: 1, size: 10, margin: 28, color: '#333333', font: 'Helvetica' }; });
  const numbered = await savedBytes(page);
  h.assert(numbered.length <= src.length * 1.15, 'numbered: ' + src.length + ' -> ' + numbered.length);
  const marked = await page.evaluate(async (b) => (await LE.pdf.watermark(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), { text: 'DRAFT' })).length, src.toString('base64'));
  h.assert(marked <= src.length * 1.15, 'watermark: ' + src.length + ' -> ' + marked);
  /* first, middle and last page look the same as in the file that was opened */
  const diff = await page.evaluate(async (list) => {
    const docs = await Promise.all(list.map((b) => LE.pdf.open(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))));
    const px = async (d, i) => { const c = await d.render(i, 1); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data; };
    let bad = 0;
    for (const i of [0, 99, 199]) { const a = await px(docs[0], i), b = await px(docs[1], i); for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) bad++; }
    return bad;
  }, [src.toString('base64'), plain.toString('base64')]);
  h.assert.equal(diff, 0, 'the same pixels');
};

cases['a page used twice: a mark on the copy does not show on the original'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base);
  await openFiles(page, [{ name: 'report.pdf', buf: await O.make.report() }]);
  await page.evaluate((l) => { PS.duplicatePages([PS.S.pages[0].uid]); PS.S.pages[1].scene = { layers: [Object.assign({}, l, { text: 'ONLYHERE' })] }; }, TEXT_LAYER);
  const out = await savedBytes(page);
  const texts = await page.evaluate(async (b) => { const d = await LE.pdf.open(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); return [(await d.text(0)).text || JSON.stringify(await d.text(0)), JSON.stringify(await d.text(1))]; }, out.toString('base64'));
  h.assert(!/ONLYHERE/.test(texts[0]) && /ONLYHERE/.test(texts[1]), 'only on the second: ' + texts.join(' | ').slice(0, 300));
};

cases['a page that cannot be written: nothing is downloaded, the page is named, and both ways on work'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small', 'contract.pdf');
  await page.evaluate(() => {
    PS.S.pages[1].scene = { layers: [{ id: 'r1', type: 'shape', shape: 'rectangle', name: 'Redaction', redact: true, x: 40, y: 70, w: 260, h: 50, fill: '#000000', rotation: 0, opacity: 1, visible: true }] };
    const real = HTMLCanvasElement.prototype.getContext;
    window.__full = true;
    HTMLCanvasElement.prototype.getContext = function () { return window.__full && this.width > 1000 ? null : real.apply(this, arguments); };
    window.__downloads = 0;
    const dl = IT.download; IT.download = function () { window.__downloads++; return dl.apply(this, arguments); };
  });
  const err = await page.evaluate(() => LE.pdf.build(PS.S.pages).then(() => 'a file', (e) => e.code + ' ' + e.pages.join()));
  h.assert.equal(err, 'page-failed 2', 'a script gets an error, never a file');
  const saving = page.evaluate(() => PS.save().then((r) => (r ? r.length : 0)));
  await page.waitForSelector('dialog[open]');
  await page.waitForTimeout(300);   /* it opens with a small scale */
  const text = await page.textContent('dialog[open]');
  h.assert(/Page 2 could not be saved/.test(text) && /Nothing was downloaded and your work is safe/.test(text), text);
  h.assert(!/Cannot|undefined|null|fillStyle/.test(text), 'no engine words: ' + text);
  h.assert.equal(await page.isVisible('#ps-progress'), false, 'the progress card is out of the way');
  const buttons = await page.$$eval('dialog[open] .ps-dlg-foot .btn', (l) => l.map((b) => { const r = b.getBoundingClientRect(); return [b.textContent, Math.round(r.height), Math.round(r.width), Math.round(r.top)]; }));
  h.assert(buttons.length === 3 && buttons.every((b) => b[1] >= 44 && b[2] === buttons[0][2]), 'full width, 44 px: ' + JSON.stringify(buttons));
  h.assert(await h.noOverflow(page), 'fits 360 px');
  h.assert.equal(await page.evaluate(() => window.__downloads), 0, 'no download');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] >> text=Save without page 2')]);
  const short = require('fs').readFileSync(await dl.path());
  h.assert.equal(await O.pageObjects(short), 9, 'one page less, and no blank one');
  h.assert(await saving > 0);
  await page.waitForSelector('dialog[open] >> text=not in this copy');
  await page.click('dialog[open] .btn-gold');
  const again = page.evaluate(() => PS.save());
  await page.waitForSelector('dialog[open] button:has-text("Try again")');
  await page.evaluate(() => { window.__full = false; });
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] button:has-text("Try again")')]);
  h.assert.equal(await O.pageObjects(require('fs').readFileSync(await dl2.path())), 10, 'complete once there is memory');
  await again;
};

cases['a signature that cannot be drawn stops the save and is named'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 'contract.pdf');
  const err = await page.evaluate((t) => {
    const bad = { id: 's1', type: 'image', name: 'Signature', src: 'gone', x: 50, y: 50, w: 120, h: 40, rotation: 0, opacity: 1, visible: true };
    PS.S.assets.gone = 'data:image/png;base64,AAAA';
    PS.S.pages[2].scene = { layers: [bad, t] };
    return LE.pdf.build(PS.S.pages, { assets: PS.S.assets }).then(() => 'a file', (e) => e.code + ': ' + e.message);
  }, TEXT_LAYER);
  h.assert.equal(err, 'page-failed: A signature on page 3 could not be saved.');
  page.evaluate(() => PS.save());
  await page.waitForSelector('dialog[open] >> text=Save without the signature');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog[open] >> text=Save without the signature')]);
  h.assert.equal(await O.pageObjects(require('fs').readFileSync(await dl.path())), 10);
  await page.waitForSelector('dialog[open] >> text=A signature on page 3 could not be saved');
};
cases['Hindi, Tamil, Bengali, Arabic, rupee and emoji are saved as they look on screen, and can be searched'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const got = await page.evaluate(async () => {
    const D = 'Plus Jakarta Sans';
    const texts = [['नमस्ते दुकान', D], ['வணக்கம்', D], ['নমস্কার', D], ['مرحبا', D], ['OK 👍', D], ['नमस्ते दुकान', 'Noto Sans Devanagari'], ['नमस्ते दुकान', 'Mukta'], ['₹500 Zażółć', D], ['Hello', D]];
    const layers = texts.map((t, i) => ({ id: 't' + i, type: 'text', name: 'Text', text: t[0], font: t[1], x: 40, y: 40 + i * 70, w: 300, h: 60, size: 28, weight: 400, color: '#102080', rotation: 0, opacity: 1, visible: true, lineHeight: 1.2 }));
    for (const t of texts) await LE.fonts.load(t[1], { weights: [400], text: t[0] });
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-2000px;width:595px;height:842px';
    document.body.appendChild(host);
    const scene = new LE.Scene({ el: host, width: 595, height: 842 });
    scene.load({ v: 1, width: 595, height: 842, background: { type: 'color', color: '#ffffff' }, layers: JSON.parse(JSON.stringify(layers)) });
    const screen = await scene.render(2);
    async function show(bytes) {
      const p = await (await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise).getPage(1);
      const c = document.createElement('canvas'); c.width = 1190; c.height = 1684;
      await p.render({ canvasContext: c.getContext('2d'), viewport: p.getViewport({ scale: 2 }) }).promise;
      return { c, text: (await p.getTextContent()).items.map((i) => i.str).join('|') };
    }
    const saved = await show(await LE.pdf.build([{ blank: { w: 595, h: 842 }, scene: { layers } }], {}));
    /* the share of the ink of `a` that has ink of `b` within 3 of these half points */
    function near(a, b, y) {
      const A = a.getContext('2d').getImageData(60, y, 700, 120).data, B = b.getContext('2d').getImageData(60, y, 700, 120).data;
      const ink = (d, x, r) => x >= 0 && r >= 0 && x < 700 && r < 120 && d[(r * 700 + x) * 4] + d[(r * 700 + x) * 4 + 1] < 330;
      let n = 0, hit = 0;
      for (let r = 0; r < 120; r++) for (let x = 0; x < 700; x++) if (ink(A, x, r)) {
        n++;
        let ok = false;
        for (let e = -5; e <= 5 && !ok; e++) for (let f = -3; f <= 3 && !ok; f++) ok = ink(B, x + f, r + e);
        if (ok) hit++;
      }
      return n ? hit / n : 0;
    }
    const same = texts.map((t, i) => [t.join(', '), near(screen, saved.c, 80 + i * 140), near(saved.c, screen, 80 + i * 140)]);
    const marks = await show(await LE.pdf.build([{ blank: { w: 595, h: 842 } }], { headerFooter: { header: { left: 'शीर्षक' }, footer: { right: 'صفحة {page}' } }, watermark: { text: 'गोपनीय' }, bates: { prefix: '₹-', digits: 3 } }));
    const latin = await LE.pdf.build([{ blank: { w: 595, h: 842 }, scene: { layers: layers.slice(8) } }], {});
    const res = (await PDFLib.PDFDocument.load(latin)).getPage(0).node.Resources().toString();
    return { same, text: saved.text, marks: marks.text, latin: /LeWords|LeText/.test(res) };
  });
  got.same.forEach((s) => h.assert(s[1] > 0.95 && s[2] > 0.95, 'the saved text looks as on screen: ' + s.join(' ')));
  ['नमस्ते दुकान', 'வணக்கம்', 'নমস্কার', 'مرحبا', '👍', '₹500 Zażółć', 'Hello'].forEach((t) => h.assert(got.text.includes(t), 'found by search: ' + t + ' in ' + got.text));
  ['शीर्षक', 'صفحة 1', 'गोपनीय', '₹'].forEach((t) => h.assert(got.marks.includes(t), 'header, footer, watermark and stamp: ' + t + ' in ' + got.marks));
  h.assert(!/\?/.test(got.marks), 'no question marks');
  h.assert.equal(got.latin, false, 'plain text is written as before');
};

cases['a form answered in any script saves, keeps its answers and shows them'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const got = await page.evaluate(async () => {
    const form = new Uint8Array(await (await fetch('/tests/fixtures/pdf-office/form.pdf')).arrayBuffer());
    const names = ['First Name', 'Surname', 'Phone'], want = ['₹500 paid', 'शर्मा', 'Zażółć'];
    const values = {}; names.forEach((n, i) => { values[n] = want[i]; });
    const out = await LE.pdf.fillForm(form, values, {}), flat = await LE.pdf.fillForm(form, values, { flatten: true });
    const f = (await PDFLib.PDFDocument.load(out)).getForm();
    async function draw(bytes) {
      const p = await (await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise).getPage(1), v = p.getViewport({ scale: 1 });
      const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      await p.render({ canvasContext: g, viewport: v, annotationMode: 1 }).promise;
      const inks = names.map((n) => {
        const r = f.getTextField(n).acroField.getWidgets()[0].getRectangle();
        const d = g.getImageData(Math.round(r.x + 3), Math.round(v.height - r.y - r.height + 3), 120, Math.round(r.height - 6)).data;
        let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 140) dark++;
        return dark;
      });
      return { inks, text: (await p.getTextContent()).items.map((i) => i.str).join('|') };
    }
    return { want, kept: names.map((n) => f.getTextField(n).getText()), shown: (await draw(out)).inks, flat: await draw(flat), warn: out.report.warnings };
  });
  h.assert.equal(JSON.stringify(got.kept), JSON.stringify(got.want), 'the answers are kept');
  h.assert.equal(JSON.stringify(got.warn), JSON.stringify([]));
  got.shown.concat(got.flat.inks).forEach((n) => h.assert(n > 40, 'letters are drawn in the field: ' + JSON.stringify([got.shown, got.flat.inks])));
  got.want.forEach((t) => h.assert(got.flat.text.includes(t), 'found in the flat copy: ' + t + ' in ' + got.flat.text));
};
cases['photos go into a PDF as they are: same size, upright, without the place they were taken'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  const got = await page.evaluate(async () => {
    /* a wide photo, red at the left, with noise so it weighs something */
    async function photo(type, clear) {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 800;
      const g = c.getContext('2d'), d = g.createImageData(1200, 800);
      for (let i = 0; i < d.data.length; i += 4) { const x = (i / 4) % 1200, n = Math.random() * 60; d.data[i] = x < 600 ? 190 + n : n; d.data[i + 1] = n; d.data[i + 2] = x < 600 ? n : 190 + n; d.data[i + 3] = clear && i / 4 < 1200 * 400 ? 0 : 255; }
      g.putImageData(d, 0, 0);
      return new Uint8Array(await (await new Promise((r) => c.toBlob(r, type, 0.9))).arrayBuffer());
    }
    function exif(jpg, turn) {
      const note = 'GPS-HOME-ADDRESS', tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0].concat(Array.from(note, (x) => x.charCodeAt(0)));
      const seg = [0xff, 0xe1, 0, 0, 0x45, 0x78, 0x69, 0x66, 0, 0].concat(tiff), len = seg.length - 2; seg[2] = len >> 8; seg[3] = len & 255;
      const out = new Uint8Array(jpg.length + seg.length); out.set(jpg.subarray(0, 2)); out.set(seg, 2); out.set(jpg.subarray(2), 2 + seg.length); return out;
    }
    async function look(bytes) {
      const p = await (await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise).getPage(1), v = p.getViewport({ scale: 0.5 });
      const c = document.createElement('canvas'); c.width = v.width; c.height = v.height; const g = c.getContext('2d');
      await p.render({ canvasContext: g, viewport: v }).promise;
      const at = (x, y) => { const q = g.getImageData(c.width * x | 0, c.height * y | 0, 1, 1).data; return q[0] > 150 && q[1] > 150 ? 'white' : q[0] > q[2] ? 'red' : 'blue'; };
      return { w: Math.round(p.view[2]), h: Math.round(p.view[3]), left: at(0.2, 0.7), right: at(0.8, 0.7), top: at(0.3, 0.2), bottom: at(0.3, 0.8) };
    }
    const jpg = await photo('image/jpeg'), opts = { pageSize: 'fit-image', margin: 0 }, res = {};
    const file = (b, t) => new File([b], 'a', { type: t });
    const flat = await LE.pdf.fromImages([file(exif(jpg, 1), 'image/jpeg')], opts);
    res.grow = flat.length / jpg.length; res.flat = await look(flat); res.notes = new TextDecoder('latin1').decode(flat).includes('GPS-HOME');
    res.turned = await look(await LE.pdf.fromImages([file(exif(jpg, 6), 'image/jpeg')], opts));
    res.clear = await look(await LE.pdf.fromImages([file(await photo('image/png', true), 'image/png')], opts));
    res.webp = await look(await LE.pdf.fromImages([file(await photo('image/webp'), 'image/webp')], opts));
    const built = await LE.pdf.build([{ image: file(jpg, 'image/jpeg'), imageOptions: opts }], {});
    res.built = built.length / jpg.length;
    return res;
  });
  const wide = { w: 900, h: 600, left: 'red', right: 'blue', top: 'red', bottom: 'red' };
  h.assert(got.grow < 1.02 && got.built < 1.02, 'not bigger than the photo: ' + got.grow + ' ' + got.built);
  h.assert.equal(got.notes, false, 'where it was taken stays out of the PDF');
  h.assert.equal(JSON.stringify(got.flat), JSON.stringify(wide));
  h.assert.equal(JSON.stringify(got.webp), JSON.stringify(wide), 'WebP');
  h.assert.equal(JSON.stringify(got.clear), JSON.stringify(Object.assign({}, wide, { top: 'white' })), 'a see-through PNG shows the page');
  h.assert.equal(JSON.stringify(got.turned), JSON.stringify({ w: 600, h: 900, left: 'blue', right: 'blue', top: 'red', bottom: 'blue' }), 'a photo stored on its side stands upright');
};
/* Pages with words and a photo each (noise over a gradient, so it weighs something). */
async function photoPages(page, count) {
  return Buffer.from(await page.evaluate(async (count) => {
    await LE.pdf.ready();
    const d = await PDFLib.PDFDocument.create(), f = await d.embedFont('Helvetica');
    for (let n = 0; n < count; n++) {
      const c = document.createElement('canvas'); c.width = 1400; c.height = 1000;
      const g = c.getContext('2d'), px = g.createImageData(1400, 1000);
      let s = n + 1;
      for (let i = 0; i < px.data.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (i / 5600 / 1000) * 170 + ((s >> 16) & 63); px.data[i] = v; px.data[i + 1] = 200 - v / 2; px.data[i + 2] = 60 + n * 12; px.data[i + 3] = 255; }
      g.putImageData(px, 0, 0);
      const jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92))).arrayBuffer());
      const p = d.addPage([595, 842]);
      p.drawText('Invoice words ' + (n + 1), { x: 50, y: 780, size: 20, font: f });
      p.drawImage(await d.embedJpg(jpg), { x: 50, y: 400, width: 420, height: 300 });
    }
    let bin = ''; const b = await d.save(); for (let i = 0; i < b.length; i += 9000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 9000));
    return btoa(bin);
  }, count), 'base64');
}
cases['Compress makes the photos lighter and leaves the text as text; the estimate is what gets saved'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base, 'phone');
  await page.clock.setFixedTime(new Date('2026-06-01T10:00:00Z'));   /* the time of saving is in the file, and packs a byte or two larger or smaller from one second to the next */
  const src = await photoPages(page, 3);
  await openFiles(page, [{ name: 'photos.pdf', buf: src }]);
  const words = (bytes) => page.evaluate(async (b64) => {
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), isEvalSupported: false }).promise;
    let t = ''; for (let i = 1; i <= doc.numPages; i++) t += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ') + '|';
    return t;
  }, bytes.toString('base64'));
  await page.evaluate(() => { PS.S.docTools.compress = 'small'; });
  const small = await savedBytes(page);
  h.assert(small.length < src.length * 0.5, 'smaller: ' + src.length + ' to ' + small.length);
  h.assert(/Invoice words 1.*Invoice words 2.*Invoice words 3/.test(await words(small)), 'the words can still be selected');
  await page.evaluate(() => PS.openPanel('convert'));
  const card = page.locator('[data-le-help="pdf.tools.compress"]').first();
  await card.locator('button:has-text("Estimate size")').click();
  await page.waitForFunction(() => /made lighter/.test((document.querySelector('.ps-est') || {}).textContent || ''), null, { timeout: 60000 });
  const shown = await page.textContent('.ps-est');
  const want = await page.evaluate((n) => IT.formatBytes(n), small.length);
  h.assert(shown.includes('→ ' + want), 'the estimate is the saved size: ' + shown + ' / ' + want);
  await page.evaluate(() => { PS.S.docTools.compressPictures = true; });
  const flat = await savedBytes(page);
  h.assert(flat.length <= small.length, 'whole pages as pictures are used only when that is smaller');
};
cases['LE.pdf.fromPages: one page at a time, pixel for pixel, never drawn again, and it can be stopped'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  const got = await page.evaluate(async () => {
    const W = 540, H = 675;
    async function design(n, clear) {
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      if (!clear) { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#f6c945'); l.addColorStop(1, '#3a4fd8'); g.fillStyle = l; g.fillRect(0, 0, W, H); }
      g.fillStyle = 'rgba(200,20,60,0.5)'; g.beginPath(); g.arc(270, 300, 150, 0, 7); g.fill();
      g.fillStyle = '#102030'; g.font = '60px sans-serif'; g.fillText('Slide ' + n, 60, 600);
      const under = document.createElement('canvas'); under.width = W; under.height = H; const u = under.getContext('2d');
      u.fillStyle = '#fff'; u.fillRect(0, 0, W, H); u.drawImage(c, 0, 0);
      return { blob: await new Promise((r) => c.toBlob(r, 'image/png')), px: u.getImageData(0, 0, W, H).data };
    }
    const want = [], order = [], res = {};
    const draw = CanvasRenderingContext2D.prototype.drawImage; let drawn = 0;
    const pages = [await design(1), await design(2, true), await design(3)];
    CanvasRenderingContext2D.prototype.drawImage = function () { drawn++; return draw.apply(this, arguments); };
    const bytes = await LE.pdf.fromPages({ count: 3, page: async (i) => { order.push('ask ' + i); want.push(pages[i].px); return { blob: pages[i].blob, width: 405, height: 506.25 }; }, onProgress: (n, t) => order.push('done ' + n + '/' + t) });
    res.drawn = drawn;
    CanvasRenderingContext2D.prototype.drawImage = draw;
    res.order = order.join(', ');
    const doc = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
    res.off = [];
    for (let i = 0; i < 3; i++) {
      const p = await doc.getPage(i + 1), v = p.getViewport({ scale: 4 / 3 }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
      const g = c.getContext('2d'); await p.render({ canvasContext: g, viewport: v }).promise;
      const d = g.getImageData(0, 0, W, H).data; let worst = 0; for (let k = 0; k < d.length; k++) worst = Math.max(worst, Math.abs(d[k] - want[i][k])); res.off.push(worst);
    }
    res.masks = (await PDFLib.PDFDocument.load(bytes)).context.enumerateIndirectObjects().filter((o) => o[1].dict && o[1].dict.get(PDFLib.PDFName.of('SMask'))).length;
    const ac = new AbortController(); let asked = 0;
    res.stopped = await LE.pdf.fromPages({ count: 50, signal: ac.signal, page: async (i) => { asked++; if (i === 1) ac.abort(); return pages[0]; } }).then(() => 'no', (e) => (e.cancelled ? 'yes' : e.message));
    res.asked = asked;
    return res;
  });
  h.assert.equal(got.order, 'ask 0, done 1/3, ask 1, done 2/3, ask 2, done 3/3');
  h.assert.equal(got.drawn, 0, 'no page is drawn a second time');
  h.assert(got.off.every((v) => v <= 1), 'the same pixels: ' + got.off);
  h.assert.equal(got.masks, 1, 'only the see-through page carries a mask');
  h.assert.equal(got.stopped + ' ' + got.asked, 'yes 2');
};

/* ---------- kept on the device (phones: memory, several files, locked files) ---------- */

const kv = (page, fn, arg) => page.evaluate(`(async (arg) => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open('localeditor'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const S = (mode) => d.transaction('kv', mode).objectStore('kv');
  const ask = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  try { return await (${fn.toString()})({ S, ask }, arg); } finally { d.close(); }
})(${JSON.stringify(arg === undefined ? null : arg)})`);

cases['a big file is not copied to check it or to keep it, and every tool still reads the same open file'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base, 'phone');
  const r = await page.evaluate(async () => {
    await LE.pdf.ready();
    const loads = [], load = PDFLib.PDFDocument.load;
    PDFLib.PDFDocument.load = function (b) { loads.push(b.length); return load.apply(this, arguments); };
    const form = new Uint8Array(await (await fetch('/tests/fixtures/pdf-office/form.pdf')).arrayBuffer());
    await PS.addFiles([new File([form], 'form.pdf', { type: 'application/pdf' })]);
    const doc = PS.S.docs[PS.S.pages[0].docId];
    await doc.checked();
    const checks = loads.length;
    await PS.autosave();
    const sum = async () => [...new Uint8Array(await crypto.subtle.digest('SHA-256', doc._bytes))].join();
    const before = await sum(), out = { checks, kept: 0, steps: [] };
    await Promise.all(['edittext', 'forms', 'office', 'security', 'bulk'].map((m) => LE.modules.has(m) ? LE.modules.need(m) : null));
    const step = async (n, f) => { const v = await f(); out.steps.push([n, v, (await sum()) === before]); };
    await step('fill', async () => (await LE.pdf.fillForm(doc, {})).length > 0);
    await step('protect', async () => (await LE.pdfBulk.protect(doc._bytes, { userPassword: 'abc' })).length > 0);
    await step('look inside', async () => (await LE.pdfSecurity.inspect(doc)).ok);
    await step('build', async () => (await PS.buildPdf({})).length > 0);
    await step('compress', async () => (await LE.pdf.compress(doc, 'balanced')).length > 0);
    await step('open again', async () => (await LE.pdf.open(doc._bytes)).pageCount === doc.pageCount);
    return out;
  });
  h.assert.equal(r.checks, 0, 'a file that is not locked is not read a second time to learn it');
  r.steps.forEach((s) => h.assert(s[1] && s[2], s[0] + ' works and leaves the open file as it was: ' + JSON.stringify(r.steps)));
  const kept = await kv(page, async ({ S, ask }) => (await ask(S('readonly').getAll(IDBKeyRange.bound('pdfstudio-doc-', 'pdfstudio-doc-\uffff')))).map((x) => [x.name, x.bytes instanceof File, x.bytes.size]));
  h.assert(kept.length === 1 && kept[0][0] === 'form.pdf' && kept[0][1], 'the chosen file itself is kept: ' + JSON.stringify(kept));
};

/* The start screen again in the same browser, as after closing the tab and coming back. */
async function again(h, page, base) {
  const p = await page.context().newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(e.message));
  await page.close();
  await p.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.PS && PS.addFiles && LE.pdfKeep && document.querySelector('.pst'));
  await p.waitForTimeout(150);
  return p;
}
const named = (page, name) => page.evaluate(async (name) => {
  await LE.pdf.ready();
  const d = await PDFLib.PDFDocument.create(); d.addPage([595, 842]).drawText(name, { x: 50, y: 750, size: 20 });
  await PS.addFiles([new File([await d.save()], name, { type: 'application/pdf' })]);
}, name);
const sign = (page, text) => page.evaluate((l) => { PS.commitPages(() => { PS.S.pages[0].scene = { v: 1, width: 595, height: 842, layers: [l] }; }, 'Text'); return PS.autosave(); }, Object.assign({}, TEXT_LAYER, { text }));
const rows = (page) => page.$$eval('.ps-recent-row', (l) => l.map((r) => r.querySelector('strong').textContent + (r.querySelector('.ps-recent-tag') ? ' *' : '')));
const files = (page) => kv(page, async ({ S, ask }) => (await ask(S('readonly').getAllKeys(IDBKeyRange.bound('pdfstudio-', 'pdfstudio-\uffff')))).length);

cases['recent PDFs: a second PDF does not touch the first, which opens again with its text; Remove and Clear all delete the files'] = async ({ browser, base, h }) => {
  let page = await empty(h, browser, base, 'small');
  await named(page, 'Rent agreement.pdf');
  await sign(page, 'SIGNED BY ME');
  page = await again(h, page, base);
  await named(page, 'Electricity bill.pdf');
  await page.evaluate(() => PS.autosave());
  page = await again(h, page, base);
  h.assert.equal((await rows(page)).join(' | '), 'Electricity bill.pdf | Rent agreement.pdf *');
  const box = await page.evaluate(() => {
    const y = (s) => document.querySelector(s).getBoundingClientRect().top, b = [...document.querySelectorAll('.ps-recent button')].map((x) => x.getBoundingClientRect());
    return { order: y('.pst-drop') < y('.ps-recent') && y('.ps-recent') < y('.pst-jobs'), h: Math.min(...b.map((r) => r.height)), wide: document.documentElement.scrollWidth, words: document.querySelector('.ps-recent').innerText };
  });
  h.assert(box.order && box.h >= 44 && box.wide <= 360, 'between the drop zone and the jobs, 44 px buttons: ' + JSON.stringify(box));
  h.assert(/Not downloaded yet/.test(box.words) && /Kept only on this device\./.test(box.words) && !/—/.test(box.words), box.words);
  await page.click('.ps-recent-row:has-text("Rent agreement") >> text=Open');
  await page.waitForFunction(() => PS.S.pages.length === 1);
  h.assert.equal(await page.evaluate(() => PS.S.pages[0].scene.layers[0].text), 'SIGNED BY ME');
  /* closing keeps it; a download takes the mark away */
  await page.evaluate(() => PS.closeDoc());
  await page.waitForSelector('.ps-recent-row');
  h.assert.equal((await rows(page))[1] || '', 'Rent agreement.pdf *', 'opened and closed with nothing changed');
  await page.click('.ps-recent-row:has-text("Rent agreement") >> text=Open');
  await page.waitForFunction(() => PS.S.pages.length === 1);
  await saveName(page);
  await page.waitForFunction(() => !PS.kept().edited && PS.kept().kept, null, { timeout: 5000 });
  await page.evaluate(() => PS.closeDoc());
  await page.waitForFunction(() => document.querySelectorAll('.ps-recent-row').length === 2 && !document.querySelector('.ps-recent-tag'));
  h.assert.equal(await files(page), 6, 'a row, the work and a file for each');
  await page.click('.ps-recent-row:has-text("Electricity") >> text=Remove');
  await page.waitForFunction(() => document.querySelectorAll('.ps-recent-row').length === 1);
  h.assert.equal(await files(page), 3, 'the file went with its row');
  await page.click('.ps-recent >> text=Clear all');
  await page.click('dialog[open] .btn-gold');
  await page.waitForFunction(() => document.querySelector('.ps-recent').hidden);
  h.assert.equal(await files(page), 0);
  h.assert.equal(page.errors.join(), '');
};

cases['recent PDFs: the sixth takes the place of the oldest downloaded one, never of work that was not downloaded; a full device asks'] = async ({ browser, base, h }) => {
  let page = await empty(h, browser, base, 'phone');
  for (let i = 1; i <= 6; i++) {
    await named(page, 'File ' + i + '.pdf');
    if (i === 1 || i === 2) await sign(page, 'mine ' + i); else await page.evaluate(() => PS.autosave());
    await page.waitForTimeout(60);
    await page.evaluate(() => PS.closeDoc());
  }
  await page.evaluate(() => PS.showRecent());
  h.assert.equal((await rows(page)).join(' | '), 'File 6.pdf | File 5.pdf | File 4.pdf | File 2.pdf * | File 1.pdf *', 'File 3 was the oldest with nothing to lose');
  h.assert.equal(await files(page), 15);
  /* full: downloaded ones make room by themselves, then the person is asked, and No keeps everything */
  await page.evaluate(() => { const put = LE.pdfKeep.putFile; window.__full = 4; LE.pdfKeep.putFile = function () { if (window.__full-- > 0) { const e = new Error('full'); e.quota = true; return Promise.reject(e); } return put.apply(this, arguments); }; });
  await named(page, 'Big.pdf');
  page.evaluate(() => PS.autosave());
  await page.waitForSelector('dialog[open]');
  h.assert(/Space is low\. Remove “File 1\.pdf” from this device\?/.test(await page.textContent('dialog[open]')), await page.textContent('dialog[open]'));
  await page.click('dialog[open] >> text=Keep it');
  await page.waitForFunction(() => /Not kept/.test(document.querySelector('#ps-saved').textContent));
  const left = await page.evaluate(async () => (await LE.pdfKeep.list()).map((r) => r.name).sort().join());
  h.assert.equal(left, 'File 1.pdf,File 2.pdf', 'both signed ones are still there');
};

cases['recent PDFs: the one session of the released version is in the list after the update and opens (files kept as bytes)'] = async ({ browser, base, h }) => {
  let page = await empty(h, browser, base, 'phone');
  const b64 = require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'pdf-office', 'form.pdf')).toString('base64');
  await kv(page, async ({ S, ask }, a) => {
    const s = S('readwrite');
    await ask(s.put({ name: 'Old form.pdf', bytes: Uint8Array.from(atob(a.b64), (c) => c.charCodeAt(0)) }, 'pdfstudio-doc-doc-old-1'));
    await ask(s.put({ at: Date.now() - 3e6, name: 'Old form.pdf', autoName: 'Old form.pdf', docs: ['doc-old-1'], assets: {}, docTools: { compress: 'none' }, formValues: { 'doc-old-1': { 'Full name': 'Asha' } }, flattenForms: false,
      pages: [{ uid: 'p1', docId: 'doc-old-1', pageIndex: 0, rotation: 0, scene: { v: 1, width: 595, height: 842, layers: [a.layer] } }] }, 'pdfstudio-session'));
  }, { b64, layer: TEXT_LAYER });
  page = await again(h, page, base);
  h.assert.equal((await rows(page)).join(), 'Old form.pdf *');
  await page.click('.ps-recent-row >> text=Open');
  await page.waitForFunction(() => PS.S.pages.length === 1);
  const r = await page.evaluate(() => ({ text: PS.S.pages[0].scene.layers[0].text, vals: Object.values(PS.S.formValues)[0] }));
  h.assert(r.text === 'Hello' && r.vals['Full name'] === 'Asha', JSON.stringify(r));
  await page.evaluate(() => { PS.markDirty(); return PS.autosave(); });
  h.assert.equal(await files(page), 3, 'still one row, its work and its file');
};

cases['recent PDFs: the same one open in two tabs makes two, neither writes over the other; work left behind a hidden tab is in'] = async ({ browser, base, h }) => {
  let a = await empty(h, browser, base, 'phone');
  await named(a, 'Lease.pdf');
  await sign(a, 'first');
  const id = await a.evaluate(() => PS.kept().id);
  const b = await a.context().newPage();
  await b.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  await b.evaluate((x) => PS.openKept(x), id);
  await sign(b, 'from b');
  await a.evaluate((l) => { PS.commitPages(() => { PS.S.pages[0].scene.layers[0].text = 'from a'; }, 'Text'); Object.defineProperty(document, 'hidden', { get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await a.waitForFunction(() => PS.kept().kept, null, { timeout: 1500 });
  const texts = await kv(a, async ({ S, ask }) => (await ask(S('readonly').getAll(IDBKeyRange.bound('pdfstudio-s-', 'pdfstudio-s-\uffff')))).map((x) => x.pages[0].scene.layers[0].text).sort().join());
  h.assert.equal(texts, 'from a,from b');
};

/* ---------- protected PDFs (le-pdf-studio.js, "protected PDFs") ---------- */
const LK = require('./lib/locked-pdf.js');
const OPS = (buf) => buf.toString('latin1').indexOf('/Encrypt') > 0;
async function openLocked(page, buf, name, password) {
  const done = openFiles(page, [{ name, buf }]);
  if (password) {
    await page.waitForSelector('#ps-pw');
    await page.fill('#ps-pw', 'wrong');
    await page.click('dialog[open] .btn-gold');
    await page.waitForSelector('dialog[open] .ps-bad');
    h2(await page.textContent('dialog[open]'));
    await page.fill('#ps-pw', password);
    await page.click('dialog[open] .btn-gold');
  }
  await done;
}
function h2(t) { if (!/That password did not work\. Try again\./.test(t)) throw new Error('wrong password message: ' + t); }
const unlocked = (page) => page.waitForFunction(() => { const r = PS.S.pages[0], x = r && PS.S.docs[r.docId]; return x && x.encrypted === false && /Unlocked on this device/.test(document.querySelector('#ps-saved').textContent); }, null, { timeout: 30000 });
/* everything in the "localeditor" store as text, files read out */
const stored = (page) => page.evaluate(async () => {
  const d = await new Promise((res) => { const r = indexedDB.open('localeditor'); r.onsuccess = () => res(r.result); });
  const get = (r) => new Promise((res) => { r.onsuccess = () => res(r.result); });
  const s = d.transaction('kv').objectStore('kv'), [keys, vals] = await Promise.all([get(s.getAllKeys()), get(s.getAll())]);
  const files = [];
  let text = JSON.stringify(vals);
  for (let i = 0; i < keys.length; i++) if (vals[i].bytes && vals[i].bytes.arrayBuffer) { const t = new TextDecoder('latin1').decode(await vals[i].bytes.arrayBuffer()); files.push({ key: keys[i], locked: t.indexOf('/Encrypt') > 0 }); text += t; }
  d.close();
  return { files, text: text + JSON.stringify(Object.assign({}, localStorage)) };
});

cases['a PDF with a password: signed and filled it saves as text, asks about the password once, and nothing unlocked is kept'] = async ({ browser, base, h }) => {
  let page = await empty(h, browser, base, 'phone');
  const form = require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'pdf-office', 'form.pdf'));
  await openLocked(page, await LK.lockedPdf('locked', 'AES-256', form), 'Statement.pdf', LK.OPEN);
  await unlocked(page);
  const field = await page.evaluate(() => { const f = PS.S.fields.filter((x) => x.type === 'text')[0]; PS.S.formValues[f.docId] = { [f.name]: '998877' }; return f.name; });
  await sign(page, 'SIGNED');
  /* without a password */
  const wait = page.waitForEvent('download');
  page.evaluate(() => PS.save());
  await page.waitForSelector('dialog[open]');
  h.assert(/Save with the same password\?/.test(await page.textContent('dialog[open]')), 'asked');
  await page.click('dialog[open] >> text=Save without a password');
  const plain = require('fs').readFileSync(await (await wait).path());
  h.assert(!OPS(plain), 'no lock');
  h.assert.equal(await page.evaluate(() => PS.S.lastSave.report.rasterizedPages.length), 0, 'no page became a picture');
  const now = await LK.readPdf(page, plain), was = await LK.readPdf(page, form);
  now.forEach((p, i) => h.assert(p.text.indexOf(was[i].text.slice(0, 40)) >= 0, 'page ' + (i + 1) + ' is still text'));
  const val = await page.evaluate(async ([b, n]) => (await (await LE.pdf.open(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))).formFields()).filter((f) => f.name === n)[0].value, [plain.toString('base64'), field]);
  h.assert.equal(val, '998877', 'the answer is in the copy');
  /* Edit text works here, and what it made is locked again before it is kept */
  const edited = await page.evaluate(async () => {
    const id = PS.S.pages[0].docId, doc = PS.S.docs[id];
    const nd = await LE.pdf.open(doc._bytes, { name: doc.name });
    PS.S.docs[nd.id] = nd; PS.S.docNames[nd.id] = doc.name;
    const run = await LE.modules.need('edittext').then(() => LE.pdfEditText.apply(doc._bytes, [])).then(() => 'read', (e) => e.message);
    PS.commitPages(() => PS.S.pages.forEach((r) => { if (r.docId === id) r.docId = nd.id; }), 'Edit text');
    await PS.autosave();
    return run;
  });
  h.assert.equal(edited, 'read', 'Edit text reads it');
  const kept = await stored(page);
  h.assert(kept.files.length === 1 && kept.files.every((f) => f.locked), 'only locked files are kept: ' + JSON.stringify(kept.files));
  h.assert(kept.text.indexOf(LK.OPEN) < 0, 'and never the password');
  /* back later: the password is asked for again, and Cancel leaves it in the list */
  page = await again(h, page, base);
  h.assert(/asks for its password/.test(await page.innerText('.ps-recent-row')), 'says so');
  await page.click('.ps-recent-row >> text=Open');
  await page.waitForSelector('#ps-pw');
  await page.click('dialog[open] >> text=Cancel');
  await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  h.assert.equal(await page.evaluate(() => LE.pdfKeep.list().then((l) => l.length)), 1, 'still kept');
  await page.click('.ps-recent-row >> text=Open');
  await page.fill('#ps-pw', LK.OPEN);
  await page.click('dialog[open] .btn-gold');
  await unlocked(page);
  h.assert.equal(await page.evaluate(() => PS.S.pages[0].scene.layers[0].text), 'SIGNED');
  /* with the password */
  const w2 = page.waitForEvent('download');
  page.evaluate(() => PS.save());
  await page.click('dialog[open] >> text=Keep the password');
  const sealed = require('fs').readFileSync(await (await w2).path());
  h.assert(OPS(sealed), 'locked');
  h.assert(/SIGNED/.test((await LK.readPdf(page, sealed, LK.OPEN))[0].text), 'opens with the same password');
  h.assert.equal(await LK.readPdf(page, sealed).then(() => 'open', () => 'shut'), 'shut', 'and not without it');
};

cases['a PDF whose author limited changes asks first; Only read it leaves the lock, going on makes text copies'] = async ({ browser, base, h }) => {
  const buf = await LK.lockedPdf('limits', 'AES-128');
  for (const yes of [false, true]) {
    const page = await empty(h, browser, base, 'small');
    await openLocked(page, buf, 'Limits.pdf');
    await page.waitForSelector('dialog[open]');
    h.assert(/The author limited changes to this PDF/.test(await page.textContent('dialog[open]')), 'asked');
    await page.click('dialog[open] >> text=' + (yes ? 'I may change it' : 'Only read it'));
    if (yes) await unlocked(page); else await page.waitForFunction(() => /Limited by its author/.test(document.querySelector('#ps-saved').textContent));
    const r = await page.evaluate(async () => { const b = await PS.buildPdf({}); await PS.autosave(); return { pics: b.report.rasterizedPages.length }; });
    h.assert(yes ? r.pics === 0 : r.pics > 0, yes + ': ' + JSON.stringify(r));
    h.assert((await stored(page)).files.every((f) => f.locked), 'kept as it came');
    if (yes) h.assert(await page.isVisible('#ps-saved'), 'the phone shows the line under the name');
    await page.close();
  }
};

/* A big file that cannot be made smaller: noise as an attachment. */
async function heavy(buf, mb) {
  const { PDFDocument } = require('../assets/vendor/pdf-lib-crypt.min.js');
  const d = await PDFDocument.load(buf);
  await d.attach(require('crypto').randomBytes(mb * 1048576), 'noise.bin', { mimeType: 'application/octet-stream' });
  return Buffer.from(await d.save());
}
const FORM = () => require('fs').readFileSync(require('path').join(__dirname, 'fixtures', 'pdf-office', 'form.pdf'));
/* gb: what the browser says of its memory (0: it says nothing, as on iPhone). Counts the workers that take a lock off. */
async function device(h, browser, base, gb) {
  const page = await h.open(browser, base, '/404.html', 'phone');
  await page.addInitScript((n) => {
    Object.defineProperty(navigator, 'deviceMemory', { get: () => n || undefined });
    window.__crypt = 0;
    const W = window.Worker; window.Worker = function (u, o) { if (/crypt-worker/.test(u)) window.__crypt++; return new W(u, o); };
  }, gb);
  await page.goto(base + '/pdf-studio/');
  await page.waitForFunction(() => window.PS && window.LE && LE.pdf && PS.addFiles);
  return page;
}
const status = (page) => page.textContent('#ps-saved');
const ask = async (page, button) => { await page.waitForSelector('dialog[open]'); const t = await page.textContent('dialog[open]'); await page.click('dialog[open] >> text=' + button); return t; };

for (const gb of [2, 4, 0]) cases['a big locked PDF on a phone (' + (gb ? gb + ' GB' : 'memory not told') + ') is only read until something needs it unlocked'] = async ({ browser, base, h }) => {
  const page = await device(h, browser, base, gb);
  await openLocked(page, await LK.lockedPdf('locked', 'AES-256', await heavy(FORM(), 11)), 'Big form.pdf', LK.OPEN);
  await page.waitForFunction(() => [...document.querySelectorAll('.pv-img')].some((c) => c.width > 50));
  await page.waitForTimeout(3000);
  h.assert.equal(await status(page), 'Locked. You can read it');
  h.assert(await page.isVisible('#ps-saved'), 'said on the phone too');
  h.assert.equal(await page.evaluate(() => window.__crypt), 0, 'nothing was unlocked');
  if (gb !== 2) return;
  /* every tool that needs the open file asks, and Not now is an answer */
  await page.evaluate(() => Promise.all([LE.modules.need('edittext'), LE.modules.need('forms-studio').catch(() => {}), LE.modules.need('ocr-panel').catch(() => {})]).catch(() => {}));
  await page.click('.ps-chip >> text=Edit text');
  let t = await ask(page, 'Not now');
  h.assert(/Unlock this PDF to change its text\?.*11 MB.*Recent PDFs/.test(t), 'says what and why: ' + t);
  await page.waitForTimeout(300);
  h.assert.equal(await page.evaluate(() => [PS.S.tool, PS.S.docs[PS.S.pages[0].docId].encrypted, document.querySelectorAll('dialog[open]').length].join()), 'select,true,0');
  /* saving without unlocking, with an answer in the form: said, and pages become pictures */
  await page.evaluate(() => { const f = PS.S.fields.filter((x) => x.type === 'text')[0]; PS.S.formValues[f.docId] = { [f.name]: '998877' }; PS.markDirty(); });
  const save = async (steps) => { const w = page.waitForEvent('download'); page.evaluate(() => { PS.save(); }); const said = []; for (const b of steps) said.push(await ask(page, b)); return { said, buf: require('fs').readFileSync(await (await w).path()), pics: await page.evaluate(() => PS.S.lastSave.report.rasterizedPages.length) }; };
  let r = await save(['Save without a password', 'Save pages as pictures']);
  h.assert(/each page becomes a picture.*answers typed into its form are left out/.test(r.said[1]), r.said[1]);
  h.assert(r.pics > 0 && await page.evaluate(() => window.__crypt) === 0, 'pictures, and still nothing unlocked');
  /* closing the question saves nothing */
  page.evaluate(() => { PS.save(); });
  await ask(page, 'Not now');
  await page.waitForFunction(() => /Save cancelled/.test((document.querySelector('.toast') || {}).textContent));
  /* back later from Recent PDFs: it is not unlocked by itself there either */
  await page.evaluate(() => PS.autosave());
  const next = await again(h, page, base);
  await next.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }));
  await next.reload();
  await next.click('.ps-recent-row >> text=Open');
  await next.fill('#ps-pw', LK.OPEN);
  await next.click('dialog[open] .btn-gold');
  await next.waitForFunction(() => document.querySelector('#ps-saved').textContent === 'Locked. You can read it');
  await next.waitForTimeout(1500);
  h.assert(await next.evaluate(() => PS.S.docs[PS.S.pages[0].docId].encrypted), 'still locked');
  /* unlocking when saving: text, and the answer is in it */
  const w = next.waitForEvent('download');
  next.evaluate(() => { PS.save(); });
  await ask(next, 'Save without a password');
  await ask(next, 'Unlock and save');
  const buf = require('fs').readFileSync(await (await w).path());
  h.assert.equal(await next.evaluate(() => PS.S.lastSave.report.rasterizedPages.length), 0, 'no pictures');
  h.assert(/\S{3}/.test((await LK.readPdf(next, buf))[0].text), 'text');
  h.assert(await next.evaluate(async (b) => (await (await LE.pdf.open(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))).formFields()).some((f) => f.value === '998877'), buf.toString('base64')), 'with the answer');
  h.assert.equal(await status(next).then((x) => /^Saved|Unlocked/.test(x)), true);
  h.assert((await stored(next)).files.every((f) => f.locked), 'only the locked file is kept');
};
cases['a big locked PDF: Edit text, Build a form, Make editable and OCR ask first; a stronger phone and a small file do not wait'] = async ({ browser, base, h }) => {
  const big = await LK.lockedPdf('locked', 'AES-256', await heavy(FORM(), 11));
  const page = await device(h, browser, base, 2);
  await openLocked(page, big, 'Big form.pdf', LK.OPEN);
  await page.waitForFunction(() => /You can read it/.test(document.querySelector('#ps-saved').textContent));
  await page.evaluate(async () => { for (const id of ['edittext', 'editable', 'forms-studio', 'ocr']) await LE.modules.need(id).catch(() => {}); });
  const mods = [
    ['to change its text', () => { PS.editText.start(); }],
    ['to change its text', () => { PS.editable.run({ scope: 'all' }); }],
    ['to make it searchable', () => { PS.ocr.run({ all: true }); }],
    ['to build a form', () => { PS.openPanel('forms'); setTimeout(() => [...document.querySelectorAll('.ps-pane[data-pane="forms"] button')].filter((b) => /Build a form/.test(b.textContent))[0].click(), 400); }]
  ];
  for (const [what, go] of mods) { await page.evaluate(go); await page.waitForSelector('dialog[open]', { timeout: 6000 }).catch(() => { throw new Error('no question: ' + what); }); const t = await ask(page, 'Not now'); h.assert(t.indexOf(what) > 0, what + ': ' + t); await page.waitForTimeout(200); }
  /* and Unlock it goes on to the tool */
  await page.evaluate(() => { PS.editText.start(); });
  await ask(page, 'Unlock it');
  await page.waitForFunction(() => PS.S.tool === 'edittext' && PS.S.docs[PS.S.pages[0].docId].encrypted === false, null, { timeout: 30000 });
  h.assert.equal(await status(page), 'Unlocked on this device');
  await page.context().close();
  const strong = await device(h, browser, base, 8);
  await openLocked(strong, big, 'Big form.pdf', LK.OPEN);
  await unlocked(strong);
  await strong.context().close();
  const small = await device(h, browser, base, 2);
  await openLocked(small, await LK.lockedPdf('locked', 'AES-256'), 'Small.pdf', LK.OPEN);
  await unlocked(small);
};

/* The four other places that need the file without its lock: each asks first, and "Not now" leaves everything as it was. */
const ASKERS = [
  ['Protect (a copy to send)', 'to do this', async (page) => { await page.evaluate(async () => { PS.openPanel('security'); }); await page.waitForFunction(() => PS.security && PS.security.go); await page.evaluate(() => PS.security.go('send')); await page.click('[data-sec-run="send"]'); }],
  ['Bulk (the open document)', 'to do this', async (page) => { await page.evaluate(() => PS.openPanel('bulk')); await page.click('[data-job="protect"]'); await page.locator('input[type="password"]:visible').first().fill('another-test-value'); const second = page.locator('input[type="password"]:visible').nth(1); if (await second.count()) await second.fill('another-test-value'); await page.locator('button:visible', { hasText: 'Protect PDF' }).first().click(); }],
  ['Split', 'to split it', async (page) => { await page.evaluate(async () => { await LE.modules.need('pages').catch(() => {}); PS.openPanel('pages'); }); await page.waitForFunction(() => PS.splitRanges); await page.evaluate(() => { PS.splitRanges('1'); }); await ask(page, 'Keep the password'); }],
  ['Find and replace', 'to change its text', async (page) => { await page.evaluate(async () => { await LE.modules.need('edittext'); PS.editText.state.find.q = 'Name'; PS.editText.replaceAll(); }); }]
];
cases['a big locked PDF: Protect, Bulk, Split and find and replace ask before unlocking, and Not now leaves it locked'] = async ({ browser, base, h }) => {
  const big = await LK.lockedPdf('locked', 'AES-256', await heavy(FORM(), 11));
  for (const [name, what, go] of ASKERS) {
    const page = await device(h, browser, base, 2);
    await openLocked(page, big, 'Big form.pdf', LK.OPEN);
    await page.waitForFunction(() => /You can read it/.test(document.querySelector('#ps-saved').textContent));
    await go(page);
    await page.waitForSelector('dialog[open]', { timeout: 20000 }).catch(() => { throw new Error('no question: ' + name); });
    const t = await ask(page, 'Not now');
    h.assert(t.indexOf('Unlock this PDF ' + what + '?') >= 0, name + ': ' + t);
    await page.waitForTimeout(500);
    h.assert.equal(await page.evaluate(() => [PS.S.docs[PS.S.pages[0].docId].encrypted, window.__crypt, document.querySelectorAll('dialog[open]').length].join()), 'true,0,0', name + ': nothing was unlocked');
    await page.context().close();
  }
};

cases['an agreed unlock that fails half way leaves the locked file open and usable'] = async ({ browser, base, h }) => {
  const page = await device(h, browser, base, 2);
  await openLocked(page, await LK.lockedPdf('locked', 'AES-256', await heavy(FORM(), 11)), 'Big form.pdf', LK.OPEN);
  await page.waitForFunction(() => /You can read it/.test(document.querySelector('#ps-saved').textContent));
  /* the worker answers "failed" when asked to take the lock off: by then the reader has already let go of the file */
  await page.evaluate(() => {
    const W = window.Worker;
    window.__real = W;
    window.Worker = function (u, o) { const w = new W(u, o); if (/crypt-worker/.test(u)) { const post = w.postMessage.bind(w); w.postMessage = (m) => (m.op === 'unlock' ? setTimeout(() => w.onmessage({ data: { ok: false, error: 'test: no memory' } })) : post(m)); } return w; };
  });
  await page.evaluate(() => { PS.unlockFor('to change its text').then((ok) => { window.__went = ok; }); });
  await ask(page, 'Unlock it');
  await page.waitForFunction(() => window.__went === false, null, { timeout: 30000 });
  const r = await page.evaluate(async () => { const doc = PS.S.docs[PS.S.pages[0].docId]; return { locked: doc.encrypted, text: (await doc.text(0)).text.length, said: document.querySelector('#ps-saved').textContent }; });
  h.assert(r.locked && r.text > 0 && r.said === 'Still locked', 'still open and readable: ' + JSON.stringify(r));
  /* and it can be unlocked afterwards */
  await page.evaluate(() => { window.Worker = window.__real; PS.unlockFor('to change its text'); });
  await page.waitForSelector('dialog[open]', { timeout: 6000 }).catch(() => {});
  if (await page.locator('dialog[open]').count()) await ask(page, 'Unlock it');
  await page.waitForFunction(() => PS.S.docs[PS.S.pages[0].docId].encrypted === false, null, { timeout: 30000 });
  h.assert.equal(await status(page), 'Unlocked on this device');
  await page.context().close();
};

cases['Edit text on a PDF with a password, by hand: a word is changed, saved with the same password, and is text when opened again'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base, 'desktop');
  await openLocked(page, await LK.lockedPdf('locked', 'AES-256'), 'Agreement.pdf', LK.OPEN);
  await unlocked(page);
  await page.click('.ps-chip >> text=Edit text');
  await page.click('.pv-page .pet-box >> nth=1');
  await page.waitForSelector('.pet-ed .pet-ta');
  const was = await page.textContent('.pet-ta');
  h.assert(/^This Services Agreement/.test(was), 'the paragraph: ' + was);
  await page.click('.pet-ta');
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Control+Shift+ArrowRight');
  await page.keyboard.type('Zebra ');
  await page.click('.pet-apply');
  await page.waitForFunction(() => !document.querySelector('.pet-ed'), null, { timeout: 30000 });
  const w = page.waitForEvent('download');
  await page.click('[data-act="save"]');
  await ask(page, 'Keep the password');
  const buf = require('fs').readFileSync(await (await w).path());
  h.assert(OPS(buf), 'locked');
  h.assert.equal(await LK.readPdf(page, buf).then(() => 'open', () => 'shut'), 'shut', 'asks for the password');
  await page.evaluate(() => PS.autosave());
  h.assert((await stored(page)).files.every((f) => f.locked), 'the edited file is kept locked');
  const next = await empty(h, browser, base, 'desktop');
  await openLocked(next, buf, 'Agreement.pdf', LK.OPEN);
  await unlocked(next);
  const text = (await next.evaluate(() => PS.S.docs[PS.S.pages[0].docId].text(0))).text;
  h.assert(/Zebra Services Agreement is made/.test(text) && !/This Services Agreement is made/.test(text), 'the new word is text: ' + text.slice(0, 200));
};

cases['a lock that is not a password says so; one that cannot be taken off still reads, signs and saves'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base, 'phone');
  const open = await LK.lockedPdf('open', 'AES-128');
  const cert = Buffer.from(open.toString('latin1').replace('/Standard', '/Adobe.PS'), 'latin1');
  h.assert(cert.indexOf('/Adobe.PS') > 0, 'made');
  const add = (b, n) => page.evaluate(([x, name]) => { PS.addFiles([new File([Uint8Array.from(atob(x), (c) => c.charCodeAt(0))], name, { type: 'application/pdf' })]); }, [b.toString('base64'), n]);
  await add(cert, 'Tax notice.pdf');
  h.assert(/Tax notice\.pdf.*certificate.*without the lock/.test(await ask(page, 'Close')), 'explained');
  h.assert.equal(await page.evaluate(() => PS.S.pages.length), 0);
  /* the reader opens it, but the lock does not come off */
  await page.route(/le-pdf-crypt-worker\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: "self.onmessage=function(e){self.postMessage(e.data.op==='encryptionInfo'?{ok:true,value:{encrypted:true,filter:'Other.Kind'}}:{ok:false,error:'no'})};self.postMessage({ready:true});" }));
  await add(open, 'Odd lock.pdf');
  await page.waitForFunction(() => document.querySelector('#ps-saved').textContent === 'Still locked');
  h.assert(/cannot be taken off here.*saved as pictures/.test(await page.textContent('.toast')), 'said');
  await sign(page, 'SIGNED');
  const w = page.waitForEvent('download');
  page.evaluate(() => { PS.save(); });
  await w;
  h.assert(await page.evaluate(() => PS.S.lastSave.report.rasterizedPages.length) > 0, 'saved, as pictures');
  await page.click('dialog[open] .btn-gold', { timeout: 2000 }).catch(() => {});
  await page.evaluate(() => { PS.setTool('edittext'); });
  h.assert(/cannot be unlocked here/.test(await ask(page, 'Close')), 'Edit text explains itself');
};

cases['an answer being typed goes on when the Fill panel is drawn again'] = async ({ browser, base, h }) => {
  const page = await empty(h, browser, base, 'phone');
  await openFiles(page, [{ name: 'form.pdf', buf: FORM() }]);
  await page.evaluate(() => PS.openPanel('forms'));
  const box = '.ps-formlist input[type=text]';
  await page.waitForSelector(box);
  await page.click(box);
  await page.keyboard.type('Jae');
  await page.keyboard.press('ArrowLeft');
  await page.evaluate(() => { PS.onFields(); });
  await page.keyboard.type('n');
  await page.evaluate(() => { PS.panels.forms.render(); });
  await page.waitForTimeout(100);
  h.assert.equal(await page.inputValue(box), 'Jane', 'the words and the caret stay');
  h.assert(/Jane/.test(await page.evaluate(() => JSON.stringify(PS.S.formValues))), 'and are kept');
};

cases['a locked PDF handed over from a tool page asks for its password and goes on to the job'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  await page.waitForFunction(() => window.LE && LE.handoff);
  await page.evaluate((b) => LE.handoff.put(new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: 'application/pdf' }), { name: 'Handed.pdf', from: 'merge-pdf' }), (await LK.lockedPdf('locked', 'AES-256')).toString('base64'));
  await page.goto(base + '/pdf-studio/?from=convert&panel=sign');
  await page.waitForSelector('#ps-pw');
  await page.fill('#ps-pw', LK.OPEN);
  await page.click('dialog[open] .btn-gold');
  await unlocked(page);
  await page.waitForFunction(() => PS.S.panel === 'sign');
};

module.exports = cases;
