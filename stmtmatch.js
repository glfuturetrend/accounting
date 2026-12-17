/* OMNIME ACCOUNTING — Supplier Statement Match.
 * Lines from a supplier's statement against the bills and payments in our books, for one supplier.
 * Pure functions; tests/stmtmatch.test.js checks them with `npm test`.
 *
 * lines: [{i, d, ref, desc, dr, cr, bal, bf}] — dr = the supplier invoiced us (or a debit note),
 *        cr = a payment we made or a credit note from the supplier, bf = brought-forward line.
 * bills: [{id, no, date, tot, pays:[{d, a, r}]}] — our bills from this supplier, tot with SST.
 */
(function (root) {
  'use strict';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  // "INV-0012", "inv 12", "No. 000012" all become "12" after the letters go; keep letters for a fuller key too.
  const key = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const digits = v => String(v || '').replace(/\D/g, '').replace(/^0+/, '');
  function refHit(stRef, stDesc, billNo) {
    const b = key(billNo); if (b.length < 3) return false;
    const s = key(stRef), t = key(stDesc);
    if (s && (s === b || s.endsWith(b) || b.endsWith(s) && s.length >= 4)) return true;
    if (t && t.includes(b)) return true;
    const bd = digits(billNo), sd = digits(stRef);
    return bd.length >= 3 && sd === bd;
  }

  function match(lines, bills, o) {
    o = o || {}; const dayTol = o.dayTol ?? 10, payTol = o.payTol ?? 7;
    const B = (bills || []).map(b => ({ b, used: false }));
    const P = []; B.forEach(x => (x.b.pays || []).forEach((q, qi) => { if (num(q.a) > 0) P.push({ x, q, qi, used: false }); }));
    const X = (lines || []).map(l => Object.assign({}, l));
    // 1) supplier invoices by reference, then by amount and date
    for (const l of X) {
      if (l.bf) { l.k = 'bf'; continue; }
      if (!(l.dr > 0)) continue;
      const m = B.find(y => !y.used && refHit(l.ref, l.desc, y.b.no));
      if (m) { m.used = true; l.bill = m.b; l.df = r2(l.dr - num(m.b.tot)); l.k = Math.abs(l.df) < 0.01 ? 'ok' : 'diff'; }
    }
    for (const l of X) {
      if (l.k || !(l.dr > 0)) continue;
      const c = B.filter(y => !y.used && Math.abs(num(y.b.tot) - l.dr) < 0.006 && Math.abs(days(y.b.date, l.d)) <= dayTol);
      if (c.length === 1) { c[0].used = true; l.bill = c[0].b; l.df = 0; l.k = 'prob'; } else l.k = 'miss';
    }
    // 2) credits: our payments by amount within a week (a reference that names the bill wins), else credit notes / unknown payments
    for (const l of X) {
      if (l.k || !(l.cr > 0)) continue;
      const c = P.filter(y => !y.used && Math.abs(num(y.q.a) - l.cr) < 0.006 && Math.abs(days(y.q.d, l.d)) <= payTol);
      const y = c.find(y => refHit(l.ref, l.desc, y.x.b.no) || (y.q.r && refHit(l.ref, l.desc, y.q.r))) || c.sort((a, b) => Math.abs(days(a.q.d, l.d)) - Math.abs(days(b.q.d, l.d)))[0];
      if (y) { y.used = true; l.pay = y.q; l.bill = y.x.b; l.k = 'ok'; continue; }
      l.k = /\bC\/?N\b|credit\s*note|return|rebate|discount|cn\d/i.test((l.desc || '') + ' ' + (l.ref || '')) ? 'cn' : 'mpay';
      // a bill the payment probably belongs to: named in the line, or the one open bill with exactly that balance
      const open = B.map(y => ({ b: y.b, bal: r2(num(y.b.tot) - (y.b.pays || []).reduce((t, q) => t + num(q.a), 0)) })).filter(y => y.bal > 0.005);
      const named = open.find(y => refHit(l.ref, l.desc, y.b.no) && y.bal >= l.cr - 0.005), same = open.filter(y => Math.abs(y.bal - l.cr) < 0.006);
      if (l.k === 'mpay') l.payFor = (named || (same.length === 1 ? same[0] : null) || {}).b || null;
    }
    // 3) our side within the statement's dates but not on it
    const ds = X.filter(l => l.d).map(l => l.d).sort(), f0 = ds[0] || '', t0 = ds[ds.length - 1] || '';
    const inR = d => d && d >= f0 && d <= t0;
    const ourBills = B.filter(y => !y.used && inR(y.b.date) && num(y.b.tot) > 0.004).map(y => y.b);
    const ourPays = P.filter(y => !y.used && inR(y.q.d)).map(y => ({ d: y.q.d, a: num(y.q.a), r: y.q.r || '', bill: y.x.b }));
    // 4) balances: the supplier's closing figure, and what explains the gap to ours
    // the last running balance printed on the statement; without one, brought-forward + invoices − credits
    const withBal = X.filter(l => !l.bf && l.bal != null && isFinite(l.bal)), bf = X.find(l => l.bf);
    const bfAmt = bf ? (bf.bal != null && isFinite(bf.bal) ? num(bf.bal) : num(bf.dr) - num(bf.cr)) : 0;
    const supClose = withBal.length ? r2(withBal[withBal.length - 1].bal) : r2(bfAmt + X.filter(l => !l.bf).reduce((t, l) => t + num(l.dr) - num(l.cr), 0));
    const sumK = (k, f) => r2(X.filter(l => l.k === k).reduce((t, l) => t + f(l), 0));
    const ex = {
      miss: sumK('miss', l => l.dr), diff: sumK('diff', l => l.df), cn: sumK('cn', l => l.cr), mpay: sumK('mpay', l => l.cr),
      ourBills: r2(ourBills.reduce((t, b) => t + num(b.tot), 0)), ourPays: r2(ourPays.reduce((t, p) => t + p.a, 0))
    };
    ex.total = r2(ex.miss + ex.diff - ex.cn - ex.mpay - ex.ourBills + ex.ourPays);
    const n = { ok: X.filter(l => l.k === 'ok' || l.k === 'prob').length, check: X.filter(l => ['diff', 'miss', 'cn', 'mpay'].includes(l.k)).length };
    return { X, ourBills, ourPays, f0, t0, supClose, bfAmt: bf ? r2(bfAmt) : null, ex, n };
  }

  const api = { match, refHit, key };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.STM = api;
})(typeof self !== 'undefined' ? self : this);
