/* Business documents in the PDF Studio (docs/DOCUMENTS.md): LE.docs maths and words, every country's tax invoice,
   every design, PDF export, and the Documents workbench at desktop and phone size. */
'use strict';

/* a document that still holds example details asks before it is saved: this one is meant to go out as a sample */
async function sampleAnyway(page, sel) { await page.click(sel); await page.click('.pdm-ask [data-act="sample-anyway"]'); }
async function studio(h, browser, base, vp) {
  const page = await h.open(browser, base, '/pdf-studio/', vp || 'desktop');
  page.setDefaultTimeout(60000);
  page.foreign = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob):/.test(u)) page.foreign.push(u); });
  page.on('dialog', (dlg) => dlg.accept());
  await h.need(page, ['documents']);
  await page.waitForFunction(() => window.LE && LE.docs && LE.docsRender && window.PS && PS.docs3);
  await page.evaluate(() => LE.docsRender.designsReady());
  await page.evaluate(() => {
    window.__read = async (bytes) => {
      await LE.pdf.ready();
      const d = await pdfjsLib.getDocument({ data: bytes.slice(0), isEvalSupported: false }).promise;
      const out = { pages: d.numPages, text: [], sizes: [], title: (await d.getMetadata()).info.Title || '' };
      for (let i = 1; i <= d.numPages; i++) {
        const p = await d.getPage(i);
        const vp = p.getViewport({ scale: 1 });
        out.sizes.push([Math.round(vp.width), Math.round(vp.height)]);
        out.text.push((await p.getTextContent()).items.map((x) => x.str).join(' '));
      }
      d.destroy();
      return out;
    };
    /* every help file listed in assets/data/help/index.json, merged (other modules add ids to the workbench) */
    window.__allHelp = async () => {
      const idx = await (await fetch('/assets/data/help/index.json')).json(), all = {};
      for (const f of idx.files || []) { try { const r = await fetch('/assets/data/help/' + f); if (r.ok) Object.assign(all, await r.json()); } catch (e) { /* a missing file adds nothing */ } }
      return all;
    };
    window.__texts = (res) => res.pages.map((p) => p.ops.filter((o) => o.t === 'text').map((o) => o.s).join(' '));
  });
  return page;
}
const flat = (s) => String(s).replace(/[\s  ]+/g, ' ').trim();
const cases = {};
cases['designs: Big number shows initials, not "01", on statements, packing lists and payslips; a Tiles rent receipt says its period first'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const texts = async (k, c, d) => { const doc = LE.docs.sample(k, c); doc.design = d; const res = await LE.docsRender.layout(doc); return { doc, ops: res.pages[0].ops.filter((o) => o.t === 'text') }; };
    const big = [];
    for (const k of ['statement', 'packing-list', 'payslip']) big.push((await texts(k, k === 'payslip' ? 'IN' : 'GB', 'numeral')).ops.filter((o) => o.size > 100).map((o) => o.s).join(''));
    const rent = await texts('rent-receipt', 'IN', 'tiles'), month = LE.docs.monthName(rent.doc.rent.from + '-01', 'IN');
    return { big, period: rent.ops.some((o) => o.s === month), home: rent.ops.slice(0, 8).map((o) => o.s).join(' ') };
  });
  h.assert(r.big.every((s) => /^[A-Z]{1,3}$/.test(s)), 'initials: ' + JSON.stringify(r.big));
  h.assert(r.period && /Palm Grove/.test(r.home), 'the first card names the period and the home: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['maths: India intra-state CGST + SGST, inter-state IGST, UTGST, round-off and reverse charge'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs;
    const mk = (items, extra) => Object.assign({ kind: 'tax-invoice', country: 'IN', items, seller: { state: '27' }, buyer: { state: '27' }, tax: {} }, extra || {});
    const g = (t) => t.groups.map((x) => [x.label, x.rate, x.base, x.amount]);
    const items = [{ qty: '3', price: '333.33', rate: '5' }, { qty: '1', price: '1000', rate: '18' }];
    const intra = D.totals(mk(items)), inter = D.totals(mk(items, { buyer: { state: '29' } }));
    return {
      intra: g(intra), intraTotal: intra.total, inter: g(inter), interTotal: inter.total,
      ut: D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { seller: { state: '04' }, buyer: { state: '04' } })).groups.map((x) => x.label),
      byGstin: D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { seller: { gstin: '27AAPFU0939F1ZV' }, buyer: { gstin: '29AABCT1332L1ZA' } })).groups.map((x) => x.label),
      round: (() => { const t = D.totals(mk([{ qty: '1', price: '99.70', rate: '18' }], { roundTotal: true })); return [t.total, t.roundOff, t.tax]; })(),
      rc: (() => { const t = D.totals(mk([{ qty: '1', price: '1000', rate: '18' }], { tax: { reverseCharge: true } })); return [t.total, t.rcTax, t.tax]; })(),
      tiny: D.totals(mk([{ qty: '1', price: '0.05', rate: '18' }])).tax,
      tinyInter: D.totals(mk([{ qty: '1', price: '0.05', rate: '18' }], { buyer: { state: '07' } })).tax,
      hsn: D.hsnSummary(mk([{ qty: '1', price: '100', rate: '5', code: '5007' }, { qty: '2', price: '100', rate: '5', code: '5007' }, { qty: '1', price: '50', rate: '18', code: '998391' }]), D.totals(mk([{ qty: '1', price: '100', rate: '5', code: '5007' }, { qty: '2', price: '100', rate: '5', code: '5007' }, { qty: '1', price: '50', rate: '18', code: '998391' }]))).map((x) => [x.code, x.taxable, x.total]),
      gstin: [D.gstinOk('27AAPFU0939F1ZV'), D.gstinOk('27AAPFU0939F1ZW'), D.gstinOk('29AABCT1332L1ZA')]
    };
  });
  h.assert.equal(JSON.stringify(r.intra), JSON.stringify([['CGST', 2500, 99999, 2500], ['SGST', 2500, 99999, 2500], ['CGST', 9000, 100000, 9000], ['SGST', 9000, 100000, 9000]]), 'intra-state: CGST and SGST at half the rate, each rounded: ' + JSON.stringify(r.intra));
  h.assert.equal(r.intraTotal, 222999, 'intra-state total 2,229.99');
  h.assert.equal(JSON.stringify(r.inter), JSON.stringify([['IGST', 5000, 99999, 5000], ['IGST', 18000, 100000, 18000]]), 'inter-state: IGST at the full rate');
  h.assert.equal(r.interTotal, 222999, 'same total either way here');
  h.assert.equal(JSON.stringify(r.ut), JSON.stringify(['CGST', 'UTGST']), 'a union territory without a legislature charges UTGST');
  h.assert.equal(JSON.stringify(r.byGstin), JSON.stringify(['IGST']), 'states read from the GSTINs when no state is chosen');
  h.assert.equal(JSON.stringify(r.round), JSON.stringify([11800, 36, 1794]), 'round-off to the rupee: 117.64 → 118.00 (+0.36), CGST 8.97 + SGST 8.97');
  h.assert.equal(JSON.stringify(r.rc), JSON.stringify([100000, 18000, 0]), 'reverse charge: tax shown for the recipient, not in the total');
  h.assert.equal(r.tiny, 0, '9% of 0.05 rounds to 0.00 on each half');
  h.assert.equal(r.tinyInter, 1, 'IGST 18% of 0.05 rounds to 0.01');
  h.assert.equal(JSON.stringify(r.hsn), JSON.stringify([['5007', 30000, 1500], ['998391', 5000, 900]]), 'HSN summary groups by code and rate');
  h.assert.equal(JSON.stringify(r.gstin), '[true,false,true]', 'GSTIN check digit');
  h.assert.noErrors(page);
};

cases['maths: Japan rounds once per rate, Quebec GST + QST, inclusive VAT, EU reverse charge, foreign currency, property test'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs;
    const jp = D.totals({ kind: 'tax-invoice', country: 'JP', items: [{ qty: '1', price: '999', rate: '8' }, { qty: '1', price: '999', rate: '8' }, { qty: '1', price: '1001', rate: '10' }] });
    const qc = D.totals({ kind: 'tax-invoice', country: 'CA', tax: { province: 'QC' }, items: [{ qty: '1', price: '100.00' }, { qty: '1', price: '50.00', rate: 'gst' }, { qty: '1', price: '10', rate: '0' }] });
    const on = D.totals({ kind: 'tax-invoice', country: 'CA', tax: { province: 'ON' }, items: [{ qty: '1', price: '100.00' }] });
    const incl = D.totals({ kind: 'tax-invoice', country: 'GB', tax: { inclusive: true }, items: [{ qty: '1', price: '120.00', rate: '20' }] });
    const rc = D.totals({ kind: 'tax-invoice', country: 'DE', tax: { reverseCharge: true }, items: [{ qty: '2', price: '1.000,00', rate: '19' }] });
    const fx = D.totals({ kind: 'tax-invoice', country: 'AE', currency: 'USD', fxRate: '3.6725', items: [{ qty: '1', price: '1000', rate: '5' }] });
    const disc = D.totals({ kind: 'invoice', country: 'GB', discount: '10%', shipping: '15', items: [{ qty: '1', price: '100', rate: '20' }, { qty: '1', price: '50', rate: '5' }] });
    let seed = 11, bad = 0;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const countries = ['IN', 'GB', 'DE', 'FR', 'JP', 'AU', 'AE', 'SG', 'NL', 'ZA', 'CA', 'US'];
    for (let k = 0; k < 300; k++) {
      const c = countries[k % countries.length], items = [];
      for (let i = 0; i < 1 + Math.floor(rnd() * 8); i++) items.push({ qty: String(Math.floor(rnd() * 5000) / 1000), price: (Math.floor(rnd() * 1e6) / 100).toFixed(2), discount: rnd() < 0.3 ? Math.floor(rnd() * 30) + '%' : '', rate: c === 'CA' ? ['std', 'gst', '0'][Math.floor(rnd() * 3)] : String([0, 5, 9, 10, 18, 20][Math.floor(rnd() * 6)]) });
      const doc = { kind: 'tax-invoice', country: c, currency: c === 'JP' ? 'JPY' : undefined, items, seller: { state: '27' }, buyer: { state: rnd() < 0.5 ? '27' : '29' }, tax: { province: 'BC' }, discount: rnd() < 0.5 ? (rnd() * 20).toFixed(2) : '' };
      if (c === 'DE' || c === 'FR' || c === 'NL') items.forEach((x) => { x.price = x.price.replace('.', ','); });
      if (c === 'JP') items.forEach((x) => { x.price = String(Math.round(Number(x.price))); });
      const t = D.totals(doc);
      const ints = [t.subtotal, t.discount, t.taxable, t.tax, t.total].every(Number.isInteger);
      const sumTax = t.groups.reduce((a, g) => a + g.amount, 0) === t.tax;
      const total = t.total === t.taxable + t.tax && t.taxable === t.subtotal - t.discount;
      if (!(ints && sumTax && total && !t.errors.length)) bad++;
    }
    return {
      jp: jp.groups.map((g) => [g.rate, g.base, g.amount]), jpTotal: jp.total,
      qc: qc.groups.map((g) => [g.label, g.base, g.amount]), qcTotal: qc.total, on: on.groups.map((g) => [g.label, g.amount]),
      incl: [incl.taxable, incl.tax, incl.total], rc: [rc.taxable, rc.tax, rc.total], fx: fx.fx,
      disc: [disc.subtotal, disc.discount, disc.shipping, disc.taxable, disc.tax, disc.total], bad
    };
  });
  h.assert.equal(JSON.stringify(r.jp), JSON.stringify([[10000, 1001, 100], [8000, 1998, 159]]), 'Japan: 8% of 1,998 is rounded once (159), not per line (158): ' + JSON.stringify(r.jp));
  h.assert.equal(r.jpTotal, 3258, 'Japan total in whole yen');
  h.assert.equal(JSON.stringify(r.qc), JSON.stringify([['GST', 15000, 750], ['QST', 10000, 998]]), 'Quebec: GST on 150.00, QST 9.975% on the PST-able 100.00');
  h.assert.equal(r.qcTotal, 17748, 'Quebec total');
  h.assert.equal(JSON.stringify(r.on), JSON.stringify([['HST', 1300]]), 'Ontario HST 13%');
  h.assert.equal(JSON.stringify(r.incl), '[10000,2000,12000]', 'UK VAT-inclusive 120.00 = 100.00 + 20.00');
  h.assert.equal(JSON.stringify(r.rc), '[200000,0,200000]', 'German reverse charge: no VAT (amounts in the German style parse)');
  h.assert.equal(r.fx && r.fx.tax, 18363, 'UAE: VAT on a USD invoice shown in AED (50.00 × 3.6725 = 183.63)');
  h.assert.equal(JSON.stringify(r.disc), JSON.stringify([15000, 1500, 1500, 15000, 2325, 17325]), 'discount shared before tax (90 at 20%, 45 at 5%), shipping 15 at the highest rate (20%): ' + JSON.stringify(r.disc));
  h.assert.equal(r.bad, 0, '300 random documents across 12 countries add up in whole minor units');
};

cases['formatting: Indian grouping and words, local number and date styles, Chinese capitals, numbering by financial year'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, m = (v, c, cur) => D.money(v, { country: c, currency: cur });
    D.store.eraseAll();
    D.store.pattern('tax-invoice', 'INV/{FY}/{###}');
    const n1 = D.store.peekNumber('tax-invoice', '2027-03-31');
    D.store.useNumber('tax-invoice', n1, '2027-03-31');
    const n2 = D.store.peekNumber('tax-invoice', '2027-03-31'), n3 = D.store.peekNumber('tax-invoice', '2027-04-01');
    return {
      money: [m(12345678, 'IN', 'INR'), m(123456, 'DE', 'EUR'), m(123456, 'FR', 'EUR'), m(123456, 'JP', 'JPY'), m(123456, 'ZA', 'ZAR'), m(123456, 'NL', 'EUR'), m(123456, 'BR', 'BRL'), m(123456, 'AE', 'AED'), m(-500, 'US', 'USD'), m(123456789012, 'IN', 'INR')],
      words: [D.amountWords(12345678, 'INR', 'indian'), D.amountWords(1000000000, 'INR', 'indian'), D.amountWords(1500000000, 'INR', 'indian'), D.amountWords(123456789, 'USD', 'intl'), D.amountWords(5000, 'JPY', 'intl')],
      cn: [D.cnUpper(1234567), D.cnUpper(10000000), D.cnUpper(100500), D.cnUpper(105)],
      dates: ['US', 'IN', 'GB', 'CN', 'DE', 'JP', 'CA', 'NL', 'ZA'].map((c) => D.formatDate('2026-11-08', c)).concat([D.formatDate('2026-11-08', 'DE', 'long'), D.formatDate('2026-11-08', 'JP', 'long'), D.formatDate('2026-11-08', 'US', 'long')]),
      nums: [n1, n2, n3], suggest: [D.suggestCountry(['en-IN']), D.suggestCountry(['de-AT']), D.suggestCountry(['ja']), D.suggestCountry(['pt-BR']), D.suggestCountry(['zh-Hans-CN']), D.suggestCountry(['xx'])]
    };
  });
  h.assert.equal(JSON.stringify(r.money), JSON.stringify(['₹1,23,456.78', '1.234,56 €', '1 234,56 €', '¥123,456', 'R 1 234,56', '€ 1.234,56', 'R$ 1.234,56', 'AED 1,234.56', '−$5.00', '₹1,23,45,67,890.12']), 'money: ' + JSON.stringify(r.money));
  h.assert.equal(r.words[0], 'Rupees One Lakh Twenty-Three Thousand Four Hundred Fifty-Six and Seventy-Eight Paise Only', 'lakh words');
  h.assert.equal(r.words[1], 'Rupees One Crore Only', 'crore words');
  h.assert.equal(r.words[2], 'Rupees One Crore Fifty Lakh Only', 'crore and lakh');
  h.assert.equal(r.words[3], 'One Million Two Hundred Thirty-Four Thousand Five Hundred Sixty-Seven US Dollars and Eighty-Nine Cents', 'international words');
  h.assert.equal(r.words[4], 'Five Thousand Yen', 'yen has no minor unit');
  h.assert.equal(JSON.stringify(r.cn), JSON.stringify(['壹万贰仟叁佰肆拾伍元陆角柒分', '壹拾万元整', '壹仟零伍元整', '壹元零伍分']), 'Chinese capitals: ' + JSON.stringify(r.cn));
  h.assert.equal(JSON.stringify(r.dates.slice(0, 9)), JSON.stringify(['11/08/2026', '08/11/2026', '08/11/2026', '2026-11-08', '08.11.2026', '2026/11/08', '2026-11-08', '08-11-2026', '2026/11/08']), 'local date order: ' + JSON.stringify(r.dates));
  h.assert.equal(JSON.stringify(r.dates.slice(9)), JSON.stringify(['8. November 2026', '2026年11月8日', 'November 8, 2026']), 'long dates');
  h.assert.equal(JSON.stringify(r.nums), JSON.stringify(['INV/26-27/001', 'INV/26-27/002', 'INV/27-28/001']), 'numbering restarts with India’s financial year on 1 April');
  h.assert.equal(JSON.stringify(r.suggest), JSON.stringify(['IN', 'DE', 'JP', 'BR', 'CN', 'US']), 'country suggested from the browser language');
};

cases['every country: its tax invoice (or commercial invoice) lays out with the expected fields and a correct total'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const c of LE.docs.COUNTRY_ORDER) {
      const k = LE.docs.kindsFor(c).indexOf('tax-invoice') >= 0 ? 'tax-invoice' : 'invoice';
      const doc = LE.docs.sample(k, c); doc.labels = 'en';
      const res = await LE.docsRender.layout(doc);
      const t = LE.docs.totals(doc);
      out[c] = { kind: k, pages: res.pages.length, text: __texts(res).join(' '), total: LE.docs.money(t.total, doc), missing: LE.docs.check(doc).filter((x) => x.level === 'need' && !x.ok).map((x) => x.id), notes: LE.docs.notes(c, k).join(' ') };
    }
    return out;
  });
  const expect = { US: ['Invoice', 'Sales tax', 'EIN'], IN: ['TAX INVOICE', 'GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', 'IGST', 'Rupees', 'Authorised signatory'], GB: ['VAT INVOICE', 'VAT reg. no', 'VAT 20%', 'Company no'], CN: ['Commercial invoice', 'not a fapiao'],
    DE: ['Invoice', 'VAT ID', 'Date of supply', 'VAT 19%'], FR: ['Invoice', 'SIRET', 'VAT 20%', '40'], JP: ['Qualified invoice', 'T1234567890123', '※'], CA: ['GST/HST no', 'HST 13%'], AU: ['Tax invoice', 'ABN', 'GST 10%'],
    BR: ['Commercial invoice', 'not a nota fiscal', 'CNPJ'], AE: ['Tax Invoice', 'TRN', 'VAT 5%'], SG: ['Tax invoice', 'GST reg. no', 'GST 9%'], NL: ['Invoice', 'VAT ID', 'KvK', 'VAT 21%'], ZA: ['Tax invoice', 'VAT no', 'VAT 15%'] };
  Object.keys(expect).forEach((c) => {
    const x = r[c], text = flat(x.text);
    h.assert(x && x.pages >= 1, c + ' lays out');
    expect[c].forEach((w) => h.assert(text.toLowerCase().indexOf(w.toLowerCase()) >= 0, c + ' shows "' + w + '"'));
    h.assert(text.indexOf(flat(x.total.replace(/[^\d.,\s ]/g, ''))) >= 0, c + ' shows its total ' + x.total);
    h.assert.equal(x.missing.length, 0, c + ' sample meets its own checklist: ' + x.missing.join(','));
    h.assert(/accountant/.test(x.notes), c + ' says to check local requirements with an accountant');
  });
  h.assert(/fapiao/.test(r.CN.notes) && /NF-e/.test(r.BR.notes), 'China and Brazil say they are not official tax documents');
  h.assert.noErrors(page);
};

cases['every design renders a document on A4 and US Letter; every type renders; bilingual labels'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, out = { designs: [], kinds: [], bad: [] };
    for (const des of R.DESIGNS) {
      for (const paper of ['A4', 'Letter']) {
        const doc = D.sample('invoice', 'GB'); doc.design = des.id; doc.paper = paper;
        const res = await R.layout(doc);
        const ops = res.pages[0].ops;
        const texts = ops.filter((o) => o.t === 'text');
        const off = texts.filter((o) => o.x < -1 || o.x > res.W || o.y > res.H || o.y < 0).length;
        if (off || texts.length < 30 || res.warnings.length) out.bad.push(des.id + ' ' + paper + ' off=' + off + ' texts=' + texts.length + ' ' + res.warnings.map((w) => w.id));
        out.designs.push(des.id + ':' + res.W + 'x' + Math.round(res.H));
      }
    }
    for (const k of D.KIND_ORDER) {
      const c = k === 'rent-receipt' ? 'IN' : 'US';
      const doc = D.sample(k, c); doc.design = 'meridian';
      const res = await R.layout(doc);
      out.kinds.push([k, res.pages.length, __texts(res)[0].slice(0, 2000)]);
    }
    const de = D.sample('tax-invoice', 'DE'); de.labels = 'both';
    out.de = __texts(await R.layout(de)).join(' ');
    const fr = D.sample('tax-invoice', 'FR'); fr.labels = 'local'; fr.tax.reverseCharge = true;
    out.fr = __texts(await R.layout(fr)).join(' ');
    return out;
  });
  h.assert(r.designs.length >= 180, 'at least 90 designs (31 + 15 seasonal + 24 premium + 20 modern) × 2 papers: ' + r.designs.length);
  h.assert.equal(r.bad.length, 0, 'every design keeps its text on the page: ' + r.bad.join(' | '));
  h.assert(r.designs.indexOf('aurum:612x792') >= 0 && r.designs.indexOf('aurum:595.28x842') >= 0, 'US Letter and A4 page sizes');
  const titles = { 'tax-invoice': 'Tax invoice', 'credit-note': 'Credit note', 'packing-list': 'Packing list', statement: 'Statement of account', 'rent-receipt': 'Rent receipt', payslip: 'Payslip', 'expense-report': 'Expense report', timesheet: 'Timesheet', 'purchase-order': 'Purchase order', 'delivery-note': 'Delivery note' };
  r.kinds.forEach((k) => {
    h.assert(k[1] >= 1, k[0] + ' lays out');
    if (titles[k[0]]) h.assert(k[2].toLowerCase().indexOf(titles[k[0]].toLowerCase()) >= 0, k[0] + ' shows its title');
  });
  const rent = r.kinds.filter((k) => k[0] === 'rent-receipt')[0];
  h.assert.equal(rent[1], 3, 'rent receipt: one page per month (3)');
  h.assert(/Rupees Twenty-Eight Thousand Only/.test(rent[2]) && /ABCPM1234K/.test(rent[2]), 'rent receipt: amount in words and landlord PAN');
  h.assert(/Rechnung/i.test(r.de) && /Invoice/i.test(r.de) && /Leistungsdatum/.test(r.de), 'German and English labels together');
  h.assert(/Facture/i.test(r.fr) && /Autoliquidation/.test(r.fr) && !/Bill to/.test(r.fr), 'French labels and reverse-charge wording');
  h.assert.noErrors(page);
};

