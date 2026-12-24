'use strict';
/* Protected PDFs on the tool pages (le-tool-open.js, docs/SITE.md "Protected PDFs on the tool pages"). Files that open
   without a password but are encrypted used to come out of Merge and Convert to PDF as blank pages, under a success
   message; the page tools turned them away. Every case compares the pages that come out with the pages that went in. */
const fs = require('fs');
const path = require('path');
const L = require('./lib/locked-pdf');
const cases = {};
const LETTER = path.join(__dirname, 'fixtures', 'pdf-office', 'bundle-letter.pdf');
const PICK = '.tl-drop input[type=file]';
const ALGS = ['RC4-128', 'AES-128', 'AES-256'];
const ENGINE = /le-tool-open|le-pdf-bulk|le-pdf\.js|pdf-lib-crypt/;

async function open(browser, base, h, url, vp) {
  const page = await h.open(browser, base, url, vp || 'desktop', { acceptDownloads: true });
  page.reqs = [];
  page.on('request', (r) => page.reqs.push(r.url()));
  return page;
}
const cardsRead = (page) => page.waitForFunction(() => { const c = document.querySelectorAll('#list > li'); return c.length && ![].some.call(c, (x) => x.classList.contains('is-busy')); }, null, { timeout: 30000 });
function samePages(h, got, want, what) {
  h.assert.equal(got.length, want.length, what + ': pages');
  want.forEach((w, i) => {
    h.assert.equal(got[i].text, w.text, what + ': text of page ' + (i + 1));
    h.assert(Math.abs(got[i].ink - w.ink) <= Math.max(20, w.ink * 0.02), what + ': page ' + (i + 1) + ' has ' + got[i].ink + ' dark pixels, the original ' + w.ink);
  });
}

