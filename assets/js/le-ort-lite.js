/* le-ort-lite.js: a small ONNX runner for the background remover (u2netp), built for the Yandex Games archive.
 *
 * It is the paperwall project's model reader, operator runner and WebGL2 runner (https://github.com/paperwall,
 * MIT License, Copyright (c) 2026 Manohar), joined into one classic worker script. It answers like the part of
 * onnxruntime-web that le-bgremove-worker.js uses, so the background remover needs no ort wasm files (11 MB).
 * Written by scripts/make-ort-lite.mjs: do not edit by hand.
 *
 *   self.LE_ORT_LITE.Tensor(type, data, dims)
 *   self.LE_ORT_LITE.InferenceSession.create(bytes) -> Promise<session with inputNames, outputNames, run(feeds)>
 *   self.LE_ORT_LITE.env.wasm { simd, proxy, numThreads }
 *
 * The model runs on the graphics card (WebGL2) when the worker has one, and on the processor otherwise. */
(function () {
  'use strict';
  var onnx = (function () {
// Reads ONNX model files: the graph (which operations, wired how) and its
// weights. ONNX files are Protocol Buffers; this is a small reader for just
// the parts a model needs, written from the public ONNX format description
// (onnx.proto). Pure: no DOM, so it runs anywhere.

// ---------- protocol buffers ----------

const utf8 = new TextDecoder();

/** A cursor over protobuf bytes. */
class Reader {
  constructor(bytes, start = 0, end = bytes.length) {
    this.b = bytes;
    this.pos = start;
    this.end = end;
  }

  /** An unsigned varint, as a Number (exact up to 2^53). */
  varint() {
    let n = 0;
    let mul = 1;
    for (;;) {
      if (this.pos >= this.end) throw new Error('This model file is cut short');
      const byte = this.b[this.pos++];
      n += (byte & 0x7f) * mul;
      if (byte < 0x80) return n;
      mul *= 128;
      if (mul > 2 ** 70) throw new Error('This model file is damaged');
    }
  }

  /** A signed int64 varint (two's complement over 64 bits) as a Number. */
  int64() {
    // Short ones (most) as Numbers; long ones, negative numbers among them, exactly.
    let end = this.pos;
    while (end < this.end && this.b[end] >= 0x80) end++;
    if (end - this.pos < 7) return this.varint();
    if (end >= this.end) throw new Error('This model file is cut short');
    let v = 0n;
    for (let i = end; i >= this.pos; i--) v = (v << 7n) | BigInt(this.b[i] & 0x7f);
    this.pos = end + 1;
    return Number(BigInt.asIntN(64, v));
  }

  /** The next field's number and wire type, or null at the end. */
  tag() {
    if (this.pos >= this.end) return null;
    const t = this.varint();
    return { field: Math.floor(t / 8), wire: t % 8 };
  }

  /** A length-delimited field's bounds (and skip past it). */
  span() {
    const len = this.varint();
    const start = this.pos;
    if (start + len > this.end) throw new Error('This model file is cut short');
    this.pos += len;
    return [start, start + len];
  }

  bytes() {
    const [s, e] = this.span();
    return this.b.subarray(s, e);
  }

  string() {
    return utf8.decode(this.bytes());
  }

  sub() {
    const [s, e] = this.span();
    return new Reader(this.b, s, e);
  }

  float32() {
    const v = new DataView(this.b.buffer, this.b.byteOffset + this.pos, 4).getFloat32(0, true);
    this.pos += 4;
    return v;
  }

  skip(wire) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.pos += 8;
    else if (wire === 2) this.span();
    else if (wire === 5) this.pos += 4;
    else throw new Error(`This model file uses an unknown encoding (${wire})`);
  }

  /** Repeated varints, packed (wire 2) or one at a time. */
  ints(wire, out, signed = true) {
    if (wire === 2) {
      const r = this.sub();
      while (r.pos < r.end) out.push(signed ? r.int64() : r.varint());
    } else out.push(signed ? this.int64() : this.varint());
  }

  /** Repeated floats, packed or one at a time. */
  floats(wire, out) {
    if (wire === 2) {
      const r = this.sub();
      while (r.pos < r.end) out.push(r.float32());
    } else out.push(this.float32());
  }

  /** Each field in turn: fn(field, wire, reader). */
  each(fn) {
    for (let t = this.tag(); t; t = this.tag()) {
      if (fn(t.field, t.wire) === false) this.skip(t.wire);
    }
  }
}

// ---------- ONNX messages ----------

/** ONNX element types, by number. */
const DTYPE = { FLOAT: 1, UINT8: 2, INT8: 3, INT32: 6, INT64: 7, BOOL: 9, FLOAT16: 10, DOUBLE: 11 };

/** A tensor: its shape and its values (floats as Float32Array, whole numbers as Float64Array). */
function tensor(dims, data, dtype = DTYPE.FLOAT) {
  return { dims: dims.slice(), data, dtype };
}

const isFloat = (dtype) => dtype === DTYPE.FLOAT || dtype === DTYPE.FLOAT16 || dtype === DTYPE.DOUBLE;

const size = (dims) => dims.reduce((a, b) => a * b, 1);

function halfToFloat(h) {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

/** Turn a tensor's raw little-endian bytes into values. */
function fromRaw(raw, dtype, count) {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (dtype === DTYPE.FLOAT) {
    if (raw.byteLength < count * 4) throw new Error('A weight in this model is cut short');
    // (Copied out: the bytes may not sit on a 4-byte boundary.)
    const out = new Float32Array(count);
    for (let i = 0; i < count; i++) out[i] = view.getFloat32(i * 4, true);
    return out;
  }
  const out = new Float64Array(count);
  const read = {
    [DTYPE.INT64]: (i) => Number(view.getBigInt64(i * 8, true)),
    [DTYPE.INT32]: (i) => view.getInt32(i * 4, true),
    [DTYPE.INT8]: (i) => view.getInt8(i),
    [DTYPE.UINT8]: (i) => view.getUint8(i),
    [DTYPE.BOOL]: (i) => view.getUint8(i),
    [DTYPE.DOUBLE]: (i) => view.getFloat64(i * 8, true),
    [DTYPE.FLOAT16]: (i) => halfToFloat(view.getUint16(i * 2, true)),
  }[dtype];
  if (!read) throw new Error(`This model uses an unsupported number type (${dtype})`);
  for (let i = 0; i < count; i++) out[i] = read(i);
  return isFloat(dtype) ? Float32Array.from(out) : out;
}

function readTensor(r) {
  const dims = [];
  let dtype = DTYPE.FLOAT;
  let name = '';
  let raw = null;
  let external = false;
  const floats = [];
  const ints = [];
  r.each((field, wire) => {
    if (field === 1) r.ints(wire, dims);
    else if (field === 2) dtype = r.varint();
    else if (field === 4) r.floats(wire, floats);
    else if (field === 5 || field === 7) r.ints(wire, ints);
    else if (field === 8) name = r.string();
    else if (field === 9) raw = r.bytes();
    else if (field === 10) {
      // doubles: rare; read as 64-bit values
      const sub = wire === 2 ? r.sub() : null;
      if (sub) for (; sub.pos < sub.end; sub.pos += 8) floats.push(new DataView(sub.b.buffer, sub.b.byteOffset + sub.pos, 8).getFloat64(0, true));
      else r.skip(wire);
    } else if (field === 14) external = r.varint() === 1;
    else return false;
  });
  if (external) throw new Error('This model keeps its weights in another file');
  const count = size(dims);
  let data;
  if (raw) data = fromRaw(raw, dtype, count);
  else if (isFloat(dtype)) data = Float32Array.from(floats);
  else data = Float64Array.from(ints);
  if (data.length !== count) throw new Error(`Weight ${name || '(unnamed)'} has ${data.length} values, expected ${count}`);
  return { name, ...tensor(dims, data, isFloat(dtype) ? DTYPE.FLOAT : dtype) };
}

const ATTR = { FLOAT: 1, INT: 2, STRING: 3, TENSOR: 4, FLOATS: 6, INTS: 7, STRINGS: 8 };

function readAttribute(r) {
  let name = '';
  let type = 0;
  const v = { f: 0, i: 0, s: '', t: null, floats: [], ints: [], strings: [] };
  r.each((field, wire) => {
    if (field === 1) name = r.string();
    else if (field === 20) type = r.varint();
    else if (field === 2) v.f = r.float32();
    else if (field === 3) v.i = r.int64();
    else if (field === 4) v.s = r.string();
    else if (field === 5) v.t = readTensor(r.sub());
    else if (field === 7) r.floats(wire, v.floats);
    else if (field === 8) r.ints(wire, v.ints);
    else if (field === 9) v.strings.push(r.string());
    else return false;
  });
  // (Old files may leave the type out: go by what's there.)
  if (!type) type = v.t ? ATTR.TENSOR : v.ints.length ? ATTR.INTS : v.floats.length ? ATTR.FLOATS : v.strings.length ? ATTR.STRINGS : v.s ? ATTR.STRING : v.f ? ATTR.FLOAT : ATTR.INT;
  const value = {
    [ATTR.FLOAT]: v.f, [ATTR.INT]: v.i, [ATTR.STRING]: v.s, [ATTR.TENSOR]: v.t,
    [ATTR.FLOATS]: v.floats, [ATTR.INTS]: v.ints, [ATTR.STRINGS]: v.strings,
  }[type];
  return { name, value };
}

function readNode(r) {
  const node = { opType: '', name: '', domain: '', inputs: [], outputs: [], attrs: {} };
  r.each((field) => {
    if (field === 1) node.inputs.push(r.string());
    else if (field === 2) node.outputs.push(r.string());
    else if (field === 3) node.name = r.string();
    else if (field === 4) node.opType = r.string();
    else if (field === 7) node.domain = r.string();
    else if (field === 5) {
      const a = readAttribute(r.sub());
      node.attrs[a.name] = a.value;
    } else return false;
  });
  return node;
}

/** A graph input or output's type: TypeProto → tensor_type → elem_type, shape → dims (a number, or a name for a size that varies). */
function readType(r, info) {
  r.each((field) => {
    if (field !== 1) return false; // tensor_type
    const t = r.sub();
    t.each((f) => {
      if (f === 1) info.dtype = t.varint();
      else if (f === 2) {
        info.shape = [];
        const s = t.sub();
        s.each((g) => {
          if (g !== 1) return false;
          const d = s.sub();
          let dim = null;
          d.each((h) => {
            if (h === 1) dim = d.int64();
            else if (h === 2) dim = d.string();
            else return false;
          });
          info.shape.push(dim);
        });
      } else return false;
    });
  });
}

function readValue(r) {
  const info = { name: '', dtype: 0, shape: null };
  r.each((field) => {
    if (field === 1) info.name = r.string();
    else if (field === 2) readType(r.sub(), info);
    else return false;
  });
  return info;
}

function readGraph(r) {
  const graph = { name: '', nodes: [], initializers: new Map(), inputs: [], outputs: [] };
  r.each((field) => {
    if (field === 1) graph.nodes.push(readNode(r.sub()));
    else if (field === 2) graph.name = r.string();
    else if (field === 5) {
      const t = readTensor(r.sub());
      graph.initializers.set(t.name, t);
    } else if (field === 11) graph.inputs.push(readValue(r.sub()));
    else if (field === 12) graph.outputs.push(readValue(r.sub()));
    else return false;
  });
  // Inputs that are really weights (older files list both) aren't asked for.
  graph.inputs = graph.inputs.filter((i) => !graph.initializers.has(i.name));
  return graph;
}

/**
 * Read an ONNX model from its bytes: { irVersion, opset, producer, graph }.
 * graph: { nodes: [{ opType, inputs, outputs, attrs }], initializers: Map,
 * inputs: [{ name, shape }], outputs: [...] }.
 */
function readModel(bytes) {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  const r = new Reader(bytes);
  const model = { irVersion: 0, opset: {}, producer: '', graph: null };
  r.each((field) => {
    if (field === 1) model.irVersion = r.varint();
    else if (field === 2) model.producer = r.string();
    else if (field === 7) model.graph = readGraph(r.sub());
    else if (field === 8) {
      const o = r.sub();
      let domain = '';
      let version = 0;
      o.each((f) => {
        if (f === 1) domain = o.string();
        else if (f === 2) version = o.varint();
        else return false;
      });
      model.opset[domain || 'ai.onnx'] = version;
    } else return false;
  });
  if (!model.graph) throw new Error("This isn't an ONNX model");
  return model;
}

/** Which operations a model uses, and how often (to check it can run). */
function opsUsed(model) {
  const counts = {};
  for (const n of model.graph.nodes) counts[n.opType] = (counts[n.opType] || 0) + 1;
  return counts;
}

// ---------- writing (for tests, and for making tiny models) ----------

/** Builds protobuf bytes, field by field. */
class Writer {
  constructor() {
    this.parts = [];
    this.length = 0;
  }

  raw(bytes) {
    this.parts.push(bytes);
    this.length += bytes.length;
    return this;
  }

  varint(n) {
    // (Negative numbers as 64-bit two's complement, like int64 fields.)
    let v = n < 0 ? BigInt.asUintN(64, BigInt(n)) : BigInt(n);
    const out = [];
    do {
      let byte = Number(v & 0x7fn);
      v >>= 7n;
      if (v) byte |= 0x80;
      out.push(byte);
    } while (v);
    return this.raw(Uint8Array.from(out));
  }

  tag(field, wire) {
    return this.varint(field * 8 + wire);
  }

  int(field, n) {
    return this.tag(field, 0).varint(n);
  }

  bytes(field, bytes) {
    return this.tag(field, 2).varint(bytes.length).raw(bytes);
  }

  string(field, s) {
    return this.bytes(field, new TextEncoder().encode(s));
  }

  message(field, w) {
    return this.bytes(field, w.finish());
  }

  float(field, f) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setFloat32(0, f, true);
    return this.tag(field, 5).raw(b);
  }

  packedInts(field, list) {
    const w = new Writer();
    for (const n of list) w.varint(n);
    return this.message(field, w);
  }

  finish() {
    const out = new Uint8Array(this.length);
    let at = 0;
    for (const p of this.parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
}

/** A tensor message: floats go as raw bytes, whole numbers as int64s. */
function writeTensor(name, dims, values, dtype = DTYPE.FLOAT) {
  const w = new Writer().packedInts(1, dims).int(2, dtype).string(8, name);
  if (dtype === DTYPE.FLOAT) {
    const raw = new Uint8Array(values.length * 4);
    const v = new DataView(raw.buffer);
    values.forEach((x, i) => v.setFloat32(i * 4, x, true));
    w.bytes(9, raw);
  } else w.packedInts(7, values);
  return w;
}

function writeAttribute(name, value) {
  const w = new Writer().string(1, name);
  if (value && value.dims) return w.message(5, writeTensor('', value.dims, [...value.data], value.dtype)).int(20, ATTR.TENSOR);
  if (typeof value === 'string') return w.string(4, value).int(20, ATTR.STRING);
  if (value && typeof value.f === 'number') return w.float(2, value.f).int(20, ATTR.FLOAT);
  if (Array.isArray(value)) {
    if (value.every(Number.isInteger)) return w.packedInts(8, value).int(20, ATTR.INTS);
    for (const f of value) w.float(7, f);
    return w.int(20, ATTR.FLOATS);
  }
  if (Number.isInteger(value)) return w.int(3, value).int(20, ATTR.INT);
  return w.float(2, value).int(20, ATTR.FLOAT);
}

function writeValue(name, shape, dtype = DTYPE.FLOAT) {
  const dims = new Writer();
  for (const d of shape) dims.message(1, typeof d === 'string' ? new Writer().string(2, d) : new Writer().int(1, d));
  const tt = new Writer().int(1, dtype).message(2, dims);
  return new Writer().string(1, name).message(2, new Writer().message(1, tt));
}

/**
 * Write a model as ONNX bytes. spec: { opset, inputs: [{ name, shape }],
 * outputs: [{ name, shape }], nodes: [{ op, inputs, outputs, attrs }],
 * weights: [{ name, dims, data, dtype? }] }. (A whole-number float
 * attribute, like 1.0, goes as { f: 1 }: plain whole numbers are ints.)
 */
function writeModel({ opset = 11, inputs, outputs, nodes, weights = [], name = 'tiny' }) {
  const g = new Writer();
  for (const n of nodes) {
    const nw = new Writer();
    for (const i of n.inputs) nw.string(1, i);
    for (const o of n.outputs) nw.string(2, o);
    nw.string(4, n.op);
    for (const [k, v] of Object.entries(n.attrs || {})) nw.message(5, writeAttribute(k, v));
    g.message(1, nw);
  }
  g.string(2, name);
  for (const t of weights) g.message(5, writeTensor(t.name, t.dims, [...t.data], t.dtype));
  for (const i of inputs) g.message(11, writeValue(i.name, i.shape));
  for (const o of outputs) g.message(12, writeValue(o.name, o.shape));
  return new Writer().int(1, 7).string(2, 'paperwall').message(7, g).message(8, new Writer().string(1, '').int(2, opset)).finish();
}

    return { tensor: tensor, DTYPE: DTYPE, isFloat: isFloat, readModel: readModel };
  })();
  var ops = (function () {
    var tensor = onnx.tensor, DTYPE = onnx.DTYPE, isFloat = onnx.isFloat;
// Runs ONNX models: the operations a small image model needs, on plain typed
// arrays, written from the public ONNX operator descriptions. Pure: no DOM.
// Big convolutions are done a slice at a time, so a page can stay responsive
// (it passes `pause`), show progress and stop early.


const size = (dims) => dims.reduce((a, b) => a * b, 1);
const floats = (dims, data) => tensor(dims, data || new Float32Array(size(dims)), DTYPE.FLOAT);
const ints = (dims, list) => tensor(dims, Float64Array.from(list), DTYPE.INT64);

/** A tensor's values as plain whole numbers (shapes, indices and the like). */
const intList = (t) => (t ? Array.from(t.data, (v) => Math.trunc(v)) : []);

/** Where a value's own axis lands, for negative axes. */
const axisOf = (axis, rank) => (axis < 0 ? axis + rank : axis);

// ---------- element-wise ----------

function unary(fn) {
  return (x) => {
    const out = new Float32Array(x.data.length);
    for (let i = 0; i < out.length; i++) out[i] = fn(x.data[i]);
    return [tensor(x.dims, out, x.dtype === DTYPE.INT64 ? DTYPE.FLOAT : x.dtype)];
  };
}

/** The shape two shapes broadcast to (numpy rules). */
function broadcastShape(a, b) {
  const rank = Math.max(a.length, b.length);
  const out = [];
  for (let i = 0; i < rank; i++) {
    const da = a[a.length - rank + i] ?? 1;
    const db = b[b.length - rank + i] ?? 1;
    if (da !== db && da !== 1 && db !== 1) throw new Error(`Shapes ${a} and ${b} don't fit together`);
    out.push(da === 1 ? db : da);
  }
  return out;
}

/** For each output position, where it reads from in a broadcast input. */
function strideMap(dims, outDims) {
  const rank = outDims.length;
  const strides = new Array(rank).fill(0);
  let s = 1;
  for (let i = dims.length - 1; i >= 0; i--) {
    const o = rank - dims.length + i;
    strides[o] = dims[i] === 1 ? 0 : s;
    s *= dims[i];
  }
  return strides;
}

function binary(fn) {
  return (a, b) => {
    const dims = broadcastShape(a.dims, b.dims);
    const n = size(dims);
    const floaty = isFloat(a.dtype) || isFloat(b.dtype);
    const out = floaty ? new Float32Array(n) : new Float64Array(n);
    const A = a.data;
    const B = b.data;
    if (A.length === n && B.length === n) for (let i = 0; i < n; i++) out[i] = fn(A[i], B[i]);
    else if (B.length === 1) for (let i = 0, v = B[0]; i < n; i++) out[i] = fn(A[i], v);
    else if (A.length === 1) for (let i = 0, v = A[0]; i < n; i++) out[i] = fn(v, B[i]);
    else {
      const sa = strideMap(a.dims, dims);
      const sb = strideMap(b.dims, dims);
      const idx = new Array(dims.length).fill(0);
      let ia = 0;
      let ib = 0;
      for (let i = 0; i < n; i++) {
        out[i] = fn(A[ia], B[ib]);
        // Count up the position, last axis first.
        for (let d = dims.length - 1; d >= 0; d--) {
          idx[d]++;
          ia += sa[d];
          ib += sb[d];
          if (idx[d] < dims[d]) break;
          ia -= sa[d] * dims[d];
          ib -= sb[d] * dims[d];
          idx[d] = 0;
        }
      }
    }
    return [tensor(dims, out, floaty ? DTYPE.FLOAT : a.dtype)];
  };
}

const intDiv = (a, b) => Math.trunc(a / b);

// ---------- convolution and pooling ----------

/** Padding for each side of each spatial axis: [top, left, bottom, right] for 2-D. */
function padsFor(attrs, inSize, kernel, strides, dilations) {
  const n = inSize.length;
  const mode = attrs.auto_pad || 'NOTSET';
  if (mode === 'NOTSET') return attrs.pads?.length ? attrs.pads.slice() : new Array(2 * n).fill(0);
  if (mode === 'VALID') return new Array(2 * n).fill(0);
  const pads = new Array(2 * n).fill(0);
  for (let i = 0; i < n; i++) {
    const out = Math.ceil(inSize[i] / strides[i]);
    const total = Math.max(0, (out - 1) * strides[i] + (kernel[i] - 1) * dilations[i] + 1 - inSize[i]);
    const small = Math.floor(total / 2);
    pads[i] = mode === 'SAME_LOWER' ? total - small : small;
    pads[i + n] = total - pads[i];
  }
  return pads;
}

/** Each 2-D plane of x copied into a zero border (so convolutions needn't check edges). */
function padPlanes(x, C, H, W, top, left, bottom, right) {
  if (!top && !left && !bottom && !right) return { data: x, PH: H, PW: W };
  const PH = H + top + bottom;
  const PW = W + left + right;
  const out = new Float32Array(C * PH * PW);
  for (let c = 0; c < C; c++) {
    for (let y = 0; y < H; y++) {
      const src = (c * H + y) * W;
      out.set(x.subarray(src, src + W), (c * PH + y + top) * PW + left);
    }
  }
  return { data: out, PH, PW };
}

const BAND = 32; // rows

/** One input plane's 3×3 kernel (stride 1, any dilation) added into rows y0..y1 of one output plane. */
function taps3x3(o, ob, P, pc, W, w, y0, y1, OW, PW, dh, dw) {
  const a0 = W[w], a1 = W[w + 1], a2 = W[w + 2], a3 = W[w + 3], a4 = W[w + 4], a5 = W[w + 5], a6 = W[w + 6], a7 = W[w + 7], a8 = W[w + 8];
  const d2 = 2 * dw;
  for (let oy = y0; oy < y1; oy++) {
    const r = pc + oy * PW;
    const s = r + dh * PW;
    const t = s + dh * PW;
    const orow = ob + oy * OW;
    for (let x = 0; x < OW; x++) {
      o[orow + x] += a0 * P[r + x] + a1 * P[r + x + dw] + a2 * P[r + x + d2] +
        a3 * P[s + x] + a4 * P[s + x + dw] + a5 * P[s + x + d2] +
        a6 * P[t + x] + a7 * P[t + x + dw] + a8 * P[t + x + d2];
    }
  }
}

/** Any kernel, stride and dilation: one input plane into rows y0..y1 of one output plane. */
function taps(o, ob, P, pc, W, wb, y0, y1, OW, PW, KH, KW, sh, sw, dh, dw) {
  for (let ky = 0; ky < KH; ky++) {
    for (let kx = 0; kx < KW; kx++) {
      const wv = W[wb + ky * KW + kx];
      if (wv === 0) continue;
      for (let oy = y0; oy < y1; oy++) {
        const r = pc + (oy * sh + ky * dh) * PW + kx * dw;
        const orow = ob + oy * OW;
        if (sw === 1) for (let ox = 0; ox < OW; ox++) o[orow + ox] += wv * P[r + ox];
        else for (let ox = 0; ox < OW; ox++) o[orow + ox] += wv * P[r + ox * sw];
      }
    }
  }
}

/** The same for two output planes at once (about twice as fast: the input is read once). */
function taps3x3Pair(o, ob, ob2, P, pc, W, w, v, y0, y1, OW, PW, dh, dw) {
  const a0 = W[w], a1 = W[w + 1], a2 = W[w + 2], a3 = W[w + 3], a4 = W[w + 4], a5 = W[w + 5], a6 = W[w + 6], a7 = W[w + 7], a8 = W[w + 8];
  const b0 = W[v], b1 = W[v + 1], b2 = W[v + 2], b3 = W[v + 3], b4 = W[v + 4], b5 = W[v + 5], b6 = W[v + 6], b7 = W[v + 7], b8 = W[v + 8];
  const d2 = 2 * dw;
  for (let oy = y0; oy < y1; oy++) {
    const r = pc + oy * PW;
    const s = r + dh * PW;
    const t = s + dh * PW;
    const orow = ob + oy * OW;
    const orow2 = ob2 + oy * OW;
    for (let x = 0; x < OW; x++) {
      const p0 = P[r + x], p1 = P[r + x + dw], p2 = P[r + x + d2];
      const p3 = P[s + x], p4 = P[s + x + dw], p5 = P[s + x + d2];
      const p6 = P[t + x], p7 = P[t + x + dw], p8 = P[t + x + d2];
      o[orow + x] += a0 * p0 + a1 * p1 + a2 * p2 + a3 * p3 + a4 * p4 + a5 * p5 + a6 * p6 + a7 * p7 + a8 * p8;
      o[orow2 + x] += b0 * p0 + b1 * p1 + b2 * p2 + b3 * p3 + b4 * p4 + b5 * p5 + b6 * p6 + b7 * p7 + b8 * p8;
    }
  }
}

/** A 2-D window's padding, strides, dilations and output size (for convolutions and pooling). */
function windowGeometry(dims, kernel, attrs, ceil = false) {
  if (dims.length !== 4) throw new Error('Only 2-D convolutions and pooling are supported');
  const [, , H, W] = dims;
  const [KH, KW] = kernel;
  const [sh, sw] = attrs.strides?.length ? attrs.strides : [1, 1];
  const [dh, dw] = attrs.dilations?.length ? attrs.dilations : [1, 1];
  const pads = padsFor(attrs, [H, W], [KH, KW], [sh, sw], [dh, dw]);
  const [pt, pl, pb, pr] = pads;
  const round = ceil ? Math.ceil : Math.floor;
  let OH = round((H + pt + pb - (KH - 1) * dh - 1) / sh) + 1;
  let OW = round((W + pl + pr - (KW - 1) * dw - 1) / sw) + 1;
  // (With ceil_mode, a last window must still start inside the input or its padding.)
  if (ceil && (OH - 1) * sh >= H + pt) OH--;
  if (ceil && (OW - 1) * sw >= W + pl) OW--;
  return { KH, KW, sh, sw, dh, dw, pads, OH, OW };
}

/** A convolution's shapes: input N×C×H×W, weights M×CG×KH×KW, and what comes out. */
function convGeometry(xDims, wDims, attrs = {}) {
  const [N, C, H, W] = xDims;
  const [M, CG] = wDims;
  const group = attrs.group || 1;
  if (wDims.length !== 4 || CG * group !== C) throw new Error('Convolution weights don\'t fit the input');
  return { N, C, H, W, M, CG, group, ...windowGeometry(xDims, wDims.slice(2), attrs) };
}

/** A pooling window's shapes. */
function poolGeometry(xDims, attrs) {
  const [N, C, H, W] = xDims;
  return { N, C, H, W, ...windowGeometry(xDims, attrs.kernel_shape, attrs, !!attrs.ceil_mode) };
}

/**
 * Plan a 2-D convolution: shapes and a `step(from, to)` that computes output
 * channels from..to (so it can be done in slices). Inputs NCHW, weights
 * [M, C/group, kH, kW].
 */
function convPlan(x, w, b, attrs = {}) {
  const { N, C, H, W, M, CG, KH, KW, group, sh, dh, dw, sw, pads: [pt, pl, pb, pr], OH, OW } = convGeometry(x.dims, w.dims, attrs);
  const out = floats([N, M, OH, OW]);
  const MG = M / group;
  const plane = OH * OW;
  const Wt = w.data;
  const bias = b?.data;
  const padded = [];
  for (let n = 0; n < N; n++) padded.push(padPlanes(x.data.subarray(n * C * H * W, (n + 1) * C * H * W), C, H, W, pt, pl, pb, pr));
  const { PH, PW } = padded[0];
  const o = out.data;
  // Output channels from..to, for every image in the batch.
  const fast = KH === 3 && KW === 3 && sh === 1 && sw === 1;
  // Output channels from..to, rows ya..yb, for every image in the batch.
  const step = (from, to, ya = 0, yb = OH) => {
    for (let n = 0; n < N; n++) {
      const P = padded[n].data;
      for (let m = from; m < to;) {
        const g = Math.floor(m / MG);
        // 3×3 kernels go two output channels at a time (each input read once for both).
        const two = fast && m + 1 < to && Math.floor((m + 1) / MG) === g;
        const ob = (n * M + m) * plane;
        o.fill(bias ? bias[m] : 0, ob + ya * OW, ob + yb * OW);
        if (two) o.fill(bias ? bias[m + 1] : 0, ob + plane + ya * OW, ob + plane + yb * OW);
        // A band of rows at a time, through every input channel, so the
        // output being added to stays in the processor's cache.
        for (let y0 = ya; y0 < yb; y0 += BAND) {
          const y1 = Math.min(yb, y0 + BAND);
          for (let cg = 0; cg < CG; cg++) {
            const pc = (g * CG + cg) * PH * PW;
            const wb = (m * CG + cg) * KH * KW;
            if (two) taps3x3Pair(o, ob, ob + plane, P, pc, Wt, wb, wb + CG * 9, y0, y1, OW, PW, dh, dw);
            else if (fast) taps3x3(o, ob, P, pc, Wt, wb, y0, y1, OW, PW, dh, dw);
            else taps(o, ob, P, pc, Wt, wb, y0, y1, OW, PW, KH, KW, sh, sw, dh, dw);
          }
        }
        m += two ? 2 : 1;
      }
    }
  };
  return { out, channels: M, rows: OH, step, work: N * M * plane * CG * KH * KW };
}

function conv(x, w, b, attrs) {
  const plan = convPlan(x, w, b, attrs);
  plan.step(0, plan.channels);
  return [plan.out];
}

function pool(kind) {
  return (x, attrs) => {
    const { N, C, H, W, KH, KW, sh, sw, dh, dw, pads: [pt, pl, pb, pr], OH, OW } = poolGeometry(x.dims, attrs);
    const out = floats([N, C, OH, OW]);
    const X = x.data;
    const o = out.data;
    const countPad = !!attrs.count_include_pad;
    for (let nc = 0; nc < N * C; nc++) {
      const ib = nc * H * W;
      for (let oy = 0; oy < OH; oy++) {
        for (let ox = 0; ox < OW; ox++) {
          let best = -Infinity;
          let sum = 0;
          let count = 0;
          let padCount = 0;
          for (let ky = 0; ky < KH; ky++) {
            const iy = oy * sh - pt + ky * dh;
            for (let kx = 0; kx < KW; kx++) {
              const ix = ox * sw - pl + kx * dw;
              if (iy < 0 || iy >= H || ix < 0 || ix >= W) {
                // (Padding counts for averages only inside the padded area.)
                if (iy < H + pb && ix < W + pr) padCount++;
                continue;
              }
              const v = X[ib + iy * W + ix];
              if (v > best) best = v;
              sum += v;
              count++;
            }
          }
          o[(nc * OH + oy) * OW + ox] = kind === 'max' ? best : sum / Math.max(1, countPad ? count + padCount : count);
        }
      }
    }
    return [out];
  };
}

function globalAveragePool(x) {
  const [N, C] = x.dims;
  const plane = size(x.dims.slice(2));
  const out = floats([N, C, ...x.dims.slice(2).map(() => 1)]);
  for (let i = 0; i < N * C; i++) {
    let s = 0;
    for (let j = 0; j < plane; j++) s += x.data[i * plane + j];
    out.data[i] = s / plane;
  }
  return [out];
}

function batchNorm(x, scale, bias, mean, variance, attrs) {
  const eps = attrs.epsilon ?? 1e-5;
  const [N, C] = x.dims;
  const plane = size(x.dims.slice(2));
  const out = new Float32Array(x.data.length);
  for (let n = 0; n < N; n++) {
    for (let c = 0; c < C; c++) {
      const k = scale.data[c] / Math.sqrt(variance.data[c] + eps);
      const s = bias.data[c] - mean.data[c] * k;
      const base = (n * C + c) * plane;
      for (let i = 0; i < plane; i++) out[base + i] = x.data[base + i] * k + s;
    }
  }
  return [floats(x.dims, out)];
}

// ---------- resizing ----------

/**
 * Where an output position samples the input, for each way of lining the two
 * up (ONNX's coordinate_transformation_mode).
 */
function sourceCoord(mode, outPos, scale, inLen, outLen) {
  switch (mode) {
    case 'align_corners': return outLen === 1 ? 0 : (outPos * (inLen - 1)) / (outLen - 1);
    case 'asymmetric': return outPos / scale;
    case 'pytorch_half_pixel': return outLen > 1 ? (outPos + 0.5) / scale - 0.5 : 0;
    case 'tf_half_pixel_for_nn': return (outPos + 0.5) / scale;
    default: return (outPos + 0.5) / scale - 0.5; // half_pixel
  }
}

/** For one axis: each output position's two input neighbours and the weight of the second. */
function linearTaps(mode, scale, inLen, outLen) {
  const lo = new Int32Array(outLen);
  const hi = new Int32Array(outLen);
  const t = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    let s = sourceCoord(mode, i, scale, inLen, outLen);
    s = Math.min(Math.max(s, 0), inLen - 1);
    const f = Math.floor(s);
    lo[i] = f;
    hi[i] = Math.min(f + 1, inLen - 1);
    t[i] = s - f;
  }
  return { lo, hi, t };
}

function nearestIndex(mode, rounding, scale, inLen, outLen) {
  const idx = new Int32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const s = sourceCoord(mode, i, scale, inLen, outLen);
    let k;
    if (rounding === 'floor') k = Math.floor(s);
    else if (rounding === 'ceil') k = Math.ceil(s);
    else if (rounding === 'round_prefer_ceil') k = Math.floor(s + 0.5);
    else k = Math.ceil(s - 0.5); // round_prefer_floor (the default)
    idx[i] = Math.min(Math.max(k, 0), inLen - 1);
  }
  return idx;
}

/**
 * Resize the last two axes of x to OH×OW (the others must stay the same).
 * mode: 'linear' or 'nearest'.
 */
function resize2d(x, OH, OW, { mode = 'linear', coord = 'half_pixel', nearest = 'round_prefer_floor', scaleH = OH / x.dims.at(-2), scaleW = OW / x.dims.at(-1) } = {}) {
  const H = x.dims.at(-2);
  const W = x.dims.at(-1);
  const planes = size(x.dims.slice(0, -2));
  const out = floats([...x.dims.slice(0, -2), OH, OW]);
  const X = x.data;
  const o = out.data;
  if (mode === 'nearest') {
    const ys = nearestIndex(coord, nearest, scaleH, H, OH);
    const xs = nearestIndex(coord, nearest, scaleW, W, OW);
    for (let p = 0; p < planes; p++) {
      for (let oy = 0; oy < OH; oy++) {
        const row = p * H * W + ys[oy] * W;
        const orow = (p * OH + oy) * OW;
        for (let ox = 0; ox < OW; ox++) o[orow + ox] = X[row + xs[ox]];
      }
    }
    return out;
  }
  const ty = linearTaps(coord, scaleH, H, OH);
  const tx = linearTaps(coord, scaleW, W, OW);
  for (let p = 0; p < planes; p++) {
    const base = p * H * W;
    for (let oy = 0; oy < OH; oy++) {
      const r0 = base + ty.lo[oy] * W;
      const r1 = base + ty.hi[oy] * W;
      const fy = ty.t[oy];
      const orow = (p * OH + oy) * OW;
      for (let ox = 0; ox < OW; ox++) {
        const a = tx.lo[ox];
        const b = tx.hi[ox];
        const fx = tx.t[ox];
        const top = X[r0 + a] + (X[r0 + b] - X[r0 + a]) * fx;
        const bottom = X[r1 + a] + (X[r1 + b] - X[r1 + a]) * fx;
        o[orow + ox] = top + (bottom - top) * fy;
      }
    }
  }
  return out;
}

function resizeOp(x, roi, scales, sizes, attrs) {
  // (Opset 10 has just X and scales.)
  if (scales === undefined && roi && !sizes) {
    scales = roi;
    roi = null;
  }
  const rank = x.dims.length;
  let outDims;
  let sc;
  if (sizes && sizes.data.length) {
    outDims = intList(sizes);
    sc = outDims.map((d, i) => d / x.dims[i]);
  } else {
    sc = Array.from(scales.data);
    outDims = x.dims.map((d, i) => Math.floor(d * sc[i]));
  }
  for (let i = 0; i < rank - 2; i++) {
    if (outDims[i] !== x.dims[i]) throw new Error('Only resizing the last two axes is supported');
  }
  const mode = attrs.mode === 'nearest' ? 'nearest' : attrs.mode === 'cubic' ? null : 'linear';
  if (!mode) throw new Error('Cubic resizing is not supported');
  return [resize2d(x, outDims[rank - 2], outDims[rank - 1], {
    mode,
    coord: attrs.coordinate_transformation_mode || 'half_pixel',
    nearest: attrs.nearest_mode || 'round_prefer_floor',
    scaleH: sc[rank - 2],
    scaleW: sc[rank - 1],
  })];
}

function upsample(x, scales, attrs) {
  // (Opset 7 and before: scales as an attribute.)
  const sc = scales ? Array.from(scales.data) : attrs.scales;
  const rank = x.dims.length;
  const mode = attrs.mode === 'linear' || attrs.mode === 'bilinear' ? 'linear' : 'nearest';
  return [resize2d(x, Math.floor(x.dims[rank - 2] * sc[rank - 2]), Math.floor(x.dims[rank - 1] * sc[rank - 1]), {
    mode, coord: 'asymmetric', nearest: 'floor', scaleH: sc[rank - 2], scaleW: sc[rank - 1],
  })];
}

/**
 * The output size and sampling of a 4-D Resize or Upsample node that only
 * resizes the last two axes, or null if it isn't one.
 */
function resizeTarget(op, dims, args, a) {
  let OH;
  let OW;
  let scaleH;
  let scaleW;
  if (op === 'Upsample') {
    const sc = args[1] ? Array.from(args[1].data) : a.scales;
    if (!sc || sc[0] !== 1 || sc[1] !== 1) return null;
    [scaleH, scaleW] = [sc[2], sc[3]];
    OH = Math.floor(dims[2] * scaleH);
    OW = Math.floor(dims[3] * scaleW);
    const mode = a.mode === 'linear' || a.mode === 'bilinear' ? 'linear' : 'nearest';
    return { OH, OW, scaleH, scaleW, mode, coord: 'asymmetric', nearest: 'floor' };
  }
  let [, roi, scales, sizes] = args;
  if (scales === undefined && roi && !sizes) {
    scales = roi;
    roi = null;
  }
  if (sizes && sizes.data.length) {
    const s = Array.from(sizes.data, Math.trunc);
    if (s[0] !== dims[0] || s[1] !== dims[1]) return null;
    [OH, OW] = [s[2], s[3]];
    scaleH = OH / dims[2];
    scaleW = OW / dims[3];
  } else if (scales && scales.data.length === 4) {
    const sc = Array.from(scales.data);
    if (sc[0] !== 1 || sc[1] !== 1) return null;
    [scaleH, scaleW] = [sc[2], sc[3]];
    OH = Math.floor(dims[2] * scaleH);
    OW = Math.floor(dims[3] * scaleW);
  } else return null;
  if (a.mode === 'cubic' || (a.coordinate_transformation_mode || 'half_pixel') === 'tf_crop_and_resize') return null;
  return { OH, OW, scaleH, scaleW, mode: a.mode === 'nearest' ? 'nearest' : 'linear', coord: a.coordinate_transformation_mode || 'half_pixel', nearest: a.nearest_mode || 'round_prefer_floor' };
}

// ---------- shapes ----------

function concat(attrs, ...xs) {
  // (Empty parts add nothing, unless every part is empty.)
  const some = xs.filter((t) => size(t.dims) > 0);
  if (some.length) xs = some;
  const rank = xs[0].dims.length;
  const axis = axisOf(attrs.axis ?? 0, rank);
  const dims = xs[0].dims.slice();
  dims[axis] = xs.reduce((s, t) => s + t.dims[axis], 0);
  const floaty = xs.some((t) => isFloat(t.dtype));
  const out = floaty ? new Float32Array(size(dims)) : new Float64Array(size(dims));
  const outer = size(dims.slice(0, axis));
  const inner = size(dims.slice(axis + 1));
  let at = 0;
  for (let o = 0; o < outer; o++) {
    for (const t of xs) {
      const len = t.dims[axis] * inner;
      out.set(t.data.subarray(o * len, (o + 1) * len), at);
      at += len;
    }
  }
  return [tensor(dims, out, floaty ? DTYPE.FLOAT : xs[0].dtype)];
}

function gather(x, indices, attrs) {
  const rank = x.dims.length;
  const axis = axisOf(attrs.axis || 0, rank);
  const idx = intList(indices).map((i) => (i < 0 ? i + x.dims[axis] : i));
  const dims = [...x.dims.slice(0, axis), ...indices.dims, ...x.dims.slice(axis + 1)];
  const outer = size(x.dims.slice(0, axis));
  const inner = size(x.dims.slice(axis + 1));
  const out = new x.data.constructor(size(dims));
  let at = 0;
  for (let o = 0; o < outer; o++) {
    for (const i of idx) {
      const src = (o * x.dims[axis] + i) * inner;
      out.set(x.data.subarray(src, src + inner), at);
      at += inner;
    }
  }
  return [tensor(dims, out, x.dtype)];
}

function unsqueeze(x, axesIn, attrs) {
  const axes = axesIn ? intList(axesIn) : attrs.axes;
  const rank = x.dims.length + axes.length;
  const dims = x.dims.slice();
  for (const a of axes.map((a) => axisOf(a, rank)).sort((p, q) => p - q)) dims.splice(a, 0, 1);
  return [tensor(dims, x.data, x.dtype)];
}

function squeeze(x, axesIn, attrs) {
  const axes = (axesIn ? intList(axesIn) : attrs.axes || []).map((a) => axisOf(a, x.dims.length));
  const dims = x.dims.filter((d, i) => (axes.length ? !axes.includes(i) : d !== 1));
  return [tensor(dims, x.data, x.dtype)];
}

function reshape(x, shape) {
  const want = intList(shape).map((d, i) => (d === 0 ? x.dims[i] : d));
  const known = want.filter((d) => d !== -1).reduce((a, b) => a * b, 1);
  const dims = want.map((d) => (d === -1 ? size(x.dims) / known : d));
  return [tensor(dims, x.data, x.dtype)];
}

function flatten(x, attrs) {
  const axis = axisOf(attrs.axis ?? 1, x.dims.length);
  return [tensor([size(x.dims.slice(0, axis)), size(x.dims.slice(axis))], x.data, x.dtype)];
}

function slice(x, startsT, endsT, axesT, stepsT, attrs) {
  // (Opset 9 and before: starts, ends and axes as attributes.)
  const starts = startsT ? intList(startsT) : attrs.starts;
  const ends = endsT ? intList(endsT) : attrs.ends;
  const rank = x.dims.length;
  const axes = (axesT ? intList(axesT) : attrs.axes || starts.map((_, i) => i)).map((a) => axisOf(a, rank));
  const steps = stepsT ? intList(stepsT) : axes.map(() => 1);
  const begin = x.dims.map(() => 0);
  const stride = x.dims.map(() => 1);
  const dims = x.dims.slice();
  axes.forEach((a, i) => {
    const d = x.dims[a];
    const st = steps[i];
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    let s = starts[i] < 0 ? starts[i] + d : starts[i];
    let e = ends[i] < 0 ? ends[i] + d : ends[i];
    s = st > 0 ? clamp(s, 0, d) : clamp(s, 0, d - 1);
    e = st > 0 ? clamp(e, 0, d) : clamp(e, -1, d - 1);
    begin[a] = s;
    stride[a] = st;
    dims[a] = Math.max(0, Math.ceil((e - s) / st));
  });
  const out = new x.data.constructor(size(dims));
  const inStrides = x.dims.map((_, i) => size(x.dims.slice(i + 1)));
  const idx = dims.map(() => 0);
  for (let i = 0; i < out.length; i++) {
    let src = 0;
    for (let d = 0; d < rank; d++) src += (begin[d] + idx[d] * stride[d]) * inStrides[d];
    out[i] = x.data[src];
    for (let d = rank - 1; d >= 0; d--) {
      if (++idx[d] < dims[d]) break;
      idx[d] = 0;
    }
  }
  return [tensor(dims, out, x.dtype)];
}

function transpose(x, attrs) {
  const rank = x.dims.length;
  const perm = attrs.perm?.length ? attrs.perm : x.dims.map((_, i) => rank - 1 - i);
  const dims = perm.map((p) => x.dims[p]);
  const inStrides = x.dims.map((_, i) => size(x.dims.slice(i + 1)));
  const out = new x.data.constructor(x.data.length);
  const idx = dims.map(() => 0);
  for (let i = 0; i < out.length; i++) {
    let src = 0;
    for (let d = 0; d < rank; d++) src += idx[d] * inStrides[perm[d]];
    out[i] = x.data[src];
    for (let d = rank - 1; d >= 0; d--) {
      if (++idx[d] < dims[d]) break;
      idx[d] = 0;
    }
  }
  return [tensor(dims, out, x.dtype)];
}

function cast(x, attrs) {
  const to = attrs.to;
  if (isFloat(to)) return [tensor(x.dims, Float32Array.from(x.data), DTYPE.FLOAT)];
  const out = Float64Array.from(x.data, (v) => (to === DTYPE.BOOL ? (v ? 1 : 0) : Math.trunc(v)));
  return [tensor(x.dims, out, to)];
}

/**
 * Every supported operation: (inputs..., attrs) → outputs. Missing optional
 * inputs come as undefined.
 */
const OPS = {
  Conv: (x, w, b, attrs) => conv(x, w, b, attrs),
  Relu: unary((v) => (v > 0 ? v : 0)),
  LeakyRelu: (x, attrs) => unary((v) => (v > 0 ? v : v * (attrs.alpha ?? 0.01)))(x),
  Sigmoid: unary((v) => 1 / (1 + Math.exp(-v))),
  Tanh: unary(Math.tanh),
  Clip: (x, lo, hi, attrs) => {
    const a = lo ? lo.data[0] : attrs?.min ?? -Infinity;
    const b = hi ? hi.data[0] : attrs?.max ?? Infinity;
    return unary((v) => Math.min(Math.max(v, a), b))(x);
  },
  Add: binary((a, b) => a + b),
  Sub: binary((a, b) => a - b),
  Mul: binary((a, b) => a * b),
  Div: (a, b) => binary(isFloat(a.dtype) || isFloat(b.dtype) ? (p, q) => p / q : intDiv)(a, b),
  Floor: (x) => [tensor(x.dims, x.data.map(Math.floor), x.dtype)],
  MaxPool: (x, attrs) => pool('max')(x, attrs),
  AveragePool: (x, attrs) => pool('avg')(x, attrs),
  GlobalAveragePool: (x) => globalAveragePool(x),
  BatchNormalization: (x, s, b, m, v, attrs) => batchNorm(x, s, b, m, v, attrs),
  Resize: (x, roi, scales, sizes, attrs) => resizeOp(x, roi, scales, sizes, attrs),
  Upsample: (x, scales, attrs) => upsample(x, scales, attrs),
  Concat: (...args) => concat(args.pop(), ...args),
  Shape: (x) => [ints([x.dims.length], x.dims)],
  Gather: (x, i, attrs) => gather(x, i, attrs),
  Unsqueeze: (x, axes, attrs) => unsqueeze(x, axes, attrs),
  Squeeze: (x, axes, attrs) => squeeze(x, axes, attrs),
  Reshape: (x, shape) => reshape(x, shape),
  Flatten: (x, attrs) => flatten(x, attrs),
  Slice: (x, s, e, a, st, attrs) => slice(x, s, e, a, st, attrs),
  Transpose: (x, attrs) => transpose(x, attrs),
  Cast: (x, attrs) => cast(x, attrs),
  Identity: (x) => [x],
  Constant: (attrs) => [attrs.value || (attrs.value_float !== undefined ? floats([], Float32Array.of(attrs.value_float)) : ints([], [attrs.value_int]))],
};

/** How many inputs each operation takes at most (the rest of its arguments are attributes). */
const ARITY = {
  Conv: 3, Clip: 3, BatchNormalization: 5, Resize: 4, Upsample: 2, Gather: 2, Unsqueeze: 2, Squeeze: 2,
  Reshape: 2, Slice: 5, Add: 2, Sub: 2, Mul: 2, Div: 2, Constant: 0,
};

/** Run one node on the processor: its input values (missing ones undefined) → its outputs. */
function applyOp(node, args) {
  const arity = ARITY[node.opType] ?? (node.opType === 'Concat' ? args.length : 1);
  const list = args.slice(0, arity);
  while (list.length < arity) list.push(undefined);
  return OPS[node.opType](...list, node.attrs);
}

/** Whether a model can run here: the operations it uses that aren't supported. */
function unsupported(model) {
  return [...new Set(model.graph.nodes.map((n) => n.opType).filter((op) => !OPS[op]))];
}

// ---------- running ----------

const SAME_SHAPE = new Set(['Relu', 'LeakyRelu', 'Sigmoid', 'Tanh', 'Clip', 'Floor', 'Identity', 'BatchNormalization', 'Cast']);
const BROADCAST = new Set(['Add', 'Sub', 'Mul', 'Div']);

/**
 * How much work each node is (multiply-adds; convolutions are nearly all
 * of it), worked out from shapes alone, without running anything big: the
 * picture-sized values are stand-ins with just a shape, while small ones
 * (shapes, sizes) are worked out for real. { work: [per node], total }, or
 * null for a model this can't follow.
 */
function workPlan(model, feeds) {
  const { graph } = model;
  const values = new Map(graph.initializers);
  const shape = (dims) => ({ dims, dtype: DTYPE.FLOAT, shapeOnly: true });
  for (const i of graph.inputs) if (feeds[i.name]) values.set(i.name, shape(feeds[i.name].dims));
  const work = [];
  let total = 0;
  try {
    for (const n of graph.nodes) {
      const args = n.inputs.map((name) => (name ? values.get(name) : undefined));
      if (n.inputs.some((name, k) => name && !args[k])) return null;
      const x = args[0];
      let outs;
      let w = 0;
      if (!args.some((a) => a?.shapeOnly)) outs = applyOp(n, args); // (small, or made from weights)
      else if (n.opType === 'Shape') outs = applyOp(n, args);
      else if (n.opType === 'Conv') {
        const g = convGeometry(x.dims, args[1].dims, n.attrs);
        outs = [shape([g.N, g.M, g.OH, g.OW])];
        w = g.N * g.M * g.OH * g.OW * size(args[1].dims.slice(1));
      } else if (n.opType === 'MaxPool' || n.opType === 'AveragePool') {
        const g = poolGeometry(x.dims, n.attrs);
        outs = [shape([g.N, g.C, g.OH, g.OW])];
      } else if (SAME_SHAPE.has(n.opType)) outs = [shape(x.dims)];
      else if (BROADCAST.has(n.opType)) outs = [shape(broadcastShape(x.dims, args[1].dims))];
      else if (n.opType === 'Concat') {
        const parts = args.filter((t) => t && size(t.dims) > 0);
        const axis = axisOf(n.attrs.axis ?? 0, parts[0].dims.length);
        const dims = parts[0].dims.slice();
        dims[axis] = parts.reduce((sum, t) => sum + t.dims[axis], 0);
        outs = [shape(dims)];
      } else if (n.opType === 'Resize' || n.opType === 'Upsample') {
        const how = resizeTarget(n.opType, x.dims, args, n.attrs);
        if (!how) return null;
        outs = [shape([x.dims[0], x.dims[1], how.OH, how.OW])];
      } else return null;
      n.outputs.forEach((name, k) => {
        if (name && outs[k]) values.set(name, outs[k]);
      });
      work.push(w);
      total += w;
    }
  } catch {
    return null;
  }
  return { work, total };
}

const now = () => globalThis.performance?.now?.() ?? Date.now();
const SLICE = 2e7; // multiply-adds between checks (a few hundredths of a second)

/**
 * Run a model. feeds: { inputName: tensor }. Returns { outputName: tensor }.
 * opts: onProgress(0..1), signal (an AbortSignal: stops between slices),
 * pause (awaited every ~`budget` ms, so a page can repaint), budget.
 */
async function runModel(model, feeds, { onProgress, signal, pause, budget = 30 } = {}) {
  const { graph } = model;
  const values = new Map(graph.initializers);
  for (const i of graph.inputs) {
    if (!feeds[i.name]) throw new Error(`The model needs an input called ${i.name}`);
    values.set(i.name, feeds[i.name]);
  }
  const missing = unsupported(model);
  if (missing.length) throw new Error(`This model uses operations Paperwall can't run yet: ${missing.join(', ')}`);
  // When each value is last used, so it can be let go of after.
  const lastUse = new Map();
  graph.nodes.forEach((n, i) => n.inputs.forEach((name) => lastUse.set(name, i)));
  const keep = new Set([...graph.outputs.map((o) => o.name), ...graph.initializers.keys()]);
  // Progress goes by multiply-adds (or, for a model the plan can't follow, by weights).
  const plan = workPlan(model, feeds);
  const weights = (n) => (n.opType === 'Conv' && values.get(n.inputs[1]) ? size(values.get(n.inputs[1]).dims) : 0);
  const workOf = (n, i) => (plan ? plan.work[i] : weights(n));
  const totalWork = (plan ? plan.total : graph.nodes.reduce((s, n) => s + weights(n), 0)) || 1;
  let done = 0;
  let last = now();
  const check = async () => {
    if (signal?.aborted) throw signal.reason || new DOMException('Stopped', 'AbortError');
    if (pause && now() - last > budget) {
      await pause();
      last = now();
      if (signal?.aborted) throw signal.reason || new DOMException('Stopped', 'AbortError');
    }
  };
  for (let i = 0; i < graph.nodes.length; i++) {
    const n = graph.nodes[i];
    const args = n.inputs.map((name) => {
      if (!name) return undefined;
      if (!values.has(name)) throw new Error(`The model refers to a missing value, ${name}`);
      return values.get(name);
    });
    let outs;
    if (n.opType === 'Conv') {
      // Big ones a slice at a time: pairs of output channels, bands of rows.
      const conv = convPlan(args[0], args[1], args[2], n.attrs);
      const share = workOf(n, i) / totalWork;
      const pairs = Math.ceil(conv.channels / 2);
      const perPair = conv.work / pairs;
      const bands = Math.max(1, Math.min(conv.rows, Math.ceil(perPair / SLICE)));
      const rowsPer = Math.ceil(conv.rows / bands);
      const pairsPer = Math.max(1, Math.floor(SLICE / perPair));
      const slices = Math.ceil(pairs / pairsPer) * Math.ceil(conv.rows / rowsPer);
      let sliced = 0;
      for (let p = 0; p < pairs; p += pairsPer) {
        const from = p * 2;
        const to = Math.min(conv.channels, (p + pairsPer) * 2);
        for (let y = 0; y < conv.rows; y += rowsPer) {
          conv.step(from, to, y, Math.min(conv.rows, y + rowsPer));
          onProgress?.(Math.min(1, done + (share * ++sliced) / slices));
          await check();
        }
      }
      done += share;
      outs = [conv.out];
    } else {
      outs = applyOp(n, args);
      await check();
    }
    n.outputs.forEach((name, k) => {
      if (name && outs[k]) values.set(name, outs[k]);
    });
    for (const name of n.inputs) if (lastUse.get(name) === i && !keep.has(name)) values.delete(name);
  }
  onProgress?.(1);
  const result = {};
  for (const o of graph.outputs) result[o.name] = values.get(o.name);
  return result;
}

    return { runModel: runModel, unsupported: unsupported, applyOp: applyOp, convGeometry: convGeometry,
      poolGeometry: poolGeometry, resizeTarget: resizeTarget, workPlan: workPlan };
  })();
  var gl = (function () {
    var applyOp = ops.applyOp, unsupported = ops.unsupported, convGeometry = ops.convGeometry,
      poolGeometry = ops.poolGeometry, resizeTarget = ops.resizeTarget, workPlan = ops.workPlan;
    var tensor = onnx.tensor, DTYPE = onnx.DTYPE, isFloat = onnx.isFloat;
    function t(key, vars) { return key + (vars ? ' ' + JSON.stringify(vars) : ''); }
// Runs ONNX models on the graphics card (WebGL2), many times faster than on
// the processor. Each picture-like value (1×C×H×W) lives in a float texture,
// four channels to a texel, the groups of four laid out side by side as
// tiles. Small values (shapes, sizes) stay on the processor, and anything
// the graphics card can't do here falls back to src/model/onnx-ops.js.
// Written from the public ONNX operator descriptions and the WebGL2 spec.


const VERTEX = `#version 300 es
void main() {
  // One triangle that covers the whole target.
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Shared by every operation: where this texel is (group of four channels, y,
// x), reading a texel of an input, and zeroing channels past the last one.
const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 color;
uniform ivec4 u_o; // output: width, height, tiles across, groups
uniform int u_oc; // output channels
vec4 at(sampler2D t, ivec4 s, int g, int y, int x) {
  return texelFetch(t, ivec2((g % s.z) * s.x + x, (g / s.z) * s.y + y), 0);
}
vec4 compute(int g, int y, int x);
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int tx = p.x / u_o.x;
  int ty = p.y / u_o.y;
  int g = ty * u_o.z + tx;
  if (g >= u_o.w) { color = vec4(0.0); return; }
  vec4 v = compute(g, p.y - ty * u_o.y, p.x - tx * u_o.x);
  int c = g * 4;
  color = vec4(c < u_oc ? v.x : 0.0, c + 1 < u_oc ? v.y : 0.0, c + 2 < u_oc ? v.z : 0.0, c + 3 < u_oc ? v.w : 0.0);
}
`;

const SHADERS = {
  conv: `
uniform sampler2D u_x; uniform ivec4 u_xs;
uniform sampler2D u_w; uniform int u_ww;
uniform sampler2D u_b;
uniform ivec2 u_k; uniform ivec2 u_s; uniform ivec2 u_d; uniform ivec2 u_p;
uniform int u_relu;
vec4 wt(int i) { return texelFetch(u_w, ivec2(i % u_ww, i / u_ww), 0); }
vec4 compute(int g, int y, int x) {
  vec4 acc = texelFetch(u_b, ivec2(g, 0), 0);
  int taps = u_k.x * u_k.y;
  for (int ig = 0; ig < u_xs.w; ig++) {
    for (int ky = 0; ky < u_k.x; ky++) {
      int iy = y * u_s.x - u_p.x + ky * u_d.x;
      if (iy < 0 || iy >= u_xs.y) continue;
      for (int kx = 0; kx < u_k.y; kx++) {
        int ix = x * u_s.y - u_p.y + kx * u_d.y;
        if (ix < 0 || ix >= u_xs.x) continue;
        int i = ((g * u_xs.w + ig) * taps + ky * u_k.y + kx) * 4;
        acc += mat4(wt(i), wt(i + 1), wt(i + 2), wt(i + 3)) * at(u_x, u_xs, ig, iy, ix);
      }
    }
  }
  return u_relu == 1 ? max(acc, 0.0) : acc;
}`,
  unary: `
uniform sampler2D u_x; uniform ivec4 u_xs;
uniform int u_fn; uniform vec2 u_ab;
vec4 compute(int g, int y, int x) {
  vec4 v = at(u_x, u_xs, g, y, x);
  if (u_fn == 0) return max(v, 0.0);
  if (u_fn == 1) return 1.0 / (1.0 + exp(-v));
  if (u_fn == 2) return mix(v * u_ab.x, v, step(0.0, v));
  if (u_fn == 3) return clamp(v, u_ab.x, u_ab.y);
  if (u_fn == 4) return tanh(v);
  return v;
}`,
  binary: `
uniform sampler2D u_x; uniform ivec4 u_xs;
uniform sampler2D u_y; uniform ivec4 u_ys;
uniform int u_fn;
vec4 compute(int g, int y, int x) {
  vec4 a = at(u_x, u_xs, g, y, x);
  vec4 b = at(u_y, u_ys, g, y, x);
  if (u_fn == 0) return a + b;
  if (u_fn == 1) return a - b;
  if (u_fn == 2) return a * b;
  return a / b;
}`,
  pool: `
uniform sampler2D u_x; uniform ivec4 u_xs;
uniform ivec2 u_k; uniform ivec2 u_s; uniform ivec2 u_d; uniform ivec2 u_p; uniform ivec2 u_end;
uniform int u_max; uniform int u_countpad;
vec4 compute(int g, int y, int x) {
  vec4 best = vec4(-3.4e38);
  vec4 sum = vec4(0.0);
  int n = 0;
  int pads = 0;
  for (int ky = 0; ky < u_k.x; ky++) {
    int iy = y * u_s.x - u_p.x + ky * u_d.x;
    for (int kx = 0; kx < u_k.y; kx++) {
      int ix = x * u_s.y - u_p.y + kx * u_d.y;
      if (iy < 0 || iy >= u_xs.y || ix < 0 || ix >= u_xs.x) {
        if (iy < u_end.x && ix < u_end.y) pads++;
        continue;
      }
      vec4 v = at(u_x, u_xs, g, iy, ix);
      best = max(best, v);
      sum += v;
      n++;
    }
  }
  if (u_max == 1) return best;
  return sum / float(max(1, u_countpad == 1 ? n + pads : n));
}`,
  resize: `
uniform sampler2D u_x; uniform ivec4 u_xs;
uniform int u_mode; uniform int u_coord; uniform int u_round; uniform vec2 u_scale;
float source(float o, float scale, int inLen, int outLen) {
  if (u_coord == 2) return outLen == 1 ? 0.0 : o * float(inLen - 1) / float(outLen - 1);
  if (u_coord == 3) return o / scale;
  if (u_coord == 1) return outLen > 1 ? (o + 0.5) / scale - 0.5 : 0.0;
  if (u_coord == 4) return (o + 0.5) / scale;
  return (o + 0.5) / scale - 0.5;
}
int nearest(float s, int len) {
  int k;
  if (u_round == 1) k = int(floor(s));
  else if (u_round == 2) k = int(ceil(s));
  else if (u_round == 3) k = int(floor(s + 0.5));
  else k = int(ceil(s - 0.5));
  return clamp(k, 0, len - 1);
}
vec4 compute(int g, int y, int x) {
  float sy = source(float(y), u_scale.x, u_xs.y, u_o.y);
  float sx = source(float(x), u_scale.y, u_xs.x, u_o.x);
  if (u_mode == 1) return at(u_x, u_xs, g, nearest(sy, u_xs.y), nearest(sx, u_xs.x));
  sy = clamp(sy, 0.0, float(u_xs.y - 1));
  sx = clamp(sx, 0.0, float(u_xs.x - 1));
  int y0 = int(floor(sy));
  int x0 = int(floor(sx));
  int y1 = min(y0 + 1, u_xs.y - 1);
  int x1 = min(x0 + 1, u_xs.x - 1);
  float fy = sy - float(y0);
  float fx = sx - float(x0);
  vec4 top = mix(at(u_x, u_xs, g, y0, x0), at(u_x, u_xs, g, y0, x1), fx);
  vec4 bottom = mix(at(u_x, u_xs, g, y1, x0), at(u_x, u_xs, g, y1, x1), fx);
  return mix(top, bottom, fy);
}`,
  concat: `
uniform sampler2D u_x; uniform ivec4 u_xs; uniform int u_xc;
uniform sampler2D u_y; uniform ivec4 u_ys;
vec4 compute(int g, int y, int x) {
  vec4 v;
  for (int k = 0; k < 4; k++) {
    int c = g * 4 + k;
    v[k] = c < u_xc ? at(u_x, u_xs, c / 4, y, x)[c % 4] : at(u_y, u_ys, (c - u_xc) / 4, y, x)[(c - u_xc) % 4];
  }
  return v;
}`,
};

const COORDS = { half_pixel: 0, pytorch_half_pixel: 1, align_corners: 2, asymmetric: 3, tf_half_pixel_for_nn: 4 };
const ROUNDING = { round_prefer_floor: 0, floor: 1, ceil: 2, round_prefer_ceil: 3 };
const UNARY = { Relu: 0, Sigmoid: 1, LeakyRelu: 2, Clip: 3, Tanh: 4, Identity: 5 };
const BINARY = { Add: 0, Sub: 1, Mul: 2, Div: 3 };

const size = (dims) => dims.reduce((a, b) => a * b, 1);
const STRIP = 3e8; // multiply-adds per draw, at most (so no one draw holds the graphics card long)
const CATCH_UP = 1e9; // multiply-adds sent before waiting for the graphics card to finish them
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stopped = (signal) => signal?.reason || new DOMException('Stopped', 'AbortError');

/**
 * A runner on the graphics card, or null when this browser can't (no WebGL2,
 * or no float textures to draw into). Unless `software` is true, a graphics
 * card emulated on the processor doesn't count: it's slower than running on
 * the processor directly.
 */
function glRunner({ software = false } = {}) {
  let canvas;
  try {
    canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  } catch {
    return null;
  }
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float')) {
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // (not kept: browsers allow only a few)
    return null;
  }
  if (!software && isSoftware(gl)) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  return new GlRunner(gl);
}

/** Whether "the graphics card" is really the processor pretending (browsers don't always say so otherwise). */
function isSoftware(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = `${gl.getParameter(gl.RENDERER)} ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''}`;
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

class GlRunner {
  constructor(gl) {
    this.gl = gl;
    this.max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    this.programs = {};
    this.textures = new Set();
    this.free = new Map(); // "w×h" → textures to reuse
    this.fb = gl.createFramebuffer();
    this.vao = gl.createVertexArray();
  }

  // ---------- textures ----------

  texture(w, h) {
    const gl = this.gl;
    const key = `${w}x${h}`;
    const reuse = this.free.get(key)?.pop();
    if (reuse) return reuse;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    t.key = key;
    t.w = w;
    t.h = h;
    this.textures.add(t);
    return t;
  }

  release(t) {
    if (!t) return;
    if (!this.free.has(t.key)) this.free.set(t.key, []);
    this.free.get(t.key).push(t);
  }

  /** Values for a plain data texture (weights, biases): RGBA texels, `width` across. */
  dataTexture(texels, width) {
    const gl = this.gl;
    const h = Math.max(1, Math.ceil(texels.length / 4 / width));
    const data = new Float32Array(width * h * 4);
    data.set(texels);
    const t = this.texture(width, h);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, h, gl.RGBA, gl.FLOAT, data);
    return t;
  }

  /** How a 1×C×H×W value is laid out: groups of four channels, as tiles. */
  layout(dims) {
    if (dims.length !== 4 || dims[0] !== 1) return null;
    const [, C, H, W] = dims;
    const groups = Math.ceil(C / 4);
    let across = Math.min(groups, Math.ceil(Math.sqrt(groups)));
    if (across * W > this.max) across = Math.floor(this.max / W);
    if (!across) return null;
    const down = Math.ceil(groups / across);
    if (down * H > this.max) return null;
    return { C, H, W, groups, across, down, w: across * W, h: down * H };
  }

  /** A processor value onto the graphics card (null if it can't be). */
  upload(t) {
    const L = this.layout(t.dims);
    if (!L || !isFloat(t.dtype)) return null;
    const { C, H, W, across } = L;
    const data = new Float32Array(L.w * L.h * 4);
    const src = t.data;
    for (let c = 0; c < C; c++) {
      const g = c >> 2;
      const ox = (g % across) * W;
      const oy = Math.floor(g / across) * H;
      for (let y = 0; y < H; y++) {
        let i = ((oy + y) * L.w + ox) * 4 + (c & 3);
        let j = (c * H + y) * W;
        for (let x = 0; x < W; x++, i += 4, j++) data[i] = src[j];
      }
    }
    const tex = this.texture(L.w, L.h);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, L.w, L.h, gl.RGBA, gl.FLOAT, data);
    return { gpu: true, dims: t.dims.slice(), dtype: DTYPE.FLOAT, L, tex };
  }

  /** A graphics-card value back to the processor. */
  download(v) {
    const gl = this.gl;
    const { L } = v;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, v.tex, 0);
    const data = new Float32Array(L.w * L.h * 4);
    gl.readPixels(0, 0, L.w, L.h, gl.RGBA, gl.FLOAT, data);
    const { C, H, W, across } = L;
    const out = new Float32Array(C * H * W);
    for (let c = 0; c < C; c++) {
      const g = c >> 2;
      const ox = (g % across) * W;
      const oy = Math.floor(g / across) * H;
      for (let y = 0; y < H; y++) {
        let i = ((oy + y) * L.w + ox) * 4 + (c & 3);
        let j = (c * H + y) * W;
        for (let x = 0; x < W; x++, i += 4, j++) out[j] = data[i];
      }
    }
    return tensor(v.dims, out, DTYPE.FLOAT);
  }

  // ---------- drawing ----------

  program(name) {
    if (this.programs[name]) return this.programs[name];
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, PRELUDE + SHADERS[name]));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader ${name}: ${gl.getProgramInfoLog(p)}`);
    const where = new Map();
    p.loc = (n) => {
      if (!where.has(n)) where.set(n, gl.getUniformLocation(p, n));
      return where.get(n);
    };
    this.programs[name] = p;
    return p;
  }

  /**
   * Draw one operation into a new value of shape `dims`. uniforms: { name:
   * value }, where a value is a texture (bound in turn), an int, [ints] or
   * { f: [floats] }. rows: draw in strips of this many texel rows (so no
   * single draw takes the graphics card too long).
   */
  draw(name, dims, uniforms, rows = 0) {
    const gl = this.gl;
    const L = this.layout(dims);
    if (!L) throw new Error(t('gpu.tooBig'));
    const out = this.texture(L.w, L.h);
    const p = this.program(name);
    gl.useProgram(p);
    gl.bindVertexArray(this.vao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, out, 0);
    gl.viewport(0, 0, L.w, L.h);
    let unit = 0;
    const all = { u_o: [L.W, L.H, L.across, L.groups], u_oc: L.C, ...uniforms };
    for (const [k, v] of Object.entries(all)) {
      const loc = p.loc(k);
      if (loc === null) continue;
      if (v instanceof WebGLTexture) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v);
        gl.uniform1i(loc, unit++);
      } else if (typeof v === 'number') gl.uniform1i(loc, v);
      else if (Array.isArray(v)) gl[`uniform${v.length}iv`](loc, v);
      else gl[`uniform${v.f.length}fv`](loc, v.f);
    }
    if (rows && rows < L.h) {
      gl.enable(gl.SCISSOR_TEST);
      for (let y = 0; y < L.h; y += rows) {
        gl.scissor(0, y, L.w, Math.min(rows, L.h - y));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.flush();
      }
      gl.disable(gl.SCISSOR_TEST);
    } else gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { gpu: true, dims: dims.slice(), dtype: DTYPE.FLOAT, L, tex: out };
  }

  /** Wait (without blocking the page) until the graphics card has caught up. */
  async settle(pause, signal) {
    const gl = this.gl;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    try {
      for (;;) {
        const r = gl.clientWaitSync(sync, 0, 0);
        if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED || r === gl.WAIT_FAILED) break;
        if (gl.isContextLost()) throw new Error(t('gpu.stopped'));
        await (pause ? pause() : wait(4));
        if (signal?.aborted) throw stopped(signal);
      }
    } finally {
      gl.deleteSync(sync);
    }
    if (gl.isContextLost()) throw new Error(t('gpu.stopped'));
  }

  // ---------- operations ----------

  /** Weights packed for the conv shader: per output group, input group and tap, a 4×4 block. */
  convWeights(w, b) {
    const [M, C, KH, KW] = w.dims;
    const og = Math.ceil(M / 4);
    const ig = Math.ceil(C / 4);
    const taps = KH * KW;
    const texels = new Float32Array(og * ig * taps * 4 * 4);
    const W = w.data;
    for (let m = 0; m < M; m++) {
      for (let c = 0; c < C; c++) {
        for (let t = 0; t < taps; t++) {
          // Texel (column) j of a block holds input channel j's weight for each of the four outputs.
          const texel = ((((m >> 2) * ig + (c >> 2)) * taps + t) * 4 + (c & 3));
          texels[texel * 4 + (m & 3)] = W[(m * C + c) * taps + t];
        }
      }
    }
    const width = Math.min(this.max, 4096);
    const bias = new Float32Array(og * 4);
    if (b) bias.set(b.data);
    return { w: this.dataTexture(texels, width), ww: width, b: this.dataTexture(bias, og) };
  }

  conv(x, w, b, attrs, relu, rows) {
    const { M, KH, KW, sh, sw, dh, dw, pads: [pt, pl], OH, OW } = convGeometry(x.dims, w.dims, attrs);
    const pack = this.convWeights(w, b);
    const out = this.draw('conv', [1, M, OH, OW], {
      u_x: x.tex, u_xs: shapeOf(x), u_w: pack.w, u_ww: pack.ww, u_b: pack.b,
      u_k: [KH, KW], u_s: [sh, sw], u_d: [dh, dw], u_p: [pt, pl], u_relu: relu ? 1 : 0,
    }, rows);
    this.release(pack.w);
    this.release(pack.b);
    return out;
  }

  pool(x, attrs, max) {
    const { C, H, W, KH, KW, sh, sw, dh, dw, pads: [pt, pl, pb, pr], OH, OW } = poolGeometry(x.dims, attrs);
    return this.draw('pool', [1, C, OH, OW], {
      u_x: x.tex, u_xs: shapeOf(x), u_k: [KH, KW], u_s: [sh, sw], u_d: [dh, dw], u_p: [pt, pl], u_end: [H + pb, W + pr],
      u_max: max ? 1 : 0, u_countpad: attrs.count_include_pad ? 1 : 0,
    });
  }

  resize(x, OH, OW, { mode, coord, nearest, scaleH, scaleW }) {
    return this.draw('resize', [x.dims[0], x.dims[1], OH, OW], {
      u_x: x.tex, u_xs: shapeOf(x), u_mode: mode === 'nearest' ? 1 : 0, u_coord: COORDS[coord] ?? 0,
      u_round: ROUNDING[nearest] ?? 0, u_scale: { f: [scaleH, scaleW] },
    });
  }

  concat(a, b) {
    const dims = [1, a.dims[1] + b.dims[1], a.dims[2], a.dims[3]];
    return this.draw('concat', dims, { u_x: a.tex, u_xs: shapeOf(a), u_xc: a.dims[1], u_y: b.tex, u_ys: shapeOf(b) });
  }

  /**
   * One node on the graphics card, if it can be: returns its outputs, or null
   * (then it runs on the processor). Inputs may be on either.
   */
  node(n, args, fuseRelu, rows) {
    // (A weight used again and again is put on the graphics card once a run.)
    this.uploaded ||= new WeakMap();
    const gpu = (t) => {
      if (t?.gpu) return t;
      if (!t || !isFloat(t.dtype)) return null;
      if (!this.uploaded.has(t)) this.uploaded.set(t, this.upload(t));
      return this.uploaded.get(t);
    };
    const op = n.opType;
    const a = n.attrs;
    const x = args[0];
    if (op === 'Shape') return [tensor([x.dims.length], Float64Array.from(x.dims), DTYPE.INT64)];
    if (!x || !isFloat(x.dtype) || !this.layout(x.dims)) return null;
    if (op === 'Conv') {
      // (Grouped convolutions, and weights made while running, on the processor.)
      if ((a.group || 1) !== 1 || args[1].dims.length !== 4 || args[1].gpu || args[2]?.gpu) return null;
      const X = gpu(x);
      return X && [this.conv(X, args[1], args[2], a, fuseRelu, rows)];
    }
    if (op in UNARY) {
      const X = gpu(x);
      if (!X) return null;
      const lo = op === 'Clip' ? (args[1] ? args[1].data[0] : a.min ?? -3.4e38) : a.alpha ?? 0.01;
      const hi = op === 'Clip' ? (args[2] ? args[2].data[0] : a.max ?? 3.4e38) : 0;
      return [this.draw('unary', x.dims, { u_x: X.tex, u_xs: shapeOf(X), u_fn: UNARY[op], u_ab: { f: [lo, hi] } })];
    }
    if (op in BINARY) {
      const y = args[1];
      if (!y || !isFloat(y.dtype) || y.dims.join() !== x.dims.join()) return null;
      const X = gpu(x);
      const Y = gpu(y);
      return X && Y && [this.draw('binary', x.dims, { u_x: X.tex, u_xs: shapeOf(X), u_y: Y.tex, u_ys: shapeOf(Y), u_fn: BINARY[op] })];
    }
    if (op === 'MaxPool' || op === 'AveragePool') {
      if (n.outputs.length > 1 && n.outputs[1]) return null; // (indices: processor only)
      const X = gpu(x);
      return X && [this.pool(X, a, op === 'MaxPool')];
    }
    if (op === 'Concat') {
      const parts = args.filter((t) => t && size(t.dims) > 0);
      if (axisOf(a.axis ?? 0, 4) !== 1 || !parts.every((t) => isFloat(t.dtype) && t.dims.length === 4 && t.dims[2] === x.dims[2] && t.dims[3] === x.dims[3])) return null;
      const on = parts.map(gpu);
      if (on.some((t) => !t)) return null;
      let acc = on[0];
      for (let i = 1; i < on.length; i++) {
        const next = this.concat(acc, on[i]);
        if (i > 1) this.release(acc.tex);
        acc = next;
      }
      return [acc === on[0] ? this.draw('unary', acc.dims, { u_x: acc.tex, u_xs: shapeOf(acc), u_fn: 5, u_ab: { f: [0, 0] } }) : acc];
    }
    if (op === 'Resize' || op === 'Upsample') {
      const how = resizeTarget(op, x.dims, args, a);
      if (!how) return null;
      const X = gpu(x);
      return X && [this.resize(X, how.OH, how.OW, how)];
    }
    return null;
  }

  destroy() {
    const gl = this.gl;
    for (const t of this.textures) gl.deleteTexture(t);
    for (const p of Object.values(this.programs)) gl.deleteProgram(p);
    gl.deleteFramebuffer(this.fb);
    gl.deleteVertexArray(this.vao);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /**
   * Run a model, like runModel (src/model/onnx-ops.js): feeds { name: tensor }
   * → { output: tensor }, with onProgress, signal and pause.
   */
  async run(model, feeds, { onProgress, signal, pause } = {}) {
    const { graph } = model;
    const missing = unsupported(model);
    const absent = graph.inputs.find((i) => !feeds[i.name]);
    if (missing.length || absent) {
      this.destroy(); // (its graphics context goes too: browsers keep only a few)
      throw new Error(missing.length ? t('gpu.unsupported', { ops: missing.join(', ') }) : t('gpu.noInput', { name: absent.name }));
    }
    const values = new Map(graph.initializers);
    for (const i of graph.inputs) values.set(i.name, feeds[i.name]);
    const uses = new Map();
    const lastUse = new Map();
    graph.nodes.forEach((n, i) => n.inputs.forEach((name) => {
      uses.set(name, (uses.get(name) || 0) + 1);
      lastUse.set(name, i);
    }));
    const outputs = new Set(graph.outputs.map((o) => o.name));
    const keep = new Set([...outputs, ...graph.initializers.keys()]);
    // Multiply-adds per node (or, for a model the plan can't follow, a guess from the weights).
    const plan = workPlan(model, feeds);
    const work = (n, i) => (plan ? plan.work[i] : n.opType === 'Conv' && values.get(n.inputs[1]) ? size(values.get(n.inputs[1]).dims) * 1e4 : 0);
    const total = graph.nodes.reduce((s, n, i) => s + work(n, i), 0) || 1;
    let done = 0;
    let queued = 0; // work sent to the graphics card since it last caught up
    const drop = (name) => {
      const v = values.get(name);
      if (v?.gpu) this.release(v.tex);
      values.delete(name);
    };
    try {
      for (let i = 0; i < graph.nodes.length; i++) {
        if (signal?.aborted) throw stopped(signal);
        if (this.gl.isContextLost()) throw new Error(t('gpu.stopped'));
        const n = graph.nodes[i];
        const args = n.inputs.map((name) => {
          if (!name) return undefined;
          if (!values.has(name)) throw new Error(t('gpu.missingValue', { name }));
          return values.get(name);
        });
        // A Relu straight after a Conv (and nothing else using the Conv) is done in the same pass.
        const next = graph.nodes[i + 1];
        const fuse = n.opType === 'Conv' && next?.opType === 'Relu' && next.inputs[0] === n.outputs[0] && uses.get(n.outputs[0]) === 1 && !outputs.has(n.outputs[0]);
        const macs = work(n, i);
        // (Big convolutions in strips of texel rows, each about STRIP multiply-adds.)
        const tall = n.opType === 'Conv' && args[0]?.dims.length === 4 ? this.layout([1, args[1].dims[0], args[0].dims[2], args[0].dims[3]])?.h : 0;
        const rows = tall ? Math.max(1, Math.floor(STRIP / (macs / tall))) : 0;
        let outs = this.node(n, args, fuse, rows);
        // On the processor otherwise (fetching anything on the graphics card first).
        if (!outs) {
          outs = applyOp(n, args.map((t) => (t?.gpu ? this.download(t) : t)));
          // (Its Relu too, which the graphics card would have done in the same pass.)
          if (fuse) outs = applyOp(next, [outs[0]]);
        }
        n.outputs.forEach((name, k) => {
          if (name && outs[k]) values.set(name, outs[k]);
        });
        const end = fuse ? i + 1 : i;
        if (fuse) {
          values.set(next.outputs[0], values.get(n.outputs[0]));
          values.delete(n.outputs[0]);
        }
        // Let go of values nothing later uses.
        for (const name of fuse ? [...n.inputs, ...next.inputs] : n.inputs) {
          if (name && name !== n.outputs[0] && lastUse.get(name) <= end && !keep.has(name) && values.has(name)) drop(name);
        }
        i = end;
        // Let the graphics card catch up every so often: shows real progress, lets a stop happen.
        queued += macs;
        done += macs / total;
        if (queued > CATCH_UP || i === graph.nodes.length - 1) {
          await this.settle(pause, signal);
          queued = 0;
          onProgress?.(Math.min(1, done));
        }
      }
      const result = {};
      for (const o of graph.outputs) {
        const v = values.get(o.name);
        result[o.name] = v?.gpu ? this.download(v) : v;
      }
      onProgress?.(1);
      return result;
    } finally {
      this.destroy();
    }
  }
}

function axisOf(axis, rank) {
  return axis < 0 ? axis + rank : axis;
}

function shapeOf(v) {
  return [v.L.W, v.L.H, v.L.across, v.L.groups];
}

    return { glRunner: glRunner };
  })();

  function LiteTensor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; }
  LiteTensor.prototype.dispose = function () {};

  function say(stage, fraction) {
    try { self.postMessage({ type: 'progress', stage: stage, fraction: fraction }); } catch (e) { /* closing */ }
  }

  var lite = {
    env: { wasm: { simd: true, proxy: false, numThreads: 1, wasmPaths: {} }, webgpu: null },
    Tensor: LiteTensor,
    InferenceSession: {
      create: async function (bytes) {
        var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        var model = onnx.readModel(u8);
        var inputs = model.graph.inputs.map(function (x) { return x.name; });
        var outputs = model.graph.outputs.map(function (x) { return x.name; });
        var runner = null;
        try { runner = gl.glRunner({ software: false }); } catch (e) { runner = null; }
        return {
          inputNames: inputs,
          outputNames: outputs,
          run: async function (feeds) {
            var opts = {
              /* Keep the page's watchdog alive while the model works (a slow processor run takes a while). */
              onProgress: function (f) { say('infer', typeof f === 'number' ? f : 0); },
              pause: function () { return new Promise(function (r) { setTimeout(r, 0); }); }
            };
            var out = null;
            if (runner) {
              try { out = await runner.run(model, feeds, opts); } catch (e) { runner = null; out = null; }
            }
            if (!out) out = await ops.runModel(model, feeds, opts);
            return out;
          }
        };
      }
    }
  };
  self.LE_ORT_LITE = lite;
})();
