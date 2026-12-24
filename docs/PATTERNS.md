# Patterns: the Pattern studio, its page and where patterns are found

One place for every kind of seamless pattern the product can make. The studio is a page of its own on the shared lab shell
(docs/STUDIO-LAB.md), next to the Shape studio and the Gradient studio; the page `/pattern-maker/` leads into it.

| Where | What | Files |
|---|---|---|
| `/pattern-maker/studio/` | The Pattern studio, full screen, phone and desktop | `pattern-maker/studio/index.html`, `le-pattern-studio.js`, `pattern-studio.css` (`.pst-`) |
| `/pattern-maker/` | The product page with the quick maker | entry `pattern-maker` in `assets/data/site.json` (built by `scripts/build-pages.js`), `le-tool-pattern.js`, `.tw-pat` in `le-tool-pages.css` |
| Design Studio › Background › Patterns, Apps › Pattern maker, Elements › Patterns | Unchanged: the panel, the pattern maker window, patterned shapes | `le-studio-patterns.js`, `le-pattern-maker.js`, `le-studio-elements.js` |

## The kinds

| Kind | `spec.kind` | How many | Drawn by |
|---|---|---|---|
| Geometric (stripes, polka dots, gingham…) | `pattern` | 32 | `LE.assets.patternTile` (`le-assets.js`) |
| Tiles and nature (Bauhaus tiles, leaf weave, coral, contour maps…) | `shape` | 20 ready-made, 9 families | `LE.shapes` (`le-shapes.js`, `le-shapes-cool.js`) |
| Made from icons | `motif` | 24 looks, 34 classic, 35 icon sets | `LE.motif` (`le-motif.js`), controls from `le-pattern-maker.js` in host mode |

`assets/js/le-pattern-tiles.js` (`LE.patternTiles`) holds the first two kinds for the studio, the quick maker and the search
index: the finished look of each (`geo`, `shapes`), everyday words, colour pairs, and the tile itself (`tile`, `paint`, `css`,
`page`). It also runs in Node. Families that do not repeat by themselves are mirrored (`fit: 'mirror'`), so every tile joins.

**Adding a geometric or tile pattern**: add a row to `GEO` or `SHAPES` there (words people type go in the last field), then run
`node scripts/preview-pics.js patterntiles` (its picture) and `node scripts/build-apps.js` (search). For an icon pattern add it to
`gallery` in `assets/data/pattern-sets.json`, then `node scripts/preview-pics.js patterns` and `node scripts/build-apps.js`.
`tests/pattern-studio.test.js` fails when the names, the pictures, the index or the joins fall behind. Update the counts in the
page copy ("110 ready-made", "52") too.

## The studio

Library: Patterns (All, Tiles and nature, Geometric, Icons, Saved, with a search), Icon sets, Icons. Stage: the picture, Shuffle, Undo,
Redo, Zoom in, Save. Settings follow the kind on the stage. Footer: Copy CSS, picture size, Download (tile as PNG, tile as SVG,
picture as PNG), Add to design. On a phone: the picture on top and five tabs on a sheet, Patterns | Icons | Colours | Adjust | More.

- New arrangement must always change the picture. Icon patterns (`rearrange`, `le-pattern-maker.js`): Scatter and Random take a new seed;
  the eight regular layouts ignore the seed, so there the icons change places (the order of `maker.items`). With one icon and nothing
  random the button is off and says why. Tile patterns (`arrange`, `canArrange` in `le-pattern-tiles.js`): a new seed, and a repeat in
  strict order gets shuffled colours or turns; the button is hidden where nothing can move (Ripples, geometric patterns).
- Links: `?pattern=<id>` (any pattern, look, classic one or icon set; an unknown id opens the first look), `?q=<words>`,
  `?from=maker` (the quick maker's pattern, sessionStorage `le-pattern-carry`).
- On the device: `le-pattern-studio` (last pattern and size), `le-pattern-favs` (saved geometric and tile patterns), `le-my-patterns`
  (saved icon patterns, shared with the pattern maker).
- It opens on Bauhaus blue. The icon engine and lists load after the first picture (`needMaker()`).
- For tests: `window.LEPatternStudio`; `#pst[data-state="ready"]`, then `[data-icons="ready"]`.

**The hand-off** (docs/SITE.md): `{ blob: null, meta: { kind: 'pattern', name, w, h, spec | svg, bg, from } }`, opened by
`studio/?tool=pattern-maker`. A geometric or icon pattern becomes the page background and stays editable; a tile pattern becomes a
full-page vector layer (its SVG is sanitised like any other), or a picture when it is too detailed. `fromStudio` in `le-studio-patterns.js`, which `le-studio.js` loads for it.

## The maker in a page

`le-pattern-maker.js` still opens as a window in the Design Studio. The studio page mounts the same controls with `o.host`: the host owns
the stage, undo and the footer, the maker owns the icon tray, styles, layout and colours. Nothing in the window changed.

## Search

`scripts/build-apps.js` puts into `assets/data/apps.json`: the page and the studio (Design category), a shortcut (`PINS`, id `pattern`: "pattern",
"polka dot", "gingham"…), the pages the word "pattern" means (`WORDS.prefer`), and `patterns`, one row per pattern that opens
`pattern-maker/studio/?pattern=<id>`. In the header search (`le-find.js`, kind `pattern`) those rows rank with the pages when the query
names the shortcut or is a single word; otherwise they come last, so "christmas card" stays about cards. The Design Studio's quick
search lists them under Patterns; its shortcut opens the pattern maker's window on the open design, or this studio when none is open.

## Pictures

- Library and quick maker tiles: `assets/img/previews/patterntiles/` (docs/LOADING.md "Tool previews").
- Hero: `scripts/gen-media/hero-art.py pattern-maker`, with patterns drawn by the studio (`pattern-swatches.js`).
- Cards: `scripts/gen-media/card-pics.js pattern-maker pattern-maker-studio`. Clip: `scripts/record-home-clips.js pattern`.