cases['PDF export: valid PDFs with real text, embedded fonts, page sizes and metadata; nothing leaves the device'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const out = {};
    for (const [k, c, des, paper] of [['tax-invoice', 'IN', 'aurum', 'A4'], ['tax-invoice', 'GB', 'ledger', 'A4'], ['invoice', 'US', 'swiss', 'Letter'], ['payslip', 'IN', 'regent', 'A4'], ['statement', 'AU', 'horizon', 'A4']]) {
      const doc = LE.docs.sample(k, c); doc.design = des; doc.paper = paper;
      const res = await LE.docsRender.pdf(doc);
      const head = String.fromCharCode.apply(null, res.bytes.slice(0, 5));
      const tail = String.fromCharCode.apply(null, res.bytes.slice(-8));
      const read = await __read(res.bytes);
      const loaded = await PDFLib.PDFDocument.load(res.bytes);
      let fonts = 0;
      loaded.context.enumerateIndirectObjects().forEach(([, o]) => { if (o && o.dict && /FontFile2/.test(String(o.dict))) fonts++; else if (o && typeof o.get === 'function' && o.get(PDFLib.PDFName.of('FontFile2'))) fonts++; });
      out[k + c] = { head, eof: /%%EOF/.test(tail), name: res.name, read, fonts, size: res.bytes.length, total: LE.docs.money(LE.docs.totals(doc).total, doc), number: doc.number };
    }
    return out;
  });
  Object.keys(r).forEach((k) => {
    const x = r[k];
    h.assert.equal(x.head, '%PDF-', k + ' starts with %PDF-');
    h.assert(x.eof, k + ' ends with %%EOF');
    h.assert(x.read.pages >= 1, k + ' opens in pdf.js');
    h.assert(x.fonts >= 1, k + ' embeds fonts (' + x.fonts + ')');
    h.assert(flat(x.read.text.join(' ')).indexOf(x.number) >= 0, k + ' has its number as real text');
    h.assert(/\.pdf$/.test(x.name), k + ' file name ' + x.name);
  });
  h.assert(flat(r['tax-invoiceIN'].read.text.join(' ')).indexOf(flat(r['tax-invoiceIN'].total).replace('₹', '').slice(0, 6)) >= 0, 'Indian total in the PDF text');
  h.assert(/Tax Invoice/.test(r['tax-invoiceIN'].read.title), 'PDF title metadata: ' + r['tax-invoiceIN'].read.title);
  h.assert.equal(JSON.stringify(r.invoiceUS.read.sizes[0]), '[612,792]', 'US Letter page');
  h.assert.equal(JSON.stringify(r['tax-invoiceGB'].read.sizes[0]), '[595,842]', 'A4 page');
  h.assert.equal(page.foreign.length, 0, 'no third-party requests: ' + page.foreign.join(' '));
  h.assert.noErrors(page);
};

cases['workbench: panel, a new tax invoice, live preview, gallery, design pick, draft, Download PDF (desktop)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const click = async (pg, sel) => { try { await pg.click(sel, { timeout: 20000 }); } catch (e) { throw new Error('could not click ' + sel + ': ' + e.message.split(String.fromCharCode(10))[0]); } };
  await page.evaluate(() => { LE.docs.store.eraseAll(); LE.docs.store.prefs({ country: 'IN' }); PS.openPanel('documents'); });
  await page.waitForSelector('.pdm-kind[data-kind="tax-invoice"]');
  h.assert.equal(await page.evaluate(() => document.querySelector('#ps-rail > button[aria-selected="true"]').getAttribute('data-panel')), 'tools', 'Business documents is a page of Tools');
  h.assert(await page.$('.pdm-country'), 'country picker in the panel');
  await click(page, '.pdm-kind[data-kind="tax-invoice"]');
  /* a new document opens in the guided mode, already filled (sample data marked Sample); switch to all fields */
  await page.waitForSelector('.pdm-work:not([hidden]) .pdm-wz-intro');
  await click(page, '.pdm-wz-link[data-v="full"]');
  await page.waitForSelector('.pdm-work[data-mode="full"] .pdm-sample [data-act="clear-sample"]');
  await page.waitForFunction(() => document.querySelector('.pdm-work').getAttribute('data-ready') === '1' && document.querySelectorAll('.pdm-page svg').length >= 1);
  await page.waitForFunction(() => /Saffron Loom/.test(document.querySelector('.pdm-pages').textContent));
  const txt = await page.evaluate(() => document.querySelector('.pdm-pages').textContent);
  h.assert(/TAX INVOICE|Tax Invoice/i.test(txt) && /GSTIN/.test(txt), 'preview shows the tax invoice');
  /* typing updates the preview */
  await page.fill('[data-path="buyer.name"]', 'Lotus Courtyard Retail');
  await page.waitForFunction(() => /Lotus Courtyard Retail/.test(document.querySelector('.pdm-pages').textContent));
  h.assert(await page.$('.pdm-chk'), 'requirements check is shown');
  h.assert(await page.$('[data-le-help="docs-design"]') && await page.$('[data-le-help="docs-pdf"]'), 'help ids on the options');
  /* gallery */
  await click(page, '[data-act="gallery"]');
  await page.waitForFunction(() => document.querySelectorAll('.pdm-card').length === LE.docsRender.DESIGNS.length);
  await page.waitForFunction(() => +(document.querySelector('.pdm-gallery').getAttribute('data-drawn') || 0) >= 4, null, { timeout: 60000 });
  await click(page, '.pdm-chip[data-g="Luxury"]');
  const visible = await page.evaluate(() => [...document.querySelectorAll('.pdm-card')].filter((c) => !c.hidden).length);
  h.assert.equal(visible, await page.evaluate(() => LE.docsRender.DESIGNS.filter((d) => d.group === 'Luxury').length), 'every luxury design');
  h.assert(visible >= 15, '10 original and the new luxury designs: ' + visible);
  /* a tap shows it beside the one in use; Use this design keeps it */
  await click(page, '.pdm-card[data-design="noir"]');
  await page.waitForFunction(() => document.querySelectorAll('.pdm-gal-pane .pdm-try-pv canvas').length === 2, null, { timeout: 60000 });
  h.assert(await page.evaluate(() => PS.docs3.state().doc.design !== 'noir'), 'trying a design does not change the document');
  await click(page, '.pdm-gal-pane [data-act="gal-use"]');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.design), 'noir', 'picked design is applied');
  /* save and download */
  await click(page, '[data-act="docs-save"]');
  h.assert(await page.evaluate(() => LE.docs.store.drafts().length === 1), 'draft saved');
  const before = await page.evaluate(() => PS.docs3.state().doc.number);
  await page.evaluate(() => { const A = PS.docs3.api, s = A.st(); s.doc = LE.docs.clearSample(s.doc); A.changed(true); });
  const dl = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 5000, 'downloaded a PDF: ' + dl.name + ' ' + dl.size);
  h.assert(/Tax-Invoice/.test(dl.name), 'file named after the document: ' + dl.name);
  const after = await page.evaluate(() => LE.docs.store.peekNumber('tax-invoice', PS.docs3.state().doc.date));
  h.assert(after !== before, 'the number counter moved on: ' + before + ' → ' + after);
  h.assert(await page.evaluate(() => LE.docs.store.clients().some((c) => c.name === 'Lotus Courtyard Retail')), 'customer remembered');
  /* the help file covers every id on the form */
  const missing = await page.evaluate(async () => {
    const help = await __allHelp();
    return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]);
  });
  h.assert.equal(missing.length, 0, 'every data-le-help id has help text: ' + missing.join(','));
  await page.keyboard.press('Escape');
  h.assert(await page.evaluate(() => document.querySelector('.pdm-work').hidden), 'Escape closes the workbench');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['workbench on a phone: Edit and Preview tabs, no sideways scroll; deep link opens a type'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/?panel=documents&kind=payslip&country=GB&mode=full', 'phone');
  page.setDefaultTimeout(60000);
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state() && PS.docs3.state().doc.kind === 'payslip');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.country), 'GB', 'deep link sets the country');
  await page.waitForSelector('.pdm-tabs [data-view="preview"]', { state: 'visible' });
  h.assert(await h.noOverflow(page), 'no sideways scroll on the form');
  const wide = await page.evaluate(() => [...document.querySelectorAll('.pdm-work *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.pdm-pages'); }).map((e) => e.className).slice(0, 5));
  h.assert.equal(wide.length, 0, 'nothing pokes out of the screen: ' + wide.join(' '));
  await page.click('.pdm-tabs [data-view="preview"]');
  await page.waitForFunction(() => document.querySelectorAll('.pdm-page svg').length >= 1);
  h.assert(await page.evaluate(() => getComputedStyle(document.querySelector('.pdm-main')).display === 'none'), 'preview tab hides the form');
  h.assert(await h.noOverflow(page), 'no sideways scroll on the preview');
  h.assert.noErrors(page);
};

cases['inspector: a Create category with Documents, Tax invoice, Quotation and Receipt cards that open the type; help ids exist'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'desktop');
  page.setDefaultTimeout(60000);
  await h.need(page, ['inspector']);
  await page.waitForFunction(() => window.PS && PS.inspector && PS.inspector.cards('create').length >= 4);
  const ids = await page.evaluate(() => PS.inspector.cards('create'));
  h.assert.equal(JSON.stringify(ids.slice(0, 4)), JSON.stringify(['documents', 'docs-tax-invoice', 'docs-quote', 'docs-receipt']), 'Create cards: ' + ids.join(','));
  h.assert(!(await page.evaluate(() => PS.inspector.cards().some((c) => c === 'panel-documents'))), 'no duplicate auto card for the Documents panel');
  await page.evaluate(() => { localStorage.setItem('le-documents-v1', JSON.stringify({ v: 1, prefs: { country: 'IN' } })); PS.inspector.run('docs-tax-invoice'); });
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.docs3.state(), null, { timeout: 30000 }).catch(() => { throw new Error('the tax invoice card did not open Documents'); });
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.kind + ' ' + PS.docs3.state().doc.country), 'tax-invoice IN', 'the Tax invoice card opens a tax invoice');
  await page.evaluate(() => PS.docs3.close());
  await page.evaluate(() => PS.inspector.run('docs-quote'));
  await page.waitForFunction(() => PS.docs3.state() && PS.docs3.state().doc.kind === 'quote');
  const help = await page.evaluate(async () => { const j = await (await fetch('/assets/data/help/docs.json')).json(); return ['pdf.insp.documents', 'pdf.insp.docs-tax-invoice', 'pdf.insp.docs-quote', 'pdf.insp.docs-receipt', 'pdf.cat.create', 'docs-link-studio'].filter((k) => !j[k]); });
  h.assert.equal(help.length, 0, 'help text for the cards: missing ' + help.join(','));
  h.assert.noErrors(page);
};

cases['Design Studio: the makers gallery links to Business documents in the PDF Studio'] = async ({ browser, base, h }) => {
  const src = require('fs').readFileSync(require('path').join(h.ROOT, 'assets/js/le-studio-makers.js'), 'utf8');
  h.assert(/pdf-studio\/\?panel=documents/.test(src) && /mk-docs-link/.test(src), 'makers gallery has the Business documents link');
};

cases['seasonal: 15 holiday designs render every type on A4 and Letter; legal fields stay legible; decoration stays in the margins and fades in black and white'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, out = { ids: [], tones: {}, bad: [], kinds: 0 };
    const seasonal = R.DESIGNS.filter((d) => d.group === 'Seasonal');
    seasonal.forEach((d) => { out.ids.push(d.id); out.tones[d.tone] = (out.tones[d.tone] || 0) + 1; });
    const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]; };
    const check = (res, tag, need) => {
      res.pages.forEach((pg, pi) => {
        const texts = pg.ops.filter((o) => o.t === 'text');
        const all = texts.map((o) => o.s).join(' ');
        if (pi === 0) need.forEach((w) => { if (all.toLowerCase().indexOf(String(w).toLowerCase()) < 0) out.bad.push(tag + ' missing "' + w + '"'); });
        pg.ops.filter((o) => o.deco && o.box).forEach((o) => {
          const b = o.box;
          const hit = texts.find((t) => { const tb = [t.x, t.y - t.size * 0.8, t.x + t.size * 0.55 * t.s.length, t.y + t.size * 0.25]; return b[0] < tb[2] && b[2] > tb[0] && b[1] < tb[3] && b[3] > tb[1]; });
          if (hit) out.bad.push(tag + ' p' + (pi + 1) + ' decoration over text "' + hit.s.slice(0, 30) + '"');
          const inStrips = b[3] <= 50 || b[1] >= res.H - 40 || b[2] <= 42 || b[0] >= res.W - 42;
          if (!inStrips) out.bad.push(tag + ' decoration in the content area ' + b.map(Math.round));
          const col = o.fill || o.color || o.stroke;
          const onBand = b[3] <= 160 && (R.design(res.design).header === 'band');
          if (col && !onBand && lum(col) < 0.42) out.bad.push(tag + ' decoration too dark for black and white ' + col);
        });
        texts.forEach((t) => { if (t.size < 5) out.bad.push(tag + ' tiny text ' + t.size + ' "' + t.s.slice(0, 20) + '"'); });
      });
    };
    for (const des of seasonal) {
      for (const paper of ['A4', 'Letter']) {
        /* the payment code is covered by its own cases; here the page holds the legal fields and the greeting */
        const doc = D.sample('tax-invoice', 'IN'); doc.design = des.id; doc.paper = paper; doc.greeting = true; doc.payQr.on = false;
        const res = await R.layout(doc);
        const t = D.totals(doc);
        check(res, des.id + ' ' + paper, ['GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', doc.number, D.money(t.total, doc, { plain: true }), 'Season']);
      }
    }
    for (const k of D.KIND_ORDER) {
      const c = k === 'rent-receipt' ? 'IN' : 'GB';
      for (const [i, des] of seasonal.entries()) {
        if (i % 5 !== D.KIND_ORDER.indexOf(k) % 5) continue;
        const doc = D.sample(k, c); doc.design = des.id; doc.paper = i % 2 ? 'Letter' : 'A4';
        const res = await R.layout(doc);
        out.kinds++;
        check(res, k + ' ' + des.id, k === 'letter' ? [] : [doc.number || '']);
      }
    }
    const pdf = await R.pdf(Object.assign(D.sample('quote', 'DE'), { design: 'evergreen', greeting: true, seasonMotif: 'snow' }));
    out.pdf = String.fromCharCode.apply(null, pdf.bytes.slice(0, 5));
    const gr = D.sample('invoice', 'FR'); gr.design = 'carol'; gr.greeting = true; gr.labels = 'both';
    out.fr = (await R.layout(gr)).pages[0].ops.filter((o) => o.t === 'text').map((o) => o.s).join(' ');
    out.greetings = ['US', 'DE', 'JP', 'IN'].map((c) => D.greeting(c, 'local'));
    out.season = ['2026-11-14', '2026-11-15', '2026-12-25', '2027-01-07', '2027-01-08', '2026-07-01'].map((x) => R.seasonOn(x));
    return out;
  });
  h.assert.equal(r.ids.length, 15, '15 seasonal designs');
  h.assert.equal(JSON.stringify(r.tones), JSON.stringify({ Luxury: 5, Classic: 5, Modern: 5 }), '5 luxury, 5 classic, 5 modern: ' + JSON.stringify(r.tones));
  h.assert(r.kinds >= 16, 'every document type rendered with a seasonal design (' + r.kinds + ')');
  h.assert.equal(r.bad.length, 0, r.bad.slice(0, 8).join(' | '));
  h.assert.equal(r.pdf, '%PDF-', 'seasonal PDF export');
  h.assert(/Joyeuses f\u00EAtes/.test(r.fr), 'localised greeting in French');
  h.assert(r.greetings[0].indexOf('Happy holidays') >= 0 && /Festtage/.test(r.greetings[1]) && r.greetings[3].indexOf('Season') === 0, 'greetings: ' + r.greetings.join(' | '));
  h.assert.equal(JSON.stringify(r.season), '[false,true,true,true,false,false]', 'season runs 15 November to 7 January');
  h.assert.noErrors(page);
};

cases['seasonal: the gallery shelf shows in season (mocked date) and the Seasonal filter is always there'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const open = async (iso) => {
    await page.evaluate((d) => { window.LE_DOCS_TODAY = d; PS.docs3.open(LE.docs.sample('invoice', 'GB')); PS.docs3.gallery(); }, iso);
    await page.waitForFunction(() => document.querySelectorAll('.pdm-card').length === LE.docsRender.DESIGNS.length);
    const r = await page.evaluate(() => ({ shelf: document.querySelector('.pdm-gallery').getAttribute('data-shelf'), first: (document.querySelector('.pdm-shelf-h[data-shelf="seasonal"] + .pdm-card') || { getAttribute() { return ''; } }).getAttribute('data-design'), shelves: [...document.querySelectorAll('.pdm-shelf-h')].map((x) => x.getAttribute('data-shelf')), best: document.querySelectorAll('.pdm-shelf-h[data-shelf="best"] ~ .pdm-card').length, head: !!document.querySelector('.pdm-shelf-h[data-shelf="seasonal"]'), chip: !!document.querySelector('.pdm-chip[data-g="Seasonal"]'), touches: !!document.querySelector('[data-le-fold="docs-season"]') }));
    await page.keyboard.press('Escape');
    return r;
  };
  const dec = await open('2026-12-10');
  h.assert(dec.shelf === 'on' && dec.head && dec.first === 'evergreen' && dec.shelves[1] === 'seasonal', 'December: the seasonal shelf follows Best for you: ' + JSON.stringify(dec));
  const jul = await open('2026-07-01');
  h.assert(jul.shelf === 'off' && !jul.head && jul.shelves[0] === 'best' && jul.shelves[1] === 'group-modern' && jul.shelves[jul.shelves.length - 1] === 'group-seasonal', 'July: Best for you, Modern, then the rest: ' + JSON.stringify(jul));
  h.assert(dec.chip && jul.chip, 'the Seasonal filter is always there');
  h.assert(dec.touches, 'seasonal touches are offered in the form');
  await page.evaluate(() => PS.docs3.gallery());
  await page.waitForSelector('.pdm-gallery:not([hidden]) .pdm-chip[data-g="Seasonal"]');
  await page.click('.pdm-chip[data-g="Seasonal"]');
  const n = await page.evaluate(() => [...document.querySelectorAll('.pdm-card')].filter((c) => !c.hidden).length);
  h.assert.equal(n, 15, 'Seasonal filter shows 15 designs');
  await page.click('.pdm-card[data-design="frost"]');
  await page.click('.pdm-gal-pane [data-act="gal-use"]');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.greeting === true), 'picking a seasonal design switches the greeting on');
  h.assert.noErrors(page);
};

cases['gallery draws without stopping the page: no font reaches the page, nothing starts while a finger scrolls, and the picture is the page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { PS.docs3.open(LE.docs.sample('invoice', 'GB')); });
  await page.waitForFunction(() => PS.docs3.state().last);
  await page.waitForTimeout(800);
  const fonts = await page.evaluate(() => { const n = document.fonts.size; PS.docs3.gallery(); return n; });
  await page.waitForSelector('.pdm-gallery .pdm-card');
  await page.waitForFunction(() => +(document.querySelector('.pdm-gallery').getAttribute('data-drawn') || 0) >= 9, null, { timeout: 60000 });
  h.assert.equal(await page.evaluate(() => document.fonts.size), fonts, 'the fonts of the designs stay in the drawing worker (each one added to the page lays all its text out again)');
  /* the finger is down and moving: no design is drawn until it stops */
  await page.click('.pdm-chip[data-g="Classic"]');
  const held = await page.evaluate(async () => {
    const g = document.querySelector('.pdm-gallery'), end = performance.now() + 1200, move = () => document.dispatchEvent(new Event('touchmove'));
    move(); await new Promise((r) => setTimeout(r, 250)); /* a picture already on its way may land */
    const was = g.getAttribute('data-drawn');
    while (performance.now() < end) { move(); await new Promise((r) => setTimeout(r, 40)); }
    const now = g.getAttribute('data-drawn'); document.dispatchEvent(new Event('touchend')); return { was, now };
  });
  h.assert.equal(held.now, held.was, 'nothing is drawn while a finger moves');
  await page.waitForFunction((n) => +document.querySelector('.pdm-gallery').getAttribute('data-drawn') > +n, held.now, { timeout: 60000 });
  /* a turn-by-turn layout is the same layout, and the picture has ink */
  const same = await page.evaluate(async () => {
    const R = LE.docsRender, out = [];
    for (const id of ['halves', 'sentence', 'aurum', 'atlas']) {
      const d = LE.docs.sample('tax-invoice', 'IN'); d.design = id;
      const a = await R.layout(d, { single: true }), b = await R.layout(d, { single: true, turn: R.quietTurn });
      const key = (r) => JSON.stringify(r.pages[0].ops.map((o) => [o.t, o.s, Math.round((o.x || 0) * 100), Math.round((o.y || 0) * 100), o.size]));
      const cv = document.createElement('canvas'); await R.paint(b.pages[0], cv, { width: 300 });
      const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const g = c2.getContext('2d'); g.drawImage(cv, 0, 0);
      const px = g.getImageData(0, 0, c2.width, c2.height).data; let dark = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 380) dark++;
      out.push([id, key(a) === key(b), dark > 200]);
    }
    return out;
  });
  h.assert(same.every((x) => x[1] && x[2]), 'same layout in turns, drawn: ' + JSON.stringify(same));
  h.assert.noErrors(page);
};

