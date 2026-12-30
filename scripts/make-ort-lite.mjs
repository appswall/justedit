#!/usr/bin/env node
/* Build assets/js/le-ort-lite.js from the paperwall repository (MIT licence).

   paperwall/src/model/onnx.js      the ONNX reader
   paperwall/src/model/onnx-ops.js  the operator runner (processor)
   paperwall/src/app/onnx-gl.js     the WebGL2 runner (graphics card)

   The three ES modules are joined into one classic worker script that answers like the small part of
   onnxruntime-web that le-bgremove-worker.js uses: ort.Tensor, ort.env, ort.InferenceSession.create() and
   session.run(). It is about 70 KB and runs the small U-Net (u2netp) model with no other runtime.

     node scripts/make-ort-lite.mjs

   Needs the paperwall folder next to justedit (../paperwall). */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PW = path.resolve(ROOT, '..', 'paperwall');
const OUT = path.join(ROOT, 'assets', 'js', 'le-ort-lite.js');

function body(rel) {
  const text = fs.readFileSync(path.join(PW, rel), 'utf8');
  return text
    .replace(/^import[^\n]*\n/gm, '')
    .replace(/^export\s+/gm, '');
}

const onnx = body('src/model/onnx.js');
const ops = body('src/model/onnx-ops.js');
const gl = body('src/app/onnx-gl.js');

const out = `/* le-ort-lite.js: a small ONNX runner for the background remover (u2netp), built for the Yandex Games archive.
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
${onnx}
    return { tensor: tensor, DTYPE: DTYPE, isFloat: isFloat, readModel: readModel };
  })();
  var ops = (function () {
    var tensor = onnx.tensor, DTYPE = onnx.DTYPE, isFloat = onnx.isFloat;
${ops}
    return { runModel: runModel, unsupported: unsupported, applyOp: applyOp, convGeometry: convGeometry,
      poolGeometry: poolGeometry, resizeTarget: resizeTarget, workPlan: workPlan };
  })();
  var gl = (function () {
    var applyOp = ops.applyOp, unsupported = ops.unsupported, convGeometry = ops.convGeometry,
      poolGeometry = ops.poolGeometry, resizeTarget = ops.resizeTarget, workPlan = ops.workPlan;
    var tensor = onnx.tensor, DTYPE = onnx.DTYPE, isFloat = onnx.isFloat;
    function t(key, vars) { return key + (vars ? ' ' + JSON.stringify(vars) : ''); }
${gl}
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
`;

fs.writeFileSync(OUT, out);
console.log('Wrote', path.relative(ROOT, OUT), (out.length / 1024).toFixed(1) + ' KB');
