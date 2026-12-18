"""Inventory like an accounting package:
- Invoice lines (sales, purchases, credit / debit notes) can name a stock item: sales take stock out, purchases put it in
  at the purchase price, credit notes bring returns back. Nothing to key twice.
- Costing: weighted average (default) or FIFO, per company. Purchases, stock-in with a cost and opening stock carry cost;
  sales, usage, builds and stock-out take cost; a built item costs what its components cost.
- Locations (warehouses): stock in / out per location, transfers between locations, on hand per location.
- Stock → Stock Valuation: quantity, unit cost and value per item as at a date (per location), costing settings.
- Stock → Stock Card: every movement of one item with running quantity, cost and value.
- Optional "Put stock value in the accounts": the balance sheet shows the stock value from the stock records, cost of
  goods goes down by the increase in stock (and up by a decrease); the general ledger, trial balance and cash flow follow.
   python3 tools/add_stock2.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

# on hand includes invoice movements (memoised per tick); per location helper
rep("const onHand=id=>{const i=byId(id);return r2(num(i&&i.open)+sum(L('smv').filter(m=>m.item===id),m=>num(m.q))-apUsed(id))};",
    "const onHand=(id,loc)=>{const i=byId(id);if(loc!==undefined)return r2(sum(stkMvAll().filter(m=>m.item===id&&stkLoc(m)===loc),m=>num(m.q)));return r2(num(i&&i.open)+sum(L('smv').filter(m=>m.item===id),m=>num(m.q))-apUsed(id)+num(invQty()[id]))};")
# stock movement list shows invoice movements too
rep("V.stockmv=()=>{const rows=filt([...L('smv'),...apUseMv()]", "V.stockmv=()=>{const rows=filt([...L('smv'),...apUseMv(),...invMv()]")
rep("{h:'Reference',v:r=>r.ref||''},{h:'Notes',v:r=>r.note||''},", "{h:'Location',v:r=>stkLocs().length>1?stkLoc(r):''},{h:'Reference',v:r=>r.ref||''},{h:'Notes',v:r=>r.note||''},")
# stock-in / out form: location, unit cost, transfer
rep("<label class=\"f\"><span>Reference (DO / invoice / job no.)</span><input name=\"ref\"></label>",
    "${stkLocs().length>1?`<label class=\"f\"><span>${kind==='tr'?'From location':'Location'}</span><select name=\"loc\">${stkLocs().map(l=>`<option>${esc(l)}</option>`).join('')}</select></label>${kind==='tr'?`<label class=\"f\"><span>To location</span><select name=\"loc2\">${stkLocs().map((l,i)=>`<option ${i===1?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`:''}`:''}${kind==='in'?'<label class=\"f\"><span>Unit cost RM (for stock value; blank = current cost)</span><input name=\"cost\" type=\"number\" step=\"any\"></label>':''}<label class=\"f\"><span>Reference (DO / invoice / job no.)</span><input name=\"ref\"></label>")
rep("const lb={in:'Stock in',out:'Stock out',adj:'Stock count adjustment'}[kind];", "const lb={in:'Stock in',out:'Stock out',adj:'Stock count adjustment',tr:'Transfer between locations'}[kind];")
rep("<button type=\"button\" class=\"btn\" data-a=\"stkmv\" data-k=\"adj\" style=\"margin-right:auto\">Count adjustment</button>",
    "<button type=\"button\" class=\"btn\" data-a=\"stkmv\" data-k=\"adj\" style=\"margin-right:auto\">Count adjustment</button>${stkLocs().length>1&&kind!=='tr'?'<button type=\"button\" class=\"btn\" data-a=\"stkmv\" data-k=\"tr\">Transfer</button>':''}")
rep("if(k!=='adj')q=Math.abs(q)*(k==='out'?-1:1);if(q<0&&onHand(it.id)+q<-1e-9)return toast('Only '+onHand(it.id)+' '+(it.uom||'')+' on hand');\n await put({t:'smv',co,item:it.id,q,kind:{in:'Stock in',out:'Stock out',adj:'Adjustment'}[k],date:f.elements.date.value||today(),ref:f.elements.ref.value.trim(),note:f.elements.note.value.trim()});",
    "const loc=f.elements.loc?f.elements.loc.value:stkLocs()[0],date=f.elements.date.value||today(),ref=f.elements.ref.value.trim(),note=f.elements.note.value.trim();\n if(k==='tr'){const l2=f.elements.loc2.value;q=Math.abs(q);if(l2===loc)return toast('Choose two different locations');if(onHand(it.id,loc)<q-1e-9)return toast('Only '+onHand(it.id,loc)+' '+(it.uom||'')+' at '+loc);const tr=ref||('TRF-'+today().replace(/-/g,'').slice(2)+'-'+uid().slice(-3).toUpperCase());\n  await put({t:'smv',co,item:it.id,q:-q,kind:'Transfer out',loc,date,ref:tr,note:'To '+l2+(note?' · '+note:''),xfer:1},{quiet:true});await put({t:'smv',co,item:it.id,q,kind:'Transfer in',loc:l2,date,ref:tr,note:'From '+loc+(note?' · '+note:''),xfer:1});closeM();return toast('Moved '+q+' '+(it.uom||'')+' to '+l2)}\n if(k!=='adj')q=Math.abs(q)*(k==='out'?-1:1);if(q<0&&onHand(it.id)+q<-1e-9)return toast('Only '+onHand(it.id)+' '+(it.uom||'')+' on hand');\n const cst=f.elements.cost&&f.elements.cost.value!==''?num(f.elements.cost.value):null;\n await put(Object.assign({t:'smv',co,item:it.id,q,kind:{in:'Stock in',out:'Stock out',adj:'Adjustment'}[k],date,ref,note},stkLocs().length>1?{loc}:{},cst!==null?{cost:cst}:{}));")
# item: selling price + default location
rep("['cost','Unit cost RM (optional)','number'],", "['cost','Unit cost RM (opening stock and default cost)','number'],['price','Selling price RM (fills in on invoices)','number'],")
# invoice lines: pick a stock item
rep("function itemRow(i){i=i||{};return `<tr><td><input name=\"i_desc\" value=\"${esc(i.desc)}\" placeholder=\"Description\" aria-label=\"Description\"></td>",
    "function itemRow(i){i=i||{};return `<tr><td><input name=\"i_desc\" value=\"${esc(i.desc)}\" placeholder=\"Description\" aria-label=\"Description\">${stkLineOn()?`<select name=\"i_item\" class=\"i_item\" aria-label=\"Stock item\" style=\"margin-top:4px;font-size:13px\">${itemOpts(i.item||'','— not a stock item —')}</select>`:''}</td>")
rep("price:num(tr.querySelector('[name=i_price]').value),...((tr.querySelector('[name=i_tx]')||{}).value?{tx:tr.querySelector('[name=i_tx]').value}:{})}))",
    "price:num(tr.querySelector('[name=i_price]').value),...((tr.querySelector('[name=i_tx]')||{}).value?{tx:tr.querySelector('[name=i_tx]').value}:{}),...((tr.querySelector('[name=i_item]')||{}).value?{item:tr.querySelector('[name=i_item]').value}:{})}))")
# reports: wrap P&L and balance sheet once more (stock value in the accounts)
rep("function plCalc(f,t){return jvPL(plCalc0(f,t),f,t)}", "function plCalc(f,t){return stkPL(jvPL(plCalc0(f,t),f,t),f,t)}")
rep("function bsCalc(a){return jvBS(bsCalc0(a),a)}", "function bsCalc(a){return stkBS(jvBS(bsCalc0(a),a),a)}")
rep("...nz('Other journal adjustments',r2(-d('jvXa')+d('jvXl')+d('jvEq')))];", "...nz('(Increase) / decrease in stock',-d('stkAdj')),...nz('Other journal adjustments',r2(-d('jvXa')+d('jvXl')+d('jvEq')))];")
# general ledger: stock value journals + account
rep("cogs:['5000','Purchases / cost of goods','X','cogs'],", "cogs:['5000','Purchases / cost of goods','X','cogs'],stkchg:['5100','Change in stock value','X','cogs'],")
rep(" // manual journals\n L('jv').forEach(j=>push(", " // stock value (when stock is in the accounts): one journal per month and at the report date\n if(stkGL()){const pts=stkPoints(A);let prev=0;pts.forEach(d=>{const v=stkAdjAt(d),dv=r2(v-prev);if(Math.abs(dv)>0.004)push(d,'Stock value',d.slice(0,7),'','Change in stock value '+d.slice(0,7),dv>0?[{a:'stock',dr:dv},{a:'stkchg',cr:dv}]:[{a:'stkchg',dr:-dv},{a:'stock',cr:-dv}]);prev=v})}\n // manual journals\n L('jv').forEach(j=>push(")
# menu
rep("['stock','📦','Stock',['stock','stockmv','fab','projects']]", "['stock','📦','Stock',['stock','stockmv','stkval','stkcard','fab','projects']]")
rep("['opening','Opening Balance'],", "['opening','Opening Balance'],['stkval','Stock Valuation'],['stkcard','Stock Card'],")
rep("const okV=k=>!(k==='vault'&&!ADMIN)", "const okV=k=>!((k==='stkval'||k==='stkcard')&&!stockOn())&&!(k==='vault'&&!ADMIN)")

code = r"""
/* ================= Inventory costing, locations, invoice-linked stock ================= */
const STKSET=()=>sets().stk||{};
const stkLocs=()=>{const L0=(STKSET().locs||[]).map(x=>String(x).trim()).filter(Boolean);return L0.length?L0:['Main store']};
const stkLoc=m=>m&&m.loc&&stkLocs().includes(m.loc)?m.loc:stkLocs()[0];
const stkMethod=()=>STKSET().method==='fifo'?'fifo':'avg';
const stkGL=()=>!!STKSET().gl&&stockOn();
const stkLineOn=()=>stockOn()&&L('item').length&&F&&['sale','pur','cn','dn'].includes(F.t);
const stkSig=()=>{let n=0,u=0;['item','smv','sale','pur','cn','dn','appt'].forEach(t=>{const A=L(t);n+=A.length;A.forEach(r=>{u+=num(r.u)+(r.items?r.items.length:0)+num(r.q)+num(r.open)})});return n+'|'+u+'|'+co};
let IMC=null,IMK='';const invCache=()=>{const k=stkSig();if(IMC&&IMK===k)return IMC;IMK=k;const mv=[],add=(r,i,q,kind,src,extra)=>mv.push(Object.assign({id:'v-'+r.id+'-'+i,date:r.date,item:i.item,q,kind,ref:r.no||'',note:r.cust||r.sup||'',src,inv:1},extra||{}));
 L('sale').filter(s=>!s.ob&&!s.cancelled).forEach(s=>(s.items||[]).forEach((i,n)=>{if(i.item&&num(i.qty))add(s,Object.assign({},i,{n}),-num(i.qty),'Sold','sales invoice')}));
 L('pur').filter(p=>!p.ob).forEach(p=>(p.items||[]).forEach((i,n)=>{if(i.item&&num(i.qty))add(p,Object.assign({},i,{n}),num(i.qty),'Purchased','purchase invoice',{cost:r2(num(i.price))})}));
 L('cn').forEach(c=>(c.items||[]).forEach((i,n)=>{if(i.item&&num(i.qty))add(c,Object.assign({},i,{n}),num(i.qty),'Returned by customer','credit note')}));
 L('dn').forEach(c=>(c.items||[]).forEach((i,n)=>{if(i.item&&num(i.qty))add(c,Object.assign({},i,{n}),-num(i.qty),'Sold (debit note)','debit note')}));
 mv.forEach((m,k)=>m.id=m.id+'-'+k);const q={};mv.forEach(m=>q[m.item]=r2((q[m.item]||0)+m.q));IMC={mv,q};return IMC};
