/* PDF Studio on a phone (390x844, touch), from an owner's iPhone test:
   1. pages with marks on them still scroll under a finger (after placing on every page), and a finger on a mark drags it;
   2. right after drawing, Save signature and Place on every page are there, and the saved one is picked in Saved;
   3. the top bar keeps Menu, the name, Search and Save PDF; Find and Settings are in More, and Search switches to Find;
   4. Done clears the selection on every page and leaves the tool on Select;
   5. the quick-tools row shows that it scrolls: a fade and a More button that slides it on. */
'use strict';
const fs = require('fs');
const path = require('path');

const SAMPLE = path.join(__dirname, '..', 'scripts', 'fixtures', 'sample.pdf');

async function studio(h, browser, base, viewport, copies) {
  const page = await h.open(browser, base, '/pdf-studio/', viewport || 'phone');
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  const b64 = fs.readFileSync(SAMPLE).toString('base64');
  await page.evaluate(async ([b, n]) => {
    await LE.pdf.ready();
    const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
    await PS.addFiles(Array.from({ length: n }, () => new File([bin], 'Report.pdf', { type: 'application/pdf' })));
  }, [b64, copies || 1]);
  await page.waitForFunction((n) => PS.S.pages.length >= n, copies || 1);
  await page.waitForTimeout(400);
  return page;
}
async function drawOnPad(page) {
  const bb = await (await page.$('.ps-pane[data-pane="sign"] .ps-pad canvas')).boundingBox();
  await page.mouse.move(bb.x + 20, bb.y + bb.height / 2);
  await page.mouse.down();
  for (let i = 0; i < 16; i++) await page.mouse.move(bb.x + 20 + i * 10, bb.y + bb.height / 2 + Math.sin(i) * 18);
  await page.mouse.up();
  await page.waitForTimeout(150);
}
/* A real touch swipe (Chromium's input pipeline, so native scrolling and touch-action apply). */
async function swipe(page, x, y, dy) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 12 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
}
function tinyInk() {
  return `(() => { const c = document.createElement('canvas'); c.width = 80; c.height = 30; const x = c.getContext('2d'); x.fillStyle = '#16141C'; x.fillRect(4, 8, 72, 14); return c; })()`;
}
const cases = {};

cases['phone: pages with a mark on every page still scroll under a finger; a finger on a mark drags it'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 6);
  await page.evaluate(`(async () => { PS.sig.last.initials = ${tinyInk()}; PS.everyPage.what = 'initials'; PS.everyPage.pos = 'br'; await PS.applyEveryPage(); })()`);
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => ({
    layers: PS.S.pages.map((p) => (p.scene ? p.scene.layers.length : 0)),
    ta: [...document.querySelectorAll('.pv-scene')].map((s) => getComputedStyle(s).touchAction)
  }));
  h.assert(r.layers.every((n) => n === 1), 'one mark on every page: ' + r.layers);
  h.assert(r.ta.length >= 2 && r.ta.every((t) => t === 'pan-x pan-y'), 'pages with marks let the browser scroll: ' + r.ta);
  /* Swipe up from the middle of page 2, which has a mark (but not under the finger). */
  const pt = await page.evaluate(() => { const b = document.querySelectorAll('.pv-page')[1].getBoundingClientRect(); return [b.left + b.width * 0.35, b.top + b.height * 0.35]; });
  await swipe(page, pt[0], pt[1] + 120, -250);
  const top = await page.evaluate(() => document.querySelector('.ps-viewer').scrollTop);
  h.assert(top > 100, 'the document scrolled: ' + top);
  /* A finger on the mark moves the mark, not the page. */
  await page.evaluate(() => { document.querySelector('.ps-viewer').scrollTop = 0; });
  await page.waitForTimeout(700);
  const at = await page.evaluate(() => {
    const ref = PS.S.pages[0], l = ref.scene.layers[0], b = document.querySelectorAll('.pv-page')[0].getBoundingClientRect(), size = PS.refSize(ref);
    return { x: b.left + (l.x + l.w / 2) / size.w * b.width, y: b.top + (l.y + l.h / 2) / size.h * b.height, lx: l.x, ly: l.y };
  });
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(250);
  h.assert(await page.evaluate(() => !!PS.activeScene()), 'a tap selects the mark');
  await page.waitForTimeout(400);   /* not a double tap */
  await swipe(page, at.x, at.y, -60);
  const moved = await page.evaluate(() => ({ top: document.querySelector('.ps-viewer').scrollTop, y: PS.S.pages[0].scene.layers[0].y }));
  h.assert(moved.top < 5, 'the page held still under a drag: ' + moved.top);
  h.assert(moved.y < at.ly - 5, 'the mark moved up: ' + at.ly + ' -> ' + moved.y + ' ' + JSON.stringify(at) + ' ' + JSON.stringify(await page.evaluate(() => [PS.S.current, PS.sceneForCurrent().toJSON().layers.map((l) => l.y), document.querySelector('.ps-viewer').scrollTop])));
  h.assert.noErrors(page);
};