cases['addresses: an e-mail or web address never breaks inside a name, in every design'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const bad = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, out = []; await R.designsReady();
    const mails = { s: 'accounts@harrowfinch.example', b: 'bookkeeping.department@ashcombe-estates.example' }, web = 'www.harrowandfinchstudio.example';
    for (const des of R.DESIGNS) for (const kind of ['invoice', 'letter']) {
      const d = D.sample(kind, 'GB'); d.design = des.id; d.seller.email = mails.s; d.seller.website = web; d.buyer.email = mails.b;
      const r = await R.layout(d), T = r.pages[0].ops.filter((o) => o.t === 'text').map((o) => o.s.trim());
      T.forEach((s, i) => { /* a piece of an address must end at the end, after @ or after a dot */
        [mails.s, mails.b, web].forEach((m) => {
          if (s.length < 5 || s === m || m.indexOf(s) < 0) return;
          const at = m.indexOf(s), end = at + s.length;
          if ((at && !/[@.]/.test(m[at - 1])) || (end < m.length && !/[@.]/.test(m[end - 1]))) out.push(des.id + ' ' + kind + ': ' + s + ' | ' + (T[i + 1] || ''));
        });
      });
      if (kind === 'invoice' && T.join('').replace(/\s/g, '').indexOf(mails.s) < 0) out.push(des.id + ': the address is missing');
      const small = r.pages[0].ops.find((o) => o.t === 'text' && o.s.indexOf('@') > 0 && o.size < 5.5); if (small) out.push(des.id + ': too small ' + small.size);
    }
    return out;
  });
  h.assert.equal(bad.length, 0, bad.length + ': ' + bad.slice(0, 8).join(' / '));
  h.assert.noErrors(page);
};

cases['gallery on a phone: the design in use stays in sight, a tap opens it full size, the arrows and a swipe move on, Use this design keeps it'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  page.setDefaultTimeout(60000);
  await h.need(page, ['documents']);
  await page.waitForFunction(() => window.PS && PS.docs3);
  await page.evaluate(() => { window.LE_DOCS_TODAY = '2026-07-01'; PS.docs3.open(LE.docs.sample('invoice', 'GB')); PS.docs3.gallery(); });
  await page.waitForSelector('.pdm-gal-bar:visible');
  h.assert(/Aurum/.test(await page.textContent('.pdm-gal-bar')), 'the design in use is named at the foot');
  h.assert(await h.noOverflow(page), 'no sideways scroll');
  await page.click('.pdm-chip[data-g="Modern"]');
  await page.click('.pdm-card[data-design="halves"]');
  await page.waitForFunction(() => document.querySelector('.pdm-gv-slide[data-id="halves"] canvas'));
  await page.click('[data-act="gal-next"]');
  await page.waitForFunction(() => document.querySelector('.pdm-gal-view').getAttribute('data-shown') !== 'halves');
  await page.click('[data-act="gal-compare"]');
  h.assert(/Aurum/.test(await page.textContent('.pdm-gv-text')), 'Show mine names the design in use');
  h.assert(await page.evaluate(() => document.querySelector('.pdm-gal-view [data-act="gal-use"]').textContent === 'Use ' + LE.docsRender.design(document.querySelector('.pdm-gal-view').getAttribute('data-shown')).name), 'while mine is shown the button still names the design it would switch to');
  h.assert.equal((await page.textContent('.pdm-gal-x')).trim(), 'Close', 'the close button has its word');
  await page.evaluate(() => { const t = document.querySelector('.pdm-gv-track'); t.scrollTo({ left: t.clientWidth * 5, behavior: 'auto' }); });
  await page.waitForFunction(() => /^6 of /.test(document.querySelector('.pdm-gv-n').textContent));
  const id = await page.evaluate(() => document.querySelector('.pdm-gal-view').getAttribute('data-shown'));
  await page.click('.pdm-gal-view [data-act="gal-use"]');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.design + ' ' + document.querySelector('.pdm-gallery').hidden), id + ' true', 'the design shown is the one kept');
  h.assert.noErrors(page);
};

/* Payment codes (le-docs-pay.js): the code on the laid-out page is rasterised and decoded with jsQR. */
async function payTools(page) {
  await page.evaluate(async () => {
    await LE.docsRender.payReady();
    window.__scan = async (doc) => {
      const res = await LE.docsRender.layout(doc);
      let hit = null, box = null;
      res.pages.forEach((p, pi) => p.ops.forEach((o, i) => { if (o.pay && !hit) { hit = { page: pi, op: o }; box = p.ops.slice(0, i).reverse().find((r) => r.t === 'rect' && r.fill === '#FFFFFF'); } }));
      if (!hit) return { found: false, warnings: res.warnings.map((w) => w.text) };
      const pg = res.pages[hit.page], k = 1200 / box.w;
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box.x + ' ' + box.y + ' ' + box.w + ' ' + box.h + '" width="1200" height="1200">' + LE.docsRender.toSVG(pg).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/<text[\s\S]*?<\/text>/g, '') + '</svg>';
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      const c = document.createElement('canvas'); c.width = 1200; c.height = 1200;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 1200); x.drawImage(img, 0, 0, 1200, 1200);
      const jsQR = await LE.qr.decoder();
      const d = x.getImageData(0, 0, 1200, 1200), got = jsQR(d.data, 1200, 1200);
      void k;
      const t = LE.docs.totals(res.doc);
      const inMargins = box.x >= 30 && box.x + box.w <= pg.w - 30 && box.y + box.h <= pg.h - 40;
      return { found: true, data: got ? got.data : null, bytes: got ? got.binaryData.length : 0, due: t.due, total: t.total, box: [box.x, box.y, box.w, box.h], inMargins, pages: res.pages.length, warnings: res.warnings.map((w) => w.text) };
    };
  });
}

cases['payment codes: the UPI code on a tax invoice decodes to the exact upi://pay payload with the amount due and the number'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await payTools(page);
  const r = await page.evaluate(async () => {
    const P = LE.docsPay, D = LE.docs;
    const big = D.sample('tax-invoice', 'IN'); big.number = 'INV/2026-27/014';
    const small = D.sample('tax-invoice', 'IN'); small.number = 'GST-0042'; small.items = [{ description: 'Alteration and tailoring', code: '998821', qty: '2', price: '450', rate: '5' }]; small.paid = '100';
    const want = (doc) => { const t = D.totals(doc); return 'upi://pay?pa=saffronloom@examplebank&pn=' + encodeURIComponent(doc.seller.name) + '&am=' + (t.due / 100).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent(doc.number); };
    const out = { big: await __scan(big), small: await __scan(small), wantBig: want(big), wantSmall: want(small) };
    out.payloadSmall = P.payload(small).text;
    out.qrTool = LE.qr.encode('pay', { upiId: 'saffronloom@examplebank', payee: small.seller.name, amount: (D.totals(small).due / 100).toFixed(2), note: small.number }).text;
    out.off = await (async () => { const d0 = D.sample('tax-invoice', 'IN'); d0.payQr.on = false; return (await __scan(d0)).found; })();
    out.bad = (() => { const d0 = D.sample('tax-invoice', 'IN'); d0.payQr.upi = 'not an id'; return P.check(d0).filter((c) => !c.ok).map((c) => c.id); })();
    out.usd = (() => { const d0 = D.sample('tax-invoice', 'IN'); d0.currency = 'USD'; return P.payload(d0).text; })();
    out.kinds = ['receipt', 'credit-note', 'purchase-order', 'delivery-note'].map((k) => P.offered(Object.assign(D.sample(k, 'IN'), { kind: k })));
    out.quote = await __scan(D.sample('quote', 'IN'));
    out.proforma = await __scan(D.sample('proforma', 'IN'));
    out.designs = [];
    for (const des of LE.docsRender.DESIGNS) { const d0 = D.sample('tax-invoice', 'IN'); d0.design = des.id; d0.paper = des.id.length % 2 ? 'A4' : 'Letter'; const s = await __scan(d0); out.designs.push([des.id, s.found && s.data === want(d0), s.inMargins]); }
    out.self = await P.selfTest(out.wantSmall);
    return out;
  });
  h.assert(r.big.found, 'the code is drawn: ' + JSON.stringify(r.big.warnings));
  h.assert.equal(r.big.data, r.wantBig, 'large invoice: the decoded code is the exact UPI payload');
  h.assert(/&am=\d+\.\d{2}&/.test(r.big.data) && Number(/am=([\d.]+)/.exec(r.big.data)[1]) * 100 === r.big.due, 'the amount in the code is the amount due');
  h.assert.equal(r.small.data, r.wantSmall, 'small invoice with a part payment: amount due and number in the code');
  h.assert.equal(r.payloadSmall, r.qrTool, 'the same string as the QR tool and Scan to pay maker (LE.qr.encode pay)');
  h.assert.equal(r.off, false, 'turned off: no code');
  h.assert(r.bad.indexOf('pay-id') >= 0, 'a wrong UPI ID is reported in the check');
  h.assert.equal(r.usd, '', 'no UPI code for a foreign-currency invoice');
  h.assert.equal(JSON.stringify(r.kinds), '[false,false,false,false]', 'not offered on receipts, credit notes, purchase orders or challans');
  h.assert(r.quote.found && /^upi:\/\/pay\?/.test(r.quote.data) && r.proforma.found && /&am=/.test(r.proforma.data), 'quotes and proforma invoices carry it too');
  const bad = r.designs.filter((d) => !d[1] || !d[2]);
  h.assert.equal(bad.length, 0, 'every design draws a code that decodes, inside the margins: ' + JSON.stringify(bad));
  h.assert.equal(r.self, true, 'selfTest reads the code back');
  h.assert.noErrors(page);
};

