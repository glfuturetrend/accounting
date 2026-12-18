"""Consolidated e-Invoice and self-billed e-Invoice, submitted straight to LHDN (needs the updated myinvois function).
- Checks & Compliance → Consolidated e-Invoice: pick a month, tick the sales without their own e-Invoice
  (customers with a TIN are unticked), create one consolidated e-Invoice to the general public and submit it.
  Sales in a submitted consolidated e-Invoice show "Consolidated" and are locked like any submitted e-Invoice.
- Checks & Compliance → Self-billed e-Invoices: bills and expenses from suppliers marked for self-billing
  (or abroad). Each gets a "Self-billed e-Invoice" button (also on the bill / expense form): choose the type
  (importation of goods / services, agents, others…), submit, check status, cancel within 72 hours.
- Suppliers get e-Invoice details (TIN, ID, SST, MSIC, city, postcode, state, country) and a self-billing switch.
   python3 tools/add_einv2.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

s = re.sub(r'einvoice\.js\?v=[^"]*"', 'einvoice.js?v=20261218e"', s, count=1)
# suppliers: e-Invoice details
rep("['bankName','Account holder (if different)']],d:()=>({terms:30})}",
    "['bankName','Account holder (if different)'],['sbNeed','Self-billed e-Invoice','select',['No','Yes — we issue the e-Invoice for this supplier']],['tin','TIN (for e-Invoice)'],['idtype','ID type','select',['BRN','NRIC','PASSPORT','ARMY']],['idno','BRN / NRIC / passport no.'],['sstno','SST no. (if registered)'],['msic','MSIC code (5 digits)'],['msicDesc','Business activity'],['city','City'],['postcode','Postcode'],['state','State','select',()=>['',...EINV.STATES.map(x=>x[1])]],['country','Country','select',()=>EINV.COUNTRIES.map(x=>x[1])]],d:()=>({terms:30,country:'Malaysia'})}")
rep("sup:['code','bank','bankAcc','bankName']", "sup:['code','bank','bankAcc','bankName','sbNeed','tin','idtype','idno','sstno','msic','msicDesc','city','postcode','state','country']")
# status of sales inside a consolidated e-Invoice
rep("const einvSt=r=>r.einvStatus||(r.einvUuid?'Valid':'');", "const einvSt=r=>r.einvStatus||(r.einvUuid?'Valid':'')||(ceinvOf(r)?'Consolidated':'');")
rep("const EINV_PILL={Valid:'g',Submitted:'w',Invalid:'r',Rejected:'r',Cancelled:''};", "const EINV_PILL={Valid:'g',Submitted:'w',Invalid:'r',Rejected:'r',Cancelled:'',Consolidated:'g'};")
rep("const einvDone=r=>{const x=einvSt(r);return x==='Valid'||x==='Submitted'};", "const einvDone=r=>{const x=einvSt(r);return x==='Valid'||x==='Submitted'||!!ceinvOf(r)};")
# lock: also sales inside a submitted consolidated e-Invoice
rep("const einvLocked=r=>!!(r&&r.einvUuid&&/^(Submitted|Valid)$/.test(r.einvStatus||'Valid'));",
    "const einvLocked=r=>!!(r&&((r.einvUuid&&/^(Submitted|Valid)$/.test(r.einvStatus||'Valid'))||ceinvOf(r)));")
rep("function einvLockMsg(r){", "function einvLockMsg(r){{const cv=!r.einvUuid&&ceinvOf(r);if(cv)return `${r.no||'This sale'} is in consolidated e-Invoice ${cv.no}, which has been submitted to LHDN, so it can’t be changed or deleted. Issue a credit note or debit note instead.`}")
rep("🔒 <b>Submitted to LHDN (${esc(r.einvStatus||'Valid')}) — view only.</b>", "🔒 <b>Submitted to LHDN (${esc(einvSt(r)||'Valid')}) — view only.</b>")
# e-Invoice box: other kinds
rep("function einvBox(r){", "function einvBox(r){if(r&&r.t!=='sale')return einvBoxX(r);{const cv=ceinvOf(r,true);if(cv&&!r.einvUuid){F={t:'confirm',fn:null};$('#mf').innerHTML=`<h3>e-Invoice for ${esc(r.no)}</h3><p>This sale is in consolidated e-Invoice <b>${esc(cv.no)}</b> — <span class=\"pill ${EINV_PILL[einvSt(cv)]||''}\">${esc(einvSt(cv)||'not submitted yet')}</span></p><p class=\"note\">To send it as its own e-Invoice instead, take it out of the consolidated e-Invoice first (only possible before that is submitted).</p><div class=\"mb\"><button type=\"button\" class=\"btn\" data-a=\"close\">Close</button><button type=\"button\" class=\"btn p\" data-a=\"cego\">Open Consolidated e-Invoice</button></div>`;$('#modal').hidden=false;return}}")
# form button on bills and expenses
rep("${!isNew&&t==='sale'&&!F.rec.ob&&!locked('einv')?'<button type=\"button\" class=\"btn\" data-a=\"einv\">e-Invoice</button>':''}",
    "${!isNew&&t==='sale'&&!F.rec.ob&&!locked('einv')?'<button type=\"button\" class=\"btn\" data-a=\"einv\">e-Invoice</button>':''}${!isNew&&(t==='pur'||t==='exp')&&!locked('einv')&&sbOn(F.rec)?'<button type=\"button\" class=\"btn\" data-a=\"einv\">Self-billed e-Invoice</button>':''}")
# e-Invoice Check: link to the new page
rep("Submit one consolidated e-Invoice in MyInvois by", "Make it on the <a href=\"#\" data-a=\"cego\">Consolidated e-Invoice</a> page and submit it by")
# menu
rep("['chk','✅','Checks & Compliance',['einvck','sst','bank','smatch','auditpack']]", "['chk','✅','Checks & Compliance',['einvck','einvcons','einvsb','sst','bank','smatch','auditpack']]")
rep("['einvck','e-Invoice Check'],", "['einvck','e-Invoice Check'],['einvcons','Consolidated e-Invoice'],['einvsb','Self-billed e-Invoices'],")

code = r"""
/* ---------- consolidated e-Invoice (t:'ceinv') and self-billed e-Invoice (on bills / expenses) ---------- */
const ceBad=c=>/^(Cancelled|Invalid|Rejected)$/.test(c.einvStatus||'');
// The consolidated e-Invoice a sale is in: submitted ones only, or (draft=true) any not cancelled / rejected.
function ceinvOf(r,draft){if(!r||r.t!=='sale')return null;return L('ceinv').find(c=>(c.sales||[]).includes(r.id)&&(draft?!ceBad(c):!!(c.einvUuid&&/^(Submitted|Valid)$/.test(c.einvStatus||'Valid'))))||null}
const supOf=n=>L('sup').find(x=>x.name===n)||null;
const sbSup=r=>supOf(r.t==='exp'?r.payee:r.sup);
const sbFlag=s=>!!(s&&(/^Yes/.test(s.sbNeed||'')||EINV.countryCode(s.country)!=='MYS'));
const sbOn=r=>!!(r&&(r.einvUuid||r.sbCls||r.sbNo||sbFlag(sbSup(r))));
const sbDefCls=(r,sup)=>EINV.countryCode((sup||{}).country)!=='MYS'?(r.t==='exp'?'035':'034'):(/agent|commission|dealer|distribut/i.test([r.cat,r.desc].join(' '))?'037':'036');
function sbNextNo(d){const m=String(d||today()).slice(2,7).replace('-','');const n=[...L('pur'),...L('exp')].filter(x=>String(x.sbNo||'').startsWith('SB-'+m+'-')).length;return `SB-${m}-${String(n+1).padStart(3,'0')}`}
function einvDocOf(r){const st=setsP();
 if(r.t==='ceinv')return {x:EINV.build(r,st,{},co,null,{kind:'cons'}),title:'Consolidated e-Invoice '+r.no,no:r.no};
 const sup=sbSup(r)||{name:r.t==='exp'?r.payee:r.sup};
 const items=r.t==='exp'?[{desc:[r.cat,r.desc||r.payee].filter(Boolean).join(' — ')||'Expense',qty:1,price:num(r.amt)}]:(r.items||[]);
 const no=EINV.selfNo(r);
 return {x:EINV.build({no,date:r.t==='exp'?(r.invDate||r.date):r.date,tax:r.t==='pur'?r.tax:0,items},st,sup,co,null,{kind:'self',cls:r.sbCls||sbDefCls(r,sup)}),sup,title:'Self-billed e-Invoice '+no,no}}
