/* Ready-made templates for agents: search the gallery's list, name a design's words and photos, put other words in, and
   find the sample words that are left. Pure functions with no page and no network, shared by agent mode
   (le-agent.js: template.use, catalog("templates"), check) and Node (tools/le-cli/lib/templates.js).

   A page made from a template keeps its origin in its page id: "template.<id>" (then "template.<id>.2", …). check()
   compares such a page with the template, so sample names, prices, dates and numbers are found later too. */
(function (root) {
  'use strict';
  var ID = /^[a-z0-9][a-z0-9-]{0,40}$/, PAGE = /^template\.([a-z0-9][a-z0-9-]{0,40}?)(?:\.\d{1,3})?$/;
  var SIZE_WORDS = { 'instagram-post': 'ig-post', 'instagram-portrait': 'ig-portrait', 'instagram-story': 'story', 'story-reel': 'story', reel: 'story', square: 'ig-post', portrait: 'ig-portrait',
    'facebook-post': 'fb-post', 'facebook-cover': 'fb-cover', 'youtube-thumbnail': 'yt-thumb', 'linkedin-post': 'li-post', 'pinterest-pin': 'pin', flyer: 'a5', poster: 'a3', invitation: 'invite' };
  function line(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function words(s) { return String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean); }

  /* search(index, query, { size, cat }) → the templates that match, best first. An exact id answers that one. */
  function search(index, query, o) {
    o = o || {};
    var q = String(query || '').trim().toLowerCase(), list = (index && index.templates) || [], sizes = {}, cats = {};
    ((index && index.sizes) || []).forEach(function (s) { sizes[s.id] = s; });
    ((index && (index.categories || index.cats)) || []).forEach(function (c) { cats[c.id] = c.name; });
    var one = list.filter(function (t) { return t.id === q; });
    if (one.length) return one;
    var size = String(o.size || '').trim().toLowerCase(), wh = /^(\d+)\s*[x×]\s*(\d+)$/.exec(size), cat = String(o.cat || '').trim().toLowerCase();
    size = own(SIZE_WORDS, size) ? SIZE_WORDS[size] : size;
    var want = words(q).filter(function (w) { return ['a', 'an', 'the', 'for', 'of', 'and', 'with', 'my', 'template', 'templates'].indexOf(w) < 0; });
    var hits = [];
    list.forEach(function (t, n) {
      var z = sizes[t.size] || {};
      if (size && !(wh ? z.w === +wh[1] && z.h === +wh[2] : t.size === size)) return;
      if (cat && (t.cats || []).indexOf(cat) < 0) return;
      var name = words(t.name + ' ' + String(t.id).replace(/^[a-z]{2,3}-/, '')), tags = words((t.tags || []).join(' ')), other = words((t.cats || []).map(function (c) { return c + ' ' + (cats[c] || ''); }).join(' ') + ' ' + t.style + ' ' + t.size + ' ' + (z.name || '') + ' ' + (z.group || '') + ' ' + (t.brand || ''));
      var got = 0, score = 0;
      want.forEach(function (w) {
        var part = function (l) { return w.length > 2 && l.some(function (x) { return x.indexOf(w) === 0 || (x.length > 3 && w.indexOf(x) === 0); }); };
        var s = name.indexOf(w) >= 0 ? 6 : tags.indexOf(w) >= 0 ? 5 : other.indexOf(w) >= 0 ? 3 : part(name) || part(tags) ? 2 : part(other) ? 1 : 0;
        if (s) got++;
        score += s;
      });
      if (!want.length || got) hits.push({ t: t, n: n, got: got, s: score + (t.feat ? 0.5 : 0) });
    });
    hits.sort(function (a, b) { return b.got - a.got || b.s - a.s || a.n - b.n; });
    /* Every word first; the ones with only some of them when nothing has them all. */
    var full = hits.filter(function (h) { return h.got === want.length; }), out = full.length ? full : hits;
    out = out.map(function (h) { return h.t; });
    if (!full.length && want.length && out.length) out.partial = true;
    return out;
  }
  /* A size or kind that does not exist → what is wrong and what there is; '' when all is well. */
  function filterError(index, o) {
    var size = String((o && o.size) || '').trim().toLowerCase(), cat = String((o && o.cat) || '').trim().toLowerCase(), cats = (index.categories || index.cats || []).map(function (c) { return c.id; }), ids = index.sizes.map(function (s) { return s.id; });
    if (own(SIZE_WORDS, size)) size = SIZE_WORDS[size];
    if (size && ids.indexOf(size) < 0 && !/^\d+\s*[x×]\s*\d+$/.test(size)) return { path: '/size', message: 'There is no template size "' + line(size, 40) + '". Sizes: ' + ids.join(', ') + ', or "1080x1920".' };
    if (cat && cats.indexOf(cat) < 0) return { path: '/cat', message: 'There is no kind of template "' + line(cat, 40) + '". Kinds: ' + cats.join(', ') + '.' };
    return null;
  }
  /* What "size" leaves out: a sentence when the same words have better or more matches in other sizes. */
  function hiddenBySize(index, query, o, hits) {
    if (!o || !o.size) return '';
    var all = search(index, query, { cat: o.cat }), n = {};
    if (all.length <= hits.length || (all.partial && !hits.partial)) return '';
    all.forEach(function (t) { if (hits.indexOf(t) < 0) n[t.size] = (n[t.size] || 0) + 1; });
    var by = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }), sum = by.reduce(function (t, k) { return t + n[k]; }, 0);
    return sum ? sum + (sum === 1 ? ' template matches' : ' templates match') + ' in other sizes (' + by.slice(0, 5).map(function (k) { return k + ' ' + n[k]; }).join(', ') + (by.length > 5 ? ', …' : '') + '): leave out the size to see them; page.resize or page.sizes adapts a design. ' : '';
  }
  function sizeOf(index, id) { return ((index && index.sizes) || []).filter(function (s) { return s.id === id; })[0] || null; }
  /* One line of a list. */
  function brief(index, t) {
    var z = sizeOf(index, t.size) || {};
    return { id: t.id, name: line(t.name, 60), size: t.size, px: z.w ? z.w + 'x' + z.h : undefined, style: t.style, tags: (t.tags || []).slice(0, 5).join(', ') };
  }

  /* What a text layer is for, from its id and name. '' when that is not clear. */
  var ROLES = [
    ['brand', /^(brand|logo|company|shop|business|issuer|org)$/], ['headline', /^(headline|head|title|h1|heading|script-headline)$/], ['price', /^(price|amount|from|fee)$/],
    ['offer', /^(offer|discount|deal|percent|off)$/], ['date', /^(date|when|day|time|dates|hours)$/], ['place', /^(where|place|venue|address|location|cities)$/],
    ['phone', /^(phone|tel|call|whatsapp)$/], ['web', /^(url|web|website|web-address|link|handle|site)$/], ['contact', /^(contact|contacts|rsvp|email)$/],
    ['button', /^(cta|button|button-label|btn|cta-text)$/], ['body', /^(body|sub|intro|message|text|copy|subtitle|deck)$/], ['small', /^(label|eyebrow|kicker|kick|foot|footer|note|caption|fine-print)$/], ['name', /^(name|names|recipient|who)$/]
  ];
  function roleOf(l) {
    var keys = [String(l.id || ''), String(l.name || '')].map(function (s) { return s.toLowerCase().trim().replace(/\s+/g, '-'); });
    for (var k = 0; k < keys.length; k++) for (var i = 0; i < ROLES.length; i++) if (ROLES[i][1].test(keys[k])) return ROLES[i][0];
    return '';
  }
  /* How many letters fit before the words have to shrink. A guess: half an em a letter. */
  function room(l) {
    var size = Number(l.size) || 32, per = size * (l.uppercase ? 0.62 : 0.52) + (Number(l.letterSpacing) || 0);
    var n = Math.floor((Number(l.w) || 0) / Math.max(1, per)) * Math.max(1, Math.floor((Number(l.h) || size) / (size * (Number(l.lineHeight) || 1.2)) + 0.2));
    return Math.max(n, String(l.text || '').length);
  }
  /* slots(design) → { texts: [{ id, role?, text, room }], photos: [{ id, w, h }] } */
  function slots(design) {
    var pg = (design && design.pages && design.pages[0]) || {}, out = { texts: [], photos: [] };
    (pg.layers || []).forEach(function (l) {
      if (l.type === 'text' && l.text) { var r = roleOf(l), t = { id: l.id, text: String(l.text), room: room(l) }; if (r) t.role = r; out.texts.push(t); }
      else if (l.type === 'image') out.photos.push({ id: l.id, w: Math.round(l.w), h: Math.round(l.h) });
    });
    return out;
  }

  /* plan(design, texts, photos) → { texts: { layerId: words }, photos: { layerId: src }, errors: [{ path, message }] }.
     A key is a layer id, or a role that only one layer has. Every mistake at once. */
  function plan(design, texts, photos) {
    var s = slots(design), out = { texts: {}, photos: {}, errors: [] };
    function hit(list, key) {
      var a = list.filter(function (x) { return x.id === key; });
      if (a.length) return a[0];
      a = list.filter(function (x) { return x.role && x.role === String(key).toLowerCase(); });
      return a.length === 1 ? a[0] : null;
    }
    function names(list) { return list.map(function (x) { return x.id + (x.role && x.role !== x.id ? ' (' + x.role + ')' : ''); }).join(', '); }
    function each(kind, given, list, what) {
      if (given == null) return;
      if (typeof given !== 'object' || Array.isArray(given)) { out.errors.push({ path: '/' + kind, message: '"' + kind + '" is an object: { "' + (list[0] ? list[0].id : 'layer id') + '": ' + (kind === 'texts' ? '"your words"' : '"photo.jpg" or "stock:<id>"') + ' }.' }); return; }
      Object.keys(given).forEach(function (k) {
        var h = hit(list, k), v = given[k];
        if (!h) { out.errors.push({ path: '/' + kind + '/' + k, message: 'This template has no ' + what + ' "' + line(k, 40) + '".' + (list.length ? ' It has: ' + names(list) + '.' : ' It has none.') }); return; }
        if (kind === 'texts' ? typeof v !== 'string' && typeof v !== 'number' : typeof v !== 'string' || !v.trim()) { out.errors.push({ path: '/' + kind + '/' + k, message: kind === 'texts' ? 'The words for "' + line(k, 40) + '" must be text ("" takes the layer away).' : 'A photo is a file path or "stock:<id>".' }); return; }
        if (own(out[kind], h.id)) { out.errors.push({ path: '/' + kind + '/' + k, message: '"' + line(k, 40) + '" is the layer "' + h.id + '", which has words already.' }); return; }
        out[kind][h.id] = String(v);
      });
    }
    each('texts', texts, s.texts, 'words layer');
    each('photos', photos, s.photos, 'photo');
    return out;
  }
  /* report(design, planned) → what was put in and what still reads as the template wrote it. */
  function report(design, p) {
    var s = slots(design), o = { filled: Object.keys(p.texts).concat(Object.keys(p.photos)), notFilled: [] };
    s.texts.forEach(function (t) { if (!own(p.texts, t.id) && /\p{L}|\d{3}/u.test(t.text)) o.notFilled.push({ id: t.id, role: t.role, text: line(t.text, 80), detail: isDetail(t) || undefined }); });
    o.photosLeft = s.photos.map(function (x) { return x.id; }).filter(function (id) { return !own(p.photos, id); });
    return o;
  }
  /* Words that state a fact about somebody else: a business, a price, a date, a number, an address, a person (who signed,
     who said it). A year on its own is not one. */
  function isDetail(t) {
    if (/^\s*(19|20)\d\d\s*$/.test(t.text)) return false;
    return /(^|[-_])(names?|author|hosts?|guests?|speakers?|reviewer|signature|sig)([-_]?\d+)*$/i.test(t.id) || /^(brand|price|date|place|phone|web|contact|name)$/.test(t.role || '') || /[$€£₹]|%|@|\bwww\.|\.(com|co|in|org|net|io|shop|uk)\b|\bfree\b|\d[\d\s:./-]{1,}/i.test(t.text);
  }

  /* fill(design, planned, pageId) → a copy with the words and photos in place. */
  function fill(design, p, pageId) {
    var d = JSON.parse(JSON.stringify(design)), pg = d.pages[0];
    if (pageId) pg.id = pageId;
    /* "" takes the words away, and with them the rule drawn for them (the line under a signature is "<id>-line") */
    function gone(id) { return own(p.texts, id) && !p.texts[id].trim(); }
    pg.layers = pg.layers.filter(function (l) { return l.type === 'text' ? !gone(l.id) : !gone(String(l.id).replace(/-line$/, '')) || !/-line$/.test(l.id); });
    pg.layers.forEach(function (l) {
      if (l.type === 'text' && own(p.texts, l.id)) { l.text = p.texts[l.id]; delete l._w; delete l._h; }
      if (l.type === 'image' && own(p.photos, l.id)) { l.src = p.photos[l.id]; delete l.crop; delete l.adjust; }
    });
    return d;
  }
  /* A page id for a new page from template id that no other page has. */
  function pageId(id, taken) {
    var base = 'template.' + id, n = 1, k = base;
    while ((taken || []).indexOf(k) >= 0 && n < 999) k = base + '.' + (++n);
    return k;
  }
  function idOfPage(pid) { var m = PAGE.exec(String(pid || '')); return m ? m[1] : null; }
  /* left(design, page) → the page's text layers that still state the template's facts, and (kind "overflow") the ones with
     so many words that they shrank to well under the size the template gave them. */
  function left(design, page) {
    var was = {}, all = {}, out = [], from = design.pages[0];
    var k = Math.min(page.width / from.width, page.height / from.height) || 1;
    from.layers.forEach(function (l) { if (l.type === 'text') all[l.id] = l; });
    slots(design).texts.forEach(function (t) { if (isDetail(t) && /\p{L}|\d{3}|\d\D\d/u.test(t.text)) was[t.id] = t; });
    (page.layers || []).forEach(function (l, i) {
      var id = own(was, l.id) ? l.id : String(l.id || '').replace(/\.\d+$/, '');
      if (l.type === 'text' && l.visible !== false && own(was, id) && String(l.text).trim() === was[id].text.trim()) out.push({ index: i, layer: l.id, text: line(l.text, 80) });
      else if (l.type === 'text' && own(all, id) && all[id].fit === 'shrink' && l.text !== all[id].text && Number(l.size) < all[id].size * k * 0.55) out.push({ index: i, layer: l.id, text: line(l.text, 80), kind: 'overflow', size: Math.round(l.size), was: Math.round(all[id].size * k), room: room(all[id]) });
    });
    return out;
  }

  var api = { ID: ID, search: search, filterError: filterError, hiddenBySize: hiddenBySize, brief: brief, sizeOf: sizeOf, slots: slots, plan: plan, report: report, fill: fill, pageId: pageId, idOfPage: idOfPage, left: left, line: line };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) { root.LE = root.LE || {}; root.LE.templateFill = api; }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
