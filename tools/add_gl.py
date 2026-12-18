"""General ledger: double-entry accounts behind the whole portal.
- Every document already in the books (sales, receipts, credit / debit notes, purchases, payments, expenses,
  payroll, statutory payments, staff claims, loans, petty cash, bank transfers, fixed assets, opening balances)
  becomes a balanced journal (debit = credit) on its own accounts. Nothing is keyed in twice.
- Company → Chart of Accounts: every account with its code, type and balance; rename / renumber accounts and
  add your own.
- Reports → General Ledger: any account, any dates — opening balance, each entry with its source document,
  running balance; CSV.
- Reports → Trial Balance: debits = credits, and a check that it agrees with the balance sheet.
- Purchases & Expenses → Journal Entries: manual journals (accruals, write-offs, reclassifications, year-end
  adjustments) with any number of lines; they flow into the P&L, balance sheet, cash flow, bank balances and
  the general ledger. Plus the Day Book: every journal in the period.
   python3 tools/add_gl.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

# --- manual journals flow into P&L and balance sheet: wrap the two calculations ---
rep("function plCalc(f,t){\n const S=L('sale')", "function plCalc(f,t){return jvPL(plCalc0(f,t),f,t)}\nfunction plCalc0(f,t){\n const S=L('sale')")
rep("function bsCalc(a){const op=opening(),lo=loanCalc(a)", "function bsCalc(a){return jvBS(bsCalc0(a),a)}\nfunction bsCalc0(a){const op=opening(),lo=loanCalc(a)")
# balance sheet rows: journal-only accounts
rep("['Total assets',b.assets,'t'],", "...nz('  Other assets (journals)',b.jA),['Total assets',b.assets,'t'],")
rep("['Total liabilities',b.liab,'t'],", "...nz('  Other liabilities (journals)',b.jL),['Total liabilities',b.liab,'t'],")
# cash flow: journal adjustments to accounts the cash flow does not list
rep("...nz('Increase / (decrease) in salaries, claims and statutory payable',r2(d('salPay')+d('clPay')+d('statPay')))];",
    "...nz('Increase / (decrease) in salaries, claims and statutory payable',r2(d('salPay')+d('clPay')+d('statPay'))),...nz('Other journal adjustments',r2(-d('jvXa')+d('jvXl')+d('jvEq')))];")
# cash flow: an opening loan (owed before the start date) is not cash received
rep("fin=d('loan')", "fin=r2(d('loan')-(loanCalc(t).open-loanCalc(FA.dayBefore(f)).open))")
# bank account balances include journals on a bank account
rep(" L('btr').filter(x=>x.date<=a).forEach(x=>{add(x.date,-num(x.amt),x.from,",
    " L('jv').filter(x=>x.date<=a).forEach(j=>(j.lines||[]).forEach(l=>{if(String(l.a).startsWith('bank:'))add(j.date,num(l.dr)-num(l.cr),String(l.a).slice(5),'Journal '+(j.no||''),j.no)}));\n L('btr').filter(x=>x.date<=a).forEach(x=>{add(x.date,-num(x.amt),x.from,")
# menus
rep("'dates','guides','opening','banks','setup'", "'dates','guides','opening','banks','coa','setup'")
rep("['rpt','📊','Reports',['pl','bs','cf',", "['rpt','📊','Reports',['pl','bs','cf','tb','gl',")
rep("['buy','🛒','Purchases & Expenses',['pos','purchase','expenses','fa','petty','recurring','loans','suppliers']]", "['buy','🛒','Purchases & Expenses',['pos','purchase','expenses','fa','petty','recurring','loans','jv','suppliers']]")
rep("['opening','Opening Balance'],['banks','Bank Accounts'],", "['opening','Opening Balance'],['banks','Bank Accounts'],['coa','Chart of Accounts'],['gl','General Ledger'],['tb','Trial Balance'],['jv','Journal Entries'],")

code = r"""
/* ================= General ledger (double entry) =================
 * Accounts have a stable key; codes and names come from the chart of accounts (settings.coa) or the defaults.
 * Journals are built from the documents (glJournals) and from manual journal entries (t:'jv').
 * Each journal balances. The trial balance is checked against the balance sheet (bsCalc). */
const GLSEC={A:'Asset',L:'Liability',E:'Equity',I:'Income',X:'Expense'};
// fixed accounts: key → [code, name, section, balance-sheet component]
const GLFIX={cash:['1000','Cash in hand','A','cash'],ar:['1100','Trade receivables','A','ar'],exPre:['1150','Expenses paid in advance','A','exPre'],
 od:['1160','Other debtors, deposits & prepayments','A','od'],stock:['1200','Stock','A','stock'],fa:['1500','Property, plant & equipment (net)','A','fa'],oa:['1600','Other assets (goodwill, investments)','A','oa'],
 ap:['2000','Trade payables','L','ap'],exAcc:['2050','Expenses owed (invoice received, not paid)','L','exAcc'],oc:['2060','Other creditors & accruals','L','oc'],sst:['2100','SST payable','L','sst'],
 tax:['2110','Tax payable','L','tax'],clPay:['2200','Staff claims payable','L','clPay'],salPay:['2210','Salaries payable','L','salPay'],statPay:['2220','EPF / SOCSO / EIS / PCB payable','L','statPay'],
 loan:['2300','Amount due to directors / lenders','L','loan'],hp:['2310','Hire purchase payable','L','hp'],bl:['2320','Bank loans','L','bl'],
 share:['3000','Share capital','E','share'],res:['3010','Reserves','E','res'],ob:['3100','Capital & balances brought forward','E','ob'],reBf:['3200','Retained profit brought forward','E',''],
 disc:['4090','Sales discounts & rounding','I','rev'],oth:['4500','Other income','I','oth'],gain:['4900','Gain on disposal of fixed assets','I','gain'],
 cogs:['5000','Purchases / cost of goods','X','cogs'],capfa:['5090','Purchases & expenses capitalised as fixed assets','X','cogs'],
 trans:['6800','External transport / delivery','X','exp'],sal:['6810','Salaries, allowances, OT & bonus','X','exp'],statR:['6820','Employer EPF, SOCSO & EIS','X','exp'],
 claims:['6830','Staff claims','X','exp'],dep:['6840','Depreciation of fixed assets','X','exp']};