cases['payment codes: EPC QR (SEPA) for DE/FR/NL decodes to a valid EPC069-12 string; Pix code matches the BCB checksum'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await payTools(page);
  const r = await page.evaluate(async () => {
    const P = LE.docsPay, D = LE.docs, out = {};
    for (const c of ['DE', 'FR', 'NL']) {
      const doc = D.sample('invoice', c); doc.number = c + '-2026-0019';
      const s = await __scan(doc);
      out[c] = { s, iban: doc.payQr.iban, name: doc.seller.name, labels: doc.labels };
    }
    out.ibans = [P.ibanOk('DE89 3704 0044 0532 0130 00'), P.ibanOk('DE89370400440532013001'), P.ibanOk('GB82WEST12345698765432'), P.ibanOk('NL91ABNA0417164300'), P.ibanOk('FR1420041010050500013M02606'), P.ibanOk('DE8937040044053201300')];
    out.epcLong = P.epc({ iban: 'DE89370400440532013000', name: 'x'.repeat(70), amount: 100, text: 'y'.repeat(140), bic: 'COBADEFFXXX' }).length;
    out.epcBad = P.epc({ iban: 'DE00370400440532013000', name: 'A', amount: 100 });
    /* Pix: the BCB manual's example (static, no amount) has the checksum 1D3D */
    const ex = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304';
    out.crcExample = P.crc16(ex);
    out.crcCheck = P.crc16('123456789');
    out.pixBuilt = P.pix({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' });
    const br = D.sample('invoice', 'BR'); br.number = 'FAT-2026/88';
    out.br = await __scan(br);
    out.brTlv = P.parseTlv(out.br.data || '');
    out.brSub = out.brTlv && P.parseTlv(out.brTlv['26']);
    out.brTx = out.brTlv && P.parseTlv(out.brTlv['62']);
    out.brText = (await LE.docsRender.layout(br)).pages[0].ops.filter((o) => o.t === 'text').map((o) => o.s).join('');
    out.sg = P.offered(D.sample('tax-invoice', 'SG'));
    return out;
  });
  ['DE', 'FR', 'NL'].forEach((c) => {
    const x = r[c], L = String(x.s.data || '').split('\n');
    h.assert(x.s.found && x.s.data, c + ': the code is drawn and decodes');
    h.assert.equal(JSON.stringify(L.slice(0, 4)), '["BCD","002","1","SCT"]', c + ': EPC header (service tag, version 002, UTF-8, SCT)');
    h.assert.equal(L[5], x.name, c + ': beneficiary name');
    h.assert.equal(L[6], x.iban, c + ': IBAN');
    h.assert.equal(L[7], 'EUR' + (x.s.due / 100).toFixed(2), c + ': amount in EUR with a dot and two decimals');
    h.assert(L[8] === '' && L[9] === '' && / ?[A-Z]{2}-2026-0019$/.test(L[10]), c + ': remittance text holds the number: ' + L[10]);
    h.assert(x.s.bytes <= 331, c + ': at most 331 bytes');
  });
  h.assert.equal(JSON.stringify(r.ibans), '[true,false,true,true,true,false]', 'IBAN mod-97 and length checks');
  h.assert(r.epcLong > 0 && r.epcLong <= 331, 'a full-length EPC payload still fits 331 bytes');
  h.assert.equal(r.epcBad, '', 'a wrong IBAN makes no code');
  h.assert.equal(r.crcCheck, '29B1', 'CRC-16/CCITT-FALSE check value');
  h.assert.equal(r.crcExample, '1D3D', 'the Pix manual example checksum');
  h.assert.equal(r.pixBuilt, '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D', 'builds the BCB example exactly');
  h.assert(r.br.found && r.brTlv, 'Brazil: a Pix code decodes as EMV TLV');
  h.assert.equal(r.brSub['00'], 'br.gov.bcb.pix', 'Pix GUI');
  h.assert.equal(r.brTlv['54'], (r.br.due / 100).toFixed(2), 'Pix amount');
  h.assert.equal(r.brTx['05'], 'FAT202688', 'txid from the number (letters and digits)');
  h.assert.equal(r.brTlv['63'], (await page.evaluate((s) => LE.docsPay.crc16(s.slice(0, -4)), r.br.data)), 'Pix checksum');
  h.assert(r.brText.indexOf('Pix copia e cola') >= 0, 'the copy-and-paste code is printed');
  h.assert.equal(r.sg, false, 'Singapore PayNow is not offered (no public specification)');
  h.assert.noErrors(page);
};

cases['e-invoices: Factur-X PDF/A-3 embeds the CII XML with AFRelationship Alternative, PDF/A and Factur-X XMP; XRechnung and IRP JSON pass their checks'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const E = await LE.docsRender.einvoiceReady(), D = LE.docs, out = {};
    const de = D.sample('tax-invoice', 'DE'); de.number = 'RE-2026-0042'; de.buyerRef = '04011000-12345-67'; de.buyer.email = 'eingang@kessler.example'; de.discount = '5%'; de.shipping = '25,00';
    const fx = await E.facturx(de, { date: new Date(Date.UTC(2026, 10, 18, 9, 30)) });
    const raw = new TextDecoder('latin1').decode(fx.bytes);
    out.fx = { check: fx.check, size: fx.bytes.length, has: {} };
    ['/AFRelationship /Alternative', '/Type /EmbeddedFile', '/Subtype /text#2Fxml', '/Type /Filespec', '/EmbeddedFiles', '/OutputIntents', '/GTS_PDFA1', '/Type /Metadata', '<pdfaid:part>3</pdfaid:part>', '<pdfaid:conformance>B</pdfaid:conformance>', '<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>', '<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>', 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#', '/ID [', '/F (factur-x.xml)'].forEach((s) => { out.fx.has[s] = raw.indexOf(s) >= 0; });
    const L = PDFLib, pdf = await L.PDFDocument.load(fx.bytes, { updateMetadata: false });
    const cat = pdf.catalog, af = cat.lookup(L.PDFName.of('AF'), L.PDFArray);
    const spec = af.lookup(0, L.PDFDict);
    const ef = spec.lookup(L.PDFName.of('EF'), L.PDFDict).lookup(L.PDFName.of('F'));
    out.fx.xmlBack = new TextDecoder().decode(L.decodePDFRawStream(ef).decode());
    out.fx.xml = fx.xml;
    out.fx.afRel = String(spec.get(L.PDFName.of('AFRelationship')));
    out.fx.names = String(cat.lookup(L.PDFName.of('Names'), L.PDFDict).lookup(L.PDFName.of('EmbeddedFiles'), L.PDFDict).lookup(L.PDFName.of('Names'), L.PDFArray).lookup(0).decodeText());
    out.fx.params = !!ef.dict.lookup(L.PDFName.of('Params'), L.PDFDict).get(L.PDFName.of('ModDate'));
    const icc = cat.lookup(L.PDFName.of('OutputIntents'), L.PDFArray).lookup(0, L.PDFDict).lookup(L.PDFName.of('DestOutputProfile'));
    const iccBytes = L.decodePDFRawStream(icc).decode();
    out.fx.icc = { size: iccBytes.length, head: (iccBytes[0] << 24 | iccBytes[1] << 16 | iccBytes[2] << 8 | iccBytes[3]) >>> 0, sig: String.fromCharCode(iccBytes[36], iccBytes[37], iccBytes[38], iccBytes[39]), cls: String.fromCharCode(iccBytes[12], iccBytes[13], iccBytes[14], iccBytes[15]) };
    const meta = new TextDecoder().decode(cat.lookup(L.PDFName.of('Metadata')).getContents());
    out.fx.metaTitle = /<dc:title><rdf:Alt><rdf:li xml:lang="x-default">([^<]*)</.exec(meta)[1];
    out.fx.infoTitle = pdf.getTitle();
    out.fx.metaDate = /<xmp:CreateDate>([^<]*)</.exec(meta)[1];
    out.fx.infoDate = pdf.getCreationDate().toISOString();
    out.fx.text = (await __read(fx.bytes)).text.join(' ');
    out.fx.dom = new DOMParser().parseFromString(meta, 'application/xml').getElementsByTagName('parsererror').length;
    /* variants: all pass the EN 16931 checks */
    const v = (fn, k, c) => { const d0 = D.sample(k || 'tax-invoice', c || 'DE'); fn(d0); return E.checkCii(E.cii(d0)); };
    out.variants = {
      plain: v(() => {}), rc: v((d0) => { d0.tax.reverseCharge = true; d0.buyer.vat = 'ATU12345678'; }), small: v((d0) => { d0.tax.reason = 'small'; }), ic: v((d0) => { d0.tax.reason = 'ic'; d0.buyer.vat = 'FR32123456789'; }),
      inclusive: v((d0) => { d0.tax.inclusive = true; d0.discount = '3%'; }), mixed: v((d0) => { d0.items[1].rate = '7'; d0.items[0].discount = '10%'; d0.shipping = '12,50'; d0.paid = '100,00'; }),
      fr: v((d0) => { d0.items[1].rate = '5,5'; }, 'invoice', 'FR'), nl: v(() => {}, 'invoice', 'NL'), credit: v((d0) => { d0.original = 'RE-2026-0007'; }, 'credit-note', 'DE')
    };
    const bad = E.cii(de).replace(/<ram:GrandTotalAmount>[^<]*</, '<ram:GrandTotalAmount>1.00<');
    out.tampered = E.checkCii(bad).errors;
    const swapped = E.cii(de).replace(/(<rsm:ExchangedDocument>)(<ram:ID>[^<]*<\/ram:ID>)(<ram:TypeCode>\d+<\/ram:TypeCode>)/, '$1$3$2');
    out.order = E.checkCii(swapped).errors;
    /* XRechnung */
    const xr = E.build('xrechnung', de);
    out.xr = { check: xr.check, name: xr.name, root: xr.text.slice(0, 200), custom: xr.text.indexOf(E.XR_ID) > 0 };
    const de2 = D.clone(de); de2.buyerRef = ''; de2.buyer.email = '';
    out.xrMissing = E.build('xrechnung', de2).check.errors;
    out.xrMixed = E.checkUbl(E.ubl(Object.assign(D.clone(de), { tax: { inclusive: true } }))).errors;
    /* India IRP JSON */
    const inv = D.sample('tax-invoice', 'IN'); inv.number = 'INV/26-27/0042';
    const ij = E.irp(inv), ic = E.checkIrp(ij);
    out.irp = { check: ic, json: ij, total: D.totals(inv).total };
    const intra = D.sample('tax-invoice', 'IN'); intra.buyer.state = '27'; intra.buyer.gstin = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((ch) => '27AABCT1332L1Z' + ch).find((g) => D.gstinOk(g)); intra.tax.pos = '27';
    out.irpIntra = E.checkIrp(E.irp(intra));
    out.irpIntraTax = E.irp(intra).ItemList.map((x) => [x.CgstAmt > 0, x.IgstAmt]);
    const credit = D.sample('credit-note', 'IN'); credit.original = 'INV/26-27/0040'; credit.originalDate = credit.date;
    out.irpCredit = { check: E.checkIrp(E.irp(credit)), typ: E.irp(credit).DocDtls.Typ, ref: E.irp(credit).RefDtls };
    const broken = JSON.parse(JSON.stringify(ij)); broken.ValDtls.TotInvVal += 50; broken.DocDtls.Dt = '2026-11-18'; broken.ItemList[0].HsnCd = '50';
    out.irpBroken = E.checkIrp(broken).errors;
    out.formats = ['DE', 'FR', 'NL', 'IN', 'GB', 'US'].map((c) => E.formats(D.sample(c === 'IN' ? 'tax-invoice' : 'invoice', c)).join('+'));
    return out;
  });
  h.assert(r.fx.check.ok, 'Factur-X XML passes the EN 16931 checks: ' + r.fx.check.errors.join('; '));
  Object.keys(r.fx.has).forEach((k) => h.assert(r.fx.has[k], 'Factur-X PDF has ' + k));
  h.assert.equal(r.fx.xmlBack, r.fx.xml, 'the embedded factur-x.xml is the XML');
  h.assert.equal(r.fx.afRel, '/Alternative', 'AFRelationship /Alternative on the file spec in /AF');
  h.assert.equal(r.fx.names, 'factur-x.xml', 'named factur-x.xml in the EmbeddedFiles tree');
  h.assert(r.fx.params, 'embedded file has Params with ModDate');
  h.assert(r.fx.icc.head === r.fx.icc.size && r.fx.icc.sig === 'acsp' && r.fx.icc.cls === 'mntr', 'sRGB ICC output intent is a well-formed profile: ' + JSON.stringify(r.fx.icc));
  h.assert.equal(r.fx.metaTitle, r.fx.infoTitle, 'XMP dc:title = Info Title');
  h.assert.equal(r.fx.metaDate, r.fx.infoDate.replace(/\.\d{3}Z$/, 'Z'), 'XMP CreateDate = Info CreationDate');
  h.assert.equal(r.fx.dom, 0, 'XMP is well-formed XML');
  h.assert(r.fx.text.indexOf('RE-2026-0042') >= 0, 'the PDF still reads as the invoice');
  Object.keys(r.variants).forEach((k) => h.assert(r.variants[k].ok, 'CII variant ' + k + ': ' + r.variants[k].errors.join('; ')));
  h.assert(r.tampered.some((e) => /BR-CO-15/.test(e)), 'a wrong grand total is caught (BR-CO-15)');
  h.assert(r.order.some((e) => /out of order/.test(e)), 'elements out of XSD order are caught: ' + r.order.join('; '));
  h.assert(r.xr.check.ok, 'XRechnung passes: ' + r.xr.check.errors.join('; '));
  h.assert(r.xr.custom && /ubl:Invoice/.test(r.xr.root) && /xrechnung\.xml$/.test(r.xr.name), 'XRechnung 3.0 UBL invoice');
  h.assert(r.xrMissing.some((e) => /BR-DE-15/.test(e)) && r.xrMissing.some((e) => /BT-49/.test(e)), 'missing Leitweg-ID and buyer address are reported: ' + r.xrMissing.join('; '));
  h.assert.equal(r.xrMixed.length, 0, 'tax-inclusive prices still add up in UBL: ' + r.xrMixed.join('; '));
  h.assert(r.irp.check.ok, 'IRP JSON passes: ' + r.irp.check.errors.join('; '));
  const j = r.irp.json;
  h.assert.equal(j.Version, '1.1', 'schema version 1.1');
  h.assert.equal(j.DocDtls.No, 'INV/26-27/0042', 'document number');
  h.assert(/^\d{2}\/\d{2}\/\d{4}$/.test(j.DocDtls.Dt), 'date DD/MM/YYYY');
  h.assert.equal(Math.round(j.ValDtls.TotInvVal * 100), r.irp.total, 'invoice value = the document total');
  h.assert(j.ItemList.every((x) => x.IgstAmt > 0 && !x.CgstAmt), 'inter-state: IGST on every item');
  h.assert.equal(j.SellerDtls.Pin, 400050, 'PIN read from the address');
  h.assert(r.irpIntra.ok && r.irpIntraTax.every((x) => x[0] && !x[1]), 'intra-state: CGST + SGST: ' + r.irpIntra.errors.join('; '));
  h.assert(r.irpCredit.check.ok && r.irpCredit.typ === 'CRN' && r.irpCredit.ref.PrecDocDtls[0].InvNo === 'INV/26-27/0040', 'credit note: CRN with the original invoice: ' + r.irpCredit.check.errors.join('; '));
  h.assert(r.irpBroken.some((e) => /TotInvVal/.test(e)) && r.irpBroken.some((e) => /Dt/.test(e)) && r.irpBroken.some((e) => /HsnCd/.test(e)), 'broken JSON is caught: ' + r.irpBroken.join('; '));
  h.assert.equal(JSON.stringify(r.formats), JSON.stringify(['facturx+xrechnung', 'facturx', 'facturx', 'irp', '', '']), 'formats per country');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['business profile: LE.profile prefills a new document (name, ids, logo, UPI); Documents’ own saved profile is the fallback'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await h.need(page, ['profile']);
  const r = await page.evaluate(() => {
    const D = LE.docs, had = LE.profile;
    D.store.eraseAll();
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const KEY = 'le-business-profile', keep = localStorage.getItem(KEY);
    let real = null;
    if (had && had.toSeller && had.set) {
      /* the real shared profile (le-profile.js), read through LE.profile.toSeller() */
      had.set({ name: 'Kesar Kitchen', legal: 'Kesar Kitchen Foods LLP', country: 'IN', ids: { gstin: '27AAPFU0939F1ZV' }, address1: '12 Station Road', city: 'Pune', region: 'Maharashtra', postcode: '411001', upi: 'kesarkitchen@okbank', logo: png, colors: { primary: '#7A2E1D' }, email: 'hello@kesar.example', phone: '+91 98765 43210' });
      const x = D.blank('tax-invoice', 'IN');
      real = { name: x.seller.name, trade: x.seller.trade, gstin: x.seller.gstin, upi: x.payQr && x.payQr.upi, on: x.payQr && x.payQr.on, logo: !!x.logo, accent: x.accent, pin: /411001/.test(x.seller.address) };
      if (keep == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, keep);
      if (had.clear && keep == null) had.clear();
    }
    LE.profile = { get: () => ({ name: 'Kesar Kitchen', legalName: 'Kesar Kitchen Foods LLP', country: 'IN', gstin: '27AAPFU0939F1ZV', address: '12 Station Road\nPune, Maharashtra 411001', upi: 'kesarkitchen@okbank', logo: png, colors: ['#7A2E1D'], email: 'hello@kesar.example', phone: '+91 98765 43210' }) };
    const a = D.blank('tax-invoice', 'IN');
    const other = D.blank('invoice', 'DE');
    delete LE.profile;
    D.store.saveProfile({ country: 'IN', name: 'Own Saved Traders', gstin: '29AABCT1332L1ZA', upi: 'own@bank' });
    const b = D.blank('tax-invoice', 'IN');
    if (had) LE.profile = had;
    D.store.eraseAll();
    return { real, a: { name: a.seller.name, trade: a.seller.trade, gstin: a.seller.gstin, upi: a.payQr && a.payQr.upi, on: a.payQr && a.payQr.on, logo: !!a.logo, accent: a.accent, email: a.seller.email, noUpiInSeller: !('upi' in a.seller) }, other: other.seller.name || '', b: { name: b.seller.name, upi: b.payQr && b.payQr.upi } };
  });
  h.assert(r.real, 'the real LE.profile module is available in the PDF Studio');
  h.assert(r.real.name === 'Kesar Kitchen Foods LLP' && r.real.trade === 'Kesar Kitchen' && r.real.gstin === '27AAPFU0939F1ZV' && r.real.upi === 'kesarkitchen@okbank' && r.real.on && r.real.logo && r.real.accent === '#7A2E1D' && r.real.pin, 'LE.profile.toSeller() fills the document: ' + JSON.stringify(r.real));
  h.assert.equal(r.a.name, 'Kesar Kitchen Foods LLP', 'legal name from the shared profile');
  h.assert.equal(r.a.trade, 'Kesar Kitchen', 'trade name kept');
  h.assert.equal(r.a.gstin, '27AAPFU0939F1ZV', 'GSTIN from the profile');
  h.assert(r.a.upi === 'kesarkitchen@okbank' && r.a.on === true, 'UPI ID fills the payment code and turns it on');
  h.assert(r.a.logo && r.a.accent === '#7A2E1D' && r.a.email === 'hello@kesar.example' && r.a.noUpiInSeller, 'logo, brand colour and contact: ' + JSON.stringify(r.a));
  h.assert.equal(r.other, '', 'a profile for India does not fill a German document');
  h.assert(r.b.name === 'Own Saved Traders' && r.b.upi === 'own@bank', 'without LE.profile, the Documents profile is used');
  h.assert.noErrors(page);
};

cases['workbench: payment code and e-invoice controls; IRP JSON and Factur-X download; phone fits'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); const d = LE.docs.sample('tax-invoice', 'IN'); PS.docs3.open(d); });
  await page.waitForFunction(() => document.querySelector('.pdm-work').getAttribute('data-ready') === '1' && document.querySelector('[data-path="payQr.on"]'));
  h.assert(await page.evaluate(() => document.querySelector('[data-path="payQr.on"]').checked && !!document.querySelector('[data-path="payQr.upi"]')), 'payment code switch and UPI ID field');
  await page.waitForFunction(() => /Pay by UPI/i.test(document.querySelector('.pdm-pages').textContent) && /Scan with any/.test(document.querySelector('.pdm-pages').textContent));
  h.assert(await page.evaluate(() => [...document.querySelectorAll('.pdm-chk')].some((c) => c.getAttribute('data-check') === 'pay-ok')), 'the check confirms the code');
  const dl = await h.capture(page, () => sampleAnyway(page, '[data-einv="irp"]'), 60000);
  const j = JSON.parse(dl.buf.toString('utf8'));
  h.assert(/irp\.json$/.test(dl.name) && j.Version === '1.1' && j.ItemList.length === 3, 'IRP JSON downloaded: ' + dl.name);
  h.assert(await page.evaluate(() => PS.docs3.lastEinvoice.ok), 'IRP JSON passed its checks');
  const pdf = await h.capture(page, () => sampleAnyway(page, '[data-act="docs-pdf"]'), 60000);
  h.assert(pdf.buf.slice(0, 5).toString() === '%PDF-', 'PDF with the code downloads');
  h.assert.equal(await page.evaluate(() => PS.docs3.lastScan), true, 'the code was test-scanned before download');
  /* Germany: Factur-X */
  await page.evaluate(() => { const d = LE.docs.sample('invoice', 'DE'); d.buyer.email = 'ap@kessler.example'; PS.docs3.open(d); });
  await page.waitForFunction(() => document.querySelector('[data-einv="facturx"]') && document.querySelector('[data-path="payQr.iban"]'));
  const fx = await h.capture(page, () => sampleAnyway(page, '[data-einv="facturx"]'), 60000);
  h.assert(fx.buf.slice(0, 5).toString() === '%PDF-' && fx.buf.toString('latin1').indexOf('factur-x.xml') > 0 && /factur-x\.pdf$/.test(fx.name), 'Factur-X PDF downloaded: ' + fx.name);
  /* XRechnung without a Leitweg-ID: the problems are listed, not a silent bad file */
  await sampleAnyway(page, '[data-einv="xrechnung"]');
  await page.waitForSelector('.pdm-einv-out .pdm-chk');
  h.assert(/Leitweg|BR-DE-15/.test(await page.textContent('.pdm-einv-out')), 'missing buyer reference is shown');
  const missing = await page.evaluate(async () => { const help = await __allHelp(); return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]); });
  h.assert.equal(missing.length, 0, 'help for every id: ' + missing.join(','));
  /* phone */
  const ph = await h.open(browser, base, '/pdf-studio/', 'phone');
  ph.setDefaultTimeout(60000);
  await h.need(ph, ['documents']);
  await ph.waitForFunction(() => window.PS && PS.docs3);
  await ph.evaluate(() => { const d = LE.docs.sample('tax-invoice', 'IN'); PS.docs3.open(d); });
  await ph.waitForSelector('[data-einv="irp"]');
  h.assert(await h.noOverflow(ph), 'no sideways scroll on a phone with the new controls');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

/* ---------- guided mode, smart prefill, needs() and the premium designs ---------- */

cases['wizard: a tax invoice opens on a few big designs and is done in at most 5 steps with progress and Back; the finished document downloads and is remembered for the next one'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); LE.docs.store.prefs({ country: 'IN' }); PS.openPanel('documents'); });
  await page.waitForSelector('.pdm-kind[data-kind="tax-invoice"]');
  await page.click('.pdm-kind[data-kind="tax-invoice"]');
  await page.waitForSelector('.pdm-work[data-mode="wizard"] .pdm-wz-intro');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === true && !!document.querySelector('.pdm-wz-intro .pdm-sample')), 'a first document opens filled with sample data, marked Sample');
  /* the design comes first: a few live pictures, one tap picks */
  await page.waitForFunction(() => document.querySelectorAll('.pdm-wz-look-pv canvas').length >= 6, null, { timeout: 60000 });
  const pick = await page.evaluate(() => document.querySelectorAll('.pdm-wz-look[data-design]')[1].getAttribute('data-design'));
  await page.click('.pdm-wz-look[data-design="' + pick + '"]');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.design + ' ' + document.querySelectorAll('.pdm-wz-look.is-on').length), pick + ' 1', 'the tapped design is used and marked');
  await page.click('[data-act="wz-next"]');
  const seen = [];
  for (let i = 0; i < 10; i++) {
    await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
    const s = await page.evaluate(() => { const w = document.querySelector('.pdm-wz[data-step]'); return w ? { id: w.getAttribute('data-step'), count: document.querySelector('.pdm-wz-count').textContent, now: [...document.querySelectorAll('.pdm-wz-segs button')].findIndex((b) => b.getAttribute('aria-current') === 'step'), back: !!document.querySelector('[data-act="wz-back"]'), skip: !!document.querySelector('[data-act="wz-skip"]') } : null; });
    if (!s) break;
    seen.push(s);
    if (s.id === 'to') {
      /* a new client, typed in the wizard */
      await page.click('.pdm-wz-choice[data-v="new"]');
      await page.waitForSelector('.pdm-wz [data-path="buyer.name"]');
      await page.fill('.pdm-wz [data-path="buyer.name"]', 'Lotus Courtyard Retail');
      await page.fill('.pdm-wz [data-path="buyer.address"]', '12 MG Road\nPune, Maharashtra 411001');
      await page.waitForSelector('.pdm-wz-q .pdm-chip[data-v="same"]');
      await page.click('.pdm-wz-q .pdm-chip[data-v="same"]');
      /* the part of the page being filled is lit up, and follows the field */
      await page.focus('.pdm-wz [data-path="buyer.name"]');
      await page.waitForFunction(() => {
        const hl = document.querySelector('.pdm-pages .pdm-hl'); if (!hl || !PS.docs3.state().last) return false;
        const res = PS.docs3.state().last, o = res.pages[0].ops.find((x) => x.t === 'text' && x.s === 'Lotus Courtyard Retail'); if (!o) return false;
        const L = parseFloat(hl.style.left) / 100 * res.W, T = parseFloat(hl.style.top) / 100 * res.H, B = T + parseFloat(hl.style.height) / 100 * res.H;
        return L <= o.x && T < o.y && B > o.y && B - T < 60;
      }, null, { timeout: 20000 });
    }
    if (s.id === 'items') {
      await page.waitForSelector('[data-act="wz-add-line"]');
      /* the whole row of the line being edited, not the column of names; the next line has its own */
      for (const n of [0, 1]) {
        if (n) await page.click('.pdm-wz-shut[data-line="1"]');
        await page.waitForFunction((n) => {
          const hl = document.querySelector('.pdm-pages .pdm-hl'), st = PS.docs3.state(), res = st.last; if (!hl || !res) return false;
          const it = st.doc.items[n], T = res.pages[0].ops.filter((o) => o.t === 'text' && !o.wm), t = LE.docs.totals(st.doc).lines, amt = LE.docs.money(t[n].net, st.doc, { plain: true });
          const name = T.find((o) => it.description.indexOf(o.s.trim()) === 0 && o.s.length > 6), money = T.find((o) => o.s === amt && name && Math.abs(o.y - name.y) < 4), other = T.find((o) => st.doc.items[1 - n].description.indexOf(o.s.trim()) === 0 && o.s.length > 6);
          if (!name || !money || !other) return false;
          const L = parseFloat(hl.style.left) / 100 * res.W, R = L + parseFloat(hl.style.width) / 100 * res.W, Y = parseFloat(hl.style.top) / 100 * res.H, B = Y + parseFloat(hl.style.height) / 100 * res.H;
          return L <= name.x && R >= money.x + 10 && Y < name.y && B > name.y && !(other.y > Y && other.y < B);
        }, n, { timeout: 20000 });
      }
      h.assert(await page.$('.pdm-wz .pdm-wz-chips .pdm-chip[aria-pressed="true"]'), 'the country rate is picked on each line');
    }
    if (seen.length === 2) { await page.click('[data-act="wz-back"]'); await page.waitForSelector('.pdm-wz[data-step="from"]'); await page.click('[data-act="wz-next"]'); await page.waitForSelector('.pdm-wz[data-step="to"]'); }
    await page.click('[data-act="wz-next"]');
  }
  await page.waitForSelector('.pdm-wz-done');
  const ids = seen.map((s) => s.id).filter((x, i, a) => a.indexOf(x) === i);
  h.assert(ids.length <= 5, 'at most 5 steps for an invoice: ' + ids.join(','));
  h.assert.equal(ids.join(','), 'from,to,items,when,pay', 'business, client, lines, dates, payment');
  h.assert(seen.every((s, i) => s.back && s.skip === (s.id !== 'pay') && /Step \d of 5/.test(s.count) && s.now === ids.indexOf(s.id)), 'progress, Back on every step, Skip to finish on all but the last');
  const st = await page.evaluate(() => { const d = PS.docs3.state().doc; return { buyer: d.buyer.name, pos: d.tax.pos, state: d.buyer.state, sample: d.sampleMark, inter: LE.docs.totals(d).split }; });
  h.assert(st.buyer === 'Lotus Courtyard Retail' && st.sample, 'the client typed in the wizard: ' + JSON.stringify(st));
  h.assert(st.pos === '27' && st.inter && !st.inter.inter, 'India: same state, so CGST + SGST: ' + JSON.stringify(st));
  h.assert.equal(await page.evaluate(() => LE.docs.sampleParts(PS.docs3.state().doc).map((p) => p.id).join()), 'seller,lines,payment,sign,reference,notes', 'every part but the client is still the sample');
  /* the rest made the person's own */
  await page.evaluate(() => {
    const A = PS.docs3.api, s = A.st(); s.doc = LE.docs.clearSample(s.doc);
    s.doc.seller = { name: 'Meera Prints', state: '27' }; s.doc.items = [{ description: 'Block printed cushion covers', qty: '20', price: '450', rate: '5', code: '6304' }];
    A.changed(true);
  });
  const dl = await h.capture(page, () => page.click('.pdm-wz-done [data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 5000, 'downloads the finished PDF from the last screen');
  const mem = await page.evaluate(() => LE.docs.store.recent('tax-invoice', 'IN'));
  h.assert(mem && mem.buyer && mem.buyer.name === 'Lotus Courtyard Retail' && mem.items.length >= 1, 'the finished document is remembered: ' + JSON.stringify(mem && mem.buyer));
  /* the next one starts from it */
  await page.click('[data-act="wz-another"]');
  await page.waitForSelector('.pdm-wz-intro');
  const next = await page.evaluate(() => { const s = PS.docs3.state(); return { src: s.source, buyer: s.doc.buyer.name, items: s.doc.items.length, sample: !!s.doc.sampleMark, number: s.doc.number }; });
  h.assert(next.src === 'previous' && next.buyer === 'Lotus Courtyard Retail' && next.items >= 1 && !next.sample, 'Make another starts from the previous invoice: ' + JSON.stringify(next));
  h.assert(/0002$/.test(next.number), 'and the number moves on: ' + next.number);
  const missing = await page.evaluate(async () => { const help = await __allHelp(); return [...document.querySelectorAll('.pdm-work [data-le-help]')].map((e) => e.getAttribute('data-le-help')).filter((id) => !help[id]); });
  h.assert.equal(missing.length, 0, 'help text for every id in the wizard: ' + missing.join(','));
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['wizard: skipping everything still gives a complete, marked sample invoice; every document type has its own short question set'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.openNew('invoice', 'GB', 'wizard'); });
  await page.waitForSelector('.pdm-wz-intro');
  await page.click('.pdm-foot-acts [data-act="wz-next"]');
  await page.click('.pdm-wz [data-act="wz-skip"]');
  await page.waitForSelector('.pdm-wz-done [data-act="docs-pdf"]');
  const r = await page.evaluate(async () => {
    const d = PS.docs3.state().doc, res = await LE.docsRender.layout(d), t = LE.docs.totals(d);
    const texts = res.pages[0].ops.filter((o) => o.t === 'text');
    return { buyer: d.buyer.name, seller: d.seller.name, lines: d.items.filter((x) => x.description).length, total: t.total, mark: texts.some((o) => o.wm && /SAMPLE/.test(o.s)), warn: document.querySelector('.pdm-wz-warn') && document.querySelector('.pdm-wz-warn').textContent,
      money: texts.map((o) => o.s).join(' ').indexOf(LE.docs.money(t.total, d, { plain: true })) >= 0 };
  });
  h.assert(r.buyer && r.seller && r.lines >= 2 && r.total > 0 && r.money, 'a complete invoice with sample data: ' + JSON.stringify(r));
  h.assert(r.mark && /sample/i.test(r.warn || ''), 'marked SAMPLE on the page and on the screen');
  const sets = await page.evaluate(() => {
    const W = PS.docs3.wizard, out = {};
    LE.docs.KIND_ORDER.forEach((k) => { const c = k === 'rent-receipt' || k === 'tax-invoice' ? 'IN' : 'GB'; out[k] = W.steps(LE.docs.sample(k, c)); });
    return out;
  });
  Object.keys(sets).forEach((k) => h.assert(sets[k].length >= 2 && sets[k].length <= 5, k + ': its own short set: ' + sets[k].join(',')));
  h.assert.equal(sets.payslip.join(','), 'from,employee,period,earnings', 'payslip questions');
  h.assert.equal(sets['rent-receipt'].join(','), 'people,rent', 'rent receipt questions');
  h.assert(sets['credit-note'].indexOf('pay') < 0 && sets['purchase-order'].indexOf('pay') < 0, 'no payment question where nobody pays you');
  /* each type's steps render without errors */
  for (const k of ['quote', 'receipt', 'credit-note', 'purchase-order', 'delivery-note', 'statement', 'payslip', 'rent-receipt', 'letter', 'timesheet', 'expense-report', 'packing-list']) {
    await page.evaluate((k) => PS.docs3.openNew(k, k === 'rent-receipt' ? 'IN' : 'GB', 'wizard'), k);
    await page.waitForSelector('.pdm-wz-intro');
    await page.click('[data-act="wz-next"]');
    for (let i = 0; i < 6; i++) {
      const done = await page.$('.pdm-wz-done');
      if (done) break;
      await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
      if (await page.$('.pdm-wz-done')) break;
      await page.click('[data-act="wz-next"]');
    }
    await page.waitForSelector('.pdm-wz-done', { timeout: 20000 }).catch(() => { throw new Error(k + ': the wizard did not reach the end'); });
  }
  h.assert.noErrors(page);
};

