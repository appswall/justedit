'use strict';
/* The December 2026 page layouts (docs/SITE.md, "Feature pages below the hero" and "Tool pages, the December 2026 layout"):
   feature pages keep every part and gain an overview, a shorter phone page and one bottom action; the tl-v2 tool page keeps
   its Choose button in the first screen of a small phone and puts the headline beside the empty tool on a computer. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const cases = {};
/* Makers (invoice, menu, business card and the rest) have their own layout, tests/maker-pages.test.js. */
const FEATURES = ['portrait-retouching', 'background-remover', 'redact-pdf', 'liquify', 'qr-code-maker', 'compress-pdf'];

async function open(browser, base, url, w, h, mobile) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: !!mobile, hasTouch: !!mobile, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(base.replace(/\/$/, '') + '/' + url, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  return page;
}

cases['feature pages: every part is still in the page, the overview links to real headings'] = async ({ h }) => {
  for (const s of FEATURES) {
    const html = fs.readFileSync(path.join(ROOT, s, 'index.html'), 'utf8');
    for (const id of ['pg-does-title', 'pg-flow-title', 'pg-vault-title', 'pg-faq-title', 'pg-end-title', 'pg-step-1', 'pg-step-3']) h.assert(html.includes('id="' + id + '"'), s + ': #' + id);
    for (const t of ['"@type":"BreadcrumbList"', '"@type":"HowTo"', '"@type":"FAQPage"']) h.assert(html.replace(/\s/g, '').includes(t), s + ': ' + t);
    const jump = (html.match(/<nav class="pg-jump"[\s\S]*?<\/nav>/) || [''])[0];
    const ids = [...jump.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    h.assert(ids.length >= 4, s + ': the overview has ' + ids.length + ' chips');
    ids.forEach((id) => h.assert(html.includes('id="' + id + '"'), s + ': overview chip #' + id + ' has no heading'));
    h.assert(html.includes('Works offline. Your bills, IDs, and photos never leave your device.'), s + ': the privacy line');
    h.assert(/<ul class="pg-facts"[\s\S]*0 bytes[\s\S]*Free[\s\S]*On this device/.test(html), s + ': the three privacy facts');
    h.assert(!/class="pg-(jump|facts|ticks|line|stick|readmore)[^>]*>[^<]*\u2014/.test(html), s + ': no em dash');
    h.assert(html.indexOf('id="pg-clip-title"') < 0 || html.indexOf('id="pg-clip-title"') > html.indexOf('id="pg-flow-title"'), s + ': the recording stays below the steps (it must not load with the page)');
  }
};

cases['feature pages on a phone: Read more opens the answer; one bottom action after the hero, none at the top, the close or the footer'] = async ({ browser, base, h }) => {
  for (const s of ['portrait-retouching', 'background-remover']) {
    const page = await open(browser, base, s + '/', 360, 740, true);
    const state = () => page.evaluate(() => {
      const st = document.querySelector('[data-pg-stick]'), b = st.querySelector('.btn'), r = b.getBoundingClientRect();
      const seen = (el) => { const q = el.getBoundingClientRect(); return q.bottom > 0 && q.top < innerHeight && getComputedStyle(el).visibility !== 'hidden'; };
      return { on: st.classList.contains('is-on'), inert: st.hasAttribute('inert'), h: r.height, label: b.textContent.trim(),
        filled: [...document.querySelectorAll('main .btn-gold, main .btn-primary')].filter((x) => x.offsetParent && seen(x)).length };
    });
    let r = await state();
    h.assert(!r.on && r.inert, s + ': no bottom action while the hero button is on screen');
    const more = await page.evaluate(() => { const a = document.getElementById('pg-answer'), m = document.querySelector('[data-pg-more]'); return { clamp: a.classList.contains('is-clamp'), shown: !m.hidden, h: m.getBoundingClientRect().height, full: a.scrollHeight, cut: a.clientHeight }; });
    h.assert(more.clamp && more.shown && more.h >= 44 && more.cut < more.full, s + ': the answer is shortened with a Read more button ' + JSON.stringify(more));
    await page.click('[data-pg-more]');
    h.assert.equal(await page.evaluate(() => document.querySelector('[data-pg-more]').getAttribute('aria-expanded')), 'true', s + ': Read more says it is open at once');
    await page.waitForFunction(() => !document.getElementById('pg-answer').getAnimations().length, null, { timeout: 2000 });   /* it opens over 260 ms */
    h.assert(await page.evaluate(() => { const a = document.getElementById('pg-answer'); return !a.classList.contains('is-clamp') && document.querySelector('[data-pg-more]').getAttribute('aria-expanded') === 'true' && a.clientHeight >= a.scrollHeight - 1; }), s + ': Read more shows the whole answer');
    await page.evaluate(() => { const el = document.getElementById('pg-flow-title'); scrollTo(0, el.getBoundingClientRect().top + scrollY - 200); });
    await page.waitForFunction(() => document.querySelector('[data-pg-stick]').classList.contains('is-on'), null, { timeout: 4000 });
    await page.waitForTimeout(350);
    r = await state();
    h.assert(r.on && !r.inert && r.h >= 44 && r.label.length > 5, s + ': one labelled bottom action ' + JSON.stringify(r));
    h.assert.equal(r.filled, 1, s + ': one filled button in view while the bottom action shows');
    for (const sel of ['.pg-endwrap', 'footer']) {
      await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel);
      await page.waitForFunction(() => !document.querySelector('[data-pg-stick]').classList.contains('is-on'), null, { timeout: 4000 });
    }
    h.assert(await h.noOverflow(page), s + ': no sideways scroll at 360');
    h.assert.equal(page.errors.length, 0, s + ': ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['feature page with a tool: the hero button opens the file chooser; related rows swipe on a phone'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, 'background-remover/', 390, 844, true);
  await page.waitForSelector('#tool .tw-drop', { timeout: 15000 });
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('.pg-hero a[data-tw-pick]')]);
  h.assert(fc, 'the hero button opens the file chooser');
  const sw = await page.evaluate(() => [...document.querySelectorAll('.pg-swipe')].map((u) => ({ scroll: u.scrollWidth > u.clientWidth + 20, snap: getComputedStyle(u).scrollSnapType, n: u.children.length, tall: Math.round(u.getBoundingClientRect().height) })));
  h.assert(sw.length >= 1 && sw.every((x) => x.n < 2 || (x.scroll && /x/.test(x.snap))), 'related lists are rows to swipe: ' + JSON.stringify(sw));
  h.assert(await h.noOverflow(page), 'the rows do not make the page scroll sideways');
  await page.context().close();
};

cases['tool page (tl-v2): Choose is in the first screen of a small phone; beside the headline on a computer, full width with files'] = async ({ browser, base, h }) => {
  let page = await open(browser, base, 'merge-pdf/', 360, 640, true);
  let r = await page.evaluate(() => { const b = document.querySelector('[data-tl-choose]').getBoundingClientRect(), h1 = document.querySelector('h1'); return { bottom: b.bottom, h: b.height, vh: innerHeight, fs: parseFloat(getComputedStyle(h1).fontSize), jump: document.querySelectorAll('.tl-jump a').length, bad: [...document.querySelectorAll('.tl-jump a')].filter((a) => !document.getElementById(a.getAttribute('href').slice(1))).length }; });
  h.assert(r.bottom <= r.vh && r.h >= 44, 'the Choose button is inside a 360 by 640 screen ' + JSON.stringify(r));
  h.assert(r.fs >= 36 && r.jump >= 3 && !r.bad, 'a large headline and an overview whose chips have targets ' + JSON.stringify(r));
  await page.evaluate(() => document.getElementById('faq').scrollIntoView());
  await page.waitForFunction(() => { const s = document.querySelector('.tl-stick'); return s && s.classList.contains('is-on'); }, null, { timeout: 4000 });
  h.assert.equal(await page.evaluate(() => document.querySelector('.tl-stick .btn').textContent.trim()), 'Choose PDFs', 'the bottom action names the job');
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('.tl-stick .btn')]);
  h.assert(fc, 'the bottom action opens the file chooser');
  await page.evaluate(() => document.querySelector('footer').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => !document.querySelector('.tl-stick').classList.contains('is-on'), null, { timeout: 4000 });
  h.assert(await h.noOverflow(page), 'no sideways scroll at 360');
  h.assert.equal(page.errors.length, 0, page.errors.join(' | '));
  await page.context().close();

  page = await open(browser, base, 'merge-pdf/', 1440, 900, false);
  const box = () => page.evaluate(() => { const q = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; }; return { hero: q('.tl-hero'), app: q('#tool'), main: q('main').w, img: document.querySelector('.tl-art img').complete && document.querySelector('.tl-art img').naturalWidth > 0 }; });
  r = await box();
  h.assert(r.hero.r <= r.app.l && r.app.t < r.hero.b && r.app.b <= 900, 'the headline and the empty tool sit side by side in the first screen ' + JSON.stringify(r));
  h.assert(r.img, 'the hero picture is in the markup and has loaded');
  const S = path.join(ROOT, 'assets/samples/pdf');
  await page.setInputFiles('#drop input[type=file]', fs.readdirSync(S).filter((f) => /\.pdf$/.test(f)).slice(0, 2).map((f) => path.join(S, f)));
  await page.waitForFunction(() => document.querySelector('#tool').getAttribute('data-state') === 'ready', null, { timeout: 15000 });
  r = await box();
  h.assert(r.app.w > r.main * 0.9 && r.app.t >= r.hero.b - 1, 'with files the tool takes the full width under the headline ' + JSON.stringify(r));
  h.assert.equal(page.errors.length, 0, page.errors.join(' | '));
  await page.context().close();
};

