const test = require('node:test'), assert = require('node:assert'), H = require('../holidays.js');
const day = d => new Date(d + 'T00:00:00Z').getUTCDay(), next = d => new Date(Date.parse(d + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
// Number of days per state in the official 2027 schedule (HKA_2027.pdf), without replacement days.
const OFFICIAL = { KUL: 18, LBN: 19, PJY: 18, JHR: 18, KDH: 19, KTN: 19, MLK: 18, NSN: 19, PHG: 18, PRK: 18, PLS: 18, PNG: 19, SBH: 20, SWK: 19, SGR: 18, TRG: 21 };
test('2027: official number of days in all 16 states', () => {
  for (const [c, n] of Object.entries(OFFICIAL)) assert.strictEqual(H.list(c, 2027).filter(x => x.sure && !/^[^/]*\(replacement\)$/.test(x.n)).length, n, c);
});
test('2027: Selangor and Kuala Lumpur, day by day', () => {
  const both = ['01-01', '01-22', '02-06', '02-07', '02-08', '02-24', '03-10', '03-11', '05-01', '05-17', '05-20', '06-06', '06-07', '06-08', '08-15', '08-16', '08-31', '09-16', '10-28', '12-25'];
  const at = x => [...both, x].sort().map(d => '2027-' + d);
  assert.deepStrictEqual(H.dates('Selangor', 2027), at('12-11'));
  assert.deepStrictEqual(H.dates('Wilayah Persekutuan Kuala Lumpur', 2027), at('02-01'));
});
test('a national holiday on Sunday gives the next free day (states with Sunday as weekly rest day)', () => {
  for (const c of Object.keys(H.STATES)) { if (['KDH', 'KTN', 'TRG'].includes(c)) continue;
    const l = H.list(c, 2027).filter(x => x.sure), set = new Set(l.filter(x => !x.rep || / \/ /.test(x.n)).map(x => x.d));
    for (const d of ['2027-02-07', '2027-06-06', '2027-08-15']) { assert.strictEqual(day(d), 0); let n = next(d); while (set.has(n)) n = next(n); assert.ok(l.some(x => x.d === n && x.rep), c + ' ' + n); } }
});
test('dates are real, in order and never doubled; days a state has not confirmed are not used', () => {
  for (const y of H.years()) for (const c of Object.keys(H.STATES)) { const l = H.list(c, y).map(x => x.d); assert.deepStrictEqual(H.parse(l), l); }
  assert.ok(!H.dates('Kedah', 2027).includes('2027-01-22')); assert.ok(H.list('Kedah', 2027).some(x => x.d === '2027-01-22' && !x.sure));
});
test('state from a name or an address', () => {
  for (const [t, c] of [['Selangor', 'SGR'], ['SETIA ALAM, 40170 SHAH ALAM SELANGOR', 'SGR'], ['Jalan Kuala Selangor, 30000 Ipoh, Perak', 'PRK'], ['58000 KL', 'KUL'], ['Penang', 'PNG'], ['Jalan Kelang Lama', ''], ['N/A', ''], ['', '']]) assert.strictEqual(H.stateOf(t), c, t);
  assert.strictEqual(H.stateOf('', '52100 KEPONG, KUALA LUMPUR'), 'KUL'); assert.strictEqual(H.stateOf('Johor', 'Shah Alam Selangor'), 'JHR');
});
test('dates typed by the company: both styles, wrong ones left out', () => {
  assert.deepStrictEqual(H.parse('24/12/2027, 2026-02-01; 1/2/2026 31/02/2027 abc'), ['2026-02-01', '2027-12-24']);
});
test('own list for a year wins; a year without one follows the state; no state = own list only', () => {
  assert.deepStrictEqual(H.use('2027-01-01, 2026-05-01', 'Selangor'), ['2026-05-01', '2027-01-01']);
  assert.strictEqual(H.use('2026-05-01', 'Selangor').length, 22); assert.deepStrictEqual(H.use('2026-05-01', ''), ['2026-05-01']);
});
test('moving to another state changes the state days and keeps the company’s own days', () => {
  const own = H.parse(['2026-05-01', '2027-12-24', ...H.dates('Selangor', 2027)]), v = H.move(own, 'Selangor', 'Johor');
  assert.ok(v.includes('2026-05-01') && v.includes('2027-12-24') && v.includes('2027-03-23') && !v.includes('2027-12-11') && !v.includes('2027-01-01'));
  assert.deepStrictEqual(H.move(['2027-01-01'], 'Selangor', 'Selangor'), ['2027-01-01']); assert.deepStrictEqual(H.move('', '', 'Selangor'), H.dates('Selangor', 2027));
});
