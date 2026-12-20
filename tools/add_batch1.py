"""Batch 1 of the missing functions (from the gap review, 18 Dec 2026):
fixed asset register with depreciation (in P&L, balance sheet, tax and the Audit Pack), cash flow statement,
purchase orders → bill, customer credit limits, salary and supplier payment lists for bank bulk payment,
budget vs actual.  Depreciation maths: fixedassets.js.
   python3 tools/add_batch1.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep('<script src="sst.js?v=1"></script>', '<script src="sst.js?v=1"></script>\n<script src="fixedassets.js?v=1"></script>')
# pages and menu
rep("['purchase','Purchase Invoices']", "['pos','Purchase Orders'],['purchase','Purchase Invoices']")
rep("['expenses','Expenses']", "['expenses','Expenses'],['fa','Fixed Assets']")
rep("['bs','Balance Sheet']", "['bs','Balance Sheet'],['cf','Cash Flow'],['budget','Budget vs Actual']")
rep("['buy','🛒','Purchases & Expenses',['purchase','expenses',", "['buy','🛒','Purchases & Expenses',['pos','purchase','expenses','fa',")
rep("'pl','bs','bank'", "'pl','bs','cf','budget','bank'")
rep("'item','smv','bom','prj','drw']", "'item','smv','bom','prj','drw','po','fa','bud']")
rep("const SST_DOCS=['sale','quo','dn','cn','pur'];", "const SST_DOCS=['sale','quo','dn','cn','pur','po'];")
# record forms
rep("dn:{title:'Debit note',f:[",
    "po:{title:'Purchase order',f:[['no','PO no. (blank = auto)'],['date','Date','date'],['sup','Supplier','text','dl-sup'],['deliver','Deliver by','date'],['addr','Deliver to (address)','textarea'],['status','Status','select',['Draft','Sent','Received','Cancelled']],['tax','SST %','number'],['items','Items','items'],['note','Notes / terms','textarea']],d:()=>({date:today(),status:'Draft',tax:0,items:[{qty:1}]})},\n"
    "  fa:{title:'Fixed asset',f:[['name','Asset name'],['cat','Category','select',FA.CATS.map(c=>c[0])],['date','In use from','date'],['src','How it was paid','select',()=>FASRC],['bill','Supplier bill','select',()=>['',...L('pur').filter(p=>!p.ob).sort((a,b)=>String(b.date).localeCompare(a.date)).map(faBillLab)]],['exp','Expense voucher','select',()=>['',...L('exp').filter(e=>e.cat!=='SST paid to Customs').sort((a,b)=>String(b.date).localeCompare(a.date)).map(faExpLab)]],['cost','Cost (RM)','number'],['life','Useful life (years)','number'],['residual','Residual value (RM, usually 0)','number'],['tag','Serial / plate / tag no.'],['loc','Location or user'],['dispDate','Sold or written off on (blank = still in use)','date'],['proceeds','Sale proceeds (RM)','number'],['dispMethod','Proceeds received by','select',PMETH],['note','Notes','textarea']],d:()=>({date:today(),cat:'Office equipment',src:'Paid by bank transfer',life:5,residual:0,dispMethod:'Bank transfer'})},\n"
    "  dn:{title:'Debit note',f:[")
rep("['email','Email'],['terms','Credit terms (days)','number'],['addr','Address','textarea'],['city','City']",
    "['email','Email'],['terms','Credit terms (days)','number'],['crlimit','Credit limit (RM, blank = no limit)','number'],['addr','Address','textarea'],['city','City']")
rep("foldMore(t);$('#modal').hidden=false;fx(true);", "faForm(t);foldMore(t);$('#modal').hidden=false;fx(true);")
rep("if(t==='pur'){if(!v.sup)return need('sup','Supplier is required');if(!v.no){v.no=nextNo('pur','PI',v.date);autoNo='PI'}}",
    "if(t==='pur'){if(!v.sup)return need('sup','Supplier is required');if(!v.no){v.no=nextNo('pur','PI',v.date);autoNo='PI'}}\n"
    " if(t==='po'){if(!v.sup)return need('sup','Supplier is required');if(!v.no){v.no=nextNo('po','PO',v.date);autoNo='PO'}if(L('po').some(x=>x.no===v.no&&x.id!==v.id))return toast('PO number already used')}\n"
    " if(t==='fa'){const bad=faCheck(v);if(bad)return bad}")
# profit & loss: depreciation and disposal gains in; capitalised bills and expenses out
rep("const cogs=sum(L('pur').filter(p=>!p.ob&&p.date>=f&&p.date<=t),p=>pc(p).tot);",
    "const CAPB=faCap(),cogs=sum(L('pur').filter(p=>!p.ob&&p.date>=f&&p.date<=t&&!CAPB.bills.has(p.id)),p=>pc(p).tot);")
rep("const E=L('exp').filter(e=>eD(e)>=f&&eD(e)<=t&&e.cat!=='SST paid to Customs'),ex={};",
    "const E=L('exp').filter(e=>eD(e)>=f&&eD(e)<=t&&e.cat!=='SST paid to Customs'&&!CAPB.exps.has(e.id)),ex={};")
rep("const gp=revT-cogs,net=gp-trans-exT-sal-stat-cl;", "const FP=faPeriod(f,t),gp=revT-cogs,net=gp-trans-exT-sal-stat-cl-FP.dep+FP.gains;")
rep("return {rev,revT,cogs,gp,trans,ex,exT,sal,stat,cl,net,", "return {rev,revT,cogs,gp,trans,ex,exT,sal,stat,cl,net,dep:FP.dep,faGain:FP.gains,")
rep("['  Staff claims',-p.cl],['Total expenses',-(p.trans+p.exT+p.sal+p.stat+p.cl),'t'],['Net profit',p.net,'t']",
    "['  Staff claims',-p.cl],...(p.dep?[['  Depreciation of fixed assets',-p.dep]]:[]),['Total expenses',-(p.trans+p.exT+p.sal+p.stat+p.cl+(p.dep||0)),'t'],...(p.faGain?[['Gain / (loss) on sale of fixed assets',p.faGain]]:[]),['Net profit',p.net,'t']")
# balance sheet: register value, cash paid / received, profit effect
rep("const X=obExtra(),xA=", "const FE=faEff(a),X=obExtra(),xA=")
rep("const cash=cap+lo.open+lo.net+rec-sp-exAll-netPaid-statPaid-tr,ar=salesTot-rec,", "const cash=cap+lo.open+lo.net+rec-sp-exAll-netPaid-statPaid-tr+FE.cash,ar=salesTot-rec,")
rep("-statCash+ptcNet(a),bank=cash-cashHand", "-statCash+ptcNet(a)+FE.cashHand,bank=cash-cashHand")
rep("const re=(salesTot-obA-sstOut)-(purTot-obP)-tr-(exInv-sstPaid)-payCost-clExp;", "const re=(salesTot-obA-sstOut)-(purTot-obP)-tr-(exInv-sstPaid)-payCost-clExp+FE.re;")
rep("re,X,reB,obDiff,assets:cash+ar+exPre+xA,", "re,X,reB,obDiff,FE,faNet:r2(X.fa+FE.nbv),assets:cash+ar+exPre+xA+FE.nbv,")
rep("...nz('  Property, plant & equipment (net)',X.fa)", "...nz('  Property, plant & equipment (net)',b.faNet??X.fa)")
# tax estimate: depreciation is not deductible (capital allowances are, entered by hand)
rep("const profit=r2(p.net*k),addb=num(s.tx_add),", "const profit=r2(p.net*k),addb=r2(num(s.tx_add)+num(p.dep)*k),")
# audit pack: register + depreciation in the trial balance
rep("pl('Staff claims', p.cl);", "pl('Staff claims', p.cl); pl('Depreciation of fixed assets', p.dep || 0); pl('Gain on sale of fixed assets', p.faGain || 0, true);")
rep("  add({ title: 'Trial Balance'",
    "  { const A = FAL(); if (A.length) { const ctx = faCtx(); add({ title: 'Fixed Asset Register', sub: 'As at ' + dmy(to) + ' · depreciation ' + dmy(from) + ' to ' + dmy(to), cols: [C('Asset', 'name'), C('Category', 'cat'), C('In use from', 'date', { d: 1 }), C('Cost (RM)', 'cost', { n: 1 }), C('Life (years)', 'life'), C('Depreciation this period (RM)', 'dep', { n: 1 }), C('Accumulated depreciation (RM)', 'acc', { n: 1 }), C('Net book value (RM)', 'nbv', { n: 1 }), C('Status', 'st')], rows: A.map(x => { const q = FA.row(x, ctx, to, from); return { name: x.name || '', cat: x.cat || '', date: x.date || '', cost: q.cost, life: String(x.life ?? ''), dep: q.dep, acc: q.acc, nbv: q.nbv, st: q.disposed ? 'Disposed ' + dmy(x.dispDate) : 'In use' }; }), tot: ['cost', 'dep', 'acc', 'nbv'], notes: ['Straight-line depreciation: a full month in the month an asset is put in use, none in the month it is sold or written off.'] }); } }\n"
    "  add({ title: 'Trial Balance'")
# customers: credit limit column, warning on the invoice form
rep("{h:'Outstanding',n:1,sum:1,v:r=>ag[r.name]||0,",
    "...(cu?[{h:'Credit limit',n:1,v:r=>num(r.crlimit),x:r=>num(r.crlimit)?`<span class=\"${(ag[r.name]||0)>num(r.crlimit)?'r':''}\">${fm(num(r.crlimit))}</span>`:'<span class=\"mute\">—</span>'}]:[]),{h:'Outstanding',n:1,sum:1,v:r=>ag[r.name]||0,")
rep("member prices are used`:''}`}", "member prices are used`:''}${crWarn(v,c)}`}")
# payment lists for the bank's bulk payment
rep('<button class="btn k" data-a="gen">Generate payroll for all staff</button>',
    '<button class="btn k" data-a="gen">Generate payroll for all staff</button><button class="btn" data-a="salbank" title="Net pay with each staff member’s bank account, for your bank’s bulk payment">Salary payment list (CSV)</button>')
rep("return head(title,`<button class=\"btn\" data-a=\"listpdf\">PDF report</button>`)+`<p class=\"mute\" style=\"margin-top:-8px\">As at ${a} · by days past due date</p>`",
    "return head(title,`${kind==='ap'?'<button class=\"btn\" data-a=\"appaylist\" title=\"Bills due within 7 days, with each supplier’s bank account, for your bank’s bulk payment\">Supplier payment list (CSV)</button>':''}<button class=\"btn\" data-a=\"listpdf\">PDF report</button>`)+`<p class=\"mute\" style=\"margin-top:-8px\">As at ${a} · by days past due date</p>`")
rep(" sstAlerts().forEach(x=>out.push(x));", " b1Alerts().forEach(x=>out.push(x));\n sstAlerts().forEach(x=>out.push(x));")
# PDF for a purchase order
rep("PDF={", """PDF={
  po:r=>{const c=cnc(r),su=L('sup').find(x=>x.name===r.sup)||{};return mk('Purchase Order '+r.no+' '+r.sup,'PURCHASE ORDER',[['PO no.',r.no],['Date',r.date],['Deliver by',r.deliver||'']],(d,y)=>{
    y=block(d,y,'SUPPLIER',[r.sup,su.addr,[su.phone,su.email].filter(Boolean).join('   ')]);if(r.addr)y=block(d,y,'DELIVER TO',[r.addr]);
    y=AT(d,{startY:y,head:[['#','Description','Category','Qty','Unit price (RM)','Amount (RM)']],body:itemsBody(r.items),columnStyles:itemsCols})+7;
    y=totals(d,y,[['Subtotal',fm(c.sub)],...SST.pdfRows(r,fm),['Total (RM)',fm(c.tot),1]]);
    d.setFontSize(9);d.text(d.splitTextToSize((r.note?'Notes: '+r.note+'\\n':'')+'Please quote this PO number on your delivery order and invoice.',182),14,y+6)})},""")

code = r'''
/* ---------- Fixed assets (depreciation maths: fixedassets.js) ---------- */
const FASRC=['Paid by bank transfer','Paid in cash','On a supplier bill','Entered as an expense','Owned before the start date'];
const faSrc=x=>({'Paid in cash':'cash','On a supplier bill':'bill','Entered as an expense':'exp','Owned before the start date':'open'})[x&&x.src]||'bank';
const faBillLab=p=>[p.no||'(no number)',p.sup||'',RM(pc(p).tot)].join(' · '),faExpLab=e=>[e.no||'(no number)',e.payee||e.cat||'',RM(num(e.amt))].join(' · ');
const faBillOf=x=>x&&x.billId?byId(x.billId):null,faExpOf=x=>x&&x.expId?byId(x.expId):null;
const faCtx=()=>({obDate:sets().obDate||'',costOf:x=>x.src==='bill'?(faBillOf(x)?pc(faBillOf(x)).tot:0):x.src==='exp'?(faExpOf(x)?num(faExpOf(x).amt):0):num(x.cost),acqOf:x=>x.src==='bill'?(faBillOf(x)||{}).date:x.src==='exp'?(faExpOf(x)?eD(faExpOf(x)):''):x.date});
const FAL=()=>L('fa').map(x=>Object.assign({},x,{src:faSrc(x)}));
const faEff=a=>FA.effect(FAL(),faCtx(),a),faPeriod=(f,t)=>FA.period(FAL(),faCtx(),f,t);
const faCap=()=>{const b=new Set(),e=new Set();L('fa').forEach(x=>{const s0=faSrc(x);if(s0==='bill'&&x.billId)b.add(x.billId);if(s0==='exp'&&x.expId)e.add(x.expId)});return {bills:b,exps:e}};
function faForm(t){if(t!=='fa')return;const f=$('#mf'),E=n=>f.elements[n],W=n=>E(n)&&E(n).closest('.f');
 if(F.rec.billId&&E('bill')){const p=byId(F.rec.billId);if(p)E('bill').value=faBillLab(p)}
 if(F.rec.expId&&E('exp')){const e=byId(F.rec.expId);if(e)E('exp').value=faExpLab(e)}
 const sync=()=>{const s0=faSrc({src:E('src').value}),c=E('cost');if(W('bill'))W('bill').hidden=s0!=='bill';if(W('exp'))W('exp').hidden=s0!=='exp';
  if(s0==='bill'){const p=L('pur').find(p=>faBillLab(p)===E('bill').value);c.value=p?pc(p).tot:'';c.readOnly=true}
  else if(s0==='exp'){const e=L('exp').find(e=>faExpLab(e)===E('exp').value);c.value=e?num(e.amt):'';c.readOnly=true}else c.readOnly=false;
  const dd=!!E('dispDate').value;['proceeds','dispMethod'].forEach(n=>{if(W(n))W(n).hidden=!dd})};
 ['src','bill','exp','dispDate'].forEach(n=>{if(E(n)){E(n).addEventListener('change',sync);E(n).addEventListener('input',sync)}});
 if(E('cat'))E('cat').addEventListener('change',()=>{const c=FA.CATS.find(x=>x[0]===E('cat').value);if(c&&!F.rec.id)E('life').value=c[1]});sync()}
function faCheck(v){if(!v.name)return need('name','Asset name is required');const s0=faSrc(v),ob=sets().obDate||'';
 if(s0==='bill'){const p=L('pur').find(p=>faBillLab(p)===v.bill);if(!p)return need('bill','Choose the supplier bill');if(L('fa').some(x=>x.billId===p.id&&x.id!==v.id))return toast('That bill is already linked to another asset');v.billId=p.id;v.cost=pc(p).tot;delete v.expId}
 else if(s0==='exp'){const e=L('exp').find(e=>faExpLab(e)===v.exp);if(!e)return need('exp','Choose the expense');if(L('fa').some(x=>x.expId===e.id&&x.id!==v.id))return toast('That expense is already linked to another asset');v.expId=e.id;v.cost=num(e.amt);delete v.billId}
 else{delete v.billId;delete v.expId;if(!(num(v.cost)>0))return need('cost','Enter the cost')}
 if(!v.date)return need('date','Enter the date it was put in use');
 if(s0==='open'&&ob&&v.date>=ob)return toast('“Owned before the start date” needs an in-use date before '+ob+'.');
 if((s0==='bank'||s0==='cash')&&ob&&v.date<ob)return toast('Bought before the start date ('+ob+')? Choose “Owned before the start date” — its value is in the opening balance.');
 if(v.cat!=='Land'&&!(num(v.life)>0))return need('life','Enter the useful life in years');
 if(v.dispDate&&v.dispDate<v.date)return toast('The disposal date is before the in-use date');
 if(!v.dispDate)delete v.proceeds;return null}
V.fa=()=>{const ctx=faCtx(),all=L('fa'),rows=filt(all).map(x=>({id:x.id,name:x.name,cat:x.cat,date:x.date,src:x.src,x,q:FA.row(Object.assign({},x,{src:faSrc(x)}),ctx,to,from)})).sort((a,b)=>String(a.date).localeCompare(b.date));
 const cols=[{h:'Asset',v:r=>r.name,x:r=>`<button class="lk" data-a="edit" data-id="${esc(r.id)}">${esc(r.name||'(no name)')}</button>${r.x.tag?`<br><small class="mute">${esc(r.x.tag)}</small>`:''}`},{h:'Category',v:r=>r.cat||''},{h:'In use from',cl:()=>'nw',v:r=>r.date||''},{h:'Paid',v:r=>r.src||'',x:r=>esc(r.src||'')+(r.x.billId&&faBillOf(r.x)?'<br><small class="mute">Bill '+esc(faBillOf(r.x).no||'')+'</small>':r.x.expId&&faExpOf(r.x)?'<br><small class="mute">Voucher '+esc(faExpOf(r.x).no||'')+'</small>':'')},
  {h:'Cost',n:1,sum:1,v:r=>r.q.cost},{h:'Life (yrs)',n:1,v:r=>num(r.x.life),x:r=>esc(r.x.life??'')},{h:'Depreciation this period',n:1,sum:1,v:r=>r.q.dep},{h:'Accumulated depreciation',n:1,sum:1,v:r=>r.q.acc},{h:'Net book value',k:1,n:1,sum:1,v:r=>r.q.nbv},
  {h:'Status',v:r=>r.q.disposed?'Disposed':r.q.fullyDep?'Fully depreciated':'In use',x:r=>r.q.disposed?`<span class="pill">Disposed ${esc(r.x.dispDate)}</span>${r.q.gain?`<br><small class="${r.q.gain<0?'r':'g'}">${r.q.gain<0?'Loss':'Gain'} ${fm(Math.abs(r.q.gain))}</small>`:''}`:r.q.fullyDep?'<span class="pill">Fully depreciated</span>':'<span class="pill g">In use</span>'},{h:'',v:()=>'',x:r=>acts(byId(r.id))}];
 const b=bsCalc(to),dp=faPeriod(from,to),ob=sets().obDate||'',op=FAL().filter(x=>x.src==='open'),opNbv=ob?r2(sum(op,x=>{const c=num(ctx.costOf(x));return c-FA.accDep(x,FA.dayBefore(ob),c)})):0,Xfa=r2(obExtra().fa);
 const warn=op.length&&ob&&Math.abs(opNbv-Xfa)>0.01?`<div class="card" style="border-left:4px solid var(--warn);margin-bottom:12px"><b>Opening balance check:</b> the ${op.length} asset${op.length>1?'s':''} owned before ${fmD(ob)} ${op.length>1?'are':'is'} worth ${RM(opNbv)} at that date by this register, but the Opening Balance shows property, plant &amp; equipment of ${RM(Xfa)}. ${go('opening','','Update the Opening Balance')} so the two agree.</div>`:'';
 return listView('Fixed assets','fa',rows,cols,warn+`<p class="mute" style="margin-top:-8px">${all.length} asset${all.length===1?'':'s'} · depreciation ${fmD(from)} to ${fmD(to)}: <b>${RM(dp.dep)}</b>${dp.gains?` · ${dp.gains<0?'loss':'gain'} on sales <b>${RM(Math.abs(dp.gains))}</b>`:''} · property, plant &amp; equipment on the balance sheet at ${fmD(to)}: <b>${RM(b.faNet)}</b></p><p class="note" style="margin-top:-4px">Straight-line depreciation: a full month in the month an asset is put in use, none in the month it is sold. It is charged in Profit &amp; Loss and lowers the asset on the Balance Sheet. An asset bought on a supplier bill or entered as an expense moves that cost out of profit and into the asset. Assets owned before the start date are already in the opening balance; only their depreciation after the start date is added. Capital allowances for tax are separate — key them in on the Tax Estimation page.</p>`,'+ Add asset')};
/* ---------- Cash flow statement (indirect method, from the balance sheet at both dates) ---------- */
V.cf=()=>{const f=from,t=to,b0=bsCalc(FA.dayBefore(f)),b1=bsCalc(t),p=plCalc(f,t),d=k=>r2(num(b1[k])-num(b0[k]));
 const other=r2((b1.re-b0.re)-p.net),dFa=r2(num(b1.faNet)-num(b0.faNet)),dep=num(p.dep),gain=num(p.faGain);
 const nz=(l,v)=>Math.abs(v)>0.004?[['  '+l,v]]:[];
 const op=[['  Net profit for the period',p.net],...nz('Other items in retained profit',other),...nz('Add back: depreciation',dep),...nz('Less: gain on sale of fixed assets',-gain),...nz('(Increase) / decrease in trade receivables',-d('ar')),...nz('(Increase) / decrease in expenses paid in advance',-d('exPre')),...nz('Increase / (decrease) in trade payables',d('ap')),...nz('Increase / (decrease) in expenses owed',d('exAcc')),...nz('Increase / (decrease) in SST payable',d('sst')),...nz('Increase / (decrease) in salaries, claims and statutory payable',r2(d('salPay')+d('clPay')+d('statPay')))];
 const opT=r2(op.reduce((a,x)=>a+num(x[1]),0)),inv=r2(-(dFa+dep)+gain),fin=d('loan'),net=r2(opT+inv+fin),chk=r2(net-(b1.cash-b0.cash));
 const rows=[['Cash flow from operating activities','','h'],...op,['Net cash from operating activities',opT,'t'],['Cash flow from investing activities','','h'],['  Fixed assets bought, net of sales',inv],['Net cash from investing activities',inv,'t'],['Cash flow from financing activities','','h'],['  Director and other loans received / (repaid)',fin],['Net cash from financing activities',fin,'t'],['Net increase / (decrease) in cash and bank',net,'t'],['Cash and bank at '+fmD(FA.dayBefore(f)),b0.cash],['Cash and bank at '+fmD(t),b1.cash,'t']];
 return head('Cash flow statement','',false)+`<p class="mute" style="margin-top:-8px">${fmD(f)} to ${fmD(t)} · indirect method · <span class="${Math.abs(chk)<0.01?'g':'r'}">${Math.abs(chk)<0.01?'Agrees with the balance sheet ✓':'Differs from the balance sheet by '+RM(chk)}</span></p>`+stmt(rows)+`<p class="note">Built from the balance sheet at the day before the start and at the end of the period. Assets bought on a supplier bill show here as investing and their unpaid bill as a payable.</p>`};
/* ---------- Budget vs actual ---------- */
V.budget=()=>{const y=to.slice(0,4),B=L('bud').find(x=>x.year===y)||{},tri=!!(Q.budTry&&Q.budTry.co===co&&Q.budTry.y===y),bl=tri?Q.budTry.lines:(B.lines||{}),ro=!(canKey()&&!isClerk()),f0=from<y+'-01-01'?y+'-01-01':from;
 const mo=Math.max(1,(+to.slice(0,4)-+f0.slice(0,4))*12+(+to.slice(5,7))-(+f0.slice(5,7))+1),k=Math.min(1,mo/12),p=plCalc(f0,to);
 const cats=[...new Set([...ECAT().filter(c=>c!=='SST paid to Customs'),...Object.keys(p.ex)])];
 const L0=[['Revenue',p.revT,1],['Cost of goods',p.cogs],['External transport / delivery',p.trans],...cats.map(c=>['Expense: '+c,p.ex[c]||0]),['Salaries, allowances & OT',p.sal],['Employer EPF, SOCSO & EIS',p.stat],['Staff claims',p.cl],['Depreciation of fixed assets',num(p.dep)]];
 let bInc=0,bCost=0,aInc=0,aCost=0;
 const tr=L0.map(([l,a,inc],i)=>{const ann=num(bl[l]),bud=r2(ann*k),v=inc?r2(a-bud):r2(bud-a),good=v>=-0.004;if(inc){bInc+=bud;aInc+=a}else{bCost+=bud;aCost+=a}
  if(ro&&!ann&&!a)return '';return `<tr><td>${esc(l)}</td><td class="num">${ro?fm(ann):`<input type="number" step="any" class="budin" data-l="${esc(l)}" value="${ann?ann:''}" placeholder="0" style="width:120px;text-align:right">`}</td><td class="num">${fm(bud)}</td><td class="num">${fm(a)}</td><td class="num ${bud||a?(good?'g':'r'):''}">${bud||a?(v>=0?'+':'−')+fm(Math.abs(v)):''}</td><td class="num">${bud?pct(a/bud):''}</td></tr>`}).join('');
 const nb=r2(bInc-bCost),na=r2(aInc-aCost);
 return head('Budget vs actual',ro?'':`${tri?'<span class="pill w">Not saved yet</span>':''}<button class="btn p" data-a="budsave">Save budget</button>`,false)+`<p class="mute" style="margin-top:-8px">Budget for ${y} · actual ${fmD(f0)} to ${fmD(to)} (${mo} month${mo>1?'s':''}, so ${pct(k)} of each annual budget)</p>
 <div class="tw" style="max-width:920px"><table><thead><tr><th>Line</th><th class="num">Annual budget (RM)</th><th class="num">Budget for period</th><th class="num">Actual</th><th class="num">Better / (worse)</th><th class="num">Used</th></tr></thead><tbody>${tr}<tr class="tot"><td>Net profit</td><td></td><td class="num">${fm(nb)}</td><td class="num">${fm(na)}</td><td class="num ${na>=nb?'g':'r'}">${(na-nb>=0?'+':'−')+fm(Math.abs(na-nb))}</td><td></td></tr></tbody></table></div>
 <p class="note">Key in the budget for the whole year; the page takes the share for the months chosen at the top. Green = better than budget (more income or less cost), red = worse.</p>`};
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.classList||!t.classList.contains('budin'))return;const lines={};document.querySelectorAll('.budin').forEach(i=>{const v=num(i.value);if(v)lines[i.dataset.l]=v});Q.budTry={co,y:to.slice(0,4),lines};render()});
/* ---------- Purchase orders ---------- */
const poBill=r=>L('pur').find(p=>p.po&&p.po===r.no&&(!r.sup||p.sup===r.sup));
V.pos=()=>{const rows=filt(L('po').filter(s=>inP(s.date))).sort(byNo),a=today(),st=r=>poBill(r)?'Billed':r.status||'Draft';
 const cols=[{h:'PO',cl:()=>'nw',v:r=>r.no,x:r=>`<button class="lk" data-a="edit" data-id="${esc(r.id)}">${esc(r.no)}</button>`},{h:'Date',cl:()=>'nw',v:r=>r.date},{h:'Supplier',v:r=>r.sup,x:r=>go('ap',r.sup)},{h:'Deliver by',cl:r=>r.deliver&&r.deliver<a&&!['Received','Billed','Cancelled'].includes(st(r))?'r':'nw',v:r=>r.deliver||''},{h:'Total',n:1,sum:1,v:r=>cnc(r).tot},
  {h:'Status',v:st,x:r=>{const s0=st(r),bl=poBill(r);return `<span class="pill ${s0==='Billed'||s0==='Received'?'g':s0==='Cancelled'?'r':''}">${esc(s0)}</span>${bl?'<br>'+go('purchase',bl.no):''}${r.recvDate&&!bl?'<br><small class="mute">received '+esc(r.recvDate)+'</small>':''}`}},
  {h:'',v:()=>'',x:r=>acts(r,poBill(r)||r.status==='Cancelled'?'':`${r.status!=='Received'?`<button class="btn s" data-a="porecv" data-id="${esc(r.id)}">Received</button>`:''}<button class="btn s" data-a="po2bill" data-id="${esc(r.id)}">Make bill</button>`)}];
 return listView('Purchase orders','po',rows,cols,`<p class="note" style="margin-top:-8px">Send the PO to the supplier, press <b>Received</b> when the goods arrive, then <b>Make bill</b> when their invoice comes — the bill is filled in from the PO.</p>`,'+ New purchase order')};
/* ---------- Credit limits ---------- */
function crWarn(v,c){const cu=L('cust').find(x=>x.name===v.cust),lim=num(cu&&cu.crlimit);if(!lim)return '';const me=F&&F.rec&&F.rec.id,owed=r2(sum(L('sale').filter(s=>s.cust===v.cust&&s.id!==me),s=>sc(s).bal)),aft=r2(owed+num(c.bal));
 return aft>lim+0.005?`<br><span class="pill r">Over credit limit</span> ${esc(v.cust)} would owe ${RM(aft)} — limit ${RM(lim)}`:aft>lim*0.8?`<br><span class="pill w">Near credit limit</span> ${esc(v.cust)} would owe ${RM(aft)} of ${RM(lim)}`:''}
function b1Alerts(){const out=[];if(!canKey())return out;const a=today(),ag=Object.fromEntries(aging('ar',a).map(x=>[x.name,x.tot]));
 const over=L('cust').filter(c=>num(c.crlimit)>0&&(ag[c.name]||0)>num(c.crlimit)+0.005);if(over.length)out.push(['w',`${over.length} customer${over.length>1?'s are':' is'} over the credit limit: ${over.slice(0,3).map(c=>c.name).join(', ')}${over.length>3?'…':''}`,'customers','']);
 const late=L('po').filter(r=>r.deliver&&r.deliver<a&&!['Received','Cancelled'].includes(r.status)&&!poBill(r));if(late.length)out.push(['w',`${late.length} purchase order${late.length>1?'s are':' is'} past the delivery date and not marked received`,'pos','']);
 return out}
/* ---------- payment lists for the bank's bulk payment (each bank's upload template differs: copy the columns across) ---------- */
function bulkCsv(head,rows,tot){return '\uFEFF'+[head.join(','),...rows.map(r=>r.map(csvCell).join(',')),['','Total','','','','',tot.toFixed(2)].map(csvCell).join(',')].join('\r\n')}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^(po2bill|porecv|salbank|appaylist|budsave)$/.test(b.dataset.a))return;const a=b.dataset.a,r=b.dataset.id?byId(b.dataset.id):null;
 if(a==='salbank'){const m=($('#genm')||{}).value||to.slice(0,7),P=L('pay').filter(p=>p.month===m).map(cp).filter(c=>c.net>0.005).sort((x,y)=>String(x.staff).localeCompare(y.staff));if(!P.length)return toast('No payroll for '+fmMon(m)+' yet');
  let miss=0;const rows=P.map((c,i)=>{const s0=staffBy(c.staff)||{};if(!s0.bank||!s0.bankAcc)miss++;return [i+1,c.staff,s0.nric||'',s0.bank||'',s0.bankAcc||'',s0.bankName||c.staff,c.net.toFixed(2),'Salary '+fmMon(m),s0.email||'']});
  saveFile(fn(co)+' salary payment list '+m+'.csv',new Blob([bulkCsv(['No','Staff name','NRIC / passport','Bank','Account no.','Account holder','Amount (RM)','Payment reference','Email'],rows,sum(P,c=>c.net))],{type:'text/csv'}));
  return toast(miss?miss+' staff have no bank account on file — fill it in on the Staff page':'Salary payment list downloaded — '+P.length+' staff')}
 if(a==='appaylist'){const by=addD(today(),7),g={};L('pur').filter(p=>!p.cancelled).forEach(p=>{const c=pc(p);if(c.bal<=0.005||c.due>by)return;const k=p.sup||'(no supplier)';(g[k]=g[k]||{amt:0,nos:[]}).amt+=c.bal;g[k].nos.push(p.no||'')});
  const names=Object.keys(g).sort();if(!names.length)return toast('No supplier bills due by '+by);let miss=0;
  const rows=names.map((n,i)=>{const su=L('sup').find(x=>x.name===n)||{};if(!su.bank||!su.bankAcc)miss++;return [i+1,n,su.bank||'',su.bankAcc||'',su.bankName||n,'',r2(g[n].amt).toFixed(2),g[n].nos.filter(Boolean).join(' ').slice(0,60),su.email||'']});
  saveFile(fn(co)+' supplier payment list due by '+by+'.csv',new Blob([bulkCsv(['No','Supplier','Bank','Account no.','Account holder','','Amount (RM)','Bills paid','Email'],rows,sum(names,n=>g[n].amt))],{type:'text/csv'}));
  return toast(miss?miss+' supplier'+(miss>1?'s have':' has')+' no bank account on file — fill it in on the Suppliers page':'Supplier payment list downloaded — bills due by '+by)}
 if(a==='po2bill'&&r){const su=L('sup').find(x=>x.name===r.sup)||{};return openForm('pur',{sup:r.sup,items:JSON.parse(JSON.stringify(r.items||[])),tax:r.tax,taxc:r.taxc,po:r.no,terms:su.terms??30,note:r.note||''})}
 if(SUSP||!canKey()||isClerk())return toast('Only the owner or accountant log-in can change this');
 if(a==='porecv'&&r){try{await put(Object.assign({},r,{status:'Received',recvDate:today()}));toast('PO '+r.no+' marked received')}catch(err){toast('Not saved: '+(err&&err.message||err))}return}
 if(a==='budsave'){const y=to.slice(0,4),B=L('bud').find(x=>x.year===y),lines={};document.querySelectorAll('.budin').forEach(i=>{const v=num(i.value);if(v)lines[i.dataset.l]=v});
  try{await put(Object.assign({},B||{},{t:'bud',co,year:y,lines,id:B&&B.id||('bud-'+uid())}));Q.budTry=null;toast('Budget for '+y+' saved');render()}catch(err){toast('Not saved: '+(err&&err.message||err))}}});
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — new functions, batch 1 (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
