# Creator Payouts & Settlement Cycle — smallest safe plan

## 1. What already works
- Finance New Entry already has a "payout" type that posts through `post_creator_payout`: only Executives, amount > 0 with 2 decimals, USD/EUR/COP, required creator, date and category.
- Accidental duplicates are blocked already: each submission has a fixed id, so a repeated click returns the same entry.
- The database refuses a payout larger than the creator's earned balance in that currency (net revenue × creator share − earlier payouts, voided rows excluded). A payout in COP cannot use up a USD balance.
- `summarize()` treats payouts as settlements, not agency expenses. Agency net profit stays the same.
- Only Executives can add, edit or void ledger rows. Creators can read only their own rows marked "shared with creator".
- My Portal → My earnings shows "Your share" and "Payouts" for each currency.

## 2. Gaps found
- All 78 Venuz revenue rows are not shared with creators, so My Portal earnings are empty for every creator today.
- My Portal shows no outstanding balance and no payment history.
- The payout form has no outstanding-balance preview, no confirmation step, and no clear fields for payment method or reference.
- Creators read whole ledger rows, including category and notes. Internal notes must stay hidden.

## 3. Changes (P0)
1. One migration: a read-only function `creator_portal_finance()` for the signed-in creator's own linked profile. It returns totals per currency (earned share, paid, outstanding) and recent payments (date, amount, currency, method, reference). It never returns notes, agency share or other creators' data. It is the creator's only finance source, and the portal stops reading raw rows.
   - Earnings count all of the creator's active revenue (Venuz and manual), whether or not each row is marked shared. Payments shown are her active payouts. Raw rows stay hidden.
2. Finance "Record creator payment" (reuses the payout form and RPC):
   - Shows the selected creator's outstanding balance per currency, from `summarize`, all time.
   - Fields: creator, amount, currency, payment date, method (stored in category, e.g. Bank transfer/Wise/Cash), reference (external_ref, unique), notes (description, internal).
   - A confirmation dialog: "Record $X paid to Y on date?" before submit. The amount must be no more than the balance in that currency.
   - On success, refresh Finance and portal finance data.
3. Correction: void a mistaken payout using the existing void (archived_at), with an audit trail and Executive only. The balance returns automatically. Record a corrected payout as a new entry.
4. My Portal earnings: per currency, Earned / Paid / Outstanding, plus a list of the last 10 payments. English/Spanish keys go in es.ts.

## 4. Not in scope (deferred)
- Cross-currency settlement with exchange rates.
- Pending/approval payment workflow.
- Realtime updates. The portal updates on refresh or when data is refetched.

## 5. Tests
- Unit test: a payout lowers outstanding by exactly its amount, agency profit stays the same, and a voided payout restores the balance.
- Database checks inside a rolled-back transaction: a non-executive payout is rejected, an overpayment is rejected, a duplicate id returns the same row, and a creator sees only their own data.
- Browser test with a temporary Executive: record a small payout on a test creator, confirm the balance, void it, then check ES/EN. Remove all test data and access afterwards.
- Each item is reported PASS / FAIL / BLOCKED / NOT RUN.

## Technical details
- Files: one new migration, `src/routes/_authenticated/finance.tsx` (form + confirm), `src/routes/_authenticated/portal.tsx` (earnings section), `src/lib/locales/es.ts`, one test.
- Query invalidation keys: ["transactions"], ["portal-finance"].
- Estimate: about 3–4 credits.