cases['phone: right after drawing, Save signature saves and picks it; Place on every page puts it on every page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 3);
  await page.evaluate(() => PS.openPanel('sign'));
  await page.waitForTimeout(400);
  await drawOnPad(page);
  const btns = await page.evaluate(() => ['.ps-sign-save', '.ps-sign-every', '.ps-place'].map((s) => { const b = document.querySelector(s); const r = b.getBoundingClientRect(); return { s, text: b.textContent.trim(), shown: !!b.offsetParent && r.bottom <= innerHeight, h: r.height }; }));
  btns.forEach((b) => { h.assert(b.shown, b.s + ' is on screen'); h.assert(b.h >= 44, b.s + ' is 44 px tall: ' + b.h); });
  h.assert.equal(btns.map((b) => b.text).join('|'), 'Save signature|Place on every page|Place signature', 'labels');
  await page.click('.ps-sign-save');
  await page.waitForFunction(() => document.querySelectorAll('.ps-savedsig').length === 1);
  /* Saving the same drawing again is not a second copy. */
  await page.click('.ps-sign-save');
  await page.waitForTimeout(400);
  await page.click('.ps-pane[data-pane="sign"] [data-tab="saved"]');
  await page.waitForTimeout(300);
  const saved = await page.evaluate(() => [...document.querySelectorAll('.ps-savedsig')].map((c) => c.classList.contains('is-picked') + ':' + c.querySelector('[data-sig-id]').getAttribute('aria-pressed')));
  h.assert.equal(saved.join(','), 'true:true', 'one saved, and it is picked: ' + saved);
  /* From Saved, the picked one goes on every page. */
  await page.click('.ps-sign-every');
  await page.waitForFunction(() => PS.S.pages.every((p) => p.scene && p.scene.layers.length === 1));
  const r = await page.evaluate(() => ({ names: PS.S.pages.map((p) => p.scene.layers[0].name), sheet: document.body.getAttribute('data-sheet') || '', tool: PS.S.tool }));
  h.assert(r.names.every((n) => n === 'Signature'), 'signature on every page: ' + r.names);
  h.assert.equal(r.tool, 'select', 'tool stays Select');
  h.assert.noErrors(page);
};

cases['phone: Place on every page works straight from the pad, with nothing placed before'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 3);
  await page.evaluate(() => PS.openPanel('sign'));
  await page.waitForTimeout(400);
  await drawOnPad(page);
  await page.click('.ps-sign-every');
  await page.waitForFunction(() => PS.S.pages.every((p) => p.scene && p.scene.layers.length === 1));
  h.assert(await page.evaluate(() => document.body.classList.contains('ps-signed')), 'Save PDF is the main button again');
  /* The Save to my signatures switch was on: it is in Saved now. */
  await page.waitForFunction(() => LE.pdf.signatures.list().then((r) => r.length === 1));
  h.assert.noErrors(page);
};

