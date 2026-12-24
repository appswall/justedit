'use strict';
/* Expert mode on a phone (assets/js/expert/phone.js, docs/EXPERT-UI.md "Phone"). 390x844 and 360x740 with touch, upright and on
   its side, light and dark. A phone can find Expert (the header switch, the menu, a link), the photo stays the hero, the tab
   bar is Light, Colour, Looks, Retouch, Mask, Effects, More, each tab shows one control at a time in a compact sheet, a slider
   moves by finger as one undo step, curves and the mask brush work with one finger and two fingers zoom, press and hold shows
   the original, the object toolbar does not meet Expert's bars, and nothing of Expert is fetched before it is asked for. */
const cases = {};

async function studio(browser, base, o) {
  o = o || {};
  const w = o.w || 390, hh = o.h || 844;
  const ctx = await browser.newContext({ viewport: { width: w, height: hh }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', colorScheme: o.dark ? 'dark' : 'light' });
  await ctx.addInitScript((a) => {
    try {
      localStorage.setItem('le-studio-coach', '"done"');
      if (!a.tip) localStorage.setItem('le-expert-phone-tip', '1');
      if (a.dark) localStorage.setItem('le-theme', 'dark');
    } catch (e) { /* storage blocked */ }
  }, { tip: !!o.tip, dark: !!o.dark });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.setDefaultTimeout(20000);
  await page.goto(base + '/studio/' + (o.query || ''), { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
  if (o.photo !== false) {
    await page.evaluate(async () => {
      const r = await fetch('/assets/photos/collage/arch-02.jpg');
      await window.LEStudio.newFromPhoto(new File([await r.blob()], 'arch.jpg', { type: 'image/jpeg' }));
    });
    await page.waitForTimeout(400);
  }
  return page;
}
/* Expert is open, its phone bar is built and the real effects are registered. */
async function ready(page) {
  await page.waitForFunction(() => window.LE.expert && window.LE.expert.active && window.LE.expert.active() && document.querySelector('.xp-dock') && window.LE.expert.def('develop.basic'));
  await page.waitForTimeout(500);
}
async function expert(page) {
  await page.evaluate(() => { window.LEStudio.mode('expert'); });
  await ready(page);
}
async function tab(page, id) {
  await page.locator('.xp-dock [data-xp-tab="' + id + '"]').tap();
  await page.waitForFunction((t) => { const S = window.LEStudio; return S.S.panel === 'expert' && S.S.panelOpts.ph === t && document.querySelector('#sx-panel-body .xp-ph'); }, id);
  await page.waitForTimeout(450);
}
/* The chip row scrolled to its end, at rest (a tap on a row that is still gliding only stops it). */
async function toEnd(page) {
  await page.waitForTimeout(450);
  await page.evaluate(() => { const r = document.querySelector('#sx-panel-body .xp-ph-chips'); r.style.scrollBehavior = 'auto'; r.scrollLeft = r.scrollWidth; });
  await page.waitForTimeout(350);
}
const photoFx = (page) => page.evaluate(() => { const l = window.LEStudio.scene.toJSON().layers.find((x) => x.type === 'image'); return l.fx || []; });
const maskOf = (page) => page.evaluate(() => { const l = window.LEStudio.scene.toJSON().layers.find((x) => x.type === 'image'); return l.layerMask && l.layerMask.parts ? l.layerMask.parts : []; });
const box = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, sel);
const pageBox = (page) => page.evaluate(() => { const r = window.LEStudio.scene.pageRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; });
/* Real fingers (CDP): one or two, with a hold before moving. */
async function fingers(page) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (list) => list.map((p, i) => ({ x: p[0], y: p[1], id: i + 1 }));
  return {
    down: (list) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(list) }),
    move: (list) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(list) }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  };
}
/* rest: the finger stops before it lifts, as on a slider. After a flick the test browser drops the next tap, on any page. */
async function swipe(page, from, to, steps, rest) {
  const f = await fingers(page), n = steps || 10;
  await f.down([from]);
  for (let i = 1; i <= n; i++) { await f.move([[from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n]]); await page.waitForTimeout(12); }
  if (rest) for (let i = 0; i < 4; i++) { await page.waitForTimeout(40); await f.move([to]); }
  await f.up();
  await page.waitForTimeout(350);
}

const SIZES = [['390x844', 390, 844], ['360x740', 360, 740]];

