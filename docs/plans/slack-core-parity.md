# Implement Slack core parity

Limit this plan to steps 1–4 of [the broader plan](slack-unblocking.md). Exclude all list work, including the list features previously included in step 2. Also exclude new canvas work, tab management, templates, third-party interactions, emoji management, channel administration, realtime typing, huddles and calls.

Build on main `9c8bbd3d`. Keep the existing canvas implementation. Use its document identity and access checks when a saved file opens a connected canvas.

## Delivery and implementation rules

Deliver four stages. Stage 1 comes first. Stages 2 and 3 can proceed independently after it. Stage 4 requires a working stage 3 bridge. Split stage 2 by API family and stage 4 by state family into independently verified PRs.

Apply the user-supplied Effect and poteto skills during implementation. Use poteto's Sequence Work into Verifiable Units principle. Prove each change before adding its dependents. Keep a short evidence record per PR, with the head SHA, test results and live screenshots. This document is a plan, not authorization to merge or deploy.

- Define shared requests, results and tagged errors with Effect Schema in `packages/schema`. Derive TypeScript types from schemas.
- Use `Context.Tag` services and concrete `Layer` implementations. Keep routes thin and Slack wire contracts inside the Slack adapter.
- Own browser connections and polling fibers in scoped layers. Use `Clock`, `Schedule` and Effect concurrency primitives. Retry reads with bounded backoff; retry writes only when reconciliation proves it safe.
- Add one span per exported service method and annotate non-secret identifiers. Never log credentials, message bodies or form contents.
- Follow existing services such as `ChatDrafts`. The expected `context/effect` checkout is absent in this worktree. Locate the local Effect source before introducing an unfamiliar pattern.

## 1. Make availability and action outcomes accurate

**Expected outcome.** Each control reflects what this account can do. Missing permissions, disconnected sessions and unsupported operations have distinct explanations. A card update never masquerades as a completed business action.

**Implement.**

- [ ] Extend shared chat schemas with an operation-specific availability union. Include available transport, missing scope, session required, forbidden, unsupported and temporarily unavailable states. Bind evaluations to account and resource.
- [ ] Extend `packages/chat/src/domain/capabilities.ts` for these operations. Retain unrelated provider flags until their callers migrate. Derive availability from actual grants, browser identity and resource permissions. Recheck authorization when executing.
- [ ] Add typed operation results for confirmed success, definitive rejection and unresolved delivery. Keep in-flight UI state separate. Return a reconciliation ID for unresolved writes.
- [ ] Audit existing own-app actions in `packages/slack/src/provider/slack-provider.ts`. Show success only after the owning command confirms its result. Leave third-party actions as explicit handoffs in this scope.
- [ ] Update affected controls to consume the shared result. Do not duplicate capability decisions in each component.

**Verify.** Test every availability branch, account switching and permission revocation between render and execution. In the app, disconnect the browser and verify OAuth features still work. Simulate response loss after a committed write and verify no automatic duplicate request or false success.

## 2. Complete public API features, excluding lists

**Expected outcome.** Eligible users can perform the following actions inside Avazal without opening Slack. Restricted users see the actual requirement.

| Feature | Implementation | Completion evidence |
|---|---|---|
| Profile photos | Add upload/crop/remove using `users.setPhoto` and `users.deletePhoto`. Refresh the member cache after success. | Image matches Slack after reload. Invalid images fail without replacing the current photo. |
| User groups | Add create/update/enable/disable and membership writes using `usergroups.*`. Request `usergroups:write` only when needed. Re-read membership before replacement and detect known conflicts. | Membership matches both clients. Denied roles and competing edits do not silently discard members. |
| Internal invitations | Reuse existing `conversations.invite` and the invitation dialog from every internal Add people entry. | Membership updates without duplicate invitations. Private-channel permissions are respected. |
| Slack Connect | Add listing, invite, accept, approve and decline where token type, grants and role permit. Represent pending approval separately from connected. | Controlled accounts in both organizations agree on each transition. Expired and duplicate invitations reconcile. |
| Featured workflows | Add `workflows.featured.list/add/remove/set` for channel placement. Workflow execution remains out of scope. | Selection and order survive reload in Slack and Avazal. |
| App-owned schedules | Reconcile `chat.scheduledMessages.list`, `chat.scheduleMessage` and `chat.deleteScheduledMessage` with existing schedule records. Deduplicate provider IDs. | Create, cancel and one controlled delivery agree in both clients. Slack-native drafts remain a separate source. |

Extend `slack-session.ts` for photos, `slack-admin.ts` for groups and invitations, and `slack-surfaces.ts` for featured workflows. Extend `packages/chat/src/ports/chat-provider.ts`, shared chat API contracts and thin server handlers. Keep scope changes in `packages/slack/src/auth/scopes.ts`. Existing installations need actual reauthorization; changing the scope declaration is insufficient. Connect approval may require an eligible bot token and management role. Never enable a trial implicitly.

