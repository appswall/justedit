'use strict';
/* The Pattern studio (pattern-maker/studio/, assets/js/le-pattern-studio.js, docs/PATTERNS.md), its page (/pattern-maker/ with the
   quick maker, assets/js/le-tool-pattern.js), the pattern list they share (assets/js/le-pattern-tiles.js) and how search finds
   them all: every pattern type by name and by everyday words, in the header search and inside the Design Studio. */
const fs = require('fs');
const path = require('path');
const T = require('../assets/js/le-pattern-tiles.js');
const F = require('../assets/js/le-find.js');
const cases = {};
const STUDIO = '/pattern-maker/studio/', PAGE = '/pattern-maker/';
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

async function ready(page, icons) {
  page.setDefaultTimeout(20000);
  await page.waitForFunction((i) => { const p = document.getElementById('pst'); return window.LEPatternStudio && p.getAttribute('data-state') === 'ready' && (!i || p.getAttribute('data-icons') === 'ready'); }, icons !== false);
  return page;
}
async function openStudio(browser, base, h, vp, opts, query, icons) { return ready(await h.open(browser, base, STUDIO + (query || ''), vp || 'desktop', opts), icons); }
const state = (page) => page.evaluate(() => LEPatternStudio.state());
const get = (page) => page.evaluate(() => LEPatternStudio.get());
async function quick(browser, base, h, vp, opts) { const page = await h.open(browser, base, PAGE, vp || 'desktop', opts); await page.waitForSelector('[data-tw="pattern"].is-ready', { timeout: 20000 }); return page; }
/* The picture on the stage has more than one colour: a pattern is drawn, not an empty page. */
const drawn = (page, sel) => page.waitForFunction((s) => {
  const c = document.querySelector(s); if (!c || !c.width) return false;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
  for (let i = 0; i < d.length && seen.size < 2; i += 4 * 97) if (d[i + 3] > 200) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
  return seen.size > 1;
}, sel);
const download = async (page, click) => { const [d] = await Promise.all([page.waitForEvent('download'), click()]); return { name: d.suggestedFilename(), buf: fs.readFileSync(await d.path()) }; };
const pngSize = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];

cases['the pattern list: 32 geometric and 20 tile patterns, the same names as the Design Studio, each a clean tile'] = async ({ browser, base, h }) => {
  h.assert.equal(T.geo.length + '/' + T.shapes.length, '32/20');
  const page = await openStudio(browser, base, h, 'desktop', null, '', false);
  const r = await page.evaluate(() => {
    const T = LE.patternTiles, A = LE.assets.patterns(), names = {}; A.forEach((p) => { names[p.id] = p.name; });
    const bad = [];
    T.geo.forEach((g) => { if (names[g.id] !== g.name) bad.push(g.id + ': ' + g.name + ' / ' + names[g.id]); });
    A.forEach((p) => { if (!T.geoById[p.id]) bad.push('missing ' + p.id); });
    T.geo.map((g) => T.geoSpec(g.id)).concat(T.shapes.map((s) => T.shapeSpec(s.id))).forEach((s) => {
      const t = T.tile(s); if (!t || !(t.w > 0) || !/^<svg/.test(t.svg) || /<script|href="(?!#)|NaN|undefined/.test(t.svg)) bad.push('tile ' + (s.id || s.family));
    });
    return bad;
  });
  h.assert.equal(r.length, 0, r.join(' | '));
  h.assert.noErrors(page);
};

cases['tiles join: the left edge carries on at the right and the top at the bottom, for every geometric and tile pattern'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', null, '', false);
  const bad = await page.evaluate(async () => {
    /* Two copies side by side: the step across the join is no larger than the largest step between neighbours elsewhere. */
    const T = LE.patternTiles, out = [];
    /* left out: triangles, whose flat bases lie on the join, and cell tiles, where any two colours may meet at a cell's edge */
    for (const s of T.geo.filter((g) => g.id !== 'triangles').map((g) => T.geoSpec(g.id)).concat(T.shapes.filter((x) => x.family !== 'tiles').map((x) => T.shapeSpec(x.id)))) {
      const t = T.tile(s), N = 240, im = new Image();
      im.src = 'data:image/svg+xml,' + encodeURIComponent(t.svg); await im.decode();
      const cv = document.createElement('canvas'); cv.width = cv.height = N;
      const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0, N, N);
      const d = c.getImageData(0, 0, N, N).data;
      const step = (a, b, across) => { let n = 0; for (let i = 0; i < N; i++) { const p = 4 * (across ? i * N + a : a * N + i), q = 4 * (across ? i * N + b : b * N + i); n += Math.abs(d[p] - d[q]) + Math.abs(d[p + 1] - d[q + 1]) + Math.abs(d[p + 2] - d[q + 2]); } return n / N; };
      for (const across of [true, false]) {
        let most = 0; for (let i = 1; i < N; i++) most = Math.max(most, step(i - 1, i, across));
        const join = step(N - 1, 0, across);
        if (join > most * 1.25 + 12) out.push((s.id || s.family + ' ' + s.seed) + (across ? ' across ' : ' down ') + Math.round(join) + ' > ' + Math.round(most));
      }
    }
    return out;
  });
  h.assert.equal(bad.length, 0, bad.join(' | '));
};

