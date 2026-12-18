"""Documents already submitted to LHDN as an e-Invoice (status Submitted or Valid) can't be edited, cancelled or deleted.
Applies to every record type that carries an e-Invoice (sales invoices today; credit / debit notes and self-billed
e-Invoices use the same fields). Still allowed: recording payments, e-Invoice status updates, "emailed / WhatsApp sent"
ticks, the Drive link and a signed copy. Once the e-Invoice is cancelled at LHDN (or rejected / invalid) it can be edited again.
   python3 tools/add_einvlock.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

code = r"""
/* ---------- e-Invoice lock: once submitted to LHDN, a document can't be changed ---------- */
const EIK=[...PAYK,'sentEm','sentWa','link','signed','signedAt','signedBy'];
const einvLocked=r=>!!(r&&r.einvUuid&&/^(Submitted|Valid)$/.test(r.einvStatus||'Valid'));
function einvLockMsg(r){const can=r.einvAt&&Date.now()-Date.parse(r.einvAt)<72*3600e3;return `${r.no||'This document'} has been submitted to LHDN as an e-Invoice, so it can’t be changed or deleted. ${can?'Cancel the e-Invoice first (e-Invoice button — allowed within 72 hours of validation), or issue':'Issue'} a credit note or debit note instead.`}
function einvLockErr(old,rec){if(!einvLocked(old))return '';if(!rec)return einvLockMsg(old);
 const strip=x=>{const y=clean(x);EIK.forEach(k=>delete y[k]);return JSON.stringify(Object.keys(y).sort().map(k=>[k,y[k]]))};return strip(old)!==strip(rec)?einvLockMsg(old):''}
function einvLockForm(){const r=F&&F.rec&&F.rec.id&&byId(F.rec.id);if(!einvLocked(r))return;const m=$('#mf');
 m.querySelectorAll('.fg input,.fg select,.fg textarea,.fg button,#fx input,#fx select,#fx textarea,#fx button').forEach(e=>{e.disabled=true});
 m.querySelectorAll('.mb [data-a=del],.mb [type=submit]').forEach(e=>e.hidden=true);const cl=m.querySelector('.mb [data-a=close]');if(cl)cl.textContent='Close';
 const h=m.querySelector('h3');if(h)h.insertAdjacentHTML('afterend',`<div class="note" style="border-left:4px solid var(--acc);padding:8px 12px;margin:-4px 0 12px">🔒 <b>Submitted to LHDN (${esc(r.einvStatus||'Valid')}) — view only.</b> ${esc(einvLockMsg(r).replace(/^.*?deleted\. /,''))} Payments can still be recorded.</div>`)}
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
rep("const le=lockErr(byId(rec.id),rec);", "const le=einvLockErr(byId(rec.id),rec)||lockErr(byId(rec.id),rec);")
rep("{const le=lockErr(byId(id),null);", "{const le=einvLockErr(byId(id),null)||lockErr(byId(id),null);")
rep("sstForm(t);faForm(t);useForm(t);foldMore(t);$('#modal').hidden=false;fx(true);",
    "sstForm(t);faForm(t);useForm(t);foldMore(t);$('#modal').hidden=false;fx(true);einvLockForm();")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — e-Invoice lock (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
