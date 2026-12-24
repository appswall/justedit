/* JustEdit: opens a protected PDF for the tool pages. Loaded only when a chosen PDF turns out to be encrypted, by the
   hand-written tool pages (LETool.opener, le-tool-ui.js) and by the working tools on feature pages (LETW, le-tool-kit.js).
   The PDF engine (le-pdf.js, le-pdf-bulk.js and its encryption library) is brought in from here, so a normal PDF never
   costs those files.

   window.LE.toolOpen:
     look(bytes, { pages }) -> { state, info, limited }   limited: its author held back at least one right (printing, copying ...)
        'plain'        not encrypted
        'open'         encrypted, opens without a password, and its author allows the change
        'limits'       opens without a password, but its author asked for no changes
        'password'     needs a password to open
        'unsupported'  a certificate, or a lock this library cannot read
     unlock(bytes, password, { name }) -> Uint8Array, a copy with no encryption. One file at a time, in the order asked.
        Rejects with code 'password' (reason 'incorrect'), 'unsupported' or 'engine' (the engine could not be loaded).
     open(bytes, { name, host, pages, other, onOther, onAsk, quiet }) -> { bytes, note }
        The whole conversation, in a card inside host: decrypts quietly when the author allows it, asks first when the
        author asked for no changes, and takes the password when one is needed. note is one sentence for the result card
        (or ''), because the new file no longer carries the password or the limits. other is the label of the second
        button ("Choose another PDF"); pressing it calls onOther and rejects with code 'cancelled'. onAsk runs when a
        question goes up. quiet leaves the focus and the scroll position alone (a list of files).
        A host holds one conversation: opening another file in it ends the older one, as cancel(host) does.
     cancel(host)   ends the conversation in host, if there is one: its card goes, its box is emptied, and its promise
        rejects with code 'cancelled'. For a page whose file was replaced, cleared or removed.

   A password is only ever in the box and in the call that uses it. The box is emptied as soon as the file opens, when the
   card goes away and when the page is left. It is never stored, logged or sent.

   pdf-lib's ignoreEncryption option does not decrypt: it copies the scrambled bytes, and every page comes out blank. Any
   page tool that writes a PDF must come through here for an encrypted file. */
