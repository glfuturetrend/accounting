"""Sales orders: quotation → sales order → delivery order (DO) → invoice.
- New document "Sales order" (SO-yymm-###): customer, customer's PO no., delivery date, items, SST, currency.
- Quotations get "Make sales order" (the quotation becomes Accepted and remembers the SO).
- A sales order gets "Make DO" (only the quantities not yet delivered) and "Make invoice" (what is not yet invoiced).
- Its status follows by itself: Open → Partly delivered → Delivered → Invoiced (or Cancelled by hand), with the
  delivered and invoiced amounts. DOs and invoices made from it remember it; a DO's invoice keeps the SO link.
   python3 tools/add_so.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]; preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s; n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

# form
i = s.index(" quo:{title:'Quotation',f:[")
rep(" quo:{title:'Quotation',f:[", " so:{title:'Sales order',f:[['no','Sales order no. (blank = auto)'],['date','Date','date'],['fc','Currency (blank = RM)','select',FXCURS],['fr','Exchange rate: RM for 1 unit (Bank Negara, filled in)','number'],['cust','Customer','text','dl-cust'],['cpo','Customer’s PO no.'],['dlv','Deliver by (date)','date'],['soCancel','Cancelled','select',['','Cancelled']],['tax','SST %','number'],['items','Items','items'],['note','Notes / terms','textarea']],d:()=>({date:today(),tax:0,items:[{qty:1}]})},\n quo:{title:'Quotation',f:[")
rep("FXDOCS=['sale','quo','cn','dn','pur','po']", "FXDOCS=['sale','quo','so','cn','dn','pur','po']")
# numbering / checks
rep("if(t==='quo'){if(!v.cust)return need('cust','Customer is required');",
    "if(t==='so'){if(!v.cust)return need('cust','Customer is required');if(!(v.items||[]).some(i=>String(i.desc||'').trim()))return toast('Add at least one item');if(!v.no){v.no=nextNo('so','SO',v.date);autoNo='SO'}if(L('so').some(x=>x.no===v.no&&x.id!==v.id))return toast('Sales order number already used')}\n  if(t==='quo'){if(!v.cust)return need('cust','Customer is required');")
# quotation becomes Accepted when its SO is saved
rep("if(t==='sale'&&v.quo){const q=L('quo').find(x=>x.no===v.quo);",
    "if(t==='so'&&v.quo){const q=L('quo').find(x=>x.no===v.quo);if(q&&!['Invoiced','Accepted'].includes(q.status)||q&&!q.so)try{await put(Object.assign({},q,{status:q.status==='Invoiced'?'Invoiced':'Accepted',so:v.no}),{quiet:true})}catch(e){}}\n  if(t==='sale'&&v.quo){const q=L('quo').find(x=>x.no===v.quo);")
# DO → invoice keeps the SO
rep("else if(a==='do2inv'&&r){openForm('sale',{cust:r.cust,", "else if(a==='do2inv'&&r){openForm('sale',{...(r.so?{so:r.so}:{}),cust:r.cust,")
# quotation list: Make sales order
rep("x:r=>acts(r,r.status==='Invoiced'?'':`<button class=\"btn s\" data-a=\"q2inv\" data-id=\"${esc(r.id)}\">Make invoice</button>`)}];",
    "x:r=>acts(r,r.status==='Invoiced'?'':`${r.so?go('sorders',r.so)+' ':`<button class=\"btn s\" data-a=\"q2so\" data-id=\"${esc(r.id)}\">Make sales order</button> `}<button class=\"btn s\" data-a=\"q2inv\" data-id=\"${esc(r.id)}\">Make invoice</button>`)}];")
# menu, page names
rep("['sell','🧾','Sales',['quotes','dos','sales',", "['sell','🧾','Sales',['quotes','sorders','dos','sales',")
m = re.search(r"\['quotes','Quotations'\],", s); assert m
s = s[:m.end()] + "['sorders','Sales Orders']," + s[m.end():]

code = r"""
/* ---------- Sales orders: quotation → sales order → DO → invoice ---------- */
const soKey=i=>String(i.desc||'').trim().toLowerCase();
function soProg(r){const so=r.no,lines=(r.items||[]).filter(i=>String(i.desc||'').trim()),D=L('tdo').filter(x=>x.so===so&&x.status!=='Cancelled'),S=L('sale').filter(x=>x.so===so&&!x.cancelled);
 const got=(docs)=>{const m={};docs.forEach(d=>(d.items||[]).forEach(i=>{const k=soKey(i);m[k]=(m[k]||0)+num(i.qty)}));return m};
 const dm=got(D),im=got(S),rest=(m)=>lines.map(i=>({...i,qty:Math.max(0,r2(num(i.qty)-(m[soKey(i)]||0)))})).filter(i=>i.qty>0);
 // take each line's quantity once, in order (two lines with the same name share what was delivered)
 const left=m=>{const mm={...m};return lines.map(i=>{const k=soKey(i),q=num(i.qty),u=Math.min(q,mm[k]||0);mm[k]=r2((mm[k]||0)-u);return {...JSON.parse(JSON.stringify(i)),qty:r2(q-u)}}).filter(i=>i.qty>0)};
 const tot=cnc(r).tot,inv=r2(sum(S,x=>sc(x).tot)),toDeliver=left(dm),toInvoice=left(im);
 const st=r.soCancel==='Cancelled'?'Cancelled':!toInvoice.length&&S.length||tot>0&&inv>=tot-0.01?'Invoiced':!toDeliver.length&&D.length?'Delivered':D.length?'Partly delivered':S.length?'Partly invoiced':'Open';
 return {st,D,S,inv,tot,toDeliver,toInvoice}}
