/* The small text, color and code tools: every button says what it does in words, Copy answers "Copied" on itself, and no
   field on a phone is under 16px (a smaller one makes the browser zoom in when it is tapped). Also: plain words when a
   picture does not open. The QR page's quiet start is in qr.test.js. */
const cases = {};

/* Bring each page to the point where all its buttons are on the screen. */
const PAGES = {
  '/unit-converter/': null,
  '/case-converter/': async (page) => { await page.fill('#inp', 'maple street bakery'); },
  '/qr-code-generator/': async (page) => { await page.waitForSelector('.qr-preset'); },
  '/rotate-flip-image/': async (page, h) => { await page.setInputFiles('#tool input[type=file]', [h.PHOTO(0), h.PHOTO(1)]); await page.waitForSelector('.tl-card:not(.is-busy) [data-a="dl"]'); },
  '/password-generator/': async (page) => { await page.evaluate(() => Array.from(document.querySelectorAll('#tool button')).filter((b) => /^(Make|Generate)? ?(10|20)/.test(b.textContent.trim()))[0].click()); await page.waitForSelector('#bulk li button'); },
  '/hash-generator/': async (page) => { await page.locator('#tool textarea').first().fill('abc'); },
  '/color-converter/': null,
  '/color-picker/': async (page, h) => { await page.setInputFiles('input[type=file]', h.PHOTO(0)); await page.waitForSelector('[data-copy="hex"]', { state: 'visible' }); },
  '/base64-encoder/': null,
  '/text-diff/': async (page) => { const t = page.locator('#tool textarea'); await t.nth(0).fill('one\ntwo\nthree'); await t.nth(1).fill('one\n2\nthree'); await page.waitForSelector('#next'); },
  '/json-formatter/': async (page) => { await page.locator('#tool textarea').first().fill('{"a":1}'); },
  '/uuid-generator/': null,
  '/favicon-generator/': async (page) => { await page.waitForSelector('#sizes li button'); },
  '/lorem-ipsum-generator/': null,
  '/image-to-base64/': async (page, h) => { await page.setInputFiles('input[type=file]', h.PHOTO(0)); await page.waitForSelector('.b64-ta', { state: 'visible' }); }
};
const NOTEXT = () => Array.from(document.querySelectorAll('#tool button')).filter((b) => b.checkVisibility() && b.getBoundingClientRect().width && !b.matches('.qr-app [style*="background"], .qr-swatch, .qr-tile') && !/[\p{L}\p{N}]/u.test(b.innerText)).map((b) => b.id || b.getAttribute('aria-label') || b.className);
const SMALL = () => Array.from(document.querySelectorAll('#tool textarea, #tool select, #tool input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file])')).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => (e.id || e.className) + ' ' + getComputedStyle(e).fontSize);
const LOW = () => Array.from(document.querySelectorAll('#tool button')).filter((b) => b.checkVisibility() && b.getBoundingClientRect().height && b.getBoundingClientRect().height < 43.5).map((b) => (b.id || b.textContent.trim()) + ' ' + Math.round(b.getBoundingClientRect().height));

for (const url of Object.keys(PAGES)) {
  cases[url + ' on a phone: words on every button, no field under 16px, nothing sticks out'] = async ({ browser, base, h }) => {
    const page = await h.open(browser, base, url, 'small');
    if (PAGES[url]) await PAGES[url](page, h);
    await page.waitForTimeout(400);
    h.assert.equal((await page.evaluate(NOTEXT)).join(), '', 'buttons without words');
    h.assert.equal((await page.evaluate(SMALL)).join(), '', 'fields under 16px');
    h.assert.equal((await page.evaluate(LOW)).join(), '', 'buttons under 44px');
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    await page.setViewportSize({ width: 320, height: 640 });
    h.assert(await h.noOverflow(page), 'the page scrolls sideways');
    h.assert.noErrors(page);
  };
}

