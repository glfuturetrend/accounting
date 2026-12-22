# Company website on omnime.com.my: the portal's signed-out screen becomes the OMNIME website,
# with "Log in" opening the existing sign-in form. Signed-in people go straight to their books, as before.
# The portal stays at index.html, so every link, tool and test keeps working.
import sys
p = 'index.html'
s = open(p, encoding='utf-8').read()

def rep(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a))
    s = s.replace(a, b)

CSS = r"""
/* ---------- OMNIME company website (signed-out home page) ---------- */
#site{--v:#7C3AED;--v2:#8B5CF6;--pk:#EC4899;--ink:#141517;--al:#e9eaec;--mu:#5b6068;background:#f4f5f7;color:var(--ink);font-family:Geist,system-ui,sans-serif;min-height:100vh}
#site a{color:inherit;text-decoration:none}
#site .sw{max-width:1120px;margin:0 auto;padding:0 22px}
#site .snav{position:sticky;top:0;z-index:5;background:rgba(20,21,23,.92);backdrop-filter:blur(8px);color:#fff}
#site .snav .sw{display:flex;align-items:center;gap:18px;height:64px}
#site .sbrand{display:flex;align-items:center;gap:10px;font-weight:700;letter-spacing:.06em}
#site .sbrand img{width:34px;height:34px}
#site nav.slinks{display:flex;flex-direction:row;align-items:center;gap:20px;margin-left:auto;font-size:14px;color:#c9ccd1;border:0;padding:0;position:static;align-self:center}
#site nav.slinks a{display:inline;padding:0;min-height:0;border-radius:0;font-weight:500;background:none;box-shadow:none}
#site .slinks a:hover{color:#fff}
#site .sbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:10px;padding:11px 18px;font:600 15px Geist,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#site .sbtn.p{background:linear-gradient(120deg,var(--v),var(--pk));color:#fff}
#site .sbtn.g{background:transparent;color:inherit;box-shadow:inset 0 0 0 1.5px currentColor}
#site .shero{background:radial-gradient(1200px 500px at 85% -10%,rgba(139,92,246,.45),transparent 60%),radial-gradient(900px 400px at 0% 110%,rgba(236,72,153,.25),transparent 60%),var(--ink);color:#fff;padding:84px 0 92px}
#site .shero .sw{display:grid;grid-template-columns:1.15fr .85fr;gap:48px;align-items:center}
#site .skick{display:inline-block;font-size:13px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#c4b5fd;margin-bottom:14px}
#site h1.sh{font-size:clamp(36px,5.4vw,62px);line-height:1.04;margin:0 0 18px;font-weight:700;letter-spacing:-.02em}
#site h1.sh em{font-style:normal;background:linear-gradient(120deg,#a78bfa,#f472b6);-webkit-background-clip:text;background-clip:text;color:transparent}
#site .slead{font-size:18px;line-height:1.55;color:#c9ccd1;max-width:560px;margin:0 0 28px}
#site .sctas{display:flex;gap:12px;flex-wrap:wrap}
#site .sticks{display:flex;gap:18px;flex-wrap:wrap;margin-top:26px;font-size:14px;color:#c9ccd1}
#site .sticks span:before{content:"✓ ";color:#a78bfa;font-weight:700}
#site .spanel{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:22px}
#site .spanel h4{margin:0 0 14px;font-size:13px;color:#c4b5fd;text-transform:uppercase;letter-spacing:.08em}
#site .srow{display:flex;justify-content:space-between;padding:10px 0;border-top:1px solid rgba(255,255,255,.08);font-size:15px}
#site .srow b{font-weight:600}
#site .srow .ok{color:#86efac}
#site section.ss{padding:76px 0}
#site h2.sh2{font-size:clamp(28px,3.4vw,40px);margin:0 0 10px;letter-spacing:-.01em}
#site .ssub{color:var(--mu);font-size:17px;margin:0 0 36px;max-width:640px;line-height:1.5}
#site .sgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
#site .scard{background:#fff;border-radius:16px;padding:22px;box-shadow:0 1px 0 rgba(0,0,0,.04),0 0 0 1px rgba(0,0,0,.05)}
#site .scard h3{margin:10px 0 6px;font-size:18px}
#site .scard p{margin:0;color:var(--mu);line-height:1.5;font-size:15px}
#site .sic{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;font-size:20px;background:linear-gradient(135deg,rgba(124,58,237,.14),rgba(236,72,153,.14))}
#site .sdark{background:var(--ink);color:#fff}
#site .sdark .ssub{color:#a9adb4}
#site .sprice{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}
#site .splan{background:#fff;border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:8px;box-shadow:0 0 0 1px rgba(0,0,0,.06)}
#site .splan.hot{box-shadow:0 0 0 2px var(--v2);position:relative}
#site .splan.hot:before{content:"Most popular";position:absolute;top:-11px;left:16px;background:var(--v);color:#fff;font-size:11px;font-weight:600;padding:3px 9px;border-radius:99px}
#site .splan .pn{font-weight:700;font-size:17px}
#site .splan .pp{font-size:30px;font-weight:700;letter-spacing:-.02em}
#site .splan .pp small{font-size:14px;font-weight:500;color:var(--mu)}
#site .splan .py{font-size:13px;color:#15803d;font-weight:600}
#site .splan ul{margin:6px 0 0;padding:0 0 0 18px;color:var(--mu);font-size:14px;line-height:1.55}
#site .snote{font-size:14px;color:var(--mu);margin-top:16px}
#site table.st{width:100%;border-collapse:collapse;background:rgba(255,255,255,.04);border-radius:14px;overflow:hidden}
#site table.st th,#site table.st td{padding:12px 16px;text-align:left;border-bottom:1px solid rgba(255,255,255,.08);font-size:15px}
#site table.st th{color:#c4b5fd;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.06em}
#site table.st td.n,#site table.st th.n{text-align:right}
#site .sfirm{display:grid;grid-template-columns:1fr 1fr;gap:40px;align-items:start}
#site .sfirm ul{padding:0 0 0 18px;line-height:1.7;color:#d4d6da}
#site .scta{background:linear-gradient(120deg,var(--v),var(--pk));color:#fff;border-radius:22px;padding:42px;display:flex;gap:24px;align-items:center;justify-content:space-between;flex-wrap:wrap}
#site .scta h2{margin:0 0 6px}
#site .scta .sbtn.p{background:#fff;color:var(--v)}
#site .scta .sbtn.g{color:#fff}
#site footer.sf{background:var(--ink);color:#a9adb4;padding:34px 0;font-size:14px}
#site footer.sf .sw{display:flex;gap:20px;flex-wrap:wrap;justify-content:space-between}
#site footer.sf a:hover{color:#fff}
@media (max-width:980px){#site .sprice{grid-template-columns:repeat(2,1fr)}#site .sgrid{grid-template-columns:1fr 1fr}}
@media (max-width:760px){#site .shero .sw,#site .sfirm{grid-template-columns:1fr}#site nav.slinks{display:none}#site .sgrid{grid-template-columns:1fr}#site .shero{padding:56px 0 64px}#site .scta{padding:28px}}
@media (max-width:480px){#site .sprice{grid-template-columns:1fr}}
.aback{display:inline-block;margin-bottom:14px;font-size:14px;color:#6b7078;text-decoration:none}
.aback:hover{color:#141517}
"""

