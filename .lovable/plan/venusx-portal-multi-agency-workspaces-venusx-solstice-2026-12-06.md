# VenusX Portal — Multi-Agency Workspaces (VenusX + Solstice)

## Viability vs. budget
Not achievable in 4 credits. The current system has 23 tables, ~89 RLS policies and ~60 security-definer RPCs, all of which assume a single agency. Real database-level isolation means rewriting every one of them plus the server jobs (Venuz sync, push reminders), MCP and 11 screens. Realistic estimate: 14–20 credits in 4 phases, each one safe to stop after. Nothing will be executed until you approve a phase.

## Phase 1 — Data foundation (5–6 credits)
- New `workspaces` table (VenusX, Solstice) and `workspace_members` (user, workspace, removed/revoked timestamps).
- Add `workspace_id` to `user_roles`, `user_areas`, `invitations`, `creators`, `tasks`, `task_time_blocks`, `work_schedules`, `daily_logs`, `transactions`, `audit_events`, `notifications`, `onlymonster_accounts`, `integration_sync_runs`. Child tables (executions, revisions, comments, events, assignments, private details) inherit via their parent, enforced by triggers that reject cross-workspace links.
- Idempotent backfill: every existing row → VenusX; current members, including revoked/removed states, copied into VenusX membership. No content changes. Solstice starts empty except its own six default time blocks.
- Helpers rewritten to take a workspace: `is_active_member(uid, ws)`, `has_role(uid, role, ws)`, `has_area`, `is_executive(ws)`, `can_access_creator`, `can_see_task`, `is_own_creator`. Workspace comes from the row itself, never from the client, so IDs from another agency return nothing.
- Global `platform_admins` table (owner only) for cross-agency access management. Last-executive protection per workspace.

## Phase 2 — RPCs, policies, jobs, MCP (4–6 credits)
- Rewrite all policies and RPCs (task_agenda, save_task_configuration, daily logs, finance, payouts, invitations, revocation, portal) to check workspace membership.
- Venuz sync and push reminders scoped to VenusX accounts only; Solstice shows "Not connected".
- MCP `/mcp` stays defaulted to VenusX; Solstice tools require an explicit workspace argument plus membership.

## Phase 3 — App shell and switching (3–4 credits)
- Active workspace stored per session; picker shown after each new login when the user has both; direct entry for one; restricted screen for none.
- Sidebar switcher near the logo (only for dual members). All query keys include workspace; on switch, cancel queries, clear cache, reset Focus/Timer state per user+workspace.
- Team & Access: VenusX/Solstice checkboxes, roles and areas per workspace; invitations carry a workspace.

## Phase 4 — Solstice branding + verification (2–4 credits)
- Theme tokens via `[data-workspace="solstice"]` in `src/styles.css` with the given palette; uploaded emblem as logo/favicon/title; semantic colours unchanged.
- Tests with isolated temporary accounts: single/dual/no access, revoked, different roles per agency, cross-access attempts via IDs/RPCs, portal, desktop + mobile branding. Temporary data removed afterwards.

## Risks
- The workspace selection survives reload but must re-prompt after login; handled by tying it to the session.
- Existing VenusX invitation links keep working (backfilled to VenusX).

## Technical details
- Migration order: tables → nullable `workspace_id` → backfill → NOT NULL + FKs → new helpers → policies; old helper signatures kept as VenusX-defaulting wrappers until Phase 2 replaces callers, so the app never breaks between phases.
