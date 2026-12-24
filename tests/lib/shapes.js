/* Screen shapes: the sizes people really have, and four checks that say whether a page works on them.
 *
 *   const shapes = require('./lib/shapes');
 *   const page = await shapes.open(browser, base, '/studio/', shapes.TOUCH[0]);
 *   const bad = await shapes.walk(page, shapes.TOUCH, { surface: 'studio, Text open', targets: '#sx-head, #sx-tabs' });
 *   h.assert(!bad.length, shapes.say(bad));
 *
 * One page is opened once per kind of pointer (finger or mouse) and resized through the list, which takes about half a
 * second a shape. The checks (audit):
 *   sideways  the page does not scroll sideways
 *   outside   no control lies outside the window, unless it can be scrolled to
 *   covered   no control lies under another one (a control in a list that scrolls is first scrolled clear)
 *   small     fingers only: a control can be hit within 44 x 44 px. Only inside `targets` (a selector), because lists
 *             in panels have rules of their own (docs/UI-CRAFT.md)
 * and a fifth where it is asked for:
 *   spill     a control's words and icon stay inside its own box. Only inside `fits` (a selector): a list squeezed
 *             until each label ran into the next icon, and a tab that cut its own word, passed the other four
 *
 * Known exceptions go in `allow`, one short list per test, each with a reason:
 *   { check: 'small', at: '.sx-tb-size input', shape: /^280x/, why: 'the number is typed, the pair of buttons is 44 px' }
 * `at` is a selector the control matches (or sits in); `shape` and `check` narrow it down.
 */
'use strict';

const shape = (w, h, touch) => ({ name: w + 'x' + h, w, h, touch });
/* Fingers: a closed fold, small and usual phones, large phones, phones on their side, an open fold, tablets both ways. */
const TOUCH = [[280, 653], [320, 568], [340, 740], [360, 740], [375, 667], [390, 844], [412, 915], [430, 932],
  [568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [932, 430],
  [600, 960], [717, 512], [768, 1024], [820, 1180], [1024, 768], [1024, 1366]].map((s) => shape(s[0], s[1], true));
/* A mouse: laptops, a half window, a laptop at 200 % zoom, square, and wide screens. */
const MOUSE = [[640, 360], [683, 384], [1000, 1000], [1024, 600], [1280, 560], [1280, 720], [1366, 768], [1440, 900],
  [1920, 1080], [2560, 1080], [3440, 1440], [3840, 2160]].map((s) => shape(s[0], s[1], false));

const pick = (list, names) => names.map((n) => { const s = list.find((x) => x.name === n); if (!s) throw new Error('No shape called ' + n); return s; });

function context(s, opts) {
  return Object.assign({ viewport: { width: s.w, height: s.h }, screen: { width: s.w, height: s.h }, isMobile: s.touch, hasTouch: s.touch }, opts || {});
}
/* A page at this shape, with its pointer. opts: more for the browser context; opts.theme: 'light' | 'dark' (the site's own). */
function open(browser, base, url, s, opts) {
  const h = require('./harness'), o = context(s, opts), theme = o.theme;
  delete o.theme;
  return theme ? h.openTheme(browser, base, url, 'desktop', theme, o) : h.open(browser, base, url, 'desktop', o);
}

/* Runs in the page. */
function auditPage(o) {
  const W = innerWidth, H = innerHeight, de = document.documentElement, out = [];
  const CTRL = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=slider], [role=menuitem]';
  const name = (e) => {
    const t = (e.getAttribute('aria-label') || e.innerText || e.title || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 32);
    const c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return e.tagName.toLowerCase() + (e.id ? '#' + e.id : c) + (t ? ' "' + t + '"' : '');
  };
  const box = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round).join(',');
  const allowed = (check, e) => (o.allow || []).some((a) => (!a.check || a.check === check) && (!a.at || (e && e.closest(a.at))));
  const put = (check, e, detail) => { if (!allowed(check, e)) out.push({ check, what: e ? name(e) : 'page', detail }); };

  /* 1. sideways */
  const wide = Math.max(de.scrollWidth, document.body.scrollWidth);
  if (wide > W + 1 || W > screen.width + 1) put('sideways', null, 'the page is ' + Math.max(wide, W) + ' px wide in a ' + Math.min(W, screen.width) + ' px window');

  const seen = (e) => { if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; const r = e.getBoundingClientRect(); return r.width >= 2 && r.height >= 2; };
  /* what is left of a control after the boxes it sits in cut it, and which way it can be scrolled */
  const clip = (e) => {
    const r = e.getBoundingClientRect(), b = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    let x = false, y = false, pos = getComputedStyle(e).position;
    for (let p = e.parentElement; p && p !== de; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (pos === 'fixed' || (pos === 'absolute' && c.position === 'static')) continue;
      if (/auto|scroll/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1) x = true;
      if (/auto|scroll/.test(c.overflowY) && p.scrollHeight > p.clientHeight + 1) y = true;
      if (p !== document.body) {
        const q = p.getBoundingClientRect();
        if (c.overflowX !== 'visible') { b.l = Math.max(b.l, q.left); b.r = Math.min(b.r, q.right); }
        if (c.overflowY !== 'visible') { b.t = Math.max(b.t, q.top); b.b = Math.min(b.b, q.bottom); }
      }
      pos = c.position;
    }
    if (pos !== 'fixed' && de.scrollHeight > H + 1 && !/hidden|clip/.test(getComputedStyle(document.body).overflowY + getComputedStyle(de).overflowY)) y = true;
    b.l = Math.max(b.l, 0); b.t = Math.max(b.t, 0); b.r = Math.min(b.r, W); b.b = Math.min(b.b, H);
    return { r, b, x, y, wholeX: b.r - b.l >= r.width - 3, wholeY: b.b - b.t >= r.height - 3 };
  };
  const own = (e, t) => !!t && (t === e || e.contains(t) || t.contains(e) || [...(e.labels || [])].some((l) => l.contains(t)));
  /* the control another one lies on: its middle under anything, or an end of it under another control */
  const under = (e) => {
    const r = e.getBoundingClientRect(), y = (r.top + r.bottom) / 2;
    for (const k of [0.5, 0.12, 0.88]) {
      const t = document.elementFromPoint(r.left + r.width * k, y);
      if (!t || own(e, t)) continue;
      const other = t.closest(CTRL);
      if (k === 0.5 || (other && !own(e, other))) return other || t;
    }
    return null;
  };
  /* behind an open dialog nothing can be used, on purpose; skip links show only with the keyboard */
  const dialog = [...document.querySelectorAll('[aria-modal=true], dialog[open]')].filter(seen).pop();
  const list = [...(o.root ? document.querySelector(o.root) : dialog || document).querySelectorAll(CTRL)]
    .filter((e) => seen(e) && !e.closest('[inert], [aria-hidden=true]') && !/skip/.test(e.className));

  /* what a control holds, measured itself: its words line by line and its pictures */
  const spill = (e) => {
    const r = e.getBoundingClientRect(), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), g = document.createRange();
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.nodeType === 3 ? n.parentElement : n;
      if ((n.nodeType === 3 ? !n.data.trim() : !/^(svg|img)$/i.test(n.tagName)) || !seen(el) || (el !== e && getComputedStyle(el).position === 'absolute')) continue;
      if (n.nodeType === 3) g.selectNodeContents(n);
      for (const q of n.nodeType === 3 ? g.getClientRects() : [n.getBoundingClientRect()]) {
        if (q.width && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1)) return box(q) + ' in ' + box(r);
      }
    }
    return '';
  };

  for (const e of list) {
    if (o.fits && e.closest(o.fits)) { const s = spill(e); if (s) put('spill', e, s); }
    const c = clip(e);
    if (((!c.wholeX && !c.x) || (!c.wholeY && !c.y)) && c.r.width < W * 1.1) { put('outside', e, box(c.r) + ' in ' + W + 'x' + H); continue; }
    if (!c.wholeX || !c.wholeY || getComputedStyle(e).pointerEvents === 'none') continue;
    let top = under(e);
    if (top && (c.x || c.y)) {
      /* in a list that scrolls: scrolled to the middle, or to an end, it must come clear of what lies on it */
      const kept = [];
      for (let p = e.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth) kept.push([p, p.scrollLeft, p.scrollTop]);
      for (const block of ['center', 'start', 'end']) {
        e.scrollIntoView({ block, inline: 'center', behavior: 'instant' });
        top = under(e);
        if (!top) break;
      }
      kept.forEach(([p, x, y]) => { p.scrollLeft = x; p.scrollTop = y; });
    }
    if (top) { put('covered', e, box(c.r) + ' under ' + name(top)); continue; }
    if (!o.touch || e.disabled || !o.targets || !e.closest(o.targets)) continue;
    if (getComputedStyle(e).display === 'inline' && e.tagName === 'A') continue;   /* a link in a sentence */
    const q = (e.closest('label') || e).getBoundingClientRect();
    if (q.width >= 43.5 && q.height >= 43.5) continue;
    const mx = (q.left + q.right) / 2, my = (q.top + q.bottom) / 2;
    const hit = (dx, dy) => { const t = document.elementFromPoint(mx + dx, my + dy); return own(e, t) && !t.contains(e); };
    if (!((q.width >= 43.5 || (hit(-21, 0) && hit(21, 0))) && (q.height >= 43.5 || (hit(0, -21) && hit(0, 21))))) put('small', e, Math.round(q.width) + 'x' + Math.round(q.height));
  }
  return out;
}

