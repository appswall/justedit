/* What a maker offers, read from its own files, for the maker pages (scripts/build-maker-pages.js) and their pictures
   (scripts/maker-page-pics.js): its styles, their groups, tags, best picks and sizes, and the document designs. Nothing here is
   typed by hand: the makers and le-docs-*.js run in a small sandbox, and the wizard's own ordering and filter code is cut
   out of le-studio-makers.js and le-docs-gallery.js, so a page and the wizard can never disagree. Needs no browser. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8');
function box() {
  const w = { console, setTimeout, clearTimeout, Promise, URL, TextEncoder, TextDecoder };
  w.window = w; w.LE = {};
  return vm.createContext(w);
}
/* The source between two texts: moved or renamed code stops the build with the reason, never a wrong page. */
function cut(src, from, to, file) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  if (a < 0 || b < 0) throw new Error('scripts/maker-list.js: "' + (a < 0 ? from : to) + '" is no longer in assets/js/' + file);
  return src.slice(a, b);
}

let made = null;
function makers() {
  if (made) return made;
  const c = box();
  vm.runInContext(read('le-makers.js'), c, { filename: 'le-makers.js' });
  /* helpers first (the kits and the shared looks), then every maker */
  const files = fs.readdirSync(path.join(ROOT, 'assets/js/makers')).filter((f) => /\.js$/.test(f) && f !== 'menu-editor.js').map((f) => f.slice(0, -3));
  const first = ['luxe', 'printkit', 'rsvpkit', 'flyer'].filter((f) => files.includes(f));
  first.concat(files.filter((f) => !first.includes(f))).forEach((f) => vm.runInContext(read('makers/' + f + '.js'), c, { filename: f + '.js' }));
  const ui = read('le-studio-makers.js'), F = 'le-studio-makers.js';
  vm.runInContext(cut(ui, 'var GROUP_NAMES =', 'var THUMB_CAP', F) + cut(ui, 'var BLEED =', 'function stylePicker', F) + cut(ui, 'var STYLE_THUMBS =', '/* style-thumbs:end */', F) +
    ';var __ui = { styleGroups: styleGroups, tagsOf: tagsOf, TAGS: TAGS, ratio: finishedRatio, thumbs: STYLE_THUMBS };', c, { filename: 'le-studio-makers.js (part)' });
  made = { get: (id) => c.LE.makers.get(id), deps: (id) => Array.from(c.LE.makers.deps(id) || []), ui: c.__ui };
  return made;
}
/* One maker as a page needs it: styles in the wizard's order, each with its tags. */
function maker(id) {
  const M = makers(), m = M.get(id);
  if (!m) throw new Error('scripts/maker-list.js: there is no maker "' + id + '"');
  const size = m.sizes[0], t = M.ui.thumbs[id];
  const styles = [].concat(...M.ui.styleGroups(m).map((g) => g.styles)).map((s) => ({ id: s.id, name: s.name, hint: s.hint || '', tags: M.ui.tagsOf(s).filter(Boolean) }));
  return { id, name: m.name, deps: M.deps(id), styles, size: size.id, ratio: M.ui.ratio(m, size), twoSided: !!(t && t[4]), sizes: m.sizes, max: Object.fromEntries(m.inputs.map((i) => [i.key, i.max || 0])),
    filters: M.ui.TAGS.filter((x) => styles.filter((s) => s.tags.includes(x[0])).length >= 3),
    /* the wizard's own small picture, when the page has none of its own yet */
    small: (style) => t ? { src: 'assets/img/makers/styles/' + id + '/' + style + '-' + size.id + '.webp', v: t[0] } : null };
}

let docs = null;
function documents() {
  if (docs) return docs;
  const c = box();
  ['le-docs-core.js', 'le-docs-render.js', 'le-docs-designs.js', 'le-docs-modern.js'].forEach((f) => vm.runInContext(read(f), c, { filename: f }));
  const g = read('le-docs-gallery.js');
  vm.runInContext(cut(g, 'var FILTERS =', 'var BLURB', 'le-docs-gallery.js') + ';var __g = { FILTERS: FILTERS, ORDER: ORDER };', c, { filename: 'le-docs-gallery.js (part)' });
  const D = c.LE.docs, R = c.LE.docsRender, rank = (x) => (x.modern ? 0 : x.premium ? 1 : 2);
  docs = {
    /* the gallery's order: the best for this document, then its shelves, newest layouts first */
    designs(kind, country) {
      const doc = D.sample(kind, country), best = c.LE.docsModern.best(doc).map((id) => R.design(id));
      const rest = [].concat(...c.__g.ORDER.map((n) => R.DESIGNS.filter((x) => x.group === n && !best.includes(x)).sort((a, b) => rank(a) - rank(b))));
      return best.concat(rest).map((x) => ({ id: x.id, name: x.name, hint: x.hint || '', group: x.group,
        tags: c.__g.FILTERS.slice(2).filter((f) => x.group === f[0] || (f[2] && (x.tags || []).includes(f[2]))).map((f) => f[0].toLowerCase()) }));
    },
    filters: c.__g.FILTERS.slice(2).map((f) => [f[0].toLowerCase(), f[1]]),
  };
  return docs;
}
module.exports = { maker, documents };