cases['prefill: the previous invoice (LE.profile.recent or Documents’ memory) fills the client, lines and terms; sample data clears in one tap'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, had = LE.profile;
    D.store.eraseAll();
    const out = {};
    /* Documents' own memory */
    const prev = D.clearSample(D.sample('invoice', 'GB')); prev.buyer = { name: 'Hollins and Grey', address: '9 Mill Lane\nBath BA1 2HB' }; prev.items = [{ description: 'Quarterly retainer', qty: '1', price: '2,400.00', rate: '20' }]; prev.due = D.addDays(prev.date, 14); prev.terms_text = 'Net 14';
    D.store.remember('invoice', 'GB', D.memoryOf(prev));
    if (had) LE.profile = Object.assign({}, had, { recent: undefined });
    const a = D.prefill('invoice', 'GB');
    out.own = { src: a.source, buyer: a.doc.buyer.name, item: a.doc.items[0].description, due: Math.round((new Date(a.doc.due) - new Date(a.doc.date)) / 864e5), terms: a.doc.terms_text, sample: !!a.doc.sampleMark };
    /* the shared profile's memory wins when it has one */
    LE.profile = Object.assign({}, had || {}, { recent: (k) => k === 'invoice' ? [{ country: 'GB', buyer: { name: 'Calder & Reyes Partners' }, items: [{ description: 'Brand workshop', qty: '2', price: '900.00' }] }] : null });
    const b = D.prefill('invoice', 'GB');
    out.shared = { src: b.source, buyer: b.doc.buyer.name, item: b.doc.items[0].description };
    /* nothing remembered: sample data, marked, and Clear sample keeps the business */
    D.store.eraseAll();
    LE.profile = Object.assign({}, had || {}, { recent: () => null });
    const c = D.prefill('quote', 'GB');
    const cleared = D.clearSample(c.doc, false);
    out.sample = { src: c.source, mark: c.doc.sampleMark, buyer: c.doc.buyer.name, lines: c.doc.items.length, clearedBuyer: cleared.buyer.name || '', clearedMark: cleared.sampleMark, clearedLines: cleared.items.filter((x) => x.description).length };
    LE.profile = had;
    return out;
  });
  h.assert(r.own.src === 'previous' && r.own.buyer === 'Hollins and Grey' && r.own.item === 'Quarterly retainer' && r.own.due === 14 && r.own.terms === 'Net 14' && !r.own.sample, 'Documents’ memory: ' + JSON.stringify(r.own));
  h.assert(r.shared.src === 'previous' && r.shared.buyer === 'Calder & Reyes Partners' && r.shared.item === 'Brand workshop', 'LE.profile.recent(kind): ' + JSON.stringify(r.shared));
  h.assert(r.sample.src === 'sample' && r.sample.mark === true && r.sample.buyer && r.sample.lines >= 2, 'no history: sample data marked Sample');
  h.assert(r.sample.clearedBuyer === '' && r.sample.clearedMark === false && r.sample.clearedLines === 0, 'Clear sample empties the client and lines: ' + JSON.stringify(r.sample));
  h.assert.noErrors(page);
};

cases['full view: fields follow what the business needs (LE.profile.needs, with Documents’ own rules when it is missing); legal fields are never hidden'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const vis = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return 'absent'; return e.closest('details:not([open])') ? 'folded' : 'open'; }, sel);
  /* no needs() at all: the stub fallback */
  await page.evaluate(() => { window.__hadProfile = LE.profile; LE.profile = Object.assign({}, LE.profile || {}); delete LE.profile.needs; PS.docs3.open(LE.docs.sample('invoice', 'US')); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="buyer.name"]');
  h.assert.equal(await vis('[data-path="irn"]'), 'absent', 'US invoice: no IRN field');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'absent', 'US invoice: no place of supply');
  h.assert.equal(await vis('[data-path="due"]'), 'open', 'due date open');
  h.assert.equal(await vis('[data-path="reference"]'), 'folded', 'reference in More details');
  h.assert.equal(await vis('[data-path="currency"]'), 'folded', 'currency in More details');
  await page.evaluate(() => PS.docs3.open(LE.docs.sample('tax-invoice', 'IN')));
  await page.waitForSelector('[data-path="tax.pos"]');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'open', 'India tax invoice: place of supply open');
  h.assert.equal(await vis('[data-path="buyer.gstin"]'), 'open', 'and the buyer GSTIN');
  h.assert.equal(await vis('[data-path="irn"]'), 'folded', 'IRN offered in More details');
  /* a stub needs(): hides, opens and folds, but never hides what the law asks for */
  await page.evaluate(() => { LE.profile.needs = (k) => ({ shipTo: 'hidden', reference: 'required', irn: 'hidden', placeOfSupply: 'hidden', 'buyer.taxId': 'hidden' }[k] || null); PS.docs3.open(LE.docs.sample('tax-invoice', 'IN')); });
  await page.waitForSelector('[data-path="buyer.name"]');
  h.assert.equal(await vis('[data-path="shipTo.name"]'), 'absent', 'needs(shipTo) = hidden');
  h.assert.equal(await vis('[data-path="reference"]'), 'open', 'needs(reference) = required');
  h.assert.equal(await vis('[data-path="irn"]'), 'absent', 'needs(irn) = hidden');
  h.assert.equal(await vis('[data-path="tax.pos"]'), 'open', 'a legally required field stays, whatever needs() says');
  h.assert.equal(await vis('[data-path="buyer.gstin"]'), 'open', 'the buyer GSTIN on an Indian tax invoice stays');
  const folds = await page.evaluate(() => [...document.querySelectorAll('.pdm-work details.le-fold')].filter((d) => !d.getAttribute('data-le-fold-desc')).map((d) => d.getAttribute('data-le-fold')));
  h.assert.equal(folds.length, 0, 'every fold says what is inside (data-le-fold-desc): ' + folds.join(','));
  await page.evaluate(() => { LE.profile = window.__hadProfile; });
  h.assert.noErrors(page);
};

/* the background colour under a point of a laid-out page (the top-most filled shape, alpha blended) */
async function legibility(page) {
  await page.evaluate(() => {
    window.__legible = (res) => {
      const R = LE.docsRender, bad = [];
      const blend = (a, b, t) => R.mix(b, a, t);
      res.pages.forEach((pg, pi) => {
        const ops = pg.ops;
        const inside = (o, x, y) => {
          if (o.t === 'rect' && o.fill) return x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
          if (o.t === 'circle' && o.fill) return (x - o.cx) * (x - o.cx) + (y - o.cy) * (y - o.cy) <= o.r * o.r;
          if (o.t === 'img' && o.tone) return x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h;
          if (o.t === 'path' && o.fill && o.box && !o.pay) return x >= o.box[0] && x <= o.box[2] && y >= o.box[1] && y <= o.box[3];
          return false;
        };
        const bg = (i, x, y) => {
          for (let j = i - 1; j >= 0; j--) {
            const o = ops[j];
            if (!inside(o, x, y)) continue;
            const c = o.t === 'img' ? o.tone : o.fill;
            return o.alpha != null && o.alpha < 1 ? blend(c, bg(j, x, y), o.alpha) : c;
          }
          return '#FFFFFF';
        };
        ops.forEach((o, i) => {
          if (o.t !== 'text' || o.wm || o.rot) return;
          const w = o.size * 0.42 * Array.from(o.s).length;
          /* big display type is narrower than the estimate: its first letters are checked */
          (o.size >= 20 ? [o.x + 1, o.x + o.size * 0.5] : [o.x + 1, o.x + w / 2, o.x + w - 1]).forEach((x) => {
            const b = bg(i, x, o.y - o.size * 0.3), need = o.size >= 14 ? 3 : 4.5, cr = R.contrast(o.color, b);
            if (cr < need) bad.push('p' + (pi + 1) + ' "' + o.s.slice(0, 24) + '" ' + o.color + ' on ' + b + ' = ' + cr.toFixed(2));
          });
        });
      });
      return bad.filter((x, i, a) => a.indexOf(x) === i);
    };
  });
}

cases['premium designs: 24 new and 8 upgraded render on A4 and Letter; legal fields legible on their backgrounds; vector text; art stays on the page'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await legibility(page);
  const r = await page.evaluate(async () => {
    const R = LE.docsRender, D = LE.docs, X = LE.docsDesigns, out = { ids: X.ids.slice(), groups: {}, bad: [], media: {}, icons: 0, qr: {} };
    X.ids.forEach((id) => { const g = R.design(id).group; out.groups[g] = (out.groups[g] || 0) + 1; });
    for (const id of X.ids.concat(X.upgraded)) {
      for (const paper of ['A4', 'Letter']) {
        const doc = D.sample('tax-invoice', 'IN'); doc.design = id; doc.paper = paper; doc.stamp = paper === 'A4' ? 'paid' : '';
        const res = await R.layout(doc), t = D.totals(doc);
        const ops = res.pages.flatMap((p) => p.ops), texts = ops.filter((o) => o.t === 'text'), all = texts.map((o) => o.s).join(' ');
        ['GSTIN', 'HSN/SAC', 'Place of supply', 'Reverse charge', doc.number, D.money(t.total, doc, { plain: true }), 'Authorised signatory'].forEach((w) => { if (all.toLowerCase().indexOf(String(w).toLowerCase()) < 0) out.bad.push(id + ' ' + paper + ' missing ' + w); });
        if (res.warnings.length) out.bad.push(id + ' ' + paper + ' warning ' + res.warnings.map((w) => w.text).join(';'));
        texts.forEach((o) => { if (o.size < 5) out.bad.push(id + ' tiny text ' + o.s); if (!o.rot && (o.x < 0 || o.x > res.W || o.y < 0 || o.y > res.H)) out.bad.push(id + ' text off the page ' + o.s); });
        ops.filter((o) => o.deco && o.box).forEach((o) => { const b = o.box; if (b[0] < -2 || b[1] < -2 || b[2] > res.W + 2 || b[3] > res.H + 2) out.bad.push(id + ' art outside the page ' + b.map(Math.round)); });
        __legible(res).slice(0, 3).forEach((x) => out.bad.push(id + ' ' + paper + ' ' + x));
        if (!texts.some((o) => o.s === 'PAID') && paper === 'A4') out.bad.push(id + ' no stamp');
        ops.filter((o) => o.t === 'img' && o.media).forEach((o) => { out.media[id] = Math.round(o.src.length * 0.75 / 1024); });
        out.icons += ops.filter((o) => o.icon).length;
        if (R.design(id).qr) out.qr[R.design(id).qr] = 1;
      }
    }
    /* PDFs: vector text, embedded fonts, sensible sizes (photos are one small JPEG) */
    out.pdf = [];
    for (const id of ['onyx', 'marbre', 'atlas', 'linen', 'blueprint', 'bloom']) {
      const doc = D.sample('invoice', 'GB'); doc.design = id;
      const p = await R.pdf(doc), read = await __read(p.bytes);
      out.pdf.push({ id, size: p.bytes.length, text: read.text.join('').replace(/\s+/g, '').indexOf(doc.number) >= 0 && /Harrow/.test(read.text.join(' ')) });
    }
    return out;
  });
  h.assert(r.ids.length >= 20, 'at least 20 new designs: ' + r.ids.length);
  ['Luxury', 'Corporate', 'Minimal', 'Creative', 'Bold'].forEach((g) => h.assert((r.groups[g] || 0) >= 3, g + ' has new designs: ' + JSON.stringify(r.groups)));
  h.assert.equal(r.bad.length, 0, r.bad.slice(0, Number(process.env.DOCS_BAD || 10)).join(' | '));
  h.assert(Object.keys(r.media).length >= 6, 'photos, textures and gradient bands from the library: ' + JSON.stringify(r.media));
  h.assert(Object.keys(r.media).every((k) => r.media[k] < 600), 'each photo is a small JPEG: ' + JSON.stringify(r.media));
  h.assert(r.icons > 100, 'line icons on the section labels and contact lines (' + r.icons + ')');
  h.assert(['ring', 'corners', 'tab', 'plate'].every((s) => r.qr[s]), 'four payment-code treatments: ' + Object.keys(r.qr));
  r.pdf.forEach((p) => {
    h.assert(p.text, p.id + ': real, selectable text in the PDF');
    h.assert(p.size < 1500000, p.id + ': sensible file size (' + Math.round(p.size / 1024) + ' KB)');
  });
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['modern designs: 20 page plans hold every kind, country and length: nothing missing, nothing overlapping, readable, codes scan'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  page.setDefaultTimeout(240000);
  await legibility(page);
  const ids = await page.evaluate(async () => { await LE.docsRender.designsReady(); await LE.docsRender.payReady(); return LE.docsModern.ids.slice(); });
  h.assert(ids.length >= 16 && ids.length <= 20, '16 to 20 modern designs: ' + ids.length);
  const only = process.env.DOCS_ID ? process.env.DOCS_ID.split(',') : ids, bad = [], heads = new Set();
  for (const id of only) {
    const r = await page.evaluate(async (id) => {
      const R = LE.docsRender, D = LE.docs, W = R._internals.rawWidth, out = [];
      const flat = (s) => String(s).replace(/[\s\u00a0]+/g, '').toLowerCase();
      const long = { name: 'Wetherington, Abernathy-Fitzgerald and Oyelaran International Trading Partners Limited', address: 'Unit 14B, The Old Ropeworks Industrial Estate\n221 Lower Wharf Approach Road\nStoke-on-Trent ST4 7QQ', email: 'accounts.receivable.department@wetherington-abernathy.example' };
      const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const many = (n) => (d) => { const it = d.items; d.items = Array.from({ length: n }, (x, i) => Object.assign({}, it[i % it.length], { description: 'Line ' + (i + 1) + ' of the order' })); };
      const list = D.kindsFor('IN').map((k) => [k, 'IN', 'A4', null, k]);
      list.push(['invoice', 'US', 'Letter', null, 'US'], ['tax-invoice', 'DE', 'A4', (d) => { d.labels = 'both'; }, 'DE both'], ['tax-invoice', 'JP', 'A4', (d) => { d.labels = 'local'; }, 'JP local'], ['invoice', 'BR', 'A4', (d) => { d.labels = 'both'; }, 'BR both'],
        ['invoice', 'GB', 'Letter', (d) => { d.seller = Object.assign({}, d.seller, long); d.buyer = Object.assign({}, d.buyer, long); d.shipTo = Object.assign({}, long); d.number = 'WAO/2026-27/EXPORT/0001234'; d.items[0].description = 'Supply and installation of acoustic wall panels to the ground floor reception, meeting rooms and corridor, including fixings and making good'; d.items[0].price = '12,345,678.90'; }, 'long names'],
        ['tax-invoice', 'IN', 'Letter', many(42), '42 lines'], ['invoice', 'GB', 'A4', many(8), '8 lines'],
        ['tax-invoice', 'IN', 'A4', (d) => { d.printSafe = true; d.logo = logo; d.logoRatio = 2.4; }, 'print friendly, logo'], ['invoice', 'GB', 'A4', (d) => { d.accent = '#F2E34C'; d.stamp = 'paid'; }, 'pale accent'], ['tax-invoice', 'IN', 'A4', (d) => { d.accent = '#111111'; }, 'dark accent']);
      for (const [kind, cc, paper, edit, tag] of list) {
        const doc = D.sample(kind, cc); doc.design = id; doc.paper = paper; doc.sampleMark = false; if (edit) edit(doc);
        const say = (x) => out.push(id + ' [' + tag + '] ' + x);
        let res; try { res = await R.layout(doc); } catch (e) { say('failed: ' + e.message); continue; }
        if (res.warnings.length) say('warning ' + res.warnings.map((w) => w.text).join(';'));
        __legible(res).slice(0, 3).forEach(say);
        const all = flat(res.pages.map((p) => p.ops.filter((o) => o.t === 'text').map((o) => o.s).join('')).join(''));
        const need = [doc.seller.name];
        if (!/rent|letter/.test(kind)) need.push(doc.number);
        if ((D.KINDS[kind] || {}).items === 'sale') { const t = D.totals(doc); need.push(D.money(t.total, doc, { plain: true })); doc.items.forEach((it) => need.push(it.description)); need.push(doc.buyer.name); if (doc.seller.taxId) need.push(doc.seller.taxId); }
        need.filter(Boolean).forEach((n) => { if (all.indexOf(flat(n)) < 0) say('missing ' + n); });
        res.pages.forEach((p, pi) => {
          const tx = p.ops.filter((o) => o.t === 'text' && !o.rot && !o.wm && o.s.trim()).map((o) => { const n = Array.from(o.s).length, w = W(o.face, o.s) * o.size + o.ls * (n - 1); return { s: o.s, x0: o.x, x1: o.x + w, y0: o.y - o.size * 0.62, y1: o.y, size: o.size, y: o.y }; });
          tx.forEach((a, i) => {
            if (a.size < 5) say('tiny ' + a.s);
            if (a.x0 < 0 || a.y < 0 || a.y > res.H || (a.x1 > res.W && a.size < 60)) say('p' + (pi + 1) + ' off the page: ' + a.s);
            for (let j = i + 1; j < tx.length; j++) { const b = tx[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ox > Math.max(1, a.size * 0.06) && oy > 0.6) say('p' + (pi + 1) + ' overlap: "' + a.s.slice(0, 30) + '" and "' + b.s.slice(0, 30) + '"'); }
          });
          p.ops.forEach((o, i) => { if (o.pay && !(p.ops[i - 1].t === 'rect' && p.ops[i - 1].fill === '#FFFFFF')) say('the code has no white tile'); });
        });
        if (doc.payQr && doc.payQr.on && LE.docsPay.offered(doc) && res.pages.reduce((n, p) => n + p.ops.filter((o) => o.pay).length, 0) !== 1) say('payment codes: not exactly one');
        if (tag === '8 lines' && res.pages.length !== 1) say('8 lines take ' + res.pages.length + ' pages');
      }
      const d = D.sample('invoice', 'GB'); d.design = id;
      const pdf = await R.pdf(d), read = await __read(pdf.bytes);
      if (pdf.bytes.length > 400000) out.push(id + ' PDF is ' + Math.round(pdf.bytes.length / 1024) + ' KB');
      if (read.text.join('').replace(/\s+/g, '').indexOf(d.number) < 0) out.push(id + ' PDF text is not selectable');
      return { out, head: R.design(id).header };
    }, id);
    bad.push(...r.out); heads.add(r.head);
  }
  h.assert.equal(bad.length, 0, bad.length + ' faults: ' + bad.slice(0, Number(process.env.DOCS_BAD || 10)).join(' | '));
  h.assert.equal(heads.size, only.length, 'every modern design has a page plan of its own');
  h.assert.equal(page.foreign.length, 0, 'nothing leaves the device');
  h.assert.noErrors(page);
};

cases['guided mode on a phone: one column, no sideways scroll, the preview inside the screens, big tap targets'] = async ({ browser, base, h }) => {
  const page = await h.open(browser, base, '/pdf-studio/', 'phone');
  page.setDefaultTimeout(60000);
  await h.need(page, ['documents']);
  await page.waitForFunction(() => window.PS && PS.docs3);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.openNew('tax-invoice', 'IN', 'wizard'); });
  await page.waitForSelector('.pdm-wz-intro');
  await page.waitForFunction(() => document.querySelector('.pdm-wz-look-pv canvas'), null, { timeout: 60000 });
  h.assert(await h.noOverflow(page), 'intro: no sideways scroll');
  await page.click('[data-act="wz-next"]');
  for (let i = 0; i < 6; i++) {
    await page.waitForSelector('.pdm-wz[data-step], .pdm-wz-done');
    if (await page.$('.pdm-wz-done')) break;
    h.assert(await h.noOverflow(page), 'step ' + (i + 1) + ': no sideways scroll');
    const wide = await page.evaluate(() => [...document.querySelectorAll('.pdm-work *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.pdm-lens-page'); }).map((e) => e.className).slice(0, 4));
    h.assert.equal(wide.length, 0, 'step ' + (i + 1) + ': nothing pokes out: ' + wide.join(' '));
    /* the close-up of the page stays on top while the questions scroll, with the part being filled inside it */
    await page.waitForSelector('.pdm-lens .pdm-hl', { state: 'attached' });
    await page.evaluate(() => { const b = document.querySelector('.pdm-body'); b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(700);
    const lit = await page.evaluate(() => { const a = document.querySelector('.pdm-lens').getBoundingClientRect(), b = document.querySelector('.pdm-lens .pdm-hl').getBoundingClientRect(), t = document.querySelector('.pdm-body').getBoundingClientRect(); return { top: Math.round(a.top - t.top), seen: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top), h: b.height, x: Math.min(a.right, b.right) - Math.max(a.left, b.left) }; });
    h.assert(Math.abs(lit.top) <= 4 && lit.seen >= Math.min(lit.h, 24) - 1 && lit.x > 20, 'step ' + (i + 1) + ': the lit part is in view: ' + JSON.stringify(lit));
    const small = await page.evaluate(() => [...document.querySelectorAll('.pdm-wz-choice, .pdm-foot-acts .btn')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 40).length);
    h.assert.equal(small, 0, 'step ' + (i + 1) + ': tap targets at least 40 px high');
    await page.click('[data-act="wz-next"]');
  }
  await page.click('[data-act="wz-back"]');
  await page.click('[data-act="wz-page"]');
  h.assert(await page.evaluate(() => { const r = document.querySelector('.pdm-lens').getBoundingClientRect(); return r.top <= 0 && r.height >= innerHeight - 1; }), 'a tap opens the full screen view');
  await page.waitForTimeout(700);
  h.assert(await page.evaluate(() => { const r = document.querySelector('.pdm-lens-page').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.width > innerWidth * 0.6; }), 'and the whole page fits in it');
  await page.click('[data-act="wz-page"]');
  h.assert(await page.isVisible('.pdm-wz[data-step]'), 'and back to the question');
  await page.click('[data-act="wz-next"]');
  await page.waitForSelector('.pdm-wz-done');
  await page.waitForFunction(() => document.querySelector('.pdm-wz-done-pv svg'), null, { timeout: 60000 });
  h.assert(await page.evaluate(() => getComputedStyle(document.querySelector('.pdm-side')).display === 'none'), 'the side preview is folded away; the finished page shows inside the screen');
  h.assert(await h.noOverflow(page), 'done: no sideways scroll');
  h.assert.noErrors(page);
};

