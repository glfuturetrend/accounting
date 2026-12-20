# Inter-company billing: a sales invoice from company A to another company in the portal (B)
# creates the matching purchase invoice in B automatically, and keeps it in step (edits, payments, delete).
import sys
p='index.html';s=open(p).read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:70],s.count(a));s=s.replace(a,b)
rep("async function put(rec,o){","async function put(rec,o){const rid=await put0(rec,o);try{if(rec&&rec.t==='sale'&&!(o&&o.ic))await icSync(byId(rid))}catch(e){console.warn('inter-company',e)}return rid}\nasync function put0(rec,o){")
rep("if(error)return toast('Could not delete: '+error.message);R=R.filter(x=>x.id!==id);await cnUnrefund(old0);render()}",
"if(error)return toast('Could not delete: '+error.message);R=R.filter(x=>x.id!==id);await cnUnrefund(old0);if(old0&&old0.t==='sale')await icDrop(old0.id);render()}\n"
"""// ---------- Inter-company billing ----------
// The customer name on a sales invoice is matched (ignoring Sdn Bhd, punctuation and case) against the other companies in this portal.
const icTarget=name=>{const n=coNorm(name);if(!n)return null;return cos().find(x=>x!==co&&coNorm(x)===n)||null};
async function icDrop(saleId){const id='ic-'+saleId,old=R.find(x=>x.id===id);if(!old)return;let error=null;try{({error}=await sb.from('recs').delete().eq('id',id))}catch(e){error=e}if(error){toast('Could not remove the matching purchase invoice in '+old.co+' — please delete '+(old.no||'it')+' there');return}R=R.filter(x=>x.id!==id)}
async function icSync(sl){if(!sl||sl.t!=='sale'||sl.co!==co)return;const id='ic-'+sl.id,old=R.find(x=>x.id===id),tgt=icTarget(sl.cust);
 if(old&&old.co!==tgt)await icDrop(sl.id);if(!tgt)return;
 // A bill keyed in by hand in B for the same invoice number: leave it alone.
 if(!R.find(x=>x.id===id)&&R.some(x=>x.t==='pur'&&x.co===tgt&&!x.ic&&coNorm(x.sup)===coNorm(co)&&String(x.no||'')===String(sl.no||'')))return;
 const cur=R.find(x=>x.id===id)||{};
 const rec=Object.assign({},cur,{id,t:'pur',co:tgt,no:sl.no||'',date:sl.date,fc:sl.fc||'',fr:sl.fr||'',sup:co,terms:sl.terms,tax:sl.tax,
  items:(sl.items||[]).map(i=>{const o={desc:i.desc,qty:i.qty,unit:i.unit,price:i.price};if(i.tx!==undefined)o.tx=i.tx;return o}),
  pays:(sl.pays||[]).map(x=>({d:x.d,a:x.a,m:x.m,r:'Paid to '+co+(x.r?' — '+x.r:'')})),
  note:'Created automatically from '+co+' sales invoice '+(sl.no||'')+(sl.note?'\\n'+sl.note:''),ic:{co,id:sl.id}});
 const k=['no','date','fc','fr','sup','terms','tax','items','pays','note'];if(cur.id&&k.every(f=>JSON.stringify(cur[f]??'')===JSON.stringify(rec[f]??'')))return;
 try{await put(rec,{quiet:true,ic:true,force:true});toast((cur.id?'Updated':'Created')+' the matching purchase invoice in '+tgt)}catch(e){toast('Saved here, but the purchase invoice in '+tgt+' could not be '+(cur.id?'updated':'created')+(e&&e.message?': '+e.message:''))}}""")
open(p,'w').write(s)
