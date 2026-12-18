/* OMNIME ACCOUNTING — e-Invoice (LHDN MyInvois) export.
 * Builds a sales invoice as a MyInvois document: UBL 2.1 in JSON, document version 1.0 (no digital
 * signature). It doesn't submit anything to LHDN. Submitting needs MyInvois API credentials, usually
 * through an e-Invoice service provider, and the JSON from here is what they submit.
 * Pure functions: tests/einvoice.test.js checks them with `npm test`.
 */
(function (root) {
  'use strict';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

  const STATES = [['01', 'Johor'], ['02', 'Kedah'], ['03', 'Kelantan'], ['04', 'Melaka'], ['05', 'Negeri Sembilan'], ['06', 'Pahang'],
    ['07', 'Pulau Pinang'], ['08', 'Perak'], ['09', 'Perlis'], ['10', 'Selangor'], ['11', 'Terengganu'], ['12', 'Sabah'], ['13', 'Sarawak'],
    ['14', 'Wilayah Persekutuan Kuala Lumpur'], ['15', 'Wilayah Persekutuan Labuan'], ['16', 'Wilayah Persekutuan Putrajaya'], ['17', 'Not applicable']];
  // The most used LHDN classification codes; '022' (Others) fits most sales.
  const CLASSES = [['022', 'Others'], ['008', 'e-Commerce — e-Invoice to buyer / purchaser'], ['004', 'Consolidated e-Invoice'],
    ['003', 'Breakdown of goods / services'], ['010', 'Private retirement scheme'], ['011', 'Fees / commissions'],
    ['027', 'Reimbursement'], ['030', 'Repair and maintenance'], ['036', 'Self-billed — others']];
  // Countries for addresses (ISO 3166-1 alpha-3). A customer with no country is in Malaysia.
  const COUNTRIES = [['MYS', 'Malaysia'], ['SGP', 'Singapore'], ['BRN', 'Brunei'], ['IDN', 'Indonesia'], ['THA', 'Thailand'], ['PHL', 'Philippines'], ['VNM', 'Vietnam'], ['MMR', 'Myanmar'], ['KHM', 'Cambodia'], ['CHN', 'China'], ['HKG', 'Hong Kong'], ['TWN', 'Taiwan'], ['JPN', 'Japan'], ['KOR', 'South Korea'], ['IND', 'India'], ['BGD', 'Bangladesh'], ['PAK', 'Pakistan'], ['LKA', 'Sri Lanka'], ['AUS', 'Australia'], ['NZL', 'New Zealand'], ['ARE', 'United Arab Emirates'], ['SAU', 'Saudi Arabia'], ['QAT', 'Qatar'], ['KWT', 'Kuwait'], ['OMN', 'Oman'], ['BHR', 'Bahrain'], ['TUR', 'Turkey'], ['EGY', 'Egypt'], ['ZAF', 'South Africa'], ['NGA', 'Nigeria'], ['GBR', 'United Kingdom'], ['IRL', 'Ireland'], ['DEU', 'Germany'], ['FRA', 'France'], ['NLD', 'Netherlands'], ['ITA', 'Italy'], ['ESP', 'Spain'], ['CHE', 'Switzerland'], ['RUS', 'Russia'], ['USA', 'United States'], ['CAN', 'Canada'], ['MEX', 'Mexico'], ['BRA', 'Brazil']];
  const countryCode = c => { const x = COUNTRIES.find(([k, n]) => k === c || n.toLowerCase() === String(c || '').toLowerCase()); return x ? x[0] : 'MYS'; };
  // Buyer with no TIN (a member of the public): LHDN's general public TIN.
  const GENERAL_TIN = 'EI00000000010';

  const stateCode = s => { const x = STATES.find(([c, n]) => c === s || n.toLowerCase() === String(s || '').toLowerCase()); return x ? x[0] : ''; };
  // SST: 5% / 10% are sales tax (01), 6% / 8% are service tax (02); no SST = not applicable (06).
  const taxType = rate => rate === 5 || rate === 10 ? '01' : rate === 6 || rate === 8 ? '02' : rate > 0 ? '01' : '06';
  const phone = p => { let d = String(p || '').replace(/[^\d+]/g, ''); if (!d) return ''; if (d[0] === '0') d = '+6' + d; else if (/^60/.test(d)) d = '+' + d; return d; };

  // SST types per line (sst.js), when loaded; without it every line uses the invoice's one rate, as before.
  const S = root.SST || (typeof module === 'object' && module.exports && typeof require === 'function' ? require('./sst.js') : null);
  const T = v => [{ _: String(v ?? '') }];
  const A = v => [{ _: r2(v), currencyID: 'MYR' }];

  function address(x) {
    const lines = String(x.addr || '').split(/\n|,(?=\s)/).map(s => s.trim()).filter(Boolean).slice(0, 3);
    return [{
      CityName: T(x.city || ''), PostalZone: T(x.postcode || ''), CountrySubentityCode: T(stateCode(x.state) || '17'),
      AddressLine: (lines.length ? lines : ['NA']).map(l => ({ Line: T(l) })),
      Country: [{ IdentificationCode: [{ _: countryCode(x.country), listID: 'ISO3166-1', listAgencyID: '6' }] }]
    }];
  }

  /* r: sale record, st: company settings, cu: customer record, coName: company name,
   * c: the app's own totals for the invoice ({sub, tax, tot}), used to cross-check. */
  function build(r, st, cu, coName, c) {
    st = st || {}; cu = cu || {}; const errors = [], warnings = [];
    const rate = num(r.tax), tt = taxType(rate), cls = st.einvCls || '022';
    const items = (r.items || []).filter(i => i.desc || num(i.qty) * num(i.price));
    if (!items.length) errors.push('The invoice has no items.');
    if (!st.tin) errors.push('Company TIN — fill it in under Staff & Setup.');
    if (!st.reg) errors.push('Company registration no. (BRN) — Staff & Setup.');
    if (!/^\d{5}$/.test(st.msic || '')) errors.push('Company MSIC code (5 digits) — Staff & Setup. Use 00000 if not applicable.');
    if (!st.addr || !st.city || !stateCode(st.state)) errors.push('Company address, city and state — Staff & Setup.');
    if (!st.phone) errors.push('Company phone — Staff & Setup.');
    const lineOf = i => { if (!S) return { rate, type: tt, kind: rate > 0 ? 'other' : 'none' }; const x = S.info(S.lineCode(i, r), r); return { rate: x.rate, type: x.type, kind: x.kind, label: x.label, exRate: x.exRate }; };
    if (items.some(i => lineOf(i).rate > 0 || lineOf(i).kind === 'exempt') && !st.sstno) errors.push('This invoice charges SST, so the company SST no. is needed — Staff & Setup.');
    let buyerTin = String(cu.tin || '').trim(), idType = cu.idtype || 'BRN', idNo = String(cu.idno || '').trim();
    if (!buyerTin) { buyerTin = GENERAL_TIN; idType = 'NRIC'; idNo = idNo || '000000000000'; warnings.push(`Customer “${r.cust || ''}” has no TIN, so LHDN’s general public TIN (${GENERAL_TIN}) is used. For a business customer, add their TIN and BRN.`); }
    else if (!idNo) errors.push(`Customer “${r.cust || ''}” BRN / NRIC / passport no. — edit the customer.`);
    if (!cu.addr || !cu.city || !stateCode(cu.state)) warnings.push(`Customer “${r.cust || ''}” address, city or state is missing — LHDN needs them for a business customer.`);

    const lines = items.map((i, n) => {
      const qty = num(i.qty) || 1, price = num(i.price), amt = r2(qty * price), t = lineOf(i), tax = r2(amt * t.rate / 100);
      return { n: n + 1, desc: i.desc || 'Item', qty, unit: i.unit, price, amt, tax, rate: t.rate, type: t.type, kind: t.kind, why: t.kind === 'exempt' ? 'Service tax exemption (' + t.exRate + '%)' + (cu.sstno ? ' - buyer SST no. ' + cu.sstno : '') : '' };
    });
    const sub = r2(lines.reduce((t, l) => t + l.amt, 0)), tax = r2(lines.reduce((t, l) => t + l.tax, 0)), tot = r2(sub + tax);
    if (c && Math.abs(r2(c.tot) - tot) > 0.01) warnings.push(`Line-by-line rounding gives a total of RM ${tot.toFixed(2)}, against RM ${r2(c.tot).toFixed(2)} on the invoice.`);

    const taxCat = (type, why) => [Object.assign({ ID: T(type) }, why ? { TaxExemptionReason: T(why) } : {}, { TaxScheme: [{ ID: [{ _: 'OTH', schemeID: 'UN/ECE 5153', schemeAgencyID: '6' }] }] })];
    // One tax subtotal per SST type and rate.
    const subs = [];
    for (const l of lines) { let g = subs.find(x => x.type === l.type && x.rate === l.rate); if (!g) subs.push(g = { type: l.type, rate: l.rate, why: l.why, base: 0, tax: 0 }); g.base += l.amt; g.tax += l.tax; }
    const sellerIds = [{ ID: [{ _: st.tin || '', schemeID: 'TIN' }] }, { ID: [{ _: st.reg || '', schemeID: 'BRN' }] },
      { ID: [{ _: st.sstno || 'NA', schemeID: 'SST' }] }, { ID: [{ _: 'NA', schemeID: 'TTX' }] }];
    const buyerIds = [{ ID: [{ _: buyerTin, schemeID: 'TIN' }] }, { ID: [{ _: idNo, schemeID: idType }] },
      { ID: [{ _: cu.sstno || 'NA', schemeID: 'SST' }] }, { ID: [{ _: cu.ttx || 'NA', schemeID: 'TTX' }] }];

    const inv = {
      ID: T(r.no), IssueDate: T(r.date), IssueTime: T('00:00:00Z'),
      InvoiceTypeCode: [{ _: '01', listVersionID: '1.0' }],
      DocumentCurrencyCode: T('MYR'), TaxCurrencyCode: T('MYR'),
      AccountingSupplierParty: [{ Party: [{
        IndustryClassificationCode: [{ _: st.msic || '00000', name: st.bizdesc || 'NOT APPLICABLE' }],
        PartyIdentification: sellerIds, PostalAddress: address(st),
        PartyLegalEntity: [{ RegistrationName: T(coName) }],
        Contact: [{ Telephone: T(phone(st.phone) || 'NA'), ElectronicMail: T(st.email || 'NA') }] }] }],
      AccountingCustomerParty: [{ Party: [{
        PartyIdentification: buyerIds, PostalAddress: address(cu),
        PartyLegalEntity: [{ RegistrationName: T(r.cust || 'General Public') }],
        Contact: [{ Telephone: T(phone(cu.phone) || 'NA'), ElectronicMail: T(cu.email || 'NA') }] }] }],
      TaxTotal: [{ TaxAmount: A(tax), TaxSubtotal: (subs.length ? subs : [{ type: tt, rate, why: '', base: sub, tax }]).map(g => ({ TaxableAmount: A(g.base), TaxAmount: A(g.tax), Percent: [{ _: g.rate }], TaxCategory: taxCat(g.type, g.why) })) }],
      LegalMonetaryTotal: [{ LineExtensionAmount: A(sub), TaxExclusiveAmount: A(sub), TaxInclusiveAmount: A(tot), PayableAmount: A(tot) }],
      InvoiceLine: lines.map(l => ({
        ID: T(l.n), InvoicedQuantity: [{ _: l.qty, unitCode: 'C62' }], LineExtensionAmount: A(l.amt),
        TaxTotal: [{ TaxAmount: A(l.tax), TaxSubtotal: [{ TaxableAmount: A(l.amt), TaxAmount: A(l.tax), Percent: [{ _: l.rate }], TaxCategory: taxCat(l.type, l.why) }] }],
        Item: [{ CommodityClassification: [{ ItemClassificationCode: [{ _: cls, listID: 'CLASS' }] }], Description: T(l.desc) }],
        Price: [{ PriceAmount: A(l.price) }], ItemPriceExtension: [{ Amount: A(l.amt) }]
      }))
    };
    if (r.note) inv.Note = T(String(r.note).slice(0, 300));
    const doc = { _D: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2', _A: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
      _B: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2', Invoice: [inv] };
    return { doc, errors, warnings, totals: { sub, tax, tot } };
  }

  const qrUrl = (uuid, longId) => 'https://myinvois.hasil.gov.my/' + encodeURIComponent(uuid) + '/share/' + encodeURIComponent(longId);

  const api = { STATES, COUNTRIES, countryCode, CLASSES, GENERAL_TIN, stateCode, taxType, phone, build, qrUrl };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EINV = api;
})(typeof self !== 'undefined' ? self : this);
