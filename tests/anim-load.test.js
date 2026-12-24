'use strict';
/* Every animation stays smooth on a phone while an AI model is busy (owner, 19 December 2026, after docs/AI-FLUID.md: "are all
   the animations glitch-free now?"). docs/ANIMATION-LOAD.md lists every animation and moving indicator and whether it runs on
   the compositor (transform and opacity, no script per frame) or needs the page's own thread. These cases check what changed:

   - the progress bars that play during or near a run move by transform (--p), never by width, and show the share they are given
     (the background remover, Photo to art and Compress PDF tool pages set a width the stylesheet no longer used: the fill was out
     of sight);
   - what moves during a run (the working wave, the bars, the done check's ring, the agent's breathing dot and highlight, the
     picture tiles' loading shimmer) animates transform and opacity only, and keeps moving while the page's thread is blocked;
   - the wave no longer measures the page on every frame while a bar eases (each bar's transition used to restart it);
   - the pill's spot under the canvas is the same as the old 8 px scan found;
   - the Refine brush does not read the whole mask back on each frame of a stroke, draws the layer from a smaller copy of the
     mask while the finger is down and from the whole mask once it lifts;
   - background removal and the depth and face maps give the worker the whole photo up to 12 MP (no page-side scaling),
     with the same results;
   - LE.encode makes the same file as LE.toBlob, in a worker (Use photo and Download after Remove objects, Enhance, Upscale). */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const HAVE_U2 = fs.existsSync(path.join(ROOT, 'assets/models/u2netp.onnx'));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const MOVE = /^(transform|opacity|translate|scale|rotate|offset|easing|composite|computedOffset)$/;
const cases = {};

/* Screencast frames (from the compositor, not the page's thread) and how often a region changed in them. */
async function screencast(page) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push({ t: Date.now(), d: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const vp = page.viewportSize();
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: vp.width, maxHeight: vp.height });
  return { frames, vp, stop: () => cdp.send('Page.stopScreencast').catch(() => {}) };
}
async function changes(browser, cast, frames, region) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const sig = await p.evaluate(async ([fs, r, vw]) => {
    const out = [];
    for (const f of fs) {
      const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + f)).blob());
      const k = im.width / vw, c = new OffscreenCanvas(Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))), x = c.getContext('2d');
      x.drawImage(im, r.x * k, r.y * k, r.width * k, r.height * k, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + 2 * d[i + 1] + 3 * d[i + 2];
      out.push(s / (d.length / 4));
    }
    return out;
  }, [frames.map((f) => f.d), region, cast.vp.width]);
  await ctx.close();
  let n = 0; for (let i = 1; i < sig.length; i++) if (Math.abs(sig[i] - sig[i - 1]) > 0.01) n++;
  return n;
}
/* The animations running on the page that move anything other than transform and opacity. */
const offenders = (page) => page.evaluate((re) => {
  const ok = new RegExp(re);
  return document.getAnimations().filter((a) => a.playState === 'running').map((a) => {
    const props = new Set();
    if (a.transitionProperty) props.add(a.transitionProperty);
    else (a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : []).forEach((k) => Object.keys(k).forEach((p) => props.add(p)));
    const bad = [...props].filter((p) => !ok.test(p));
    const t = a.effect && a.effect.target, who = t ? (t.id ? '#' + t.id : '') + '.' + String(t.className && t.className.baseVal != null ? t.className.baseVal : t.className).trim().replace(/\s+/g, '.') + (a.effect.pseudoElement || '') : '?';
    return bad.length ? (a.animationName || a.transitionProperty || 'animation') + ' on ' + who + ': ' + bad.join(' ') : null;
  }).filter(Boolean);
}, MOVE.source);