SIZES.forEach(([tag, w, hh]) => {
  cases[tag + ' a phone finds Expert: the header switch and the menu offer it, nothing of Expert is fetched before, no "larger screen" note, and the switch leaves again'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, { w, h: hh, tip: true });
    const before = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /\/expert\/|expert\.css/.test(n)));
    h.assert.equal(before.length, 0, 'no Expert file before the first switch: ' + before);
    /* the menu's entry is a real, enabled command on a phone */
    await page.locator('#sx-head [data-cmd="fileMenu"]').tap();
    await page.waitForSelector('.sx-pop [data-cmd="mode:expert"]', { state: 'attached' });
    const item = await page.evaluate(() => { const b = document.querySelector('.sx-pop [data-cmd="mode:expert"]'); return { off: b.disabled || b.getAttribute('aria-disabled') === 'true', text: b.textContent }; });
    h.assert(!item.off && /Expert mode/.test(item.text) && !/larger screen/i.test(item.text), 'the menu offers Expert: ' + JSON.stringify(item));
    await page.evaluate(() => window.LEStudio.closePop && window.LEStudio.closePop());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    /* the header switch: labelled, a real target, and the header still fits */
    const sw = page.locator('#sx-head .sx-mode-ph');
    h.assert(await sw.isVisible(), 'the header has an Expert switch');
    const sb = await sw.boundingBox();
    h.assert(sb.width >= 44 && sb.height >= 44 && /Expert/.test(await sw.textContent()), 'labelled, 44 px: ' + JSON.stringify(sb));
    await h.noOverflow(page);
    await sw.tap();
    await ready(page);
    const r = await page.evaluate(() => {
      const X = window.LE.expert, dock = document.querySelector('.xp-dock');
      const tabs = [...dock.querySelectorAll('button')].map((b) => { const q = b.getBoundingClientRect(), lb = b.querySelector('.sx-rail-lb'); return { id: b.dataset.xpTab, label: lb.textContent, w: q.width, h: q.height, cut: lb.scrollWidth > lb.clientWidth + 1 }; });
      const d = dock.getBoundingClientRect(), head = document.getElementById('sx-head');
      return {
        size: X.workspace.size(), tabs, dock: { t: d.top, b: d.bottom }, vh: innerHeight, pressed: document.querySelector('#sx-head .sx-mode-ph').getAttribute('aria-pressed'),
        toast: (document.querySelector('.sx-toast.is-on') || {}).textContent || '', strip: !!document.querySelector('.xp-strip'), gate: !!document.querySelector('dialog.ls-gate[open]'),
        redo: !!head.querySelector('.sx-redo') && head.querySelector('.sx-redo').getClientRects().length > 0, undo: head.querySelector('[data-cmd="undo"]').getClientRects().length > 0,
        phoneJs: performance.getEntriesByType('resource').some((x) => /expert\/phone\.js/.test(x.name)), panel: window.LEStudio.S.panel
      };
    });
    h.assert.equal(r.size, 'phone');
    h.assert.equal(r.tabs.map((t) => t.label).join(','), 'Light,Colour,Looks,Retouch,Mask,Effects,More', 'the short, friendly set');
    h.assert(r.tabs.every((t) => t.w >= 44 && t.h >= 44 && !t.cut), 'every tab is a whole, labelled 44 px target: ' + JSON.stringify(r.tabs));
    h.assert(r.dock.b <= r.vh + 1 && r.dock.t > r.vh * 0.8, 'the tab bar is on screen at the bottom: ' + JSON.stringify(r.dock));
    h.assert(!r.strip && !r.gate, 'no tool strip over the photo and no device question');
    h.assert(r.pressed === 'true' && r.undo && r.redo, 'the switch is on; Undo and Redo are in the header: ' + JSON.stringify(r));
    h.assert(!/larger screen/i.test(r.toast) && /hold the photo/i.test(r.toast), 'a gentle first tip, not an apology: ' + r.toast);
    h.assert(r.phoneJs, 'the phone layout arrived with Expert');
    h.assert(!r.panel, 'the photo is the hero: no sheet until a tab is tapped');
    const pr = await pageBox(page);
    h.assert(pr.h > hh * 0.5, 'the photo has most of the screen: ' + JSON.stringify(pr));
    await h.noOverflow(page);
    /* and out again */
    await sw.tap();
    await page.waitForFunction(() => !window.LE.expert.active());
    const out = await page.evaluate(() => ({ dock: !!document.querySelector('.xp-dock'), tabs: document.getElementById('sx-tabs').getClientRects().length > 0 || document.getElementById('sx').classList.contains('is-objsel'), mode: localStorage.getItem('le-studio-mode') }));
    h.assert(!out.dock && out.tabs, 'Simple is back: ' + JSON.stringify(out));
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' every tab opens a compact sheet with whole, finger-sized controls and the photo in view above it'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, { w, h: hh });
    await expert(page);
    for (const t of ['light', 'colour', 'looks', 'retouch', 'mask', 'effects', 'more']) {
      await tab(page, t);
      const r = await page.evaluate(() => {
        const S = window.LEStudio, body = document.getElementById('sx-panel-body'), panel = document.getElementById('sx-panel').getBoundingClientRect(), dock = document.querySelector('.xp-dock').getBoundingClientRect();
        const pr = S.scene.pageRect(), wrap = body.querySelector('.xp-ph').getBoundingClientRect();
        const small = [...body.querySelectorAll('button')].filter((b) => b.getClientRects().length && !b.closest('[hidden]') && !b.closest('.xp-fxpanel, .xp-ph-maskparts'))   /* the control kit's own small buttons (reset, curve points) have their tests */
          .map((b) => { const q = b.getBoundingClientRect(); return { t: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 24), w: Math.round(q.width), h: Math.round(q.height), lab: !!((b.textContent || '').trim()) }; });
        return { title: document.querySelector('#sx-panel h2').textContent, sheet: S.sheet(), top: panel.top, dockTop: dock.top, wrapB: wrap.bottom, page: { t: pr.top, b: pr.bottom, h: pr.height }, small, hint: (body.querySelector('.xp-ph-hint') || {}).textContent || '', pressed: (document.querySelector('.xp-dock [aria-pressed="true"]') || { dataset: {} }).dataset.xpTab, sw: document.documentElement.scrollWidth };
      });
      h.assert.equal(r.pressed, t, t + ': its tab is marked');
      h.assert(r.small.length > 0 && r.small.every((b) => b.w >= 44 && b.h >= 44), t + ': 44 px targets: ' + JSON.stringify(r.small.filter((b) => b.w < 44 || b.h < 44)));
      h.assert(r.small.every((b) => b.lab), t + ': every button carries its words: ' + JSON.stringify(r.small.filter((b) => !b.lab)));
      if (t !== 'more') {
        h.assert.equal(r.sheet, 'peek', t + ': the sheet is compact');
        h.assert(r.wrapB <= r.dockTop + 1, t + ': the whole panel shows above the tab bar: ' + JSON.stringify(r));
        h.assert(r.top > hh * 0.5, t + ': the sheet leaves the upper half to the photo: ' + r.top);
        h.assert(r.page.h > hh * 0.3 && r.page.b <= r.top + 2, t + ': the photo sits whole above the sheet: ' + JSON.stringify(r.page) + ' / ' + r.top);
        h.assert(r.hint.length > 12, t + ': one line in plain words: ' + r.hint);
      }
      h.assert(r.sw <= w + 1, t + ': no sideways scroll');
    }
    /* tapping the open tab again puts the sheet away */
    await page.locator('.xp-dock [data-xp-tab="more"]').tap();
    await page.waitForFunction(() => !window.LEStudio.S.panel);
    h.assert.noErrors(page);
    await page.context().close();
  };

  cases[tag + ' Light: one control at a time; a finger moves the slider as one undo step, the readout follows, double-tap resets, chips and a swipe step on'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, { w, h: hh });
    await expert(page);
    await tab(page, 'light');
    const st = await page.evaluate(() => ({ rows: document.querySelectorAll('#sx-panel-body .xp-ph-one .xp-row').length, chips: [...document.querySelectorAll('#sx-panel-body .xp-ph-chip.is-step')].map((b) => b.textContent.trim()), sel: document.querySelector('#sx-panel-body .xp-ph-chip[aria-selected="true"]').textContent.trim() }));
    h.assert.equal(st.rows, 1, 'one control shows');
    h.assert.equal(st.chips.join(','), 'Exposure,Contrast,Highlights,Shadows,Whites,Blacks,Curves');
    h.assert.equal(st.sel, 'Exposure');
    const tr = await box(page, '#sx-panel-body .xp-ph-ctl .xp-track'), th = await box(page, '#sx-panel-body .xp-ph-ctl .xp-thumb');
    h.assert(tr.h >= 44 && th.w >= 24, 'a tall track and a thumb a finger can hold: ' + JSON.stringify([tr.h, th.w]));
    const undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
    const top0 = (await box(page, '#sx-panel')).y;
    await swipe(page, [tr.x + tr.w / 2, tr.y + tr.h / 2], [tr.x + tr.w * 0.7, tr.y + tr.h / 2 + 6], 12, true);
    let fx = await photoFx(page);
    const dev = fx.find((e) => e.type === 'develop.basic');
    h.assert(dev && dev.p.exposure > 0.5, 'the drag raised the exposure: ' + JSON.stringify(fx.map((e) => [e.type, e.p.exposure])));
    h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one drag is one undo step');
    h.assert(Math.abs((await box(page, '#sx-panel')).y - top0) < 2, 'the sheet did not move with the slider');
    const read = await page.evaluate(() => ({ num: document.querySelector('#sx-panel-body .xp-ph-ctl .xp-num').textContent, size: parseFloat(getComputedStyle(document.querySelector('#sx-panel-body .xp-ph-ctl .xp-num')).fontSize), dot: document.querySelector('#sx-panel-body .xp-ph-chip[aria-selected="true"]').classList.contains('is-changed') }));
    h.assert(/\+/.test(read.num) && read.size >= 20 && read.dot, 'a large readout that follows, and the chip is marked changed: ' + JSON.stringify(read));
    /* Undo in the header takes the whole drag back */
    await page.waitForFunction(() => !document.querySelector('#sx-head [data-cmd="undo"]').disabled);
    await page.locator('#sx-head [data-cmd="undo"]').tap();
    await page.waitForFunction(() => !window.LEStudio.scene.canUndo() || !(window.LEStudio.scene.toJSON().layers.find((x) => x.type === 'image').fx || []).some((e) => e.p && e.p.exposure), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
    fx = await photoFx(page);
    h.assert(!fx.some((e) => e.type === 'develop.basic' && e.p.exposure), 'Undo put it back: ' + JSON.stringify(fx));
    await page.locator('#sx-head [data-cmd="redo"]').tap();
    await page.waitForTimeout(400);
    h.assert((await photoFx(page)).some((e) => e.type === 'develop.basic' && e.p.exposure > 0.5), 'Redo is one tap away');
    /* double-tap the track: back to the default */
    await page.touchscreen.tap(tr.x + tr.w * 0.3, tr.y + tr.h / 2);
    await page.waitForTimeout(60);
    await page.touchscreen.tap(tr.x + tr.w * 0.3, tr.y + tr.h / 2);
    await page.waitForTimeout(450);
    h.assert.equal((await photoFx(page)).find((e) => e.type === 'develop.basic').p.exposure, 0, 'double-tap resets');
    /* a chip steps to another control; a swipe on the control area steps on */
    await page.locator('#sx-panel-body .xp-ph-chip.is-step', { hasText: 'Contrast' }).tap();
    await page.waitForTimeout(350);
    h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-body .xp-ph-ctl .xp-lbl').textContent.trim()), 'Contrast');
    const lb = await box(page, '#sx-panel-body .xp-ph-ctl .xp-lbl');
    await swipe(page, [lb.x + 150, lb.y + lb.h / 2], [lb.x + 30, lb.y + lb.h / 2], 6);
    h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel-body .xp-ph-chip[aria-selected="true"]').textContent.trim()), 'Highlights', 'a swipe steps to the next control');
    /* depth on demand: the full inspector on the Light category */
    await toEnd(page);
    await page.locator('#sx-panel-body .xp-ph-chip.is-link').tap();
    await page.waitForSelector('#sx-panel-body .xp-develop');
    const deep = await page.evaluate(() => ({ cat: window.LE.expert.workspace.components().panel.develop.cat(), cards: document.querySelectorAll('#sx-panel-body .xp-card').length, more: document.querySelector('.xp-dock [aria-pressed="true"]').dataset.xpTab }));
    h.assert(deep.cat === 'light' && deep.cards > 3, 'All light tools opens the full Light category: ' + JSON.stringify(deep));
    await h.noOverflow(page);
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['390x844 Curves and the colour tools sit one tap deeper: one finger bends the curve; the mixer and the wheels open as the one control'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844 });
  await expert(page);
  await tab(page, 'light');
  await toEnd(page);
  await page.locator('#sx-panel-body .xp-ph-chip.is-step', { hasText: 'Curves' }).tap();
  await page.waitForSelector('#sx-panel-body .xp-ph-ctl .xp-curve-svg');
  await page.waitForTimeout(600);
  const hint = await page.evaluate(() => document.querySelector('#sx-panel-body .xp-ph-hint').textContent);
  h.assert(/fine-tune light and dark/i.test(hint), 'a technical word gets its one line: ' + hint);
  const cb = await box(page, '#sx-panel-body .xp-ph-ctl .xp-curve-svg'), dock = await box(page, '.xp-dock');
  h.assert(cb.b <= dock.y + 1 && cb.h >= 150, 'the whole curve is above the tab bar: ' + JSON.stringify(cb));
  const pr = await pageBox(page);
  h.assert(pr.h > 844 * 0.25, 'the photo is still in view: ' + pr.h);
  /* one finger: press on the line's middle and pull it up */
  await swipe(page, [cb.x + cb.w * 0.5, cb.y + cb.h * 0.5], [cb.x + cb.w * 0.5, cb.y + cb.h * 0.25], 8);
  const fx = await photoFx(page), cv = fx.find((e) => e.type === 'curves');
  const pts = cv && (cv.p.curve.master || cv.p.curve);
  h.assert(pts && pts.length >= 3 && pts.some((p) => p[0] > 0.2 && p[0] < 0.8 && p[1] > p[0] + 0.1), 'the curve was lifted by a finger: ' + JSON.stringify(pts));
  await tab(page, 'colour');
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .xp-ph-chip.is-step')].map((b) => b.textContent.trim()).join(',')), 'Warmth,Tint,Vibrance,Saturation,Colour mixer,Colour grading');
  await toEnd(page);
  await page.locator('#sx-panel-body .xp-ph-chip.is-step', { hasText: 'Colour mixer' }).tap();
  await page.waitForSelector('#sx-panel-body .xp-ph-ctl .xp-bands');
  await page.locator('#sx-panel-body .xp-ph-chip.is-step', { hasText: 'Colour grading' }).tap();
  await page.waitForSelector('#sx-panel-body .xp-ph-ctl .xp-wheel');
  h.assert.equal(await page.evaluate(() => window.LEStudio.sheet()), 'half', 'a tall control gets the half sheet');
  await h.noOverflow(page);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Looks and Effects: a look applies in one tap with a strength slider; an effect opens its own controls one at a time and can be removed'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844 });
  await expert(page);
  await tab(page, 'looks');
  const looks = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .xp-ph-look')].map((b) => b.textContent.trim()));
  h.assert(looks[0] === 'Original' && looks.length >= 6, 'looks with names: ' + looks);
  await page.locator('#sx-panel-body .xp-ph-look[data-look="warm-film"]').tap();
  await page.waitForTimeout(500);
  let fx = await photoFx(page);
  h.assert(fx.some((e) => e.type === 'lut' && e.p.look === 'warm-film'), 'the look is on the photo: ' + JSON.stringify(fx));
  h.assert(await page.locator('#sx-panel-body .xp-ph-looks .xp-track').isVisible(), 'Strength shows once a look is on');
  await page.waitForFunction(() => document.querySelectorAll('#sx-panel-body .xp-ph-look-im canvas').length >= 3, null, { timeout: 20000 });
  await page.locator('#sx-panel-body .xp-ph-look[data-look="none"]').tap();
  await page.waitForTimeout(400);
  h.assert(!(await photoFx(page)).some((e) => e.type === 'lut'), 'Original takes it off');
  await tab(page, 'effects');
  await page.locator('#sx-panel-body .xp-ph-tile[data-fx="vignette"]').tap();
  await page.waitForFunction(() => window.LEStudio.S.panelOpts.ph === 'fx' && document.querySelector('#sx-panel-body .xp-ph-ctl .xp-track'));
  await page.waitForTimeout(400);
  h.assert.equal(await page.evaluate(() => document.querySelector('#sx-panel h2').textContent), 'Vignette');
  h.assert((await photoFx(page)).some((e) => e.type === 'vignette'), 'the effect was added');
  const tr = await box(page, '#sx-panel-body .xp-ph-ctl .xp-track');
  await swipe(page, [tr.x + tr.w / 2, tr.y + tr.h / 2], [tr.x + tr.w * 0.2, tr.y + tr.h / 2], 10);
  fx = await photoFx(page);
  h.assert(fx.find((e) => e.type === 'vignette').p.amount < -10, 'its slider moved: ' + JSON.stringify(fx.find((e) => e.type === 'vignette').p.amount));
  h.assert.equal(await page.evaluate(() => document.querySelector('.xp-dock [aria-pressed="true"]').dataset.xpTab), 'effects');
  await toEnd(page);
  await page.locator('#sx-panel-body .xp-ph-chip.is-danger').tap();
  await page.waitForFunction(() => window.LEStudio.S.panelOpts.ph === 'effects');
  h.assert(!(await photoFx(page)).some((e) => e.type === 'vignette'), 'Remove takes it off and goes back to Effects');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Mask: Paint starts the brush with real Size and Hardness sliders; one finger paints one stroke, two fingers zoom and paint nothing; the red overlay has a switch'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844 });
  await expert(page);
  await tab(page, 'mask');
  const kinds = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .xp-ph-tile')].map((b) => b.textContent.trim()));
  h.assert.equal(kinds.slice(0, 3).join(','), 'Paint,Fade,Circle');
  await page.locator('#sx-panel-body [data-mask-kind="asset"]').tap();
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'brush' && window.LEStudio.S.panelOpts.ph === 'tool' && document.querySelector('#sx-panel-body .xp-ph-opts .xp-track'));
  await page.waitForTimeout(600);
  const t = await page.evaluate(() => ({ chips: [...document.querySelectorAll('#sx-panel-body .xp-ph-chip.is-step')].map((b) => b.textContent.trim()), rows: [...document.querySelectorAll('#sx-panel-body .xp-ph-opts .xp-opt-row')].filter((r) => !r.hidden).length,
    words: [...document.querySelectorAll('#sx-panel-body .xp-ph-extras button')].map((b) => b.textContent.trim()), sheet: window.LEStudio.sheet(), bar: !!document.querySelector('.sx-modebar:not([hidden])') }));
  h.assert(t.chips.indexOf('Size') === 0 && t.chips.indexOf('Hardness') === 1, 'Size and Hardness lead: ' + t.chips);
  h.assert.equal(t.rows, 1, 'one option at a time');
  h.assert(t.words.indexOf('Paint') >= 0 && t.words.indexOf('Erase') >= 0 && t.words.indexOf('Done') >= 0 && t.words.every(Boolean), 'Paint, Erase and Done in words: ' + t.words);
  h.assert(t.sheet === 'peek' && t.bar, 'the sheet is compact while painting and the photo has a Done bar');
  /* the size slider is a real slider */
  const tr = await box(page, '#sx-panel-body .xp-ph-opts .xp-opt-row:not([hidden]) .xp-track');
  const size0 = await page.evaluate(() => window.LE.expert.tools.brush().get().size);
  await swipe(page, [tr.x + tr.w * 0.3, tr.y + tr.h / 2], [tr.x + tr.w * 0.6, tr.y + tr.h / 2], 8);
  const size1 = await page.evaluate(() => window.LE.expert.tools.brush().get().size);
  h.assert(size1 > size0 + 20, 'the size slider changes the brush: ' + size0 + ' -> ' + size1);
  /* one finger: one stroke, one mask part with its picture, one undo step */
  const pr = await pageBox(page), undo0 = await page.evaluate(() => window.LEStudio.scene._hist.undo.length);
  await swipe(page, [pr.x + pr.w * 0.3, pr.y + pr.h * 0.3], [pr.x + pr.w * 0.7, pr.y + pr.h * 0.6], 12);
  await page.evaluate(() => window.LE.expert.tools.whenCommitted());
  await page.waitForTimeout(400);
  let parts = await maskOf(page);
  h.assert(parts.length === 1 && parts[0].kind === 'asset' && parts[0].asset, 'the stroke is the mask: ' + JSON.stringify(parts));
  h.assert.equal(await page.evaluate(() => window.LEStudio.scene._hist.undo.length), undo0 + 1, 'one stroke is one undo step');
  const asset0 = parts[0].asset, z0 = await page.evaluate(() => window.LEStudio.scene.zoom());
  /* two fingers: the canvas zooms, nothing is painted */
  const f = await fingers(page), cx = pr.x + pr.w / 2, cy = pr.y + pr.h / 2;
  await f.down([[cx - 40, cy], [cx + 40, cy]]);
  for (let i = 1; i <= 10; i++) { await f.move([[cx - 40 - i * 8, cy], [cx + 40 + i * 8, cy]]); await page.waitForTimeout(16); }
  await f.up();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.LE.expert.tools.whenCommitted());
  parts = await maskOf(page);
  const z1 = await page.evaluate(() => window.LEStudio.scene.zoom());
  h.assert(z1 > z0 * 1.2, 'two fingers zoomed the photo: ' + z0 + ' -> ' + z1);
  h.assert(parts.length === 1 && parts[0].asset === asset0, 'and painted nothing: ' + JSON.stringify(parts));
  /* Done: back to Mask, where the overlay has a switch */
  await page.locator('#sx-panel-body .xp-ph-chip.is-done').tap();
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'move' && window.LEStudio.S.panelOpts.ph === 'mask');
  await page.waitForTimeout(500);
  const sw = page.locator('#sx-panel-body .xp-ph-switch [role="switch"]');
  h.assert(await sw.isVisible(), 'the overlay switch shows once there is a mask');
  h.assert.equal(await sw.getAttribute('aria-checked'), 'true');
  await sw.tap();
  await page.waitForTimeout(500);
  const off = await page.evaluate(() => ({ on: document.querySelector('#sx-panel-body .xp-ph-switch [role="switch"]').getAttribute('aria-checked'), view: localStorage.getItem('le-expert-mask-view'), ov: [...document.querySelectorAll('.xp-maskov')].some((n) => !n.hidden && n.getClientRects().length) }));
  h.assert(off.on === 'false' && /off/.test(off.view) && !off.ov, 'the red overlay is off: ' + JSON.stringify(off));
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 Retouch: a tool opens with its options as sliders and a Done bar; press and hold the photo shows the original until the finger lifts'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844 });
  await expert(page);
  await tab(page, 'retouch');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .xp-ph-tile')].map((b) => b.textContent.trim()));
  h.assert(tiles.indexOf('Heal') === 0 && tiles.indexOf('Red-eye') > 0 && tiles.indexOf('Reshape') > 0, 'plain names: ' + tiles);
  await page.locator('#sx-panel-body [data-tool="heal"]').tap();
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'heal' && window.LEStudio.S.panelOpts.ph === 'tool');
  await page.waitForTimeout(400);
  h.assert(await page.locator('#sx-panel-body .xp-ph-opts .xp-opt-row:not([hidden]) .xp-track').isVisible(), 'Size is a slider');
  await page.locator('#sx-panel-body .xp-ph-chip.is-back').tap();
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'move' && window.LEStudio.S.panelOpts.ph === 'retouch');
  /* press and hold, with an edit on the photo */
  await page.evaluate(() => { const S = window.LEStudio, id = S.targetImage().id; window.LE.expert.doc.addFx(id, 'exposure', { p: { ev: 1.5 } }, 'k'); S.closePanel(); });
  await page.waitForTimeout(700);
  const pr = await pageBox(page), f = await fingers(page);
  await f.down([[pr.x + pr.w / 2, pr.y + pr.h / 2]]);
  await page.waitForFunction(() => window.LE.expert.workspace.compare() === 'before', null, { timeout: 3000 });
  await page.waitForFunction(() => document.querySelector('.xp-compare .xp-before-img canvas'));
  const held = await page.evaluate(() => ({ label: (document.querySelector('.xp-compare .xp-cmp-l') || {}).textContent, holding: document.getElementById('sx').classList.contains('xp-holding') }));
  h.assert(held.label === 'Before' && held.holding, 'the original shows, labelled: ' + JSON.stringify(held));
  await f.up();
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({ cmp: window.LE.expert.workspace.compare(), sel: window.LEStudio.sel().length, menu: !!document.querySelector('.sx-pop:not([hidden]) .sx-menu, .lcx-sheet, .sx-ctx'), pop: [...document.querySelectorAll('.sx-pop')].some((n) => !n.hidden && n.getClientRects().length), holding: document.getElementById('sx').classList.contains('xp-holding') }));
  h.assert(after.cmp === 'off' && !after.holding, 'lifting the finger brings the edit back: ' + JSON.stringify(after));
  h.assert(after.sel === 0 && !after.pop, 'the hold picked nothing and opened no menu: ' + JSON.stringify(after));
  /* a drag is not a hold */
  await swipe(page, [pr.x + pr.w / 2, pr.y + pr.h / 2], [pr.x + pr.w / 2 + 60, pr.y + pr.h / 2 + 10], 8);
  h.assert.equal(await page.evaluate(() => window.LE.expert.workspace.compare()), 'off');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['390x844 More holds the depth: Layers, the histogram, every category and tool; a tapped photo gets the object toolbar with the Expert tabs still below'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844 });
  await expert(page);
  await tab(page, 'more');
  const m = await page.evaluate(() => ({ tiles: [...document.querySelectorAll('#sx-panel-body .sx-mtiles button')].map((b) => b.textContent.trim()), groups: [...document.querySelectorAll('#sx-panel-body .sx-mgroup-h')].map((n) => n.textContent.trim()), rows: [...document.querySelectorAll('#sx-panel-body .sx-mrows button')].map((b) => b.textContent.trim()) }));
  ['Detail', 'Crop', 'Layers', 'Histogram', 'History'].forEach((t) => h.assert(m.tiles.indexOf(t) >= 0, 'tile ' + t + ': ' + m.tiles));
  h.assert(m.groups.indexOf('Tools') >= 0 && m.groups.indexOf('Workspace') >= 0, 'labelled groups: ' + m.groups);
  ['Text', 'Back to Simple mode', 'Simple studio tools'].forEach((t) => h.assert(m.rows.indexOf(t) >= 0, 'row ' + t + ': ' + m.rows));
  await page.locator('#sx-panel-body [data-xp-more="layers"]').tap();
  await page.waitForSelector('#sx-panel-body .xp-layers');
  await tab(page, 'more');
  await page.locator('#sx-panel-body [data-xp-more="scopes"]').tap();
  await page.waitForSelector('#sx-panel-body .xp-scope, #sx-panel-body .xp-scopes');
  await tab(page, 'more');
  await page.locator('#sx-panel-body [data-xp-more="detail"]').tap();
  await page.waitForFunction(() => window.LEStudio.S.panelOpts.ph === 'detail' && document.querySelector('#sx-panel-body .xp-ph-ctl .xp-track'));
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('#sx-panel-body .xp-ph-chip.is-step')].map((b) => b.textContent.trim()).join(',')), 'Sharpen,Clarity,Texture,Dehaze,Noise');
  /* the object toolbar: a tap on the photo selects it; the row is at the top, the Expert tabs stay at the bottom */
  await page.evaluate(() => window.LEStudio.closePanel());
  await page.waitForTimeout(500);
  const pr = await pageBox(page);
  await page.touchscreen.tap(pr.x + pr.w / 2, pr.y + pr.h / 2);
  await page.waitForSelector('#sx-objrail:not([hidden]) .sx-orail-b', { timeout: 15000 });
  await page.waitForTimeout(500);
  const o = await page.evaluate(() => {
    const rr = document.getElementById('sx-objrail').getBoundingClientRect(), d = document.querySelector('.xp-dock').getBoundingClientRect(), tool = document.getElementById('sx-tool');
    const hit = (x, y) => { const n = document.elementFromPoint(x, y); return n && (n.closest('#sx-objrail') ? 'rail' : n.closest('.xp-dock') ? 'dock' : n.closest('.xp-strip') ? 'strip' : 'other'); };
    return { rail: { t: rr.top, b: rr.bottom }, dock: { t: d.top, b: d.bottom }, railHit: hit(rr.left + 30, rr.top + rr.height / 2), dockHit: hit(d.left + 30, d.top + d.height / 2), tool: tool.getClientRects().length > 0, vh: innerHeight, strip: !!document.querySelector('.xp-strip') };
  });
  h.assert(o.rail.b < o.dock.t && o.railHit === 'rail' && o.dockHit === 'dock' && !o.strip, 'the object toolbar and the Expert tabs do not meet: ' + JSON.stringify(o));
  h.assert(o.dock.b <= o.vh + 1 && !o.tool, 'one bottom bar: the Expert tabs');
  await h.noOverflow(page);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['links: ?mode=expert opens Expert on a phone, and &tool=heal lands in the tool with its sheet; the saved mode is untouched'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 390, h: 844, query: '?mode=expert&tool=heal' });
  await ready(page);
  await page.waitForFunction(() => window.LE.expert.tools.active() === 'heal' && window.LEStudio.S.panelOpts && window.LEStudio.S.panelOpts.ph === 'tool', null, { timeout: 20000 });
  const r = await page.evaluate(() => ({ url: location.search, mode: localStorage.getItem('le-studio-mode'), toast: (document.querySelector('.sx-toast.is-on') || {}).textContent || '' }));
  h.assert(!/mode=|tool=heal/.test(r.url) && r.mode !== '"expert"', 'the link is read once and not remembered: ' + JSON.stringify(r));
  h.assert(!/tablet or computer|larger screen/i.test(r.toast), 'no apology: ' + r.toast);
  h.assert.noErrors(page);
  await page.context().close();
};

