"""Adds Supplier Statement Match (upload or paste a supplier's statement; every line matched with our bills and
payments, and the balance difference explained) to a copy of index.html. Matching: stmtmatch.js.
   python3 tools/add_smatch.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep('<script src="qrcode.js"></script>', '<script src="qrcode.js"></script>\n<script src="stmtmatch.js?v=1"></script>')
rep("['sstmt','Supplier Statement']", "['sstmt','Supplier Statement'],['smatch','Supplier Statement Match']")
rep("'cstmt','sstmt']", "'cstmt','sstmt','smatch']")
# buttons on the Supplier Statement page
rep('<button class="btn" data-a="stpdf" data-kind="${kind}">PDF</button>',
    '${kind===\'ap\'?`<button class="btn" data-a="go" data-v="smatch" data-q="${esc(name)}">Match their statement</button>`:\'\'}<button class="btn" data-a="stpdf" data-kind="${kind}">PDF</button>')
rep("return head(title,sel,false)+`<p class=\"mute\" style=\"margin-top:-8px\">",
    "return head(title,sel+(kind==='ap'?'<button class=\"btn\" data-a=\"go\" data-v=\"smatch\" data-q=\"\">Match a supplier\\'s statement</button>':''),false)+`<p class=\"mute\" style=\"margin-top:-8px\">")

code = r'''
/* ---------- Supplier Statement Match: a supplier's statement against our bills and payments (matching: stmtmatch.js) ---------- */
let SM={name:'',rows:[],cols:[],map:null};
function smGuess(){const h=SM.cols.map(x=>String(x).toLowerCase().trim()),f=(re,not)=>h.findIndex((x,i)=>re.test(x)&&!(not||[]).includes(i));
 const date=Math.max(0,f(/date|tarikh/)),ref=f(/ref|doc(ument)?\s*no|inv(oice)?\s*no|^no\.?$|number|^bil|^doc/,[date]),desc=f(/desc|detail|particular|remark|keterangan|transaction|type|narrat/,[date,ref]);
 const dr=f(/debit|^dr\.?$|invoice amount|charges/,[date,ref,desc]),cr=f(/credit|^cr\.?$|payment|paid|receipt/,[date,ref,desc,dr]);
 const amt=dr<0&&cr<0?f(/amount|amaun|^amt/,[date,ref,desc]):-1,bal=f(/balance|baki/,[date,ref,desc,dr,cr,amt]);return {date,ref,desc,dr,cr,amt,bal}}
function smLines(){const m=SM.map;if(!m)return [];const cell=(r,k)=>m[k]>=0?String(r[m[k]]??'').trim():'';
 return SM.rows.map((r,i)=>{const d=bankDate(cell(r,'date')),ref=cell(r,'ref'),desc=cell(r,'desc');let dr=0,cr=0;
  if(m.amt>=0){const a=bankAmt(cell(r,'amt'));if(a>=0)dr=a;else cr=-a}else{dr=Math.abs(bankAmt(cell(r,'dr')));cr=Math.abs(bankAmt(cell(r,'cr')))}
  const bt=cell(r,'bal'),bf=/\bb\/?f\b|brought\s*forward|opening|balance\s*forward|baki\s*(awal|dibawa)/i.test(desc+' '+ref);
  return {i,d,ref,desc,dr:r2(dr),cr:r2(cr),bal:bt!==''?bankAmt(bt):null,bf}}).filter(x=>x.d&&(x.dr>0.004||x.cr>0.004||x.bf))}
// Rows pasted from Excel are tab-separated: split on tabs only, so 8,520.00 stays one number. Files go through the CSV reader.
function smParse(text){text=String(text||'').replace(/^\uFEFF/,'');const first=(text.split(/\r?\n/).find(x=>x.trim())||'');
 if(!first.includes('\t'))return bankParseCSV(text);return text.split(/\r?\n/).map(r=>r.split('\t').map(c=>c.trim().replace(/^"(.*)"$/,'$1'))).filter(r=>r.some(c=>c))}
function smLoad(text,name){const all=smParse(text);if(all.length<2)return toast('No rows found — include the heading row');
 let hi=all.findIndex(r=>r.some(c=>/date|tarikh/i.test(c))&&r.length>=3);if(hi<0)hi=0;
 SM={name,cols:all[hi].map(c=>String(c).trim()),rows:all.slice(hi+1),map:null};SM.map=smGuess();if(!smLines().length)toast('Rows loaded — please choose the right columns');render()}
const smBills=sup=>L('pur').filter(p=>p.sup===sup).map(p=>({id:p.id,no:p.no||'',date:p.date,tot:pc(p).tot,pays:p.pays||[]}));
function smRun(){const sup=Q.smatch||'',r=STM.match(smLines(),smBills(sup)),ours=r.t0?ledger('ap',sup,r.f0,r.t0).close:0,gap=r2(r.supClose-ours);return Object.assign(r,{sup,ours,gap,unx:r2(gap-r.ex.total)})}
const SM_PILL={ok:'<span class="pill g">✓ Matched</span>',prob:'<span class="pill g">✓ Probably</span>',diff:'<span class="pill w">Amount differs</span>',miss:'<span class="pill r">Not in our books</span>',cn:'<span class="pill w">Credit note</span>',mpay:'<span class="pill w">Payment not in our books</span>',bf:'<span class="pill">Brought forward</span>'};
const smWhy=l=>l.k==='ok'&&l.pay?`Our payment of ${fmD(l.pay.d)} for bill ${l.bill.no||''}`:l.k==='ok'?`Bill ${l.bill.no}`:l.k==='prob'?`Bill ${l.bill.no||'(no number)'} of ${fmD(l.bill.date)} — same amount; the reference differs`:l.k==='diff'?`Bill ${l.bill.no} is ${RM(l.bill.tot)} in our books — ${RM(Math.abs(l.df))} ${l.df>0?'more':'less'} on the statement`:l.k==='miss'?'The supplier invoiced this; there is no bill for it in our books':l.k==='cn'?'A credit from the supplier that is not in our books — lower the bill it belongs to':l.k==='mpay'?'The supplier shows a payment we have not recorded'+(l.payFor?` — probably for bill ${l.payFor.no||''}`:''):'Opening balance on the statement'+(l.bal!=null?' '+RM(l.bal):'');
V.smatch=()=>{const can=canKey()&&!isClerk(),sup=Q.smatch||'',names=stmtNames('ap');
 const sel=`<label class="f" style="min-width:240px;margin:0"><span>Supplier</span><select id="smsup"><option value="">— choose a supplier —</option>${names.map(n=>`<option value="${esc(n)}" ${n===sup?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`;
 const up=`<div class="card" style="max-width:760px"><p style="margin-top:0"><b>Check a supplier's statement against your books.</b> Every line is matched with your bills and payments, and the difference in balance is explained.</p>
 <ol class="mute" style="margin:0 0 12px;padding-left:20px"><li>Choose the supplier above.</li><li>Upload their statement as <b>CSV</b> (Excel: File → Save As → CSV), or copy the rows in Excel — with the heading row — and paste them below. A PDF statement needs to be exported to Excel first.</li><li>Nothing is saved until you press a button.</li></ol>
 <label class="btn p" style="display:inline-flex;align-items:center">⬆ Upload statement (.csv)<input type="file" id="smfile" accept=".csv,text/csv,.txt" hidden></label>
 <details style="margin-top:10px"><summary style="cursor:pointer">Or paste rows from Excel</summary><textarea id="smpaste" rows="6" style="width:100%;margin-top:6px;font-family:inherit" placeholder="Date	Reference	Description	Debit	Credit	Balance"></textarea><button class="btn" data-a="smpaste" style="margin-top:6px">Use pasted rows</button></details></div>`;
 if(!sup||!SM.rows.length)return head('Supplier Statement Match',sel,false)+(sup?'':'<p class="mute" style="margin-top:-6px">Choose the supplier first.</p>')+up;
 const m=SM.map,opt=(k,none)=>`<select data-smmap="${k}">${none?`<option value="-1"${m[k]<0?' selected':''}>— none —</option>`:''}${SM.cols.map((c,i)=>`<option value="${i}"${m[k]===i?' selected':''}>${esc(c||'Column '+(i+1))}</option>`).join('')}</select>`;
 const r=smRun(),sg=v=>(v>0.004?'+ ':v<-0.004?'− ':'')+RM(Math.abs(v));
 const act=l=>!can?'':l.k==='miss'?`<button class="btn p" data-a="smbill" data-i="${l.i}">Add bill</button>`:l.k==='mpay'&&l.payFor?`<button class="btn p" data-a="smpay" data-i="${l.i}">Record payment</button>`:(l.k==='diff'||l.k==='prob')&&l.bill?`<button class="btn" data-a="edit" data-id="${esc(l.bill.id)}">Open bill</button>`:'';
 const rows=r.X.map(l=>`<tr><td class="nw">${fmD(l.d)}</td><td>${esc(l.ref)}</td><td>${esc(l.desc)}</td><td class="n">${l.dr?fm(l.dr):''}</td><td class="n">${l.cr?fm(l.cr):''}</td><td>${SM_PILL[l.k]||''}<br><small class="mute">${esc(smWhy(l))}</small></td><td>${act(l)}</td></tr>`).join('');
 const only=[...r.ourBills.map(b=>`<tr><td class="nw">${fmD(b.date)}</td><td>${esc(b.no||'(no number)')}</td><td>Bill in our books</td><td class="n">${fm(b.tot)}</td><td class="n"></td><td><span class="pill w">Not on their statement</span><br><small class="mute">Ask the supplier, or check it was entered under the right supplier</small></td><td>${can?`<button class="btn" data-a="edit" data-id="${esc(b.id)}">Open bill</button>`:''}</td></tr>`),
  ...r.ourPays.map(p=>`<tr><td class="nw">${fmD(p.d)}</td><td>${esc(p.r||p.bill.no||'')}</td><td>Our payment for bill ${esc(p.bill.no||'')}</td><td class="n"></td><td class="n">${fm(p.a)}</td><td><span class="pill">Not on their statement yet</span><br><small class="mute">Usually still on its way to the supplier</small></td><td></td></tr>`)].join('');
 const ex=[['Invoices on their statement, not in our books',r.ex.miss],['Amount differences on the same bill',r.ex.diff],['Credit notes not in our books',-r.ex.cn],['Payments not in our books',-r.ex.mpay],['Our bills not on their statement',-r.ex.ourBills],['Our payments not on their statement yet',r.ex.ourPays]].filter(x=>Math.abs(x[1])>0.004);
 return head('Supplier Statement Match',sel+'<button class="btn" data-a="smcsv">Download (CSV)</button><button class="btn" data-a="smclear">Upload another statement</button>',false)
 +`<div class="card" style="margin-bottom:12px"><b>${esc(SM.name)}</b> · ${r.X.length} lines · ${fmD(r.f0)} – ${fmD(r.t0)} · <span class="g">✓ ${r.n.ok} matched</span> · <b>${r.n.check} to check</b>${r.ourBills.length+r.ourPays.length?` · ${r.ourBills.length+r.ourPays.length} only in our books`:''}
 <div style="display:grid;grid-template-columns:repeat(3,auto);gap:4px 28px;margin:10px 0;justify-content:start"><span class="mute">${esc(r.sup)} says you owe</span><span class="mute">Our books on ${fmD(r.t0)}</span><span class="mute">Difference</span><b>${RM(r.supClose)}</b><b>${RM(r.ours)}</b><b class="${Math.abs(r.gap)>0.004?'r':'g'}">${RM(r.gap)}</b></div>
 ${Math.abs(r.gap)>0.004||ex.length?`<table style="max-width:560px"><tbody>${ex.map(x=>`<tr><td>${x[0]}</td><td class="n">${sg(x[1])}</td></tr>`).join('')}<tr><td><b>${Math.abs(r.unx)>0.004?'Still unexplained — check the opening balance and older items':'Fully explained'}</b></td><td class="n"><b>${Math.abs(r.unx)>0.004?RM(r.unx):'✓'}</b></td></tr></tbody></table>`:'<span class="g">The balances agree.</span>'}
 <details style="margin-top:8px"><summary class="mute" style="cursor:pointer">Columns not right? Choose them here</summary><div class="acts" style="margin-top:8px;flex-wrap:wrap;gap:8px"><label>Date ${opt('date')}</label><label>Reference ${opt('ref',1)}</label><label>Description ${opt('desc',1)}</label><label>Invoiced (debit) ${opt('dr',1)}</label><label>Paid / credit ${opt('cr',1)}</label><label>Or one amount column ${opt('amt',1)}</label><label>Balance ${opt('bal',1)}</label></div></details></div>`
 +`<div class="tw"><table><thead><tr><th>Date</th><th>Reference</th><th>Description</th><th class="n">Invoiced</th><th class="n">Paid / credit</th><th>In our books</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
 +(only?`<h2>In our books, not on their statement</h2><div class="tw"><table><thead><tr><th>Date</th><th>Reference</th><th>What</th><th class="n">Bill</th><th class="n">Payment</th><th>Status</th><th></th></tr></thead><tbody>${only}</tbody></table></div>`:'')
 +`<p class="note">Bills match on the reference (INV-0101, INV 101 and 101 count as the same), or on the same amount within 10 days. Payments match on the same amount within 7 days. <b>Add bill</b> opens a filled-in supplier bill to check and save; <b>Record payment</b> adds the payment to the bill it names. The statement itself is not stored.</p>`};
document.addEventListener('change',async e=>{const x=e.target;if(!x)return;
 if(x.id==='smsup'){Q.smatch=x.value;return render()}
 if(x.id==='smfile'&&x.files&&x.files[0]){const f=x.files[0];if(f.size>8e6)return toast('That file is too big (max 8 MB)');if(/\.xlsx?$/i.test(f.name))return toast('Please save the statement as CSV first (Excel: File → Save As → CSV), or paste the rows');return smLoad(await f.text(),f.name)}
 if(x.dataset&&x.dataset.smmap){SM.map[x.dataset.smmap]=+x.value;if(x.dataset.smmap==='amt'&&+x.value>=0){SM.map.dr=-1;SM.map.cr=-1}render()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^sm(paste|clear|bill|pay|csv)$/.test(b.dataset.a))return;const a=b.dataset.a;
 if(a==='smpaste')return smLoad(($('#smpaste')||{}).value||'','Pasted rows');
 if(a==='smclear'){SM={name:'',rows:[],cols:[],map:null};return render()}
 const r=smRun();
 if(a==='smcsv'){const st={ok:'Matched',prob:'Probably matched',diff:'Amount differs',miss:'Not in our books',cn:'Credit note not in our books',mpay:'Payment not in our books',bf:'Brought forward'};
  const csv='\uFEFF'+[['Date','Reference','Description','Invoiced (RM)','Paid / credit (RM)','Result','Details'].join(','),...r.X.map(l=>[fmD(l.d),l.ref,l.desc,l.dr?l.dr.toFixed(2):'',l.cr?l.cr.toFixed(2):'',st[l.k]||'',smWhy(l)].map(csvCell).join(',')),
   ...r.ourBills.map(x=>[fmD(x.date),x.no,'Bill in our books',num(x.tot).toFixed(2),'','Not on their statement',''].map(csvCell).join(',')),...r.ourPays.map(p=>[fmD(p.d),p.r||p.bill.no||'','Our payment',' ',p.a.toFixed(2),'Not on their statement yet',''].map(csvCell).join(',')),'',
   ['Supplier says we owe','','','','',r.supClose.toFixed(2),''].map(csvCell).join(','),['Our books','','','','',r.ours.toFixed(2),''].map(csvCell).join(','),['Difference','','','','',r.gap.toFixed(2),''].map(csvCell).join(','),['Still unexplained','','','','',r.unx.toFixed(2),''].map(csvCell).join(',')].join('\r\n');
  return saveFile(fn(co)+' '+fn(r.sup)+' statement match '+r.t0+'.csv',new Blob([csv],{type:'text/csv'}))}
 if(SUSP||!canKey()||isClerk())return toast('Only the owner or accountant log-in can change the books');
 const l=r.X.find(y=>y.i===+b.dataset.i);if(!l)return;
 if(a==='smbill'&&l.k==='miss')return openForm('pur',{sup:r.sup,no:l.ref,date:l.d,items:[{desc:l.desc||'As per supplier statement',qty:1,price:l.dr}],tax:0});
 if(a==='smpay'&&l.k==='mpay'&&l.payFor){const p=byId(l.payFor.id);if(!p)return;b.disabled=true;
  try{await put(Object.assign({},p,{pays:[...(p.pays||[]),{d:l.d,a:r2(l.cr),m:'Bank transfer',r:'Supplier statement: '+String(l.ref||l.desc).slice(0,60)}]}));toast('Payment of RM '+fm(l.cr)+' recorded on bill '+(p.no||''));render()}catch(err){b.disabled=false;toast('Could not save: '+(err&&err.message||err))}}});
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — Supplier Statement Match (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
