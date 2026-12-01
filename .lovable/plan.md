# Venuz Finance repair

## Goal
Finance shows the same November figures as Venuz for Raffaela and Laura, with pending payments counted as earned revenue (labelled "Pending") and dropped automatically if OnlyFans later reverses them.

## Changes
1. **Count pending payments** — `complete` and `pending` both count toward revenue and the 60/40 split; only `reversed` is voided. Pending rows carry a visible "Pending" label in Finance.
2. **Recheck window** — each sync rechecks the last 35 days (covers OnlyFans' holding period, so pending → complete or → reversed updates land), instead of only 7 days.
3. **One-time backfill** — an executive "Sync now" run from Nov 1 re-imports Raffaela's 46 skipped November payments. Existing rows update in place via their `venuz:<account>:<txn>` key; no duplicates.
4. **Manual $1,200 entry** — left deleted (it was removed by a user, recorded in the audit log). Not restored unless you ask.

## Technical details
- `src/lib/venuz.ts`: `countsInLedger` → `status !== "reversed"`; start-date helper → last good sync minus 35 days, still capped at 365.
- `src/lib/venuz.server.ts`: pass status through so pending rows are un-voided when they count and voided when reversed (existing upsert RPC handles `archived_at`).
- `src/routes/_authenticated/finance.tsx`: small "Pending" badge on rows whose Venuz status is pending.
- `src/lib/venuz.test.ts`: update the two rules (pending counts, reversed voided; 35-day recheck).
- AGENTS.md Venuz rule updated: complete + pending count, reversed voided.
- No new tables; no other modules touched.

## Verification
- Tests for the two rules pass; build OK.
- Run sync, then compare ledger November net per creator against Venuz's own November total (expect Raffaela ≈ Venuz incl. pending; Laura $0).
- Re-run sync: row count unchanged (no duplicates).
- Open Finance → This month in the browser and confirm totals and Pending labels.

## Estimated cost
About 2–3 credits.
