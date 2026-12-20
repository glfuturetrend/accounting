"""Customer details link saves straight into Customers (needs sql/26-customer-link-direct.sql).
The Customers page card lists customers who came through the link in the last 30 days, with Edit;
the Dashboard notes new ones from the last 2 days.
   python3 tools/add_custdirect.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("It arrives here for you to check and add as a customer.</div>", "It is saved straight into your customer list.</div>")
rep("const ncReqs=()=>L('ncreq')", "const ncNew=d=>L('cust').filter(c=>num(c.viaLink)>Date.now()-d*864e5).sort((a,b)=>num(b.viaLink)-num(a.viaLink));\nconst ncReqs=()=>L('ncreq')")
rep(" ${rq.length?`<div class=\"tw\" style=\"margin-top:10px\"><table><thead><tr><th>Received</th><th>Name</th><th>e-Invoice details</th>",
    " ${ncNew(30).length?`<div style=\"margin-top:10px\"><b style=\"font-size:14px\">Received through the link (last 30 days) — already saved in Customers</b><div class=\"tw\" style=\"margin-top:6px\"><table><thead><tr><th>Received</th><th>Customer</th><th>e-Invoice details</th><th></th></tr></thead><tbody>${ncNew(30).map(c=>`<tr><td class=\"nw\">${esc(new Date(num(c.viaLink)).toLocaleString('en-MY',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</td><td><b>${esc(c.name)}</b>${c.trade?`<br><span style=\"font-size:13px\">${esc(c.trade)}</span>`:''}</td><td style=\"font-size:13px\">${esc([c.idtype&&(c.idtype+' '+(c.idno||'')),c.tin&&'TIN '+c.tin,c.msic&&'MSIC '+c.msic,c.sstno&&'SST '+c.sstno].filter(Boolean).join(' · '))}</td><td><button class=\"btn s\" type=\"button\" data-a=\"edit\" data-id=\"${esc(c.id)}\">Edit</button></td></tr>`).join('')}</tbody></table></div></div>`:''}\n ${rq.length?`<div class=\"tw\" style=\"margin-top:10px\"><table><thead><tr><th>Received</th><th>Name</th><th>e-Invoice details</th>")
rep("if(canKey()&&!isClerk()){const n=ncReqs().length;if(n)out.push(['w',`${n} customer${n===1?' has':'s have'} sent their details — check and add them on the Customers page`,'customers',''])}",
    "if(canKey()&&!isClerk()){const n=ncReqs().length;if(n)out.push(['w',`${n} customer${n===1?' has':'s have'} sent their details — check and add them on the Customers page`,'customers',''])}\n {const nn=ncNew(2);if(nn.length)out.push(['w',`${nn.length} customer${nn.length===1?'':'s'} sent their details through the customer link and ${nn.length===1?'was':'were'} saved in Customers: ${nn.slice(0,3).map(c=>c.name).join(', ')}${nn.length>3?'…':''}`,'customers',''])}")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — customer link saves straight into Customers (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
