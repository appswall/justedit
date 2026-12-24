/* JustEdit: starts an AI model with less memory. Loaded by the workers that run onnxruntime-web (importScripts), never on
 * a page. docs/AI-MEMORY.md has the measurements.
 *
 * Why: onnxruntime-web copies a model into its WebAssembly memory to read it, keeps a second, parsed copy of every weight
 * there, and WebAssembly memory never shrinks while the worker lives. A 208 MB model took 518 MB of it before the first
 * run; on the graphics card the weights then sit in its memory too. A phone (Safari gives a page far less than its RAM)
 * ran out of memory there.
 *
 * What this does: the verified model file stays exactly as downloaded (same bytes, same SHA-256, nothing new to host).
 * Only its small index (the graph, a few MB at most) is rewritten so that every weight of 1 KB or more points at its own
 * bytes inside that same buffer, which onnxruntime-web then reads as "external data". On the graphics card the weights go
 * from the buffer straight to the card, never into WebAssembly memory (518 MB became 83 MB for the object remover); on the
 * processor they are copied once instead of three times. The answers are bit for bit the same.
 *
 *   LEAiLean.create(ort, bytes, options)  -> Promise<InferenceSession>; bytes: ArrayBuffer or Uint8Array of the model.
 *       Falls back to the plain start (the whole file, as before) when the file cannot be read this way or the engine
 *       turns it down, unless that was for lack of memory (a second, bigger try would only fail harder).
 *       LEAiLean.last: { split: bool, moved, bytes, ms } about the last start, for tests and the console.
 *   LEAiLean.split(bytes)                 -> { graph: Uint8Array, data: Uint8Array, path, moved, bytes }   (throws on a file it
 *                                            cannot read; the caller then starts the plain way)
 *   self.LE_AI_LEAN = false               switches it off (the plain start), for comparison.
 *
 * ONNX protobuf fields used: ModelProto.graph = 7; GraphProto.initializer = 5; TensorProto.raw_data = 9,
 * external_data = 13 (StringStringEntryProto: key 1, value 2), data_location = 14 (EXTERNAL = 1). Everything else is copied
 * byte for byte, in order. */
(function (g) {
  'use strict';
  if (g.LEAiLean) return;
  var MIN = 1024, PATH = 'le-weights.bin';

  function varint(b, p) {   /* -> [value, next]; exact up to 2^53 */
    var v = 0, mul = 1, c;
    do {
      if (p >= b.length) throw new Error('model file ends early');
      c = b[p++]; v += (c & 0x7f) * mul; mul *= 128;
    } while (c & 0x80);
    return [v, p];
  }
  function Out(size) { this.b = new Uint8Array(Math.max(64, size)); this.p = 0; }
  Out.prototype.room = function (n) {
    if (this.p + n <= this.b.length) return;
    var nb = new Uint8Array(Math.max(this.b.length * 2, this.p + n)); nb.set(this.b.subarray(0, this.p)); this.b = nb;
  };
  Out.prototype.varint = function (v) { this.room(10); while (v >= 128) { this.b[this.p++] = (v % 128) | 0x80; v = Math.floor(v / 128); } this.b[this.p++] = v; };
  Out.prototype.put = function (u) { this.room(u.length); this.b.set(u, this.p); this.p += u.length; };
  Out.prototype.done = function () { return this.b.subarray(0, this.p); };
  Out.prototype.len = function (field, body) { this.varint(field * 8 + 2); this.varint(body.length); this.put(body); };
  var enc = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  function ascii(s) { if (enc) return enc.encode(s); var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function entry(k, v) { var t = new Out(48); t.len(1, ascii(k)); t.len(2, ascii(v)); return t.done(); }

  /* cb(field, wire, start of value, end of value, start of field) for each field of the message in b[a, z) */
  function fields(b, a, z, cb) {
    var p = a;
    while (p < z) {
      var s = p, t = varint(b, p), f = Math.floor(t[0] / 8), w = t[0] % 8, vs, ve;
      p = t[1];
      if (w === 0) { vs = p; p = varint(b, p)[1]; ve = p; }
      else if (w === 1) { vs = p; p += 8; ve = p; }
      else if (w === 5) { vs = p; p += 4; ve = p; }
      else if (w === 2) { var l = varint(b, p); vs = l[1]; ve = vs + l[0]; p = ve; }
      else throw new Error('model file has an unknown field type');
      if (ve > z) throw new Error('model file field runs past its end');
      cb(f, w, vs, ve, s);
    }
  }
  function tensor(b, a, z, o, n) {
    var raw = null, ext = false;
    fields(b, a, z, function (f, w, vs, ve) { if (f === 9 && w === 2) raw = [vs, ve]; else if (f === 13 || f === 14) ext = true; });
    if (!raw || ext || raw[1] - raw[0] < MIN) { o.put(b.subarray(a, z)); return; }
    fields(b, a, z, function (f, w, vs, ve, s) { if (f !== 9) o.put(b.subarray(s, ve)); });
    o.len(13, entry('location', PATH));
    o.len(13, entry('offset', String(raw[0])));
    o.len(13, entry('length', String(raw[1] - raw[0])));
    o.varint(14 * 8); o.varint(1);
    n.moved++; n.bytes += raw[1] - raw[0];
  }
  function split(bytes) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), n = { moved: 0, bytes: 0 }, o = new Out(1 << 20), seen = false;
    fields(b, 0, b.length, function (f, w, vs, ve, s) {
      if (f !== 7 || w !== 2) { o.put(b.subarray(s, ve)); return; }
      seen = true;
      var gr = new Out(1 << 20);
      fields(b, vs, ve, function (gf, gw, gvs, gve, gs) {
        if (gf !== 5 || gw !== 2) { gr.put(b.subarray(gs, gve)); return; }
        var t = new Out(256); tensor(b, gvs, gve, t, n); gr.len(5, t.done());
      });
      o.len(7, gr.done());
    });
    if (!seen) throw new Error('not an ONNX model');
    return { graph: o.done().slice(), data: b, path: PATH, moved: n.moved, bytes: n.bytes };
  }
  function memoryError(e) { return /memory|alloc|RangeError|out of/i.test(String((e && e.message) || e)); }

  var api = { split: split, last: null, PATH: PATH };
  api.create = function (ort, bytes, options) {
    var t0 = Date.now(), u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), x = null;
    var plain = function () { api.last = { split: false, moved: 0, bytes: 0, ms: Date.now() - t0 }; return ort.InferenceSession.create(u8, options); };
    if (g.LE_AI_LEAN === false || !ort || !ort.InferenceSession) return plain();
    try { x = split(u8); } catch (e) { x = null; }
    if (!x || !x.moved) return plain();
    var o = {}, k;
    for (k in options || {}) o[k] = options[k];
    o.externalData = [{ path: x.path, data: x.data }];
    return ort.InferenceSession.create(x.graph, o).then(function (s) {
      api.last = { split: true, moved: x.moved, bytes: x.bytes, ms: Date.now() - t0 };
      x = null;
      return s;
    }, function (e) {
      x = null;
      if (memoryError(e)) throw e;
      return plain();
    });
  };
  g.LEAiLean = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
