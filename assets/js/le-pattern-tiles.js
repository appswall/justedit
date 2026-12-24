/* JustEdit: the patterns that are drawn from maths rather than from icons, as repeating tiles. Two kinds, both made of
   parts the product already had:
     { kind: 'pattern', id, fg, bg, scale }                 the geometric patterns (LE.assets.patterns(), le-assets.js): dots,
                                                            stripes, gingham… the same spec as a page background's pattern
     { kind: 'shape', family, p, seed, style, scale }       nine families of the Shape studio (LE.shapes, le-shapes.js) laid
                                                            out so they repeat: grids of tiles as they are, and organic ones
                                                            (Voronoi, coral, contours…) mirrored, so every edge meets itself
   Icon and emoji patterns are LE.motif's (le-motif.js). Used by the Pattern studio (le-pattern-studio.js) and the quick maker
   on /pattern-maker/ (le-tool-pattern.js). No DOM beyond an <img> to draw with, no network. Docs: docs/PATTERNS.md.

   LE.patternTiles = { geo, geoById, pairs, families, familyOf, shapes, shapeSpec(id), geoSpec(id), clean(spec), random(spec, rnd), arrange(spec, rnd), canArrange(spec),
     tile(spec, side) → { svg, w, h }, paint(ctx, spec, W, H, k) → Promise, css(spec), page(spec, W, H) → svg, name(spec), words }
   In Node (scripts/build-apps.js, tests) module.exports is the same object; only names and words work there. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.patternTiles) return;
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function r2(v) { return String(Math.round(v * 100) / 100); }
  var HEX = /^#[0-9a-f]{6}$/i, CLEAR = 'rgba(0,0,0,0)';

  /* ---------- Geometric patterns: [id, group, motif colour, background, size, everyday words] ----------
     The drawings and names are LE.assets.patterns(); this adds a finished look for each and the words people use for it. */
  var GEO = [
    ['polka', 'Dots', '#E4572E', '#FFF3E2', 3, 'polka dots polka dot polkadot spots spotty spotted circles retro'],
    ['stripes', 'Lines', '#1F3A5F', '#F7F1E5', 2.5, 'stripe striped vertical lines pinstripe breton nautical'],
    ['gingham', 'Checks', '#C8102E', '#FFFFFF', 2.5, 'check checked checks plaid tartan picnic tablecloth vichy'],
    ['chevron', 'Lines', '#0E7C7B', '#F4F1DE', 2, 'herringbone arrows v shape ziggurat'],
    ['checker', 'Checks', '#17131F', '#F3E9DC', 2.5, 'checkerboard chequerboard chessboard chess check squares ska'],
    ['houndstooth', 'Checks', '#231F20', '#F6EDE1', 2, 'dogtooth tweed tooth check fabric'],
    ['scallops', 'Lines', '#2A6F77', '#D9F0EC', 3, 'fish scales mermaid scales seigaiha shell fan'],
    ['terrazzo', 'Playful', '#B5533C', '#F5EBDD', 3.5, 'stone chips marble speckle floor'],
    ['dots', 'Dots', '#F2C14E', '#1F2A44', 3.5, 'dot dotted small dots pin dots polka dots spots'],
    ['stripes-wide', 'Lines', '#F7B2AD', '#FFF6F1', 2.5, 'wide stripes stripe striped bold awning deckchair cabana'],
    ['diagonal', 'Lines', '#7A9E7E', '#EEF3E6', 2, 'diagonal stripes slanted lines stripe'],
    ['diagonal-wide', 'Lines', '#E63946', '#FFFFFF', 2, 'diagonal stripes candy cane candy stripe barber hazard stripe'],
    ['waves', 'Lines', '#1D6FA3', '#E3F2FA', 3, 'wave wavy lines sea water ripple'],
    ['waves-double', 'Lines', '#F4F1DE', '#264653', 3, 'double wave wavy lines sea water ripple'],
    ['zigzag', 'Lines', '#F25C54', '#FFF1E6', 3, 'zig zag chevron missoni lines'],
    ['diamonds', 'Checks', '#5B3A8E', '#EDE3F7', 2.5, 'diamond harlequin argyle rhombus lozenge'],
    ['triangles', 'Shapes', '#EE964B', '#FBF3E4', 2.5, 'triangle geometric bunting pyramid'],
    ['hex', 'Shapes', '#B8730A', '#FFF6DC', 1.25, 'hexagon honeycomb hive bee cells'],
    ['rings', 'Dots', '#1F4E79', '#E9F1F7', 1.25, 'ring circle circles hoops'],
    ['grid', 'Lines', '#6F8FB3', '#FFFFFF', 1, 'squares lines tile windowpane'],
    ['graph', 'Lines', '#3D85C6', '#FBFDFF', 1.5, 'graph paper maths notebook squared paper engineering'],
    ['dashed', 'Lines', '#6B5B4A', '#FAF5EC', 1.25, 'dashed grid dashes stitch sewing'],
    ['crosshatch', 'Lines', '#58505F', '#F6F1EA', 1, 'cross hatch hatching lattice trellis net mesh'],
    ['plus', 'Shapes', '#FFFFFF', '#E0668E', 2.5, 'plus signs cross crosses swiss medical'],
    ['stars', 'Playful', '#FFD166', '#1B2A52', 3, 'star starry night sky'],
    ['hearts', 'Playful', '#D7263D', '#FFE9EC', 3, 'heart love valentine valentines'],
    ['confetti', 'Playful', '#7457F0', '#FFF8E7', 4, 'party celebration sprinkles birthday'],
    ['memphis', 'Playful', '#FF6B6B', '#E8FBF6', 3, 'eighties 80s 90s retro squiggle shapes'],
    ['rangoli', 'Playful', '#C2185B', '#FFF3D6', 3.5, 'kolam diwali indian mandala festive'],
    ['linen', 'Textures', '#8F7F63', '#F7F1E6', 1, 'fabric weave cloth canvas texture'],
    ['grain', 'Textures', '#5E5348', '#F4EEE5', 1.5, 'noise speckle sand dust texture'],
    ['paper', 'Textures', '#A08C6B', '#FCF8F0', 1.5, 'paper texture kraft fibres']
  ].map(function (r) { return { id: r[0], group: r[1], fg: r[2], bg: r[3], scale: r[4], words: r[5] }; });
  /* Names for Node, where le-assets.js is not loaded; tests/pattern-studio.test.js keeps them the same as LE.assets.patterns(). */
  var NAMES = { dots: 'Dots', polka: 'Polka', grid: 'Grid', graph: 'Graph paper', stripes: 'Stripes', 'stripes-wide': 'Wide stripes', diagonal: 'Diagonal', 'diagonal-wide': 'Wide diagonal', chevron: 'Chevron', waves: 'Waves', scallops: 'Scallops',
    checker: 'Checker', gingham: 'Gingham', houndstooth: 'Houndstooth', terrazzo: 'Terrazzo', confetti: 'Confetti', stars: 'Stars', hearts: 'Hearts', plus: 'Plus', triangles: 'Triangles', hex: 'Hexagons', crosshatch: 'Cross-hatch', grain: 'Grain',
    paper: 'Paper', linen: 'Linen', rangoli: 'Rangoli', memphis: 'Memphis', diamonds: 'Diamonds', zigzag: 'Zigzag', rings: 'Rings', dashed: 'Dashed grid', 'waves-double': 'Double waves' };
  var GBY = {};
  GEO.forEach(function (g) { g.name = NAMES[g.id]; GBY[g.id] = g; });
  /* Pairs of colours that read clearly together: [name, motif, background]. */
  var PAIRS = [
    ['Ink on cream', '#231F20', '#F6EDE1'], ['Tangerine', '#E4572E', '#FFF3E2'], ['Navy', '#1F3A5F', '#F7F1E5'], ['Gold at night', '#F2C14E', '#1F2A44'], ['Teal', '#0E7C7B', '#F4F1DE'], ['Sage', '#5E8763', '#EEF3E6'],
    ['Blush', '#D94A6E', '#FFF0F2'], ['Lilac', '#5B3A8E', '#EDE3F7'], ['Sky', '#1D6FA3', '#E3F2FA'], ['White on pink', '#FFFFFF', '#E0668E'], ['Forest', '#D8F3DC', '#1F4D3A'], ['Mono', '#FFFFFF', '#17131F']
  ];

  /* ---------- Tile and organic patterns: families of LE.shapes ----------
     fit 'grid': the drawing is a full grid of cells, repeated as it is. fit 'mirror': a square cut from the middle of the
     drawing (crop: how much of it), mirrored left to right and top to bottom, so opposite edges are the same line. */
  var FAM = {
    tiles: { name: 'Geometric tiles', fit: 'grid', words: 'bauhaus tiles mosaic mid century geometric azulejo' },
    pieces: { name: 'Tile pieces', fit: 'grid', count: true, words: 'truchet tiles quarter circle leaf arch pill' },
    cool: { name: 'Cool shapes', fit: 'grid', count: true, words: 'flat shapes flowers moons wheels abstract' },
    voronoi: { name: 'Voronoi cells', fit: 'mirror', crop: 0.88, words: 'voronoi cells pebbles stones crazy paving giraffe mosaic stained glass' },
    reaction: { name: 'Reaction and diffusion', fit: 'mirror', crop: 0.86, words: 'reaction diffusion turing coral maze labyrinth fingerprint animal print leopard zebra' },
    topo: { name: 'Contour rings', fit: 'mirror', crop: 0.66, words: 'topographic contour lines map terrain wood grain' },
    interference: { name: 'Wave interference', fit: 'mirror', crop: 0.86, words: 'ripples waves op art optical zebra' },
    chladni: { name: 'Chladni figures', fit: 'mirror', crop: 0.94, words: 'chladni cymatics sand sound lattice ornament' },
    moire: { name: 'Moiré', fit: 'mirror', crop: 0.6, words: 'moire op art optical illusion lines' }
  };
  /* [id, name, family, palette, controls, seed, size, style] */
  var SHAPES = [
    ['bauhaus-blue', 'Bauhaus blue', 'tiles', 'cobalt', { cols: 4, rows: 4, set: 'bauhaus', big: 0.35, backs: 0.3, gap: 0 }, 11, 1],
    ['clay-arches', 'Clay arches', 'tiles', 'clay', { cols: 5, rows: 5, set: 'arches', big: 0.2, backs: 0.25, gap: 0 }, 23, 1.1],
    ['soft-mint', 'Soft mint', 'tiles', 'mint', { cols: 4, rows: 4, set: 'soft', big: 0.25, backs: 0.4, gap: 10 }, 5, 1],
    ['night-cuts', 'Night cuts', 'tiles', 'night', { cols: 6, rows: 6, set: 'cuts', big: 0.15, backs: 0.2, gap: 4 }, 31, 1.2],
    ['sorbet-tiles', 'Sorbet tiles', 'tiles', 'sorbet', { cols: 6, rows: 6, set: 'soft', big: 0.2, backs: 0.5, gap: 6, density: 0.85 }, 8, 1.2],
    ['leaf-weave', 'Leaf weave', 'pieces', 'mint', { piece: 'leaf', count: 16, turn: 'step', colour: 'shuffle', gap: 8 }, 5, 1],
    ['quarter-mosaic', 'Quarter mosaic', 'pieces', 'clay', { piece: 'quarter', count: 36, turn: 'shuffle', colour: 'shuffle', gap: 0 }, 9, 1.2],
    ['pill-rows', 'Pill rows', 'pieces', 'sorbet', { piece: 'pill', count: 16, turn: 'step', colour: 'cycle', gap: 4 }, 2, 0.9],
    ['cool-blooms', 'Cool blooms', 'cool', 'harbour', { shape: 'flower-5', count: 16, turn: 0, colour: 'cycle', gap: 24 }, 3, 1],
    ['polygon-party', 'Polygon party', 'cool', 'night', { shape: 'polygon-3', count: 16, turn: 'shuffle', colour: 'shuffle', gap: 24 }, 6, 1],
    ['crazy-paving', 'Crazy paving', 'voronoi', 'harbour', { cells: 40, gap: 8, round: 0.35 }, 4, 1.2],
    ['pebbles', 'Pebbles', 'voronoi', 'moss', { cells: 30, gap: 16, round: 0.95 }, 9, 1.2],
    ['coral', 'Coral', 'reaction', 'sorbet', { pattern: 'coral' }, 5, 1, { fill: 'solid' }],
    ['fingerprint-maze', 'Fingerprint maze', 'reaction', 'ink', { pattern: 'maze', steps: 2400 }, 8, 1, { fill: 'solid' }],
    ['leopard-spots', 'Leopard spots', 'reaction', 'clay', { pattern: 'mitosis', steps: 3000 }, 3, 1.4, { fill: 'solid' }],
    ['contour-map', 'Contour map', 'topo', 'moss', { levels: 11, scale: 1.2, detail: 2 }, 2, 1.6, { stroke: '#2F4B26', sw: 5 }],
    ['ripples', 'Ripples', 'interference', 'cobalt', { sources: 2, wave: 0.16, spacing: 0.4 }, 1, 1.8, { fill: 'solid' }],
    ['three-stones', 'Three stones', 'interference', 'night', { sources: 3, wave: 0.12, spacing: 0.5 }, 1, 2.2, { fill: 'solid' }],
    ['sand-lattice', 'Sand lattice', 'chladni', 'clay', { n: 3, m: 5, weight: 0.12 }, 1, 0.9, { fill: 'solid' }],
    ['moire-rings', 'Moiré rings', 'moire', 'cobalt', { type: 'circles', count: 22, offset: 0.12 }, 1, 1.8, { stroke: '#FFFFFF', sw: 6 }]
  ].map(function (r) { return { id: r[0], name: r[1], family: r[2], palette: r[3], p: r[4], seed: r[5], scale: r[6], style: r[7] || { fill: 'palette' }, words: FAM[r[2]].words }; });
  var SBY = {};
  SHAPES.forEach(function (s) { SBY[s.id] = s; });

  /* Ready-made pictures of all 52 (docs/LOADING.md "Tool previews"), assets/img/previews/patterntiles/<id>.webp, made by
     scripts/preview-pics.js patterntiles; one that is missing is drawn on the device. */
  /* previewpics:start */
  var PREVIEW_PICS = {"s":"7b8f1f89","p":{"bauhaus-blue":["cdceadd9","#8e9cce",240,180],"clay-arches":["fcca85d6","#885d55",240,180],"soft-mint":["8da22711","#909f85",240,180],"night-cuts":["1273800c","#706569",240,180],"sorbet-tiles":["b8ec3d13","#de9ca0",240,180],"leaf-weave":["e6d65753","#acc7bb",240,180],"quarter-mosaic":["04fae6e3","#bd9271",240,180],"pill-rows":["7ffd3afb","#d9c3ca",240,180],"cool-blooms":["d90e1ee6","#cdbebf",240,180],"polygon-party":["121e57fe","#917469",240,180],"crazy-paving":["73418a72","#7b8093",240,180],"pebbles":["eae2b475","#9d8759",240,180],"coral":["fca3470a","#ffafac",240,180],"fingerprint-maze":["43c9ca9c","#a7a7a7",240,180],"leopard-spots":["1ce32343","#ecd5c4",240,180],"contour-map":["595c1595","#bfc3b1",240,180],"ripples":["9a03a6fc","#8a9bd9",240,180],"three-stones":["e2cba6bf","#7e7c80",240,180],"sand-lattice":["d93d5fd9","#eacebe",240,180],"moire-rings":["8def6682","#9caade",240,180],"polka":["c4bd101f","#fbe3d0",240,180],"stripes":["f78f151b","#8993a0",240,180],"gingham":["8ab3127d","#e8a1ac",240,180],"chevron":["268c2f9c","#cadbcb",240,180],"checker":["32fad19b","#847d7c",240,180],"houndstooth":["36770f89","#bfb7ae",240,180],"scallops":["f6e52d07","#c8e3e0",240,180],"terrazzo":["9faa93e4","#eeddce",240,180],"dots":["ea75e3b9","#222c44",240,180],"stripes-wide":["bb4362f2","#fad3ce",240,180],"diagonal":["3605fc77","#dfe8d9",240,180],"diagonal-wide":["b5d52584","#f19aa0",240,180],"waves":["4d748150","#d2e6f1",240,180],"waves-double":["d7da02d3","#405b64",240,180],"zigzag":["8948b0ff","#fce2d7",240,180],"diamonds":["807bff7a","#a28cc0",240,180],"triangles":["3474a63e","#f3c295",240,180],"hex":["93efa364","#fbefd2",240,180],"rings":["e78f7c3b","#e0e9f0",240,180],"grid":["8877507b","#f2f5f7",240,180],"graph":["12e1e52a","#f1f6fb",240,180],"dashed":["bd5b9587","#f6f0e7",240,180],"crosshatch":["f10915c3","#ebe6e0",240,180],"plus":["1095554f","#e17095",240,180],"stars":["8f9b1cf1","#333b53",240,180],"hearts":["71a79fcc","#f9d3d8",240,180],"confetti":["18cebe7a","#f9f1e7",240,180],"memphis":["92b2f387","#e8f3ee",240,180],"rangoli":["9e60edc9","#fbebd1",240,180],"linen":["7dc8cde8","#f1eade",240,180],"grain":["8c2b2428","#f2ece3",240,180],"paper":["f0637d05","#faf6ee",240,180]}};
  /* previewpics:end */

  /* ---------- Specs ---------- */
  function geoSpec(id) { var g = GBY[id]; return g ? { kind: 'pattern', id: g.id, fg: g.fg, bg: g.bg, scale: g.scale } : null; }
  function shapeSpec(id) { var s = SBY[id]; return s ? clean({ kind: 'shape', family: s.family, p: clone(s.p), seed: s.seed, style: Object.assign({ palette: s.palette }, s.style), scale: s.scale }) : null; }
  function safe(c, d) { return typeof c === 'string' && HEX.test(c) ? c.toUpperCase() : d; }
  /* A pattern checked: known id or family, numbers in range, six-digit colours. null when it is neither kind. */
  function clean(s) {
    if (!s || typeof s !== 'object') return null;
    if (s.kind === 'pattern') {
      var g = GBY[s.id]; if (!g) return null;
      return { kind: 'pattern', id: g.id, fg: safe(s.fg, g.fg), bg: s.bg === CLEAR ? CLEAR : safe(s.bg, g.bg), scale: clamp(num(s.scale, 1), 0.25, 4) };
    }
    if (s.kind !== 'shape' || !FAM[s.family] || !LE.shapes || !LE.shapes.byId[s.family]) return null;
    var F = FAM[s.family], c = LE.shapes.clean({ family: s.family, p: Object.assign({}, s.p), seed: s.seed, style: Object.assign({}, s.style, { bgOn: true }) });
    if (F.count) { var side = clamp(Math.round(Math.sqrt(num(c.p.count, 16))), 2, 8); c.p.count = side * side; }   /* a full square grid */
    if (c.p.shape && !F.count && F.fit === 'mirror') c.p.shape = 'square';
    if (c.style.fill === 'none' && LE.shapes.byId[s.family].kind === 'fill') c.style.fill = 'solid';
    return { kind: 'shape', family: s.family, p: c.p, seed: c.seed, style: c.style, scale: clamp(num(s.scale, 1), 0.25, 4) };
  }
  function lum(h) { var n = parseInt(h.slice(1), 16), a = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* The same pattern with a new look: colours that go together, a new arrangement, a new size. */
  function random(s, rnd) {
    rnd = rnd || Math.random;
    s = clean(s); if (!s) return null;
    if (s.kind === 'pattern') {
      var pool = PAIRS.filter(function (p) { return p[1] !== s.fg || p[2] !== s.bg; }), p = pool[Math.floor(rnd() * pool.length)];
      return clean({ kind: 'pattern', id: s.id, fg: p[1], bg: p[2], scale: [1.25, 1.5, 1.75, 2, 2.5, 3][Math.floor(rnd() * 6)] });
    }
    var S = LE.shapes, pals = S.palettes.filter(function (p2) { return p2.id !== s.style.palette; }), pal = pals[Math.floor(rnd() * pals.length)];
    var n = S.random({ family: s.family, p: s.p, seed: s.seed, style: s.style }, rnd);
    if (FAM[s.family].count && !(n.p.count >= 9)) n.p.count = 16;
    n.seed = 1 + Math.floor(rnd() * 99998);
    return clean({ kind: 'shape', family: s.family, p: n.p, seed: n.seed, style: Object.assign({}, s.style, paletteStyle(pal, s.family)), scale: s.scale });
  }
  /* New arrangement: the same pattern laid out differently. In a repeat of one shape with nothing shuffled the seed moves nothing,
     so its colours are shuffled (or, in one colour, its turns). null where nothing can move: geometric patterns and pure curves. */
  function arrangeHow(s) {
    if (!s || s.kind !== 'shape') return '';
    if (!FAM[s.family].count) return LE.shapes.byId[s.family].seeded || s.family === 'tiles' ? 'seed' : '';
    var turns = s.p.piece !== 'circle' && s.p.piece !== 'square', colours = s.style.fill === 'palette';
    if ((turns && s.p.turn === 'shuffle') || (colours && s.p.colour === 'shuffle')) return 'seed';
    return colours && s.p.colour !== 'one' ? 'colour' : turns && s.p.turn === 'step' ? 'turn' : '';
  }
  function arrange(s, rnd) {
    rnd = rnd || Math.random;
    s = clean(s);
    var how = arrangeHow(s), n, i;
    if (!how) return null;
    for (i = 0; i < 12; i++) {
      n = clone(s); n.seed = 1 + Math.floor(rnd() * 99998);
      if (how !== 'seed') n.p[how] = 'shuffle';
      n = clean(n);
      if (n.seed !== s.seed && (!FAM[s.family].count || shapeTile(n).inner !== shapeTile(s).inner)) break;
    }
    return n;
  }
  /* A palette of LE.shapes as style fields; line drawings take the palette's colour that reads best on its ground. */
  function paletteStyle(pal, family) {
    var o = { palette: pal.id, colors: pal.colors.slice(), bg: pal.bg };
    if (LE.shapes.byId[family].kind === 'line') o.stroke = pal.colors.slice().sort(function (a, b) { return contrast(b, pal.bg) - contrast(a, pal.bg); })[0];
    return o;
  }

  /* ---------- Tiles: the smallest piece that repeats, as SVG; w and h are its size on a page whose short side is `side` ---------- */
  var MEMO = {}, MEMO_N = 0;
  function shapeTile(s) {
    var key = JSON.stringify([s.family, s.p, s.seed, s.style]);
    if (MEMO[key]) return MEMO[key];
    var F = FAM[s.family], R = LE.shapes.render({ family: s.family, p: s.p, seed: s.seed, style: s.style }, { noBg: true, idPrefix: 'pt' });
    var bg = s.style.bg, out;
    if (F.fit === 'grid') {
      var g, w, h, cx = 500, cy = 500;
      if (F.count) { var n = Math.round(Math.sqrt(s.p.count)); var cell = 900 / (n + (n - 1) * s.p.gap / 160); g = cell * s.p.gap / 160; w = h = 900; }
      else { g = s.p.gap; cell = Math.min(900 / s.p.cols, 900 / s.p.rows); w = s.p.cols * cell + (s.p.cols - 1) * g; h = s.p.rows * cell + (s.p.rows - 1) * g; }
      w += g; h += g;
      out = { vb: [cx - w / 2, cy - h / 2, w, h], inner: '<rect x="' + r2(cx - w / 2) + '" y="' + r2(cy - h / 2) + '" width="' + r2(w) + '" height="' + r2(h) + '" fill="' + bg + '"/>' + R.inner };
    } else {
      var a = 800 * F.crop, o = 500 - a / 2, box = r2(o) + ' ' + r2(o) + ' ' + r2(a) + ' ' + r2(a);
      out = { vb: [0, 0, a * 2, a * 2], inner: '<defs><svg id="ptq" width="' + r2(a) + '" height="' + r2(a) + '" viewBox="' + box + '">' + R.inner + '</svg></defs><rect width="' + r2(a * 2) + '" height="' + r2(a * 2) + '" fill="' + bg + '"/>' +
        ['', 'translate(' + r2(a * 2) + ' 0) scale(-1 1)', 'translate(0 ' + r2(a * 2) + ') scale(1 -1)', 'translate(' + r2(a * 2) + ' ' + r2(a * 2) + ') scale(-1 -1)'].map(function (t) { return '<use href="#ptq"' + (t ? ' transform="' + t + '"' : '') + '/>'; }).join('') };
    }
    if (++MEMO_N > 60) { MEMO = {}; MEMO_N = 0; }
    return (MEMO[key] = out);
  }
  function drawer(id) { return LE.assets.patterns().filter(function (p) { return p.id === id; })[0]; }
  function sizeOf(s, side) {
    side = side || 1080;
    if (s.kind === 'pattern') { var t = Math.max(6, Math.round(48 * s.scale * side / 1080)); return { w: t, h: t }; }   /* the size the Design Studio draws it at (drawSpec, le-studio-color.js) */
    var vb = shapeTile(s).vb, w = Math.max(24, Math.round(480 * s.scale * side / 1080));
    return { w: w, h: Math.max(24, Math.round(w * vb[3] / vb[2])) };
  }
  /* tile(spec, side, px): px draws it that many pixels wide (the same drawing, sharper). */
  function tile(spec, side, px) {
    var s = clean(spec); if (!s) return null;
    var z = sizeOf(s, side), W = Math.max(1, Math.round(px || z.w)), H = Math.max(1, Math.round(W * z.h / z.w)), svg;
    if (s.kind === 'pattern') svg = drawer(s.id).svg(z.w, s.fg, s.bg === CLEAR ? 'transparent' : s.bg).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 width="' + W + '" height="' + H + '"');
    else { var t = shapeTile(s); svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="' + t.vb.map(r2).join(' ') + '">' + t.inner + '</svg>'; }
    return { svg: svg, w: z.w, h: z.h };
  }

  /* ---------- Drawing ---------- */
  var IMGS = [];
  function image(svg) {
    for (var i = 0; i < IMGS.length; i++) if (IMGS[i][0] === svg) return IMGS[i][1];
    var job = new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('The pattern could not be drawn.')); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    IMGS.unshift([svg, job]); if (IMGS.length > 24) IMGS.pop();
    job.catch(function () { IMGS = IMGS.filter(function (x) { return x[1] !== job; }); });
    return job;
  }
  /* The pattern over a W x H page, on a context where one page unit is k pixels. still(): false once the drawing is stale. */
  function paint(ctx, spec, W, H, k, still) {
    k = k || 1;
    var s = clean(spec); if (!s) return Promise.resolve(false);
    var z = sizeOf(s, Math.min(W, H)), px = clamp(Math.ceil(z.w * k), 1, 4096), t = tile(s, Math.min(W, H), px);
    return image(t.svg).then(function (im) {
      if (still && !still()) return false;
      var cv = document.createElement('canvas');
      cv.width = px; cv.height = Math.max(1, Math.round(px * z.h / z.w));
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      var w = Math.round(W * k), h = Math.round(H * k), pat = ctx.createPattern(cv, 'repeat');
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
      if (pat.setTransform && cv.width !== z.w * k) pat.setTransform(new DOMMatrix([z.w * k / cv.width, 0, 0, z.h * k / cv.height, 0, 0]));
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h); ctx.restore();
      cv.width = cv.height = 0;
      return true;
    });
  }
  function dataUrl(svg) { return 'data:image/svg+xml,' + svg.replace(/%/g, '%25').replace(/#/g, '%23').replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E').replace(/\s+/g, ' '); }
  function css(spec) {
    var s = clean(spec); if (!s) return '';
    var t = tile(s), bg = s.kind === 'shape' ? s.style.bg : s.bg === CLEAR ? 'transparent' : s.bg;
    return 'background-color: ' + bg + ';\nbackground-image: url("' + dataUrl(t.svg) + '");\nbackground-size: ' + t.w + 'px ' + t.h + 'px;';
  }
  /* The whole page as one vector picture: the tile once, repeated by an SVG <pattern>. */
  function page(spec, W, H) {
    var t = tile(spec, Math.min(W, H)); if (!t) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><defs><pattern id="pt-tile" width="' + t.w + '" height="' + t.h + '" patternUnits="userSpaceOnUse">' +
      t.svg.replace(' xmlns="http://www.w3.org/2000/svg"', '') + '</pattern></defs><rect width="' + W + '" height="' + H + '" fill="url(#pt-tile)"/></svg>';
  }
  function name(s) { return s && s.kind === 'pattern' && GBY[s.id] ? GBY[s.id].name : s && s.kind === 'shape' && FAM[s.family] ? FAM[s.family].name : ''; }

  LE.patternTiles = {
    geo: GEO, geoById: GBY, pairs: PAIRS, families: FAM, familyOf: function (id) { return FAM[id] || null; }, shapes: SHAPES, shapeById: SBY, geoSpec: geoSpec, shapeSpec: shapeSpec, clean: clean, random: random, arrange: arrange, canArrange: function (s) { return !!arrangeHow(clean(s)); }, paletteStyle: paletteStyle,
    tile: tile, sizeOf: function (s, side) { s = clean(s); return s ? sizeOf(s, side) : null; }, paint: paint, css: css, dataUrl: dataUrl, page: page, name: name, pics: PREVIEW_PICS, CLEAR: CLEAR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = LE.patternTiles;
})(typeof window !== 'undefined' ? window : {});
