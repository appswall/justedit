/* Reads a saved PDF object by object, in Node, with the vendored pdf-lib: what a file really holds, also in parts no
   page shows. `everything(buf)` gives every stream inflated and every dictionary as text, with hex strings read as words,
   so a test can ask whether the words of a deleted page are still in the file. `make.*` builds the files the tests save. */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const L = require(path.join(ROOT, 'assets', 'vendor', 'pdf-lib.min.js'));
const N = (s) => L.PDFName.of(s);

function load(buf) { return L.PDFDocument.load(new Uint8Array(buf), { updateMetadata: false }); }
function hexWords(s) {
  return s.replace(/<((?:[0-9A-Fa-f]{2})+)>/g, (m, h) => {
    const b = Buffer.from(h, 'hex');
    const text = b.length > 1 && b[0] === 0xFE && b[1] === 0xFF ? Buffer.from(b.subarray(2)).swap16().toString('utf16le') : b.toString('latin1');
    return m + ' (' + text + ')';
  });
}
async function everything(buf) {
  const doc = await load(buf);
  const out = [];
  doc.context.enumerateIndirectObjects().forEach(([ref, o]) => {
    let s = '';
    if (o instanceof L.PDFRawStream) {
      s = o.dict.toString();
      try { s += '\n' + Buffer.from(L.decodePDFRawStream(o).decode()).toString('latin1'); } catch (e) { /* a picture */ }
    } else s = o.toString();
    out.push(ref.tag + ' ' + hexWords(s));
  });
  return out.join('\n');
}
/* Page objects in the file, in the page tree or not. */
async function pageObjects(buf) {
  const doc = await load(buf);
  return doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof L.PDFPageLeaf).length;
}
function destPage(doc, dest) {
  const first = dest instanceof L.PDFArray ? dest.get(0) : null;
  return first ? doc.getPages().findIndex((p) => p.ref === first) : -1;
}
/* [{ title, page (from 0, -1: nowhere), open, kids }] */
async function outline(buf) {
  const doc = await load(buf);
  const root = doc.catalog.lookup(N('Outlines'));
  const walk = (parent) => {
    const out = [];
    let ref = parent && parent.get(N('First')), guard = 0;
    while (ref && guard++ < 2000) {
      const it = doc.context.lookup(ref);
      const a = it.lookup(N('A')), count = it.lookup(N('Count'));
      out.push({ title: it.lookup(N('Title')).decodeText(), page: destPage(doc, it.lookup(N('Dest')) || (a && a.lookup(N('D')))), open: count ? count.asNumber() > 0 : null, kids: walk(it) });
      ref = it.get(N('Next'));
    }
    return out;
  };
  return root ? walk(root) : [];
}
/* The document links on each page: the page each one opens (from 0, -1: nowhere). */
async function links(buf) {
  const doc = await load(buf);
  return doc.getPages().map((p) => {
    const annots = p.node.Annots(), out = [];
    for (let i = 0; annots && i < annots.size(); i++) {
      const a = annots.lookup(i);
      if (!(a instanceof L.PDFDict) || String(a.get(N('Subtype'))) !== '/Link') continue;
      const act = a.lookup(N('A'));
      if (act && String(act.get(N('S'))) === '/URI') { out.push('uri'); continue; }
      out.push(destPage(doc, a.lookup(N('Dest')) || (act && act.lookup(N('D')))));
    }
    return out;
  });
}