cases['phone: top bar is Menu, name, Private, Search and Save PDF; Find and Settings are in More; Search switches to Find'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 2);
  const top = await page.evaluate(() => [...document.querySelectorAll('.ps-top button')].filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => ({ t: b.textContent.replace(/\s+/g, ' ').trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
  const names = top.map((b) => b.t).join(',');
  h.assert(!/Find|Settings/.test(names), 'no Find or Settings in the top bar: ' + names);
  h.assert(/Search/.test(names) && /Save PDF/.test(names), 'Search and Save PDF stay: ' + names);
  top.forEach((b) => h.assert(b.h >= 44 && b.w >= 44, 'top bar button 44 px: ' + b.t + ' ' + b.w + 'x' + b.h));
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  /* More: Find and Settings, with their own icons. */
  await page.click('#ps-rail [data-more]');
  const more = await page.evaluate(() => [...document.querySelectorAll('#ps-more [data-more-go]')].map((b) => b.getAttribute('data-more-go') + ':' + (b.querySelector('svg').innerHTML.indexOf('M14 3H7') < 0)));
  h.assert(more.indexOf('find:true') >= 0 && more.indexOf('settings:true') >= 0, 'More has Find and Settings: ' + more);
  h.assert(more.every((m) => /:true$/.test(m)), 'every More item has its own icon, not the file icon: ' + more);
  await page.click('#ps-more [data-more-go="settings"]');
  await page.waitForFunction(() => !document.getElementById('ps-settings').hidden);
  h.assert(await page.evaluate(() => document.getElementById('ps-more').hidden), 'More closes');
  await page.mouse.click(195, 400);
  await page.waitForTimeout(200);
  /* Search, then the switch to Find in document carries the words over. */
  await page.click('.ps-top [data-search]');
  await page.waitForSelector('dialog.le-qs[open] .ps-qs-modes');
  const modes = await page.evaluate(() => [...document.querySelectorAll('.ps-qs-modes button')].map((b) => b.textContent.trim() + ':' + b.getAttribute('aria-pressed') + ':' + Math.round(b.getBoundingClientRect().height)));
  h.assert.equal(modes.map((m) => m.replace(/:\d+$/, '')).join(','), 'Tools and help:true,Find in document:false', 'search modes: ' + modes);
  h.assert(modes.every((m) => +m.split(':')[2] >= 44), 'switch buttons are 44 px: ' + modes);
  await page.fill('dialog.le-qs .qs-top input', 'LEPDFPASS');
  await page.click('.ps-qs-modes [data-qs-mode="find"]');
  await page.waitForFunction(() => !document.getElementById('ps-find').hidden && document.getElementById('ps-find-input').value === 'LEPDFPASS', null, { timeout: 8000 }).catch(async () => {
    throw new Error('find bar: ' + JSON.stringify(await page.evaluate(() => [document.getElementById('ps-find').hidden, document.getElementById('ps-find-input').value, !!PS.find, !!document.querySelector('dialog.le-qs[open]')])));
  });
  h.assert(await page.evaluate(() => !document.querySelector('dialog.le-qs[open]')), 'search closed');
  await page.waitForFunction(() => document.querySelectorAll('.pv-hit').length > 0, null, { timeout: 15000 }).catch(async () => {
    throw new Error('no highlighted match: ' + JSON.stringify(await page.evaluate(() => [document.getElementById('ps-find-count').textContent, document.querySelectorAll('.pv-hit').length, document.body.className])));
  });
  h.assert.noErrors(page);
};

cases['desktop: Find and Settings stay in the top bar; the search switch is there too'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'desktop', 1);
  const shown = await page.evaluate(() => ['find', 'settings'].map((a) => !!document.querySelector('.ps-top [data-act="' + a + '"]').offsetParent));
  h.assert.equal(shown.join(','), 'true,true', 'Find and Settings in the desktop top bar');
  await page.click('.ps-top [data-search]');
  await page.waitForSelector('dialog.le-qs[open] .ps-qs-modes');
  h.assert.noErrors(page);
};

cases['phone: Done clears the selection on every page, even after placing on every page and touching another page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 4);
  /* Initials placed by hand on page 1 and selected, then on every page. */
  await page.evaluate(`(async () => {
    const c = ${tinyInk()};
    PS.sig.kind = 'initials';
    PS.placeSignature(c, 'Initials');
  })()`);
  const p1 = await page.evaluate(() => { const b = document.querySelectorAll('.pv-page')[0].getBoundingClientRect(); return [b.left + b.width * 0.7, b.top + b.height * 0.75]; });
  await page.touchscreen.tap(p1[0], p1[1]);
  await page.waitForFunction(() => PS.S.pages[0].scene && PS.S.pages[0].scene.layers.length === 1);
  await page.evaluate(() => { const sc = PS.sceneForCurrent(); if (!sc.selection().length) sc.select([sc.toJSON().layers[0].id]); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { PS.everyPage.what = 'initials'; return PS.applyEveryPage(); });
  await page.waitForTimeout(400);
  const afterEvery = await page.evaluate(() => ({ sel: !!PS.activeScene(), cls: document.querySelectorAll('.pv-page.has-sel').length }));
  h.assert(!afterEvery.sel && !afterEvery.cls, 'placing on every page leaves nothing selected: ' + JSON.stringify(afterEvery));
  /* Select page 1's mark again, then touch page 3 (it becomes the active page) and press Done. */
  await page.evaluate(() => { PS.goTo(0); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const sc = PS.sceneForCurrent(); sc.select([sc.toJSON().layers[0].id]); PS.S.active = PS.S.pages[2].uid; PS.renderCtx(); });
  await page.waitForSelector('.ps-ctx .ps-chip-done');
  h.assert(await page.evaluate(() => !!PS.activeScene()), 'the selection is still found from another page');
  await page.click('.ps-ctx .ps-chip-done');
  await page.waitForTimeout(250);
  const r = await page.evaluate(() => ({
    any: !!PS.activeScene(), cls: document.querySelectorAll('.pv-page.has-sel').length, tool: PS.S.tool,
    box: [...document.querySelectorAll('.pv-page .le-sel')].filter((n) => { const b = n.getBoundingClientRect(); return n.offsetParent && b.width > 0 && getComputedStyle(n).display !== 'none' && getComputedStyle(n).visibility !== 'hidden'; }).length
  }));
  h.assert(!r.any && !r.cls, 'nothing selected on any page: ' + JSON.stringify(r));
  h.assert.equal(r.tool, 'select', 'tool is Select');
  h.assert.noErrors(page);
};

cases['phone: the quick-tools row shows it scrolls, and More slides it on'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 1);
  await page.waitForSelector('.ps-ctx-next:not([hidden])');
  const r0 = await page.evaluate(() => { const b = document.querySelector('.ps-ctx-next').getBoundingClientRect(); return { w: b.width, h: b.height, fade: document.getElementById('ps-ctx').classList.contains('is-fade-r'), first: [...document.querySelectorAll('.ps-ctx-row .ps-chip')].filter((c) => c.getBoundingClientRect().right <= innerWidth - 40).map((c) => c.textContent.trim()) }; });
  h.assert(r0.w >= 44 && r0.h >= 44, 'More is 44 px: ' + r0.w + 'x' + r0.h);
  h.assert(r0.fade, 'the right edge fades');
  h.assert(['Select', 'Text', 'Edit text'].every((t) => r0.first.indexOf(t) >= 0), 'the first screen shows the key tools: ' + r0.first);
  await page.click('.ps-ctx-next');
  await page.waitForTimeout(500);
  const left = await page.evaluate(() => document.querySelector('.ps-ctx-row').scrollLeft);
  h.assert(left > 60, 'More scrolled the row: ' + left);
  for (let i = 0; i < 8 && await page.$('.ps-ctx-next:not([hidden])'); i++) { await page.click('.ps-ctx-next'); await page.waitForTimeout(450); }
  h.assert(await page.evaluate(() => document.querySelector('.ps-ctx-next').hidden), 'More hides at the end');
  h.assert(await h.noOverflow(page), 'no sideways scroll of the page');
  h.assert.noErrors(page);
};

cases['small phone (360): panel controls are 44 px, the page count stays on one line'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small', 3);
  const pager = await page.evaluate(() => { const s = document.querySelector('.ps-pageno > span'); return s.getBoundingClientRect().height; });
  h.assert(pager < 24, 'of 3 on one line: ' + pager);
  for (const id of ['pages', 'sign', 'forms', 'export']) {
    await page.evaluate((i) => PS.openPanel(i), id);
    await page.waitForTimeout(500);
    const small = await page.evaluate(() => [...document.querySelectorAll('#ps-panel .btn-sm, #ps-panel .ps-tab, #ps-panel .pfb-tab, #ps-panel .ps-chip, #ps-panel .ps-linkbtn')]
      .filter((b) => b.offsetParent && b.getBoundingClientRect().width > 0).map((b) => b.textContent.trim().slice(0, 20) + ':' + Math.round(b.getBoundingClientRect().height)).filter((t) => +t.split(':').pop() < 44));
    h.assert(!small.length, id + ': controls under 44 px: ' + small.join(', '));
    h.assert(await h.noOverflow(page), id + ': no sideways scroll at 360');
  }
  h.assert.noErrors(page);
};

cases['phone: a text box tapped near the right edge stays on the page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone', 1);
  const r = await page.evaluate(() => {
    const ref = PS.S.pages[0], size = PS.refSize(ref);
    const spec = PS.placers.text({ x: size.w - 10, y: size.h / 2 }, ref);
    return { x: spec.layer.x, w: spec.layer.w, pw: size.w };
  });
  h.assert(r.x + r.w <= r.pw + 0.5, 'text box inside the page: ' + JSON.stringify(r));
  h.assert(r.w >= 60, 'still wide enough to type in: ' + r.w);
  h.assert.noErrors(page);
};