cases['360x740 Retouch, Red-eye, Patch and Colour grade open their own sheet after Filters, also when the phone layout is slow; a category link lands on its page'] = async ({ browser, base, h }) => {
  const jobs = [['Retouch', 'heal', 'retouch'], ['Red-eye', 'redeye', 'retouch'], ['Patch', 'patch', 'retouch'], ['Colour grade', 'color-grading', 'effects']];
  for (const [label, want, lit] of jobs) {
    const page = await studio(browser, base, { w: 360, h: 740 });
    if (label !== 'Red-eye') await page.route('**/expert/phone.js*', async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
    await page.evaluate(() => window.LEStudio.openPanel('photo', { tab: 'filters' }));
    await page.waitForTimeout(900);
    await page.evaluate(() => window.LEStudio.openPanel('photo'));
    const b = page.locator('#sx-panel button').filter({ hasText: new RegExp('^\\s*' + label) }).first();
    await b.waitFor();
    await b.scrollIntoViewIfNeeded();
    await b.tap();
    if (label === 'Patch') await page.waitForFunction(() => /^Opening Patch/.test((document.querySelector('.sx-toast.is-on') || {}).textContent || ''), null, { timeout: 6000 });
    await page.waitForFunction((w) => { const o = window.LEStudio.S.panelOpts || {}; return window.LEStudio.S.panel === 'expert' && (o.tool === w || o.fx === w); }, want, { timeout: 25000 });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => ({ p: window.LEStudio.S.panel, lit: [...document.querySelectorAll('.xp-dock [aria-pressed="true"]')].map((x) => x.dataset.xpTab).join() }));
    h.assert.equal(JSON.stringify(r), JSON.stringify({ p: 'expert', lit }), label);
    h.assert.noErrors(page);
    await page.context().close();
  }
  const page = await studio(browser, base, { w: 360, h: 740, query: '?mode=expert&tab=develop&cat=composite' });
  await ready(page);
  await page.waitForFunction(() => { const n = document.querySelector('#sx-panel [data-cat="composite"][aria-selected="true"]'); return !!n; }, null, { timeout: 10000 });
  h.assert.noErrors(page);
  await page.context().close();
};