cases['desktop: library, stage and settings; four kinds of pattern open; every button has words'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const s = await state(page);
  h.assert(s.pick === 'bauhaus-blue' && s.geo === 32 && s.tiles === 20 && s.looks === 24 && s.classic === 34 && s.sets === 35, 'the counts the page names: ' + JSON.stringify(s));
  h.assert(/110 ready-made seamless patterns/.test(read('pattern-maker/studio/index.html')), 'and they add up to the 110 in its description');
  const lay = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { lib: r('.sx-lab-lib').right, s0: r('.sx-lab-stage').left, s1: r('.sx-lab-stage').right, insp: r('.sx-lab-insp').left, page: document.documentElement.scrollHeight, vh: innerHeight }; });
  h.assert(lay.lib <= lay.s0 + 1 && lay.s1 <= lay.insp + 1 && lay.page <= lay.vh + 1, 'three panes side by side, the page does not scroll: ' + JSON.stringify(lay));
  for (const [id, kind] of [['gingham', 'pattern'], ['leaf-weave', 'shape'], ['g-moonlight', 'motif']]) {
    await page.evaluate((i) => LEPatternStudio.open(i), id);
    h.assert.equal((await get(page)).kind, kind, id);
    await drawn(page, '#pst-art canvas');
    const bare = await page.evaluate(() => [...document.querySelectorAll('#pst button, #pst a')].filter((b) => b.offsetParent && !b.textContent.trim() && !(b.querySelector('img') && b.getAttribute('aria-label')) && !b.closest('.sxpm-tray, .sxpm-icons, .sxpm-grid') && !b.matches('.gst-brand, .sx-lab-swatch[aria-label]')).map((b) => b.className + '#' + b.id));
    h.assert.equal(bare.length, 0, id + ': buttons without words: ' + bare.join(', '));
  }
  h.assert.noErrors(page);
};

cases['Undo and Redo walk across kinds; Surprise me changes the pattern; a saved pattern survives a reload'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  await page.evaluate(async () => { await LEPatternStudio.open('gingham'); await LEPatternStudio.open('g-moonlight'); await LEPatternStudio.open('coral'); });
  h.assert.equal((await state(page)).pick, 'coral');
  const at = async (fn) => { await page.evaluate((f) => LEPatternStudio[f](), fn); await page.waitForTimeout(250); return (await get(page)).kind; };
  h.assert.equal(await at('undo'), 'motif'); h.assert.equal(await at('undo'), 'pattern'); h.assert.equal(await at('undo'), 'shape');
  h.assert.equal(await at('redo'), 'pattern');
  const was = JSON.stringify(await get(page));
  await page.click('#gst-rand'); await page.waitForTimeout(300);
  h.assert(JSON.stringify(await get(page)) !== was, 'Shuffle makes a new one');
  await page.click('#pst-undo'); await page.waitForTimeout(250);
  h.assert.equal(JSON.stringify(await get(page)), was, 'Undo brings the last one back');
  await page.click('#pst-fav');
  await page.waitForFunction(() => /Saved/.test(document.getElementById('pst-fav').textContent));
  await page.goto(base + STUDIO, { waitUntil: 'load' }); await ready(page);
  h.assert.equal((await page.evaluate(() => LEPatternStudio.saved())).length, 1, 'the saved pattern is there after a reload');
  h.assert.equal((await get(page)).id, 'gingham', 'and the last pattern is on the page');
  h.assert.noErrors(page);
};