/* ---------- The polish pass: motion (docs/SITE.md, "Motion on the December 2026 pages") ---------- */
const moving = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getKeyframes().some((k) => 'transform' in k || 'translate' in k || 'scale' in k))
  .map((a) => (a.animationName || a.transitionProperty) + ' on ' + (a.effect.target && a.effect.target.className));

cases['motion: under reduced motion nothing is in the middle of a move, on load, on scroll or when the bottom action comes in'] = async ({ browser, base, h }) => {
  for (const s of ['portrait-retouching', 'background-remover', 'merge-pdf']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(base.replace(/\/$/, '') + '/' + s + '/', { waitUntil: 'load' });
    h.assert.equal((await page.evaluate(moving)).join(), '', s + ': on load');
    h.assert.equal(await page.evaluate(() => document.querySelectorAll('.pg-rv, .tl-rv').length), 0, s + ': no section waits to be revealed');
    const hid = await page.evaluate(() => [].filter.call(document.querySelectorAll('main h1, main h2, main .btn'), (el) => el.offsetParent && +getComputedStyle(el).opacity < 1).length);
    h.assert.equal(hid, 0, s + ': nothing is faded on load');
    await page.evaluate(() => { const el = document.querySelector('#pg-faq-title, #faq'); scrollTo(0, el.getBoundingClientRect().top + scrollY - 200); });
    await page.waitForFunction(() => document.querySelector('.pg-stick, .tl-stick').classList.contains('is-on'), null, { timeout: 4000 });
    const r = await page.evaluate(() => { const st = document.querySelector('.pg-stick, .tl-stick'), cs = getComputedStyle(st); return { dur: cs.transitionDuration, bottom: Math.round(st.getBoundingClientRect().bottom), vh: innerHeight }; });
    h.assert.equal((await page.evaluate(moving)).join(), '', s + ': after a scroll');
    h.assert(/^0s(, 0s)*$/.test(r.dur) && r.bottom === r.vh, s + ': the bottom action is simply there, no slide ' + JSON.stringify(r));
    await ctx.close();
  }
};

