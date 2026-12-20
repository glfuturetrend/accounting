"""Batch / lot numbers (with expiry) and serial numbers for stock.
- Stock item: "Track by" — none, Batch / lot, or Serial no.
- Stock in / out / adjustment: batch no. + expiry, or the serial numbers (one per line), when the item is tracked.
- Invoice lines (sales, purchase, credit / debit note) with a tracked stock item get a "Batch / serial no." box
  (and an expiry date on purchases of batch items).
- Stock → Batches & Serials: on hand per batch with expiry (expired / expiring in 60 days marked), serials in stock,
  and a serial / batch lookup that shows its whole history (bought from, sold to).
   python3 tools/add_lots.py index.html out.html"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s; n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

# item: track by
rep("['open','Opening quantity','number'],['min','Reorder when below (optional)','number'],",
    "['trk','Track by (optional)','select',['','Batch / lot','Serial no.']],['open','Opening quantity','number'],['min','Reorder when below (optional)','number'],")
# invoice line: batch / serial box under the stock item
rep("""${itemOpts(i.item||'','— not a stock item —')}</select>`:''}</td>""",
    """${itemOpts(i.item||'','— not a stock item —')}</select>${lotBoxes(i)}`:''}</td>""")
rep("...((tr.querySelector('[name=i_item]')||{}).value?{item:tr.querySelector('[name=i_item]').value}:{})})",
    "...((tr.querySelector('[name=i_item]')||{}).value?{item:tr.querySelector('[name=i_item]').value}:{}),...lotVals(tr)})")
# invoice movements carry the batch / serials
rep("const mv=[],add=(r,i,q,kind,src,extra)=>mv.push(Object.assign({id:'v-'+r.id+'-'+i,date:r.date,item:i.item,q,kind,ref:r.no||'',note:r.cust||r.sup||'',src,inv:1},extra||{}));",
    "const mv=[],add=(r,i,q,kind,src,extra)=>mv.push(Object.assign({id:'v-'+r.id+'-'+i,date:r.date,item:i.item,q,kind,ref:r.no||'',note:r.cust||r.sup||'',src,inv:1},i.lot?{lot:i.lot}:{},i.exp?{exp:i.exp}:{},extra||{}));")
# stock in / out form
rep("""<label class="f"><span>Reference (DO / invoice / job no.)</span><input name="ref"></label><label class="f full"><span>Notes</span><input name="note"></label></div><p class="note" id="mvhave"></p>""",
    """<label class="f"><span>Reference (DO / invoice / job no.)</span><input name="ref"></label><label class="f full"><span>Notes</span><input name="note"></label><div id="mvlot" class="full" style="grid-column:1/-1"></div></div><p class="note" id="mvhave"></p>""")
rep("const i=byId(f.elements.itm.value);e.textContent=i?'On hand now: '+onHand(i.id)+' '+(i.uom||''):''}",
    "const i=byId(f.elements.itm.value);e.textContent=i?'On hand now: '+onHand(i.id)+' '+(i.uom||''):'';mvLotBox(i)}")
rep("const cst=f.elements.cost&&f.elements.cost.value!==''?num(f.elements.cost.value):null;",
    "const cst=f.elements.cost&&f.elements.cost.value!==''?num(f.elements.cost.value):null;const lv=mvLotVals(it,q);if(lv===false)return;")
rep("[k],date,ref,note},stkLocs().length>1?{loc}:{},cst!==null?{cost:cst}:{}));",
    "[k],date,ref,note},stkLocs().length>1?{loc}:{},cst!==null?{cost:cst}:{},lv));")
# menu / page name
rep("['stkcard','Stock Card']", "['stkcard','Stock Card'],['stklots','Batches & Serials']")
import re
m = re.search(r"'stkval','stkcard'", s); assert m, 'menu'
s = s[:m.end()] + ",'stklots'" + s[m.end():]

code = r"""
/* ---------- Batch / lot numbers (expiry) and serial numbers ---------- */
const itTrk=it=>it&&it.trk==='Serial no.'?'ser':it&&it.trk==='Batch / lot'?'lot':'';
const lotSplit=v=>String(v||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
function lotBoxes(i){const it=byId(i.item),k=itTrk(it),pur=F&&F.t==='pur';return `<div class="lotb" ${k?'':'hidden'} style="margin-top:4px"><input name="i_lot" value="${esc(i.lot||'')}" placeholder="${k==='ser'?'Serial nos. (comma between)':'Batch / lot no.'}" aria-label="Batch or serial no." style="font-size:13px">${pur?`<input name="i_exp" type="date" value="${esc(i.exp||'')}" aria-label="Expiry" title="Expiry date (batch)" style="font-size:13px;margin-top:4px" ${k==='lot'?'':'hidden'}>`:''}</div>`}
function lotVals(tr){const l=tr.querySelector('[name=i_lot]'),e=tr.querySelector('[name=i_exp]'),it=byId((tr.querySelector('[name=i_item]')||{}).value);if(!itTrk(it))return {};const o={};if(l&&l.value.trim())o.lot=itTrk(it)==='ser'?lotSplit(l.value).join(', '):l.value.trim();if(e&&e.value&&itTrk(it)==='lot')o.exp=e.value;return o}
document.addEventListener('change',e=>{const x=e.target;if(x.name!=='i_item'||!x.closest('#itb'))return;const tr=x.closest('tr'),b=tr.querySelector('.lotb');if(!b)return;const k=itTrk(byId(x.value));b.hidden=!k;const l=b.querySelector('[name=i_lot]');l.placeholder=k==='ser'?'Serial nos. (comma between)':'Batch / lot no.';const ex=b.querySelector('[name=i_exp]');if(ex)ex.hidden=k!=='lot'});
function mvLotBox(it){const b=$('#mvlot');if(!b)return;const k=itTrk(it),kind=F&&F.kind;if(!k||kind==='tr'){b.innerHTML='';return}
 const have=k==='lot'?lotStock().filter(r=>r.item===it.id&&r.lot&&r.q>0):[];
 b.innerHTML=k==='ser'?`<label class="f full"><span>Serial numbers — one per line (as many as the quantity)</span><textarea name="lot" rows="3" placeholder="SN001&#10;SN002"></textarea></label>${kind!=='in'?`<small class="mute">In stock: ${esc(serStock(it.id).join(', ')||'none')}</small>`:''}`
  :`<div class="fg"><label class="f"><span>Batch / lot no.</span><input name="lot" list="dl-lot"><datalist id="dl-lot">${have.map(r=>`<option value="${esc(r.lot)}">${esc(r.q+' on hand'+(r.exp?' · exp '+r.exp:''))}</option>`).join('')}</datalist></label>${kind==='in'?'<label class="f"><span>Expiry date (optional)</span><input name="exp" type="date"></label>':''}</div>`}
function mvLotVals(it,q){const f=$('#mf'),k=itTrk(it);if(!k||!f.elements.lot)return {};const v=f.elements.lot.value;if(k==='ser'){const L0=lotSplit(v);if(!L0.length)return {};if(L0.length!==Math.abs(q)){toast(L0.length+' serial no. for a quantity of '+Math.abs(q)+' — they must match');return false}if(new Set(L0).size<L0.length){toast('A serial number is typed twice');return false}
  if(q>0){const dup=L0.filter(x=>serStock(it.id).includes(x));if(dup.length){toast('Already in stock: '+dup.join(', '));return false}}else{const no=L0.filter(x=>!serStock(it.id).includes(x));if(no.length){toast('Not in stock: '+no.join(', '));return false}}return {lot:L0.join(', ')}}
 const o={};if(v.trim())o.lot=v.trim();if(f.elements.exp&&f.elements.exp.value)o.exp=f.elements.exp.value;return o}
// every movement split by batch / serial
function lotMoves(){const out=[];stkMvAll().forEach(m=>{const it=byId(m.item),k=itTrk(it);if(!k)return;const q=num(m.q);if(!q)return;
  if(k==='ser'){const L0=lotSplit(m.lot);L0.forEach(sn=>out.push({...m,lot:sn,q:q>0?1:-1}));const rest=Math.abs(q)-L0.length;if(rest>0)out.push({...m,lot:'',q:q>0?rest:-rest})}
  else out.push({...m,lot:String(m.lot||'').trim()})});return out.sort((a,b)=>String(a.date).localeCompare(String(b.date)))}
function lotStock(asAt){const A=asAt||'9999-12-31',M={};lotMoves().filter(m=>String(m.date)<=A).forEach(m=>{const key=m.item+'|'+m.lot,r=M[key]||(M[key]={item:m.item,lot:m.lot,q:0,exp:'',first:''});r.q=r2(r.q+m.q);if(m.exp)r.exp=m.exp;if(m.q>0&&(!r.first||m.date<r.first))r.first=m.date});return Object.values(M)}
const serStock=id=>lotStock().filter(r=>r.item===id&&r.lot&&r.q>0).map(r=>r.lot);
V.stklots=()=>{const its=L('item').filter(i=>itTrk(i));const T0=today(),soon=new Date(Date.now()+60*864e5).toISOString().slice(0,10);
 if(!its.length)return head('Batches & Serials','',false)+`<div class="card"><b>No item is tracked yet.</b><p class="mute">Open a stock item and set <b>Track by</b> to <b>Batch / lot</b> (with expiry dates) or <b>Serial no.</b> Then type the batch or serial numbers when you buy, sell or move stock.</p></div>`;
 const rows=lotStock(to).filter(r=>r.q!==0&&byId(r.item)&&itTrk(byId(r.item))).sort((a,b)=>itemLbl(byId(a.item)).localeCompare(itemLbl(byId(b.item)))||String(a.exp||'9').localeCompare(String(b.exp||'9'))||a.lot.localeCompare(b.lot));
 const qy=String(Q.lotq||'').trim().toLowerCase(),hist=qy?lotMoves().filter(m=>m.lot&&m.lot.toLowerCase().includes(qy)):[];
 const expd=rows.filter(r=>r.exp&&r.exp<T0&&r.q>0),soonL=rows.filter(r=>r.exp&&r.exp>=T0&&r.exp<=soon&&r.q>0),none=rows.filter(r=>!r.lot&&r.q>0);
 const cols=[{h:'Item',v:r=>itemLbl(byId(r.item))},{h:'Tracked by',v:r=>itTrk(byId(r.item))==='ser'?'Serial':'Batch'},{h:'Batch / serial no.',cl:()=>'nw',v:r=>r.lot||'(none given)',x:r=>r.lot?`<button class="lk" data-a="lotfind" data-q="${esc(r.lot)}">${esc(r.lot)}</button>`:'<span class="w">(none given)</span>'},{h:'First in',cl:()=>'nw',v:r=>r.first||''},
  {h:'Expiry',cl:r=>r.exp&&r.exp<T0?'r nw':r.exp&&r.exp<=soon?'w nw':'nw',v:r=>r.exp||'',x:r=>r.exp?esc(fmD(r.exp))+(r.exp<T0?'<br><small>expired</small>':r.exp<=soon?'<br><small>expires soon</small>':''):''},{h:'On hand',n:1,v:r=>r.q,x:r=>`<b class="${r.q<0?'r':''}">${esc(String(r.q))}</b> ${esc(byId(r.item).uom||'')}`}];
 return head('Batches & Serials','<button class="btn" data-a="lotcsv">CSV</button>',true)+`<p class="mute" style="margin-top:-8px">Stock on hand by batch and serial number as at ${fmD(to)}.</p>
 ${expd.length||soonL.length||none.length?`<div class="card" style="margin-bottom:12px">${expd.length?`<div class="r">⚠ ${expd.length} batch${expd.length===1?' has':'es have'} expired and still ${expd.length===1?'has':'have'} stock.</div>`:''}${soonL.length?`<div class="w">${soonL.length} batch${soonL.length===1?'':'es'} expire${soonL.length===1?'s':''} within 60 days — sell first.</div>`:''}${none.length?`<div class="mute">${sum(none,r=>r.q)} unit(s) of tracked items have no batch / serial no. given.</div>`:''}</div>`:''}
 <div class="card" style="margin-bottom:12px"><b>Find a serial or batch no.</b><div style="display:flex;gap:8px;margin-top:8px"><input id="lotq" value="${esc(Q.lotq||'')}" placeholder="e.g. SN0012 or B2412" style="flex:1"><button class="btn p" data-a="lotfind">Find</button></div>
 ${qy?(hist.length?`<div class="tw" style="margin-top:10px"><table><thead><tr><th>Date</th><th>No.</th><th>Item</th><th>What</th><th>Reference</th><th>Customer / supplier / note</th><th class="n">Qty</th></tr></thead><tbody>${hist.map(m=>`<tr><td class="nw">${esc(m.date==='0000-00-00'?'Opening':fmD(m.date))}</td><td class="nw">${esc(m.lot)}</td><td>${esc(itemLbl(byId(m.item)))}</td><td>${esc(m.kind||'')}</td><td class="nw">${esc(m.ref||'')}</td><td>${esc(m.note||'')}</td><td class="n ${m.q<0?'r':'g'}">${m.q>0?'+':''}${esc(String(m.q))}</td></tr>`).join('')}</tbody></table></div>`:`<p class="mute" style="margin-top:8px">Nothing found for “${esc(Q.lotq)}”.</p>`):''}</div>`+tbl(cols,rows)};
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="lotfind"],[data-a="lotcsv"]');if(!b)return;e.preventDefault();
 if(b.dataset.a==='lotcsv'){const r=lotStock(to).filter(x=>x.q!==0&&byId(x.item)&&itTrk(byId(x.item)));return saveFile(fn(co)+' batches and serials '+to+'.csv',new Blob(['\uFEFF'+[['Item','Batch / serial','First in','Expiry','On hand'],...r.map(x=>[itemLbl(byId(x.item)),x.lot,x.first,x.exp,x.q])].map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv'}))}
 Q.lotq=b.dataset.q!==undefined?b.dataset.q:(($('#lotq')||{}).value||'');render()},true);
document.addEventListener('keydown',e=>{if(e.target.id==='lotq'&&e.key==='Enter'){e.preventDefault();Q.lotq=e.target.value;render()}});
Object.assign(HELP,{stklots:['Stock by batch and serial number.',['Open a stock item and set <b>Track by</b>: Batch / lot (with expiry) or Serial no.','Type the batch or serial numbers when you buy, sell, or do stock in / out.','This page shows what is on hand per batch, what has expired or expires soon, and lets you find one serial number: who you bought it from and who you sold it to.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
open(dst, 'w', encoding='utf-8').write(s); print('ok')
