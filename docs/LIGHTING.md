# Lighting

The **Lighting** tab of the photo looks page (`/recipes/studio/`) reads a photo and lights each part of it, and each person in it, by itself. It runs on the device. The photo is never sent anywhere.

## Files

| File | What it holds |
|---|---|
| `assets/js/le-lighting.js` | `LE.lighting`: maps, analyse, plan, geo, the 17 looks, the card picture table |
| `assets/js/le-lighting-ui.js` | the tab (element ids `rx-lt-*`), loaded when the tab first opens |
| `assets/js/fx/le-fx-lighting.js` | the effects `area-light`, `person-light`, `sky-light`, `sun-light`, `lamp-light`: names and settings |
| `assets/js/fx/le-fx-lighting-draw.js` | their drawing code and `LE.fx.sceneGeometry`, loaded on first use |
| `assets/js/le-recipes-ui.js` | state, undo, download, batch, `window.LERecipesPage.light` |
| `assets/js/le-maps.js`, `le-maps-worker.js` | the `areas` map (scene map and figures) |
| `labs/maps/tools/derive_scene.py`, `derive_figures.py` | make the two model files |
| `scripts/lighting-samples.js` | makes the ready-made card pictures |
| `tests/lighting.test.js` | tests |

## What the tab does

Two steps, one on screen at a time. Pictures first, sliders last: someone new to editing never has to open a slider.

**1. Pick a light**

- Without a photo it shows a ready-made picture for the six most striking looks. Choosing one opens a sample photo. **See all 17 looks** shows the rest.
- **Find the light in this photo** makes the maps and lists what was found. If the models are already on the device, the photo is read without a click. It needs WebGL 2.
- Cards are then drawn on the photo: **Original**, which takes the lighting off, and the five looks that suit this photo best (how well a look suits, plus how striking it is). **See all 17 looks** adds the groups All, Sun, Sky, Night, Studio, Film, Day. A chosen look always stays in the short list.
- Choosing a look sets the sun, the light's place and the shadow softness back to the look's own, and shows **Next: make it yours**.

**2. Make it yours**

- **Strength** is always there. Below it is one question at a time; each closed row says the current answer.
- **Where the light is** (when the plan has a sun): Behind the scene, Behind you, or A lamp close by, each drawn on the photo.
- **Shadows**: None, Soft, Natural, Strong, drawn as small pictures. They set Cast shadows and Shadow softness; other slider values read "Your own".
- **Warm or cool**: Cooler, As the look, Warmer, each drawn on the photo.
- **Light one person or part**: a cut from the photo for each person, thing and area, in colour with the rest dimmed. Choosing one gives light, warmth and colour. People are named left to right, the nearest and furthest marked, and get a picture each when there is more than one, or when a figure is not a person. The choice is marked on the photo for a moment.
- **All sliders**: People, Background, Sky, Warmth, Cast shadows, Shadow softness, Sun rays, Haze. A slider shows only when it applies.
- **Undo my changes to this light** clears all of step 2.
- The **Sun** button on the photo (**Lamp** for a lamp close by) can be dragged, or moved with the arrow keys (2% a press, 10% with Shift).

## What is downloaded, and when

| When | What | Transfer |
|---|---|---|
| The page opens | nothing of this tab, and `le-lighting.js` and `le-lighting-ui.js` are not in the offline worker's first download (`ON_DEMAND` in `scripts/build.js`) | 0 |
| The tab opens | the tab's scripts and six card pictures | about 90 KB |
| A picture first uses a lighting effect, in any studio | `fx/le-fx-lighting-draw.js`; the small `fx/le-fx-lighting.js` that names the effects comes with the renderer | about 12 KB |
| Find the light is pressed | the three models (43 MB) and the AI engine (1.8 MB, compressed), kept for offline use | about 45 MB, once |

- The three models download side by side (`LE.maps.fetchAhead` for depth) and are told as one figure that never goes back. Only one model runs at a time, so memory use stays as it was.
- The wait is a small landscape where the sun rises with the download (`.rx-dawn`). It moves with transform and opacity only. The photo and the other tabs stay usable, and **Stop** ends the download.
- Meanwhile `LE.lighting.warm(LE.fx)` builds the graphics programs of every look beside the page (`LE.fx.warm`), so the first picture appears without a long freeze.
- A source in a model catalogue may be a gzip copy: `{ host, url, gz: bytes }` (`le-model-fetch.js`). It is unpacked while it arrives and checked against the same size and SHA-256.

