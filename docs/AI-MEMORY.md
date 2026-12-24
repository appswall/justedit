# AI models within a phone's memory

December 2026. An iPhone 15 lost Safari private windows during AI runs. Safari gives a page far less than the phone's
6 GB, and the big models (Object remover Best 208 MB, faces 170 MB, Enhance Best 67 MB, the large cut-outs 108 to 480 MB)
needed 2 to 7 GB at their peak. The owner's rule: every model stays on every device; slower is fine, running out of
memory is not.

## What a person sees

- Nothing new to choose. Each tool keeps its options (Quick, Best and so on).
- Where a device has no graphics card the browser can use, Object remover Best, Enhance Best and faces still run, on the
  processor, and say "Experimental. It may be slower on this device." (the app's usual words).
- If the best setting fails for memory, the tool tries once more with a lighter setting by itself. If that fails too, the
  usual message appears ("ran out of memory on this photo", with Try again). The page is never left broken.
- If Safari ended the tab during the best setting, the next run on that device starts with the lighter setting (for 30
  days).

## How it works

### 1. Weights read where they are (`assets/js/le-ai-lean.js`)
onnxruntime-web copies a model into its WebAssembly memory, parses a second copy of every weight there, and that memory
never shrinks while the worker lives. Every worker that runs onnxruntime-web now starts its model through
`LEAiLean.create`:
- The downloaded file is not changed. Same bytes, same SHA-256, same pinned sources, nothing new to host.
- Only the model's small index is rewritten, so each weight points at its own bytes inside the downloaded buffer. The
  engine reads them as external data.
- On the graphics card the weights go straight to the card; on the processor they are copied once, not three times.
- Answers are bit for bit the same (checked for LaMa, GFPGAN, BEN2 and U2-Net-P, in Chromium and WebKit).
- If a file cannot be read this way, or the engine turns the rewritten index down for any reason other than memory, the
  model starts the plain way, as before. `self.LE_AI_LEAN = false` in a worker switches it off.

Used by: le-inpaint-worker, le-upscale-worker (Enhance and Upscale), le-bgremove-worker, le-maps-worker, le-detect-worker,
le-ocr-paddle-worker, le-pet-brain-worker.

The face model (GFPGAN) stores 16-bit weights behind conversions to 32-bit. The engine's graph optimisation widened all
of them in WebAssembly memory first (863 MB). It now starts with optimisation off, so the weights stay 16-bit on the card.
The faces are identical and the speed is the same.

### 2. Best first, one lighter try (`LE.modelFetch.tryBest`, `assets/js/le-model-fetch.js`)

| Tool | Best setting | The one lighter try |
|---|---|---|
| Object remover Best | graphics card | the processor (same model, same fill, slower); just after a first download, the graphics card once more |
| Enhance Best | 256 px tiles | 128 px tiles (about 1.7 times the time) |
| Enhance faces | graphics card | the processor |
| Upscale (AI) | usual tiles | 96 px tiles |
| Large cut-outs (Fine detail, Best detail, Best for people) | the chosen model at 1024 px | the Fine detail model at 512 px (`birefnet-lite-512`, not listed as an option) |

A cancel, a download problem, a bad file or a photo that is too big is never retried.

#### Object remover Best and its first download
On an iPhone (21 Dec 2026, live site) the first Best run after the 208 MB download failed, and Try again worked. The first
run carries the download itself: the file arrives, is checked and is stored, all in memory, just before the model starts.
Try again reads the stored copy and has none of that. So the object remover now downloads and stores the file first, lets
go of it, waits 0.8 s, and starts the model from storage, as Try again does (`fetchFirst`, `assets/js/le-inpaint.js`).
If that run still fails, the one retry is the graphics card again (from storage), since that is what worked; at any other
time the retry is the processor. Where the file could not be stored (no room), the downloaded bytes are used as they
are, nothing downloads twice before the start, and the retry is the processor.

#### The light cut-out model
`birefnet-lite-512` is the Fine detail model (BiRefNet lite, MIT) exported at 512 px with the same weights and toolchain
(`scripts/models/build_pro.py --only birefnet-lite --size 512`). Rebuilding the 1024 file the same way gave the shipped
weights byte for byte.
- File: `pro/birefnet-lite-512-fp16.onnx` on `withevergrow/justedit-models`, commit `396bdcc8`, 106,820,739 bytes,
  sha256 `cdf6689a…ad69a8`.
- It is registered in `le-bgremove-pro.js` with `listed: false`: never an option of its own, only the one lighter try.
- Memory: a peak of about 1.3 GB, against 3.7 GB for Fine detail at 1024. Its worker memory is 318 MB, against 1139 MB.
  A run takes about 6 s, against 12 to 19 s.
- Edges against the 1024 model (IoU at 0.5): 0.99 and 0.93 on two portraits, 0.86 on a garden.
- On a busy street photo it found no subject, while the 1024 model found two people. The usual "No clear subject found"
  message then appears. This is a known limit of the fallback, which only runs after the 1024 model has failed.
- The first time the fallback runs, it downloads (107 MB).

### 3. Models leave memory after use (`LE.modelFetch.keepMs`)
After its last use, a model's worker ends:
- After 3 s on a device with 6 GB or less, or an iPhone or iPad (Safari never says how much memory it has).
- After 60 s elsewhere.

Ending the worker is the only way to give back WebAssembly memory and the graphics card's memory. The next use starts the
model again from Cache Storage (2 to 5 s for the biggest).

This applies to the object remover, Enhance, Upscale, background removal (the editor too, not only headless), depth and
face maps, object detection and the text reader. The pet answers model keeps its 5 minutes. `window.LE_MODEL_KEEP_MS`
overrides the time (tests).

## Measurements

Chromium 1255 (Playwright, headless) on Windows, WebGPU on the AMD integrated graphics, which share system memory as a
phone does. ONNX Runtime Web 1.22, one thread (as on the site). Figures are the peak above the idle page, across all of
the browser's processes, with graphics memory counted once. The wasm heap is the worker's WebAssembly memory, which never
shrinks. Expect about ±100 MB of noise between runs. The scratch harness and raw results are in the session's notes, not
in the repository.

| Model, path | Before: peak (wasm heap) | After: peak (wasm heap) | Output |
|---|---|---|---|
| Object remover Best, graphics card, 512 px | 1.9 to 2.4 GB (518 MB) | 1.47 GB (83 MB) | identical |
| Object remover Best, processor (new path) | 0.92 GB (615 MB) | 0.84 GB (515 MB), 19 s per part on a laptop | identical |
| Enhance faces, graphics card | 2.67 GB (863 MB) | 1.37 to 1.47 GB (16 MB) | identical |
| Enhance faces, processor | 1.2 GB (881 MB) | 0.8 to 0.93 GB (183 MB at the start) | identical |
| Enhance Best, 256 px tiles | 2.43 GB (220 MB) | 2.35 GB (48 MB) | identical |
| Enhance Best, 128 px tiles (lighter try) | n/a | 0.9 to 1.05 GB (48 MB) | same model |
| Best for people (BEN2), 1024 px | 4.84 GB (553 MB) | 4.02 to 4.14 GB (120 MB) | identical |
| Best detail (BiRefNet), 1024 px | 7.07 GB (1068 MB) | 5.99 GB (48 MB at the start) | not compared |
| Fine detail (BiRefNet-lite), 1024 px | 3.79 GB | 3.67 GB | not compared |

Ending the worker after a run gave back the graphics memory: Object remover Best went from 1 GB of graphics memory to
about 60 MB.

### Options measured and not used
- Session options `enableCpuMemArena` false, `enableMemPattern` false and sequential execution changed nothing measurable.
- A fully 16-bit LaMa does not load (a type error in a Fourier block). A fully 16-bit GFPGAN gives broken faces (77 levels
  off out of 255).
- LaMa at 256 px leaves visible marks; 384 px is a little softer and saves about 0.3 GB of graphics memory. Not used:
  the processor path is the lighter try.
- LaMa with 16-bit weights (`HiggityPiggity/lama-onnx-fp16`, Apache-2.0) halves the download, but on its own it does not
  shrink the memory a run takes.
- A 16-bit Real-ESRGAN at 128 px tiles peaked at 0.68 GB, 0.51 levels off. Not used, because it would be a new file and
  the 128 px tiles already fit.

## Not verified
Nothing here was run on an iPhone or in Safari's WebGPU. Safari does not publish its per-tab limits, so the phone
conclusions are inferred from Chromium and WebKit measurements on Windows. The next check is one Object remover Best run
on an iPhone 15, in a private window, on a 24 MP photo.

## Tests
`tests/ai-memory.test.js` (see tests/README.md).
