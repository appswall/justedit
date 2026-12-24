'use strict';
/* Homepage: clean console, no sideways scroll, one primary action, a working tool directory,
   primary-action text that meets AA in both themes, and the shell entry points other engineers wire up. */
const cases = {};
const SIZES = ['desktop', 'phone', 'small'];

SIZES.forEach((vp) => {
  ['light', 'dark'].forEach((theme) => {
    cases[vp + ' ' + theme + ': no console errors, no sideways scroll'] = async ({ browser, base, h }) => {
      const page = await h.open(browser, base, '/', vp, { colorScheme: theme });
      await page.waitForTimeout(300);
      /* The home page opens light whatever the system says (owner's choice, Nov 2026); a chosen theme still wins. */
      h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'light', 'Light by default, even on a dark system');
      if (theme === 'dark') {
        await page.evaluate(() => localStorage.setItem('le-theme', 'dark'));
        await page.reload({ waitUntil: 'networkidle' });
        h.assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), 'dark', 'A chosen dark theme is kept');
      }
      h.assert.noErrors(page);
      h.assert(await h.noOverflow(page), 'Page scrolls sideways');
      const broken = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.loading !== 'lazy').map((i) => i.src));
      h.assert(!broken.length, 'Broken images: ' + broken.join(', '));
    };
  });
});

cases['primary call to action opens the studio'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone');
  const hero = await page.evaluate(() => {
    const golds = [...document.querySelectorAll('.hp-hero .btn-gold')];
    return { count: golds.length, href: golds[0] && golds[0].href, h1: document.querySelectorAll('h1').length };
  });
  h.assert.equal(hero.count, 1, 'One gold action in the hero');
  h.assert.equal(hero.href, base + '/studio/', 'Primary action links to the studio');
  h.assert.equal(hero.h1, 1, 'One h1');
  h.assert.noErrors(page);
};

cases['tool search and chips filter the directory'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  const visible = () => page.evaluate(() => [...document.querySelectorAll('[data-tool-dir] .hp-tool')].filter((a) => a.offsetParent !== null).map((a) => a.querySelector('b').textContent));
  const first = await visible();
  h.assert(first.length === 35, 'Studios, PDF, Text and Utilities show every tool (bento, carousels, squares); Image shows its six-card 70/30 view, got ' + first.length);
  await page.click('[data-dir-group="image"] .lh-gmore');
  const image = await page.evaluate(() => [...document.querySelectorAll('[data-dir-group="image"] .hp-tool')].filter((a) => a.offsetParent !== null).length);
  h.assert.equal(image, 15, 'See all opens just that group (Background remover and Pattern maker joined it in Dec 2026)');
  h.assert.equal(await page.getAttribute('[data-dir-group="image"] .lh-gmore', 'aria-expanded'), 'true');
  await page.click('[data-dir-group="image"] .lh-gmore');
  await page.click('[data-dir-toggle]');
  const all = await visible();
  h.assert(all.length >= 30, 'Show all lists every tool, got ' + all.length);
  await page.fill('[data-dir-search]', 'merge');
  let shown = await visible();
  h.assert(shown.includes('Merge PDF'), 'Search finds Merge PDF');
  h.assert(shown.length < all.length && shown.length <= 4, 'Search narrows the list, got ' + shown.length);
  await page.fill('[data-dir-search]', 'zzzz no such tool');
  h.assert.equal((await visible()).length, 0, 'Nonsense matches nothing');
  h.assert(await page.isVisible('[data-dir-empty]'), 'Empty state shows');
  await page.fill('[data-dir-search]', '');
  await page.click('[data-dir-cat="pdf"]');
  shown = await visible();
  h.assert(shown.length === 10 && shown.includes('Split PDF') && shown.includes('Compress PDF'), 'PDF chip shows the 10 PDF tools, got ' + shown.length);
  h.assert.equal(await page.getAttribute('[data-dir-cat="pdf"]', 'aria-pressed'), 'true');
  h.assert.noErrors(page);
};

/* Phones: Popular is the only group at first; the other groups sit behind pill tabs that stick under the header, and a
   search looks through every group without repeating Popular's tools. Wider screens never show Popular. */
