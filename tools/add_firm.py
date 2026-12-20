# Accounting firm portal (uses sql/28-firm-portal.sql): firm page with clients, add client, staff, monthly price, own brand.
import sys
PREVIEW='--preview' in sys.argv
p='index.html';s=open(p).read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:70],s.count(a));s=s.replace(a,b)
rep("let TRIALS=[],ME=null,","let FIRMS=[],FSTAFF=[],FCLI=[],FIRMSEL='',TRIALS=[],ME=null,")
rep("TRIALS=te?[]:(tr||[])}META_OK=true}",
"TRIALS=te?[]:(tr||[])}\n {const a=await sb.from('firms').select('*').order('name'),b=await sb.from('firm_staff').select('firm_id,email,role'),c=await sb.from('firm_clients').select('firm_id,company,added_at').order('company');FIRMS=a.error?[]:(a.data||[]);FSTAFF=b.error?[]:(b.data||[]);FCLI=c.error?[]:(c.data||[]);firmBrand()}META_OK=true}")
rep("['consol','Group Report']","['consol','Group Report'],['firm','Accounting Firm']")
rep("const NAVG=[['admin','🔒','Admin Only',ADMV],","const NAVG=[['firmg','🏢','Accounting Firm',['firm']],['admin','🔒','Admin Only',ADMV],")
rep("const okV=k=>!((k==='stkval'||k==='stkcard')&&!stockOn())&&","const okV=k=>!(k==='firm'&&!ADMIN&&!FIRMS.length)&&!((k==='stkval'||k==='stkcard')&&!stockOn())&&")
rep("CLV=['dashboard',","CLV=['firm','dashboard',")
rep("Object.assign(HELP,{consol","""// ---------- Accounting firm portal ----------
// Price per client company by number of clients (firm pricing sheet); billed for at least the firm's minimum.
const FIRMBANDS=[[10,179],[15,175],[20,169],[25,165],[30,159],[50,149],[70,139],[90,129],[110,119],[130,109],[150,99]];
const firmPrice=n=>{const b=FIRMBANDS.find(x=>n<=x[0]);return b?b[1]:null};
const myFirm=()=>FIRMS.find(f=>f.id===FIRMSEL)||FIRMS.find(f=>FSTAFF.some(x=>x.firm_id===f.id&&x.email.toLowerCase()===myEmail()))||FIRMS[0]||null;
const fRole=f=>{const x=f&&FSTAFF.find(s=>s.firm_id===f.id&&s.email.toLowerCase()===myEmail());return x?x.role:(ADMIN?'owner':'')};
const FROLES=[['owner','Owner'],['accountant','Accountant'],['clerk','Clerk']],fRoleName=r=>(FROLES.find(x=>x[0]===r)||[,r])[1];
// Firm's own brand (white label): replaces the OMNIME name and logo in the header for the firm's staff.
function firmBrand(){const f=!ADMIN&&FIRMS.find(x=>FSTAFF.some(s=>s.firm_id===x.id&&s.email.toLowerCase()===myEmail()));const own=f&&f.mode==='own'&&f.brand_name;const bn=$('#bname'),im=$('#top .brand img');if(!bn)return;
 bn.textContent=own?f.brand_name:'OMNIME ACCOUNTING';if(im){im.src=own&&f.brand_logo?f.brand_logo:'gl-icon.png?v=2';im.alt=own?f.brand_name+' logo':'OMNIME Technologies logo'}document.title=own?f.brand_name:document.title}
V.firm=()=>{const f=myFirm();
 if(!f)return head('Accounting Firm','')+(ADMIN?firmNewCard():'<div class="card">Your log-in is not linked to an accounting firm yet. Chat with OMNIME on WhatsApp to set it up.</div>');
 const r=fRole(f),cl=FCLI.filter(x=>x.firm_id===f.id),st=FSTAFF.filter(x=>x.firm_id===f.id),n=cl.length,bill=Math.max(n,num(f.min_clients)||10),pr=firmPrice(bill);
 const pick=FIRMS.length>1?`<label class="f" style="max-width:320px"><span>Firm</span><select data-a="firmsel">${FIRMS.map(x=>`<option value="${esc(x.id)}" ${x.id===f.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:'';
 return head(esc(f.name),'')+pick+`
 <div class="kp"><div class="card"><small>Client companies</small><strong>${n}</strong></div><div class="card"><small>Billed for${bill>n?' (minimum '+bill+')':''}</small><strong>${bill}</strong></div><div class="card"><small>Price per company / month</small><strong>${pr?'RM '+pr:'Quote'}</strong></div><div class="card"><small>Monthly total</small><strong>${pr?'RM '+fm(pr*bill):'Quote'}</strong></div></div>
 <div class="card"><h3 style="margin-top:0">Clients</h3>${n?`<div class="tw"><table><thead><tr><th>Company</th><th>Added</th><th></th></tr></thead><tbody>${cl.map(c=>`<tr><td>${esc(c.company)}</td><td>${fmD(String(c.added_at||'').slice(0,10))}</td><td class="n"><button class="btn" data-a="firmopen" data-c="${esc(c.company)}">Open</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mute">No clients yet.</p>'}
 ${r==='owner'||r==='accountant'?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:end"><label class="f" style="flex:1;min-width:220px"><span>Add a client company (full registered name)</span><input id="fcnew" placeholder="e.g. ABC TRADING SDN BHD"></label><button class="btn p" data-a="firmaddc">Add client</button></div>`:''}</div>
 <div class="card"><h3 style="margin-top:0">Staff</h3><div class="tw"><table><thead><tr><th>Email</th><th>Role</th><th></th></tr></thead><tbody>${st.map(x=>`<tr><td>${esc(x.email)}</td><td>${r==='owner'?`<select data-a="firmrole" data-e="${esc(x.email)}">${FROLES.map(([k,l])=>`<option value="${k}" ${x.role===k?'selected':''}>${l}</option>`).join('')}</select>`:fRoleName(x.role)}</td><td class="n">${r==='owner'&&x.email.toLowerCase()!==myEmail()?`<button class="btn" data-a="firmrm" data-e="${esc(x.email)}">Remove</button>`:''}</td></tr>`).join('')}</tbody></table></div>
 ${r==='owner'?`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:end"><label class="f" style="flex:1;min-width:220px"><span>Add staff (their log-in email)</span><input id="fsnew" type="email" placeholder="name@firm.my"></label><label class="f"><span>Role</span><select id="fsrole">${FROLES.map(([k,l])=>`<option value="${k}" ${k==='accountant'?'selected':''}>${l}</option>`).join('')}</select></label><button class="btn p" data-a="firmadds">Add staff</button></div><p class="note">Owner and Accountant can open and key in every client; Clerk keys in sales and purchases only. New staff sign up with this email on the log-in screen.</p>`:''}</div>
 <div class="card"><h3 style="margin-top:0">Brand</h3><p>${f.mode==='own'?`Your own brand: <b>${esc(f.brand_name||'(name not set)')}</b> — shown to your staff instead of OMNIME.`:'OMNIME brand.'} To change it, chat with OMNIME on WhatsApp.</p></div>
 <div class="card"><h3 style="margin-top:0">Price by number of clients</h3><div class="tw" style="max-width:420px"><table><thead><tr><th>Clients</th><th class="n">RM per company / month</th></tr></thead><tbody>${FIRMBANDS.map(([u,p],i)=>`<tr${pr===p?' style="font-weight:700"':''}><td>${i?FIRMBANDS[i-1][0]+1:1}–${u}</td><td class="n">${p}</td></tr>`).join('')}<tr><td>Above 150</td><td class="n">Quote</td></tr></tbody></table></div><p class="note">Minimum ${esc(f.min_clients||10)} companies.</p></div>`+(ADMIN?firmNewCard():'')};
// OMNIME admin: create a firm and its owner.
const firmNewCard=()=>`<div class="card"><h3 style="margin-top:0">🔒 New accounting firm (OMNIME admin)</h3><div class="fg"><label class="f"><span>Short code (letters, no spaces)</span><input id="fnid" placeholder="tanpartners"></label><label class="f"><span>Firm name</span><input id="fnname" placeholder="Tan &amp; Partners PLT"></label><label class="f"><span>Owner's log-in email</span><input id="fnown" type="email"></label><label class="f"><span>Brand</span><select id="fnmode"><option value="omnime">OMNIME brand</option><option value="own">Firm's own brand (white label)</option></select></label><label class="f"><span>Own brand name (white label)</span><input id="fnbn"></label><label class="f"><span>Own logo address (white label, optional)</span><input id="fnbl" placeholder="https://…"></label></div><button class="btn p" data-a="firmnew" style="margin-top:10px">Create firm</button></div>`;
document.addEventListener('change',async e=>{const t=e.target;if(!t.dataset)return;
 if(t.dataset.a==='firmsel'){FIRMSEL=t.value;render()}
 if(t.dataset.a==='firmrole'){const f=myFirm();const {error}=await sb.rpc('gl_firm_set_staff',{f:f.id,em:t.dataset.e,r:t.value});if(error)return toast('Could not change: '+error.message);toast('Role changed');await refreshMeta()}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a^="firm"]');if(!b||b.tagName==='SELECT')return;const a=b.dataset.a,f=myFirm();
 if(a==='firmopen'){e.preventDefault();const c=b.dataset.c,sel=$('#co');if(sel&&[...sel.options].some(o=>o.value===c)){sel.value=c;sel.dispatchEvent(new Event('change'));go('dashboard')}else toast('Refresh the page to open this client')}
 else if(a==='firmaddc'){const n=$('#fcnew').value.trim().toUpperCase().replace(/\\s+/g,' ');if(!n)return toast('Enter the company name');b.disabled=true;const {error}=await sb.rpc('gl_firm_add_client',{f:f.id,c:n});b.disabled=false;if(error)return toast('Could not add: '+error.message);toast(n+' added');await refreshMeta()}
 else if(a==='firmadds'){const em=$('#fsnew').value.trim();if(!em)return toast('Enter their email');const {error}=await sb.rpc('gl_firm_set_staff',{f:f.id,em,r:$('#fsrole').value});if(error)return toast('Could not add: '+error.message);toast(em+' added');await refreshMeta()}
 else if(a==='firmrm'){if(!confirm('Remove '+b.dataset.e+'? They lose access to all the firm’s clients.'))return;const {error}=await sb.rpc('gl_firm_remove_staff',{f:f.id,em:b.dataset.e});if(error)return toast('Could not remove: '+error.message);toast('Removed');await refreshMeta()}
 else if(a==='firmnew'){if(!ADMIN)return;const id=$('#fnid').value.trim().toLowerCase().replace(/[^a-z0-9]/g,''),name=$('#fnname').value.trim(),own=$('#fnown').value.trim().toLowerCase(),mode=$('#fnmode').value;if(!id||!name||!own)return toast('Fill in the short code, firm name and owner email');
  let {error}=await sb.from('firms').insert({id,name,mode,brand_name:$('#fnbn').value.trim()||null,brand_logo:$('#fnbl').value.trim()||null});if(error)return toast('Could not create: '+error.message);
  ({error}=await sb.from('firm_staff').insert({firm_id:id,email:own,role:'owner'}));if(error)return toast('Firm created, but the owner could not be added: '+error.message);FIRMSEL=id;toast(name+' created');await refreshMeta()}});
Object.assign(HELP,{firm:['Your accounting firm: all your client companies in one place.',['<b>Open</b> a client to work in its books.','<b>Add client</b> creates the company and gives every staff member access straight away.','The owner adds staff and chooses their role; removing someone takes away their access to every client.','The price per company drops as you add clients (minimum 10).']]});
Object.assign(HELP,{consol""")
if PREVIEW:
    a='<header class="top" id="top" hidden>'
    rep(a,'<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — accounting firm portal (not live yet)</div>\n'+a)
    rep('<link rel="manifest" href="manifest.webmanifest">','')
    open('preview-firmportal.html','w').write(s)
else:
    open(p,'w').write(s)
