const test = require('node:test'), assert = require('node:assert');
const B = require('../bankrec.js');

const mv = [
  { d: '2026-11-03', a: 5000, src: 'Received from Mega Build', ref: 'INV-1', id: 's1', no: 'OR-1' },
  { d: '2026-11-05', a: -1200, src: 'Paid to Prima Panel', ref: 'B-1', id: 'p1', no: 'PV-1' },
  { d: '2026-11-05', a: -800, src: 'Paid to Prima Panel', ref: 'B-2', id: 'p2', no: 'PV-1' },
  { d: '2026-11-28', a: -300, src: 'Rent · Landlord', ref: 'PV-2', id: 'e1' },
  { d: '2026-11-30', a: 700, src: 'Received from Kenwin', ref: 'INV-2', id: 's2', no: 'OR-2' },
];

test('bank recon: one payment for several bills is one line, with a key that stays the same', () => {
  const x = B.items(mv);
  assert.equal(x.length, 4);
  const pv = x.find(i => i.no === 'PV-1');
  assert.equal(pv.a, -2000); assert.equal(pv.n, 2); assert.equal(pv.ref, 'B-1, B-2'); assert.equal(pv.src, 'Paid to Prima Panel');
  assert.deepEqual(B.items(mv.slice().reverse()).map(i => i.k).sort(), x.map(i => i.k).sort());
});

test('bank recon: a new voucher number keeps the tick; an instalment and its interest are one line', () => {
  const a = B.items(mv), b = B.items(mv.map(m => m.no === 'PV-1' ? { ...m, no: 'PV-0007' } : m));
  assert.deepEqual(a.map(i => i.k), b.map(i => i.k));
  const x = B.items([{ d: '2026-11-10', a: -900, id: 'r1', g: 'r1', src: 'Repaid facility' }, { d: '2026-11-10', a: -100, id: 'e9', g: 'r1', ref: 'PV-9', src: 'Bank charges' }]);
  assert.equal(x.length, 1); assert.equal(x[0].a, -1000);
});

test('bank recon: two equal entries of one record keep two keys; nothing for zero amounts', () => {
  const x = B.items([{ d: '2026-11-01', a: 10, id: 'j1' }, { d: '2026-11-01', a: 10, id: 'j1' }, { d: '2026-11-01', a: 0, id: 'j2' }]);
  assert.equal(x.length, 2); assert.notEqual(x[0].k, x[1].k);
});

test('bank recon: a changed amount or date gives a new key, so it has to be checked again', () => {
  const k = a => B.items([{ d: '2026-11-01', a, id: 'e1' }])[0].k;
  assert.notEqual(k(-10), k(-10.5));
});

test('bank recon: statement lines find their entry by amount, date and name', () => {
  const x = B.items(mv);
  const r = B.match([
    { i: 0, d: '2026-11-04', desc: 'TRF MEGA BUILD', a: 5000 },
    { i: 1, d: '2026-11-05', desc: 'PV-1 PRIMA', a: -2000 },
    { i: 2, d: '2026-11-30', desc: 'BANK CHARGES', a: -2.5 },
  ], x);
  assert.equal(r.hit.get(0), x.find(i => i.no === 'OR-1').k);
  assert.equal(r.hit.get(1), x.find(i => i.no === 'PV-1').k);
  assert.deepEqual(r.miss.map(l => l.i), [2]);
});

test('bank recon: a late cheque is found, an entry is used once, the wrong sign is not', () => {
  const x = B.items([{ d: '2026-11-05', a: -500, id: 'a', src: 'Paid to Ali Hardware' }, { d: '2026-11-20', a: -500, id: 'b', src: 'Paid to Tan' }, { d: '2026-11-20', a: 500, id: 'c', src: 'In' }]);
  const r = B.match([{ i: 1, d: '2026-11-19', desc: 'CHQ 1', a: -500 }, { i: 2, d: '2026-11-21', desc: 'CHQ 2', a: -500 }], x);
  assert.equal(r.hit.get(1).slice(0, 1), 'b'); assert.equal(r.hit.get(2).slice(0, 1), 'a');
  assert.equal(B.match([{ i: 1, d: '2027-03-01', desc: '', a: -500 }], x).miss.length, 1);
});

test('bank recon: what is not on the statement explains the difference', () => {
  const x = B.items(mv), on = new Set(x.filter(i => ['OR-1', 'PV-1'].includes(i.no)).map(i => i.k));
  // opening 1,000: books = 1,000 + 5,000 − 2,000 − 300 + 700 = 4,400; the bank has not seen −300 and +700
  const s = B.sum(4000, 4400, x, on);
  assert.equal(s.i, 700); assert.equal(s.o, -300); assert.equal(s.should, 4400); assert.equal(s.dif, 0); assert.ok(s.ok);
  assert.equal(B.sum(4002.5, 4400, x, on).dif, 2.5); assert.equal(B.sum(null, 4400, x, on).dif, null); assert.ok(!B.sum(null, 4400, x, on).ok);
});

test('bank recon: this month’s rent is not taken for last month’s, nor for one already reconciled', () => {
  const x = B.items([{ d: '2026-10-15', a: -1200, id: 'oct', src: 'Rent' }, { d: '2026-11-01', a: -90, id: 'seen', src: 'Fuel' }]);
  assert.equal(B.match([{ i: 1, d: '2026-11-15', desc: 'RENT', a: -1200 }], x).miss.length, 1);
  assert.equal(B.match([{ i: 1, d: '2026-11-12', desc: 'FUEL', a: -90 }], x).miss.length, 0);
  assert.equal(B.match([{ i: 1, d: '2026-11-12', desc: 'FUEL', a: -90 }], x, new Set([x[1].k])).miss.length, 1);
});