const GLCTRL=new Set(['ar','ap']); // kept in step with invoices and bills — not for manual journals
function glAccounts(){const C=(sets().coa)||{},out=[],seen=new Set(),add=(k,code,name,sec,bs)=>{if(seen.has(k))return;seen.add(k);const o=C[k]||{};out.push({k,code:o.code||code,name:o.name||name,sec,bs,custom:false})};
 Object.entries(GLFIX).forEach(([k,v])=>add(k,v[0],v[1],v[2],v[3]));
 const B=BKAC();if(B.length)B.forEach((b,i)=>add('bank:'+b.id,String(1010+i),'Bank — '+b.name,'A','bank'));else add('bank:','1010','Bank','A','bank');
 const rc=[...new Set([...L('sale'),...L('cn'),...L('dn')].flatMap(r=>(r.items||[]).map(i=>i.cat||'Other')))].sort();rc.forEach((c,i)=>add('rev:'+c,String(4000+Math.min(i+1,89)).padStart(4,'0'),'Sales — '+c,'I','rev'));
 const ec=[...new Set([...ECAT(),...L('exp').map(e=>e.cat||'Other')])].filter(c=>c!=='SST paid to Customs').sort();ec.forEach((c,i)=>add('exp:'+c,String(6000+Math.min(i+1,799)),c,'X','exp'));
 Object.entries(C).filter(([k,o])=>k.startsWith('c:')&&o&&o.name).forEach(([k,o])=>{const sec=GLSEC[o.sec]?o.sec:'X';out.push({k,code:o.code||'',name:o.name,sec,bs:{A:'jA',L:'jL',E:'jE',I:'oth',X:'exp'}[sec],custom:true});seen.add(k)});
 // accounts used by journals but not listed (e.g. a removed bank account)
 L('jv').forEach(j=>(j.lines||[]).forEach(l=>{if(l.a&&!seen.has(l.a)){seen.add(l.a);out.push({k:l.a,code:'',name:l.a,sec:'X',bs:'exp',custom:true})}}));
 return out.sort((a,b)=>String(a.code).localeCompare(String(b.code),undefined,{numeric:true}))}
const glAcc=()=>{const m={};glAccounts().forEach(a=>m[a.k]=a);return m};
const glPay=(m,bk)=>isCash(m)?'cash':'bank:'+(BKAC().length?bkOf(bk):'');
const glMax=(x,y)=>String(x||'')>String(y||'')?x:y;
const lineAmt=i=>r2(num(i.qty)*num(i.price));
function glRevLines(r,sign,cl){const out=[],g={};let ls=0;(r.items||[]).forEach(i=>{const k='rev:'+(i.cat||'Other'),v=lineAmt(i);g[k]=r2((g[k]||0)+v);ls=r2(ls+v)});
 Object.entries(g).forEach(([k,v])=>out.push(sign>0?{a:k,cr:v}:{a:k,dr:v}));const d=r2(cl.sub-ls);if(Math.abs(d)>0.004)out.push(sign>0?{a:'disc',cr:d}:{a:'disc',dr:d});return out}