cases['merge: encrypted files that open without a password keep their text and pictures (RC4-128, AES-128, AES-256)'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/merge-pdf/');
  const plain = await L.readPdf(page, fs.readFileSync(L.PLAIN)), letter = await L.readPdf(page, fs.readFileSync(LETTER));
  h.assert(plain[0].text.length > 40 && plain[0].ink > 200, 'the fixture has text to lose');
  const files = [L.upload('letter.pdf', fs.readFileSync(LETTER))];
  for (const a of ALGS) files.push(L.upload(a + '.pdf', await L.lockedPdf('open', a)));
  await page.setInputFiles(PICK, files);
  await cardsRead(page);
  h.assert.equal(await page.locator('#list .is-error').count(), 0, 'no file is left out');
  h.assert.equal((await page.textContent('#mergeBtn')).trim(), 'Merge 4 PDFs');
  const got = await h.capture(page, () => page.click('#mergeBtn'));
  samePages(h, await L.readPdf(page, got.buf), letter.concat(plain, plain, plain), 'merged');
  h.assert(/Merged|\.pdf/.test(await page.textContent('#note')) && await page.locator('#note .tl-done').count() === 1, 'the done card shows');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['merge: normal PDFs load nothing extra; a file that cannot be decrypted is left out and named'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/merge-pdf/');
  await page.setInputFiles(PICK, [LETTER, L.PLAIN]);
  await cardsRead(page);
  await h.capture(page, () => page.click('#mergeBtn'));
  h.assert.equal(page.reqs.filter((u) => ENGINE.test(u)).length, 0, 'scripts loaded for a normal merge: ' + page.reqs.filter((u) => ENGINE.test(u)).join(', '));
  /* Break the encryption library: the file cannot be decrypted, so it must not reach the merge. */
  await page.route(/pdf-lib-crypt/, (r) => r.fulfill({ contentType: 'text/javascript', body: '/* no library */' }));
  await page.setInputFiles(PICK, L.upload('sealed.pdf', await L.lockedPdf('open', 'AES-128')));
  await cardsRead(page);
  const bad = page.locator('#list .is-error');
  h.assert.equal(await bad.count(), 1);
  const t = await bad.innerText();
  h.assert(/sealed\.pdf/.test(t) && /protected in a way we cannot open\. It will be left out/.test(t), 'the card says why: ' + t);
  h.assert(/1 left out/.test(await page.textContent('#sum')), 'the count leaves it out');
  h.assert.equal((await page.textContent('#mergeBtn')).trim(), 'Merge 2 PDFs');
  await page.context().close();
};

cases['merge: pages that come out empty are caught before anything is saved, and the file is named'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/merge-pdf/');
  await page.setInputFiles(PICK, [LETTER, L.PLAIN]);
  await cardsRead(page);
  /* Stand in for any future way of losing a page: the copy of the second file arrives with no content. */
  await page.evaluate(() => {
    const P = PDFLib.PDFDocument.prototype, was = P.copyPages; let n = 0;
    P.copyPages = async function (src, idx) { const out = await was.call(this, src, idx); if (++n === 2) out.forEach((p) => p.node.delete(PDFLib.PDFName.of('Contents'))); return out; };
  });
  let saved = false; page.on('download', () => { saved = true; });
  await page.click('#mergeBtn');
  await page.waitForSelector('#note .tl-error');
  h.assert(/Could not merge contract-v1\.pdf/.test(await page.textContent('#note')), 'the card names the file: ' + await page.textContent('#note'));
  await page.waitForTimeout(400);
  h.assert(!saved, 'a file with empty pages was saved');
  await page.context().close();
};

cases['merge on a sharp phone screen: a scanned page with only a small mark on it is a valid page and merges'] = async ({ browser, base, h }) => {
  const { PDFDocument, rgb } = require('../assets/vendor/pdf-lib-crypt.min.js');
  /* A page that is a picture with one small black square of side pt points: no text, next to no ink. */
  const scan = async (pt) => { const d = await PDFDocument.create(); d.addPage([595, 842]).drawRectangle({ x: 290, y: 30, width: pt, height: pt, color: rgb(0, 0, 0) }); return Buffer.from(await d.save()); };
  for (const dpr of [3, 1]) {
    const page = await h.open(browser, base, '/merge-pdf/', 'small', { acceptDownloads: true, deviceScaleFactor: dpr });
    const files = [L.upload('normal.pdf', await L.pages(2))];
    for (const pt of [3, 4, 5, 6, 7, 9]) files.push(L.upload('scan-' + pt + '.pdf', await scan(pt)));
    await page.setInputFiles(PICK, files);
    await cardsRead(page);
    const got = await h.capture(page, () => page.click('#mergeBtn'));
    h.assert.equal((await L.readPdf(page, got.buf)).length, 8, 'every page is in the merged file, screen density ' + dpr);
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['merge: a scanned page that comes out empty is still caught on a sharp phone screen'] = async ({ browser, base, h }) => {
  const { PDFDocument, rgb } = require('../assets/vendor/pdf-lib-crypt.min.js');
  const d = await PDFDocument.create(); d.addPage([595, 842]).drawRectangle({ x: 100, y: 300, width: 300, height: 200, color: rgb(0.1, 0.1, 0.1) });
  const page = await h.open(browser, base, '/merge-pdf/', 'small', { acceptDownloads: true, deviceScaleFactor: 3 });
  await page.setInputFiles(PICK, [L.upload('normal.pdf', await L.pages(2)), L.upload('scan.pdf', Buffer.from(await d.save()))]);
  await cardsRead(page);
  await page.evaluate(() => {
    const P = PDFLib.PDFDocument.prototype, was = P.copyPages; let n = 0;
    P.copyPages = async function (src, idx) { const out = await was.call(this, src, idx); if (++n === 2) out.forEach((p) => p.node.delete(PDFLib.PDFName.of('Contents'))); return out; };
  });
  await page.click('#mergeBtn');
  await page.waitForSelector('#note .tl-error');
  h.assert(/Could not merge scan\.pdf/.test(await page.textContent('#note')), await page.textContent('#note'));
  await page.context().close();
};

cases['convert to PDF: encrypted PDFs keep their pages when merged or numbered'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/convert-to-pdf/');
  const plain = await L.readPdf(page, fs.readFileSync(L.PLAIN)), letter = await L.readPdf(page, fs.readFileSync(LETTER));
  await page.evaluate(async () => { if (!(window.LE && LE.convert)) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/js/le-convert.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); });
  const run = (files, how, opts) => page.evaluate(async ([list, how, opts]) => {
    const fs = list.map((f) => new File([Uint8Array.from(atob(f.b), (c) => c.charCodeAt(0))], f.n, { type: 'application/pdf' }));
    const r = how === 'many' ? await LE.convert.many(fs, opts) : await LE.convert.toPDF(fs[0], opts);
    let s = ''; for (let i = 0; i < r.bytes.length; i += 8192) s += String.fromCharCode.apply(null, r.bytes.subarray(i, i + 8192));
    return { b: btoa(s), warnings: r.warnings, pages: r.pageCount };
  }, [files, how, opts]);
  const b64 = (b) => b.toString('base64');
  const two = await run([{ n: 'letter.pdf', b: b64(fs.readFileSync(LETTER)) }, { n: 'normal.pdf', b: b64(fs.readFileSync(L.PLAIN)) }], 'many', {});
  samePages(h, await L.readPdf(page, Buffer.from(two.b, 'base64')), letter.concat(plain), 'normal files');
  h.assert.equal(page.reqs.filter((u) => /le-pdf-bulk|pdf-lib-crypt/.test(u)).length, 0, 'normal PDFs load no decryption');
  for (const a of ALGS) {
    const enc = { n: 'sealed.pdf', b: b64(await L.lockedPdf('open', a)) };
    const m = await run([{ n: 'letter.pdf', b: b64(fs.readFileSync(LETTER)) }, enc], 'many', {});
    samePages(h, await L.readPdf(page, Buffer.from(m.b, 'base64')), letter.concat(plain), a + ' merged');
    const one = await run([enc], 'one', { pageNumbers: true });
    const got = await L.readPdf(page, Buffer.from(one.b, 'base64'));
    h.assert.equal(got.length, plain.length);
    got.forEach((g, i) => h.assert(g.text.indexOf(plain[i].text) >= 0 && g.ink >= plain[i].ink * 0.98, a + ' numbered page ' + (i + 1) + ': ' + g.text.slice(0, 80)));
  }
  const locked = { n: 'locked.pdf', b: b64(await L.lockedPdf('locked', 'AES-256')) };
  const err = await run([{ n: 'letter.pdf', b: b64(fs.readFileSync(LETTER)) }, locked], 'many', {}).then(() => '', (e) => e.message);
  h.assert(/locked\.pdf/.test(err) && /password/i.test(err), 'a PDF that needs a password stops the job and is named: ' + err);
  await page.context().close();
};

/* ---------- the card: one password or one question, in the tool itself ---------- */
const PAGES = [
  /* url, the button that makes the file, what to do before pressing it, whether whole pages are all it moves */
  { url: '/split-pdf/', go: '#splitBtn', prep: async (p) => { await p.click('[data-preset="all"]'); }, pages: true },
  { url: '/organize-pdf/', go: '#go', prep: async (p) => { await p.click('#reverse'); await p.click('#reverse'); }, pages: true },
  { url: '/rotate-pdf/', go: '#saveBtn', prep: async (p) => { await p.click('.rp-all [data-all="90"]'); }, pages: true },
  { url: '/add-page-numbers/', go: '#go', prep: async () => {}, pages: false },
  { url: '/watermark-pdf/', go: '#go', prep: async (p) => { await p.fill('#txt', 'DRAFT'); }, pages: false },
];
const ready = (page, go) => page.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled || document.querySelector('#grid .tl-pg'); }, go, { timeout: 30000 });
const keepsText = (h, got, plain, what) => { h.assert.equal(got.length, plain.length, what + ': pages'); got.forEach((g, i) => h.assert(g.text.indexOf(plain[i].text.slice(0, 60)) >= 0 && g.ink >= plain[i].ink * 0.9, what + ': page ' + (i + 1) + ' keeps its text: ' + g.text.slice(0, 60) + ' / ' + g.ink)); };
/* Everything this origin keeps, as text. */
const kept = (page) => page.evaluate(async () => {
  let s = JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)) + location.href;
  for (const d of indexedDB.databases ? await indexedDB.databases() : []) await new Promise((res) => {
    const q = indexedDB.open(d.name); q.onerror = res;
    q.onsuccess = () => { const db = q.result, names = [].slice.call(db.objectStoreNames); if (!names.length) { db.close(); res(); return; } const tx = db.transaction(names, 'readonly'); names.forEach((n) => { tx.objectStore(n).getAll().onsuccess = (e) => { s += JSON.stringify(e.target.result); }; }); tx.oncomplete = tx.onerror = () => { db.close(); res(); }; };
  });
  return s;
});

