# Firm deadlines calendar: every client's deadlines (EPF/SOCSO/EIS/PCB, SST-02, consolidated e-Invoice,
# CP204 / Form C, Form E / EA, Important Dates) in one month calendar for the firm's staff.
# Usage: python3 tools/add_fcal.py [file]   (default index.html)
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)

# taxCal can work for another company (settings + its CP204 records)
rep("function taxCal(){const s=sets();", "function taxCal(s0,recs0){const s=s0||sets();")
rep("const uniq={};T.forEach(x=>uniq[x.key]=x);const recs=L('cp204'),", "const uniq={};T.forEach(x=>uniq[x.key]=x);const recs=recs0||L('cp204'),")

# page, menu, access
rep("['firm','Accounting Firm']", "['firm','Accounting Firm'],['fcal','Deadlines Calendar']")
rep("['firmg','🏢','Accounting Firm',['firm']]", "['firmg','🏢','Accounting Firm',['firm','fcal']]")
rep("okV=k=>!(k==='firm'&&!ADMIN&&!FIRMS.length)&&", "okV=k=>!(k==='firm'&&!ADMIN&&!FIRMS.length)&&!(k==='fcal'&&!FIRMS.some(fStaff))&&")
rep("CLV=['firm','dashboard',", "CLV=['firm','fcal','dashboard',")

# link from the firm page
rep(""" <div class="card"><h3 style="margin-top:0">Clients</h3>${n?""",
    """ ${fStaff(f)?`<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><b>📅 Deadlines calendar</b><br><small class="mute">EPF / SOCSO / EIS / PCB, SST-02, e-Invoice, CP204 / Form C, Form E and Important Dates for every client in one calendar.</small></div><a class="btn p" href="#fcal">Open calendar</a></div>`:''}
 <div class="card"><h3 style="margin-top:0">Clients</h3>${n?""")

