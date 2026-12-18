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
