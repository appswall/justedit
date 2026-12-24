/* JustEdit effect pack: scene lighting (docs/LIGHTING.md, docs/FX-REFERENCE.md). Every effect here works in linear light and
 * reads the scene map (layer.maps.areas, LE.maps 'areas'): which part of the photo is a person, sky, plants, ground, water, building,
 * mountain, lamp or anything else, as nine soft planes that add up to 1.
 *
 *   area-light   exposure, warmth and colour for each area in one pass. Values mix in the log domain by the soft planes, so two
 *                neighbours meet in a smooth step and never in a cut-out line. Lifts go through y = kx / (1 + x(k - 1)): slope k in
 *                the darks, 1 stays 1, so nothing new clips.
 *   sky-light    paints the sky from a zenith to a horizon colour. The sky's own large-scale colour (a masked, normalised heavy blur)
 *                is divided out first and what is left, the clouds, is put back on the new one. Sky seen between leaves follows by colour
 *                likeness. Water and wet ground mirror the new gradient about the horizon and the rest of the scene takes its tint.
 *   person-light exposure, warmth and colour for each person, animal or vehicle by itself (area sets d and e, one figure to a channel).
 *   sun-light    a sun behind the scene, a sun behind the viewer, or a lamp close by, placed in the space of the photo. FX.sceneGeometry
 *                reads that space from the depth and the ground: real distances (in camera heights), the horizon, where each figure
 *                stands. Surfaces are lit by their slope to the light; a lamp falls off with the square of the distance. Figures cast
 *                shadows on the ground where the ray from the ground to the light meets them, sharp at the feet and softer with
 *                distance. The rest falls to a cool sky ambient; back light wraps round people and through hair; haze grows with
 *                distance; shafts are a radial blur of the open bright parts towards the sun.
 *   lamp-light   takes the colour cast of artificial light out (von Kries gains, luminance kept), gives lamps a colour of their own and
 *                lets them glow (three Gaussians, close to the inverse-square halo of a real lens).
 * All positions and sizes are fractions of the picture, so a small preview and the full-size file look the same. Without a scene map
 * these effects draw nothing. LE.lighting (le-lighting.js) reads a photo and writes entries for them.
 * This file names the effects; their drawing code (le-fx-lighting-draw.js, about 35 KB) loads the first time a picture uses one:
 * LE.fx.needs(stack) waits for it, and a render that finds it missing draws without the light, asks for it and draws again. */
