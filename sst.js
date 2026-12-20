/* OMNIME ACCOUNTING — SST (Malaysian Sales Tax and Service Tax).
 * Pure functions, shared by the portal and the e-Invoice builder; tests/sst.test.js checks them with `npm test`.
 * Rates and thresholds as at 17 December 2026 (MySST / Ministry of Finance). Check mysst.customs.gov.my for changes.
 *
 * A document (invoice, quotation, credit / debit note, supplier bill) keeps:
 *   tax  — its SST rate in %, as before (old records have only this);
 *   taxc — its SST type code (below), new;
 *   items[].tx — an optional SST type for one line, when lines differ.
 */
(function (root) {
  'use strict';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

  // code, label, rate charged %, LHDN e-Invoice tax type, kind, rate that would apply (exempt only)
  const CODES = [
    ['NO', 'No SST', 0, '06', 'none'],
    ['SV8', 'Service tax 8%', 8, '02', 'service'],
    ['SV6', 'Service tax 6%', 6, '02', 'service'],
    ['ST10', 'Sales tax 10%', 10, '01', 'sales'],
    ['ST5', 'Sales tax 5%', 5, '01', 'sales'],
    ['EX8', 'Service tax exempt (8% not charged)', 0, 'E', 'exempt', 8],
    ['EX6', 'Service tax exempt (6% not charged)', 0, 'E', 'exempt', 6]
  ];
  const OTHER = 'OTH'; // any other rate, kept in `tax`

  // Service tax groups (First Schedule, Service Tax Regulations 2018) with rate and registration threshold (RM, 12 months).
  const GROUPS = [
    ['A', 'Accommodation (hotels, homestays)', 8, 500000],
    ['B', 'Food and beverage', 6, 1500000],
    ['C', 'Night-clubs, pubs, wellness centres, massage parlours', 8, 500000],
    ['D', 'Private clubs', 8, 500000],
    ['E', 'Golf clubs and driving ranges', 8, 500000],
    ['F', 'Betting and gaming', 8, 500000],
    ['G', 'Professional services (legal, accounting, engineering, architecture, surveying, consultancy, IT)', 8, 500000],
    ['H', 'Fee-based financial services and insurance', 8, 1000000],
    ['I', 'Other services: advertising, security, courier, employment agency, motor servicing, telecommunications (6%), parking (6%)', 8, 500000],
    ['I-HC', 'Private healthcare, traditional and allied health (non-Malaysians)', 6, 1500000],
    ['J', 'Logistics', 6, 500000],
    ['K', 'Rental or leasing of commercial property and goods', 6, 1000000],
    ['L', 'Construction works (not residential buildings)', 6, 1500000],
    ['M', 'Private education (fees above RM60,000 a student a year)', 6, 0],
    ['SALES', 'Sales tax — manufacturer or importer of taxable goods (5% or 10%)', 10, 500000]
  ];

  const byCode = c => CODES.find(x => x[0] === c);
  // The document's SST type: its own code, or one worked out from the old rate.
  function docCode(r) {
    r = r || {};
    if (r.taxc === OTHER) return OTHER;
    if (r.taxc && byCode(r.taxc)) return r.taxc;
    const t = num(r.tax);
    return t === 8 ? 'SV8' : t === 6 ? 'SV6' : t === 10 ? 'ST10' : t === 5 ? 'ST5' : t === 0 ? 'NO' : OTHER;
  }
  const oldType = rate => rate === 5 || rate === 10 ? '01' : rate === 6 || rate === 8 ? '02' : rate > 0 ? '01' : '06';
  // One code's details; OTHER takes the document's own rate.
  function info(code, r) {
    if (code === OTHER) { const rate = num((r || {}).tax); return { code, label: 'SST ' + rate + '%', rate, type: oldType(rate), kind: rate > 0 ? 'other' : 'none', exRate: 0 }; }
    const x = byCode(code) || CODES[0];
    return { code: x[0], label: x[1], rate: x[2], type: x[3], kind: x[4], exRate: x[5] || 0 };
  }
  const lineCode = (i, r) => (i && i.tx && byCode(i.tx)) ? i.tx : docCode(r);
  const hasLineCodes = r => (r && r.items || []).some(i => i && i.tx && byCode(i.tx) && i.tx !== docCode(r));

  /* The SST on a document, line by line, grouped by SST type.
   * tax = sum over groups of base × rate, rounded once, so a one-rate document gives exactly
   * round(subtotal × rate / 100), as the portal always did. */
  function calc(r) {
    const groups = [], idx = {};
    let sub = 0;
    for (const i of (r && r.items) || []) {
      const amt = num(i.qty) * num(i.price); sub += amt;
      const code = lineCode(i, r);
      if (!(code in idx)) { idx[code] = groups.length; groups.push(Object.assign(info(code, r), { base: 0 })); }
      groups[idx[code]].base += amt;
    }
    if (!groups.length) groups.push(Object.assign(info(docCode(r), r), { base: 0 }));
    let tax = 0;
    groups.forEach(g => { const t = g.base * g.rate / 100; tax += t; g.tax = r2(t); g.exempt = r2(g.base * g.exRate / 100); g.base = r2(g.base); });
    return { sub: r2(sub), tax: r2(tax), groups, mixed: groups.length > 1 };
  }

  // Rows for the totals box of a PDF: one per SST type; an exemption shows the tax not charged.
  function pdfRows(r, fmt, custSst) {
    const c = calc(r), rows = [];
    const many = c.groups.filter(g => g.kind !== 'none').length > 1;
    for (const g of c.groups) {
      if (g.kind === 'none') { if (!many && c.groups.length === 1) rows.push(['SST', fmt(0)]); continue; }
      if (g.kind === 'exempt') { rows.push(['Service tax exempted ' + g.exRate + '% on ' + fmt(g.base) + (custSst ? ' (customer SST no. ' + custSst + ')' : ''), fmt(g.exempt) + ' not charged']); continue; }
      const nm = g.kind === 'service' ? 'Service tax ' : g.kind === 'sales' ? 'Sales tax ' : 'SST ';
      rows.push([nm + g.rate + '%' + (many || c.groups.length > 1 ? ' on ' + fmt(g.base) : ''), fmt(g.tax)]);
    }
    return rows;
  }

  /* ---------- Taxable periods and the SST-02 return ---------- */
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); };
  const lastDay = (y, m) => iso(y, m + 1, 0); // m is 1–12
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Two-month taxable periods. cycle 'even': Jan–Feb, Mar–Apr … ; 'odd': Dec–Jan, Feb–Mar …
  function periodOf(dateIso, cycle) {
    const y = +dateIso.slice(0, 4), m = +dateIso.slice(5, 7);
    const endEven = cycle !== 'odd';
    let ey = y, em = (m % 2 === 0) === endEven ? m : m + 1;
    if (em > 12) { em -= 12; ey += 1; }
    let fy = ey, fm = em - 1; if (fm < 1) { fm += 12; fy -= 1; }
    const from = iso(fy, fm, 1), to = lastDay(ey, em);
    const dm = em === 12 ? 1 : em + 1, dy = em === 12 ? ey + 1 : ey;
    return { from, to, due: lastDay(dy, dm), label: MON[fm - 1] + (fy !== ey ? ' ' + fy : '') + ' – ' + MON[em - 1] + ' ' + ey };
  }
  // The n periods up to and including the one holding `dateIso`, newest first.
  function periods(dateIso, cycle, n) {
    const out = []; let p = periodOf(dateIso, cycle);
    for (let k = 0; k < (n || 6); k++) { out.push(p); const d = new Date(p.from + 'T00:00:00Z'); d.setUTCDate(0); p = periodOf(d.toISOString().slice(0, 10), cycle); }
    return out;
  }
  const addMonths = (dateIso, n) => { const y = +dateIso.slice(0, 4), m = +dateIso.slice(5, 7) + n, d = +dateIso.slice(8, 10); const last = +lastDay(y + Math.floor((m - 1) / 12), ((m - 1) % 12 + 12) % 12 + 1).slice(8, 10); return iso(y, m, Math.min(d, last)); };

  /* SST-02 figures for one taxable period.
   * sales: [{no, date, cust, tot, doc, pays:[{d,a}], refunds:[{d,a}], balAt(dateIso)}] — tot is the invoice total
   *   (with its own SST), doc is the invoice record, balAt gives what was still owed at a date.
   * notes: [{no, kind:'cn'|'dn', date, doc}] — credit / debit notes with their own items and SST type.
   * p: {from, to}; regFrom: SST registration date ('' = all).
   * Sales tax is due on the invoice date; service tax when payment is received, or — if still unpaid —
   * 12 months after the invoice date (Service Tax Act 2018, s.11). */
  function sst02(sales, notes, p, regFrom) {
    const rows = {}, lines = [];
    const add = (key, label, kind, rate, base, tax, extra) => {
      const k = key + '|' + rate; if (!rows[k]) rows[k] = { key, label, kind, rate, base: 0, tax: 0, exempt: 0 };
      rows[k].base += base; rows[k].tax += tax; if (extra) rows[k].exempt += extra;
    };
    const inP = d => d >= p.from && d <= p.to;
    const reg = d => !regFrom || d >= regFrom;
    for (const s of sales || []) {
      if (!reg(s.date)) continue;
      const c = calc(s.doc), tot = num(s.tot);
      // Sales tax and exempt services: on the invoice date.
      if (inP(s.date)) for (const g of c.groups) {
        if (g.kind === 'sales' || g.kind === 'other') { add('sales', 'Sales tax ' + g.rate + '% — taxable goods sold', 'sales', g.rate, g.base, g.base * g.rate / 100); lines.push([s.date, s.no, s.cust, g.label, g.base, g.tax, 'Invoice date']); }
        if (g.kind === 'exempt') { add('exempt', 'Exempted services (' + g.exRate + '% not charged)', 'exempt', g.exRate, g.base, 0, g.exempt); lines.push([s.date, s.no, s.cust, g.label, g.base, 0, 'Exempt — ' + g.exempt.toFixed(2) + ' not charged']); }
      }
      // Service tax: when paid, or 12 months after the invoice date if still unpaid.
      const svc = c.groups.filter(g => g.kind === 'service');
      if (!svc.length || tot <= 0) continue;
      const anniv = addMonths(s.date, 12);
      const recv = (d, a, why) => { for (const g of svc) { const base = a * g.base / tot, tax = a * g.base * g.rate / 100 / tot; add('service', 'Service tax ' + g.rate + '% — taxable services paid for', 'service', g.rate, base, tax); lines.push([d, s.no, s.cust, g.label, r2(base), r2(tax), why]); } };
      for (const x of s.pays || []) if (inP(x.d) && x.d <= anniv) recv(x.d, num(x.a), 'Payment received');
      for (const x of s.refunds || []) if (inP(x.d) && x.d <= anniv) recv(x.d, -num(x.a), 'Refund (credit note)');
      if (inP(anniv) && typeof s.balAt === 'function') { const b = num(s.balAt(anniv)); if (b > 0.005) recv(anniv, b, 'Unpaid 12 months — tax due anyway'); }
    }
    // Credit / debit notes adjust sales tax in the period they are issued (service tax follows the payments).
    for (const n of notes || []) {
      if (!inP(n.date) || !reg(n.date)) continue;
      const sg = n.kind === 'cn' ? -1 : 1;
      for (const g of calc(n.doc).groups) if (g.kind === 'sales' || g.kind === 'other') {
        add('sales', 'Sales tax ' + g.rate + '% — taxable goods sold', 'sales', g.rate, sg * g.base, sg * g.base * g.rate / 100);
        lines.push([n.date, n.no, n.cust || '', g.label, sg * g.base, sg * g.tax, n.kind === 'cn' ? 'Credit note' : 'Debit note']);
      }
    }
    const out = Object.values(rows).map(x => Object.assign(x, { base: r2(x.base), tax: r2(x.tax), exempt: r2(x.exempt) }))
      .sort((a, b) => ['sales', 'service', 'exempt'].indexOf(a.kind) - ['sales', 'service', 'exempt'].indexOf(b.kind) || b.rate - a.rate);
    const salesTax = r2(out.filter(x => x.kind === 'sales').reduce((t, x) => t + x.tax, 0));
    const serviceTax = r2(out.filter(x => x.kind === 'service').reduce((t, x) => t + x.tax, 0));
    lines.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
    return { rows: out, lines, salesTax, serviceTax, total: r2(salesTax + serviceTax) };
  }

  // Registration check: taxable sales over the last 12 months against a group's threshold.
  function threshold(groupCode, last12) {
    const g = GROUPS.find(x => x[0] === groupCode); if (!g) return null;
    const lim = g[3], v = num(last12);
    if (!lim) return { g, lim, v, k: 'always', pct: 1 };
    const pct = v / lim;
    return { g, lim, v, pct, k: v >= lim ? 'over' : pct >= 0.8 ? 'near' : 'under' };
  }

  const api = { CODES, OTHER, GROUPS, docCode, info, lineCode, hasLineCodes, calc, pdfRows, periodOf, periods, addMonths, sst02, threshold, r2, num };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SST = api;
})(typeof self !== 'undefined' ? self : this);
