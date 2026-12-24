# Tests

Browser tests on the real pages. Playwright and Chromium are preinstalled in the build environment; nothing to install.

```bash
node tests/run.js            # everything
node tests/run.js collage    # files whose name contains "collage"
node tests/run.js shell qr   # several areas in one run
```

Tests run in parallel. The runner picks the number of workers from the processor and the free memory, splits long files between
them and starts with the longest work, using the times of earlier runs (`tests/.timings.json`, not committed). A case that fails
is run again by itself at the end: if it passes then, the summary lists it under "Passed alone". A worker that crashes or
stops answering is replaced, so it costs one case, not the run.

A test file is `tests/<area>.test.js` exporting an object of `name: async ({ browser, base, h }) => {}`. `h` is `tests/lib/harness.js`:

- `h.open(browser, base, url, 'desktop' | 'phone' | 'small')` — a page with service workers blocked; console errors collect in `page.errors`.
- `h.studioWithSample(browser, base, viewport)` — the studio with the sample scene loaded. `window.LEStudio` is the studio context (`scene`, `openPanel`, `cmd`, ...).
- `h.openPanel(page, id, opts)`, `h.doc(page)`, `h.noOverflow(page)`.
- `h.assert(cond, msg)`, `h.assert.equal(a, b)`, `h.assert.noErrors(page)`.

Stock APIs and other outside hosts are not reachable from the sandbox. Mock them with `page.route(...)`.

Prefer asserting on the scene document (`h.doc(page)`) over pixels. Test at desktop and phone sizes.

## Areas (baseline regression suite, 1.8)

