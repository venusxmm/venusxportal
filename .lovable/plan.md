# Venuz AI → Finance (v2) — minimal integration plan

## 1. Findings (verified this turn)
- Finance already has every requested filter: Today, Yesterday, Last 7 days, This week, This month (default), Last month, Custom, plus All creators / one creator. Dates use Bogotá (`periods.ts`). The filters already drive the totals, charts and list. **No filter rebuild is needed.**
- `finance.ts` already has `splitRevenue()` (default 60%), `summarize()` (per currency, in cents, skips voided rows) and creator balances.
- The `transactions` table already has `source`, `external_platform`, `external_account_id`, `external_ref`, `external_status`, `external_type`, `occurred_at`, `agency_share_pct`, `archived_at`, and a unique index on (source, platform, account, ref) from the old OnlyMonster sync. It has **no gross or fee columns**.
- OnlyMonster is fully removed (0 imported rows remain, 1 manual USD entry). Empty leftover tables: `onlymonster_accounts` (account → creator + share %) and `integration_sync_runs` (generic run log). So there is nothing to double-count right now.
- The scheduled-job setup already works (`/api/public/jobs/push-reminders` with the managed cron helper).
- Venuz v2 spec (`https://open.venuz.ai/v2`, Bearer `vzk_live_…` / `vzk_test_…`):
  - `GET /v2/whoami`: returns `accounts, agency, key, operations, scopes, scopes_withheld`.
  - `GET /v2/accounts`: lists accounts with `id` (uuid), `name` and `connection.state` (connected/connecting/disconnected).
  - `GET /v2/accounts/{id}/analytics/transactions?date_from=YYYY-MM-DD&cursor=&limit=` returns rows with `id` (from OnlyFans), `type`, `status` (complete | pending | reversed), `gross_usd`, `fee_usd`, `net_usd`, `currency`, `created_at`. It covers at most 365 days per query and pages by cursor.
  - `analytics.revenue` is for reconciliation only. `analytics.sales` is not used in this MVP.

## 2. Architecture
```text
cron every 30 min ─┐
Executive "Sync now" ┴─> server sync (secret VENUZ_API_KEY)
   whoami → accounts.list → for each MAPPED account:
   transactions(date_from = last sync - 7 days, all pages)
   → upsert into transactions (source='venuz')
   → log run in integration_sync_runs
Finance UI ← existing reads + summarize()
```
- **One import source:** `analytics.transactions`. Revenue totals from other endpoints are never added to the ledger.
- Ledger amount = **net_usd** (after the OnlyFans fee). The fee is applied once, by OnlyFans. `splitRevenue(net, creator share %)` gives the 60/40 split, using the mapping's % when one is set.
- Status handling:
  - Only `complete` rows count.
  - `pending` rows are stored but voided (`archived_at` set) until they turn complete.
  - `reversed` rows are voided again, never deleted, and keep `external_status='reversed'`.
- Bogotá dates: `occurred_at = created_at` in UTC, and `occurred_on = bogotaDate(created_at)`. Each transaction is dated from its own timestamp, never from UTC daily totals.
- Test keys: if whoami or the key prefix shows a `vzk_test_` key, the sync runs in dry-run mode. It shows counts and writes nothing to the ledger.
- No overlapping runs: an advisory lock (`pg_try_advisory_lock`) in the sync RPC. A run that cannot get the lock is skipped and logged.
- Rate limits and errors: on a 429, wait using the Retry-After header and retry, up to 3 times. Otherwise the run stops and is logged as failed. Data already imported is never touched on failure. Errors such as `api_not_enabled`, missing scopes and disconnected accounts appear as status messages.

## 3. Database changes (one migration)
- `transactions`: add nullable `gross_amount`, `fee_amount` and `external_synced_at`. The existing `amount` column holds the net.
- Reuse `onlymonster_accounts` as the generic account-mapping table (platform='venuz', id = Venuz account uuid), with a unique `creator_id` per platform to prevent duplicate mappings. Mark it with a comment. Executive-only RLS (already denies insert/delete; add executive insert/delete policies).
- Reuse `integration_sync_runs` (provider='venuz').
- Writes go through security-definer RPCs: `venuz_upsert_transactions(jsonb)` (executive or cron only, idempotent `on conflict … do update` on the existing unique key, audited) and the mapping RPCs `set`/`clear`.
- Manual entries are never updated or deleted. Upserts only touch rows with source='venuz'.

## 4. Files
- `src/lib/venuz.server.ts`: API client (whoami, accounts, paged transactions) and row mapping.
- `src/lib/venuz.ts`: pure mapping and status rules (tested).
- `src/lib/venuz.functions.ts`: executive server functions: status, list accounts, map/unmap, sync now.
- `src/routes/api/public/jobs/venuz-sync.ts`: cron route guarded by `authenticateCronRequest`.
- `src/routes/_authenticated/finance.tsx`: a compact "Venuz connection" panel (status chip, last synced, Sync now, account → creator selects), a source label (Venuz / Manual) and gross/fee/net in the transaction rows. No other layout changes.
- `src/lib/finance.ts`: no logic change. At most, a gross/fee subtotal helper for the labels.
- Tests: `src/lib/venuz.test.ts`.

## 5. Secret
After approval, request `VENUZ_API_KEY` through the secure form. Create it in Venuz → API keys, read-only analytics scope, limited to the agency's accounts. Use `vzk_test_` while testing, then replace it with `vzk_live_`.

## 6. Mapping workflow
Executive opens Finance → Venuz connection. The panel lists accounts by real uuid, with name and connection state. The executive picks an existing creator for each account (optionally setting a share %), and can save, change or remove the link. Unmapped accounts are never imported, and no creator is ever created.

## 7. Historical data and duplication
- Before the first live import, the panel shows existing manual revenue for each mapped creator in the backfill window, with a warning. Nothing is merged automatically, and any overlap is reported for manual voiding.
- First backfill: `date_from` = first of the current month (option: up to 365 days). After that, each sync rechecks the last 7 days to catch refunds.

## 8. Tests
- Unit tests (run in Vitest):
  - net-based 60/40 split ($100 / $20 → $80 → $48 / $32);
  - the status → voided rule;
  - Bogotá boundary (23:30 local is still the same Bogotá day);
  - mapping of reversed rows;
  - repeated upsert leaves the count unchanged.
- Integration (isolated test rows):
  - non-executive calls to the RPCs and server functions are denied;
  - the cron route without its credential returns 401;
  - a failed run leaves the ledger unchanged;
  - manual rows stay untouched.
- Live: whoami, account list and a dry-run sync with a test key. Then a live sync, comparing the sum of `net_usd` with `analytics.revenue` for one account and month. Filters are checked in the browser (Raffaela + This month, All creators).
- Results are reported as PASS / FAIL / BLOCKED. Anything that needs the user's key or real data is BLOCKED until it is provided.

## 9. Credits (estimate, not enforceable)
Migration and RPCs: about 2. Client, sync and cron: about 2–3. Finance panel and labels: about 1–2. Tests and fixes: about 2. Total about 7–9.

## 10. Risks and deferred
- Risks:
  - Venuz transactions are read live from OnlyFans, so a disconnected account cannot sync.
  - Refunds can be marked days later; the 7-day recheck covers most cases.
  - Amounts are USD only.
  - The 365-day query limit.
- Deferred:
  - webhooks;
  - `analytics.sales` / Calypso attribution;
  - Venuz commission as an expense;
  - new charts;
  - automatic cross-source matching.