function glJournals(asAt){const J=[],A=asAt||'9999-12-31',push=(date,src,ref,id,desc,lines)=>{const ls=lines.map(l=>({a:l.a,dr:r2(num(l.dr)),cr:r2(num(l.cr))})).filter(l=>Math.abs(l.dr)>0.004||Math.abs(l.cr)>0.004);if(ls.length&&date<=A)J.push({date,src,ref:ref||'',id,desc:desc||'',lines:ls})};
 // opening balances
 {const op=opening(),X=obExtra(),st=sets(),B=BKAC(),sstO=num(st.sstOpen),statO=num(st.statOpen),share=num(st.shareCap),od=st.obDate||'';
  const ls=[{a:'cash',dr:op.ch}];if(B.length>1){const oth=B.slice(1);ls.push({a:'bank:'+B[0].id,dr:r2(op.bk-sum(oth,x=>num(x.open)))});oth.forEach(x=>ls.push({a:'bank:'+x.id,dr:num(x.open)}))}else ls.push({a:'bank:'+(B[0]?B[0].id:''),dr:op.bk});
  ls.push({a:'fa',dr:X.fa},{a:'oa',dr:X.oa},{a:'stock',dr:X.stock},{a:'od',dr:X.od},{a:'oc',cr:X.oc},{a:'tax',cr:X.tax},{a:'hp',cr:X.hp},{a:'bl',cr:X.bl},{a:'sst',cr:sstO},{a:'statPay',cr:statO},{a:'share',cr:share},{a:'res',cr:X.res});
  const plug=r2(sum(ls,l=>num(l.dr)-num(l.cr)));ls.push({a:'ob',cr:plug});push('0000-00-00','Opening',od?'Opening '+od:'Opening','','Opening balances',ls)}
 const dv=DRV();
 L('sale').forEach(s=>{const c=sc(s);
  if(s.ob)push(s.date,'Sales invoice',s.no,s.id,'Opening balance — '+(s.cust||''),[{a:'ar',dr:c.tot},{a:'ob',cr:c.tot}]);
  else push(s.date,'Sales invoice',s.no,s.id,s.cust||'',[{a:'ar',dr:c.tot},...glRevLines(s,1,c),{a:'sst',cr:c.tax}]);
  if(num(s.trans)&&(!dv||s.ship!==dv))push(s.date,'Transport',s.no,s.id,'Transport for '+(s.no||''),[{a:'trans',dr:num(s.trans)},{a:glPay('',''),cr:num(s.trans)}]);
  (s.pays||[]).forEach(p=>push(glMax(s.date,p.d),'Receipt',s.no,s.id,'Received from '+(s.cust||'')+(p.r?' · '+p.r:''),[{a:glPay(p.m,p.bk),dr:num(p.a)},{a:'ar',cr:num(p.a)}]))});
 L('cn').forEach(n=>{const c=cnc(n);push(n.date,'Credit note',n.no,n.id,(n.cust||'')+(n.inv?' · '+n.inv:''),[...glRevLines(n,-1,c),{a:'sst',dr:c.tax},{a:'ar',cr:c.tot}])});
 L('dn').forEach(n=>{const c=cnc(n);push(n.date,'Debit note',n.no,n.id,(n.cust||'')+(n.inv?' · '+n.inv:''),[{a:'ar',dr:c.tot},...glRevLines(n,1,c),{a:'sst',cr:c.tax}])});
 L('pur').forEach(p=>{const c=pc(p);push(p.date,'Purchase invoice',p.no,p.id,p.sup||'',[{a:p.ob?'ob':'cogs',dr:c.tot},{a:'ap',cr:c.tot}]);
  (p.pays||[]).forEach(q=>push(glMax(p.date,q.d),'Payment',p.no,p.id,'Paid to '+(p.sup||'')+(q.r?' · '+q.r:''),[{a:'ap',dr:num(q.a)},{a:glPay(q.m,q.bk),cr:num(q.a)}]))});
 L('exp').forEach(e=>{const v=num(e.amt),pay=glPay(e.method,e.bk),desc=[e.cat,e.payee,e.desc].filter(Boolean).join(' · ');
  if(e.cat==='SST paid to Customs')return push(e.date,'Expense',e.no,e.id,desc,[{a:'sst',dr:v},{a:pay,cr:v}]);
  const ex='exp:'+(e.cat||'Other'),inv=eD(e);
  if(inv===e.date)push(e.date,'Expense',e.no,e.id,desc,[{a:ex,dr:v},{a:pay,cr:v}]);
  else if(inv<e.date){push(inv,'Expense',e.no,e.id,desc+' (bill)',[{a:ex,dr:v},{a:'exAcc',cr:v}]);push(e.date,'Expense payment',e.no,e.id,desc,[{a:'exAcc',dr:v},{a:pay,cr:v}])}
  else{push(e.date,'Expense payment',e.no,e.id,desc+' (paid in advance)',[{a:'exPre',dr:v},{a:pay,cr:v}]);push(inv,'Expense',e.no,e.id,desc,[{a:ex,dr:v},{a:'exPre',cr:v}])}});
 L('pay').filter(p=>p.month).map(cp).forEach(c=>{const d=c.month+'-01',G=r2(c.gross+c.ot+c.bonus),R=r2(c.epfR+c.socR+c.eisR),due=r2(c.epfE+c.epfR+c.pcb+c.socE+c.socR+c.eisE+c.eisR);
  push(d,'Payroll',c.month,c.id,'Payroll '+c.month+' — '+(c.staff||''),[{a:'sal',dr:G},{a:'statR',dr:R},{a:'clPay',dr:c.claims},{a:'salPay',cr:c.net},{a:'statPay',cr:due}]);
  if(c.paidDate)push(c.paidDate,'Salary payment',c.month,c.id,'Salary paid — '+(c.staff||''),[{a:'salPay',dr:c.net},{a:glPay(c.paidMethod,c.paidBk),cr:c.net}])});
 L('stat').forEach(x=>{const d=glMax(x.date,String(x.month||'')+'-01');push(d,'Statutory payment',x.ref||x.month,x.id,(x.agency||'')+' '+(x.month||''),[{a:'statPay',dr:num(x.amt)},{a:glPay(x.method,x.bk),cr:num(x.amt)}])});
 L('claim').filter(c=>c.status==='Approved').forEach(c=>push(c.date,'Staff claim',c.no,c.id,[c.staff,c.type||c.desc].filter(Boolean).join(' · '),[{a:'claims',dr:num(c.amt)},{a:'clPay',cr:num(c.amt)}]));
 L('loan').forEach(l=>{const v=num(l.amt),who='Loan — '+(l.lender||'');
  if(l.kind===LKOPEN)push(l.date,'Loan',l.no,l.id,who+' (opening)',[{a:'ob',dr:v},{a:'loan',cr:v}]);
  else if(l.kind===LKIN)push(l.date,'Loan',l.no,l.id,who,[{a:glPay(l.method,l.bk),dr:v},{a:'loan',cr:v}]);
  else if(l.kind===LKOUT)push(l.date,'Loan repayment',l.no,l.id,who,[{a:'loan',dr:v},{a:glPay(l.method,l.bk),cr:v}])});
 L('ptc').forEach(x=>{const v=num(x.amt),bk='bank:'+(BKAC().length?bkOf(x.bk):'');push(x.date,'Petty cash',x.ref||'',x.id,x.kind||'',x.kind==='Return to bank'?[{a:bk,dr:v},{a:'cash',cr:v}]:[{a:'cash',dr:v},{a:bk,cr:v}])});
 L('btr').forEach(x=>{const v=num(x.amt);push(x.date,'Bank transfer',x.ref||'',x.id,bkName(bkOf(x.from))+' → '+bkName(bkOf(x.to)),[{a:'bank:'+bkOf(x.to),dr:v},{a:'bank:'+bkOf(x.from),cr:v}])});
 // fixed assets: one journal per month (and at the report date), from the fixed asset register
 if(L('fa').length){const ds=L('fa').map(x=>x.date||x.inuse||'').filter(Boolean).sort();let prev='1900-01-01',E0=faEff(prev);
  const ends=[];let m=(ds[0]||A).slice(0,7);while(m+'-01'<=A){const me=FA.dayBefore(addMon(m+'-01',1));ends.push(me<A?me:A);if(me>=A)break;m=addMon(m+'-01',1).slice(0,7)}
  ends.forEach(me=>{const E1=faEff(me),P=faPeriod(FA.dayBefore(addD(prev,1))===prev?addD(prev,1):addD(prev,1),me),dN=r2(E1.nbv-E0.nbv),dC=r2(E1.cash-E0.cash),dH=r2(E1.cashHand-E0.cashHand),dR=r2(E1.re-E0.re),dep=r2(num(P.dep)),gn=r2(num(P.gains)),cap=r2(dR+dep-gn);
   const ls=[{a:'fa',dr:dN},{a:'bank:'+(BKAC().length?bkMain():''),dr:r2(dC-dH)},{a:'cash',dr:dH},{a:'dep',dr:dep},{a:'gain',cr:gn},{a:'capfa',cr:cap}];
   const bal=r2(sum(ls,l=>num(l.dr)-num(l.cr)));if(Math.abs(bal)>0.004)ls.push({a:'ob',cr:bal});
   push(me,'Fixed assets',me.slice(0,7),'','Fixed assets — additions, disposals and depreciation '+me.slice(0,7),ls.map(l=>num(l.dr)<0?{a:l.a,cr:-num(l.dr)}:num(l.cr)<0?{a:l.a,dr:-num(l.cr)}:l));prev=me;E0=E1})}
 // manual journals
 L('jv').forEach(j=>push(j.date,'Journal',j.no,j.id,j.desc||'',(j.lines||[]).map(l=>({a:l.a,dr:num(l.dr),cr:num(l.cr)}))));
 return J.sort((x,y)=>String(x.date).localeCompare(y.date))}