const SOPILL={Open:'w','Partly delivered':'w','Partly invoiced':'w',Delivered:'v',Invoiced:'g',Cancelled:'r'};
V.sorders=()=>{const P=new Map(L('so').map(r=>[r.id,soProg(r)])),rows=filt(L('so').filter(s=>inP(s.date)||!['Invoiced','Cancelled'].includes(P.get(s.id).st))).sort(byNo),open=L('so').filter(x=>!['Invoiced','Cancelled'].includes(P.get(x.id).st));
 const cols=[{h:'Sales order',cl:()=>'nw',v:r=>r.no,x:r=>`<button class="lk" data-a="edit" data-id="${esc(r.id)}">${esc(r.no)}</button>${r.quo?`<br><small class="mute">from ${esc(r.quo)}</small>`:''}`},{h:'Date',cl:()=>'nw',v:r=>r.date},{h:'Customer',v:r=>r.cust,x:r=>esc(r.cust)+(r.cpo?`<br><small class="mute">PO ${esc(r.cpo)}</small>`:'')},{h:'Deliver by',cl:r=>r.dlv&&r.dlv<today()&&!['Delivered','Invoiced','Cancelled'].includes(P.get(r.id).st)?'w nw':'nw',v:r=>r.dlv||''},
  {h:'Total',n:1,sum:1,v:r=>P.get(r.id).tot},{h:'Invoiced',n:1,sum:1,v:r=>P.get(r.id).inv},
  {h:'Status',v:r=>P.get(r.id).st,x:r=>{const p=P.get(r.id);return `<span class="pill ${SOPILL[p.st]||''}">${esc(p.st)}</span>${p.D.length?'<br><small>'+p.D.map(d=>go('dos',d.no)).join(' ')+'</small>':''}${p.S.length?'<br><small>'+p.S.map(x=>go('sales',x.no)).join(' ')+'</small>':''}`}},
  {h:'',v:()=>'',x:r=>{const p=P.get(r.id);return acts(r,['Invoiced','Cancelled'].includes(p.st)?'':`${p.toDeliver.length?`<button class="btn s" data-a="so2do" data-id="${esc(r.id)}">Make DO</button> `:''}${p.toInvoice.length?`<button class="btn s p" data-a="so2inv" data-id="${esc(r.id)}">Make invoice</button>`:''}`)}}];
 return listView('Sales orders','so',rows,cols,`<div class="card" style="margin-bottom:12px"><b class="${open.length?'w':''}">${open.length} open sales order${open.length===1?'':'s'}</b>${open.length?' · value '+RM(sum(open,x=>P.get(x.id).tot-P.get(x.id).inv))+' still to invoice':''}. <span class="mute">Quotation → <b>Make sales order</b> → <b>Make DO</b> for each delivery (only what is not yet delivered) → <b>Make invoice</b>. The status follows by itself.</span></div>`,'+ New sales order')};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="q2so"],[data-a="so2do"],[data-a="so2inv"]');if(!b)return;e.preventDefault();e.stopPropagation();const r=byId(b.dataset.id);if(!r)return;const a=b.dataset.a,cu=L('cust').find(x=>x.name===r.cust)||{};
 if(a==='q2so')openForm('so',{...(r.fc?{fc:r.fc,fr:r.fr}:{}),cust:r.cust,items:JSON.parse(JSON.stringify(r.items||[])),tax:r.tax,taxc:r.taxc,note:r.note,quo:r.no});
 else if(a==='so2do'){const p=soProg(r);openForm('tdo',{cust:r.cust,so:r.no,addr:cu.addr||'',items:p.toDeliver,note:(r.cpo?'Customer PO '+r.cpo+'. ':'')+(r.note||'')})}
 else if(a==='so2inv'){const p=soProg(r);openForm('sale',{...(r.fc?{fc:r.fc,fr:''}:{}),cust:r.cust,so:r.no,...(r.quo?{quo:r.quo}:{}),items:p.toInvoice,tax:r.tax,taxc:r.taxc,note:(r.cpo?'Your PO '+r.cpo+'. ':'')+(r.note||''),terms:cu.terms??30})}},true);