(function (global) {
  'use strict';
  var LE = global.LE, FX = LE && LE.fx;
  if (!FX || !FX.register) return;
  var asked = false;
  function drawn(id, g, p) {
    if (FX._lightDraw) return FX._lightDraw[id](g, p);
    if (!asked) { asked = true; FX._load('lighting-draw').then(function () { if (FX.touch) FX.touch(); }, function () { asked = false; }); }
  }
  var GPU = { needs: ['webgl2'], wants: ['webgl-float'], memoryMB: 160 };
  var AREAS = [['person', 'People'], ['sky', 'Sky'], ['plants', 'Plants'], ['ground', 'Ground'], ['water', 'Water'], ['building', 'Buildings'], ['mountain', 'Mountains'], ['lamp', 'Lamps'], ['object', 'Everything else']];
  var AP = {};
  AREAS.forEach(function (x) {
    AP[x[0] + 'Light'] = { type: 'number', min: -4, max: 4, default: 0, step: 0.05, unit: 'EV', label: x[1] + ': light' };
    AP[x[0] + 'Warmth'] = { type: 'number', min: -100, max: 100, default: 0, step: 1, label: x[1] + ': warmth' };
    AP[x[0] + 'Colour'] = { type: 'number', min: -100, max: 100, default: 0, step: 1, label: x[1] + ': colour' };
  });
  AP.plantsHue = { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Plants: gold to emerald', help: 'Below 0 turns greens to autumn gold, above 0 to deep emerald. Reds and browns stay.' };
  FX.register({
    id: 'area-light', name: 'Light each area', group: 'light', version: 1, space: 'linear', needs: ['areas'], params: AP,
    passes: function (g, p) { return drawn('area-light', g, p); },
    support: GPU,
    ui: { section: 'Light', order: 80, controls: AREAS.reduce(function (l, x) { return l.concat([{ heading: x[1] }, x[0] + 'Light', x[0] + 'Warmth', x[0] + 'Colour'], x[0] === 'plants' ? ['plantsHue'] : []); }, []) },
    agent: { summary: 'Exposure, warmth and colour for each part of the scene (people, sky, plants, ground, water, buildings, mountains, lamps, everything else) in one pass, without masks to paint.',
      tips: ['Needs layer.maps.areas: run { op: "map.generate", layer, kind: "areas" } first; without it nothing is drawn.', 'Lift a dark subject with personLight 0.5 to 1.5 and hold the rest with buildingLight and objectLight -0.3 to -0.8.', 'plantsHue -60 with plantsWarmth 20 is autumn; plantsHue 60 with plantsLight -0.4 is deep emerald.'],
      example: { type: 'area-light', p: { personLight: 0.7, personWarmth: 10, skyLight: -0.5, plantsColour: 15 } } }
  });
  FX.register({
    id: 'sky-light', name: 'Sky light', group: 'light', version: 1, space: 'linear', needs: ['areas'],
    params: {
      amount: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Amount' },
      zenith: { type: 'color', default: '#3b6ea8', label: 'Upper sky' }, horizon: { type: 'color', default: '#f2c9a0', label: 'At the horizon' },
      top: { type: 'number', min: -1, max: 1, default: 0, step: 0.01, label: 'Starts at', help: 'Where the upper colour ends, from the top of the photo.' },
      level: { type: 'number', min: 0.02, max: 2, default: 0.5, step: 0.01, label: 'Horizon height', help: 'Where the horizon is, from the top of the photo.' },
      clouds: { type: 'number', min: 0, max: 2.5, default: 1, step: 0.01, label: 'Clouds', help: 'How strongly the clouds of the photo stay.' },
      reflect: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Mirror in water' }, spill: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Tint the scene' }
    },
    passes: function (g, p) { return drawn('sky-light', g, p); },
    support: GPU,
    ui: { section: 'Light', order: 82, controls: ['amount', 'zenith', 'horizon', 'top', 'level', 'clouds', 'reflect', 'spill'] },
    agent: { summary: 'Repaints the sky from an upper to a horizon colour and keeps its clouds; water and wet ground can mirror it and the scene can take its tint.',
      tips: ['Needs layer.maps.areas (map.generate areas).', 'Set level to where the horizon is. A blown-out white sky takes the new colours cleanly.', 'Sunset: zenith #3a3f7d, horizon #ff9a5c, reflect 0.7, spill 0.35.'],
      example: { type: 'sky-light', p: { amount: 0.85, zenith: '#3a3f7d', horizon: '#ff9a5c', level: 0.5, reflect: 0.7, spill: 0.3 } } }
  });
  var PP = {}, PC = [];
  [1, 2, 3, 4, 5, 6].forEach(function (i) {
    PP['p' + i + 'Light'] = { type: 'number', min: -4, max: 4, default: 0, step: 0.05, unit: 'EV', label: 'Figure ' + i + ': light' };
    PP['p' + i + 'Warmth'] = { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Figure ' + i + ': warmth' };
    PP['p' + i + 'Colour'] = { type: 'number', min: -100, max: 100, default: 0, step: 1, label: 'Figure ' + i + ': colour' };
    PC.push({ heading: 'Figure ' + i }, 'p' + i + 'Light', 'p' + i + 'Warmth', 'p' + i + 'Colour');
  });
  FX.register({
    id: 'person-light', name: 'Light each person', group: 'light', version: 1, space: 'linear', needs: ['areas'], params: PP,
    passes: function (g, p) { return drawn('person-light', g, p); },
    support: GPU,
    ui: { section: 'Light', order: 80.5, controls: PC },
    agent: { summary: 'Exposure, warmth and colour for each person, animal or vehicle by itself (up to six, in the order the scene map lists them).',
      tips: ['Needs layer.maps.areas with figures (map.generate areas): layer.maps.areas.figures names them in order.', 'Lift the person in the shade by 0.5 and leave the other alone to even out a pair.'],
      example: { type: 'person-light', p: { p1Light: 0.4, p2Light: -0.2, p2Warmth: 15 } } }
  });
  FX.register({
    id: 'sun-light', name: 'Sun light', group: 'light', version: 1, space: 'linear', needs: ['areas', 'depth', 'stats'],
    params: {
      sun: { type: 'point', default: { x: 0.8, y: 0.1 }, label: 'Sun', help: 'Where the sun is. It can be outside the photo.' },
      place: { type: 'choice', options: [{ value: 'ahead', label: 'Behind the scene' }, { value: 'behind', label: 'Behind you' }, { value: 'near', label: 'A lamp close by' }], default: 'ahead', label: 'Where the light is' },
      intensity: { type: 'number', min: 0, max: 3, default: 0, step: 0.01, label: 'Sunlight' },
      temperature: { type: 'number', min: 1900, max: 12000, default: 3800, step: 50, unit: 'K', label: 'Temperature' },
      shadows: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Cast shadows', help: 'Shadows that people and things throw on the ground, on walls and on each other.' },
      softness: { type: 'number', min: 0, max: 1, default: 0.25, step: 0.01, label: 'Shadow softness', help: '0 is a clear sun. Higher is a hazy sun or a bigger lamp: edges soften more the further the shadow falls.' },
      shade: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Shade', help: 'Darkens and cools what the sun does not reach.' },
      ambient: { type: 'color', default: '#8fa3c4', label: 'Shade colour' },
      rim: { type: 'number', min: 0, max: 4, default: 0, step: 0.01, label: 'Light round people' },
      haze: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Warm haze' },
      rays: { type: 'number', min: 0, max: 2, default: 0, step: 0.01, label: 'Sun rays' },
      spread: { type: 'number', min: 0.1, max: 2, default: 0.6, step: 0.01, label: 'Spread' },
      relief: { type: 'number', min: 0, max: 3, default: 1, step: 0.01, label: 'Depth' }
    },
    passes: function (g, p) { return drawn('sun-light', g, p); },
    support: GPU,
    ui: { section: 'Light', order: 81, controls: ['sun', 'place', 'intensity', { param: 'temperature', gradient: 'temperature' }, 'shadows', 'softness', 'shade', 'ambient', 'rim', 'haze', 'rays', 'spread', 'relief'] },
    agent: { summary: 'A sun or lamp placed in the photo\'s own space: lights surfaces that face it, casts shadows of people and things on the ground and on each other, cools the shade, wraps back light round people and hair, and adds haze that thickens with distance.',
      tips: ['Needs layer.maps.areas and layer.maps.depth (map.generate areas, then depth). Without depth there are no cast shadows.', 'place ahead: the sun is behind the scene and shadows fall towards the viewer. behind: the sun is behind the camera and shadows fall away. near: a lamp whose light falls off with distance.', 'A lower sun throws longer shadows. Put the sun on the side the photo is already lit from: LE.lighting.analyse gives it.', 'Golden back light on a portrait: rim 1.6, haze 0.4, temperature 3200, sun just outside a top corner.'],
      example: { type: 'sun-light', p: { sun: { x: 0.9, y: 0.05 }, intensity: 0.8, temperature: 3400, shadows: 0.8, rim: 1.4, haze: 0.35, shade: 0.4 } } }
  });
  FX.register({
    id: 'lamp-light', name: 'Lamp light', group: 'light', version: 1, space: 'linear', needs: ['areas'],
    params: {
      cast: { type: 'color', default: '#ffffff', label: 'Colour of the light now', help: 'What white looks like under this light.' },
      neutral: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Take the cast out' },
      color: { type: 'color', default: '#fff1dc', label: 'New lamp colour' }, tint: { type: 'number', min: 0, max: 1, default: 0, step: 0.01, label: 'Colour the lamps' },
      glow: { type: 'number', min: 0, max: 3, default: 0, step: 0.01, label: 'Glow' }, size: { type: 'number', min: 0.2, max: 3, default: 1, step: 0.01, label: 'Glow size' },
      wide: { type: 'number', min: 0, max: 1, default: 0.6, step: 0.01, label: 'Other bright spots', help: 'Also counts bright signs, windows and reflections as lamps.' }
    },
    passes: function (g, p) { return drawn('lamp-light', g, p); },
    support: GPU,
    ui: { section: 'Light', order: 83, controls: ['cast', 'neutral', 'color', 'tint', 'glow', 'size', 'wide'] },
    agent: { summary: 'Takes the colour cast of lamps out of a photo, gives the lamps themselves a colour and lets them glow.', tips: ['Needs layer.maps.areas (map.generate areas).', 'An orange hallway: cast #ffb066, neutral 0.85, color #dff6ff, tint 0.8, glow 0.5.', 'wide 0 keeps to what the scene map calls a lamp.'], example: { type: 'lamp-light', p: { cast: '#ffb066', neutral: 0.8, color: '#e6f6ff', tint: 0.7, glow: 0.4 } } }
  });
})(window);