// balances by account key (debit positive) for journals dated within [f, t]
function glBal(J,f,t){const b={};J.forEach(j=>{if((f&&j.date<f)||(t&&j.date>t))return;j.lines.forEach(l=>{b[l.a]=r2((b[l.a]||0)+l.dr-l.cr)})});return b}
// manual journals → effect on the balance sheet (by component) and P&L
function jvLines(f,t){const out=[];L('jv').forEach(j=>{if((f&&j.date<f)||(t&&j.date>t))return;(j.lines||[]).forEach(l=>out.push({a:l.a,d:r2(num(l.dr)-num(l.cr)),date:j.date}))});return out}
function jvPL(p,f,t){const AC=glAcc(),J=jvLines(f,t).filter(l=>{const a=AC[l.a];return a&&(a.sec==='I'||a.sec==='X')});if(!J.length)return p;
 const q=Object.assign({},p,{rev:Object.assign({},p.rev),ex:Object.assign({},p.ex)});let dRev=0,dCogs=0,dEx=0;
 J.forEach(l=>{const a=AC[l.a];if(a.sec==='I'){const k=a.k.startsWith('rev:')?a.k.slice(4):a.name;q.rev[k]=r2((q.rev[k]||0)-l.d);dRev=r2(dRev-l.d)}
  else if(a.bs==='cogs'){dCogs=r2(dCogs+l.d)}else{const k=a.k.startsWith('exp:')?a.k.slice(4):a.name;q.ex[k]=r2((q.ex[k]||0)+l.d);dEx=r2(dEx+l.d)}});
 q.revT=r2(p.revT+dRev);q.cogs=r2(p.cogs+dCogs);q.gp=r2(q.revT-q.cogs);q.exT=r2(p.exT+dEx);q.net=r2(p.net+dRev-dCogs-dEx);return q}
function jvBS(b,a){const AC=glAcc(),J=jvLines('',a);const o=Object.assign({},b,{X:Object.assign({},b.X||{}),jA:0,jL:0,jvXa:0,jvXl:0,jvEq:0});if(!J.length)return o;
 J.forEach(l=>{const ac=AC[l.a]||{sec:'X',bs:'exp'},d=l.d,c=-d;
  if(ac.sec==='I'||ac.sec==='X'){o.re=r2(o.re+c);o.eq=r2(o.eq+c);return}
  if(ac.sec==='A'){o.assets=r2(o.assets+d);switch(ac.bs){case 'cash':o.cash=r2(o.cash+d);o.cashHand=r2(o.cashHand+d);break;case 'bank':o.cash=r2(o.cash+d);o.bank=r2(o.bank+d);break;
   case 'exPre':o.exPre=r2(o.exPre+d);break;case 'ar':o.ar=r2(o.ar+d);break;case 'fa':o.faNet=r2(num(o.faNet)+d);break;
   case 'od':case 'stock':case 'oa':o.X[ac.bs]=r2(num(o.X[ac.bs])+d);o.jvXa=r2(o.jvXa+d);break;default:o.jA=r2(o.jA+d);o.jvXa=r2(o.jvXa+d)}return}
  if(ac.sec==='L'){o.liab=r2(o.liab+c);switch(ac.bs){case 'ap':case 'exAcc':case 'sst':case 'clPay':case 'salPay':case 'statPay':case 'loan':o[ac.bs]=r2(num(o[ac.bs])+c);break;
   case 'oc':case 'tax':case 'hp':case 'bl':o.X[ac.bs]=r2(num(o.X[ac.bs])+c);o.jvXl=r2(o.jvXl+c);break;default:o.jL=r2(o.jL+c);o.jvXl=r2(o.jvXl+c)}return}
  // equity
  o.eq=r2(o.eq+c);o.jvEq=r2(o.jvEq+c);if(ac.bs==='share')o.share=r2(num(o.share)+c);else if(ac.bs==='res')o.X.res=r2(num(o.X.res)+c);else{o.reB=r2(num(o.reB)+c)}o.cap=r2(num(o.cap)+c)});
 return o}