cases['downloads: a PNG tile, an SVG tile, the picture at its size, the CSS, and no background leaves the page clear'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h, 'desktop', { acceptDownloads: true }, '?pattern=gingham');
  const get1 = async (kind) => { await page.click('#pst-dl'); return download(page, () => page.click('[data-out="' + kind + '"]')); };
  const tile = await get1('tile-png'); h.assert(/\.png$/.test(tile.name) && pngSize(tile.buf)[0] === 1024, tile.name + ' ' + pngSize(tile.buf));
  const svg = await get1('tile-svg'); h.assert(/\.svg$/.test(svg.name) && /^<svg[^>]+viewBox/.test(svg.buf.toString()) && !/<script/.test(svg.buf.toString()), svg.name);
  const pic = await get1('picture'); h.assert.equal(pngSize(pic.buf).join(), '1080,1080', pic.name);
  h.assert(/background-image:\s*url\("data:image\/svg\+xml/.test(await page.evaluate(() => LEPatternStudio.css())), 'the CSS holds the tile');
  await page.click('#pst-clear'); await page.waitForTimeout(200);
  const clear = await page.evaluate(async () => { const im = await createImageBitmap(await LEPatternStudio.png()), c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] === 0) n++; return n / (d.length / 4); });
  h.assert(clear > 0.1, 'No background leaves see-through paper: ' + clear);
  h.assert.noErrors(page);
};

cases['the studio search: everyday words and the names of the patterns; a search with nothing offers the icons'] = async ({ browser, base, h }) => {
  const page = await openStudio(browser, base, h);
  const find = (t) => page.evaluate((x) => LEPatternStudio.search(x), t);
  for (const [t, id] of [['stripes', 'stripes'], ['polka dots', 'polka'], ['tartan', 'gingham'], ['honeycomb', 'hex'], ['leopard', 'leopard-spots'], ['bauhaus', 'bauhaus-blue'], ['animal print', 'leopard-spots']]) h.assert((await find(t)).includes(id), t + ' finds ' + id + ': ' + (await find(t)).slice(0, 6));
  h.assert((await find('christmas')).includes('g-xmas-eve'), 'icon patterns too');
  h.assert.equal((await find('zzqq')).length, 0);
  h.assert(await page.isVisible('#pst-empty'), 'a kind word when nothing matches');
};

cases['links: ?pattern= opens any kind, a wrong one the first look, ?q= fills the search'] = async ({ browser, base, h }) => {
  for (const [q, want] of [['houndstooth', 'houndstooth'], ['ripples', 'ripples'], ['g-xmas-eve', 'g-xmas-eve'], ['%22%3E%3Cimg%20src=x%3E', 'bauhaus-blue']]) {
    const page = await openStudio(browser, base, h, 'desktop', null, '?pattern=' + q);
    h.assert.equal((await state(page)).pick, want, q); h.assert.noErrors(page); await page.context().close();
  }
  const page = await openStudio(browser, base, h, 'desktop', null, '?q=stripes');
  h.assert.equal(await page.inputValue('#pst-q'), 'stripes');
  h.assert((await page.$$eval('#pst-list .gst-pick', (b) => b.map((x) => x.dataset.key))).includes('stripes'));
};

