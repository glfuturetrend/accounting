# GL Accounting

A web app for running a Malaysian company's books: sales and purchase invoices, expenses, director loans, payroll (EPF, SOCSO, EIS, PCB), leave, claims, reports, tax estimates and e-Invoice export. It runs in the browser with no build step. The data is kept in Supabase.

## Files

| File | What it is |
|---|---|
| `index.html` | The app |
| `book.html` | Public online booking page |
| `config.js` | Supabase project URL and public key |
| `calc.js` | Payroll and tax calculations: EPF/SOCSO/EIS tables, PCB/MTD, tax rates by year, document numbers, period lock |
| `einvoice.js` | e-Invoice (LHDN MyInvois) export |
| `sql/` | Database setup, run in Supabase (see below) |
| `tests/` | Automatic checks for `calc.js` and `einvoice.js` |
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

Also check in Supabase → Authentication → Email that **Confirm email** is on.

## Opening balances

When a company starts using the system, open Staff & Setup → **Opening balances** and enter:
- the start date
- what customers still owed you and what you still owed suppliers, one line per invoice
- SST and EPF/SOCSO/EIS/PCB still owing
- paid-up share capital

Opening cash and bank go in Company details, and money owed to directors goes in Director Loans as "Opening balance owed". Opening balances appear in aging, statements and the balance sheet, and can be paid as usual. They are not counted in profit & loss, tax or commission. Enter them before setting a lock date.

## Important dates

Each company has an **Important dates** tab (licence and permit renewals, insurance, tenancy, SSM annual return, tax deadlines and so on). Clients see it in their own login too; view-only users can see the dates but not change them.

- A date shows under **Needs attention** on the dashboard from its reminder window (default 30 days before). It is red when 7 days or less remain or it is overdue, and yellow before that.
- **Done** marks a one-off date as handled. A repeating date (monthly, every 2/3/6 months, yearly) moves to its next due date.
- The admin reminder at 8am, 1pm and 5pm also lists overdue and upcoming dates for every company. Re-run `sql/03-activity-report.sql` to turn this on, and `sql/02-upgrade.sql` so important dates are never blocked by the lock date.

## Company activity (admin)

**Company activity** in the menu shows when each company last added or changed a transaction. At 8am, 1pm and 5pm (Monday to Saturday) admins get a reminder listing companies with nothing new. At 8am that means nothing since the start of the previous working day; at 1pm and 5pm, nothing since midnight. The reminder shows in the app if it's open, and on your phone through the Claude scheduled task. Switch reminders off for a company that doesn't trade daily.

## Updating rates

Government rates live in `calc.js`. When one changes:
1. Add the new rates alongside the old ones (tax tables are kept by year of assessment, so earlier years still use their own rates).
2. Add a test in `tests/calc.test.js` with an example from the official table or calculator.
3. Run `npm test` (Node 18 or newer, nothing to install).

## Notes

- **PCB** is worked out with LHDN's computerised formula for normal monthly pay. It doesn't cover bonuses, disability relief or TP1 claims, so check it against LHDN's e-PCB calculator, or switch a payslip to Manual.
- **Payroll rules from the December 2026 payroll**: overtime counts for SOCSO and EIS (not EPF). Staff aged 60+ (date of birth in the staff record) get no employee EPF, 4% employer EPF, SOCSO employment injury only, and no EIS. Earlier payslips are calculated as before.
- **Leave** is never below the Employment Act minimums: annual 8/12/16 and medical 14/18/22 days (under 2, 2–5, 5+ years), hospitalisation 60 days including medical days, maternity 98 days, paternity 7 days. Medical leave applies from the first day of work.
- **e-Invoice**: the app produces the MyInvois JSON (UBL 2.1, version 1.0, unsigned) and checks the required details. It doesn't submit to LHDN, which needs MyInvois API credentials, usually through an e-Invoice service provider. Once LHDN validates an invoice, paste its UUID and long ID into the invoice, and the PDF will carry the QR code.
- **Offline**: changes made without internet are kept in that browser and sent when it reconnects. Anything that can't be saved then is listed in Staff & Setup.
