/* The pages of the makers and the business documents (docs/SITE.md, "Maker pages"): the maker's own designs in the hero, a
   box that draws the person's name on them, a wall of every design, and the guided form in pictures. Called by featurePage in
   build-pages.js, which keeps writing the head, the structured data, the questions and the links. Which pages, and what each
   shows, is scripts/maker-pages.json; the designs come from the makers themselves (maker-list.js) and their pictures
   from scripts/maker-page-pics.js. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const L = require('./maker-list');
const { makerSrcHash } = require('./maker-src');

const ROOT = path.resolve(__dirname, '..');
const PAGES = JSON.parse(fs.readFileSync(path.join(__dirname, 'maker-pages.json'), 'utf8'));
const PICS = 'assets/photos/pages/makers/';
const BACKS = 4;      /* two-sided makers: this many designs also have a picture of the back */
const FIRST = 12;     /* designs on the wall before "Show all" */
const DOC_FILES = ['le-docs-core.js', 'le-docs-render.js', 'le-docs-designs.js', 'le-docs-modern.js'];
const has = (id) => id !== '$comment' && Object.prototype.hasOwnProperty.call(PAGES, id);
const ids = () => Object.keys(PAGES).filter((k) => k !== '$comment');

const cache = {};
/* One set of designs: a maker ("businesscard") or a document ("doc-invoice-US"). */
function setOf(cfg, make) {
  const key = make || 'doc-' + cfg.doc + '-' + cfg.country;
  if (cache[key]) return cache[key];
  if (make) {
    const m = L.maker(make);
    return (cache[key] = Object.assign(m, { key, make }));
  }
  const all = L.documents().designs(cfg.doc, cfg.country);
  return (cache[key] = { key, doc: cfg.doc, country: cfg.country, styles: all, ratio: cfg.country === 'US' ? 612 / 792 : 595.28 / 841.89, twoSided: false });
}
/* How many of a set's designs a page shows. Two pages may share a set: the pictures cover the larger choice. */
function shown(cfg, set) {
  if (!cfg.pick || set.styles.length <= cfg.pick) return set.styles;
  return (cfg.doc ? set.styles.filter((s) => s.group !== 'Seasonal') : set.styles).slice(0, cfg.pick);
}
let docSrc = '';
function srcOf(set) {
  if (set.make) {
    return makerSrcHash(ROOT, set.make, set.deps);
  }
  if (!docSrc) { const h = crypto.createHash('sha1'); DOC_FILES.slice(1).forEach((f) => h.update(fs.readFileSync(path.join(ROOT, 'assets/js', f), 'utf8').replace(/\r\n?/g, '\n'))); docSrc = h.digest('hex').slice(0, 8); }
  return docSrc;
}
/* Every set the pages use, for the picture script and the test. */
function sets() {
  const out = {};
  ids().forEach((id) => {
    const cfg = PAGES[id];
    (cfg.make || [null]).forEach((mk) => {
      const s = setOf(cfg, mk), list = shown(cfg, s), had = out[s.key];
      if (!had || had.styles.length < list.length) out[s.key] = { make: s.make, doc: s.doc, country: s.country, size: s.size, ratio: s.ratio, twoSided: s.twoSided, styles: list, src: srcOf(s) };
    });
  });
  return out;
}

let index = null;
function pics() {
  if (!index) { const f = path.join(ROOT, PICS, 'index.json'); index = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; }
  return index;
}
const there = (rel) => fs.existsSync(path.join(ROOT, rel));
/* A design's picture: the page's own, else (a design added since they were drawn) the wizard's small one. */
function picOf(set, style, side) {
  const own = PICS + set.key + '/' + style + (side ? '-back' : '') + '.webp', p = pics()[set.key];
  if (p && there(own)) return own + '?v=' + p.v;
  if (side) return null;
  const s = set.small && set.small(style);
  return s && there(s.src) ? s.src + '?v=' + s.v : null;
}
function box(set) {
  const p = pics()[set.key];
  if (p && p.w) return [p.w, p.h];
  return set.ratio >= 1 ? [440, Math.round(440 / set.ratio)] : [360, Math.round(360 / set.ratio)];
}
const shape = (r) => (r > 2 ? 'wide' : r > 1.15 ? 'land' : r > 0.86 ? 'square' : r > 0.5 ? 'tall' : 'strip');

