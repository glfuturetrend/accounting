"""One-click payment reminders (no automatic sending).
- Sales → Payment Reminders: every customer with unpaid invoices, overdue first, with the amount owed, how long overdue
  and when they were last reminded. "Remind" opens the reminder ready to send by WhatsApp or email (the same message
  as Customer Aging → Remind), and remembers the date.
- "Remind all overdue" goes through the overdue customers one after the other.
- Unpaid invoices in Sales Invoices get a "Remind" button too.
   python3 tools/add_remind.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

rep("['sell','🧾','Sales',['quotes','dos','sales','cnotes','dnotes','comm','customers']]", "['sell','🧾','Sales',['quotes','dos','sales','remind','cnotes','dnotes','comm','customers']]")
m = re.search(r"const VIEWS=\[\['dashboard','Dashboard'\],", s); assert m
s = s[:m.end()] + "['remind','Payment Reminders']," + s[m.end():]
# remember when a customer was reminded (the existing reminder box)
rep("else if(a==='arrem')remindBox(b.dataset.n);", "else if(a==='arrem'){remLog(b.dataset.n);remindBox(b.dataset.n)}")

code = r"""
/* ---------- One-click payment reminders ---------- */
const REMLOG=()=>sets().remlog||{};
async function remLog(n){const lg=Object.assign({},REMLOG(),{[n]:today()});try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),remlog:lg}),{quiet:true})}catch(e){}}
let REMQ=[];
V.remind=()=>{const rows=aging('ar',today()).map(r=>({...r,od:Math.max(0,...r.docs.map(d=>d.od)),over:r2(sum(r.docs.filter(d=>d.od>0),d=>d.c.bal)),c:L('cust').find(x=>x.name===r.name)||{}})).sort((p,q)=>(q.over>0)-(p.over>0)||q.od-p.od||q.tot-p.tot);
 const q=(Q[view]||'').toLowerCase(),sel=q?rows.filter(r=>r.name.toLowerCase().includes(q)):rows,ov=rows.filter(r=>r.over>0),lg=REMLOG();
 const card=r=>`<div class="card remc ${r.over>0?'od':''}"><div class="remh"><div><b>${esc(r.name)}</b><div class="mute" style="font-size:13px">${r.docs.length} unpaid invoice${r.docs.length===1?'':'s'}${r.over>0?` · <span class="r">${r.od} days overdue</span>`:' · not yet due'}${lg[r.name]?` · last reminded ${fmD(lg[r.name])}`:''}</div><div class="mute" style="font-size:12px">${[r.c.phone?'📱 '+esc(r.c.phone):'',r.c.email?'✉️ '+esc(r.c.email):''].filter(Boolean).join(' · ')||'<span class="w">no phone or email — add it in Customers</span>'}</div></div>
  <div class="remamt"><small>Owes</small><strong>${RM(r.tot)}</strong>${r.over>0?`<em class="r">overdue ${RM(r.over)}</em>`:''}</div>
  <div class="acts"><button class="btn p" data-a="arrem" data-n="${esc(r.name)}">⚡ Remind</button><button class="btn s" data-a="stmt" data-k="ar" data-n="${esc(r.name)}">Statement PDF</button></div></div></div>`;
 return head('Payment reminders',ov.length?`<button class="btn p" data-a="remall">⚡ Remind all overdue (${ov.length})</button>`:'',false)+
  `<p class="mute" style="margin-top:-8px">One tap per customer: the reminder opens with every unpaid invoice and the total, ready to send by WhatsApp or email. Nothing is sent automatically.</p>
  <div class="kp" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="card"><small>Customers who owe</small><strong>${rows.length}</strong></div><div class="card"><small>Overdue customers</small><strong class="${ov.length?'r':''}">${ov.length}</strong></div><div class="card"><small>Overdue amount</small><strong class="${ov.length?'r':''}">${RM(sum(ov,r=>r.over))}</strong></div></div>`+
  (sel.length?sel.map(card).join(''):'<div class="tw"><div class="empty">No unpaid invoices — nothing to remind.</div></div>')};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="remall"],[data-a="remnext"]');if(!b)return;e.preventDefault();e.stopPropagation();
 if(b.dataset.a==='remall')REMQ=aging('ar',today()).filter(r=>r.docs.some(d=>d.od>0)).sort((p,q)=>q.tot-p.tot).map(r=>r.name);
 const n=REMQ.shift();if(!n)return render();remLog(n);remindBox(n);
 if(REMQ.length)setTimeout(()=>{const mb=$('#mf .mb');if(mb&&!$('#remnextb')){const x=document.createElement('button');x.type='button';x.className='btn';x.id='remnextb';x.dataset.a='remnext';x.textContent=`Next customer (${REMQ.length} left) →`;mb.prepend(x)}},60)},true);
Object.assign(HELP,{remind:['Remind customers to pay — one tap each.',['Customers who owe you are listed, overdue ones first.','Press <b>⚡ Remind</b>: the reminder opens with the unpaid invoices and the total. Send it by WhatsApp or email.','<b>Remind all overdue</b> goes through every overdue customer one after the other — press <b>Next customer</b> after each.','Nothing is sent automatically. The page shows when each customer was last reminded.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
rep(".tbadge{display:inline-block;", ".remc{margin-bottom:10px}.remc.od{border-left:4px solid #e5484d}.remh{display:flex;gap:18px;align-items:center}.remh>div:first-child{flex:1 1 auto;min-width:0}.remh .acts{display:flex!important;gap:8px;flex:0 0 auto!important;width:auto!important;margin:0!important}.remh .acts .btn{width:auto!important;max-width:none!important;flex:0 0 auto!important;white-space:nowrap}.remamt{text-align:right}.remamt small{display:block;color:var(--mute,#777);font-size:12px}.remamt strong{font-size:18px}.remamt em{display:block;font-style:normal;font-size:12px}@media(max-width:700px){.remh{flex-wrap:wrap}.remamt{text-align:left}}\n.tbadge{display:inline-block;")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — one-click payment reminders (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
