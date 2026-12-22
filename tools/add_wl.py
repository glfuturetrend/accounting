# White label: free (FOC) for firm packages of 151 companies and above; add-on for smaller packages.
p='index.html';s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("FIRMYR=0.2; // FIRMYR: discount when paid for a year","FIRMYR=0.2,FIRMWL=151; // FIRMYR: discount when paid for a year · FIRMWL: white label is free from this many companies")
rep('<th class="n">Works out per company / month</th></tr></thead><tbody>${FPKG.map(x=>`<tr${pk&&x.n===pk.n?\' style="font-weight:700"\':\'\'}><td>Up to ${x.n} companies</td><td class="n">${fm(x.mo)}</td><td class="n">${fm(x.mo*12*(1-FIRMYR))}</td><td class="n">${fm(x.rate)}</td></tr>`).join(\'\')}<tr><td>Above ${FPKG[FPKG.length-1].n} companies</td><td class="n">Quote</td><td></td><td></td></tr>',
    '<th class="n">Works out per company / month</th><th>White label</th></tr></thead><tbody>${FPKG.map(x=>`<tr${pk&&x.n===pk.n?\' style="font-weight:700"\':\'\'}><td>Up to ${x.n} companies</td><td class="n">${fm(x.mo)}</td><td class="n">${fm(x.mo*12*(1-FIRMYR))}</td><td class="n">${fm(x.rate)}</td><td>${x.n>=FIRMWL?\'<span class="pill">Free</span>\':\'Add-on\'}</td></tr>`).join(\'\')}<tr><td>Above ${FPKG[FPKG.length-1].n} companies</td><td class="n">Quote</td><td></td><td></td><td><span class="pill">Free</span></td></tr>')
rep("Pay for a year in advance and get ${FIRMYR*100}% off.</p></div>`+(ADMIN?firmNewCard():'')",
    "Pay for a year in advance and get ${FIRMYR*100}% off. White label (your firm's own name and logo) is free for ${FIRMWL} companies and above; for smaller packages it is an add-on.</p></div>`+(ADMIN?firmNewCard():'')")
# website wording
rep("<li>Your own name and logo on the portal with white-label</li>","<li>Your own name and logo on the portal with white-label — free for 151 companies and above</li>")
rep('<div class="srow"><span>White-label (your name &amp; logo)</span><b>Included</b></div>','<div class="srow"><span>White-label (your name &amp; logo)</span><b>Free from 151 companies</b></div>')
open(p,'w',encoding='utf-8').write(s)
t=open('tools/add_site.py',encoding='utf-8').read()
t=t.replace("<li>Your own name and logo on the portal with white-label</li>","<li>Your own name and logo on the portal with white-label — free for 151 companies and above</li>").replace('<div class="srow"><span>White-label (your name &amp; logo)</span><b>Included</b></div>','<div class="srow"><span>White-label (your name &amp; logo)</span><b>Free from 151 companies</b></div>')
open('tools/add_site.py','w',encoding='utf-8').write(t)
print('ok')
