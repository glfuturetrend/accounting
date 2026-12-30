/* OMNIME ACCOUNTING — calculations.
 * Pure functions only: no page, no database. index.html loads this file before the app,
 * and tests/calc.test.js checks it with `npm test`.
 * When a government rate changes, change it here, add a test, and keep the old rate
 * for earlier years (see TAX_TABLES).
 */
(function (root) {
  'use strict';
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

  /* ---------- income tax tables, by year of assessment (YA) ----------
   * Each entry applies from its YA until the next entry. Bands are [upper limit, rate]. */
  const TAX_TABLES = [
    { from: 2020,
      PIT: [[5000, 0], [20000, .01], [35000, .03], [50000, .08], [70000, .13], [100000, .21], [250000, .24], [400000, .245], [600000, .25], [1000000, .26], [2000000, .28], [Infinity, .30]],
      CIT_SME: [[600000, .17], [Infinity, .24]],
      CIT_STD: [[Infinity, .24]] },
    { from: 2023, // Budget 2023: lower middle bands for individuals, 15% first band for SMEs
      PIT: [[5000, 0], [20000, .01], [35000, .03], [50000, .06], [70000, .11], [100000, .19], [400000, .25], [600000, .26], [2000000, .28], [Infinity, .30]],
      CIT_SME: [[150000, .15], [600000, .17], [Infinity, .24]],
      CIT_STD: [[Infinity, .24]] },
    { from: 2027, // Budget 2027 (Finance Bill 2026, passed by Parliament in December 2026)
      PIT: [[5000, 0], [20000, .01], [35000, .03], [50000, .06], [70000, .11], [100000, .18], [150000, .24], [400000, .25], [600000, .26], [1000000, .28], [Infinity, .30]],
      CIT_SME: [[150000, .14], [600000, .16], [Infinity, .24]],
      CIT_STD: [[Infinity, .24]] }
  ];
  function taxTables(ya) {
    ya = Math.round(num(ya)) || new Date().getFullYear();
    let t = TAX_TABLES[0];
    for (const x of TAX_TABLES) if (x.from <= ya) t = x;
    return t;
  }
  function bands(ci, tbl) {
    let prev = 0, tot = 0; const rows = [];
    for (const [cap, r] of tbl) {
      if (ci <= prev) break;
      const top = Math.min(ci, cap), amt = top - prev, t = r2(amt * r);
      rows.push({ a: prev, b: top, amt, r, t }); tot += t; prev = cap;
    }
    return { rows, tot: r2(tot) };
  }

  /* ---------- personal tax reliefs (resident individuals), by year of assessment ----------
   * Limits from LHDN's lists for YA 2024 to 2026 and, for YA 2027, Budget 2027 as passed by Parliament in December 2026.
   * Each line: k key, g group, kind (auto = given to everyone, tick, num = number of children, amt = RM paid), max (per child for num),
   * cap = lines that share one limit, one = only the larger of these lines counts, need / of = depends on another line. */
  const RELIEF_YA = [2024, 2027];
  const RELIEF_CAPS = { sp: 4000, par: 8000, med: 10000, edu: 7000 };
  const RELIEF_GROUPS = { fam: 'Self and family', med: 'Medical and care', edu: 'Education and lifestyle', sav: 'EPF and insurance', home: 'Home', off: 'Donations and zakat' };
  function reliefList(ya) {
    const y = Math.min(RELIEF_YA[1], Math.max(RELIEF_YA[0], Math.round(num(ya)) || RELIEF_YA[1])), L = [], who = y >= 2025 ? 'Parents or grandparents' : 'Parents';
    const add = (g, k, kind, max, t, h, o) => L.push(Object.assign({ k, g, kind, max, t, h: h || '' }, o));
    add('fam', 'self', 'auto', y >= 2027 ? 12000 : 9000, 'Self and dependent relatives', 'Given to everyone');
    add('fam', 'dis', 'tick', y >= 2025 ? 7000 : 6000, 'Disabled (self)', 'Registered with JKM (OKU card)');
    add('fam', 'sp', 'tick', 4000, 'Husband / wife has no income', '', { cap: 'sp' });
    add('fam', 'dsp', 'tick', y >= 2025 ? 6000 : 5000, 'This husband / wife is disabled', 'Together with the line above', { need: 'sp' });
    add('fam', 'alim', 'amt', 4000, 'Alimony paid to a former wife', 'Formal agreement needed', { cap: 'sp' });
    add('fam', 'c1', 'num', 2000, 'Children under 18', 'Unmarried. Married couple: only one of you counts each child. Divorced and both claim: type 0.5');
    add('fam', 'c2', 'num', 2000, 'Children 18 or older: A-Level, matriculation, certificate', 'Unmarried, full-time study');
    add('fam', 'c3', 'num', 8000, 'Children 18 or older: diploma or degree', 'Unmarried, full-time study. Overseas: degree or higher');
    add('fam', 'c4', 'num', y >= 2025 ? 8000 : 6000, 'Disabled children', 'Count them here only, not in the lines above');
    add('fam', 'c5', 'num', 8000, 'Of these, 18 or older in diploma or degree', 'Extra for a disabled child who is studying', { of: 'c4' });
    add('med', 'par', 'amt', 8000, who + (y >= 2027 ? ': medical and care' : ': medical, special needs, carer'), y >= 2027 ? 'Also care at home, a day care or a care centre' : 'Confirmed by a doctor', { cap: 'par' });
    add('med', 'parc', 'amt', 1000, who + ': full check-up' + (y >= 2025 ? ' and vaccination' : ''), '', { cap: 'par' });
    add('med', 'med', 'amt', 10000, 'Serious illness or fertility treatment', 'Self, husband / wife or child', { cap: 'med' });
    add('med', 'vac', 'amt', 1000, 'Vaccination', 'Self, husband / wife or child' + (y >= 2026 ? '' : '. Only flu, HPV, pneumococcal, rotavirus, chickenpox, meningococcal, Tdap and COVID-19'), { cap: 'med' });
    add('med', 'den', 'amt', 1000, 'Dental check-up and treatment', 'Not for looks', { cap: 'med' });
    add('med', 'chk', 'amt', 1000, y >= 2025 ? 'Full check-up, mental health, disease tests, health monitor' : 'Full check-up, mental health, COVID-19 test', 'Self, husband / wife or child', { cap: 'med' });
    add('med', 'ld', 'amt', y >= 2026 ? 10000 : y >= 2025 ? 6000 : 4000, 'Child with a learning disability', 'Aged 18 or below: diagnosis, early help, therapy', { cap: 'med' });
    if (y >= 2027) add('med', 'post', 'amt', 3000, 'Confinement (postnatal) care', '', { cap: 'med' });
    add('med', 'bf', 'amt', 1000, 'Breastfeeding equipment', y >= 2027 ? 'Child aged 2 or below. Self or husband / wife' : 'Mother only, for her own use. Child aged 2 or below. Once every 2 years', y >= 2027 ? { cap: 'med' } : {});
    add('med', 'equip', 'amt', 6000, 'Equipment for a disabled person', 'Wheelchair, hearing aid… for self, husband / wife, child or parent');
    add('edu', 'edu', 'amt', 7000, 'Study fees (self)', y >= 2027 ? 'Certificate to PhD in any field, at a recognised local institution' : 'Approved courses; Master’s or PhD in any field', { cap: 'edu' });
    if (y >= 2027) {
      add('edu', 'up', 'amt', 3000, 'Skills courses (TVET)', 'Recognised by the Department of Skills Development. Self or husband / wife', { cap: 'edu' });
      add('edu', 'tui', 'amt', 2000, 'Hobby courses, children’s tuition', 'Courses not for work: self or husband / wife. Tuition: STEM, arts, languages, religion', { cap: 'edu' });
    } else add('edu', 'up', 'amt', 2000, 'Short courses (upskilling)', 'Recognised by the Department of Skills Development', { cap: 'edu' });
    add('edu', 'life', 'amt', 2500, 'Lifestyle', 'Books, phone, computer, tablet, home internet' + (y >= 2027 ? ', AI apps, pet adoption and vaccination' : ', hobby courses'));
    add('edu', 'sport', 'amt', 1000, 'Sports', 'Equipment, gym, court fees, competitions' + (y >= 2027 ? ', sports shoes up to RM 300' : '') + (y >= 2025 ? '. Also for parents' : ''));
    if (y >= 2026) add('edu', 'tour', 'amt', 1000, 'Entrance fees', 'Tourist places, arts and culture programmes');
    add('edu', 'cc', 'amt', 3000, 'Childcare or kindergarten fees', y >= 2026 ? 'Registered centre. Kindergarten to age 6; day care and after-school care to age 12. One parent only' : 'Registered centre, child aged 6 or below. One parent only');
    add('edu', 'sspn', 'amt', 8000, 'SSPN savings', 'Deposits less withdrawals this year. One parent only');
    add('sav', 'epf', 'amt', 4000, 'EPF', 'Employee share, or self-contribution');
    add('sav', 'li', 'amt', 3000, 'Life insurance or family takaful', (y >= 2026 ? 'Self, husband / wife or child' : 'Self or husband / wife') + '. Also extra voluntary EPF above RM 4,000');
    add('sav', 'emi', 'amt', y >= 2025 ? 4000 : 3000, 'Education and medical insurance', 'Self, husband / wife or child');
    add('sav', 'prs', 'amt', 3000, 'Private Retirement Scheme (PRS)', 'Also deferred annuity');
    add('sav', 'soc', 'amt', 350, 'SOCSO and EIS', 'Employee share' + (y >= 2027 ? ', or compulsory LINDUNG Kendiri (transport, delivery, hawkers)' : ''));
    if (y >= 2027) add('sav', 'soc2', 'amt', 150, 'Voluntary LINDUNG contributions', 'LINDUNG 24 Jam, or LINDUNG Kendiri in other trades');
    if (y >= 2025) {
      add('home', 'loan7', 'amt', 7000, 'First home loan interest: price up to RM 500,000', 'You live in it, not rented out. Agreement signed 2025 to 2027. First 3 years', { one: 'loan' });
      add('home', 'loan5', 'amt', 5000, 'First home loan interest: price RM 500,001 to RM 750,000', 'You live in it, not rented out. Agreement signed 2025 to 2027. First 3 years', { one: 'loan' });
    }
    add('home', 'ev', 'amt', 2500, y >= 2026 ? 'EV charger, food-waste machine, home CCTV' : y >= 2025 ? 'EV charger, food-waste composting machine' : 'EV charger', 'For your home, not for business' + (y >= 2025 ? '. Composting machine: once in 2025 to 2027' : '') + (y >= 2026 ? '. Food-waste grinder and CCTV: once in 2026 or 2027' : ''));
    add('off', 'don', 'amt', null, 'Donations to approved bodies', 'Up to 10% of your income. Keep the receipt');
    add('off', 'gov', 'amt', null, 'Money given to the Government, a state or a local council', 'Counts in full. Keep the receipt');
    add('off', 'zak', 'amt', null, 'Zakat or fitrah paid', 'Taken off the tax itself');
    return L;
  }
  /* What was filled in (v) → what counts. inc = the year's income before reliefs (for the 10% limit on donations to approved bodies). */
  function reliefs(ya, v, inc) {
    v = v || {};
    const L = reliefList(ya), left = Object.assign({}, RELIEF_CAPS), ok = {}, amt = k => Math.max(0, r2(num(v[k]))), kids = k => Math.min(30, Math.round(Math.max(0, num(v[k])) * 2) / 2);
    const rows = L.map(o => {
      let a = 0, inp = 0;
      if (o.kind === 'auto') a = inp = o.max;
      else if (o.kind === 'tick') { inp = v[o.k] ? o.max : 0; a = o.need && !v[o.need] ? 0 : inp; }
      else if (o.kind === 'num') { inp = r2(kids(o.k) * o.max); a = o.of ? Math.min(inp, r2(kids(o.of) * o.max)) : inp; }
      else { inp = amt(o.k); a = o.k === 'don' ? Math.min(inp, r2(Math.max(0, num(inc)) * .1)) : o.max == null ? inp : Math.min(inp, o.max); }
      if (o.cap) { a = Math.min(a, left[o.cap]); left[o.cap] = r2(left[o.cap] - a); }
      ok[o.k] = a;
      return Object.assign({}, o, { inp, a });
    });
    rows.filter(o => o.one).forEach(o => { if (rows.some(q => q !== o && q.one === o.one && (q.a > o.a || q.a === o.a && rows.indexOf(q) < rows.indexOf(o)))) o.a = 0; });
    return { rows, don: r2(ok.don + ok.gov), zak: ok.zak, spouse: !!v.sp, total: r2(rows.filter(o => o.g !== 'off').reduce((t, o) => t + o.a, 0)) };
  }
  /* Tax of one person: income − donations − reliefs, then the RM400 rebates (chargeable income up to RM35,000) and zakat. */
  function personalTax(ya, inc, R) {
    inc = Math.max(0, num(inc));
    const don = Math.min(num(R.don), inc), ci = Math.max(0, r2(inc - don - num(R.total))), b = bands(ci, taxTables(ya).PIT);
    const rebate = ci > 0 && ci <= 35000 ? Math.min(R.spouse ? 800 : 400, b.tot) : 0, zak = r2(Math.min(num(R.zak), b.tot - rebate));
    return { don, ci, b, rebate, zak, tax: r2(b.tot - rebate - zak) };
  }

  /* ---------- EPF / SOCSO / EIS ----------
   * PERKESO Act 4 First Category bands (employer, employee) + SKBBK LINDUNG 24 Jam
   * (employee, from Jun 2026). Source: PERKESO Lampiran 1. */
  const SOC_HI = [30,50,70,100,140,200,300,400,500,600,700,800,900,1000,1100,1200,1300,1400,1500,1600,1700,1800,1900,2000,2100,2200,2300,2400,2500,2600,2700,2800,2900,3000,3100,3200,3300,3400,3500,3600,3700,3800,3900,4000,4100,4200,4300,4400,4500,4600,4700,4800,4900,5000,5100,5200,5300,5400,5500,5600,5700,5800,5900,6000];
  const SOC_ER = [0.40,0.70,1.10,1.50,2.10,2.95,4.35,6.15,7.85,9.65,11.35,13.15,14.85,16.65,18.35,20.15,21.85,23.65,25.35,27.15,28.85,30.65,32.35,34.15,35.85,37.65,39.35,41.15,42.85,44.65,46.35,48.15,49.85,51.65,53.35,55.15,56.85,58.65,60.35,62.15,63.85,65.65,67.35,69.15,70.85,72.65,74.35,76.15,77.85,79.65,81.35,83.15,84.85,86.65,88.35,90.15,91.85,93.65,95.35,97.15,98.85,100.65,102.35,104.15];
  const SOC_EE = [0.10,0.20,0.30,0.40,0.60,0.85,1.25,1.75,2.25,2.75,3.25,3.75,4.25,4.75,5.25,5.75,6.25,6.75,7.25,7.75,8.25,8.75,9.25,9.75,10.25,10.75,11.25,11.75,12.25,12.75,13.25,13.75,14.25,14.75,15.25,15.75,16.25,16.75,17.25,17.75,18.25,18.75,19.25,19.75,20.25,20.75,21.25,21.75,22.25,22.75,23.25,23.75,24.25,24.75,25.25,25.75,26.25,26.75,27.25,27.75,28.25,28.75,29.25,29.75];
  const SOC_SK = [0.20,0.30,0.50,0.65,0.90,1.25,1.85,2.65,3.35,4.15,4.85,5.65,6.35,7.15,7.85,8.65,9.35,10.15,10.85,11.65,12.35,13.15,13.85,14.65,15.35,16.15,16.85,17.65,18.35,19.15,19.85,20.65,21.35,22.15,22.85,23.65,24.35,25.15,25.85,26.65,27.35,28.15,28.85,29.65,30.35,31.15,31.85,32.65,33.35,34.15,34.85,35.65,36.35,37.15,37.85,38.65,39.35,40.15,40.85,41.65,42.35,43.15,43.85,44.65];
  const socBand = w => { if (w <= 0) return -1; const i = SOC_HI.findIndex(h => w <= h); return i < 0 ? SOC_HI.length - 1 : i; };
  const eisAmt = w => {
    if (w <= 0) return 0;
    const sm = [[30, .05], [50, .1], [70, .15], [100, .2], [140, .25], [200, .35], [300, .5], [400, .7]];
    for (const [h, v] of sm) if (w <= h) return v;
    const lo = Math.min(Math.ceil(w / 100) * 100, 6000) - 100; return r2((lo + 50) * 0.002);
  };
  // Wage steps of the EPF Third Schedule; above RM20,000 a month the exact wage is used (then rounded up to the next ringgit).
  const epfBand = w => w <= 0 ? 0 : w <= 5000 ? Math.ceil(w / 20) * 20 : w <= 20000 ? Math.ceil(w / 100) * 100 : w;
  const skRate = m => m >= '2031-06' ? 0.0125 : m >= '2028-06' ? 0.01 : m >= '2026-06' ? 0.0075 : 0;

  /* Payroll rules below apply from this payroll month. Earlier months keep the old
   * calculation, so payslips already issued and paid don't change. */
  const RULES_FROM = '2026-12';

  /* Aged 60 or over for this payroll month: from the month after the 60th birthday. */
  // Date of birth from a Malaysian NRIC (YYMMDD-PB-####). Passports and anything else give ''.
  // A two-digit year after this year belongs to the 1900s (990728 -> 1999-07-28, 050101 -> 2005-01-01).
  function nricDob(nric, today) {
    const m = String(nric || '').replace(/[\s-]/g, '').match(/^(\d{2})(\d{2})(\d{2})\d{6}$/); if (!m) return '';
    const cy = +String(today || new Date().toISOString()).slice(0, 4);
    let y = 2000 + +m[1]; if (y > cy) y -= 100;
    const d = new Date(Date.UTC(y, +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== y || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return '';
    return d.toISOString().slice(0, 10);
  }
  function isSenior(dob, month) {
    const m = String(dob || '').match(/^(\d{4})-(\d{2})/); if (!m || !/^\d{4}-\d{2}/.test(String(month || ''))) return false;
    const sixty = (+m[1] + 60) + '-' + m[2]; return String(month).slice(0, 7) > sixty;
  }

  /* Statutory contributions for one month's wages.
   * cat: 'Local' | 'Foreign' | 'None'; month: 'YYYY-MM'; skOpt: 'Opted out' to skip SKBBK.
   * o.ot: overtime pay. Overtime counts as wages for SOCSO and EIS, but not for EPF.
   * o.senior: aged 60+ (citizen / PR): EPF employee nil, employer 4%; SOCSO employment
   *   injury only (employer); no EIS and no SKBBK.
   * o.erR: employer EPF % the company pays by choice; used only when higher than the 12% / 13% by law.
   * o.bonus: bonus paid this month. EPF is charged on salary + bonus (the employer's 13% / 12%
   *   rate is decided by the salary without the bonus); SOCSO and EIS are not charged on a bonus.
   * o.ex / o.sx: named pay items that are EPF / SOCSO + EIS wages (see payItems); less when pay was cut. */
  function statutory(gross, cat, month, skOpt, o) {
    o = o || {};
    let epfE = 0, epfR = 0, socE = 0, socR = 0, eisE = 0, eisR = 0, skE = 0;
    const ew = gross + num(o.ex), sw = gross + Math.max(0, num(o.ot)) + num(o.sx); // EPF wages, SOCSO / EIS wages
    const b = socBand(sw), eb = epfBand(ew + Math.max(0, num(o.bonus)));
    // o.v: payslips made since the named pay items (Dec 2026) also follow: foreign workers' 2% EPF on the actual wage (from Oct 2025), their Invalidity Scheme (from July 2024)
    // and LINDUNG 24 Jam (from June 2026, compulsory for them); permanent residents aged 60+; no EIS under 18; no EPF on RM 10 or less. Older payslips stay as they were paid.
    const v = num(o.v), mon = String(month || ''), PR = cat === 'Permanent resident', PRes = v && PR; if (PR) cat = 'Local';
    const eeR = num(o.eeR) / 100, erR = v ? num(o.erR) / 100 : 0; // a higher rate chosen by the person or the company
    if (cat === 'Local' && o.senior) {
      epfR = Math.ceil(r2(eb * Math.max(PRes ? ew <= 5000 ? 0.065 : 0.06 : 0.04, erR))); epfE = Math.ceil(r2(eb * Math.max(PRes ? 0.055 : 0, eeR)));
      if (b >= 0) socR = r2(SOC_ER[b] - SOC_EE[b]);
    } else if (cat === 'Local') {
      epfE = Math.ceil(r2(eb * Math.max(0.11, num(o.eeR) / 100))); epfR = Math.ceil(r2(eb * Math.max(ew <= 5000 ? 0.13 : 0.12, num(o.erR) / 100)));
      if (b >= 0) {
        socR = SOC_ER[b]; socE = SOC_EE[b];
        const rt = skRate(String(month || ''));
        if (rt && skOpt !== 'Opted out') skE = rt === 0.0075 ? SOC_SK[b] : r2(Math.round(Math.min(sw, 6000) * rt * 20) / 20);
      }
      if (!(v && o.young)) eisE = eisR = eisAmt(sw);
    } else if (cat === 'Foreign') {
      const fb = v && mon >= '2025-10' ? Math.max(0, ew + Math.max(0, num(o.bonus))) : eb; epfE = Math.ceil(r2(fb * Math.max(0.02, eeR))); epfR = Math.ceil(r2(fb * Math.max(0.02, erR))); if (b >= 0) socR = r2(SOC_ER[b] - SOC_EE[b]);
      if (v && b >= 0 && !o.senior && mon >= '2024-07') { socR = SOC_ER[b]; socE = SOC_EE[b]; const rt = skRate(mon); if (rt) skE = rt === 0.0075 ? SOC_SK[b] : r2(Math.round(Math.min(sw, 6000) * rt * 20) / 20) }
    }
    if (v && ew + Math.max(0, num(o.bonus)) <= 10) epfE = epfR = 0;
    socE = r2(socE + skE);
    return { epfE, epfR, socE, socR, eisE, eisR, skE };
  }

  /* ---------- named pay items ----------
   * A payslip keeps its extra pay in adds: [{ k, n, a, e, s, h, p }] and its deductions in deds: [{ k, n, a }].
   * e / s / h: 1 = counts as wages for EPF / SOCSO + EIS / HRD levy. p: 'n' normal pay for PCB, 'b' paid once in a while (PCB of a bonus), '' no PCB.
   * The treatment is kept on the payslip, so a payslip never changes when this list does.
   * g: 'add' extra pay, 'cut' pay taken off before EPF and tax, 'nc' a benefit that is not paid in cash (PCB only), 'ded' taken from the net pay.
   * lim: free of tax up to this much a year; the rest is taxed. to: who gets the deduction ('co' = the company keeps it). */
  const PAY_ITEMS = [
    // fix: the same every month, so it is cut by days when somebody joins or leaves in the month. ea: its place on Form EA. q: a hint for the user.
    { k: 'ALLOW', sec: 'Fixed allowances', n: 'Fixed allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: 'n' },
    { k: 'MEAL', sec: 'Fixed allowances', n: 'Meal allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: '', q: 'Tax-free when every staff member gets it at the same rate. If not, tick PCB (tax).' },
    { k: 'PARK', sec: 'Fixed allowances', n: 'Parking allowance', g: 'add', fix: 1, e: 1, s: 1, h: 0, p: '', q: 'Tax-free when every staff member gets it on the same basis. If not, tick PCB (tax).' },
    { k: 'PHONE', sec: 'Fixed allowances', n: 'Phone allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: 'n', q: 'If it only pays the phone or internet bill in the name of the staff member or the company (one line each), it is tax-free: untick PCB (tax).' },
    { k: 'HOUSE', sec: 'Fixed allowances', n: 'Housing allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: 'n' },
    { k: 'SHIFT', sec: 'Fixed allowances', n: 'Shift allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: 'n' },
    { k: 'COLA', sec: 'Fixed allowances', n: 'Cost of living allowance', g: 'add', fix: 1, e: 1, s: 1, h: 1, p: 'n' },
    { k: 'TRAV', sec: 'Fixed allowances', n: 'Travel / petrol allowance', g: 'add', fix: 1, e: 0, s: 0, h: 0, p: '', lim: 6000, q: 'For travel, petrol or toll for work. Tax-free up to RM 6,000 a year; PCB is worked out on the part above that by itself. A trip allowance for drivers is pay: use “Trip allowance”.' },
    { k: 'CHILD', sec: 'Fixed allowances', n: 'Child care allowance', g: 'add', fix: 1, e: 1, s: 1, h: 0, p: '', lim: 3000, q: 'Tax-free up to RM 3,000 a year; PCB is worked out on the part above that by itself.' },
    { k: 'COMM', sec: 'Commission and other pay', n: 'Commission (every month)', g: 'add', e: 1, s: 1, h: 0, p: 'n', ea: 'b' },
    { k: 'COM1', sec: 'Commission and other pay', n: 'Commission (not every month)', g: 'add', e: 1, s: 1, h: 0, p: 'b', ea: 'b' },
    { k: 'INC', sec: 'Commission and other pay', n: 'Incentive (sales, attendance)', g: 'add', e: 1, s: 1, h: 0, p: 'n' },
    { k: 'TRIP', sec: 'Commission and other pay', n: 'Trip allowance', g: 'add', e: 1, s: 1, h: 0, p: 'n' },
    { k: 'SVC', sec: 'Commission and other pay', n: 'Service charge', g: 'add', e: 0, s: 1, h: 0, p: 'n', ea: 'a' },
    { k: 'DFEE', sec: 'Commission and other pay', n: 'Director’s fee', g: 'add', e: 0, s: 0, h: 0, p: 'b', ea: 'b', q: 'For a fee approved by the company. A director’s monthly salary goes in Basic salary, with EPF.' },
    { k: 'ARR', sec: 'Commission and other pay', n: 'Arrears of salary', g: 'add', e: 1, s: 1, h: 0, p: 'b', ea: 'a', q: 'For salary of an earlier month of this year. For an earlier year it goes in part B2 of Form EA.' },
    { k: 'LEAVE', sec: 'When somebody leaves', n: 'Leave not taken, paid out', g: 'add', e: 1, s: 1, h: 0, p: 'b', ea: 'a' },
    { k: 'NOTICE', sec: 'When somebody leaves', n: 'Pay instead of notice', g: 'add', e: 0, s: 0, h: 0, p: 'b', ea: 'a' },
    { k: 'GRAT', sec: 'When somebody leaves', n: 'Gratuity', g: 'add', e: 0, s: 0, h: 0, p: 'b', ea: 'f', q: 'Part or all of it can be tax-free (for example at retirement). Ask your tax agent before you untick PCB (tax).' },
    { k: 'COMP', sec: 'When somebody leaves', n: 'Compensation for loss of job', g: 'add', e: 0, s: 0, h: 0, p: 'b', ea: 'l', q: 'A part for each full year of service can be tax-free. Ask your tax agent before you untick PCB (tax).' },
    { k: 'OWN', sec: 'Your own', n: 'Other pay, every month', g: 'add', own: 1, fix: 1, e: 1, s: 1, h: 1, p: 'n' },
    { k: 'OWN1', sec: 'Your own', n: 'Other pay, once in a while', g: 'add', own: 1, e: 1, s: 1, h: 0, p: 'b' },
    { k: 'LATE', sec: 'Cut from pay', n: 'Late / absence', g: 'cut', e: 1, s: 1, h: 1, p: 'n', q: 'Taken off before EPF, SOCSO, EIS and PCB are worked out. Key in the amount without a minus.' },
    { k: 'BIK', sec: 'Not paid in cash', n: 'Benefit in kind (car, driver …)', g: 'nc', e: 0, s: 0, h: 0, p: 'n', ea: 'k', q: 'Key in the value for one month by LHDN’s rules. It is not paid out; only PCB counts it.' },
    { k: 'VOLA', sec: 'Not paid in cash', n: 'House given by the company', g: 'nc', e: 0, s: 0, h: 0, p: 'n', ea: 'h', q: 'Key in the value for one month by LHDN’s rules. It is not paid out; only PCB counts it.' },
    { k: 'CP38', sec: 'Paid to somebody else', n: 'CP38 (LHDN order)', g: 'ded', to: 'cp38', q: 'Old tax that LHDN orders you to deduct. It is paid to LHDN together with PCB, on its own line.' },
    { k: 'PTPTN', sec: 'Paid to somebody else', n: 'PTPTN', g: 'ded', to: 'ptptn' },
    { k: 'ZAKAT', sec: 'Paid to somebody else', n: 'Zakat', g: 'ded', to: 'zakat', q: 'It lowers PCB by the same amount.' },
    { k: 'TH', sec: 'Paid to somebody else', n: 'Tabung Haji', g: 'ded', to: 'other' },
    { k: 'ASB', sec: 'Paid to somebody else', n: 'ASB / ASNB', g: 'ded', to: 'other' },
    { k: 'UNION', sec: 'Paid to somebody else', n: 'Union fee', g: 'ded', to: 'other' },
    { k: 'INS', sec: 'Paid to somebody else', n: 'Insurance', g: 'ded', to: 'other' },
    { k: 'DOTH', sec: 'Paid to somebody else', n: 'Other, paid to somebody else', g: 'ded', own: 1, to: 'other' },
    { k: 'HOSTEL', sec: 'Kept by the company', n: 'Hostel / food', g: 'ded', to: 'co', q: 'Needs the written request of the staff member, and the Labour Department’s permission.' },
    { k: 'DCO', sec: 'Kept by the company', n: 'Other, kept by the company', g: 'ded', own: 1, to: 'co', q: 'The law allows only some deductions, mostly with the written request of the staff member. For a loan or advance use “Loan / advance taken back”.' },
  ];
  const payItem = k => PAY_ITEMS.find(x => x.k === k);
  function payItems(adds, deds) {
    const o = { t: 0, e: 0, eb: 0, s: 0, h: 0, pn: 0, pb: 0, nc: 0, cut: 0, ex: 0, d: 0, kept: 0, to: {} };
    (adds || []).forEach(i => {
      const g = (payItem(i.k) || {}).g, a = r2(g === 'cut' ? -Math.abs(num(i.a)) : num(i.a)); if (!a) return;
      if (g === 'nc') { o.nc = r2(o.nc + a); if (i.p) o.pn = r2(o.pn + a); return; }
      o.t = r2(o.t + a); if (g === 'cut') o.cut = r2(o.cut - a);
      if (i.e) { o.e = r2(o.e + a); if (i.p === 'b') o.eb = r2(o.eb + a); }
      if (i.s) o.s = r2(o.s + a); if (i.h) o.h = r2(o.h + a);
      if (i.p === 'b') o.pb = r2(o.pb + a); else if (i.p) o.pn = r2(o.pn + a); else o.ex = r2(o.ex + a);
    });
    (deds || []).forEach(i => {
      const a = r2(num(i.a)), to = (payItem(i.k) || {}).to || 'other'; if (!a) return;
      o.d = r2(o.d + a); if (to === 'co') o.kept = r2(o.kept + a); else o.to[to] = r2((o.to[to] || 0) + a);
    });
    return o;
  }
  /* Days on the payroll in a month for somebody who joined or left in it (Employment Act s.18A: calendar days). null = the whole month. */
  function partMonth(month, join, resign) {
    const m = String(month || ''); if (!/^\d{4}-\d{2}$/.test(m)) return null;
    const n = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(), day = d => String(d || '').slice(0, 7) === m ? +String(d).slice(8, 10) : 0;
    if (resign && join && String(resign) < String(join)) resign = '';
    const f = day(join) || 1, t = day(resign) || n; if (f === 1 && t === n) return null;
    return { d: t - f + 1, n, f, t };
  }

  /* ---------- leave: Employment Act 1955 minimums (as amended 2023) ----------
   * By years of service: under 2, 2 to under 5, 5 and over. */
  const LEAVE_MIN = { al: [8, 12, 16], ml: [14, 18, 22], hosp: 60, maternity: 98, paternity: 7 };
  const serviceIdx = years => years < 2 ? 0 : years < 5 ? 1 : 2;

  /* ---------- PCB / MTD (monthly tax deduction) ----------
   * LHDN computerised calculation method for normal monthly remuneration:
   *   P   = [Σ(Y−K) + (Y1−K1) + (Y2−K2)×n] − (D + S + Q×C)
   *   PCB = [ (P − M) × R + B − (Z + X) ] ÷ (n + 1)
   * Y: gross paid in earlier months of the year, K: their EPF (employee),
   * Y1/K1: this month, Y2/K2: estimate for each remaining month (= this month),
   * EPF counted for relief is capped at RM4,000 a year,
   * D: individual relief 9,000 (12,000 from 2027); S: spouse relief 4,000 (category 2 only);
   * Q×C: 2,000 per child; Z: zakat paid this year before this month; X: PCB paid earlier this year.
   * Category 1 = single, 2 = married and spouse not working, 3 = married and spouse working.
   * Bonuses: see pcbBonus(). Reliefs for a disability and those claimed with Form TP1 come in as o.relief;
   * a child aged 18+ in a diploma or degree course, or a disabled child, counts as 4 children.
   * Non-residents pay a flat 30%. Results are an estimate: check against LHDN's e-PCB calculator. */
  const pcbD = ya => ya >= 2027 ? 12000 : 9000, PCB_S = 4000, PCB_Q = 2000, PCB_EPF_CAP = 4000;
  // [P from, P to, M, R, B for categories 1 & 3, B for category 2]; a row applies when M < P <= P to
  const PCB_TBL = {
    2027: [[5001, 20000, 5000, .01, -400, -800], [20001, 35000, 20000, .03, -250, -650], [35001, 50000, 35000, .06, 600, 600],
           [50001, 70000, 50000, .11, 1500, 1500], [70001, 100000, 70000, .18, 3700, 3700], [100001, 150000, 100000, .24, 9100, 9100],
           [150001, 400000, 150000, .25, 21100, 21100], [400001, 600000, 400000, .26, 83600, 83600],
           [600001, 1000000, 600000, .28, 135600, 135600], [1000001, Infinity, 1000000, .30, 247600, 247600]],
    2023: [[5001, 20000, 5000, .01, -400, -800], [20001, 35000, 20000, .03, -250, -650], [35001, 50000, 35000, .06, 600, 600],
           [50001, 70000, 50000, .11, 1500, 1500], [70001, 100000, 70000, .19, 3700, 3700], [100001, 400000, 100000, .25, 9400, 9400],
           [400001, 600000, 400000, .26, 84400, 84400], [600001, 2000000, 600000, .28, 136400, 136400], [2000001, Infinity, 2000000, .30, 528400, 528400]],
    2020: [[5001, 20000, 5000, .01, -400, -800], [20001, 35000, 20000, .03, -250, -650], [35001, 50000, 35000, .08, 600, 600],
           [50001, 70000, 50000, .13, 1800, 1800], [70001, 100000, 70000, .21, 4400, 4400], [100001, 250000, 100000, .24, 10700, 10700],
           [250001, 400000, 250000, .245, 46700, 46700], [400001, 600000, 400000, .25, 83450, 83450], [600001, 1000000, 600000, .26, 133450, 133450],
           [1000001, 2000000, 1000000, .28, 237450, 237450], [2000001, Infinity, 2000000, .30, 517450, 517450]]
  };
  const pcbTbl = ya => PCB_TBL[ya >= 2027 ? 2027 : ya >= 2023 ? 2023 : 2020];
  const PCB_CATS = ['Single', 'Married — spouse not working', 'Married — spouse working'];
  const pcbCat = s => s === PCB_CATS[1] ? 2 : s === PCB_CATS[2] ? 3 : 1;
  const up5sen = x => Math.ceil(r2(x) * 20 - 1e-9) / 20 || 0, cut2 = x => (x < 0 ? -1 : 1) * Math.floor(Math.abs(x) * 100 + 1e-6) / 100; // LHDN: keep two decimals, drop the rest; then up to the next 5 sen
  // The month's PCB after zakat. Under RM 10 before zakat nothing is deducted; what is left after zakat is deducted even when it is under RM 10.
  const pcbNet = (raw, zakat, old) => { if (old) { const v = raw - zakat; return { pcb: v < 10 ? 0 : up5sen(v), left: 0 } } const g = raw < 10 ? 0 : raw; return { pcb: up5sen(Math.max(0, g - zakat)), left: Math.max(0, r2(zakat - g)) } };

  /* PCB for a month that also pays a bonus (LHDN "additional remuneration", computerised method):
   *   P(with bonus) = [Σ(Y−K) + (Y1−K1) + (Y2−K2)×n + (Yt−Kt)] − reliefs
   *   PCB on bonus  = [(P − M) × R + B] − (Z + X + PCB on this month's normal pay × (n + 1))
   * Yt: bonus, Kt: EPF on the bonus (within the RM4,000 yearly cap). The month's PCB = normal PCB + PCB on bonus.
   * o: as pcb() plus bonus and bonusEpf (o.gross / o.epf stay the normal pay and its EPF). */
  function pcbBonus(o) {
    const cut = o.old ? x => x : cut2;
    const base = pcb(o), Yt = Math.max(0, num(o.bonus));
    if (!Yt) return Object.assign({}, base, { normal: base.pcb, onBonus: 0 });
    if (base.nonResident) { const b = o.old ? up5sen(Yt * 0.30) : pcbNet(cut2(Yt * 0.30), base.zkLeft).pcb; return Object.assign({}, base, { normal: base.pcb, onBonus: b, pcb: r2(base.pcb + b) }); }
    const month = String(o.month || ''), mo = Math.min(12, Math.max(1, parseInt(month.slice(5, 7), 10) || 1)), n = 12 - mo;
    const cat = pcbCat(o.status), kids = Math.max(0, Math.round(num(o.kids))), y1 = Math.max(0, num(o.gross));
    const Y = num(o.prevGross), K = Math.min(num(o.prevEpf), PCB_EPF_CAP);
    const K1 = Math.min(num(o.epf), Math.max(0, PCB_EPF_CAP - K));
    const K2 = n > 0 ? Math.min(num(o.epf), Math.max(0, (PCB_EPF_CAP - K - K1) / n)) : 0;
    const Kt = Math.min(num(o.bonusEpf), Math.max(0, PCB_EPF_CAP - K - K1 - K2 * n));
    const ya = parseInt(month.slice(0, 4), 10) || new Date().getFullYear();
    const relief = pcbD(ya) + (cat === 2 ? PCB_S : 0) + PCB_Q * kids + Math.max(0, num(o.relief));
    const P = r2((Y - K) + (y1 - K1) + (y1 - K2) * n + (Yt - Kt) - relief);
    const row = pcbTbl(ya).find(r => P > r[2] && P <= r[1]);
    const T = row ? cut((P - row[2]) * row[3]) + (cat === 2 ? row[5] : row[4]) : 0;
    const cs = T - (num(o.prevZakat) + num(o.prevPcb) + Math.max(0, num(base.raw)) * (n + 1));
    const onBonus = o.old ? cs > 0 ? up5sen(cs) : 0 : pcbNet(cut2(cs), num(base.zkLeft)).pcb;
    return Object.assign({}, base, { normal: base.pcb, onBonus, pcb: r2(base.pcb + onBonus), Pb: P });
  }

  /* o: { month:'YYYY-MM', gross (this month's taxable pay), epf (this month's employee EPF),
   *      prevGross, prevEpf, prevPcb, prevZakat, zakat (this month), status, kids, resident,
   *      relief: other reliefs of the year the employee gave with Form TP1,
   *      old: 1 for payslips made before the named pay items: their rounding and zakat rule stay as they were } */
  function pcb(o) {
    const month = String(o.month || ''), mo = Math.min(12, Math.max(1, parseInt(month.slice(5, 7), 10) || 1));
    const y1 = Math.max(0, num(o.gross)), zakat = num(o.zakat);
    if (o.resident === false || o.resident === 'Non-resident') {
      const v = o.old ? r2(y1 * 0.30) : cut2(y1 * 0.30), q = o.old ? { pcb: Math.max(0, up5sen(v - zakat)), left: 0 } : pcbNet(v, zakat); return { pcb: q.pcb, zkLeft: q.left, raw: v, P: null, n: 12 - mo, nonResident: true };
    }
    const n = 12 - mo, cat = pcbCat(o.status), kids = Math.max(0, Math.round(num(o.kids)));
    const Y = num(o.prevGross), K = Math.min(num(o.prevEpf), PCB_EPF_CAP);
    const K1 = Math.min(num(o.epf), Math.max(0, PCB_EPF_CAP - K));
    const K2 = n > 0 ? Math.min(num(o.epf), Math.max(0, (PCB_EPF_CAP - K - K1) / n)) : 0;
    const ya = parseInt(month.slice(0, 4), 10) || new Date().getFullYear();
    const relief = pcbD(ya) + (cat === 2 ? PCB_S : 0) + PCB_Q * kids + Math.max(0, num(o.relief));
    const P = r2((Y - K) + (y1 - K1) + (y1 - K2) * n - relief);
    const row = pcbTbl(ya).find(r => P > r[2] && P <= r[1]);
    if (!row) return { pcb: 0, zkLeft: Math.max(0, zakat), raw: 0, P, n, cat };
    const [, , M, R, B1, B2] = row, B = cat === 2 ? B2 : B1;
    const Z = num(o.prevZakat) + num(o.prevPcb), raw = o.old ? r2(((P - M) * R + B - Z) / (n + 1)) : cut2((cut2((P - M) * R) + B - Z) / (n + 1));
    const q = pcbNet(raw, zakat, o.old);
    return { pcb: q.pcb, zkLeft: q.left, raw, P, n, cat, M, R, B };
  }

  /* ---------- document numbers ----------
   * Next number like INV-26-0001. The year comes from the document's own date. */
  function nextDocNo(existing, pre, date) {
    const ys = String(date || new Date().toISOString().slice(0, 10)).slice(2, 4);
    const re = new RegExp('^' + pre + '-' + ys + '-(\\d+)$'); let mx = 0;
    (existing || []).forEach(no => { const m = String(no || '').match(re); if (m) mx = Math.max(mx, +m[1]); });
    return pre + '-' + ys + '-' + String(mx + 1).padStart(4, '0');
  }
  /* A company's own style, read from one number typed by the user: AB26-0054 → { p: 'AB{yy}-', w: 4, y: '26', n: 54 }, I-000032 → { p: 'I-', w: 6, y: '', n: 32 }.
   * A year standing alone before the running number (last, this or next year) follows the document's date, and the running number starts again each year.
   * Two such groups (25/26, or shop 27 in 27-26) are not guessed: the number just keeps running. */
  function docStyle(txt, date) {
    const m = String(txt || '').trim().match(/^(.{0,24}?)(\d{1,9})$/); if (!m || !+m[2]) return null;
    const Y = +String(date || new Date().toISOString()).slice(0, 4), yr = d => [Y, Y + 1, Y - 1].find(x => d === String(x) || d === String(x).slice(2));
    const g = (m[1].match(/\d+/g) || []).filter(yr); let y = '', p = m[1];
    if (g.length === 1) { y = String(yr(g[0])).slice(2); p = p.replace(/\d+/g, d => d === g[0] ? (d.length === 4 ? '{yyyy}' : '{yy}') : d) }
    return { p, w: m[2].length < 3 && m[2][0] !== '0' ? 1 : m[2].length, y, n: +m[2] };
  }
  /* The next number in that style. st.n = the first number to give (in year st.y). Numbers with more digits count only once the shorter ones are nearly used up,
   * so one mistyped number does not make the series jump. I-000035R (a replaced invoice) counts as 35. */
  function nextStyleNo(existing, st, date) {
    const Y = String(date || new Date().toISOString()).slice(0, 4), pre = st.p.replace('{yyyy}', Y).replace('{yy}', Y.slice(2)), k = pre.toLowerCase(), by = {};
    (existing || []).forEach(no => { const s = String(no || '').trim().replace(/[.\s]+$/, ''), d = s.slice(0, pre.length).toLowerCase() === k && /^(\d{1,9})[a-z]?$/i.exec(s.slice(pre.length)); if (d) by[d[1].length] = Math.max(by[d[1].length] || 0, +d[1]) });
    let mx = by[st.w] || 0; if (st.n && (!st.y || st.y === Y.slice(2))) mx = Math.max(mx, st.n - 1);
    for (let w = st.w; w < 9 && mx >= 0.8 * Math.pow(10, w); w++) mx = Math.max(mx, by[w + 1] || 0);
    return pre + String(mx + 1).padStart(st.w, '0');
  }

  /* ---------- price by size (construction): one piece = length × width × rate per m², thickness × length × width × density × rate per kg, or length × rate per metre ----------
   * z = {m:'m2'|'kg'|'m', l, w, u:'mm'|'m'|'ft', t: thickness mm, d: density (kg per m² for each mm), r: rate}. The price of one piece is rounded to the sen. */
  const SZ_MAT = [['Aluminium', 2.71], ['Mild steel / GI', 7.85], ['Stainless steel', 7.93], ['Copper', 8.96], ['Brass', 8.5]];
  const SZ_U = { mm: 0.001, m: 1, ft: 0.3048 }, SZ_PER = { m2: 'm²', kg: 'kg', m: 'metre' };
  const szN = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0 }, szR = (n, d) => { const f = Math.pow(10, d); return Math.round(n * f + 1e-7) / f };
  // what one piece measures: m², kg or metres (null = a size is still missing)
  function sizeOne(z) {
    if (!z) return null; const k = SZ_U[z.u] || SZ_U.mm, l = szN(z.l) * k, w = szN(z.w) * k;
    if (z.m === 'm') return l || null;
    const a = l * w; if (z.m === 'kg') return a * szN(z.t) * szN(z.d) || null;
    return a || null;
  }
  const sizePrice = z => { const q = sizeOne(z); return q && szN(z.r) ? szR(q * szN(z.r), 2) : null };
  function sizeText(z) {
    if (!sizeOne(z)) return ''; const u = SZ_U[z.u] ? z.u : 'mm', n = v => String(szN(v));
    return z.m === 'm' ? n(z.l) + ' ' + u : (z.m === 'kg' ? n(z.t) + (u === 'mm' ? '' : ' mm') + ' × ' : '') + n(z.l) + ' × ' + n(z.w) + ' ' + u;
  }
  const szThk = z => szN(z.t) + ' mm thick';
  // the sizes already typed in the description are not printed a second time
  function sizeDesc(base, z) {
    base = String(base || '').trim(); const t = sizeText(z); if (!t) return base; if (!base) return t;
    const e = v => { const n = String(szN(v)); return n.replace('.', '\\.') + (n.includes('.') ? '0*' : '(?:\\.0+)?') }, un = '\\s*(?:mm|m|ft)?\\s*', has = p => new RegExp('(?:^|[^\\d.])' + p + '(?![\\d.]*\\d)', 'i').test(base);
    if (z.m === 'm') return has(e(z.l)) ? base : base + ' ' + t;
    if (!has(e(z.l) + un + '[x×*]\\s*' + e(z.w)) && !has(e(z.w) + un + '[x×*]\\s*' + e(z.l))) return base + ' ' + t;
    return z.m === 'kg' && !has(e(z.t) + '\\s*(?:mm|[x×*])') ? base + ' ' + szThk(z) : base;
  }
  function sizeBase(desc, z) {
    desc = String(desc || '').trim(); const t = sizeText(z); if (!t) return desc; if (desc === t) return '';
    for (const x of [t].concat(z.m === 'kg' ? [szThk(z)] : [])) if (desc.endsWith(' ' + x)) return desc.slice(0, -x.length).trim();
    return desc;
  }
  // a rate is shown with 2 decimals, or up to 4 when it needs them
  const szRate = r => { const t = String(szR(szN(r), 4)), n = (t.split('.')[1] || '').length; return n > 2 ? t : szN(r).toFixed(2) };
  // the rate that gives exactly this price for one piece (fewest decimals)
  function sizeRate(z, price) {
    const q = sizeOne(z), p = szN(price); if (!q || !p) return 0;
    for (let d = 0; d <= 6; d++) { const r = szR(p / q, d); if (r && Math.abs(sizePrice(Object.assign({}, z, { r })) - p) < 0.005) return r }
    return p / q;
  }
  // second line on the PDF: how the price of one piece was worked out (the rate is left out when the price was typed by hand)
  function sizeNote(z, price) {
    const q = sizeOne(z); if (!q) return ''; const p = sizePrice(z), s = String(szR(q, 4)) + ' ' + (z.m === 'm' ? 'm' : SZ_PER[z.m] || 'm²');
    return p != null && Math.abs(p - Number(price)) < 0.005 ? s + ' × ' + szRate(z.r) + ' per ' + (SZ_PER[z.m] || 'm²') : s + ' each';
  }
  // reads the size out of a description such as "PANEL 1133MM X 1416MM", "1.133 x 1.416", "3 x 1133 x 1416" or "FS200 X 2700" (a profile: only the length counts)
  function sizeRead(desc) {
    const s = String(desc || ''), N = '\\d+(?:\\.\\d+)?\\s*(?:mm|m|ft)?', X = '\\s*[x×*]\\s*', part = t => { const m = t.match(/^(\d+(?:\.\d+)?)\s*(mm|m|ft)?/i); return { n: +m[1], dot: /\./.test(m[1]), u: (m[2] || '').toLowerCase() } };
    let m = s.match(new RegExp('(?:^|[^\\w.])(' + N + '(?:' + X + N + ')+)(?![\\w.])', 'i'));
    if (m && !/^\s*[x×*]\s*\d/i.test(s.slice(m.index + m[0].length))) {
      const p = m[1].split(/[x×*]/i).map(t => part(t.trim())), d = p.slice(-2), out = { l: d[0].n, w: d[1].n, u: d[1].u || d[0].u };
      if (p.length > 3 || (p.length === 3 && !(p[0].n <= 50 && p[0].u !== 'm' && d[0].n > p[0].n && d[1].n > p[0].n))) return null;
      if (!out.u) { if (Math.max(out.l, out.w) >= 20) out.u = 'mm'; else if (d[0].dot || d[1].dot) out.u = 'm'; else return null }
      return p.length === 3 ? Object.assign({ t: p[0].n }, out) : out;
    }
    m = s.match(new RegExp('[A-Z]+\\s?\\d+' + X + '(\\d+(?:\\.\\d+)?)\\s*(mm|m)?(?![\\w.])', 'i')); return m && +m[1] >= 100 ? { m: 'm', l: +m[1], u: (m[2] || 'mm').toLowerCase() } : null;
  }

  /* ---------- period lock ----------
   * The date a record belongs to: date, payroll month (its real last day, e.g. 30 November), or leave start.
   * The database has the same rule (gl_month_end, gl_rec_date in sql/35-month-lock.sql and sql/38-lock-early-payments.sql). */
  function monthLast(m) {
    const x = /^(\d{4})-(0[1-9]|1[0-2])/.exec(String(m || ''));
    return x ? x[0] + '-' + String(new Date(Date.UTC(+x[1], +x[2], 0)).getUTCDate()).padStart(2, '0') : String(m || '').slice(0, 7) + '-31';
  }
  function recDate(r) {
    if (!r) return '';
    if (r.t === 'stat' && r.date) return String(r.date); // EPF, SOCSO, tax: the day paid, as in the books
    if (r.t === 'pay' || r.t === 'stat') return r.month ? monthLast(r.month) : '';
    if (r.t === 'leave') return String(r.from || '');
    if (r.t === 'claim') return String(r.date || r.from || '');
    if (['cust', 'sup', 'staff', 'set', 'cp204', 'idate', 'mem'].includes(r.t)) return '';
    return String(r.date || '');
  }
  /* Money that moved inside the locked period on an invoice, bill, payslip or claim of a later period (a deposit, a salary paid early).
   * It is in the closed books from the day it was paid, so what counts in the books (date, amount, how it was paid) is locked too;
   * numbers and notes are not. The database has the same rule (gl_locked_pays in sql/38-lock-early-payments.sql). */
  const PAYF = ['k', 'd', 'a', 'fa', 'm', 'bk', 'fac', 'fd', 'who', 'rf', 'ct', 'rel', 'ac', 'off', 'rb', 'rbd'];
  function lockedPays(r, lockDate) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(lockDate || '')) return [];
    const inn = d => !!d && String(d) <= lockDate, T = r.t;
    const one = p => { const o = {}; PAYF.forEach(k => { if (p[k] !== undefined && p[k] !== null && p[k] !== '') o[k] = p[k]; }); return o; };
    const L = ['sale', 'pur', 'pay'].includes(T) ? (Array.isArray(r.pays) ? r.pays : []).filter(p => p && inn(p.d || (T === 'pay' ? '' : r.date))).map(one) : [];
    if ((T === 'pay' || T === 'claim') && inn(r.paidDate)) L.unshift(one({ d: r.paidDate, m: r.paidMethod, bk: r.paidBk, ...(T === 'claim' ? { a: r.amt, k: r.status } : {}) }));
    return L.map(x => [JSON.stringify(x), x]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1]); // the order of the payments does not count
  }
  const isLocked = (r, lockDate) => { const d = recDate(r); return !!(d && lockDate && /^\d{4}-\d{2}-\d{2}$/.test(lockDate) && d <= lockDate); };

  // ---------- Leave balances (shared by the app and the staff leave page) ----------
  // Company leave tiers (days for <2, 2–5, >5 years' service). Never below LEAVE_MIN.
  const TIERS = { A: { al: [12, 14, 16], ml: [14, 18, 22] }, B: { al: [14, 16, 20], ml: [14, 18, 22] } };
  const CALDAY_LEAVE = ['Maternity', 'Paternity']; // counted in calendar days, not working days
  const pd = s => { const p = String(s || '').split('-').map(Number); return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1); };
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
  const dayDiff = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  // Years of service: as at 1 January (default), or by 31 December when the policy says svc 'end' — staff then move up in the year they reach 2 / 5 years.
  function tierIdx(st, year, pol) { if (!st.join) return 0; const at = pol && pol.svc === 'end' ? new Date(year, 11, 31) : new Date(year, 0, 1); const j = pd(st.join), y = at.getFullYear() - j.getFullYear() - (at.getMonth() < j.getMonth() || (at.getMonth() === j.getMonth() && at.getDate() < j.getDate()) ? 1 : 0); return serviceIdx(y); } // full years by the calendar: 01/01/2025 to 01/01/2027 is 2 years
  // Days of leave between two dates. Sundays and public holidays (list or "YYYY-MM-DD, …" text) don't count;
  // Saturday counts half a day only when halfSat is true (or halfSat is a number: 0, 0.5 or 1 day).
  function leaveDays(f, t, type, ph, halfSat) {
    if (!f || !t || t < f) return 0;
    if (CALDAY_LEAVE.includes(type)) return dayDiff(f, t) + 1;
    const hol = new Set((Array.isArray(ph) ? ph : String(ph || '').split(/[\s,]+/)).filter(Boolean));
    let n = 0, d = f, g = 0;
    while (d <= t && g++ < 400) { const w = pd(d).getDay(); if (!hol.has(d) && w !== 0) { if (w === 6) n += halfSat === true ? 0.5 : num(halfSat); else n++; } d = addD(d, 1); }
    return n;
  }
  // Annual leave carried into a year (max 5). An amount typed for that year (st.cfy[year]) wins.
  // Up to CF_BASE (2026) the old single st.cf number applies, as before. From the next year it is
  // worked out: the unused annual leave of the year before, 0 to 5 days.
  const CF_BASE = 2026;
  // Company leave policy (all optional): scales {A:{al:[3],ml:[3]},B:{...}} for under 2 / 2-5 / over 5 years' service,
  // start: 'confirm' (earned monthly from the confirmation date, the default), 'join' (earned monthly from the join date)
  // or 'full' (the full year from 1 January; the year of joining pro-rated), cfMax: most days carried into the next year (default 5).
  const cfMaxOf = pol => pol && pol.cfMax !== undefined && pol.cfMax !== null && pol.cfMax !== '' ? Math.max(0, num(pol.cfMax)) : 5;
  function cfOf(st, leaves, year, td, pol) {
    const o = st.cfy && typeof st.cfy === 'object' ? st.cfy : {}, k = String(year);
    const mx = cfMaxOf(pol);
    if (o[k] !== undefined && o[k] !== null && o[k] !== '') return Math.min(mx, Math.max(0, num(o[k])));
    if (year <= CF_BASE || year > 2100) return Math.min(mx, num(st.cf));
    if (st.join && String(st.join).slice(0, 4) > String(year - 1)) return 0;
    const p = leaveBal(st, leaves, year - 1, td, pol);
    return Math.min(mx, Math.max(0, Math.floor(p.aBal * 2) / 2));
  }
  // Balances for one staff member in one year. leaves: all leave records (any staff); td: today "YYYY-MM-DD".
  function leaveBal(st, leaves, year, td, pol) {
    const sc = pol && pol.scales || {}, tk = sc[st.tier] || TIERS[st.tier] ? st.tier : 'A', t = { al: (sc[tk] && sc[tk].al) || (TIERS[tk] || TIERS.A).al, ml: (sc[tk] && sc[tk].ml) || (TIERS[tk] || TIERS.A).ml }, i = tierIdx(st, year, pol), has = k => num(st[k]) > 0; // blank or 0 = no own number, the scale applies
    const yv = k => { const o = st[k + 'y']; return o && typeof o === 'object' && o[String(year)] !== undefined && o[String(year)] !== null && o[String(year)] !== '' ? num(o[String(year)]) : null; }; // own number for this year only (aly / mly); next year the scale applies again
    const ya = yv('al'), ym = yv('ml');
    const al0 = ya !== null ? ya : has('al') ? num(st.al) : t.al[i], ml0 = ym !== null ? ym : has('ml') ? num(st.ml) : t.ml[i], al = Math.max(al0, LEAVE_MIN.al[i]), ml = Math.max(ml0, LEAVE_MIN.ml[i]), raised = al > al0 || ml > ml0, rA = al > al0, rM = ml > ml0;
    const lv = (leaves || []).filter(l => l.staff === st.name && l.status === 'Approved' && String(l.from).startsWith(String(year)));
    const sumD = a => a.reduce((s, l) => s + num(l.days), 0);
    const tA = sumD(lv.filter(l => l.type === 'Annual')), tM = sumD(lv.filter(l => l.type === 'Medical')), tH = sumD(lv.filter(l => l.type === 'Hospitalisation')), cf = cfOf(st, leaves, year, td, pol);
    const yS = year + '-01-01', yE = year + '-12-31', start = pol && pol.start === 'join' ? (st.join || '') : (st.confirm || ''), from_ = start > yS ? start : yS; // annual leave is earned only from the confirmation date
    let end = String(year) === td.slice(0, 4) ? td : yE; if (st.resign && st.resign < end) end = st.resign;
    // mth 'start' (company policy): a month counts from its first day, so the month in progress is already earned.
    let endM = end; if (pol && pol.mth === 'start') { const q = pd(end); endM = iso(new Date(q.getFullYear(), q.getMonth() + 1, 0)); if (endM > yE) endM = yE; if (st.resign && st.resign < endM) endM = st.resign; }
    const e = pd(addD(endM, 1)), a = pol && pol.mth === 'start' ? pd(String(from_).slice(0, 8) + '01') : pd(from_);
    const months = !start || end < from_ ? 0 : Math.max(0, Math.min(12, (e.getFullYear() - a.getFullYear()) * 12 + (e.getMonth() - a.getMonth()) - (e.getDate() < a.getDate() ? 1 : 0)));
    let confirmed = !!st.confirm && st.confirm <= td, earned = !start || start > end ? 0 : Math.floor(al * months / 12 * 2) / 2;
    const mlE = (st.join || yS) > end ? 0 : ml; // medical leave from the first day of work
    let status = st.resign && st.resign <= td ? 'Resigned ' + st.resign : !st.confirm ? 'No confirm date' : st.confirm > td ? 'Probation until ' + st.confirm : 'Confirmed';
    if (pol && pol.start === 'join' && !(st.resign && st.resign <= td)) status = st.join ? 'Earning from join date' + (st.confirm > td ? ' · probation until ' + st.confirm : '') : 'No join date';
    // fullYear (a company rule, e.g. FACADE RESOURCES): the whole year's annual leave from the start date, no wait for confirmation;
    // only the year of joining is pro-rated by the months left (a start on the 1st counts that month), rounded to the nearest day.
    if (st.fullYear || (pol && pol.start === 'full')) {
      const j = String(st.join || '');
      if (j && j.slice(0, 4) > String(year)) earned = 0;
      else if (j && j.slice(0, 4) === String(year)) { const mon = 12 - num(j.slice(5, 7)) + (num(j.slice(8, 10)) === 1 ? 1 : 0), x = al * mon / 12; earned = Math.floor(x) + (x - Math.floor(x) >= 0.5 ? 1 : 0); }
      else earned = al;
      confirmed = true; if (!(st.resign && st.resign <= td)) status = 'Full year from start date';
    }
    return { al, ml, raised, rA, rM, cf, tA, tM, tH, months, earned, mlE, status, confirmed, aBal: r2(earned + cf - tA), mBal: r2(mlE - tM),
      hBal: (st.join || yS) > end ? 0 : r2(LEAVE_MIN.hosp - tM - tH), unpaid: sumD(lv.filter(l => l.type === 'Unpaid')) };
  }

  // Annual leave a staff member can still apply for: the balance earned by the leave's start date
  // (or today, if later), less other annual leave still waiting for approval in the same year.
  function annualLeft(st, leaves, rec, td, pol) {
    const from = String(rec.from || td), yr = from.slice(0, 4), at = from > td ? from : td;
    const others = (leaves || []).filter(l => !(rec.id && l.id === rec.id));
    const b = leaveBal(st, others, +yr, at, pol);
    const pend = r2(others.filter(l => l.staff === st.name && l.type === 'Annual' && (l.status || 'Pending') === 'Pending' && String(l.from).startsWith(yr)).reduce((s, l) => s + num(l.days), 0));
    return { avail: r2(b.aBal - pend), bal: b.aBal, pend };
  }

  /* ---------- Hire purchase / term loan: monthly instalments ---------- */
  // Monthly instalment for a loan of P over n months at rate % a year. flat: interest on the full amount for the whole period.
  function loanIns(P, n, rate, flat) {
    P = num(P); n = Math.round(num(n)); rate = num(rate); if (!(P > 0) || !(n > 0)) return 0;
    if (flat) return r2((P + P * rate / 100 * n / 12) / n);
    const i = rate / 1200; return r2(i > 0 ? P * i / (1 - Math.pow(1 + i, -n)) : P / n);
  }
  // Splits every instalment of A into interest and loan with the effective interest rate (reducing balance).
  // The loan parts add up to P exactly; the interest adds up to n x A - P. rows: {k, ins, int, prin, bal}
  function loanPlan(P, n, A) {
    P = r2(num(P)); n = Math.round(num(n)); A = r2(num(A)); const rows = [];
    if (!(P > 0) || !(n > 0) || !(A > 0)) return { rows, total: 0, int: 0, eir: 0, flat: 0 };
    let i = 0;
    if (A * n > P + 0.004) { let lo = 0, hi = 1; while (A * (1 - Math.pow(1 + hi, -n)) / hi > P && hi < 1e6) hi *= 2;
      for (let t = 0; t < 200; t++) { const m = (lo + hi) / 2; if (!m) break; if (A * (1 - Math.pow(1 + m, -n)) / m > P) lo = m; else hi = m; } i = (lo + hi) / 2; }
    let bal = P;
    for (let k = 1; k <= n && bal > 0.004; k++) {
      const last = k === n; let int = r2(bal * i), prin = r2(A - int);
      if (last || prin >= bal) { prin = bal; int = i > 0 ? Math.max(0, r2(A - bal)) : 0; }
      bal = r2(bal - prin); rows.push({ k, ins: r2(prin + int), int, prin, bal });
    }
    const total = r2(rows.reduce((s, x) => s + x.ins, 0)), intT = r2(total - P);
    return { rows, total, int: intT, eir: i * 1200, flat: intT / P / (n / 12) * 100 };
  }

  const api = { loanIns, loanPlan, num, r2, TAX_TABLES, taxTables, bands, RELIEF_YA, RELIEF_CAPS, RELIEF_GROUPS, reliefList, reliefs, personalTax, SOC_HI, SOC_ER, SOC_EE, SOC_SK, socBand, eisAmt, epfBand, skRate, statutory, RULES_FROM, isSenior, nricDob, pcbBonus, PAY_ITEMS, payItem, payItems, partMonth, LEAVE_MIN, serviceIdx,
    PCB_CATS, pcb, nextDocNo, docStyle, nextStyleNo, monthLast, recDate, isLocked, lockedPays, TIERS, CALDAY_LEAVE, tierIdx, leaveDays, leaveBal, annualLeft, cfOf, CF_BASE, cfMaxOf,
    SZ_MAT, sizeOne, sizePrice, sizeRate, szRate, sizeText, sizeDesc, sizeBase, sizeNote, sizeRead };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.GLCalc = api;
})(typeof self !== 'undefined' ? self : this);
