"""More than one bank account per company.
- Company → Bank Accounts: list the company's accounts (name, bank, account no., opening balance), see each balance,
  and record transfers between the company's own accounts.
- Receipts and payments (customer and supplier payments, expenses, salaries, statutory payments, director loans,
  petty cash top-ups) get an "Bank account" choice when the company has 2 or more accounts. Blank = the main (first) account.
- Balance sheet shows one Bank line per account. The total is unchanged: the main account is the total bank
  balance minus the other accounts, so the balance sheet still balances.
- Bank Statement Match asks which account the statement is for and only ticks entries of that account.
Companies with one account (or none listed) see no change.
   python3 tools/add_banks.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

BKF = "['bk','Bank account (not for cash)','bank'],"
# ---- the account choice on forms ----
rep("['method','Paid by','select',PMETH],['att'", "['method','Paid by','select',PMETH]," + BKF + "['att'")
rep("['method','Received / paid by','select',PMETH],['desc','Description'],['link','Document link','text']],d:()=>({date:today(),kind:LKIN",
    "['method','Received / paid by','select',PMETH]," + BKF + "['desc','Description'],['link','Document link','text']],d:()=>({date:today(),kind:LKIN")
rep("['method','Paid by','select',PMETH],['ref','Reference / receipt no.']]", "['method','Paid by','select',PMETH]," + BKF + "['ref','Reference / receipt no.']]")
rep("['kind','Type','select',['Top up from bank','Return to bank']],", "['kind','Type','select',['Top up from bank','Return to bank']],['bk','Bank account','bank'],")
rep("const val=v[k]??'';", "const val=v[k]??'';\n if(kind==='bank'||kind==='bankreq'){const A=BKAC();if(kind==='bank'&&A.length<2)return `<input type=\"hidden\" name=\"${k}\" value=\"${esc(val)}\">`;const cur=kind==='bank'?bkOf(val):val;return `<label class=\"f\"><span>${lab}</span><select name=\"${k}\">${kind==='bankreq'?'<option value=\"\">— choose —</option>':''}${A.map(x=>`<option value=\"${esc(x.id)}\" ${x.id===cur?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`}")
# transfer record
rep("if(t==='exp'){if(!v.amt)return need('amt'",
    "if(t==='btr'){if(!v.from)return need('from','Choose the account the money left');if(!v.to)return need('to','Choose the account the money went into');if(v.from===v.to)return need('to','Choose two different accounts');if(!(v.amt>0))return need('amt','Amount is required')}\n  if(t==='exp'){if(!v.amt)return need('amt'")
# receipts / supplier payments
rep("<label class=\"f\"><span>Reference</span><input name=\"pr\" placeholder=\"Bank ref", "${bkSel('pk','')}<label class=\"f\"><span>Reference</span><input name=\"pr\" placeholder=\"Bank ref")
rep("m:f.elements.pm.value,r:f.elements.pr.value.trim()}", "m:f.elements.pm.value,r:f.elements.pr.value.trim(),...(f.elements.pk&&f.elements.pk.value?{bk:f.elements.pk.value}:{})}")
rep("amt:fee,method:'Bank transfer',feeFor:rec.id}", "amt:fee,method:'Bank transfer',feeFor:rec.id,...(pay.bk?{bk:pay.bk}:{})}")
# salaries
rep("<label class=\"f full\"><span>Reference</span><input name=\"pr\" value=\"${esc(pr0.paidRef||'')}\"", "${bkSel('pk',pr0.paidBk||'')}<label class=\"f full\"><span>Reference</span><input name=\"pr\" value=\"${esc(pr0.paidRef||'')}\"")
rep("paidRef:f.elements.pr.value.trim()}", "paidRef:f.elements.pr.value.trim(),paidBk:(f.elements.pk||{}).value||''}")
rep("delete o.paidRef;await put(o)", "delete o.paidRef;delete o.paidBk;await put(o)")
# balance sheet
rep("return {cap:eqCap,share,cash,", "return {at:a,cap:eqCap,share,cash,")
rep("['  Bank',b.bank]", "...bkRows(b)")
# bank statement match
rep("function bankMatch(x){const amt=Math.abs(x.a),ds=x.desc.toUpperCase(),eq=v=>Math.abs(r2(num(v))-amt)<0.006;",
    "function bankMatch(x){const amt=Math.abs(x.a),ds=x.desc.toUpperCase(),eq=v=>Math.abs(r2(num(v))-amt)<0.006;\n {const tr=L('btr').find(t=>eq(t.amt)&&bkNear(t.date,x.d,3)&&(x.a>0?bkIn(t.to):bkIn(t.from)));if(tr)return {k:'done',txt:'Transfer between own accounts — '+bkName(bkOf(tr.from))+' → '+bkName(bkOf(tr.to))}}")
rep("if(!isCash(p.m)&&eq(p.a)&&bkNear(p.d,x.d,3))", "if(!isCash(p.m)&&bkIn(p.bk)&&eq(p.a)&&bkNear(p.d,x.d,3))")
rep("if(!isCash(q.m)&&eq(q.a)&&bkNear(q.d,x.d,3))", "if(!isCash(q.m)&&bkIn(q.bk)&&eq(q.a)&&bkNear(q.d,x.d,3))")
rep("if(!isCash(e.method)&&eq(e.amt)&&bkNear(e.date,x.d,3))", "if(!isCash(e.method)&&bkIn(e.bk)&&eq(e.amt)&&bkNear(e.date,x.d,3))")
rep("if(eq(nt)&&bkNear(y.paidDate||'',x.d,5))", "if(bkIn(y.paidBk)&&eq(nt)&&bkNear(y.paidDate||'',x.d,5))")
rep("else if(x.dataset&&x.dataset.bkmap)", "else if(x.id==='bkacc'){BANK.acc=x.value;render()}\n  else if(x.dataset&&x.dataset.bkmap)")
rep("+`<div class=\"card\" style=\"margin-bottom:12px\"><b>${esc(BANK.name)}</b>",
    "+`<div class=\"card\" style=\"margin-bottom:12px\">${multiBk()?`<label style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px\"><b>Which account is this statement for?</b> <select id=\"bkacc\">${BKAC().map(a=>`<option value=\"${esc(a.id)}\" ${a.id===bkOf(BANK.acc)?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>`:''}<b>${esc(BANK.name)}</b>")
rep("m:'Bank transfer',r:'Bank: '+x.desc.slice(0,60)}", "m:'Bank transfer',r:'Bank: '+x.desc.slice(0,60),...(multiBk()?{bk:bkOf(BANK.acc)}:{})}")
rep("method:'Bank transfer'})});", "method:'Bank transfer',bk:multiBk()?bkOf(BANK.acc):''})});")
# menu
rep("['opening','Opening Balance'],", "['opening','Opening Balance'],['banks','Bank Accounts'],")
rep("'dates','guides','opening','setup'", "'dates','guides','opening','banks','setup'")

code = r"""
/* ---------- Bank accounts: a company can have more than one ---------- */
// Accounts live in the company settings (banks: [{id,name,bank,no,open}]). The first is the main account.
// Each record that moves money through a bank can name its account (bk). Blank or unknown = the main account.
// The other accounts' balances are their opening balance plus their own entries; the main account is the
// total bank balance (as before) minus the others, so totals and the balance sheet never change.
const BKAC=()=>{const s=sets();return (Array.isArray(s.banks)?s.banks:[]).filter(x=>x&&x.id&&x.name)};
const multiBk=()=>BKAC().length>1;
const bkMain=()=>(BKAC()[0]||{}).id||'';
const bkOf=v=>BKAC().some(x=>x.id===v)?v:bkMain();
const bkName=id=>(BKAC().find(x=>x.id===id)||{}).name||'Main account';
const bkIn=v=>!multiBk()||bkOf(v)===bkOf(BANK.acc);
const bkSel=(nm,val)=>multiBk()?`<label class="f"><span>Bank account (not for cash)</span><select name="${nm}">${BKAC().map(x=>`<option value="${esc(x.id)}" ${x.id===bkOf(val)?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:'';
function bkMoves(a){const out=[],add=(d,amt,bk,src,ref)=>out.push({d,a:r2(amt),bk,src,ref:ref||''});
 L('sale').filter(s=>s.date<=a).forEach(s=>(s.pays||[]).forEach(p=>{if(p.d<=a&&!isCash(p.m))add(p.d,num(p.a),p.bk,'Received from '+(s.cust||''),s.no)}));
 L('pur').filter(p=>p.date<=a).forEach(p=>(p.pays||[]).forEach(q=>{if(q.d<=a&&!isCash(q.m))add(q.d,-num(q.a),q.bk,'Paid to '+(p.sup||''),p.no)}));
 L('exp').filter(e=>e.date<=a&&!isCash(e.method)).forEach(e=>add(e.date,-num(e.amt),e.bk,[e.cat,e.payee].filter(Boolean).join(' · '),e.no));
 L('loan').filter(l=>l.date<=a&&!isCash(l.method)&&(l.kind===LKIN||l.kind===LKOUT)).forEach(l=>add(l.date,(l.kind===LKIN?1:-1)*num(l.amt),l.bk,'Director loan — '+(l.lender||''),l.no));
 L('stat').filter(x=>x.date<=a&&String(x.month)<=a.slice(0,7)&&!isCash(x.method)).forEach(x=>add(x.date,-num(x.amt),x.bk,(x.agency||'Statutory')+' '+(x.month||''),x.ref));
 L('pay').filter(p=>salPaidBy(p,a)&&!isCash(p.paidMethod)).forEach(p=>{let n=0;try{n=cp(p).net}catch(e){}add(p.paidDate,-n,p.paidBk,'Salary — '+(p.staff||''),p.paidRef)});
 L('ptc').filter(x=>x.date<=a).forEach(x=>add(x.date,(x.kind==='Return to bank'?1:-1)*num(x.amt),x.bk,'Petty cash '+(x.kind==='Return to bank'?'returned':'top-up'),x.ref));
 L('btr').filter(x=>x.date<=a).forEach(x=>{add(x.date,-num(x.amt),x.from,'Transfer to '+bkName(bkOf(x.to)),x.ref);add(x.date,num(x.amt),x.to,'Transfer from '+bkName(bkOf(x.from)),x.ref)});
 return out}
function bkSplit(a,total){const A=BKAC();if(A.length<2)return null;const mv=bkMoves(a);
 const oth=A.slice(1).map(x=>({id:x.id,name:x.name,bank:x.bank||'',no:x.no||'',bal:r2(num(x.open)+sum(mv.filter(m=>bkOf(m.bk)===x.id),m=>m.a))}));
 if(total===undefined)total=bsCalc(a).bank;
 return [{id:A[0].id,name:A[0].name,bank:A[0].bank||'',no:A[0].no||'',bal:r2(total-sum(oth,x=>x.bal)),main:1},...oth]}
function bkRows(b){const sp=b&&b.at?bkSplit(b.at,b.bank):null;return sp?sp.map(x=>['  Bank — '+x.name,x.bal]):[['  Bank',b.bank]]}
const bkOpenMain=()=>r2(opening().bk-sum(BKAC().slice(1),x=>num(x.open)));
const bkRowsEdit=()=>[...document.querySelectorAll('[data-bkr]')].map(tr=>{const g=n=>{const e=tr.querySelector(`[name=${n}]`);return e?e.value.trim():''};return {id:tr.dataset.bkr,name:g('bn'),bank:g('bb'),no:g('bno'),open:num(g('bo'))}});
const bkUsed=id=>bkMoves('9999-12-31').some(m=>m.bk===id)||L('btr').some(x=>x.from===id||x.to===id);
V.banks=()=>{const A=BKAC(),can=canKey()&&!isClerk(),sp=bkSplit(to),tot=r2(bsCalc(to).bank);
 const D=Q.bkDraft||(A.length?A:[{id:'b'+uid(),name:'',bank:'',no:'',open:0}]);
 const bal=sp?`<div class="tw" style="margin-bottom:12px"><table><thead><tr><th>Account</th><th>Bank</th><th>Account no.</th><th class="n">Balance on ${fmD(to)}</th></tr></thead><tbody>${sp.map(x=>`<tr><td><b>${esc(x.name)}</b>${x.main?' <span class="pill">main</span>':''}</td><td>${esc(x.bank)}</td><td>${esc(x.no)}</td><td class="n ${x.bal<0?'r':''}">${fm(x.bal)}</td></tr>`).join('')}<tr class="tot"><td>Total — same as Bank on the balance sheet</td><td></td><td></td><td class="n">${fm(tot)}</td></tr></tbody></table></div>`
  :`<div class="card" style="margin-bottom:12px"><b>Bank balance on ${fmD(to)}: RM ${fm(tot)}</b><br><span class="mute">Add a second account below to see each account’s balance.</span></div>`;
 const ed=`<div class="card" style="margin-bottom:12px"><h3 style="margin-top:0">The company’s bank accounts</h3>
  <p class="mute" style="margin-top:0">The first account is the <b>main</b> account: anything with no account chosen goes there. With two or more accounts, receipts, payments, expenses, salaries, statutory payments, loans and petty cash top-ups ask which account. Opening balance = the balance on your start date${sets().obDate?' ('+fmD(sets().obDate)+')':''}.</p>
  <div class="tw"><table><thead><tr><th>Name shown (e.g. Maybank Current)</th><th>Bank</th><th>Account no.</th><th class="n">Opening balance</th><th></th></tr></thead><tbody>${D.map((x,i)=>`<tr data-bkr="${esc(x.id)}"><td><input name="bn" value="${esc(x.name)}" ${can?'':'disabled'} placeholder="${i?'e.g. CIMB Savings':'e.g. Maybank Current'}"></td><td><input name="bb" value="${esc(x.bank||'')}" ${can?'':'disabled'}></td><td><input name="bno" value="${esc(x.no||'')}" ${can?'':'disabled'}></td><td class="n">${i===0?`${fm(bkOpenMain())}<br><small class="mute">the rest of “Cash at bank” in Opening Balance</small>`:`<input name="bo" type="number" step="any" value="${num(x.open)}" ${can?'':'disabled'} style="max-width:130px">`}</td><td>${can&&i>0?`<button class="btn s" data-a="bacrm" data-i="${i}">Remove</button>`:''}</td></tr>`).join('')}</tbody></table></div>
  ${can?`<div class="acts" style="margin-top:8px"><button class="btn" data-a="bacadd">+ Add account</button><button class="btn p" data-a="bacsave">Save accounts</button>${Q.bkDraft?'<span class="pill w">Not saved yet</span>':''}</div>`:''}</div>`;
 const rows=filt(L('btr').filter(x=>inP(x.date))).sort((a,b)=>String(b.date).localeCompare(a.date));
 const cols=[{h:'Date',cl:()=>'nw',v:r=>r.date},{h:'From',v:r=>bkName(bkOf(r.from))},{h:'To',v:r=>bkName(bkOf(r.to))},{h:'Amount',n:1,sum:1,v:r=>num(r.amt)},{h:'Reference',v:r=>r.ref||''},{h:'',v:()=>'',x:r=>acts(r)}];
 return listView('Bank Accounts',multiBk()?'btr':'',multiBk()?rows:[],multiBk()?cols:[{h:'',v:()=>''}],bal+ed+(multiBk()?'<h2>Transfers between the company’s own accounts</h2>':''),multiBk()?'+ New transfer':'')};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^bac(add|rm|save)$/.test(b.dataset.a))return;const a=b.dataset.a;
 if(SUSP||!canKey()||isClerk())return toast('Only the owner or accountant log-in can change bank accounts');
 const cur=bkRowsEdit();
 if(a==='bacadd'){Q.bkDraft=[...cur,{id:'b'+uid(),name:'',bank:'',no:'',open:0}];return render()}
 if(a==='bacrm'){const i=+b.dataset.i,x=cur[i];if(!x)return;if(bkUsed(x.id))return toast(`${x.name||'This account'} already has entries — it can’t be removed. Rename it instead.`);Q.bkDraft=cur.filter((_,j)=>j!==i);return render()}
 if(a==='bacsave'){const L0=cur.filter(x=>x.name||x.bank||x.no||x.open);if(!L0.length)return toast('Add at least one account');if(L0.some(x=>!x.name))return toast('Give every account a name');
  const nm=L0.map(x=>x.name.toLowerCase());if(new Set(nm).size<nm.length)return toast('Two accounts have the same name');
  const gone=BKAC().filter(x=>!L0.some(y=>y.id===x.id)&&bkUsed(x.id));if(gone.length)return toast(gone[0].name+' already has entries — it can’t be removed');
  L0[0].open=0;
  try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),banks:L0}));Q.bkDraft=null;toast(L0.length>1?`${L0.length} bank accounts saved`:'Bank account saved');render()}catch(err){toast('Not saved: '+(err&&err.message||err))}}});
"""
defs = "\n btr:{title:'Transfer between own bank accounts',f:[['date','Date','date'],['from','From account','bankreq'],['to','To account','bankreq'],['amt','Amount (RM)','number'],['ref','Reference'],['note','Notes','textarea']],d:()=>({date:today(),from:bkMain()})},"
rep(" ptc:{title:'Petty cash top-up'", defs + "\n ptc:{title:'Petty cash top-up'")
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — more than one bank account (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
