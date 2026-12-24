/* JustEdit studio: "Change the words". Every text of the open page as one plain list, top to bottom, with "Use my business
   details" to fill in what is certain (phone, email, web address, business name). Deferred module 'words'
   (le-studio-lazy.js), opened from the message after a template opens and from the page toolbar. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var H = P._hooks = P._hooks || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  var LIVE = null;   /* the list on screen: { host, sync } */

  /* ---------- What the texts are ---------- */
  /* Fields only: a design's layer ids say what a text is far more often than its names do. */
  var KINDS = [
    [/^(h1|h2|head|headline|title|big|hero)$/, 'Headline'], [/^(kicker|kick|eyebrow|overline|section|tag)$/, 'Small heading'],
    [/^(sub|subhead|subtitle|deck|intro|lead|tagline)$/, 'Line under the headline'], [/^(cta|button|btn|pill-text)$/, 'Button'],
    [/^(when|date|dates|time|hours)$/, 'Date and time'], [/^(where|venue|place|address|location)$/, 'Place'],
    [/^(price|amount|offer|cost)$/, 'Price or offer'], [/^(brand|logo|masthead|wordmark)$/, 'Business name'],
    [/^(name|author|who|person)$/, 'Name'], [/^(role|job)$/, 'Job title'], [/^(phone|tel|call)$/, 'Phone'],
    [/^(url|web|site|website)$/, 'Website'], [/^(contact|email|handle)$/, 'Contact'], [/^(foot|footer|foot-[lr]|note|fine|small|terms)$/, 'Small print'],
    [/^(quote)$/, 'Quote'], [/^(body|copy|text|desc|caption)$/, 'Text'], [/^(menu|list|list-t|steps|offers|perks|specs|inc|feat|dish|links)$/, 'List line'],
    [/^(badge|badge-text|badge-center|badge-ring|burst-text|chip-text)$/, 'Badge']
  ];
  var TLD = 'com|net|org|io|co|dev|app|shop|store|club|studio|design|skin|info|biz|me|tv|in|uk|us|eu|au|ca|de|fr|es|it|nl|be|se|no|dk|ch|at|ie|nz|za|jp|br|sg|ae';
  var EMAIL = '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+';
  var SITE = '(?:https?:\\/\\/)?(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\\.)+(?:' + TLD + ')(?![A-Za-z0-9@-])(?:\\/[A-Za-z0-9_\\/-]*)?';
  var PHONE = '\\+?\\(?\\d[\\d ().\\u00A0-]{5,}\\d';
  var FIND = new RegExp('(' + EMAIL + ')|(' + SITE + ')|(' + PHONE + ')', 'gi');
  function base(id) { id = String(id || '').toLowerCase(); return /^h[12]$/.test(id) ? id : id.replace(/[-_]?[a-z]?\d+$/, ''); }
  function plain(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  /* Long enough to be a phone number, and neither a date nor a sum of money. */
  function isPhone(m, before, id) {
    var n = m.replace(/\D/g, '').length;
    if (n > 15 || /[£$€₹¥]\s*$/.test(before) || /^\d{1,4}\s?[-. ]\s?\d{1,2}\s?[-. ]\s?\d{1,4}$/.test(m.trim())) return false;
    if (/^\s*(19|20)\d\d\s*-\s*(19|20)\d\d\s*$/.test(m)) return false;
    return n >= 9 || (n >= 7 && (/^[+(]/.test(m) || /phone|tel|call|contact|foot/.test(id)));
  }
  /* The contact details written in a text: [{ kind, at, text }]. */
  function details(text, id) {
    var out = [], m;
    if (/code/.test(id || '')) return out;
    FIND.lastIndex = 0;
    while ((m = FIND.exec(text))) {
      var kind = m[1] ? 'email' : m[2] ? 'website' : 'phone';
      if (kind === 'phone' && !isPhone(m[0], text.slice(0, m.index), String(id || ''))) continue;
      out.push({ kind: kind, at: m.index, text: m[0] });
    }
    return out;
  }
  function kindOf(l) {
    var t = String(l.text || '').trim(), d = details(t, l.id);
    if (d.length === 1 && d[0].text.length >= t.length - 2) return { email: 'Email', website: 'Website', phone: 'Phone' }[d[0].kind];
    if (d.length > 1) return 'Contact';
    if (/^[£$€₹¥]\s?\d[\d.,]*$|^\d+\s?%/.test(t)) return 'Price or offer';
    var b = base(l.id), k = KINDS.filter(function (x) { return x[0].test(b); })[0];
    return k ? k[1] : 'Text';
  }
  /* "01", "“", "•": marks of the design more than words. */
  function isMark(t) { t = String(t || '').trim(); return /^\d{1,2}[.):]?$/.test(t) || (t.length > 0 && t.length < 4 && !/[\p{L}\p{N}]/u.test(t)); }

  /* The page's texts in reading order. Left out: a chart's words (they are its data), locked and hidden ones, template
     fields ({{name}}: they fill from a list). */
  function read(c) {
    var d = c.doc(), by = {}, out = { words: [], marks: [], photos: [], fields: 0 };
    (d.layers || []).forEach(function (l) { by[l.id] = l; });
    function beside(l) { return (l.flipX || l.flipY) && d.layers.some(function (q) { return !q.flipX && !q.flipY && c.sidesOf(d.layers, q).indexOf(l) >= 0; }); }   /* a photo's background, carried on (le-resize.js) */
    (d.layers || []).forEach(function (l) {
      if (l.type !== 'text' && l.type !== 'image') return;
      var g = l, n = 0, skip = false;
      while (g && n++ < 16) { if (g.locked || g.visible === false || (g.chart && g !== l)) skip = true; g = g.groupId ? by[g.groupId] : null; }
      if (skip) return;
      if (l.type === 'image') { if (l.src && !beside(l)) out.photos.push(l); return; }
      if (typeof l.text !== 'string') return;
      if (/\{\{/.test(l.text)) { out.fields++; return; }
      (isMark(l.text) ? out.marks : out.words).push(l);
    });
    var line = Math.max(8, (d.height || 1000) * 0.012);
    var order = function (a, b) { return Math.abs(a.y - b.y) > line ? a.y - b.y : a.x - b.x; };
    out.words.sort(order); out.marks.sort(order); out.photos.sort(order);
    return out;
  }
  /* The names in the design's own web and mail addresses. */
  function hosts(list) {
    var out = {};
    list.forEach(function (l) {
      details(l.text, l.id).forEach(function (d) { if (d.kind !== 'phone') out[plain(d.text.replace(/^.*@/, '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[./]/)[0])] = 1; });
    });
    return out;
  }
  function isName(l, web) {
    var t = String(l.text || '');
    return !/\n/.test(t.trim()) && (/^(brand|logo|masthead|wordmark)$/.test(base(l.id)) || (plain(t).length > 3 && !!web[plain(t)])) && !details(t, l.id).length;
  }
  function labels(list) {
    var n = {}, i = {}, web = hosts(list), k = list.map(function (l) { return isName(l, web) ? 'Business name' : kindOf(l); });
    k.forEach(function (x) { n[x] = (n[x] || 0) + 1; });
    return k.map(function (x) { if (n[x] < 2) return x; i[x] = (i[x] || 0) + 1; return x + ' ' + i[x]; });
  }

  /* ---------- My business details ---------- */
  function mine() {
    var B = LE.profile, p = B && B.get ? B.get() : null;
    if (!p) return null;
    var o = { name: p.name || p.legal || '', email: p.email || '', phone: p.phone || '', website: B.siteText ? B.siteText(p) : p.website || '' };
    return o.name || o.email || o.phone || o.website ? o : null;
  }
  function likeCase(was, now) { return /[A-Z]/.test(was) && was === was.toUpperCase() ? now.toUpperCase() : now; }
  /* { layer id: new text } for the places that are certain. The business name is a text called brand (or logo) in the design,
     or one that reads the same as the design's own web address: "Sentinel Home Pest", sentinelhomepest.com. */
  function matches(list, me) {
    var out = {}, web = hosts(list);
    list.forEach(function (l) {
      var t = l.text, next = t;
      if (me.name && isName(l, web)) next = likeCase(t, me.name);
      else details(t, l.id).reverse().forEach(function (d) {
        if (me[d.kind]) next = next.slice(0, d.at) + (d.kind === 'phone' ? me.phone : likeCase(d.text, me[d.kind])) + next.slice(d.at + d.text.length);
      });
      if (next !== t) out[l.id] = next;
    });
    return out;
  }
  function fill(c) {
    var list = read(c).words, me = mine(), m = me ? matches(list, me) : {}, ids = Object.keys(m);
    if (!ids.length) { c.toast('Nothing here to fill in from your business details. Type the words you want.'); return 0; }
    c.batch(function () { ids.forEach(function (id) { c.patch(id, { text: m[id] }); }); });
    c.toast('Filled in ' + ids.length + ' of ' + list.length + ' texts. Check the rest.', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
    return ids.length;
  }

  /* ---------- On the canvas: which text it is ---------- */
  var ring = null, ringId = null;
  function place(c) {
    var host = c.E.sceneEl, r = ringId && c.scene && c.L(ringId) && c.scene.screenRect && c.scene.screenRect(ringId);
    if (!r || !host) { unmark(); return; }
    if (!ring) { ring = document.createElement('div'); ring.className = 'sx-wd-ring'; ring.setAttribute('aria-hidden', 'true'); }
    if (ring.parentNode !== host) host.appendChild(ring);
    var hr = host.getBoundingClientRect();
    ring.style.transform = 'translate(' + Math.round(r.left - hr.left - 6) + 'px,' + Math.round(r.top - hr.top - 6) + 'px)';
    ring.style.width = Math.round(r.width + 12) + 'px';
    ring.style.height = Math.round(r.height + 12) + 'px';
  }
  function unmark() { ringId = null; if (ring && ring.parentNode) ring.parentNode.removeChild(ring); ring = null; }
  /* Under the open sheet, or off the screen: the view moves just enough to show it. */
  function reveal(c, id) {
    var s = c.scene, host = c.E.sceneEl, r = s.screenRect && s.screenRect(id);
    if (!r || !host || !s.view || !s.setView) return;
    var hr = host.getBoundingClientRect(), bottom = hr.bottom, pan = c.E.panel;
    if (c.isPhone() && pan && !pan.hidden) { var pr = pan.getBoundingClientRect(); if (pr.top > hr.top + 60) bottom = Math.min(bottom, pr.top); }
    if (bottom - hr.top < 60 || (r.left >= hr.left && r.right <= hr.right && r.top >= hr.top + 4 && r.bottom <= bottom - 4)) return;
    var v = s.view(), dy = r.height > bottom - hr.top - 24 ? hr.top + 12 - r.top : (hr.top + bottom) / 2 - (r.top + r.height / 2);
    s.setView(v.zoom, v.panX + (r.left < hr.left || r.right > hr.right ? (hr.left + hr.right) / 2 - (r.left + r.width / 2) : 0), v.panY + dy);
    c.S.autoFit = false;
  }

  /* ---------- The panel ---------- */
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.max(48, t.scrollHeight + 2) + 'px'; }
  function growAll(list) {
    list.forEach(function (t) { t.style.height = 'auto'; });
    var hs = list.map(function (t) { return t.scrollHeight; });   /* one layout for all of them */
    list.forEach(function (t, i) { t.style.height = Math.max(48, hs[i] + 2) + 'px'; });
  }
  P.words = {
    title: 'Change the words', eyebrow: 'Every text on this page', typing: 'half',
    render: function (c, body) {
      var got = read(c), key = null, boxes = [];
      unmark();
      LIVE = null;
      if (!got.words.length && !got.marks.length) {
        body.appendChild(c.h('<p class="sx-note">' + (got.fields ? 'The words on this page fill in from a list. Open Fill from a list to change them.' : 'There are no words on this page yet. Add some with Text.') + '</p>'));
        LIVE = { host: body, ids: '', sync: function () {} };
        return;
      }
      var top = c.h('<div class="sx-wd-top"></div>');
      body.appendChild(top);
      function head() {
        top.innerHTML = '';
        if (!LE.profile) return;
        if (mine()) {
          var b = c.h('<button type="button" class="btn btn-ghost sx-block sx-wd-fill">' + c.ic('check') + '<span>Use my business details</span></button>');
          b.onclick = function () { fill(c); };
          top.appendChild(b);
        } else top.appendChild(c.h('<button type="button" class="btn btn-ghost sx-block sx-wd-save" data-le-profile-open="name"><span>Save my business details once</span></button>'));
      }
      head();
      var row = function (l, label) {
        var id = 'wd-' + l.id, f = c.h('<div class="sx-wd-f"><label></label><textarea rows="1" class="sx-input sx-wd-in" autocomplete="off"></textarea><small class="sx-wd-long" role="status" hidden>Too long for its place. Use fewer words.</small></div>');
        var t = f.querySelector('textarea'), lb = f.querySelector('label'), many = l.text.split('\n').length > 2;
        lb.textContent = label; lb.htmlFor = t.id = id;
        t.value = l.text;
        t.setAttribute('data-id', l.id);
        t.setAttribute('enterkeyhint', many ? 'enter' : 'next');
        var long = f.querySelector('.sx-wd-long');
        t._check = function () { var x = c.L(l.id); long.hidden = !(x && c.scene.wordsTooLong(x)); };
        t.addEventListener('focus', function () {
          key = 'words:' + l.id + ':' + Date.now();
          ringId = l.id;
          reveal(c, l.id);
          place(c);
          /* again once the sheet and the keyboard are where they stay (they arrive after the focus, at their own pace) */
          if (!c.isPhone()) return;
          var vv = window.visualViewport, again = function () { clearTimeout(t._again); t._again = setTimeout(function () { if (document.activeElement === t) { reveal(c, l.id); place(c); } }, 600); };
          again();
          window.addEventListener('resize', again);
          if (vv) vv.addEventListener('resize', again);
          t.addEventListener('blur', function () { window.removeEventListener('resize', again); if (vv) vv.removeEventListener('resize', again); }, { once: true });
        });
        t.addEventListener('blur', function () { if (ringId === l.id) unmark(); if (c.scene && c.scene._endHist) c.scene._endHist(); });
        t.addEventListener('input', function () { c.patch(l.id, { text: t.value }, key || 'words:' + l.id); grow(t); t._check(); place(c); });
        t.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing || many) return;
          e.preventDefault();
          var n = boxes[boxes.indexOf(t) + 1];
          if (n && !n.closest('details:not([open])')) { n.focus(); n.select(); } else t.blur();
        });
        boxes.push(t);
        return f;
      };
      var list = c.h('<div class="sx-wd-list"></div>');
      body.appendChild(list);
      var lab = labels(got.words);
      got.words.forEach(function (l, i) { list.appendChild(row(l, lab[i])); });
      if (got.marks.length) {
        var fold = c.h('<details class="le-fold sx-wd-marks"><summary>Numbers and marks</summary><div class="sx-wd-list"></div></details>');
        got.marks.forEach(function (l, i) { fold.lastChild.appendChild(row(l, 'Mark ' + (i + 1))); });
        fold.addEventListener('toggle', function () { if (fold.open) growAll([].slice.call(fold.querySelectorAll('textarea'))); });
        body.appendChild(fold);
      }
      if (got.photos.length) {
        var ph = c.h('<div class="sx-wd-photos"><h3>Photos</h3></div>');
        got.photos.slice(0, 12).forEach(function (l, i) {
          var b = c.h('<button type="button" class="btn btn-ghost sx-wd-photo" data-id="' + c.esc(l.id) + '" data-src="' + c.esc(l.src || '') + '"><img alt="" width="40" height="40"><span>Change photo' + (got.photos.length > 1 ? ' ' + (i + 1) : '') + '</span></button>');
          c.thumbUrl(l.src).then(function (u) { if (u) b.querySelector('img').src = u; });
          b.onclick = function () { if (c.L(l.id)) { c.scene.select([l.id]); c.openReplace(); } };
          ph.appendChild(b);
        });
        body.appendChild(ph);
      }
      if (got.fields) body.appendChild(c.h('<p class="sx-note">Some words here fill in from a list, so they are not shown.</p>'));
      growAll(boxes);
      boxes.forEach(function (t) { t._check(); });
      LIVE = { host: list, ids: ids(got), sync: function () {
        var now = read(c);
        if (ids(now) !== this.ids) { if (!list.contains(document.activeElement)) c.renderPanel(true); return; }
        /* a photo that was changed shows its new picture beside the button */
        [].forEach.call(body.querySelectorAll('.sx-wd-photo'), function (b) {
          var x = c.L(b.getAttribute('data-id')), src = x && x.src || '';
          if (!x || src === b.getAttribute('data-src')) return;
          b.setAttribute('data-src', src);
          c.thumbUrl(src).then(function (u) { if (u && b.getAttribute('data-src') === src) b.querySelector('img').src = u; });
        });
        var changed = boxes.filter(function (t) { var x = c.L(t.getAttribute('data-id')); if (!x || x.text === t.value) return false; t.value = x.text; return true; });
        if (changed.length) { growAll(changed); changed.forEach(function (t) { t._check(); }); }
        if (ringId) place(c);
      } };
      /* The profile (plain data on this device) loads with the first list; saved or changed meanwhile, the button follows. */
      LE.modules.need('profile').then(function () {
        if (!list.isConnected) return;
        head();
        var off = LE.profile.onChange(function () { if (list.isConnected) head(); else off(); });
      }, function () {});
    }
  };
  /* Which texts there are (not their order: moving one while the list is open must not redraw it). A text emptied while
     typing stays in the list. */
  function ids(got) { return got.words.concat(got.marks, got.photos).map(function (l) { return l.id; }).sort().join(); }

  var due = 0;
  function follow() {
    if (!LIVE || due) return;
    due = requestAnimationFrame(function () { due = 0; if (LIVE && LIVE.host.isConnected) LIVE.sync(); else { LIVE = null; unmark(); } });
  }
  hook('change', follow);
  hook('history', follow);
  hook('page', function (c) { if (LIVE && LIVE.host.isConnected && c.S.panel === 'words') c.renderPanel(true); });
  hook('panel-close', function (c, id) { if (id === 'words') { LIVE = null; unmark(); } });

  P._words = { read: read, labels: labels, details: details, matches: matches, fill: fill };   /* for tests */
})();
