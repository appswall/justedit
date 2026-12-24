/* JustEdit: MP4 video from pictures, without recording the screen (own code; module "mp4", loaded when a video is made).
   The browser's own H.264 encoder (WebCodecs) packs each frame; this file puts them into an MP4 that phones, WhatsApp,
   Instagram, QuickTime, VLC and Windows play: one avc1 track at an even frame rate, the index before the pictures.

   LE.mp4.support(w, h, fps, bitrate) -> Promise<config | null>   the encoder settings that work here, or null
   LE.mp4.encoder(config) -> { add(canvas) -> Promise, finish() -> Promise<Blob>, close(), frames() }
       add() answers when the next frame may be drawn (never more than a few frames wait). close() drops everything. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.mp4) return;

  /* ---------- Boxes ---------- */
  function u16(n) { return [n >>> 8 & 255, n & 255]; }
  function u32(n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; }
  function text(s) { return s.split('').map(function (c) { return c.charCodeAt(0); }); }
  function zeros(n) { return new Array(n).fill(0); }
  function box(type) {
    var parts = [].slice.call(arguments, 1), n = 8, at = 8;
    parts.forEach(function (p) { n += p.length; });
    var b = new Uint8Array(n);
    b.set(u32(n)); b.set(text(type), 4);
    parts.forEach(function (p) { b.set(p, at); at += p.length; });
    return b;
  }
  function list32(nums) {
    var b = new Uint8Array(nums.length * 4), v = new DataView(b.buffer);
    nums.forEach(function (n, i) { v.setUint32(i * 4, n >>> 0); });
    return b;
  }
  function runs(vals) {   /* [count, value, count, value ...] */
    var out = [];
    vals.forEach(function (v) { if (out.length && out[out.length - 1] === v) out[out.length - 2]++; else out.push(1, v); });
    return out;
  }
  var MATRIX = list32([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]);
  var PRIMARIES = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }, TRANSFER = { bt709: 1, smpte170m: 6, linear: 8, 'iec61966-2-1': 13 }, SPACE = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

  /* frames: [{ size, key, pts }] in the order they were packed; pts counts frames from 0. */
  function moov(o, frames, first) {
    var STEP = 1000, scale = Math.round(o.fps * STEP), n = frames.length, ms = Math.round(n * 1000 / o.fps);
    /* An encoder that looks ahead hands frames over out of order: the player is told when each one shows. */
    var late = frames.reduce(function (m, f, i) { return Math.max(m, i - f.pts); }, 0), mixed = frames.some(function (f, i) { return f.pts !== i; });
    var c = o.color || {}, colr = c.matrix && SPACE[c.matrix] != null ? box('colr', text('nclx'), u16(PRIMARIES[c.primaries] || 2), u16(TRANSFER[c.transfer] || 2), u16(SPACE[c.matrix]), [c.fullRange ? 128 : 0]) : [];
    var avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(o.width), u16(o.height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), [255, 255], box('avcC', o.avcC), colr);
    var stbl = [box('stsd', zeros(4), u32(1), avc1), box('stts', zeros(4), u32(1), u32(n), u32(STEP))];
    var keys = [];
    frames.forEach(function (f, i) { if (f.key) keys.push(i + 1); });
    stbl.push(box('stss', zeros(4), u32(keys.length), list32(keys)));
    if (mixed) { var r = runs(frames.map(function (f, i) { return (f.pts - i + late) * STEP; })); stbl.push(box('ctts', zeros(4), u32(r.length / 2), list32(r))); }
    /* The frames lie in runs of one second. */
    var per = Math.round(o.fps), full = Math.floor(n / per), rest = n % per, runsOf = [], at = [], pos = first;
    if (full) runsOf.push(1, per, 1);
    if (rest) runsOf.push(full + 1, rest, 1);
    frames.forEach(function (f, i) { if (i % per === 0) at.push(pos); pos += f.size; });
    stbl.push(box('stsc', zeros(4), u32(runsOf.length / 3), list32(runsOf)), box('stsz', zeros(4), u32(0), u32(n), list32(frames.map(function (f) { return f.size; }))),
      box('stco', zeros(4), u32(at.length), list32(at)));
    var minf = box('minf', box('vmhd', u32(1), zeros(8)), box('dinf', box('dref', zeros(4), u32(1), box('url ', u32(1)))), box.apply(null, ['stbl'].concat(stbl)));
    var mdia = box('mdia', box('mdhd', zeros(12), u32(scale), u32(n * STEP), u16(0x55c4), u16(0)), box('hdlr', zeros(8), text('vide'), zeros(12), text('Video'), [0]), minf);
    var edts = mixed && late ? box('edts', box('elst', zeros(4), u32(1), u32(ms), u32(late * STEP), u32(0x10000))) : [];
    var trak = box('trak', box('tkhd', u32(3), zeros(8), u32(1), zeros(4), u32(ms), zeros(8), zeros(8), MATRIX, u32(o.width * 65536), u32(o.height * 65536)), edts, mdia);
    return box('moov', box('mvhd', zeros(12), u32(1000), u32(ms), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)), trak);
  }
  function file(o, frames, parts) {
    var ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), size = frames.reduce(function (a, f) { return a + f.size; }, 0);
    var head = moov(o, frames, 0).length + ftyp.length + 8;   /* the index has one size whatever it points at */
    return new Blob([ftyp, moov(o, frames, head), new Uint8Array(u32(size + 8).concat(text('mdat')))].concat(parts), { type: 'video/mp4' });
  }

  /* ---------- The encoder ---------- */
  /* The H.264 level says how big and fast a picture is: players refuse a file whose level is too small for it. */
  function level(w, h, fps) {
    var mb = Math.ceil(w / 16) * Math.ceil(h / 16), ps = mb * fps;
    return mb <= 1620 && ps <= 40500 ? '1e' : mb <= 3600 && ps <= 108000 ? '1f' : mb <= 8192 && ps <= 245760 ? '28' : mb <= 8704 && ps <= 522240 ? '2a' : '33';
  }
  var asked = {};
  /* Asked once for each size: the browser holds the page for a moment to answer. */
  function support(w, h, fps, bitrate) {
    var key = [w, h, fps, Math.round(bitrate)].join();
    return asked[key] || (asked[key] = ask(w, h, fps, bitrate));
  }
  function ask(w, h, fps, bitrate) {
    if (typeof window.VideoEncoder !== 'function' || !VideoEncoder.isConfigSupported || typeof window.VideoFrame !== 'function') return Promise.resolve(null);
    var lv = level(w, h, fps), tries = ['6400', '4d00', '4200'].map(function (p) { return 'avc1.' + p + lv; });
    return tries.reduce(function (job, codec) {
      return job.then(function (got) {
        if (got) return got;
        var cfg = { codec: codec, width: w, height: h, bitrate: Math.round(bitrate), framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } };
        return VideoEncoder.isConfigSupported(cfg).then(function (r) { return r && r.supported ? cfg : null; }, function () { return null; });
      });
    }, Promise.resolve(null));
  }
  function encoder(cfg) {
    var frames = [], parts = [], o = { width: cfg.width, height: cfg.height, fps: cfg.framerate, avcC: null, color: null }, failed = null, n = 0, wake = null;
    function ring() { var w = wake; wake = null; if (w) w(); }
    var enc = new VideoEncoder({
      output: function (chunk, meta) {
        var d = meta && meta.decoderConfig;
        if (d && d.description && !o.avcC) {
          var b = d.description;
          o.avcC = new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0));
          o.color = d.colorSpace || null;
        }
        var data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        parts.push(data);
        frames.push({ size: data.length, key: chunk.type === 'key', pts: Math.round(chunk.timestamp * cfg.framerate / 1e6) });
        ring();
      },
      error: function (e) { failed = e || new Error('The video could not be made.'); ring(); }
    });
    enc.configure(cfg);
    function room() {
      if (failed) return Promise.reject(failed);
      if (enc.encodeQueueSize < 4) return Promise.resolve();
      return new Promise(function (res) {
        wake = res;
        if ('ondequeue' in enc) enc.addEventListener('dequeue', ring, { once: true });
        setTimeout(ring, 250);
      }).then(room);
    }
    return {
      add: function (canvas) {
        if (failed) return Promise.reject(failed);
        var f = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / cfg.framerate), duration: Math.round(1e6 / cfg.framerate) });
        try { enc.encode(f, { keyFrame: n % Math.round(cfg.framerate * 2) === 0 }); } finally { f.close(); }
        n++;
        return room();
      },
      finish: function () {
        return enc.flush().then(function () {
          if (failed) throw failed;
          if (!o.avcC || frames.length !== n) throw new Error('The video could not be made.');
          enc.close();
          return file(o, frames, parts);
        });
      },
      frames: function () { return n; },
      close: function () { parts = []; frames = []; try { if (enc.state !== 'closed') enc.close(); } catch (e) { /* closed already */ } }
    };
  }

  LE.mp4 = { support: support, encoder: encoder, level: level, _file: file };
})();