JS = r"""
/* ---------- Firm deadlines calendar: every client's deadlines in one month view (firm staff only) ---------- */
let FCAL=null;
const FCALT=['staff','idate','cp204','stat','ceinv'];
const FCK=[['pay','EPF / SOCSO / EIS / PCB','statfiles','Payroll'],['sst','SST-02','sst','SST-02'],['einv','Consolidated e-Invoice','einvcons','e-Invoice'],['tax','Corporate tax (CP204 / Form C)','tax','Tax'],['forme','Form E / EA forms','formea','Form E / EA'],['date','Important Dates','dates','']];
const fcK=k=>FCK.find(x=>x[0]===k)||FCK[5];
const fcAg={'EPF':'EPF','SOCSO & EIS':'SOCSO & EIS','PCB (LHDN)':'PCB'};
const fcShort=c=>String(c).replace(/\s+(SDN\.?\s*BHD\.?|BERHAD|BHD\.?|PLT|ENTERPRISE|TRADING)$/i,'');
const fcalCos=f=>{const own=COMP.filter(c=>(c.perms||{}).firmown===f.id).map(c=>c.name);return [...new Set(own.concat(FCLI.filter(x=>x.firm_id===f.id).map(x=>x.company)))].filter(c=>cos().includes(c))};
async function fcalLoad(f,key,names){FCAL={key,loading:true,rows:[]};
 try{let rows=[];for(let i=0;i<names.length;i+=40){const part=names.slice(i,i+40);rows=rows.concat((await fetchRecs(q=>q.in('co',part).in('t',FCALT))).map(fromRow))}FCAL={key,at:Date.now(),rows}}
 catch(e){FCAL={key,err:String(e&&e.message||e),rows:[]}}
 if(view==='fcal')render()}
// One company's deadlines between from and to. done = marked done / paid / filed in the portal; track = can be "Overdue".
function fcalItems(c,X,from,to){const s=R.find(r=>r.t==='set'&&r.co===c)||{},by=t=>X.filter(x=>x.co===c&&x.t===t),out=[];
 const add=(date,k,title,done,track)=>{if(date&&date>=from&&date<=to)out.push({co:c,date,k,title,done:!!done,track:track!==false})};
 const mon=m=>MSH[+m.slice(5,7)-1]+' '+m.slice(0,4),months=[];for(let m=monStart(from,-1);monStart(m,1)<=to;m=monStart(m,1))months.push(m);
 const staff=by('staff'),stat=by('stat');
 months.forEach(m=>{const me=monEnd(m,0),act=staff.filter(x=>(!x.join||x.join<=me)&&!(x.resign&&x.resign<m));if(!act.length)return;
  const ags=[];if(act.some(x=>x.cat==='Local'))ags.push('EPF');if(act.some(x=>x.cat!=='None'))ags.push('SOCSO & EIS');ags.push('PCB (LHDN)');
  const left=ags.filter(g=>!stat.some(p=>p.month===m.slice(0,7)&&p.agency===g));
  add(monStart(m,1).slice(0,8)+'15','pay',`${ags.map(g=>fcAg[g]).join(', ')} for ${mon(m)}${left.length&&left.length<ags.length?' — still to pay: '+left.map(g=>fcAg[g]).join(', '):''}`,!left.length)});
 if(s.sstReg&&window.SST)SST.periods(to,sstCycle(s),9).forEach(p=>{if(s.sstFrom&&p.to<s.sstFrom)return;add(p.due,'sst','SST-02 for '+p.label,(s.sstFiled||{})[p.to])});
 let er={};try{er=einvRule(s)}catch(e){}
 if(er.k==='mandatory'||er.vol)months.forEach(m=>{if(er.k==='mandatory'&&!er.vol&&er.start&&monEnd(m,0)<er.start)return;add(monStart(m,1).slice(0,8)+'07','einv',`Consolidated e-Invoice for ${mon(m)} (sales without their own e-Invoice)`,by('ceinv').some(x=>x.month===m.slice(0,7)),false)});
 if(s.ctype==='SDN BHD'&&/^\d{4}-\d{2}-\d{2}$/.test(s.fye||'')){try{const tc=taxCal(s,by('cp204'));(tc&&tc.tasks||[]).filter(x=>!x.opt).forEach(x=>add(x.due,'tax',x.title,!!x.rec))}catch(e){}}
 for(let y=+from.slice(0,4);y<=+to.slice(0,4);y++){if(staff.length)add(iso(new Date(y,2,0)),'forme',`EA forms to staff for ${y-1}`,false,false);add(y+'-03-31','forme',`Form E for ${y-1} (e-Filing on MyTax)`,false,false)}
 by('idate').filter(x=>!x.done&&x.date).forEach(x=>add(x.date,'date',x.title||x.kind||'Important date',false));
 return out}
const fcSt=x=>{const a=today();if(x.done)return ['g','Done'];if(x.date<a)return x.track?['r','Overdue']:['','Past'];const d=diff(a,x.date);return d<=7?['w',d===0?'Due today':'Due in '+d+' day'+(d===1?'':'s')]:['','Upcoming']};
const fcTitle=x=>x.k==='date'?x.title:fcK(x.k)[3];
V.fcal=()=>{const f=myFirm();if(!f||!fStaff(f))return head('Deadlines Calendar','')+'<div class="card">Only an accounting firm’s own staff can see this calendar.</div>';
 const names=fcalCos(f),key=f.id+'|'+names.join('|');
 if(!names.length)return head('Deadlines Calendar','')+'<div class="card">Add a client company on the Accounting Firm page first.</div>';
 if(!FCAL||FCAL.key!==key){fcalLoad(f,key,names);return head('Deadlines Calendar','')+'<p class="mute">Loading every client’s deadlines…</p>'}
 if(FCAL.loading)return head('Deadlines Calendar','')+'<p class="mute">Loading every client’s deadlines…</p>';
 if(FCAL.err)return head('Deadlines Calendar','')+`<div class="card"><b>Could not load the deadlines.</b><p class="mute">${esc(FCAL.err)}</p><button class="btn p" data-a="firmcalrel">Try again</button></div>`;
 const a=today(),mo=Q.fcm||a.slice(0,7),m0=mo+'-01',m1=monEnd(m0,0),d0=pd(m0),gS=addD(m0,-((d0.getDay()+6)%7)),gE=addD(m1,6-((pd(m1).getDay()+6)%7));
 const lo=[gS,addD(a,-90)].sort()[0],hi=[gE,addD(a,7)].sort()[1],cof=names.includes(Q.fcco)?Q.fcco:'',kf=Q.fck||'';
 const all=(cof?[cof]:names).flatMap(c=>fcalItems(c,FCAL.rows,lo,hi)).filter(x=>!kf||x.k===kf).sort((p,q)=>p.date.localeCompare(q.date)||AZ(p.co,q.co));
 const over=all.filter(x=>!x.done&&x.track&&x.date<a),soon=all.filter(x=>!x.done&&x.date>=a&&x.date<=addD(a,7)),inM=all.filter(x=>x.date>=m0&&x.date<=m1);
 const day=Q.fcd&&Q.fcd>=gS&&Q.fcd<=gE?Q.fcd:'',list=day?all.filter(x=>x.date===day):inM;
 const mName=d0.toLocaleString('en-GB',{month:'long'})+' '+mo.slice(0,4);
 const cells=[];for(let d=gS;d<=gE;d=addD(d,1)){const its=all.filter(x=>x.date===d),bad=its.some(x=>fcSt(x)[0]==='r');
  cells.push(`<button type="button" class="fcd${d.slice(0,7)!==mo?' out':''}${d===a?' td':''}${d===day?' sel':''}" data-a="firmcalday" data-d="${d}" aria-label="${esc(fmD(d))}: ${its.length} deadline${its.length===1?'':'s'}"><span class="fcn">${+d.slice(8)}</span>${its.slice(0,3).map(x=>`<span class="fce ${fcSt(x)[0]}">${esc(fcShort(x.co))} · ${esc(fcTitle(x))}</span>`).join('')}${its.length>3?`<span class="fcm">+${its.length-3} more</span>`:''}${its.length?`<span class="fcc${bad?' r':''}">${its.length}</span>`:''}</button>`)}
 const cols=[{h:'Due',cl:()=>'nw',v:x=>x.date,x:x=>esc(fmD(x.date))},{h:'Client',v:x=>x.co,x:x=>`<b>${esc(x.co)}</b>`},{h:'Deadline',v:x=>x.title,x:x=>`${esc(x.title)}<br><small class="mute">${esc(fcK(x.k)[1])}</small>`},
  {h:'Status',v:x=>fcSt(x)[1],x:x=>{const [c,t]=fcSt(x);return `<span class="pill ${c}">${esc(t)}</span>`}},{h:'',v:()=>'',x:x=>`<button type="button" class="btn s" data-a="firmcalopen" data-c="${esc(x.co)}" data-v="${fcK(x.k)[2]}">Open</button>`}];
 return head('Deadlines Calendar','')+`<style>
.fcbar{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:14px}.fcbar .mn{font-size:20px;font-weight:700;min-width:170px;text-align:center}.fcbar .f{margin:0;min-width:180px}
.fcg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.fcw{font-size:12px;font-weight:600;color:var(--mute,#6b7078);padding:2px 6px}
.fcd{position:relative;min-height:96px;text-align:left;display:flex;flex-direction:column;gap:3px;padding:6px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:inherit;font:inherit;cursor:pointer;overflow:hidden}
.fcd:hover{border-color:#8B5CF6}.fcd.out{opacity:.45}.fcd.td{box-shadow:inset 0 0 0 2px #8B5CF6}.fcd.sel{background:rgba(139,92,246,.12);border-color:#7C3AED}
.fcn{font-weight:700;font-size:13px}.fce{display:block;font-size:11.5px;line-height:1.3;padding:2px 6px;border-radius:6px;background:var(--soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fce.r{background:rgba(239,68,68,.16);color:#b91c1c}.fce.w{background:rgba(245,158,11,.18);color:#92400e}.fce.g{background:rgba(34,197,94,.15);color:#15803d;text-decoration:line-through}
.fcm{font-size:11px;color:var(--mute,#6b7078)}.fcc{display:none;position:absolute;right:6px;top:6px;min-width:20px;height:20px;border-radius:10px;background:#7C3AED;color:#fff;font-size:11px;font-weight:700;align-items:center;justify-content:center;padding:0 5px}.fcc.r{background:#ef4444}
@media (prefers-color-scheme:dark){.fce.r{color:#fca5a5}.fce.w{color:#fcd34d}.fce.g{color:#86efac}}
@media (max-width:700px){.fcd{min-height:52px}.fce,.fcm{display:none}.fcc{display:flex}.fcbar .f{min-width:0;flex:1}}
</style>
 <div class="kp"><div class="card"><small>Overdue</small><strong class="${over.length?'r':''}">${over.length}</strong><small class="mute">not marked done</small></div><div class="card"><small>Due in the next 7 days</small><strong>${soon.length}</strong></div><div class="card"><small>${esc(mName)}</small><strong>${inM.length}</strong><small class="mute">deadlines this month</small></div><div class="card"><small>Clients</small><strong>${cof?1:names.length}</strong></div></div>
 <div class="card fcbar"><button type="button" class="btn s" data-a="firmcalmon" data-d="-1" aria-label="Previous month">‹</button><span class="mn">${esc(mName)}</span><button type="button" class="btn s" data-a="firmcalmon" data-d="1" aria-label="Next month">›</button><button type="button" class="btn s" data-a="firmcalmon" data-d="0">This month</button>
  <label class="f"><span>Client</span><select data-a="firmcalco"><option value="">All clients (${names.length})</option>${names.map(c=>`<option ${c===cof?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
  <label class="f"><span>Show</span><select data-a="firmcalk"><option value="">All deadlines</option>${FCK.map(k=>`<option value="${k[0]}" ${k[0]===kf?'selected':''}>${esc(k[1])}</option>`).join('')}</select></label>
  <button type="button" class="btn s" data-a="firmcalrel">↻ Refresh</button></div>
 ${over.length?`<div class="card" style="border-left:4px solid #ef4444;margin-bottom:14px"><h3 style="margin-top:0">Overdue (${over.length})</h3>${tbl(cols,over,{})}</div>`:''}
 <div class="card" style="margin-bottom:14px"><div class="fcg">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(w=>`<div class="fcw">${w}</div>`).join('')}${cells.join('')}</div></div>
 <div class="card"><h3 style="margin-top:0">${day?'Deadlines on '+esc(fmD(day))+` <button type="button" class="lk" data-a="firmcalday" data-d="${day}">Show the whole month</button>`:'Deadlines in '+esc(mName)}</h3>${tbl(cols,list,{empty:day?'Nothing due on this day.':'Nothing due this month.'})}</div>
 <p class="note">Worked out from each client’s staff, SST registration, e-Invoice check, financial year end and Important Dates. EPF / SOCSO / PCB show <b>Done</b> when the statutory payment is recorded, SST-02 when it is marked filed, CP204 and Form C when marked done in the tax calendar, and Important Dates when marked done. Consolidated e-Invoice and Form E / EA show <b>Past</b> after the date, because the portal can’t tell whether they were filed outside it.</p>`};
Object.assign(HELP,{fcal:['Every client’s deadlines in one calendar.',['Use ‹ and › to move between months, or pick one client or one kind of deadline.','Press a day to list what is due that day.','Red = overdue, amber = due within 7 days, green = done.','Press <b>Open</b> to go straight to that client’s page for the deadline.']]});
"""
# put the calendar code right after the firm page code (before the firm's own company helper)
rep("// The firm's own books: a company named after the firm, always Supreme VIP, opened by the firm's owner.", JS.strip('\n') + "\n// The firm's own books: a company named after the firm, always Supreme VIP, opened by the firm's owner.")