const invMv=()=>invCache().mv,invQty=()=>invCache().q;
const stkMvAll=()=>[...L('item').filter(i=>num(i.open)).map(i=>({id:'o-'+i.id,date:'0000-00-00',item:i.id,q:num(i.open),kind:'Opening stock',cost:num(i.cost),src:'opening'})),...L('smv'),...apUseMv(),...invMv()];
// Costing engine: runs every movement up to asAt in date order. Returns per item {qty,val,unit} and (with card=item id) the card lines.
const stkRank=m=>m.kind==='Built'?2:num(m.q)<0?1:0;
function stkRun(asAt,card){const A=asAt||'9999-12-31',fifo=stkMethod()==='fifo',S={},rows=[];
 const mv=stkMvAll().filter(m=>m.item&&String(m.date)<=A).sort((x,y)=>String(x.date).localeCompare(String(y.date))||stkRank(x)-stkRank(y));
 const bc={};// build cost per ref
 mv.forEach(m=>{const it=byId(m.item);if(!it)return;const s0=S[m.item]||(S[m.item]={qty:0,val:0,last:num(it.cost),lay:[]});const q=num(m.q);let c,costTot;
  const unit=()=>s0.qty>1e-9?s0.val/s0.qty:s0.last;
  if(m.xfer){c=unit();costTot=r2(q*c)}
  else if(q>0){c=m.kind==='Built'&&bc[m.ref]?bc[m.ref]/q:(m.cost!==undefined&&m.cost!==null&&m.cost!==''?num(m.cost):unit());costTot=r2(q*c);if(m.cost!==undefined||m.kind==='Built')s0.last=c;
   s0.qty=r2(s0.qty+q);s0.val=r2(s0.val+costTot);if(fifo)s0.lay.push({q,c})}
  else if(q<0){let need=-q;costTot=0;
   if(fifo){while(need>1e-9&&s0.lay.length){const L0=s0.lay[0],take=Math.min(need,L0.q);costTot+=take*L0.c;L0.q=r2(L0.q-take);need=r2(need-take);if(L0.q<=1e-9)s0.lay.shift()}if(need>1e-9)costTot+=need*s0.last}
   else costTot=-q*unit();
   costTot=r2(costTot);c=-q?costTot/-q:0;s0.qty=r2(s0.qty+q);s0.val=r2(s0.val-costTot);if(Math.abs(s0.qty)<1e-9)s0.val=0;if(fifo&&s0.qty<=1e-9)s0.lay=[];costTot=-costTot;
   if(m.src==='build'&&m.kind==='Used in build')bc[m.ref]=r2((bc[m.ref]||0)-costTot)}
  if(card&&m.item===card)rows.push(Object.assign({},m,{unit:c,amt:costTot,qty:s0.qty,val:s0.val}))});
 Object.values(S).forEach(x=>{x.unit=x.qty>1e-9?r2(x.val/x.qty):r2(x.last)});return card?{S,rows}:S}