## Flow

photo -> scene map and depth map -> analyse -> plan -> effects

1. **Maps** (`LE.lighting.maps`). The scene map is required. The depth map is optional: if it fails, the reading goes on without it, the light is flatter and there are no cast shadows. The scene map is packed as opaque RGB canvases: `a` = people, sky, plants; `b` = ground, water, buildings; `c` = mountains, lamps, everything else. These nine planes add up to 1. `d` and `e` hold up to six figures, one to a channel, and are only made when figures were found.
2. **Analyse** (`LE.lighting.analyse`). Reads a copy 192 px on the long side: each area's share, light level, colour and centre; black, middle and white points and flatness; whether it is night; the subject (people, else objects); back light (the rest of the scene is more than 2.2 times as bright as the person, in linear light); warmth and colour cast; horizon (where the sky ends, or where water begins); and the sun's position. The sun goes on the brighter side. It is placed at a bright spot in the frame only when that spot is small and very bright. It also lists the figures (`an.people`: kind, light level, nearness, box, `order` 1 = nearest), and `an.hard`, 0 to 1, how strongly the ground already shows sun and shade: `clamp((log2((p90 + 0.004) / (p10 + 0.004)) - 1.6) / 2.4)` over ground luminance.
3. **Plan** (`LE.lighting.plan(look, analysis, options)`). Returns ordinary effect entries: the five effects below plus grading effects (curves, colour grading, colour mixer, vibrance, vignette, film grain). A look is a function of the analysis, so it leaves out the sky step when there is no sky and lifts a dark subject by the amount it is short of.
4. **Effects**. `LE.lighting.forRender(maps)` gives `LE.fx.apply` the maps.

### Options

| Option | Range, rest | What it does |
|---|---|---|
| `strength` | 0 to 150, 100 | below 100 lowers every look entry's amount; above 100 multiplies the area-light values and the sun's intensity and rim |
| `warmth` | -100 to 100 | every area |
| `subject`, `background`, `skyLight` | EV | people, everything that is not people or sky, sky |
| `shadows` | 0 to 200, 100 | `s * min(1, o / 100) + max(0, o - 100) / 100 * (1 - s)`, with `s` the look's shadows |
| `softness` | 0 to 100, or null | null keeps the look's own |
| `rays`, `haze` | 0 to 200, 100 | scales the look's value; a look with none gains up to 0.6 rays or 0.3 haze above 100 |
| `place` | `ahead`, `behind`, `near`, or null | where the light is |
| `sun` | `{x, y}` or null | moved sun. Unless it is a near lamp, the temperature follows its height |
| `areas` | `{ name: {light, warmth, colour} }` | one part |
| `people` | `{ id: {light, warmth, colour} }` | one figure, by id 0 to 5 |
| `peopleOf` | photo key | the photo `people` belongs to |

Your own changes go in a second `area-light` entry, and a second `person-light` entry, that strength does not scale. Area light is limited to -4..4 EV, warmth and colour to -100..100.

A look also adjusts its own sun: rim is scaled down for a small person, rays and haze are held back under an open sky (`o = clamp(2.2 sky share, 0, 0.8)`: rays `* (1 - o)`, haze `* (1 - 0.6 o)`), and shadows are multiplied by `1 - 0.55 hard`, so a new shadow is lighter where the ground already has one.

When there are two or more people, a `person-light` entry evens them out: each is moved 55% of the way towards the look's level relative to the subject, within -0.6..0.9 EV, scaled by strength when below 100 and by the same factor above it.

**Sun colour by height.** `deg = atan(max(0.03, (horizon - y) * height / long side) / 0.95)` in degrees (horizon 0.42 when unknown). Air mass `m = 1 / (sin(deg) + 0.50572 (deg + 6.07995)^-1.6364)`, `K = 1900 + 3900 exp(-0.09 (m - 1))`. A moved sun's temperature is the look's times `K(new) / K(old)`, limited to 1900..12000 in steps of 50.

`LE.lighting.geo(maps, steps)` turns, flips and crops the maps to match the recipe without running a model again.

## The place behind the photo

`FX.sceneGeometry(maps, crop, box)` turns the scene map and depth map into positions. Lengths are in **camera heights** (about 1.5 m); X is right, Y up, Z away. It returns null without both maps.

