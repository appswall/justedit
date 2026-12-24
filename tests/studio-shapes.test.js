'use strict';
/* The Design Studio on every screen shape (tests/lib/shapes.js has the shapes and the four checks): the home, the header, the
   panel beside the canvas on a phone on its side, touch sizes on tablets, long and wide pages, and typing on a phone on its
   side. What one named screen must do has its own case; the last cases walk the surfaces through all the shapes. */
const shapes = require('./lib/shapes');
const cases = {};
const S = (w, hh, touch) => shapes.shape(w, hh, touch !== false);

/* Known exceptions, each with its reason (see shapes.js, `allow`). */
const ALLOW = [
  { check: 'covered', at: '.sx-tabs-row, .sx-chips.is-scroll', why: 'rows that swipe sideways under their own fade' },
];

/* The studio with the sample photo open and selected. */
async function sample(browser, base, s, opts) {
  const page = await shapes.open(browser, base, '/studio/', s, opts);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.useSample && window.LEStudio.scene);
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
  await page.waitForTimeout(500);
  return page;
}
const resize = async (page, w, hh, ms) => { await page.setViewportSize({ width: w, height: hh }); await page.waitForTimeout(ms || 450); };
const rect = (page, sel) => page.evaluate((q) => { const e = document.querySelector(q); if (!e || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);

/* ---------- The home ---------- */
cases['home: the title starts where the search box starts, from a phone to a 3840 px screen'] = async ({ browser, base, h }) => {
  const page = await shapes.open(browser, base, '/studio/', S(1440, 900, false));
  await page.waitForSelector('.sh-main h1');
  for (const w of [390, 1366, 1440, 1536, 1920, 2560, 3440, 3840]) {
    await resize(page, w, 900, 200);
    const m = await page.evaluate(() => ({ h: document.querySelector('.sh-main h1').getBoundingClientRect().left, s: document.querySelector('.sh-main .sh-search').getBoundingClientRect().left }));
    h.assert(Math.abs(m.h - m.s) <= 1, w + ': title at ' + m.h + ', search box at ' + m.s);
  }
  h.assert.noErrors(page);
};

/* ---------- The header on small phones ---------- */
cases['header, 280 to 480 px: nothing overlaps, the last button is in the window, Redo is in view, the name joins at 430 px'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(412, 780));
  const want = { 280: 'fileMenu yourDesigns undo redo export', 320: 'fileMenu yourDesigns search undo redo export', 360: 'fileMenu yourDesigns search undo redo mode:toggle export', 412: 'fileMenu yourDesigns search undo redo mode:toggle export', 430: 'fileMenu sx-name yourDesigns search undo mode:toggle export' };
  for (const w of [280, 300, 320, 340, 360, 375, 390, 412, 430, 480]) {
    await resize(page, w, 700, 250);
    const m = await page.evaluate(() => [...document.querySelectorAll('#sx-head button, #sx-head input')].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.cmd || b.id || (b.hasAttribute('data-search') ? 'search' : ''), l: r.left, r: r.right, w: r.width, h: r.height, cut: b.scrollWidth - b.clientWidth }; }));
    m.filter((x) => x.id !== 'sx-name').forEach((x) => h.assert(x.w >= 43.5 && x.h >= 43.5 && x.cut <= 1, w + ': ' + JSON.stringify(x)));
    m.slice(1).forEach((x, i) => h.assert(x.l >= m[i].r - 0.5, w + ': ' + x.id + ' starts at ' + x.l + ', ' + m[i].id + ' ends at ' + m[i].r));
    h.assert(m[m.length - 1].r <= w, w + ': the last button ends at ' + m[m.length - 1].r);
    if (want[w]) h.assert.equal(m.map((x) => x.id).join(' '), want[w], w + ': the buttons');
    if (w < 430) continue;
    const n = await rect(page, '#sx-name');
    h.assert(n.w >= 72 && n.h >= 44, w + ': the name is ' + n.w + ' x ' + n.h);
    await page.touchscreen.tap((n.l + n.r) / 2, (n.t + n.b) / 2);
    h.assert.equal(await page.evaluate(() => document.activeElement.id), 'sx-name', w + ': the tap edits the name');
    await page.evaluate(() => document.activeElement.blur());
  }
  h.assert.noErrors(page);
};

cases['a small phone: Redo works from the header, and the Menu has the design name and says how saving stands'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(360, 740));
  await page.evaluate(() => window.LEStudio.addText({ text: 'Hi', size: 200 }));
  const n = () => page.evaluate(() => window.LEStudio.scene.layers().length);
  h.assert(await page.locator('#sx-head [data-cmd=redo]').isDisabled(), 'nothing to redo yet');
  await page.locator('#sx-head [data-cmd=undo]').tap();
  h.assert.equal(await n(), 1, 'undone');
  await page.locator('#sx-head [data-cmd=redo]').tap();
  h.assert.equal(await n(), 2, 'and back');
  await page.locator('#sx-head [data-cmd=fileMenu]').tap();
  await page.locator('#sx-mm-name').fill('Autumn poster 25');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.project.name), 'Autumn poster 25');
  await page.waitForFunction(() => /^Saved on this device, just now/.test(document.querySelector('.sx-mm-save').textContent), null, { timeout: 8000 });
  h.assert(await page.evaluate(async () => (await window.LE.project.list()).some((d) => d.name === 'Autumn poster 25')), 'renamed in Your designs');
  /* a save that fails: said in the Menu, and under the Menu button, until one works */
  await page.evaluate(() => { const P = window.LE.project; window.__save = P.save; P.save = () => Promise.reject(new Error('no room')); window.LEStudio.markDirty(); });
  await page.waitForFunction(() => /^Not saved/.test(document.querySelector('.sx-mm-save').textContent), null, { timeout: 8000 });
  await page.keyboard.press('Escape');
  const b = await rect(page, '#sx-head .sx-lbl-bad');
  h.assert(b && b.l >= 0, 'Not saved under the Menu button');
  const over = await page.evaluate(() => { const r = [...document.querySelectorAll('#sx-head button')].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()); return r.some((x, i) => i && x.left < r[i - 1].right - 0.5) || r[r.length - 1].right > innerWidth; });
  h.assert(!over, 'the longer word pushes nothing');
  await page.evaluate(() => { window.LE.project.save = window.__save; window.LEStudio.markDirty(); });
  await page.waitForFunction(() => !document.getElementById('sx').classList.contains('is-unsaved'), null, { timeout: 8000 });
  h.assert.noErrors(page);
};

