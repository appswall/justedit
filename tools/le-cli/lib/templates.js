'use strict';
/* The ready-made templates (assets/data/templates/gallery) for agents: found offline, filled with the caller's words and
   photos, and written as a design file. The search and the filling are assets/js/le-template-fill.js, the code agent mode
   uses in the studio. In the npm package the gallery is fetched on demand: a missing file is fetched, or answers
   'asset-missing' with the command that brings it. */
const fs = require('fs');
const path = require('path');
const { LEError } = require('./files');
const site = require('./static-server').siteRoot();
const kit = require(path.join(site, 'assets', 'js', 'le-template-fill.js'));

const DIR = 'assets/data/templates/gallery/';
let index = null;
const docs = new Map();

async function readJson(rel) {
  let file = path.join(site, rel);
  if (!fs.existsSync(file)) {
    const A = require('./assets').get(site);
    if (!A.storePath(rel)) {
      const bad = (await A.ensure([rel])).find((x) => !x.ok);
      if (bad) throw new LEError('asset-missing', 'The template file ' + rel + ' is not on this computer yet. Fetch it (with a network connection) with: justedit assets pull ' + rel, { path: rel, reason: bad.code });
    }
    file = A.storePath(rel);
    if (!file) throw new LEError('asset-missing', 'The template file ' + rel + ' could not be read. Fetch it again with: justedit assets pull ' + rel, { path: rel });
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
async function load() { return index || (index = await readJson(DIR + 'index.json')); }
async function design(id) {
  const ix = await load();
  const key = String(id || '').trim().toLowerCase();
  if (!kit.ID.test(key) || !ix.templates.some((t) => t.id === key)) {
    const near = kit.search(ix, key.replace(/-/g, ' '), {}).slice(0, 3).map((t) => '"' + t.id + '"');
    throw new LEError('not-found', 'There is no template "' + kit.line(id, 60) + '".' + (near.length ? ' Did you mean ' + near.join(', ') + '?' : '') + ' Search with: justedit catalog templates <words> (MCP: catalog_search kind "templates").');
  }
  if (!docs.has(key)) docs.set(key, await readJson(DIR + 't/' + key + '.json'));
  return { id: key, doc: docs.get(key), meta: ix.templates.find((t) => t.id === key) };
}

/* search(query, { size, cat, limit, offset }) → one line a template; an exact id, or a list of up to 4, also gives its
   words ("texts": id, what it is for, the sample, about how many letters fit) and its photos. */
async function search(query, o) {
  o = o || {};
  const ix = await load();
  const bad = kit.filterError(ix, o);
  if (bad) throw new LEError('invalid', bad.message, { errors: [bad] });
  const hits = kit.search(ix, query, o), elsewhere = kit.hiddenBySize(ix, query, o, hits);
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 20)), off = Math.max(0, Number(o.offset) || 0);
  const items = hits.slice(off, off + limit).map((t) => kit.brief(ix, t));
  const one = hits.length === 1 && hits[0].id === String(query || '').trim().toLowerCase();
  if (one || items.length <= 4) for (const t of items) { const s = kit.slots((await design(t.id)).doc); t.texts = s.texts; t.photos = s.photos; }
  const out = { ok: true, total: hits.length, offset: off || undefined, partial: hits.partial || undefined, items, next: off + limit < hits.length ? off + limit : undefined };
  if (elsewhere) out.elsewhere = elsewhere.trim();
  out.hint = elsewhere + (!hits.length ? 'No template matches. Kinds ("cat"): ' + ix.categories.map((c) => c.id).join(', ') + '. Sizes: ' + ix.sizes.map((s) => s.id).join(', ') + '.'
    : (hits.partial ? 'No template has every word; the closest come first. ' : '') + 'Use one: design_new { "path", "template": "<id>", "texts": { "<text id>": "your words" }, "photos": { "<photo id>": "stock:<id>" } } (justedit new <file> --template <id> --set <text id>="…").' + (one || items.length <= 4 ? '' : ' The words and photos of one: "query": "<id>".'));
  return out;
}

/* A photo the caller names by a path (relative to the working folder) → the path the design stores, relative to itself.
   One that lies outside the design's folder is copied to assets/ next to it. copies: written only once all is well. */
function photoRef(p, designAbs, sandbox, copies) {
  if (/^(stock:|data:image\/)/i.test(p)) return p;
  const dir = path.dirname(designAbs);
  const abs = sandbox.input(p, 'the photo');
  let st = null;
  try { st = fs.statSync(abs); } catch (e) { st = null; }
  if (!st || !st.isFile()) throw new LEError('not-found', 'There is no photo at "' + p + '".');
  const rel = path.relative(dir, abs);
  if (!/^\.\.([\\/]|$)/.test(rel) && !path.isAbsolute(rel)) return rel.split(path.sep).join('/');
  const ext = path.extname(abs), stem = path.basename(abs, ext).replace(/[^\w.-]+/g, '-') || 'photo';
  const data = fs.readFileSync(abs);
  for (let n = 1; ; n++) {
    const to = 'assets/' + stem + (n > 1 ? '-' + n : '') + ext, at = sandbox.file(path.join(dir, to), 'the photo copy');
    const have = fs.existsSync(at) ? fs.readFileSync(at) : null;
    if (have && !have.equals(data)) continue;
    if (!have) copies.push({ at, data });
    return to;
  }
}

