"""Adds SST types (service tax 8% / 6%, sales tax 10% / 5%, exempt, none), SST per line, the SST page
(registration check, SST-02 figures, due-date reminders) to a copy of index.html. Maths: sst.js.
   python3 tools/add_sst.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

# load the SST module before the e-Invoice builder (which uses it)
rep('<script src="einvoice.js"></script>', '<script src="sst.js?v=1"></script>\n<script src="einvoice.js?v=2"></script>')
# navigation
rep("['auditpack','Audit Pack']", "['auditpack','Audit Pack'],['sst','SST']")
rep("['rpt','📊','Reports',['auditpack',", "['rpt','📊','Reports',['auditpack','sst',")
# totals: SST line by line, by SST type (one rate gives exactly the old figure)
rep("const sub=r2(itemsSub(p.items)),tax=r2(sub*num(p.tax)/100),tot=r2(sub+tax);", "const sub=r2(itemsSub(p.items)),tax=SST.calc(p).tax,tot=r2(sub+tax);")
rep("const sub=r2(itemsSub(n.items)),tax=r2(sub*num(n.tax)/100);", "const sub=r2(itemsSub(n.items)),tax=SST.calc(n).tax;")
rep("const sub=r2(itemsSub(s.items)),tax=r2(sub*num(s.tax)/100),tot=r2(sub+tax);", "const sub=r2(itemsSub(s.items)),tax=SST.calc(s).tax,tot=r2(sub+tax);")
# form: SST type picker, SST per line, saved with the record
rep("foldMore(t);$('#modal').hidden=false;fx(true);", "sstForm(t);foldMore(t);$('#modal').hidden=false;fx(true);")
rep("<th class=\"num\">Amount</th><th></th></tr></thead><tbody id=\"itb\">",
    "${(ITX=SST_DOCS.includes(F&&F.t)&&(sstOn()||(val||[]).some(i=>i&&i.tx)))?'<th>SST</th>':''}<th class=\"num\">Amount</th><th></th></tr></thead><tbody id=\"itb\">")
rep("<td class=\"num\" data-amt>${fm(num(i.qty)*num(i.price))}</td>",
    "${ITX?`<td><select name=\"i_tx\" aria-label=\"SST for this line\" style=\"min-width:108px\">${['',...SST.CODES.map(c=>c[0])].map(c=>`<option value=\"${c}\" ${c===(i.tx||'')?'selected':''}>${c?SST_SHORT[c]:'As invoice'}</option>`).join('')}</select></td>`:''}<td class=\"num\" data-amt>${fm(num(i.qty)*num(i.price))}</td>")
rep("price:num(tr.querySelector('[name=i_price]').value)})).filter(i=>i.desc||i.qty*i.price)}",
    "price:num(tr.querySelector('[name=i_price]').value),...((tr.querySelector('[name=i_tx]')||{}).value?{tx:tr.querySelector('[name=i_tx]').value}:{})})).filter(i=>i.desc||i.qty*i.price)}")
rep("else{const el=fm_.elements[k];if(el)v[k]=kind==='number'?num(el.value):el.value.trim()}});return v}",
    "else{const el=fm_.elements[k];if(el)v[k]=kind==='number'?num(el.value):el.value.trim()}});if(fm_.elements.taxc)v.taxc=fm_.elements.taxc.value;return v}")
# quotation → invoice, invoice → credit / debit note: carry the SST type
rep("tax:r.tax,", "tax:r.tax,taxc:r.taxc,", 3)
# PDFs: one SST line per type; an exemption shows the tax not charged and the customer's SST no.
rep("['SST '+num(r.tax)+'%',fm(c.tax)]", "...SST.pdfRows(r,fm,(L('cust').find(x=>x.name===r.cust)||{}).sstno)", 5)

code = r'''
/* ---------- SST (sales tax and service tax). Codes, rates and the SST-02 maths: sst.js ---------- */
const SST_SHORT={NO:'No SST',SV8:'Service 8%',SV6:'Service 6%',ST10:'Sales 10%',ST5:'Sales 5%',EX8:'Exempt (8%)',EX6:'Exempt (6%)'};
const SST_DOCS=['sale','quo','dn','cn','pur'];
let ITX=false;
// Choices on the SST page show at once (kept in memory only) until Save.
const sstS=()=>{const s=sets();return Q.sstTry&&Q.sstTry.co===co?Object.assign({},s,Q.sstTry):s};
const sstOn=()=>!!sstS().sstReg;
const sstCycle=(s=sets())=>{if(s.sstCycle)return s.sstCycle;const m=+String(s.fye||'').slice(5,7);return m&&m%2===1?'odd':'even'};
const sstCur=(s=sets())=>{const a=today(),ps=SST.periods(a,sstCycle(s),6);return {ps,cur:ps.find(p=>p.to===Q.sstp)||ps.find(p=>p.to<a)||ps[0]}};
function sstForm(t){if(!SST_DOCS.includes(t))return;const f=$('#mf'),el=f.elements.tax;if(!el)return;const w=el.closest('.f'),s=sstS();
 let code=SST.docCode(F.rec);if(!F.rec.id&&!F.rec.taxc&&!num(F.rec.tax)&&t!=='pur'&&s.sstReg&&s.sstDef)code=s.sstDef;
 const sp=w&&w.querySelector('span');if(sp)sp.textContent='SST';
 el.insertAdjacentHTML('beforebegin',`<select name="taxc" aria-label="SST type">${SST.CODES.map(c=>`<option value="${c[0]}" ${c[0]===code?'selected':''}>${esc(c[1])}</option>`).join('')}<option value="OTH" ${code==='OTH'?'selected':''}>Other rate — type the %</option></select>`);
 const sel=f.elements.taxc,sync=()=>{const c=sel.value;el.hidden=c!=='OTH';el.placeholder='SST %';if(c!=='OTH')el.value=SST.info(c).rate};
 sync();sel.addEventListener('change',()=>{sync();fx(false,'tax')})}
document.addEventListener('change',e=>{if(F&&e.target&&e.target.name==='i_tx'&&e.target.closest('#mf'))fx(false,'tax')});
function sstData(){const sales=L('sale').filter(s=>!s.ob&&!s.cancelled).map(s=>{const c=sc(s);
  return {no:s.no,date:s.date,cust:s.cust,tot:c.tot,doc:s,pays:s.pays||[],refunds:(c.cns||[]).filter(n=>n.settle==='Refund paid to the customer').map(n=>({d:n.date,a:cnc(n).tot})),balAt:d=>sc(s,d).bal}});
 const notes=[...L('cn').map(n=>({no:n.no,kind:'cn',date:n.date,cust:n.cust,doc:n})),...L('dn').map(n=>({no:n.no,kind:'dn',date:n.date,cust:n.cust,doc:n}))];return {sales,notes}}
function sst12(){const a=today(),f=addD(a,-365);return sum(L('sale').filter(s=>!s.ob&&!s.cancelled&&s.date>f&&s.date<=a),s=>sc(s).sub)}
function sstAlerts(){const out=[],s=sets(),a=today();if(!(canKey()&&!isClerk()))return out;
 if(s.sstReg){const cy=sstCycle(),p=SST.periodOf(addD(SST.periodOf(a,cy).from,-1),cy);
  if(!(s.sstFiled||{})[p.to]&&(!s.sstFrom||p.to>=s.sstFrom)){const d=Math.round((Date.parse(p.due)-Date.parse(a))/864e5);
   if(d<=14){const D=sstData(),x=SST.sst02(D.sales,D.notes,p,s.sstFrom||'');out.push([d<0?'r':'w',`SST-02 for ${p.label}: ${RM(x.total)} — ${d<0?'overdue since '+fmD(p.due):'file and pay on MySST by '+fmD(p.due)}`,'sst',''])}}}
 else if(s.sstGrp){const th=SST.threshold(s.sstGrp,sst12());
  if(th&&th.k==='over')out.push(['r',`Sales over the last 12 months (${RM(th.v)}) passed the SST registration threshold of ${RM(th.lim)} — register with Customs`,'sst','']);
  else if(th&&th.k==='near')out.push(['w',`Sales over the last 12 months are ${pct(th.pct)} of the SST registration threshold (${RM(th.lim)})`,'sst',''])}
 return out}
V.sst=()=>{const s=sstS(),tri=!!(Q.sstTry&&Q.sstTry.co===co),ro=!(canKey()&&!isClerk()),dis=ro?'disabled':'',a=today(),reg=s.sstReg||'',G=SST.GROUPS,cyc=sstCycle(s);
 const box=(c,h,b)=>`<div class="card" style="border-left:5px solid var(--${c});margin-bottom:12px"><h2 style="margin:0 0 6px;font-size:19px">${h}</h2>${b}</div>`;
 const opt=(v,l,cur)=>`<option value="${v}" ${v===cur?'selected':''}>${esc(l)}</option>`;
 let top='';
 if(!reg){const v=sst12(),th=s.sstGrp?SST.threshold(s.sstGrp,v):null;
  if(!th)top=box('warn','Not registered for SST',`Choose the kind of business below to check whether ${esc(co)} must register. Sales over the last 12 months: <b>${RM(v)}</b>.`);
  else if(th.k==='always')top=box('bad','Taxable from the first ringgit',`${esc(th.g[1])} has no registration threshold — register with Customs before charging fees.`);
  else{const c=th.k==='over'?'bad':th.k==='near'?'warn':'good',bar=`<div style="height:10px;background:var(--soft);border-radius:6px;overflow:hidden;margin:8px 0"><div style="height:100%;width:${Math.min(100,Math.round(th.pct*100))}%;background:var(--${c})"></div></div>`;
   top=box(c,th.k==='over'?'Sales passed the SST registration threshold':th.k==='near'?'Getting close to the SST registration threshold':'Below the SST registration threshold',
    `Sales over the last 12 months: <b>${RM(v)}</b> of the <b>${RM(th.lim)}</b> threshold for ${esc(th.g[1])} (${pct(th.pct)}).${bar}<span class="mute">This counts all sales. Only taxable ${th.g[0]==='SALES'?'goods you make or import':'services'} count towards the threshold, so the real figure can be lower.</span><br>${th.k==='over'?'Register on MySST and charge SST from the date Customs gives you; until then, do not charge it.':th.k==='near'?'Check this every month. Registration becomes compulsory once the last 12 months, or the next 12 months you expect, pass the threshold.':'No SST to charge for now. The test also counts the sales you expect in the next 12 months.'}`)}}
 else{const {ps,cur}=sstCur(s),D=sstData(),x=SST.sst02(D.sales,D.notes,cur,s.sstFrom||''),filed=(s.sstFiled||{})[cur.to],days=Math.round((Date.parse(cur.due)-Date.parse(a))/864e5);
  const pre=s.sstFrom&&cur.to<s.sstFrom,st=filed?`<span class="pill g">Filed ${fmD(filed)}</span>`:pre?'<span class="pill">Before your registration date</span>':cur.to>=a?'<span class="pill">Period still running</span>':days<0?`<span class="pill r">Overdue by ${-days} day${days===-1?'':'s'}</span>`:`<span class="pill w">Due in ${days} day${days===1?'':'s'}</span>`;
  const rowsH=x.rows.length?x.rows.map(r=>`<tr><td>${esc(r.label)}</td><td class="num">${fm(r.base)}</td><td class="num">${r.kind==='exempt'?'<span class="mute">'+fm(r.exempt)+' not charged</span>':fm(r.tax)}</td></tr>`).join(''):'<tr><td colspan="3" class="mute">Nothing taxable in this period.</td></tr>';
  const det=x.lines.length?`<details style="margin-top:8px"><summary>Show the ${x.lines.length} line${x.lines.length>1?'s':''} behind these figures</summary><div class="scroll"><table><thead><tr><th>Date</th><th>Document</th><th>Customer</th><th>SST type</th><th class="num">Value (RM)</th><th class="num">Tax (RM)</th><th>Why</th></tr></thead><tbody>${x.lines.map(l=>`<tr><td class="nw">${fmD(l[0])}</td><td>${esc(l[1])}</td><td>${esc(l[2])}</td><td>${esc(l[3])}</td><td class="num">${fm(l[4])}</td><td class="num">${fm(l[5])}</td><td>${esc(l[6])}</td></tr>`).join('')}</tbody></table></div></details>`:'';
  top=`<div class="card" style="margin-bottom:12px"><div class="rowa" style="justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="margin:0;font-size:19px">SST-02 return</h2><label class="rowa" style="gap:6px;align-items:center">Taxable period <select id="sstp">${ps.map(p=>opt(p.to,p.label,cur.to)).join('')}</select></label></div>
  <p class="mute" style="margin:6px 0 10px">${esc(cur.label)} · file and pay on MySST by <b>${fmD(cur.due)}</b> ${st}</p>
  <div class="scroll"><table><thead><tr><th>Figure for SST-02</th><th class="num">Value (RM)</th><th class="num">Tax (RM)</th></tr></thead><tbody>${rowsH}<tr><td><b>Total SST payable</b></td><td></td><td class="num"><b>${fm(x.total)}</b></td></tr></tbody></table></div>${det}
  <div class="rowa" style="gap:6px;margin-top:10px;flex-wrap:wrap">${x.lines.length?'<button class="btn" data-a="sstcsv">Download details (CSV)</button>':''}${ro||cur.to>=a||pre?'':filed?'<button class="btn" data-a="sstunfile">Undo “filed”</button>':'<button class="btn p" data-a="sstfile">Mark as filed and paid</button>'}</div>
  <p class="note" style="margin:8px 0 0">Service tax counts when the customer pays (or 12 months after the invoice if still unpaid); sales tax counts on the invoice date. Record the payment to Customs as an expense with category “SST paid to Customs”.</p></div>`}
 const form=`<div class="card" style="margin-bottom:12px"><h2 style="margin:0 0 8px;font-size:19px">${reg?'SST registration':'Check and set up SST'}</h2><form id="sstf" class="fg" onsubmit="return false">
 <label class="f"><span>Registered with Customs for</span><select name="sstReg" ${dis}>${opt('','Not registered',reg)}${opt('service','Service tax',reg)}${opt('sales','Sales tax',reg)}${opt('both','Sales tax and service tax',reg)}</select></label>
 <label class="f"><span>Kind of business</span><select name="sstGrp" ${dis}>${opt('','— choose —',s.sstGrp||'')}${G.map(g=>opt(g[0],(g[0]==='SALES'?'':'Group '+g[0].replace('-HC','')+' — ')+g[1],s.sstGrp||'')).join('')}</select></label>
 <label class="f sstr" ${reg?'':'hidden'}><span>SST no.</span><input name="sstno" value="${esc(s.sstno||'')}" ${dis} placeholder="e.g. W10-1808-31000123"></label>
 <label class="f sstr" ${reg?'':'hidden'}><span>Registered from</span><input name="sstFrom" type="date" value="${esc(s.sstFrom||'')}" ${dis}></label>
 <label class="f sstr" ${reg?'':'hidden'}><span>Taxable periods end in</span><select name="sstCycle" ${dis}>${opt('even','Even months — Feb, Apr, Jun, Aug, Oct, Dec',cyc)}${opt('odd','Odd months — Jan, Mar, May, Jul, Sep, Nov',cyc)}</select></label>
 <label class="f sstr" ${reg?'':'hidden'}><span>SST on new invoices</span><select name="sstDef" ${dis}>${SST.CODES.map(c=>opt(c[0],c[1],s.sstDef||'NO')).join('')}</select></label>
 </form>${ro?'':`<div class="rowa" style="margin-top:8px;gap:8px;align-items:center"><button class="btn p" data-a="sstsave">Save</button>${tri?'<span class="pill w">Not saved yet — the page shows these choices</span><button class="btn s" data-a="sstundo">Undo changes</button>':''}</div>`}<p class="note" style="margin:8px 0 0">Your taxable periods are on your SST registration letter and in MySST. Once registered, each invoice line can carry its own SST — for example materials with no SST and installation at 6%.</p></div>`;
 const todo=`<div class="card" style="margin-bottom:12px"><h2 style="margin:0 0 6px;font-size:19px">What to do</h2><ul style="margin:0 0 0 18px;line-height:1.6">${reg?'<li>Pick the SST type on each invoice; change single lines when they differ.</li><li>File SST-02 on MySST every two months, even when nothing is due, by the last day of the month after the period.</li><li>Pay on time: the late-payment penalty starts at 10% of the unpaid tax and rises in steps to 40%.</li><li>B2B exemption (for example construction work for another registered contractor): choose “Service tax exempt” and keep the customer’s SST no. on the customer record — it prints on the invoice.</li>':'<li>Choose the kind of business above to see your registration threshold.</li><li>Only manufacturers and importers charge sales tax; a trader who resells goods does not.</li><li>Once over the threshold, register on MySST. Until registered, do not charge SST.</li>'}</ul></div>`;
 const rates=`<div class="card"><h2 style="margin:0 0 6px;font-size:19px">SST rates at a glance</h2><p class="mute" style="margin:0 0 8px">As at 17 December 2026. Threshold = taxable sales in 12 months that make registration compulsory.</p><div class="scroll"><table><thead><tr><th>Group</th><th>Taxable service or goods</th><th class="num">Rate</th><th class="num">Threshold (RM)</th></tr></thead><tbody>${G.map(g=>`<tr><td>${g[0]==='SALES'?'Sales tax':g[0].replace('-HC','')}</td><td>${esc(g[1])}</td><td class="num">${g[0]==='SALES'?'5% / 10%':g[2]+'%'}</td><td class="num">${g[3]?fm(g[3]).replace('.00',''):'None'}</td></tr>`).join('')}</tbody></table></div>
 <ul class="note" style="margin:8px 0 0 18px;line-height:1.5"><li>Rental or leasing went from 8% to 6% on 1 January 2026; renting out homes is not taxed.</li><li>Construction contracts signed before 1 July 2025 with no price-review clause are exempt until 30 June 2027; residential buildings and places of worship are not taxed.</li><li>Budget 2027 proposes elderly care at 6% from 1 January 2027, once gazetted.</li></ul>
 <p class="note" style="margin:8px 0 0">Official source: <a href="https://mysst.customs.gov.my" target="_blank" rel="noopener">mysst.customs.gov.my</a>. This page is guidance, not tax advice.</p></div>`;
 return head('SST','',false)+`<p class="mute" style="margin-top:-6px">Sales tax and service tax for ${esc(co)}: whether you must register, and what to file each period.</p>`+top+form+todo+rates};
document.addEventListener('change',e=>{const t=e.target;if(!t)return;if(t.id==='sstp'){Q.sstp=t.value;render()}
 else if(t.closest&&t.closest('#sstf')&&t.name!=='sstno'){const f=$('#sstf'),x={co};['sstReg','sstGrp','sstFrom','sstCycle','sstDef'].forEach(k=>{if(f.elements[k])x[k]=f.elements[k].value});Q.sstTry=Object.assign({},Q.sstTry&&Q.sstTry.co===co?Q.sstTry:{},x);render()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^sst(save|file|unfile|csv|undo)$/.test(b.dataset.a))return;const a=b.dataset.a;if(a==='sstundo'){Q.sstTry=null;return render()}const s=a==='sstcsv'?sstS():sets(),{cur}=sstCur(s);
 if(a==='sstcsv'){const D=sstData(),x=SST.sst02(D.sales,D.notes,cur,s.sstFrom||'');
  const csv='\uFEFF'+[['Date','Document','Customer','SST type','Value (RM)','Tax (RM)','Why'].join(','),...x.lines.map(l=>[fmD(l[0]),l[1],l[2],l[3],num(l[4]).toFixed(2),num(l[5]).toFixed(2),l[6]].map(csvCell).join(',')),'',...x.rows.map(r=>[r.label,'','','',r.base.toFixed(2),(r.kind==='exempt'?0:r.tax).toFixed(2),r.kind==='exempt'?r.exempt.toFixed(2)+' not charged':''].map(csvCell).join(',')),['Total SST payable','','','','',x.total.toFixed(2),''].map(csvCell).join(',')].join('\r\n');
  return saveFile(fn(co)+' SST-02 '+cur.label.replace(/[^\w ]+/g,'-')+'.csv',new Blob([csv],{type:'text/csv'}))}
 if(!canKey()||isClerk())return;const v=Object.assign({},s,{t:'set',co,id:s.id||('set-'+uid())});
 if(a==='sstsave'){const f=$('#sstf');['sstReg','sstGrp','sstno','sstFrom','sstCycle','sstDef'].forEach(k=>{if(f.elements[k])v[k]=f.elements[k].value.trim()});if(v.sstReg&&!v.sstno)return toast('Key in the SST no. first');await put(v);Q.sstTry=null;toast('SST settings saved');return render()}
 v.sstFiled=Object.assign({},s.sstFiled||{});if(a==='sstfile')v.sstFiled[cur.to]=today();else delete v.sstFiled[cur.to];await put(v);toast(a==='sstfile'?'Marked as filed and paid':'“Filed” mark removed');render()});
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
rep(" return prjAlerts().concat(out).filter(x=>!locked(x[2]))}", " sstAlerts().forEach(x=>out.push(x));\n return prjAlerts().concat(out).filter(x=>!locked(x[2]))}")

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — SST update (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
