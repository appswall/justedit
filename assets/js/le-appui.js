/* Kanva: app-styled controls instead of browser windows (Yandex Games moderation).
   - Every native <select> opens an app menu (the browser's own picker is never shown).
   - LE.appUI.confirm(text) -> Promise<boolean> shows an app dialog instead of window.confirm.
   The select keeps its value, its options and its change events: code that listens to change works as before. */
(function (global) {
  'use strict';
  var d = global.document;
  if (!d) return;
  var LE = global.LE = global.LE || {};
  if (LE.appUI) return;

  var CSS =
    '.le-appsel{position:fixed;z-index:2147483000;box-sizing:border-box;min-width:160px;max-width:min(360px,calc(100vw - 16px));max-height:min(60vh,420px);overflow:auto;padding:6px;border-radius:14px;background:var(--surface,#fff);color:var(--ink,#16181d);border:1px solid var(--line,rgba(0,0,0,.12));box-shadow:var(--shadow-lg,0 12px 32px rgba(0,0,0,.22));font:14px/1.35 var(--font,system-ui,-apple-system,Segoe UI,sans-serif)}' +
    '.le-appsel-item{display:flex;align-items:center;width:100%;min-height:42px;padding:8px 12px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}' +
    '.le-appsel-item.is-sel{font-weight:700;background:var(--hover,rgba(0,0,0,.06))}' +
    '.le-appsel-item:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--primary,#3f67d9)}' +
    '@media (hover:hover){.le-appsel-item:hover{background:var(--hover,rgba(0,0,0,.06))}}' +
    '.le-appdlg-back{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.42)}' +
    '.le-appdlg{width:min(420px,100%);box-sizing:border-box;padding:20px;border-radius:18px;background:var(--surface,#fff);color:var(--ink,#16181d);border:1px solid var(--line,rgba(0,0,0,.12));box-shadow:var(--shadow-lg,0 16px 40px rgba(0,0,0,.25));font:15px/1.45 var(--font,system-ui,-apple-system,Segoe UI,sans-serif)}' +
    '.le-appdlg-msg{margin:0 0 18px;white-space:pre-wrap;overflow-wrap:anywhere}' +
    '.le-appdlg-row{display:flex;justify-content:flex-end;gap:8px}' +
    '.le-appdlg-row button{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid var(--line,rgba(0,0,0,.16));background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}' +
    '.le-appdlg-row .le-appdlg-ok{background:var(--primary,#3f67d9);border-color:transparent;color:#fff}';

  function ensureCss() {
    if (d.getElementById('le-appui-css')) return;
    var s = d.createElement('style');
    s.id = 'le-appui-css';
    s.textContent = CSS;
    d.head.appendChild(s);
  }

  /* ---------- select popup ---------- */
  var pop = null, owner = null, openedAt = 0;

  function close(back) {
    if (!pop) return;
    if (owner) owner.setAttribute('aria-expanded', 'false');
    pop.remove();
    pop = null;
    if (back && owner && owner.isConnected) { try { owner.focus({ preventScroll: true }); } catch (e) {} }
    owner = null;
  }

  function pick(sel, opt) {
    var v = opt.value;
    close(false);
    if (sel.value === v) return;
    sel.value = v;
    try { sel.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
  }

  function keyNav(e) {
    if (!pop) return;
    var items = [].slice.call(pop.querySelectorAll('.le-appsel-item'));
    var i = items.indexOf(d.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') { e.preventDefault(); close(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      var n = e.key === 'ArrowDown' ? i + 1 : i - 1;
      if (n < 0) n = items.length - 1;
      if (n >= items.length) n = 0;
      if (items[n]) items[n].focus();
      return;
    }
    if (e.key === 'Enter' && i >= 0) { e.preventDefault(); e.stopPropagation(); items[i].click(); }
  }

  function open(sel) {
    if (pop && owner === sel) return;
    if (pop) close(false);
    ensureCss();
    owner = sel;
    openedAt = Date.now();
    pop = d.createElement('div');
    pop.className = 'le-appsel';
    pop.setAttribute('role', 'listbox');
    pop.setAttribute('aria-label', sel.getAttribute('aria-label') || 'Choose an option');
    var list = [].slice.call(sel.options || []);
    var group = '';
    list.forEach(function (o) {
      if (o.parentNode && o.parentNode.tagName === 'OPTGROUP') group = o.parentNode.label || '';
      if (o.disabled) return;
      var b = d.createElement('button');
      b.type = 'button';
      b.className = 'le-appsel-item' + (o.selected ? ' is-sel' : '');
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', o.selected ? 'true' : 'false');
      b.textContent = o.textContent;
      b.onclick = function () { pick(sel, o); };
      pop.appendChild(b);
    });
    d.body.appendChild(pop);
    var r = sel.getBoundingClientRect();
    var w = pop.offsetWidth, h = pop.offsetHeight;
    var left = Math.max(8, Math.min(r.left, (global.innerWidth || 1024) - w - 8));
    var top = r.bottom + 6;
    if (top + h > (global.innerHeight || 768) - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    sel.setAttribute('aria-expanded', 'true');
    var cur = pop.querySelector('.le-appsel-item.is-sel') || pop.querySelector('.le-appsel-item');
    if (cur) try { cur.focus({ preventScroll: true }); } catch (e) {}
  }

  function onOpen(e) {
    var t = e.target;
    var sel = t && t.closest ? t.closest('select') : null;
    if (!sel || sel.disabled || sel.multiple || sel.size > 1) return;
    if (pop && owner === sel) { e.preventDefault(); e.stopPropagation(); return; }
    if (Date.now() - openedAt < 120 && !pop) return;
    e.preventDefault();
    e.stopPropagation();
    open(sel);
  }

  d.addEventListener('mousedown', onOpen, true);
  d.addEventListener('touchstart', onOpen, { capture: true, passive: false });
  d.addEventListener('keydown', function (e) {
    if (pop) { keyNav(e); return; }
    var t = e.target;
    if (!t || t.tagName !== 'SELECT' || t.disabled || t.multiple || t.size > 1) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation(); open(t);
    }
  }, true);
  d.addEventListener('pointerdown', function (e) {
    if (!pop) return;
    if (e.target === pop || (pop.contains && pop.contains(e.target))) return;
    close(false);
  }, true);
  global.addEventListener('resize', function () { close(false); });
  global.addEventListener('scroll', function (e) { if (pop && e.target !== pop) close(false); }, true);

  /* ---------- confirm dialog ---------- */
  function confirm(text, opts) {
    return new Promise(function (resolve) {
      ensureCss();
      opts = opts || {};
      var prev = d.activeElement;
      var back = d.createElement('div');
      back.className = 'le-appdlg-back';
      var box = d.createElement('div');
      box.className = 'le-appdlg';
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-modal', 'true');
      var msg = d.createElement('p');
      msg.className = 'le-appdlg-msg';
      msg.textContent = String(text == null ? '' : text);
      var row = d.createElement('div');
      row.className = 'le-appdlg-row';
      var no = d.createElement('button');
      no.type = 'button'; no.textContent = opts.cancel || 'Cancel';
      var ok = d.createElement('button');
      ok.type = 'button'; ok.className = 'le-appdlg-ok'; ok.textContent = opts.ok || 'OK';
      row.appendChild(no); row.appendChild(ok);
      box.appendChild(msg); box.appendChild(row);
      back.appendChild(box);
      function done(v) {
        d.removeEventListener('keydown', onKey, true);
        back.remove();
        if (prev && prev.isConnected) { try { prev.focus({ preventScroll: true }); } catch (e) {} }
        resolve(v);
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
        else if (e.key === 'Enter' && d.activeElement === ok) { e.preventDefault(); done(true); }
      }
      no.onclick = function () { done(false); };
      ok.onclick = function () { done(true); };
      back.addEventListener('mousedown', function (e) { if (e.target === back) done(false); });
      d.addEventListener('keydown', onKey, true);
      d.body.appendChild(back);
      try { ok.focus({ preventScroll: true }); } catch (e) { ok.focus(); }
    });
  }

  LE.appUI = { confirm: confirm, closeSelect: close };
})(typeof window !== 'undefined' ? window : this);
