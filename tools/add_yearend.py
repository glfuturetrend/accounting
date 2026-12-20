"""Year-end closing and a full audit trail.
- Reports → Year-end Closing: pick the financial year (from the year end in Company Setup, else 31 Dec).
  Shows the year's profit and how it moves into retained profit, a checklist (some items checked by the system,
  some ticked by you), then "Close the year" (admin): locks everything up to the year end, so nothing in that year
  can be added, changed or deleted. "Reopen" (admin) moves the lock back.
- Reports → Audit Trail: every change (who, when, added / changed / deleted, which record, what changed) for the
  dates at the top, with filters (person, record type, action, search) and CSV. Admin and accountant only.
   python3 tools/add_yearend.py index.html out.html"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s; n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

rep("['cstmt','Customer Statement'],['sstmt','Supplier Statement'],", "['cstmt','Customer Statement'],['sstmt','Supplier Statement'],['yearend','Year-end Closing'],['audtrail','Audit Trail'],")
import re
m = re.search(r"\['rpt','📊','Reports',\[[^\]]*'sstmt'", s); assert m
s = s[:m.end()] + ",'yearend','audtrail'" + s[m.end():]

code = r"""
/* ---------- Year-end closing ---------- */
function fyOf(y){const f=sets().fye,ok=/^\d{4}-\d{2}-\d{2}$/.test(f||'');const m=ok?+f.slice(5,7):12,d=ok?+f.slice(8,10):31;const e=y2=>{const dd=Math.min(d,new Date(y2,m,0).getDate());return y2+'-'+String(m).padStart(2,'0')+'-'+String(dd).padStart(2,'0')};const end=e(y),start=addD(e(y-1),1);return {y,start,end,label:fmD(start)+' – '+fmD(end)}}
const YE=()=>sets().ye||{};
function yeYears(){const t=today(),cur=+t.slice(0,4);let first=cur;R.filter(r=>r.co===co&&/^\d{4}-/.test(r.date||'')).forEach(r=>{const y=+r.date.slice(0,4);if(y<first)first=y});const out=[];for(let y=Math.max(first,cur-8);y<=cur+1;y++){const f=fyOf(y);if(f.start<=t)out.push(f)}return out.reverse()}
function yeChecks(F0){const {start,end}=F0,lk=lockOf(co),T=[];
 const S=L('sale').filter(x=>!x.ob&&!x.cancelled&&x.date>=start&&x.date<=end),uS=S.filter(x=>sc(x,end).bal>0.009);
 T.push({k:'ar',auto:1,ok:!uS.length,t:'Customer invoices of this year',d:uS.length?`${uS.length} still unpaid at year end (${RM(sum(uS,x=>sc(x,end).bal))}). Check they are really owed; write off bad debts.`:'All paid by the year end.',go:'ar'});
 const P=L('pur').filter(x=>!x.ob&&x.date>=start&&x.date<=end),uP=P.filter(x=>pc(x,end).bal>0.009);
 T.push({k:'ap',auto:1,ok:!uP.length,t:'Supplier invoices of this year',d:uP.length?`${uP.length} still unpaid at year end (${RM(sum(uP,x=>pc(x,end).bal))}). Check against supplier statements.`:'All paid by the year end.',go:'ap'});
 if(stockOn()&&L('item').length){const V0=stkRun(end);T.push({k:'stk',ok:false,t:'Count the stock',d:`Stock value at year end: ${RM(sum(Object.values(V0),x=>x.val))}. Count it and post any differences as stock count adjustments.`,go:'stkval'})}
 if(L('fa').length)T.push({k:'fa',auto:1,ok:true,t:'Depreciation',d:'Worked out by the system for every fixed asset: '+RM(num(plCalc(start,end).dep))+' this year.',go:'fa'});
 T.push({k:'bank',ok:false,t:'Bank accounts match the bank statements',d:'Match the year-end balance of each bank account with the bank statement.',go:'banks'});
 T.push({k:'acc',ok:false,t:'Accruals and prepayments',d:'Bills for this year that come later (e.g. December electricity), and costs paid ahead for next year.',go:'expenses'});
 const b=bsCalc(end),bal=Math.abs(b.assets-b.liab-b.eq)<0.01;T.push({k:'bs',auto:1,ok:bal,t:'Balance sheet balances',d:bal?'Balanced at the year end ✓':'Not balanced at the year end — please check the opening balances.',go:'bs'});
 T.push({k:'rev',ok:false,t:'Accountant / auditor reviewed the accounts',d:'Profit and loss, balance sheet and the audit pack checked.',go:'pl'});
 return T}
