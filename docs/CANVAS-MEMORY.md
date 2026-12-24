# Canvas memory in the Design Studio

A 12 MP photo is 46 MB once it is decoded. A phone with 2 to 4 GB ends a tab that needs about a gigabyte, so the studio may
hold the photos of the open design and little else. This page says what is held, what is made for a moment, and who checks it.

`tests/studio-memory.test.js` measures it with generated 12 MP photos and a budget for each case (`BUDGET` at the top of the
file). It counts canvases, ImageBitmaps and page-side OffscreenCanvases. It does not see canvases inside workers, the pictures
`<img>` elements hold, or the graphics card, and it never judges the size of the process, which changes from run to run.

## What is held at rest

- The decoded photos of the open design (`LEStudio.mem`), at full size. They are let go when the design is closed
  (`releasePhotos`).
- For each photo on the open page: a copy of up to 1,600 px for the screen (`rec._prev`) and the drawn picture of the layer
  (`scene._imageCache`). A photo is shrunk once, in a worker (`LE.fitAsync`).
- The view's own canvas.

## The page strip

The strip's picture of the open page follows edits, 0.6 s after the last one. `livePicture` in `le-studio-pages.js` draws it
from the pictures the screen already holds (`scene.thumb(240, true)`, after `scene.prepare()` has fetched fonts, field values
and drawing code), so no photo is processed for it. `thumb(edge, true)` differs from the screen in what a file would not show:
no checkerboard, no crop ghost, and a word being typed is drawn. It answers `false` while a picture on the page is still being
made (or a photo is being cropped) and the strip asks again; `null` means it cannot draw, and only then is the page rendered
the full way. Pages that are not open keep the small hidden render. Every strip picture is put on white: it is a JPEG, and a
see-through page used to come out black.

## Downloads: one big photo at a time

`assets/js/le-render.js` draws every picture of a page: downloads, hidden pages, templates' cards, a layer alone
(`scene.render`, `scene.exportLayer`, `scene.prepare`). It loads as soon as a design has something on it, so a download works
if the connection goes.

- It works on a copy of the document taken when it is called. An edit made while a page is drawn is not in the picture.
- Once for the page: fonts, field values, drawing code, gradients, motifs, the background photo. Then, for each layer: its
  full-size picture is made, drawn, and its working canvas shrunk to 1 x 1. Small pictures are held up to 6 MP and drawn in
  one go, because a browser smooths a few round-corner pixels differently when a page reaches it in parts. Between layers the page may answer
  (after 40 ms of work).
- Lines break where the screen breaks them, on hidden pages too: text on the screen's canvas is measured a little narrower,
  because the canvas takes the page's CSS letter spacing.
- A photo with nothing to change is drawn from the original, and a crop is cut from the original, without a copy of the whole
  photo first (`LE.applySteps`).
- A page with Expert effects, clips, or a photo that blends with what is under it gets all its pictures first, as before.
  Those pages still need the memory of every photo at once.
- Scenes made only to be drawn from (`new LE.Scene({ still: true })`: `hiddenRender`, `frameScene`, `withScene`) make no
  previews for the screen and never draw one.

Eight 12 MP photos, one 1080 x 1350 JPG: 582 MB over the resting level before, 31 MB after, with the same pixels
(`tests/export.test.js`).

`LE.exportImage` writes a picture of 3 MP or more in a worker (`LE.encode`). The white paper of a JPG is put under it there,
not in a second copy on the page. The worker holds one copy, which the counter in the tests does not see, so files are written
one at a time. AVIF, a target file size and smaller pictures are written on the page. If the worker stops or gives no answer
for 45 seconds, the page writes the file.

## The document with a change

A scene's `change` event carries `doc` as a getter. The page is read back from text only when a listener asks for it (PDF
Studio does), and once per event. In a 400 KB page at 4x slower, one edit took 49 to 69 ms before and 24 to 29 ms after.