cases['every progress bar that plays during or near an AI run moves by transform: no width transition, no width set by its script'] = async ({ h }) => {
  const bars = [
    ['assets/css/pdf-studio.css', '.ps-prog-bar i'], ['assets/css/le-tool-pages.css', '.tw-meter i'], ['assets/css/studio-pets.css', '.pt-prog i'],
    ['assets/css/studio-batch.css', '.bw-bar i'], ['assets/css/studio-recipes.css', '.sxr-bar i'], ['assets/css/studio-export.css', '.sxe-bar i'],
    ['assets/css/wf-kit.css', '.wfk-bar i'], ['assets/css/studio-ai.css', '.ai-bar i'], ['assets/css/studio-cutout.css', '.sxc-bar i'],
    ['assets/css/studio-upscale.css', '.sxu-bar i'], ['assets/css/studio-textfx.css', '.sxtb-bar i'], ['assets/css/studio-bench.css', '.bench-bar i']
  ];
  const bad = [];
  for (const [f, sel] of bars) {
    const src = read(f), at = src.indexOf('\n' + sel + ' {');
    if (at < 0) { bad.push(f + ': no rule for ' + sel); continue; }
    const rule = src.slice(at, src.indexOf('}', at));
    if (!/transform:\s*translateX\(calc\(var\(--p, 0\) \* 100% - 100%\)\)/.test(rule)) bad.push(f + ' ' + sel + ': not moved by --p');
    if (/transition:[^;]*\bwidth\b/.test(rule)) bad.push(f + ' ' + sel + ': a width transition');
  }
  const js = ['le-pdf-studio', 'le-tool-remover', 'le-tool-art', 'le-tool-pdfsize', 'le-tool-upscale', 'le-studio-pets', 'le-studio-batch', 'le-studio-recipes',
    'le-studio-export', 'le-wf-hra', 'le-wf-sneak', 'le-studio-ai', 'le-studio-cutout', 'le-studio-cutout-editor', 'le-studio-textfx', 'le-studio-upscale', 'le-studio-bench'];
  for (const n of js) {
    const src = read('assets/js/' + n + '.js');
    if (/(bar|Bar|prog|meter|mtr)[^;\n]{0,80}\.style\.width\s*=/.test(src) || /\.ps-prog-bar i', box\)\.style\.width/.test(src)) bad.push(n + ': a bar sized by style.width');
  }
  h.assert.equal(bad.length, 0, 'progress bars moved by something other than transform: ' + bad.join(' | '));
};

cases['the bars show the share they are given, never change size, and ease by transform (PDF Studio progress card, a tool page meter)'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  await page.waitForFunction(() => window.PS && PS.progress, null, { timeout: 20000 });
  await page.evaluate(() => { window.__pr = PS.progress('Reading text', true); window.__pr.set(1, 4); });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const bar = document.querySelector('#ps-progress .ps-prog-bar'), i = bar.firstElementChild, b = bar.getBoundingClientRect(), f = i.getBoundingClientRect(), cs = getComputedStyle(i);
    return { share: (f.right - b.left) / b.width, sameSize: Math.abs(f.width - b.width) < 1, tr: cs.transitionProperty, inline: i.style.width };
  });
  h.assert(Math.abs(r.share - 0.25) < 0.02 && r.sameSize && r.tr === 'transform' && !r.inline, 'PDF Studio card: a quarter shown by transform, its size unchanged: ' + JSON.stringify(r));
  await page.evaluate(() => window.__pr.end());
  await page.context().close();
  /* a tool page's meter: the share the page sets as --p shows (the background remover, Photo to art and Compress PDF set a width before) */
  const p2 = await h.open(browser, base, '/background-remover/', 'phone');
  const m = await p2.evaluate(() => {
    const b = document.createElement('div'); b.className = 'tw-meter'; b.innerHTML = '<i></i>'; b.style.width = '200px'; document.body.appendChild(b);
    b.firstChild.style.setProperty('--p', '0.4'); b.firstChild.style.transition = 'none';
    const r0 = b.getBoundingClientRect(), r1 = b.firstChild.getBoundingClientRect();
    return (r1.right - r0.left) / r0.width;
  });
  h.assert(Math.abs(m - 0.4) < 0.02, 'a tool page meter shows the share set as --p: ' + m);
  const src = read('assets/js/le-tool-remover.js') + read('assets/js/le-tool-art.js') + read('assets/js/le-tool-pdfsize.js');
  h.assert(!/querySelector\('i'\)\.style\.width/.test(src) && (src.match(/setProperty\('--p'/g) || []).length >= 4, 'the background remover, Photo to art and Compress PDF set --p');
  await p2.context().close();
};

