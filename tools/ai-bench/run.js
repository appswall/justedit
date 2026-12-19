#!/usr/bin/env node
/* JustEdit: how smooth the on-device AI runs feel on a phone.  node tools/ai-bench/run.js [filter] [--rate 4] [--vp phone|small] [--runs 1] [--json out.json] [--gpu] [--profile] [--trace]
 *
 * Each scenario opens the studio at a phone size (390x844 or 360x740, touch), loads a 12 MP photo the way a phone camera
 * makes them, slows the page's processor with Chromium's CPU throttling (default 4x) and runs one AI feature from start to
 * finish while it records:
 *   ms        wall time of the run
 *   long      tasks on the page's thread over 50 ms (count, total ms, longest ms): the moments the page is frozen
 *   frames    the page's own frames (requestAnimationFrame): how many were late by more than 50 ms, and the worst gap
 *   screen    frames the compositor put on screen per second (Chromium's screencast), which is what CSS animations use
 * Model files that are not on disk are replaced by a stand-in engine of the same shape (tools/ai-bench/stubs.js), so the
 * page's own work around the model (scaling, masks, compositing, encoding, the working animation) is still measured.
 * Needs Playwright (as the tests do). Results are printed as a table; --json writes them too. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
/* the harness of the copy it is run from (the current folder), so a baseline copy can borrow this script */
const h = require(path.resolve(process.cwd(), 'tests/lib/harness'));
const SCEN = require('./scenarios');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const filter = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const PROF = args.indexOf('--profile') >= 0, TRACE = args.indexOf('--trace') >= 0, GPU = args.indexOf('--gpu') >= 0;
const RATE = Number(opt('rate', 4)), VP = opt('vp', 'phone'), RUNS = Number(opt('runs', 1)), OUT = opt('json', null);

/* A photo the size a phone camera makes (4032 x 3024), from one of the site's own pictures. */
async function bigPhoto(browser, base) {
  const file = path.join(os.tmpdir(), 'le-ai-bench-12mp.jpg');
  if (fs.existsSync(file)) return file;
  const p = await (await browser.newContext()).newPage();
  await p.goto(base + '/404.html');
  const b64 = await p.evaluate(async () => {
    const im = await createImageBitmap(await (await fetch('/assets/photos/collage/people-07.jpg')).blob());
    const c = new OffscreenCanvas(4032, 3024); c.getContext('2d').drawImage(im, 0, 0, 4032, 3024);
    const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    return btoa(s);
  });
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  await p.context().close();
  return file;
}

/* Recorders that live in the page: long tasks and the page's frames. */
const RECORD = () => {
  const R = window.__aib = { long: [], frames: [], on: true };
  try { new PerformanceObserver((l) => { if (R.on) l.getEntries().forEach((e) => R.long.push([e.startTime, e.duration])); }).observe({ type: 'longtask', buffered: false }); } catch (e) { /* no long tasks */ }
  const raf = window.requestAnimationFrame.bind(window);
  (function tick(t) { if (!R.on) return; R.frames.push(t); raf(tick); })(performance.now());
};

