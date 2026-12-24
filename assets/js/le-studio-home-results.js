/* JustEdit: the studio home's results page (docs/research/UI-REDESIGN-SPEC-2026-11.md §9.1). le-studio-home.js draws the frame
   (field, heading, chips row) and keeps the address; this file finds, groups and draws the results. Loaded through the loader
   map (le-studio-lazy.js, module "homeresults") by the first search that is opened as a page. */
(function () {
  'use strict';
  var LE = window.LE, H = LE && LE.home, K = H && H._kit, P = window.LEStudioPanels;
  if (!K || H._results) return;
  var ST = K.ST, esc = K.esc, h = K.h, ic = K.ic, need = K.need, alive = K.alive, nameKey = K.nameKey,
    searchGroups = K.searchGroups, designCards = K.designCards, tplCard = K.tplCard, openResults = K.openResults, d = document;
  var SR_CHIPS = [['all', 'All'], ['designs', 'Your designs'], ['templates', 'Templates'], ['tools', 'Tools'], ['makers', 'Quick makers'], ['photos', 'Photos'], ['vectors', 'Vectors and icons'], ['fonts', 'Fonts'], ['help', 'Help']];
  var SR_TITLE = { designs: 'Your designs', templates: 'Templates', makers: 'Quick makers', tools: 'Tools and apps', photos: 'Photos', vectors: 'Vectors and icons', fonts: 'Fonts', help: 'Help guides' };
  var SR_FEW = { designs: 6, templates: 6, makers: 6, tools: 6, photos: 6, vectors: 12, fonts: 4, help: 4 };
  var SR_MANY = { designs: 200, templates: 60, makers: 60, tools: 60, photos: 60, vectors: 72, fonts: 24, help: 30 };
  var SR_IDEAS = ['Instagram post', 'Birthday invitation', 'Invoice', 'Remove background', 'Poster', 'Menu'];
  function srChip(id, focus) {
    ST.schip = id;
    srPaint();
    var m = ST.host.querySelector('.sh-main'), sr = ST.host.querySelector('.sh-sr-chips');
    if (m && sr && sr.getBoundingClientRect().top < 0) sr.scrollIntoView({ block: 'start' });
    var on = ST.host.querySelector('.sh-sr-chips [aria-pressed="true"]');
    if (on) { if (on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (focus) on.focus(); }
  }
  var srT = 0;
  function srSoon() { if (srT) return; srT = setTimeout(function () { srT = 0; if (ST.view === 'search' && alive()) srPaint(); }, 60); }
  /* A fresh search: the quick search's groups start loading, the home's own index answers at once. */
  function srRun() {
    var c = ST.c, q = ST.sq;
    var R = ST.sr = { q: q, pal: null, acts: {}, sig: {} };
    if (!ST.tplIx) need('templates').then(function () { return LE.templates.index(); }).then(function (ix) { ST.tplIx = ix; srSoon(); }, function () {});
    var IT = window.IT;
    var load = window.LEStudioSearch ? Promise.resolve(window.LEStudioSearch) : IT && IT.studioSearch ? IT.studioSearch() : Promise.reject(new Error('no search'));
    R.pal = { loading: true };
    load.then(function (S) {
      if (ST.sr !== R) return;
      if (!S.query) throw new Error('no query');
      var groups = S.query(q, { kinds: ['tools', 'templates', 'photos', 'vectors', 'fonts', 'help'] });
      R.pal = {};
      Object.keys(groups).forEach(function (k) {
        R.pal[k] = null;
        groups[k].then(function (list) { if (ST.sr === R) { R.pal[k] = list || []; srSoon(); } }, function () { if (ST.sr === R) { R.pal[k] = []; srSoon(); } });
      });
      R.online = S.online;
      srSoon();
    }).catch(function () { if (ST.sr === R) { R.pal = { failed: true }; srSoon(); } });
    var body = ST.host.querySelector('.sh-sr-body');
    if (body) body.innerHTML = '';
    srPaint();
  }
  /* Every group's results now: { items, state: 'loading' | 'done' } (items null while loading). */
  function srGroups() {
    var c = ST.c, R = ST.sr, q = R.q, sg = searchGroups(c, q), ix = ST.idx || {}, got = ix.got || {}, pal = R.pal || {};
    var hits = {};
    sg.groups.forEach(function (g) { hits[g.k] = g.hits.map(function (x) { return x[1]; }); });
    var palDone = function (k) { return pal.failed ? [] : pal.loading || pal[k] == null ? null : pal[k]; };
    var G = {};
    G.designs = { items: (hits.design || []).filter(function (it) { return it.card; }).map(function (it) { var p = it.card; if (p.kind !== 'pdf') p.kind = 'design'; return p; }), done: !!got.design };
    /* Templates: the quick search's ranking (typos and synonyms), the home's own when it is not there. */
    var pt = palDone('templates');
    if (pal.failed) G.templates = { items: (hits.template || []).map(function (it) { return it.tpl; }), done: !!got.template };
    else G.templates = { items: pt ? pt.map(function (x) { return x.id; }) : null, done: !!pt };
    if (G.templates.items && G.templates.items.length && typeof G.templates.items[0] === 'string') {
      var byId = srTplById();
      G.templates.items = byId ? G.templates.items.map(function (id) { return byId[id]; }).filter(Boolean) : null;
      if (!byId) G.templates.done = false;
    }
    G.makers = { items: hits.maker || [], done: !!got.maker };
    /* Tools and apps: jobs and sizes the home can start, then the studio's tools and apps, then tool pages elsewhere on the site. */
    var seen = {}, tools = [];
    /* A quick maker is listed once, under Quick makers. */
    G.makers.items.forEach(function (it) { seen[nameKey(it.t)] = 1; });
    (pal.pins || []).forEach(function (p) { seen[nameKey(p.name.replace(/^Open /, ''))] = 1; });   /* shown above every group */
    var add = function (row) { var k = nameKey(row.name); if (!k || seen[k]) return; seen[k] = 1; tools.push(row); };
    if (sg.create) add({ name: sg.create.t, desc: sg.create.sub, icon: 'size', run: sg.create.run });
    /* Jobs and sizes that match every word lead; one that matches only some of them follows the studio's own tools. */
    var whole = function (it) { return it.n >= sg.ws.length; };
    var job = function (it) { add({ name: it.t, desc: it.sub, icon: 'job', run: it.run }); }, size = function (it) { add({ name: it.t, desc: 'New design · ' + it.sub, icon: 'size', run: it.run }); };
    (hits.job || []).filter(whole).forEach(job);
    (hits.size || []).filter(whole).forEach(size);
    var ptools = palDone('tools');
    (ptools || []).forEach(function (e) { if (!e.maker) add({ name: e.name, desc: e.desc, icon: e.icon === 'app' ? 'app' : 'tool', run: e.run }); });
    (hits.job || []).forEach(job);
    (hits.size || []).forEach(size);
    (hits.tool || []).forEach(function (it) { add({ name: it.t, desc: it.sub, icon: 'out', page: true, run: it.run }); });
    G.tools = { items: tools, done: !!got.tool && !!ptools };
    ['photos', 'vectors', 'fonts', 'help'].forEach(function (k) { var v = palDone(k); G[k] = { items: v, done: !!v }; });
    return G;
  }
  function srTplById() {
    var ix = ST.tplIx;
    if (!ix) return null;
    if (!ix.__byTpl) { ix.__byTpl = {}; ix.templates.forEach(function (t) { ix.__byTpl[t.id] = t; }); }
    return ix.__byTpl;
  }
  /* The order of the groups on All: Tools first when a tool or job is named by the words ("remove background"), or its
     name starts with them ("invoice": Invoice or quote). */
  function srOrder(G) {
    var q = nameKey(ST.sr.q), lead = (G.tools.items || []).slice(0, 3).some(function (t) { var n = nameKey(t.name); return n === q || (q.length >= 4 && n.indexOf(q) === 0); });
    var o = ['designs', 'templates', 'makers', 'tools', 'photos', 'vectors', 'fonts', 'help'];
    if (lead) o = ['designs', 'tools', 'templates', 'makers', 'photos', 'vectors', 'fonts', 'help'];
    return o;
  }
  function srPaint() {
    var host = ST.host, R = ST.sr;
    if (!host || !R) return;
    var body = host.querySelector('.sh-sr-body'), chipsEl = host.querySelector('.sh-sr-chips .sh-chips'), out = host.querySelector('.sh-sr-n');
    if (!body) return;
    var G = srGroups(), chip = ST.schip || 'all', order = srOrder(G);
    var count = function (k) { return G[k].items ? G[k].items.length : 0; };
    var allDone = order.every(function (k) { return G[k].done; });
    var total = order.reduce(function (n, k) { return n + count(k); }, 0);
    /* Chips: a count once known; Your designs only when a design matches; a chip with nothing in it steps aside once done. */
    chipsEl.innerHTML = SR_CHIPS.filter(function (x) {
      var k = x[0];
      if (k === 'all' || k === chip) return true;
      if (k === 'designs') return count('designs') > 0;
      return !G[k].done || count(k) > 0;
    }).map(function (x) {
      var k = x[0], n = k === 'all' ? (allDone ? total : null) : G[k].done || count(k) ? count(k) : null;
      return '<button type="button" class="sh-chip" data-chip="' + k + '" aria-pressed="' + (k === chip) + '">' + esc(x[1]) + (n != null ? ' <span class="sh-chip-n">' + n + '</span>' : '') + '</button>';
    }).join('');
    var said = !allDone && !total ? 'Searching…' : total ? total + (total === 1 ? ' result' : ' results') + (allDone ? '' : ' so far') : 'No results';
    if (out.textContent !== said) out.textContent = said;
    /* Said aloud once, when every group has answered (not for each group that joins on the way). */
    var say = host.querySelector('.sh-sr-say');
    if (say && allDone && say.textContent !== said + ' for “' + R.q + '”') say.textContent = said + ' for “' + R.q + '”';
    /* Sections are kept and only redrawn when what they show changes (pictures already loaded stay put). */
    var show = chip === 'all' ? order : [chip];
    var html = '';
    show.forEach(function (k) { if (!body.querySelector('[data-g="' + k + '"]')) html += '<section class="sh-sec sh-sr-sec" data-g="' + k + '" aria-labelledby="sh-sr-h-' + k + '" hidden></section>'; });
    if (html) body.insertAdjacentHTML('beforeend', html);
    [].forEach.call(body.querySelectorAll('[data-g]'), function (sec) {
      var k = sec.getAttribute('data-g'), on = show.indexOf(k) >= 0;
      if (!on) { sec.hidden = true; ST.sr.sig[k] = null; return; }
      body.appendChild(sec);   /* in this view's order */
      srSection(sec, k, G[k], chip === 'all');
    });
    /* A subject's own maker above every group ("gradient": Open Gradient maker). */
    var pins = chip === 'all' || chip === 'tools' ? (R.pal && R.pal.pins) || [] : [], pb = body.querySelector('.sh-sr-pins');
    if (pins.length) {
      if (!pb) { pb = d.createElement('div'); pb.className = 'sh-sr-rows sh-sr-pins'; }
      var psig = pins.map(function (p) { return p.key; }).join('|');
      if (pb.__sig !== psig) { pb.__sig = psig; pb.innerHTML = pins.map(function (p) { return '<button type="button" class="sh-sr-row sh-sr-pin" data-act-k="' + srAct(p.run) + '"><span class="sh-r-ic sh-pin-art" aria-hidden="true"></span><span class="sh-r-t"><b>' + esc(p.name) + '</b><small>' + esc(p.desc) + '</small></span></button>'; }).join(''); }
      if (body.firstChild !== pb) body.insertBefore(pb, body.firstChild);
    } else if (pb) pb.remove();
    var empty = body.querySelector('.sh-sr-empty');
    var none = allDone && !(chip === 'all' ? total : count(chip)) && !pins.length;
    if (none && !empty) body.appendChild(srEmpty());
    else if (!none && empty) empty.remove();
  }
  function srSection(sec, k, g, few) {
    var R = ST.sr, items = g.items, n = items ? items.length : 0;
    var limit = few ? SR_FEW[k] : SR_MANY[k];
    var shown = items ? items.slice(0, limit) : null;
    var sig = [ST.schip, g.done, n, shown ? shown.map(function (x) { return x.id || x.key || x.name || x.t || x.family || ''; }).join('|') : 'loading', k === 'templates' ? !!ST.tplIx : ''].join('#');
    if (R.sig[k] === sig) return;
    R.sig[k] = sig;
    if (g.done && !n) { sec.hidden = true; sec.innerHTML = ''; return; }
    sec.hidden = false;
    var more = few && n > limit ? '<button type="button" class="sh-link" data-chip-go="' + k + '">Show all ' + n + '</button>' : '';
    if (k === 'templates' && !few && n) more = '<button type="button" class="sh-link" data-gallery>Open in the Templates gallery</button>';
    if (k === 'photos' && !few && R.online) more = '<button type="button" class="sh-link" data-online>Search online photo libraries</button>';
    sec.innerHTML = '<div class="sh-sec-head"><h2 id="sh-sr-h-' + k + '">' + esc(SR_TITLE[k]) + (n ? ' <span class="sh-sr-c">' + n + '</span>' : '') + '</h2>' + more + '</div><div class="sh-sr-box"></div>';
    var box = sec.querySelector('.sh-sr-box');
    if (!shown) { box.innerHTML = srSkel(k, few); return; }
    srFill(box, k, shown);
  }
  function srSkel(k, few) {
    var n = few ? SR_FEW[k] : Math.min(12, SR_MANY[k]);
    if (k === 'tools' || k === 'makers' || k === 'help' || k === 'fonts') {
      return '<div class="sh-sr-rows" aria-busy="true">' + new Array(Math.min(n, 4) + 1).join('<span class="sh-sr-row sh-sr-sk" aria-hidden="true"><span class="sh-r-ic"></span><span class="sh-r-t"><b>&nbsp;</b><small>&nbsp;</small></span></span>') + '</div>';
    }
    if (k === 'templates' || k === 'designs') return '<div class="sh-grid sh-sr-grid" aria-busy="true">' + (k === 'templates' ? new Array(n + 1).join('<span class="sh-card sh-skel sh-tpl-skel" aria-hidden="true"><span class="sh-card-art"></span><b>&nbsp;</b></span>') : skelCards(n)) + '</div>';
    return '<div class="sh-sr-tiles' + (k === 'vectors' ? ' is-sq' : '') + '" aria-busy="true">' + new Array(n + 1).join('<span class="sh-sr-tile sh-sr-sk" aria-hidden="true"><span class="sh-sr-art"></span></span>') + '</div>';
  }
  /* A picture that could not load takes its result away, and the counts (section, chip, total) drop with it. */
  function srDrop(k, id) {
    var R = ST.sr, pal = R && R.pal;
    if (!pal || !Array.isArray(pal[k])) return;
    var next = pal[k].filter(function (x) { return (x.key || x.id) !== id; });
    if (next.length === pal[k].length) return;
    pal[k] = next;
    srSoon();
  }
  var srN = 0;
  function srAct(fn) { var k = 'a' + (++srN); ST.sr.acts[k] = fn; return k; }
  function srRow(icon, name, desc, run, o) {
    o = o || {};
    return '<button type="button" class="sh-sr-row" data-act-k="' + srAct(run) + '"><span class="sh-r-ic">' + ic(icon) + '</span><span class="sh-r-t"><b' + (o.font ? ' class="sh-sr-font" data-fam="' + esc(o.font) + '"' : '') + '>' + esc(name) + '</b><small>' + esc(desc || '') + '</small></span>' +
      (o.ext ? '<span class="sh-sr-ext">' + ic('out') + '<span class="sh-sr-sr">Opens in a new tab</span></span>' : '') + '</button>';
  }
  function srFill(box, k, list) {
    var c = ST.c;
    if (k === 'designs') {
      var g = h('<div class="sh-grid sh-sr-grid" role="list" aria-label="Your designs"></div>');
      g.appendChild(designCards(c, list));
      box.appendChild(g);
    } else if (k === 'templates') {
      var tg = h('<div class="sh-grid sh-sr-grid sh-sr-tpls"></div>'), ix = ST.tplIx;
      list.forEach(function (t) {
        if (!ix || !ix.byId[t.size]) return;
        var card = tplCard(c, t, ix), img = card.querySelector('img');
        if (img) img.onerror = function () { card.remove(); srDrop('templates', 'tp:' + t.id); };
        tg.appendChild(card);
      });
      box.appendChild(tg);
    } else if (k === 'makers') {
      box.innerHTML = '<div class="sh-sr-rows">' + list.map(function (it) { return srRow('wand', it.t, it.sub, it.run); }).join('') + '</div>';
    } else if (k === 'tools') {
      box.innerHTML = '<div class="sh-sr-rows">' + list.map(function (it) { return srRow(it.icon, it.name, it.desc, it.run, { ext: it.page }); }).join('') + '</div>';
    } else if (k === 'help') {
      /* a guide: its first picture, title, what it covers, and "Guide · area · 3 min · 5 steps" */
      box.innerHTML = '<div class="sh-sr-rows">' + list.map(function (it) {
        return '<button type="button" class="sh-sr-row sh-sr-guide" data-act-k="' + srAct(it.run) + '"><span class="sh-sr-gpic"' + (it.pic ? ' style="background-image:url(&quot;' + esc(it.pic) + '&quot;)"' : '') + ' aria-hidden="true">' + (it.pic ? '' : ic('help')) + '</span>' +
          '<span class="sh-r-t"><b>' + esc(it.name) + '</b><small>' + esc(it.desc || '') + '</small><small class="sh-sr-gmeta">' + esc(['Guide', it.group, it.meta].filter(Boolean).join(' · ')) + '</small></span>' +
          (it.ext ? '<span class="sh-sr-ext">' + ic('out') + '<span class="sh-sr-sr">Opens in a new tab</span></span>' : '') + '</button>';
      }).join('') + '</div>';
    } else if (k === 'fonts') {
      /* The sample is the font's own name, drawn in it (the preview faces hold the letters of the name). */
      box.innerHTML = '<div class="sh-sr-rows sh-sr-fonts">' + list.map(function (f) { return srRow('text', f.family, 'Use on the selected text, or add a heading in it', f.run, { font: f.family }); }).join('') + '</div>';
      [].forEach.call(box.querySelectorAll('[data-fam]'), function (b) {
        var f = list.filter(function (x) { return x.family === b.getAttribute('data-fam'); })[0];
        if (f) f.preview().then(function (css) { if (css) b.style.fontFamily = '"' + String(css).replace(/"/g, '') + '", system-ui'; });
      });
    } else if (k === 'photos') {
      box.innerHTML = '<div class="sh-sr-tiles">' + list.map(function (it, i) {
        return '<button type="button" class="sh-sr-tile" data-act-k="' + srAct(it.run) + '" data-pi="' + i + '" aria-label="' + esc('Add photo: ' + it.name) + '"><span class="sh-sr-art"><img alt="" loading="lazy" decoding="async" data-src="' + esc(it.thumb) + '"></span></button>';
      }).join('') + '</div>';
      [].forEach.call(box.querySelectorAll('img[data-src]'), function (im) {
        var tile = im.closest('.sh-sr-tile'), it = list[+tile.getAttribute('data-pi')];
        im.onload = function () { tile.classList.add('is-ready'); };
        im.onerror = function () { tile.remove(); if (it) srDrop('photos', it.key); };
        im.src = im.getAttribute('data-src');
        im.removeAttribute('data-src');
      });
    } else if (k === 'vectors') {
      box.innerHTML = '<div class="sh-sr-tiles is-sq">' + list.map(function (it, i) {
        return '<button type="button" class="sh-sr-tile" data-act-k="' + srAct(it.run) + '" data-vi="' + i + '" aria-label="' + esc('Add ' + it.name) + '" title="' + esc(it.name) + '"><span class="sh-sr-art"></span></button>';
      }).join('') + '</div>';
      [].forEach.call(box.querySelectorAll('[data-vi]'), function (tile) {
        var it = list[+tile.getAttribute('data-vi')], art = tile.querySelector('.sh-sr-art');
        art.__gone = function () { tile.remove(); if (it) srDrop('vectors', it.key); };
        art.classList.add('is-ready-wait');
        if (!it.paint || !it.paint(art)) art.__gone();
        else { var mo = new MutationObserver(function () { if (art.classList.contains('is-ready')) { tile.classList.add('is-ready'); mo.disconnect(); } }); mo.observe(art, { attributes: true, attributeFilter: ['class'] }); }
      });
    }
  }
  function srEmpty() {
    var R = ST.sr, q = R.q;
    var box = h('<div class="sh-empty sh-sr-empty"><b></b><p>Check the spelling, try fewer words, or try one of these.</p><div class="sh-sr-ideas"></div><div class="sh-empty-act"></div></div>');
    box.querySelector('b').textContent = 'Nothing found for “' + q + '”';
    box.querySelector('.sh-sr-ideas').innerHTML = SR_IDEAS.map(function (w) { return '<button type="button" class="sh-chip" data-idea="' + esc(w) + '">' + esc(w) + '</button>'; }).join('');
    var act = box.querySelector('.sh-empty-act');
    if (R.online) act.insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-ghost btn-sm" data-online>Search online photo libraries</button>');
    act.insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-ghost btn-sm" data-gallery-all>Browse all templates</button>');
    return box;
  }
  function srClick(e) {
    var c = ST.c, R = ST.sr, t = e.target;
    var go = t.closest('[data-chip-go]');
    if (go) { srChip(go.getAttribute('data-chip-go'), true); return; }
    var idea = t.closest('[data-idea]');
    if (idea) { openResults(idea.getAttribute('data-idea'), 'replace'); var i = ST.host.querySelector('.sh-sr-form input'); if (i) i.value = ST.sq; return; }
    if (t.closest('[data-online]')) { if (R.online) R.online(R.q).catch(function () { c.toast('The photo libraries did not open. Check your connection and try again.'); }); return; }
    if (t.closest('[data-gallery]') || t.closest('[data-gallery-all]')) {
      var q = t.closest('[data-gallery]') ? R.q : '';
      need('templates').then(function () {
        try { if (LE.templates && LE.templates.filter) LE.templates.filter({ size: 'all', cat: 'all', q: q }); } catch (err) {}
        c.openPanel(P.templates ? 'templates' : 'design', { tab: 'gallery', size: 'all' });
      }, function () { c.toast('Templates did not download. Check your connection and try again.'); });
      return;
    }
    var b = t.closest('[data-act-k]');
    if (!b) return;
    var run = R.acts[b.getAttribute('data-act-k')];
    if (!run) return;
    try { run(); } catch (err) { c.toast('That did not open.'); }
  }

  H._results = {
    run: srRun, soon: srSoon, chip: srChip, click: srClick,
    groups: function () { var G = srGroups(), o = {}; Object.keys(G).forEach(function (k) { o[k] = { done: G[k].done, n: G[k].items ? G[k].items.length : null }; }); return o; }
  };
})();
