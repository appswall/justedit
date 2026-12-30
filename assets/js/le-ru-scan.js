/* Kanva RU scanner (dev helper, not in the Yandex build).
   Put this file after le-ru.js in studio/index.html. It opens a small panel, switches the studio to Russian, scans every
   visible English string and walks the start gallery, every rail panel, its tabs, chips, switches and popovers.
   Results are kept in localStorage "le-ru-scan-v1" and can be copied or downloaded as JSON.

   Console API: LE.ruScan.walkTabs(), LE.ruScan.walkButtons(), LE.ruScan.scan(), LE.ruScan.stop(), LE.ruScan.report(). */
(function (global) {
  'use strict';
  var d = global.document;
  if (!d || global.LE_RU_SCAN) return;
  global.LE_RU_SCAN = true;

  var STORE = 'le-ru-scan-v1';
  var TMP_NAME = 'RU scan';

  /* Words that are names, formats or keys: they are fine in English. */
  var ALLOW = {
    justedit: 1, kanva: 1, evergrow: 1, pdf: 1, pdfs: 1, ai: 1, png: 1, jpg: 1, jpeg: 1, webp: 1, gif: 1, svg: 1,
    heic: 1, heif: 1, mp4: 1, zip: 1, jepack: 1, jerecipe: 1, kb: 1, mb: 1, gb: 1, px: 1, dpi: 1, pt: 1, cm: 1, mm: 1,
    ctrl: 1, shift: 1, alt: 1, meta: 1, cmd: 1, url: 1, html: 1, css: 1, js: 1, json: 1, sdk: 1, api: 1, qr: 1, rgb: 1,
    hex: 1, faq: 1, ios: 1, android: 1, windows: 1, mac: 1, macos: 1, linux: 1, pro: 1, ok: 1, beta: 1, ttf: 1, otf: 1,
    woff: 1, woff2: 1, emoji: 1, emojis: 1, pngs: 1, jpgs: 1, svgs: 1,
    whatsapp: 1, chatgpt: 1, gpt: 1, instagram: 1, insta: 1, facebook: 1, tiktok: 1, youtube: 1, twitter: 1, linkedin: 1,
    pinterest: 1, snapchat: 1, telegram: 1, google: 1, apple: 1, microsoft: 1, canva: 1, photoshop: 1, ilovepdf: 1,
    openverse: 1, pixabay: 1, stocksnap: 1, flickr: 1, creativecommons: 1, iphone: 1, ipad: 1, macbook: 1, pixel: 1
  };
  var JUNK = /[<>{}]|=\\?"|style=|https?:\/\/|var\(|--[a-z]|\\n|rgba?\(|data-|\.(js|css|svg|png|jpe?g|webp|gif|json|woff2?|html)(\b|$)/i;
  var SKIP_TAG = {
    SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, SVG: 1, CANVAS: 1, CODE: 1, PRE: 1, TEXTAREA: 1, KBD: 1, SAMP: 1, VAR: 1,
    HEAD: 1, TITLE: 1, OPTION: 1, OPTGROUP: 1, TEMPLATE: 1
  };
  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  var DANGER = /(delete|remove|erase|trash|clear|reset|discard|download|save|share|export|import|upload|print|install|sign|pay|buy|purchase|order|checkout|publish|send|submit|log ?in|log ?out|sign ?in|upgrade|close|cancel|done|back|undo|redo|apply|replace|new design|new project|start a design|create|make|add |insert|use |try again|retry|generate|open a |select file|choose file|continue|finish|confirm|remove background|upscale|convert|compress|удал|очист|сброс|скач|сохран|подел|печат|установ|отмен|закрыт|готово|назад|примен|замен|создат|создать|добав|встав|выбрать|попроб|продолж|загруз|оплат|опублик)/i;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function isRu() { return !!(global.LE && global.LE.i18n && global.LE.i18n.lang && global.LE.i18n.lang() === 'ru'); }
  function ruDict() { return (global.LE && global.LE.ruUI && global.LE.ruUI.dict) || {}; }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function trText(s) {
    try { return (global.LE && global.LE.ruUI && global.LE.ruUI.text) ? global.LE.ruUI.text(s) : s; }
    catch (e) { return s; }
  }

  var items = [], seen = {}, i18nList = [];
  try {
    var raw = JSON.parse(global.localStorage.getItem(STORE) || 'null');
    if (raw && raw.items) { items = raw.items; i18nList = raw.i18n || []; }
  } catch (e) {}
  function recKey(rec) { return rec.kind + '\u0001' + rec.text + '\u0001' + rec.where + '\u0001' + (rec.key || ''); }
  items.forEach(function (it) { seen[recKey(it)] = 1; });

  var saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { global.localStorage.setItem(STORE, JSON.stringify({ items: items, i18n: i18nList })); } catch (e) {}
    }, 250);
  }
  function addItem(rec) {
    rec.text = norm(rec.text);
    if (!rec.text || rec.text === TMP_NAME) return false;
    var k = recKey(rec);
    if (seen[k]) return false;
    seen[k] = 1;
    items.push(rec);
    save();
    return true;
  }

  function isCandidate(text) {
    text = norm(text);
    if (text.length < 2 || text.length > 240) return false;
    if (!/[A-Za-z]/.test(text)) return false;
    if (JUNK.test(text)) return false;
    if (/^https?:|^www\.|^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text)) return false;
    if (/^#[0-9a-f]{3,8}$/i.test(text)) return false;
    if (/^[a-z0-9_.\/:@-]+$/.test(text)) return false; /* one lowercase token or a path */
    if (/^[A-Za-z0-9_.\/-]+\.(js|css|svg|png|jpe?g|webp|gif|json|woff2?|html|pdf|zip)$/i.test(text)) return false;
    /* English only in quotes (search examples like «invoice») belongs to the Russian sentence */
    var outside = text.replace(/[«\u201c\u201e"'][^«»\u201c\u201d\u201e"']{1,80}[»\u201d\u201c"']/g, ' ');
    var words = outside.match(/[A-Za-z][A-Za-z'\u2019]+/g) || [];
    var real = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (ALLOW[w.toLowerCase()]) continue;
      if (/\d/.test(w)) continue;
      if (w.length <= 3 && w === w.toUpperCase()) continue; /* PDF, AI, OK, URL */
      real++;
    }
    return real > 0;
  }
  function covered(s) {
    var D = ruDict(), c = norm(s);
    if (hasOwn(D, c)) return true;
    return norm(trText(c)) !== c;
  }
  function emptyTranslation(s) {
    var D = ruDict(), c = norm(s);
    return hasOwn(D, c) && D[c] === '';
  }

  /* ---------- DOM scanning ---------- */
  function skipCtx(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (SKIP_TAG[n.tagName]) return true;
      if (n.id === 'le-ru-scan' || n.id === 'sx-scene' || n.id === 'sx-boot' || n.id === 'sx-pick') return true;
      if (n.getAttribute && (n.getAttribute('data-le-ru-skip') != null || n.getAttribute('contenteditable') === 'true' || n.getAttribute('data-ru-scan-skip') != null)) return true;
      /* template, preset and element cards carry content names (data samples), not interface words */
      if (n.hasAttribute && (n.hasAttribute('data-tpl') || n.hasAttribute('data-design') || n.hasAttribute('data-el-id'))) return true;
      var cn = String(n.className || '');
      if (/\b(sh-tpl|sh-card|sx-tpl-card|sx-template-card|mk-card)\b/.test(cn)) return true;
      if (/\b(sh-tpl-grid|sh-tpl-row|sh-grid|mk-row-cards)\b/.test(cn)) return true;
      if (/\b(sx-cg-root|sx-cg-card|sx-cg-grid|sx-cg-list|sx-combo|sx-tile|el-item)\b/.test(cn)) return true;
      if (/\b(ph-item|ph-strip|ph-cell|ph-more|pk-cell)\b/.test(cn)) return true;
    }
    return false;
  }
  function shown(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getClientRects ? el.getClientRects() : null;
    return !!(r && r.length);
  }
  function where(el) {
    if (!el || el.nodeType !== 1) return 'page';
    var w = [], n;
    n = el.closest && el.closest('#sx-modal'); if (n) w.push('modal');
    n = el.closest && el.closest('#sx-pop'); if (n) w.push('popover');
    if (!w.length) { n = el.closest && el.closest('dialog[open]'); if (n) w.push('dialog'); }
    if (!w.length) {
      n = el.closest && el.closest('#sx-start');
      if (n) { var v = n.querySelector('.sh[data-sh]'); w.push('start' + (v ? ':' + v.getAttribute('data-sh') : '')); }
    }
    n = el.closest && el.closest('#sx-panel');
    if (n) {
      var sx = d.getElementById('sx');
      w.push('panel:' + ((sx && sx.getAttribute('data-panel')) || '?'));
    }
    if (!w.length) {
      if (el.closest && el.closest('#sx-head')) w.push('header');
      else if (el.closest && el.closest('#sx-rail')) w.push('rail');
      else if (el.closest && el.closest('#sx-tabs')) w.push('tabs');
      else if (el.closest && el.closest('#sx-foot')) w.push('footer');
      else if (el.closest && el.closest('#sx-toast')) w.push('toast');
      else if (el.closest && el.closest('.le-appear')) w.push('appearance');
      else w.push('page');
    }
    return w.join('/');
  }

  function scanDom() {
    if (!d.body || !isRu()) return;
    try { if (global.LE && global.LE.ruUI && global.LE.ruUI.apply) global.LE.ruUI.apply(); } catch (e) {}
    var t = d.createTreeWalker(d.body, 4, null, false), n;
    while ((n = t.nextNode())) {
      var v = n.nodeValue;
      if (!v || !v.trim()) continue;
      var p = n.parentElement;
      if (!p || skipCtx(p) || !shown(p)) continue;
      var s = norm(v);
      if (!isCandidate(s)) continue;
      if (covered(s)) {
        if (emptyTranslation(s)) addItem({ text: s, kind: 'empty', where: where(p), src: 'dict-empty' });
        continue;
      }
      addItem({ text: s, kind: 'text', where: where(p), src: 'dom-text' });
    }
    var els = d.body.querySelectorAll('[title],[aria-label],[placeholder],[alt]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (skipCtx(el) || !shown(el)) continue;
      for (var a = 0; a < ATTRS.length; a++) {
        var val = el.getAttribute(ATTRS[a]);
        if (!val) continue;
        var sv = norm(val);
        if (!isCandidate(sv)) continue;
        if (covered(sv)) {
          if (emptyTranslation(sv)) addItem({ text: sv, kind: 'empty', where: where(el), src: 'attr-empty:' + ATTRS[a] });
          continue;
        }
        addItem({ text: sv, kind: 'attr', where: where(el), src: 'attr:' + ATTRS[a] });
      }
    }
    var ins = d.body.querySelectorAll('input[type="button"],input[type="submit"]');
    for (var j = 0; j < ins.length; j++) {
      var iv = norm(ins[j].value);
      if (!iv || skipCtx(ins[j]) || !shown(ins[j]) || !isCandidate(iv) || covered(iv)) continue;
      addItem({ text: iv, kind: 'attr', where: where(ins[j]), src: 'input-value' });
    }
    render();
  }

  function i18nBase() {
    var sc = d.querySelector('script[src*="le-i18n.js"]');
    if (sc && sc.src) return sc.src.replace(/le-i18n\.js.*$/, 'i18n/');
    return (d.documentElement.getAttribute('data-root') || '') + 'assets/i18n/';
  }
  function checkI18n() {
    var base = i18nBase();
    if (!global.fetch) return Promise.resolve();
    return Promise.all([
      global.fetch(base + 'en.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : {}; }),
      global.fetch(base + 'ru.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : {}; })
    ]).then(function (res) {
      var en = res[0] || {}, ru = res[1] || {};
      Object.keys(en).forEach(function (k) {
        var val = en[k], rv = ru[k], why = '';
        if (rv == null || norm(rv) === '') why = 'missing';
        else if (norm(rv) === norm(val)) why = 'same-as-en';
        if (!why) return;
        if (why === 'same-as-en' && !isCandidate(String(val))) return; /* PDF, WhatsApp and such names */
        i18nList.push({ key: k, en: String(val), reason: why });
        addItem({ text: String(val), kind: 'i18n', where: 'i18n', src: 'i18n:' + why, key: k });
      });
      save();
      render();
    }).catch(function () {});
  }

  /* ---------- UI ---------- */
  var panel, listEl, countEl, statusEl, btnWalk, btnButtons, btnScan, btnCopy, btnDl, btnClear, collapseBtn, bodyEl;
  var collapsed = false;

  function css() {
    if (d.getElementById('le-ru-scan-css')) return;
    var s = d.createElement('style');
    s.id = 'le-ru-scan-css';
    s.textContent =
      '#le-ru-scan{position:fixed;right:12px;bottom:12px;z-index:2147483646;width:340px;max-width:calc(100vw - 24px);box-sizing:border-box;font:12px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;background:#fff;border:1px solid #d0d0d6;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.28);overflow:hidden}' +
      '#le-ru-scan.lrs-collapsed{width:auto}' +
      '#le-ru-scan .lrs-head{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#1f2430;color:#fff}' +
      '#le-ru-scan .lrs-head b{flex:1;font-size:12px;font-weight:700;letter-spacing:.02em}' +
      '#le-ru-scan .lrs-head button{min-width:26px;height:24px;padding:0 7px;border:1px solid rgba(255,255,255,.28);border-radius:6px;background:transparent;color:#fff;font:inherit;cursor:pointer}' +
      '#le-ru-scan .lrs-body{padding:8px 10px 10px}' +
      '#le-ru-scan.lrs-collapsed .lrs-body{display:none}' +
      '#le-ru-scan .lrs-row{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px}' +
      '#le-ru-scan .lrs-row button{min-height:28px;padding:3px 9px;border:1px solid #c9ccd4;border-radius:7px;background:#f5f6f8;color:#111;font:inherit;cursor:pointer}' +
      '#le-ru-scan .lrs-row button:hover{background:#eceef2}' +
      '#le-ru-scan .lrs-row button.on{background:#1a7f37;border-color:#1a7f37;color:#fff}' +
      '#le-ru-scan .lrs-row button.stop{background:#b42318;border-color:#b42318;color:#fff}' +
      '#le-ru-scan .lrs-status{min-height:16px;margin-bottom:6px;color:#444;word-break:break-word}' +
      '#le-ru-scan .lrs-list{max-height:38vh;overflow:auto;border-top:1px solid #e6e7eb;padding-top:5px}' +
      '#le-ru-scan .lrs-item{padding:3px 0;border-bottom:1px solid #f0f1f4;word-break:break-word;cursor:copy}' +
      '#le-ru-scan .lrs-item small{display:block;color:#8a8f99;font-size:10px}' +
      '#le-ru-scan .lrs-more{color:#8a8f99;font-size:11px;padding-top:4px}';
    (d.head || d.documentElement).appendChild(s);
  }
  function btn(label, fn, cls) {
    var b = d.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls;
    b.addEventListener('click', fn); return b;
  }
  function row() { var r = d.createElement('div'); r.className = 'lrs-row'; return r; }

  function build() {
    css();
    panel = d.createElement('div'); panel.id = 'le-ru-scan';
    var head = d.createElement('div'); head.className = 'lrs-head';
    var title = d.createElement('b'); title.textContent = 'RU-сканер: непереведённое';
    collapseBtn = btn('\u2013', function () { collapsed = !collapsed; panel.classList.toggle('lrs-collapsed', collapsed); collapseBtn.textContent = collapsed ? '+' : '\u2013'; });
    head.appendChild(title); head.appendChild(collapseBtn); panel.appendChild(head);

    bodyEl = d.createElement('div'); bodyEl.className = 'lrs-body';
    var r1 = row();
    btnWalk = btn('Обойти вкладки', function () { if (walking) stop(); else walkTabs(); });
    btnButtons = btn('Кнопки', function () { if (walking) stop(); else walkButtons(); });
    btnScan = btn('Сканировать', function () { scanDom(); setStatus('Экран просканирован.'); });
    r1.appendChild(btnWalk); r1.appendChild(btnButtons); r1.appendChild(btnScan);
    bodyEl.appendChild(r1);

    var r2 = row();
    btnCopy = btn('Копировать ключи', copyKeys);
    btnDl = btn('Скачать JSON', downloadReport);
    btnClear = btn('Очистить', function () {
      if (!global.confirm('Очистить все найденные строки?')) return;
      items = []; seen = {}; i18nList = []; save(); render(); setStatus('Список очищен.');
    });
    r2.appendChild(btnCopy); r2.appendChild(btnDl); r2.appendChild(btnClear);
    bodyEl.appendChild(r2);

    statusEl = d.createElement('div'); statusEl.className = 'lrs-status'; statusEl.textContent = 'Жду студию…';
    bodyEl.appendChild(statusEl);

    countEl = d.createElement('div'); countEl.className = 'lrs-status'; countEl.style.fontWeight = '700';
    bodyEl.appendChild(countEl);

    listEl = d.createElement('div'); listEl.className = 'lrs-list';
    bodyEl.appendChild(listEl);

    panel.appendChild(bodyEl);
    (d.body || d.documentElement).appendChild(panel);
    render();
  }
  function setStatus(s) { if (statusEl) statusEl.textContent = s; }

  function uniqueTexts() {
    var map = {}, out = [];
    for (var i = 0; i < items.length; i++) {
      var t = items[i].text;
      if (!map[t]) { map[t] = { text: t, where: items[i].where, kind: items[i].kind, key: items[i].key || '', n: 0 }; out.push(map[t]); }
      map[t].n++;
    }
    return out;
  }
  function render() {
    if (!listEl) return;
    var uniq = uniqueTexts();
    var i18nN = items.filter(function (x) { return x.kind === 'i18n'; }).length;
    if (countEl) countEl.textContent = 'Строк: ' + uniq.length + ' (найдено ' + items.length + (i18nN ? ', ключей i18n ' + i18nN : '') + ')';
    listEl.innerHTML = '';
    var show = uniq.slice(0, 250);
    for (var i = 0; i < show.length; i++) {
      (function (it) {
        var el = d.createElement('div'); el.className = 'lrs-item';
        el.title = 'Нажмите, чтобы скопировать строку';
        el.innerHTML = '<span></span><small></small>';
        el.firstChild.textContent = it.text;
        el.lastChild.textContent = it.where + (it.key ? ' · ' + it.key : '') + (it.n > 1 ? ' · x' + it.n : '');
        el.addEventListener('click', function () { copyText(it.text); setStatus('Скопировано: ' + it.text); });
        listEl.appendChild(el);
      })(show[i]);
    }
    if (uniq.length > show.length) {
      var more = d.createElement('div'); more.className = 'lrs-more';
      more.textContent = 'Показаны первые ' + show.length + ' из ' + uniq.length + '. Полный список — в «Скачать JSON».';
      listEl.appendChild(more);
    }
  }

  /* ---------- Report ---------- */
  function buildReport() {
    var map = {}, ar = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!hasOwn(map, it.text)) { map[it.text] = ''; ar.push({ text: it.text, kind: it.kind, where: it.where, src: it.src, key: it.key || '' }); }
    }
    return {
      generated: new Date().toISOString(),
      url: global.location ? global.location.href : '',
      lang: global.LE && global.LE.i18n ? global.LE.i18n.lang() : '',
      count: ar.length,
      occurrences: items.length,
      keys: map,
      i18n: i18nList,
      items: ar
    };
  }
  function copyText(text) {
    try {
      if (global.navigator && global.navigator.clipboard && global.isSecureContext) {
        global.navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
        return;
      }
    } catch (e) {}
    fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = d.createElement('textarea'); ta.value = text;
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
    d.body.appendChild(ta); ta.select();
    try { d.execCommand('copy'); } catch (e) {}
    ta.remove();
  }
  function copyKeys() {
    var keys = buildReport().keys, out = {};
    Object.keys(keys).forEach(function (k) { out[k] = ''; });
    copyText(JSON.stringify(out, null, 2));
    setStatus('Скопированы ключи: ' + Object.keys(out).length + ' шт. (JSON с пустыми значениями)');
  }
  function downloadReport() {
    var rep = buildReport();
    var blob = new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' });
    var a = d.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ru-missing.json';
    d.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    setStatus('Скачано: ru-missing.json (' + rep.count + ' строк)');
  }

  /* ---------- Walking helpers ---------- */
  var walking = false, stopRequested = false, walkStep = 0;
  function stop() { stopRequested = true; setStatus('Останавливаю…'); }
  function updateButtons() {
    if (!btnWalk) return;
    if (walking) {
      btnWalk.textContent = 'Остановить'; btnWalk.className = 'stop';
      btnButtons.disabled = true;
    } else {
      btnWalk.textContent = 'Обойти вкладки'; btnWalk.className = '';
      btnButtons.disabled = false;
    }
  }
  function isDisabled(el) { return el.disabled || el.getAttribute('aria-disabled') === 'true'; }
  function clickable(el) { return !!el && el.isConnected && !isDisabled(el) && shown(el) && !skipCtx(el); }
  function label(el) { return norm(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || ''); }
  function sig(el) {
    var p = el.parentElement, idx = 0;
    if (p) for (var i = 0; i < p.children.length; i++) if (p.children[i] === el) { idx = i; break; }
    var keys = ['data-panel-btn', 'data-view', 'data-chip', 'data-tab', 'data-photo-tab', 'data-cat', 'data-size', 'data-cmd', 'data-s'];
    var k = [];
    for (var j = 0; j < keys.length; j++) { var v = el.getAttribute(keys[j]); if (v != null) k.push(keys[j] + '=' + v); }
    return where(el) + '|' + el.tagName + '|' + idx + '|' + k.join(',') + '|' + label(el).slice(0, 70);
  }

  async function settle(maxMs) {
    maxMs = maxMs || 700;
    return new Promise(function (resolve) {
      if (!global.MutationObserver || !d.body) { setTimeout(resolve, Math.min(maxMs, 350)); return; }
      var t0 = Date.now(), last = Date.now(), done = false;
      var mo = new MutationObserver(function () {
        if (walking && stopRequested) return;
        last = Date.now();
      });
      try { mo.observe(d.body, { childList: true, subtree: true, attributes: true, characterData: true }); }
      catch (e) { setTimeout(resolve, 250); return; }
      var iv = setInterval(function () {
        if (done) return;
        var now = Date.now();
        if (stopRequested || now - last >= 110 || now - t0 >= maxMs) { done = true; clearInterval(iv); try { mo.disconnect(); } catch (e) {} resolve(); }
      }, 50);
    });
  }
  async function waitBusy(maxMs) {
    var t0 = Date.now();
    while (Date.now() - t0 < maxMs && !stopRequested) {
      var busy = d.querySelector('#sx-start [aria-busy="true"], #sx-panel [aria-busy="true"]');
      if (!busy || !shown(busy)) return;
      await sleep(120);
    }
  }
  function hasOverlay() {
    var pop = d.getElementById('sx-pop'); if (pop && !pop.hidden && shown(pop)) return true;
    var modal = d.getElementById('sx-modal'); if (modal && !modal.hidden && shown(modal)) return true;
    if (d.querySelector('dialog[open]')) return true;
    var dlg = d.querySelector('[role="dialog"], [aria-modal="true"]');
    if (dlg && shown(dlg) && !dlg.closest('#le-ru-scan')) return true;
    return false;
  }
  function sendEsc(el) {
    try {
      (el || d.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
    } catch (e) {}
  }
  async function closeOverlays() {
    for (var i = 0; i < 4; i++) {
      if (!hasOverlay()) return;
      var dlg = d.querySelector('dialog[open]');
      if (dlg) { try { var ev = new Event('cancel', { cancelable: true }); dlg.dispatchEvent(ev); if (!ev.defaultPrevented && dlg.open) dlg.close(); } catch (e) {} }
      var modal = d.getElementById('sx-modal');
      if (modal && !modal.hidden) { try { global.LEStudio && global.LEStudio.closeModal(); } catch (e) {} }
      var pop = d.getElementById('sx-pop');
      if (pop && !pop.hidden) { try { global.LEStudio && global.LEStudio.closePop(); } catch (e) {} }
      if (hasOverlay()) {
        var ov = d.querySelector('#sx-modal:not([hidden]), #sx-pop:not([hidden]), dialog[open], [role="dialog"], [aria-modal="true"]');
        if (ov) sendEsc(ov);
        await sleep(90);
      }
      if (hasOverlay()) {
        var ov2 = d.querySelector('#sx-modal:not([hidden]), #sx-pop:not([hidden]), dialog[open], [role="dialog"], [aria-modal="true"]');
        var x = ov2 && ov2.querySelector('[data-close], .sx-pop-x, .pk-close, [aria-label="Close"], [aria-label="Закрыть"], [aria-label="Cancel"], [aria-label="Отмена"]');
        if (x && shown(x)) { try { x.click(); } catch (e) {} }
      }
      await settle(400);
    }
  }
  async function clickAndScan(el) {
    if (!el || !clickable(el)) return false;
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    var what = label(el);
    try { el.click(); } catch (e) { return false; }
    walkStep++;
    setStatus('Обход #' + walkStep + ': ' + (what ? what.slice(0, 44) : '…'));
    await settle(600);
    await waitBusy(1800);
    scanDom();
    if (hasOverlay()) {
      await settle(450);
      scanDom();
      await closeOverlays();
      await settle(300);
      scanDom();
    }
    return true;
  }

  function startVisible() { var s = d.getElementById('sx-start'); return !!(s && shown(s)); }
  async function goStartHome() {
    var s = d.getElementById('sx-start');
    if (!s || !shown(s)) return;
    var home = s.querySelector('.sh-nav-it[data-view="home"]');
    if (home && home.getAttribute('aria-current') !== 'page') {
      try { home.click(); } catch (e) {}
      await settle(500); await waitBusy(1800); scanDom();
    }
  }
  async function walkStart(seenSet) {
    if (!startVisible()) return;
    var s = d.getElementById('sx-start');
    setStatus('Экран «Старт»: разделы…');
    var views = ['home', 'templates', 'makers', 'designs'];
    for (var v = 0; v < views.length; v++) {
      if (stopRequested) return;
      var btnView = d.querySelector('#sx-start .sh-nav-it[data-view="' + views[v] + '"]');
      if (btnView && shown(btnView)) {
        if (views[v] === 'home' && btnView.getAttribute('aria-current') === 'page') {
          /* already there: just scan */
        } else {
          var sv = sig(btnView);
          if (!seenSet[sv]) { seenSet[sv] = 1; await clickAndScan(btnView); }
        }
        await waitBusy(2500); scanDom();
        /* category chips in this view */
        for (var c = 0; c < 25 && !stopRequested; c++) {
          var chips = [].slice.call(d.querySelectorAll('#sx-start .sh-chip'));
          var next = null;
          for (var i = 0; i < chips.length; i++) {
            if (!clickable(chips[i])) continue;
            var cs = sig(chips[i]);
            if (seenSet[cs]) continue;
            next = { el: chips[i], s: cs }; break;
          }
          if (!next) break;
          seenSet[next.s] = 1;
          await clickAndScan(next.el);
          await waitBusy(2500);
          await settle(500);
          scanDom();
        }
        /* menus on cards (More for …) */
        if (!stopRequested) {
          var mores = [].slice.call(d.querySelectorAll('#sx-start [aria-haspopup]'));
          for (var m = 0; m < mores.length && m < 10; m++) {
            var mb = mores[m];
            if (!clickable(mb)) continue;
            var ms = sig(mb);
            if (seenSet[ms]) continue;
            seenSet[ms] = 1;
            await clickAndScan(mb);
            await closeOverlays();
          }
        }
      }
    }
    await goStartHome();
    var home = d.querySelector('#sx-start .sh-nav-it[data-view="home"]');
    if (home && home.getAttribute('aria-current') !== 'page') {
      try { home.click(); } catch (e) {}
      await settle(500);
    }
  }

  var PANEL_NAV = '[role="tab"], .sx-tabs-row button, .sx-seg button, .sx-chip:not(.sx-chip-color), [aria-haspopup], .sx-more-item';
  function panelControls() {
    var host = d.getElementById('sx-panel');
    if (!host) return [];
    var out = [];
    function push(n) { if (n && out.indexOf(n) < 0) out.push(n); }
    var list = host.querySelectorAll(PANEL_NAV);
    for (var i = 0; i < list.length; i++) push(list[i]);
    var back = host.querySelector('#sx-panel-head [data-cmd="panelBack"]');
    if (back) push(back);
    return out;
  }
  async function walkPanel(seenSet, depth) {
    depth = depth || 0;
    if (depth > 4 || stopRequested) return;
    await closeOverlays();
    await settle(250);
    var ctrls = panelControls();
    var cands = [];
    for (var ci = 0; ci < ctrls.length; ci++) {
      var el = ctrls[ci];
      if (!clickable(el)) continue;
      var sg = sig(el);
      if (seenSet[sg]) continue;
      var isTab = el.getAttribute('role') === 'tab' || !!(el.closest && el.closest('.sx-tabs-row'));
      var isBack = el.getAttribute('data-cmd') === 'panelBack';
      var isPop = el.getAttribute('aria-haspopup') != null;
      if (!isTab && !isBack && !isPop && DANGER.test(label(el))) { seenSet[sg] = 1; continue; }
      cands.push({ el: el, sg: sg, isTab: isTab, isBack: isBack, isPop: isPop });
    }
    var tabs = cands.filter(function (x) { return x.isTab; });
    var pops = cands.filter(function (x) { return x.isPop && !x.isTab; });
    var others = cands.filter(function (x) { return !x.isTab && !x.isPop && !x.isBack; });
    var backs = cands.filter(function (x) { return x.isBack; });
    async function clickOne(item) {
      if (stopRequested || seenSet[item.sg]) return;
      seenSet[item.sg] = 1;
      await clickAndScan(item.el);
      await settle(400);
      scanDom();
      if (hasOverlay()) { await settle(300); scanDom(); await closeOverlays(); await settle(200); scanDom(); }
      await walkPanel(seenSet, depth + 1);
    }
    for (var ti = 0; ti < tabs.length && !stopRequested; ti++) await clickOne(tabs[ti]);
    for (var pi = 0; pi < pops.length && !stopRequested; pi++) {
      await clickOne(pops[pi]);
      await closeOverlays();
      await settle(200);
      scanDom();
    }
    for (var oi = 0; oi < others.length && !stopRequested; oi++) await clickOne(others[oi]);
    if (depth > 0) {
      for (var bi = 0; bi < backs.length && !stopRequested; bi++) {
        if (seenSet[backs[bi].sg]) continue;
        seenSet[backs[bi].sg] = 1;
        try { backs[bi].el.click(); } catch (e) {}
        await settle(400);
        scanDom();
        break;
      }
    }
    await closeOverlays();
    await sleep(120);
    scanDom();
  }
  async function walkRail(seenSet) {
    var ids = [];
    var btns = d.querySelectorAll('[data-panel-btn]');
    for (var i = 0; i < btns.length; i++) {
      var id = btns[i].getAttribute('data-panel-btn');
      if (id && id !== 'more' && ids.indexOf(id) < 0) ids.push(id);
    }
    for (var n = 0; n < ids.length && !stopRequested; n++) {
      var pid = ids[n];
      setStatus('Панель «' + pid + '» (' + (n + 1) + ' из ' + ids.length + ')');
      try {
        if (global.LEStudio && global.LEStudio.openPanel) global.LEStudio.openPanel(pid);
        else { var b = d.querySelector('[data-panel-btn="' + pid + '"]'); if (b) b.click(); }
      } catch (e) { continue; }
      await settle(800);
      await waitBusy(2200);
      scanDom();
      if (stopRequested) break;
      await walkPanel(seenSet);
      await closeOverlays();
    }
  }
  async function walkHeader(seenSet) {
    var list = [].slice.call(d.querySelectorAll('#sx-head [aria-haspopup], #sx-rail [aria-haspopup], #sx-tabs [aria-haspopup]'));
    for (var i = 0; i < list.length && !stopRequested; i++) {
      var el = list[i];
      if (!clickable(el)) continue;
      var sg = sig(el);
      if (seenSet[sg]) continue;
      seenSet[sg] = 1;
      await clickAndScan(el);
      await closeOverlays();
    }
  }

  function loadI18nScript() {
    if (global.LE && global.LE.i18n && global.LE.i18n.set) return Promise.resolve();
    return new Promise(function (resolve) {
      var existing = d.querySelector('script[src*="le-i18n.js"]');
      if (existing) { resolve(); return; }
      try { global.localStorage.setItem('le-lang', 'ru'); } catch (e) {}
      var sc = d.createElement('script');
      sc.src = (d.documentElement.getAttribute('data-root') || '') + 'assets/js/le-i18n.js';
      sc.onload = function () { resolve(); };
      sc.onerror = function () { resolve(); };
      (d.head || d.documentElement).appendChild(sc);
    });
  }
  async function ensureRu() {
    for (var i = 0; i < 80; i++) {
      if (global.LE && global.LE.ruUI) break;
      await sleep(100);
    }
    if (!(global.LE && global.LE.i18n && global.LE.i18n.set)) {
      await loadI18nScript();
      for (var k = 0; k < 50; k++) {
        if (global.LE && global.LE.i18n && global.LE.i18n.set) break;
        await sleep(100);
      }
    }
    if (global.LE && global.LE.i18n && global.LE.i18n.set && !isRu()) {
      try { await global.LE.i18n.set('ru'); } catch (e) {}
      await sleep(500);
    }
    try { if (global.LE && global.LE.ruUI && global.LE.ruUI.apply) global.LE.ruUI.apply(); } catch (e) {}
    return isRu();
  }
  async function waitStudio() {
    for (var i = 0; i < 200; i++) {
      var s = d.getElementById('sx-start'), sx = d.getElementById('sx'), head = d.getElementById('sx-head');
      if (global.LEStudio && sx && s && !s.hidden && shown(s)) break;
      if (global.LEStudio && sx && head && shown(head) && !sx.classList.contains('is-start')) break;
      await sleep(150);
    }
    if (global.LE_START_FEED_READY && global.LE_START_FEED_READY.then) {
      try { await Promise.race([global.LE_START_FEED_READY, sleep(7000)]); } catch (e) {}
    }
    await sleep(900);
  }

  async function walkTabs() {
    if (walking) return;
    walking = true; stopRequested = false; walkStep = 0; updateButtons();
    try {
      await ensureRu();
      await waitStudio();
      scanDom();
      var seenSet = {};
      if (!isRu()) { setStatus('Не удалось включить русский язык.'); return; }
      if (startVisible()) {
        await walkStart(seenSet);
        /* open a temporary blank design so the editor rail and its panels can be walked */
        setStatus('Открываю временный макет для обхода панелей…');
        var before = '';
        try { before = global.localStorage.getItem('le-studio-last') || ''; } catch (e) {}
        var t0 = Date.now();
        try { if (global.LEStudio && global.LEStudio.newDesign) global.LEStudio.newDesign(1080, 1080, TMP_NAME); } catch (e) {}
        await settle(1200); await sleep(700);
        var tmpId = '';
        try { tmpId = global.localStorage.getItem('le-studio-last') || ''; if (tmpId === before) tmpId = ''; } catch (e) {}
        scanDom();
        if (!stopRequested) await walkRail(seenSet);
        if (!stopRequested) await walkHeader(seenSet);
        if (!stopRequested) {
          /* back to the start screen and remove the temporary design */
          try { global.LEStudio && global.LEStudio.showStart && global.LEStudio.showStart(); } catch (e) {}
          await settle(600);
          try {
            var list = await global.LE.project.list();
            var kill = (list || []).filter(function (p) {
              if (!p) return false;
              if (tmpId && p.id === tmpId) return true;
              var ts = p.updatedAt || p.createdAt || p.savedAt || 0;
              return p.name === TMP_NAME && ts >= t0 - 1500;
            });
            for (var k = 0; k < kill.length; k++) { try { await global.LE.project.remove(kill[k].id); } catch (e) {} }
          } catch (e) {}
          try { global.LEStudio && global.LEStudio.showStart && global.LEStudio.showStart(); } catch (e) {}
          await settle(700);
          scanDom();
        }
      } else {
        await walkRail(seenSet);
        if (!stopRequested) await walkHeader(seenSet);
        scanDom();
      }
      setStatus(stopRequested ? 'Остановлено. Найдено строк: ' + uniqueTexts().length : 'Обход завершён. Найдено строк: ' + uniqueTexts().length);
    } catch (e) {
      setStatus('Ошибка обхода: ' + ((e && e.message) || e));
    } finally {
      walking = false; stopRequested = false; updateButtons(); render(); save();
    }
  }

  function safeButton(el) {
    if (!clickable(el) || el.closest('#le-ru-scan')) return false;
    if (el.closest('.sh-card, .sh-tpl, .sx-size-card, .sh-resume-btn, .sx-template-card, .mk-card, .sh-grid, .sh-row, .sh-search')) return false;
    if (el.hasAttribute('data-start') || el.hasAttribute('data-s') || el.hasAttribute('data-act="photo"') || el.hasAttribute('data-act="privacy"') || el.hasAttribute('data-tpl')) return false;
    if (el.getAttribute('data-cmd') && /^(download|delete|share|undo|redo|export|newDesign|openPhoto|importProject)/i.test(el.getAttribute('data-cmd'))) return false;
    var t = label(el);
    if (DANGER.test(t)) return false;
    return true;
  }
  async function walkButtons() {
    if (walking) return;
    walking = true; stopRequested = false; walkStep = 0; updateButtons();
    try {
      await ensureRu();
      await waitStudio();
      scanDom();
      if (!isRu()) { setStatus('Не удалось включить русский язык.'); return; }
      var seenSet = {};
      var max = 180, t0 = Date.now();
      var startedInEditor = !startVisible();
      var startedInStart = startVisible();
      for (var i = 0; i < max && !stopRequested && Date.now() - t0 < 210000; i++) {
        var all = [].slice.call(d.querySelectorAll('#sx button, #sx-start button, #sx-pop button, #sx-modal button, dialog button, [role="button"]'));
        var next = null;
        for (var j = 0; j < all.length; j++) {
          var el = all[j];
          if (!safeButton(el)) continue;
          var sg = sig(el);
          if (seenSet[sg]) continue;
          next = { el: el, s: sg }; break;
        }
        if (!next) break;
        seenSet[next.s] = 1;
        var wasStart = startVisible();
        await clickAndScan(next.el);
        if (startedInEditor) {
          if (startVisible()) {
            await settle(300); scanDom();
            try { if (global.LEStudio && global.LEStudio.newDesign) global.LEStudio.newDesign(1080, 1080, TMP_NAME); } catch (e) {}
            await settle(900); await sleep(400);
            scanDom();
          }
        } else if (startedInStart) {
          if (!startVisible()) {
            await settle(300); scanDom();
            try { global.LEStudio && global.LEStudio.showStart && global.LEStudio.showStart(); } catch (e) {}
            await settle(600); scanDom();
          }
        } else {
          if (wasStart && !startVisible()) {
            try { global.LEStudio && global.LEStudio.showStart && global.LEStudio.showStart(); } catch (e) {}
            await settle(500);
            scanDom();
          } else if (startVisible()) {
            await goStartHome();
          }
        }
        await closeOverlays();
      }
      /* remove temporary designs created during the walk */
      if (startedInEditor) {
        try {
          var list = await global.LE.project.list();
          var kill = (list || []).filter(function (p) {
            if (!p) return false;
            var ts = p.updatedAt || p.createdAt || p.savedAt || 0;
            return p.name === TMP_NAME && ts >= t0 - 1500;
          });
          for (var k = 0; k < kill.length; k++) { try { await global.LE.project.remove(kill[k].id); } catch (e) {} }
        } catch (e) {}
      } else {
        try { global.LEStudio && global.LEStudio.showStart && global.LEStudio.showStart(); } catch (e) {}
        await settle(500);
        scanDom();
      }
      await closeOverlays();
      setStatus(stopRequested ? 'Остановлено. Найдено строк: ' + uniqueTexts().length : 'Кнопки пройдены. Найдено строк: ' + uniqueTexts().length);
    } catch (e) {
      setStatus('Ошибка обхода: ' + ((e && e.message) || e));
    } finally {
      walking = false; stopRequested = false; updateButtons(); render(); save();
    }
  }

  /* ---------- Watching new screens after the walk ---------- */
  var mo = null, scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(function () { scanTimer = 0; if (isRu()) scanDom(); }, 450);
  }
  function inOurs(node) {
    var el = node && (node.nodeType === 1 ? node : node.parentNode);
    return !!(el && el.closest && el.closest('#le-ru-scan'));
  }
  function startObserver() {
    if (mo || !global.MutationObserver || !d.body) return;
    mo = new global.MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) if (!inOurs(list[i].target)) { scheduleScan(); return; }
    });
    try { mo.observe(d.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder', 'alt'] }); } catch (e) {}
  }

  async function boot() {
    if (d.readyState === 'loading') { d.addEventListener('DOMContentLoaded', boot); return; }
    build();
    startObserver();
    try { await ensureRu(); } catch (e) {}
    checkI18n();
    var t0 = Date.now();
    await waitStudio();
    if (!isRu()) { setStatus('Включите русский язык в приложении и нажмите «Сканировать».'); return; }
    setStatus('Автообход… (' + Math.round((Date.now() - t0) / 1000) + ' с)');
    walkTabs();
  }

  global.LE = global.LE || {};
  global.LE.ruScan = {
    scan: function () { scanDom(); return buildReport(); },
    walkTabs: function () { return walkTabs(); },
    walkButtons: function () { return walkButtons(); },
    stop: stop,
    report: buildReport,
    unique: uniqueTexts,
    items: function () { return items.slice(); }
  };
  boot();
})(typeof window !== 'undefined' ? window : this);
