// Run with: npm test   (Node 18 or newer, no install needed)
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');

test('EPF, SOCSO and EIS for a local employee earning RM3,000', () => {
  const s = C.statutory(3000, 'Local', '2026-01');
  assert.equal(s.epfE, 330);   // 11%
  assert.equal(s.epfR, 390);   // 13% at RM5,000 and below
  assert.equal(s.socE, 14.75);
  assert.equal(s.socR, 51.65);
  assert.equal(s.eisE, 5.90);
  assert.equal(s.eisR, 5.90);
});

test('EPF employer rate drops to 12% above RM5,000', () => {
  const s = C.statutory(6000, 'Local', '2026-01');
  assert.equal(s.epfE, 660);
  assert.equal(s.epfR, 720);
});

test('foreign worker: 2% EPF each, employer-only SOCSO, no EIS', () => {
  const s = C.statutory(2000, 'Foreign', '2026-01');
  assert.equal(s.epfE, 40);
  assert.equal(s.epfR, 40);
  assert.equal(s.socE, 0);
  assert.equal(s.socR, C.r2(34.15 - 9.75));
  assert.equal(s.eisE, 0);
});

test('SOCSO LINDUNG 24 Jam starts June 2026 and can be opted out', () => {
  assert.equal(C.statutory(3000, 'Local', '2026-05').skE, 0);
  assert.equal(C.statutory(3000, 'Local', '2026-06').skE, 22.15);
  assert.equal(C.statutory(3000, 'Local', '2026-06', 'Opted out').skE, 0);
});

test('PCB: single, RM5,000 a month, January', () => {
  const r = C.pcb({ month: '2026-01', gross: 5000, epf: 550, status: 'Single' });
  assert.equal(r.P, 47000);
  assert.equal(r.pcb, 110);
});

test('PCB: spouse not working and two children lowers the deduction', () => {
  const r = C.pcb({ month: '2026-01', gross: 5000, epf: 550, status: 'Married — spouse not working', kids: 2 });
  assert.equal(r.P, 39000);
  assert.equal(r.pcb, 70);
});

test('PCB: nothing below the taxable threshold, and nothing under RM10', () => {
  assert.equal(C.pcb({ month: '2026-01', gross: 2500, epf: 275 }).pcb, 0);
  assert.equal(C.pcb({ month: '2026-01', gross: 3200, epf: 352 }).pcb, 0);
});

test('PCB: later months take earlier pay and PCB into account', () => {
  // Same pay every month: June's PCB should equal January's.
  const jan = C.pcb({ month: '2026-01', gross: 8000, epf: 880 }).pcb;
  const jun = C.pcb({ month: '2026-06', gross: 8000, epf: 880, prevGross: 40000, prevEpf: 4000, prevPcb: jan * 5 });
  assert.ok(Math.abs(jun.pcb - jan) < 1, `Jan ${jan} vs Jun ${jun.pcb}`);
});

test('PCB: non-resident pays a flat 30%', () => {
  assert.equal(C.pcb({ month: '2026-01', gross: 3000, resident: 'Non-resident' }).pcb, 900);
});

test('PCB: zakat paid this month comes off the deduction', () => {
  const r = C.pcb({ month: '2026-01', gross: 5000, epf: 550, zakat: 50 });
  assert.equal(r.pcb, 60);
});

test('company tax: SME rates from YA2023', () => {
  const t = C.taxTables(2026);
  assert.equal(C.bands(150000, t.CIT_SME).tot, 22500);
  assert.equal(C.bands(600000, t.CIT_SME).tot, 22500 + 76500);
  assert.equal(C.bands(700000, t.CIT_SME).tot, 22500 + 76500 + 24000);
});

test('company tax: older years keep their own rates', () => {
  const t = C.taxTables(2022);
  assert.equal(C.bands(100000, t.CIT_SME).tot, 17000);
});

test('personal tax: YA2023 onwards', () => {
  const t = C.taxTables(2025);
  assert.equal(C.bands(35000, t.PIT).tot, 600);
  assert.equal(C.bands(100000, t.PIT).tot, 9400);
});

test('document numbers use the document date, not the report filter', () => {
  const nos = ['INV-25-0120', 'INV-26-0007', 'INV-26-0003', 'PV-26-0050'];
  assert.equal(C.nextDocNo(nos, 'INV', '2026-02-01'), 'INV-26-0008');
  assert.equal(C.nextDocNo(nos, 'INV', '2025-12-31'), 'INV-25-0121');
  assert.equal(C.nextDocNo(nos, 'INV', '2027-01-02'), 'INV-27-0001');
});