/* filled(id, { texts, photos }, designAbs, sandbox, base) → { doc, report, meta }: the template with the caller's words and
   photos, stock pictures still named "stock:…". Every mistake at once, each with its path under base. */
async function filled(id, o, designAbs, sandbox, base) {
  const t = await design(id);
  const p = kit.plan(t.doc, o.texts, o.photos);
  const copies = [];
  for (const k of Object.keys(p.photos)) {
    try {
      p.photos[k] = photoRef(p.photos[k], designAbs, sandbox, copies);
      if (/^stock:/i.test(p.photos[k]) && !require('./photos').byRef(p.photos[k])) throw new LEError('not-found', 'There is no stock photo "' + p.photos[k] + '". Find one with: justedit catalog photos <words> (MCP: catalog_search kind "photos").');
    } catch (e) { p.errors.push({ path: '/photos/' + k, code: e.code, message: e.message }); }
  }
  if (p.errors.length) {
    const errors = p.errors.map((e) => Object.assign({}, e, { path: (base || '') + e.path }));
    throw new LEError('invalid', errors[0].path + ': ' + errors[0].message + (errors.length > 1 ? ' (and ' + (errors.length - 1) + ' more: see "errors")' : ''), { errors });
  }
  return { doc: kit.fill(t.doc, p, 'template.' + t.id), report: kit.report(t.doc, p), meta: t.meta, copies };
}
function copy(list) { list.forEach((c) => { fs.mkdirSync(path.dirname(c.at), { recursive: true }); if (!fs.existsSync(c.at)) fs.writeFileSync(c.at, c.data); }); }

/* The operation template.use, written out as the operations the engine has: the whole page, or a new one.
   → { ops, reports: { index: report }, copies } */
async function expandOps(ops, designAbs, sandbox, text) {
  const reports = {}, copies = [];
  const list = Array.isArray(ops) ? ops : [ops];
  if (!list.some((x) => x && typeof x === 'object' && /^template(\.use)?$/.test(String(x.op)))) return { ops, reports, copies };
  const out = [];
  /* In a file an id names one layer in the whole design: a template's layers step aside (title → title.2). */
  let pages = [];
  try { pages = JSON.parse(text).pages.map((p) => ({ id: p.id, ids: (p.layers || []).map((l) => l && l.id) })); } catch (e) { pages = []; }
  for (let i = 0; i < list.length; i++) {
    const op = list[i];
    if (!op || typeof op !== 'object' || !/^template(\.use)?$/.test(String(op.op))) { out.push(op); continue; }
    const f = await filled(op.template || op.id, { texts: op.texts, photos: op.photos != null ? op.photos : op.images }, designAbs, sandbox, '/ops/' + i);
    const pg = f.doc.pages[0], rep = reports[i] = f.report;
    const at = op.newPage ? -1 : op.page == null || op.page === 'current' ? 0 : typeof op.page === 'number' || /^\d+$/.test(op.page) ? Number(op.page) : pages.findIndex((p) => p.id === op.page);
    const others = pages.filter((p, n) => n !== at), taken = new Set([].concat(...others.map((p) => p.ids))), to = {};
    pg.layers.forEach((l) => { let id = l.id, n = 1; while (taken.has(id)) id = l.id + '.' + (++n); if (id !== l.id) { to[l.id] = id; l.id = id; } });
    rep.filled = rep.filled.map((id) => to[id] || id); rep.photosLeft = rep.photosLeft.map((id) => to[id] || id); rep.notFilled.forEach((t) => { t.id = to[t.id] || t.id; });
    const old = pages[at] && pages[at].id;
    /* A page that a link leads to keeps its id. */
    pg.id = old && String(text).includes('"#page-' + old + '"') ? old : kit.pageId(f.meta.id, others.map((p) => p.id));
    const mine = { id: pg.id, ids: pg.layers.map((l) => l.id) };
    if (at >= 0 && pages[at]) pages[at] = mine; else pages.push(mine);
    copies.push(...f.copies);
    out.push(op.newPage ? { op: 'page.add', page: pg }
      : { op: 'replace', page: op.page == null || op.page === 'current' ? 0 : op.page, design: f.doc });
  }
  return { ops: out, reports, copies };
}

/* The same operations with the photo paths of template.use made whole (a shared server has another working folder). */
function wholePaths(ops, abs) {
  const one = (op) => {
    if (!op || typeof op !== 'object' || !/^template(\.use)?$/.test(String(op.op))) return op;
    const from = op.photos != null ? op.photos : op.images;
    if (!from || typeof from !== 'object' || Array.isArray(from)) return op;
    const photos = {};
    for (const k of Object.keys(from)) photos[k] = typeof from[k] === 'string' && from[k].trim() && !/^(stock:|data:)/i.test(from[k]) ? abs(from[k]) : from[k];
    const o = Object.assign({}, op, { photos }); delete o.images; return o;
  };
  return Array.isArray(ops) ? ops.map(one) : one(ops);
}

module.exports = { wholePaths, search, design, filled, expandOps, copy, kit };