cases['first hint on phones: over no control, every tab still opens its panel under it, and Got it is for good'] = async ({ browser, base, h }) => {
  for (const [w, hh] of [[320, 568], [360, 740], [390, 844], [667, 375]]) {
    const page = await shapes.open(browser, base, '/studio/', S(w, hh));
    await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await page.evaluate(() => { localStorage.removeItem('le-studio-coach'); window.LEStudio.newDesign(1080, 1080, 'Post'); });
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.LEStudio.coach(0));
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const n = document.querySelector('.sx-coach'); if (!n) return null;
      const a = n.getBoundingClientRect();
      return { l: a.left, r: a.right, hit: [...document.querySelectorAll('#sx button')].filter((b) => b.checkVisibility()).filter((b) => { const x = b.getBoundingClientRect(); return x.width && x.left < a.right && x.right > a.left && x.top < a.bottom && x.bottom > a.top; }).map((b) => b.textContent) };
    });
    if (w < 600) h.assert(m, w + ': the hint shows');
    if (m) {
      h.assert(!m.hit.length && m.l >= 8 && m.r <= w - 8, w + ': ' + JSON.stringify(m));
      await page.locator('.sx-coach button').tap();
      await page.waitForTimeout(400);
      h.assert.equal(await page.locator('.sx-coach').count(), 0, 'gone');
      h.assert.equal(await page.evaluate(() => localStorage.getItem('le-studio-coach')), '"done"', 'for good');
      if (w === 360) for (const t of ['elements', 'text', 'photos']) {
        await page.evaluate(() => { window.LEStudio.closePanel(); localStorage.removeItem('le-studio-coach'); });
        await page.waitForTimeout(500);
        await page.evaluate(() => window.LEStudio.coach(0));
        await page.waitForSelector('.sx-coach');
        await page.locator('#sx-tabs [data-panel-btn=' + t + ']').tap();
        await page.waitForFunction((x) => window.LEStudio.S.panel === (x === 'photos' ? 'uploads' : x), t, { timeout: 8000 });
      }
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a message about a change goes when the change is undone, and never lies over the chips'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(390, 844));
  await page.evaluate(() => { window.LEStudio.scene.select([]); window.LEStudio.size.apply(600, 3600); });
  await page.waitForFunction(() => !document.getElementById('sx-toast').hidden && document.querySelector('.sx-stage-chips button'), null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const [t, c] = [await rect(page, '#sx-toast'), await rect(page, '.sx-stage-chips')];
  h.assert(t && c && t.b <= c.t, 'the message ends at ' + (t && t.b) + ', the chips start at ' + (c && c.t));
  await page.locator('#sx-head [data-cmd=undo]').tap();
  await page.waitForTimeout(350);
  h.assert(await page.evaluate(() => document.getElementById('sx-toast').hidden), 'the message went with it');
  h.assert.noErrors(page);
};

cases['header at 280 px: Search, Your designs and Expert mode, which stepped out, open from the Menu'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(280, 653));
  const menu = async (tab, card) => {
    await page.locator('#sx-head [data-cmd=fileMenu]').tap();
    await page.locator('#sx-pop [data-mm-tab="' + tab + '"]').tap();
    await page.locator('#sx-pop .sx-mm-card[data-cmd="' + card + '"]').tap();
  };
  await menu('file', 'searchAll');
  await page.waitForFunction(() => { const a = document.activeElement; return a && a.tagName === 'INPUT' && a.closest('[role=dialog], dialog') && !document.getElementById('sx').contains(a); }, null, { timeout: 8000 });
  h.assert(await page.evaluate(() => document.getElementById('sx-pop').hidden), 'the Menu closed');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await menu('file', 'projects');
  await page.waitForFunction(() => window.LEStudio.S.panel === 'projects');
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(400);
  await menu('view', 'mode:expert');
  await page.waitForFunction(() => document.getElementById('sx').classList.contains('is-expert'), null, { timeout: 20000 });
  /* Expert's own header, and with agent mode on: nothing lies on anything there either */
  for (const w of [280, 320, 340, 360, 412]) {
    await resize(page, w, 700, 300);
    const m = await page.evaluate(() => [...document.querySelectorAll('#sx-head button, #sx-head input')].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => { const r = b.getBoundingClientRect(); return { id: b.dataset.cmd || b.id, l: r.left, r: r.right }; }));
    m.slice(1).forEach((x, i) => h.assert(x.l >= m[i].r - 0.5, 'Expert ' + w + ': ' + x.id + ' starts at ' + x.l + ', ' + m[i].id + ' ends at ' + m[i].r));
    h.assert(m[m.length - 1].r <= w, 'Expert ' + w + ': the last button ends at ' + m[m.length - 1].r);
  }
  h.assert.noErrors(page);
};

cases['home, touch: every item of the side menu has room for its words, with a gap before the next picture; a finger never makes an item smaller'] = async ({ browser, base, h }) => {
  const page = await shapes.open(browser, base, '/studio/', S(844, 390));
  await page.waitForSelector('.sh-main h1');
  await page.waitForTimeout(500);
  for (const s of [S(844, 390), S(932, 430), S(768, 1024), S(1024, 768), S(1180, 820)]) {
    await resize(page, s.w, s.h, 300);
    const m = await page.evaluate(() => [...document.querySelectorAll('.sh-side .sh-nav-it')].filter((e) => e.checkVisibility()).map((e) => {
      const g = document.createRange(); g.selectNodeContents(e);
      const c = g.getBoundingClientRect(), r = e.getBoundingClientRect();
      return { t: e.innerText.trim().replace(/\s+/g, ' '), top: c.top, bottom: c.bottom, h: r.height };
    }));
    h.assert(m.length >= 8, s.name + ': the menu shows');
    m.forEach((x, i) => {
      h.assert(x.h >= (s.w < 1100 ? 51.5 : 43.5), s.name + ': ' + x.t + ' is ' + x.h + ' px high');
      if (i) h.assert(x.top - m[i - 1].bottom >= 10, s.name + ': ' + (x.top - m[i - 1].bottom) + ' px between ' + m[i - 1].t + ' and ' + x.t);
    });
    const bad = await shapes.audit(page, s, { surface: 'home menu', fits: '.sh-side', targets: '.sh-side', allow: ALLOW });
    h.assert(!bad.length, shapes.say(bad));
  }
  h.assert.noErrors(page);
};

