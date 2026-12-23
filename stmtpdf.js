/* OMNIME ACCOUNTING — reads a supplier's statement that came as a PDF (or a scan / photo).
 * In:  pages = [[{x, y, w, h, s}]] — pieces of text with their place on the page (y goes down), from pdf.js or the
 *      on-device text reader. Out: the statement's lines, ready for stmtmatch.js.
 * Works from the table heading (Date, Doc No, Debit, Credit, Balance …) and checks every line against the running
 * balance printed on the statement. Pure functions; tests/stmtpdf.test.js checks them with `npm test`.
 */
(function (root) {
  'use strict';
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, same = (a, b) => Math.abs(a - b) < 0.006;
  const MON = { jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, ogs: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12 };
  const AMT = /^\(?\s*-?\s*(?:RM|MYR)?\s*-?\s*(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\s*\)?\s*(?:[+-]|CR|DR)?\.?$/i;
  const isAmt = s => AMT.test(s);
  // CR, brackets or a minus = the supplier owes us
  const val = s => { const n = parseFloat(s.replace(/[^\d.]/g, '').replace(/\.$/, '')) || 0; return /^\(|\)$|^\s*(?:RM|MYR)?\s*-|-\s*$|CR\.?$/i.test(s.trim()) ? -n : n; };

  function mkDate(y, m, d) {
    y = +y; m = +m; d = +d; if (y < 100) y += 2000; if (m > 12 && d <= 12) { const t = m; m = d; d = t; }
    if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  // A date at the start of a piece of text → {iso, n: letters used}. ref = the statement's own date, for dates printed without a year.
  function dateAt(s, ref) {
    let m, iso;
    if ((m = s.match(/^(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})(?!\d)/)) && (iso = mkDate(m[1], m[2], m[3]))) return { iso, n: m[0].length };
    if ((m = s.match(/^(\d{1,2})\s?[-\/.]\s?(\d{1,2})\s?[-\/.]\s?(20\d{2}|\d{2})(?![\d,.])/)) && (iso = mkDate(m[3], m[2], m[1]))) return { iso, n: m[0].length };
    if ((m = s.match(/^(\d{1,2})[\s\-\/.]*([A-Za-z]{3,9})[\s\-\/.,']*(20\d{2}|\d{2})(?![\d,.])/)) && MON[m[2].slice(0, 3).toLowerCase()] && (iso = mkDate(m[3], MON[m[2].slice(0, 3).toLowerCase()], m[1]))) return { iso, n: m[0].length };
    if ((m = s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})(?!\d)/)) && MON[m[1].slice(0, 3).toLowerCase()] && (iso = mkDate(m[3], MON[m[1].slice(0, 3).toLowerCase()], m[2]))) return { iso, n: m[0].length };
    let mo, d;
    if ((m = s.match(/^(\d{1,2})[\s\-]?([A-Za-z]{3})(?![A-Za-z\d])/)) && MON[m[2].toLowerCase()]) { d = m[1]; mo = MON[m[2].toLowerCase()]; }
    else if ((m = s.match(/^(\d{1,2})[\/\-](\d{1,2})$/)) && +m[2] <= 12) { d = m[1]; mo = +m[2]; } else return null;
    const y = ref ? +ref.slice(0, 4) - (mo > +ref.slice(5, 7) ? 1 : 0) : new Date().getFullYear();
    return (iso = mkDate(y, mo, d)) ? { iso, n: m[0].length } : null;
  }

  // Scans: put right what the reader commonly gets wrong in a figure or a date (O for 0, l for 1, a comma for the decimal point).
  function fixScan(s) {
    s = s.replace(/[|_~“”"‘’]+/g, '').trim(); if (!/\d/.test(s)) return s;
    const t = s.replace(/[OoQ]/g, '0').replace(/[lI!]/g, '1').replace(/\s+/g, '');
    const m = t.match(/^(\(?-?(?:RM)?)(\d{1,3}(?:[.,]\d{3})*|\d+)[.,](\d{2})(\)?-?(?:CR|DR)?)$/i);
    if (m) return m[1] + m[2].replace(/\./g, ',') + '.' + m[3] + m[4];
    if (/^\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}$/.test(t)) return t;
    return s;
  }

  /* ---- pieces of text → lines of cells ---- */
  const frag = (a, b) => /^[\d,]+$/.test(a) && /^(\.\d{0,2}|,\d{0,3}|\.|,)$/.test(b) || /^[\d,]*\.$/.test(a) && /^\d{1,2}$/.test(b) || /^[\d]*,$/.test(a) && /^\d{3}$/.test(b);
  function toLines(pages, scan) {
    const out = [];
    (pages || []).forEach((its, p) => {
      let P = [];
      for (const it of its) {
        const s = String(it.s || ''); if (!s.trim()) continue;
        const h = it.h > 0 ? it.h : 9, cw = (it.w || 0) / s.length;
        // a whole row written as one text with spaces between the columns
        if (/\S\s{2,}\S/.test(s)) { const re = /\S+(?:\s\S+)*/g; let m; while ((m = re.exec(s))) P.push({ x: it.x + m.index * cw, y: it.y, w: m[0].length * cw, h, s: m[0] }); }
        else { const lead = s.length - s.trimStart().length; P.push({ x: it.x + lead * cw, y: it.y, w: s.trim().length * cw, h, s: s.trim() }); }
      }
      P.sort((a, b) => a.y - b.y || a.x - b.x);
      const G = [];
      for (const it of P) {
        const tol = Math.max(2.5, it.h * (scan ? 0.5 : 0.35)), l = G.slice(-6).reverse().find(z => Math.abs(z.y - it.y) <= tol);
        if (!l) { G.push({ y: it.y, h: it.h, p, its: [it] }); continue; }
        if (!l.its.some(o => o.s === it.s && Math.abs(o.x - it.x) < 1.2)) l.its.push(it); // the same text drawn twice = bold
      }
      for (const l of G) {
        l.its.sort((a, b) => a.x - b.x); const tk = [];
        for (const it of l.its) {
          const a = tk[tk.length - 1], gap = a ? it.x - (a.x + a.w) : 99, b = it.s;
          const glue = a && (frag(a.s, b) && gap < it.h * 0.35 || gap < it.h * 0.13 && !(isAmt(a.s) && isAmt(b)) ? '' :
            isAmt(a.s) && /^(CR|DR)$/i.test(b) && gap < it.h ? ' ' : /^\d{1,2}[ -]?[A-Za-z]{3,9}$/.test(a.s) && /^(20)?\d{2}$/.test(b) && gap < it.h * 0.8 ? ' ' :
            gap < it.h * (scan ? 0.95 : 0.7) && !isAmt(a.s) && !isAmt(b) && !dateAt(a.s) ? ' ' : null);
          if (a && glue !== null) { a.s += glue + b; a.w = it.x + it.w - a.x; } else tk.push({ x: it.x, w: it.w, s: b });
        }
        l.tk = [];
        for (const t of tk) {
          if (scan) t.s = fixScan(t.s); if (!t.s || /^[-–—_=.*:|\s]+$/.test(t.s)) continue; // ruled lines and empty-cell dashes
          const d = dateAt(t.s), cw = t.w / t.s.length;
          if (!d || d.n >= t.s.length || !/\s/.test(t.s[d.n])) { l.tk.push(t); continue; }
          // "01/12/2026 IV-00012 …" in one piece: the date apart, and the figures at the end apart
          l.tk.push({ x: t.x, w: d.n * cw, s: t.s.slice(0, d.n) });
          let rest = t.s.slice(d.n), at = d.n; const end = []; let m;
          while ((m = rest.match(/\s((?:RM\s*)?\(?-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\)?(?:\s?(?:CR|DR)|-)?)\s*$/i))) { end.unshift({ x: t.x + (at + m.index + 1) * cw, w: m[1].length * cw, s: m[1] }); rest = rest.slice(0, m.index); }
          if (rest.trim()) { const k = rest.length - rest.trimStart().length; l.tk.push({ x: t.x + (at + k) * cw, w: rest.trim().length * cw, s: rest.trim() }); }
          l.tk.push(...end);
        }
        l.text = l.tk.map(t => t.s).join(' '); if (l.tk.length) out.push(l);
      }
    });
    return out;
  }

  /* ---- the table heading ---- */
  const HD = new RegExp([
    '(?<no>(?:due|maturity)\\s*date|credit\\s*(?:terms?|limit|days?)|terms?|over\\s*due|\\bage\\b|\\bdays\\b|po\\s*no\\.?|p/o\\s*(?:no\\.?)?|cheque\\s*no\\.?|discount|\\btax\\b|\\bsst\\b|currency|\\bpage\\b)',
    '(?<date>(?:(?:doc\\w*|inv\\w*|trans\\w*|trx|posting|bill)\\.?\\s*)?(?:date|tarikh))',
    '(?<dr>debit(?:\\s*(?:note|am\\w*))?|\\bdr\\b|(?:invoiced?|billed|original|orig\\.?|bill)\\s*(?:am\\w+|value)|invoiced|charges?|purchases?)',
    '(?<cr>(?:c|k)redit(?:\\s*(?:note|am\\w*))?|\\bcr\\b|(?:am\\w+\\s*)?paid(?:\\s*am\\w+)?|payments?(?:\\s*am\\w+)?|receipts?|received|settled|knock(?:ed)?\\s*off|bayaran)',
    '(?<bal>(?:running|accum\\w*\\.?|outstanding|closing|net)?\\s*(?:balance|baki)(?:\\s*(?:due|am\\w+))?|outstanding(?:\\s*am\\w+)?|am\\w+\\s*(?:due|outstanding|owing)|\\bbal\\b|cumulative)',
    '(?<ref>(?:(?:your|our|cust\\w*)\\s*)?ref\\w*\\.?(?:\\s*(?:no\\.?|num\\w*))?|(?:inv\\w*|doc\\w*|bills?|voucher|trans\\w*|trx)\\.?\\s*(?:no\\b\\.?|num\\w*|#)|no\\.?\\s*(?:dok\\w*|doc\\w*|inv\\w*|ruj\\w*|bil\\b)|rujukan|invoices?|dokumen|documents?|\\bdoc\\b|\\bno\\b\\.?)',
    '(?<desc>descr\\w*|details?|particulars?|remarks?|keterangan|butir\\w*|transactions?|\\btype\\b|narrat\\w*)',
    '(?<amt>am(?:oun)?ts?\\b|amaun|jumlah|\\btotal\\b)'].join('|'), 'gi');
  function headCells(tk) {
    const out = [];
    for (const t of tk) {
      const cw = t.w / t.s.length; let m, hit = false; HD.lastIndex = 0;
      while ((m = HD.exec(t.s))) { if (!m[0].trim()) { HD.lastIndex++; continue; } const lead = m[0].length - m[0].trimStart().length, k = Object.keys(m.groups).find(g => m.groups[g] !== undefined); out.push({ k, s: m[0].trim(), x: t.x + (m.index + lead) * cw, w: m[0].trim().length * cw }); hit = true; }
      if (!hit) out.push({ k: 'no', s: t.s, x: t.x, w: t.w });
    }
    return out;
  }
  const headScore = c => { const k = new Set(c.map(z => z.k)); k.delete('no'); return k.has('date') && (k.has('dr') || k.has('cr') || k.has('bal') || k.has('amt')) && k.size >= 3 ? k.size : 0; };
  const plain = l => !l.tk.some(t => isAmt(t.s) || dateAt(t.s));
  function stack(a, b) { // a heading printed on two lines: "Invoice" above "Date"
    const used = new Set(), out = [];
    for (const t of a.tk) { const under = b.tk.filter(u => !used.has(u) && Math.min(t.x + t.w, u.x + u.w) - Math.max(t.x, u.x) > 0); under.forEach(u => used.add(u)); const all = [t, ...under], x = Math.min(...all.map(u => u.x)); out.push({ x, w: Math.max(...all.map(u => u.x + u.w)) - x, s: all.map(u => u.s).join(' ') }); }
    b.tk.forEach(u => { if (!used.has(u)) out.push(u); }); return out.sort((p, q) => p.x - q.x);
  }
  function findHeads(L) {
    const H = []; let top = 0;
    L.forEach((l, i) => {
      if (!plain(l)) return; let cells = headCells(l.tk), sc = headScore(cells), last = i; const n = L[i + 1];
      if (n && n.p === l.p && n.y - l.y < l.h * 2 && plain(n)) { const c2 = headCells(stack(l, n)), s2 = headScore(c2), c1 = headCells(n.tk), nos = c => c.filter(z => z.k === 'no').length;
        // "Page : 1 of 1" just above the heading is not part of it
        if (headScore(c1) >= s2 && (/[\d:]/.test(l.text) || nos(c2) > nos(c1))) { if (sc) H.push({ i, last, sc, cells, p: l.p }); top = Math.max(top, sc); return; }
        if (s2 > sc || s2 === sc && sc && c2.filter(c => c.k === 'no').length < cells.filter(c => c.k === 'no').length) { cells = c2; sc = s2; last = i + 1; } }
      if (sc) { H.push({ i, last, sc, cells, p: l.p }); top = Math.max(top, sc); }
    });
    return H.filter(h => h.sc >= Math.max(3, top - 1) && !H.some(o => o !== h && o.p === h.p && (o.sc > h.sc || o.sc === h.sc && o.i < h.i)));
  }
  const gapTo = (t, c) => Math.min(Math.abs(t.x + t.w - c.x - c.w), Math.abs(t.x + t.w / 2 - c.x - c.w / 2), Math.abs(t.x - c.x));
  const nearest = (t, cs) => cs.reduce((b, c) => { const g = gapTo(t, c); return !b || g < b.g ? { c, g } : b; }, null);

  /* ---- lines → the statement's transactions ---- */
  const BF = /\bb\s?\/\s?f\b|\bbf\b|brought\s*(?:forward|down)|opening\s*bal|balance\s*(?:forward|as\s*at)|(?:previous|last)\s*(?:month\s*)?balance|baki\s*(?:awal|mula|dibawa)/i;
  const CF = /\bc\s?\/\s?f\b|carried\s*(?:forward|down)|closing\s*bal|baki\s*akhir/i;
  const TOT = /\b(?:sub\s*-?\s*|grand\s*)?total\b|jumlah|\b(?:amount|balance)\s*(?:due|payable|outstanding)\b|please\s*pay|\bage?ing\b/i;
  const PAID = /pay(?:ment|mt)?\b|paid|receipt|received|credit\s*note|\bC\/?N\b|refund|rebate|contra|return|bayaran|knock/i, PAIDREF = /^(?:OR|CN|RC|RV|PV|PR|C\/N)[\s\-\/]?\d/i;
  const DOCNO = /(?:^|[\s:#(])([A-Z]{1,6}[-\/ ]?\d[\w\-\/]*|\d{4,}[\w\-\/]*)/i;
  // "IV-00012 SALES" → the number, and the words after it
  // scans: "1V-00012" and "1NV-…" are IV and INV
  const refFix = s => s.replace(/^[1l|!](?=IN?V[-\/ ]?\d)/, '').replace(/^[1l|!](?=N?V[-\/ ]?\d)/, 'I');
  // … and a number whose letters are garbled takes the letters of the other numbers on the page ("1vV-00108" beside "IV-00101")
  function refsFix(rows) {
    const seen = {}; rows.forEach(r => { r.ref = refFix(r.ref); const m = r.ref.match(/^([A-Z]{2,5})[-\/]?\d/); if (m) seen[m[1]] = (seen[m[1]] || 0) + 1; });
    rows.forEach(r => { const m = r.ref.match(/^([^-\/\s]{1,6})([-\/]\d.*)$/); if (!m || /^[A-Z]+$/.test(m[1])) return; const up = m[1].toUpperCase(), k = Object.keys(seen).filter(p => Math.abs(p.length - up.length) < 2 && [...p].some(c => up.includes(c))).sort((a, b) => seen[b] - seen[a])[0]; if (k) r.ref = k + m[2]; });
  }
  function splitRef(s) { const w = s.split(/\s+/), i = w.findIndex(z => /\d/.test(z)); return i < 0 || i > 2 ? [s, ''] : [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]; }

  function read(L, heads, asAt) {
    const rows = [], tail = []; let cur = null, hold = null, lastD = '', cols = null, bfSeen = false, more = 0;
    const first = heads.length ? heads[0] : null; if (first) cols = first.cells;
    const setCols = c => { // more than one of a kind: the first Date and Ref count
      const seen = {}, refs = c.filter(z => z.k === 'ref'), main = refs.find(z => /(?:inv|do[ck]|bill|trans|trx|voucher).*(?:n|#)|no.*(?:inv|do[ck]|bil)/i.test(z.s) && !/^(?:invoices?|documents?|dokumen)$/i.test(z.s)) || refs.find(z => /doc|dok|inv/i.test(z.s)) || refs.find(z => !/^no\b|your|cust/i.test(z.s)) || refs[0];
      return c.map(z => { let k = z.k; if (k === 'ref' && z !== main) k = 'no'; if (k === 'date' && seen.date) k = 'no'; seen[k] = 1; return Object.assign({}, z, { k }); });
    };
    // "Invoice" over a column of figures is an amount, not a number
    if (cols && !cols.some(c => c.k === 'dr' && !/note/i.test(c.s) || c.k === 'amt')) { const c = cols.find(z => z.k === 'ref' && /^invoices?$/i.test(z.s)); if (c) { let a = 0, b = 0; L.slice(first.last + 1).forEach(l => { if (l.tk.some(t => dateAt(t.s))) l.tk.forEach(t => { if (nearest(t, cols).c === c) isAmt(t.s) ? a++ : b++; }); }); if (a > b) c.k = 'dr'; } }
    const inv = cols && cols.find(c => c.k === 'dr' && /^invoices?$/i.test(c.s)); if (cols) cols = setCols(cols);
    const figs = l => { (l.text.match(/(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?!\d)/g) || []).forEach(v => tail.push(val(v))); };
    const add = (d, tk, l, inherit) => {
      const A = tk.filter(t => isAmt(t.s)), T = tk.filter(t => !isAmt(t.s)), r = { d, ref: '', desc: '', dr: 0, cr: 0, bal: null, amt: null, bals: [], text: l.text };
      if (cols) {
        const tc = cols.filter(c => ['ref', 'desc', 'no', 'date'].includes(c.k)), mc = cols.filter(c => ['dr', 'cr', 'bal', 'amt', 'no'].includes(c.k)); const desc = [];
        for (const t of A) { const n = nearest(t, mc); if (!n) continue; const v = val(t.s), k = n.c.k; if (k === 'dr') v < 0 ? r.cr += -v : r.dr += v; else if (k === 'cr') r.cr += Math.abs(v); else if (k === 'bal') r.bals.push(v); else if (k === 'amt') r.amt = v; }
        for (const t of T) { const n = nearest(t, tc.length ? tc : cols); if (n && n.c.k === 'no' && /due|\bdays?\b|\bage\b|terms?|currency/i.test(n.c.s)) continue; if (n && n.c.k === 'ref' && !r.ref) { const [a, b] = splitRef(t.s); r.ref = a; if (b) desc.push(b); } else desc.push(t.s); }
        r.desc = desc.join(' ');
      } else {
        const v = A.map(t => val(t.s)); if (v.length >= 2) r.bals.push(v.pop()); const nz = v.filter(z => z);
        if (nz.length === 2 && v.length === 2) { r.dr = Math.abs(v[0]); r.cr = Math.abs(v[1]); } else r.amt = nz.length ? nz[nz.length - 1] : 0;
        const i = T.findIndex(t => /\d/.test(t.s)); const [a, b] = i < 0 ? ['', ''] : splitRef(T[i].s); r.ref = a; r.desc = [...T.slice(0, Math.max(i, 0)).map(t => t.s), b, ...T.slice(i + 1).map(t => t.s)].filter(Boolean).join(' ');
      }
      if (!r.ref) { const m = r.desc.match(DOCNO); if (m) r.ref = m[1]; }
      if (inherit) { // no date of its own (printed once for several lines): only when it is clearly a line of the table
        const prev = rows[rows.length - 1], rc = cols.find(c => c.k === 'ref'), a = r.amt != null ? Math.abs(r.amt) : r.dr || r.cr, pb = prev && (prev.bf ? [prev.bal] : prev.bals);
        if (!a || !T.some(t => /\d/.test(t.s) && nearest(t, cols).c === rc && gapTo(t, rc) < l.h * 1.5)) return null;
        if (pb && pb.length && !(r.bals.length && r.bals.some(b => pb.some(q => same(Math.abs(b - q), a))))) return null;
      }
      rows.push(r); lastD = d; return r;
    };
    for (let i = first ? first.last + 1 : 0; i < L.length; i++) {
      const l = L[i], h = heads.find(z => z.p === l.p); if (h && i <= h.last) { if (i === h.i) cols = setCols(h.cells.map(c => inv && c.k === 'ref' && c.s === inv.s ? Object.assign({}, c, { k: 'dr' }) : c)); cur = null; continue; }
      const A = l.tk.filter(t => isAmt(t.s)); let di = -1, d = null;
      for (let j = 0; j < Math.min(l.tk.length, cols ? 5 : 2) && !d; j++) { const q = dateAt(l.tk[j].s, asAt); if (q && q.n >= l.tk[j].s.length && (!cols || nearest(l.tk[j], cols.filter(c => c.k !== 'no' || /date/i.test(c.s))).c.k === 'date')) { d = q.iso; di = j; } }
      const tk = l.tk.filter((t, j) => j !== di && !(j < di && /^\d{1,3}[.)]?$/.test(t.s)));
      if (BF.test(l.text) && (A.length || d)) { if (!rows.length && !bfSeen && A.length) { bfSeen = true; const v = A.map(t => val(t.s)); rows.push({ d: d || '', ref: '', desc: 'Balance b/f', dr: 0, cr: 0, bal: v[v.length - 1], amt: null, bals: [], bf: true, text: l.text }); } cur = null; hold = null; continue; }
      if (CF.test(l.text) || !d && TOT.test(l.text)) { figs(l); cur = null; hold = null; continue; }
      if (d && A.length) { cur = add(d, tk, l); more = 0; hold = null; if (cur) cur.y = l.y; continue; }
      if (d) { hold = { d, tk, l }; cur = null; continue; }
      if (hold && l.p === hold.l.p && l.y - hold.l.y < l.h * 2.4) { if (A.length) { cur = add(hold.d, [...hold.tk, ...l.tk], l); more = 0; hold = null; if (cur) cur.y = l.y; continue; } hold.tk.push(...l.tk); continue; }
      hold = null;
      if (A.length) { cur = cols && lastD && cols.some(c => c.k === 'ref') ? add(lastD, l.tk, l, true) : null; more = 0; if (cur) cur.y = l.y; else figs(l); continue; }
      // the rest of a long description, printed just below its line
      if (cur && more < 2 && l.y > cur.y && l.y - cur.y < l.h * 1.9 && !/page|halaman|statement|penyata|cheque|e\.?\s*&\s*o/i.test(l.text)) { more++; cur.y = l.y; if (/[-\/]$/.test(cur.ref) && /^\S+$/.test(l.tk[0].s)) { cur.ref += l.tk[0].s; l.tk.slice(1).forEach(t => cur.desc += ' ' + t.s); } else cur.desc = (cur.desc + ' ' + l.text).trim(); } else cur = null;
    }
    return settle(rows, tail, !!cols && cols.some(c => c.k === 'cr') && !cols.some(c => c.k === 'dr'));
  }

  // Which side each amount is on, which balance column runs, and whether the statement lists unpaid invoices only.
  function settle(rows, tail, amtIsDr) {
    const T = rows.filter(r => !r.bf), bf = rows.find(r => r.bf), nb = Math.max(0, ...T.map(r => r.bals.length));
    const amtOf = r => r.amt != null ? Math.abs(r.amt) : r.dr || r.cr, run = c => { let p = bf ? bf.bal : null, ok = 0; T.forEach(r => { const b = r.bals[c]; if (b == null) return; const a = amtOf(r); if (p != null && (same(Math.abs(b - p), a) || same(b, p + r.dr - r.cr))) ok++; p = b; }); return ok; };
    let col = 0, best = -1; for (let c = nb - 1; c >= 0; c--) { const k = run(c); if (k > best) { best = k; col = c; } }
    const chances = T.length - (bf ? 0 : 1); let open = false, running = nb > 0 && (chances <= 0 || best >= chances * 0.5);
    T.forEach(r => { r.bal = r.bals.length ? r.bals[Math.min(col, r.bals.length - 1)] : null; });
    let p = bf ? bf.bal : null;
    for (const r of T) {
      if (r.amt != null && !r.dr && !(r.cr && !amtIsDr)) {
        const a = Math.abs(r.amt); let s = 0;
        if (amtIsDr) s = r.amt < 0 ? -1 : 1;
        else if (running && r.bal != null && p != null && same(Math.abs(r.bal - p), a)) s = r.bal >= p ? 1 : -1;
        else if (r.amt < 0) s = -1;
        else if (running && r.bal != null && p == null && same(r.bal, a)) s = 1;
        else s = PAID.test(r.desc) && !/^inv/i.test(r.desc) || PAIDREF.test(r.ref) ? -1 : 1;
        if (s > 0) r.dr = a; else r.cr += a;
      } else if (running && r.bal != null && p != null && !same(p + r.dr - r.cr, r.bal) && same(p - r.dr + r.cr, r.bal)) { const t = r.dr; r.dr = r.cr; r.cr = t; }
      if (r.bal != null) p = r.bal;
    }
    if (nb && !running) {
      const has = T.filter(r => r.bal != null), fits = has.filter(r => r.dr > 0 && (r.cr > 0 ? same(r.dr - r.cr, r.bal) : r.bal >= -0.005 && r.bal <= r.dr + 0.005) || !r.dr && r.cr > 0 && same(Math.abs(r.bal), r.cr));
      if (has.length && fits.length >= has.length * 0.8) { open = true; T.forEach(r => { if (r.dr > 0 && !r.cr && r.bal != null) r.cr = r2(r.dr - r.bal); }); }
      T.forEach(r => { r.bal = null; });
    } else if (!nb && T.some(r => r.dr > 0 && r.cr > 0)) open = true;
    const d0 = (T[0] || {}).d || '', out = rows.map(r => ({ d: r.d || d0, ref: r.ref.replace(/^[:#.\s]+/, '').trim(), desc: r.desc.replace(/\s+/g, ' ').trim(), dr: r2(r.dr), cr: r2(r.cr), bal: r.bal == null ? null : r2(r.bal), bf: !!r.bf })).filter(r => r.bf || r.dr || r.cr);
    const close = out.length ? closing(out) : 0;
    return { rows: out, open, chk: check(out), close, tail, totOk: tail.some(t => same(Math.abs(t), Math.abs(close))) && Math.abs(close) > 0.004 };
  }
  function closing(rows) { const b = rows.filter(r => r.bal != null); if (b.length && b[b.length - 1] !== rows.find(r => r.bf)) return b[b.length - 1].bal; const f = rows.find(r => r.bf); return r2((f ? f.bal || 0 : 0) + rows.filter(r => !r.bf).reduce((t, r) => t + r.dr - r.cr, 0)); }
  // Each line against the running balance: of = lines that could be checked, bad = places of the lines that do not add up.
  function check(rows) {
    let p = null, of = 0; const bad = [];
    rows.forEach((r, i) => { if (r.bf) { p = r.bal; return; } if (r.bal == null) { if (p != null) p = r2(p + r.dr - r.cr); return; } if (p != null) { of++; if (!same(p + r.dr - r.cr, r.bal)) bad.push(i); } p = r.bal; });
    return { of, ok: of - bad.length, bad };
  }

  function parse(pages, o) {
    o = o || {}; const L = toLines(pages, o.scan), all = L.map(l => l.text).join('\n'); let asAt = '';
    for (const l of L) { const m = l.text.match(/(?:statement\s*date|as\s*(?:at|of)|tarikh\s*penyata|(?:period|date)\b.*\b(?:to|until|hingga)|^\s*date|\bdate\s*(?=:))\s*[:.]?\s*(.+)$/i); if (!m) continue; const q = dateAt(m[1].trim()); if (q) { asAt = q.iso; break; } }
    const heads = findHeads(L); let best = null;
    const refD = asAt || L.flatMap(l => l.tk).map(t => dateAt(t.s)).filter(q => q && q.n >= 8).map(q => q.iso).sort().pop() || '';
    for (const h of heads.length ? [heads, []] : [[]]) { const r = read(L, h, refD), score = r.rows.length + r.chk.ok * 2 - r.chk.bad.length + (r.totOk ? 2 : 0) + (h.length ? 0.5 : 0); if (!best || score > best.score) best = Object.assign(r, { score, head: h.length > 0 }); }
    if (o.scan) refsFix(best.rows); best.rows.forEach(r => { if (r.desc === r.ref) r.desc = ''; }); const last = best.rows.map(r => r.d).filter(Boolean).sort().pop() || '';
    return Object.assign(best, { asAt: asAt && asAt >= last ? asAt : '', text: all });
  }

  const api = { parse, check, dateAt, toLines };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.STMPDF = api;
})(typeof self !== 'undefined' ? self : this);
