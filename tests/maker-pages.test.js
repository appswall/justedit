/* The pages of the makers and the business documents (scripts/build-maker-pages.js, docs/SITE.md "Maker pages"). */
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib/harness');
const MP = require('../scripts/build-maker-pages.js');
const L = require('../scripts/maker-list.js');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data/site.json'), 'utf8'));
const entry = (id) => site.entries.find((e) => e.id === id);
const html = (id) => fs.readFileSync(path.join(ROOT, entry(id).url, 'index.html'), 'utf8');
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, MP.PICS, 'index.json'), 'utf8'));
const HEAVY = /le-(engine|makers|objects|fonts|assets|docs-core|docs-render)\.js/;
const drawn = (page) => page.waitForFunction(() => /Here it is/.test(document.querySelector('[data-mp-say]').textContent), null, { timeout: 60000 });

const cases = {};

cases['maker pages: the pictures match the makers (node scripts/maker-page-pics.js --only=<set>)'] = async ({ h }) => {
  const sets = MP.sets(), behind = Object.keys(sets).filter((k) => !INDEX[k] || INDEX[k].src !== sets[k].src || !INDEX[k].steps || sets[k].styles.some((s) => !fs.existsSync(path.join(ROOT, MP.PICS, k, s.id + '.webp'))));
  h.assert(!behind.length, 'drawn before their maker changed: ' + behind.join(','));
};

cases['maker pages: every page shows its real designs, links each to the maker, and keeps its words'] = async ({ h }) => {
  for (const id of MP.ids()) {
    const e = entry(id), t = html(id), cfg = MP.PAGES[id], wall = t.slice(t.indexOf('id="mp-grid"'), t.indexOf('</ul>', t.indexOf('id="mp-grid"')));
    const cards = [...wall.matchAll(/<a class="mp-card" href="\.\.\/([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    h.assert(cards.length >= 4 && new Set(cards).size === cards.length, id + ': a wall of designs, each once');
    if (cfg.make && cfg.make.length === 1) h.assert.equal(cards.length, L.maker(cfg.make[0]).styles.length, id + ': all of the maker’s styles');
    for (const c of cards) {
      const q = new URLSearchParams(c.split('?')[1]);
      const ok = cfg.make ? L.maker(q.get('make')).styles.some((s) => s.id === q.get('style')) : L.documents().designs(q.get('kind'), cfg.country).some((s) => s.id === q.get('design'));
      h.assert(ok, id + ': ' + c + ' names a real design');
    }
    for (const m of t.matchAll(/src="\.\.\/(assets\/(?:photos\/pages|img)\/makers\/[^"?]+)/g)) h.assert(fs.existsSync(path.join(ROOT, m[1])), id + ': ' + m[1] + ' exists');
    h.assert(![...t.matchAll(/<img [^>]*makers\/[^>]*>/g)].some((m) => !/width="\d+" height="\d+"/.test(m[0])), id + ': every design has its size');
    e.faq.forEach(([q]) => h.assert(t.includes('<summary>' + q.replace(/&/g, '&amp;')), id + ': keeps the question ' + q));
    ['"@type":"HowTo"', '"@type":"FAQPage"', '"@type":"BreadcrumbList"', 'class="pg-answer"', 'id="pg-does-title"', 'id="pg-rel-title"'].forEach((x) => h.assert(t.includes(x), id + ': keeps ' + x));
    h.assert.equal((t.slice(t.indexOf('<section class="pg-hero'), t.indexOf('class="pg-answer"')).match(/btn-gold/g) || []).length, 1, id + ': one filled button in the hero');
    h.assert(!t.slice(t.indexOf('<main'), t.indexOf('</main>')).includes('\u2014'), id + ': no em dash');
  }
};

