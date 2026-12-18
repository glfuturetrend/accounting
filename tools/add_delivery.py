"""Delivery tracking for construction companies (delivery orders):
- each DO gets a delivery schedule: date, time, driver, lorry, status, received by, with a history of every update;
- Delivery Schedule page: to schedule, overdue, today, tomorrow and the next 14 days; filter by driver; WhatsApp the customer;
- clerks can update deliveries; dashboard reminder for today's and overdue deliveries.
Also: Product Usage shows only for companies with appointments.
   python3 tools/add_delivery.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("['dos','Temporary Orders (DO)']", "['dos','Temporary Orders (DO)'],['deliv','Delivery Schedule']")
rep("'quotes','dos','sales'", "'quotes','dos','deliv','sales'", 2)
rep("&&!(k==='dos'&&!tdoOn());", "&&!(k==='dos'&&!tdoOn())&&!(k==='deliv'&&!tdoOn())&&!(k==='usage'&&!apptOK());")
# delivery column on the DO list
rep("{h:'Deliver by',v:r=>r.ship||''},{h:'Items'", "{h:'Deliver by',v:r=>r.ship||''},{h:'Delivery',v:r=>dvStat(r),x:r=>dvPill(r)+(r.dsched?`<br><small class=\"mute\">${esc(fmD(r.dsched))}${r.dtime?' '+esc(r.dtime):''}</small>`:'')},{h:'Items'")
rep(" useAlerts().forEach(x=>out.push(x));", " dvAlerts().forEach(x=>out.push(x));\n useAlerts().forEach(x=>out.push(x));")

code = r'''
/* ---------- Delivery tracking (on delivery orders) ---------- */
const DVST=['To schedule','Scheduled','Out for delivery','Delivered','Failed — reschedule'];
const dvStat=r=>r.status==='Cancelled'?'Cancelled':r.dstat||(r.dsched?'Scheduled':'To schedule');
const dvDone=r=>['Delivered','Cancelled'].includes(dvStat(r));
const dvPill=r=>{const s0=dvStat(r),late=!dvDone(r)&&r.dsched&&r.dsched<today();return `<span class="pill ${s0==='Delivered'?'g':s0==='Cancelled'||late||s0.startsWith('Failed')?'r':s0==='Out for delivery'?'':'w'}">${esc(late?'Late — '+s0:s0)}</span>`};
const dvItems=r=>(r.items||[]).filter(i=>String(i.desc||'').trim()).map(i=>`${num(i.qty)}${i.unit?' '+i.unit:''} × ${i.desc}`).join('; ');
function dvBox(id){const r=byId(id);if(!r)return;F={t:'dupd',id};const st=dvStat(r)==='Cancelled'?'To schedule':dvStat(r),drv=[...new Set(L('tdo').map(x=>x.ddriver).filter(Boolean))],veh=[...new Set(L('tdo').map(x=>x.dveh).filter(Boolean))];
 $('#mf').innerHTML=`<h3>Delivery for ${esc(r.no)} · ${esc(r.cust||'')}</h3><p class="mute" style="margin-top:-4px">${esc(dvItems(r))}</p><div class="fg">
 <label class="f"><span>Delivery date</span><input name="dd" type="date" value="${esc(r.dsched||'')}"></label>
 <label class="f"><span>Time</span><input name="dt" value="${esc(r.dtime||'')}" placeholder="e.g. 9am–12pm" list="dl-dvt"></label>
 <label class="f"><span>Driver</span><input name="dr" value="${esc(r.ddriver||'')}" list="dl-dvd"></label>
 <label class="f"><span>Lorry / vehicle</span><input name="dv" value="${esc(r.dveh||'')}" placeholder="e.g. Lorry 3 tonne VBC 1234" list="dl-dvv"></label>
 <label class="f"><span>Status</span><select name="ds">${DVST.map(x=>`<option ${x===st?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
 <label class="f"><span>Received by (name, when delivered)</span><input name="drb" value="${esc(r.drecv||'')}"></label>
 <label class="f" style="grid-column:1/-1"><span>Note for this update (e.g. site not ready, customer asked for Monday)</span><input name="dn" value=""></label></div>
 <datalist id="dl-dvt"><option>8am–10am</option><option>9am–12pm</option><option>12pm–3pm</option><option>2pm–5pm</option><option>Whole day</option></datalist><datalist id="dl-dvd">${drv.map(x=>`<option>${esc(x)}</option>`).join('')}</datalist><datalist id="dl-dvv">${veh.map(x=>`<option>${esc(x)}</option>`).join('')}</datalist>
 ${(r.dlog||[]).length?`<details style="margin-top:8px"><summary>History (${r.dlog.length})</summary><ul style="margin:6px 0 0 18px;font-size:13px">${r.dlog.slice().reverse().map(l=>`<li><b>${esc(l.at)}</b> · ${esc(l.by||'')}: ${esc(l.msg)}</li>`).join('')}</ul></details>`:''}
 <div class="mb"><button type="button" class="btn" data-a="close">Cancel</button><button type="button" class="btn p" data-a="dvok">Save update</button></div>`;$('#modal').hidden=false}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b||!/^(dvupd|dvok|dvwa|dvfil)$/.test(b.dataset.a))return;const a=b.dataset.a;
 if(a==='dvfil'){Q.dvdrv=b.dataset.d||'';return render()}
 if(a==='dvupd')return dvBox(b.dataset.id);
 if(a==='dvwa'){const r=byId(b.dataset.id),cu=L('cust').find(x=>x.name===r.cust)||{},n=waNum(String(r.contact||'').match(/[\d+][\d\s-]{7,}/)?.[0]||cu.phone||'');if(!n||n.length<10)return toast('No phone number for '+(r.cust||'this customer')+' — add it to the DO contact or the customer');
  const msg=`Hi ${r.cust||''}, your delivery ${r.no} (${dvItems(r)}) is ${dvStat(r)==='Delivered'?'delivered':'scheduled on '+fmD(r.dsched||'')+(r.dtime?', '+r.dtime:'')}${r.ddriver?'. Driver: '+r.ddriver:''}${r.dveh?' ('+r.dveh+')':''}. Thank you — ${co}`;window.open('https://wa.me/'+n+'?text='+encodeURIComponent(msg),'_blank','noopener');return}
 if(a==='dvok'&&F&&F.t==='dupd'){if(SUSP||!canKey())return toast('Your log-in can only view');const r=byId(F.id),f=$('#mf'),g=n=>f.elements[n].value.trim();if(!r)return closeM();
  const v={dsched:g('dd'),dtime:g('dt'),ddriver:g('dr'),dveh:g('dv'),dstat:g('ds'),drecv:g('drb')};if(v.dstat!=='To schedule'&&!v.dsched)return toast('Choose the delivery date');if(v.dstat==='Delivered'&&!v.drecv)return toast('Key in who received the goods');
  const ch=[];if(v.dsched!==(r.dsched||'')||v.dtime!==(r.dtime||''))ch.push('date '+(v.dsched?fmD(v.dsched):'—')+(v.dtime?' '+v.dtime:''));if(v.ddriver!==(r.ddriver||''))ch.push('driver '+(v.ddriver||'—'));if(v.dveh!==(r.dveh||''))ch.push('vehicle '+(v.dveh||'—'));if(v.dstat!==dvStat(r))ch.push('status '+v.dstat);if(v.drecv!==(r.drecv||''))ch.push('received by '+v.drecv);if(g('dn'))ch.push('note: '+g('dn'));
  if(!ch.length)return closeM();const now=new Date(),at=today()+' '+String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  if(v.dstat==='Delivered'&&!r.ddone)v.ddone=at;
  try{await put(Object.assign({},r,v,{dlog:[...(r.dlog||[]),{at,by:myEmail(),msg:ch.join(' · ')}]}));closeM();toast('Delivery updated: '+r.no)}catch(err){toast('Not saved: '+(err&&err.message||err))}}});
function dvAlerts(){if(!tdoOn()||!canKey())return [];const a=today(),D=L('tdo').filter(r=>r.status!=='Cancelled'&&!dvDone(r)),out=[];
 const late=D.filter(r=>r.dsched&&r.dsched<a),tod=D.filter(r=>r.dsched===a);
 if(late.length)out.push(['r',`${late.length} delivery${late.length>1?' orders are':' order is'} past the delivery date and not delivered`,'deliv','']);
 if(tod.length)out.push(['w',`${tod.length} deliver${tod.length>1?'ies':'y'} scheduled today`,'deliv','']);return out}
V.deliv=()=>{const a=today(),tm=addD(a,1),end=addD(a,14),q=Q.dvdrv||'',ro=SUSP||!canKey();
 const all=L('tdo').filter(r=>r.status!=='Cancelled'),dvf=r=>!q||(r.ddriver||'')===q;
 const open=all.filter(r=>!dvDone(r)&&dvf(r)),drivers=[...new Set(all.map(x=>x.ddriver).filter(Boolean))].sort();
 const toS=open.filter(r=>!r.dsched).sort(byNo),late=open.filter(r=>r.dsched&&r.dsched<a).sort((x,y)=>String(x.dsched).localeCompare(y.dsched));
 const up=open.filter(r=>r.dsched&&r.dsched>=a&&r.dsched<=end).sort((x,y)=>String(x.dsched+(x.dtime||'')).localeCompare(y.dsched+(y.dtime||'')));
 const done=all.filter(r=>dvStat(r)==='Delivered'&&dvf(r)&&String(r.ddone||r.dsched||'')>=addD(a,-7)).sort((x,y)=>String(y.ddone||'').localeCompare(x.ddone||''));
 const row=r=>{const cu=L('cust').find(x=>x.name===r.cust)||{};return `<tr><td class="nw">${r.dsched?esc(fmD(r.dsched)):'—'}${r.dtime?`<br><small class="mute">${esc(r.dtime)}</small>`:''}</td><td class="nw"><button class="lk" data-a="edit" data-id="${esc(r.id)}">${esc(r.no)}</button></td><td>${esc(r.cust||'')}<br><small class="mute">${esc(r.addr||cu.addr||'')}</small></td><td style="max-width:280px">${esc(dvItems(r))}</td><td>${esc(r.ddriver||'')}${r.dveh?`<br><small class="mute">${esc(r.dveh)}</small>`:''}</td><td>${dvPill(r)}${r.drecv?`<br><small class="mute">received by ${esc(r.drecv)}</small>`:''}${(r.dlog||[]).length?`<br><small class="mute">${esc(r.dlog[r.dlog.length-1].at)}</small>`:''}</td><td><div class="rowa" style="flex-wrap:wrap">${ro?'':`<button class="btn s p" data-a="dvupd" data-id="${esc(r.id)}">Update</button>`}<button class="btn s wab" data-a="dvwa" data-id="${esc(r.id)}">WhatsApp</button><button class="btn s" data-a="pdf" data-id="${esc(r.id)}">DO PDF</button></div></td></tr>`};
 const sec=(t,rows,emp,cls)=>`<h2 class="${cls||''}">${t} <small class="mute">(${rows.length})</small></h2>`+(rows.length?`<div class="tw"><table><thead><tr><th>Date</th><th>DO</th><th>Customer · site</th><th>Items</th><th>Driver · vehicle</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>`:`<p class="mute">${emp}</p>`);
 const byDay=[];up.forEach(r=>{const d=r.dsched;let g=byDay.find(x=>x.d===d);if(!g)byDay.push(g={d,rows:[]});g.rows.push(r)});
 const kp=(l,n,c)=>`<div class="card"><small>${l}</small><strong class="${c||''}">${n}</strong></div>`;
 return head('Delivery schedule',`${drivers.length?`<div class="rowa" style="gap:4px;flex-wrap:wrap"><button class="btn s${q?'':' p'}" data-a="dvfil" data-d="">All drivers</button>${drivers.map(d=>`<button class="btn s${q===d?' p':''}" data-a="dvfil" data-d="${esc(d)}">${esc(d)}</button>`).join('')}</div>`:''}<button class="btn p" data-a="new" data-t="tdo">+ New DO</button>`,false)
 +`<div class="kp">${kp('To schedule',toS.length,toS.length?'w':'')}${kp('Late',late.length,late.length?'r':'')}${kp('Today',up.filter(r=>r.dsched===a).length)}${kp('Tomorrow',up.filter(r=>r.dsched===tm).length)}${kp('Next 14 days',up.length)}</div>`
 +(late.length?sec('Late — past the delivery date',late,'','r'):'')+sec('To schedule',toS,'Every open DO has a delivery date.')
 +(byDay.length?byDay.map(g=>sec((g.d===a?'Today · ':g.d===tm?'Tomorrow · ':'')+esc(fmD(g.d)),g.rows,'')).join(''):sec('Next 14 days',[],'Nothing scheduled in the next 14 days.'))
 +sec('Delivered in the last 7 days',done,'None yet.')
 +`<p class="note">Press <b>Update</b> to set the date, time, driver and lorry, then change the status as the goods go out and arrive. Every update is kept in the DO's history with who made it and when. Clerks can update deliveries. <b>WhatsApp</b> sends the customer the schedule.</p>`};
'''
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")

if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — delivery tracking (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
