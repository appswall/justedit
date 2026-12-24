# What agents can do: coverage by channel

Every user-facing capability of the studio and the PDF Studio, and how an AI agent reaches it through the two channels:

- **Browser**: agent mode in an open studio tab (`window.LEAgent`, the console, `#ops=` links). `docs/AGENT-GUIDE.md`.
- **CLI / MCP**: `justedit` commands and the MCP server over stdio, on design files, with a headless engine. `docs/AGENT-CLI.md`.

Ratings: **One call** (one operation, command or tool does it, with a schema and an example), **Several calls** (possible, but the agent has to compose it or knows a workaround), **Not yet** (no agent route).

Last checked on 26 November 2026 against main fed24248 plus this branch. Tests that prove the rows: `tests/agent-tasks.test.js` (browser, including PDF Studio agent mode), `tests/cli.test.js` and `tests/mcp.test.js` (the `pdf`, `bulk`, `batch`, `page.sizes`, `qr.add`, `shape.generate` cases), `tests/agent-cutout.test.js` (`cutout.clean`), `tests/cli-cutout.test.js` (background removal on the command line and MCP).

## Studio

| Capability | Browser (agent mode) | CLI / MCP | Notes |
|---|---|---|---|
| New design at a size, fresh canvas | One call: `page.resize`, or `load` a new design | One call: `new --size 1080x1350` / `design_new` | Papers by name (`a3 a4 a5 letter legal`) set the print size. Landing links (`?new=WxH`, `?preset=`) are for people; agents name the size directly. |
| Add, edit, move, group, align, order layers | One call: `apply` | One call: `apply` / `design_apply` | Same operation list; errors name the operation and the likely meaning. |
| Resize this page | One call: `page.resize` | One call: `page.resize` | Laid out again for the new shape, the same rule as `page.sizes` and the Resize panel. `scaleContent: false` changes the page only. |
| Turn the page (the main photo's Turn left, Turn right) | One call: `page.turn` | One call: `page.turn` | With everything on it. Not for collage, carousel and maker pages. |
| Copy to more sizes | One call: `page.sizes` | One call: `page.sizes` | Browser uses the studio's Resize engine; files use the same rules. One shared rule (`assets/js/le-resize.js`), also behind the studio's own Copy to more sizes and Every size. |
| Export PNG, JPG, WebP, PDF | One call: `export({ format, scale, pages })` | One call: `render` / `design_render` (+ `save_to`) | PDF: paper size of the page, words as text. Under a file size: `maxBytes` / `--max-bytes` / `max_bytes`. Transparent PNG: `transparent` (browser and `render --transparent`). |
| Export every size | One call: `export({ sizes })` | One call: `render --sizes` / `design_render` with `sizes` | One file per size; the design keeps its pages. |
| Animated GIF and MP4 video | One call: `export({ format: "gif" })` or `"mp4"` (+ `animate`) | One call: `render -o a.gif` / `a.mp4` (+ `--animate`), `design_render` with `save_to` | Entrances and page styles: `catalog("animations")` / `catalog animations`. Where the browser has no H.264 encoder the answer is `mp4-unavailable`. |
| Process replay video (MP4, WebM) | Not yet | Not yet | Export panel only. |
| Ready-made templates (posters, posts, stories, invitations, menus) | One call: `template.use` (`catalog("templates", words)`) | One call: `new --template` / `design_new` with `template`, `texts`, `photos`; or `template.use` | Text layouts and word art have no catalogue for agents yet. |
| Quick makers (certificate, business card, ID badge, CV, flyer, QR maker, ...) | One call: `make` (`catalog("makers")`) | One call: `make` / `design_make` | |
| Create many (variables, one design per row) | One call: `bulk({ rows or csv, output })`; `bulk.create` for pages | One call: `bulk` / `design_bulk` (new) | Files: PDF or a zip of PNG, JPG or designs. `bulk.create` (rows as pages of the same design) is studio only. |
| Collage maker | One call: `collage` (layout or template), then `image.fill` | Same | `catalog("collages", n)` / `catalog layouts`. Sample photos: use stock photos. |
| Charts (23 types, 9 themes) | One call: `chart.add`, `chart.update`, `chart.data` | Same | |
| QR codes | One call: `qr.add` | One call: `qr.add` | `text`, `size`, colours, error correction, style (`docs/QR.md`). |
| Text layouts and type effects | One call: `text.fx`, `layout.stack`, `layout.safe`, `layer.echo` | Same | |
| Ad posters | One call: `poster.make` (4 recipes), `art.add`, `badge.add`, `features.add` | Same | |
| Shape generator posters (Shape studio) | One call: `shape.generate` (mix, preset or family) | One call: `shape.generate` | `catalog("shapegen")` / `catalog shapegen`: 12 ready posters, 68 presets, 23 families, 10 palettes. |
| Photo effects, masks, adjustment layers | One call: `fx.add`, `mask.set`, `adjust.add`, `fx.call` helpers | One call, except `fx.call` helpers that measure the photo | `catalog("fx")` has every parameter. |
| Maps (depth, faces, segments) | One call: `map.generate` | Not yet (answers `unsupported`) | Needs a model and the photo's pixels. |
| RAW and HDR | One call: `raw.open`, `hdr.merge`, `raw.settings` | Not yet (answers `unsupported`) | |
| Remove background | One call: `image.cutout` (model, box, subjects) | One call: `cutout` / MCP `photos_cutout` for photos, `image.cutout` without `mask` in a design (model, box) | The studio's own remover runs in the engine; the model is pulled once (`models pull --for bgremove`). `subjects` needs the studio. |
| Polish a cut-out (stray specks, pinholes, haze) | One call: `cutout.clean` (new), then `cutout.brush` erase / keep | One call: `cutout.clean`, `cutout.brush` | The feedback block suggests `cutout.clean` when there are many loose parts. |
| Ready to sell (centre a cut-out product, page size, background, shadow) | One call: `cutout.frame` after `image.cutout` (same batch works) | One call: `cutout --frame white-square` / `photos_cutout` with `frame`, `cutout.frame` in a design | Same rectangle as the studio, Batch edit and the remover page (`le-subject-frame.js`) |
| Cut-out by hand (outline, hints, colour, edges) | One call each: `cutout.shape`, `cutout.points`, `cutout.color`, `cutout.refine` | One call each: the same operations, and `cutout.brush`, `cutout.clean` | The engine has the photo open, so hints, colour and matting work as in the studio. |
| Keep or erase one person or object | One call: `cutout.keep` | Not yet (`unsupported`) | |
| Text behind a subject | One call: `text.behind` | One call: `text.behind` without `mask` | The same remover makes the mask. |
| Stock photos that ship with JustEdit | One call: `"src": "stock:<id>"` (`catalog("photos")`) | One call: `"src": "stock:<id>"` (`catalog photos`) | |
| Online stock search (Iconify, Pixabay, Openverse, Pexels, Unsplash) | One call: `catalog("stock", q, { source, kind })` | Not yet (deliberate) | Only after the person turned on online libraries; the agent never turns it on. The CLI engine has no network. Offline: `catalog photos`, `catalog icons`. |
| Brand kit | One call: brand in the design; `check` reports | One call: `brand check --fix` / `brand_check` | |
| Notes from the person | One call: `notes`, `resolveNote` | One call: `notes_read`, `notes_resolve` | |
| Batch edit (full-screen wizard over many photos) | Several calls: a page per photo, `recipe` or `fx.add`, `export({ pages: "all" })` | One call: `batch` / `photos_batch` | `auto` fixes light and colour on each photo; `cutout --frame` does Remove background with Same shape. Recipe, effects, any operations on the layer `photo`, format, longest side, quality. |
| Apps menu, header menus | Not needed | Not needed | Navigation for people; every action they reach has an operation or command above, except the rows marked Not yet. |

## PDF Studio

| Capability | Browser | CLI / MCP | Notes |
|---|---|---|---|
| Merge | One call: `LEPdfAgent.run("merge", { files })` | One call: `pdf merge` / `pdf_tools` | |
| Split, extract, delete pages | One call: `extract`, `delete`; split makes files, so CLI / MCP | One call: `pdf split`, `extract`, `delete` | |
| Read the words | One call: `run("text")` | One call: `pdf text` | Scans say so; run `ocr` first. |
| Page numbers, flatten a form | One call: `run("number")`, `run("flatten")` | One call: `pdf number`, `pdf flatten` | |
| Pictures to a PDF, PDF pages to pictures | Pictures: `run("merge", { files })` | One call: `pdf from-images`, `pdf to-images` | |
| A saved workflow (`.jeflow`) | The person's Workflows panel | One call: `pdf run` | Rent receipts need the panel. |
| Rotate | One call: `run("rotate")` | One call: `pdf rotate` | |
| Compress | One call: `run("compress")` | One call: `pdf compress` with a preset or target | |
| Fill forms | One call: `state()` lists fields, `run("fill")` | One call: `pdf info` lists fields, `pdf fill` | |
| Sign (visible signature) | One call: `run("sign")` with text or a picture | One call: `pdf sign` | Not a certificate-based digital signature. |
| Watermark | One call: `run("watermark")` | One call: `pdf watermark` | |
| Protect and unlock | Not in agent mode (they make files): the person's Protect panel | One call: `pdf protect`, `unlock` | The CLI reads passwords from a file or `LE_PDF_PASSWORD` only. |
| OCR (searchable PDF) | One call: `run("ocr")` | One call: `pdf ocr` | Model: `models pull --for pdf-ocr`. The report is per-page totals; `--full-report` adds the lines. |
| Bulk (mail merge into a PDF form) | Several calls: `LE.pdfBulk.mailMerge` | Not yet | Use `design_bulk` for designs. |
| Docs (invoices, tables), Office conversion, scan from camera | Several calls: `LE.pdfDocs`, `LE.pdfToOffice.convert`, `LE.scan` | Not yet | |
| Edit text in a PDF, redact, legal tools | Several calls: `LE.pdfEditText`, `LE.pdfSecurity`, `LE.pdfLegal` | Not yet | |

Browser PDF rows use the PDF Studio's agent mode, `window.LEPdfAgent`: the person allows it once, sees each change in a bar with **Undo this change** and **Stop assistant**, and every change is one step in the studio's Undo. The command line, MCP and agent mode share one implementation (`assets/js/le-pdf-agent.js`).

## Parameters that read the same in both channels

- Pages: design operations count pages from 0 (`page`); PDF tools count from 1 (`pages: "1,3-5"`), as people do in the PDF Studio.
- Sizes: `"WxH"`, a preset id from `catalog("sizes")` / `catalog sizes`, or `{ "w", "h", "name" }` everywhere `page.sizes` and `new` take a size. Both take the preset's id (`ig-story`) or its name as a slug (`story-reel`).
- Outputs: the CLI `-o`, MCP `out` or `save_to`; nothing is written outside the folder (`sandbox`).
