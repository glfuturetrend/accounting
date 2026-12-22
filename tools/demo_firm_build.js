// Builds demo-firm.html: the real Accounting Firm page and Deadlines Calendar drawn with a made-up firm and clients,
// used for the pictures on firm-pricing.html.  node /home/claude/harness/run.js index.html tools/demo_firm_build.js
const fs = require('fs'), path = require('path');
module.exports = async (T, w) => {
  const X = T.X, today = X('today()'), Y = today.slice(0, 4), d = n => X(`addD(today(),${n})`);
  const firm = { id: 'tanpartners', name: 'TAN & PARTNERS PLT', mode: 'own', brand_name: 'TAN & PARTNERS', brand_logo: '', max_clients: 50, paid_from: `${Y}-01-01`, paid_months: 12 };
  const clients = ['ANGGERIK FLORIST ENTERPRISE', 'BINA JAYA CONSTRUCTION SDN BHD', 'CAHAYA BEAUTY STUDIO', 'HUP SENG HARDWARE SDN BHD', 'KOPITIAM BUKIT BINTANG', 'MEGA FACADE WORKS SDN BHD', 'NUSANTARA LOGISTICS SDN BHD', 'SRI PERMAI CLINIC SDN BHD'];
  X(`ME={email:'meiling@tanpartners.my'};ADMIN=false;FIRMS=[${JSON.stringify(firm)}];
     FSTAFF=[{firm_id:'tanpartners',email:'meiling@tanpartners.my',role:'owner'},{firm_id:'tanpartners',email:'kumar@tanpartners.my',role:'accountant'},{firm_id:'tanpartners',email:'aishah@tanpartners.my',role:'accountant'},{firm_id:'tanpartners',email:'jason@tanpartners.my',role:'clerk'}];
     FCLI=${JSON.stringify(clients.map((c, i) => ({ firm_id: 'tanpartners', company: c, added_at: `${Y}-0${1 + i % 9}-1${i}T09:00:00` })))};
     COMP=${JSON.stringify([{ name: 'TAN & PARTNERS PLT', perms: { plan: 'vip', firmown: 'tanpartners' } }].concat(clients.map(c => ({ name: c, perms: { plan: 'diamond', firm: 'tanpartners' } }))))};
     co='TAN & PARTNERS PLT';LOADED.add(co);mode='db'`);
  const R = [{ id: 'own', co: 'TAN & PARTNERS PLT', t: 'set' }], rows = [];
  clients.forEach((c, i) => {
    const sdn = /SDN BHD/.test(c);
    R.push({ id: 'set' + i, co: c, t: 'set', ctype: sdn ? 'SDN BHD' : 'ENTERPRISE', fye: sdn ? `${Y}-${['06-30', '12-31', '03-31', '09-30'][i % 4]}` : '', cpFrom: d(-40), cp204amt: 24000 + i * 6000, sstReg: i % 3 === 1 ? 'W10-1808-3200' + i : '', sstFrom: `${Y}-01-01`, einvTurn: i % 2 ? '30000000' : '' });
    for (let k = 0; k < 2 + i % 3; k++) rows.push({ id: `st${i}${k}`, co: c, t: 'staff', name: 'Staff ' + k, cat: 'Local', join: `${Y - 1}-01-01` });
    // most clients are up to date: payroll paid, SST filed, CP204 done; one payroll month left open to show an overdue item
    [-5, -4, -3, -2, -1].forEach((k, j) => { if (i === 2 && j === 4) return; const m = X(`monStart(today(),${k})`).slice(0, 7); ['EPF', 'SOCSO & EIS', 'PCB (LHDN)'].forEach(ag => rows.push({ id: `p${i}${k}${ag}`, co: c, t: 'stat', month: m, agency: ag, amt: 900 })); });
    const st = R[R.length - 1];
    if (st.sstReg) st.sstFiled = X(`Object.fromEntries(SST.periods(today(),sstCycle(${JSON.stringify(st)}),8).filter(p=>p.due<today()).map(p=>[p.to,today()]))`);
    if (st.ctype === 'SDN BHD') X(`(taxCal(${JSON.stringify(st)},[])||{tasks:[]}).tasks.filter(x=>x.due<today()).map(x=>x.key)`).forEach((k, j) => rows.push({ id: `c${i}${j}`, co: c, t: 'cp204', key: k, done: today }));
  });
  rows.push({ id: 'i1', co: clients[0], t: 'idate', title: 'Business premise licence (DBKL)', kind: 'Licence / permit renewal', date: d(5) });
  rows.push({ id: 'i2', co: clients[4], t: 'idate', title: 'Halal certificate renewal', kind: 'Licence / permit renewal', date: d(12) });
  rows.push({ id: 'i3', co: clients[7], t: 'idate', title: 'KKM clinic registration renewal', kind: 'Licence / permit renewal', date: d(19) });
  rows.push({ id: 'i4', co: clients[2], t: 'idate', title: 'Shop tenancy renewal', kind: 'Tenancy / contract renewal', date: d(-6) });
  T.R = R;
  X(`FCAL={key:'tanpartners|'+fcalCos(myFirm()).join('|'),at:1,rows:${JSON.stringify(rows)}}`);
  const firmH = T.V.firm(), calH = T.V.fcal();
  const strip = h => h.replace(/\sdata-a="[^"]*"/g, '').replace(/\shref="#[^"]*"/g, '');
  const src = fs.readFileSync(path.resolve(process.argv[2]), 'utf8');
  const styles = (src.match(/<style[\s\S]*?<\/style>/g) || []).filter(x => !/#boot\{/.test(x)).join('\n');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>OMNIME ACCOUNTING — firm portal pages</title><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
${styles}<style>body{background:var(--bg,#f4f4f5);margin:0}.wrap{max-width:1100px;margin:0 auto;padding:24px}section button.btn{pointer-events:none}section a{pointer-events:none}</style></head>
<body class="tier-vip"><div class="wrap"><section id="firm">${strip(firmH)}</section><hr style="margin:40px 0;border:0;border-top:1px solid var(--line)"><section id="fcal">${strip(calH)}</section></div></body></html>`;
  fs.writeFileSync(path.join(path.dirname(path.resolve(process.argv[2])), 'demo-firm.html'), html);
  console.log('demo-firm.html written', Math.round(html.length / 1024), 'KB');
};