async function einvBoxX(r){
 if((r.t==='pur'||r.t==='exp')&&!r.sbNo&&!r.einvUuid&&canKey()&&!isClerk()){try{await put(Object.assign(clean(r),{sbNo:sbNextNo(r.date),sbCls:r.sbCls||sbDefCls(r,sbSup(r))}))}catch(e){return}r=byId(r.id)||r}
 const D0=einvDocOf(r),x=D0.x,self=r.t!=='ceinv';F={t:'confirm',fn:null,einv:{doc:x.doc,name:D0.title+'.json',id:r.id}};
 const s=r.einvUuid?(r.einvStatus||'Valid'):(r.einvStatus||''),sent=r.einvUuid&&(s==='Submitted'||s==='Valid'),canCan=r.einvUuid&&s==='Valid'&&r.einvAt&&Date.now()-Date.parse(r.einvAt)<72*3600e3,ro=myRole(co)==='viewer'||isClerk();
 const sup=D0.sup||{},cls=r.sbCls||sbDefCls(r,sup);
 $('#mf').innerHTML=`<h3>${esc(D0.title)}</h3>
 ${self?`<p class="mute" style="margin-top:-4px">You issue this e-Invoice on behalf of <b>${esc(sup.name||'the supplier')}</b>${EINV.countryCode(sup.country)!=='MYS'?' ('+esc(sup.country)+')':''} for ${r.t==='exp'?'expense':'bill'} ${esc(r.no||'')} — ${RM(r.t==='exp'?num(r.amt):x.totals.tot)}. Your company is the buyer.</p>
  <div class="fg"><label class="f full"><span>What is it for?</span><select id="sbcls" ${sent||ro?'disabled':''}>${EINV.SELF_CLASSES.map(c=>`<option value="${c[0]}" ${c[0]===cls?'selected':''}>${c[0]} — ${esc(c[1])}</option>`).join('')}</select></label></div>`
  :`<p class="mute" style="margin-top:-4px">${(r.sales||[]).length} sale${(r.sales||[]).length===1?'':'s'} in ${esc(r.month||'')} to buyers who did not ask for their own e-Invoice — sent to LHDN as one e-Invoice to the “General Public”. Total ${RM(x.totals.tot)}.</p>`}
 ${s?`<p>LHDN status: <span class="pill ${EINV_PILL[s]||''}">${esc(s)}</span>${r.einvUuid?` <small class="mute">UUID ${esc(r.einvUuid)}</small>`:''}${r.einvAt?` <small class="mute">· sent ${esc(new Date(r.einvAt).toLocaleString('en-MY'))}</small>`:''}</p>`:''}
 ${r.einvErr?`<p class="r"><b>LHDN says:</b> ${esc(r.einvErr)}</p>`:''}
 ${x.errors.length?`<p class="r"><b>Fix these before submitting:</b></p><ul>${x.errors.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:sent?'':'<p class="g"><b>All required details are filled in.</b></p>'}
 ${x.warnings.length&&!sent?`<ul class="mute">${x.warnings.map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}
 <p class="note">${sent?(self?'Send the supplier a copy if they ask. ':'')+'Once submitted it can’t be changed — cancel within 72 hours of validation, or issue a credit / debit note.':self?'<b>Submit to LHDN</b> sends it straight to MyInvois. Self-billed e-Invoices are due by the end of the month after the month you paid or received the goods / services (importation of goods: end of the month after customs clearance).':'<b>Submit to LHDN</b> sends it straight to MyInvois. Due within 7 days after the month ends.'} <b>Download JSON</b> gives the same file for an outside provider.</p>
 ${canCan&&!ro?`<div class="fg"><label>Reason to cancel (within 72 hours)<input id="einvwhy" maxlength="300" placeholder="e.g. wrong amount, will reissue"></label></div>`:''}
 <div class="mb"><button type="button" class="btn" data-a="close">Close</button><button type="button" class="btn" data-a="einvdl">Download JSON</button>${ro?'':`${canCan?'<button type="button" class="btn" data-a="einvcan">Cancel e-Invoice</button>':''}${r.einvUuid&&s!=='Cancelled'?'<button type="button" class="btn" data-a="einvchk">Check status</button>':''}${!sent&&!x.errors.length?'<button type="button" class="btn p" data-a="einvsub">Submit to LHDN</button>':''}`}</div>`;$('#modal').hidden=false;
 const sel=$('#sbcls');if(sel)sel.onchange=async()=>{try{await put(Object.assign(clean(byId(r.id)||r),{sbCls:sel.value}))}catch(e){return}einvBoxX(byId(r.id)||r)}}
const ceMonths=()=>Array.from({length:13},(_,i)=>einvMonth(-i));
V.einvcons=()=>{if(locked('einv'))return head('Consolidated e-Invoice','',false)+'<div class="card">e-Invoice is part of the Business package.</div>';
 const ro=!(canKey()&&!isClerk()),off=Q.ceOff??-1,mo=einvMonth(off);
 const used=new Set(L('ceinv').filter(c=>!ceBad(c)).flatMap(c=>c.sales||[]));
 const cand=L('sale').filter(r=>!r.ob&&!r.cancelled&&r.date>=mo.f&&r.date<=mo.t&&!(r.einvUuid&&/^(Submitted|Valid)$/.test(r.einvStatus||'Valid'))&&!used.has(r.id)).sort((a,b)=>String(a.date+a.no).localeCompare(b.date+b.no));
 const tinOf=r=>{const cu=L('cust').find(x=>x.name===r.cust);return cu&&cu.tin&&cu.tin!==EINV.GENERAL_TIN?cu.tin:''};
 if(!Q.ceSel||Q.ceSel.mo!==mo.f||Q.ceSel.n!==cand.length)Q.ceSel={mo:mo.f,n:cand.length,ids:new Set(cand.filter(r=>!tinOf(r)).map(r=>r.id))};
 const sel=cand.filter(r=>Q.ceSel.ids.has(r.id)),T0=k=>sum(sel,r=>sc(r)[k]);
 const mine=L('ceinv').slice().sort((a,b)=>String(b.month+b.no).localeCompare(a.month+a.no));
 return head('Consolidated e-Invoice','',false)+`<div class="card" style="margin-bottom:12px"><p style="margin:0">For sales where the buyer <b>did not ask for an e-Invoice</b> (walk-in and retail customers), you can send <b>one consolidated e-Invoice a month</b> to LHDN instead of one per sale. It is due <b>within 7 days after the month ends</b>. Sales to a customer with a TIN are left unticked — they usually need their own e-Invoice. Sales above RM10,000 need their own e-Invoice.</p></div>
 <div class="card" style="margin-bottom:12px"><div class="rowa" style="justify-content:space-between;flex-wrap:wrap;gap:8px"><label class="ctl">Month <select id="cemo">${ceMonths().map((m,i)=>`<option value="${-i}" ${-i===off?'selected':''}>${m.lbl}${i===0?' (so far)':''}</option>`).join('')}</select></label><span class="mute">Due ${fmD(mo.due)}${today()>mo.due&&cand.length?' — <b class="r">overdue</b>':''}</span></div>
 ${cand.length?`<div class="tw" style="margin-top:10px"><table><thead><tr><th><input type="checkbox" id="ceall" ${sel.length===cand.length?'checked':''} ${ro?'disabled':''} aria-label="Tick all"></th><th>Invoice</th><th>Date</th><th>Customer</th><th class="n">Before SST</th><th class="n">SST</th><th class="n">Total</th></tr></thead><tbody>${cand.map(r=>{const c=sc(r),t=tinOf(r);return `<tr><td><input type="checkbox" data-cesel="${esc(r.id)}" ${Q.ceSel.ids.has(r.id)?'checked':''} ${ro?'disabled':''} aria-label="Include ${esc(r.no)}"></td><td>${esc(r.no)}</td><td class="nw">${fmD(r.date)}</td><td>${esc(r.cust||'')}${t?`<br><small class="w">has a TIN — usually needs its own e-Invoice</small>`:''}${c.tot>10000?`<br><small class="r">above RM10,000 — needs its own e-Invoice</small>`:''}</td><td class="n">${fm(c.sub)}</td><td class="n">${fm(c.tax)}</td><td class="n">${fm(c.tot)}</td></tr>`}).join('')}<tr class="tot"><td></td><td colspan="3">Ticked: ${sel.length} of ${cand.length}</td><td class="n">${fm(T0('sub'))}</td><td class="n">${fm(T0('tax'))}</td><td class="n">${fm(T0('tot'))}</td></tr></tbody></table></div>
  ${ro?'':`<div class="acts" style="margin-top:10px"><button class="btn p" data-a="cemake" ${sel.length?'':'disabled'}>Create consolidated e-Invoice for ${mo.lbl} (${sel.length} sale${sel.length===1?'':'s'}, ${RM(T0('tot'))})</button></div>`}`
  :`<p class="mute" style="margin:10px 0 0">No sales in ${mo.lbl} still need an e-Invoice.</p>`}</div>
 <h2>Consolidated e-Invoices</h2>${mine.length?`<div class="tw"><table><thead><tr><th>No.</th><th>Month</th><th class="n">Sales</th><th class="n">Total</th><th>LHDN status</th><th></th></tr></thead><tbody>${mine.map(c=>{const st=c.einvUuid?(c.einvStatus||'Valid'):(c.einvStatus||'Not sent');return `<tr><td>${esc(c.no)}</td><td>${esc(c.month||'')}</td><td class="n">${(c.sales||[]).length}</td><td class="n">${fm(num(c.tot))}</td><td><span class="pill ${EINV_PILL[st]||''}">${esc(st)}</span></td><td><div class="rowa"><button class="btn s p" data-a="einvl" data-id="${esc(c.id)}">e-Invoice</button>${!ro&&!(c.einvUuid&&/^(Submitted|Valid)$/.test(c.einvStatus||'Valid'))?`<button class="btn s" data-a="cedel" data-id="${esc(c.id)}">Delete</button>`:''}</div></td></tr>`}).join('')}</tbody></table></div>`:'<p class="mute">None yet.</p>'}`};
V.einvsb=()=>{if(locked('einv'))return head('Self-billed e-Invoices','',false)+'<div class="card">e-Invoice is part of the Business package.</div>';
 const rows=[...L('pur').filter(p=>inP(p.date)&&sbOn(p)),...L('exp').filter(e=>inP(e.date)&&sbOn(e))].sort((a,b)=>String(b.date).localeCompare(a.date));
 const flagged=L('sup').filter(sbFlag);
 return head('Self-billed e-Invoices','',false)+`<div class="card" style="margin-bottom:12px"><p style="margin:0 0 6px">Some sellers can’t give you an e-Invoice, so <b>you issue it on their behalf</b> (a self-billed e-Invoice) when you pay them or receive the goods:</p><ul style="margin:0 0 6px">
  <li>buying goods or services from a <b>foreign supplier</b> (importation)</li><li>commission or other payments to <b>agents, dealers or distributors</b></li><li>buying from an <b>individual not in business</b>, interest paid to a <b>non-bank lender</b>, betting and gaming payouts</li></ul>
  <p class="mute" style="margin:0">Mark those suppliers under Suppliers → More details → <b>Self-billed e-Invoice: Yes</b> (suppliers abroad are included automatically) and fill in their e-Invoice details. Their bills and expenses then appear here and get a <b>Self-billed e-Invoice</b> button. ${flagged.length?`Suppliers marked: ${flagged.slice(0,6).map(x=>esc(x.name)).join(', ')}${flagged.length>6?'…':''}.`:'<b>No suppliers are marked yet.</b>'}</p></div>
 ${rows.length?`<div class="tw"><table><thead><tr><th>Date</th><th>Type</th><th>No.</th><th>Supplier</th><th class="n">Amount</th><th>Self-billed e-Invoice</th><th></th></tr></thead><tbody>${rows.map(r=>{const st=r.einvUuid?(r.einvStatus||'Valid'):(r.einvStatus||'Not sent');return `<tr><td class="nw">${fmD(r.date)}</td><td>${r.t==='exp'?'Expense':'Bill'}</td><td>${esc(r.no||'')}${r.sbNo?`<br><small class="mute">${esc(r.sbNo)}</small>`:''}</td><td>${esc(r.t==='exp'?r.payee:r.sup)}</td><td class="n">${fm(r.t==='exp'?num(r.amt):pc(r).tot)}</td><td><span class="pill ${EINV_PILL[st]||''}">${esc(st)}</span></td><td><button class="btn s p" data-a="einvl" data-id="${esc(r.id)}">Self-billed e-Invoice</button></td></tr>`}).join('')}</tbody></table></div>`:`<p class="mute">No bills or expenses from these suppliers in the dates at the top.</p>`}`};
document.addEventListener('change',e=>{const x=e.target;if(x.id==='cemo'){Q.ceOff=+x.value;Q.ceSel=null;render()}
 else if(x.dataset&&x.dataset.cesel!==undefined&&Q.ceSel){x.checked?Q.ceSel.ids.add(x.dataset.cesel):Q.ceSel.ids.delete(x.dataset.cesel);render()}
 else if(x.id==='ceall'&&Q.ceSel){const mo=einvMonth(Q.ceOff??-1);document.querySelectorAll('[data-cesel]').forEach(c=>{x.checked?Q.ceSel.ids.add(c.dataset.cesel):Q.ceSel.ids.delete(c.dataset.cesel)});render()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^ce(make|del|go)$/.test(b.dataset.a))return;e.preventDefault();const a=b.dataset.a;
 if(a==='cego'){if(!$('#modal').hidden)closeM();return go('einvcons')}
 if(SUSP||!canKey()||isClerk())return;
 if(a==='cedel'){const c=byId(b.dataset.id);if(c)confirmBox(`Delete consolidated e-Invoice ${c.no}? Its sales go back to the list.`,async()=>{await del(c.id);render()});return}
 const mo=einvMonth(Q.ceOff??-1),ids=Q.ceSel?[...Q.ceSel.ids]:[],S0=ids.map(byId).filter(Boolean).sort((x,y)=>String(x.date+x.no).localeCompare(y.date+y.no));if(!S0.length)return toast('Tick at least one sale');
 if(today()<=mo.t&&!confirm(mo.lbl+' has not ended yet. Make the consolidated e-Invoice now anyway?'))return;
 const items=[];S0.forEach(r=>{const g={};(r.items||[]).filter(i=>i.desc||num(i.qty)*num(i.price)).forEach(i=>{const code=window.SST?SST.lineCode(i,r):'';g[code]=r2((g[code]||0)+r2((num(i.qty)||1)*num(i.price)))});
  Object.entries(g).forEach(([code,amt])=>items.push(Object.assign({desc:`${r.no} · ${fmD(r.date)}${r.cust?' · '+r.cust:''}`,qty:1,price:amt},code?{tx:code}:{})))});
 const base='CON-'+mo.f.slice(0,7).replace('-',''),n=L('ceinv').filter(c=>String(c.no).startsWith(base)).length;
 const rec={t:'ceinv',co,id:uid(),no:n?base+'-'+(n+1):base,month:mo.f.slice(0,7),date:mo.t,sales:S0.map(r=>r.id),items,tax:0,sub:r2(sum(S0,r=>sc(r).sub)),tot:r2(sum(S0,r=>sc(r).tot))};
 try{await put(rec)}catch(err){return}Q.ceSel=null;toast(rec.no+' created — check and submit');render();einvBox(byId(rec.id)||rec)});
Object.assign(HELP,{einvcons:['One e-Invoice a month for sales whose buyers did not ask for their own.',['Choose the month (last month is picked for you).','Untick any sale that needs its own e-Invoice — customers with a TIN are unticked already.','Press <b>Create consolidated e-Invoice</b>, check the details, then <b>Submit to LHDN</b> — within 7 days after the month ends.','Made a mistake? Cancel it within 72 hours, or issue a credit / debit note.']],
 einvsb:['e-Invoices you issue on a seller’s behalf (foreign suppliers, agents, individuals).',['Mark the supplier under Suppliers → More details → <b>Self-billed e-Invoice: Yes</b>, and fill in their e-Invoice details (TIN, address, country).','Key in the bill or expense as usual.','Press <b>Self-billed e-Invoice</b> on it, choose what it is for, and <b>Submit to LHDN</b>.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — consolidated &amp; self-billed e-Invoice (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
