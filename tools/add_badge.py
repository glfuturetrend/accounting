"""Tier badges: a metal shield drawn for each membership (stars for Bronze / Silver / Gold, a sparkle for Platinum,
a gem for Diamond, a crown for Supreme VIP) in the tier's own colours, in place of the medal emojis."""
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)
code = r"""
/* ---------- Tier badge (shield in the tier's metal) ---------- */
let TBN=0;
function tierBadge(p,sz){if(!TIER[p])return '';const id='tb'+(++TBN),star=(cx,cy,r)=>{let d='';for(let i=0;i<10;i++){const a=Math.PI/5*i-Math.PI/2,rr=i%2?r*0.45:r;d+=(i?'L':'M')+(cx+rr*Math.cos(a)).toFixed(2)+' '+(cy+rr*Math.sin(a)).toFixed(2)}return d+'Z'};
 const sym={bronze:star(50,54,17),silver:star(37,55,13)+star(63,55,13),gold:star(50,44,12)+star(32,62,11)+star(68,62,11),
  platinum:'M50 30 C53 46 54 47 70 50 C54 53 53 54 50 70 C47 54 46 53 30 50 C46 47 47 46 50 30Z',
  diamond:'M34 40 L42 32 H58 L66 40 L50 70 Z',vip:'M30 64 L27 38 L40 50 L50 32 L60 50 L73 38 L70 64 Z'}[p];
 const extra=p==='diamond'?'<path d="M34 40 H66 M42 32 L46 40 L50 70 L54 40 L58 32" fill="none" stroke="var(--tx3)" stroke-width="1.6" opacity=".9"/>':p==='vip'?'<rect x="30" y="66" width="40" height="5" rx="2" fill="var(--txk)" opacity=".9"/><circle cx="27" cy="36" r="3" fill="var(--tx3)"/><circle cx="50" cy="30" r="3.4" fill="var(--tx3)"/><circle cx="73" cy="36" r="3" fill="var(--tx3)"/>':p==='platinum'?'<circle cx="50" cy="50" r="23" fill="none" stroke="var(--txk)" stroke-width="2" opacity=".55"/>':'';
 return `<svg class="tbadge" width="${sz}" height="${Math.round(sz*1.04)}" viewBox="0 0 100 104" aria-hidden="true"><defs><linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--tx3)"/><stop offset=".35" style="stop-color:var(--tx2)"/><stop offset=".7" style="stop-color:var(--tx1)"/><stop offset="1" style="stop-color:var(--tx2)"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--tx1)"/><stop offset="1" style="stop-color:var(--txm)"/></linearGradient><linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--tx3)"/><stop offset="1" style="stop-color:var(--tx2)"/></linearGradient></defs>
 <path d="M50 3 L91 17 V51 C91 77 73 94 50 101 C27 94 9 77 9 51 V17 Z" fill="url(#${id}a)"/><path d="M50 11 L83 22 V51 C83 72 68 86 50 92 C32 86 17 72 17 51 V22 Z" fill="url(#${id}b)"/><path d="M50 11 L83 22 V40 C66 30 34 30 17 40 V22 Z" fill="#fff" opacity=".08"/>
 <path d="${sym}" fill="url(#${id}c)" stroke="var(--txk)" stroke-width="1" stroke-linejoin="round"/>${extra}</svg>`}
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
rep('<div class="medal">${t.ic}</div>', '<div class="medal">${tierBadge(p,p===\'vip\'?104:92)}</div>')
rep("bd.innerHTML=t?`${t.ic} <b>", "bd.innerHTML=t?`${tierBadge(p,16)} <b>")
rep('<div class="dgreet" style="background:${t.top.replace(\'#141517\',\'#2a2c31\')}"><span style="font-size:26px">${t.ic}</span>', '<div class="dgreet" style="background:${t.top.replace(\'#141517\',\'#2a2c31\')}"><span class="tier-${tp}" style="display:inline-flex">${tierBadge(tp,38)}</span>')
rep("#tierb{margin-left:10px;", ".tbadge{display:inline-block;vertical-align:middle;filter:drop-shadow(0 2px 6px rgba(0,0,0,.35))}\n#tierb .tbadge{vertical-align:-3px;margin-right:2px}\n#tierb{margin-left:10px;")
open(p, 'w', encoding='utf-8').write(s); print('ok')
