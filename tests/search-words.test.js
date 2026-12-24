'use strict';
/* Everyday words (Indian, British and American, with common misspellings) find the right thing first. The table is the
   spec: add a phrase here when a search sends somebody to the wrong place, then teach it in scripts/build-apps.js (LEADS).
   The index is built from the sources, so a stale assets/data/apps.json does not matter. */
const F = require('../assets/js/le-find.js');
const A = require('../scripts/build-apps.js');
const cases = {};

/* want: the address (or the start of it) of the first result. */
const TABLE = {
  /* from the makers review */
  'bio data': 'resume-', 'marriage card': 'wedding-invitation-maker/', 'calender 2027': 'calendar-maker/', 'count letters': 'word-counter/',
  'how to print': 'help/download-a-design/',
  /* India */
  'biodata for marriage': 'resume-', 'shaadi card': 'wedding-invitation-maker/', 'nikah card': 'wedding-invitation-maker/', 'griha pravesh card': 'invitation-maker/',
  'vising card': 'business-card-maker/', 'letter pad': 'letterhead-maker/', 'cash memo': 'invoice-maker/', 'bill book': 'invoice-maker/', 'rent receipt': 'rent-receipt',
  'salary slip': 'payslip-maker/', 'resume for freshers': 'resume-', 'photo kb kam kare': 'image-compressor/', 'passport size photo': 'passport-size-photo-maker/',
  'marksheet': 'report-card-maker/', 'rate list': 'menu-maker/', 'identity card': 'id-badge-maker/', 'hall ticket': 'ticket-maker/', 'upi qr': 'upi-qr-standee/',
  /* Britain */
  'jumble sale poster': 'flyer-maker/', 'jam jar labels': 'studio/?make=labels', 'curriculum vitae': 'resume-', 'colour picker': 'color-picker/',
  'invitation for baby shower': 'invitation-maker/', 'gift voucher': 'gift-voucher-maker/', 'punch card': 'loyalty-card-maker/', 'headed paper': 'letterhead-maker/',
  /* America */
  'yard sale flyer': 'flyer-maker/', 'garage sale sign': 'flyer-maker/', 'lost dog poster': 'flyer-maker/', 'pay stub': 'payslip-maker/', 'paystub': 'payslip-maker/',
  'gift certificate': 'gift-voucher-maker/', 'student id': 'id-badge-maker/', 'raffle tickets': 'ticket-maker/', 'price tag': 'studio/?make=labels', 'address labels': 'studio/?make=labels',
  'e signature': 'pdf-editor/', 'photo with white background': 'background-remover/', 'kg to pounds': 'unit-converter/', 'photo frame': 'studio/?tool=frame',
  'print at home': 'help/download-a-design/', 'how do i print my design': 'help/download-a-design/',
  /* slips of the finger */
  'buisness card': 'business-card-maker/', 'visting card': 'business-card-maker/', 'invoise': 'invoice-maker/', 'letterhed': 'letterhead-maker/', 'sertificate': ['certificate-maker/', 'studio/?make=certificate'],
  'pamflet': 'flyer-maker/', 'bday card': 'greeting-card-maker/', 'xmas card': 'greeting-card-maker/', 'curriculam vitae': 'resume-', 'passport foto': 'passport-size-photo-maker/', 'youtube thumnail': 'thumbnail-maker/'
};
/* The help centre shows guides only: its first guide. */
const GUIDES = { 'add logo to invoice': ['help/brand-kit/', 'help/invoices-quotes-receipts/'], 'where is my work': 'help/your-designs/', 'how to print': 'help/download-a-design/', 'find my saved work': 'help/your-designs/' };
const isIt = (href, want) => [].concat(want).some((w) => (href || '').indexOf(w) === 0);

cases['everyday words: the right thing comes first'] = async ({ h }) => {
  const data = A.build(); data.same = A.WORDS.same; data.prefer = A.WORDS.prefer;
  const ix = F.index(data), bad = [];
  Object.keys(TABLE).forEach((q) => {
    const r = F.search(ix, q, { limit: 5 });
    if ((r.pins || []).length || !isIt((r.items[0] || {}).href, TABLE[q])) bad.push(q + ' -> ' + r.pins.map((p) => 'pin ' + p.name).concat(r.items.slice(0, 3).map((e) => e.href)).join(', '));
  });
  Object.keys(GUIDES).forEach((q) => {
    const g = F.search(ix, q, { limit: 400 }).items.filter((e) => /^help\/./.test(e.href))[0];
    if (!isIt(g && g.href, GUIDES[q])) bad.push('help centre, ' + q + ' -> ' + (g && g.href));
  });
  data.leads.forEach((l) => l.to.forEach((t) => { if (!ix.byHref[t] && !/tool=(sketch|painting|cartoon)$/.test(t)) bad.push('no such page: ' + t); }));
  h.assert(!bad.length, bad.length + ' wrong\n' + bad.join('\n'));
  h.assert(Object.keys(TABLE).length >= 45, 'the table keeps its phrases');
};

module.exports = cases;
