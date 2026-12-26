const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../einvoice.js');

const st = { tin: 'C1234567890', reg: '202001012345', msic: '46510', bizdesc: 'Wholesale', addr: '1 Jalan Satu', city: 'Kuala Lumpur', state: 'Wilayah Persekutuan Kuala Lumpur', phone: '010-356 8678', email: 'a@b.my', sstno: 'W10-1234-56789012' };
const cu = { name: 'ABC SDN BHD', tin: 'C9999999999', idtype: 'BRN', idno: '201901000001', addr: '2 Jalan Dua', city: 'Shah Alam', state: 'Selangor', phone: '0123456789' };
const sale = { no: 'INV-26-0001', date: '2026-03-01', cust: 'ABC SDN BHD', tax: 8, items: [{ desc: 'Panel', qty: 2, price: 100 }, { desc: 'Install', qty: 1, price: 50.5 }] };

test('a complete invoice has no errors and correct totals', () => {
  const x = E.build(sale, st, cu, 'SELLER SDN BHD', { tot: 270.54 });
  assert.deepEqual(x.errors, []);
  assert.deepEqual(x.totals, { sub: 250.5, tax: 20.04, tot: 270.54 });
  const inv = x.doc.Invoice[0];
  assert.equal(inv.ID[0]._, 'INV-26-0001');
  assert.equal(inv.InvoiceLine.length, 2);
  assert.equal(inv.TaxTotal[0].TaxSubtotal[0].TaxCategory[0].ID[0]._, '02'); // 8% is service tax
  assert.equal(inv.AccountingCustomerParty[0].Party[0].PostalAddress[0].CountrySubentityCode[0]._, '10');
  assert.equal(inv.AccountingSupplierParty[0].Party[0].Contact[0].Telephone[0]._, '+60103568678');
});

test('missing company details are listed as errors', () => {
  const x = E.build(sale, {}, cu, 'SELLER', null);
  assert.ok(x.errors.some(e => /TIN/.test(e)));
  assert.ok(x.errors.some(e => /MSIC/.test(e)));
  assert.ok(x.errors.some(e => /SST no/.test(e)));
});

test('a customer with no TIN gets the general public TIN, with a warning', () => {
  const x = E.build(Object.assign({}, sale, { tax: 0 }), st, { name: 'Walk-in' }, 'SELLER', null);
  const ids = x.doc.Invoice[0].AccountingCustomerParty[0].Party[0].PartyIdentification;
  assert.equal(ids[0].ID[0]._, E.GENERAL_TIN);
  assert.ok(x.warnings.length > 0);
  assert.equal(x.doc.Invoice[0].TaxTotal[0].TaxSubtotal[0].TaxCategory[0].ID[0]._, '06');
});

test('tax type and state codes', () => {
  assert.equal(E.taxType(10), '01');
  assert.equal(E.taxType(6), '02');
  assert.equal(E.taxType(0), '06');
  assert.equal(E.stateCode('Pulau Pinang'), '07');
  assert.equal(E.stateCode('14'), '14');
});

test('buyer country and tourism tax no. come from the customer', () => {
  const E = require('../einvoice.js');
  assert.equal(E.countryCode('Singapore'), 'SGP');
  assert.equal(E.countryCode(''), 'MYS');
  assert.equal(E.countryCode('SGP'), 'SGP');
});

test('consolidated e-Invoice goes to the general public with class 004', () => {
  const r = { no: 'CON-202611', date: '2026-11-30', tax: 0, items: [{ desc: 'INV-1', qty: 1, price: 100 }, { desc: 'INV-2', qty: 1, price: 50 }] };
  const x = E.build(r, st, {}, 'ACME SDN BHD', null, { kind: 'cons' });
  const inv = x.doc.Invoice[0], buyer = inv.AccountingCustomerParty[0].Party[0];
  assert.deepEqual(x.errors, []);
  assert.equal(buyer.PartyIdentification[0].ID[0]._, 'EI00000000010');
  assert.equal(buyer.PartyLegalEntity[0].RegistrationName[0]._, 'General Public');
  assert.equal(inv.InvoiceLine[0].Item[0].CommodityClassification[0].ItemClassificationCode[0]._, '004');
  assert.equal(inv.LegalMonetaryTotal[0].PayableAmount[0]._, 150);
  assert.equal(x.warnings.length, 0);
});

