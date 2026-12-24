# Animations while an AI model is busy: what runs where, what changed

Owner, 19 December 2026, after the AI runs were made fluid (docs/AI-FLUID.md): are all the animations in the app glitch-free
on phones now? The honest answer then: the AI overlays and the studio's AI progress bars, yes; nothing else had been checked,
the page still froze for 0.2 to 0.5 s when a run started and ended, and nothing was tried on a real phone. This note is the
check: every animation and moving indicator in the studio, PDF Studio, tool pages and loaders, whether it keeps moving when the
page's own thread is busy, and what was changed so the ones that play during or near a run do. Branch `feat/anim-load` (not
pushed, not deployed). Tests: `tests/anim-load.test.js`. Bench: `tools/ai-bench/run.js --vp phone` (CPU slowed 4x).

## Two kinds of motion

- **Compositor**: the animation moves `transform` or `opacity` only, in CSS or the Web Animations API, and needs no script per
  frame. The browser hands it to its compositor thread, which keeps drawing frames while the page's thread is held by a model
  starting, a mask being made or a photo being encoded. This is what stays smooth.
- **Page thread**: anything else. A `width`, `height`, `top` or `left` that changes lays the page out again every frame; a
  `box-shadow`, `filter`, `clip-path`, `background-position` or colour that changes repaints every frame; a
  `requestAnimationFrame` loop, a `setInterval` or a canvas drawn by script runs on the page's thread by definition. All of
  these stop while the page is busy and catch up in a jump.