(function (global) {
  'use strict';
  var doc = document, LE = global.LE = global.LE || {};
  if (LE.toolOpen) return;
  var ROOT = (function () {
    var r = doc.documentElement.getAttribute('data-root'), tw;
    if (r == null) { tw = doc.querySelector('[data-tw][data-root]'); r = tw ? tw.getAttribute('data-root') : '../'; }
    return r && r.charAt(r.length - 1) !== '/' ? r + '/' : r;
  })();
  var loads = {};
  function script(src) {
    if (global.LETW && global.LETW.load) return global.LETW.load(src);
    if (loads[src]) return loads[src];
    loads[src] = new Promise(function (res, rej) {
      var s = doc.createElement('script');
      s.src = ROOT + src; s.async = false;
      s.onload = function () { res(); };
      s.onerror = function () { delete loads[src]; s.remove(); rej(new Error('Could not load ' + src)); };
      doc.head.appendChild(s);
    });
    return loads[src];
  }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  function engine() {
    if (LE.pdfBulk && LE.pdfBulk.unlock) return Promise.resolve(LE.pdfBulk);
    return script('assets/js/le-pdf.js').then(function () { return script('assets/js/le-pdf-bulk.js'); }).then(function () {
      if (!LE.pdfBulk || !LE.pdfBulk.unlock) throw new Error('engine');
      return LE.pdfBulk;
    }).catch(function () { throw fail('engine', 'The part that opens protected PDFs could not be loaded. Check your connection and try again.'); });
  }
  function u8(b) { return b instanceof Uint8Array ? b : new Uint8Array(b); }

  /* opts.pages: the tool only moves, turns or copies whole pages, which a PDF can allow on its own (the "assembly" right). */
  function look(bytes, opts) {
    bytes = u8(bytes);
    return engine().then(function (B) { return B.encryptionInfo(bytes); }).then(function (info) {
      if (!info.encrypted) return { state: 'plain', info: info };
      if (info.filter && info.filter !== 'Standard') return { state: 'unsupported', info: info };
      return LE.pdf.ready().then(function () {
        return global.pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      }).then(function (pdf) {
        pdf.destroy();
        var p = info.permissions || {};
        return { state: allowed(info, opts) ? 'open' : 'limits', info: info, limited: Object.keys(p).some(function (k) { return !p[k] || p[k] === 'low'; }) };
      }, function (e) {
        return { state: e && e.name === 'PasswordException' ? 'password' : 'unsupported', info: info };
      });
    });
  }
  function allowed(info, opts) {
    var p = info && info.permissions;
    return !p || p.modifying || !!(opts && opts.pages && p.assembly);
  }

  var line = Promise.resolve();
  function unlock(bytes, password, opts) {
    var job = line.then(engine).then(function (B) {
      return B.unlock(u8(bytes), password == null ? '' : String(password), { name: opts && opts.name });
    }).catch(function (e) {
      if (e && (e.code === 'password' || e.code === 'engine')) throw e;
      throw fail('unsupported', 'This PDF is protected in a way we cannot open.');
    });
    line = job.catch(function () { /* the next file still gets its turn */ });
    return job;
  }

  /* ---------- the card ---------- */
  var css = null;
  function styles() {
    if (!css) css = new Promise(function (res) {
      var l = doc.createElement('link');
      l.rel = 'stylesheet'; l.href = ROOT + 'assets/css/le-tool-open.css';
      l.onload = l.onerror = function () { res(); };
      doc.head.appendChild(l);
      setTimeout(res, 3000);   /* a slow style sheet never holds the question back */
    });
    return css;
  }
  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function button(label, cls, fn) { var b = el('button', 'btn' + (cls ? ' ' + cls : ''), label); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  var PRIMARY = global.LETW ? 'btn-gold' : 'btn-primary';
  var seq = 0;
  function gone() { return fail('cancelled', 'Cancelled'); }
  function put(host, node) {
    host.textContent = ''; host.hidden = false; host.appendChild(node);
    return styles().then(function () { return node; });
  }
  function busy(host, text) {
    var c = el('div', 'to-card is-busy');
    c.setAttribute('role', 'status');
    c.appendChild(el('p', 'to-title', text || 'Getting this file ready…'));
    put(host, c);
  }
  function clear(host) { host.textContent = ''; host.hidden = true; }

  /* "Go on" resolves, the other button rejects. */
  function askLimits(host, o, t) {
    if (!t.on) return Promise.reject(gone());
    return new Promise(function (res, rej) {
      var c = el('div', 'to-card'), row = el('div', 'to-actions'), go = button('Go on', PRIMARY, function () { clear(host); res(); });
      c.setAttribute('role', 'group'); c.setAttribute('aria-label', o.name || 'Protected PDF');
      c.appendChild(el('p', 'to-title', 'The author asked for no changes to this PDF.'));
      c.appendChild(el('p', 'to-text', 'Go on only if you are allowed to.'));
      row.appendChild(go); row.appendChild(otherButton(host, o, rej));
      c.appendChild(row);
      put(host, c).then(function () { show(c, go, o); });
      if (o.onAsk) o.onAsk();
    });
  }
  function otherButton(host, o, rej) {
    return button(o.other || 'Choose another PDF', '', function () { clear(host); rej(gone()); if (o.onOther) o.onOther(); });
  }
  /* The card comes into view, and takes the focus unless the person is busy in another field. */
  function show(card, target, o) {
    if (o.quiet || !card.isConnected) return;
    var a = doc.activeElement;
    if (!(a && a !== doc.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'file')) { try { target.focus({ preventScroll: true }); } catch (e) { /* old engines */ } }
    var still = false;
    try { still = global.matchMedia('(prefers-reduced-motion: reduce)').matches; card.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
  }
  /* Resolves to the unlocked bytes; a wrong password keeps the card, the file and what was typed. */
  function askPassword(host, bytes, o, t) {
    if (!t.on) return Promise.reject(gone());
    return new Promise(function (res, rej) {
      var id = 'to-pw-' + (++seq), c = el('form', 'to-card'), lab = el('label', 'to-title', 'Password for ' + (o.name || 'this PDF'));
      var row = el('div', 'to-row'), inp = el('input', 'to-input'), eye = button('Show', ''), err = el('p', 'to-err'), acts = el('div', 'to-actions'), go = button('Open', PRIMARY);
      lab.htmlFor = id; inp.id = id; inp.type = 'password'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('data-secret', '1'); inp.setAttribute('aria-describedby', id + '-e');
      eye.setAttribute('aria-pressed', 'false'); err.id = id + '-e'; err.setAttribute('role', 'alert'); go.type = 'submit';
      function wipe() { inp.value = ''; inp.type = 'password'; eye.textContent = 'Show'; eye.setAttribute('aria-pressed', 'false'); }
      function end() { t.drop = null; wipe(); global.removeEventListener('pagehide', wipe); if (t.on) clear(host); }
      eye.addEventListener('click', function () { var on = inp.type === 'password'; inp.type = on ? 'text' : 'password'; eye.textContent = on ? 'Hide' : 'Show'; eye.setAttribute('aria-pressed', String(on)); });
      inp.addEventListener('input', function () { err.textContent = ''; });
      c.noValidate = true;
      c.addEventListener('submit', function (e) {
        e.preventDefault();
        if (go.disabled) return;
        if (!inp.value) { err.textContent = 'Type the password first.'; inp.focus(); return; }
        go.disabled = true; go.textContent = 'Opening…'; err.textContent = '';
        unlock(bytes, inp.value, o).then(function (out) { if (!t.on) return; end(); res(out); }, function (x) {
          if (!t.on) return;
          go.disabled = false; go.textContent = 'Open';
          if (x.code === 'password') { err.textContent = 'That password did not open it. Check Caps Lock and try again.'; inp.focus(); inp.select(); }
          else if (x.code === 'engine') err.textContent = x.message;
          else { end(); rej(x); }
        });
      });
      row.appendChild(inp); row.appendChild(eye);
      acts.appendChild(go);
      acts.appendChild(otherButton(host, o, function (x) { end(); rej(x); }));
      c.appendChild(lab); c.appendChild(row); c.appendChild(err); c.appendChild(acts);
      c.appendChild(el('p', 'to-text', 'The password is used once, on this device, and is not kept.'));
      global.addEventListener('pagehide', wipe);
      t.drop = end;
      put(host, c).then(function () { show(c, inp, o); });
      if (o.onAsk) o.onAsk();
    });
  }
  /* The conversation each host is in. t.on turns false when it ends, and from then on nothing of it may touch the host;
     t.drop empties the password box while there is one. */
  var talks = new WeakMap();
  function cancel(host) { var t = host && talks.get(host); if (t) t.stop(); }
  function open(bytes, o) {
    o = o || {};
    var host = o.host, t = { on: true, drop: null };
    cancel(host);
    talks.set(host, t);
    return new Promise(function (res, rej) {
      function over() { t.on = false; if (talks.get(host) === t) talks.delete(host); }
      t.stop = function () { if (t.drop) t.drop(); clear(host); over(); rej(gone()); };
      /* what a finished step hands on, unless the conversation ended meanwhile */
      function still(v) { if (!t.on) throw gone(); return v; }
      busy(host);
      look(bytes, o).then(still).then(function (r) {
        if (r.state === 'plain') return { bytes: u8(bytes), note: '' };
        if (r.state === 'unsupported') throw fail('unsupported', 'This PDF is protected in a way we cannot open.');
        if (r.state === 'open') return unlock(bytes, '', o).then(function (out) { return { bytes: out, note: '' }; });
        if (r.state === 'limits') return askLimits(host, o, t).then(still).then(function () { busy(host); return unlock(bytes, '', o); }).then(function (out) { return { bytes: out, note: 'The new file does not carry the limits its author set.' }; });
        return askPassword(host, bytes, o, t).then(still).then(function (out) {
          var done = { bytes: out, note: 'The new file opens without a password.' };
          return allowed(r.info, o) ? done : askLimits(host, o, t).then(function () { return done; });
        });
      }).then(function (v) { if (!t.on) return; clear(host); over(); res(v); }, function (e) { if (!t.on) return; clear(host); over(); rej(e); });
    });
  }

  LE.toolOpen = { open: open, cancel: cancel, engine: engine, look: look, unlock: unlock, allowed: allowed };
})(window);
