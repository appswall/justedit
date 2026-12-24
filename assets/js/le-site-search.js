/* JustEdit: the site's search window (Search in the header, "/" and Ctrl+K on every page outside the studios). app.js loads
   this file and le-site-search.css; the catalogue and its forgiving search are le-find.js and assets/data/apps.json. */
(function () {
  'use strict';
  var IT = window.IT, K = IT && IT._search;
  if (!K || IT._siteSearch) return;
  var base = K.base, escapeHtml = K.escapeHtml, hrefTo = K.hrefTo, actAttr = K.actAttr, xpNote = K.xpNote, loadFind = K.loadFind, HUBS = K.hubs, TOOLS = K.tools, TRY = K.TRY;
  var dialog, PAGES = [];   /* PAGES: filled from assets/data/search.json when the search first opens */

  /* The search covers the page: moving parts behind it (the home's demo, its clips) rest until it closes. */
  function covered(on) {
    document.documentElement.classList.toggle('le-covered', on);
    try { window.dispatchEvent(new CustomEvent('le-covered', { detail: { on: on } })); } catch (e) { /* an old browser keeps moving */ }
  }
  /* A phone: the search is as tall as what can be seen and starts where it starts (app.css, "A phone: the search is the
     whole screen"). visualViewport gets smaller when the keyboard comes up; no CSS unit follows it on an iPhone. */
  var sxFit = null;
  function fitSearch(on) {
    var vv = window.visualViewport;
    if (!dialog) return;
    if (!on) {
      if (sxFit) { if (vv) { vv.removeEventListener('resize', sxFit); vv.removeEventListener('scroll', sxFit); } window.removeEventListener('resize', sxFit); }
      sxFit = null;
      dialog.style.removeProperty('--sx-h'); dialog.style.removeProperty('--sx-top');
      return;
    }
    if (!vv || sxFit) return;
    sxFit = function () {
      /* not while the page is pinched larger: the seen part is then a piece of the screen */
      if (!window.matchMedia('(max-width: 640px)').matches || vv.scale > 1.01) { dialog.style.removeProperty('--sx-h'); dialog.style.removeProperty('--sx-top'); return; }
      dialog.style.setProperty('--sx-h', Math.floor(vv.height) + 'px');
      dialog.style.setProperty('--sx-top', Math.max(0, Math.round(vv.offsetTop)) + 'px');
    };
    vv.addEventListener('resize', sxFit); vv.addEventListener('scroll', sxFit); window.addEventListener('resize', sxFit);
    sxFit();
  }
  function openSiteSearch() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      /* le-sx: the visual browser layout (app.css). */
      dialog.setAttribute('aria-label', 'Search tools');
      dialog.className = 'le-dialog le-sx';
      dialog.innerHTML = '<form method="dialog"><div class="sx-top"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.6-3.6"/></svg><input type="search" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="le-sx-list" placeholder="Search tools, topics and studios" aria-label="Search tools" data-i18n-attr="placeholder:search.placeholder;aria-label:header.search" autocomplete="off" enterkeyhint="go"><button type="button" class="sx-clear" aria-label="Clear the search" title="Clear the search" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg></button><kbd>Esc</kbd><button type="button" class="sx-shut">Close</button></div><p class="sr-only sx-live" role="status"></p><div class="sx-body" id="le-sx-list" role="listbox" aria-label="Results"></div><p class="empty-search hidden" data-i18n="search.none">No tools match. Try “resize”, “sign” or “collage”.</p><div class="sx-try"></div></form>';
      document.body.appendChild(dialog);
      IT.tr(dialog);
      dialog.addEventListener('close', function () { covered(false); fitSearch(false); });
      /* A finger that drags the list puts the keyboard away (the list gets the whole screen); a tap on a result does
         not, so it lands where it was aimed. Only listening: the scroll itself is the browser's. */
      (function (list) {
        var y0 = null;
        list.addEventListener('touchstart', function (e) { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
        list.addEventListener('touchmove', function (e) {
          if (y0 === null || Math.abs(e.touches[0].clientY - y0) < 12) return;
          y0 = null;
          var f = dialog.querySelector('.sx-top input');
          if (f && document.activeElement === f) f.blur();
        }, { passive: true });
      })(dialog.querySelector('.sx-body'));
      dialog.addEventListener('click', function (e) {
        if (e.target === dialog || (e.target.closest && e.target.closest('[data-le-storage], [data-le-language]'))) { dialog.close(); return; }
        var loc = e.target.closest && e.target.closest('a[data-local]');
        if (!loc) return;
        e.preventDefault();
        var hit = LOCAL[+loc.getAttribute('data-local')];
        dialog.close();
        if (hit) hit.run();
      });
      var input = dialog.querySelector('input');
      /* A way out that can be seen (a phone has no Esc key and the edge beside the box is thin), and one tap to empty the box. */
      var clear = dialog.querySelector('.sx-clear');
      var clearShown = function () { clear.hidden = !input.value; };
      dialog.querySelector('.sx-shut').addEventListener('click', function () { dialog.close(); });
      clear.addEventListener('click', function () { input.value = ''; clearShown(); paintSearch(''); input.focus(); });
      input.addEventListener('input', function () { clearShown(); paintSearch(input.value); });
      input.addEventListener('keydown', function (e) {
        var links = [].slice.call(dialog.querySelectorAll('a'));
        var i = links.findIndex(function (a) { return a.getAttribute('aria-selected') === 'true'; });
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (!links.length) return;
          if (i >= 0) links[i].setAttribute('aria-selected', 'false');
          i = e.key === 'ArrowDown' ? Math.min(links.length - 1, i + 1) : Math.max(0, i - 1);
          links[i].setAttribute('aria-selected', 'true');
          input.setAttribute('aria-activedescendant', links[i].id);
          links[i].scrollIntoView({ block: 'nearest' });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (i < 0 && links.length) i = 0;
          if (i >= 0) links[i].click();
        } else if (e.key === 'Escape') {
          /* A search field's own Escape only empties it; one press closes the search, as it does everywhere else. */
          e.preventDefault();
          dialog.close();
        }
      });
    }
    paintSearch('');
    loadFind().then(function () { var i = dialog.querySelector('input'); if (i.value.trim()) paintSearch(i.value); }).catch(function () {});
    dialog.showModal();
    fitSearch(true);
    covered(true);
    dialog.querySelector('input').value = ''; dialog.querySelector('.sx-clear').hidden = true;
    dialog.querySelector('input').focus();
  }

  /* The list of feature pages is a data file, fetched the first time the search is used and then drawn into the open list. */
  var pagesAsked = false;
  function loadPages() {
    if (pagesAsked) return;
    pagesAsked = true;
    fetch(base() + 'assets/data/search.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (j) {
      if (!Array.isArray(j) || !j.length) return;
      PAGES = j;
      var input = dialog && dialog.querySelector('input');
      if (dialog) paintSearch(input ? input.value : '');
    }).catch(function () { pagesAsked = false; });
  }
  /* Search window (a visual browser): before typing it shows the studios as a bento, every hub as a picture card and
     the quick tools as square cards; while typing, the best match is a wide card, the rest square cards, and feature
     guides compact rows. Every result is a plain link in reading order, so arrow keys and Enter walk through them. */
  var TOOL_PICS = ' add-page-numbers background-remover base64-encoder case-converter color-converter color-picker compare-pdfs device-check favicon-generator hash-generator image-compressor image-converter image-cropper image-filters image-resizer image-to-base64 jpg-to-pdf json-formatter lorem-ipsum-generator merge-pdf organize-pdf password-generator pdf-to-jpg photo-privacy qr-code-generator rotate-flip-image rotate-pdf split-pdf text-diff unit-converter uuid-generator verify watermark-image watermark-pdf word-counter ';
  var STUDIO_PICS = { 'studio/': 'photo', 'pdf-studio/': 'pdf', 'convert-to-pdf/': 'office', 'convert-pdf/': 'pdf','recipes/': 'social', 'about/': 'privacy-tools' };
  function picOf(href, kind) {
    var b = base(), slug = href.replace(/[?#].*$/, '').replace(/\/$/, '');
    if (kind === 'hub') return b + 'assets/photos/jobs/' + slug + '-card.webp';
    if (STUDIO_PICS[href]) return b + 'assets/photos/jobs/' + STUDIO_PICS[href] + '-card.webp';
    var tool = /[?&]tool=([\w-]+)/.exec(href);
    if (tool) return b + (/cutout|background/.test(tool[1]) ? 'assets/photos/tools/background-remover/card.webp' : /collage|meme|frame|text/.test(tool[1]) ? 'assets/photos/jobs/social-card.webp' : /redact|metadata/.test(tool[1]) ? 'assets/photos/tools/photo-privacy/card.webp' : 'assets/photos/jobs/photo-card.webp');
    if (TOOL_PICS.indexOf(' ' + slug + ' ') >= 0) return b + 'assets/photos/tools/' + slug + '/card.webp';
    return '';
  }
  function sxCard(t, cls) {
    var pic = t.pic ? base() + t.pic : picOf(t.href, t.kind);
    if (!pic && cls === 'sx-hero') cls += ' sx-plain';   /* no picture: a compact row with an icon, never a large blank card */
    return '<li class="' + cls + '"><a href="' + escapeHtml(hrefTo(t.href)) + '" data-kind="' + t.kind + '"' + actAttr(t) + '>' +
      '<span class="sx-pic' + (pic ? '' : ' sx-glyph') + '"' + (pic ? ' style="background-image:url(&quot;' + pic + '&quot;)"' : '') + '>' + (pic ? '' : GLYPH.app) + '</span>' +
      '<span class="sx-txt"><b>' + escapeHtml(t.name) + '</b><span>' + escapeHtml(t.desc) + '</span></span></a></li>';
  }
  /* A small book for guides and a picture frame for apps with no card picture, so no thumbnail is ever blank. */
  var GLYPH = {
    guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 5.5v16M9 8h7"/></svg>',
    app: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>'
  };
  function sxRow(t) {
    /* A help guide: title, what it covers, "Guide · area · 3 min · 5 steps" and its first picture (a book when it has none). */
    if (t.kind === 'page' && t.meta != null) return '<li class="sx-row sx-guide sx-gprev"><a href="' + base() + t.href + '" data-kind="page"><b>' + escapeHtml(t.name) + '</b><span>' + escapeHtml(t.desc) + '</span><small>' + escapeHtml(t.meta) + '</small>' +
      (t.pic ? '<i class="sx-gpic" style="background-image:url(&quot;' + base() + t.pic + '&quot;)"></i>' : '<i class="sx-gpic">' + GLYPH.guide + '</i>') + '</a></li>';
    if (t.kind === 'page') return '<li class="sx-row sx-guide"><a href="' + base() + t.href + '" data-kind="page">' + GLYPH.guide + '<b>' + escapeHtml(t.name) + '</b><span>' + escapeHtml(t.desc) + '</span></a></li>';
    return '<li class="sx-row"><a href="' + base() + t.href + '" data-kind="' + t.kind + '"><b>' + escapeHtml(t.name) + '</b><span>' + escapeHtml(t.desc) + '</span></a></li>';
  }
  function sxSection(title, cls, items) {
    return items ? '<section class="sx-sec"><h3>' + title + '</h3><ul class="' + cls + '">' + items + '</ul></section>' : '';
  }
  /* Nothing matched: the words go to the photo and template searches, and the everyday jobs are one tap away. */
  function tryRows(q) {
    var e = encodeURIComponent(q.slice(0, 60)), t = escapeHtml(q.slice(0, 40));
    return '<ul class="sx-rows"><li class="sx-row"><a href="' + base() + 'studio/?tool=templates&amp;q=' + e + '"><b>Look for “' + t + '” in templates</b><span>Ready-made designs you can change</span></a></li>' +
      '<li class="sx-row"><a href="' + base() + 'studio/?tool=free-photos&amp;q=' + e + '"><b>Look for “' + t + '” in free photos</b><span>Pick one and use it in your design</span></a></li></ul>' +
      '<p class="sx-try-h">Or start with one of these</p><ul class="sx-try-l">' + TRY.map(function (x) { return '<li><a href="' + base() + x[1].replace(/&/g, '&amp;') + '">' + x[0] + '</a></li>'; }).join('') + '</ul>';
  }
  function paintSearch(q) {
    loadPages();
    var words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var body = dialog.querySelector('.sx-body');
    var empty = dialog.querySelector('.empty-search');
    var hubs = HUBS.map(function (h) { return { name: h[0], href: h[1], desc: h[2], kind: 'hub', k: '' }; });
    var tools = TOOLS.map(function (t) { return { name: t[0], href: t[1], desc: t[2], kind: /^(studio|pdf-studio|convert-to-pdf|recipes)\/$/.test(t[1]) ? 'studio' : 'tool', k: '' }; });
    var pages = PAGES.map(function (p) { return { name: p[0], href: p[1], desc: p[2], kind: 'page', k: p[3] || '', pic: p[4] || '' }; });
    function hit(t) { var hay = (t.name + ' ' + t.desc + ' ' + t.href + ' ' + t.k).toLowerCase(); return words.every(function (w) { return hay.indexOf(w) >= 0; }); }
    var html = '';
    if (!words.length) {
      var st = tools.filter(function (t) { return t.kind === 'studio'; });
      html += sxSection('Studios', 'sx-bento', st.map(function (t, i) { return sxCard(t, i === 0 ? 'sx-big' : 'sx-card'); }).join(''));
      html += sxSection('Browse by need', 'sx-hubs', hubs.map(function (t) { return sxCard(t, 'sx-hub'); }).join(''));
      html += sxSection('Quick tools', 'sx-tiles', tools.filter(function (t) { return t.kind === 'tool'; }).map(function (t) { return sxCard(t, 'sx-tile'); }).join(''));
    } else if (K.find()) {
      /* The forgiving search: best match as a wide card, then every matching app (sub-apps of a category directly, with the
         category's name), then the categories themselves with their counts, then guides. */
      var r = window.LEFind.search(K.find(), q, { limit: 60 });
      var kindOf = { app: 'tool', guide: 'page', feature: 'tool', pattern: 'tool' };
      var res = r.items.map(function (e) {
        var more = e.variants && e.variants.length ? 'Also to ' + e.variants.slice(0, 3).join(', ') + (e.variants.length > 3 ? ' and more' : '') + '. ' : '';
        if (e.kind === 'guide') return { name: e.name, href: e.href, desc: e.desc, meta: ['Guide', e.catName, e.meta].filter(Boolean).join(' · '), kind: 'page', pic: e.pic };
        return { name: e.name, href: e.href, desc: (e.kind === 'feature' ? xpNote(e) + ' · ' : e.catName ? e.catName + ' · ' : e.kind === 'hub' ? 'Category · ' : '') + more + e.desc, kind: kindOf[e.kind] || e.kind, pic: e.pic, act: e.act };
      });
      var apps = res.filter(function (t) { return t.kind !== 'page'; }), guides = res.filter(function (t) { return t.kind === 'page'; });
      /* A subject's own maker first ("gradient": Open Gradient maker). When it is the best match too, the wide card carries
         its name instead of saying it twice. */
      var pins = (r.pins || []).filter(function (p) { if (apps[0] && apps[0].href === p.href) { apps[0].name = p.name; return false; } return true; });
      if (pins.length) html += '<ul class="sx-pins">' + pins.map(function (p) { return '<li class="sx-row sx-pin' + (p.id === 'photos' ? ' sx-pin-photos' : p.id === 'pattern' ? ' sx-pin-pattern' : '') + '"><a href="' + base() + escapeHtml(p.href) + '" data-kind="pin"><i class="sx-pin-art" aria-hidden="true"></i><b>' + escapeHtml(p.name) + '</b><span>' + escapeHtml(p.desc) + '</span></a></li>'; }).join('') + '</ul>';
      /* A job JustEdit does not do: said plainly, with the nearest help as a button. */
      if (r.note) html += '<div class="sx-note-no"><p>' + escapeHtml(r.note.say) + '</p><a class="btn btn-sm" href="' + base() + escapeHtml(r.note.href) + '" data-kind="note">' + escapeHtml(r.note.name) + '</a></div>';
      else if (r.close) html += '<p class="sx-close">No exact match. These come closest.</p>';
      if (apps.length) html += '<ul class="sx-lead">' + sxCard(apps[0], 'sx-hero') + '</ul>';
      html += sxSection('Apps', 'sx-tiles', apps.slice(1, 25).map(function (t) { return sxCard(t, t.kind === 'hub' ? 'sx-hub' : 'sx-tile'); }).join(''));
      html += sxSection('Categories', 'sx-rows', r.cats.map(function (c) {
        return '<li class="sx-row"><a href="' + base() + (c.href || c.items[0].href) + '" data-kind="cat"><b>' + escapeHtml(c.name) + ' <span class="le-count">' + c.count + '</span></b><span>' + escapeHtml(c.desc) + '</span></a></li>';
      }).join(''));
      html += sxSection('More apps', 'sx-rows', apps.slice(25).map(sxRow).join(''));
      html += sxSection('Guides', 'sx-rows', guides.map(sxRow).join(''));
    } else {
      /* Name matches rank first, then studios and tools, then hubs; guides last. */
      var found = tools.concat(hubs).filter(hit);
      var starts = function (t) { return t.name.toLowerCase().indexOf(words[0]) === 0 ? 0 : t.name.toLowerCase().indexOf(words[0]) > 0 ? 1 : 2; };
      found.sort(function (a, b) { return starts(a) - starts(b); });
      var gp = pages.filter(hit);
      if (found.length) html += '<ul class="sx-lead">' + sxCard(found[0], 'sx-hero') + '</ul>';
      html += sxSection('Tools and pages', 'sx-tiles', found.slice(1, 25).map(function (t) { return sxCard(t, t.kind === 'hub' ? 'sx-hub' : 'sx-tile'); }).join(''));
      /* Guides with their own picture are picture cards too; the rest stay compact rows. */
      html += sxSection('Guides', 'sx-tiles', gp.filter(function (t) { return t.pic; }).slice(0, 18).map(function (t) { return sxCard(t, 'sx-tile'); }).join(''));
      html += sxSection(gp.some(function (t) { return t.pic; }) ? 'More guides' : 'Guides', 'sx-rows', gp.filter(function (t) { return !t.pic; }).slice(0, 20).map(sxRow).join(''));
    }
    /* In the Design Studio, its own apps, generators and quick makers come first and open right here (no page change). */
    LOCAL = [];
    if (words.length && window.LEStudio) {
      if (window.LEStudioApps) LOCAL = window.LEStudioApps.search(q, 8);
      else if (window.LE && LE.modules && LE.modules.need && !localAsked) {
        localAsked = true;
        LE.modules.need('panels2').then(function () { if (dialog && dialog.open) paintSearch(dialog.querySelector('input').value); }, function () {});
      }
      if (LOCAL.length) html = sxSection('In this studio', 'sx-rows', LOCAL.map(function (t, i) {
        return '<li class="sx-row"><a href="#" data-local="' + i + '" data-kind="studio"><b>' + escapeHtml(t.name) + '</b><span>' + escapeHtml(t.group + ' · ' + t.desc) + '</span></a></li>';
      }).join('')) + html;
    }
    body.innerHTML = html;
    /* Enter opens the first link: a studio row when there is one, so the "Enter to open" hint moves there. */
    body.classList.toggle('sx-has-local', LOCAL.length > 0);
    var n = body.querySelectorAll('a').length;
    empty.classList.toggle('hidden', n > 0);
    dialog.querySelector('.sx-try').innerHTML = words.length && !n ? tryRows(q.trim()) : '';
    body.scrollTop = 0;
    sayResults(words.length, body);
  }
  /* For screen readers: every result is an option of the box (the arrow keys speak it through aria-activedescendant), and 200 ms
     after the typing stops a polite line says how many there are and which is first. */
  var sayTimer = 0;
  function sayResults(typed, body) {
    var input = dialog.querySelector('input'), live = dialog.querySelector('.sx-live'), tries = dialog.querySelector('.sx-try-l');
    if (tries) { tries.setAttribute('role', 'listbox'); tries.setAttribute('aria-label', 'Suggestions'); }
    input.removeAttribute('aria-activedescendant');
    [].forEach.call(dialog.querySelectorAll('.sx-body ul, .sx-body li, .sx-try-l li'), function (n) { n.setAttribute('role', 'presentation'); });
    [].forEach.call(body.querySelectorAll('.sx-sec'), function (s) { s.setAttribute('role', 'group'); s.setAttribute('aria-label', s.querySelector('h3').textContent); });
    [].forEach.call(dialog.querySelectorAll('a'), function (a, i) { a.id = 'le-sx-o' + i; a.setAttribute('role', 'option'); a.setAttribute('aria-selected', 'false'); });
    clearTimeout(sayTimer);
    if (!typed) { live.textContent = ''; return; }
    sayTimer = setTimeout(function () {
      var l = body.querySelectorAll('a:not([data-kind="note"])'), note = body.querySelector('.sx-note-no p'), b = l[0] && l[0].querySelector('b');
      live.textContent = (note ? note.textContent + ' ' : '') + (l.length ? l.length + (l.length === 1 ? ' result. ' : ' results. ') + (b ? 'Best match: ' + b.textContent.trim() + '.' : '') : note ? '' : 'No tools match.');
    }, 200);
  }
  var LOCAL = [], localAsked = false;

  IT._siteSearch = { open: openSiteSearch };
})();
