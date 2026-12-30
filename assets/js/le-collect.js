/* Kanva translation collector (dev helper).
   Floating button that records text still in English while the interface runs in Russian.
   Enable: open any page with ?collect=1, or run localStorage.setItem('le-collect','1') then reload.
   Disable: localStorage.removeItem('le-collect') then reload, or use the toggle in the panel.
   Collected items are kept in localStorage 'le-collected' and can be copied as JSON. */
(function (global) {
  'use strict';
  var d = global.document;
  if (!d) return;

  function hasLatin(s) { return /[A-Za-z]/.test(s || ''); }

  /* candidate filter: drop code/CSS/URLs/ids and other non-UI noise */
  var JUNK = /[<>{}]|=\"|style=|https?:\/\/|var\(|--[a-z]|\\n|px\b|rgba?\(|#[0-9a-f]{3}|data-|\.js\b|\.css\b|\.svg\b|\.png\b|\.json\b|:\s*$/i;
  function isJunk(text) {
    if (!text) return true;
    if (JUNK.test(text)) return true;
    if (/^[A-Z0-9_.\/:-]+$/.test(text)) return true;       /* identifiers / paths */
    if (/^[a-z][a-z0-9-]*$/.test(text)) return true;       /* single lowercase token */
    if (/^[A-Z][a-zA-Z0-9_-]*$/.test(text) && text.length < 4) return true;
    return false;
  }
  function isCandidate(text) {
    text = String(text || '').trim();
    if (!text || text.length < 2 || text.length > 240) return false;
    if (!hasLatin(text)) return false;
    if (isJunk(text)) return false;
    /* must look like a UI string: start with capital/quote/paren or contain a space */
    if (!/^[A-Z0-9"'‘“(\[]/.test(text) && !/\s/.test(text)) return false;
    return true;
  }

  function page() {
    try { return (global.location.pathname || '') + (global.location.hash ? global.location.hash.slice(0, 80) : ''); }
    catch (e) { return ''; }
  }
  function load() {
    try { return JSON.parse(global.localStorage.getItem('le-collected') || '[]'); } catch (e) { return []; }
  }
  function save(items) { try { global.localStorage.setItem('le-collected', JSON.stringify(items)); } catch (e) {} }

  var enabled = false;
  try {
    if (global.localStorage.getItem('le-collect') === '1') enabled = true;
  } catch (e) {}
  try {
    var q = new URLSearchParams(global.location.search || '');
    if (q.get('collect') === '1') { enabled = true; try { global.localStorage.setItem('le-collect', '1'); } catch (e) {} }
  } catch (e) {}

  function clean(list) {
    var out = [], seen = {};
    for (var i = 0; i < (list || []).length; i++) {
      var it = list[i] || {};
      var t = String(it.text || '').trim();
      if (!isCandidate(t)) continue;
      if (/\[dom-(text|attr)/.test(t)) continue; /* drop previous artifact entries */
      var src = it.src || 'unknown';
      var pg = it.page || '';
      var k = t + '\u0001' + src + '\u0001' + pg;
      if (seen[k]) continue;
      seen[k] = 1;
      out.push({ text: t, page: pg, src: src, time: it.time || Date.now() });
    }
    return out;
  }

  var items = clean(load());
  var seen = {};
  for (var i = 0; i < items.length; i++) seen[items[i].text + '\u0001' + items[i].src + '\u0001' + items[i].page] = 1;

  function keyOf(text, meta) {
    return text + '\u0001' + ((meta && meta.src) || 'unknown') + '\u0001' + page();
  }

  function add(text, meta) {
    if (!enabled) return;
    text = String(text || '').trim();
    if (!isCandidate(text)) return;
    if (/\[dom-(text|attr)/.test(text)) return;
    var src = (meta && meta.src) || 'unknown';
    var k = keyOf(text, meta);
    if (seen[k]) return;
    seen[k] = 1;
    var rec = { text: text, page: page(), src: src, time: Date.now() };
    items.push(rec);
    save(items);
    render();
    renderList();
  }

  /* ---------- collector UI detection ---------- */
  function inCollector(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || el.nodeType !== 1) return false;
    if (el.id === 'le-collect-css') return true;
    try {
      if (typeof el.closest === 'function' && el.closest('.le-collect')) return true;
    } catch (e) {}
    for (var p = el; p && p.nodeType === 1; p = p.parentNode) {
      if (p.id === 'le-collect-css') return true;
      if (p.className && /\ble-collect\b/.test(String(p.className))) return true;
    }
    return false;
  }

  /* ---------- UI ---------- */
  var panel = null, countEl = null, listEl = null, open = false;
  function css() {
    if (d.getElementById('le-collect-css')) return;
    var s = d.createElement('style'); s.id = 'le-collect-css';
    s.textContent = '.le-collect{position:fixed;right:12px;bottom:12px;z-index:2147483647;font:13px/1.4 system-ui,sans-serif}' +
      '.le-collect-btn{min-width:52px;height:40px;padding:0 12px;border-radius:20px;border:1px solid #ccc;background:#111;color:#fff;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,.3)}' +
      '.le-collect-panel{display:none;position:fixed;right:12px;bottom:60px;width:320px;max-height:60vh;overflow:auto;background:#fff;color:#111;border:1px solid #ccc;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);padding:10px}' +
      '.le-collect-panel.open{display:block}' +
      '.le-collect-panel h4{margin:0 0 8px;font-size:14px}' +
      '.le-collect-panel button{margin:2px;padding:4px 8px;border:1px solid #ccc;border-radius:6px;background:#f5f5f5;cursor:pointer;font:inherit}' +
      '.le-collect-panel .row{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}' +
      '.le-collect-panel .item{font-size:12px;padding:2px 0;border-bottom:1px solid #eee;word-break:break-word}' +
      '.le-collect-toggle.on{background:#1a7f37;color:#fff;border-color:#1a7f37}' +
      '.le-collect-toggle.off{background:#b42318;color:#fff;border-color:#b42318}';
    (d.head || d.documentElement).appendChild(s);
  }

  function render() {
    if (!countEl) return;
    countEl.textContent = items.length;
  }

  function uniqueTexts() {
    var set = {}, out = [];
    for (var i = 0; i < items.length; i++) {
      var t = items[i].text;
      if (!set[t]) { set[t] = 1; out.push(t); }
    }
    return out;
  }

  function build() {
    css();
    var wrap = d.createElement('div'); wrap.className = 'le-collect';
    var btn = d.createElement('button'); btn.className = 'le-collect-btn'; btn.type = 'button';
    btn.textContent = '\uD83D\uDD0D '; countEl = d.createElement('span'); countEl.textContent = items.length; btn.appendChild(countEl);
    btn.addEventListener('click', function () { open = !open; panel.classList.toggle('open', open); });
    wrap.appendChild(btn);

    panel = d.createElement('div'); panel.className = 'le-collect-panel';
    var h = d.createElement('h4'); h.textContent = '\u0421\u0431\u043e\u0440 \u043d\u0435\u043f\u0435\u0440\u0435\u0432\u0435\u0434\u0451\u043d\u043d\u043e\u0433\u043e'; panel.appendChild(h);

    var row = d.createElement('div'); row.className = 'row';
    var tog = d.createElement('button'); tog.className = 'le-collect-toggle ' + (enabled ? 'on' : 'off');
    tog.textContent = enabled ? '\u0417\u0430\u043f\u0438\u0441\u044c \u0432\u043a\u043b' : '\u0417\u0430\u043f\u0438\u0441\u044c \u0432\u044b\u043a\u043b';
    tog.addEventListener('click', function () {
      enabled = !enabled;
      try { if (enabled) global.localStorage.setItem('le-collect', '1'); else global.localStorage.removeItem('le-collect'); } catch (e) {}
      tog.className = 'le-collect-toggle ' + (enabled ? 'on' : 'off');
      tog.textContent = enabled ? '\u0417\u0430\u043f\u0438\u0441\u044c \u0432\u043a\u043b' : '\u0417\u0430\u043f\u0438\u0441\u044c \u0432\u044b\u043a\u043b';
      if (enabled) scheduleScan();
    });
    row.appendChild(tog);

    var scan = d.createElement('button'); scan.textContent = '\u0421\u043a\u0430\u043d\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u0441\u0442\u0440\u0430\u043d\u0438\u0446\u0443';
    scan.addEventListener('click', function () { scanPage(); });
    row.appendChild(scan);

    var copy = d.createElement('button'); copy.textContent = '\u041a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u0442\u044c JSON';
    copy.addEventListener('click', function () {
      var text = JSON.stringify(items, null, 2);
      if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
        global.navigator.clipboard.writeText(text).then(function () { alert('\u0421\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u043e: ' + items.length); }).catch(function () { fallbackCopy(text); });
      } else fallbackCopy(text);
    });
    row.appendChild(copy);

    var copyu = d.createElement('button'); copyu.textContent = '\u0422\u043e\u043b\u044c\u043a\u043e \u0442\u0435\u043a\u0441\u0442\u044b';
    copyu.addEventListener('click', function () {
      var text = uniqueTexts().join('\n');
      if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
        global.navigator.clipboard.writeText(text).then(function () { alert('\u0423\u043d\u0438\u043a\u0430\u043b\u044c\u043d\u044b\u0445: ' + uniqueTexts().length); }).catch(function () { fallbackCopy(text); });
      } else fallbackCopy(text);
    });
    row.appendChild(copyu);

    var clear = d.createElement('button'); clear.textContent = '\u041e\u0447\u0438\u0441\u0442\u0438\u0442\u044c';
    clear.addEventListener('click', function () {
      if (!confirm('\u041e\u0447\u0438\u0441\u0442\u0438\u0442\u044c \u0432\u0441\u0435 \u0441\u043e\u0431\u0440\u0430\u043d\u043d\u044b\u0435?')) return;
      items = []; seen = {}; save(items); render(); renderList();
    });
    row.appendChild(clear);
    panel.appendChild(row);

    listEl = d.createElement('div');
    panel.appendChild(listEl);
    wrap.appendChild(panel);
    d.body.appendChild(wrap);
    renderList();
  }

  function fallbackCopy(text) {
    var ta = d.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    d.body.appendChild(ta); ta.select();
    try { d.execCommand('copy'); alert('\u0421\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u043e: ' + items.length); } catch (e) { alert('\u0421\u043a\u043e\u043f\u0438\u0440\u0443\u0439\u0442\u0435 \u0432\u0440\u0443\u0447\u043d\u0443\u044e'); }
    ta.remove();
  }

  function renderList() {
    if (!listEl) return;
    listEl.innerHTML = '';
    var show = items.slice(-80).reverse();
    for (var i = 0; i < show.length; i++) {
      var el = d.createElement('div'); el.className = 'item';
      el.textContent = show[i].text + '  [' + show[i].src + ']';
      listEl.appendChild(el);
    }
    var more = d.createElement('div'); more.className = 'item'; more.style.color = '#888';
    more.textContent = '\u041f\u043e\u043a\u0430\u0437\u0430\u043d\u044b \u043f\u043e\u0441\u043b\u0435\u0434\u043d\u0438\u0435 ' + show.length + ' \u0438\u0437 ' + items.length + ' (\u0443\u043d\u0438\u043a. ' + uniqueTexts().length + ')';
    listEl.appendChild(more);
  }

  /* ---------- scanning ---------- */
  function scanNode(node) {
    if (!node || inCollector(node)) return;
    if (node.nodeType === 3) {
      if (inCollector(node.parentNode)) return;
      var t = node.nodeValue.trim();
      if (t && isCandidate(t)) add(t, { src: 'dom-text' });
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG' || tag === 'CANVAS' || tag === 'CODE' || tag === 'TEXTAREA' || tag === 'PRE' || tag === 'KBD' || tag === 'SAMP' || tag === 'VAR') return;
    if (inCollector(node)) return;
    /* skip template/content galleries to reduce noise */
    try {
      if (node.getAttribute && node.getAttribute('data-collect') === 'off') return;
      var cls = String(node.className || '');
      if (/\b(template|templates|thumb|thumbnail|preview|gallery|card-list|catalog|designs|makers|grid)\b/i.test(cls) && node.children && node.children.length > 6) return;
      try { var id = String(node.id || ''); if (/template|gallery|catalog/i.test(id) && node.children && node.children.length > 6) return; } catch (e) {}
    } catch (e) {}
    var attrs = ['title', 'aria-label', 'placeholder', 'alt'];
    for (var i = 0; i < attrs.length; i++) {
      var v = node.getAttribute && node.getAttribute(attrs[i]);
      if (v) { v = v.trim(); if (v && isCandidate(v)) add(v, { src: 'dom-attr:' + attrs[i] }); }
    }
    for (var c = node.firstChild; c; c = c.nextSibling) scanNode(c);
  }
  function scanPage() { scanNode(d.body || d.documentElement); render(); renderList(); }

  var scanTimer = null;
  function scheduleScan() {
    if (!enabled) return;
    if (scanTimer) return;
    scanTimer = setTimeout(function () { scanTimer = null; try { scanPage(); } catch (e) {} }, 600);
  }

  /* ---------- auto-scan dynamic DOM ---------- */
  var mo = null;
  function startObserver() {
    if (mo || !global.MutationObserver) return;
    mo = new global.MutationObserver(function () { scheduleScan(); });
    try { mo.observe(d.documentElement || d.body, { childList: true, subtree: true, characterData: true }); } catch (e) {}
  }
  function startListeners() {
    try { d.addEventListener('click', scheduleScan, true); } catch (e) {}
    try { d.addEventListener('focusin', scheduleScan, true); } catch (e) {}
    try { d.addEventListener('keyup', scheduleScan, true); } catch (e) {}
    try { global.addEventListener('hashchange', scheduleScan); } catch (e) {}
    try { global.addEventListener('popstate', scheduleScan); } catch (e) {}
  }

  global.LE_COLLECT = { enabled: function () { return enabled; }, add: add, items: items, scan: scanPage, render: render, schedule: scheduleScan, unique: uniqueTexts };

  function boot() {
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot2); else boot2();
  }
  function boot2() {
    try { build(); } catch (e) {}
    startObserver();
    startListeners();
    if (enabled) { setTimeout(scanPage, 1500); setTimeout(scheduleScan, 3000); }
  }
  boot();
})(typeof window !== 'undefined' ? window : this);