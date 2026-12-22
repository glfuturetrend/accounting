# Sign-in: no self-service trial link. Website: demo link under the plans. White label normal price RM 8,000 (portal firm screen).
p='index.html';s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("""$('#alinks').innerHTML=m==='in'?'New here? <button type="button" class="lk" data-am="up">Start a free 14-day trial</button>':""","""$('#alinks').innerHTML=m==='in'?'':""")
WA='https://wa.me/60103568678?text=Hi%20OMNIME%2C%20I%27d%20like%20a%20live%20demo%20of%20OMNIME%20ACCOUNTING'
rep("""Prices in Malaysian ringgit. The 20% yearly discount applies to the software; Platinum's review and Diamond's bookkeeping fee are charged in full.</p>""",
    """Prices in Malaysian ringgit. The 20% yearly discount applies to the software; Platinum's review and Diamond's bookkeeping fee are charged in full.</p>
  <div class="sdemo"><div><b>See it before you pay.</b> Open the demo with sample data, or ask us for a live walk-through.</div><div class="sctas"><a class="sbtn p" href="demo-stock.html">Open the demo</a><a class="sbtn g" href="__WA__" target="_blank" rel="noopener">Book a live demo</a></div></div>""".replace("__WA__",WA))
rep(".aback{display:inline-block;",
    "#site .sdemo{margin-top:22px;background:#fff;border-radius:16px;padding:18px 22px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;box-shadow:0 0 0 1px rgba(0,0,0,.06)}\n#site .sdemo .sbtn.g{color:var(--v)}\n.aback{display:inline-block;")
# portal firm packages: white label normal price
rep("FIRMWLTO='2026-12-31';","FIRMWLTO='2026-12-31',FIRMWLRM=8000;")
rep("""<td>${fWlFree(x.n)?'<span class="pill">Free until 31 Dec 2026</span>':'Add-on'}</td>""","""<td>${fWlFree(x.n)?`<s class="mute">RM ${fm(FIRMWLRM)}</s> <span class="pill">Free until 31 Dec 2026</span>`:`RM ${fm(FIRMWLRM)} one-time setup`}</td>""")
rep("""<td>${fWlFree(99999)?'<span class="pill">Free until 31 Dec 2026</span>':'Add-on'}</td>""","""<td>${fWlFree(99999)?`<s class="mute">RM ${fm(FIRMWLRM)}</s> <span class="pill">Free until 31 Dec 2026</span>`:`RM ${fm(FIRMWLRM)} one-time setup`}</td>""")
rep("White label (your firm's own name and logo) is an add-on${","White label (your firm's own name and logo) is an add-on at RM ${fm(FIRMWLRM)} one-time setup${")
open(p,'w',encoding='utf-8').write(s)
t=open('tools/add_site.py',encoding='utf-8').read()
print('ok')
