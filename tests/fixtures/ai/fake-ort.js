/* A stand-in for onnxruntime-web (assets/vendor/ort/ort.wasm.min.js) in tests and tools/ai-bench: the real worker code and all
   its pixel work run, only the model is replaced. Every session answers after ms (self.LE_FAKE_ORT_MS, default 1500) with a
   flat grey picture of the shape it was given, so a fill, an upscale tile or a mask is a known, plain result. */
(function () {
  'use strict';
  function Tensor(type, data, dims) { this.type = type; this.data = data; this.dims = dims; }
  self.ort = {
    env: { wasm: {}, webgpu: {} },
    Tensor: Tensor,
    InferenceSession: {
      create: function () {
        return Promise.resolve({
          inputNames: ['image', 'mask'], outputNames: ['output'],
          run: function (feeds) {
            var first = feeds[Object.keys(feeds)[0]], dims = first.dims.slice(), n = 1;
            dims[1] = 3; for (var i = 0; i < dims.length; i++) n *= dims[i];
            var d = new Float32Array(n); for (var j = 0; j < n; j++) d[j] = 128;
            return new Promise(function (ok) { setTimeout(function () { ok({ output: new Tensor('float32', d, dims) }); }, self.LE_FAKE_ORT_MS || 1500); });
          },
          release: function () { return Promise.resolve(); }
        });
      }
    }
  };
})();