test('self-billed e-Invoice: type 11, the supplier is the seller and the company the buyer', () => {
  const r = { no: E.selfNo({ no: 'PB-7' }), date: '2026-11-30', tax: 0, items: [{ desc: 'Aluminium coil', qty: 2, price: 500 }] };
  const sup = { name: 'Guangzhou Metal Co', country: 'China', addr: '1 Road', city: 'Guangzhou' };
  const x = E.build(r, st, sup, 'ACME SDN BHD', null, { kind: 'self', cls: '034' });
  const inv = x.doc.Invoice[0], seller = inv.AccountingSupplierParty[0].Party[0], buyer = inv.AccountingCustomerParty[0].Party[0];
  assert.deepEqual(x.errors, []);
  assert.equal(inv.ID[0]._, 'SB-PB-7');
  assert.equal(inv.InvoiceTypeCode[0]._, '11');
  assert.equal(seller.PartyIdentification[0].ID[0]._, 'EI00000000030');
  assert.equal(seller.PostalAddress[0].Country[0].IdentificationCode[0]._, 'CHN');
  assert.equal(buyer.PartyIdentification[0].ID[0]._, st.tin);
  assert.equal(inv.InvoiceLine[0].Item[0].CommodityClassification[0].ItemClassificationCode[0]._, '034');
  // a local seller needs their own TIN
  const y = E.build(r, st, { name: 'Ali Agent', addr: 'x', city: 'KL', state: 'Selangor' }, 'ACME', null, { kind: 'self', cls: '037' });
  assert.ok(y.errors.some(e => /TIN/.test(e)));
});

test('foreign-currency invoice: USD amounts, rate, tax also in MYR', () => {
  const E = require('../einvoice.js');
  const st = { tin: 'C1', reg: '2020', msic: '46634', addr: '1 Jalan A', city: 'KL', state: 'Selangor', phone: '0123456789', sstno: 'W10-1', einvCls: '022' };
  const r = { no: 'INV-9', date: '2026-12-01', cust: 'US Co', tax: 8, fc: 'USD', fr: 4.4, items: [{ desc: 'Panels', qty: 2, fp: 100, price: 440 }] };
  const out = E.build(r, st, { name: 'US Co', tin: 'EI00000000020', idno: 'NA', idtype: 'BRN', addr: '1 Main St', city: 'Austin', country: 'USA' }, 'ME SDN BHD');
  const inv = out.doc.Invoice[0];
  assert.equal(inv.DocumentCurrencyCode[0]._, 'USD');
  assert.equal(inv.TaxCurrencyCode[0]._, 'MYR');
  assert.equal(inv.TaxExchangeRate[0].CalculationRate[0]._, 4.4);
  assert.equal(inv.LegalMonetaryTotal[0].PayableAmount[0]._, 216);
  assert.equal(inv.LegalMonetaryTotal[0].PayableAmount[0].currencyID, 'USD');
  assert.equal(inv.InvoiceLine[0].Price[0].PriceAmount[0]._, 100);
  assert.equal(inv.TaxTotal.length, 2);
  assert.equal(inv.TaxTotal[1].TaxAmount[0]._, 70.4);
  assert.equal(inv.TaxTotal[1].TaxAmount[0].currencyID, 'MYR');
  // a ringgit invoice afterwards is unaffected
  const r2 = E.build({ no: 'INV-10', date: '2026-12-01', cust: 'X', tax: 0, items: [{ desc: 'a', qty: 1, price: 50 }] }, st, {}, 'ME');
  assert.equal(r2.doc.Invoice[0].DocumentCurrencyCode[0]._, 'MYR');
  assert.equal(r2.doc.Invoice[0].TaxTotal.length, 1);
});