cases['Copy turns into Copied on the button itself, then back, and does not change its width'] = async ({ browser, base, h }) => {
  for (const [url, sel] of [['/unit-converter/', '#all button'], ['/hash-generator/', '#out button'], ['/color-converter/', '#out button'], ['/case-converter/', '#all button'], ['/password-generator/', '#bulk button'], ['/color-picker/', '[data-copy="hex"]']]) {
    const page = await h.open(browser, base, url, 'small', { permissions: ['clipboard-read', 'clipboard-write'] });
    if (PAGES[url]) await PAGES[url](page, h);
    const b = page.locator(sel).first(), wide = () => b.evaluate((e) => e.offsetWidth), w = await wide(); /* offsetWidth: the press effect scales the box */
    h.assert.equal((await b.innerText()).trim(), 'Copy', url);
    await b.click();
    await page.waitForFunction((s) => document.querySelector(s).textContent.trim() === 'Copied', sel, { timeout: 3000 });
    h.assert.equal(await wide(), w, url + ' the button keeps its width');
    await page.waitForFunction((s) => document.querySelector(s).textContent.trim() === 'Copy', sel, { timeout: 4000 });
    h.assert.noErrors(page);
    await page.context().close();
  }
};

cases['Copy does not say Copied when the browser refuses the clipboard'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/unit-converter/', 'small');
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await page.locator('#all button').first().click();
  await page.waitForTimeout(400);
  h.assert.equal((await page.locator('#all button').first().innerText()).trim(), 'Copy');
  h.assert(await page.evaluate(() => /Could not copy/.test(document.body.textContent)), 'and the message says so');
};

cases['the values stay readable at 320px: whole colors, a password on more than one letter a line, cards inside their frame'] = async ({ browser, base, h }) => {
  let page = await h.open(browser, base, '/color-picker/', 'small');
  await page.setViewportSize({ width: 320, height: 640 });
  await PAGES['/color-picker/'](page, h);
  const cut = await page.$$eval('.cp-val .input', (l) => l.map((e) => { e.value = e.id === 'hex' ? '#DDDDDD' : e.id === 'rgb' ? 'rgb(200, 200, 200)' : 'hsl(200, 100%, 100%)'; return e.scrollWidth > e.clientWidth + 1 ? e.id : ''; }).join(''));
  h.assert.equal(cut, '', 'cut off');
  await page.context().close();
  for (const [url, box] of [['/password-generator/', '#out'], ['/uuid-generator/', '#one'], ['/lorem-ipsum-generator/', '#out']]) {
    page = await h.open(browser, base, url, 'small');
    await page.setViewportSize({ width: 320, height: 640 });
    const w = (await page.locator(box).boundingBox()).width;
    h.assert(w > 200, url + ' ' + w);
    await page.context().close();
  }
  for (const [url, list] of [['/unit-converter/', '#all'], ['/color-converter/', '#out']]) {
    page = await h.open(browser, base, url, 'small');
    await page.setViewportSize({ width: 320, height: 640 });
    h.assert(await page.$eval(list, (u) => Array.from(u.querySelectorAll('button')).every((b) => b.getBoundingClientRect().right <= u.getBoundingClientRect().right + 0.5)), url + ' buttons inside the list');
    await page.context().close();
  }
};

cases['a HEIC photo that will not open says why, and never that this browser cannot'] = async ({ browser, base, h }) => {
  const bad = { name: 'IMG_1.heic', mimeType: 'image/heic', buffer: Buffer.from('not a photo') };
  for (const url of ['/color-picker/', '/favicon-generator/', '/image-cropper/', '/image-compressor/', '/watermark-image/']) {
    const page = await h.open(browser, base, url, 'small');
    const words = await page.evaluate(() => [LETool.why({ name: 'a.heic', type: '' }), LETool.why({ name: 'a.heic', type: '' }, { code: 'declined' }), LETool.why({ name: 'heic test.png', type: 'image/png' })]);
    h.assert(/iCloud/.test(words[0]) && /HEIC reader \(1\.4 MB\)/.test(words[1]) && !/HEIC/.test(words[2]), words.join(' | '));
    h.assert(!/HEIC photos do not open in this browser/.test(await page.content()), url + ' the old words are gone');
    await page.context().close();
  }
};
module.exports = cases;