[['740x360', 740, 360, false], ['740x360 dark', 740, 360, true]].forEach(([tag, w, hh, dark]) => {
  cases[tag + ' on its side: the tabs are one line each, the sheet is a column on the right and the photo keeps the height beside it'] = async ({ browser, base, h }) => {
    const page = await studio(browser, base, { w, h: hh, dark });
    await expert(page);
    await tab(page, 'light');
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const S = window.LEStudio, p = document.getElementById('sx-panel').getBoundingClientRect(), d = document.querySelector('.xp-dock').getBoundingClientRect(), pr = S.scene.pageRect(), tr = document.querySelector('#sx-panel-body .xp-ph-ctl .xp-track').getBoundingClientRect();
      const tabs = [...document.querySelectorAll('.xp-dock button')].map((b) => { const q = b.getBoundingClientRect(), lb = b.querySelector('.sx-rail-lb'); return { h: q.height, cut: lb.scrollWidth > lb.clientWidth + 1 }; });
      return { panel: { l: p.left, t: p.top, r: p.right, b: p.bottom }, dock: { t: d.top, b: d.bottom }, page: { l: pr.left, r: pr.right, t: pr.top, b: pr.bottom, h: pr.height }, track: { t: tr.top, b: tr.bottom, r: tr.right }, tabs, vw: innerWidth, vh: innerHeight };
    });
    h.assert(r.panel.l > r.vw * 0.4 && r.panel.r <= r.vw + 1 && r.panel.b <= r.dock.t + 1, 'the sheet is a column on the right: ' + JSON.stringify(r.panel));
    h.assert(r.page.r <= r.panel.l + 2 && r.page.h > r.vh * 0.45, 'the photo is beside it at a good height: ' + JSON.stringify(r.page));
    h.assert(r.track.b <= r.dock.t && r.track.r <= r.vw, 'the slider is whole and on screen: ' + JSON.stringify(r.track));
    h.assert(r.tabs.every((t) => t.h >= 44 && !t.cut) && r.dock.b <= r.vh + 1, 'the tabs fit on one line: ' + JSON.stringify(r.tabs));
    const tr = await box(page, '#sx-panel-body .xp-ph-ctl .xp-track');
    await swipe(page, [tr.x + tr.w / 2, tr.y + tr.h / 2], [tr.x + tr.w * 0.75, tr.y + tr.h / 2], 10);
    h.assert((await photoFx(page)).some((e) => e.type === 'develop.basic' && e.p.exposure > 0.5), 'the slider works on its side');
    /* a selection: the object toolbar is the column on the left, the sheet the column on the right */
    const pr = await pageBox(page);
    await page.touchscreen.tap(pr.x + pr.w / 2, pr.y + pr.h / 2);
    await page.waitForSelector('#sx-objrail:not([hidden]) .sx-orail-b', { timeout: 15000 });
    await page.waitForTimeout(400);
    const o = await page.evaluate(() => { const a = document.getElementById('sx-objrail').getBoundingClientRect(), p = document.getElementById('sx-panel').getBoundingClientRect(), d = document.querySelector('.xp-dock').getBoundingClientRect(); return { rail: { l: a.left, r: a.right, b: a.bottom }, panelL: p.left, dockT: d.top }; });
    h.assert(o.rail.r < o.panelL && o.rail.b <= o.dockT + 1, 'the object toolbar is clear of the sheet and the tabs: ' + JSON.stringify(o));
    if (dark) {
      const ink = (await h.inkContrast(page, '#sx-panel-body .xp-ph-chip[aria-selected="true"]'))[0].ratio;
      h.assert(ink >= 4.5, 'dark: the chosen chip reads: ' + ink);
      const ink2 = (await h.inkContrast(page, '#sx-panel-body .xp-ph-hint'))[0].ratio;
      h.assert(ink2 >= 4.5, 'dark: the help line reads: ' + ink2);
    }
    await h.noOverflow(page);
    h.assert.noErrors(page);
    await page.context().close();
  };
});

