"""Stock costing is FIFO only (first in, first out): no weighted-average choice any more.
   python3 tools/add_fifo.py index.html out.html"""
import sys
src,dst=sys.argv[1],sys.argv[2];s=open(src,encoding='utf-8').read()
def rep(a,b):
    global s;assert s.count(a)==1,a[:80];s=s.replace(a,b)
rep("const stkMethod=()=>STKSET().method==='fifo'?'fifo':'avg';","const stkMethod=()=>'fifo';")
rep("""<select id="stkm" ${ro?'disabled':''}><option value="avg" ${stkMethod()==='avg'?'selected':''}>Weighted average</option><option value="fifo" ${stkMethod()==='fifo'?'selected':''}>FIFO (first in, first out)</option></select>""",
    """<input value="FIFO (first in, first out)" disabled><small class="mute">The oldest stock is used up first, at its own cost.</small>""")
rep("{method:$('#stkm').value,locs:","{method:'fifo',locs:")
rep("'Set the costing method (weighted average or FIFO) and your locations, then <b>Save settings</b>.'","'Stock is costed FIFO (first in, first out). Set your locations, then <b>Save settings</b>.'")
rep("{h:'Value (RM)',n:1,sum:1,v:r=>r2(onHand(r.id)*num(r.cost))},","{h:'Value (RM)',n:1,sum:1,v:r=>{const x=stkRun(to)[r.id];return x?r2(x.val):r2(onHand(r.id)*num(r.cost))}},")
open(dst,'w',encoding='utf-8').write(s);print('ok')
