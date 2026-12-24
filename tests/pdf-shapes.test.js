/* PDF Studio on every screen shape (css/pdf-studio.css: "The top bar on a tablet", "The bottom bar on a narrow phone",
   "Short screens"):
   1. a phone on its side, a small window at a high zoom, and a short upright phone: the signature pad is wholly in view
      with its three buttons, their words are read whole, a drawing survives turning the phone both ways, and the other panels open beside the page;
   2. a notched iPhone on its side: panels start where the rail ends (safe-area insets played by the browser);
   3. tablets: Save PDF and its arrow are on the screen, the file name has 120 px, Find, Search and Settings are in More;
   4. the phone's bottom bar: nothing overlaps from 280 px up, with 3, 120 and 1,200 pages, also without container sizes
      (iOS 15; played by serving the stylesheet with its fallback switched on). */
'use strict';

/* A PDF made in the page: n pages. One file holds 500 at most, so a longer document is several files. */
async function studio(h, browser, base, w, hgt, o) {
  o = o || {};
  const touch = o.touch !== false, n = o.pages || 3;
  const page = await h.open(browser, base, '/404.html', 'desktop', { viewport: { width: w, height: hgt }, isMobile: touch, hasTouch: touch });
  if (o.insets) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: o.insets, leftMax: o.insets, right: o.insets, rightMax: o.insets, bottom: 21, bottomMax: 21 } });
  }
  if (o.noContainers) await page.route(/\/assets\/css\/pdf-studio\.css/, async (route) => {
    const res = await route.fetch(), css = await res.text();
    const old = css.replace(/@container psbar/g, '@container nothere').replace('@supports not (container-type: inline-size)', '@supports (display: block)');
    h.assert(old.split('@container nothere').length > 3 && old.includes('@supports (display: block)'), 'the fallback was found in pdf-studio.css');
    await route.fulfill({ response: res, body: old });
  });
  await page.goto(base + '/pdf-studio/', { waitUntil: 'networkidle' });
  page.errors.length = 0;   /* 404.html was only a place to set things up */
  await page.waitForFunction(() => window.PS && window.LE && window.LE.pdf);
  await page.evaluate(async (count) => {
    await LE.pdf.ready();
    const files = [];
    for (let left = count; left > 0; left -= 400) {
      const doc = await PDFLib.PDFDocument.create();
      for (let i = 0; i < Math.min(400, left); i++) doc.addPage([595, 842]);
      files.push(new File([await doc.save()], 'Rental agreement 2026.pdf', { type: 'application/pdf' }));
    }
    await PS.addFiles(files);
  }, n);
  await page.waitForFunction((c) => PS.S.pages.length >= c, n, { timeout: 40000 });
  await page.waitForTimeout(300);
  return page;
}
const close = (page) => page.context().close();
async function openSign(page) {
  await page.evaluate(() => PS.openPanel('sign'));
  await page.waitForFunction(() => { const c = document.querySelector('.ps-pane[data-pane="sign"] .ps-pad canvas'); return c && c.clientWidth > 50; });
  await page.waitForTimeout(450);
}
/* Where the pad and the buttons are, and whether each is what a finger there would touch. */
const signBoxes = (page) => page.evaluate(() => {
  const pane = '.ps-pane[data-pane="sign"] ';
  const at = (n) => {
    const r = n.getBoundingClientRect();
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === n || n.contains(e) || e.contains(n) && e.classList.contains('ps-pad')); };
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height,
      hit: hit(r.left + 6, r.top + 6) && hit(r.right - 6, r.top + 6) && hit(r.left + 6, r.bottom - 6) && hit(r.right - 6, r.bottom - 6) && hit((r.left + r.right) / 2, (r.top + r.bottom) / 2) };
  };
  return {
    pad: at(document.querySelector(pane + '.ps-pad canvas')), scrolled: document.querySelector('#ps-panel-body').scrollTop,
    btns: ['.ps-sign-save', '.ps-sign-every', '.ps-place'].map((s) => Object.assign({ s }, at(document.querySelector(pane + s)))),
    vw: innerWidth, vh: innerHeight
  };
});
/* The words on the panel's buttons that are not read whole: outside the button, or cut with an ellipsis. */
const cutLabels = (page) => page.evaluate(() => ['.ps-sign-save', '.ps-sign-every', '.ps-place'].map((s) => {
  const n = document.querySelector('.ps-pane[data-pane="sign"] ' + s), sp = n.querySelector('span'), b = n.getBoundingClientRect(), g = document.createRange();
  g.selectNodeContents(sp);
  const t = g.getBoundingClientRect();
  return (getComputedStyle(sp).display !== 'inline' && sp.scrollWidth > sp.clientWidth) || t.left < b.left || t.right > b.right || t.top < b.top || t.bottom > b.bottom ? sp.textContent + ' (' + t.width + ' in ' + b.width + ')' : '';
}).filter(Boolean).join(', '));
function checkSign(h, r, where, min) {
  min = min || { w: 560, h: 110 };
  h.assert(r.scrolled === 0, where + ': nothing scrolled');
  h.assert(r.pad.h >= min.h, where + ': the pad is at least ' + min.h + ' px high: ' + r.pad.h);
  h.assert(r.pad.w >= min.w, where + ': the pad is wide: ' + r.pad.w);
  h.assert(r.pad.t >= 0 && r.pad.b <= r.vh && r.pad.l >= 0 && r.pad.r <= r.vw && r.pad.hit, where + ': the whole pad is in view and under the finger: ' + JSON.stringify(r.pad));
  r.btns.forEach((b) => {
    h.assert(b.h >= 44 && b.t >= 0 && b.b <= r.vh && b.hit, where + ': ' + b.s + ' is in view, 44 px: ' + JSON.stringify(b));
    h.assert(b.t >= r.pad.b, where + ': ' + b.s + ' is under the pad, not over it');
  });
}
async function drawOnPad(page) {
  const bb = await (await page.$('.ps-pane[data-pane="sign"] .ps-pad canvas')).boundingBox();
  await page.mouse.move(bb.x + 12, bb.y + bb.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 24; i++) await page.mouse.move(bb.x + 12 + i * (bb.width - 24) / 24, bb.y + bb.height / 2 + Math.sin(i) * (bb.height / 2 - 14));
  await page.mouse.up();
  await page.waitForTimeout(120);
}
/* The drawing on the pad: its box, how much of it touches the pad's edge, and what would be placed on the page. */
const inkOf = (page) => page.evaluate(() => {
  const c = document.querySelector('.ps-pane[data-pane="sign"] .ps-pad canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 60) { n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const out = PS.composeSignature();
  return { n, x0, y0, x1, y1, w: c.width, h: c.height, css: [c.clientWidth, c.clientHeight], strokes: PS.sig.strokes.length, png: out ? out.toDataURL() : '', pad: c.toDataURL() };
});
/* The panel has finished sliding (no transition or animation left on it) and the page is fitted to what is left beside it. */
async function atRest(page, where) {
  try {
    await page.waitForFunction(() => {
      const p = document.querySelector('#ps-panel');
      return !p.getAnimations().length && document.querySelector('.pv-page').getBoundingClientRect().right <= p.getBoundingClientRect().left + 1;
    }, null, { timeout: 10000 });
  } catch (e) {
    throw new Error(where + ': the panel did not come to rest beside the page: ' + await page.evaluate(() => { const p = document.querySelector('#ps-panel'), r = p.getBoundingClientRect(); return JSON.stringify({ panel: [r.left, r.right], page: document.querySelector('.pv-page').getBoundingClientRect().right, moving: p.getAnimations().length }); }));
  }
}
async function turn(page, w, hgt) { await page.setViewportSize({ width: w, height: hgt }); await page.waitForTimeout(600); }
/* Every control shown in a bar, by where it is. */
const controls = (page, root) => page.evaluate((r) => [...document.querySelectorAll(r + ' :is(button, input, .ps-brand, .ps-saved, .ps-pageno > span:not(.ps-sr))')]
  .filter((n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden')
  .map((n) => { const b = n.getBoundingClientRect(); return { t: n.getAttribute('data-act') || n.id || n.textContent.trim() || n.className, tag: n.tagName, l: b.left, r: b.right, w: b.width, h: b.height }; })
  .filter((c) => c.w > 0).sort((a, b) => a.l - b.l), root);
function apart(h, list, width, where) {
  list.forEach((c, i) => {
    h.assert(c.l >= -0.5 && c.r <= width + 0.5, where + ': ' + c.t + ' is inside the window: ' + c.l + ' to ' + c.r);
    if (i) h.assert(c.l >= list[i - 1].r - 0.5, where + ': ' + list[i - 1].t + ' (to ' + list[i - 1].r + ') runs under ' + c.t + ' (from ' + c.l + ')');
  });
}
const cases = {};

/* ---------- 1. the signature pad ---------- */

for (const [w, hgt, o] of [[667, 375, {}], [740, 360, {}], [640, 360, {}], [683, 384, { touch: false }], [844, 390, { insets: 47 }]]) {
  const name = w + 'x' + hgt + (o.touch === false ? ' with a mouse' : '') + (o.insets ? ' with side insets' : '');
  cases['phone on its side: the signature pad and its buttons are wholly in view at ' + name] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, w, hgt, o);
    try {
      await openSign(page);
      checkSign(h, await signBoxes(page), name);
      h.assert.equal(await cutLabels(page), '', name + ': the words on the buttons are whole');
      if (o.insets) { const r = await signBoxes(page); h.assert(r.pad.l >= o.insets && r.pad.r <= w - o.insets, 'the pad is clear of the notch'); }
      /* Undo, Clear and the inks: in view beside the tabs, not over them. */
      const row = await controls(page, '.ps-pane[data-pane="sign"] .ps-tabs');
      const tools = await controls(page, '.ps-pane[data-pane="sign"] .ps-padtools');
      h.assert.equal(tools.map((t) => t.t).join(), 'Ink,Undo,Clear', 'the pad tools');
      apart(h, row.concat(tools), w, name + ' tabs row');
      tools.forEach((t) => h.assert(t.h >= 44 && t.w >= 44, t.t + ' is 44 px: ' + t.w + 'x' + t.h));
      await page.click('.ps-ink-go');
      await page.waitForTimeout(150);
      h.assert(await page.evaluate(() => { const r = document.querySelector('.ps-inkbox .ps-sw').getBoundingClientRect(), f = document.querySelector('.ps-pane[data-pane="sign"] .ps-sticky-foot').getBoundingClientRect(); return r.top > 0 && r.bottom < f.top; }), 'Ink shows the colours');
      /* Drawn and placed: the panel gets out of the way, and a tap on the page puts it there. */
      await page.evaluate(() => { document.querySelector('#ps-panel-body').scrollTop = 0; });
      await drawOnPad(page);
      await page.click('.ps-place');
      await page.waitForFunction(() => !PS.S.panel);
      h.assert.equal(await page.evaluate(() => PS.S.tool), 'sign', 'the signature is ready to place');
      await page.waitForTimeout(500);
      const pt = await page.evaluate(() => { const v = document.querySelector('.ps-viewer').getBoundingClientRect(); return [(v.left + v.right) / 2, v.top + v.height * 0.6]; });
      if (o.touch === false) await page.mouse.click(pt[0], pt[1]); else await page.touchscreen.tap(pt[0], pt[1]);
      await page.waitForFunction(() => PS.S.pages.some((p) => p.scene && p.scene.layers.length === 1), null, { timeout: 5000 });
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}

cases['short upright phone: the pad, Undo, Clear and the whole words of every button are in view'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 360, 560);
  try {
    await openSign(page);
    for (const [w, hgt] of [[360, 560], [360, 512], [375, 553], [390, 560], [320, 548], [320, 460], [280, 560], [280, 460], [430, 500]]) {
      const name = w + 'x' + hgt;
      await turn(page, w, hgt);
      checkSign(h, await signBoxes(page), name, { w: w - 40, h: 110 });
      const foot = await page.evaluate(() => document.querySelector('.ps-pane[data-pane="sign"] .ps-sticky-foot').getBoundingClientRect().top);
      const tools = (await page.evaluate(() => [...document.querySelectorAll('.ps-pane[data-pane="sign"] .ps-padtools button')].filter((b) => b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(); return [b.textContent.trim(), r.height, r.bottom]; })));
      h.assert(tools.length === 2 && tools.every((t) => t[1] >= 44 && t[2] <= foot + 1), name + ': Undo and Clear are above the buttons at ' + foot + ': ' + JSON.stringify(tools));
      for (const word of ['Place signature', 'Add another']) {
        await page.evaluate((t) => { document.querySelector('.ps-place span').textContent = t; }, word);
        h.assert.equal(await cutLabels(page), '', name + ': "' + word + '" and its neighbours are read whole');
      }
    }
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  } finally { await close(page); }
};
cases['short window beside a panel, and a narrow folding phone on its side: the buttons never cover the pad'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 768, 501);
  try {
    await openSign(page);
    for (const [w, hgt] of [[768, 501], [911, 512], [1023, 501], [1023, 541], [1024, 480], [1024, 520], [653, 280], [640, 320]]) {
      const name = w + 'x' + hgt;
      await turn(page, w, hgt);
      if (await page.evaluate(() => PS.S.panel) !== 'sign') await openSign(page);
      checkSign(h, await signBoxes(page), name, { w: 280, h: 96 });
      h.assert.equal(await cutLabels(page), '', name + ': the words on the buttons are whole');
      const row = await page.evaluate(() => [...document.querySelectorAll('#ps-panel .ps-panel-head button, .ps-pane[data-pane="sign"] .ps-padtools button, .ps-pane[data-pane="sign"] .ps-tabs button')].filter((b) => b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return b.contains(e) ? '' : b.textContent.trim(); }).filter(Boolean).join());
      h.assert.equal(row, '', name + ': Close, the tabs and the pad tools can all be tapped');
    }
    h.assert.noErrors(page);
  } finally { await close(page); }
};
cases['turning the phone with a finger on the sheet\'s grip ends the drag'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 375, 667);
  try {
    await page.evaluate(() => PS.openPanel('edit'));
    await page.waitForTimeout(600);
    const at = await page.evaluate(() => { const r = document.querySelector('.ps-sheet-handle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.mouse.move(at[0], at[1]);
    await page.mouse.down();
    await page.mouse.move(at[0], at[1] - 60, { steps: 5 });
    h.assert(await page.evaluate(() => document.querySelector('#ps-panel').classList.contains('le-moving')), 'the sheet is being dragged');
    await turn(page, 667, 375);
    const left = await page.evaluate(() => { const p = document.querySelector('#ps-panel'), r = p.getBoundingClientRect(); return { cls: p.className, style: p.getAttribute('style') || '', right: r.right, panel: PS.S.panel }; });
    h.assert(!/le-moving|is-dragging/.test(left.cls) && !/transform|will-change|transition/.test(left.style) && left.panel === 'edit' && Math.abs(left.right - 667) < 1, 'beside the page, at rest: ' + JSON.stringify(left));
    await page.mouse.up();
    h.assert.noErrors(page);
  } finally { await close(page); }
};

for (const [a, b, o] of [[[375, 667], [667, 375], {}], [[390, 844], [844, 390], { insets: 47 }]]) {
  cases['turning a phone (' + a.join('x') + ' and back) with Sign open keeps the drawing, both ways'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, a[0], a[1], o);
    try {
      await openSign(page);
      await drawOnPad(page);
      const up = await inkOf(page);
      h.assert(up.strokes === 1 && up.n > 100, 'drawn upright');
      await turn(page, b[0], b[1]);
      h.assert.equal(await page.evaluate(() => PS.S.panel), 'sign', 'Sign is still open');
      checkSign(h, await signBoxes(page), 'turned');
      const side = await inkOf(page);
      h.assert.equal(side.png, up.png, 'what would be placed is the same');
      h.assert(side.x0 > 0 && side.y0 > 0 && side.x1 < side.w - 1 && side.y1 < side.h - 1 && side.n > 100, 'all of it is on the pad: ' + JSON.stringify([side.x0, side.y0, side.x1, side.y1, side.w, side.h]));
      h.assert(Math.abs((side.x0 + side.x1) / 2 - side.w / 2) < side.w * 0.06, 'in the middle of the wider pad');
      await turn(page, a[0], a[1]);
      const again = await inkOf(page);
      h.assert.equal(again.pad, up.pad, 'turned back, the pad is as it was');
      h.assert.equal(await page.evaluate(() => document.querySelector('#ps-panel').getAttribute('data-snap')), 'full', 'the sheet is at its full size');
      /* The other way: a wide drawing made on its side, then upright, where it is made smaller to fit. */
      await turn(page, b[0], b[1]);
      await page.evaluate(() => [...document.querySelectorAll('.ps-padtools button')].find((x) => /Clear/.test(x.textContent)).click());
      h.assert.equal((await inkOf(page)).n, 0, 'Clear empties the pad');
      await drawOnPad(page);
      const wide = await inkOf(page);
      h.assert(wide.x1 - wide.x0 > wide.w * 0.9, 'drawn across the whole wide pad: ' + wide.x0 + ' to ' + wide.x1);
      await turn(page, a[0], a[1]);
      const small = await inkOf(page);
      h.assert(small.x0 > 0 && small.x1 < small.w - 1 && small.x1 - small.x0 > small.w * 0.8, 'the wide one fits upright: ' + JSON.stringify([small.x0, small.x1, small.w]));
      h.assert.equal(small.png, wide.png, 'and is placed at full size');
      /* A second stroke lands under the finger while the view is smaller. */
      const bb = await (await page.$('.ps-pane[data-pane="sign"] .ps-pad canvas')).boundingBox();
      await page.mouse.move(bb.x + 40, bb.y + 12); await page.mouse.down(); await page.mouse.move(bb.x + 90, bb.y + 12, { steps: 6 }); await page.mouse.up();
      await page.waitForTimeout(100);
      const hit = await page.evaluate(() => { const c = document.querySelector('.ps-pane[data-pane="sign"] .ps-pad canvas'), d = c.getContext('2d').getImageData(60, 8, 10, 9).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n; });
      h.assert(hit > 0, 'the new stroke is where the finger was');
      h.assert.equal((await inkOf(page)).strokes, 2, 'two strokes');
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}

cases['phone on its side: Edit, Fill and Pages open beside the page, and turning keeps them open'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 667, 375);
  try {
    for (const id of ['edit', 'fill', 'pages']) {
      await page.evaluate((i) => PS.openPanel(i), id);
      await atRest(page, id);
      const r = await page.evaluate(() => {
        const b = (s) => { const x = document.querySelector(s).getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom, w: x.width }; };
        return { panel: b('#ps-panel'), page: b('.pv-page'), rail: b('.ps-rail'), top: b('.ps-top'), save: b('.ps-save'), st: b('.ps-status') };
      });
      h.assert(r.page.w >= 280 && r.page.r <= r.panel.l + 1, id + ': at least 280 px of page beside the panel: ' + JSON.stringify(r));
      h.assert(r.panel.t >= r.top.b - 1 && r.panel.b <= r.rail.t + 1 && Math.abs(r.panel.r - 667) < 0.5, id + ': the panel is between the top bar and the tabs');
      h.assert(r.st.r <= r.panel.l + 1, id + ': the bottom bar is beside the panel');
      apart(h, await controls(page, '.ps-status'), r.panel.l, id + ' bottom bar');
    }
    await page.evaluate(() => PS.openPanel('edit'));
    await turn(page, 375, 667);
    h.assert.equal(await page.evaluate(() => PS.S.panel + ':' + document.querySelector('#ps-panel').getAttribute('data-snap')), 'edit:half', 'upright it is the sheet again');
    const sheet = await page.evaluate(() => { const r = document.querySelector('#ps-panel').getBoundingClientRect(); return [r.left, r.width, r.bottom]; });
    h.assert(sheet[0] === 0 && sheet[1] === 375 && sheet[2] <= 667, 'the sheet is as wide as the screen: ' + sheet);
    await turn(page, 667, 375);
    h.assert(await page.evaluate(() => document.querySelector('#ps-panel').getBoundingClientRect().left) >= 300, 'and beside the page again');
    await page.click('#ps-panel [data-act="panel-close"]');
    await page.waitForTimeout(500);
    h.assert(await page.evaluate(() => !PS.S.panel && getComputedStyle(document.querySelector('#ps-panel')).visibility === 'hidden' && document.querySelector('.pv-page').getBoundingClientRect().width > 560), 'closed, the page has the whole width');
    h.assert(await h.noOverflow(page), 'no sideways scroll');
    h.assert.noErrors(page);
  } finally { await close(page); }
};

/* ---------- 2. the notch ---------- */

cases['notched iPhone on its side: every panel starts where the rail ends, and every tool can be tapped'] = async ({ browser, base, h }) => {
  for (const insets of [47, 0]) {
    const page = await studio(h, browser, base, 844, 390, { insets });
    try {
      for (const id of ['edit', 'sign', 'fill', 'protect', 'convert', 'tools', 'pages']) {   /* Pages is open to begin with */
        await page.locator('.ps-rail [data-panel="' + id + '"]').click({ timeout: 4000 });
        await page.waitForTimeout(350);
        const r = await page.evaluate(() => { const p = document.querySelector('#ps-panel').getBoundingClientRect(), s = document.querySelector('.ps-rail').getBoundingClientRect(); return { l: p.left, r: p.right, w: p.width, rail: s.right, on: document.body.getAttribute('data-panel') }; });
        h.assert(r.on, id + ' opened with the panel before it still open');
        h.assert(Math.abs(r.l - r.rail) < 1, id + ': the panel starts at the rail\'s end (' + insets + '): ' + JSON.stringify(r));
        h.assert.equal(Math.round(r.rail), 68 + insets, 'the rail is clear of the notch');
        h.assert(id === 'sign' ? Math.round(r.r) === 844 - insets : Math.round(r.w) === 340, id + ' width: ' + r.w);
      }
      apart(h, await controls(page, '.ps-top'), 844 - insets, 'top bar');
      h.assert.noErrors(page);
    } finally { await close(page); }
  }
};

/* ---------- 3. the top bar ---------- */

async function checkTop(h, page, w, touch, where) {
  const list = await controls(page, '.ps-top');
  apart(h, list, w, where);
  const by = (t) => list.find((c) => c.t === t);
  h.assert(by('save') && by('save').r <= w, where + ': Save PDF is on the screen');
  if (w >= 768) {
    h.assert(list.some((c) => /ps-save-more/.test(c.t)), where + ': its arrow too');
    h.assert(by('ps-name').w >= 120, where + ': the name has 120 px: ' + by('ps-name').w);
    ['undo', 'redo'].forEach((a) => h.assert(by(a), where + ': ' + a + ' stays'));
  }
  if (touch) list.filter((c) => c.tag === 'BUTTON').forEach((c) => h.assert(c.h >= 44, where + ': ' + c.t + ' is 44 px high: ' + c.h));
}
for (const touch of [true, false]) {
  cases['top bar: Save PDF on the screen and nothing overlapping from 280 to 1440 px, ' + (touch ? 'touch' : 'mouse')] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, 820, 1100, { touch });
    try {
      for (const w of [280, 320, 360, 390, 430, 600, 767, 768, 780, 810, 820, 834, 899, 900, 912, 1000, 1023, 1024, 1060, 1099, 1100, 1140, 1180, 1279, 1280, 1366, 1440]) {
        await page.setViewportSize({ width: w, height: 1100 });
        await page.waitForTimeout(60);
        await checkTop(h, page, w, touch, w + ' px');
      }
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}
cases['top bar: it holds in every theme, and when the file is not kept'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 768, 1024);
  try {
    for (const skin of ['', 'aqua', 'lapis', 'graphite', 'paper', 'contrast', 'lumen', 'folio']) {
      await page.evaluate((s) => { if (s) document.documentElement.setAttribute('data-skin', s); else document.documentElement.removeAttribute('data-skin'); }, skin);
      for (const w of [768, 900, 1024, 1100]) {
        await page.setViewportSize({ width: w, height: 1024 });
        await page.waitForTimeout(80);
        await checkTop(h, page, w, true, (skin || 'clear') + ' ' + w);
      }
    }
    /* Storage says it is full: the words show whole, stay through further edits, and go with the next save that works. */
    await page.evaluate(async () => {
      document.documentElement.removeAttribute('data-skin');
      LE.pdfKeep._save = LE.pdfKeep.save;
      LE.pdfKeep.save = () => Promise.reject(new DOMException('full', 'QuotaExceededError'));
      await PS.autosave();
      PS.markDirty();
    });
    h.assert.equal(await page.evaluate(() => { const s = document.querySelector('#ps-saved'); return s.textContent + '|' + s.title; }), 'Not kept (storage full)|Not kept (storage full)', 'still said after an edit');
    for (const w of [768, 820, 1100]) {
      await page.setViewportSize({ width: w, height: 1024 });
      await page.waitForTimeout(80);
      await checkTop(h, page, w, true, 'not kept ' + w);
      h.assert.equal(await page.evaluate(() => { const s = document.querySelector('#ps-saved'); return s.innerText.trim() + (s.scrollWidth > s.clientWidth ? ' cut' : ''); }), 'Not kept', 'the warning is read whole at ' + w);
    }
    h.assert.equal(await page.evaluate(async () => { LE.pdfKeep.save = LE.pdfKeep._save; await PS.autosave(); const s = document.querySelector('#ps-saved'); return s.textContent + '|' + s.title + '|' + s.className; }), 'Kept on this device||ps-saved', 'nothing of the warning is left after a save that works');
  } finally { await close(page); }
};
cases['small laptop: with Pages open the page starts where the panel ends'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 1100, 700, { touch: false });
  try {
    await page.waitForFunction(() => PS.S.panel === 'pages');
    for (const w of [1024, 1100, 1279, 1280]) {
      await page.setViewportSize({ width: w, height: 700 });
      await page.waitForTimeout(100);
      const gap = await page.evaluate(() => document.querySelector('.ps-stage').getBoundingClientRect().left - document.querySelector('#ps-panel').getBoundingClientRect().right);
      h.assert(Math.abs(gap) <= 1, 'no empty band at ' + w + ': ' + gap);
    }
    h.assert.noErrors(page);
  } finally { await close(page); }
};
cases['tablet: More in the top bar has Search, Find and Settings, one tap each'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 820, 1180);
  try {
    h.assert.equal(await page.evaluate(() => document.querySelector('[data-top-more]').textContent.trim()), 'More', 'a word on the button');
    await page.click('[data-top-more]');
    const items = await page.evaluate(() => [...document.querySelectorAll('#ps-topmore button')].map((b) => { const r = b.getBoundingClientRect(); return b.querySelector('strong').textContent + ':' + (r.height >= 44 && r.right <= innerWidth && r.left >= 0); }));
    h.assert.equal(items.join(), 'Search:true,Find:true,Settings:true', 'More');
    await page.click('#ps-topmore [data-top-go="find"]');
    await page.waitForFunction(() => !document.getElementById('ps-find').hidden && document.getElementById('ps-topmore').hidden);
    await page.click('[data-top-more]');
    await page.click('#ps-topmore [data-top-go="settings"]');
    await page.waitForFunction(() => !document.getElementById('ps-settings').hidden);
    const set = await page.evaluate(() => { const r = document.getElementById('ps-settings').getBoundingClientRect(); return [r.left, r.right, r.top]; });
    h.assert(set[0] >= 0 && set[1] <= 820 && set[2] > 40, 'Settings opens under More: ' + set);
    await page.mouse.click(500, 900);
    await page.click('[data-top-more]');
    await page.click('#ps-topmore [data-top-go="search"]');
    await page.waitForSelector('dialog.le-qs[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog.le-qs[open]', { state: 'detached', timeout: 3000 }).catch(() => {});
    await page.click('[data-top-more]');
    await page.mouse.click(500, 900);
    h.assert(await page.evaluate(() => document.getElementById('ps-topmore').hidden), 'a tap beside it closes it');
    h.assert.noErrors(page);
  } finally { await close(page); }
};

