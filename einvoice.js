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
    ['027', 'Reimbursement'], ['030', 'Repair and maintenance']];
  // Self-billed e-Invoice classifications (the buyer issues the e-Invoice on the seller's behalf).
  const SELF_CLASSES = [['034', 'Importation of goods'], ['035', 'Importation of services'], ['037', 'Monetary payment to agents, dealers or distributors'],
    ['045', 'Non-monetary payment to agents, dealers or distributors'], ['033', 'Betting and gaming'], ['036', 'Others (e.g. buying from an individual not in business, interest to a non-bank lender)']];
  // Countries for addresses (ISO 3166-1 alpha-3). A customer with no country is in Malaysia.
  const COUNTRIES = [['MYS', 'Malaysia'], ['SGP', 'Singapore'], ['BRN', 'Brunei'], ['IDN', 'Indonesia'], ['THA', 'Thailand'], ['PHL', 'Philippines'], ['VNM', 'Vietnam'], ['MMR', 'Myanmar'], ['KHM', 'Cambodia'], ['CHN', 'China'], ['HKG', 'Hong Kong'], ['TWN', 'Taiwan'], ['JPN', 'Japan'], ['KOR', 'South Korea'], ['IND', 'India'], ['BGD', 'Bangladesh'], ['PAK', 'Pakistan'], ['LKA', 'Sri Lanka'], ['AUS', 'Australia'], ['NZL', 'New Zealand'], ['ARE', 'United Arab Emirates'], ['SAU', 'Saudi Arabia'], ['QAT', 'Qatar'], ['KWT', 'Kuwait'], ['OMN', 'Oman'], ['BHR', 'Bahrain'], ['TUR', 'Turkey'], ['EGY', 'Egypt'], ['ZAF', 'South Africa'], ['NGA', 'Nigeria'], ['GBR', 'United Kingdom'], ['IRL', 'Ireland'], ['DEU', 'Germany'], ['FRA', 'France'], ['NLD', 'Netherlands'], ['ITA', 'Italy'], ['ESP', 'Spain'], ['CHE', 'Switzerland'], ['RUS', 'Russia'], ['USA', 'United States'], ['CAN', 'Canada'], ['MEX', 'Mexico'], ['BRA', 'Brazil']];
  const countryCode = c => { const x = COUNTRIES.find(([k, n]) => k === c || n.toLowerCase() === String(c || '').toLowerCase()); return x ? x[0] : 'MYS'; };
  // Buyer with no TIN (a member of the public): LHDN's general public TIN.
  const GENERAL_TIN = 'EI00000000010';
  // Foreign supplier with no Malaysian TIN, on a self-billed e-Invoice.
  const FOREIGN_SUPPLIER_TIN = 'EI00000000030';
  // Foreign customer with no Malaysian TIN.
  const FOREIGN_BUYER_TIN = 'EI00000000020';
  // "N/A", "-" and the like typed into a number box mean there is no number.
  const given = v => { const s = String(v || '').trim(); return /^(n\.?\/?a\.?|nil|none|-+)$/i.test(s) ? '' : s; };
  // Document number of the self-billed e-Invoice made from a bill or expense.
  const selfNo = (r, id) => (r && String(r.sbNo || '').trim()) || 'SB-' + (String((r && r.no) || '').trim() || String(id || (r && r.id) || '').slice(-8));

  const stateCode = s => { const x = STATES.find(([c, n]) => c === s || n.toLowerCase() === String(s || '').toLowerCase()); return x ? x[0] : ''; };
  // SST: 5% / 10% are sales tax (01), 6% / 8% are service tax (02); no SST = not applicable (06).
  const taxType = rate => rate === 5 || rate === 10 ? '01' : rate === 6 || rate === 8 ? '02' : rate > 0 ? '01' : '06';
  const phone = p => { let d = String(p || '').replace(/[^\d+]/g, ''); if (!d) return ''; if (d[0] === '0') d = '+6' + d; else if (/^60/.test(d)) d = '+' + d; return d; };

  /* LHDN takes only the new 12-digit SSM number as the BRN. People key in what the SSM certificate shows, both numbers together:
   * "202001012345 (1234567-A)" is sent as 202001012345. Without a 12-digit number, it goes as typed. */
  const brn = v => { const s = String(v || '').trim(), m = s.match(/(?:^|\D)((?:19|20)\d{10})(?!\d)/); return m ? m[1] : s; };

  // SST types per line (sst.js), when loaded; without it every line uses the invoice's one rate, as before.
  const S = root.SST || (typeof module === 'object' && module.exports && typeof require === 'function' ? require('./sst.js') : null);
  // MSIC codes and LHDN's words for them (msic.js), when loaded.
  const M = root.GLMsic || (typeof module === 'object' && module.exports && typeof require === 'function' ? require('./msic.js') : null);
  const activity = (code, own) => given(own) || (M && M.name(code)) || 'NOT APPLICABLE';
  const T = v => [{ _: String(v ?? '') }];
  let CUR = 'MYR';
  const A = (v, cur) => [{ _: r2(v), currencyID: cur || CUR }];

  function address(x) {
    const lines = String(x.addr || '').split(/\n|,(?=\s)/).map(s => s.trim()).filter(Boolean);
    if (lines.length > 3) lines.splice(2, lines.length, lines.slice(2).join(', ')); // LHDN takes three lines: nothing is dropped
    return [{
      CityName: T(x.city || ''), PostalZone: T(x.postcode || ''), CountrySubentityCode: T(stateCode(x.state) || '17'),
      AddressLine: (lines.length ? lines : ['NA']).map(l => ({ Line: T(l) })),
      Country: [{ IdentificationCode: [{ _: countryCode(x.country), listID: 'ISO3166-1', listAgencyID: '6' }] }]
    }];
  }

  /* r: sale record, st: company settings, cu: customer record, coName: company name,
   * c: the app's own totals for the invoice ({sub, tax, tot}), used to cross-check.
   * o.kind: 'sale' (default) · 'cons' — consolidated e-Invoice to the general public (r.items are the month's sales)
   *         · 'self' — self-billed e-Invoice: cu is the seller (supplier record), the company is the buyer, o.cls its class. */
  function build(r, st, cu, coName, c, o) {
    st = st || {}; cu = cu || {}; o = o || {}; const errors = [], warnings = [];
    // Foreign-currency document: amounts in its currency (prices typed in it), tax also given in RM at its rate.
    const fxRate = num(r.fr), fc = r.fc && r.fc !== 'MYR' && fxRate > 0 ? String(r.fc) : '';
    CUR = fc || 'MYR';
    if (r.fc && r.fc !== 'MYR' && !(fxRate > 0)) errors.push('This invoice is in ' + r.fc + ' — fill in the exchange rate (RM for 1 ' + r.fc + ').');
    const kind = o.kind === 'cons' || o.kind === 'self' ? o.kind : 'sale';
    const rate = num(r.tax), tt = taxType(rate), cls = kind === 'cons' ? '004' : kind === 'self' ? (o.cls || '036') : (st.einvCls || '022');
    if (kind === 'self' && !SELF_CLASSES.some(x => x[0] === cls)) errors.push('Choose what the self-billed e-Invoice is for.');
    const items = (r.items || []).filter(i => i.desc || num(i.qty) * num(i.price));
    if (!items.length) errors.push('The invoice has no items.');
    if (!st.tin) errors.push('Company TIN — fill it in under Staff & Setup.');
    if (!st.reg) errors.push('Company registration no. (BRN) — Staff & Setup.');
    else if (!/^\d{12}$/.test(brn(st.reg))) warnings.push(`Company registration no. “${st.reg}” has no new 12-digit SSM number (like 202001012345). LHDN needs that one — Staff & Setup.`);
    if (!/^\d{5}$/.test(st.msic || '')) errors.push('Company MSIC code (5 digits) — Staff & Setup. Use 00000 if not applicable.');
    else if (kind !== 'self' && M && !M.name(st.msic)) warnings.push(`Company MSIC code ${st.msic} is not in LHDN’s list — check it in Staff & Setup.`);
    if (kind === 'self' && M && /^\d{5}$/.test(cu.msic || '') && !M.name(cu.msic)) warnings.push(`Supplier “${cu.name || ''}” MSIC code ${cu.msic} is not in LHDN’s list — edit the supplier.`);
    if (!st.addr || !st.city || !stateCode(st.state)) errors.push('Company address, city and state — Staff & Setup.');
    if (!st.phone) errors.push('Company phone — Staff & Setup.');
    const lineOf = i => { if (!S) return { rate, type: tt, kind: rate > 0 ? 'other' : 'none' }; const x = S.info(S.lineCode(i, r), r); return { rate: x.rate, type: x.type, kind: x.kind, label: x.label, exRate: x.exRate }; };
    if (kind !== 'self' && items.some(i => lineOf(i).rate > 0 || lineOf(i).kind === 'exempt') && !st.sstno) errors.push('This invoice charges SST, so the company SST no. is needed — Staff & Setup.');
    let buyerTin = given(cu.tin), idType = cu.idtype || 'BRN', idNo = given(cu.idno);
    if (/^EI0{9}\d0$/i.test(buyerTin) && !idNo) idNo = 'NA'; // one of LHDN's general TINs
    const foreign = countryCode(cu.country) !== 'MYS';
    if (kind === 'cons') { buyerTin = GENERAL_TIN; idType = 'BRN'; idNo = 'NA'; }
    else if (kind === 'self') {
      if (!buyerTin && foreign) { buyerTin = FOREIGN_SUPPLIER_TIN; idType = 'BRN'; idNo = idNo || 'NA'; }
      else if (!buyerTin) errors.push(`Supplier “${cu.name || ''}” TIN — edit the supplier (e-Invoice details).`);
      else if (!idNo) errors.push(`Supplier “${cu.name || ''}” BRN / NRIC / passport no. — edit the supplier.`);
      if (!cu.addr || !cu.city || (!foreign && !stateCode(cu.state))) errors.push(`Supplier “${cu.name || ''}” address and city${foreign ? '' : ' and state'} — edit the supplier.`);
    }
    else if (!buyerTin) {
      const nric = idNo.replace(/\D/g, '');
      if (foreign || (idType === 'PASSPORT' && idNo)) { buyerTin = FOREIGN_BUYER_TIN; idNo = idNo || 'NA'; }
      else { buyerTin = GENERAL_TIN; if (idType === 'ARMY' && idNo) { /* kept */ } else { idNo = idType === 'NRIC' && nric.length === 12 ? nric : '000000000000'; idType = 'NRIC'; } }
      warnings.push(`Customer “${r.cust || ''}” has no TIN, so LHDN’s general ${buyerTin === FOREIGN_BUYER_TIN ? 'TIN for foreign buyers' : 'public TIN'} (${buyerTin}) is used. For a business customer, add their TIN and BRN.`);
    }
    else if (!idNo) errors.push(`Customer “${r.cust || ''}” BRN / NRIC / passport no. — edit the customer.`);
    if (kind === 'sale' && (!cu.addr || !cu.city || !stateCode(cu.state))) warnings.push(`Customer “${r.cust || ''}” address, city or state is missing — LHDN needs them for a business customer.`);

    const lines = items.map((i, n) => {
      const qty = num(i.qty) || 1, price = fc && i.fp != null ? num(i.fp) : fc ? num(i.price) / fxRate : num(i.price), amt = r2(qty * price), t = lineOf(i), tax = r2(amt * t.rate / 100);
      return { n: n + 1, desc: i.desc || 'Item', qty, unit: i.unit, price, amt, tax, rate: t.rate, type: t.type, kind: t.kind, why: t.kind === 'exempt' ? 'Service tax exemption (' + t.exRate + '%)' + (cu.sstno ? ' - buyer SST no. ' + cu.sstno : '') : '' };
    });
    const sub = r2(lines.reduce((t, l) => t + l.amt, 0)), tax = r2(lines.reduce((t, l) => t + l.tax, 0)), tot = r2(sub + tax), rnd = fc ? 0 : r2(num(r.rnd));
    if (c && !fc && Math.abs(r2(c.tot) - r2(tot + rnd)) > 0.01) warnings.push(`Line-by-line rounding gives a total of RM ${tot.toFixed(2)}, against RM ${r2(c.tot).toFixed(2)} on the invoice.`);

    const taxCat = (type, why) => [Object.assign({ ID: T(type) }, why ? { TaxExemptionReason: T(why) } : {}, { TaxScheme: [{ ID: [{ _: 'OTH', schemeID: 'UN/ECE 5153', schemeAgencyID: '6' }] }] })];
    // One tax subtotal per SST type and rate.
    const subs = [];
    for (const l of lines) { let g = subs.find(x => x.type === l.type && x.rate === l.rate); if (!g) subs.push(g = { type: l.type, rate: l.rate, why: l.why, base: 0, tax: 0 }); g.base += l.amt; g.tax += l.tax; }
    const coIds = [{ ID: [{ _: st.tin || '', schemeID: 'TIN' }] }, { ID: [{ _: brn(st.reg), schemeID: 'BRN' }] },
      { ID: [{ _: st.sstno || 'NA', schemeID: 'SST' }] }, { ID: [{ _: 'NA', schemeID: 'TTX' }] }];
    const otherIds = [{ ID: [{ _: buyerTin, schemeID: 'TIN' }] }, { ID: [{ _: idType === 'BRN' ? brn(idNo) : idNo, schemeID: idType }] },
      { ID: [{ _: cu.sstno || 'NA', schemeID: 'SST' }] }, { ID: [{ _: cu.ttx || 'NA', schemeID: 'TTX' }] }];
    const NA = { addr: 'NA', city: 'NA', state: '17', postcode: '' };
    const coParty = { PartyIdentification: coIds, PostalAddress: address(st), PartyLegalEntity: [{ RegistrationName: T(coName) }],
      Contact: [{ Telephone: T(phone(st.phone) || 'NA'), ElectronicMail: T(st.email || 'NA') }] };
    const otherParty = { PartyIdentification: otherIds, PostalAddress: address(kind === 'cons' ? NA : cu),
      PartyLegalEntity: [{ RegistrationName: T(kind === 'cons' ? 'General Public' : kind === 'self' ? (cu.name || r.sup || '') : (r.cust || 'General Public')) }],
      Contact: [{ Telephone: T(kind === 'cons' ? 'NA' : phone(cu.phone) || 'NA'), ElectronicMail: T(kind === 'cons' ? 'NA' : cu.email || 'NA') }] };
    const supplier = kind === 'self'
      ? Object.assign({ IndustryClassificationCode: [{ _: /^\d{5}$/.test(cu.msic || '') ? cu.msic : '00000', name: activity(/^\d{5}$/.test(cu.msic || '') ? cu.msic : '00000', cu.msicDesc) }] }, otherParty)
      : Object.assign({ IndustryClassificationCode: [{ _: st.msic || '00000', name: activity(st.msic || '00000', st.bizdesc) }] }, coParty);
    const buyer = kind === 'self' ? coParty : otherParty;

    const inv = {
      ID: T(r.no), IssueDate: T(r.date), IssueTime: T('00:00:00Z'),
      InvoiceTypeCode: [{ _: kind === 'self' ? '11' : '01', listVersionID: '1.0' }],
      DocumentCurrencyCode: T(CUR), TaxCurrencyCode: T('MYR'),
      AccountingSupplierParty: [{ Party: [supplier] }],
      AccountingCustomerParty: [{ Party: [buyer] }],
      TaxTotal: [{ TaxAmount: A(tax), TaxSubtotal: (subs.length ? subs : [{ type: tt, rate, why: '', base: sub, tax }]).map(g => ({ TaxableAmount: A(g.base), TaxAmount: A(g.tax), Percent: [{ _: g.rate }], TaxCategory: taxCat(g.type, g.why) })) }]
        .concat(fc ? [{ TaxAmount: A(tax * fxRate, 'MYR'), TaxSubtotal: (subs.length ? subs : [{ type: tt, rate, why: '', base: sub, tax }]).map(g => ({ TaxableAmount: A(g.base * fxRate, 'MYR'), TaxAmount: A(g.tax * fxRate, 'MYR'), Percent: [{ _: g.rate }], TaxCategory: taxCat(g.type, g.why) })) }] : []),
      LegalMonetaryTotal: [{ LineExtensionAmount: A(sub), TaxExclusiveAmount: A(sub), TaxInclusiveAmount: A(tot), ...(rnd ? { PayableRoundingAmount: A(rnd) } : {}), PayableAmount: A(r2(tot + rnd)) }],
      InvoiceLine: lines.map(l => ({
        ID: T(l.n), InvoicedQuantity: [{ _: l.qty, unitCode: 'C62' }], LineExtensionAmount: A(l.amt),
        TaxTotal: [{ TaxAmount: A(l.tax), TaxSubtotal: [{ TaxableAmount: A(l.amt), TaxAmount: A(l.tax), Percent: [{ _: l.rate }], TaxCategory: taxCat(l.type, l.why) }] }],
        Item: [{ CommodityClassification: [{ ItemClassificationCode: [{ _: cls, listID: 'CLASS' }] }], Description: T(l.desc) }],
        Price: [{ PriceAmount: A(l.price) }], ItemPriceExtension: [{ Amount: A(l.amt) }]
      }))
    };
    if (fc) inv.TaxExchangeRate = [{ SourceCurrencyCode: T(fc), TargetCurrencyCode: T('MYR'), CalculationRate: [{ _: fxRate }] }];
    if (r.note) inv.Note = T(String(r.note).slice(0, 300));
    const doc = { _D: 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2', _A: 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2',
      _B: 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2', Invoice: [inv] };
    CUR = 'MYR';
    return { doc, errors, warnings, totals: { sub, tax, tot } };
  }

  const qrUrl = (uuid, longId) => 'https://myinvois.hasil.gov.my/' + encodeURIComponent(uuid) + '/share/' + encodeURIComponent(longId);

  const api = { STATES, COUNTRIES, countryCode, CLASSES, SELF_CLASSES, GENERAL_TIN, FOREIGN_SUPPLIER_TIN, FOREIGN_BUYER_TIN, selfNo, stateCode, taxType, phone, brn, build, qrUrl };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.EINV = api;
})(typeof self !== 'undefined' ? self : this);
