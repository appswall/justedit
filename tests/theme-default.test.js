'use strict';
/* One theme rule on every page, error pages included: light unless the person chose Dark, or chose Auto (which follows the
   system). A dark system alone never turns a page dark. Checked at the first frame (the head snippet) and after app.js. */
const cases = {};

/* The pages that used to follow the system (404, offline, about, licences, terms, fonts) plus one of each other kind. */
const PAGES = ['/404.html', '/offline.html', '/about/', '/licenses/', '/terms/', '/fonts/', '/', '/tools/', '/merge-pdf/', '/collage-maker/', '/studio/', '/pdf-studio/', '/help/', '/help/collage-maker/'];

async function themeAt(browser, base, url, stored) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', colorScheme: 'dark' });
  await ctx.addInitScript((t) => {
    try { if (t) localStorage.setItem('le-theme', t); } catch (e) {}
    /* The theme the page has when <body> first exists: what the person sees on the first frame. */
    new MutationObserver((l, o) => { if (document.body) { window.__firstTheme = document.documentElement.getAttribute('data-theme'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
  }, stored || '');
  const page = await ctx.newPage();
  await page.goto(base + url, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.classList.contains('le-ready') || window.LE, null, { timeout: 8000 }).catch(() => {});
  const r = await page.evaluate(() => ({ first: window.__firstTheme, now: document.documentElement.getAttribute('data-theme') }));
  await ctx.close();
  return r;
}

cases['every page opens light on a dark system when nothing was chosen'] = async ({ browser, base, h }) => {
  for (const url of PAGES) {
    const r = await themeAt(browser, base, url, '');
    h.assert.equal(r.now, 'light', url + ' is light by default on a dark system');
    h.assert(r.first === 'light' || r.first === null, url + ' is never dark on the first frame: ' + r.first);
  }
};

cases['a chosen Dark theme holds on every page, error pages included'] = async ({ browser, base, h }) => {
  for (const url of PAGES) {
    const r = await themeAt(browser, base, url, 'dark');
    h.assert.equal(r.now, 'dark', url + ' keeps the chosen dark theme');
  }
};

cases['Auto is a stored choice that follows the system on every page'] = async ({ browser, base, h }) => {
  for (const url of ['/404.html', '/', '/about/', '/studio/']) {
    const r = await themeAt(browser, base, url, 'auto');
    h.assert.equal(r.now, 'dark', url + ' follows the dark system under Auto');
  }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.LE && window.LE.appearance);
  h.assert.equal(await page.evaluate(() => window.LE.appearance.mode()), 'light', 'no choice reads as Light in the picker');
  await page.evaluate(() => window.LE.appearance.setMode('auto'));
  h.assert.equal(await page.evaluate(() => localStorage.getItem('le-theme')), 'auto', 'Auto is stored');
  await page.goto(base + '/404.html', { waitUntil: 'load' });
  h.assert.equal(await page.getAttribute('html', 'data-theme'), 'dark', 'Auto carries to the 404 page');
  await page.evaluate(() => window.LE.appearance.setMode('light'));
  await page.goto(base + '/offline.html', { waitUntil: 'load' });
  h.assert.equal(await page.getAttribute('html', 'data-theme'), 'light', 'Light carries to the offline page');
  await ctx.close();
};

cases['the browser bar has the colour of the page\'s bar from the first frame, and long pages end up fully laid out'] = async ({ browser, base, h }) => {
  for (const [url, mode] of [['/', 'light'], ['/', 'dark'], ['/pdf/', 'dark'], ['/studio/', 'light'], ['/studio/', 'dark']]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
    await ctx.addInitScript((m) => { try { localStorage.setItem('le-theme', m); } catch (e) {} }, mode);
    const page = await ctx.newPage();
    await page.goto(base + url, { waitUntil: 'load' });
    /* app.js knows the default theme's colours; they must stay the ones in le-skins.css */
    await page.waitForFunction(() => window.LE && LE.appearance && ![...document.querySelectorAll('section, footer')].some((e) => e.style.contentVisibility));
    const r = await page.evaluate(() => { const m = document.querySelector('meta[name="theme-color"]:not([media])'), css = getComputedStyle(document.documentElement).getPropertyValue(/\b(sx|ps)-body\b/.test(document.body.className) ? '--side' : '--bar-solid').trim(), M = new Promise((res) => { const seen = []; new MutationObserver(() => seen.push(m.content)).observe(m, { attributes: true }); LE.appearance.setMode(LE.appearance.mode()); setTimeout(() => res(seen), 300); }); return M.then((seen) => ({ now: m.content, css, seen })); });
    h.assert(r.now === r.css && r.seen.every((c) => c === r.css), url + ' ' + mode + ': ' + JSON.stringify(r));
    await ctx.close();
  }
};

module.exports = cases;
