"""Transactions per Year → also by month, with the Diamond bookkeeping step each client falls in.
   python3 tools/add_txmonth.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)
rep("const out={};const add=(co,t)=>{const o=out[co]||(out[co]={});o[t]=(o[t]||0)+1};",
    "const out={};const add=(co,t,d)=>{const o=out[co]||(out[co]={});o[t]=(o[t]||0)+1;if(t!=='appt'){const mm=+String(d||'').slice(5,7);if(mm>=1&&mm<=12){const M=o.m||(o.m=Array(12).fill(0));M[mm-1]++}}};")
rep("a.forEach(r=>{if(String(g(r,'ob'))!=='true')add(r.co,r.t)});", "a.forEach(r=>{if(String(g(r,'ob'))!=='true')add(r.co,r.t,g(r,'d'))});")
rep("if(String(dd||'').slice(0,4)===String(y))add(r.co,'exp')});", "if(String(dd||'').slice(0,4)===String(y))add(r.co,'exp',dd)});")
rep("c.forEach(r=>add(r.co,'pay'));", "c.forEach(r=>add(r.co,'pay',g(r,'m')+'-01'));")
# view switch: by kind / by month
rep("<button class=\"btn\" data-a=\"txre\">Refresh</button>", "<label class=\"rowa\" style=\"gap:6px;align-items:center\">Show <select id=\"txmode\"><option value=\"kind\" ${Q.txmode!=='month'?'selected':''}>By kind of document</option><option value=\"month\" ${Q.txmode==='month'?'selected':''}>By month</option></select></label><button class=\"btn\" data-a=\"txre\">Refresh</button>")
rep(" <div class=\"tw\"><table><thead><tr><th>Client</th><th>Package</th>${TXV.map(([,l])=>`<th class=\"n\">${l}</th>`)",
    " ${Q.txmode==='month'?txMonthTbl(rows,mo):''}<div class=\"tw\" ${Q.txmode==='month'?'hidden':''}><table><thead><tr><th>Client</th><th>Package</th>${TXV.map(([,l])=>`<th class=\"n\">${l}</th>`)")
rep("document.addEventListener('change',e=>{if(e.target.id==='txy'){Q.txy=e.target.value;render()}});",
    "document.addEventListener('change',e=>{if(e.target.id==='txy'){Q.txy=e.target.value;render()}else if(e.target.id==='txmode'){Q.txmode=e.target.value;render()}});\n"
    "// Diamond bookkeeping fee steps (transactions a month)\n"
    "const TXSTEPS=[[50,'0–50','RM 588'],[100,'51–100','RM 788'],[200,'101–200','RM 988'],[300,'201–300','RM 1,288'],[500,'301–500','RM 1,688'],[800,'501–800','RM 2,188'],[Infinity,'Above 800','quote']];\n"
    "const txStep=n=>{const s0=TXSTEPS.find(x=>n<=x[0]);return s0[1]+' · '+s0[2]};\n"
    "const MON3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];\n"
    "function txMonthTbl(rows,mo){return `<div class=\"tw\"><div class=\"scroll\"><table><thead><tr><th>Client</th><th>Package</th>${MON3.slice(0,mo).map(m=>`<th class=\"n\">${m}</th>`).join('')}<th class=\"n\">Total</th><th class=\"n\">Average a month</th><th class=\"n\">Busiest month</th><th>Diamond step (by average)</th></tr></thead><tbody>${rows.map(r=>{const M=(r.o.m||Array(12).fill(0)).slice(0,mo),av=r.tot/mo,mx=Math.max(0,...M);return `<tr><td><b>${esc(r.c)}</b></td><td>${esc(r.plan||'')}</td>${M.map(v=>`<td class=\"n\">${v||''}</td>`).join('')}<td class=\"n\"><b>${r.tot}</b></td><td class=\"n\">${r.tot?(av<10?av.toFixed(1):Math.round(av)):''}</td><td class=\"n\">${mx||''}</td><td>${r.tot?esc(txStep(av)):''}${r.tot&&txStep(mx)!==txStep(av)?` <span class=\"mute\">(busiest month: ${esc(txStep(mx))})</span>`:''}</td></tr>`}).join('')}</tbody></table></div></div><p class=\"note\">Counts by document date (expenses by invoice date, payslips by payroll month). The Diamond step uses the average month; the busiest month is shown when it falls in a higher step.</p>`}")
# CSV: add the months
rep("const lines=[['Client','Package',...TXV.map(x=>x[1]),'Total','Appointments'].map(q).join(',')].concat(cos().map(c=>{const o=D.rows[c]||{};return [c,planName(c)||'',...TXV.map(([k])=>o[k]||0),TXV.reduce((t,[k])=>t+(o[k]||0),0),o.appt||0].map(q).join(',')}));",
    "const lines=[['Client','Package',...TXV.map(x=>x[1]),'Total','Appointments',...MON3].map(q).join(',')].concat(cos().map(c=>{const o=D.rows[c]||{};return [c,planName(c)||'',...TXV.map(([k])=>o[k]||0),TXV.reduce((t,[k])=>t+(o[k]||0),0),o.appt||0,...(o.m||Array(12).fill(0))].map(q).join(',')}));")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — transactions by month (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
