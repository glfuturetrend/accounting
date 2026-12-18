"""Customer details link (newcust.html, sql/25-customer-details-link.sql).
One private link per company. The client sends it to their customers; each customer fills in company name,
BRN / IC, TIN, SST no., email, phone and address. Forms arrive on the Customers page for an Accountant or
admin to check and add as a customer (or update an existing one) with one tap. Clerks never see the forms.
   python3 tools/add_custlink.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("<p class=\"mute\" style=\"margin-top:-8px\">${all.length} ${cu?'customer'", "${cu?ncLinkCard():''}<p class=\"mute\" style=\"margin-top:-8px\">${all.length} ${cu?'customer'")
rep("if(canKey()&&!isClerk()){const n=nsReqs().length;",
    "if(canKey()&&!isClerk()){const n=ncReqs().length;if(n)out.push(['w',`${n} customer${n===1?' has':'s have'} sent their details — check and add them on the Customers page`,'customers',''])}\n if(canKey()&&!isClerk()){const n=nsReqs().length;")
code = r"""
/* ---------- customer details link (newcust.html, sql/25-customer-details-link.sql) ----------
 * One link per company (set.ncKey). Customers fill in their company and e-Invoice details; each form arrives as an
 * 'ncreq' record for an Accountant or admin to check and add as a customer. Clerks never see these records. */
const ncUrl=k=>new URL('newcust.html',location.href).href.split('#')[0]+'#k='+k;
const ncReqs=()=>L('ncreq').filter(r=>r.status!=='Added').sort((a,b)=>num(b.u)-num(a.u));
const NCF=['name','trade','idtype','idno','tin','msic','msicDesc','sstno','ttx','gst','email','phone','addr','postcode','city','country','state','person'];
const ncFind=r=>L('cust').find(x=>(r.tin&&String(x.tin||'').toUpperCase()===String(r.tin).toUpperCase())||String(x.name||'').trim().toLowerCase()===String(r.name||'').trim().toLowerCase());
function ncLinkCard(){if(!canKey()||isClerk())return '';const k=sets().ncKey,rq=ncReqs();
 const msg=`Hi! To issue your invoices and e-Invoices correctly, please fill in your company details here (about 2 minutes):\n${k?ncUrl(k):''}\nThank you — ${co}`;
 return `<div class="card" style="margin:0 0 14px"><div class="rowa" style="justify-content:space-between;flex-wrap:wrap"><div><b>🏢 Customer details link</b><div class="mute" style="font-size:14px">Send this link to a customer: they fill in their company name, registration no., TIN, SST no., email, phone and address for e-Invoice. It arrives here for you to check and add as a customer.</div></div>
 <div class="rowa">${k?`<button class="btn" type="button" data-a="nccopy">Copy link</button><a class="btn p" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Send by WhatsApp</a><a class="btn" href="newcust.html?preview" target="_blank" rel="noopener">See the form</a><button class="btn" type="button" data-a="ncreset">Make a new link</button>`:`<button class="btn p" type="button" data-a="ncmake">Create link</button>`}</div></div>
 ${rq.length?`<div class="tw" style="margin-top:10px"><table><thead><tr><th>Received</th><th>Name</th><th>e-Invoice details</th><th>Contact & address</th><th></th></tr></thead><tbody>${rq.map(r=>{const ex=ncFind(r);return `<tr><td class="nw">${esc(r.u?new Date(num(r.u)).toLocaleString('en-MY',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'')}</td><td><b>${esc(r.name)}</b>${r.trade?`<br><span style="font-size:13px">${esc(r.trade)}</span>`:''}<br><span class="mute" style="font-size:13px">${esc([r.kind,r.res==='Foreign'?'Foreign':''].filter(Boolean).join(' · '))}${ex?' · <span class="w">already a customer</span>':''}</span></td>
  <td style="font-size:13px">${esc([r.idtype+' '+(r.idno||''),r.tin&&'TIN '+r.tin,r.msic&&'MSIC '+r.msic+(r.msicDesc?' ('+r.msicDesc+')':''),r.sstno&&'SST '+r.sstno,r.ttx&&'TTX '+r.ttx,r.gst&&'GST '+r.gst].filter(Boolean).join(' · '))}</td>
  <td style="font-size:13px">${esc([r.person,r.phone,r.email].filter(Boolean).join(' · '))}<br><span class="mute">${esc([r.addr,[r.postcode,r.city].filter(Boolean).join(' '),r.state==='Not applicable'?'':r.state,r.country&&r.country!=='Malaysia'?r.country:''].filter(Boolean).join(', '))}</span></td>
  <td><div class="rowa"><button class="btn s p" type="button" data-a="ncadd" data-id="${esc(r.id)}">${ex?'Update customer':'Add as customer'}</button><button class="btn s" type="button" data-a="ncdel" data-id="${esc(r.id)}" title="Delete this form">✕</button></div></td></tr>`}).join('')}</tbody></table></div>`:''}</div>`}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^nc(make|reset|copy|add|del)$/.test(b.dataset.a))return;const a=b.dataset.a;if(SUSP||!canKey()||isClerk())return;
 if(a==='ncmake'||a==='ncreset'){if(a==='ncreset'&&!confirm('Make a new link? The old link stops working.'))return;try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),ncKey:lvKey()}))}catch(x){return}toast(a==='ncreset'?'New link made — the old link no longer works':'Link created');render()}
 else if(a==='nccopy'){const u=ncUrl(sets().ncKey);try{await navigator.clipboard.writeText(u);toast('Link copied')}catch(x){prompt('Copy this link:',u)}}
 else if(a==='ncdel'){const r=byId(b.dataset.id);if(r)confirmBox(`Delete the details sent by ${r.name}?`,async()=>{await del(r.id);render()})}
 else if(a==='ncadd'){const r=byId(b.dataset.id);if(!r)return;const ex=ncFind(r),nv={};NCF.forEach(k=>{const v=String(r[k]??'').trim();if(v)nv[k]=v});if(r.kind==='Individual')delete nv.person;
  let c;if(ex){if(!confirm(`${ex.name} is already a customer. Update their details with what they sent?`))return;c=Object.assign({},ex,nv)}else c=Object.assign({t:'cust',co,id:'cu-'+uid(),terms:30},nv);
  try{await put(c);await put(Object.assign({},r,{status:'Added',custId:c.id}))}catch(x){return}
  toast((ex?'Updated ':'Added ')+c.name+' — check and save');openForm('cust',byId(c.id))}});
"""
rep("['idno','BRN / NRIC / passport no.'],['sstno','SST no. (if registered)']],d:()=>({terms:30,idtype:'BRN'})}",
    "['idno','BRN / NRIC / passport no.'],['sstno','SST no. (if registered)'],['msic','MSIC code (5 digits, for e-Invoice)'],['msicDesc','Business activity'],['trade','Trade name'],['ttx','Tourism tax reg. no.'],['gst','Previous GST reg. no.'],['country','Country','select',()=>EINV.COUNTRIES.map(x=>x[1])]],d:()=>({terms:30,idtype:'BRN',country:'Malaysia'})}")
rep("cust:['code','area','agent','tin','idtype','idno','sstno']", "cust:['code','area','agent','tin','idtype','idno','sstno','msic','msicDesc','trade','ttx','gst','country']")
import re
s = re.sub(r'einvoice\.js\?v=[^"]*"', 'einvoice.js?v=20261218c"', s, count=1)
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — customer details link (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
