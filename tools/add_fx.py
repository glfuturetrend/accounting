"""Multi-currency with Bank Negara Malaysia rates:
- Sales invoices, quotations, credit / debit notes, purchase invoices and purchase orders can be in a foreign currency.
  Prices are keyed in that currency; the exchange rate (RM for 1 unit) is filled from Bank Negara Malaysia's
  12 noon middle rate for the document date (it can be changed by hand).
- The accounts stay in RM: each line keeps its foreign price (fp) and its RM price (price = fp x rate).
- Payments of a foreign invoice record the foreign amount and the rate on the payment day; the RM received is
  what reaches the bank. The difference against the invoice rate is a realised exchange gain or loss:
  in the P&L, the balance sheet (receivables / payables), the general ledger (account 4950) and the cash flow.
- PDFs print in the document currency, with the rate and the RM total.
   python3 tools/add_fx.py index.html out.html [--preview]"""
import sys, re
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

FXF = "['fc','Currency (blank = RM)','select',FXCURS],['fr','Exchange rate: RM for 1 unit (Bank Negara, filled in)','number'],"
rep("const L=t=>R.filter(r=>r.t===t&&r.co===co);", "const L=t=>R.filter(r=>r.t===t&&r.co===co);\nconst FXCURS=['','USD','SGD','CNY','EUR','GBP','AUD','HKD','JPY','THB','IDR','INR','KRW','TWD','PHP','VND','AED','SAR','CHF','CAD','NZD','BND','PKR','MMK','KHR','EGP','NPR','BDT'],FXDOCS=['sale','quo','cn','dn','pur','po'];")
# currency fields on the forms (after the date)
for t, anchor in [('sale', "sale:{title:'Sales invoice',f:[['no','Invoice no. (blank = auto)'],['date','Date','date'],"),
                  ('quo', "quo:{title:'Quotation',f:[['no','Quotation no. (blank = auto)'],['date','Date','date'],"),
                  ('po', "po:{title:'Purchase order',f:[['no','PO no. (blank = auto)'],['date','Date','date'],"),
                  ('pur', "pur:{title:'Purchase invoice',f:[['no','Supplier invoice no.'],['date','Date','date'],")]:
    rep(anchor, anchor + FXF)
# the old information-only currency note on purchases is replaced by the real currency fields (old values stay on the record)
rep(",['cur','Foreign currency (blank = RM)','select',['','USD','CNY','SGD','EUR','HKD','JPY','THB','IDR','AUD','GBP']],['fxAmt','Amount in that currency','number'],['fxRate','Exchange rate (RM for 1 unit)','number']", "")
rep("pur:['cur','fxAmt','fxRate','link']", "pur:['link']")
# credit and debit notes
m = re.search(r" cn:\{title:'Credit note',f:\[(\[[^\]]*\],)(\['date','Date','date'\],)", s)
assert m, 'cn form'
s = s[:m.end()] + FXF + s[m.end():]
m = re.search(r" dn:\{title:'Debit note',f:\[(\[[^\]]*\],)(\['date','Date','date'\],)", s)
assert m, 'dn form'
s = s[:m.end()] + FXF + s[m.end():]

# document totals: RM totals as before; foreign documents carry their exchange differences
rep("function pc(p,asAt){", "function pc(p,asAt){return fxAdj(p,pc0(p,asAt),asAt)}\nfunction pc0(p,asAt){")
rep("function sc(s,asAt){const sub=", "function sc(s,asAt){return fxAdj(s,sc0(s,asAt),asAt)}\nfunction sc0(s,asAt){const sub=")
rep("for(const p of (s.pays||[]).slice().sort((a,b)=>String(a.d).localeCompare(b.d))){run+=num(p.a);",
    "const fxm=fxCarMap(s);for(const p of (s.pays||[]).slice().sort((a,b)=>String(a.d).localeCompare(b.d))){run+=fxm?fxm.get(p)??num(p.a):num(p.a);")
# reports
s, n1 = re.subn(r"function plCalc\(f,t\)\{return (.*?)\}\n", lambda m: "function plCalc(f,t){return fxPL(" + m.group(1) + ",f,t)}\n", s, count=1)
s, n2 = re.subn(r"function bsCalc\(a\)\{return (.*?)\}\n", lambda m: "function bsCalc(a){return fxBS(" + m.group(1) + ",a)}\n", s, count=1)
assert n1 == 1 and n2 == 1
rep("...(p.faGain?[['Gain / (loss) on sale of fixed assets',p.faGain]]:[]),['Net profit',p.net,'t']",
    "...(p.faGain?[['Gain / (loss) on sale of fixed assets',p.faGain]]:[]),...(p.fx?[['Exchange gain / (loss) on foreign invoices',p.fx]]:[]),['Net profit',p.net,'t']")
