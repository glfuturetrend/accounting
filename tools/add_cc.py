"""Profit by department / project (cost centres), like AutoCount's project and department accounting:
- Company → set up departments / projects / branches once (on the report page).
- Sales invoices, credit / debit notes, purchase invoices and expenses get a "Department / project" field.
  Staff get a default department; their payroll and claims follow it (a claim can name its own).
- Reports → Profit by Department: one column per department / project plus "Not assigned", rows as the P&L,
  and the columns add up to the company P&L for the same dates. Each column can open its own P&L.
   python3 tools/add_cc.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

# records read through L() can be narrowed to one cost centre while a report is worked out
rep("const L=t=>R.filter(r=>r.t===t&&r.co===co);",
    "let CCF=null;const CCT=new Set(['sale','cn','dn','pur','exp','pay','claim']),CCU=new Set(['fa','jv','loan']);\n"
    "const ccOf=r=>r.t==='pay'?((R.find(x=>x.t==='staff'&&x.co===r.co&&x.name===r.staff)||{}).cc||''):r.t==='claim'?(r.cc||(R.find(x=>x.t==='staff'&&x.co===r.co&&x.name===r.staff)||{}).cc||''):(r.cc||'');\n"
    "const CCL=()=>{const x=sets().cc;return Array.isArray(x)?x.filter(Boolean):[]},CCOPTS=()=>['',...CCL()];\n"
    "const L=t=>CCF===null?R.filter(r=>r.t===t&&r.co===co):R.filter(r=>r.t===t&&r.co===co&&(CCT.has(t)?ccOf(r)===CCF:CCU.has(t)?CCF==='':true));")
CC = "['cc','Department / project','select',CCOPTS],"
for key in ['sale', 'cn', 'dn', 'pur']:
    i = s.index(' %s:{title:' % key)
    j = s.index("['items','Items','items']", i)
    s = s[:j] + CC + s[j:]
rep("['cat','Category','select',ECAT],['payee','Paid to'],", "['cat','Category','select',ECAT]," + CC + "['payee','Paid to'],")
rep("claim:{title:'Staff claim',f:[['staff','Staff','select',STAFF_OPTS],", "claim:{title:'Staff claim',f:[['staff','Staff','select',STAFF_OPTS]," + CC)
rep("staff:{title:'Staff',f:[['name','Name'],", "staff:{title:'Staff',f:[['name','Name'],['cc','Department / project (for profit by department)','select',CCOPTS],")
# hide the field until departments are set up
rep("sstForm(t);faForm(t);", "sstForm(t);faForm(t);ccForm();")
# menu
rep("['rpt','📊','Reports',['pl',", "['rpt','📊','Reports',['pl','ccpl',")
m = re.search(r"const VIEWS=\[\['dashboard','Dashboard'\],", s); assert m
s = s[:m.end()] + "['ccpl','Profit by Department'],"+ s[m.end():]

code = r"""
/* ---------- Profit by department / project ---------- */
function ccForm(){const f=$('#mf'),e=f&&f.elements.cc;if(!e||!e.closest)return;const w=e.closest('.f');if(w&&!CCL().length&&!e.value)w.hidden=true}
// the P&L of one cost centre ('' = not assigned)
function ccPL(cc,f,t){const keep=CCF;CCF=cc;try{return plCalc(f,t)}finally{CCF=keep}}
V.ccpl=()=>{const L0=CCL(),cols=[...L0,''],P=cols.map(c=>ccPL(c,from,to)),T=plCalc(from,to);
 const keys=[...new Set(P.flatMap(p=>Object.keys(p.rev)))].sort(),eks=[...new Set(P.flatMap(p=>Object.keys(p.ex)))].sort();
 const row=(l,fn,cl)=>`<tr class="${cl||''}"><td style="${l.startsWith('  ')?'padding-left:22px':''}">${esc(l.trim())}</td>${P.map(p=>`<td class="num">${fm(fn(p))}</td>`).join('')}<td class="num"><b>${fm(fn(T))}</b></td></tr>`;
 const exo=p=>num(p.trans)+num(p.exT)+num(p.sal)+num(p.stat)+num(p.cl)+num(p.dep);
 const body=[`<tr class="hh"><td>Revenue</td>${cols.map(()=>'<td></td>').join('')}<td></td></tr>`,...keys.map(k=>row('  '+k,p=>num(p.rev[k]))),row('Total revenue',p=>p.revT,'tot'),row('Cost of goods',p=>-p.cogs),row('Gross profit',p=>p.gp,'tot'),
  `<tr class="hh"><td>Expenses</td>${cols.map(()=>'<td></td>').join('')}<td></td></tr>`,row('  External transport / delivery',p=>-num(p.trans)),...eks.map(k=>row('  '+k,p=>-num(p.ex[k]))),row('  Salaries, allowances & OT',p=>-num(p.sal)),row('  Employer EPF, SOCSO & EIS',p=>-num(p.stat)),row('  Staff claims',p=>-num(p.cl)),row('  Depreciation',p=>-num(p.dep)),row('Total expenses',p=>-exo(p),'tot'),
  row('Gain / (loss) on fixed assets',p=>num(p.faGain)),row('Exchange gain / (loss)',p=>num(p.fx)),row('Net profit',p=>p.net,'tot'),`<tr><td class="mute">Net margin</td>${P.map(p=>`<td class="num mute">${p.revT?pct(p.net/p.revT):'—'}</td>`).join('')}<td class="num mute">${T.revT?pct(T.net/T.revT):'—'}</td></tr>`].join('');
 const chk=r2(sum(P,p=>p.net)-T.net);
 const setup=`<details class="card" style="margin-bottom:12px" ${L0.length?'':'open'}><summary><b>Departments / projects</b> <span class="mute">${L0.length?L0.map(esc).join(' · '):'none set up yet'}</span></summary><p class="mute">One per line, for example HQ, Branch Klang, Project Pavilion. Then choose one on each invoice, bill, expense and staff record.</p><textarea id="ccl" rows="4" style="width:100%">${esc(L0.join('\n'))}</textarea><div style="margin-top:8px"><button class="btn p" id="ccsave">Save list</button></div></details>`;
 return head('Profit by department / project','',false)+`<p class="mute" style="margin-top:-8px">${fmD(from)} to ${fmD(to)} · <span class="${Math.abs(chk)<0.01?'g':'r'}">${Math.abs(chk)<0.01?'Columns add up to the company profit ✓':'Columns differ from the company profit by '+RM(chk)}</span></p>`+setup+
  `<div class="tw"><div class="scroll"><table><thead><tr><th></th>${cols.map(c=>`<th class="num">${esc(c||'Not assigned')}</th>`).join('')}<th class="num">Company total</th></tr></thead><tbody>${body}</tbody></table></div></div>`+
  `<p class="note">Sales, credit / debit notes, purchases and expenses count under the department chosen on them. Payroll and claims follow the staff member’s department. Depreciation and journals are under “Not assigned”.</p>`};
document.addEventListener('click',async e=>{if(!e.target||e.target.id!=='ccsave')return;const cc=[...new Set($('#ccl').value.split('\n').map(x=>x.trim()).filter(Boolean))];
 try{await put(Object.assign({},sets(),{t:'set',co,id:sets().id||('set-'+uid()),cc}))}catch(err){return}toast('Departments / projects saved');render()});
Object.assign(HELP,{ccpl:['Profit for each department, branch or project.',['Open <b>Departments / projects</b> and type one per line, then <b>Save list</b>.','On each sales invoice, purchase invoice, credit / debit note and expense, choose the <b>Department / project</b>.','On each staff record, choose their department: their payroll and claims count there.','Choose the dates at the top. Each column is that department’s profit; the last column is the whole company.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — profit by department / project (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('ok')