// Trial balance check against the balance sheet: GL balance of each component = bsCalc.
function glCheck(a){const J=glJournals(a),B=glBal(J,'',a),b=bsCalc(a),AC=glAccounts(),g=k=>num(B[k]),bySec=(sec)=>sum(AC.filter(x=>x.sec===sec),x=>g(x.k));
 const bank=sum(AC.filter(x=>x.bs==='bank'),x=>g(x.k)),pl=-(bySec('I')+bySec('X'));
 const rows=[['Cash in hand',g('cash'),b.cashHand],['Bank',bank,b.bank],['Trade receivables',g('ar'),b.ar],['Trade payables',-g('ap'),b.ap],['SST payable',-g('sst'),b.sst],
  ['Salaries payable',-g('salPay'),b.salPay],['Statutory payable',-g('statPay'),b.statPay],['Staff claims payable',-g('clPay'),b.clPay],['Directors / lenders',-g('loan'),b.loan],
  ['Expenses paid in advance',g('exPre'),b.exPre],['Expenses owed',-g('exAcc'),b.exAcc],['Fixed assets (net)',g('fa'),num(b.faNet)],['Total assets',sum(AC.filter(x=>x.sec==='A'),x=>g(x.k)),b.assets],
  ['Total liabilities',-sum(AC.filter(x=>x.sec==='L'),x=>g(x.k)),b.liab],['Total equity incl. profit',-bySec('E')+pl,b.eq]];
 const diff=rows.filter(r=>Math.abs(r2(r[1]-r[2]))>0.01);return {rows,diff,dr:r2(sum(Object.values(B).filter(v=>v>0),v=>v)),cr:r2(-sum(Object.values(B).filter(v=>v<0),v=>v))}}
const glSrcOpen=id=>{const r=byId(id);if(!r)return;if(r.t==='jv')return jvBox(r);if(DEF[r.t])openForm(r.t,r)};
const glFmtAcc=a=>a?`${esc(a.code)} ${esc(a.name)}`:'';
// ---- Chart of accounts ----
V.coa=()=>{const AC=glAccounts(),J=glJournals(to),B=glBal(J,'',to),Bp=glBal(J,from,to),ro=!(canKey()&&!isClerk()),ed=Q.coaEd;
 const bal=a=>a.sec==='I'||a.sec==='X'?num(Bp[a.k]):num(B[a.k]);
 const rows=Object.keys(GLSEC).map(sec=>{const L0=AC.filter(a=>a.sec===sec);return `<tr class="hh"><td colspan="5">${GLSEC[sec]}${sec==='I'||sec==='X'?` <span class="mute" style="font-weight:400">— ${fmD(from)} to ${fmD(to)}</span>`:''}</td></tr>`+L0.map(a=>`<tr><td>${ed?`<input data-coac="${esc(a.k)}" value="${esc(a.code)}" style="max-width:80px">`:esc(a.code)}</td><td>${ed?`<input data-coan="${esc(a.k)}" value="${esc(a.name)}">`:`<button class="lk" data-a="glacc" data-k="${esc(a.k)}">${esc(a.name)}</button>`}${GLCTRL.has(a.k)?' <span class="pill">control</span>':''}${a.custom?' <span class="pill a">your account</span>':''}</td><td>${GLSEC[a.sec]}</td><td class="n">${bal(a)>0.004?fm(bal(a)):''}</td><td class="n">${bal(a)<-0.004?fm(-bal(a)):''}</td></tr>`).join('')}).join('');
 return head('Chart of Accounts',ro?'':ed?`<button class="btn" data-a="coacancel">Cancel</button><button class="btn p" data-a="coasave">Save codes &amp; names</button>`:`<button class="btn" data-a="coaedit">Edit codes &amp; names</button><button class="btn p" data-a="coaadd">+ Add account</button>`,false)
  +`<p class="mute" style="margin-top:-8px">Every account in the books, with its balance on ${fmD(to)} (income and expenses: for the dates at the top). Tap an account to open its ledger. Accounts for sales categories, expense categories and bank accounts are added automatically.</p>
  <div class="tw"><table><thead><tr><th>Code</th><th>Account</th><th>Type</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>${rows}</tbody></table></div>`};
// ---- General ledger ----
V.gl=()=>{const AC=glAccounts(),M={};AC.forEach(a=>M[a.k]=a);let k=Q.glAcc&&M[Q.glAcc]?Q.glAcc:(AC.find(a=>a.bs==='bank')||AC[0]).k;Q.glAcc=k;const a=M[k],J=glJournals(to);
 const isPL=a.sec==='I'||a.sec==='X',ob=isPL?0:num(glBal(J,'',FA.dayBefore(from))[k]);let run=ob;const rows=[];
 J.forEach(j=>{if(j.date<from||j.date>to)return;j.lines.forEach(l=>{if(l.a!==k)return;run=r2(run+l.dr-l.cr);rows.push({j,l,run})})});
 const sign=a.sec==='A'||a.sec==='X'?1:-1,show=v=>fm(sign*v);
 return head('General Ledger',`<button class="btn" data-a="glcsv">CSV</button>`,false)+`<div class="card" style="margin-bottom:12px"><label class="ctl">Account <select id="glsel">${AC.map(x=>`<option value="${esc(x.k)}" ${x.k===k?'selected':''}>${esc(x.code)} — ${esc(x.name)}</option>`).join('')}</select></label> <span class="mute">${GLSEC[a.sec]} · ${fmD(from)} to ${fmD(to)}</span></div>
 <div class="tw"><table><thead><tr><th>Date</th><th>Source</th><th>Ref</th><th>Description</th><th class="n">Debit</th><th class="n">Credit</th><th class="n">Balance</th></tr></thead><tbody>
 <tr class="hh"><td colspan="6">${isPL?'Income and expense accounts start from zero for the period':'Opening balance'}</td><td class="n">${show(ob)}</td></tr>
 ${rows.map(r=>`<tr><td class="nw">${r.j.date==='0000-00-00'?'Opening':fmD(r.j.date)}</td><td>${esc(r.j.src)}</td><td>${r.j.id?`<button class="lk" data-a="glsrc" data-id="${esc(r.j.id)}">${esc(r.j.ref||'open')}</button>`:esc(r.j.ref)}</td><td>${esc(r.j.desc)}</td><td class="n">${r.l.dr?fm(r.l.dr):''}</td><td class="n">${r.l.cr?fm(r.l.cr):''}</td><td class="n">${show(r.run)}</td></tr>`).join('')}
 <tr class="tot"><td colspan="4">Closing balance · ${rows.length} entr${rows.length===1?'y':'ies'}</td><td class="n">${fm(sum(rows,r=>r.l.dr))}</td><td class="n">${fm(sum(rows,r=>r.l.cr))}</td><td class="n">${show(run)}</td></tr></tbody></table></div>
 <p class="note">Balances are shown the usual way round for the account type (assets and expenses as debits, the others as credits). Tap a reference to open the document.</p>`};
