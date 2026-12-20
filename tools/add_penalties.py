"""Deadlines & penalties: what each obligation costs on time, and what happens when it is late.
- Checks & Compliance → Deadlines & Penalties: one card per obligation (employment contract stamping, EPF,
  SOCSO & EIS, PCB, Form E / EA, SST, e-Invoice, income tax, other stamped documents), marked "Applies to you"
  from the company's own data, with the deadline, the normal cost, the late penalties and the official source.
- New-staff reminders say the penalty in ringgit (stamping: RM50, then RM100) instead of "penalty may apply",
  and employment contracts of RM3,000 a month or less (signed from 2026) are no longer flagged — they are exempt.
   python3 tools/add_penalties.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

rep("{k:'stamped',short:'stamp the employment contract',l:'Employment contract stamped at LHDN (e-Duti Setem)',due:30,how:'Use LHDN MyTax e-Duti Setem, then upload the stamping document.'},",
    "{k:'stamped',short:'stamp the employment contract (RM10)',l:'Employment contract stamped at LHDN (e-Duti Setem) — RM10; not needed if salary is RM3,000 a month or less',due:30,how:'Use LHDN MyTax e-Duti Setem, then upload the stamping document.',when:x=>!(String(x.join||'')>='2026-01-01'&&num(x.salary)>0&&num(x.salary)<=3000),\n  pen:(due,a)=>a<=addMon(due,3)?`penalty now RM50 on top of the RM10 duty — RM100 after ${ldate(addMon(due,3))}`:'penalty now RM100 on top of the RM10 duty'},")
rep("penalty may apply). ${k.how}", "${k.pen?k.pen(due,a):'penalty may apply'}). ${k.how}")
rep("30 days from joining on ${ldate(x.join)}). ${k.how}", "30 days from joining on ${ldate(x.join)}${k.pen?'; late = RM50 penalty, RM100 after 3 months':''}). ${k.how}")
rep("['stamped','Employment contract stamped on (LHDN stamp duty, within 30 days of joining)','date']",
    "['stamped','Employment contract stamped on (RM10 LHDN stamp duty within 30 days of signing; exempt if salary RM3,000 a month or less)','date']")
rep("['chk','✅','Checks & Compliance',['einvck','einvcons','einvsb','sst',", "['chk','✅','Checks & Compliance',['penal','einvck','einvcons','einvsb','sst',")
rep("['einvck','e-Invoice Check'],", "['penal','Deadlines & Penalties'],['einvck','e-Invoice Check'],")

code = r"""
/* ---------- Deadlines & penalties (checked December 2026 — rules change; each card links to the source) ---------- */
const PENS=[
 {k:'stamp',t:'Employment contract stamping (LHDN stamp duty)',ap:()=>L('staff').some(x=>!x.resign),
  due:'Within 30 days of signing (30 days after it reaches Malaysia if signed abroad).',cost:'RM10 per contract. Contracts signed from 1 January 2026 with a monthly wage of RM3,000 or less are exempt — no stamping needed. Above RM3,000, stamp the main employment contract.',
  late:[['Stamped up to 3 months after the deadline','RM50 (or 10% of the duty, whichever is higher)'],['Stamped more than 3 months after the deadline','RM100 (or 20% of the duty, whichever is higher)'],['Not stamped at all','The contract can’t be used as evidence in court until the duty and penalty are paid']],
  src:'https://www.hasil.gov.my/en/stamp-duty/penalty-stamp-duty/',sl:'LHDN — Penalty (Stamp Duty)'},
 {k:'epf',t:'EPF (KWSP) contributions',ap:()=>L('staff').some(x=>!x.resign&&x.cat==='Local'),
  due:'By the 15th of the following month (e.g. December salaries → 15 January).',cost:'Employee 11% + employer 12% / 13%.',
  late:[['Paid after the 15th','Late payment charge: the EPF dividend rate + 1% a year on the late amount, at least RM10 (rounded up to the next ringgit)'],['Also','Dividend for the late period, credited to the staff’s EPF accounts'],['Not paid','Court action against the company and directors']],
  src:'https://www.kwsp.gov.my/en/others/resource-centre/tools/late-payment-charge-calculator',sl:'KWSP — late payment charge calculator'},
 {k:'socso',t:'SOCSO & EIS (PERKESO) contributions',ap:()=>L('staff').some(x=>!x.resign&&x.cat!=='None'),
  due:'By the 15th of the following month.',cost:'Per the PERKESO contribution tables.',
  late:[['Paid after the 15th','Interest 6% a year for each day late, at least RM5 a month'],['Not paid / not registered','Compound or court: fine up to RM10,000, up to 2 years’ jail, or both']],
  src:'https://www.perkeso.gov.my/en/contribution-payment/',sl:'PERKESO — Contribution payment'},
 {k:'pcb',t:'PCB / MTD (monthly tax deduction)',ap:()=>L('staff').some(x=>!x.resign),
  due:'Deducted from salary and paid to LHDN by the 15th of the following month.',cost:'Per LHDN’s PCB calculation.',
  late:[['Paid late, not deducted or wrong amount','Fine RM200–RM20,000, up to 6 months’ jail, or both (Income Tax Act s.107 / s.120)'],['Also','PCB that wasn’t deducted becomes a debt the company owes LHDN']],
  src:'https://www.hasil.gov.my/wp-content/uploads/Majikan-Dan-Pekerja-_-Lembaga-Hasil-Dalam-Negeri-Malaysia.pdf',sl:'LHDN — Employers and employees'},
 {k:'forme',t:'Form E + CP8D (employer’s return) and EA forms',ap:()=>true,
  due:'EA forms to staff by 28 / 29 February. Form E by 31 March (e-Filing on MyTax) — every company, even with no staff.',cost:'Free.',
  late:[['Late or not filed / EA not given','Fine RM200–RM20,000, up to 6 months’ jail, or both (Income Tax Act s.120)']],
  src:'https://www.hasil.gov.my/wp-content/uploads/sample_of_form_e_2025_2.pdf',sl:'LHDN — Form E'},
 {k:'sst',t:'SST return (SST-02) and payment',ap:()=>!!(sets().sstno),
  due:'Every 2 months, by the last day of the month after the taxable period.',cost:'The SST you charged.',
  late:[['1–30 days late','10% of the unpaid SST'],['31–60 days late','+15% (25% in total)'],['61–90 days late','+15% (40% in total — the maximum)']],
  src:'https://www.3ecpa.com.my/resources/sales-and-service-tax-sst/sales-and-service-tax-sst-penalties-and-offences-in-malaysia/',sl:'SST penalties and offences'},
 {k:'einv',t:'e-Invoice (MyInvois)',ap:()=>{try{const R0=einvRule();return R0.k==='mandatory'||!!R0.vol}catch(e){return false}},
  due:'Each sale: within 72 hours. Consolidated e-Invoice: within 7 days after the month ends. Self-billed: by the end of the month after you pay.',cost:'Free.',
  late:[['Not issued (incl. consolidated or self-billed)','Fine RM200–RM20,000 per offence, up to 6 months’ jail, or both (Income Tax Act s.120)'],['Wrong details on a validated e-Invoice','Same — fix with a credit / debit note']],
  src:'https://www.crowe.com/my/insights/e-invoice-special-voluntary-disclosure-programme-malaysia',sl:'Crowe — e-Invoice penalties'},
 {k:'tax',t:'Income tax balance (Form C / B / P)',ap:()=>true,
  due:'Form C: 7 months after the financial year ends. Pay the balance by the same date.',cost:'The tax on your profit.',
  late:[['Balance paid late','10% of the unpaid tax'],['Still unpaid 60 days later','A further 5% of what is still owing'],['Form not filed on time','Penalty under the Income Tax Act s.112(3)']],
  src:'https://www.payrollpanda.my/?p=32492',sl:'Late payment of tax'},
 {k:'stampo',t:'Other documents that need stamping (tenancy, loan, sale agreements…)',ap:()=>true,
  due:'Within 30 days of signing.',cost:'Depends on the document (e.g. tenancy: by rent and term).',
  late:[['Up to 3 months late','RM50 or 10% of the duty, whichever is higher'],['More than 3 months late','RM100 or 20% of the duty, whichever is higher']],
  src:'https://www.hasil.gov.my/en/stamp-duty/penalty-stamp-duty/',sl:'LHDN — Penalty (Stamp Duty)'}];
