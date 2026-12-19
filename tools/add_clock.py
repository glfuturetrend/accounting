"""Staff clock-in link (clock.html, sql/27-staff-clock.sql): selfie + GPS, server time.
In the app: the staff's personal link box also gives the clock-in link; Attendance & OT gets the clock-in rule
(anywhere, or only near the work sites with a distance) and a list of this month's clock-ins with the photo and map."""
import sys
src, dst = sys.argv[1], sys.argv[2]; preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s; n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)
rep("const lvUrl=k=>new URL('leave.html',location.href).href.split('#')[0]+'#k='+k;",
    "const lvUrl=k=>new URL('leave.html',location.href).href.split('#')[0]+'#k='+k;\nconst clkUrl=k=>new URL('clock.html',location.href).href.split('#')[0]+'#k='+k;")
rep('<div class="fg"><label class="f full"><span>Link</span><input id="lvu" readonly value="${esc(u)}"></label></div>',
    '<div class="fg"><label class="f full"><span>Leave link</span><input id="lvu" readonly value="${esc(u)}"></label><label class="f full"><span>Clock-in link (selfie + location)</span><input id="clku" readonly value="${esc(clkUrl(st.leaveKey))}"></label></div><p class="mute" style="font-size:13px;margin:4px 0 0">Both links use the same private key — <b>Make a new link</b> changes both. <a class="lk" href="https://wa.me/?text=${encodeURIComponent(`Hi ${st.name}, this is your personal link to clock in and out (it takes a selfie and your location). Please keep it to yourself:\\n${clkUrl(st.leaveKey)}`)}" target="_blank" rel="noopener">Send the clock-in link by WhatsApp</a></p>')
# Attendance page: rule + list
i = s.index('V.attend='); j = s.index('\nV.', i + 10)
k = s.rindex("<div class=\"mb\"><button type=\"button\" class=\"btn p\" data-a=\"otsave\">Save OT rules</button></div></form>`};", i, j)
s = s[:k] + "<div class=\"mb\"><button type=\"button\" class=\"btn p\" data-a=\"otsave\">Save OT rules</button></div></form>`+clkSection(m)};" + s[k + len("<div class=\"mb\"><button type=\"button\" class=\"btn p\" data-a=\"otsave\">Save OT rules</button></div></form>`};"):]
code = r"""
/* ---------- Staff clock-in link: rule and the month's clock-ins ---------- */
const CLK=()=>Object.assign({mode:'any',sites:[]},sets().clk||{});
function clkSection(m){const c=CLK(),A=L('att').filter(a=>a.via==='Clock link'&&String(a.date||'').slice(0,7)===m).sort((a,b)=>String(b.date).localeCompare(a.date)||String(a.staff).localeCompare(b.staff));
 const one=x=>x?`${x.photo?`<button class="btn s" data-a="attview" data-p="${esc(x.photo)}">📷 Photo</button> `:''}<a class="btn s" href="https://www.google.com/maps?q=${num(x.lat)},${num(x.lng)}" target="_blank" rel="noopener">📍 Map</a>${x.site?` <span class="pill g">${esc(x.site)}</span>`:''}`:'—';
 return `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">📱 Clock-in by phone (selfie + location)</h3>
 <p class="mute" style="margin-top:0">Each staff member clocks in and out from their own link (Staff Leave → the staff’s link button). The time is taken from the server, with a selfie and the phone’s location.</p>
 <div class="fg"><label class="f"><span>Where staff may clock in</span><select id="clkmode"><option value="any" ${c.mode!=='site'?'selected':''}>Anywhere</option><option value="site" ${c.mode==='site'?'selected':''}>Only near our work sites</option></select></label></div>
 <div id="clksites">${(c.sites||[]).map((z,i)=>`<div class="fg clks" style="align-items:end"><label class="f"><span>Site name</span><input data-k="name" value="${esc(z.name||'')}"></label><label class="f"><span>Latitude</span><input data-k="lat" type="number" step="any" value="${esc(z.lat??'')}"></label><label class="f"><span>Longitude</span><input data-k="lng" type="number" step="any" value="${esc(z.lng??'')}"></label><label class="f"><span>Within (metres)</span><input data-k="r" type="number" value="${esc(z.r??200)}"></label><button type="button" class="btn s" data-a="clkdel" data-i="${i}">Remove</button></div>`).join('')}</div>
 <div class="mb"><button type="button" class="btn" data-a="clkhere">+ Add a site at my current location</button><button type="button" class="btn" data-a="clkadd">+ Add a site</button><button type="button" class="btn p" data-a="clksave">Save</button></div>
 <h4>Clock-ins in ${esc(m)}</h4>${A.length?`<div class="scroll"><table><thead><tr><th>Date</th><th>Staff</th><th>In</th><th></th><th>Out</th><th></th></tr></thead><tbody>${A.map(a=>`<tr><td class="nw">${fmD(a.date)}</td><td>${esc(a.staff)}</td><td><b>${esc(a.in||'—')}</b></td><td class="nw">${one(a.clkIn)}</td><td><b>${esc(a.out||'—')}</b></td><td class="nw">${one(a.clkOut)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="mute">No phone clock-ins this month yet.</p>'}</div>`}
function clkRead(){const sites=[...document.querySelectorAll('#clksites .clks')].map(r=>{const o={};r.querySelectorAll('[data-k]').forEach(e=>o[e.dataset.k]=e.dataset.k==='name'?e.value.trim():e.value===''?null:+e.value);return o}).filter(z=>z.name||z.lat!=null);
 return {mode:$('#clkmode').value,sites}}
async function clkPut(clk){try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),clk}))}catch(e){return false}return true}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-a^="clk"]');if(!b)return;const a=b.dataset.a,c=clkRead();
 if(a==='clkadd'){c.sites.push({name:'',lat:null,lng:null,r:200});if(await clkPut(c))render()}
 else if(a==='clkdel'){c.sites.splice(+b.dataset.i,1);if(await clkPut(c))render()}
 else if(a==='clkhere'){if(!navigator.geolocation)return toast('This device cannot share its location');toast('Getting your location…');
  navigator.geolocation.getCurrentPosition(async p=>{c.sites.push({name:'Site '+(c.sites.length+1),lat:+p.coords.latitude.toFixed(6),lng:+p.coords.longitude.toFixed(6),r:200});if(await clkPut(c)){toast('Site added — give it a name and Save');render()}},()=>toast('Location not allowed on this device'),{enableHighAccuracy:true,timeout:20000})}
 else if(a==='clksave'){if(c.mode==='site'&&!c.sites.some(z=>z.lat!=null&&z.lng!=null))return toast('Add at least one site with its location first');if(await clkPut(c)){toast('Clock-in rule saved');render()}}});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — staff clock-in by phone (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s); print('ok')