/* The studio on a phone with what can show during and right after a run, all at once. */
async function busyStudio(browser, base, h) {
  const page = await h.studioWithSample(browser, base, 'phone');
  await page.route(/slow-tile\.png/, () => { /* never answers: the tile keeps loading */ });
  await page.evaluate(() => new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/studio-agent.css'; l.onload = ok; document.head.appendChild(l); }));
  await page.evaluate(() => {
    const st = document.getElementById('sx-stage');
    window.__job = LE.aiWorking(st, { text: 'Removing background' });
    /* the agent's live banner dot and a highlight ring (le-studio-agent.js makes these) */
    const bar = document.createElement('div'); bar.className = 'sxa-bar is-live'; bar.style.cssText = 'position:fixed;left:20px;top:120px;right:auto;width:120px;z-index:5000';
    bar.innerHTML = '<div class="sxa-row"><span class="sxa-dot"></span><span class="sxa-who"><strong>Agent</strong></span></div>';
    document.body.appendChild(bar);
    const ring = document.createElement('div'); ring.className = 'sxa-ring'; ring.style.cssText = 'left:40px;top:300px;width:120px;height:80px;position:fixed;z-index:5000;--sxa-ms:4000ms';
    document.body.appendChild(ring);
    /* a picture tile still loading (app.js watcher), in a positioned, clipping card */
    const card = document.createElement('div'); card.id = 'tilex'; card.style.cssText = 'position:fixed;left:200px;top:120px;width:150px;height:110px;overflow:hidden;border-radius:10px;z-index:5000;background-color:#fff';   /* opaque: the wave behind it does not show through */
    const im = document.createElement('img'); im.src = '/slow-tile.png'; im.alt = ''; card.appendChild(im); document.body.appendChild(card);
    /* a progress bar easing, and the done check with its ring */
    const pb = document.createElement('div'); pb.className = 'sxe-bar'; pb.style.cssText = 'position:fixed;left:20px;top:250px;width:300px;z-index:5000'; pb.innerHTML = '<i></i>';
    document.body.appendChild(pb); requestAnimationFrame(() => requestAnimationFrame(() => pb.firstChild.style.setProperty('--p', '0.8')));
    LEStudio.toast('Downloaded', { done: true });
  });
  await page.waitForTimeout(150);
  return page;
}

cases['what moves during and right after a run animates transform and opacity only (wave, bars, done check, agent dot and ring, loading tiles)'] = async ({ browser, base, h }) => {
  const page = await busyStudio(browser, base, h);
  const seen = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  const bad = await offenders(page);
  h.assert(seen >= 6, 'animations to look at: ' + seen);
  h.assert.equal(bad.length, 0, 'animations that need the page\'s thread: ' + bad.join(' | '));
  const tile = await page.evaluate(() => document.getElementById('tilex').className);
  h.assert(/le-iwp/.test(tile) && /le-iws/.test(tile), 'the loading tile sweeps by transform: ' + tile);
  /* where a tile cannot hold the moving layer (not positioned), it keeps the painted sweep: nothing about its box changes */
  const plain = await page.evaluate(() => new Promise((ok) => {
    const d = document.createElement('div'); d.style.cssText = 'width:80px;height:80px'; const im = document.createElement('img'); im.src = '/slow-tile.png?2'; d.appendChild(im); document.body.appendChild(d);
    requestAnimationFrame(() => requestAnimationFrame(() => ok({ cls: d.className, pos: getComputedStyle(d).position })));
  }));
  h.assert(/le-iwp/.test(plain.cls) && !/le-iws/.test(plain.cls) && plain.pos === 'static', 'a static tile keeps its layout and the old sweep: ' + JSON.stringify(plain));
  /* reduced motion: still */
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(200);
  const still = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.sxa-bar, #tilex') && (a.effect.getTiming().iterations === Infinity)).length);
  h.assert.equal(still, 0, 'the agent dot and the tile sweep hold still under reduced motion');
  h.assert.noErrors(page);
};

cases['they keep moving while the page\'s thread is blocked (the agent dot, the loading tile, the working wave)'] = async ({ browser, base, h }) => {
  const page = await busyStudio(browser, base, h);
  await page.waitForTimeout(800);
  const cast = await screencast(page);
  await page.waitForTimeout(300);
  const t0 = Date.now();
  await page.evaluate(() => { const s = performance.now(); while (performance.now() - s < 1600) { /* held, as a model starting holds it */ } });
  await page.waitForTimeout(200);
  await cast.stop();
  const busy = cast.frames.filter((f) => f.t > t0 + 200 && f.t < t0 + 1500);
  const dot = await page.evaluate(() => { const r = document.querySelector('.sxa-dot').getBoundingClientRect(); return { x: r.left - 8, y: r.top - 8, width: 26, height: 26 }; });
  const tile = await page.evaluate(() => { const r = document.getElementById('tilex').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  const n = { frames: busy.length, dot: await changes(browser, cast, busy, dot), tile: await changes(browser, cast, busy, tile) };
  h.assert(n.frames >= 10, 'the compositor kept sending frames: ' + JSON.stringify(n));
  h.assert(n.dot >= 5 && n.tile >= 5, 'the dot breathed and the tile swept while the page was held: ' + JSON.stringify(n));
  h.assert.noErrors(page);
};

cases['the wave does not measure the page on every frame while a bar eases; a sheet that moves still moves it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/about/', 'phone');
  await page.waitForFunction(() => window.LE && LE.fb && LE.fb.kit, null, { timeout: 20000 });
  await page.evaluate(() => new Promise((ok) => LE.fb.kit(ok)));
  await page.evaluate(() => {
    const t = document.createElement('div'); t.id = 'wavex'; t.style.cssText = 'position:fixed;left:15px;top:20px;width:360px;height:420px;z-index:2147483000;background:#5a7';
    document.body.appendChild(t);
    const bar = document.createElement('div'); bar.className = 'sxe-bar'; bar.innerHTML = '<i></i>'; document.body.appendChild(bar);
    const sheet = document.createElement('aside'); sheet.id = 'sx-panel'; document.body.appendChild(sheet);
    window.__n = 0;
    window.__w = LE.wave(t, { text: 'Removing background', rect: () => { window.__n++; const r = t.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; } });
  });
  await page.waitForTimeout(900);
  const fire = (sel) => page.evaluate((s) => new Promise((ok) => {
    window.__n = 0; const el = document.querySelector(s); let k = 0;
    const iv = setInterval(() => { el.dispatchEvent(new TransitionEvent('transitionrun', { propertyName: 'transform', bubbles: true })); if (++k >= 12) { clearInterval(iv); setTimeout(() => ok(window.__n), 60); } }, 50);
  }), sel);
  const byBar = await fire('.sxe-bar i');
  const bySheet = await fire('#sx-panel');
  h.assert(byBar <= 3, 'a bar\'s ease does not re-place the wave (only its timer does): ' + byBar + ' measures in 0.66 s');
  h.assert(bySheet >= 10, 'a sheet that moves re-places it every frame: ' + bySheet + ' measures in 0.66 s');
  await page.evaluate(() => window.__w.stop());
  h.assert.noErrors(page);
};

cases['the pill\'s spot under the canvas is the one the old 8 px scan found, with a sheet over the canvas foot and without'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'phone');
  await page.waitForFunction(() => window.LE && LE.fb && LE.fb.foot, null, { timeout: 20000 });
  const old = () => page.evaluate(() => {
    /* the scan as it was (le-feedback.js foot before 19 December 2026) */
    const d = document, w = window, el = d.querySelector('#sx-stage'), n = window.__pill;
    const nw = n.offsetWidth / 2 + 4, nh = n.offsetHeight, hs = [].map.call(d.querySelectorAll('.le-h,.sx-mini,.sxk-act,.sxk-tip,#sx-stage>:not(.sx-scene)'), (q) => q.getBoundingClientRect()).filter((q) => q.height < 120);
    let got = null;
    for (let r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(r.bottom, w.innerHeight) - 8, t; y > r.top + nh + 8; y -= 8) {
      t = got || d.elementFromPoint(x, y);
      if (!got && !(t && el.contains(t))) continue;
      t = { x: x, y: y - nh }; got = got || t;
      if (!hs.some((q) => q.width && q.right > x - nw && q.left < x + nw && q.bottom > t.y - 4 && q.top < y + 4)) return t;
    }
    return got;
  });
  const now = () => page.evaluate(() => LE.fb.foot(window.__pill));
  await page.evaluate(() => { const p = document.createElement('div'); p.className = 'le-wave-pill'; p.textContent = 'Removing background… 40%'; p.style.cssText = 'position:fixed;left:0;top:0;padding:8px 14px'; document.body.appendChild(p); window.__pill = p; });
  const a = [await old(), await now()];
  await page.evaluate(() => LEStudio.openPanel('adjust'));
  await page.waitForTimeout(900);
  const b = [await old(), await now()];
  h.assert(JSON.stringify(a[0]) === JSON.stringify(a[1]), 'no sheet: ' + JSON.stringify(a));
  h.assert(JSON.stringify(b[0]) === JSON.stringify(b[1]), 'a sheet over the canvas foot: ' + JSON.stringify(b));
  h.assert.noErrors(page);
};

cases['the Refine brush reads no whole mask back while a stroke paints, and the stroke still changes the mask'] = async ({ browser, base, h }) => {
  const page = await h.studioWithSample(browser, base, 'desktop');
  await page.route(/huggingface\.co|hf\.co|agents\.justedit\.io/, (r) => r.abort());
  await h.need(page, ['cutout']);
  const id = await page.evaluate(async () => {
    const b = await (await fetch('/assets/photos/collage/people-07.jpg')).blob();
    await LEStudio.newFromPhoto(new File([b], 'p.jpg', { type: 'image/jpeg' }));
    const l = LEStudio.scene.layers().find((x) => x.type === 'image'); LEStudio.scene.select([l.id]); return l.id;
  });
  await page.waitForTimeout(400);
  h.assert(await page.evaluate((i) => LEStudioCutout.refine(i, { manual: true }), id), 'refine started');
  await page.waitForSelector('.sxc-refine-ov');
  await page.evaluate(() => LEStudioCutout.brush.set({ mode: 'erase', size: 60 }));
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => { const b = document.querySelector('.sxc-refine-ov').getBoundingClientRect(); return { x: b.left + b.width * 0.3, y: b.top + b.height * 0.4, w: b.width * 0.4 }; });
  await page.evaluate(() => {
    window.__big = 0; const gi = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, hh) { if (w * hh >= 0.5 * this.canvas.width * this.canvas.height && w * hh > 250000) window.__big++; return gi.apply(this, arguments); };
  });
  await page.mouse.move(r.x, r.y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) { await page.mouse.move(r.x + r.w * i / 20, r.y + 10 * Math.sin(i)); await page.waitForTimeout(30); }
  const during = await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(window.__big)))));
  /* while painting only the part under the brush is drawn again: it matches a whole redraw of the overlay */
  const same = await page.evaluate(() => {
    const cv = document.querySelector('.sxc-refine-ov canvas'), x = cv.getContext('2d'), a = x.getImageData(0, 0, cv.width, cv.height).data;
    x.clearRect(0, 0, cv.width, cv.height);   /* wiped, so what follows is a whole redraw */
    const v = LEStudio.scene.view(); LEStudio.scene.setView(v.zoom, v.panX, v.panY);   /* a view change draws all of it */
    const b = x.getImageData(0, 0, cv.width, cv.height).data;
    let n = 0, lit = 0; for (let i = 0; i < a.length; i += 4) { if (a[i + 3]) lit++; if (Math.abs(a[i] - b[i]) > 8 || Math.abs(a[i + 3] - b[i + 3]) > 8) n++; }
    return { n, lit, px: a.length / 4, view: !!LEStudio.scene.setView };
  });
  h.assert(same.lit > 1000 && same.n <= same.px * 0.0005, 'the overlay drawn in parts is the whole overlay: ' + JSON.stringify(same));
  await page.mouse.up();
  h.assert.equal(during, 0, 'whole-mask reads while the stroke painted');
  /* the stroke drew the layer from a smaller copy of the mask; once it ends the layer is drawn from the whole mask again */
  await page.waitForTimeout(600);
  const back = await page.evaluate(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'), rec = LEStudio.scene._assets[l.cutout.asset]; return !rec._cutAlpha || rec._cutAlpha === rec.canvas; });
  h.assert(back, 'after the stroke the layer is drawn from the whole mask');
  const flag = await page.evaluate(() => { const l = LEStudio.scene.layers().find((x) => x.type === 'image'), rec = LEStudio.scene._assets[l.cutout.asset]; return !!(rec && rec.canvas && rec.canvas._leAlpha); });
  h.assert(flag, 'the working mask is marked white with alpha');
  /* the mask under the middle of the stroke (the layer is upright: screen to mask is a scale) */
  const a = await page.evaluate((p) => {
    const s = LEStudio.scene, l = s.layers().find((x) => x.type === 'image'), rr = s.screenRect(l.id), m = s._assets[l.cutout.asset].canvas;
    const u = (p.x + p.w / 2 - rr.x) / rr.width, v = (p.y + 10 * Math.sin(10) - rr.y) / rr.height;
    return m.getContext('2d').getImageData(Math.floor(u * m.width), Math.floor(v * m.height), 1, 1).data[3];
  }, r);
  h.assert(a < 128, 'the stroke erased under it: alpha ' + a);
  h.assert.noErrors(page);
};

