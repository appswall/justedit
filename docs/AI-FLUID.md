# AI runs on phones: what held the page, what changed, the numbers

Owner, 19 December 2026: the animation over the photo while the AI works hangs a lot on phones; "Do that for all AI features
too." Branch `feat/ai-run-fluid` (not pushed, not deployed). Every feature and every result is kept: each change is checked
against the old way, pixel for pixel, in `tests/ai-fluid.test.js`.

## What was wrong

Every model already ran in a worker (onnxruntime-web, one thread: the site is not cross-origin isolated). The working wave
over the photo was already CSS, moved by transform and opacity (`le-orb.css`, `le-ai-shimmer.css`, 15 December). What froze
the page, and with it the wave's words, the progress bars and every tap, was the work around the models, done on the page's
own thread, plus two things that restyled the whole page in the middle of a run:

- module warm-up kept adding scripts and style sheets during a run (each sheet: a whole-page restyle, 60 to 90 ms on a phone);
- the wave's own style sheet is fetched when the first run begins (kept: the overlay is not fetched before an AI tool runs, tests/cutout.test.js; a one-time restyle);
- whole-photo pixel reads and writes (`getImageData` / `putImageData` of 9 to 64 MP) and per-pixel loops around each model;
- PNG encodes on the page (`toDataURL`, `toBlob`);
- the cut-out touch-ups (Refine hair, Clean colour, edges, hints, colour) ran their whole maths on the page at up to 4096 px.

## What changed (one commit each)

| Commit | Feature | Now |
|---|---|---|
| AI jobs: no background module loads while one runs (and the follow-up that holds first-touch prefetches too) | all | `LE.modules.hold()` while `LE.aiWorking` shows; `tools/ai-bench/` |
| Background removal: mask picture and PNG in the worker | cut-out, Text behind, AI tools, agents | worker builds the RGBA and the PNG; the scene skips reading app-made masks |
| Cut-out touch-ups off the page's thread | Refine hair, Clean colour, edges, hints, colour, outline, Precise tools preview | `le-kit-worker.js` runs the kit's own functions; the tint steps aside so the wave is seen |
| Upscale: picture in, picture out | Upscale (AI and Standard), recipes' upscale step | ImageBitmap both ways |
| AI working overlay: the pinned wave measures the page less often | all | every 1.5 s instead of 300 ms (events still place it at once) |
| Object remover: parts as pictures, finished patch back | Remove objects | worker crops, reads, grows, fills and blends; the page copies the patch in |
| Enhance photo: light pass and model picture in workers | Enhance photo | preview and full light pass in `le-enhance-worker.js`; AI step as pictures |
| Progress bars move by transform | background editor, Text behind | `--p` and transform, like the other bars |
| Text reading: page prepared in the reader's worker | Read text, Scan & read text, Make text editable, the eraser's Find text | shading, skew and the finder's input in `le-ocr-paddle-worker.js` |

Every new path keeps the old one behind a switch (`LE_KIT_ON_PAGE`, `LE_UPSCALE_ON_PAGE`, `LE_INPAINT_ON_PAGE`,
`LE_ENHANCE_ON_PAGE`, `LE_OCR_ON_PAGE`) and falls back to it by itself where a worker cannot draw (no OffscreenCanvas).

## The numbers

Measured with `tools/ai-bench/run.js` (Chromium, CPU slowed 4x, touch phone sizes, a 12 MP photo as a phone camera makes
it, the processor path), 3 runs each, medians, before (justedit main e41271c1) → after (this branch), run one after another
on a quiet machine. Raw files: `node tools/ai-bench/run.js --runs 3 --vp phone --json f.json`, then
`node tools/ai-bench/compare.js before.json after.json`.

- frozen ms: time the page's thread spent in tasks over 50 ms (nothing on the page answers then, and the wave's words and
  the progress bars stop);
- longest freeze: the longest such task; worst frame gap: the longest wait between two of the page's frames;
- overlay still at most: the longest time the working wave did not change on screen (from the compositor's frames, after
  its 600 ms fade in); overlay changes per s: how often it changed.
- `*` the object remover's model is not on this machine: the real worker runs with only the model replaced
  (`tests/fixtures/ai/fake-ort.js`, an answer after 1.5 s), so all of its page-side work is real.

### 390 x 844