- The depth model gives disparity up to a scale and a shift: `1/Z = al (d - d0)`. Flat ground seen by a level camera is `1/Z = (y - yh) / f` with `f = 0.95`, `y` in long-side units.
- **Ground fit.** Pixels where ground plus water is high and no person is are fitted with `d = p0 + p1 y + p2 x` (weighted least squares, 5 rounds, weight `1 / (1 + (r / 0.035)^2)`). The fit counts as ground when such pixels are over 1.5% of the picture, `p1 > 0.15`, they span more than 0.05 in height and over 40% of them lie near the line.
- **Horizon** `yh`. With ground: `(d_sky - p0) / p1` when sky is over 1% of the picture, else `0.42` of the height; then kept between -0.35 and just above the top of the ground. `d0 = p0 + p1 yh`, `al = 1 / (p1 f)`.
- **No ground found:** a typical camera is assumed: horizon at 0.42 of the height, `al = 0.42`, and `d0` set from the sky (or the farthest pixels).
- **Figures.** Each stands where its feet meet the ground, if ground was found, the feet are in the frame and that distance is 0.55 to 1.8 times what the depth map says. Otherwise the depth map decides.

## The five effects

All work in linear light, use the scene map, and draw nothing without it (`person-light` needs the figure planes). Positions and sizes are fractions of the picture, so preview and full size match. `w` is an area's weight at a pixel, `luma` is Rec. 709 luminance.

### area-light

Values are mixed by the soft planes, so two areas meet in a smooth step:

- `ev = sum(w_i ev_i) / (1e-4 + sum w_i)`, and the same for warmth and colour.
- `k = 2^ev`. Lifting: `c' = c k / (1 + min(luma, 1)(k - 1))`, slope `k` in the darks while 1 stays 1. Darkening: `c' = c k`.
- Warmth: `c * exp(warmth/100 * (0.34, 0, -0.46))`, then rescaled to keep the luminance.
- Colour, in Oklab: chroma is multiplied by `1 + s (1 - 0.7 smoothstep(0.08, 0.3, chroma))` when `s = colour/100` is positive (dull colours gain most), else by `1 + s`.
- `plantsHue` rotates hues near green, weighted by the plant plane: above 0 towards emerald, below 0 towards gold.

### person-light

Parameters `p1Light` to `p6Colour`, one set per figure plane (`d` = 1 to 3, `e` = 4 to 6). The values are mixed by the planes, divided by `max(1, sum w)`, so pixels outside every figure stay as they are. Light, warmth and colour then work as in `area-light`.

### sky-light

- The sky's own large-scale colour, `base`, is a heavy blur (5% of the long side) weighted by the sky plane squared and normalised.
- `grad(y)` mixes zenith to horizon in Oklab with `t = smoothstep(top, max(level, top + 0.05), y)^1.25`.
- New sky: `grad(y) * r^clouds * tint`, where `r = (luma(c) + 0.01) / (luma(base) + 0.01)` keeps the clouds and `tint` is 35% of the pixel's colour difference from `base`. It is mixed in by the sky weight times `amount`.
- Sky seen between leaves is found by colour likeness to `base`, away from people, buildings and ground.
- `spill` tints everything else with the sky colour, keeping luminance, water and mountains most.
- `reflect` mirrors the gradient about the horizon into water (factor 0.85) and, less, into ground below the horizon (0.45).

### sun-light

Parameters: `sun`, `place` (`ahead`, `behind`, `near`), `intensity`, `temperature`, `shadows`, `softness`, `shade`, `ambient`, `rim`, `haze`, `rays`, `spread`, `relief`. The sun colour is a black body at `temperature`.

**Without a depth map** (or without ground) it uses a horizon at 0.42 of the height, and without depth there are no cast shadows.

**Where the light is.** For a sun, the direction is `(x, y, z) = ((sun.x - 0.5) ax / f, max(0.07, (yh - sun.y ay) / f), +1 ahead or -1 behind)`, normalised; `ax`, `ay` are the picture's sides over its long side. A near lamp is a point at `z = 0.72` of the main subject's distance, on the line of sight through `sun`, at least 0.3 camera heights up.

**Surfaces.** Position comes from inverse distance `iz = mix(al (d - d0), max(y - yh, 0) / f, ground)`, at least 0.012. It is kept apart for people and for what is behind them, each blurred by 0.75% of the long side. Normals come from its slope times `relief` (1.7 times that for people, rounded towards the outline); ground faces up.