# ledger
rep("claims:['6830','Staff claims','X','exp'],", "claims:['6830','Staff claims','X','exp'],fx:['4950','Foreign exchange gain / (loss)','I','oth'],")
rep("[{a:glPay(p.m,p.bk),dr:num(p.a)},{a:'ar',cr:num(p.a)}]))});",
    "[{a:glPay(p.m,p.bk),dr:num(p.a)},{a:'ar',cr:num(p.a)}]));\n  fxGL(s).forEach(x=>push(glMax(s.date,x.p.d),'Exchange difference',s.no,s.id,'Exchange '+(x.g>0?'gain':'loss')+' — '+(s.cust||'')+' ('+s.fc+')',x.g>0?[{a:'ar',dr:x.g},{a:'fx',cr:x.g}]:[{a:'fx',dr:-x.g},{a:'ar',cr:-x.g}]))});")
rep("[{a:'ap',dr:num(q.a)},{a:glPay(q.m,q.bk),cr:num(q.a)}]))});",
    "[{a:'ap',dr:num(q.a)},{a:glPay(q.m,q.bk),cr:num(q.a)}]));\n  fxGL(p).forEach(x=>push(glMax(p.date,x.p.d),'Exchange difference',p.no,p.id,'Exchange '+(x.g>0?'loss':'gain')+' — '+(p.sup||'')+' ('+p.fc+')',x.g>0?[{a:'fx',dr:x.g},{a:'ap',cr:x.g}]:[{a:'ap',dr:-x.g},{a:'fx',cr:-x.g}]))});")
# form: prices are keyed in the document currency
rep("<input name=\"i_price\" type=\"number\" step=\"any\" value=\"${esc(i.price)}\"",
    "<input name=\"i_price\" type=\"number\" step=\"any\" value=\"${esc(FXF()&&i.fp!=null?i.fp:i.price)}\"")
rep("if(fm_.elements.taxc)v.taxc=fm_.elements.taxc.value;", "if(fm_.elements.taxc)v.taxc=fm_.elements.taxc.value;fxVals(v);")
rep("function fx(init,changed){const v=vals(),box=$('#fx'),f=$('#mf');", "function fx(init,changed){fxHook(init,changed);const v=vals(),box=$('#fx'),f=$('#mf');")
rep("else{const c=pc(v);box.innerHTML=`Subtotal <b>${RM(c.sub)}</b> · SST ${RM(c.tax)} · Total <b>${RM(c.tot)}</b>${v.sale?` · cost goes to job <b>${esc(v.sale)}</b>`:''}`}}",
    "else{const c=pc(v);box.innerHTML=`Subtotal <b>${RM(c.sub)}</b> · SST ${RM(c.tax)} · Total <b>${RM(c.tot)}</b>${v.sale?` · cost goes to job <b>${esc(v.sale)}</b>`:''}`}}\n if(FXDOCS.includes(F.t))fxBox(v);")
# quotation → invoice keeps the currency (the rate is taken again for the invoice date)
rep("openForm('sale',{cust:r.cust,items:JSON.parse(JSON.stringify(r.items||[])),tax:r.tax,",
    "openForm('sale',{...(r.fc?{fc:r.fc,fr:''}:{}),cust:r.cust,items:JSON.parse(JSON.stringify(r.items||[])),tax:r.tax,")
# payments
rep("function recvFx(e){const f=$('#mf'),rr=byId(F.id);", "function recvFx(e){fxRecvHook(e);const f=$('#mf'),rr=byId(F.id);")
rep("<p class=\"mute\">Balance ${RM(c.bal)}</p><div class=\"fg\"><label class=\"f\"><span>Date</span><input type=\"date\" name=\"pd\" value=\"${today()}\"></label>",
    "<p class=\"mute\">Balance ${RM(c.bal)}${r.fc&&c.fbal!=null?` · <b>${esc(r.fc)} ${fm(c.fbal)}</b> at ${num(r.fr)}`:''}</p><div class=\"fg\"><label class=\"f\"><span>Date</span><input type=\"date\" name=\"pd\" value=\"${today()}\"></label>${r.fc?fxPayFields(r,c):''}")