const make = {
  /* A report: `count` pages with their own word each ("WORDONE"...), nested bookmarks, a contents page whose links use the
     three ways a file can say "go there" (page, action, name), a title, an author, a language and roman page labels. */
  async report(opts) {
    opts = Object.assign({ count: 4, title: 'Yearly report', author: 'Asha Rao', words: ['WORDONE', 'WORDTWO', 'SECRETWORD', 'WORDFOUR'] }, opts || {});
    const doc = await L.PDFDocument.create();
    const font = await doc.embedFont(L.StandardFonts.Helvetica);
    const ctx = doc.context;
    for (let i = 0; i < opts.count; i++) {
      const p = doc.addPage([595.28, 841.89]);
      p.drawText((opts.words[i] || 'Page') + ' ' + (i + 1), { x: 50, y: 700, size: 24, font });
    }
    const pages = doc.getPages();
    const link = (page, y, entry) => {
      const ref = ctx.register(ctx.obj(Object.assign({ Type: 'Annot', Subtype: 'Link', Rect: [50, y, 250, y + 20], Border: [0, 0, 0] }, entry)));
      const cur = pages[page].node.Annots();
      if (cur) cur.push(ref); else pages[page].node.set(N('Annots'), ctx.obj([ref]));
    };
    const last = opts.count - 1;
    link(0, 600, { Dest: [pages[Math.min(1, last)].ref, 'Fit'] });
    link(0, 570, { A: { S: 'GoTo', D: [pages[Math.min(2, last)].ref, 'XYZ', null, 700, null] } });
    link(0, 540, { Dest: L.PDFString.of('chapter-last') });
    link(0, 510, { A: { S: 'URI', URI: L.PDFString.of('https://example.com/') } });
    link(Math.min(1, last), 600, { Dest: [pages[Math.min(2, last)].ref, 'Fit'] });
    doc.catalog.set(N('Names'), ctx.obj({ Dests: { Names: [L.PDFString.of('chapter-last'), ctx.obj({ D: [pages[last].ref, 'Fit'] })] } }));
    /* bookmarks: One (Two (Three)), Four */
    const root = ctx.nextRef(), r = [0, 1, 2, 3].map(() => ctx.nextRef());
    const item = (title, page, parent, more) => ctx.obj(Object.assign({ Title: L.PDFHexString.fromText(title), Parent: parent, Dest: [pages[Math.min(page, last)].ref, 'Fit'] }, more));
    ctx.assign(r[0], item(opts.name ? opts.name + ' one' : 'Chapter one', 0, root, { Next: r[3], First: r[1], Last: r[1], Count: 2 }));
    ctx.assign(r[1], item('Part two', 1, r[0], { First: r[2], Last: r[2], Count: -1 }));
    ctx.assign(r[2], item(opts.thirdTitle || 'Detail three', 2, r[1], {}));
    ctx.assign(r[3], item('Chapter four – Übersicht', 3, root, { Prev: r[0] }));
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: r[0], Last: r[3], Count: 3 }));
    doc.catalog.set(N('Outlines'), root);
    doc.catalog.set(N('Lang'), L.PDFString.of('en-GB'));
    doc.catalog.set(N('PageLabels'), ctx.obj({ Nums: [0, { S: 'r' }, 1, { S: 'D', St: 1 }] }));
    if (opts.title) doc.setTitle(opts.title);
    if (opts.author) doc.setAuthor(opts.author);
    return Buffer.from(await doc.save());
  },
  /* `count` text pages that share one 300 KB picture. */
  async shared(count) {
    const doc = await L.PDFDocument.create();
    const font = await doc.embedFont(L.StandardFonts.TimesRoman);
    /* noise, so it cannot be made smaller */
    const w = 400, h = 250, px = new Uint8Array(w * h * 3);
    let s = 7;
    for (let i = 0; i < px.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; px[i] = s >> 16; }
    const pic = doc.context.register(L.PDFRawStream.of(doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8 }), px));
    for (let i = 0; i < count; i++) {
      const p = doc.addPage([595.28, 841.89]);
      p.node.setXObject(N('Logo'), pic);
      p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(100, 0, 0, 60, 40, 760), L.drawObject('Logo'), L.popGraphicsState());
      for (let y = 0; y < 40; y++) p.drawText('Page ' + (i + 1) + ' line ' + y + ': the quick brown fox jumps over the lazy dog', { x: 40, y: 730 - y * 16, size: 10, font });
    }
    return Buffer.from(await doc.save());
  }
};
module.exports = { L, N, load, everything, pageObjects, outline, links, make };
