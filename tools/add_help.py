"""A "How to use this page" button on every page: short steps for keying in data on that page.
   python3 tools/add_help.py index.html out.html [--preview]"""
import sys, json
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)

NEW = 'Press the purple <b>+ New</b> button at the top right.'
H = {
 'dashboard': ('Your company at a glance for the dates at the top.', [
   'Choose the company and the From / To dates at the top of the screen.',
   'The boxes show sales, costs, profit, what customers owe you and what you owe suppliers.',
   '<b>Needs attention</b> lists things to do (overdue invoices, renewals, missing details). Tap a line to go straight to it.',
   'Press <b>PDF summary</b> to keep or send a one-page summary.']),
 'quotes': ('Quotations you send before the customer confirms.', [
   NEW + ' (<b>+ New quotation</b>).',
   'Choose or type the customer, then key in each item: description, quantity, unit and unit price.',
   'Press <b>Save</b>. Use PDF / WhatsApp / Email to send it.',
   'When the customer agrees, press <b>Make invoice</b> — the invoice is filled in for you.']),
 'sales': ('Issue invoices to customers and record their payments.', [
   NEW + ' to issue a new invoice.',
   'Choose the customer (new ones are added automatically), the date and credit terms.',
   'Key in each line: description, quantity, unit price, and SST if you charge it. The total updates as you type.',
   'Press <b>Save</b>. Send it with <b>Email</b> or WhatsApp, or download the PDF.',
   'When the customer pays, press <b>Receive</b> on that invoice, key in the date, amount and how they paid.']),
 'dos': ('Temporary delivery orders: goods sent out before the invoice.', [
   NEW + ' (<b>+ New temporary order</b>).',
   'Choose the customer, delivery address and contact, then the items and quantities (prices are optional).',
   'Press <b>Save</b>. Print or send the DO with the goods.',
   'The <b>Delivery</b> column shows the delivery date, driver and status from the delivery portal.',
   'When you bill the customer, press <b>Make invoice</b> — the DO is marked Invoiced.']),
 'cnotes': ('Reduce an invoice: goods returned, discount or a billing error.', [
   NEW + ' (<b>+ New credit note</b>), or press <b>Credit note</b> next to the invoice in Sales Invoices.',
   'Choose the invoice, the reason and the items or amount being credited (before SST).',
   'Choose how it is settled (reduce what the customer owes, or refund), then <b>Save</b>.']),
 'dnotes': ('Add to an invoice when the customer was under-billed or extra work was done.', [
   NEW + ' (<b>+ New debit note</b>), or press <b>Debit note</b> next to the invoice in Sales Invoices.',
   'Choose the invoice and key in the extra items or amount.',
   'Press <b>Save</b>. It adds to sales, SST and what the customer owes.']),
 'comm': ('Sales commission for your salespeople.', [
   'Choose the month with the dates at the top.',
   'Press <b>Set</b> to key in each salesperson’s commission rate.',
   'Tick the invoices that are paid out and press <b>Mark selected as paid</b>.']),
 'customers': ('Your customer list: contact, credit terms and e-Invoice details.', [
   NEW + ' to add a customer.',
   'Key in the name, phone, email, address and credit terms (days).',
   'For e-Invoice, open <b>More details</b> and fill in the TIN, ID type / number and SST no.',
   'Press <b>Save</b>. Customers are also added automatically when you issue an invoice.']),
 'suppliers': ('Your supplier list.', [
   NEW + ' to add a supplier.',
   'Key in the name, phone, email, address and credit terms.',
   'Under <b>More details</b>, key in their bank and account no. for the supplier payment list.',
   'Press <b>Save</b>.']),
 'pos': ('Purchase orders you send to suppliers.', [
   NEW + ' (<b>+ New purchase order</b>).',
   'Choose the supplier, the expected date and the items with quantity and price.',
   'Press <b>Save</b> and send the PDF to the supplier.',
   'When goods arrive press <b>Received</b>; when the bill comes press <b>Make bill</b>.']),
 'purchase': ('Record supplier bills (purchase invoices) and pay them.', [
   NEW + ' to key in a new supplier bill.',
   'Choose the supplier, the bill date, the supplier’s invoice no. and credit terms.',
   'Key in each line: description, category, quantity and unit price. Attach the photo or PDF of the bill.',
   'Press <b>Save</b>.',
   'When you pay, press <b>Pay</b> on the bill and key in the date, amount and how you paid.']),
 'expenses': ('Everyday costs that are not supplier bills: rent, utilities, fuel, bank charges.', [
   NEW + ' to add an expense.',
   'Key in the invoice / bill date and the payment date, choose the category and who you paid.',
   'Key in the amount and how you paid (bank transfer, cash, card).',
   'Attach the receipt photo or PDF, then press <b>Save</b>.',
   'Paid in cash? It also shows in Petty Cash.']),
 'petty': ('Your cash book: cash in hand, cash expenses and top-ups.', [
   'To record something paid in cash, press <b>+ Cash expense</b>. Choose the category, key in the amount and attach the receipt, then <b>Save</b>.',
   'When you take money from the bank to the cash box, press <b>+ Top up / return</b>, choose <b>Top up from bank</b> and key in the amount.',
   'Returning unused cash to the bank? Use <b>+ Top up / return</b> and choose <b>Return to bank</b>.',
   'The list shows every cash in and out with the running balance. Count the cash box — it should equal the closing balance.']),
 'fa': ('Things the company owns and uses for years: machines, lorries, computers.', [
   NEW + ' (<b>+ Add asset</b>).',
   'Key in the name, category, date bought and cost. A useful life is suggested for the category.',
   'Choose how it was paid (bank, cash, a supplier bill, an expense, or owned before your start date).',
   'Press <b>Save</b>. Depreciation goes into the profit & loss every month automatically.',
   'Sold or scrapped it? Open the asset and fill in the disposal date and amount received.']),
 'recurring': ('Entries that repeat: rent, subscriptions, monthly invoices.', [
   NEW + ' to set one up.',
   'Give it a name, choose what it creates and how often, and the next date.',
   'Press <b>Save</b>. When one is due it shows here — press <b>Create now</b> (or <b>Create all due</b>).']),
 'loans': ('Money directors or others lent the company, and repayments.', [
   NEW + ' to add an entry.',
   'Key in the lender and choose the type: <b>Borrowed (money in)</b> or <b>Repayment (money out)</b>.',
   'Key in the amount and how it was received or paid, then <b>Save</b>.',
   'Press <b>Statement PDF</b> for a statement per lender.']),
 'staff': ('Your staff records for payroll, leave and letters.', [
   'Press <b>+ Staff</b>.',
   'Key in the name, NRIC, join date, position, basic salary and bank account.',
   'Choose the statutory type (Local / Foreign) so EPF, SOCSO, EIS and PCB are worked out correctly.',
   'Press <b>Save</b>. Fill in the confirmation date so annual leave starts counting.']),
 'payroll': ('Monthly salaries with EPF, SOCSO, EIS and PCB worked out for you.', [
   'Choose the month and press <b>Generate payroll for all staff</b>.',
   'Open any staff line to add overtime, allowances, deductions or unpaid leave, then <b>Save</b>.',
   'Send payslips with <b>WhatsApp</b> or <b>Email</b>.',
   'When you pay, press <b>Pay salaries</b> (or <b>Mark paid</b> per staff). <b>Salary payment list (CSV)</b> gives a file for your bank.']),
 'bonus': ('Work out bonuses and add them to payroll.', [
   'Choose the payroll month and the bonus rule.',
   'Check or change each person’s amount.',
   'Press <b>Add to … payroll</b> — the bonus is added to that month’s payroll.']),
 'statfiles': ('Files and reports for EPF, SOCSO / EIS and PCB.', [
   'Choose the month with the dates at the top.',
   'Download the <b>PDF</b> to check, or the <b>CSV</b> file to upload to the EPF, PERKESO or e-CP39 portal.',
   'After paying, record it from Payroll → statutory payment so the payable clears.']),
 'leave': ('Staff leave applications and balances.', [
   'Press <b>+ Apply leave</b> to key in leave for a staff member: type, from and to dates, reason.',
   'Or press <b>+ Leave link</b> to give staff their own link to apply from their phone.',
   'Press <b>Approve</b> on pending applications. Balances update automatically.']),
 'claims': ('Staff expense claims (mileage, meals, parking).', [
   NEW + ' to key in a claim: staff, date, type and amount, with the receipt.',
   'Press <b>Approve</b>. Approved claims are paid with the next payroll.']),
 'attend': ('Daily attendance and overtime.', [
   'Press <b>+ Add day</b> and key in the staff, date, time in and time out — or press <b>Paste thumbprint attendance</b> to paste from your machine.',
   'Overtime is worked out with the OT rules on this page (normal day, rest day, public holiday).',
   'Press <b>Put OT pay into … payroll</b> to add it to that month’s payroll.']),
 'letters': ('Appointment, confirmation and probation letters.', [
   'Choose the staff member.',
   'Check the details and press <b>Save details</b>.',
   'Press the letter you need to download it as a PDF.']),
 'appt': ('Appointments and bookings.', [
   'Press <b>+ Book appointment</b>: choose the customer, service, staff, date and time, then <b>Save</b>.',
   'Use <b>Confirm</b> and <b>WhatsApp</b> to remind the customer.',
   'After the visit press <b>Complete &amp; invoice</b> — the invoice is made for you. Key in the products used if you track stock.',
   'Use <b>No-show</b> or <b>Cancel</b> when needed. <b>Copy link</b> gives customers your online booking page.']),
 'bkdays': ('Which days and hours customers can book online.', [
   'Move through the months with <b>‹ Prev</b> / <b>Next ›</b>.',
   'Tap a day to close it or change its hours.',
   'Press <b>Save</b>.']),
 'members': ('Members and packages.', [
   'Press <b>+ New member</b>: name, phone, package, start and end date, amount paid.',
   'Press <b>Save</b>. Use <b>Renew</b> when they renew, and <b>WhatsApp reminder</b> before it ends.']),
 'usage': ('Products used in appointments (e.g. hair colour).', [
   'Products are keyed in on each appointment under <b>Products used</b>.',
   'This page shows how much of each product was used. Set a recipe per service so it fills in for you, then <b>Save recipes</b>.',
   'Add the products first in <b>Stock Items</b>.']),
 'stock': ('Your stock items and what is on hand.', [
   'Press <b>+ New item</b>: code, description, unit, opening quantity, minimum level and cost.',
   'Press <b>+ In</b> when goods arrive and <b>− Out</b> when they leave (sales invoices take stock out automatically).',
   'Press <b>History</b> to see every movement of an item.']),
 'stockmv': ('Every stock in and out.', [
   'Press <b>+ Stock in</b> or <b>− Stock out</b> for a manual movement: item, date, quantity and reason.',
   'Use <b>Count adjustment</b> after a stock count to correct the quantity.']),
 'fab': ('Fabrication: build finished goods from components.', [
   'Press <b>+ New recipe</b>, name the finished item and <b>+ Add component</b> for each part used.',
   'Press <b>Build</b>, key in how many — components go out of stock and the finished item comes in.']),
 'projects': ('Projects, sheet orders, drawings and cutting plans.', [
   'Press <b>+ New project</b>: customer, site and dates.',
   'Open the project to add <b>+ Sheet order</b> or <b>+ Drawing</b>.',
   'Press <b>Cutting plan</b> to see how to cut the sheets with the least waste.']),
 'pl': ('Profit & loss for the dates at the top.', [
   'Choose the From / To dates.',
   'Sales minus cost of sales and expenses gives the profit. Tap a line to see what is in it.',
   'Press <b>PDF</b> to download.']),
 'bs': ('What the company owns and owes on the To date.', [
   'Choose the To date at the top.',
   'It should say <b>Balanced ✓</b>. If not, check Opening Balance.',
   'Press <b>PDF</b> to download.']),
 'cf': ('Where the cash came from and went, for the dates at the top.', [
   'Choose the From / To dates.',
   'It starts from profit and adjusts for money owed, assets and loans.',
   'The last line should say <b>Agrees with the balance sheet ✓</b>.']),
 'budget': ('Budget vs actual for the year.', [
   'Key in the budget for each line (yearly or per month).',
   'Actual figures fill in from your books as you go.',
   'Press <b>Save budget</b>.']),
 'custpl': ('Profit per customer.', [
   'Choose the dates at the top.',
   'Sales, cost and profit per customer are worked out from invoices and costs linked to them.']),
 'ar': ('Who owes you, and how long it is overdue.', [
   'Each customer’s balance is split by days overdue.',
   'Tap a customer, then <b>WhatsApp</b> / <b>Email</b> a reminder or download the statement <b>PDF</b>.']),
 'ap': ('What you owe suppliers, and when it is due.', [
   'Each supplier’s balance is split by days overdue.',
   '<b>Supplier payment list (CSV)</b> gives a file of bills due to pay through your bank.',
   'Got a supplier’s statement? Press <b>Match their statement</b>.']),
 'cstmt': ('Statement of account for one customer.', [
   'Choose the customer and the dates.',
   'Download the PDF or send it by WhatsApp / Email.']),
 'sstmt': ('Statement of account for one supplier.', [
   'Choose the supplier and the dates.',
   'Download the PDF.']),
 'smatch': ('Check a supplier’s statement against your books.', [
   'Upload the supplier’s statement or paste its rows, then press <b>Use pasted rows</b>.',
   'Lines missing from your books show <b>Add bill</b> or <b>Record payment</b> — press to add them.',
   'Download the result as CSV if you need it.']),
 'bank': ('Tick your bank statement against your books.', [
   'Download the bank statement as CSV from internet banking and upload it here.',
   'Lines already in the books show ✓. Others show <b>Record payment</b> (customer or supplier) or <b>Add as expense</b>.',
   'If the company has more than one bank account, choose which account the statement is for first.']),
 'banks': ('The company’s bank accounts and transfers between them.', [
   'Key in each account: a name (e.g. Maybank Current), the bank, account no. and its opening balance. Press <b>+ Add account</b> for more, then <b>Save accounts</b>.',
   'The first account is the main one. With two or more, payments and receipts ask which account.',
   'Moved money between your own accounts? Press <b>+ New transfer</b>, choose From and To, key in the amount and <b>Save</b>.']),
 'auditpack': ('Everything your auditor or tax agent asks for, in one download.', [
   'Choose the financial year.',
   'Fix anything listed as missing.',
   'Press <b>Generate audit pack (PDF + Excel)</b>.']),
 'einvck': ('Check invoices are ready for e-Invoice (MyInvois).', [
   'Choose the dates at the top.',
   'Invoices with missing customer details (TIN, ID, address) are listed — open them and fill in.',
   'Download <b>List for MyInvois (CSV)</b> when ready.']),
 'sst': ('SST collected and the SST-02 return.', [
   'Choose the 2-month taxable period.',
   'Check the SST-02 figures, then download the details (CSV).',
   'After filing and paying on MySST, press <b>Mark as filed and paid</b>.']),
 'dates': ('Licences, renewals and deadlines to remember.', [
   'Press <b>+ Add date</b>: what it is, the due date and how many days before to remind you.',
   'Reminders show on the Dashboard. Press <b>Done</b> after you renew.']),
 'guides': ('Step-by-step guides for registrations (SSM, LHDN, EPF, SOCSO…).', [
   'Open the guide you need and follow the steps.',
   'Press <b>Copy link</b> to send a guide to someone.']),
 'opening': ('Balances on the day you start using the portal.', [
   'Set the start date.',
   'Key in cash in hand, cash at bank, stock, assets, and what is owed to and by the company on that date.',
   'Key in unpaid customer invoices and supplier bills from before the start date.',
   'Save. The Balance Sheet should then say <b>Balanced ✓</b>.']),
 'setup': ('Company details, logo, lists and staff settings.', [
   'Fill in the company name, registration no., address, TIN and SST no., then <b>Save company details</b>.',
   'Upload your logo for invoices and payslips.',
   'Edit the lists (salespeople, delivery by, categories) and press <b>Save lists</b>.']),
 'admin': ('Admin only: clients, log-ins and plans.', [
   'Add a company and the people who can sign in to it, with their role (Accountant, Clerk, Viewer).',
   'Switch features on or off per company and manage trials and payments.']),
}
GEN = ('', ['Choose the company and the dates at the top of the screen.', 'Use the buttons at the top right of the page to add or download.', 'Tap any line to open it.'])
js = 'const HELP=' + json.dumps({k: [v[0], v[1]] for k, v in H.items()}, ensure_ascii=False) + ';'