rep("const pay={d:f.elements.pd.value||today(),a:amt,", "const pay={...(rr.fc&&f.elements.pfa?{fa:num(f.elements.pfa.value),fr:num(f.elements.pfr.value)}:{}),d:f.elements.pd.value||today(),a:amt,")
rep("$('#modal').hidden=false;recvFx()}", "$('#modal').hidden=false;recvFx();if(r.fc)fxPayRate()}")

# PDFs in the document currency
a = s.index(" po:r=>{const c=cnc(r),su=")
b = s.index(" exp:r=>(MKATT=r.att||null,mk('Voucher '")
seg = s[a:b]
seg = seg.replace("(RM)'", "('+CURL()+')'")
seg = seg.replace("'This quotation is valid until '+vu+'. Prices are in Ringgit Malaysia.'", "'This quotation is valid until '+vu+'. Prices are in '+(FXP?FXP.fc:'Ringgit Malaysia')+'.'")
n0 = seg.count(",fm(c.tot),1]")
seg = re.sub(r"(\['[A-Za-z ]+\('\+CURL\(\)\+'\)',fm\(c\.tot\),1\])", r"\1,...FXROWS()", seg)
assert seg.count("...FXROWS()") == 6, seg.count("...FXROWS()")
s = s[:a] + seg + s[b:]