test("a company's own invoice number style", () => {
  const st = C.docStyle('AB26-0054', '2026-12-27'), nx = (ex, d, s = st) => C.nextStyleNo(ex, s, d);
  assert.deepEqual(st, { p: 'AB{yy}-', w: 4, y: '26', n: 54 });
  assert.equal(nx([], '2026-12-27'), 'AB26-0054'); // nothing keyed in yet: starts where the user said
  assert.equal(nx(['AB26-0053', 'AB25-0072', 'ab26-0060.', 'INV-26-0099'], '2026-12-27'), 'AB26-0061');
  assert.equal(nx(['AB26-0053'], '2027-01-02'), 'AB27-0001'); // new year
  assert.equal(nx(['AB26-0053', 'AB27-0004'], '2027-03-02'), 'AB27-0005');
  assert.equal(nx(['AB25-0072'], '2025-11-02'), 'AB25-0073');
  const run = C.docStyle(' I-000032 ', '2026-12-27');
  assert.deepEqual(run, { p: 'I-', w: 6, y: '', n: 32 });
  assert.equal(nx(['I-000031', 'I-000019'], '2026-12-27', run), 'I-000032');
  assert.equal(nx(['I-000040', 'I-000041-2', 'I-0000412'], '2027-02-01', run), 'I-000041'); // odd and mistyped numbers do not count
  assert.equal(nx(['I-000034', 'I-000035R'], '2027-02-01', run), 'I-000036'); // a replaced invoice counts
  assert.equal(nx(['I-99', 'I-100'], '2026-01-01', { p: 'I-', w: 2, y: '', n: 1 }), 'I-101'); // past the last two-digit number
  const sm = C.docStyle('IV-2026-58', '2026-12-27'), upto = n => Array.from({ length: n }, (_, i) => 'IV-2026-' + (i + 1)); // no leading zeros
  assert.deepEqual(sm, { p: 'IV-{yyyy}-', w: 1, y: '26', n: 58 });
  assert.equal(nx(upto(57), '2026-12-27', sm), 'IV-2026-58'); assert.equal(nx(upto(150).filter(n => !/-9$|-99$/.test(n)), '2026-12-27', C.docStyle('IV-2026-1', '2026-12-27')), 'IV-2026-151');
  assert.equal(nx(upto(57), '2027-01-03', sm), 'IV-2027-1');
  for (const two of ['IV25/26-0054', 'S27-26-0054']) { const z = C.docStyle(two, '2026-12-27'); assert.equal(z.y, ''); assert.equal(nx([], '2027-01-03', z), two) } // which group is the year is not guessed
  assert.equal(nx(['I-100'], '2026-01-01', { p: 'I-', w: 2, y: '', n: 1 }), 'I-01');
  assert.deepEqual(C.docStyle('INV/2026/001', '2026-05-01'), { p: 'INV/{yyyy}/', w: 3, y: '26', n: 1 });
  assert.equal(nx(['INV/2026/009'], '2026-05-01', C.docStyle('INV/2026/001', '2026-05-01')), 'INV/2026/010');
  assert.deepEqual(C.docStyle('0054', '2026-05-01'), { p: '', w: 4, y: '', n: 54 });
  for (const bad of ['', 'IV26-', 'ABC', '0000', null]) assert.equal(C.docStyle(bad, '2026-05-01'), null);
});

test('period lock', () => {
  assert.equal(C.isLocked({ t: 'sale', date: '2025-12-31' }, '2025-12-31'), true);
  assert.equal(C.isLocked({ t: 'sale', date: '2026-01-01' }, '2025-12-31'), false);
  assert.equal(C.isLocked({ t: 'pay', month: '2025-12' }, '2025-12-31'), true);
  assert.equal(C.isLocked({ t: 'pay', month: '2025-12' }, '2025-12-15'), false);
  // a closed month covers its payroll whatever its length
  for (const d of ['2026-01-31', '2026-02-28', '2028-02-29', '2026-04-30', '2026-11-30', '2026-12-31']) {
    const m = d.slice(0, 7), day = d.slice(8);
    assert.equal(C.monthLast(m), d); assert.equal(C.monthLast(m + '-01'), d);
    for (const t of ['pay', 'stat']) { assert.equal(C.isLocked({ t, month: m }, d), true, t + d); assert.equal(C.isLocked({ t, month: m }, m + '-' + (day - 1)), false, t + d); }
  }
  assert.equal(C.monthLast('9999-99'), '9999-99-31'); assert.equal(C.recDate({ t: 'pay' }), '');
  assert.equal(C.isLocked({ t: 'cust', name: 'A' }, '2099-12-31'), false);
  assert.equal(C.isLocked({ t: 'sale', date: '2020-01-01' }, ''), false);
});

test('overtime counts for SOCSO and EIS but not EPF', () => {
  const s = C.statutory(3000, 'Local', '2026-12', '', { ot: 500 });
  assert.equal(s.epfE, 330);                     // EPF on RM3,000 only
  assert.equal(s.socE, C.r2(17.25 + 25.85));     // SOCSO band up to RM3,500, plus SKBBK on 3,500
  assert.equal(s.socR, 60.35);
  assert.equal(s.eisE, 6.90);                    // EIS on RM3,500
});

test('aged 60 and over: EPF employer 4% only, SOCSO injury only, no EIS', () => {
  const s = C.statutory(3000, 'Local', '2026-12', '', { senior: true });
  assert.deepEqual(s, { epfE: 0, epfR: 120, socE: 0, socR: C.r2(51.65 - 14.75), eisE: 0, eisR: 0, skE: 0 });
});

test('60+ rates start the month after the 60th birthday', () => {
  assert.equal(C.isSenior('1966-12-05', '2026-12'), false);
  assert.equal(C.isSenior('1966-12-05', '2027-01'), true);
  assert.equal(C.isSenior('1970-01-01', '2026-12'), false);
  assert.equal(C.nricDob('990728-04-5259', '2026-12-16'), '1999-07-28');
  assert.equal(C.nricDob('050101101234', '2026-12-16'), '2005-01-01');
  assert.equal(C.nricDob('660315 10 1234', '2026-12-16'), '1966-03-15');
  assert.equal(C.nricDob('991332-04-5259', '2026-12-16'), '');
  assert.equal(C.nricDob('A12345678', '2026-12-16'), '');
  assert.equal(C.nricDob('', '2026-12-16'), '');
  assert.equal(C.isSenior('', '2026-12'), false);
});

test('leave minimums by years of service', () => {
  assert.equal(C.serviceIdx(1.9), 0);
  assert.equal(C.serviceIdx(2), 1);
  assert.equal(C.serviceIdx(4.99), 1);
  assert.equal(C.serviceIdx(5), 2);
  assert.deepEqual(C.LEAVE_MIN.ml, [14, 18, 22]);
  assert.deepEqual(C.LEAVE_MIN.al, [8, 12, 16]);
});

test('leave days: Sundays and public holidays skipped, Saturday half only when allowed, maternity in calendar days', () => {
  // 2026-12-07 Mon … 2026-12-13 Sun
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Annual', '2026-12-08', false), 4);
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Annual', ['2026-12-08'], true), 4.5);
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Maternity', '', false), 7);
  assert.strictEqual(C.leaveDays('2026-12-13', '2026-12-07', 'Annual', '', false), 0);
});

