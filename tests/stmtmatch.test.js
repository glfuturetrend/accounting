const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../stmtmatch.js');

const bills = [
  { id: 'b1', no: 'INV-0101', date: '2026-10-02', tot: 5300, pays: [{ d: '2026-10-30', a: 5300, r: 'IBG 7781' }] },
  { id: 'b2', no: 'INV-0108', date: '2026-10-15', tot: 2120, pays: [] },
  { id: 'b3', no: 'SI/2026/77', date: '2026-11-03', tot: 980, pays: [] },
  { id: 'b4', no: '', date: '2026-11-20', tot: 1500, pays: [{ d: '2026-11-28', a: 700 }] }
];
const lines = [
  { i: 0, d: '2026-10-01', ref: '', desc: 'Balance b/f', dr: 0, cr: 0, bal: 0, bf: true },
  { i: 1, d: '2026-10-02', ref: 'INV 101', desc: 'Sales', dr: 5300, cr: 0 },
  { i: 2, d: '2026-10-15', ref: 'INV-0108', desc: 'Sales', dr: 2200, cr: 0 },
  { i: 3, d: '2026-10-29', ref: 'OR-55', desc: 'Payment received', dr: 0, cr: 5300 },
  { i: 4, d: '2026-11-19', ref: 'INV-0125', desc: 'Sales', dr: 1500, cr: 0 },
  { i: 5, d: '2026-11-25', ref: 'INV-0131', desc: 'Sales', dr: 640, cr: 0 },
  { i: 6, d: '2026-11-26', ref: 'CN-009', desc: 'Credit note - damaged sheets', dr: 0, cr: 200 },
  { i: 7, d: '2026-11-30', ref: 'OR-61', desc: 'Payment received', dr: 0, cr: 300 }
];

test('matches by reference, flags amount differences, and finds bills by amount and date', () => {
  const r = M.match(lines, bills);
  const k = r.X.map(l => l.k);
  assert.deepEqual(k, ['bf', 'ok', 'diff', 'ok', 'prob', 'miss', 'cn', 'mpay']);
  assert.equal(r.X[2].df, 80);
  assert.equal(r.X[4].bill.id, 'b4');
  assert.equal(r.X[3].bill.id, 'b1');
});

test('lists what is only in our books and explains the gap', () => {
  const r = M.match(lines, bills);
  assert.deepEqual(r.ourBills.map(b => b.id), ['b3']);
  assert.deepEqual(r.ourPays.map(p => p.a), [700]);
  // supplier: 5300+2200+1500+640 − 5300 − 200 − 300 = 3840 ; ours at 30 Nov: 5300+2120+980+1500 − 5300 − 700 = 3900
  assert.equal(r.supClose, 3840);
  assert.deepEqual(r.ex, { miss: 640, diff: 80, cn: 200, mpay: 300, ourBills: 980, ourCns: 0, ourPays: 700, total: -60 });
  assert.equal(r.n.ok, 3);
  assert.equal(r.n.check, 4);
});

test('a balance column gives the supplier figure', () => {
  const r = M.match([{ i: 0, d: '2026-12-01', ref: 'INV-0108', desc: '', dr: 2120, cr: 0, bal: 9999.5 }], bills);
  assert.equal(r.supClose, 9999.5);
  assert.equal(r.X[0].k, 'ok');
});

test('reference keys', () => {
  assert.ok(M.refHit('INV 101', '', 'INV-0101'));
  assert.ok(M.refHit('', 'Payment for SI/2026/77', 'SI/2026/77'));
  assert.ok(!M.refHit('INV-0125', '', 'INV-0101'));
  assert.ok(!M.refHit('12', '', ''));
});

test('a payment line names the open bill it probably pays', () => {
  const r = M.match([{ i: 0, d: '2026-12-05', ref: 'OR-70', desc: 'Payment INV-0108', dr: 0, cr: 2120 }], bills);
  assert.equal(r.X[0].k, 'mpay');
  assert.equal(r.X[0].payFor.id, 'b2');
});

const L = (i, d, ref, desc, dr, cr) => ({ i, d, ref, desc, dr, cr });
const cnBills = [
  { id: 'c1', no: 'S-101', date: '2026-10-02', tot: 1000, pays: [] },
  { id: 'c2', no: 'S-102', date: '2026-10-05', tot: 500, pays: [{ d: '2026-11-10', a: 500, no: 'PV-1' }] },
  { id: 'c3', no: 'S-103', date: '2026-10-06', tot: 300, pays: [{ d: '2026-11-10', a: 300, no: 'PV-1' }] },
  { id: 'n1', no: 'SCN-9', date: '2026-10-20', tot: -200, cn: 1, forb: 'c1', pays: [] },
  { id: 'n2', no: 'SCN-10', date: '2026-10-21', tot: -80, cn: 1, forb: 'c2', pays: [{ d: '2026-11-10', a: -80, no: 'PV-1', r: 'Credit used' }] }
];
const S0 = [L(0, '2026-10-02', 'S-101', '', 1000, 0), L(1, '2026-10-05', 'S-102', '', 500, 0), L(2, '2026-10-06', 'S-103', '', 300, 0)];

test('supplier credit notes match by number, or by amount and date', () => {
  const r = M.match([...S0, L(3, '2026-10-20', 'SCN-9', 'Credit note', 0, 200), L(4, '2026-10-23', 'XX', 'Credit note', 0, 80), L(5, '2026-11-11', 'OR-8', 'Payment', 0, 720)], cnBills);
  assert.deepEqual(r.X.map(l => l.k), ['ok', 'ok', 'ok', 'ok', 'ok', 'ok']);
  assert.equal(r.X[3].cnt.id, 'n1');
  assert.equal(r.X[4].cnt.id, 'n2');
  // one payment for two bills, part of it with the credit: 500 + 300 − 80
  assert.deepEqual(r.X[5].bills.map(b => b.id), ['c2', 'c3']);
  assert.equal(r.ourPays.length + r.ourCns.length + r.ourBills.length, 0);
  assert.equal(r.ex.total, 0);
});

test('our credit note that is not on their statement explains the gap', () => {
  const r = M.match([...S0, L(3, '2026-10-30', 'S-109', '', 50, 0)], cnBills);
  assert.deepEqual(r.ourCns.map(b => b.id), ['n1', 'n2']);
  assert.equal(r.ex.ourCns, 280);
  // supplier 1850; ours on 30 Oct: 1000 + 500 + 300 − 200 − 80 = 1520
  assert.equal(r.ex.total, 330);
});

test('a list of unpaid invoices: the credit note counts on its bill', () => {
  const r = M.match([L(0, '2026-10-02', 'S-101', '', 1000, 200)], cnBills, { open: true, asAt: '2026-11-30' });
  assert.equal(r.X[0].k, 'ok');
  assert.equal(r.X[0].our, 200);
  assert.equal(r.ourBills.length + r.ourCns.length + r.ourPays.length, 0);
  assert.equal(r.ex.total, 0);
});

test('money the supplier paid back is not a missing bill', () => {
  const r = M.match([L(0, '2026-10-20', 'CN-5', 'Credit note', 0, 60), L(1, '2026-10-25', 'PV-88', 'Refund', 60, 0)], [{ id: 'n3', no: 'CN-5', date: '2026-10-20', tot: -60, cn: 1, pays: [{ d: '2026-10-25', a: -60, rf: 1, r: 'Refund CN-5' }] }]);
  assert.deepEqual(r.X.map(l => l.k), ['ok', 'ok']);
  assert.equal(r.X[1].rf, true);
  assert.equal(r.ex.total, 0);
});