cases['maker pages: the name is drawn by the maker, only when asked, and goes along without touching the address'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/business-card-maker/', 'desktop'), got = [];
  h.assert(!(await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name))).some((u) => HEAVY.test(u)), 'nothing of the maker before first use');
  page.on('request', (r) => got.push(r.url()));
  await page.fill('#mp-name', 'Ada Lovelace');
  await drawn(page);
  h.assert(got.some((u) => /le-makers\.js/.test(u)), 'the real maker draws');
  h.assert.equal(await page.locator('.mp-slot.is-in canvas').count(), 3, 'three designs with the name');
  await page.click('[data-mp-next]');
  await page.waitForFunction(() => document.querySelectorAll('.mp-slot.is-in canvas').length === 3);
  await page.click('[data-mp-all]');
  await page.click('.mp-card[href$="style=swiss"]');
  await page.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form(), null, { timeout: 60000 });
  const f = await page.evaluate(() => { const f = window.LEStudioMakers.form(); return { style: f.style, name: f.values.name, url: location.href }; });
  h.assert.equal(f.style, 'swiss', 'the maker opens with the design chosen');
  h.assert.equal(f.name, 'Ada Lovelace', 'and with the name');
  h.assert(!/Ada|Lovelace/.test(f.url) && !got.some((u) => /Ada|Lovelace/.test(u)), 'the name is in no address');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['maker pages: an invoice is drawn with the business name'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/invoice-maker/', 'phone');
  await page.fill('#mp-name', 'Copper Kettle');
  await drawn(page);
  h.assert.equal(await page.locator('.mp-slot.is-in canvas').count(), 3, 'three designs with the name');
  await page.evaluate(() => { document.addEventListener('click', (e) => e.preventDefault()); });
  await page.click('.mp-slot-use');
  h.assert.equal(await page.evaluate(() => sessionStorage.getItem('le-docs-name')), 'Copper Kettle', 'the name waits for the document maker');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['maker pages: on a phone the headline and the main button come before the moving wall, in the first screen'] = async ({ browser, base, h }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  for (const id of ['invoice-maker', 'business-card-maker', 'menu-maker']) {
    await page.goto(base.replace(/\/$/, '') + '/' + id + '/', { waitUntil: 'load' });
    const r = await page.evaluate(() => { const q = (s) => document.querySelector('.mp-hero ' + s).getBoundingClientRect(); return { h1: q('h1').top, btn: q('.btn-gold').bottom, vh: innerHeight }; });
    h.assert(r.h1 < 160 && r.btn <= r.vh, id + ': ' + JSON.stringify(r));
  }
  await ctx.close();
};

cases['maker pages: filters, Pause, sizes and still pages'] = async ({ browser, base, h }) => {
  for (const size of [[280, 653], [360, 740], [740, 360], [1366, 768]]) for (const url of ['/business-card-maker/', '/ticket-maker/', '/quotation-format/']) {
    const page = await h.open(browser, base, url, 'phone', { viewport: { width: size[0], height: size[1] } }), at = url + ' ' + size.join('x');
    const r = await page.evaluate(() => {
      const small = [...document.querySelectorAll('.mp-chip, .mp-pause, .mp-slot-use, .mp-form .btn, .mp-more .btn')].filter((b) => b.offsetWidth && (b.offsetHeight < 44 || b.offsetWidth < 44)).map((b) => b.textContent);
      return { over: document.documentElement.scrollWidth - innerWidth, small, font: parseFloat(getComputedStyle(document.getElementById('mp-name')).fontSize), seen: document.querySelector('.mp-stage').getBoundingClientRect().top < innerHeight - 60 };
    });
    h.assert(r.over <= 0, at + ': no sideways scroll (' + r.over + ')');
    h.assert(!r.small.length, at + ': 44 px targets: ' + r.small.join(', '));
    h.assert(r.font >= 16, at + ': 16 px input');
    if (size[0] > 280) h.assert(r.seen, at + ': real designs in the first screen');
    await page.context().close();
  }
  const page = await h.open(browser, base, '/business-card-maker/', 'desktop');
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#mp-grid > li')].filter((li) => li.offsetWidth).length);
  h.assert.equal(await shown(), 12, 'twelve first');
  await page.click('.mp-chip[data-tag="dark"]');
  h.assert.equal(await shown(), await page.locator('#mp-grid > li[data-t~="dark"]').count(), 'the filter shows its designs');
  await page.click('.mp-chip[data-tag=""]');
  h.assert.equal(await shown(), 12, 'and back');
  const name = () => page.evaluate(() => getComputedStyle(document.querySelector('.mp-run')).animationName);
  h.assert.equal(await name(), 'mp-y', 'the designs drift');
  await page.click('[data-mp-pause]');
  h.assert.equal(await name(), 'none', 'Pause stops them');
  await page.context().close();
  const still = await h.open(browser, base, '/business-card-maker/', 'desktop', { reducedMotion: 'reduce' });
  h.assert.equal(await still.evaluate(() => getComputedStyle(document.querySelector('.mp-run')).animationName), 'none', 'reduced motion: nothing moves');
  await still.context().close();
};

const DOC = '/pdf-studio/?panel=documents&kind=invoice&country=US';
const docOpen = (page) => page.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state() && PS.docs3.state().last, null, { timeout: 60000 });
const docNow = (page) => page.evaluate(() => { const s = PS.docs3.state(); return { id: s.doc.id, design: s.doc.design, name: s.doc.seller.name, notes: s.doc.notes, source: s.source, url: location.href }; });
/* Types the notes as a person does, and waits until this device has them. */
async function typeNotes(page, words) {
  await page.evaluate(() => PS.docs3.setMode('full'));
  const box = page.locator('.pdm-field', { has: page.getByText('Notes', { exact: true }) }).locator('textarea').first();
  await box.waitFor({ state: 'attached' });
  await box.evaluate((el) => { for (let f = el; f; f = f.parentElement) if (f.tagName === 'DETAILS') f.open = true; });
  await box.fill(words);
  await page.waitForFunction((w) => LE.docs.store.drafts().some((x) => x.notes === w), words, { timeout: 15000 });
}