code = r"""
/* ---------- Foreign currency (Bank Negara Malaysia rates) ---------- */
const FXF=()=>!!(F&&F.rec&&F.rec.fc&&FXDOCS.includes(F.t));
// foreign view of a document: prices and payments in its own currency (for its PDF and its foreign balance)
function fxView(r){const rt=num(r.fr)||1;return Object.assign({},r,{_fxv:1,items:(r.items||[]).map(i=>Object.assign({},i,{price:i.fp!=null?num(i.fp):num(i.price)/rt})),pays:(r.pays||[]).map(p=>Object.assign({},p,{a:p.fa!=null?num(p.fa):r2(num(p.a)/rt)}))})}
// Each payment of a foreign document settles its foreign amount at the document's rate (the carrying amount);
// the RM that reached the bank minus that is the exchange difference (sales: + = gain; purchases: + = loss).
function fxInfo(r){if(!r||!r.fc||!num(r.fr)||r._fxv)return null;
 const rt=num(r.fr),base=r.t==='pur'?pc0(r):sc0(r),ftot=cnc(fxView(r)).tot,cr=num(base.cr),dr=num(base.dr),rmDue=r2(base.tot-cr+dr),fDue=r2(ftot-cr/rt+dr/rt);
 let cum=0,cs=0;const sp=[];(r.pays||[]).slice().sort((a,b)=>String(a.d).localeCompare(b.d)).forEach(p=>{let fpart,car;
  if(p.fa==null){car=num(p.a);fpart=car/rt}else{fpart=num(p.fa);car=cum+fpart>=fDue-0.005?r2(rmDue-cs):r2(fpart*rt)}
  cum+=fpart;cs=r2(cs+car);sp.push({p,car,g:r2(num(p.a)-car)})});
 return {ftot,fDue,sp,fpaid:cum}}
const fxCarMap=r=>{const x=fxInfo(r);return x?new Map(x.sp.map(y=>[y.p,y.car])):null};
const fxGL=r=>{const x=fxInfo(r);return x?x.sp.filter(y=>Math.abs(y.g)>0.004):[]};
function fxAdj(r,c,asAt){
 if(r&&r._fxv){const rt=num(r.fr)||1;if(c.cr!=null){c.cr=r2(c.cr/rt);c.dr=r2(c.dr/rt);c.bal=r2(c.tot-c.paid-c.cr+c.dr)}return c}
 const x=fxInfo(r);if(!x)return c;const g=r2(sum(x.sp.filter(y=>!asAt||y.p.d<=asAt),y=>y.g));
 c.fxg=g;c.bal=r2(c.bal+g);c.cur=r.fc;const fp=sum(x.sp.filter(y=>!asAt||y.p.d<=asAt),y=>y.p.fa!=null?num(y.p.fa):num(y.p.a)/num(r.fr));c.fbal=r2(Math.abs(c.bal)<0.005?0:x.fDue-fp);c.ftot=x.ftot;return c}
// realised exchange differences between two dates (by payment date)
function fxSum(f,t){let s0=0,p0=0;L('sale').forEach(r=>{const x=fxInfo(r);if(x)x.sp.forEach(y=>{if((!f||y.p.d>=f)&&y.p.d<=t)s0+=y.g})});
 L('pur').forEach(r=>{const x=fxInfo(r);if(x)x.sp.forEach(y=>{if((!f||y.p.d>=f)&&y.p.d<=t)p0+=y.g})});return {s:r2(s0),p:r2(p0)}}
function fxPL(p,f,t){const x=fxSum(f,t),g=r2(x.s-x.p);if(Math.abs(g)<0.005)return p;return Object.assign({},p,{fx:g,net:r2(p.net+g)})}
function fxBS(b,a){const x=fxSum('',a);if(Math.abs(x.s)<0.005&&Math.abs(x.p)<0.005)return b;const o=Object.assign({},b);
 o.ar=r2(o.ar+x.s);o.ap=r2(o.ap+x.p);o.re=r2(o.re+x.s-x.p);o.assets=r2(o.assets+x.s);o.liab=r2(o.liab+x.p);o.eq=r2(o.eq+x.s-x.p);return o}
// form: foreign prices → RM prices
function fxVals(v){if(!F||!FXDOCS.includes(F.t))return;const rt=num(v.fr);
 if(v.fc&&rt)v.items=(v.items||[]).map(i=>Object.assign({},i,{fp:num(i.price),price:+(num(i.price)*rt).toFixed(6)}));
 else{if(!v.fc){v.fc='';v.fr=''}v.items=(v.items||[]).map(i=>{const o=Object.assign({},i);delete o.fp;return o})}}
// Bank Negara Malaysia 12 noon middle rate for a date (the last trading day on or before it). RM for 1 unit.
const FXRATES={};
async function bnmRate(cur,date){const key=cur+'|'+date;if(FXRATES[key])return FXRATES[key];
 const get=async d=>{const r=await fetch(`https://api.bnm.gov.my/public/exchange-rate/${cur}/date/${d}?session=1200&quote=rm`,{headers:{Accept:'application/vnd.BNM.API.v1+json'}});if(!r.ok)return null;const j=await r.json(),x=j&&j.data;const rt=x&&x.rate;if(!rt||!num(rt.middle_rate))return null;return {rate:+(num(rt.middle_rate)/(num(x.unit)||1)).toFixed(6),date:rt.date||d,src:'Bank Negara Malaysia, 12 noon middle rate'}};
 let out=null;try{for(let i=0;i<8&&!out;i++)out=await get(addD(date,-i))}catch(e){out=null}
 if(!out){try{const {data,error}=await sb.functions.invoke('fxrate',{body:{cur,date}});if(!error&&data&&num(data.rate))out={rate:num(data.rate),date:data.date||date,src:'Bank Negara Malaysia, 12 noon middle rate'}}catch(e){}}
 if(out)FXRATES[key]=out;return out}
let FXT=0;
function fxHook(init,changed){if(!F||!FXDOCS.includes(F.t))return;const f=$('#mf');if(!f||!f.elements.fc||!f.elements.fc.closest)return;
 const fc=f.elements.fc.value,frw=f.elements.fr&&f.elements.fr.closest('.f');if(frw)frw.hidden=!fc;F.rec.fc=fc;
 if((F.t==='cn'||F.t==='dn')&&changed==='inv'){const iv=L('sale').find(x=>x.no===f.elements.inv.value);if(iv&&iv.fc){f.elements.fc.value=iv.fc;f.elements.fr.value=iv.fr;F.rec.fc=iv.fc;if(frw)frw.hidden=false;return}}
 if(!fc)return;
 if(changed==='fc'||changed==='date'||(init&&!num(f.elements.fr.value))){clearTimeout(FXT);FXT=setTimeout(async()=>{const d=f.elements.date&&f.elements.date.value||today(),cur=f.elements.fc.value;if(!cur)return;
  const n=$('#fxr');if(n)n.textContent='Getting the Bank Negara rate…';const x=await bnmRate(cur,d);if(!F||!$('#mf').elements.fr||$('#mf').elements.fc.value!==cur)return;
  if(x){$('#mf').elements.fr.value=x.rate;F.FXN=`1 ${cur} = RM ${x.rate} · ${x.src}, ${fmD(x.date)}`}else F.FXN=`Could not reach Bank Negara for the ${cur} rate — type the rate (RM for 1 ${cur}).`;fx(false,'fr')},init?0:400)}}
function fxBox(v){const box=$('#fx');if(!box)return;const old=$('#fxr');if(old)old.remove();if(!v.fc)return;const rt=num(v.fr),fv=cnc(fxView(v));
 const d=document.createElement('div');d.id='fxr';d.className='note';d.style.marginTop='6px';
 d.innerHTML=rt?`Prices are in <b>${esc(v.fc)}</b>. Total <b>${esc(v.fc)} ${fm(fv.tot)}</b> = <b>RM ${fm(cnc(v).tot)}</b> at ${rt}.${F.FXN?' <span class="mute">'+esc(F.FXN)+'</span>':''}`:`<b class="w">Prices are in ${esc(v.fc)} — the exchange rate is needed.</b> ${esc(F.FXN||'')}`;box.append(d)}
// payment of a foreign invoice: foreign amount × rate on the payment day = RM received
function fxPayFields(r,c){return `<label class="f"><span>Amount in ${esc(r.fc)}</span><input type="number" step="any" name="pfa" value="${c.fbal??''}"></label><label class="f"><span>Rate on the payment day (RM for 1 ${esc(r.fc)})</span><input type="number" step="any" name="pfr" value="${num(r.fr)||''}"></label><p class="note full" id="fxpn">The RM amount below is what reached the bank. The difference against the invoice rate (${num(r.fr)}) is an exchange gain or loss.</p>`}
function fxPaySync(){const f=$('#mf'),rr=F&&byId(F.id);if(!f||!f.elements.pfa||!rr)return;const a=r2(num(f.elements.pfa.value)*num(f.elements.pfr.value));f.elements.pa.value=a;
 const g=r2(a-r2(num(f.elements.pfa.value)*num(rr.fr))),n=$('#fxpn');if(n)n.innerHTML=`RM ${fm(a)} reaches the bank. At the invoice rate (${num(rr.fr)}) it is worth RM ${fm(r2(num(f.elements.pfa.value)*num(rr.fr)))}: exchange ${(rr.t==='pur'?-g:g)>=0?'gain':'loss'} <b>RM ${fm(Math.abs(g))}</b>. Change the RM amount if the bank credited a different figure.`}
async function fxPayRate(){const f=$('#mf'),rr=F&&byId(F.id);if(!f||!f.elements.pfr||!rr)return;const x=await bnmRate(rr.fc,f.elements.pd.value||today());if(x&&f.elements.pfr){f.elements.pfr.value=x.rate}fxPaySync()}
function fxRecvHook(e){if(!e||!e.target)return;const n=e.target.name;if(n==='pfa'||n==='pfr')fxPaySync();else if(n==='pd')fxPayRate()}
// PDFs: print in the document's currency
let FXP=null;const CURL=()=>FXP?FXP.fc:'RM';
const FXROWS=()=>{if(!FXP)return [];const r=FXP,c=r.t==='pur'?pc(r):r.t==='sale'?sc(r):cnc(r);return [['Exchange rate (Bank Negara)','1 '+r.fc+' = RM '+num(r.fr)],['Total in RM',fm(c.tot)],...(c.tax?[['SST in RM',fm(c.tax)]]:[])]};
Object.assign(HELP,{fx:['Invoices in a foreign currency.',['On a sales invoice, quotation, credit / debit note, purchase invoice or purchase order, choose the <b>Currency</b>.','The exchange rate (RM for 1 unit) is filled in from Bank Negara Malaysia’s 12 noon middle rate for the document date. You can change it.','Type the prices in that currency. The accounts keep everything in RM at that rate.','When the customer pays, enter the amount in their currency and the rate on the payment day. The difference is an exchange gain or loss in the Profit & Loss.','The PDF prints in the document currency with the rate and the RM total.']]});
"""
rep("\n};\nconst stmtPdf=(d,y,rows)=>", "\n};\nFXDOCS.forEach(t=>{const o=PDF[t];if(!o)return;PDF[t]=r=>{if(!r||!r.fc||!num(r.fr)||r._fxv)return o(r);FXP=r;let out;try{out=o(fxView(r))}catch(e){FXP=null;throw e}return Promise.resolve(out).finally(()=>{FXP=null})}});\nconst stmtPdf=(d,y,rows)=>")
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — foreign currency with Bank Negara rates (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('ok')