WA = 'https://wa.me/60103568678?text=' + 'Hi%20OMNIME%2C%20I%27d%20like%20to%20know%20more%20about%20OMNIME%20ACCOUNTING'
SITE = r"""<div id="site" hidden>
 <header class="snav"><div class="sw">
  <a class="sbrand" href="#" data-site="top"><img src="gl-icon.png?v=2" alt="" width="34" height="34">OMNIME</a>
  <nav class="slinks"><a href="#" data-site="features">Features</a><a href="#" data-site="pricing">Pricing</a><a href="#" data-site="firms">For accounting firms</a><a href="guides.html">Guides</a><a href="#" data-site="contact">Contact</a></nav>
  <button type="button" class="sbtn p" data-site="login">Log in</button>
 </div></header>

 <section class="shero"><div class="sw">
  <div>
   <span class="skick">Cloud accounting · made in Malaysia</span>
   <h1 class="sh">Your books, <em>always up to date.</em></h1>
   <p class="slead">OMNIME ACCOUNTING puts invoices, LHDN e-Invoice, payroll, stock and live reports for your company in one secure portal. Use it yourself, or let our team do the bookkeeping for you.</p>
   <div class="sctas"><button type="button" class="sbtn p" data-site="login">Log in to your books</button><a class="sbtn g" href="__WA__" target="_blank" rel="noopener">Book a demo on WhatsApp</a></div>
   <div class="sticks"><span>e-Invoice straight to LHDN</span><span>EPF · SOCSO · EIS · PCB</span><span>SST-02 ready</span></div>
  </div>
  <div class="spanel" aria-hidden="true">
   <h4>This month at a glance</h4>
   <div class="srow"><span>Sales invoices sent to LHDN</span><b class="ok">Validated</b></div>
   <div class="srow"><span>Payroll &amp; EPF / SOCSO / PCB files</span><b>Ready</b></div>
   <div class="srow"><span>Bank statement matched</span><b>Done</b></div>
   <div class="srow"><span>Profit &amp; loss, balance sheet</span><b>Live</b></div>
   <div class="srow"><span>Customers overdue</span><b>Reminded</b></div>
  </div>
 </div></section>

 <section class="ss" id="s-features"><div class="sw">
  <h2 class="sh2">Everything your company's books need</h2>
  <p class="ssub">From the first quotation to the year-end audit pack — built for Malaysian rules and Malaysian businesses.</p>
  <div class="sgrid">
   <div class="scard"><div class="sic">🧾</div><h3>Sales &amp; e-Invoice</h3><p>Quotations, sales orders, delivery orders, invoices, credit and debit notes — submitted to LHDN MyInvois, including consolidated and self-billed e-Invoices.</p></div>
   <div class="scard"><div class="sic">👥</div><h3>Payroll &amp; HR</h3><p>Payslips with EPF, SOCSO, EIS and PCB files, staff leave and claims, clock-in, HR letters and staff self-service links.</p></div>
   <div class="scard"><div class="sic">📦</div><h3>Stock</h3><p>FIFO costing, warehouses, batch and serial numbers, stock cards and stock value — linked to every sale and purchase.</p></div>
   <div class="scard"><div class="sic">🏦</div><h3>Bank &amp; payments</h3><p>Upload a bank statement PDF or CSV and match it to your invoices and bills. Multiple bank accounts and currencies at Bank Negara rates.</p></div>
   <div class="scard"><div class="sic">📊</div><h3>Live reports</h3><p>Profit and loss, balance sheet, cash flow, aging, general ledger, SST-02, year-end closing and an audit pack your auditor can use.</p></div>
   <div class="scard"><div class="sic">🔗</div><h3>Bill linking</h3><p>Invoice another company on OMNIME and the bill appears in their books automatically — payments, credit notes and orders stay in step.</p></div>
  </div>
 </div></section>

 <section class="ss" id="s-pricing" style="padding-top:0"><div class="sw">
  <h2 class="sh2">Simple monthly plans</h2>
  <p class="ssub">Pay monthly, or pay for a year in advance and get <b>20% off</b> the software.</p>
  <div class="sprice">
   <div class="splan"><span class="pn">Bronze</span><span class="pp">RM 39<small> / month</small></span><span class="py">RM 374.40 / year paid yearly</span><ul><li>Invoices, purchases, expenses</li><li>Stock and appointments</li><li>2 users</li></ul></div>
   <div class="splan"><span class="pn">Silver</span><span class="pp">RM 99<small> / month</small></span><span class="py">RM 950.40 / year paid yearly</span><ul><li>Everything in Bronze</li><li>Payroll, leave, claims</li><li>e-Invoice, SST-02, bank match</li><li>5 users</li></ul></div>
   <div class="splan hot"><span class="pn">Gold</span><span class="pp">RM 189<small> / month</small></span><span class="py">RM 1,814.40 / year paid yearly</span><ul><li>The full version</li><li>General ledger, fixed assets, audit pack</li><li>Multi-bank, projects, delivery portal</li><li>10 users</li></ul></div>
   <div class="splan"><span class="pn">Platinum</span><span class="pp">RM 399<small> / month</small></span><span class="py">Gold + our accountant</span><ul><li>Gold software</li><li>We review your books every 3 months</li><li>Tax and profit advice</li></ul></div>
   <div class="splan"><span class="pn">Diamond</span><span class="pp">RM 777<small> / month</small></span><span class="py">from — we do it all</span><ul><li>Gold software</li><li>Full bookkeeping by our team</li><li>Fee by transactions a month</li></ul></div>
  </div>
  <p class="snote">Prices in Malaysian ringgit. The 20% yearly discount applies to the software; Platinum's review and Diamond's bookkeeping fee are charged in full.</p>
 </div></section>

 <section class="ss sdark" id="s-firms"><div class="sw sfirm">
  <div>
   <span class="skick">For accounting firms</span>
   <h2 class="sh2">All your clients. One portal.</h2>
   <p class="ssub">Run every client's books from one firm dashboard — under the OMNIME brand or your own (white-label).</p>
   <ul><li>Your firm is on <b>Supreme VIP</b>; every client company gets the <b>Diamond</b> feature set</li><li>Add clients and staff, set Owner, Accountant or Clerk roles</li><li>Bill linking between your clients, e-Invoice and payroll for each one</li><li>Your own name and logo on the portal with white-label</li></ul>
   <div class="sctas" style="margin-top:22px"><a class="sbtn p" href="__WA__" target="_blank" rel="noopener">Talk to us</a><a class="sbtn g" href="preview-firm.html">See the firm demo</a></div>
  </div>
  <div>
   <table class="st"><thead><tr><th>Package</th><th class="n">Per month</th><th class="n">Per company</th></tr></thead><tbody>
    <tr><td>Up to 10 companies</td><td class="n">RM 590</td><td class="n">RM 59</td></tr>
    <tr><td>Up to 20 companies</td><td class="n">RM 980</td><td class="n">RM 49</td></tr>
    <tr><td>Up to 30 companies</td><td class="n">RM 1,170</td><td class="n">RM 39</td></tr>
    <tr><td>Up to 50 companies</td><td class="n">RM 1,450</td><td class="n">RM 29</td></tr>
    <tr><td>Up to 100 companies</td><td class="n">RM 1,900</td><td class="n">RM 19</td></tr>
    <tr><td>Up to 150 companies</td><td class="n">RM 2,250</td><td class="n">RM 15</td></tr>
    <tr><td>Up to 200 companies</td><td class="n">RM 2,400</td><td class="n">RM 12</td></tr>
    <tr><td>Up to 300 companies</td><td class="n">RM 3,000</td><td class="n">RM 10</td></tr>
   </tbody></table>
   <p class="snote" style="color:#a9adb4">Pay for a year in advance and get 20% off. Above 300 companies: ask us for a quote.</p>
  </div>
 </div></section>

 <section class="ss" id="s-contact"><div class="sw">
  <div class="scta"><div><h2 class="sh2" style="color:#fff">See it with your own numbers</h2><p style="margin:0;opacity:.9">WhatsApp us for a free demo, or log in if you already have an account.</p></div>
   <div class="sctas"><a class="sbtn p" href="__WA__" target="_blank" rel="noopener">WhatsApp 010-356 8678</a><button type="button" class="sbtn g" data-site="login">Log in</button></div></div>
 </div></section>

 <footer class="sf"><div class="sw">
  <span>© 2026 <b>OMNIME TECHNOLOGIES SDN BHD</b></span>
  <span><a href="__WA__" target="_blank" rel="noopener">010-356 8678</a> · <a href="mailto:acc.omnify@gmail.com">acc.omnify@gmail.com</a> · <a href="guides.html">Guides</a> · <a href="demo-stock.html">Stock demo</a></span>
 </div></footer>
</div>
""".replace('__WA__', WA)