let STKMEMO={},STKK='';const stkVal=a=>{const s0=stkSig()+'|'+stkMethod();if(s0!==STKK){STKMEMO={};STKK=s0}if(STKMEMO[a]!==undefined)return STKMEMO[a];return STKMEMO[a]=r2(sum(Object.values(stkRun(a)),x=>x.val))};
const stkVal0=()=>r2(sum(L('item'),i=>num(i.open)*num(i.cost)));
const stkAdjAt=a=>stkGL()?r2(stkVal(a)-stkVal0()):0;
function stkPoints(A){const ds=stkMvAll().map(m=>m.date).filter(d=>d&&d>'0000-00-00').sort();const out=[];if(!ds.length)return out;let m=ds[0].slice(0,7);while(m+'-01'<=A){const me=FA.dayBefore(addMon(m+'-01',1));out.push(me<A?me:A);if(me>=A)break;m=addMon(m+'-01',1).slice(0,7)}return out}
function stkBS(b,a){const v=stkAdjAt(a),o=Object.assign({},b,{X:Object.assign({},b.X||{}),stkAdj:v});if(!v)return o;o.X.stock=r2(num(o.X.stock)+v);o.assets=r2(o.assets+v);o.re=r2(o.re+v);o.eq=r2(o.eq+v);return o}
function stkPL(p,f,t){if(!stkGL())return p;const d=r2(stkAdjAt(t)-stkAdjAt(FA.dayBefore(f)));if(!d)return p;return Object.assign({},p,{cogs:r2(p.cogs-d),gp:r2(p.gp+d),net:r2(p.net+d),stkChg:d})}
// ---- Stock valuation ----
V.stkval=()=>{const a=to,S=stkRun(a),locs=stkLocs(),multi=locs.length>1,st=STKSET(),ro=!(canKey()&&!isClerk());
 const rows=L('item').slice().sort((x,y)=>itemLbl(x).localeCompare(itemLbl(y))).map(i=>({i,s:S[i.id]||{qty:0,val:0,unit:num(i.cost)}})).filter(x=>Math.abs(x.s.qty)>1e-9||Math.abs(x.s.val)>0.004);
 const tot=r2(sum(rows,x=>x.s.val)),b=bsCalc(a),X=obExtra(),v0=stkVal0(),opDiff=r2(num(X.stock)-v0);
 const set=`<div class="card" style="margin-bottom:12px"><b>Costing settings</b><div class="fg" style="margin-top:8px"><label class="f"><span>Costing method</span><select id="stkm" ${ro?'disabled':''}><option value="avg" ${stkMethod()==='avg'?'selected':''}>Weighted average</option><option value="fifo" ${stkMethod()==='fifo'?'selected':''}>FIFO (first in, first out)</option></select></label>
  <label class="f"><span>Locations / warehouses (one per line)</span><textarea id="stkl" rows="3" ${ro?'disabled':''}>${esc(locs.join('\n'))}</textarea></label>
  <label class="f full" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="stkg" ${st.gl?'checked':''} ${ro?'disabled':''} style="width:18px;height:18px;min-height:0;flex:none;margin-top:3px"><span><b>Put stock value in the accounts</b> — the balance sheet shows this stock value, and cost of goods goes down when stock goes up (and up when it goes down). The general ledger and cash flow follow. Leave off if your accountant books closing stock at year end.</span></label></div>
  ${ro?'':'<div class="acts"><button class="btn p" data-a="stksave">Save settings</button></div>'}</div>`;
 return head('Stock Valuation','<button class="btn" data-a="stkvcsv">CSV</button>',true)+`<p class="mute" style="margin-top:-8px">As at ${fmD(a)} · ${stkMethod()==='fifo'?'FIFO':'weighted average'} cost · total <b>${RM(tot)}</b>${stkGL()?` · balance sheet stock ${RM(num(b.X.stock))} <span class="${Math.abs(num(b.X.stock)-tot)<0.01?'g':'w'}">${Math.abs(num(b.X.stock)-tot)<0.01?'✓':''}</span>`:''}</p>
  ${stkGL()&&Math.abs(opDiff)>0.009?`<div class="card" style="border-left:4px solid var(--warn);margin-bottom:12px">Opening stock in <b>Opening Balance</b> is ${RM(num(X.stock))} but the stock items’ opening quantity × unit cost is ${RM(v0)} (difference ${RM(opDiff)}). Make them the same so the balance sheet stock equals this report.</div>`:''}
  ${set}<div class="tw"><table><thead><tr><th>Code</th><th>Item</th><th>UOM</th>${multi?locs.map(l=>`<th class="n">${esc(l)}</th>`).join(''):''}<th class="n">Quantity</th><th class="n">Unit cost</th><th class="n">Value (RM)</th><th></th></tr></thead><tbody>
  ${filt(rows.map(x=>Object.assign({},x.i,{_x:x}))).map(r=>{const x=r._x;return `<tr><td>${esc(x.i.code||'')}</td><td>${esc(itemLbl(x.i))}</td><td>${esc(x.i.uom||'')}</td>${multi?locs.map(l=>`<td class="n">${fm(onHand(x.i.id,l)).replace(/\.00$/,'')}</td>`).join(''):''}<td class="n ${x.s.qty<0?'r':''}">${fm(x.s.qty).replace(/\.00$/,'')}</td><td class="n">${fm(x.s.unit)}</td><td class="n">${fm(x.s.val)}</td><td><button class="btn s" data-a="stkcardgo" data-id="${esc(x.i.id)}">Card</button></td></tr>`}).join('')}
  <tr class="tot"><td colspan="${3+(multi?locs.length:0)}">Total</td><td></td><td></td><td class="n">${fm(tot)}</td><td></td></tr></tbody></table></div>
  <p class="note">Costs come from purchase invoices with a stock item on the line, stock-in with a unit cost, and each item’s opening quantity and unit cost. Link invoice lines to stock items to move stock automatically.</p>`};