test('leave balance: earned monthly from confirmation, legal minimum, approved leave only', () => {
  const st = { name: 'Ali', join: '2025-06-01', confirm: '2025-09-01', al: 6 };
  const lv = [{ staff: 'Ali', type: 'Annual', status: 'Approved', from: '2026-03-02', days: 2 },
    { staff: 'Ali', type: 'Annual', status: 'Pending', from: '2026-04-01', days: 3 },
    { staff: 'Ali', type: 'Medical', status: 'Approved', from: '2026-05-04', days: 1 },
    { staff: 'Bob', type: 'Annual', status: 'Approved', from: '2026-03-02', days: 9 }];
  const b = C.leaveBal(st, lv, 2026, '2026-07-01');
  assert.strictEqual(b.al, 8); assert.ok(b.raised);           // 6 typed, raised to the 8-day minimum
  assert.strictEqual(b.months, 6); assert.strictEqual(b.earned, 4); // 8 × 6/12
  assert.strictEqual(b.tA, 2); assert.strictEqual(b.aBal, 2);
  assert.strictEqual(b.mlE, 14); assert.strictEqual(b.mBal, 13);
});

test('leave scale: a blank or 0 own number follows the scale, a typed number wins', () => {
  const st = { name: 'W', join: '2025-02-01', confirm: '2025-02-01', tier: 'B' };
  for (const o of [{}, { al: '', ml: '' }, { al: 0, ml: 0 }, { al: null }]) {
    const b = C.leaveBal({ ...st, ...o }, [], 2026, '2026-12-26');
    assert.strictEqual(b.al, 14); assert.strictEqual(b.ml, 14); assert.ok(!b.raised); assert.strictEqual(b.earned, 12.5); // 14 × 11/12
  }
  assert.strictEqual(C.leaveBal({ ...st, tier: 'A', al: 0 }, [], 2026, '2026-12-26').al, 12);
  assert.strictEqual(C.leaveBal({ ...st, al: 10 }, [], 2026, '2026-12-26').al, 10);
  assert.strictEqual(C.leaveBal({ ...st, al: 6 }, [], 2026, '2026-12-26').al, 8); // never below the law
});

test('years of service for leave are counted by the calendar', () => {
  assert.strictEqual(C.tierIdx({ join: '2025-01-01' }, 2027), 1); assert.strictEqual(C.tierIdx({ join: '2025-01-02' }, 2027), 0);
  assert.strictEqual(C.tierIdx({ join: '2021-01-01' }, 2026), 2); assert.strictEqual(C.tierIdx({ join: '2021-01-02' }, 2026), 1);
  assert.strictEqual(C.tierIdx({ join: '2025-02-01' }, 2026), 0); assert.strictEqual(C.tierIdx({ join: '2027-05-01' }, 2026), 0);
  assert.strictEqual(C.tierIdx({ join: '2024-12-31' }, 2026, { svc: 'end' }), 1); assert.strictEqual(C.tierIdx({ join: '2025-01-01' }, 2026, { svc: 'end' }), 0);
});

test('annual leave only after confirmation: none without a confirmation date or while on probation', () => {
  const lv = [];
  const noConf = C.leaveBal({ name: 'Nazirah', join: '2026-03-01' }, lv, 2026, '2026-12-15');
  assert.strictEqual(noConf.earned, 0); assert.strictEqual(noConf.months, 0); assert.strictEqual(noConf.mlE, 14); // medical still from day one
  const prob = C.leaveBal({ name: 'N', join: '2026-03-01', confirm: '2027-01-01' }, lv, 2026, '2026-12-15');
  assert.strictEqual(prob.earned, 0);
  const conf = C.leaveBal({ name: 'N', join: '2026-03-01', confirm: '2026-09-01' }, lv, 2026, '2026-12-15');
  assert.strictEqual(conf.months, 3); assert.strictEqual(conf.earned, 3); // 12 × 3/12
});

test('annual leave carry forward per year', () => {
  const st = { name: 'A', join: '2024-01-01', confirm: '2024-04-01', cf: 3 };
  const lv = [{ staff: 'A', status: 'Approved', type: 'Annual', from: '2026-05-04', days: 8 }];
  // 2026 still uses the old single number
  const b26 = C.leaveBal(st, lv, 2026, '2027-01-05');
  assert.equal(b26.cf, 3);
  // 2027: unused 2026 leave (14 earned + 3 - 8 = 9) capped at 5
  assert.equal(C.leaveBal(st, lv, 2027, '2027-01-05').cf, 5);
  // more leave taken in 2026 -> smaller carry
  const lv2 = lv.concat([{ staff: 'A', status: 'Approved', type: 'Annual', from: '2026-09-01', days: 7.5 }]);
  assert.equal(C.leaveBal(st, lv2, 2027, '2027-01-05').cf, 1.5);
  // never negative
  const lv3 = lv2.concat([{ staff: 'A', status: 'Approved', type: 'Annual', from: '2026-11-02', days: 6 }]);
  assert.equal(C.leaveBal(st, lv3, 2027, '2027-01-05').cf, 0);
  // a typed number for the year wins
  assert.equal(C.leaveBal(Object.assign({}, st, { cfy: { 2027: 2 } }), lv, 2027, '2027-01-05').cf, 2);
  // joined in 2027 -> nothing to carry
  assert.equal(C.leaveBal({ name: 'B', join: '2027-01-02', confirm: '2027-01-02' }, [], 2027, '2027-01-05').cf, 0);
});

test('fullYear leave (FACADE): no wait for confirmation, pro-rated only in the joining year', () => {
  const lv = [{ staff: 'L', type: 'Annual', status: 'Approved', from: '2026-05-04', to: '2026-05-05', days: 2 }];
  const a = C.leaveBal({ name: 'L', join: '2026-04-01', fullYear: true }, lv, 2026, '2026-06-01');
  assert.equal(a.earned, 9); // 12 days x 9 months (April counts: started on the 1st)
  assert.equal(a.aBal, 7);
  assert.equal(C.leaveBal({ name: 'L', join: '2026-04-15', fullYear: true }, [], 2026, '2026-06-01').earned, 8); // 12 x 8/12
  assert.equal(C.leaveBal({ name: 'L', join: '2020-01-01', tier: 'B', fullYear: true }, [], 2026, '2026-02-01').earned, 20); // full year at once
  assert.equal(C.leaveBal({ name: 'L', join: '2027-01-01', fullYear: true }, [], 2026, '2026-06-01').earned, 0);
  assert.equal(C.leaveBal({ name: 'L', join: '2026-04-01' }, lv, 2026, '2026-06-01').earned, 0); // other companies: no confirmation date, nothing earned
});

