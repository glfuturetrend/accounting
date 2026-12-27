'use strict';
const test = require('node:test');
const assert = require('node:assert');
const M = require('../msic.js');
const E = require('../einvoice.js');

test('MSIC list: 5 digits, in order, no code twice, every one has words that fit the form', () => {
  assert.ok(M.LIST.length > 1100);
  M.LIST.forEach(([c, n], i) => { assert.match(c, /^\d{5}$/); assert.ok(n && n === n.trim() && n.length <= 200, c); if (i) assert.ok(M.LIST[i - 1][0] < c, c); });
  assert.strictEqual(M.LIST[0].join(' '), '00000 NOT APPLICABLE');
  assert.strictEqual(M.name('43902'), 'Erection of non-self-manufactured steel elements');
  assert.strictEqual(M.name(' 46909 '), 'Wholesale of a variety of goods without any particular specialization n.e.c.');
  assert.match(M.name('16221'), /carpentry/); assert.match(M.name('47891'), /carpets/); assert.match(M.name('47892'), /books/);
  for (const x of ['', null, undefined, 'N/A', '99999', '4390', '439020', 'constructor']) assert.strictEqual(M.name(x), '');
});

test('MSIC: the description follows the code, a person’s own words stay', () => {
  const steel = 'Erection of non-self-manufactured steel elements';
  for (const d of ['', '  ', 'N/A', 'n.a.', 'NA', 'Nil', 'none', '-', null]) assert.deepStrictEqual(M.track('43902', d), { set: steel });
  // another code’s words are replaced, also without the last dot or in capitals
  assert.deepStrictEqual(M.track('43902', 'Other management consultancy activities n.e.c'), { set: steel });
  assert.deepStrictEqual(M.track('43902', 'NOT APPLICABLE'), { set: steel });
  assert.deepStrictEqual(M.track('43902', steel.toUpperCase()), {});
  assert.deepStrictEqual(M.track('43902', 'Our own steel works'), { note: 'own', name: steel });
  // words in any language are a person's own
  for (const d of ['铝板工程承包', 'Printing 印刷', 'அச்சு', 'طباعة']) assert.deepStrictEqual(M.track('43902', d), { note: 'own', name: steel });
  // 00000 = not applicable: it never offers to replace a good description
  assert.deepStrictEqual(M.track('00000', 'Our own steel works'), {}); assert.deepStrictEqual(M.track('00000', ''), { set: 'NOT APPLICABLE' });
  for (const c of ['99998', '43902 / 46632', '439021']) assert.deepStrictEqual(M.track(c, ''), { note: 'unknown' });
  for (const c of ['', '4390', 'N/A', 'abcde', null]) assert.deepStrictEqual(M.track(c, 'x'), {});
});

test('MSIC: find a code by its first digits or by everyday words', () => {
  const first = q => (M.find(q)[0] || [])[0], codes = q => M.find(q).map(x => x[0]);
  assert.deepStrictEqual(codes('4390'), ['43901', '43902', '43903', '43904', '43905', '43906']);
  const want = { 'hair salon': '96020', beauty: '96020', barber: '96020', 'Accounting firm': '69200', 'lorry transport': '49230', restaurant: '56101', tuition: '85491', 'mini market': '47113', 'Trading company': '46909', 'General Trading Sdn Bhd': '46909',
    clinic: '86201', 'dental clinic': '86203', pharmacy: '47721', 'coffee shop': '56302', kopitiam: '56302', 'cake shop': '47216', 'phone shop': '47413', 'furniture shop': '47591', 'pet shop': '47738', 'car wash': '45203', 'car workshop': '45201', 'car rental': '77101',
    'air-cond': '43225', plumbing: '43224', electrician: '43211', contractor: '41009', 'steel constructor': '43902', 'aluminium cladding contractor': '43909', 'building materials': '46633', 'building materials supplier': '46633', 'hardware shop': '47520', software: '62010',
    'IT services': '62099', 'e-commerce': '47912', 'online shop': '47912', event: '82301', photography: '74200', 'photo studio': '74200', 'travel agency': '79110', 'insurance agent': '66221', 'property agent': '68201', 'security guard': '80100', cleaning: '81210', printing: '18110', courier: '53200' };
  for (const q in want) assert.strictEqual(first(q), want[q], q);
  for (const k in M.ALSO) for (const c of M.ALSO[k].split(' ')) assert.ok(M.name(c), k + ' ' + c);
  // LHDN's own words always give their own code first (two codes share "Operation of terminal facilities")
  for (const [c, n] of M.LIST) if (c !== '00000' && c !== '52231') assert.strictEqual(first(n), c, n);
  for (const q of ['', ' ', '4', 'a', 'sdn bhd', 'the', 'zzzz', '(((', '99999', null, undefined]) assert.deepStrictEqual(M.find(q), []);
  assert.ok(!codes('not applicable').includes('00000')); assert.ok(M.find('manufacture').length === 6);
});

test('e-Invoice: a missing description comes from the code, an unknown code is pointed out', () => {
  const st = { tin: 'C1', reg: '202001012345', msic: '43902', addr: '1 Jalan A', city: 'KL', state: 'Selangor', phone: '0123456789' };
  const cu = { name: 'B', tin: 'C2', idno: '202001012346', addr: '2 Jalan B', city: 'KL', state: 'Selangor', phone: '0123456789' };
  const r = { no: 'I-1', date: '2026-12-01', cust: 'B', items: [{ desc: 'Work', qty: 1, price: 100 }] };
  const build = s => E.build(r, Object.assign({}, st, s), cu, 'ACO');
  const get = s => { const x = build(s), j = x.json || x.doc || x.invoice; return { x, i: (j.Invoice || j)[0].AccountingSupplierParty[0].Party[0].IndustryClassificationCode[0] }; };
  assert.deepStrictEqual(get({}).i, { _: '43902', name: 'Erection of non-self-manufactured steel elements' });
  assert.strictEqual(get({ bizdesc: 'N/A' }).i.name, 'Erection of non-self-manufactured steel elements');
  assert.strictEqual(get({ bizdesc: 'Our own words' }).i.name, 'Our own words');
  assert.strictEqual(get({ msic: '00000' }).i.name, 'NOT APPLICABLE');
  assert.ok(get({ msic: '99998' }).x.warnings.some(w => /99998 is not in LHDN/.test(w)));
  assert.ok(!get({}).x.warnings.some(w => /MSIC/.test(w)));
  // self-billed: the supplier is the seller, so its code is the one that counts
  const self = m => E.build(r, Object.assign({}, st, { msic: '99998' }), Object.assign({ msic: m }, cu), 'ACO', null, { kind: 'self', cls: '036' }).warnings.filter(w => /MSIC/.test(w));
  assert.deepStrictEqual(self('43902'), []); assert.strictEqual(self('99997').length, 1); assert.match(self('99997')[0], /Supplier “B” MSIC code 99997/);
});