// ---- Stock card ----
V.stkcard=()=>{const its=L('item').slice().sort((x,y)=>itemLbl(x).localeCompare(itemLbl(y)));if(!its.length)return head('Stock Card','',false)+'<p class="mute">Add a stock item first.</p>';
 const id=Q.stkItem&&byId(Q.stkItem)?Q.stkItem:its[0].id;Q.stkItem=id;const it=byId(id),R0=stkRun(to,id),open=stkRun(FA.dayBefore(from))[id]||{qty:0,val:0},rows=R0.rows.filter(r=>r.date>=from),locs=stkLocs();
 return head('Stock Card','',false)+`<div class="card" style="margin-bottom:12px"><label class="ctl">Item <select id="stkcsel">${its.map(i=>`<option value="${esc(i.id)}" ${i.id===id?'selected':''}>${esc((i.code?i.code+' · ':'')+itemLbl(i))}</option>`).join('')}</select></label> <span class="mute">${stkMethod()==='fifo'?'FIFO':'Weighted average'} · ${fmD(from)} to ${fmD(to)}</span></div>
 <div class="tw"><table><thead><tr><th>Date</th><th>Type</th><th>Reference</th>${locs.length>1?'<th>Location</th>':''}<th class="n">In</th><th class="n">Out</th><th class="n">Unit cost</th><th class="n">Cost</th><th class="n">Balance qty</th><th class="n">Balance value</th></tr></thead><tbody>
 <tr class="hh"><td colspan="${locs.length>1?8:7}">Brought forward</td><td class="n">${fm(open.qty).replace(/\.00$/,'')}</td><td class="n">${fm(open.val)}</td></tr>
 ${rows.map(r=>`<tr><td class="nw">${r.date==='0000-00-00'?'Opening':fmD(r.date)}</td><td>${esc(r.kind)}</td><td>${esc(r.ref||'')}${r.note?`<br><small class="mute">${esc(r.note)}</small>`:''}</td>${locs.length>1?`<td>${esc(stkLoc(r))}</td>`:''}<td class="n">${num(r.q)>0?fm(r.q).replace(/\.00$/,''):''}</td><td class="n">${num(r.q)<0?fm(-r.q).replace(/\.00$/,''):''}</td><td class="n">${fm(r.unit||0)}</td><td class="n">${fm(Math.abs(r.amt||0))}</td><td class="n">${fm(r.qty).replace(/\.00$/,'')}</td><td class="n">${fm(r.val)}</td></tr>`).join('')}
 </tbody></table></div><p class="note">${esc(itemLbl(it))} · ${esc(it.uom||'')} · on hand now ${fm(onHand(id)).replace(/\.00$/,'')}${locs.length>1?' ('+locs.map(l=>esc(l)+' '+fm(onHand(id,l)).replace(/\.00$/,'')).join(', ')+')':''}.</p>`};
