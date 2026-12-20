"""Bank Statement Match: upload the PDF statement as it comes from the bank (Maybank2u, CIMB, Public Bank, RHB,
Hong Leong, …) as well as CSV. The PDF is read on the device (pdf.js hosted in pdfjs/), its lines are grouped by
position, transaction rows are found by their date and amounts, and money in / out is worked out from the running
balance (or the DR/CR, +/− marks, or the Debit / Credit columns). The result goes into the same match screen.
   python3 tools/add_bankpdf.py index.html out.html"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)

rep("download the account statement as <b>CSV</b> (or Excel, then <i>Save As → CSV</i>).</li>",
    "download the account statement — the <b>PDF</b> as it comes from the bank is fine, or <b>CSV</b> (Excel: <i>Save As → CSV</i>).</li>")
rep('⬆ Upload bank statement (.csv)<input type="file" id="bankfile" accept=".csv,text/csv,.txt" hidden>',
    '⬆ Upload bank statement (PDF or CSV)<input type="file" id="bankfile" accept=".pdf,application/pdf,.csv,text/csv,.txt" hidden>')
rep("if(/\\.xlsx?$/i.test(f.name))return toast('Please save the statement as CSV first (Excel: File → Save As → CSV)');",
    "if(/\\.xlsx?$/i.test(f.name))return toast('Please save the statement as CSV first (Excel: File → Save As → CSV)');\n"
    "  if(/\\.pdf$/i.test(f.name)||f.type==='application/pdf'){toast('Reading the PDF statement…');let r;try{r=await bankPdf(f)}catch(err){return toast(err&&err.message==='pw'?'This PDF has a password — open it, print / save it as a new PDF without a password, and upload that':'Could not read this PDF. Download the CSV from your bank instead.')}\n"
    "   if(!r.rows.length)return toast('No transactions found in this PDF — it may be a scanned picture. Download the CSV from your bank instead.');\n"
    "   BANK={name:f.name,cols:['Date','Description','Amount (RM)','Balance (RM)'],rows:r.rows,map:{date:0,desc:1,dr:-1,cr:-1,amt:2},pdf:r};render();return toast(`${r.rows.length} transactions read from the PDF`+(r.check?` · ${r.check}`:''))}")

code = r"""
/* ---------- Bank statement PDF: read the lines, find the transactions ---------- */
let PDFJS=null;
async function pdfLib(){if(PDFJS)return PDFJS;const m=await import(new URL('pdfjs/pdf.min.mjs',location.href).href);m.GlobalWorkerOptions.workerSrc=new URL('pdfjs/pdf.worker.min.mjs',location.href).href;return PDFJS=m}
async function bankPdf(file){const lib=await pdfLib();let doc;try{doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise}catch(e){if(e&&e.name==='PasswordException')throw new Error('pw');throw e}
 const pages=[];for(let p=1;p<=doc.numPages;p++){const pg=await doc.getPage(p),tc=await pg.getTextContent();pages.push(tc.items.filter(i=>i.str&&i.str.trim()).map(i=>({x:i.transform[4],y:i.transform[5],w:i.width||0,s:i.str})))}
 return bankPdfParse(pages)}
