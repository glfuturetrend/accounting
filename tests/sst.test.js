const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sst.js');
const E = require('../einvoice.js');

const items = [{ desc: 'Panel', qty: 2, price: 100 }, { desc: 'Install', qty: 1, price: 50.5 }];

test('old records keep exactly the same SST', () => {
  for (const tax of [0, 5, 6, 8, 10, 7.5]) {
    const c = S.calc({ tax, items });
    assert.equal(c.tax, Math.round((250.5 * tax / 100 + Number.EPSILON) * 100) / 100);
    assert.equal(c.groups.length, 1);
  }
  assert.equal(S.docCode({ tax: 8 }), 'SV8');
  assert.equal(S.docCode({ tax: 10 }), 'ST10');
  assert.equal(S.docCode({ tax: 7.5 }), 'OTH');
  assert.equal(S.docCode({}), 'NO');
});

test('lines can carry their own SST type', () => {
  const r = { tax: 0, taxc: 'NO', items: [{ desc: 'Aluminium panel', qty: 10, price: 100 }, { desc: 'Installation', qty: 1, price: 1000, tx: 'SV6' }] };
  const c = S.calc(r);
  assert.equal(c.sub, 2000);
  assert.equal(c.tax, 60);
  assert.equal(c.mixed, true);
  const rows = S.pdfRows(r, n => n.toFixed(2));
  assert.deepEqual(rows, [['Service tax 6% on 1000.00', '60.00']]);
});

test('an exemption charges nothing but shows the tax not charged', () => {
  const r = { taxc: 'EX6', tax: 0, items: [{ desc: 'Sub-contract works', qty: 1, price: 10000 }] };
  const c = S.calc(r);
  assert.equal(c.tax, 0);
  assert.equal(c.groups[0].exempt, 600);
  assert.match(S.pdfRows(r, n => n.toFixed(2), 'W10-1808-31000123')[0][0], /exempted 6% .*W10-1808-31000123/);
});

test('taxable periods and due dates', () => {
  assert.deepEqual(S.periodOf('2026-12-17', 'even'), { from: '2026-11-01', to: '2026-12-31', due: '2027-01-31', label: 'Nov – Dec 2026' });
  assert.deepEqual(S.periodOf('2026-12-17', 'odd'), { from: '2026-12-01', to: '2027-01-31', due: '2027-02-28', label: 'Dec 2026 – Jan 2027' });
  assert.deepEqual(S.periodOf('2026-01-05', 'odd'), { from: '2025-12-01', to: '2026-01-31', due: '2026-02-28', label: 'Dec 2025 – Jan 2026' });
  const ps = S.periods('2026-12-17', 'even', 3).map(p => p.label);
  assert.deepEqual(ps, ['Nov – Dec 2026', 'Sep – Oct 2026', 'Jul – Aug 2026']);
  assert.equal(S.addMonths('2025-02-28', 12), '2026-02-28');
  assert.equal(S.addMonths('2024-02-29', 12), '2025-02-28');
});

test('SST-02: service tax follows payments, sales tax follows invoice dates', () => {
  const svc = { no: 'INV-1', date: '2026-09-15', cust: 'A', tot: 1080, doc: { tax: 8, taxc: 'SV8', items: [{ qty: 1, price: 1000 }] },
    pays: [{ d: '2026-10-20', a: 540 }, { d: '2026-11-10', a: 540 }], balAt: () => 0 };
  const goods = { no: 'INV-2', date: '2026-11-03', cust: 'B', tot: 1100, doc: { tax: 10, taxc: 'ST10', items: [{ qty: 1, price: 1000 }] }, pays: [], balAt: () => 1100 };
  const p = S.periodOf('2026-12-01', 'even'); // Nov–Dec 2026
  const x = S.sst02([svc, goods], [], p, '');
  assert.equal(x.serviceTax, 40); // only the November payment: 540 × 80/1080
  assert.equal(x.salesTax, 100);
  assert.equal(x.total, 140);
  const sv = x.rows.find(r => r.kind === 'service');
  assert.equal(sv.base, 500);
});