rep('<div class="authw" id="auth" hidden>', SITE + '<div class="authw" id="auth" hidden>')
rep('<div class="ahead"><h1 id="atitle">Sign in</h1>', '<a href="#" class="aback" data-site="home">← omnime.com.my</a><div class="ahead"><h1 id="atitle">Sign in</h1>')
i = s.index('</style>'); s = s[:i] + CSS + s[i:]

# Signed out: show the website, unless the visitor came to sign in (password reset / e-mail links, the installed app, ?login).
rep("function showAuth(){window.bootHide&&bootHide();inApp=false;$('#auth').hidden=false;$('#top').hidden=true;$('#app').hidden=true;",
    "let SITE_LOGIN=false;const siteWantsLogin=()=>SITE_LOGIN||/access_token|type=|error=/.test(location.hash)||/[?&]login\\b/.test(location.search)||(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||!/^(omnime\\.com\\.my|www\\.omnime\\.com\\.my)$/.test(location.hostname);\n"
    "function showAuth(){window.bootHide&&bootHide();inApp=false;const lg=siteWantsLogin();$('#auth').hidden=!lg;$('#site').hidden=lg;$('#top').hidden=true;$('#app').hidden=true;")
rep("function enter(user){ME=user;if(inApp)return;inApp=true;$('#auth').hidden=true;",
    "function enter(user){ME=user;if(inApp)return;inApp=true;$('#auth').hidden=true;$('#site').hidden=true;")
# website buttons
rep("function showAuth(){", """document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-site]');if(!b)return;e.preventDefault();const k=b.dataset.site;
 if(k==='login'){SITE_LOGIN=true;showAuth();scrollTo(0,0);setTimeout(()=>{const x=$('#aemail');x&&x.focus()},50)}
 else if(k==='home'){SITE_LOGIN=false;if(/^(omnime\\.com\\.my|www\\.omnime\\.com\\.my)$/.test(location.hostname)){showAuth();scrollTo(0,0)}else location.href='https://omnime.com.my/'}
 else if(k==='top')scrollTo({top:0,behavior:'smooth'});else{const t=$('#s-'+k);t&&t.scrollIntoView({behavior:'smooth'})}});
function showAuth(){""")
rep("<title>OMNIME ACCOUNTING</title>", "<title>OMNIME ACCOUNTING — cloud accounting, e-Invoice and payroll for Malaysian businesses</title>")
open(p, 'w', encoding='utf-8').write(s)
print('ok')
