"""Adds the Audit Pack (Reports → Audit Pack) to a copy of index.html.
   python3 tools/add_auditpack.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, 1)

rep("['bank','Bank Statement Match'],", "['bank','Bank Statement Match'],['auditpack','Audit Pack'],")
rep("['rpt','📊','Reports',['pl','bs','bank',", "['rpt','📊','Reports',['auditpack','pl','bs','bank',")

collect = open('/tmp/apcollect.js', encoding='utf-8').read()
view = r'''
const AP_LIST=['Trial Balance','Profit and Loss','Balance Sheet','Cash Book — Bank','Cash Book — Cash in Hand','Sales Ledger','Customer Receipts','Credit and Debit Notes','Purchases Ledger','Supplier Payments','Expenses Journal','Customer Aging','Supplier Aging','Payroll Register','Statutory Payments (EPF, SOCSO, EIS, PCB)','Staff Claims','Director Loans','Petty Cash Transfers','Customer List','Supplier List','Staff List','Chart of Accounts','Audit Trail — Changes Log','Source Documents Index'];
let AP_LOG=null,AP_BUSY=false,AP_LAST=null;
async function apLoadLog(){try{const {data}=await sb.from('gl_exports').select('at,by_email,kind,period_from,period_to,files,sha256').eq('co',co).order('at',{ascending:false}).limit(10);AP_LOG={co,rows:data||[]}}catch(e){AP_LOG={co,rows:[]}}if(view==='auditpack')render()}
function apFY(){const f=String(sets().fye||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(f))return [];const md=f.slice(5),y=+today().slice(0,4),out=[];
 for(let k=0;k<4&&out.length<3;k++){const end=(y-k)+'-'+md;if(end>today())continue;out.push([addD(String(y-k-1)+'-'+md,1),end])}return out}
V.auditpack=()=>{if(!AP_LOG||AP_LOG.co!==co){AP_LOG={co,rows:null};apLoadLog()}
 const fy=apFY(),y=+today().slice(0,4),qb=(f,t,l)=>`<button class="btn s${from===f&&to===t?' p':''}" data-a="apper" data-f="${f}" data-t="${t}">${l}</button>`;
 const lock=onTrial()?`<div class="card" style="border-left:4px solid var(--warn)">🔒 The audit pack unlocks when you subscribe. During the free trial you can use every report inside the portal.</div>`:'';
 const log=AP_LOG.rows;
 return head('Audit Pack','',false)+`<p class="mute" style="margin-top:-6px">Everything your auditor or tax agent asks for, in one download.</p>`+lock
 +`<div class="card" style="margin-bottom:12px"><b>1 · Choose the period</b><p class="mute" style="margin:4px 0 8px">Now: <b>${fmD(from)} to ${fmD(to)}</b> — change it with From / To at the top, or tap:</p><div class="acts" style="flex-wrap:wrap;gap:6px">${fy.map(([f,t])=>qb(f,t,'Financial year ending '+fmD(t))).join('')}${qb(y+'-01-01',y+'-12-31','Year '+y)}${qb((y-1)+'-01-01',(y-1)+'-12-31','Year '+(y-1))}</div>${fy.length?'':'<p class="note">Tip: set the financial year end in Company Setup to get one-tap financial-year buttons.</p>'}</div>`
 +`<div class="card" style="margin-bottom:12px"><b>2 · What you get</b> <span class="mute">— each report as a <b>PDF</b> and an <b>Excel</b> file</span>
 <ol style="columns:2;column-gap:28px;margin:8px 0 6px;padding-left:20px;font-size:14px">${AP_LIST.map(x=>`<li>${esc(x)}</li>`).join('')}</ol>
 <p class="note" style="margin:6px 0 0">Plus: one Excel workbook with every report as a tab, the supporting documents (receipts and bills uploaded to the portal), a README, and a fingerprint list (SHA-256) that proves no file was changed after download.</p>
 <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="apdocs" checked style="width:18px;height:18px;min-height:0;flex:none"> Include supporting documents (larger download)</label></div>`
 +`<div class="card" style="margin-bottom:12px"><b>3 · Download</b><div class="acts" style="margin-top:8px"><button class="btn p" data-a="apgo" ${onTrial()?'disabled':''} style="min-width:260px">⬇ Generate audit pack (PDF + Excel)</button></div><p id="approg" class="mute" style="margin:8px 0 0">${AP_LAST&&AP_LAST.co===co?esc(AP_LAST.msg):''}</p>${AP_LAST&&AP_LAST.co===co?`<details open style="margin-top:10px"><summary style="cursor:pointer"><b>View the files</b> <span class="mute">— tap a report to open it</span></summary><div class="tw" style="margin-top:8px"><table><thead><tr><th>Report</th><th>PDF</th><th>Excel</th></tr></thead><tbody>${AP_LAST.list.map(r=>`<tr><td>${esc(r.t)}</td><td>${r.p>=0?`<button class="btn s" data-a="apview" data-i="${r.p}">👁 View</button>`:''}</td><td>${r.x>=0?`<button class="btn s" data-a="apview" data-i="${r.x}">⬇ Excel</button>`:''}</td></tr>`).join('')}</tbody></table></div></details>`:''}</div>`
 +`<div class="card"><b>Download log</b> <span class="mute">— every audit pack is recorded and cannot be deleted</span>`+(log===null?'<p class="mute">Loading…</p>':log.length?tbl([{h:'When',v:r=>r.at,x:r=>esc(new Date(r.at).toLocaleString('en-GB',{hour12:false}))},{h:'By',v:r=>r.by_email},{h:'Period',v:r=>r.period_from,x:r=>fmD(r.period_from)+' – '+fmD(r.period_to)},{h:'Files',v:r=>r.files,n:1},{h:'Fingerprint',v:r=>r.sha256,x:r=>`<small class="mute" style="font-family:monospace">${esc(String(r.sha256||'').slice(0,16))}…</small>`}],log):'<p class="mute">No audit pack downloaded yet.</p>')+`</div>`};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^ap(go|per|view)$/.test(b.dataset.a))return;
 if(b.dataset.a==='apview'){const f=AP_LAST&&AP_LAST.files[+b.dataset.i];if(!f)return;const isPdf=/\.pdf$/.test(f.name);const bl=new Blob([f.data],{type:isPdf?'application/pdf':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});if(isPdf){const u=URL.createObjectURL(bl);const w=window.open(u,'_blank');if(!w)location.href=u;setTimeout(()=>URL.revokeObjectURL(u),600000)}else saveFile(f.name.split('/').pop(),bl);return}
 if(b.dataset.a==='apper'){from=b.dataset.f;to=b.dataset.t;$('#from').value=from;$('#to').value=to;try{$('#from').dispatchEvent(new Event('change'))}catch(_){}return render()}
 if(onTrial())return toast(TRIAL_NODL);if(SUSP)return toast('Your account is paused — downloads are turned off until it is settled');
 if(AP_BUSY)return;if(!window.APB||!window.jspdf||!window.jspdf.jsPDF)return toast('Still loading the PDF tools — try again in a moment');
 const pr=$('#approg'),say=t=>{if(pr)pr.textContent=t};AP_BUSY=true;b.disabled=true;
 try{say('Collecting the figures…');await new Promise(r=>setTimeout(r,30));
  const withDocs=!!($('#apdocs')||{}).checked;
  const pack=await apCollect({from,to,withDocs,onDoc:async(n,t)=>say('Adding supporting documents '+n+' / '+t+'…')});
  const res=await APB.build(pack,{jsPDF:window.jspdf.jsPDF,logo:LOGO},async(m,i,n)=>{say(m+' ('+(i+1)+' of '+n+')');await new Promise(r=>setTimeout(r,0))});
  const nrec=pack.reports.reduce((t,r)=>t+r.rows.length,0);
  {const list=[];res.files.forEach((f,i)=>{const m=/^(PDF|Excel)\/(\d\d) (.*)\.(pdf|xlsx)$/.exec(f.name);if(!m)return;let r=list.find(x=>x.n===m[2]);if(!r){r={n:m[2],t:m[3],p:-1,x:-1};list.push(r)}if(m[1]==='PDF')r.p=i;else r.x=i});list.sort((a,b)=>a.n.localeCompare(b.n));AP_LAST={co,files:res.files,list,msg:''}}
  try{await sb.from('gl_exports').insert({co,kind:'audit_pack',period_from:from,period_to:to,records:nrec,files:res.files.length,sha256:res.manHash})}catch(_){}
  /*PREVIEW_HOOK*/
  await saveFile(fn(co)+' Audit pack '+from+' to '+to+'.zip',new Blob([res.zip],{type:'application/zip'}));
  AP_LAST.msg='Done ✓ '+res.files.length+' files · '+(res.zip.length/1048576).toFixed(1)+' MB · fingerprint '+res.manHash.slice(0,16)+'… · Pack '+pack.id;AP_LOG=null;render()}
 catch(err){say('Could not finish: '+(err&&err.message||err));toast('Audit pack failed: '+(err&&err.message||err))}
 finally{AP_BUSY=false;const bb=document.querySelector('[data-a="apgo"]');if(bb)bb.disabled=false}});
'''
rep("const NAVG=[", collect + "\n" + view.strip() + "\nconst NAVG=[")
rep('<script defer src="jspdf.umd.min.js"></script>', '<script src="auditpack.js?v=2"></script>\n<script defer src="jspdf.umd.min.js"></script>')

if preview:
    # Preview copy: a banner, and with ?nodl=1 the pack data is handed to a hidden box instead of being downloaded.
    s = s.replace("/*PREVIEW_HOOK*/", "if(/[?&]nodl=1/.test(location.search)){const o=document.getElementById('__ap_out')||Object.assign(document.createElement('textarea'),{id:'__ap_out',hidden:true});document.body.appendChild(o);o.value=JSON.stringify(Object.assign({},pack,{docs:pack.docs.map(d=>({name:d.name,size:d.data.length}))}));o.dataset.state='done';o.dataset.hash=res.manHash;o.dataset.files=res.files.length;AP_LAST.msg='Preview ready ✓ '+res.files.length+' files (download skipped in preview mode)';AP_LOG=null;render();return}")
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — Audit Pack (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
else:
    s = s.replace("/*PREVIEW_HOOK*/", "")
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst, len(s))