test('SST-02: service tax becomes due 12 months after the invoice if still unpaid', () => {
  const s = { no: 'INV-9', date: '2025-11-20', cust: 'C', tot: 1060, doc: { taxc: 'SV6', tax: 6, items: [{ qty: 1, price: 1000 }] },
    pays: [{ d: '2026-02-01', a: 530 }, { d: '2027-01-15', a: 530 }], balAt: d => d < '2026-02-01' ? 1060 : 530 };
  const nd = S.sst02([s], [], S.periodOf('2026-11-20', 'even'), '');
  assert.equal(nd.serviceTax, 30); // 530 unpaid at 20 Nov 2026 × 6/106
  const later = S.sst02([s], [], S.periodOf('2027-01-15', 'even'), '');
  assert.equal(later.serviceTax, 0); // the late payment was already taxed
});

test('SST-02: credit notes reduce sales tax; refunds reduce service tax; registration date applies', () => {
  const goods = { no: 'INV-3', date: '2026-11-03', cust: 'B', tot: 1050, doc: { taxc: 'ST5', tax: 5, items: [{ qty: 1, price: 1000 }] }, pays: [] };
  const cn = { no: 'CN-1', kind: 'cn', date: '2026-12-02', cust: 'B', doc: { taxc: 'ST5', tax: 5, items: [{ qty: 1, price: 200 }] } };
  const svc = { no: 'INV-4', date: '2026-11-05', cust: 'D', tot: 1080, doc: { taxc: 'SV8', tax: 8, items: [{ qty: 1, price: 1000 }] },
    pays: [{ d: '2026-11-06', a: 1080 }], refunds: [{ d: '2026-12-01', a: 108 }] };
  const p = S.periodOf('2026-12-01', 'even');
  const x = S.sst02([goods, svc], [cn], p, '');
  assert.equal(x.salesTax, 40);
  assert.equal(x.serviceTax, 72);
  assert.equal(S.sst02([goods, svc], [cn], p, '2026-11-04').salesTax, -10); // INV-3 was before registration
});

test('registration threshold check', () => {
  assert.equal(S.threshold('L', 1600000).k, 'over');
  assert.equal(S.threshold('L', 1300000).k, 'near');
  assert.equal(S.threshold('G', 100000).k, 'under');
  assert.equal(S.threshold('M', 0).k, 'always');
});

test('e-Invoice: one tax subtotal per SST type, exemptions as type E', () => {
  const st = { tin: 'C1', reg: '1', msic: '43299', bizdesc: 'Facade', addr: 'a', city: 'b', state: 'Selangor', phone: '0123', email: 'x@y', sstno: 'W10' };
  const cu = { tin: 'C2', idno: '2', addr: 'a', city: 'b', state: 'Johor', sstno: 'W20' };
  const r = { no: 'INV-5', date: '2026-12-01', cust: 'E', tax: 0, taxc: 'NO', items: [{ desc: 'Panels', qty: 1, price: 1000 }, { desc: 'Install', qty: 1, price: 500, tx: 'SV6' }, { desc: 'Sub-con', qty: 1, price: 200, tx: 'EX6' }] };
  const x = E.build(r, st, cu, 'S', null);
  assert.deepEqual(x.totals, { sub: 1700, tax: 30, tot: 1730 });
  const subs = x.doc.Invoice[0].TaxTotal[0].TaxSubtotal;
  assert.deepEqual(subs.map(g => g.TaxCategory[0].ID[0]._), ['06', '02', 'E']);
  assert.match(subs[2].TaxCategory[0].TaxExemptionReason[0]._, /W20/);
  assert.equal(x.doc.Invoice[0].InvoiceLine[1].TaxTotal[0].TaxSubtotal[0].Percent[0]._, 6);
});