function linkOf(cfg, set, style) {
  if (set.make) return 'studio/?make=' + set.make + (cfg.extra || '') + '&style=' + style;
  return 'pdf-studio/?panel=documents&kind=' + set.doc + (cfg.fixed ? '&country=' + set.country : '') + '&design=' + style;
}
/* "38 styles" in the page's own words follows the maker's real count, so adding designs never leaves an old number. */
function withCounts(e) {
  const cfg = PAGES[e.id];
  if (cfg.make && cfg.make.length > 1) return e;
  const n = setOf(cfg, cfg.make && cfg.make[0]).styles.length;
  const fix = (s) => typeof s === 'string' ? s.replace(/\b\d+ (styles|looks|designs)\b/g, n + ' $1') : s;
  return Object.assign({}, e, { does: e.does.map(fix), summary: fix(e.summary), description: fix(e.description) });
}

/* The wall's designs, in order, and what its chips show. */
function wallOf(cfg) {
  const items = [], many = cfg.make && cfg.make.length > 1;
  (cfg.make || [null]).forEach((mk) => {
    const set = setOf(cfg, mk);
    shown(cfg, set).forEach((s) => { const src = picOf(set, s.id); if (src) items.push({ set, s, src, tags: many ? [set.make] : s.tags }); });
  });
  let chips;
  if (many) {
    /* one of each maker in turn, so the first rows show what the page is about */
    const by = cfg.make.map((mk) => items.filter((x) => x.set.make === mk));
    items.length = 0;
    for (let i = 0; by.some((l) => i < l.length); i++) by.forEach((l) => { if (l[i]) items.push(l[i]); });
    chips = cfg.make.map((mk) => [mk, setOf(cfg, mk).name]);
  } else {
    const all = cfg.doc ? L.documents().filters : setOf(cfg, cfg.make[0]).filters;
    chips = all.filter((c) => { const n = items.filter((x) => x.tags.includes(c[0])).length; return n >= 3 && n < items.length; });
  }
  return { items, chips, total: (cfg.make || [null]).reduce((n, mk) => n + setOf(cfg, mk).styles.length, 0) };
}