cases['all fields: rent receipt landlord updates the name and signature; purchase order and credit note have Payment details; delivery challan has a consignee GSTIN'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* The business rules (assets/data/profile-rules.json) override the form's own defaults once loaded: judge the form after them. */
  /* The business profile module and its rules load with the Documents panel in real use: load them, then judge the form. */
  h.assert(await page.evaluate(async () => { await LE.modules.need('profile'); return !!(await LE.profile.ready()); }), 'the business rules loaded');
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.open(LE.docs.sample('rent-receipt', 'IN')); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="rent.landlord"]');
  await page.fill('[data-path="rent.landlord"]', 'S. Iyer');
  const r = await page.evaluate(() => { const d = PS.docs3.state().doc; return [d.seller.name, d.sign.name, d.rent.landlord]; });
  h.assert.equal(r.join('|'), 'S. Iyer|S. Iyer|S. Iyer', 'landlord reaches the seller name and the signature');
  for (const [kind, country] of [['purchase-order', 'IN'], ['credit-note', 'IN']]) {
    await page.evaluate(([k, c]) => PS.docs3.open(LE.docs.sample(k, c)), [kind, country]);
    await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="payment"]');
    await page.fill('[data-path="payment"]', '');
    h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.payment), '', kind + ': payment details can be cleared');
  }
  await page.evaluate(() => PS.docs3.open(LE.docs.sample('delivery-note', 'IN')));
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-path="buyer.gstin"]');
  await page.fill('[data-path="buyer.gstin"]', '27AAPFU0939F1ZV');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.buyer.gstin), '27AAPFU0939F1ZV', 'delivery challan: consignee GSTIN is editable');
  h.assert.noErrors(page);
};

cases['sample details: Download asks first (Download anyway or Edit details), never refuses, and stops asking once the details are the person’s own'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.openPanel('documents'); PS.docs3.openNew('invoice', 'GB', 'full'); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-act="docs-pdf"]');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === true), 'a first document holds sample data');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('.pdm-ask [data-act="sample-anyway"]');
  const txt = await page.evaluate(() => document.querySelector('.pdm-ask-box').textContent);
  h.assert(/still has sample details/.test(txt) && /Customer:/.test(txt), 'the question names what is still sample: ' + txt);
  h.assert(!/—/.test(txt), 'no em dash');
  h.assert(await page.evaluate(() => !!document.querySelector('.pdm-ask [data-act="sample-edit"]')), 'Edit details is offered');
  await page.click('.pdm-ask [data-act="sample-edit"]');
  await page.waitForFunction(() => !document.querySelector('.pdm-ask'));
  h.assert(await page.evaluate(() => !PS.docs3.lastPdf && !(PS.docs3.state() && PS.docs3.lastPdf)), 'Edit details downloads nothing');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('.pdm-ask [data-act="sample-anyway"]');
  const dl = await h.capture(page, () => page.click('.pdm-ask [data-act="sample-anyway"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-' && dl.size > 3000, 'Download anyway saves the PDF');
  /* a typed client is one part of six: the mark and the question stay, and name the others */
  await page.fill('[data-path="buyer.name"]', 'Hartley and Reed');
  h.assert(await page.evaluate(() => PS.docs3.state().doc.sampleMark === true), 'the account number, lines and signatory are still the sample’s');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('.pdm-ask-list');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.pdm-ask-list li')].map((li) => li.getAttribute('data-part') + (li.querySelector('button') ? '' : '!')).join());
  h.assert.equal(rows, 'seller,buyer,lines,payment!,sign,reference,notes', 'the parts left (the customer’s address and email are still the sample’s); payment details cannot be called one’s own');
  const tight = await page.evaluate(() => { const b = [...document.querySelectorAll('.pdm-ask-list .btn')].map((x) => x.getBoundingClientRect()); return b.slice(1).filter((r, i) => r.top - b[i].bottom < 7).length; });
  h.assert.equal(tight, 0, 'the buttons in the list do not touch');
  /* one tap clears them, and keeps what was typed */
  await page.click('.pdm-ask [data-act="sample-clear"]');
  const left = await page.evaluate(() => { const d = PS.docs3.state().doc; return { b: d.buyer.name, s: d.sampleMark, json: JSON.stringify(d), banner: !!document.querySelector('.pdm-sample') }; });
  h.assert(left.b === 'Hartley and Reed' && left.s === false && !left.banner && !/Northwind|Fernhill|12345678|PO-7781|Lindgren/.test(left.json), 'cleared: ' + JSON.stringify(left));
  await page.fill('[data-line="0"][data-key="description"]', 'Garden table');
  await page.fill('[data-line="0"][data-key="price"]', '250');
  const dl2 = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl2.buf.slice(0, 5).toString() === '%PDF-' && !(await page.$('.pdm-ask')), 'no question once the details are theirs');
  h.assert.noErrors(page);
};

cases['sample details: known part by part in every type and country, in older documents and after a conversion; an honest document is never questioned'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const bad = await page.evaluate(async () => {
    const D = LE.docs, out = [];
    D.store.eraseAll();
    D.COUNTRY_ORDER.forEach((c) => D.kindsFor(c).forEach((k) => {
      const p = D.prefill(k, c).doc, tag = c + ' ' + k;
      if (!p.sampleMark) out.push(tag + ': a new one is not marked');
      const clear = D.clearSample(p);
      if (clear.sampleMark || D.sampleParts(clear).length) out.push(tag + ': something is left after clearing');
      if (/Calder|PO-7781|00\d?123456789|examplebank|EXAMPLEXXX|Lindgren|Ravi Kapoor|Menon|Ananya/.test(JSON.stringify(clear))) out.push(tag + ': a hidden sample detail is left');
      if (D.sampleParts(D.blank(k, c)).length) out.push(tag + ': an empty one is questioned');
      D.turns(p).forEach((t) => { if (!D.convert(p, t).sampleMark) out.push(tag + ' to ' + t + ': the mark is lost'); if (D.convert(clear, t).sampleMark) out.push(tag + ' to ' + t + ': marked for nothing'); });
    }));
    /* saved by an older version: the first typed name took the mark off, the account number stayed */
    const old = D.sample('tax-invoice', 'IN'); old.sampleMark = false; old.seller = { name: 'Meera Prints' }; old.buyer = { name: 'Asha Stores' }; old.items = [{ description: 'Cushion covers', qty: '2', price: '450' }]; old.sign = { name: 'Meera' }; old.reference = ''; old.notes = '';
    const got = D.sampleParts(D.adoptSample(D.sanitize(old))).map((p) => p.id).join();
    if (got !== 'payment') out.push('an old one: ' + got);
    const r = await LE.docsRender.pdf(old), t = await __read(r.bytes);
    if (!/SAMPLE/.test(t.text.join(' '))) out.push('the sample account number went out without the mark');
    /* the same everyday words in someone's own document */
    const own = D.blank('invoice', 'US'); own.seller = { name: 'Reed Studio' }; own.buyer = { name: 'Hart Ltd' }; own.items = [{ description: 'Photography', qty: '1', price: '1,250.00', rate: '8.875' }]; own.sign = { name: 'Jo Reed', title: 'Director' }; own.notes = 'Thank you for your business.'; own.payment = 'Account 00441234567890';
    if (D.adoptSample(D.sanitize(own)).sampleMark) out.push('an honest invoice is questioned: ' + JSON.stringify(D.sampleParts(own)));
    /* a finished invoice that keeps the thank-you line and "Director" is not a sample */
    const done = D.clearSample(D.sample('invoice', 'GB')); done.smp = true; done.notes = 'Thank you for your business.'; done.sign = { name: 'Jo Reed', title: 'Director' };
    if (D.sampleParts(done).length) out.push('a thank-you line alone makes it a sample');
    return out;
  });
  h.assert.equal(bad.length, 0, bad.slice(0, 12).join('\n'));
  h.assert.noErrors(page);
};

cases['scripts: Hindi, Tamil, Bengali, Gujarati, Arabic and Chinese names are in the PDF as words, wrap in their column, and plain Latin loads nothing more'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(async () => {
    const D = LE.docs, R = LE.docsRender, out = [];
    const make = (n) => { const d = D.blank('tax-invoice', 'IN'); d.design = 'aurum'; d.seller = { name: 'Reed Studio' }; d.buyer = { name: n, address: '7, Residency Road' }; d.items = [{ description: n, qty: '1', price: '100', rate: '5' }]; return d; };
    const latin = await R.layout(make('Reed & Sons'));
    out.push(['latin', latin.pages[0].ops.some((o) => o.face && o.face.side) ? 'a picture for plain Latin' : '']);
    for (const n of ['தமிழ்நாடு கைத்தறி நெசவாளர்கள் கூட்டுறவு சங்கம் Handloom Textiles & Sons', 'श्री कृष्णा टेक्सटाइल्स', 'বাংলা হস্তশিল্প কেন্দ্র', 'ગુજરાત હેન્ડલૂમ સ્ટોર્સ', 'شركة النور للتجارة العامة', '上海明月贸易有限公司']) {
      const res = await R.layout(make(n)), t = (await __read(await R.toPDF(res))).text.join('').replace(/\s+/g, ''), W = R._internals.rawWidth;
      const right = Math.min(...res.pages[0].ops.filter((o) => o.t === 'text' && /^(Place of supply|Reverse charge)$/.test(o.s)).map((o) => o.x));
      const wide = res.pages[0].ops.filter((o) => o.t === 'text' && !o.wm && o.s.trim().length > 1 && n.indexOf(o.s.trim()) >= 0 && o.x < right && o.x + W(o.face, o.s) * o.size > right).length;
      out.push([n, (t.split(n.replace(/\s+/g, '')).length - 1) >= 2 ? '' : 'not in the PDF: ' + t.slice(0, 200), wide ? 'runs into the next column' : '', res.warnings.map((w) => w.text).join()]);
    }
    return out;
  });
  r.forEach((x) => h.assert(!x.slice(1).join(''), x.join(' | ')));
  h.assert.noErrors(page);
};

cases['business from another country: the open invoice offers to switch, in words, and the right card is picked'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await h.need(page, ['profile']);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.openNew('invoice', 'US', 'wizard'); });
  await page.click('.pdm-foot-acts [data-act="wz-next"]');
  await page.waitForSelector('.pdm-wz[data-step="from"]');
  h.assert.equal(await page.getAttribute('.pdm-wz-choice[aria-checked="true"], .pdm-wz-choice[aria-pressed="true"], .pdm-wz-choice.is-on', 'data-v'), 'sample', 'the sample is picked first');
  await page.evaluate(() => { LE.profile.set({ name: 'Meera Prints', city: 'Pune', country: 'IN', setup: 'done' }); PS.docs3.api.refill(); });
  await page.waitForSelector('.pdm-abroad');
  const q = await page.textContent('.pdm-abroad');
  h.assert(/Meera Prints is in India, and this invoice is made for the United States/.test(q), 'asked in words: ' + q);
  await page.click('[data-act="abroad-switch"]');
  await page.waitForFunction(() => !document.querySelector('.pdm-abroad'));
  const r = await page.evaluate(() => { const d = PS.docs3.state().doc, on = document.querySelector('.pdm-wz-choice[aria-checked="true"], .pdm-wz-choice[aria-pressed="true"], .pdm-wz-choice.is-on'); return { c: d.country, cur: d.currency, s: d.seller.name || d.seller.tradeName, on: on && on.getAttribute('data-v'), text: on && on.textContent, parts: LE.docs.sampleParts(d).map((p) => p.id).join() }; });
  h.assert(r.c === 'IN' && r.cur === 'INR' && r.s === 'Meera Prints' && /^p:/.test(r.on) && /India/.test(r.text), 'switched, with the own card picked and a country name: ' + JSON.stringify(r));
  h.assert(!/seller/.test(r.parts) && /payment/.test(r.parts), 'the business is theirs, the account is not: ' + r.parts);
  h.assert.noErrors(page);
};

cases['finish screen: "Almost ready, N things missing" with plain to-do items that go to the field; download stays allowed; a total of 0 is not missing'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.openPanel('documents'); PS.docs3.openNew('tax-invoice', 'GB', 'full'); });
  await page.waitForSelector('.pdm-work[data-mode="full"] [data-act="clear-sample"]');
  await page.click('[data-act="clear-sample"]');
  await page.evaluate(() => { const A = PS.docs3.api, d = A.st().doc; d.seller.name = ''; A.changed(true); });
  await page.waitForSelector('.pdm-todo .pdm-todo-h');
  const r = await page.evaluate(() => {
    const miss = LE.docs.check(PS.docs3.state().doc).filter((c) => !c.ok && c.level === 'need').length;
    return { head: document.querySelector('.pdm-todo-h').textContent, miss, items: [...document.querySelectorAll('.pdm-todo-go')].map((b) => b.textContent), links: [...document.querySelectorAll('.pdm-todo-go')].map((b) => b.getAttribute('data-go')) };
  });
  h.assert.equal(r.head, 'Almost ready, ' + r.miss + ' things missing', 'heading counts the missing items');
  h.assert(r.items.includes('Add your business name') && r.items.includes('Add a description to every line'), 'plain to-do wording: ' + r.items.join(' | '));
  h.assert(r.items.every((t) => !/—/.test(t)), 'no em dash in the items');
  await page.click('.pdm-todo-go[data-go="seller.name"]');
  await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-path') === 'seller.name');
  await page.click('.pdm-todo-go[data-go="items:description"]');
  await page.waitForFunction(() => document.activeElement && document.activeElement.getAttribute('data-key') === 'description');
  /* the document can still be downloaded with items missing (it is not marked Sample, so nothing is asked) */
  const dl = await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  h.assert(dl.buf.slice(0, 5).toString() === '%PDF-', 'Download is still allowed with items missing');
  /* a total of 0 (a free item) is not "missing" anything, in the check or on the screen */
  const z = await page.evaluate(() => {
    const D = LE.docs, out = {};
    const mk = (country, kind) => { const d = D.sample(kind, country); d.sampleMark = false; d.items = [{ description: 'Welcome gift (free)', qty: '1', price: '0', rate: '' }]; return d; };
    ['AU', 'GB', 'US', 'IN'].forEach((cc) => {
      const d = mk(cc, cc === 'US' ? 'invoice' : 'tax-invoice'), t = D.totals(d), c = D.check(d);
      out[cc] = { total: t.total, errors: t.errors.length, bad: c.filter((x) => !x.ok && x.level === 'need' && /^(gst|items|rates)$/.test(x.id)).map((x) => x.id) };
    });
    return out;
  });
  Object.keys(z).forEach((cc) => h.assert(z[cc].total === 0 && z[cc].errors === 0 && z[cc].bad.length === 0, cc + ' zero total is fine: ' + JSON.stringify(z[cc])));
  h.assert.noErrors(page);
};

/* ---------- one document into another (LE.docs.convert) and the Document menu ---------- */

cases['convert: every sale to sale pair in every country keeps the same total, tax and balance rules (discounts, shipping, inclusive prices, round-off, currency)'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, out = { pairs: 0, bad: [], fixed: {} };
    const dec = (c, s) => (D.COUNTRIES[c].num.d === ',' ? s.replace('.', ',') : s);
    const yen = (c, s) => (D.CURRENCIES[D.COUNTRIES[c].cur].dec === 0 ? s.replace(/\.\d+$/, '') : dec(c, s));
    const variants = (c) => {
      const items = [
        { description: 'Loom work', code: '5007', qty: dec(c, '2.5'), unit: 'm', price: yen(c, '1333.33'), rate: '', discount: '10%' },
        { description: 'Fitting', code: '998391', qty: '3', unit: 'job', price: yen(c, '249.99'), rate: c === 'CA' ? 'gst' : dec(c, '5'), discount: yen(c, '17.35') },
        { description: 'Sample book', code: '4901', qty: '1', unit: 'pc', price: yen(c, '80.05'), rate: '0', reduced: c === 'JP' }];
      const plain = { items, discount: '', shipping: '', shippingRate: '', roundTotal: false, tax: { pos: c === 'IN' ? '29' : '', province: c === 'CA' ? 'QC' : '' }, paid: '' };
      return [
        plain,
        Object.assign({}, plain, { discount: dec(c, '7.5') + '%', shipping: yen(c, '125.50') }),
        Object.assign({}, plain, { discount: yen(c, '99.99'), shipping: yen(c, '40.10'), shippingRate: dec(c, '5'), roundTotal: true, tax: Object.assign({ inclusive: true, on: true }, plain.tax) }),
        Object.assign({}, plain, { discount: '10%', tax: Object.assign({ inclusive: true, rounding: 'up' }, plain.tax), paid: yen(c, '100.00') }),
        Object.assign({}, plain, { shipping: yen(c, '33.33'), tax: Object.assign({ reverseCharge: true }, plain.tax) }),
        Object.assign({}, plain, { roundTotal: true, currency: c === 'US' ? 'EUR' : 'USD', fxRate: '3.6725' })];
    };
    const sale = D.KIND_ORDER.filter((k) => D.KINDS[k].items === 'sale');
    D.COUNTRY_ORDER.forEach((c) => {
      const kinds = sale.filter((k) => D.kindsFor(c).indexOf(k) >= 0);
      variants(c).forEach((v, vi) => kinds.forEach((from) => {
        const src = D.sanitize(Object.assign(D.blank(from, c), D.clone(v), { number: 'SRC-7', date: '2026-02-03', issuedAt: 5, irn: 'abc', stamp: 'paid' }));
        const was = JSON.stringify(src), a = D.totals(src);
        if (a.errors.length || !(a.total > 0)) out.bad.push('bad source ' + c + from + vi + JSON.stringify(a.errors));
        kinds.forEach((to) => {
          const nd = D.convert(src, to), b = D.totals(nd), at = [c, vi, from, to].join(' ');
          out.pairs++;
          ['subtotal', 'lineDiscounts', 'discount', 'shipping', 'taxable', 'tax', 'rcTax', 'roundOff', 'total', 'inclusive'].forEach((f) => { if (a[f] !== b[f]) out.bad.push(at + ' ' + f + ' ' + a[f] + ' -> ' + b[f]); });
          if (JSON.stringify(a.fx) !== JSON.stringify(b.fx)) out.bad.push(at + ' fx');
          if (nd.id === src.id || nd.kind !== to || nd.issuedAt || nd.irn || nd.stamp) out.bad.push(at + ' carries what is not its own');
          if (nd.number !== D.store.peekNumber(to, nd.date) || nd.date !== D.isoToday()) out.bad.push(at + ' number or date ' + nd.number);
          if (to === 'receipt' && b.due !== 0) out.bad.push(at + ' a receipt is paid in full, due ' + b.due);
          const inv = /invoice$/;
          if (inv.test(from) && inv.test(to) ? a.paid !== b.paid : to !== 'receipt' && b.paid) out.bad.push(at + ' paid ' + b.paid);
        });
        if (JSON.stringify(src) !== was) out.bad.push('the source was changed: ' + c + from);
      }));
    });
    /* the audited case: 2 x 5,000 at 18% inclusive, 10% off, 500 shipping */
    const q = D.sanitize(Object.assign(D.blank('quote', 'IN'), { number: 'QUO-2026-0001', items: [{ description: 'Chair', qty: '2', price: '5000', rate: '18' }], discount: '10%', shipping: '500', tax: { inclusive: true }, notes: 'Thank you', terms_text: 'Half in advance', reference: 'PO-7781' }));
    ['tax-invoice', 'proforma', 'receipt'].forEach((k) => { const x = D.convert(q, k); out.fixed[k] = [D.totals(x).total, x.reference, x.notes, x.terms_text, x.tax.inclusive]; });
    const inv = D.convert(q, 'tax-invoice'); inv.paid = '400'; inv.due = D.addDays(inv.date, 21);
    const cn = D.convert(inv, 'credit-note'), rc = D.convert(inv, 'receipt'), dn = D.convert(inv, 'delivery-note'), plain = D.convert(inv, 'invoice'), back = D.convert(inv, 'quote');
    out.cn = [D.totals(cn).total, cn.original === inv.number, cn.originalDate === inv.date, D.totals(cn).paid];
    out.rc = [D.totals(rc).total, D.totals(rc).paid, D.totals(rc).due];
    out.dn = { lines: dn.items.map((x) => [x.description, x.qty, x.price, x.rate].join('|')), money: [dn.discount, dn.shipping, dn.paid].map((x) => x || ''), ref: String(dn.reference).indexOf(inv.number + ', ') === 0 };
    out.plain = [D.totals(plain).paid, plain.terms, plain.due === D.addDays(plain.date, 21)];
    out.back = back.reference;
    /* a type with lines of another shape starts with its own */
    out.pack = D.convert(q, 'packing-list').items.length;
    /* a country without tax invoices gets an invoice */
    out.us = D.convert(D.blank('quote', 'US'), 'tax-invoice').kind;
    /* France: the default late-payment terms stay when the quotation had none of its own */
    out.fr = /40 €/.test(D.convert(D.blank('quote', 'FR'), 'tax-invoice').terms_text || '');
    return out;
  });
  h.assert(r.pairs > 4000, 'every pair was tried: ' + r.pairs);
  h.assert.equal(r.bad.length, 0, 'conversions keep the money: ' + r.bad.slice(0, 8).join('; '));
  h.assert.equal(JSON.stringify(r.fixed['tax-invoice']), JSON.stringify([950000, 'QUO-2026-0001, PO-7781', 'Thank you', 'Half in advance', true]), 'quotation of 9,500.00 to tax invoice');
  h.assert.equal(r.fixed.proforma[0], 950000, 'to proforma');
  h.assert.equal(r.fixed.receipt[0], 950000, 'to receipt');
  h.assert.equal(JSON.stringify(r.cn), JSON.stringify([950000, true, true, 0]), 'credit note: same total, names the invoice and its date, no part payment');
  h.assert.equal(JSON.stringify(r.rc), JSON.stringify([950000, 950000, 0]), 'receipt: paid in full');
  h.assert.equal(JSON.stringify(r.dn), JSON.stringify({ lines: ['Chair|2||'], money: ['', '', ''], ref: true }), 'delivery challan: goods, no money');
  h.assert.equal(JSON.stringify(r.plain), JSON.stringify([40000, '21', true]), 'invoice to invoice keeps the payment and the days to pay');
  h.assert(!/INV-/.test(r.back || ''), 'an earlier stage does not quote the invoice number: ' + r.back);
  h.assert.equal(r.pack, 1, 'a packing list starts with its own line');
  h.assert.equal(r.us, 'invoice', 'no tax invoice in the US');
  h.assert(r.fr, 'France: the legal default terms are not wiped by an empty quotation');
  h.assert.noErrors(page);
};