cases['background removal: the worker gets the whole photo up to 12 MP (no scaling on the page), the same mask as the page\'s scaling'] = async ({ browser, base, h }) => {
  if (!HAVE_U2) { console.log('    skip: model files not on disk (assets/models/u2netp.onnx)'); return; }
  const page = await h.studioWithSample(browser, base, 'phone');
  await page.route(/huggingface\.co|hf\.co|agents\.justedit\.io/, (r) => r.abort());
  await page.evaluate(() => LE.lazy('/assets/js/le-bgremove.js'));
  const r = await page.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('/assets/photos/collage/people-07.jpg')).blob());
    const src = document.createElement('canvas'); src.width = 3000; src.height = 2250; src.getContext('2d').drawImage(im, 0, 0, 3000, 2250);
    const bg = LE.bgRemove; await bg.load('u2netp');
    const o = { refine: 'guided', harden: [0.2, 0.8], matte: true, despeckle: 0.03, maxSide: 1024, stats: true, maskOnly: true, rgba: true };
    let draws = 0; const wrap = (P) => { const d = P.drawImage; P.drawImage = function (s) { if (s === src) draws++; return d.apply(this, arguments); }; return () => { P.drawImage = d; }; };
    const un = [wrap(CanvasRenderingContext2D.prototype), window.OffscreenCanvasRenderingContext2D ? wrap(OffscreenCanvasRenderingContext2D.prototype) : () => {}];
    const whole = await bg.run(src, o); const wholeDraws = draws;
    window.LE_BGREMOVE_PAGE_SCALE = true; draws = 0;
    const paged = await bg.run(src, o); const pagedDraws = draws;
    window.LE_BGREMOVE_PAGE_SCALE = false; un.forEach((f) => f());
    let diff = 0, most = 0; for (let i = 3; i < whole.mask.data.length; i += 4) { const dd = Math.abs(whole.mask.data[i] - paged.mask.data[i]); if (dd) { diff++; most = Math.max(most, dd); } }
    return { size: [whole.width, whole.height, paged.width, paged.height], wholeDraws, pagedDraws, diff, most, n: whole.mask.data.length / 4 };
  });
  h.assert(r.size[0] === r.size[2] && r.size[1] === r.size[3], 'same size: ' + JSON.stringify(r));
  h.assert(r.wholeDraws === 0 && r.pagedDraws >= 1, 'the photo is drawn on the page only in the old way: ' + JSON.stringify(r));
  h.assert(r.diff === 0, 'the same mask, pixel for pixel: ' + JSON.stringify(r));
  h.assert.noErrors(page, [/ERR_FAILED/]);   /* the outside model host is refused on purpose */
};