rep("const head=(title,btns,search=true)=>`<div class=\"hd\"><h1>${title}</h1>",
    "const head=(title,btns,search=true)=>`<div class=\"hd\"><h1>${title}${helpBtn()}</h1>")
code = js + r"""
function helpBtn(){return HELP[view]?`<button type="button" class="btn s hlpb" data-a="help" title="How to use this page" aria-label="How to use this page">? How to use</button>`:''}
function helpBox(){const h=HELP[view];if(!h)return;F={t:'help'};
 $('#mf').innerHTML=`<h3>How to use: ${esc(vName(view)||'this page')}</h3>${h[0]?`<p class="mute" style="margin-top:-4px">${h[0]}</p>`:''}<ol class="hlps">${h[1].map(x=>`<li>${x}</li>`).join('')}</ol><p class="note">Still stuck? Chat with us on WhatsApp.</p><div class="mb"><button type="button" class="btn p" data-a="close">Got it</button></div>`;$('#modal').hidden=false}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a="help"]');if(b){e.preventDefault();helpBox()}});
"""
rep("const NAVG=[", code.strip() + "\nconst NAVG=[")
s = s.replace("</style>", ".hlpb{margin-left:10px;vertical-align:middle;font-size:13px;font-weight:600;min-height:28px;padding:2px 10px;border-radius:999px}\n.hlps{padding-left:22px;margin:8px 0}.hlps li{margin:8px 0;line-height:1.5}\n@media print{.hlpb{display:none}}\n</style>", 1)
if preview:
    s = s.replace('<header class="top" id="top" hidden>', '<div style="background:#7C3AED;color:#fff;text-align:center;padding:6px;font:600 13px Geist,system-ui">PREVIEW — bank accounts + “How to use” buttons (not live yet)</div>\n<header class="top" id="top" hidden>', 1)
    s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '', 1)
open(dst, 'w', encoding='utf-8').write(s)
print('written', dst, len(H), 'pages')