/* ---------- A phone on its side: the panel beside the canvas ---------- */
const SIDE = [S(667, 375), S(740, 360), S(640, 360), S(683, 384, false)];
/* the canvas, the photo and the panel as they show; `bad`: what the page says against the state (docs/PANELS.md) */
const look = (page) => page.evaluate(() => {
  const C = window.LEStudio, b = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const st = b(document.getElementById('sx-stage')), pn = document.getElementById('sx-panel'), l = C.scene.layers()[0], v = l && C.scene.screenRect(l.id);
  const over = ['sx-objrail', 'sx-objrail-tab'].map((i) => document.getElementById(i)).filter((e) => e && !e.hidden && e.getClientRects().length).map(b);
  return { stage: st, panel: pn.hidden ? null : b(pn), photo: v && { l: v.left, t: v.top, r: v.right, b: v.bottom, w: v.width, h: v.height }, over, tabs: b(document.getElementById('sx-tabs')), bad: C.panels.check(true), repairs: C.panels.state().repairs, scroll: document.getElementById('sx-panel-body').scrollTop, sel: C.sel().join(), open: C.S.panel, sheet: C.S.sheet, shelf: (document.querySelector('#sx-panel-body .xm-shelf') || {}).offsetHeight || 0 };
});
for (const s of SIDE) {
  cases[s.name + (s.touch ? ' touch' : ' mouse (a laptop at 200 %)') + ': Templates, Text, Edit photo, Layers and Download open beside the canvas, and the photo stays in view'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, s);
    await page.evaluate(() => { const C = window.LEStudio; C.scene.select([C.scene.layers()[0].id]); });
    for (const id of ['design', 'text', 'photo', 'layers', 'export']) {
      await h.openPanel(page, id);
      await page.waitForTimeout(600);
      const cut = (await shapes.audit(page, s, { surface: id + ' beside the canvas', fits: '#sx-panel [role=tab], #sx-panel-head', allow: ALLOW })).filter((x) => x.check === 'spill');
      h.assert(!cut.length, shapes.say(cut));
      if (id === 'design') h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('#sx-panel [role=tablist]')][0].innerText.trim().split(/\s+/).join()), 'Templates,Layouts,Resize');
      const m = await look(page), at = s.name + ' ' + id + ': ';
      h.assert(m.stage.h >= 200 && m.panel.l - m.stage.l >= 290, at + 'canvas ' + Math.round(m.panel.l - m.stage.l) + ' x ' + Math.round(m.stage.h));
      h.assert(m.photo.w >= 200 && m.photo.t >= m.stage.t && m.photo.b <= m.stage.b + 1 && m.photo.r <= m.panel.l, at + 'photo ' + JSON.stringify(m.photo));
      h.assert(m.panel.r <= s.w + 1 && m.panel.b <= m.tabs.t + 1 && m.tabs.b <= s.h + 1, at + 'the panel ends at the tab bar ' + JSON.stringify([m.panel, m.tabs]));
      m.over.forEach((o) => h.assert(o.r <= m.photo.l + 1 || o.l >= m.photo.r || o.b <= m.photo.t || o.t >= m.photo.b, at + 'the object toolbar lies on the photo ' + JSON.stringify([o, m.photo])));
      h.assert(!m.bad.length && !m.repairs, at + m.bad.join('; ') + ' repairs ' + m.repairs);
    }
    /* the list scrolls inside the column, and Close gives the canvas back */
    await page.locator('#sx-panel-head').getByRole('button', { name: /close/i }).first().click();
    await page.waitForTimeout(500);
    const c = await look(page);
    h.assert(!c.panel && c.stage.w >= s.w - 1 && !c.bad.length, 'closed: ' + JSON.stringify(c));
    h.assert.noErrors(page);
  };
}

cases['turning the phone with a panel open keeps the panel, its scroll place and the selection, both ways'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(375, 667));
  await page.evaluate(() => { const C = window.LEStudio; C.scene.select([C.scene.layers()[0].id]); });
  await h.openPanel(page, 'elements');
  await page.waitForTimeout(900);
  const up = await look(page);
  h.assert(up.panel.w >= 374 && up.panel.b >= 666, 'upright it is a sheet: ' + JSON.stringify(up.panel));
  await page.evaluate(() => { document.getElementById('sx-panel-body').scrollTop = 160; });
  await page.waitForTimeout(300);
  const a = await look(page);
  h.assert(a.scroll > 100, 'the list scrolled: ' + a.scroll);
  for (const [w, hh] of [[667, 375], [375, 667], [667, 375], [375, 667]]) {
    await resize(page, w, hh, 1100);
    const m = await look(page);
    h.assert(m.open === 'elements' && m.sel === a.sel && m.sel && m.sheet === a.sheet, w + 'x' + hh + ': ' + JSON.stringify([m.open, m.sel, m.sheet]));
    /* The seasonal shelf's title can wrap to one more line, and the browser then scrolls by the same amount to keep what is on screen. */
    const grew = m.shelf - a.shelf;
    h.assert(Math.abs(m.scroll - a.scroll) <= 2 || Math.abs(m.scroll - a.scroll - grew) <= 2, w + 'x' + hh + ': scrolled to ' + m.scroll + ', was ' + a.scroll);
    h.assert(!m.bad.length && !m.repairs, w + 'x' + hh + ': ' + m.bad.join('; ') + ' repairs ' + m.repairs);
    if (w > hh) h.assert(m.panel.l >= 290 && m.stage.h >= 200, 'on its side a column: ' + JSON.stringify(m.panel));
    else h.assert(m.panel.w >= 374 && Math.abs(m.panel.t - up.panel.t) <= 2, 'upright the sheet as it was: ' + JSON.stringify([m.panel, up.panel]));
  }
  h.assert.noErrors(page);
};

cases['667x375: Tools beside an open panel closes the panel and shows the object toolbar; the choice to hide it is kept'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(667, 375));
  await page.evaluate(() => { const C = window.LEStudio; C.scene.select([C.scene.layers()[0].id]); });
  await page.waitForSelector('#sx-objrail:not([hidden])', { timeout: 15000 });
  await h.openPanel(page, 'text');
  await page.waitForSelector('#sx-objrail-tab:not([hidden])');
  h.assert(await page.locator('#sx-objrail').isHidden(), 'folded while the panel is open');
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-objrail-folded')), null, 'not written down as the choice of the person');
  await page.locator('#sx-objrail-tab').tap();
  await page.waitForSelector('#sx-objrail:not([hidden])');
  h.assert.equal(await page.evaluate(() => window.LEStudio.S.panel), null, 'the panel made way');
  h.assert.noErrors(page);
};

