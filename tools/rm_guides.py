# Remove the Registration Guides page (and its public page guides.html links) from the portal.
import re
p='index.html';s=open(p,encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:70],s.count(a)); s=s.replace(a,b)
rep("['guides','Registration Guides'],","")
rep("${k.g?` · <a href=\"${esc(guideUrl(k.g))}\" target=\"_blank\" rel=\"noopener\">How to register</a>`:''}","")
i=s.index('/* ---------- registration guides (public page guides.html) ---------- */');j=s.index('/* ---------- client passwords',i)
assert j-i<4000,(j-i); s=s[:i]+s[j:]
s,n=re.subn(r"\n? if\(a==='gdcopy'\)\{[^\n]*\}return\}",'',s); assert n==1,n
s,n=re.subn(r'"guides": \["[^"]*", \[[^\]]*\]\], ?','',s); assert n==1,n
assert 'guideUrl' not in s and 'GUIDES' not in s and 'guides.html' not in s, [x for x in ('guideUrl','GUIDES','guides.html') if x in s]
open(p,'w',encoding='utf-8').write(s);print('ok')