cases['motion: with scripts off every part of the page is visible (nothing waits for a reveal, the answer is whole)'] = async ({ browser, base, h }) => {
  for (const s of ['portrait-retouching', 'background-remover', 'merge-pdf']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, javaScriptEnabled: false, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(base.replace(/\/$/, '') + '/' + s + '/', { waitUntil: 'load' });
    await page.waitForTimeout(900);
    /* No script runs in the page, so the checks are made from outside it. A hand-made tool page keeps its body hidden until
       the site's shell script has built the header (app.css, body:not(.le-ready):not(.le-built)); that is older than this
       layout, so on Merge PDF this case only checks that the layout itself hides and moves nothing. */
    const built = s !== 'merge-pdf';
    const secs = await page.locator('main section, main .pg-endwrap, main .tl-cta').all();
    h.assert(secs.length >= 5, s + ': ' + secs.length + ' sections');
    for (const el of secs) {
      const css = await el.evaluate((n) => { const c = getComputedStyle(n); return [c.opacity, c.transform, c.visibility, n.className]; }).catch(() => null);
      if (css) h.assert(css[0] === '1' && css[1] === 'none' && (!built || css[2] === 'visible'), s + ': a section is not plainly visible ' + JSON.stringify(css));
    }
    if (built) h.assert(await page.locator('h1').isVisible(), s + ': the headline');
    if (built) h.assert(await page.locator('main .btn-gold, main .btn-primary').first().isVisible(), s + ': the main button');
    h.assert.equal(await page.locator('.is-clamp, .pg-rv, .tl-rv').count(), 0, s + ': nothing is shortened or waiting');
    h.assert.equal(await page.locator('.pg-stick:visible, .tl-stick:visible').count(), 0, s + ': no bottom action without its script');
    await ctx.close();
  }
};