function body(K, e, more) {
  const { esc, svg, headline, plain } = K, cfg = PAGES[e.id], wall = wallOf(cfg), [one, many] = cfg.noun;
  const sets = (cfg.make || [null]).map((mk) => setOf(cfg, mk)), main = sets[0], form = shape(main.ratio), idx = pics();
  if (!wall.items.length) throw new Error(e.id + ': no pictures of its designs (run node scripts/maker-page-pics.js --only=' + main.key + ')');
  const img = (src, wh, extra) => `<img src="../${esc(src)}" width="${wh[0]}" height="${wh[1]}" alt=""${extra || ''} decoding="async">`;

  /* ---- the hero: real designs in columns (rows on a phone) that drift past each other ---- */
  const cols = form === 'tall' || form === 'strip' || form === 'square' ? 3 : 2, per = form === 'wide' ? 5 : form === 'strip' ? 5 : 4;
  const front = wall.items.slice(0, 6), rest = wall.items.slice(6), need = cols * per;
  const step = Math.max(1, Math.floor(rest.length / Math.max(1, need - front.length)));
  const pool = front.concat(rest.filter((x, i) => i % step === 0)).slice(0, need).map((x) => ({ src: x.src, wh: box(x.set) }));
  /* two-sided: some backs among the fronts */
  if (main.twoSided) wall.items.slice(0, BACKS).forEach((x, i) => { const b = picOf(x.set, x.s.id, 1); if (b && pool.length > 6) pool.splice(i * 2 + 1 + (i % 2), 0, { src: b, wh: box(x.set) }); });
  /* a maker with a few designs shows them again, so no lane runs out */
  for (let i = 0; pool.length < need; i++) pool.push(pool[i]);
  const lanes = Array.from({ length: cols }, () => []);
  pool.slice(0, need).forEach((p, i) => lanes[i % cols].push(p));
  const stage = `<div class="mp-stage" data-ph-art>
              <div class="mp-lanes" role="img" aria-label="${esc('Designs from the maker: ' + wall.items.slice(0, 5).map((x) => x.s.name).join(', ') + ' and more')}"><div class="mp-tilt">
                ${lanes.map((l, c) => `<div class="mp-lane"><div class="mp-run">${l.map((p, i) => img(p.src, p.wh, ' data-noskel' + (c === 0 && i === 0 ? ' fetchpriority="high"' : i > 1 || c > 1 ? ' loading="lazy"' : ''))).join('')}</div></div>`).join('\n                ')}
              </div></div>
              <button type="button" class="mp-pause" data-mp-pause aria-pressed="false" hidden>${svg('pause')}<span>Pause</span></button>
            </div>`;
  const hero = `<section class="pg-hero pg-ph pg-hero-feat mp-hero${plain(e.headline).length > 44 ? ' pg-ph--long' : ''}" data-shape="${form}" aria-labelledby="pg-title">
          <div class="pg-hero-grid">
            <div class="pg-hero-copy">
              <p class="k-label pg-eyebrow">${esc(e.title)}</p>
              <h1 class="k-display" id="pg-title">${headline(e.headline)}</h1>
              <p class="pg-lead">${esc(K.heroLead(e))}</p>
              <div class="k-actions hp-cta">
              ${K.launchEl(e, 'btn btn-gold btn-lg', '../', esc(e.launchLabel) + svg('arrow'))}
            </div>
              <p class="pg-ph-alt"><a class="pg-ph-link" href="#designs">${esc('Choose from ' + wall.items.length + ' ' + (many === 'looks' ? 'looks' : 'designs'))}${svg('down')}</a></p>
              ${K.PROMISE('Free, no account.')}
            </div>
            ${stage}
          </div>
        </section>`;

  /* ---- type your name ---- */
  const t = cfg.try, use = (x, cls, inner) => `<a class="${cls}" href="../${esc(linkOf(cfg, x.set, x.s.id))}" data-mp-use>${inner}</a>`;
  const tries = wall.items.slice(0, 3);
  if (t && main.max && !(t.key in main.max)) throw new Error('scripts/maker-pages.json: ' + main.make + ' has no field "' + t.key + '"');
  const data = t ? { make: main.make || '', doc: main.doc || '', country: cfg.fixed ? main.country : '', size: main.size || '', key: t.key || '', styles: wall.items.map((x) => [x.s.id, x.s.name, x.src]), link: linkOf(cfg, main, '') } : null;
  const tryHTML = t ? `<section class="pg-sec mp-try" id="try" data-shape="${form}" data-mp-try aria-labelledby="mp-try-title">
          <div class="mp-try-head">
            <h2 class="k-title pg-h2" id="mp-try-title">${esc(t.ask)}</h2>
            <p class="k-lead">${esc('Type it and the real ' + (cfg.doc ? 'document maker' : 'maker') + ' draws it here. The other details are samples.')}</p>
            <form class="mp-form" data-mp-form autocomplete="on">
              <label for="mp-name">${esc(t.label)}</label>
              <div class="mp-form-row"><input id="mp-name" class="input" type="text" maxlength="${main.max ? main.max[t.key] || 40 : 60}" autocomplete="${t.auto}" autocapitalize="words" spellcheck="false" enterkeyhint="done"><button type="submit" class="btn btn-lg">Show it</button></div>
              <p class="mp-say" role="status" data-mp-say>It stays on this device.</p>
            </form>
          </div>
          <ul class="mp-try-row" data-mp-slots>
            ${tries.map((x) => `<li class="mp-slot" data-style="${x.s.id}"><span class="mp-paper">${img(x.src, box(x.set), ' loading="lazy"')}</span>${use(x, 'btn mp-slot-use', `<span>Use <b>${esc(x.s.name)}</b></span>${svg('arrow')}`)}</li>`).join('\n            ')}
          </ul>
          ${wall.items.length > 5 ? '<div class="mp-more"><button type="button" class="btn" data-mp-next>Show 3 other designs</button></div>' : ''}
          <script type="application/json" data-mp-data>${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
        </section>` : '';

  /* ---- the wall ---- */
  const partial = wall.total > wall.items.length;
  const wallHTML = `<section class="pg-sec mp-wall" id="designs" data-shape="${form}" data-mp-wall aria-labelledby="mp-wall-title">
          <div class="mp-wall-head">
            <h2 class="k-title pg-h2" id="mp-wall-title">${esc('Pick ' + (/^[aeiou]/i.test(one) ? 'an ' : 'a ') + one + ' design')}</h2>
            <p class="k-lead">${esc((partial ? `${wall.items.length} of the ${wall.total} designs. The rest are in the maker${sets.length > 1 ? 's' : ''}. ` : '') + 'Tap one and the maker opens with it chosen. You can change your mind later.')}</p>
          </div>
          ${wall.chips.length > 1 ? `<div class="mp-chips" role="group" aria-label="Show designs that are" data-mp-chips hidden>${[['', 'All ' + wall.items.length]].concat(wall.chips).map((c, i) => `<button type="button" class="mp-chip" data-tag="${c[0]}" aria-pressed="${i ? 'false' : 'true'}">${esc(c[1])}</button>`).join('')}</div>` : ''}
          <ul class="mp-grid" id="mp-grid">
            ${wall.items.map((x) => `<li data-t="${x.tags.join(' ')}">${use(x, 'mp-card', `<span class="mp-paper"${sets.length > 1 ? ` style="--ar:${box(x.set).join('/')}"` : ''}>${img(x.src, box(x.set), ' loading="lazy"')}</span><span class="mp-cap"><b>${esc(x.s.name)}</b><span>${esc(sets.length > 1 ? x.set.name : 'Use this')}</span></span>`)}</li>`).join('\n            ')}
          </ul>
          ${wall.items.length > FIRST ? `<script>(function(){var g=document.getElementById('mp-grid');g.className+=' is-cut'})()</script>
          <div class="mp-more"><button type="button" class="btn btn-lg" data-mp-all aria-controls="mp-grid" hidden>${esc('Show all ' + wall.items.length + ' designs')}</button></div>` : ''}
          <p class="sr-only" role="status" data-mp-count></p>
        </section>`;

  /* ---- how it works, on the maker's own screens ---- */
  const shots = idx[main.key] && idx[main.key].steps, TITLES = ['Look', cfg.doc ? 'Details' : 'Words', 'Finish'];
  const how = `<section class="pg-sec mp-how" aria-labelledby="pg-flow-title">
          ${K.sectionHead('pg-flow-title', 'How it works', 'How does it work?', '')}
          <ol class="mp-steps">
            ${e.steps.map((s, i) => `<li id="pg-step-${i + 1}"><div class="mp-step-t"><h3><span class="mp-n" aria-hidden="true">${i + 1}</span>${TITLES[i]}</h3><p>${esc(s)}</p></div>${shots ? `<span class="mp-phone">${`<img src="../${PICS}${main.key}/step-${i + 1}.webp?v=${shots}" width="560" height="1091" alt="${esc(['The maker’s first screen: a preview above a row of designs to choose from', 'The second screen: the preview above the fields to fill in', 'The last screen: the finished ' + one + ' and the choices before you save'][i])}" loading="lazy" decoding="async">`}</span>` : ''}</li>`).join('\n            ')}
          </ol>
        </section>`;

  /* ---- what it holds, as a plain list ---- */
  const details = `<section class="pg-sec mp-facts" aria-labelledby="pg-does-title">
          <div class="mp-facts-head">
            <h2 class="k-title pg-h2" id="pg-does-title">${esc('What can ' + plain(e.title).replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase()) + ' do?')}</h2>
            ${e.secondary ? `<a class="pg-link" href="../${esc(e.secondary.href)}"${/\.csv$/.test(e.secondary.href) ? ' download' : ''}>${esc(e.secondary.label)}${svg('arrow')}</a>` : ''}
          </div>
          <ul class="mp-facts-list">
            ${e.does.map((d) => `<li>${esc(d)}</li>`).join('\n            ')}
          </ul>
        </section>`;
  const proof = more.proof ? `<a class="pg-link" href="../${more.proof}">Check it yourself${svg('arrow')}</a>` : '';
  const privacy = `<section class="pg-sec mp-private" aria-labelledby="pg-vault-title">
          <span class="k-icon k-icon--lg" aria-hidden="true">${svg('lock')}</span>
          <div><h2 class="k-title pg-h2" id="pg-vault-title">Do my files leave this device?</h2>
          <p><b>No.</b> ${esc(K.PRIVACY_LINE)} ${esc(e.privacy)}</p>${proof}</div>
        </section>`;

  return `        ${hero}
        ${K.answerHTML(e)}
        ${tryHTML}
        ${wallHTML}
        ${more.extra}
        ${how}
        ${details}
        ${privacy}
        ${K.faqHTML(e)}
        ${more.related}
        ${K.closeHTML(e, null, e.tagline + '. It opens in this browser and keeps your files on this device.')}`;
}

module.exports = { has, ids, sets, body, withCounts, wallOf, linkOf, PAGES, PICS, BACKS };
