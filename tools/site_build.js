// Builds the public OMNIME website: the signed-out home page inside index.html (between the site:start / site:end marks)
// and the separate pages (solutions, accounting-firms, pricing, faq, security, contact), plus sitemap.xml and robots.txt.
//   node tools/site_build.js                 write everything in the repository
//   node tools/site_build.js --preview DIR   write a stand-alone copy to look at (home page as its own index.html)
// Prices, plans and features are written once, below. Only list what the portal can really do.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const PV = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : '';
const URL0 = 'https://omnime.com.my/', V = '20270102pop', LIVE = PV ? URL0 : '';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wa = t => 'https://wa.me/60103568678?text=' + encodeURIComponent(t);
const WA = wa("Hi OMNIME, I'd like to know more about OMNIME.");
const DEMO = `${LIVE}demo.html`, FIRMDEMO = `${LIVE}preview-firm.html`, LOGIN = PV ? URL0 + '?login' : './?login';

const P = {
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', tick: '<path d="M4.5 12.5l5 5 10-11"/>',
  ledger: '<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 19a2 2 0 0 1 2-2h12M9 7h6M9 11h6"/>',
  einv: '<path d="M6 2.5h8.5L19 7v14.5H6zM14 2.5V7.5h5M9.2 14.6l2.2 2.2 4.2-4.6"/>',
  pay: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  hr: '<circle cx="9" cy="8" r="3.4"/><path d="M2.8 20c.4-3.7 2.9-5.6 6.2-5.6s5.8 1.9 6.2 5.600M16 4.900a3.4 3.4 0 0 1 0 6.300M18 14.800c2 .7 3.1 2.5 3.3 5.2"/>',
  stock: '<path d="M12 2.800l8.5 4.600v9.200L12 21.200l-8.5-4.600V7.400zM3.5 7.400L12 12l8.5-4.600M12 12v9.200M7.7 5.100l8.5 4.6"/>',
  bank: '<path d="M3 9.500L12 4l9 5.500zM5 9.500V17M9.7 9.500V17M14.3 9.500V17M19 9.500V17M3 20.300h18"/>',
  chart: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>',
  firm: '<path d="M3 8h18v11.500H3zM8.5 8V5.500a1.5 1.5 0 0 1 1.5-1.500h4a1.5 1.5 0 0 1 1.5 1.500V8M3 13h18M12 12v2.5"/>',
  multi: '<path d="M3 21V8.500l6-3V21M9 21V3.500l12 4V21M2 21h20M13 11h4M13 15h4"/>',
  label: '<path d="M12.5 3H20.500V11L11.5 20.5 3 12zM16.5 7.200v.01"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10.5" rx="2"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500M12 14.500v2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const ic = k => `<svg class="o-i" viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`, tick = `<svg viewBox="0 0 24 24" aria-hidden="true">${P.tick}</svg>`;
const checks = a => `<ul class="o-checks">${a.map(x => `<li>${tick}<span>${x.replace(/(\d) (accountants?|clerks?)/g, '$1&nbsp;$2')}</span></li>`).join('')}</ul>`;
const more = (href, t) => `<a class="o-more" href="${href}">${t}${ic('arrow').replace('class="o-i"', 'class="o-i"')}</a>`;
// Real screens of the portal (tools/site_shots.js). Phones get a readable part of the screen instead of the whole screen made tiny.
const pic = (k, alt, eager) => `<picture><source media="(max-width:640px)" srcset="img/site/${k}-s.webp" width="900" height="${/^(firm|fcal|fmonth|consol)$/.test(k) ? 698 : 700}"><img src="img/site/${k}.webp" width="1440" height="900" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"></picture>`;
const shot = (k, alt, eager) => `<div class="o-shot">${pic(k, alt, eager)}</div>`;
const phone = (k, alt, eager) => `<div class="o-phone"><img src="img/site/${k}.webp" width="780" height="1688" alt="${esc(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async"></div>`;

/* ---------- facts ---------- */
const MODS = [
  ['ledger', 'Accounting and finance', 'Quotations to invoices, bills, expenses and every payment.', 'solutions.html#accounting'],
  ['einv', 'LHDN e-Invoice', 'Submit to MyInvois from the invoice, and see its status.', 'solutions.html#einvoice'],
  ['pay', 'Payroll', 'Payslips, plus EPF, SOCSO, EIS and PCB files.', 'solutions.html#payroll'],
  ['hr', 'HR', 'Leave, claims, attendance and staff letters.', 'solutions.html#hr'],
  ['stock', 'Inventory', 'Stock by warehouse, batch and serial number, at FIFO cost.', 'solutions.html#inventory'],
  ['bank', 'Bank reconciliation', 'Match a bank statement to your books in one upload.', 'solutions.html#bank'],
  ['chart', 'Financial reporting', 'Profit and loss, balance sheet, cash flow and aging, live.', 'solutions.html#reports'],
  ['firm', 'Accounting firm management', 'Every client, deadline and staff role on one dashboard.', 'accounting-firms.html'],
  ['multi', 'Multi-company', 'One log-in, separate books for each company.', 'solutions.html#multi-company'],
  ['label', 'White-label', 'An accounting firm’s own name and logo on the portal.', 'accounting-firms.html#white-label'],
];
const PLANS = [
  { id: 'bronze', n: 'Bronze', m: 'RM 39', y: 'RM 31.20', bm: 'or RM 374.40 paid yearly', by: 'RM 374.40 paid once a year', f: 'For a small business starting proper books.', l: ['Invoices, purchases and expenses', 'Stock and appointments', '2 users: 1 accountant, 1 clerk'] },
  { id: 'silver', n: 'Silver', m: 'RM 99', y: 'RM 79.20', bm: 'or RM 950.40 paid yearly', by: 'RM 950.40 paid once a year', f: 'For a company with staff and e-Invoice.', l: ['Everything in Bronze', 'Payroll, leave and claims', 'e-Invoice, SST-02 and bank match', '3 users: 1 accountant, 2 clerks'] },
  { id: 'gold', n: 'Gold', m: 'RM 189', y: 'RM 151.20', bm: 'or RM 1,814.40 paid yearly', by: 'RM 1,814.40 paid once a year', f: 'The full version of the software.', hot: 1, l: ['Everything in Silver', 'General ledger, fixed assets, audit pack', 'Branches, multi-bank, projects, delivery portal', '4 users: 2 accountants, 2 clerks'] },
  { id: 'platinum', n: 'Platinum', m: 'RM 399', y: 'RM 399', bm: 'Software and our accountant’s work', by: '20% off the software part. Ask us for the figure', f: 'Gold, plus our accountant checking your work.', l: ['Gold software', 'We review your books every 3 months', 'Tax and profit advice', '5 users: 2 accountants, 3 clerks'] },
  { id: 'diamond', n: 'Diamond', m: 'RM 777', y: 'RM 777', from: 1, bm: 'Fee by transactions a month', by: '20% off the software part. Ask us for the figure', f: 'We do the bookkeeping for you.', l: ['Gold software', 'Full bookkeeping by our team', 'Fee by transactions a month', '8 users: 3 accountants, 5 clerks'] },
];
const CMP = [
  ['Accounting'], ['Quotations, invoices and customer payments', 1, 1, 1, 1, 1], ['Purchases, supplier bills and expenses', 1, 1, 1, 1, 1], ['Profit and loss, balance sheet and aging', 1, 1, 1, 1, 1], ['Bank statement match and reconciliation', 0, 1, 1, 1, 1], ['General ledger, trial balance and journals', 0, 0, 1, 1, 1], ['Fixed assets', 0, 0, 1, 1, 1], ['More than one bank account', 0, 0, 1, 1, 1], ['Branches, with profit for each', 0, 0, 1, 1, 1], ['Audit pack', 0, 0, 1, 1, 1],
  ['Tax and e-Invoice'], ['LHDN e-Invoice', 0, 1, 1, 1, 1], ['SST-02', 0, 1, 1, 1, 1],
  ['Staff'], ['Payroll with EPF, SOCSO, EIS and PCB files', 0, 1, 1, 1, 1], ['Leave, claims, attendance and HR letters', 0, 1, 1, 1, 1],
  ['Operations'], ['Stock', 1, 1, 1, 1, 1], ['Appointments', 1, 1, 1, 1, 1], ['Projects', 0, 0, 1, 1, 1], ['Delivery portal', 0, 0, 1, 1, 1],
  ['People'], ['Users in total', '2', '3', '4', '5', '8'], ['Accountant log-ins', '1', '1', '2', '2', '3'], ['Clerk log-ins', '1', '2', '2', '3', '5'], ['Work done by our accountants', 0, 0, 0, 'Review every 3 months, tax and profit advice', 'Full bookkeeping'],
];
const FAQ = {
  start: ['Getting started', [
    ['What is OMNIME?', 'OMNIME is one online platform for running a Malaysian company: accounting, LHDN e-Invoice, payroll, HR, stock, bank reconciliation and reports. Accounting firms use the same platform to look after all their clients.'],
    ['Do I need to install anything?', 'No. OMNIME opens in the browser on a computer, tablet or phone. You can also add it to your phone’s home screen and open it like an app.'],
    ['Can I try it before I subscribe?', `Yes. <a href="${DEMO}">Open the live demo</a> to click through a sample company, or <a href="contact.html?want=demo">ask us for a walk-through</a>.`],
    ['How do I subscribe?', 'Choose a plan and send us the request form on WhatsApp or by email. We confirm the plan with you, set up your company and your log-in, and you can start.'],
    ['I already keep books somewhere else. Can I move?', 'Yes. You start with your opening balances: cash and bank, what customers owe you, what you owe suppliers, and stock. New records carry on from there.'],
  ]],
  tax: ['e-Invoice and tax', [
    ['Does OMNIME send e-Invoices to LHDN?', 'Yes, from the Silver plan. You submit to LHDN MyInvois from the invoice itself, including consolidated and self-billed e-Invoices, and the status shows beside each invoice. Once LHDN has validated it, the invoice PDF carries the QR code.'],
    ['Does my company need e-Invoice?', 'It depends mainly on your yearly turnover. OMNIME has an e-Invoice check: key in your turnover once and it tells you where you stand. LHDN can change the dates and limits, so confirm on the LHDN website.'],
    ['Can I cancel an e-Invoice?', 'Yes, within LHDN’s 72-hour limit, from the same invoice. After that you issue a credit note.'],
    ['Does it help with SST?', 'Yes, from the Silver plan. OMNIME prepares the SST-02 figures from your own invoices and shows the due date.'],
  ]],
  staff: ['Payroll and staff', [
    ['Which payroll contributions are worked out?', 'EPF, SOCSO, EIS and PCB. OMNIME makes the payslips and the monthly lists that you use on the EPF, SOCSO and LHDN portals.'],
    ['Do my staff need a log-in?', 'No. Each person gets a private link to apply for leave, send a claim with a photo of the receipt, or clock in from their phone.'],
  ]],
  plans: ['Plans and billing', [
    ['How does the yearly discount work?', 'Pay for a year in advance and the software is 20% cheaper. The discount is for the software only: the Platinum review and the Diamond bookkeeping fee are charged in full.'],
    ['Can I change plan later?', 'Yes. Tell us which plan you need and we switch your company over. Your records stay where they are.'],
    ['What is the difference between Gold, Platinum and Diamond?', 'The software is the same, with one more user on Platinum and four more on Diamond. With Gold you do the books yourself. With Platinum our accountant reviews them every three months and advises you on tax and profit. With Diamond our team does the full bookkeeping.'],
    ['How many people can use it?', 'From 2 users on Bronze to 8 on Diamond. Each plan has a number of accountant and clerk log-ins. An accountant log-in opens all the books of the company. A clerk log-in keys in sales, purchases, customers and suppliers, and cannot open payroll or the profit reports. Staff who only apply for leave, send a claim or clock in use a private link and are not counted.'],
    ['I have more than one company. Do I need more than one log-in?', 'No. One log-in opens all your companies, and you switch between them at the top of the screen. Each company keeps its own books and its own plan.'],
  ]],
  data: ['Data and security', [
    ['Who can see my company’s records?', 'Only the people you add to your company, and your accounting firm if you use one. The database checks this on every request, so one company cannot open another company’s records.'],
    ['Can I take my data out?', 'Yes. You can download all your records at any time, as spreadsheet (CSV) files and as one full copy.'],
    ['Can I stop staff from changing old records?', 'Yes. Lock a period once it is finished and its records can no longer be changed. The audit trail shows who added, changed or deleted a record.'],
  ]],
  firms: ['Accounting firms', [
    ['Is there a package for accounting firms and freelancers?', 'Yes. It is priced by how many client companies you look after: the more companies, the lower the price for each. <a href="contact.html?plan=firm">Ask us for a quote</a>.'],
    ['Can we put our own name on it?', 'Yes. With white-label, your firm’s name and logo appear on the portal and on your clients’ PDFs.'],
  ]],
};
const HOMEQ = [FAQ.start[1][2], FAQ.start[1][3], FAQ.tax[1][0], FAQ.staff[1][1], FAQ.data[1][0], FAQ.data[1][1]];

/* ---------- shared parts ---------- */
const NAV = [['solutions.html', 'Business solutions'], ['accounting-firms.html', 'Accounting firms'], ['pricing.html', 'Pricing'], ['security.html', 'Security'], ['faq.html', 'FAQ']];
const login = (home, cls, txt = 'Log in') => home && !PV ? `<button type="button" class="${cls}" data-site="login">${txt}</button>` : `<a class="${cls}" href="${LOGIN}">${txt}</a>`;
const header = (cur, home) => `<a class="o-skip" href="#o-main">Skip to the page</a>
<div class="o-top" role="banner"><div class="o-w">
 <a class="o-brand" href="./"${home && !PV ? ' data-site="top"' : ''} aria-label="OMNIME home"><img src="gl-icon.png?v=2" alt="" width="36" height="36">OMNIME</a>
 <div class="o-links" role="navigation" aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}"${h === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</div>
 <div class="o-acts">${login(home, 'o-btn o-line o-hide')}<a class="o-btn" href="contact.html?want=demo">Request a demo</a><button type="button" class="o-burger" aria-label="Menu" aria-expanded="false" aria-controls="o-drop">${ic('menu')}</button></div>
</div><div class="o-drop" id="o-drop" role="navigation" aria-label="Menu">${NAV.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}<a href="${DEMO}">Live demo</a><a href="contact.html">Contact</a>${login(home, 'o-txt', 'Log in to your books')}</div></div>`;
const footer = home => `<div class="o-foot" role="contentinfo"><div class="o-w"><div class="o-fgrid">
 <div><a class="o-brand" href="./"${home && !PV ? ' data-site="top"' : ''}><img src="gl-icon.png?v=2" alt="" width="36" height="36" loading="lazy">OMNIME</a><p style="max-width:34ch">Manage Smarter. Grow Faster. All with OMNIME.</p></div>
 <div><h3>Platform</h3><ul><li><a href="solutions.html">Business solutions</a></li><li><a href="accounting-firms.html">Accounting firms</a></li><li><a href="pricing.html">Pricing</a></li><li><a href="${DEMO}">Live demo</a></li></ul></div>
 <div><h3>Help</h3><ul><li><a href="faq.html">FAQ</a></li><li><a href="security.html">Security and compliance</a></li><li><a href="contact.html">Contact</a></li><li><a href="${LOGIN}">Log in</a></li></ul></div>
 <div><h3>Talk to us</h3><ul><li><a href="${WA}" target="_blank" rel="noopener"><span style="white-space:nowrap">WhatsApp 010-356 8678</span></a></li><li><a href="mailto:admin@omnime.com.my">admin@omnime.com.my</a></li></ul></div>
</div><div class="o-legal"><span>© <span data-year>2026</span> OMNIME TECH SDN BHD</span><span>The screens on this website are from the OMNIME portal, showing sample companies.</span></div></div></div>`;
const STEPS = [['Choose a plan', 'Compare the five plans, or tell us what you need and we suggest one.'], ['Send the request', 'One short form, sent by WhatsApp or email. We confirm the plan with you.'], ['Start working', 'We set up your company and your log-in. Key in your opening balances and begin.']];
const closing = (h = 'Start with a demonstration, or subscribe today') => `<div class="o-blue o-band" id="s-contact"><div class="o-w"><div class="o-head"><h2>${h}</h2></div>
<ol class="o-steps">${STEPS.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ol>
<div class="o-acts"><a class="o-btn o-white" href="contact.html?want=demo">Request a demo</a><a class="o-btn o-line" href="pricing.html">See plans and prices</a><a class="o-btn o-line" href="${WA}" target="_blank" rel="noopener">WhatsApp 010-356 8678</a></div></div></div>`;
const seg = `<div class="o-seg" role="group" aria-label="How you pay"><button type="button" data-bill="m" aria-pressed="true">Pay monthly</button><button type="button" data-bill="y" aria-pressed="false">Pay yearly, 20% off</button></div>`;
// free website design for Enterprise customers: the strip leaves the page by itself after the last day (site.js and index.html read data-promo-until)
const webOffer = wrap => `<div class="${wrap ? 'o-w o-offw' : 'o-offin'}" data-promo-until="2027-02-28"><div class="o-offer"><div><h2>Free website design for Enterprise customers</h2><p>If your business is an Enterprise (sole proprietorship) and you use OMNIME, we design your website free of charge. Valid until <span class="o-nb">28 February 2027.</span></p></div><a class="o-btn o-white" href="${wa('Hi OMNIME, my business is an Enterprise. I would like to know more about the free website design.')}" target="_blank" rel="noopener">Ask on WhatsApp</a></div></div>`;
const plans = `<div class="o-plans">${PLANS.map(p => `<div class="o-plan${p.hot ? ' o-hot' : ''}"><h3>${p.n}${p.hot ? '<span>Most popular</span>' : ''}</h3><p class="o-for">${p.f}</p><div><div class="o-price">${p.from ? '<small>from </small>' : ''}<span data-m="${p.m}" data-y="${p.y}">${p.m}</span><small> / month</small></div></div><p class="o-bill" data-m="${p.bm}" data-y="${p.by}">${p.bm}</p>${checks(p.l)}<a class="o-btn ${p.hot ? 'o-white' : 'o-line'}" data-plan="${p.id}" href="contact.html?plan=${p.id}">Choose ${p.n}</a></div>`).join('')}</div>`;
const qa = list => list.map(([q, a]) => `<details class="o-q"><summary>${q}</summary><p>${a}</p></details>`).join('');
const feat = ({ id, icon, h, lead, l, from, k, alt, flip, dark, pic: P2, link }) => `<div class="o-feat o-band${flip ? ' o-flip' : ''}${dark ? ' o-navy' : ''}" id="${id}"><div class="o-w"><div class="o-copy">${icon ? ic(icon) : ''}<h2>${h}</h2><p class="o-lead">${lead}</p>${checks(l)}${from ? `<p class="o-from">${from}</p>` : ''}${link || ''}</div>${P2 || shot(k, alt)}</div></div>`;

/* ---------- home ---------- */
const TOUR = [
  ['sales', 'Invoices', 'What is paid, what is owed, what LHDN accepted', 'The sales invoice list with totals, balances and the LHDN e-Invoice status of each invoice'],
  ['payroll', 'Payroll', 'Every payslip with EPF, SOCSO, EIS and PCB', 'The payroll page with basic pay, allowances, EPF, SOCSO, EIS, PCB and net pay for each staff member'],
  ['statfiles', 'EPF, SOCSO and PCB', 'Monthly lists ready for the official portals', 'The EPF, SOCSO and PCB files page with the monthly EPF list'],
  ['stock', 'Inventory', 'Quantity and value, with low stock marked', 'The stock list with quantity on hand, stock value and an item below its reorder level'],
  ['bank', 'Bank match', 'Statement lines matched to your records', 'A bank statement matched line by line to recorded payments and expenses'],
  ['pl', 'Profit and loss', 'Up to date after every entry', 'The profit and loss report with revenue, cost of goods and operating expenses'],
];
const home = `${header('', true)}
<div role="main" id="o-main">
<div class="o-hero o-with"><div class="o-w">
 <div class="o-hgrid"><div><h1>One Platform. Complete Business Management.</h1></div>
 <div><p class="o-lead">Accounting, LHDN e-Invoice, payroll, HR, stock and bank reconciliation in one secure portal, for Malaysian companies and the accounting firms that look after them.</p><div class="o-acts"><a class="o-btn" href="contact.html?want=demo">Request a demo</a><a class="o-btn o-line" href="${DEMO}">Try the live demo</a></div><p class="o-small">Plans from RM 39 a month. <a href="pricing.html" style="text-decoration:underline;text-underline-offset:3px;color:#fff">See all plans</a></p></div></div>
 <div class="o-stage"><div class="o-shot">${pic('dashboard', 'The OMNIME dashboard of a sample company, showing sales, profit, cash and money owed', PV)}</div>${phone('m-dashboard', 'The same dashboard on a phone', PV)}</div>
</div></div>

<div class="o-rules"><div class="o-w">${[['LHDN MyInvois', 'e-Invoice'], ['EPF', 'monthly contributions'], ['SOCSO and EIS', 'monthly contributions'], ['PCB', 'monthly tax deduction'], ['SST-02', 'sales and service tax'], ['CP204', 'company tax reminders']].map(([a, b]) => `<div class="o-r"><b>${a}</b>${b}</div>`).join('')}</div></div>
${webOffer(1)}

<div class="o-band" id="s-features"><div class="o-w">
 <div class="o-head"><h2>Ten parts of the business, one set of books</h2><p class="o-lead">OMNIME is more than accounting software. Every part shares the same records, so nothing is keyed in twice.</p></div>
 <div class="o-mods">${MODS.map(([i, t, d, h]) => `<a href="${h}">${ic(i)}<h3>${t}</h3><p>${d}</p></a>`).join('')}</div>
</div></div>

<div class="o-navy o-band"><div class="o-w">
 <div class="o-head"><h2>See the software itself</h2><p class="o-lead">These are screens from the OMNIME portal, filled with a sample company.</p></div>
 <div class="o-tour"><div class="o-tabs" role="tablist" aria-label="Screens">${TOUR.map(([k, t, d], i) => `<button type="button" role="tab" id="t-${k}" aria-controls="p-${k}" aria-selected="${!i}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
 <div>${TOUR.map(([k, , , alt], i) => `<div class="o-pane" role="tabpanel" id="p-${k}" aria-labelledby="t-${k}"${i ? ' data-off' : ''}>${shot(k, alt)}</div>`).join('')}</div></div>
</div></div>

<div class="o-band"><div class="o-w o-why">
 <div class="o-field">${phone('m-leave', 'A staff member’s own leave page on a phone, with days left and an application form')}</div>
 <div><div class="o-head"><h2>Why businesses use OMNIME</h2></div><ul class="o-reasons">
 <li><h3>Key it in once</h3><p>One invoice updates the customer’s balance, the stock, the profit and the balance sheet at the same moment.</p></li>
 <li><h3>Deadlines come to you</h3><p>EPF, SOCSO, PCB, SST-02, company tax and licence renewals appear on the dashboard before they are due.</p></li>
 <li><h3>Staff help themselves</h3><p>Leave, claims and clock-in from their own phone through a private link. No extra log-in to look after.</p></li>
 <li><h3>Your accountant sees the same books</h3><p>Give your accountant access, or let our team review or do the bookkeeping. No files to send back and forth.</p></li></ul></div>
</div></div>

<div class="o-band" id="s-firms" style="padding-top:0"><div class="o-w o-doors">
 <div class="o-door"><div><h2>For businesses</h2><p class="o-lead">Run sales, purchases, staff, stock and tax from one place, and know your profit any day of the month.</p>${more('solutions.html', 'Business solutions')}</div>${shot('bs', 'The balance sheet in OMNIME')}</div>
 <div class="o-door o-navy"><div><h2>For accounting firms</h2><p class="o-lead">All your clients, their deadlines and your staff in one portal, under the OMNIME name or your own.</p>${more('accounting-firms.html', 'Accounting firm portal')}</div>${shot('fcal', 'The deadlines calendar in the accounting firm portal')}</div>
</div></div>

<div class="o-tint o-band" id="s-pricing"><div class="o-w">
 <div class="o-phead"><div class="o-head"><h2>Plans that grow with the company</h2><p class="o-lead">Do the books yourself, have them reviewed, or hand them over to us.</p></div>${seg}</div>
 ${plans}
 <div class="o-under"><p class="o-small">Prices in Malaysian ringgit. The yearly discount is for the software; the Platinum review and the Diamond bookkeeping fee are charged in full.</p>${more('pricing.html', 'Compare every plan')}</div>
</div></div>

<div class="o-navy o-band"><div class="o-w">
 <div class="o-head"><h2>Your books stay private, and stay yours</h2><p class="o-lead">Company accounts deserve more care than a shared spreadsheet.</p></div>
 <div class="o-three"><div><h3>Each company is kept apart</h3><p>The database checks every request, so a user can open only the companies they were given.</p></div><div><h3>Every change is on record</h3><p>The audit trail shows who added, changed or deleted a record. Finished periods can be locked.</p></div><div><h3>Download everything, any time</h3><p>Take a full copy of your records whenever you want one. They are your records.</p></div></div>
 <div class="o-acts" style="margin-top:36px">${more('security.html', 'Security and compliance')}</div>
</div></div>

<div class="o-band"><div class="o-w o-qa"><div class="o-head"><h2>Questions people ask first</h2>${more('faq.html', 'All questions')}</div><div>${qa(HOMEQ)}</div></div></div>
${closing()}
</div>
${footer(true)}`;

/* ---------- business solutions ---------- */
const SOL = [
  { id: 'accounting', nav: 'Accounting', icon: 'ledger', h: 'From quotation to payment, without keying it in again', lead: 'Turn a quotation into a sales order, a delivery order and an invoice. Record what comes in and what goes out, and the books follow.', l: ['Quotations, sales orders, delivery orders, invoices, credit and debit notes', 'Purchase orders, supplier bills and expenses, with receipts read from a photo', 'Payments to and from many invoices at once, with receipts and vouchers', 'Recurring entries, payment reminders and customer statements'], from: 'On every plan', k: 'sales', alt: 'Sales invoices in OMNIME with total, balance and e-Invoice status' },
  { id: 'einvoice', nav: 'e-Invoice', icon: 'einv', h: 'e-Invoice from the invoice you already made', lead: 'Submit to LHDN MyInvois without a second system. The status sits next to each invoice.', l: ['Single, consolidated and self-billed e-Invoices', 'Credit notes, debit notes and refund notes', 'Cancel within LHDN’s 72-hour limit', 'QR code on the PDF once LHDN has validated it'], from: 'From the Silver plan', k: 'einv', alt: 'The e-Invoice window of a sample invoice with the LHDN status Valid', flip: 1 },
  { id: 'payroll', nav: 'Payroll', icon: 'pay', h: 'Payroll with the contributions worked out', lead: 'Generate the month for all staff, check it, and print or send the payslips.', l: ['EPF, SOCSO, EIS and PCB for each person', 'Monthly EPF, SOCSO, EIS and PCB lists for the official portals', 'Allowances, overtime, bonus and unpaid leave', 'Salary payment list for your bank transfer'], from: 'From the Silver plan', k: 'payroll', alt: 'The payroll page for one month with contributions and net pay' },
  { id: 'hr', nav: 'HR', icon: 'hr', h: 'Staff do their part from their own phone', lead: 'Each person gets a private link. Applications arrive on your dashboard, ready to approve.', l: ['Leave balances that follow your own leave policy', 'Claims with a photo of the receipt', 'Clock-in, attendance and overtime', 'Staff records and HR letters'], from: 'Leave, claims, attendance and letters from the Silver plan', flip: 1, k: 'leave', alt: 'The staff leave page with leave earned, taken and left for each person' },
  { id: 'inventory', nav: 'Inventory', icon: 'stock', h: 'Know what you have, and what it is worth', lead: 'Purchases bring stock in, invoices take it out, and the value follows at first-in, first-out cost.', l: ['Several warehouses, batches and serial numbers', 'Low-stock warning at the level you set', 'Stock card and stock value report', 'Making finished goods from parts, projects and cutting plans'], from: 'Stock on every plan. Projects from the Gold plan', k: 'stock', alt: 'The stock list with quantity on hand and value for each item' },
  { id: 'bank', nav: 'Bank', icon: 'bank', h: 'Reconcile the bank in one upload', lead: 'Upload the PDF or CSV from your bank. OMNIME marks what is already in the books and shows what is missing.', l: ['Statement lines matched to payments and expenses', 'Record a missing payment or expense from the same page', 'Several bank accounts', 'Foreign currency at Bank Negara rates'], from: 'From the Silver plan. Several bank accounts from the Gold plan', k: 'bank', alt: 'A bank statement matched to the books, with one line still to record', flip: 1 },
  { id: 'reports', nav: 'Reports', icon: 'chart', h: 'Reports that are ready when you are', lead: 'Open a report and it is already up to date. Every report can be saved as a PDF.', l: ['Profit and loss, balance sheet, cash flow and aging', 'General ledger, trial balance, journals and chart of accounts', 'SST-02, year-end closing and budget', 'Audit pack: everything your auditor asks for, in PDF and Excel'], from: 'Main reports on every plan. SST-02 from Silver. Ledger and audit pack from Gold', k: 'pl', alt: 'The profit and loss report with account numbers' },
  { id: 'multi-company', nav: 'Multi-company', icon: 'multi', h: 'Several companies, one log-in', lead: 'Switch company at the top of the screen. Each one keeps its own books, documents, users and plan.', l: ['No second password and no second browser', 'Different people for different companies', 'Bill linking: invoice another company on OMNIME and the bill appears in its books', 'Accountant, clerk and view-only access'], k: 'multi', alt: 'The company switch at the top of the OMNIME portal', dark: 1 },
];
const solutions = `<div class="o-hero"><div class="o-w o-sub"><div class="o-head"><h1>Run the whole business from one set of books</h1><p class="o-lead">Sales, purchases, staff, stock, bank and tax share the same records in OMNIME. Key in a sale once and every report knows about it.</p><div class="o-acts"><a class="o-btn" href="contact.html?want=demo">Request a demo</a><a class="o-btn o-line" href="${DEMO}">Try the live demo</a></div></div></div></div>
<div class="o-jump" role="navigation" aria-label="On this page"><div class="o-w">${SOL.map(s => `<a href="#${s.id}">${s.nav}</a>`).join('')}</div></div>
${webOffer(1)}
${SOL.map(feat).join('\n')}
<div class="o-band"><div class="o-w"><div class="o-head"><h2>Also in OMNIME</h2></div><div class="o-three">${[['Appointments and online booking', 'Customers book online, staff see their day, and members and packages are tracked.'], ['Delivery portal', 'Drivers and customers follow a delivery order from their phone.'], ['Reminders', 'Company tax, contributions, SST-02, licences and other dates you add yourself.'], ['Fixed assets', 'Asset list and yearly depreciation, carried into the reports.'], ['Loans and director’s accounts', 'Track what was borrowed, repaid and still owed.'], ['PDF, email and WhatsApp', 'Send an invoice, receipt or statement from the record itself.']].map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div></div></div>
${closing('See it with your own kind of business')}`;

/* ---------- accounting firms ---------- */
const firms = `<div class="o-hero"><div class="o-w o-two-h"><div><h1>All your clients in one firm portal</h1><p class="o-lead">For accounting firms and freelance accountants. Open any client’s books, see every deadline, and give each staff member the right access.</p><div class="o-acts"><a class="o-btn" href="contact.html?plan=firm">Ask for a quote</a><a class="o-btn o-line" href="${FIRMDEMO}">See the firm demo</a></div></div>${shot('fcal', 'The firm deadlines calendar with overdue and coming deadlines for all clients', 1)}</div></div>
<div class="o-jump" role="navigation" aria-label="On this page"><div class="o-w"><a href="#clients">Clients and staff</a><a href="#deadlines">Deadlines</a><a href="#group">Group report</a><a href="#white-label">White-label</a><a href="#packages">Packages</a></div></div>
${feat({ id: 'clients', icon: 'firm', h: 'Every client one click away', lead: 'Add a client company, open its books, and come back to the list. No separate log-ins to remember.', l: ['Client list, with up to 8 log-ins for each client’s own people: 3 accountants and 5 clerks', 'Owner, accountant and clerk roles for your staff', 'Every client company gets the Diamond feature set', 'Bill linking between your clients'], k: 'firm', alt: 'The firm portal with a list of client companies and staff roles' })}
${feat({ id: 'deadlines', icon: 'chart', h: 'One calendar for every client’s deadlines', lead: 'Overdue work is at the top. The rest of the month is laid out by day.', l: ['EPF, SOCSO, EIS and PCB payments', 'SST-02, consolidated e-Invoice, CP204, Form&nbsp;C and Form&nbsp;E', 'Licence and other renewal dates you add', 'Filter by client or by kind of deadline'], k: 'fmonth', alt: 'The month view of the deadlines calendar for all clients', flip: 1 })}
${feat({ id: 'group', icon: 'multi', h: 'Combine a group of companies in one report', lead: 'Tick the companies that belong together. Sales and purchases between them are taken out, so nothing is counted twice.', l: ['Group profit and loss with a column for each company', 'Inter-company amounts taken out', 'Tax estimation, Form E and EA for your clients', 'Audit pack for each client'], k: 'consol', alt: 'A group report combining two sample companies' })}
<div class="o-navy o-band o-feat" id="white-label"><div class="o-w" style="display:block"><div class="o-head"><h2>Your firm’s name on the portal</h2><p class="o-lead">With white-label, your clients see your name and logo in the portal and on the PDFs they send out.</p></div>
<div class="o-duo"><figure><div class="o-shot"><img src="img/invoice-whitelabel.jpg" alt="A sample invoice PDF with the accounting firm’s own footer" loading="lazy"></div><figcaption style="color:#c6d5f5">A client’s invoice with your firm’s footer</figcaption></figure><div style="display:grid;gap:28px">${checks(['Your name and logo in the portal', 'Your name in the footer of clients’ PDFs', 'The same software and updates as every OMNIME customer', 'An add-on to the firm package<span data-promo-until="2027-02-28">, free for 151 companies and above until 28 Feb 2027, 5 firms only</span>'])}<div class="o-foot-img"><img src="img/footer-whitelabel.png" alt="Close-up of the white-label footer on a PDF" loading="lazy"></div></div></div></div></div>
<div class="o-band" id="packages"><div class="o-w"><div class="o-head"><h2>Priced by the number of clients</h2><p class="o-lead">The more client companies you look after, the lower the price for each. Pay for a year in advance for a further discount.</p></div>
<div class="o-three"><div><h3>Included</h3><p>The firm portal, staff roles, the deadlines calendar, and the Diamond feature set for every client.</p></div><div><h3>Your own company</h3><p>Your firm’s own books are on Supreme VIP, the highest level we have.</p></div><div><h3>For freelancers too</h3><p>Start with a few clients and add more as you grow.</p></div></div>
<div class="o-acts" style="margin-top:36px"><a class="o-btn" href="contact.html?plan=firm">Ask for a quote</a><a class="o-btn o-line" href="${wa("Hi OMNIME, we are an accounting firm and would like to know more about the firm portal.")}" target="_blank" rel="noopener">WhatsApp us</a></div></div></div>`;

/* ---------- pricing ---------- */
const cell = v => v === 1 ? `${tick}<span class="o-sr">Included</span>` : v === 0 ? '<span class="o-no" aria-hidden="true">–</span><span class="o-sr">Not included</span>' : v;
const pricing = `<div class="o-hero"><div class="o-w o-sub"><div class="o-head"><h1>Clear prices, from RM 39 a month</h1><p class="o-lead">Five plans for one company. Pay monthly, or pay for a year in advance and get 20% off the software.</p></div></div></div>
<div class="o-tint o-band" id="plans" style="padding-top:clamp(40px,5vw,64px)"><div class="o-w">${webOffer()}<div style="margin-bottom:28px">${seg}</div>${plans}<div class="o-under"><p class="o-small">Prices in Malaysian ringgit. The yearly discount is for the software; the Platinum review and the Diamond bookkeeping fee are charged in full.</p>${more('#compare', 'Compare every plan')}</div></div></div>
<div class="o-band" id="compare" style="scroll-margin-top:40px"><div class="o-w"><div class="o-head"><h2>What each plan includes</h2></div>
<div class="o-scroll" tabindex="0" role="region" aria-label="Plan comparison"><table><colgroup><col style="width:30%"><col span="5" style="width:14%"></colgroup><thead><tr><th scope="col">Feature</th>${PLANS.map(p => `<th scope="col">${p.n}<small>${p.from ? 'from ' : ''}${p.m} / month</small></th>`).join('')}</tr></thead><tbody>${CMP.map(r => r.length === 1 ? `<tr class="o-grp"><th colspan="6" scope="colgroup">${r[0]}</th></tr>` : `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(v => `<td>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></div>
<div class="o-band" style="padding-top:0"><div class="o-w"><div class="o-head"><h2>How to subscribe</h2></div><ol class="o-steps o-light">${STEPS.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ol></div></div>
<div class="o-navy o-band"><div class="o-w o-under" style="margin-top:0"><div class="o-head" style="margin:0"><h2>Accounting firm or freelancer?</h2><p class="o-lead">Firm packages are priced by how many client companies you look after.</p></div><div class="o-acts"><a class="o-btn" href="contact.html?plan=firm">Ask for a quote</a><a class="o-btn o-line" href="accounting-firms.html">About the firm portal</a></div></div></div>
<div class="o-band"><div class="o-w o-qa"><div class="o-head"><h2>About plans and billing</h2>${more('faq.html', 'All questions')}</div><div>${qa(FAQ.plans[1].concat([FAQ.start[1][2]]))}</div></div></div>`;

/* ---------- faq ---------- */
const faq = `<div class="o-hero"><div class="o-w o-sub"><div class="o-head"><h1>Frequently asked questions</h1><p class="o-lead">Short answers about OMNIME, e-Invoice, payroll, plans and your data.</p></div></div></div>
<div class="o-band"><div class="o-w o-qa"><div class="o-head"><h2 style="font-size:26px">Not here?</h2><p class="o-lead" style="font-size:17px">Ask us on WhatsApp.</p><div class="o-acts"><a class="o-btn" href="${WA}" target="_blank" rel="noopener">WhatsApp 010-356 8678</a></div></div>
<div>${Object.values(FAQ).map(([h, l]) => `<div class="o-qgrp"><h2>${h}</h2>${qa(l)}</div>`).join('')}</div></div></div>
${closing()}`;

/* ---------- security ---------- */
const security = `<div class="o-hero"><div class="o-w o-sub"><div class="o-head"><h1>Security and compliance</h1><p class="o-lead">What OMNIME does to keep company records private, accurate and ready for the authorities, in plain words.</p></div></div></div>
<div class="o-band"><div class="o-w"><div class="o-head"><h2>Keeping records private</h2></div><div class="o-three">${[
  ['Each company is kept apart', 'The rule is in the database itself: every request is checked, and a user can open only the companies they were given.'],
  ['Encrypted', 'Your browser talks to OMNIME over HTTPS, and records are encrypted where they are stored.'],
  ['The right access for each person', 'Accountant, clerk and view-only access for company users. Owner, accountant and clerk for accounting firm staff.'],
  ['Private links for staff', 'Leave, claim and clock-in links open one person’s page only, never the company’s books.'],
  ['A log-in for each person', 'Everyone signs in with their own email, so the audit trail always shows who did what.'],
  ['Yours to take away', 'Download all your records at any time, as spreadsheet files and as one full copy. We suggest keeping your own copy every month.'],
].map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div></div></div>
<div class="o-navy o-band"><div class="o-w"><div class="o-head"><h2>Records you can rely on</h2></div><div class="o-three">${[
  ['Audit trail', 'Who added, changed or deleted a record, and when. Your accountant can open it at any time.'],
  ['Period lock', 'Once a month or a year is finished, lock it. Its records can no longer be changed.'],
  ['e-Invoices stay as sent', 'After an invoice is submitted to LHDN it is locked, so your books and LHDN’s copy stay the same.'],
].map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div></div></div>
${feat({ id: 'rules', h: 'Made for Malaysian requirements', lead: 'OMNIME prepares the figures, files and reminders. You, or your accountant, check and submit them.', l: ['<b>LHDN MyInvois</b>: single, consolidated and self-billed e-Invoices', '<b>EPF, SOCSO, EIS and PCB</b>: monthly lists made from your payroll', '<b>SST-02</b>: figures from your own invoices, with the due date', '<b>CP204 and Form C</b>: a company tax calendar with reminders', '<b>Audit</b>: ledgers, reports and supporting documents in one audit pack'], k: 'statfiles', alt: 'The EPF, SOCSO and PCB files page with the monthly EPF list' })}
<div class="o-tint o-band"><div class="o-w o-under" style="margin-top:0"><div class="o-head" style="margin:0"><h2>Have a security question?</h2><p class="o-lead">Ask before you subscribe. We will tell you what OMNIME does, and what it does not do yet.</p></div><a class="o-btn" href="contact.html?want=question">Ask us</a></div></div>`;

/* ---------- contact ---------- */
const contact = `<div class="o-hero"><div class="o-w o-sub"><div class="o-head"><h1>Request a demo, or subscribe</h1><p class="o-lead">Tell us a little about your company. The form writes the message and you send it from your own WhatsApp or email.</p></div></div></div>
<div class="o-tint o-band"><div class="o-w o-ask"><form class="o-form" id="askf" novalidate>
<label class="o-full" for="askwant">I would like to<select id="askwant" name="want"><option value="demo">See a demonstration</option><option value="subscribe">Subscribe to a plan</option><option value="quote">Get a quote for my accounting firm</option><option value="question">Ask a question</option></select></label>
<label for="askname">Your name<input id="askname" name="name" autocomplete="name" required></label>
<label for="askco">Company<input id="askco" name="company" autocomplete="organization" required></label>
<label for="askplan">Plan<select id="askplan" name="plan"><option value="">Not sure yet</option>${PLANS.map(p => `<option value="${p.id}">${p.n}</option>`).join('')}<option value="firm">Accounting firm package</option></select></label>
<label for="askpay">Payment<select id="askpay" name="pay"><option value="monthly">Pay monthly</option><option value="yearly">Pay yearly</option></select></label>
<label class="o-full" for="asknote">Anything we should know? (optional)<textarea id="asknote" name="note" placeholder="Number of staff, e-Invoice, stock, the system you use now"></textarea></label>
<p class="o-full o-err" id="askerr" role="alert"></p>
<div class="o-full o-acts"><button class="o-btn" type="submit">Send by WhatsApp</button><button class="o-btn o-line" type="button" id="askmail">Send by email</button></div>
<p class="o-full o-small">This page does not store what you type. Nothing is sent until you press send in WhatsApp or your email.</p></form>
<ul class="o-ways"><li><b>WhatsApp</b><a href="${WA}" target="_blank" rel="noopener">010-356 8678</a></li><li><b>Email</b><a href="mailto:admin@omnime.com.my">admin@omnime.com.my</a></li><li><b>Look around first</b><a href="${DEMO}">Open the live demo</a></li><li><b>Already a customer</b><a href="${LOGIN}">Log in</a></li><li><b>Company</b>OMNIME TECH SDN BHD</li></ul></div></div>
<div class="o-band"><div class="o-w"><div class="o-head"><h2>What happens next</h2></div><ol class="o-steps o-light">${STEPS.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ol></div></div>`;

/* ---------- pages ---------- */
const strip = s => s.replace(/<[^>]+>/g, ''), org = { '@type': 'Organization', '@id': URL0 + '#org', name: 'OMNIME', legalName: 'OMNIME TECH SDN BHD', url: URL0, logo: URL0 + 'icon-512.png', email: 'admin@omnime.com.my', telephone: '+60103568678', areaServed: 'MY' };
const app = { '@type': 'SoftwareApplication', name: 'OMNIME', applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser', url: URL0, publisher: { '@id': URL0 + '#org' }, description: 'Accounting, LHDN e-Invoice, payroll, HR, inventory and bank reconciliation for Malaysian companies and accounting firms.', offers: PLANS.map(p => ({ '@type': 'Offer', name: p.n, price: p.m.replace(/[^\d.]/g, ''), priceCurrency: 'MYR', url: URL0 + 'pricing.html' })) };
const faqLd = { '@type': 'FAQPage', mainEntity: Object.values(FAQ).flatMap(g => g[1]).map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) };
const crumb = (f, n) => ({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'OMNIME', item: URL0 }, { '@type': 'ListItem', position: 2, name: n, item: URL0 + f }] });
const ld = a => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': a }).replace(/</g, '\\u003c')}</script>`;
const HOME = { t: 'OMNIME: accounting, e-Invoice, payroll and HR for Malaysian businesses', d: 'One platform for accounting, LHDN e-Invoice, payroll, HR, inventory and bank reconciliation, for Malaysian companies and accounting firms. Plans from RM 39 a month.' };
const social = (f, t, d) => `<link rel="canonical" href="${URL0}${f}"><meta property="og:type" content="website"><meta property="og:site_name" content="OMNIME"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${URL0}${f}"><meta property="og:image" content="${URL0}img/site/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">`;
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">`;
const FONT = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&amp;display=swap">';
const page = (f, t, d, body, data) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${PV ? '' : CSP + '<meta name="referrer" content="strict-origin-when-cross-origin">'}
<title>${esc(t)}</title>${PV ? `\n<meta name="claude:search" content="Private preview of the redesigned OMNIME company website: home, business solutions, accounting firms, pricing with plan comparison, security, questions and a demo request form. Navy, white and electric blue.">` : ''}
<meta name="description" content="${esc(d)}"><meta name="theme-color" content="#071330">
${PV ? '' : social(f, t, d)}
<link rel="icon" type="image/png" href="gl-icon.png?v=2"><link rel="apple-touch-icon" href="apple-touch-icon.png">
${FONT}
<link rel="stylesheet" href="site.css?v=${V}">
${PV ? '' : ld(data)}
</head><body class="om">
${f ? `${header(f)}
<div role="main" id="o-main">
${body}
</div>
${footer()}` : body}
<script src="site.js?v=${V}"></script>
</body></html>
`;
const PAGES = [
  ['solutions.html', 'Business solutions: accounting, e-Invoice, payroll, HR and stock | OMNIME', 'See what OMNIME does for a Malaysian business: invoicing, LHDN e-Invoice, payroll, leave and claims, inventory, bank reconciliation and live financial reports.', solutions, 'Business solutions'],
  ['accounting-firms.html', 'Accounting firm portal: clients, deadlines and white-label | OMNIME', 'One portal for accounting firms and freelance accountants in Malaysia: all client companies, a shared deadlines calendar, staff roles, group reports and white-label.', firms, 'Accounting firms'],
  ['pricing.html', 'Pricing and plan comparison | OMNIME', 'OMNIME plans from RM 39 a month. Compare Bronze, Silver, Gold, Platinum and Diamond, with 20% off the software when you pay for a year.', pricing, 'Pricing'],
  ['security.html', 'Security and compliance | OMNIME', 'How OMNIME keeps company records private, accurate and ready for LHDN, EPF, SOCSO and SST: access control, audit trail, period lock and data download.', security, 'Security and compliance'],
  ['faq.html', 'Frequently asked questions | OMNIME', 'Answers about OMNIME: getting started, LHDN e-Invoice, payroll, plans and billing, data security and packages for accounting firms.', faq, 'FAQ'],
  ['contact.html', 'Request a demo or subscribe | OMNIME', 'Ask for a demonstration of OMNIME, subscribe to a plan, or get a quote for your accounting firm, by WhatsApp or email.', contact, 'Contact'],
];
const out = PV || ROOT, write = (f, s) => { if (PV) s = s.replace(/href="\.\/"/g, 'href="index.html"').replace(/\.(png|css|js)\?v=\w+/g, '.$1').replace(/href="(https:\/\/omnime\.com\.my\/[^"]*)"/g, 'href="$1" target="_blank" rel="noopener"'); fs.writeFileSync(path.join(out, f), s); console.log(f, Math.round(s.length / 1024) + ' KB'); };
fs.mkdirSync(out, { recursive: true });
for (const [f, t, d, body, n] of PAGES) write(f, page(f, t, d, body, [org, crumb(f, n), ...(f === 'faq.html' ? [faqLd] : f === 'pricing.html' ? [app] : [])]));
if (PV) {
  write('index.html', page('', 'OMNIME website preview', HOME.d, home, []));
  for (const f of ['site.css', 'site.js', 'gl-icon.png', 'apple-touch-icon.png']) fs.copyFileSync(path.join(ROOT, f), path.join(out, f));
  fs.cpSync(path.join(ROOT, 'img/site'), path.join(out, 'img/site'), { recursive: true });
  for (const f of ['invoice-whitelabel.jpg', 'footer-whitelabel.png']) fs.copyFileSync(path.join(ROOT, 'img', f), path.join(out, 'img', f));
} else {
  const idx = path.join(ROOT, 'index.html'); let s = fs.readFileSync(idx, 'utf8');
  const put = (a, b, txt) => { const i = s.indexOf(a), j = s.indexOf(b); if (i < 0 || j < i) throw new Error('mark not found in index.html: ' + a); s = s.slice(0, i + a.length) + '\n' + txt + '\n' + s.slice(j); };
  put('<!--sitehead:start-->', '<!--sitehead:end-->', `<title>${esc(HOME.t)}</title>\n<meta name="description" content="${esc(HOME.d)}">\n${social('', HOME.t, HOME.d)}\n${ld([org, app])}\n<link rel="stylesheet" href="site.css?v=${V}">`);
  put('<!--site:start-->', '<!--site:end-->', `<div id="site" class="om" hidden>\n${home}\n</div>\n<script>if(window.OMPUB)document.getElementById('site').hidden=false</script>\n<script src="site.js?v=${V}"></script>`);
  fs.writeFileSync(idx, s); console.log('index.html updated');
  const day = new Date().toISOString().slice(0, 10);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...PAGES.map(p => p[0]), 'demo.html'].map(f => `<url><loc>${URL0}${f}</loc><lastmod>${day}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${URL0}sitemap.xml\n`);
}
