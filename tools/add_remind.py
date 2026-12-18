"""Payment reminders by email.
- Sales → Payment Reminders: every customer with unpaid invoices, the reminder step each invoice has reached
  (default: 3 days before the due date, on the due date, 7, 14 and 30 days overdue) and whether it was already sent.
- "Send email" opens the email ready to send (to the customer's email, subject and text filled in, with the list of
  unpaid invoices and the total) and marks those invoices as reminded for that step. "Send all due today" goes customer by customer.
- The steps and the wording are set on the page. The dashboard says how many customers need a reminder today.
   python3 tools/add_remind.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

rep("['sell','🧾','Sales',['quotes','dos','sales','cnotes','dnotes','comm','customers']]", "['sell','🧾','Sales',['quotes','dos','sales','cnotes','dnotes','remind','comm','customers']]")
m = re.search(r"const VIEWS=\[\['dashboard','Dashboard'\],", s); assert m
s = s[:m.end()] + "['remind','Payment Reminders']," + s[m.end():]
rep("einvAlerts().forEach(x=>out.push(x));", "einvAlerts().forEach(x=>out.push(x));\n remAlerts().forEach(x=>out.push(x));")

code = r"""
/* ---------- Payment reminders by email ---------- */
const REMDEF={on:true,steps:[-3,0,7,14,30],subj:'Payment reminder — {company}',
 body:'Dear {customer},\n\nThis is a friendly reminder that the following invoice(s) from {company} are {status}:\n\n{invoices}\n\nTotal outstanding: {total}\n\nIf you have already paid, please ignore this email or send us the payment slip. Thank you.\n\nRegards,\n{company}'};
const REMS=()=>Object.assign({},REMDEF,sets().rem||{});
const remLabel=d=>d<0?`${-d} day${d===-1?'':'s'} before due`:d===0?'On the due date':`${d} day${d===1?'':'s'} overdue`;
// unpaid invoices of each customer with the reminder step each has reached today
function remRows(a){a=a||today();const S=REMS(),steps=(S.steps||[]).map(Number).filter(x=>!isNaN(x)).sort((x,y)=>x-y),by={};
 L('sale').filter(s=>!s.ob&&!s.cancelled&&s.date<=a).forEach(s=>{const c=sc(s);if(c.bal<=0.01)return;const od=diff(c.due,a);
  const st=steps.filter(d=>od>=d).pop();const sent=(s.remSent||[]).map(Number),need=st!==undefined&&!sent.includes(st);
  const k=s.cust||'(no name)',r=by[k]||(by[k]={cust:k,email:(L('cust').find(x=>x.name===s.cust)||{}).email||'',inv:[],tot:0,need:false});
  r.inv.push({s,c,od,st,need,last:s.remLast||''});r.tot=r2(r.tot+c.bal);if(need)r.need=true});
 return Object.values(by).sort((p,q)=>(q.need-p.need)||(q.tot-p.tot))}
function remText(r){const S=REMS(),over=r.inv.some(x=>x.od>0);
 const lines=r.inv.map(x=>`• ${x.s.no} dated ${fmD(x.s.date)}, due ${fmD(x.c.due)}: ${x.s.fc&&x.c.fbal!=null?x.s.fc+' '+fm(x.c.fbal):'RM '+fm(x.c.bal)}${x.od>0?` (${x.od} days overdue)`:''}`).join('\n');
 const f=t=>String(t||'').replace(/\{customer\}/g,r.cust).replace(/\{company\}/g,co).replace(/\{invoices\}/g,lines).replace(/\{total\}/g,'RM '+fm(r.tot)).replace(/\{status\}/g,over?'overdue':'due soon');
 return {subj:f(S.subj),body:f(S.body)}}
