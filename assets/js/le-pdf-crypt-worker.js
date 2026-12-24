/* JustEdit: takes the password off a PDF, and puts it back on, away from the page's thread. Started by le-pdf-studio.js when a
   protected PDF is open, and ended after each job, so what a big file needs for the moment is given back at once.
   The work is LE.pdfBulk's own (le-pdf-bulk.js: encryptionInfo, unlock, protect) with its encryption library; the page does the
   same through that file where a worker cannot start. A password is only in the message that uses it.
     out: { ready: true } once it stands
     in:  { op: 'encryptionInfo' | 'unlock' | 'protect', bytes, arg }     bytes: a Uint8Array, or the file itself (nothing is
                                       copied on the page then). arg: the password (unlock) or protect's options
     out: { ok: true, value }  (bytes are handed over, not copied)  or  { ok: false, error, code } */
'use strict';
self.LE = {
  pdf: { ready: function () { return Promise.resolve(); } },
  lazy: function () { self.importScripts('../vendor/pdf-lib-crypt.min.js'); return Promise.resolve(); }
};
self.importScripts('le-pdf-bulk.js');
self.onmessage = function (e) {
  var m = e.data, op = m.op, arg = m.arg, read = m.bytes instanceof Blob ? m.bytes.arrayBuffer().then(function (b) { return new Uint8Array(b); }) : Promise.resolve(m.bytes);
  m = e = null;
  read.then(function (bytes) { read = null; return self.LE.pdfBulk[op](bytes, arg, { opened: true }); }).then(function (v) {
    self.postMessage({ ok: true, value: v }, v instanceof Uint8Array ? [v.buffer] : []);
  }).catch(function (err) { self.postMessage({ ok: false, error: String((err && err.message) || err), code: err && err.code }); });
};
self.postMessage({ ready: true });