test('bonus: EPF on salary + bonus (employer rate by salary), no SOCSO / EIS on bonus', () => {
  const a = C.statutory(5000, 'Local', '2026-12', null, {}), b = C.statutory(5000, 'Local', '2026-12', null, { bonus: 10000 });
  assert.equal(b.epfE, 1650); // 11% of 15,000
  assert.equal(b.epfR, 1950); // 13%: salary RM5,000 is not above RM5,000
  assert.equal(b.socE, a.socE); assert.equal(b.eisE, a.eisE); assert.equal(b.socR, a.socR); assert.equal(b.eisR, a.eisR);
  assert.equal(C.statutory(6000, 'Local', '2026-12', null, { bonus: 6000 }).epfR, 1440); // 12% of 12,000 band
});

test('bonus PCB: December bonus makes the year total equal the full-year tax', () => {
  const r = C.pcbBonus({ month: '2026-12', gross: 5000, epf: 550, bonus: 10000, bonusEpf: 1100, prevGross: 55000, prevEpf: 6050, prevPcb: 1210, status: 'Single', kids: 0 });
  assert.equal(r.normal, 110);
  assert.equal(r.onBonus, 950);
  assert.equal(r.pcb, 1060);
  // full year: 70,000 - EPF 4,000 (cap) - 9,000 relief = 57,000 -> 1,500 + 11% x 7,000 = 2,270
  assert.equal(1210 + r.pcb, 2270);
});

test('bonus PCB: no bonus gives the normal PCB; non-resident 30% on the bonus', () => {
  const o = { month: '2027-01', gross: 5000, epf: 550, status: 'Single', kids: 0 };
  assert.equal(C.pcbBonus(o).pcb, C.pcb(o).pcb);
  const nr = C.pcbBonus(Object.assign({}, o, { bonus: 2000, resident: 'Non-resident' }));
  assert.equal(nr.onBonus, 600);
  assert.equal(nr.pcb, r2(C.pcb(Object.assign({}, o, { resident: 'Non-resident' })).pcb + 600));
  const jan = C.pcbBonus(Object.assign({}, o, { bonus: 5000, bonusEpf: 550 }));
  assert.ok(jan.onBonus > 0 && jan.pcb === Math.round((jan.normal + jan.onBonus) * 100) / 100);
});
function r2(x) { return Math.round(x * 100) / 100; }

test('company leave policy: own scales, start from join date or full year, carry-forward cap, Saturdays', () => {
  const pol = { scales: { A: { al: [10, 15, 20], ml: [16, 18, 22] }, B: { al: [18, 20, 25], ml: [16, 18, 22] } }, start: 'join', cfMax: 3 };
  const st = { name: 'J', join: '2026-03-01', confirm: '2026-09-01' };
  const b = C.leaveBal(st, [], 2026, '2026-12-15', pol);
  assert.strictEqual(b.al, 10); assert.strictEqual(b.ml, 16);
  assert.strictEqual(b.months, 9); assert.strictEqual(b.earned, 7.5);       // 10 × 9/12 from the join date
  assert.ok(/^Earning from join date/.test(b.status));
  assert.strictEqual(C.leaveBal(Object.assign({ tier: 'B' }, st), [], 2026, '2026-12-15', pol).al, 18);
  assert.strictEqual(C.leaveBal({ name: 'L', join: '2026-01-01', al: 6 }, [], 2026, '2026-12-15', pol).al, 8); // never below the law
  const full = C.leaveBal({ name: 'F', join: '2020-01-01' }, [], 2026, '2026-02-01', { start: 'full' });
  assert.strictEqual(full.earned, 16); // over 5 years, scale A default, whole year at once
  const old = { name: 'O', join: '2024-01-01', confirm: '2024-04-01' };
  assert.strictEqual(C.leaveBal(old, [], 2027, '2027-01-05', pol).cf, 3);           // capped at the company's 3
  assert.strictEqual(C.leaveBal(old, [], 2027, '2027-01-05', { cfMax: 0 }).cf, 0);  // no carry forward
  assert.strictEqual(C.leaveBal(old, [], 2027, '2027-01-05').cf, 5);                // default stays 5
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Annual', '', 1), 6);
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Annual', '', 0.5), 5.5);
  assert.strictEqual(C.leaveDays('2026-12-07', '2026-12-13', 'Annual', '', 0), 5);
});

test('price by size: m2, kg and metre, one piece rounded to the sen', () => {
  const m2 = { m: 'm2', l: 1133, w: 1416, u: 'mm', r: 110 };
  assert.ok(Math.abs(C.sizeOne(m2) - 1.604328) < 1e-9);
  assert.strictEqual(C.sizePrice(m2), 176.48);                                  // 1.604328 × 110 = 176.476
  assert.strictEqual(C.sizePrice(Object.assign({}, m2, { l: 1.133, w: 1.416, u: 'm' })), 176.48);
  assert.strictEqual(C.sizePrice({ m: 'm2', l: 4, w: 8, u: 'ft', r: 10 }), 29.73); // 2.97290 m²
  const kg = { m: 'kg', l: 2440, w: 1220, u: 'mm', t: 3, d: 7.85, r: 5 };
  assert.ok(Math.abs(C.sizeOne(kg) - 70.10364) < 1e-9);                          // 3 mm mild steel, 4 × 8 sheet
  assert.strictEqual(C.sizePrice(kg), 350.52);
  assert.strictEqual(C.sizePrice({ m: 'm', l: 2700, u: 'mm', r: 20 }), 54);
  // something missing: no size, no price
  assert.strictEqual(C.sizeOne({ m: 'm2', l: 1000, u: 'mm', r: 5 }), null);
  assert.strictEqual(C.sizeOne(Object.assign({}, kg, { t: 0 })), null);
  assert.strictEqual(C.sizePrice(Object.assign({}, m2, { r: 0 })), null);
  assert.strictEqual(C.sizeOne(null), null);
});

