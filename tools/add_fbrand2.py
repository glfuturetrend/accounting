# White-label logo upload in the firm's edit box (admin): the picture is shrunk and saved as a data address,
# so it shows in the portal header and on PDFs (the page's security settings block logos from other websites).
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)
rep('<label class="f"><span>Own logo address (white label, optional)</span><input name="bl" value="${esc(f.brand_logo||\'\')}" placeholder="https://…"></label>',
    '<label class="f"><span>Own logo (white label, optional) — upload PNG or JPG</span><input type="file" accept="image/png,image/jpeg" data-a="firmlogofile"><input name="bl" type="hidden" value="${esc(f.brand_logo||\'\')}"><span class="flogo" style="display:flex;align-items:center;gap:10px;margin-top:6px">${f.brand_logo&&/^data:image/.test(f.brand_logo)?`<img src="${esc(f.brand_logo)}" alt="" style="height:36px;max-width:160px;object-fit:contain;background:#fff;border-radius:6px;padding:2px">`:f.brand_logo?\'<small class="mute">Logo saved as a web address — upload the file instead so it shows.</small>\':\'<small class="mute">No logo yet</small>\'}${f.brand_logo?\'<button type="button" class="lk" data-a="firmlogoclr">Remove</button>\':\'\'}</span></label>')
rep(" if(t.dataset.a==='firmsel'){FIRMSEL=t.value;render()}",
    """ if(t.dataset.a==='firmsel'){FIRMSEL=t.value;render()}
 if(t.dataset.a==='firmlogofile'){const fl=t.files&&t.files[0];if(!fl)return;if(!/^image\\/(png|jpeg)$/.test(fl.type))return toast('Choose a PNG or JPG picture');
  const img=new Image(),url=URL.createObjectURL(fl);img.onload=()=>{const k=Math.min(1,600/img.width,240/img.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
   const d=c.toDataURL('image/png'),f2=t.closest('#mf');f2.querySelector('[name=bl]').value=d;f2.querySelector('.flogo').innerHTML=`<img src="${d}" alt="" style="height:36px;max-width:160px;object-fit:contain;background:#fff;border-radius:6px;padding:2px"> <small class="mute">Press Save to keep it</small>`};img.onerror=()=>toast('That picture could not be read');img.src=url}""")
rep(" if(a==='firmcalmon'){", " if(a==='firmlogoclr'){const f2=b.closest('#mf');f2.querySelector('[name=bl]').value='';f2.querySelector('.flogo').innerHTML='<small class=\"mute\">Logo removed — press Save</small>';return}\n if(a==='firmcalmon'){")
open(p, 'w', encoding='utf-8').write(s)
print('ok', p)
