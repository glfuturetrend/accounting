"""Moving loading screen: the OMNIME dot logo ripples while the app opens and while data loads after sign-in.
It looks like the phone's start screen (same logo, size and background), so the hand-over is seamless.
   python3 tools/add_splash.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

# dots measured from icon-512.png: (y, x, r, colour)
D = [(136,232,12.9,'#d16bcb'),(136,279,13.9,'#db6dc6'),(184,184,12.7,'#bf67d6'),(184,232,16.6,'#c869d1'),(184,279,18.5,'#d16bcb'),(184,327,16.6,'#da6dc6'),
     (232,136,9.3,'#ae63e1'),(232,184,13.8,'#b765db'),(232,232,18.5,'#bf67d6'),(232,279,23.1,'#c969d0'),(232,327,18.5,'#d16bcb'),(232,375,13.9,'#db6dc6'),
     (279,136,8.6,'#a461e6'),(279,184,12.8,'#ae63e1'),(279,232,16.6,'#b665dc'),(279,279,18.5,'#bf67d6'),(279,327,16.6,'#c869d1'),(279,375,12.9,'#d16bcb'),
     (327,184,10.1,'#a561e6'),(327,232,12.8,'#ae63e1'),(327,279,13.8,'#b765db'),(327,327,12.8,'#bf67d6'),(374,279,9.3,'#ae63e1'),(375,232,8.6,'#a461e6')]
cx, cy = 279, 232
dots = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}" style="animation-delay:{round(((x-cx)**2+(y-cy)**2)**.5/47*0.13,2)}s"/>' for y, x, r, c in D)
html = f'''<div id="boot" role="status" aria-label="Loading OMNIME ACCOUNTING">
 <svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="120" fill="#0b0b0c"/><g>{dots}</g></svg>
 <p>Loading your books…</p>
</div>
<style>
#boot{{position:fixed;inset:0;z-index:200;background:#141517;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:opacity .3s ease}}
#boot.gone{{opacity:0;pointer-events:none}}
#boot svg{{width:min(61vw,330px);height:auto}}
#boot circle{{transform-box:fill-box;transform-origin:center;animation:bootdot 1.5s ease-in-out infinite}}
#boot p{{position:absolute;left:0;right:0;top:calc(50% + min(31vw,165px) + 22px);margin:0;text-align:center;color:#9aa0a8;font:500 15px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;opacity:0;animation:bootfade .4s ease 1.2s forwards}}
@keyframes bootdot{{0%,100%{{transform:scale(.62);opacity:.55}}45%{{transform:scale(1.08);opacity:1}}}}
@keyframes bootfade{{to{{opacity:1}}}}
@media (prefers-reduced-motion:reduce){{#boot circle{{animation:bootdim 2s ease-in-out infinite}}@keyframes bootdim{{50%{{opacity:.55}}}}}}
</style>
<script>
(function(){{var b=document.getElementById('boot'),t=null;
 window.bootShow=function(){{if(!b)return;clearTimeout(t);b.hidden=false;b.classList.remove('gone');t=setTimeout(window.bootHide,20000)}};
 window.bootHide=function(){{if(!b)return;clearTimeout(t);b.classList.add('gone');t=setTimeout(function(){{if(b.classList.contains('gone'))b.hidden=true}},350)}};
 t=setTimeout(window.bootHide,20000);}})();
</script>
'''
rep('<body>\n', '<body>\n' + html)
rep("function showAuth(){inApp=false;", "function showAuth(){window.bootHide&&bootHide();inApp=false;")
rep(" try{await loadAll();live();setTimeout(remTick,3000);",
    " window.bootShow&&bootShow();\n try{await loadAll();window.bootHide&&bootHide();live();setTimeout(remTick,3000);")
rep("}catch(e){setStatus((isNet(e)?'Offline — could not load data. ':'Could not load data: ')+(e.message||e))}}",
    "}catch(e){window.bootHide&&bootHide();setStatus((isNet(e)?'Offline — could not load data. ':'Could not load data: ')+(e.message||e))}}")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — moving loading screen (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
    # in the preview, keep the loading screen up 4 s so it can be seen
    s = s.replace("window.bootHide=function(){if(!b)return;", "window.bootHide=function(){if(!b)return;if(performance.now()<4000){clearTimeout(t);t=setTimeout(window.bootHide,4000-performance.now());return}", 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
