"""Scan a receipt: on the expense and purchase invoice forms, "Scan receipt" takes a photo (or picks one), reads it
on the phone / computer itself (Tesseract, hosted with the site in ocr/ — nothing leaves the device) and fills in
the date, the shop / supplier, the receipt no., the total and (expenses) a category guess. The photo is attached.
   python3 tools/add_scan.py index.html out.html [--preview]"""
import sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a); assert n == cnt, (n, a[:90]); s = s.replace(a, b)
# the reader runs as WebAssembly in a worker from this site
rep("script-src 'self' 'unsafe-inline';", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';")
rep("sstForm(t);faForm(t);", "sstForm(t);faForm(t);scanForm(t);")
code = r"""
/* ---------- Scan a receipt (read on the device) ---------- */
function rcParse(text){const L0=String(text||'').split(/\r?\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean),out={};
 const money=l=>[...l.matchAll(/(?:RM\s*)?(\d{1,3}(?:[,\s]\d{3})+|\d+)[.,](\d{2})(?!\d)/gi)].map(m=>+(m[1].replace(/[,\s]/g,'')+'.'+m[2]));
 const pick=re=>{for(let i=L0.length-1;i>=0;i--){if(re.test(L0[i])){const v=money(L0[i]);if(v.length)return v[v.length-1];const n=L0[i+1]&&money(L0[i+1]);if(n&&n.length)return n[n.length-1]}}return null};
 out.total=pick(/grand\s*total|total\s*(amount|due|payable|incl|\(rm\)|rm)|amount\s*(due|payable)|jumlah|net+\s*total|nett|total\s*sales/i)??pick(/^(?!.*sub\s*-?\s*total)(?!.*total\s*(qty|item|quantity)).*\btotal\b/i);
 if(out.total==null){const all=L0.flatMap(money).filter(v=>v<1e6);if(all.length)out.total=Math.max(...all)}
 out.sst=pick(/\b(sst|service\s*tax|sales\s*tax|gst)\b(?!.*(no|reg|id)\b)/i);if(out.sst!=null&&out.total!=null&&out.sst>=out.total)out.sst=null;
 const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};const ok=(y,m,d)=>{y=+y<100?2000+ +y:+y;m=+m;d=+d;if(m<1||m>12||d<1||d>31||y<2000||y>2100)return null;return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`};
 for(const l of L0){let m;if((m=l.match(/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/)))out.date=ok(m[1],m[2],m[3]);else if((m=l.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})\b/)))out.date=ok(m[3],m[2],m[1]);else if((m=l.match(/\b(\d{1,2})[ -]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ -,]*(\d{2,4})\b/i)))out.date=ok(m[3],MON[m[2].toLowerCase()],m[1]);if(out.date)break}
 for(const l of L0){const m=l.match(/\b(?:inv(?:oice)?|receipt|rcpt|bill|doc(?:ument)?|ref)\s*(?:no\.?|number|#)?\s*[:#.]?\s*([A-Z0-9][A-Z0-9\-\/]{2,})/i);if(m&&/\d/.test(m[1])){out.no=m[1];break}}
 out.sup=(L0.find(l=>(l.match(/[A-Za-z]/g)||[]).length>=4&&!/tax\s*invoice|receipt|invoice|tel|fax|phone|www|@|gst|sst|reg|^no\b|cashier|date|time/i.test(l))||'').replace(/[^\w&.,()'\- ]+/g,'').trim()||null;
 return out}
const RCCAT=[[/petrol|shell|petronas|caltex|bhpetrol|\bbhp\b|petron|toll|plus\b|touch\s*'?n\s*go|tng/i,'Fuel & toll'],[/\btnb\b|tenaga|syabas|air selangor|unifi|maxis|celcom|digi|telekom|\btm\b|indah water/i,'Utilities'],[/restoran|restaurant|cafe|kopitiam|mamak|food|makan|kfc|mcdonald|nasi|bakery/i,'Food & meals'],[/lalamove|grab\s*express|j&t|poslaju|ninja\s*van|courier|delivery/i,'Lalamove / delivery'],[/stationery|popular|office|printing|photocopy/i,'Office & stationery'],[/hardware|tools|perkakasan/i,'Tools & equipment'],[/workshop|tyre|tayar|service centre|bengkel/i,'Vehicle repair & upkeep']];
let OCRW=null;function ocrWorker(){if(OCRW)return OCRW;return OCRW=new Promise((ok,no)=>{const go=()=>window.Tesseract.createWorker('eng',1,{workerPath:'ocr/worker.min.js',corePath:'ocr/',langPath:'ocr',gzip:true,workerBlobURL:false}).then(ok,e=>{OCRW=null;no(e)});
 if(window.Tesseract)return go();const sc=document.createElement('script');sc.src='ocr/tesseract.min.js';sc.onload=go;sc.onerror=()=>{OCRW=null;no(new Error('Could not load the receipt reader'))};document.head.append(sc)})}
function scanForm(t){if(t!=='exp'&&t!=='pur')return;const g=$('#mf .fg');if(!g||$('#rcbar'))return;
 g.insertAdjacentHTML('beforebegin',`<div id="rcbar" class="card" style="margin:0 0 10px;padding:10px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label class="btn p" style="cursor:pointer">📷 Scan receipt<input type="file" id="rcf" accept="image/*" capture="environment" hidden></label><span id="rcm" class="mute" style="font-size:13px">Take a photo of the receipt — the date, ${t==='exp'?'shop':'supplier'}, receipt no. and total are filled in for you. Please check them before saving.</span></div>`)}
document.addEventListener('change',async e=>{if(!e.target||e.target.id!=='rcf')return;const file=e.target.files&&e.target.files[0];if(!file||!F)return;const m=$('#rcm'),t=F.t;
 m.innerHTML='Reading the receipt… <span class="mute">(the first time takes a little longer)</span>';
 let text='';try{const w=await ocrWorker();const r=await w.recognize(file);text=r.data.text||''}catch(err){m.innerHTML='<b class="r">Could not read the photo.</b> Type the details instead.';return}
 const p=rcParse(text),f=$('#mf');if(!f||!F||F.t!==t)return;const set=(k,v)=>{if(v==null||v===''||!f.elements[k])return false;f.elements[k].value=v;return true};const got=[];
 if(t==='exp'){if(set('payee',p.sup))got.push('shop');if(p.date){set('invDate',p.date);set('date',p.date);got.push('date')}if(set('amt',p.total))got.push('total RM '+fm(p.total));if(p.no&&f.elements.desc&&!f.elements.desc.value)set('desc','Receipt '+p.no);
  const c=RCCAT.find(x=>x[0].test(text));if(c&&ECAT().includes(c[1])&&f.elements.cat){f.elements.cat.value=c[1];got.push('category '+c[1])}}
 else{if(set('sup',p.sup))got.push('supplier');if(set('date',p.date))got.push('date');if(set('no',p.no))got.push('no.');const tr=f.querySelector('#itb tr');
  if(tr&&p.total!=null&&!num(tr.querySelector('[name=i_price]').value)){tr.querySelector('[name=i_desc]').value='As per receipt'+(p.no?' '+p.no:'');tr.querySelector('[name=i_qty]').value=1;tr.querySelector('[name=i_price]').value=r2(p.total-(p.sst||0));got.push('total RM '+fm(p.total))}}
 const af=f.querySelector('[name=attf]');if(af&&!af.hidden){try{const dt=new DataTransfer();dt.items.add(file);af.files=dt.files;got.push('photo attached')}catch(x){}}
 m.innerHTML=(got.length?`Filled in: <b>${esc(got.join(', '))}</b>. Please check before saving.`:'<b class="w">Could not find the details on this photo.</b> Type them in.')+` <details style="display:inline"><summary class="lk">What was read</summary><pre style="white-space:pre-wrap;font-size:12px;max-height:180px;overflow:auto">${esc(text)}</pre></details>`;
 try{fx(false,t==='exp'?'amt':'items')}catch(x){}});
Object.assign(HELP,{scanrc:['Scan a receipt.',['Open a new expense or purchase invoice.','Press <b>📷 Scan receipt</b> and take a photo (or choose one).','The date, shop / supplier, receipt no. and total are filled in, and the photo is attached.','Check the figures, then Save. The photo is read on your phone or computer — it is not sent anywhere else.']]});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
open(dst, 'w', encoding='utf-8').write(s); print('ok')