| AI run | run time ms | frozen ms (long tasks) | longest freeze ms | worst frame gap ms | overlay still at most ms | overlay changes per s |
|---|---|---|---|---|---|---|
| background removal (Quick model) | 2459 → 2541 | 351 → 372 | 216 → 221 | 200 → 217 | 35 → 34 | 55 → 55 |
| cutout touch-up: Refine hair | 24363 → 4950 | 23298 → 860 | 21835 → 147 | 21849 → 200 | 23749 → 799 | 0 → 43 |
| background editor (open + run) | 3493 → 3550 | 963 → 973 | 462 → 460 | 483 → 483 | - → - | - → - |
| text behind subject | 3577 → 3553 | 1235 → 1017 | 290 → 285 | 533 → 517 | 44 → 41 | 54 → 54 |
| upscale Standard 2x (1600x1200) | 1073 → 1144 | 182 → 239 | 99 → 109 | 117 → 133 | 67 → 67 | 49 → 50 |
| upscale AI 2x (320x240) | 14907 → 15028 | 1413 → 121 | 106 → 68 | 100 → 83 | 817 → 817 | 44 → 44 |
| enhance photo (Quick, 1x, 640x480) | 35787 → 34869 | 2219 → 343 | 341 → 222 | 400 → 283 | 681 → 684 | 42 → 43 |
| enhance photo: open + light (12 MP) | 2308 → 1646 | 1493 → 888 | 838 → 518 | 900 → 583 | 668 → 442 | 2 → 4 |
| object remover (12 MP, stand-in model) | 6847 → 4734 | 4496 → 449 | 1677 → 140 | 1667 → 217 | 167 → 134 | 55 → 54 |
| depth map (12 MP) | 2659 → 2711 | 439 → 407 | 166 → 158 | 167 → 150 | 35 → 35 | 56 → 56 |
| face maps (12 MP) | 1270 → 1229 | 347 → 332 | 226 → 212 | 217 → 200 | 34 → 36 | 51 → 52 |
| text reading: prepare a 9 MP scan (the page's way, as before → the worker) | 1360 → 385 | 0 → 0 | 0 → 0 | 1350 → 33 | - → - | - → - |

### 360 x 740

| AI run | run time ms | frozen ms (long tasks) | longest freeze ms | worst frame gap ms | overlay still at most ms | overlay changes per s |
|---|---|---|---|---|---|---|
| background removal (Quick model) | 2523 → 2524 | 383 → 367 | 233 → 232 | 233 → 217 | 84 → 70 | 56 → 56 |
| cutout touch-up: Refine hair | 24235 → 4765 | 23132 → 470 | 21701 → 143 | 21716 → 167 | 23611 → 750 | 0 → 42 |
| background editor (open + run) | 3511 → 3426 | 974 → 973 | 472 → 425 | 483 → 433 | - → - | - → - |
| text behind subject | 3375 → 3428 | 1138 → 903 | 261 → 265 | 483 → 483 | 22 → 33 | 60 → 60 |
| upscale Standard 2x (1600x1200) | 1055 → 1106 | 185 → 178 | 101 → 114 | 117 → 117 | 84 → 84 | 44 → 46 |
| upscale AI 2x (320x240) | 14260 → 14606 | 1426 → 111 | 105 → 61 | 100 → 67 | 768 → 767 | 46 → 45 |
| enhance photo (Quick, 1x, 640x480) | 35907 → 35334 | 2039 → 318 | 333 → 221 | 367 → 267 | 634 → 700 | 41 → 42 |
| enhance photo: open + light (12 MP) | 2318 → 1545 | 1494 → 799 | 841 → 459 | 883 → 500 | 668 → 408 | 2 → 4 |
| object remover (12 MP, stand-in model) | 6864 → 4737 | 4449 → 445 | 1694 → 137 | 1683 → 217 | 166 → 167 | 54 → 53 |
| depth map (12 MP) | 2553 → 2704 | 243 → 378 | 143 → 149 | 150 → 150 | 84 → 83 | 56 → 56 |
| face maps (12 MP) | 1229 → 1475 | 341 → 402 | 218 → 236 | 217 → 233 | 96 → 80 | 50 → 50 |
| text reading: prepare a 9 MP scan (the page's way, as before → the worker) | 1387 → 384 | 0 → 0 | 0 → 0 | 1367 → 50 | - → - | - → - |

What this means on a phone:

- Refine hair (and Clean colour, edges, hints, colour) used to hold the page for the whole run: one 21.8 s freeze on a
  12 MP photo, the wave hidden under the tint. Now the longest freeze is 0.15 s, the run is five times shorter (the page no
  longer fights the work), and the wave moves 43 times a second.
- The object remover's freezes went from 4.5 s in all (longest 1.7 s) to 0.45 s (longest 0.14 s).
- Enhance photo: 2.2 s → 0.3 s frozen during a run; opening it on a 12 MP photo, longest freeze 0.84 → 0.5 s.
- AI upscale: 1.4 s → 0.1 s frozen. Text reading's page preparation: a 1.4 s freeze → none.
- Background removal, the background editor, Text behind subject, Standard upscale, depth and face maps were already light on
  a quiet machine and are about the same; what they gain is on a busy one (the warm-up no longer loads modules during a
  run: on a phone that had not finished its warm-up, 20 restyles of 60 to 90 ms during one cut-out). The remaining freezes
  of 0.2 to 0.5 s there are the studio's own panel redraws and the photo scaled before the model (see below).

Frame strips (the wave over the photo every 150 ms, before and after) are in the hand-over notes folder, `ai-fluid-strips/`.

## Not changed, for later

Followed up on 19 December 2026 in docs/ANIMATION-LOAD.md (branch `feat/anim-load`): the Refine brush, the page-side scaling
before background removal, PDF Studio's bar and the encode on Use photo and Download are done there; the panel redraw partly.
The list below is as it was written.

- Refine brush (painting by hand on a cut-out): each frame of a stroke still re-reads the whole working mask in the scene
  (`rec._cutAlpha` cleared on every frame, `le-studio-cutout.js` liveUpdate). Interactive painting, not a model run.
- The photo is still scaled down to the model's working size on the page before the background remover's worker gets it
  (`le-bgremove.js` run), and the object finder and the maps copy their picture (`createImageBitmap`): 100 to 300 ms at 4x.
- Use photo and Download encode the full-size result on the page (`toBlob`, then the studio's ingest) for Remove objects,
  Enhance and Upscale. After the run, not during it.
- The studio panel's own redraw when a run starts and ends (one task of up to 400 ms at 4x on a phone).
- PDF Studio's progress card bar still sets a width (its container-query fill is drawn by transform already).
- The first AI run of a session adds the wave's style sheet (one whole-page restyle): kept, since the overlay is not fetched
  before an AI tool runs.
- Not checked on real phones; the bench uses Chromium's CPU throttling and the processor (WASM) path. Headless Chromium runs
  WebGPU on a software GPU, so the graphics-card paths were not measured.
- Threads stay at one per model: more need cross-origin isolation (COOP/COEP), which the site does not send (docs/DEPLOY.md).
  Input sizes were already capped by device (`LE.device.tier`, `navigator.deviceMemory`, `LE.perf` saver) in every engine.
