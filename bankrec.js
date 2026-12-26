/* OMNIME ACCOUNTING — Bank Reconciliation.
 * Which receipts and payments in our books are already on the bank statement, and does the rest explain the difference.
 * Pure functions; tests/bankrec.test.js checks them with `npm test`.
 *
 * moves: [{d, a, src, ref, id, no, g}] — every bank entry in the books for one account (a: + money in, − money out);
 *        no = the PV / receipt number of a payment; g = entries that left the bank as one amount for another reason
 *        (a loan instalment and its interest). One payment for several bills is one line on the statement.
 * items: the same, one per line on a statement, each with a key k: it stays the same when a voucher gets a new number,
 *        and changes when the date or amount changes, so that entry is checked again.
 */
(function (root) {
  'use strict';
  const r2 = x => Math.round((Number(x) + (x < 0 ? -1e-9 : 1e-9)) * 100) / 100;
  const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

  function items(moves) {
    const G = new Map(), out = [];
    for (const m of moves || []) {
      const a = r2(m.a); if (!m.d || Math.abs(a) < 0.005) continue;
      const gk = m.g ? 'g|' + m.g + '|' + m.d : m.no ? 'n|' + m.no + '|' + m.d : '', g = gk && G.get(gk);
      if (g) { g.a = r2(g.a + a); g.n++; if (m.id && m.id < g.id) g.id = m.id; if (m.no && !g.no) g.no = m.no; if (m.ref && !g.refs.includes(m.ref)) g.refs.push(m.ref); if (!g.srcs.includes(m.src)) g.srcs.push(m.src); continue; }
      const x = { d: m.d, a, n: 1, no: m.no || '', id: m.id || '', refs: m.ref ? [m.ref] : [], srcs: [m.src || ''] };
      if (gk) G.set(gk, x);
      out.push(x);
    }
    const seen = {};
    const L = out.filter(x => Math.abs(x.a) > 0.004).map(x => {
      let k = (x.id || x.no) + '|' + x.d + '|' + x.a.toFixed(2);
      seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) k += '~' + seen[k];
      return { k, d: x.d, a: x.a, n: x.n, no: x.no, ref: x.refs.join(', '), src: x.srcs.join(' · ') };
    });
    return L.sort((p, q) => p.d < q.d ? -1 : p.d > q.d ? 1 : 0);
  }

  /* Statement lines [{i, d, desc, a}] against items: same amount, first within 3 days, then entered in our books up to
   * 20 days before the bank shows it (a cheque banked in late; less than a month, so this month's rent is never taken for
   * last month's). old: keys already seen on an earlier statement — these are not used for the late ones. Returns {hit: Map(line i -> item k), miss: [lines]}. */
  function match(lines, its, old) {
    const used = new Set(), hit = new Map(), L = (lines || []).slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.i - b.i);
    const named = (l, x) => { const t = String(l.desc || '').toUpperCase(); return [x.no, ...String(x.ref || '').split(', '), x.src.replace(/^(Received from|Paid to|Refund from) /, '').slice(0, 8)].some(s => String(s || '').trim().length > 3 && t.includes(String(s).trim().toUpperCase())); };
    for (const [before, after] of [[3, 3], [20, 3]]) for (const l of L) {
      if (hit.has(l.i)) continue; let best = null;
      for (const x of its) {
        if (used.has(x.k) || (before > 3 && old && old.has(x.k)) || Math.abs(r2(x.a - l.a)) > 0.005) continue;
        const g = days(l.d, x.d); if (g > before || g < -after) continue;
        const s = Math.abs(g) - (named(l, x) ? 100 : 0); if (!best || s < best.s) best = { x, s };
      }
      if (best) { used.add(best.x.k); hit.set(l.i, best.x.k); }
    }
    return { hit, miss: L.filter(l => !hit.has(l.i)) };
  }

  /* stmt: balance on the statement; book: balance in our books on the same day; on: the keys seen on the statement. */
  function sum(stmt, book, its, on) {
    const off = its.filter(x => !on.has(x.k)), inn = off.filter(x => x.a > 0), out = off.filter(x => x.a < 0), t = A => r2(A.reduce((s, x) => s + x.a, 0));
    const i = t(inn), o = t(out), should = stmt == null ? null : r2(stmt + i + o);
    return { inn, out, i, o, should, book: r2(book), dif: should == null ? null : r2(should - book), ok: should != null && Math.abs(r2(should - book)) < 0.005 };
  }

  const api = { items, match, sum, days };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BRC = api;
})(typeof self !== 'undefined' ? self : this);
