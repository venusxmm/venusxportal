# Venuz Finance — root cause and targeted repair

## Verified findings (database + live Venuz API, read-only, this turn)
| Check | Result |
|---|---|
| Mappings | Raffaela → account 7222ffc1… (@raffaelaaax) ✔; Laura → ba77485a… (@aikosakai) ✔. Both use real Venuz IDs and are persisted. |
| Sync runs | 4 manual runs at 01:04–01:05 UTC, all "ok". Fetched 1 / 8 / 8 / 8 rows, inserted 1 + 7, 0 duplicates on rerun. No scheduled run yet; the first is due at 01:30 UTC. |
| Ledger (Venuz) | 8 Raffaela rows from Nov 23–29: 1 complete ($4 net), 7 pending ($106.37 net, not counted). Laura: 0 rows. |
| Venuz API, Raffaela, from Oct 31 (6 pages) | 53 transactions: **46 complete ($753.94 gross / $603.14 net, Oct 31–Nov 23)** and 7 pending ($132.97 / $106.37, Nov 24–30). 0 reversed. |
| Venuz `analytics.revenue`, Nov 1–30 UTC | $876.92 gross / $701.52 net. This includes pending and uses UTC days. |
| Laura in Venuz | 0 transactions in November, so $0 is correct. |
| Status mapping | Correct. Venuz defines pending as "earned, not available yet" (OnlyFans' holding period). The 7 pending rows are genuinely pending. |
| Field mapping | gross_usd / fee_usd / net_usd map correctly, and the fee is not applied twice. |
| Dates | Bogotá dates are correct (e.g. 2026-11-30 04:08 UTC → Nov 29). No April rows exist in the ledger or in the API, so the April 29 display could not be reproduced from the data. |
| Manual entry | The manual $1,200 Raffaela "OnlyFans" revenue entry was **deleted with the Delete button by the VenusX account at 01:04:54 UTC**, 4 seconds before the first sync. The integration did not do this, and the entry is fully recorded in the audit log. |

## Root causes
1. **The import misses history (main cause of the $0).** The first runs did not cover the month's earlier pages. After that, `last_synced_at` moved the window to "last sync − 7 days" (Nov 23 onward), so the 46 complete transactions from Oct 31–Nov 23 were never imported. Repeated syncs can never recover them. Responsible code: `syncDateFrom()` in `src/lib/venuz.ts` and the `last_synced_at` update in `runVenuzSync()` in `src/lib/venuz.server.ts`. Runs also don't record their `date_from` or page count, so the exact path of the first run can't be traced.
2. **Zero for Nov 29 is correct under the current rule.** Every Nov 29 transaction is still pending.
3. **"Sync OK" is misleading.** A run that imports nothing still shows success, with no counts by status.

## Repair (small, no new tables)
1. Backfill flag: an account counts as backfilled only after a complete paged pass from the start of the backfill window (first of the current month in Bogotá, minus 1 UTC day). Until then, each run starts from that date. After that, the incremental window is the last full pass minus 14 days, to catch pending → complete changes and refunds. This changes only `syncDateFrom` and the code that sets `last_synced_at`.
2. Record `date_from`, pages and per-status counts on each run, and show them in the panel: "Last sync: 53 fetched · 46 counted · 7 pending · 0 reversed". A run that finishes with fetch errors shows as **Failed**.
3. Pending handling follows the answer to the open question (see below). Either way, pending rows keep `external_status='pending'`.
4. Panel: show an unmapped-account warning, and a reconciliation line per mapped creator for the selected range: ledger net vs Venuz `analytics.revenue` net, with the difference explained (pending / UTC days).
5. Clarify the transaction table: it already uses the same date and creator scope as the totals. Add a caption: "Showing entries for <range> · <creator>".
6. No change to the 60/40 split, `summarize()`, manual entries or permissions. The deleted $1,200 entry is not restored automatically; that is your decision.

## Verification (real)
- Run a controlled backfill sync. Expect Raffaela: 46 complete rows imported, $603.14 net, so $361.88 agency / $241.26 creator. Pending rows follow the chosen rule.
- Rerun the sync: expect 0 inserts.
- Compare the ledger with the Venuz transaction totals: 53 rows, $709.51 net.
- Check Nov 1–30 against `analytics.revenue`; the difference should be explained by pending and UTC vs Bogotá days.
- Browser: Finance with Raffaela + This month, All creators, Nov 29, and a custom range.
- Check that the scheduled 30-minute run appears in the run log.
- Check that a non-executive gets "denied" from the sync and status functions.
- Results reported as PASS / FAIL / BLOCKED.

## Cost
About 2–3 credits for the code and backfill, plus about 1–2 for verification.