cases['motion: sections reveal once, only below the first screen; the hero headline and button never start hidden'] = async ({ browser, base, h }) => {
  for (const s of ['portrait-retouching', 'merge-pdf']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.__min = 1; const t = setInterval(() => { const a = document.querySelector('h1'), b = document.querySelector('.pg-hero .btn-gold, [data-tl-choose]'); if (a && b) window.__min = Math.min(window.__min, +getComputedStyle(a).opacity, +getComputedStyle(b).opacity, +getComputedStyle(b.closest('.tl-app, .k-actions')).opacity); }, 16); setTimeout(() => clearInterval(t), 1500); });
    await page.goto(base.replace(/\/$/, '') + '/' + s + '/', { waitUntil: 'load' });
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const w = [...document.querySelectorAll('.pg-rv, .tl-rv')]; return { min: window.__min, n: w.length, inView: w.filter((el) => el.getBoundingClientRect().top < innerHeight).length, anim: getComputedStyle(document.querySelector('h1')).animationName }; });
    h.assert.equal(r.min, 1, s + ': the headline and the main button are opaque from the first frame');
    h.assert(/solid/.test(r.anim), s + ': the headline rises without a fade (' + r.anim + ')');
    h.assert(r.n >= 3 && r.inView === 0, s + ': only sections below the first screen wait ' + JSON.stringify(r));
    const sel = s === 'merge-pdf' ? '#faq' : '#pg-faq-title';
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel);
    await page.waitForFunction((q) => { const el = document.querySelector(q).closest('section'); return !el.classList.contains('pg-rv') && !el.classList.contains('tl-rv') && getComputedStyle(el).opacity === '1' && getComputedStyle(el).transform === 'none'; }, sel, { timeout: 4000 });
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), sel);
    h.assert.equal(await page.evaluate((q) => getComputedStyle(document.querySelector(q).closest('section')).opacity, sel), '1', s + ': it does not reveal a second time');
    await ctx.close();
  }
};

cases['motion: the bottom action slides its own height on the drawer curve and turns round mid-way'] = async ({ browser, base, h }) => {
  for (const [s, q, far] of [['portrait-retouching', '.pg-stick', '#pg-faq-title'], ['merge-pdf', '.tl-stick', '#faq']]) {
    const page = await open(browser, base, s + '/', 390, 844, true);
    const at = () => page.evaluate((q) => { const st = document.querySelector(q), b = st.getBoundingClientRect(), cs = getComputedStyle(st); return { top: b.top, h: b.height, vh: innerHeight, vis: cs.visibility, ease: cs.transitionTimingFunction, dur: cs.transitionDuration, prop: cs.transitionProperty }; }, q);
    let r = await at();
    h.assert(r.vis === 'hidden' && Math.abs(r.top - r.vh) < 1.5, s + ': it rests exactly below the screen ' + JSON.stringify(r));
    h.assert(/transform/.test(r.prop) && /cubic-bezier\(0\.32, 0\.72, 0, 1\)/.test(r.ease) && parseFloat(r.dur) <= 0.3, s + ': a transition under 300 ms on the drawer curve ' + JSON.stringify(r));
    await page.evaluate((sel) => { const el = document.querySelector(sel); scrollTo(0, el.getBoundingClientRect().top + scrollY - 200); }, far);
    await page.waitForFunction((q) => document.querySelector(q).classList.contains('is-on'), q, { timeout: 4000 });
    await page.waitForTimeout(90);
    const mid = await at();
    h.assert(mid.vis === 'visible' && mid.top > mid.vh - mid.h + 0.5 && mid.top < mid.vh, s + ': part of the way in after 90 ms ' + JSON.stringify(mid));
    /* a change of mind: back to the top while it is still coming in; it turns round from where it is */
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForFunction((q) => !document.querySelector(q).classList.contains('is-on'), q, { timeout: 4000 });
    const back = await at();
    h.assert(back.top > mid.vh - mid.h - 1, s + ': it turns round, it does not jump ' + JSON.stringify(back));
    await page.waitForTimeout(450);
    r = await at();
    h.assert(r.vis === 'hidden' && Math.abs(r.top - r.vh) < 1.5, s + ': and is gone again ' + JSON.stringify(r));
    h.assert.equal(page.errors.length, 0, s + ': ' + page.errors.join(' | '));
    await page.context().close();
  }
};