cases['667x375: the start screen keeps the sheet, and Expert mode its own column'] = async ({ browser, base, h }) => {
  const page = await shapes.open(browser, base, '/studio/', S(667, 375));
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.useSample);
  await page.evaluate(() => window.LEStudio.openPanel('projects'));
  await page.waitForTimeout(900);
  h.assert((await rect(page, '#sx-panel')).w >= 660, 'the start screen: the whole width');
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.evaluate(() => window.LEStudio.useSample());
  await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
  await h.openPanel(page, 'layers');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => document.getElementById('sx').classList.contains('is-expert') && document.querySelector('.xp-dock'), null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.LEStudio.mode('simple'));
  await page.waitForTimeout(600);
  await h.openPanel(page, 'layers');
  await page.waitForTimeout(500);
  const m = await look(page);
  h.assert(m.panel.l >= 290 && !m.bad.length && !m.repairs, 'back in the simple studio: ' + JSON.stringify(m));
  h.assert.noErrors(page);
};

/* ---------- Tablets and large phones on their side ---------- */
const BARS = '#sx-head, #sx-rail, #sx-tool, #sx-foot, #sx-mini, #sx-tabs';
const TABLETS = [S(768, 1024), S(820, 1180), S(1024, 768), S(1024, 1366), S(844, 390), S(932, 430), S(1280, 560)];
/* what the bars say: buttons without their word, controls of the footer cut at the window's edge with no way to reach them */
const bars = (page) => page.evaluate(() => {
  const shown = (q) => [...document.querySelectorAll(q)].filter((e) => !e.hidden && e.checkVisibility({ visibilityProperty: true }));
  const word = (b) => [...b.querySelectorAll('span, small')].some((s) => { const r = s.getBoundingClientRect(); return s.textContent.trim() && !s.querySelector('svg') && r.width > 6 && r.height > 6; });
  const F = document.getElementById('sx-foot'), T = document.getElementById('sx-tool');
  const scrolls = /auto|scroll/.test(getComputedStyle(F).overflowX);
  return { noWord: shown('#sx-rail .sx-rail-btn, #sx-tool > .sx-tb.has-text').filter((b) => !word(b)).map((b) => b.getAttribute('aria-label')), tool: T.scrollWidth - T.clientWidth,
    cut: scrolls ? [] : shown('#sx-foot button, #sx-foot input').filter((b) => b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.getAttribute('aria-label')), foot: F.className,
    small: shown('#sx input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color]), #sx select, #sx textarea').filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id || e.getAttribute('aria-label')) };
});
for (const theme of ['light', 'dark']) {
  cases['touch, tablets and large phones on their side (' + theme + '): 44 px controls in the header, rail, toolbar and footer, every button with its word, nothing cut, fields at 16 px'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, TABLETS[0], { theme });
    h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light'), theme, 'the theme');
    for (const s of TABLETS) for (const panel of ['', 'text', 'layers']) {
      await page.evaluate(() => { const C = window.LEStudio; if (C.S.panel) C.closePanel(); });
      await resize(page, s.w, s.h, 300);
      await page.evaluate(() => { const C = window.LEStudio; C.scene.select([C.scene.layers()[0].id]); });
      if (panel) await h.openPanel(page, panel);
      await page.waitForTimeout(500);
      const at = s.name + (panel ? ' with ' + panel : '') + ': ', m = await bars(page);
      h.assert(!m.noWord.length, at + 'no word on ' + m.noWord);
      h.assert(!m.cut.length && m.tool <= 1, at + 'cut: ' + m.cut + ' ' + m.tool);
      h.assert(!m.small.length, at + 'fields under 16 px: ' + m.small);
      const bad = await shapes.audit(page, s, { surface: 'studio' + (panel ? ', ' + panel : ''), targets: BARS, allow: ALLOW });
      h.assert(!bad.length, shapes.say(bad));
    }
    h.assert.noErrors(page);
  };
}

cases['the footer at 768 to 1440 px with a mouse: Compare steps out first, then Grid, then the slider; Layers is always whole or a scroll away'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(1440, 900, false));
  let last = 99;
  for (const panel of ['', 'layers']) {
    if (panel) await h.openPanel(page, panel);
    last = 99;
    for (const w of [1440, 1280, 1100, 1024, 900, 868, 820, 768]) {
      await resize(page, w, 800, 450);
      const m = await bars(page), n = 6 - ['no-compare', 'no-grid', 'no-slider', 'no-px', 'no-pct', 'is-scroll'].filter((c) => m.foot.includes(c)).length;
      h.assert(!m.cut.length, w + (panel ? ' with a panel' : '') + ': cut ' + m.cut + ' (' + m.foot + ')');
      if (!panel) h.assert(n <= last, w + ': a narrower footer shows no more ' + m.foot);
      if (/no-grid/.test(m.foot)) h.assert(/no-compare/.test(m.foot), 'the order');
      last = n;
      if (/is-scroll/.test(m.foot)) h.assert(await page.evaluate(() => { const F = document.getElementById('sx-foot'); F.scrollLeft = 9999; const r = F.querySelector('[data-cmd=layers]').getBoundingClientRect(); return r.right <= innerWidth + 1; }), w + ': Layers can be scrolled to');
    }
  }
  h.assert.noErrors(page);
};

cases['touch, upright tablets with a panel open: every footer button that shows is whole and not faded'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(768, 1024));
  for (const [w, hh] of [[768, 1024], [820, 1180], [1024, 768], [1024, 1366]]) for (const id of ['design', 'text', 'export']) {
    await resize(page, w, hh, 200);
    await h.openPanel(page, id);
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const F = document.getElementById('sx-foot'), f = F.getBoundingClientRect(), p = document.getElementById('sx-panel').getBoundingClientRect();
      const b = [...F.querySelectorAll('button')].filter((e) => e.checkVisibility()).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim() || e.getAttribute('aria-label'), l: r.left, r: r.right }; });
      return { cls: F.className, mask: getComputedStyle(F).maskImage, cut: b.filter((x) => x.l < p.right - 1 || x.r > f.right + 0.5), words: b.map((x) => x.t) };
    });
    const at = w + 'x' + hh + ' with ' + id + ': ';
    h.assert(!m.cut.length && !/is-more/.test(m.cls) && m.mask === 'none', at + JSON.stringify(m));
    h.assert(m.words.some((t) => /Page/.test(t)) && m.words.includes('Fit') && m.words.includes('Layers'), at + m.words);
    if (w >= 820) h.assert(m.words.some((t) => /%/.test(t)), at + 'the zoom shows where there is room: ' + m.words);
  }
  h.assert.noErrors(page);
};

