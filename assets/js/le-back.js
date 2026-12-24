/* JustEdit: the phone's Back key closes what is open instead of leaving the page (PDF Studio, the printable makers; the Design
   Studio has its own in le-studio.js, and this file stays out of its way).

     var off = LE.back.add({
       top:  function () { return null | ['name', function close() {}]; },   the top thing that is open
       hold: function () { return '' | 'Words to show'; },                    work is open: the first Back says this and stays
       say:  function (words) {}
     });
     LE.back.sync();   after something opened or closed without a tap (a tap is noticed here)

   Open dialogs and the site menu are known without being told. While there is something to close or to hold, ONE extra history
   entry is kept; the address never changes. Back uses it up: the top thing closes, and the entry is put back only while
   there is still a reason for it. When the reason goes another way the entry is taken back quietly. After the words of hold()
   no entry is kept for three seconds, so a second Back leaves, and nobody can be held here. */
(function (w) {
  'use strict';
  var LE = w.LE = w.LE || {}, d = w.document, WAIT = 3000;
  if (LE.back) return;
  var parts = [], id = '', armed = false, undoing = false, free = 0, stuck = '', timer = 0, idle = 0, count = 0;

  function on() { return parts.length && !(w.LEStudio && w.LEStudio.backLayer) && (w.innerWidth < 768 || w.matchMedia('(pointer: coarse)').matches); }
  function top() {
    var l = d.querySelectorAll('dialog[open]'), dlg = l[l.length - 1], out = null;
    if (dlg) {
      out = ['dialog ' + l.length + (dlg.textContent || '').slice(0, 60), function () {
        var e = new Event('cancel', { cancelable: true });
        dlg.dispatchEvent(e);
        if (!e.defaultPrevented && dlg.open) dlg.close();
      }];
    } else if (d.body.classList.contains('le-menu-open')) out = ['menu', function () { var s = d.querySelector('[data-scrim]'); if (s) s.click(); }];
    for (var i = parts.length - 1; i >= 0 && !out; i--) if (parts[i].top) out = parts[i].top() || null;
    if (!out || out[0] !== stuck) stuck = '';
    return stuck ? null : out;      /* Back could not close this one: it is not held on to */
  }
  function hold() {
    for (var i = parts.length - 1; i >= 0; i--) { var words = parts[i].hold && parts[i].hold(); if (words) return { words: words, say: parts[i].say }; }
    return null;
  }
  function mine() { return w.history.state && w.history.state.leBack === id; }
  function sync() {
    if (undoing) return;
    clearTimeout(idle);
    var want = on() && (top() || (Date.now() > free && hold()));
    if (want && !armed) {
      id = Date.now() + '.' + (++count);
      try { w.history.pushState({ leBack: id }, '', w.location.href); armed = true; } catch (e) { /* no history here: Back works as it always did */ }
    } else if (!want && armed) {
      idle = setTimeout(function () {      /* a moment of quiet first: one panel closing as the next opens is no reason */
        if (!armed || undoing || (on() && (top() || hold()))) return;
        armed = false;
        if (!mine()) return;               /* another entry lies on top of it: left alone */
        undoing = true;
        w.history.back();
        setTimeout(function () { undoing = false; }, 1500);
      }, 1000);
    }
  }
  function soon() { clearTimeout(timer); timer = setTimeout(function () { sync(); timer = setTimeout(sync, 600); }, 60); }

  w.addEventListener('popstate', function (e) {
    var here = e.state && e.state.leBack;
    if (undoing) { undoing = false; e.stopImmediatePropagation(); soon(); return; }
    if (!armed) { if (here) { armed = true; id = here; soon(); } return; }      /* forward again */
    if (here === id) return;
    armed = false;
    e.stopImmediatePropagation();
    clearTimeout(idle);
    var t = top(), h = t ? null : hold();
    if (t) {
      try { t[1](); } catch (err) { if (w.console) console.error(err); }
      setTimeout(function () { var now = top(); if (now && now[0] === t[0]) stuck = t[0]; soon(); }, 350);
    } else if (h && Date.now() > free) {
      free = Date.now() + WAIT;
      if (h.say) h.say(h.words, WAIT);
      setTimeout(soon, WAIT);
    } else w.history.back();      /* nothing here needs it any more: this Back leaves */
  }, true);
  if (w.history.state && w.history.state.leBack) { armed = true; id = w.history.state.leBack; }      /* reloaded on the entry */
  ['click', 'pointerup', 'keyup'].forEach(function (n) { d.addEventListener(n, soon, true); });

  LE.back = {
    add: function (part) { parts.push(part); soon(); return function () { var i = parts.indexOf(part); if (i >= 0) parts.splice(i, 1); soon(); }; },
    sync: soon,
    state: function () { var t = top(); return { armed: armed, top: t && t[0], hold: !!hold() }; }
  };
})(window);
