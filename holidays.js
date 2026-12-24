/* Public holidays by state (GLHol).
   Official source: "Jadual Hari Kelepasan Am 2027", Bahagian Kabinet, Perlembagaan dan Perhubungan Antara Kerajaan, Jabatan Perdana Menteri
   (www.kabinet.gov.my, HKA_2027.pdf). Replacement days: Holidays Act 1951 s.3 — a holiday on the weekly rest day moves to the next day,
   and to the day after when that day is already a holiday — checked against publicholidays.com.my.
   Row: [MM-DD, name, states ('*' = all, '-A,B' = all except), flag]. Flag: 'm' = the date may still change, 'r' = replacement day,
   '?' = the state has not confirmed it: shown, but not ticked. To add a year, add its list to YEARS (tests/holidays.test.js checks it). */
(function (root, make) { const api = make(); if (typeof module === 'object' && module.exports) module.exports = api; else root.GLHol = api; })(typeof self !== 'undefined' ? self : this, function () {
  const STATES = { JHR: 'Johor', KDH: 'Kedah', KTN: 'Kelantan', MLK: 'Melaka', NSN: 'Negeri Sembilan', PHG: 'Pahang', PNG: 'Pulau Pinang', PRK: 'Perak', PLS: 'Perlis',
    SGR: 'Selangor', TRG: 'Terengganu', SBH: 'Sabah', SWK: 'Sarawak', KUL: 'Wilayah Persekutuan Kuala Lumpur', LBN: 'Wilayah Persekutuan Labuan', PJY: 'Wilayah Persekutuan Putrajaya' };
  const YEARS = { 2027: [
    ['01-01', 'New Year’s Day', '-JHR,KDH,KTN,PLS,TRG'],
    ['01-06', 'Israk and Mikraj', 'KDH,NSN,PLS,TRG'],
    ['01-14', 'Birthday of the Yang di-Pertuan Besar of Negeri Sembilan', 'NSN'],
    ['01-22', 'Thaipusam', 'KUL,PJY,JHR,NSN,PRK,PNG,SGR'],
    ['01-22', 'Thaipusam', 'KDH', '?'],
    ['02-01', 'Federal Territory Day', 'KUL,LBN,PJY'],
    ['02-06', 'Chinese New Year', '*'],
    ['02-07', 'Chinese New Year (2nd day)', '*'],
    ['02-08', 'Chinese New Year (replacement)', '-JHR,KDH,KTN,TRG', 'r'],
    ['02-08', 'Chinese New Year (replacement)', 'KTN,TRG', '?'],
    ['02-08', 'First day of Ramadan', 'JHR,KDH', 'm'],
    ['02-09', 'Chinese New Year (replacement)', 'JHR', 'r'],
    ['02-20', 'Declaration of Independence Day', 'MLK'],
    ['02-24', 'Nuzul Al-Quran', 'KUL,LBN,PJY,KTN,PHG,PRK,PLS,PNG,SGR,TRG'],
    ['03-04', 'Installation of the Sultan of Terengganu', 'TRG'],
    ['03-10', 'Hari Raya Aidilfitri', '*', 'm'],
    ['03-11', 'Hari Raya Aidilfitri (2nd day)', '*', 'm'],
    ['03-12', 'Hari Raya Aidilfitri (3rd day)', 'MLK', 'm'],
    ['03-23', 'Birthday of the Sultan of Johor', 'JHR'],
    ['03-26', 'Good Friday', 'SBH,SWK'],
    ['03-30', 'Birthday of the Governor of Sabah', 'SBH'],
    ['04-26', 'Birthday of the Sultan of Terengganu', 'TRG'],
    ['05-01', 'Labour Day', '*'],
    ['05-02', 'Labour Day (replacement)', 'KTN,TRG', '?'],
    ['05-16', 'Arafat Day', 'KTN,TRG', 'm'],
    ['05-17', 'Hari Raya Haji', '*', 'm'],
    ['05-17', 'Birthday of the Raja of Perlis', 'PLS'],
    ['05-18', 'Hari Raya Haji (2nd day)', 'KDH,KTN,PLS,TRG', 'm'],
    ['05-20', 'Wesak Day', '*'],
    ['05-22', 'Hari Hol of Pahang', 'PHG'],
    ['05-30', 'Harvest Festival (Kaamatan)', 'SBH,LBN'],
    ['05-31', 'Harvest Festival (2nd day)', 'SBH,LBN'],
    ['06-01', 'Harvest Festival (replacement)', 'SBH,LBN', '?'],
    ['06-01', 'Gawai Dayak', 'SWK'],
    ['06-02', 'Gawai Dayak (2nd day)', 'SWK'],
    ['06-06', 'Awal Muharram', '*'],
    ['06-07', 'Birthday of the Yang di-Pertuan Agong', '*'],
    ['06-08', 'Awal Muharram (replacement)', '-KDH,KTN,TRG', 'r'],
    ['06-20', 'Birthday of the Sultan of Kedah', 'KDH'],
    ['07-07', 'George Town World Heritage Day', 'PNG'],
    ['07-10', 'Birthday of the Governor of Penang', 'PNG'],
    ['07-11', 'Hari Hol of Sultan Iskandar', 'JHR'],
    ['07-12', 'Hari Hol of Sultan Iskandar (replacement)', 'JHR', '?'],
    ['07-22', 'Sarawak Day', 'SWK'],
    ['07-30', 'Birthday of the Sultan of Pahang', 'PHG'],
    ['08-15', 'Prophet Muhammad’s Birthday', '*'],
    ['08-16', 'Prophet Muhammad’s Birthday (replacement)', '-KDH,KTN,TRG', 'r'],
    ['08-24', 'Birthday of the Governor of Melaka', 'MLK'],
    ['08-31', 'National Day', '*'],
    ['09-16', 'Malaysia Day', '*'],
    ['09-29', 'Birthday of the Sultan of Kelantan', 'KTN'],
    ['09-30', 'Birthday of the Sultan of Kelantan (2nd day)', 'KTN'],
    ['10-09', 'Birthday of the Governor of Sarawak', 'SWK'],
    ['10-28', 'Deepavali', '-SWK', 'm'],
    ['11-05', 'Birthday of the Sultan of Perak', 'PRK'],
    ['12-11', 'Birthday of the Sultan of Selangor', 'SGR'],
    ['12-24', 'Christmas Eve', 'SBH'],
    ['12-25', 'Christmas Day', '*'],
    ['12-26', 'Christmas Day (replacement)', 'KTN', '?'],
    ['12-26', 'Israk and Mikraj', 'KDH,NSN,PLS,TRG'],
    ['12-27', 'Israk and Mikraj (replacement)', 'NSN,PLS', 'r'],
    ['12-27', 'Christmas Day (replacement)', 'TRG', '?'],
  ] };
  const has = (rule, c) => rule === '*' || (rule[0] === '-' ? !rule.slice(1).split(',').includes(c) : rule.split(',').includes(c));
  // State code from a state name or a whole address (the last state named in it wins); '' when there is none.
  const WORDS = [['KUL', 'KUALA LUMPUR|K\\.? ?L\\.?'], ['LBN', 'LABUAN'], ['PJY', 'PUTRAJAYA'], ['JHR', 'JOHOR'], ['KDH', 'KEDAH'], ['KTN', 'KELANTAN'], ['MLK', 'MELAKA|MALACCA'], ['NSN', 'NEGERI SEMBILAN|N\\. ?SEMBILAN'],
    ['PHG', 'PAHANG'], ['PNG', 'PULAU PINANG|P\\. ?PINANG|PENANG'], ['PRK', 'PERAK'], ['PLS', 'PERLIS'], ['SBH', 'SABAH'], ['SWK', 'SARAWAK'], ['SGR', 'SELANGOR'], ['TRG', 'TERENGGANU']];
  function stateOf(...texts) {
    for (const t of texts) { const s = String(t || '').toUpperCase(); if (STATES[s]) return s; let best = '', at = -1;
      for (const [c, w] of WORDS) { const re = new RegExp('(^|[^A-Z])(' + w + ')(?![A-Z])', 'g'); let m; while ((m = re.exec(s))) if (m.index > at) { at = m.index; best = c; } }
      if (best) return best; }
    return '';
  }
  const years = () => Object.keys(YEARS);
  // Every holiday of a state in a year; holidays on the same day are joined. sure: false = not confirmed by the state yet.
  function list(state, year) {
    const c = stateOf(state), by = {}; if (!c) return [];
    (YEARS[year] || []).filter(r => has(r[2], c)).forEach(([md, n, , f]) => { const d = year + '-' + md, o = by[d] = by[d] || { d, n: '', sure: false, rep: false, may: false };
      o.n += (o.n ? ' / ' : '') + n; if (f !== '?') o.sure = true; if (f === 'r') o.rep = true; if (f === 'm') o.may = true; });
    return Object.values(by).sort((a, b) => a.d < b.d ? -1 : 1);
  }
  const dates = (state, year) => list(state, year).filter(x => x.sure).map(x => x.d);
  // Dates typed as YYYY-MM-DD or DD/MM/YYYY (list or text) → sorted, no doubles; anything that is not a real date is left out.
  function parse(ph) {
    const out = new Set();
    (Array.isArray(ph) ? ph : String(ph || '').split(/[\s,;]+/)).forEach(x => { x = String(x || '').trim(); const m = x.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
      const d = m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : x; const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T00:00:00Z') : null;
      if (t && !isNaN(t) && t.toISOString().slice(0, 10) === d) out.add(d); });
    return [...out].sort();
  }
  // The dates in use: the company's own; for a year with none of its own, the list of its state.
  function use(ph, state) { const own = parse(ph), c = stateOf(state); if (!c) return own; const add = years().filter(y => !own.some(d => d.startsWith(y))).flatMap(y => dates(c, y)); return parse([...own, ...add]); }
  // The company moved to another state: its old state's days go, the new state's come in, days typed by the company itself stay.
  function move(ph, from, to) { const a = stateOf(from), b = stateOf(to); if (!b) return parse(ph); if (a === b) return use(ph, b);
    const old = new Set(a ? years().flatMap(y => list(a, y).map(x => x.d)) : []); return parse([...parse(ph).filter(d => !old.has(d)), ...years().flatMap(y => dates(b, y))]); }
  return { STATES, YEARS, stateOf, years, list, dates, parse, use, move };
});