cases['touch, little height: the toolbar and the footer are 44 px and the canvas keeps the rest; tablets have taller rows'] = async ({ browser, base, h }) => {
  const page = await sample(browser, base, S(844, 390));
  for (const [w, hh, tool, foot] of [[780, 360, 44, 44], [844, 390, 44, 44], [915, 412, 44, 44], [932, 430, 44, 44], [820, 1180, 52, 48]]) {
    await resize(page, w, hh);
    const a = await rect(page, '#sx-tool'), b = await rect(page, '#sx-foot'), c = await rect(page, '#sx-stage'), d = await rect(page, '#sx-head');
    h.assert(a.h === tool && b.h === foot && Math.abs(c.h - (hh - d.h - tool - foot)) < 1, w + 'x' + hh + ': ' + JSON.stringify([a.h, b.h, c.h, d.h]));
    const bad = await shapes.audit(page, S(w, hh), { surface: 'bars', targets: BARS, fits: '#sx-tool, #sx-foot', allow: ALLOW });
    h.assert(!bad.length, shapes.say(bad));
  }
  h.assert.noErrors(page);
};

/* ---------- Long and wide pages ---------- */
const LONG = [[576, 6000], [600, 3600], [8000, 800], [3600, 600]];
async function blank(browser, base, s) {
  const page = await shapes.open(browser, base, '/studio/', s);
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene && window.LEStudio.S);
  await page.waitForTimeout(300);
  return page;
}
const design = async (page, W, H) => {
  await page.evaluate(([w, hh]) => { const c = window.LEStudio; c.newDesign(w, hh, 'Page'); if (c.S.panel) c.closePanel(); }, [W, H]);
  await page.waitForTimeout(450);
};
/* The page and the view, in px of the canvas. */
const view = (page) => page.evaluate(() => {
  const c = window.LEStudio, s = c.scene, r = s.pageRect(), e = document.getElementById('sx-scene').getBoundingClientRect(), m = document.querySelector('.sx-pagemap');
  return { l: r.left - e.left, t: r.top - e.top, r: e.right - r.right, b: e.bottom - r.bottom, w: r.width, h: r.height, W: e.width, H: e.height, zoom: s.zoom(), fitted: c.S.autoFit, map: !m.hidden, low: s.zoomMin() };
});

