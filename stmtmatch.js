/* OMNIME ACCOUNTING — Supplier Statement Match.
 * Lines from a supplier's statement against the bills and payments in our books, for one supplier.
 * Pure functions; tests/stmtmatch.test.js checks them with `npm test`.
 *
 * lines: [{i, d, ref, desc, dr, cr, bal, bf}] — dr = the supplier invoiced us (or a debit note),
 *        cr = a payment we made or a credit note from the supplier, bf = brought-forward line.
 *        A line with both = an invoice and what was paid on it (a list of unpaid invoices: o.open, o.asAt = its date).
 * bills: [{id, no, date, tot, pays:[{d, a, r}]}] — our bills from this supplier, tot with SST.
 *        A credit note from the supplier is a bill with cn:1 and a minus tot; forb = the id of the bill it is taken off.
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

  const CNT = /\bC\/?N\b|credit\s*note|return|rebate|discount|cn\d/i;
  function match(lines, bills, o) {
    o = o || {}; const dayTol = o.dayTol ?? 10, payTol = o.payTol ?? 7;
    const B = (bills || []).map(b => ({ b, used: false }));
    // P = what we paid; a minus one is a credit used in that payment. RF = money the supplier paid back.
    const P = [], RF = [], isRf = q => !!q.rf || (num(q.a) < 0 && /^Refund /.test(q.r || ''));
    B.forEach(x => (x.b.pays || []).forEach((q, qi) => { if (isRf(q)) RF.push({ x, q, used: false }); else if (num(q.a)) P.push({ x, q, qi, used: false }); }));
    // one payment can cover several bills (same payment number and date): the supplier shows it as one amount
    const groups = () => { const G = new Map(); P.forEach((y, i) => { if (y.used) return; const k = y.q.no ? y.q.no + '|' + y.q.d : '#' + i; G.set(k, [...(G.get(k) || []), y]); }); return [...G.values()].map(ys => ({ ys, a: r2(ys.reduce((t, y) => t + num(y.q.a), 0)), d: ys[0].q.d })); };
    const X = (lines || []).map(l => Object.assign({}, l)), ds = X.filter(l => l.d).map(l => l.d).sort(), end = ds[ds.length - 1] || '';
    const open = !!o.open || X.some(l => !l.bf && l.dr > 0 && l.cr > 0), f0 = ds[0] || '', t0 = open && o.asAt && o.asAt > end ? o.asAt : end;
    // credit notes taken off one bill (not one that was paid back, or used in the payment of other bills)
    const onBill = (y, m) => y.b.cn && y.b.forb && y.b.forb === m.b.id && !(y.b.pays || []).length;
    const cnOf = m => B.filter(y => onBill(y, m) && !y.used && y.b.date <= t0);
    // what they show as paid on an invoice against our payments (and credit notes) for that bill
    const part = (l, m) => {
      if (!(l.cr > 0)) return; const ps = P.filter(y => y.x === m && !y.used && y.q.d <= t0), cs = cnOf(m), our = r2(ps.reduce((t, y) => t + num(y.q.a), 0) - cs.reduce((t, y) => t + num(y.b.tot), 0));
      ps.forEach(y => { y.used = true; }); cs.forEach(y => { y.used = true; }); l.our = our; l.pd = r2(l.cr - our); if (Math.abs(l.pd) >= 0.01 && l.k !== 'diff') l.k = 'part';
    };
    // 1) supplier invoices by reference, then by amount and date
    for (const l of X) {
      if (l.bf) { l.k = 'bf'; continue; }
      if (!(l.dr > 0)) continue;
      const m = B.find(y => !y.used && !y.b.cn && refHit(l.ref, l.desc, y.b.no));
      if (m) { m.used = true; l.bill = m.b; l.df = r2(l.dr - num(m.b.tot)); l.k = Math.abs(l.df) < 0.01 ? 'ok' : 'diff'; part(l, m); }
    }
    for (const l of X) {
      if (l.k || !(l.dr > 0)) continue;
      const c = B.filter(y => !y.used && Math.abs(num(y.b.tot) - l.dr) < 0.006 && Math.abs(days(y.b.date, l.d)) <= dayTol);
      if (c.length === 1) { c[0].used = true; l.bill = c[0].b; l.df = 0; l.k = 'prob'; part(l, c[0]); continue; }
      const rf = RF.find(y => !y.used && Math.abs(num(y.q.a) + l.dr) < 0.006 && Math.abs(days(y.q.d, l.d)) <= payTol);
      if (rf) { rf.used = true; l.pay = rf.q; l.bill = rf.x.b; l.rf = true; l.k = 'ok'; } else l.k = 'miss';
    }
    // 2) credits: our payments by amount within a week (a reference that names the bill wins), else credit notes / unknown payments
    for (const l of X) {
      if (l.k || !(l.cr > 0)) continue;
      // a credit note we have: by its number, or by amount and date when the line says it is a credit
      const isCn = CNT.test((l.desc || '') + ' ' + (l.ref || '')), cn = B.filter(y => y.b.cn && !y.used), hit = cn.find(y => refHit(l.ref, l.desc, y.b.no)) || (isCn ? cn.find(y => Math.abs(num(y.b.tot) + l.cr) < 0.006 && Math.abs(days(y.b.date, l.d)) <= dayTol) : null);
      if (hit && Math.abs(num(hit.b.tot) + l.cr) < 0.006) { hit.used = true; l.cnt = hit.b; l.k = 'ok'; continue; }
      const near = (a, d) => Math.abs(a - l.cr) < 0.006 && Math.abs(days(d, l.d)) <= payTol;
      const g = groups().filter(z => z.ys.length > 1 && near(z.a, z.d)), z = g.find(z => z.ys.some(y => refHit(l.ref, l.desc, y.q.no) || refHit(l.ref, l.desc, y.x.b.no) || (y.q.r && refHit(l.ref, l.desc, y.q.r))));
      const c = P.filter(y => !y.used && near(num(y.q.a), y.q.d));
      if (z || (g.length && !c.length)) { const w = (z || g[0]).ys; w.forEach(y => { y.used = true; }); l.pay = w[0].q; l.bill = w.find(y => num(y.q.a) > 0).x.b; l.bills = w.filter(y => num(y.q.a) > 0).map(y => y.x.b); l.k = 'ok'; continue; }
      const y = c.find(y => refHit(l.ref, l.desc, y.x.b.no) || (y.q.r && refHit(l.ref, l.desc, y.q.r))) || c.sort((a, b) => Math.abs(days(a.q.d, l.d)) - Math.abs(days(b.q.d, l.d)))[0];
      if (y) { y.used = true; l.pay = y.q; l.bill = y.x.b; l.k = 'ok'; continue; }
      l.k = isCn ? 'cn' : 'mpay';
      // a bill the payment probably belongs to: named in the line, or the one open bill with exactly that balance
      const open = B.map(y => ({ b: y.b, bal: r2(num(y.b.tot) - (y.b.pays || []).reduce((t, q) => t + num(q.a), 0) + B.filter(z => onBill(z, y)).reduce((t, z) => t + num(z.b.tot), 0)) })).filter(y => y.bal > 0.005);
      const named = open.find(y => refHit(l.ref, l.desc, y.b.no) && y.bal >= l.cr - 0.005), same = open.filter(y => Math.abs(y.bal - l.cr) < 0.006);
      if (l.k === 'mpay') l.payFor = (named || (same.length === 1 ? same[0] : null) || {}).b || null;
    }
    // 3) our side within the statement's dates but not on it
    const inR = d => d && (open || d >= f0) && d <= t0;
    // a list of unpaid invoices leaves out the bills we have paid in full: nothing to report there
    if (open) B.forEach(y => { if (y.used) return; const ps = P.filter(z => z.x === y && z.q.d <= t0), cs = cnOf(y); if (ps.length + cs.length && Math.abs(ps.reduce((t, z) => t + num(z.q.a), 0) - cs.reduce((t, z) => t + num(z.b.tot), 0) - num(y.b.tot)) < 0.006) { y.used = true; ps.forEach(z => { z.used = true; }); cs.forEach(z => { z.used = true; }); } });
    const ourBills = B.filter(y => !y.used && inR(y.b.date) && num(y.b.tot) > 0.004).map(y => y.b);
    const ourCns = B.filter(y => !y.used && y.b.cn && inR(y.b.date) && num(y.b.tot) < -0.004 && !(y.b.pays || []).some(isRf)).map(y => y.b);
    const ourPays = groups().filter(z => inR(z.d) && Math.abs(z.a) > 0.004).map(z => { const y = z.ys.find(y => num(y.q.a) > 0) || z.ys[0]; return { d: z.d, a: z.a, r: y.q.r || '', bill: y.x.b, ...(z.ys.length > 1 ? { bills: z.ys.filter(y => num(y.q.a) > 0).map(y => y.x.b) } : {}) }; });
    // 4) balances: the supplier's closing figure, and what explains the gap to ours
    // the last running balance printed on the statement; without one, brought-forward + invoices − credits
    const withBal = X.filter(l => !l.bf && l.bal != null && isFinite(l.bal)), bf = X.find(l => l.bf);
    const bfAmt = bf ? (bf.bal != null && isFinite(bf.bal) ? num(bf.bal) : num(bf.dr) - num(bf.cr)) : 0;
    const supClose = withBal.length ? r2(withBal[withBal.length - 1].bal) : r2(bfAmt + X.filter(l => !l.bf).reduce((t, l) => t + num(l.dr) - num(l.cr), 0));
    const sumK = (k, f) => r2(X.filter(l => l.k === k).reduce((t, l) => t + f(l), 0));
    const ex = {
      miss: sumK('miss', l => l.dr - num(l.cr)), diff: sumK('diff', l => l.df), cn: sumK('cn', l => l.cr), mpay: r2(sumK('mpay', l => l.cr) + X.reduce((t, l) => t + Math.max(0, num(l.pd)), 0)),
      ourBills: r2(ourBills.reduce((t, b) => t + num(b.tot), 0)), ourCns: r2(-ourCns.reduce((t, b) => t + num(b.tot), 0)), ourPays: r2(ourPays.reduce((t, p) => t + p.a, 0) + X.reduce((t, l) => t + Math.max(0, -num(l.pd)), 0))
    };
    ex.total = r2(ex.miss + ex.diff - ex.cn - ex.mpay - ex.ourBills + ex.ourCns + ex.ourPays);
    const n = { ok: X.filter(l => l.k === 'ok' || l.k === 'prob').length, check: X.filter(l => ['diff', 'part', 'miss', 'cn', 'mpay'].includes(l.k)).length };
    return { X, ourBills, ourCns, ourPays, f0, t0, supClose, bfAmt: bf ? r2(bfAmt) : null, ex, n };
  }

  const api = { match, refHit, key };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.STM = api;
})(typeof self !== 'undefined' ? self : this);
