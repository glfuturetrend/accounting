"""Group report: one combined profit & loss and balance sheet across several companies you own.
- Reports → Group Report (shows when you can see 2+ companies). Tick the companies to combine.
- One column per company, an "Eliminations" column, and the group total.
- Sales / purchases between the ticked companies (customer or supplier name = another ticked company) are taken out,
  and so are the amounts they still owe each other, so nothing is counted twice. A warning shows when the two
  sides don't match (e.g. one company billed the other, but the other hasn't keyed in the purchase).
- CSV download.
   python3 tools/add_consol.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]; preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s; n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

rep("const ADMV=['admin','activity','txvol',", "const ADMV=['admin','activity','txvol','consol',")
rep("['txvol','Transactions per Year'],", "['txvol','Transactions per Year'],['consol','Group Report'],")

code = r"""
/* ---------- Group report: combined P&L and balance sheet across companies ---------- */
const coNorm=x=>String(x||'').toLowerCase().replace(/\b(sdn\.?\s*bhd\.?|berhad|bhd|enterprise|ent|trading|plt|company|co)\b/g,'').replace(/[^a-z0-9]/g,'');
const CSEL=()=>{const all=cos(),q=Q.consol;return Array.isArray(q)?q.filter(c=>all.includes(c)):all};
function consolIC(c,sel){const me=coNorm(c),G=new Map(sel.filter(x=>x!==c).map(x=>[coNorm(x),x]));const isG=n=>{const k=coNorm(n);return k&&k!==me&&G.has(k)?G.get(k):''};
 const S=L('sale').filter(x=>!x.ob&&!x.cancelled&&isG(x.cust)),P=L('pur').filter(x=>!x.ob&&isG(x.sup)),CN=L('cn').filter(x=>isG(x.cust)),DN=L('dn').filter(x=>isG(x.cust));
 const sIn=S.filter(x=>x.date>=from&&x.date<=to),pIn=P.filter(x=>x.date>=from&&x.date<=to);
 return {sales:r2(sum(sIn,x=>sc(x).sub)-sum(CN.filter(x=>x.date>=from&&x.date<=to),x=>cnc(x).sub)+sum(DN.filter(x=>x.date>=from&&x.date<=to),x=>cnc(x).sub)),pur:r2(sum(pIn,x=>pc(x).sub)),
  ar:r2(sum(S.filter(x=>x.date<=to),x=>sc(x,to).bal)),ap:r2(sum(P.filter(x=>x.date<=to),x=>pc(x,to).bal)),
  list:[...sIn.map(x=>({d:x.date,k:'Sale',no:x.no,to:isG(x.cust),a:sc(x).sub})),...pIn.map(x=>({d:x.date,k:'Purchase',no:x.no,to:isG(x.sup),a:pc(x).sub}))]}}
function consolCalc(sel){const keep=co,kcf=CCF,per={};CCF=null;try{sel.forEach(c=>{co=c;const p=plCalc(from,to),b=bsCalc(to);per[c]={pl:plRows(p),bs:bsRows(b),ic:consolIC(c,sel),ok:Math.abs(b.assets-b.liab-b.eq)<0.01}})}finally{co=keep;CCF=kcf}
 const merge=k=>{const M=[];sel.forEach(c=>{let at=-1;per[c][k].forEach(([l,v,st])=>{const i=M.findIndex(m=>m.l===l);if(i>=0){at=i;return}M.splice(at+1,0,{l,st});at=at+1})});return M};
 const ic={sales:r2(sum(sel,c=>per[c].ic.sales)),pur:r2(sum(sel,c=>per[c].ic.pur)),ar:r2(sum(sel,c=>per[c].ic.ar)),ap:r2(sum(sel,c=>per[c].ic.ap))};
 const elPL={'Total revenue':-ic.sales,'Cost of goods (purchase invoices)':ic.pur,'Gross profit':r2(ic.pur-ic.sales),'Net profit':r2(ic.pur-ic.sales)},elBS={'  Trade receivables':-ic.ar,'Total assets':-ic.ar,'  Trade payables':-ic.ap,'Total liabilities':-ic.ap,'Liabilities + equity':-ic.ap};
 const val=(c,k,l)=>{const r=per[c][k].find(x=>x[0]===l);return r&&r[1]!==''?num(r[1]):r?'':0};
 const build=(k,el)=>merge(k).map(m=>{const vs=sel.map(c=>val(c,k,m.l)),hd=m.st==='h',e=hd?'':(el[m.l]||0),tot=hd?'':r2(sum(vs,v=>num(v))+num(e));return {...m,vs:vs.map(v=>hd?'':v),e,tot}});
 return {per,ic,pl:build('pl',elPL),bs:build('bs',elBS)}}
