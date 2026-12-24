# Cut-out tools by finger, and the object picker

Owner, 19 December 2026: the colour, outline and lasso tools for a cut-out were not ready for phones, and there was no way
to tap an object and say keep or remove. Branch `feat/cutout-phone`. Nothing was removed: desktop keeps its toolbar, the
keys and the tools it had.

Code: `assets/js/le-studio-cutout-tools.js` (the tools and the dock), `assets/css/studio-cutout-tools.css`,
`assets/js/le-cutout-kit.js` (`cutout.object`), `assets/js/le-kit-worker.js`, `assets/js/le-studio-cutout.js`
(`run` with `maskOnly`, the panel rows). Tests: `tests/cutout-touch.test.js`.

## The dock (phones, and a touch screen at most 520 px tall)

The Precise tools used to put a tip, Undo and Apply over the photo, sliders with no name, and the tool's other options in
"More". On a phone they now sit in a dock where the toolbar is (`#sx-tool`, grown to fit; class `is-kdock` on `#sx`):

1. one line of help that follows what the person just did ("3 points. Tap to add more, then Close.");
2. the Tool menu (each tool with one plain line) and the tool's options, every one labelled and at least 44 px;
3. Preview, Undo and Apply.

The photo fits the room that is left, so nothing lies over it (the test measures this). On a phone on its side
(`is-kshort`) the mode bar and the page footer step aside, Done and Cancel are in the dock, and the photo fits with 8 px
to spare instead of 24 (`kfit`, run after each of the studio's own fits; it stops once the person zooms by hand).
844 x 390 is wider than the studio's phone layout, so the dock also shows on any touch screen at most 520 px tall, and the
floating panel closes for it.

Touch: the photo area has `touch-action: none` and uses pointer events. One finger taps points or draws (a lasso, a box);
a second finger starts a pinch that zooms and moves the photo and drops the stroke the first finger began, so a pinch never
leaves a half shape behind. A finger closes an outline with **Close** (or a tap within 26 px of the first point; a mouse
keeps 14 px), and **Back a point** takes the last point or hint back.

Two things in the studio itself were in the way and are fixed in `le-studio.js` and the object toolbar:

- a tap on the photo that is already selected opens Edit photo when no panel is open. With the panel closed for the dock,
  every tap on the photo opened it. A tap now belongs to the mode that has the canvas (`MODE.cur`: these tools, Refine, crop);
- the phone's object toolbar (`le-studio-objrail.js`) used to stay on screen under the mode bar while refining or using the
  tools; it steps aside now. Its column also showed again after being hidden on a phone on its side (a CSS rule order bug).

## Objects: tap a thing, then Keep or Remove

Tool `objects` (first in the menu, key 8, "Pick objects" in the Remove background panel).

1. **Find.** `LE.detect.analyze` (YOLOS-tiny, Apache-2.0, 9.7 MB, already used by the editor and the eraser) runs in its
   worker on a small copy of the photo. People and things come back as boxes; each is drawn as a dashed outline with its
   name. A "tie" inside a person is dropped (it is nearly always a stripe). If the download policy asks first, the dock
   shows the size, that the photo stays on the device, and one **Download object finder** button.
2. **Pick.** A tap picks the smallest outlined thing under the finger (a second tap on the same spot moves to the next
   one under it); Tab steps through them with a keyboard. A thing with no outline: drag a box round it ("your box").
3. **Keep or Remove.** The background remover runs on that box only (`LEStudioCutout.run(id, { box, maskOnly: true })`:
   its worker, its download rules, the working wave). The mask then goes to the kit's worker with the current cut-out
   (`cutout.object`):
   - where the box also holds part of another found object (two people side by side), the pixels are shared out with the
     same ownership race the editor's subjects use (`ownCore`, at up to 1024 px), and only the picked object's share is
     used;
   - Keep adds it to the cut-out (it is the whole cut-out when there was none); Remove takes it out (out of the whole
     photo when there was no cut-out);
   - the result is stored like any touch-up: one undo step.
   If the model finds no edge in the box, the whole box is kept or removed and the dock says so.

Nothing here runs on the page's thread except drawing the outlines: detection, the model, the ownership split, the mask
arithmetic and the PNG are in workers (docs/AI-FLUID.md). No model was added.

## Size

The first paint gained one line in `le-studio.js` (about 0.2 KB, the tap rule above); every other file touched is loaded on
demand. The tools file is loaded when the Precise
tools open (`LE.lazy` from `le-studio-cutout.js`): 32.6 KB to 56.7 KB, its style sheet 1.6 KB to 6.4 KB. The kit (loaded with
it) grew by 3.6 KB, its worker by 0.3 KB. The deferred module "cutout" (`le-studio-cutout.js`, its style sheet) grew by
1.6 KB and the phone's object toolbar ("objrail") by 0.3 KB. Sizes are the files as written, before compression.

## Left for later

- The outlines are the detector's boxes, not the object's shape: the true edge is found when Keep or Remove is pressed.
  Showing the shape on tap would need a model run per tap.
- The detector knows 80 kinds of thing (COCO). Anything else needs the drawn box.
- Refine (the brush) keeps its own toolbar on phones; its slider gained its name and Undo its label. Its hint toast and
  its tool tip can overlap for a moment when the tool is changed right after it opens.
- Not checked on real phones: the tests use Chromium's touch emulation.
