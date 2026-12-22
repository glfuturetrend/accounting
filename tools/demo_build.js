// Builds demo.html: a public, read-only demo of the portal with a made-up company and sample data.
// Run through the test harness so the real portal code draws every page:
//   node /home/claude/harness/run.js index.html tools/demo_build.js
// Output: demo.html next to index.html. No log-in, no database: the pages are drawn once and saved as HTML.
const fs = require('fs'), path = require('path');
module.exports = async (T, w) => {
  const X = T.X, CO = 'BLOOM WELLNESS SDN BHD', r = [];
  const add = o => { const x = Object.assign({ id: 'd' + r.length, co: CO }, o); r.push(x); return x; };
  const today = X('today()'), Y = today.slice(0, 4), d = n => X(`addD(today(),${n})`);
  const ms = m => `${Y}-${String(m).padStart(2, '0')}`;
  const last = m => X(`monEnd('${ms(m)}-01',0)`);
  const nowM = +today.slice(5, 7);
  // ---- company ----
  X(`COMP=[{name:${JSON.stringify(CO)},customer:'Bloom Wellness',appt:true,perms:{plan:'diamond'}}];co=${JSON.stringify(CO)};LOADED.add(co);mode='db'`);
  const svcs = [{ n: 'Signature facial', m: 60, p: 168, c: 25, g: 'Face' }, { n: 'Hydrating facial', m: 90, p: 238, c: 35, g: 'Face' }, { n: 'Full body massage', m: 60, p: 148, c: 20, g: 'Body' },
    { n: 'Hot stone massage', m: 90, p: 218, c: 30, g: 'Body' }, { n: 'Manicure & pedicure', m: 75, p: 98, c: 15, g: 'Nails' }];
  const ther = ['Aina', 'Mei Ling', 'Priya', 'Siti'];
  add({ t: 'set', ctype: 'SDN BHD', regno: '202401012345 (1555555-K)', addr: 'No. 12, Jalan Demo 3, Taman Contoh', city: 'Petaling Jaya', postcode: '47301', state: 'Selangor', phone: '03-1234 5678',
    fye: `${Y}-12-31`, cpFrom: today, cp204amt: 48000, cashOpen: 5000, bankOpen: 60000, obDate: `${Y}-01-01`, bk_on: 'true', bk_slug: 'bloom-demo', bk_title: 'Bloom Wellness', bk_services: svcs, bk_staff: ther,
    bk_open: '10:00', bk_close: '20:00', bk_days: '1,2,3,4,5,6', bk_step: '30', mb_fee: 100, mb_months: 12 });
  // ---- customers ----
  const custs = ['Nur Aisyah', 'Tan Mei Yee', 'Kavitha Raj', 'Lim Siew Ling', 'Farah Hanim', 'Wong Jia Hui', 'Deepa Nair', 'Chong Pei Shan', 'Syafiqah Ali', 'Grace Teo', 'Hotel Seri Damai Sdn Bhd', 'Corporate Wellness Asia Sdn Bhd'];
  custs.forEach((n, i) => add({ t: 'cust', name: n, phone: '01' + (2 + i % 7) + '-' + (3000000 + i * 1371), terms: i >= 10 ? 30 : 0 }));
  // ---- sales: walk-in services each month + two corporate invoices on credit ----
  let inv = 0;
  for (let m = 1; m <= nowM; m++) {
    const days = m === nowM ? +today.slice(8, 10) : +last(m).slice(8, 10);
    const pk = [['Facial package — 10 sessions', 1580], ['Massage package — 10 sessions', 1380], ['Bridal glow package', 2380], ['Couple spa day', 760]];
    for (let k = 0; k < 14; k++) {
      const day = Math.min(days, 1 + Math.floor(k * days / 14)), dt = `${ms(m)}-${String(day).padStart(2, '0')}`;
      const it = k % 5 === 4 ? { desc: 'Walk-in services — week total (' + (8 + (m + k) % 6) + ' customers)', qty: 1, price: 4200 + ((m * 7 + k * 3) % 9) * 260 } : (() => { const x = pk[(m + k) % pk.length], q = 1 + ((m + k) % 4 === 0); return { desc: x[0], qty: q, price: x[1] }; })();
      add({ t: 'sale', no: `INV-${Y.slice(2)}-${String(++inv).padStart(4, '0')}`, date: dt, cust: k % 5 === 4 ? 'Walk-in customers' : custs[(m + k) % 10], terms: 0, tax: 0, items: [it], pays: [{ d: dt, a: it.qty * it.price, m: k % 3 ? 'Debit Card' : k % 2 ? 'Cash' : 'Bank transfer' }] });
    }
    { const dt = `${ms(m)}-20`; const amt = 9800 + (m % 4) * 1350; add({ t: 'sale', no: `INV-${Y.slice(2)}-${String(++inv).padStart(4, '0')}`, date: dt, cust: m % 2 ? 'Hotel Seri Damai Sdn Bhd' : 'Corporate Wellness Asia Sdn Bhd', terms: 30, tax: 0, items: [{ desc: 'Staff wellness day — massage and facial packages', qty: 1, price: amt }], pays: m < nowM - 1 ? [{ d: X(`addD('${dt}',28)`), a: amt, m: 'Bank transfer' }] : [] }); }
  }
  // ---- purchases and expenses ----
  for (let m = 1; m <= nowM; m++) {
    const dt = `${ms(m)}-05`;
    add({ t: 'pur', no: `SB-${m}01`, date: dt, sup: 'Pure Skin Supplies Sdn Bhd', terms: 30, tax: 0, items: [{ desc: 'Facial products and massage oils', qty: 1, price: 2600 + (m % 3) * 300 }], pays: m < nowM ? [{ d: X(`addD('${dt}',25)`), a: 2600 + (m % 3) * 300, m: 'Bank transfer' }] : [] });
    add({ t: 'exp', no: `EX-${m}01`, invDate: `${ms(m)}-01`, date: `${ms(m)}-01`, cat: 'Rent', amt: 6500, method: 'Bank transfer', payee: 'Demo Properties Sdn Bhd' });
    add({ t: 'exp', no: `EX-${m}02`, invDate: `${ms(m)}-12`, date: `${ms(m)}-12`, cat: 'Utilities', amt: 780 + (m % 4) * 60, method: 'Bank transfer', payee: 'TNB / Air Selangor' });
    add({ t: 'exp', no: `EX-${m}03`, invDate: `${ms(m)}-18`, date: `${ms(m)}-18`, cat: 'Marketing', amt: 650, method: 'Credit Card', payee: 'Social media ads' });
  }
  // ---- staff, payroll, statutory payments ----
  const staff = [['Aina binti Rahman', 'Senior therapist', 4200, `${Y - 2}-03-01`], ['Mei Ling', 'Therapist', 2900, `${Y - 1}-06-15`], ['Priya a/p Kumar', 'Therapist', 2700, `${Y}-02-01`],
    ['Siti Nurhaliza', 'Nail technician', 2500, `${Y - 1}-09-01`], ['Jason Lee', 'Spa manager', 6500, `${Y - 1}-01-10`]];
  staff.forEach(([n, pos, sal, join], i) => add({ t: 'staff', name: n, pos, cat: 'Local', salary: sal, join, confirm: X(`addD('${join}',90)`), mstat: 'Single', kids: 0, res: 'Resident', tier: 'A', nric: `9${i}0${i + 1}12-10-55${i}${i}`, phone: '01' + (2 + i) + '-5550' + (100 + i), bank: 'Maybank', bankAcc: '5140' + (12345670 + i) }));
  for (let m = 1; m <= nowM; m++) {
    staff.forEach(([n, , sal, join]) => { if (join > last(m)) return; add({ t: 'pay', month: ms(m), staff: n, basic: sal, allow: 200, ot: (m + n.length) % 3 ? 0 : 180, bonus: m === 12 ? sal / 2 : 0, unpaid: 0, pcbMode: 'Auto', claims: 0, ...(m < nowM ? { paidDate: last(m), paidMethod: 'Bank transfer' } : {}) }); });
  }
  // ---- leave and claims ----
  add({ t: 'leave', staff: 'Mei Ling', type: 'Annual', from: d(3), to: d(4), days: 2, status: 'Pending', reason: 'Family trip' });
  add({ t: 'leave', staff: 'Aina binti Rahman', type: 'Medical', from: d(-12), to: d(-12), days: 1, status: 'Approved', reason: 'Fever' });
  add({ t: 'leave', staff: 'Jason Lee', type: 'Annual', from: d(-30), to: d(-28), days: 3, status: 'Approved', reason: 'Balik kampung' });
  add({ t: 'leave', staff: 'Priya a/p Kumar', type: 'Emergency', from: d(-5), to: d(-5), days: 1, status: 'Approved' });
  add({ t: 'claim', staff: 'Jason Lee', date: d(-8), type: 'Petrol', amt: 85, status: 'Pending', desc: 'Bank and supplies run' });
  add({ t: 'claim', staff: 'Aina binti Rahman', date: d(-15), type: 'Medical', amt: 120, status: 'Approved', desc: 'Clinic visit' });
  add({ t: 'claim', staff: 'Siti Nurhaliza', date: d(-20), type: 'Others', amt: 46.5, status: 'Approved', desc: 'Nail art supplies' });
  // ---- appointments (today and around) and members ----
  const times = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '19:00'];
  for (let k = -3; k <= 4; k++) {
    const day = d(k);
    times.forEach((t, i) => { if ((i + k) % 3 === 2) return; const s = svcs[(i + k + 10) % svcs.length], c = custs[(i * 3 + k + 30) % 10];
      add({ t: 'appt', no: `BK-${day.replace(/-/g, '').slice(2)}-${i + 1}`, date: day, time: t, service: s.n, staff: ther[(i + k + 8) % 4], mins: s.m, price: s.p, cust: c, phone: '012-555 01' + i + (k + 3),
        status: k < 0 ? (i === 4 ? 'No-show' : 'Completed') : k === 0 ? (i < 2 ? 'Completed' : 'Confirmed') : (i % 2 ? 'Pending' : 'Confirmed'), src: i % 3 === 0 ? 'online' : '' }); });
  }
  custs.slice(0, 6).forEach((n, i) => add({ t: 'mem', mtype: 'Existing member — already paid, no invoice', no: 'M-' + (101 + i), name: n, since: d(-300 + i * 40), exp: d(65 + i * 40), phone: '012-555 02' + i }));
  add({ t: 'idate', title: 'Business licence (MBPJ) renewal', kind: 'Licence / permit renewal', date: d(20), remind: 30, repeat: 'Every year' });
  add({ t: 'idate', title: 'Fire and public liability insurance', kind: 'Insurance renewal', date: d(48), remind: 30, repeat: 'Every year' });
  T.R = r; T.setCo(CO); T.from = `${Y}-01-01`; T.to = today;
  // PCB worked out the same way as the payroll page's Auto mode, month by month
  r.filter(x => x.t === 'pay').sort((p, q) => p.month.localeCompare(q.month)).forEach(p => { const v = X(`(()=>{const x=pcbAuto(R.find(r=>r.id==='${p.id}'));return typeof x==='number'?x:x&&typeof x==='object'?(x.pcb??x.total??x.mtd??0):0})()`); p.pcb = Math.max(0, +v || 0); });
  T.R = r;
  // statutory payments for every month before this one, at the amounts the payroll works out
  for (let m = 1; m < nowM; m++) ['EPF', 'SOCSO & EIS', 'PCB (LHDN)'].forEach((ag, j) => { const amt = X(`r2(sum(L('pay').filter(p=>p.month==='${ms(m)}').map(cp),c=>statDueOf(c,'${ag}')))`); if (amt > 0) add({ t: 'stat', month: ms(m), agency: ag, amt, date: `${ms(m + 1)}-1${j}`, method: 'Bank transfer' }); });
  T.R = r;
  // ---- draw the pages ----
  const tabs = [['dashboard', 'Dashboard'], ['appt', 'Appointments'], ['members', 'Members'], ['sales', 'Sales invoices'], ['customers', 'Customers'], ['ar', 'Customer aging'], ['expenses', 'Expenses'],
    ['staff', 'Staff'], ['payroll', 'Payroll'], ['leave', 'Leave'], ['claims', 'Claims'], ['dates', 'Important dates'], ['pl', 'Profit & loss'], ['bs', 'Balance sheet']];
  const out = [], bad = [];
  for (const [k, label] of tabs) {
    const mtd = ['appt', 'sales', 'expenses', 'payroll', 'claims', 'leave'].includes(k); T.from = mtd ? X(`monStart(today(),0)`) : `${Y}-01-01`; T.to = today;
    let h = ''; try { h = T.V[k](); } catch (e) { bad.push(k + ': ' + e.message); continue; }
    h = h.replace(/(null|file:\/\/)[^"'<\s]*?\/book\.html/g, 'https://omnime.com.my/book.html').replace(/\sdata-a="[^"]*"/g, '').replace(/\shref="#[^"]*"/g, '').replace(/\sid="q"/g, '');
    out.push([k, label, h]);
  }
  if (bad.length) console.log('PAGES THAT FAILED:', bad.join(' | '));
  const src = fs.readFileSync(path.resolve(process.argv[2]), 'utf8');
  const styles = (src.match(/<style[\s\S]*?<\/style>/g) || []).filter(x => !/#boot\{/.test(x)).join('\n');
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>OMNIME ACCOUNTING — Live demo</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="description" content="Try OMNIME ACCOUNTING with a sample company: appointments, invoices, payroll with EPF, SOCSO, EIS and PCB, leave, claims and live reports.">
<meta property="og:title" content="OMNIME ACCOUNTING — Live demo"><meta property="og:image" content="https://omnime.com.my/icon-512.png">
<link rel="icon" href="gl-icon.png?v=2"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
${styles}
<style>
body{background:var(--bg,#f4f4f5)}
.dm-top{position:sticky;top:0;z-index:5;background:#141517;color:#fff;padding:12px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.dm-top a.home{display:flex;align-items:center;gap:8px;color:#fff;text-decoration:none;font:700 17px Geist,system-ui}.dm-top img{width:28px;height:28px}
.dm-tag{background:#7C3AED;color:#fff;border-radius:999px;padding:3px 10px;font:600 12px Geist,system-ui}
.dm-act{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}.dm-act a{color:#fff;border-radius:10px;padding:8px 14px;text-decoration:none;font:600 14px Geist,system-ui;border:1.5px solid rgba(255,255,255,.35)}.dm-act a.p{background:linear-gradient(120deg,#7C3AED,#EC4899);border-color:transparent}
.dm-wrap{max-width:1180px;margin:0 auto;padding:16px}
.dm-intro{margin:4px 0 14px;color:var(--mute,#6b7078);font:15px/1.5 Geist,system-ui}
.dm-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 2px 8px;margin-bottom:10px;scrollbar-width:thin}
.tb{flex:none;border:1px solid var(--line,#d4d4d8);background:var(--card,#fff);color:var(--ink,#141517);border-radius:999px;padding:8px 14px;font:600 14px Geist,system-ui;cursor:pointer;white-space:nowrap}
.tb:hover{border-color:#8B5CF6}.tb:focus-visible{outline:2px solid #EC4899;outline-offset:2px}.tb.on{background:#7C3AED;color:#fff;border-color:#7C3AED}
a.tb{text-decoration:none;display:inline-block}
section button.btn,section .acts,section .qa{display:none!important}section button{pointer-events:none;cursor:default}section button.lk{color:inherit;text-decoration:none}section input,section select,section textarea{pointer-events:none}section input[type=search],section #q{display:none}
section a{pointer-events:none;color:inherit;text-decoration:none}
.dm-note{color:var(--mute,#777);font-size:13px;margin:22px 0 8px;text-align:center}
</style></head><body class="tier-diamond">
<div class="dm-top"><a class="home" href="https://omnime.com.my/"><img src="gl-icon.png?v=2" alt="">OMNIME ACCOUNTING</a><span class="dm-tag">LIVE DEMO · sample data</span>
<div class="dm-act"><a href="https://wa.me/60103568678?text=Hi%20OMNIME%2C%20I%20tried%20the%20demo%20and%20would%20like%20to%20know%20more" target="_blank" rel="noopener" class="p">Talk to us on WhatsApp</a><a href="https://omnime.com.my/?login">Log in</a></div></div>
<div class="dm-wrap">
<p class="dm-intro">A look inside OMNIME ACCOUNTING with a made-up spa, <b>${CO}</b>. Tap a tab to see each part of the software. Everything here is sample data and read-only.</p>
<div class="dm-tabs" role="tablist">${out.map(([k, l], i) => `<button class="tb${i ? '' : ' on'}" role="tab" data-v="${k}">${l}</button>`).join('')}<a class="tb" href="demo-stock.html">Stock (trading company) ↗</a></div>
${out.map(([k, , h], i) => `<section id="v-${k}"${i ? ' hidden' : ''}>${h}</section>`).join('\n')}
<p class="dm-note">Demo company “${CO}” with made-up figures, drawn by the real OMNIME ACCOUNTING software on ${X('fmD(today())')}. Buttons are switched off in the demo.</p></div>
<script>document.querySelectorAll('button.tb').forEach(b=>b.onclick=()=>{document.querySelectorAll('button.tb').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('section').forEach(s=>s.hidden=s.id!=='v-'+b.dataset.v);b.scrollIntoView({inline:'nearest',block:'nearest'});scrollTo(0,0)})</script>
</body></html>`;
  const dest = path.join(path.dirname(path.resolve(process.argv[2])), 'demo.html');
  fs.writeFileSync(dest, html);
  console.log('demo.html written:', out.length, 'pages,', Math.round(html.length / 1024), 'KB');
};
