# Finance 2.0 + English/Español + regression audit

## What I found
- **Finance** shows 7 same-style cards in one row (Revenue, Creator share, Creator balance, Payouts, Agency share, Expenses, Net profit). Nothing shows that the creator and agency shares split the same revenue.
- **"Creator balance" is period-only.** It's calculated from the filtered rows: earned minus paid in the selected period. With "This month" it's not what is owed in total. The "Balances by creator" cards have the same issue.
- The transaction table already shows gross / OF fee / net and Venuz status (pending, not counted). It's dense, and the creator split isn't shown per row.
- **No translation system exists.** Only My Portal is in Spanish, with hard-coded text. The UI is about 7,000 lines across 22 screens. Tasks alone is about 2,000 lines.

## 1. Finance 2.0 (no formula changes)
All figures still come from the existing `summarize()`.
```text
[ TOTAL EARNED (net after OnlyFans fees) ]   ← one large card + ⓘ definition
[ Creator earnings 40% ][ Agency earnings 60% ]  ← split bar showing they add up to the total
AGENCY RESULT:      Agency share − Agency expenses = Agency net profit
CREATOR SETTLEMENTS: Earned this period · Paid this period · Outstanding balance (all time)
```
- **Outstanding balance (all time):** same `summarize()`, run on all rows for the selected creator without the date filter. It's labelled "all time" and the period figures are labelled "this period".
- The per-creator balance cards get the same "all time" label and definition.
- Tooltips use the existing tooltip component. Black/gold design, spacing and mobile grid stay.
- **Transactions table:** a clear Source badge (Venuz/Manual) and a Status badge (Completed/Pending/Reversed). Amounts are grouped gross → fee → net. Revenue rows get a "Creator / Agency" split line. Actions and permissions don't change.
- Filters (Today…Custom, creator) are kept and verified. The Venuz panel isn't touched.

## 2. English / Español
- A small built-in dictionary system with no new library: `src/lib/i18n.tsx` (provider, `t()`, locale date/number formatting that keeps the Bogotá timezone), plus `en.ts` and `es.ts`.
- **Switcher:** "EN / ES" in the header user area and in Settings. It switches instantly, without a reload.
- **Saved preference:** a `locale` column on `profiles` (a preference only, not a privilege), with a local fallback. The default is English. My Portal keeps Spanish for creators who have no saved choice.
- User content, names, enum values, OnlyFans/Venuz/VenusX stay untranslated.

### Coverage and budget (needs your call)
Translating every screen is more than the 8–12 credit target. The proposal:
- **Phase A (in budget):** switcher + saved preference, navigation/header, sign-in/reset/invite pages, Overview, Finance, Settings, My Portal, notifications, Daily Logs, Audit Log, shared empty/error states.
- **Phase B (about 6–10 more credits, after approval):** Tasks (Daily Schedule, Board, dialogs, Focus), Creators, Team & Access.

Until Phase B ships, those three screens stay in English while Spanish is selected. I'll list them as not yet translated, never as done.

## 3. Regression audit (safe, no production record changes)
- **Automated:** existing tests, plus new tests for the all-time balance vs period figures and for totals being identical in EN and ES.
- **Browser, as a temporary test Executive (removed afterwards):** Finance filters, all 7 periods, creator filter, totals matching the database, language switching and persistence after reload, all main pages load with no console errors, mobile width.
- **Backend permission checks through direct API calls** as a non-executive test user: finance rows, other creators' tasks, executive RPCs. All should be rejected.
- Venuz sync run twice (no duplicates). MCP manifest still lists 13 tools.
- **Not run:** real creator and employee accounts, real Grok client, real email. Reported as BLOCKED/NOT RUN.
- Results are reported as PASS/FAIL/BLOCKED/NOT RUN with evidence.

## Technical details
- Files: `src/routes/_authenticated/finance.tsx`, `src/components/portal.tsx` (Stat variant + tooltip), new `src/lib/i18n.tsx`, `src/lib/locales/{en,es}.ts`, `src/routes/__root.tsx` (provider), `_authenticated/route.tsx` (switcher), the Phase A routes, `settings.tsx`.
- One migration: `profiles.locale text check (locale in ('en','es'))`, nullable. Users update only their own row through the existing profile RLS (verified before writing).
- The lifetime balance uses `summarize()` on the unfiltered-by-date rows that are already loaded (up to 5,000), so there's no new query.

## Estimate
Finance about 3, i18n Phase A about 4–5, audit and fixes about 3. Total about 10–11 credits (not enforceable). Phase B is about 6–10 more.