/* ---------- the Back key (le-back.js) ---------- */
const back = async (page) => { await page.evaluate(() => { history.back(); }).catch(() => {}); await page.waitForTimeout(900); };
const armed = (page, on) => page.waitForFunction((v) => LE.back.state().armed === v, on, { timeout: 5000 });
cases['Back closes what is open, one thing at a time, and leaves only from a clear page'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'phone');
  await page.goto(base + '/pdf-studio/');
  await page.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.back);
  const url = page.url(), long = await page.evaluate(() => history.length);
  await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, fs.readFileSync(SAMPLE).toString('base64'));
  const open = {
    sign: [() => PS.openPanel('sign'), () => document.body.classList.contains('ps-sheet-open')],
    more: [() => document.querySelector('.ps-rail [data-more]').click(), () => !document.querySelector('#ps-more').hidden],
    organize: [() => PS.openOrganizer(), () => !document.querySelector('#ps-organize').hidden],
    menu: [() => document.querySelector('.ps-top [data-menu]').click(), () => document.body.classList.contains('le-menu-open')],
    dialog: [() => { PS.dialog({ title: 'A question', text: 'Yes or no.' }); }, () => !!document.querySelector('dialog[open]')]
  };
  for (const k of Object.keys(open)) {
    await page.evaluate(open[k][0]);
    if (k !== 'dialog') await page.evaluate(() => LE.back.sync());
    await armed(page, true);
    h.assert(await page.evaluate(open[k][1]), k + ' is open');
    await back(page);
    h.assert(!(await page.evaluate(open[k][1])), k + ': Back closed it');
    h.assert.equal(page.url(), url, k + ': the same address');
  }
  h.assert(await page.evaluate(() => history.length) <= long + 1, 'one extra entry at most');
  /* closed another way: the entry goes too */
  await page.evaluate(() => { PS.openPanel('sign'); LE.back.sync(); });
  await armed(page, true);
  await page.evaluate(() => { document.querySelector('[data-act="panel-close"]').click(); });
  await armed(page, false);
  await page.waitForTimeout(500);
  /* a file that was only read: one Back leaves */
  await back(page);
  await page.waitForURL(/404/);
};
cases['Back with changes that were not downloaded says so first; again leaves, and the PDF is still there'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'phone');
  await page.goto(base + '/pdf-studio/');
  await page.waitForFunction(() => window.PS && window.LE && LE.pdf && LE.back);
  await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); PS.markDirty(); }, fs.readFileSync(SAMPLE).toString('base64'));
  await armed(page, true);
  await back(page);
  h.assert(/pdf-studio/.test(page.url()), 'stays');
  h.assert.equal(await page.textContent('.toast.show'), 'Your PDF is kept on this device. Press Back again to leave.');
  await back(page);
  await page.waitForURL(/404/);
  await page.goto(base + '/pdf-studio/');
  await page.waitForSelector('.ps-recent-row');
  h.assert(/Report\.pdf/.test(await page.innerText('.ps-recent-row')), 'in Recent PDFs');
};