test('price by size: the size goes into the description once, and comes off again for editing', () => {
  const m2 = { m: 'm2', l: 1133, w: 1416, u: 'mm', r: 110 }, kg = { m: 'kg', l: 2440, w: 1220, u: 'mm', t: 3, d: 7.85, r: 5 };
  assert.strictEqual(C.sizeDesc('Panel A', m2), 'Panel A 1133 × 1416 mm');
  assert.strictEqual(C.sizeBase('Panel A 1133 × 1416 mm', m2), 'Panel A');
  assert.strictEqual(C.sizeDesc('', m2), '1133 × 1416 mm');
  assert.strictEqual(C.sizeBase('1133 × 1416 mm', m2), '');
  assert.strictEqual(C.sizeDesc('PANEL 1133MM X 1416MM', m2), 'PANEL 1133MM X 1416MM');   // already typed
  assert.strictEqual(C.sizeDesc('PANEL 1416 x 1133', m2), 'PANEL 1416 x 1133');
  assert.strictEqual(C.sizeDesc('Panel 21133 x 1416', m2), 'Panel 21133 x 1416 1133 × 1416 mm');
  assert.strictEqual(C.sizeDesc('GI sheet', kg), 'GI sheet 3 × 2440 × 1220 mm');
  assert.strictEqual(C.sizeDesc('GI 2440 x 1220', kg), 'GI 2440 x 1220 3 mm thick');
  assert.strictEqual(C.sizeBase('GI 2440 x 1220 3 mm thick', kg), 'GI 2440 x 1220');
  assert.strictEqual(C.sizeDesc('GI 3mm x 2440 x 1220', kg), 'GI 3mm x 2440 x 1220');
  assert.strictEqual(C.sizeText({ m: 'kg', l: 2.44, w: 1.22, u: 'm', t: 3, d: 7.85 }), '3 mm × 2.44 × 1.22 m');
  for (const z of [m2, kg]) for (const d of ['', 'A', 'Panel (x)', '3 × 2440 × 1220 mm']) { const f = C.sizeDesc(d, z); assert.strictEqual(C.sizeDesc(C.sizeBase(f, z), z), f) }
});

test('price by size: the working shown on the PDF leaves out the rate when the price was typed by hand', () => {
  const z = { m: 'm2', l: 1133, w: 1416, u: 'mm', r: 110 };
  assert.strictEqual(C.sizeNote(z, 176.48), '1.6043 m² × 110.00 per m²');
  assert.strictEqual(C.sizeNote(z, 170), '1.6043 m² each');
  assert.strictEqual(C.sizeNote({ m: 'm', l: 2700, u: 'mm', r: 20 }, 54), '2.7 m × 20.00 per metre');
  assert.strictEqual(C.sizeNote({ m: 'm2', l: 0, w: 5 }, 1), '');
});

test('price by size: reads the size out of a description', () => {
  assert.deepStrictEqual(C.sizeRead('PANEL 1133MM X 1416MM'), { l: 1133, w: 1416, u: 'mm' });
  assert.deepStrictEqual(C.sizeRead('1.200 X 1.442 L1'), { l: 1.2, w: 1.442, u: 'm' });
  assert.deepStrictEqual(C.sizeRead('ACP 4mm x 1220 x 2440mm'), { t: 4, l: 1220, w: 2440, u: 'mm' });
  assert.deepStrictEqual(C.sizeRead('FS200 X 2700'), { m: 'm', l: 2700, u: 'mm' });
  for (const d of ['Drawing 2 x 4 pcs', '12.7MM X 12.7MM X 1.0MM X 6.1M ANGLE', 'Panel 1200', '3x M8 bolt', '']) assert.strictEqual(C.sizeRead(d), null, d);
});

test('price by size: the rate that gives a typed price, and how a rate is shown', () => {
  const z = { m: 'm2', l: 1133, w: 1416, u: 'mm' };
  assert.strictEqual(C.sizeRate(z, 176.48), 110);
  assert.strictEqual(C.sizeRate(z, 0), 0);
  for (const p of [170, 0.99, 1234.56, 99.95]) assert.strictEqual(C.sizePrice(Object.assign({ }, z, { r: C.sizeRate(z, p) })), p);
  assert.strictEqual(C.szRate(110), '110.00'); assert.strictEqual(C.szRate(44.4), '44.40'); assert.strictEqual(C.szRate(105.9634), '105.9634');
  assert.strictEqual(C.sizeNote(Object.assign({ r: 105.963 }, z), 170), '1.6043 m² × 105.963 per m²');
});

test('hire purchase: flat rate instalment and the interest split', () => {
  const A = C.loanIns(437850, 48, 3.5, true);
  assert.equal(A, 10398.94);                    // (437,850 + 61,299) / 48, to the nearest sen
  const p = C.loanPlan(437850, 48, A), s = k => C.r2(p.rows.reduce((t, x) => t + x[k], 0));
  assert.equal(p.rows.length, 48);
  assert.equal(s('prin'), 437850);
  assert.equal(p.rows[47].bal, 0);
  assert.equal(p.total, C.r2(A * 48));
  assert.equal(s('int'), C.r2(A * 48 - 437850));
  assert.ok(Math.abs(p.flat - 3.5) < 0.01);
  assert.ok(p.eir > 6 && p.eir < 7);            // about 6.6% on the reducing balance
  for (let i = 1; i < 48; i++) assert.ok(p.rows[i].int <= p.rows[i - 1].int);
});

test('term loan: reducing balance instalment', () => {
  const A = C.loanIns(100000, 12, 12, false);
  assert.equal(A, 8884.88);                     // standard annuity: 1% a month, 12 months
  const p = C.loanPlan(100000, 12, A);
  assert.equal(p.rows[0].int, 1000);
  assert.ok(Math.abs(p.eir - 12) < 0.01);
  assert.equal(C.r2(p.rows.reduce((t, x) => t + x.prin, 0)), 100000);
});

