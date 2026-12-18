"""Link the accounting portal to the separate delivery portal (delivery.html):
- Temporary Orders (DO) list: a Delivery column (status from the delivery portal, date, driver) and an "Open delivery portal" button;
- Product Usage shows only for companies with appointments.
   python3 tools/add_dvlink.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("&&!(k==='dos'&&!tdoOn());", "&&!(k==='dos'&&!tdoOn())&&!(k==='usage'&&!apptOK());")
rep("{h:'Deliver by',v:r=>r.ship||''},{h:'Items'",
    "{h:'Deliver by',v:r=>r.ship||''},{h:'Delivery',v:r=>dvStat(r),x:r=>dvPill(r)+(r.dsched?`<br><small class=\"mute\">${esc(fmD(r.dsched))}${r.dtime?' '+esc(r.dtime):''}${r.ddriver?' · '+esc(r.ddriver):''}</small>`:'')},{h:'Items'")
rep("Open DOs always show here, whatever the period.</div>`,'+ New temporary order')};",
    "Open DOs always show here, whatever the period.<br><span class=\"mute\">Delivery dates, drivers and status are kept in the delivery portal.</span> <a class=\"btn s\" href=\"delivery.html\" target=\"_blank\" rel=\"noopener\">Open delivery portal ↗</a></div>`,'+ New temporary order')};")
code = r"""
const dvStat=r=>r.status==='Cancelled'?'Cancelled':r.dstat||(r.dsched?'Scheduled':'To schedule');
const dvPill=r=>{const s0=dvStat(r),late=!['Delivered','Cancelled'].includes(s0)&&r.dsched&&r.dsched<today();return `<span class="pill ${s0==='Delivered'?'g':s0==='Cancelled'||late||s0.startsWith('Failed')?'r':'w'}">${esc(late?'Late — '+s0:s0)}</span>`};
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — delivery portal link (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('ok')
