/* OMNIME ACCOUNTING — Fixed asset register: straight-line depreciation and its effect on the accounts.
 * Pure functions; tests/fixedassets.test.js checks them with `npm test`.
 *
 * Policy (common for Malaysian SMEs): a full month's depreciation in the month the asset is put in use,
 * none in the month it is sold or written off; nothing below the residual value.
 * Some companies charge a whole year in the year of purchase: dep0 is then the first day of that financial year. The months before
 * the asset was in use are charged together with its first month, and every later month is the same.
 *
 * An asset: {id, name, cat, date (in use from), cost, life (years), residual, src, dispDate, proceeds, dispMethod}
 *   src: 'bank' | 'cash' — paid directly when bought
 *        'bill' | 'exp'  — already entered as a supplier bill or an expense (linked; its amount is the cost)
 *        'open'          — owned before the start date; its value is inside the opening balance
 */
(function (root) {
  'use strict';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const mi = d => +String(d).slice(0, 4) * 12 + +String(d).slice(5, 7) - 1; // month index
  const pad = n => String(n).padStart(2, '0');
  const dayBefore = d => { const x = new Date(String(d).slice(0, 10) + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()); };

  const monthly = (a, cost) => { const life = num(a.life); return life > 0 ? Math.max(0, cost - num(a.residual)) / (life * 12) : 0; };
  // Depreciation charged from the in-use month up to and including date d (frozen at the month before disposal).
  function accDep(a, d, cost) {
    if (!a || !a.date || !d || d < a.date) return 0;
    let end = d;
    if (a.dispDate && d >= a.dispDate) end = dayBefore(String(a.dispDate).slice(0, 8) + '01'); // last day of the month before disposal
    const m = Math.max(0, mi(end) - mi(a.dep0 && a.dep0 < a.date ? a.dep0 : a.date) + 1);
    return r2(Math.min(Math.max(0, cost - num(a.residual)), m * monthly(a, cost))); // to the sen, so the balance sheet always balances
  }

  /* Effect of the register on the accounts, as at date `a` (cumulative) — and depreciation / gains in a period.
   * ctx: {obDate, costOf(asset) → cost, acqOf(asset) → date the cost entered the books}
   *   bank/cash: the asset date; bill: the bill date; exp: the expense's invoice date; open: none (in the opening balance). */
  function effect(list, ctx, a) {
    const ob = ctx.obDate || '', obPrev = ob ? dayBefore(ob) : '';
    let nbv = 0, cash = 0, cashHand = 0, re = 0, dep = 0, gains = 0;
    for (const x of list || []) {
      const cost = num(ctx.costOf(x)), open = x.src === 'open', disp = x.dispDate && x.dispDate <= a;
      if (open) {
        if (!ob || a < ob) continue;                       // before the start date it is all in the opening figure
        const base = accDep(x, obPrev, cost), at = disp ? accDep(x, x.dispDate, cost) : accDep(x, a, cost), d = at - base;
        dep += d; re -= d;
        if (disp) { const left = cost - at, pr = num(x.proceeds); nbv -= cost - base; gains += pr - left; re += pr - left; cash += pr; if (x.dispMethod === 'Cash') cashHand += pr; }
        else nbv -= d;                                     // reduces the opening figure
        continue;
      }
      const acq = ctx.acqOf(x); if (!acq || acq > a) continue;
      const at = disp ? accDep(x, x.dispDate, cost) : accDep(x, a, cost);
      dep += at; re -= at;
      if (x.src === 'bank' || x.src === 'cash') { cash -= cost; if (x.src === 'cash') cashHand -= cost; }
      else re += cost;                                     // the bill / expense was charged to profit; it is capital instead
      if (disp) { const left = cost - at, pr = num(x.proceeds); gains += pr - left; re += pr - left; cash += pr; if (x.dispMethod === 'Cash') cashHand += pr; }
      else nbv += cost - at;
    }
    return { nbv: r2(nbv), cash: r2(cash), cashHand: r2(cashHand), re: r2(re), dep: r2(dep), gains: r2(gains) };
  }
  // Depreciation and disposal gains for a period [f, t].
  function period(list, ctx, f, t) {
    const e1 = effect(list, ctx, t), e0 = effect(list, ctx, dayBefore(f));
    return { dep: r2(e1.dep - e0.dep), gains: r2(e1.gains - e0.gains) };
  }
  // One line per asset for the register page, as at date d.
  function row(x, ctx, d, f) {
    const cost = num(ctx.costOf(x)), acc = accDep(x, d, cost), disp = !!(x.dispDate && x.dispDate <= d);
    const pd = f ? r2(acc - accDep(x, dayBefore(f), cost)) : 0;
    return { cost: r2(cost), acc: r2(acc), nbv: disp ? 0 : r2(cost - acc), perMonth: r2(monthly(x, cost)), perYear: r2(monthly(x, cost) * 12), dep: pd, disposed: disp,
      gain: disp ? r2(num(x.proceeds) - (cost - accDep(x, x.dispDate, cost))) : 0, fullyDep: !disp && cost - acc - num(x.residual) < 0.005 && cost > 0 };
  }

  /* One line of the depreciation schedule for the period [f, t]: cost and depreciation brought forward, movements, carried forward.
   * The charge is the one in Profit & Loss (see effect), so the lines add up to it. */
  function schedule(x, ctx, f, t) {
    const cost = r2(num(ctx.costOf(x))), acq = x.src === 'open' ? x.date : ctx.acqOf(x), out = x.dispDate || '';
    const inBooks = !!acq && acq <= t && !(out && out < f) && cost > 0;
    if (!inBooks) return { inBooks, costBf: 0, add: 0, costOut: 0, costCf: 0, depBf: 0, dep: 0, depOut: 0, depCf: 0, nbv: 0 };
    const sold = !!out && out <= t, before = acq < f, at = r2(accDep(x, sold ? out : t, cost)), dep = period([x], ctx, f, t).dep;
    return { inBooks, costBf: before ? cost : 0, add: before ? 0 : cost, costOut: sold ? cost : 0, costCf: sold ? 0 : cost,
      depBf: r2(at - dep), dep, depOut: sold ? at : 0, depCf: sold ? 0 : at, nbv: sold ? 0 : r2(cost - at) };
  }
  const CATS = [['Land', 0], ['Buildings', 50], ['Renovation', 10], ['Plant & machinery', 10], ['Motor vehicles', 5], ['Office equipment', 5], ['Computers & software', 3], ['Furniture & fittings', 10], ['Tools', 3], ['Other', 5]];
  const api = { accDep, effect, period, row, schedule, monthly, CATS, dayBefore, r2, num };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FA = api;
})(typeof self !== 'undefined' ? self : this);
