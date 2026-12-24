/* JustEdit: smaller PNG files (docs/SITE.md "Smaller PNGs"). Browsers ignore quality when they save a PNG, so the page writes
   its own: up to 256 colours with their opacity, in a worker (le-png-small-worker.js), started with the first PNG.
     LE.pngSmall.ok                      false where the browser lacks CompressionStream or OffscreenCanvas
     LE.pngSmall.plan(quality 10..100)   -> { colors, dither }: 85 and up 256 with light dithering, 75 is 128, 55 is 64
     LE.pngSmall.make(blob, { quality, maxW }) -> Promise<{ blob, w, h, colors, exact, photo, jpeg }>
   ES2018, no dependencies. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.pngSmall) return;
  var ok = !!(global.Worker && global.OffscreenCanvas && global.CompressionStream && global.createImageBitmap);
  var worker = null, wait = {}, uid = 0, idle = 0;
  function root() { var r = document.documentElement.getAttribute('data-root') || ''; return r && r.charAt(r.length - 1) !== '/' ? r + '/' : r; }
  function stop(err) {
    clearTimeout(idle);
    if (worker) worker.terminate();
    worker = null;
    Object.keys(wait).forEach(function (k) { wait[k].rej(err || new Error('stopped')); }); wait = {};
  }
  function start() {
    if (worker) return worker;
    worker = new Worker(root() + 'assets/js/le-png-small-worker.js');
    worker.onmessage = function (e) {
      var w = wait[e.data.id]; delete wait[e.data.id];
      if (w) e.data.error ? w.rej(new Error(e.data.error)) : w.res(e.data);
      /* Let go of the worker's memory once nobody needs it. */
      clearTimeout(idle); if (!Object.keys(wait).length) idle = setTimeout(function () { stop(); }, 20000);
    };
    worker.onerror = function (e) { if (e.preventDefault) e.preventDefault(); stop(new Error('worker')); };
    return worker;
  }
  function plan(q) {
    q = +q;
    if (q >= 85) return { colors: 256, dither: true };
    if (q >= 75) return { colors: Math.round(128 + (q - 75) * 12.8), dither: false };
    return { colors: q >= 55 ? Math.round(64 + (q - 55) * 3.2) : Math.max(16, Math.round(16 + (q - 10) * 48 / 45)), dither: false };
  }
  function make(blob, o) {
    if (!ok) return Promise.reject(new Error('unsupported'));
    var p = plan(o.quality);
    return new Promise(function (res, rej) {
      clearTimeout(idle);
      var id = ++uid, w;
      try { w = start(); } catch (e) { rej(e); return; }
      wait[id] = { res: res, rej: rej };
      w.postMessage({ id: id, blob: blob, maxW: o.maxW || 0, colors: p.colors, dither: p.dither, jpegQ: Math.min(0.95, o.quality / 100) });
    });
  }
  LE.pngSmall = { ok: ok, plan: plan, make: make };
})(window);