// ---- Trial balance ----
V.tb=()=>{const AC=glAccounts(),J=glJournals(to),B=glBal(J,'',to),Bp=glBal(J,from,to),pre=glBal(J,'',FA.dayBefore(from)),ck=glCheck(to);
 const bf=-sum(AC.filter(a=>a.sec==='I'||a.sec==='X'),a=>num(pre[a.k]));
 const lines=AC.map(a=>({a,v:a.sec==='I'||a.sec==='X'?num(Bp[a.k]):num(B[a.k])})).filter(x=>Math.abs(x.v)>0.004);
 if(Math.abs(bf)>0.004)lines.push({a:{k:'reBf',code:glAcc().reBf.code,name:'Retained profit brought forward (to '+fmD(FA.dayBefore(from))+')',sec:'E'},v:-bf});
 lines.sort((x,y)=>String(x.a.code).localeCompare(String(y.a.code),undefined,{numeric:true}));
 const dr=r2(sum(lines.filter(x=>x.v>0),x=>x.v)),cr=r2(-sum(lines.filter(x=>x.v<0),x=>x.v)),ok=Math.abs(dr-cr)<0.01;
 return head('Trial Balance',`<button class="btn" data-a="tbcsv">CSV</button>`,false)+`<p class="mute" style="margin-top:-8px">As at ${fmD(to)} · income and expenses ${fmD(from)} to ${fmD(to)} · <span class="${ok?'g':'r'}">${ok?'Debits = credits ✓':'Debits and credits differ by '+RM(dr-cr)}</span> · <span class="${ck.diff.length?'r':'g'}">${ck.diff.length?'Differs from the balance sheet':'Agrees with the balance sheet ✓'}</span></p>
 <div class="tw" style="max-width:820px"><table><thead><tr><th>Code</th><th>Account</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>${lines.map(x=>`<tr><td>${esc(x.a.code)}</td><td>${x.a.k==='reBf'?esc(x.a.name):`<button class="lk" data-a="glacc" data-k="${esc(x.a.k)}">${esc(x.a.name)}</button>`}</td><td class="n">${x.v>0?fm(x.v):''}</td><td class="n">${x.v<0?fm(-x.v):''}</td></tr>`).join('')}<tr class="tot"><td></td><td>Total</td><td class="n">${fm(dr)}</td><td class="n">${fm(cr)}</td></tr></tbody></table></div>
 ${ck.diff.length?`<div class="card" style="margin-top:12px;border-left:4px solid var(--bad)"><b>Differences from the balance sheet</b><ul>${ck.diff.map(r=>`<li>${esc(r[0])}: ledger ${RM(r[1])}, balance sheet ${RM(r[2])}</li>`).join('')}</ul></div>`:''}`};