cases['long and wide pages: they open at Fit width or Fit height from the start; Whole page shows all of it with a margin'] = async ({ browser, base, h }) => {
  for (const s of [S(390, 844), S(667, 375), S(1366, 768, false)]) {
    const page = await blank(browser, base, s);
    for (const [W, H] of LONG) {
      await design(page, W, H);
      const at = s.w + 'x' + s.h + ', ' + W + 'x' + H + ': ', o = await view(page), tall = H > W;
      h.assert(o.fitted && o.map && (tall ? o.t >= 16 && o.t < 80 && o.l >= 16 && o.r >= 16 : o.l >= 16 && o.l < 80 && o.t >= 16 && o.b >= 16), at + 'opens from its start, its short side fitted, with the page map: ' + JSON.stringify(o));
      if (s.w === 390 && W === 576) h.assert(o.w >= 300, at + 'opens ' + Math.round(o.w) + ' px wide');
      const other = (name) => page.locator('.sx-chipbtn:visible, #sx-foot button:visible').filter({ hasText: name }).first().click();
      await other('Whole page');
      await page.waitForTimeout(150);
      const w = await view(page);
      h.assert(w.l >= 15 && w.t >= 15 && w.r >= 15 && w.b >= 15 && !w.map && w.fitted, at + 'Whole page: ' + JSON.stringify(w));
      h.assert(w.low < w.zoom, at + 'the lowest zoom is under it');
      await other(tall ? 'Fit width' : 'Fit height');
      await page.waitForTimeout(150);
      const b = await view(page);
      h.assert(Math.abs(b.zoom - o.zoom) < 1e-6 && b.map, at + 'back with one tap');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['ordinary pages open as before, and the lowest zoom stays 5%'] = async ({ browser, base, h }) => {
  for (const s of [S(390, 844), S(1366, 768, false)]) {
    const page = await blank(browser, base, s);
    /* a 4:1 banner is a good size as a whole on a laptop, and opens so; Fit height is offered */
    if (s.w !== 390) {
      await design(page, 1584, 396);
      const b = await view(page);
      h.assert(b.fitted && !b.map && b.l >= 15 && b.r >= 15 && b.h >= 240, 'a banner: ' + JSON.stringify(b));
      h.assert.equal(await page.locator('#sx-foot [data-cmd=fitLong]').count(), 1, 'Fit height is there');
    }
    for (const [W, H] of [[1080, 1080], [1080, 1920], [1920, 1080], [1000, 3000], [3000, 1000]]) {
      await design(page, W, H);
      const o = await view(page), pad = s.w === 390 ? 24 : 48, z = Math.min((o.W - pad * 2) / W, (o.H - pad * 2) / H);
      h.assert(Math.abs(o.zoom - z) < 1e-4 && !o.map && o.low === 0.05, s.w + ', ' + W + 'x' + H + ': ' + JSON.stringify(o) + ', want zoom ' + z);
      h.assert.equal(await page.locator('[data-cmd=fitLong]').count(), 0, 'no Fit width');
    }
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['a long page keeps its view and its place while a panel opens and closes; zooming is still the person\'s own'] = async ({ browser, base, h }) => {
  for (const s of [S(390, 844), S(667, 375), S(1024, 768), S(1366, 768, false)]) {
    const page = await blank(browser, base, s), at = s.w + 'x' + s.h + ': ';
    await design(page, 600, 3600);
    const o = await view(page);
    /* along the page: still the fitted view */
    await page.evaluate(() => { const c = window.LEStudio, v = c.scene.view(); c.scene.setView(v.zoom, v.panX, v.panY - 400); });
    await page.waitForTimeout(80);
    const a = await view(page), place = -a.t / a.zoom;
    h.assert(a.fitted && a.t < o.t - 390, at + 'scrolled, still at Fit width');
    await page.evaluate(() => window.LEStudio.openPanel('text'));
    await page.waitForTimeout(900);
    const p = await view(page);
    h.assert(p.fitted && p.l >= 15 && p.r >= 15, at + 'beside the panel the page is at Fit width: ' + JSON.stringify(p));
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(900);
    const c = await view(page);
    h.assert(c.fitted && Math.abs(c.zoom - o.zoom) < 1e-4, at + 'after the panel: Fit width');
    h.assert(Math.abs(-c.t / c.zoom - place) < 120, at + 'and near the same place: ' + place + ', ' + (-c.t / c.zoom));
    /* Whole page is kept as well */
    await page.evaluate(() => { const k = window.LEStudio; k.cmd('fit'); k.openPanel('text'); });
    await page.waitForTimeout(900);
    await page.evaluate(() => window.LEStudio.closePanel());
    await page.waitForTimeout(900);
    const w = await view(page);
    h.assert(w.t >= 15 && w.b >= 15 && w.fitted, at + 'Whole page after a panel: ' + JSON.stringify(w));
    await page.evaluate(() => { const k = window.LEStudio; k.scene.zoomTo(k.scene.zoom() * 2); });
    await page.waitForTimeout(80);
    h.assert(!(await view(page)).fitted, at + 'a zoom is not fitted');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

for (const s of [S(390, 844), S(1366, 768, false)]) {
  cases['undo and redo of a page size, ' + s.name + ': the page is fitted again, and the footer, the chips and the page map are those of its shape'] = async ({ browser, base, h }) => {
    const LONGP = [600, 3600], SQ = [1080, 1080], phone = s.w < 768;
    for (const [a, b] of [[SQ, LONGP], [LONGP, SQ]]) {
      const page = await blank(browser, base, s);
      await design(page, a[0], a[1]);
      await page.evaluate(([w, hh]) => window.LEStudio.size.apply(w, hh), b);
      await page.waitForTimeout(500);
      const check = async (size, at) => {
        const v = await view(page), long = size === LONGP;
        const ui = await page.evaluate(() => ({ size: [window.LEStudio.doc().width, window.LEStudio.doc().height].join('x'), foot: [...document.querySelectorAll('#sx-foot [data-cmd^=fit]')].map((e) => e.innerText.trim() + (e.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(), chips: document.querySelector('.sx-stage-chips').innerText.trim() }));
        const say = at + ' ' + s.name + ': ' + JSON.stringify([v, ui]);
        h.assert.equal(ui.size, size.join('x'), say);
        h.assert(v.fitted && v.map === long, say);
        h.assert(v.l >= 8 && v.r >= 8 && v.t >= 8 && (long ? v.b < 0 : v.b >= 8), say);
        if (phone) h.assert.equal(ui.chips, long ? 'Whole page' : '', say);
        else h.assert.equal(ui.foot, long ? 'Whole page,Fit width*' : 'Fit', say);
      };
      await check(b, 'resized');
      for (const cmd of ['undo', 'redo', 'undo']) {
        await page.evaluate((c) => window.LEStudio.cmd(c), cmd);
        await page.waitForTimeout(350);
        await check(cmd === 'redo' ? b : a, cmd);
      }
      /* after the person's own zoom the view is theirs: only the controls follow */
      await page.evaluate(() => window.LEStudio.cmd('zoomIn'));
      const z = (await view(page)).zoom;
      await page.evaluate(() => window.LEStudio.cmd('redo'));
      await page.waitForTimeout(350);
      const v = await view(page), way = await page.evaluate(() => [document.getElementById('sx-foot').getAttribute('data-long'), document.querySelector('.sx-stage-chips').innerText]);
      h.assert(Math.abs(v.zoom - z) < 1e-6 && !v.fitted && way[0] === (b === LONGP ? 'width' : ''), 'zoomed: ' + JSON.stringify([v, z, way]));
      if (phone) h.assert.equal(/Fit width/.test(way[1]), b === LONGP, way[1]);
      h.assert.noErrors(page);
      await page.context().close();
    }
  };
}

cases['a long page in Expert mode opens whole, as it always did, and a design opened before the first frame keeps its view'] = async ({ browser, base, h }) => {
  const page = await blank(browser, base, S(1440, 900, false));
  /* the scene's own first fit comes a frame after it is made: a view the host has set by then stays */
  const first = await page.evaluate(() => new Promise((done) => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;top:0;width:600px;height:400px'; document.body.appendChild(box);
    const s = new window.LE.Scene({ el: box, width: 600, height: 3600 });
    s.setView(0.9, 30, 12);
    requestAnimationFrame(() => requestAnimationFrame(() => { const v = s.view(); if (s.destroy) s.destroy(); box.remove(); done([v.zoom, v.panX, v.panY].join()); }));
  }));
  h.assert.equal(first, '0.9,30,12');
  await design(page, 576, 6000);
  h.assert((await view(page)).map, 'the simple studio: Fit width, with the map');
  await page.evaluate(() => window.LEStudio.mode('expert'));
  await page.waitForFunction(() => document.getElementById('sx').classList.contains('is-expert') && !window.LEStudio.S.preview, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await design(page, 576, 6000);
  const v = await view(page);
  h.assert(v.fitted && v.t >= 8 && v.b >= 8 && !v.map, 'whole: ' + JSON.stringify(v));
  h.assert.noErrors(page);
};

cases['the page map: drag the frame, press a place, or use the keyboard; new things land where the person looks'] = async ({ browser, base, h }) => {
  const page = await blank(browser, base, S(1366, 768, false));
  await design(page, 600, 3600);
  await page.waitForFunction(() => document.querySelector('.sx-pagemap canvas'), null, { timeout: 4000 });
  const m = await rect(page, '.sx-pagemap'), f = await rect(page, '.sx-pagemap-fr');
  h.assert(Math.abs(f.t - m.t) <= 2 && f.h > 20 && f.h < m.h * 0.4, 'the frame is at the start and as long as the view');
  await page.mouse.move(f.l + 10, f.t + 10); await page.mouse.down(); await page.mouse.move(f.l + 10, f.t + 10 + m.h / 2, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(100);
  const d = await view(page), f2 = await rect(page, '.sx-pagemap-fr');
  h.assert(Math.abs(-d.t / d.zoom - 1800) < 120, 'half the map is half the page: ' + (-d.t / d.zoom));
  h.assert(Math.abs(f2.t - f.t - m.h / 2) < 6 && d.fitted, 'the frame followed');
  const id = await page.evaluate(() => { const c = window.LEStudio; c.addText({ text: 'Here' }); return c.sel()[0]; });
  await page.waitForTimeout(100);
  const t = await page.evaluate((i) => { const r = window.LEStudio.scene.screenRect(i), e = document.getElementById('sx-scene').getBoundingClientRect(); return { t: r.top - e.top, b: e.bottom - r.bottom }; }, id);
  h.assert(t.t > 0 && t.b > 0 && Math.abs((await view(page)).t - d.t) < 1, 'the text is in view and the page did not move: ' + JSON.stringify(t));
  await page.evaluate(() => { const c = window.LEStudio; c.scene.add({ type: 'text', text: 'Top', x: 40, y: 40, w: 300, h: 60, size: 48 }); });
  await page.waitForTimeout(100);
  h.assert((await view(page)).t > -60, 'a thing added elsewhere is scrolled to');
  await page.focus('.sx-pagemap');
  await page.keyboard.press('End');
  await page.waitForTimeout(80);
  const e = await view(page);
  h.assert(e.b > 0 && e.b < 80, 'End shows the end: ' + JSON.stringify(e));
  h.assert.equal(await page.getAttribute('.sx-pagemap', 'aria-valuenow'), '100');
  await page.mouse.click(m.l + 8, m.t + 6);
  await page.waitForTimeout(80);
  const g = await view(page);
  h.assert(g.t > 0, 'a press at the top goes to the top: ' + JSON.stringify(g));
  h.assert.noErrors(page);
};

cases['a very long page on a phone: the wheel, a pinch and the slider all reach the zoom that shows all of it'] = async ({ browser, base, h }) => {
  const page = await blank(browser, base, S(390, 844));
  await design(page, 8000, 800);
  await page.evaluate(() => { const s = window.LEStudio.scene; for (let i = 0; i < 60; i++) s.zoomTo(s.zoom() / 1.2); });
  const v = await view(page);
  h.assert(v.w < v.W && v.zoom < 0.05, 'zoomed out by steps: ' + JSON.stringify(v));
  await page.evaluate(() => { const s = window.LEStudio.scene; s.setView(0.0001, 0, 0); });
  h.assert(Math.abs((await view(page)).zoom - v.low) < 1e-9, 'one floor');
  h.assert.equal(await page.evaluate(() => document.getElementById('sx-zoom').value), '0', 'the slider is at its start');
  h.assert.noErrors(page);
};

/* ---------- Typing on a phone on its side ---------- */
/* An Android keyboard makes the window shorter; an iPhone's only changes visualViewport. up(px): the height left; up(0): gone. */
const KEYBOARDS = {
  'Android (the window shrinks)': (page, w, hh) => async (px) => { await page.setViewportSize({ width: w, height: px || hh }); },
  'iPhone (visualViewport shrinks)': (page) => (px) => page.evaluate((v) => {
    const vv = window.visualViewport;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => v || innerHeight });
    vv.dispatchEvent(new Event('resize'));
  }, px)
};
const lines = (page) => page.evaluate(() => {
  const s = window.LEStudio.scene, ed = s._editor, e = document.getElementById('sx-stage').getBoundingClientRect(), g = getSelection(), root = document.getElementById('sx');
  let c = null; if (g.rangeCount && ed.contains(g.focusNode)) { const q = g.getRangeAt(0).cloneRange(); q.collapse(false); const l = q.getClientRects(); c = l.length ? l[l.length - 1] : null; }
  const vis = (q) => { const n = document.querySelector(q); return !!n && n.checkVisibility({ visibilityProperty: true }) && n.getBoundingClientRect().height > 0; };
  const b = ed.getBoundingClientRect(), t = document.getElementById('sx-tool').getBoundingClientRect(), dn = document.querySelector('#sx-tool [data-cmd=doneText], #sx-tool .sx-tb');
  return { top: e.top, bottom: e.bottom, h: e.height, ed: { t: b.top, b: b.bottom, l: b.left, r: b.right }, caret: c && { t: c.top, b: c.bottom, l: c.left }, head: vis('#sx-head'), foot: vis('#sx-foot'), marks: [...document.querySelectorAll('.le-sel .le-h')].filter((n) => n.checkVisibility({ visibilityProperty: true })).length, low: root.classList.contains('is-low'), tool: { t: t.top, b: t.bottom, h: t.height }, done: dn && dn.innerText.trim(), W: innerWidth };
});
/* A small phone on its side has the phone's bars, a large one (768 px and wider) the computer's: the words get the room on both. */
for (const [W, H] of [[667, 375], [844, 390], [915, 412]]) for (const [name, make] of Object.entries(KEYBOARDS)) {
  cases['typing on a phone on its side, ' + W + 'x' + H + ', ' + name + ': the line is whole, the header is back with the keyboard gone'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, S(W, H)), up = make(page, W, H);
    await page.evaluate(() => { const c = window.LEStudio; c.startTextEdit(c.addText({ text: 'Summer sale', size: 90 })); });
    await page.waitForFunction((w) => window.LEStudio.S.editing && (w >= 768 || document.querySelector('#sx.is-texting')), W);
    await page.waitForTimeout(450);
    h.assert((await lines(page)).head, 'the header is there before the keyboard');
    await up(170);
    await page.waitForFunction(() => document.querySelector('#sx.is-low'), null, { timeout: 2000 });
    await page.waitForTimeout(500);
    const a = await lines(page);
    h.assert(!a.head && !a.foot && a.h >= 110 && a.tool.b <= 170.5 && a.tool.h <= 45, 'the canvas has the height: ' + JSON.stringify(a));
    h.assert(a.ed.t >= a.top && a.ed.b <= a.bottom && a.ed.l >= 0 && a.ed.r <= a.W, 'the line is whole: ' + JSON.stringify(a));
    h.assert(a.ed.b - a.ed.t >= 40, 'and large: ' + (a.ed.b - a.ed.t));
    h.assert.equal(a.done, 'Done');
    /* a second line, and a long one: where the caret is stays in view */
    await page.keyboard.press('End');
    await page.keyboard.type('\nand a second line that goes on for quite some time, well past the edge of the page');
    await page.waitForTimeout(500);
    const b = await lines(page);
    h.assert.equal(b.marks, 0, 'nothing is drawn over the words');
    h.assert(b.caret && b.caret.t >= b.top - 1 && b.caret.b <= b.bottom + 1 && b.caret.l >= 0 && b.caret.l <= b.W, 'the caret is in view: ' + JSON.stringify(b));
    /* gone: in the same frame */
    await up(0);
    const back = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(!document.querySelector('#sx.is-low')))));
    h.assert(back, 'the header is back at once');
    await page.waitForTimeout(400);
    const d = await lines(page);
    h.assert(d.head && d.marks > 0 && d.ed.t < d.bottom && d.ed.b > d.top, 'after: ' + JSON.stringify(d));
    /* Done with the keyboard still up */
    await up(170);
    await page.waitForTimeout(400);
    await page.locator('#sx-tool button').filter({ hasText: 'Done' }).click();
    h.assert(!(await page.evaluate(() => document.querySelector('#sx.is-low'))), 'Done gives the header back');
    await up(0);
    await page.waitForTimeout(900);
    const v = await view(page);
    h.assert(v.fitted && v.t >= 15 && v.b >= 15, 'the whole page again: ' + JSON.stringify(v));
    h.assert((await lines(page)).marks > 0, 'Move, Turn and the corners are back');
    h.assert.equal((await page.evaluate(() => window.LEStudio.panels.check(true))).join('; '), '');
    h.assert.noErrors(page);
  };
  cases['typing words that wrap to three lines on a phone on its side, ' + W + 'x' + H + ', ' + name + ': the line typed is whole and nothing lies on it'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, S(W, H)), up = make(page, W, H);
    await page.evaluate(() => { const c = window.LEStudio; c.startTextEdit(c.addText({ text: 'Add a heading', size: 90 })); });
    await page.waitForTimeout(400);
    await up(170);
    await page.waitForTimeout(400);
    await page.keyboard.type('Big sale this Saturday only at the shop');
    await page.waitForTimeout(600);
    const a = await lines(page);
    h.assert(a.low && a.marks === 0 && !a.head && !a.foot, JSON.stringify(a));
    h.assert(a.ed.b - a.ed.t > (a.caret.b - a.caret.t) * 1.8, 'it wrapped: ' + JSON.stringify(a));
    h.assert(a.caret.t >= a.top - 1 && a.caret.b <= a.bottom + 1, 'the line is whole: ' + JSON.stringify(a));
    const on = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return window.LEStudio.scene._editor.contains(e) || e === window.LEStudio.scene._editor; }, [Math.min(a.caret.l - 6, a.W - 10), (a.caret.t + a.caret.b) / 2]);
    h.assert(on, 'the words are on top');
    await page.locator('#sx-tool button').filter({ hasText: 'Done' }).click();
    await page.waitForTimeout(100);
    h.assert(!(await page.evaluate(() => document.querySelector('#sx.is-low, #sx.is-texting'))), 'Done ends it');
    h.assert.noErrors(page);
  };
  cases['a field in the panel of a phone on its side, ' + W + 'x' + H + ', ' + name + ': the panel has the whole height'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, S(W, H)), up = make(page, W, H);
    await page.evaluate(() => window.LEStudio.openPanel('elements'));
    await page.waitForSelector('#sx-panel input[type=search]');
    await page.waitForTimeout(500);
    await page.focus('#sx-panel input[type=search]');
    await up(170);
    await page.waitForTimeout(500);
    const p = await rect(page, '#sx-panel'), f = await rect(page, '#sx-panel input[type=search]');
    h.assert(p.t <= 0.5 && p.b >= 169 && p.b <= 171, 'the panel: ' + JSON.stringify(p));
    h.assert(f.t >= 0 && f.b <= 170, 'the field: ' + JSON.stringify(f));
    h.assert.equal((await page.evaluate(() => window.LEStudio.panels.check(true))).join('; '), '');
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(50);
    h.assert(await rect(page, '#sx-head'), 'the header is back when the field is left');
    await up(0);
    h.assert.noErrors(page);
  };
}
cases['typing on an upright phone, 390 x 508 and 360 x 440: the header stays'] = async ({ browser, base, h }) => {
  for (const [w, hh, k] of [[390, 844, 508], [360, 740, 440]]) {
    const page = await sample(browser, base, S(w, hh));
    await page.evaluate(() => { const c = window.LEStudio; c.startTextEdit(c.addText({ text: 'Summer sale', size: 90 })); });
    await page.waitForTimeout(500);
    await resize(page, w, k, 600);
    const a = await lines(page);
    h.assert(a.head && !a.low && a.ed.t >= a.top && a.ed.b <= a.bottom, w + 'x' + k + ': ' + JSON.stringify(a));
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* ---------- The surfaces through every shape ---------- */
const TARGETS = '#sx-head, #sx-tabs, #sx-tool, #sx-rail, #sx-foot, .sx-stage-chips, .sh-nav, .sh-main .sh-search';
for (const [kind, list] of [['touch', shapes.TOUCH], ['mouse', shapes.MOUSE]]) {
  const run = async (h, page, opts) => {
    const bad = await shapes.walk(page, list, Object.assign({ targets: TARGETS, allow: ALLOW }, opts));
    h.assert(!bad.length, shapes.say(bad));
  };
  cases['every ' + kind + ' shape: the home and the Menu have no sideways scroll, nothing cut or covered, no small target'] = async ({ browser, base, h }) => {
    const page = await shapes.open(browser, base, '/studio/', list[0]);
    await page.waitForSelector('.sh-main h1');
    await page.waitForTimeout(600);
    await run(h, page, { surface: 'home', fits: '.sh-side' });
    await page.evaluate(() => window.LEStudio.useSample());
    await page.waitForFunction(() => window.LEStudio.scene.layers().length === 1);
    await run(h, page, { surface: 'Menu', root: '#sx-pop', settle: 100, before: async () => {
      /* opened again at each size: it is a menu, not a page */
      await page.evaluate(() => { if (!document.getElementById('sx-pop').hidden) window.LEStudio.closePop(); });
      await page.waitForTimeout(150);
      await page.click('#sx-head [data-cmd=fileMenu]');
      await page.waitForSelector('#sx-pop .sx-mm-card');
      await page.waitForTimeout(450);
    } });
    h.assert.noErrors(page);
  };
  cases['every ' + kind + ' shape: the studio with a photo, with a panel and with a long page has nothing cut or covered, no small target'] = async ({ browser, base, h }) => {
    const page = await sample(browser, base, list[0]);
    await run(h, page, { surface: 'a photo selected', fits: '#sx-rail, #sx-tabs, #sx-foot' });
    for (const id of ['text', 'export']) {
      await page.evaluate((p) => window.LEStudio.openPanel(p), id);
      await page.waitForTimeout(500);
      await run(h, page, { surface: 'the ' + id + ' panel', fits: '#sx-foot, #sx-panel [role=tab]', settle: 650 });
    }
    await page.evaluate(() => { const c = window.LEStudio; c.closePanel(); c.newDesign(600, 3600, 'Long'); if (c.S.panel) c.closePanel(); });
    await page.waitForTimeout(600);
    await page.evaluate(() => { if (window.LEStudio.S.panel) window.LEStudio.closePanel(); });
    await run(h, page, { surface: 'a long page', settle: 450, each: () => page.evaluate(() => {
      const m = document.querySelector('.sx-pagemap'), e = document.getElementById('sx-scene').getBoundingClientRect(), r = m.getBoundingClientRect(), out = [];
      if (m.hidden) { if (window.LEStudio.scene.pageRect().bottom > e.bottom + 1) out.push('no page map'); }   /* (a 3840 px screen shows it whole) */
      else if (r.left < e.left || r.right > e.right || r.top < e.top || r.bottom > e.bottom) out.push('the page map is cut: ' + [r.left, r.top, r.right, r.bottom]);
      const g = document.querySelector('.sx-stage-chips'), q = g.getBoundingClientRect();
      if (!m.hidden && q.width && q.left < r.right && q.top < r.bottom) out.push('the page map lies on the chips');
      return out;
    }) });
    h.assert.noErrors(page);
  };
}

module.exports = cases;