function penStampList(){const a=today(),k=NSTASKS.find(x=>x.k==='stamped');return L('staff').filter(x=>x.join&&!(x.resign&&x.resign<=a)&&!x.stamped&&nsApplies(k,x)&&x.join>='2026-01-01').map(x=>{const due=addDays(x.join,30);return {x,due,late:a>due,pen:a<=due?'':a<=addMon(due,3)?'RM50':'RM100'}})}
V.penal=()=>{const yes=PENS.filter(p=>p.ap()),no=PENS.filter(p=>!p.ap()),sl=penStampList();
 const card=p=>`<div class="card" style="margin-bottom:12px${p.ap()?';border-left:4px solid var(--acc)':''}"><div class="rowa" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b style="font-size:17px">${p.t}</b>${p.ap()?'<span class="pill a">Applies to you</span>':''}</div>
  <p style="margin:8px 0 4px"><b>Deadline:</b> ${p.due}</p><p style="margin:0 0 8px"><b>Normal cost:</b> ${p.cost}</p>
  <div class="tw"><table><thead><tr><th>If late</th><th>Penalty</th></tr></thead><tbody>${p.late.map(r=>`<tr><td>${r[0]}</td><td><b>${r[1]}</b></td></tr>`).join('')}</tbody></table></div>
  ${p.k==='stamp'&&sl.length?`<p style="margin:10px 0 0"><b>Your staff still to stamp:</b> ${sl.map(s0=>`${esc(s0.x.name)} — ${s0.late?`<span class="r">late since ${fmD(s0.due)}, penalty ${s0.pen}</span>`:`by ${fmD(s0.due)}`}`).join(' · ')} <button class="btn s" data-a="go" data-v="letters" data-q="">Open new-staff checklist</button></p>`:''}
  <p class="mute" style="margin:8px 0 0;font-size:13px">Source: <a href="${p.src}" target="_blank" rel="noopener">${p.sl}</a></p></div>`;
 return head('Deadlines & Penalties','',false)+`<div class="card" style="margin-bottom:12px"><p style="margin:0">What each obligation costs when done on time, and the penalty when it is late. Cards marked <b>Applies to you</b> are worked out from this company’s staff, SST number and e-Invoice check. <span class="mute">Checked December 2026 — rates can change, so follow the source link before relying on a figure, and ask your accountant if unsure.</span></p></div>`
  +yes.map(card).join('')+(no.length?`<h2>Other obligations</h2>${no.map(card).join('')}`:'')};
Object.assign(HELP,{penal:['What each deadline costs if you miss it.',['Cards marked <b>Applies to you</b> are the ones for this company.','Each card shows the deadline, the normal cost and the penalty when late, with a link to the official source.','Staff contracts still to be stamped are listed under the stamping card.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — deadlines &amp; penalties (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst)