// ---- Journal entries and day book ----
const jvNo=d=>{const m=String(d||today()).slice(2,7).replace('-','');const n=L('jv').filter(x=>String(x.no||'').startsWith('JV-'+m+'-')).length;return `JV-${m}-${String(n+1).padStart(3,'0')}`};
V.jv=()=>{const ro=!(canKey()&&!isClerk()),tab=Q.jvTab||'jv',AC=glAcc();
 const tabs=`<div class="rowa" style="gap:6px;margin-bottom:12px"><button class="btn s ${tab==='jv'?'p':''}" data-a="jvtab" data-v="jv">Journal entries</button><button class="btn s ${tab==='day'?'p':''}" data-a="jvtab" data-v="day">Day book (every journal)</button></div>`;
 if(tab==='day'){const J=glJournals(to).filter(j=>j.date>=from&&j.date<=to),q=String(Q.jv||'').toLowerCase(),JJ=q?J.filter(j=>[j.src,j.ref,j.desc].join(' ').toLowerCase().includes(q)):J;
  return head('Journal Entries','',true)+tabs+`<p class="mute">${JJ.length} journal${JJ.length===1?'':'s'} from ${fmD(from)} to ${fmD(to)}, made from your documents and manual journals. Each one balances.</p>`+(JJ.length?`<div class="tw"><table><thead><tr><th>Date</th><th>Source</th><th>Ref</th><th>Account</th><th class="n">Debit</th><th class="n">Credit</th></tr></thead><tbody>${JJ.slice(0,600).map(j=>j.lines.map((l,i)=>`<tr${i===0?' style="border-top:2px solid var(--line)"':''}><td class="nw">${i===0?fmD(j.date):''}</td><td>${i===0?esc(j.src):''}</td><td>${i===0?(j.id?`<button class="lk" data-a="glsrc" data-id="${esc(j.id)}">${esc(j.ref||'open')}</button>`:esc(j.ref)):''}</td><td>${glFmtAcc(AC[l.a])||esc(l.a)}${i===0&&j.desc?`<br><small class="mute">${esc(j.desc)}</small>`:''}</td><td class="n">${l.dr?fm(l.dr):''}</td><td class="n">${l.cr?fm(l.cr):''}</td></tr>`).join('')).join('')}</tbody></table></div>${JJ.length>600?'<p class="mute">First 600 shown — narrow the dates or search.</p>':''}`:'<p class="mute">No journals in these dates.</p>')}
 const rows=L('jv').filter(j=>inP(j.date)).sort((x,y)=>String(y.date+y.no).localeCompare(x.date+x.no));
 return head('Journal Entries',ro?'':`<button class="btn p" data-a="jvnew">+ New journal</button>`,false)+tabs+`<p class="mute">For entries no document covers: accruals, prepayments, depreciation adjustments, write-offs, reclassifications, year-end adjustments. They update the P&amp;L, balance sheet, cash flow and general ledger. Customer and supplier balances (trade receivables / payables) change only through invoices, credit notes and payments.</p>`
  +(rows.length?`<div class="tw"><table><thead><tr><th>Date</th><th>No.</th><th>Description</th><th class="n">Amount</th><th></th></tr></thead><tbody>${rows.map(j=>`<tr><td class="nw">${fmD(j.date)}</td><td>${esc(j.no||'')}</td><td>${esc(j.desc||'')}<br><small class="mute">${(j.lines||[]).map(l=>glFmtAcc(AC[l.a])).filter(Boolean).slice(0,4).join(' · ')}</small></td><td class="n">${fm(sum(j.lines||[],l=>num(l.dr)))}</td><td><button class="btn s" data-a="jvopen" data-id="${esc(j.id)}">${ro?'View':'Open'}</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mute">No manual journals in these dates.</p>')};
function jvBox(r){const ro=!(canKey()&&!isClerk()),isNew=!r||!r.id,j=Object.assign({date:today(),desc:'',lines:[{a:'',dr:'',cr:''},{a:'',dr:'',cr:''}]},r?clean(r):{}),AC=glAccounts().filter(a=>!GLCTRL.has(a.k)&&a.k!=='reBf');F={t:'jvbox',rec:j};
 const opts=v=>`<option value="">— account —</option>`+Object.keys(GLSEC).map(sec=>`<optgroup label="${GLSEC[sec]}">${AC.filter(a=>a.sec===sec).map(a=>`<option value="${esc(a.k)}" ${a.k===v?'selected':''}>${esc(a.code)} ${esc(a.name)}</option>`).join('')}</optgroup>`).join('');
 const line=(l,i)=>`<tr data-jl="${i}"><td><select class="jva" ${ro?'disabled':''}>${opts(l.a)}</select><input class="jvd" placeholder="Line note (optional)" value="${esc(l.note||'')}" ${ro?'disabled':''} style="margin-top:4px"></td><td><input class="jvdr" type="number" step="any" value="${l.dr||''}" ${ro?'disabled':''} style="max-width:120px"></td><td><input class="jvcr" type="number" step="any" value="${l.cr||''}" ${ro?'disabled':''} style="max-width:120px"></td><td>${ro?'':`<button type="button" class="btn s" data-a="jvrm" data-i="${i}" title="Remove line">✕</button>`}</td></tr>`;
 $('#mf').innerHTML=`<h3>${isNew?'New journal':'Journal '+esc(j.no||'')}</h3><div class="fg"><label class="f"><span>Date</span><input type="date" id="jvdate" value="${esc(j.date)}" ${ro?'disabled':''}></label><label class="f full"><span>Description</span><input id="jvdesc" value="${esc(j.desc||'')}" placeholder="e.g. December accrued electricity" ${ro?'disabled':''}></label></div>
 <div class="tw"><table><thead><tr><th>Account</th><th>Debit</th><th>Credit</th><th></th></tr></thead><tbody id="jvlines">${(j.lines||[]).map(line).join('')}</tbody><tfoot><tr class="tot"><td>Total <span id="jvdiff" class="mute"></span></td><td id="jvtdr" class="n"></td><td id="jvtcr" class="n"></td><td></td></tr></tfoot></table></div>
 ${ro?'':'<button type="button" class="btn s" data-a="jvadd" style="margin-top:6px">+ Add line</button>'}
 <p class="note">Debits must equal credits. Trade receivables and payables can’t be used here — use credit / debit notes or payments so customer and supplier balances stay right.</p>
 <div class="mb"><button type="button" class="btn" data-a="close">${ro?'Close':'Cancel'}</button>${!ro&&!isNew?'<button type="button" class="btn" data-a="jvdel">Delete</button>':''}${ro?'':'<button type="button" class="btn p" data-a="jvsave">Save journal</button>'}</div>`;$('#modal').hidden=false;jvTot()}
function jvRead(){return [...document.querySelectorAll('#jvlines tr[data-jl]')].map(tr=>({a:tr.querySelector('.jva').value,note:tr.querySelector('.jvd').value.trim(),dr:r2(num(tr.querySelector('.jvdr').value)),cr:r2(num(tr.querySelector('.jvcr').value))}))}
function jvTot(){const L0=jvRead(),dr=r2(sum(L0,l=>l.dr)),cr=r2(sum(L0,l=>l.cr)),e=$('#jvdiff');if(!e)return;$('#jvtdr').textContent=fm(dr);$('#jvtcr').textContent=fm(cr);e.textContent=Math.abs(dr-cr)<0.005?(dr?'— balanced ✓':''):'— out by '+fm(r2(dr-cr));e.className=Math.abs(dr-cr)<0.005?'g':'r'}
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#jvlines'))jvTot()});
document.addEventListener('change',e=>{const x=e.target;if(x.id==='glsel'){Q.glAcc=x.value;render()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;if(!/^(gl|tb|jv|coa)/.test(a))return;
 if(a==='glacc'){Q.glAcc=b.dataset.k;return go('gl')}
 if(a==='glsrc'){return glSrcOpen(b.dataset.id)}
 if(a==='jvtab'){Q.jvTab=b.dataset.v;return render()}
 if(a==='jvopen'){const r=byId(b.dataset.id);if(r)jvBox(r);return}
 if(a==='glcsv'||a==='tbcsv'){const AC=glAccounts(),M={};AC.forEach(x=>M[x.k]=x);const J=glJournals(to);let rows;
  if(a==='glcsv'){const k=Q.glAcc,ac=M[k];rows=[['Date','Source','Ref','Description','Debit','Credit']];J.forEach(j=>{if(j.date<from||j.date>to)return;j.lines.forEach(l=>{if(l.a===k)rows.push([j.date,j.src,j.ref,j.desc,l.dr||'',l.cr||''])})});saveFile(fn(co)+' ledger '+(ac?ac.code+' '+ac.name:'')+'.csv',new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))}
  else{const B=glBal(J,'',to),Bp=glBal(J,from,to);rows=[['Code','Account','Type','Debit','Credit']];AC.forEach(x=>{const v=x.sec==='I'||x.sec==='X'?num(Bp[x.k]):num(B[x.k]);if(Math.abs(v)>0.004)rows.push([x.code,x.name,GLSEC[x.sec],v>0?v.toFixed(2):'',v<0?(-v).toFixed(2):''])});saveFile(fn(co)+' trial balance '+to+'.csv',new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))}return}
 if(SUSP||!canKey()||isClerk())return;
 if(a==='jvnew')return jvBox(null);
 if(a==='jvadd'){const L0=jvRead();L0.push({a:'',dr:'',cr:''});F.rec.lines=L0;F.rec.date=$('#jvdate').value;F.rec.desc=$('#jvdesc').value;return jvBox(F.rec.id?Object.assign(byId(F.rec.id)||{},F.rec):Object.assign({},F.rec,{id:undefined}))}
 if(a==='jvrm'){const L0=jvRead();L0.splice(+b.dataset.i,1);F.rec.lines=L0.length?L0:[{a:'',dr:'',cr:''}];F.rec.date=$('#jvdate').value;F.rec.desc=$('#jvdesc').value;return jvBox(F.rec.id?Object.assign(byId(F.rec.id)||{},F.rec):Object.assign({},F.rec,{id:undefined}))}
 if(a==='jvdel'){const r=F&&F.rec&&byId(F.rec.id);if(r)confirmBox(`Delete journal ${r.no}?`,async()=>{await del(r.id);closeM();render()});return}
 if(a==='jvsave'){const L0=jvRead().filter(l=>l.a||l.dr||l.cr),d=$('#jvdate').value,desc=$('#jvdesc').value.trim();
  if(!d)return toast('Choose the date');if(L0.length<2)return toast('A journal needs at least two lines');if(L0.some(l=>!l.a))return toast('Choose an account on every line');
  if(L0.some(l=>l.dr<0||l.cr<0||(l.dr&&l.cr)||(!l.dr&&!l.cr)))return toast('Each line needs either a debit or a credit (not both, not negative)');if(L0.some(l=>GLCTRL.has(l.a)))return toast('Trade receivables / payables can’t be used in a journal');
  const dr=r2(sum(L0,l=>l.dr)),cr=r2(sum(L0,l=>l.cr));if(Math.abs(dr-cr)>=0.005)return toast('Debits ('+fm(dr)+') and credits ('+fm(cr)+') must be equal');
  const old=F.rec.id?byId(F.rec.id):null,rec=Object.assign(old?clean(old):{t:'jv',co,id:uid(),no:jvNo(d)},{date:d,desc,lines:L0.map(l=>Object.assign({a:l.a},l.dr?{dr:l.dr}:{cr:l.cr},l.note?{note:l.note}:{}))});
  try{await put(rec)}catch(err){return}closeM();toast('Journal '+rec.no+' saved');return render()}
 if(a==='coaedit'){Q.coaEd=true;return render()}
 if(a==='coacancel'){Q.coaEd=false;return render()}
 if(a==='coasave'){const C=Object.assign({},sets().coa||{});document.querySelectorAll('[data-coac]').forEach(i=>{const k=i.dataset.coac;C[k]=Object.assign({},C[k]||{},{code:i.value.trim()})});document.querySelectorAll('[data-coan]').forEach(i=>{const k=i.dataset.coan;if(i.value.trim())C[k]=Object.assign({},C[k]||{},{name:i.value.trim()})});
  const codes=glAccounts().map(x=>(C[x.k]&&C[x.k].code)||x.code).filter(Boolean);if(new Set(codes).size<codes.length)return toast('Two accounts have the same code');
  try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),coa:C}))}catch(err){return}Q.coaEd=false;toast('Chart of accounts saved');return render()}
 if(a==='coaadd'){F={t:'coaadd'};$('#mf').innerHTML=`<h3>Add an account</h3><div class="fg"><label class="f"><span>Code</span><input id="coanc" placeholder="e.g. 6450"></label><label class="f"><span>Type</span><select id="coans">${Object.entries(GLSEC).map(([k,v])=>`<option value="${k}" ${k==='X'?'selected':''}>${v}</option>`).join('')}</select></label><label class="f full"><span>Name</span><input id="coann" placeholder="e.g. Bad debts written off"></label></div><p class="note">Use it in journal entries. Assets and liabilities you add show on the balance sheet as other assets / liabilities; income and expenses on the P&amp;L.</p><div class="mb"><button type="button" class="btn" data-a="close">Cancel</button><button type="button" class="btn p" data-a="coaaddok">Add account</button></div>`;$('#modal').hidden=false;return}
 if(a==='coaaddok'){const code=$('#coanc').value.trim(),name=$('#coann').value.trim(),sec=$('#coans').value;if(!name)return toast('Key in the account name');if(code&&glAccounts().some(x=>x.code===code))return toast('That code is already used');
  const C=Object.assign({},sets().coa||{});C['c:'+uid()]={code,name,sec};try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),coa:C}))}catch(err){return}closeM();toast(name+' added');return render()}});
Object.assign(HELP,{coa:['All the accounts in your books.',['Tap an account to see its ledger.','<b>Edit codes &amp; names</b> lets you renumber accounts to match your accountant’s chart; press <b>Save</b>.','<b>+ Add account</b> adds your own account (e.g. Bad debts written off) to use in journal entries.']],
 gl:['Every entry on one account.',['Choose the account and the dates at the top.','Each line shows where it came from — tap the reference to open the invoice, bill or expense.','Press <b>CSV</b> to give it to your accountant.']],
 tb:['All accounts with their debit and credit balances.',['Choose the dates at the top: balance sheet accounts are as at the To date, income and expenses for the period.','It must show <b>Debits = credits ✓</b> and <b>Agrees with the balance sheet ✓</b>.','Press <b>CSV</b> for your auditor.']],
 jv:['Manual journals for entries no document covers.',['Press <b>+ New journal</b>, pick the date and a description.','Add a line per account with its debit or credit — the totals must be equal.','Press <b>Save journal</b>. The <b>Day book</b> tab lists every journal made from your documents too.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — general ledger (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
