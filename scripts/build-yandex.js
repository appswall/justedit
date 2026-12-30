#!/usr/bin/env node
/* Build the Design Studio for Yandex Games (https://yandex.ru/dev/games/doc/ru/).

     node scripts/build-yandex.js [--no-zip] [--no-compress] [--scan]

   --scan keeps the dev helper assets/js/le-ru-scan.js in the archive (RU scanner panel for local translation work);
   the normal build leaves it out.

   Result: dist/yandex-games/ (the files of the archive) and dist/yandex-games.zip (upload it in the Console).
   The archive holds the studio and only what the studio uses:
     - studio/index.html rewritten as index.html at the root, the Yandex Games SDK loader (/sdk.js), the language layer and assets/js/le-yandex.js;
     - the scripts and styles of the studio, its engine, the template gallery, the fonts and the pictures the templates use;
     - no AI models (requirement 1.23 forbids interactive AI), no icon / illustration / 3D / mockup / map libraries,
       no pages of the rest of the site, no PDF Studio; the one quick-makers help clip that the makers show is included.
   The source files are not changed. The ZIP archive must stay at or under 100 MB: stock photos are trimmed to the pictures
   the templates use and re-encoded by scripts/yandex-compress.py (needs Pillow); the folder may be larger than the zip,
   and the build fails when the zip is over the limit.

   Feature switch: the build writes window.LE_YANDEX_OFF in index.html. The studio files read it (le-studio-lazy.js,
   le-studio-elements.js, le-studio-panels.js, le-studio-home.js, le-studio.js, le-studio-photo.js) and leave out every
   entry that would need a file not in the archive. With the flag absent (the normal site) nothing changes. */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'yandex-games');
const ZIP = path.join(ROOT, 'dist', 'yandex-games.zip');
const LIMIT = 100 * 1024 * 1024;
const NO_ZIP = process.argv.includes('--no-zip');
const NO_COMPRESS = process.argv.includes('--no-compress');
const WITH_SCAN = process.argv.includes('--scan');

/* Modules and entries left out of the archive (window.LE_YANDEX_OFF). Keys are module ids, app ids or Elements ids. */
const OFF = {
  studioOnly: 1,                       /* no PDF Studio, no other pages of the site */
  /* Interactive AI: requirement 1.23. Also no assets/models and no onnx runtime. */
  ai: 1, upscalelib: 1, upscale: 1, bench: 1, inpaintcore: 1, inpaintlib: 1, eraser: 1,
  enhancecore: 1, enhancelib: 1, enhance: 1, aitools: 1, aishimmer: 1,
  /* Background removal stays: it runs locally on the small 4.6 MB u2netp model with paperwall's own runner (no ort wasm). */
  ortLite: 1,
  agent: 1, agentui: 1, handover: 1, link: 1, pets: 1,
  /* Heavy libraries that do not fit in 100 MB. */
  icons: 1, illus: 1, illustrations: 1, coolshapes: 1, threed: 1, '3d': 1,
  mockup: 1, mockuplib: 1, mockupstudio: 1, mockuplab: 1,
  geomaplib: 1, mapcolors: 1, maps: 1,
  erase: 1, sneak: 1
};

let copied = 0;
const missing = [];
const sizes = {};

function src(rel) { return path.join(ROOT, rel); }
function dst(rel) { return path.join(OUT, rel); }

function add(rel, group) {
  const from = src(rel);
  let st;
  try { st = fs.statSync(from); } catch (e) { missing.push(rel); return; }
  if (!st.isFile()) { missing.push(rel); return; }
  const to = dst(rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  copied++;
  const g = group || rel.split('/').slice(0, 2).join('/');
  sizes[g] = (sizes[g] || 0) + st.size;
}

function listFiles(rel) {
  const out = [];
  (function walk(dir) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.push(path.relative(ROOT, p).split(path.sep).join('/'));
    }
  })(src(rel));
  return out;
}

function addTree(rel, group, keep) {
  for (const f of listFiles(rel)) {
    const inside = f.slice(rel.length + 1);
    if (keep && !keep(inside)) continue;
    add(f, group);
  }
}

