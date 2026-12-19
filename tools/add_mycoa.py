"""Chart of accounts numbered the Malaysian way (as SQL Account / AutoCount): 1xx capital, 2xx fixed assets,
3xx current assets (310 cash & banks), 4xx liabilities, 5xx income (500 sales), 6xx cost of sales & purchases,
9xx expenses. Codes only — accounts, balances and any code the user typed themselves stay as they are."""
import sys
p = sys.argv[1]; s = open(p, encoding='utf-8').read()
NEW = {'cash':'310-000','ar':'300-000','exPre':'305-000','od':'306-000','stock':'330-000','fa':'200-000','oa':'210-000',
 'ap':'400-000','exAcc':'405-000','oc':'406-000','sst':'410-000','tax':'411-000','clPay':'420-000','salPay':'421-000','statPay':'422-000',
 'loan':'430-000','hp':'431-000','bl':'432-000','share':'100-000','res':'110-000','ob':'120-000','reBf':'150-000',
 'disc':'510-000','oth':'530-000','gain':'531-000','cogs':'610-000','stkchg':'620-000','capfa':'690-000',
 'trans':'910-000','sal':'920-000','statR':'921-000','claims':'922-000','fx':'532-000','dep':'930-000'}
i = s.index('const GLFIX={'); j = s.index('};', i) + 2; blk = s[i:j]
import re
for k, code in NEW.items():
    blk, n = re.subn(r"(\b%s:\[')\d{4}(')" % re.escape(k), r"\g<1>%s\2" % code, blk); assert n == 1, k
s = s[:i] + blk + s[j:]
def rep(a, b):
    global s; assert s.count(a) == 1, a[:80]; s = s.replace(a, b)
rep("B.forEach((b,i)=>add('bank:'+b.id,String(1010+i),'Bank — '+b.name,'A','bank'));else add('bank:','1010','Bank','A','bank');",
    "B.forEach((b,i)=>add('bank:'+b.id,'310-'+String(i+1).padStart(3,'0'),'Bank — '+b.name,'A','bank'));else add('bank:','310-001','Bank','A','bank');")
rep("rc.forEach((c,i)=>add('rev:'+c,String(4000+Math.min(i+1,89)).padStart(4,'0'),'Sales — '+c,'I','rev'));",
    "rc.forEach((c,i)=>add('rev:'+c,'500-'+String(Math.min(i+1,999)).padStart(3,'0'),'Sales — '+c,'I','rev'));")
rep("ec.forEach((c,i)=>add('exp:'+c,String(6000+Math.min(i+1,799)),c,'X','exp'));",
    "ec.forEach((c,i)=>add('exp:'+c,'900-'+String(Math.min(i+1,899)).padStart(3,'0'),c,'X','exp'));")
open(p, 'w', encoding='utf-8').write(s); print('ok')
