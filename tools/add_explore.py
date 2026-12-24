# OMNIME Explore: a company can choose to be listed on omnime.com.my/explore.html (public directory by business field).
# Company Setup gets an "OMNIME Explore" card; the public page reads only opted-in companies through explore_list() (sql/33).
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)
rep("const BKURL=slug=>", """const EXCATS=['Hair salon','Barber','Nails','Beauty','Spa & massage','Wellness & fitness','Clinic & health','Pets','Food & drink','Retail & shop','Construction & building','Trading & supplies','Accounting & bookkeeping','Professional services','Education & training','Others'];
const EXSTATES=['Johor','Kedah','Kelantan','Kuala Lumpur','Labuan','Melaka','Negeri Sembilan','Pahang','Perak','Perlis','Pulau Pinang','Putrajaya','Sabah','Sarawak','Selangor','Terengganu'];
const EXURL=()=>location.origin+location.pathname.replace(/[^/]*$/,'')+'explore.html';
const BKURL=slug=>""")
CARD = r"""
 <div class="card" style="margin-top:14px"><b>OMNIME Explore — list ${esc(co)} on our public directory</b><p class="note" style="margin-top:2px">Customers browse businesses by field at <a href="${esc(EXURL())}" target="_blank" rel="noopener">${esc(EXURL().replace(/^https?:\/\//,''))}</a>. Only what you fill in below is shown. ${apptOK()&&BKS().on&&BKS().slug?'Your online booking page gets a <b>Book now</b> button.':''}</p><form id="exf" class="fg" style="margin-top:8px">
 <label class="f full" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="ex_on" style="width:auto;min-height:0" ${sets().ex_on==='true'?'checked':''}><span style="margin:0">Show ${esc(co)} on OMNIME Explore</span></label>
 <label class="f"><span>Name shown</span><input name="ex_name" maxlength="80" value="${esc(sets().ex_name||'')}" placeholder="${esc(BKS().title||co)}"></label>
 <label class="f"><span>Business field</span><select name="ex_cat">${EXCATS.map(c=>`<option ${c===(sets().ex_cat||'')?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
 <label class="f"><span>City / area</span><input name="ex_city" maxlength="60" value="${esc(sets().ex_city||'')}" placeholder="e.g. Petaling Jaya"></label>
 <label class="f"><span>State</span><select name="ex_state"><option value="">—</option>${EXSTATES.map(c=>`<option ${c===(sets().ex_state||'')?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
 <label class="f full"><span>Short description (up to 200 characters)</span><textarea name="ex_desc" rows="2" maxlength="200" placeholder="e.g. Korean hair colour and treatment studio in Setia Alam">${esc(sets().ex_desc||'')}</textarea></label>
 <label class="f"><span>WhatsApp number for customers (optional)</span><input name="ex_wa" maxlength="20" value="${esc(sets().ex_wa||'')}" placeholder="e.g. 012-345 6789"></label>
 <label class="f"><span>Website or Instagram link (optional)</span><input name="ex_web" maxlength="200" value="${esc(sets().ex_web||'')}" placeholder="https://…"></label>
 <div class="f full"><button class="btn p" type="button" data-a="saveex">Save Explore listing</button></div></form></div>"""
rep(" <div class=\"card\" style=\"margin-top:14px\"><b>Staff, customers &amp; suppliers</b> now have their own pages:", CARD.lstrip('\n') + "\n <div class=\"card\" style=\"margin-top:14px\"><b>Staff, customers &amp; suppliers</b> now have their own pages:")
rep(" else if(a==='savelists'){", """ else if(a==='saveex'){const f=$('#exf');if(!f)return;const v=Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid())});const on=f.elements.ex_on.checked,web=f.elements.ex_web.value.trim();
  if(web&&!/^https?:\\/\\/[^\\s]+\\.[^\\s]+$/i.test(web))return toast('The website link must start with https://');
  Object.assign(v,{ex_on:on?'true':'false',ex_name:f.elements.ex_name.value.trim().slice(0,80),ex_cat:f.elements.ex_cat.value,ex_city:f.elements.ex_city.value.trim().slice(0,60),ex_state:f.elements.ex_state.value,ex_desc:f.elements.ex_desc.value.trim().slice(0,200),ex_wa:f.elements.ex_wa.value.trim().slice(0,20),ex_web:web.slice(0,200)});
  if(on&&!v.ex_city)return toast('Add the city or area');await put(v);toast(on?'Listed on OMNIME Explore':'Explore listing saved (not shown)');render()}
 else if(a==='savelists'){""")
open(p, 'w', encoding='utf-8').write(s)
print('ok', p)