V.consol=()=>{if(!BOSS())return head('Group Report','',false)+'<p class=\"mute\">Only an admin can see the group report.</p>';const all=cos();if(all.length<2)return head('Group Report','',false)+'<div class="card"><b>You need two or more companies.</b><p class="mute">The group report combines the profit & loss and balance sheet of several companies you own, and takes out what they sell to each other.</p></div>';
 const sel=CSEL(),miss=sel.filter(c=>!LOADED.has(c));if(miss.length){setTimeout(async()=>{for(const c of miss)await loadCo(c);if(location.hash.slice(1)==='consol')render()},0);return head('Group Report','',false)+'<p class="mute">Loading '+esc(miss.join(', '))+'…</p>'}
 const pick=`<div class="card" style="margin-bottom:12px"><b>Companies in the group</b><div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:8px">${all.map(c=>`<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-a="cosel" value="${esc(c)}" ${sel.includes(c)?'checked':''} style="width:18px;height:18px;flex:none"> ${esc(c)}</label>`).join('')}</div></div>`;
 if(sel.length<2)return head('Group Report','',false)+pick+'<p class="mute">Tick at least two companies.</p>';
 const C=consolCalc(sel),ic=C.ic,mis=Math.abs(ic.sales-ic.pur)>0.01||Math.abs(ic.ar-ic.ap)>0.01,gb=C.bs.find(r=>r.l==='Total assets'),gl=C.bs.find(r=>r.l==='Liabilities + equity'),bal=gb&&gl&&Math.abs(gb.tot-gl.tot)<0.01;
 const cell=v=>v===''?'':`<span class="${num(v)<0?'r':''}">${fm(num(v))}</span>`;
 const T=(rows)=>`<div class="tw"><table><thead><tr><th></th>${sel.map(c=>`<th class="n">${esc(c)}</th>`).join('')}<th class="n">Eliminations</th><th class="n">Group</th></tr></thead><tbody>${rows.map(r=>r.st==='h'?`<tr><td colspan="${sel.length+3}"><b>${esc(r.l)}</b></td></tr>`:`<tr${r.st==='t'?' style="font-weight:600;border-top:1px solid var(--line)"':''}><td>${esc(r.l).replace(/^ {2}/,'&nbsp;&nbsp;&nbsp;')}</td>${r.vs.map(v=>`<td class="n">${cell(v)}</td>`).join('')}<td class="n mute">${r.e?cell(r.e):''}</td><td class="n"><b>${cell(r.tot)}</b></td></tr>`).join('')}</tbody></table></div>`;
 const icl=sel.flatMap(c=>C.per[c].ic.list.map(x=>({...x,c}))).sort((a,b)=>String(a.d).localeCompare(b.d));
 return head('Group Report','<button class="btn" data-a="concsv">CSV</button>',false)+`<p class="mute" style="margin-top:-8px">${sel.length} companies combined · ${fmD(from)} to ${fmD(to)}. Sales and purchases between them are taken out, so nothing is counted twice.</p>${pick}
 <div class="card" style="margin-bottom:12px"><b>Between your companies</b> <span class="mute">(a customer or supplier with the same name as one of the ticked companies)</span>
 <div style="display:flex;flex-wrap:wrap;gap:8px 24px;margin-top:6px"><span>Sales to group: <b>${RM(ic.sales)}</b></span><span>Purchases from group: <b>${RM(ic.pur)}</b></span><span>Owed to each other: <b>${RM(ic.ar)}</b> / <b>${RM(ic.ap)}</b></span></div>
 ${mis?`<p class="w" style="margin:8px 0 0">⚠ The two sides don’t match. One company has billed another, but the other hasn’t keyed in the same purchase (or payment). Check the list below.</p>`:icl.length?'<p class="g" style="margin:8px 0 0">✓ Both sides match.</p>':'<p class="mute" style="margin:8px 0 0">None found in these dates.</p>'}
 ${icl.length?`<details style="margin-top:8px"><summary>${icl.length} document${icl.length===1?'':'s'} between your companies</summary><div class="tw"><table><thead><tr><th>Date</th><th>Company</th><th>Doc</th><th>With</th><th class="n">Amount excl. SST</th></tr></thead><tbody>${icl.map(x=>`<tr><td class="nw">${esc(fmD(x.d))}</td><td>${esc(x.c)}</td><td>${esc(x.k)} ${esc(x.no||'')}</td><td>${esc(x.to)}</td><td class="n">${fm(x.a)}</td></tr>`).join('')}</tbody></table></div></details>`:''}</div>
 <h2 style="margin:18px 0 8px">Group profit & loss</h2>${T(C.pl)}
 <h2 style="margin:22px 0 8px">Group balance sheet <small class="${bal?'g':'w'}" style="font-size:14px">${bal?'Balanced ✓':'Not balanced — '+(sel.filter(c=>!C.per[c].ok).length?'a company’s own balance sheet is not balanced':'amounts owed between companies don’t match')}</small></h2><p class="mute" style="margin-top:-4px">As at ${fmD(to)}</p>${T(C.bs)}
 <p class="note">Each company’s own figures are unchanged. This page only adds them up for you; give your auditor the CSV if the group needs audited consolidated accounts.</p>`};
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.a==='cosel'){Q.consol=[...document.querySelectorAll('[data-a="cosel"]:checked')].map(x=>x.value);render()}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="concsv"]');if(!b)return;e.preventDefault();const sel=CSEL(),C=consolCalc(sel),rows=[['Group report '+from+' to '+to],[''],['PROFIT & LOSS',...sel,'Eliminations','Group'],...C.pl.map(r=>[r.l.trim(),...r.vs,r.e,r.tot]),[''],['BALANCE SHEET as at '+to,...sel,'Eliminations','Group'],...C.bs.map(r=>[r.l.trim(),...r.vs,r.e,r.tot])];
 saveFile('Group report '+from+' to '+to+'.csv',new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))},true);
Object.assign(HELP,{consol:['One report for all your companies.',['Tick the companies to combine.','Choose the dates at the top.','Sales and purchases between your own companies are found by name (customer or supplier = one of the ticked companies) and taken out. If the two sides don’t match, a warning shows the documents to check.','<b>CSV</b> downloads both statements.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — group report across companies (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
