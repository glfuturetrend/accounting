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
  assert.deepEqual(r.ex, { miss: 640, diff: 80, cn: 200, mpay: 300, ourBills: 980, ourPays: 700, total: -60 });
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