/* ---------- typing (le-pdf-studio-panels.js, PS.onTyping) ----------
   The keyboard is a smaller visualViewport here; a real one needs a hand check. */
cases['typing on a phone: the text is read at 16 px, its line stays over the bar and the keyboard, and Done brings the view back'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/404.html', 'phone', { viewport: { width: 360, height: 740 } });
  await page.addInitScript(() => {
    const vv = new EventTarget(); let cut = 0;
    Object.defineProperties(vv, { height: { get: () => window.innerHeight - cut }, width: { get: () => window.innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 } });
    Object.defineProperty(window, 'visualViewport', { get: () => vv });
    window.__keys = (n) => { cut = n; vv.dispatchEvent(new Event('resize')); };
  });
  await page.goto(base + '/pdf-studio/');
  await page.waitForFunction(() => window.PS && window.LE && LE.pdf);
  await page.evaluate(async (b) => { const bin = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await PS.addFiles([new File([bin], 'Report.pdf', { type: 'application/pdf' })]); }, fs.readFileSync(SAMPLE).toString('base64'));
  await page.waitForTimeout(600);
  const view = () => page.evaluate(() => { const v = document.querySelector('.ps-viewer'); return { z: PS.S.zoom, l: v.scrollLeft, t: v.scrollTop, fit: PS.S.fit, pad: v.style.paddingBottom }; });
  const was = await view();
  await page.evaluate(() => PS.setTool('text'));
  const y = await page.evaluate(() => { const p = document.querySelector('.pv-page').getBoundingClientRect(); return Math.min(620, p.bottom - 20); });
  await page.touchscreen.tap(120, y);
  await page.waitForSelector('.ps-typebar');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__keys(320));
  await page.waitForTimeout(300);
  const at = () => page.evaluate(() => {
    const ed = [...document.querySelectorAll('.le-textedit')].filter((n) => !n.hidden)[0], sel = getSelection(), r = document.createRange();
    r.setStart(sel.focusNode, sel.focusOffset); r.collapse(true);
    const line = parseFloat(getComputedStyle(ed).lineHeight), c = r.getClientRects()[0], b = ed.getBoundingClientRect(), bar = document.querySelector('.ps-typebar').getBoundingClientRect();
    const o = c && c.height ? c : { top: b.bottom - line, bottom: b.bottom, left: b.left };
    return { font: parseFloat(getComputedStyle(ed).fontSize), top: o.top, bottom: o.bottom, left: o.left, bar: bar.top, barEnd: bar.bottom, view: document.querySelector('.ps-viewer').getBoundingClientRect().top, handles: [...document.querySelectorAll('.pv-scene .le-sel, .pv-scene .le-sel *')].filter((n) => getComputedStyle(n).visibility !== 'hidden').length, small: [...document.querySelectorAll('.ps-typebar button')].filter((n) => n.offsetParent && n.offsetHeight < 44).length };
  });
  let r = await at();
  h.assert(r.font >= 16, 'read at 16 px: ' + JSON.stringify(r));
  h.assert(r.top >= r.view && r.bottom <= r.bar && r.barEnd <= 420, 'the line is over the bar, the bar over the keyboard: ' + JSON.stringify(r));
  h.assert(r.handles === 0 && r.small === 0, 'no handles over the words, every button 44 px: ' + JSON.stringify(r));
  await page.keyboard.type('One');
  for (const w of ['Two', 'Three', 'Four', 'Five']) { await page.keyboard.press('Enter'); await page.keyboard.type(w); }
  await page.waitForTimeout(200);
  r = await at();
  h.assert(r.top >= r.view && r.bottom <= r.bar && r.left >= 0 && r.left <= 360, 'five lines on, still in sight: ' + JSON.stringify(r));
  const size = () => page.evaluate(() => { const l = PS.S.pages[0].scene.layers[0]; return [l.size, l.color, l.text]; });
  const s0 = await size();
  await page.tap('.ps-typebar >> text=Bigger');
  await page.tap('.ps-typebar >> text=Colour');
  await page.tap('.ps-typebar [aria-label="Blue"]');
  const s1 = await size();
  h.assert(s1[0] > s0[0] && s1[1] === '#1D4ED8' && /One\nTwo\nThree\nFour\nFive/.test(s1[2]), 'bigger, blue, and still typing: ' + JSON.stringify([s0, s1]));
  await page.evaluate(() => window.__keys(0));
  await page.tap('.ps-typebar >> text=Done');
  await page.waitForTimeout(500);
  const now = await view();
  h.assert(Math.abs(now.z - was.z) < 0.001 && Math.abs(now.l - was.l) <= 2 && Math.abs(now.t - was.t) <= 2 && now.fit === was.fit && now.pad === was.pad, 'the view is back: ' + JSON.stringify([was, now]));
  h.assert(await page.evaluate(() => !document.querySelector('.ps-typebar') && getComputedStyle(document.querySelector('.pv-scene .le-sel.is-on')).visibility === 'visible'), 'and the handles');
};

