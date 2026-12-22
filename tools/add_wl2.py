# White label FOC for 151+ companies is a promotion until 31 Dec 2026; after that it is an add-on for every package.
p='index.html';s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("FIRMYR=0.2,FIRMWL=151; // FIRMYR: discount when paid for a year · FIRMWL: white label is free from this many companies",
    "FIRMYR=0.2,FIRMWL=151,FIRMWLTO='2026-12-31'; // FIRMYR: discount when paid for a year · FIRMWL/FIRMWLTO: white label free from this many companies, promotion until this date\nconst fWlFree=n=>n>=FIRMWL&&today()<=FIRMWLTO;")
rep("<td>${x.n>=FIRMWL?'<span class=\"pill\">Free</span>':'Add-on'}</td>","<td>${fWlFree(x.n)?'<span class=\"pill\">Free until 31 Dec 2026</span>':'Add-on'}</td>")
rep("<td></td><td></td><td><span class=\"pill\">Free</span></td></tr>","<td></td><td></td><td>${fWlFree(99999)?'<span class=\"pill\">Free until 31 Dec 2026</span>':'Add-on'}</td></tr>")
rep("White label (your firm's own name and logo) is free for ${FIRMWL} companies and above; for smaller packages it is an add-on.",
    "White label (your firm's own name and logo) is an add-on${today()<=FIRMWLTO?` — free for ${FIRMWL} companies and above until 31 Dec 2026 (promotion)`:''}.")
# website: promo wording, switched off automatically after the date
rep("<li>Your own name and logo on the portal with white-label — free for 151 companies and above</li>",
    "<li>Your own name and logo on the portal with white-label<span data-promo-until=\"2026-12-31\"> — free for 151 companies and above until 31 Dec 2026</span></li>")
rep('<div class="srow"><span>White-label (your name &amp; logo)</span><b>Free from 151 companies</b></div>',
    '<div class="srow"><span>White-label (your name &amp; logo)</span><b data-promo-until="2026-12-31" data-after="Add-on">Free from 151 companies until 31 Dec 2026</b></div>')
rep("document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-site]');",
    "document.querySelectorAll('[data-promo-until]').forEach(e=>{if(today()>e.dataset.promoUntil){if(e.dataset.after)e.textContent=e.dataset.after;else e.remove()}});\ndocument.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-site]');")
open(p,'w',encoding='utf-8').write(s)
t=open('tools/add_site.py',encoding='utf-8').read()
t=t.replace("<li>Your own name and logo on the portal with white-label — free for 151 companies and above</li>","<li>Your own name and logo on the portal with white-label<span data-promo-until=\"2026-12-31\"> — free for 151 companies and above until 31 Dec 2026</span></li>").replace('<b>Free from 151 companies</b>','<b data-promo-until="2026-12-31" data-after="Add-on">Free from 151 companies until 31 Dec 2026</b>')
open('tools/add_site.py','w',encoding='utf-8').write(t)
print('ok')
