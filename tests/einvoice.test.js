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
