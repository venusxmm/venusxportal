# V1 stabilization

## Tasks targeted repair
- [x] Restore compact time blocks and persisted executive drag/touch movement.
- [x] Restore creator visibility and recurrence controls; add confirmed execution archival/bulk cleanup.
- [x] Verify isolated security/recurrence/publication/bulk guards and real executive QA creation, drag persistence, mobile movement, completion/reopen/comment and confirmed archive readback. Creator and other-role browser sessions not exercised; no deployment.

## Tasks overhaul
- [x] Implement owner-only permissions and immutable dated recurrence executions.
- [x] Replace Tasks presentation with mobile-first daily agenda, details, executive management and skip review.
- [x] Run focused permission/schedule/history tests and authenticated executive desktop/mobile checks; real isolated QA completion/reopen/comment readback verified, no deployment. Other-role browser sessions were not exercised; their boundaries were tested in isolated SQL.

## Current targeted connection repair
- [x] Trace invitation middleware environment failure and restore the existing runtime binding (managed key was stale; canonical bindings refreshed).
- [x] Verify authenticated Team & Access backend reachability: missing Creator validation returned through the actual invitation server function; no email or record created.
- [x] Run 24 focused invitation, revocation/removal and password-reset tests; browser confirms recovery UI absent and password form requires a recovery link.
- [ ] Complete real invitation/password/login/workspace E2E: blocked by no existing QA identity/mailbox and no authorization to send email or mutate real members.

## Explicit access recovery removal
- [x] Remove recovery section, removed-member category, handlers, state and obsolete copy controls.
- [x] Disable legacy recovery creation and acceptance; prevent profile/role-based restoration without deleting business data.
- [x] Run focused isolated revocation, membership-removal, invitation and password-reset checks (24 passed); no real-member mutations, emails or deployment.

## Focused native Auth invitation repair
- [x] Connect Team & Access to executive-authorized native invitation email with fixed Vercel callback; no schema change.
- [x] Add native invite link handling, shared verification and password setup returning to login.
- [x] Reject ordinary recovery visits; validate recovery link before showing the form.
- [x] Run focused tests and public browser checks; compare public Vercel bundles.
- [ ] Verify full native invitation and password login: blocked by unavailable controlled QA mailbox and authenticated executive test session; native sender is now connected in code, not yet proven by a real send.
- [ ] Verify production repair: blocked by required authorized Vercel deployment; no deployment performed.

## Current scope: Creator invitation repair
- [ ] Inspect live invitation functions, auth settings, routes and migration history.
- [ ] Bind invitations to existing creators and recover verified pending access safely.
- [ ] Repair signup, confirmation callback, sign-in and controlled error states.
- [ ] Run isolated integration, UI and security checks; document precise limitations.

- [ ] Audit live schema, migration history, authorization and deployment.
- [ ] Fix chronological task ordering, schedule completion and time-block/mobile layout; test.
- [ ] Fix invitation clipboard handling and acceptance; verify email prerequisites.
- [ ] Fix safe expense removal and creator-specific transactional payouts; test.
- [ ] Verify OnlyMonster documentation/access; preserve manual revenue entry.
- [ ] Run automated tests, lint, real-session and mobile checks; inspect build signals.
- [ ] Document Vercel requirements, exact blockers and deployment evidence.

## Tasks: recurrence, portal, archive, times & blocks
- [x] Per-date skip/delete, clear Skipped state, delete future single dates
- [x] Owner/Linked Creator rules (UI + backend), portal range with recurrence labels
- [x] Archive selection with reasons, select all
- [x] Today's execution follows time edits; 12-hour display; configurable blocks
- [ ] Creator-session browser check (no creator login available)
- [ ] Decide on duplicate "Bloque #1 - Reddit" task (needs Executive choice)

## Daily Logs & operations
- [x] Daily Logs (my log, drafts, corrections, history, team view, working days, blockers) with permission tests and browser QA as test employee/executive.
- [x] Overview "Today's log" card; creator Operations panel; Focus "Add to today's log".
- [ ] Creator self-reports, shared Focus time, automatic Reddit/sales data, Grok log tools, log reminders, Finance creator trends: deferred.
- [ ] Real creator browser session for Daily Logs: blocked (no creator test account); backend denial covered by SQL test.

## Open
- i18n Phase B (awaiting approval): translate Tasks (Daily Schedule, Board, dialogs, Focus), Creators, Team & Access; they show English while Español is selected.