/* The checks on the page as it is now. Returns [{ surface, shape, check, what, detail }]. */
async function audit(page, s, opts) {
  opts = opts || {};
  const allow = (opts.allow || []).filter((a) => !a.shape || a.shape.test(s.name)).map((a) => ({ check: a.check, at: a.at }));
  const list = await page.evaluate(auditPage, { touch: s.touch, targets: opts.targets || '', fits: opts.fits || '', root: opts.root || '', allow });
  return list.map((x) => Object.assign({ surface: opts.surface || '', shape: s.name + (s.touch ? ' touch' : '') }, x));
}

/* Steps the page through the shapes and runs the checks at each. opts.each(page, shape) may do more at a shape and return
   its own findings (strings); opts.settle: ms to wait after a resize (300). */
async function walk(page, list, opts) {
  opts = opts || {};
  const bad = [];
  for (const s of list) {
    await page.setViewportSize({ width: s.w, height: s.h });
    await page.waitForTimeout(opts.settle == null ? 300 : opts.settle);
    if (opts.before) await opts.before(page, s);
    bad.push(...await audit(page, s, opts));
    const more = opts.each ? await opts.each(page, s) : null;
    (more || []).forEach((m) => bad.push({ surface: opts.surface || '', shape: s.name + (s.touch ? ' touch' : ''), check: 'extra', what: m, detail: '' }));
  }
  return bad;
}

/* The findings as text: every one names the surface, the size and the control. */
function say(bad, max) {
  return bad.length + ' faults: ' + bad.slice(0, max || 12).map((b) => '[' + b.surface + ' at ' + b.shape + '] ' + b.check + ': ' + b.what + (b.detail ? ' (' + b.detail + ')' : '')).join('; ') + (bad.length > (max || 12) ? '; and more' : '');
}

module.exports = { TOUCH, MOUSE, shape, pick, context, open, audit, walk, say };