Fix schedule pagination in `packages/slack/src/provider/writes/slack-writes.ts`. Its current listing reads one page. Preserve known thread roots and rich content when merging limited provider responses. Public scheduling currently rejects files; do not silently discard attachments or claim attachment parity. Keep `apps/server/src/worker/local-schedules.ts` from scheduling an imported provider record again.

## 3. Prove and build the local browser bridge

**Expected outcome.** A connected Slack browser session supplies a small set of missing operations. Avazal keeps working through OAuth when the browser is unavailable.

**Implement.**

- [ ] Start with an opt-in Chrome extension and desktop native-messaging host. Treat this as a feasibility spike until the following round trip passes outside DevTools.
- [ ] Read identity, discover historical thread subscriptions, mute a disposable conversation, read back, restore and read back again. Use observed contracts from [browser evidence](slack-browser-evidence.md). Do not guess authentication or private endpoints.
- [ ] Define an allowlisted operation envelope with protocol version, request ID, workspace ID, user ID and schema-validated arguments. Bind the extension connection to the authenticated Avazal account. Reject mismatched identities and origins.
- [ ] Extend `apps/desktop/src/main/ipc.ts` and shared desktop schemas with correlated request/reply contracts. Existing handlers return `void`; add explicit results and cancellation through named operations. Keep session credentials in the browser. Return typed results, never cookies, tokens, arbitrary fetch access or JavaScript execution.
- [ ] Own connection lifecycle, cancellation and timeouts in a scoped Effect service. Invalidate session-derived capabilities immediately on identity change or disconnect.
- [ ] Keep normalized private user state within the existing authenticated, encrypted storage boundary. Do not create an unauthenticated server relay. Return only data required by each operation.

**Verify.** Test two workspaces, wrong-account replies, Chrome closed, expired login, desktop relaunch, duplicate requests, malformed messages and response loss. Confirm logs contain no credentials. Measure connection startup and request overhead separately from Slack latency. If independent authentication fails, record the blocker and leave stage 4 gated. DevTools replay alone is not acceptance evidence.

## 4. Synchronize personal Slack state

**Expected outcome.** Existing followed threads, saved items and Slack drafts appear in Avazal. Supported changes reconcile with Slack without losing local edits or duplicating sends.

| Unit | Implementation details | Required proof |
|---|---|---|
| Preferences | Patch mute through observed `users.prefs.setNotifications` and timezone-auto through `users.prefs.set`. Merge returned state. | Change, reload and restore each setting. Other preferences remain unchanged. Actual timezone selection and notification schedules remain separate work. |
| Followed threads | Import `subscriptions.thread.getTimestamps`, checkpoint its cursor separately from message history, then hydrate replies through existing reads. Capture follow/unfollow and thread read/unread contracts before implementing writes. | Historical threads appear immediately. Pagination has no gaps. Stale read events cannot undo newer reads; intentional mark-unread remains a distinct operation. |
| Saved items | Extend `chat-saved.ts`, `chat-later.ts` and storage with provider identity and message/file targets. Map observed `saved`, `to_do` and `completed` states without equating them to current local states. Preserve due dates, tombstones and counts. | Save, complete, remove and reload message and file items. Prove reminders and snooze separately. Existing Avazal-only saves are not uploaded automatically. |
| Native drafts and schedules | Extend `chat-drafts.ts` and shared schemas with source, remote draft ID, destination, remote snapshot and local generation. Preserve blocks, files, attachments and thread flags. Use observed `drafts.create/update/delete`; prove listing/bootstrap before import. | Schedule, cancel into a draft with `date_scheduled=0`, edit, reload and clear. Test two editors, attachment preservation and one controlled delivery. |

Keep Avazal-owned, public app-owned and Slack-native schedules distinct. Only the owning transport edits or cancels each record. Never transfer an uncertain send to another scheduler. Draft revision timestamps are observed fields, not a proven compare-and-swap guarantee. Detect conflicts through snapshots and preserve both versions when safe convergence cannot be established.

Reuse the canvas source resolver for saved canvas files. Do not add canvas editing or list rendering to this stage.

## Verify and hand over each stage

Run focused behavior and integration tests, then the repository formatting, typecheck and test commands. Add fuzz cases for malformed payloads, Unicode, pagination, missing fields and timestamp units. Test crash recovery, stale responses, revoked access and concurrent edits.

Drive Slack and Avazal in controlled browser sessions. Verify remote state after reload rather than relying on a toast. Keep native QA separate from the user's working desktop. Save screenshots and a short recording for changed interactions.

Measure existing-screen load time on trunk before comparing the changed build. Measure new bridge overhead and time to the first synchronized page separately. Set acceptance budgets from those baseline measurements before implementation; no performance result is claimed here.

Remove each Slack handoff only after its own unit, live and performance checks pass. Keep detailed receipts in [the evidence document](slack-browser-evidence.md). Current probes prove several Slack client operations, but independent bridge authentication, thread writes, draft discovery and full conflict behavior remain unproven.
