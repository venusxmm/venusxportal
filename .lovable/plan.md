# VenusX Portal — Daily Logs and Operational Intelligence

## 1. Findings from the current app (verified)
- Navigation: Overview, Mi Portal (creators), Creators (staff), Tasks, Finance / Team & Access / Audit Log (Executives only). There is no reporting module.
- Overview already counts today's tasks from the same source as Tasks. It shows no blockers, no reports and no creator follow-ups.
- Tasks are the largest screen in the app. Completed tasks, owner, creator, priority and estimate are stored on each task date, so they can reliably suggest completed work for a Daily Log.
- VenusX Focus and the global timer are saved **only in each browser**. Leadership can't see them and they can't be verified. In a Daily Log, Focus time can only appear as "this device", marked self-reported.
- Finance has one manual entry since OnlyMonster was removed. Nothing automatically tracks Reddit posts, subscribers, sales or outreach, so those numbers must be entered by hand and labelled that way.
- Roles and work areas (marketing, sharing, operations, creator management, chatting, admin) already exist, and access is enforced by the backend's permission rules. Daily Logs reuse both.
- The Grok bot has 13 task and dashboard tools. Daily Logs don't change them.
- Rough edges already found: the global timer isn't shown to creator-portal staff; the old empty OnlyMonster tables are still there (harmless; leave them); Finance and Overview use different default periods.

## 2. Daily Logs — design
**Placement:** a new **Daily Logs** menu item for Executives and employees, a "Today's log" card on Overview (Missing, Draft or Submitted), and a "Add to today's log" link after completing a task in Focus. Creators get no Daily Logs in this phase (see Deferred).

**My log (one screen, about 1 minute):**
- The date (Bogotá) and the person's name and role are filled in automatically.
- Four short text boxes: Work completed, Main accomplishments, Blockers, Priorities for the next working day.
- An optional creator and an optional work area, chosen from the person's own areas.
- **Suggested tasks:** today's completed tasks as checkboxes. Ticked tasks are saved as links, not copies, and are marked **Verified (Tasks)**.
- **Metrics:** only those relevant to the person's areas are shown, for example Reddit posts for marketing/sharing, subscribers and sales for chatting, content for creator management, and outreach. Each one is marked **Self-reported**. Focus time from this device appears as a separate figure and is never counted as hours worked.
- Buttons: Save draft and Submit. A submitted log can still be corrected; it then shows "edited" with the time, and the change goes to the Audit Log.
- History: a list of the person's own past logs.

**Team view (Executives):**
- Today's grid shows each person's status: Submitted, Draft, Missing or Not expected.
- Filters for person, role, area, creator and date range.
- An open-blockers list, metric totals with a small 14-day trend, and each person's full history.

**Who is expected to log:** an Executive-editable list of working weekdays per person, Mon–Sat by default. "Missing" appears only on those days.

## 3. Phase 2 — high-impact improvements (low cost, existing data)
1. **Overview:** today's tasks done/pending (already there), today's logs submitted out of expected, open blockers, overdue tasks per creator, and month revenue with currency and a gross/net label taken from the existing Finance calculation.
2. **Creator detail page:** an operations panel with overdue and open tasks, the next task due, the latest Daily Log that mentions the creator, and the last activity. It reads existing data only; no new status system.
3. **Tasks/Focus:** completing in Focus offers "Add to today's log". The global timer is also shown to creator-portal staff.
4. Optional, only if budget remains: Finance creator filter and monthly trend, with gross and net labelled.

## 4. Technical changes
One migration:
- `daily_logs`: user_id, log_date (Bogotá), status draft/submitted, the four text fields, creator_id?, area?, metrics jsonb ({key: {value, source:"self"}}), focus_seconds_device?, submitted_at, edited_at, plus timestamps. **Each person can have only one log per date**; saving updates that log (an upsert).
- `daily_log_tasks`: links a log to completed task dates (log_id, execution_id). Duplicate links are blocked.
- `work_schedules`: user_id and weekdays[]. Only Executives can change it.
- Access rules: people can read and write only their own logs, and can't change who owns a log or its date. Executives can read all logs. No creator or anonymous access. Every table gets GRANTs; changes are audited by the existing audit trigger.
- `team_daily_log_status(_from, _to)`: an Executive-only function that returns the status grid and totals, so no other person's text leaks into team totals.
- Linked tasks are checked on the server: each must belong to the person and be completed.
- Code: `src/routes/_authenticated/daily-logs.tsx` (my log, history, team tab), `src/lib/daily-logs.ts` (pure helpers for metric sets per area, status and Bogotá date, with tests), small additions to dashboard.tsx, creators.$id.tsx, focus-mode.tsx and the menu. No new dependencies.

## 5. Risks
- Focus time is per device and can't be verified. It's labelled that way; making it shared and server-side is deferred.
- Self-reported revenue is never added to Finance totals; it's shown separately.
- Bogotá midnight: the log date is calculated on the server so it can't be edited to another day.
- tasks.tsx is very large, so edits there are kept to a single link.

## 6. Order of work
1. Migration and helpers with tests.
2. Daily Logs screen (my log and history).
3. Team tab and working days.
4. Overview card and blockers.
5. Creator operations panel and the Focus link.
6. Checks (below) and fixes.
7. Optional Finance improvements.

## 7. Test matrix (results reported as PASS / FAIL / NOT RUN / BLOCKED)
| Area | Check | How |
|---|---|---|
| Permissions | An employee can't read or edit another person's log, change ownership or date, or call the team function | isolated SQL / API tests |
| Duplicates | Saving the same day twice, at the same time, gives one log | SQL test |
| Links | Can't link another person's task or an uncompleted task | SQL test |
| Creator | Can't reach Daily Logs, either in the app or through the database | SQL plus browser if a creator test account is available |
| Executive flow | Draft, reload, submit, correct, team grid, filters | browser as a test executive |
| Employee flow | Log in, see own tasks, use Focus, submit a log | browser if a test employee can be created, otherwise BLOCKED |
| Timezone | Bogotá dates around midnight | helper tests |
| Regression | Existing test suite, Bot tools list, Tasks/Finance totals unchanged | test run + compare |
No destructive production tests; QA records use isolated test accounts and are cleaned up.

## 8. Credit estimate (target, not enforceable)
Daily Logs and the database: about 11. Overview, creator panel and Focus link: about 7. Testing and fixes: about 6. Contingency: about 3. Optional Finance: about 3, only if the rest is done. Total about 30. Lovable can't enforce this limit; I'll stop and report if it's being exceeded.

## 9. Deferred
- Creator self-reports.
- Shared or server-side Focus timing.
- Automatic Reddit, subscriber or sales tracking (no data source).
- Daily Log tools for the Grok bot.
- Reminders to submit logs.
- Removing the empty OnlyMonster tables.
- Broader UX and mobile review.