PAGES.forEach((T, i) => {
  cases['tool pages: ' + T.url + ' opens protected PDFs in place: quietly when allowed, a question for limits, a box for a password'] = async ({ browser, base, h }) => {
    const page = await open(browser, base, h, T.url, i % 2 ? 'phone' : 'desktop');
    const plain = await L.readPdf(page, fs.readFileSync(L.PLAIN));
    const make = async (what) => { await T.prep(page); const got = await h.capture(page, () => page.click(T.go)); keepsText(h, await L.readPdf(page, got.buf), plain, T.url + ' ' + what); };
    /* a normal file: nothing extra */
    await page.setInputFiles(PICK, L.upload('normal.pdf', fs.readFileSync(L.PLAIN)));
    await ready(page, T.go);
    h.assert.equal(page.reqs.filter((u) => ENGINE.test(u)).length, 0, 'a normal PDF loads no decryption');
    /* opens without a password, all allowed: no question */
    await page.evaluate(() => { window.__asked = 0; new MutationObserver(() => { if (document.querySelector('.to-actions')) window.__asked++; }).observe(document.body, { childList: true, subtree: true }); });
    await page.setInputFiles(PICK, L.upload('statement.pdf', await L.lockedPdf('open', 'AES-128')));
    await page.waitForFunction(() => window.LE && LE.toolOpen, null, { timeout: 30000 });
    await page.waitForFunction(() => !document.querySelector('.to-card'), null, { timeout: 30000 });
    await ready(page, T.go);
    h.assert.equal(await page.evaluate(() => window.__asked), 0, 'a file that allows changes asks nothing');
    await make('statement');
    /* no changes wanted by the author: ask first */
    await page.setInputFiles(PICK, L.upload('report.pdf', await L.lockedPdf('limits')));
    await page.waitForSelector('.to-actions');
    const q = await page.innerText('.to-card');
    h.assert(/The author asked for no changes to this PDF\.\s+Go on only if you are allowed to\./.test(q) && /Choose another PDF/.test(q), q);
    h.assert(await page.evaluate((s) => document.querySelector(s).disabled, T.go), 'nothing can be made before the answer');
    await page.click('.to-actions .btn:has-text("Go on")');
    await page.waitForFunction(() => !document.querySelector('.to-card'));
    await ready(page, T.go);
    await make('report');
    /* a password: wrong, then right */
    await page.setInputFiles(PICK, L.upload('payslip <b>.pdf', await L.lockedPdf('locked')));
    await page.waitForSelector('.to-input');
    h.assert.equal(await page.textContent('.to-card label'), 'Password for payslip <b>.pdf');
    const box = await page.evaluate(() => { const i = document.querySelector('.to-input'), r = i.getBoundingClientRect(); return { size: parseFloat(getComputedStyle(i).fontSize), h: r.height, small: [].filter.call(document.querySelectorAll('.to-card .btn'), (b) => b.getBoundingClientRect().height < 44 || !b.textContent.trim()).length, focus: document.activeElement === i }; });
    h.assert(box.size >= 16 && box.h >= 44 && !box.small && box.focus, JSON.stringify(box));
    await page.fill('.to-input', 'not it');
    await page.click('.to-actions .btn:has-text("Open")');
    await page.waitForFunction(() => /That password did not open it\. Check Caps Lock and try again\./.test((document.querySelector('.to-err') || {}).textContent || ''), null, { timeout: 30000 });
    await page.fill('.to-input', L.OPEN);
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('.to-card'), null, { timeout: 30000 });
    await ready(page, T.go);
    await make('payslip');
    h.assert((await kept(page)).indexOf(L.OPEN) < 0 && (await page.content()).indexOf(L.OPEN) < 0, 'the password is kept nowhere');
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['tool pages: Choose another PDF goes back to the start; a new file while the box is up replaces it'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/split-pdf/', 'phone');
  await page.setInputFiles(PICK, L.upload('payslip.pdf', await L.lockedPdf('locked')));
  await page.waitForSelector('.to-input');
  await page.fill('.to-input', 'half typed');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.to-actions .btn:has-text("Choose another PDF")')]);
  h.assert(await page.isHidden('#work'), 'back at the start');
  await fc.setFiles(L.upload('payslip-2.pdf', await L.lockedPdf('locked')));
  await page.waitForSelector('.to-input');
  h.assert.equal(await page.inputValue('.to-input'), '', 'a fresh box');
  await page.setInputFiles(PICK, L.upload('normal.pdf', fs.readFileSync(L.PLAIN)));
  await page.waitForSelector('#grid .tl-pg');
  h.assert.equal(await page.locator('.to-card').count(), 0, 'the box went away with its file');
  await page.context().close();
};

/* A slow connection: the scripts that open a protected file arrive late, so the next file is chosen before its card is up. */
const slowEngine = (page) => page.route(/le-tool-open\.js|le-pdf-bulk|pdf-lib-crypt/, async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue().catch(() => {}); });
PAGES.forEach((T) => {
  cases['replaced while it was opening: ' + T.url + ' never asks for the password of the earlier file'] = async ({ browser, base, h }) => {
    const locked = await L.lockedPdf('locked'), limits = await L.lockedPdf('limits');
    const page = await open(browser, base, h, T.url, 'small');
    await slowEngine(page);
    /* locked A, then plain B */
    await page.setInputFiles(PICK, L.upload('locked-A.pdf', locked));
    await page.waitForTimeout(150);
    await page.setInputFiles(PICK, L.upload('plain-B.pdf', fs.readFileSync(L.PLAIN)));
    await ready(page, T.go);
    await page.waitForFunction(() => window.LE && LE.toolOpen, null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    h.assert.equal(await page.locator('.to-card').count(), 0, 'no card over the new file');
    h.assert(await page.isVisible('#work') && await page.isVisible('.tl-side'), 'the new file and its settings are there');
    /* locked A, then locked B: one card, for B, and answering it opens B */
    await page.setInputFiles(PICK, L.upload('locked-A.pdf', locked));
    await page.setInputFiles(PICK, L.upload('locked-B.pdf', locked));
    await page.waitForSelector('.to-input');
    await page.waitForTimeout(1200);
    h.assert.equal((await page.locator('.to-card label').allTextContents()).join(), 'Password for locked-B.pdf');
    h.assert.equal(await page.evaluate(() => [].filter.call(document.querySelectorAll('#work canvas, #work .tl-side'), (e) => e.checkVisibility()).length), 0, 'no page of the earlier file under the question');
    /* a password being checked for B does not open B once C is there */
    await page.fill('.to-input', L.OPEN);
    await page.evaluate(() => { window.__box = document.querySelector('.to-input'); });
    await page.keyboard.press('Enter');
    await page.setInputFiles(PICK, L.upload('limits-C.pdf', limits));
    await page.waitForSelector('.to-actions .btn:has-text("Go on")', { timeout: 30000 });
    h.assert.equal(await page.evaluate(() => window.__box.value), '', 'the box is emptied when its card goes');
    h.assert(await page.evaluate((s) => document.querySelector(s).disabled, T.go), 'nothing can be made before the answer');
    await page.click('.to-actions .btn:has-text("Go on")');
    await page.waitForFunction(() => !document.querySelector('.to-card'));
    await ready(page, T.go);
    h.assert(await page.isVisible('.tl-side'), 'the settings are back once the file is open');
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['replaced while it was opening: Compress asks only for the file on the page, and Remove in Merge empties the box'] = async ({ browser, base, h }) => {
  const locked = await L.lockedPdf('locked'), file = (n, b) => [n, b.toString('base64')];
  let page = await open(browser, base, h, '/compress-pdf-to-200kb/', 'small');
  await page.waitForFunction(() => window.LEPdfSizePage);
  await slowEngine(page);
  const put = (f) => page.evaluate(([n, b]) => LEPdfSizePage.open(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n, { type: 'application/pdf' })), f);
  await page.setInputFiles('.tw-drop input[type=file]', L.upload('locked-A.pdf', locked));
  await page.waitForSelector('.to-input', { timeout: 60000 });
  await page.fill('.to-input', 'half typed');
  await page.evaluate(() => { window.__box = document.querySelector('.to-input'); });
  await put(file('locked-B.pdf', locked));
  await page.waitForFunction(() => /locked-B/.test((document.querySelector('.to-card label') || {}).textContent || ''), null, { timeout: 60000 });
  h.assert.equal(await page.evaluate(() => window.__box.value), '', 'compress: the old box is emptied');
  await put(file('plain-C.pdf', fs.readFileSync(L.PLAIN)));
  await page.waitForFunction(() => LEPdfSizePage.state().done, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  h.assert.equal(await page.locator('.to-card').count(), 0, 'compress: no card over the new file');
  h.assert.noErrors(page);
  await page.context().close();

  page = await open(browser, base, h, '/merge-pdf/', 'small');
  await page.setInputFiles(PICK, [L.upload('normal.pdf', fs.readFileSync(L.PLAIN)), L.upload('payslip.pdf', locked)]);
  await page.waitForSelector('#list .to-input');
  await page.fill('#list .to-input', 'secret');
  await page.evaluate(() => { window.__box = document.querySelector('.to-input'); });
  await page.click('#list [data-a="rm"][aria-label="Remove payslip.pdf"]');
  h.assert.equal(await page.evaluate(() => window.__box.value), '', 'merge: Remove empties the box');
  h.assert.equal(await page.locator('#list > li').count(), 1);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['merge: the password box and the question sit on the file\'s own card, and the other files can go on'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, h, '/merge-pdf/', 'small');
  const plain = await L.readPdf(page, fs.readFileSync(L.PLAIN)), letter = await L.readPdf(page, fs.readFileSync(LETTER));
  await page.setInputFiles(PICK, [L.upload('letter.pdf', fs.readFileSync(LETTER)), L.upload('payslip.pdf', await L.lockedPdf('locked')), L.upload('report.pdf', await L.lockedPdf('limits')), L.upload('normal.pdf', fs.readFileSync(L.PLAIN))]);
  await page.waitForFunction(() => document.querySelectorAll('#list .to-actions').length === 2, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('#list .is-busy'), null, { timeout: 30000 });
  h.assert.equal((await page.textContent('#mergeBtn')).trim(), 'Merge 2 PDFs', 'the two open files can be merged meanwhile');
  h.assert(/2 left out/.test(await page.textContent('#sum')), await page.textContent('#sum'));
  h.assert(await h.noOverflow(page), 'the page scrolls sideways');
  const card = page.locator('#list > li').nth(1);
  await card.locator('.to-input').fill('wrong');
  await card.locator('.btn:has-text("Open")').click();
  await page.waitForFunction(() => /did not open it/.test(document.querySelector('.to-err').textContent), null, { timeout: 30000 });
  await card.locator('.to-input').fill(L.OPEN.slice(0, 6));
  /* the list redraws while someone is typing: the box, the text and the focus stay */
  await page.locator('#list > li').nth(3).locator('[data-a="up"]').click();
  h.assert.equal(await page.locator('#list > li').nth(1).locator('.to-input').inputValue(), L.OPEN.slice(0, 6));
  await page.locator('#list > li').nth(2).locator('[data-a="down"]').click();
  await card.locator('.to-input').fill(L.OPEN);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#list .to-actions').length === 1, null, { timeout: 30000 });
  await page.click('#list .btn:has-text("Go on")');
  await page.waitForFunction(() => /Merge 4 PDFs/.test(document.querySelector('#mergeBtn').textContent) && !document.querySelector('#mergeBtn').disabled, null, { timeout: 30000 });
  const got = await h.capture(page, () => page.click('#mergeBtn'));
  samePages(h, await L.readPdf(page, got.buf), letter.concat(plain, plain, plain), 'merged');
  h.assert(/It opens without a password or limits/.test(await page.textContent('#note')), 'the done card says the protection is gone');
  h.assert((await kept(page)).indexOf(L.OPEN) < 0 && (await page.content()).indexOf(L.OPEN) < 0, 'the password is kept nowhere');
  /* Remove this file takes it out of the list. */
  await page.setInputFiles(PICK, L.upload('other.pdf', await L.lockedPdf('locked')));
  await page.waitForSelector('#list .to-input');
  await page.click('#list .btn:has-text("Remove this file")');
  await page.waitForFunction(() => document.querySelectorAll('#list > li').length === 4);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['compress and password pages: a protected PDF is opened in place; limits can be removed without a password'] = async ({ browser, base, h }) => {
  const TW = '.tw-drop input[type=file]';
  let page = await open(browser, base, h, '/compress-pdf-to-200kb/', 'phone');
  const plain = await L.readPdf(page, fs.readFileSync(L.PLAIN));
  await page.waitForFunction(() => window.LEPdfSizePage);
  await page.setInputFiles(TW, L.upload('statement.pdf', await L.lockedPdf('open')));
  await page.waitForFunction(() => LEPdfSizePage.state().done, null, { timeout: 60000 });
  let got = await h.capture(page, () => page.click('[data-tw-dl]'));
  keepsText(h, await L.readPdf(page, got.buf), plain, 'compressed');
  await page.evaluate((b64) => LEPdfSizePage.open(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'payslip.pdf', { type: 'application/pdf' })), (await L.lockedPdf('locked')).toString('base64'));
  await page.waitForSelector('.to-input', { timeout: 60000 });
  await page.fill('.to-input', L.OPEN); await page.keyboard.press('Enter');
  await page.waitForFunction(() => LEPdfSizePage.state().done, null, { timeout: 60000 });
  got = await h.capture(page, () => page.click('[data-tw-dl]'));
  keepsText(h, await L.readPdf(page, got.buf), plain, 'compressed after the password');
  h.assert(/opens without a password/.test(await page.innerText('[data-tw-result]')), 'says the copy has no password');
  h.assert((await kept(page)).indexOf(L.OPEN) < 0, 'the password is kept nowhere');
  await page.context().close();

  page = await open(browser, base, h, '/password-protect-pdf/', 'desktop');
  await page.waitForFunction(() => window.LEPdfLockPage);
  await page.setInputFiles(TW, L.upload('report.pdf', await L.lockedPdf('limits', 'RC4-128')));
  await page.waitForFunction(() => LEPdfLockPage.state().free, null, { timeout: 60000 });
  h.assert(/This PDF opens without a password but limits changes\./.test(await page.innerText('[data-tw-remove]')), await page.innerText('[data-tw-remove]'));
  h.assert(await page.isHidden('[data-tw-f="cur"] input'), 'no password box for a file that needs none');
  h.assert.equal((await page.textContent('[data-tw-go]')).trim(), 'Remove the limits');
  await page.click('[data-tw-go]');
  await page.waitForFunction(() => LEPdfLockPage.state().done, null, { timeout: 60000 });
  got = await h.capture(page, () => page.click('[data-tw-dl]'));
  keepsText(h, await L.readPdf(page, got.buf), plain, 'limits removed');
  h.assert(got.buf.toString('latin1').indexOf('/Encrypt') < 0, 'the copy is not encrypted');
  h.assert.noErrors(page);
  await page.context().close();
};

module.exports = cases;