cases['LE.encode makes the same file as LE.toBlob in a worker (PNG with see-through edges, JPEG), and falls back on the page when asked'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/studio/', 'desktop');
  await page.waitForFunction(() => window.LE && LE.encode && LE.toBlob, null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 1200, 900); g.addColorStop(0, '#e0533a'); g.addColorStop(1, 'rgba(20,90,220,0.35)'); x.fillStyle = g; x.fillRect(0, 0, 1200, 900);
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.font = '90px serif'; x.fillText('Same file', 200, 450);
    let onPage = 0; const tb = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function () { onPage++; return tb.apply(this, arguments); };
    const pw = await LE.encode(c, 'image/png'), jw = await LE.encode(c, 'image/jpeg', 0.95); const off = onPage;
    HTMLCanvasElement.prototype.toBlob = tb;
    const pp = await LE.toBlob(c, 'image/png'), jp = await LE.toBlob(c, 'image/jpeg', 0.95);
    window.LE_ENCODE_ON_PAGE = true; onPage = 0; HTMLCanvasElement.prototype.toBlob = function () { onPage++; return tb.apply(this, arguments); };
    await LE.encode(c, 'image/png'); const fell = onPage; HTMLCanvasElement.prototype.toBlob = tb; window.LE_ENCODE_ON_PAGE = false;
    const px = async (b) => { const im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const o = new OffscreenCanvas(im.width, im.height), ox = o.getContext('2d'); ox.drawImage(im, 0, 0); return ox.getImageData(0, 0, im.width, im.height).data; };
    const a = await px(pw), b = await px(pp); let pd = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) pd++;
    const ja = new Uint8Array(await jw.arrayBuffer()), jb = new Uint8Array(await jp.arrayBuffer()); let jd = ja.length === jb.length ? 0 : 1; if (!jd) for (let i = 0; i < ja.length; i++) if (ja[i] !== jb[i]) { jd = 1; break; }
    return { types: [pw.type, jw.type], off, fell, pd, jsame: !jd, jsize: [ja.length, jb.length] };
  });
  h.assert(r.types[0] === 'image/png' && r.types[1] === 'image/jpeg', 'the types asked for: ' + JSON.stringify(r));
  h.assert.equal(r.off, 0, 'canvas.toBlob ran on the page while the worker could encode');
  h.assert.equal(r.pd, 0, 'PNG pixels that differ from LE.toBlob\'s');
  h.assert(r.jsame || Math.abs(r.jsize[0] - r.jsize[1]) < r.jsize[1] * 0.01, 'the JPEG is the same file (or the same size within 1%): ' + JSON.stringify(r));
  h.assert.equal(r.fell, 1, 'LE_ENCODE_ON_PAGE encodes on the page');
  const used = ['le-studio-eraser', 'le-studio-enhance', 'le-studio-upscale'].map((n) => (read('assets/js/' + n + '.js').match(/\(LE\.encode \|\| LE\.toBlob\)/g) || []).length);
  h.assert(used[0] >= 3 && used[1] >= 1 && used[2] >= 2, 'Use photo and Download of Remove objects, Enhance and Upscale encode in the worker: ' + used.join(','));
  h.assert.noErrors(page);
};

