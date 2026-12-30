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

test('depreciation schedule: every line adds across and the charges add up to profit & loss', () => {
  const L = [
    { src: 'open', date: '2024-01-01', cost: 24000, life: 4 },
    { src: 'open', date: '2025-01-01', cost: 7000, life: 3, dispDate: '2026-03-10', proceeds: 100 },
    { src: 'bank', date: '2026-02-01', cost: 6000, life: 5 },
    { src: 'bill', bill: 'B1', date: '2026-01-15', life: 2 },            // used before the bill was entered
    { src: 'cash', date: '2026-05-20', cost: 1000, life: 3, residual: 1 },
    { src: 'bank', date: '2026-09-01', cost: 500, life: 5 }];            // after the period
  const c = ctx({ B1: 2400 });
  for (const [f, t] of [['2026-01-01', '2026-06-30'], ['2026-03-01', '2026-03-31'], ['2026-04-01', '2026-12-31'], ['2027-01-01', '2027-12-31'], ['2030-01-01', '2035-12-31']]) {
    const S = L.map(x => FA.schedule(x, c, f, t)), sum = k => S.reduce((a, r) => a + r[k], 0);
    for (const s of S) { assert.equal(r(s.costBf + s.add - s.costOut), s.costCf); assert.equal(r(s.depBf + s.dep - s.depOut), s.depCf); assert.equal(r(s.costCf - s.depCf), s.nbv); assert.ok(s.depBf >= 0) }
    assert.ok(Math.abs(sum('dep') - FA.period(L, c, f, t).dep) < 0.04, f);
  }
  const s = FA.schedule(L[1], c, '2026-01-01', '2026-12-31');
  assert.equal(s.dep, 388.89); assert.equal(s.nbv, 0); assert.equal(s.costOut, 7000);
  assert.equal(FA.schedule(L[1], c, '2026-04-01', '2026-12-31').inBooks, false);
  assert.equal(FA.schedule(L[5], c, '2026-01-01', '2026-06-30').inBooks, false);
});

test('full first year: 2,580 over 5 years bought in August 2024 is 516 a year and 43 a month', () => {
  const a = { src: 'open', date: '2024-08-02', cost: 2580, life: 5, residual: 0, dep0: '2024-01-01' }, c = ctx();
  assert.equal(FA.accDep(a, '2024-07-31', 2580), 0); assert.equal(r(FA.accDep(a, '2024-12-31', 2580)), 516); assert.equal(r(FA.accDep(a, '2025-12-31', 2580)), 1032);
  assert.equal(FA.period([a], c, '2026-01-01', '2026-01-31').dep, 43); assert.equal(FA.period([a], c, '2026-12-01', '2026-12-31').dep, 43); assert.equal(FA.period([a], c, '2026-01-01', '2026-12-31').dep, 516);
  assert.equal(FA.effect([a], c, '2026-12-31').nbv, -516); assert.equal(FA.row(a, c, '2026-12-30', '2026-01-01').nbv, 1032);
  assert.equal(r(FA.accDep(a, '2028-12-31', 2580)), 2580); assert.equal(r(FA.accDep(a, '2028-11-30', 2580)), 2537);
  // bought this year: the months before are charged with the first month
  const b = { src: 'bank', date: '2026-08-02', cost: 2580, life: 5, dep0: '2026-01-01' }; assert.equal(FA.period([b], c, '2026-08-01', '2026-08-31').dep, 344); assert.equal(FA.period([b], c, '2026-01-01', '2026-12-31').dep, 516);
});
