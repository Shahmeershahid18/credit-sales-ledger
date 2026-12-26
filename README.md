# Credit Sale Ledger

App to track material sold and bought on credit: what customers owe you, what you owe vendors,
payments received and made, and overdue amounts on both sides.
Each user has their own private ledger; admins manage users and can open any ledger.
Built with Next.js (App Router), Supabase (Postgres + Auth) and Tailwind CSS. See
`credit-sale-monitoring-plan.md` for the full plan.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Without Supabase keys the app runs in **demo mode**: sample data is kept in server memory, there is no
login, and anything you add is lost when the server restarts. A banner in the app reminds you of this.

## Connect Supabase (saves data, enables login)

1. Create a project at https://supabase.com.
2. Authentication → Providers → Email: keep email sign-in on and turn **off** "Allow new users to sign up".
3. Authentication → Users → **Add user**: create your own email and password. This first user is the admin.
4. In the SQL Editor, run these files in order (each is safe to run more than once):
   1. `supabase/migrations/20261026000000_credit_sale_schema.sql`
   2. `supabase/migrations/20261026010000_views_security_timezone_advance.sql`
   3. `supabase/migrations/20261026020000_materials_and_payment_sale.sql` (saved material pills,
      payments linked to a sale)
   4. `supabase/migrations/20261026030000_users_and_separate_ledgers.sql` (user roles and a separate
      ledger per user)
   5. `supabase/migrations/20261031000000_vendors.sql` (vendors, purchases and bills to pay)
   6. `supabase/migrations/20261107000000_parties.sql` (one party can be a customer and a vendor, with a
      combined ledger, settlement and merge)
   7. `supabase/migrations/20261114000000_opening_balance.sql` (opening balance for a party)
   8. `supabase/migrations/20261118000000_returns.sql` (customer returns and vendor returns)
   9. `supabase/migrations/20261122000000_profit.sql` (cost prices, expenses, owner investment and
      withdrawals, month-end stock counts)
   10. `supabase/migrations/20261123000000_customer_prices.sql` (each customer's own sale rate and cost price)
   11. `supabase/migrations/20261124000000_sale_cost.sql` (the cost saved with each sale)
   12. `supabase/migrations/20261212000000_return_details.sql` (product, quantity and rate of returns; fills them
       in for existing returns written like "Quality issue( SI Tech Lam white 83Kg@900)")
   13. `supabase/migrations/20261213000000_return_cost.sql` (the cost of the goods, saved with a customer return)
   14. `supabase/migrations/20261217000000_stock_taking_date.sql` (the stock taking date of a month-end count)
   15. `supabase/migrations/20261217010000_push_subscriptions.sql` (phones that get the daily notifications)
   16. `supabase/migrations/20261221000000_financial_position.sql` (cash and bank, machinery and prepaid
       (advance rent) for the financial position report; run it again if you ran it before prepaid was added)
   17. Optional sample data: `supabase/seed.sql` (added to the first admin's ledger)
5. Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API keys).
   The service role key is a secret used only on the server; never commit it.
6. Restart `npm run dev` and sign in at `/login`.

## Customers and vendors

- **Customers** are people you sell to on credit: sales, payments received, **Overdue**.
- **Vendors** are suppliers you buy from on credit: purchases, payments made, **Bills to pay**.
- Both use the same rules: credit terms and due dates, payments applied to the oldest unpaid bill
  first (or to the one you pick), and 1–30 / 31–60 / 61–90 / 90+ day aging.
- The dashboard shows both sides: to receive, to pay, net position and what falls due in the next 7 days.
  Below that, a monthly summary (any past month, with the change from the month before) with the
  last 6 months as a table or a chart; clicking a month shows it in the summary.
- The report (`/reports`) is monthly (`?month=2026-10`) or yearly (`?year=2026`), each with a Sales and a
  Purchases tab and CSV export. The monthly view ends with the last 12 months; the yearly view with that
  year month by month. Old `/reports/monthly` links redirect to it.
- **Download PDF** on the report page (`/reports/pdf?…`, same parameters) gives a designed A4 report: key
  figures, highlights, a month-by-month chart, the top contacts and the full table. Built with `@react-pdf/renderer`.
- **One party, two roles.** A party can be a customer, a vendor or both (tick both on its form). Recording
  a purchase for a customer-only party (or a sale for a vendor-only one) switches the other role on.
- **Combined ledger.** A party's page lists its sales, purchases and payments in one running ledger with
  Debit (sales, payments you made), Credit (purchases, payments you received) and a balance marked
  **Dr** (receivable) or **Cr** (payable). For a party that is both, the page shows the net balance
  (total sale less total purchase, after payments both ways).
- **Adjust (settlement).** On a party that is both, **Adjust** records one adjustment that sets purchases
  off against sales: it clears that amount of unpaid bills on both sides, oldest first, so overdue and
  bills-to-pay stay correct. The net balance does not change, and reports count only money, not adjustments.
- **Statement.** **Statement** on a party page shows any period (From–To) with the opening balance, every
  entry and the closing balance, and can be printed or downloaded as PDF
  (`/customers/[id]/statement/pdf?from=…&to=…`).
- **Merge.** A business entered twice (once as a customer, once as a vendor) can be merged on the edit
  page; all entries move to the party you keep.
- **Fixing mistakes.** Every ledger row has **Edit** and **Delete**. Edit opens the original form filled in
  (the party can be changed too); payments recorded against a sale that is moved or deleted stay with
  their party, unlinked, and go to its oldest unpaid bills. An adjustment cannot be edited: deleting it
  removes both halves, and Adjust can then be used again. Deletes are permanent.
- **Opening balance.** When adding or editing a party, **Add opening balance** records what was owed before
  you started (amount, *They owe me* / *I owe them*, as-of date and an optional due date). It is the first
  line of the ledger, is paid off first and goes overdue like a bill, but reports do not count it as a
  sale, purchase or payment. A balance on a side the party does not have (for example *I owe them* for a
  customer-only party) is kept as an advance. In the database it is the one `credit_sales` or `payments`
  row with `is_opening = true`, set by `set_opening_balance()`.
- **Returns.** **Return** on a party page (or **Customer return** / **Vendor return** in the New menu) records
  goods sent back: party, date, amount, reason and, optionally, the sale or purchase they came from. A
  customer return lowers what the customer owes; a vendor return lowers what you owe. Returns appear as
  their own lines in the ledger (with a **Returns** filter) and on statements, but are never counted as
  payments received or made. A return can name the **product, quantity, unit and rate** (amount = quantity ×
  rate; picking the sale fills them in): they show in the ledger, statements, the returns report and CSV, are
  taken off the quantity reports, and profit reverses the margin on exactly those goods. A customer return
  also has a **cost price** (per unit, like a sale's): it is filled in from the linked sale's cost, else the
  product's latest cost on the return date, and can be changed; the form shows the profit taken back
  (amount − quantity × cost). Like a sale's cost, it never shows on the customer's ledger or statement.
  Returns saved without a cost use that automatic cost. Stored in `payments.return_material`,
  `return_quantity`, `return_unit`, `return_rate` and `return_cost_rate`. **Returns** under Reports lists them date-wise or party-wise, by month or year,
  with CSV export. In the database a return is a `payments` row with `method = 'return'` and the reason in
  `notes`; `customer_summary.returned` totals them, and `payment_received` leaves them out.
- **Quantity history.** The Report page's **Quantity by customer** (or vendor) table shows, for one material
  at a time, how much each party took each month (the last 12 months, or the chosen year), with totals and
  CSV export. Each party page has a **Monthly quantity** table: months down, one column per material.
  Quantities are added within the same material and unit, plus a **combined total**: kg and tons are added
  together as tons (e.g. 100 kg + 200 kg = 0.3 ton); bags, trucks and other units each get their own combined total.
- **Payment utilization** under Reports (`/payment-utilization?month=2026-12`, PDF at
  `/payment-utilization/pdf?month=…`): where the money received from customers in a month went. Each
  customer payment is a row, with what it paid for: the largest vendors by name (the rest as *Other
  vendors*), *Salary* (expense categories with "salary" or "wage" in them), *Other expenses* and
  *Withdrawal*, then what is left. The ledger does not record which receipt paid for what, so each payment
  out is matched to the oldest money received on or before its date; what was paid before enough came in
  shows as paid from money before the month (or investment). Only cash, bank and cheques count. Then
  where the money went (each vendor and expense category, as a % of what was received), the key figures,
  and each customer's balance: before the month + billed − received − returns and settlements =
  outstanding. For a customer you also buy from (raw material from them, finished goods to them), two more
  columns: what you owe them for purchases, and the net after give and take (outstanding − payable; in
  brackets when you owe them). The receivable key figure adds up the positive nets, as the dashboard does. Nothing is typed in for it: every figure links to the customer, vendor or expense
  entries, where it is changed or deleted. The calculation is in `lib/payment-utilization.ts`.
- The dashboard's **To receive** and **To pay** net each party's two sides first, so the same money is
  never counted on both sides.
- In the database, parties live in `customers` (`is_customer`, `is_vendor`). Each `credit_sales` row is
  a sale or a purchase and each `payments` row is received or paid, by its `kind` column
  (`customer` / `vendor`). `settle_party()` and `merge_parties()` do settlement and merge.
- Saved materials are shared by both forms and keep a sale rate and a purchase rate.

## Profit and loss

- **Profit & loss** (`/profit?month=2026-11`) shows a month's sales (after customer returns), the cost of the
  items sold, gross profit, expenses and **net profit or loss**, each compared with the month before. Below
  that: the profit and loss statement, the item-wise margin and the last 12 months side by side (CSV export).
  The dashboard shows the same summary for the month picked in the monthly summary.
- **Cost of the items sold** is worked out in one of two ways, shown on every month:
  - **Stock counted**: opening stock + purchases (after vendor returns) − closing stock. Exact, including
    waste and labour in stock. Used when the month and the month before both have a stock count.
  - **Estimate**: quantity sold × each product's **cost price**, until the month is counted (always the case
    for the month in progress). Products with no cost at all are listed, and no profit is counted on them.
    The Profit page, the customer-wise margin and the profit summary PDF use the same rules, so their
    estimates agree: a return takes back the margin on exactly the goods returned (product and quantity),
    else the linked sale's margin share, else the customer's margin share that month.
- **Stock** (`/stock`): at the end of each month enter the stock in hand (item, physical stock, unit,
  rate) in five categories: raw material, semi-finished goods (WIP), finished goods, packing material and
  waste / rejected. A line's category can be changed. The total of all five is the month's closing stock and
  the next month's opening stock. A new count copies the items and rates of the last one.
- **Stock sheet PDF** (on a saved count, `/stock/2026-11/pdf`): the Stock Taking & Evaluation sheet, with every
  line by category, the stock taking date and the total stock value.
- **Profit summary PDF** (button on the Profit page, `/profit/pdf?month=2026-11`): month-wise profit summary with
  one table per customer (each sale: date, quantity, rate, cost, margin and profit per unit and in total), the
  customer returns with the profit they reverse (the margin on the returned goods), and an overall summary:
  gross profit − returns − expenses = net profit. It uses the cost saved with each sale, so it can differ from
  the stock-counted figure on the Profit page.
- **Cost prices** (`/profit/cost-prices`): what one unit of each saved product costs you to make, with the
  margin at its sale rate. kg and tons are converted.
- **Customer-specific prices** (**Prices** on a customer page, `/customers/[id]/prices`): a customer's own sale
  rate and cost price for each product, when they differ from the general ones. Empty means the general one.
  On that customer's sale form the rate filled in is their own rate, else the last rate they were charged, else
  the general rate. Their cost price is used for their sales in the profit estimate and in the item-wise and
  **customer-wise margin** on the Profit page. Stored in `customer_prices`; merging parties moves them.
- **Cost saved with each sale.** The sale form has a **Cost price** field (sales only) filled in from the
  customer's own cost price, else the cost of their last sale of that product, else the general cost price,
  and shows the margin. It is saved with the sale (`credit_sales.cost_rate`) like the rate, so when prices
  change (500/kg today, 800/kg tomorrow) past sales and past months' profit stay as they were. Profit uses
  the saved cost first. A sale without one uses the customer's own cost price, else the **nearest earlier cost
  saved with a sale of that product** (costs change by date), else the general cost price, else the nearest
  later saved cost; the Profit summary PDF marks such costs with *. The form fills in a new sale's cost from the
  product's latest saved cost when the customer has none of their own. Statements never show it.
- **Expenses** (`/expenses`): expenses with a category (rent, salaries…), owner **investment** (money put in)
  and owner **withdrawal** (money taken out), by month or year, with CSV export. Investment and withdrawals
  are not income or expenses, so they never change profit.
- **Financial position** (`/financial-position?month=2026-11`): the one-page Business Financial Position
  Report, on the page and as a PDF (`/financial-position/pdf?…`, same parameters):
  1. *Business performance* for the year to date (the default), the month alone (`&range=month`) or since the
     ledger's first month (`&range=all`): sales, returns, average monthly sales, collections, purchases, payments
     to suppliers, cost of goods sold, gross profit and margin, expenses and net profit per records. The cost
     of goods sold is opening stock + purchases − closing stock when the month before the period and the
     reporting month are both counted, else each month's own figure, as on the Profit page.
  2. *Assets and liabilities* at the end of the month: cash and bank, customer receivables, stock and empty
     drums and cans (packing material) from the latest stock count, machinery, prepaid, and vendor payables. A party
     that is both customer and vendor counts once, its two sides netted, as on the dashboard.
  3. *Capital position*: investment − withdrawals, net assets, the profit or loss on balance sheet basis (net
     assets − capital, to date) against the profit per records from the ledger's first month, and the
     unreconciled difference.
  4. and 5. *Observations* and *next steps*, written from the figures (margin, recovery, what is missing).
  Cash and bank, machinery and prepaid (advance rent not used up yet, an asset) are typed in on the page for
  the end of each month (stored in
  `month_end_figures`); a month without its own uses the latest before it, and the report says so.
  Each month's figures can be changed or removed, from the form or from the list of saved months under it.
  Every figure on the page links to where it comes from (report, returns, stock count, expenses, customers,
  vendors, cost prices), where it is entered, changed or deleted. The calculation is in `lib/financial-position.ts`.
- In the database: `materials.cost_price`, `business_entries` (`kind` expense / investment / withdrawal) and
  `stock_counts` (one per month: `count_date`, and the lines with their category (`kind`) in `items`). The calculation is in `lib/profit.ts`.

## On a phone

The app installs from the browser as a PWA: its own icon, full screen, no browser bars. It needs an
`https` address (or `localhost`).

- **Android (Chrome):** **Install** on the dashboard or the More tab, or the browser menu → Install app.
- **iPhone (Safari):** Share → Add to Home Screen.

The opening screen is drawn in `components/SplashScreen.tsx`. iPhones first show a picture of it from
`public/splash` (one per screen size), so make those again if you change the drawing. Android first shows the
icon on the manifest's `background_color`.

On screens narrower than 1024px the sidebar is replaced by tabs (Home, Customers, **+**, Vendors, More) and
every page gets a title bar with a back arrow (`PageHeader` in `components/ui.tsx`, `components/MobileTabs.tsx`).
Pull down to refresh the figures. **Share PDF** opens the phone's share menu with the file. The app needs
the internet: without it, it shows a "No internet" page, and nothing is saved offline, so an entry can never
be duplicated or lost between the phone and the ledger. Ledger pages are never stored on the phone by the
service worker (`public/sw.js`).

### Notifications

Each morning, a phone with **More → Notifications** turned on is told about customers who are overdue and
bills that are overdue or due within 3 days. Users hear about their own ledger only. Signing out turns them
off on that phone. On iPhone the app must be on the home screen first. To set them up:

1. Run `supabase/migrations/20261217010000_push_subscriptions.sql`.
2. Make a key pair with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
   `VAPID_SUBJECT` (your app's `https` address) and `CRON_SECRET` (any long random text) where the app is
   hosted. Keep the same keys afterwards: phones have to turn notifications on again if they change.
3. Have something call `/api/notifications/daily` once a day with the header
   `Authorization: Bearer <CRON_SECRET>`. On Vercel, `vercel.json` does this at 04:00 UTC (9 am in Pakistan).
   Elsewhere use the host's scheduler, or Supabase → Integrations → Cron with an HTTP request.

## Users and roles

- **Users** see and change only their own ledger. They change their password on the **Account** page.
- **Admins** have their own ledger too, and on the **Users** page they can add users, set their
  role, reset passwords, disable or delete accounts (deleting also deletes that user's ledger), and
  open any user's ledger to view or edit it. A banner shows whose ledger is open.
- Users who existed before the users migration became admins; new users start as users.
- Separation is enforced by Row Level Security in the database, not only by the app.

## Timezone

"Today" (due dates, overdue days, current month) uses the business timezone, `Asia/Karachi` by default.
To change it, set `NEXT_PUBLIC_APP_TIMEZONE` **and** update `app_today()` in the second migration to
the same zone.

## Project layout

- `app/page.tsx` – public landing page at `/` (signed-in users are sent to `/dashboard`)
- `app/(app)/` – signed-in pages: dashboard (`/dashboard`), customers, vendors, ledgers, overdue,
  bills to pay, report (`/reports`), account (`/account`) and users (`/users`, admins only)
- `components/views/` – page bodies shared by the customer and vendor routes
- `lib/contacts.ts` – customer and vendor wording and links
- `app/actions/` – Server Actions (customers, sales, payments, materials, auth, account, users)
- `lib/auth.ts` – signed-in user, role and which ledger is open
- `lib/users.ts` – adding and managing users through the Supabase Auth admin API
- `lib/queries.ts` – all reads and writes (Supabase views + `monthly_report` RPC, or the demo store)
- `lib/store.ts` – calculations shared by demo mode; they mirror the SQL views
- `lib/supabase/` – Supabase clients and session refresh used by `proxy.ts`
- `types/database.ts` – database types; regenerate with
  `npx supabase gen types typescript --project-id YOUR_PROJECT_ID > types/database.ts`