cases['depth and face maps: the worker scales the photo (none of it on the page), the same maps as the page\'s scaling'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/labs/maps/index.html', 'desktop');
  await page.waitForFunction(() => window.LE && LE.maps, null, { timeout: 20000 });
  const r = await page.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('/assets/photos/collage/people-07.jpg')).blob());
    const src = document.createElement('canvas'); src.width = 2400; src.height = 1800; src.getContext('2d').drawImage(im, 0, 0, 2400, 1800);
    let draws = 0; const d0 = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (s) { if (s === src) draws++; return d0.apply(this, arguments); };
    const run = async () => { const d = await LE.maps.depth(src, { maxSide: 266 }); const f = await LE.maps.face(src, { maxSide: 640, parts: false, blendshapes: false }); return { d, f }; };
    const a = await run(), aDraws = draws;
    window.LE_MAPS_PAGE_SCALE = true; draws = 0;
    const b = await run(), bDraws = draws;
    window.LE_MAPS_PAGE_SCALE = false; CanvasRenderingContext2D.prototype.drawImage = d0;
    let dd = 0; for (let i = 0; i < a.d.depth.length; i++) dd = Math.max(dd, Math.abs(a.d.depth[i] - b.d.depth[i]));
    const box = (f) => f.map((x) => [x.box.x, x.box.y, x.box.w, x.box.h].map((v) => Math.round(v * 1000)).join(',')).join('|');
    return { size: [a.d.width, a.d.height, b.d.width, b.d.height], dd, faces: [a.f.length, b.f.length], boxA: box(a.f), boxB: box(b.f), aDraws, bDraws };
  });
  h.assert(r.size[0] === r.size[2] && r.size[1] === r.size[3], 'same depth size: ' + JSON.stringify(r));
  h.assert(r.aDraws === 0 && r.bDraws >= 2, 'the photo is drawn on the page only in the old way: ' + JSON.stringify(r));
  h.assert(r.dd < 1e-4, 'the same depth map: ' + JSON.stringify(r));
  h.assert(r.faces[0] === r.faces[1] && r.faces[0] >= 1 && r.boxA === r.boxB, 'the same faces: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

module.exports = cases;