document.addEventListener('change',e=>{const x=e.target;if(x.id==='stkcsel'){Q.stkItem=x.value;render()}
 else if(x.name==='i_item'&&x.closest('#itb')){const it=byId(x.value),tr=x.closest('tr');if(!it)return;const d=tr.querySelector('[name=i_desc]'),u=tr.querySelector('[name=i_unit]'),p=tr.querySelector('[name=i_price]');
  if(!d.value.trim())d.value=itemLbl(it);if(u&&!u.value.trim())u.value=it.uom||'';if(p&&!num(p.value)){const v=F&&F.t==='pur'?num(it.cost):num(it.price);if(v)p.value=v}
  const q=tr.querySelector('[name=i_qty]');if(q&&!num(q.value))q.value=1;try{fx()}catch(err){}}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^stk(save|vcsv|cardgo)$/.test(b.dataset.a))return;const a=b.dataset.a;
 if(a==='stkcardgo'){Q.stkItem=b.dataset.id;return go('stkcard')}
 if(a==='stkvcsv'){const S=stkRun(to),locs=stkLocs(),rows=[['Code','Item','UOM',...(locs.length>1?locs:[]),'Quantity','Unit cost','Value']];L('item').forEach(i=>{const x=S[i.id];if(!x||(!x.qty&&!x.val))return;rows.push([i.code||'',itemLbl(i),i.uom||'',...(locs.length>1?locs.map(l=>onHand(i.id,l)):[]),x.qty,x.unit.toFixed(2),x.val.toFixed(2)])});return saveFile(fn(co)+' stock valuation '+to+'.csv',new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))}
 if(SUSP||!canKey()||isClerk())return;
 const locs=[...new Set($('#stkl').value.split('\n').map(x=>x.trim()).filter(Boolean))];const stk=Object.assign({},STKSET(),{method:$('#stkm').value,locs:locs.length?locs:['Main store'],gl:$('#stkg').checked});
 try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),stk}))}catch(err){return}toast('Stock settings saved');render()});
Object.assign(HELP,{stkval:['What your stock is worth.',['Choose the date at the top (To date).','Set the costing method (weighted average or FIFO) and your locations, then <b>Save settings</b>.','Tick <b>Put stock value in the accounts</b> if the balance sheet should show this stock value.','Press <b>Card</b> on an item to see every movement.']],
 stkcard:['Every movement of one item.',['Choose the item and the dates at the top.','Each line shows in / out, the cost and the running quantity and value.','Purchases and sales appear here when the invoice line names the stock item.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — general ledger + inventory costing (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