cases['phone: Redact stays in view, a tap makes no box, its box has no colours to choose, the page stays sharp; More opens another PDF'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await page.evaluate(() => [...document.querySelectorAll('.ps-ctx-row .ps-chip')].find((b) => b.textContent.trim() === 'Redact').click());
  await page.waitForSelector('.pv-scene canvas');
  await page.waitForTimeout(400);
  const row = await page.evaluate(() => { const r = document.querySelector('.ps-ctx-row').getBoundingClientRect(), on = document.querySelector('.ps-ctx-row .is-on').getBoundingClientRect(), c = document.querySelector('.pv-scene canvas'); return { seen: on.left >= r.left - 1 && on.right <= r.right + 1, tool: PS.S.tool, sharp: c.width / c.clientWidth, dpr: Math.min(2, devicePixelRatio) }; });
  h.assert(row.tool === 'redact' && row.seen, 'the tool in use is in view: ' + JSON.stringify(row));
  h.assert(row.sharp >= row.dpr * 0.95, 'the page behind the marks is as sharp as the screen: ' + JSON.stringify(row));
  const at = await page.locator('.pv-page').first().boundingBox();
  const layers = () => page.evaluate(() => (PS.S.pages[0].scene ? PS.S.pages[0].scene.layers.length : 0) + ',' + PS.H.undo.length);
  await page.mouse.click(at.x + 120, at.y + 160);
  await page.waitForTimeout(200);
  h.assert.equal(await layers(), '0,0', 'a tap leaves no box and nothing to undo');
  await page.mouse.move(at.x + 60, at.y + 60); await page.mouse.down(); await page.mouse.move(at.x + 150, at.y + 80, { steps: 4 }); await page.mouse.up();
  await page.waitForTimeout(300);
  h.assert.equal(await layers(), '1,1', 'a drag makes one');
  const bar = await page.innerText('.ps-ctx');
  h.assert(!/No fill|Opacity|No line/.test(bar) && /Delete/.test(bar), 'only what a black box can do: ' + bar);
  await page.evaluate(() => PS.clearSelection());
  await page.click('.ps-rail [data-more]');
  const [pick] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-more-go="open"]')]);
  await pick.setFiles(path.join(__dirname, 'fixtures', 'pdf-office', 'bundle-letter.pdf'));
  await page.waitForFunction(() => /bundle-letter/.test(PS.S.name));
  h.assert.equal(await page.evaluate(() => Object.keys(PS.S.docs).length), 1, 'the other PDF took its place');
  /* typing on an upright phone whose page got short: the bar keeps its card shape */
  await page.setViewportSize({ width: 360, height: 430 });
  await page.evaluate(() => PS.setTool('text'));
  const b2 = await page.locator('.pv-page').first().boundingBox();
  await page.mouse.click(b2.x + 80, Math.max(b2.y + 40, 150));
  await page.waitForSelector('.ps-typebar');
  await page.waitForTimeout(400);
  h.assert(await page.evaluate(() => !document.querySelector('.ps-typebar').classList.contains('is-top')), 'the typing bar is not squeezed to the top');
  h.assert.noErrors(page);
};

