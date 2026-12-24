/* JustEdit: names people and agents use (module "names"; pure, also loaded by the command line in Node).

     LE.names.paper("a5 landscape")   a paper at 300 dpi with its print size, or null
     LE.names.nearSize(word, sizes)   the size somebody meant
     LE.names.makerWords("visiting card"), nearMaker(id, makers), noMaker(id, makers)
     LE.names.person("redact")         what to ask the person when only they can do it, or ''
     LE.names.scriptOf("hindi")       the writing system behind a language, for a font search
     LE.names.closest(word, list)     a slip of the keys: at most 1 edit for short words, 2 for longer

   Browser agent mode (le-agent.js), design files (le-link.js) and tools/le-cli read the same tables, so an answer and a hint agree. */
(function (root, factory) {
  'use strict';
  var N = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = N;
  if (root && root.document) { root.LE = root.LE || {}; root.LE.names = N; }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function closest(word, list) {
    word = String(word == null ? '' : word);
    if (!word || word.length > 64) return null;
    var lw = word.toLowerCase(), best = null, bd = word.length <= 4 ? 1 : 2;
    (list || []).forEach(function (c) {
      c = String(c); if (!c || c === word || Math.abs(c.length - word.length) > bd) return;
      var lc = c.toLowerCase(), d = dist(lw, lc);
      if (d <= bd && (best == null || d < best.d)) best = { c: c, d: d };
    });
    return best ? best.c : null;
  }
  function dist(a, b) {
    var m = a.length, n = b.length, prev = [], cur = [], prev2 = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      }
      prev2 = prev; prev = cur;
    }
    return prev[n];
  }
  var PAPER = { a3: [297, 420, 'A3'], a4: [210, 297, 'A4'], a5: [148, 210, 'A5'], letter: [215.9, 279.4, 'US Letter'], legal: [215.9, 355.6, 'US Legal'] };
  /* paper("a5"), paper("A4 landscape") -> { id, name, width, height (300 dpi), print } or null */
  function paper(v) {
    var m = /^\s*(?:us[\s-]*)?(a3|a4|a5|letter|legal)(?:[\s-]+(portrait|landscape))?(?:[\s-]+paper)?\s*$/i.exec(typeof v === 'string' ? v : '');
    if (!m) return null;
    var id = m[1].toLowerCase(), p = PAPER[id], turn = /landscape/i.test(m[2] || ''), w = turn ? p[1] : p[0], h = turn ? p[0] : p[1];
    return { id: turn ? id + '-landscape' : id, name: p[2] + (turn ? ' landscape' : ''), width: Math.round(w / 25.4 * 300), height: Math.round(h / 25.4 * 300), print: { paper: turn ? id + '-landscape' : id, w: w, h: h, dpi: 300 } };
  }
  /* The papers as rows for a size catalogue (a4 and letter are in the studio's own list). */
  function paperSizes() { return ['a3', 'a4', 'a5', 'letter', 'legal'].map(function (id) { var p = paper(id); return { id: id, name: p.name, group: 'Paper', width: p.width, height: p.height, print: p.print }; }); }
  /* Everyday words for a maker: "visiting card" is the business card maker. */
  var MAKER_WORDS = [['business card|visiting card|name card|calling card', 'businesscard'], ['price list|rate card|rate list|tariff', 'menu', 'catalogue'], ['bill|bills|cash memo', 'receipt'], ['cv|curriculum vitae|biodata|bio data', 'resume'],
    ['pamphlet|leaflet|handbill', 'flyer'], ['letter head|letter pad', 'letterhead'], ['id card|identity card|staff card', 'idbadge'], ['gift card|coupon', 'voucher'], ['wedding card|wedding invitation|wedding invite', 'weddingsuite'], ['upi|payment qr|qr payment', 'payposter', 'paycounter'], ['name tag|sticker', 'labels', 'stickers']];
  function makerWords(q) {
    q = ' ' + String(q || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    var out = [];
    MAKER_WORDS.forEach(function (r) { if (r[0].split('|').some(function (w) { return q.indexOf(' ' + w + ' ') >= 0; })) r.slice(1).forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); }); });
    return out;
  }
  /* The maker somebody meant: "business-card" -> "businesscard". list: [{ id, name }]. */
  function nearMaker(id, list) {
    var bare = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }, k = bare(id);
    if (!k) return null;
    var hit = list.filter(function (m) { return bare(m.id) === k || bare(m.name) === k; })[0];
    if (hit) return hit.id;
    var said = makerWords(id).filter(function (x) { return list.some(function (m) { return m.id === x; }); })[0];
    return said || closest(k, list.map(function (m) { return m.id; }));
  }
  function noMaker(id, list) { var n = nearMaker(id, list), ask = person(id); return 'There is no maker called "' + String(id).replace(/[<>\u0000-\u001f]/g, '').slice(0, 40) + '".' + (ask ? ' ' + ask : n ? ' Did you mean "' + n + '"?' : ''); }
  /* What only the person can do, on a page of its own: what to ask them, or ''. An assistant that is only told "there is no
     such tool" tries to build it itself (an invoice by hand, a black box over words that stay in the file). */
  var PERSON = [['invoice|invoices|tax invoice|proforma|credit note', 'Invoices are made by the person: ask them to open https://justedit.io/invoice-maker/, which works out the tax. There is no maker for one here ("receipt" is a till slip, not a tax document).'],
    ['quotation|quotations|estimate', 'Quotations are made by the person: ask them to open https://justedit.io/quotation-format/, which works out the tax.'],
    ['redact|redaction|black out|blackout|censor', 'Redaction is done by the person: ask them to open https://justedit.io/redact-pdf/, which takes the words out of the file. A rectangle drawn over words is not redaction: the words stay in the file and can be copied.']];
  function person(q) {
    q = ' ' + String(q || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    var hit = PERSON.filter(function (r) { return r[0].split('|').some(function (w) { return q.indexOf(' ' + w + ' ') >= 0; }); })[0];
    return hit ? hit[1] : '';
  }
  /* The writing system behind a language's name, for a font search. */
  var SCRIPT_OF = { hindi: 'devanagari', marathi: 'devanagari', nepali: 'devanagari', sanskrit: 'devanagari', konkani: 'devanagari', bangla: 'bengali', assamese: 'bengali', punjabi: 'gurmukhi', urdu: 'arabic', persian: 'arabic', farsi: 'arabic', odia: 'oriya', russian: 'cyrillic', ukrainian: 'cyrillic' };
  function scriptOf(q) { q = String(q || '').toLowerCase().trim(); return own(SCRIPT_OF, q) ? SCRIPT_OF[q] : null; }
  /* A size name that is not there -> the nearest one, or ''. rows: [{ id, name }] */
  function nearSize(z, rows) {
    var slug = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }, k = slug(z);
    if (!k) return '';
    var hit = rows.filter(function (s) { return slug(s.name).indexOf(k) >= 0 || k.indexOf(s.id) >= 0; })[0];
    if (hit) return hit.id;
    return closest(k, rows.map(function (s) { return s.id; }).concat(rows.map(function (s) { return slug(s.name); }))) || '';
  }

  return { closest: closest, paper: paper, paperSizes: paperSizes, makerWords: makerWords, nearMaker: nearMaker, noMaker: noMaker, person: person, scriptOf: scriptOf, nearSize: nearSize };
});