test('instalments without interest, and wrong input', () => {
  const p = C.loanPlan(1000, 3, 333.33);
  assert.deepEqual(p.rows.map(x => x.ins), [333.33, 333.33, 333.34]);
  assert.equal(p.int, 0);
  assert.equal(C.loanPlan(0, 48, 100).rows.length, 0);
  assert.equal(C.loanIns(1000, 0, 5, true), 0);
  assert.equal(C.loanIns(1200, 12, 0, false), 100);
});

test('EPF above RM20,000: exact percentage, rounded up to the next ringgit', () => {
  assert.equal(C.statutory(8000, 'Local', '2026-01', null, { bonus: 12450 }).epfE, 2250); // 11% of 20,450 = 2,249.50
  assert.equal(C.statutory(8000, 'Local', '2026-01', null, { bonus: 12450 }).epfR, 2454); // 12%
  assert.equal(C.statutory(20000, 'Local', '2026-01').epfE, 2200);
  assert.equal(C.statutory(19950, 'Local', '2026-01').epfE, 2200); // still in RM100 steps
});

test('employer EPF rate chosen by the company: used only when higher than the law', () => {
  assert.equal(C.statutory(8000, 'Local', '2026-02', null, { erR: 13 }).epfR, 1040);
  assert.equal(C.statutory(8000, 'Local', '2026-02', null, { erR: 5 }).epfR, 960);
  assert.equal(C.statutory(8000, 'Local', '2026-02', null, { erR: 13 }).epfE, 880);
  assert.equal(C.statutory(8000, 'Local', '2026-01', null, { erR: 13, bonus: 12450 }).epfR, 2659);
});

test('month lock: money that moved in the closed month on a later invoice, bill or payslip', () => {
  const lk = '2026-02-28', P = (d, a) => ({ d, a, m: 'Bank transfer' });
  assert.deepEqual(C.lockedPays({ t: 'sale', date: '2026-05-24', pays: [P('2026-02-10', 188), P('2026-06-01', 50)] }, lk), [P('2026-02-10', 188)]);
  assert.deepEqual(C.lockedPays({ t: 'pur', date: '2026-05-24', pays: [{ a: 5 }] }, lk), []); // no date: counts on the bill date
  assert.deepEqual(C.lockedPays({ t: 'pay', month: '2026-03', paidDate: '2026-02-27', paidMethod: 'Cash', pays: [{ k: 'ot', d: '2026-03-15' }] }, lk), [{ d: '2026-02-27', m: 'Cash' }]);
  assert.deepEqual(C.lockedPays({ t: 'pay', month: '2026-03', paidDate: '2026-03-31' }, lk), []);
  // the bank rebate of a payment is locked with it
  assert.deepEqual(C.lockedPays({ t: 'pur', date: '2026-05-24', pays: [{ d: '2026-02-10', a: 188, rb: 2, rbd: '2026-03-01', r: 'x' }] }, lk), [{ d: '2026-02-10', a: 188, rb: 2, rbd: '2026-03-01' }]);
  assert.deepEqual(C.lockedPays({ t: 'exp', date: '2026-03-01' }, lk), []);
  assert.deepEqual(C.lockedPays({ t: 'claim', date: '2026-03-03', status: 'Approved', amt: 80, paidDate: '2026-02-20', paidMethod: 'Bank transfer' }, lk), [{ k: 'Approved', d: '2026-02-20', a: 80, m: 'Bank transfer' }]);
  // a number, a note or empty text on the payment does not count as a change
  assert.deepEqual(C.lockedPays({ t: 'pur', date: '2026-05-24', pays: [{ no: 'PV-1', r: 'x', bk: '', m: 'Cash', a: 5, d: '2026-02-01' }] }, lk), [{ d: '2026-02-01', a: 5, m: 'Cash' }]);
  assert.deepEqual(C.lockedPays({ t: 'sale', date: '2026-05-24', pays: [P('2026-02-10', 188)] }, ''), []);
  assert.deepEqual(C.lockedPays(null, lk), []);
});

test('month lock: an EPF or SOCSO payment goes by the day it is paid, not the payroll month', () => {
  assert.equal(C.isLocked({ t: 'stat', month: '2026-11', date: '2026-12-10' }, '2026-11-30'), false);
  assert.equal(C.isLocked({ t: 'stat', month: '2026-11', date: '2026-11-30' }, '2026-11-30'), true);
  assert.equal(C.isLocked({ t: 'stat', month: '2026-12', date: '2026-11-28' }, '2026-11-30'), true); // paid early: it left the bank in the closed month
  assert.equal(C.isLocked({ t: 'pay', month: '2026-11', date: '2026-12-10' }, '2026-11-30'), true);
});

test('tax tables for YA 2027 (Budget 2027)', () => {
  const t = C.taxTables(2027), o = C.taxTables(2026);
  assert.equal(C.bands(100000, t.PIT).tot, 9100);
  assert.equal(C.bands(1000000, t.PIT).tot, 247600); // PwC and KPMG tables
  assert.equal(C.bands(2000000, t.PIT).tot, 547600);
  assert.equal(C.bands(2000000, o.PIT).tot, 528400);
  assert.equal(C.bands(600000, t.CIT_SME).tot, 21000 + 72000);
  assert.equal(C.taxTables(2030), t);
});

test('PCB: 2027 salaries use the relief of 12,000 and the new rates, 2026 salaries do not', () => {
  assert.equal(C.pcb({ month: '2027-01', gross: 5000, epf: 550 }).pcb, 95);
  assert.equal(C.pcb({ month: '2026-01', gross: 5000, epf: 550 }).pcb, 110);
  for (const y of [2026, 2027]) for (const P of [6000, 20000, 34999, 42000, 69000, 99999, 120000, 149999, 200000, 399999, 500000, 900000, 1500000, 3000000]) {
    const r = C.pcb({ month: y + '-01', gross: (P + (y >= 2027 ? 12000 : 9000)) / 12, epf: 0 });
    const want = C.bands(P, C.taxTables(y).PIT).tot - (P <= 35000 ? 400 : 0);
    assert.ok(Math.abs((r.P - r.M) * r.R + r.B - want) < 0.2, y + ' ' + P);
  }
  // the bonus of a year is worked out with the same rules
  const o = { month: '2027-12', gross: 10000, epf: 1100, prevGross: 110000, prevEpf: 12100, prevPcb: 0, bonus: 10000, bonusEpf: 1100 };
  const tax = C.bands(130000 - 4000 - 12000, C.taxTables(2027).PIT).tot;
  assert.ok(Math.abs(C.pcbBonus(o).pcb - tax) < 0.2);
});