cases['Fill: a field for several lines takes several lines, and an empty form says 0 filled'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  const r = await page.evaluate(async () => {
    const doc = await PDFLib.PDFDocument.create(), pg = doc.addPage([400, 400]), form = doc.getForm();
    form.createTextField('Name').addToPage(pg, { x: 40, y: 340, width: 200, height: 20 });
    const n = form.createTextField('Notes'); n.enableMultiline(); n.addToPage(pg, { x: 40, y: 220, width: 200, height: 80 });
    const c = form.createDropdown('City'); c.addOptions(['Pune', 'Delhi']); c.addToPage(pg, { x: 40, y: 180, width: 200, height: 20 });
    const bytes = await doc.save();
    await PS.closeDoc();
    await PS.addFiles([new File([bytes], 'form.pdf', { type: 'application/pdf' })], { panel: 'forms' });
    return true;
  });
  h.assert(r);
  await page.waitForSelector('.ps-formlist textarea');
  h.assert.equal((await page.innerText('.ps-formhead')).trim(), '0 of 3 filled');
  await page.fill('.ps-formlist textarea', 'one\ntwo\nthree');
  h.assert.equal((await page.innerText('.ps-formhead')).trim(), '1 of 3 filled');
  const back = await page.evaluate(async () => {
    const id = PS.S.pages[0].docId, out = await LE.pdf.fillForm(PS.S.docs[id], PS.S.formValues[id], {});
    return (await PDFLib.PDFDocument.load(out)).getForm().getTextField('Notes').getText();
  });
  h.assert.equal(back, 'one\ntwo\nthree', 'the saved answer keeps its lines');
  h.assert.noErrors(page);
};

module.exports = cases;