test('BRN: only the new 12-digit SSM number is sent, for the company and the customer', () => {
  assert.equal(E.brn('202001012345 (1234567-A)'), '202001012345'); assert.equal(E.brn('1234567-A / 202001012345'), '202001012345');
  assert.equal(E.brn(' 202001012345 '), '202001012345'); assert.equal(E.brn('1234567-A'), '1234567-A'); assert.equal(E.brn('NA'), 'NA'); assert.equal(E.brn(''), '');
  const r = { no: 'I-1', date: '2026-12-26', cust: 'ABC SDN BHD', tax: 0, items: [{ desc: 'Work', qty: 1, price: 100 }] };
  const x = E.build(r, { ...st, reg: '202001012345 (1234567-A)' }, { ...cu, idno: '201901000001 (1234567-A)' }, 'ME SDN BHD');
  const id = side => x.doc.Invoice[0][side][0].Party[0].PartyIdentification.map(p => p.ID[0]).find(i => i.schemeID === 'BRN')._;
  assert.equal(id('AccountingSupplierParty'), '202001012345'); assert.equal(id('AccountingCustomerParty'), '201901000001'); assert.ok(!x.errors.length);
  assert.ok(E.build(r, { ...st, reg: '1234567-A' }, cu, 'ME SDN BHD').warnings.some(w => /12-digit/.test(w)));
  const p = E.build(r, st, { ...cu, idtype: 'PASSPORT', idno: 'A20200101234599' }, 'ME SDN BHD').doc.Invoice[0].AccountingCustomerParty[0].Party[0].PartyIdentification[1].ID[0];
  assert.equal(p._, 'A20200101234599');
});

const buyerOf = (cu, o) => { const x = E.build(Object.assign({}, sale, { tax: 0 }), st, Object.assign({ name: 'X', addr: '1 Jalan', city: 'Ipoh', state: 'Perak' }, cu), 'SELLER', null, o); const p = x.doc && x.doc.Invoice[0].AccountingCustomerParty[0].Party[0]; return { x, p, ids: p && p.PartyIdentification.slice(0, 2).map(i => [i.ID[0].schemeID, i.ID[0]._]) }; };

test('no TIN: a foreign buyer goes under the foreign buyers TIN with the passport number, never as an NRIC', () => {
  assert.deepEqual(buyerOf({ country: 'Singapore', idtype: 'PASSPORT', idno: 'E1234567' }).ids, [['TIN', 'EI00000000020'], ['PASSPORT', 'E1234567']]);
  assert.deepEqual(buyerOf({ country: 'Singapore' }).ids, [['TIN', 'EI00000000020'], ['BRN', 'NA']]);
  assert.deepEqual(buyerOf({ idtype: 'PASSPORT', idno: 'E1234567' }).ids, [['TIN', 'EI00000000020'], ['PASSPORT', 'E1234567']]);
});

test('no TIN: a Malaysian buyer keeps a full NRIC; a BRN is never sent as an NRIC', () => {
  assert.deepEqual(buyerOf({ idtype: 'NRIC', idno: '900101-01-1234' }).ids, [['TIN', E.GENERAL_TIN], ['NRIC', '900101011234']]);
  assert.deepEqual(buyerOf({ idtype: 'BRN', idno: '202001012345' }).ids, [['TIN', E.GENERAL_TIN], ['NRIC', '000000000000']]);
  assert.deepEqual(buyerOf({ idtype: 'ARMY', idno: '551587706543' }).ids, [['TIN', E.GENERAL_TIN], ['ARMY', '551587706543']]);
});

test('N/A or a dash in the TIN or ID box counts as empty', () => {
  assert.deepEqual(buyerOf({ tin: 'N/A', idno: '-' }).ids, [['TIN', E.GENERAL_TIN], ['NRIC', '000000000000']]);
  assert.ok(buyerOf({ tin: 'C123', idno: 'NA' }).x.errors.some(e => /BRN/.test(e)));
  assert.deepEqual(buyerOf({ tin: 'EI00000000010', idno: 'NA' }).ids, [['TIN', 'EI00000000010'], ['BRN', 'NA']]);
});

test('a long address keeps every part, in three lines', () => {
  const lines = buyerOf({ tin: 'C1', idno: '202001012345', addr: 'Lot 5, Level 3, Block B, Menara Contoh, Jalan Sultan' }).p.PostalAddress[0].AddressLine.map(l => l.Line[0]._);
  assert.deepEqual(lines, ['Lot 5', 'Level 3', 'Block B, Menara Contoh, Jalan Sultan']);
  assert.deepEqual(buyerOf({ tin: 'C1', idno: '202001012345', addr: 'A, B, C' }).p.PostalAddress[0].AddressLine.length, 3);
});
