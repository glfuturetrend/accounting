"""Adds the e-Invoice rules (Sales → e-Invoice Check, RM10,000 flags, monthly consolidated reminder) to a copy of index.html.
   python3 tools/add_einv.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    assert a in s, a[:90]
    s = s.replace(a, b, cnt)

rep("['cnotes','Credit Notes'],", "['cnotes','Credit Notes'],['einvck','e-Invoice Check'],")
rep("['sell','🧾','Sales',['quotes','dos','sales',", "['sell','🧾','Sales',['quotes','dos','sales','einvck',")

code = r'''
/* ---------- e-Invoice rules (LHDN). Kept in one place so a rule change is a one-line edit.
   Sources: hasil.gov.my e-Invoice timeline (updated 30 Aug 2026) and e-Invoice Guideline 4.8. ---------- */
const EINV_RULES={asOf:'30 August 2026 (e-Invoice Guideline 4.8)',exempt:3e6,single:10000,singleFrom:'2026-01-01',
 phases:[{n:1,over:100e6,start:'2024-08-01',relaxEnd:'2025-01-31',band:'above RM100 million'},
  {n:2,over:25e6,start:'2025-01-01',relaxEnd:'2025-06-30',band:'above RM25 million up to RM100 million'},
  {n:3,over:5e6,start:'2025-07-01',relaxEnd:'2025-12-31',band:'above RM5 million up to RM25 million'},
  {n:4,over:0,start:'2026-01-01',relaxEnd:'2027-12-31',band:'up to RM5 million'}],
 link:'https://www.hasil.gov.my/en/e-invoice/'};
function einvRule(st){const s=st||sets(),raw=String(s.einvTurn??'').trim();if(raw==='')return {k:'unknown'};
 const t=num(raw),grp=!!(s.einvGrpSh||s.einvGrpHold||s.einvGrpRel),a=today();
 if(t<EINV_RULES.exempt&&!grp)return {k:'exempt',t,vol:!!s.einvVol,live:!!s.einvVol,strict:false};
 const ph=EINV_RULES.phases.find(p=>t>p.over)||EINV_RULES.phases[3];
 let start=ph.start;const bs=String(s.einvStart||'');if(bs>='2026-01-01')start=bs>'2026-07-01'?bs:'2026-07-01';
 const live=a>=start,relax=a<=ph.relaxEnd;return {k:'mandatory',t,grp,ph,start,live,relax,strict:live&&!relax}}
const einvDone=r=>{const x=einvSt(r);return x==='Valid'||x==='Submitted'};
const einvBigList=(f,t)=>L('sale').filter(r=>!r.ob&&!r.cancelled&&r.date>=EINV_RULES.singleFrom&&(!f||r.date>=f)&&(!t||r.date<=t)&&sc(r).tot>EINV_RULES.single&&!einvDone(r));
function einvMonth(off){const d=new Date(),y=d.getFullYear(),m=d.getMonth()+off,f=iso(new Date(y,m,1)),t=iso(new Date(y,m+1,0));return {f,t,lbl:MONN[new Date(y,m,1).getMonth()]+' '+new Date(y,m,1).getFullYear(),due:iso(new Date(y,m+1,7))}}
const einvConsList=mo=>L('sale').filter(r=>!r.ob&&!r.cancelled&&r.date>=mo.f&&r.date<=mo.t&&!einvDone(r));
function einvBig(r){const R0=einvRule();if(!R0.live||r.ob||r.cancelled||r.date<EINV_RULES.singleFrom||einvDone(r)||sc(r).tot<=EINV_RULES.single)return '';
 return `<br><span class="pill ${R0.strict?'r':'w'}" title="Above RM${fm(EINV_RULES.single)}: this sale needs its own e-Invoice${R0.strict?'':' once your penalty-free period ends on '+fmD(R0.ph.relaxEnd)}">over RM10k · own e-Invoice</span>`}
function einvAlerts(){const out=[],R0=einvRule();if(locked('einv'))return out;
 if(R0.k==='unknown'){if(canKey()&&!isClerk()&&L('sale').length)out.push(['w','e-Invoice: key in your annual turnover once to see whether e-Invoice applies to this company','einvck','']);return out}
 if(!R0.live)return out;
 const lm=einvMonth(-1),lst=einvConsList(lm),a=today();
 if(lst.length&&a<=addD(lm.due,3))out.push([a>lm.due?'r':'w',`Consolidated e-Invoice for ${lm.lbl}: ${lst.length} sale${lst.length>1?'s':''} (${RM(sum(lst,r=>sc(r).tot))}) without their own e-Invoice — submit by ${fmD(lm.due)}`,'einvck','']);
 if(R0.strict){const big=einvBigList(addD(a,-90),a);if(big.length)out.push(['r',`${big.length} sale${big.length>1?'s':''} above RM10,000 need${big.length>1?'':'s'} its own e-Invoice`,'einvck',''])}
 return out}
// Reminder at the top of every page for a company that needs e-Invoice (or hasn't checked yet).
function einvBanner(){if(locked('einv')||view==='einvck'||!co||!canKey())return '';const R0=einvRule(),a=today();
 if(ls.get('acc.einvHide.'+co,'')===a)return '';
 const card=(c,h,b,btn)=>`<div class="card" style="border-left:4px solid var(--${c});margin-bottom:12px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div style="flex:1 1 280px"><b>${h}</b><br><span class="mute">${b}</span></div><div class="rowa" style="gap:6px;flex-wrap:wrap"><button class="btn p" data-a="go" data-v="einvck" data-q="">${btn}</button><button class="btn s" data-a="einvhide">Hide for today</button></div></div>`;
 if(R0.k==='unknown'){if(isClerk()||!L('sale').length)return '';return card('warn','Does '+esc(co)+' need e-Invoice?','From 1 September 2026, companies with annual turnover of RM3 million or more must send e-Invoices to LHDN; smaller ones are exempt. Key in the turnover once to find out.','Check now')}
 if(R0.k!=='mandatory')return '';
 if(!R0.live){const d=Math.max(0,Math.round((Date.parse(R0.start)-Date.parse(a))/864e5));return card('acc','e-Invoice is compulsory for '+esc(co)+' from '+fmD(R0.start),`${d} day${d===1?'':'s'} left. Connect MyInvois and fill in the company TIN and customer details before then.`,'Get ready')}
 const ok=r=>r.date>=R0.start,mo=einvMonth(0),lm=einvMonth(-1),cur=einvConsList(mo).filter(ok),prev=einvConsList(lm).filter(ok),late=prev.length&&a>lm.due;
 let b='Every sale needs an e-Invoice: send each one to LHDN, or one consolidated e-Invoice within 7 days after the month ends.';
 if(prev.length)b=`${lm.lbl}: ${prev.length} sale${prev.length>1?'s':''} (${RM(sum(prev,r=>sc(r).tot))}) still without an e-Invoice — the consolidated e-Invoice ${late?'was':'is'} due ${fmD(lm.due)}.`+(cur.length?` ${mo.lbl} so far: ${cur.length} more.`:'');
 else if(cur.length)b=`${mo.lbl} so far: ${cur.length} sale${cur.length>1?'s':''} (${RM(sum(cur,r=>sc(r).tot))}) without an e-Invoice — send each one, or one consolidated e-Invoice by ${fmD(mo.due)}.`;
 if(R0.relax)b+=` Penalty-free period until ${fmD(R0.ph.relaxEnd)}.`;
 return card(late?'bad':'acc','e-Invoice is compulsory for '+esc(co),b,'Open e-Invoice Check')}
V.einvck=()=>{const s=sets(),R0=einvRule(s),ro=!(canKey()&&!isClerk()),a=today(),dis=ro?'disabled':'';
 const fy=typeof apFY==='function'?apFY()[0]:null,est=fy?plCalc(fy[0],fy[1]).revT:plCalc(addD(a,-365),a).revT,estLbl=fy?'financial year ending '+fmD(fy[1]):'the last 12 months';
 const box=(c,h,b)=>`<div class="card" style="border-left:5px solid var(--${c});margin-bottom:12px"><h2 style="margin:0 0 6px;font-size:19px">${h}</h2>${b}</div>`;
 let res;
 if(R0.k==='unknown')res=box('warn','Not checked yet','<p class="mute" style="margin:0">Key in your annual turnover below and press <b>Check</b>.</p>');
 else if(R0.k==='exempt')res=box('good','✓ Exempt — e-Invoice is not compulsory for '+esc(co),`<p style="margin:0 0 6px">Annual turnover ${RM(R0.t)} is below RM3 million and none of the group conditions apply.</p><p class="mute" style="margin:0">You may still issue e-Invoices voluntarily, for example when a customer asks for one.${R0.vol?' <b>You have chosen to use e-Invoice voluntarily</b>, so the monthly reminders below are on.':''} Check again every year: if turnover reaches RM3 million, e-Invoice becomes compulsory.</p>`);
 else res=box(R0.strict?'bad':'acc',(R0.live?'e-Invoice is compulsory for ':'e-Invoice becomes compulsory for ')+esc(co)+(R0.live?' since ':' on ')+fmD(R0.start),
  `<p style="margin:0 0 6px">${R0.grp?'Turnover '+RM(R0.t)+' — but a group condition applies, so the RM3 million exemption is not available.':'Annual turnover '+RM(R0.t)+' — Phase '+R0.ph.n+' ('+R0.ph.band+').'}</p>`
  +(R0.relax?`<p style="margin:0"><b>Penalty-free (interim relaxation) period until ${fmD(R0.ph.relaxEnd)}.</b> Until then LHDN lets you issue one consolidated e-Invoice a month instead of one per sale, and does not prosecute as long as you follow the relaxed rules. Use this time to start issuing e-Invoices for bigger sales.</p>`
   :`<p style="margin:0"><b>The penalty-free period ended on ${fmD(R0.ph.relaxEnd)}.</b> Full rules apply now — see “What to do now”.</p>`));
 const ck=(k,l)=>`<label style="display:flex;gap:8px;align-items:flex-start;margin:4px 0"><input type="checkbox" name="${k}" ${s[k]?'checked':''} ${dis} style="width:18px;height:18px;min-height:0;flex:none;margin-top:2px"> <span>${l}</span></label>`;
 const form=`<div class="card" style="margin-bottom:12px"><b>Your details</b> <span class="mute">— LHDN decides by annual turnover and by your group</span>
 <form id="einvf" class="fg" style="margin-top:8px" onsubmit="return false">
 <label class="f"><span>Annual turnover / revenue (RM)</span><input name="einvTurn" type="number" step="any" value="${esc(s.einvTurn??'')}" placeholder="e.g. 2500000" ${dis}></label>
 <label class="f"><span>Business started on (only if 2026 or later)</span><input name="einvStart" type="date" value="${esc(s.einvStart||'')}" ${dis}></label>
 <div class="f full"><p class="note" style="margin:0">Use the revenue in your audited accounts (or tax return if not audited). This portal shows sales of <b>${RM(est)}</b> for ${estLbl} — a guide only.</p></div>
 <div class="f full"><span>The exemption is <b>not</b> available if any of these is true (tick all that apply):</span>
 ${ck('einvGrpSh','A company (not a person) owns shares in us and has turnover of RM3 million or more')}
 ${ck('einvGrpHold','We are a subsidiary of a holding company with turnover of RM3 million or more')}
 ${ck('einvGrpRel','We have a related company or joint venture with turnover of RM3 million or more (related = control, common control, or 20% or more of shares)')}</div>
 <div class="f full">${ck('einvVol','We use e-Invoice voluntarily even though we are exempt (turns on the reminders)')}</div>
 ${ro?'':'<div class="f full"><button class="btn p" data-a="einvcksave" type="button">Check</button></div>'}</form></div>`;
 // what to do now
 let todo='';
 if(R0.live){const lm=einvMonth(-1),tm=einvMonth(0),lst=einvConsList(lm),cur=einvConsList(tm),big=einvBigList(from,to),w72=L('sale').filter(r=>einvSt(r)==='Valid'&&r.einvAt&&Date.now()-Date.parse(r.einvAt)<72*3600e3);
  const li=(c,t)=>`<li style="margin:0 0 10px"><span class="pill ${c}">${c==='r'?'Action':c==='w'?'Soon':'OK'}</span> ${t}</li>`;
  todo=`<div class="card" style="margin-bottom:12px"><b>What to do now</b><ul style="list-style:none;padding:0;margin:10px 0 0">`
  +(lst.length?li(a>lm.due?'r':'w',`<b>Consolidated e-Invoice for ${lm.lbl}</b> — ${lst.length} sale${lst.length>1?'s':''} (${RM(sum(lst,r=>sc(r).tot))}) have no e-Invoice of their own. Submit one consolidated e-Invoice in MyInvois by <b>${fmD(lm.due)}</b>${a>lm.due?' (<b class="r">overdue</b>)':''}. <button class="btn s" data-a="einvcons" data-m="-1">⬇ List for MyInvois (CSV)</button>`):li('g',`Nothing left for the ${lm.lbl} consolidated e-Invoice.`))
  +(cur.length?li('w',`${tm.lbl} so far: ${cur.length} sale${cur.length>1?'s':''} (${RM(sum(cur,r=>sc(r).tot))}) to go into next month's consolidated e-Invoice (due ${fmD(tm.due)}) unless you issue them one by one. <button class="btn s" data-a="einvcons" data-m="0">⬇ List (CSV)</button>`):'')
  +(big.length?li(R0.strict?'r':'w',`<b>${big.length} sale${big.length>1?'s':''} above RM10,000</b> in ${fmD(from)} – ${fmD(to)} without their own e-Invoice. ${R0.strict?'Each one must have its own e-Invoice — it cannot go into the consolidated one.':'Required once your penalty-free period ends ('+fmD(R0.ph.relaxEnd)+'); best to issue them one by one now.'} ${big.slice(0,8).map(r=>`<button class="btn s" data-a="einvl" data-id="${esc(r.id)}">${esc(r.no)} · ${fm(sc(r).tot)}</button>`).join(' ')}${big.length>8?' …and '+(big.length-8)+' more (see Sales Invoices)':''}`):li('g','No sale above RM10,000 is missing its own e-Invoice in this period.'))
  +(w72.length?li('w',`${w72.length} e-Invoice${w72.length>1?'s':''} still inside the 72-hour window — you can cancel at LHDN if something is wrong: ${w72.map(r=>`<button class="btn s" data-a="einvl" data-id="${esc(r.id)}">${esc(r.no)} · until ${new Date(Date.parse(r.einvAt)+72*3600e3).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false})}</button>`).join(' ')}`):'')
  +`</ul></div>`}
 const rules=`<div class="card" style="margin-bottom:12px"><b>The rules at a glance</b> <span class="mute">(as at ${EINV_RULES.asOf})</span>
 <ul style="margin:8px 0 0;padding-left:20px;line-height:1.55">
 <li><b>Who:</b> compulsory in phases by annual turnover — above RM100m from 1 Aug 2024; above RM25m–RM100m from 1 Jan 2025; above RM5m–RM25m from 1 Jul 2025; up to RM5m from 1 Jan 2026. <b>Below RM3 million is exempt</b> (from 1 Sep 2026), unless a group condition applies.</li>
 <li><b>New businesses</b> starting in 2026 or later: from 1 Jul 2026 or the day you start, whichever is later.</li>
 <li><b>One sale, one e-Invoice above RM10,000:</b> from 1 Jan 2026 a single sale above RM10,000 cannot go into a consolidated e-Invoice (relaxed during your penalty-free period).</li>
 <li><b>Customer asks for an e-Invoice:</b> issue one for that sale (they need it to claim the expense).</li>
 <li><b>Everything else (e.g. walk-in customers):</b> one consolidated e-Invoice per month, within 7 days after the month ends.</li>
 <li><b>Mistakes:</b> cancel within 72 hours of LHDN validation; after that, issue a credit or debit note.</li>
 <li><b>Self-billed e-Invoice — you issue it on the seller's behalf</b> when you buy from a foreign supplier, pay commission to agents, dealers or distributors, pay dividends, or pay interest to a lender that is not a bank.</li>
 <li><b>Keep records 7 years.</b> MyInvois keeps e-Invoices for a limited time only — your Audit Pack keeps the e-Invoice UUIDs with every sale.</li></ul>
 <p class="note" style="margin:8px 0 0">Rules change often. Official source: <a href="${EINV_RULES.link}" target="_blank" rel="noopener">hasil.gov.my/e-invoice</a>. This page is guidance, not tax advice.</p></div>`;
 return head('e-Invoice Check','',false)+`<p class="mute" style="margin-top:-6px">Does LHDN e-Invoice apply to ${esc(co)}, from when, and what is due this month.</p>`+res+todo+form+rules};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^einv(cksave|cons|hide)$/.test(b.dataset.a))return;
 if(b.dataset.a==='einvhide'){ls.set('acc.einvHide.'+co,today());return render()}
 if(b.dataset.a==='einvcksave'){if(!canKey()||isClerk())return;const f=$('#einvf'),v=Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid())});
  v.einvTurn=f.elements.einvTurn.value.trim();v.einvStart=f.elements.einvStart.value;['einvGrpSh','einvGrpHold','einvGrpRel','einvVol'].forEach(k=>v[k]=!!f.elements[k].checked);
  if(v.einvTurn===''||num(v.einvTurn)<0)return toast('Key in the annual turnover first');await put(v);toast('Saved — e-Invoice check updated');return render()}
 const mo=einvMonth(+b.dataset.m),rows=einvConsList(mo);if(!rows.length)return toast('Nothing to list for '+mo.lbl);
 const csv='\uFEFF'+[['Invoice no.','Date','Customer','Subtotal (RM)','SST (RM)','Total (RM)'].join(','),...rows.map(r=>{const c=sc(r);return [r.no,fmD(r.date),r.cust,c.sub.toFixed(2),c.tax.toFixed(2),c.tot.toFixed(2)].map(csvCell).join(',')}),['TOTAL','','',sum(rows,r=>sc(r).sub).toFixed(2),sum(rows,r=>sc(r).tax).toFixed(2),sum(rows,r=>sc(r).tot).toFixed(2)].join(',')].join('\r\n');
 saveFile(fn(co)+' consolidated e-Invoice '+mo.lbl+'.csv',new Blob([csv],{type:'text/csv'}))});
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
# dashboard alerts
rep(" return prjAlerts().concat(out).filter(x=>!locked(x[2]))}", " einvAlerts().forEach(x=>out.push(x));\n return prjAlerts().concat(out).filter(x=>!locked(x[2]))}")
# reminder banner on every page (after the trial banner; not while view-only)
rep("(trialOver()?trialBanner():SUSP?susBanner():trialBanner())+(locked(view)", "(trialOver()?trialBanner():SUSP?susBanner():trialBanner()+einvBanner())+(locked(view)")
# sales list: flag big sales without their own e-Invoice
rep("${r.tdo?'<br><small class=\"mute\">from '+esc(r.tdo)+'</small>':''}`},{h:'Date',k:1,cl:()=>'nw',v:r=>r.date},{h:'Customer',k:1,v:r=>r.cust,x:r=>go('ar',r.cust)}",
    "${r.tdo?'<br><small class=\"mute\">from '+esc(r.tdo)+'</small>':''}${locked('einv')?'':einvBig(r)}`},{h:'Date',k:1,cl:()=>'nw',v:r=>r.date},{h:'Customer',k:1,v:r=>r.cust,x:r=>go('ar',r.cust)}")
# company setup: link to the check
rep('<div class="f full" style="margin-top:6px"><b>e-Invoice (MyInvois) details</b><p class="note" style="margin:2px 0 0">Needed to export e-Invoices. Registration no. above is used as the BRN.</p></div>',
    '<div class="f full" style="margin-top:6px"><b>e-Invoice (MyInvois) details</b><p class="note" style="margin:2px 0 0">Needed to export e-Invoices. Registration no. above is used as the BRN. ${go(\'einvck\',\'\',\'Does e-Invoice apply to this company? Check here →\')}</p></div>')

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — e-Invoice rules (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