cases['maker pages: a document link opens its design with the typed name, and a reload never hides what was typed'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, DOC, 'desktop');
  await docOpen(page);
  await typeNotes(page, 'The older draft');
  const older = await docNow(page);
  await page.goto(base + '/invoice-maker/');
  await page.fill('#mp-name', 'Copper Kettle');
  await drawn(page);
  const design = new URL(await page.locator('.mp-card').nth(3).evaluate((a) => a.href)).searchParams.get('design');
  await page.locator('.mp-card').nth(3).click();
  await docOpen(page);
  await page.waitForFunction((g) => PS.docs3.state().doc.design === g, design, { timeout: 20000 });
  let now = await docNow(page);
  h.assert.equal(now.name, 'Copper Kettle', 'the typed name');
  h.assert(now.id !== older.id, 'a new document');
  h.assert(!/design=|Copper|Kettle/.test(now.url) && /panel=documents/.test(now.url) && /kind=invoice/.test(now.url), 'the design has left the address, the rest stays: ' + now.url);
  h.assert(await page.evaluate((id) => (LE.docs.store.draft(id) || {}).notes === 'The older draft', older.id), 'the older draft is still there');
  /* nothing typed yet: the same fresh document, not the older draft */
  await page.reload(); await docOpen(page);
  await page.waitForFunction((g) => PS.docs3.state().doc.design === g, design, { timeout: 20000 });
  h.assert.equal((await docNow(page)).name, 'Copper Kettle', 'reloaded before typing: the design and the name again');
  await typeNotes(page, 'My own words');
  const mine = await docNow(page);
  await page.reload(); await docOpen(page);
  now = await docNow(page);
  h.assert.equal(now.id, mine.id, 'reloaded after typing: the person’s own document');
  h.assert(now.notes === 'My own words' && now.design === design && now.name === 'Copper Kettle', 'as it was left: ' + JSON.stringify(now));
  /* Back goes to the page in one step; Forward brings the document back */
  await page.goBack(); await page.waitForURL(/invoice-maker/);
  await page.goForward(); await docOpen(page);
  h.assert.equal((await docNow(page)).id, mine.id, 'Back, then Forward: the same document');
  h.assert(await page.evaluate((id) => !!LE.docs.store.draft(id), older.id), 'and the older draft is still there');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['maker pages: a design opened in a new tab (Ctrl click) carries the typed name, never in the address'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/invoice-maker/', 'desktop'), got = [];
  page.context().on('request', (r) => got.push(r.url()));
  await page.fill('#mp-name', 'Copper Kettle');
  await drawn(page);
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.locator('.mp-slot-use').first().click({ modifiers: ['Control'] })]);
  await tab.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state() && PS.docs3.state().doc, null, { timeout: 60000 });
  await tab.waitForFunction(() => PS.docs3.state().doc.seller.name === 'Copper Kettle', null, { timeout: 20000 });
  h.assert(!got.concat(tab.url()).some((u) => /Copper|Kettle/.test(u)), 'the name is in no address');
  h.assert.equal(await tab.evaluate(() => localStorage.getItem('le-docs-name')), null, 'and does not stay behind');
  await page.context().close();
};

