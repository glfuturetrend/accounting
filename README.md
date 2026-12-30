# GL Accounting

A web app for running a Malaysian company's books: sales and purchase invoices, expenses, director loans, payroll (EPF, SOCSO, EIS, PCB), leave, claims, reports, tax estimates and e-Invoice export. It runs in the browser with no build step. The data is kept in Supabase.

## Files

| File | What it is |
|---|---|
| `index.html` | The app |
| `book.html` | Public online booking page |
| `leave.html` | Staff leave page, opened from each staff member's personal link |
| `config.js` | Supabase project URL and public key |
| `calc.js` | Payroll and tax calculations: EPF/SOCSO/EIS tables, PCB/MTD, tax rates by year, document numbers, period lock |
| `einvoice.js` | e-Invoice (LHDN MyInvois) export |
| `supabase/functions/myinvois/` | Server function that submits e-Invoices to LHDN (see e-Invoice below) |
| `stmtmatch.js`, `stmtpdf.js` | Supplier Statement Match: matching the lines with our bills, and reading the supplier's PDF, scan or photo |
| `sql/` | Database setup, run in Supabase (see below) |
| `tests/` | Automatic checks for `calc.js`, `einvoice.js` and the MyInvois function |
| `pdfcjk.js`, `fonts/` | Chinese in every PDF: the font is fetched only when a PDF has Chinese in it. `tools/pdf_fonts.py` makes the font files (Noto Sans SC, `fonts/OFL.txt`) |
| `supabase.js`, `jspdf*.js`, `pdf-lib.min.js`, `qrcode.js` | Library files |

## Database setup

Run these in Supabase → **SQL Editor**, in this order. Each one is safe to run again. Each one runs as a single step, so if it fails nothing changes.

1. **`sql/01-security.sql`** sets who can see and change what. Admins see everything, editors change their own companies, viewers only read, and suspended or signed-out users see nothing. It replaces any older rules on these tables, so first save the current ones with the query at the top of the file.
2. **`sql/02-upgrade.sql`** adds:
   - unique invoice, voucher and loan numbers
   - the period lock
   - change history
   - an index for faster loading

   If some numbers are already used twice, it stops and lists them. Renumber those in the app and run it again.

3. **`sql/03-activity-report.sql`** (optional) lets the scheduled 8am / 1pm / 5pm reminder read when each company last updated. The report shows only company names and times. The last line shows a report key. Save it in the Claude environment **accounting** under Network secrets, for host `lkapftrwbwextflfysyv.supabase.co`, header `X-Report-Key`.
4. **`sql/04-staff-leave.sql`** turns on the staff leave link (see Staff leave link below).

Also check in Supabase → Authentication → Email that **Confirm email** is on.

## Finding your way

- **Find a page**: type in the box at the top of the menu (e.g. "leave", "invoice"); Enter opens the first match, Esc clears it.
- **Forms**: Save and Cancel stay at the bottom of every form while you scroll. Fields most people don't need (job costing, e-Invoice IDs, Drive links, customer codes, staff leave overrides…) sit under **More details**, which opens by itself when one of them is filled in.
- The browser tab shows the page and company you are on.
- **Forms start with what you type**: the customer (or supplier) comes first and the cursor starts there; an automatic number ("blank = auto") sits just before the items. If a required field is empty, Save outlines it in red and puts the cursor in it.
- **Gross profit** on the dashboard says how many invoices in the period have no cost linked, so a 100% margin is not mistaken for real profit.
- **Columns**: long lists (e.g. Sales Invoices) have a **Columns** button next to PDF list. Tick or untick columns to show or hide them; the choice is remembered on that device per page, and **Reset** brings back the default. Sales Invoices starts with Salesperson, Cost and Commission hidden. PDF list prints the columns you see.
- **Row buttons**: the main actions (e.g. Receive, PDF, Edit) stay on the row; the rest and Delete are under **⋯**.
- **On a phone**, long rows show the key details only; tap **More details** to see the rest.
- **Payroll** shows months as "Jan 2026", and columns that are all zero in the period (Allow., OT, Bonus, Unpaid ded., Claims) start hidden; tick them under **Columns** to show them. The long notes under Payroll and Leave sit under **How payroll / leave is worked out**.
- **Back button**: with a form open, Back closes the form and stays on the page (if you typed something, it asks first).

## Opening balances

When a company starts using the system, open the **Opening Balance** page (menu) and enter:
- the start date
- the **opening trial balance** in DR / CR columns, like the opening balance screen of other accounting software: share capital, retained earnings, reserves, fixed assets and accumulated depreciation, goodwill and investments, stock, other debtors, deposits, cash at bank and in hand, other creditors and accruals, SST, EPF/SOCSO/EIS/PCB and tax payable, hire purchase and bank loans
- what customers still owed you and what you still owed suppliers, one line per invoice (these fill the Trade debtors / Trade creditors lines)

Leave **Retained earnings brought forward** blank and it becomes the balancing figure; type it in and the page shows whether DR and CR agree. A difference also shows under Needs attention and on the balance sheet as "Opening balance difference". Money owed to directors goes in Director Loans as "Opening balance owed". Fixed assets, stock and the other accounts are carried on the balance sheet at their opening amounts (the app does not post depreciation). Opening balances are not counted in profit & loss, tax or commission. Enter them before setting a lock date.

## e-Invoice (LHDN MyInvois)

On a sales invoice, press **e-Invoice**. The app checks the details LHDN needs, then:

- **Submit to LHDN** sends it straight to MyInvois. The UUID, status and QR code are saved on the invoice, and the PDF carries the LHDN QR code once it is *Valid*.
- **Check status** asks LHDN again (validation usually takes a few seconds).
- **Cancel e-Invoice** (with a reason) is offered for 72 hours after validation, as LHDN allows.
- **Download JSON** still gives the file for an outside e-Invoice provider.

The sales list has an **e-Invoice** column (Not sent / Submitted / Valid / Rejected / Invalid / Cancelled), and rejected ones show under **Needs attention** with LHDN's reason. LHDN dates the e-Invoice at the moment of submission, so submit within 72 hours of the sale. View-only users can see the status but not submit.

### One-time setup

1. **MyInvois keys.** In the MyInvois portal, GL Future Trend registers an ERP system and gets a *Client ID* and *Client Secret*. Start with the sandbox portal (preprod) to test.
2. **Each client company** adds GL Future Trend as its **intermediary** in its own MyInvois portal (by GL Future Trend's TIN), allowing it to submit, view and cancel documents. The function then submits *on behalf of* each company's TIN (from Company Setup).
3. **Deploy the function.** Supabase → Edge Functions → *Deploy a new function* → *Via editor*. Name it `myinvois`, paste the whole of `supabase/functions/myinvois/index.ts`, and deploy.
4. **Add the secrets.** Supabase → Edge Functions → *Secrets*:
   - No setting is needed for the site: LHDN gives separate keys for its real site and its test site, so the function tries the real site first, then the test site, and uses the one that accepts the keys. Optional: `MYINVOIS_ENV` = `production` means only ever the real site.
   - `MYINVOIS_CLIENT_ID` and `MYINVOIS_CLIENT_SECRET`
   - Optional: a company with its own ERP keys instead of using the intermediary: `MYINVOIS_ID_<TIN>` and `MYINVOIS_SECRET_<TIN>` (TIN in capitals, letters and digits only).
   - Spaces or line breaks pasted together with a value are ignored.
5. Re-run `sql/02-upgrade.sql`, so LHDN results can be saved on invoices in a locked month.

The e-Invoice box shows **Real site** or **Test site**. Results from the test site are saved as *Test: Valid*, *Test: Rejected* and so on: they do not lock the invoice, print no LHDN QR code, are not counted as real e-Invoices, and the same invoice can still be sent for real.

The keys stay in Supabase; they are never in the website or the browser. The function only acts for people who can edit that company, and checks that the invoice number and the supplier TIN match the company.

Documents are sent as UBL 2.1 JSON, version 1.0 (no digital signature), which MyInvois accepts at the time of writing. If LHDN makes signed documents (version 1.1) compulsory, each company will need a digital certificate.

## Leave policy (per company)

On **Staff leave**, the **Leave policy** box at the top sets each company's own annual leave rules:
- **Scale A and Scale B** annual leave days for under 2, 2 to 5 and over 5 years' service, and medical leave days. Staff use Scale A unless their staff record says B. A number typed for one staff member in the balances table still wins.
- **When annual leave starts**: earned monthly from the confirmation date (default), earned monthly from the join date, or the full year from 1 January (the year of joining pro-rated; FACADE's rule).
- **Carry forward**: the most days taken into the next year (default 5, 0 = none).
- **Saturday** in leave day counts: not counted, half a day or a full day.

Nothing goes below the Employment Act minimum (annual 8 / 12 / 16, medical 14 / 18 / 22). The staff leave link uses the same policy once **`sql/19-leave-policy.sql`** has been run; until then it uses the defaults.

## Claim policy (per company)

On **Staff claims**, the **Claim policy** box at the top lists the company's claim types. Each type can have a limit: none, per claim, per night (enter the nights on the claim), per staff per month or per staff per year (approved claims of the same staff and type count towards it). Add your own types (e.g. Petrol) or remove ones you don't use; claims already keyed in keep their type. A claim over its limit shows **over** in the list and the form, and asks before it is approved. Until a company saves its policy the usual 12 types apply with no limits (FACADE: accommodation RM 150 per night).

A claim can be in a **foreign currency**: choose the currency and key in the amount on the receipt. The Bank Negara rate of the receipt date is filled in (Edge Function `fxrate`) and the RM amount is worked out; if the card was charged another RM amount, type that. The claim keeps `fc`, `fa` and `fr`; `amt` is always RM and is what the books, limits, payroll and payments use. The claim links (`claim.html`) have the same boxes; run `sql/42-claim-currency.sql` for them.

## Unpaid leave and payroll

Approved **unpaid leave** flows into payroll automatically:

- **Generate payroll** fills each payslip's unpaid days from approved unpaid leave in that month. Leave that runs across two months is split by its days in each month.
- If unpaid leave is approved, changed (dates or type) or deleted **after** the payslip was made, the payslip's unpaid days, deduction (basic ÷ 26 per day), EPF/SOCSO/EIS and Auto PCB update by themselves, as long as the salary is not yet marked paid and the month is not locked.
- If the salary was **already paid**, the payslip is left as it is and Needs attention says so, so you can deduct it in the next payroll.

## Staff leave link

Each staff member can have a personal link to check their own leave balance, apply for leave and withdraw a pending application, without logging in.

- In **Leave**, press **+ Leave link** under the staff member's name, then **Copy link** or **WhatsApp** to send it to them.
- Applications arrive in the Leave page as **Pending** (marked "via Staff link"), always listed at the top whatever the date period. Approve or reject them as usual; the staff member sees the result on their page.
- **Approval reminders, all companies:** admins (and editors, for their own companies) see a **Leave waiting for approval** list on the Dashboard covering every company, a count on **Leave** in the menu, a pop-up when they log in and when a new application arrives (checked every 2 minutes, with a phone/computer notification if turned on in Company Activity), and a **Leave to approve** column in Company Activity. **Open** jumps to that company's Leave page. The 8am / 1pm / 5pm reminder lists them too (re-run `sql/03-activity-report.sql`).
- The page shows only that one person's name, leave balance and leave applications: no salary, IC or other staff. Day counts skip Sundays and the public holidays listed in Payroll settings, the same as in the app.
- If a link is shared by mistake, press **Make a new link**. The old link stops working at once.
- Run `sql/04-staff-leave.sql` once to turn this on. Only admins and editors can make links.


**MC / hospital documents.** For Medical and Hospitalisation leave the staff page shows **Take photo** (opens the phone camera) and **Upload photo / PDF**. The file is sent with the application, or later with **Add MC** while it is still pending. In Staff leave, press **📎 View MC** to open it. Staff can only add a file to their own pending application; they cannot open, replace or delete any file. Needs `sql/09-leave-docs.sql`.
## Important Dates

Each company has an **Important Dates** tab (licence and permit renewals, insurance, tenancy, SSM annual return, tax deadlines and so on). Clients see it in their own login too; view-only users can see the dates but not change them.

- A date shows under **Needs attention** on the dashboard from its reminder window (default 30 days before). It is red when 7 days or less remain or it is overdue, and yellow before that.
- **Done** marks a one-off date as handled. A repeating date (monthly, every 2/3/6 months, yearly) moves to its next due date.
- The admin reminder at 8am, 1pm and 5pm also lists overdue and upcoming dates for every company. Re-run `sql/03-activity-report.sql` to turn this on, and `sql/02-upgrade.sql` so important dates are never blocked by the lock date.

## Letterhead, watermark and "generated by"

Each company can upload its own logo (Company Setup → Company details → Upload company logo). The logo also shows at the top of the company's online booking page (needs `sql/07-booking-logo.sql` run once). Customer log-ins can do this too, including view-only ones: the logo is the only thing a view-only log-in can change (needs `sql/05-client-logo.sql` run once). Every PDF for that company (invoices, statements, payslips, reports, letters) then prints the logo beside the company details. Without a logo, PDFs use a simple text letterhead from the company details.

Every page also carries the GL FUTURE TREND logo as a faint watermark in the centre (left off for companies where GL branding is turned off), and the footer shows which email generated the PDF and when.

## Staff letters & checklist

Menu → Letters & Checklist. Each staff member has a checklist: contract stamping and CP22 (both due 30 days after joining, with dashboard and scheduled reminders), EPF and PERKESO registration, and CP22A / CP21 when someone leaves. Besides the appointment and confirmation letters there are warning, show-cause, resignation acceptance and termination letters.

Pick a staff member Pick a staff member, check the details (most are filled from the staff record), then print the Appointment Letter or the Confirmation Letter. Address, salary after confirmation and similar details are saved with the staff record; working hours, notice periods and the signatory are remembered for the company. Annual and medical leave in the letters come from the staff member's leave settings. Have the wording checked before use.

Every printed letter is also saved in the system (stored with the receipt files) and listed under **Saved letters** on the same page, with who printed it and when. Download it again any time, and upload the signed copy once the staff member has signed. View-only log-ins can print letters but not store them.

**Contract stamping reminder.** Employment contracts must be stamped at LHDN (MyTax e-Duti Setem) within 30 days. For each staff member who joined in the last 90 days, the dashboard reminds you until the stamped date is filled in (orange, red in the last 7 days and when late). Upload the stamping certificate (PDF/JPG/PNG) on the New Staff Letters page, which also marks it stamped, or mark it there or in the staff record ("Employment contract stamped on"). Staff who joined more than 90 days ago are not flagged.


The **Appointment Letter** follows the Employment Act 1955 (as amended in 2022) and common Malaysian practice: position, department and duties, start date and documents to bring, probation (with written extension or confirmation), salary, allowances, pay date and lawful deductions, discretionary bonus and yearly review, working hours (45-hour week, overtime rates for wages up to RM4,000, flexible working requests), rest day, leave (annual, sick, hospitalisation, public holidays, maternity 98 days, paternity 7 days), statutory contributions, benefits, medical fitness, conduct and sexual-harassment policy, confidentiality and personal-data consent (PDPA 2010), conflict of interest, company property and work produced, termination and notice (with the section 12 statutory notice), retirement at 60, stamping and governing law, plus an acceptance block. The **Confirmation Letter** states the confirmed position, salary (and any increase), leave and benefits from confirmation, notice period and yearly appraisal. A **Probation Extension Letter** gives the new end date, the reasons and what must improve. Each letter gets a reference number (e.g. HR/APP/2026/001). Have letters checked before signing.
## Uploaded documents are never lost

Receipts, letters, signed copies, stamping documents and every PDF statement uploaded (bank and supplier) are kept in private storage (only logged-in users of that company can open them). Deleting a record, replacing its document, or removing a saved letter from the list keeps the file in storage. Customer log-ins cannot delete files at all (`sql/06-file-safety.sql`); only an admin can, from Supabase → Storage. Nobody can overwrite a file.

## Supplier and bank statements

**Supplier Statement Match** reads the PDF the supplier sent (also a scan or a clear photo, read on the user's own device) and matches every line with our bills and payments. Every line is checked against the running balance printed on the statement; a line that does not add up is marked and can be corrected on the page. **Bank Statement Match** reads the bank's PDF or CSV.

Every PDF, scan or photo uploaded on these two pages is kept at once under **Saved statements** (record type `stm`, file in the private `receipts` storage), with the supplier or bank account, period, balance, who uploaded it and when. The same file is kept once. **Match again** opens it later, with any corrected lines. CSV files and pasted rows are not kept. The limit is 8 MB a file. View-only log-ins can open saved statements but not add them; Clerk log-ins do not see them.

## Demo accounts

A demo login sees every screen an admin sees (tax, Form E/EA, company activity, lock dates, opening balances) but starts with no data. It can create its own sample companies and only ever sees those. It never sees real companies, customer log-ins or other demo accounts.

To add one: Company Setup → Companies & customer log-ins → Demo accounts → enter the email → Add. The person registers with that email first. An email that already has real company access cannot be made a demo account.

Needs SQL steps 1, 2 and 3 re-run (in that order) after this update. Demo companies are left out of the company activity report.

## EPF / SOCSO / PCB Files
**EPF / SOCSO / PCB Files** (after Payroll) turns one month's payroll into contribution lists: EPF (KWSP Borang A), SOCSO + EIS with LINDUNG 24 Jam (PERKESO), PCB / MTD with CP38 (LHDN CP39) and, when the levy is on, HRD Corp. Each has a PDF to check and keep and a file: a CSV for KWSP i-Akaun, a text file for PERKESO ASSIST (278 characters a person, the version from October 2026) and a text file for LHDN e-PCB Plus (header 57, 136 a person). The layouts come from the agencies' published formats but were not tried on the portals, so compare the portal's total the first time. Missing IC, tax, EPF or SOCSO numbers are flagged. The page shows the due date (15th of the next month).

**Named pay items** (`GLCalc.PAY_ITEMS` in `calc.js`): a payslip keeps extra pay in `adds` and deductions in `deds`. Each type has its own treatment for EPF, SOCSO + EIS, PCB and the HRD levy, its place on Form EA and, for travel (RM 6,000) and child care (RM 3,000), a yearly tax-free limit; the part above it is taxed. The treatment is saved on the payslip, so changing the list never changes old payslips. Payslips without `iv` keep the earlier PCB rules (`statutory`'s `o.old`) even when they are opened and saved again. The same rows on the staff record (Extra pay and deductions every month) are copied to every new payslip. `iv: 1` marks payslips made since then: only those use the corrected rules for foreign workers (2% EPF on the actual wage, SOCSO Invalidity Scheme and LINDUNG 24 Jam), permanent residents aged 60+, and no EIS under 18.

**Names and numbers for the files**: the staff record has the name as on the IC / passport in English letters (`icname`, used in the EPF, PERKESO and LHDN files when the name is in Chinese), the PERKESO number of a foreign worker (`perkno`) and the country (`natl`); casual workers have the last two and a tax number on the pay form.

**Joining or leaving in the month**: the salary and the fixed monthly allowances are paid by calendar days (Employment Act, section 18A), kept on the payslip as `pro`. Staff who have not joined yet, or have left, get no payslip.

**Check the month** (Payroll page): all payslips of the month in one table with boxes for overtime, bonus, unpaid days and any one item, the change against last month, and warnings (no bank account, no IC or tax number, PCB that should be worked out again, below the minimum wage, deductions above half of the pay, approved claims or unpaid leave not on the payslip). A claim approved after the payslip was made has an **Add to this payslip** button. **All payslips (one PDF)** joins the month's payslips.

**Depreciation of the first year** (`fixedassets.js`): by month from the month an asset is put in use, or a full year whatever month it was bought (`fy1` on the asset; `dep0` = the first day of that financial year). An asset that is in the opening balance must be **Owned before the start date**, with the start date on the Opening Balance page; the form asks before it saves a bank or cash purchase that may already be in the opening balance.

**Public holidays by state** (`holidays.js`): from 2027 each company's public holidays come from its state (State in Company Setup or Payroll settings, else the state in its address). Payroll settings shows them as a tick list: untick a day the company does not give, add its own days below. Used for leave days and public-holiday OT; the saved list (`ph`) is what the staff leave link reads. Source: the Prime Minister's Department schedule (HKA 2027) plus replacement days under the Holidays Act 1951 s.3. To add a year, add its list to `YEARS`; until then the dashboard reminds from November.

**Payroll settings** (top of the Payroll page) hold the employer tax (E), EPF and SOCSO numbers, the company working hours used in staff letters, and the public holidays used for OT and leave. Company Setup keeps only the company's own details.

## Bonus
**Bonus** (Staff & Payroll) works out each staff's bonus and adds it to the payroll of any month the company chooses (December, January, February or another). Choose months of basic salary or a fixed amount, pro-rate staff who joined or left during the year, and include or leave out staff on probation; any amount can be changed. The bonus is saved on that month's payroll record (a record with the normal salary is created if there is none yet). EPF is charged on salary + bonus (the employer's 13% / 12% rate follows the salary without the bonus); SOCSO and EIS are not charged on a bonus. PCB on the bonus uses LHDN's additional-remuneration method (`pcbBonus` in calc.js). The bonus shows on the payslip, the payroll list, Profit & Loss, the EPF and PCB Files, and Form EA (1(b)). Staff whose salary for that month is already marked paid are skipped.

## Recurring Entries
Press **Repeat** next to an expense or a sales invoice to repeat it every month, every 3 or 6 months, or every year, with an optional stop date. **Recurring Entries** lists them. When a date comes, the dashboard shows a reminder; press **Create now** (or **Create all due**) and the entries are made with new numbers. Missed dates are caught up. Nothing is created without pressing the button. Repeated sales invoices start unpaid. The day of the month is kept: the 31st becomes the last day in shorter months.

Other income (salary, rent received) is never made ahead, because the money may not have come in yet: on each date there is a reminder, then **Key in** opens a filled-in form.

## Other income
**Other Income** (Sales) records money that does not come from sales. Type `oin` in the `recs` table; only admins and accountants see it (clerks and branch log-ins do not).
- **Employment income** (enterprise and partnership only): the owner's gross salary, with the PCB and the EPF, SOCSO and EIS taken off. **Rental income**, **Bank rebate / cashback** and **Other income** are for every company.
- **Received into** the company's bank or cash, or the **owner's own account**. Money kept outside the company, and what was taken off a salary, shows as *Owner's drawings* on the Balance Sheet, so the bank balance stays right.
- Profit & Loss lists it after *Profit before other income*. Accounts: 530 other income, 533 bank rebate, 534 rental, 535 employment, 130 owner's drawings.
- **Tax Estimation** of an enterprise or partnership counts salary and rent as the owner's own income, takes a business loss off it, and takes off the PCB already paid. In a partnership, *Whose income?* decides which partner is taxed on it (blank = shared).

## Personal tax reliefs
**Tax Estimation** of an enterprise or partnership has the list of personal reliefs, each with its own box and legal limit: family, medical, education and lifestyle, EPF and insurance, home, donations and zakat. What counts, the total and the tax are worked out while typing.
- The list and the limits of each year of assessment (2024 to 2027) are in `calc.js` (`reliefList`), with the shared limits (`RELIEF_CAPS`). `reliefs()` works out what counts and `personalTax()` the tax. **When LHDN changes a limit, change it there** and add a line in `tests/calc.test.js`. Sources: LHDN's relief lists for 2024 to 2026; Budget 2027, passed by Parliament in December 2026.
- One record (`txr`) for each person and year. Partners each have their own; a partner is found by name. The names come from *Whose income?* on Other Income of the whole year, then from the saved lists, then from last year (only when this year has no name that last year did not have, so a corrected spelling never makes two partners). While there is no name, the position counts. When it is not clear whose list it is (a corrected name, a partner who left, two lists of one person), the page asks instead of guessing.
- The earlier single total (`tx_rel`) is still used for a year until its list is saved.
- What was typed and not saved stays on the page (*Not saved yet*) while the window is open. If somebody else saves the same list meanwhile, both changes are put together and shown before saving.
- `sql/40-tax-reliefs.sql`: only log-ins that can open the page can read these records (admin, demo owner, a firm's owner or accountant), also in the change history. After running `sql/13` again, run `sql/18`, `sql/34`, `sql/37`, `sql/39` and `sql/40`; after running `sql/18` again, run `sql/34`, `sql/37`, `sql/39` and `sql/40`, in this order.
- **2027 rates**: `TAX_TABLES` (persons and companies, SME 14% / 16% / 24%) and the PCB tables (relief of RM 12,000 and the new rates, for salaries from January 2027) are in `calc.js`.

## Bank rebate on a payment
Expenses, the Pay boxes for supplier bills and statutory payments have **Bank rebate / cashback received** and the date it came in. The payment stays at the full amount; the rebate is money in, under Other income. It is stored on the payment (`rb`, `rbd`) and goes when the payment is deleted. One payment for several bills has one rebate. `sql/39-bank-rebate.sql` locks it with the payment in a closed month. The rebate of a payment made after the lock date can still be added or corrected, also on a bill of a closed month; for a payment inside the closed month, key the rebate in on Other Income. The same file hides the reminders of the owner's salary and rent from log-ins limited to one branch.

**Bank Statement Match** uses each entry in the books for one bank line only, puts an unpaid invoice or bill named in the bank text first, and also knows a payment the bank took less its rebate.

## Expense categories
The category lists are the expense accounts of the Chart of Accounts, with the same numbers, names and order. Records keep the original category key, so renaming an account changes old records and reports too.

## Invoice sent to customer
Sales Invoices has a **Sent to customer** column with two ticks, **Email** and **WhatsApp**. Press one after sending the invoice; it saves today's date (press again to untick). The dates can also be changed in the invoice form. A note above the list counts invoices in the period not yet sent.

## Quotations
**Quotations** (before Sales Invoices) makes a quotation with a "valid until" date (default 30 days) and a status: Draft, Sent, Accepted, Rejected or Invoiced. **Make invoice** opens a new sales invoice with the same customer, items and SST. When that invoice is saved, the quotation is marked Invoiced with the invoice number. Quotations do not affect the accounts.

## Credit notes
**Credit Notes** (after Sales Invoices) reduces an invoice: a discount, returned goods, a cancelled service or a billing error. Press **Credit note** next to an invoice to fill it in from that invoice, then change the items or amounts being credited.
- **Reduce what the customer owes**: the invoice balance goes down. It cannot go below zero.
- **Refund paid to the customer**: for an invoice that is already paid. A "Refund CN-…" line is added to the invoice payments. Deleting the credit note removes that line again.

A credit note lowers sales in Profit & Loss (by category), sales, receivables and SST in the Balance Sheet, and the customer's aging and statement. An invoice that has credit notes cannot be deleted until its credit notes are deleted.

## Payment reminders

Customer Aging → **Remind** next to a customer prepares a polite message listing their open invoices (with days overdue). Edit it, then send by WhatsApp or email, or copy it.

## Company Activity (admin)

**Company Activity** in the menu shows when each company last added or changed a transaction. At 8am, 1pm and 5pm (Monday to Saturday) admins get a reminder listing companies with nothing new. At 8am that means nothing since the start of the previous working day; at 1pm and 5pm, nothing since midnight. The reminder shows in the app if it's open, and on your phone through the Claude scheduled task. Switch reminders off for a company that doesn't trade daily.

## Updating rates

Government rates live in `calc.js`. When one changes:
1. Add the new rates alongside the old ones (tax tables are kept by year of assessment, so earlier years still use their own rates).
2. Add a test in `tests/calc.test.js` with an example from the official table or calculator.
3. Run `npm test` (Node 18 or newer, nothing to install).

## Notes

- **PCB** is worked out with LHDN's computerised formula for normal monthly pay. A bonus and other pay that is not monthly use the additional-remuneration method. Zakat, an earlier employer's figures (TP3), other reliefs (TP1), children in higher education and disability come from the staff record. It is still an estimate, so check it against LHDN's e-PCB calculator, or switch a payslip to Manual.
- **Payroll rules from the December 2026 payroll**: overtime counts for SOCSO and EIS (not EPF). Staff aged 60+ (date of birth in the staff record) get no employee EPF, 4% employer EPF, SOCSO employment injury only, and no EIS. Earlier payslips are calculated as before.
- **Leave** is never below the Employment Act minimums: annual 8/12/16 and medical 14/18/22 days (under 2, 2–5, 5+ years), hospitalisation 60 days including medical days, maternity 98 days, paternity 7 days. Medical leave applies from the first day of work.
- **e-Invoice**: the app produces the MyInvois JSON (UBL 2.1, version 1.0, unsigned) and checks the required details. It doesn't submit to LHDN, which needs MyInvois API credentials, usually through an e-Invoice service provider. Once LHDN validates an invoice, paste its UUID and long ID into the invoice, and the PDF will carry the QR code.
- **Offline**: changes made without internet are kept in that browser and sent when it reconnects. Anything that can't be saved then is listed in Company Setup. A bill paid in parts is several records that must add up, so it can only be saved or changed with the internet on.

## Menu and dashboard

The left menu is grouped (Appointments, Sales, Purchases & Expenses, Staff & Payroll, Stock, Reports, Company); tap a group name to open or close it, and the app remembers your choice. Admins see the **🔒 Admin Only** group at the top. On a phone the menu sits behind a **☰ Menu** button. The dashboard has big quick buttons (new invoice, quotation, expense, supplier bill, leave, claim) for users who can enter records.

## Company Activity: "Nothing to update today"

On a day a company has no transactions, tap **✓ Nothing to update today** on Company Activity (Undo is there too). That company is then treated as up to date: it drops out of today's reminders on the page and in the 8am / 1pm / 5pm scheduled reminders (after running `sql/11-nothing-to-update.sql` once).

## Annual leave carried forward (per year)

Up to 2026 each staff member's single "carried forward" number is used, as before. From 2027 the days carried into a year are worked out automatically: the unused annual leave of the year before, 0 to 5 days. To change it, type a number in **Carried fwd** on the Leave page for that year. Run `sql/12-leave-carry-forward.sql` once so the staff leave link shows the same number.

## Log-in roles: Accountant, Clerk, Viewer

Set per log-in in Admin → Clients & Log-ins → Manage (dropdown next to each email, or when adding a log-in).

| Role | Can do |
|---|---|
| **Accountant** | Everything included in the company's membership tier |
| **Clerk** | Key in quotations, temporary orders (where switched on), sales invoices (and receive payment), purchase invoices, suppliers, petty cash (top-ups and cash expenses), customers, appointments and members. Sees Customer Aging and Customer Statement, and a **Documents to update** list on the Dashboard. Cannot see payroll, staff, the Expenses page, loans or other reports; cannot delete records or send e-Invoices |
| **Viewer** | Look only |

Run `sql/13-clerk-role.sql` once in Supabase so the database enforces the Clerk limits (until then a Clerk log-in can only view). Then run `sql/18-clerk-and-team.sql` so a Clerk can also save temporary orders, purchase invoices, suppliers and petty cash.

If adding or changing a log-in to **Clerk** says *violates check constraint "company_access_role_check"*, the database still allows only the older roles: run `sql/20-access-roles.sql` once (it allows Accountant, Clerk and Viewer and leaves existing log-ins as they are).

### Several people at the same time

A company can have several Accountants and Clerks working at once. Changes appear on everyone's screen within a second. If two people change the **same** record, the second save is stopped with "Not saved — someone else changed this" (and an open form shows a warning as soon as the other change arrives); pressing Save again replaces their version on purpose. Buttons such as Receive payment reload the latest version and ask you to do it again, so a payment keyed by someone else is never wiped out. Document numbers are unique per company: if two people take the next number at the same moment, the second one automatically gets the following number (quotations, credit/debit notes and temporary orders need `sql/18-clerk-and-team.sql`).

## Transactions per Year (admin)

**Admin only → Transactions per Year** counts what each client keyed in during a chosen year: sales invoices, credit notes, purchase invoices, expenses (by invoice date), payslips (by payroll month), staff claims, director loans and EPF/SOCSO/tax payments. Opening balances are not counted. It shows the total, the monthly average and the package, with appointments in a separate column. Choose any of the last 6 years, and use **Download CSV** for Excel. Useful for checking each client fits their package. No database change is needed.

## Referrals (Refer & Earn)

Each client company has a fixed referral code made from its name (e.g. `NOVARA-7K3F`). Clients see it under **Company → Refer & Earn**, plus a small card on the dashboard. They share a WhatsApp link to GL that already has their code in the message, so the first message tells you who referred the business.

Admins record each referred business under **Admin only → Referrals**, with the status New lead / Signed up / Reward given / Not proceeding and the reward (default: 1 free month). **Find client** turns a code back into the client's name. Clients see their own referrals and rewards, but cannot change them. Clerks and demo accounts don't see the page. Needs `sql/17-referrals.sql`.

## Customers cancel their own booking

On the online booking page, customers tap **Need to cancel a booking?**, then enter their booking number and the phone number they booked with. They see the booking, and they can cancel it if it is still early enough. The shop chooses how early in Company Setup → Online booking → **Customers can cancel online**: no, until the appointment starts, or 2/6/12/24/48 hours before. The default is 2 hours. Too late, or turned off? The page offers a WhatsApp message to the shop instead. A cancelled booking shows "Cancelled · by customer" in Appointments, and the dashboard shows a reminder for the next day. Needs `sql/16-booking-cancel.sql`.

## Expense dates

Each expense has an **Invoice / bill date** and a **Payment date**. Profit and loss counts the expense on the invoice date, and cash or bank goes down on the payment date. If a bill is received but not paid yet at the balance sheet date, it shows under liabilities as *Expenses owed*. If it is paid before the invoice date (for example a deposit), it shows under assets as *Expenses paid in advance*. The Expenses list, its period filter, the order and the voucher number (PV-yy) all follow the invoice date. Older expenses with only one date use it for both.

## New staff details link

Each company can have one private link (`newstaff.html#k=…`) for new staff to fill in their own details: name, IC/passport, date of birth, address, bank account, EPF and income tax numbers, marital status, children and whether the spouse works. Create it in **Company Setup → New staff details link**, then copy it or send it by WhatsApp. **Make a new link** stops the old one working.

Each form arrives under the same card (and as a dashboard reminder). **Add as staff** creates the staff record with those details and opens it so you can add position, salary and dates. The page can only send details in; it cannot read any company data. Accountants and admins see the forms; clerks and viewers do not. Needs `sql/15-new-staff-link.sql`. A sample of the form: `newstaff.html?preview`.

## Registration Guides


## Client Passwords (TOP P&C, admins only)

Admin only → Client Passwords. Set a master passphrase the first time (at least 12 characters). Each entry (company, what it is for, user ID, password, link, notes) is encrypted in the browser with AES-GCM before it is saved to the `gl_vault` table, which only admins can read. The passphrase is never stored: **if it is lost, the entries cannot be recovered.** Locks after 5 minutes idle. Run `sql/14-vault.sql` once in Supabase first.

## Suspended (paused) customers

Admin → Clients & Log-ins → **Suspend / reactivate**. A paused customer can still sign in and look at all their records, but every add, change, download and send button is greyed out. A friendly "Your account is paused" message (English / 中文 / BM) with a **Chat with us on WhatsApp** button sits on top of every page. Run `sql/10-suspend-view-only.sql` once in Supabase so the database lets paused customers *read* (changes stay blocked).

In **Manage** for a company, each log-in has an Editor / Viewer dropdown to change its role straight away.

## Membership tiers (Bronze / Silver / Gold / Platinum / Diamond)

Each company has a tier, set by the admin in **Company Setup → Companies & customer log-ins → Membership**.

| Tier | What it is | Users |
|---|---|---|
| 🥉 Bronze | Software Starter: invoices, expenses, reports | 2 (1 accountant, 1 clerk) |
| 🥈 Silver | Software Business: + payroll, EPF/SOCSO/PCB Files, leave link, claims, staff letters, e-Invoice | 3 (1 accountant, 2 clerks) |
| 🥇 Gold | Full software: + general ledger, fixed assets, audit pack, multi-bank, projects, delivery portal | 4 (2 accountants, 2 clerks) |
| 💠 Platinum | Gold + our accountant reviews the books every 3 months, tax and profit advice | 5 (2 accountants, 3 clerks) |
| 💎 Diamond | Gold + full bookkeeping by our team; also every client company of an accounting firm | 8 (3 accountants, 5 clerks) |

Prices and what each plan includes follow the public website (`tools/site_build.js`, `PLANS` and `CMP`): change both together. In the portal one list decides what is locked: `PLAN_NEED` in `index.html` (the delivery portal has the same rule in `delivery.html`), and `tests/plans.test.js` checks it against the website table.

| Opens from | Pages and functions |
|---|---|
| Every plan | Everything not listed below, including quotations to invoices, delivery orders, purchases, expenses, profit & loss, balance sheet, cash flow, aging, chart of accounts, stock and appointments |
| Silver | e-Invoice (single, consolidated, self-billed), SST, bank statement match, payroll, bonus, EPF / SOCSO / PCB files, leave, claims, attendance, staff letters |
| Gold | General ledger, trial balance, journal entries, fixed assets, audit pack, projects & cutting, fabrication, a second bank account, delivery portal |

Users: a viewer takes a clerk's place. The admin is asked before going over the limit; an accounting firm cannot go over it for a client company, and its own staff are not counted.

Locks are for the client's own log-in; the admin opens everything and sees a "Silver+" or "Gold+" mark in the menu. A company that already has more bank accounts than its plan keeps them but cannot add another.

Each tier has its own colour theme (top bar, buttons, badge), a dashboard greeting, and a welcome pop-up the first time a client opens the company each day. Clients see a lock on pages above their plan (Bronze and Silver) with an "Ask us to upgrade on WhatsApp" button; records are never deleted. Companies with no tier ("Not set") get every page and the normal orange look. The admin and demo accounts see every page, the selected company's theme, and no pop-up.

## Database used

Admin → **Transactions per Year** shows the database used by each company (`sql/30-db-usage.sql`) and by each accounting firm (`sql/32-firm-usage.sql`). The firm figure is also in the **Database** column of the Accounting Firms page: the firm's own company and all its clients as one total. Client names are not shown, because firm clients are private to the firm.

## Stock add-on (draft)

Turned on per company by the admin in **Company Setup → Membership → Stock: Off / Basic / Construction**. Off for every company until switched on.

**Basic**
- **Stock Items**: brand, description, size, UOM, quantity (opening quantity + movements), optional photo, reorder level and unit cost.
- **Stock Movements**: + In / − Out / count adjustment, with date, reference and notes. Every change is listed.

**Construction** (everything in Basic, plus)
- **Fabrication**: a recipe says which items make one finished product (A + B + C + D → 1 unit). **Build** takes the components out of stock and adds the finished product.
- **Projects & Cutting**: per project, record the panel sheets ordered (e.g. 100 × ACP 1250 × 3560 mm, optionally taken out of stock). For each drawing, the panel sizes are read automatically from a **DXF** file (closed rectangles), pasted as a list, or typed. A PDF or photo can be attached. The fold/return on each side and the saw cut are added. The system then:
  - works out a guillotine cutting plan, using earlier offcuts first, then new sheets;
  - shows sheets ordered / used / left and the usable offcut balance across the whole project;
  - shows a cutting plan picture for each drawing, with the two sizes along the top and left edge of every piece, and **Download PDF** for the workshop (summary, cut list, every sheet to scale, identical sheets grouped, space to sign);
  - follows each drawing under **Job progress**: 1 drawing → 2 cutting plan → 3 work (**Start work** / **Work done**) → 4 delivery order → 5 invoice, with the next step as a button;
  - **Make DO**: tick the items going out in this batch and change the quantity if only some go. Customer, site address and contact (kept on the project) are filled in, and the next DO shows only what is left. One DO can cover several drawings. **Make invoice** then bills it: one invoice can cover several DOs of the same customer (the other batches of the same drawing are ticked already; the same item at the same price becomes one line). With delivery orders switched off, the same list makes the invoice;
  - warns on the dashboard when sheets are running low or short, so you remind the customer to place a new order before the next drawing.

How the job link is stored (no database change): a DO or invoice made from a project keeps `pj` (project id) and `dws` (drawing ids), and each line keeps `dk` = drawing id | mark | width | length, so part deliveries are counted even if the description is changed. An invoice for several DOs keeps their numbers in `tdos` (`tdo` = the first). A DO without such lines (typed as one lump line) counts for the whole drawing. Cancelled DOs and invoices do not count. Work dates are `wks` / `wke` on the drawing. Deleting or cancelling an invoice opens its DO again; undoing the cancellation marks it Invoiced again.

## Long lists and phones

- **Long lists** draw 50 rows at a time, with *Show 50 more* and *Show all* at the bottom. Totals, search, *PDF list* and CSV always use every row. New lists get this by using `tbl()`; a hand-written table uses `pgCut(rows)`.
- **Phones**: the company, *Sign out* and the dates take two lines at the top, and the e-Invoice reminder is one short line on every page except the Dashboard.
- `preview-firm.html` is the firm demo that the website and the firm price list link to; keep it.

## Functions brought over from the FACADE RESOURCES ledger (branch — not live yet)

- **Debit notes** (Sales → Debit Notes): add to an invoice; raise sales, SST and what the customer owes.
- **Delivery orders** (Sales → Delivery Order): goods out before the invoice; PDF with signature lines; *Make invoice* marks the DO Invoiced.
- **Cancel invoice**: keeps the number, shows *Cancelled* with the reason; amount drops out of sales, SST and debtors; *Undo cancel* restores it.
- **Contra**: offsets a customer invoice against a supplier invoice; both balances go down, no money moves.
- **Commission** (Sales → Commission): status per invoice (waiting / ready / paid), *Set* for "boss decides" amounts, *Mark selected as paid* (adds a Commission expense unless paid with salary). FACADE rules: no commission without profit, if not fully paid within 180 days or paid after day 180; Percy's tiered rates; Management account none.
- **Job costing**: labour, finance and other job cost on the invoice (job profit only, not in P&L).
- **Annual leave (FACADE only)**: the full year's days from the start date — no wait for confirmation; only the joining year is pro-rated (as in its old ledger).
- **Petty cash** (Purchases → Petty Cash): top-ups / returns to bank, running balance, cash spent by category.
- **Attendance & OT** (Staff → Attendance & OT): paste thumbprint lines, OT rules, OT pay estimate (×1.5 / ×2 / ×3), *Put OT pay into payroll*. FACADE only: 08:30–17:30, Sat 13:00, lunch 12–13, 30-min minimum and rounding (morning and evening separately), early arrival counts, Sunday rest day, OT month 16th–15th, its 2026 public holidays.
- **Profit by customer** (Reports): sales, linked cost, job costs and gross profit per customer and per salesperson.
- **Data Check** (Checks & Compliance): reads every record and lists what looks wrong or missing (no cost linked, losses, overpaid, unpaid over 180 days, duplicates, missing invoice numbers, documents, claims, staff details, open DOs). It never changes a record.
- Extra fields: customer code / area / salesperson; supplier contact and bank; purchase account code and foreign currency; staff leave scale A / B; company expense categories (FACADE's petty-cash categories); accommodation claim limit RM 150 a night (FACADE).
