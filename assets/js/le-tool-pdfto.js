/* JustEdit: PDF to Word, Excel or PowerPoint on its own page (/pdf-to-word/, /pdf-to-excel/, /pdf-to-ppt/). The same engine
   as /convert-pdf/ and the PDF Studio (le-pdf-to-office.js, LE.pdfToOffice.convert). Nothing of it is requested before a PDF
   is chosen. What the page makes comes from its data-tw-opts ({"to":"word"|"excel"|"ppt"}). A protected PDF is opened in
   place (le-tool-open.js). "Open in PDF Studio" and "Read the scanned words" take the PDF along (LETW.handOff).
   One PDF at a time; the studio takes several. Nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="pdfto"]');
  var K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]');
  var h = K.h, LE = window.LE = window.LE || {};
  var KINDS = { word: { name: 'Word', job: 'word' }, excel: { name: 'Excel', job: 'excel' }, ppt: { name: 'PowerPoint', job: 'ppt' } };
  var MAX_BYTES = 300 * 1024 * 1024;   /* the same limit as /convert-pdf/ */
  var ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var LAYOUTS = { editable: 'Text flows like a normal document, so it is easy to rewrite.', exact: 'Every block stays where it was. Best for forms and flyers.' };
  var opts = {};
  try { opts = JSON.parse(root.getAttribute('data-tw-opts') || '{}') || {}; } catch (e) { opts = {}; }
  var to = KINDS[opts.to] ? opts.to : 'word', kind = KINDS[to];
  var S = { file: null, src: null, note: '', layout: 'editable', busy: false, signal: null, out: null, name: '', scanned: 0 };

  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a PDF here', sub: 'It is read in this tab and stays on this device.', button: 'Choose a PDF', accept: '.pdf,application/pdf', onFiles: function (fs) { openFile(fs[0]); } });
  ui.appendChild(drop.el);
  var dropErr = h('<div class="tw-err" role="alert" hidden></div>');
  ui.appendChild(dropErr);
  var lock = h('<div hidden data-tw-lock></div>');
  var work = h('<div class="tw-doc" hidden>' +
    '<div class="tw-file"><span class="tw-file-t"><b data-tw-name></b><small data-tw-size></small></span><button type="button" class="btn btn-sm" data-tw-new>Another PDF</button></div>' +
    (to === 'word' ? '<div class="tw-sec"><h3 class="tw-sec-h">Layout</h3><div class="tw-seg" role="group" aria-label="Layout" data-tw-layout><button type="button" data-layout="editable" aria-pressed="true">Editable</button><button type="button" data-layout="exact" aria-pressed="false">Exact layout</button></div><p class="tw-note" data-tw-what aria-live="polite">' + LAYOUTS.editable + '</p></div>' : '') +
    '<div class="tw-actions" data-tw-gorow><button type="button" class="btn btn-gold" data-tw-go>Convert to ' + kind.name + '</button></div>' +
    '<div class="tw-prog" data-tw-prog hidden><p data-tw-stage>Getting ready…</p><div class="tw-meter is-wait"><i></i></div><button type="button" class="btn btn-sm" data-tw-cancel>Cancel</button></div>' +
    '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
    '<div class="tw-result" data-tw-result hidden></div>' +
    '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p>' +
    '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in PDF Studio</span>' + ARROW + '</button><p>Takes this PDF along. Convert several at once, choose pages, read scans or see a preview first.</p></div>' +
    '</div>');
  ui.appendChild(work);
  work.insertBefore(lock, work.querySelector('[data-tw-prog]'));
  function q(s) { return work.querySelector(s); }
  var prog = q('[data-tw-prog]'), result = q('[data-tw-result]'), status = q('[data-tw-status]'), goBtn = q('[data-tw-go]');
  function say(t) { status.textContent = t; }
  function showErr(t, where) { var b = where || q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; }
  function hideErr() { q('[data-tw-err]').hidden = true; dropErr.hidden = true; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function calm() { return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; }
  function reveal(el) { try { el.scrollIntoView({ block: 'nearest', behavior: calm() }); } catch (e) { /* old engines */ } }
  function clear() { S.out = null; result.hidden = true; q('[data-tw-gorow]').hidden = false; }
  function closeLock() { if (LE.toolOpen) LE.toolOpen.cancel(lock); lock.hidden = true; lock.textContent = ''; }

  if (to === 'word') q('[data-tw-layout]').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || S.busy) return;
    setLayout(b.getAttribute('data-layout'));
  });
  function setLayout(v) {
    if (to !== 'word' || !LAYOUTS[v]) return;
    var changed = v !== S.layout;
    S.layout = v;
    [].forEach.call(q('[data-tw-layout]').children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-layout') === v)); });
    q('[data-tw-what]').textContent = LAYOUTS[v];
    if (changed && S.out) { clear(); say('Layout changed. Press Convert to make a new copy.'); }
  }

  function pdfjs() {
    if (window.pdfjsLib && window.pdfjsLib.getDocument) return Promise.resolve(window.pdfjsLib);
    return K.load('assets/vendor/pdf.min.js').then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = K.root + 'assets/vendor/pdf.worker.min.js'; return window.pdfjsLib; });
  }
  function engine() {
    if (LE.pdfToOffice) return Promise.resolve(LE.pdfToOffice);
    return pdfjs().then(function () { return window.JSZip ? null : K.load('assets/vendor/jszip.min.js'); })
      .then(function () { return K.load('assets/js/le-pdf-docs.js').catch(function () { /* finds tables without lines; the converter works without it */ }); })
      .then(function () { return K.load('assets/js/le-pdf-to-office.js'); })
      .then(function () { if (!LE.pdfToOffice) throw new Error('engine'); return LE.pdfToOffice; });
  }

  function openFile(file) {
    if (!file || S.busy) return;
    hideErr();
    if (!/pdf$/i.test(file.type || '') && !/\.pdf$/i.test(file.name || '')) { showErr(['That is not a PDF', 'Choose a file that ends in .pdf.'], dropErr); return; }
    if (file.size > MAX_BYTES) { showErr(['This PDF is too large to convert here', 'Files up to ' + K.bytes(MAX_BYTES) + ' work. Split it into smaller PDFs first, then convert each part.'], dropErr); return; }
    S.file = file; S.src = null; S.note = ''; closeLock(); clear(); say('');
    q('[data-tw-name]').textContent = file.name || 'document.pdf';
    q('[data-tw-size]').textContent = K.bytes(file.size);
    drop.el.hidden = true; work.hidden = false;
    reveal(work);
    engine().catch(function () { /* run() reports a failed load */ });
    try { goBtn.focus({ preventScroll: true }); } catch (e) { /* fine */ }
  }
  function setStage(t, f) {
    if (t) q('[data-tw-stage]').textContent = t;
    var m = prog.querySelector('.tw-meter');
    m.classList.toggle('is-wait', f == null);
    m.querySelector('i').style.setProperty('--p', f == null ? '' : String(Math.round(f * 100) / 100));
  }
  function stopped() { var e = new Error('Cancelled'); e.cancelled = true; return e; }

  function run() {
    if (!S.file || S.busy) return Promise.resolve();
    hideErr(); result.hidden = true; say('');
    S.busy = true; S.signal = { aborted: false };
    q('[data-tw-gorow]').hidden = true; prog.hidden = false; setStage('Getting the converter ready…', null); reveal(prog);
    var file = S.file, signal = S.signal, doc = null;
    var done = function () { S.busy = false; prog.hidden = true; if (doc) { try { doc.destroy(); } catch (e) { /* gone already */ } } };
    return engine().then(function (X) {
      return Promise.resolve(S.src || file.arrayBuffer()).then(function (b) {
        if (signal.aborted) throw stopped();
        return window.pdfjsLib.getDocument({ data: new Uint8Array(b).slice(0), isEvalSupported: false, isOffscreenCanvasSupported: false }).promise;
      }).then(function (pdf) {
        doc = pdf;
        if (signal.aborted) throw stopped();
        var o = { format: to, ocr: false, title: K.baseName(file.name), signal: signal, onProgress: function (n, total, label) { setStage(label, total ? Math.min(1, n / total) : null); } };
        if (to === 'word') o.word = { layout: S.layout };
        if (to === 'excel') o.excel = { format: 'xlsx', sheets: 'table' };
        if (to === 'ppt') o.ppt = { slides: 'editable' };
        return X.convert(pdf, o).then(function (res) {
          /* A page with a line or two of text over a picture counts as a scan too: the same rule as the studio. */
          var r = res.report || {};
          if ((r.scanned && r.scanned.length) || !r.images || signal.aborted) return res;
          return X.scannedPages(pdf).then(function (l) { r.scanned = l; return res; }, function () { return res; });
        });
      });
    }).then(function (res) {
      done();
      if (file !== S.file) return;
      if (signal.aborted) throw stopped();
      S.out = new Blob([res.bytes], { type: res.mime }); S.name = K.baseName(file.name) + '.' + res.ext;
      S.scanned = ((res.report || {}).scanned || []).length;
      K.save(S.out, S.name);
      drawResult(res.report || {});
    }).catch(function (e) {
      done();
      if (file !== S.file) return;
      if (e && e.name === 'PasswordException' && !S.src) return unlock(file);
      q('[data-tw-gorow]').hidden = false;
      if (e && (e.cancelled || e.name === 'AbortError')) { say('Cancelled. Nothing was saved.'); return; }
      if (e && e.name === 'InvalidPDFException') { showErr(['This file could not be read', 'It does not look like a PDF, or it is damaged. Try another file.']); return; }
      if (e && /scan|no text|No tables or text/i.test(e.message || '')) {
        showErr(['No text could be taken from this PDF', 'Its pages are probably scans or photos. The PDF Studio can read the words first, on this device.']);
        var row = h('<div class="tw-actions"></div>'); row.appendChild(scanBtn()); q('[data-tw-err]').appendChild(row);
        return;
      }
      showErr(['The converter stopped', 'Something went wrong and nothing was saved. Check your connection the first time you use it, then try again.']);
    });
  }
  /* A protected PDF is opened in place (the password box, or the question about the author's limits), then converted.
     The decrypted copy stays in memory only while this file is on the page. */
  function unlock(file) {
    return K.load('assets/js/le-tool-open.js').then(function () { return file.arrayBuffer(); }).then(function (b) {
      if (file !== S.file) return null;
      return LE.toolOpen.open(b, { name: file.name, host: lock, onOther: another });
    }).then(function (r) {
      if (!r || file !== S.file) return;
      S.src = r.bytes; S.note = r.note;
      return run();
    }, function (e) {
      if (file !== S.file || (e && e.code === 'cancelled')) return;
      q('[data-tw-gorow]').hidden = false;
      showErr(['This PDF cannot be opened here', e && e.code === 'unsupported' ? 'It is protected in a way we cannot open.' : 'The part that opens protected PDFs could not be loaded. Check your connection and try again.']);
    });
  }
  function drawResult(r) {
    result.innerHTML = ''; result.className = 'tw-result';
    var head = h('<p class="tw-big"></p>'); head.textContent = 'Saved ' + S.name; result.appendChild(head);
    var bits = [K.bytes(S.out.size)];
    if (r.tables) bits.push(plural(r.tables, 'table'));
    if (r.images) bits.push(plural(r.images, 'picture'));
    if (r.slides) bits.push(plural(r.slides, 'slide'));
    var line = h('<p></p>'); line.textContent = bits.join(' · ') + '. It is in your Downloads folder.'; result.appendChild(line);
    var notes = [];
    if (to === 'excel' && !r.tables) notes.push('No tables were found, so the text is laid out in rows.');
    notes = notes.concat(r.warnings || []);
    if (S.note) notes.push(S.note);
    notes.forEach(function (t) { var p = h('<p></p>'); p.textContent = t; result.appendChild(p); });
    var row = h('<div class="tw-actions"><button type="button" class="btn" data-tw-dl>Download again</button><button type="button" class="btn" data-tw-more>Convert another PDF</button></div>');
    row.querySelector('[data-tw-dl]').onclick = function () { K.save(S.out, S.name); say('Saved to Downloads: ' + S.name); };
    row.querySelector('[data-tw-more]').onclick = another;
    result.appendChild(row);
    if (S.scanned) {
      var p = h('<p></p>');
      p.textContent = plural(S.scanned, 'page') + (S.scanned === 1 ? ' looks' : ' look') + ' scanned, so ' + (S.scanned === 1 ? 'its' : 'their') + ' words came across as pictures. The PDF Studio can read them, on this device.';
      result.appendChild(p);
      var act = h('<div class="tw-actions"></div>'); act.appendChild(scanBtn()); result.appendChild(act);
    }
    result.hidden = false;
    K.next(result, { blob: S.out, name: S.name });
    try { row.firstChild.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    reveal(result);
  }
  function scanBtn() {
    var b = h('<button type="button" class="btn" data-tw-scan>Read the scanned words</button>');
    b.onclick = function () { toStudio(b, 'scan'); };
    return b;
  }
  function another() { if (S.signal) S.signal.aborted = true; S.file = null; S.src = null; closeLock(); clear(); hideErr(); work.hidden = true; drop.el.hidden = false; say(''); drop.pick(); }
  goBtn.addEventListener('click', run);
  q('[data-tw-cancel]').addEventListener('click', function () { if (S.signal) { S.signal.aborted = true; setStage('Stopping…', null); } });
  q('[data-tw-new]').addEventListener('click', another);

  function studioUrl(panel) {
    var u = new URL(panel ? K.root + 'pdf-studio/?panel=' + panel : root.getAttribute('data-launch') || K.root + 'pdf-studio/?panel=export-office&job=' + kind.job, location.href);
    u.searchParams.set('from', 'convert');
    return u.href;
  }
  function toStudio(btn, panel) {
    if (!S.file || btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true');
    var name = S.file.name || 'document.pdf', url = studioUrl(panel);
    K.handOff(null, { name: name, from: 'pdfto-page', files: [{ blob: S.file, name: name, type: 'application/pdf' }] }).then(function () { location.href = url; }, function () {
      btn.removeAttribute('aria-busy');
      say('This browser could not pass the PDF to the studio. Opening the studio instead; choose the PDF there.');
      setTimeout(function () { location.href = url.replace(/([?&])from=convert&?/, '$1').replace(/[?&]$/, ''); }, 1400);
    });
  }
  var studioBtn = q('[data-tw-studio]');
  studioBtn.addEventListener('click', function () { toStudio(studioBtn); });

  root.classList.add('is-ready');
  /* A PDF on the page is work: a site update waits rather than reloading it away. */
  K.busy('PDF to ' + kind.name, function () { return !!S.file; });
  /* For tests and agents. */
  window.LEPdfToPage = { open: openFile, run: run, setLayout: setLayout, studioUrl: studioUrl,
    state: function () { return { file: !!S.file, to: to, layout: S.layout, busy: S.busy, done: !!S.out, bytes: S.out ? S.out.size : 0, name: S.name, scanned: S.scanned }; } };
})();
