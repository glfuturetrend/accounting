const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../stmtpdf.js');
const M = require('../stmtmatch.js');

// a page from rows of [x, text] cells; figures are right-aligned at their x
const W = s => s.length * 5, page = rows => rows.flatMap((r, i) => r.map(([x, s]) => ({ x: /^[\d(,.-][\d,.]*\.\d{2}/.test(s) ? x - W(s) : x, y: 100 + i * 14, w: W(s), h: 10, s })));
const HEAD = [[40, 'Date'], [110, 'Doc No'], [190, 'Description'], [330, 'Debit'], [400, 'Credit'], [470, 'Balance']];
const key = r => r.rows.map(x => [x.d, x.ref, x.dr, x.cr, x.bal].join('|'));

test('debit, credit and running balance', () => {
  const r = P.parse([page([
    [[40, 'K3 METAL SERVICE CENTRE SDN BHD']], [[330, 'Statement Date : 31/12/2026']], HEAD,
    [[190, 'Balance B/F'], [505, '1,500.00']],
    [[40, '05/10/2026'], [110, 'IV-00101'], [190, 'SALES'], [355, '5,300.00'], [505, '6,800.00']],
    [[40, '30/10/2026'], [110, 'OR-0055'], [190, 'PAYMENT RECEIVED'], [430, '5,300.00'], [505, '1,500.00']],
    [[190, 'Total'], [505, '1,500.00']]])]);
  assert.deepEqual(key(r), ['2026-10-05||0|0|1500', '2026-10-05|IV-00101|5300|0|6800', '2026-10-30|OR-0055|0|5300|1500']);
  assert.equal(r.rows[0].bf, true);
  assert.deepEqual(r.chk, { of: 2, ok: 2, bad: [] });
  assert.equal(r.asAt, '2026-12-31');
  assert.equal(r.totOk, true);
});

test('a line that does not agree with the balance is pointed out', () => {
  const r = P.parse([page([HEAD,
    [[40, '05/10/2026'], [110, 'IV-1'], [355, '100.00'], [505, '100.00']],
    [[40, '06/10/2026'], [110, 'IV-2'], [355, '250.00'], [505, '300.00']],
    [[40, '07/10/2026'], [110, 'IV-3'], [355, '50.00'], [505, '350.00']]])]);
  assert.deepEqual(r.chk, { of: 2, ok: 1, bad: [1] });
});

test('one amount column: the balance tells an invoice from a payment', () => {
  const r = P.parse([page([[[40, 'Date'], [110, 'Particulars'], [340, 'Amount'], [470, 'Balance']],
    [[40, '1 Dec 2026'], [110, 'IV-20 SALES'], [370, '800.00'], [505, '800.00']],
    [[40, '3 Dec 2026'], [110, 'OR-7 THANK YOU'], [370, '1,000.00'], [505, '200.00 CR']],
    [[40, '9 Dec 2026'], [110, 'IV-21 SALES'], [370, '300.00'], [505, '100.00']]])]);
  assert.deepEqual(key(r), ['2026-12-01|IV-20|800|0|800', '2026-12-03|OR-7|0|1000|-200', '2026-12-09|IV-21|300|0|100']);
  assert.equal(r.chk.bad.length, 0);
});

test('a list of unpaid invoices, and the difference to our books', () => {
  const r = P.parse([page([[[330, 'Statement Date : 31/12/2026']], [[20, 'No'], [40, 'Invoice Date'], [120, 'Invoice No'], [200, 'Due Date'], [300, 'Invoice Amount'], [400, 'Paid'], [470, 'Outstanding']],
    [[20, '1'], [40, '15/09/2026'], [120, 'INV-31'], [200, '15/10/2026'], [370, '4,200.00'], [420, '1,000.00'], [525, '3,200.00']],
    [[20, '2'], [40, '12/10/2026'], [120, 'INV-108'], [200, '12/11/2026'], [370, '2,120.00'], [420, '0.00'], [525, '2,120.00']],
    [[300, 'Total Outstanding : RM 5,320.00']]])]);
  assert.equal(r.open, true);
  assert.equal(r.close, 5320);
  assert.equal(r.totOk, true);
  assert.deepEqual(key(r), ['2026-09-15|INV-31|4200|1000|', '2026-10-12|INV-108|2120|0|']);
  const bills = [{ id: 'a', no: 'INV-31', date: '2026-09-15', tot: 4200, pays: [{ d: '2026-10-01', a: 900 }] },
    { id: 'b', no: 'INV-108', date: '2026-10-12', tot: 2120, pays: [{ d: '2026-12-20', a: 500 }] },
    { id: 'c', no: 'INV-50', date: '2026-10-01', tot: 700, pays: [{ d: '2026-11-01', a: 700 }] }];
  const m = M.match(r.rows, bills, { open: r.open, asAt: r.asAt });
  assert.deepEqual(m.X.map(l => l.k), ['part', 'ok']);
  assert.equal(m.X[0].pd, 100);
  assert.deepEqual(m.ourBills, []);
  assert.deepEqual(m.ourPays.map(p => p.a), [500]);
  assert.equal(m.t0, '2026-12-31');
  // theirs 5,320; ours 4200 − 900 + 2120 − 500 + 700 − 700 = 4,920
  assert.equal(m.ex.total, 400);
});

test('a scan: letters read for figures, slightly uneven lines', () => {
  const pg = page([HEAD, [[40, 'O5/10/2026'], [110, '1V-00101'], [190, 'SALES'], [355, '5,300,00'], [505, '5.300.00']], [[40, '06/10/2026'], [110, 'IV-00102'], [190, 'SALES'], [355, '20.00'], [505, '5,320.00']]]).map((t, i) => Object.assign(t, { y: t.y + (i % 3) }));
  const r = P.parse([pg], { scan: true });
  assert.deepEqual(key(r), ['2026-10-05|IV-00101|5300|0|5300', '2026-10-06|IV-00102|20|0|5320']);
});

test('"Page : 1 of 1" just above the heading is not part of it, and the due date stays out of the description', () => {
  const y = [[298, 'Page : 1 of 1']], head = [[43, 'No.'], [70, 'Invoice Date'], [143, 'Invoice No.'], [215, 'PO No.'], [261, 'Due Date'], [330, 'Invoice Amount'], [419, 'Paid Amount'], [494, 'Outstanding']];
  const row = (n, d, ref, po, due, a, p, o) => [[43, n], [70, d], [143, ref], [215, po], [261, due], [366, a], [441, p], [514, o]];
  const r = P.parse([page([y, head, row('1.', '15/09/2026', 'INV2609/031', 'PO-77', '20/12/2026', '4,200.00', '1,000.00', '3,200.00'), row('2.', '12/10/2026', 'INV2610/108', 'PO-78', '21/12/2026', '2,120.00', '0.00', '2,120.00')])]);
  assert.deepEqual(r.rows.map(x => [x.ref, x.desc, x.dr, x.cr]), [['INV2609/031', 'PO-77', 4200, 1000], ['INV2610/108', 'PO-78', 2120, 0]]);
  assert.equal(r.open, true);
});

test('dates', () => {
  const d = (s, ref) => (P.dateAt(s, ref) || {}).iso;
  assert.equal(d('05/10/26'), '2026-10-05'); assert.equal(d('5 Oct 2026'), '2026-10-05'); assert.equal(d('05-OKT-26'), '2026-10-05'); assert.equal(d('2026-10-05'), '2026-10-05');
  assert.equal(d('28 Dec', '2027-01-31'), '2026-12-28'); assert.equal(d('31/02/2026'), undefined); assert.equal(d('1,250.00'), undefined); assert.equal(d('10.50'), undefined);
});

test('a letter with no table gives no lines', () => {
  assert.equal(P.parse([page([[[40, 'Our office is closed from 24/12/2026 to 26/12/2026.']], [[40, 'Fee'], [355, '50.00']]])]).rows.length, 0);
});