cases['Add to design: each kind becomes a new design, as a background the Design Studio can edit'] = async ({ browser, base, h }) => {
  const open = async (id) => {
    const page = await openStudio(browser, base, h, 'desktop', null, '?pattern=' + id);
    await page.click('#gst-add');
    await page.waitForURL(/studio\/\?tool=pattern-maker/);
    let d; for (let i = 0; i < 60; i++) { await page.waitForTimeout(500); d = await h.doc(page).catch(() => null); if (d && (d.layers.length || (d.background && d.background.spec))) break; } h.assert.noErrors(page); await page.context().close(); return JSON.stringify(d);
  };
  const [geo, tile, icons] = await Promise.all(['gingham', 'coral', 'g-moonlight'].map(open));
  h.assert(/"gingham"/.test(geo), 'a geometric pattern stays a pattern');
  h.assert(/<svg/.test(tile), 'a tile pattern is a vector layer');
  h.assert(/"motif/.test(icons), 'an icon pattern keeps its icons');
};

cases['phone, light and dark, 390x844 and 320x568: picture, tabs and footer fit; targets are 44 px; nothing sideways'] = async ({ browser, base, h }) => {
  await Promise.all([[390, 844, 'light'], [320, 568, 'dark']].map(async ([w, hh, theme]) => {
    const page = await openStudio(browser, base, h, 'phone', { viewport: { width: w, height: hh }, colorScheme: theme });
    if (theme === 'dark') await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    for (const t of ['patterns', 'icons', 'colours', 'adjust', 'more']) {
      await page.evaluate((x) => LEPatternStudio.tab(x), t); await page.waitForTimeout(350);
      const r = await page.evaluate(() => {
        const vis = (e) => { const b = e.getBoundingClientRect(); return b.width && b.height && b.bottom > 0 && b.top < innerHeight; };
        return { wide: document.documentElement.scrollWidth > innerWidth, foot: document.querySelector('.pst-foot').getBoundingClientRect().bottom <= innerHeight + 1, add: vis(document.getElementById('gst-add')) || vis(document.getElementById('pst-add-head')), art: document.getElementById('pst-art').getBoundingClientRect().height,
          small: [...document.querySelectorAll('.pst-foot button, #pst [role="tab"]')].filter((e) => vis(e) && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent), field: [...document.querySelectorAll('#pst input[type="search"], #pst input[type="text"], #pst select')].filter((e) => vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id) };
      });
      h.assert(!r.wide && r.foot && r.add && r.art > 60 && !r.small.length && !r.field.length, w + ' ' + theme + ' ' + t + ': ' + JSON.stringify(r));
    }
    h.assert.noErrors(page);
  }));
};

cases['New arrangement: changes every pattern it is offered for, in the studio and on the page, and is not offered where nothing can move'] = async ({ browser, base, h }) => {
  const still = ['ripples', 'three-stones', 'sand-lattice', 'moire-rings'];
  const page = await openStudio(browser, base, h, 'desktop', null, '?pattern=bauhaus-blue', false);
  const quickPage = await quick(browser, base, h);
  for (const x of T.shapes) {
    const r = await page.evaluate((id) => { const T = LE.patternTiles, s = T.shapeSpec(id), before = T.tile(s).svg; if (!T.canArrange(s)) return 'none'; const n = T.arrange(s); return n && T.tile(n).svg !== before && T.arrange(n) && T.tile(T.arrange(n)).svg !== T.tile(n).svg ? 'moves' : 'dead'; }, x.id);
    h.assert.equal(r, still.includes(x.id) ? 'none' : 'moves', x.id);
  }
  /* The buttons themselves: Pill rows (colours in turn) used to do nothing. */
  for (const id of ['pill-rows', 'cool-blooms', 'ripples']) {
    await page.goto(base + STUDIO + '?pattern=' + id); await ready(page, false);
    const shown = await page.evaluate(() => { const b = document.getElementById('pst-arrange'); return !!b && b.getClientRects().length > 0; });
    h.assert.equal(shown, id !== 'ripples', id + ' in the studio');
    if (shown) {
      const a = await page.evaluate(() => LE.patternTiles.tile(LEPatternStudio.get()).svg);
      await page.evaluate(() => document.getElementById('pst-arrange').click());
      h.assert(a !== await page.evaluate(() => LE.patternTiles.tile(LEPatternStudio.get()).svg), id + ' changes in the studio');
      h.assert.equal((await get(page)).p.colour, 'shuffle', id + ': its colours are shuffled');
    }
    await quickPage.evaluate((i) => document.querySelector('[data-tp-presets] [data-id="' + i + '"]').click(), id);
    const now = () => quickPage.evaluate(() => LE.patternTiles.tile(LEPatternPage.spec()).svg);
    h.assert.equal(await quickPage.evaluate(() => document.querySelector('[data-tp-arrange]').hidden), id === 'ripples', id + ' on the page');
    if (id !== 'ripples') { const a = await now(); await quickPage.evaluate(() => document.querySelector('[data-tp-arrange]').click()); h.assert(a !== await now(), id + ' changes on the page'); }
  }
  h.assert.noErrors(page); h.assert.noErrors(quickPage);
};

cases['the page: hero, quick maker with Bauhaus blue first, picture tiles, and what it links to'] = async ({ browser, base, h }) => {
  const page = await quick(browser, base, h);
  await drawn(page, '.tw-pat .tw-canvas');
  const r = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent.trim(), name: document.querySelector('[data-tp-name]').textContent, n: document.querySelectorAll('[data-tp-presets] .tw-preset').length, icons: [...document.querySelectorAll('[data-tp-icons] a')].map((a) => a.getAttribute('href')), studio: [...document.querySelectorAll('a')].filter((a) => /Open the pattern studio/.test(a.textContent)).length, privacy: document.body.textContent.includes('Works offline. Your bills, IDs, and photos never leave your device.') }));
  h.assert(/seamless pattern/.test(r.h1) && r.name === 'Bauhaus blue' && r.n === 52 && r.studio >= 1 && r.privacy, JSON.stringify(r));
  h.assert(r.icons.length === 5 && r.icons.every((x) => /^studio\/\?pattern=g-/.test(x)), 'icon patterns open in the studio');
  const sets = JSON.parse(read('assets/data/pattern-sets.json')).gallery.map((g) => g.id);
  h.assert(r.icons.every((x) => sets.includes(x.split('=')[1])), 'and each exists');
  h.assert(/"@type":"FAQPage"/.test(read('pattern-maker/index.html')) && !/—/.test(read('assets/js/le-tool-pattern.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'FAQ data, no em dash');
  h.assert.noErrors(page);
};

cases['the quick maker: colours, size, arrangement, downloads; the full studio opens with the same pattern'] = async ({ browser, base, h }) => {
  const page = await quick(browser, base, h, 'desktop', { acceptDownloads: true });
  await page.click('.tw-pat [data-id="gingham"]');
  h.assert(await page.isHidden('[data-tp-arrange]'), 'a geometric pattern has no arrangement to change');
  await page.locator('.tp-set', { hasText: 'Navy' }).click();
  h.assert.equal((await page.evaluate(() => LEPatternPage.spec())).fg, '#1F3A5F');
  await page.evaluate(() => { const r = document.querySelector('[data-tp-scale]'); r.value = 150; r.dispatchEvent(new Event('input', { bubbles: true })); });
  h.assert.equal(await page.textContent('[data-tp-scale-o]'), '150%');
  const tile = await download(page, () => page.click('[data-tp-tile]')); h.assert(tile.name === 'pattern-gingham-tile.png' && pngSize(tile.buf)[0] === 1024, tile.name);
  const svg = await download(page, () => page.click('[data-tp-svg]')); h.assert(/<svg/.test(svg.buf.toString()), svg.name);
  await page.selectOption('[data-tp-size]', '1');
  const pic = await download(page, () => page.click('[data-tp-png]')); h.assert.equal(pngSize(pic.buf).join(), '1920,1080');
  const spec = await page.evaluate(() => LEPatternPage.spec());
  await page.click('[data-gs-full]'); await page.waitForURL(/pattern-maker\/studio\/\?from=maker/); await ready(page, false);
  const got = await get(page);
  h.assert(got.id === 'gingham' && got.fg === spec.fg && got.scale === spec.scale, JSON.stringify(got));
  h.assert.equal((await page.evaluate(() => LEPatternStudio.size())).join(), '1920,1080');
  h.assert.noErrors(page);
};

cases['the quick maker on phones: four tabs, three downloads that fit at 390 and 320 px; Open in Design Studio carries it over'] = async ({ browser, base, h }) => {
  for (const w of [320, 390]) {
    const page = await quick(browser, base, h, 'phone', { viewport: { width: w, height: 780 } });
    const r = await page.evaluate(() => { const d = document.querySelector('.tw-pat .gs-dock').getBoundingClientRect(); return { tabs: document.querySelectorAll('.tw-pat .gs-tab').length, over: [...document.querySelectorAll('.tw-pat .gs-dock .btn')].filter((b) => b.getBoundingClientRect().right > d.right - 10 || b.getBoundingClientRect().height < 44).map((b) => b.textContent), wide: document.documentElement.scrollWidth > innerWidth }; });
    h.assert(r.tabs === 4 && !r.over.length && !r.wide, w + ': ' + JSON.stringify(r));
    if (w === 390) {
      await page.click('.tw-pat [data-id="leaf-weave"]'); await page.click('#gs-tab-out'); await page.click('[data-tw-studio]');
      await page.waitForURL(/studio\/\?tool=pattern-maker/);
      await page.waitForFunction(() => window.LEStudio && LEStudio.scene && LEStudio.scene.layers().length === 1, null, { timeout: 30000 });
    }
    h.assert.noErrors(page); await page.context().close();
  }
};

/* ---------- Search ---------- */
const DATA = JSON.parse(read('assets/data/apps.json'));
cases['search index: "pattern" and its kin lead to the maker and the studio; each pattern type is found by name'] = async ({ h }) => {
  const ix = F.index(DATA), run = (q) => F.search(ix, q, { limit: 12 }), hrefs = (q) => run(q).items.map((e) => e.href);
  for (const q of ['pattern', 'patterns', 'pattern maker', 'pattern generator', 'seamless pattern', 'repeating pattern', 'make a pattern', 'paterns', 'wrapping paper']) {
    h.assert.equal(hrefs(q).slice(0, 2).join(), 'pattern-maker/,pattern-maker/studio/', q + ' -> ' + hrefs(q).slice(0, 4));
    h.assert(run(q).pins.some((p) => p.id === 'pattern'), q + ' has the shortcut');
  }
  const P = 'pattern-maker/studio/?pattern=';
  for (const [q, id] of Object.entries({ stripes: 'stripes', 'polka dots': 'polka', polka: 'polka', polkadot: 'polka', gingham: 'gingham', tartan: 'gingham', plaid: 'gingham', chevron: 'chevron', houndstooth: 'houndstooth', honeycomb: 'hex', checkerboard: 'checker', coral: 'coral', leopard: 'leopard-spots', 'leopard print': 'leopard-spots', hearts: 'hearts' })) h.assert.equal(hrefs(q)[0], P + id, q + ' -> ' + hrefs(q).slice(0, 4));
  for (const q of ['polka dots', 'stripes', 'gingham', 'tartan']) h.assert(run(q).pins.some((p) => p.href === 'pattern-maker/'), q + ' offers the maker');
  /* every pattern of the studio has a row, and its own name finds it */
  const ids = T.geo.map((g) => g.id).concat(T.shapes.map((s) => s.id), JSON.parse(read('assets/data/pattern-sets.json')).gallery.map((g) => g.id));
  h.assert.equal(DATA.patterns.map((r) => r[1]).join(), ids.map((i) => P + i).join(), 'rebuild with node scripts/build-apps.js');
  DATA.patterns.forEach((r) => { h.assert(hrefs(r[0]).includes(r[1]), r[0] + ' -> ' + hrefs(r[0]).slice(0, 4)); if (r[4]) h.assert(fs.existsSync(path.join(ROOT, r[4])), r[4]); });
  /* and nobody else's search is taken over */
  for (const [q, first] of [['christmas card', 'greeting-card-maker/'], ['gradient', 'gradient-maker/'], ['shapes', 'svg-shape-generator/studio/'], ['background', 'background-remover/'], ['photo frame', null], ['wedding', 'studio/?make=weddingsuite']]) {
    const r = run(q); if (first) h.assert.equal(r.items[0].href, first, q); h.assert(!r.pins.some((p) => p.id === 'pattern') && !/^pattern-maker\/studio\/\?/.test(r.items[0].href), q + ' stays as it was');
  }
};

cases['header search on the home page: "polka dots" and "pattern" show the maker, the studio and the pattern'] = async ({ browser, base, h }) => {
  for (const vp of ['desktop', 'phone']) {
    const page = await h.open(browser, base, '/', vp);
    await page.locator('[data-le-search], [data-search], .search-btn, button:has-text("Search")').filter({ visible: true }).first().click();
    const box = page.locator('dialog[open] input').first(); await box.waitFor();
    const links = async (q) => { await box.fill(q); await page.waitForFunction(() => document.querySelector('dialog[open] .sx-body a[href*="pattern-maker"]')); return page.$$eval('dialog[open] .sx-body a', (a) => a.map((x) => x.getAttribute('href').replace(/^(\.\.\/|\.\/|\/)+/, ''))); };
    const a = await links('pattern'); h.assert(a.includes('pattern-maker/') && a.includes('pattern-maker/studio/'), vp + ' pattern: ' + a.slice(0, 5));
    const b = await links('polka dots'); h.assert(b.slice(0, 2).includes('pattern-maker/') && b.slice(0, 2).includes('pattern-maker/studio/?pattern=polka'), vp + ' polka dots: ' + b.slice(0, 5));
    h.assert.noErrors(page); await page.context().close();
  }
};

cases['inside the Design Studio: "gingham" offers the maker and that pattern; the shortcut opens the pattern maker, or the Pattern studio when no design is open'] = async ({ browser, base, h }) => {
  const ask = async (page) => {
    await page.keyboard.press('Control+k');
    const box = page.locator('.le-qs [role="combobox"]'); await box.waitFor({ timeout: 20000 }); await box.fill('gingham');
    await page.waitForFunction(() => document.querySelector('[data-k="pin:pattern"]') && document.querySelector('[data-k="p:pattern-maker/studio/?pattern=gingham"]'), null, { timeout: 20000 });
    await page.click('[data-k="pin:pattern"]');
  };
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LEStudio && LEStudio.scene && window.LE && LE.modules); await h.settle(page);
  await page.evaluate(() => { LEStudio.newDesign(1080, 1080, 'Test'); LEStudio.scene.select([]); if (document.activeElement) document.activeElement.blur(); });
  await ask(page);
  await page.waitForSelector('#sx-modal .sxpm', { timeout: 20000 });
  h.assert(!/pattern-maker\/studio/.test(page.url()), 'it stays in the design');
  h.assert.noErrors(page); await page.context().close();
  const start = await h.open(browser, base, '/studio/', 'desktop');
  await start.waitForFunction(() => window.LEStudio && LEStudio.openTool);
  await ask(start); await start.waitForURL(/\/pattern-maker\/studio\/$/); await ready(start, false);
  h.assert.noErrors(start);
};

cases['listed: Apps menu, sitemap list, llms.txt, home, tools and photo pages; offline files'] = async ({ h }) => {
  const design = DATA.cats.find((c) => c.id === 'design').items.map((t) => t[1]);
  h.assert(design.includes('pattern-maker/') && design.includes('pattern-maker/studio/'), 'both sit under Design in the Apps menu');
  const build = read('scripts/build.js');
  h.assert(/for \(const sub of \[[^\]]*'pattern-maker\/studio\/'/.test(build) && /\$\{SITE\}pattern-maker\/studio\//.test(build), 'sitemap and llms.txt');
  for (const f of ['index.html', 'tools/index.html', 'photo/index.html', 'gradient-maker/index.html']) h.assert(/href="(\.\.\/)?pattern-maker\/"/.test(read(f)), f + ' links the page');
  h.assert(/\['Pattern maker', 'pattern-maker\/'/.test(read('assets/js/app.js')), 'the header search knows it before the index loads');
  const pre = require('../scripts/build.js').precacheList();
  const html = read('pattern-maker/studio/index.html');
  const needs = ['./pattern-maker/studio/'].concat([...html.matchAll(/(?:src|href)="\.\.\/\.\.\/(assets\/(?:js|css)\/[^"]+)"/g)].map((m) => './' + m[1]), ['./assets/js/le-pattern-maker.js', './assets/js/le-studio-patterns.js', './assets/data/pattern-sets.json']);
  h.assert.equal(needs.filter((u) => !pre.includes(u)).join(), '', 'files missing offline');
  h.assert(/rel="canonical" href="https:\/\/justedit\.io\/pattern-maker\/studio\/"/.test(html) && /viewport-fit=cover/.test(html) && !/—/.test(html), 'canonical, safe areas, no em dash');
};

module.exports = cases;