const REL = (ya, v, inc) => { const r = C.reliefs(ya, v, inc); r.k = Object.fromEntries(r.rows.map(x => [x.k, x.a])); return r; };
test('tax reliefs: limits of each year', () => {
  const max = ya => Object.fromEntries(C.reliefList(ya).map(o => [o.k, o.max]));
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).self), [9000, 9000, 9000, 12000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).dis), [6000, 7000, 7000, 7000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).dsp), [5000, 6000, 6000, 6000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).c4), [6000, 8000, 8000, 8000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).ld), [4000, 6000, 10000, 10000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).emi), [3000, 4000, 4000, 4000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).tour), [undefined, undefined, 1000, 1000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).loan7), [undefined, 7000, 7000, 7000]);
  assert.deepEqual([2024, 2025, 2026, 2027].map(y => max(y).post), [undefined, undefined, undefined, 3000]);
  assert.deepEqual(C.reliefList(2020).map(o => o.k), C.reliefList(2024).map(o => o.k));
  assert.deepEqual(C.reliefList(2031), C.reliefList(2027));
  for (const y of [2024, 2025, 2026, 2027]) { const l = C.reliefList(y); assert.equal(new Set(l.map(o => o.k)).size, l.length); assert.ok(l.every(o => C.RELIEF_GROUPS[o.g] && o.t)); }
  // grandparents count from 2025; hobby courses are a lifestyle relief until 2026
  const txt = (ya, k) => { const o = C.reliefList(ya).find(x => x.k === k); return o.t + ' ' + o.h; };
  assert.deepEqual([2024, 2025].map(y => /grandparents/.test(txt(y, 'par') + txt(y, 'parc'))), [false, true]);
  assert.deepEqual([2026, 2027].map(y => /hobby/i.test(txt(y, 'life'))), [true, false]);
});

test('tax reliefs: nothing filled in gives the individual relief only', () => {
  assert.equal(REL(2026, {}, 50000).total, 9000);
  assert.equal(REL(2026, undefined, 0).total, 9000);
});

test('tax reliefs: each amount and each shared limit is capped', () => {
  const r = REL(2026, { life: 9000, sport: 400, par: 7900, parc: 5000, med: 9500, vac: 2000, ld: 9000, edu: 6500, up: 2000, epf: 5000, li: 5000, soc: 999, ev: -50 }, 90000);
  assert.deepEqual([r.k.life, r.k.sport, r.k.par, r.k.parc, r.k.med, r.k.vac, r.k.ld, r.k.edu, r.k.up, r.k.epf, r.k.li, r.k.soc, r.k.ev], [2500, 400, 7900, 100, 9500, 500, 0, 6500, 500, 4000, 3000, 350, 0]);
  assert.equal(r.total, 9000 + 2500 + 400 + 8000 + 10000 + 7000 + 7000 + 350);
  // breastfeeding equipment is on its own until 2026, inside the medical limit from 2027
  assert.equal(REL(2026, { med: 10000, bf: 1000 }).total - 9000, 11000);
  assert.equal(REL(2027, { med: 10000, bf: 1000 }).total - 12000, 10000);
  // 2027: skills courses 3,000 and hobby courses / tuition 2,000, together with the study fees at most 7,000
  assert.equal(REL(2027, { up: 5000 }).total, 15000);
  assert.equal(REL(2027, { up: 5000, tui: 5000 }).total, 17000);
  assert.equal(REL(2027, { edu: 4000, up: 3000, tui: 2000 }).total, 19000);
  assert.equal(REL(2026, { up: 5000, tui: 5000 }).total, 11000);
});

test('tax reliefs: family', () => {
  assert.equal(REL(2026, { sp: true, dsp: true }).total, 9000 + 4000 + 6000);
  assert.equal(REL(2026, { dsp: true }).total, 9000); // needs the husband / wife relief
  assert.equal(REL(2026, { sp: true, alim: 3000 }).total, 13000); // one limit
  assert.equal(REL(2026, { alim: 3000 }).total, 12000);
  assert.equal(REL(2026, { c1: 2, c2: 1, c3: 0.5 }).total, 9000 + 4000 + 2000 + 4000);
  assert.equal(REL(2026, { c4: 1, c5: 3 }).total, 9000 + 8000 + 8000); // not more students than disabled children
  assert.equal(REL(2024, { c4: 1, c5: 1 }).total, 9000 + 6000 + 8000);
});

test('tax reliefs: only one first home counts', () => {
  assert.equal(REL(2026, { loan7: 6000, loan5: 9000 }).total, 15000);
  assert.equal(REL(2026, { loan7: 1000, loan5: 9000 }).total, 14000);
  assert.equal(REL(2026, { loan7: 5000, loan5: 5000 }).total, 14000);
});

test('personal tax: donations, rebates and zakat', () => {
  let R = C.reliefs(2026, { don: 20000 }, 80000), t = C.personalTax(2026, 80000, R);
  assert.equal(t.don, 8000); assert.equal(t.ci, 63000); assert.equal(R.total, 9000);
  // a gift to the Government counts in full, only approved bodies have the 10% limit
  assert.equal(C.personalTax(2026, 40000, C.reliefs(2026, { don: 10000, gov: 10000 }, 40000)).don, 14000);
  assert.equal(C.personalTax(2026, 5000, C.reliefs(2026, { gov: 9000 }, 5000)).ci, 0);
  t = C.personalTax(2026, 40000, C.reliefs(2026, {}, 40000)); // 31,000: 150 + 330 − 400
  assert.equal(t.tax, 80); assert.equal(t.rebate, 400);
  t = C.personalTax(2026, 44000, C.reliefs(2026, { sp: true }, 44000)); // 31,000 with a husband / wife without income
  assert.equal(t.rebate, 480); assert.equal(t.tax, 0);
  t = C.personalTax(2026, 80000, C.reliefs(2026, { zak: 99999 }, 80000));
  assert.equal(t.tax, 0); assert.equal(t.zak, t.b.tot); // never paid back
  t = C.personalTax(2026, 80000, C.reliefs(2026, { zak: 100 }, 80000));
  assert.equal(t.tax, 3790); // 71,000: 3,700 + 190, less 100
  assert.equal(C.personalTax(2026, -500, C.reliefs(2026, { don: 50 }, -500)).tax, 0);
});