/* ---------- 1. Clean ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

/* ---------- 2. studio/index.html becomes the archive root index.html ---------- */
let html = fs.readFileSync(src('studio/index.html'), 'utf8');
function must(what, test) { if (!test) throw new Error('studio/index.html: cannot find ' + what); }
const offJson = JSON.stringify(OFF);
/* The studio page lives in /studio/ on the site (../assets/); in the archive it is the root page (assets/). */
html = html.replace(/\.\.\/assets\//g, 'assets/');
html = html.replace('<html lang="en" data-root="../">', '<html lang="en" data-root="./" data-i18n-manual>');
must('html tag', html.includes('data-i18n-manual'));
html = html.replace(/<link rel="canonical"[^>]*>\n?/, '');
html = html.replace(/<meta name="robots"[^>]*>\n?/, '');
html = html.replace(/<link rel="manifest"[^>]*>\n?/, '');
/* The Yandex Games SDK is added by assets/js/le-yandex.js as an async script (/sdk.js), the way the docs describe. */
/* LE_PHONE_GATE=false: the pre-start layer (le-yandex-start.js) shows the start screen and the feed at once and reports
   progress when the editor is entered, so the phones' pet race gate is not used in this build. */
const boot = '<script>window.LE_YANDEX=true;window.LE_YANDEX_OFF=' + offJson + ';window.LE_PHONE_GATE=false;</script>\n' +
  '<script src="/sdk.js"></script>\n' +
  '<script src="assets/js/le-i18n.js"></script>\n';
must('viewport meta', html.includes('<meta name="viewport"'));
html = html.replace(/(<meta name="viewport"[^>]*>\n)/, '$1' + boot);
/* Extra CSS layers for the Yandex build: the sheet styles (le-pwa.css; app.js skips the PWA loader in this build) and the
   layer that hides online photo library controls (see assets/css/le-yandex-hide.css). */
must('head end', html.includes('</head>'));
html = html.replace('</head>', '<link rel="stylesheet" href="assets/css/le-pwa.css">\n<link rel="stylesheet" href="assets/css/le-yandex-hide.css">\n</head>');
must('le-panelkit script', html.includes('<script src="assets/js/le-panelkit.js"></script>'));
html = html.replace('<script src="assets/js/le-panelkit.js"></script>', '<script src="assets/js/le-panelkit.js"></script>\n<script src="assets/js/le-appui.js"></script> <!-- app-styled select menus and dialogs (no browser windows) -->');
must('le-ru script', html.includes('<script src="assets/js/le-ru.js"></script>'));
html = html.replace('<script src="assets/js/le-ru.js"></script>', '<script src="assets/js/le-ru.js"></script>\n<script src="assets/js/le-yandex.js"></script>');
/* Dev helper: the RU scanner panel is for local translation work. --scan keeps it for a test build; the normal build leaves it out. */
if (!WITH_SCAN) {
  html = html.replace(/\n?[ \t]*<script src="(?:\.\.\/)?assets\/js\/le-ru-scan\.js"><\/script>[^\n]*/g, '');
  if (html.includes('le-ru-scan.js')) throw new Error('index.html: the RU scanner script must not be in the Yandex build');
}

/* ---------- 2b. Yandex pre-start: the start screen and the feed show first; the studio files load behind them ----------
   assets/js/le-yandex-start.js draws the clean start screen and the feed, reports the game ready after the first 12
   previews and then loads the files below at the lowest priority. The lists travel in window.LE_YA_CSS / LE_YA_SCRIPTS.
   The studio's stylesheets and scripts leave the page and come back through those lists; the pre-start layer's own
   stylesheet and scripts (and le-yandex.js) sit in the head. */
const yaCssRaw = [];
const yaScripts = [];
html = html.replace(/[ \t]*<link rel="stylesheet" href="assets\/css\/([^"]+)">[^\n]*\n?/g, function (all, f) {
  yaCssRaw.push('assets/css/' + f);
  return '';
});
html = html.replace(/[ \t]*<script src="assets\/js\/([^"]+)"><\/script>[^\n]*\n?/g, function (all, f) {
  if (f === 'le-yandex.js') return '';    /* moved to the head, before the pre-start layer */
  if (f === 'le-i18n.js') return all;
  yaScripts.push('assets/js/' + f);
  return '';
});
function inList(a, x) { return a.indexOf(x) >= 0; }
if (!inList(yaScripts, 'assets/js/le-studio.js')) throw new Error('build: the studio script list for the pre-start layer is empty');
if (!inList(yaScripts, 'assets/js/le-ru.js')) throw new Error('build: le-ru.js is not in the pre-start script list');
/* The extra head layers (le-pwa.css: the sheets' look; le-yandex-hide.css) come after the studio styles. */
const yaCss = yaCssRaw.filter(function (f) { return f !== 'assets/css/le-pwa.css' && f !== 'assets/css/le-yandex-hide.css'; })
  .concat(yaCssRaw.filter(function (f) { return f === 'assets/css/le-pwa.css' || f === 'assets/css/le-yandex-hide.css'; }));