cases['tablet: More by keyboard, and it closes when its button goes'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 820, 1180);
  const open = () => page.evaluate(() => !document.getElementById('ps-topmore').hidden), on = () => page.evaluate(() => { const a = document.activeElement; return a.hasAttribute('data-top-more') ? 'More' : a.getAttribute('data-top-go') || a.tagName; });
  try {
    await page.focus('[data-top-more]');
    await page.keyboard.press('Enter');
    h.assert.equal(await open() + ':' + await on(), 'true:search', 'Enter opens it on its first item');
    await page.keyboard.press('Escape');
    h.assert.equal(await open() + ':' + await on(), 'false:More', 'Escape goes back to the button');
    await page.keyboard.press('Enter');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.getElementById('ps-topmore').hidden, null, { timeout: 2000 });
    await page.focus('[data-top-more]');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('ps-settings').hidden);
    h.assert.equal(await on(), 'More', 'Settings leaves the focus on More');
    await page.mouse.click(500, 900);
    await page.click('[data-top-more]');
    await turn(page, 1180, 820);
    h.assert.equal(await open(), false, 'the wide top bar has no More, so its list is gone');
    /* The phone's own More goes when the phone is turned into a wider shape. */
    await turn(page, 667, 375);
    await page.click('.ps-rail [data-more]');
    h.assert(await page.evaluate(() => !document.getElementById('ps-more').hidden), 'the phone\'s More is open');
    await turn(page, 844, 390);
    h.assert(await page.evaluate(() => document.getElementById('ps-more').hidden && document.querySelector('.ps-rail [data-more]').getAttribute('aria-expanded') === 'false'), 'and closed at 844');
    /* On a short screen Settings opens beside More, not over it. */
    await page.click('[data-top-more]');
    await page.click('#ps-topmore [data-top-go="settings"]');
    await page.waitForFunction(() => !document.getElementById('ps-settings').hidden);
    const over = await page.evaluate(() => { const s = document.getElementById('ps-settings').getBoundingClientRect(), b = document.querySelector('[data-top-more]').getBoundingClientRect(); return [s.left, s.right, b.left]; });
    h.assert(over[0] >= 0 && over[1] <= over[2], 'Settings is beside More: ' + over);
    h.assert.noErrors(page);
  } finally { await close(page); }
};