cases['dark 360x740: the tabs, chips, readout and help line read against the sheet; desktop and tablet never fetch the phone layout'] = async ({ browser, base, h }) => {
  const page = await studio(browser, base, { w: 360, h: 740, dark: true });
  await expert(page);
  await tab(page, 'light');
  for (const sel of ['#sx-panel-body .xp-ph-chip[aria-selected="true"]', '#sx-panel-body .xp-ph-chip.is-step:not([aria-selected="true"])', '#sx-panel-body .xp-ph-ctl .xp-num', '#sx-panel-body .xp-ph-ctl .xp-lbl', '#sx-panel-body .xp-ph-hint', '.xp-dock [aria-pressed="false"] .sx-rail-lb']) {
    const ink = Math.min.apply(null, (await h.inkContrast(page, sel)).map((x) => x.ratio));
    h.assert(ink >= 4.5, 'dark: ' + sel + ' reads: ' + ink);
  }
  await page.context().close();
  for (const vp of [[1440, 900], [820, 1180]]) {
    const ctx = await browser.newContext({ viewport: { width: vp[0], height: vp[1] }, hasTouch: vp[0] < 1000, serviceWorkers: 'block' });
    await ctx.addInitScript(() => { try { localStorage.setItem('le-studio-coach', '"done"'); } catch (e) { /* storage blocked */ } });
    const p2 = await ctx.newPage();
    await p2.goto(base + '/studio/', { waitUntil: 'networkidle' });
    await p2.waitForFunction(() => window.LEStudio && window.LEStudio.scene);
    await p2.evaluate(async () => { const r = await fetch('/assets/photos/collage/arch-02.jpg'); await window.LEStudio.newFromPhoto(new File([await r.blob()], 'arch.jpg', { type: 'image/jpeg' })); });
    await p2.evaluate(() => { ['webgl2', 'pointer-fine', 'device-memory-4gb'].forEach((c) => window.LE.support && window.LE.support.override(c, true)); });
    await p2.evaluate(() => { window.LEStudio.mode('expert'); });
    await p2.waitForFunction(() => window.LE.expert && window.LE.expert.active && window.LE.expert.active() && document.querySelector('.xp-strip'));
    await p2.waitForTimeout(600);
    const r = await p2.evaluate(() => ({ phoneJs: performance.getEntriesByType('resource').some((x) => /expert\/phone\.js/.test(x.name)), dock: !!document.querySelector('.xp-dock'), sw: getComputedStyle(document.querySelector('#sx-head .sx-mode-ph')).display, size: window.LE.expert.workspace.size() }));
    h.assert(!r.phoneJs && !r.dock && r.sw === 'none', vp[0] + ' px: no phone layout, no phone switch: ' + JSON.stringify(r));
    await ctx.close();
  }
};

module.exports = cases;