const yaBoot = '<script>window.LE_YA_SCRIPTS=' + JSON.stringify(yaScripts) + ';window.LE_YA_CSS=' + JSON.stringify(yaCss) + ';</script>\n' +
  '<link rel="stylesheet" href="assets/css/le-yandex-start.css">\n' +
  '<script src="assets/js/le-yandex.js"></script>\n' +
  '<script src="assets/js/le-yandex-start.js"></script>\n';
must('head end', html.includes('</head>'));
html = html.replace('</head>', yaBoot + '</head>');
fs.writeFileSync(dst('index.html'), html);
copied++; sizes['index.html'] = html.length;

/* ---------- 3. Scripts and styles: the studio and everything it loads, without the modules that are left out ---------- */
const lazy = fs.readFileSync(src('assets/js/le-studio-lazy.js'), 'utf8');
const deferSrc = new Map();   /* module id -> script file name */
const deferCss = new Map();   /* module id -> style file name */
for (const m of lazy.matchAll(/M\.defer\(\{/g)) {
  const seg = lazy.slice(m.index, m.index + 600);
  const id = /id:\s*'([^']+)'/.exec(seg);
  if (!id) continue;
  const s = /src:\s*JS \+ '([^']+)'/.exec(seg);
  const c = /css:\s*CSS \+ '([^']+)'/.exec(seg);
  if (s) deferSrc.set(id[1], s[1]);
  if (c) deferCss.set(id[1], c[1]);
}
const skipJs = new Set();
const skipCss = new Set();
for (const [id, file] of deferSrc) if (OFF[id]) skipJs.add(file);
for (const [id, file] of deferCss) if (OFF[id]) skipCss.add(file);
/* Scripts loaded by a module that is left out (large AI models, 3D helpers). The background remover stays in the
   archive: le-bgremove.js, its worker, le-ort-lite.js (paperwall's runner) and the cut-out tools. */
for (const f of ['le-bgremove-pro.js', 'le-detect.js', 'le-detect-worker.js', 'le-3d.js', 'le-3d-gl.js',
  'le-pet-brain.js', 'le-pet-brain-worker.js', 'le-upscale-worker.js', 'le-inpaint-worker.js',
  'le-inpaint.js', 'le-enhance-worker.js', 'le-enhance.js', 'le-upscale.js', 'le-inpaint-core.js', 'le-enhance-core.js',
  'le-studio-3d.js']) skipJs.add(f);
for (const f of ['studio-icons.css', 'studio-illustrations.css', 'studio-coolshapes.css',
  'studio-3d.css', 'mockup-studio.css', 'studio-mockuplab.css', 'studio-maps.css', 'studio-pets.css',
  'studio-agent.css', 'studio-ai.css', 'le-ai-shimmer.css', 'studio-bench.css', 'studio-upscale.css', 'wf-kit.css']) skipCss.add(f);

