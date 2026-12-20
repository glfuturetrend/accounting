"""Fix: "A new version of OMNIME ACCOUNTING is ready" showed every time.
The check counted this page's inline scripts while the page was still loading, so the scripts further down
(install-as-app, loading screen) were missing and the copy on the server always looked different.
Now the page's own scripts are counted at check time, and Refresh loads a fresh copy (not the browser's cached one).
   python3 tools/fix_newver.py index.html out.html"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)
rep("(()=>{const mine=[...document.scripts].filter(x=>!x.src).map(x=>x.textContent.length).sort().join(',');let shown=false;",
    "(()=>{const sig=dc=>[...dc.querySelectorAll('script:not([src])')].map(x=>x.textContent.length).sort().join(',');let shown=false;\n try{const u=new URL(location.href);if(u.searchParams.has('fresh')){u.searchParams.delete('fresh');history.replaceState(null,'',u.pathname+u.search+u.hash)}}catch(e){}")
rep("const srv=[...d.querySelectorAll('script:not([src])')].map(x=>x.textContent.length).sort().join(',');if(srv&&srv!==mine){",
    "const srv=sig(d),mine=sig(document);if(srv&&srv!==mine){")
rep("b.querySelector('button').onclick=()=>location.reload();",
    "b.querySelector('button').onclick=()=>{const u=new URL(location.href);u.searchParams.set('fresh',Date.now());location.replace(u.pathname+u.search+u.hash)};")
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
