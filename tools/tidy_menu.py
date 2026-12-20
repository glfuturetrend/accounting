"""Tidy-up after batch 1 (18 Dec 2026):
- menu: Reports keeps the statements and ledgers; a new "Checks & Compliance" group holds
  e-Invoice Check, SST, Bank Statement Match, Supplier Statement Match and Audit Pack.
- dashboard: the e-Invoice reminder is not repeated in "Needs attention" while the banner shows it.
   python3 tools/tidy_menu.py in.html out.html"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("['sell','🧾','Sales',['quotes','dos','sales','einvck','cnotes','dnotes','comm','customers']]",
    "['sell','🧾','Sales',['quotes','dos','sales','cnotes','dnotes','comm','customers']]")
rep("['rpt','📊','Reports',['auditpack','sst','pl','bs','cf','budget','bank','custpl','ar','ap','cstmt','sstmt','smatch']]",
    "['rpt','📊','Reports',['pl','bs','cf','budget','custpl','ar','ap','cstmt','sstmt']],['chk','✅','Checks & Compliance',['einvck','sst','bank','smatch','auditpack']]")
# the banner already says it; keep the RM10,000 alert, which the banner does not cover
rep("function einvAlerts(){const out=[],R0=einvRule();if(locked('einv'))return out;",
    "function einvAlerts(){const out=[],R0=einvRule();if(locked('einv'))return out;const bn=!!einvBanner();")
rep("if(R0.k==='unknown'){if(canKey()&&!isClerk()&&L('sale').length)out.push(",
    "if(R0.k==='unknown'){if(!bn&&canKey()&&!isClerk()&&L('sale').length)out.push(")
rep("if(lst.length&&a<=addD(lm.due,3))out.push(", "if(!bn&&lst.length&&a<=addD(lm.due,3))out.push(")
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