| File | Covers |
|---|---|
| `smoke.test.js` | every main page loads clean at desktop and phone size |
| `studio-core.test.js` | start screen, size presets, opening photos (chooser, drop, paste), text, elements, selection, move/resize/rotate with real pointer events, group/align/order/lock/duplicate/delete, undo/redo, clipboard, zoom, shortcuts |
| `studio-shapes.test.js` | the Design Studio on every screen shape (`lib/shapes.js`, below): header on small phones, the panel beside the canvas on a phone on its side, touch sizes on tablets, the footer, long and wide pages and the page map, typing with the keyboard up, and a walk of the home, Menu, photo, panels and a long page through 32 shapes |
| `panel-machine.test.js` | the panel state machine (docs/PANELS.md): seeded random walks with faults on phone and desktop (`tests/lib/panel-walk.js`), newest request wins, a panel that throws, a tool whose file never arrives, a drag whose end is lost, dropped transitionend; the owner's iPhone path and a walk in WebKit when Playwright WebKit is installed (`PLAYWRIGHT_BROWSERS_PATH=0` if it lives in node_modules), else `skip:` |
| `studio-edit.test.js` | crop, flip, adjust, filters, effects, text effects, format painter, frames and grids, draw tools, templates, resize (Fill/Fit/Stretch), size history, replace-all, pages, layers panel |
| `studio-export.test.js` | PNG/JPG/WebP/PDF downloads (type and dimensions, multi-page PDF), autosave and reload, `.leproject` round trip, version history, delete |
| `studio-phone.test.js` | 390x844 and 360x740 with touch: tab bar, sheets and snapping, touch editing, tap targets, no sideways scroll |
| `expert-phone.test.js` | Expert mode on a phone (`assets/js/expert/phone.js`): the header switch, the menu and links open it, nothing of Expert is fetched before; 390x844 and 360x740 with real touches: the seven tabs, a compact sheet with one control at a time, a slider as one undo step, double-tap to reset, a swipe to step, one finger on the curve and the mask brush, two fingers zoom while a tool paints, press and hold for the original, the object toolbar clear of the tabs; 740x360 on its side (the sheet as a column), dark contrast, and no phone file on a tablet or a computer |
| `studio-panels.test.js` | shallow "panel opens" checks for areas being rebuilt, plus shell regressions |
| `studio-layout.test.js` | desktop layout at 1440x900, 1366x768, 1280x720, 1280x560 |
| `shell.test.js` | studio shell (2.11): phone tabs + More, sheet snaps and scrubbing, toolbar priority/overflow, touch handles, export action, sticky actions, toasts, touch wording, coach marks, short laptops, keyboard menus and focus, contrast, object-URL caches |
| `studio-monkey.test.js` | seeded random command sequences never throw or corrupt the document |
| `site-pages.test.js` | all 31 tool/info pages: console, sideways scroll, title/h1/main |
| `themes.test.js` | dark/light, console errors, primary-button text contrast ≥ 4.5:1 (computed), theme toggle |
| `brand.test.js` | identity tokens: AA text pairs in both themes, primary contrast, focus rings, neutral editor chrome, no gold literals, icons and manifest |
| `pdf-open.test.js` | protected PDFs on the tool pages (le-tool-open.js): RC4-128, AES-128 and AES-256 files keep their text and pictures through Merge and Convert to PDF, compared page by page with the original; normal files load no extra script; a file that cannot be decrypted is left out and named; empty pages are caught before the save. The card that opens a protected PDF in place on split, organize, rotate, page numbers, watermark, merge, compress and the password page: quiet when allowed, a question for limits, a password box (wrong, then right), and the password in no storage. Locked fixtures are made on the fly by `tests/lib/locked-pdf.js` |
| `tool-settings.test.js` | where the settings are: on a 360x740 phone the choices of split, rotate and organize are in view above 30 pages, in the same order for the Tab key; beside the pages on a computer; Split's three choices, quick picks, All pages after this one and Show pages. The same for the photo tools with 12 photos: main control in view, small rows with Save, Remove and a picture that opens large, More options, settings beside the photos on a computer; crop, filters, passport and signature keep the picture under 46% of the screen with the main control under it |
| `tool-labels.test.js` | the small text, color and code tools, the QR maker and Rotate and flip on a 360x740 phone: words on every button, fields of 16px or more, 44px targets, no sideways scroll at 320; Copy says Copied on itself and keeps its width, but not when the clipboard is refused; whole values at 320px; the words for a HEIC photo that will not open. |
| `convert-safe.test.js` | Convert to PDF with documents from strangers: hidden scripts do not run, nothing is fetched, small files that claim to be huge; Hindi, Tamil, Bengali and Urdu in .csv, .txt, .rtf and .xlsx are drawn as pictures and the page says so; one page picture in memory at a time; two files with one name stay two files |
| `alignment.test.js` | the rows people see most: capitals and icon share a middle, neighbours share a baseline, the two ends of a button have the same space (Design Studio header, toolbar and bottom bar, PDF Studio top bar, site header); a one-class button in the studio keeps its own letter size |
| `tools.test.js` | one happy path per representative tool, PDF Studio, convert-to-PDF |
| `pdf-ia.test.js` | PDF Studio information architecture: one rail of seven and no right rail, the legacy panel-id and deep-link map, Sign opens on the pad, no rail before a file, five phone tabs, one filled button, plain names, whole section titles |
| `pdf-shapes.test.js` | PDF Studio on every screen shape (docs/PANELS.md, "PDF Studio: screen shapes"): the signature pad and its three buttons wholly in view at 667x375, 740x360, 640x360, 683x384 with a mouse and 844x390 with side insets, and on short upright phones from 280x460 to 430x500 with every button's words whole, a drawing kept through a turn both ways, panels beside the page, no empty band beside Pages from 1024 px, the notch (insets played over CDP), the top bar from 280 to 1440 px and in every theme, More on a tablet, the bottom bar from 280 to 430 px with 3, 120 and 1,200 pages, and the iOS 15 fallback without container sizes |
| `pdf-viewer-perf.test.js` | PDF Studio viewer speed: page positions by arithmetic, zoom as one transform with one layout at rest, first page before pdf-lib and fontkit, canvases kept near the viewport, nothing drawn in a fast scroll, the phone sheet by transform, convert tabs with no layout read at start, the part on screen drawn sharp when zoomed in |
| `pdf-save.test.js` | PDF Studio keeps work: a big file is not copied, Recent PDFs, a full device, two tabs; protected PDFs (nothing unlocked and no password in storage, the password kept or left off on saving, Edit text by hand and back, a big one waiting on a small phone, locks that do not come off, a file handed over from a tool page) |
| `pdf-phone.test.js` | PDF Studio on a phone: marks and scrolling, the bars, the Back key (le-back.js), typing over the keyboard |
| `storage-safe.test.js` | storage that says no (`LE.safe` in `app.js`, `le-project.js`): stand-ins make Chromium refuse Blobs in IndexedDB like Safari private windows, have no IndexedDB, throw on open, be full, leave the first open unanswered, and throw from localStorage. A photo still opens, the work goes on (as bytes, or in memory with one "not saved on this device" notice and Download), and no rejection is ever empty |
| `text-behind.test.js` | Text behind subject (`le-studio-textfx.js`): new words in view the moment the dialog opens and once the subject is found; a styled text, word art and a text layout go behind with every property kept (insert, edit again, undo and redo, PNG, SVG, the design format); the Word art studio from the dialog; the one-tap path with `{ text }`; phones at 375, 390 and 430 px (preview stays in view, keyboard up, 44 px targets, 16 px inputs), a drag under 4x processor throttle, touch on the page; WebKit with the iPhone 13 profile when installed (its Windows and Linux builds have no OffscreenCanvas, so the test hands the dialog a mask there). The older dialog case stays in `campaign.test.js` |
| `text-behind-more.test.js` | Text behind subject, second pass: Edit word art from the dialog; real PNG, JPG and PDF downloads; rich, many-stop and worn-texture fills; {{fields}}; a cropped photo and two photos; a text in a group and lockups from the Text panel; the Size slider on poster-type and curved text; a real mouse on the page; touch drags under a 4x processor (frame gaps); the download ask, a missing model and offline; the keyboard on phones; undo and redo as single steps; light and dark; WebKit iPhone 13. The model hosts are answered from `assets/models/u2netp.onnx`, so no case needs the internet |
| `iphone-memory.test.js` | iPhone memory (Dec 2026): `LE.device.memoryGB()` is 6 and `ios()` true for an iPhone user agent with no `deviceMemory`, the browser's value on desktop; a 24 MP photo is held at 16.7 MP or less on iOS with a notice, kept whole in Quality mode and on desktop; `LE.safe.forgetNote` for a window that forgets; a 51 MiB model is not stored in Cache Storage where the window forgets (`LE_FORGETS`) and is stored in a normal one |
| `pets-replay.test.js` | the phone pet race (`le-phone-gate.js`) shows on the first load only: no second race on the Expert link, a photo look, an Expert look in the recipe studio, a reload, the reload a new version makes, or a failed file on a later visit; a thin bar that takes no taps when a later load asks the network; a second studio shows it only for a long first download; storage blocked; a desktop never gets it. Downloads are slowed in every case |
| `text-style-effects.test.js` | Effects on a premade text style, which is a group (a text layout such as Merry Christmas, a two-line text style): Glow, Outline, Curve, Highlight, the Text effects presets, Poster type looks and a blend reach every text in it, each in its own size and place, as one undo step; Rotation turns the group about its middle; real taps at 390 and 360 px, a mouse on desktop; one text and loose texts picked together |
| `backup-restore.test.js` | Back up everything and Restore a backup (`le-restore.js`): backups from this version and the released one, a second restore adds nothing, a changed design is kept beside the older one, a damaged design is named, a file cut short, business details only when ticked and never a key, a full device |
| `updates.test.js` | How a new version reaches a device: only changed files download, from the released `sw.js` too, a cut-off download goes on where it stopped, a nearly full device keeps room for a design, visited pages stay offline |
| `phone-light.test.js` | phones download only what is opened (docs/LOADING.md): a 390x844 touch first visit to the Design Studio keeps the shared files and the Design Studio (counted in the worker's cache), works offline, the PDF Studio, the tools and the Expert workspace join on first use and stay through an update; desktops and tablets keep the whole editor; the last committed `sw.js` is updated to this one on a phone; sizes show the download first with "Space on this device" behind a disclosure (chooser and Downloads sheet, phone and desktop) |
| `designs-thumb.test.js` | the list picture of a design: not black on the first save (EXIF-turned JPEG, PNG, phone and desktop), white under a see-through page, whole page when saved zoomed in, and a black picture from an earlier build repaired on open |
| `cutout-touch.test.js` | the cut-out tools by finger (`le-studio-cutout-tools.js`, docs/CUTOUT-TOUCH.md): at 360 x 740 and 390 x 844, upright and on their side, the controls are in a dock under the photo (nothing over it, every control labelled and 44 px), Outline by taps with Close and Back a point, a one-finger lasso, Colour, two fingers zoom and draw nothing; the object picker with the real models: two people outlined, tap and Keep, tap and Remove, a drawn box, one undo step each, and no download without a yes |
| `documents.test.js` | invoices and the other business documents (docs/DOCUMENTS.md): exact totals for every pair of kinds with discounts, shipping, inclusive prices and rounding, number clashes, My documents with 200 saved, Turn into, the form at 280 to 390 px |
| `share.test.js` | the share sheet (`le-share.js`): what each answer of the browser means, the ready sheet, WhatsApp and mail |
| `mini.test.js` | the school and printable makers' studio (docs/MINIAPPS.md): shell, contract checks per maker, sharing a PDF or pictures, a phone held sideways, 280 px |
| `makers-ux.test.js`, `phone-makers.test.js` | quick makers on phones (docs/MAKERS.md): the first field in view for every maker at 360x740, the small preview, the keyboard upright and sideways, messages over the sheet |
| `studio-memory.test.js` | what the Design Studio's pictures cost in memory (docs/CANVAS-MEMORY.md): one 12 MP photo, eight on a page, a download, one layer as a picture, an edit in a design of two pages, the PDF of eight pages, the tab hidden and shown again, at 390x844 with 2 and 4 GB. Each prints live and peak megabytes and has a written budget; a budget only ever goes down |
| `ai-memory.test.js` | AI models within a phone's memory (docs/AI-MEMORY.md): `le-ai-lean.js` starts a model with its weights read in place, with the same answers as the whole file; `LE.modelFetch.tryBest` tries the best setting first, then once a lighter one after a memory or engine failure, never after a download failure, and starts lighter after a tab was ended mid-run (not after the person closed it); `keepMs` is 3 s on a phone or an iPhone, 60 s on a computer; Object remover Best is offered without a graphics card; the object remover lets its model go after the last fill (real MI-GAN model when present, else `skip:`) |
| `pattern-studio.test.js` | the Pattern studio, `/pattern-maker/` and pattern search (docs/PATTERNS.md): every tile joins at its edges, words on every button, undo and save, downloads, Add to design for each kind, phones in both themes, the header search and the Design Studio search |
| `fonts-calligraphy.test.js` | Swanloop, Quillmere and Ravenpsalm (docs/FONTS.md): every character drawn, joins and the `~` flourish, the same letters on screen as in a download, the picker's chip and search, the PDF |
| `warp-sharp.test.js` | Shape warp keeps its detail (`le-fx-retouch.js`, the `fuse` hook in `le-fx-gl.js`): each mode against the exact warp of a known pattern (at least 93 % of the fine detail kept), two, three and nine stacked entries as sharp as one, no halo on hard edges or fringe on a cut-out, and a wide stack on a 12 MP picture at full resolution |

`node tests/run.js <area>` runs one file (`node tests/run.js studio-phone`). `TEST_CASE="text"` narrows to cases whose name contains the text.
`TEST_JOBS=3` sets the number of workers; `TEST_JOBS=1` is strictly serial, with no second try. `TEST_RETRY=0` turns the second try off.
`TEST_TIMEOUT=ms` changes the per-case timeout (default 90 s, or 180 s while several workers share the machine).

Cases of one file can run in different processes, so a case must not need another case to have run before it.

### Known failures

A case that prints `skip: ...` (the text reader's real-model cases do when `assets/models/ocr/paddle/*.onnx` are not on disk) is
reported as `skip` and counted apart in the summary; `LE_REQUIRE_MODELS=1 node tests/run.js` makes every skip fail.

A case named `KNOWN-BUG: ...` is a confirmed product bug. It still runs; the runner reports it as `known` and does not fail the run.
When the bug is fixed the case passes and the runner prints "known bug now passes" — delete the `KNOWN-BUG: ` prefix then.

### Extra harness helpers (all additive)

`h.newDesign(browser, base, vp, 'Instagram post')` (blank design from a start-screen size card), `h.openPhotoDesign(...)` ("Open a photo" start), `h.addPhoto(page, file)`,
`h.addLayers(page, [layer...])`, `h.layers`, `h.selection`, `h.select`, `h.rect/centerOf/handleBox` (screen geometry), `h.drag` (mouse) and `h.touchDrag` (CDP touch),
`h.capture(page, action)` (wait for a download, returns `{ name, buf, size }`), `h.imageInfo(buf)` (png/jpeg/webp type and size), `h.pdfRead(browser, base, buf)` (pages, page sizes, text via the site's pdf.js),
`h.openTheme(...)`, `h.inkContrast(page, selector)` (computed text/background contrast), `h.key(page, key, {ctrl, shift})`, `h.savedProjects(page)`, `h.sameDoc(a, b)`, `h.PHOTO(n)` / `h.FIXTURE(name)` fixture paths.
`h.waitForAsync(page, fn, arg, timeout)` polls an async condition. **`page.waitForFunction` does not await a Promise**: a predicate that returns one passes at once, so never write `waitForFunction(() => x.then(...))`.

`h.countCanvases(context)` (before the first navigation), `h.canvasMB(page, restart)` and `h.collect(page)` measure canvas memory: every `<canvas>`, `ImageBitmap` and page-side `OffscreenCanvas`, live and at the peak.
It does not see canvases inside workers, pictures an `<img>` holds, or the graphics card. Canvases nobody holds are found through `WeakRef`: run `h.collect(page)` before a resting reading. Assert canvas bytes only, never the size of the process.

Integration files: `wiring.test.js` (device-support gates, toolbar hooks, photo pickers), `format-wave2.test.js` (carousel, maker, redact, cutout, page ids), `shadow.test.js` (shadows at every scale), `studio-animate.test.js` (layer and page `anim`, Play, Video & GIF: a real GIF parsed block by block, MediaRecorder mocked and real).

`tests/qa/*.js` are standalone measurement scripts (phone walk-through screenshots, load and long-task timings). They are not run by `run.js`.

Screen shapes: `tests/lib/shapes.js` has the sizes to test (`TOUCH`: folds, phones both ways, tablets; `MOUSE`: a half window to 3840 px) and four checks: the page does not scroll sideways, no control is outside the window without a way to scroll to it, none lies under another, and with a finger the controls in `targets` can be hit within 44 px. A fifth, `spill`, runs on the controls in `fits`: their words and pictures stay inside their own box. `const page = await shapes.open(browser, base, url, shapes.TOUCH[0]); const bad = await shapes.walk(page, shapes.TOUCH, { surface: 'name', targets: '#bar', fits: '#bar' }); h.assert(!bad.length, shapes.say(bad));` steps one page through all the shapes in about ten seconds. Known exceptions go in `allow`, each with its reason. Use `opts.theme: 'dark'` in `shapes.open` for the dark theme.

Fingers on the canvas: `tests/canvas-touch.test.js` runs short seeded walks of touches (taps, drags, handles, pinches, lost and cancelled lifts) checked against a model after every step (`tests/lib/canvas-walk.js`, fingers in `tests/lib/touch.js`). `node tests/qa/canvas-walk.js --seed 1,2,3 --steps 300` runs long ones in Chromium and WebKit; `--old <commit>` runs the same walk on that commit's canvas code. WebKit needs `npx playwright install webkit`; without it those walks are skipped.

Menus by touch: `node tests/qa/menu-crawl.js --pages home,recipes/studio/ --depth full` (`--all` for one page of every kind, `--browser webkit`, `--size 375x667`, `--theme dark`) finds every menu, sheet, dialog and fold on a page, opens each with a real touch and judges it by its pixels (shown, whole, on top), by drags from nine points, by typing, turning and every way out; it writes a contact sheet per page to look at. `tests/menus.test.js` is the short version in the suite (`tests/lib/menu-crawl.js` holds both).
