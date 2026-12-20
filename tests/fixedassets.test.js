const test = require('node:test');
const assert = require('node:assert/strict');
const FA = require('../fixedassets.js');

const ctx = (bills = {}) => ({ obDate: '2026-01-01', costOf: x => x.src === 'bill' ? bills[x.bill] : x.cost, acqOf: x => x.src === 'bill' ? '2026-03-10' : x.date });

test('straight line: full month in the first month, none in the month of disposal', () => {
  const m = { date: '2026-03-15', cost: 12000, life: 5, residual: 0 };
  assert.equal(FA.monthly(m, 12000), 200);
  assert.equal(FA.accDep(m, '2026-03-31', 12000), 200);
  assert.equal(FA.accDep(m, '2026-12-31', 12000), 2000);
  assert.equal(FA.accDep(Object.assign({}, m, { dispDate: '2026-07-20' }), '2026-12-31', 12000), 800); // Mar–Jun
  assert.equal(FA.accDep(Object.assign({}, m, { residual: 2000 }), '2040-01-01', 12000), 10000);      // stops at residual
  assert.equal(FA.accDep(m, '2026-02-28', 12000), 0);
});

test('bought by bank: cash out, asset in, depreciation through profit — balances', () => {
  const L = [{ src: 'bank', date: '2026-02-01', cost: 6000, life: 5 }];
  const e = FA.effect(L, ctx(), '2026-12-31');
  assert.deepEqual(e, { nbv: 4900, cash: -6000, cashHand: 0, re: -1100, dep: 1100, gains: 0 }); // Feb–Dec = 11 months × 100
  assert.equal(e.nbv + e.cash, e.re); // assets change = equity change
});

test('on a supplier bill: cost added back to profit, asset in; sold at a gain', () => {
  const L = [{ src: 'bill', bill: 'B1', date: '2026-04-01', life: 2, dispDate: '2026-10-05', proceeds: 2500, dispMethod: 'Cash' }];
  const e = FA.effect(L, ctx({ B1: 2400 }), '2026-12-31');
  // dep Apr–Sep = 6 × 100 = 600; NBV at sale 1800; gain 700
  assert.deepEqual(e, { nbv: 0, cash: 2500, cashHand: 2500, re: 2400 - 600 + 700, dep: 600, gains: 700 });
  assert.equal(r(e.nbv + e.cash - 2400), r(e.re - 2400)); // bill (2,400) sits in payables already
});

test('owned before the start date: only depreciation after the start date counts', () => {
  const L = [{ src: 'open', date: '2024-01-01', cost: 24000, life: 4 }]; // 500 a month
  const e = FA.effect(L, ctx(), '2026-06-30');
  assert.deepEqual(e, { nbv: -3000, cash: 0, cashHand: 0, re: -3000, dep: 3000, gains: 0 });
  const p = FA.period(L, ctx(), '2026-04-01', '2026-06-30');
  assert.deepEqual(p, { dep: 1500, gains: 0 });
});

test('opening asset written off: its whole opening value leaves the books', () => {
  const L = [{ src: 'open', date: '2024-01-01', cost: 24000, life: 4, dispDate: '2026-03-10', proceeds: 0 }];
  const e = FA.effect(L, ctx(), '2026-12-31');
  // opening NBV 12,000; dep Jan–Feb 1,000; loss 11,000
  assert.deepEqual(e, { nbv: -12000, cash: 0, cashHand: 0, re: -12000, dep: 1000, gains: -11000 });
});

test('register row', () => {
  const x = FA.row({ src: 'bank', date: '2026-01-10', cost: 3600, life: 3 }, ctx(), '2026-06-30', '2026-04-01');
  assert.deepEqual(x, { cost: 3600, acc: 600, nbv: 3000, perMonth: 100, perYear: 1200, dep: 300, disposed: false, gain: 0, fullyDep: false });
});

const r = n => Math.round(n * 100) / 100;