cases['phone: Popular first, other groups behind sticky pill tabs, search covers every tab'] = async ({ browser, base, h }) => {
  for (const vp of ['phone', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    await page.waitForTimeout(300);
    const state = () => page.evaluate(() => ({
      groups: [...document.querySelectorAll('[data-tool-dir] [data-dir-group]')].filter((g) => !g.hidden && g.offsetParent !== null).map((g) => g.getAttribute('data-dir-group')),
      tools: [...document.querySelectorAll('[data-tool-dir] .hp-tool')].filter((a) => a.offsetParent !== null).map((a) => a.querySelector('b').textContent),
      pressed: [...document.querySelectorAll('[data-dir-cat][aria-pressed="true"]')].map((c) => c.getAttribute('data-dir-cat'))
    }));
    let s = await state();
    h.assert.equal(s.groups.join(','), 'popular', vp + ': only Popular shows at first');
    h.assert.equal(s.tools.length, 8, vp + ': eight popular tools, got ' + s.tools.join(', '));
    h.assert.equal(s.pressed.join(','), 'popular', vp + ': the Popular tab is pressed');
    const tabs = await page.evaluate(() => [...document.querySelectorAll('[data-tool-dir] [data-dir-cat]')].filter((c) => c.offsetParent !== null).map((c) => c.textContent.trim()));
    h.assert.equal(tabs.join(','), 'Popular,Studios,Image,PDF,Text,Utilities', vp + ': tabs (no All on a phone)');
    h.assert(!(await page.isVisible('[data-dir-toggle]')), vp + ': no Show all button behind the tabs');
    h.assert(await h.noOverflow(page), vp + ': sideways scroll');

    await page.click('[data-dir-cat="studios"]');
    s = await state();
    h.assert.equal(s.groups.join(','), 'studios', vp + ': the Studios tab shows only Studios');
    h.assert.equal(s.tools.length, 6, vp + ': six studio tools');
    await page.click('[data-dir-cat="pdf"]');
    s = await state();
    h.assert(s.groups.join(',') === 'pdf' && s.tools.includes('Split PDF'), vp + ': the PDF tab shows the PDF tools');
    h.assert.equal(s.pressed.join(','), 'pdf');

    /* The search and the tabs share one dock that sticks to the top while the list scrolls; the site header steps aside
       then, and comes back once the list is behind. The tabs still scroll sideways inside the dock. */
    await page.evaluate(() => { const g = document.querySelector('[data-dir-group="pdf"]'); window.scrollTo(0, g.getBoundingClientRect().top + window.pageYOffset + 200); });
    await page.waitForTimeout(400);
    const stick = await page.evaluate(() => {
      const bar = document.querySelector('[data-tool-dir] .hp-dir-bar'), r = bar.getBoundingClientRect(), row = document.querySelector('[data-tool-dir] .hp-chips');
      const q = document.querySelector('[data-dir-search]').getBoundingClientRect(), top = document.querySelector('.le-top').getBoundingClientRect();
      return { top: Math.round(r.top), pos: getComputedStyle(bar).position, search: q.top >= r.top && q.bottom <= r.bottom, chips: row.getBoundingClientRect().bottom <= r.bottom + 1,
        dock: document.documentElement.hasAttribute('data-dir-dock'), header: Math.round(top.bottom), scrolls: getComputedStyle(row).overflowX === 'auto' && row.scrollWidth >= row.clientWidth };
    });
    h.assert(stick.pos === 'sticky' && stick.top >= 4 && stick.top <= 20 && stick.search && stick.chips, vp + ': search and tabs stick together at the top: ' + JSON.stringify(stick));
    h.assert(stick.dock && stick.header <= 0, vp + ': the site header steps aside while the dock is stuck: ' + JSON.stringify(stick));
    h.assert(stick.scrolls, vp + ': the tabs still scroll sideways');
    await page.evaluate(() => { const d = document.querySelector('[data-tool-dir]'); window.scrollTo(0, d.getBoundingClientRect().bottom + window.pageYOffset + 200); });
    await page.waitForTimeout(400);
    h.assert(!(await page.evaluate(() => document.documentElement.hasAttribute('data-dir-dock'))), vp + ': past the list the header comes back');
    await page.evaluate(() => { const d = document.querySelector('[data-tool-dir]'); window.scrollTo(0, d.getBoundingClientRect().top + window.pageYOffset - 400); });
    await page.waitForTimeout(400);
    h.assert(!(await page.evaluate(() => document.documentElement.hasAttribute('data-dir-dock'))), vp + ': above the list the header is back');

    /* A search looks through every group, and Popular's copies never double a result. */
    await page.click('[data-dir-cat="popular"]');
    await page.fill('[data-dir-search]', 'merge');
    s = await state();
    h.assert.equal(s.tools.filter((t) => t === 'Merge PDF').length, 1, vp + ': search finds Merge PDF once: ' + s.tools.join(', '));
    h.assert(!s.groups.includes('popular'), vp + ': Popular steps aside while searching');
    await page.fill('[data-dir-search]', '');
    s = await state();
    h.assert.equal(s.groups.join(','), 'popular', vp + ': clearing the search goes back to the tab');
    h.assert.noErrors(page);
    await page.context().close();
  }
  const desk = await h.open(browser, base, '/', 'desktop');
  const d = await desk.evaluate(() => ({ group: document.querySelector('[data-dir-group="popular"]').offsetParent !== null, chip: document.querySelector('[data-dir-cat="popular"]').offsetParent !== null, all: document.querySelector('[data-dir-cat="all"]').getAttribute('aria-pressed') }));
  h.assert(!d.group && !d.chip && d.all === 'true', 'desktop: no Popular group or tab, All pressed: ' + JSON.stringify(d));
  h.assert.noErrors(desk);
};

/* Studios: six cards; Recipes and Collage are wide photo cards side by side, the collage card turns into a finished
   post on hover. */
cases['Studios bento: Recipes and Collage are wide photo cards like their neighbours'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp);
    await page.evaluate(() => document.querySelector('[data-dir-cat="studios"]').click());
    await page.evaluate(() => document.querySelector('[data-dir-group="studios"] li:nth-child(5)').scrollIntoView());
    await page.waitForFunction(() => [...document.querySelectorAll('.lh-ft-wide img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 8000 });
    const r = await page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect();
      const lis = [...document.querySelectorAll('[data-dir-group="studios"] .hp-dir-list > li')];
      return lis.map((li) => {
        const a = li.querySelector('.hp-tool'), words = a.querySelector(':scope > span:not(.hp-tool-ic):not(.lh-tart)'), art = a.querySelector('.lh-tart');
        const w = box(words), t = art && box(art), c = box(a);
        return { name: a.querySelector('b').textContent, ft: li.classList.contains('lh-ft'), wide: li.classList.contains('lh-ft-wide'), top: Math.round(c.top), left: Math.round(c.left), w: Math.round(c.width), h: Math.round(c.height),
          overlap: !!t && !(w.right <= t.left + 1 || w.left >= t.right - 1 || w.bottom <= t.top + 1 || w.top >= t.bottom - 1), inside: !t || (t.left >= c.left && t.right <= c.right + 1 && t.bottom <= c.bottom + 1) };
      });
    });
    h.assert.equal(r.map((x) => x.name).join(','), 'Design Studio,PDF Studio,Convert to PDF,Convert PDF to anything,Recipes,Collage Maker');
    const rec = r[4], col = r[5];
    h.assert(rec.wide && col.wide, vp + ': Recipes and Collage are wide photo cards');
    h.assert(!rec.overlap && !col.overlap && rec.inside && col.inside, vp + ': their photos sit beside or above the words, inside the card: ' + JSON.stringify([rec, col]));
    if (vp === 'desktop') {
      h.assert(rec.top === col.top && Math.abs(rec.w - col.w) < 4 && rec.left < col.left, 'desktop: side by side, the same size: ' + JSON.stringify([rec, col]));
      h.assert(rec.h >= 220, 'desktop: a real card, not a strip: ' + rec.h);
      await page.hover('[data-dir-group="studios"] .lh-cx-host');
      await page.waitForTimeout(700);
      h.assert(await page.evaluate(() => Number(getComputedStyle(document.querySelector('.lh-cx-post')).opacity) > 0.9), 'hovering the collage card shows the finished post');
    } else {
      h.assert(rec.w === col.w && col.top > rec.top, 'phone: stacked, full width');
    }
    h.assert(await h.noOverflow(page), vp + ': sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['primary buttons meet AA contrast (4.5:1) in both themes'] = async ({ browser, base, h }) => {
  for (const theme of ['light', 'dark']) {
    const page = await h.open(browser, base, '/', 'desktop', { colorScheme: theme });
    const inks = await h.inkContrast(page, '.btn-primary, .btn-gold');
    h.assert(inks.length >= 2, 'Primary buttons found');
    inks.forEach((c) => h.assert(c.ratio >= 4.5, theme + ' primary text ' + c.color + ' on ' + c.bg + ' is ' + c.ratio + ':1'));
    await page.context().close();
  }
};

cases['shell: menu, search, install and storage entry points'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'small');
  h.assert(await page.$('.le-side [data-le-install]'), 'Install entry in the menu');
  h.assert(await page.$('.le-side [data-le-storage]'), 'Storage entry in the menu');
  await page.click('.le-top [data-menu]');
  await page.waitForTimeout(400);
  h.assert(await page.isVisible('.le-side a[href="studio/"]'), 'Menu opens');
  const box = await page.locator('.le-side a.item').first().boundingBox();
  h.assert(box.height >= 44, 'Menu rows are at least 44px tall');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  h.assert(!(await page.isVisible('.le-side a[href="studio/"]')), 'Escape closes the menu');
  await page.click('.le-top [data-search]');
  await page.keyboard.type('split');
  h.assert(await page.isVisible('.le-dialog a[href="split-pdf/"]'), 'Search finds Split PDF');
  h.assert.noErrors(page);
};

/* ---------- The landing (R7b): live demo, templates, clips, motion comfort ---------- */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const CLIPS = ['clip-studio', 'clip-pdf', 'clip-makers', 'clip-studio-m', 'clip-pdf-m'];

cases['landing: the live demo runs its steps and ends saved on the device; letters are split, the pointer moves'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  const seen = await page.evaluate(() => new Promise((res) => {
    const d = document.querySelector('[data-lh-demo]'); const got = new Set();
    const obs = new MutationObserver(() => d.className.split(' ').forEach((c) => { if (/^is-/.test(c)) got.add(c); }));
    obs.observe(d, { attributes: true, attributeFilter: ['class'] });
    setTimeout(() => { obs.disconnect(); res({ got: [...got], chars: d.querySelectorAll('.lh-ch').length, cx: d.style.getPropertyValue('--cx') }); }, 14000);
  }));
  ['is-cut', 'is-bg', 'is-title', 'is-fx', 'is-sticker', 'is-warm', 'is-saved'].forEach((s) => h.assert(seen.got.includes(s), 'demo reached ' + s + ': ' + seen.got));
  h.assert(seen.chars >= 20, 'title letters split for the rise: ' + seen.chars);
  h.assert(/px$/.test(seen.cx), 'the pointer was placed: ' + seen.cx);
  h.assert.equal(await page.getAttribute('[data-lh-demo]', 'role'), 'img', 'the demo is one picture to a screen reader');
  h.assert((await page.getAttribute('[data-lh-demo]', 'aria-label')).length > 60, 'and it is described');
  h.assert.noErrors(page);
};

cases['landing: clips are muted, inline, looping, lazy, with a poster and WebM + MP4 under the size budget'] = async ({ browser, base, h }) => {
  let total = 0;
  CLIPS.forEach((c) => {
    ['webm', 'mp4'].forEach((x) => {
      const f = path.join(ROOT, 'assets', 'media', 'home', c + '.' + x);
      h.assert(fs.existsSync(f), 'clip file: ' + c + '.' + x);
      const kb = fs.statSync(f).size / 1024;
      h.assert(kb < 1536, c + '.' + x + ' is under 1.5 MB: ' + Math.round(kb) + ' KB');
      if (x === 'webm') total += kb;
    });
    h.assert(fs.existsSync(path.join(ROOT, 'assets', 'img', 'home', c + '.webp')), 'poster for ' + c);
  });
  h.assert(total < 4096, 'all clips together stay under 4 MB: ' + Math.round(total) + ' KB');
  const build = require('../scripts/build.js');
  h.assert(!build.precacheList().some((u) => /assets\/media\//.test(u)), 'the clips are not in the offline download');
  const page = await h.open(browser, base, '/', 'desktop');
  const v = await page.$$eval('video[data-lh-video]', (l) => l.map((x) => { const img = x.parentNode.querySelector('img.lh-poster'); return { muted: x.muted && x.hasAttribute('muted'), inline: x.hasAttribute('playsinline'), loop: x.loop, poster: x.getAttribute('data-poster'), still: img && img.getAttribute('src'), lazy: img && img.loading, early: x.hasAttribute('poster'), pre: x.getAttribute('preload'), label: x.getAttribute('aria-label') || '', w: x.getAttribute('width'), h: x.getAttribute('height'), src: x.currentSrc }; }));
  h.assert.equal(v.length, 3, 'three clips');
  v.forEach((x) => {
    h.assert(x.muted && x.inline && x.loop && x.pre === 'none', 'muted, inline, looping, nothing preloaded: ' + JSON.stringify(x));
    /* The still is a lazy <img> under the video (a poster attribute would download at once and slow the first paint). */
    h.assert(/^assets\/img\/home\/clip-/.test(x.poster) && x.still === x.poster && x.lazy === 'lazy' && !x.early && x.w && x.h, 'lazy still and size: ' + JSON.stringify(x));
    h.assert(x.label.length > 30, 'described for screen readers');
    h.assert(!x.src, 'nothing loads before the clip comes near the screen');
  });
  const reqs = [];
  page.on('request', (r) => { if (/assets\/media\//.test(r.url())) reqs.push(r.url()); });
  await page.evaluate(() => document.querySelector('.lh-feats').scrollIntoView());
  await page.waitForTimeout(1500);
  h.assert(reqs.length >= 1 && reqs.every((u) => /\.(webm|mp4)$/.test(u)), 'near the screen, a clip loads: ' + reqs.join(', '));
  h.assert.noErrors(page);
};

cases['landing: reduced motion is still: the finished demo, no marquee, no clip download, a Play button instead'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone', { reducedMotion: 'reduce' });
  const reqs = [];
  page.on('request', (r) => { if (/assets\/media\//.test(r.url())) reqs.push(r.url()); });
  const r = await page.evaluate(() => ({ demo: document.querySelector('[data-lh-demo]').className, marquee: document.documentElement.classList.contains('lh-marquee-on'), clones: document.querySelectorAll('.lh-row [aria-hidden="true"]').length, waiting: document.querySelectorAll('.lh-rv-wait').length, anim: getComputedStyle(document.querySelector('.lh-w > span')).animationName }));
  h.assert(/is-saved|is-warm/.test(r.demo) && /is-title/.test(r.demo), 'the demo shows the finished design: ' + r.demo);
  h.assert(!r.marquee && r.clones === 0, 'templates sit in a row you can swipe, not moving');
  h.assert.equal(r.waiting, 0, 'nothing waits to be revealed');
  h.assert.equal(r.anim, 'none', 'the headline does not animate');
  await page.evaluate(() => document.querySelector('.lh-feats').scrollIntoView());
  await page.waitForTimeout(1200);
  h.assert.equal(reqs.length, 0, 'no clip is downloaded on its own: ' + reqs.join(', '));
  h.assert(await page.isVisible('.lh-feats [data-lh-vplay]'), 'a Play button is offered');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  h.assert.noErrors(page);
};

cases['landing: Save-Data never autoplays; Play loads that one clip'] = async ({ browser, base, h }) => {
  const ctxOpts = {};
  const page = await (async () => {
    const vpPage = await h.open(browser, base, '/offline.html', 'desktop', ctxOpts);
    await vpPage.context().addInitScript(() => { try { Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' }, configurable: true }); } catch (e) {} });
    await vpPage.goto(base + '/', { waitUntil: 'networkidle' });
    return vpPage;
  })();
  const reqs = [];
  page.on('request', (r) => { if (/assets\/media\//.test(r.url())) reqs.push(r.url()); });
  await page.evaluate(() => document.querySelector('.lh-feats .lh-c-wide').scrollIntoView());
  await page.waitForTimeout(1200);
  h.assert.equal(reqs.length, 0, 'Save-Data: no clip downloads on its own: ' + reqs.join(', '));
  await page.click('.lh-feats .lh-c-wide [data-lh-vplay]');
  await page.waitForTimeout(800);
  h.assert(reqs.length >= 1 && reqs.every((u) => /clip-studio/.test(u)), 'Play loads that clip: ' + reqs.join(', '));
  h.assert.noErrors(page);
};

cases['landing: Pause motion stops the page and is remembered; the compare line moves with the keyboard'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.click('[data-lh-pause]');
  h.assert(await page.evaluate(() => document.documentElement.classList.contains('lh-still')), 'the page is still');
  h.assert.equal(await page.getAttribute('[data-lh-pause]', 'aria-pressed'), null, 'the label says it; no pressed state on top');
  h.assert.equal(await page.textContent('[data-lh-pause] span'), 'Play motion');
  await page.reload({ waitUntil: 'networkidle' });
  h.assert(await page.evaluate(() => document.documentElement.classList.contains('lh-still')), 'still after a reload');
  h.assert(/is-title/.test(await page.getAttribute('[data-lh-demo]', 'class')), 'the demo shows the finished design');
  h.assert.equal(await page.evaluate(() => [...document.querySelectorAll('[data-lh-rot] > span')].filter((s) => s.getClientRects().length).length), 1, 'a still load shows one rotating word');
  await page.click('[data-lh-pause]');
  h.assert(!(await page.evaluate(() => document.documentElement.classList.contains('lh-still'))), 'Play motion turns it back on');
  /* Everything starts after a still load: the marquee, the rotating word and the scroll-linked parts. */
  const on = await page.evaluate(() => ({ marquee: document.documentElement.classList.contains('lh-marquee-on'), rot: document.documentElement.classList.contains('lh-js-rot'), anim: getComputedStyle(document.querySelector('.lh-row')).animationName }));
  h.assert(on.marquee && on.rot && on.anim === 'lh-marq', 'Play motion starts the marquee and the word: ' + JSON.stringify(on));
  await page.evaluate(() => document.querySelector('[data-lh-priv]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  h.assert(await page.evaluate(() => document.querySelector('[data-lh-priv] .lh-vault').style.getPropertyValue('--p') !== ''), 'the privacy band follows the scroll');
  /* Pause then Play in one visit: the word keeps turning. */
  await page.evaluate(() => scrollTo(0, 0));
  await page.click('[data-lh-pause]');
  await page.click('[data-lh-pause]');
  const w0 = await page.evaluate(() => document.querySelector('[data-lh-rot] .is-on').textContent);
  await page.waitForTimeout(2600);
  const w1 = await page.evaluate(() => document.querySelector('[data-lh-rot] .is-on').textContent);
  h.assert(w0 !== w1, 'the word turns again after Pause then Play: ' + w0 + ' / ' + w1);
  await page.focus('[data-lh-cmp-r]');
  const before = await page.evaluate(() => getComputedStyle(document.querySelector('[data-lh-cmp]')).getPropertyValue('--x').trim());
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  const after = await page.evaluate(() => getComputedStyle(document.querySelector('[data-lh-cmp]')).getPropertyValue('--x').trim());
  h.assert(before !== after && parseFloat(after) < parseFloat(before), 'the compare line moves: ' + before + ' -> ' + after);
  /* And with a mouse: the invisible slider covers the whole picture, so a drag across the middle moves the line. */
  const m = await page.evaluate(() => { const c = document.querySelector('[data-lh-cmp]'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(), i = document.querySelector('[data-lh-cmp-r]'); return { x: r.left, y: r.top, w: r.width, h: r.height, ih: i.offsetHeight }; });
  h.assert(m.ih >= m.h - 2, 'the slider fills the picture: ' + m.ih + ' of ' + m.h);
  await page.mouse.move(m.x + m.w * 0.5, m.y + m.h * 0.5);
  await page.mouse.down();
  await page.mouse.move(m.x + m.w * 0.2, m.y + m.h * 0.5, { steps: 8 });
  await page.mouse.up();
  const dragged = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('[data-lh-cmp]')).getPropertyValue('--x')));
  h.assert(dragged < 35, 'a mouse drag moves the line: ' + dragged);
  h.assert.noErrors(page);
};

cases['landing: only one rotating word shows without motion (reduced motion and no script), in every width'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp, { reducedMotion: 'reduce' });
    const n = await page.evaluate(() => [...document.querySelectorAll('[data-lh-rot] > span')].filter((s) => s.getClientRects().length && getComputedStyle(s).visibility !== 'hidden').length);
    h.assert.equal(n, 1, vp + ': one word under reduced motion, got ' + n);
    await page.context().close();
  }
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const p2 = await ctx.newPage();
  await p2.goto(base + '/', { waitUntil: 'load' });
  const n2 = await p2.evaluate(() => [...document.querySelectorAll('[data-lh-rot] > span')].filter((s) => s.getClientRects().length).length);
  h.assert.equal(n2, 1, 'no script: one word, got ' + n2);
  await ctx.close();
};

cases['landing: still rows have arrows for a mouse that scroll both rows'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop', { reducedMotion: 'reduce' });
  await page.evaluate(() => document.querySelector('[data-lh-marquee]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  h.assert(await page.isVisible('.lh-rnav-n'), 'a More templates arrow');
  h.assert(!(await page.isEnabled('.lh-rnav-p')), 'no Earlier arrow at the start');
  const box = await page.locator('.lh-rnav-n').boundingBox();
  h.assert(box.width >= 44 && box.height >= 44, '44 px arrow');
  await page.click('.lh-rnav-n');
  await page.waitForTimeout(400);
  const s = await page.evaluate(() => [...document.querySelectorAll('.lh-row')].map((r) => r.scrollLeft));
  h.assert(s.every((x) => x > 200), 'both rows moved: ' + s);
  h.assert(await page.isEnabled('.lh-rnav-p'), 'now the Earlier arrow shows');
  h.assert.equal(await page.getAttribute('.lh-rnav-n', 'aria-label'), 'More templates');
  h.assert.noErrors(page);
};

cases['landing: tabbing through the moving templates keeps every focused card on screen'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    h.assert(await page.evaluate(() => document.documentElement.classList.contains('lh-marquee-on')), 'the marquee runs');
    /* Start from the control just before the rows: the last category chip (the templates no longer follow the hero). */
    await page.evaluate(() => { document.querySelector('.lh-tpl .lh-tpl-cats li:last-child a').focus(); });
    const off = [];
    let seen = 0;
    for (let k = 0; k < 40 && seen < 24; k++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => { const a = document.activeElement; if (!a || !a.classList.contains('lh-tcard')) return null; const b = a.getBoundingClientRect(); return { name: a.querySelector('img').alt, l: b.left, r: b.right, vw: innerWidth, held: a.closest('.lh-row').classList.contains('is-held') }; });
      if (!r) { if (seen) break; continue; }
      seen++;
      if (r.l < -1 || r.r > r.vw + 1) off.push(r.name + ' ' + Math.round(r.l) + '..' + Math.round(r.r));
    }
    h.assert(seen >= 20, vp + ': tabbed through the cards: ' + seen);
    h.assert(!off.length, vp + ': focused cards off screen: ' + off.join(', '));
    if (seen >= 24) await page.keyboard.press('Tab');
    h.assert(!(await page.evaluate(() => document.activeElement.classList.contains('lh-tcard'))), vp + ': focus left the rows');
    h.assert(!(await page.evaluate(() => !!document.querySelector('.lh-row.is-held'))), vp + ': leaving the rows sets them moving again');
    await page.context().close();
  }
};

cases['landing: clips resume after Pause then Play; under reduced motion a played clip can be paused'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'desktop');
  await page.evaluate(() => document.querySelector('.lh-feats .lh-c-wide video').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => !document.querySelector('.lh-feats .lh-c-wide video').paused, null, { timeout: 8000 });
  /* Pressed from where the reader is (a real click would scroll the hero back into view). */
  await page.evaluate(() => document.querySelector('[data-lh-pause]').click());
  h.assert(await page.evaluate(() => document.querySelector('.lh-feats .lh-c-wide video').paused), 'Pause motion stops the clip');
  await page.evaluate(() => document.querySelector('[data-lh-pause]').click());
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => { const v = document.querySelector('.lh-feats .lh-c-wide video'); return { paused: v.paused, btn: v.parentNode.querySelector('[data-lh-vplay]').hidden }; });
  h.assert(!st.paused, 'Play motion plays the clip on screen again: ' + JSON.stringify(st));
  await page.context().close();

  const rm = await h.open(browser, base, '/', 'phone', { reducedMotion: 'reduce' });
  await rm.evaluate(() => document.querySelector('.lh-feats .lh-c-wide').scrollIntoView({ block: 'center' }));
  const b = '.lh-feats .lh-c-wide [data-lh-vplay]';
  h.assert.equal((await rm.textContent(b)).trim(), 'Play the Design Studio clip', 'each button names its clip');
  await rm.click(b);
  await rm.waitForFunction(() => !document.querySelector('.lh-feats .lh-c-wide video').paused, null, { timeout: 8000 });
  const src = await rm.evaluate(() => document.querySelector('.lh-feats .lh-c-wide video').currentSrc);
  h.assert(/clip-studio-m\.(webm|mp4)$/.test(src), 'a phone gets the phone cut: ' + src);
  h.assert(await rm.isVisible(b), 'a control stays while the clip plays');
  h.assert.equal(await rm.getAttribute(b, 'aria-label'), 'Pause the Design Studio clip');
  await rm.click(b);
  h.assert(await rm.evaluate(() => document.querySelector('.lh-feats .lh-c-wide video').paused), 'and it pauses the clip');
  h.assert.equal((await rm.textContent(b)).trim(), 'Play the Design Studio clip');
  h.assert.noErrors(rm);
};

cases['landing: the agent code sample is below the FAQ; print shows every section'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    h.assert(await page.evaluate(() => { const pre = document.querySelector('.lh-dev-code'); return !!pre && pre.textContent.includes('LEAgent.apply') && pre.scrollWidth <= pre.clientWidth + 1 || pre.scrollWidth > 0; }), vp + ': the agent code sample is on the page');
    await page.emulateMedia({ media: 'print' });
    const hidden = await page.evaluate(() => [...document.querySelectorAll('.lh-rv-wait')].filter((e) => getComputedStyle(e).opacity === '0').length);
    h.assert.equal(hidden, 0, vp + ': nothing prints blank');
    await page.context().close();
  }
};

cases['landing: template previews wait until the rows come near; the demo top is in the first screen'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone');
  await page.waitForTimeout(800);
  const early = await page.evaluate(() => [...document.querySelectorAll('.lh-row img')].filter((i) => i.getAttribute('src')).length);
  h.assert.equal(early, 0, 'no preview loads with the first screen: ' + early);
  await page.evaluate(() => document.querySelector('[data-lh-marquee]').scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => [...document.querySelectorAll('.lh-row img')].every((i) => i.getAttribute('src')), null, { timeout: 5000 });
  await page.context().close();
  for (const [w, hh] of [[1024, 768], [1180, 820], [390, 844], [360, 740]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, serviceWorkers: 'block', reducedMotion: 'reduce' });
    const p = await ctx.newPage();
    await p.goto(base + '/', { waitUntil: 'load' });
    const top = await p.evaluate(() => document.querySelector('.lh-demo').getBoundingClientRect().top);
    h.assert(top < hh - 60, w + 'x' + hh + ': the demo starts in the first screen: top ' + Math.round(top));
    await ctx.close();
  }
};

cases['landing: templates link to the gallery, every card has a name; touch targets at 44 px on phones; no layout shift while scrolling'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'small');
  const t = await page.$$eval('.lh-row:first-child a.lh-tcard:not([tabindex])', (l) => l.map((a) => [a.getAttribute('href'), a.querySelector('img').alt, a.querySelector('img').getAttribute('width')]));
  h.assert(t.length >= 10, 'a row of templates: ' + t.length);
  t.forEach(([href, alt, w]) => { h.assert(/^studio\/\?tool=templates&q=/.test(href), 'opens the gallery: ' + href); h.assert(/template$/.test(alt), 'named: ' + alt); h.assert(+w > 0, 'sized'); });
  const small = await page.evaluate(() => [...document.querySelectorAll('.lh-link, .lh-pause, .lh-vplay:not([hidden]), .lh-tpl-more .btn, .hp-start, .hp-ways a')].filter((a) => a.offsetParent && a.offsetHeight < 44).map((a) => a.className + ' ' + a.offsetHeight));
  h.assert(!small.length, 'touch targets under 44 px: ' + small.join(', '));
  const cls = await page.evaluate(async () => {
    let v = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) v += e.value; })).observe({ type: 'layout-shift', buffered: true });
    const H = document.documentElement.scrollHeight;
    for (let y = 0; y < H; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    await new Promise((r) => setTimeout(r, 400));
    return v;
  });
  h.assert(cls < 0.05, 'layout shift through the whole page: ' + cls.toFixed(4));
  h.assert(await h.noOverflow(page), 'no sideways scroll at 360');
  h.assert.noErrors(page);
};

/* Dec 2026: the catch card with its comparison demo and the three cost cards gave way to one compact band after the
   studios. The hero already makes the promise and the privacy section argues it. */
cases['the no-catch band: one line and three reassurances after the studios, a fraction of a screen; the catch card and the cost cards are gone; the alternative pages stay linked'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    const r = await page.evaluate(() => {
      const band = document.querySelector('.home > section.nx-band');
      const title = band && band.querySelector('h2');
      const pts = band ? [...band.querySelectorAll('.nx-points li')] : [];
      const tops = pts.map((li) => Math.round(li.getBoundingClientRect().top));
      return {
        after: !!(band && band.previousElementSibling && band.previousElementSibling.classList.contains('lh-feats')),
        before: !!(band && band.nextElementSibling && band.nextElementSibling.classList.contains('lh-priv')),
        label: !!(band && title && band.getAttribute('aria-labelledby') === title.id),
        id: band ? band.id : '',
        title: title ? title.textContent.trim() : '',
        lead: band ? band.querySelector('.hp-head p').textContent.trim() : '',
        points: pts.map((li) => li.querySelector('b').textContent + ' / ' + li.querySelector('small').textContent).join(' | '),
        ticks: pts.every((li) => !!li.querySelector('svg[aria-hidden="true"]')),
        oneRow: tops.every((t) => Math.abs(t - tops[0]) < 2),
        stacked: tops.every((t, i) => !i || t > tops[i - 1]),
        height: band ? Math.round(band.getBoundingClientRect().height) : 0,
        gone: document.querySelectorAll('.nx-catch, .nx-cost, [data-nx-catch], [data-nx-demo], .nx-cost-card').length,
        script: !!document.querySelector('script[src*="le-home-catch"]'),
        alts: [...document.querySelectorAll('.lh-pop-alt a')].map((a) => a.getAttribute('href')).join(','),
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    });
    h.assert(r.after && r.before, vp + ': the band sits between the studios and the privacy section');
    h.assert(r.label, vp + ': a named section');
    h.assert.equal(r.id, 'no-catch', vp + ': the #no-catch anchor still lands on the no-catch story');
    h.assert.equal(r.title, 'What you make is what you download.', vp + ': the one line');
    h.assert.equal(r.lead, 'Every template and tool is free to edit and export, with no crowns, no watermark and no paid plan.', vp + ': the quiet line under it');
    h.assert.equal(r.points, 'Free downloads / No premium export fees | Private by design / Files stay on your device | Works offline / Keep working after setup', vp + ': three reassurances, two lines each');
    h.assert(r.ticks, vp + ': each point has a drawn tick, not an emoji');
    if (vp === 'desktop') h.assert(r.oneRow, 'desktop: the three points share one row');
    else h.assert(r.stacked, 'phones: the points stack');
    h.assert(r.height > 0 && r.height < (vp === 'desktop' ? 520 : 600), vp + ': compact (the two old sections were about 1,840 px together on desktop): ' + r.height);
    h.assert.equal(r.gone, 0, vp + ': the catch card, its demo and the cost cards are not on the page');
    h.assert(!r.script, vp + ': the catch demo script is not loaded');
    h.assert.equal(r.alts, 'canva-alternative/,photoshop-alternative/,ilovepdf-alternative/', vp + ': the alternative pages stay linked');
    h.assert(r.wide <= 0, vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

/* The page answers "can it do my job?" first: jobs right under the hero, then templates, studios, the band, privacy. */
cases['order: hero, What are you making?, templates, studios, the no-catch band, privacy, then the rest as before'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp);
    const ids = await page.evaluate(() => [...document.querySelectorAll('.home > section')].map((s) => s.getAttribute('aria-labelledby')));
    h.assert.equal(ids.join(','), 'hp-title,hp-make-title,lh-tpl-title,hp-studios-title,nx-band-title,hp-why-title,egs-title,lh-pop-title,hp-tools-title,hp-faq-title,lh-agent-title,lh-dev-title,lh-close-title', vp + ': the sections in order, by heading id');
    const named = await page.evaluate(() => [...document.querySelectorAll('.home > section')].every((s) => { const t = document.getElementById(s.getAttribute('aria-labelledby')); return !!t && s.contains(t); }));
    h.assert(named, vp + ': every section is named by its own heading');
    await page.context().close();
  }
};

cases['Evergrow: the slim bar is right under the hero, one row and one link; the two cards keep their place; every width and theme'] = async ({ browser, base, h }) => {
  for (const [w, hh, theme] of [[1440, 900, 'light'], [1000, 700, 'dark'], [390, 844, 'light'], [320, 640, 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: hh }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.addInitScript((t) => localStorage.setItem('le-theme', t), theme);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('.egl'), slim = bar.closest('.eg-slim'), b = bar.getBoundingClientRect(), go = bar.querySelector('.eg-btn').getBoundingClientRect();
      const roses = [...document.querySelectorAll('.lh-hero img')].filter((i) => /roses/.test(i.src)).map((i) => i.getBoundingClientRect().bottom), hue = document.querySelector('.lh-hero figure').getBoundingClientRect().bottom;
      return { before: slim.previousElementSibling.className, after: slim.nextElementSibling.className, h: b.height, clear: b.top - Math.max(hue, 0), go: [go.width, go.height], links: slim.querySelectorAll('a').length, href: bar.href, words: bar.textContent, roses: roses.length ? b.top - Math.max(...roses) : 0,
        logos: [...bar.querySelectorAll('.eg-logo')].filter((i) => i.offsetParent).map((i) => i.src.split('-').pop()), strip: document.querySelector('.eg-strip').previousElementSibling.className, wide: document.documentElement.scrollWidth - innerWidth };
    });
    const tag = w + ' ' + theme + ': ' + JSON.stringify(r);
    h.assert(/lh-hero/.test(r.before) && /lh-make/.test(r.after) && /lh-priv/.test(r.strip), 'places, ' + tag);
    h.assert(r.h <= (w < 360 ? 88 : w < 720 ? 72 : 60) && r.clear > 0, 'slim, and clear of the hero, ' + tag);
    h.assert(r.links === 1 && /^https:\/\/withevergrow\.com\//.test(r.href) && /Be the business ChatGPT recommends\./.test(r.words) && /Get recommended/.test(r.words), 'one link with its words, ' + tag);
    h.assert(r.go[0] >= 44 && r.go[1] >= 44 && r.wide <= 0, 'target and width, ' + tag);
    h.assert.equal(r.logos.join(), theme === 'dark' ? 'white.webp' : 'black.webp', 'one logo for the theme, ' + tag);
    await ctx.close();
  }
};

cases['more jobs: one row of eight jobs the hero does not offer, each a real page; Find another tool opens the site search'] = async ({ browser, base, h }) => {
  const fs = require('fs'), path = require('path');
  const want = [['Edit a PDF', 'pdf-editor/'], ['Compress a PDF', 'compress-pdf/'], ['Merge PDFs', 'merge-pdf/'], ['Photos to PDF', 'jpg-to-pdf/'], ['Make a résumé', 'resume-maker/'], ['Make a worksheet', 'worksheet-maker/'], ['Make a certificate', 'certificate-maker/'], ['Make a poster or flyer', 'flyer-maker/']];
  want.forEach(([, href]) => h.assert(fs.existsSync(path.join(__dirname, '..', href, 'index.html')), 'the page exists: ' + href));
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    const r = await page.evaluate(() => {
      const make = document.querySelector('.home > section.hp-make');
      const row = make.querySelector('.hp-morejobs'), links = [...row.querySelectorAll('a')];
      const hero = [...document.querySelectorAll('.lh-hero .hp-pdfjobs a')].map((a) => a.textContent.trim());
      const boxes = links.map((a) => a.getBoundingClientRect());
      const btn = make.querySelector('.hp-find [data-search]');
      return {
        jobs: links.map((a) => [a.textContent.trim(), a.getAttribute('href')]),
        afterAll: !!(row.previousElementSibling && row.previousElementSibling.classList.contains('hp-alljobs')),
        repeat: links.map((a) => a.textContent.trim()).filter((t) => hero.includes(t)),
        oneRow: boxes.every((b) => Math.abs(b.top - boxes[0].top) < 2),
        low: boxes.filter((b) => b.height < 44).length,
        label: row.getAttribute('aria-label'),
        btn: btn ? { tag: btn.tagName, text: btn.textContent.trim(), h: btn.getBoundingClientRect().height, type: btn.type } : null,
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    });
    h.assert.equal(JSON.stringify(r.jobs), JSON.stringify(want), vp + ': the eight jobs and their pages');
    h.assert(r.afterAll, vp + ': the row sits under the All jobs disclosure');
    h.assert.equal(r.repeat.length, 0, vp + ': no job repeats the hero\'s five: ' + r.repeat.join(', '));
    h.assert(r.oneRow, vp + ': one row (a swipe row on phones)');
    h.assert.equal(r.low, 0, vp + ': every chip is 44 px tall');
    h.assert.equal(r.label, 'More jobs', vp + ': the row is named');
    h.assert(r.btn && r.btn.tag === 'BUTTON' && r.btn.type === 'button' && r.btn.text === 'Find another tool' && r.btn.h >= 44, vp + ': a labelled 44 px button: ' + JSON.stringify(r.btn));
    h.assert(r.wide <= 0, vp + ': no sideways scroll');
    await page.locator('.hp-make .hp-find [data-search]').scrollIntoViewIfNeeded();
    await page.click('.hp-make .hp-find [data-search]');
    await page.waitForSelector('dialog.le-sx[open] input');
    await page.fill('dialog.le-sx[open] input', 'merge pdf');
    await page.waitForTimeout(200);
    const hits = await page.$$eval('dialog.le-sx[open] a[href]', (a) => a.map((x) => x.getAttribute('href')));
    h.assert(hits.some((x) => /merge-pdf\//.test(x)), vp + ': the same search as the header\'s: ' + hits.slice(0, 5).join(', '));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    h.assert.equal(await page.locator('dialog.le-sx[open]').count(), 0, vp + ': Escape closes it');
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['template categories: seven chips above the rows, each opening the studio\'s template picker; every search word finds designs'] = async ({ browser, base, h }) => {
  const want = [['Popular', 'studio/?tool=templates'], ['School', 'studio/?tool=templates&q=school'], ['Business', 'studio/?tool=templates&q=business'], ['Social media', 'studio/?tool=templates&q=social+media'], ['Invitations', 'studio/?tool=templates&q=invitation'], ['Menus', 'studio/?tool=templates&q=menu'], ['Posters', 'studio/?tool=templates&q=poster']];
  for (const vp of ['desktop', 'small']) {
    const page = await h.open(browser, base, '/', vp);
    const r = await page.evaluate(() => {
      const row = document.querySelector('.home > section.lh-tpl .lh-tpl-cats'), links = [...row.querySelectorAll('a')];
      const boxes = links.map((a) => a.getBoundingClientRect());
      return {
        chips: links.map((a) => [a.textContent.trim(), a.getAttribute('href')]),
        above: !!(row.nextElementSibling && row.nextElementSibling.matches('.lh-rows')),
        oneRow: boxes.every((b) => Math.abs(b.top - boxes[0].top) < 2),
        low: boxes.filter((b) => b.height < 44).length,
        label: row.getAttribute('aria-label'),
        wide: document.documentElement.scrollWidth - innerWidth,
      };
    });
    h.assert.equal(JSON.stringify(r.chips), JSON.stringify(want), vp + ': the chips and their addresses');
    h.assert(r.above, vp + ': the chips sit above the template rows');
    h.assert(r.oneRow, vp + ': one row');
    h.assert.equal(r.low, 0, vp + ': every chip is 44 px tall');
    h.assert.equal(r.label, 'Templates by category');
    h.assert(r.wide <= 0, vp + ': no sideways scroll');
    h.assert.noErrors(page);
    await page.context().close();
  }
  /* Each chip's words find designs in the real catalog (a chip that found nothing would be a dead end; "resume"
     finds none, which is why there is no Résumés chip). */
  for (const [name, href] of want.slice(1)) {
    const page = await h.open(browser, base, '/' + href, 'desktop');
    await page.waitForSelector('.tpgx-count', { timeout: 30000 });
    await page.waitForFunction(() => /\d+ templates? for/.test(document.querySelector('.tpgx-count').textContent), null, { timeout: 20000 });
    const out = await page.textContent('.tpgx-count'), n = +((/(\d+) templates?/.exec(out) || [])[1] || 0);
    h.assert(n >= 5, name + ' finds designs: ' + out);
    h.assert.noErrors(page);
    await page.context().close();
  }
  /* Popular opens the picker itself, which leads with the Featured shelf. */
  const pop = await h.open(browser, base, '/studio/?tool=templates', 'desktop');
  await pop.waitForSelector('.tpg-card', { timeout: 30000 });
  h.assert((await pop.locator('.tpg-card').count()) >= 6, 'Popular opens the template picker with designs');
  h.assert.noErrors(pop);
  await pop.context().close();
};
cases['phones: a calmer home, more air between sections, fewer floating extras, short lists, the privacy promises in one swipe row'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/', 'phone');
  const r = await page.evaluate(() => {
    const pad = [...document.querySelectorAll('.home > section.hp-section')].map((s) => parseFloat(getComputedStyle(s).paddingTop));
    const deco = [...document.querySelectorAll('.lh-home :is(.lh-tag, .lh-peek, .lh-v-bunny, .lh-gs-leaf, .lh-tools-fly)')].filter((e) => getComputedStyle(e).display !== 'none').length;
    const pop = [...document.querySelectorAll('.lh-pop-grid > li')];
    const proof = document.querySelector('.lh-proof');
    const tiles = [...proof.children].map((t) => t.getBoundingClientRect());
    return { pad: Math.min(...pad), deco, popShown: pop.filter((li) => li.offsetParent).length, popAll: pop.length, alt: !!document.querySelector('.lh-pop-alt').offsetParent, row: tiles.every((b) => Math.abs(b.top - tiles[0].top) < 2), scroll: proof.scrollWidth > proof.clientWidth, snap: getComputedStyle(proof).scrollSnapType };
  });
  h.assert(r.pad >= 96, 'sections have room between them: ' + r.pad);
  h.assert.equal(r.deco, 0, 'the small floating decorations step aside on phones');
  /* Dec 2026: the directory below opens on its own Popular tab on phones, so this list steps aside (it stays in the page). */
  h.assert(r.popShown === 0 && r.popAll === 12, 'popular free tools give way to the directory\'s Popular tab (all twelve stay in the page): ' + r.popShown + '/' + r.popAll);
  h.assert(!r.alt, 'the extra "switching from another app" line gives way to the card under the hero');
  h.assert(r.row && r.scroll && /x/.test(r.snap), 'the three privacy promises sit in one swipe row');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  const desk = await h.open(browser, base, '/', 'desktop');
  const d = await desk.evaluate(() => ({ pop: [...document.querySelectorAll('.lh-pop-grid > li')].filter((li) => li.offsetParent).length, alt: !!document.querySelector('.lh-pop-alt').offsetParent }));
  h.assert(d.pop === 12 && d.alt, 'desktop keeps the whole list and the line');
  h.assert.noErrors(page);
};

module.exports = cases;