/* ---------- 4. the bottom bar ---------- */

for (const n of [3, 1200]) {
  cases['bottom bar without container sizes (iOS 15): nothing overlaps, upright or beside a panel, with ' + n + ' pages'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, 667, 375, { pages: n, noContainers: true });
    try {
      if (n > 9) await page.evaluate(() => PS.goTo(PS.S.pages.length - 1));
      await page.evaluate(() => PS.openPanel('edit'));
      for (const w of [560, 568, 640, 667, 736, 767]) {
        await turn(page, w, w === 568 ? 320 : 375);
        await atRest(page, String(w));
        const side = await page.evaluate(() => document.querySelector('#ps-panel').getBoundingClientRect().left), list = await controls(page, '.ps-status');
        apart(h, list, side, n + ' pages beside Edit, ' + w + ' px');
        ['prev-page', 'next-page', 'undo', 'redo'].forEach((a) => h.assert(list.some((c) => c.t === a && c.w >= 44), a + ' stays at ' + w));
      }
      await page.evaluate(() => PS.openPanel(''));
      for (const w of [280, 320, 330, 360, 375, 390, 414, 428, 667]) {
        await turn(page, w, w === 667 ? 375 : 700);
        apart(h, await controls(page, '.ps-status'), w, n + ' pages, ' + w + ' px');
      }
      h.assert((await controls(page, '.ps-status')).some((c) => c.t === 'fit-width'), 'with no panel at 667 the zoom figure is there');
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}

for (const n of [3, 120, 1200]) {
  cases['bottom bar: nothing overlaps from 280 to 430 px with ' + n + ' pages'] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, 360, 700, { pages: n });
    try {
      if (n > 9) await page.evaluate(() => PS.goTo(PS.S.pages.length - 1));   /* the widest number in the page box */
      for (const w of [280, 300, 320, 329, 330, 340, 359, 360, 375, 389, 390, 412, 430]) {
        await page.setViewportSize({ width: w, height: 700 });
        await page.waitForTimeout(150);
        const list = await controls(page, '.ps-status');
        apart(h, list, w, n + ' pages, ' + w + ' px');
        ['prev-page', 'next-page', 'undo', 'redo'].forEach((a) => { const c = list.find((x) => x.t === a); h.assert(c && c.w >= 44 && c.h >= 44, a + ' is 44 px at ' + w + ': ' + JSON.stringify(c)); });
        h.assert.equal(list.some((c) => c.t === 'fit-width'), w >= (n > 99 ? 430 : 390), 'the zoom figure at ' + w);
        h.assert(await page.evaluate(() => { const i = document.querySelector('#ps-page-input'); return i.scrollWidth <= i.clientWidth + 1; }), 'the page number fits its box at ' + w);
      }
      await page.setViewportSize({ width: 280, height: 700 });
      h.assert(await h.noOverflow(page), 'no sideways scroll at 280');
      /* What left the bar has a place: Fit in More, Organize in Pages. */
      await page.click('.ps-rail [data-more]');
      const more = await page.evaluate(() => { const r = document.querySelector('#ps-more').getBoundingClientRect(); return { top: r.top, go: [...document.querySelectorAll('[data-more-go]')].map((b) => b.getAttribute('data-more-go')), cut: [...document.querySelectorAll('#ps-more strong')].filter((s) => s.scrollWidth > s.clientWidth + 1).length }; });
      h.assert(more.go.includes('fit-width') && more.go.includes('fit-page') && more.top > 0 && !more.cut, 'More has Fit width and Fit page: ' + JSON.stringify(more));
      /* The page refits a moment after the window changes: read the zoom once it has stopped changing. */
      const before = await page.evaluate(async () => { let z = 0, same = 0; while (same < 6) { await new Promise((r) => setTimeout(r, 50)); same = PS.S.zoom === z ? same + 1 : 0; z = PS.S.zoom; } return z; });
      await page.click('[data-more-go="fit-page"]');
      await page.waitForFunction(() => PS.S.fit === 'page' && document.getElementById('ps-more').hidden);
      await page.evaluate(() => { PS.setZoom(PS.S.zoom * 2); });
      await page.click('.ps-rail [data-more]');
      await page.click('[data-more-go="fit-width"]');
      await page.waitForFunction((z) => Math.abs(PS.S.zoom - z) < 0.15 && PS.S.fit === 'width', before);
      await page.evaluate(() => PS.openPanel('pages'));
      h.assert(await page.evaluate(() => [...document.querySelectorAll('#ps-panel .ps-tile')].some((t) => t.textContent.trim() === 'Organize')), 'Pages has Organize');
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}

/* The quick tools: words and icons on one centre line (by the capital letters, whatever font the device has), one gap between
   tools, words on every width, and a finger's height on touch screens. */
for (const [w, hgt, touch] of [[1366, 768, false], [820, 1180, true], [390, 844, true]]) {
  cases[`quick tools: words centred on their icons, one gap, always named at ${w}x${hgt}`] = async ({ browser, base, h }) => {
    const page = await studio(h, browser, base, w, hgt, { touch });
    try {
      await page.waitForSelector('.ps-ctx-row [data-pet-chip]');
      const r = await page.evaluate(() => [...document.querySelectorAll('.ps-ctx-row .ps-chip')].map((c) => {
        const b = c.getBoundingClientRect(), i = c.querySelector('svg').getBoundingClientRect(), t = c.querySelector('span').getBoundingClientRect();
        return { n: c.textContent.trim(), l: b.left, r: b.right, h: b.height, off: Math.abs((t.top + t.bottom) / 2 - (b.top + b.bottom) / 2), icon: c.querySelector('svg').dataset.icon === 'sign' ? 0 : Math.abs((i.top + i.bottom) / 2 - (b.top + b.bottom) / 2), th: t.height, tw: t.width, ih: i.height };
      }));
      h.assert(r.length > 8, 'the tools are there');
      r.forEach((c, k) => {
        h.assert(c.tw > 10, c.n + ': its name shows');
        h.assert(c.off <= 0.5 && c.icon <= 0.5, `${c.n}: word ${c.off} and icon ${c.icon} px off the middle`);
        h.assert(c.th < 11, `${c.n}: the word is measured by its capitals, not its line (${c.th} px)`);
        h.assert(c.ih >= 13 && c.ih <= 18, `${c.n}: an icon as tall as the capitals (${c.ih} px square)`);
        h.assert(c.h >= (touch ? 44 : 36), c.n + ': height ' + c.h);
        if (k) h.assert(Math.abs(c.l - r[k - 1].r - 8) < 0.6, `${c.n}: gap ${c.l - r[k - 1].r}`);
      });
      h.assert.noErrors(page);
    } finally { await close(page); }
  };
}

cases['signing on a small phone on its side: the pad is whole and at least 130 px high, over its buttons, and keeps what was drawn'] = async ({ browser, base, h }) => {
  for (const [w, hgt] of [[640, 300], [740, 300], [740, 360], [800, 300]]) {
    const page = await studio(h, browser, base, 360, 740);
    await page.evaluate(() => PS.openPanel('sign'));
    await page.waitForTimeout(500);
    const box = await page.locator('.ps-pane[data-pane="sign"] canvas').first().boundingBox();
    await page.mouse.move(box.x + 40, box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 90, { steps: 6 }); await page.mouse.up();
    const inkAt = () => page.evaluate(() => { const c = document.querySelector('.ps-pane[data-pane="sign"] canvas'), px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (px[(y * c.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x1 - x0, y1 - y0].map((n) => Math.round(n / (c.width / c.clientWidth))); });
    const was = await inkAt();
    await turn(page, w, hgt);
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const c = document.querySelector('.ps-pane[data-pane="sign"] canvas'), b = c.getBoundingClientRect(), foot = document.querySelector('.ps-pane[data-pane="sign"] .ps-sticky-foot').getBoundingClientRect();
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i]) ink++;
      return { top: b.top, bottom: b.bottom, h: b.height, foot: foot.top, end: foot.bottom, ink, seen: document.elementFromPoint(b.left + b.width / 2, b.bottom - 3) === c || c.parentNode.contains(document.elementFromPoint(b.left + b.width / 2, b.bottom - 3)) };
    });
    h.assert(r.h >= 130 && r.top >= 0 && r.bottom <= r.foot && r.end <= hgt + 1 && r.seen, w + 'x' + hgt + ': ' + JSON.stringify(r));
    h.assert(r.ink > 50, w + 'x' + hgt + ': what was drawn is still there');
    await turn(page, 360, 740);
    await page.waitForTimeout(400);
    const back = await inkAt();
    h.assert(back.every((n, i) => Math.abs(n - was[i]) <= 3), 'upright again, as it was drawn: ' + was + ' then ' + back);
    await page.close();
  }
};

module.exports = cases;
