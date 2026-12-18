"""Salon product stock for appointment companies (e.g. hair colour):
- "Products used" on each appointment (colour, developer, treatment + quantity), taken off stock;
- service recipes fill the usual products in; the customer's last colour is shown, with "Same as last time";
- Product Usage page: usage by product, service and therapist, recipes, customer colour history;
- usage shows in Stock Movements; low-stock reminder on the dashboard.
   python3 tools/add_salonstock.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("const UOMS=['pcs','sheet','set','box','roll','m','m²','kg','L','unit','pair'];", "const UOMS=['pcs','sheet','set','box','roll','m','m²','kg','L','unit','pair','g','ml','tube','bottle'];")
rep("['appt','📅','Appointments',['appt','bkdays','members']]", "['appt','📅','Appointments',['appt','bkdays','members','usage']]")
rep("['members','Members']", "['members','Members'],['usage','Product Usage']")
rep("const onHand=id=>{const i=byId(id);return r2(num(i&&i.open)+sum(L('smv').filter(m=>m.item===id),m=>num(m.q)))};",
    "const onHand=id=>{const i=byId(id);return r2(num(i&&i.open)+sum(L('smv').filter(m=>m.item===id),m=>num(m.q))-apUsed(id))};")
rep("const rows=filt(L('smv').filter(m=>inP(m.date)).map(", "const rows=filt([...L('smv'),...apUseMv()].filter(m=>inP(m.date)).map(")
rep("faForm(t);foldMore(t);", "faForm(t);useForm(t);foldMore(t);")
rep("if(fm_.elements.taxc)v.taxc=fm_.elements.taxc.value;return v}", "if(fm_.elements.taxc)v.taxc=fm_.elements.taxc.value;if(F&&F.t==='appt'&&$('#useb'))v.used=useRows();return v}")
rep(" b1Alerts().forEach(x=>out.push(x));", " useAlerts().forEach(x=>out.push(x));\n b1Alerts().forEach(x=>out.push(x));")

code = r'''
/* ---------- Salon product usage: products (Stock Items) used on appointments ---------- */
const APOFF=['Cancelled','No-show'],apOK=a=>!APOFF.includes(a.status);
const apUsed=id=>sum(L('appt').filter(apOK),a=>sum((a.used||[]).filter(u=>u.item===id),u=>num(u.qty)));
const apUseMv=()=>L('appt').filter(apOK).flatMap(a=>(a.used||[]).map((u,i)=>({id:'u-'+a.id+'-'+i,date:a.date,item:u.item,q:-num(u.qty),kind:'Used in appointment',ref:a.no||'',note:[a.cust,a.service,a.staff].filter(Boolean).join(' · '),src:'appointment'})));
const useTxt=U=>(U||[]).map(u=>{const i=byId(u.item);return itemLbl(i)+' '+num(u.qty)+' '+((i&&i.uom)||'')}).join(' + ');
const samePerson=(a,name,phone)=>{const n=MBN(name),p=String(phone||'').replace(/\D/g,'').replace(/^6?0/,''),ap=String(a.phone||'').replace(/\D/g,'').replace(/^6?0/,'');return (n&&MBN(a.cust)===n)||(p.length>=8&&ap===p)};
const lastUse=(name,phone,before,not)=>L('appt').filter(a=>a.id!==not&&apOK(a)&&(a.used||[]).length&&samePerson(a,name,phone)&&(!before||a.date<=before)).sort((a,b)=>String(b.date+b.time).localeCompare(a.date+a.time))[0]||null;
const recipes=()=>sets().use_rec||{};
const useRow=u=>{u=u||{};const i=byId(u.item);return `<tr><td style="min-width:200px"><select name="u_item" aria-label="Product">${itemOpts(u.item||'','— choose product —')}</select></td><td style="width:110px"><input name="u_qty" type="number" step="any" min="0" value="${u.qty!=null?esc(String(u.qty)):''}" placeholder="Qty" aria-label="Quantity used"></td><td class="mute nw" data-uinfo>${i?esc(i.uom||'')+' · '+esc(String(onHand(i.id)))+' on hand':''}</td><td><button type="button" class="btn s" data-a="userm" aria-label="Remove">✕</button></td></tr>`};
function useRows(){return [...document.querySelectorAll('#useb tr')].map(tr=>({item:tr.querySelector('[name=u_item]').value,qty:num(tr.querySelector('[name=u_qty]').value)})).filter(x=>x.item&&x.qty>0)}
function useFill(U){const b=$('#useb');if(!b)return;b.innerHTML=(U&&U.length?U:[{}]).map(useRow).join('')}
function useLast(){const f=$('#mf'),box=$('#uselast');if(!f||!box)return;const e=f.elements,x=lastUse(e.cust&&e.cust.value,e.phone&&e.phone.value,e.date&&e.date.value,F.rec.id);
 box.innerHTML=x?`<div class="note" style="margin:6px 0">Last time — <b>${fmD(x.date)}</b>${x.service?' · '+esc(x.service):''}${x.staff?' · by '+esc(x.staff):''}: ${esc(useTxt(x.used))} <button type="button" class="btn s" data-a="uselast" data-id="${esc(x.id)}">Same as last time</button></div>`:''}
function useForm(t){if(t!=='appt')return;const f=$('#mf'),nt=f.elements.note,w=nt&&nt.closest('.f');if(!w)return;
 w.insertAdjacentHTML('beforebegin',`<div class="useb" style="grid-column:1/-1;border:1px solid var(--line,#e3e4e8);border-radius:10px;padding:10px 12px"><b>Products used</b> <small class="mute">colour, developer, treatment — taken off stock</small>${L('item').length?'':`<p class="note" style="margin:6px 0">No products yet. Add each colour and product in ${go('stock','','Stock Items')} first (unit g, ml, tube or bottle).</p>`}<div id="uselast"></div><table style="width:100%"><tbody id="useb"></tbody></table><div class="rowa" style="gap:6px;margin-top:6px"><button type="button" class="btn s" data-a="useadd">+ Add product</button><button type="button" class="btn s" data-a="userec">Use the service recipe</button></div></div>`);
 useFill(F.rec.used||[]);useLast();
 const sv=f.elements.service;if(sv)sv.addEventListener('change',()=>{const r=recipes()[sv.value];if(r&&r.length&&!useRows().length)useFill(r)});
 ['cust','phone','date'].forEach(n=>{if(f.elements[n])f.elements[n].addEventListener('change',useLast)});
 if(!F.rec.id&&!(F.rec.used||[]).length&&sv&&sv.value){const r=recipes()[sv.value];if(r&&r.length)useFill(r)}}
document.addEventListener('change',e=>{const t=e.target;if(t&&t.name==='u_item'&&t.closest('#useb')){const i=byId(t.value),c=t.closest('tr').querySelector('[data-uinfo]');if(c)c.textContent=i?(i.uom||'')+' · '+onHand(i.id)+' on hand':''}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^(useadd|userm|userec|uselast|recsave)$/.test(b.dataset.a))return;e.preventDefault();const a=b.dataset.a;
 if(a==='useadd'){$('#useb').insertAdjacentHTML('beforeend',useRow());return}
 if(a==='userm'){const tr=b.closest('tr');if($('#useb').children.length>1)tr.remove();else{tr.querySelector('[name=u_item]').value='';tr.querySelector('[name=u_qty]').value=''}return}
 if(a==='userec'){const sv=$('#mf').elements.service,r=recipes()[sv&&sv.value];if(!r||!r.length)return toast('No recipe for this service yet — set it on the Product Usage page');return useFill(r)}
 if(a==='uselast'){const x=byId(b.dataset.id);if(x)useFill(JSON.parse(JSON.stringify(x.used||[])));return}
 if(a==='recsave'){if(SUSP||!canKey()||isClerk())return toast('Only the owner or accountant log-in can change this');const rec={};document.querySelectorAll('[data-rs]').forEach(tr=>{const sv=tr.dataset.rs,U=[...tr.querySelectorAll('.recit')].map(d=>({item:d.querySelector('select').value,qty:num(d.querySelector('input').value)})).filter(x=>x.item&&x.qty>0);if(U.length)rec[sv]=U});
  try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),use_rec:rec}));toast('Service recipes saved');render()}catch(err){toast('Not saved: '+(err&&err.message||err))}}});
function useAlerts(){if(!apptOK()||!canKey())return [];const low=L('item').filter(i=>num(i.min)&&onHand(i.id)<num(i.min));return low.length?[['w',`${low.length} product${low.length>1?'s are':' is'} below the reorder level: ${low.slice(0,3).map(itemLbl).join(', ')}${low.length>3?'…':''}`,'usage','']]:[]}
V.usage=()=>{const A=L('appt').filter(a=>apOK(a)&&inP(a.date)),U=A.filter(a=>(a.used||[]).length),ro=!(canKey()&&!isClerk()),rec=recipes(),q=String(Q.useq||'').trim().toLowerCase();
 const cost=u=>r2(num(u.qty)*num((byId(u.item)||{}).cost)),acost=a=>r2(sum(a.used||[],cost));
 const bp={};U.forEach(a=>(a.used||[]).forEach(u=>{const k=u.item;(bp[k]=bp[k]||{q:0,c:0,n:0}).q+=num(u.qty);bp[k].c+=cost(u);bp[k].n++}));
 const prodRows=L('item').map(i=>({i,u:bp[i.id]||{q:0,c:0,n:0},oh:onHand(i.id)})).filter(x=>x.u.q||num(x.i.min)&&x.oh<num(x.i.min)).sort((a,b)=>b.u.q-a.u.q||itemLbl(a.i).localeCompare(itemLbl(b.i)));
 const bs={};A.forEach(a=>{const k=a.service||'(no service)';const o=bs[k]=bs[k]||{n:0,c:0,rev:0};o.n++;o.c+=acost(a);o.rev+=num(a.price)});
 const bt={};A.forEach(a=>{const k=a.staff||'(no therapist)';const o=bt[k]=bt[k]||{n:0,c:0,u:0};o.n++;o.c+=acost(a);if((a.used||[]).length)o.u++});
 const totC=r2(sum(U,acost));
 const T=(h,rows)=>`<div class="tw"><table><thead><tr>${h.map((x,i)=>`<th${i?' class="num"':''}>${x}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td colspan="${h.length}" class="mute">Nothing in this period.</td></tr>`}</tbody></table></div>`;
 const hist=L('appt').filter(a=>apOK(a)&&(a.used||[]).length&&(!q||String(a.cust||'').toLowerCase().includes(q)||String(a.phone||'').replace(/\D/g,'').includes(q.replace(/\D/g,'')||'§'))).sort((a,b)=>String(b.date+b.time).localeCompare(a.date+a.time)).slice(0,q?100:15);
 const slot=(sv,i)=>{const u=(rec[sv]||[])[i]||{};return `<div class="recit rowa" style="gap:4px;margin:2px 0"><select ${ro?'disabled':''} aria-label="Product">${itemOpts(u.item||'','—')}</select><input type="number" step="any" min="0" value="${u.qty!=null?esc(String(u.qty)):''}" placeholder="Qty" style="width:80px" ${ro?'disabled':''} aria-label="Quantity"></div>`};
 const svcs=BKS().svcs;
 return head('Product usage',`<button class="btn" data-a="go" data-v="stock" data-q="">Stock Items</button>`,false)+`<p class="mute" style="margin-top:-8px">Colours and products used on appointments, ${fmD(from)} to ${fmD(to)} · ${U.length} of ${A.length} appointment${A.length===1?'':'s'} have products recorded · product cost <b>${RM(totC)}</b></p>`
 +`<h2>By product</h2>`+T(['Product','Times used','Quantity used','Cost (RM)','On hand','Reorder below'],prodRows.map(x=>`<tr><td>${esc(itemLbl(x.i))}${x.i.code?`<br><small class="mute">${esc(x.i.code)}</small>`:''}</td><td class="num">${x.u.n}</td><td class="num">${esc(String(r2(x.u.q)))} ${esc(x.i.uom||'')}</td><td class="num">${fm(x.u.c)}</td><td class="num ${num(x.i.min)&&x.oh<num(x.i.min)||x.oh<0?'r':''}"><b>${esc(String(x.oh))}</b> ${esc(x.i.uom||'')}</td><td class="num">${x.i.min?esc(String(x.i.min)):'—'}</td></tr>`).join(''))
 +`<h2>By service</h2>`+T(['Service','Appointments','Product cost (RM)','Per appointment (RM)','Price charged (RM)','Product cost share'],Object.entries(bs).sort((a,b)=>b[1].c-a[1].c).map(([k,o])=>`<tr><td>${esc(k)}</td><td class="num">${o.n}</td><td class="num">${fm(o.c)}</td><td class="num">${fm(o.n?o.c/o.n:0)}</td><td class="num">${fm(o.rev)}</td><td class="num">${o.rev?pct(o.c/o.rev):'—'}</td></tr>`).join(''))
 +`<h2>By therapist</h2>`+T(['Therapist','Appointments','With products recorded','Product cost (RM)'],Object.entries(bt).sort((a,b)=>b[1].c-a[1].c).map(([k,o])=>`<tr><td>${esc(k)}</td><td class="num">${o.n}</td><td class="num">${o.u}</td><td class="num">${fm(o.c)}</td></tr>`).join(''))
 +`<h2>Customer colour history</h2><div class="rowa" style="gap:8px;margin-bottom:8px"><input type="search" id="useq" placeholder="Customer name or phone" value="${esc(Q.useq||'')}" style="max-width:280px" aria-label="Find customer"></div>`+T(['Date','Customer','Service','Therapist','Products used'],hist.map(a=>`<tr><td class="nw">${fmD(a.date)}</td><td>${esc(a.cust||'')}${a.phone?`<br><small class="mute">${esc(a.phone)}</small>`:''}</td><td>${esc(a.service||'')}</td><td>${esc(a.staff||'')}</td><td>${esc(useTxt(a.used))}</td></tr>`).join('')).replace(/<th class="num">(Customer|Service|Therapist|Products used)<\/th>/g,'<th>$1</th>')
 +`<h2>Service recipes</h2><p class="note" style="margin-top:-4px">The usual products for each service. They fill in automatically on a new appointment and can be changed there.</p>`
 +(svcs.length?`<div class="tw"><table><thead><tr><th>Service</th><th>Product 1</th><th>Product 2</th><th>Product 3</th></tr></thead><tbody>${svcs.map(sv=>`<tr data-rs="${esc(sv.n)}"><td>${esc(sv.n)}</td><td>${slot(sv.n,0)}</td><td>${slot(sv.n,1)}</td><td>${slot(sv.n,2)}</td></tr>`).join('')}</tbody></table></div>${ro?'':'<div class="rowa" style="margin-top:8px"><button class="btn p" data-a="recsave">Save recipes</button></div>'}`:'<p class="mute">Add services in Booking settings first.</p>')
 +`<p class="note">Products come from ${go('stock','','Stock Items')} — set the unit (g, ml, tube or bottle), the opening quantity, the cost per unit and the reorder level. Each appointment's products are taken off stock and show in Stock Movements. Cancelled and no-show appointments are not counted.</p>`};
document.addEventListener('change',e=>{if(e.target&&e.target.id==='useq'){Q.useq=e.target.value;render()}});
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — salon product usage (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