// pages: [[{x,y,w,s}]] → {rows:[[isoDate,desc,amount,balance]], check}
function bankPdfParse(pages){const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12},P2=n=>String(n).padStart(2,'0');
 const lines=[];pages.forEach((its,pi)=>{const g=[];its.slice().sort((a,b)=>b.y-a.y||a.x-b.x).forEach(it=>{let l=g.find(z=>Math.abs(z.y-it.y)<=2.5);if(!l)g.push(l={y:it.y,p:pi,its:[]});l.its.push(it)});
  g.forEach(l=>{l.its.sort((a,b)=>a.x-b.x);const tk=[];l.its.forEach(it=>{const last=tk[tk.length-1];if(last&&it.x-(last.x+last.w)<2.2&&!/^[\d,.]+[+-]?$/.test(it.s.trim()))  {last.s+=it.s;last.w=it.x+it.w-last.x}else tk.push({x:it.x,w:it.w,s:it.s})});l.tk=tk.map(t=>({x:t.x,w:t.w,s:t.s.trim()})).filter(t=>t.s);l.text=l.tk.map(t=>t.s).join(' ')});lines.push(...g)});
 const all=lines.map(l=>l.text).join('\n');let yr=null;{const m=all.match(/(?:statement\s*date|tarikh\s*penyata|date)\D{0,20}(\d{1,2})[\/\-. ](\d{1,2}|[A-Za-z]{3})[A-Za-z]*[\/\-. ](\d{2,4})/i)||all.match(/\b\d{1,2}[\/\-.]\d{1,2}[\/\-.](20\d{2})\b/);if(m)yr=+(m[3]||m[1]);if(yr&&yr<100)yr+=2000}
 const DT=/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$|^(\d{1,2})[\s\-]?([A-Za-z]{3})[A-Za-z]*(?:[\s\-,]+(\d{2,4}))?$/;
 const dateOf=(a,b,c)=>{const toks=[a,b,c].filter(Boolean).join(' ');let m=toks.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);if(m){let y=+m[3];if(y<100)y+=2000;return {iso:y+'-'+P2(m[2])+'-'+P2(m[1]),n:1}}
  m=toks.match(/^(\d{1,2})[\/\-.](\d{1,2})\b/);if(m&&+m[2]<=12)return {iso:(yr||new Date().getFullYear())+'-'+P2(m[2])+'-'+P2(m[1]),n:1};
  m=toks.match(/^(\d{1,2})[\s\-]?([A-Za-z]{3})[A-Za-z]*[\s\-,]+(\d{4}|\d{2})\b/);if(m&&MON[m[2].toLowerCase()]){let y=+m[3];if(y<100)y+=2000;return {iso:y+'-'+P2(MON[m[2].toLowerCase()])+'-'+P2(m[1]),n:/^\d{1,2}[A-Za-z]{3}/.test(a)?(/\d{2,4}$/.test(a)?1:2):a.includes(' ')?1:(b&&/^\d{2,4}$/.test(b)?2:3)}}
  m=toks.match(/^(\d{1,2})[\s\-]?([A-Za-z]{3})[A-Za-z]*\b/);if(m&&MON[m[2].toLowerCase()])return {iso:(yr||new Date().getFullYear())+'-'+P2(MON[m[2].toLowerCase()])+'-'+P2(m[1]),n:/^\d{1,2}[\s\-]?[A-Za-z]{3}/.test(a)?1:2};return null};
 const AM=/^\(?-?(?:RM\s*)?\d{1,3}(?:,\d{3})*\.\d{2}\)?\s*(?:[+-]|CR|DR|Cr|Dr)?$/;
 const val=t=>{const neg=/^\(.*\)$/.test(t)||/-$/.test(t)||/^-/.test(t)||/DR$/i.test(t);const n=parseFloat(t.replace(/[^\d.]/g,''));return {n:neg?-n:n,mk:/\+$|CR$/i.test(t)?1:/-$|DR$/i.test(t)||/^\(.*\)$/.test(t)?-1:0}};
 // where the Debit / Credit / Balance columns are, if the statement has a header row
 let colDr=null,colCr=null,colBal=null;for(const l of lines){const t=l.text.toLowerCase();if(/(debit|withdraw|pengeluaran|keluar)/.test(t)&&/(credit|deposit|kemasukan|masuk)/.test(t)){for(const k of l.tk){const s=k.s.toLowerCase(),c=k.x+k.w/2;if(/debit|withdraw|pengeluaran|keluar/.test(s))colDr=c;else if(/credit|deposit|kemasukan|masuk/.test(s))colCr=c;else if(/balance|baki/.test(s))colBal=c}if(colDr&&colCr)break}}
 let prev=null;{const ob=lines.find(l=>/(beginning|opening|brought\s*forward|b\/f|baki\s*(mula|awal|dibawa))/i.test(l.text));if(ob){const a=ob.tk.filter(t=>AM.test(t.s));if(a.length)prev=val(a[a.length-1].s).n}}
 const rows=[];let cur=null,byBal=0,checked=0;
 for(const l of lines){const tk=l.tk;if(!tk.length)continue;const d=dateOf(tk[0].s,tk[1]&&tk[1].s,tk[2]&&tk[2].s);const amts=tk.map((t,i)=>({t,i})).filter(z=>AM.test(z.t.s)&&z.i>0);
  if(/(beginning|opening|brought\s*forward|b\/f|baki\s*(mula|awal|dibawa))/i.test(l.text)){if(amts.length)prev=val(amts[amts.length-1].t.s).n;cur=null;continue}
  if(/(ending|closing|carried\s*forward|c\/f|baki\s*(akhir|dibawa\s*ke\s*hadapan)|total\s*(debit|credit)|jumlah)/i.test(l.text)){cur=null;continue}
  if(d&&amts.length){const descT=tk.slice(d.n).filter(t=>!amts.some(z=>z.t===t)).map(t=>t.s).join(' ').trim();let amt=null,bal=null,sign=0;
   const A=amts.map(z=>({...val(z.t.s),x:z.t.x+z.t.w/2}));
   if(A.length>=2){bal=A[A.length-1].n;amt=Math.abs(A[A.length-2].n);sign=A[A.length-2].mk}else{amt=Math.abs(A[0].n);sign=A[0].mk}
   if(prev!=null&&bal!=null&&Math.abs(Math.abs(bal-prev)-amt)<0.006){sign=bal>=prev?1:-1;byBal++}
   else if(!sign&&colDr&&colCr){const x=A.length>=2?A[A.length-2].x:A[0].x;sign=Math.abs(x-colCr)<Math.abs(x-colDr)?1:-1}
   else if(!sign&&prev!=null&&bal!=null)sign=bal>=prev?1:-1;
   if(!sign)sign=/(deposit|credit|cr\b|transfer\s*from|received|inward|masuk|interest|profit\s*paid|dividend|refund)/i.test(descT)?1:-1;
   if(prev!=null&&bal!=null){checked+=Math.abs(prev+sign*amt-bal)<0.006?1:0}
   cur=[d.iso,descT,+(sign*amt).toFixed(2),bal==null?'':bal.toFixed(2)];rows.push(cur);if(bal!=null)prev=bal;continue}
  if(cur&&!d&&!amts.length&&l.text.length<120&&!/page|halaman|statement|penyata|account\s*no|balance|baki/i.test(l.text))cur[1]=(cur[1]+' '+l.text).trim()}
 const withBal=rows.filter(r=>r[3]!=='').length;const check=withBal?`${checked} of ${rows.length} checked against the running balance`:'';
 return {rows,check,ok:checked}}
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
open(dst, 'w', encoding='utf-8').write(s); print('ok')