const jsSet = new Set();
const cssSet = new Set();
for (const m of html.matchAll(/assets\/js\/([^"']+\.js)/g)) jsSet.add(m[1]);
for (const m of html.matchAll(/assets\/css\/([^"']+\.css)/g)) cssSet.add(m[1]);
for (const href of yaCss) cssSet.add(href.slice('assets/css/'.length));   /* loaded by the pre-start layer, not linked in the page */
for (const [id, f] of deferSrc) if (!OFF[id]) jsSet.add(f);
for (const [id, f] of deferCss) if (!OFF[id]) cssSet.add(f);
for (const f of jsSet) if (skipJs.has(f)) jsSet.delete(f);
for (const f of cssSet) if (skipCss.has(f)) cssSet.delete(f);
jsSet.add('le-yandex.js');
jsSet.add('le-panelux.js');
jsSet.add('le-skin-icons.js');
jsSet.add('le-stock-local.js');
jsSet.add('le-studio-search.js');
jsSet.add('le-appearance.js');   /* the Appearance sheet (themes) on the home; app.js loads it by a built path */
jsSet.add('le-profile-setup.js');   /* the business profile questions, loaded by le-profile.js by a built path */
jsSet.add('le-welcome.js');
jsSet.add('le-brand.js');
jsSet.add('le-fonts-sfnt.js');
jsSet.add('le-heic.js');
jsSet.add('le-support.js');
jsSet.add('le-downloads.js');
jsSet.add('le-feedback.js');
jsSet.add('le-icon-motion.js');
jsSet.add('le-ort-lite.js');
jsSet.add('le-bgremove.js');
jsSet.add('le-bgremove-worker.js');
jsSet.add('le-model-fetch.js');
jsSet.add('le-ai-engine.js');
jsSet.add('le-ai-steps.js');
jsSet.add('le-fonts-worker.js');
jsSet.add('le-cutout-kit.js');
jsSet.add('le-studio-cutout-editor.js');
jsSet.add('le-studio-cutout-tools.js');
jsSet.add('le-orb.js');
jsSet.add('le-pdf.js');   /* Design Studio PDF export (le-studio-export.js) and the mini studio: needs vendor/pdf.min.js too */
jsSet.add('le-pdf-bulk.js');   /* PDF compression and the CSV/Excel reader of quick makers */
jsSet.add('le-pdf-copy.js');   /* PDF export copies each source picture once */
jsSet.add('le-docs-core.js');   /* business profile country rules and number checks */
/* Quick makers: the maker files are named at run time (assets/js/makers/<id>.js), so the scan below cannot find them. */
for (const f of listFiles('assets/js/makers')) jsSet.add(f.slice('assets/js/'.length));
for (const f of ['le-pwa.js', 'le-pwa-more.js']) jsSet.delete(f);

function resolveJs(from, ref) {
  let p = ref;
  if (p.startsWith('assets/js/')) return p.slice('assets/js/'.length);
  return path.posix.join(path.posix.dirname(from), p).replace(/^\.\//, '');
}
let grew = true;
while (grew) {
  grew = false;
  for (const f of [...jsSet]) {
    let text;
    try { text = fs.readFileSync(src('assets/js/' + f), 'utf8'); } catch (e) { continue; }
    for (const m of text.matchAll(/["'`]([A-Za-z0-9_./-]+\.js)["'`]/g)) {
      const ref = m[1];
      if (ref.includes('http') || ref.includes('node_modules')) continue;
      if (!/^(le-|raw\/|fx\/|makers\/|pets\/|gallery\/|bgfx\/|wordart\/|expert\/|[a-z0-9_-]+\.js$)/.test(ref)) continue;
      if (/^(sw|worker|hdr-worker|raw-worker|raw-work-worker|le-[a-z0-9-]*worker|.*\.min)\.js$/.test(ref)) continue;
      const r = resolveJs(f, ref);
      if (skipJs.has(path.posix.basename(r)) || skipJs.has(r)) continue;
      if (!jsSet.has(r) && fs.existsSync(src('assets/js/' + r))) { jsSet.add(r); grew = true; }
    }
  }
}
for (const f of [...jsSet].sort()) add('assets/js/' + f, 'assets/js');
for (const f of [...cssSet].sort()) add('assets/css/' + f, 'assets/css');

/* ---------- 3b. Yandex cache worker: keeps the files of this build on the device, so a reload does not download them again ---------- */
const swAssets = [...jsSet].map((f) => 'assets/js/' + f).concat([...cssSet].map((f) => 'assets/css/' + f)).sort();
/* Cache name follows the content of the bundled scripts and styles, so a new build replaces the old cached files. */
const swHash = require('crypto').createHash('sha1');
for (const f of swAssets) { try { swHash.update(f); swHash.update(fs.readFileSync(path.join(ROOT, f))); } catch (e) {} }
const SW_VER = swHash.digest('hex').slice(0, 8);
const SW = `/* JustEdit for Yandex Games: keeps this build's files on the device so a reload is fast. Written by scripts/build-yandex.js. */
(function () {
  'use strict';
  var CACHE = 'le-ya-${SW_VER}';
  var PRECACHE = ${JSON.stringify(swAssets)};
  function keep(req, res) {
    if (!res || !res.ok || res.type !== 'basic') return res;
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {});
    return res;
  }
  self.addEventListener('install', function (e) {
    e.waitUntil(Promise.all(PRECACHE.map(function (u) {
      return fetch(u, { credentials: 'same-origin' }).then(function (r) {
        if (r.ok) return caches.open(CACHE).then(function (c) { return c.put(u, r); });
      }).catch(function () {});
    })).then(function () { return self.skipWaiting(); }));
  });
  self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('le-ya-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }));
  });
  self.addEventListener('fetch', function (e) {
    var req = e.request;
    if (req.method !== 'GET') return;
    var u;
    try { u = new URL(req.url); } catch (err) { return; }
    if (u.origin !== self.location.origin) return;
    if (req.mode === 'navigate') {
      /* Cached page first (a reload opens at once, as before), refreshed in the background; no cache yet: network. */
      e.respondWith(caches.match(req).then(function (hit) {
        var net = fetch(req).then(function (r) { keep(req, r); return r; }, function () {
          return hit || caches.match(new URL('index.html', self.location.href).href);
        });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      }));
      return;
    }
    e.respondWith(caches.match(req).then(function (hit) {
      if (hit) {
        e.waitUntil(fetch(req, { cache: 'no-cache' }).then(function (r) { return keep(req, r); }).catch(function () {}));
        return hit;
      }
      return fetch(req).then(function (r) { return keep(req, r); });
    }));
  });
})();
`;
fs.writeFileSync(dst('sw.js'), SW);
copied++; sizes['sw.js'] = SW.length;

for (const f of ['le-feedback.css', 'le-icon-motion.css', 'le-motion.css', 'le-support.css', 'le-downloads.css', 'le-panelux.css', 'le-studio-search.css', 'le-welcome.css', 'studio-cutout.css', 'studio-cutout-tools.css', 'le-orb.css', 'makers-menu.css', 'le-pwa.css']) {
  if (fs.existsSync(src('assets/css/' + f))) add('assets/css/' + f, 'assets/css');
}

/* ---------- 4. Icons, translations ---------- */
addTree('assets/icons', 'assets/icons');
addTree('assets/i18n', 'assets/i18n');
/* Photo effects (le-fx-boot.js loads assets/js/fx/le-fx.js by a built path; the studio filters need the folder). */
addTree('assets/js/fx', 'assets/js');
addTree('assets/js/expert', 'assets/js');   /* Expert mode workspace (le-studio.js loads expert/expert.js on demand) */
add('assets/css/expert.css', 'assets/css');   /* Expert mode styles, loaded by expert/expert.js */
/* The archive's index.html sits at the root of its own folder (on Yandex: /<app>/<version>_brotli/), not at the domain root.
   Scripts that are loaded later, and pictures they name, use '../assets/' or '../../assets/' (written for /studio/ or tool
   pages). Here that would step out of the game folder: rewrite it to 'assets/'. Stylesheets keep their own relative paths
   (they are resolved from assets/css/). */
(function rewriteJsPaths() {
  for (const f of listFiles('dist/yandex-games/assets/js')) {
    if (!f.endsWith('.js')) continue;
    try {
      const t = fs.readFileSync(src(f), 'utf8');
      const t2 = t.replace(/\.\.\/\.\.\/assets\//g, 'assets/').replace(/\.\.\/assets\//g, 'assets/')
        .replace(/(['"`])\.\.\/vendor\//g, '$1assets/vendor/');
      if (t2 !== t) fs.writeFileSync(src(f), t2);
    } catch (e) {}
  }
  /* No style thumbnails in the archive (19 MB): the look cards draw live instead of asking for missing files. */
  try {
    const mf = dst('assets/js/le-studio-makers.js');
    const mt = fs.readFileSync(mf, 'utf8');
    const mt2 = mt.replace(/\/\* style-thumbs:start \*\/[\s\S]*?\/\* style-thumbs:end \*\//, 'var STYLE_THUMBS = {};');
    if (mt2 !== mt) fs.writeFileSync(mf, mt2);
  } catch (e) {}
})();

/* ---------- 5. Fonts: the families the templates and text layouts use, plus the display originals ---------- */
const usedFonts = new Set();
function collectFonts(dir) {
  for (const f of listFiles(dir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(fs.readFileSync(src(f), 'utf8'));
      (function walk(o) {
        if (Array.isArray(o)) return o.forEach(walk);
        if (o && typeof o === 'object') {
          if (typeof o.font === 'string') usedFonts.add(o.font);
          for (const k in o) walk(o[k]);
        }
      })(j);
    } catch (e) {}
  }
}
collectFonts('assets/data/templates/gallery/t');
if (fs.existsSync(src('assets/data/text-layouts.json'))) {
  const tl = JSON.parse(fs.readFileSync(src('assets/data/text-layouts.json'), 'utf8'));
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === 'object') { if (typeof o.font === 'string') usedFonts.add(o.font); for (const k in o) walk(o[k]); }
  })(tl);
}
for (const f of ['Inter', 'Inter Tight', 'Instrument Serif', 'Manrope', 'Oswald', 'Montserrat', 'Roboto', 'Open Sans', 'PT Sans']) usedFonts.add(f);
fs.mkdirSync(dst('assets/data'), { recursive: true });
const fontIndex = JSON.parse(fs.readFileSync(src('assets/data/fonts-index.json'), 'utf8'));
const keptFamilies = fontIndex.families.filter((f) => usedFonts.has(f.family));
const keptSlugs = new Set(keptFamilies.map((f) => f.slug));
const fontIndexOut = Object.assign({}, fontIndex, { families: keptFamilies });
fs.writeFileSync(dst('assets/data/fonts-index.json'), JSON.stringify(fontIndexOut));
sizes['assets/data'] = (sizes['assets/data'] || 0) + fs.statSync(dst('assets/data/fonts-index.json')).size;
const details = JSON.parse(fs.readFileSync(src('assets/data/fonts-details.json'), 'utf8'));
const detailsOut = {};
for (const k of Object.keys(details)) if (keptSlugs.has(k)) detailsOut[k] = details[k];
fs.writeFileSync(dst('assets/data/fonts-details.json'), JSON.stringify(detailsOut));
sizes['assets/data'] = (sizes['assets/data'] || 0) + fs.statSync(dst('assets/data/fonts-details.json')).size;
add('assets/data/fonts-originals.json', 'assets/data');
for (const f of listFiles('assets/fonts')) {
  const inside = f.slice('assets/fonts/'.length);
  const parts = inside.split('/');
  if (parts[0] === 'library') { if (keptSlugs.has(parts[1])) add(f, 'assets/fonts'); }
  else if (parts[0] === 'previews' || parts[0] === 'originals' || parts[0] === 'landing' || parts[0] === 'evergrow-editorial') add(f, 'assets/fonts');
  else if (parts.length === 1) add(f, 'assets/fonts');
}
if (fs.existsSync(src('assets/data/fonts-cjk.json'))) add('assets/data/fonts-cjk.json', 'assets/data');

/* ---------- 6. Stock photos: keep the pictures the templates use, renumber the templates, rewrite the manifest ---------- */
const STOCK = 'assets/data/stock-local.json';
const stockLib = JSON.parse(fs.readFileSync(src(STOCK), 'utf8'));
const stockSrc = /^stock:([a-z0-9-]+)(?:#(\d+))?$/;
const byCat = {};
for (const im of stockLib.images) (byCat[im.cat] = byCat[im.cat] || []).push(im);
const tplDir = 'assets/data/templates/gallery/t';
const tplFiles = listFiles(tplDir).filter((f) => f.endsWith('.json'));
const usedStock = new Map();
const tplText = new Map();
for (const f of tplFiles) {
  let text = fs.readFileSync(src(f), 'utf8');
  let j;
  try { j = JSON.parse(text); } catch (e) { continue; }
  (function walk(o) {
    if (Array.isArray(o)) return o.forEach(walk);
    if (o && typeof o === 'object') {
      if (typeof o.src === 'string' && stockSrc.test(o.src)) {
        const m = stockSrc.exec(o.src);
        const arr = byCat[m[1]] || [];
        const im = arr[Number(m[2] || 0) % Math.max(1, arr.length)];
        if (im) usedStock.set(im.id, im);
      }
      for (const k in o) walk(o[k]);
    }
  })(j);
  tplText.set(f, text);
}
/* Per category: used pictures in the manifest order; old number -> new number for the templates. */
const remap = {};
const keptImages = stockLib.images.filter((im) => usedStock.has(im.id));
for (const cat of Object.keys(byCat)) {
  const arr = byCat[cat];
  const kept = arr.filter((im) => usedStock.has(im.id));
  remap[cat] = arr.map((im, i) => {
    const n = kept.indexOf(im);
    return n >= 0 ? n : i;
  });
}
/* Drop the 'full' copy when the file is not in the source tree: the manifest then names only files the archive has. */
const keptImagesOut = keptImages.map(function (im) {
  const o = Object.assign({}, im);
  if (o.full && !fs.existsSync(src(o.full))) for (const k of ['full', 'fw', 'fh', 'fbytes']) delete o[k];
  return o;
});
const stockOut = Object.assign({}, stockLib, { images: keptImagesOut });
fs.writeFileSync(dst(STOCK), JSON.stringify(stockOut));
sizes['assets/data'] = (sizes['assets/data'] || 0) + fs.statSync(dst(STOCK)).size;
for (const [f, text] of tplText) {
  const outText = text.replace(/"src":"stock:([a-z0-9-]+)#(\d+)"/g, function (all, cat, num) {
    var newNum = remap[cat] ? remap[cat][Number(num) % remap[cat].length] : num;
    return '"src":"stock:' + cat + '#' + newNum + '"';
  });
  const to = dst(f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, outText);
  copied++; sizes['assets/data'] = (sizes['assets/data'] || 0) + outText.length;
}
for (const im of keptImages) {
  for (const k of ['file', 'thumb', 'full']) if (im[k]) add(im[k], 'assets/photos');
}

/* ---------- 7. Data: everything the studio reads, without libraries that are left out ---------- */
const DATA_SKIP = new Set(['withicons', 'illustrations', '3d', 'resume', 'pet-brain.json', 'models.json', 'models-mirror.json', 'mockups.json']);
for (const f of listFiles('assets/data')) {
  const inside = f.slice('assets/data/'.length);
  const top = inside.split('/')[0];
  if (DATA_SKIP.has(top)) continue;
  if (inside === 'fonts-index.json' || inside === 'fonts-details.json' || inside === 'fonts-originals.json' || inside === 'fonts-cjk.json' || inside === 'stock-local.json') continue;
  if (inside.startsWith('templates/gallery/t/')) continue;   /* written above */
  add(f, 'assets/data');
}
/* The model catalogue: keep only the one model that travels in the archive, with its local copy as the only source.
   The background remover then works offline and never asks huggingface.co (or any other site) for it. */
{
  const full = JSON.parse(fs.readFileSync(src('assets/data/models.json'), 'utf8'));
  const one = (full.models || []).find((m) => m && m.key === 'assets/models/u2netp.onnx');
  if (!one) throw new Error('assets/data/models.json: u2netp entry is missing');
  const trimmed = Object.assign({}, one, { sources: [{ host: 'site', url: 'assets/models/u2netp.onnx' }] });
  const modelsOut = { version: full.version || 1, about: 'Model files that travel with this archive. Every byte is checked against sha256 and bytes before use.', models: [trimmed] };
  const to = dst('assets/data/models.json');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, JSON.stringify(modelsOut));
  copied++;
  sizes['assets/data'] = (sizes['assets/data'] || 0) + fs.statSync(to).size;
}

/* ---------- 8. Pictures and the one quick-makers help clip ---------- */
for (const f of ['assets/media/help/quick-makers/quick-makers.webm', 'assets/media/help/quick-makers/quick-makers.mp4']) add(f, 'assets/media');
/* Maker cards keep their small ready-made pictures (assets/img/makers/<id>.webp); the 19 MB styles folder is not needed
   (its thumbnails draw live when missing). */
addTree('assets/img', 'assets/img', (inside) => !/^(footer|home|agents)(\/|$)/.test(inside) && !/^makers\/styles(\/|$)/.test(inside));
for (const d of ['collage', 'looks', 'jobs', 'wordart']) addTree('assets/photos/' + d, 'assets/photos');
/* The one background-removal model the archive carries (4.6 MB): u2netp, run by assets/js/le-ort-lite.js. */
add('assets/models/u2netp.onnx', 'assets/models');
/* Sample picture of the cut-out editor (assets/js/le-studio-cutout-editor.js names it directly, not through the stock list). */
add('assets/photos/stock/campaign-drinks/campaign-drinks-12.webp', 'assets/photos');

/* ---------- 9. Vendor libraries that the studio uses (no onnx runtime, no OCR, no maps, no 3D) ---------- */
const VENDOR = ['fontkit.umd.min.js', 'html2canvas.min.js', 'jsqr.js', 'jszip.min.js',
  'pdf-lib.min.js', 'pdf-lib-crypt.min.js', 'purify.min.js', 'qrcode.js', 'xlsx.full.min.js',
  'pdf.min.js', 'pdf.worker.min.js', 'woff2-decode.js', 'LICENSES.md'];
for (const f of VENDOR) add('assets/vendor/' + f, 'assets/vendor');
for (const d of ['heic-decoder', 'raw-decoder', 'licenses']) addTree('assets/vendor/' + d, 'assets/vendor');

/* ---------- 10. Compress big WebP pictures (100 MB uncompressed limit) ---------- */
if (!NO_COMPRESS) {
  const py = path.join(__dirname, 'yandex-compress.py');
  let ok = true;
  try {
    const out = execFileSync('python3', [py, dst('assets/photos'), '72'], { encoding: 'utf8' });
    process.stdout.write(out);
  } catch (e) {
    ok = false;
    process.stderr.write((e.stderr || e.message || String(e)) + '\n');
  }
  if (!ok) process.stderr.write('WARNING: pictures were not compressed (needs python3 and Pillow: pip install pillow).\n');
}

/* ---------- 11. Checks ---------- */
const outRel = path.relative(ROOT, OUT);
const files = listFiles(outRel);
let total = 0;
const badName = [];
const groups = {};
for (const f of files) {
  const st = fs.statSync(path.join(ROOT, f));
  total += st.size;
  const rel = f.slice(outRel.length + 1);
  if (/[^\x21-\x7e]/.test(rel)) badName.push(rel);
  const g = rel.split('/').slice(0, 2).join('/');
  groups[g] = (groups[g] || 0) + st.size;
}
if (missing.length) console.log('Not found (skipped):', missing.length, 'files, for example', missing.sort().slice(0, 3).join(', '));
console.log('\nFiles:', files.length, '| folder size:', (total / 1048576).toFixed(2), 'MB (the zip is the limit)');
for (const [g, n] of Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  console.log('  ' + (n / 1048576).toFixed(2).padStart(7) + ' MB  ' + g);
}
if (badName.length) throw new Error('Names with spaces or non-ASCII characters: ' + badName.slice(0, 5).join(', '));
if (!fs.existsSync(dst('index.html'))) throw new Error('index.html is missing from the archive root');
/* ---------- 12. Zip (index.html at the archive root): the zip, not the folder, must be at or under 100 MB ---------- */
if (!NO_ZIP) {
  fs.rmSync(ZIP, { force: true });
  try {
    execFileSync('zip', ['-qr', '-9', ZIP, '.'], { cwd: OUT, stdio: 'ignore' });
    const zipBytes = fs.statSync(ZIP).size;
    console.log('Zip:', path.relative(ROOT, ZIP), '(' + (zipBytes / 1048576).toFixed(2) + ' MB of 100 MB)');
    if (zipBytes > LIMIT) throw new Error('The zip is ' + (zipBytes / 1048576).toFixed(1) + ' MB; the limit is 100 MB.');
  } catch (e) {
    if (e && /the limit is 100 MB/.test(e.message || '')) throw e;
    console.log('zip command not found: compress the folder ' + outRel + ' yourself (index.html at the root).');
  }
}
console.log('Done:', outRel);
