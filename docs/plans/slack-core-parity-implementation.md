# Slack core parity status

Worktree `tab-alignment`, based on main `9c8bbd3d`. Changes are uncommitted and not deployed. The four-stage plan is not complete.

## Implemented

- Account/resource availability and fresh authorization checks. Real business actions no longer simulate success by rewriting Slack cards.
- Encrypted operation receipts prevent duplicate dispatch across response loss and reloads. Late success refreshes affected data; late rejection unlocks corrected input. Late duplicate responses cannot clear a newer request’s saved operation ID. Provider-ambiguous outcomes remain unresolved. Indexed expiry uses the existing sweep, and revocation removes private metadata.
- User-group creation, editing, membership replacement and enable/disable. Photo crop/upload/removal with bounded input validation and decoded-image disposal. Internal channel invitations deduplicate membership and read back the result.
- Featured workflow placement and ordering. Separate tenant-bound Slack Connect bot consent, invitation listing, recipient/permission review and accept/approve/decline controls. Recovery actions distinguish missing grants from temporary failures.
- Public schedule pagination and encrypted rich-content/thread metadata. A complete provider listing prunes absent records without removing schedules created during the read. Unknown sends are never transferred to another scheduler.
- Identity cache uses token hashes, a five-minute expiry, a 128-entry cap and revocation invalidation.

## Verified

- Real Slack reloads confirmed the QA user-group create/edit/member/disable cycle. The fixtures were deactivated.
- A self-message schedule survived Avazal reload, cancelled successfully and stayed absent after another reload. Slack's native Scheduled tab did not display it; public app schedules and native schedules remain distinct.
- Live workflow missing-scope and Connect missing-installation states disable unavailable actions. Connect fixtures cover exact recipient/channel/permission review, truthful outcomes, temporary failure and locked pending submission. Dark and light layouts were inspected.
- Repository formatting, knip and all 28 typecheck tasks pass. Focused tests cover tenant isolation, revocation, encrypted replay, concurrent single dispatch, expiry, malformed images, pagination loops and browser cancellation. The broad test command encounters two unrelated live AI tests without service keys; the direct chat-sync suite passed 32 tests. The server suite passed 228 tests and exposed one outdated fake-action expectation. Its corrected HTTP regression passed and verifies that rejection leaves both provider and stored cards unchanged.
- Five alternating baseline/current fixture navigation samples found no large timing regression. Ten additional navigation cycles retained the same DOM-node count with no console errors. These checks do not prove absence of heap leaks or production performance.

## Stage 4: followed threads (read import)

- `PUT /v1/chat/workspaces/:workspaceId/followed-threads` takes a complete Slack snapshot (`packages/schema/src/chat/sidebar/followed-threads.ts`, `packages/chat-sync/src/services/surfaces/chat-followed-threads.ts`). It rejects a snapshot from a different Slack member, applies `ThreadStateSet` with `source: provider`, unfollows provider-followed threads absent from the snapshot, ignores unknown conversations and queues `ChatFetchReplies` for newly followed roots. Avazal-sourced thread state is untouched.
- `apps/slack-bridge` (since removed; the desktop bridge replaced it) was the Chrome extension that reads every page of `subscriptions.thread.getTimestamps` (100 per page, 5,000 cap) inside the signed-in Slack tab and posts the snapshot with the Avazal session cookie. It never sends a partial read. Stage 3's native-messaging host is not needed for this path.
- Verified: an integration test against a real database covers import, idempotent repeat, unknown channel skip, wrong-member rejection (422) and unfollow on a later snapshot. Four extension unit tests cover the snapshot mapping, account matching, partial reads and Avazal sign-out. Repository typecheck, ultracite and knip pass.
- Live on 2026-10-29: Slack returned 2 followed threads for U0CBNGCUAKY, `limit=100` was accepted, and the branch API on 3017 imported them in 81 ms. `/v1/chat/threads` went from 0 to 2 threads. The loaded extension then synced end to end from the Slack tab in 428 ms (`following: 2, unfollowed: 0, fetching: 0`). Production distribution is undecided: a Web Store extension, or a Slack session hosted by the desktop app. Pending: Slack-side follow/unfollow/read writes, saved items, preferences and native drafts.

## Remaining gates

1. Independent browser authentication. Cookie-only extension requests fail (`not_authed`), and OAuth tokens get `not_allowed_token_type` on `subscriptions.thread.*`. Slack's web API needs the `d` cookie plus the web client token (`localConfig_v2.teams[TEAM].token`) in the form body. A live in-page check on 2026-10-29 returned `ok:true` for `auth.test`, `subscriptions.thread.getTimestamps` and `subscriptions.thread.getView` in about 100–130 ms each; cookie-only returned `not_authed`. No token value was read out of the page. The probe now runs each call in the signed-in `app.slack.com` tab via `chrome.scripting` (MAIN world), so the token never leaves that page. The probe can also be started from the Slack page (`externally_connectable` for app.slack.com and the Claude in Chrome extension). After an extension reload, a live run on 2026-10-29 as U0CBNGCUAKY went page → extension → Slack tab → native helper and completed with `threads`, count 2. That matches the two followed threads seen in the earlier DevTools replay. Browser-session authentication therefore passes this feasibility gate. Production identity binding, expiry handling and writes remain unproven. This relies on Slack's undocumented web client token; that is a product/policy decision before stage 4 ships.
2. Actual photo upload and restoration, plus Chrome file-upload access. Preview/removal cancellation is verified; replacement is not.
3. Real workflow and Connect consent, cross-organization transitions and workflow order readback. The isolated OAuth flow currently routes through the older installed callback server; it has not granted new access.
4. One controlled scheduled delivery, remaining role/concurrency scenarios, and deployment verification. Slack offers no atomic compare-and-swap for group membership or workflow ordering; preflight/readback cannot eliminate the final concurrent-write gap.

The isolated QA server uses ports 3016/3017 with workers disabled. Local migrations through 0056 are applied. Installed apps were not restarted. The shared local database lost disabled-group rows while an older worker remained active. Its adapter excludes disabled groups and its complete-snapshot projection deletes absent rows. A PostgreSQL regression reproduces that mechanism and verifies the new complete snapshot retains disabled groups. The exact live deletion was not traced to a process. Deploy the updated worker with the application.

Detailed observations and timing samples are in [browser evidence](slack-browser-evidence.md). Lists, new canvas work, third-party business actions, huddles/calls and the other explicit exclusions remain out of scope.