cases['Document menu: changing the type keeps the total, a sent quotation stays and is named, and a sample stays marked SAMPLE'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => {
    const D = LE.docs; D.store.eraseAll();
    const q = D.blank('quote', 'IN');
    Object.assign(q, { items: [{ description: 'Chair', qty: '2', price: '5000', rate: '18' }], discount: '10%', shipping: '500', tax: { inclusive: true }, buyer: { name: 'Ravi Traders' }, issuedAt: 1700000000000, issuedNo: q.number });
    window.__s = PS.docs3.open(q, true, { mode: 'full' }); window.__s.dirty = true;
  });
  await page.waitForSelector('[data-le-help="docs-kind"]');
  await page.selectOption('[data-le-help="docs-kind"]', 'tax-invoice');
  const r = await page.evaluate(() => { const D = LE.docs, d = PS.docs3.state().doc; return { kind: d.kind, total: D.money(D.totals(d).total, d, { plain: true }), sum: document.querySelector('.pdm-sum-total b').textContent, ref: d.reference, saved: D.store.drafts().map((x) => x.kind + ' ' + D.totals(x).total) }; });
  const label = await page.evaluate(async () => { const res = await LE.docsRender.layout(PS.docs3.state().doc); return __texts(res)[0]; });
  h.assert(/Reference/i.test(label) && !/Your order no/i.test(label), 'our own quotation number is not called the customer\u2019s order number');
  h.assert(r.kind === 'tax-invoice' && r.total === '9,500.00' && /9,500\.00/.test(r.sum), 'same total on the form: ' + JSON.stringify(r));
  h.assert.equal(r.ref, 'QUO-' + new Date().getFullYear() + '-0001', 'names the quotation');
  h.assert(r.saved.indexOf('quote 950000') >= 0, 'the quotation is saved as it was: ' + r.saved.join(', '));
  /* the sample keeps its banner, its mark and its question before sending */
  await page.evaluate(() => { LE.docs.store.eraseAll(); PS.docs3.close(); PS.docs3.openNew('quote', 'IN', 'full'); });
  await page.waitForSelector('.pdm-sample');
  await page.selectOption('[data-le-help="docs-kind"]', 'tax-invoice');
  const s = await page.evaluate(async () => { const d = PS.docs3.state().doc, res = await LE.docsRender.layout(d); return { mark: d.sampleMark, banner: !!document.querySelector('.pdm-sample'), wm: res.pages[0].ops.some((o) => o.t === 'text' && o.wm && /SAMPLE/.test(o.s)) }; });
  h.assert(s.mark && s.banner && s.wm, 'still a sample: ' + JSON.stringify(s));
  h.assert.noErrors(page);
};

/* the open document and My documents, for the cases below; menu() is the Document menu */
const nowOpen = (page) => page.evaluate(() => { const D = LE.docs, d = PS.docs3.state().doc; return { kind: d.kind, no: d.number.slice(-4), ref: d.reference || '', from: d.madeFrom || '', orig: d.original || '', sum: D.amountOf(d), buyer: d.buyer.name || '', id: d.id }; });
const listed = (page) => page.evaluate(() => { const s = PS.docs3.state(); if (s && s.dirty) PS.docs3.api.saveDraft(true); return LE.docs.store.rows().map((r) => r.kind + ' ' + r.number.split('-').pop().padStart(4, '0')).sort().join(', '); });
const menu = async (page, ...kinds) => { for (const k of kinds) { await page.selectOption('[data-le-help="docs-kind"]', k); await page.evaluate(() => { if (PS.docs3.state().dirty) PS.docs3.api.saveDraft(true); }); } }; /* saved after each one: the worst case */
const newInvoice = async (page, more) => {
  await page.evaluate((more) => {
    const D = LE.docs; if (PS.docs3.state()) PS.docs3.close(); D.store.eraseAll();
    const q = Object.assign(D.blank('tax-invoice', 'IN'), { seller: { name: 'Kesar Kitchen' }, items: [{ description: 'Chair', qty: '2', price: '5000', rate: '18', code: '9403' }], discount: '10%', shipping: '500' }, more || {});
    PS.docs3.open(q, true, { mode: 'full' });
  }, more);
  await page.fill('[data-path="buyer.name"]', 'Ravi Traders');
};

cases['Document menu: a type tried and left again: one document, its own number, no reference, nothing in the list'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await newInvoice(page);
  const a = await nowOpen(page);
  h.assert.equal(a.no, '0001', 'a new invoice');
  await menu(page, 'quote');
  let r = await nowOpen(page);
  h.assert(r.kind === 'quote' && r.no === '0001' && !r.ref && !r.from && r.sum === a.sum, 'the same lines, no reference to an invoice that never went out: ' + JSON.stringify(r));
  h.assert.equal(await listed(page), 'quote 0001', 'one document');
  await menu(page, 'tax-invoice');
  h.assert.equal(JSON.stringify(await nowOpen(page)), JSON.stringify(a), 'back as it was');
  h.assert(!(await page.textContent('.pdm-clash')), 'its number is not called taken');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'still one document');
  /* through every type, two of them without a place for these lines, saved after each */
  const kinds = await page.evaluate(() => LE.docs.kindsFor('IN').filter((k) => k !== 'tax-invoice'));
  await menu(page, ...kinds, 'tax-invoice');
  h.assert.equal(JSON.stringify(await nowOpen(page)), JSON.stringify(a), 'and after ' + kinds.length + ' other types');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'nothing left behind');
  /* what is typed on the way comes back too, the price as well as the customer */
  await menu(page, 'proforma');
  await page.fill('[data-path="buyer.name"]', 'Meera Stores');
  await page.fill('[data-line="0"][data-key="price"]', '6000');
  await menu(page, 'receipt', 'tax-invoice');
  r = await nowOpen(page);
  h.assert(r.no === '0001' && r.buyer === 'Meera Stores' && r.sum !== a.sum && !r.orig && await page.evaluate(() => PS.docs3.state().doc.items[0].price === '6000'), 'typed as a proforma, kept: ' + JSON.stringify(r));
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'one document');
  /* the number is used once, and the next new one follows it */
  await h.capture(page, () => page.click('[data-act="docs-pdf"]'));
  h.assert(/0002$/.test(await page.evaluate(() => LE.docs.store.freeNumber('tax-invoice', LE.docs.isoToday()))), 'no gap in the series');
  /* a sample nobody typed in */
  await page.evaluate(() => { PS.docs3.close(); LE.docs.store.eraseAll(); PS.docs3.openNew('tax-invoice', 'IN', 'full'); });
  await page.waitForSelector('.pdm-sample');
  await menu(page, 'quote', 'payslip', 'receipt', 'tax-invoice');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'one sample');
  h.assert(await page.isVisible('.pdm-sample') && await page.evaluate(() => PS.docs3.state().doc.sampleMark), 'still a sample');
  h.assert.noErrors(page);
};

cases['Document menu: what went out, was saved or has lines of its own is kept, and not changed from another type'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  /* typed lines a payslip has no place for: the invoice stays in the list, and is the same one on the way back */
  await newInvoice(page);
  const a = await nowOpen(page);
  await menu(page, 'payslip');
  h.assert.equal(await listed(page), 'payslip 0001, tax-invoice 0001', 'the invoice is kept');
  h.assert(await page.evaluate(() => { const d = PS.docs3.state().doc; return !d.reference && !d.madeFrom; }), 'nothing to refer to');
  await menu(page, 'tax-invoice');
  h.assert.equal(JSON.stringify(await nowOpen(page)), JSON.stringify(a), 'the invoice with its lines');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'the empty payslip is gone');
  /* goods without prices, with a line typed there: both stay */
  await menu(page, 'delivery-note');
  await page.evaluate(() => { const s = PS.docs3.state(); s.doc.items[0].description = 'Chair, oak'; s.dirty = true; });
  await menu(page, 'tax-invoice');
  h.assert.equal((await nowOpen(page)).sum, a.sum, 'the prices are back');
  h.assert.equal(await listed(page), 'delivery-note 0001, tax-invoice 0001', 'the typed delivery note is kept');
  /* Save draft: kept as it is, the other type is a second document until the person goes back */
  await newInvoice(page);
  await page.click('[data-act="docs-save"]');
  await menu(page, 'quote');
  h.assert.equal(await listed(page), 'quote 0001, tax-invoice 0001', 'the saved invoice stays');
  h.assert.equal((await nowOpen(page)).ref, '', 'it was never sent');
  await menu(page, 'tax-invoice');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'and back');
  /* sent: a second document that names it; changes made there never reach what was sent */
  await newInvoice(page);
  await h.capture(page, () => page.click('[data-act="docs-pdf"]'));
  await page.waitForFunction(() => PS.docs3.state().doc.issuedAt);
  await menu(page, 'credit-note');
  const y = new Date().getFullYear();
  let r = await nowOpen(page);
  h.assert(r.orig === 'INV-' + y + '-0001' && r.ref === r.orig && r.sum === a.sum, 'the credit note names the invoice: ' + JSON.stringify(r));
  await page.evaluate(() => { const s = PS.docs3.state(); s.doc.items[0].qty = '1'; s.dirty = true; });
  await menu(page, 'tax-invoice');
  r = await nowOpen(page);
  h.assert(r.no === '0001' && r.sum === a.sum, 'the sent invoice as it was sent: ' + JSON.stringify(r));
  h.assert.equal(await listed(page), 'credit-note 0001, tax-invoice 0001', 'the changed credit note is kept');
  /* opened from My documents: stays, and is named */
  await page.evaluate(() => { PS.docs3.close(); const D = LE.docs; D.store.eraseAll(); const q = Object.assign(D.blank('quote', 'IN'), { id: 'q', buyer: { name: 'Asha' }, items: [{ description: 'Lamp', qty: '1', price: '100', rate: '18' }] }); D.store.saveDraft(q); D.store.prefs({ mode: 'full' }); PS.docs3.open(D.store.draft('q'), false, { mode: 'full' }); });
  await menu(page, 'tax-invoice');
  h.assert.equal((await nowOpen(page)).ref, 'QUO-' + y + '-0001', 'names the quotation');
  h.assert.equal(await listed(page), 'quote 0001, tax-invoice 0001', 'both');
  await menu(page, 'quote');
  h.assert.equal(await listed(page), 'quote 0001', 'and back');
  h.assert.noErrors(page);
};

cases['Document menu: the type changes while the PDF is being made: what went out keeps its number and a document of its own'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await newInvoice(page);
  const a = await nowOpen(page);
  await page.evaluate(() => { const R = LE.docsRender, pdf = R.pdf; R.pdf = (doc) => new Promise((go) => { window.__go = () => { R.pdf = pdf; go(pdf(doc)); }; }); });
  const dl = h.capture(page, async () => { await page.click('[data-act="docs-pdf"]'); await page.waitForFunction(() => window.__go); await menu(page, 'quote'); await page.evaluate(() => __go()); });
  await dl;
  await page.waitForFunction(() => LE.docs.store.drafts().some((d) => d.issuedAt));
  h.assert.equal(await listed(page), 'quote 0001, tax-invoice 0001', 'both are there');
  const r = await page.evaluate(() => { const S = LE.docs.store, i = S.drafts().filter((d) => d.kind === 'tax-invoice')[0], q = PS.docs3.state().doc; return { sent: !!i.issuedAt && i.issuedNo === i.number, open: q.kind + !!q.issuedAt, same: i.id === q.id, next: S.freeNumber('tax-invoice', q.date).slice(-4) }; });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ sent: true, open: 'quotefalse', same: false, next: '0002' }), 'only the invoice went out');
  await menu(page, 'tax-invoice');
  h.assert.equal(JSON.stringify(Object.assign(await nowOpen(page), { id: a.id })), JSON.stringify(a), 'going back opens the invoice that went out');
  h.assert.equal(await listed(page), 'tax-invoice 0001', 'the quotation nobody typed in is gone');
  h.assert.noErrors(page);
};

/* ---------- numbers: used once, by a download, a share or the PDF Studio, never by a cancelled share ---------- */

/* a finished tax invoice for Ravi Traders open in the editor; navigator.share answers what window.__say says */
async function toSend(page) {
  await page.evaluate(() => {
    const D = LE.docs; D.store.eraseAll();
    window.__shares = 0;
    navigator.canShare = (d) => !!(d && d.files && d.files.length);
    navigator.share = () => { window.__shares++; const n = window.__say; return n ? Promise.reject(Object.assign(new Error(n), { name: n })) : Promise.resolve(); };
    window.__mk = (name, extra) => Object.assign(D.blank('tax-invoice', 'IN'), { buyer: { name }, seller: { name: 'Kesar Kitchen' }, items: [{ description: 'Tiffin', qty: '2', price: '150', rate: '5', code: '9963' }] }, extra || {});
    window.__no = () => D.store.peekNumber('tax-invoice');
    window.__first = __no();
    PS.docs3.open(__mk('Ravi Traders'), true, { mode: 'full' });
  });
  await page.waitForFunction(() => document.querySelector('.pdm-work').getAttribute('data-ready') === '1');
}

cases['numbers: a finished share uses the number once and saves the document and the customer; a cancelled share uses nothing; downloading after sharing does not use a second one'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  await toSend(page);
  /* the person closes the share sheet */
  await page.evaluate(() => { window.__say = 'AbortError'; });
  await page.click('[data-act="docs-share"]');
  await page.waitForFunction(() => window.__shares === 1 && !document.querySelector('[data-act="docs-share"]').disabled, null, { timeout: 60000 });
  let r = await page.evaluate(() => ({ same: __no() === __first, clients: LE.docs.store.clients().length, issued: !!PS.docs3.state().doc.issuedAt, mem: !!LE.docs.store.recent('tax-invoice', 'IN') }));
  h.assert(r.same && !r.clients && !r.issued && !r.mem, 'cancelled: nothing was used: ' + JSON.stringify(r));
  /* the browser wants a fresh tap: "Your file is ready", closed without sharing, then shared from it */
  await page.evaluate(() => { window.__say = 'NotAllowedError'; });
  await page.click('[data-act="docs-share"]');
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="ready"]', { timeout: 60000 });
  await page.click('dialog.lsh-sheet [data-lsh-close]');
  await page.waitForFunction(() => !document.querySelector('[data-act="docs-share"]').disabled);
  h.assert(await page.evaluate(() => __no() === __first), 'the ready sheet closed without sharing: nothing used');
  await page.click('[data-act="docs-share"]');
  await page.waitForSelector('dialog.lsh-sheet[open][data-lsh-mode="ready"]', { timeout: 60000 });
  await page.evaluate(() => { window.__say = ''; });
  await page.click('dialog.lsh-sheet [data-lsh-act="share"]');
  await page.waitForFunction(() => !document.querySelector('[data-act="docs-share"]').disabled);
  r = await page.evaluate(() => { const d = LE.docs.store.drafts(); return { first: __first, next: __no(), drafts: d.length, issued: !!(d[0] && d[0].issuedAt), client: LE.docs.store.clients().map((c) => c.name).join(), mem: (LE.docs.store.recent('tax-invoice', 'IN') || {}).buyer }; });
  h.assert(/0001$/.test(r.first) && /0002$/.test(r.next), 'shared from the ready sheet: the series moved on: ' + JSON.stringify(r));
  h.assert(r.drafts === 1 && r.issued && r.client === 'Ravi Traders' && r.mem && r.mem.name === 'Ravi Traders', 'the document and the customer are saved: ' + JSON.stringify(r));
  await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000);
  await page.waitForFunction(() => !document.querySelector('[data-act="docs-pdf"]').disabled);
  h.assert(/0002$/.test(await page.evaluate(() => __no())), 'downloading the shared document uses no second number');
  /* a number typed by hand that fits no pattern: once for sharing and downloading together */
  await page.evaluate(() => { PS.docs3.open(__mk('Meera Stores', { number: 'SPECIAL' }), true, { mode: 'full' }); });
  const start = await page.evaluate(() => LE.docs.store.counter('tax-invoice'));
  for (let i = 0; i < 2; i++) { await h.capture(page, () => page.click('[data-act="docs-pdf"]'), 60000); await page.waitForFunction(() => !document.querySelector('[data-act="docs-pdf"]').disabled); }
  const end = await page.evaluate(() => LE.docs.store.counter('tax-invoice'));
  h.assert(end - start <= 1, 'the counter moved at most once: ' + start + ' to ' + end);
  h.assert.noErrors(page);
};

cases['numbers: a sample sent as it is uses no number and its invented customer is not kept; opening in the PDF Studio uses the number'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await toSend(page);
  await page.evaluate(() => { PS.docs3.close(); LE.docs.store.eraseAll(); PS.docs3.openNew('tax-invoice', 'IN', 'full'); });
  await page.waitForSelector('.pdm-sample');
  await page.click('[data-act="docs-pdf"]');
  await page.waitForSelector('[data-act="sample-anyway"]');
  await h.capture(page, () => page.click('[data-act="sample-anyway"]'), 60000);
  await page.waitForFunction(() => !document.querySelector('[data-act="docs-pdf"]').disabled);
  const r = await page.evaluate(() => ({ same: __no() === __first, clients: LE.docs.store.clients().length }));
  h.assert(r.same && r.clients === 0, 'a sample is not an invoice: ' + JSON.stringify(r));
  await page.evaluate(() => { PS.docs3.open(__mk('Ravi Traders'), true, { mode: 'full' }); });
  await page.click('[data-act="docs-studio"]');
  await page.waitForFunction(() => document.querySelector('.pdm-work').hidden && PS.S.pages.length > 0, null, { timeout: 60000 });
  h.assert(/0002$/.test(await page.evaluate(() => __no())), 'the number is used');
  h.assert.noErrors(page);
};

cases['numbers: a number another saved document has is pointed out under the field and in the checks, one tap takes the next free one, and Download is never refused'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await toSend(page);
  const r = await page.evaluate(() => {
    const D = LE.docs, S = D.store, t = (d) => { const x = S.numberTaken(d); return x ? x.name + ' ' + x.next.slice(-4) : ''; };
    const a = __mk('Ravi Traders'); S.saveDraft(a);
    const b = __mk('Meera Stores', { number: a.number.slice(0, -1) + '2' }); S.saveDraft(b);
    const n = __mk('New one', { number: a.number });
    const out = { clash: t(n), self: t(a), kind: t(Object.assign({}, n, { kind: 'invoice' })), biz: t(Object.assign({}, n, { seller: { name: 'Another Shop' } })), fy: t(Object.assign({}, n, { date: '2020-05-01' })), sample: t(Object.assign({}, n, { sampleMark: true })), free: S.freeNumber('tax-invoice').slice(-4) };
    /* the one already sent is not asked to change its number */
    S.saveDraft(n); a.issuedAt = 1; a.issuedNo = a.number; S.saveDraft(a);
    out.sent = t(a); out.unsent = t(n);
    PS.docs3.open(n, false, { mode: 'full' });
    return out;
  });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ clash: 'Ravi Traders 0003', self: '', kind: '', biz: '', fy: '', sample: '', free: '0003', sent: '', unsent: 'Ravi Traders 0003' }), 'who has the number, and the next free one');
  const y = new Date().getFullYear();
  await page.waitForSelector('.pdm-clash [data-act="use-number"]');
  h.assert.equal(await page.textContent('.pdm-clash-t'), 'INV-' + y + '-0001 is already used for Ravi Traders. Use INV-' + y + '-0003?', 'said in plain words');
  h.assert(await page.$('.pdm-todo [data-check="numberTaken"] [data-go="number"]'), 'and in the list of things to check');
  h.assert(!(await page.isDisabled('[data-act="docs-pdf"]')), 'Download stays open');
  const box = await page.evaluate(() => { const b = document.querySelector('.pdm-clash .btn').getBoundingClientRect(), f = document.querySelector('[data-path="number"]').getBoundingClientRect(); return { h: b.height, w: b.width, f: f.width }; });
  h.assert(box.h >= 44 && box.w > box.f * 0.8, 'a full-width button: ' + JSON.stringify(box));
  await page.click('.pdm-clash [data-act="use-number"]');
  h.assert(/0003$/.test(await page.inputValue('[data-path="number"]')), 'the next free number');
  h.assert(!(await page.textContent('.pdm-clash')) && !(await page.$('[data-check="numberTaken"]')), 'nothing left to say');
  /* typing a taken number brings it back */
  await page.fill('[data-path="number"]', 'INV-' + y + '-0002');
  await page.waitForFunction(() => /Meera Stores/.test(document.querySelector('.pdm-clash').textContent));
  h.assert.noErrors(page);
};