cases['motion: a file held over the drop zone lifts it and brings up its ring; letting go puts it back'] = async ({ browser, base, h }) => {
  const drag = (page, sel, type) => page.evaluate(([sel, type]) => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'a.pdf', { type: 'application/pdf' })); document.querySelector(sel).dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt })); }, [sel, type]);
  const look = (page, sel) => page.evaluate((sel) => { const d = document.querySelector(sel), cs = getComputedStyle(d); return { t: cs.transform, ring: getComputedStyle(d, '::after').opacity, style: cs.borderTopStyle }; }, sel);
  for (const [s, sel] of [['merge-pdf', '#drop'], ['background-remover', '#tool .tw-drop']]) {
    const page = await open(browser, base, s + '/', 1440, 900, false);
    await page.waitForSelector(sel, { timeout: 15000 });
    let r = await look(page, sel);
    h.assert(r.t === 'none' && r.ring === '0', s + ': at rest ' + JSON.stringify(r));
    await drag(page, sel, 'dragenter'); await page.waitForTimeout(400);
    r = await look(page, sel);
    h.assert(r.t !== 'none' && r.ring === '1' && r.style === 'solid', s + ': held over, the zone lifts and its ring shows ' + JSON.stringify(r));
    const m = r.t.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number);
    h.assert(m[5] < 0 && m[0] > 1 && m[0] <= 1.02, s + ': a small lift, not a jump ' + r.t);
    await drag(page, sel, 'dragleave'); await page.waitForTimeout(400);
    r = await look(page, sel);
    h.assert(r.t === 'none' && r.ring === '0', s + ': put back ' + JSON.stringify(r));
    h.assert.equal(page.errors.length, 0, s + ': ' + page.errors.join(' | '));
    await page.context().close();
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const page = await ctx.newPage(); await page.goto(base.replace(/\/$/, '') + '/merge-pdf/', { waitUntil: 'load' });
  await drag(page, '#drop', 'dragenter'); await page.waitForTimeout(100);
  const r = await look(page, '#drop');
  h.assert(r.t === 'none' && r.ring === '1', 'reduced motion: the ring shows, the zone does not move ' + JSON.stringify(r));
  await ctx.close();
};

cases['motion: files arriving in Merge PDF come in once; a redraw does not start them again'] = async ({ browser, base, h }) => {
  const page = await open(browser, base, 'merge-pdf/', 1440, 900, false);
  const S = path.join(ROOT, 'assets/samples/pdf');
  const pdfs = fs.readdirSync(S).filter((f) => /\.pdf$/.test(f)).slice(0, 2).map((f) => path.join(S, f));
  await page.setInputFiles('#drop input[type=file]', pdfs);
  await page.waitForSelector('#list .tl-card.is-new', { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('#tool').getAttribute('data-state') === 'ready', null, { timeout: 15000 });
  await page.waitForTimeout(700);
  await page.click('#list .tl-card:first-child [data-a="down"]');
  await page.waitForTimeout(60);
  const r = await page.evaluate(() => ({ n: document.querySelectorAll('#list .tl-card').length, fresh: document.querySelectorAll('#list .tl-card.is-new').length, anim: [...document.querySelectorAll('#list .tl-card')].map((c) => getComputedStyle(c).animationName) }));
  h.assert(r.n === 2 && r.fresh === 0 && r.anim.every((a) => a === 'none'), 'cards that are already there do not come in again ' + JSON.stringify(r));
  h.assert.equal(page.errors.length, 0, page.errors.join(' | '));
  await page.context().close();
};

module.exports = cases;
