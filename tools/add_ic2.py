# Bill linking, part 2: credit / debit notes adjust the linked bill, a cancelled invoice removes it,
# and a sales order to another portal company creates its purchase order.
p='index.html';s=open(p).read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:70],s.count(a));s=s.replace(a,b)
rep("async function put(rec,o){const rid=await put0(rec,o);try{if(rec&&rec.t==='sale'&&!(o&&o.ic))await icSync(byId(rid))}catch(e){console.warn('bill linking',e)}return rid}",
"async function put(rec,o){const prev=rec&&rec.id?byId(rec.id):null,rid=await put0(rec,o);try{if(!(o&&o.ic))await icAfter(byId(rid),prev)}catch(e){console.warn('bill linking',e)}return rid}")
rep("if(old0&&old0.t==='sale')await icDrop(old0.id);","if(old0&&(old0.t==='sale'||old0.t==='so'))await icDrop(old0.id);else if(old0)await icAfter(null,old0);")
# after any save: invoices, orders, and notes that change an invoice
rep("async function icSync(sl){if(!sl||sl.t!=='sale'||sl.co!==co)return;",
"""async function icAfter(r,prev){if(r&&r.t==='sale')return icSync(r);if(r&&r.t==='so')return icSyncSo(r);
 const nt=x=>x&&(x.t==='cn'||x.t==='dn')&&x.co===co,inv=new Set([nt(r)&&r.inv,nt(prev)&&prev.inv].filter(Boolean));
 for(const no of inv){const sl=L('sale').find(x=>x.no===no);if(sl)await icSync(sl)}}
async function icSync(sl){if(!sl||sl.t!=='sale'||sl.co!==co)return;if(sl.cancelled)return icDrop(sl.id);""")
rep("""  items:(sl.items||[]).map(i=>{const o={desc:i.desc,qty:i.qty,unit:i.unit,price:i.price};if(i.tx!==undefined)o.tx=i.tx;return o}),""",
"""  items:[...(sl.items||[]).map(i=>icLine(i,1,'')),...L('dn').filter(n=>n.inv===sl.no&&sl.no).flatMap(n=>(n.items||[]).map(i=>icLine(i,1,'Debit note '+(n.no||'')+': '))),...L('cn').filter(n=>n.inv===sl.no&&sl.no).flatMap(n=>(n.items||[]).map(i=>icLine(i,-1,'Credit note '+(n.no||'')+': ')))],""")
rep("const icTarget=name=>",
"""const icLine=(i,sg,pre)=>{const o={desc:pre+(i.desc||''),qty:i.qty,unit:i.unit,price:sg*num(i.price)};if(i.tx!==undefined)o.tx=i.tx;return o};
// A sales order to another portal company becomes that company's purchase order (its PO no. = the customer's PO no. on the order, if given).
async function icSyncSo(so){if(!so||so.t!=='so'||so.co!==co)return;const id='ic-'+so.id,old=R.find(x=>x.id===id),tgt=icTarget(so.cust);
 if(old&&old.co!==tgt)await icDrop(so.id);if(!tgt)return;const no=so.cpo||so.no||'';
 if(!R.find(x=>x.id===id)&&R.some(x=>x.t==='po'&&x.co===tgt&&!x.ic&&coNorm(x.sup)===coNorm(co)&&String(x.no||'')===String(no)))return;
 const cur=R.find(x=>x.id===id)||{};
 const rec=Object.assign({},cur,{id,t:'po',co:tgt,no,date:so.date,fc:so.fc||'',fr:so.fr||'',sup:co,deliver:so.dlv||'',status:so.soCancel?'Cancelled':(cur.status&&cur.status!=='Cancelled'?cur.status:'Sent'),tax:so.tax,
  items:(so.items||[]).map(i=>icLine(i,1,'')),note:'Bill linking: created automatically from '+co+' sales order '+(so.no||'')+(so.note?'\\n'+so.note:''),ic:{co,id:so.id}});
 const k=['no','date','fc','fr','sup','deliver','status','tax','items','note'];if(cur.id&&k.every(f=>JSON.stringify(cur[f]??'')===JSON.stringify(rec[f]??'')))return;
 try{await put(rec,{quiet:true,ic:true,force:true});toast('Bill linking: '+(cur.id?'updated':'created')+' the purchase order in '+tgt)}catch(e){toast('Saved here, but bill linking could not '+(cur.id?'update':'create')+' the purchase order in '+tgt+(e&&e.message?': '+e.message:''))}}
const icTarget=name=>""")
open(p,'w').write(s)
