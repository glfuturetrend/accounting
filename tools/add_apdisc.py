# Appointment discount: % off or RM off on a booking; shown in the appointments list and the booking PDF,
# and taken off the invoice lines when the appointment is completed (commission on the discounted price).
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
s = open(p, encoding='utf-8').read()
def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)
rep("['price','Price (RM)','number'],['cust','Customer','text','dl-cust']",
    "['price','Price (RM)','number'],['discT','Discount','select',['None','% off','RM off']],['disc','Discount amount (% or RM)','number'],['discWhy','Discount reason (optional)'],['cust','Customer','text','dl-cust']")
rep("d:()=>({date:Q.apptDay||today(),time:'10:00',mins:60,status:'Confirmed',src:'staff',depMethod:'Cash'})",
    "d:()=>({date:Q.apptDay||today(),time:'10:00',mins:60,status:'Confirmed',src:'staff',depMethod:'Cash',discT:'None'})")
rep("async function apptInvoice(a){",
    """// Appointment discount: % off or RM off the price, never more than the price.
const apptDisc=(a,g)=>{const v=num(a.disc),t=a.discT;if(!(v>0)||!/off$/.test(t||''))return 0;return r2(Math.min(num(g),t==='% off'?num(g)*Math.min(v,100)/100:v))};
const apptDiscLbl=a=>a.discT==='% off'?String(r2(num(a.disc)))+'% off':'RM '+fm(num(a.disc))+' off';
const apptNet=a=>r2(num(a.price)-apptDisc(a,a.price));
async function apptInvoice(a){""")
rep("if(!ln.foc&&num(sv.c))comm+=r2(pr*num(sv.c)/100);return {desc:", "return {_c:ln.foc?0:num(sv.c),desc:")
rep(",cat:cset('cats')[0]||'',qty:1,unit:'session',price:pr}});",
    """,cat:cset('cats')[0]||'',qty:1,unit:'session',price:pr}});
 const gross=r2(sum(items,i=>i.price)),dsc=apptDisc(a,gross);
 if(dsc>0){let left=dsc;const pos=items.filter(i=>i.price>0);pos.forEach((i,k)=>{const cut=k===pos.length-1?left:r2(dsc*i.price/gross);i.price=r2(i.price-cut);left=r2(left-cut);i.desc+=' — '+apptDiscLbl(a)+(a.discWhy?' ('+a.discWhy+')':'')})}
 items.forEach(i=>{if(i._c)comm+=r2(i.price*i._c/100);delete i._c});""")
rep("note:'From appointment '+(a.no||''),appt:a.id,pays:[]};", "note:'From appointment '+(a.no||'')+(dsc>0?' · discount '+apptDiscLbl(a)+(a.discWhy?' ('+a.discWhy+')':''):''),appt:a.id,pays:[]};")
rep("{h:'Price',n:1,sum:1,v:a=>a.price},{h:'Deposit',n:1,sum:1,v:a=>a.deposit}",
    "{h:'Price',n:1,sum:1,v:a=>apptNet(a),x:a=>apptDisc(a,a.price)>0?`<s class=\"mute\">${fm(num(a.price))}</s> ${fm(apptNet(a))}<br><small class=\"mute\">${esc(apptDiscLbl(a))}</small>`:fm(num(a.price))},{h:'Deposit',n:1,sum:1,v:a=>a.deposit}")
rep("totals(d,y,[['Price ('+CURL()+')',fm(num(r.price))],['Deposit ('+CURL()+')',fm(num(r.deposit))],['Balance ('+CURL()+')',fm(r2(num(r.price)-num(r.deposit))),1]])",
    "totals(d,y,[['Price ('+CURL()+')',fm(num(r.price))],...(apptDisc(r,r.price)>0?[['Discount — '+apptDiscLbl(r),'-'+fm(apptDisc(r,r.price))]]:[]),['Deposit ('+CURL()+')',fm(num(r.deposit))],['Balance ('+CURL()+')',fm(r2(apptNet(r)-num(r.deposit))),1]])")
rep("['price','deposit','depMethod','status','note'].forEach(k=>{const e=fe(k);if(e)g.append(e)});", "['price','discT','disc','discWhy','deposit','depMethod','status','note'].forEach(k=>{const e=fe(k);if(e)g.append(e)});")
rep("box.innerHTML=`Balance after deposit <b>${RM(r2(tot.p-num(v.deposit)))}</b>", "const dsc0=apptDisc(v,tot.p);box.innerHTML=`${dsc0>0?`Discount ${esc(apptDiscLbl(v))} <b>−${RM(dsc0)}</b> · `:''}Balance after ${dsc0>0?'discount and ':''}deposit <b>${RM(r2(tot.p-dsc0-num(v.deposit)))}</b>")
open(p, 'w', encoding='utf-8').write(s)
print('ok', p)