So the rule for anything that plays while a model works: move it with transform and opacity, and keep the page's own work
around it short. Text that changes (the wave's "Removing background… 40%") is page work by nature: it is limited to five
changes a second and stops while the page is held; the wave and the bars under it keep moving.

## During and near an AI run: every moving thing

"Near" means right before (opening an AI tool, the model's download), right after (the result arriving, the done toast,
Use photo, Download) or alongside (another panel open, an agent driving the tools).

| What | Where | How it moves | Runs on | Status |
|---|---|---|---|---|
| Working wave over the photo, its sweep and dots | `le-orb.css`, `le-orb.js` (`LE.wave`) | CSS keyframes, transform and opacity | compositor | already (15 Dec, `tests/ai-shimmer-smooth.test.js`) |
| Dotted overlay (pages without the feedback kit) | `le-ai-shimmer.css` | CSS keyframes, transform and opacity | compositor | already |
| Thinking orb (the spinning dot ball in pills, cards, tool pages) | `le-orb.css` `.le-orb`, `le-orb.js` | CSS keyframes, transform and opacity; the SVG is made once | compositor | already |
| The wave's words and share ("… 40%") | `le-orb.js` `say()` | text, at most 5 changes a second | page thread (text) | kept: words are page work; they stop while the page is held |
| The wave and its pill finding their place | `le-orb.js` `place()`, `le-feedback.js` `foot()` | measures the page, sets position | page thread | **changed**: no longer every frame while a bar eases (below) |
| Studio AI panel card bar, indeterminate slide | `studio-ai.css` `.ai-bar` | `--p` and transform; `ai-slide` transform | compositor | already |
| Cut-out bar, upscale bar, Text behind bar, photo workspace bar, background editor bar | `studio-cutout.css`, `studio-upscale.css`, `studio-textfx.css`, `studio-bench.css`, `le-studio-cutout-editor.js` | `--p` and transform | compositor | already (AI-FLUID) |
| Press feedback bar on the pressed button | `le-feedback.css` `.le-fb.is-p` | scaleX | compositor | already |
| Tool page meter (background remover, upscale, photo to art, compress PDF) | `le-tool-pages.css` `.tw-meter` | `--p` and transform; `tw-slide` transform | compositor | **fixed**: the background remover, Photo to art and Compress PDF pages set a width the stylesheet no longer used, so the fill was out of sight; they set `--p` now |
| PDF Studio progress card (text reading, Make editable, conversions, OCR) | `pdf-studio.css` `.ps-prog-bar`, `le-pdf-studio.js` `progress()` | was: script set a width, a container-query fill followed by transform | page thread layout per update | **fixed**: `--p` and transform, the fill never resized |
| Pet companion's "Getting smarter" bar (its own model download) | `studio-pets.css` `.pt-prog`, `le-studio-pets.js` | was: `transition: width` | page thread every frame | **fixed**: `--p` and transform |
| Batch edit bars (batch cut-outs, upscales) | `studio-batch.css` `.bw-bar`, `le-studio-batch.js` | was: `transition: width` | page thread every frame | **fixed**: `--p` and transform |
| Recipes run bar (steps include cut-out and upscale) | `studio-recipes.css` `.sxr-bar`, `le-studio-recipes.js` | was: `transition: width` | page thread every frame | **fixed** |
| Export / Download progress (right after a run) | `studio-export.css` `.sxe-bar`, `le-studio-export.js` | was: `transition: width` | page thread every frame | **fixed** |
| Workflow bars (HRA proof pack, wedding sneak peek) | `wf-kit.css` `.wfk-bar`, `le-wf-hra.js`, `le-wf-sneak.js` | was: `transition: width` | page thread every frame | **fixed** |
| Studio progress fill, converter, recipes page bars | `.sx-progress`, `.cv-prog-bar`, `.rx-bar` | script sets a width, the fill follows by transform (container query) | compositor for the motion; a small layout per update | kept (not used by AI runs) |
| Done check: pop | `app.css` `le-done-pop` on `.toast.is-done::before`, `.sx-toast.is-done::before` | scale and opacity | compositor | already |
| Done check: the soft ring after "Downloaded", "Saved", a cut-out's toast | `app.css` `le-done-ring` | was: box-shadow grows and fades | page thread every frame | **fixed**: a disc behind the check scales and fades (`::after`) |
| Toasts sliding in and out | `app.css` `.toast`, `studio.css` `.sx-toast` | transform and opacity transitions | compositor | already |
| Phone sheet (the panel) and the tab bar sliding | `le-motion.js` sheet driver, `studio.css` `.sx-panel`, `.sx-tabs` | transform; height set once at rest | compositor | already |
| Phone object toolbar, mode bars, pop-overs as sheets | `studio.css` `.sx-pop.is-sheet`, mode bar | transform transitions | compositor | already |
| Agent banner's breathing dot (an agent driving AI tools) | `studio-agent.css` `.sxa-dot` | was: box-shadow `sxa-breathe`, forever | page thread every frame | **fixed**: a disc around the dot scales and fades |
| Agent highlight ring (what the agent touches) | `studio-agent.css` `.sxa-ring` | was: box-shadow grows | page thread every frame | **fixed**: a near and a far halo trade places by opacity |
| Agent pointer gliding | `studio-agent.css` `.sxa-pointer` | transform and opacity transitions | compositor | already |
| Picture tiles loading (panels, cards, the background sheet after a cut-out) | `app.css` `.le-iwp`, `app.js` image watcher | was: animated `background-position` | page thread every frame | **fixed** where the tile can hold it: a layer moved by transform (`.le-iws`) on tiles that are positioned and clip already; other tiles keep the painted sweep (changing their box could move their contents) |
| Skeleton blocks | `app.css` `.skel` | a pseudo-element moved by transform | compositor | already |
| Phone preload, the pet race loader | `le-phone-gate.js` | pets, trails and bar by transform; hop and sway keyframes | compositor | already |
| Refine brush overlay (painting by hand on a cut-out) | `le-studio-cutout.js` `liveUpdate()`, `drawOverlay()` | canvas redrawn each frame of a stroke | page thread (canvas) | kept (a canvas has to be drawn); **changed**: only the part under the brush and the cursor is drawn again while a stroke paints, no whole-mask read-back and no preview copy per frame (below) |
| Canvas zoom and pan easing, Fit after a run | `le-studio.js` view tween, `le-objects.js` | rAF, the scene redrawn per frame | page thread (canvas) | kept: the design is a canvas |
| Studio AI panel's job painter | `le-studio-ai.js` `paintJobs` every 160 ms | words and `--p` | page thread (light DOM) | kept; the bar eases on the compositor |
| Background editor's stage | `le-studio-cutout-editor.js` `draw` | canvas, on change | page thread (canvas) | kept |

## What changed (one place each)

| Change | Files | Why |
|---|---|---|
| Ten progress bars move by `--p` and transform | `pdf-studio.css`/`le-pdf-studio.js`, `studio-pets.css`/`le-studio-pets.js`, `studio-batch.css`/`le-studio-batch.js`, `studio-recipes.css`/`le-studio-recipes.js`, `studio-export.css`/`le-studio-export.js`, `wf-kit.css`/`le-wf-hra.js`/`le-wf-sneak.js`, `le-tool-remover.js`, `le-tool-art.js`, `le-tool-pdfsize.js` | a width transition is laid out every frame; three tool pages showed no fill at all |
| Done ring, agent dot and agent ring by transform and opacity | `app.css`, `studio-agent.css` | box-shadow repaints every frame |
| Loading tiles sweep by transform where safe | `app.js`, `app.css` | background-position repaints every frame |
| The wave re-places itself only for transitions that can move it | `le-orb.js` | every bar's ease fired `transitionrun`, and each one made the wave measure the page and hit-test the canvas foot on every frame for half a second: during a run with a bar moving, that never stopped |
| The pill's spot: fewer hit tests | `le-feedback.js` `foot()` | 32 px steps, then 8: the same spot (tested against the old scan) with a quarter of the page walks |
| Background removal: the worker scales the photo | `le-bgremove.js` | the page drew the 12 MP photo down to the model's size, its longest task in a cut-out; up to 12.6 MP and not on an older phone or an iPhone or iPad (Safari ends a tab holding a second whole copy; tests/cutout-ios.test.js), the photo goes to the worker whole and the worker scales it (the same mask, tested); `LE_BGREMOVE_PAGE_SCALE` keeps the old way |
| Refine brush: no read-back, no copy, a smaller mask while painting | `le-studio-cutout.js`, `le-objects.js` | the working mask is marked white with alpha, so the scene does not read 12 MP back on every frame; a cut-out layer's preview is lent to the cut-out step (which draws into a canvas of its own) instead of copied first; while the finger is down the layer is drawn at screen size from a 2048 px copy of the mask (smoothing the 12 MP mask for quality rebuilt its smaller sizes on every frame), and from the whole mask once it lifts; `LE_BRUSH_FULL` keeps the old way |
| Use photo and Download encode in a worker | `le-engine.js` `LE.encode`, `le-studio-eraser.js`, `le-studio-enhance.js`, `le-studio-upscale.js` | the browser's PNG encoder fell back to one long task on a busy page (0.8 s at 4x for 12 MP); the same file, made off the page (tested, pixel for pixel); `LE_ENCODE_ON_PAGE` keeps the old way |
| The object finder keeps its small copy | `le-detect.js` | the background editor asks twice per opening; each scaled the 12 MP photo down again |
| Refine brush: only the part under the brush is drawn again while painting | `le-studio-cutout.js` | the overlay (two full-screen picture draws at a phone's pixel ratio), the picture of what is removed and the mask copy were drawn whole on every frame |
| Depth, face and segment maps: the worker scales the photo | `le-maps.js`, `le-maps-worker.js` | the page drew the 12 MP photo down before handing it over; same rule and switch style as background removal (`LE_MAPS_PAGE_SCALE`) |

Also fixed on the way, in the tests (each failed on main too): `feedback` and `icon-motion` placed a button in the header or
tapped a tab while a layer was selected, and on a phone a selection swaps the tabs for the object's toolbar, whose row lies
over the header; `upscale` waited 90 s when its model file is missing (the stand-in for the backup host read that file and
never answered); `detect`'s site-copy case now skips when the git-ignored copy is not on disk (it passes with it).

## The leftovers from docs/AI-FLUID.md

| Leftover | Now |
|---|---|
| Refine brush re-reads the whole mask every frame | **fixed**: the mask is marked white with alpha (no read-back), the preview is lent instead of copied, and while the finger is down the layer is drawn from a copy of the mask at most 2048 px a side, at screen size; when the finger lifts it is drawn from the whole mask, as before. While a stroke paints, the overlay, the picture of what is removed and that copy are drawn again only where the stroke changed them since the last frame (and where the cursor was and is); everything is drawn once the finger lifts (tested: the overlay drawn in parts equals a whole redraw). |
| Photo scaled on the page before background removal | **fixed** up to 12.6 MP on devices that are not `older`; bigger photos and older phones keep the page's scaling to hold one copy at a time. The object finder's copy is kept for a second ask. The depth and face maps (and the segment maps) send the whole photo too, and their worker scales it with the same draw: the same maps (tested); `LE_MAPS_PAGE_SCALE` keeps the old way. |
| Studio panel redraw when a run starts and ends | **partly**: the wave no longer measures the page on every frame while bars ease, and the finder no longer scales twice. What is left at the end of a cut-out is one task of about 0.3 s at 4x (the scene drawing the cut-out layer for the first time and the panel's redraw); the background editor's first layout when it opens (about 0.23 s at 4x) has to happen before its first frame. |
| PDF Studio's progress card bar sets a width | **fixed** |
| Full-size encode on Use photo or Download | **fixed** for Remove objects, Enhance and Upscale (`LE.encode`), and since 23 December 2026 for every download of 3 MP or more (`LE.exportImage` hands it to `LE.encode`, one at a time, same bytes; AVIF and a target file size are still written on the page). Measured after the change, the studio taking in the new photo is small on the page: the photo is decoded off the page, then one draw, its thumbnail and a hash (about 0.15 s at 4x in all, in short tasks). |
| The wave's style sheet on the first AI run | kept (as before: not fetched before an AI tool runs) |

## The numbers

Measured with `tools/ai-bench/run.js --runs 3 --vp phone` (Chromium, touch phone at 390 x 844, CPU slowed 4x, a 12 MP photo
as a phone camera makes it), medians of 3, main (2ace7b4d) → this branch, one after the other on the same machine. The machine
was shared with other work, so a difference of 10 per cent either way is noise. Columns as in docs/AI-FLUID.md: frozen ms is
the time the page's thread spent in tasks over 50 ms, the longest freeze is the longest such task, worst frame gap is the
longest wait between two of the page's frames; the overlay columns come from the compositor's frames. The AI upscale and the
Enhance photo AI run were skipped (their model is not on this machine). `*` in the raw output: the object remover's model is
a stand-in (`tests/fixtures/ai/fake-ort.js`), everything around it is real.

### Canvases drawn in memory (the bench's default)

| AI run | run time ms | frozen ms (long tasks) | longest freeze ms | worst frame gap ms | overlay still at most ms | overlay changes per s |
|---|---|---|---|---|---|---|
| cutout (Quick model) | 5365 → 4934 | 951 → 468 | 486 → 297 | 483 → 350 | 734 → 743 | 42 → 41 |
| cutout touch-up: Refine hair | 11395 → 11069 | 483 → 510 | 280 → 294 | 350 → 400 | 801 → 799 | 40 → 42 |
| refine brush: a stroke on a 12 MP cut-out | 26849 → 4384 | 16876 → 564 | 347 → 119 | 450 → 133 | - → - | - → - |
| background editor (open + run) | 7323 → 6695 | 2142 → 1335 | 914 → 658 | 967 → 700 | - → - | - → - |
| text behind subject | 6649 → 6294 | 1756 → 1402 | 460 → 477 | 750 → 917 | 278 → 255 | 28 → 28 |
| upscale Standard 2x (1600x1200) | 2757 → 2774 | 328 → 327 | 154 → 160 | 200 → 200 | 67 → 66 | 56 → 56 |
| enhance photo: open + light (12 MP) | 3422 → 3411 | 2376 → 2446 | 1080 → 1108 | 1200 → 1233 | 904 → 857 | 1 → 1 |
| object remover (12 MP, stand-in model) | 9322 → 9155 | 914 → 947 | 245 → 270 | 400 → 400 | 317 → 319 | 52 → 52 |
| object remover: Use photo (12 MP) | 5700 → 1523 | 440 → 430 | 197 → 200 | 200 → 200 | 267 → 57 | 50 → 51 |
| text reading: prepare 9 MP (page) | 3091 → 3172 | 0 → 0 | 0 → 0 | 3083 → 3150 | - → - | - → - |
| text reading: prepare 9 MP (worker) | 670 → 712 | 0 → 0 | 0 → 0 | 67 → 67 | - → - | - → - |
| depth map (12 MP) | 5647 → 3738 | 818 → 330 | 306 → 141 | 300 → 150 | 733 → 416 | 42 → 46 |
| face maps (12 MP) | 2326 → 1257 | 764 → 134 | 450 → 134 | 450 → 133 | 106 → 37 | 50 → 52 |

### Canvases on a graphics card (`--gpu`, SwiftShader), the three runs with the most canvas work

On a phone a 2D canvas lives on the graphics card, so this is the closer picture for work that draws canvases.

| AI run | run time ms | frozen ms (long tasks) | longest freeze ms | worst frame gap ms | overlay still at most ms | overlay changes per s |
|---|---|---|---|---|---|---|
| refine brush: a stroke on a 12 MP cut-out | 7189 → 3505 | 3695 → 946 | 278 → 278 | 283 → 267 | - → - | - → - |
| object remover: Use photo (12 MP) | 7037 → 1959 | 534 → 444 | 179 → 213 | 167 → 200 | 145 → 67 | 18 → 26 |
| cutout (Quick model) | 6979 → 6353 | 983 → 186 | 778 → 87 | 783 → 300 | 715 → 742 | 26 → 26 |

What this means on a phone:

- A cut-out (Remove background, and everything built on it: Text behind, the AI tools, agents): the page is held about half
  as long (951 → 468 ms at 4x), the longest freeze 0.49 → 0.30 s; with canvases on the graphics card 983 → 186 ms frozen and
  the longest freeze 0.78 → 0.09 s.
- The background editor: 2.1 → 1.3 s frozen, the longest freeze 0.91 → 0.66 s (the object finder no longer scales the photo
  twice, the worker scales it for the model).
- Painting with the Refine brush on a 12 MP cut-out: a one-second stroke took 27 s at 4x with canvases drawn in memory (17 s
  frozen, the screen updated 4 times a second); now 4.4 s (0.56 s frozen, the longest freeze 0.12 s, 20 times a second).
  With canvases on the graphics card 3.7 → 0.95 s frozen; its longest frame, the redraw from the whole mask when the finger
  lifts, is as long as before (0.28 s).
- Use photo after Remove objects: 5.7 → 1.5 s from the tap to the photo in the design (7.0 → 2.0 s on the graphics card);
  the encode no longer waits for idle moments on a busy page.
- The wave over the photo was already smooth; the bars, the done ring, the agent's dot and ring and the loading tiles now are
  too (tests/anim-load.test.js holds the page for 1.6 s and checks the compositor's frames).
- Depth map: 818 → 330 ms frozen, the longest freeze 0.31 → 0.14 s; face maps 764 → 134 ms, longest 0.45 → 0.13 s (the
  worker scales the photo).
- Refine hair, Standard upscale, the object remover's run, text reading: the same (within noise). Their remaining freezes
  are the studio's own redraws of the layer.

## Not changed: page-thread animations away from AI runs

None of these play while a model works; each is short and starts from a tap, a hover or a page's own first view.

- Hover and focus colours, borders and shadows (about 410 transitions): one repaint of a small element, 120 to 250 ms.
- Home page, hub heroes and footer demos (`home.css`, `hub-hero.css`, `le-footer.css`, `tools-page.css`): clip-path wipes,
  `left` slides, a typing reveal. Marketing pages with no AI run on them.
- Shimmer placeholders that animate `background-position`: studio home, stock photos, gradients, looks, illustrations, lab,
  mockups, collage, recipes landing, search, workflow kit (`sh-shimmer`, `lsg-shimmer`, `sxg-shimmer`, `lk-shimmer`,
  `il-shimmer`, `sx-lab-shimmer`, `mu-shimmer`, `sx-skel`, `rx-shimmer`, `qs-shine`, `wfk-sk`). They show while a list
  loads, not during a run; `sx-shimmer` and `ps-shimmer` are no longer used by anything.
- One-off flashes that point at something (box-shadow): `sx-attn` (Share pressed), `sxr-flash` (a recipe card),
  `ps-mark-flash`, `xp-flash`, `lp-pulse` (install), `pt-flash`.
- Fold open and close in panels (`le-panelux.js`, height through the Web Animations API), the section list on tool pages
  (`le-page-nav.css`, grid rows), the segmented control's thumb, the profile, welcome and share dots (width), the pen size
  dot, the pet's ball (`left`). Each follows a tap and lasts 120 to 320 ms.
- Canvas loops that are canvases by nature: the 3D view, the animation player, the present mode, the pattern maker, the
  gradient preview, the grid trail on the home page.

## How this was checked

- The inventory below was taken from the code (every `@keyframes`, every `transition`, every `requestAnimationFrame` and
  `setInterval` in `assets/`), then each one near an AI run was read where it is used.
- `tests/anim-load.test.js`: the bars' styles and scripts; the share each bar shows; every animation running during and right
  after a run on a phone (the wave, a bar, the done check, the agent's dot and ring, a loading tile) moves only transform
  and opacity (from `document.getAnimations()`); the agent dot and a loading tile keep changing on screen in the compositor's
  frames while the page's thread is held for 1.6 s; a bar's ease no longer makes the wave measure; the pill's spot equals
  the old scan's; the Refine brush reads no whole mask during a stroke; background removal's mask is the same both ways;
  `LE.encode` makes the same file. Eight of the first nine cases fail on main (the ninth checks that a spot did not move); a tenth checks that the depth and face
  maps are the same whoever scales the photo. The brush and maps rows were measured after the other rows, the same way.
- `tools/ai-bench/run.js` gained two scenarios (a Refine brush stroke on a 12 MP cut-out, and Use photo after Remove
  objects), a `--gpu` switch (canvases drawn by a software graphics card, as phones draw them) and, with `--profile`, the
  callers of the slowest built-ins.
- Not checked on real phones. Headless Chromium draws canvases in memory on the page's thread unless `--gpu` is given, which
  makes canvas work look heavier than on a phone, and its timers are CPU throttling, not a phone's processor.

## Appendix: every animation, by file

Taken from `assets/` on this branch (vendor files left out). The two rows in `js/fx/le-fx-creative.js` are effect settings named
"transition", not CSS.

### Keyframe animations, by file (442)

| File | Compositor (transform, opacity) | Page thread (what they animate) |
|---|---|---|
| `css/agent-cli-page.css` | ac-blink, ac-in | - |
| `css/agents-landing.css` | ag-word, ag-rise, ag-lift, ag-pop | - |
| `css/ai-agents.css` | ag-in, ag-pop, ag-roll | - |
| `css/app.css` | le-spin, le-skel-sweep, le-img-in, le-iws, le-rise, le-done-pop, le-done-ring, le-pop-in | le-skel (background-position); le-done-draw (clip-path) |
| `css/convert.css` | cv-spin, cv-shimmer, cv-indet | - |
| `css/expert.css` | xp-page-in | xp-flash (box-shadow) |
| `css/gallery.css` | ga-pop, ga-dlg, ga-fade | - |
| `css/gradient-studio.css` | gst-in | - |
| `css/help.css` | hc-pop | - |
| `css/home-catch.css` | nx-sweep | - |
| `css/home-tools.css` | lh-s2-bob | - |
| `css/home.css` | lh-word, lh-rise, lh-drift, lh-lift, lh-scan, lh-marq, lh-bars, lh-ring, lh-float, lh-sway, lh-flutter, lh-bob, lh-marq-band, lh-breathe, lh-wag, lh-hop, lh-flip, lh-dance, lh-chomp, lh-waddle, lh-snooze, lh-say, lh-zz, lh-heart, lh-conf, lh-sun, lh-bob, lh-spin, lh-blink, lh-pbreathe, lh-pwag, lh-ptwitch, lh-pflap, lh-phop, lh-pin, lh-pheart, lh-pwalk, lh-peat, lh-fdrop, lh-roll | lh-ping (box-shadow); lh-type (clip-path); lh-feat (clip-path); lh-vs-go (left); lh-vs-stay (box-shadow) |
| `css/hub-hero.css` | hs-rise, hs-blink, hs-breathe, hs-twitch, hs-ready, hs-modal-in, hs-fade, hs-cut-beam, hs-cut-fill, hs-chip, hs-look-move, hs-size-k, hs-co, hs-merge, hs-sq-page, hs-sq-old, hs-sq-new, hs-sq-bar, hs-stamp, hs-ocr-beam | hs-cut-wipe (clip-path); hs-look-clip (clip-path); hs-size (clip-path); hs-sig (stroke-dashoffset); hs-ocr (clip-path); hs-ocr-em (background, box-shadow) |
| `css/le-agent-quick.css` | aq-in, aq-fade, aq-up | - |
| `css/le-ai-shimmer.css` | le-shim-in, le-shim-out, le-shim-w1, le-shim-w1i, le-shim-w2, le-shim-w2i, le-shim-b, le-shim-bi, le-shim-pulse, le-shim-breathe | - |
| `css/le-feedback.css` | le-fb-top, le-fb-spin, le-fb-pulse, le-fb-in, le-fb-out, le-fb-run, le-fb-sweep, le-fb-hold, le-fb-pop | le-fb-draw (stroke-dashoffset) |
| `css/le-footer.css` | lh-lift, lh-heart, lh-spin, lh-blink, lh-pbreathe, lh-pwag, lh-ptwitch, lh-pflap, lh-phop, lh-pin, lh-pheart, lh-pwalk, lh-peat, lh-fdrop, lh-roll, lh-sc-drift, lh-sc-bob, lh-sc-flit, lh-lnudge, lh-pjump, lh-sc-glow, lh-sc-wander | lh-feat (clip-path) |
| `css/le-grad-editor.css` | lge-nudge | - |
| `css/le-icon-motion.css` | im-lift, im-drop, im-rise, im-sparkle, im-twinkle, im-beat, im-lid, im-turn, im-spin, im-spin-back, im-half, im-tilt, im-write, im-rub, im-blink, im-shackle, im-ring, im-quarter, im-nudge-r, im-nudge-l, im-nudge-d, im-nudge-u, im-undo, im-redo, im-pop, im-up, im-down, im-out-tl, im-out-br, im-out-bl, im-out-tr, im-out-l, im-out-r, im-cursor, im-wave, im-wobble, im-slide-l, im-slide-r, im-grow, im-flip-x, im-flip-y, im-press, im-float, im-moon, im-expand, im-squeeze, im-tick, im-magnet | - |
| `css/le-kit.css` | k-spin, k-shimmer, k-pop | - |
| `css/le-motion.css` | le-sweep, le-reveal | - |
| `css/le-objects.css` | le-press-in, le-press-out, le-lift | - |
| `css/le-orb.css` | le-orb-turn, le-orb-breathe, le-orb-scan, le-orb-back, le-orb-tick, le-orb-pulse, le-wave-a, le-wave-b, le-wave-veil, le-wave-c, le-wave-d | - |
| `css/le-page-nav.css` | le-sway, le-sway-b, le-pop | - |
| `css/le-panelkit.css` | pk-page-in, pk-page-back, le-auto-in, pk-fade | - |
| `css/le-panelux.css` | le-fold-in | - |
| `css/le-profile.css` | bps-pop | - |
| `css/le-pwa.css` | lp-rise, lp-fade | lp-pulse (box-shadow) |
| `css/le-skins.css` | le-aq-sheet, le-lm-float, le-lm-breathe | - |
| `css/le-start.css` | ls-in, ls-fade | - |
| `css/le-studio-home.css` | sh-sweep, sh-open-bar | sh-shimmer (background-position) |
| `css/le-studio-search.css` | - | qs-shine (background-position) |
| `css/le-tool-pages.css` | gs-in, tw-pulse, tw-slide | - |
| `css/le-trust.css` | lt-in | - |
| `css/le-welcome.css` | lw-in | - |
| `css/legal.css` | lg-fold | - |
| `css/makers-photobooth.css` | mkp-pop, mkp-flash | - |
| `css/mini-shell.css` | msd-fade, msd-in, msd-up | - |
| `css/mini-studio.css` | ms-pop, ms-sheet-up, ms-fade | - |
| `css/mockup-studio.css` | - | mu-shimmer (background-position) |
| `css/pages.css` | pg-rise, pg-lift, pg-settle, pg-drift, pg-bob, pg-hx-drift, pg-hx-float, pg-hx-in, pg-hx-obj | pg-hx-pulse (box-shadow); pg-hx-cap (filter) |
| `css/pdf-edittext.css` | pet-in | - |
| `css/pdf-resume.css` | rsm-wait-in, rsm-pop-in | - |
| `css/pdf-security.css` | sec-spin | - |
| `css/pdf-studio.css` | ps-spin, ps-sweep, ps-rise, ps-open, ps-slide, ps-fade, pa-run, pa-scan | ps-shimmer (background-position); ps-mark-flash (background, box-shadow) |
| `css/qr.css` | qr-pulse | - |
| `css/recipes-landing.css` | rl-drift, rl-in, rl-rise | - |
| `css/recipes.css` | rx-sweep, rx-wipe-clip, rx-wipe-shift, rx-wipe-line, rx-spin, rx-sheet-in | rx-shimmer (background-position) |
| `css/resume-page.css` | rb-deal, rb-rise | - |
| `css/shape-landing.css` | sg-drift, sg-float | - |
| `css/shape-studio.css` | ss-in, ss-sheet-in | - |
| `css/studio-3d.css` | s3-pulse | - |
| `css/studio-agent.css` | sxa-breathe, sxa-ring, sxa-near, sxa-far, sxa-grow, sxa-shrink, sxa-fade | - |
| `css/studio-ai.css` | ai-in, ai-slide | - |
| `css/studio-animate.css` | sxa-fade, sxa-rise, sxa-drop, sxa-sl, sxa-sr, sxa-pop, sxa-zoom, sxa-pan, sxa-type, sxa-type2, sxa-type3, sxa-type4, sxa-in | sxa-wipe (clip-path); sxa-blur (filter) |
| `css/studio-background.css` | sxb-rise, sxb-spin | - |
| `css/studio-batch.css` | bw-in | - |
| `css/studio-bench.css` | benchInd | - |
| `css/studio-collage.css` | sx-spin, sx-cg-fin, sx-cg-art | sx-skel (background-position) |
| `css/studio-cutout.css` | sxc-slide | - |
| `css/studio-elements.css` | el-tile-in | - |
| `css/studio-export.css` | sxe-pulse | - |
| `css/studio-findtext.css` | sx-ft-flash, sx-ft-flash-still | - |
| `css/studio-folders.css` | fo-pulse | - |
| `css/studio-gradients.css` | - | sxg-shimmer (background-position) |
| `css/studio-illustrations.css` | - | il-shimmer (background-position) |
| `css/studio-lab.css` | - | sx-lab-shimmer (background-position) |
| `css/studio-looks.css` | - | lk-shimmer (background-position) |
| `css/studio-makers.css` | mkw-in, mkw-back | - |
| `css/studio-objrail.css` | sx-orail-in, sx-orail-down | - |
| `css/studio-pen.css` | sxv-bar-in | - |
| `css/studio-pets.css` | pt-blink, pt-breathe, pt-bob, pt-step, pt-wag, pt-ear, pt-hop, pt-land, pt-stretch, pt-tilt, pt-think, pt-wiggle, pt-groom, pt-no, pt-purr, pt-knead, pt-roll, pt-binky, pt-flip, pt-pounce, pt-eat, pt-chomp, pt-crumb, pt-drop-food, pt-zz, pt-heart, pt-word, pt-whisper-in, pt-whisper-in-l, pt-cloud-in, pt-ponder, pt-shy, pt-yawn, pt-spin, pt-bat, pt-confetti, pt-pop, pt-drop | - |
| `css/studio-photo.css` | ph-pulse | - |
| `css/studio-photos.css` | ph-spin | - |
| `css/studio-present.css` | sxpr-spin | - |
| `css/studio-recipes.css` | sxr-wipe-clip, sxr-wipe-shift, sxr-wipe-line | sxr-flash (box-shadow) |
| `css/studio-resizecopy.css` | rc-pulse | - |
| `css/studio-shell.css` | sx-mm-panel, sx-mm-card, sx-modebar-in, le-orb-turn, le-orb-breathe, le-orb-pulse | sx-attn (box-shadow) |
| `css/studio-stock-setup.css` | pls-spin | - |
| `css/studio-stock.css` | lsg-spin, lsg-in | lsg-shimmer (background-position) |
| `css/studio-textfx.css` | sxtb-slide, sxtb-sheen, sxtb-in | - |
| `css/studio.css` | sx-blink, sx-panel-slide, sx-panel-leave, sx-pop, sx-pulse, sx-spin, sx-rise, sx-photo-wait-in, sx-sheet-in, sx-fade, sx-sweep, sx-panel-fade, sx-open-bar, sx-sheet-rise | sx-shimmer (background-position) |
| `css/tools-page.css` | tp-edge, tp-sq | tp-cut (clip-path) |
| `css/tools.css` | tl-rise, tl-spin, tl-indet, tl-pulse, tl-in, tl-sheen, tl-pop | tl-check (stroke-dashoffset) |
| `css/verify.css` | vf-in, vf-spin | - |
| `css/wf-kit.css` | wfk-in | wfk-sk (background-position) |
| `css/wordart-studio.css` | sxwa-spin | - |
| `js/le-phone-gate.js` | le-gate-hop, le-gate-sway | - |
| `js/le-studio-cutout-editor.js` | cxeInd | - |
| `pdf-studio/index.html` | le-orb-turn, le-first, le-first-out | - |
| `studio/index.html` | le-orb-turn, le-first, le-first-out | - |

### Transitions, by file (859)

Compositor: transform, opacity, visibility only. Paint: colour, background, border, shadow, filter and other properties that repaint without moving anything (short, on hover, focus or a tap). Layout: width, height, position, `all` and the like (each frame lays the page out again).

| File | All | Compositor | Paint | Layout or `all` (line: value) |
|---|---|---|---|---|
| `css/agent-cli-page.css` | 7 | 1 | 6 | - |
| `css/agents-landing.css` | 3 | 2 | 1 | - |
| `css/ai-agents.css` | 1 | 0 | 1 | - |
| `css/app.css` | 30 | 12 | 18 | - |
| `css/compare.css` | 4 | 3 | 1 | - |
| `css/convert.css` | 18 | 10 | 8 | - |
| `css/docpages.css` | 3 | 0 | 3 | - |
| `css/embed.css` | 1 | 1 | 0 | - |
| `css/expert.css` | 17 | 8 | 9 | - |
| `css/gallery-grid.css` | 3 | 3 | 0 | - |
| `css/gallery.css` | 21 | 12 | 9 | - |
| `css/gradient-studio.css` | 2 | 1 | 1 | - |
| `css/help.css` | 9 | 5 | 4 | - |
| `css/home-catch.css` | 6 | 5 | 1 | - |
| `css/home-tools.css` | 8 | 5 | 2 | 93 `left 520ms var(--lh-spring, ease-out)` |
| `css/home.css` | 59 | 33 | 23 | 159 `height 400ms var(--ease-out), opacity 300ms, transform 400ms`; 177 `left 900ms var(--ease-out)`; 333 `left 900ms var(--ease-out), clip-path 900ms var(--ease-out)` |
| `css/hub-hero.css` | 22 | 7 | 15 | - |
| `css/le-agent-quick.css` | 2 | 1 | 1 | - |
| `css/le-agent-setup.css` | 1 | 1 | 0 | - |
| `css/le-art.css` | 2 | 1 | 1 | - |
| `css/le-downloads.css` | 1 | 0 | 1 | - |
| `css/le-evergrow.css` | 3 | 1 | 2 | - |
| `css/le-feedback.css` | 3 | 3 | 0 | - |
| `css/le-footer.css` | 27 | 17 | 10 | - |
| `css/le-grad-editor.css` | 7 | 3 | 4 | - |
| `css/le-kit.css` | 6 | 4 | 2 | - |
| `css/le-motion.css` | 2 | 2 | 0 | - |
| `css/le-objects.css` | 1 | 1 | 0 | - |
| `css/le-orb.css` | 4 | 4 | 0 | - |
| `css/le-page-nav.css` | 9 | 3 | 4 | 167 `grid-template-rows 200ms var(--le-ease-out), visibility 0s l`; 169 `grid-template-rows 200ms var(--le-ease-out), visibility 0s` |
| `css/le-panelkit.css` | 27 | 19 | 8 | - |
| `css/le-panelux.css` | 7 | 5 | 2 | - |
| `css/le-profile.css` | 13 | 10 | 2 | 251 `width var(--dur-2, 250ms) var(--ease-out, ease-out), backgro` |
| `css/le-pwa.css` | 9 | 6 | 3 | - |
| `css/le-share.css` | 1 | 0 | 0 | 72 `width 0.2s ease` |
| `css/le-skins.css` | 5 | 1 | 4 | - |
| `css/le-start.css` | 4 | 1 | 3 | - |
| `css/le-studio-home.css` | 11 | 5 | 6 | - |
| `css/le-studio-search.css` | 1 | 1 | 0 | - |
| `css/le-support.css` | 1 | 1 | 0 | - |
| `css/le-tool-pages.css` | 12 | 6 | 6 | - |
| `css/le-trust.css` | 1 | 1 | 0 | - |
| `css/le-welcome.css` | 5 | 4 | 0 | 24 `width 200ms cubic-bezier(0.2, 0.8, 0.2, 1), background-color` |
| `css/legal.css` | 7 | 1 | 6 | - |
| `css/makers-menu.css` | 1 | 0 | 1 | - |
| `css/mini-shell.css` | 5 | 1 | 4 | - |
| `css/mini-studio.css` | 18 | 4 | 14 | - |
| `css/mockup-landing.css` | 2 | 1 | 1 | - |
| `css/mockup-studio.css` | 4 | 2 | 2 | - |
| `css/pages.css` | 20 | 8 | 12 | - |
| `css/pdf-bulk.css` | 2 | 0 | 1 | 126 `width var(--dur-2, 200ms) ease` |
| `css/pdf-documents.css` | 4 | 0 | 3 | 236 `width var(--dur-2, 240ms) var(--ease, ease)` |
| `css/pdf-edittext.css` | 6 | 2 | 4 | - |
| `css/pdf-forms.css` | 2 | 1 | 1 | - |
| `css/pdf-legal.css` | 1 | 0 | 1 | - |
| `css/pdf-ocr.css` | 3 | 0 | 3 | - |
| `css/pdf-office.css` | 2 | 1 | 1 | - |
| `css/pdf-resume.css` | 9 | 1 | 7 | 113 `width var(--dur-3) var(--ease-out)` |
| `css/pdf-scan.css` | 2 | 1 | 1 | - |
| `css/pdf-security.css` | 1 | 0 | 1 | - |
| `css/pdf-studio.css` | 30 | 13 | 17 | - |
| `css/pdf-to-office.css` | 1 | 0 | 1 | - |
| `css/qr.css` | 3 | 2 | 1 | - |
| `css/recipes-landing.css` | 21 | 10 | 10 | 114 `background-color 700ms ease, backdrop-filter 700ms ease, -we` |
| `css/recipes.css` | 15 | 13 | 2 | - |
| `css/resume-page.css` | 5 | 1 | 4 | - |
| `css/shape-landing.css` | 7 | 3 | 4 | - |
| `css/shape-studio.css` | 12 | 7 | 5 | - |
| `css/studio-3d.css` | 3 | 2 | 1 | - |
| `css/studio-agent.css` | 3 | 2 | 1 | - |
| `css/studio-ai.css` | 4 | 1 | 3 | - |
| `css/studio-animate.css` | 3 | 1 | 2 | - |
| `css/studio-background.css` | 2 | 2 | 0 | - |
| `css/studio-batch.css` | 4 | 3 | 1 | - |
| `css/studio-bench.css` | 1 | 1 | 0 | - |
| `css/studio-bgfx.css` | 1 | 0 | 1 | - |
| `css/studio-blobs.css` | 1 | 0 | 1 | - |
| `css/studio-collage.css` | 9 | 5 | 4 | - |
| `css/studio-color.css` | 3 | 0 | 3 | - |
| `css/studio-ctxmenu.css` | 3 | 3 | 0 | - |
| `css/studio-cutout.css` | 5 | 3 | 2 | - |
| `css/studio-design.css` | 2 | 0 | 1 | 34 `width var(--dur-2, 200ms) var(--ease-out, ease-out)` |
| `css/studio-draw.css` | 3 | 0 | 3 | - |
| `css/studio-effects-visual.css` | 1 | 0 | 1 | - |
| `css/studio-elements.css` | 5 | 1 | 4 | - |
| `css/studio-export.css` | 2 | 2 | 0 | - |
| `css/studio-findtext.css` | 1 | 0 | 1 | - |
| `css/studio-folders.css` | 2 | 1 | 1 | - |
| `css/studio-fonts.css` | 1 | 1 | 0 | - |
| `css/studio-generators.css` | 1 | 0 | 1 | - |
| `css/studio-gradients.css` | 6 | 5 | 1 | - |
| `css/studio-icons.css` | 6 | 1 | 5 | - |
| `css/studio-illustrations.css` | 4 | 1 | 3 | - |
| `css/studio-lab.css` | 14 | 4 | 9 | 242 `flex-basis .2s var(--ease-out, ease)` |
| `css/studio-looks.css` | 2 | 0 | 2 | - |
| `css/studio-makers.css` | 9 | 4 | 5 | - |
| `css/studio-objrail.css` | 2 | 0 | 2 | - |
| `css/studio-pages.css` | 2 | 1 | 1 | - |
| `css/studio-panels-more.css` | 5 | 2 | 3 | - |
| `css/studio-pattern-maker.css` | 4 | 2 | 2 | - |
| `css/studio-patterns.css` | 2 | 1 | 1 | - |
| `css/studio-pen.css` | 2 | 0 | 1 | 34 `width 120ms ease, height 120ms ease, background-color 120ms ` |
| `css/studio-pets.css` | 10 | 6 | 3 | 151 `left .6s cubic-bezier(.25, .8, .35, 1)` |
| `css/studio-photo.css` | 3 | 0 | 3 | - |
| `css/studio-photos.css` | 3 | 2 | 1 | - |
| `css/studio-present.css` | 4 | 2 | 2 | - |
| `css/studio-privacy.css` | 1 | 0 | 1 | - |
| `css/studio-recipes.css` | 5 | 5 | 0 | - |
| `css/studio-resizecopy.css` | 3 | 0 | 3 | - |
| `css/studio-shapefill.css` | 2 | 1 | 1 | - |
| `css/studio-shapelab.css` | 3 | 1 | 2 | - |
| `css/studio-shell.css` | 16 | 8 | 8 | - |
| `css/studio-stock-setup.css` | 4 | 3 | 1 | - |
| `css/studio-stock.css` | 12 | 7 | 5 | - |
| `css/studio-templates.css` | 3 | 2 | 1 | - |
| `css/studio-textfx.css` | 2 | 1 | 1 | - |
| `css/studio-textlayouts.css` | 2 | 0 | 2 | - |
| `css/studio-tools.css` | 2 | 2 | 0 | - |
| `css/studio-upscale.css` | 2 | 1 | 1 | - |
| `css/studio-variables.css` | 1 | 0 | 0 | 125 `width var(--dur-2, 200ms) var(--ease-out, ease-out)` |
| `css/studio-xmas.css` | 1 | 0 | 1 | - |
| `css/studio.css` | 43 | 26 | 17 | - |
| `css/tools-page.css` | 7 | 2 | 5 | - |
| `css/tools.css` | 28 | 16 | 12 | - |
| `css/wf-kit.css` | 5 | 2 | 3 | - |
| `css/wordart-studio.css` | 8 | 3 | 5 | - |
| `js/fx/le-fx-creative.js` | 2 | 0 | 0 | 823 `N(0, 1, 0.25, 0.005,`; 839 `N(0, 1, 0.5, 0.005,` |
| `js/le-done.js` | 1 | 1 | 0 | - |
| `js/le-link.js` | 1 | 0 | 0 | 1772 `max-width .25s ease,opacity .2s ease` |
| `js/le-phone-gate.js` | 4 | 4 | 0 | - |
| `js/le-studio-cutout-editor.js` | 1 | 1 | 0 | - |

### Frame loops and timers in scripts

Most of the 222 `requestAnimationFrame` calls in `assets/js` run once (to wait for a layout or batch a change). The ones that
loop or repeat, all on the page's thread:

| Where | What | During a run |
|---|---|---|
| `le-orb.js` `place()` | the wave's place: on events for 0.5 s, every 1.5 s pinned, 0.3 s otherwise | yes; no longer restarted by bars |
| `le-ai-shimmer.js` | the dotted overlay's size, every 0.3 s for a rectangle | where used |
| `le-studio-ai.js` | the AI card's words and share, every 160 ms | yes (light) |
| `le-bgremove.js` | a heartbeat in local storage every 2 s (crash notes) | yes (not drawn) |
| `le-objects.js` `_loop`, `_paceRaf`, `_panRaf`, `_viewRaf` | the scene's own drawing and gestures | on change only |
| `le-studio.js` view tween | zoom, pan and Fit easing | when asked |
| `le-studio-cutout.js` `liveUpdate` | Refine brush, once a frame while painting | while painting |
| `le-studio-cutout-editor.js` `draw` | the background editor's stage | on change |
| `le-studio-agent.js` step | the agent pointer's path | while an agent works |
| `le-tool-ui.js` tick | numbers counting up on tool pages | after a tool page's job |
| `le-studio-3d.js`, `le-studio-animate.js`, `le-studio-present.js`, `le-studio-pages.js`, `le-studio-export.js` loop, `le-studio-gradients.js`, `le-mockup-studio.js`, `le-grid-trail.js`, `le-hub-hero.js`, `le-home.js`, `le-footer.js` | 3D, animation playback, present, page strip, video export, gradient preview, mockups, home and hub demos | no |
| `le-pwa.js`, `le-stock.js`, `le-support.js`, `le-studio-search.js`, `le-studio-home.js`, `le-start.js`, `le-pdf-forms-studio.js`, `le-pdf-office.js` (cursor blink), `le-pdf-scan.js` (camera outline), `le-qr-ui.js`, `le-studio-maps.js`, `expert/links.js` | update checks, housekeeping, waits, a blinking caret, the camera's live outline | no |