Object.assign(HELP,{sorders:['Sales orders — from the customer’s order to the invoice.',['Make one from a quotation (<b>Make sales order</b>) or press <b>+ New sales order</b>.','Each time you deliver, press <b>Make DO</b>: it fills in only what is not yet delivered. Change the quantities for a part delivery.','Press <b>Make invoice</b> when you bill: it fills in what is not yet invoiced.','The status follows by itself: Open, Partly delivered, Delivered, Invoiced.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
# Sales order PDF (after the templates, before the currency wrapper)
pdf = r"""
PDF.so=r=>{const c=cnc(r),cu=L('cust').find(x=>x.name===r.cust)||{};return mk('Sales Order '+r.no+' '+r.cust,'SALES ORDER',[['Sales order no.',r.no],['Date',r.date],...(r.cpo?[['Your PO no.',r.cpo]]:[]),...(r.dlv?[['Deliver by',r.dlv]]:[])],(d,y)=>{
   y=block(d,y,'ORDER FROM',[r.cust,cu.addr,[cu.phone,cu.email].filter(Boolean).join('   ')]);
   y=AT(d,{startY:y,head:[['#','Description','Category','Qty','Unit price ('+CURL()+')','Amount ('+CURL()+')']],body:itemsBody(r.items),columnStyles:itemsCols})+7;
   y=totals(d,y,[['Subtotal',fm(c.sub)],...SST.pdfRows(r,fm,cu.sstno),['Total ('+CURL()+')',fm(c.tot),1],...FXROWS()]);
   d.setFontSize(9);d.text(d.splitTextToSize((r.note?'Notes: '+r.note+'\n':'')+'Thank you for your order. This is not a tax invoice.',182),14,y+6)})};"""
anchor = "\nFXDOCS.forEach(t=>{const o=PDF[t];"
assert s.count(anchor) == 1
s = s.replace(anchor, pdf + anchor)
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — sales orders, batch / serial numbers, year-end closing (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
