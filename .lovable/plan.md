# Align Grok Bot (MCP) with current Portal

## Current state (checked)
Grok has 13 tools: dashboard summary, list/get/create/update/complete/reopen task, trash/list trash/restore, reorder, place in block, recent activity. Priority and the Daily Schedule blocks are already covered. Everything still runs as the signed-in user, so permissions stay the same.

Gaps:
1. **Task duration**: Grok can't see or set the estimated duration.
2. **Finance**: the month summary only gives the old totals. It doesn't give the all-time creator balance, the gross/fee/net split or the pending amount, so Grok's numbers don't line up with the new Finance page.
3. **Daily Logs**: Grok has no tool for them.

## Changes (small, about 1–2 credits)
1. `estimated_minutes` shows up in task reads, and you can set it (optional, 1–600) in create_task/update_task through the existing estimate save.
2. The dashboard summary adds, per currency: total earned, creator share, agency share, agency expenses/net, pending amount and outstanding creator balance (all time). All of it goes through `summarize()`.
3. New read-only tool `get_daily_logs` (date, optional user) using the existing table and team view. Database permissions decide what each person can see: Executives see everyone, everyone else sees only their own.
4. Extract the manifest and run the existing MCP/finance tests. Then you republish.

Not included: writing Daily Logs, Venuz sync or editing finance from Grok. A live Grok call needs you to connect it after publishing.