# actions
rep("""document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a^="firm"]');if(!b||b.tagName==='SELECT')return;const a=b.dataset.a,f=myFirm();""",
    """document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a^="firm"]');if(!b||b.tagName==='SELECT')return;const a=b.dataset.a,f=myFirm();
 if(a==='firmcalmon'){const d=+b.dataset.d;Q.fcm=d?monStart((Q.fcm||today().slice(0,7))+'-01',d).slice(0,7):today().slice(0,7);Q.fcd='';render();return}
 if(a==='firmcalday'){Q.fcd=Q.fcd===b.dataset.d?'':b.dataset.d;if(Q.fcd&&Q.fcd.slice(0,7)!==(Q.fcm||today().slice(0,7)))Q.fcm=Q.fcd.slice(0,7);render();return}
 if(a==='firmcalrel'){FCAL=null;render();return}
 if(a==='firmcalopen'){if(!fStaff(f))return toast('Only the firm’s own staff can open its clients');const c=b.dataset.c,sel=$('#co');if(sel&&cos().includes(c)){if(![...sel.options].some(o=>o.value===c))sel.add(new Option(c,c));location.hash='#'+(b.dataset.v||'dashboard');sel.value=c;sel.dispatchEvent(new Event('change'))}else toast('Refresh the page to open this client');return}""")
rep(" if(t.dataset.a==='firmsel'){FIRMSEL=t.value;render()}", " if(t.dataset.a==='firmsel'){FIRMSEL=t.value;render()}\n if(t.dataset.a==='firmcalco'){Q.fcco=t.value;Q.fcd='';render()}\n if(t.dataset.a==='firmcalk'){Q.fck=t.value;render()}")

open(p, 'w', encoding='utf-8').write(s)
print('ok', p)