- `d` = distance to the sun on the picture. `phase = (1 + d^2 / spread^2)^-1.4`, or 0.25 when the sun is behind you.
- Facing: background `max(N.S, 0)` (leaves and ground treated more evenly), people `clamp((N.S + 0.22) / 1.22)`.
- **Inverse square** (near lamp only): `q = soft(ref / max(dist^2, 0.04))`, `ref` = squared distance from the lamp to the main subject; `soft(x) = x` below 1, else `1 + 0.6 (1 - exp(-(x - 1) / 0.6))`. Otherwise `q = 1`.
- `lit` = the pixel is brighter than its blurred surroundings (blur 2.2%).
- Direct light `dl = clamp(0.55 lit (1 - 0.7 person) + 0.75 facing q, 0, 1.6) * V * a * (1 - sky)`, with `a = 0.7 + 0.45 phase` for a sun and 1 for a near lamp.
- `o = c mix(1, ambient, clamp(shade (1 - sky) (1 - min(dl, 1))))`, then `o *= ao (1 - 0.42 shadows (1 - V) (1 - sky))`, then `o *= 1 + colour * intensity * 1.7 dl`.

**Shadows** (`shadows > 0` and both maps), computed at up to 1280 px:

- Each figure is an upright card on its spot on the ground, taken once facing the camera and once facing the light. Figures shade the ground, walls and each other.
- **Penumbra:** the half shadow is `w = t * (0.0047 + 0.2 softness^2)` wide at distance `t` behind the card (0.0047 is the tangent of the sun's radius).
- Trees, walls and other things cast through the depth map: a 20-step march from each surface towards the light.
- `ao`: on the ground around a standing figure, sky light is reduced by `asin(r / e) / pi` (`r = 0.16`, `e` = distance), fading out by `5r`.
- `V` is the visibility this gives, blended in by `shadows`.

**Rim:** added just inside a person's outline on the side facing the sun, unless a figure shades it; more through thin bright hair; 0.35 as strong when the sun is behind you, and `q` applies. It also uses the mean luminance of the picture.

**Haze:** `far = 1 - exp(-z / max(2.4 main, 7.5))`, 1 for sky. `f = clamp(haze * phase * mix(0.1 + 1.02 far, 0.1 + 0.16 far, on a person) * (1 - 0.75 near), 0, 0.92)`, `fog = colour * (0.35 + 0.65 phase) * 0.72`, `o = o (1 - 0.55 f) + fog f`. A sun ahead also gets a small glow round it.

**Rays** (sun ahead only): a 56-step march towards the sun over open bright parts (sky or far), decay 0.972 a step, weaker over people.

Luminance above 0.72 rolls off towards 1.

### lamp-light

- Cast removal (von Kries): `gain = clamp(luma(cast) / cast_channel, 0.3, 9)^neutral`; multiply, then restore the pixel's luminance. A strong cast is calmed towards grey, and lost blue is filled in from green.
- Which pixels emit: bright ones the map calls lamps, plus other very bright spots weighted by `wide`, never people or sky.
- Emitters take `color` by `tint`, keeping their white core.
- Glow: three Gaussian blurs of the emitters (0.6%, 2.4% and 8.5% of the long side, times `size`), weights 0.45, 0.6, 0.9, times `glow`, half as strong over people; then the same roll-off.

## State

`ST.light` is `null` or `{ look, on, opts }` (`opts` as above; `look` is `null` when only sliders were moved). It holds no pixel data. `opts.people` counts only while `opts.peopleOf` is the open photo. The maps and analysis are kept aside (`LT`) and are dropped when another photo opens.

- **Undo and redo**: `light` is part of every snapshot.
- **Another photo**: the lighting stays on; the new photo is read and planned again. Light set for one person is dropped (the planned evening-out is worked out again).
- **Another look**: lighting stays and is drawn before the look's own effects. It is removed in the Lighting tab, and switched off or on in Steps.
- **Download**: the full-size photo is drawn with the same maps (scaled up) and the plan from the preview's analysis.
- **Crop and rotate**: maps are turned and cropped, then analysed again.
- **Batch**: each photo gets its own maps, analysis and plan. The options are shared, including a sun you moved. Light set for one person is not applied.
- **Saved recipes**: the plan is written as ordinary entries in `fx` of a 2.0 recipe, with the numbers worked out for this photo. `ST.light` itself is not saved. `person-light` entries are dropped when a recipe is opened, because they belong to one photo. A recipe opened later draws those entries as they are on a new scene map. It reads the photo by itself only if the models are already on the device; otherwise a note points to the Lighting tab.

## Scene map model

| | |
|---|---|
| Model | EfficientViT-Seg B2, trained on ADE20K |
| Licence | Apache-2.0 (code and weights) |
| Classes | 150, summed into 9 areas inside the exported file |
| Weights | 8-bit storage, computed in float32 |
| File | `assets/models/maps/scene_areas.onnx`, 16,041,788 bytes |
| Input | image `[1,3,H,W]`, RGB 0..1, sides multiples of 32, at the photo's own shape (about 512 x 512 pixels in all) |
| Output | areas at 1/8 size, summing to 1 |

The worker then sharpens each plane to the photo's edges with a guided filter. The script that makes the file is `labs/maps/tools/derive_scene.py`.

## Figures model

The second file of the same `scene-areas` entry. It finds each person, animal, vehicle and some larger things by itself.

| | |
|---|---|
| Model | RTMDet-Ins small (OpenMMLab), trained on COCO |
| Licence | Apache-2.0 |
| File | `assets/models/maps/scene_figures.onnx`, 11,298,281 bytes, sha256 `191f168a8dfe389463d650df7728a3fbfae43fad309b3c27da4ac037b9648bd2` |
| Source | ONNX conversion `huggingface.co/tori29umai/rtmdet-ins-onnx-person-masks`, commit `e5218e8d47d7c50077f27f9893a28e0ef2ad5656`, then `labs/maps/tools/derive_figures.py` |
| Served from | Hugging Face (`withevergrow/justedit-models`, commit `3ef10bc6b7321db893b737ae3dde1d4f1d44baa3`), then the site |
| Weights | convolutions stored in 8 bits (one small layer stays float32), computed in float32 |
| Input | image `[1,3,640,640]`, RGB 0..1, photo at the top left, the rest 114/255 |
| Output | up to 24 finds above 0.2: boxes and scores, classes, outlines `[N,80,80]` |

What the worker does with it (`runFigures`):

1. `detect` keeps the classes it places upright (people, animals, vehicles, chairs, sofas, benches, plant pots, signs, hydrants) at score 0.3 for people and 0.38 for others. Very small finds are dropped.
2. The same thing found twice (outlines overlapping by more than 60% of the smaller) is kept once. At most six are kept, ranked by a class weight (people first) times size times score.
3. `closeUp`: up to three figures whose longer side is at most 62% of the picture's longer side are looked at again in a crop 1.3 times their size. Bags, umbrellas, ties, suitcases, balls and rackets stay with the figure.
4. `trimPerson`: inside those crops the person area is cut to the close-up outlines, and what falls outside goes to the areas around it.
5. Each outline is sharpened with a guided filter. Where people meet, the scene map's person plane is shared out between them.

If this step fails, the nine areas are still returned, without figures.

## Adding a look

1. Add an entry to `LOOKS` in `assets/js/le-lighting.js`: `id`, `name`, `group` (an id from `GROUPS`), `desc`, `fits(an)` (higher is a better match) and `plan(an)` (a list of effect entries; `null` items are dropped). Use the helpers `e`, `sky`, `sun`, `grade`, `scurve`, `hsl`, `levels`. `hsl` needs all eight bands (red to magenta), with `null` for a band you leave alone.
2. Pick its sample photo in `ON` in `scripts/lighting-samples.js` (the default is `street-03`).
3. Run `node scripts/lighting-samples.js`. It writes `assets/photos/lighting/<id>.webp` and `<id>@2x.webp` and updates the table between the `lightpics` marks.
4. Run `node tests/run.js lighting`.

The stored hash covers only the text of the look's `plan` function. After changing a helper or an effect, run the script again yourself.

## Known limits

- The numbers on this page are read from the code, not measured on phones.
- A person's outline is only as good as the models. Very blurred backgrounds are named less surely.
- Up to six figures are told apart.
- Shadows assume flat ground and upright figures.
- When no ground is found, a typical camera height and horizon are used.
- Hard shadows already in the photo are not removed or moved. New shadows are drawn lighter there.