// ---------- named pay items (Dec 2026) ----------
test('pay items: every type is complete and used once', () => {
  const K = C.PAY_ITEMS.map(x => x.k); assert.equal(new Set(K).size, K.length);
  C.PAY_ITEMS.forEach(x => { assert.ok(x.n && x.sec && ['add', 'cut', 'nc', 'ded'].includes(x.g), x.k); if (x.g === 'ded') assert.ok(x.to, x.k); else assert.ok(['n', 'b', ''].includes(x.p), x.k); });
});
test('pay items: EPF, SOCSO and PCB wages follow the ticks', () => {
  const it = (k, a) => { const t = C.payItem(k); return { k, n: t.n, a, e: t.e, s: t.s, h: t.h, p: t.p }; };
  const o = C.payItems([it('TRAV', 300), it('ALLOW', 200), it('SVC', 50), it('COM1', 1000), it('LATE', 80), it('BIK', 400)], [{ k: 'CP38', a: 100 }, { k: 'PTPTN', a: 150 }, { k: 'DCO', n: 'Canteen', a: 20 }]);
  assert.equal(o.t, 1470); // cash: 300 + 200 + 50 + 1000 - 80
  assert.equal(o.e, 1120); assert.equal(o.eb, 1000); // allowance + commission - late; travel and service charge have no EPF
  assert.equal(o.s, 1170); assert.equal(o.pn, 570); assert.equal(o.pb, 1000); // benefit in kind counts for PCB only
  assert.equal(o.nc, 400); assert.equal(o.cut, 80); assert.equal(o.d, 270); assert.equal(o.kept, 20); assert.deepEqual(o.to, { cp38: 100, ptptn: 150 });
});
test('pay items: nothing on the payslip gives nothing', () => { const o = C.payItems(); assert.equal(o.t + o.e + o.s + o.pn + o.pb + o.d, 0); });
test('joining or leaving in the month: calendar days', () => {
  assert.deepEqual(C.partMonth('2027-01', '2027-01-12', ''), { d: 20, n: 31, f: 12, t: 31 });
  assert.deepEqual(C.partMonth('2027-02', '', '2027-02-10'), { d: 10, n: 28, f: 1, t: 10 });
  assert.equal(C.partMonth('2027-01', '2027-01-01', ''), null); assert.equal(C.partMonth('2027-01', '2020-05-05', '2027-01-31'), null); assert.equal(C.partMonth('2027-01', '2020-05-05', '2028-01-15'), null);
});
test('foreign worker, new payslips: EPF on the actual wage, SOCSO with invalidity and LINDUNG 24 Jam, no EIS', () => {
  const s = C.statutory(1741, 'Foreign', '2027-01', 'Opted out', { v: 1 }); assert.equal(s.epfE, 35); assert.equal(s.epfR, 35); assert.equal(s.eisE, 0);
  const t = C.statutory(1700, 'Foreign', '2026-12', '', { v: 1 }); assert.equal(t.socR, 28.85); assert.equal(t.skE, 12.35); assert.equal(t.socE, 20.6);
  const old = C.statutory(1700, 'Foreign', '2026-12'); assert.equal(old.socE, 0); assert.equal(old.socR, 20.6); // payslips made before stay as they were
  assert.equal(C.statutory(1700, 'Foreign', '2026-12', '', { v: 1, senior: true }).socE, 0);
});
test('permanent resident aged 60+: EPF 5.5% and 6.5% / 6%', () => {
  const s = C.statutory(3000, 'Permanent resident', '2027-01', '', { v: 1, senior: true }); assert.equal(s.epfE, 165); assert.equal(s.epfR, 195); assert.equal(s.eisE, 0);
  assert.equal(C.statutory(6000, 'Permanent resident', '2027-01', '', { v: 1, senior: true }).epfR, 360);
  assert.deepEqual(C.statutory(3000, 'Permanent resident', '2027-01', '', { v: 1 }), C.statutory(3000, 'Local', '2027-01', '', { v: 1 }));
});
test('PCB: zakat above the PCB of the month lowers the PCB of the bonus; RM 10 rule looks at PCB before zakat', () => {
  const b = { month: '2027-01', gross: 4195, epf: 462, status: 'Single', kids: 0 }, a = C.pcb(b); assert.ok(a.pcb >= 10);
  assert.equal(C.pcb({ ...b, zakat: 8 }).pcb, Math.round((a.pcb - 8) * 100) / 100); assert.ok(C.pcb({ ...b, zakat: 8 }).pcb > 0);
  const n = C.pcbBonus({ ...b, bonus: 3000, bonusEpf: 330 }), z = C.pcbBonus({ ...b, bonus: 3000, bonusEpf: 330, zakat: a.pcb + 5 });
  assert.equal(z.normal, 0); assert.ok(Math.abs(z.pcb - (n.onBonus - 5)) < 0.06); // within LHDN's 5 sen rounding
});
test('PCB: reliefs of Form TP1 lower it', () => { const b = { month: '2027-01', gross: 8000, epf: 880, status: 'Single', kids: 0 }; assert.ok(C.pcb({ ...b, relief: 7000 }).pcb < C.pcb(b).pcb); });
test('staff may pay a higher EPF rate, never a lower one', () => { assert.equal(C.statutory(3000, 'Local', '2027-01', '', { eeR: 15 }).epfE, 450); assert.equal(C.statutory(3000, 'Local', '2027-01', '', { eeR: 5 }).epfE, 330); });
