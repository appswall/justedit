'use strict';
/* Protected PDFs for tests, made in Node from a normal fixture with the site's own encryption library, so no locked file
   has to be kept in the repo. The passwords are test values. */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const { PDFDocument, StandardFonts } = require(path.join(ROOT, 'assets/vendor/pdf-lib-crypt.min.js'));
const PLAIN = path.join(ROOT, 'tests/fixtures/pdf-office/contract-v1.pdf');
const OWNER = 'test-owner-only';
const OPEN = 'test-open-sesame';

/* kind: 'open'   no password to open, every change allowed
         'limits' no password to open, no changes allowed
         'locked' needs OPEN to open
   algorithm: 'RC4-128' | 'AES-128' | 'AES-256' */
async function lockedPdf(kind, algorithm, src) {
  const doc = await PDFDocument.load(src || fs.readFileSync(PLAIN));
  const yes = kind !== 'limits';
  doc.encrypt({ ownerPassword: OWNER, userPassword: kind === 'locked' ? OPEN : undefined, algorithm: algorithm || 'AES-256', allowWeakCryptography: true,
    permissions: { printing: 'highResolution', modifying: yes, copying: yes, annotating: yes, fillingForms: yes, contentAccessibility: true, documentAssembly: yes } });
  return Buffer.from(await doc.save());
}
/* A PDF of n pages, each with its number as text. */
async function pages(n, size) {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) { const p = doc.addPage(size || [595, 842]); p.drawText('Page ' + i, { x: 60, y: 700, size: 40, font }); }
  return Buffer.from(await doc.save());
}
const upload = (name, buffer) => ({ name, mimeType: 'application/pdf', buffer });

/* Text and dark pixels of every page, read with the page's own pdf.js. */
function readPdf(page, buf, password) {
  return page.evaluate(async ([b64, pw]) => {
    if (!window.pdfjsLib) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/vendor/pdf.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/vendor/pdf.worker.min.js';
    const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const d = await pdfjsLib.getDocument({ data: u, isEvalSupported: false, password: pw || undefined }).promise, out = [];
    for (let i = 1; i <= d.numPages; i++) {
      const pg = await d.getPage(i), t = await pg.getTextContent(), v = pg.getViewport({ scale: 0.5 });
      const c = document.createElement('canvas'); c.width = Math.ceil(v.width); c.height = Math.ceil(v.height);
      const x = c.getContext('2d'); await pg.render({ canvasContext: x, viewport: v }).promise;
      const px = x.getImageData(0, 0, c.width, c.height).data; let ink = 0;
      for (let k = 0; k < px.length; k += 4) if (px[k + 3] > 0 && px[k] < 128) ink++;
      out.push({ text: t.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim(), ink, rotate: pg.rotate });
      c.width = c.height = 1;
    }
    d.destroy();
    return out;
  }, [buf.toString('base64'), password || '']);
}
module.exports = { lockedPdf, pages, upload, readPdf, PLAIN, OWNER, OPEN };