async function measure(page, run, keep) {
  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  cdp.on('Page.screencastFrame', (f) => { shots.push({ t: Date.now(), d: keep ? f.data : null }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await page.evaluate(RECORD);
  const tev = [];
  if (TRACE) { cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) tev.push(e); }); await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack' + (process.env.AIB_INVAL ? ',disabled-by-default-devtools.timeline.invalidationTracking' : ''), transferMode: 'ReportEvents' }); }
  if (PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 30, everyNthFrame: 1, maxWidth: 195, maxHeight: 422 });
  const t0 = Date.now();
  let err = null, out = null;
  try { out = await run(); } catch (e) { err = String(e && e.message || e).split('\n')[0].slice(0, 160); }
  const ms = Date.now() - t0;
  await cdp.send('Page.stopScreencast').catch(() => {});
  if (PROF) {
    const { profile } = await cdp.send('Profiler.stop');
    const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const dt = profile.timeDeltas;
    profile.samples.forEach((id, i) => {
      const n = byId.get(id), f = n.callFrame;
      if (/^\(idle|program|garbage collector\)$/.test(f.functionName) && !f.url) { const k = f.functionName; self.set(k, (self.get(k) || 0) + (dt[i] || 0)); return; }
      const k = (f.functionName || '(anon)') + ' ' + (f.url || '').split('/').pop() + ':' + (f.lineNumber + 1);
      self.set(k, (self.get(k) || 0) + (dt[i] || 0));
    });
    console.log('  top self time (ms, throttled):');
    /* who called each (the four nearest functions of this site's own code), for the built-ins at the top */
    const parent = new Map(); profile.nodes.forEach((n) => (n.children || []).forEach((c) => parent.set(c, n.id)));
    const callers = new Map();
    profile.samples.forEach((id, i) => {
      const n = byId.get(id), f = n.callFrame; if (f.url) return;
      const k = (f.functionName || '(anon)') + ' ' + ':' + (f.lineNumber + 1); const chain = [];
      for (let p = parent.get(id); p && chain.length < 4; p = parent.get(p)) { const pf = byId.get(p).callFrame; if (pf.url) chain.push(pf.functionName + ' ' + pf.url.split('/').pop() + ':' + (pf.lineNumber + 1)); }
      const m = callers.get(k) || new Map(), ck = chain.join(' < ') || '-'; m.set(ck, (m.get(ck) || 0) + (dt[i] || 0)); callers.set(k, m);
    });
    [...self.entries()].filter((e) => e[0] !== '(idle)').sort((a, b) => b[1] - a[1]).slice(0, 22).forEach((e) => {
      console.log('   ' + String(Math.round(e[1] / 1000)).padStart(6) + '  ' + e[0]);
      const m = callers.get(e[0]); if (m && e[1] > 30000) [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).forEach((c) => console.log('            ' + String(Math.round(c[1] / 1000)).padStart(5) + ' from ' + c[0]));
    });
  }
  if (TRACE) {
    const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
    await cdp.send('Tracing.end'); await done;
    const main = new Set(tev.filter((e) => e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain').map((e) => e.pid + ':' + e.tid));
    const big = tev.filter((e) => e.ph === 'X' && e.dur > 30000 && main.has(e.pid + ':' + e.tid) && e.name !== 'RunTask' && e.name !== 'ThreadControllerImpl::RunTask');
    const by = new Map();
    big.forEach((e) => { const k = e.name + (e.args && e.args.data && e.args.data.functionName ? ' ' + e.args.data.functionName : '') + (e.args && e.args.data && e.args.data.url ? ' ' + String(e.args.data.url).split('/').pop() : ''); const v = by.get(k) || [0, 0, 0]; v[0]++; v[1] += e.dur / 1000; v[2] = Math.max(v[2], e.dur / 1000); by.set(k, v); });
    if (process.env.AIB_INVAL) {
      const inv = new Map();
      tev.filter((e) => /ScheduleStyleRecalculation|StyleRecalcInvalidationTracking|StyleInvalidatorInvalidationTracking/.test(e.name)).forEach((e) => {
        const d = (e.args && e.args.data) || {}, st = d.stackTrace || [];
        const k = e.name.replace('InvalidationTracking', '') + ' ' + (d.reason || d.invalidatedSelectorId || '') + ' ' + (d.nodeName || '') + ' <- ' + st.slice(0, 3).map((f) => f.functionName + '@' + String(f.url).split('/').pop() + ':' + f.lineNumber).join(' < ');
        inv.set(k, (inv.get(k) || 0) + 1);
      });
      console.log('  style invalidations (count):');
      [...inv.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach((e) => console.log('   ' + String(e[1]).padStart(5) + '  ' + e[0].slice(0, 170)));
    }
    /* the longest tasks, and what took the time inside each */
    const tasks = tev.filter((e) => e.ph === 'X' && e.dur > (process.env.AIB_TASK || 250) * 1000 && main.has(e.pid + ':' + e.tid) && /RunTask/.test(e.name)).sort((a, b) => b.dur - a.dur).slice(0, 4);
    tasks.forEach((tk) => {
      const kids = tev.filter((e) => e.ph === 'X' && e !== tk && e.pid === tk.pid && e.tid === tk.tid && e.ts >= tk.ts && e.ts + e.dur <= tk.ts + tk.dur && e.dur > 15000 && !/RunTask/.test(e.name));
      console.log('  task ' + Math.round(tk.dur / 1000) + ' ms: ' + kids.sort((a, b) => b.dur - a.dur).slice(0, 8).map((e) => e.name + (e.args && e.args.data && e.args.data.functionName ? '(' + e.args.data.functionName + ' ' + String(e.args.data.url || '').split('/').pop() + ':' + e.args.data.lineNumber + ')' : '') + ' ' + Math.round(e.dur / 1000)).join(', '));
    });
    console.log('  main-thread events over 30 ms (count, total ms, longest ms):');
    [...by.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 25).forEach((e) => console.log('   ' + String(e[1][0]).padStart(3) + String(Math.round(e[1][1])).padStart(7) + String(Math.round(e[1][2])).padStart(7) + '  ' + e[0].slice(0, 110)));
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const r = await page.evaluate(() => { const R = window.__aib; R.on = false; return { long: R.long, frames: R.frames }; });
  const gaps = r.frames.slice(1).map((t, i) => t - r.frames[i]);
  const inRun = shots.filter((f) => f.t >= t0 && f.t <= t0 + ms);
  const shotsIn = inRun.length;
  return {
    ms, err, out,
    longN: r.long.length, longMs: Math.round(r.long.reduce((a, b) => a + b[1], 0)), longMax: Math.round(r.long.reduce((a, b) => Math.max(a, b[1]), 0)),
    late: gaps.filter((g) => g > 50).length, gapMax: Math.round(gaps.reduce((a, b) => Math.max(a, b), 0)),
    fps: Math.round(shotsIn / Math.max(0.001, ms / 1000)), shots: keep ? inRun : null
  };
}

/* When the overlay visibly changed in the screencast (frames come from the compositor): the longest stretch without a change
   while the run was going, after the overlay's first 600 ms (its fade in), and changes per second. */
async function overlayMotion(browser, shots, region, vw) {
  if (!shots || shots.length < 3 || !region) return null;
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  const sig = await p.evaluate(async ([fs, r, vw]) => {
    const out = [];
    for (const f of fs) {
      const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + f)).blob());
      const k = im.width / vw, c = new OffscreenCanvas(Math.max(1, Math.round(r.width * k)), Math.max(1, Math.round(r.height * k))), x = c.getContext('2d');
      x.drawImage(im, r.x * k, r.y * k, r.width * k, r.height * k, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + 2 * d[i + 1] + 3 * d[i + 2];
      out.push(s / (d.length / 4));
    }
    return out;
  }, [shots.map((f) => f.d), region, vw]);
  await ctx.close();
  const t = [];
  for (let i = 1; i < sig.length; i++) if (Math.abs(sig[i] - sig[i - 1]) > 0.05) t.push(shots[i].t);
  const from = shots[0].t + 600, to = shots[shots.length - 1].t;
  const pts = [from].concat(t.filter((x) => x > from)).concat([to]);
  let max = 0; for (let i = 1; i < pts.length; i++) max = Math.max(max, pts[i] - pts[i - 1]);
  return { stall: max, cps: Math.round(t.filter((x) => x > from).length / Math.max(0.001, (to - from) / 1000)) };
}

(async () => {
  const { server, base } = await h.serve();
  /* No WebGPU: Chromium here would run it on a software GPU, far slower than any phone's graphics; the processor path (WASM) is
     what every phone can run, and what the numbers describe. */
  /* --gpu: canvases are drawn by a graphics card (SwiftShader, in the GPU process), as on phones, where a 2D canvas lives on the
     card; without it every canvas here is drawn in memory by the page's own thread. */
  const browser = await h.chromium.launch(GPU ? { args: ['--enable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] } : undefined);
  const photo = await bigPhoto(browser, base);
  const rows = [];
  const list = SCEN.filter((s) => !filter || s.id.indexOf(filter) >= 0);
  for (const s of list) {
    for (let k = 0; k < RUNS; k++) {
      let page = null;
      try {
        page = await h.open(browser, base, s.url || '/studio/', VP);
        await page.route(/huggingface\.co|hf\.co|agents\.justedit\.io|github\.com|githubusercontent/, (r) => r.abort());
        const ctx = { page, base, h, photo, root: h.ROOT };
        const prep = s.setup ? await s.setup(ctx) : null;
        if (prep && prep.skip) { rows.push({ id: s.id, skip: prep.skip }); break; }
        let region = prep && prep.region && !s.regionLate ? await prep.region() : null;
        const m = await measure(page, () => s.run(ctx, prep), !!(prep && prep.region));
        if (prep && prep.region && s.regionLate) region = await prep.region().catch(() => null);
        const om = await overlayMotion(browser, m.shots, region, h.VIEWPORTS[VP].width);
        const out = m.out; delete m.shots; delete m.out;
        rows.push(Object.assign({ id: s.id, stub: !!(prep && prep.stub) }, m, om ? { stall: om.stall, cps: om.cps } : {}));
        if (s.check && !m.err) { const bad = await s.check(ctx, out); if (bad) rows[rows.length - 1].err = 'check: ' + bad; }
      } catch (e) {
        rows.push({ id: s.id, err: 'setup: ' + String(e && e.message || e).split('\n')[0].slice(0, 160) });
      }
      if (page) await page.context().close().catch(() => {});
    }
  }
  await browser.close();
  server.close();
  const pad = (s, n) => String(s).padEnd(n);
  console.log('\nCPU ' + RATE + 'x slower, ' + VP + ' (' + h.VIEWPORTS[VP].width + 'x' + h.VIEWPORTS[VP].height + ')');
  console.log(pad('scenario', 34) + pad('run ms', 9) + pad('long n', 8) + pad('long ms', 9) + pad('longest', 9) + pad('late fr', 9) + pad('worst gap', 11) + pad('screen fps', 12) + 'overlay still (ms) / changes per s');
  for (const r of rows) {
    if (r.skip) { console.log(pad(r.id, 34) + 'skip: ' + r.skip); continue; }
    if (r.ms == null) { console.log(pad(r.id, 34) + r.err); continue; }
    console.log(pad(r.id + (r.stub ? ' *' : ''), 34) + pad(r.ms, 9) + pad(r.longN, 8) + pad(r.longMs, 9) + pad(r.longMax, 9) + pad(r.late, 9) + pad(r.gapMax, 11) + pad(r.fps, 12) + (r.stall != null ? r.stall + ' / ' + r.cps : '-') + (r.err ? '   ERROR ' + r.err : ''));
  }
  console.log('* stand-in engine (model file not on disk): the page\'s own work is real, the model is not.');
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ rate: RATE, vp: VP, rows }, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