V.yearend=()=>{const ys=yeYears();if(!ys.length)return head('Year-end Closing','',false)+'<p class="mute">No records yet.</p>';const pick=ys.find(f=>String(f.y)===String(Q.yeY))||ys.find(f=>f.end<today())||ys[0],lk=lockOf(co),Y=YE()[pick.y]||{},closed=!!lk&&lk>=pick.end,ticks=Y.chk||[];
 const pl=plCalc(pick.start,pick.end),bs=bsCalc(pick.end),chk=yeChecks(pick),done=c=>c.auto?c.ok:ticks.includes(c.k),nDone=chk.filter(done).length,ro=!BOSS()||SUSP;
 return head('Year-end Closing','',false)+`<p class="mute" style="margin-top:-8px">Close a financial year when its accounts are final. Closing locks every record up to the year end. ${sets().fye?'':'The year runs January to December (set a different year end in Company Setup).'}</p>
 <div class="card" style="margin-bottom:12px"><label class="ctl">Financial year <select id="yesel">${ys.map(f=>`<option value="${f.y}" ${f.y===pick.y?'selected':''}>${esc(f.label)}${lk&&lk>=f.end?' · closed':''}</option>`).join('')}</select></label>
 <span class="pill ${closed?'g':'w'}" style="margin-left:8px">${closed?'Closed':'Open'}</span>${closed&&Y.closed?` <small class="mute">closed ${esc(fmD(Y.closed))}${Y.by?' by '+esc(Y.by):''}</small>`:''}</div>
 <div class="kp" style="margin-bottom:12px"><div class="card"><small>Sales</small><strong>${RM(pl.revT)}</strong></div><div class="card"><small>Profit for the year</small><strong class="${pl.net<0?'r':''}">${RM(pl.net)}</strong></div><div class="card"><small>Retained profit at year end</small><strong>${RM(r2(num(bs.reB)+num(bs.re)))}</strong></div></div>
 <div class="card" style="margin-bottom:12px"><b>Profit goes to retained profit by itself</b><p class="note" style="margin:4px 0 0">The year’s profit of ${RM(pl.net)} is added to retained profit on the balance sheet. No closing journal is needed: next year’s profit and loss starts from zero.</p></div>
 <div class="card" style="margin-bottom:12px"><b>Checklist</b> <span class="mute">${nDone} of ${chk.length} done</span><div style="margin-top:8px">${chk.map(c=>`<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)"><span style="font-size:18px;line-height:1">${c.auto?(c.ok?'✅':'⚠️'):`<input type="checkbox" data-a="yetick" data-k="${c.k}" data-y="${pick.y}" ${ticks.includes(c.k)?'checked':''} ${ro||closed?'disabled':''} aria-label="${esc(c.t)}">`}</span><div style="flex:1"><b>${esc(c.t)}</b>${c.auto?' <small class="mute">(checked by the system)</small>':''}<br><small class="mute">${esc(c.d)}</small></div><a class="lk" href="#${c.go}">Open</a></div>`).join('')}</div></div>
 ${ro?'<p class="mute">Only an admin can close or reopen a year.</p>':closed?`<div class="card"><b>This year is closed.</b><p class="note" style="margin:4px 0 8px">Locked up to ${fmD(lk)}. Records up to then cannot be added, changed or deleted. Later payments on old invoices are still allowed.</p><button class="btn" data-a="yereopen" data-y="${pick.y}">Reopen this year</button></div>`
  :`<div class="card"><b>Close ${esc(pick.label)}</b><p class="note" style="margin:4px 0 8px">${pick.end>=today()?'The year has not ended yet.':nDone<chk.length?(chk.length-nDone)+' checklist item(s) not done yet — you can still close.':'All checks done.'} Closing locks everything up to ${fmD(pick.end)}${lk&&lk<pick.start?'':''}.</p><button class="btn p" data-a="yeclose" data-y="${pick.y}" ${pick.end>=today()?'disabled':''}>Close the year</button></div>`}`};
async function yeSave(patch){const ye=Object.assign({},YE());Object.keys(patch.ye||{}).forEach(y=>ye[y]=Object.assign({},ye[y]||{},patch.ye[y]));const v=Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),ye},patch.lockdt!==undefined?{lockdt:patch.lockdt}:{});try{await put(v,{quiet:true});return true}catch(e){return false}}
document.addEventListener('change',e=>{if(e.target.id==='yesel'){Q.yeY=e.target.value;render()}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a="yetick"],[data-a="yeclose"],[data-a="yereopen"]');if(!b)return;const a=b.dataset.a,y=b.dataset.y,F0=fyOf(+y);if(!BOSS()||SUSP){e.preventDefault();return toast('Only an admin can do this')}
 if(a==='yetick'){const t=(YE()[y]||{}).chk||[],k=b.dataset.k,n=b.checked?[...new Set([...t,k])]:t.filter(x=>x!==k);await yeSave({ye:{[y]:{chk:n}}});return}
 e.preventDefault();e.stopPropagation();
 if(a==='yeclose')confirmBox(`Close ${F0.label}? Everything up to ${fmD(F0.end)} will be locked.`,async()=>{const pl=plCalc(F0.start,F0.end);const lk=lockOf(co);if(await yeSave({lockdt:lk&&lk>F0.end?lk:F0.end,ye:{[y]:{closed:today(),by:myEmail(),profit:r2(pl.net)}}})){toast('Year closed · locked up to '+fmD(lk&&lk>F0.end?lk:F0.end));render()}});
 else confirmBox(`Reopen ${F0.label}? Records from ${fmD(F0.start)} can be changed again.`,async()=>{const prev=fyOf(+y-1);const back=lockOf(co)&&(YE()[+y-1]||{}).closed?prev.end:'';if(await yeSave({lockdt:back,ye:{[y]:{closed:'',by:'',reopened:today()}}})){toast(back?'Reopened · now locked up to '+fmD(back):'Reopened · no lock');render()}})},true);

/* ---------- Audit trail: every change, with filters ---------- */
let AUD={k:'',rows:null,err:'',busy:false};
const AUDT={sale:'Sales invoice',pur:'Purchase invoice',exp:'Expense',pay:'Payroll',stat:'Statutory payment',loan:'Director loan',cn:'Credit note',dn:'Debit note',claim:'Staff claim',cust:'Customer',sup:'Supplier',staff:'Staff',quo:'Quotation',so:'Sales order',tdo:'Delivery order',po:'Purchase order',ptc:'Petty cash',set:'Company settings',item:'Stock item',smv:'Stock movement',jv:'Journal',fa:'Fixed asset',att:'Attendance',leave:'Leave',appt:'Appointment',mem:'Member'};
const audT=x=>{const d=(x.new&&x.new.data)||(x.old&&x.old.data)||{};return x.t||d.t||''};
async function audLoad(){const k=co+'|'+from+'|'+to;if(AUD.busy||AUD.k===k&&AUD.rows)return;AUD={k,rows:null,err:'',busy:true};const out=[];let o=0;
 for(;;){const {data,error}=await sb.from('recs_audit').select('at,by_email,action,rec_id,old,new').eq('co',co).gte('at',from+'T00:00:00+08:00').lte('at',to+'T23:59:59+08:00').order('at',{ascending:false}).range(o,o+999);
  if(error){AUD.err=/does not exist|schema cache|relation/i.test(error.message)?AUD_SQL:error.message;break}out.push(...(data||[]));if(!data||data.length<1000||out.length>=20000)break;o+=1000}
 AUD.rows=out;AUD.busy=false;if(location.hash.slice(1)==='audtrail')render()}
function audRows(){const q=Q.aud||{},s0=String(q.s||'').toLowerCase();return (AUD.rows||[]).filter(x=>(!q.by||x.by_email===q.by)&&(!q.t||audT(x)===q.t)&&(!q.a||x.action===q.a)&&(!s0||JSON.stringify([x.by_email,x.old&&x.old.data,x.new&&x.new.data]).toLowerCase().includes(s0)))}
V.audtrail=()=>{if(!BOSS()&&myRole(co)!=='editor')return head('Audit Trail','',false)+'<p class="mute">Only an admin or accountant can see the audit trail.</p>';const k=co+'|'+from+'|'+to;if(AUD.k!==k||!AUD.rows&&!AUD.busy)setTimeout(audLoad,0);
 const all=AUD.rows||[],q=Q.aud||{},rows=audRows(),who=[...new Set(all.map(x=>x.by_email).filter(Boolean))].sort(),ts=[...new Set(all.map(audT).filter(Boolean))].sort(),acts=[...new Set(all.map(x=>x.action).filter(Boolean))].sort();
 const sel=(id,lab,opts,v,nm)=>`<label class="ctl">${lab} <select data-audf="${id}"><option value="">All</option>${opts.map(o=>`<option value="${esc(o)}" ${o===v?'selected':''}>${esc(nm?nm(o):o)}</option>`).join('')}</select></label>`;
 return head('Audit Trail',`<button class="btn" data-a="audcsv" ${rows.length?'':'disabled'}>CSV</button>`,true)+`<p class="mute" style="margin-top:-8px">Every record added, changed or deleted between ${fmD(from)} and ${fmD(to)} (choose the dates at the top) — who, when and what changed. Nobody can edit this log.</p>
 <div class="card" style="margin-bottom:12px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">${sel('by','Person',who,q.by)}${sel('t','Record',ts,q.t,t=>AUDT[t]||t)}${sel('a','Action',acts,q.a)}<input data-audf="s" value="${esc(q.s||'')}" placeholder="Search (doc no., customer, amount…)" style="flex:1;min-width:180px"></div>
 ${AUD.err?`<p class="r">${esc(AUD.err)}</p>`:!AUD.rows?'<p class="mute">Loading the change log…</p>':`<p class="mute">${rows.length} of ${all.length} change${all.length===1?'':'s'}${all.length>=20000?' (first 20,000 — choose fewer dates)':''}</p>`+(rows.length?`<div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>What changed</th></tr></thead><tbody>${rows.slice(0,500).map(x=>`<tr><td class="nw">${esc(new Date(x.at).toLocaleString('en-MY'))}</td><td>${esc(x.by_email||'')}</td><td><span class="pill ${x.action==='DELETE'?'r':x.action==='INSERT'?'g':''}">${esc({INSERT:'Added',UPDATE:'Changed',DELETE:'Deleted'}[x.action]||x.action)}</span></td><td><small class="mute">${esc(AUDT[audT(x)]||audT(x))}</small><br>${audLabel({old:x.old&&x.old.data,new:x.new&&x.new.data})}</td><td>${audDiff(x.old&&x.old.data,x.new&&x.new.data)}</td></tr>`).join('')}</tbody></table></div>${rows.length>500?'<p class="mute">Showing the newest 500 — use the filters, or CSV for all.</p>':''}`:'<p class="mute">No changes match.</p>')}`};
document.addEventListener('change',e=>{const f=e.target.dataset&&e.target.dataset.audf;if(!f)return;Q.aud=Object.assign({},Q.aud,{[f]:e.target.value});render()});
document.addEventListener('keydown',e=>{if(e.target.dataset&&e.target.dataset.audf==='s'&&e.key==='Enter'){e.preventDefault();Q.aud=Object.assign({},Q.aud,{s:e.target.value});render()}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="audcsv"]');if(!b)return;e.preventDefault();const tx=h=>String(h||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
 const rows=[['When','Who','Action','Record type','Record','What changed'],...audRows().map(x=>[new Date(x.at).toLocaleString('en-MY'),x.by_email||'',x.action,AUDT[audT(x)]||audT(x),tx(audLabel({old:x.old&&x.old.data,new:x.new&&x.new.data})),tx(audDiff(x.old&&x.old.data,x.new&&x.new.data))])];
 saveFile(fn(co)+' audit trail '+from+' to '+to+'.csv',new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))},true);
Object.assign(HELP,{yearend:['Close a financial year.',['Choose the year.','Go through the checklist (open each item to check it).','Press <b>Close the year</b>: everything up to the year end is locked. Profit moves into retained profit by itself.','An admin can <b>Reopen</b> a year if something must be corrected.']],audtrail:['Who changed what, and when.',['Choose the dates at the top.','Filter by person, record type or action, or search.','<b>CSV</b> downloads the list for your auditor.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
open(dst, 'w', encoding='utf-8').write(s); print('ok')
