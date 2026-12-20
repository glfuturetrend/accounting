"""After log-in: a "Things to do today" pop-up with the company's open reminders (overdue first), each with an Open
button. Once a day per company; after the membership welcome when that shows."""
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)
# welcome → to-do list
rep('<button type="button" class="btn p" data-a="close">Let’s go</button>${p===\'bronze\'',
    '<button type="button" class="btn p" data-a="todonext">Let’s go</button>${p===\'bronze\'')
rep("if(t&&!BOSS()&&!SUSP&&META_OK){const k='gl.tierhi.'+co;if(ls.get(k)!==today()){ls.set(k,today());tierHello(p)}}}",
    "if(t&&!BOSS()&&!SUSP&&META_OK){const k='gl.tierhi.'+co;if(ls.get(k)!==today()){ls.set(k,today());tierHello(p);return}}if(META_OK&&!SUSP)setTimeout(todoHello,400)}")
code = r"""
/* ---------- After log-in: things to do today ---------- */
function todoHello(force){if(!force&&(F||!$('#modal').hidden))return;const k='gl.todo.'+co;if(!force&&ls.get(k)===today())return;let A=[];try{A=alerts()}catch(e){return}
 ls.set(k,today());if(!A.length){if(force)closeM();return}const red=A.filter(x=>x[0]==='r'),oth=A.filter(x=>x[0]!=='r'),L0=[...red,...oth],sh=L0.slice(0,8);F={t:'confirm',fn:null};
 const h=new Date().getHours(),g=h<12?'Good morning':h<18?'Good afternoon':'Good evening';
 $('#mf').innerHTML=`<div class="todohello"><h3>📋 Things to do today</h3><p class="mute">${g}${co?', '+esc(co):''} — ${L0.length} item${L0.length===1?'':'s'} need${L0.length===1?'s':''} your attention${red.length?`, <b class="r">${red.length} urgent</b>`:''}.</p>
 <ul class="todol">${sh.map((x,i)=>`<li class="${x[0]==='r'?'tr':'tw'}"><span class="dot"></span><span class="tt">${esc(x[1])}</span>${x[2]?`<button type="button" class="btn s" data-a="todoopen" data-v="${esc(x[2])}" data-q="${esc(x[3]||'')}">Open</button>`:''}</li>`).join('')}</ul>
 ${L0.length>sh.length?`<p class="mute">+ ${L0.length-sh.length} more on the Dashboard.</p>`:''}<div class="mb"><button type="button" class="btn" data-a="todoopen" data-v="dashboard" data-q="">See all on the Dashboard</button><button type="button" class="btn p" data-a="close">OK, got it</button></div></div>`;$('#modal').hidden=false}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-a="todonext"],[data-a="todoopen"]');if(!b)return;e.preventDefault();e.stopPropagation();
 if(b.dataset.a==='todonext'){closeM();setTimeout(()=>todoHello(),250);return}
 closeM();const v=b.dataset.v;Q[v]=b.dataset.q||'';if(location.hash.slice(1)===v)render();else location.hash='#'+v},true);
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
rep(".tbadge{display:inline-block;", ".todohello h3{margin:0 0 4px}.todol{list-style:none;padding:0;margin:10px 0;display:grid;gap:8px;max-height:52vh;overflow:auto}.todol li{display:flex;gap:10px;align-items:center;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--acc) 7%,transparent);border:1px solid color-mix(in srgb,var(--acc) 18%,transparent)}.todol li .tt{flex:1;font-size:14px;line-height:1.35}.todol .dot{width:9px;height:9px;border-radius:50%;flex:none;background:#d99a1e}.todol li.tr .dot{background:#e5484d;box-shadow:0 0 0 3px rgba(229,72,77,.2)}\n.tbadge{display:inline-block;")
open(p, 'w', encoding='utf-8').write(s); print('ok')