cases['the number notice leaves the date boxes beside it as they are, and appears when an older download uses the number'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'phone');
  const y = new Date().getFullYear();
  await newInvoice(page, { id: 'one' });
  const measure = () => page.evaluate(() => ['date', 'due', 'number'].map((p) => { const e = document.querySelector('.pdm-work [data-path="' + p + '"]'), l = e.parentNode.querySelector('label'), r = e.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.width), Math.round(r.top - l.getBoundingClientRect().bottom)]; }).join(' '));
  const sizes = [[390, 844], [667, 375], [820, 1180], [1366, 768]], clean = [];
  for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); clean.push(await measure()); }
  /* the first invoice is still being made into a PDF when a second new one is opened: both start with 0001 */
  await page.evaluate(() => { const D = LE.docs; window.__one = D.clone(PS.docs3.state().doc); const pdf = LE.docsRender.pdf; LE.docsRender.pdf = (doc) => new Promise((go) => { window.__go = () => { LE.docsRender.pdf = pdf; go(pdf(doc)); }; }); });
  await h.capture(page, async () => {
    await page.click('[data-act="docs-pdf"]');
    await page.waitForFunction(() => window.__go);
    await page.evaluate(() => { const D = LE.docs; PS.docs3.open(Object.assign(D.blank('tax-invoice', 'IN'), { id: 'two', number: __one.number, seller: { name: 'Kesar Kitchen' }, buyer: { name: 'Meera' }, items: __one.items }), true, { mode: 'full' }); LE.docs.store.removeDraft('one'); __go(); });
  });
  await page.waitForFunction(() => /already used for Ravi Traders/.test((document.querySelector('.pdm-clash') || {}).textContent || ''));
  h.assert(/0002\?$/.test(await page.textContent('.pdm-clash-t')), 'offers INV-' + y + '-0002 without an edit');
  for (let i = 0; i < sizes.length; i++) {
    await page.setViewportSize({ width: sizes[i][0], height: sizes[i][1] });
    h.assert.equal(await measure(), clean[i], sizes[i].join(' x ') + ': height, and distance from the label');
  }
  h.assert.noErrors(page);
};

cases['phones: the form and the guided mode fit 280 to 390 px for every type, the number is readable, every tab and switch is 44 px high'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  for (const width of [280, 320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    const bad = await page.evaluate(async () => {
      const out = [], D = LE.docs;
      for (const kind of D.kindsFor('IN')) for (const mode of ['full', 'wizard']) {
        PS.docs3.openNew(kind, 'IN', mode, false);
        for (let i = 0; i < 100 && !document.querySelector(mode === 'full' ? '.pdm-foot-acts [data-act="docs-pdf"]' : '.pdm-wz'); i++) await new Promise((r) => setTimeout(r, 30));
        const W = document.querySelector('.pdm-work'), where = kind + ' ' + mode + ': ';
        [W, ...W.querySelectorAll('.pdm-head, .pdm-body, .pdm-foot, .pdm-foot-acts .btn')].forEach((n) => { if (n.scrollWidth > n.clientWidth + 1) out.push(where + n.className + ' ' + n.scrollWidth + ' in ' + n.clientWidth); });
        W.querySelectorAll('.pdm-head button, .pdm-mode button, .pdm-foot button').forEach((b) => { const r = b.getBoundingClientRect(); if (r.height && (r.height < 43.5 || r.right > innerWidth + 1)) out.push(where + b.textContent.trim() + ' ' + Math.round(r.height) + ' high, ends at ' + Math.round(r.right)); });
        const no = W.querySelector('.pdm-t-no');
        if (no && (no.textContent !== PS.docs3.state().doc.number || no.getBoundingClientRect().bottom > W.querySelector('.pdm-head').getBoundingClientRect().bottom)) out.push(where + 'the number is cut');
      }
      return out;
    });
    h.assert.equal(bad.join('\n'), '', width + ' px');
  }
  h.assert.noErrors(page);
};

/* ---------- my documents ---------- */

/* n saved documents, oldest first in the store; every tenth is a payslip, every seventh a quotation */
const fillStore = (page, n) => page.evaluate((n) => {
  const D = LE.docs; D.store.eraseAll();
  const names = ['Ravi Traders', 'Meera Stores', 'Indigo <b>Hotels</b>', 'Asha Boutique', 'Kiran Electricals'];
  const s = { v: 1, drafts: [] };
  for (let i = 0; i < n; i++) {
    const kind = i % 10 === 9 ? 'payslip' : i % 7 === 6 ? 'quote' : 'tax-invoice', d = D.blank(kind, 'IN');
    d.id = 'doc' + i; d.number = 'T-' + String(i + 1).padStart(4, '0'); d.updated = 1700000000000 + i * 60000;
    if (kind === 'payslip') d.employee = { name: 'Employee ' + i }; else { d.buyer = { name: names[i % 5] }; d.items = Array.from({ length: 5 }, (x, k) => ({ description: 'Item ' + k, qty: '2', price: String(100 + i), rate: '18', code: '9963' })); }
    s.drafts.push(d);
  }
  localStorage.setItem('le-documents-v1', JSON.stringify(s));
}, n);

cases['my documents: all 200 can be reached, searched by name or number, show their amount and date, and open'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await fillStore(page, 200);
  await page.reload();
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.panels.documents);
  await page.evaluate(() => PS.openPanel('documents'));
  await page.waitForSelector('.pdm-draft');
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.pdm-draft')].map((n) => n.innerText.replace(/\s+/g, ' ')));
  let r = await rows();
  h.assert.equal(r.length, 20, 'twenty at first');
  h.assert(/^Employee 199 /.test(r[0]) && /Kiran Electricals|Asha Boutique/.test(r[1]), 'the newest first: ' + r.slice(0, 2));
  const one = await page.evaluate(() => { const D = LE.docs, d = D.store.draft('doc198'); return { sum: D.money(D.totals(d).total, d), date: D.formatDate(d.date, 'IN'), text: document.querySelector('[data-draft="doc198"]').innerText }; });
  h.assert(one.text.indexOf(one.sum) > 0 && one.text.indexOf(one.date) > 0 && one.text.indexOf('T-0199') > 0, 'amount, date and number on the row: ' + JSON.stringify(one));
  h.assert.equal(await page.evaluate(() => document.querySelectorAll('.pdm-drafts b.pdm-draft-sum ~ b, .pdm-drafts strong b').length), 0, 'a name is text, never markup');
  h.assert(await page.isVisible('.pdm-list-note >> text=200 of 200'), 'close to the limit it says so');
  for (let i = 0; i < 9; i++) await page.click('[data-act="docs-list-more"]');
  r = await rows();
  h.assert(r.length === 200 && /T-0001/.test(r[199]) && await page.isHidden('[data-act="docs-list-more"]'), 'and the last of them is there');
  /* search: by number, by name, by both, and nothing */
  await page.fill('.pdm-list-q', '0012');
  h.assert.equal((await rows()).length, 1, 'by number');
  await page.fill('.pdm-list-q', 'meera quotation');
  r = await rows();
  h.assert(r.length >= 1 && r.every((x) => /Meera Stores.*Quotation/.test(x)), 'by name and type: ' + r[0]);
  await page.fill('.pdm-list-q', 'nobody');
  h.assert(await page.isVisible('text=Nothing here with that name or number.'), 'says when nothing matches');
  await page.fill('.pdm-list-q', 't-0001');
  const act = await page.evaluate(() => { const b = document.querySelector('.pdm-draft [data-act="docs-delete"]'), r = b.getBoundingClientRect(); return { t: b.textContent, h: r.height, wide: document.querySelector('.pdm-list').scrollWidth <= document.querySelector('.pdm-list').clientWidth }; });
  h.assert(act.t === 'Delete' && act.h >= 44 && act.wide, 'Delete is a word, 44 px high: ' + JSON.stringify(act));
  await page.click('.pdm-draft-open');
  await page.waitForSelector('.pdm-work:not([hidden])');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.id), 'doc0', 'document number 200 opens');
  await page.evaluate(() => { PS.docs3.close(); PS.openPanel('documents'); });
  /* delete one */
  page.once('dialog', (d) => d.accept());
  await page.fill('.pdm-list-q', 't-0001');
  await page.click('.pdm-draft [data-act="docs-delete"]');
  h.assert.equal(await page.evaluate(() => LE.docs.store.rows().length + ' ' + !!LE.docs.store.draft('doc0')), '199 false', 'deleted');
  /* the 201st: the oldest makes room, by age and not by place, and the page says which one */
  const drop = await page.evaluate(() => { const D = LE.docs, S = D.store; const mk = (n) => Object.assign(D.blank('invoice', 'IN'), { number: n }); S.saveDraft(S.draft('doc1')); S.saveDraft(mk('N-1')); const none = S.dropped; S.saveDraft(mk('N-2')); return { none, gone: S.dropped && S.dropped.number, n: S.rows().length, kept: !!S.draft('doc1'), doc2: !!S.draft('doc2') }; });
  h.assert.equal(JSON.stringify(drop), JSON.stringify({ none: null, gone: 'T-0003', n: 200, kept: true, doc2: false }), 'the oldest by date made room');
  h.assert.noErrors(page);
};

cases['my documents: the search field is 16 px and 44 px high on a phone, a phone on its side and a tablet'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await fillStore(page, 9);
  await page.reload();
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.panels.documents);
  await page.evaluate(() => PS.openPanel('documents'));
  await page.waitForSelector('.pdm-list-q');
  for (const [width, height] of [[280, 653], [360, 740], [390, 844], [667, 375], [820, 1180]]) {
    await page.setViewportSize({ width, height });
    const r = await page.evaluate(() => { const e = document.querySelector('.pdm-list-q'); return [parseFloat(getComputedStyle(e).fontSize), e.getBoundingClientRect().height]; });
    h.assert(r[0] >= 16 && r[1] >= 44, width + ' x ' + height + ': ' + r);
  }
  h.assert.noErrors(page);
};

/* ---------- "Turn into..." ---------- */

cases['turn into: which types are offered, and sameMoney names the part that was not carried'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  const r = await page.evaluate(() => {
    const D = LE.docs, t = (k, c) => D.turns({ kind: k, country: c }).join(), a = Object.assign(D.blank('quote', 'IN'), { items: [{ description: 'A', qty: '2', price: '5000', rate: '18' }], discount: '10%' });
    const bad = D.convert(a, 'invoice'); delete bad.discount;
    /* every offered turn, in every country, for a document with everything in it */
    const off = [];
    D.COUNTRY_ORDER.forEach((c) => ['quote', 'estimate', 'proforma', 'invoice', 'tax-invoice'].forEach((k) => {
      if (D.kindsFor(c).indexOf(k) < 0) return;
      const d = Object.assign(D.sample(k, c), { shipping: '333.33', shippingRate: '5', discount: '7.5%', roundTotal: true });
      if (d.tax) d.tax.inclusive = true;
      D.turns(d).forEach((n) => { if (D.KINDS[n].items === 'sale' && !D.sameMoney(d, D.convert(d, n)).same) off.push(c + ' ' + k + ' ' + n); });
    }));
    return { in: t('quote', 'IN'), us: t('quote', 'US'), est: t('estimate', 'IN'), inv: t('invoice', 'US'), rec: t('receipt', 'IN'), pay: t('payslip', 'IN'), odd: t('constructor', 'IN'), same: D.sameMoney(a, D.convert(a, 'invoice')).same, field: D.sameMoney(a, bad).field, off };
  });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ in: 'tax-invoice,invoice,delivery-note', us: 'invoice,delivery-note', est: 'quote,tax-invoice,invoice,delivery-note', inv: 'receipt,delivery-note,credit-note', rec: '', pay: '', odd: '', same: true, field: 'the discount', off: [] }), 'turns');
};

cases['turn into: from the finished screen a quotation becomes a tax invoice with the same total, the quotation stays as it was, and its terms are shown to read'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await page.evaluate(() => {
    const D = LE.docs; D.store.eraseAll();
    const q = Object.assign(D.blank('quote', 'IN'), { seller: { name: 'Kesar Kitchen' }, buyer: { name: 'Ravi <i>Traders</i>' }, items: [{ description: 'Tables', qty: '2', price: '5000', rate: '18', code: '9403' }], discount: '10%', shipping: '500', terms_text: 'Price valid for 15 days.' });
    q.tax.inclusive = true;
    PS.docs3.open(q, true, { mode: 'wizard' });
    PS.docs3.state().wiz.step = 99; PS.docs3.api.renderForm();
    window.__q = PS.docs3.state().doc; window.__sum = D.amountOf(__q);
  });
  await page.waitForSelector('.pdm-wz-done [data-act="docs-turn"]');
  await page.click('.pdm-wz-done [data-act="docs-turn"]');
  await page.waitForSelector('.pdm-turn-box');
  await page.waitForTimeout(260);
  const sheet = await page.evaluate(() => { const b = document.querySelector('.pdm-turn-box').getBoundingClientRect(); return { t: document.querySelector('.pdm-turn-box h3').textContent, rows: [...document.querySelectorAll('.pdm-turn-row strong')].map((n) => n.textContent).join(), min: Math.min(...[...document.querySelectorAll('.pdm-turn-row')].map((n) => n.getBoundingClientRect().height)), w: b.width === innerWidth, bottom: Math.round(b.bottom) === innerHeight, x: document.querySelector('.pdm-turn-x').textContent }; });
  h.assert.equal(JSON.stringify(sheet), JSON.stringify({ t: 'Turn this quotation into', rows: 'Tax Invoice,Invoice,Delivery challan', min: Math.max(52, sheet.min), w: true, bottom: true, x: 'Close' }), 'a sheet from the bottom, 52 px rows');
  /* Escape closes the sheet only, and Tab stays in it */
  await page.keyboard.press('Shift+Tab');
  h.assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Close', 'focus goes round inside');
  await page.keyboard.press('Escape');
  h.assert(!(await page.$('.pdm-turn')) && await page.isVisible('.pdm-work'), 'the document is still open');
  await page.click('.pdm-wz-done [data-act="docs-turn"]');
  await page.click('.pdm-turn-row[data-turn="tax-invoice"]');
  await page.waitForSelector('.pdm-made');
  const y = new Date().getFullYear();
  h.assert.equal(await page.textContent('.pdm-made > p'), 'Tax Invoice INV-' + y + '-0001 made from QUO-' + y + '-0001. Same lines, same total.', 'says what happened');
  const r = await page.evaluate(() => { const D = LE.docs, d = PS.docs3.state().doc, src = D.store.draft(__q.id); return { kind: d.kind, sum: D.amountOf(d) === __sum, ref: d.reference, src: src && src.kind, srcSum: D.amountOf(src) === __sum, n: D.store.rows().length, done: !!document.querySelector('.pdm-wz-done'), terms: document.querySelector('.pdm-made textarea').value, wide: document.querySelector('.pdm-work').scrollWidth <= innerWidth }; });
  h.assert.equal(JSON.stringify(r), JSON.stringify({ kind: 'tax-invoice', sum: true, ref: 'QUO-' + y + '-0001', src: 'quote', srcSum: true, n: 2, done: true, terms: 'Price valid for 15 days.', wide: true }), 'the invoice, and the quotation untouched');
  await page.fill('.pdm-made textarea', 'Pay within 7 days.');
  await page.click('[data-act="made-ok"]');
  h.assert(!(await page.$('.pdm-made')), 'read once');
  h.assert.equal(await page.evaluate(() => PS.docs3.state().doc.terms_text + '|' + LE.docs.store.draft(__q.id).terms_text), 'Pay within 7 days.|Price valid for 15 days.', 'the terms of the invoice only');
  h.assert.noErrors(page);
};

cases['turn into: from My documents an invoice becomes a receipt, and a sample stays a sample'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base);
  await page.evaluate(() => {
    const D = LE.docs; D.store.eraseAll(); D.store.prefs({ mode: 'full' });
    D.store.saveDraft(Object.assign(D.blank('invoice', 'US'), { id: 'inv', buyer: { name: 'Blue Door Cafe' }, items: [{ description: 'Signs', qty: '3', price: '40.10', rate: '8.875' }] }));
    D.store.saveDraft(Object.assign(D.sample('quote', 'IN'), { id: 'smp', sampleMark: true }));
    PS.openPanel('documents'); PS.panels.documents.show(document.querySelector('.ps-pane[data-pane="documents"]'));
  });
  await page.click('.pdm-draft:has([data-draft="inv"]) [data-act="docs-turn"]');
  await page.click('.pdm-turn-row[data-turn="receipt"]');
  await page.waitForSelector('.pdm-made');
  let r = await page.evaluate(() => { const D = LE.docs, d = PS.docs3.state().doc; return { kind: d.kind, sum: D.amountOf(d) === D.amountOf(D.store.draft('inv')), orig: d.original === D.store.draft('inv').number, due: D.totals(d).due || 0, saved: !!D.store.draft(d.id), text: document.querySelector('.pdm-made > p').textContent }; });
  h.assert(r.kind === 'receipt' && r.sum && r.orig && r.due === 0 && r.saved && /Same lines, same total\. It says paid in full\.$/.test(r.text), 'a receipt for the invoice: ' + JSON.stringify(r));
  await page.evaluate(() => PS.docs3.close());
  await page.click('.pdm-draft:has([data-draft="smp"]) [data-act="docs-turn"]');
  await page.click('.pdm-turn-row[data-turn="delivery-note"]');
  await page.waitForSelector('.pdm-made');
  r = await page.evaluate(() => ({ s: PS.docs3.state().doc.sampleMark, banner: !!document.querySelector('.pdm-sample'), text: document.querySelector('.pdm-made > p').textContent, prices: PS.docs3.state().doc.items.some((x) => x.price) }));
  h.assert(r.s && r.banner && /Same goods, no prices\.$/.test(r.text) && !r.prices, 'still marked SAMPLE: ' + JSON.stringify(r));
  h.assert.noErrors(page);
};

cases['turn into: with a full store the oldest document can be the source and is still there afterwards; All fields has the button'] = async ({ browser, base, h }) => {
  const page = await studio(h, browser, base, 'small');
  await fillStore(page, 200);
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('le-documents-v1')); s.drafts[0].kind = 'quote'; s.prefs = { mode: 'full' }; localStorage.setItem('le-documents-v1', JSON.stringify(s)); });
  await page.reload();
  await page.waitForFunction(() => window.PS && PS.docs3 && PS.panels.documents);
  await page.evaluate(() => { window.__was = LE.docs.store.draft('doc0'); PS.openPanel('documents'); });
  await page.fill('.pdm-list-q', 't-0001');
  await page.click('.pdm-draft [data-act="docs-turn"]');
  h.assert(/T-0001 stays as it is/.test(await page.textContent('.pdm-turn-p')), 'the promise');
  await page.click('.pdm-turn-row[data-turn="tax-invoice"]');
  await page.waitForSelector('.pdm-made');
  const left = () => page.evaluate(() => { const S = LE.docs.store, d = S.draft('doc0'), w = Object.assign({}, __was); if (d) { delete d.updated; delete w.updated; } return JSON.stringify([S.rows().length, !!d && JSON.stringify(d) === JSON.stringify(w), !!S.draft('doc1'), !!S.draft('doc2')]); });
  h.assert.equal(await left(), '[200,true,false,true]', 'the source stays as it was, the next oldest made room');
  await page.waitForFunction(() => document.activeElement && document.activeElement.matches('.pdm-made > p'));
  /* the same from All fields, for a source that is the oldest again */
  await page.evaluate(() => { PS.docs3.close(); const s = JSON.parse(localStorage.getItem('le-documents-v1')); s.drafts.forEach((d) => { if (d.id === 'doc0') d.updated = 1; }); localStorage.setItem('le-documents-v1', JSON.stringify(s)); LE.docs.store._reset(); PS.docs3.open(LE.docs.store.draft('doc0'), false, { mode: 'full' }); });
  const b = await page.evaluate(() => { const r = document.querySelector('.pdm-top [data-act="docs-turn"]').getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth; });
  h.assert(b, 'a button in the form, 44 px high');
  await page.click('.pdm-top [data-act="docs-turn"]');
  await page.click('.pdm-turn-row[data-turn="invoice"]');
  await page.waitForSelector('.pdm-made');
  h.assert.equal(await left(), '[200,true,false,false]', 'and again');
  /* and with the Document menu */
  await page.evaluate(() => { PS.docs3.close(); const s = JSON.parse(localStorage.getItem('le-documents-v1')); s.drafts.forEach((d) => { if (d.id === 'doc0') d.updated = 1; }); localStorage.setItem('le-documents-v1', JSON.stringify(s)); LE.docs.store._reset(); PS.docs3.open(LE.docs.store.draft('doc0'), false, { mode: 'full' }); });
  await menu(page, 'proforma');
  h.assert.equal(await left(), '[200,true,false,false]', 'the Document menu keeps it too');
  h.assert.noErrors(page);
};

module.exports = cases;