const remAlerts=()=>{if(!REMS().on||locked('remind'))return [];const n=remRows().filter(r=>r.need).length;return n?[['w',`${n} customer${n===1?' needs':'s need'} a payment reminder today — open Payment Reminders and press Send email`,'remind','']]:[]};
async function remMark(r){const a=today();for(const x of r.inv.filter(y=>y.need)){const s=byId(x.s.id);if(!s)continue;try{await put(Object.assign({},s,{remSent:[...new Set([...(s.remSent||[]).map(Number),x.st])],remLast:a}),{quiet:true})}catch(e){}}}
function remOpen(r){const t=remText(r);location.href='mailto:'+encodeURIComponent(r.email).replace(/%40/g,'@')+'?subject='+encodeURIComponent(t.subj)+'&body='+encodeURIComponent(t.body)}
V.remind=()=>{const S=REMS(),rows=remRows(),q=(Q[view]||'').toLowerCase(),sel=q?rows.filter(r=>r.cust.toLowerCase().includes(q)):rows,due=sel.filter(r=>r.need);
 const card=r=>`<div class="card" style="margin-bottom:10px"><div class="rowa" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><div><b>${esc(r.cust)}</b> · owes <b>${RM(r.tot)}</b> · ${r.email?esc(r.email):'<span class="r">no email — add it in Customers</span>'}</div><div class="acts">${r.need?'<span class="pill w">Reminder due</span>':'<span class="pill g">Up to date</span>'}<button class="btn s ${r.need?'p':''}" data-a="remsend" data-c="${esc(r.cust)}" ${r.email?'':'disabled'}>Send email</button><button class="btn s" data-a="remcopy" data-c="${esc(r.cust)}">Copy text</button></div></div>
  <div class="scroll"><table style="margin-top:8px"><thead><tr><th>Invoice</th><th>Due</th><th class="num">Balance</th><th>Step reached</th><th>Last reminded</th></tr></thead><tbody>${r.inv.map(x=>`<tr><td>${go('sales',x.s.no)}</td><td class="nw">${fmD(x.c.due)}${x.od>0?` <span class="r">(${x.od}d overdue)</span>`:''}</td><td class="num">${x.s.fc&&x.c.fbal!=null?esc(x.s.fc)+' '+fm(x.c.fbal):fm(x.c.bal)}</td><td>${x.st===undefined?'<span class="mute">not yet</span>':esc(remLabel(x.st))+(x.need?' <b class="w">· to send</b>':' ✓')}</td><td>${x.last?fmD(x.last):'—'}</td></tr>`).join('')}</tbody></table></div></div>`;
 const set=`<details class="card" style="margin-bottom:12px"><summary><b>Reminder settings</b> <span class="mute">${S.on?'On':'Off'} · ${(S.steps||[]).map(remLabel).join(' · ')}</span></summary>
  <label class="rowa" style="gap:6px;align-items:center;margin:8px 0"><input type="checkbox" id="remon" ${S.on?'checked':''}> Remind me on the dashboard when a reminder is due</label>
  <label class="f"><span>Send at (days from the due date; minus = before)</span><input id="remst" value="${esc((S.steps||[]).join(', '))}"></label>
  <label class="f"><span>Subject</span><input id="remsj" value="${esc(S.subj)}"></label>
  <label class="f full"><span>Email text — {customer} {company} {invoices} {total} {status} are filled in</span><textarea id="rembd" rows="9" style="width:100%">${esc(S.body)}</textarea></label>
  <div style="margin-top:8px"><button class="btn p" id="remsave">Save settings</button> <button class="btn" id="remreset">Back to default</button></div></details>`;
 return head('Payment reminders',due.length?`<button class="btn p" data-a="remall">Send all due today (${due.length})</button>`:'',false)+
  `<p class="mute" style="margin-top:-8px">Unpaid invoices by customer as at ${fmD(today())}. <b>Send email</b> opens the reminder in your email, ready to send, and marks it as reminded.</p>`+set+
  (sel.length?sel.map(card).join(''):'<div class="tw"><div class="empty">No unpaid invoices — nothing to remind.</div></div>')};
let REMQ=[];
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a],#remsave,#remreset');if(!b)return;
 if(b.id==='remsave'||b.id==='remreset'){const rem=b.id==='remreset'?Object.assign({},REMDEF):{on:$('#remon').checked,steps:[...new Set($('#remst').value.split(/[,\s]+/).map(x=>x.trim()).filter(x=>x!==''&&!isNaN(+x)).map(Number))].sort((x,y)=>x-y),subj:$('#remsj').value,body:$('#rembd').value};
  try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),rem}))}catch(err){return}toast('Reminder settings saved');render();return}
 const a=b.dataset.a;if(!['remsend','remcopy','remall','remnext'].includes(a))return;
 if(a==='remcopy'){const r=remRows().find(x=>x.cust===b.dataset.c);if(!r)return;const t=remText(r);try{await navigator.clipboard.writeText(t.subj+'\n\n'+t.body);toast('Reminder text copied')}catch(x){toast('Could not copy')}return}
 if(a==='remsend'){const r=remRows().find(x=>x.cust===b.dataset.c);if(!r||!r.email)return;remOpen(r);await remMark(r);toast('Email opened for '+r.cust+' — press Send in your email');render();return}
 if(a==='remall'){REMQ=remRows().filter(r=>r.need&&r.email).map(r=>r.cust);const miss=remRows().filter(r=>r.need&&!r.email).length;if(!REMQ.length)return toast('No customer with an email needs a reminder');a2()}
 if(a==='remnext')a2();
 async function a2(){const c=REMQ.shift(),r=c&&remRows().find(x=>x.cust===c);if(!r)return render();remOpen(r);await remMark(r);
  toast(REMQ.length?`Email opened for ${r.cust}. ${REMQ.length} more — press Next customer`:`Email opened for ${r.cust} — last one`);render();
  if(REMQ.length)setTimeout(()=>{const h=$('.hd .acts')||$('#main');if(h&&!$('#remnextb')){const x=document.createElement('button');x.className='btn p';x.id='remnextb';x.dataset.a='remnext';x.textContent=`Next customer (${REMQ.length} left)`;h.prepend(x)}},50)}});
Object.assign(HELP,{remind:['Remind customers to pay, by email.',['Each customer with unpaid invoices is listed, with the reminder step each invoice has reached.','Press <b>Send email</b>: your email opens with the customer’s address, the subject and the list of unpaid invoices filled in. Press Send there.','<b>Send all due today</b> goes through every customer who needs a reminder, one after the other.','Open <b>Reminder settings</b> to choose when reminders go (days before / after the due date) and change the wording.','Add the customer’s email in Customers if it is missing.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — payment reminders by email (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