cases['maker pages: the typed name comes before the saved profile in this visit, and the profile is not changed'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/business-card-maker/', 'desktop');
  await page.evaluate(() => new Promise((ok) => { const s = document.createElement('script'); s.src = '../assets/js/le-profile.js'; s.onload = ok; document.head.appendChild(s); }));
  await page.evaluate(() => LE.profile.set({ person: 'Saved Person', name: 'Saved Studio' }));
  const saved = () => page.evaluate(() => { const p = LE.profile.get(); return p.person + '|' + p.name; });
  const form = async (p) => { await p.waitForFunction(() => window.LEStudioMakers && window.LEStudioMakers.form(), null, { timeout: 60000 }); return p.evaluate(() => LEStudioMakers.form().values.name); };
  await page.reload();
  await page.focus('#mp-name');
  await page.waitForFunction(() => document.getElementById('mp-name').value === 'Saved Person', null, { timeout: 30000 });
  await page.fill('#mp-name', 'Ada Lovelace');
  await drawn(page);
  await page.click('.mp-card');
  h.assert.equal(await form(page), 'Ada Lovelace', 'the typed name wins');
  h.assert.equal(await saved(), 'Saved Person|Saved Studio', 'the profile is as it was');
  const later = await page.context().newPage();   /* another visit: no sessionStorage */
  await later.goto(base + '/studio/?make=businesscard');
  h.assert.equal(await form(later), 'Saved Person', 'in a later visit the profile fills the form again');
  h.assert.noErrors(page);
  await page.context().close();
};

cases['maker pages: a menu is drawn once, without looking through every font for each line'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/menu-maker/', 'desktop');
  await page.evaluate(() => { window.__svg = 0; const o = URL.createObjectURL; URL.createObjectURL = function (b) { if (/svg/.test(b.type)) window.__svg++; return o.call(URL, b); }; });
  await page.focus('#mp-name');
  await page.waitForFunction(() => window.LE && LE.makers && LE.fonts, null, { timeout: 30000 });
  await page.evaluate(() => { window.__lists = 0; const o = LE.fonts.list; LE.fonts.list = function () { window.__lists++; return o.apply(this, arguments); }; });
  await page.fill('#mp-name', 'Copper Kettle');
  await drawn(page);
  const n = await page.evaluate(() => [window.__svg, window.__lists]);
  h.assert(n[0] < 200, 'graphics drawn once each: ' + n[0]);   /* 109; 365 when they were drawn for a screen as well */
  h.assert(n[1] < 20, 'the font list was built ' + n[1] + ' times');
  await page.context().close();
};

module.exports = cases;
