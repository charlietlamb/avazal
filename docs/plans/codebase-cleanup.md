# Codebase cleanup

Full audit of `charlietlamb/avazal` from `origin/main` on 2026-11-04, one auditor per area plus a cross-cutting pass. Every finding was checked against the code; ones that could not be confirmed were dropped. Phase 2 works through this list in small batches landed straight on `main`.

## Rules for fixes

- Behaviour does not change. Each batch passes `bun run fix`, `check`, `typecheck`, `knip`, `test`, plus the integration and e2e tiers that cover it. Risky refactors without coverage get a characterisation test first.
- Compatible forever: database (no renames, drops or data-loss migrations), sealed content and encryption formats, queued job payloads, the HTTP API used by the deployed web and installed desktop apps, Slack and Google scopes.
- No visible UI or copy changes. A fix that would add or remove a toast, change copy, or move rows between filters is marked **Needs product decision** and left for Charlie.
- Work by other sessions in canvas documents, media delivery and chat sidebar membership (`packages/documents`, `apps/web/src/documents`, `packages/chat`, `packages/chat-sync`, `packages/slack`) lands last, in small steps.

Status values: `open`, `fixed <sha>`, `rejected: <reason>`, `local follow-up: <what>`, `needs product decision: <question>`.

## Result (5 November 2026)

Every finding has a status. 427 commits landed on `main` (`d552ab84..839cc848`), +33,623 / −22,414 lines; a large share of the added lines are new tests and pure file moves.

| Status | Count |
| - | - |
| Fixed (some in part; the line says which part) | 520 |
| Duplicate of another finding | 12 |
| Rejected, with reason | 11 |
| Local follow-up | 12 |
| Needs product decision | 8 |
| Deferred, with plan | 19 |

Validation on `main` at `839cc848` with the machine idle: `bun run fix` (no changes), `check`, `typecheck`, `knip` and `test` all pass; web e2e specs 07, 20 and 29 pass 25 of 26. The one failure, "conversation and thread failures can recover without leaving the view" in spec 29, also failed on `main` before the cleanup started. Integration tiers ran per package before each landing. Known flakes seen: `packages/chat` operation-journal timeout (and its leak check), `apps/server` sync-mailbox "repeated notification", and timing budgets under load. Chat e2e times out at the 10s sidebar wait when the machine is saturated (load 20 on 4 cores); it passes when idle.

New findings fixed during the work: NEW-1, a deadlock between connecting a canvas and the chat backfill on `chat_workspaces` (fixed with `FOR NO KEY UPDATE`, `packages/chat/tests/workspace-lock.integration.test.ts`); the bookmark dialog calling `window.close()` (WCS-1, lint now rejects that global); a live mail hint dropped while a thread action settled, which hid "Sync delayed" (spec 15).

### Local follow-ups

- Deploy the API from a clean `main` (`bash infra/deploy-server.sh`): server, worker and package changes landed without a deploy. No migrations were added, nothing is in `data-loss.json`, and the live-event, job payload and HTTP shapes stay compatible both ways (tests pin captured frames, dedup ids and lock ids). New optional config with defaults: `WEB_RISK_TIMEOUT` (3s), `GOOGLE_CALENDAR_REQUEST_TIMEOUT` (30s), `JEV_TIMEOUT` (15s); a malformed `JOB_TIMEOUT_SECONDS` now fails worker startup.
- DB-7: add a migration with the four indexes listed on DB-7.
- X-2: queue a contact backfill per account so stored colleague and company values for free-mail domains are recomputed.
- CTS-1: decide what `confirm` returns when a hold's write loses to expiry, and add the expire-during-confirm integration test.
- WDOC-11: run the count query on WDOC-11 against prod before narrowing `workspaceId`.
- Paper boards before code: UI-4, UI-5, WDOC-8, WDOC-13.
- Needs Docker or real Slack: INF-4 (perf lanes), INF-5 second half, INF-12 shared Slack script client.
- CTS-2, CSYNC-15, DOC-9, DOC-10, DOC-23: design calls described on each line.
- Several design specs under `apps/web/e2e/design-specs` (editor-toolbar, files-editor, document-typography, theme-shortcut, /dev/chat content) target controls that no longer exist and fail on `main`; they need updating by whoever owns those boards.

### Needs product decision

WCS-2, WMC-4, WSET-6 (duplicate toasts on chat and confirm-dialog failures), WSH-3 (command menu filters for Files and Settings places), WSH-8 (status-specific toast for link start), WML-3 (404 on send closes compose), WML-8 (mail vs chat link rules), INF-21 (docs site documents routes that don't exist). Toast questions also sit inside WCAL-1, WMC-2, WCH-2, UI-1 and X-9 (address parsing changes recipient chips).

### Deferred

Each line below in the ranked list carries its plan. Ready-made work: CHAT-25, CSYNC-21 and DB-11 splits are written and typechecked as a patch to regenerate against `main`; X-7 and DB-4 have codemods drafted. The rest (WCH-13, WCC-11, WML-7, WML-12, WML-13, WSH-11, WSH-27, UI-15, WDOC-2, WDEV-7, GOOG-9, DB-5, SRVT-12, X-20) were stopped at wrap-up or need a hook harness, a design check or Docker.

## Counts

| Area | Scope | High | Medium | Low | Total |
| - | - | - | - | - | - |
| SRV | apps/server routes, http, layers | 3 | 8 | 6 | 17 |
| WRK | apps/server worker, dev, scripts | 4 | 8 | 10 | 22 |
| SRVT | apps/server tests | 2 | 9 | 4 | 15 |
| WCH | apps/web chat | 2 | 12 | 7 | 21 |
| WCC | apps/web components/chat (root) | 2 | 8 | 13 | 23 |
| WCS | apps/web components/chat (subdirs) | 3 | 14 | 9 | 26 |
| WML | apps/web mail | 2 | 9 | 6 | 17 |
| WMC | apps/web mail components, drafts, labels | 3 | 7 | 8 | 18 |
| WCAL | apps/web calendar, tasks, contacts, objects | 2 | 6 | 14 | 22 |
| WDOC | apps/web documents | 1 | 10 | 8 | 19 |
| WSET | apps/web settings, auth, invites | 5 | 9 | 10 | 24 |
| WSH | apps/web shell, routes, lib, data, command menu | 3 | 10 | 16 | 29 |
| WDEV | apps/web dev previews | 0 | 9 | 5 | 14 |
| DSK | apps/desktop | 3 | 9 | 4 | 16 |
| UI | packages/ui | 2 | 7 | 10 | 19 |
| CHAT | packages/chat | 3 | 9 | 13 | 25 |
| CSYNC | packages/chat-sync | 4 | 8 | 9 | 21 |
| SLK | packages/slack | 1 | 8 | 7 | 16 |
| FAKE | packages/slack-fake, gmail-fake | 1 | 5 | 8 | 14 |
| GOOG | packages/gmail, google-sync, calendar | 2 | 5 | 8 | 15 |
| MAIL | packages/mail | 3 | 8 | 11 | 22 |
| CTS | packages/contacts, scheduling | 1 | 5 | 11 | 17 |
| DOC | packages/documents | 4 | 8 | 12 | 24 |
| DB | packages/db, schema | 1 | 7 | 5 | 13 |
| SEC | packages/auth, billing, crypto, keys, contract | 3 | 9 | 7 | 19 |
| JOB | packages/jobs, email, deliverability | 4 | 8 | 9 | 21 |
| AIR | packages/ai repositories, domain | 2 | 5 | 8 | 15 |
| AIS | packages/ai services, evals, tests | 2 | 6 | 9 | 17 |
| INF | ids, refs, testing, docs, infra, scripts, e2e harness | 2 | 12 | 7 | 21 |
| X | Cross-cutting duplication | 2 | 10 | 8 | 20 |
| **All** | | **72** | **248** | **262** | **582** |

## Same issue found by more than one auditor

Fix once, under the first id; the others close as duplicates.

- X-1 = CHAT-1 = MAIL-1: Postgres LISTEN hint listener never retries a failed connect. One shared retrying listener in `@avazal/db`.
- WRK-3 = SRVT-2: Gmail Pub/Sub pull acks undecodable messages without a log.
- DB-3 = SRV-4: live-event (SSE) wire format has no single schema.
- WSET-3 = WCC-2: Full sync sign-in failures swallowed.
- UI-1 = WCS-15: clipboard failures swallowed.
- WCS-5 = WCC-4: provider service name derived inline with diverging fallbacks.
- WCH-5, WSET-2, WCAL-1/2: hand-rolled optimistic updates instead of `optimisticMutation` in `data/mutate.ts`.

## Ranked list

High first, then medium, then low; within a severity, by area. `LF` marks findings whose auditor flagged a constraint (schema migration, visible UI, new infrastructure).

| Id | Severity | Finding | LF | Status |
| - | - | - | - | - |
| SRV-1 | high | Provider failures become 502 with no log, so the root cause is lost |  | fixed bc3f3879 |
| SRV-2 | high | An SSE session check fails silently when better-auth errors |  | fixed 9da95da3 |
| SRV-3 | high | An OAuth consent-refusal lookup error is swallowed with an empty catch |  | fixed 9f8c8419 |
| WRK-1 | high | AI worker does not finish jobs whose key scope was destroyed |  | fixed 19525471 |
| WRK-2 | high | Document worker logs failures without the cause |  | fixed b39a9a64 |
| WRK-3 | high | Pub/Sub pull acks undecodable Gmail notifications without logging them |  | fixed e0dce44a |
| WRK-4 | high | The dev seed reseeds the sandbox on any defect, not only on key failures |  | fixed 4e01307f |
| SRVT-1 | high | Outbox settle-grace and lease tests race the wall clock |  | fixed ba121b3b |
| SRVT-2 | high | Gmail pull silently drops and acks undecodable Pub/Sub messages |  | duplicate of WRK-3 |
| WCH-1 | high | Stored operation ids never expire, and a failed decode after a 2xx keeps the id, so later writes on that path stay blocked |  | fixed 1a861448 (partial) |
| WCH-2 | high | `openExternal` swallows permalink and link fetch failures: a blank tab opens and closes with no notice and no log | LF | fixed 716edf89 (partial) |
| WCC-1 | high | Thread mark-read is recorded as sent before it succeeds, so a failed read is never retried |  | fixed ed3c3ac4 |
| WCC-2 | high | Full sync sign-in errors are swallowed inside the mutation | LF | duplicate of WSET-3 |
| WCS-1 | high | Bookmark form calls `window.close()` on Save and Cancel |  | fixed 0d6b3749 |
| WCS-2 | high | One chat mutation failure is reported two or three times, and some failures use the success toast style | LF | needs product decision: every part removes or restyles a toast users see: inlineErrors meta on chat mutations drops the global toast, un-nesting browse/confirm/delete mutations drops the second global toast, and showChatNotice->showChatFailure changes the toast style. Should a chat failure that already shows inline (DialogFrame.Failure/OperationFailure) or its own showChatFailure toast skip the global toast, and should join/open-DM failures use the failure toast? |
| WCS-3 | high | Photo save shows "Could not prepare the photo" for a server failure on retry |  | fixed 50e7a360 |
| WML-1 | high | Removing an attachment while it is presigning brings it back and sends it |  | fixed a750f1f7 |
| WML-2 | high | Mail event catch-up failures are swallowed and never retried, so send toasts can stay on "Sending…" forever |  | fixed 51830361 |
| WMC-1 | high | Mail sidebar memo ignores the unread count it renders, so the rail's mail badge goes stale |  | fixed fec6bfd7 |
| WMC-2 | high | Workspace switch swallows the auth error and reloads anyway |  | fixed 58942c24 |
| WMC-3 | high | Drafts toggle and instructions save overwrite each other (lost update) |  | fixed ef3fbebf |
| WCAL-1 | high | Saving a list view drops errors silently and never rolls back |  | fixed 8a7b70e3 |
| WCAL-2 | high | A failed task edit's rollback wipes other edits that already saved |  | fixed fd08d34d |
| WDOC-1 | high | A failed canvas document poll unmounts the editor |  | fixed 0fd91fe3 |
| WSET-1 | high | `sectionAtPath` resolves /settings/slack-import to the Slack section |  | fixed 7c74f9e3 |
| WSET-2 | high | Slack import optimistic updates race the 2s/5s polling and never roll back |  | fixed 500204f7 |
| WSET-3 | high | Full sync button swallows desktop sign-in and turn-off failures | LF | fixed 3e645d7e |
| WSET-4 | high | Waitlist "Sign out" leaves an unhandled rejection |  | fixed f73e66bd |
| WSET-5 | high | Removing a sender rule makes the row vanish, then reappear as "Removed" |  | fixed b0c5fcf6 |
| WSH-1 | high | Device cache keeps writing after sign-out wipes it |  | fixed 7cfde0fc |
| WSH-2 | high | Signing out of one account can sign out every account when listing fails |  | fixed e734f5a3 |
| WSH-3 | high | Recent "Files" home and "Settings" places are filed under the Email filter |  | needs product decision: Recent "Files" home and Settings places show under the command menu's Email filter, not Files. Should Files home move to the Files filter and Settings places show only under "All" (matching tabGroup)? Fix ready: derive appOf from tabGroup. |
| DSK-1 | high | A single defect permanently kills an import worker lane, with nothing logged |  | fixed f69f6c82 |
| DSK-2 | high | Notification clicks and deep links do nothing when the macOS window is closed |  | fixed b1f08b97 |
| DSK-3 | high | A fresh Slack sign-in can open two sign-in sheets and orphan one |  | fixed 2b712f23 |
| UI-1 | high | Clipboard failures are swallowed at every copy call site | LF | fixed 824761d0 |
| UI-2 | high | `useShortcut` ignores Shift and Alt, so `mod+s` also fires on ⌘⇧S and `mod+enter` on ⌘⇧↵ |  | fixed ea8eaf2d |
| CHAT-1 | high | Chat hint listener stops for good after one failed reconnect |  | duplicate of X-1 |
| CHAT-2 | high | ChatOperations.execute discards causes without logging them |  | fixed b9cfb9b3 |
| CHAT-3 | high | Preference patches lose updates when they race |  | fixed c74afdf1 |
| CSYNC-1 | high | A transient history failure marks the conversation's backfill complete for good |  | fixed 215d4011 |
| CSYNC-2 | high | The membership sync race can mark a channel left and delete it |  | fixed 090e95a8 |
| CSYNC-3 | high | Webhook follow-up fetches swallow Transient, so the job succeeds and data is lost |  | fixed ee250f1a |
| CSYNC-4 | high | `catchAllCause` after a successful provider write hides defects and interrupts |  | fixed e6157cdc |
| SLK-1 | high | Thread replies fetch only the first page, capped at 15 replies for an unlisted app |  | fixed 0c201429 |
| FAKE-1 | high | Gmail fake `failNext` and `setLatency` silently miss the upload-send, batch, postmaster and web-risk paths |  | fixed 8861dcfc |
| GOOG-1 | high | A reset full calendar sync deletes every event on page 1 and refills across separate transactions |  | fixed 65572559 |
| GOOG-2 | high | Gmail retries token-refresh failures 3 times, so one call records 4 token failures |  | fixed 1b3092f8 |
| MAIL-1 | high | Hint listener dies permanently on a failed Postgres connect (and startup can hang) |  | duplicate of X-1 |
| MAIL-2 | high | Remote image and page fetches leak the HTTP response on timeout |  | fixed 70fd792a |
| MAIL-3 | high | Page titles cut off at the first apostrophe or quote |  | fixed 09d6f545 |
| CTS-1 | high | Hold state writes silently drop lost updates, so confirm can report Confirmed while the row says Expired |  | fixed 7dc0cdd5 (logging) + local follow-up |
| DOC-1 | high | Background refresh failures mark bindings unavailable without logging |  | fixed 9b3209a5 |
| DOC-2 | high | Reconcile failures are swallowed into "unknown" with no log |  | fixed 9b3209a5 |
| DOC-3 | high | Documents.list hides connected documents on any access failure without logging |  | fixed 9b3209a5 |
| DOC-4 | high | Transient errors while authorizing a queued publish fail it permanently |  | fixed 249d6bd7 |
| DB-1 | high | pg Pool has no `error` listener, so an idle-connection drop can crash the server process |  | fixed 12adad17 |
| SEC-1 | high | A single DB defect permanently kills the Keyring's background sweep and flush fiber |  | fixed 6921b778 |
| SEC-2 | high | The membership advisory-lock transaction holds a pool connection while it needs more connections and an outbound HTTP call |  | fixed 6e2c54a0 |
| SEC-3 | high | Concurrent auto-join claims die with a unique-violation defect instead of returning DomainTaken |  | fixed eb071d8f |
| JOB-1 | high | Deferred jobs ignore the requested delay on every third deferral (FIFO main queue) |  | fixed ebd9662c |
| JOB-2 | high | Web Risk counts any non-2xx response as "safe" and caches it for 5 minutes |  | fixed 53945865 |
| JOB-3 | high | Email failure logs put the recipient address and the raw provider error in the log message, past the redacting logger |  | fixed 876c1f42 |
| JOB-4 | high | Web Risk HTTP call has no timeout and sits on the send path |  | fixed 53945865 |
| AIR-1 | high | Draft writers take row locks in opposite orders, so concurrent writes can deadlock |  | fixed 8c4f9a79 |
| AIR-2 | high | Every inbox load runs N+1 spam lookups with unbounded concurrency, which can drain the DB pool |  | fixed 943e2760 |
| AIS-1 | high | SendAs alias lookup failures are swallowed with no log, in three copies |  | fixed 482e5097 |
| AIS-2 | high | Smart label create/update fails after commit and makes up to 5,000 SQS sends inside the request |  | fixed 6f5f5b1f |
| INF-1 | high | ObjectRefs.search drops a timed-out kind with no log |  | fixed c2536718 |
| INF-2 | high | e2e and perf cleanup traps expand an empty `PIDS` array under `set -u` |  | fixed aa6f97d4 |
| X-1 | high | Postgres LISTEN hint listener copied into chat and mail; a failed connect becomes a defect that is never retried |  | fixed 14340c62 |
| X-2 | high | Free-mail domain list and email-domain parsing duplicated and diverging; contacts treats gmx/yahoo.co.uk/outlook.de users as same-company colleagues |  | fixed 749d131e |
| SRV-4 | medium | The SSE wire contract is not shared: the server encodes with ad-hoc JSON and the web keeps its own copy |  | duplicate of DB-3 |
| SRV-5 | medium | The thread-detail handler builds the view in the route |  | fixed 27a66928 |
| SRV-6 | medium | Calendar event detail does attendee filtering and response shaping in the route |  | fixed 0c63ff4c |
| SRV-7 | medium | The mail reimport rule and job enqueue live in the route |  | fixed 66f43e84 |
| SRV-8 | medium | The sending-health routes orchestrate services and call a repository directly |  | fixed 8ccc9082 |
| SRV-9 | medium | Raw Drizzle SQL in apps/server adapters and the change-requests service |  | fixed 93b08f6c |
| SRV-10 | medium | Slack scope-string parsing is copied in four places with different separators |  | duplicate of X-5 |
| SRV-11 | medium | HTTP error helpers are owned by mail/ but used across features, and NotFound helpers are duplicated |  | fixed bc3f3879 |
| WRK-5 | medium | One failing sweeper stops the outbox and people sweeps |  | fixed 51200957 |
| WRK-6 | medium | Five copies of the "fake + Bun.serve control server" harness in scripts |  | fixed 10b63d0a |
| WRK-7 | medium | Perf push and sync lanes share about 85 lines of bash setup |  | fixed 24de0e8b |
| WRK-8 | medium | The Slack diagnostic script reads the Slack API without a schema and outside Config |  | fixed 955da9d2 |
| WRK-9 | medium | The "keep running unless interrupted" cause handler is written twice in the worker |  | fixed b39a9a64 |
| WRK-10 | medium | `perf/push-signer.ts` copies the testing PubSubSigner |  | fixed da7b70c3 |
| WRK-11 | medium | The Gmail OAuth link flow is copied into perf scripts |  | fixed 162412c5 |
| WRK-12 | medium | The seed MIME builder hand-writes the Gmail `MessagePart` type and decodes its own in-memory value |  | fixed 7ca38bc0 |
| SRVT-3 | medium | Leaving a workspace never tests that the member's Slack accounts are disconnected |  | fixed e52ace4c |
| SRVT-4 | medium | Chat link rejection mapping has no test anywhere |  | fixed 7c19853d |
| SRVT-5 | medium | Wall-clock latency budgets asserted inside integration tests |  | fixed bcb758e1 |
| SRVT-6 | medium | `eventually` / `wait` are hand-rolled and copied across packages |  | fixed 9f45b9ed |
| SRVT-7 | medium | The "unused push verifier" API harness is rebuilt in six files |  | fixed 2585a7f5 |
| SRVT-8 | medium | Browser-session bootstrapping and origin constants are copied into ~20 files |  | fixed 2e65f4b9 |
| SRVT-9 | medium | `signUpWithSession` throws away the Member, so ~10 files re-query it by email |  | fixed 16b4cbff |
| SRVT-10 | medium | Gmail mailbox-row seeding is duplicated instead of living in packages/testing |  | fixed 16b4cbff |
| SRVT-11 | medium | SSE readers are hand-rolled three times and leak on timeout |  | fixed e0dc0ede |
| WCH-3 | medium | When one member-resolve chunk fails, `createMemberResolver` un-marks every id for the workspace, including chunks that succeeded |  | fixed 4c28081f |
| WCH-4 | medium | Chat SSE payloads (hint, presence, typing) have a schema only on the web side; the server writes them as untyped JSON |  | duplicate of DB-3 |
| WCH-5 | medium | Optimistic cancel/snapshot/rollback is hand-rolled four times although `optimisticMutation` exists, and its generic helpers live in a bookmark module |  | fixed a415d68d |
| WCH-6 | medium | Landing a delivered outbox entry is duplicated, and `useDeliveryConfirmation` reruns its effect on every render |  | fixed a60e00f9 |
| WCH-7 | medium | Canvas and list tab prefetch is implemented twice |  | fixed bd490e19 |
| WCH-8 | medium | The EventSource reconnect loop is copied from mail |  | fixed f5d81469 |
| WCH-9 | medium | Request payloads that already have schemas are encoded by hand |  | fixed e6c09c86 |
| WCH-10 | medium | `video-preferences` hand-rolls JSON.parse with an `as` cast and field checks, although `storedSchema` exists |  | fixed 1724dfb6 |
| WCH-11 | medium | Full `ChatMessage` and `ChatFile` literals are copied in four places |  | fixed 939db17e |
| WCH-12 | medium | "Plain string → one-section RichText" is reimplemented in four modules |  | fixed dbdd2dbd |
| WCH-13 | medium | The `chat/` logic layer depends on `components/`, and some of it renders JSX |  | deferred: crosses components/chat (WCC/WCS): moving chat-toasts (23 importers), chat-menu-items, use-directory-data (11 importers) and ComposerContextValue is a ~40-file move in the contended chat UI; no behaviour gain. Better done by the components/chat owner in one pass |
| WCH-14 | medium | `chat-http.json` plus per-module `decodeUnknownSync` constants duplicates `lib/api.requestJson` |  | fixed a280a2ab |
| WCC-3 | medium | The pending-message id prefix `"pending:"` is redeclared outside the outbox module |  | fixed a121dcdb |
| WCC-4 | medium | `capabilities?.linkOut?.label ?? <fallback>` is repeated about 20 times with three different fallbacks, and one copy hard-codes "Slack" |  | fixed 6361a7c6 |
| WCC-5 | medium | The home-screen tab bar wrapper is copy-pasted into five screens |  | fixed 9c349a71 |
| WCC-6 | medium | `ChatSourceMark` and `MessageSourceMark` are near-duplicate components |  | fixed ccb95a51 |
| WCC-7 | medium | The "file kind from a ChatFile" lookup and `fileTitle` are rebuilt inline at each use site |  | fixed 5bf0ea28 |
| WCC-8 | medium | The plain-text RichText constructor is duplicated across the app, and `legacy-card-fields.ts` holds an unreachable branch |  | fixed b6698f27 |
| WCC-9 | medium | Ad hoc query keys and a raw fetch live in component hooks, outside `chatKeys` |  | fixed 71de046d |
| WCC-10 | medium | `useSidebarGroups` reads `Date.now()` during render instead of the directory's `now` |  | fixed 1d011202 |
| WCS-4 | medium | Two different `externalOrg`/`isExternal` implementations, plus a duplicate of `isInvitable` |  | fixed 52acc393 (partial) |
| WCS-5 | medium | The provider-name fallback is copied 9 times, `useServiceName` exists in the wrong file, and generic flows hard-code "Slack" |  | duplicate of WCC-4 |
| WCS-6 | medium | Two parallel "join channel" mutations with different cache invalidation |  | fixed edc8a765 (partial) |
| WCS-7 | medium | `new-message-store` hand-rolls an external store that `lib/external-store` already provides, and `src/chat` imports it from components |  | fixed ac596de9 |
| WCS-8 | medium | Directory query hooks are bypassed by hand-built queries |  | fixed 1e488956 |
| WCS-9 | medium | The SVG icon factory is copied into 5 chat icon modules, with identical glyphs defined more than once |  | fixed 4e949bf1 |
| WCS-10 | medium | Combobox arrow-key cursor logic is written three times |  | fixed 73ce916f |
| WCS-11 | medium | The "edit profile / set status" dialog pair is wired three times |  | fixed 86e03714 (partial) |
| WCS-12 | medium | The "Open in <provider> ↗" button is implemented three times |  | fixed dff2c48f (partial) |
| WCS-13 | medium | Chat field styles live in `channels/` and the labelled-field markup is repeated about 12 times |  | fixed ff4d07b6 |
| WCS-14 | medium | No chat navigate helper, so `navigate({ to: ".", search }).catch(() => undefined)` is repeated 19 times |  | fixed 05627fa9 (partial) |
| WCS-15 | medium | Copy-to-clipboard failures are swallowed at every call site |  | duplicate of UI-1 |
| WCS-16 | medium | Domain logic and data hooks live under components, and `src/chat` imports them |  | fixed a161c4aa |
| WCS-17 | medium | "Add reaction from picker" logic is duplicated between the hover bar and the reaction pills |  | fixed f7c52f06 |
| WML-3 | medium | A 404 when sending a composed draft is treated as a successful send | LF | needs product decision: removing the NotFound swallow would show "This draft is gone." instead of closing compose (visible flow change); also may be deliberate idempotency for a retried send whose first response was lost. Should a 404 on send keep compose open with that notice? |
| WML-4 | medium | Web address parsing duplicates @avazal/schema/recipient with different rules, plus four overlapping "display name" helpers |  | fixed 305f127e (partial) |
| WML-5 | medium | Chat copies the mail EventSource reconnect and cursor catch-up loop and imports its backoff from mail |  | fixed c8e0aa0f (partial) |
| WML-6 | medium | Generic file-name helper lives in mail compose code and is re-wrapped across chat |  | fixed 220391a1 |
| WML-7 | medium | Upload XHR and blob download are hand-rolled in parallel copies; the upload error is an ad hoc Error subclass |  | deferred: crosses WCH (chat postForm) and documents (download-markdown lands last); also making putToBucket reject with ApiError would turn a bucket 404 into "This draft is gone." copy via composeProblem, so it needs that guarded first |
| WML-8 | medium | Two plain-text linkifiers with different rules (mail vs chat) |  | needs product decision: unifying the mail and chat linkifiers changes visible link boundaries and schemes in one of them; which rules should win (mail bracket balancing + http:// vs chat new URL + https://)? |
| WML-9 | medium | Holds and meeting endpoints skip schema encoding and hand-write a partial error schema |  | fixed 16f3db6e |
| WML-10 | medium | Compose saver re-implements the draft autosave debounce and serial-queue machinery |  | fixed feef1cfd (partial) |
| WML-11 | medium | Importing-status set and typical-reply rounding duplicated within mail |  | fixed be12d9b3 |
| WMC-4 | medium | A failed label delete is reported twice, and the toast's Retry deletes outside the dialog | LF | needs product decision: INLINE_ERRORS on label delete removes the duplicate error toast (and its Retry that deletes outside the dialog). OK to drop the toast and keep only the dialog's inline failure? |
| WMC-5 | medium | The AI settings query is defined in a hook, outside settings queries, and is never warmed |  | fixed ef3fbebf |
| WMC-6 | medium | Drafts and labels copy the settings scaffolding (leave guard, save frame, loading branch) |  | fixed fa644267 (partial) |
| WMC-7 | medium | Three mail row types copy the same name/subject/preview face |  | fixed 28b9e47c |
| WMC-8 | medium | App-wide modules live under components/mail |  | fixed 21fc4d6b (partial) |
| WMC-10 | medium | RecipientRow re-implements ComposeField and FIELD_LABEL |  | fixed 9ad3d589 |
| WMC-11 | medium | MessageExpanded and MessageSolo duplicate the message header |  | fixed cba68231 |
| WCAL-3 | medium | A task item pane shows a skeleton forever when lists are disabled |  | fixed d7435a0e |
| WCAL-4 | medium | Optimistic calendar writes skip cancelQueries, so in-flight fetches overwrite them |  | fixed 62a37a7e |
| WCAL-5 | medium | Calendar list polls every second with no end |  | fixed 7d8f1f6b |
| WCAL-6 | medium | contacts-api duplicates requestJson and mixes four responsibilities |  | fixed 3386702c |
| WCAL-7 | medium | Task date helpers hand-roll what zoned-time already provides |  | fixed f436a778 |
| WCAL-8 | medium | Untested ref batcher mixed in with the query factories |  | fixed 30cb42c4 |
| WDOC-2 | medium | Slack token labels start member lookups during render, and the profile queries fetch the same members again |  | deferred: Re-checked, still applies (labels.member fires memberResolverFor during render; SlackDocumentDirectory also loads the same ids via profileQuery). Fix needs SlackDocumentDirectory around the two readers that lack one (objects/object-pane.tsx, documents/document-revision-preview.tsx, crosses objects) plus a render-level characterisation test (one lookup per unknown <@U…>); apps/web has no React render harness for documents yet, so not done blind in this pass |
| WDOC-3 | medium | Slack sync status rules are inline component logic and repeat the hook's conflict rule |  | rejected: already fixed on main: document-sync-status.tsx and use-document-publish.ts were replaced by the tagged CanvasSyncState (4f163d00); the conflict rule is computed once in useCanvasSync. The short remaining let-cascade in use-canvas-live.ts is the canvas session's active code |
| WDOC-4 | medium | Local save status and `saved` are built separately in native and canvas documents |  | rejected: already fixed on main: connected canvas no longer builds a local status chain; `saved` is built once in useCanvasLive and NativeDocument builds its status once |
| WDOC-5 | medium | Retry rules are copied instead of shared |  | fixed 583d7c6d |
| WDOC-6 | medium | Document query keys are built inline outside the key factory |  | fixed 583d7c6d |
| WDOC-7 | medium | `file-properties-dialog.tsx` is over 200 lines and handles queries, mutations, cache writes, the form and layout |  | fixed 78c4315c |
| WDOC-8 | medium | Native `<select>` and ad hoc error and input styling in document dialogs | LF | local follow-up: Re-checked: native <select> folder picker, text-destructive error line in file-properties-dialog.tsx and document-conflict.tsx, raw <input> in editor-link-dialog.tsx (now on FormDialog) still present. Visible change: draw SelectField / DialogFrame.Failure / Input on the Paper board, then swap in code (also UI-4) |
| WDOC-9 | medium | The `.md` download helper copies the mail attachment helper and revokes the blob URL synchronously |  | fixed 9c146111 |
| WDOC-10 | medium | Five copies of the `closest()` helper for click targets |  | fixed ed892fa6 |
| WDOC-11 | medium | `DocumentSource.workspaceId` is a plain string, so the web re-validates it | LF | local follow-up: Narrowing DocumentSource.workspaceId to ChatWorkspaceId is wire-compatible but the web would fail to decode a whole Document if any binding holds a non-chws_ value. Run on prod: select count(*) from document_bindings where workspace_id is not null and workspace_id not like 'chws\_%'; if 0, change packages/schema/src/documents.ts:53 to Schema.optional(ChatWorkspaceId), type SlackDocumentDirectory's prop as ChatWorkspaceId / undefined and delete isWorkspaceId |
| WSET-6 | medium | Confirm-dialog actions report the same failure twice (inline and toast) | LF | needs product decision: Removing the duplicate toast on disconnect / remove member / reset sidebar (INLINE_ERRORS) changes visible toasts. OK to drop the toast and keep only the inline confirm-dialog error? |
| WSET-7 | medium | Rows wrap the parent's `mutateAsync` in a second `useMutation` |  | fixed 234cd56d |
| WSET-8 | medium | Form saves bypass TanStack Query and keep their results in ad hoc state |  | fixed 1d27b398 |
| WSET-9 | medium | The save-button block is duplicated between the scheduling form and the inline text forms |  | fixed a4d287cc |
| WSET-10 | medium | `useConnectResult` and `usePermissionResult` are near-identical |  | fixed dfd955dd |
| WSET-11 | medium | `Notice` empty-state component is copy-pasted |  | fixed 2585bc6b |
| WSET-12 | medium | `refreshDesktopImport` duplicates the chat module, and the sync-end effect copies `settled` |  | fixed 500204f7 |
| WSET-13 | medium | Postmaster verification polls with `setInterval` and writes a ref during render |  | fixed d0b56c1c |
| WSET-14 | medium | Sending-health busy/failed flags are threaded as booleans through three components |  | fixed 931ae32a |
| WSH-4 | medium | Desktop notify call has no rejection handler |  | fixed b403acc9 |
| WSH-5 | medium | Tab-to-route mapping is written three times, with different "already here" checks |  | fixed c79e53ae |
| WSH-6 | medium | Session and access responses are decoded by hand, and get-session has no tests |  | fixed 96799b06 |
| WSH-7 | medium | Desktop handoff trusts the `/oauth2/link` response type and then navigates to it |  | fixed c6938326 |
| WSH-8 | medium | `startLinkHop` re-implements `requestJson` and loses the error status |  | needs product decision: Using requestJson in startLinkHop makes a failed link-ticket request show the status-specific toast (sign in again on 401, rate limit on 429, server copy on 5xx) instead of "Something went wrong". Should it? |
| WSH-9 | medium | Chat attention rule is duplicated between the dock badge and the tab indicator |  | fixed dfc3b184 |
| WSH-10 | medium | Inbox cache data is cast in three places, and key-prefix matching is written by hand |  | fixed fb634bf9 |
| WSH-11 | medium | The global query client imports chat feature modules |  | deferred: crosses WCH: needs onNotFound/unconfirmed meta on every workspace-scoped chat query factory and the composer mutation |
| WSH-12 | medium | The /files loader re-warms every document on each in-route navigation |  | fixed d161b524 |
| WSH-13 | medium | tab-store's blank-tab, filling and pending state machine has no tests |  | fixed e9ca3833 |
| WDEV-1 | medium | Dialog preview hard-codes confirm copy that has drifted from production |  | fixed ebf7f8d8 |
| WDEV-2 | medium | Sending-health preview re-implements the production section body |  | fixed c6a770a1 |
| WDEV-3 | medium | Mail inbox and thread fixture logic is duplicated between `mail-fixtures.ts` and `design-preview.ts` |  | fixed 160422ec |
| WDEV-4 | medium | Chat surfaces fixture re-creates `@avazal/testing` surfaces with conflicting IDs and content |  | fixed 3f12032e |
| WDEV-5 | medium | The shared chat board is rebuilt in seven modules |  | fixed 9c7d26f9 |
| WDEV-6 | medium | Fixture `draftSummary` duplicates the server's, with different gap counting |  | fixed d0af7b66 |
| WDEV-7 | medium | Mail fixtures and the server dev seed hand-maintain the same scenario corpus |  | deferred: the two corpora use different time models (relative ago vs fixed clock), message ids, message counts and addresses that ~20 unit, e2e and server integration tests assert on; consolidating needs a dedicated pass choosing one address set |
| WDEV-8 | medium | The preview-state toolbar is copy-pasted four times |  | fixed 4ca4141a |
| WDEV-9 | medium | Query-cache seeding is repeated about ten times, and one seed never turns off fetching |  | fixed c9c5d574 |
| DSK-4 | medium | The Slack sign-in promise never settles if minting the token rejects |  | fixed 5dadbf40 |
| DSK-5 | medium | Slack sign-in and update failures are swallowed with no log |  | fixed a7a8d1a7 |
| DSK-6 | medium | The cookie jar is not flushed on quit, and write or decrypt failures are silent |  | fixed 1b49b8d7 |
| DSK-7 | medium | deviceCacheKey can mint two keys concurrently and regenerates the key on any decrypt error |  | fixed 5bb834b6 |
| DSK-8 | medium | Slack auth error codes and the response envelope are copied from packages/slack |  | fixed 58416c47 |
| DSK-9 | medium | Three API clients each hand-roll cookie, electron-origin and Set-Cookie handling |  | fixed 8650e843 |
| DSK-10 | medium | External JSON is cast with `as` instead of decoded with Schema |  | fixed b56a37af |
| DSK-11 | medium | An old token fetch can answer a new caller after `tokens.clear()` |  | fixed 2b712f23 |
| DSK-12 | medium | The Slack session, token and sign-in logic has no tests |  | fixed 494a3223 |
| UI-3 | medium | Three apps/web dialogs re-implement `FormDialog` |  | fixed e1b11d59 |
| UI-4 | medium | Document dialogs bypass `useAppForm` fields and use a native `<select>` | LF | local follow-up: switching file-properties/editor-link dialogs to useAppForm fields and replacing the native <select> changes the look; needs a Paper board check first, then the code change |
| UI-5 | medium | Two parallel dialog primitives (shadcn `BaseDialog`/`FormDialog` vs `DialogFrame`) | LF | local follow-up: porting the 5 BaseDialog users to DialogFrame (then deleting base-dialog/form-dialog) is visible; redraw boards first per AGENTS.md |
| UI-6 | medium | Contact card and shortcuts sheet duplicate the same side-sheet frame |  | fixed e41e962a |
| UI-7 | medium | `Sidebar` and `SidebarMenuButton` carry dead shadcn modes; every consumer passes the same three props |  | fixed 21e0ea87 |
| UI-8 | medium | Dead form components registered in `useAppForm` (and the boolean props they carry) |  | fixed 7ddabb96 |
| UI-9 | medium | knip cannot see unused code in packages/ui |  | fixed 80bab97b |
| CHAT-4 | medium | Pinned and conversation-member reads skip the membership check |  | fixed d8069ef1 |
| CHAT-5 | medium | Message pages leave out huddle participants and inviters from `members` |  | fixed 3a90400f |
| CHAT-6 | medium | The chat_events NOTIFY payload is built without a schema |  | fixed 3a90400f |
| CHAT-7 | medium | ChatBotGrants.link parses Slack auth account IDs itself |  | fixed 0daf16e4 |
| CHAT-8 | medium | The file search query is written twice |  | fixed 93b4722f |
| CHAT-9 | medium | The "shows in channel" rule is repeated four times |  | fixed d8069ef1 |
| CHAT-10 | medium | The "live membership" predicate is rewritten in seven places |  | fixed d8069ef1 |
| CHAT-11 | medium | The human-member count is written twice, once with hard-coded kinds |  | fixed 3a90400f |
| CHAT-12 | medium | chat-object-kind casts DB rows with `as` and imports a service into a repository |  | fixed 6e1c9f68 |
| CSYNC-5 | medium | Provider search errors bypass reconnect handling and are never logged |  | fixed 31385545 |
| CSYNC-6 | medium | An import batch with `hasMore` but no readable messages completes the backfill |  | fixed 04cb0b26 |
| CSYNC-7 | medium | A failed prune in the sweep blocks every recovery enqueue |  | fixed 38d1fb7a |
| CSYNC-8 | medium | Search seed and window loops throw away completed progress on a mid-loop failure |  | fixed fd0dbe9f |
| CSYNC-9 | medium | Slack-specific runtime imports are declared as a devDependency | LF | fixed 29faf96f |
| CSYNC-10 | medium | Slack timestamp helpers are re-implemented with float math |  | fixed 075ba7b8 |
| CSYNC-11 | medium | ProviderAccess and WriteContext duplicate token and session resolution |  | fixed 5f666780 |
| CSYNC-12 | medium | SQL lives in orchestration services, with mixed Effect.promise and tracedQuery |  | fixed 7372e06e |
| SLK-2 | medium | Signed deliveries and known events that fail to decode are dropped without a log |  | fixed fab62b92 |
| SLK-3 | medium | An HTTP 200 `ratelimited` body neither penalizes the bucket nor retries |  | fixed af90b3f7 |
| SLK-4 | medium | `updateTask` reports "no longer in the list" after a successful write on large lists |  | fixed a155cb17 |
| SLK-5 | medium | HTTP calls outside `SlackWire` have no timeout |  | fixed 6ab44cbd |
| SLK-6 | medium | OAuth path re-implements the wire and duplicates the identity lookup |  | fixed 70316b9f |
| SLK-7 | medium | Desktop duplicates Slack error classification instead of importing it |  | fixed 58416c47 |
| SLK-8 | medium | Desktop `collectPages` reports a repeated cursor as a complete listing |  | fixed 6f4a5736 |
| SLK-9 | medium | The session `call` signature is redeclared in four modules |  | fixed acbe205c |
| FAKE-2 | medium | Server plumbing duplicated between the two fakes |  | fixed b7cbce0e |
| FAKE-3 | medium | The fakes hand-write wire types that the client packages already define as schemas, and no hermetic test ties them together | LF | fixed 3382ad6a |
| FAKE-4 | medium | Slack fake re-implements request signing that `@avazal/slack/signature` already exports | LF | fixed 3382ad6a |
| FAKE-5 | medium | Request bodies parsed with `as` casts and no schema; bad input crashes the handler with a non-Google 500 |  | fixed 6071a934 |
| FAKE-6 | medium | Delivery failures swallowed with `.catch(() => undefined)` |  | fixed 30e499f0 |
| GOOG-3 | medium | A full calendar listing recomputes its time window on every page |  | fixed 65572559 |
| GOOG-4 | medium | `extendWindows` clears cursors outside the account's job group, so a running sync can overwrite the clear |  | fixed 558a0de0 |
| GOOG-5 | medium | Rate-limit and error-body classification is copied three times, with different reason sets |  | fixed f281167a |
| GOOG-6 | medium | Request timeout lives in Gmail only; Calendar and Postmaster requests can hang indefinitely |  | fixed 32b72b2a |
| GOOG-7 | medium | Transport and decode failures drop their cause without a log |  | fixed 121df0ff |
| MAIL-4 | medium | Postgres LISTEN loop is copy-pasted between mail-hints and chat-hints |  | duplicate of X-1 |
| MAIL-5 | medium | Hint payloads on the mail_events channel have no shared schema, and decode failures are silent |  | fixed 9a2fd41e |
| MAIL-6 | medium | AccountHooks promise bridge duplicated between mail and server, and the adapter lives in a service file |  | fixed 9b2b2724 |
| MAIL-7 | medium | Upload URL path hard-coded in the service, duplicating the HTTP API route |  | fixed 050f8fb5 |
| MAIL-8 | medium | Inline provider-label SQL bypasses the provider-labels helpers |  | fixed 791e6b97 |
| MAIL-9 | medium | Hand-rolled JSON.parse and type narrowing for CleanShot page data |  | fixed 09d6f545 |
| MAIL-10 | medium | Two different `ProviderError` types with the same name |  | fixed 138319a8 |
| MAIL-11 | medium | Viewer ownership predicate re-implemented outside viewer.ts |  | fixed 791e6b97 |
| CTS-2 | medium | Calendar sealed-table definitions live in contacts, so calendar depends on contacts for its own tables |  | local follow-up: move sealed-calendar.ts to packages/calendar after breaking calendar->contacts ContactJobs edge with a calendar-owned port provided in server wiring; crosses calendar and apps/server crypto registry |
| CTS-3 | medium | Contact-thread query duplicated between recentThreads and latestThreads |  | fixed 37d2723b |
| CTS-4 | medium | addressesOf duplicates contactAddresses |  | fixed 37d2723b |
| CTS-5 | medium | The "contacts changed" pg_notify payload is hand-built JSON with no shared schema |  | rejected: already fixed on main by MAIL-5 (9a2fd41e, @avazal/mail/hint-payload); notifyContactsChanged now encodes with it |
| CTS-6 | medium | Calendar-account lookup repeated in three scheduling services and kept in calendar-busy.ts |  | fixed 7dc0cdd5 |
| DOC-5 | medium | Root cause dropped on every database and content-store failure |  | fixed 7dbc699a |
| DOC-6 | medium | Each draft autosave, refresh and restore repeats the remote source-access check |  | fixed 8d1dba16 |
| DOC-7 | medium | Promise.all inside databaseCall in Documents.list |  | fixed 85b7e3c7 |
| DOC-8 | medium | Object-key formats built in two places |  | fixed a61e4226 |
| DOC-9 | medium | Connected-document visibility rule differs between object refs and Documents | LF | local follow-up: Re-checked: refs (document-object-kind.ts canSee: chat account in workspace + conversation membership, SQL) and Documents.list/read (DocumentSourceAccess.check: Slack identity + scope + live slack.access) still apply different rules, so a pill can resolve a title the viewer then 404s on. Product must agree the intended rule before refs change; then extract canSee to repositories/document-visibility.ts and pre-filter repo.bindings/list with it. Needs a characterisation test (ref resolve vs Documents.read for a viewer outside the conversation). |
| DOC-10 | medium | Content uploaded before the transaction leaves orphaned blobs on every conflict | LF | local follow-up: Re-checked: prepare() still uploads the sealed body before the conditional DB write; stale autosaves, import races, connect dedupe and finish early-return leave unreferenced org/*/documents/*/revisions/*/body.enc objects. Needs either a scheduled sweep (keys older than 1h with no document_revision row) or a delete on DocumentContentStore plus Effect.onError on DocumentConflict. New infra/job, so not done here. |
| DOC-11 | medium | recover logs that reconciliation is needed but drops the cause |  | fixed 9b3209a5 |
| DOC-12 | medium | Rejected publish steps are not logged |  | fixed 9b3209a5 |
| DB-2 | medium | Viewer `timeZone` fields are bare `Schema.String`; an unknown zone produces NaN ramp math and silently drops the warm-up pace warning |  | fixed 1e4d9389 |
| DB-3 | medium | The chat SSE wire contract is defined three times, and the shared `ChatHint` schema does not match what is sent |  | fixed 972b1ba6 |
| DB-4 | medium | The mail event payload contract lives in packages/mail; the HTTP page and the `mail_events.payload` column are untyped, and the web client re-declares a slice |  | deferred: wrap-up requested before start; codemod ready (scratchpad/sws/move-imports.py, scratchpad/sws/mail-events.ts); web must keep outbox.updated built from OutboxUpdate.fields (MailEvent variant lacks `error`) and omit accountId from thread.action_failed to keep mail-feed.test passing; event-feed should keep spreading raw payload |
| DB-5 | medium | Mail account status tags are listed twice, and the mailbox HTTP contracts type `status` as a bare string |  | deferred: depends on DB-4; keep wire status Schema.String, move MailAccountStatusTag next to MailAccountStatus and key transitions `satisfies` by it |
| DB-6 | medium | Web API clients re-declare request/response schemas that packages/schema already defines |  | fixed 9ec77a9f |
| DB-7 | medium | Missing indexes for hot queries (Local follow-up: needs a new migration) | LF | local follow-up: add a new migration (never edit applied ones) with: CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_outbox_source_idx ON mail_outbox (source, source_id, created_at DESC); CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_messages_account_date_idx ON mail_messages (account_id, internal_date DESC); CREATE INDEX CONCURRENTLY IF NOT EXISTS smart_label_overrides_account_sender_idx ON smart_label_overrides (account_id, sender_lookup); CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_drafts_account_idx ON mail_drafts (account_id); plus matching index() entries in the drizzle tables; verify with EXPLAIN on a seeded DB |
| DB-8 | medium | `mail_classifications.labels` is untyped jsonb and is read back with an `as` cast |  | fixed 7410b57f |
| SEC-4 | medium | SealedTables.seal throws KeyDestroyed as an untyped defect and puts the scope in `keyId` |  | fixed 695fca27 |
| SEC-5 | medium | The envelope and lookup byte layout is hard-coded a second time in the SQL reseal code |  | fixed b47495b2 |
| SEC-6 | medium | KeyRotation reseals through hand-written async loops inside Effect.promise |  | fixed cfa2c3ef |
| SEC-7 | medium | Every rotation step loads every retired key in the database to inspect one key |  | fixed cfa2c3ef |
| SEC-8 | medium | Slack OAuth effects run on a bare default runtime, outside the app's redacting logger and tracer |  | fixed ab478b43 |
| SEC-9 | medium | AutumnBilling's `unconfigured` service duplicates `BillingOff` |  | fixed 13d60306 |
| SEC-10 | medium | auth.ts (352 lines) mixes provider config, hooks, raw session SQL and workspace branding |  | fixed 6e2c54a0 |
| SEC-11 | medium | `readRefreshToken` returns errors as values and drops their cause |  | fixed 4b992862 |
| SEC-12 | medium | desktop-link parses its stored ticket and the internal link response without a guard or schema |  | fixed 03cb13ce |
| JOB-5 | medium | Sending-health "changed" detection reads the previous state outside the write transaction |  | fixed 987132fd |
| JOB-6 | medium | Web Risk cache grows without bound and copies the whole map on every lookup |  | fixed 53945865 |
| JOB-7 | medium | Web Risk failure log can contain the user's draft links |  | fixed 53945865 |
| JOB-8 | medium | Email service has an `unknown` error channel |  | fixed 876c1f42 |
| JOB-9 | medium | `check-domain` script copies the DNS gather loop from SendingHealth |  | fixed 987132fd |
| JOB-10 | medium | Ramp history is computed for every mailbox even when warm-up is off, with one query per outbox entry |  | fixed 987132fd |
| JOB-11 | medium | `JOB_TIMEOUT_SECONDS` is read outside the queue config and invalid values are silently swallowed |  | fixed 061079f0 |
| JOB-12 | medium | `Envelope.delaySeconds` is silently dropped on FIFO queues |  | fixed ebd9662c |
| AIR-3 | medium | Keyring and KMS sealing runs inside DB transactions while the account row lock is held |  | fixed 8c4f9a79 |
| AIR-4 | medium | Classification rows read from jsonb/text columns are cast with `as`, not decoded |  | fixed ae794c29 |
| AIR-5 | medium | Business rules for spam rescue live in the AiStore repository |  | fixed 943e2760 |
| AIR-6 | medium | Four stores in this package re-implement the traced `Effect.promise` helper that chat already has |  | fixed 6e1c9f68 |
| AIR-7 | medium | Gmail label predicates are hand-written SQL while `@avazal/mail/provider-labels` has helpers for them |  | fixed 978b228b |
| AIS-3 | medium | The pipeline test harness re-implements the AI worker and skips `classifyAttempt` |  | fixed f36ab2e7 |
| AIS-4 | medium | Hand-rolled `eventually`/`wait` polling loop is duplicated across packages |  | rejected: already fixed on main (9f45b9ed shared eventually from packages/testing) |
| AIS-5 | medium | Model and Jev failure reasons are dropped before they are logged |  | fixed d6c179cd |
| AIS-6 | medium | Service layer runs DB queries and decodes stored columns |  | fixed 4a03ef1d |
| AIS-7 | medium | Thread-to-prompt mapping is copied three times, and the backtest copy differs from production |  | fixed 51d60082 |
| AIS-8 | medium | Jev HTTP calls have no timeout, and the label preview runs them inside the request |  | fixed d356d91b |
| INF-3 | medium | Production server code depends on `@avazal/testing`, which is only a devDependency |  | fixed 794fb683 |
| INF-4 | medium | Perf lane scripts copy the e2e stack harness instead of using services.sh and aws-resources.ts |  | local follow-up: perf lanes still use docker compose + aws CLI; moving them onto services.sh/aws-resources.ts (harness.sh with wait_for/stop_pids/tail_logs) needs the perf lanes run before/after to compare summaries. PIDS trap fixed under INF-2, lane-env.sh already shared on main |
| INF-5 | medium | LocalStack resource layout is defined three times, and aws-resources.ts copies packages/testing helpers |  | fixed 06088f99 |
| INF-6 | medium | Hand-rolled `wait`/`eventually` polling is copied across five test files instead of living in packages/testing |  | fixed d0f1ab37 |
| INF-7 | medium | `NoBudget` RateBudgets test layer is copied four times |  | fixed 58cbe3da |
| INF-8 | medium | A second cookie jar and two dev-sign-in helpers duplicate `@avazal/testing/auth-session` |  | fixed 5f2b80f9 |
| INF-9 | medium | The React-hydration wait is pasted into 14 e2e files |  | fixed 92100199 |
| INF-10 | medium | Three ad hoc Postgres helpers in the web e2e harness, one with interpolated SQL |  | fixed f4f862cf |
| INF-11 | medium | Perf push signer re-implements PubSubSigner |  | duplicate of WRK-10 |
| INF-12 | medium | Slack fixtures and catalogue live in infra/ and cross package boundaries by relative path; three Slack Web API clients |  | fixed c109bdf7 |
| INF-13 | medium | infra/server.sh repeats the queue + DLQ provisioning block four times |  | fixed b6ac0ff7 |
| INF-14 | medium | Root scripts, infra and packages/slack/scripts are never typechecked, and CI never runs knip |  | fixed 13cd6199 |
| X-3 | medium | Blank-draft rule implemented separately on client and server |  | fixed 7932d974 |
| X-4 | medium | Draft gap-token format `{{gap:N}}` defined in four places |  | fixed 23589576 |
| X-5 | medium | Stored OAuth scope strings parsed in six places with two different separators |  | fixed db3d5901 |
| X-6 | medium | Desktop Slack client re-implements Slack error classification and Retry-After parsing from @avazal/slack |  | fixed 58416c47 |
| X-7 | medium | Provider-neutral errors and HTTP helpers live in @avazal/google-sync, so Slack and chat depend on a Google package |  | deferred: stopped on coordinator wrap-up; move script drafted (errors.ts -> @avazal/schema/provider-errors, retryAfter/transientBackoff -> provider-retry, ~60 import paths, drop google-sync dep from slack/chat/chat-sync/ai/contacts/server) |
| X-8 | medium | Per-package job enqueuers and SQS dedup hashing copied five times |  | fixed 8ba796b2 |
| X-9 | medium | Mail address parsing and formatting duplicated between web and @avazal/schema |  | fixed 332a0ee1 (partial) |
| X-10 | medium | Two Slack cursor paginators with opposite repeated-cursor behaviour |  | fixed 6f4a5736 |
| X-11 | medium | Slack `ts` parsing and comparison re-implemented in web, desktop and chat-sync |  | fixed 075ba7b8 |
| X-12 | medium | Gmail-fake account connection harness copied across gmail, calendar, ai (and server) tests |  | fixed c3131f0e |
| SRV-12 | low | The layers module imports a service from routes/ |  | fixed 479c4945 |
| SRV-13 | low | Route-group layers reuse the names of service layers |  | fixed a0615ae2 |
| SRV-14 | low | A no-op `orDie` and a redundant clamp in the inbox handlers |  | fixed 2aeca6a3 |
| SRV-15 | low | The API handler builds a second Membership instance |  | fixed 011d25d8 |
| SRV-16 | low | Dev sign-in uses try/catch around promises |  | fixed 8d541073 |
| SRV-17 | low | The message-cursor helper is misplaced in file-response.ts |  | fixed dd298aba |
| WRK-13 | low | The chat sandbox provider copies the `plain` builder and its own `unavailable` |  | fixed c2496ac9 |
| WRK-14 | low | Dead key-job branch in `groupOfJob` |  | fixed 519606d8 |
| WRK-15 | low | `GmailPullConfigShape` is exported but used only in its own file |  | fixed 8f464cc3 |
| WRK-16 | low | `query` in test-org.ts is just an alias for `Effect.promise` |  | fixed 84b7d3b0 |
| WRK-17 | low | `refuseRealConnections` uses `Promise.all` inside `Effect.promise` |  | fixed 125004e7 |
| WRK-18 | low | The membership diagnostic re-implements `isJoinedRow` |  | fixed cf13b79f |
| WRK-19 | low | The diagnostic's default channel lists are hard-coded for one workspace |  | fixed cf13b79f |
| WRK-20 | low | Percentile/median helpers are copied across bench scripts |  | fixed ab18ad86 |
| WRK-21 | low | `chat-read-timings` matches an Option by hand |  | fixed d3500416 |
| WRK-22 | low | `chat-sandbox-provider.ts` is 318 lines and holds both the session and the provider |  | fixed 4fd21041 |
| SRVT-12 | low | Fixed sleeps stand in for "nothing more happens" |  | deferred: stopped on coordinator wrap-up; plan: queueDrained(queue) in packages/testing/src/test-queue.ts (ApproximateNumberOf{Messages,NotVisible,Delayed}=0), wait on TestQueue + TestAiQueueResources instead of sleeps |
| SRVT-13 | low | `messagesWithSubject` decrypts every message in the shared database |  | fixed a01adb7b |
| SRVT-14 | low | The `Call` type is redeclared in nine files |  | fixed 9f45b9ed |
| SRVT-15 | low | Test helpers export symbols nothing imports |  | fixed 76fe990a |
| WCH-15 | low | Four hand-rolled try/catch URL parsers |  | fixed fcd95598 |
| WCH-16 | low | Skin-tone names are parsed in three places with different code |  | fixed b998972a |
| WCH-17 | low | `tsToDate` duplicates the Slack ts parser in packages/slack |  | fixed cd3eec00 |
| WCH-18 | low | The `latest.current = {...}` ref is written during render where `useEffectEvent` is the repo's pattern |  | fixed 2aad5489 |
| WCH-19 | low | Several files go past 300 lines and mix responsibilities |  | fixed 6de093bc (partial) |
| WCH-20 | low | Outbox settle bookkeeping is in module-global maps that only grow |  | fixed d22ffd88 (partial) |
| WCH-21 | low | Small misplacements and duplicates |  | fixed 44f382c5 |
| WCC-11 | low | An effect copies `caughtUp` from the message stream into parent state |  | deferred: lifting caughtUp needs the stream virtualizer and stick-to-bottom moved into ConversationScreen too (useUnreadLine depends on both); medium-risk scroll restructure with no working e2e: chat e2e (20, 26, 39-video, 20-layout-shift) fail identically on clean main because /v1/chat/* requests hang on the hermetic stack |
| WCC-12 | low | Emoji picker arrow keys jump to the wrong column across sections, and the picker matches several arrays by index |  | fixed c081ebb1 |
| WCC-13 | low | `ChatScreen` uses boolean props to switch whole subtrees, and it has a needless alias |  | fixed 19ac0b39 |
| WCC-14 | low | `HeaderActions` has an unreachable default branch and only one caller |  | fixed 0e2e8c48 |
| WCC-15 | low | Small style constants are copied instead of using the existing ones |  | fixed ac4a74c5 |
| WCC-16 | low | `HistoryLimitLine` re-implements `EdgeLine` and links to Slack pricing for every provider | LF | fixed cd8bac64 |
| WCC-17 | low | `ImageUnavailable` uses a `compact` boolean to switch between two unrelated components |  | fixed 08859851 |
| WCC-18 | low | `SectionNameDialog` hand-rolls form state while its sibling dialogs use TanStack Form |  | fixed c0c5b803 |
| WCC-19 | low | File names don't match their main exports, and one file uses a relative import |  | fixed 531b4673 |
| WCC-20 | low | Pure helpers live in hook files and are imported across hooks |  | fixed c3d96bfd |
| WCC-21 | low | `MemberName` re-implements `firstName` |  | fixed 11eadf6a |
| WCC-22 | low | `VideoAttachment` passes a no-op `onRetry` because `VideoFailureBlock` always requires one |  | fixed a5be7948 |
| WCC-23 | low | Thin progress tracks are drawn by hand in four places |  | fixed 7f084f05 |
| WCS-18 | low | The file-extension fallback is repeated, and chat imports it from mail compose |  | rejected: already fixed on main: fileBadge/fileExtension live in lib/file-name.ts (220391a1) and chat sites go through components/chat/file-kind (5bf0ea28) |
| WCS-19 | low | The "is a thread reply" predicate and "message to ChatView" mapping are rewritten per screen |  | fixed ffd547af (partial) |
| WCS-20 | low | The home tab strip class string is copied into 5 screens |  | fixed fc888d8b |
| WCS-21 | low | `GroupDialog` builds a form from four `useState` calls instead of TanStack Form |  | fixed fc3587a8 |
| WCS-22 | low | Export names collide inside chat (`CreateChannelButton` ×3, `RichBlock` ×2) |  | fixed d9cb485c |
| WCS-23 | low | Relative imports in four subfolders break the `@/` import convention |  | fixed d9cb485c |
| WCS-24 | low | `SelectControl` inlines `withValue` |  | fixed 52acc393 |
| WCS-25 | low | `useStatusActions` creates four mutations for callers that use one |  | fixed cca12a47 |
| WCS-26 | low | `CartesianChart` mixes scale math with rendering in one 176-line component |  | fixed 35f2887d |
| WML-12 | low | use-draft-composer and use-compose-form are oversized hooks mixing editor DOM, autosave, recipients, sending and navigation |  | deferred: neither hook has unit tests, and splitting 360+280 line hooks across editor DOM, autosave and send is a medium-risk refactor. It needs a renderHook characterisation harness first (no mock.module pattern in the repo yet). e2e 11-send-checks covers sending only. |
| WML-13 | low | Draft presence pushed into the UI store through an effect |  | deferred: segments and composing change through several paths (typing, gap fill, pickers, server draft refresh, stale flips). Moving the dispatch out of the effect could miss one and leave the keyboard context stale. Do it together with WML-12, behind a hook test. |
| WML-14 | low | Production-dead exports kept alive only by their tests |  | fixed 87bc679f |
| WML-15 | low | Send tracker never evicts settled sends |  | rejected: finding premise is wrong: use-send-toasts only walks sends still in the snapshot, so it never dismisses an evicted send's toast, and withPendingReplies keeps a Sent reply visible until Gmail ingests it. Evicting after SETTLED_TOAST_MS could drop a visible sent reply and orphan a sticky Failed toast. Eviction would need to be tied to ingestion. |
| WML-16 | low | Duplicated view lists and thread-tab shape |  | fixed 99e5eaef |
| WML-17 | low | Type re-export and useContext against repo rules |  | fixed ddfb8e5f |
| WMC-9 | low | Two different components are both named WorkspaceLogo |  | fixed 21fc4d6b |
| WMC-12 | low | DraftFooter switches between two layouts on a `compact` boolean |  | fixed 411627e3 |
| WMC-13 | low | The To/Cc/Bcc label map is written three times |  | fixed 02d58901 |
| WMC-14 | low | Label dot slots and menu rows are copied |  | fixed 678d0c31 |
| WMC-15 | low | Dead props, return values and exports |  | fixed b90e64cb |
| WMC-16 | low | Several files hold more than one component |  | fixed dc56bf54 |
| WMC-17 | low | className strings joined with template literals instead of cn |  | fixed 1773aa56 |
| WMC-18 | low | labels.test.ts tests mail modules |  | fixed e4c52bed |
| WCAL-9 | low | CalendarPlace, a data type, lives in a component file |  | fixed d8a47cff |
| WCAL-10 | low | calendar-screen has a mid-file import and a local that shadows window |  | fixed d8a47cff |
| WCAL-11 | low | coveringEvents reads query-key positions by index |  | fixed 2b9847a5 |
| WCAL-12 | low | Small duplicated date helpers in the mini month and offer blocks |  | fixed 191fbde9 |
| WCAL-13 | low | RSVP labels and the "invited" rule are written twice |  | fixed 7f6fd908 |
| WCAL-14 | low | eventSearch is only used by its own test |  | fixed 7b9d05cc |
| WCAL-15 | low | classNames joined with template literals instead of cn |  | fixed b1349b6d |
| WCAL-16 | low | TitleCell has a boolean mode prop; TaskTable re-passes context values as props |  | rejected: superseded on main by the Todo sheet redesign (0ba1e055): TitleCell has no openable prop and TaskTable reads edit/view/source from TasksContext |
| WCAL-17 | low | use-tasks-tab mixes fixture, UI state, routing and context assembly |  | rejected: mostly done on main by 0ba1e055 (placeholder moved to placeholder-source.ts, file now ~167 lines); selection split skipped to avoid churn on a fresh redesign |
| WCAL-18 | low | Unused field on the useTaskComments result |  | fixed f1d7b4e6 |
| WCAL-19 | low | The "The chat service" fallback is repeated |  | fixed f1d7b4e6 |
| WCAL-20 | low | Two copies of the list toggle helper |  | fixed c153d3bb |
| WCAL-21 | low | Schema values compared with JSON.stringify |  | fixed 23498d62 |
| WCAL-22 | low | Branded ids cast with `as` instead of schema constructors |  | fixed d7e58a6b |
| WDOC-12 | low | The canvas loading actions copy the real action labels and icons by hand |  | fixed 18e0f445 |
| WDOC-13 | low | Document loading states swap a text line for the loaded tree | LF | local follow-up: Re-checked: open-document.tsx, document-history.tsx, document-revision-preview.tsx still swap "Loading …" text for the loaded tree. Visible change: draw header+CanvasSkeleton and history skeleton rows on Paper, then build with a layout-shift probe on /files |
| WDOC-14 | low | `document-html` reimplements its own `attributes()` helper |  | fixed 5bc68907 |
| WDOC-15 | low | Unused exported type `DocumentMarkupOptions` |  | fixed 5bc68907 |
| WDOC-16 | low | `window.open(…, "noopener,noreferrer")` is copied in three places |  | fixed ed892fa6 |
| WDOC-17 | low | Empty `catch` in the Version history handler |  | rejected: the suggested mutate(..., { onSuccess }) is not equivalent: TanStack only runs per-call callbacks for the observer's latest mutate, so an autosave queued while the history save is pending would drop onHistory. The rejection is already shown inline via save.isError (alert row + Couldn't save status); the catch only stops navigation to history |
| WDOC-18 | low | `DocumentView` switches on a `layout` prop where two components would be clearer |  | fixed 7a163045 |
| WDOC-19 | low | The selection toolbar repeats its buttons and hard-codes a coupled width |  | fixed 32f61fca |
| WSET-15 | low | The dev test-org button hand-rolls HTTP and errors instead of using `lib/api` |  | fixed d593fae0 |
| WSET-16 | low | The invitation header and role label are duplicated |  | fixed 91ba772a |
| WSET-17 | low | `settingsSection` throws an ad hoc `Error` for a case the types already rule out |  | fixed 7c74f9e3 |
| WSET-18 | low | The shared `OptionSelect` lives in the scheduling folder |  | fixed 2585bc6b |
| WSET-19 | low | `scheduling-form.tsx` is 229 lines and holds three cards inline |  | fixed ffbb2b2f |
| WSET-20 | low | The domain choice rule is written twice |  | fixed 17600a48 |
| WSET-21 | low | `timeZoneOptions` casts unvalidated strings to the branded `TimeZone` |  | fixed af5b345d |
| WSET-22 | low | The re-import eligibility rule sits in the component as an untyped string set |  | fixed d14f64e7 |
| WSET-23 | low | Channel import view helpers sit in the component file without tests |  | fixed 0fd7b80d |
| WSET-24 | low | The "invalidate X then refreshMail" pair is repeated |  | fixed b0c5fcf6 |
| WSH-14 | low | Error-copy-to-toast mapping is repeated four times |  | fixed 4ebe73e0 |
| WSH-15 | low | Files command source mounts the full `useTabView` just to get a constant icon |  | fixed 6c4b51cb |
| WSH-16 | low | `//` comments in the image proxy handler |  | fixed 38bf7bd8 |
| WSH-17 | low | Type re-export from app-rail |  | fixed db383fcd |
| WSH-18 | low | Dead `always` prop on CommandMenuEnterKey |  | fixed 19ebb5c5 |
| WSH-19 | low | Tab-model aliases that do nothing, and a misleading schema name |  | fixed db09b14b |
| WSH-20 | low | Two `inApp` helpers with different meanings, and a duplicated de-dup loop |  | fixed ae78c7c9 |
| WSH-21 | low | `pressedLink` re-implements `isPlainClick` |  | fixed c2c5783e |
| WSH-22 | low | Hand-written pluralisation duplicates `plural` |  | fixed f8b08dbf |
| WSH-23 | low | Three copies of the SVG glyph factory, several with identical paths |  | fixed 935ff280 |
| WSH-24 | low | Inline className template literals instead of `cn` |  | fixed e865804c |
| WSH-25 | low | The `/api/$` proxy handles only GET and POST |  | fixed f37100e5 |
| WSH-26 | low | Ad hoc Error subclasses for API and auth failures |  | fixed 6545b343 |
| WSH-27 | low | Files that mix responsibilities and exceed the size target |  | deferred: splitting tab-model, tab-view, auth-client, app-error moves large shared lib files other areas are editing; do after WSH-5 |
| WSH-28 | low | Same inbox-views query block in two command sources |  | fixed 392aaa0b |
| WSH-29 | low | Caret version ranges in apps/web devDependencies |  | fixed 2d30d673 |
| WDEV-10 | low | Chat fixtures hand-roll builders that `@avazal/testing/chat-board-builders` already exports |  | fixed db7a46fb |
| WDEV-11 | low | The same app and file IDs carry different identities in different fixtures |  | fixed 3f12032e |
| WDEV-12 | low | Fake-latency and never-settling promise helpers are duplicated, and one export is unused elsewhere |  | fixed 4941e402 |
| WDEV-13 | low | The `image-error` state rewrites provider payloads through an untyped JSON round-trip |  | fixed 3f12032e |
| WDEV-14 | low | `ChatPreview` hides its toolbar with a five-way boolean chain |  | fixed d9d1dafe |
| DSK-13 | low | Window-state and full-sync file writes can throw or fail silently |  | fixed 4d8015d2 |
| DSK-14 | low | The did-finish-load hook is registered after queued deep links are drained |  | fixed b1f08b97 |
| DSK-15 | low | Slack constants and helpers are duplicated across the desktop code and its e2e helpers |  | fixed 7461dff2 |
| DSK-16 | low | `makeDesktopAuth` exposes `linkUrl`, which nothing outside the module uses |  | fixed b56a37af |
| UI-10 | low | Unused exports and files in packages/ui |  | fixed 1943d9ab |
| UI-11 | low | Two `useContext` + `.Provider` holdouts (React 19 rule) |  | fixed f01514b5 |
| UI-12 | low | `ConfirmDialog` uses a boolean `destructive` mode that is immediately mapped to a tone |  | fixed e6d54314 |
| UI-13 | low | `SelectField` re-implements part of `FieldShell` and drops the error a11y wiring |  | fixed dba82c22 |
| UI-14 | low | Two spinner SVGs; the shared one lives in apps/web/chat | LF | fixed 6cfffa5a |
| UI-15 | low | Two icon-button APIs (`IconButton` vs `Button size="icon-*"/"mail-icon"`) |  | deferred: ~30 icon-only Button call sites in 24 files across shell, mail, calendar, chat, documents and settings, all under active edits by other fix agents and sessions; migrating them now would conflict and needs design e2e on every surface. Do after those areas settle: add mail/header looks to iconButtonVariants with today's exact classes, migrate, then drop icon sizes, HEADER_ICON_BUTTON and RowIconButton |
| UI-16 | low | `chat-toasts.tsx` hand-composes four near-identical panel toasts |  | fixed e6114e1f |
| UI-17 | low | Two different exports named `Tabs` |  | fixed 332857ff |
| UI-18 | low | Compound components export each part twice |  | fixed 1a5ca162 |
| UI-19 | low | Design-system docs point at components that do not exist or behave differently |  | fixed 96483cc1 |
| CHAT-13 | low | Effect and ES helpers are rebuilt by hand |  | fixed 69aabce4 |
| CHAT-14 | low | The composite-key `IN` clause is built four ways |  | fixed d6640a38 |
| CHAT-15 | low | The message map key uses three separators |  | fixed 3a90400f |
| CHAT-16 | low | Promise.all inside repositories |  | fixed d6640a38 |
| CHAT-17 | low | Conversation-ID minting throws a plain `Error` |  | fixed 3a90400f |
| CHAT-18 | low | Exported values used only in their own file |  | fixed 3a90400f |
| CHAT-19 | low | chat-lookups re-exports the viewer types |  | fixed 3a90400f |
| CHAT-20 | low | `SearchHasFilter` duplicates the `SearchHas` schema |  | fixed 3a90400f |
| CHAT-21 | low | Raw table name in `mentionedIn` |  | fixed 3a90400f |
| CHAT-22 | low | Sealed-table definitions live in two kinds of place |  | fixed 72a93631 |
| CHAT-23 | low | Sidebar sections are upserted one row at a time |  | rejected: one INSERT ... ON CONFLICT fails ("cannot affect row a second time") if a request repeats a section id, which the per-row loop tolerates; not worth a behaviour change in the contended sidebar file |
| CHAT-24 | low | Service methods missing spans and `Tag.of` |  | fixed 3a90400f |
| CHAT-25 | low | Oversized files that mix responsibilities |  | deferred: stopped for wrap-up; split prepared and typechecked (chat-provider-types, apply-derived/apply-message-lifecycle, hydrate-loaders, sidebar/activity/threads-read) in scratchpad/swc-unlanded-all.patch (stacked with CSYNC-21/DB-11; needs regenerating against main) |
| CSYNC-13 | low | `refreshReads` fetches a token and the full conversation list for each conversation |  | fixed 94e643f1 |
| CSYNC-14 | low | Silent provider fallbacks in pins and tab titles |  | fixed c47917c3 |
| CSYNC-15 | low | Roster offset paging skips or repeats channels when memberships change | LF | local follow-up: page ChatSyncRosters by last externalId instead of offset (changes queued payload). Interim fixed 4c11aade: roster pairs sorted by conversation across accounts |
| CSYNC-16 | low | `setHistoryDays` reads then writes without atomicity |  | fixed 8a10f076 |
| CSYNC-17 | low | Duplicated `importable` predicate in sweep |  | fixed 38d1fb7a |
| CSYNC-18 | low | connect-chat builds a second ChatTokens layer by hand |  | fixed 1c70b60b |
| CSYNC-19 | low | Exports used only inside their own file |  | fixed 9b8c2a76 |
| CSYNC-20 | low | Repeated id decoder constants |  | fixed 839cc848 |
| CSYNC-21 | low | Oversized service files mixing responsibilities |  | deferred: stopped for wrap-up; split prepared and typechecked (chat-scheduled-writes, chat-read-writes, ingest-receive, ingest-follow-ups, domain/drain-until, chat-channel-members, chat-surface-files, domain/pin-changes) in scratchpad/swc-unlanded-all.patch |
| SLK-10 | low | Slack depends on google-sync only for shared provider errors and backoff |  | duplicate of X-7 (deferred with it) |
| SLK-11 | low | `SlackConfig.botToken` is loaded but never read |  | fixed 0cc0cc26 |
| SLK-12 | low | The HTTP verb for one method is hard-coded inside `SlackWire.once` |  | fixed af90b3f7 |
| SLK-13 | low | Writes build blocks as a JSON string, parse it back, and synthesize messages with a throwing decoder |  | fixed e9b5f5a2 |
| SLK-14 | low | List cells are validated by hand-written type guards and an `as` cast |  | fixed a50972bd |
| SLK-15 | low | Socket mode drops undecodable frames silently and forks handlers outside its scope |  | fixed 350fdc39 |
| SLK-16 | low | Several modules exceed the size target and mix responsibilities |  | fixed cc49fa13, 53ed89a8 |
| FAKE-7 | low | Dead Gmail fake endpoints: `POST /drafts` and `POST /messages/{id}/modify` |  | fixed 1efbf3e4 |
| FAKE-8 | low | Dead fake API surface: `GmailFake.watchExpiration`, `GmailFake.grantedScopes`, Slack `dnd.info` |  | fixed 1efbf3e4 |
| FAKE-9 | low | gmail-fake routes.ts (758 lines) and calendar.ts (688 lines) mix unrelated responsibilities |  | fixed 2de2c668 |
| FAKE-10 | low | Request logging copy-pasted eight times in the Gmail dispatcher |  | fixed 8861dcfc |
| FAKE-11 | low | Small helpers duplicated inside gmail-fake |  | fixed 1eccbc68 |
| FAKE-12 | low | Slack `FakeFile` construction and `F0…` id minting repeated in three places |  | fixed 301a7502 |
| FAKE-13 | low | Slack surface state kept in a hidden module-level WeakMap instead of on WorkspaceState |  | fixed 301a7502 |
| FAKE-14 | low | `SlackError extends Error` is an ad hoc Error subclass |  | fixed 301a7502 |
| GOOG-8 | low | Calendar sync jobs apply `withSyncSignals` twice |  | fixed 0435c30f |
| GOOG-9 | low | The Calendar port types account ids as `string` and casts them to `MailAccountId` |  | deferred: wrap-up requested before start; plan: after DB-4, decode (toMailAccountId) in calendar/scheduling repositories (CalendarAccount, StoredCalendar, HoldRow, calendarAccountOf) instead of casting, then brand CalendarProviderShape |
| GOOG-10 | low | `google-calendar.ts` (420 lines) mixes config, wire schemas, error mapping and the provider, and the sync resource imports config from the adapter |  | fixed 5d5bc336 |
| GOOG-11 | low | `gmail-provider.ts` is 530 lines and owns transport, batching, pagination, attachments and sending |  | fixed 382b2481 |
| GOOG-12 | low | Banned `//` comments in sources |  | fixed 15165794 |
| GOOG-13 | low | Gmail declares runtime imports as devDependencies |  | fixed 4ac616eb |
| GOOG-14 | low | Duplicate header lookup in Gmail |  | fixed e6e7a3e6 |
| GOOG-15 | low | Hand-written literal checks followed by `as` casts on Google event fields |  | fixed 3d979847 |
| MAIL-12 | low | Hand-rolled "now as Date" repeated across services |  | fixed fd9cee9b |
| MAIL-13 | low | Banned `//` comment |  | fixed 7284df0c |
| MAIL-14 | low | Unused type re-exports |  | fixed 7284df0c |
| MAIL-15 | low | ColorScheme hand-written beside the HTTP schema literal |  | fixed 09d6f545 |
| MAIL-16 | low | Gmail provider id and active-status rule duplicated in NotifyMailbox |  | fixed f832abfc |
| MAIL-17 | low | Duplicated "enqueue, warn on failure" blocks |  | fixed ab6d9f03 |
| MAIL-18 | low | Read failures are all reported as "too large" |  | fixed 70fd792a |
| MAIL-19 | low | Promise.all inside outbox transactions for a single row |  | fixed 3504b290 |
| MAIL-20 | low | `latestPerKey(..., () => false)` actually means "first per key" |  | fixed 3504b290 |
| MAIL-21 | low | Sandbox send encodes the whole MIME message to read one header |  | fixed 0c418de0 |
| MAIL-22 | low | Oversized files that mix responsibilities |  | fixed 86f9d045 |
| CTS-7 | low | `//` line comments (banned) |  | fixed 7dc0cdd5 |
| CTS-8 | low | recompute accumulates withoutEvidence across owners and re-deletes earlier owners' ids |  | fixed 37d2723b |
| CTS-9 | low | Promise.all used instead of Effect.all |  | fixed 37d2723b |
| CTS-10 | low | Strength ordering defined twice (SQL CASE and JS map) |  | fixed 37d2723b |
| CTS-11 | low | ContactDirectory cache key encodes the owner as a string and parses it back |  | fixed 37d2723b |
| CTS-12 | low | `sealedRows` is a pointless alias of SealedTables |  | rejected: alias exists on purpose: crypto boundary test forbids services importing @avazal/crypto, so services reach SealedTables through the repository |
| CTS-13 | low | Hold write-change type duplicated |  | fixed 7dc0cdd5 |
| CTS-14 | low | `as` casts brand DB ids instead of using the schema |  | fixed 37d2723b |
| CTS-15 | low | Needlessly exported internals |  | fixed 37d2723b |
| CTS-16 | low | Oversized files mixing responsibilities |  | fixed 881ba7a0, 006af716 |
| CTS-17 | low | Scheduling SQL lives outside repositories/ |  | fixed 320bdad7 |
| DOC-13 | low | databaseCall lives in the name codec module |  | fixed 25e2cf66 |
| DOC-14 | low | Lease, stale-window and state-set constants duplicated |  | fixed a61e4226 |
| DOC-15 | low | publishExecution leaks its repository and mark helper to the worker |  | fixed a61e4226 |
| DOC-16 | low | publish reloads the operation it just wrote |  | fixed 85b7e3c7 |
| DOC-17 | low | Boolean resolve flag threaded through saveDraft and writes.draft |  | fixed edad7224 |
| DOC-18 | low | "Folders have no content" guard duplicated in revision writes |  | fixed edad7224 |
| DOC-19 | low | Test-only access layer lives in src; unused TestDocuments export |  | fixed 741a0401 |
| DOC-20 | low | localstack Files client setup copied three times in tests |  | fixed 741a0401 |
| DOC-21 | low | Advisory organization lock helper re-implemented per package |  | fixed 202f0be7 |
| DOC-22 | low | Files over 200 lines mixing responsibilities |  | fixed 8dc5502f,e38d7b4d |
| DOC-23 | low | binding.unavailableAt is written but never read | LF | local follow-up: Re-checked: binding.unavailableAt is still only written (sync.unavailable) and cleared (sync.import); nothing in apps/web, apps/server or the schema API reads it. Column can't be dropped. Decide whether to expose it as an optional Document.source field (API + design decision) or keep it operational-only. |
| DOC-24 | low | Unchecked `as DocumentId` casts on database rows in the object kind |  | fixed 0695a1dc |
| DB-9 | low | CHECK-constrained enum columns lack `$type`, so about 15 read sites re-decode values the database already guarantees |  | fixed 7410b57f (partial) |
| DB-10 | low | `browserTimeZone` is a browser-only, module-level mutable cache in the shared contract package |  | fixed c532a33e |
| DB-11 | low | `chat-api.ts` (977 lines, 7 API groups) and `mail.ts` (401 lines, 6 groups) mix many contracts in one file |  | deferred: stopped for wrap-up; chat-api.ts split into 7 group files and mail.ts into 6 (typechecked for chat-api only) in scratchpad/swc-unlanded-all.patch; still needs per-group commits |
| DB-12 | low | `packages/db/src/schema.ts` lists every table three times (import, export, `schema` object) |  | fixed 880c1302 |
| DB-13 | low | Exports with no importer outside their own file |  | fixed 87d2eed4 |
| SEC-13 | low | Banned `//` comments and a comment block over three lines |  | fixed 13d60306 |
| SEC-14 | low | blind-index calls `liveKey` an extra time for its side effect alone |  | fixed b47495b2 |
| SEC-15 | low | The `Keep` branch of planMembership cannot be reached from production code |  | fixed 3cb892a2 |
| SEC-16 | low | config.ts imports Redacted twice under two names |  | fixed 4c8273a3 |
| SEC-17 | low | packages/keys keeps services in `repositories/`, and organization-keys.ts is named after the wrong thing |  | fixed 1661b014 |
| SEC-18 | low | keyring.ts (228 lines) combines seal accounting with key lookup and destruction |  | fixed 6921b778 |
| SEC-19 | low | KMS calls retry on errors that cannot succeed |  | fixed 21b6b534 |
| JOB-13 | low | Recipient-domain DNS failures are silently treated as reachable |  | fixed 8335ab54 |
| JOB-14 | low | Postmaster stats pagination is an unbounded hand-written loop |  | fixed 8335ab54 |
| JOB-15 | low | `postmasterMailbox` selection lives in the SendingHealth service and is imported by the Postmaster service |  | fixed 987132fd |
| JOB-16 | low | Files over 200 lines that mix responsibilities |  | fixed 8335ab54 (partial) |
| JOB-17 | low | `TestDnsResolver` test double lives in the production port module |  | fixed 987132fd |
| JOB-18 | low | `isoDate` is exported but only used in its own file |  | fixed 8335ab54 |
| JOB-19 | low | Queue restart test sleeps with a hand-written `setTimeout` promise |  | fixed ebd9662c |
| JOB-20 | low | Email HTML templates and escaping have no tests |  | fixed 876c1f42 |
| JOB-21 | low | `Redacted` imported twice under two names in email config |  | fixed 876c1f42 |
| AIR-8 | low | Unreachable `cells === undefined` branches after `sealed.seal`, one of which reports success without writing |  | fixed 6a2fb042 |
| AIR-9 | low | The markup-stripping regexes and sequence are copied in two domain files |  | fixed 0946a536 |
| AIR-10 | low | The gap-token regex is defined three times |  | fixed 0946a536 |
| AIR-11 | low | The `RunEffect` type is a third copy of the same bridge type |  | fixed 0946a536 |
| AIR-12 | low | Unused package exports `./facts`, `./label-errors` and `./sealed-tables` |  | fixed 1bbea79d |
| AIR-13 | low | `listLabels` is a pass-through wrapper around `ownedLabels` |  | fixed 0946a536 |
| AIR-14 | low | Two different `ownedDraft` exports in the same folder |  | fixed 1bbea79d |
| AIR-15 | low | thread-facts.ts is 442 lines and has four responsibilities |  | fixed 9d066053 |
| AIS-9 | low | Duplicate `toThreadRow` fallback with an `as ThreadRow` cast |  | fixed 943e2760 |
| AIS-10 | low | Inbox.page runs independent queries one after another |  | fixed 943e2760 |
| AIS-11 | low | DraftId/ComposeDraftId source-id decoders are repeated in three services |  | fixed a4e87c2b |
| AIS-12 | low | Exports nothing outside their own file uses |  | fixed 1bbea79d |
| AIS-13 | low | draft-reply.ts is 303 lines and does four jobs |  | fixed 51d60082 |
| AIS-14 | low | Span names don't follow `Service.method` |  | fixed 1bbea79d |
| AIS-15 | low | Eval helpers repeated, with two different percentile definitions |  | fixed 5ce37d6f |
| AIS-16 | low | bench/draft.ts reads `process.env` and casts an already-typed value |  | fixed 5ce37d6f |
| AIS-17 | low | backtest.ts casts raw SQL results to hand-written row interfaces, then copies them into a second shape |  | fixed 5ce37d6f |
| INF-15 | low | Four dead catalog pins, a stale knip ignore, and the catalog rule turned off |  | fixed 7418d08e |
| INF-16 | low | Toolchain versions are pinned in several places and have drifted |  | fixed 5264c67a |
| INF-17 | low | `build` is a copy of `typecheck` in 28 packages, so CI runs tsc twice per package; tests are chained on `^test` |  | fixed 37303322 |
| INF-18 | low | `test:rich-ui` is an ad hoc QA script outside every suite |  | fixed 1b03ae17 |
| INF-19 | low | Root package.json carries `npm init` leftovers, including a `main` that does not exist |  | fixed 610afe56 |
| INF-20 | low | `seedOrganization` and `seedMember` repeat the user insert |  | fixed c94e8ac8 |
| INF-21 | low | apps/docs documents an API and product that the code does not have | LF | needs product decision: apps/docs (site copy, nav, an API reference tab for /v1/sources.* and auth.whoami that do not exist): delete the API/MCP pages and openapi.json, or generate openapi.json from the server HttpApi? Removing them changes the public docs site structure, so left as is |
| X-13 | low | HTML entity decoding re-implemented partially in web calendar notes |  | fixed b11704df |
| X-14 | low | `escapeHtml` copied three times with different character sets |  | fixed 03db6d6a |
| X-15 | low | Date formatting in a time zone duplicated between @avazal/schema and @avazal/ui |  | fixed 1a441ea9 |
| X-16 | low | Profile-photo input limits duplicated between web and schema as magic numbers |  | fixed 1e8a1f0c |
| X-17 | low | Pluralisation hand-rolled next to the shared `plural` helper |  | fixed bbe4e972 + b11704df |
| X-18 | low | Constant-time comparison hand-rolled in three packages |  | fixed 1a477f62 |
| X-19 | low | Experience-contract e2e scenarios copied between web and desktop suites |  | fixed 0322ed0e |
| X-20 | low | Perf lane scripts copied between server and web |  | deferred: server lanes already share lane-env.sh on main; web inbox-lane.sh still copies it, but lanes need Docker (unavailable here) to verify |

## Findings by area


## SRV: apps/server routes, http, layers

### SRV-1: Provider failures become 502 with no log, so the root cause is lost
- Severity: high
- Files: apps/server/src/routes/mail/provider-errors.ts:39, apps/server/src/routes/mail/provider-errors.ts:44, apps/server/src/routes/calendar.ts:27, apps/server/src/routes/calendar.ts:84, apps/server/src/routes/mail/labels.ts:25, apps/server/src/routes/mail/drafts.ts:25, apps/server/src/http/error-envelope.ts:52
- Problem: `gmailUnreachable`, `dependencyUnreachable` and `calendarUnreachable` throw away the error (`_`) and fail with `ServerUnreachable` (status 502). `errorEnvelope` only logs a response when it is a 500 (`fallback.status === 500 ? unexpected(...)`), so a `Transient { reason }` (for example "calendar responded 503"), `ProviderUnavailable { provider }`, `AuthRevoked` or `EventChanged` from these handlers is never logged anywhere. The calendar `respondToEvent` mapping also turns `AuthRevoked`, `EventChanged` and `RateLimited` into "not reachable" without a trace.
- Fix: in each mapper, log before failing: `(error) => Effect.logWarning("dependency unreachable").pipe(Effect.annotateLogs({ tag: error._tag, reason: "reason" in error ? error.reason : undefined }), Effect.zipRight(Effect.fail(new ServerUnreachable({...}))))`. Apply the same to `calendarUnreachable` (pass the error through instead of `() =>`). The status codes and bodies stay the same.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/send-errors.test.ts (mapping); logging needs characterisation test
- Status: fixed bc3f3879. unreachable() logs the provider error before failing with ServerUnreachable (mail + calendar)

### SRV-2: An SSE session check fails silently when better-auth errors
- Severity: high
- Files: apps/server/src/http/hint-stream.ts:71, apps/server/src/http/hint-stream.ts:79
- Problem: `sessionCheck` wraps `auth.api.getSession` in `Effect.tryPromise(...).pipe(..., Effect.orElseSucceed(() => false))`. If the session store throws for a moment (for example a DB blip), the check returns `false`, `Stream.takeWhile(Boolean)` stops the keepalive, and `haltStrategy: "either"` closes every open mail and chat event stream. Nothing is logged. To an operator this looks exactly like a revoked session.
- Fix: add `Effect.tapErrorCause((cause) => Effect.logWarning("sse session check failed", cause))` before `Effect.orElseSucceed(() => false)`. Keep the fail-closed behaviour.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/access-leaks.integration.test.ts
- Status: fixed 9da95da3. SSE session check logs a warning before failing closed

### SRV-3: An OAuth consent-refusal lookup error is swallowed with an empty catch
- Severity: high
- Files: apps/server/src/routes/auth/handler.ts:65, apps/server/src/routes/index.ts:40, packages/auth/src/auth.ts:334
- Problem: `consentRefused` calls `await errorUrlOf(state).catch(() => undefined)`. If the `findVerificationValue` DB read fails, the error disappears and the request falls through to `auth.handler`. The user then gets better-auth's generic failure instead of the redirect to their own error page, and no log line exists.
- Fix: build `errorUrlOf` in `makeFetch` (apps/server/src/app.ts) as `(state) => Runtime.runPromise(runtime)(Effect.tryPromise(() => consentErrorUrl(auth, state)).pipe(Effect.tapErrorCause((c) => Effect.logWarning("consent error url lookup failed", c)), Effect.orElseSucceed(() => undefined)))`. Pass it through `route` to `handleAuth`, and drop the `.catch(() => undefined)` in handler.ts. The fallback stays the same.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/auth-handler.test.ts
- Status: fixed 9f8c8419. consent error url lookup runs in the server runtime and logs failures; empty catch removed

### SRV-4: The SSE wire contract is not shared: the server encodes with ad-hoc JSON and the web keeps its own copy
- Severity: medium
- Files: apps/server/src/routes/chat/events.ts:23, apps/server/src/routes/chat/events.ts:26, apps/server/src/routes/mail/events.ts:23, apps/web/src/chat/chat-feed.ts:15, apps/web/src/chat/chat-feed.ts:20, apps/web/src/chat/chat-feed.ts:25, packages/schema/src/mail.ts:44
- Problem: the chat hint lines (`{workspaceId, seq}`, the `typing` payload and the `presence` envelope) are written with `JSON.stringify` on hand-built objects. The web declares its own `ChangedHint`, `PresenceEvent` and `TypingEvent` schemas in apps/web, so the server and client contracts can drift without a type error. On the mail side, `MailHint` already exists in packages/schema, but the server still writes `JSON.stringify({ accountId, seq })` instead of encoding through it.
- Fix: move `ChangedHint`, `PresenceEvent` and `TypingEvent` from apps/web/src/chat/chat-feed.ts into packages/schema/src/chat.ts, next to `Presence`, and import them in chat-feed.ts. In routes/chat/events.ts, encode each line with `Schema.encodeSync(<schema>)` before `JSON.stringify`. In routes/mail/events.ts, use `Schema.encodeSync(MailHint)` for the `Changed` line. The bytes on the wire stay the same.
- Crosses areas: yes (WEB: apps/web/src/chat/chat-feed.ts)
- Risk: low ; Test: apps/server/tests/chat-events-stream.test.ts, apps/server/tests/mail-event-stream.test.ts
- Status: duplicate of DB-3

### SRV-5: The thread-detail handler builds the view in the route
- Severity: medium
- Files: apps/server/src/routes/mail/inbox.ts:33, apps/server/src/routes/mail/inbox.ts:36, apps/server/src/routes/mail/inbox.ts:43, apps/server/src/routes/mail/inbox.ts:48, apps/server/src/routes/mail/inbox.ts:51
- Problem: the `thread` handler runs a four-step workflow: ensure bodies, load the thread, look up delivery failures for messages the owner sent, then rewrite image links in every message's HTML. This is domain composition living in the HTTP layer, against the "handler code thin" rule. No other caller can get the same view.
- Fix: add `Inbox.threadView(member, threadId)` (or a small `ThreadView` service in packages/ai next to `Inbox`) that holds lines 36-55 unchanged. The handler then becomes `found`/NotFound plus a span.
- Crosses areas: yes (packages/ai)
- Risk: low ; Test: apps/server/tests/inbox.integration.test.ts
- Status: fixed 27a66928. ThreadView.open in packages/ai builds the thread detail; handler only maps NotFound

### SRV-6: Calendar event detail does attendee filtering and response shaping in the route
- Severity: medium
- Files: apps/server/src/routes/calendar.ts:11, apps/server/src/routes/calendar.ts:48, apps/server/src/routes/calendar.ts:56
- Problem: `otherPeople` (who counts as "other" given `self` and organizer) and the hand-built `EventDetail` response (picking calendar summary and color, then attaching the latest thread) are domain logic in the route file. That logic is untested at the unit level.
- Fix: move `otherPeople` and the shaping into `CalendarReads` (for example `reads.eventDetail(member, eventId)`, which takes `ContactBook` as a dependency) or a small calendar service. The handler then becomes NotFound-on-undefined plus a span.
- Crosses areas: yes (packages/calendar)
- Risk: low ; Test: apps/server/tests/calendar-api.integration.test.ts has no eventDetail case, so this needs a characterisation test
- Status: fixed 0c63ff4c. EventDetails.open in packages/calendar with tested otherPeople; event detail integration case added

### SRV-7: The mail reimport rule and job enqueue live in the route
- Severity: medium
- Files: apps/server/src/routes/settings/mail.ts:9, apps/server/src/routes/settings/mail.ts:31, apps/server/src/routes/settings/mail.ts:43
- Problem: the route decides which statuses can be reimported (`REIMPORTABLE`), decodes `MailAccountId` by hand from a `Schema.String` path param, and enqueues `BackfillPage`. The chat equivalent sits behind `ChatAccountControl.reimport` (routes/chat/workspaces.ts:87), so the two features are layered differently.
- Fix: add `MailSettings.reimport(member, mailboxId): Effect<boolean, Transient>` in packages/ai, holding the status set, the decode and the enqueue. The handler then maps `false` to NotFound and keeps `Effect.orDie` for `Transient`.
- Crosses areas: yes (packages/ai)
- Risk: low ; Test: needs characterisation test (no test hits /v1/mail/mailboxes/:id/reimport)
- Status: fixed 66f43e84. MailSettings.reimport owns status rule, id decode and enqueue; characterisation tests added

### SRV-8: The sending-health routes orchestrate services and call a repository directly
- Severity: medium
- Files: apps/server/src/routes/settings/sending-health.ts:81, apps/server/src/routes/settings/sending-health.ts:90, apps/server/src/routes/settings/sending-health.ts:93, apps/server/src/routes/settings/sending-health.ts:106
- Problem: `requestPermission` decodes `MailAccountId` by hand, reads `Clock` to build a `Date`, and calls the `MailAccounts` repository (packages/mail/src/repositories) straight from the handler. `verdict` chains `Compose.preview` or `ReplySender.preview` into `SendVerdicts.review`, including the `takenSlots` and timeZone selection. Both are workflows, not transport.
- Fix: put `requestPermission(member, accountId?: string)` on a mail service (for example `MailSettings`) that reads `Clock` and decodes the id. Put `verdictFor(member, request)` on `SendVerdicts` or a new deliverability service, with the preview error maps staying in routes/mail/errors.ts. Handlers keep only the error mapping and spans.
- Crosses areas: yes (packages/ai, packages/mail, packages/deliverability)
- Risk: low ; Test: apps/server/tests/send-checks.integration.test.ts, apps/server/tests/postmaster.integration.test.ts
- Status: fixed 8ccc9082. MailSettings.requestPermission and DraftVerdicts.verdictFor; handlers keep error mapping; not-found verdict cases added

### SRV-9: Raw Drizzle SQL in apps/server adapters and the change-requests service
- Severity: medium
- Files: apps/server/src/adapters/document-source-identity.ts:87, apps/server/src/adapters/document-source-identity.ts:118, apps/server/src/adapters/member-accounts.ts:23, apps/server/src/change-requests/change-requests.ts:50
- Problem: the server app queries `chat_conversation`, `chat_account` joined with `account`, and `user` directly. Persistence for these tables lives in packages/chat and packages/auth repositories. The `ne(chatAccount.status, "revoked")` filter is repeated from packages/chat/src/repositories/chat-deletion.ts:228 and packages/chat-sync/src/services/sync-store.ts:258. document-source-identity.ts is also 184 lines and mixes service wiring, SQL and scope parsing.
- Fix: add repository methods: `ChatAccounts.liveIdsOf(member)` (member-accounts), `ChatLookups.conversationWorkspace(member, conversationId)` and `ChatAccounts.authScopeOf(member, accountId)` (document-source-identity), and a user-profile lookup in packages/auth (change-requests `requesterOf`). Have the adapters call them and keep the same error mapping.
- Crosses areas: yes (packages/chat, packages/auth)
- Risk: medium ; Test: apps/server/tests/document-source-identity.integration.test.ts, apps/server/tests/membership.integration.test.ts, apps/server/tests/change-requests-api.integration.test.ts
- Status: fixed 93b08f6c. ChatLookups.conversationWorkspace/authScopeOf back document-source-identity (same DocumentStorageFailed mapping); change-requests uses @avazal/auth/member-queries findUser; member-accounts already used chat-sync member-chat-accounts

### SRV-10: Slack scope-string parsing is copied in four places with different separators
- Severity: medium
- Files: apps/server/src/adapters/document-source-identity.ts:42, apps/server/src/adapters/document-source-identity.ts:153, packages/chat-sync/src/services/chat-featured-workflows.ts:16, packages/chat-sync/src/services/chat-connect-invites.ts:16, packages/chat/src/domain/operation-availability.ts:9
- Problem: each file declares its own `SCOPE_SEPARATOR` (`/[\s,]+/` here, `/[ ,]+/` elsewhere) and splits or `.includes` the Slack scope string by hand. packages/slack/src/scopes.ts already owns the scope list but has no parser.
- Fix: export `grantedSlackScopes(scope: string | null): ReadonlySet<string>` (split on `/[\s,]+/`, filter empty) from packages/slack/src/scopes.ts. Replace the four copies with `grantedSlackScopes(x).has("canvases:write")` and the like.
- Crosses areas: yes (packages/chat, packages/chat-sync, packages/slack)
- Risk: low ; Test: apps/server/tests/document-source-identity.integration.test.ts, apps/server/tests/chat-connect* / chat-write-api.integration.test.ts
- Status: duplicate of X-5. X-5 (db3d5901) already replaced every scope-string copy, document-source-identity included, with @avazal/schema/oauth-scope scopeSet/scopeList

### SRV-11: HTTP error helpers are owned by mail/ but used across features, and NotFound helpers are duplicated
- Severity: medium
- Files: apps/server/src/routes/calendar.ts:9, apps/server/src/routes/calendar.ts:27, apps/server/src/routes/settings/sending-health.ts:16, apps/server/src/routes/chat/workspaces.ts:23, apps/server/src/routes/chat/chat-errors.ts:21, apps/server/src/routes/chat/chat-errors.ts:33, apps/server/src/routes/chat/chat-errors.ts:44, apps/server/src/routes/contacts.ts:31, apps/server/src/routes/mail/provider-errors.ts:37
- Problem: calendar imports `dependencyUnreachable` from `./mail/provider-errors` and defines its own `calendarUnreachable` with the same shape as `gmailUnreachable`. chat/workspaces.ts redefines `notFound` with a body identical to provider-errors.ts:37. chat-errors.ts builds `new HttpApiError.NotFound()` inline three times. contacts.ts:31 hand-rolls the same Option-to-NotFound conversion as `found`.
- Fix: create apps/server/src/http/api-errors.ts with `notFound`, `found` and `unreachable(service: string)` (the logging version from SRV-1). Move them out of mail/provider-errors.ts and chat/chat-errors.ts, and import them everywhere listed. Keep the mail-specific maps (`gmailFailures`, `sendFailures`) in mail/.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/send-errors.test.ts, apps/server/tests/routes.test.ts
- Status: fixed bc3f3879. notFound/found/unreachable/dependencyUnreachable moved to http/api-errors.ts

### SRV-12: The layers module imports a service from routes/
- Severity: low
- Files: apps/server/src/layers/infrastructure.ts:19, apps/server/src/routes/webhooks/push-verifier.ts:13
- Problem: `PushVerifier` is a `Context.Tag` service with its own `Config` layer, but it lives under routes/webhooks. infrastructure.ts therefore depends on the routes tree, which inverts the layers → routes direction that every other service follows (adapters/*).
- Fix: move push-verifier.ts to apps/server/src/adapters/push-verifier.ts and update the two imports (routes/webhooks/google.ts, layers/infrastructure.ts) plus its test import.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/gmail-webhook.integration.test.ts
- Status: fixed 479c4945. push-verifier.ts moved from routes/webhooks to adapters

### SRV-13: Route-group layers reuse the names of service layers
- Severity: low
- Files: apps/server/src/routes/calendar.ts:34, apps/server/src/routes/refs.ts:8, apps/server/src/routes/scheduling.ts:12, apps/server/src/routes/mail/inbox.ts:14, apps/server/src/routes/mail/compose.ts:15, apps/server/src/routes/mail/drafts.ts:11, apps/server/src/routes/mail/outbox.ts:10, apps/server/src/routes/settings/mail.ts:12, apps/server/src/routes/settings/sending-health.ts:27, apps/server/src/routes/chat/events.ts:47, apps/server/src/routes/chat/channels.ts:10, apps/server/src/routes/chat/search.ts:8, apps/server/src/routes/chat/surfaces.ts:34
- Problem: 13 route groups export the same identifier as a service layer: `CalendarLive`, `RefsLive` and `SchedulingLive` in apps/server/src/layers; `InboxLive`, `ComposeLive`, `DraftsLive` and `MailSettingsLive` in packages/ai; `OutboxLive` in packages/mail; `SendingHealthLive` in packages/deliverability; `ChatEventsLive`, `ChatChannelsLive`, `ChatSearchLive` and `ChatSurfacesLive` in packages/chat*. Other groups use the `*ApiLive` suffix (`DocumentsApiLive`, `ChangeRequestsApiLive`), so grep and auto-import pick the wrong layer.
- Fix: rename every `HttpApiBuilder.group` export to `<Name>ApiLive` and update apps/server/src/routes/api.ts. Rename file by file and run typecheck, per code-standards "Renaming Across Files".
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/routes.test.ts
- Status: fixed a0615ae2. all 29 route group layers renamed to *ApiLive

### SRV-14: A no-op `orDie` and a redundant clamp in the inbox handlers
- Severity: low
- Files: apps/server/src/routes/mail/inbox.ts:29, apps/server/src/routes/mail/inbox.ts:39, packages/ai/src/services/inbox.ts:40, packages/schema/src/mail.ts:130
- Problem: `inbox.thread` is typed `Effect<ThreadDetail | undefined>` (error `never`), so `.pipe(Effect.orDie)` does nothing. `Math.max(urlParams.limit, 1)` is dead because the URL param schema is already `Schema.int(), Schema.positive()`.
- Fix: remove `.pipe(Effect.orDie)` at line 39. Change line 29 to `Math.min(urlParams.limit, MAX_THREADS)`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/inbox.integration.test.ts
- Status: fixed 2aeca6a3. removed no-op orDie and dead Math.max clamp in inbox routes

### SRV-15: The API handler builds a second Membership instance
- Severity: low
- Files: apps/server/src/routes/api.ts:82, apps/server/src/routes/api.ts:90, apps/server/src/layers/documents.ts:10
- Problem: `AppLive` already provides `Membership` (`DocumentsFeatureLive` uses provideMerge on `MembershipLive`), and `makeApiHandler` runs inside that context. `ApiLive` still adds `Layer.provide(MembershipLive)`, and because `Layer.build` uses a fresh memo map, this builds a separate `Membership` used only by `AuthenticationLive`.
- Fix: delete `Layer.provide(MembershipLive)` and its import from api.ts. `AuthenticationLive` then resolves `Membership` from the surrounding app context, like `Auth` and `Billing` already do.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/authentication.integration.test.ts, apps/server/tests/routes.test.ts
- Status: fixed 011d25d8. API handler reuses the app's Membership instead of building a second one

### SRV-16: Dev sign-in uses try/catch around promises
- Severity: low
- Files: apps/server/src/routes/dev/sign-in.ts:35, apps/server/src/routes/dev/sign-in.ts:44
- Problem: the handler wraps `signIn(...)` in `try { await ... } catch` and then runs a second `Runtime.runPromise` just to log. code-standards bans try/catch around promises in favour of `Effect.tryPromise`.
- Fix: return `(request) => Runtime.runPromise(runtime)(Effect.tryPromise(() => auth.$context.then((context) => signIn({ ..., context: { ...context } }))).pipe(Effect.catchAllCause((cause) => Effect.logError("dev sign-in failed", cause).pipe(Effect.as(Response.json({ error: SEED_FAILED }, { status: 503 }))))))`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/dev-sandbox.integration.test.ts
- Status: fixed 8d541073. dev sign-in uses Effect.tryPromise + catchAllCause instead of try/catch

### SRV-17: The message-cursor helper is misplaced in file-response.ts
- Severity: low
- Files: apps/server/src/routes/chat/file-response.ts:83, apps/server/src/routes/chat/read.ts:70
- Problem: `messageCursor` builds the pagination cursor for `reads.messages` and has nothing to do with file responses, so file-response.ts has two reasons to change.
- Fix: move `messageCursor` into routes/chat/read.ts, its only caller, as a non-exported const.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/chat-read-api.integration.test.ts
- Status: fixed dd298aba. messageCursor moved into routes/chat/read.ts


## WRK: apps/server worker, dev, scripts

### WRK-1: AI worker does not finish jobs whose key scope was destroyed
- Severity: high
- Files: apps/server/src/worker/ai-worker-live.ts:14-23, apps/server/src/worker/worker-live.ts:158-159, apps/server/src/worker/destroyed-scope.ts:9-20, packages/crypto/src/sealed-tables.ts:112-118
- Problem: `MailWorkerLive` wraps its handler in `finishWhenScopeDestroyed`, so a job that hits a `KeyDestroyed` defect is acked as Done. `AiWorkerLive.run` does not. `SealedTables.seal` throws `KeyDestroyed` as a defect when the scope's keys are gone. Classify loads facts, calls the model, then calls `writeClassification`, which seals. Draft writes seal too. If the account's key is destroyed while that is running, the AI job dies and SQS redelivers it until it lands in the DLQ.
- Fix: in `ai-worker-live.ts`, pipe the `run` generator through `finishWhenScopeDestroyed` (the same import `worker-live.ts` uses) before it is handed to `lane.consume`.
- Crosses areas: no
- Risk: low ; Test: extend apps/server/tests/key-lifecycle.integration.test.ts (it already checks `finishWhenScopeDestroyed` for late mail jobs) with an AI job that seals after the scope is destroyed
- Status: fixed 19525471. AI worker wraps its handler in finishWhenScopeDestroyed; unit test added

### WRK-2: Document worker logs failures without the cause
- Severity: high
- Files: apps/server/src/worker/document-worker.ts:4-13
- Problem: `keepRunning` catches every non-interrupt cause and calls `Effect.logWarning(message)` with no cause attached. Every failure or defect from `DocumentSync.recover()` and `refreshAll()` leaves only "document operation recovery failed" or "document refresh failed" in the log. The error itself is lost.
- Fix: change the handler to `Effect.logWarning(message, cause)`, the shape `gmail-pull.ts:191` already uses. Better still, move the "keep running unless interrupted" combinator into one module under `src/worker/` and use it in both `document-worker.ts` and `gmail-pull.ts:188-192` (see WRK-9).
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/document-worker.test.ts (covers that the loop survives defects; add a log assertion if wanted)
- Status: fixed b39a9a64. document worker logs failures with their cause

### WRK-3: Pub/Sub pull acks undecodable Gmail notifications without logging them
- Severity: high
- Files: apps/server/src/worker/gmail-pull.ts:156-165, apps/server/src/routes/webhooks/google.ts:22-25
- Problem: `pullOnce` drops undecodable messages with `Option.toArray(decodeGmailNotification(...))` and then acks every `ackId`. A malformed or changed notification is lost with no trace. The push webhook handles the same payload by logging `"gmail push payload undecodable"`.
- Fix: split `receivedMessages` into decoded and undecodable. Before acking, call `Effect.logWarning("gmail pull payload undecodable")`, annotated with the count or the ackIds (not the data). Keep acking all of them so delivery semantics do not change.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/gmail-pull.integration.test.ts
- Status: fixed e0dce44a. gmail pull logs undecodable notifications (count) before acking; integration test added

### WRK-4: The dev seed reseeds the sandbox on any defect, not only on key failures
- Severity: high
- Files: apps/server/src/dev/seed/test-org.ts:250-272, apps/server/src/worker/destroyed-scope.ts:4-7
- Problem: `opensUnderCurrentKeys` uses `catchAllDefect`, so any defect from `AiStore.threadMessages` is read as "sealed under keys this KMS cannot open". That includes a bug, a pool error or a decode die. `ensureTestOrg` then wipes the sandbox org and reseeds it on dev sign-in. The log message is wrong and the real cause is dropped.
- Fix: use `Effect.catchSomeDefect` and match only key failures (tags `KeyDestroyed`, `KeyUnavailable`, `OpenError`, unwrapping `FiberFailure` the way `isKeyDestroyed` does in destroyed-scope.ts). Export that predicate from one module and reuse it. Log the cause on the reseed path. Let any other defect propagate.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (apps/server/tests/dev-sandbox.integration.test.ts covers seeding but not this branch)
- Status: fixed 4e01307f. dev seed reseeds only on KeyDestroyed/KeyUnavailable/OpenError defects (shared isKeyFailure in worker/key-defect.ts), logs the cause; others propagate

### WRK-5: One failing sweeper stops the outbox and people sweeps
- Severity: medium
- Files: apps/server/src/worker/worker-live.ts:88-100
- Problem: `SweepStale` runs `Effect.all([mailSync.sweepStale(), calendarSync.sweepStale(), peopleCleanup.sweep(), outbox.sweep()])` one after another and stops at the first failure. If the mail sweep keeps failing (or is RateLimited, which defers the whole job), `outbox.sweep()` never runs, so stuck scheduled sends are never re-woken. `RenewWatches` has the same coupling between mail and calendar.
- Fix: run each sweep through `Effect.either` (`Effect.all(sweeps.map(Effect.either))`), then fail with the first `Left` so retry and Defer still behave as today. Each sweeper then gets its own attempt on every run.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test
- Status: fixed 51200957. SweepStale/RenewWatches run every sweeper via attemptEach, then fail with the first error; unit test added

### WRK-6: Five copies of the "fake + Bun.serve control server" harness in scripts
- Severity: medium
- Files: apps/server/scripts/e2e/stack-gmail-fake.ts:121-158, apps/server/scripts/e2e/stack-slack-fake.ts:351-387, apps/server/scripts/e2e/ai-fake-gmail.ts:111-144, apps/server/scripts/e2e/first-run-fake-gmail.ts:154-182, apps/server/scripts/perf/fake-gmail.ts:9-59
- Problem: each script repeats the same steps: grab `Effect.runtime`, write a `run` bridge to `Effect.runPromise`, start `Bun.serve` under `acquireRelease`, log the URL, wait on `Effect.never`, and launch with a bare `Effect.runPromise(...)`. The bare launch means no signal handling and no structured error report on startup failure, unlike every other script, which uses `BunRuntime.runMain`. Request bodies are cast (`(await request.json()) as X`, `as never`) with no schema.
- Fix: add one `scripts/e2e/control-server.ts` that exports `serveControl(port, routes)`, which owns the runtime bridge, the acquireRelease of `Bun.serve` and the 404 fallback. Have each script supply only its route table and seed. Launch with `BunRuntime.runMain`. Decode control bodies with the fakes' input schemas where they exist.
- Crosses areas: no
- Risk: low ; Test: exercised by `bun run test:e2e` (apps/web/e2e/stack.sh)
- Status: fixed 10b63d0a. scripts/e2e/control-server.ts (serveControl + routeTable) used by 4 e2e fakes and perf/fake-gmail; launched with BunRuntime.runMain; fakes export no input schemas so body casts stay. e2e: 9 pass; 15-gmail-inbox "revoked Gmail token" spec fails identically without this change (pre-existing on main)

### WRK-7: Perf push and sync lanes share about 85 lines of bash setup
- Severity: medium
- Files: apps/server/scripts/perf/push-lane.sh:1-90, apps/server/scripts/perf/sync-lane.sh:1-85
- Problem: the two scripts are identical except for ports, the signer and a few exports. That covers the DB and queue creation, `cleanup`, `wait_for`, `aws_local`, `sql`, starting the fake gmail and the full env block (KMS, auth and gmail URLs). A fix to one, such as a new required env var, has to be copied by hand into the other.
- Fix: move the shared part into `scripts/perf/lane-env.sh` (functions plus env, parameterised by `CONTROL_PORT` and `SERVER_PORT`). `source` it from both lanes and keep only the lane-specific steps in each file.
- Crosses areas: no
- Risk: low ; Test: `bun run perf:sync` / `perf:push` (manual)
- Status: fixed 24de0e8b. shared setup moved to scripts/perf/lane-env.sh, sourced by push-lane.sh and sync-lane.sh (bash -n only; perf lanes need docker compose + aws CLI, not run here)

### WRK-8: The Slack diagnostic script reads the Slack API without a schema and outside Config
- Severity: medium
- Files: apps/server/scripts/slack-membership/slack-reads.ts:3, apps/server/scripts/slack-membership/slack-reads.ts:18-45, apps/server/scripts/slack-membership/slack-reads.ts:69-71, packages/slack/src/schemas/conversation.ts:5-30, packages/slack/src/config.ts:27
- Problem: the script reads `process.env.SLACK_API_URL`, casts `response.json() as Promise<SlackReply>`, and hand-writes a `SlackChannel` interface that duplicates most of `SlackConversation` in `@avazal/slack/schemas/conversation`.
- Fix: read the URL with `Config.string("SLACK_API_URL").pipe(Config.withDefault(...))`, which `SlackConfigLive` already does. Define `SlackChannel` as `SlackConversation.pipe(Schema.extend(Schema.Struct({ is_frozen, conversation_host_id, context_team_id, connected_team_ids, pending_connected_team_ids })))` and a `SlackReply` schema. Decode with `Schema.decodeUnknown` in place of the cast.
- Crosses areas: no
- Risk: low ; Test: apps/server/scripts/slack-membership/report.test.ts (types only)
- Status: fixed 955da9d2. SLACK_API_URL via Config; SlackChannel extends SlackConversation (new @avazal/slack/conversation export, 1 line in packages/slack/package.json); replies decoded with a schema

### WRK-9: The "keep running unless interrupted" cause handler is written twice in the worker
- Severity: medium
- Files: apps/server/src/worker/document-worker.ts:4-13, apps/server/src/worker/gmail-pull.ts:188-193
- Problem: both files build the same `catchAllCause(cause => isInterruptedOnly ? interrupt : log)` plus repeat loop. They have already drifted: the document worker drops the cause (WRK-2) and the Pub/Sub worker keeps it.
- Fix: put one `keepRunning(message)` combinator in `src/worker/keep-running.ts` that logs with the cause and re-raises interrupts. Use it in both places.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/document-worker.test.ts, apps/server/tests/gmail-pull.integration.test.ts
- Status: fixed b39a9a64. one keepRunning combinator in src/worker/keep-running.ts used by document worker and gmail pull

### WRK-10: `perf/push-signer.ts` copies the testing PubSubSigner
- Severity: medium
- Files: apps/server/scripts/perf/push-signer.ts:1-35, packages/testing/src/pubsub-signer.ts:22-58
- Problem: the script regenerates an RS256 key pair, serves a JWKS and signs the same Google push claims (`email`, `email_verified`, issuer, audience, subject, one-hour expiry) as `PubSubSignerLive`. It uses `Date.now()` and a top-level `await`.
- Fix: rewrite the script as `PubSubSignerLive` plus a small `Bun.serve` that exposes `/sign` through `signer.sign`, and run it with `BunRuntime.runMain`. The JWKS server can be reused or proxied to `signer.jwksUrl`. The `/certs` path and `kid` change, so update `GMAIL_PUSH_JWKS_URL` in push-lane.sh and apps/web/scripts/perf/inbox-lane.sh to match.
- Crosses areas: yes (packages/testing, apps/web/scripts/perf)
- Risk: low ; Test: `bun run perf:push` (manual)
- Status: fixed da7b70c3. push-signer.ts serves PubSubSignerLive's JWKS on /certs and signs via PubSubSigner.sign; port, paths and stdout line unchanged, so lane env unchanged; verified a signed token against /certs with jose

### WRK-11: The Gmail OAuth link flow is copied into perf scripts
- Severity: medium
- Files: apps/server/scripts/perf/connect-fake.ts:19-29, apps/server/scripts/perf/push-lane.ts:68-81, packages/testing/src/auth-session.ts:66, packages/mail/tests/auth-harness.ts:118, apps/web/scripts/perf/inbox-lane.ts:74
- Problem: the sequence "POST /api/auth/oauth2/link, cast `{ url }`, pull `state`, GET the callback with a code" is written out in several places with an `as { url: string }` cast. push-lane.ts also hand-rolls the sign-up that `signUp` in `@avazal/testing/auth-session` already provides.
- Fix: add `linkGmail(session, webUrl, code)` next to `signUp` in `packages/testing/src/auth-session.ts`, decoding the link response with a `Schema.Struct({ url: Schema.String })`. Use it, and `signUp`, from both scripts and from the other call sites.
- Crosses areas: yes (packages/testing, packages/mail tests, apps/web/scripts)
- Risk: low ; Test: `bun run perf:sync` / `perf:push` (manual)
- Status: fixed 162412c5. startLink (Schema-decoded) and linkGmail in @avazal/testing/auth-session; used by connect-fake, push-lane (plus shared signUp), inbox-lane, worker-harness, postmaster test and mail auth-harness

### WRK-12: The seed MIME builder hand-writes the Gmail `MessagePart` type and decodes its own in-memory value
- Severity: medium
- Files: apps/server/src/dev/seed/mime.ts:1-16, apps/server/src/dev/seed/seed-body.ts:19-27, packages/gmail/src/wire.ts:10-51
- Problem: `MimePart` and `MimeHeader` restate `MessagePart` and its `Header` from `@avazal/gmail/wire`. `seedBody` then runs `Schema.decodeUnknownSync(Message)` on an object the code just built, only to get the decoded type.
- Fix: type the builders' return as `MessagePart` from `@avazal/gmail/wire` and delete `MimePart` and `MimeHeader`. In `seedBody`, build the `Message` value directly (`{ id, threadId, labelIds: [], snippet, internalDate: 0, payload }`) and drop the runtime decode.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/thread-bodies.integration.test.ts, apps/server/tests/dev-sandbox.integration.test.ts
- Status: fixed 7ca38bc0. seed MIME builders typed as gmail wire MessagePart; seedBody builds Message without decoding

### WRK-13: The chat sandbox provider copies the `plain` builder and its own `unavailable`
- Severity: low
- Files: apps/server/src/dev/chat-sandbox-provider.ts:25-31, apps/server/src/dev/chat-sandbox-provider.ts:143-144, packages/testing/src/chat-board-builders.ts:95
- Problem: `plain` is the same as `plain` in `@avazal/testing/chat-board-builders`, which this folder already imports (`chat-sandbox-surfaces.ts`, `seed/chat/bulk.ts`). `openDm` rebuilds the same `Rejected` that the `unavailable` constant two screens above already holds.
- Fix: import `plain` from `@avazal/testing/chat-board-builders` and delete the local copy. Set `openDm: () => unavailable`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/chat-write-api.integration.test.ts
- Status: fixed c2496ac9. sandbox provider imports plain from chat-board-builders; openDm reuses unavailable

### WRK-14: Dead key-job branch in `groupOfJob`
- Severity: low
- Files: apps/server/src/worker/worker-live.ts:38-49, apps/server/src/worker/worker-live.ts:69-75
- Problem: `run` returns early for `isKeyJob(job)` with its own `annotateLogs({ group: keyGroupOf(job) })`. `groupOfJob` is called only after that, so its `isKeyJob` branch can never run.
- Fix: drop the `isKeyJob` branch from `groupOfJob` and narrow its parameter to `Exclude<typeof WorkerJob.Type, KeyJob>`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/key-rotation-job.integration.test.ts
- Status: fixed 519606d8. dropped unreachable key-job branch; groupOfJob takes non-key jobs

### WRK-15: `GmailPullConfigShape` is exported but used only in its own file
- Severity: low
- Files: apps/server/src/worker/gmail-pull.ts:53-57
- Problem: nothing outside `gmail-pull.ts` imports `GmailPullConfigShape`. The test builds the config value through the `GmailPullConfig` tag.
- Fix: remove the `export`, or derive the shape from the `Config.all` value with `Config.Config.Success<...>` and drop the hand-written interface.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 8f464cc3. GmailPullConfigShape no longer exported

### WRK-16: `query` in test-org.ts is just an alias for `Effect.promise`
- Severity: low
- Files: apps/server/src/dev/seed/test-org.ts:40
- Problem: `const query = <A>(run) => Effect.promise(run)` adds no name, span or error mapping, unlike the `query(name, run)` helpers in packages/ai and packages/mail repositories. The sibling seed modules call `Effect.promise` directly.
- Fix: inline `Effect.promise` at its three call sites, or make it a named query with a span like the repository helpers.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/dev-sandbox.integration.test.ts
- Status: fixed 84b7d3b0. inlined the query alias as Effect.promise

### WRK-17: `refuseRealConnections` uses `Promise.all` inside `Effect.promise`
- Severity: low
- Files: apps/server/src/dev/seed/sandbox-connections.ts:56-67
- Problem: two independent queries run through `Promise.all` inside one `Effect.promise`, which the code standards ban, and the pair cannot be traced or interrupted separately.
- Fix: `Effect.all([Effect.promise(() => mailQuery), Effect.promise(() => chatQuery)], { concurrency: 2 })`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/sandbox-connections.test.ts
- Status: fixed 125004e7. Promise.all replaced with Effect.all of two Effect.promise

### WRK-18: The membership diagnostic re-implements `isJoinedRow`
- Severity: low
- Files: apps/server/scripts/slack-membership/diagnose.ts:106-108, apps/server/scripts/slack-membership/report.ts:36-37
- Problem: `totals.storedJoined` re-inlines `row.leftAt === null && !row.preview`, which `report.ts` already names `isJoinedRow` (not exported).
- Fix: export `isJoinedRow` from `report.ts` and use it in `diagnose.ts`.
- Crosses areas: no
- Risk: low ; Test: apps/server/scripts/slack-membership/report.test.ts
- Status: fixed cf13b79f. isJoinedRow exported from report.ts and used in diagnose.ts

### WRK-19: The diagnostic's default channel lists are hard-coded for one workspace
- Severity: low
- Files: apps/server/scripts/slack-membership/report.ts:5-25, apps/server/scripts/slack-membership/diagnose.ts:47-49
- Problem: `AVAZAL_SHOWN` and `SLACK_SHOWN` are lists of one customer workspace's channel names, used as the default target set. Run against any other account, the default prints only "names not found".
- Fix: drop the two constants. When no names are passed, use only the computed targets (`unreadExternalRows` and `joinedNotListed`, which `targetIds` already adds).
- Crosses areas: no
- Risk: low ; Test: apps/server/scripts/slack-membership/report.test.ts
- Status: fixed cf13b79f. dropped AVAZAL_SHOWN/SLACK_SHOWN; no names means computed targets only

### WRK-20: Percentile/median helpers are copied across bench scripts
- Severity: low
- Files: apps/server/scripts/perf/bench-api.ts:156-158, apps/server/scripts/perf/bench-chat-search.ts:147-154, apps/server/scripts/perf/push-lane.ts:159-164, apps/server/scripts/chat-read-timings.ts:172-173
- Problem: four hand-written nearest-rank percentile functions, each slightly different (q in 0..1 or 0..100, sorted in place or copied).
- Fix: add one `scripts/perf/percentile.ts` exporting `percentile(samples, q)` with q in 0..1 and use it in all four.
- Crosses areas: no
- Risk: low ; Test: none (bench output only)
- Status: fixed ab18ad86. one scripts/perf/percentile.ts (q in 0..1) used by bench-api, bench-chat-search, push-lane, chat-read-timings

### WRK-21: `chat-read-timings` matches an Option by hand
- Severity: low
- Files: apps/server/scripts/chat-read-timings.ts:216-223
- Problem: `page.pipe((value) => value._tag === "Some" ? ... : undefined)` checks the Option's tag by hand in place of using the Option API.
- Fix: `Option.flatMap(page, (value) => Option.fromNullable(value.messages.find(...) ?? value.messages.at(0))).pipe(Option.getOrUndefined)`.
- Crosses areas: no
- Risk: low ; Test: none (bench script)
- Status: fixed d3500416. Option.flatMap/fromNullable/getOrUndefined instead of manual tag check

### WRK-22: `chat-sandbox-provider.ts` is 318 lines and holds both the session and the provider
- Severity: low
- Files: apps/server/src/dev/chat-sandbox-provider.ts:44-318
- Problem: the file holds the shared state and timestamp generator, about 185 lines of `ChatSession` methods, and the provider-level `act`/`linkOut`. It is past the 200-line limit. Surfaces were already split out into `chat-sandbox-surfaces.ts`.
- Fix: move `session(self)` with `send`, `schedule` and `upload` into `chat-sandbox-session.ts`, which takes the state `Ref` and `nextMicros`, the same way `makeSandboxSurfaces` is split out. Keep the provider object in the current file.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/chat-write-api.integration.test.ts
- Status: fixed 4fd21041. sandbox session split into chat-sandbox-session/-message/-pending; provider file 87 lines


## SRVT: apps/server tests

### SRVT-1: Outbox settle-grace and lease tests race the wall clock
- Severity: high
- Files: apps/server/tests/outbox.integration.test.ts:625-646, apps/server/tests/outbox.integration.test.ts:228-235, apps/server/tests/worker-harness.ts:191-199, packages/mail/src/services/outbox.ts:291-305
- Problem: The "crash after the sent write" test captures `now`, finishes the row at `now`, runs `compose.get` + a first `outbox.sweep()` and expects the draft to still exist (`withinGrace` is `Right`), then `wait(300)` against a 200 ms `settleGrace`. `sweep` settles rows older than `Clock.now - settleGrace`, so if the DB round trips between `finish` and the first sweep take over 200 ms (CI load), the draft is deleted early and the test fails. The lease test likewise sleeps a real 2.1 s (`wait(lease + 100)`) even though `claim` takes an explicit timestamp.
- Fix: Run both bodies under the existing `underClock` / `TestClock` pattern already used in the same file (lines 334-345, 716): `TestClock.setTime(AT)`, claim/finish with `new Date(AT)`, sweep, then `TestClock.adjust(TEST_OUTBOX_CONFIG.settleGrace)` (plus 1 ms) and sweep again. Do the same for the lease case with `TestClock.adjust(TEST_OUTBOX_CONFIG.lease)`. Then remove both `wait` calls.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/outbox.integration.test.ts
- Status: fixed ba121b3b. outbox lease and settle-grace tests run under TestClock started at now; wall-clock waits removed

### SRVT-2: Gmail pull silently drops and acks undecodable Pub/Sub messages
- Severity: high
- Files: apps/server/src/worker/gmail-pull.ts:150-163, apps/server/src/routes/webhooks/google.ts:22-25, apps/server/tests/gmail-pull.integration.test.ts:105
- Problem: `pullOnce` runs `Option.toArray(decodeGmailNotification(...))`, so a message that fails to decode is dropped with no log, and its `ackId` is still acknowledged. If Google changes the payload shape, every notification disappears with no signal. The push webhook logs `gmail push payload undecodable` for the same case, so the two paths are inconsistent. The only gmail-pull test covers the happy path.
- Fix: Before notifying, split the received messages into decoded and undecodable. Log `Effect.logWarning("gmail pull payload undecodable")` with the `ackId` count as an annotation, keep acking them as today, and notify only the decoded ones. In gmail-pull.integration.test.ts, add a case where `PubSubFake.publish` receives a non-JSON body. Assert that the message is acked and that no `mail_event` rows are written.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (extend apps/server/tests/gmail-pull.integration.test.ts)
- Status: duplicate of WRK-3

### SRVT-3: Leaving a workspace never tests that the member's Slack accounts are disconnected
- Severity: medium
- Files: apps/server/src/adapters/member-accounts.ts:23-49, apps/server/tests/membership.integration.test.ts:168-215
- Problem: `MemberAccountsLive.deactivate` disconnects mailboxes and then every non-revoked `chat_account` the departing member owns. The membership test only seeds a mail account and asserts `Disconnected`. Nothing tests the chat branch, so a regression would leave a departed member's Slack token live inside the workspace (an access leak). The adapter also runs its own drizzle query against `chat_account`, while similar queries live in packages/chat and packages/chat-sync repositories.
- Fix: In the "leaving records the departure" test, connect Slack for the leaver with `connectSlack` from chat-write-harness.ts and assert the `chat_account.status` after `/organization/leave`. Then move `connectedChatAccounts` behind `ChatDisconnect` or a chat-sync repository method, so the adapter only orchestrates.
- Crosses areas: yes (packages/chat-sync for the repository move)
- Risk: low ; Test: needs characterisation test (apps/server/tests/membership.integration.test.ts)
- Status: fixed e52ace4c. membership test links Slack for the leaver and asserts the chat account is removed on leave; moving connectedChatAccounts into chat-sync deferred: crosses CSYNC (same move as SRV-9)

### SRVT-4: Chat link rejection mapping has no test anywhere
- Severity: medium
- Files: apps/server/src/adapters/account-hooks.ts:11-43, packages/chat-sync/src/services/connect-chat.ts
- Problem: `makeChatAccountHooks` maps `ChatConnectAccountMismatch` to `LinkRejected{wrong_account}` and `ChatWithoutOrganization` to `LinkRejected{no_organization}`, and it rethrows `Cause.squash` into better-auth. Neither error tag appears in any test in the repo, and the auth-handler unit test only covers the redirect after `LinkRejected`. If the mapping regresses, a Slack link with the wrong account ends in a raw 500 or links the wrong identity.
- Fix: In chat-slack-identity.integration.test.ts, add two cases. First, consent as a different Slack user than the one already linked (SlackFake `consentAs`), and assert that the callback redirects with `error=wrong_account` and that no new `chat_account` row exists. Second, link from a session with no active organization, and assert `error=no_organization`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 7c19853d. unit test characterises ChatConnectAccountMismatch/ChatWithoutOrganization -> LinkRejected codes

### SRVT-5: Wall-clock latency budgets asserted inside integration tests
- Severity: medium
- Files: apps/server/tests/first-run.integration.test.ts:37-38,221-260,306-331, apps/server/tests/chat-realtime.integration.test.ts:145-146, apps/server/tests/send-api.integration.test.ts:38,52-53, apps/server/tests/ramp.integration.test.ts:64,89-104
- Problem: Several tests assert on real elapsed time: first-run within 10 s or 2 s (`Date.now()`), chat realtime within 1 s, and the send-api undo window under `UNDO + 1500 ms`. These fail under CI load even when the behaviour is correct. The ramp test derives `startOfDay` from `Date.now()` before sending 21 messages, so it fails if a run crosses UTC midnight.
- Fix: Keep the functional assertions (ordering, content, status) and move the latency budgets into the existing perf lanes (`apps/server/scripts/perf/*`, `perf:sync`, `perf:push`), which already measure these paths. The chat-realtime test already logs `chat realtime latency`, so the lane can read that. For ramp, compute `startOfDay` from the response's `sendAt`, which is server-clock based, instead of from `Date.now()`.
- Crosses areas: no
- Risk: medium (drops the in-suite latency guard) ; Test: apps/server/tests/first-run.integration.test.ts, chat-realtime.integration.test.ts
- Status: fixed bcb758e1. ramp test anchors startOfDay on the server's sendAt; moving the first-run/chat-realtime/send-api latency budgets into the perf lanes deferred: crosses WRK (apps/server/scripts/perf)

### SRVT-6: `eventually` / `wait` are hand-rolled and copied across packages
- Severity: medium
- Files: apps/server/tests/worker-harness.ts:285-307, packages/ai/tests/pipeline.integration.test.ts:26-46, packages/jobs/tests/job-queue.integration.test.ts:16-28, packages/jobs/tests/standard-queue.integration.test.ts:28, packages/jobs/tests/queue-restart.integration.test.ts:17, apps/server/tests/outbox-rows.ts:118-137
- Problem: Five copies of `wait = Effect.promise(() => new Promise(r => setTimeout(r, ms)))` and three copies of a `for(;;)` / `while` polling loop exist, each timed with `Date.now()`. Every one of them is something Effect provides directly (`Effect.sleep`, `Effect.repeat` with `Schedule`, `Effect.timeout`).
- Fix: Add `packages/testing/src/eventually.ts` (export `./eventually`) that implements `eventually(probe, done, timeout)` as `probe.pipe(Effect.repeat({ until: done, schedule: Schedule.spaced("100 millis") }), Effect.timeoutFail(...))` and keeps the same die message. Point worker-harness, packages/ai and packages/jobs at it. Replace each `wait(n)` with `Effect.sleep(Duration.millis(n))` and delete the local copies.
- Crosses areas: yes (packages/testing, packages/ai, packages/jobs)
- Risk: low ; Test: every integration suite that uses them
- Status: fixed 9f45b9ed. eventually moved to @avazal/testing/eventually (Schedule-based); server wait() replaced with Effect.sleep; packages/ai and jobs copies left for their areas

### SRVT-7: The "unused push verifier" API harness is rebuilt in six files
- Severity: medium
- Files: apps/server/tests/inbox.integration.test.ts:21-32, apps/server/tests/labels.integration.test.ts:22-33, apps/server/tests/thread-bodies.integration.test.ts:29-40, apps/server/tests/refs-api.integration.test.ts:24-35, apps/server/tests/dev-sandbox.integration.test.ts:41-54, apps/server/tests/first-run.integration.test.ts:55-65, apps/server/tests/api-client.ts:16-30
- Problem: Each of these files rebuilds `WorkerHarness` plus a `makePushVerifier({jwksUrl: "http://127.0.0.1:9/certs", audience: "unused", ...})` layer by hand. That is exactly `ApiHarness`, or `apiHarness({ enabled })` in dev-sandbox, which api-client.ts already exports.
- Fix: Replace the local `Harness` with `ApiHarness` in inbox, labels, thread-bodies and refs-api, and use `apiHarness({ enabled })` in dev-sandbox. Export `UnusedPushVerifier` from api-client.ts and use it in first-run's `harness`. Drop the now-unused `makePushVerifier` and `PushVerifier` imports.
- Crosses areas: no
- Risk: low ; Test: the six suites listed
- Status: fixed 2585a7f5. inbox/labels/thread-bodies/refs-api use ApiHarness, dev-sandbox apiHarness, first-run UnusedPushVerifier

### SRVT-8: Browser-session bootstrapping and origin constants are copied into ~20 files
- Severity: medium
- Files: apps/server/tests/worker-harness.ts:68-69,325-336, apps/server/tests/access.integration.test.ts:12-24, apps/server/tests/access-leaks.integration.test.ts:17-33, apps/server/tests/authentication.integration.test.ts:17-27, apps/server/tests/organization.integration.test.ts:23-35, apps/server/tests/scheduling-preferences.integration.test.ts:9-22, apps/server/tests/change-requests-api.integration.test.ts:10-62, apps/server/tests/membership.integration.test.ts:24-29, apps/server/tests/compose.integration.test.ts:70-74, apps/server/tests/chat-slack-identity.integration.test.ts:15-29, apps/server/tests/chat-write-harness.ts:27,36-48, apps/server/tests/send-api-calls.ts:5-6
- Problem: `"http://127.0.0.1:3003"` and `"http://localhost:3005"` are redeclared 23 times (compose.ts inlines them). `browserSession((r) => auth.handler(r), API_ORIGIN, WEB_URL)` is rebuilt in 12 places. `access-leaks.ownerOf` is a byte-for-byte copy of `access.ownerOf`. The Slack consent dance (`oauth2/link` → follow consent → callback) exists twice: `linkSlack` in chat-write-harness and `finishConsent` in chat-slack-identity.
- Fix: Export `API_ORIGIN`, `WEB_URL` and an `authSession = Effect.map(Auth, auth => browserSession(r => auth.handler(r), API_ORIGIN, WEB_URL))` from worker-harness.ts, which already defines and uses these internally. Replace the local copies with these exports. Export `linkSlack` from chat-write-harness and reuse it in chat-slack-identity.
- Crosses areas: no
- Risk: low ; Test: the suites listed
- Status: fixed 2e65f4b9. API_ORIGIN, WEB_URL and authSession exported from worker-harness and reused across the server tests (auth-handler/loopback unit tests keep literals to avoid importing the integration harness; chat-slack-identity's finishConsent differs from linkSlack and stays)

### SRVT-9: `signUpWithSession` throws away the Member, so ~10 files re-query it by email
- Severity: medium
- Files: apps/server/tests/worker-harness.ts:323-336, apps/server/tests/chat-read-harness.ts:26-40, apps/server/tests/chat-write-harness.ts:77-90,195-205, apps/server/tests/contacts-api.integration.test.ts:32-46, apps/server/tests/contacts-search.integration.test.ts:15-26, apps/server/tests/compose.integration.test.ts:85-94, apps/server/tests/key-lifecycle.integration.test.ts:25-45, apps/server/tests/first-run.integration.test.ts:130-140, apps/server/tests/membership.integration.test.ts:31-40, apps/server/tests/authentication.integration.test.ts:31-40
- Problem: `signUpAndOpen` returns `Option<Member>` (userId, organizationId, memberId). `signUpWithSession` drops it and returns only the session. Each caller then writes its own `select user.id / member.organizationId ... where user.email = slug@acme.test` (`ownerOf`, `userIdOf`, `organizationOfUser`, ...), in three different styles: `throw new Error`, `Effect.dieMessage`, or `?? ""`.
- Fix: Add `signUpAsOwner(slug)` to worker-harness that returns `{ session, owner: Member }` and dies on `None`. Implement `signUpWithSession` as `Effect.map(signUpAsOwner(slug), ({ session }) => session)` so existing callers are untouched. Replace the per-file email lookups with `owner` from it.
- Crosses areas: no
- Risk: low ; Test: the suites listed
- Status: fixed 16b4cbff. signUpAsOwner returns { session, owner }; email lookups removed in chat-read-harness, contacts-api, contacts-search, key-lifecycle, compose (authentication/membership/first-run lookups serve other purposes and stay)

### SRVT-10: Gmail mailbox-row seeding is duplicated instead of living in packages/testing
- Severity: medium
- Files: apps/server/tests/contacts-api.integration.test.ts:95-104, apps/server/tests/compose.integration.test.ts:95-104, apps/server/tests/key-lifecycle.integration.test.ts:47-56, apps/server/tests/membership.integration.test.ts:181-190, packages/testing/src/fixtures.ts
- Problem: Four server tests insert the same `mail_account` row by hand (`provider: "gmail", status: "Live", createdAt/updatedAt`). packages/ai, contacts, deliverability and mail tests carry further copies. packages/testing/fixtures.ts already holds `seedOrganization` / `seedMember` for this kind of seeding.
- Fix: Add `seedMailAccount({ id, organizationId, userId, email, at = new Date(0) })` to packages/testing/src/fixtures.ts and use it in the four server tests (and the package tests, in their own areas).
- Crosses areas: yes (packages/testing; package test copies belong to their areas)
- Risk: low ; Test: the suites listed
- Status: fixed 16b4cbff. seedMailAccount added to @avazal/testing/fixtures and used by the four server tests; package-test copies left for their areas

### SRVT-11: SSE readers are hand-rolled three times and leak on timeout
- Severity: medium
- Files: apps/server/tests/chat-stream.ts:6-36, apps/server/tests/first-run.integration.test.ts:212-243,298-327, apps/server/tests/gmail-webhook.integration.test.ts:128-162
- Problem: `chat-stream.openStream` already parses SSE frames with a scoped `reader.cancel()` finalizer, but it hardcodes `/v1/chat/events`. first-run (twice) and gmail-webhook re-implement reading `/v1/mail/events` with `(stream.body as ReadableStream<Uint8Array>)` casts. They call `reader.cancel()` only after a successful `Effect.timeout`, so a timeout or failure leaves the stream open while the runtime disposes.
- Fix: Change `openStream(cookie)` to `openStream(path, cookie)` (update chat callers to pass `/v1/chat/events`) and use it in first-run and gmail-webhook, reading `next` until a `data:` frame arrives. Remove the manual readers and the casts.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/first-run.integration.test.ts, gmail-webhook.integration.test.ts, chat-*.integration.test.ts
- Status: fixed e0dc0ede. openStream(path, cookie) used by first-run and gmail-webhook; hand-rolled readers and casts removed

### SRVT-12: Fixed sleeps stand in for "nothing more happens"
- Severity: low
- Files: apps/server/tests/sync-mailbox.integration.test.ts:137, apps/server/tests/dev-sandbox.integration.test.ts:382,480, apps/server/tests/first-run.integration.test.ts:257
- Problem: These tests sleep 1-3 s of real time after the last observable change and then assert that nothing else happened. That costs about 9.5 s per run, and the tests still pass if a late job lands after the sleep.
- Fix: Replace each sleep with `eventually` on the job queue being drained: `GetQueueAttributes` `ApproximateNumberOfMessages` + `ApproximateNumberOfMessagesNotVisible` = 0 via the `TestQueue` client already in the harness context. Expose this as `queueDrained` from packages/testing/test-queue.ts, then assert absence.
- Crosses areas: yes (packages/testing)
- Risk: medium ; Test: the three suites listed
- Status: deferred. stopped on coordinator wrap-up; plan: queueDrained(queue) in packages/testing/src/test-queue.ts (ApproximateNumberOf{Messages,NotVisible,Delayed}=0), wait on TestQueue + TestAiQueueResources instead of sleeps

### SRVT-13: `messagesWithSubject` decrypts every message in the shared database
- Severity: low
- Files: apps/server/tests/sealed-mail.ts:47-54, apps/server/tests/sync-mailbox.integration.test.ts:184, apps/server/tests/send-api.integration.test.ts:196
- Problem: The helper selects every `mail_message` row in the suite's shared database, opens all of them and filters by subject. Rows from earlier tests in the same `it.live` runtime can match, and the cost grows with the suite. Both callers know the account (`accountId` in sync-mailbox, `row.accountId` from `outboxRow` in send-api).
- Fix: Replace both calls with `messagesOf(accountId)` filtered by subject and delete `messagesWithSubject`.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/sync-mailbox.integration.test.ts, send-api.integration.test.ts
- Status: fixed a01adb7b. messagesWithSubject removed; callers use messagesOf(accountId)

### SRVT-14: The `Call` type is redeclared in nine files
- Severity: low
- Files: apps/server/tests/archive.integration.test.ts:23, apps/server/tests/organization.integration.test.ts:79, apps/server/tests/unarchive.integration.test.ts:18, apps/server/tests/chat-read-harness.ts:65, apps/server/tests/chat-realtime.integration.test.ts:27, apps/server/tests/read-state.integration.test.ts:16, apps/server/tests/access.integration.test.ts:41, apps/server/tests/availability.integration.test.ts:38, apps/server/tests/send-api-calls.ts:22
- Problem: `Effect.Effect.Success<ReturnType<typeof apiClient>>` is spelled out separately in each file.
- Fix: Export `type ApiCall` from api-client.ts next to `apiClient` and import it in the nine files.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 9f45b9ed. ApiCall type exported once from api-client.ts

### SRVT-15: Test helpers export symbols nothing imports
- Severity: low
- Files: apps/server/tests/canary-scan.ts:46,52, apps/server/tests/test-billing.ts:5,9
- Problem: `DumpHit`, `DumpScan`, `WaitlistedWorkspaces` and `EntitledWorkspaces` are exported, but they are used only inside their own modules. No other file in the repo references them.
- Fix: Drop the `export` keyword on all four.
- Crosses areas: no
- Risk: low ; Test: typecheck / knip
- Status: fixed 76fe990a. dropped unused exports in canary-scan.ts and test-billing.ts


## WCH: apps/web chat

### WCH-1: Stored operation ids never expire, and a failed decode after a 2xx keeps the id, so later writes on that path stay blocked
- Severity: high
- Files: apps/web/src/chat/operation-request.ts:69-74, apps/web/src/chat/operation-request.ts:86-107, packages/chat/src/repositories/chat-operations.ts:152-156, packages/chat/src/repositories/chat-operations.ts:123-130
- Problem: `claimId` reuses whatever id is stored in localStorage for an intent (actor+path+method) and never checks its age. The id is only forgotten on a decoded success, on a rejection without `outcome`, or when someone opens the receipt UI. Two cases leave it stuck:
  - After `OPERATION_RETENTION_MS` (30 days) the server answers every reuse with "This operation has expired" (`outcome: "unknown"`), so the id is kept forever. Every later write to that path (schedule in a conversation, invite members, usergroup write, connect invite, set photo) fails in that browser.
  - If the server returns 2xx and `decode` throws (for example version skew between server and web), the `catch` keeps the id. The server then replays the same result, or rejects a new body as "awaiting confirmation".
- Fix: in `claimId`, drop a stored id when `Date.now() - operationStartedAt(id) >= OPERATION_RETENTION_MS`. Both are already exported from `@avazal/schema/chat-operation-result`. In `operationRequest`, call `forgetIntent(intent, id)` as soon as `request` resolves, before decoding, because the server has already recorded the outcome. Only decoding then remains inside the error path.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/operation-request.test.ts (add cases for an expired stored id and for a decode failure after 2xx)
- Status: fixed 1a861448 (partial). claimId prunes stored ids past OPERATION_RETENTION_MS (storage key/format unchanged, test added). Forgetting the id after a 2xx whose decode fails: rejected, deliberate (existing test "malformed responses retain the receipt"): keeping it prevents a duplicate write and "Check status" clears it once the receipt reads Succeeded

### WCH-2: `openExternal` swallows permalink and link fetch failures: a blank tab opens and closes with no notice and no log
- Severity: high
- Files: apps/web/src/chat/provider-links.ts:7-20, apps/web/src/chat/message-mutations.ts:306-307
- Problem: the rejection handler only does `tab?.close()`. When "Open in Slack" (message permalink, conversation link or workspace link) fails, the user sees a tab flash and nothing else. The error is never surfaced and never logged.
- Fix: pass the error to `showChatFailure(id, "Couldn't open link", failureReason(error, service))` in the rejection branch, after closing the tab. This is the pattern `surfaces-mutations.failureNotice` already uses. **Local follow-up**: this adds a visible toast.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 716edf89 (partial). openExternal logs the failure with console.error after closing the tab (test added). Toast part: needs product decision: should a failed "Open in Slack" show "Couldn't open link"?

### WCH-3: When one member-resolve chunk fails, `createMemberResolver` un-marks every id for the workspace, including chunks that succeeded
- Severity: medium
- Files: apps/web/src/chat/member-resolver.ts:85-98
- Problem: in the inner loop `send(workspaceId, all.slice(at, at + BATCH)).catch(...)` deletes `requested` keys for all ids in `all`, not just the failed chunk. One failed batch of 100 re-enables resolution of every id in that flush, so ids that already resolved get sent again.
- Fix: bind `const chunk = all.slice(at, at + BATCH)` and delete only `chunk` ids in the `catch`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/member-resolver.test.ts (add a multi-chunk failure case)
- Status: fixed 4c28081f. a failed member-resolve chunk un-marks only its own ids (test added)

### WCH-4: Chat SSE payloads (hint, presence, typing) have a schema only on the web side; the server writes them as untyped JSON
- Severity: medium
- Files: apps/web/src/chat/chat-feed.ts:15-38, apps/server/src/routes/chat/events.ts:23-38
- Problem: `ChangedHint`, `PresenceEvent` and `TypingEvent` are defined only in web code. The server builds the same objects with `JSON.stringify` inline. Nothing checks at compile time that the two sides agree. `ChangedHint.workspaceId` is even a plain `Schema.String` rather than `ChatWorkspaceId`.
- Fix: move the three structs (with `workspaceId: ChatWorkspaceId`) to `packages/schema/src/chat.ts` (or a new `chat-stream.ts`). Encode them with `Schema.encodeSync` in `events.ts` `line`, and import them in `chat-feed.ts`. The wire format does not change.
- Crosses areas: yes (apps/server routes/chat, packages/schema)
- Risk: low ; Test: apps/web/src/chat/chat-feed.test.ts plus the server events tests
- Status: duplicate of DB-3. same SSE wire-schema finding; DB-3/SRV-4 are deferred to the cross-cutting SSE schema batch

### WCH-5: Optimistic cancel/snapshot/rollback is hand-rolled four times although `optimisticMutation` exists, and its generic helpers live in a bookmark module
- Severity: medium
- Files: apps/web/src/chat/use-chat-preferences.ts:16-37, apps/web/src/chat/use-sidebar-sections.ts:36-64, apps/web/src/chat/surfaces-mutations.ts:30-41, apps/web/src/chat/surfaces-mutations.ts:71-118, apps/web/src/chat/use-mark-conversation-read.ts:15-34, apps/web/src/data/mutate.ts:13-49, apps/web/src/tasks/tasks-mutations.ts:10, apps/web/src/tasks/task-comment-mutations.ts:7
- Problem:
  - `useLater`, `useActivityDone` and `useMessageMutations` all use `optimisticMutation` from `@/data/mutate`.
  - `useChatPreferences`, `useSidebarEdit` and `useBookmarkMutations` re-implement `cancelQueries` → `getQueryData` → patch → restore on error.
  - `useMarkConversationRead` patches without cancelling or rolling back.
  - The generic `snapshotOf` and `failureNotice` helpers are exported from `chat/surfaces-mutations.ts`, and `tasks/*` imports them from there.
- Fix:
  - Express the three hooks as `optimisticMutation({ run, scope, patch, settle })`. Keep each hook's extra `onSuccess` (set the server value) and `onError` (toast) wrappers the way `useLater` does.
  - Express the mark-read hook as `optimisticMutation` with `scope: [sidebarKey]`.
  - Move `snapshotOf` into `data/mutate.ts` and `failureNotice` next to `showChatFailure`, and update the imports in `tasks/*`.
- Crosses areas: yes (tasks/tasks-mutations.ts, tasks/task-comment-mutations.ts)
- Risk: medium ; Test: needs characterisation test (none of the four hooks has a test)
- Status: fixed a415d68d. preferences, sidebar edit, bookmarks and mark-read built on optimisticMutation via exported factories with characterisation tests (mark-read now cancels and rolls back); snapshotOf moved to data/mutate and failureNotice to chat-toasts in 7d57b043

### WCH-6: Landing a delivered outbox entry is duplicated, and `useDeliveryConfirmation` reruns its effect on every render
- Severity: medium
- Files: apps/web/src/chat/composer/use-outbox-delivery.ts:28-46, apps/web/src/chat/composer/use-outbox-delivery.ts:70-74, apps/web/src/chat/composer/use-delivery-confirmation.ts:9, apps/web/src/chat/composer/use-delivery-confirmation.ts:32-42
- Problem:
  - `settle` → `land` → `outbox.remove` is written in two places. One defers `remove` through `notifyManager.schedule` and the other does not.
  - `use-delivery-confirmation` imports the plain function `land` from a hook module.
  - The effect depends on `entries` (a fresh `.filter` array each render) and `results` (a fresh `useQueries` array), so it runs after every render and walks the query cache each time.
- Fix:
  - Move `land` plus a `landEntry(queryClient, outbox, entry, message)` helper (settle, land, scheduled remove) into `composer/outbox-landing.ts`, and call it from both hooks.
  - In `useDeliveryConfirmation`, use `useQueries({ combine })` to compute the landed `(entry, copy)` pairs. Drive the effect from a stable key such as the joined landed entry ids.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/composer/outbox-delivery.test.ts (needs characterisation test for the confirmation path)
- Status: fixed a60e00f9. landEntry in composer/outbox-landing used by both delivery hooks; useDeliveryConfirmation derives landed copies in useQueries combine and lands only when the landed set changes (landEntry test added)

### WCH-7: Canvas and list tab prefetch is implemented twice
- Severity: medium
- Files: apps/web/src/chat/use-tab-warmup.ts:16-56, apps/web/src/chat/conversation-prefetch.ts:35-67
- Problem: `useTabWarmup` and `warmTabs` both build `{ workspaceId, conversationId, fileId }` and prefetch `tasksQuery` + `taskViewQuery` for lists and `canvasDocumentQuery` for canvases. The capability checks are copied. Only the backend source differs: context in one, `API_SURFACES_BACKEND` in the other.
- Fix: add `prefetchTab(queryClient, backend, workspace, conversationId, panel)` in `conversation-prefetch.ts`. Have `warmTabs` map over the tab ids, and have `useTabWarmup` call it with the context backend.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/conversation-prefetch.test.ts
- Status: fixed bd490e19. prefetchListTab/prefetchCanvasTab in chat/tab-prefetch.ts used by useTabWarmup (context backend) and warmTabs (API backend)

### WCH-8: The EventSource reconnect loop is copied from mail
- Severity: medium
- Files: apps/web/src/chat/use-chat-events.ts:27-86, apps/web/src/mail/mail-event-source.ts:28-72
- Problem: `useChatEvents` re-implements `connectMailEvents`: open, reset `attempt` on open, close on `CLOSED`, jittered `reconnectDelay` via `setTimeout(Math.random())`, clear timer on teardown. It imports only `reconnectDelay` from mail. Two copies of reconnect behaviour drift independently, and neither copy injects the timer or random source.
- Fix: generalise `connectMailEvents` into `lib/reconnecting-event-source.ts`: `connectEvents({ create, listeners: Record<string, handler>, onMessage, onOpen, setTimer, clearTimer, random })`. Use it from `use-mail-events.ts` and `use-chat-events.ts`. The chat hook keeps only `catchUp` and the listeners.
- Crosses areas: yes (mail/mail-event-source.ts, mail/use-mail-events.ts)
- Risk: medium ; Test: existing mail-event-source tests, plus needs a characterisation test for chat events
- Status: fixed f5d81469. chat/chat-event-stream connectChatEvents runs on lib/event-stream connectEventStream (characterisation test); also closes the chat half of WML-5. Chat e2e (20, 39-slack-typing, 31) fail identically on main (chat sidebar never renders on the hermetic stack)

### WCH-9: Request payloads that already have schemas are encoded by hand
- Severity: medium
- Files: apps/web/src/chat/directory-api.ts:42-48, apps/web/src/chat/directory-api.ts:173, apps/web/src/chat/directory-api.ts:175-178, apps/web/src/chat/chat-write-api.ts:40, apps/web/src/chat/chat-write-api.ts:66
- Problem:
  - `encodeStatus` redeclares a struct identical to `MemberStatus` from `@avazal/schema/chat`, which is the `setStatus` payload.
  - `setMyDnd` hand-encodes `until.toISOString()` instead of using `DndRequest`.
  - `scheduleMessage` hand-encodes `sendAt` with `encodeDate` instead of `ScheduleMessageRequest`.
  - If the contract changes, these silently diverge.
- Fix: use `Schema.encodeSync(MemberStatus)`, `Schema.encodeSync(DndRequest)` and `Schema.encodeSync(ScheduleMessageRequest)` (with the optional fields defaulted the way `ScheduleBody` already allows), and delete `encodeDate`. The encoded JSON is identical.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (assert request bodies)
- Status: fixed e6c09c86. scheduleMessage encodes ScheduleMessageRequest (body test added; server re-encodes the decoded command so the operation fingerprint is unchanged). setStatus/setDnd were already schema-encoded on main

### WCH-10: `video-preferences` hand-rolls JSON.parse with an `as` cast and field checks, although `storedSchema` exists
- Severity: medium
- Files: apps/web/src/chat/video-preferences.ts:17-59, apps/web/src/lib/stored-schema.ts:3-30
- Problem: `parseVideoPreferences` does `JSON.parse`, casts the result `as Record<string, unknown>` and type-checks fields by hand, with three try/catch blocks around localStorage. `storedSchema` (used in `operation-request.ts` and `use-later-reminders.ts`) already handles parse, decode and storage errors.
- Fix: decode with `storedSchema(KEY, Schema.Struct({ muted: Schema.Unknown, rate: Schema.Unknown, volume: Schema.Unknown }).pipe(Schema.partial), {})`. Map each field through `Schema.decodeUnknownOption(Schema.Boolean | Schema.Literal(...MEDIA_RATES) | Schema.Number.pipe(Schema.between(0, 1)))` with the per-field default. This keeps the current per-field fallback. Write with `.write`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/video-preferences.test.ts
- Status: fixed 1724dfb6. video preferences read/write through storedSchema with per-field Schema fallbacks; same key and JSON (tests cover junk, blocked storage, written bytes)

### WCH-11: Full `ChatMessage` and `ChatFile` literals are copied in four places
- Severity: medium
- Files: apps/web/src/chat/placeholders.ts:29-62, apps/web/src/chat/saved-placeholders.ts:26-42, apps/web/src/chat/composer/outbox.ts:166-198, apps/web/src/chat/surface-placeholders.ts:12-34, apps/web/src/tasks/task-comment-mutations.ts:70-86
- Problem: each site spells out every `ChatMessage` field (`system: null`, `attachments: []`, `thread: null`, `restricted: null`, and so on) or every hosted `ChatFile` field. Adding a field to the schema means editing every copy.
- Fix: add `blankMessage({ conversationId, id, sentAt, author, content, files? })` and `hostedFile({ id, name, mimeType, size })` in `chat/blank-message.ts`. Build the four message sites and two file sites from them.
- Crosses areas: yes (tasks/task-comment-mutations.ts)
- Risk: low ; Test: apps/web/src/chat/composer/outbox.test.ts
- Status: fixed 939db17e. blankMessage/hostedFile in chat/blank-message.ts build placeholders, saved placeholders, pending outbox messages/files, surface placeholder files and task comment drafts

### WCH-12: "Plain string → one-section RichText" is reimplemented in four modules
- Severity: medium
- Files: apps/web/src/chat/app-content/slack-text.ts:13-16, apps/web/src/chat/composer/use-share-snippet.ts:17-24, apps/web/src/components/chat/legacy-card-fields.ts:6-11, apps/web/src/tasks/value-input.ts:110-115
- Problem: four copies build `{ blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }] }`, with slightly different empty-string handling: `plainRich` and `plainContent` return empty for blank input, the other two do not.
- Fix: add `plainRichText(text)` next to `EMPTY_RICH_TEXT` in `packages/schema/src/chat-rich-text.ts`, returning empty blocks for `""`. Use it in `plainRich` and `plainContent`, with `.trim()` at the call site for the snippet. Use the unconditional single-section form in the legacy-card and tasks sites so their behaviour does not change.
- Crosses areas: yes (components/chat, tasks, packages/schema)
- Risk: low ; Test: apps/web/src/chat/app-content/slack-blocks.test.ts
- Status: fixed dbdd2dbd. textSection/plainRichText beside EMPTY_RICH_TEXT in @avazal/schema/chat-rich-text; slack-text, snippet share, slack table/rich blocks, legacy card fields and task values use them (blank handling unchanged; test added)

### WCH-13: The `chat/` logic layer depends on `components/`, and some of it renders JSX
- Severity: medium
- Files: apps/web/src/chat/composer/use-composer-engine.ts:23, apps/web/src/chat/composer/use-composer-suggestions.ts:24, apps/web/src/chat/composer/use-absent-agents.ts:14, apps/web/src/chat/chat-toasts.tsx:1-132, apps/web/src/chat/chat-menu-items.tsx:17-27, apps/web/src/chat/use-activity-done.tsx:15, apps/web/src/chat/use-activity-done.tsx:43-50
- Problem:
  - `ComposerContextValue` (the engine's own return contract) is declared in `components/chat/composer/composer-context.ts`.
  - The `usePeople` and `useUsergroups` data hooks live in `components/chat/directory/use-directory-data.ts`.
  - Three `.tsx` files in `chat/` render toasts and menu icons, importing mail and shell icon components.
  - The dependency direction is therefore cyclic between `chat` and `components/chat`.
- Fix:
  - Move the `ComposerContextValue` type into `chat/composer/composer-engine-types.ts`; `composer-context.ts` imports it from there.
  - Move `use-directory-data.ts` to `chat/use-directory-data.ts`.
  - Move `chat-toasts.tsx` and `chat-menu-items.tsx` to `components/chat/`, and move the toast call out of `use-activity-done.tsx` into a `showDoneToast` in `chat-toasts`, so the hook becomes `.ts`.
  - These are pure moves with import updates.
- Crosses areas: yes (components/chat)
- Risk: low ; Test: typecheck + existing chat-menu-items.test.tsx
- Status: deferred. crosses components/chat (WCC/WCS): moving chat-toasts (23 importers), chat-menu-items, use-directory-data (11 importers) and ComposerContextValue is a ~40-file move in the contended chat UI; no behaviour gain. Better done by the components/chat owner in one pass

### WCH-14: `chat-http.json` plus per-module `decodeUnknownSync` constants duplicates `lib/api.requestJson`
- Severity: medium
- Files: apps/web/src/chat/chat-http.ts:8-9, apps/web/src/chat/chat-api.ts:27-40, apps/web/src/chat/chat-write-api.ts:28-34, apps/web/src/chat/directory-api.ts:33-41, apps/web/src/chat/surfaces-api.ts:23-28, apps/web/src/chat/saved-api.ts:23-33, apps/web/src/lib/api.ts:60-65
- Problem:
  - `requestJson(schema, path, init)` is used about 50 times elsewhere in web.
  - The chat API modules instead pair `json()` with a hand-maintained table of `decodeX` constants (10 in `chat-api.ts` alone).
  - `chat-api.getJson` is a one-line wrapper over `json`.
  - `operation-request.ts:36`, `slack-connect-api.ts:12` and `featured-workflows-api.ts:11` hand-build `/v1/chat/...` paths that `workspacePath` and `conversationPath` already produce.
- Fix: replace `decodeX(await json(path, init))` with `requestJson(X, path, init)`. Delete `chat-http.json` and `getJson`. Use `workspacePath` and `conversationPath` for the three hand-built paths. The URLs and decoding stay the same.
- Crosses areas: no
- Risk: low ; Test: existing api tests (featured-workflows-api.test.ts, operation-request.test.ts) + typecheck
- Status: fixed a280a2ab. chat API modules call lib/api requestJson; chat-http json and chat-api getJson deleted; operation receipt, Slack Connect and featured-workflow paths use workspacePath/conversationPath (e2e 23/26/37/38 match main's flake pattern)

### WCH-15: Four hand-rolled try/catch URL parsers
- Severity: low
- Files: apps/web/src/chat/link-label.ts:10-16, apps/web/src/chat/link-media.ts:11-17, apps/web/src/chat/composer/links.ts:27-33, apps/web/src/chat/featured-workflows-api.ts:20-32
- Problem: each module defines its own `try { new URL(x) } catch { return null }`. The repo already uses `URL.canParse` in `bookmark-cache.ts` and `packages/schema`.
- Fix: use `URL.parse(value)` (returns `null` on failure) in all four places, or `URL.canParse` followed by `new URL`. Also move `workflowTriggerFromLink` into `chat/featured-workflow-link.ts`, out of the API module.
- Crosses areas: no
- Risk: low ; Test: link-label.test.ts, link-media (via link-unfurls.test.ts), composer/links.test.ts, featured-workflows-api.test.ts
- Status: fixed fcd95598. link-label, link-media, composer/links and the workflow-link parser use URL.canParse (URL.parse skipped: Safari 17 lacks it); workflowTriggerFromLink moved to chat/featured-workflow-link.ts with its test

### WCH-16: Skin-tone names are parsed in three places with different code
- Severity: low
- Files: apps/web/src/chat/emoji.ts:54, apps/web/src/chat/emoji.ts:81-85, apps/web/src/chat/composer/use-composer-editor.ts:55, apps/web/src/chat/composer/use-composer-editor.ts:292-299
- Problem: `emoji.ts` splits on `"::skin-tone-"` twice and the composer uses its own `EMOJI_TONE` regex to turn `name::skin-tone-N` into `{ name, skinTone }`.
- Fix: export `splitSkinTone(name): { base, tone?: number }` and `withTone(base, tone)` from `chat/emoji.ts`, and use them in all three sites.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/emoji.test.ts
- Status: fixed b998972a. splitSkinTone/withTone in chat/emoji.ts used by emojiGlyph, skinToneName and the composer (tone validated with SkinTone schema; test added)

### WCH-17: `tsToDate` duplicates the Slack ts parser in packages/slack
- Severity: low
- Files: apps/web/src/chat/message-ts.ts:1-6, packages/slack/src/mapping/ts.ts:1-15
- Problem: web keeps its own ts regex and parser. `packages/slack` has the canonical one, which keeps milliseconds, but does not export it.
- Fix: add `"./ts": "./src/mapping/ts.ts"` to `packages/slack/package.json` exports. Implement the web helper as `const d = tsToDate(ts); return isValid(d) ? d : null`, or delete it and call the package directly in `message-share.tsx`. The result differs by under a second, and the share header shows minute precision.
- Crosses areas: yes (packages/slack)
- Risk: low ; Test: apps/web/src/chat/message-ts.test.ts (update the expected millis)
- Status: fixed cd3eec00. @avazal/slack exports ./ts; message-share uses optionalTsDate; web message-ts and its test deleted (package tests cover the parser)

### WCH-18: The `latest.current = {...}` ref is written during render where `useEffectEvent` is the repo's pattern
- Severity: low
- Files: apps/web/src/chat/use-chat-notifications.ts:88-143, apps/web/src/chat/use-later-reminders.ts:28-74
- Problem: both hooks mutate a ref during render so that a long-lived subscription or interval can read fresh props. React considers render-time ref writes unsafe under concurrent rendering. `use-chat-desktop-commands.ts` and `use-outbox-delivery.ts` in the same folder already use `useEffectEvent` for this.
- Fix: wrap `evaluate`/`show` and `check` in `useEffectEvent`, and drop the `latest` refs. Effect deps stay `[router, queryClient, workspaceId]` and `[router]`.
- Crosses areas: no
- Risk: low ; Test: notify-rules.test.ts, later-reminders.test.ts (the pure parts), needs characterisation test for the hooks
- Status: fixed 2aad5489. useChatNotifications evaluate and useLaterReminders check wrapped in useEffectEvent, latest refs dropped (no hook render harness exists for a characterisation test; pure parts covered by notify-rules/later-reminders tests)

### WCH-19: Several files go past 300 lines and mix responsibilities
- Severity: low
- Files: apps/web/src/chat/composer/use-composer-editor.ts:1-429, apps/web/src/chat/app-content/slack-blocks.ts:1-380, apps/web/src/chat/chat-view.ts:1-373, apps/web/src/chat/message-mutations.ts:1-314
- Problem:
  - `use-composer-editor.ts` mixes DOM helpers (`detect`, `placeCaretAtEnd`, `applyShortcuts`, `linkShortcut`) with the hook.
  - `slack-blocks.ts` holds the Slack block schema union and the mapper.
  - `chat-view.ts` combines view types, URL search validation, search patch builders and panel parsing.
  - `message-mutations.ts` combines message edits, read state and clipboard actions, and `pin` duplicates the `messageMutation` helper defined a few lines above (146-156).
- Fix:
  - Move the editor DOM helpers into `composer/editor-caret.ts`.
  - Move the block schemas into `app-content/slack-block-schema.ts`.
  - Split `chat-view.ts` into `chat-view.ts` (types, `chatView`, `messageAnchor`), `chat-search.ts` (`validateChatSearch`) and `chat-search-patches.ts` (the `*Search` builders, `conversationPanel`, `panelParam`).
  - Move the read mutation and its `markUnread`/`markReadTo` into `use-read-mutation.ts`, and write `pin` as `messageMutation(run, ({ pinned }) => pinnedAs(pinned))`.
- Crosses areas: no
- Risk: low ; Test: chat-view.test.ts, slack-blocks.test.ts, composer tests
- Status: fixed 6de093bc (partial). editor DOM helpers -> composer/editor-caret.ts (6de093bc); Slack block schemas -> app-content/slack-block-schema.ts (b47b551f); read mutation/markUnread/markReadTo -> use-read-mutation.ts and pin via messageMutation (354cc549). chat-view.ts three-way split: deferred, its exports are imported by ~80 modules across components/chat (WCC/WCS areas) and it was reworked by the stream virtualization PR

### WCH-20: Outbox settle bookkeeping is in module-global maps that only grow
- Severity: low
- Files: apps/web/src/chat/composer/outbox.ts:54-65
- Problem: `settledRows` and `settledEntries` gain an entry for every sent message and are never pruned. They also live outside the `Outbox` instance that `ChatWriteContext` injects, so tests and alternative outboxes share them.
- Fix: move both collections into `createOutbox`. Have `remove` keep `settledRows` (it maps a row key) but cap it, for example by dropping entries older than the newest 500. Expose `settle`, `isSettled` and `rowKey` on the `Outbox` interface.
- Crosses areas: no
- Risk: medium ; Test: apps/web/src/chat/composer/outbox.test.ts
- Status: fixed d22ffd88 (partial). settle bookkeeping capped at the newest 500 rows (test added). Moving the maps into createOutbox: deferred, landedCopy/unlanded and streamItems (message stream keys) read them, so it means threading the outbox through the stream/virtualizer code

### WCH-21: Small misplacements and duplicates
- Severity: low
- Files: apps/web/src/chat/realtime-api.ts:16-20, apps/web/src/chat/surfaces-mutations.ts:122, apps/web/src/chat/composer/outbox.ts:51-52, apps/web/src/chat/chat-api.ts:78-86
- Problem:
  - `fetchConversationLink` and `fetchWorkspaceLink` are not realtime calls, yet they live in `realtime-api.ts`.
  - Bookmarks build `pending:${crypto.randomUUID()}` by hand although `pendingId` exists in `outbox.ts`.
  - `fetchMessages` builds its URL with a nested ternary inside a template string.
- Fix:
  - Move the two link fetchers into `chat-write-api.ts`, beside `fetchPermalink`, or into a new `provider-link-api.ts`.
  - Use `pendingId(crypto.randomUUID())` in `surfaces-mutations.ts`.
  - Extract `messagesParams(older)` returning `URLSearchParams | null` in `chat-api.ts`.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 44f382c5. link fetchers (permalink, conversation, workspace) in chat/provider-link-api.ts on requestJson; bookmarks use pendingId; fetchMessages query string in messagesQueryString


## WCC: apps/web components/chat (root)

### WCC-1: Thread mark-read is recorded as sent before it succeeds, so a failed read is never retried
- Severity: high
- Files: apps/web/src/components/chat/use-auto-read.ts:15, apps/web/src/components/chat/use-auto-read.ts:44-54, apps/web/src/chat/message-mutations.ts:272-283
- Problem: `sentThreadReads` is a module-level `Set` that gets the `conversation:root:newest` key inside `send` *before* `actions.markRead` runs. `markRead` returns `void` (fire-and-forget `read.mutate`), so if the request fails the key stays in the set. `unread` is then `false` for that thread until a new reply arrives or the page reloads, and the server never gets the read. The set also lives for the whole session. It is never cleared on sign-out or workspace switch, and it grows without bound.
- Fix: Have `markRead` report its outcome (return `read.mutateAsync(...)` from `markReadTo`, typed `Promise<unknown>`, as `edit`/`forward` already do). In `send`, add the key only after the promise resolves, and clear `attempted.current` when it rejects. Better still, move the "thread reads sent" set into the `MessageUiStore` (`createMessageUiStore`), which `MessageActionsProvider` already scopes per chat screen, so a remount or sign-out resets it.
- Crosses areas: yes (apps/web/src/chat/message-mutations.ts)
- Risk: medium ; Test: needs characterisation test (unit test with a rejecting `markRead`, asserting a second attempt after the failure); e2e apps/web/e2e/specs/07-read-state.spec.ts covers the happy path
- Status: fixed ed3c3ac4. markRead reports success; useAutoRead records a thread read only after it lands, so a failed read retries on reopen (hook test with a failing markRead). Moving the set into MessageUiStore not done (module set kept; unbounded growth is per-session strings only)

### WCC-2: Full sync sign-in errors are swallowed inside the mutation
- Severity: high
- Files: apps/web/src/components/chat/sidebar-full-sync.tsx:34-37, apps/web/src/chat/slack-sign-in.ts:51-64
- Problem: `mutationFn: () => signIn().catch(() => undefined)` turns every rejection into success. When `desktop.invoke("signInSlack")` fails (IPC failure, a desktop build without the handler), the spinner just stops: nothing is logged, and the global `MutationCache.onError` retry toast never fires. `useMutation` also cannot report `isError`.
- Fix: Drop the `.catch`, so the mutation fails and the global `MutationCache.onError` in apps/web/src/lib/query-client.ts shows its standard toast with retry. To keep it silent, pass `meta: { inlineErrors: true }` and show the failure inline. Either option changes what the user sees on failure, so it is a Local follow-up.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/components/chat/sidebar-full-sync.test.tsx (add a rejecting `signIn` case). Local follow-up (visible on failure)
- Status: duplicate of WSET-3

### WCC-3: The pending-message id prefix `"pending:"` is redeclared outside the outbox module
- Severity: medium
- Files: apps/web/src/components/chat/use-auto-read.ts:13, apps/web/src/components/chat/use-auto-read.ts:17-18, apps/web/src/chat/composer/outbox.ts:47-52, apps/web/src/chat/composer/outbox.ts:124, apps/web/src/mail/use-forward-message.ts:19, apps/web/src/components/chat/tabs/bookmark-items.tsx:21
- Problem: `outbox.ts` owns `PENDING_PREFIX` and `pendingId`, but `use-auto-read.ts` declares its own `PENDING = "pending:"`. Two other files hard-code `startsWith("pending:")`. If the outbox prefix changes, auto-read would mark optimistic rows as read and forward would pick them up.
- Fix: Export `isPendingId = (id: string) => id.startsWith(PENDING_PREFIX)` from `apps/web/src/chat/composer/outbox.ts`. Use it in `use-auto-read.ts` (delete `PENDING`), `use-forward-message.ts` and `bookmark-items.tsx`, and in `outbox.ts:124` itself.
- Crosses areas: yes (apps/web/src/chat/composer, apps/web/src/mail, components/chat/tabs)
- Risk: low ; Test: needs characterisation test for `isPendingId` (one line); existing outbox tests cover the prefix
- Status: fixed a121dcdb. isPendingId exported from chat/composer/outbox and used by outbox, auto-read and bookmark rows; bookmark drafts mint ids with pendingId (test added). mail/use-forward-message.ts left: its pending: ids come from mail/pending-replies, not the chat outbox

### WCC-4: `capabilities?.linkOut?.label ?? <fallback>` is repeated about 20 times with three different fallbacks, and one copy hard-codes "Slack"
- Severity: medium
- Files: apps/web/src/components/chat/operation-failure.tsx:61, apps/web/src/components/chat/operation-failure.tsx:76-77, apps/web/src/components/chat/delete-message-dialog.tsx:20, apps/web/src/components/chat/conversation-screen.tsx:101, apps/web/src/components/chat/chat-source-mark.tsx:17, apps/web/src/components/chat/message-source-mark.tsx:15, apps/web/src/components/chat/composer/use-forward-composer.ts:35, apps/web/src/components/chat/forward/forward-dialog.tsx:13, apps/web/src/components/chat/status/use-my-profile.ts:17, apps/web/src/chat/composer/use-outbox-delivery.ts:52
- Problem: The provider service name is derived inline everywhere. The fallbacks are `"The chat service"` in some places, `"Slack"` in others and `null` in the rest. `OperationFailure` skips the directory and always calls `failureReason(error, "Slack")`, so a Teams or sandbox workspace gets Slack wording.
- Fix: Add `useServiceLabel()` (returns `string | null`) next to `useChatDirectory` in `chat-context.tsx`, plus `serviceName(label) = label ?? "The chat service"` in `apps/web/src/chat/provider-display.ts`. Replace the inline expressions and keep each call site's current fallback, so Slack copy is unchanged. In `OperationFailure`, pass the derived label instead of the literal `"Slack"` (identical text for Slack workspaces).
- Crosses areas: yes (components/chat subdirs, components/tasks, apps/web/src/chat)
- Risk: low ; Test: needs characterisation test for `OperationFailure` reason text
- Status: fixed 6361a7c6. useServiceLabel (label or null) + useServiceName ("The chat service" fallback) in chat-context; ~30 inline copies replaced keeping each fallback; generic "Slack" literals (OperationFailure, status form, edit profile, create channel, new message) pass the label with "Slack" fallback: identical for Slack and sandbox, Teams has no provider so unreachable. Characterisation test for OperationFailure. chat/use-operation-outcome.ts "Slack" left (WCH area)

### WCC-5: The home-screen tab bar wrapper is copy-pasted into five screens
- Severity: medium
- Files: apps/web/src/components/chat/activity-tabs.tsx:34-38, apps/web/src/components/chat/threads-screen.tsx:35-39, apps/web/src/components/chat/search/search-tabs.tsx:41, apps/web/src/components/chat/later/later-screen.tsx:93, apps/web/src/components/chat/drafts/drafts-sent-screen.tsx:39
- Problem: Every home screen writes the same `<HeaderBar className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden" size="sm"><HomeTabs label=…>` wrapper by hand, and `HomeTabs` already exists to own this tab strip.
- Fix: Move the `HeaderBar` wrapper into `components/chat/home/home-tabs.tsx`, or add a `HomeTabs.Bar` part, and replace the five copies with `<HomeTabs label="…">…</HomeTabs>`.
- Crosses areas: yes (components/chat/home, search, later, drafts)
- Risk: low ; Test: e2e layout-shift spec apps/web/e2e/specs/20-chat-layout-shift.spec.ts
- Status: fixed 9c349a71. HomeTabBar (landed meanwhile by another session for Search/Drafts/Later in fc888d8b) now also used by Activity and Threads; Directory keeps its own (extra wrapper)

### WCC-6: `ChatSourceMark` and `MessageSourceMark` are near-duplicate components
- Severity: medium
- Files: apps/web/src/components/chat/chat-source-mark.tsx:6-29, apps/web/src/components/chat/message-source-mark.tsx:5-27
- Problem: Both read `capabilities`/`provider` from the directory, return `null` without a link-out, and render `<SourceMark label=… onOpen=…><ProviderMark provider=… /></SourceMark>`. The only differences are the label text, the mark size (`size-3` vs `size-3.5`) and whether `onOpen` is supplied or built from `useOpenLink`.
- Fix: Keep a single `ProviderSourceMark({ className, label: (service) => string, markClassName, onOpen })`. Rewrite `ChatSourceMark` as a thin caller that passes `() => open(to)`, and point `ThreadSourceMark` and `message-hover-bar.tsx` at it. Delete `message-source-mark.tsx`.
- Crosses areas: yes (components/chat/message/message-hover-bar.tsx, conversation-bar/conversation-bar-root.tsx)
- Risk: low ; Test: needs characterisation test (label text for both variants)
- Status: fixed ccb95a51. ProviderSourceMark(label fn, markClassName); ChatSourceMark is a thin caller; thread and hover-bar marks use it; message-source-mark.tsx deleted; characterisation test for labels

### WCC-7: The "file kind from a ChatFile" lookup and `fileTitle` are rebuilt inline at each use site
- Severity: medium
- Files: apps/web/src/components/chat/snippet-file.tsx:40-42, apps/web/src/components/chat/snippet-file.tsx:51, apps/web/src/components/chat/sent-file-chip.tsx:15-17, apps/web/src/components/chat/files/file-kind-icon.tsx:13-15, apps/web/src/chat/later-view.ts:9-10, apps/web/src/components/chat/image-frame.tsx:39, apps/web/src/components/chat/image-frame.tsx:46, apps/web/src/components/chat/blocks/file-block.tsx:6, apps/web/src/chat/file-kinds.ts:91
- Problem: `fileKindOf(fileExtension(file.name) || (file.fileType ?? ""))` is repeated in four places, and `file-block.tsx` uses only `fileType`, so the same file can get a different icon there. `file.title ?? file.name` is written inline six times although `fileTitle` exists in `@/chat/file-kinds`. The chat icon lookup also imports `fileExtension` from `@/mail/compose-attachments`.
- Fix: Add `fileKindOfFile(file: ChatFile)` to `file-kind.tsx`, built on `fileExtension`, and use it in `snippet-file`, `sent-file-chip`, `files/file-kind-icon` and `later-view`. Leave `file-block.tsx` on `fileType` unless the change is wanted, because the icon may differ. Replace the inline `file.title ?? file.name` with `fileTitle(file)`.
- Crosses areas: yes (components/chat/files, components/chat/blocks, apps/web/src/chat/later-view.ts)
- Risk: low ; Test: needs characterisation test for `fileKindOfFile`
- Status: fixed 5bf0ea28. fileKindOfFile in file-kind.tsx (test) used by snippet, sent-file chip and file-kind icon; inline file.title ?? file.name replaced with fileTitle; file-block left on fileType

### WCC-8: The plain-text RichText constructor is duplicated across the app, and `legacy-card-fields.ts` holds an unreachable branch
- Severity: medium
- Files: apps/web/src/components/chat/legacy-card-fields.ts:6-14, apps/web/src/components/chat/legacy-card-stats.tsx:20-33, apps/web/src/chat/app-content/slack-text.ts:13-16, apps/web/src/tasks/value-input.ts:110-114, apps/web/src/chat/composer/use-share-snippet.ts:22
- Problem: `{ blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }] }` is built by hand in four files, and `plainRich` already exists in slack-text.ts. In `legacy-card-fields.ts`, `fieldValue`'s string branch is dead. Its only caller, `Stats`, already renders strings through `fieldText`, and it only calls `fieldValue` when the value is *not* a string.
- Fix: Move `plainRich` to `packages/schema/src/chat-rich-text.ts` next to `plainText`. Note that it returns `{ blocks: [] }` for `""`, so keep the old shape where an empty string must still yield one block. Use it in the four sites. Delete `legacy-card-fields.ts`, inline `typeof field.value === "string"` in `Stats`, and pass `field.value` straight to `RichTextView`.
- Crosses areas: yes (packages/schema, apps/web/src/chat, apps/web/src/tasks)
- Risk: low ; Test: needs characterisation test for `Stats` with string and rich fields
- Status: fixed b6698f27. legacy-card-fields.ts deleted; Stats inlines the string check (characterisation test). plainRich move landed separately as WCH-12 (dbdd2dbd)

### WCC-9: Ad hoc query keys and a raw fetch live in component hooks, outside `chatKeys`
- Severity: medium
- Files: apps/web/src/components/chat/use-file-text.ts:5-21, apps/web/src/components/chat/use-stick-to-bottom.ts:103-106, apps/web/src/components/chat/use-stick-to-bottom.ts:186, apps/web/src/chat/chat-keys.ts:34
- Problem: `useFileText` does its own `fetch` with `throw new Error(...)` and the key `["chat","snippet",href]`. `useStickToBottom` writes UI scroll state under `["chat-reading", resetKey]`. Neither key comes from the `chatKeys` factory or is workspace-scoped, so workspace-scoped invalidation and sign-out cleanup miss them. The snippet fetch is data access inside a component file.
- Fix: Move `fetchText` and a `snippetTextQuery(href)` options factory into `apps/web/src/chat/` (for example `file-text-query.ts`), with `chatKeys.snippet(href)` added to `chat-keys.ts`, and fail through the existing `@/lib/api` error path. Add `chatKeys.readingPosition(resetKey)` and use it in `use-stick-to-bottom.ts`. Keep the value shapes unchanged.
- Crosses areas: yes (apps/web/src/chat/chat-keys.ts)
- Risk: low ; Test: apps/web/src/chat/chat-keys.test.ts (add the new keys)
- Status: fixed 71de046d. fetchText + fileTextQuery moved to chat/file-text-query.ts; chatKeys.snippet and chatKeys.readingPosition added with the same key shapes (test). Kept the credentialed raw fetch rather than request() (would add a 30s timeout/no-store to file proxy reads)

### WCC-10: `useSidebarGroups` reads `Date.now()` during render instead of the directory's `now`
- Severity: medium
- Files: apps/web/src/components/chat/use-sidebar-groups.ts:48, apps/web/src/components/chat/chat-context.tsx:27
- Problem: The "show active" filter is computed with `Date.now()` in render. Rendering is impure, and the React Compiler (enabled in apps/web/vite.config.ts) memoises this computation on its reactive inputs, so the time it uses can go stale until the rows change. Every other time-based chat view (`weekStamp`, `activityTime`, `presenceLook`) uses `useChatDirectory().now`.
- Fix: Take `now` from `useChatDirectory()` and pass `now: now.getTime()` to `sidebarGroups`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (`sidebarGroups` with `show: "active"` and a fixed `now`)
- Status: fixed 1d011202. useSidebarGroups uses the directory's ticking now instead of Date.now() in render (existing sidebarGroups "active" tests cover the fixed-now filter)

### WCC-11: An effect copies `caughtUp` from the message stream into parent state
- Severity: low
- Files: apps/web/src/components/chat/message-stream.tsx:89-91, apps/web/src/components/chat/conversation-screen.tsx:106, apps/web/src/components/chat/conversation-screen.tsx:115, apps/web/src/components/chat/conversation-screen.tsx:225
- Problem: `MessageStream` derives `line.caughtUp` and pushes it to `ConversationScreen` through `useEffect(() => onCaughtUpChange?.(line.caughtUp))`. The parent then keeps its own copy in `useState` to gate `useAutoRead`. This is an effect syncing derived state, which the charlie skill bans. It costs an extra render, and the auto-read gate runs one commit behind.
- Fix: Lift `atBottom` and `useUnreadLine` into `ConversationScreen` through a `useStreamReading({ conversationId, items, scroller })` hook that owns the scroller ref. Pass its `line` and `scroller` down to `MessageStream` and compute `canMarkRead` from `line.caughtUp` directly. Delete `onCaughtUpChange` and the `caughtUp` state.
- Crosses areas: no
- Risk: medium ; Test: apps/web/e2e/specs/07-read-state.spec.ts, apps/web/e2e/specs/26-chat-jump-to-unread.spec.ts
- Status: deferred. lifting caughtUp needs the stream virtualizer and stick-to-bottom moved into ConversationScreen too (useUnreadLine depends on both); medium-risk scroll restructure with no working e2e: chat e2e (20, 26, 39-video, 20-layout-shift) fail identically on clean main because /v1/chat/* requests hang on the hermetic stack

### WCC-12: Emoji picker arrow keys jump to the wrong column across sections, and the picker matches several arrays by index
- Severity: low
- Files: apps/web/src/components/chat/use-emoji-picker.ts:76-92, apps/web/src/components/chat/use-emoji-picker.ts:12, apps/web/src/components/chat/emoji-picker.tsx:25-42, apps/web/src/components/chat/emoji-picker.tsx:84, apps/web/src/components/chat/emoji-picker.tsx:152-163, apps/web/src/components/chat/emoji-picker.tsx:201-206
- Problem: `move` treats all sections as one flat 9-column grid (`ArrowDown: 9`), but each section's `grid-cols-9` restarts at column 0. When "Frequently used" holds a count that isn't a multiple of 9, ArrowDown/ArrowUp across the boundary lands on the wrong column. `EMOJI_TONES`/`TONE_LABELS` and `ICONS`/`EMOJI_CATEGORIES` are parallel arrays matched by index. Each button also recomputes its flat offset with `slice().reduce()` during render.
- Fix: Compute `sections` with a precomputed `start` offset per section in `useEmojiPicker`, and make `move` column-aware: up/down moves to the same column in the adjacent row, clamped to that row's length. Replace the parallel arrays with records, `EMOJI_TONES = [{ tone: undefined, label: "No skin tone" }, …]` and an `icon` field on each category (or a `Record<categoryName, Icon>`).
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (pure `nextIndex(sections, index, key)`)
- Status: fixed c081ebb1. nextEmojiIndex (pure, tested) moves up/down within each section's own rows; sections carry a start offset; EMOJI_TONES records and ICONS keyed by category name

### WCC-13: `ChatScreen` uses boolean props to switch whole subtrees, and it has a needless alias
- Severity: low
- Files: apps/web/src/components/chat/chat-screen.tsx:53, apps/web/src/components/chat/chat-screen.tsx:109, apps/web/src/components/chat/chat-screen.tsx:157, apps/web/src/components/chat/chat-screen.tsx:209, apps/web/src/components/chat/chat-page.tsx:38-49
- Problem: The `alerts` boolean only decides whether `<ChatAlerts rows view />` mounts. `ChatScreen` already accepts `children`, which render in the same place, and `ChatPage` has both `data` and `view`. `const conversation = shownConversation;` is a pure alias, and `rows` is recomputed in `ChatScreen` and again in `directoryOf`.
- Fix: Remove the `alerts` prop and have `ChatPage` pass `<ChatAlerts rows={data.sidebar.data?.rows ?? []} view={view} />` as `children`. Inline `shownConversation` as `conversation`. Hoist `rows` and pass it into `directoryOf`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/components/dev/chat-preview.tsx renders without alerts (unchanged)
- Status: fixed 19ac0b39. alerts prop removed (ChatPage passes ChatAlerts as children); shownConversation alias inlined; rows hoisted into directoryOf

### WCC-14: `HeaderActions` has an unreachable default branch and only one caller
- Severity: low
- Files: apps/web/src/components/chat/header-actions.tsx:8-21, apps/web/src/components/chat/huddles/huddles-screen.tsx:15
- Problem: The only caller passes `more={false}`, so `more ?? <HeaderMoreButton …/>` never renders the default, and the `label` prop is unused.
- Fix: Inline `<HeaderBell className={iconButtonVariants({ size: "xs", variant: "faint" })} muted={false} />` in `HuddlesScreen` and delete `header-actions.tsx`.
- Crosses areas: yes (components/chat/huddles)
- Risk: low ; Test: e2e huddles screen render (existing)
- Status: fixed 0e2e8c48. HuddlesScreen renders HeaderBell directly; header-actions.tsx deleted

### WCC-15: Small style constants are copied instead of using the existing ones
- Severity: low
- Files: apps/web/src/components/chat/thread-row.tsx:33-41, apps/web/src/components/chat/thread-row.tsx:57, apps/web/src/components/chat/list-lanes.ts:1-3, apps/web/src/components/chat/sidebar-disconnected-card.tsx:14, apps/web/src/components/chat/sync-card-class.ts:1-2, apps/web/src/components/chat/block-button.tsx:23-40
- Problem: `ThreadRow` hand-writes `PLACE_LANE` exactly ("w-32.5 gap-1 font-medium text-ink-faint text-xs") and `META_LANE` ("w-16"). `SidebarDisconnectedCard` re-types the full `SYNC_CARD` string, changing only `p-2.5 gap-1.5`. In `BlockButton`, `LOOK.md.tone` and `LOOK.sm.tone` are the same object written twice.
- Fix: Use `PLACE_LANE` and `META_LANE` in `thread-row.tsx`. Use `cn(SYNC_CARD, "gap-1.5 p-2.5")` in `sidebar-disconnected-card.tsx`, where tailwind-merge resolves `p-2.5` over `p-3`. Hoist one `TONE` record in `block-button.tsx` and reference it from both sizes.
- Crosses areas: no
- Risk: low ; Test: e2e apps/web/e2e/specs/20-chat-layout-shift.spec.ts
- Status: fixed ac4a74c5. ThreadRow uses PLACE_LANE/META_LANE; disconnected card cn(SYNC_CARD, "gap-1.5 p-2.5") (same merged classes); one TONE record in BlockButton

### WCC-16: `HistoryLimitLine` re-implements `EdgeLine` and links to Slack pricing for every provider
- Severity: low
- Files: apps/web/src/components/chat/history-limit-line.tsx:5-27, apps/web/src/components/chat/history-edge-line.tsx:3-14, apps/web/src/components/chat/conversation-screen.tsx:208-210
- Problem: It copies the `h-11 … gap-3 px-6` row and both rules from `EdgeLine`. `PLANS_URL` is always `https://slack.com/pricing`, even though `provider` is any free-plan workspace's label (`ChatProviderId` includes `"teams"`).
- Fix: Give `EdgeLine` a `role`/`live` option (or a plain `EdgeRule` part) and compose `HistoryLimitLine` from it. Key the pricing URL by `ChatProviderId` in `provider-display.ts`. The URL change is a Local follow-up for Teams only, since Slack is unchanged.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed cd8bac64. HistoryLimitLine composed from EDGE_LINE + EdgeRule (markup unchanged, test). Pricing URL keyed by provider: local follow-up only if Teams ships (no Teams provider exists, Slack unchanged)

### WCC-17: `ImageUnavailable` uses a `compact` boolean to switch between two unrelated components
- Severity: low
- Files: apps/web/src/components/chat/image-unavailable.tsx:7-45, apps/web/src/components/chat/thumb-image.tsx:22
- Problem: `compact` picks a completely different tree (a bare icon tile) from the default `MediaFailure` block. The composition-patterns skill calls for explicit variants over boolean modes, and the only `compact` caller is `ThumbImage`.
- Fix: Split out `ImageUnavailableTile({ className })` into its own file, use it from `ThumbImage`, and delete the `compact` prop.
- Crosses areas: no
- Risk: low ; Test: none needed (pure markup move)
- Status: fixed 08859851. ImageUnavailableTile split out for ThumbImage; compact prop removed

### WCC-18: `SectionNameDialog` hand-rolls form state while its sibling dialogs use TanStack Form
- Severity: low
- Files: apps/web/src/components/chat/section-name-dialog.tsx:24-34, apps/web/src/components/chat/channels/edit-conversation-dialog.tsx
- Problem: Name, validation (`trimmed !== "" && trimmed !== initial`), submit guard and pending state are built with `useState` plus a manual `submit`. `edit-conversation-dialog`, `create-channel-name-step` and `add-people-dialog` all use TanStack Form.
- Fix: Follow `edit-conversation-dialog.tsx`: a `useForm` with `defaultValues: { name: initial }`, an `onSubmit` that calls `save.mutateAsync(trimmed)`, and validation in a field validator. Keep the copy and button states unchanged.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (disabled-until-changed and trim behaviour)
- Status: fixed c0c5b803. SectionNameDialog on useAppForm like EditConversationDialog; sectionNameReady (trim + changed) tested; copy and button states unchanged

### WCC-19: File names don't match their main exports, and one file uses a relative import
- Severity: low
- Files: apps/web/src/components/chat/legacy-card-source.tsx:5, apps/web/src/components/chat/legacy-card-stats.tsx:9, apps/web/src/components/chat/legacy-status-dot.tsx:3, apps/web/src/components/chat/history-edge-line.tsx:3, apps/web/src/components/chat/sidebar-nav-row.tsx:6, apps/web/src/components/chat/rail-signed-in-menu.tsx:16, apps/web/src/components/chat/sidebar-full-sync.tsx:27, apps/web/src/components/chat/sidebar-section-dialogs.tsx:6, apps/web/src/components/chat/chat-home-tab.tsx:45, apps/web/src/components/chat/operation-failure.tsx:11
- Problem: The code-standards skill says a file is named after its main export. Here `legacy-card-source` exports `Source`, `legacy-card-stats` exports `Stats`, `legacy-status-dot` exports `StatusDot`, `history-edge-line` exports `EdgeLine`, `sidebar-nav-row` exports `NavRow`, `rail-signed-in-menu` exports `SignedInMenu`, `sidebar-full-sync` exports `FullSyncCard`, `sidebar-section-dialogs` exports `SectionDialogs`, and `chat-home-tab.tsx` holds only the `homeTab` function. `operation-failure.tsx` imports `"./chat-context"` where every other file uses `@/components/chat/…`.
- Fix: Rename the exports to match their files (`LegacyCardSource`, `LegacyCardStats`, `LegacyStatusDot`, `HistoryEdgeLine`, `SidebarNavRow`, `RailSignedInMenu`, `SidebarFullSync`, `SidebarSectionDialogs`). Move `homeTab` to `apps/web/src/chat/home-tab.ts` (it is used by `components/tabs/tab-view.tsx`). Switch `operation-failure.tsx` to the `@/` alias. Rename each file deliberately and run typecheck after.
- Crosses areas: yes (components/tabs/tab-view.tsx for `homeTab`; settings/slack/full-sync-section.tsx imports RingSpinner only, unaffected)
- Risk: low ; Test: typecheck; apps/web/src/components/chat/sidebar-full-sync.test.tsx
- Status: fixed 531b4673. exports renamed to match files (LegacyCardSource, LegacyCardStats, LegacyStatusDot, HistoryEdgeLine, SidebarNavRow, RailSignedInMenu, SidebarFullSync, SidebarSectionDialogs); operation-failure alias fixed in WCC-4. homeTab move to chat/home-tab.ts rejected: it builds JSX icons, so it belongs under components

### WCC-20: Pure helpers live in hook files and are imported across hooks
- Severity: low
- Files: apps/web/src/components/chat/use-auto-read.ts:17-18, apps/web/src/components/chat/use-chat-keymap.ts:16, apps/web/src/components/chat/use-chat-keymap.ts:89-100, apps/web/src/components/chat/use-unread-line.ts:10
- Problem: `newestReadable` is a pure message selector, but it lives in `use-auto-read.ts` and is imported by `use-chat-keymap.ts`. `useEscapeToMarkRead` is a second, unrelated hook inside `use-chat-keymap.ts`, and `use-unread-line.ts` imports it from there.
- Fix: Move `newestReadable` into `apps/web/src/chat/` (for example `message-cache.ts` beside `readsThrough`, or a new `newest-readable.ts`, combined with `isPendingId` from WCC-3). Move `useEscapeToMarkRead` and the shared `blocked` predicate into `use-escape-to-mark-read.ts`.
- Crosses areas: yes (apps/web/src/chat)
- Risk: low ; Test: typecheck
- Status: fixed c3d96bfd. newestReadable -> chat/newest-readable.ts; useEscapeToMarkRead -> use-escape-to-mark-read.ts; shared chatKeyBlocked predicate

### WCC-21: `MemberName` re-implements `firstName`
- Severity: low
- Files: apps/web/src/components/chat/member-name.tsx:26-28, apps/web/src/chat/chat-directory.ts:16-17
- Problem: `first ? (shown.split(" ")[0] ?? shown) : shown` duplicates the first-name split that `firstName` already owns, and the two disagree on the fallback (`shown` vs `""`).
- Fix: Extract `firstWord(name: string) => name.split(" ")[0] ?? name` in `chat-directory.ts`, build `firstName` on it, and use it in `MemberName`. Keep `MemberName`'s current fallback.
- Crosses areas: yes (apps/web/src/chat/chat-directory.ts)
- Risk: low ; Test: needs characterisation test
- Status: fixed 11eadf6a. firstWord in chat-directory; firstName and MemberName use it (test added)

### WCC-22: `VideoAttachment` passes a no-op `onRetry` because `VideoFailureBlock` always requires one
- Severity: low
- Files: apps/web/src/components/chat/video-attachment.tsx:20-30, apps/web/src/chat/video-failure.ts:8-13, apps/web/src/components/chat/video/video-failure-block.tsx:11-21
- Problem: `knownFailure` never returns `"error"`, so the retry button cannot render here, yet the call site still has to pass `onRetry={() => undefined}`. The `href === null` guard is redundant with `failure`, because `failure` is already non-null whenever `href` is null.
- Fix: Make `onRetry` optional in `VideoFailureBlock` and render "Try again" only when `failure === "error" && onRetry !== undefined`. Drop the no-op from `VideoAttachment`.
- Crosses areas: yes (components/chat/video)
- Risk: low ; Test: apps/web/e2e/specs/39-video-player.spec.ts
- Status: fixed a5be7948. VideoFailureBlock onRetry optional (Try again only with a retry); VideoAttachment drops the no-op

### WCC-23: Thin progress tracks are drawn by hand in four places
- Severity: low
- Files: apps/web/src/components/chat/sync-bar.tsx:1-10, apps/web/src/components/mail/attachment-chip.tsx:19-22, apps/web/src/components/settings/sending-health/warm-up-row.tsx:37, packages/ui/src/components/file-chip/file-chip-progress.tsx:15
- Problem: Each one re-implements a `scaleX` progress track with its own clamp/percent conversion (`percent / 100`, a raw 0–1 value, `Math.min(Math.max(...))`). DESIGN.md's "Progress" section names the scaleX pattern but no shared primitive exists.
- Fix: Add `packages/ui/src/components/progress-track.tsx` taking `value` (0–1, clamped), `className` for the track and `fillClassName` for the fill, so each caller keeps its current colours and height, and use it in all four. Update the DESIGN.md Progress section.
- Crosses areas: yes (packages/ui, components/mail, components/settings)
- Risk: low ; Test: e2e layout-shift spec; needs a small unit test for clamping
- Status: fixed 7f084f05. ProgressTrack + progressScale in packages/ui used by sync bar, attachment upload bar, warm-up meter and file chip; DESIGN.md Progress updated; warm-up meter measured identical in light and dark


## WCS: apps/web components/chat (subdirs)

### WCS-1: Bookmark form calls `window.close()` on Save and Cancel
- Severity: high
- Files: apps/web/src/components/chat/tabs/bookmark-form.tsx:22, apps/web/src/components/chat/tabs/bookmark-form.tsx:68, apps/web/src/components/chat/tabs/bookmark-dialog.tsx:10
- Problem: Commit 158b0289 ("Give chat components one file each") moved `BookmarkForm` out of `bookmark-dialog.tsx` but left `close` behind as a module-local function there. In `bookmark-form.tsx`, `close()` and `onCancel={close}` now resolve to the DOM global `window.close`, and typecheck accepts it. On the web the dialog never closes after Save or Cancel. In the desktop app, `window.close()` from the renderer closes the BrowserWindow (`apps/desktop/src/main/window.ts:97` only saves state on close). A checker scan of all of `apps/web/src` found no other leaked DOM globals.
- Fix: Export `closeBookmarkDialog = () => setSurfacesUi({ bookmarkDialog: null })` from `@/chat/surfaces-ui`, or pass `onClose` from `BookmarkDialog` into `BookmarkForm`. Use it at both sites and in `bookmark-dialog.tsx`. Add a lint guard such as Biome `noRestrictedGlobals` for `close`, `name`, `status`, `open`, `stop`, `length` and `event`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (render BookmarkForm and assert that Cancel clears `bookmarkDialog` and that `window.close` is not called)
- Status: fixed 0d6b3749. fixed by lead

### WCS-2: One chat mutation failure is reported two or three times, and some failures use the success toast style
- Severity: high
- Files: apps/web/src/lib/query-client.ts:77, apps/web/src/components/chat/status/use-my-profile.ts:46, apps/web/src/components/chat/status/status-form.tsx:174, apps/web/src/components/chat/profile/edit-profile-dialog.tsx:168, apps/web/src/components/chat/new-message/use-open-dm.ts:43, apps/web/src/components/chat/new-message/use-new-message.ts:121, apps/web/src/components/chat/directory/use-join-channel.ts:18, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:96, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:157, apps/web/src/components/chat/channels/channel-confirm-dialog.tsx:26, apps/web/src/components/chat/delete-message-dialog.tsx:21
- Problem: The global `MutationCache.onError` toasts every failure unless `mutation.meta.inlineErrors` is set. No chat mutation sets it, while mail does (`mail/use-compose-form.ts:55`). So a failed status save shows the global toast, then `useMeMutation`'s own `showChatFailure` toast, then the inline `DialogFrame.Failure`. Dialogs that wrap another hook's `mutateAsync` in a second `useMutation` fire the global toast twice: browse join wraps `act`, `ChannelConfirmDialog` wraps `act`/`kick`, `DeleteMessageDialog` wraps `api.delete`. `useJoinChannel` and `useOpenDirectMessage` also report failures with `showChatNotice`, the auto-dismissing check-icon success toast, instead of `showChatFailure`.
- Fix: Add a shared `INLINE_ERRORS: ErrorMeta = { inlineErrors: true }` and set it as `meta` on every chat mutation whose UI renders `DialogFrame.Failure`/`OperationFailure` or its own toast. Stop nesting mutations: call the inner hook's mutation directly and read its `isPending`/`error`. Switch the two `showChatNotice` failure calls to `showChatFailure`. Local follow-up: this removes duplicate toasts and changes the failure toast style, which is visible.
- Crosses areas: yes (lib/query-client error policy, chat/use-channel-actions, chat/message-mutations)
- Risk: medium ; Test: needs characterisation test (render StatusForm with a failing backend and count toasts)
- Status: needs product decision. every part removes or restyles a toast users see: inlineErrors meta on chat mutations drops the global toast, un-nesting browse/confirm/delete mutations drops the second global toast, and showChatNotice->showChatFailure changes the toast style. Should a chat failure that already shows inline (DialogFrame.Failure/OperationFailure) or its own showChatFailure toast skip the global toast, and should join/open-DM failures use the failure toast?

### WCS-3: Photo save shows "Could not prepare the photo" for a server failure on retry
- Severity: high
- Files: apps/web/src/components/chat/profile/use-photo-save.ts:48, apps/web/src/components/chat/profile/photo-dialog.tsx:128
- Problem: `submit` reads `save.isError` from the render closure, so it is still `false` when `mutateAsync` rejects. A server failure therefore also calls `onError(PREPARE_FAILED)`, and `photo.error` stays set. The dialog hides it while `save.isError` is true. When the user retries, the mutation resets to pending, `save.isError` becomes false, and the stale "Could not prepare the photo" failure appears under the in-flight save. If a save already failed earlier, a real prepare failure is suppressed instead.
- Fix: Split the two steps: `try { request = await buildRequest(source) } catch { onError(PREPARE_FAILED); return }`, then `save.mutate(request, { onSuccess: onDone })` outside that `try`. Clear `photo.error` when a new submit starts.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (usePhotoSave with a rejecting `setMyPhoto`)
- Status: fixed 50e7a360. prepare and save are separate steps; a server failure no longer sets the prepare error and each submit clears it (hook test with rejecting setMyPhoto and an unencodable canvas)

### WCS-4: Two different `externalOrg`/`isExternal` implementations, plus a duplicate of `isInvitable`
- Severity: medium
- Files: apps/web/src/components/chat/directory/people-filters.ts:45, apps/web/src/components/chat/directory/people-filters.ts:51, apps/web/src/chat/channel-admin.ts:65, apps/web/src/chat/channel-admin.ts:131, apps/web/src/components/chat/composer/suggestions/member-suggestion.tsx:8, apps/web/src/components/chat/directory/use-directory-data.ts:13, apps/web/src/components/chat/controls/select-control.tsx:31
- Problem: `people-filters.externalOrg(member, ChatOrg[])` treats a member as external only when a home org is known. `channel-admin.externalOrg(member, Map)` treats any non-home org as external. So when the org list has no home org, the directory people tab and composer mention suggestions disagree with headers, avatars and profile badges. `isPerson` is a copy of `isInvitable` (`kind === "person" && !deleted`), and `select-control` inlines it a third time.
- Fix: Delete `externalOrg`, `isExternal` and `isPerson` from `people-filters.ts`. Call `externalOrg(member, orgsById(orgs))` and `isInvitable` from `@/chat/channel-admin` in people-tab, use-directory-data, member-suggestion, new-message-picker and select-control. Move the `externalOrg` cases in `directory-filters.test.ts` to the `channel-admin` function.
- Crosses areas: yes (chat/channel-admin)
- Risk: medium (behaviour changes only when no org is marked home) ; Test: apps/web/src/components/chat/directory/directory-filters.test.ts
- Status: fixed 52acc393 (partial). isPerson and select-control's inline copy replaced by channel-admin isInvitable. Unifying externalOrg/isExternal: needs product decision: with no org marked home, should the directory People/External filter and mention suggestions treat every non-home org as external (as headers, avatars and profile badges do)? It moves people between filters, so left as is

### WCS-5: The provider-name fallback is copied 9 times, `useServiceName` exists in the wrong file, and generic flows hard-code "Slack"
- Severity: medium
- Files: apps/web/src/components/chat/status/use-my-profile.ts:16, apps/web/src/components/chat/directory/use-join-channel.ts:22, apps/web/src/components/chat/tabs/conversation-tabs-bar.tsx:49, apps/web/src/components/chat/channels/channel-confirm-dialog.tsx:41, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:161, apps/web/src/components/chat/channels/edit-conversation-dialog.tsx:147, apps/web/src/components/chat/delete-message-dialog.tsx:20, apps/web/src/components/chat/forward/forward-dialog.tsx:13, apps/web/src/components/chat/forward/forward-footer.tsx:17, apps/web/src/components/chat/composer/use-forward-composer.ts:35, apps/web/src/components/chat/status/status-form.tsx:176, apps/web/src/components/chat/profile/edit-profile-dialog.tsx:168, apps/web/src/components/chat/new-message/use-new-message.ts:121, apps/web/src/components/chat/channels/create-channel-name-step.tsx:67
- Problem: `capabilities?.linkOut?.label ?? "The chat service"` is inlined 9 times, plus 3 in chat/ and tasks/. Forward uses a different fallback, `"Slack"`. `useServiceName()` already exists but lives in `status/use-my-profile.ts`, and only one file imports it. Provider-generic flows pass a literal `"Slack"` to `failureReason`: status, edit profile, new message, create channel.
- Fix: Move `useServiceName` to `@/chat/` (next to `provider-links.ts`). Replace every inline copy with it, including the 4 generic `"Slack"` literals. Keep `"Slack"` only in Slack-only features: connect, usergroups, featured workflows. Copy changes only for non-Slack providers.
- Crosses areas: yes (chat/composer/use-outbox-delivery, components/tasks)
- Risk: low ; Test: needs characterisation test
- Status: duplicate of WCC-4

### WCS-6: Two parallel "join channel" mutations with different cache invalidation
- Severity: medium
- Files: apps/web/src/components/chat/directory/use-join-channel.ts:9, apps/web/src/chat/use-channel-actions.ts:44, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:96, apps/web/src/components/chat/composer/notices/preview-notice.tsx:11
- Problem: `useJoinChannel` calls `backend.actOnConversation(id, "join")` and invalidates `chatKeys.workspace`, which covers everything. `useChannelActions().act` makes the same call and invalidates 5 specific keys. Browse-channels wraps `act` in a second `useMutation`. The same action can therefore leave different caches stale depending on the entry point, and it adds the nested-mutation toast issue in WCS-2.
- Fix: Make `useJoinChannel` a thin wrapper over one `act` mutation in `use-channel-actions.ts`, with one invalidation set and the error toast. Use it in directory, preview-notice and browse, where navigation stays in `onSuccess`. Delete the nested `useMutation` in browse.
- Crosses areas: yes (chat/use-channel-actions)
- Risk: medium ; Test: needs characterisation test
- Status: fixed edc8a765 (partial). both join paths take their invalidation from channelRefreshKeys (join refreshes the workspace); merging the browse nested mutation and the join toast stay with WCS-2 (product decision)

### WCS-7: `new-message-store` hand-rolls an external store that `lib/external-store` already provides, and `src/chat` imports it from components
- Severity: medium
- Files: apps/web/src/components/chat/new-message/new-message-store.ts:1, apps/web/src/lib/external-store.ts:29, apps/web/src/chat/use-run-chat-command.ts:5, apps/web/src/chat/channel-dialogs.ts:40
- Problem: The file re-implements the listeners set, emit, subscribe and `useSyncExternalStore` that `createStore`/`useStore` provide. Other dialog flags use the shared store and live in `src/chat` (`channel-dialogs.ts`, `tabs/tab-menu.ts`). As it stands, `chat/use-run-chat-command.ts` imports up into `components/chat/new-message`.
- Fix: Replace it with `const open = createStore(false)` plus `openNewMessage`/`closeNewMessage`/`useNewMessageOpen` built on `useStore`. Move it to `apps/web/src/chat/new-message-dialog.ts` and update the 5 importers.
- Crosses areas: yes (chat/use-run-chat-command)
- Risk: low ; Test: needs characterisation test
- Status: fixed ac596de9. chat/new-message-dialog.ts on createStore/useStore (test added); 5 importers updated

### WCS-8: Directory query hooks are bypassed by hand-built queries
- Severity: medium
- Files: apps/web/src/components/chat/directory/use-directory-data.ts:18, apps/web/src/components/chat/channels/member-picker.tsx:40, apps/web/src/components/chat/search/from-filter.tsx:22, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:80
- Problem: `usePeople(query)`, `useUsergroups()` and `useChannelDirectory(query)` exist. `member-picker` rebuilds `useQuery({...peopleDirectoryQuery(backend, workspaceId), select: peopleMatching(query)})` and `useQuery(usergroupsQuery(...))`. `from-filter` rebuilds `usePeople("")`. `browse-channels-dialog` rebuilds `useChannelDirectory(query)`. Each copy also pulls in `useDirectoryBackend`.
- Fix: Add an optional `workspaceId` argument to the three hooks (default: the context value) and call them from the three components.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 1e488956. usePeople/useChannelDirectory/useUsergroups take an optional workspace id; member-picker, from-filter, browse-channels use them

### WCS-9: The SVG icon factory is copied into 5 chat icon modules, with identical glyphs defined more than once
- Severity: medium
- Files: apps/web/src/components/chat/chat-icons.tsx:5, apps/web/src/components/chat/surfaces/surface-icons.tsx:5, apps/web/src/components/chat/channels/channel-icons.tsx:5, apps/web/src/components/chat/profile/profile-icons.tsx:5, apps/web/src/components/chat/composer/composer-icons.tsx:5, apps/web/src/components/shell/account-menu-icons.tsx:5, apps/web/src/components/chat/search/choice-item.tsx:4, apps/web/src/components/chat/home/filter-menu.tsx:10, apps/web/src/components/chat/profile/profile-pane.tsx:22
- Problem: Each module redeclares `IconProps`, `STROKE` and a `glyph`/`icon`/`line`/`Glyph` wrapper; `surface-icons.tsx` lines 1-26 match `chat-icons.tsx` lines 1-26 exactly. Byte-identical glyphs:
  - `ClockIcon`, `WorkflowIcon` and `AppsIcon` in both channel-icons and composer-icons.
  - `TemplateIcon` == `CanvasIcon`.
  - `CaretDownIcon`, 3 copies with stroke 1.3/1.5/1.6.
  - `PlusIcon` ≈ `PlusSmallIcon`.
  - `FolderIcon` ≈ `SectionIcon`.

  Chat also imports `CheckIcon`/`ChevronIcon`/`CloseIcon` from `components/mail/nav-icons` while `chat-icons` defines its own `CheckIcon`.
- Fix: Add one `strokeIcon(children, { size, strokeWidth })` factory: `packages/ui/src/lib/stroke-icon.tsx` if shell and mail adopt it, otherwise `components/chat/stroke-icon.tsx`. Rebuild the five modules on it. Point duplicate exports at one definition and keep each call site's size and stroke props so pixels don't change. Stop importing chat glyphs from `mail/nav-icons`.
- Crosses areas: yes (components/shell, components/mail)
- Risk: low ; Test: needs characterisation test (visual: /dev/chat light and dark)
- Status: fixed 4e949bf1. chat/surface/channel/profile/composer icons built on shell strokeGlyph, channel Clock/Template/Workflow/Apps point at composer glyphs; markup verified identical. Not done: swapping mail nav-icons Check/Chevron/Close for chat glyphs (different geometry, visible change); CaretDown/Plus/Folder variants differ in stroke so kept

### WCS-10: Combobox arrow-key cursor logic is written three times
- Severity: medium
- Files: apps/web/src/components/chat/channels/member-picker.tsx:37, apps/web/src/components/chat/forward/forward-target.tsx:33, apps/web/src/components/chat/new-message/use-new-message.ts:72
- Problem: Each file keeps `{ query, active }` state, resets `active` when the query changes, and has its own ArrowUp/ArrowDown clamp and Enter-picks-active handler (member-picker also handles Backspace). The three copies already clamp in slightly different ways: `available.length` vs `options.length`, and one guards against an empty list with `Math.max(len - 1, 0)`.
- Fix: Extract `useListCursor(count)` returning `{ query, active, setQuery, onKey(key): boolean }` into `components/chat/use-list-cursor.ts` and use it in all three. Unit-test the clamping.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (apps/web/src/components/chat/new-message/new-message-picker.test.ts covers only item building)
- Status: fixed 73ce916f. chat/use-list-cursor.ts (query + active, onKey(key, count) clamps both ends) used by member-picker, forward-target, use-new-message; hook test

### WCS-11: The "edit profile / set status" dialog pair is wired three times
- Severity: medium
- Files: apps/web/src/components/chat/profile/profile-pane.tsx:96, apps/web/src/components/chat/status/account-menu.tsx:122, apps/web/src/components/chat/self-intro-actions.tsx:20
- Problem: Each component holds a dialog state and renders `<StatusDialog open={dialog === "status"} …/>` plus `{dialog === "edit" ? <EditProfileDialog …/> : null}` with the same props (jscpd clone).
- Fix: Add `components/chat/profile/self-dialogs.tsx` exporting `SelfDialogs({ dialog, member, onClose })` and render it from the three places.
- Crosses areas: yes (components/chat root file self-intro-actions)
- Risk: low ; Test: needs characterisation test
- Status: fixed 86e03714 (partial). profile/self-dialogs.tsx used by ProfilePane and AccountMenu; root self-intro-actions.tsx left (components/chat root files under active cleanup): swap its pair for <SelfDialogs> later

### WCS-12: The "Open in <provider> ↗" button is implemented three times
- Severity: medium
- Files: apps/web/src/components/chat/link-out-label.tsx:34, apps/web/src/components/chat/channels/link-out-note.tsx:8, apps/web/src/components/chat/channels/template-link-row.tsx:7, apps/web/src/components/chat/details/link-out-row.tsx:32
- Problem: All three read `capabilities.linkOut`, return null without it, call `useOpenLink()(to)`, and render a `FOCUS_RING` button with `ArrowOutIcon`. `LinkOutNote` differs from `LinkOutLabel` only in taking `children` instead of `prefix + label`. `link-out-row` re-applies `LinkOutNote`'s exact class string to `LinkOutLabel`. `LinkOutNote` lives in `channels/` but 4 of its 5 callers are in `details/`.
- Fix: Give `LinkOutLabel` an optional `children` label and have `LinkOutNote` become `<LinkOutLabel className={NOTE} to=…>{children}</LinkOutLabel>`, keeping its classes. Build `TemplateLinkRow`'s trailing span with `LinkOutLabel`. Move `link-out-note.tsx` next to `link-out-label.tsx`.
- Crosses areas: yes (components/chat root)
- Risk: low ; Test: needs characterisation test
- Status: fixed dff2c48f (partial). TemplateLinkRow renders LinkOutLabel (markup identical apart from class order). Deferred: giving LinkOutLabel a children label, rebuilding LinkOutNote on it and moving link-out-note.tsx next to it edits root link-out-label.tsx (components/chat root under active cleanup)

### WCS-13: Chat field styles live in `channels/` and the labelled-field markup is repeated about 12 times
- Severity: medium
- Files: apps/web/src/components/chat/channels/field-styles.ts:1, apps/web/src/components/chat/directory/group-dialog.tsx:56, apps/web/src/components/chat/channels/connect-invite-form.tsx:57, apps/web/src/components/chat/channels/connect-invite-review.tsx:72, apps/web/src/components/chat/channels/edit-conversation-dialog.tsx:111, apps/web/src/components/chat/channels/create-channel-name-step.tsx:63, apps/web/src/components/chat/channels/featured-workflows-editor.tsx:58, apps/web/src/components/chat/profile/edit-profile-dialog.tsx:115, apps/web/src/components/chat/tabs/bookmark-field.tsx:23, apps/web/src/components/chat/blocks/input-block.tsx:20, apps/web/src/components/mail/compose-form.tsx:97
- Problem: `FIELD`/`FIELD_INPUT`/`FIELD_LABEL` are imported from `channels/field-styles` by status, directory, profile, tabs, blocks, details, the root section dialog and mail compose. Each dialog re-writes `<div gap-1.5><label FIELD_LABEL/><div FIELD h-8|h-9 px-*><input FIELD_INPUT/></div></div>`. `BookmarkField` already is that component under a bookmark-specific name. Link and snippet dialogs use the shared `useAppForm` `TextField` instead, so chat has two field systems.
- Fix: Move `field-styles.ts` to `components/chat/field-styles.ts`, or to `packages/ui/src/lib/field.ts` if mail keeps using it. Rename `BookmarkField` to a generic `ChatTextField` (label, id, height, input props) and use it at the repeated sites, keeping each site's classes. Keep the visuals unchanged.
- Crosses areas: yes (components/mail)
- Risk: low ; Test: needs characterisation test (visual)
- Status: fixed ff4d07b6. field-styles moved to components/chat; ChatTextField used by section, connect invite and review forms (markup verified identical). BookmarkField kept: its label-wraps-box markup focuses the input on box clicks, so swapping it would change behaviour

### WCS-14: No chat navigate helper, so `navigate({ to: ".", search }).catch(() => undefined)` is repeated 19 times
- Severity: medium
- Files: apps/web/src/mail/mail-navigation.ts:57, apps/web/src/components/chat/new-message/use-new-message.ts:46, apps/web/src/components/chat/new-message/use-open-dm.ts:31, apps/web/src/components/chat/channels/browse-channels-dialog.tsx:87, apps/web/src/components/chat/channels/create-channel-dialog.tsx:33, apps/web/src/components/chat/channels/sidebar-channel-menu.tsx:50, apps/web/src/components/chat/details/conversation-details.tsx:52, apps/web/src/components/chat/channels/conversation-menu.tsx:50, apps/web/src/components/chat/later/later-row.tsx:124, apps/web/src/components/chat/status/account-menu.tsx:101, apps/web/src/components/chat/prefs/notifications-dialog.tsx:11
- Problem: Mail has `useMailNavigate()`; chat repeats the raw router call and its catch at every site. The "open conversation" patch (`patchChatSearch({ kind: "conversation", conversationId, threadId: null })`) is spelled out in full in 5 of them.
- Fix: Add `useChatNavigate()` in `@/chat/` returning `(patch) => void`, which wraps `navigate({ to: ".", search: patch }).catch(IGNORE)`, plus `openConversation(id)`. Replace the call sites.
- Crosses areas: yes (components/chat root files)
- Risk: low ; Test: needs characterisation test
- Status: fixed 05627fa9 (partial). chat/use-chat-navigate.ts useChatNavigate + conversationSearch (tested) in 9 subfolder sites; use-search-screen (replace), use-open-dm (custom search fn), channel-dialogs-host (chained promise) and root files keep the router call

### WCS-15: Copy-to-clipboard failures are swallowed at every call site
- Severity: medium
- Files: apps/web/src/chat/chat-toasts.tsx:11, apps/web/src/components/chat/channels/conversation-commands.ts:11, apps/web/src/components/chat/profile/profile-more-menu.tsx:15, apps/web/src/components/chat/profile/contact-row.tsx:30
- Problem: `copyWithNotice` only shows the success toast. Every caller appends `.catch(() => undefined)`, so a rejected `copyText` (no permission, unfocused document) gives no feedback at all. The `copy` wrapper in `profile-more-menu` and the three `copyConversation*` helpers duplicate the same wrapper.
- Fix: Move the catch into `copyWithNotice` and have it call `showChatFailure(id, "Couldn't copy")`. Drop the per-site catches and the local `copy` helper.
- Crosses areas: yes (chat/chat-toasts)
- Risk: low ; Test: needs characterisation test
- Status: duplicate of UI-1

### WCS-16: Domain logic and data hooks live under components, and `src/chat` imports them
- Severity: medium
- Files: apps/web/src/components/chat/directory/people-filters.ts:1, apps/web/src/components/chat/directory/channel-filters.ts:1, apps/web/src/components/chat/directory/group-filters.ts:1, apps/web/src/components/chat/new-message/new-message-picker.ts:1, apps/web/src/components/chat/status/status-presets.ts:1, apps/web/src/components/chat/status/dnd-durations.ts:1, apps/web/src/components/chat/directory/use-directory-data.ts:1, apps/web/src/chat/composer/use-composer-suggestions.ts:24, apps/web/src/chat/composer/use-absent-agents.ts:14
- Problem: Pure filters, sorters, presets and time math (no JSX) sit in component folders. The same kind of code lives in `src/chat/` elsewhere (`member-picker.ts`, `later-reminders.ts`, `channel-admin.ts`). As a result `src/chat/composer/*` imports `components/chat/directory/use-directory-data`.
- Fix: Move these `.ts` modules and their tests into `apps/web/src/chat/` (for example `chat/directory-filters.ts`, `chat/status-presets.ts`, `chat/use-directory-data.ts`) without changing their logic, and update the imports.
- Crosses areas: yes (src/chat)
- Risk: low ; Test: apps/web/src/components/chat/directory/directory-filters.test.ts, apps/web/src/components/chat/status/status-time.test.ts, apps/web/src/components/chat/new-message/new-message-picker.test.ts
- Status: fixed a161c4aa. people/channel/group filters, new-message-picker, status-presets, dnd-durations, use-directory-data and their tests moved to src/chat unchanged; importers updated (one 1-line import in root chat-rail.tsx)

### WCS-17: "Add reaction from picker" logic is duplicated between the hover bar and the reaction pills
- Severity: medium
- Files: apps/web/src/components/chat/message/message-hover-bar.tsx:37, apps/web/src/components/chat/reaction-pills.tsx:24
- Problem: Both compute "did I react with X" (`me !== null && memberIds.includes(me)`), call `recordEmoji`, react only if not already mine, then close an overlay. The predicate is also in `chat/who-reacted.ts` and `chat/message-cache.ts`.
- Fix: Export `reactedBy(reaction, me)` from `@/chat/who-reacted`. Add a `useReact()` hook in `components/chat/message/` returning `toggle(name)` and `add(name, overlay)`, and call it from both components.
- Crosses areas: yes (components/chat root reaction-pills, chat/who-reacted)
- Risk: low ; Test: needs characterisation test
- Status: fixed f7c52f06. reactedBy/reactedWith in chat/who-reacted, addReaction helper shared by hover bar and reaction pills

### WCS-18: The file-extension fallback is repeated, and chat imports it from mail compose
- Severity: low
- Files: apps/web/src/components/chat/files/file-kind-icon.tsx:4, apps/web/src/components/chat/composer/composer-file.tsx:13, apps/web/src/components/chat/sent-file-chip.tsx:16, apps/web/src/components/chat/snippet-file.tsx:41, apps/web/src/chat/later-view.ts:10, apps/web/src/mail/compose-attachments.ts:136
- Problem: `fileExtension(file.name) || (file.fileType ?? "")` appears 4 times, and every chat consumer imports `fileExtension` from `@/mail/compose-attachments`.
- Fix: Add `chatFileExtension(file: ChatFile)` to `@/chat/file-kinds` and use it in the 4 places. Move `fileExtension` to `@/lib/file-extension.ts` and re-point mail and composer-file to it.
- Crosses areas: yes (mail)
- Risk: low ; Test: needs characterisation test
- Status: rejected. already fixed on main: fileBadge/fileExtension live in lib/file-name.ts (220391a1) and chat sites go through components/chat/file-kind (5bf0ea28)

### WCS-19: The "is a thread reply" predicate and "message to ChatView" mapping are rewritten per screen
- Severity: low
- Files: apps/web/src/components/chat/search/search-message-row.tsx:17, apps/web/src/components/chat/drafts/sent-list.tsx:15, apps/web/src/components/chat/later/later-row.tsx:59, apps/web/src/chat/message-mutations.ts:78, apps/web/src/chat/notify-rules.ts:64
- Problem: `thread !== null && thread.rootId !== id` is written 5 times. Search, sent and later each build the same `ChatView` with `threadId` set to the root id for replies and null otherwise.
- Fix: Export `isThreadReply(message)` and `messageView(message)` from `@/chat/chat-view` and use them at those sites. Leave `media-lightbox.tsx:94` alone: it opens the thread for roots too.
- Crosses areas: yes (src/chat)
- Risk: low ; Test: needs characterisation test
- Status: fixed ffd547af (partial). chat/message-view.ts isThreadReply/messageView (tested) used by search, sent and later rows; src/chat copies (message-mutations, notify-rules, activity-rows) left to the WCH area (src/chat under active cleanup)

### WCS-20: The home tab strip class string is copied into 5 screens
- Severity: low
- Files: apps/web/src/components/chat/later/later-screen.tsx:93, apps/web/src/components/chat/drafts/drafts-sent-screen.tsx:39, apps/web/src/components/chat/search/search-tabs.tsx:41, apps/web/src/components/chat/threads-screen.tsx:37, apps/web/src/components/chat/activity-tabs.tsx:36
- Problem: `<HeaderBar className="no-scrollbar h-auto gap-2.5 overflow-x-auto overflow-y-hidden" size="sm"><HomeTabs …>` is repeated around `HomeTabs`.
- Fix: Add `HomeTabBar` (or fold the `HeaderBar` into `HomeTabs`) in `components/chat/home/` and use it in the 5 screens.
- Crosses areas: yes (components/chat root)
- Risk: low ; Test: needs characterisation test (visual)
- Status: fixed fc888d8b. home/home-tab-bar.tsx used by Later, Drafts and sent, search; the root Activity and Threads strips were switched by the root-area agent in 9c349a71

### WCS-21: `GroupDialog` builds a form from four `useState` calls instead of TanStack Form
- Severity: low
- Files: apps/web/src/components/chat/directory/group-dialog.tsx:21
- Problem: `name`, `handle` and `description` are separate `useState` values and `submit` validates by hand. Every other chat dialog (status, edit profile, bookmark, connect invite, edit conversation) uses `useAppForm`, and the charlie standard requires it.
- Fix: Replace the three states with `useAppForm({ defaultValues, onSubmit })` and keep the `Schema.is(UsergroupCommand)` check as the submit guard. The markup stays the same.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed fc3587a8. GroupDialog on useAppForm; groupCommand/groupDraft (Schema.is guard) unit tested; markup unchanged

### WCS-22: Export names collide inside chat (`CreateChannelButton` ×3, `RichBlock` ×2)
- Severity: low
- Files: apps/web/src/components/chat/channels/create-channel-button.tsx:5, apps/web/src/components/chat/channels/browse-create-channel-button.tsx:6, apps/web/src/components/chat/directory/create-channel-button.tsx:5, apps/web/src/components/chat/blocks/rich-block.tsx:5, apps/web/src/components/chat/rich/rich-block.tsx:22
- Problem: Three different components (sidebar icon button, palette footer button, directory pill) all export `CreateChannelButton`, and app-block and rich-text block renderers both export `RichBlock`. Imports and auto-import pick the wrong one easily.
- Fix: Rename to match each file: `SidebarCreateChannelButton`, `BrowseCreateChannelButton`, `DirectoryCreateChannelButton`, `AppRichBlock` (in `blocks/`).
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed d9cb485c. BrowseCreateChannelButton, DirectoryCreateChannelButton, AppRichBlock; the sidebar CreateChannelButton keeps its name (now unique, avoids editing root sidebar-sections.tsx)

### WCS-23: Relative imports in four subfolders break the `@/` import convention
- Severity: low
- Files: apps/web/src/components/chat/directory/group-dialog.tsx:10, apps/web/src/components/chat/blocks/block-view.tsx:22, apps/web/src/components/chat/blocks/data-table-cell.tsx:2, apps/web/src/components/chat/channels/featured-workflows-editor.tsx:9, apps/web/src/components/chat/profile/photo-dialog.tsx:15
- Problem: About 40 imports in directory, blocks, channels and profile use `./` or `../`. The rest of the area uses `@/components/chat/...`, and `block-view.tsx` mixes both styles in one import list.
- Fix: Rewrite them as `@/components/chat/...` imports. This is mechanical and has no behaviour change.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed d9cb485c. all relative imports in components/chat subfolders rewritten to @/components/chat/...

### WCS-24: `SelectControl` inlines `withValue`
- Severity: low
- Files: apps/web/src/components/chat/controls/select-control.tsx:89, apps/web/src/components/chat/controls/with-value.ts:3
- Problem: `select.action === null ? null : { ...select.action, value }` copies `withValue`, which the choices, overflow and picker controls all use.
- Fix: Call `withValue(select.action, value)`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 52acc393. SelectControl calls withValue

### WCS-25: `useStatusActions` creates four mutations for callers that use one
- Severity: low
- Files: apps/web/src/components/chat/status/use-status-actions.ts:15, apps/web/src/components/chat/profile/edit-profile-dialog.tsx:40, apps/web/src/components/chat/status/status-form.tsx:43
- Problem: Each call builds the status, dnd, presence and profile `useMeMutation`s, and each of those subscribes to the query client and reads the directory context. `EditProfileDialog` uses only `profile` and `StatusForm` only `status`.
- Fix: Export `useStatusMutation`, `useDndMutation`, `usePresenceMutation` and `useProfileMutation` separately, and keep `useStatusActions` only where several are needed (account-menu).
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed cca12a47. useStatusMutation/useProfileMutation for StatusForm/EditProfileDialog; useStatusActions (status, dnd, presence) only in account-menu

### WCS-26: `CartesianChart` mixes scale math with rendering in one 176-line component
- Severity: low
- Files: apps/web/src/components/chat/blocks/cartesian-chart.tsx:6
- Problem: Axis domain, x/y scales, bar width, label thinning and series paths are computed inline in the JSX with magic numbers (50, 80, 190, 160). It uses comma declarations (`const min = …, max = …`). None of this geometry is tested.
- Fix: Extract a pure `chartGeometry(chart, width)` into `@/chat/app-content/chart-geometry.ts` returning ticks, points, paths and bar rects, with named constants and a unit test. The component then only maps the result to SVG.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 35f2887d. chat/app-content/chart-geometry.ts with named constants and tests; rendered SVG markup verified byte-identical before/after for bar/line/area


## WML: apps/web mail

### WML-1: Removing an attachment while it is presigning brings it back and sends it
- Severity: high
- Files: apps/web/src/mail/use-compose-attachments.ts:50, apps/web/src/mail/use-compose-attachments.ts:56, apps/web/src/mail/use-compose-attachments.ts:66, apps/web/src/mail/use-compose-attachments.ts:116, apps/web/src/mail/use-compose-attachments.ts:122
- Problem: The `AbortController` is created and registered only after `presignAttachment` resolves. If the user dismisses the chip during presign, `controllers.current.get(chip.id)` is undefined, so nothing aborts. `dismiss` dispatches `settled`, but the mutation then runs `putToBucket` to completion and `onSuccess` calls `onAttached`. The removed file comes back as a Ready chip and is saved and sent with the draft. The orphaned upload is also never deleted.
- Fix: Create the controller in `add` (or at the start of `mutationFn`) and register it before presigning. Pass `signal` to `presignAttachment` through `request(..., { signal })`. After presign, check `signal.aborted` and throw an `AbortError` `DOMException`, which `onError` already ignores. `dismiss` then aborts in every Uploading phase.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (renderHook on useComposeAttachments with a deferred presign, dismiss mid-presign, then assert onAttached is never called)
- Status: fixed a750f1f7. abort controller registered before presign; presign gets the signal, aborted uploads never reach the bucket

### WML-2: Mail event catch-up failures are swallowed and never retried, so send toasts can stay on "Sending…" forever
- Severity: high
- Files: apps/web/src/mail/mail-feed.ts:69, apps/web/src/mail/mail-feed.ts:75, apps/web/src/mail/use-mail-events.ts:29, apps/web/src/mail/use-mail-events.ts:32, apps/web/src/mail/send-toast-view.ts:251, apps/web/src/mail/send-tracker.ts:52
- Problem: `sendTracker.updated` is only ever fed by `mailHint`. A failed `/v1/mail/events/list` fetch is dropped twice without a log: by `.catch(() => undefined)` on the per-account queue and again in `use-mail-events`. On SSE reconnect, `onOpen` refreshes queries but never resumes the feed. So if the "sent"/"failed" hint is missed or its fetch fails, a tracked send stays in the `Sending` phase. That phase renders a sticky toast (`duration: Infinity`) until some unrelated later hint for the same account triggers a catch-up.
- Fix: Give `makeMailFeed` a `resume()` that pages `fetchEvents(accountId, cursor)` for every known cursor until a page comes back empty. Call it from `onOpen` in `useMailEvents` while `listener.watching()` is true. Replace the bare `.catch(() => undefined)` in `use-mail-events` with a catch that logs (the codebase routes errors through `errors/show-error-toast`'s console path) and schedules a `resume()`.
- Crosses areas: no
- Risk: medium ; Test: apps/web/src/mail/mail-feed.test.ts (add cases: fetch rejects, then resume delivers the update; reconnect with a stale cursor)
- Status: fixed 51830361. feed resume() pages every cursor on SSE reopen and on a logged, backed-off retry after a failed catch-up

### WML-3: A 404 when sending a composed draft is treated as a successful send
- Severity: medium
- Files: apps/web/src/mail/use-compose-form.ts:181, apps/web/src/mail/use-compose-form.ts:185, apps/web/src/mail/use-compose-form.ts:161, apps/web/src/mail/compose-api.ts:133
- Problem: `deliver` catches `isNotFound` from `sendComposeDraft` and returns normally. `useGatedSend` then reports the outcome as `send`, and `onSent` closes the compose pane and navigates away. Nothing is tracked and no toast appears, so a draft that was deleted elsewhere silently "sends" nothing. `composeProblem` already has the copy "This draft is gone." for NotFound, and `SEND_ERRORS` lists `NotFound` as inline, but this path never reaches them.
- Fix: Remove the `.catch` in `deliver` so NotFound reaches `onError` → `setNotice(composeProblem(error))`. If the swallow was meant to make a retried send idempotent, keep it only when a tracked send already exists for this `composeId` (`sendTracker.snapshot()`) and say so in a `/* */` comment.
- Crosses areas: no
- Risk: medium (visible: shows "This draft is gone." instead of closing; Local follow-up if copy or flow changes need sign-off) ; Test: needs characterisation test
- Status: needs product decision. removing the NotFound swallow would show "This draft is gone." instead of closing compose (visible flow change); also may be deliberate idempotency for a retried send whose first response was lost. Should a 404 on send keep compose open with that notice?

### WML-4: Web address parsing duplicates @avazal/schema/recipient with different rules, plus four overlapping "display name" helpers
- Severity: medium
- Files: apps/web/src/mail/addresses.ts:12, apps/web/src/mail/addresses.ts:23, apps/web/src/mail/addresses.ts:44, apps/web/src/mail/compose-recipients.ts:7, apps/web/src/mail/compose-summary.ts:6, apps/web/src/mail/send-phase.ts:88, apps/web/src/mail/send-as.ts:7, packages/schema/src/recipient.ts:8, packages/schema/src/recipient.ts:12, apps/web/src/components/mail/thread-more-menu.tsx:27, apps/web/src/components/mail/tab-chip-menu.tsx:63, apps/web/src/components/mail/skipped-bar.tsx:8
- Problem: `parseAddress`, `formatAddress`, `parseAddressList`, the `NEEDS_QUOTES` regex and the quote-aware list splitter are re-implemented here, although `@avazal/schema/recipient` exports them and the server uses that copy. The web copy fills a missing name from the local part, and its `EMAIL` regex accepts `"`, `(`, `:` and a trailing dot, which the server's `SINGLE_ADDRESS` rejects. The client can therefore commit a recipient the server answers with `InvalidRecipients`. Separately, `senderName`, `recipientNames`, `recipientName` (compose-summary), `recipientLabel` (send-phase) and the hand-formatted `aliasLabel` (`${name} <${email}>`, no quoting) each derive a display name from an address string. Three components call `senderName(thread.from, thread.fromEmail)`, which duplicates `threadSender`.
- Fix: Make `mail/addresses.ts` a thin layer over `@avazal/schema/recipient`: import `parseAddress`, `parseAddressList` and `formatAddress`, and keep only the web-specific `displayName(address) = name ?? localPart(email)` fallback. Replace `EMAIL.test(...)` with `Schema.is(RecipientLine)` (recipient.ts:54). Fold `recipientName` and `recipientNames` into one `displayName` export and have `recipientLabel` use it. Make `aliasLabel` call `formatAddress({ name, email })`, and use `threadSender` in the three components.
- Crosses areas: yes (packages/schema is the target; components/mail call sites)
- Risk: medium (validation becomes stricter, the same as the server's) ; Test: apps/web/src/mail/addresses.test.ts, apps/web/src/mail/compose-recipients.test.ts
- Status: fixed 305f127e (partial). one displayName helper replaces recipientName/recipient lambdas; menus use threadSender. Delegating parse/format to @avazal/schema/recipient and stricter Schema.is(RecipientLine) left: needs product decision (changes which typed text becomes a chip, single-quoted names, and aliasLabel quoting are visible)

### WML-5: Chat copies the mail EventSource reconnect and cursor catch-up loop and imports its backoff from mail
- Severity: medium
- Files: apps/web/src/mail/mail-event-source.ts:28, apps/web/src/mail/mail-event-source.ts:31, apps/web/src/mail/mail-feed.ts:48, apps/web/src/chat/use-chat-events.ts:15, apps/web/src/chat/use-chat-events.ts:17, apps/web/src/chat/use-chat-events.ts:32, apps/web/src/chat/use-chat-events.ts:41
- Problem: `use-chat-events` re-implements `connectMailEvents`: `CLOSED = 2`, the onerror readyState check, close plus a backoff timer, resetting `attempt` on open, and a cleanup that clears the timer. It also repeats the `cursor ?? max(0, seq - 100)` first-lookback catch-up from `mail-feed`. The backoff is imported from `@/mail/mail-event-source`, so chat depends on a mail module. The two copies already drift: chat resets its cursor on `resync`, while mail has no resync handling.
- Fix: Move `connectMailEvents` to `apps/web/src/lib/event-stream.ts` as `connectEventStream({ create, onOpen, onMessage, listeners: Record<string, (data) => void>, random, setTimer, clearTimer })`, moving `reconnectDelay` with it. Mail passes `calendar.changed` and `contacts.changed`; chat passes `presence`, `typing` and `resync`. Optionally extract the cursor catch-up into `lib/cursor-catch-up.ts` shared by `makeMailFeed` and chat.
- Crosses areas: yes (chat realtime)
- Risk: low ; Test: apps/web/src/mail/mail-event-source.test.ts (move with the module)
- Status: fixed c8e0aa0f (partial). connectMailEvents moved to lib/event-stream as connectEventStream with named listeners; chat imports reconnectDelay from lib. Rewriting use-chat-events onto connectEventStream and a shared cursor catch-up: deferred, crosses WCH (chat realtime)

### WML-6: Generic file-name helper lives in mail compose code and is re-wrapped across chat
- Severity: medium
- Files: apps/web/src/mail/compose-attachments.ts:136, apps/web/src/components/mail/message-attachment.tsx:18, apps/web/src/chat/later-view.ts:10, apps/web/src/components/chat/sent-file-chip.tsx:16, apps/web/src/components/chat/files/file-kind-icon.tsx:14, apps/web/src/components/chat/snippet-file.tsx:41, apps/web/src/components/chat/composer/composer-file.tsx:28
- Problem: `fileExtension` is a pure file-name helper, but it lives in `mail/compose-attachments.ts` (the upload reducer module), and five chat files import it from there. Four of them repeat the same fallback, `fileExtension(file.name) || (file.fileType ?? "")`, with inconsistent uppercasing. `MessageAttachment` splits stem and extension again by hand with its own `lastIndexOf(".")` logic.
- Fix: Move it to `apps/web/src/lib/file-name.ts` with `fileExtension` and `splitFileName(filename) => { stem, extension }`. Add `fileBadge(name, fileType)` for the chat fallback, uppercasing in one place. Update the imports and use `splitFileName` in `message-attachment.tsx`.
- Crosses areas: yes (chat files UI)
- Risk: low ; Test: apps/web/src/mail/compose-attachments.test.ts (fileExtension cases move with it)
- Status: fixed 220391a1. fileExtension, splitFileName, fileBadge in lib/file-name; chat and mail import from there; badges unchanged (later-view keeps its uppercase fallback)

### WML-7: Upload XHR and blob download are hand-rolled in parallel copies; the upload error is an ad hoc Error subclass
- Severity: medium
- Files: apps/web/src/mail/attachments-api.ts:14, apps/web/src/mail/attachments-api.ts:28, apps/web/src/mail/attachments-api.ts:62, apps/web/src/chat/chat-write-api.ts:174, apps/web/src/documents/download-markdown.ts:1
- Problem: `putToBucket` and chat's `postForm` are the same XHR-with-upload-progress promise wrapper (open, `upload.onprogress` fraction, 2xx check, onerror status 0). They differ only in method and abort support. `BucketUploadError extends Error` is an ad hoc subclass whose `status` is never read, so a failed bucket PUT falls through to the generic "Couldn't upload" copy. `saveBlob` duplicates `downloadMarkdown`, and the two revoke the object URL differently (deferred `setTimeout` vs immediate).
- Fix: Add `apps/web/src/lib/xhr-upload.ts` with `xhrUpload({ method, url, headers, body, onProgress, signal })` that rejects with the existing `ApiError(path, status, body, traceId)` and an `AbortError` on abort. Use it from both `putToBucket` and `postForm`, and delete `BucketUploadError`. Add `apps/web/src/lib/save-blob.ts` with one `saveBlob(blob, filename)` that uses the deferred revoke, and make `downloadMarkdown` call it.
- Crosses areas: yes (chat uploads, documents)
- Risk: low ; Test: needs characterisation test (xhr-upload with a fake XMLHttpRequest); e2e apps/web/e2e/specs/15-thread-attachments.spec.ts
- Status: deferred. crosses WCH (chat postForm) and documents (download-markdown lands last); also making putToBucket reject with ApiError would turn a bucket 404 into "This draft is gone." copy via composeProblem, so it needs that guarded first

### WML-8: Two plain-text linkifiers with different rules (mail vs chat)
- Severity: medium
- Files: apps/web/src/mail/plain-links.ts:10, apps/web/src/mail/plain-links.ts:35, apps/web/src/chat/composer/links.ts:16, apps/web/src/chat/composer/links.ts:19, apps/web/src/chat/composer/links.ts:86
- Problem: `plainSegments` (mail bodies) and `splitLinks` (chat) both scan `https?://|www.` candidates, trim trailing punctuation and emit text/link parts. They disagree on the details: mail balances `)]}` and links `www.` as `http://`; chat strips all closers, validates with `new URL` and uses `https://`. The same URL in an email and in a chat message renders with different link boundaries.
- Fix: Extract one scanner, `apps/web/src/lib/linkify.ts`: `linkSegments(text, { href })`, using mail's bracket balancing and chat's `new URL` validation. Each caller supplies its own `href` builder so its scheme stays unchanged. Map the result to `PlainSegment` / `LinkPart` at the call sites (or unify the two types).
- Crosses areas: yes (chat composer and message rendering)
- Risk: medium (link boundaries become consistent; test both corpora) ; Test: apps/web/src/mail/plain-links.test.ts, chat links tests
- Status: needs product decision. unifying the mail and chat linkifiers changes visible link boundaries and schemes in one of them; which rules should win (mail bracket balancing + http:// vs chat new URL + https://)?

### WML-9: Holds and meeting endpoints skip schema encoding and hand-write a partial error schema
- Severity: medium
- Files: apps/web/src/mail/holds-api.ts:10, apps/web/src/mail/holds-api.ts:15, apps/web/src/mail/holds-api.ts:20, apps/web/src/mail/use-meeting-invite.ts:9, packages/schema/src/holds.ts:32, packages/schema/src/holds.ts:38, packages/schema/src/holds.ts:48
- Problem: `placeDraftHolds` and `confirmMeeting` post raw object literals although `HoldRequest` and `ConfirmRequest` exist in `@avazal/schema/holds`. Every other mail API module encodes its bodies (`encodeOptions`, `encodeReply`, `encodeReschedule`). `use-meeting-invite` decodes conflicts with an inline `Schema.Struct({ reason: Literal("Conflict") })` instead of the shared `HoldsUnavailable` error. `fetchDraftHolds` drops the query `signal`, so holds polling cannot be cancelled.
- Fix: Use `Schema.encodeSync(HoldRequest)` and `Schema.encodeSync(ConfirmRequest)` in holds-api. Replace `conflictOf` with `apiErrorBody(HoldsUnavailable)` plus `?.reason === "Conflict"`. Thread `signal` through `fetchDraftHolds` and `draftHoldsQuery` (`queryFn: ({ signal }) => ...`). The wire shape is unchanged.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (holds-api encodes; use-meeting-invite conflict detection)
- Status: fixed 16f3db6e. HoldRequest/ConfirmRequest encodeSync, HoldsUnavailable for conflict, holds query passes its signal; wire shape unchanged (test added)

### WML-10: Compose saver re-implements the draft autosave debounce and serial-queue machinery
- Severity: medium
- Files: apps/web/src/mail/compose-saver.ts:11, apps/web/src/mail/compose-saver.ts:40, apps/web/src/mail/draft-autosave.ts:1, apps/web/src/mail/draft-autosave.ts:5
- Problem: `makeComposeSaver` and `makeAutosave` each hold their own `SAVE_DEBOUNCE_MS = 600`, a `timer`/`cancel()`, a pending value, a promise queue that serialises writes, JSON-key equality and `unsaved()`. The compose version adds only create-on-first-save and remove-if-blank-on-leave. A fix to the debounce or ordering logic has to be made twice.
- Fix: Build `makeComposeSaver` on `makeAutosave`. Its `save` callback does `id === null ? (isBlank ? noop : create, set id, onCreated) : store.save(id, fields)`. Keep `leave`/`discard`/`close` as the thin compose-specific wrapper, and export the single debounce constant from draft-autosave.
- Crosses areas: no
- Risk: medium ; Test: apps/web/src/mail/compose-saver.test.ts, apps/web/src/mail/draft-autosave.test.ts
- Status: fixed feef1cfd (partial). compose-saver imports the shared SAVE_DEBOUNCE_MS from draft-autosave. Building makeComposeSaver on makeAutosave rejected: compose flush must reject on a failed save so send stops ("The draft was not saved") and marks saved only after success, while makeAutosave routes errors to onError, resolves flush and marks saved up front, so merging them changes send behaviour.

### WML-11: Importing-status set and typical-reply rounding duplicated within mail
- Severity: medium
- Files: apps/web/src/mail/mail-queries.ts:28, apps/web/src/mail/mailbox-status.ts:121, apps/web/src/mail/row-chip.ts:18, apps/web/src/mail/row-chip.ts:20, apps/web/src/mail/mail-time.ts:47
- Problem: `IMPORTING` in mail-queries and `STILL_IMPORTING` in mailbox-status are the same `Set(["Connecting","Backfilling"])`, and both build an "is importing" predicate. A new mailbox status has to be added in two places or polling and the banner disagree. `row-chip`'s `usually()` and `mail-time`'s `typicalReply()` both round typical reply hours with the same 20-hour and `/24` thresholds.
- Fix: Export `isImporting(mailbox)` from mailbox-status and use it in `mail-queries.importing`. Extract `typicalReplySpan(hours) => { unit: "hour" | "day", count }` in mail-time and have both phrasings format from it.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/mail/mailbox-status.test.ts, apps/web/src/mail/row-chip.test.ts, apps/web/src/mail/mail-time.test.ts
- Status: fixed be12d9b3. mail-queries uses mailbox-status isImporting; row chip and typicalReply round through typicalReplySpan

### WML-12: use-draft-composer and use-compose-form are oversized hooks mixing editor DOM, autosave, recipients, sending and navigation
- Severity: low
- Files: apps/web/src/mail/use-draft-composer.ts:89, apps/web/src/mail/use-compose-form.ts:56, apps/web/src/mail/use-send-gate.ts:70, apps/web/src/mail/use-send-gate.ts:161
- Problem: `useDraftComposer` (362 lines) holds six `useState`s, the contentEditable surface handlers, object picker wiring, autosave, gated send, discard mutation, UI-store sync and the imperative `DraftHandle`. `useComposeForm` (284 lines) mixes saver lifecycle and route patching with send gating and attachments. Both define overlapping `ErrorMeta` lists and the same "Couldn't send. Try again." fallback. `use-send-gate.ts` holds two hooks.
- Fix: Split along existing seams. In `use-draft-editor-surface.ts` put `surface`, `keyDown`, picker and gap focus (returns `segments`, `latest`, `focusOn`). In `use-draft-handle.ts` put the `useImperativeHandle` block. Move compose's saver and route wiring into `use-compose-saver.ts`. Move `useSendGate` into its own file, and share a `SEND_FAILED` constant and a base `SEND_ERRORS` meta for reply and compose to extend.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (no unit tests for either hook; e2e apps/web/e2e/specs/11-send-checks.spec.ts covers sending)
- Status: deferred. neither hook has unit tests, and splitting 360+280 line hooks across editor DOM, autosave and send is a medium-risk refactor. It needs a renderHook characterisation harness first (no mock.module pattern in the repo yet). e2e 11-send-checks covers sending only.

### WML-13: Draft presence pushed into the UI store through an effect
- Severity: low
- Files: apps/web/src/mail/use-draft-composer.ts:280, apps/web/src/mail/use-draft-composer.ts:287
- Problem: `{ focused: composing, emptyGaps }` is derived state, but an effect dispatches it to the mail UI store after every commit. Charlie bans effects for derived state, and keyboard context reads one commit stale.
- Fix: Dispatch at the points where the inputs change: in `surface.onChange` after `setSegments`, in `focusWithin.onFocus`/`onBlur`, and when `stale` flips (a keyed remount already covers that). Keep only the unmount cleanup effect. `reduceUi` already de-duplicates identical presence.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: deferred. segments and composing change through several paths (typing, gap fill, pickers, server draft refresh, stale flips). Moving the dispatch out of the effect could miss one and leave the keyboard context stale. Do it together with WML-12, behind a hook test.

### WML-14: Production-dead exports kept alive only by their tests
- Severity: low
- Files: apps/web/src/mail/schedule-label.ts:24, apps/web/src/mail/draft-body.ts:164, apps/web/src/mail/send-phase.ts:102, apps/web/src/mail/inbox-edits.ts:35
- Problem: `sendsAt`, `draftTagLabel`, `latestUndoable` and `findThreadRow` have no non-test references in apps/web, packages or apps/desktop, so knip misses them. `findThreadRow` also duplicates `freshestRow` in cached-thread-row.
- Fix: Delete the four functions and their test cases, plus `tzName` from schedule-label if it becomes unused.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/mail/schedule-label.test.ts, draft-body.test.ts, send-phase.test.ts, inbox-edits.test.ts (remove the cases)
- Status: fixed 87bc679f. deleted sendsAt, draftTagLabel, latestUndoable, findThreadRow and their test cases (inbox-edits test uses a local rowOf)

### WML-15: Send tracker never evicts settled sends
- Severity: low
- Files: apps/web/src/mail/send-tracker.ts:19, apps/web/src/mail/send-tracker.ts:41, apps/web/src/mail/use-send-toasts.tsx:74
- Problem: `sends` only grows. Settled sends (Sent/Undone/Failed) stay in the map for the whole session, and every `notify` makes `present` recompute `sendToastView` for all of them and makes `withPendingReplies` scan them all.
- Fix: When `advance` moves a send to a settled phase, schedule its removal after the settled toast duration (`SETTLED_TOAST_MS`). Do it through the injected `schedule`, then `publish(new Map(sends))` without that id. `use-send-toasts` already dismisses toasts whose view is null or missing.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (send-tracker has none; makeSendTracker already takes an injected schedule and clock)
- Status: rejected. finding premise is wrong: use-send-toasts only walks sends still in the snapshot, so it never dismisses an evicted send's toast, and withPendingReplies keeps a Sent reply visible until Gmail ingests it. Evicting after SETTLED_TOAST_MS could drop a visible sent reply and orphan a sticky Failed toast. Eviction would need to be tied to ingestion.

### WML-16: Duplicated view lists and thread-tab shape
- Severity: low
- Files: apps/web/src/mail/command-menu-items.ts:143, apps/web/src/mail/mail-prefetch.ts:14, apps/web/src/mail/use-mail-tabs.ts:11, apps/web/src/mail/command-menu-items.ts:130
- Problem: `SEARCHED_VIEWS` and `PREFETCHED_VIEWS` are the same `[...TAB_ORDER.map(tab => ({tab})), {folder:"drafts"}]`. `threadTabOf` and `menuThreads` each hand-build the `{ id, subject, from, fromEmail }` thread tab from a `ThreadRow`.
- Fix: Export one `LISTED_VIEWS` from mail-view or tabs and use it in both places. Export `threadTabOf(row)` (next to `ThreadTab` in tabs/tab-model, or from use-mail-tabs as a plain function) and call it in `menuThreads`.
- Crosses areas: yes (command-menu sources consume SEARCHED_VIEWS)
- Risk: low ; Test: apps/web/src/mail/command-menu-items.test.ts
- Status: fixed 99e5eaef. LISTED_VIEWS in mail-view replaces SEARCHED_VIEWS/PREFETCHED_VIEWS; threadTabOf in mail/thread-tab is shared by use-mail-tabs and menuThreads

### WML-17: Type re-export and useContext against repo rules
- Severity: low
- Files: apps/web/src/mail/email-html.ts:25, apps/web/src/components/mail/email-frame.tsx:3, apps/web/src/mail/mail-actions.tsx:1, apps/web/src/mail/mail-actions.tsx:21, apps/web/src/mail/mail-actions.tsx:28
- Problem: `email-html.ts` re-exports `EmailSurface` from email-surface, and `email-frame.tsx` imports it through that re-export, which the "no re-exports" rule forbids. `mail-actions.tsx` uses `useContext`, while composition-patterns asks for `use()` and the sibling `use-mail-ui.ts` / `use-run-command.ts` already use it.
- Fix: Import `EmailSurface` from `@/mail/email-surface` in email-frame.tsx and delete the re-export. Switch both `useContext` calls to `use`.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed ddfb8e5f. EmailSurface imported from email-surface (re-export removed); mail-actions uses use()


## WMC: apps/web mail components, drafts, labels

### WMC-1: Mail sidebar memo ignores the unread count it renders, so the rail's mail badge goes stale
- Severity: high
- Files: apps/web/src/components/mail/mail-sidebar.tsx:63, apps/web/src/components/mail/mail-sidebar.tsx:89, apps/web/src/components/mail/mail-sidebar.tsx:157, apps/web/src/mail/inbox-unread.ts:6, apps/web/src/mail/inbox-edits.ts:28
- Problem: `MailSidebar` is memoised with a comparator built from `sidebarKey` (`now`, active item, `counts.needs_reply`, `drafts`, `rescue`). The rail badge reads `inboxUnread(page)`, which is `page.unreadCounts.needs_reply`. That value is not in the key. Marking a thread read (`inbox-edits.ts` shifts `unreadCounts` and leaves `counts` alone) skips the re-render, so the badge keeps the old number until the next `now` tick or a counts change.
- Fix: add `inboxUnread(page)` (or `page?.unreadCounts.needs_reply`) to the `sidebarKey` array. Better, replace the hand-written `JSON.stringify` key with a derived props object (`{ active, needsReply, unread, drafts, rescue, nowMs }`) computed in `MailFrame`, and pass only those primitives so the default shallow `memo` comparison applies and no field can be left out.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (render `MailSidebar`, change only `unreadCounts.needs_reply`, assert the rail count updates)
- Status: fixed fec6bfd7. sidebar memo key includes the rail unread count; test added

### WMC-2: Workspace switch swallows the auth error and reloads anyway
- Severity: high
- Files: apps/web/src/components/mail/workspace-switcher.tsx:12, apps/web/src/components/mail/workspace-switcher.tsx:31, apps/web/src/lib/auth-client.ts:141, apps/web/src/errors/show-error-toast.ts:22
- Problem: `switchTo` awaits `authClient.organization.setActive(...)` without `unwrap`. The better-auth client returns `{ data, error }` and does not throw, so a failed switch still runs `window.location.assign("/")` and lands the user back in the old workspace with no message. A network throw becomes an unhandled rejection, because `onClick` calls `switchTo(...)` without a catch. Every other account action goes through `unwrap` and the `attempt` toast wrapper (`switchAccount`, `startSwitchAccount`).
- Fix: add `switchWorkspace(organizationId)` to `lib/auth-client.ts` as `await unwrap(authClient.organization.setActive({ organizationId })); window.location.assign("/")`. Add `startSwitchWorkspace = (id: string) => attempt(() => switchWorkspace(id))()` to `errors/show-error-toast.ts`, and call it from the menu item. Delete the local `switchTo`.
- Crosses areas: yes (apps/web/src/lib/auth-client.ts, apps/web/src/errors/show-error-toast.ts)
- Risk: low ; Test: needs characterisation test (stub `setActive` to return `{ error }`, assert no navigation and an error toast)
- Status: fixed 58942c24. switchWorkspace unwraps setActive; failure logged, no reload. Showing the error toast (startSwitchWorkspace via attempt) = needs product decision

### WMC-3: Drafts toggle and instructions save overwrite each other (lost update)
- Severity: high
- Files: apps/web/src/components/drafts/drafts-toggle.tsx:17, apps/web/src/components/drafts/drafts-toggle.tsx:45, apps/web/src/drafts/use-instructions-form.ts:14, apps/web/src/drafts/use-instructions-form.ts:17, apps/web/src/drafts/use-draft-settings.ts:23, apps/web/src/mail/drafts-api.ts:48
- Problem: `PUT /v1/mail/settings/ai` takes the whole `AiSettings` object. The switch sends `{ ...settings, draftsEnabled }` and the instructions form sends `{ ...settings, instructions }`, both spread from the query data rendered at click time. Two independent `useMutation`s run concurrently. If the user flips the switch and presses Save before the first request returns, the later PUT carries the stale other field, so whichever lands last silently reverts the other change. `setQueryData` then shows the reverted value, and the instructions form turns dirty again.
- Fix: change `DraftSettingsActions.update` to take a `Partial<AiSettings>` patch. Inside it, read the latest settings from `queryClient.getQueryData(aiSettingsQuery.queryKey)`, merge the patch and PUT the result. Give both mutations the same `scope: { id: "settings-ai" }` so TanStack Query runs them one after another, so each merge sees the previous result. Callers pass `{ draftsEnabled }` and `{ instructions }`. The wire shape is unchanged.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (hook test with a deferred `putAiSettings`: toggle, then save instructions, assert the second PUT body carries the new `draftsEnabled`)
- Status: fixed ef3fbebf. patch-based AI settings update in one mutation scope; test added

### WMC-4: A failed label delete is reported twice, and the toast's Retry deletes outside the dialog
- Severity: medium
- Files: apps/web/src/labels/use-label-settings.ts:32, apps/web/src/components/labels/delete-label-button.tsx:25, packages/ui/src/components/dialog/confirm-dialog.tsx:36, apps/web/src/lib/query-client.ts:78
- Problem: `remove` is a `useMutation` with no `meta`, and it runs as the `ConfirmDialog`'s `onConfirm`. On failure the dialog shows its inline `DialogFrame.Failure`, and the global `MutationCache.onError` also raises an error toast. The toast's Retry calls `mutation.execute(variables)` directly, which deletes the label from outside the dialog and skips the `.then(cancel)` that closes the editor. Every other inline-handled settings mutation sets `meta: INLINE_ERRORS`.
- Fix: add `meta: INLINE_ERRORS` to the `remove` mutation in `useLabelSettings`. Local follow-up: this removes the duplicate toast on the error path, which is a visible change on failure only.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (failing `deleteLabel`, assert the dialog failure row and no toast)
- Status: needs product decision. INLINE_ERRORS on label delete removes the duplicate error toast (and its Retry that deletes outside the dialog). OK to drop the toast and keep only the dialog's inline failure?

### WMC-5: The AI settings query is defined in a hook, outside settings queries, and is never warmed
- Severity: medium
- Files: apps/web/src/drafts/use-draft-settings.ts:8, apps/web/src/settings/settings-queries.ts:13, apps/web/src/settings/warm-settings.ts:16, apps/web/src/mail/drafts-api.ts:43
- Problem: every other settings section defines its `queryOptions` in `settings/settings-queries.ts` (with `INLINE_ERRORS` and an abort `signal`), and `warmSettings` prefetches them so the pages render from cache. `aiSettingsQuery` is defined privately inside `use-draft-settings.ts`, so `warmSettings` cannot prefetch it. The Drafts settings page is the only section with a cold skeleton on first visit, against the no-layout-shift prefetch rule. `fetchAiSettings` also ignores the query's abort signal.
- Fix: move `aiSettingsQuery` into `settings/settings-queries.ts` as `queryFn: ({ signal }) => fetchAiSettings(signal)`, and rewrite `fetchAiSettings` as `(signal?: AbortSignal) => requestJson(AiSettings, SETTINGS_PATH, { signal })`, as `settings-api.ts` does, which also drops its hand-rolled `decodeSettings(await response.json())`. Add `queryClient.prefetchQuery({ ...aiSettingsQuery, staleTime: WARM_MS })` to `warmSettings`. Import the query in `useDraftSettings`.
- Crosses areas: yes (apps/web/src/settings, apps/web/src/mail/drafts-api.ts)
- Risk: low ; Test: apps/web/src/settings (no direct test); needs characterisation test for `warmSettings` key list
- Status: fixed ef3fbebf. aiSettingsQuery in settings-queries with signal, warmed by warmSettings

### WMC-6: Drafts and labels copy the settings scaffolding (leave guard, save frame, loading branch)
- Severity: medium
- Files: apps/web/src/components/labels/label-leave-guard.tsx:4, apps/web/src/components/settings/leave-guard.tsx:4, apps/web/src/components/drafts/draft-settings-frame.tsx:7, apps/web/src/components/labels/label-settings-frame.tsx:6, apps/web/src/components/drafts/draft-settings.tsx:11, apps/web/src/components/drafts/draft-settings.tsx:41, apps/web/src/components/labels/label-settings.tsx:23, apps/web/src/components/labels/label-settings.tsx:57
- Problem: `LabelLeaveGuard` is a copy of `LeaveGuard` with a different `shouldBlockFn` (pathname-only) and different copy. `DraftSettingsFrame` and `LabelSettingsFrame` are the same component: a `SettingsSection` with a `SaveButton` bound to a form id, plus a description. `DraftSettings` and `LabelSettings` each repeat the same "data ? editor : frame + SettingsQueryState(placeholder) with an `ignore` render prop" branch, and each declares its own `const ignore = () => undefined`.
- Fix: give `LeaveGuard` optional `title`, `description` and `blocks?: (location) => boolean` (default: always) and delete `label-leave-guard.tsx`, passing the label copy and the pathname predicate. Add one `SettingsFormSection({ form, section, description, dirty, saving, children })` in `components/settings` and use it from both features, deleting the two frames. Render the loading state through `SettingsQueryState`'s `children(data)` as the other sections do, rather than an early return plus `{ignore}`, which removes both `ignore` helpers.
- Crosses areas: yes (apps/web/src/components/settings)
- Risk: low ; Test: e2e settings specs (bun run test:e2e), needs characterisation test for the label pathname-only block
- Status: fixed fa644267 (partial). LeaveGuard takes title/description/blocks (label-leave-guard deleted); both frames built on SettingsFormSection. Rendering the loading state through SettingsQueryState children rejected: the editor owns the frame with live dirty/saving, so children(data) would nest a second frame; the early return stays

### WMC-7: Three mail row types copy the same name/subject/preview face
- Severity: medium
- Files: apps/web/src/components/mail/compose-draft-row.tsx:45, apps/web/src/components/mail/scheduled-send-row.tsx:36, apps/web/src/components/mail/thread-row-face.tsx:28
- Problem: `ComposeDraftRow`, `ScheduledSendRow` and `ThreadRowFace` each write out the same structure: a `w-40 shrink-0 truncate ... text-label leading-4` name span, then a `flex min-w-0 flex-1 gap-1.5 overflow-clip` span holding a `shrink-0 font-medium` subject and a `List.Text text-ink-faint leading-4` preview. Each copy uses the same class strings and differs only in tone. Any change to row geometry has to be made three times, or the skeleton-parity rule breaks.
- Fix: add a small compound `RowFace` in `components/mail/row-face/` (`RowFace.Name`, `RowFace.Summary`, `RowFace.Subject`, `RowFace.Preview`) that owns the layout classes and takes `className` for tone. Compose it in the three rows. Rendered markup stays identical.
- Crosses areas: no
- Risk: low ; Test: bun run --cwd apps/web design:parity and e2e skeleton-parity checks
- Status: fixed 28b9e47c. RowFace (Name/Summary/Subject/Preview) composed by thread, compose draft and scheduled rows; same classes

### WMC-8: App-wide modules live under components/mail
- Severity: medium
- Files: apps/web/src/components/mail/nav-icons.tsx:1, apps/web/src/components/mail/toast-icons.tsx:1, apps/web/src/components/mail/draft-times-footer.tsx:1, apps/web/src/components/mail/account-switcher.tsx:1, apps/web/src/components/mail/workspace-switcher.tsx:1, apps/web/src/components/mail/workspace-logo.tsx:1, apps/web/src/components/mail/sidebar-brand.tsx:8
- Problem: several modules here are not mail UI. `nav-icons` is the app icon set, imported by chat, tabs, calendar and shell (`CloseIcon` alone has 8 non-mail importers). `toast-icons` is used only by `chat/chat-toasts.tsx`. `DraftTimesFooter` is used only by `calendar/thread-day-pane.tsx`. `AccountSwitcher` and `WorkspaceSwitcher` are used only by `components/shell/account-menu-items.tsx`. `WorkspaceLogo` is used by settings. `SidebarBrandControls` is used by the calendar screen. Chat and calendar therefore depend on the mail feature folder.
- Fix: move `nav-icons.tsx` to `components/icons/app-icons.tsx`, `toast-icons.tsx` to `chat/`, `draft-times-footer.tsx` to `calendar/`, `account-switcher.tsx`, `workspace-switcher.tsx` and `workspace-logo.tsx` to `components/shell/`, and `SidebarBrandControls` to its own `components/shell/sidebar-brand-controls.tsx`. Update the imports. No behaviour change.
- Crosses areas: yes (components/chat, components/tabs, components/shell, calendar, chat, components/settings)
- Risk: low ; Test: bun run typecheck, bun run knip
- Status: fixed 21fc4d6b (partial). toast-icons -> chat, draft-times-footer -> calendar, account/workspace switchers + SidebarBrandControls -> components/shell. nav-icons -> components/icons deferred: ~45 importers across chat, tabs, shell, calendar, objects (other areas in flight)

### WMC-9: Two different components are both named WorkspaceLogo
- Severity: low
- Files: apps/web/src/components/mail/workspace-logo.tsx:23, apps/web/src/components/chat/workspace-logo.tsx:4, apps/web/src/components/settings/organization/logo-row.tsx:5
- Problem: the mail one renders an Avazal organization logo (decoded `metadata`, dark logo, invert), and the chat one renders a Slack `Workspace` icon. They have the same export name, different props and different visuals, which invites wrong imports.
- Fix: rename the mail one to `OrganizationLogo` (`organization-logo.tsx`) when it moves to `components/shell` (WMC-8), and update `workspace-switcher.tsx` and `logo-row.tsx`.
- Crosses areas: yes (components/settings/organization)
- Risk: low ; Test: bun run typecheck
- Status: fixed 21fc4d6b. mail WorkspaceLogo renamed OrganizationLogo in components/shell/organization-logo.tsx

### WMC-10: RecipientRow re-implements ComposeField and FIELD_LABEL
- Severity: medium
- Files: apps/web/src/components/mail/recipient-row.tsx:33, apps/web/src/components/mail/recipient-row.tsx:37, apps/web/src/components/mail/compose-field.tsx:4, apps/web/src/components/mail/compose-field.tsx:14
- Problem: `RecipientRow`'s wrapper repeats `ComposeField`'s classes and its `data-design="compose-field"`, changing only `pr-2`. Its label repeats `FIELD_LABEL` with `flex h-7 items-center` added. A change to the compose field row has to be made in both places.
- Fix: render `<ComposeField className="pr-2">` and `<label className={cn(FIELD_LABEL, "flex h-7 items-center")}>` (tailwind-merge resolves `pr-2` over `pr-3.5`). Rendered classes stay the same.
- Crosses areas: no
- Risk: low ; Test: bun run --cwd apps/web design:parity
- Status: fixed 9ad3d589. RecipientRow renders ComposeField className=pr-2 and FIELD_LABEL; classes unchanged

### WMC-11: MessageExpanded and MessageSolo duplicate the message header
- Severity: medium
- Files: apps/web/src/components/mail/message-expanded.tsx:43, apps/web/src/components/mail/message-solo.tsx:28
- Problem: both render a `header` with `title={recipientsLine(message, owner)}`, `MessageAvatar`, a sender label, `OriginalToggle` and `MessageStamp`, with the same class string apart from `shrink-0`. Only the sender element differs (a collapse button or a span).
- Fix: extract `MessageHeader({ message, owner, body, now, sending, className, children })` that renders the shared header with `children` in the sender slot, and pass the button or span as children from each caller.
- Crosses areas: no
- Risk: low ; Test: e2e thread reader specs (bun run test:e2e)
- Status: fixed cba68231. MessageHeader shared by MessageExpanded and MessageSolo, sender passed as children

### WMC-12: DraftFooter switches between two layouts on a `compact` boolean
- Severity: low
- Files: apps/web/src/components/mail/draft-footer.tsx:7, apps/web/src/components/mail/draft-footer.tsx:26, apps/web/src/components/mail/draft-card.tsx:86
- Problem: `compact` picks one of two unrelated trees, with different order, padding and note tone, inside one component. This is the boolean-mode pattern that `composition-patterns` rules out (`patterns-explicit-variants`).
- Fix: split into `DraftFooter` and `ComposingDraftFooter` (same props minus `compact`), and choose between them in `DraftCard` with `compact ? <ComposingDraftFooter …/> : <DraftFooter …/>`.
- Crosses areas: no
- Risk: low ; Test: e2e draft card specs
- Status: fixed 411627e3. DraftFooter and ComposingDraftFooter variants; DraftCard picks on compact

### WMC-13: The To/Cc/Bcc label map is written three times
- Severity: low
- Files: apps/web/src/components/mail/compose-form.tsx:23, apps/web/src/components/mail/reply-recipient-rows.tsx:8, apps/web/src/components/mail/compose-copy-toggles.tsx:1
- Problem: `{ to: "To", cc: "Cc", bcc: "Bcc" }` is declared in `compose-form`, again as `{ to, cc }` in `reply-recipient-rows`, and again as a `cc`/`bcc` array in `compose-copy-toggles`.
- Fix: export `RECIPIENT_LABELS: Record<RecipientRow, string>` from `mail/compose-send.ts` (next to `RECIPIENT_ROWS`) and read it in all three places (`ReplyRow` is a subset of `RecipientRow`).
- Crosses areas: yes (apps/web/src/mail/compose-send.ts)
- Risk: low ; Test: bun run typecheck
- Status: fixed 02d58901. RECIPIENT_LABELS in mail/compose-send read by compose form, reply rows and copy toggles

### WMC-14: Label dot slots and menu rows are copied
- Severity: low
- Files: apps/web/src/components/mail/label-menu-choice.tsx:23, apps/web/src/components/mail/label-menu-reset.tsx:36, apps/web/src/components/labels/label-marker.tsx:6, apps/web/src/components/labels/label-edit-row.tsx:56, apps/web/src/components/labels/new-label-row.tsx:11
- Problem: the label menu face (a `flex size-4` slot holding `LabelDot`, then a `flex-1 truncate` name) is identical in `LabelMenuChoice` and `LabelMenuReset`. The `flex h-5 w-3 shrink-0 items-center justify-center` marker slot is written in `LabelMarker`, `LabelEditRow` and `NewLabelRow`.
- Fix: add `LabelMenuFace({ label })` and use it in both menu items. Give `LabelMarker` a `children` slot (`LabelMarker.Slot`), and use it for the color menu in `LabelEditRow` and the plus icon in `NewLabelRow`.
- Crosses areas: no
- Risk: low ; Test: e2e labels specs
- Status: fixed 678d0c31. LabelMenuFace for both menu items; LabelMarkerSlot used by LabelMarker, LabelEditRow, NewLabelRow

### WMC-15: Dead props, return values and exports
- Severity: low
- Files: apps/web/src/components/mail/reader-header.tsx:9, apps/web/src/labels/use-label-save.ts:27, apps/web/src/components/mail/mail-screen.tsx:17, apps/web/src/labels/label-editor-mode.ts:4
- Problem: none of `ReaderHeader`'s three callers pass `start` or `actions`, so both props and the always-empty `HeaderBar.Actions` are dead. Nothing reads `useLabelSave().reset`. `MailScreenProps` and `LabelEditorMode` are exported but only used inside their own files.
- Fix: drop `start`/`actions` and the empty actions container from `ReaderHeader` (the remaining child stays left-aligned under `justify-between`), remove `reset` from `useLabelSave`'s result, and un-export the two types.
- Crosses areas: no
- Risk: low ; Test: bun run typecheck, bun run knip
- Status: fixed b90e64cb. ReaderHeader start/actions and empty actions dropped, useLabelSave reset removed, two types un-exported

### WMC-16: Several files hold more than one component
- Severity: low
- Files: apps/web/src/components/mail/tab-chip-menu.tsx:27, apps/web/src/components/mail/tab-chip-menu.tsx:56, apps/web/src/components/mail/attachment-chip.tsx:9, apps/web/src/components/mail/times-strip.tsx:8, apps/web/src/components/mail/inbox-empty.tsx:25, apps/web/src/components/mail/filter-pills.tsx:13, apps/web/src/components/mail/sync-status.tsx:13, apps/web/src/components/mail/sidebar-brand.tsx:8
- Problem: `charlie` requires one component per file. `ChipFace` and `MoveMenu`, `ChipDetail`, `NoTimes`, `DoneGlyph`, `FilterPill` and `ProgressRing` are private second components, and `SidebarBrandControls` is a second exported component that the calendar imports.
- Fix: move each to its own file named after it (`tab-move-menu.tsx`, `tab-chip-face.tsx`, `attachment-chip-detail.tsx`, `no-times.tsx`, `done-glyph.tsx`, `filter-pill.tsx`, `progress-ring.tsx`, `sidebar-brand-controls.tsx`).
- Crosses areas: yes (calendar/calendar-screen.tsx import of SidebarBrandControls)
- Risk: low ; Test: bun run typecheck
- Status: fixed dc56bf54. TabChipFace, TabMoveMenu, AttachmentChipDetail, NoTimes, DoneGlyph, FilterPill, ProgressRing, SidebarBrandControls each in own file

### WMC-17: className strings joined with template literals instead of cn
- Severity: low
- Files: apps/web/src/components/mail/inbox-empty.tsx:80, apps/web/src/components/mail/mail-account-menu.tsx:40, apps/web/src/components/mail/tab-chip-menu.tsx:75
- Problem: these files interpolate `FOCUS_RING` into a template string, which `charlie` forbids when `cn` is available. Sibling files (`done-actions.tsx`, `not-spam-action.tsx`) already use `cn(..., FOCUS_RING)`.
- Fix: replace each with `cn("…", FOCUS_RING, "…")`.
- Crosses areas: no
- Risk: low ; Test: bun run check
- Status: fixed 1773aa56. cn(..., FOCUS_RING) in inbox-empty, mail-account-menu, tab-chip-menu

### WMC-18: labels.test.ts tests mail modules
- Severity: low
- Files: apps/web/src/labels/labels.test.ts:70, apps/web/src/labels/labels.test.ts:94, apps/web/src/labels/labels.test.ts:100
- Problem: the `withThreadLabel`, `withLabel` and `nextLabelColor` suites test `mail/thread-labels.ts` and `mail/label-colors.ts`, but they live in the labels feature's test file. `mail/` keeps a co-located `*.test.ts` for every other module.
- Fix: move those three `describe` blocks to `apps/web/src/mail/thread-labels.test.ts` and `apps/web/src/mail/label-colors.test.ts`, and keep only the `labelEditorMode` and `labelSaveError` suites in `labels/labels.test.ts`.
- Crosses areas: yes (apps/web/src/mail)
- Risk: low ; Test: bun run test
- Status: fixed e4c52bed. thread-labels and label-colors suites moved to mail/*.test.ts


## WCAL: apps/web calendar, tasks, contacts, objects

### WCAL-1: Saving a list view drops errors silently and never rolls back
- Severity: high
- Files: apps/web/src/tasks/tasks-mutations.ts:122-135, apps/web/src/components/tasks/use-tasks-tab.ts:146, apps/web/src/lib/query-client.ts:80
- Problem: `useSaveTaskView` sets `meta: INLINE_ERRORS`, so the global `MutationCache.onError` skips its toast (`handledInline`). The hook has no `onError` of its own, so a failed PUT shows nothing and leaves the optimistic view in a cache with `staleTime: Infinity`. The sort, filter, group or hidden column then looks saved but is gone on the next load. `onMutate` also skips `cancelQueries`, so an in-flight first `taskViewQuery` fetch can land after the edit and overwrite it. Unscoped mutations can also finish out of order, so two quick edits may leave the older view on the server.
- Fix: in `onMutate` use `snapshotOf<TaskView>(queryClient, queryKey)` (already used by `useTaskMutations`), apply the view and return the snapshot. Add `onError: (error, _view, snapshot) => { queryClient.setQueryData(queryKey, snapshot); notice("task:view", "View not saved", error); }` using `failureNotice(service)` (pass `service` in, as `useTaskMutations` does). Add `scope: { id: \`task-view:${key.fileId}\` }` so PUTs run in order.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (renderHook with a rejecting backend: cache restored, notice called)
- Status: fixed 8a7b70e3. view saves via optimisticMutation: cancel in-flight fetch, rollback on failure, PUTs queued per list (scope). Failure stays silent: needs product decision on adding a "View not saved" toast

### WCAL-2: A failed task edit's rollback wipes other edits that already saved
- Severity: high
- Files: apps/web/src/tasks/tasks-mutations.ts:61-83, apps/web/src/tasks/tasks-mutations.ts:94-109, apps/web/src/tasks/task-comment-mutations.ts:49-63
- Problem: `setValue`, `create` and `useCommentOnTask` each snapshot the whole `TaskSource` (or `TaskComments`) in `onMutate`, and `onError` writes that snapshot back. Say edit A is in flight when edit B (another cell or a new item) succeeds, then A fails. Restoring A's snapshot erases B's saved value from the cache. The UI then shows stale data the server no longer has, and nothing refetches it.
- Fix: in `onError`, revert only what this mutation changed. For `setValue`, patch `vars.fieldId` on `vars.itemId` back to the snapshot task's value. For `create`, filter out `vars.draftId`. For comments, filter out `vars.draft.id`. Then `queryClient.invalidateQueries({ queryKey })` so the server state reconciles. The returned snapshot is only needed for the single-field value.
- Crosses areas: no (the same restore-whole-snapshot shape is in `apps/web/src/chat/surfaces-mutations.ts`, owned by chat)
- Risk: low ; Test: needs characterisation test (two overlapping mutations, first rejects, second's value survives)
- Status: fixed fd08d34d. failed edit/add/comment reverts only its own change, then refetches to reconcile

### WCAL-3: A task item pane shows a skeleton forever when lists are disabled
- Severity: medium
- Files: apps/web/src/components/tasks/task-item-pane.tsx:44-58, apps/web/src/components/tasks/use-tasks-tab.ts:108-111,160, apps/web/src/components/chat/conversation-screen.tsx:161-168
- Problem: `useTasksTab` disables both queries when `capabilities?.lists !== true`, so `tasks.data` stays `undefined` and `loading` stays `true`. `TasksTab` checks `tab.enabled` and shows `TasksUnavailable`. `TaskItemPane` never checks it, so an `item` search param (deep link or stale URL) renders the "Loading item" skeleton pane with no way to resolve.
- Fix: in `TaskItemPane`, return `<UnavailableItem onClose={tab.close} />` when `!tab.enabled`, before the loading branch. Or have `useTasksTab` report `loading: enabled && tasks.data === undefined` and let the existing `tab.pane === null` branch handle it.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed d7435a0e. item pane shows the existing unavailable state when lists are off (no unit test: the hook needs router + chat context)

### WCAL-4: Optimistic calendar writes skip cancelQueries, so in-flight fetches overwrite them
- Severity: medium
- Files: apps/web/src/calendar/event-response.tsx:26-41, apps/web/src/calendar/use-calendar-selection.ts:32-38, apps/web/src/chat/surfaces-mutations.ts:30-36
- Problem: `EventResponse.onMutate` and `useCalendarSelection.toggle` call `setQueryData` without cancelling in-flight queries. A pane opened from the list placeholder has its detail fetch in flight, and `refreshCalendar` runs on every live calendar event. Either can resolve after the optimistic write and flip the RSVP or calendar toggle back until the next event.
- Fix: in `EventResponse` make `onMutate` async and use `snapshotOf(queryClient, queryKey)` (from `@/chat/surfaces-mutations`; better moved to a neutral `@/data/optimistic.ts`). In `useCalendarSelection`, do the optimistic `setQueryData` in an async `onMutate` after `await queryClient.cancelQueries({ queryKey })`, not in `toggle`. Keep the existing `isMutating === 1` guard.
- Crosses areas: yes (moving `snapshotOf` touches chat)
- Risk: low ; Test: needs characterisation test
- Status: fixed 62a37a7e. RSVP via optimisticMutation; calendar toggle cancels the in-flight fetch synchronously before its write (snapshotOf left in chat)

### WCAL-5: Calendar list polls every second with no end
- Severity: medium
- Files: apps/web/src/calendar/calendar-screen.tsx:60,77-83
- Problem: while the grant is connected and `/v1/calendar/calendars` returns `[]`, `refetchInterval` returns 1000 ms with no cap. If the first sync never produces calendars (sync failure, or an account with none), the screen sends one request per second for as long as it stays open.
- Fix: stop or back off once `query.state.dataUpdateCount` passes a bound, e.g. `SETTLING_POLL_MS * 2 ** min(count, 5)` capped at 30 s. The live `onCalendarChanged` refresh in `use-mail-events.ts` still covers the moment calendars arrive.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 7d8f1f6b. empty calendar poll backs off 1s -> 30s

### WCAL-6: contacts-api duplicates requestJson and mixes four responsibilities
- Severity: medium
- Files: apps/web/src/contacts/contacts-api.ts:28-39,80-90,106-118, apps/web/src/lib/api.ts:60-65
- Problem: `decodeList`, `decodeDetail` and `decodeSuggestions` with `decodeUnknownSync(await (await request(...)).json())` repeat `requestJson` from `@/lib/api` line for line. The file also holds query options, a mutation hook (`useUpdateContact`) and pure ranking logic (`contactsMatching`, `withServerMatches`, `needsServerMatches`). Calendar and tasks split these into `*-api.ts`, `*-queries.ts` and `*-mutations.ts`.
- Fix: replace the three decoders with `requestJson(Schema.Array(ContactSummary), CONTACTS_PATH, { signal })` and the equivalents. Move the ranking functions to `contacts/contact-matches.ts` (its test is already named `contact-matches.test.ts`). Move `useUpdateContact` to `contacts/contacts-mutations.ts`, and query options to `contacts/contacts-queries.ts`. Update importers.
- Crosses areas: yes (importers in mail/composer)
- Risk: low ; Test: apps/web/src/contacts/contact-matches.test.ts
- Status: fixed 3386702c. contacts-api uses requestJson; split into contacts-queries, contacts-mutations, contact-matches (mail importers updated)

### WCAL-7: Task date helpers hand-roll what zoned-time already provides
- Severity: medium
- Files: apps/web/src/tasks/value-input.ts:28-52,80-91, packages/schema/src/zoned-time.ts:50-84, apps/web/src/calendar/calendar-layout.ts:57-86
- Problem: `pad` and `isoDay` re-implement `localDateKey`, and `shiftDay` re-implements `addDays` plus `parseLocalDate`. `isoOf`'s round-trip validity check duplicates `localDateFromKey`. `isoDay` uses the machine's local zone, while the calendar uses `localToday(now, browserTimeZone())`. The 153-line file also mixes date parsing and formatting with field-value input parsing.
- Fix: move `parseTaskDate` and `formatTaskDate` into `tasks/task-date.ts` built on `localDateKey`, `addDays`, `parseLocalDate` and `localDateFromKey` (`shiftDay(iso, n)` becomes `localDateKey(addDays(parseLocalDate(iso), n))`). Replace `isoDay(now)` with `localDateKey(localToday(now, browserTimeZone()))`. Keep `valueInput`, `parseValueInput` and `sameValue` in `value-input.ts`.
- Crosses areas: yes (apps/web/src/components/chat/task-preview-card.tsx imports `isoDay`)
- Risk: low ; Test: apps/web/src/tasks/value-input.test.ts
- Status: fixed f436a778. parseTaskDate/formatTaskDate in tasks/task-date.ts on localDateKey/localDateFromKey; today via localToday(browserTimeZone)

### WCAL-8: Untested ref batcher mixed in with the query factories
- Severity: medium
- Files: apps/web/src/objects/ref-queries.ts:24-66
- Problem: `ref-queries.ts` holds a module-level mutable `queue`, a `setTimeout` flush, chunking by `MAX_RESOLVE_URLS`, per-chunk try/catch that rejects only that chunk's waiters, and fan-out to duplicate keys. None of it has a test, and it shares a file with `refQuery`, `seedRefs` and `refSearchQuery`.
- Fix: move `queue`, `flush` and `resolveBatched` into `objects/ref-batch.ts`, exporting `resolveBatched`. Add `ref-batch.test.ts` with a stubbed `requestJson` covering: coalescing within one tick, chunk split at `MAX_RESOLVE_URLS`, duplicate keys all resolved, a failed chunk rejecting only its own waiters, and unknown keys resolving `null`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 30cb42c4. refBatcher in objects/ref-batch.ts with tests (coalesce, chunk, duplicates, failed chunk, unknown)

### WCAL-9: CalendarPlace, a data type, lives in a component file
- Severity: low
- Files: apps/web/src/calendar/calendar-header.tsx:17-20, apps/web/src/calendar/calendar-queries.ts:15, apps/web/src/calendar/calendar-search.ts:2
- Problem: `calendar-queries.ts` and `calendar-search.ts` import their core place type from the `CalendarHeader` component module, eight importers in all. That makes the data layer depend on a React file.
- Fix: move `CalendarPlace` to `calendar/calendar-range.ts` beside `CalendarView` and update the 8 imports.
- Crosses areas: yes (routes/_authed/calendar.tsx, routes/dev/calendar.tsx)
- Risk: low ; Test: bun run typecheck
- Status: fixed d8a47cff. CalendarPlace moved to calendar-range.ts (same commit as WCAL-10: both touch calendar-screen imports)

### WCAL-10: calendar-screen has a mid-file import and a local that shadows window
- Severity: low
- Files: apps/web/src/calendar/calendar-screen.tsx:41-43,48,75, apps/web/src/calendar/calendar-screen.tsx:51
- Problem: `import { useChatRailUnread }` comes after the `CALENDAR_TAB` statement. `const window = daysWindow(...)` shadows the global `window` that the same file's `openNewEvent` uses, a trap for any later `window.*` call in the component. `CalendarScreenProps` is exported but never imported.
- Fix: move the import up with the others. Rename the local to `range` (or `eventsWindow`). Drop `export` from `CalendarScreenProps`.
- Crosses areas: no
- Risk: low ; Test: bun run typecheck
- Status: fixed d8a47cff. calendar-screen import moved up, window local renamed to range, props export dropped

### WCAL-11: coveringEvents reads query-key positions by index
- Severity: low
- Files: apps/web/src/calendar/calendar-queries.ts:23-34,44-52
- Problem: `coveringEvents` matches cached windows with `key[2]`, `key[3]` and `key[4]`, coupled silently to the tuple order in `calendarEventsQuery`. Reordering or inserting a key part breaks the placeholder lookup without a type error.
- Fix: key events as `[...EVENTS_KEY, { from, to, timeZone }]` with ISO strings, and read `key[2]` as a typed object in `coveringEvents` (or export a `windowOfKey` parser beside the factory). `EVENTS_KEY` prefix invalidation in `search/object-index.ts` is unaffected.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 2b9847a5. events key ends in a {from,to,timeZone} object checked with Schema.is; characterisation test for coveringEvents

### WCAL-12: Small duplicated date helpers in the mini month and offer blocks
- Severity: low
- Files: apps/web/src/calendar/mini-month-grid.ts:13-16, apps/web/src/calendar/calendar-range.ts:35, apps/web/src/calendar/offer-blocks.ts:44-45, apps/web/src/calendar/calendar-layout.ts:57-60
- Problem: `monthOf` repeats the private `firstOfMonth` in `calendar-range.ts`. `shiftMonth` is a one-line alias of `stepDate("month", …)`. `offeredDay` re-implements `localToday` by destructuring `localDateTime`.
- Fix: export `firstOfMonth` from `calendar-range.ts` and delete `monthOf`. Call `stepDate("month", month, direction)` in `use-mini-month.ts` and delete `shiftMonth`. Return `localToday(open.start, timeZone)` in `offeredDay`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/calendar/mini-month-grid.test.ts, apps/web/src/calendar/offer-blocks.test.ts
- Status: fixed 191fbde9. firstOfMonth exported and used, shiftMonth -> stepDate, offeredDay -> localToday

### WCAL-13: RSVP labels and the "invited" rule are written twice
- Severity: low
- Files: apps/web/src/calendar/event-guests.tsx:21-25, apps/web/src/calendar/event-details.ts:11-21, apps/web/src/calendar/event-pane.tsx:39-41, apps/web/src/calendar/event-response.tsx:43-47
- Problem: `GuestStatus` re-declares "Not going" and "Maybe", which `RESPONSES` already owns. `EventPane` computes `invited` (`self && !organizer`), then `EventResponse` re-derives the same rule to decide whether to render.
- Fix: add `guestStatusLabel(status)` to `event-details.ts`, mapping `needsAction` to "Awaiting" and the rest through `RESPONSES`, and use it in `GuestStatus`. Export `selfInvitee(attendees)` from `event-details.ts`, use it for `invited` in `EventPane`, and pass the attendee into `EventResponse` instead of re-finding it.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/calendar/event-details.test.ts
- Status: fixed 7f6fd908. guestStatusLabel + selfInvitee in event-details; join/RSVP row extracted to EventActions (keeps EventPane under complexity limit)

### WCAL-14: eventSearch is only used by its own test
- Severity: low
- Files: apps/web/src/calendar/calendar-search.ts:40-43, apps/web/src/calendar/calendar-search.test.ts:45-52
- Problem: no production code calls `eventSearch`. Only `calendar-search.test.ts` imports it.
- Fix: delete `eventSearch` and its `describe` block.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/calendar/calendar-search.test.ts
- Status: fixed 7b9d05cc. eventSearch and its test removed

### WCAL-15: classNames joined with template literals instead of cn
- Severity: low
- Files: apps/web/src/calendar/month-cell.tsx:28, apps/web/src/calendar/day-strip.tsx:24
- Problem: both interpolate `FOCUS_RING_INSET` or `FOCUS_RING` into a template string; `day-strip` does it inside a `cn(...)` call. Charlie's hard-no rule bans manual className concatenation when `cn` is available.
- Fix: pass the constant as a separate `cn` argument: `cn("flex … hover:bg-selected/40", FOCUS_RING_INSET)`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/calendar/day-column.test.tsx
- Status: fixed b1349b6d. FOCUS_RING(_INSET) passed to cn

### WCAL-16: TitleCell has a boolean mode prop; TaskTable re-passes context values as props
- Severity: low
- Files: apps/web/src/components/tasks/title-cell.tsx:11-15,43-52, apps/web/src/components/tasks/task-pane.tsx:53, apps/web/src/components/tasks/task-table.tsx:25-39, apps/web/src/components/tasks/tasks-tab.tsx:77-84
- Problem: `openable` toggles the "Open" button, the boolean-prop pattern the composition rules forbid. `TaskTable` takes `canCreate`, `edit`, `label` and `view` as props even though they are `source.capabilities.create`, `edit`, `source.title` and `view` on `TasksContext`, which its children already read with `useTasks()`.
- Fix: extract the Open button into `OpenTaskButton` and render it from `TaskTable`'s title column as a child of `TitleCell` (`children` slot), not in the pane. Read `edit`, `view` and `source` from `useTasks()` in `TaskTable` and `ColumnMenu`, keeping only `applied` and `selected` as props.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: rejected. superseded on main by the Todo sheet redesign (0ba1e055): TitleCell has no openable prop and TaskTable reads edit/view/source from TasksContext

### WCAL-17: use-tasks-tab mixes fixture, UI state, routing and context assembly
- Severity: low
- Files: apps/web/src/components/tasks/use-tasks-tab.ts:27-69,105-194
- Problem: at 194 lines, close to the 200-line split point, the file holds a 40-line placeholder `TaskSource` fixture, local UI state, router selection and stepping, and the context value build.
- Fix: move `placeholder` to `components/tasks/placeholder-tasks.ts` and the `select`, `selected` and `pane` stepping to `use-task-selection.ts`. `useTasksTab` then composes them.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: rejected. mostly done on main by 0ba1e055 (placeholder moved to placeholder-source.ts, file now ~167 lines); selection split skipped to avoid churn on a fresh redesign

### WCAL-18: Unused field on the useTaskComments result
- Severity: low
- Files: apps/web/src/components/tasks/use-task-comments.ts:32, apps/web/src/components/tasks/task-comments.tsx:33
- Problem: `useTaskComments` returns `native`, but its only caller destructures just `comments`, `failed`, `loading` and `post`.
- Fix: drop `native` from the returned object; the local stays for `enabled` and `loading`.
- Crosses areas: no
- Risk: low ; Test: bun run typecheck
- Status: fixed f1d7b4e6. useTaskComments no longer returns native (same commit as WCAL-19: same file)

### WCAL-19: The "The chat service" fallback is repeated
- Severity: low
- Files: apps/web/src/components/tasks/use-tasks-tab.ts:114, apps/web/src/components/tasks/use-task-comments.ts:26, apps/web/src/components/chat/status/use-my-profile.ts:17
- Problem: `capabilities?.linkOut?.label ?? "The chat service"` appears twice in this area and 8 more times across chat. Changing the fallback means editing 10 places.
- Fix: add `useServiceLabel()` next to `useChatDirectory` in `components/chat/chat-context` and use it in both task hooks. Chat call sites can follow.
- Crosses areas: yes (chat)
- Risk: low ; Test: bun run typecheck
- Status: fixed f1d7b4e6. useServiceLabel in components/chat/chat-context.tsx, used by both task hooks; chat call sites left for chat area

### WCAL-20: Two copies of the list toggle helper
- Severity: low
- Files: apps/web/src/tasks/view-edits.ts:20-21, apps/web/src/components/tasks/picker-menu.tsx:19-26
- Problem: the `multi` branch of `toggled` in `picker-menu.tsx` is the same function as `toggle` in `view-edits.ts`.
- Fix: export `toggle` from `view-edits.ts` (or a small `tasks/toggle-id.ts`) and call it from `toggled`'s multi branch.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/tasks/view-edits.test.ts
- Status: fixed c153d3bb. picker-menu multi toggle reuses exported view-edits toggle

### WCAL-21: Schema values compared with JSON.stringify
- Severity: low
- Files: apps/web/src/tasks/filter-choices.ts:74-76, apps/web/src/tasks/value-input.ts:142-143
- Problem: `describeFilter` and `sameValue` compare `FilterOp` and `FieldValue` with `JSON.stringify`, which depends on property order and on no extra decoded keys. Both have schemas in `@avazal/schema/tasks`.
- Fix: `const sameOp = Schema.equivalence(FilterOp)` and `const sameFieldValue = Schema.equivalence(FieldValue)`, then use them in place of the string compares. `FilterMenu` can keep `JSON.stringify` for its React `key`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/tasks/filter-choices.test.ts, apps/web/src/tasks/value-input.test.ts
- Status: fixed 23498d62. Schema.equivalence(FilterOp/FieldValue) replaces JSON.stringify compares

### WCAL-22: Branded ids cast with `as` instead of schema constructors
- Severity: low
- Files: apps/web/src/objects/object-pane.tsx:91,100, apps/web/src/contacts/contact-card.tsx:22
- Problem: `id as DocumentId` (a pane id from the URL) and `"cnt_placeholder" as ContactId` bypass the `DocumentId` and `ContactId` brand schemas.
- Fix: in `ObjectPane`, branch on `Schema.is(DocumentId)(id)`, which narrows without a cast. Use `ContactId.make("cnt_placeholder")` for the placeholder.
- Crosses areas: no
- Risk: low ; Test: bun run typecheck
- Status: fixed d7e58a6b. ContactId.make for placeholder; ObjectPane narrows with Schema.is(DocumentId)


## WDOC: apps/web documents

### WDOC-1: A failed canvas document poll unmounts the editor
- Severity: high
- Files: apps/web/src/documents/connected-canvas-document.tsx:37-41, apps/web/src/documents/connected-canvas-document.tsx:62-72, apps/web/src/documents/slack-canvas-document.tsx:44-60, apps/web/src/documents/documents-queries.ts:23
- Problem: `ConnectedCanvasDocument` polls `documentQuery` every 15s. When one poll fails after its retries, the component returns early with `<CanvasUnavailable>`, which unmounts `CanvasFrame`, `DocumentView` and the Milkdown/CodeMirror instance. The user loses the editor's undo history, selection and scroll while typing, and the portaled tab actions disappear. The form state survives only because `useDocumentForm` sits above the early return. Commit 33820fa5 made the outer `SlackCanvasDocument` keep the editor mounted (`hidden` wrapper plus `available`) for exactly this reason, but the inner query error path still uses the old unmounting pattern.
- Fix: Do what `SlackCanvasDocument` does. Render `<CanvasUnavailable>` above the frame when `query.isError`, wrap `CanvasFrame` in `<div className="contents" hidden={query.isError}>`, and pass `actions={available && !query.isError ? actions : null}`. Delete the early return. The visible result stays the same: the notice shows and the frame is hidden.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/canvas-unavailable.spec.ts (add a case where `GET /v1/documents/:id` fails after the canvas loads and check that the editor content and undo history survive)
- Status: fixed 0fd91fe3. inner document poll error shows the notice above a hidden frame; editor stays mounted; design-spec case in canvas-unavailable.spec.ts

### WDOC-2: Slack token labels start member lookups during render, and the profile queries fetch the same members again
- Severity: medium
- Files: apps/web/src/documents/use-slack-token-labels.ts:13-18, apps/web/src/documents/document-reader.tsx:22-27, apps/web/src/documents/slack-document-directory.tsx:39-49, apps/web/src/components/chat/use-member.ts:12-16
- Problem: `labels.member()` calls `memberResolverFor(backend)(workspaceId, id)`, a network side effect. It runs inside `DocumentReader`'s `useMemo` (through `renderDocument`) and inside ProseMirror node views, so it fires during render. Under `NativeDocument` and `ConnectedCanvasDocument`, `SlackDocumentDirectory` already loads the same missing mentioned members through `profileQuery`, so each unknown member is fetched twice: `resolveMembers` and `fetchProfile`. The chat equivalent, `useMember`, makes the resolver call from an effect.
- Fix: Make the `SlackTokenLabels` getters pure (a plain `members.get(id)?.name` lookup). Resolve members in one place: `SlackDocumentDirectory` already does this from `mentionedMemberIds(markdown)`. Wrap the one reader without a directory (`objects/object-pane.tsx` `DocumentReader`) in `SlackDocumentDirectory` so it keeps resolving.
- Crosses areas: yes (objects/object-pane.tsx)
- Risk: medium ; Test: needs characterisation test (render DocumentReader with an unknown `<@U…>` and assert one backend lookup)
- Status: deferred. Re-checked, still applies (labels.member fires memberResolverFor during render; SlackDocumentDirectory also loads the same ids via profileQuery). Fix needs SlackDocumentDirectory around the two readers that lack one (objects/object-pane.tsx, documents/document-revision-preview.tsx, crosses objects) plus a render-level characterisation test (one lookup per unknown <@U…>); apps/web has no React render harness for documents yet, so not done blind in this pass

### WDOC-3: Slack sync status rules are inline component logic and repeat the hook's conflict rule
- Severity: medium
- Files: apps/web/src/documents/document-sync-status.tsx:39-99, apps/web/src/documents/document-sync-status.tsx:82-86, apps/web/src/documents/use-document-publish.ts:73-75
- Problem: `DocumentSyncStatus` works out its label and retry action through ten `let status` / `retry` overrides that depend on their order. Priority bugs in that chain are easy to make and nothing unit-tests it. Lines 84-85 also re-derive `sync.state === "conflict" && document.draft?.generation === sync.publish.variables?.expectedGeneration`, which the hook already computes as `rejectedAsConflict` without returning it.
- Fix: Return `rejectedAsConflict` from `useDocumentPublish`. Move the cascade into a pure `syncStatus({ sync, document, saved, localStatus })` in `documents/sync-status.ts` that returns `{ status, retry }` as a tagged result, and keep the component as rendering only. Unit-test the priority order.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (pure function table test); e2e apps/web/e2e/design-specs/canvas-autosync.spec.ts
- Status: rejected. already fixed on main: document-sync-status.tsx and use-document-publish.ts were replaced by the tagged CanvasSyncState (4f163d00); the conflict rule is computed once in useCanvasSync. The short remaining let-cascade in use-canvas-live.ts is the canvas session's active code

### WDOC-4: Local save status and `saved` are built separately in native and canvas documents
- Severity: medium
- Files: apps/web/src/documents/native-document.tsx:26-38, apps/web/src/documents/native-document.tsx:65-67, apps/web/src/documents/native-document.tsx:77, apps/web/src/documents/connected-canvas-document.tsx:44-61
- Problem: Both components copy the same chain: dirty → "Unsaved changes", pending → "Saving…", error → "Couldn't save". Both also build `!(dirty || save.isPending || save.isError)`. `NativeDocument` builds it twice in one render. Changing a save state means editing three places.
- Fix: Have `useDocumentForm` return `saved` and a `saveStatus(restingLabel)` helper, or a `localStatus` field that callers combine with their resting label ("Draft saved" / "Saved" / "Synced with Slack"). Use them in both components.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/document-persistence.spec.ts, canvas-autosync.spec.ts
- Status: rejected. already fixed on main: connected canvas no longer builds a local status chain; `saved` is built once in useCanvasLive and NativeDocument builds its status once

### WDOC-5: Retry rules are copied instead of shared
- Severity: medium
- Files: apps/web/src/documents/canvas-document-query.ts:16-19, apps/web/src/documents/canvas-document-query.ts:43-44, apps/web/src/documents/use-document-publish.ts:23-25, apps/web/src/errors/error-policy.ts:36-37
- Problem: The canvas connect query and the publish mutation each spell out the same rule: retry fewer than 2 attempts, only on non-`ApiError` or 5xx, with a `1000 * 2 ** attempt` delay. The app already has a central `shouldRetryQuery` policy, so there are now two policies that can drift apart.
- Fix: Put one `transientRetry` (`retry` and `retryDelay`) in `documents/transient-retry.ts`, or next to `shouldRetryQuery` in `errors/error-policy.ts`, and spread it into both options. Keep the predicate unchanged to preserve behaviour.
- Crosses areas: yes (errors) if placed in error-policy
- Risk: low ; Test: apps/web/e2e/design-specs/canvas-unavailable.spec.ts
- Status: fixed 583d7c6d. documents/transient-retry.ts shared by canvas connect query and publish mutation, predicate unchanged

### WDOC-6: Document query keys are built inline outside the key factory
- Severity: medium
- Files: apps/web/src/documents/document-revision-preview.tsx:23-27, apps/web/src/documents/use-document-publish.ts:28-34, apps/web/src/documents/file-properties-dialog.tsx:44-51, apps/web/src/search/object-index.ts:70, apps/web/src/documents/documents-queries.ts:10-31
- Problem: Commit d30a4f71 moved chat keys into factories, but documents still spread `DOCUMENTS_KEY` by hand in four places: revision, operation, the properties dialog's document read, and search's copy of `[...DOCUMENTS_KEY, "list"]`. `file-properties-dialog` reads the same cache entry as `documentQuery(id)` with different options (no staleTime/gcTime/refetchInterval), and builds the key `["documents", undefined]` for create dialogs.
- Fix: Add `documentKeys` (`all`, `list`, `detail(id)`, `history(id)`, `revision(id, rev)`, `operation(id, op)`) to `documents-queries.ts`, plus `documentRevisionQuery` and `documentOperationQuery` option builders. In the dialog use `useQuery({ ...documentQuery(id), enabled: node?.kind === "file" })`, or a `skipToken` variant. Point `search/object-index.ts` at `documentsQuery().queryKey`.
- Crosses areas: yes (search/object-index.ts)
- Risk: low ; Test: needs characterisation test for object-index summarizer key match
- Status: fixed 583d7c6d. documentKeys factory (all/list/detail/history/revision/operation); revision preview, rebase, sync, properties dialog, chat event stream and object index use it; keys byte-identical except the create dialog's disabled query key

### WDOC-7: `file-properties-dialog.tsx` is over 200 lines and handles queries, mutations, cache writes, the form and layout
- Severity: medium
- Files: apps/web/src/documents/file-properties-dialog.tsx:41-117, apps/web/src/documents/file-properties-dialog.tsx:63-73
- Problem: At 213 lines, one component reads the document, runs the save and archive mutations, does the optimistic upsert plus a broad `invalidateQueries({ queryKey: DOCUMENTS_KEY })` (which refetches every open document, history and revision), computes the folder list and renders the form. Charlie's rule is that complex component logic goes in a hook.
- Fix: Extract `useFileProperties(dialog, nodes)` returning `{ form, save, archive, folders, canArchive, sourceManaged, pending }` into `documents/use-file-properties.ts`. Narrow the invalidation to `documentsQuery().queryKey` plus `documentQuery(node.id)` once WDOC-6's keys exist.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/document-persistence.spec.ts
- Status: fixed 78c4315c. useFileProperties hook owns queries/mutations/form; broad DOCUMENTS invalidation kept as is (narrowing changes refetch behaviour, not done)

### WDOC-8: Native `<select>` and ad hoc error and input styling in document dialogs
- Severity: medium
- Files: apps/web/src/documents/file-properties-dialog.tsx:160-173, apps/web/src/documents/file-properties-dialog.tsx:177-182, apps/web/src/documents/document-conflict.tsx:112-117, apps/web/src/documents/editor-link-dialog.tsx:42-51
- Problem: AGENTS.md bans native `<select>` in app UI. The folder picker is the only one in `apps/web` and should use `SelectField` (`packages/ui/src/components/form/select-field.tsx`). The error lines use `text-destructive` coloured text where DESIGN.md says to use the quiet failure row (`DialogFrame.Failure` / `Notice`). The link dialog uses a raw `<input>` with its own classes while `Input` exists and is used one file over.
- Fix: Local follow-up, because these are visible UI changes. Swap in `SelectField`, `DialogFrame.Failure`, and `Input` (or `FormDialog`) on the Paper board first, then in code.
- Crosses areas: no
- Risk: medium ; Test: apps/web/e2e/design-specs/editor-toolbar.spec.ts, document-persistence.spec.ts (visual)
- Status: local follow-up. Re-checked: native <select> folder picker, text-destructive error line in file-properties-dialog.tsx and document-conflict.tsx, raw <input> in editor-link-dialog.tsx (now on FormDialog) still present. Visible change: draw SelectField / DialogFrame.Failure / Input on the Paper board, then swap in code (also UI-4)

### WDOC-9: The `.md` download helper copies the mail attachment helper and revokes the blob URL synchronously
- Severity: medium
- Files: apps/web/src/documents/download-markdown.ts:1-10, apps/web/src/mail/attachments-api.ts:62-69
- Problem: Both files build an object URL, click a detached `<a download>` and revoke the URL. The documents copy revokes in the same tick as `click()`. The mail copy defers with `setTimeout(…, 0)`, so the two disagree on the known browser problem where downloads fail if the URL is revoked too early.
- Fix: Move `saveBlob(blob, filename)` to `lib/save-blob.ts`, keeping the deferred revoke. Have `downloadMarkdown` call `saveBlob(new Blob([markdown], { type: "text/markdown" }), withMdExtension(name))`.
- Crosses areas: yes (mail)
- Risk: low ; Test: needs characterisation test (assert revoke happens after click)
- Status: fixed 9c146111. lib/save-blob.ts (deferred revoke) shared by downloadMarkdown and mail downloads; unit test pins revoke-after-click

### WDOC-10: Five copies of the `closest()` helper for click targets
- Severity: medium
- Files: apps/web/src/documents/slack-token-click.ts:27-44, apps/web/src/documents/editor-images.ts:25-45, apps/web/src/objects/use-open-object-link.ts:61, apps/web/src/lib/press-navigation.ts:16, apps/web/src/lib/use-press-navigation.ts:20
- Problem: Each site casts `event.target as Partial<Element> | null`, checks `typeof closest === "function"` and calls `closest(selector)`. `TokenClick` and `ImageClick` also re-declare the `ModifierState & { button }` shape that `lib/plain-click.ts` already types.
- Fix: Add `closestAt<T extends Element>(target: EventTarget | null, selector: string): T | null` to `lib/plain-click.ts` (or `lib/event-target.ts`) and a shared `PlainClickEvent = ModifierState & { button; target }` type. Replace the five copies and both local interfaces.
- Crosses areas: yes (objects, lib)
- Risk: low ; Test: apps/web/src/documents/slack-token-click.test.ts, editor-images.test.ts
- Status: fixed ed892fa6. closestAt + PlainClickEvent in lib/plain-click.ts replace five closest() copies and three local click shapes

### WDOC-11: `DocumentSource.workspaceId` is a plain string, so the web re-validates it
- Severity: medium
- Files: packages/schema/src/documents.ts:53, apps/web/src/documents/slack-document-directory.tsx:14, apps/web/src/documents/slack-document-directory.tsx:30, apps/web/src/documents/slack-document-directory.tsx:34-38, apps/server/src/adapters/document-source-identity.ts:71-72
- Problem: The contract types `workspaceId` as `Schema.String`, so both the server (`Schema.decodeUnknown(ChatWorkspaceId)`) and the web (`Schema.is(ChatWorkspaceId)` on a `string | undefined` prop) re-check it after decoding.
- Fix: Change the field to `Schema.optional(ChatWorkspaceId)` (the encoded form is still a string, so the wire format does not change). Then type the prop as `ChatWorkspaceId | undefined` and delete `isWorkspaceId`. Before the change, confirm that no stored source row holds a non-matching value, because the client would then fail to decode the whole `Document`. If that can't be guaranteed, mark this as a Local follow-up.
- Crosses areas: yes (packages/schema, apps/server)
- Risk: medium ; Test: apps/server/tests/document-sync-api.integration.test.ts
- Status: local follow-up. Narrowing DocumentSource.workspaceId to ChatWorkspaceId is wire-compatible but the web would fail to decode a whole Document if any binding holds a non-chws_ value. Run on prod: select count(*) from document_bindings where workspace_id is not null and workspace_id not like 'chws\_%'; if 0, change packages/schema/src/documents.ts:53 to Schema.optional(ChatWorkspaceId), type SlackDocumentDirectory's prop as ChatWorkspaceId / undefined and delete isWorkspaceId

### WDOC-12: The canvas loading actions copy the real action labels and icons by hand
- Severity: low
- Files: apps/web/src/documents/canvas-loading.tsx:16-21, apps/web/src/documents/connected-canvas-document.tsx:97-140, apps/web/src/documents/document-mode-switch.tsx:21
- Problem: `RESTING_ACTIONS` repeats the labels ("View Markdown source", "Copy Markdown", "Open in Slack", "More canvas actions") and icons of the real canvas actions. If one side changes, the loading header stops matching the loaded header and the layout shifts.
- Fix: Export one `CANVAS_ACTIONS` label and icon table, for example in `document-header-actions.ts`. Use it in `CanvasLoading` and for the real buttons' `aria-label` and icon.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/canvas-unavailable.spec.ts (layout-shift probe)
- Status: fixed 18e0f445. CANVAS_ACTIONS label/icon table used by CanvasLoading, connected canvas actions and the mode switch

### WDOC-13: Document loading states swap a text line for the loaded tree
- Severity: low
- Files: apps/web/src/documents/open-document.tsx:18-26, apps/web/src/documents/document-history.tsx:28-30, apps/web/src/documents/document-revision-preview.tsx:55-57
- Problem: "Loading document…", "Loading versions…" and "Loading version…" are `isLoading ? <p/> : <Content/>` swaps with different trees, which `no-layout-shift` lists as a shift source. The canvas path already uses `CanvasSkeleton` inside the real frame.
- Fix: Local follow-up (visible change). Render `DocumentHeader` with the trail from `nodes` and a `CanvasSkeleton` body while `documentQuery` is pending, and use skeleton rows for the history list.
- Crosses areas: no
- Risk: medium ; Test: needs layout-shift e2e on /files open
- Status: local follow-up. Re-checked: open-document.tsx, document-history.tsx, document-revision-preview.tsx still swap "Loading …" text for the loaded tree. Visible change: draw header+CanvasSkeleton and history skeleton rows on Paper, then build with a layout-shift probe on /files

### WDOC-14: `document-html` reimplements its own `attributes()` helper
- Severity: low
- Files: apps/web/src/documents/document-html.ts:80-83, apps/web/src/documents/document-html.ts:115-118
- Problem: `tokenMarkup` rebuilds the exact `" name=\"escaped\""` join that `attributes()` already does a few lines up.
- Fix: Replace lines 116-118 with `attributes(slackTokenLinkData(token))` and keep `link.length` from `Object.keys`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/documents/document-html.test.ts
- Status: fixed 5bc68907. tokenMarkup uses attributes(slackTokenLinkData(token))

### WDOC-15: Unused exported type `DocumentMarkupOptions`
- Severity: low
- Files: apps/web/src/documents/document-html.ts:74-78
- Problem: Nothing outside `document-html.ts` imports `DocumentMarkupOptions`.
- Fix: Drop the `export`.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 5bc68907. DocumentMarkupOptions no longer exported

### WDOC-16: `window.open(…, "noopener,noreferrer")` is copied in three places
- Severity: low
- Files: apps/web/src/documents/editor-links.ts:14, apps/web/src/documents/rich-editor-surface.tsx:97-104, apps/web/src/objects/use-open-object-link.ts:18-20
- Problem: `openSlackImage` in the editor and `openLinkAt` repeat the private `openOutside` helper from objects.
- Fix: Export `openOutside` from `lib/open-outside.ts` and use it in all three. `openSlackImage` becomes `href !== null && (openOutside(href), true)` in a small `openHrefAt` helper next to `openLinkAt`.
- Crosses areas: yes (objects)
- Risk: low ; Test: apps/web/e2e/design-specs/notion-editor-parity.spec.ts
- Status: fixed ed892fa6. lib/open-outside.ts shared; editor links and Slack images go through openHref

### WDOC-17: Empty `catch` in the Version history handler
- Severity: low
- Files: apps/web/src/documents/native-document.tsx:47-54
- Problem: `try { await mutateAsync(...); onHistory(); } catch { return; }` hides the rejection. The failure only reaches the UI as a side effect of `save.isError`.
- Fix: Use `onHistory={() => state.save.mutate(state.markdown, { onSuccess: onHistory })}`. Same behaviour, no empty catch.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/document-persistence.spec.ts
- Status: rejected. the suggested mutate(..., { onSuccess }) is not equivalent: TanStack only runs per-call callbacks for the observer's latest mutate, so an autosave queued while the history save is pending would drop onHistory. The rejection is already shown inline via save.isError (alert row + Couldn't save status); the catch only stops navigation to history

### WDOC-18: `DocumentView` switches on a `layout` prop where two components would be clearer
- Severity: low
- Files: apps/web/src/documents/document-view.tsx:29-62, apps/web/src/documents/document-view.tsx:64-107
- Problem: `layout: "file" | "canvas"` selects two different trees (a fade-in canvas editor with a skeleton, or a scroll container with a reader fallback), and the file also defines a second component, `CanvasEditor`. This goes against composition-patterns (explicit variants over mode props) and Charlie's one component per file. `DocumentSyncStatus` (`PublishDraftButton`) and `canvas-skeleton` (`SkeletonRow`) also hold extra components.
- Fix: Split into `FileDocumentView` and `CanvasDocumentView` files, which share a small `SourceDocumentView` for the Markdown mode. Move `CanvasEditor` and `PublishDraftButton` into their own files.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/document-typography.spec.ts, canvas-outline.spec.ts
- Status: fixed 7a163045. FileDocumentView/CanvasDocumentView + SourceDocumentView, CanvasEditor, document-editors.ts, canvas-skeleton-row.tsx; classes unchanged

### WDOC-19: The selection toolbar repeats its buttons and hard-codes a coupled width
- Severity: low
- Files: apps/web/src/documents/editor-selection-toolbar.tsx:49-65, apps/web/src/documents/editor-selection-toolbar.tsx:119-172, apps/web/src/documents/editor-selection.ts:30-34, apps/web/src/documents/editor-keydown.ts:26-31
- Problem: Four mark buttons are the same block copied, and `command` is a chain of `if`s on `kind`. `readEditorSelection` clamps with `248` and `40`, which silently depend on the toolbar's `w-62` and height. `editorKeyDown` finds the style trigger with the selector `[aria-label='Text style']`, which ties behaviour to copy.
- Fix: Drive the buttons from a `MARKS` table (`{ kind, label, icon, command, pressed }`) and look up the command there. Export `TOOLBAR_WIDTH` and `TOOLBAR_OFFSET` from the toolbar module for `editor-selection.ts`. Give the trigger a `data-text-style` attribute and select on that.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/design-specs/editor-toolbar.spec.ts
- Status: fixed 32f61fca. MARKS table, TOOLBAR_WIDTH/TOOLBAR_OFFSET exported from the toolbar, Alt+F10 targets [data-text-style]


## WSET: apps/web settings, auth, invites

### WSET-1: `sectionAtPath` resolves /settings/slack-import to the Slack section
- Severity: high
- Files: apps/web/src/settings/settings-sections.ts:139, apps/web/src/settings/settings-sections.ts:76, apps/web/src/settings/settings-sections.ts:106, apps/web/src/components/settings/settings-sidebar.tsx:32, apps/web/src/components/settings/settings-tab-bar.tsx:12, apps/web/src/components/settings/settings-content.tsx:18
- Problem: `sectionAtPath` returns the first entry whose `to` is a prefix of the pathname. `/settings/slack` comes before `/settings/slack-import` in `SETTINGS_ENTRIES`, so the Slack import page reports id `slack`. I confirmed this with `bun -e`: it prints `slack`. As a result, the sidebar highlights "Slack", the mobile section select shows "Slack", and `useEnsureTab(settingsTab("slack"))` points the settings tab at the wrong section.
- Fix: Match on a path segment boundary: `pathname === entry.to || pathname.startsWith(`${entry.to}/`) || pathname.startsWith(`${entry.to}?`)`. Or pick the longest matching `to`. Add `expect(sectionAtPath("/settings/slack-import")?.id).toBe("slack-import")` to the existing test.
- Crosses areas: yes (tabs: `settingsTab` and `useEnsureTab` get the corrected id)
- Risk: low ; Test: apps/web/src/settings/settings-sections.test.ts (add the case)
- Status: fixed 7c74f9e3. sectionAtPath matches on a path segment boundary; test for /settings/slack-import

### WSET-2: Slack import optimistic updates race the 2s/5s polling and never roll back
- Severity: high
- Files: apps/web/src/settings/use-slack-import.ts:62-121, apps/web/src/settings/slack-import-queries.ts:17, apps/web/src/data/mutate.ts:13
- Problem: The `mode` and `channel` mutations patch `importSettingsQuery` in `onMutate`, but they never call `cancelQueries` first. That query polls every 2s while syncing and every 5s while importing, so a refetch already in flight can land after the patch and flip the switch back until `onSettled` refetches again. On error there is no snapshot to restore. The repo already has `optimisticMutation` (`data/mutate.ts`), which cancels, snapshots, rolls back and invalidates; this hook hand-rolls a weaker copy of it.
- Fix: Build both mutations with `optimisticMutation(queryClient, { run, patch, scope: () => importKeys(workspaceId), settle: settled })`, plus a `latestWins` key per workspace. Keep the `refreshDesktopImport` calls in `onSuccess`.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (hook test that a refetch resolving after onMutate doesn't overwrite the patch)
- Status: fixed 500204f7. mode/channel toggles built on optimisticMutation with a per-workspace latestWins key; characterisation test

### WSET-3: Full sync button swallows desktop sign-in and turn-off failures
- Severity: high
- Files: apps/web/src/components/settings/slack/full-sync-section.tsx:32-39
- Problem: `mutationFn` wraps `turnOffFullSync` and `signInToSlack` (both `desktop.invoke` IPC calls) in `.catch(() => undefined)`. A failed IPC call therefore resolves as success: no toast, no log and no inline message, and the spinner just stops. `retry: false` is also redundant, because mutations default to 0 retries.
- Fix: Remove the `.catch` and let the MutationCache toast with Retry (the shared error path every other settings mutation uses). If a user cancel needs to stay silent, map only that IPC rejection to success in `slack-sign-in.ts`. Remove `retry: false`.
- Crosses areas: yes (chat/slack-sign-in.ts if a cancel case must be filtered)
- Risk: low ; Test: needs characterisation test. Local follow-up: a failure now shows the standard error toast (visible only on failure).
- Status: fixed 3e645d7e. Full sync failure now logged (console.error) instead of swallowed; retry:false removed. Showing the standard error toast = needs product decision

### WSET-4: Waitlist "Sign out" leaves an unhandled rejection
- Severity: high
- Files: apps/web/src/components/auth/waitlist.tsx:23, apps/web/src/errors/show-error-toast.ts:41
- Problem: `onClick={() => signOut()}` calls the raw `lib/auth-client` `signOut`, which awaits three network calls. If any of them fails, the rejection goes unhandled and the user sees nothing. Every other sign-out button uses `startSignOut`, which wraps the same call in `attempt` and toasts with Retry.
- Fix: `onClick={startSignOut}`. While here, use the shared `Button` (`variant="outline" size="lg"`) instead of a native `<button className={buttonVariants(...)}>`, and `useSessionUser()` instead of `authClient.useSession()` for the email.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (or e2e waitlist spec)
- Status: fixed f73e66bd. waitlist sign-out rejection caught and logged; shared Button + useSessionUser. Switching to startSignOut (adds a toast on failure) = needs product decision

### WSET-5: Removing a sender rule makes the row vanish, then reappear as "Removed"
- Severity: high
- Files: apps/web/src/settings/use-sender-rules.ts:16-37, apps/web/src/components/settings/senders/sender-rule-row.tsx:54-57
- Problem: `remove` awaits `write`, which awaits `invalidateQueries(senderRulesQuery)` and `refreshMail` (an inbox refetch: `SettingsShell` keeps `inboxQuery` active). Only after that does it add the rule to `removed`. The sender-rules refetch renders first, so the row disappears for the length of the mail refetch, then comes back as a "Removed" row. This is a layout shift the no-layout-shift standard bans. The write is also plain async outside `useMutation`, with the mutation living one level down in the row.
- Fix: In `remove`, call `setRemoved` (add the rule) right after `putSenderOverride` resolves and before invalidating. In `undo`, delete it after the write as now. Better: make `remove`/`undo` `useMutation`s in the hook (`onMutate` updates `removed`, `onError` reverts, `onSettled` invalidates both keys) and pass `isPending`/`isError` per row via `variables`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/sender-rules.test.ts covers row merging; ordering needs characterisation test
- Status: fixed b0c5fcf6. rule marked removed before the rules/mail refetch, so the row no longer vanishes then reappears

### WSET-6: Confirm-dialog actions report the same failure twice (inline and toast)
- Severity: medium
- Files: apps/web/src/settings/use-mailbox-actions.ts:16-20, apps/web/src/components/settings/mailboxes/mailbox-row.tsx:97-99, apps/web/src/settings/use-members.ts:26, apps/web/src/components/settings/members/remove-member-button.tsx:29-31, apps/web/src/components/settings/slack/reset-sidebar-row.tsx:19-25, apps/web/src/components/settings/slack/reset-sidebar-row.tsx:31-33
- Problem: `ConfirmDialog` shows a rejected `onConfirm` inline. The disconnect and remove-member mutations have no `INLINE_ERRORS` meta, so `MutationCache.onError` also toasts. Reset sidebar shows its own inline `isError` copy and also toasts, and its `mutateAsync().catch(() => undefined)` exists only to close the dialog.
- Fix: Add `meta: INLINE_ERRORS` to the disconnect mutation, to a dedicated remove-member mutation (split `remove` out of the shared `toasted` one), and to the reset mutation. Keep the reset `.catch`, or switch to `mutate` and close on `onSettled`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test. Local follow-up: removes a duplicate toast (visible).
- Status: needs product decision. Removing the duplicate toast on disconnect / remove member / reset sidebar (INLINE_ERRORS) changes visible toasts. OK to drop the toast and keep only the inline confirm-dialog error?

### WSET-7: Rows wrap the parent's `mutateAsync` in a second `useMutation`
- Severity: medium
- Files: apps/web/src/components/settings/mailboxes/mailbox-row.tsx:28, apps/web/src/settings/use-mailbox-actions.ts:21-28, apps/web/src/components/settings/members/invitation-row.tsx:19-21, apps/web/src/settings/use-members.ts:26-36, apps/web/src/components/settings/senders/sender-rule-row.tsx:54-57
- Problem: `MailboxRow` and `InvitationRow` create their own `useMutation({ mutationFn: onX })` around a callback that is already a parent mutation's `mutateAsync`. Each failure runs `MutationCache.onError` twice: the same toast id is replaced, and the Retry action re-runs the outer wrapper. Pending state is tracked twice, and the parent mutation's state is unused. `useMemberActions` funnels three different operations through one generic `mutationFn: (run) => run()`, so its `variables` mean nothing.
- Fix: Give each operation one mutation with a typed variable (`reimport(mailboxId)`, `cancelInvite(invitationId)`). Derive per-row pending from `mutation.isPending && mutation.variables === id`, or from `useMutationState({ filters: { mutationKey } })`, the way `SendingHealthSection` derives `postmasterBusy`. Pass rows `pending` plus an `onX: () => void` callback.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test
- Status: fixed 234cd56d. one mutation per action (reimport, cancel invite, change role, remove); rows get a pending flag from useMutationState instead of wrapping mutateAsync in a second useMutation

### WSET-8: Form saves bypass TanStack Query and keep their results in ad hoc state
- Severity: medium
- Files: apps/web/src/settings/use-scheduling-form.ts:17-25, apps/web/src/settings/use-inline-text-form.ts:37-49, apps/web/src/settings/use-invite-form.ts:19-34, apps/web/src/components/settings/organization/organization-section.tsx:64-72, apps/web/src/components/settings/profile/profile-section.tsx:32-35
- Problem: The scheduling save calls `putSchedulingPreferences` inside try/catch and calls `toastAppError` by hand, copying what `MutationCache.onError` already does. The workspace-name and profile-name saves are raw promise chains. `useSaveState` and `useInviteForm` keep the submit outcome in extra `useState` with try/catch beside TanStack Form. The charlie rules ask for TanStack Query for mutations and no ad hoc form state.
- Fix: Wrap each write in `useMutation`: scheduling with `onSuccess: setQueryData`, organization with `onSuccess: invalidate fullOrganizationQuery`, profile with `onSuccess: session.refetch`, invite through the existing `inline` mutation. Each form's `onSubmit` awaits `mutateAsync` and then resets. Derive "saved" from `form.state.isSubmitSuccessful && !isDirty`, and derive "failed" and the invite failure from `mutation.isError` / `mutation.error`. That removes `useSaveState` and the `failure` state.
- Crosses areas: no
- Risk: medium ; Test: apps/web/src/settings/inline-text-form.test.ts (note logic); hook behaviour needs characterisation test
- Status: fixed 1d27b398. inline text, scheduling and invite saves are mutations; useSaveState and invite failure state derive from mutation state (scheduling keeps its form-level retry toast so Retry still resubmits the form)

### WSET-9: The save-button block is duplicated between the scheduling form and the inline text forms
- Severity: medium
- Files: apps/web/src/components/settings/scheduling/scheduling-form.tsx:47-64, apps/web/src/components/settings/inline-text-row.tsx:39-68
- Problem: Both files repeat the same `form.Subscribe` selector (`isDirty`, `isSubmitting`, `canSubmit`) and render `<LeaveGuard unsaved={dirty} />` with `<SaveButton disabled={x || !dirty || !valid} form={id} saving={submitting} />`. `InlineTextSave` is typed to `InlineTextForm` only, so scheduling can't use it.
- Fix: Turn `InlineTextSave` into a generic `FormSaveActions` (`components/settings/form-save-actions.tsx`) that takes any TanStack `FormApi` (or `useFormContext` through `form.AppForm`) and use it in both places.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (or the e2e settings specs)
- Status: fixed a4d287cc. FormSaveActions (any form store) replaces InlineTextSave and the scheduling copy

### WSET-10: `useConnectResult` and `usePermissionResult` are near-identical
- Severity: medium
- Files: apps/web/src/settings/use-connect-result.ts:6-21, apps/web/src/settings/use-permission-result.ts:6-16
- Problem: Both hooks read `error` from the route search, show a toast in a `useEffect`, and then `navigate({ to: ".", search: {}, replace: true })`. Only the route id and the toast builder differ.
- Fix: Write one `useSearchErrorToast(from, toToast, retry?)` in `settings/` and call it with `("/_authed/settings/mailboxes", ({error, capability}) => capability ? permissionToast(error, capability) : connectToast(error), startGmailConnect)` and `("/_authed/settings/sending-health", ({error}) => permissionToast(error, "postmaster"))`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed dfd955dd. useConnectResult + usePermissionResult replaced by useConnectResultToast

### WSET-11: `Notice` empty-state component is copy-pasted
- Severity: medium
- Files: apps/web/src/components/settings/slack-import/slack-import-section.tsx:18-33, apps/web/src/components/settings/slack/full-sync-section.tsx:70-85
- Problem: The same `Notice({ title, description })` wrapper around `EmptyState variant="boxed"` is declared twice. The charlie rules also ask for one component per file.
- Fix: Move it to `components/settings/settings-notice.tsx` (`SettingsNotice`) and import it in both sections.
- Crosses areas: no
- Risk: low ; Test: none needed (pure markup)
- Status: fixed 2585bc6b. SettingsNotice shared by Slack and Slack import sections

### WSET-12: `refreshDesktopImport` duplicates the chat module, and the sync-end effect copies `settled`
- Severity: medium
- Files: apps/web/src/settings/use-slack-import.ts:30-31, apps/web/src/chat/workspace-arrivals.ts:34, apps/web/src/settings/use-slack-import.ts:67-82
- Problem: `desktop?.invoke("refreshSlackImport", null).catch(...)` is written out in both settings and chat. Inside `useSlackImport`, the `useEffect` that fires when syncing ends loops `importKeys` and invalidates each one, which is exactly what `settled()` already does. The hook is 159 lines and mixes four queries, three mutations, row derivation and the transition effect.
- Fix: Export `refreshSlackImport()` from `chat/` (next to `slack-sign-in.ts`) and use it in both places. In the effect, call `settled().catch(() => undefined)`. Split the hook into `useSlackImportData` (queries, `rows`, `ready`) and `useSlackImportActions` (mutations, after WSET-2).
- Crosses areas: yes (chat)
- Risk: low ; Test: needs characterisation test
- Status: fixed 500204f7. refreshSlackImport exported from chat/slack-sign-in (used by workspace-arrivals too); sync-end effect uses settleImport; hook split into useSlackImportData/useSlackImportActions

### WSET-13: Postmaster verification polls with `setInterval` and writes a ref during render
- Severity: medium
- Files: apps/web/src/components/settings/sending-health/postmaster-setup-row.tsx:22-35
- Problem: The row writes `latest.current = { busy, onSetUp }` on every render (a ref mutation during render, which concurrent React doesn't guarantee to keep), then runs a `window.setInterval` in `useEffect` that fires the setup mutation every 15s. This is hand-rolled polling inside a presentational row. The charlie rules say to barely use `useEffect` and to keep server state in TanStack Query.
- Fix: Move the polling into `useSendingHealthActions` (or a `usePostmasterVerify(domain, verifying)` hook) as a `useQuery({ queryKey: [...sendingHealthQuery.queryKey, domain, "postmaster"], queryFn: () => setUpPostmaster(domain), enabled: verifying, refetchInterval: VERIFY_EVERY_MS })`, writing results through `replaceDomain`. If the poll must stay a mutation, at least assign the ref in a `useLayoutEffect`.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test
- Status: fixed d0b56c1c. ref-during-render replaced with useEffectEvent; moving polling into a useQuery left as is (would change busy/failed semantics)

### WSET-14: Sending-health busy/failed flags are threaded as booleans through three components
- Severity: medium
- Files: apps/web/src/components/settings/sending-health/domain-health-block.tsx:8-26, apps/web/src/components/settings/sending-health/sending-health-section.tsx:36-53, apps/web/src/components/settings/sending-health/sending-health-section.tsx:81-90, apps/web/src/components/settings/sending-health/postmaster-group.tsx:12-22
- Problem: `DomainHealthBlock` takes 8 props (`checking`, `failed`, `postmasterBusy`, `postmasterFailed`, `warmUpBusy`, two callbacks and the health record) only to pass them to `DomainCard`, `WarmUpGroup` and `PostmasterGroup`. The placeholder has to pass five dummies (`NOOP`, `false`). The composition-patterns rules ask for a provider (`state`/`actions`) instead of boolean prop modes.
- Fix: Add a `SendingHealthProvider` exposing `{ state: { checking(domain), failed(domain), postmasterBusy(domain), … }, actions: { setUpPostmaster(domain), setWarmUp(domain, on) } }` from `useSendingHealthActions`. The leaf rows read it with `use()`, `DomainHealthBlock` takes only `health`, and the placeholder renders inside an inert provider.
- Crosses areas: no
- Risk: medium ; Test: apps/web/src/settings/health-view.test.ts covers the view helpers; component wiring needs characterisation test
- Status: fixed 931ae32a. SendingHealthProvider exposes per-domain state/actions; DomainHealthBlock takes only health; placeholder and dev preview use the inert default (one-line change in components/dev preview)

### WSET-15: The dev test-org button hand-rolls HTTP and errors instead of using `lib/api`
- Severity: low
- Files: apps/web/src/components/auth/use-test-org-button.tsx:12-37, apps/web/src/lib/api.ts:45, apps/web/src/lib/api.ts:84
- Problem: It calls raw `fetch`, then `response.json().catch(() => null)` and `throw new Error(...)` by hand, rebuilding what `request` (which throws `ApiError` with the decoded body) and `apiErrorBody` already do. The file is also named `use-…` but exports a component, which reads like a hook.
- Fix: Use `requestJson(Schema.Struct({ redirectTo: … }), DEV_SIGN_IN_PATH, { method: "POST" })`. In the error copy, map `hasStatus(error, 404)` to `SANDBOX_OFF` and `apiErrorBody(Schema.Struct({ error: Schema.String }))` to the server message, falling back to `UNAVAILABLE`. Rename the file to `test-org-button.tsx` and keep the export name.
- Crosses areas: yes (landing imports it)
- Risk: low ; Test: needs characterisation test (dev only)
- Status: fixed d593fae0. test-org button uses request + apiErrorBody/hasStatus; file renamed to test-org-button.tsx (export name kept)

### WSET-16: The invitation header and role label are duplicated
- Severity: low
- Files: apps/web/src/components/invites/accept-invite.tsx:24-34, apps/web/src/components/invites/invitation-details.tsx:32-43, apps/web/src/components/invites/invitation-details.tsx:29, apps/web/src/components/settings/members/invitation-row.tsx:17
- Problem: `ProblemCard` and `InvitationDetails` repeat the same "Invitation" eyebrow, `h1` and description block, with identical classes. `ROLE_LABELS[parseOrganizationRole(invitation.role ?? "member")]` is written twice. `ProblemCard` is also a second component in `accept-invite.tsx`.
- Fix: Extract `InvitationHeading({ title, children })` into `components/invites/invitation-heading.tsx` and an `invitationRoleLabel(role)` helper into `settings/member-access.ts`. Move `ProblemCard` to its own file.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/member-access.test.ts (add the helper case)
- Status: fixed 91ba772a. InvitationHeading, InvitationProblemCard in own file, invitationRoleLabel helper + test

### WSET-17: `settingsSection` throws an ad hoc `Error` for a case the types already rule out
- Severity: low
- Files: apps/web/src/settings/settings-sections.ts:127-137
- Problem: `settingsSection(id: SettingsSectionId)` runs a linear `find` and throws `new Error("Unknown settings section")`, which can't happen for a typed id. `settingsEntry` then calls it again as a fallback.
- Fix: Build `SETTINGS_BY_ID = Object.fromEntries(SETTINGS_ENTRIES.map(e => [e.id, e])) as Record<SettingsSectionId, SettingsEntry>` once. `settingsSection = (id) => SETTINGS_BY_ID[id]`, and `settingsEntry = (id: string) => SETTINGS_ENTRIES.find(...) ?? SETTINGS_BY_ID.profile`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/settings-sections.test.ts
- Status: fixed 7c74f9e3. settingsSection reads a typed record; no ad hoc throw

### WSET-18: The shared `OptionSelect` lives in the scheduling folder
- Severity: low
- Files: apps/web/src/components/settings/scheduling/option-select.tsx:1, apps/web/src/components/settings/appearance/appearance-section.tsx:7, apps/web/src/components/settings/appearance/chat-appearance-card.tsx:8, apps/web/src/components/settings/slack-import/slack-import-section.tsx:5, apps/web/src/components/settings/slack-import/channel-import-list.tsx:10
- Problem: Appearance and Slack import use `OptionSelect` as a general settings control, but it sits under `scheduling/`, so those sections import across a feature folder.
- Fix: Move it to `components/settings/option-select.tsx` and update the 5 imports.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 2585bc6b. OptionSelect moved to components/settings/option-select.tsx

### WSET-19: `scheduling-form.tsx` is 229 lines and holds three cards inline
- Severity: low
- Files: apps/web/src/components/settings/scheduling/scheduling-form.tsx:36-229
- Problem: The file is past the 200-line limit. One component holds the save actions, the time zone card, the working hours and focus card, and the meetings card with four near-identical `form.Field` → `HintRow` → `OptionSelect` blocks.
- Fix: Extract `TimeZoneCard`, `WorkingHoursCard` and `MeetingsCard` (each takes `form`). In `MeetingsCard`, map over a `[{ name, title, hint, options }]` table for the three duration selects. Combine with WSET-9.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/scheduling-form.test.ts (logic); markup unchanged
- Status: fixed ffbb2b2f. TimeZoneCard, WorkingHoursCard, MeetingsCard extracted; duration selects driven by a table

### WSET-20: The domain choice rule is written twice
- Severity: low
- Files: apps/web/src/settings/domain-join.ts:21, apps/web/src/settings/brand-refresh.ts:3-6
- Problem: `settings.autoJoinDomain ?? settings.eligibleDomain` is inlined in `domainJoinView`, even though `brandDomain` already names that rule.
- Fix: Rename `brandDomain` to `organizationDomain` (or keep the name) and call it from `domainJoinView`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/domain-join.test.ts, brand-refresh.test.ts
- Status: fixed 17600a48. domainJoinView uses brandDomain

### WSET-21: `timeZoneOptions` casts unvalidated strings to the branded `TimeZone`
- Severity: low
- Files: apps/web/src/settings/scheduling-form.ts:140-143
- Problem: `as TimeZone[]` casts `Intl.supportedValuesOf("timeZone")` strings to the branded schema type without running the `isIanaTimeZone` filter. A zone the runtime lists but the schema rejects would reach `putSchedulingPreferences` and fail server-side.
- Fix: `.filter(Schema.is(TimeZone))` in place of the cast. The type then narrows on its own.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/scheduling-form.test.ts (add a case)
- Status: fixed af5b345d. timeZoneOptions filters with Schema.is(TimeZone); test added

### WSET-22: The re-import eligibility rule sits in the component as an untyped string set
- Severity: low
- Files: apps/web/src/components/settings/mailboxes/mailbox-row.tsx:14, apps/web/src/components/settings/mailboxes/mailbox-row.tsx:49, apps/web/src/settings/mailbox-row.ts:6-38
- Problem: `REIMPORTABLE = new Set(["Live", "Backfilling", "Degraded"])` is a `Set<string>`, so a typo or a renamed status won't fail typecheck. The rule also bypasses `mailboxRowView`, which already derives `canDisconnect` and `canReconnect`.
- Fix: Add `canReimport` to `MailboxRowView`, built from a `ReadonlySet<ConnectedMailbox["status"]>` in `mailbox-row.ts`, and read `view.canReimport` in the row.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/settings/mailbox-row.test.ts (add cases)
- Status: fixed d14f64e7. canReimport on MailboxRowView, checked against MailAccountStatusTag literals; tests

### WSET-23: Channel import view helpers sit in the component file without tests
- Severity: low
- Files: apps/web/src/components/settings/slack-import/channel-import-list.tsx:25-79
- Problem: `count`, `describe`, `emptyMessage` and `matches` are pure view logic in a 160-line component. The repo's pattern keeps view models in `settings/*-row.ts` with tests (`slack-import-rows.ts` exists). `count` also hand-rolls pluralisation, which `@avazal/ui/lib/plural` already provides.
- Fix: Move them to `settings/slack-import-rows.ts` (or `channel-import-view.ts`) and test them there. Build `count` on `pluralForm`, keeping `toLocaleString`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (move the existing component test assertions)
- Status: fixed 0fd7b80d. channel import helpers moved to settings/channel-import-view.ts with tests; count uses pluralForm

### WSET-24: The "invalidate X then refreshMail" pair is repeated
- Severity: low
- Files: apps/web/src/settings/use-mailbox-actions.ts:11-15, apps/web/src/settings/use-sender-rules.ts:21-24
- Problem: Both hooks write `Promise.all([queryClient.invalidateQueries({ queryKey }), refreshMail(queryClient)])`.
- Fix: Add `refreshMailAnd(queryClient, queryKey)` next to `refreshMail` in `mail/mail-queries.ts`, or give `refreshMail` an optional extra key, and use it in both.
- Crosses areas: yes (mail)
- Risk: low ; Test: none needed
- Status: fixed b0c5fcf6. settings/refresh-with-mail.ts shared by sender rules and mailbox actions


## WSH: apps/web shell, routes, lib, data, command menu

### WSH-1: Device cache keeps writing after sign-out wipes it
- Severity: high
- Files: apps/web/src/data/device-cache/persist.ts:82, apps/web/src/data/device-cache/persist.ts:96, apps/web/src/data/device-cache/persist.ts:99, apps/web/src/data/device-cache/persist.ts:114, apps/web/src/data/device-cache/open-device-cache.ts:19, apps/web/src/data/device-cache/device-key.ts:26, apps/web/src/lib/auth-client.ts:136, apps/web/src/lib/get-session.ts:102
- Problem: `keepDeviceCache` returns a stop function, but `openDeviceCache` throws it away, so nothing can stop the saver. `signOut`, `signOutAll` and `confirmRemembered` call `wipeDeviceCache()` and then navigate. Two things can still write a new `cache:<userId>` snapshot after the wipe: the 2 s debounce timer, and the `visibilitychange → hidden` handler that fires as the page unloads. On the web, the wipe also deletes the stored `"key"` entry, but the module-level `key` promise keeps the old CryptoKey. Any later save is sealed with a key that no longer exists, which leaves undecryptable data behind. On desktop the key persists, so the signed-out user's data can be restored on the next sign-in.
- Fix: In `open-device-cache.ts`, keep the stop function that `keepDeviceCache` returns and export `closeDeviceCache()`, which calls it and resets `opened`. Add `forgetDeviceKey()` to `device-key.ts` (it sets `key = null`). Make `wipeDeviceCache` (or `forgetDevice` in auth-client) call `closeDeviceCache()` and `forgetDeviceKey()` before `clearEntries()`. Use the same path in `confirmRemembered`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (persist.test.ts covers only snapshot/hydrate). Add a test that a query success after `wipeDeviceCache()` writes no entry.
- Status: fixed 7cfde0fc. wipeDeviceCache (now in open-device-cache) stops the saver, forgets the web key and drops an in-flight save; test proves no entry is written after wipe

### WSH-2: Signing out of one account can sign out every account when listing fails
- Severity: high
- Files: apps/web/src/lib/auth-client.ts:147, apps/web/src/lib/auth-client.ts:150
- Problem: `signOut` calls `listDeviceSessions().catch(() => [])`. If listing fails, `hasOtherAccount([], id)` is false, so the code calls `authClient.signOut()`. The better-auth multi-session plugin's `/sign-out` hook deletes every multi-session token (multi-session/index.mjs:192-209). A transient error therefore silently turns "sign out of this account" into "sign out of all accounts".
- Fix: Remove the `.catch(() => [])` so the failure reaches `startSignOut` (`attempt`), which shows the error toast with a retry. Alternatively, on a listing failure, always call `multiSession.revoke({ sessionToken: current.session.token })`, which never touches other accounts.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (stub `listDeviceSessions` to reject and assert `signOut` is not called)
- Status: fixed e734f5a3. a failed device-session listing revokes only the current session instead of signing out every account; signOutAccount tests

### WSH-3: Recent "Files" home and "Settings" places are filed under the Email filter
- Severity: high
- Files: apps/web/src/command-menu/use-recent-places-source.tsx:24, apps/web/src/command-menu/use-recent-places-source.tsx:47, apps/web/src/tabs/tab-model.ts:299
- Problem: `appOf` falls back to `"mail"` for every place that is not chat, calendar or document. `home:files` and settings places are recorded as recent places (`tab-strip.tsx` `recordRecentPlace`). With the command menu filtered to Files they do not appear, and with it filtered to Email they do. `tabGroup` in tab-model already classifies these tabs correctly (Files and Settings), so there are two classifiers that disagree.
- Fix: Derive `appOf` from `tabGroup` with a `TabGroup → RailSpace | undefined` map (Chat→chat, Mail→mail, Calendar→calendar, Files→files, Settings→undefined), then delete the local branch logic. This changes which rows show under the Email and Files filters, so confirm with the board owner first.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (command-sources.test.ts has no app classification case)
- Status: needs product decision. Recent "Files" home and Settings places show under the command menu's Email filter, not Files. Should Files home move to the Files filter and Settings places show only under "All" (matching tabGroup)? Fix ready: derive appOf from tabGroup.

### WSH-4: Desktop notify call has no rejection handler
- Severity: medium
- Files: apps/web/src/lib/use-desktop-attention.ts:20
- Problem: `desktop.invoke("notify", …)` returns a Promise and is neither awaited nor caught. An IPC failure becomes an unhandled rejection in the renderer. Every other `invoke` in this area ends with `.catch(() => undefined)`.
- Fix: Add `.catch(() => undefined)` to match `use-desktop-badge.ts:26` and `use-desktop-update.ts:14`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/lib/use-desktop-attention.test.ts (copy only); add a rejecting-bridge case
- Status: fixed b403acc9. desktop notify invoke caught

### WSH-5: Tab-to-route mapping is written three times, with different "already here" checks
- Severity: medium
- Files: apps/web/src/tabs/use-open-tab.ts:24, apps/web/src/tabs/use-open-tab.ts:57, apps/web/src/tabs/use-tab-href.ts:16, apps/web/src/components/tabs/tab-view.tsx:83, apps/web/src/components/tabs/tab-view.tsx:142, apps/web/src/components/tabs/tab-view.tsx:199, apps/web/src/components/tabs/tab-view.tsx:213
- Problem: `useOpenTab` (navigate), `useTabHref` (buildLocation) and `useTabView` (`<Link>` per tab) each branch over all seven tab kinds to produce the same `{to, search}`. They also detect "here" differently: `pathname === "/chat" || "/dev/chat"`, `endsWith("/chat")`, and `pathname === "/"` versus `"/" || "/dev/mail"`. Adding a tab kind means editing three switches, and they already disagree on dev routes.
- Fix: Add `tabs/tab-location.ts` exporting `tabLocation(tab): { to, search }` for the fixed cases (settings, document, files home, chat, calendar, section, thread, mail home), plus one `useTabHere()` hook for the chat and mail "here" checks. `useTabHref` becomes `router.buildLocation(tabLocation(tab)).href`, keeping the blank and chat-home special cases. `useOpenTab` becomes `navigate(tabLocation(tab))` with the here overrides. `tab-view` links render `<Link {...props} {...tabLocation(tab)} />`, except section and thread tabs, which keep `MailLink`.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (snapshot `useTabHref` for each tab kind before refactoring)
- Status: fixed c79e53ae. tabs/tab-location.ts maps each tab kind to its route for useTabHref, useOpenTab and tab-view links; chat already-here is one isChatPath. Mail already-here checks left as they were ("/" vs "/" or "/dev/mail") to avoid changing /dev/mail. Added the src/testing/render-hook.tsx happy-dom harness and a snapshot characterisation test, taken before the refactor

### WSH-6: Session and access responses are decoded by hand, and get-session has no tests
- Severity: medium
- Files: apps/web/src/lib/get-session.ts:24, apps/web/src/lib/get-session.ts:42, apps/web/src/lib/get-session.ts:54
- Problem: `userIdOf` and `isAccessPending` hand-roll `typeof`/`in` checks on `/api/auth/get-session` and `/v1/access` bodies, even though `AccessPending` already exists in `@avazal/schema/errors`. `sessionOf` calls `await response.json()` with no guard, so a 200 response that is not JSON rejects. On the remembered-user path that rejection is swallowed by `confirmRemembered(...).catch(() => undefined)`. This module decides signed-in, waitlisted or signed-out on every load, and nothing tests it.
- Fix: Decode with `Schema.decodeUnknownOption(Schema.Struct({ user: Schema.Struct({ id: Schema.String }) }))` and `Schema.is(AccessPending)`. Parse JSON via `response.json().catch(() => null)`, as `accessOf` already does. Extract `sessionOf` and `accessOf` into a pure `session-state.ts` and test them with stubbed Responses (502, 401, 200 with no user, 403 AccessPending, 200).
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 96799b06. session-state.ts decodes session/AccessPending with Schema; non-JSON session body reads as unreachable (was an uncaught rejection); tests for 502/401/no user/non-JSON/403 AccessPending/200

### WSH-7: Desktop handoff trusts the `/oauth2/link` response type and then navigates to it
- Severity: medium
- Files: apps/web/src/components/desktop/handoff-client.ts:40
- Problem: `handoffClient.$fetch<{ url: string }>` is a type assertion on an HTTP response. The result goes straight into `window.location.assign(url)`. `auth-client.ts` already decodes the parallel link-ticket response with Schema (`LinkTicket`), but this path does not.
- Fix: Define `const LinkRedirect = Schema.Struct({ url: Schema.String })`, decode the `unwrap(...)` result with `Schema.decodeUnknownPromise(LinkRedirect)`, and then assign.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed c6938326. /oauth2/link response decoded with Schema before navigating

### WSH-8: `startLinkHop` re-implements `requestJson` and loses the error status
- Severity: medium
- Files: apps/web/src/lib/auth-client.ts:92, apps/web/src/lib/auth-client.ts:106
- Problem: It uses a raw `fetch` plus a manual JSON body and `throw new Error("Could not start linking.")`, which duplicates `request`, `requestJson` and `jsonBody` from `lib/api.ts`. The generic Error drops the status, `_tag` and trace id, so `toAppError` always maps a 401, 429 or 5xx here to `Unknown` ("Something went wrong") instead of the right copy and action.
- Fix: Replace the body with `requestJson(LinkTicket, LINK_TICKET_PATH, jsonBody("POST", {...}))`. Same-origin credentials are the default, so `credentials: "include"` is not needed. Keep the `window.location.assign`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: needs product decision. Using requestJson in startLinkHop makes a failed link-ticket request show the status-specific toast (sign in again on 401, rate limit on 429, server copy on 5xx) instead of "Something went wrong". Should it?

### WSH-9: Chat attention rule is duplicated between the dock badge and the tab indicator
- Severity: medium
- Files: apps/web/src/lib/desktop-badge.ts:15, apps/web/src/tabs/tab-indicator.ts:20
- Problem: `rowAttention` (muted → 0, direct → max(unread, mentions), otherwise mentions) is a copy of the numeric part of `chatIndicator`. If one changes, the dock badge and the tab badge will disagree.
- Fix: Export `chatAttention(row: ChatUnread)` from `tab-indicator.ts` and write `chatIndicator` as `countIndicator(chatAttention(row)) ?? unreadIndicator(!row.muted && row.unread > 0)`. This is equivalent for every row. In `desktop-badge.ts`, map `SidebarRow` with the existing `unreadOf` (move it beside `chatAttention`) and sum `chatAttention`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/tabs/tab-indicator.test.ts, apps/web/src/lib/desktop-badge.test.ts
- Status: fixed dfc3b184. chatAttention/chatUnreadOf shared by tab indicator and dock badge; test

### WSH-10: Inbox cache data is cast in three places, and key-prefix matching is written by hand
- Severity: medium
- Files: apps/web/src/lib/desktop-badge.ts:33, apps/web/src/lib/desktop-badge.ts:48, apps/web/src/search/object-index.ts:64, apps/web/src/search/object-index.ts:75, apps/web/src/mail/cached-thread-row.ts:17
- Problem: Each file does `findAll({ queryKey: INBOX_KEY })` and then `state.data as InboxPage`. `affectsBadge` compares `queryKey[0]` and `[1]` by hand, and `object-index` has its own `startsWith`, even though TanStack exports `partialMatchKey` and `mail-queries` already exports `isMailKey`.
- Fix: Add `inboxQueries(cache)` to `mail/mail-queries.ts`, returning `Query<InboxPage>[]` (the one typed cast lives there), and use it in all three places. Replace `affectsBadge`'s inbox check and `object-index`'s `startsWith` with `partialMatchKey(key, prefix)`.
- Crosses areas: yes (mail: cached-thread-row.ts, mail-queries.ts)
- Risk: low ; Test: apps/web/src/lib/desktop-badge.test.ts, apps/web/src/search/object-index.test.ts
- Status: fixed fb634bf9. inboxQueries helper in mail-queries; partialMatchKey in desktop-badge and object-index

### WSH-11: The global query client imports chat feature modules
- Severity: medium
- Files: apps/web/src/lib/query-client.ts:7, apps/web/src/lib/query-client.ts:9, apps/web/src/lib/query-client.ts:61, apps/web/src/lib/query-client.ts:83
- Problem: `lib/query-client.ts` is shared infrastructure, but it imports `isWorkspaceScopedKey` and `workspacesQuery` from chat and `unconfirmedWrite` from the chat composer, and branches on them. Every feature-specific error rule then has to edit the global client.
- Fix: Extend `ErrorMeta` in `error-policy.ts` with `onNotFound?: (client) => void` and `unconfirmed?: (error) => string | null`, have the global handlers call `meta.onNotFound` and `meta.unconfirmed` generically, and set those meta fields in the chat query factories and the composer mutation. After that, `query-client.ts` imports nothing from `@/chat`.
- Crosses areas: yes (chat: chat-queries.ts, composer/send-failure.ts)
- Risk: medium ; Test: needs characterisation test (NotFound on a workspace-scoped key invalidates workspaces; an unconfirmed send shows the unconfirmed toast)
- Status: deferred. crosses WCH: needs onNotFound/unconfirmed meta on every workspace-scoped chat query factory and the composer mutation

### WSH-12: The /files loader re-warms every document on each in-route navigation
- Severity: medium
- Files: apps/web/src/routes/_authed/files.tsx:19, apps/web/src/routes/_authed/settings.tsx:8
- Problem: The route has no `loaderDeps` and no `cause` guard, so the loader runs again on every `/files` search change (each document click). Each run calls `fetchQuery(documentsQuery())`, whose staleTime is 0 so it always refetches, and then prefetches every file. Selecting a document therefore triggers one list request plus up to N document requests. The settings route already guards with `cause !== "stay"`.
- Fix: Add `cause` to the loader arguments and warm only when `context.session === "signedIn" && cause !== "stay"`, copying `settings.tsx`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (or verify the request count in the files e2e)
- Status: fixed d161b524. /files loader skips cause "stay"

### WSH-13: tab-store's blank-tab, filling and pending state machine has no tests
- Severity: medium
- Files: apps/web/src/tabs/tab-store.ts:20, apps/web/src/tabs/tab-store.ts:47, apps/web/src/tabs/tab-store.ts:80, apps/web/src/tabs/tab-store.ts:100, apps/web/src/tabs/tab-store.ts:111
- Problem: Six module-level mutable variables (`cache`, `persisting`, `pending`, `filling`, `current`, plus two stores) drive `place`, `fillBlankTab`, `dropUnfilledBlank` (via `setTimeout(…, 0)` after `onResolved`) and `rememberTab`'s swap. `tab-model.test.ts` covers only the pure list functions, so the order-dependent store logic is untested.
- Fix: Add `tab-store.test.ts` covering: blank shown → navigate → filled; blank shown → navigate to an already-open tab → blank dropped; `replaceTabOnOpen` swap; `forgetTab` on the current tab sets dismissed. Use a stubbed `localStorage` and `afterNavigate` with fake timers.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed e9ca3833. tab-store.test.tsx: blank fill, blank drop, swap, forget-current dismiss

### WSH-14: Error-copy-to-toast mapping is repeated four times
- Severity: low
- Files: apps/web/src/errors/connect-copy.ts:64, apps/web/src/errors/connect-copy.ts:82, apps/web/src/errors/connect-copy.ts:119, apps/web/src/errors/connect-copy.ts:156
- Problem: `permissionToast`, `connectToast`, `signInToast` and `chatConnectToast` each build `{ id, title, description ?? null, details: null, action ?? null }` from an `ErrorCopy`. The `Object.hasOwn(MAP, code) ? MAP[code] : undefined` lookup also appears twice.
- Fix: Add `const toastOf = (id: string, copy: ErrorCopy): ErrorToast` and `const lookup = (map, code) => (Object.hasOwn(map, code) ? map[code] : undefined)`, and use them in all four builders.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/errors/connect-copy.test.ts
- Status: fixed 4ebe73e0. toastOf + lookup

### WSH-15: Files command source mounts the full `useTabView` just to get a constant icon
- Severity: low
- Files: apps/web/src/command-menu/use-file-places-source.tsx:15, apps/web/src/command-menu/use-file-places-source.tsx:39
- Problem: `useTabView()` subscribes to workspaces and sidebars for every workspace, adds a mail cache-version subscription, and creates two mutation hooks. This source mounts for the whole authed session, and the only thing it uses is `viewOf(tab).mark`, which is always `<FileTextIcon />` for a DocumentTab.
- Fix: Use `<TabMarkIcon mark={<FileTextIcon />} />` directly and drop the `useTabView` import.
- Crosses areas: no
- Risk: low ; Test: existing e2e command menu coverage
- Status: fixed 6c4b51cb. FileTextIcon used directly, useTabView dropped

### WSH-16: `//` comments in the image proxy handler
- Severity: low
- Files: apps/web/src/server/image-proxy.ts:4
- Problem: Two `//` line comments break the repo's no-`//` rule.
- Fix: Turn them into a single `/* */` comment of at most two lines that keeps the reason (Nitro dev serves `Sec-Fetch-Dest: image` as static assets unless a route claims it).
- Crosses areas: no
- Risk: low ; Test: n/a
- Status: fixed 38bf7bd8. block comment

### WSH-17: Type re-export from app-rail
- Severity: low
- Files: apps/web/src/components/shell/app-rail.tsx:22, apps/web/src/components/chat/chat-rail.tsx:12
- Problem: `export type { RailSpace, RailUnread } from "@/components/shell/rail-spaces"` is a re-export, which the repo bans. Only `chat-rail.tsx` uses it, for `RailUnread`.
- Fix: Import `RailUnread` from `@/components/shell/rail-spaces` in chat-rail.tsx and delete the re-export.
- Crosses areas: yes (chat: chat-rail.tsx)
- Risk: low ; Test: typecheck
- Status: fixed db383fcd. re-export removed

### WSH-18: Dead `always` prop on CommandMenuEnterKey
- Severity: low
- Files: apps/web/src/components/shell/command-menu-enter-key.tsx:5, apps/web/src/components/shell/command-menu-row.tsx:34, apps/web/src/components/shell/command-menu-search-row.tsx:40
- Problem: No caller passes `always`. It is an unused boolean mode prop.
- Fix: Remove the prop and keep the `hidden group-data-[selected=true]/command-item:flex` class unconditionally.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 19ebb5c5. always prop removed

### WSH-19: Tab-model aliases that do nothing, and a misleading schema name
- Severity: low
- Files: apps/web/src/tabs/tab-model.ts:84, apps/web/src/tabs/tab-model.ts:90, apps/web/src/tabs/tab-model.ts:92, apps/web/src/components/tabs/tab-overflow-menu.tsx:46
- Problem: `MenuTab` is an alias of `OpenTab`, and `menuTabs` is the identity function. `ThreadTabs` is `Schema.Array(OpenTab)` and holds every tab kind, not threads.
- Fix: Replace `MenuTab` with `OpenTab` everywhere (tab-model guards, tab-view, use-open-tab), delete `menuTabs` and its test, use `tabs` directly in tab-overflow-menu, and rename `ThreadTabs` to `OpenTabs`. The storage key is unchanged.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/tabs/tab-model.test.ts
- Status: fixed db09b14b. MenuTab/menuTabs removed, ThreadTabs -> OpenTabs (storage key unchanged)

### WSH-20: Two `inApp` helpers with different meanings, and a duplicated de-dup loop
- Severity: low
- Files: apps/web/src/command-menu/command-menu-view.ts:37, apps/web/src/command-menu/command-menu-view.ts:56, apps/web/src/command-menu/command-menu-view.ts:100, apps/web/src/command-menu/command-sources.ts:47
- Problem: `inApp` in command-menu-view filters items to an app, while `inApp` in command-sources stamps an app onto items. `withoutRepeats` and `rankedMatches` each re-implement the same `seen`-set filter by `item.key`.
- Fix: Rename them to `filterToApp` and `tagWithApp`, and extract `const firstByKey = () => { const seen = new Set<string>(); return (item) => !seen.has(item.key) && (seen.add(item.key), true); }` (written as a two-statement arrow) for both filters.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/command-menu/command-menu-view.test.ts
- Status: fixed ae78c7c9. filterToApp / tagWithApp / firstByKey

### WSH-21: `pressedLink` re-implements `isPlainClick`
- Severity: low
- Files: apps/web/src/lib/press-navigation.ts:20, apps/web/src/lib/plain-click.ts:3
- Problem: The `button !== 0 || metaKey || ctrlKey || shiftKey || altKey` check is exactly `!isPlainClick(event)`.
- Fix: Use `!isPlainClick(event) || event.defaultPrevented || …` and drop the local `PRIMARY_BUTTON` constant.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/lib/press-navigation.test.ts
- Status: fixed c2c5783e. isPlainClick

### WSH-22: Hand-written pluralisation duplicates `plural`
- Severity: low
- Files: apps/web/src/components/new-tab/recent-place-card.tsx:99
- Problem: `` `${count} ${count === 1 ? "message" : "messages"}` `` copies `plural(count, "message")` from `@avazal/ui/lib/plural`, which `view-meta.tsx` already uses.
- Fix: Use `plural(count, "message")`.
- Crosses areas: no
- Risk: low ; Test: n/a
- Status: fixed f8b08dbf. plural

### WSH-23: Three copies of the SVG glyph factory, several with identical paths
- Severity: low
- Files: apps/web/src/components/shell/account-menu-icons.tsx:5, apps/web/src/components/shell/command-menu-glyphs.tsx:5, apps/web/src/components/tabs/tab-icons.tsx:5
- Problem: Each file defines its own `STROKE`/`ROUND` constant and `glyph` factory. Several paths are the same in two files: `BellMark` and `AccountBellIcon`, `HashMark` and `MenuChannelGlyph`, `EnvelopeMark` and `MenuMailGlyph`, `FindGlyph` and `MenuSearchGlyph`.
- Fix: Add one `strokeGlyph({ paths | children, size, strokeWidth })` factory in `components/shell/stroke-glyph.tsx` and use it in all three files. Keep each export's current size and stroke width so the rendered pixels do not change. Path strings can then be shared constants.
- Crosses areas: no
- Risk: low ; Test: design parity (`bun run design:parity`)
- Status: fixed 935ff280. shared strokeGlyph + ROUND_STROKE; paths, sizes, widths unchanged (identical-path constants not shared: attribute sets differ slightly)

### WSH-24: Inline className template literals instead of `cn`
- Severity: low
- Files: apps/web/src/components/shell/account-title-menu.tsx:24, apps/web/src/components/shell/app-rail.tsx:77, apps/web/src/components/shell/rail-plus-button.tsx:18, apps/web/src/components/new-tab/document-preview.tsx:30, apps/web/src/components/new-tab/mail-preview.tsx:16, apps/web/src/components/tabs/tab-slot.tsx:28
- Problem: JSX `className={`… ${FOCUS_RING} …`}` and `` `${PREVIEW} gap-1.5` `` break the charlie rule ("no manual className string concatenation when cn is available"). The sibling `chat-preview.tsx` and `place-preview.tsx` already use `cn(PREVIEW, …)`.
- Fix: Rewrite each as `cn("…", FOCUS_RING, "…")` or `cn(PREVIEW, "gap-1.5")`. The class set is unchanged.
- Crosses areas: no
- Risk: low ; Test: n/a
- Status: fixed e865804c. cn in 6 files

### WSH-25: The `/api/$` proxy handles only GET and POST
- Severity: low
- Files: apps/web/src/routes/api/$.ts:5, apps/web/src/lib/server/proxy.ts:11
- Problem: `/v1/$` uses `apiProxyHandlers`, which covers GET, POST, PUT, PATCH and DELETE, and has a test for it. `/api/$` hand-lists `{ GET, POST }`. Any future better-auth endpoint on another method would 405 at the web edge.
- Fix: Use `server: { handlers: apiProxyHandlers }` in `routes/api/$.ts`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/lib/server/proxy.test.ts
- Status: fixed f37100e5. /api/$ uses apiProxyHandlers

### WSH-26: Ad hoc Error subclasses for API and auth failures
- Severity: low
- Files: apps/web/src/lib/api.ts:5, apps/web/src/lib/auth-client.ts:169
- Problem: `ApiError` and `AuthRequestError` are hand-written `Error` subclasses, which the code standards tell you to replace with `Data.TaggedError`.
- Fix: Redefine them as `class ApiError extends Data.TaggedError("ApiError")<{ path; status; body; traceId }>` and `AuthRequestError` the same way, keeping the constructor call sites through a small `apiError(path, status, body, traceId)` factory. `instanceof` checks in app-error, invitation-problem and use-invite-form keep working.
- Crosses areas: yes (settings: invitation-problem.ts, use-invite-form.ts)
- Risk: low ; Test: apps/web/src/errors/app-error.test.ts
- Status: fixed 6545b343. ApiError and AuthRequestError are Data.TaggedError with positional constructors kept, so call sites and instanceof checks are unchanged

### WSH-27: Files that mix responsibilities and exceed the size target
- Severity: low
- Files: apps/web/src/tabs/tab-model.ts:1, apps/web/src/components/tabs/tab-view.tsx:1, apps/web/src/lib/auth-client.ts:1, apps/web/src/errors/app-error.ts:1
- Problem: Each file is over 200 lines and has more than one reason to change. `tab-model.ts` (313 lines) holds tab schemas, list operations (open, fill, close, replace, step), strip geometry (`TAB_MIN_WIDTH`, `tabCapacity`, `shownRange`) and grouping. `tab-view.tsx` (268) holds per-kind view builders plus a hook that runs queries and mutations. `auth-client.ts` (201) creates the client and also handles provider linking, account switching and sign-out, plus `unwrap`/`AuthRequestError`. `app-error.ts` (244) holds the AppError schema, the known-body decoder and the status mapping.
- Fix: Split `tab-model.ts` into `tab-schema.ts`, `tab-list.ts` and `tab-layout.ts`. Move `tab-view.tsx`'s pure `*View` builders into `tab-views.tsx` and leave `useTabView` in place. Split `auth-client.ts` into `auth-client.ts` (client only), `auth-linking.ts`, `auth-session-actions.ts` and `auth-result.ts`. Move `fromStatus` and `BY_STATUS` in `app-error.ts` into `app-error-status.ts`. Do this after WSH-5 and WSH-19.
- Crosses areas: no
- Risk: low ; Test: tab-model.test.ts, app-error.test.ts
- Status: deferred. splitting tab-model, tab-view, auth-client, app-error moves large shared lib files other areas are editing; do after WSH-5

### WSH-28: Same inbox-views query block in two command sources
- Severity: low
- Files: apps/web/src/command-menu/use-mail-places-source.tsx:20, apps/web/src/command-menu/use-object-places-source.tsx:32
- Problem: Both sources build `useQueries({ queries: SEARCHED_VIEWS.map((view) => ({ ...inboxQuery(view), enabled: wanted })), combine })` and differ only in `combine`.
- Fix: Add `useSearchedViews(combine)` to `mail/command-menu-items.ts`; it reads `useCommandMenuWanted()` and wraps the `useQueries` call. Use it in both sources.
- Crosses areas: yes (mail: command-menu-items.ts)
- Risk: low ; Test: existing command menu e2e
- Status: fixed 392aaa0b. useListedViews in command-menu (kept out of the pure mail/command-menu-items module)

### WSH-29: Caret version ranges in apps/web devDependencies
- Severity: low
- Files: apps/web/package.json:70, apps/web/package.json:80, apps/web/package.json:82
- Problem: `@types/pngjs ^6.0.5`, `pixelmatch ^8.0.0` and `pngjs ^7.0.0` are the only caret ranges in any workspace package.json. Everything else uses `catalog:` or exact pins.
- Fix: Pin the currently resolved versions exactly, or move them into the root catalog and reference them with `catalog:`.
- Crosses areas: no
- Risk: low ; Test: `bun install --frozen-lockfile`
- Status: fixed 2d30d673. exact pins


## WDEV: apps/web dev previews

### WDEV-1: Dialog preview hard-codes confirm copy that has drifted from production
- Severity: medium
- Files: apps/web/src/components/dev/chat-dialog-preview.tsx:94, apps/web/src/components/dev/chat-dialog-preview.tsx:104, apps/web/src/components/dev/chat-dialog-preview.tsx:114, apps/web/src/chat/channel-copy.ts:12, apps/web/src/chat/channel-copy.ts:25, apps/web/src/components/chat/workspace-menu.tsx:223
- Problem: The `leave`, `archive` and `disconnect` scenes pass literal titles and descriptions to `ChannelConfirmDialog`. Production builds this copy with `leaveCopy` and `archiveCopy`, and the strings no longer match. For example, the preview says "You'll need an invitation to rejoin this private channel." where production says "It's private, so you'll need someone to add you back…", and the archive text differs too. Production also renders disconnect with `ConfirmDialog` and a templated provider name, not `ChannelConfirmDialog`. The `/dev/chat?dialog=` previews used for Paper QA therefore show copy and a component that users never see. The `slack-connect` case also builds a second, full board just to read one workspace (`chatBoard(new Date("2026-10-29T12:00:00Z"))`, line 58).
- Fix: For `leave` and `archive`, spread `leaveCopy(conversation, "Slack")` and `archiveCopy(conversation)` into `ChannelConfirmDialog`, the same way `channel-dialogs-host.tsx` does. Extract the disconnect `ConfirmDialog` from `workspace-menu.tsx:223` into a `DisconnectWorkspaceDialog({ workspace, onClose, onConfirm })`, use it in both places, and render it in the `disconnect` scene. In `slack-connect`, get the workspace from `useChatDirectory()`/the fixture connection, or from one shared fixture board (see WDEV-5).
- Crosses areas: yes (apps/web chat components: workspace-menu)
- Risk: low ; Test: apps/web/src/chat/channel-copy.test.ts (copy), needs characterisation test for the extracted disconnect dialog
- Status: fixed ebf7f8d8. leave/archive scenes spread leaveCopy/archiveCopy; DisconnectWorkspaceDialog + disconnectCopy (tested) extracted from workspace-menu and rendered in the disconnect scene; slack-connect uses the shared board

### WDEV-2: Sending-health preview re-implements the production section body
- Severity: medium
- Files: apps/web/src/components/dev/sending-health-preview.tsx:20-65, apps/web/src/components/settings/sending-health/sending-health-section.tsx:62-114
- Problem: `SendingHealthPreview` copies `SendingHealthSection` by hand: the placeholder `DomainHealthBlock`, the empty state, the domain list and the `RecheckButton`. It has already drifted. The preview's empty state has no "Connect Gmail" action, and it always shows Recheck even though production hides it when no domain is checkable. Other settings previews (`LabelSettings`, `DraftSettings`) render the real component and feed it a `fixtureQuery`.
- Fix: Split `SendingHealthSection` into a container (`useQuery`, `useSendingHealthActions`, `usePermissionResult`) and a presentational `SendingHealthView({ query: SettingsQuery<readonly DomainHealth[]>, actions })` that holds today's JSX. Then render `<SendingHealthView query={fixtureQuery(state, sendingHealthFixture(state))} actions={NOOP_ACTIONS} />` from the preview and delete the local `Block` and `Body`. Production output does not change.
- Crosses areas: yes (apps/web settings components)
- Risk: low ; Test: apps/web/e2e/specs/09-sending-health.spec.ts, 12-ramp.spec.ts, 14-postmaster.spec.ts
- Status: fixed c6a770a1. SendingHealthSection split into container + SendingHealthView; preview renders the real view

### WDEV-3: Mail inbox and thread fixture logic is duplicated between `mail-fixtures.ts` and `design-preview.ts`
- Severity: medium
- Files: apps/web/src/components/dev/mail-fixtures.ts:38-117, apps/web/src/components/dev/mail-fixtures.ts:187-218, apps/web/src/components/dev/design-preview.ts:55-61, apps/web/src/components/dev/design-preview.ts:179-247, apps/web/src/components/dev/design-preview.ts:270-295
- Problem: `countsOf`, `labelCountsOf`, `inView`, `pageFor`, the mailbox literal and the closed/loading/error/missing/ready `ThreadState` switch are written twice. The copies already differ: the design `inView` handles `tab: "all"` and only the `drafts` folder, while the default one treats every folder as drafts. `design-preview.ts` is 378 lines and mixes page shaping with compose, scheduled, contacts, tabs and device-session data.
- Fix: Add `components/dev/mail-fixture-page.ts` that exports `countsOf`, `labelCountsOf(details, labels)`, `inView(view)` (use the design version, which is a superset; fixture data has no `all` tab rows), `fixtureMailbox(status, sorting?)` and `pageFor(view, details, { mailboxes, labels, rescue })`. Add `threadState(detail, mode, failure)` for the shared switch. Make both `mail-fixtures.ts` and `design-preview.ts` call these. Move the `DESIGN_COMPOSE`, `DESIGN_SCHEDULED`, `DESIGN_CONTACTS`, `DESIGN_TABS` and `DESIGN_DEVICE_SESSIONS` data into `design-side-data.ts` so `design-preview.ts` only shapes the inbox.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/mail/inbox-edits.test.ts, reader-intro.test.ts, command-menu-items.test.ts, use-thread-actions.test.ts, lib/desktop-badge.test.ts (all consume `fixtureInbox`)
- Status: fixed 160422ec. mail-fixture-page.ts (counts, inView superset, mailbox, pageFor, threadState) used by mail-fixtures and design-preview; side data moved to design-side-data.ts

### WDEV-4: Chat surfaces fixture re-creates `@avazal/testing` surfaces with conflicting IDs and content
- Severity: medium
- Files: apps/web/src/components/dev/chat-surfaces-fixture.ts:263-289, apps/web/src/components/dev/chat-surfaces-fixture.ts:338-373, apps/web/src/components/dev/chat-surface-tabs.ts:4-5, packages/testing/src/chat-board-surfaces.ts:16-67, packages/testing/src/chat-board-surfaces.ts:282-317
- Problem: Several fixtures repeat or contradict the shared test data:
  - `CANVAS_HTML` copies `PILOT_PLAN_HTML` (with `thead`/`tbody` and a hostile `<script>` line added), and `FIXTURE_CANVAS` re-states `pilotPlan(now)`.
  - `PILOT_PLAN_ID` re-declares `PILOT_PLAN_FILE.id`.
  - `LAUNCH_TRACKER_ID` is `F0Q4TRACKER`, but the board's shared list file (`LAUNCH_TRACKER_FILE`) is `F0LAUNCHLIST`. `FIXTURE_TASKS` takes its fields and tasks from `launchTracker` under the other ID, so the same "Q4 launch tracker" has two file IDs in `/dev/chat`.
  - `FIXTURE_BOOKMARKS` is a different, hand-written list from `DESIGN_BOOKMARKS`, which the server sandbox serves.
  - The pilot plan also appears a third time as `PILOT_MARKDOWN` in `apps/web/src/documents/files-fixtures.ts`, a production folder that only dev routes import.
- Fix:
  - Build `FIXTURE_CANVAS` as `{ ...pilotPlan(CHAT_FIXTURE_NOW), link: link("docs/T0AUTUMN/F0PILOTPLAN") }`. Keep only the hostile-HTML line as a dev-only addition: `html: pilotPlan(now).html + HOSTILE_LINE`.
  - Replace `PILOT_PLAN_ID` and `LAUNCH_TRACKER_ID` with `PILOT_PLAN_FILE.id` and `LAUNCH_TRACKER_FILE.id`.
  - Seed bookmarks from `DESIGN_BOOKMARKS`, adding any extra dev-only rows.
  - Move `documents/files-fixtures.ts` into `components/dev/`.
- Crosses areas: yes (packages/testing, apps/web/src/documents)
- Risk: low ; Test: apps/web/e2e/specs/20-chat.spec.ts, 18-tab-overflow.spec.ts (dev chat surfaces)
- Status: fixed 3f12032e. FIXTURE_CANVAS from pilotPlan + hostile line; PILOT_PLAN_FILE/LAUNCH_TRACKER_FILE ids; bookmarks from DESIGN_BOOKMARKS + 2 dev rows. Moving documents/files-fixtures.ts deferred (crosses WDOC, documents lands last)

### WDEV-5: The shared chat board is rebuilt in seven modules
- Severity: medium
- Files: apps/web/src/components/dev/chat-fixtures.ts:61, apps/web/src/components/dev/chat-saved-backend.ts:29-30, apps/web/src/components/dev/chat-directory-backend.ts:14-22, apps/web/src/components/dev/chat-search-fixture.ts:20-22, apps/web/src/components/dev/chat-surfaces-fixture.ts:24-25, apps/web/src/components/dev/chat-dialog-preview.tsx:58, apps/web/src/components/dev/chat-people-fixture.ts:42
- Problem: `chatBoard(CHAT_FIXTURE_NOW)` and `fixtureMembers(board)` run at module load in six files. A seventh call uses a different clock (`2026-10-29T12:00:00Z`). `entryOf` (look up a board conversation by id) is written three times (`chat-fixtures.ts:77`, `chat-saved-backend.ts:46`, `chat-directory-backend.ts:19`), and `chat-fixtures.ts` calls `fixtureMembers(board)` four more times inside render paths. Each copy can drift from the board the sidebar renders, as the dialog preview already has.
- Fix: In `chat-fixture-board.ts` (or a new `chat-fixture-store.ts`), export one `FIXTURE_BOARD = chatBoard(CHAT_FIXTURE_NOW)`, `FIXTURE_MEMBERS = fixtureMembers(FIXTURE_BOARD)`, `FIXTURE_CONVERSATIONS` and `boardEntry(conversationId | externalId)`. Import them everywhere and delete the local `board`, `members` and `entryOf` copies. `chat-fixtures.ts` keeps its extended `board`, built as `{ ...FIXTURE_BOARD, conversations: [...] }`.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/chat/composer/*.test.ts (consume chat-fixture-board), e2e 20-chat.spec.ts
- Status: fixed 9c7d26f9. chat-fixture-store.ts (FIXTURE_BOARD/MEMBERS/CONVERSATIONS) + boardEntry; local boards/entryOf removed

### WDEV-6: Fixture `draftSummary` duplicates the server's, with different gap counting
- Severity: medium
- Files: apps/web/src/components/dev/mail-fixture-builders.ts:49-69, packages/ai/src/domain/draft-text.ts:14, packages/ai/src/domain/draft-text.ts:50-75
- Problem: The dev builder rebuilds `ThreadDraftSummary` from scratch. It counts gaps as `gapTokenIds(body).length`, while the server uses `new Set(gapTokenIds(body)).size`. A body that repeats a gap token therefore shows a different "N gaps" count in `/dev/mail` than in the product. The builder also keeps summaries for `Sent`, `Discarded` and `Superseded` drafts, which the server drops.
- Fix: Move `draftSummary(id, status, editedBody)` and its `currentBody` and `unfilledGaps` helpers from `packages/ai/src/domain/draft-text.ts` into `@avazal/schema/mail-ai`, which is pure and already exports `gapTokenIds` and `draftPreview`. Re-point `packages/ai` to it. Make the dev builder `draft ? { draft: draftSummary(draft.id, draft.status, draft.editedBody) } : {}` and filter out `undefined`.
- Crosses areas: yes (packages/ai, packages/schema)
- Risk: low ; Test: packages/ai tests covering draft-text, apps/web/src/mail/draft-view.test.ts
- Status: fixed d0af7b66. draftSummary moved to @avazal/schema/draft-summary (test moved); ai-store and dev builder use it

### WDEV-7: Mail fixtures and the server dev seed hand-maintain the same scenario corpus
- Severity: medium
- Files: apps/web/src/components/dev/mail-fixtures-needs-reply.ts:13-50, apps/web/src/components/dev/mail-fixtures-elsewhere.ts, apps/server/src/dev/seed/cases/needs-reply.ts:14-45, apps/server/src/dev/seed/cases/elsewhere.ts
- Problem: 9 of the 19 web fixture subjects also exist in the server seed: "Partner meeting next week?", "Pilot contract redlines", "Data room access", "Intro: Avazal and Lumen Health", "Harbor PM call notes", the Stripe payout, the Vercel deploy, the weekly digest and the pricing newsletter. The message text and draft bodies are copied word for word, but the people's addresses differ (e.g. `maya@northbeam.vc` in web vs. the server's `people.ts` record). Chat already avoids this: both sides read one `@avazal/testing/chat-boards`.
- Fix: Add `packages/testing/src/mail-scenarios.ts` holding the shared scenarios (people, subjects, relative message times, draft bodies, label names). Have `apps/server/src/dev/seed/cases/*` map it to `SeedThread` and `components/dev/mail-fixtures-*` map it to `ThreadDetail` through `thread()`/`message()`. Keep each side's extra cases local.
- Crosses areas: yes (apps/server dev seed, packages/testing)
- Risk: medium (fixture text and addresses shift slightly) ; Test: needs characterisation test (snapshot of `fixtureInbox("default", …)` counts before and after)
- Status: deferred. the two corpora use different time models (relative ago vs fixed clock), message ids, message counts and addresses that ~20 unit, e2e and server integration tests assert on; consolidating needs a dedicated pass choosing one address set

### WDEV-8: The preview-state toolbar is copy-pasted four times
- Severity: medium
- Files: apps/web/src/components/dev/mail-preview-toolbar.tsx:10-30, apps/web/src/components/dev/label-settings-toolbar.tsx:10-32, apps/web/src/components/dev/draft-settings-preview.tsx:30-46, apps/web/src/components/dev/sending-health-preview.tsx:80-96, apps/web/src/components/dev/chat-preview-toolbar.tsx:14-15
- Problem: The same `<nav aria-label="Preview states">` with identical classes, a `Link` per state and a `ThemeToggle` appears in four files. The option class string appears five times. Two of the four live inline in preview components rather than in a toolbar file.
- Fix: Add `components/dev/preview-state-nav.tsx` exporting `PreviewStateNav({ options, current, to })`, plus the `OPTION` class constant reused by `chat-preview-toolbar.tsx`. Replace the four navs with it and delete `mail-preview-toolbar.tsx` and `label-settings-toolbar.tsx`.
- Crosses areas: no
- Risk: low ; Test: none (dev-only UI); manual `/dev/mail`, `/dev/labels`, `/dev/drafts`, `/dev/sending-health`
- Status: fixed 4ca4141a. PreviewStateNav replaces the four copied navs; chat toolbar reuses PREVIEW_STATE_OPTION

### WDEV-9: Query-cache seeding is repeated about ten times, and one seed never turns off fetching
- Severity: medium
- Files: apps/web/src/components/dev/use-design-fixture-data.ts:36-80, apps/web/src/components/dev/use-fixture-sidebar-data.ts:76-106, apps/web/src/components/dev/use-fixture-chat-sidebar.ts:12-20, apps/web/src/components/dev/use-fixture-change-requests.ts:5-12, apps/web/src/components/dev/use-fixture-cross-links.ts:57-76, apps/web/src/components/dev/mail-fixture-senders.ts:36-45
- Problem: Each hook repeats `queryClient.setQueryDefaults(key, { enabled: false }); queryClient.setQueryData(key, data)` inside `useState(() => …)` (10 `setQueryDefaults` calls across the folder). `useFixtureSenders` is the one that skips the `enabled: false` default. `composeSendersQuery` is `polled(5 min)` with `refetchOnWindowFocus`, so `/dev/mail?state=send-as` refetches the real `/v1` send-as endpoint after 5 minutes or on window focus. Separately, `useDesignFixtureData` has a dependency-less `useEffect` (line 51) that re-seeds every inbox view on every render to follow `edits`.
- Fix: Add `components/dev/seed-query.ts` exporting `seedQuery(queryClient, queryKey, data, defaults = {})`, which always sets `enabled: false` and the data, and use it in all six hooks. Give the `useEffect` in `useDesignFixtureData` the dependencies `[design, state, edits]`.
- Crosses areas: no
- Risk: low ; Test: e2e specs that load `/dev/mail` (15-email-corpus, 21-command-menu, 18-tab-overflow)
- Status: fixed c9c5d574. seedQuery helper always disables fetching (fixes send-as refetch); design inbox effect has deps

### WDEV-10: Chat fixtures hand-roll builders that `@avazal/testing/chat-board-builders` already exports
- Severity: low
- Files: apps/web/src/components/dev/chat-saved-backend.ts:42-44, apps/web/src/components/dev/chat-task-comments-fixture.ts:5-7, apps/web/src/components/dev/chat-composer-scenes.ts:38-45, apps/web/src/components/dev/chat-paper-messages.ts:42, apps/web/src/components/dev/chat-composer-backend.ts:58, apps/web/src/components/dev/chat-surfaces-fixture.ts:27-35, apps/web/src/components/dev/chat-saved-backend.ts:25-40
- Problem: Several local helpers repeat what `chat-board-builders` already exports:
  - `text` and `paragraph` copy `plain()`.
  - `section(...)` copies `paragraph(...t())`.
  - `id((at.getTime() / 1000).toFixed(6))` copies `tsOf`.
  - `ago`, `daysAgo` and the repeated `MINUTE_MS`, `HOUR_MS` and `DAY_MS` constants (five files) copy `clockOf(now)`.
  `chat-paper-messages.ts` already imports `plain`, `say` and `id` from that module, so it can take `tsOf` from there too.
- Fix: Import `plain`, `paragraph`, `t`, `tsOf` and `clockOf` from `@avazal/testing/chat-board-builders` and delete the local copies. Where `daysAgo(days, hour, minute)` needs a wall-clock hour, keep one `atHour(day, hour)` helper in `chat-fixture-board.ts`.
- Crosses areas: no
- Risk: low ; Test: e2e 20-chat.spec.ts, 22-message-types.spec.ts
- Status: fixed db7a46fb. plain/tsOf/clockOf from chat-board-builders; one atHour helper in chat-fixture-board

### WDEV-11: The same app and file IDs carry different identities in different fixtures
- Severity: low
- Files: apps/web/src/components/dev/chat-type-fixtures.ts:30-33, apps/web/src/components/dev/chat-type-fixtures.ts:204-206, apps/web/src/components/dev/chat-type-fixtures.ts:376, apps/web/src/components/dev/chat-surfaces-fixture.ts:149-157, packages/testing/src/chat-boards.ts:60-67, packages/testing/src/chat-boards.ts:73-76
- Problem: The type fixtures redeclare `A0AUTUMNBILL` (with an `iconUrl` and no emoji) and `A0GITHUB` (with no `memberId`). The board declares the same apps with `iconEmoji: ":autumn:"` and `memberId: U0GITHUB`, so the same bot renders differently in `#types` and `#design`. `F0CALLNOTES` is `harbor-pm-call-notes.pdf` on the board but `call-notes.pdf` in the type and surfaces fixtures. There are also three local `ChatFile` builders: `file`, `fixtureFile` and `video`/`image`.
- Fix: Export `AUTUMN_BILLING`, `GITHUB` and the shared `ChatFile` constants (e.g. `CALL_NOTES_FILE`) from `@avazal/testing/chat-boards` and import them. Add one `chatFile(id, name, extra)` builder to `chat-board-builders.ts` and use it in all three dev files.
- Crosses areas: yes (packages/testing)
- Risk: low ; Test: e2e 22-message-types.spec.ts, 35-app-avatar.spec.ts
- Status: fixed 3f12032e. AUTUMN_BILLING, GITHUB, CALL_NOTES_FILE exported from chat-boards; chatFile builder in chat-board-builders used by type, surfaces and video fixtures

### WDEV-12: Fake-latency and never-settling promise helpers are duplicated, and one export is unused elsewhere
- Severity: low
- Files: apps/web/src/components/dev/settle.ts:1-4, apps/web/src/components/dev/chat-surfaces-backend.ts:48-58, apps/web/src/components/dev/chat-composer-backend.ts:15-18, apps/web/src/components/dev/editing-preview.tsx:6, apps/web/src/components/dev/connect-fixture.ts:30, apps/web/src/components/dev/chat-dialog-backend.ts:11, apps/web/src/components/dev/chat-message-scenes.ts:91, apps/web/src/components/dev/chat-saved-backend.ts:174
- Problem: There are three delay helpers (`settle`, `later`, `wait`) and four inline never-resolving promises (`new Promise(() => undefined)`). `connect-fixture.ts` repeats the pending branch of `dialogResult`. `SavedFixture` is exported but only used inside its own file. `connect-fixture.ts` and `chat-dialog-preview.tsx` use relative `./` imports, while the rest of the folder uses `@/components/dev/…`.
- Fix:
  - Add `pending = <A>() => new Promise<A>(() => undefined)` and `later(thunk, delay)` to `settle.ts`. Replace `wait` with `settle(undefined, DELAY_MS)` and the surfaces `later` with the shared one. Use `pending()` in the four inline sites.
  - Remove the `export` from `SavedFixture`.
  - Switch the two files to `@/components/dev/…` imports.
- Crosses areas: no
- Risk: low ; Test: apps/web/src/components/dev/connect-fixture.test.ts
- Status: fixed 4941e402. settle.ts pending/later shared; SavedFixture unexported; @/ imports

### WDEV-13: The `image-error` state rewrites provider payloads through an untyped JSON round-trip
- Severity: low
- Files: apps/web/src/components/dev/chat-fixtures.ts:121-131
- Problem: `withBrokenImage` serialises `attachment.payload`, string-replaces `/dev/logos/` and puts the `any` from `JSON.parse` back into a typed `Attachment`. This bypasses the payload type and would silently corrupt any other string that contains the prefix.
- Fix: Build the broken variant at fixture-definition time instead. In `chat-type-fixtures.ts`, have the block-payload builders take an `logo(name)` resolver (normal vs `missing-`), and let `messagePage` pick the broken conversation for `state === "image-error"`. Delete the JSON round-trip.
- Crosses areas: no
- Risk: low ; Test: e2e 05-visual.spec.ts / `state=image-error` manual check
- Status: fixed 3f12032e. typeBlocks(logo) + brokenBoard built with missingLogo; JSON round-trip removed

### WDEV-14: `ChatPreview` hides its toolbar with a five-way boolean chain
- Severity: low
- Files: apps/web/src/components/dev/chat-preview.tsx:84-89
- Problem: Whether the toolbar shows depends on an inline `state === "design" || state === "paper" || …` chain mixed with a `composer === null` check in JSX. Every new design-like state needs another `||`.
- Fix: Add `const BARE_STATES: ReadonlySet<ChatFixtureState>` next to `CHAT_FIXTURE_STATES` in `chat-fixtures.ts`. Compute `const showToolbar = composer !== null || !BARE_STATES.has(state)` before the return and render `{showToolbar ? <ChatPreviewToolbar … /> : null}`.
- Crosses areas: no
- Risk: low ; Test: none (dev-only); manual `/dev/chat`
- Status: fixed d9d1dafe. BARE_STATES set + showToolbar


## DSK: apps/desktop

### DSK-1: A single defect permanently kills an import worker lane, with nothing logged
- Severity: high
- Files: apps/desktop/src/main/slack/import-queue.ts:85-97, apps/desktop/src/main/slack/import.ts:103-122, apps/desktop/src/main/slack/runtime.ts:24, apps/desktop/src/main/slack/snapshot-sync.ts:121-127, apps/desktop/src/main/slack/import.ts:199-206
- Problem: Each lane is `Effect.forever(take -> work(job))`, and `runJob` only handles typed failures with `Effect.catchAll`. A defect ends the forked lane fiber for good. Defects can come from `Effect.promise(() => view.post(...))` when `net.request` throws, or from any `Effect.die`. Because the fiber is `forkScoped`, nothing reports the failure, so each defect silently removes one of the 5 lanes until the app restarts. The periodic snapshot loop (`Effect.forever(sleep, run)`) and the 5-minute background refresh (`Effect.repeat`) also stop for good after one defect.
- Fix: In `runJob`, swap `Effect.catchAll(recover(...))` for `Effect.catchAllCause`. Send `Cause.failureOption` to `recover` and log the other causes with `Effect.logError("slack import task died", cause)`. Wrap `run` in snapshot-sync's forked loop, and `refreshAll` in import.ts's periodic loop, with `Effect.catchAllCause(Effect.logError)` so they keep running. In runtime.ts, change `post` to `Effect.tryPromise(...).pipe(Effect.orElseSucceed(() => FAILED))`, using a failed `SlackResponse` (status 0) to match `slackApiPost`'s own fallback.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (an import-queue.test.ts case where `work` dies once and the next job still runs)
- Status: fixed f69f6c82. import lanes, snapshot loop and periodic refresh log defects and keep running; a thrown Slack post maps to the failed (status 0) response

### DSK-2: Notification clicks and deep links do nothing when the macOS window is closed
- Severity: high
- Files: apps/desktop/src/main/index.ts:69-72, apps/desktop/src/main/index.ts:96-101, apps/desktop/src/main/index.ts:185-192, apps/desktop/src/main/window.ts:45
- Problem: `navigate` calls `window?.loadURL(...)`. After the user closes the window (the app stays alive because `window-all-closed` is a no-op), `window` is null, so a notification click, an `open` deep link or a completed sign-in callback does nothing. At most `activate` reopens the app at `/`. `createMainWindow(path)` already takes a path, but `openWindow` never passes one.
- Fix: Make `openWindow` take `path = "/"` and pass it to `createMainWindow(path)`. In `navigate`, call `openWindow(path)` when `window === null`, and only call `loadURL` when a window already exists. Then call `focusWindow()`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (e2e: close the window, emit `open-url` with an open link, and expect one window at that path)
- Status: fixed b1f08b97. navigate opens a window at the path when none exists (e2e in 01-sign-in)

### DSK-3: A fresh Slack sign-in can open two sign-in sheets and orphan one
- Severity: high
- Files: apps/desktop/src/main/slack/view.ts:57-97
- Problem: `signIn` checks `signing.get(teamId)` and then runs `await clear()` when `request.fresh`, before it calls `signing.set`. Two concurrent fresh requests for the same team (a double click, or a retry while `clear` runs) both pass the check and both open a sheet. The first entry in `signing` is overwritten, so its modal window is never tracked or destroyed by `clear()`, and its `done` promise races the second.
- Fix: Store an in-flight promise per team before the first `await`. For example, keep `const starting = new Map<string, Promise<boolean>>()`, return the existing promise when one is present, and delete it in `finally`. The sheet logic moves unchanged into the stored async body.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (view.ts has no tests)
- Status: fixed 2b712f23. sign-in start deduped per team via inflight helper before the first await

### DSK-4: The Slack sign-in promise never settles if minting the token rejects
- Severity: medium
- Files: apps/desktop/src/main/slack/sign-in-sheet.ts:130-138, apps/desktop/src/main/slack/view.ts:76-86, apps/desktop/src/main/index.ts:165-171
- Problem: `finish` calls `resolve(signedIn ? await arrived() : false)`. If `arrived()` (`tokens.mint`) rejects, which happens when `net.request` throws inside `slackRequest`'s executor, `resolve` never runs. `done` never settles, the `finally` that clears `signing` never runs, and the renderer's `signInSlack` IPC invoke hangs forever.
- Fix: Change it to `resolve(signedIn ? await arrived().catch(() => false) : false)`. Alternatively, wrap the body of `finish` in `try/finally { resolve(...) }`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 5dadbf40. rejected token mint is logged and settles the sign-in false

### DSK-5: Slack sign-in and update failures are swallowed with no log
- Severity: medium
- Files: apps/desktop/src/main/index.ts:166, apps/desktop/src/main/index.ts:203, apps/desktop/src/main/updater.ts:43, apps/desktop/src/main/slack/view.ts:45-48, apps/desktop/src/main/slack/snapshot-sync.ts:61-63
- Problem: `slackView.signIn(request).catch(() => false)`, `startUpdates(...).catch(() => undefined)`, `checkForUpdates().catch(() => null)` and the storage clear in `view.clear` all drop their errors without logging them. `snapshotTask` turns every error into a `skipped` outcome, and `desktop-slack.ts` throws that outcome away with `Effect.asVoid`. As a result, a failing followed-threads or channel-sections sync leaves no trace.
- Fix: Log before falling back in each place. Use `console.error` to match protocol.ts and updater.ts in the Promise code. In `snapshotTask`, add `Effect.tapError((error) => Effect.logWarning("slack snapshot skipped").pipe(Effect.annotateLogs({ task: reader.name, reason: syncErrorReason(error) })))` before `catchAll`. Return values stay the same.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/slack/snapshot-sync.test.ts
- Status: fixed a7a8d1a7. Slack sign-in, update start/check, Slack storage clear and skipped snapshot syncs now logged; fallbacks unchanged

### DSK-6: The cookie jar is not flushed on quit, and write or decrypt failures are silent
- Severity: medium
- Files: apps/desktop/src/main/cookie-jar.ts:66-85, apps/desktop/src/main/cookie-jar.ts:95-99, apps/desktop/src/main/index.ts:143-145
- Problem: `save` chains the async encrypt and `writeFile`, then calls `.catch(() => undefined)`. `will-quit` never waits for `jar.flushed()`, so a session cookie that rotates just before quit can be lost. `flushed()` and `clear()` are never called in production code. `read` maps every error to `{}`, including a transient decrypt failure, and the next `merge` then overwrites the stored session, which signs the user out with no log.
- Fix: In `will-quit`, when `jar.flushed()` has a pending write, call `event.preventDefault()`, then `jar.flushed().finally(() => app.exit())`. Alternatively, call `before-quit` once and guard it with a flag. Log write failures in `save`. In `read`, return `{}` only for `ENOENT`. For other errors, log them and turn persistence off for that run so the file is not overwritten. Delete `clear` if it stays unused.
- Crosses areas: no
- Risk: medium ; Test: apps/desktop/src/main/cookie-jar.test.ts (add `openCookieJar` cases with a fake cipher)
- Status: fixed 1b49b8d7. will-quit waits for a pending cookie write; read/write failures logged (ENOENT silent); unused clear removed. Not done: turning persistence off after a decrypt failure (a permanent keychain failure would force sign-in on every launch)

### DSK-7: deviceCacheKey can mint two keys concurrently and regenerates the key on any decrypt error
- Severity: medium
- Files: apps/desktop/src/main/device-cache-key.ts:11-27
- Problem: Two overlapping reads (for example, a renderer reload while the first write is still pending) can both see `null` and both call `createKey`. The second write wins, so data sealed with the first key can't be read again. `readKey` also catches every error, including a keychain or decrypt failure, and replaces the key, which throws away the device cache. It uses the synchronous `safeStorage` API on the main thread, while cookie-jar.ts uses the async one.
- Fix: Memoize the module-level promise (`let key: Promise<string> | null`) and reset it on rejection. Only treat `ENOENT` as missing, and rethrow decrypt errors. Switch to `safeStorage.encryptStringAsync`/`decryptStringAsync`, matching `openJar` in index.ts. The sealed format does not change.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 5bb834b6. one memoized key read, reset on failure; unreadable keys logged. Not done: rethrowing decrypt errors (would disable the device cache forever on a permanent failure; it is a cache) and switching to the async safeStorage API (sealed key file compatibility unverified)

### DSK-8: Slack auth error codes and the response envelope are copied from packages/slack
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-errors.ts:7-13, apps/desktop/src/main/slack/slack-errors.ts:41-46, packages/slack/src/wire.ts:52-58, packages/slack/src/schemas/responses.ts:14-19
- Problem: `AUTH_ERRORS` in the desktop code is the same five-code set as `AUTH_ERRORS` in `@avazal/slack/wire`. `Envelope` is a looser copy of `@avazal/slack/responses` `Envelope`. A new Slack auth code added in one place would be missed in the other.
- Fix: Export `AUTH_ERRORS` as `SLACK_AUTH_ERRORS` from packages/slack/src/wire.ts and import it in slack-errors.ts. Import `Envelope` from `@avazal/slack/responses`. A missing `ok` already falls back to `{ ok: undefined, error: undefined }` through `Option.getOrElse`, so the classification stays the same.
- Crosses areas: yes (packages/slack)
- Risk: low ; Test: apps/desktop/src/main/slack/web-api.test.ts
- Status: fixed 58416c47. new leaf @avazal/slack/error-codes (no chat/google-sync/platform deps); desktop slack-errors imports SLACK_AUTH_ERRORS and narrows @avazal/slack/responses Envelope with partial(pick(ok,error)) so classification is unchanged

### DSK-9: Three API clients each hand-roll cookie, electron-origin and Set-Cookie handling
- Severity: medium
- Files: apps/desktop/src/main/auth.ts:83-98, apps/desktop/src/main/protocol.ts:107-114, apps/desktop/src/main/protocol.ts:149, apps/desktop/src/main/slack/import-api.ts:101-115
- Problem: `auth.ts` `call`, `protocol.ts` `forwardToApi` and `import-api.ts` `call` each build `cookie: jar.header()` and `electron-origin: ${DESKTOP_SCHEME}:/`, then each call `jar.merge(response.headers.getSetCookie())`. A change to the session handshake has to be made in three places.
- Fix: Add `apiHeaders()` and `absorb(response)` to the object returned by `openCookieJar`, or add a small `api-session.ts` that takes the jar. Call them from all three places. Header values stay the same.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/auth.test.ts, apps/desktop/src/main/slack/import-api.test.ts
- Status: fixed 8650e843. api-session.ts apiHeaders/absorbCookies used by the proxy, import api and sign-in (b56a37af)

### DSK-10: External JSON is cast with `as` instead of decoded with Schema
- Severity: medium
- Files: apps/desktop/src/main/auth.ts:28-40, apps/desktop/src/main/auth.ts:127-130, apps/desktop/src/main/window.ts:27-33, apps/desktop/src/main/cookie-jar.ts:69
- Problem: `linkUrl` casts the `/desktop/link-ticket` response to `{ ticket: string }`. `decodeHandoff` checks fields by hand after `JSON.parse ... as Partial<HandoffCode>`. `readState` spreads `JSON.parse(...) as WindowState` straight into the `BrowserWindow` options. The cookie file is cast to `Cookies`. A malformed `window.json`, such as `bounds` stored as a string, flows into native window options without any check.
- Fix: Define small Schemas (`LinkTicket = Struct({ ticket: String })`, `HandoffCode`, `WindowState` with optional `Rectangle` and number fields, and `Cookies` as a Record of `{ value, expires: NullOr(Number) }`). Decode them with `Schema.decodeUnknownOption(Schema.parseJson(...))` and keep the current fallbacks: `null`, `{}`, or throwing on a bad ticket. full-sync-switch.ts already follows this pattern.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/auth.test.ts; window.ts needs characterisation test
- Status: fixed b56a37af. handoff and link ticket (b56a37af), window state (4d8015d2) and cookie file (1b49b8d7) decoded with Schema

### DSK-11: An old token fetch can answer a new caller after `tokens.clear()`
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-token.ts:94-121, apps/desktop/src/main/slack/slack-token.ts:171-175
- Problem: `clear()` increments `generation` but leaves `pending` as it is. A `token(teamId)` call made after a sign-out or fresh sign-in joins the old in-flight promise, which resolves to `null` because `current()` is false. The caller then sees the team as signed out, and the import marks it `signed_out`.
- Fix: Run `pending.clear()` inside `clear()`. In `fetchToken`'s `finally`, delete only when `pending.get(teamId) === inflight`, so an old fetch can't remove a newer entry.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (slack-token.ts has no tests)
- Status: fixed 2b712f23. clear() resets pending fetches; an old fetch cannot evict a newer one

### DSK-12: The Slack session, token and sign-in logic has no tests
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-token.ts, apps/desktop/src/main/slack/view.ts, apps/desktop/src/main/slack/sign-in-sheet.ts, apps/desktop/src/main/slack/token-window.ts, apps/desktop/src/main/slack/desktop-slack.ts
- Problem: The epoch/generation checks, the cooling TTLs, the `pending` dedupe, the gating of turned-off teams, and the sign-in `signing` map are all race-prone, and none of them has a test. DSK-3, DSK-4 and DSK-11 all sit in this code.
- Fix: `makeSlackTokens(slack, windows)` already takes injected dependencies. Add slack-token.test.ts with a fake `TokenWindows` and a stubbed `slackApiPost` that covers the dedupe, clear during fetch, cooling and `accept`. Add desktop-slack.test.ts with a fake `SlackView` that checks `turnOffFullSync` gates `token` and `refresh`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 494a3223. slack-token.test.ts (dedupe, clear during fetch, cooling, accept; 2b712f23), inflight.test.ts and full-sync gate test; view/sign-in-sheet still need Electron

### DSK-13: Window-state and full-sync file writes can throw or fail silently
- Severity: low
- Files: apps/desktop/src/main/window.ts:35-43, apps/desktop/src/main/window.ts:97, apps/desktop/src/main/slack/full-sync-switch.ts:21-23
- Problem: `saveState` runs `writeFileSync` inside the `close` handler with no guard, so a failed write (disk full, permissions) surfaces as an uncaught main-process exception while the window closes. `makeFullSyncSwitch.save` throws away the `Either` from `writeFileSync`, so a failed save quietly turns full sync back on after the next restart.
- Fix: Wrap `saveState` with `Either.try` the way full-sync-switch.ts does, and in both places log the `Left` with `console.error` instead of dropping it.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/slack/full-sync-switch.test.ts
- Status: fixed 4d8015d2. window state and full-sync writes guarded and logged

### DSK-14: The did-finish-load hook is registered after queued deep links are drained
- Severity: low
- Files: apps/desktop/src/main/index.ts:197-205
- Problem: `start` awaits each queued `openDeepLink` before it registers `window.webContents.once("did-finish-load", ...)`. If the first load finishes while a queued callback is awaiting the network, and that callback fails, so nothing calls `navigate`, then auto-updates and the first Slack sync never start in that session.
- Fix: Register the `did-finish-load` listener right after `openWindow()`, before the `for (const url of queuedLinks.splice(0))` loop.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed b1f08b97. did-finish-load hook registered before draining queued links; links queue until the first window exists

### DSK-15: Slack constants and helpers are duplicated across the desktop code and its e2e helpers
- Severity: low
- Files: apps/desktop/src/main/slack/slack-session.ts:69, apps/desktop/src/main/slack/token-window.ts:13, apps/desktop/src/main/slack/slack-token.ts:15, apps/desktop/e2e/real-slack/slack-state.ts:4, apps/desktop/e2e/real-slack/slack-state.ts:127, apps/desktop/e2e/real-slack/slack-state.ts:74, apps/desktop/e2e/real-slack/slack-live-client.ts:17-21, apps/desktop/src/main/slack/slack-socket.ts:32-36
- Problem: `SLACK_ORIGIN` is defined twice in src. `BOOT_TOKEN` and the `NodeWebSocket` cast are copied into the e2e helpers. The e2e code hard-codes `"persist:slack"` instead of using `SLACK_PARTITION`. `slackCookieHeader = cookieHeader` is a pointless alias.
- Fix: Export `SLACK_ORIGIN` from slack-session.ts and import it in token-window.ts. Export `BOOT_TOKEN` and `NodeWebSocket` from slack-token.ts and slack-socket.ts, then import them, along with `SLACK_PARTITION`, in the e2e helpers. Rename `cookieHeader` in slack-state.ts to `slackCookieHeader` and drop the alias.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/slack/slack-socket.test.ts
- Status: fixed 7461dff2. SLACK_ORIGIN defined once, cookieHeader alias dropped. Not done: importing BOOT_TOKEN, NodeWebSocket and SLACK_PARTITION into e2e/real-slack (those modules import electron/main-process code; real-Slack tier can't run here to verify)

### DSK-16: `makeDesktopAuth` exposes `linkUrl`, which nothing outside the module uses
- Severity: low
- Files: apps/desktop/src/main/auth.ts:140
- Problem: `linkUrl` is returned on `DesktopAuth`, but only `requestLink` uses it internally. index.ts and auth.test.ts never read it. The `linkUrl` matches in the e2e specs are unrelated local variables.
- Fix: Return `{ requestSignIn, completeSignIn, requestLink }` and keep `linkUrl` private.
- Crosses areas: no
- Risk: low ; Test: apps/desktop/src/main/auth.test.ts
- Status: fixed b56a37af. linkUrl kept private


## UI: packages/ui

### UI-1: Clipboard failures are swallowed at every copy call site
- Severity: high
- Files: apps/web/src/chat/chat-toasts.tsx:11, apps/web/src/components/chat/channels/conversation-commands.ts:6-25, apps/web/src/components/tabs/tab-context-menu.tsx:33-38, apps/web/src/components/chat/profile/profile-more-menu.tsx:15, apps/web/src/components/chat/profile/contact-row.tsx:30, apps/web/src/components/chat/mention-card-menu.tsx:21, packages/ui/src/hooks/use-copy.ts:20-30
- Problem: `copyWithNotice` is `copyText(text).then(showChatNotice)` with no rejection branch, and six callers add `.catch(() => undefined)`. When `navigator.clipboard.writeText` rejects (no focus, permission denied, Electron sandbox), nothing is copied, no toast appears and nothing is logged. `useCopy` does the same thing with `() => setCopied(false)`, so `CopyButton` does nothing on failure. The two `message-mutations.ts` callers (lines 207-221) are the only ones where the failure reaches a mutation error state.
- Fix: handle the rejection once in `copyWithNotice` by calling `showChatFailure(id, "Couldn't copy")` from the same file, then remove the six `.catch(() => undefined)` calls. In `useCopy`, return the rejection, or expose a `failed` state, instead of turning it into `copied=false`. This adds a failure toast that does not exist today. Under the no-visible-change rule, that part is a **Local follow-up**. The minimum change that is safe now is to report the error to the existing error policy instead of discarding it.
- Crosses areas: yes (apps/web chat, tabs)
- Risk: low ; Test: needs characterisation test (copyWithNotice with a rejecting copyText)
- Status: fixed 824761d0. refused copies logged via copyOrLog/useCopy; copyWithNotice still rejects so mutation callers keep their error toast. A new "Couldn't copy" failure toast = needs product decision

### UI-2: `useShortcut` ignores Shift and Alt, so `mod+s` also fires on ⌘⇧S and `mod+enter` on ⌘⇧↵
- Severity: high
- Files: packages/ui/src/hooks/use-shortcut.ts:3-14, packages/ui/src/hooks/use-shortcut.ts:31-49, packages/ui/src/hooks/use-shortcut.ts:53-57, packages/ui/src/components/dialog-frame/dialog-footer.tsx:27, apps/web/src/components/settings/save-button.tsx:16, apps/web/src/components/layout/theme-shortcut.tsx:7, apps/web/src/components/tasks/tasks-toolbar.tsx:28
- Problem: The hook matches with `event.key.toLowerCase() === key` and a meta check only. Any Shift or Alt combination still triggers: ⌘⇧S saves settings, ⇧T or ⌥T toggles the theme, and ⌘⇧↵ confirms every `DialogFooter`. The listener is a global capture listener with `stop: true`. The hook also carries its own `isTyping`, which duplicates `isTypingIn` in `lib/key-chord.ts:39`, even though `lib/key-chord.ts` already has exact-token matching (`keyToken`, `ChordMap`). `isMac` sits in this hook file but is a platform helper.
- Fix: rewrite `useShortcut` on top of `useKeymap` with a `ChordMap` keyed by `keyToken` (`meta ? "mod+" + key : key`). That makes modifier matching exact. Keep the typing and overlay guards as an `ignore` predicate that reuses `isTypingIn`. Keep the current closing-dialog semantics deliberately, or document the difference. Move `isMac` to `lib/platform.ts` and update `use-meta-key-label.ts`.
- Crosses areas: yes (apps/web settings, tasks, layout, chat consumers)
- Risk: medium ; Test: needs characterisation test (renderHook plus synthetic KeyboardEvents for shift/alt variants)
- Status: fixed ea8eaf2d. useShortcut is one exact chord via useKeymap (Shift/Alt variants no longer fire); isMac -> lib/platform; hook tests added

### UI-3: Three apps/web dialogs re-implement `FormDialog`
- Severity: medium
- Files: packages/ui/src/components/dialog/form-dialog.tsx:12-38, apps/web/src/components/mail/send-time-dialog.tsx:20-34, apps/web/src/documents/editor-link-dialog.tsx:22-29, apps/web/src/components/settings/members/invite-dialog.tsx:21-33
- Problem: `FormDialog` (BaseDialog + `<form className="grid gap-4" onSubmit={preventDefault; onSubmit()}>`) has one consumer, `file-properties-dialog.tsx`. Three other dialogs paste the same BaseDialog + form + preventDefault block by hand. The only differences are `noValidate` and a dialog `className`.
- Fix: let `FormDialog` accept `className` (forwarded to BaseDialog) and `noValidate`, or spread the form props. Then replace the three hand-written blocks with `<FormDialog onSubmit={form.handleSubmit}>`. The markup stays identical.
- Crosses areas: yes (apps/web mail, documents, settings)
- Risk: low ; Test: needs characterisation test (submit-on-enter for one dialog)
- Status: fixed e1b11d59. FormDialog takes className/noValidate; send-time, editor-link and invite dialogs use it; submit test added

### UI-4: Document dialogs bypass `useAppForm` fields and use a native `<select>`
- Severity: medium
- Files: apps/web/src/documents/file-properties-dialog.tsx:136-175, apps/web/src/documents/editor-link-dialog.tsx:14-50, packages/ui/src/hooks/use-app-form.ts:8-19
- Problem: Both dialogs use raw `useForm` and hand-build label + `Input`/`<input>` + error markup. `file-properties-dialog` renders a native `<select>`, which AGENTS.md "Product controls" forbids. Elsewhere (`invite-dialog`, `send-time-dialog`, `snippet-dialog`, `link-dialog`) the shared `field.TextField` / `field.SelectField` from `useAppForm` are used, and they wire `aria-invalid`/`aria-describedby` and `FieldInfo`. The hand-built fields have none of that.
- Fix: switch both dialogs to `useAppForm`, `form.AppField` + `field.TextField` and `field.SelectField` (options = `[{value:"",label:"Workspace"}, ...folders]`). This changes how the select and the labels look, so it is a **Local follow-up** that needs a Paper board check.
- Crosses areas: yes (apps/web documents)
- Risk: medium ; Test: needs characterisation test
- Status: local follow-up. switching file-properties/editor-link dialogs to useAppForm fields and replacing the native <select> changes the look; needs a Paper board check first, then the code change

### UI-5: Two parallel dialog primitives (shadcn `BaseDialog`/`FormDialog` vs `DialogFrame`)
- Severity: medium
- Files: packages/ui/src/components/dialog/base-dialog.tsx:1-42, packages/ui/src/components/dialog/form-dialog.tsx:1-39, packages/ui/src/components/dialog-frame/dialog-frame-root.tsx:1-41, apps/web/src/documents/document-history.tsx, apps/web/src/components/mail/send-time-dialog.tsx:20, apps/web/src/components/settings/members/invite-dialog.tsx:21, apps/web/src/documents/editor-link-dialog.tsx:22
- Problem: `docs/design/dialogs-spec.md:20` says `DialogFrame` is the frame for "every dialog". 19 apps/web files follow that, but 5 dialogs still use the older shadcn `BaseDialog` look (different header, close ×, padding, no pending lock). The result is two dialog systems with different dismissal rules: `BaseDialog` has no `pending` guard against Escape or scrim clicks.
- Fix: port the five BaseDialog users to `DialogFrame` + `DialogFrame.Header/Title/Description/Close` (+ `DialogFooter` where there is a primary action), then delete `base-dialog.tsx` and `form-dialog.tsx`. This is a visible change, so it is a **Local follow-up** (update the boards first, per AGENTS.md).
- Crosses areas: yes (apps/web documents, mail, settings)
- Risk: medium ; Test: needs characterisation test
- Status: local follow-up. porting the 5 BaseDialog users to DialogFrame (then deleting base-dialog/form-dialog) is visible; redraw boards first per AGENTS.md

### UI-6: Contact card and shortcuts sheet duplicate the same side-sheet frame
- Severity: medium
- Files: apps/web/src/contacts/contact-card.tsx:48-79, apps/web/src/components/mail/shortcuts-sheet.tsx:22-54, packages/ui/src/components/ui/sheet.tsx:34-73
- Problem: Both files repeat the same `Sheet` setup character for character: `onOpenChange` close adapter, the long `SheetContent` className with `SCRIM_BACKDROP`, `showCloseButton={false}`, `side="right"`, a 48px header with `SheetTitle` and an `esc` Kbd close button, and an sr-only `SheetDescription`. As a side effect, `SheetContent`'s `showCloseButton` close button never shows: these two callers turn it off, and `Sidebar` hides it with `[&>button]:hidden`.
- Fix: add a compound `SidePanel` to packages/ui (`side-panel/`: Root(open,onClose,initialFocus), Header, Title, Close(label), Description) that holds the className and markup once. Use it in both files. Then remove `showCloseButton` and the close-button branch from `SheetContent` along with the `[&>button]:hidden` workaround in `sidebar.tsx:54`.
- Crosses areas: yes (apps/web contacts, mail)
- Risk: low ; Test: needs characterisation test
- Status: fixed e41e962a. SidePanel compound (Root/Header/Title/Close/Description) used by contact card and shortcuts sheet; SheetContent close button and sidebar [&>button]:hidden removed; test added

### UI-7: `Sidebar` and `SidebarMenuButton` carry dead shadcn modes; every consumer passes the same three props
- Severity: medium
- Files: packages/ui/src/components/ui/sidebar.tsx:16-112, packages/ui/src/components/ui/sidebar.tsx:114-127, packages/ui/src/components/ui/sidebar-menu.tsx:36-101, apps/web/src/components/mail/mail-sidebar.tsx:79, apps/web/src/components/chat/chat-sidebar.tsx:46, apps/web/src/components/settings/settings-sidebar.tsx:35, apps/web/src/documents/files-screen.tsx:42, apps/web/src/calendar/calendar-screen.tsx:109
- Problem: All five callers pass `className="p-0" collapsible="offcanvas" variant="inset"`, so the `collapsible="none"|"icon"`, `variant="sidebar"|"floating"` and `side` branches never run. `p-0` cancels the `p-2` that `inset` adds. `SidebarInset` is never imported. `SidebarMenuButton` is only reached through `SidebarItem.Button`, which leaves out `size` and `variant` and never passes `tooltip`. That makes the `cva` variants (`outline`, `sm`, `lg`), the tooltip branch, its `useSidebar()` call and every `group-data-[collapsible=icon]` class dead. knip misses all of this because `src/components/ui/**` is ignored (UI-9).
- Fix: fix `Sidebar` to the offcanvas + inset behaviour (no `side`, `variant` or `collapsible` props), keep `data-variant="inset"`/`data-collapsible` for the existing CSS hooks, drop `p-2` and the caller `className="p-0"`, delete `SidebarInset`. Reduce `SidebarMenuButton` to a `useRender` button with the default classes and `active` state, and move it into `sidebar-item/sidebar-item-button.tsx`.
- Crosses areas: yes (apps/web shells)
- Risk: low ; Test: needs characterisation test (desktop collapse and mobile sheet open)
- Status: fixed 21e0ea87. Sidebar fixed to inset offcanvas (no variant/side/collapsible), callers drop the 3 props, SidebarMenuButton folded into SidebarItem.Button; markup test added

### UI-8: Dead form components registered in `useAppForm` (and the boolean props they carry)
- Severity: medium
- Files: packages/ui/src/hooks/use-app-form.ts:2-16, packages/ui/src/components/form/submit-button.tsx:1-49, packages/ui/src/components/form/textarea-field.tsx:1-47, packages/ui/src/components/kbd.tsx:53-67, packages/ui/src/components/form/text-field.tsx:8, packages/ui/src/components/form/field-shell.tsx:28, packages/ui/src/components/form/labelled-field.tsx:17
- Problem: No form anywhere calls `form.SubmitButton` or `field.TextareaField`. `SubmitButton` is the boolean-prop component in the package (`fullWidth`, `shortcut`, `disabled`) and the only user of `KbdShortcut`. `hideLabel` is threaded through TextField, FieldShell and LabelledField, but no caller passes it.
- Fix: delete `submit-button.tsx`, `textarea-field.tsx` and `KbdShortcut` (plus `Kbd.Shortcut`), remove them from `createFormHook`, and remove `hideLabel` from the three field components.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 7ddabb96. deleted SubmitButton, TextareaField, KbdShortcut, hideLabel

### UI-9: knip cannot see unused code in packages/ui
- Severity: medium
- Files: knip.json (packages/ui workspace `ignore`), packages/ui/package.json:6-11
- Problem: `exports` maps `./components/*`, `./hooks/*` and `./lib/*`, so knip treats every file as a public entry and never reports its unused exports. The extra `ignore` of `src/components/ui/**` and `src/hooks/**` hides whole files, and knip itself flags that ignore as redundant. `bun run knip` passes even though UI-7, UI-8 and UI-10 exist.
- Fix: in the `packages/ui` workspace set `"includeEntryExports": true` (the package is private and only consumed inside this monorepo), and remove the three `ignore` globs. Then delete what it reports.
- Crosses areas: yes (repo tooling)
- Risk: low ; Test: `bun run knip`
- Status: fixed 80bab97b. knip checks packages/ui entry exports; removed CommandEmpty, SidebarInset, useFormContext and needless exports

### UI-10: Unused exports and files in packages/ui
- Severity: low
- Files: packages/ui/src/lib/bleed-row.ts:1, packages/ui/src/lib/brand.ts:160-194, packages/ui/src/components/toolbar.tsx:21-35, packages/ui/src/components/disclosure.tsx:62-73, packages/ui/src/components/tooltip.tsx:4-9, packages/ui/src/lib/format-date.ts:64-70, packages/ui/src/components/ui/resizable.tsx:27-44, packages/ui/src/components/dropdown-menu.tsx:76-92
- Problem: Nothing references any of these: `BLEED_ROW_FULL` (whole file), `wordmarkSvg`/`faviconSvg`/`devFaviconSvg`/`BRAND_ASSETS` and their raw-hex constants (the generator script that used them is gone), `ToolbarDivider`, `ToolbarCount`, `DisclosureLink`, `TooltipProvider`, `localeUsesTwelveHourClock`, the `withHandle` prop of `ResizableHandle`, and the `caret` boolean on `DropdownMenuSubTrigger` (never passed as `false`).
- Fix: delete them. Keep `MARK_PATH`/`MARK_VIEWBOX`/`NAME_PATH`/`WORDMARK_*` in brand.ts, which are still used.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 1943d9ab. deleted BLEED_ROW_FULL, brand SVG generators, ToolbarDivider/Count, DisclosureLink, TooltipProvider, localeUsesTwelveHourClock, withHandle; DropdownMenuSubTrigger caret kept (paused-trigger passes caret={false})

### UI-11: Two `useContext` + `.Provider` holdouts (React 19 rule)
- Severity: low
- Files: packages/ui/src/components/ui/sidebar-provider.tsx:24-33, packages/ui/src/components/ui/sidebar-provider.tsx:77-93, apps/web/src/mail/mail-actions.tsx:1-28
- Problem: Everywhere else the repo uses `use(Context)` and `<Context value>`. These two files still use `React.useContext` and `<X.Provider>`, which the `react19-no-forwardref` rule and the charlie skill forbid. `forwardRef` itself does not appear anywhere.
- Fix: replace `useContext` with `use` and `<Ctx.Provider value>` with `<Ctx value>` in both files. No behaviour change.
- Crosses areas: yes (apps/web mail)
- Risk: low ; Test: existing e2e for sidebar toggle
- Status: fixed f01514b5. sidebar-provider and mail-actions use use()/<Ctx value>

### UI-12: `ConfirmDialog` uses a boolean `destructive` mode that is immediately mapped to a tone
- Severity: low
- Files: packages/ui/src/components/dialog/confirm-dialog.tsx:9, packages/ui/src/components/dialog/confirm-dialog.tsx:123, apps/web/src/components/chat/directory/group-menu.tsx:97, apps/web/src/components/chat/block-actions.tsx:104 (+7 bare `destructive` call sites)
- Problem: `destructive?: boolean` is converted to `tone={destructive ? "destructive" : "brand"}` for `DialogFooter`, which already takes `tone: "brand" | "destructive"`. The composition rules ask for explicit variants, not boolean modes.
- Fix: replace the prop with `tone?: "brand" | "destructive"` and pass it straight through. Update the 9 call sites (`destructive` becomes `tone="destructive"`, `destructive={x}` becomes `tone={x ? "destructive" : "brand"}`).
- Crosses areas: yes (apps/web settings, labels, chat)
- Risk: low ; Test: typecheck
- Status: fixed e6d54314. ConfirmDialog takes tone; 10 callers updated

### UI-13: `SelectField` re-implements part of `FieldShell` and drops the error a11y wiring
- Severity: low
- Files: packages/ui/src/components/form/select-field.tsx:15-31, packages/ui/src/components/form/field-shell.tsx:14-52, packages/ui/src/components/form/labelled-select.tsx:11-59
- Problem: `TextField` gets `aria-invalid` and `aria-describedby` (error id) from `FieldShell`. `SelectField` wraps `LabelledSelect` + `FieldInfo` in its own `grid gap-2` div and never sets either, so screen readers do not hear select errors.
- Fix: add optional `aria-invalid`/`aria-describedby` props to `LabelledSelect`, forward them to `SelectTrigger`, and compute them in `SelectField` with the existing `showsFieldError`/`fieldErrorId` helpers. Keep the current wrapper so the layout does not change.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed dba82c22. SelectField sets aria-invalid/aria-describedby on the trigger; test added

### UI-14: Two spinner SVGs; the shared one lives in apps/web/chat
- Severity: low
- Files: apps/web/src/components/chat/ring-spinner.tsx:1-33, packages/ui/src/components/video-player/video-player-spinner.tsx:1-12
- Problem: `RingSpinner` is generic (track + arc, `size`/`strokeWidth`) and used by 6 files, including settings (`full-sync-section.tsx`), yet it sits under `components/chat`. Unlike the video player spinner it has no `motion-reduce:animate-none`. `VideoPlayerSpinner` is a second copy of the same track + arc drawing.
- Fix: move `RingSpinner` to `packages/ui/src/components/ring-spinner.tsx` and update the 6 imports. Leave out reduced-motion, which would be a visible change: that is a Local follow-up. Leave `VideoPlayerSpinner` alone because its geometry differs.
- Crosses areas: yes (apps/web chat, settings)
- Risk: low ; Test: typecheck
- Status: fixed 6cfffa5a. RingSpinner moved to packages/ui; reduced-motion left as local follow-up (visible)

### UI-15: Two icon-button APIs (`IconButton` vs `Button size="icon-*"/"mail-icon"`)
- Severity: low
- Files: packages/ui/src/components/icon-button.tsx:1-20, packages/ui/src/lib/icon-button-variants.ts:1-27, packages/ui/src/lib/button-variants.ts:39-46, apps/web/src/documents/document-header-actions.ts:1-2, apps/web/src/components/settings/scheduling/row-icon-button.tsx:4-25
- Problem: `IconButton` (which requires an `aria-label`) is used in 9 files. 31 other icon-only buttons use `Button` with `size="icon-sm"|"icon-xs"|"mail-icon"` plus per-file className overrides. Two of those overrides have become local primitives, `HEADER_ICON_BUTTON` and `RowIconButton`. Labelling, focus ring and sizing differ by file.
- Fix: add the existing looks to `iconButtonVariants` with the exact current classes (`mail` = the `mail-icon` classes plus the BUTTON base, `header` = `HEADER_ICON_BUTTON`). Migrate the 31 call sites to `IconButton`, then remove the icon sizes from `buttonVariants`, `HEADER_ICON_BUTTON` and `RowIconButton`.
- Crosses areas: yes (apps/web shell, mail, documents, calendar, chat, settings)
- Risk: medium ; Test: design e2e (`e2e/design-specs`)
- Status: deferred. ~30 icon-only Button call sites in 24 files across shell, mail, calendar, chat, documents and settings, all under active edits by other fix agents and sessions; migrating them now would conflict and needs design e2e on every surface. Do after those areas settle: add mail/header looks to iconButtonVariants with today's exact classes, migrate, then drop icon sizes, HEADER_ICON_BUTTON and RowIconButton

### UI-16: `chat-toasts.tsx` hand-composes four near-identical panel toasts
- Severity: low
- Files: apps/web/src/chat/chat-toasts.tsx:14-131, packages/ui/src/components/toast/show-action-toast.tsx:15-42
- Problem: `showChatNotice`, `showChatFailure`, `showChatOffer` and `showChatReminder` each repeat `panelToasts.show({id, undo:null, render: Body > Icon > Text(Title, optional Detail) ...})`. Three of them also repeat the "dismiss then run" action wrapper. `packages/ui` already has `showActionToast` for this composition (undo only).
- Fix: add `Toast.Lines` (Title + Detail-if-non-empty) and a `dismissThen(id, fn)` helper next to `show-action-toast.tsx`, and rebuild the four chat helpers on them. The markup stays identical.
- Crosses areas: yes (apps/web chat)
- Risk: low ; Test: needs characterisation test
- Status: fixed e6114e1f. Toast.Lines and dismissThen; chat toasts and showActionToast rebuilt on them, markup test added

### UI-17: Two different exports named `Tabs`
- Severity: low
- Files: packages/ui/src/components/tabs-primitive.tsx:1-2, packages/ui/src/components/tabs.tsx:6-10, apps/web/src/components/chat/emoji-picker.tsx:1
- Problem: `components/tabs-primitive.tsx` re-exports Base UI's `Tabs` (Root/List/Tab/Panel) under the same name as the design-system `Tabs` compound (`Tabs.Tab active`, `Tabs.Count`), even though the two APIs are unrelated. Its only consumer is the emoji picker. It is also a bare re-export, which code-standards forbids.
- Fix: rename the export to `TabsPrimitive` (file `tabs-primitive.tsx` already says so) and update `emoji-picker.tsx`.
- Crosses areas: yes (apps/web chat)
- Risk: low ; Test: typecheck
- Status: fixed 332857ff. Base UI tabs re-export renamed TabsPrimitive

### UI-18: Compound components export each part twice
- Severity: low
- Files: packages/ui/src/components/empty-state.tsx:117-175, packages/ui/src/components/kbd.tsx:29-73
- Problem: `EmptyState` exports `EmptyStateIcon/Content/Title/Description/Actions` and also attaches them as statics, but every consumer uses the statics. `Kbd` attaches `Chord/Keys/Shortcut` statics, but every consumer imports the named functions. `empty-state.tsx` also keeps 6 components in one 175-line file, while the other compounds (`list/`, `pill/`, `notice/`) put one part per file.
- Fix: drop the redundant named exports from empty-state, and the unused statics from `Kbd`. Optionally split empty-state into `empty-state/` to match the other compounds.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 1a5ca162. EmptyState parts only as statics, Kbd parts only as named exports (no split of empty-state.tsx)

### UI-19: Design-system docs point at components that do not exist or behave differently
- Severity: low
- Files: .claude/skills/design-system/SKILL.md:10, DESIGN.md:508, packages/ui/src/components/dialog-frame/dialog-footer.tsx:37-46
- Problem: The skill sends agents to reuse `RecordTable`, `PaneMessage` and `ThreadBar`, and none of the three exists in apps/web. DESIGN.md says that passing `cancelLabel` to `ConfirmDialog` gives "a stretched outline Cancel", but `DialogFooter` always renders the same `quiet` Cancel whatever the label.
- Fix: remove the three names from the skill (or replace them with `EmptyState variant="pane"` / `DataTable`). Reword DESIGN.md:508 to match the code: `cancelLabel` changes only the text.
- Crosses areas: yes (docs/skills)
- Risk: low ; Test: none (docs)
- Status: fixed 96483cc1. design-system skill lists existing components; DESIGN.md says cancelLabel only changes the text


## CHAT: packages/chat

### CHAT-1: Chat hint listener stops for good after one failed reconnect
- Severity: high
- Files: packages/chat/src/services/chat-hints.ts:104-138
- Problem: The LISTEN client is acquired with `Effect.promise`. If `client.connect()` or `LISTEN` rejects, for example during a short Postgres restart, the rejection is a defect. `Effect.retry(Schedule.spaced("1 second"))` only retries failures, and `tapError` only sees failures, so the forked listener fiber dies without a log and live hints stop for every session on that server until a restart. On the first start, the same defect leaves `Deferred.await(listening)` hanging, so layer construction never finishes. A client that connected but then failed `LISTEN` is never ended, because the release step only runs after a successful acquire. The `error` listener is also attached only after acquire, so an `error` emitted during the `LISTEN` queries has no handler. The listener also uses `new Error("ended")` instead of a tagged error.
- Fix: Acquire with `Effect.tryPromise` and map the error to a `Data.TaggedError` (`HintListenerLost`). Attach `client.on("error")` before `connect()`, and call `client.end()` inside the catch when `connect()` or `LISTEN` fails. Replace `new Error("ended")` with the same tagged error. Log the full cause with `Effect.tapErrorCause(Effect.logWarning)` before `Effect.retry`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (layer built against a DB URL that refuses the first connect, then accepts)
- Status: duplicate of X-1

### CHAT-2: ChatOperations.execute discards causes without logging them
- Severity: high
- Files: packages/chat/src/repositories/chat-operations.ts:195-226, packages/chat/src/repositories/chat-operations.ts:268-269
- Problem: When the provider has accepted a change but encoding or saving the receipt fails, `Effect.catchAllCause(() => Effect.fail(uncertain(...)))` throws away the cause. The same happens when saving a failed outcome fails. `failureOf` also turns a defect or interruption of `run` into a generic "awaiting confirmation" rejection. In every one of these paths nothing is logged, so a delivered-but-unrecorded write leaves no diagnostic behind.
- Fix: Before mapping to `uncertain`, log the cause. Do this in each `catchAllCause`, and in `failureOf` when `Cause.failureOption` is `None`. Use `Effect.logError("chat operation receipt not saved", cause)` with the existing `operationId`/`action` annotations. The returned errors stay the same.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/operations.integration.test.ts (add a case where `save` dies)
- Status: fixed b9cfb9b3. receipt encode/save failures and non-Rejected run exits log the cause before mapping to the same uncertain error; test where save fails after the provider accepted

### CHAT-3: Preference patches lose updates when they race
- Severity: high
- Files: packages/chat/src/repositories/chat-preferences.ts:67-97
- Problem: `set` reads the sealed blob, merges the patch in memory, seals the result and upserts it, with no transaction or lock. Two concurrent PATCHes for different fields both read the old blob, and the second write drops the first patch. This happens with web and desktop open together, or with quick toggles (`apps/web/src/chat/use-chat-preferences.ts` fires one mutation per change). The merge cannot be done in SQL because the column is sealed.
- Fix: Run `storedFor` and the upsert inside `db.transaction`, and take `pg_advisory_xact_lock(hashtext('chat-preferences:' || org || ':' || user))` first. Copy the `lockSidebar` pattern from `sidebar-writes.ts`. Pass `tx` to `storedFor`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (two concurrent `set` calls with disjoint patches both survive)
- Status: fixed c74afdf1. preference set runs in a transaction behind a per-member advisory lock; concurrent disjoint patches test (fails on old code)

### CHAT-4: Pinned and conversation-member reads skip the membership check
- Severity: medium
- Files: packages/chat/src/repositories/surfaces.ts:372-388, packages/chat/src/repositories/chat-directory.ts:310-330
- Problem: `ChatSurfaceReads.pinned(viewer, conversationId)` and `ChatDirectory.conversationMembers(viewer, conversationId)` filter only on `conversationId`. They do not check that the `Viewer` (workspace-scoped) is a member, or even that the conversation is in the same workspace. Today the only callers in `packages/chat-sync` (chat-surfaces.ts:228-236, chat-channels.ts:303) check first through `context.inConversation`. A new caller that passes a workspace viewer and a raw ID would leak private-channel pins and members.
- Fix: Make both methods take `ConversationViewer`, which already carries the membership-checked conversation, and read `viewer.conversation.id`. Alternatively, add the `chatMembership` join plus `eq(chatConversation.workspaceId, viewer.workspace.id)`. The current callers already hold a `ConversationWriter.viewer` and need only a type change.
- Crosses areas: yes (chat-sync callers)
- Risk: low ; Test: needs characterisation test (non-member viewer gets empty list)
- Status: fixed d8069ef1. ChatSurfaceReads.pinned and ChatDirectory.conversationMembers take a ConversationViewer and read viewer.conversation.id; chat-sync callers pass writer.viewer (non-members cannot build one, so no separate test)

### CHAT-5: Message pages leave out huddle participants and inviters from `members`
- Severity: medium
- Files: packages/chat/src/repositories/hydrate.ts:796-807, packages/chat/src/domain/member-refs.ts:9-36
- Problem: `referencedMembers` (used by `membersOf` for every message, thread, later, search and pinned page) collects members from system events only through `"memberId" in message.system`. It therefore misses `joined.inviterId` and `huddle.memberIds`. The web renders both by name or avatar (`apps/web/src/chat/system-text.ts:18`, `huddle-chip.tsx:31`). `domain/member-refs.ts` already has the correct `systemMembers` for `IncomingMessage`. The two copies have drifted apart.
- Fix: Export `systemMembers(system: SystemEvent | null)` from `domain/member-refs.ts`, make it take the `SystemEvent`, and use it in both `messageMembers` and `referencedMembers`. The `members` array in responses only grows, so the schema does not change.
- Crosses areas: no
- Risk: low (adds rows to `members`; names that showed as a fallback now resolve) ; Test: packages/chat/src/domain/member-refs.test.ts (extend for the shared helper)
- Status: fixed 3a90400f. inviters and huddle members via shared systemMembers(SystemEvent) in member-refs, used by hydrate.referencedMembers; unit test

### CHAT-6: The chat_events NOTIFY payload is built without a schema
- Severity: medium
- Files: packages/chat/src/repositories/chat-events.ts:82-88, packages/chat/src/services/chat-hints.ts:311-317
- Problem: The producer writes the `chat_events` payload with a hand-written `JSON.stringify({ workspaceId, organizationId, seq })`. The consumer decodes it with a `Notification` schema private to `chat-hints.ts`, and a mismatch is dropped silently by `decodeUnknownOption`. The realtime channel already does this properly: `RealtimeNotice` lives in `domain/realtime.ts` and is used to encode in `presence.ts:70` and to decode in chat-hints.
- Fix: Move `Notification` to `domain/realtime.ts` (as `ChatEventsNotice`) next to `CHAT_EVENTS_CHANNEL`. In `appendChatEvents`, encode with `Schema.encodeSync(ChatEventsNotice)` and import it in chat-hints. The wire format does not change.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts (covers appendChatEvents)
- Status: fixed 3a90400f. ChatEventsNotice schema in domain/realtime encodes in appendChatEvents and decodes in chat-hints; wire format unchanged

### CHAT-7: ChatBotGrants.link parses Slack auth account IDs itself
- Severity: medium
- Files: packages/chat/src/repositories/chat-bot-grants.ts:56-65, packages/slack/src/slack-provider.ts:135-143, packages/chat-sync/src/services/connect-chat.ts:55-67
- Problem: A provider-agnostic repository splits `linked.accountId` on `:` to get `team:member`. This copies `SlackProvider.connectionOf`, which `ChatProviderShape.connectionOf` already exposes, and puts a Slack ID format inside `packages/chat`.
- Fix: Change `link` to take a `ConnectionIdentity` (`workspaceExternalId`, `memberId`) plus `authAccountId` and `userId`. In `connect-chat.linkBot`, resolve the identity with `provider.connectionOf(account.accountId)` as `onLinked` already does for user accounts, and fail with `ChatConnectAccountMismatch` on `None`.
- Crosses areas: yes (chat-sync, slack)
- Risk: low ; Test: packages/chat/tests/bot-grants.integration.test.ts
- Status: fixed 0daf16e4. ChatBotGrants.link takes a ConnectionIdentity; connect-chat.linkBot resolves it via the Slack provider's connectionOf and fails with ChatConnectAccountMismatch on None

### CHAT-8: The file search query is written twice
- Severity: medium
- Files: packages/chat/src/repositories/search.ts:40-110, packages/chat/src/repositories/surfaces.ts:212-291
- Problem: `searchFiles` and `ChatSurfaceReads.files` contain the same `selectDistinctOn(chatFile.externalId)` join (chatFile, chatMessageFile, chatMessage, chatMembership), the same open-and-`ChatFiles.matches` filter and the same mapping into a hit. They differ only in caps, sort and the optional conversation and kind filters. One copy filters `isNull(chatMessage.deletedAt)` and the other does not.
- Fix: Extract one `visibleFileRows(db, sealed, viewer, { text, conversationId? })` into a new `repositories/visible-files.ts` that returns opened rows plus share info. Make `searchFiles` and `files` thin wrappers that apply their own filter, sort and cap. Keep the `deletedAt` filter in the shared query; `deleteMessage` already removes `chat_message_files` rows, so results do not change.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-search.integration.test.ts, packages/chat/tests/file-titles.integration.test.ts
- Status: fixed 93b4722f. visibleFiles in repositories/visible-files.ts shared by searchFiles and ChatSurfaceReads.files (deletedAt filter now in both; deleteMessage already removes file links)

### CHAT-9: The "shows in channel" rule is repeated four times
- Severity: medium
- Files: packages/chat/src/repositories/message-stream.ts:18-25, packages/chat/src/repositories/activity.ts:277-281, packages/chat/src/repositories/sidebar-unread.ts:20, packages/chat/src/domain/message-merge.ts:39-48
- Problem: Four places spell out the same rule: a message is top-level if `threadRootId is null OR threadRootId = externalId OR isBroadcast`. These are two drizzle expressions, one raw SQL string and one TS predicate. A change to the rule has to be made in four places.
- Fix: Export `showsInChannelSql` next to `joinedMembership` in a new `repositories/message-visibility.ts` and use it in `inStream`, activity `topLevel` and `unreadOf`. Keep the TS `showsInChannel` beside it so the two stay together.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts (unread and stream paths)
- Status: fixed d8069ef1. showsInChannelSql in repositories/message-visibility.ts used by message-stream inStream, activity and sidebar-unread; the TS showsInChannel stays in domain/message-merge (domain must not import repositories)

### CHAT-10: The "live membership" predicate is rewritten in seven places
- Severity: medium
- Files: packages/chat/src/repositories/search.ts:34-38, packages/chat/src/repositories/surfaces.ts:87-91, packages/chat/src/repositories/activity.ts:264-269, packages/chat/src/repositories/chat-later.ts:35-39, packages/chat/src/repositories/chat-drafts.ts:81-86, packages/chat/src/repositories/directory.ts:132-137, packages/chat/src/repositories/membership.ts:10-13, packages/chat/src/repositories/chat-directory.ts:163-168
- Problem: `accountId = viewer.accountId AND leftAt IS NULL` is redefined under several names (`visibleTo` twice, `memberOf`, `heldInMembership`, inline joins). It sits next to `joinedMembership` in `membership.ts`, which adds `preview = false`. Which surfaces include preview memberships is decided implicitly at each copy. `ChatDirectory.reachable` also re-spells `ownedBy(session)` from `viewer.ts` inline.
- Fix: In `membership.ts`, add `heldBy(accountId)`, which returns `and(eq(chatMembership.accountId, accountId), isNull(chatMembership.leftAt))`, and use it at every site above. Do not touch `joinedMembership`. In `chat-directory.reachable`, replace the four inline `chatAccount` conditions with `ownedBy(session)`; it is the same predicate.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-search.integration.test.ts, chat-store.integration.test.ts
- Status: fixed d8069ef1. heldBy(accountId) in membership.ts used at the search, surfaces, activity (x2), chat-later, chat-drafts, directory, chat-lookups, message-search and chat-reads sites; ChatDirectory.reachable uses ownedBy

### CHAT-11: The human-member count is written twice, once with hard-coded kinds
- Severity: medium
- Files: packages/chat/src/repositories/directory.ts:22-47, packages/chat/src/repositories/chat-directory.ts:270
- Problem: `memberCount` excludes `NOT_PEOPLE` through a drizzle subquery. `ChatDirectory.channels` builds the same count as a raw SQL string with `in ('bot', 'app', 'system')` typed in by hand. If `MemberKind` (packages/schema/src/chat.ts:158) changes, the two counts diverge.
- Fix: Export `humanMemberCount(conversationColumn)` from `directory.ts`, a correlated `sql<number>` subquery built from `isNonPersonMember`. Use it in `memberCount` and in the `channels` select.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (channel list memberCount excludes bots)
- Status: fixed 3a90400f. humanMemberCount subquery shared by memberCount and ChatDirectory.channels; characterisation test (bots excluded)

### CHAT-12: chat-object-kind casts DB rows with `as` and imports a service into a repository
- Severity: medium
- Files: packages/chat/src/repositories/chat-object-kind.ts:35, packages/chat/src/repositories/chat-object-kind.ts:139-163, packages/chat/src/repositories/chat-object-kind.ts:24-25
- Problem: Database strings are cast with `as ConversationId`, `as ConversationKind` and `as ChatWorkspaceId`, while the rest of the package decodes them (`Schema.decodeUnknownSync(ConversationId)`). The file also re-implements `tracedQuery` as a local untraced `query` helper. As a "repository" it imports `services/chat-links` and `ports/chat-provider`, which reverses the package's layering.
- Fix: Decode with `toConversationId`, `toWorkspaceId` and `Schema.decodeUnknownSync(ConversationKind)`, as `search.ts` and `rows.ts` do. Replace `query` with `tracedQuery("ChatObjectKind")`. Move the file to `src/services/chat-object-kind.ts` and update the `./chat-object-kind` export path in package.json; the public specifier stays the same.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (resolve and search return decoded summaries)
- Status: fixed 6e1c9f68. chat-object-kind decodes ids/kind instead of `as` casts and uses tracedQuery("ChatObjectKind"); characterisation test for search and resolve. Move to services/ rejected: the crypto architecture test only allows @avazal/crypto (SealedTables) in repositories

### CHAT-13: Effect and ES helpers are rebuilt by hand
- Severity: low
- Files: packages/chat/src/repositories/apply-messages.ts:32-47, packages/chat/src/repositories/apply-context.ts:73-79, packages/chat/src/repositories/message-stream.ts:222-227, packages/chat/src/repositories/hydrate.ts:515-521
- Problem: There is a hand-written `chunks`, a `groupByConversation` and three manual `Map<string, X[]>` push loops. Elsewhere in the repo, `Arr.chunksOf` is used (packages/mail/src/repositories/apply-changes.ts:60), and `Map.groupBy` is already used in this package (sidebar-sections.ts:50, group-titles.ts:50).
- Fix: Replace `chunks` with `Arr.chunksOf` from `effect`. Replace `groupByConversation`, the `loadAccountsByMember` loop and the `threadRepliesOf` and `loadReactions` loops with `Map.groupBy`, mapping values where needed.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts
- Status: fixed 69aabce4. Arr.chunksOf replaces chunks; Map.groupBy in groupByConversation, loadAccountsByMember, threadRepliesOf, loadReactions

### CHAT-14: The composite-key `IN` clause is built four ways
- Severity: low
- Files: packages/chat/src/repositories/hydrate.ts:482-493, packages/chat/src/repositories/hydrate.ts:685-691, packages/chat/src/repositories/surfaces.ts:181-184, packages/chat/src/repositories/message-stream.ts:212-217, packages/chat/src/repositories/chat-later.ts:69-76, packages/chat/src/repositories/chat-object-kind.ts:52-59
- Problem: `hydrate.keyed` builds a `(a, b) in (...)` tuple clause. `surfaces.loadNotes`, `message-stream.threadRepliesOf` and `loadShareReplyCounts` rebuild it by hand, and `chat-later.liveMessages` and `chat-object-kind.memberNames` use `or(...and())`, which grows the SQL linearly.
- Fix: Export `keyed` from a new `repositories/keyed.ts` (generalised to N columns) and use it at all six sites.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/message-previews.integration.test.ts
- Status: fixed d6640a38. keyed(columns, tuples) in repositories/keyed.ts used by hydrate (4 sites + share reply counts), surfaces.loadNotes, message-stream.threadRepliesOf, chat-later.liveMessages, chat-object-kind.memberNames

### CHAT-15: The message map key uses three separators
- Severity: low
- Files: packages/chat/src/domain/message-key.ts:1-2, packages/chat/src/repositories/chat-later.ts:32-33, packages/chat/src/repositories/surfaces.ts:142, packages/chat/src/repositories/surfaces.ts:188
- Problem: `messageKey` uses `\u0000`. `chat-later.keyOf` and the huddle-notes map build the same conversation and message key with `:`.
- Fix: Use `messageKey` in `chat-later.ts` and in `surfaces.loadNotes` and `partitionHuddles`, and delete `keyOf`.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts
- Status: fixed 3a90400f. surfaces huddle notes and chat-later use messageKey; keyOf deleted

### CHAT-16: Promise.all inside repositories
- Severity: low
- Files: packages/chat/src/repositories/activity.ts:246-252, packages/chat/src/repositories/chat-later.ts:155-170, packages/chat/src/services/realtime.ts:111-115
- Problem: Concurrency is built with nested `Promise.all` inside `Effect.promise`/`traced`. This goes against the code-standards table and loses per-branch spans.
- Fix: Make `activityHits` and `beatIn` return Effects (wrap each query in `Effect.promise`/`tracedQuery`). Combine them with `Effect.all(..., { concurrency: "unbounded" })`, as `hydrateMessages` does. In `ChatLater.list`, use `Effect.all` over the two queries.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (activity tab "all" ordering)
- Status: fixed d6640a38. activityHits returns an Effect (Effect.all/forEach with a span per source), ChatLater.list uses Effect.all, heartbeat uses Effect.forEach over beatIn; covered by apps/server chat-read-api/realtime integration tests

### CHAT-17: Conversation-ID minting throws a plain `Error`
- Severity: low
- Files: packages/chat/src/repositories/chat-store.ts:189-195
- Problem: `mintConversationId` throws `new Error("ran out of minted conversation ids")` inside the transaction. That becomes an anonymous defect.
- Fix: Mint lazily instead. Pass `run` and call `context.run(makeBrandedId(ConversationId, "chcv"))` in `upsertConversation`, which removes the pre-minted queue and the throw. Alternatively, use `Effect.dieMessage` from the caller.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts
- Status: fixed 3a90400f. conversation ids minted lazily via context.run(makeBrandedId) in upsertConversation; queue and plain Error removed

### CHAT-18: Exported values used only in their own file
- Severity: low
- Files: packages/chat/src/repositories/chat-store.ts:96, packages/chat/src/repositories/chat-events.ts:47, packages/chat/src/repositories/presence.ts:15, packages/chat/src/domain/search-plan.ts:26, packages/chat/src/domain/jobs.ts:68
- Problem: `planSteps`, `uniqueEvents`, `POLL_EVERY_MS`, `normalizeQuery` and `CHAT_SCHEDULE_GROUP` are exported, but no file in apps or packages imports them, tests included.
- Fix: Remove the `export` keyword from each.
- Crosses areas: no
- Risk: low ; Test: `bun run typecheck` and `bun run knip`
- Status: fixed 3a90400f. five file-local values unexported

### CHAT-19: chat-lookups re-exports the viewer types
- Severity: low
- Files: packages/chat/src/repositories/chat-lookups.ts:27
- Problem: `export type { ConversationViewer, Viewer } from "./viewer"` is a re-export, which breaks the no-barrel rule. `@avazal/chat/viewer` is already a public export.
- Fix: Change the importers (apps/server/src/adapters/document-source-identity.ts:2, packages/chat-sync/src/services/write-context.ts:6-7) to import these types from `@avazal/chat/viewer`, then delete the re-export.
- Crosses areas: yes (chat-sync, server)
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 3a90400f. re-export removed; server and chat-sync import viewer types from @avazal/chat/viewer

### CHAT-20: `SearchHasFilter` duplicates the `SearchHas` schema
- Severity: low
- Files: packages/chat/src/ports/chat-provider.ts:138, packages/schema/src/chat-search-api.ts:18
- Problem: `SearchHasFilter` is a hand-written union with the same literals as the `SearchHas` schema type.
- Fix: Delete `SearchHasFilter` and type `ProviderSearchQuery.has` as `SearchHas | null`. Update the one other importer.
- Crosses areas: yes (provider implementing ProviderSearchQuery)
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 3a90400f. SearchHasFilter deleted; ProviderSearchQuery.has is SearchHas (slack mapping import updated)

### CHAT-21: Raw table name in `mentionedIn`
- Severity: low
- Files: packages/chat/src/repositories/sidebar-unread.ts:26-35
- Problem: The subquery uses the literal `chat_mentions mn` and its column names instead of the `chatMention` drizzle table that `apply-messages.ts` uses. A rename in the schema would not be caught by typecheck.
- Fix: Rewrite with `${chatMention}`, `${chatMention.conversationId}`, `${chatMention.messageId}` and `${chatMention.target}`, or `inArray(chatMention.target, targets)`.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts (sidebar mentions)
- Status: fixed 3a90400f. mentionedIn uses chatMention columns and inArray

### CHAT-22: Sealed-table definitions live in two kinds of place
- Severity: low
- Files: packages/chat/src/repositories/chat-preferences.ts:15-19, packages/chat/src/repositories/task-views.ts:11-15, packages/chat/src/repositories/chat-drafts.ts:27-31, packages/chat/src/repositories/chat-scheduled-metadata.ts:15-19, packages/chat/src/repositories/chat-operations.ts:298-307, packages/chat/src/repositories/sealed-tables.ts
- Problem: Nine sealed tables are defined in `sealed-tables.ts`. The other five are declared inside their service files, so `sealed-registry.ts` has to import from five services.
- Fix: Move the five `sealedTable(...)` declarations (and the operations `Record` schema) into `sealed-tables.ts`, and point the services and `sealed-registry.ts` at it. The definitions stay identical, so the sealed format does not change.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/key-lifecycle.integration.test.ts, chat-at-rest.integration.test.ts
- Status: fixed 72a93631. Drafts, Preferences, ScheduledMetadata, TaskViews, Operations (+ OperationRecord) declared in sealed-tables.ts, unchanged; registry imports only sealed-tables

### CHAT-23: Sidebar sections are upserted one row at a time
- Severity: low
- Files: packages/chat/src/repositories/sidebar-writes.ts:31-45
- Problem: `writeSidebar` runs one `INSERT ... ON CONFLICT` per section inside the advisory-locked transaction.
- Fix: Run a single `tx.insert(chatSidebarSection).values([...rows]).onConflictDoUpdate({ target: id, set: { name: sql\`excluded.name\`, emoji: sql\`excluded.emoji\`, position: sql\`excluded.position\`, collapsed: sql\`excluded.collapsed\`, updatedAt: at } })`, guarded by `rows.length > 0`.
- Crosses areas: no (note: another session is editing sidebar membership here; coordinate)
- Risk: low ; Test: packages/chat/tests/chat-tables.integration.test.ts
- Status: rejected. one INSERT ... ON CONFLICT fails ("cannot affect row a second time") if a request repeats a section id, which the per-row loop tolerates; not worth a behaviour change in the contended sidebar file

### CHAT-24: Service methods missing spans and `Tag.of`
- Severity: low
- Files: packages/chat/src/repositories/chat-scheduled-metadata.ts:55-63, packages/chat/src/repositories/chat-bot-grants.ts:190-195, packages/chat/src/repositories/chat-events.ts:196, packages/chat/src/repositories/chat-reads.ts:745-757, packages/chat/src/repositories/chat-accounts.ts:318-327, packages/chat/src/repositories/chat-reads.ts:712-729
- Problem: `ChatScheduledMetadata.snapshot` and `ChatBotGrants.remove` have no `withSpan`, which the effect skill requires for every exported method. `ChatEvents`, `ChatReads` and `ChatAccounts` return plain objects instead of `Tag.of(...)`. `ChatReads.members` re-implements the `forViewer` helper that its siblings use.
- Fix: Add `Effect.withSpan("ChatScheduledMetadata.snapshot")` and `Effect.withSpan("ChatBotGrants.remove")`. Wrap the three returns in `ChatEvents.of`, `ChatReads.of` and `ChatAccounts.of`. Rewrite `members` with `forViewer("members")`.
- Crosses areas: no
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 3a90400f. spans on ChatScheduledMetadata.snapshot and ChatBotGrants.remove; ChatEvents/ChatReads/ChatAccounts.of; ChatReads.members via forViewer

### CHAT-25: Oversized files that mix responsibilities
- Severity: low
- Files: packages/chat/src/repositories/chat-reads.ts (759), packages/chat/src/repositories/apply-messages.ts (636), packages/chat/src/ports/chat-provider.ts (502), packages/chat/src/repositories/chat-directory.ts (496), packages/chat/src/repositories/surfaces.ts (440), packages/chat/src/repositories/hydrate.ts (405)
- Problem: Six files are two to four times the 200-line limit:
  - `chat-reads.ts` holds eleven unrelated read surfaces (workspaces, sidebar, messages, threads, activity, emoji and more).
  - `apply-messages.ts` mixes stored-row loading, merge planning, writes, derived-table rebuilds, pin and delete.
  - `hydrate.ts` holds five independent loaders.
- Fix: Split along the existing seams:
  - `chat-reads.ts`: move `sidebar`, `threads` and `activity` into `sidebar-read.ts`, `threads-read.ts` and `activity-read.ts` (pure Effect functions over `db` and `sealed`), and keep `ChatReadsLive` as the wiring.
  - `apply-messages.ts`: move `replaceDerived` to `apply-derived.ts` and `pinMessage`/`deleteMessage` to `apply-message-lifecycle.ts`.
  - `hydrate.ts`: move the reaction, file, following and root-preview loaders to `hydrate-loaders.ts`.
  - `chat-provider.ts`: move the request and response interfaces to `ports/chat-provider-types.ts`.
- Crosses areas: no
- Risk: low ; Test: packages/chat/tests/chat-store.integration.test.ts, chat-search.integration.test.ts
- Status: deferred. stopped for wrap-up; split prepared and typechecked (chat-provider-types, apply-derived/apply-message-lifecycle, hydrate-loaders, sidebar/activity/threads-read) in scratchpad/swc-unlanded-all.patch (stacked with CSYNC-21/DB-11; needs regenerating against main)


## CSYNC: packages/chat-sync

### CSYNC-1: A transient history failure marks the conversation's backfill complete for good
- Severity: high
- Files: packages/chat-sync/src/services/backfill.ts:96-128, packages/chat-sync/src/services/backfill-store.ts:268-289, packages/chat-sync/src/services/backfill-store.ts:80-89, packages/chat-sync/src/services/backfill-store.ts:314-326
- Problem: `Backfill.step` turns a `Transient` from `session.history` into an empty page with `next: none`. It does the same when `asAccount` returns `None` because auth was revoked. It then calls `backfills.record`, which treats `next: none` as finished, so it sets `backfillCompletedAt = now` and `backfillPageToken = null`. One 5xx or timeout therefore ends that conversation's history import for good. `reopen` (used when historyDays grows) requires a non-null page token, so it can't revive the conversation either.
- Fix: In `step`, remove the `catchTag("Transient", ...)` so the error reaches the queue's retry, which is how every other history job already behaves. When `page` is `Option.none()` (auth revoked), return `false` without calling `backfills.record` or enqueuing the next step. Delete the `Option.getOrElse` empty-page fallback.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (a fake session that fails `history` with Transient once, then asserts `backfill_completed_at` stays null and `backfill_page_token` is kept)
- Status: fixed 215d4011. history Transient reaches the job retry; an auth-revoked page skips record (chain continues; the account is no longer a candidate). Integration test added

### CSYNC-2: The membership sync race can mark a channel left and delete it
- Severity: high
- Files: packages/chat-sync/src/services/workspace-sync.ts:173-200, packages/chat/src/repositories/apply-conversations.ts:199-227, packages/chat/src/repositories/apply-conversations.ts:147-168
- Problem: `syncConversations` pages through `listConversations` first, which can take minutes on large workspaces. Only after that does it read `store.joinedConversations(account.id)` and mark every joined conversation missing from the listing as `left`. A join that lands in the meantime counts as unlisted: it can come from webhook ingest (queue group `chat:<ws>`) or from `ChatChannels.join`, while this job runs in `chat:<ws>:sync`. `leave` has no timestamp guard, so the membership is set to left. `dropIfOrphaned` then deletes the conversation row and emits `conversation.removed`.
- Fix: Read `store.joinedConversations(account.id)` once before `access.asAccount(... changePages(session.listConversations) ...)` starts, and use that snapshot as `joined` in `unlistedMemberships`. Take `at` from the same pre-listing clock read. Memberships joined during the listing are then never candidates.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/membership-truth.integration.test.ts (add a case that applies a join between listing pages)
- Status: fixed 090e95a8. joined memberships and clock read before listing; integration test joins mid-listing

### CSYNC-3: Webhook follow-up fetches swallow Transient, so the job succeeds and data is lost
- Severity: high
- Files: packages/chat-sync/src/services/ingest.ts:163-199, packages/chat-sync/src/services/ingest.ts:315-342, packages/chat-sync/src/services/ingest.ts:367-387
- Problem: `firstSeeing` maps each account's `Transient` to `succeedNone` without logging and moves to the next account. If every account fails transiently, `fetchConversation` logs the misleading "no account can see conversation" and `fetchReplies` just returns. In `process`, the changes are then applied for a conversation that is still unknown, and `ChatStore.apply` silently drops changes for unknown conversation ids. The ingest or replies job completes, so the new conversation's message is never stored. Reconcile only covers known conversations.
- Fix: In `firstSeeing`, keep the last `Transient` (for example with `Effect.either` per account) and log it with `Effect.logWarning` and `reason`. If no account returned a page and at least one failed with `Transient`, fail with that `Transient` so the job retries. Return `false` only when every account answered `None` (auth revoked).
- Crosses areas: no
- Risk: medium (more retries of ChatIngest/ChatFetchReplies under provider outages) ; Test: packages/chat-sync/tests/sync-reliability.integration.test.ts (add a Transient-on-conversationInfo case)
- Status: fixed ee250f1a. firstSeeing logs each Transient and fails with it when no account answered; integration test

### CSYNC-4: `catchAllCause` after a successful provider write hides defects and interrupts
- Severity: high
- Files: packages/chat-sync/src/services/chat-writes.ts:397-407, packages/chat-sync/src/services/chat-writes.ts:457-467, packages/chat-sync/src/services/chat-featured-workflows.ts:90-100, packages/chat-sync/src/services/chat-me.ts:136-145
- Problem: Four sites wrap a local follow-up in `Effect.catchAllCause(() => Effect.fail(new Rejected({ outcome: "delivered" })))`: `metadata.save`, `metadata.remove`, the featured-workflows re-read, and the profile refresh. The cause is never logged, so database defects and fiber interruption (including client disconnects) become a user-facing `Rejected` with no trace. The same block is copied four times.
- Fix: Add one helper in `domain/write-rejection.ts`, `deliveredButStale(reason)`, that does `Effect.catchAllCause((cause) => Cause.isInterruptedOnly(cause) ? Effect.failCause(cause) : Effect.logError("chat write follow-up failed", cause).pipe(Effect.zipRight(Effect.fail(new Rejected({ reason, outcome: "delivered" })))))`. Use it at all four sites. The copy strings stay the same.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/write-rejection.test.ts (extend for the helper)
- Status: fixed e6157cdc. deliveredButStale helper logs cause, passes interrupts; used at 4 sites; unit tests

### CSYNC-5: Provider search errors bypass reconnect handling and are never logged
- Severity: medium
- Files: packages/chat-sync/src/services/chat-search.ts:95-125
- Problem: `providerHits` wraps `chat.searchMessages` in an inner `Effect.either` inside `writer.run`, then another `Effect.either` outside. Provider errors therefore never reach `writer.guard`'s `tapErrorTag("AuthRevoked", requireReconnect)`, so a revoked token found by search doesn't flag the account for reconnect. Neither branch logs anything, and the nested Either makes the control flow hard to follow.
- Fix: Inside `run`, use `chat.searchMessages(...).pipe(Effect.map(Either.right), Effect.catchTags({ RateLimited: () => Effect.succeed(Either.left("busy")), Transient: ..., ProviderUnavailable: ... }))` and leave `AuthRevoked` in the error channel so `guard` sees it. Outside, catch the `Rejected` with `Effect.logWarning("chat provider search unavailable")` and return `unanswered("unavailable")`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 31385545. search errors map inside run, AuthRevoked reaches writer guard (requireReconnect); logged; server integration test

### CSYNC-6: An import batch with `hasMore` but no readable messages completes the backfill
- Severity: medium
- Files: packages/chat-sync/src/services/chat-message-import.ts:64-90, packages/chat-sync/src/services/chat-message-import.ts:121-149, packages/chat-sync/src/domain/message-trust.ts:23-32
- Problem: `recordPage` takes the boundary from `oldestTs(page.messages)`, where `messages` has already dropped undecodable and future-dated entries. If a batch has `backfill.hasMore === true` but none of its messages survive, the boundary is `None`. `backfills.record` then treats that as finished and permanently completes the conversation with a null page token, the same end state as CSYNC-1.
- Fix: In `recordPage`, when `backfill.hasMore` is true and `oldestTs` is `None`, skip `backfills.record`, return `Option.none()` and log a warning. Equivalently, take the boundary from the raw batch's `ts` values before the decode and clock filters.
- Crosses areas: yes (DESKTOP: apps/desktop/src/main/slack/import-api is the caller)
- Risk: low ; Test: needs characterisation test
- Status: fixed 04cb0b26. hasMore batch with no readable messages skips record and logs; server integration test

### CSYNC-7: A failed prune in the sweep blocks every recovery enqueue
- Severity: medium
- Files: packages/chat-sync/src/services/sweep.ts:72-111, packages/chat-sync/src/services/sweep.ts:244-280
- Problem: `sweep()` runs `prune(now)` first: four unbounded `DELETE`s in one `Effect.promise`, so any rejection is a defect. A statement timeout on a large `chat_events` or `chat_messages` delete kills the sweep before it enqueues reconciles, resumes stuck `connecting` workspaces or restarts stalled backfills. Those recovery paths are what the rest of the package relies on ("the sweep reconciles later").
- Fix: Run the recovery enqueues before `prune`. Alternatively, wrap `prune` with `Effect.tryPromise` plus `Effect.catchAll(logWarning("chat sweep prune failed"))` so it's isolated. Keep the queries as they are.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 38d1fb7a. recovery enqueues run before prune; prune is tryPromise and a failure is logged

### CSYNC-8: Search seed and window loops throw away completed progress on a mid-loop failure
- Severity: medium
- Files: packages/chat-sync/src/services/search-backfill.ts:224-290, packages/chat-sync/src/services/search-backfill.ts:305-362
- Problem: `runSeed` makes up to 30 `search.messages` calls in `Effect.iterate`, and `windowPages` makes up to 3. A `RateLimited` or `Transient` on call k discards the plan. No `searches.record` happens for conversations already marked full (`plan.excluded`), and `markAccountSeeded` isn't set. Every retry starts from page 1 and spends the same budget again. On Slack's tier-2 search limit this can repeat indefinitely.
- Fix: Carry the latest plan in a `Ref` during `runSeed`. On failure, run `seedOutcomes` on that plan and record the conversations that are already full before re-raising. The next run's `startSeed` then excludes them through `seededConversations`.
- Crosses areas: no
- Risk: medium ; Test: packages/chat-sync/tests/search-backfill.integration.test.ts (add RateLimited mid-seed)
- Status: fixed fd0dbe9f. seed tracks the latest plan in a Ref and records filled conversations before a mid-seed error propagates; integration test (window loop unchanged)

### CSYNC-9: Slack-specific runtime imports are declared as a devDependency
- Severity: medium
- Files: packages/chat-sync/package.json:44-62, packages/chat-sync/src/services/chat-message-import.ts:15-16, packages/chat-sync/src/domain/message-trust.ts:1
- Problem: `chat-message-import.ts` imports runtime values from `@avazal/slack` (`historyChanges`, the `SlackMessage` schema), but `@avazal/slack` is only listed under `devDependencies`. It resolves today only through workspace hoisting. It also ties the provider-agnostic sync package to Slack's wire types.
- Fix: Move `@avazal/slack` from `devDependencies` to `dependencies` in packages/chat-sync/package.json. Local follow-up: route import decoding through a `ChatProviderShape` method so chat-sync stops importing Slack directly.
- Crosses areas: yes (SLACK)
- Risk: low ; Test: `bun run knip`, `bun run typecheck`
- Status: fixed 29faf96f. @avazal/slack and @avazal/crypto moved to dependencies. Local follow-up: route import decoding through a ChatProviderShape method so chat-sync stops importing Slack directly

### CSYNC-10: Slack timestamp helpers are re-implemented with float math
- Severity: medium
- Files: packages/chat-sync/src/domain/message-trust.ts:4-32, packages/chat-sync/src/services/chat-message-import-plan.ts:5-12, packages/slack/src/mapping/ts.ts:8-31, packages/slack/src/slack-writes.ts:135
- Problem: `message-trust.ts` converts and compares Slack `ts` with `Number(ts) * 1000` and `Number(a) < Number(b)`. `chat-message-import-plan.ts` builds ts strings by hand. `packages/slack` already has `tsToDate` and `compareTs`, which are exact to the microsecond, plus a millis-to-ts formatter. `Number()` on a 16-digit ts can't separate neighbouring microseconds, so `oldestTs` can pick the wrong boundary.
- Fix: Export `./ts` (`tsToDate`, `compareTs`, and a `millisToTs` lifted from slack-writes.ts:135) from packages/slack/package.json. Use them in `notAfter`, `trustedImport`, `oldestTs` and `tsOf`, and drop `MILLIS_PER_SECOND`.
- Crosses areas: yes (SLACK)
- Risk: low ; Test: needs characterisation test (message-trust has none)
- Status: fixed 075ba7b8. ./ts export already on main; chat-sync notAfter/trustedImport use tsToDate, oldestTs uses compareTs, MILLIS_PER_SECOND moved local to import plan; tsOf kept (whole-second format differs from slack-writes nowTs); characterisation test added

### CSYNC-11: ProviderAccess and WriteContext duplicate token and session resolution
- Severity: medium
- Files: packages/chat-sync/src/services/provider-access.ts:47-69, packages/chat-sync/src/services/write-context.ts:94-119
- Problem: Both services repeat the same logic: if the provider is `tokenless`, use `Redacted.make("")`, otherwise call `tokens.accessToken`, then `provider.session(token, self?)`, and on `AuthRevoked` call `accounts.requireReconnect(accountId)`. A change to token handling has to be made twice.
- Fix: Add `sessionFor(provider, accountId, self?)` to `ChatTokens` (or a small module next to it) that returns `{ session, token }`. Have `ProviderAccess.asAccount` and `WriteContext.writerFor` call it. Each keeps its own `AuthRevoked` mapping (to `Option.none` or `Rejected`).
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-sync.integration.test.ts
- Status: fixed 5f666780. providerToken helper in chat-tokens used by ProviderAccess and WriteContext; AuthRevoked mapping stays per caller

### CSYNC-12: SQL lives in orchestration services, with mixed Effect.promise and tracedQuery
- Severity: medium
- Files: packages/chat-sync/src/services/sweep.ts:72-235, packages/chat-sync/src/services/reconcile.ts:363-409, packages/chat-sync/src/services/directory-sync.ts:55-126, packages/chat-sync/src/services/member-resolve.ts:49-111, packages/chat-sync/src/services/poll-presence.ts:304-306, packages/chat-sync/src/services/import-settings.ts:61-127
- Problem: These services build drizzle queries inline next to provider calls and job orchestration. The package already uses `*-store` services for persistence (`SyncStore`, `BackfillStore`, `SearchStore`). The inline queries use bare `Effect.promise`, so they get no `Store.method` spans, unlike `SyncStore`, which goes through `tracedQuery`.
- Fix: Move the queries into the existing stores as named methods (`SyncStore` or a new `SweepStore` for `prune`, `active`, `backedUp`, `stuckConnecting` and `stalledBackfills`). Wrap them with `tracedQuery`. The services keep only orchestration.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-sync.integration.test.ts
- Status: fixed 7372e06e. remainder: ReconcileStore, DirectoryStore (directory-sync + member-resolve), ChatImportSettingsStore writes, traced presence poll query

### CSYNC-13: `refreshReads` fetches a token and the full conversation list for each conversation
- Severity: low
- Files: packages/chat-sync/src/services/reconcile.ts:463-468, packages/chat-sync/src/services/reconcile.ts:477-519
- Problem: `refreshReads` calls `access.asAccount` once per conversation, which means one token lookup each (a DB query plus Connections), for up to 50 per job. `reconcile` calls `refreshReads(accountId, [id])` for each unread account, and each call loads every conversation of that account just to pick out one.
- Fix: Call `access.asAccount` once around the `Effect.forEach`, keeping the per-conversation `catchTag("Transient")` inside. In `reconcile`, build the `SyncConversation` directly from `target` instead of reloading through `store.accountConversations`.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-sync.integration.test.ts
- Status: fixed 94e643f1. one asAccount around the read refresh batch; reconcile passes the target conversation instead of reloading the account's list

### CSYNC-14: Silent provider fallbacks in pins and tab titles
- Severity: low
- Files: packages/chat-sync/src/services/chat-surfaces.ts:218-226, packages/chat-sync/src/services/chat-tab-titles.ts:143-156
- Problem: `pins` maps `RateLimited` and `Transient` to `succeedNone` without logging. `titles` runs `Effect.forkDaemon(Effect.ignore(fetched))` and `Effect.orElseSucceed(() => null)`, so title fetch failures leave no trace.
- Fix: Add `Effect.tapError((error) => Effect.logWarning("chat pins refresh skipped").pipe(Effect.annotateLogs({ reason: error._tag })))` before the fallbacks. In tab titles, replace `Effect.ignore` with `Effect.ignoreLogged` and put the same `tapError` log before `orElseSucceed`.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-tab-titles.test.ts
- Status: fixed c47917c3. pins and tab title fetch failures logged with reason

### CSYNC-15: Roster offset paging skips or repeats channels when memberships change
- Severity: low
- Files: packages/chat-sync/src/services/directory-sync.ts:177-221, packages/chat-sync/src/services/workspace-sync.ts:325-346
- Problem: Each `ChatSyncRosters` job recomputes `rosterPairs` from live memberships and slices by a numeric `offset`. A join or leave between chunks shifts the list, so some channels are never refreshed in that pass and others are refreshed twice.
- Fix: Local follow-up, because it changes the queued job payload shape: page by the last `externalId` instead of an offset. In the meantime, sort `rosterPairs` deterministically by `externalId` across accounts, so only real membership changes shift the list.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: local follow-up. page ChatSyncRosters by last externalId instead of offset (changes queued payload). Interim fixed 4c11aade: roster pairs sorted by conversation across accounts

### CSYNC-16: `setHistoryDays` reads then writes without atomicity
- Severity: low
- Files: packages/chat-sync/src/services/sync-store.ts:169-183, packages/chat-sync/src/services/account-control.ts:44-63
- Problem: The previous `historyDays` is read with a SELECT and then overwritten with a separate UPDATE, outside a transaction. Two concurrent admin changes can both see the same "before", so `ChatAccountControl` reopens backfills wrongly or misses a reopen.
- Fix: Do it in a single statement: `UPDATE chat_workspaces w SET history_days = $1 FROM (SELECT id, history_days FROM chat_workspaces WHERE id = $2 FOR UPDATE) old WHERE w.id = old.id RETURNING old.history_days`. Alternatively, wrap both statements in `db.transaction` with `.for("update")` on the select.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 8a10f076. setHistoryDays runs in one transaction with SELECT ... FOR UPDATE

### CSYNC-17: Duplicated `importable` predicate in sweep
- Severity: low
- Files: packages/chat-sync/src/services/sweep.ts:132-135, packages/chat-sync/src/services/sync-store.ts:36-40
- Problem: `sweep.active` re-implements the importable rule (`importEnabled OR workspace.importMode = 'all'`) that `sync-store.ts` already exports as `importable`.
- Fix: Import `importable` from `./sync-store` and use it in place of the inline `or(...)` (the workspace join already exists, and the predicate is self-contained).
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-sync.integration.test.ts
- Status: fixed 38d1fb7a. sweep.active uses importable from sync-store

### CSYNC-18: connect-chat builds a second ChatTokens layer by hand
- Severity: low
- Files: packages/chat-sync/src/services/connect-chat.ts:162, packages/chat-sync/src/services/chat-tokens.ts:20-60
- Problem: `ChatConnectLive` provides `Layer.effect(ChatTokens, makeChatTokens)`, which is the same thing as the exported `ChatTokensLive`. `makeChatTokens` is exported only to make this copy possible.
- Fix: Use `ChatTokensLive` in connect-chat.ts and stop exporting `makeChatTokens`.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-disconnect.test.ts
- Status: fixed 1c70b60b. ChatConnectLive provides ChatTokensLive; makeChatTokens unexported

### CSYNC-19: Exports used only inside their own file
- Severity: low
- Files: packages/chat-sync/src/services/chat-sync.ts:20, packages/chat-sync/src/services/backfill.ts:26
- Problem: `HISTORY_JOB_STALE_AFTER` and `HistoryLimits` are exported but never referenced outside their file.
- Fix: Remove the `export` keyword from both.
- Crosses areas: no
- Risk: low ; Test: `bun run knip`, `bun run typecheck`
- Status: fixed 9b8c2a76. HISTORY_JOB_STALE_AFTER and HistoryLimits unexported

### CSYNC-20: Repeated id decoder constants
- Severity: low
- Files: packages/chat-sync/src/services/sync-store.ts:27-30, packages/chat-sync/src/services/sweep.ts:42-43, packages/chat-sync/src/services/write-context.ts:36-38, packages/chat-sync/src/services/chat-channels.ts:35-36, packages/chat-sync/src/services/reconcile.ts:322, packages/chat/src/repositories/chat-reads.ts:93-96
- Problem: `const toWorkspaceId/toAccountId/toConversationId/toExternalId = Schema.decode...Sync(...)` is redefined 52 times across chat-sync and chat. Some files decode `ExternalId` while others use `ExternalId.make` on the same database columns.
- Fix: Export these decoders once from `@avazal/schema/chat-ids` (next to the brands), import them everywhere, and use the decoder consistently for DB rows.
- Crosses areas: yes (CHAT, SCHEMA)
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 839cc848. toWorkspaceId/toAccountId/toConversationId/toExternalId exported from @avazal/schema/chat-ids and used in 40 files; ExternalId.make on DB columns left as is (it validates the same brand)

### CSYNC-21: Oversized service files mixing responsibilities
- Severity: low
- Files: packages/chat-sync/src/services/chat-writes.ts:1-549, packages/chat-sync/src/services/chat-channels.ts:1-421, packages/chat-sync/src/services/chat-surfaces.ts:1-414, packages/chat-sync/src/services/ingest.ts:1-391, packages/chat-sync/src/services/workspace-sync.ts:1-353
- Problem: All five files are well past the 200-line limit. `chat-writes.ts` mixes message writes, scheduling (schedule, scheduled, unschedule, plus metadata reconciliation) and read cursors. `ingest.ts` mixes webhook receipt and enqueue with job-side processing and follow-up dispatch.
- Fix: Split along existing seams. From chat-writes, move scheduling to `chat-scheduled-writes.ts` and `read` to `chat-read-writes.ts`. From ingest, move `receive`/`enqueueDelivery` to `ingest-receive.ts` and `followUp` to `ingest-follow-ups.ts`. From workspace-sync, move `drainUntil` to `domain/`. Package exports stay the same.
- Crosses areas: no
- Risk: low ; Test: packages/chat-sync/tests/chat-sync.integration.test.ts
- Status: deferred. stopped for wrap-up; split prepared and typechecked (chat-scheduled-writes, chat-read-writes, ingest-receive, ingest-follow-ups, domain/drain-until, chat-channel-members, chat-surface-files, domain/pin-changes) in scratchpad/swc-unlanded-all.patch


## SLK: packages/slack

### SLK-1: Thread replies fetch only the first page, capped at 15 replies for an unlisted app
- Severity: high
- Files: packages/slack/src/slack-session.ts:221, packages/slack/src/tiers.ts:103, packages/slack/src/tiers.ts:123, packages/chat-sync/src/services/ingest.ts:367, packages/chat/src/ports/chat-provider.ts:379
- Problem: `session.replies` makes one `conversations.replies` call with `limit: pageLimit(..., 200)`. That is 15 when `SLACK_APP_LISTED` is false, which is the default. It returns `nextCursor(result)`, but the port has no cursor parameter, and `ChatIngest.fetchReplies`/`firstSeeing` apply only `page.changes`. Slack returns replies oldest first, so a backfilled thread longer than 15 replies (200 when listed) never gets its newer replies, and nothing reports the gap. `taskComments` is the only caller that reads `next`, and only as a "has more" flag.
- Fix: in `slack-session.ts`, build `replies` on `cursorPages` (as `scheduled`/`memberIds` already do), passing `cursor` and collecting every page's messages into one `historyChanges` call. Return `Option.none()` when the walk completes, or keep the last cursor when a page bound such as `Stream.take(n)` is hit, so `taskComments` still gets its flag. With the unlisted budget (one call per minute) a long thread hits `MAX_BUDGET_WAIT` and fails `RateLimited`. The job then retries, so check that `ChatFetchReplies` retry semantics allow this before shipping. The port and job payload stay unchanged.
- Crosses areas: yes (chat-sync ingest consumes it)
- Risk: medium ; Test: needs characterisation test (slack-fake already pages `conversations.replies`, see packages/slack-fake/src/methods/conversations.ts:114)
- Status: fixed 0c201429. replies walk every conversations.replies page via cursorPages (slack-replies.ts); a rate limit after page 1 keeps pages read, logs, returns the cursor as next (unlisted apps get what they got before, no retry loop); port and job payload unchanged; fake-backed test added

### SLK-2: Signed deliveries and known events that fail to decode are dropped without a log
- Severity: medium
- Files: packages/slack/src/slack-provider.ts:55, packages/slack/src/slack-provider.ts:145, packages/slack/src/mapping/event-handler.ts:21
- Problem: `decodeSlackDelivery` maps a delivery that fails `SlackDelivery` to `deliveryId: "undecodable:<hash>"` with no changes. `decoded(...)` maps a known event type (`message`, `reaction_added`, `channel_rename`, …) whose payload fails its schema to `NOTHING`. No code in the repo logs either case (`rg undecodable` finds nothing in chat-sync or the server), so if Slack changes an event shape, events are silently lost after the signature was verified.
- Fix: add an `undecoded: Option<string>` (the event type, or `"delivery"`) to the internal `MappedEvent`/decode result, set it in `decoded`'s `onNone` and in the `Either.isLeft` branch. In `provider.decode` (already an Effect), `Effect.logWarning("slack delivery undecodable")` with `annotateLogs({ eventType, deliveryId })` when it is set. `DecodedDelivery` returned to chat stays the same.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/mapping-events.test.ts (add a case asserting the warning)
- Status: fixed fab62b92. undecodable deliveries and known events failing their schema log a warning with eventType and deliveryId

### SLK-3: An HTTP 200 `ratelimited` body neither penalizes the bucket nor retries
- Severity: medium
- Files: packages/slack/src/wire.ts:91, packages/slack/src/wire.ts:233, packages/slack/src/wire.ts:253, packages/slack/src/wire.ts:282
- Problem: only the `status === 429` branch calls `penalize` and reads `Retry-After`. An `ok:false, error:"ratelimited"` envelope goes through `failureOf`, which returns `RateLimited({ retryAfter: 30s })`. That skips `penalize`, so other fibers keep spending the same bucket. Because 30s > `MAX_BUDGET_WAIT` (10s), the call is never retried either, even when the response carried a short `Retry-After`. The desktop client treats both cases the same way (apps/desktop/src/main/slack/slack-errors.ts:59).
- Fix: in `once`, treat `envelope.value.error === "ratelimited"` like the 429 branch: compute `wait` with `retryAfter(response.headers["retry-after"], RATE_LIMIT_FALLBACK)`, `penalize`, then fail `RateLimited({ retryAfter: wait })`. Drop the `"ratelimited"` case from `failureOf`.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/wire.test.ts (add a 200 + `ratelimited` + `Retry-After: 1` case)
- Status: fixed af90b3f7. 200 ratelimited envelope reads Retry-After, penalizes and retries like a 429

### SLK-4: `updateTask` reports "no longer in the list" after a successful write on large lists
- Severity: medium
- Files: packages/slack/src/slack-surfaces.ts:67, packages/slack/src/slack-surfaces.ts:96, packages/slack/src/slack-surfaces.ts:251
- Problem: `listItems` stops after `ITEM_PAGES` (10 × 100) with `Stream.take`, without saying it stopped. `tasks` silently returns a truncated list. `updateTask` writes the cell and then rereads up to 10 pages to find the row, so when the row sits past item 1000 the user gets `Rejected("This item is no longer in the list")` for an update Slack applied. Each update also costs up to 10 extra tier-3 calls (about 12s of budget).
- Fix: after `slackLists.items.update`, stop rereading the whole list: walk `cursorPages` with `Stream.find((item) => item.id === itemId)` (or `Stream.takeUntil`) and no page cap, so the reread stops at the row. If the row is still not found, fail `OutcomeUnknown` rather than `Rejected`, because the write went through.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (packages/slack/tests/list-real.test.ts covers mapping only)
- Status: fixed a155cb17. reread walks pages until the row is found and stops (no 10-page cap). Kept Rejected (not OutcomeUnknown) for a truly missing row so user-facing copy is unchanged

### SLK-5: HTTP calls outside `SlackWire` have no timeout
- Severity: medium
- Files: packages/slack/src/slack-writes.ts:373, packages/slack/src/slack-files.ts:69, packages/slack/src/slack-files.ts:101, packages/slack/src/oauth.ts:42
- Problem: `SlackWire` caps every API call at `REQUEST_TIMEOUT` (30s), but the upload POST to `upload_url`, `download` (canvas HTML), `fileStream`'s `http.execute`, and `postOAuth` (code exchange, `auth.test`, `users.info`, `auth.revoke`) call `HttpClient.execute` with no timeout. A stalled Slack file host or OAuth endpoint holds the request fiber (and, for OAuth, the sign-in callback) open indefinitely.
- Fix: add `Effect.timeoutFail({ duration, onTimeout: () => new Transient(...) })` (or `SlackOAuthError` for `postOAuth`) to each `execute`. For `fileStream`, time out only the `execute` (headers), not the body stream. Reuse one exported duration constant from `wire.ts`.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/mapping-files.test.ts / connect.test.ts (add a hanging-host case with `TestClock`)
- Status: fixed 6ab44cbd. upload POST, canvas download and postOAuth time out at the exported REQUEST_TIMEOUT; fileStream already timed out headers (slack-file-fetch)

### SLK-6: OAuth path re-implements the wire and duplicates the identity lookup
- Severity: medium
- Files: packages/slack/src/oauth.ts:26, packages/slack/src/oauth.ts:107, packages/slack/src/oauth-bot.ts:152
- Problem: `postOAuth` builds its own form POST, decodes a second envelope (`Ok`/`Failed`), and ignores HTTP status. A 5xx HTML page surfaces as `SlackOAuthError("<url>: ParseError")`, and a 429 is not distinguished. `identify` and `identifyBot` both run the same `auth.test` → `users.info` pair and name fallback, written two ways (`??` in one, `||` in the other).
- Fix: have `postOAuth` reuse `Envelope` from schemas/responses.ts and map `status >= 500`/429 to distinct reasons, keeping `SlackOAuthError` as the outer type. Extract `whoAndProfile(apiUrl, token, userId?)` into oauth.ts and call it from both `identify` and `identifyBot`, keeping each caller's own validation and name fallback unchanged.
- Crosses areas: yes (packages/auth/src/chat-providers.ts consumes these)
- Risk: low ; Test: packages/slack/tests/connect.test.ts
- Status: fixed 70316b9f. postOAuth uses Envelope and names 5xx/429; tests added. Not done: shared whoAndProfile - identifyBot validates team/bot before users.info and looks up the installer, not the caller, so a shared helper would add a call before validation; the two name fallbacks stay as they are

### SLK-7: Desktop duplicates Slack error classification instead of importing it
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-errors.ts:7, apps/desktop/src/main/slack/slack-errors.ts:41, packages/slack/src/wire.ts:52, packages/slack/src/schemas/responses.ts:14
- Problem: desktop redefines the same `AUTH_ERRORS` set (identical five codes) and its own `Envelope` schema. It already imports `@avazal/slack/auth-test`, so the two lists can drift (for example if `account_inactive` handling changes on one side).
- Fix: move `AUTH_ERRORS` (and the transient-code set) from `wire.ts` into a small `src/error-codes.ts`, export it via a new package subpath, and import it in `slack-errors.ts`. Import `Envelope` from `@avazal/slack/responses` (already exported) in place of the local copy, keeping `ok` optional with `Schema.partial` if the desktop needs that.
- Crosses areas: yes (apps/desktop)
- Risk: low ; Test: apps/desktop/src/main/slack/web-api.test.ts
- Status: fixed 58416c47. same commit as DSK-8; wire.ts reads both sets from error-codes.ts

### SLK-8: Desktop `collectPages` reports a repeated cursor as a complete listing
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-pages.ts:20, apps/desktop/src/main/slack/slack-pages.ts:48, apps/desktop/src/main/slack/slack-followed-threads.ts:39, packages/slack/src/cursor-pages.ts:24
- Problem: `slackPages` filters a repeated cursor to `None`, so `collectPages` returns `complete: true` for a partial listing. `followedThreads` trusts `complete` before it snapshots followed threads. The server's `cursorPages` fails `Transient` on a repeated cursor for exactly this reason (tested in packages/slack/tests/scheduled-pagination.test.ts:69).
- Fix: in `slackPages`, fail with a typed error (or set an `incomplete` flag) when `page.next` is `Some` and already in `seen`, so that `collectPages` returns `complete: false`. Better still, export `cursorPages`/`nextCursor` from `@avazal/slack` and use them in desktop to remove the duplicate pager.
- Crosses areas: yes (apps/desktop)
- Risk: low ; Test: apps/desktop/src/main/slack/slack-pages.test.ts (add a repeated-cursor case)
- Status: fixed 6f4a5736. desktop collectPages reports a repeated cursor as complete:false (tests added)

### SLK-9: The session `call` signature is redeclared in four modules
- Severity: medium
- Files: packages/slack/src/slack-writes.ts:43, packages/slack/src/slack-admin.ts:29, packages/slack/src/slack-surfaces.ts:39, packages/slack/src/slack-files.ts:42
- Problem: `WriteCall`, `Call<E>`, `Call` and `FileDeps.call` all spell out the same `<A, I>(method, params, schema) => Effect<{ result: A; self }, E>` shape. `slack-connect.ts:162` and `:257` also repeat the same `error._tag === "Rejected" ? error : mapWriteError(error)` lambda.
- Fix: export `type SessionCall<E> = ...` once from `wire.ts` (next to `Params`) and use it in all four modules (`slack-files` uses `SessionCall<ChatWriteError>`, which already returns `self`). Name the connect error mapper `keepRejected` once in slack-connect.ts.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed acbe205c. SessionCall<E> exported from wire.ts used by writes, admin, surfaces and files; keepRejected named once in slack-connect

### SLK-10: Slack depends on google-sync only for shared provider errors and backoff
- Severity: low
- Files: packages/slack/src/wire.ts:3, packages/slack/src/wire.ts:8, packages/slack/src/cursor-pages.ts:1, packages/slack/src/socket-mode.ts:1, packages/chat/src/domain/errors.ts:1
- Problem: `RateLimited`/`AuthRevoked`/`Transient`, `retryAfter` and `transientBackoff` live in `@avazal/google-sync`, so the Slack provider (and chat's own error union) depends on the Google sync package for provider-neutral pieces.
- Fix: move these errors and the two helpers into a provider-neutral module (for example `@avazal/chat/errors`, which already re-types them). Re-point imports in google-sync, chat and slack, and delete the originals. Tag names stay the same, so errors serialised on the wire are unchanged.
- Crosses areas: yes (google-sync, chat, gmail)
- Risk: low ; Test: typecheck + existing wire tests
- Status: duplicate of X-7 (deferred with it)

### SLK-11: `SlackConfig.botToken` is loaded but never read
- Severity: low
- Files: packages/slack/src/config.ts:8, packages/slack/src/config.ts:37
- Problem: no production code reads `config.botToken`. Only test and script fixtures set it (`rg "config\.botToken"` finds nothing), and the sandbox script reads `SLACK_BOT_TOKEN` itself.
- Fix: remove `botToken` from `SlackConfigShape` and `SlackConfigLive`, and drop it from the fixtures (packages/slack/tests/wire.test.ts:33, packages/chat-sync/tests/harness.ts:62, packages/chat-sync/tests/chat-disconnect.test.ts:126, packages/slack/scripts/sandbox.ts:25).
- Crosses areas: yes (chat-sync test fixtures)
- Risk: low ; Test: typecheck
- Status: fixed 0cc0cc26. botToken removed from SlackConfig and all fixtures

### SLK-12: The HTTP verb for one method is hard-coded inside `SlackWire.once`
- Severity: low
- Files: packages/slack/src/wire.ts:204, packages/slack/src/wire.ts:215, packages/slack/src/tiers.ts:7
- Problem: `once` always builds a POST and then swaps it for a GET when `method === "conversations.declineSharedInvite"`. The per-method table (`SLACK_METHODS`) already holds tier and retry policy, so the verb is the only per-method fact stored elsewhere.
- Fix: add an optional `verb: "GET"` to `MethodSpec`, set it on `conversations.declineSharedInvite`, and export `verbOf(method)`. In `once`, build only the request that the verb needs.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/connect-wire.test.ts
- Status: fixed af90b3f7. verb in SLACK_METHODS + verbOf; wire builds only the request the verb needs

### SLK-13: Writes build blocks as a JSON string, parse it back, and synthesize messages with a throwing decoder
- Severity: low
- Files: packages/slack/src/slack-writes.ts:37, packages/slack/src/slack-writes.ts:120, packages/slack/src/slack-writes.ts:197, packages/slack/src/slack-writes.ts:289
- Problem: `messageParams` calls `JSON.stringify([toRichTextBlock(content)])`, and `postedShare`/`edit` then `JSON.parse` that string to rebuild `blocks`. They pass the result through `Schema.decodeUnknownSync(SlackMessage)`, which would throw a defect rather than a typed failure, after the post/update already succeeded in Slack.
- Fix: keep the block array (`const blocks = content.blocks.length === 0 ? [] : [toRichTextBlock(content)]`) and stringify only when building params. Construct the local `SlackMessage` as a typed literal (`satisfies typeof SlackMessage.Type`, with the defaults filled) rather than decoding, or use `Schema.decodeUnknown` and map to `OutcomeUnknown`.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/mapping-writes.test.ts
- Status: fixed e9b5f5a2. messageBlocks keeps the block array; local SlackMessage built as a typed value (no JSON round trip, no throwing decoder); characterisation test for edit fallback

### SLK-14: List cells are validated by hand-written type guards and an `as` cast
- Severity: low
- Files: packages/slack/src/mapping/tasks.ts:42, packages/slack/src/mapping/tasks.ts:51, packages/slack/src/mapping/tasks.ts:57, packages/slack/src/schemas/surfaces.ts:70
- Problem: `SlackListField.value` is `Schema.Unknown`, and `strings`/`numbers`/`record` narrow it with `typeof`/`Array.isArray` and a `value as Readonly<Record<string, unknown>>` cast, which goes against the schema-at-boundary rule.
- Fix: replace the three helpers with `Schema.decodeUnknownOption` of `Schema.Union(Schema.String, Schema.Array(Schema.Unknown))` filtered to strings, `Schema.Union(Schema.Number, Schema.Array(Schema.Unknown))` filtered to finite numbers, and `Schema.Record({ key: Schema.String, value: Schema.Unknown })`, keeping the same empty-value fallbacks.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/list-real.test.ts
- Status: fixed a50972bd. strings/numbers/record decode via Schema unions and Schema.Record, same empty fallbacks

### SLK-15: Socket mode drops undecodable frames silently and forks handlers outside its scope
- Severity: low
- Files: packages/slack/src/socket-mode.ts:45, packages/slack/src/socket-mode.ts:49
- Problem: a frame that fails `SocketEnvelope` returns early with no log. Each `events_api` handler runs through `Runtime.runFork`, which creates root fibers that keep running after `runSocketMode` is interrupted (server shutdown or reconnect).
- Fix: log `Effect.logWarning("socket frame undecodable")` on `None`. Create a `FiberSet` in the session scope (`FiberSet.makeRuntime`) and fork handlers through it, so they are interrupted with the socket.
- Crosses areas: no
- Risk: low ; Test: packages/slack/tests/wire.test.ts:161
- Status: fixed 350fdc39. handlers forked through a FiberSet owned by runSocketMode (interrupted on stop, kept across reconnects so acked events finish); undecodable frames log a warning

### SLK-16: Several modules exceed the size target and mix responsibilities
- Severity: low
- Files: packages/slack/src/mapping/tasks.ts:1, packages/slack/src/canvas-profile.ts:1, packages/slack/src/slack-writes.ts:1, packages/slack/src/slack-session.ts:1, packages/slack/src/slack-admin.ts:1
- Problem: `tasks.ts` (509 lines) holds field codecs, cell write planning and list-record unfurl parsing. `canvas-profile.ts` (509) holds read validation, write validation, structure canonicalisation and edit-markdown rewriting. `slack-writes.ts` (408) holds the error-reason table, send/edit, scheduling and upload. `slack-session.ts` (395) holds reads plus presence/status/DnD writes. `slack-admin.ts` (313) holds channels, usergroups, search, profile and team.
- Fix: split along those seams: `tasks.ts` → `task-codecs.ts`, `task-cells.ts`, `list-record.ts`. `canvas-profile.ts` → `canvas-read-issue.ts`, `canvas-write-issue.ts`, `canvas-structure.ts`, `canvas-edit-markdown.ts`. Move `REASONS`/`mapWriteError` to `write-errors.ts` and scheduling to `slack-scheduled.ts`. Move presence/status/DnD from the session into `slack-profile.ts`, and search out of admin. Import paths for package subpaths stay unchanged.
- Crosses areas: no
- Risk: low ; Test: existing mapping and canvas tests
- Status: fixed cc49fa13, 53ed89a8. tasks.ts split into list-values/task-decoders/task-refs/task-codecs (tasks.ts 109 lines); write-errors.ts + slack-scheduled.ts out of slack-writes; slack-presence.ts + slack-search.ts out of session/admin. Deferred: canvas-profile.ts split (active canvas work by another session in packages/slack/src/canvas-*)


## FAKE: packages/slack-fake, gmail-fake

### FAKE-1: Gmail fake `failNext` and `setLatency` silently miss the upload-send, batch, postmaster and web-risk paths
- Severity: high
- Files: packages/gmail-fake/src/routes.ts:725-737, packages/gmail-fake/src/routes.ts:720-724, packages/gmail-fake/src/routes.ts:557-597, packages/gmail-fake/src/routes.ts:680, packages/gmail-fake/src/routes.ts:747, packages/gmail-fake/src/gmail-fake.ts:83-86, packages/gmail/src/gmail-provider.ts:327-344
- Problem: Failure injection uses two different keys, and several paths never check it:
  - `takeFailure` is keyed by the path *without* `/gmail/v1/users/me` for Gmail REST (line 747), but by the *full* pathname for Calendar (line 680).
  - The multipart upload-send path never consults it, nor do `/batch/gmail/v1` sub-requests, `/v2/domains*` or `/v1/uris:search`.
  - `isGmailApi` also skips `/upload/gmail/...`, so `setLatency` does not delay uploads either.
  - The provider switches to the upload path for any message over `UPLOAD_THRESHOLD_BYTES`. A test that calls `failNext("/messages/send", 503)` and then sends a large message or one with attachments gets a 200, and nothing shows the injection was skipped.
- Fix:
  1. Normalise to one key: the path relative to the API root. Strip `/upload` and `/gmail/v1/users/me`, and `/calendar/v3` for calendar.
  2. Call `takeFailure` once in `handle`, before dispatch, for the Gmail REST, upload-send, calendar and batch sub-request paths.
  3. Make `isGmailApi` match `/upload/gmail/` too.
  4. Keep the existing callers working: `"/messages/send"` and `"/messages/batchModify"` already use the relative form, and no test injects calendar failures today (grep `failNext` returns none).
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (in packages/gmail-fake/tests/fake.test.ts, add `failNext("/messages/send")` followed by an `uploadType=multipart` send, expecting 503)
- Status: fixed 8861dcfc. failNext keyed by path under its API root, checked once before dispatch and per batch part (upload, calendar, postmaster, web risk too); uploads delayed by setLatency; characterisation test for multipart send

### FAKE-2: Server plumbing duplicated between the two fakes
- Severity: medium
- Files: packages/gmail-fake/src/gmail-fake.ts:152-153, packages/slack-fake/src/slack-fake.ts:64-65, packages/gmail-fake/src/gmail-fake.ts:178-193, packages/slack-fake/src/slack-fake.ts:91-113, packages/gmail-fake/src/gmail-fake.ts:184-186, packages/slack-fake/src/routes.ts:235-237, packages/gmail-fake/src/routes.ts:599-602, packages/slack-fake/src/harness.ts:249-258, packages/gmail-fake/src/consent.ts:49-99, packages/slack-fake/src/consent.ts:16-70
- Problem: Both fakes hand-roll the same scaffolding:
  - the `Effect.runtime` + `Runtime.runSync(Clock.currentTimeMillis)` `now()` bridge;
  - `Effect.acquireRelease(Bun.serve({hostname:"127.0.0.1",port}), stop(true))` plus `baseUrl`;
  - latency injection with `Bun.sleep` inside `fetch`;
  - a "fail the next call to X" queue spliced with `findIndex`;
  - a request log;
  - an OAuth consent state with `refuseNext`, `consentAs`/`nextIdentity`, recorded scope requests and minted codes.

  The copies have already diverged. Slack matches failures by method or `*` and lets the caller pick the error; Gmail matches by path and always uses `UNAVAILABLE` (see FAKE-1).
- Fix:
  1. Extract a leaf module exporting `makeFakeServer({ port, fetch, websocket? })` (scoped; returns `{ server, baseUrl, now }`), a `FailureQueue<K>` (`push` / `take`) and `delayed(latencyMs)`.
  2. It cannot go in `@avazal/testing`: that package devDepends on `@avazal/gmail-fake`, so importing it from a fake would create a cycle. Use a new tiny package (for example `packages/fake-server`, depending only on `effect`), or a shared file that both fakes import through a workspace path.
  3. Move both fakes onto it. Keep each fake's protocol-specific consent logic, but share the `refuseNext` / `requested` / `codes` bookkeeping.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/fake.test.ts, packages/slack-fake/tests/fake.test.ts, packages/slack-fake/tests/auth.test.ts
- Status: fixed b7cbce0e. new @avazal/fake-server (fakeRuntime now/warn, serveFake/serveSocketFake, takeFirst) used by both fakes; consent bookkeeping left per fake (shapes differ)

### FAKE-3: The fakes hand-write wire types that the client packages already define as schemas, and no hermetic test ties them together
- Severity: medium
- Files: packages/gmail-fake/src/mailbox.ts:7-20, packages/gmail/src/wire.ts:10-38, packages/gmail-fake/src/resources.ts:282-358, packages/slack-fake/src/workspace-state.ts:13-39, packages/slack/src/schemas/message.ts:24-72, packages/slack/src/schemas/user.ts:35-50, packages/slack-fake/src/events.ts:7-26, packages/slack/src/schemas/events.ts:3-22, packages/contract/src/slack.contract.test.ts:62, packages/contract/src/gmail.contract.test.ts
- Problem:
  - `FakePart` is a field-for-field copy of the `Part` interface behind `MessagePart` in packages/gmail.
  - `SlackMessageJson`, `SlackUserJson`, `SlackReactionJson` and `Envelope` restate `SlackMessage`, `SlackUser` and `EventCallback`.
  - Response builders such as `messageResource`, `historyResource`, `userJson` and `conversationJson` return untyped object literals.
  - The only check that compares them is in `packages/contract/*.contract.test.ts`. It runs only with real Slack/Google tokens (`test.skipIf(!realToken)`) and only under the `contract` script. So a change to a schema in packages/slack or packages/gmail is never checked against what the fakes emit.
  - Direct reuse is blocked by a dev-dependency cycle: `@avazal/slack` devDepends on `@avazal/slack-fake`, and `@avazal/gmail` on `@avazal/gmail-fake`.
- Fix:
  1. Add a hermetic `packages/contract/src/fake-schemas.test.ts`. That package already depends on both fakes and both clients, and its `test` script only excludes `*.contract.test.ts`, so the new file would run.
  2. In it, start `SlackFakeLive` and `GmailFakeLive` and decode every method above with the matching schema from `@avazal/slack/responses`, `@avazal/slack/auth-test` and `@avazal/gmail/wire`.
  3. Local follow-up: break the cycle by moving the fake-backed tests in `packages/slack/tests` and `packages/gmail/tests` into `packages/contract` (or a sibling test package). Then type the fake builders with `satisfies typeof X.Encoded` and delete `FakePart`, `SlackMessageJson`, `SlackUserJson` and `Envelope`.
- Crosses areas: yes (SLACK, GMAIL: the schemas and the dev-dependency cycle live there)
- Risk: low ; Test: needs characterisation test (the new fake-schemas.test.ts)
- Status: fixed 3382ad6a. hermetic packages/contract slack-/gmail-fake-schemas tests decode every served method with the client schemas; local follow-up: break the slack/gmail -> fake devDependency cycle, then type fake builders with `satisfies X.Encoded` and delete FakePart, SlackMessageJson, SlackUserJson, Envelope

### FAKE-4: Slack fake re-implements request signing that `@avazal/slack/signature` already exports
- Severity: medium
- Files: packages/slack-fake/src/events.ts:60-61, packages/slack/src/signature.ts:11-12, packages/slack-fake/tests/events.test.ts:40
- Problem: `signatureOf` is a byte-for-byte copy of `signBody` (`v0=` + HMAC-SHA256 of `v0:${ts}:${body}`), and the fake's own test copies it a third time. If one copy changes, webhook verification in chat-sync tests breaks in a way that is hard to trace.
- Fix:
  1. Import `signBody` from `@avazal/slack/signature` in events.ts and in events.test.ts.
  2. This needs the cycle from FAKE-3 broken first. Until then, mark it Local follow-up and have events.test.ts check the fake's header with `isValidSignature` from contract-level tests instead of a third HMAC copy.
- Crosses areas: yes (SLACK)
- Risk: low ; Test: packages/slack-fake/tests/events.test.ts
- Status: fixed 3382ad6a. contract test verifies fake webhook signatures with @avazal/slack isValidSignature; events.test.ts no longer re-implements the HMAC; local follow-up: import signBody into slack-fake events.ts once the dependency cycle is broken

### FAKE-5: Request bodies parsed with `as` casts and no schema; bad input crashes the handler with a non-Google 500
- Severity: medium
- Files: packages/gmail-fake/src/routes.ts:175-176, packages/gmail-fake/src/routes.ts:234, packages/gmail-fake/src/routes.ts:272, packages/gmail-fake/src/calendar.ts:455-459, packages/gmail-fake/src/calendar.ts:492-496, packages/gmail-fake/src/calendar.ts:556, packages/gmail-fake/src/calendar.ts:581-586, packages/gmail-fake/src/calendar.ts:610, packages/gmail-fake/src/postmaster.ts:218, packages/gmail-fake/src/postmaster.ts:240, packages/slack-fake/src/params.ts:70-72
- Problem: Every JSON body in the Gmail, Calendar and Postmaster fakes is read with `(await request.json()) as {...}`, and `uploadSend` does `JSON.parse(...) as Record<string, unknown>`. Slack's `bodyParams` calls `JSON.parse` with no guard. A malformed or missing body makes Bun return its default 500 instead of the provider's error envelope. That hides client bugs in tests that would get a 400 `INVALID_ARGUMENT` / `invalid_json` from the real API. The precedent already exists in the same package: `packages/slack-fake/src/methods/canvases.ts:211-225` decodes with `Schema.decodeUnknownOption`.
- Fix:
  1. Define small `Schema.Struct`s next to each handler: `DraftBody`, `ModifyBody`, `FreeBusyBody`, `EventBody`, `ChannelBody`, `StopBody`, `QueryBody`, `CreateDomainBody`.
  2. Decode with `Schema.decodeUnknownOption(Schema.parseJson(X))` on `await request.text()`.
  3. On `None`, return `apiError(400, "INVALID_ARGUMENT", ...)`, `calendarError(400, "invalid", ...)` or `googleError(400, "INVALID_ARGUMENT")`.
  4. In Slack `bodyParams`, catch a failed parse and throw `SlackError("invalid_json")`.
  5. Valid input behaves exactly as before.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/calendar-contract.test.ts, packages/gmail-fake/tests/fake.test.ts
- Status: fixed 6071a934. Gmail/Calendar/Postmaster bodies decoded with schemas (400 on bad JSON), upload metadata guarded, Slack bad JSON answers invalid_json

### FAKE-6: Delivery failures swallowed with `.catch(() => undefined)`
- Severity: medium
- Files: packages/slack-fake/src/slack-fake.ts:103, packages/gmail-fake/src/calendar.ts:261-274
- Problem:
  - Slack: events emitted from API calls are delivered with `emitEvent(...).catch(() => undefined)`. Webhook errors are already folded into `FakeDelivery` inside `postToWebhook`, so the only rejections this catch hides are programming errors in envelope building or socket push.
  - Calendar: push notifications drop every `fetch` failure. A test pointed at the wrong webhook port sees `flushNotifications()` succeed and then waits on a notification that never arrives.
- Fix:
  - Slack: replace the bare catch with `Runtime.runFork(runtime)(Effect.tryPromise(() => emitEvent(...)).pipe(Effect.catchAllCause((cause) => Effect.logWarning("slack fake emit failed", cause))))`, using the runtime `makeSlackFake` already holds.
  - Calendar: record the outcome the way Slack's `FakeDelivery` does. Push `{ channelId, status | "unreachable" }` onto `state.deliveries`, and log the failure with `Effect.logWarning` through the runtime passed in from `makeGmailFake`.
  - Delivery stays best-effort.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/calendar-contract.test.ts, packages/slack-fake/tests/events.test.ts
- Status: fixed 30e499f0. calendar push and Slack emit failures logged via Effect.logWarning; delivery outcome not recorded on state (no reader for it)

### FAKE-7: Dead Gmail fake endpoints: `POST /drafts` and `POST /messages/{id}/modify`
- Severity: low
- Files: packages/gmail-fake/src/routes.ts:314-320, packages/gmail-fake/src/routes.ts:364-374, packages/gmail-fake/src/routes.ts:401, packages/gmail-fake/src/routes.ts:404
- Problem: Nothing calls either route. packages/gmail only uses `messages/batchModify` (gmail-provider.ts:201) and `messages/send`, and no test, e2e script or perf script hits `/drafts` or `/messages/:id/modify`. With `createDraft` gone, the `label` parameter of `createOutgoing` / `storeOutgoing` only ever receives `"SENT"`.
- Fix:
  1. Delete `createDraft`, `modify` and their two route entries.
  2. Inline `"SENT"` into `storeOutgoing`, which also removes the `if (label === "SENT")` branch.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/fake.test.ts
- Status: fixed 1efbf3e4. removed POST /drafts and /messages/{id}/modify; storeOutgoing always SENT

### FAKE-8: Dead fake API surface: `GmailFake.watchExpiration`, `GmailFake.grantedScopes`, Slack `dnd.info`
- Severity: low
- Files: packages/gmail-fake/src/gmail-fake.ts:100, packages/gmail-fake/src/gmail-fake.ts:128, packages/gmail-fake/src/gmail-fake.ts:266, packages/gmail-fake/src/gmail-fake.ts:279-282, packages/gmail-fake/src/routes.ts:64, packages/gmail-fake/src/routes.ts:302-310, packages/slack-fake/src/methods/people.ts:232-240
- Problem:
  - `watchExpiration()` and `grantedScopes()` have no caller anywhere in the repo.
  - `state.watchExpiration` is only read by that dead getter, so `watch` and `stop` maintain it for nothing.
  - Slack `dnd.info` is only named in packages/slack/scripts/live-parity.ts, which calls `https://slack.com/api` directly. No client or test calls it on the fake.
- Fix:
  1. Remove both getters and the `watchExpiration` field.
  2. In `watch`, return `expiration: String(now + WATCH_TTL_MS)` directly, and make `stop` return 204 without touching state.
  3. Delete the `dnd.info` entry.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/fake.test.ts
- Status: fixed 1efbf3e4. removed GmailFake.watchExpiration, grantedScopes, state field and Slack dnd.info

### FAKE-9: gmail-fake routes.ts (758 lines) and calendar.ts (688 lines) mix unrelated responsibilities
- Severity: low
- Files: packages/gmail-fake/src/routes.ts:1-758, packages/gmail-fake/src/calendar.ts:1-688, packages/gmail-fake/src/gmail-fake.ts:150-341
- Problem:
  - routes.ts holds `FakeState` (built in gmail-fake.ts), the Gmail REST routes, multipart upload parsing, the batch multipart codec, the OAuth token / id_token / userinfo endpoints, Web Risk, request logging and top-level dispatch.
  - calendar.ts holds RRULE expansion, push-channel notification, free/busy merging and every HTTP handler.
  - Both are more than 3x the 200-line limit.
  - The Slack fake already shows the target layout: fake-state.ts, operations.ts, routes.ts and methods/*.
- Fix: split along the existing seams with no logic changes.
  - routes.ts becomes `fake-state.ts` (FakeState, FakeAlias, SentRaw, FakeRequest), `identity.ts` (tokenResponse, idToken, userinfo, identityRoute), `web-risk.ts`, `batch.ts` (batchParts, batchResponse), `upload.ts` (relatedParts, uploadSend), `gmail-routes.ts` (routes, routeApi) and a slim `routes.ts` with `handle`.
  - calendar.ts becomes `calendar-state.ts`, `recurrence.ts` (rule, occurrences, shift, instanceSuffix), `calendar-channels.ts` (sendNotification, notifyChannel, notifyCalendar, watch, stop), `free-busy.ts` and `calendar-routes.ts`.
  - Move the operations object out of gmail-fake.ts into `operations.ts`, mirroring slack-fake.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/calendar-contract.test.ts, packages/gmail-fake/tests/fake.test.ts
- Status: fixed 2de2c668. split gmail-fake routes.ts/calendar.ts along seams, operations.ts mirrors slack-fake

### FAKE-10: Request logging copy-pasted eight times in the Gmail dispatcher
- Severity: low
- Files: packages/gmail-fake/src/routes.ts:569-573, packages/gmail-fake/src/routes.ts:637, packages/gmail-fake/src/routes.ts:641, packages/gmail-fake/src/routes.ts:672-676, packages/gmail-fake/src/routes.ts:698-702, packages/gmail-fake/src/routes.ts:713-717, packages/gmail-fake/src/routes.ts:726-730, packages/gmail-fake/src/routes.ts:742-746
- Problem: Each branch of `handle` pushes `{ method, path: url.pathname, query: url.search }` itself, and `/token` and `/revoke` hard-code `query: ""`. The set of logged routes is implicit: `/o/oauth2/v2/auth`, `/userinfo` and the `/batch` envelope are not logged. That is easy to break when adding a route.
- Fix:
  1. Add `const logRequest = (state, method, url) => state.requests.push({ method, path: url.pathname, query: url.search })`.
  2. Call it from each branch. Keep `query: ""` for `/token` and `/revoke`, which have no query, so the output is identical.
  3. Fold the `console.info` at line 678 into it, so the `GOOGLE_FAKE_LOG_REQUESTS` flag applies to every logged route, not only calendar.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/fake.test.ts (`requests()` assertions)
- Status: fixed 8861dcfc. one logRequest helper; GOOGLE_FAKE_LOG_REQUESTS now covers every logged route

### FAKE-11: Small helpers duplicated inside gmail-fake
- Severity: low
- Files: packages/gmail-fake/src/gmail-fake.ts:136-148, packages/gmail-fake/src/routes.ts:181-184, packages/gmail-fake/src/bounces.ts:10, packages/gmail-fake/src/bounces.ts:24-28, packages/gmail-fake/src/resources.ts:219-225, packages/gmail-fake/src/bounces.ts:14-21, packages/gmail-fake/src/routes.ts:504-507, packages/gmail-fake/src/consent.ts:99-100
- Problem:
  - `ANGLE_ADDRESS` plus the extract-trim-lowercase logic is defined three times: `filedBySender`, `addressOf` and `recipientsOf`.
  - `textPart` exists in both resources.ts and bounces.ts.
  - `authorized` re-parses the bearer header inline instead of using `bearerOf` from consent.ts.
- Fix:
  1. Export `addressOf` from one module (e.g. a new `addresses.ts`) and use it in all three places.
  2. Have bounces.ts build its parts with a shared `textPart`. The only difference, `partId` / `filename`, can be added by resources.ts at its own call site.
  3. Make `authorized` call `bearerOf(request)`.
- Crosses areas: no
- Risk: low ; Test: packages/gmail-fake/tests/fake.test.ts, apps/server/tests/bounce.integration.test.ts
- Status: fixed 1eccbc68. shared addressOf and textPart; guard uses bearerOf

### FAKE-12: Slack `FakeFile` construction and `F0…` id minting repeated in three places
- Severity: low
- Files: packages/slack-fake/src/methods/files.ts:155-166, packages/slack-fake/src/media.ts:248-261, packages/slack-fake/src/surfaces.ts:138-160
- Problem: Three call sites each build the same `FakeFile` record and each mint the id inline: `files.getUploadURLExternal`, `shareMedia` and `makeSurfaceOperations.addFile`. The record is `{ id, name, title, user, created: Math.floor(now/1000), snippetType, mimeType, bytes, shares: new Map() }`, and the id is `F0${prefix}${String(nextSequence(workspace)).padStart(6,"0")}`.
- Fix: in files.ts, add `createFile(workspace, now, { prefix, name, user, mimeType?, bytes?, snippetType?, preview? })`. It mints the id, stores the file and returns it. Call it from all three sites with prefixes `FAKE`, `MEDIA`, `CANVAS` / `LIST`, so ids stay the same.
- Crosses areas: no
- Risk: low ; Test: packages/slack-fake/tests/media.test.ts, packages/slack-fake/tests/surfaces.test.ts
- Status: fixed 301a7502. createFile in files.ts mints F0 ids for all three call sites

### FAKE-13: Slack surface state kept in a hidden module-level WeakMap instead of on WorkspaceState
- Severity: low
- Files: packages/slack-fake/src/surfaces.ts:48-63, packages/slack-fake/src/workspace-state.ts:122-152
- Problem:
  - Bookmarks, canvases and lists live in `const states = new WeakMap<WorkspaceState, SurfaceState>()`, created lazily by `surfacesOf`. Every other piece of fake state (`agents`, `files`, `scheduled`, `usergroups`) is an explicit field built by `makeWorkspaceState`.
  - This side channel is invisible in `WorkspaceState`.
  - The duplicate `isRecord` in methods/surfaces.ts:29 matches params.ts:61 exactly.
- Fix:
  1. Add `readonly surfaces: SurfaceState` to `WorkspaceState`, initialise it in `makeWorkspaceState`, and replace each `surfacesOf(workspace)` with `workspace.surfaces`.
  2. Delete the WeakMap.
  3. Export `isRecord` from params.ts and import it in methods/surfaces.ts.
- Crosses areas: no
- Risk: low ; Test: packages/slack-fake/tests/surfaces.test.ts
- Status: fixed 301a7502. surfaces held on WorkspaceState; WeakMap gone; isRecord shared

### FAKE-14: `SlackError extends Error` is an ad hoc Error subclass
- Severity: low
- Files: packages/slack-fake/src/params.ts:3-10, packages/slack-fake/src/routes.ts:213-218
- Problem: The repo rule is `Data.TaggedError` instead of hand-written `Error` subclasses. `SlackError` is used for throw-based control flow across every method module.
- Fix:
  1. Replace it with `export class SlackError extends Data.TaggedError("SlackError")<{ readonly code: string }> {}`.
  2. Change the `throw new SlackError("x")` call sites to `throw new SlackError({ code: "x" })`.
  3. `instanceof SlackError` in `run` and the `.code` read keep working, because `Data.TaggedError` instances are `Error`s.
- Crosses areas: no
- Risk: low ; Test: packages/slack-fake/tests/fake.test.ts, packages/slack-fake/tests/auth.test.ts
- Status: fixed 301a7502. SlackError is a Data.TaggedError


## GOOG: packages/gmail, google-sync, calendar

### GOOG-1: A reset full calendar sync deletes every event on page 1 and refills across separate transactions
- Severity: high
- Files: packages/google-sync/src/services/sync-runner.ts:55, packages/google-sync/src/services/sync-runner.ts:72, packages/google-sync/src/services/sync-runner.ts:89, packages/calendar/src/repositories/events.ts:249, packages/calendar/src/repositories/events.ts:277, packages/calendar/src/services/calendar-sync.ts:176, packages/calendar/src/services/calendar-sync.ts:184
- Problem: `drain` sends `reset: true` only with the first page. `CalendarEvents.apply` then runs `delete ... where calendarId` and commits page 1 (250 events) in its own transaction and fires `notifyAccountChanged`, so clients refetch a calendar that is missing every event on later pages until the drain ends. If a later page fails (Transient after 2 retries, RateLimited, AuthRevoked), those events stay deleted and the cursor is not written until a later sweep backfill finishes. `extendWindows` clears the cursor of every selected calendar about once a day (`EXTEND_BEFORE` = 179 days against a 180-day window), so every calendar with more than 250 events in the window hits this daily. Gmail's resource always returns a single page, so calendar is the only multi-page reset consumer.
- Fix: make a reset listing atomic. In `fullSync`, collect every page (`Effect.iterate`/`Stream.paginateEffect` over `resource.full`) and call `resource.apply` once with the concatenated changes, `reset: true` and the final cursor. `events.apply` then deletes, upserts and writes the cursor in one transaction. Incremental drains keep applying page by page. The calendar window is at most 210 days of events, so holding them in memory is fine. Add a sync-runner test with a 3-page `memoryResource` whose page 2 fails: assert that `w.local` is unchanged.
- Crosses areas: yes (mail uses `SyncRunner.fullSync` through gmail-resource, but its `full` is always one page, so nothing changes there)
- Risk: medium ; Test: packages/google-sync/tests/sync-runner.test.ts and packages/calendar/tests/calendar-sync.integration.test.ts (needs a characterisation test for a multi-page reset with a failing page)
- Status: fixed 65572559. calendar full listing collected and applied with the reset in one transaction; inserts chunked; integration test added

### GOOG-2: Gmail retries token-refresh failures 3 times, so one call records 4 token failures
- Severity: high
- Files: packages/gmail/src/gmail-provider.ts:66, packages/gmail/src/gmail-provider.ts:156, packages/gmail/src/gmail-provider.ts:194, packages/gmail/src/gmail-provider.ts:215, packages/gmail/src/gmail-provider.ts:483, packages/google-sync/src/services/sync-runner.ts:19, packages/mail/src/services/mail-tokens.ts:32
- Problem: `MailTokens.failed` records a token failure (`recordTokenFailure` plus a `SyncFailed` signal) on every refresh attempt and returns `Transient({ reason: TOKEN_REFRESH_FAILED })`. SyncRunner deliberately skips retrying that reason ("would trip reauth three times faster"), but Gmail's `transientRetry` checks only `_tag === "Transient"`. So every Gmail `call`, `batchGet`, `batchModify` and `stopWatch` makes 4 refresh attempts against Better Auth and records 4 failures. The `failures >= 3` reauth threshold is met on the first failing call, and one more failure 15 minutes later marks the mailbox Revoked. Calendar and Postmaster do not retry inside the provider, so only Gmail breaks the policy.
- Fix: export `isRetryableTransient` (the current `isRetryable`) from `@avazal/google-sync/google-api` next to `transientBackoff`. Use it as the `while` in Gmail's `transientRetry` and in SyncRunner's `drain`. Keep `revoke-access.ts` as it is: `refreshToken` does not record failures.
- Crosses areas: yes (mail token policy)
- Risk: low ; Test: needs characterisation test (gmail provider with a MailTokens fake that fails with `TOKEN_REFRESH_FAILED`: assert 1 attempt)
- Status: fixed 1b3092f8. Gmail transientRetry uses shared isRetryableTransient; unit test asserts 1 token attempt

### GOOG-3: A full calendar listing recomputes its time window on every page
- Severity: medium
- Files: packages/calendar/src/services/calendar-resource.ts:38, packages/calendar/src/services/calendar-resource.ts:162, packages/calendar/src/services/calendar-resource.ts:164
- Problem: `full(pageToken)` calls `syncWindow(Clock.currentTimeMillis)` for each page. The code's own invariant ("every page of one listing sends the same timeMin/timeMax") breaks when a listing crosses midnight UTC: later pages send a pageToken with different `timeMin`/`timeMax` from the first request, and the stored cursor gets the window of the last page, not the window the listing actually covered.
- Fix: compute the window once per listing. Make `forCalendar(account, calendar, window)` take a `SyncWindow`, and have the `CalendarSync` callers (`backfill`, `sync`) compute `syncWindow(yield* Clock.currentTimeMillis)` before they build the resource. Then remove the `//` comment.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (TestClock advanced across midnight between pages, assert identical query params)
- Status: fixed 65572559. window computed once per listing (same commit as GOOG-1, listing is drained inside full)

### GOOG-4: `extendWindows` clears cursors outside the account's job group, so a running sync can overwrite the clear
- Severity: medium
- Files: packages/calendar/src/services/calendar-sync.ts:184, packages/calendar/src/repositories/calendars.ts:295, packages/calendar/src/repositories/events.ts:271, packages/calendar/src/domain/jobs.ts:21
- Problem: `ExtendCalendarWindow` runs in the `calendar-schedules` FIFO group and calls `clearCursor` directly. A `CalendarSync` for the same calendar can be in flight in the `${accountId}:calendar` group at the same moment, and its last page then writes a new syncToken with the old window back over the cleared cursor. The follow-up sync then runs incrementally, and that day's window extension is silently skipped.
- Fix: make the cursor write in `events.apply` a compare-and-set. Add `calendar.cursor ? eq(calendarCalendar.syncToken, calendar.cursor.syncToken) : isNull(calendarCalendar.syncToken)` to its `where`, so a sync that started from a cursor which has since been cleared or replaced cannot write a stale one back.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (clearCursor between pages of an incremental drain)
- Status: fixed 558a0de0. cursor write in events.apply is a compare-and-set on the starting token; superseded write logged; integration test added

### GOOG-5: Rate-limit and error-body classification is copied three times, with different reason sets
- Severity: medium
- Files: packages/gmail/src/responses.ts:10, packages/gmail/src/responses.ts:35, packages/gmail/src/responses.ts:44, packages/gmail/src/wire.ts:123, packages/calendar/src/domain/google-failure.ts:3, packages/calendar/src/domain/google-failure.ts:21, packages/calendar/src/services/google-calendar.ts:128, packages/deliverability/src/services/google-postmaster.ts:72
- Problem: Gmail (`ErrorBody`, `RATE_LIMIT_REASONS`, `isRateLimit`, `errorReasons`), Calendar (`ErrorBody`, `RATE_LIMIT_REASONS`, `errorReasons`, `isRateLimited`) and Postmaster (`ErrorResponse`) each decode the same Google error envelope. Their reason sets have drifted. Calendar treats `quotaExceeded` as a rate limit and Gmail does not, so a Gmail 403 `quotaExceeded` becomes `Transient` and, on `batchModify`, `isRejection` turns it into a permanent `Rejected`.
- Fix: move `ErrorBody`, `RATE_LIMIT_REASONS`, `errorReasons` and `isRateLimited` from `packages/calendar/src/domain/google-failure.ts` to `packages/google-sync/src/domain/google-failure.ts` (exported as `./google-failure`). Have Gmail's `responses.ts` and Calendar's `read` import them, and delete the Gmail copies (keeping only Gmail's "Retry after <iso>" body parsing). Postmaster can reuse `errorReasons` for its `details` once the schema accepts both `errors` and `details`. Using one reason set changes Gmail's handling of `quotaExceeded`, so say so in the PR.
- Crosses areas: yes (deliverability for the Postmaster copy)
- Risk: medium ; Test: packages/gmail/tests/responses.test.ts, packages/calendar/tests/google-failure.test.ts
- Status: fixed f281167a. ErrorBody/errorReasons/isRateLimited moved to @avazal/google-sync/google-failure; Gmail and Calendar share one reason set (Gmail now treats 403 quotaExceeded as RateLimited, not Transient/Rejected). Postmaster's `details` envelope left as is: no drift bug there

### GOOG-6: Request timeout lives in Gmail only; Calendar and Postmaster requests can hang indefinitely
- Severity: medium
- Files: packages/google-sync/src/services/google-api.ts:27, packages/gmail/src/gmail-provider.ts:114, packages/gmail/src/gmail-provider.ts:122, packages/gmail/src/revoke-access.ts:31, packages/calendar/src/services/google-calendar.ts:122, packages/calendar/src/services/google-calendar.ts:154, apps/server/src/layers/infrastructure.ts:34
- Problem: `authorizedClient` has no timeout. Gmail wraps it (and `response.text`) in `Effect.timeoutFail(config.requestTimeout)`, and `revoke-access` repeats the same wrapper. Calendar's `authorized`/`read` (`response.json`) and Postmaster apply nothing, and the app uses a plain `FetchHttpClient.layer`. A stalled Google connection therefore holds a calendar job (and its FIFO account group) for as long as the runtime's fetch default allows.
- Fix: add a `timeout: Duration` parameter to `authorizedClient` and apply `Effect.timeoutFail(... new Transient({ reason: `${service} request timed out` }))` there. Pass `config.requestTimeout` from Gmail and add a `GOOGLE_CALENDAR_REQUEST_TIMEOUT` config (default 30s, the same as Gmail) to `CalendarConfig`. Remove Gmail's local `authorized` wrapper. Body-read timeouts stay with each caller.
- Crosses areas: yes (deliverability Postmaster also calls `authorizedClient`)
- Risk: low ; Test: packages/gmail/tests/gmail-provider.integration.test.ts; calendar needs a characterisation test (TestClock plus a never-resolving HttpClient)
- Status: fixed 32b72b2a. authorizedClient takes a timeout; Calendar GOOGLE_CALENDAR_REQUEST_TIMEOUT (30s default), Postmaster 30s; Gmail local wrapper removed

### GOOG-7: Transport and decode failures drop their cause without a log
- Severity: medium
- Files: packages/google-sync/src/services/google-api.ts:38, packages/gmail/src/gmail-provider.ts:71, packages/gmail/src/gmail-provider.ts:124, packages/calendar/src/services/google-calendar.ts:154, packages/calendar/src/services/google-calendar.ts:156
- Problem: `Effect.mapError(() => new Transient({ reason: "... request failed" | "gmail response undecodable" | "calendar response unreadable" }))` throws away the `RequestError`/`ResponseError`/`ParseError`. When Google's schema drifts or the network fails, all that is left is a fixed string. The `ParseError` path (the one that tells you which field changed) is retried and reported as `SyncFailed` with nothing anyone can act on.
- Fix: before each `mapError`, add `Effect.tapError((cause) => Effect.logWarning("<service> response undecodable").pipe(Effect.annotateLogs({ cause: String(cause) })))`, or put it once in a shared `decodeGoogleJson(schema, body, service)` in `google-sync/google-api.ts` that Gmail's `decodeJson` and Calendar's `read` both call. Keep the `Transient` shape unchanged.
- Crosses areas: no
- Risk: low ; Test: packages/gmail/tests/gmail-provider.integration.test.ts
- Status: fixed 121df0ff. shared decodeGoogleJson/logGoogleFailure log error tag and schema paths (never payload) for transport, body and decode failures in Gmail and Calendar

### GOOG-8: Calendar sync jobs apply `withSyncSignals` twice
- Severity: low
- Files: packages/calendar/src/services/calendar-sync.ts:101, packages/calendar/src/services/calendar-sync.ts:149, packages/google-sync/src/services/sync-runner.ts:164
- Problem: `CalendarSync.job` wraps its body in `withSyncSignals(resources.signals(account))`, and the `sync` body is `runner.syncNow(resource)`, which already wraps itself with the same `resource.signal`. Every Transient failure therefore logs "calendar sync failed" twice and sends `Succeeded` twice.
- Fix: in `job`, take a `signalled: boolean` (or split it into `job` and `signalledJob`) so that `sync` runs `runner.syncNow` without the outer `withSyncSignals`. `backfill` and `renewWatch` keep the outer wrapper because they call the provider directly.
- Crosses areas: no
- Risk: low ; Test: packages/calendar/tests/calendar-sync.integration.test.ts
- Status: fixed 0435c30f. sync job no longer wraps runner.syncNow in a second withSyncSignals

### GOOG-9: The Calendar port types account ids as `string` and casts them to `MailAccountId`
- Severity: low
- Files: packages/calendar/src/ports/calendar-provider.ts:88, packages/calendar/src/services/google-calendar.ts:126, packages/calendar/src/services/calendar-resource.ts:90, packages/calendar/src/services/calendar-resource.ts:106, packages/calendar/src/repositories/calendars.ts:42
- Problem: `CalendarProviderShape`, `CalendarAccount` and `StoredCalendar` use `accountId: string`, so every handoff to `MailTokens`, `MailAccounts` or `ContactJobs` needs an unchecked `as MailAccountId`. That throws away the brand that Gmail and Postmaster keep.
- Fix: type `accountId` as `MailAccountId` in `CalendarProviderShape`, `CalendarAccount` and `StoredCalendar`. Decode at the edges that come from untyped strings (the `CalendarJob` schema can use the `MailAccountId` schema: the encoded string is unchanged, so the payload shape stays the same). Then delete the three casts.
- Crosses areas: no
- Risk: low ; Test: typecheck plus packages/calendar/tests/jobs.test.ts
- Status: deferred: wrap-up requested before start; plan: after DB-4, decode (toMailAccountId) in calendar/scheduling repositories (CalendarAccount, StoredCalendar, HoldRow, calendarAccountOf) instead of casting, then brand CalendarProviderShape

### GOOG-10: `google-calendar.ts` (420 lines) mixes config, wire schemas, error mapping and the provider, and the sync resource imports config from the adapter
- Severity: low
- Files: packages/calendar/src/services/google-calendar.ts:36, packages/calendar/src/services/google-calendar.ts:55, packages/calendar/src/services/google-calendar.ts:128, packages/calendar/src/services/google-calendar.ts:329, packages/calendar/src/services/google-calendar.ts:349, packages/calendar/src/services/calendar-resource.ts:27
- Problem: One file holds `CalendarConfig`, the wire schemas (`CalendarList`, `EventsList`, `FreeBusy`, `Channel`, `Written`), response classification (`read`) and the provider. `calendar-resource.ts` imports `CalendarConfig` from this Google adapter module. `events` and `watch` rebuild the events URL inline instead of using `eventsUrl`.
- Fix: split it into `services/calendar-config.ts` (config tag and layer), `domain/calendar-wire.ts` (schemas; the contract test imports `CalendarList`/`EventsList` from there via a new `./calendar-wire` export, replacing the `./google-calendar` import in packages/contract) and `google-calendar.ts` (provider). Point `calendar-resource.ts` at `calendar-config.ts`, and use `eventsUrl(calendarId)` at lines 329 and 349.
- Crosses areas: yes (packages/contract imports the schemas)
- Risk: low ; Test: packages/contract/src/gmail.contract.test.ts, packages/calendar/tests/calendar-*.integration.test.ts
- Status: fixed 5d5bc336. google-calendar.ts split into calendar-config.ts, domain/calendar-wire.ts (new ./calendar-config and ./calendar-wire exports; contract test imports from calendar-wire) and calendar-response.ts; events/watch use eventsUrl

### GOOG-11: `gmail-provider.ts` is 530 lines and owns transport, batching, pagination, attachments and sending
- Severity: low
- Files: packages/gmail/src/gmail-provider.ts:110, packages/gmail/src/gmail-provider.ts:158, packages/gmail/src/gmail-provider.ts:294, packages/gmail/src/gmail-provider.ts:325
- Problem: The `mailbox` closure holds the HTTP transport (`authorized`, `readBody`, `callOnce`, `call`), multipart batch get/modify, history pagination through a mutable `let page` while-loop, attachment fetching and send-request building, which is well past the 200-line limit.
- Fix: move the transport (`authorized`, `readBody`, `callOnce`, `call`, `decodeJson`, `transientRetry`) into `gmail-transport.ts` as `makeGmailTransport(config, client, quota)(accountId, priority)`, and `sendRequest`/`uploadBoundary`/`rawMessage` into `send-request.ts`. Rewrite `pullChanges` with `Stream.paginateChunkEffect`, as `calendars` already does, folding into the `ChangeSet`.
- Crosses areas: no
- Risk: low ; Test: packages/gmail/tests/gmail-provider.integration.test.ts
- Status: fixed 382b2481. transport in gmail-transport.ts, send requests in send-request.ts, pullChanges uses Stream.paginateChunkEffect

### GOOG-12: Banned `//` comments in sources
- Severity: low
- Files: packages/google-sync/src/services/sync-runner.ts:19, packages/calendar/src/services/google-calendar.ts:167, packages/calendar/src/services/calendar-resource.ts:38, packages/calendar/src/services/calendar-resource.ts:197, packages/calendar/src/services/calendar-sync.ts:43, packages/calendar/tests/calendar-sync.integration.test.ts:66
- Problem: The repo rules forbid `//` line comments. Each of these states a real constraint, so it should become a `/* */` comment or a better name.
- Fix: convert each to a `/* ... */` comment of at most 3 lines, or rename: for example `const isRetryable` becomes `isRetryableTransient` (GOOG-2), with the token-policy reason kept in `/* */`, and the line 167 comment becomes `const ETAG_MISMATCH = 412`. Drop the calendar-resource:38 comment once GOOG-3 is in.
- Crosses areas: no
- Risk: low ; Test: `bun run check`
- Status: fixed 15165794. line comments replaced (sync-runner one moved to isRetryableTransient in 1b3092f8; calendar-resource:38 dropped in 65572559; ETAG_MISMATCH const)

### GOOG-13: Gmail declares runtime imports as devDependencies
- Severity: low
- Files: packages/gmail/package.json:27, packages/gmail/src/gmail-provider.ts:1, packages/gmail/src/send-as.ts:1
- Problem: `src/` imports `@avazal/google-sync` (gmail-provider, responses, revoke-access) and `@avazal/schema` (send-as), but both are listed under `devDependencies`. They only resolve now because of workspace hoisting.
- Fix: move `@avazal/google-sync` and `@avazal/schema` from `devDependencies` to `dependencies` in packages/gmail/package.json.
- Crosses areas: no
- Risk: low ; Test: `bun run knip`, `bun run typecheck`
- Status: fixed 4ac616eb. @avazal/google-sync and @avazal/schema moved to gmail dependencies

### GOOG-14: Duplicate header lookup in Gmail
- Severity: low
- Files: packages/gmail/src/messages.ts:38, packages/gmail/src/wire.ts:53
- Problem: `messages.ts` defines a private `header(message, name)` that re-implements `headerOf(part, name)` from `wire.ts` (the same case-insensitive `find`).
- Fix: replace it with `headerOf(message.payload, name) ?? ""` and delete `header`.
- Crosses areas: no
- Risk: low ; Test: packages/gmail/tests/gmail-provider.integration.test.ts
- Status: fixed e6e7a3e6. messages.ts header() uses wire headerOf

### GOOG-15: Hand-written literal checks followed by `as` casts on Google event fields
- Severity: low
- Files: packages/calendar/src/domain/calendar-event.ts:85, packages/calendar/src/domain/calendar-event.ts:103, packages/calendar/src/domain/calendar-event.ts:118
- Problem: `kindOf` and `attendeesOf` test membership in hand-built `Set<string>`s and then cast with `as EventKind` / `as Attendee["responseStatus"]`, so the sets and the shared literal types can drift apart without the compiler noticing.
- Fix: define `const GoogleKind = Schema.Literal("focusTime", "outOfOffice", "workingLocation")` and `const GoogleResponse = Schema.Literal("accepted", "declined", "tentative")`, and replace each `Set.has` plus cast with `Schema.is(GoogleKind)(event.eventType)` / `Schema.is(GoogleResponse)(attendee.responseStatus)` as type guards.
- Crosses areas: no
- Risk: low ; Test: packages/calendar/tests/calendar-event.test.ts
- Status: fixed 3d979847. Schema.is literal guards replace Set.has + as-casts in calendar-event


## MAIL: packages/mail

### MAIL-1: Hint listener dies permanently on a failed Postgres connect (and startup can hang)
- Severity: high
- Files: packages/mail/src/services/mail-hints.ts:84, packages/mail/src/services/mail-hints.ts:110, packages/chat/src/services/chat-hints.ts:104
- Problem: The listener acquires the pg client with `Effect.promise(async () => { await client.connect(); ... LISTEN ... })`. A rejected connect or LISTEN is a defect, not a failure, so `Effect.retry(Schedule.spaced("1 second"))` does not retry it and `tapError` does not log it. If the DB is briefly unreachable on reconnect, the forked fiber dies silently and realtime mail hints stop until the process restarts. If it fails at boot, `Deferred.await(listening)` never completes and layer construction hangs. The half-connected `Client` is also never ended on that path. `chat-hints.ts` has the same code and the same bug.
- Fix: Replace `Effect.promise` with `Effect.tryPromise({ try, catch })`, mapping errors to a `Data.TaggedError("HintListenerFailed")` and calling `client.end()` in the catch path, so `retry` and `tapError` see the error. Make the same change in chat-hints, or share one helper (see MAIL-4).
- Crosses areas: yes (chat: packages/chat/src/services/chat-hints.ts)
- Risk: low ; Test: packages/mail/tests/mail-hints.integration.test.ts (add a case: first connect fails, then succeeds)
- Status: duplicate of X-1

### MAIL-2: Remote image and page fetches leak the HTTP response on timeout
- Severity: high
- Files: packages/mail/src/services/remote-images.ts:49, packages/mail/src/services/remote-images.ts:64, packages/mail/src/services/remote-images.ts:72, packages/mail/src/services/page-html.ts:34, packages/mail/src/services/page-html.ts:44, packages/mail/src/services/public-http.ts:40
- Problem: After `publicHttp.open` resolves, the body is read with `Effect.tryPromise(() => readCapped/readPrefix(response, ...))`. This read has no abort signal and no finalizer. When `Effect.timeoutFail` or `Effect.timeout` interrupts it (a slow or trickling server on the image proxy or link-preview path), the fiber gives up but the `IncomingMessage` is never destroyed, so the socket stays open and keeps buffering up to 5 MB per request. An attacker-controlled URL in an email can trigger this repeatedly.
- Fix: Acquire the response with `Effect.acquireRelease(publicHttp.open(url), discard)` and wrap each fetch body in `Effect.scoped` (keep the existing timeout outside the scope). The response is then destroyed on success, failure or interrupt. The explicit `discard` calls on the non-2xx branch can go.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/remote-images.test.ts, packages/mail/tests/page-titles.test.ts (add a slow-body server case that asserts the socket closes)
- Status: fixed 70fd792a. publicHttp.open registers a finalizer that destroys the response; image/page fetches run scoped inside their timeouts (slow-body test added)

### MAIL-3: Page titles cut off at the first apostrophe or quote
- Severity: high
- Files: packages/mail/src/domain/page-title.ts:5, packages/mail/src/domain/page-title.ts:6, packages/mail/src/domain/page-title.ts:19
- Problem: `CONTENT = /content=["']([^"']*)["']/` stops at either quote character. So `<meta property="og:title" content="Bob's Burgers — Home">` returns `"Bob"` (I checked this with bun). Link chips show truncated titles for any og:title that contains an apostrophe. `page-media.ts` already has a correct `attribute()` parser that matches the opening quote.
- Fix: Move `attribute()` and `META_TAG` from `domain/page-media.ts` into a small `domain/html-attributes.ts`. Use them in `pageTitle` the same way `metaImage` does: scan the meta tags and match `og:title`/`twitter:title` on `property` or `name`. Then delete `OG_TITLE` and `CONTENT`.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/page-titles.test.ts (add apostrophe and single-quoted-attribute cases)
- Status: fixed 09d6f545. pageTitle reads og:title/twitter:title with the quote-aware attribute parser in domain/html-attributes.ts

### MAIL-4: Postgres LISTEN loop is copy-pasted between mail-hints and chat-hints
- Severity: medium
- Files: packages/mail/src/services/mail-hints.ts:71, packages/chat/src/services/chat-hints.ts:91
- Problem: The ~40-line connect / LISTEN / on("notification") / error-or-end async / Deferred first-connect / RESYNC-on-reconnect / retry block is duplicated almost verbatim. That is why MAIL-1 exists in both copies.
- Fix: Add one helper in packages/db, e.g. `@avazal/db/listen`: `listenChannels(channels, onPayload)`, a scoped effect that owns the client and the retry and signals `connected`/`reconnected`. Have both MailHintsLive and ChatHintsLive call it with their decoder and hub.
- Crosses areas: yes (chat, db)
- Risk: medium ; Test: packages/mail/tests/mail-hints.integration.test.ts plus the chat-hints integration tests
- Status: duplicate of X-1. shared retrying LISTEN helper in @avazal/db is the cross-cutting X-1 fix

### MAIL-5: Hint payloads on the mail_events channel have no shared schema, and decode failures are silent
- Severity: medium
- Files: packages/mail/src/repositories/events.ts:74, packages/contacts/src/repositories/contact-book.ts:400, packages/mail/src/services/mail-hints.ts:20, packages/mail/src/services/mail-hints.ts:78
- Problem: Producers build the NOTIFY payload with `JSON.stringify` of hand-written objects in two packages. The only schema is a private `Notification` inside mail-hints, and `publish` drops anything it cannot decode (`onNone: () => undefined`) with no log. If a producer and the consumer drift, realtime updates stop silently.
- Fix: Export the `Notification` union schema from mail, e.g. `domain/hint-payload.ts`, keeping the shape unchanged. Encode with `Schema.encodeSync` in `notifyAccountChanged` and `notifyContactsChanged` (the SQL still adds `userId`, so make that field optional on the encode side or encode the pre-merge struct). Change `onNone` to run `Effect.logWarning("mail hint dropped")` with the channel annotated.
- Crosses areas: yes (contacts)
- Risk: low ; Test: packages/mail/tests/mail-hints.integration.test.ts
- Status: fixed 9a2fd41e. domain/hint-payload schema used to encode mail and contacts NOTIFY payloads; MailHints logs "mail hint dropped" on decode failure

### MAIL-6: AccountHooks promise bridge duplicated between mail and server, and the adapter lives in a service file
- Severity: medium
- Files: packages/mail/src/services/connect-mailbox.ts:196, packages/mail/src/services/connect-mailbox.ts:242, apps/server/src/adapters/account-hooks.ts:11
- Problem: `makeMailAccountHooks` (`linking`) and the server's `makeChatAccountHooks` (`link`) repeat the same steps: `runPromiseExit`, `catchTag` to `LinkRejected`, `tapErrorCause` with `logError`, then `throw Cause.squash`. The mail copy also sits inside the ConnectMailbox service file, which mixes an Effect service with a Promise adapter. `AccountHooksLive` in mail is used only by `tests/auth-harness.ts`; production uses the server's composite.
- Fix: Add `runLinkHook(runtime, effect, annotations)` to `@avazal/auth/account-hooks` and use it from both adapters. Move `makeMailAccountHooks` to `src/adapters/mail-account-hooks.ts`, or into apps/server next to the chat adapter. Move the test-only `AccountHooksLive` into `tests/auth-harness.ts`.
- Crosses areas: yes (auth, apps/server, chat-sync)
- Risk: low ; Test: packages/mail/tests/connect-mailbox.integration.test.ts
- Status: fixed 9b2b2724. makeMailAccountHooks moved to src/adapters/mail-account-hooks.ts, test-only AccountHooksLive moved to tests/auth-harness.ts; shared runLinkHook in @avazal/auth deferred: crosses SEC/SRV

### MAIL-7: Upload URL path hard-coded in the service, duplicating the HTTP API route
- Severity: medium
- Files: packages/mail/src/services/attachment-store.ts:98, packages/schema/src/attachments-api.ts:30
- Problem: `uploadPath` builds `/v1/mail/attachments/${id}/content?grant=` by hand while the route is defined separately in the HttpApi contract. If the route is renamed, presigned upload URLs break with no type error. It also puts HTTP routing knowledge inside the storage service.
- Fix: Export `ATTACHMENT_CONTENT_PATH` (or an `attachmentContentPath(id)` builder) from `@avazal/schema/attachments-api`. Use it in the endpoint definition and in `uploadPath`. The output stays byte-identical.
- Crosses areas: yes (schema)
- Risk: low ; Test: packages/mail/tests/outbox-attachments.test.ts
- Status: fixed 050f8fb5. ATTACHMENT_CONTENT_PATH/attachmentContentPath in @avazal/schema/attachments-api used by the endpoint and uploadPath

### MAIL-8: Inline provider-label SQL bypasses the provider-labels helpers
- Severity: medium
- Files: packages/mail/src/repositories/message-lookups.ts:119, packages/mail/src/repositories/thread-summaries.ts:36, packages/mail/src/repositories/thread-summaries.ts:95, packages/mail/src/repositories/provider-labels.ts:3
- Problem: `sentAddressesSince` writes `'SENT' = ANY(...)` inline even though `isSent` exists in `provider-labels.ts`. thread-summaries inlines `'DRAFT' = ANY`, `'INBOX' = ANY` and `'UNREAD' = ANY`. Other packages copy the same literals too (ai/owner-replies, ai/spam-candidates, contacts/interactions).
- Fix: Use `isSent(mailMessage.providerLabels)` in message-lookups. Add `hasLabel(labels, label)` (or `isDraft`) to `provider-labels.ts` and use it in thread-summaries. Callers in ai and contacts can switch later.
- Crosses areas: yes (ai, contacts for the follow-up)
- Risk: low ; Test: packages/mail/tests/thread-facts.integration.test.ts
- Status: fixed 791e6b97. hasLabel in provider-labels; message-lookups uses isSent, thread-summaries uses hasLabel (SQL unchanged; ai/contacts copies left for later)

### MAIL-9: Hand-rolled JSON.parse and type narrowing for CleanShot page data
- Severity: medium
- Files: packages/mail/src/domain/page-media.ts:81
- Problem: External page content goes through `try { JSON.parse(...) } catch { return null }` and is then checked with a chain of `typeof`/`in` tests. This is a hand-written validator on untrusted data, which the standards say to replace with Schema.
- Fix: `const CleanshotMedia = Schema.parseJson(Schema.Struct({ is_image: Schema.Literal(true), media_url: Schema.String }))`, then `Schema.decodeUnknownOption(CleanshotMedia)(unescapeJs(raw)).pipe(Option.map((m) => m.media_url), Option.getOrNull)`.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/page-media.test.ts
- Status: fixed 09d6f545. CleanShot page data decoded with Schema.parseJson + decodeUnknownOption

### MAIL-10: Two different `ProviderError` types with the same name
- Severity: medium
- Files: packages/mail/src/domain/errors.ts:23, packages/mail/src/ports/mail-provider.ts:118, packages/mail/src/services/outbox-delivery.ts:12, packages/mail/src/services/outbox-delivery.ts:23
- Problem: `domain/errors.ts` exports `ProviderError` with `CursorExpired`; `ports/mail-provider.ts` exports `ProviderError` without it. The only consumer of the domain version (outbox-delivery) immediately removes `CursorExpired` again, which gives exactly the port type. An import picked by autocomplete can widen or narrow error channels without anyone noticing.
- Fix: Delete `ProviderError` from `domain/errors.ts`. In outbox-delivery, import `ProviderError` from `../ports/mail-provider` and use it as `SendError` directly.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/outbox.test.ts
- Status: fixed 138319a8. deleted domain ProviderError; outbox-delivery uses the port ProviderError

### MAIL-11: Viewer ownership predicate re-implemented outside viewer.ts
- Severity: medium
- Files: packages/mail/src/repositories/event-feed.ts:80, packages/mail/src/repositories/mail-accounts.ts:188, packages/mail/src/repositories/viewer.ts:8
- Problem: `viewer.ts` exists to hold the "account belongs to this org + user" rule, but `eventsAfter` and `requestPermission` each rebuild `eq(organizationId) && eq(userId)` on `mailAccount` by hand. That is a tenancy rule repeated in three places.
- Fix: Export `ownedBy(viewer): SQL` from `viewer.ts` and use it in `viewerAccountIds`, `eventsAfter` and `requestPermission`.
- Crosses areas: no (ai and scheduling have more copies and could adopt it later)
- Risk: low ; Test: packages/mail/tests/tenancy.integration.test.ts
- Status: fixed 791e6b97. ownedBy(viewer) in viewer.ts used by viewerAccountIds, eventsAfter and requestPermission

### MAIL-12: Hand-rolled "now as Date" repeated across services
- Severity: low
- Files: packages/mail/src/services/outbox.ts:85, packages/mail/src/services/connect-mailbox.ts:69, packages/mail/src/services/sandbox-provider.ts:46, packages/mail/src/services/push-changes.ts:25, packages/mail/src/services/outbox-delivery.ts:142, packages/mail/src/services/mail-tokens.ts:34
- Problem: There are three local `Effect.map(Clock.currentTimeMillis, (m) => new Date(m))` helpers and about 12 inline `new Date(yield* Clock.currentTimeMillis)` calls. `gmail-resource.ts` in the same package and 22 files elsewhere already use `DateTime.nowAsDate`.
- Fix: Replace all of them with `yield* DateTime.nowAsDate` and delete the local `now`/`currentDate` constants. It is still Clock-backed, so TestClock tests are unaffected.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/outbox.test.ts
- Status: fixed fd9cee9b. DateTime.nowAsDate replaces local now/currentDate helpers and inline new Date(Clock...) calls

### MAIL-13: Banned `//` comment
- Severity: low
- Files: packages/mail/src/services/gmail-resource.ts:95
- Problem: A two-line `//` comment above `stateOf`; `//` comments are banned.
- Fix: Convert it to a one-line `/* */` that states the reason ("Gmail's first sync is the backfill job, so no cursor means still backfilling").
- Crosses areas: no
- Risk: low ; Test: n/a
- Status: fixed 7284df0c. line comment above stateOf turned into a one-line block comment

### MAIL-14: Unused type re-exports
- Severity: low
- Files: packages/mail/src/services/link-media.ts:12, packages/mail/src/services/remote-images.ts:16, packages/mail/src/services/remote-images.ts:17
- Problem: `export type { ColorScheme }` and `export type { ResolveHost }` are re-exports, which are banned, and nothing in the repo imports them. `RemoteImagesOptions` is only an alias of `PublicHttpOptions` and is used only in its own file.
- Fix: Delete both re-exports. Replace `RemoteImagesOptions` with `PublicHttpOptions`.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/remote-images.test.ts
- Status: fixed 7284df0c. dropped ColorScheme/ResolveHost re-exports and RemoteImagesOptions alias

### MAIL-15: ColorScheme hand-written beside the HTTP schema literal
- Severity: low
- Files: packages/mail/src/domain/page-media.ts:4, packages/schema/src/link-titles-api.ts:28
- Problem: `type ColorScheme = "light" | "dark"` duplicates `Schema.Literal("light", "dark")` in the link API contract.
- Fix: Export `ColorScheme = Schema.Literal("light", "dark")` and its type from `@avazal/schema/link-titles-api`. Use it in the endpoint and in page-media.
- Crosses areas: yes (schema)
- Risk: low ; Test: packages/mail/tests/page-media.test.ts
- Status: fixed 09d6f545. ColorScheme schema exported from @avazal/schema/link-titles-api, used by the endpoint and page-media

### MAIL-16: Gmail provider id and active-status rule duplicated in NotifyMailbox
- Severity: low
- Files: packages/mail/src/services/notify-mailbox.ts:41, packages/mail/src/services/notify-mailbox.ts:42, packages/mail/src/services/sync-deps.ts:5, packages/auth/src/auth.ts:53
- Problem: The query uses the literal `"gmail"` where `GMAIL_PROVIDER_ID` exists, and it inlines `notInArray(["ReauthRequired","Disconnected"])`, the same rule as `isActive` in sync-deps. `sync-deps.ts` is also a grab-bag name, which the standards discourage.
- Fix: Use `GMAIL_PROVIDER_ID`. Add `INACTIVE_STATUSES` (`as const satisfies StatusTag[]`) in `domain/account.ts` next to `SYNCING_STATUSES`. Derive `isActive` from it, move `isActive` into `domain/account.ts`, and rename what remains of sync-deps to `new-ids.ts`.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/account.test.ts
- Status: fixed f832abfc. INACTIVE_STATUSES + isActive in domain/account; NotifyMailbox uses them and GMAIL_PROVIDER_ID; sync-deps renamed new-ids

### MAIL-17: Duplicated "enqueue, warn on failure" blocks
- Severity: low
- Files: packages/mail/src/services/connect-mailbox.ts:78, packages/mail/src/services/connect-mailbox.ts:89, packages/mail/src/services/thread-actions.ts:284
- Problem: Three copies of `jobs.enqueue(job).pipe(Effect.catchAll((e) => Effect.logWarning(msg).pipe(Effect.annotateLogs({ reason: e.reason }))))`.
- Fix: Add `enqueueBestEffort(job, message)` to the `MailJobs` service, or as a helper in `mail-jobs.ts`, and call it from all three places.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/thread-actions.test.ts
- Status: fixed ab6d9f03. enqueueBestEffort in mail-jobs used by ConnectMailbox (x2) and ThreadActions

### MAIL-18: Read failures are all reported as "too large"
- Severity: low
- Files: packages/mail/src/services/public-http.ts:51, packages/mail/src/services/remote-images.ts:64
- Problem: `readCapped` signals the size cap with `throw new Error("too large")`, and the caller maps every rejection, including socket resets mid-body, to `unavailable("too large")`. The logs then show the wrong reason.
- Fix: Make `readCapped` return `Option<Uint8Array>` (None means over the cap) and let real I/O errors reject. In remote-images, map None to "too large" and rejections to "read failed". This can be done together with the MAIL-2 scoped rewrite.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/remote-images.test.ts
- Status: fixed 70fd792a. readCapped returns Option; over-cap maps to "too large", socket errors to "read failed"

### MAIL-19: Promise.all inside outbox transactions for a single row
- Severity: low
- Files: packages/mail/src/repositories/outbox.ts:204, packages/mail/src/repositories/outbox.ts:238
- Problem: `transition` and `insert` both run `Promise.all(rows.map(recordUpdate))`. The update is keyed by id, so there is at most one row. Promise.all is banned and implies concurrency that a single pg transaction client does not have.
- Fix: Use `for (const row of rows) await recordUpdate(tx, row, now)`, or build all events and make one `appendEvents` call per account.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/outbox.test.ts
- Status: fixed 3504b290. outbox transition/insert record update events sequentially (recordUpdates) instead of Promise.all

### MAIL-20: `latestPerKey(..., () => false)` actually means "first per key"
- Severity: low
- Files: packages/mail/src/repositories/upsert-messages.ts:51, packages/mail/src/repositories/upsert-messages.ts:90, packages/mail/src/repositories/upsert-messages.ts:259
- Problem: The helper is called with constant predicates to mean "first wins" (threads) and "last wins" (messages), so the name says the opposite of what one call site does.
- Fix: Replace it with two named helpers, `firstPerKey` and `lastPerKey`, built on `Arr.dedupeWith` or a Map, and drop the predicate argument.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/thread-facts.integration.test.ts
- Status: fixed 3504b290. firstPerKey/lastPerKey replace latestPerKey with constant predicates

### MAIL-21: Sandbox send encodes the whole MIME message to read one header
- Severity: low
- Files: packages/mail/src/services/sandbox-provider.ts:37
- Problem: `contentTypeOf` runs `encodeMime`, which base64-encodes every attachment, only to regex out the top `Content-Type`.
- Fix: Export a `topContentType(email)` from `domain/mime.ts` (multipart/mixed when there are attachments, multipart/alternative when there is html, otherwise text/plain, with the same boundary) and use it in both `encodeMime` and the sandbox.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/mime.test.ts
- Status: fixed 0c418de0. topContentType in domain/mime shares builders with encodeMime; sandbox no longer encodes MIME

### MAIL-22: Oversized files that mix responsibilities
- Severity: low
- Files: packages/mail/src/repositories/mail-accounts.ts:1 (369 lines), packages/mail/src/repositories/outbox.ts:1 (418 lines), packages/mail/src/repositories/upsert-messages.ts:1 (321 lines), packages/mail/src/services/connect-mailbox.ts:1 (245 lines)
- Problem: `mail-accounts.ts` holds lifecycle (create/remove/status), permission requests/grants and token-failure streaks in one service. `outbox.ts` puts state-transition writes and read queries in one module. `connect-mailbox.ts` also contains the hooks adapter (MAIL-6).
- Fix: Split mail-accounts into `mail-account-lifecycle.ts`, `mail-account-permissions.ts` and `mail-account-tokens.ts`, spread into the same `MailAccounts` tag the way `MailStoreLive` composes its parts. Split the outbox repository into `outbox-transitions.ts` and `outbox-queries.ts`, composed the same way. The public Tag shapes stay unchanged.
- Crosses areas: no
- Risk: low ; Test: packages/mail/tests/outbox.test.ts, packages/mail/tests/connect-mailbox.integration.test.ts
- Status: fixed 86f9d045. mail-accounts split into lifecycle/permissions/tokens parts and outbox repository into transitions/queries/rows, composed into the same Tags; upsert-messages (318 lines) left as is (no concrete split proposed)


## CTS: packages/contacts, scheduling

### CTS-1: Hold state writes silently drop lost updates, so confirm can report Confirmed while the row says Expired
- Severity: high
- Files: packages/scheduling/src/repositories/holds.ts:158, packages/scheduling/src/services/hold-release.ts:32, packages/scheduling/src/services/hold-release.ts:84, packages/scheduling/src/services/holds.ts:237, packages/scheduling/src/services/holds.ts:243
- Problem: `writeHoldState` updates `WHERE id = row.id AND state = row.state` but its result is never read, and `settle` / `writeHoldStateTo` return `void`. If `Holds.expire` (worker `ReleaseExpiredHolds`) moves a due `Held` row to `Expired` while `Holds.confirm` is patching the same event, confirm's `settle(row, "Confirmed")` matches 0 rows and nothing notices. Confirm then returns `state: "Confirmed"` (holds.ts:243) while the DB keeps `Expired`, and the slot can be held again. The expire path's `deleteEvent` gets `EventChanged` (the etag moved after the patch) and still settles to Expired.
- Fix: Add `.returning({ id: calendarHold.id })` to `writeHoldState` and return `rows.length > 0`. Change `WriteHoldState` to `Effect.Effect<boolean>` and have `settle` return that value. When it is false, log `Effect.logWarning("hold state changed concurrently")` annotated with `holdId`, `from` and `to`; this part keeps behaviour. In `confirm`, when the Confirmed settle did not apply, re-read `slotRow` and return `toHold` of the stored row, or fail `unavailable("Changed")`. That changes the result, so agree it as a local follow-up.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (add an expire-during-confirm case to packages/scheduling/tests/holds.integration.test.ts; packages/scheduling/tests/hold-release.test.ts covers the release fake)
- Status: fixed 7dc0cdd5 (logging) + local follow-up. writeHoldState returns whether the guarded update applied and settle logs "hold state changed concurrently" with holdId/from/to; unit test added. Follow-up: decide what confirm returns when its Confirmed settle loses to expire (re-read row or fail Changed) and add the expire-during-confirm integration case; that changes the API result

### CTS-2: Calendar sealed-table definitions live in contacts, so calendar depends on contacts for its own tables
- Severity: medium
- Files: packages/contacts/src/repositories/sealed-calendar.ts:7, packages/contacts/src/repositories/sealed-calendar.ts:13, packages/contacts/src/repositories/sealed-registry.ts:15, packages/calendar/src/repositories/calendars.ts:1, packages/calendar/src/repositories/events.ts:4, packages/scheduling/src/repositories/calendar-busy.ts:5, packages/contacts/package.json:18
- Problem: `CalendarCalendars` and `CalendarEventsTable` seal `calendar_calendar` and `calendar_event`, but they are defined and registered in `@avazal/contacts`. `@avazal/calendar` and `@avazal/scheduling` import the calendar package's own table definitions from contacts. Ownership is inverted: a contacts change ripples into calendar sealing.
- Fix: Move `sealed-calendar.ts` into `packages/calendar/src/repositories/` and export it as `@avazal/calendar/sealed-calendar`. Register the two tables from a calendar sealed registry with the same table objects, so the sealing format does not change. Update the imports in contacts (`meetings.ts`, `contact-book.ts`, `tests/sealed-seed.ts`), scheduling (`calendar-busy.ts`) and calendar. Calendar already imports `ContactJobs` from contacts (`calendar-resource.ts:2`), so first break that edge to avoid a workspace cycle: define the enqueue port as a tag in calendar and provide it from `ContactJobsLive` in server wiring. This is a local follow-up.
- Crosses areas: yes (calendar, crypto registry wiring in apps/server)
- Risk: medium ; Test: packages/calendar/tests/calendar-sync.integration.test.ts, packages/contacts/tests/contacts-at-rest.integration.test.ts
- Status: local follow-up. move sealed-calendar.ts to packages/calendar after breaking calendar->contacts ContactJobs edge with a calendar-owned port provided in server wiring; crosses calendar and apps/server crypto registry

### CTS-3: Contact-thread query duplicated between recentThreads and latestThreads
- Severity: medium
- Files: packages/contacts/src/repositories/contact-book.ts:133, packages/contacts/src/repositories/contact-book.ts:168
- Problem: `recentThreads` and `latestThreads` repeat the same `selectDistinct ... from contactInteraction innerJoin mailThread where org/user/withOneOf orderBy lastMessageAt desc` query. They differ only in the `snippet` column and the limit (5 vs 1), so the two copies can drift.
- Fix: Extract `threadsWithAny(db, sealed, owner, emails, limit)`. It selects id, accountId, providerThreadId, subject, snippet and lastMessageAt, then opens `MailThreads`. Have `latestThreads` take `[0]` and `contactDetails` map away `snippet`; `contactDetails` already opens `MailThreads` itself at line 349, which collapses into the helper.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contacts-at-rest.integration.test.ts, apps/server/tests/contacts-api.integration.test.ts
- Status: fixed 37d2723b. threadsWithAny serves contact detail and latestThreads

### CTS-4: addressesOf duplicates contactAddresses
- Severity: medium
- Files: packages/contacts/src/repositories/contact-book.ts:54, packages/contacts/src/repositories/contacts.ts:117
- Problem: `addressesOf` runs the same `select(emailColumns).from(contactEmail).where(inArray(contactId, ids))` and `sealed.open(ContactEmails, ...)` as the exported `contactAddresses`, then groups the rows.
- Fix: Have `addressesOf` call `contactAddresses(db, sealed, contactIds)` (keep its empty-ids short-circuit) and only do the `Map.groupBy` and sort.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contacts-at-rest.integration.test.ts
- Status: fixed 37d2723b. addressesOf reuses contactAddresses

### CTS-5: The "contacts changed" pg_notify payload is hand-built JSON with no shared schema
- Severity: medium
- Files: packages/contacts/src/repositories/contact-book.ts:400, packages/mail/src/services/mail-hints.ts:20
- Problem: `notifyContactsChanged` builds `{kind:"contacts",organizationId,userId}` with `JSON.stringify`. The decoder is a private `Notification` schema in mail-hints.ts. A field rename on either side compiles but makes `decodeUnknownOption` drop every contacts hint without a trace.
- Fix: Export the contacts-hint struct from `@avazal/mail/event-log`, beside `MAIL_EVENTS_CHANNEL`, and reuse it in mail-hints' union. Encode with `Schema.encodeSync(Schema.parseJson(ContactsHint))`. Move `notifyContactsChanged` next to `notifyAccountChanged` in packages/mail/src/repositories/events.ts. The wire payload stays identical.
- Crosses areas: yes (mail)
- Risk: low ; Test: packages/mail/tests/mail-hints.integration.test.ts
- Status: rejected. already fixed on main by MAIL-5 (9a2fd41e, @avazal/mail/hint-payload); notifyContactsChanged now encodes with it

### CTS-6: Calendar-account lookup repeated in three scheduling services and kept in calendar-busy.ts
- Severity: medium
- Files: packages/scheduling/src/repositories/calendar-busy.ts:39, packages/scheduling/src/repositories/calendar-busy.ts:55, packages/scheduling/src/services/availability.ts:83, packages/scheduling/src/services/holds.ts:94, packages/scheduling/src/services/proposals.ts:141
- Problem: Three services repeat `Effect.promise(() => readGmailAccounts(db, userId))` followed by `calendarAccount(...)`. Both helpers live in the busy-time repository, which has nothing to do with busy time, and each service takes `Database` only to do this.
- Fix: Add `repositories/calendar-accounts.ts` with `readGmailAccounts`, `calendarAccount` and an Effect `calendarAccountOf(userId)` returning `{ accounts, calendar: Option<...> }`. Use it in Availability (accounts and calendar id), in Holds.holdCalendar and in ProposalsLive.hasCalendar, and drop the repeated Database plumbing.
- Crosses areas: no
- Risk: low ; Test: packages/scheduling/tests/proposals.test.ts, packages/scheduling/tests/holds.integration.test.ts
- Status: fixed 7dc0cdd5. repositories/calendar-accounts.ts calendarAccountOf used by Availability, Holds, Proposals; Database dropped from Availability/Proposals

### CTS-7: `//` line comments (banned)
- Severity: low
- Files: packages/scheduling/src/domain/hold.ts:14, packages/scheduling/src/domain/hold.ts:17, packages/scheduling/src/repositories/holds.ts:143, packages/scheduling/src/services/holds.ts:181, packages/scheduling/src/services/holds.ts:218, packages/scheduling/src/services/proposals.ts:119
- Problem: Six `//` comments in an area where only `/* */` "why" comments are allowed.
- Fix: Convert each one to a one-line `/* ... */` with the same rationale text.
- Crosses areas: no
- Risk: low ; Test: n/a (lint)
- Status: fixed 7dc0cdd5. six // comments converted to /* */

### CTS-8: recompute accumulates withoutEvidence across owners and re-deletes earlier owners' ids
- Severity: low
- Files: packages/contacts/src/services/contact-projection.ts:127, packages/contacts/src/services/contact-projection.ts:145
- Problem: `withoutEvidence` is declared outside the per-owner loop but flushed inside it. Each later owner's `deleteContactsWithoutEvidence` re-sends every earlier owner's ids. The extra deletes are no-ops today, but the scoping is wrong and the DELETE grows with each owner.
- Fix: Declare `const withoutEvidence: string[] = []` inside the `for (const owned of ...)` body.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contact-projection.integration.test.ts
- Status: fixed 37d2723b. withoutEvidence scoped per owner

### CTS-9: Promise.all used instead of Effect.all
- Severity: low
- Files: packages/contacts/src/repositories/contact-directory.ts:122, packages/contacts/src/repositories/people.ts:10, packages/scheduling/src/repositories/calendar-busy.ts:171
- Problem: Three places wrap `Promise.all` of two queries in `Effect.promise`, which the code standards ban, and the queries get no spans.
- Fix: Replace with `Effect.all([Effect.promise(() => a), Effect.promise(() => b)], { concurrency: "unbounded" })`. In people.ts, make `accountsWithPeople` return an Effect and drop the `Effect.promise` wrapper at people-cleanup.ts:48.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/people-cleanup.integration.test.ts, packages/contacts/tests/contact-search.integration.test.ts, packages/scheduling/tests/holds.integration.test.ts
- Status: fixed 37d2723b. Promise.all -> Effect.all in people, directory (and calendarBusy in 7dc0cdd5)

### CTS-10: Strength ordering defined twice (SQL CASE and JS map)
- Severity: low
- Files: packages/contacts/src/repositories/contacts.ts:220, packages/contacts/src/repositories/contact-directory.ts:13
- Problem: `strengthRank` hard-codes `strong 0, good 1, weak 2, else 3` in SQL and `STRENGTH_ORDER` repeats it in JS. The list order and the search order can drift.
- Fix: Export one `STRENGTH_ORDER` from contacts.ts and build the CASE from it: `sql.join(Object.entries(STRENGTH_ORDER).map(([s, n]) => sql\`when ${s} then ${n}\`))`. Import it in contact-directory.ts.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contact-search.integration.test.ts, packages/contacts/tests/contacts-at-rest.integration.test.ts
- Status: fixed 37d2723b. strengthRank CASE built from exported STRENGTH_ORDER

### CTS-11: ContactDirectory cache key encodes the owner as a string and parses it back
- Severity: low
- Files: packages/contacts/src/repositories/contact-directory.ts:41, packages/contacts/src/repositories/contact-directory.ts:115
- Problem: `ownerKey` joins `organizationId/userId` and `load` splits on `/` with `""` defaults. An id containing `/` would load the wrong owner, and a malformed key quietly queries empty ids.
- Fix: Key the `Cache` by `Data.struct({ organizationId, userId })`, which has structural equality, and destructure it in `load`.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contact-search.integration.test.ts
- Status: fixed 37d2723b. directory cache keyed by Data.struct owner

### CTS-12: `sealedRows` is a pointless alias of SealedTables
- Severity: low
- Files: packages/contacts/src/repositories/interactions.ts:20, packages/contacts/src/services/contact-projection.ts:96, packages/contacts/src/services/people-cleanup.ts:29
- Problem: `export const sealedRows = SealedTables` re-exports a tag under a second name. Two services use the alias and every other file imports `SealedTables` directly.
- Fix: Delete the alias and `yield* SealedTables` from `@avazal/crypto/sealed-tables` in both services.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/contact-projection.integration.test.ts
- Status: rejected. alias exists on purpose: crypto boundary test forbids services importing @avazal/crypto, so services reach SealedTables through the repository

### CTS-13: Hold write-change type duplicated
- Severity: low
- Files: packages/scheduling/src/services/hold-release.ts:13, packages/scheduling/src/repositories/holds.ts:161
- Problem: `HoldWrite` in hold-release.ts restates the inline `changes` parameter type of `writeHoldState`.
- Fix: Export `type HoldWrite` from repositories/holds.ts, use it in `writeHoldState`, and import it in hold-release.ts.
- Crosses areas: no
- Risk: low ; Test: packages/scheduling/tests/hold-release.test.ts
- Status: fixed 7dc0cdd5. HoldWrite exported from repositories/holds.ts

### CTS-14: `as` casts brand DB ids instead of using the schema
- Severity: low
- Files: packages/contacts/src/repositories/contact-book.ts:100, packages/contacts/src/services/people-cleanup.ts:54
- Problem: `row.id as ContactId` and `id as MailAccountId` brand raw DB strings by assertion. contact-search.ts brands the same `ContactId` with a Schema decode, so the codebase does it both ways.
- Fix: Use `ContactId.make(row.id)` and `MailAccountId.make(id)`. Branded-schema `make` validates the value. Alternatively, type the drizzle column with `$type<ContactId>()` at the select site.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/people-cleanup.integration.test.ts, packages/contacts/tests/contacts-at-rest.integration.test.ts
- Status: fixed 37d2723b. ContactId / MailAccountId decoded with schema instead of cast

### CTS-15: Needlessly exported internals
- Severity: low
- Files: packages/contacts/src/repositories/sealed-tables.ts:13, packages/contacts/src/domain/eligibility.ts:42
- Problem: `emailTag` and `isAutomated` are exported but referenced only inside their own files. A repo-wide grep finds no other users, and they widen the package surface.
- Fix: Drop the `export` keyword on both.
- Crosses areas: no
- Risk: low ; Test: packages/contacts/tests/eligibility.test.ts
- Status: fixed 37d2723b. emailTag and isAutomated unexported

### CTS-16: Oversized files mixing responsibilities
- Severity: low
- Files: packages/contacts/src/repositories/contact-book.ts:1, packages/contacts/src/services/contact-projection.ts:1, packages/scheduling/src/services/holds.ts:1, packages/contacts/src/repositories/interactions.ts:1, packages/scheduling/src/repositories/holds.ts:1
- Problem:
  - contact-book.ts (410 lines) holds list, detail, recent threads, recent meetings, updates and pg_notify.
  - contact-projection.ts (318 lines) holds recompute, sync, backfill, meetings and People cleanup.
  - services/holds.ts (309 lines) holds placing, confirming, expiring and reconciling.
  - interactions.ts (221 lines) holds the shared `Db`/`Sealed`/`Owner` types, owner lookups, thread paging, address parsing (`toStoredMail`) and interaction upserts.
  - repositories/holds.ts (208 lines) holds the sealed-table definition, the mail-draft read, the primary-calendar read and the hold queries.
- Fix: Split along these seams:
  - contact-book.ts into `contact-summaries.ts`, `contact-detail.ts` (threads and meetings) and `contact-updates.ts`.
  - The shared types into `repositories/types.ts`, and `toStoredMail` into `domain/thread-message.ts`.
  - `CalendarHolds` into `repositories/sealed-holds.ts`, and `readOwnedDraft`/`ownedDrafts` into `repositories/owned-drafts.ts`.
  - The placeSlots/confirm logic out of services/holds.ts into `services/hold-placement.ts`.
  - Do this after CTS-3, CTS-4 and CTS-6 shrink the files.
- Crosses areas: no
- Risk: low ; Test: existing integration suites in packages/contacts/tests and packages/scheduling/tests
- Status: fixed 881ba7a0, 006af716. contact-book -> contact-summaries/detail/updates, types.ts, domain/thread-message.ts; scheduling sealed-holds.ts, owned-drafts.ts, services/hold-placement.ts. Note: packages/scheduling integration failed 1 of 16 once after rebase, then passed 16/16 twice in a row (flaky under load)

### CTS-17: Scheduling SQL lives outside repositories/
- Severity: low
- Files: packages/scheduling/src/preferences-repository.ts:1, packages/scheduling/src/calendar-time-zone.ts:10
- Problem: Two files sit at the `src/` root even though the package keeps persistence in `src/repositories/`: `preferences-repository.ts` and `calendar-time-zone.ts`, which runs an inline drizzle query inside its Layer. `CalendarTimeZone` is also declared in `preferences.ts` but implemented in a different file.
- Fix: Move `preferences-repository.ts` to `repositories/preferences.ts`. Extract the primary-time-zone query to `repositories/calendar-time-zone.ts`, which leaves the Layer as a thin map and decode. Keep the package export paths (`./preferences`, `./calendar-time-zone`) pointing at the same public modules.
- Crosses areas: no
- Risk: low ; Test: packages/scheduling/tests/preferences.test.ts
- Status: fixed 320bdad7. preferences-repository -> repositories/preferences; time-zone query -> repositories/calendar-time-zone; export paths unchanged


## DOC: packages/documents

### DOC-1: Background refresh failures mark bindings unavailable without logging
- Severity: high
- Files: packages/documents/src/document-sync-live.ts:78-100
- Problem: `refreshBinding` ends with `Effect.catchAll(() => ... sync.unavailable(binding, time))`. Every failure in `refresh` is turned into a silent `unavailableAt` write with no log. That covers a database error, a Slack 5xx or rate limit, a content-store or cipher failure, and a `prepare` size rejection. The scheduled `refreshAll` and the `refreshSource` webhook path therefore give no signal when canvases stop syncing.
- Fix: before the `catchAll`, add `Effect.tapErrorCause((cause) => Effect.logWarning("Document refresh failed", cause).pipe(Effect.annotateLogs({ documentId: binding.documentId, workspaceId: binding.workspaceId })))`. This uses the same shape as `publish-execution.ts:108-112`. The recovery behaviour stays the same.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts ("oldest-first repair reaches every binding beyond its batch size")
- Status: fixed 9b3209a5. refreshBinding logs the cause before marking the binding unavailable

### DOC-2: Reconcile failures are swallowed into "unknown" with no log
- Severity: high
- Files: packages/documents/src/publish-worker.ts:87-90
- Problem: `reconcile(actor, binding, op).pipe(Effect.catchAll(() => Effect.asVoid(mark(op, "unknown"))))` drops the cause. Failures include a corrupt or undecodable saved plan (`DocumentStorageFailed "Saved publish plan could not be decoded"`), S3 or cipher errors, and provider verify errors. The operation simply backs off forever in `unknown`, and nothing records why. `execute` and `apply` both log before they catch, so this path is the only one that doesn't.
- Fix: add `Effect.tapErrorCause((cause) => Effect.logWarning("Document publish reconcile failed", cause).pipe(Effect.annotateLogs({ operationId: op.id })))` before the `catchAll`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts ("temporary saved-plan read failure stays typed and later recovery succeeds")
- Status: fixed 9b3209a5. reconcile failure logged before marking unknown

### DOC-3: Documents.list hides connected documents on any access failure without logging
- Severity: high
- Files: packages/documents/src/documents-live.ts:84-91
- Problem: `visible` maps every `sourceAccess.check` failure to `false` through `Effect.match({ onFailure: () => false })`. The test at document-sync.integration.test.ts:617 relies on hiding the document. But a `DocumentStorageFailed` such as "Slack connection is temporarily unavailable" (apps/server/src/adapters/document-source-identity.ts:146) makes canvases vanish from the sidebar with no trace on the server.
- Fix: keep the `false` result, but log failures other than `DocumentNotFound` first: `sourceAccess.check(member, binding).pipe(Effect.tapError((error) => error._tag === "DocumentNotFound" ? Effect.void : Effect.logWarning("Connected document hidden from list").pipe(Effect.annotateLogs({ documentId: binding.documentId, reason: error._tag }))), Effect.match(...))`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts ("unavailable connected rows do not prevent listing native documents")
- Status: fixed 9b3209a5. list logs non-NotFound access failures before hiding the row

### DOC-4: Transient errors while authorizing a queued publish fail it permanently
- Severity: high
- Files: packages/documents/src/publish-worker.ts:25-49, packages/documents/src/publish-worker.ts:23-24, packages/documents/src/publish-worker.ts:81-85
- Problem: `authorize` catches every error and returns `Option.none()`, and `refuse` then marks a `queued` operation `failed`. A database blip in `members.lookup` or `sync.binding`, or a Slack `DocumentStorageFailed` from `access.check`, is therefore treated the same as a revoked membership: the user's publish is dropped for good. An `unknown` operation in the same situation only backs off.
- Fix: in `authorize`, change `Effect.catchAll(() => Effect.succeedNone)` to `Effect.catchTag("DocumentNotFound", () => Effect.succeedNone)`. Make `process` let other errors propagate after the existing log, so the operation stays `queued` and `recover` picks it up again. If an unbounded retry is a concern, call the existing `retry(op)` from publish-execution instead, which already caps at `MAX_ATTEMPTS`.
- Crosses areas: no
- Risk: medium (changes the outcome for transient errors only) ; Test: needs characterisation test (make `accessFailure` a `DocumentStorageFailed` while the operation is queued, run `process`, and expect it to stay queued rather than fail)
- Status: fixed 249d6bd7. authorize lets DocumentStorageFailed propagate for queued ops (stays queued, recover retries); NotFound/Invalid still fail; characterisation test in document-scheduling

### DOC-5: Root cause dropped on every database and content-store failure
- Severity: medium
- Files: packages/documents/src/repositories/document-codec.ts:14-25, packages/documents/src/repositories/content-store.ts:29-32, packages/documents/src/repositories/content-store.ts:54-58, packages/documents/src/repositories/content-store.ts:69-78
- Problem: `databaseCall` replaces any non-domain throw with `DocumentStorageFailed({ reason: "Document database operation failed" })` and discards `cause`. Content-store `failed()` does the same for S3 and cipher errors. Its outer `Effect.mapError(failed)` also overwrites cipher `OpenError` and `SealError`. These become HTTP 502 responses (packages/schema/src/documents.ts:126), and the original error is never logged anywhere.
- Fix: in `databaseCall`, keep the mapping but add `Effect.tapError((error) => error._tag === "DocumentStorageFailed" ? Effect.logError("Document database call failed", cause) : Effect.void)`. To do that, capture `cause` in `catch` with `Effect.tryPromise({ try, catch: (cause) => cause })` and map it afterwards. In content-store, replace `catch: failed` and `Effect.mapError(failed)` with one `Effect.tapErrorCause(Effect.logWarning)` followed by `Effect.mapError(failed)`. The error schema stays the same, so the API is unchanged.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/documents.integration.test.ts ("failed object upload never creates a visible file or revision")
- Status: fixed 7dbc699a. databaseCall and content store log the original DB/S3/cipher error before mapping to DocumentStorageFailed (wire shape unchanged)

### DOC-6: Each draft autosave, refresh and restore repeats the remote source-access check
- Severity: medium
- Files: packages/documents/src/documents-live.ts:65,82, packages/documents/src/documents-live.ts:126,138, packages/documents/src/document-history.ts:64-68,95, packages/documents/src/document-sync-live.ts:55,76, packages/documents/src/document-content.ts:119-130
- Problem: `read` always calls `authorize` again, and for connected documents that is a Slack `access` API call (apps/server/src/adapters/document-sources.ts:160-163). So:
  - `saveDraft`/`resolveDraft` check access twice per autosave.
  - `refresh` checks access twice: an explicit `access.check`, then again in `docs.read`.
  - `restore` checks access three times, through `revision`, then `authorize`, then `read`. It also loads the node twice.

  This doubles Slack rate-limit pressure on the hottest path.
- Fix: split `read` in document-content.ts into `readAs(member, id, source)`, which runs `body` and `draftOf` concurrently and attaches the given `source`. Keep `read = authorize` followed by `readAs`. In `saveDraft`, `save` and `restore`, keep the result of the first `authorize` and call `readAs`. In `restore`, make `revision` return the source it already authorized, or add an internal `revisionAs(member, id, revisionId, source)`, and drop the second `authorize` and `repo.node`. In `refresh`, map the explicit `access.check` result into the source shape and call `readAs`. The access decisions are the same; only the duplicate calls go away.
- Crosses areas: no
- Risk: medium (the access check is no longer repeated after the write) ; Test: packages/documents/tests/documents.integration.test.ts ("historical reads protect drafts and restore creates a new conditional head"), document-sync.integration.test.ts
- Status: fixed 8d1dba16. readAs(member,id,source) reuses the first authorize in saveDraft/save/restore/refresh; restore loads the node once via loadRevision

### DOC-7: Promise.all inside databaseCall in Documents.list
- Severity: medium
- Files: packages/documents/src/documents-live.ts:94-99
- Problem: `databaseCall(() => Promise.all([repo.list(...), repo.bindings(...)]))` hand-rolls concurrency, which code-standards bans. If one query rejects, the other keeps running unobserved.
- Fix: `yield* Effect.all([databaseCall(() => repo.list(org)), databaseCall(() => repo.bindings(org))], { concurrency: 2 })`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/documents.integration.test.ts
- Status: fixed 85b7e3c7. Documents.list uses Effect.all with concurrency 2 instead of Promise.all

### DOC-8: Object-key formats built in two places
- Severity: medium
- Files: packages/documents/src/publish-execution.ts:84, packages/documents/src/repositories/content-store.ts:21-26
- Problem: the publish plan key `org/${org}/documents/${doc}/operations/${op}/plan.enc` is written inline in `apply`. The revision key lives in content-store. Both share the sealed AAD namespace (`document_content:${key}`), so a drift in either one breaks decryption of stored objects.
- Fix: add `planObjectKey(op: { organizationId, documentId, id })` next to `revisionObjectKey` in content-store.ts. Keep the string byte-identical, because the stored format must not change, and use it in `apply`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts (the recovery tests read the plan back)
- Status: fixed a61e4226. planObjectKey next to revisionObjectKey, byte-identical, pinned by tests/object-keys.test.ts

### DOC-9: Connected-document visibility rule differs between object refs and Documents
- Severity: medium
- Files: packages/documents/src/repositories/document-object-kind.ts:38-64, packages/documents/src/documents-live.ts:84-91, packages/documents/src/document-content.ts:24-38
- Problem: ref search and resolve decide visibility of a bound document in SQL: the viewer owns a chat account in that workspace and is a member of the conversation if there is one. `Documents.list`/`read` instead use `DocumentSourceAccess.check`, which resolves the Slack identity and checks scope plus live `slack.access`. As a result, a canvas pill can resolve to a title the viewer then gets a 404 for, and the reverse is also possible. The same policy is stated twice in two different ways.
- Fix (Local follow-up, because it changes what refs return): put the SQL `canSee` predicate in one exported module, for example `repositories/document-visibility.ts`. Use it as the pre-filter in `repo.bindings`/`repo.list`, so both paths share one coarse rule and `DocumentSourceAccess` stays the live check. Agree the intended rule with product before changing what refs return.
- Crosses areas: yes (refs object kinds, apps/server document-sources adapter)
- Risk: medium ; Test: needs characterisation test (ref resolve versus `Documents.read` for a viewer outside the conversation)
- Status: local follow-up. Re-checked: refs (document-object-kind.ts canSee: chat account in workspace + conversation membership, SQL) and Documents.list/read (DocumentSourceAccess.check: Slack identity + scope + live slack.access) still apply different rules, so a pill can resolve a title the viewer then 404s on. Product must agree the intended rule before refs change; then extract canSee to repositories/document-visibility.ts and pre-filter repo.bindings/list with it. Needs a characterisation test (ref resolve vs Documents.read for a viewer outside the conversation).

### DOC-10: Content uploaded before the transaction leaves orphaned blobs on every conflict
- Severity: medium
- Files: packages/documents/src/document-content.ts:43-77, packages/documents/src/documents-live.ts:67-81, packages/documents/src/document-sync-live.ts:64-75,136-163, packages/documents/src/publish-execution.ts:46-54
- Problem: `prepare` uploads the encrypted body to S3 before the conditional database write. If the write then fails, the object is never referenced: draft generation conflicts on every stale autosave, `import` skipping because of a base race or active operation, `connect` losing the dedupe race, and `finish` returning early. Nothing deletes these objects, so they pile up without bound in the bucket.
- Fix (Local follow-up, because it needs a sweep job): add a scheduled sweep that lists `org/*/documents/*/revisions/*` keys older than one hour without a `document_revision` row, and deletes them. Alternatively, on a typed `DocumentConflict` from the write, delete the just-uploaded key with `Effect.onError`. That would need a `delete` on `DocumentContentStore`.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test
- Status: local follow-up. Re-checked: prepare() still uploads the sealed body before the conditional DB write; stale autosaves, import races, connect dedupe and finish early-return leave unreferenced org/*/documents/*/revisions/*/body.enc objects. Needs either a scheduled sweep (keys older than 1h with no document_revision row) or a delete on DocumentContentStore plus Effect.onError on DocumentConflict. New infra/job, so not done here.

### DOC-11: recover logs that reconciliation is needed but drops the cause
- Severity: medium
- Files: packages/documents/src/document-sync-live.ts:216-229
- Problem: `process(...).pipe(Effect.catchAll(() => Effect.logWarning("Document operation requires reconciliation")))` logs only the operation ID. The error, such as a database failure in `ops.get` or a decode failure, is lost.
- Fix: `Effect.catchAllCause((cause) => Effect.logWarning("Document operation requires reconciliation", cause).pipe(Effect.annotateLogs({ operationId: op.id })))`. Also note that `catchAll` here does not catch defects from `decodeUnknownSync`, so one bad row stops the batch. `catchAllCause` fixes that as well.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-scheduling.integration.test.ts
- Status: fixed 9b3209a5. recover uses catchAllCause and logs the cause (defects no longer stop the batch)

### DOC-12: Rejected publish steps are not logged
- Severity: medium
- Files: packages/documents/src/publish-execution.ts:63-76
- Problem: `dispatch` turns `DocumentWriteRejected` into `mark(op, "failed" | "unknown")` without logging the `reason`. That reason can be "Document was archived before dispatch" or "Source access could not be confirmed before writing". The Slack adapter logs only Slack API failures (apps/server/src/adapters/document-sources.ts:123-131), not these rejections.
- Fix: add `Effect.tapError((error) => Effect.logWarning("Document publish step rejected").pipe(Effect.annotateLogs({ operationId: op.id, step: index, reason: error.reason })))` before the final `catchTag`. Narrow it to the `DocumentWriteRejected` tag.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-scheduling.integration.test.ts ("archiving during preflight prevents the pending remote mutation")
- Status: fixed 9b3209a5. rejected publish steps logged with step and reason

### DOC-13: databaseCall lives in the name codec module
- Severity: low
- Files: packages/documents/src/repositories/document-codec.ts:14-25
- Problem: `document-codec.ts` holds two unrelated responsibilities: the Promise-to-typed-error adapter for every repository call, and the sealed name codec. Every service imports the codec module just to get `databaseCall`.
- Fix: move `databaseCall` to `src/repositories/database-call.ts` and update its 6 importers (documents-live, document-content, document-history, document-sync-live, publish-execution, publish-worker).
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 25e2cf66. databaseCall moved to repositories/database-call.ts, 6 importers updated

### DOC-14: Lease, stale-window and state-set constants duplicated
- Severity: low
- Files: packages/documents/src/operation-repository.ts:171,217, packages/documents/src/publish-worker.ts:71, packages/documents/src/operation-repository.ts:203, packages/documents/src/sync-repository.ts:21,56
- Problem: the 60 s publish lease is a literal in both `claim` and `step`. If they drift, `stillRunning` and `due` disagree. The resumable-state list is written twice: `["queued", "unknown", "applying"]` in `process` and `["queued", ...activeStates]` in `mark`. `activeStates` is a mutable `DocumentOperationState[]` exported from sync-repository but owned by operation logic.
- Fix: add `operation-states.ts` exporting `activeStates` and `resumableStates` as `as const` readonly tuples, plus `PUBLISH_LEASE_MS = 60_000`. Use them in all four places, and import `activeStates` from there in sync-repository.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts
- Status: fixed a61e4226. operation-states.ts owns activeStates, resumableStates, PUBLISH_LEASE_MS

### DOC-15: publishExecution leaks its repository and mark helper to the worker
- Severity: low
- Files: packages/documents/src/publish-execution.ts:214, packages/documents/src/publish-worker.ts:22,57,64
- Problem: `publishExecution` returns `{ execute, reconcile, mark, ops }`. `publishWorker` then uses `ops.get` and `ops.claim` from it rather than building its own repository, as every other module does with `makeOperationRepository(db)`. The execution module is exporting its persistence dependency.
- Fix: in publish-worker.ts, create `const ops = makeOperationRepository(db)` and return only `{ execute, reconcile, mark }` from `publishExecution`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts
- Status: fixed a61e4226. publishExecution returns { execute, reconcile, mark }; worker builds its own ops repo

### DOC-16: publish reloads the operation it just wrote
- Severity: low
- Files: packages/documents/src/document-sync-live.ts:182-194
- Problem: `ops.freeze` already returns the full row, either from `.returning()` or from the existing idempotent match. `publish` then runs `ops.get(op.id)` again before building the view.
- Fix: `return operationView(op)`.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts ("publish is verified and repeated idempotency keys never reapply")
- Status: fixed 85b7e3c7. publish returns the row from ops.freeze

### DOC-17: Boolean resolve flag threaded through saveDraft and writes.draft
- Severity: low
- Files: packages/documents/src/documents-live.ts:59-83,119-122, packages/documents/src/revision-writes.ts:72-112, packages/documents/src/document-history.ts:82-89
- Problem: `saveDraft(member, input, resolve = false)` and `writes.draft(..., resolve = false)` switch between two concurrency rules with a positional boolean. code-standards asks for tagged unions over boolean flags, and the call in `restore` passes a bare `true`.
- Fix: replace the flag with `mode: "edit" | "resolve"`, with `"edit"` as the default, and update the three call sites. The logic stays the same.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/document-sync.integration.test.ts ("connect deduplicates, refresh preserves drafts, publish conflicts then converges")
- Status: fixed edad7224. saveDraft/writes.draft take mode "edit" / "resolve" instead of a boolean

### DOC-18: "Folders have no content" guard duplicated in revision writes
- Severity: low
- Files: packages/documents/src/revision-writes.ts:43-47, packages/documents/src/revision-writes.ts:84-88
- Problem: `save` and `draft` both repeat `lockOrganization`, `requireNode`, and `kind !== "file"` followed by `throw DocumentInvalid`.
- Fix: add `lockFile(tx, org, id)` in revision-writes.ts, which locks, requires the node and asserts it is a file, then returns the node. Call it from both.
- Crosses areas: no
- Risk: low ; Test: packages/documents/tests/documents.integration.test.ts
- Status: fixed edad7224. lockFile shared by save and draft in revision-writes

### DOC-19: Test-only access layer lives in src; unused TestDocuments export
- Severity: low
- Files: packages/documents/src/source-access.ts:19-24, packages/documents/tests/testing.ts:50-53
- Problem: `DocumentSourceAccessDenied` is used only by tests (tests/testing.ts and documents.integration.test.ts), but it ships in `src`. `TestDocuments` in tests/testing.ts is exported and referenced nowhere in the repo. knip does not catch it because testing.ts is a package entry.
- Fix: move `DocumentSourceAccessDenied` into tests/testing.ts and delete `TestDocuments`.
- Crosses areas: no
- Risk: low ; Test: the package integration tests
- Status: fixed 741a0401. DocumentSourceAccessDenied moved into tests/testing.ts; unused TestDocuments deleted

### DOC-20: localstack Files client setup copied three times in tests
- Severity: low
- Files: packages/documents/tests/testing.ts:14-34, packages/documents/tests/documents.integration.test.ts:40-56, packages/documents/tests/content-store.integration.test.ts:16-31
- Problem: the same `makeTestBucket`, `localstackUrl`, `acquireRelease(new Files({ adapter: s3(...) }))` and `raw.destroy()` block appears three times.
- Fix: export `localstackFiles` (a scoped Effect that returns `Files`) from tests/testing.ts. Build `TestDocumentContentStore` on top of it, and use it in both integration tests.
- Crosses areas: no
- Risk: low ; Test: the same tests
- Status: fixed 741a0401. localstackFiles in tests/testing.ts used by TestDocumentContentStore and both integration tests

### DOC-21: Advisory organization lock helper re-implemented per package
- Severity: low
- Files: packages/documents/src/repository.ts:27-30, packages/chat/src/repositories/sidebar-writes.ts:12, packages/auth/src/ensure-membership.ts:192, packages/ai/src/repositories/label-rows.ts:131
- Problem: four packages write their own `pg_advisory_xact_lock(...)` wrapper, and they use different hash functions (`hashtextextended` in documents, `hashtext` elsewhere).
- Fix: add `advisoryXactLock(tx, key, hash: "hashtext" | "hashtextextended")` to `@avazal/db`, and have each package call it with its current key and hash. Each lock ID must stay identical so that old and new deploys still exclude each other.
- Crosses areas: yes (chat, auth, ai, db)
- Risk: low ; Test: packages/documents/tests/documents.integration.test.ts and the matching package tests
- Status: fixed 202f0be7. advisoryXactLock(tx, key, hash) in @avazal/db/advisory-lock; ai, auth, chat (2), documents keep key and hash; unit test pins generated SQL+params to the old queries

### DOC-22: Files over 200 lines mixing responsibilities
- Severity: low
- Files: packages/documents/src/operation-repository.ts:1-327, packages/documents/src/repository.ts:1-234, packages/documents/src/document-sync-live.ts:1-233, packages/documents/src/publish-execution.ts:1-215
- Problem:
  - operation-repository.ts holds idempotency digesting (`createHash`), the retry backoff policy inside `mark`, the claim and lease logic, `finish`'s five-table settle, and the `due` scheduling query.
  - repository.ts mixes row types, the lock helper, the recursive-ancestor SQL and node CRUD.
  - document-sync-live.ts holds refresh, connect, publish, operation and recover.
- Fix:
  - operation-repository.ts: move `finish` to `operation-settle.ts` and `due` plus the scheduling alias to `operation-schedule.ts`. Move the backoff `retryAt` computation into a pure `unknownRetryAt(attempts, now)` and the digest into `idempotencyDigest(org, id, actor, key)`, keeping the outputs identical.
  - repository.ts: move `ancestors` and `requireParent` to `folder-ancestry.ts`.
  - document-sync-live.ts: move `refresh` and `refreshBinding` to `document-refresh.ts`.
- Crosses areas: no
- Risk: low ; Test: package integration tests, plus a unit test for `unknownRetryAt`
- Status: fixed 8dc5502f,e38d7b4d. operation-repository split into operation-settle/schedule/retry/idempotency (unit tests pin backoff and digest); folder-ancestry.ts; document-refresh.ts. publish-execution.ts (250 lines) left as is, no split prescribed

### DOC-23: binding.unavailableAt is written but never read
- Severity: low
- Files: packages/documents/src/sync-repository.ts:79-83,179, packages/db/src/schema/documents/documents.ts:153
- Problem: `unavailableAt` is set by `sync.unavailable` and cleared by `import`, but no code in the repo reads it. Nothing in the API or the UI uses it.
- Fix (Local follow-up, because the column cannot be dropped): either expose it in `Document.source` as an optional field, which needs an API and design decision, or leave it in place and document it as operational-only in the db schema. The field doesn't block anything until then.
- Crosses areas: yes (schema, web)
- Risk: low ; Test: none needed
- Status: local follow-up. Re-checked: binding.unavailableAt is still only written (sync.unavailable) and cleared (sync.import); nothing in apps/web, apps/server or the schema API reads it. Column can't be dropped. Decide whether to expose it as an optional Document.source field (API + design decision) or keep it operational-only.

### DOC-24: Unchecked `as DocumentId` casts on database rows in the object kind
- Severity: low
- Files: packages/documents/src/repositories/document-object-kind.ts:100,126
- Problem: database `fileNode.id` strings are cast to the `DocumentId` brand with `as`, whereas the rest of the package decodes them, for example `Schema.decodeUnknownSync(DocumentId)` in document-sync-live.ts.
- Fix: decode `DocumentId` once per row inside `visible` with `Schema.decodeUnknown(DocumentId)` and `Effect.orDie` (the kind's contract has no error channel), then drop both casts.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (resolve and search on a seeded document)
- Status: fixed 0695a1dc. object kind decodes DocumentId per row (Effect.orDie) and drops both casts; tests/document-object-kind.integration.test.ts covers search/resolve


## DB: packages/db, schema

### DB-1: pg Pool has no `error` listener, so an idle-connection drop can crash the server process
- Severity: high
- Files: packages/db/src/client.ts:15-24
- Problem: `DatabaseLive` builds `new Pool(...)` and never attaches `pool.on("error", ...)`. node-postgres emits `error` on the Pool when an idle pooled client loses its connection (for example a DB restart or the Neon pooler closing idle connections; `listenUrl` in config.ts shows a `-pooler` host is in use). An EventEmitter `error` with no listener throws, and nothing in apps/server installs `uncaughtException`, so the API/worker process dies. The only `on("error")` handlers in the repo are on the dedicated LISTEN clients in chat-hints.ts and mail-hints.ts.
- Fix: in the `acquireRelease` acquire step, get `const runtime = yield* Effect.runtime<never>()` and register `pool.on("error", (error) => Runtime.runFork(runtime)(Effect.logWarning("Database.pool idle client error").pipe(Effect.annotateLogs({ error: String(error) }))))` before returning the pool. pg already removes the broken client from the pool, so logging is all that is needed. While editing, drop the redundant `.pipe(Effect.orDie)` after `Effect.promise` in the release step, because `Effect.promise` already dies on rejection.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (emit `error` on the pool inside the layer and assert the scope stays alive)
- Status: fixed 12adad17. pg Pool error listener logs idle client errors; characterisation test

### DB-2: Viewer `timeZone` fields are bare `Schema.String`; an unknown zone produces NaN ramp math and silently drops the warm-up pace warning
- Severity: medium
- Files: packages/schema/src/sending-health.ts:18, packages/schema/src/sending-health.ts:34-36, packages/schema/src/mail-ai.ts:311, packages/schema/src/outbox.ts:57, packages/schema/src/mail.ts:301, packages/schema/src/calendar-api.ts:16-18, packages/schema/src/scheduling.ts:7-12, packages/schema/src/time-zone.ts:1-12, packages/deliverability/src/services/send-verdicts.ts:75-112, packages/deliverability/src/domain/ramp.ts:82-140
- Problem: five HTTP contracts take `timeZone: Schema.optional(Schema.String)` and pass it unchecked into `TZDate`/`tzOffset`. With an invalid zone those return NaN (I checked with `tzOffset("Nope/Zone", …)` and `new TZDate(…, "Nope/Zone")`). `rampPace` then compares `usedToday >= NaN`, which is false, so `SendVerdicts.paceWarning` quietly returns no warning. `rampProgress` also returns `week: NaN`, which JSON-encodes as `null` in `DomainHealth`. Meanwhile there are already two validated zone schemas: `ViewerTimeZone` (calendar-api.ts, `isKnownTimeZone`) and branded `TimeZone` (scheduling.ts, `isIanaTimeZone`).
- Fix: move one `ViewerTimeZone` schema into `packages/schema/src/time-zone.ts`. Make it lenient so deployed clients keep working: `Schema.optional(Schema.String)` transformed so that a value failing `isKnownTimeZone` decodes to `undefined`, and the services' existing `DEFAULT_TIME_ZONE` fallback applies. Use it in `VerdictRequest.compose`, `TimeZoneParams`, `ReplyRequest`, the outbox send schema (outbox.ts:57) and the compose send schema (mail.ts:301). Have `calendar-api.ts` import it from there instead of defining its own. Leave the scheduling `TimeZone` brand as is, since it is a stored preference.
- Crosses areas: yes (deliverability, mail send paths)
- Risk: low ; Test: packages/deliverability/tests/ramp.test.ts plus needs characterisation test (an invalid zone decodes to the default zone)
- Status: fixed 1e4d9389. OptionalViewerTimeZone drops unknown zones at the API edge; ViewerTimeZone moved to time-zone.ts

### DB-3: The chat SSE wire contract is defined three times, and the shared `ChatHint` schema does not match what is sent
- Severity: medium
- Files: packages/schema/src/chat.ts:247-271, apps/server/src/routes/chat/events.ts:23-39, apps/web/src/chat/chat-feed.ts:15-38, packages/chat/src/domain/realtime.ts:11-23, apps/server/src/routes/mail/events.ts:23-28, packages/schema/src/mail.ts:44-48
- Problem: the server hand-writes SSE frames with `JSON.stringify({ workspaceId, seq })`, `named("presence", …)` and `named("typing", { …, threadRootId: threadRootId ?? null })`. The web client decodes them with its own `ChangedHint`, `PresenceEvent` and `TypingEvent` structs, and the realtime signals are a third copy in packages/chat. The shared `ChatHint` union is not used for any of this. Its `Typing` variant (`Typing.fields`: no `workspaceId`, optional `threadRootId`, extra `at`) and its `Read` variant match nothing that is emitted, and the exported `Typing` schema has no users outside chat.ts. Mail does the same: `MailHint` exists in the schema, but mail/events.ts:25 stringifies `{ accountId, seq }` by hand.
- Fix: in packages/schema/src/chat.ts, replace `Typing` and the unused `ChatHint` variants with three wire structs: `ChatChangedFrame { workspaceId, seq }`, `ChatPresenceFrame { workspaceId, presences }` and `ChatTypingFrame { workspaceId, conversationId, threadRootId: NullOr(ExternalId), memberId }`, matching today's JSON exactly. In events.ts, encode each frame with `Schema.encodeSync(Frame)`. In chat-feed.ts, delete the local structs and decode with the shared ones. In packages/chat, derive `ChatHintSignal` from `Changed | Resync | RealtimeSignal` without `ChatHint`. In mail/events.ts, encode with `Schema.encodeSync(MailHint)`.
- Crosses areas: yes (chat, web, server routes)
- Risk: low (wire bytes unchanged) ; Test: apps/server/tests/chat-events-stream.test.ts, apps/web/src/chat/chat-feed.test.ts
- Status: fixed 972b1ba6. Chat{Changed,Presence,Typing,Canvas}Frame in @avazal/schema/chat-live-events encoded by server, decoded by web; unused Typing and ChatHint Presence/Typing/Read variants removed; server test pins bytes, web test decodes captured frames

### DB-4: The mail event payload contract lives in packages/mail; the HTTP page and the `mail_events.payload` column are untyped, and the web client re-declares a slice
- Severity: medium
- Files: packages/mail/src/domain/events.ts:20-62, packages/schema/src/mail.ts:50-60, packages/db/src/schema/mail/events.ts:19, apps/web/src/mail/mail-feed.ts:11-23, packages/mail/src/repositories/event-feed.ts:11-18, packages/db/src/schema/chat/events.ts:315
- Problem: `GET /v1/mail/events/list` returns `StoredMailEvent.payload: Schema.Unknown`. The real payload union `MailEvent` is in packages/mail (not packages/schema), so apps/web hand-copies the `thread.action_failed` and `outbox.updated` variants in mail-feed.ts, and event-feed.ts declares a third partial `FailedOutboxEvent`. `mail_events.payload` is plain `jsonb()`, whereas `chat_events.payload` is `$type<typeof ChatFeedEvent.Encoded>()`.
- Fix: move `MailEvent`, plus the `MailAccountId`/`MailMessageId` brands and the `MailAccountStatus` union it uses, from packages/mail/src/domain/{events,account}.ts into a new `packages/schema/src/mail-events.ts`. packages/mail then imports them, with no re-export. Type the column `payload: jsonb("payload").$type<typeof MailEvent.Encoded>().notNull()`. In mail-feed.ts, decode with `Schema.Union(...MailEvent.members.filter(...))` or with the exported variant structs instead of the local copies. Keep `StoredMailEvent.payload` as `Schema.Unknown` on the wire so old clients are unaffected.
- Crosses areas: yes (mail, web)
- Risk: low ; Test: apps/web/src/mail/mail-feed.test.ts, apps/server/tests/push-changes.integration.test.ts
- Status: deferred: wrap-up requested before start; codemod ready (scratchpad/sws/move-imports.py, scratchpad/sws/mail-events.ts); web must keep outbox.updated built from OutboxUpdate.fields (MailEvent variant lacks `error`) and omit accountId from thread.action_failed to keep mail-feed.test passing; event-feed should keep spreading raw payload

### DB-5: Mail account status tags are listed twice, and the mailbox HTTP contracts type `status` as a bare string
- Severity: medium
- Files: packages/schema/src/mail.ts:86-93, packages/mail/src/domain/account.ts:10-17, packages/schema/src/mail.ts:96-101, packages/schema/src/mail-settings.ts:18-27, apps/web/src/components/settings/mailboxes/mailbox-row.tsx:14, apps/web/src/mail/mailbox-status.ts:36
- Problem: `MailAccountStatusTag` (schema, used for the DB CHECK) restates the six `_tag`s of `MailAccountStatus` (packages/mail) by hand, so adding a status needs two edits that nothing cross-checks. `InboxMailbox.status` and `ConnectedMailbox.status` are `Schema.String`, so the web code compares against untyped literals (`new Set(["Live", "Backfilling", "Degraded"])`, `status === "Backfilling"`) without type checking.
- Fix: after DB-4 moves `MailAccountStatus` into packages/schema, define `MailAccountStatusTag` next to it and add `satisfies Record<MailAccountStatus["_tag"], null>`, using the same exhaustive-record pattern as contact-interactions.ts. Set `status: MailAccountStatusTag` in `InboxMailbox` and `ConnectedMailbox`. The server only ever writes CHECK-constrained values, so the encoded JSON is unchanged, and the web comparisons become type-checked.
- Crosses areas: yes (mail, web)
- Risk: low ; Test: apps/web/src/mail/mailbox-status.test.ts
- Status: deferred: depends on DB-4; keep wire status Schema.String, move MailAccountStatusTag next to MailAccountStatus and key transitions `satisfies` by it

### DB-6: Web API clients re-declare request/response schemas that packages/schema already defines
- Severity: medium
- Files: apps/web/src/documents/documents-api.ts:19-20, packages/schema/src/documents-api.ts:29-31, packages/schema/src/documents-api.ts:70, apps/web/src/chat/directory-api.ts:42-48, apps/web/src/chat/directory-api.ts:175-178, packages/schema/src/chat.ts:161-166, packages/schema/src/chat-api.ts:723
- Problem: `Nodes` and `History` in documents-api.ts are copies of the inline success schemas of `DocumentsApi.list` and `DocumentsApi.history`. `encodeStatus` in directory-api.ts re-declares `MemberStatus` field for field, and `setMyDnd` hand-encodes `DndRequest` (`until.toISOString()`) instead of using the schema.
- Fix: in documents-api.ts (schema), export `DocumentNodes = Schema.Struct({ nodes: Schema.Array(FileNode) })` and `DocumentHistory`, use them in the endpoints, and import them in the web client. In directory-api.ts, replace the local struct with `Schema.encodeSync(MemberStatus)` and add `encodeDnd = Schema.encodeSync(DndRequest)` for `setMyDnd`.
- Crosses areas: yes (web)
- Risk: low ; Test: needs characterisation test (encode output equals current JSON)
- Status: fixed 9ec77a9f. DocumentNodes/DocumentHistory exported; directory client encodes MemberStatus/DndRequest via schema

### DB-7: Missing indexes for hot queries (Local follow-up: needs a new migration)
- Severity: medium
- Files: packages/db/src/schema/mail/outbox.ts:37-58, packages/ai/src/repositories/live-send.ts:16-61, packages/db/src/schema/mail/messages.ts:42-77, packages/mail/src/repositories/message-lookups.ts:106-121, packages/deliverability/src/services/send-verdicts.ts:151, packages/ai/src/repositories/user-inbound.ts:13-29, packages/db/src/schema/ai/smart-label-overrides.ts:21-38, packages/ai/src/repositories/label-overrides.ts:30-45, packages/db/src/schema/mail/drafts.ts:42-66, packages/ai/src/repositories/draft-proposals.ts:29-53
- Problem: I checked each against the 0068 snapshot.
  - `liveSend`/`heldSend` filter `mail_outbox` by `(source, source_id)` ordered by `created_at` every time draft context loads, and no index covers `source`/`source_id`.
  - `sentAddressesSince` runs on every send verdict and `userInbound` on label preview. Both filter `mail_messages` by `account_id` plus an `internal_date` range or order, but no `(account_id, internal_date)` index exists, so the whole account is read via the `(account_id, provider_message_id)` prefix.
  - `senderLabelOverrides` runs once per classified message and filters `smart_label_overrides` by `(account_id, sender_lookup)`, while the PK leads with `label_id`.
  - `openProposals` filters `mail_drafts` by `account_id`, which has no index. The same column also backs the cascading tenant FK.
- Fix (Local follow-up, additive `CREATE INDEX CONCURRENTLY` in a new migration; never edit applied ones):
  - `index("mail_outbox_source_idx").on(source, sourceId, createdAt.desc())`
  - `index("mail_messages_account_date_idx").on(accountId, internalDate.desc())`
  - `index("smart_label_overrides_account_sender_idx").on(accountId, senderLookup)`
  - `index("mail_drafts_account_idx").on(accountId)`
- Crosses areas: yes (mail, ai, deliverability)
- Risk: low ; Test: existing integration suites; verify with EXPLAIN on a seeded DB
- Status: local follow-up. add a new migration (never edit applied ones) with: CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_outbox_source_idx ON mail_outbox (source, source_id, created_at DESC); CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_messages_account_date_idx ON mail_messages (account_id, internal_date DESC); CREATE INDEX CONCURRENTLY IF NOT EXISTS smart_label_overrides_account_sender_idx ON smart_label_overrides (account_id, sender_lookup); CREATE INDEX CONCURRENTLY IF NOT EXISTS mail_drafts_account_idx ON mail_drafts (account_id); plus matching index() entries in the drizzle tables; verify with EXPLAIN on a seeded DB

### DB-8: `mail_classifications.labels` is untyped jsonb and is read back with an `as` cast
- Severity: medium
- Files: packages/db/src/schema/mail/classifications.ts:15, packages/ai/src/repositories/label-assignments.ts:64-73, packages/schema/src/mail-ai.ts:80-84
- Problem: the column is `jsonb("labels").notNull().default([])` with no type, so `writeLabels` reads it as `unknown` and casts it with `stored.labels as LabelProbability[]`. That is an unchecked cast on data from storage, while `chat_events.payload` and `scheduling_preferences.working_hours` use the typed-jsonb pattern.
- Fix: declare `labels: jsonb("labels").$type<readonly (typeof LabelProbability.Encoded)[]>().notNull().default([])` and remove the cast in label-assignments.ts. This changes types only; there is no migration.
- Crosses areas: yes (ai)
- Risk: low ; Test: packages/ai label assignment integration tests
- Status: fixed 7410b57f. mail_classifications.labels typed jsonb; label/classification casts removed

### DB-9: CHECK-constrained enum columns lack `$type`, so about 15 read sites re-decode values the database already guarantees
- Severity: low
- Files: packages/db/src/schema/chat/accounts.ts:23, packages/db/src/schema/chat/workspaces.ts:89-102, packages/db/src/schema/chat/later.ts:410, packages/db/src/schema/chat/sidebar-sections.ts:886, packages/db/src/schema/ai/smart-label-overrides.ts:17, packages/db/src/schema/mail/outbox.ts:18-26, packages/db/src/schema/mail/classifications.ts:11, packages/chat/src/repositories/chat-reads.ts:95, packages/chat-sync/src/services/sync-store.ts:30-34, packages/mail/src/repositories/outbox.ts:126, packages/ai/src/repositories/label-overrides.ts:20, packages/ai/src/repositories/ai-store.ts:126
- Problem: calendar, contacts, holds and documents tables type their literal columns (`text("kind").$type<EventKind>()`), but the chat and mail tables use plain `text` plus `oneOf` CHECKs. Repositories therefore add `Schema.decodeUnknownSync(ChatAccountStatus | ChatProviderId | WorkspaceStatus | ImportMode | LaterState | SidebarSectionType | OutboxStatus | LabelOverrideMode | StoredTab)` at read time, which is duplicate validation and a throw path that can never be taken.
- Fix: add `.$type<typeof X.Type>()` to each `oneOf`-guarded text column, using the same literal schema the CHECK already references. Then delete the corresponding `decodeUnknownSync` helpers and fix any insert sites that pass plain `string`. Types only; no migration.
- Crosses areas: yes (chat, chat-sync, mail, ai)
- Risk: low ; Test: `bun run typecheck` plus existing repository integration tests
- Status: fixed 7410b57f (partial). $type on all oneOf-guarded columns (chat, mail, ai); outbox status and label override mode decodes removed. Deferred: removing the now-redundant decodeUnknownSync helpers in packages/chat (chat-later, rows, chat-reads, sidebar-sections, chat-accounts, chat-links) and packages/chat-sync (import-settings-store, sync-store, write-context): crosses CHAT/CSYNC (lands-last areas). ai-store.ts decodeTab reads raw SQL, so it stays

### DB-10: `browserTimeZone` is a browser-only, module-level mutable cache in the shared contract package
- Severity: low
- Files: packages/schema/src/zoned-time.ts:63-75, apps/web/src/calendar/calendar-screen.tsx:72, apps/web/src/routes/_authed/calendar.tsx:21, apps/web/src/settings/sending-health-api.ts:9
- Problem: packages/schema holds a `let knownTimeZone` cache built on `Date.now()` and `Intl…resolvedOptions()`. The only users are in apps/web. It is UI-runtime state in a package the server also imports.
- Fix: move `browserTimeZone` and its cache into `apps/web/src/lib/browser-time-zone.ts` and update the four web imports. zoned-time.ts keeps only the pure date math.
- Crosses areas: yes (web)
- Risk: low ; Test: none needed (pure move)
- Status: fixed c532a33e. browserTimeZone moved to apps/web/src/lib/browser-time-zone.ts

### DB-11: `chat-api.ts` (977 lines, 7 API groups) and `mail.ts` (401 lines, 6 groups) mix many contracts in one file
- Severity: low
- Files: packages/schema/src/chat-api.ts:241, packages/schema/src/chat-api.ts:316, packages/schema/src/chat-api.ts:487, packages/schema/src/chat-api.ts:749, packages/schema/src/chat-api.ts:892, packages/schema/src/chat-api.ts:941, packages/schema/src/chat-api.ts:967, packages/schema/src/mail.ts:62-405
- Problem: the files are well past the 200-line limit, and each `HttpApiGroup` plus its request/response structs changes for its own reasons. The package already uses one file per group (`chat-channels-api.ts`, `chat-search-api.ts`, `chat-surfaces-api.ts`).
- Fix: split chat-api.ts into `chat-workspaces-api.ts`, `chat-read-api.ts`, `chat-write-api.ts`, `chat-people-api.ts`, `chat-events-api.ts`, `chat-realtime-api.ts` and `chat-webhooks-api.ts`, and mail.ts into `mail-events-api.ts`, `inbox-api.ts`, `labels-api.ts`, `drafts-api.ts`, `compose-api.ts` and `mail-webhooks-api.ts`. Add each to package.json `exports` and update the imports, with no re-export barrel. Add one group per PR.
- Crosses areas: yes (all importers of `@avazal/schema/chat-api` and `/mail`)
- Risk: low ; Test: `bun run typecheck`
- Status: deferred. stopped for wrap-up; chat-api.ts split into 7 group files and mail.ts into 6 (typechecked for chat-api only) in scratchpad/swc-unlanded-all.patch; still needs per-group commits

### DB-12: `packages/db/src/schema.ts` lists every table three times (import, export, `schema` object)
- Severity: low
- Files: packages/db/src/schema.ts:1-136, packages/db/src/client.ts:5, packages/auth/src/auth.ts:3, packages/db/tests/readable-columns.test.ts:4, packages/keys/tests/sealed-registry.test.ts:2
- Problem: every new table needs three matching edits. Forgetting the `schema` object entry silently drops the table from drizzle's relational config and from the readable-columns and sealed-registry guards. The chat tables already avoid this with `export *` and `...chat`.
- Fix: replace the per-table imports and the hand-built object with `export * from "./schema/<domain>/<file>"` lines. In client.ts, use `import * as schema from "./schema"`, since drizzle ignores non-table values such as `GMAIL_RESOURCE`. Export `schema` as `export const schema = Object.fromEntries(Object.entries(tables).filter(([, v]) => is(v, PgTable)))` from a namespace import so auth and the tests keep a tables-only object.
- Crosses areas: yes (auth, keys tests)
- Risk: medium (better-auth adapter reads the object keys) ; Test: packages/db/tests/readable-columns.test.ts, packages/keys/tests/sealed-registry.test.ts
- Status: fixed 880c1302. tables listed once in schema/tables/index.ts; schema object filters PgTables (same 70 keys, drizzle-kit reports no changes)

### DB-13: Exports with no importer outside their own file
- Severity: low
- Files: packages/schema/src/api.ts:7, packages/db/src/config.ts:3, packages/schema/src/principal.ts:18-23, packages/schema/src/refs/object-id.ts:3, packages/schema/src/refs/parsers/gmail.ts:7, packages/schema/src/refs/parsers/avazal.ts:4, packages/schema/src/errors.ts:59, packages/schema/src/chat.ts:43, packages/schema/src/chat-message-import.ts:4, packages/schema/src/chat-sidebar-sections.ts:63, packages/schema/src/chat-profile-photo.ts:22, packages/schema/src/match.ts:4, packages/schema/src/search-query.ts:11, packages/schema/src/zoned-time.ts:9
- Problem: knip cannot flag these because every package.json `exports` file counts as an entry. A repo-wide `rg -w` finds no importer for: `HealthResponse` (not even used in-file), `DatabaseConfigShape`, `OBJECT_PREFIXES`, `bracketed`, `APP_ORIGIN`, `PERMISSIONS_RESULT_PATH`, `HISTORY_DAYS`, `MESSAGE_IMPORT_MAX`, `SIDEBAR_SNAPSHOT_MAX_SECTIONS`, `profilePhotoDimensions`, `MatchSpan`, `Phrase`, `LocalDateTime`. Separately, `Owner` is exported only so it can be aliased as `type Session = Owner`, which 100+ files import, so there are two names for one shape.
- Fix: delete `HealthResponse`. Drop the `export` keyword from the others, which are still used inside their files. Rename the `Owner` schema to `Session` (`export const Session = Schema.Struct(...)`, `export type Session = typeof Session.Type`) and delete the alias.
- Crosses areas: no
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 87d2eed4. HealthResponse deleted, file-local exports unexported, Owner renamed to Session


## SEC: packages/auth, billing, crypto, keys, contract

### SEC-1: A single DB defect permanently kills the Keyring's background sweep and flush fiber
- Severity: high
- Files: packages/crypto/src/keyring.ts:87-118, packages/crypto/src/data-key-store-live.ts:20-25, packages/crypto/src/data-key-store-live.ts:77-86
- Problem: `flushAll` only uses `Effect.catchAll`, which catches typed errors. `store.reserveSeals` is `Effect.promise` and `store.rotate` ends in `Effect.orDie`, so any transient Postgres error becomes a defect. That defect ends `Effect.all([cache.sweep, flushAll]).pipe(Effect.repeat(...), Effect.forkScoped)` silently, and from then on nothing periodically wipes expired or retired key material from memory or flushes seal counts. One defective id also stops the flush for every other id in that `forEach`.
- Fix: In `flushAll`, replace `Effect.catchAll` with `Effect.catchAllCause` and log `summarizeCause(cause)` from `./log-redaction` under the existing "seal count flush failed" message. Also wrap the repeated body (`Effect.all([cache.sweep, flushAll])`) in `Effect.catchAllCause(log)` before `Effect.repeat`, so the sweeper outlives any failure.
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/keyring.test.ts (add a case: a store whose `reserveSeals` dies once, then advance TestClock and assert the sweep still wipes)
- Status: fixed 6921b778. flushAll catches every cause per key and the sweep body is wrapped in catchAllCause; test with a store whose reserveSeals dies once

### SEC-2: The membership advisory-lock transaction holds a pool connection while it needs more connections and an outbound HTTP call
- Severity: high
- Files: packages/auth/src/ensure-membership.ts:137-195, packages/auth/src/auth.ts:291-298, packages/db/src/client.ts:18
- Problem: `makeEnsureMembership` opens `db.transaction` and takes `pg_advisory_xact_lock`. Inside it, `settleMembership(db, ...)` runs its reads on `db`, not `tx`, so each needs a second pooled connection. `api().createOrganization` goes through better-auth's adapter on the pool, and its `afterCreateOrganization` awaits `billing.register`, an Autumn HTTP POST, while the lock connection is still held. The `pg` Pool uses the defaults (max 10, no acquire timeout). With about 10 first-time users settling at once, every connection is a lock holder waiting for another connection, and the whole server pool deadlocks.
- Fix: Pass `tx` into `settleMembership` and use it for `existingMember`, `findUser`, `autoJoinOrganizationId` and `findMember`. Add a module-level `Effect.makeSemaphore` (or an equivalent async mutex created in `makeEnsureMembership`) whose permit count is well below the pool max, for example 3, and run the transaction inside it, so lock holders can never use up the pool. Leave the `billing.register` call in place; the semaphore bounds it.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (an integration test that runs 12 concurrent first sign-ins against a pool of max 10 and expects one organization per user)
- Status: fixed 6e2c54a0. settleMembership reads through the lock tx; a 3-permit semaphore bounds lock holders; integration test (12 concurrent first opens on a pool of 10) deadlocked before, passes now

### SEC-3: Concurrent auto-join claims die with a unique-violation defect instead of returning DomainTaken
- Severity: high
- Files: packages/auth/src/organization-settings.ts:79-119, packages/db/src/schema/auth/organizations.ts:18
- Problem: `setAutoJoin` checks `claimedElsewhere` and then calls `writeDomain`. `organization_auto_join_domain_idx` is unique, so when two workspaces claim the same domain at the same time, the second `UPDATE` throws inside `Effect.promise`. The caller gets a defect (a 500) instead of the typed `DomainTaken` the API declares. The impact is low and only shows when claims race.
- Fix: Make `writeDomain` an `Effect.tryPromise` and map Postgres code `23505` (walk `cause` the way `isUniqueViolation` does in packages/crypto/src/data-key-store-live.ts:10-18) to `new DomainTaken()`. Other errors stay `orDie`. Keep the pre-check so the common path is unchanged.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed eb071d8f. writeDomain maps unique violation to DomainTaken (isUniqueViolation moved to @avazal/db/unique-violation); integration test holding a rival claim open returned 500 before, 409 now

### SEC-4: SealedTables.seal throws KeyDestroyed as an untyped defect and puts the scope in `keyId`
- Severity: medium
- Files: packages/crypto/src/sealed-tables.ts:98-126, apps/server/src/worker/destroyed-scope.ts:4-13
- Problem: `keysFor` turns `KeyDestroyed` into `undefined` and throws away the real error. `seal` then throws `new KeyDestroyed({ keyId: spec.scopeOf(row) })` inside `Effect.map`, so the error arrives as a defect, outside the declared error channel, with a scope string in the `keyId` field. The worker's `finishWhenScopeDestroyed` depends on this defect, so the defect path has to stay, but logs and traces show a scope where a key id belongs.
- Fix: In `keysFor`, keep the caught error: map to `[scope, Either.left(error)]` or keep a `Map<KeyScope, KeyDestroyed>`. In `seal`, rethrow that original `KeyDestroyed`, which carries the real destroyed key id. Keep it a defect so `destroyed-scope.ts` matches it as before, and keep `open` and `withKeys` treating a destroyed scope as before.
- Crosses areas: yes (apps/server worker relies on the defect tag; unchanged)
- Risk: low ; Test: packages/crypto/tests/sealed-tables.test.ts
- Status: fixed 695fca27. seal rethrows the original KeyDestroyed (real key id), still a defect for finishWhenScopeDestroyed

### SEC-5: The envelope and lookup byte layout is hard-coded a second time in the SQL reseal code
- Severity: medium
- Files: packages/crypto/src/table-reseal.ts:23-30, packages/crypto/src/envelope.ts:5-8, packages/crypto/src/data-key-id.ts:6, packages/crypto/src/blind-index.ts:90-99, packages/crypto/src/memory-key-provider.ts:9
- Problem: `table-reseal.ts` defines `KEY_ID_LENGTH = 16`, `ENVELOPE_KEY_AT = 2` (version byte, then key id) and `LOOKUP_KEY_AT = 1` (lookup hash prefix) by hand. These copy `KEY_ID_BYTES` and the private header layout in `envelope.ts` and `blind-index.ts`. `MASTER_ID_BYTES = Buffer.alloc(16)` copies `KEY_ID_BYTES` as well. A layout change in one file would leave rotation silently matching no rows, so old keys would never reseal and never get destroyed.
- Fix: Export `ENVELOPE_KEY_ID_OFFSET = 1` from `envelope.ts` (use it in `envelopeKeyId` and `openEnvelope`) and `LOOKUP_KEY_ID_OFFSET = 0` from `blind-index.ts`. In `table-reseal.ts`, derive the SQL positions as `offset + 1` and the length from `KEY_ID_BYTES`. In `memory-key-provider.ts`, use `Buffer.alloc(KEY_ID_BYTES)`. The values are identical, so the format does not change.
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/cipher.test.ts, packages/deliverability/tests/key-rotation.integration.test.ts
- Status: fixed b47495b2. ENVELOPE_KEY_ID_OFFSET / LOOKUP_KEY_ID_OFFSET exported, reseal SQL and memory master id derived; golden-vector test proves values sealed by the previous build open and hash the same

### SEC-6: KeyRotation reseals through hand-written async loops inside Effect.promise
- Severity: medium
- Files: packages/crypto/src/key-rotation.ts:46-73, packages/crypto/src/table-reseal.ts:100-134
- Problem: `reseal` and `referenced` are `Effect.promise(async () => { for ... while ... await })`. A DB error, or an `OpenError` or `SealError` thrown by `openRow` or `sealRow`, becomes an anonymous defect with no span and no table name, though `step` declares only `KeyUnavailable`. The loops also cannot be interrupted between batches.
- Fix: Make `resealBatch` and `referencesKey` return `Effect`s (`Effect.tryPromise` around the drizzle calls). Rewrite `reseal` with `Effect.iterate` or `Effect.loop` over `tablesOf(scope)`, keeping the `limit - resealed` budget. Rewrite `referenced` with `Effect.findFirst` / `Effect.exists`. Add `Effect.annotateLogs({ table: spec.name })` and keep failures as defects so job retry behaviour does not change.
- Crosses areas: no
- Risk: medium ; Test: packages/deliverability/tests/key-rotation.integration.test.ts, apps/server/tests/key-lifecycle.integration.test.ts
- Status: fixed cfa2c3ef. resealBatch/referencesKey return Effects; reseal uses Effect.reduce + iterate, referenced uses Effect.exists, table log annotation, failures stay defects

### SEC-7: Every rotation step loads every retired key in the database to inspect one key
- Severity: medium
- Files: packages/crypto/src/key-rotation.ts:75-90, packages/crypto/src/keyring.ts:200-216, packages/crypto/src/data-key-store.ts:21
- Problem: `oldKeyOf` calls `keyring.retiredBy(now)`, which selects all retired, undestroyed rows across all scopes, and then `.find`s the ticket's key. Rotation jobs run up to 50 steps per run, so each step pays a full scan, and the cost grows with the number of tenants.
- Fix: Add `Keyring.retiredKey(id): Effect<Option<RetiredKey>>` built on the existing `DataKeyStore.byId`, returning `Some` when `retiredAt !== null && destroyedAt === null`. Use it in `oldKeyOf`. The `Retired`/`Gone` decision stays the same.
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/rotation-plan.test.ts, packages/deliverability/tests/key-rotation.integration.test.ts
- Status: fixed cfa2c3ef. Keyring.retiredKey(id) via DataKeyStore.byId; oldKeyOf keeps the retiredAt <= now check

### SEC-8: Slack OAuth effects run on a bare default runtime, outside the app's redacting logger and tracer
- Severity: medium
- Files: packages/auth/src/chat-providers.ts:20-21, packages/auth/src/chat-providers.ts:25-39, packages/auth/src/auth.ts:105-106, packages/auth/src/auth.ts:254
- Problem: `chat-providers.ts` defines its own `run = Effect.runPromise(effect.pipe(Effect.provide(FetchHttpClient.layer)))`. Token exchange, identify and guest-revoke effects therefore bypass `RedactedLoggerLive`, the app's tracer and log annotations, and `makeAuth` already holds the app runtime's `run`.
- Fix: Change `chatProviders(config)` to `chatProviders(config, run)`, where `run` comes from `makeAuth` and is `Runtime.runPromise(runtime)` composed with `Effect.provide(FetchHttpClient.layer)`. Thread it through `slackProvider` and `slackConnectProvider`. Update packages/auth/tests/chat-providers.test.ts and slack-connect-provider.test.ts to pass `Effect.runPromise`.
- Crosses areas: no
- Risk: low ; Test: packages/auth/tests/chat-providers.test.ts, packages/auth/tests/slack-connect-provider.test.ts
- Status: fixed ab478b43. chatProviders(config, run) runs Slack OAuth effects on the auth runtime

### SEC-9: AutumnBilling's `unconfigured` service duplicates `BillingOff`
- Severity: medium
- Files: packages/billing/src/services/autumn-billing.ts:104-111, packages/billing/src/ports/billing.ts:40-50
- Problem: `unconfigured` repeats `BillingOff`'s five methods; only the `BillingUnavailable` reason string differs. A sixth method added to `BillingShape` has to be added in both places.
- Fix: In `ports/billing.ts`, export `billingOff = (reason: string) => Billing.of({...})` and define `BillingOff = Layer.succeed(Billing, billingOff("Billing is off"))`. In `AutumnBillingLive`, return `billingOff("Autumn is not configured")`. Both reasons stay as they are now.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (unconfigured path)
- Status: fixed 13d60306. billingOff(reason) shared by BillingOff and Autumn's unconfigured path; characterisation test added

### SEC-10: auth.ts (352 lines) mixes provider config, hooks, raw session SQL and workspace branding
- Severity: medium
- Files: packages/auth/src/auth.ts:124-146, packages/auth/src/auth.ts:148-183, packages/auth/src/membership.ts:51-54
- Problem: `linkOrganization` writes a drizzle query on `schema.session` inline in the betterAuth wiring, and `brandWorkspace` holds branding orchestration. Both are separate responsibilities in a file past 200 lines. `makeResolveMember(db, makeEnsureMembership(db, () => auth.api))` is also wired twice (auth.ts and membership.ts).
- Fix: Move the session-token lookup into `ensure-membership.ts` as `sessionOrganizationId(db, token, userId)`. Move `brandWorkspace` into a `workspace-branding.ts` that takes `organizationBrand` and an adapter-update callback. Export one `makeMemberResolver(db, api)` from `ensure-membership.ts` and use it in both auth.ts and membership.ts.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (account link hook resolving the active organization)
- Status: fixed 6e2c54a0. member queries + sessionOrganizationId in member-queries.ts, branding in workspace-branding.ts, one makeMemberResolver for auth.ts and membership.ts

### SEC-11: `readRefreshToken` returns errors as values and drops their cause
- Severity: medium
- Files: packages/auth/src/connections.ts:72-104
- Problem: `readRefreshToken` returns either a `Redacted` or an error instance, and `fromStoredRefreshToken` tells them apart with `Redacted.isRedacted`. Its `catch: () => new TokenUnavailable({ reason: "refresh token unreadable" })` discards the cause, so a DB outage and a `symmetricDecrypt` failure (wrong `BETTER_AUTH_SECRET`) look the same and nothing is logged.
- Fix: Rewrite as `Effect.gen`: `Effect.tryPromise` for `$context` and `findAccountByProviderId`, then `yield* new ConnectionNotFound()` or `new TokenUnavailable({ reason: "no refresh token" })` as typed failures, and a separate `Effect.tryPromise` around `symmetricDecrypt` whose catch logs the error tag (never the value) and fails with the same "refresh token unreadable" reason. The reason strings do not change.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 4b992862. stored refresh token read is Effect.gen with typed failures; each failing step logs its error name; reasons unchanged; unit tests added

### SEC-12: desktop-link parses its stored ticket and the internal link response without a guard or schema
- Severity: medium
- Files: packages/auth/src/desktop-link.ts:65-71, packages/auth/src/desktop-link.ts:172-175
- Problem: `readTicket` calls `JSON.parse(value)` with no guard, so a malformed verification value raises a 500 instead of the "link has expired" `NOT_FOUND`. The `/oauth2/link` response is cast with `as { url?: string; message?: string }` without being decoded.
- Fix: Wrap the parse with `LinkTicket.safeParse` on a safe JSON parse, or use `Schema.decodeUnknownOption(Schema.parseJson(...))` as `consentErrorUrl` in auth.ts does, returning `null` when parsing fails. Decode `started` with a small `z.object({ url: z.string().optional(), message: z.string().optional() }).safeParse`. The behaviour on valid input does not change.
- Crosses areas: no
- Risk: low ; Test: packages/auth/tests/desktop-link.test.ts
- Status: fixed 03cb13ce. stored ticket decoded via Schema.parseJson option, link reply via zod safeParse; malformed ticket test returns 404

### SEC-13: Banned `//` comments and a comment block over three lines
- Severity: low
- Files: packages/billing/src/services/autumn-billing.ts:85, packages/auth/src/brand-profile.ts:78-80, packages/auth/src/brand-profile.ts:128, packages/auth/src/device-session.ts:20-25
- Problem: Four `//` line comments, and a five-line `/** */` JSDoc that breaks the three-line limit.
- Fix: Convert each to a single `/* */` of at most three lines that keeps only the "why" (the Autumn unlimited-balance quirk; why monochrome glyphs are inverted; why multi-session needs the current session added). Drop the "what" in brand-profile.ts:128, since `brandableDomain` already states it.
- Crosses areas: no
- Risk: low ; Test: n/a (check:comments)
- Status: fixed 13d60306. line comments and the 5-line JSDoc replaced with short /* */ why-comments

### SEC-14: blind-index calls `liveKey` an extra time for its side effect alone
- Severity: low
- Files: packages/crypto/src/blind-index.ts:49, packages/crypto/src/blind-index.ts:83
- Problem: `indexTerms` and `queryHashes` call `liveKey(material, material.search, ...)` and discard the result, but the very next statement always reaches `hashTerm`, which already calls `liveKey` before any cache lookup. The eviction check therefore runs twice.
- Fix: Delete the two standalone `liveKey(...)` statements. `hashTerm` still raises `SealError`/`OpenError` for evicted material first, and the hashes are unchanged.
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/blind-index.test.ts
- Status: fixed b47495b2. duplicate liveKey calls removed; golden vectors show hashes unchanged

### SEC-15: The `Keep` branch of planMembership cannot be reached from production code
- Severity: low
- Files: packages/auth/src/membership-plan.ts:3-30, packages/auth/src/ensure-membership.ts:150-161
- Problem: The only caller, `settleMembership`, always passes `existingOrganizationId: undefined`, because it has already returned when an existing member was found. The `Keep` variant and `case "Keep"` are dead code.
- Fix: Remove `existingOrganizationId` from `MembershipFacts`, the `Keep` variant and its case in `settleMembership`. Update packages/auth/tests/membership-plan.test.ts.
- Crosses areas: no
- Risk: low ; Test: packages/auth/tests/membership-plan.test.ts
- Status: fixed 3cb892a2. Keep plan, existingOrganizationId and its case removed; tests updated

### SEC-16: config.ts imports Redacted twice under two names
- Severity: low
- Files: packages/auth/src/config.ts:1-8
- Problem: The file imports `Redacted as EffectRedacted` from "effect" and `type { Redacted }` from "effect/Redacted" to tell the value and the type apart.
- Fix: Use the single `import { Redacted } from "effect"` and write `Redacted.Redacted<string>` for the types, as kms-key-provider.ts does.
- Crosses areas: no
- Risk: low ; Test: packages/auth/tests/config.test.ts
- Status: fixed 4c8273a3. single Redacted import, Redacted.Redacted<string> types

### SEC-17: packages/keys keeps services in `repositories/`, and organization-keys.ts is named after the wrong thing
- Severity: low
- Files: packages/keys/src/repositories/organization-keys.ts:9, packages/keys/src/repositories/key-lifecycle-live.ts:22, packages/keys/package.json:6-12
- Problem: `organization-keys.ts` exports `OrganizationDeletionLive`. That module and `key-lifecycle-live.ts` are service layers, not repositories.
- Fix: Move them to `src/services/organization-deletion-live.ts` and `src/services/key-lifecycle-live.ts`, and update the package.json `exports` targets. Keep the export keys (`./organization-keys`, `./key-lifecycle-live`) or rename them along with their importers.
- Crosses areas: yes (apps/server imports these subpaths)
- Risk: low ; Test: typecheck
- Status: fixed 1661b014. organization-keys.ts renamed organization-deletion-live.ts (export key kept); move to services/ rejected: the crypto import-boundary test only allows @avazal/crypto imports in src/repositories/

### SEC-18: keyring.ts (228 lines) combines seal accounting with key lookup and destruction
- Severity: low
- Files: packages/crypto/src/keyring.ts:49-118
- Problem: Seal counters, flush-and-rotate-on-threshold and the sweep fiber sit in the same file as the scope and key-id lookups and destruction, and the file is over the 200-line limit.
- Fix: Extract `makeSealAccounting(store, rotate)` (the `counters` map, `counterOf`, `flush`, `flushAll`) into `seal-accounting.ts`, following the pattern of `scope-cache.ts` and `scope-loader.ts`. Apply this together with SEC-1.
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/keyring.test.ts
- Status: fixed 6921b778. seal counters, flush and flushAll extracted to seal-accounting.ts

### SEC-19: KMS calls retry on errors that cannot succeed
- Severity: low
- Files: packages/crypto/src/kms-key-provider.ts:17-20, packages/crypto/src/kms-key-provider.ts:61-65
- Problem: `send` retries every rejection three times with backoff, including `AccessDeniedException`, `InvalidCiphertextException`, `IncorrectKeyException` and `NotFoundException`. That makes four KMS calls and adds latency before `KeyUnavailable` surfaces, on paths such as `Cipher.open` and the healthz probe.
- Fix: Use `Effect.retry({ schedule: RETRY, while: (error) => isTransient(error.cause) })`, where `isTransient` checks the SDK error `name` against throttling, `KMSInternalException`, `DependencyTimeoutException` and network errors (`$retryable`).
- Crosses areas: no
- Risk: low ; Test: packages/crypto/tests/kms.integration.test.ts
- Status: fixed 21b6b534. KMS send retries only while the SDK error name is not a permanent one (access denied, invalid ciphertext, wrong/missing/disabled key, invalid state); unit test added


## JOB: packages/jobs, email, deliverability

### JOB-1: Deferred jobs ignore the requested delay on every third deferral (FIFO main queue)
- Severity: high
- Files: packages/jobs/src/job-queue.ts:198-212, packages/jobs/src/job-queue.ts:133-151, infra/server.sh:440, packages/keys/src/repositories/key-lifecycle-live.ts:52-55, apps/server/src/worker/worker-live.ts:159-166
- Problem: When `receiveCount >= 3`, `defer` re-sends the body and deletes the original, and drops `after`. The production MAIL queue is FIFO (`mail-sync.fifo`), where `send` never sets a delay, so the copy is visible at once. Every third `Outcome.Defer` therefore runs straight away: `RateLimited` retries hit Google again inside `retryAfter`, and key rotation waiting on KMS (`RETRY_UNAVAILABLE` = 1 min) retries immediately. The integration test only checks the first deferral's timing.
- Fix: Keep the payload body unchanged and put the deadline in an SQS message attribute. On re-send, set `MessageAttributes: { deferUntil: <epoch ms from Clock + after> }`. Add `MessageAttributeNames: ["deferUntil"]` to `ReceiveMessageCommand`. In `settle`, if `deferUntil` is still in the future, call `defer(message, receiveCount, remaining)` without calling `handle`, and carry the attribute on any further re-send. For standard queues, also pass `delaySeconds: Duration.toSeconds(after)` to the re-send. Messages already queued have no attribute, so they decode and run as they do now.
- Crosses areas: no
- Risk: medium ; Test: packages/jobs/tests/job-queue.integration.test.ts ("re-sends a message deferred repeatedly") needs a timing assertion on the 3rd and 4th attempts
- Status: fixed ebd9662c. re-sent deferrals carry a deferUntil SQS attribute; consumer holds not-yet-due messages; old messages run as before

### JOB-2: Web Risk counts any non-2xx response as "safe" and caches it for 5 minutes
- Severity: high
- Files: packages/deliverability/src/services/google-web-risk.ts:51-72, packages/deliverability/src/services/google-web-risk.ts:74-91
- Problem: `http.execute` does not filter by status. A 403/429/5xx body like `{"error":{...}}` decodes as `SearchResponse` with no `threat`, because excess keys are ignored. The URL is then cached as safe for `SAFE_FOR` and no warning is logged. A bad key or exhausted quota quietly turns off the `unsafe_link` block.
- Fix: Pipe the response through `HttpClientResponse.filterStatusOk` (or `HttpClient.filterStatusOk(http)` when building the client) before `schemaBodyJson`. The error then reaches the existing `catchAll`, which logs and returns `false` without caching.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (google-web-risk.test.ts only covers the no-key path: add a keyed test with a 429 response and assert a warning is logged and a second lookup calls the API again)
- Status: fixed 53945865. non-2xx Web Risk responses fail the lookup (logged, not cached as safe)

### JOB-3: Email failure logs put the recipient address and the raw provider error in the log message, past the redacting logger
- Severity: high
- Files: packages/email/src/email.ts:96-106
- Problem: `Effect.logError(\`Failed to send ${kind} email\`, { cause, email: message.to })` and `Effect.logWarning(..., { kind, email })` pass the address as a message argument, not as an annotation. `RedactedLoggerLive` (packages/crypto/src/log-redaction.ts) only redacts annotation keys such as `email`/`to`, so the recipient address and the full Resend error object are written in plain text.
- Fix: Log a fixed message and put the details in annotations: `Effect.logError("email send failed").pipe(Effect.annotateLogs({ kind, email: message.to, failure: summarizeCause(Cause.fail(cause)) }))`, and do the same for the warning. `email` is then redacted and the cause is reduced to its tag.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (capture logger, assert the address does not appear, as in packages/jobs/tests/job-failure-log.test.ts)
- Status: fixed 876c1f42. email failure logs use a fixed message and annotations

### JOB-4: Web Risk HTTP call has no timeout and sits on the send path
- Severity: high
- Files: packages/deliverability/src/services/google-web-risk.ts:51-72, packages/deliverability/src/services/send-verdicts.ts:144-164, packages/deliverability/src/services/send-guard.ts:9-15
- Problem: `SendVerdicts.review` waits for `webRisk.unsafe(...)` inside `Effect.all`, and `SendGuardLive` runs it before AI sends and replies (packages/ai/src/services/send-reply.ts, compose.ts). `FetchHttpClient` has no default timeout, so one stalled connection to Google holds up the send with no limit. The DNS resolver next to it has an explicit `DNS_RESOLVER_TIMEOUT_MS`.
- Fix: Add `Effect.timeout(WEB_RISK_TIMEOUT)` (for example 3 seconds, from `WebRiskConfig` with a default) inside `search`. The timeout then falls into the existing `catchAll` and the link stays unflagged, as on any other failure.
- Crosses areas: yes (ai: the send-reply/compose callers)
- Risk: low ; Test: needs characterisation test (fake Fetch that never resolves; assert `unsafe` returns `[]` within the timeout under TestClock)
- Status: fixed 53945865. Web Risk lookup times out after WEB_RISK_TIMEOUT (default 3s)

### JOB-5: Sending-health "changed" detection reads the previous state outside the write transaction
- Severity: medium
- Files: packages/deliverability/src/services/sending-health.ts:294-325, packages/deliverability/src/repositories/sending-domains.ts:128-169
- Problem: `check` reads `previous` with `domains.get` and compares states in the service, then `save` upserts in a separate transaction. A user `domain` check and the `checkAll` cron on the same domain can both see the same `previous`. That appends duplicate `sending_health.changed` events, or misses one, so the last event disagrees with the stored state.
- Fix: Move the comparison into `SendingDomains.save`. Inside the transaction, `select checks ... for update` the existing row. Compute `changed` with `summarise(previous).state !== summarise(checks).state`, and append events only then. Have `save` return `{ domain, changed }` so the service logs. Always pass `accounts` (cheap, already loaded by `mailboxesOn`).
- Crosses areas: no
- Risk: medium ; Test: packages/deliverability/tests/sending-health.integration.test.ts (add a concurrent double-check case asserting one event)
- Status: fixed 987132fd. save locks the row and decides changed + events in one transaction; concurrent-check test asserts one event

### JOB-6: Web Risk cache grows without bound and copies the whole map on every lookup
- Severity: medium
- Files: packages/deliverability/src/services/google-web-risk.ts:32-36, packages/deliverability/src/services/google-web-risk.ts:42, packages/deliverability/src/services/google-web-risk.ts:74-83
- Problem: `Ref<Map<string, Cached>>` never evicts expired entries, so every distinct link in every draft stays in memory for the life of the process. `Ref.update(cache, current => new Map(current).set(...))` also copies the whole map on each miss, so cost grows quadratically with process lifetime. Two concurrent lookups of the same URL both call the API.
- Fix: Replace it with `Cache.makeWith({ capacity: N, lookup: search, timeToLive: Exit.match({ onSuccess: (c) => c.expiresAt - now, onFailure: () => 0 }) })`. Use `Cache.get(url)` in `lookup`. The `Cached` interface and the manual expiry check go away.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (same URL twice → one request; after TTL → second request)
- Status: fixed 53945865. bounded Cache with TTL replaces the Ref<Map>

### JOB-7: Web Risk failure log can contain the user's draft links
- Severity: medium
- Files: packages/deliverability/src/services/google-web-risk.ts:85-90
- Problem: `annotateLogs({ reason: String(error) })`. For an `HttpClientError`, `message` includes `methodAndUrl`, and the URL carries `uri=<draft link>` in its query. User draft content therefore reaches the logs, under a `reason` key that the redactor does not cover.
- Fix: Log `failure: summarizeCause(Cause.fail(error))` (the error tag only), the same pattern as packages/jobs/src/job-queue.ts:233-239. If the endpoint is wanted, use `redactUrl` from `@avazal/crypto/log-redaction`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (log capture, assert the link is absent)
- Status: fixed 53945865. failure log names the error tag only

### JOB-8: Email service has an `unknown` error channel
- Severity: medium
- Files: packages/email/src/email.ts:17-24, packages/email/src/email.ts:85-101
- Problem: `sendMagicLink`/`sendInvitation` return `Effect<void, unknown>`. The failure can be a thrown SDK error, a Resend `{ error }` object or a `TimeoutException`, and callers cannot handle these by tag. This breaks the "Data/Schema.TaggedError, never ad hoc errors" rule.
- Fix: Add `class EmailSendFailed extends Schema.TaggedError<EmailSendFailed>()("EmailSendFailed", { kind: Schema.String, reason: Schema.String })`. Map the `tryPromise` catch, the Resend `error` and the timeout to it (`reason` = error name/code only). Narrow `EmailShape` to `Effect<void, EmailSendFailed>`. Callers in packages/auth/src/auth.ts only `run(...)` them, so their behaviour does not change.
- Crosses areas: yes (auth: type only)
- Risk: low ; Test: needs characterisation test
- Status: fixed 876c1f42. EmailSendFailed tagged error

### JOB-9: `check-domain` script copies the DNS gather loop from SendingHealth
- Severity: medium
- Files: packages/deliverability/scripts/check-domain.ts:8-25, packages/deliverability/src/services/sending-health.ts:40-41, packages/deliverability/src/services/sending-health.ts:255-278
- Problem: The script copies the `MAX_LOOKUP_ROUNDS = 12` / `pendingLookups` / `Effect.either(resolve)` round loop. The copy is already drifting: it runs sequentially, with no concurrency limit and no span. A change to lookup rounds now has to be made in two places.
- Fix: Move `gather` into its own module (for example `src/services/dns-answers.ts`, `gatherAnswers(domain): Effect<DnsAnswers, never, DnsResolver>`). Use it from `SendingHealthLive` and from the script.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/dns-checks.test.ts, sending-health.integration.test.ts
- Status: fixed 987132fd. gather loop moved to services/dns-answers.ts, used by SendingHealth and check-domain script

### JOB-10: Ramp history is computed for every mailbox even when warm-up is off, with one query per outbox entry
- Severity: medium
- Files: packages/deliverability/src/services/sending-health.ts:195-238, packages/deliverability/src/services/sending-health.ts:147, packages/deliverability/src/services/ramp-histories.ts:52-86
- Problem: `pacingOf` always calls `ramps.history` for every mailbox. `toHealth` then throws the result away unless `sending.warmUp` is set. `history` also runs `Effect.filter(entries, isNewContact)`, which is one `knownAddresses` query per outbox entry in the 8-day window. Every overview or domain view therefore pays N mailboxes × M sends in DB round trips for data that is never used.
- Fix: In `pacingOf`, skip the `ramps.history`/`rampProgress` loop when `!sending.warmUp` and return `ramps: []` (the output is unchanged). Run the `Effect.filter` in `RampHistories.history` with `{ concurrency: N }` or batch the lookups.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/sending-health.integration.test.ts
- Status: fixed 987132fd. ramp history skipped unless warm-up is on; new-contact lookups run 4 at a time

### JOB-11: `JOB_TIMEOUT_SECONDS` is read outside the queue config and invalid values are silently swallowed
- Severity: medium
- Files: packages/jobs/src/job-queue.ts:99-102, packages/jobs/src/job-queue-config.ts:1-34
- Problem: `makeJobQueue` reads `Config.integer("JOB_TIMEOUT_SECONDS")` itself, and `Effect.orElseSucceed` turns a malformed value (for example `"10m"`) into the 600 s default with no log. The shape also hides a config dependency that every other knob gets through `JobQueueConfigShape`.
- Fix: Add `jobTimeoutSeconds` (optional, default 600) to `JobQueueConfigShape` and to `jobQueueConfig`, keeping the same `JOB_TIMEOUT_SECONDS` env name. Remove the `Config` read and the `orElseSucceed` from `makeJobQueue`, and use `config.jobTimeoutSeconds ?? DEFAULT_JOB_TIMEOUT_SECONDS`. A malformed value then fails at layer build, the same as the other queue knobs.
- Crosses areas: no
- Risk: low ; Test: packages/jobs/tests/job-failure-log.test.ts (constructs the shape literally)
- Status: fixed 061079f0. JOB_TIMEOUT_SECONDS read via jobQueueConfig

### JOB-12: `Envelope.delaySeconds` is silently dropped on FIFO queues
- Severity: medium
- Files: packages/jobs/src/job-queue.ts:37-42, packages/jobs/src/job-queue.ts:145-147, packages/chat-sync/src/services/chat-jobs.ts:47-57
- Problem: `send` only applies `DelaySeconds` when the queue is not FIFO. `ChatJobs.enqueue(job, delay)` sends to the main `JobQueue`, which is FIFO in production, so any delay passed there is ignored with no error or log. Nothing passes a delay today, so this is a trap waiting for the first caller.
- Fix: Use the same `deferUntil` message attribute from JOB-1 when `fifo && delaySeconds > 0`, so the delay is honoured on both queue kinds. If JOB-1 is not taken, at least `Effect.logWarning("delay ignored on FIFO queue")`.
- Crosses areas: yes (chat-sync)
- Risk: low ; Test: packages/jobs/tests/standard-queue.integration.test.ts (add a FIFO delay case)
- Status: fixed ebd9662c. FIFO delayed sends use the deferUntil attribute

### JOB-13: Recipient-domain DNS failures are silently treated as reachable
- Severity: low
- Files: packages/deliverability/src/services/send-verdicts.ts:115-122
- Problem: `receives` ends with `Effect.orElseSucceed(() => true)`. Failing open is right here, but no log is written, so a broken resolver quietly disables the `recipient_domain_unreachable` block.
- Fix: Replace it with `Effect.catchAll((error) => Effect.logDebug("recipient domain lookup failed").pipe(Effect.annotateLogs({ domain, reason: error.reason }), Effect.as(true)))`.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/verdict.test.ts (domain logic only); needs characterisation test for the service
- Status: fixed 8335ab54. recipient-domain lookup failure logged at debug, still fails open

### JOB-14: Postmaster stats pagination is an unbounded hand-written loop
- Severity: low
- Files: packages/deliverability/src/services/google-postmaster.ts:300-314
- Problem: A mutable `do { … } while (pageToken !== undefined)` keeps paging for as long as the API keeps returning a token. A token that repeats would loop forever inside the `pullAll` cron.
- Fix: Use `Stream.paginateChunkEffect(undefined, (token) => statsPage(...).pipe(Effect.map((p) => [Chunk.fromIterable(p.stats), Option.fromNullable(p.next)])))` with `Stream.take`/a page cap (for example 20), then `Stream.runCollect`.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/postmaster.test.ts (domain only); apps/server/tests/postmaster.integration.test.ts
- Status: fixed 8335ab54. Postmaster stats paging via Stream.paginateEffect capped at 50 pages

### JOB-15: `postmasterMailbox` selection lives in the SendingHealth service and is imported by the Postmaster service
- Severity: low
- Files: packages/deliverability/src/services/sending-health.ts:87-101, packages/deliverability/src/services/postmaster.ts:28
- Problem: A pure selection rule is exported from a 454-line service module. `PostmasterLive` imports it from there, which ties one service module to another for domain logic.
- Fix: Move `postmasterMailbox` (and `postmasterView`/`toHealth`) into `src/domain/` (for example `domain/postmaster-mailbox.ts`, `domain/domain-health.ts`) and import it from there in both services.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/sending-health.integration.test.ts
- Status: fixed 987132fd. postmasterMailbox/postmasterView/toHealth moved to domain/domain-health.ts

### JOB-16: Files over 200 lines that mix responsibilities
- Severity: low
- Files: packages/deliverability/src/services/sending-health.ts:1-454, packages/deliverability/src/domain/spf.ts:1-408, packages/jobs/src/job-queue.ts:1-332, packages/deliverability/src/services/google-postmaster.ts:1-331, packages/deliverability/src/domain/postmaster.ts:1-299, packages/deliverability/src/domain/verdict.ts:1-290
- Problem: `sending-health.ts` mixes view shaping, DNS gathering, history/pacing reads and orchestration. `spf.ts` mixes the RFC 7208 walk with `HealthItem` copy. `job-queue.ts` mixes SQS transport calls, heartbeat/settle policy and layers. `google-postmaster.ts` mixes response schemas with the client.
- Fix: Split along these seams: `spf-evaluation.ts` / `spf-item.ts`; `google-postmaster-schema.ts` for the response schemas; `job-queue.ts` → `sqs-ops.ts` (send/remove/changeVisibility/receive) + `job-queue.ts` (consume/settle) + layers; `sending-health.ts` → domain view (JOB-15) + `dns-answers.ts` (JOB-9). Moves only, no logic changes.
- Crosses areas: no
- Risk: low ; Test: existing tests in packages/deliverability/tests and packages/jobs/tests
- Status: fixed 8335ab54 (partial). split spf-item.ts, dns-answers.ts, domain-health.ts, jobs sqs-messages.ts (ebd9662c); google-postmaster schema split deferred (GOOG-5 is editing that file); postmaster.ts/verdict.ts and job-queue consume/transport split left: further moves need new package exports and cross-area import changes

### JOB-17: `TestDnsResolver` test double lives in the production port module
- Severity: low
- Files: packages/deliverability/src/ports/dns-resolver.ts:16-38
- Problem: The port file exports `ANY_HOST`, `DnsRecords` and `TestDnsResolver`, which are used only by tests and apps/server/tests/worker-harness.ts, so test fixtures ship in the production entry point.
- Fix: Move them to `src/ports/test-dns-resolver.ts`, add a `./test-dns-resolver` export, and update the two importers. This follows packages/jobs/src/test-job-queue.ts.
- Crosses areas: yes (apps/server tests import)
- Risk: low ; Test: packages/deliverability/tests/sending-health.integration.test.ts
- Status: fixed 987132fd. TestDnsResolver/ANY_HOST/DnsRecords moved to ports/test-dns-resolver.ts (./test-dns-resolver export)

### JOB-18: `isoDate` is exported but only used in its own file
- Severity: low
- Files: packages/deliverability/src/domain/postmaster.ts:83
- Problem: `export const isoDate` has no importer outside postmaster.ts (the other `isoDate`s in the repo are local copies), so the export is dead.
- Fix: Remove the `export`.
- Crosses areas: no
- Risk: low ; Test: packages/deliverability/tests/postmaster.test.ts
- Status: fixed 8335ab54. isoDate no longer exported

### JOB-19: Queue restart test sleeps with a hand-written `setTimeout` promise
- Severity: low
- Files: packages/jobs/tests/queue-restart.integration.test.ts:17-18
- Problem: `wait = (millis) => Effect.promise(() => new Promise((r) => setTimeout(r, millis)))` duplicates `Effect.sleep`.
- Fix: Replace the call sites with `Effect.sleep(Duration.millis(n))`. The test runs under `it.live`, so real time still passes.
- Crosses areas: no
- Risk: low ; Test: the test itself
- Status: fixed ebd9662c. queue tests use Effect.sleep

### JOB-20: Email HTML templates and escaping have no tests
- Severity: low
- Files: packages/email/src/email.ts:39-74, packages/email/package.json:13
- Problem: `invitationMessage` puts the user-controlled `organizationName`/`inviterName` into HTML through `escapeHtml`, but the package has no test files (`bun test --pass-with-no-tests` finds none). A regression in escaping would ship unnoticed.
- Fix: Export nothing new. Add `tests/email.test.ts` that runs `EmailLive` with a fake `EmailConfig` (`apiKey: none`), or through a stubbed `Resend`, and assert that `<script>`/`"` in org and inviter names come out escaped in `html`.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test
- Status: fixed 876c1f42. email escaping and failure-log tests

### JOB-21: `Redacted` imported twice under two names in email config
- Severity: low
- Files: packages/email/src/config.ts:1-8
- Problem: `import type { Redacted }` and `Redacted as EffectRedacted` import the same module twice, under two names in one file.
- Fix: Use a single `import { Config, Context, Layer, Option, Redacted } from "effect"`, and use `Redacted.Redacted<string>` / `Redacted.value`.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 876c1f42. single Redacted import


## AIR: packages/ai repositories, domain

### AIR-1: Draft writers take row locks in opposite orders, so concurrent writes can deadlock
- Severity: high
- Files: packages/ai/src/repositories/draft-rows.ts:220, packages/ai/src/repositories/draft-rows.ts:233, packages/ai/src/repositories/draft-rows.ts:237, packages/ai/src/repositories/draft-proposals.ts:77, packages/ai/src/repositories/draft-proposals.ts:90, packages/ai/src/repositories/draft-outbox.ts:130, packages/ai/src/repositories/draft-rows.ts:139, packages/ai/src/repositories/draft-status-writes.ts:35, packages/mail/src/repositories/events.ts:50
- Problem: `writeGenerated`, `writeStatus` and `completeDraftSend` lock the `mail_accounts` row (`lockAccount`) before they touch `mail_drafts`. `writeAcceptance`, `markTaken` and `releaseDraftOutbox` update `mail_drafts` first and only take the account row inside `appendEvents` (`UPDATE mail_accounts SET event_seq`). When two of these run on the same draft at the same time, Postgres can detect a deadlock and abort one transaction, and `Effect.promise` turns that abort into a defect. `writeAcceptance` also has no row guard: it appends `draft.changed` even when its UPDATE matched no rows.
- Fix: Call `await lockAccount(tx, accountId)` as the first statement in the `writeAcceptance`, `markTaken` and `releaseDraftOutbox` transactions. `releaseDraftOutbox` does not have the account id up front, so add `accountId` to `DraftOutboxRef` (callers already have it) or select it before the update. In `writeAcceptance`, add `.returning({ id })` and call `appendDraftEvent` only when a row was updated, the same way `markTaken` and `writeStatus` already do.
- Crosses areas: no
- Risk: low ; Test: needs characterisation test (concurrent writeGenerated + releaseOutbox on one draft); existing tests/draft-reply.integration.test.ts and tests/scheduling-draft.integration.test.ts cover single-writer behaviour
- Status: fixed 8c4f9a79. writeAcceptance/markTaken/releaseOutbox take lockAccount first; writeAcceptance appends only when a row changed; concurrency integration test added

### AIR-2: Every inbox load runs N+1 spam lookups with unbounded concurrency, which can drain the DB pool
- Severity: high
- Files: packages/ai/src/repositories/spam-candidates.ts:136, packages/ai/src/repositories/spam-candidates.ts:158, packages/ai/src/repositories/ai-store.ts:229, packages/ai/src/services/inbox.ts:100, packages/db/src/client.ts:18
- Problem: `Inbox.page` calls `rescueThreads` on every request, whatever folder is open, because it needs `rescue.length`. `spamCandidates` runs `Effect.forEach(..., { concurrency: "unbounded" })` over every spam thread from the last 30 days. Each one issues a `heardFrom` query and often a `wroteTo` query. With hundreds of spam threads, a single page load queues hundreds of queries on the default 10-connection `pg` Pool and starves all other requests.
- Fix: Replace `"unbounded"` with a small fixed bound, for example a `SPAM_LOOKUP_CONCURRENCY = 4` constant. This keeps behaviour identical. A follow-up could fold `heardFrom` into a single set-based query.
- Crosses areas: no
- Risk: low ; Test: tests/spam.integration.test.ts
- Status: fixed 943e2760. spam sender lookups bounded to SPAM_LOOKUP_CONCURRENCY = 4

### AIR-3: Keyring and KMS sealing runs inside DB transactions while the account row lock is held
- Severity: medium
- Files: packages/ai/src/repositories/draft-status-writes.ts:34, packages/ai/src/repositories/draft-status-writes.ts:36, packages/ai/src/repositories/draft-proposals.ts:77, packages/ai/src/repositories/draft-rows.ts:220, packages/ai/src/repositories/run-effect.ts:3
- Problem: `writeStatus` takes `lockAccount` and then `await run(sealed.seal(...))`, so a keyring load (and possibly a KMS call) happens while the account row is locked FOR UPDATE. That blocks sync and every other event writer for the account. `markTaken` and `writeAcceptance` also seal inside the transaction. In all three, the seal input comes only from the arguments, not from rows read in the transaction. `saveDraftEdit`, `attachDraftOutbox` and `updateLabel` already seal before opening the transaction.
- Fix: In these three functions, convert to `Effect.gen`. Run `const [cells] = yield* sealed.seal(...)` first, then `Effect.promise(() => db.transaction(...))` with only the SQL inside. Drop the `run` parameter where it is no longer needed, and update the `DraftStoreLive` call sites. `writeGenerated` and `completeDraftSend` depend on rows read in the transaction and stay as they are.
- Crosses areas: no
- Risk: low ; Test: tests/draft-reply.integration.test.ts, tests/scheduling-draft.integration.test.ts
- Status: fixed 8c4f9a79. writeStatus/markTaken/writeAcceptance seal before opening the transaction

### AIR-4: Classification rows read from jsonb/text columns are cast with `as`, not decoded
- Severity: medium
- Files: packages/ai/src/domain/supersedes.ts:10, packages/ai/src/domain/supersedes.ts:38, packages/ai/src/repositories/classification-writes.ts:29, packages/ai/src/repositories/classification-writes.ts:34, packages/ai/src/repositories/classification-writes.ts:47, packages/ai/src/repositories/classification-writes.ts:52, packages/ai/src/repositories/label-assignments.ts:27, packages/ai/src/repositories/label-assignments.ts:71, packages/ai/src/repositories/draft-context.ts:76, packages/ai/src/repositories/ai-store.ts:154
- Problem: `mail_classifications.labels` is untyped `jsonb`, and `source` and `tab` are `text`. The repository casts them (`row as StoredClassification`, `stored.labels as LabelProbability[]`, `existing as LabelProbability[]`). `StoredClassification.labels` is typed `unknown` and cast again in the domain. Separately, `draft-context.latestTab` casts the tab to `StoredTab`, while `ai-store` decodes the same column with `decodeTab`. The "existing classification" select is also written twice, in `existingClassification` and inside `writeClassification`.
- Fix: Define `StoredClassification` as a `Schema.Struct` with `labels: Schema.Array(LabelProbability)`, `source: ClassificationSource` and `tab: StoredTab`, and derive the type from it. Add one `storedClassification(db: Db | Tx, messageId)` that selects `storedColumns` and decodes. Use it in `existingClassification`, `writeClassification` and `writeLabels`. Remove the casts in `supersedes.ts` and `label-assignments.ts`. In `draft-context.latestTab`, use `Schema.decodeUnknownSync(StoredTab)`. In `ai-store.toThreadFacts`, decode `label_ids` with `Schema.Array(SmartLabelId)`.
- Crosses areas: no
- Risk: low (stored data is already written through these schemas) ; Test: tests/classify.integration.test.ts, tests/smart-labels.integration.test.ts
- Status: fixed ae794c29. StoredClassification schema + storedClassification decoder; label probabilities, latest tab and label ids decoded

### AIR-5: Business rules for spam rescue live in the AiStore repository
- Severity: medium
- Files: packages/ai/src/repositories/ai-store.ts:229, packages/ai/src/repositories/ai-store.ts:231, packages/ai/src/repositories/ai-store.ts:239
- Problem: `AiStore.rescueThreads` works out the rescue window (`RESCUE_WINDOW_DAYS * 86_400_000`) and applies the `rescueCandidate` policy itself. That puts domain decisions in the persistence layer, while every other store method only reads and maps rows.
- Fix: Expose `spamCandidates(viewer, since)` and `threadsIn(viewer, ids, sortSince)` on `AiStore`. Move the window calculation (using `Duration.days(RESCUE_WINDOW_DAYS)`) and the `rescueCandidate` filter into `Inbox.page` in `services/inbox.ts`, or into a small `domain/spam-rescue` helper.
- Crosses areas: yes (packages/ai/src/services/inbox.ts)
- Risk: low ; Test: tests/spam.integration.test.ts
- Status: fixed 943e2760. AiStore exposes spamCandidates/threadsIn; window + rescueCandidate filter in domain/spam-rescue, called from Inbox.page

### AIR-6: Four stores in this package re-implement the traced `Effect.promise` helper that chat already has
- Severity: medium
- Files: packages/ai/src/repositories/ai-store.ts:164, packages/ai/src/repositories/draft-store.ts:91, packages/ai/src/repositories/compose-store.ts:71, packages/ai/src/repositories/label-store.ts:93, packages/chat/src/repositories/traced-query.ts:3, packages/mail/src/repositories/outbox.ts:182, packages/deliverability/src/repositories/sending-domains.ts:65
- Problem: Each store defines `const query = <A>(name, run) => Effect.promise(run).pipe(Effect.withSpan(\`Store.${name}\`))`. This is the same as `tracedQuery` in `packages/chat`, and the same helper is copied again in mail and deliverability.
- Fix: Move `tracedQuery` into `@avazal/db` (for example `packages/db/src/traced-query.ts`, with a package export). Replace each local `query` with `const query = tracedQuery("AiStore")` and the matching name in the other stores. Span names stay the same.
- Crosses areas: yes (packages/db, packages/chat, packages/mail, packages/deliverability)
- Risk: low ; Test: existing store integration tests
- Status: fixed 6e1c9f68. chat copy: realtime, chat-directory, chat-reads, chat-object-kind and chat-sync sync-store use @avazal/db/traced-query; packages/chat traced-query.ts and its export deleted

### AIR-7: Gmail label predicates are hand-written SQL while `@avazal/mail/provider-labels` has helpers for them
- Severity: medium
- Files: packages/ai/src/repositories/owner-replies.ts:50, packages/ai/src/repositories/spam-candidates.ts:50, packages/ai/src/repositories/spam-candidates.ts:66, packages/ai/src/repositories/spam-candidates.ts:106, packages/ai/src/repositories/sender-overrides.ts:129, packages/mail/src/repositories/provider-labels.ts:3
- Problem: ``sql`'SENT' = ANY(${mailMessage.providerLabels})` `` is written by hand in two places, even though `isSent` exists and is already imported elsewhere in this folder (`thread-facts.ts`). The `'SPAM'` and `'INBOX'` checks are also inline literals with no shared helper.
- Fix: Use `isSent(mailMessage.providerLabels)` in `owner-replies.ts:50` and `spam-candidates.ts:106`. Add `inSpam` and `inInbox` helpers to `packages/mail/src/repositories/provider-labels.ts` that return the same SQL text, and use them in `spam-candidates.ts:50` and `:66`, `sender-overrides.ts:129` and `mail/thread-summaries.ts:95`.
- Crosses areas: yes (packages/mail)
- Risk: low ; Test: tests/spam.integration.test.ts, tests/draft-reply.integration.test.ts
- Status: fixed 978b228b. isSent/hasLabel(INBOX/SPAM) replace hand-written label SQL in owner-replies, sender-overrides, spam-candidates (943e2760); SPAM added to ProviderLabel

### AIR-8: Unreachable `cells === undefined` branches after `sealed.seal`, one of which reports success without writing
- Severity: low
- Files: packages/crypto/src/sealed-tables.ts:112, packages/ai/src/repositories/member-settings.ts:61, packages/ai/src/repositories/compose-rows.ts:89, packages/ai/src/repositories/draft-outbox.ts:62, packages/ai/src/repositories/draft-outbox.ts:108, packages/ai/src/repositories/draft-proposals.ts:87, packages/ai/src/repositories/draft-rows.ts:166, packages/ai/src/repositories/draft-rows.ts:230, packages/ai/src/repositories/draft-status-writes.ts:48, packages/ai/src/repositories/draft-status-writes.ts:103, packages/ai/src/repositories/label-overrides.ts:93, packages/ai/src/repositories/label-rows.ts:184, packages/ai/src/repositories/sender-overrides.ts:88
- Problem: `SealedTables.seal` maps every input row to one sealed row, and throws a defect if a key is gone. A one-row call therefore never returns an empty array. Even so, 12 call sites branch on `cells === undefined`, and the fallbacks disagree: `return false`, `return 0`, `return`, `Effect.die`, and `writeSettings` returns `settings` as if it had saved them. `updateLabel` folds the impossible case into `NotFound`.
- Fix: Add a `sealOne` helper to `SealedTablesShape`, or a small local `Effect.map(sealed.seal(t, [row]), ([cells]) => cells!)`, equivalent to `Array.headNonEmpty`, that returns a non-optional row. Remove the dead branches. In `updateLabel`, change the condition to `if (!previous)`.
- Crosses areas: yes (packages/crypto, if `sealOne` is added there)
- Risk: low ; Test: tests/ai-at-rest.integration.test.ts
- Status: fixed 6a2fb042. sealOne helper in packages/ai; dead cells === undefined branches removed

### AIR-9: The markup-stripping regexes and sequence are copied in two domain files
- Severity: low
- Files: packages/ai/src/domain/neutralize.ts:1, packages/ai/src/domain/neutralize.ts:41, packages/ai/src/domain/prompt-thread.ts:14, packages/ai/src/domain/prompt-thread.ts:18
- Problem: `HTML_COMMENT`, `HTML_TAG` and `ZERO_WIDTH` are byte-for-byte identical in both files, and both files run the same three `.replace` calls in the same order.
- Fix: Export `stripMarkup(text)` from `neutralize.ts` (the comment, tag and zero-width replaces). Use it at the start of `neutralizeInstructions`, and have `asData` call it before the `<`/`>` escaping. Delete the copies in `prompt-thread.ts`.
- Crosses areas: no
- Risk: low ; Test: tests/neutralize.test.ts, tests/prompt.test.ts
- Status: fixed 0946a536. stripMarkup exported from neutralize.ts, used by asData

### AIR-10: The gap-token regex is defined three times
- Severity: low
- Files: packages/ai/src/domain/draft-text.ts:8, packages/ai/src/domain/check-draft.ts:58, packages/schema/src/mail-ai.ts:150
- Problem: `/\{\{gap:(\d+)\}\}/g` is declared privately in `@avazal/schema/mail-ai` (behind `gapTokenIds`), again in `draft-text.ts`, and in `check-draft.ts` without the capture group. If the token format changes, all three have to change together.
- Fix: Export `GAP_TOKEN` from `packages/schema/src/mail-ai.ts` and import it in both domain files. The capture group does not affect `check-draft`'s `replace(GAP_TOKEN, " ")`.
- Crosses areas: yes (packages/schema)
- Risk: low ; Test: tests/draft-text.test.ts, tests/check-draft.test.ts
- Status: fixed 0946a536. GAP_TOKEN exported from @avazal/schema/mail-ai, imported by draft-text and check-draft

### AIR-11: The `RunEffect` type is a third copy of the same bridge type
- Severity: low
- Files: packages/ai/src/repositories/run-effect.ts:3, packages/mail/src/repositories/events.ts:19, packages/chat/src/repositories/apply-context.ts:25
- Problem: `<A>(effect: Effect.Effect<A>) => Promise<A>` is declared as `RunEffect` here, as `Sealing["run"]` in mail and inline in chat. This package also has a 3-line file whose only content is that type.
- Fix: Export `RunEffect` once, from `@avazal/mail/event-log` next to `Tx`, which every draft repository already imports from. Use it for `Sealing.run` and in chat. Delete `run-effect.ts`.
- Crosses areas: yes (packages/mail, packages/chat)
- Risk: low ; Test: typecheck
- Status: fixed 0946a536. RunEffect exported from @avazal/mail/event-log (Sealing.run uses it), ai copy deleted; chat apply-context left inline (chat lands last per plan)

### AIR-12: Unused package exports `./facts`, `./label-errors` and `./sealed-tables`
- Severity: low
- Files: packages/ai/package.json:7, packages/ai/package.json:21, packages/ai/package.json:34
- Problem: No file in `packages/` or `apps/` imports `@avazal/ai/facts`, `@avazal/ai/label-errors` or `@avazal/ai/sealed-tables`. The server matches `ThreadNotFound` and `LabelNotFound` by tag, not by import.
- Fix: Remove these three entries from `exports`.
- Crosses areas: no
- Risk: low ; Test: typecheck + knip
- Status: fixed 1bbea79d. removed ./facts, ./label-errors, ./sealed-tables package exports (and now-unused facts.ts exports)

### AIR-13: `listLabels` is a pass-through wrapper around `ownedLabels`
- Severity: low
- Files: packages/ai/src/repositories/label-rows.ts:107, packages/ai/src/repositories/label-rows.ts:121
- Problem: `listLabels(db, sealed, userId)` only calls `ownedLabels(db, sealed, userId)`. It adds a name and nothing else.
- Fix: Rename `ownedLabels` to `listLabels` and export it (its signature already accepts `Db | Tx`). Update `lockedLabels` and `label-store.ts`.
- Crosses areas: no
- Risk: low ; Test: tests/smart-labels.integration.test.ts
- Status: fixed 0946a536. ownedLabels renamed/exported as listLabels

### AIR-14: Two different `ownedDraft` exports in the same folder
- Severity: low
- Files: packages/ai/src/repositories/compose-rows.ts:101, packages/ai/src/repositories/draft-rows.ts:93, packages/ai/src/repositories/compose-outbox.ts:7
- Problem: In `compose-rows.ts`, `ownedDraft` is a SQL predicate for compose drafts. In `draft-rows.ts`, `ownedDraft` is an Effect that loads and opens a reply draft. Same name, different kind and different table.
- Fix: Rename the compose predicate to `ownedCompose` in `compose-rows.ts` and `compose-outbox.ts`.
- Crosses areas: no
- Risk: low ; Test: typecheck
- Status: fixed 1bbea79d. compose predicate renamed ownedCompose

### AIR-15: thread-facts.ts is 442 lines and has four responsibilities
- Severity: low
- Files: packages/ai/src/repositories/thread-facts.ts:80, packages/ai/src/repositories/thread-facts.ts:172, packages/ai/src/repositories/thread-facts.ts:261, packages/ai/src/repositories/thread-facts.ts:310
- Problem: One file holds the raw thread SQL, the sealed-cell opening and assembly (`openThreads`), the batched sender-override lookup (`senderActions`) and the contact reply-hours lookup (`replyHours`). That is more than twice the size limit in code-standards.
- Fix: Move `senderActions` and `overrideKey` to `repositories/thread-sender-actions.ts`, and `replyHours` to `repositories/thread-reply-hours.ts`. Keep `storedThreads`, `openThreads` and the three exported entry points in `thread-facts.ts`.
- Crosses areas: no
- Risk: low ; Test: tests/thread-state.integration.test.ts, tests/sealed-mail-reads.integration.test.ts
- Status: fixed 9d066053. senderActions/overrideKey -> thread-sender-actions.ts, replyHours -> thread-reply-hours.ts


## AIS: packages/ai services, evals, tests

### AIS-1: SendAs alias lookup failures are swallowed with no log, in three copies
- Severity: high
- Files: packages/ai/src/services/owner-aliases.ts:13, packages/ai/src/services/thread-draft.ts:16-25, packages/ai/src/services/draft-reply.ts:217, packages/ai/src/domain/should-draft.ts:53-56
- Problem: `SendAs.aliases` fails with `ProviderError`. All three call sites throw the error away (`Effect.option` / `Effect.orElseSucceed(() => [])`) and log nothing. When it fails, `toDraftFacts` gets no alias emails, so mail sent to an alias hits `owner_not_in_to`. The draft is then skipped silently (draft-trigger, draft-reply). Reply drafts also lose their signature, and `draftRecipients` can address the owner's own alias. Nothing records why. `thread-draft.ts` also copies the `aliasEmails` mapping by hand.
- Fix: in `owner-aliases.ts`, add one `optionalAliases(sendAs, accountId)` that runs `sendAs.aliases(accountId).pipe(Effect.tapError((error) => Effect.logWarning("send-as aliases unavailable").pipe(Effect.annotateLogs({ accountId, reason: error._tag }))), Effect.option)`. Make `ownerAliases` map over it. Use it in `draft-reply.ts:217`. In `thread-draft.ts`, use it too, with `Option.getOrElse(() => [])`, and build `ownAddresses` from `aliasEmails`. The only behaviour change is the new warning log.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/draft-reply.integration.test.ts, packages/ai/tests/smart-labels.integration.test.ts (label-harness `NoSendAs` already exercises the failure path)
- Status: fixed 482e5097. optionalAliases logs "send-as aliases unavailable" with accountId/reason, used by ownerAliases, draft-reply and thread-draft

### AIS-2: Smart label create/update fails after commit and makes up to 5,000 SQS sends inside the request
- Severity: high
- Files: packages/ai/src/services/smart-labels.ts:96-113, packages/ai/src/services/thread-label.ts:12-21, packages/ai/src/services/ai-queue.ts:59-73, packages/jobs/src/job-queue.ts:68
- Problem: `save` writes the label, then calls `backfill` inside the same HTTP request. `backfill` enqueues up to `BACKFILL_LIMIT = 5000` labels-only jobs, one SQS `send` per job at concurrency 10. If any send fails, the request returns `Transient`, but the label already exists. A client retry of `create` then gets `LabelNameTaken`. The 5,000 round trips also stretch request latency.
- Fix: (a) after the write succeeds, stop backfill failures from failing the request: `backfill(owner).pipe(Effect.tapErrorCause(Effect.logWarning), Effect.ignore)`, or fork it with `Effect.forkDaemon` plus the same log. Drop `Transient` from `create`/`update` in `SmartLabelsShape`; removing an error case keeps the API compatible. (b) Add a `sendBatch` to `JobQueueShape` (SQS `SendMessageBatch`, 10 per call). Use it in `enqueueAiJobs` with the same body and `deduplicationId`, so payloads stay unchanged.
- Crosses areas: yes (packages/jobs for `sendBatch`)
- Risk: medium ; Test: packages/ai/tests/smart-labels.integration.test.ts (add a case where the queue fails after create)
- Status: fixed 6f5f5b1f. JobQueue.sendBatch (SendMessageBatch x10) used by enqueueAiJobs; label save logs backfill queue failures instead of failing; Transient dropped from create/update (route catch removed); integration tests added

### AIS-3: The pipeline test harness re-implements the AI worker and skips `classifyAttempt`
- Severity: medium
- Files: packages/ai/tests/pipeline-harness.ts:249-283, apps/server/src/worker/ai-worker-live.ts:14-23
- Problem: `runWorkers` copies the production AI job dispatch, but calls `classifier.classify(job)` where production calls `classifier.classifyAttempt(job, delivery.receiveCount)`. The pipeline and bench runs therefore never take the retry-then-fallback path that production takes, and the two dispatchers can drift further apart.
- Fix: export one `runAiJob = (delivery: Delivery) => Effect<Outcome, ..., Classifier | DraftReply>` from packages/ai, for example `src/services/ai-jobs.ts` holding the body of `AiWorkerLive.run`. Use it in both `AiWorkerLive` and `runWorkers`.
- Crosses areas: yes (apps/server worker)
- Risk: low ; Test: packages/ai/tests/pipeline.integration.test.ts, apps/server/tests/first-run.integration.test.ts
- Status: fixed f36ab2e7. runAiJob in @avazal/ai/ai-jobs used by AiWorkerLive and pipeline harness (harness now uses classifyAttempt)

### AIS-4: Hand-rolled `eventually`/`wait` polling loop is duplicated across packages
- Severity: medium
- Files: packages/ai/tests/pipeline.integration.test.ts:26-46, apps/server/tests/worker-harness.ts:285-306
- Problem: two near-identical copies of a `for (;;)` loop built on `Date.now()` and a `setTimeout` promise. Only the timeout default (20s vs 15s) and the bigint-safe JSON differ. This is exactly the hand-rolled timing code that `code-standards` bans.
- Fix: add `eventually` to `packages/testing` (e.g. `src/eventually.ts`) as `probe.pipe(Effect.repeat({ schedule: Schedule.spaced("100 millis"), until: done }), Effect.timeoutFail({ duration, onTimeout: ... }), Effect.orDie)`, keeping the bigint-safe message. Import it from both places and delete both copies.
- Crosses areas: yes (apps/server tests, packages/testing)
- Risk: low ; Test: packages/ai/tests/pipeline.integration.test.ts, apps/server integration suite
- Status: rejected. already fixed on main (9f45b9ed shared eventually from packages/testing)

### AIS-5: Model and Jev failure reasons are dropped before they are logged
- Severity: medium
- Files: packages/ai/src/services/draft-model.ts:95-103, packages/ai/src/services/slot-acceptances.ts:17-21, packages/ai/src/services/meeting-requests.ts:23-27, packages/ai/src/services/classify.ts:216-247
- Problem: `DraftModel` maps every non-malformed `AiError` to `DraftModelFailed({ reason: error._tag })`, which drops the description, HTTP status and cause. The two `catchAll` fallbacks then log `reason: error._tag`, which is always "DraftModelFailed" or "DraftMalformed", so even the remaining `reason` field is lost. `classifyAttempt` ignores the `JevError` it catches, and `fallback` logs "model kept failing" without its `reason`.
- Fix: in draft-model, build `reason` from `error._tag` plus `error.message`. In slot-acceptances and meeting-requests, annotate `{ error: error._tag, reason: error.reason }`. In classify, pass `error.reason` into `fallback` and annotate the warning with it.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/slot-acceptance.test.ts, packages/ai/tests/meeting-request.test.ts, packages/ai/tests/classify.integration.test.ts
- Status: fixed d6c179cd. DraftModelFailed reason includes AiError message; slot/meeting fallbacks log error+reason; classifier fallback logs Jev reason

### AIS-6: Service layer runs DB queries and decodes stored columns
- Severity: medium
- Files: packages/ai/src/services/mail-settings.ts:27-58, packages/ai/src/repositories/mail-settings-rows.ts:17, packages/ai/src/repositories/ai-store.ts:125, packages/ai/src/services/inbox.ts:50-52, packages/ai/src/services/inbox.ts:79
- Problem: `MailSettingsLive` takes `Database` and calls `Effect.promise(() => ownedMailboxes(db, owner))` itself. It also decodes the stored `action` column with its own `decodeUnknownSync(SenderOverride)`, a copy of the one in ai-store.ts:125. The sibling `ownedSenderOverrides` is already an Effect repository. `Inbox` likewise decodes the stored `attachments` JSON column (`decodeReceived`) in the service.
- Fix: turn `ownedMailboxes` into an Effect repository like `ownedSenderOverrides` (`Effect.gen` that yields `Database` and returns `(owner) => Effect`). Move the row-to-`ConnectedMailbox` mapping and the `SenderOverride` decode into mail-settings-rows.ts. Have `MailSettingsLive` depend only on repositories. Move `decodeReceived` into the message-facts repository so `StoredMessage.attachments` is already typed.
- Crosses areas: no (repositories are in AI area REP if split; note for that auditor)
- Risk: low ; Test: needs characterisation test (no test covers MailSettings)
- Status: fixed 4a03ef1d. ownedMailboxes is an Effect repository; mailbox mapping and SenderOverride decode moved to mail-settings-rows; characterisation test added. Inbox decodeReceived kept: attachments are already decoded by SealedTables (StoredFile), inbox only projects to the API ReceivedAttachment shape

### AIS-7: Thread-to-prompt mapping is copied three times, and the backtest copy differs from production
- Severity: medium
- Files: packages/ai/src/services/draft-reply.ts:62-68, packages/ai/evals/backtest.ts:145-153, packages/ai/evals/draft-input.ts:25-31
- Problem: each file builds `PromptMessage[]` by hand. Production uses `displayName(parseAddress(fromAddress))` and the stored `fromOwner`. `backtest.ts` passes the raw `from_address` header as `from` and decides `fromOwner` with a case-sensitive `=== owner` compare. Backtest prompts therefore differ from production prompts, which defeats the point of the backtest.
- Fix: add `toPromptMessage({ at, fromAddress, fromOwner, text })` to `src/domain/prompt-thread.ts` and use it in draft-reply. In backtest, compute `fromOwner` from lowercased emails and call the same helper. In draft-input, call it with `formatAddress(message.from)`. Production output is unchanged; only the backtest prompt changes, to match production.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/prompt.test.ts, packages/ai/tests/eval-fixtures.test.ts
- Status: fixed 51d60082. toPromptMessage in domain/prompt-thread used by draft-reply, backtest (now display names + case-insensitive owner) and draft eval input

### AIS-8: Jev HTTP calls have no timeout, and the label preview runs them inside the request
- Severity: medium
- Files: packages/ai/src/services/jev.ts:86-114, packages/ai/src/services/label-preview.ts:54-64, packages/ai/src/services/smart-labels.ts:144-149
- Problem: `makeJev.post` executes the request with no `Effect.timeout`. AI jobs are capped by the job-queue timeout (packages/jobs/src/job-queue.ts:230), but `SmartLabels.preview` scores 50 messages (concurrency 5) inside an HTTP request. Each call can retry on 429 four times. One hung upstream connection holds the request open with no limit.
- Fix: in `post`, add `Effect.timeoutFail({ duration: config.timeout, onTimeout: () => new JevError({ reason: "jev timeout" }) })` before the retry. Add `timeout: Config.duration("JEV_TIMEOUT")` with a default (e.g. 15 seconds) to `JevConfig` and to `makeJevMemory`'s config.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/jev.test.ts (add a delayed jev-memory case)
- Status: fixed d356d91b. Jev attempts time out after JEV_TIMEOUT (default 15s) with JevError "jev timeout"; test added

### AIS-9: Duplicate `toThreadRow` fallback with an `as ThreadRow` cast
- Severity: low
- Files: packages/ai/src/services/inbox.ts:105-107, packages/ai/src/services/inbox.ts:143-144
- Problem: `toThreadRow(facts, at) ?? toThreadRow({ ...facts, override: SKIPPED_AS }, at)` appears twice. The `thread` copy hides the `null` with `as ThreadRow`.
- Fix: add `shownThreadRow(facts, at)` to `domain/thread-rows.ts`, which applies the `Move updates` fallback. Use it in both places. In `thread`, return `undefined` when it gives `null` instead of casting.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/thread-rows.test.ts
- Status: fixed 943e2760. shownThreadRow in domain/thread-rows; Inbox.thread returns undefined instead of casting null

### AIS-10: Inbox.page runs independent queries one after another
- Severity: low
- Files: packages/ai/src/services/inbox.ts:86-104
- Problem: `mailboxes`, `labels`, `inboxThreads`, `composeStore.count` and `rescueThreads` do not depend on each other but run in sequence, so the page waits for five round trips in a row on every inbox load.
- Fix: `const { mailboxes, labels, threads, composeDrafts, rescued } = yield* Effect.all({...}, { concurrency: "unbounded" })`, keeping the same arguments. Compute `sortSince(at)` once.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/thread-state.integration.test.ts, packages/ai/tests/sealed-mail-reads.integration.test.ts
- Status: fixed 943e2760. Inbox.page runs mailboxes/labels/threads/compose count/rescue with Effect.all

### AIS-11: DraftId/ComposeDraftId source-id decoders are repeated in three services
- Severity: low
- Files: packages/ai/src/services/outbox-holds.ts:9, packages/ai/src/services/outbox-sources-live.ts:9-10, packages/ai/src/services/send-undo.ts:32-40
- Problem: three files each decode an outbox `sourceId` into `DraftId`/`ComposeDraftId` with their own decoders.
- Fix: add `domain/outbox-source-id.ts` with `draftSourceId` and `composeSourceId` (both `Schema.decodeUnknownOption`). Use them in all three files; send-undo maps `None` to its NotFound error with `Effect.mapError`/`Option.match`.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/outbox-holds.test.ts
- Status: fixed a4e87c2b. domain/outbox-source-id draftSourceId/composeSourceId used by outbox-holds, outbox-sources-live, send-undo

### AIS-12: Exports nothing outside their own file uses
- Severity: low
- Files: packages/ai/src/services/ai-queue.ts:21, packages/ai/src/services/classify.ts:32, packages/ai/src/services/draft-model.ts:13, packages/ai/src/services/draft-model-scripted.ts:13, packages/ai/src/services/jev.ts:15, packages/ai/src/services/jev.ts:69, packages/ai/src/services/jev.ts:143, packages/ai/src/services/classify-facts.ts:36-43
- Problem: `AiQueueConfig`, `ClassifyMode`, `DEFAULT_DRAFT_MODEL`, `SCRIPTED_DRAFT_MODEL`, `JEV_INPUT_USD_PER_MILLION_TOKENS`, `JEV_RETRY`, `JevConfig`, `LabelOutcome` and `ClassifyOutcome` are exported, but nothing outside their own file uses them (checked with rg over packages and apps). Knip misses them because package.json `exports` makes these files public entry points.
- Fix: remove the `export` keyword from each.
- Crosses areas: no
- Risk: low ; Test: `bun run typecheck`
- Status: fixed 1bbea79d. dropped export keyword on 9 file-local symbols

### AIS-13: draft-reply.ts is 303 lines and does four jobs
- Severity: low
- Files: packages/ai/src/services/draft-reply.ts:86-200
- Problem: one layer closure holds slot-reply acceptance (`openProposal`, `acceptReply`), meeting proposal (`requestFor`, `proposeTimes`), prompt assembly and generation/persistence. That is past the 200-line split point.
- Fix: move `openProposal` and `acceptReply` into `slot-acceptances.ts` as `acceptSlotReply(context, timeZone, ownAddresses)`, and `requestFor`/`proposeTimes` into `meeting-requests.ts`. Both take `DraftStore`/`Proposals` from context. `DraftReplyLive.run` keeps only the orchestration.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/scheduling-draft.integration.test.ts, packages/ai/tests/draft-reply.integration.test.ts
- Status: fixed 51d60082. acceptSlotReply moved to slot-acceptances, proposeTimes to meeting-requests; draft-reply 303 -> 173 lines

### AIS-14: Span names don't follow `Service.method`
- Severity: low
- Files: packages/ai/src/services/slot-acceptances.ts:7, packages/ai/src/services/meeting-requests.ts:11, packages/ai/src/services/classify-facts.ts:145, packages/ai/src/services/classify-facts.ts:152, packages/ai/src/services/draft-attempts.ts:103
- Problem: spans are named `classifySlotReply`, `extractMeetingRequest`, `Classify.facts` and `Classify.labels` (the service is `Classifier`). `generateChecked` uses a `DraftReply.` span although it is not a `DraftReply` method.
- Fix: rename to `DraftReply.classifySlotReply`, `DraftReply.extractMeetingRequest`, `Classifier.facts` and `Classifier.labels`. Check any trace dashboards that filter on the old names.
- Crosses areas: no
- Risk: low ; Test: none needed
- Status: fixed 1bbea79d. spans renamed DraftReply.classifySlotReply, DraftReply.extractMeetingRequest, Classifier.facts, Classifier.labels; generateChecked left (runs inside DraftReply.run)

### AIS-15: Eval helpers repeated, with two different percentile definitions
- Severity: low
- Files: packages/ai/evals/load-cases.ts:18-21, packages/ai/evals/eval-labels.ts:24-28, packages/ai/evals/classify-scorecard.ts:30-38, packages/ai/evals/label-scorecard.ts:11, packages/ai/bench/draft.ts:23-29
- Problem: `readFile` + `JSON.parse(...) as unknown` is written twice. `ratio` is copied between the two scorecards. The bench `percentile` uses `floor(n*f)` while evals `quantile` uses `ceil(q*n)-1`, so "p95" means different things in bench and eval output.
- Fix: export `readJson` from load-cases.ts and use it in eval-labels, or decode with `Schema.parseJson(schema)`. Export `ratio` from classify-scorecard and import it in label-scorecard. Make bench/draft.ts import `quantile` from `../evals/classify-scorecard` and delete `percentile`.
- Crosses areas: no
- Risk: low ; Test: packages/ai/tests/eval-fixtures.test.ts
- Status: fixed 5ce37d6f. readJson and ratio shared; bench uses eval quantile

### AIS-16: bench/draft.ts reads `process.env` and casts an already-typed value
- Severity: low
- Files: packages/ai/bench/draft.ts:11, packages/ai/bench/draft.ts:21, packages/ai/bench/draft.ts:38
- Problem: `RUNS` comes from `process.env` instead of `Config`. `model` from pipeline-harness is already typed with `scriptMeeting`, yet the bench casts it to `{ scriptMeeting?: ... }` and calls it with `?.`, which hides a typo or removal.
- Fix: `const runs = yield* Config.integer("BENCH_RUNS").pipe(Config.withDefault(10))` inside `bench`. Delete the `scripted` cast and call `model.scriptMeeting(...)` directly.
- Crosses areas: no
- Risk: low ; Test: none (bench script)
- Status: fixed 5ce37d6f. BENCH_RUNS via Config.integer; scriptMeeting called without cast

### AIS-17: backtest.ts casts raw SQL results to hand-written row interfaces, then copies them into a second shape
- Severity: low
- Files: packages/ai/evals/backtest.ts:19-74
- Problem: `db.execute<StoredRow & Record<string, unknown>>` is an unchecked cast on DB output. The rows are then copied field by field into a second snake_case `Row` interface that adds nothing.
- Fix: define `StoredRow` as a `Schema.Struct` and decode `result.rows` with it. Drop `Row` and use the decoded camelCase fields directly (`accountId`, `threadId`, `fromAddress`, ...).
- Crosses areas: no
- Risk: low ; Test: none (manual eval script)
- Status: fixed 5ce37d6f. backtest rows decoded with a StoredRow schema, snake_case Row copy removed


## INF: ids, refs, testing, docs, infra, scripts, e2e harness

### INF-1: ObjectRefs.search drops a timed-out kind with no log
- Severity: high
- Files: packages/refs/src/object-refs.ts:14, packages/refs/src/object-refs.ts:104-108
- Problem: Each kind's search runs through `Effect.timeout("1 second")`, then `Effect.option`, then `Option.getOrElse(() => [])`. Every kind's error channel is `never`, so the only failure caught here is the timeout. A slow kind (mail threads, documents, calendar, chat) therefore disappears from mention/ref search results without a log line, a span attribute or a metric. Nobody can tell "no matches" apart from "the documents kind timed out".
- Fix: Replace `Effect.option` and `Effect.map(Option.getOrElse(...))` with `Effect.catchTag("TimeoutException", () => Effect.logWarning("ObjectRefs.search kind timed out").pipe(Effect.annotateLogs({ kind: index, timeout: KIND_SEARCH_TIMEOUT }), Effect.as([])))`. Use the index from `Effect.forEach`, or add a `name` to `ObjectKindShape` if one is wanted. Results stay the same (still `[]`); only a warning is added.
- Crosses areas: yes (SRV: apps/server/src/layers/refs.ts wires the kinds)
- Risk: low ; Test: apps/server/tests/refs-api.integration.test.ts (add a case with a kind that sleeps past 1s and assert the other kinds still return)
- Status: fixed c2536718. ObjectRefs.search logs a warning naming the kind and timeout when a kind times out; unit test added

### INF-2: e2e and perf cleanup traps expand an empty `PIDS` array under `set -u`
- Severity: high
- Files: apps/web/e2e/stack.sh:16, apps/web/e2e/stack.sh:26, apps/web/scripts/perf/inbox-lane.sh:35, apps/server/scripts/perf/push-lane.sh:34, apps/server/scripts/perf/sync-lane.sh:33
- Problem: `for pid in "${PIDS[@]}"` inside the `EXIT` trap fails with "unbound variable" on bash < 4.4 when `PIDS=()` is empty. macOS `/bin/bash` is 3.2, and the macOS Devbox tier (`scripts/e2e/mac.ts`) plus the docker perf lanes run on macOS. So any early exit (port already in use, migrate failure, `services_up` failure) aborts `cleanup` before `DROP DATABASE`, `aws-resources.ts delete`, `services_down` (the private Postgres and moto keep running) and `rm -rf "$WORK"`. `scripts/e2e/services.sh:111`, and `OFFLINE_ENV` in the same `stack.sh`, already use the safe form, so the repo knows about the pitfall.
- Fix: Change each loop to `for pid in ${PIDS[@]+"${PIDS[@]}"}; do`, the same idiom as `services.sh:111`.
- Crosses areas: yes (SRV, WEB perf scripts)
- Risk: low ; Test: needs characterisation test (run `E2E_SERVER_PORT=<busy port> /bin/bash apps/web/e2e/stack.sh true` on macOS and check that no `avazal-services.*` dir or postgres is left)
- Status: fixed aa6f97d4. stack.sh, lane-env.sh, inbox-lane.sh traps use the guarded ${PIDS[@]+...} expansion

### INF-3: Production server code depends on `@avazal/testing`, which is only a devDependency
- Severity: medium
- Files: apps/server/src/dev/chat-sandbox-surfaces.ts:10, apps/server/src/dev/chat-sandbox-provider.ts:18, apps/server/src/layers/chat-providers.ts:7, apps/server/src/dev/seed/chat/seed-chat.ts:8, apps/server/package.json:67, apps/web/package.json:63, packages/testing/package.json:16-19
- Problem: `app.ts` → `layers/chat-providers.ts` → `dev/chat-sandbox-provider.ts` → `@avazal/testing/chat-board-surfaces` is a static import chain in the server runtime, but `@avazal/testing` is a devDependency of `apps/server`. The image only boots because the Dockerfile's `bun install` also installs dev deps. A `--production` install, or a future slimmer image, fails at module load. The cause is that `packages/testing` mixes two jobs. One is test infrastructure (pg, aws-sdk, jose, `TestDatabase`, `TestQueue`). The other is roughly 1,775 lines of chat design fixtures (`chat-boards`, `chat-board-builders`, `chat-board-blocks`, `chat-board-surfaces`) that runtime dev code in `apps/server/src/dev` and `apps/web/src/components/dev` consumes.
- Fix: Move the four `chat-board*` modules (and `tests/chat-boards.test.ts`) into their own workspace package, e.g. `packages/chat-fixtures` (`@avazal/chat-fixtures`), which depends only on `@avazal/schema`. Add it to `dependencies` of `apps/server`, and to `dependencies` or `devDependencies` of `apps/web`, matching how `/dev/chat` ships. Update the import specifiers (about 35 files), then drop the `chat-board*` exports from `packages/testing/package.json`. No behaviour change.
- Crosses areas: yes (SRV, WEB, SLACK tests import chat-boards)
- Risk: low ; Test: packages/testing/tests/chat-boards.test.ts (moves with the code), apps/server/tests/chat-read-api.integration.test.ts
- Status: fixed 794fb683. chat-board* modules and their test moved to new @avazal/chat-fixtures (depends only on @avazal/schema); server lists it in dependencies, web and slack in devDependencies; 34 import specifiers updated

### INF-4: Perf lane scripts copy the e2e stack harness instead of using services.sh and aws-resources.ts
- Severity: medium
- Files: apps/web/scripts/perf/inbox-lane.sh:1-70, apps/server/scripts/perf/push-lane.sh:1-80, apps/server/scripts/perf/sync-lane.sh:1-70, apps/web/e2e/stack.sh:18-61, scripts/e2e/services.sh:89-121
- Problem: Three lane scripts each copy `wait_for` (byte-identical to `stack.sh:53-61`), `cleanup` with log tails, `aws_local`, `sql`, an FIFO queue+DLQ creation done with the `aws` CLI, and around 20 lines of identical server env exports. They also hard-code Docker (`docker compose up`) and the `aws` CLI. `scripts/cloud/setup.sh` installs neither, so the lanes cannot run in the hermetic cloud setup that `services.sh` and `aws-resources.ts` were built for.
- Fix: Add `scripts/e2e/harness.sh`, sourced by `stack.sh` and the three lanes, with `wait_for`, `ports_free`, `stop_pids` and `tail_logs`. In the lanes, replace `docker compose up` and `aws_local sqs create-queue` with `source scripts/e2e/services.sh; services_up` and `eval "$(bun packages/testing/scripts/aws-resources.ts create "$RUN")"`, deleting with `aws-resources.ts delete "$RUN"`. Keep each lane's own env overrides (seed counts, ports, `MAIL_LOCAL_SCHEDULES`).
- Crosses areas: yes (SRV and WEB perf scripts)
- Risk: medium ; Test: needs characterisation test (run `bun --cwd apps/server perf:push` before and after and compare its summary output)
- Status: local follow-up. perf lanes still use docker compose + aws CLI; moving them onto services.sh/aws-resources.ts (harness.sh with wait_for/stop_pids/tail_logs) needs the perf lanes run before/after to compare summaries. PIDS trap fixed under INF-2, lane-env.sh already shared on main

### INF-5: LocalStack resource layout is defined three times, and aws-resources.ts copies packages/testing helpers
- Severity: medium
- Files: docker/localstack/create-queues.sh:43-63, docker/localstack/create-buckets.sh:4-19, packages/testing/scripts/aws-resources.ts:22-31, packages/testing/scripts/aws-resources.ts:39-77, packages/testing/scripts/aws-resources.ts:149-170, packages/testing/src/localstack.ts:3-23, packages/testing/src/test-queue.ts:26-53, packages/testing/src/test-bucket.ts:23-36
- Problem: Three places each define the four queue pairs (`sync.fifo`, `ai`, `ai-backfill`, `outbox`, each with a DLQ, `VisibilityTimeout 60`, `maxReceiveCount 5`) and the `-attachments` bucket with its PUT CORS: the docker init scripts, `aws-resources.ts` and the perf lanes (INF-4). Adding a queue means editing every copy. Separately, `aws-resources.ts` re-declares the LocalStack region, credentials and `forcePathStyle` (`localstack.ts:3-23`), `createQueue`/`queueArn` (`test-queue.ts`) and empty-then-delete bucket (`test-bucket.ts`) in the same package instead of importing them.
- Fix: (1) In `aws-resources.ts`, import `LOCALSTACK_REGION`, `localstackOptions`, `localstackSqs` and `localstackS3` from `../src/localstack`. Extract the plain-promise `createQueue`/`queueArn`/`emptyAndDelete` bodies into `src/localstack.ts`, which both `test-queue.ts`/`test-bucket.ts` (wrapped in `Effect.acquireRelease`) and the script use. (2) Make the `QUEUES` table in `aws-resources.ts` the single source. Have `db:up` run `bun packages/testing/scripts/aws-resources.ts create mail` after `docker compose up`, and delete `create-queues.sh` and `create-buckets.sh` from the compose `ready.d` mounts. Keep `create-keys.sh`: dev data depends on its fixed key material.
- Crosses areas: yes (root docker-compose / db:up)
- Risk: medium ; Test: packages/testing/tests/harness.integration.test.ts, then `bun run test:e2e` (stack.sh uses aws-resources)
- Status: fixed 06088f99. part 1: aws-resources.ts uses localstack.ts clients and new localstack-resources.ts (createQueue/queueArn/emptyAndDeleteBucket, shared with TestQueue/TestBucket); same exports and clean delete against moto. Part 2 local follow-up: make QUEUES the single source by having db:up run aws-resources.ts create and drop create-queues.sh/create-buckets.sh from the compose ready.d mounts — needs Docker/LocalStack to verify, not available in cloud

### INF-6: Hand-rolled `wait`/`eventually` polling is copied across five test files instead of living in packages/testing
- Severity: medium
- Files: apps/server/tests/worker-harness.ts:285-306, packages/ai/tests/pipeline.integration.test.ts:26-45, packages/jobs/tests/standard-queue.integration.test.ts:28, packages/jobs/tests/queue-restart.integration.test.ts:17, packages/jobs/tests/job-queue.integration.test.ts:16
- Problem: `wait = (ms) => Effect.promise(() => new Promise(r => setTimeout(r, ms)))` appears five times, and `eventually` (a `for(;;)` loop with `Date.now()`, a 100 ms sleep and `Effect.die` on timeout) twice, with different timeouts (15 s and 20 s) and different JSON serialisation (only the server copy handles bigint). This is the manual retry loop plus `setTimeout`/`Date.now` the standards ban. Its purpose is to escape the `TestClock` that `it.layer` installs.
- Fix: Add `packages/testing/src/eventually.ts` exporting `eventually(probe, done, timeout)`. Build it as `probe.pipe(Effect.filterOrFail(done, ...), Effect.retry(Schedule.spaced("100 millis")), Effect.timeoutFail(...), TestServices.provideLive)` so it runs on the live clock under `it.layer`, and keep the bigint-safe die message. Export `sleepLive = (d) => TestServices.provideLive(Effect.sleep(d))`. Add an `./eventually` export and replace the five copies.
- Crosses areas: yes (SRV, AI, JOBS tests)
- Risk: low ; Test: the five files above are the coverage
- Status: fixed d0f1ab37. packages/ai pipeline test uses @avazal/testing/eventually and Effect.sleep; jobs copies were already gone on main (SRVT-6 remainder closed here)

### INF-7: `NoBudget` RateBudgets test layer is copied four times
- Severity: medium
- Files: packages/slack/tests/canvas-harness.ts:10-16, packages/slack/tests/app-action-team.test.ts:13-19, packages/slack/tests/session-members.test.ts:14-20, packages/chat-sync/tests/chat-disconnect.test.ts:137-143, packages/chat/src/repositories/rate-budgets.ts:22
- Problem: Four tests in two packages each define the same `Layer.succeed(RateBudgets, { reserve: () => Effect.succeed(Duration.zero), penalize: () => Effect.void })`. (`wire.test.ts` records penalties, so it differs on purpose.)
- Fix: Export `RateBudgetsUnlimited` next to `RateBudgetsLive` in `packages/chat/src/repositories/rate-budgets.ts`, the defining module (packages/testing cannot depend on `@avazal/chat`). Import it in the four tests.
- Crosses areas: yes (SLACK, CHAT)
- Risk: low ; Test: the four test files
- Status: fixed 58cbe3da. RateBudgetsUnlimited exported next to RateBudgetsLive; 8 test copies replaced (wire.test keeps its recording layer)

### INF-8: A second cookie jar and two dev-sign-in helpers duplicate `@avazal/testing/auth-session`
- Severity: medium
- Files: packages/testing/src/auth-session.ts:5-24, apps/server/tests/dev-sandbox.integration.test.ts:55-100, apps/server/tests/send-api-calls.ts:8-20
- Problem: `dev-sandbox.integration.test.ts` hand-rolls `cookieJar()` because the shared `CookieJar.store` never deletes a cookie the server clears (`name=; Max-Age=0`). The shared jar keeps sending `name=`. `devSignIn` and `send-api-calls.ts#signedIn` each re-implement "POST /api/dev/sign-in and take the first Set-Cookie", and both drop every cookie after the first.
- Fix: Make `CookieJar.store` delete the entry when the value is empty, matching the copy at lines 88-95. Add `devSignIn(session)` to `auth-session.ts` that posts `/api/dev/sign-in` through `browserSession`. Replace `cookieJar()` with `browserSession`, and have `signedIn` use the shared jar via `apiClient({ jar })`.
- Crosses areas: yes (SRV tests)
- Risk: low ; Test: apps/server/tests/dev-sandbox.integration.test.ts, apps/server/tests/authentication.integration.test.ts
- Status: fixed 5f2b80f9. CookieJar.store deletes a cleared cookie; devSignIn(session) in auth-session; dev-sandbox drops its own jar for browserSession, send-api-calls signedIn uses the shared jar

### INF-9: The React-hydration wait is pasted into 14 e2e files
- Severity: medium
- Files: apps/web/e2e/video.ts:7-18, apps/web/e2e/rich-components.ts:26-34, apps/web/e2e/design-specs/reload-button.spec.ts:18, apps/web/e2e/design-specs/task-steps.spec.ts:19, apps/web/e2e/design-specs/file-drop.spec.ts:15, apps/web/e2e/design-specs/file-drop.spec.ts:68, apps/web/e2e/design-specs/emoji-picker-edge.spec.ts:14, apps/web/e2e/design-specs/emoji-picker.spec.ts:16, apps/web/e2e/design-specs/desktop-titlebar.spec.ts:15, apps/web/e2e/design-specs/desktop-titlebar.spec.ts:64, apps/web/e2e/design-specs/emoji-autocomplete.spec.ts:16, apps/web/e2e/design-specs/home-headers.spec.ts:58, apps/web/e2e/design-specs/agent-plan.spec.ts:19, apps/web/e2e/design-specs/crisp-menus.spec.ts:17
- Problem: Each file re-implements `expect.poll(() => el.evaluate(e => Object.keys(e).some(k => k.startsWith("__reactProps"))), { timeout })`, with timeouts of 30 s or 60 s and a mix of `__react` and `__reactProps` prefixes. This is a React-internals probe; if React renames the key, 14 places break.
- Fix: Add `apps/web/e2e/hydration.ts` exporting `expectHydrated(locator, timeout = 30_000)`, using the `__reactProps` key. Replace the 14 copies. `video.ts#waitForHydration` becomes `expectHydrated(page.locator("[data-video-poster] button"), 60_000)`.
- Crosses areas: no
- Risk: low ; Test: the design specs themselves (`bun run design:parity`), apps/web/e2e/specs/39-video-player.spec.ts
- Status: fixed 92100199. e2e/hydration.ts expectHydrated replaces 12 design-spec probes and video.ts; design specs fail/pass identically before and after (12 pre-existing failures from drifted /dev/chat content, unrelated)

### INF-10: Three ad hoc Postgres helpers in the web e2e harness, one with interpolated SQL
- Severity: medium
- Files: apps/web/e2e/support.ts:83-94, apps/web/e2e/specs/15-settings-auth.spec.ts:20-28, apps/web/e2e/specs/27-chat-history-syncing.spec.ts:20-24
- Problem: `support.ts` has a private parameterised `query`, `15-settings-auth` pastes an identical `sql`, and `27-chat-history-syncing` shells out to `psql` with string-built SQL and `DATABASE_URL ?? ""`. That fallback silently targets the local default database: the same trap `chat.ts:23-27` explicitly guards against for `reseedChat`.
- Fix: Export `query` from `support.ts`, rename it `stackQuery`, and make it throw when `DATABASE_URL` is unset, as `chat.ts` does. Use it in both specs; in spec 27, pass `$1`/`$2` parameters instead of interpolating `conversationId`.
- Crosses areas: no
- Risk: low ; Test: apps/web/e2e/specs/15-settings-auth.spec.ts, apps/web/e2e/specs/27-chat-history-syncing.spec.ts
- Status: fixed f4f862cf. stackQuery exported from support.ts, throws without DATABASE_URL; spec 15 copy removed; spec 27 uses parameters instead of psql + interpolation

### INF-11: Perf push signer re-implements PubSubSigner
- Severity: medium
- Files: apps/server/scripts/perf/push-signer.ts:1-35, packages/testing/src/pubsub-signer.ts:22-58
- Problem: The perf script copies the RS256 key generation, JWKS server and Google-shaped `SignJWT` claims of `PubSubSignerLive` line for line, using `Date.now()` instead of `Clock`. A change to the claims the server verifies has to be made in both.
- Fix: Give `PubSubSignerLive` an optional fixed port, or add a `fetch` route on the existing `Bun.serve` that signs from query params. Rewrite `push-signer.ts` as `Layer.launch(PubSubSignerLive)`, or a small `Effect.gen` that serves `/certs` from the layer and signs via `PubSubSigner.sign`, keeping the `push signer http://…` stdout line the lanes grep for.
- Crosses areas: yes (SRV perf scripts)
- Risk: low ; Test: apps/server/tests/gmail-webhook.integration.test.ts (signer), `bun --cwd apps/server perf:push`
- Status: duplicate of WRK-10

### INF-12: Slack fixtures and catalogue live in infra/ and cross package boundaries by relative path; three Slack Web API clients
- Severity: medium
- Files: infra/slack/block-catalogue.ts, infra/slack/fixtures/, infra/slack/sandbox-bot.ts:2, infra/slack/sandbox-bot.ts:77-106, packages/slack/tests/mapping-rich-text.test.ts:5, packages/slack/tests/mapping-history.test.ts:7, packages/slack/tests/search-glimpse.test.ts:4, packages/testing/tests/chat-boards.test.ts:56, packages/slack/scripts/live-parity.ts:33-54, packages/slack/scripts/live-canvas.ts:27-55
- Problem: Tests in `packages/slack` and `packages/testing` import `../../../infra/slack/...`, and `infra/slack/sandbox-bot.ts` imports `../../packages/slack/scripts/sandbox-team`. Neither path goes through a package export, although `packages/slack/package.json` already exports `tests/fixtures/*.json`. There are also three hand-written `fetch("https://slack.com/api/…")` clients with the same JSON/form switch. The `sandbox-bot.ts` one only `console.error`s a non-ok response and returns it: `handleViewSubmission` then reads `history.messages?.[0]?.blocks ?? []` and `chat.update`s the sandbox message with only the resolution block, erasing the original.
- Fix: Move `infra/slack/fixtures/*` to `packages/slack/tests/fixtures/` and `block-catalogue.ts` to `packages/slack/scripts/`, add exports as for `canvas-real`, and point `sandbox-bot.ts`'s `dump` output there. Move `sandbox-bot.ts` itself into `packages/slack/scripts/` (already a knip entry and next to `sandbox-team.ts`). Extract one `slackWebApi(token)` helper in `packages/slack/scripts/` that throws on `ok: false`, handles 429 the way `live-canvas.ts` does, and serialises form values with `JSON.stringify` for non-strings. Use it in all three scripts.
- Crosses areas: yes (SLACK)
- Risk: low ; Test: packages/slack/tests/mapping-history.test.ts, packages/slack/tests/search-glimpse.test.ts, packages/testing/tests/chat-boards.test.ts
- Status: fixed c109bdf7. Slack captures moved to packages/slack/tests/fixtures, block-catalogue and sandbox-bot to packages/slack/scripts, chat-boards check now a Slack test; sandbox-bot throws instead of overwriting the message when conversations.history fails. Shared slackWebApi client across sandbox-bot/live-parity/live-canvas left as local follow-up: seed/catalogue deliberately continue past failures and none of the three can be exercised without real Slack tokens

### INF-13: infra/server.sh repeats the queue + DLQ provisioning block four times
- Severity: medium
- Files: infra/server.sh:437-468, infra/server.sh:471-474
- Problem: The block is `ensure_queue` for the DLQ, then `queue_arn || echo arn:...`, then `ensure_queue` with a `jq` RedrivePolicy, then `queue_arn || echo arn:...`. It is copied for sync, ai, ai-backfill and outbox, with 16 locals threaded through `main`; only the FIFO flags and `ContentBasedDeduplication` differ. Adding a queue means adding six lines and remembering the SSE loop and IAM resource list.
- Fix: Add `ensure_queue_pair <name> <dlq> <extra-json>` that echoes `url arn`. Read the results with `read -r url arn <<<"$(ensure_queue_pair ...)"`, collect the URLs into an array for the `ensure_queue_sse` loop and the ARNs for the `mail-queue` policy. Check that `DRY_RUN=1` output is unchanged.
- Crosses areas: no
- Risk: medium ; Test: needs characterisation test (diff `DRY_RUN=1 SKIP_COMPUTE=1 bash infra/server.sh` stderr before and after against LocalStack via `AWS_ENDPOINT_URL`)
- Status: fixed b6ac0ff7. ensure_queue_pair; DRY_RUN against a stubbed aws CLI prints identical calls and output

### INF-14: Root scripts, infra and packages/slack/scripts are never typechecked, and CI never runs knip
- Severity: medium
- Files: package.json:103, turbo.json:43-46, packages/slack/tsconfig.json:6, .github/workflows/ci.yml:33, .husky/pre-commit
- Problem: `bun run typecheck` is `turbo run typecheck`. That only reaches workspace packages, and the root workspace has no `//#typecheck` task, so `scripts/**/*.ts`, `infra/slack/*.ts` and `packages/slack/scripts/*.ts` (excluded by its tsconfig) have no type gate. They pass today only by luck (verified with a scratch `tsc -p`). Separately, CI runs `check` and `turbo run build typecheck test` but never `bun run knip`. Knip only runs in `.husky/pre-commit`, which `--no-verify` and GitHub web edits skip, although CLAUDE.md lists knip as a required gate.
- Fix: Add a root `tsconfig.scripts.json` (extends root, `types: ["bun"]`, including `scripts/**/*.ts` and `infra/**/*.ts`) and a root task `"//#typecheck"` in turbo.json that runs `tsc -p tsconfig.scripts.json`. Add `"scripts/**/*.ts"` to `packages/slack/tsconfig.json` `include`. Add `- run: bun run knip` to `ci.yml` after `bun run check`.
- Crosses areas: yes (SLACK tsconfig, CI)
- Risk: low ; Test: `bun run typecheck`, `bun run knip`
- Status: fixed 13cd6199. tsconfig.scripts.json + turbo root task typecheck:scripts (run by bun run typecheck and CI); slack tsconfig includes scripts/; CI runs knip

### INF-15: Four dead catalog pins, a stale knip ignore, and the catalog rule turned off
- Severity: low
- Files: package.json:31, package.json:43, package.json:82, package.json:84, knip.json:67, knip.json:70
- Problem: Catalog entries `@fontsource-variable/geist`, `@tanstack/react-table`, `recharts` and `shadcn` are not referenced by any workspace `package.json`. `knip.json` ignores dependency `shadcn`, which no package declares, and sets `rules.catalog: "off"`, which is why knip never reports unused catalog entries.
- Fix: Delete the four catalog entries and the `"shadcn"` entry in `ignoreDependencies`, remove `"rules": { "catalog": "off" }`, then run `bun install` to refresh `bun.lock`.
- Crosses areas: no
- Risk: low ; Test: `bun run knip`, `bun install --frozen-lockfile`
- Status: fixed 7418d08e. removed geist, react-table, recharts, shadcn catalog pins and the knip shadcn ignore; knip catalog rule back on (clean)

### INF-16: Toolchain versions are pinned in several places and have drifted
- Severity: low
- Files: package.json:6, scripts/cloud/setup.sh:5, scripts/cloud/setup.sh:64, scripts/e2e/services.sh:6-7, scripts/e2e/mac.ts:27, .github/workflows/ci.yml:21, apps/server/Dockerfile:1
- Problem: `packageManager` says `bun@1.3.10`, while `setup.sh`, the four `setup-bun` workflows (ci, deploy-server, desktop-release, perf) and the server Dockerfile pin `1.3.14`. Moto 5.2.5 and waitress 3.0.2 are pinned separately in `setup.sh:64` (pre-warm) and `services.sh:6-7` (run), so bumping one leaves the warm cache wrong. `mac.ts` puts `/opt/homebrew/opt/postgresql@14/bin` on the Devbox PATH, but `setup.sh:60` installs `postgresql@17`.
- Fix: Set `packageManager` to `bun@1.3.14`, and switch the workflows to `bun-version-file: package.json` (setup-bun supports it). Have `setup.sh` read the version with `jq -r .packageManager package.json | cut -d@ -f2`. In `setup.sh`, source `scripts/e2e/services.sh` (it is source-safe) and use `$MOTO_VERSION`/`$WAITRESS_VERSION`. Drop the `postgresql@14` segment from `mac.ts`; `services.sh#postgres_bin` already finds the Homebrew install.
- Crosses areas: yes (CI workflows, server Dockerfile)
- Risk: low ; Test: `bash scripts/cloud/setup.sh` in a clean container; e2e workflow
- Status: fixed 5264c67a. packageManager bun@1.3.14; 4 workflows use bun-version-file: package.json; setup.sh reads Bun from package.json and moto/waitress from services.sh; mac.ts postgresql@14 already fixed on main; Dockerfile keeps its own pin (FROM cannot read package.json)

### INF-17: `build` is a copy of `typecheck` in 28 packages, so CI runs tsc twice per package; tests are chained on `^test`
- Severity: low
- Files: packages/ids/package.json, packages/refs/package.json, packages/testing/package.json (and 25 more packages plus apps/server), turbo.json:3-6, turbo.json:36-43, .github/workflows/ci.yml:33
- Problem: Every package except the web, desktop and docs apps defines `"build": "tsc --project tsconfig.json --noEmit"`, identical to `typecheck`. CI runs `turbo run build typecheck test`, so each package type-checks twice under two cache keys. `test` `dependsOn: ["^test"]` makes each package's unit tests wait for all its dependencies' tests although no test consumes another package's test output.
- Fix: Delete the `build` script from the packages where it equals `typecheck`; turbo skips missing tasks and `^build` still orders the apps. Change `test.dependsOn` to `[]`, and keep the `@avazal/crypto#test` override, adjusted to match.
- Crosses areas: yes (every package.json)
- Risk: low ; Test: `bunx turbo run build typecheck test`
- Status: fixed 37303322. removed 29 build scripts identical to typecheck (server + 28 packages); test no longer dependsOn ^test

### INF-18: `test:rich-ui` is an ad hoc QA script outside every suite
- Severity: low
- Files: apps/web/e2e/rich-components.ts:1-102, package.json:136
- Problem: It is a hand-run IIFE Playwright script that defaults to `http://localhost:3017`, a port nothing in the repo serves (web dev is 3005, desktop dev 3007, design config 3007). It records video into `design-plans/` and reports with `console.log`. No runner, CI job or doc invokes it. It duplicates what `design-specs/` (with the `design-test.ts` pageerror fixture) already does for `/dev/chat?state=types`.
- Fix: Move the assertions into `apps/web/e2e/design-specs/rich-components.spec.ts` using `test` from `../design-test` (it already fails on `pageerror`) and `expectHydrated` from INF-9. Drop the video and screenshot writes. Delete `rich-components.ts` and the root `test:rich-ui` script.
- Crosses areas: no
- Risk: low ; Test: `bun run design:parity`
- Status: fixed 1b03ae17. rich-components script now design-specs/rich-components.spec.ts (passes light+dark; stale "Next page" label corrected to "Next"); test:rich-ui removed

### INF-19: Root package.json carries `npm init` leftovers, including a `main` that does not exist
- Severity: low
- Files: package.json:148-160
- Problem: `"main": "index.js"` (no such file), plus `description`, `keywords`, `author`, `license: "ISC"`, `bugs` and `homepage`, on a `private: true` workspace root. `main` makes tooling resolve a missing entry.
- Fix: Remove `main`, `keywords`, `author` and `description`. Leave `license` and `repository` unless the owner confirms (a licence change is not a pure cleanup).
- Crosses areas: no
- Risk: low ; Test: `bun install --frozen-lockfile`
- Status: fixed 610afe56. removed main/description/keywords/author from root package.json; license and repository kept

### INF-20: `seedOrganization` and `seedMember` repeat the user insert
- Severity: low
- Files: packages/testing/src/fixtures.ts:25-79
- Problem: Both functions build the same `user` row (slug-derived id, name, email, `emailVerified`, epoch timestamps) and differ only in also inserting an `organization` and in the member role.
- Fix: Extract `insertUser(db, slug, createdAt)` and `insertMember(db, organizationId, userId, memberId, role, createdAt)` in the same file, and have both exports compose them.
- Crosses areas: no
- Risk: low ; Test: apps/server/tests/membership.integration.test.ts (uses both)
- Status: fixed c94e8ac8. insertMembership shared by seedOrganization and seedMember; full integration tier green

### INF-21: apps/docs documents an API and product that the code does not have
- Severity: low
- Files: apps/docs/openapi.json, apps/docs/introduction.mdx:1-25, apps/docs/api.mdx, apps/docs/mcp.mdx, apps/docs/docs.json:4
- Problem: The docs site describes "extracting records from legacy software" and publishes an OpenAPI spec for `/v1/sources.{list,get,create,delete}` and `/v1/auth.whoami`. None of these routes exist in `apps/server` or `packages/*`. `docs/plans/brain-v1-implementation.md:604` already notes that `mcp.mdx` describes a product "not found in runtime code". `knip.json` ignores `apps/docs/**`, so nothing flags it.
- Fix: Local follow-up, because it changes public copy. Either delete `openapi.json` and the API/MCP pages until a real `/v1` contract exists, or generate `openapi.json` from the server's HttpApi definitions. The owner decides which.
- Crosses areas: yes (product copy)
- Risk: low ; Test: `bun --cwd apps/docs check:links`
- Status: needs product decision. apps/docs (site copy, nav, an API reference tab for /v1/sources.* and auth.whoami that do not exist): delete the API/MCP pages and openapi.json, or generate openapi.json from the server HttpApi? Removing them changes the public docs site structure, so left as is


## X: Cross-cutting duplication

### X-1: Postgres LISTEN hint listener copied into chat and mail; a failed connect becomes a defect that is never retried
- Severity: high
- Files: packages/chat/src/services/chat-hints.ts:91-139, packages/mail/src/services/mail-hints.ts:71-118, packages/db/src/config.ts:21
- Problem: `ChatHintsLive` and `MailHintsLive` contain the same ~45-line LISTEN loop (pg `Client`, `listenUrl`, sliding PubSub, `Deferred` first-connect gate, `RESYNC` on reconnect, `Effect.retry(Schedule.spaced("1 second"))`). Both wrap `client.connect()` and `LISTEN` in `Effect.promise`, so a rejected connect is a defect, not a failure. `Effect.retry` and `tapError` only see failures. If the database is unreachable when the layer starts, the forked fiber dies, `Deferred.await(listening)` never completes and the layer hangs. If the database drops later, the listener dies silently and hints stop until the process restarts. A connect that succeeds followed by a failed `LISTEN` also leaks the client, because acquire fails after `connect` with no release.
- Fix: Add one scoped helper to `@avazal/db`, for example `packages/db/src/listen.ts` exporting `listenChannels(channels, onNotification)`. It uses `Effect.tryPromise` with a tagged `ListenLost` error, attaches `error`/`end` handlers before `connect`, ends the client if `LISTEN` fails, and owns the first-connect `Deferred` plus the retry. `chat-hints.ts` and `mail-hints.ts` keep only their decode functions and channel names. Startup still blocks until the first connect, as it does today, but it now retries instead of hanging.
- Crosses areas: yes (chat, mail, db)
- Risk: medium ; Test: packages/mail/tests/mail-hints.integration.test.ts (add a case for connect failure then recovery; needs characterisation test for chat)
- Status: fixed 14340c62. listenChannels in @avazal/db/listen (tryPromise + ListenLost, handlers before connect, client always ended, retry + first-connect gate); chat-hints and mail-hints use it; refused-first-connect tests in chat and mail

### X-2: Free-mail domain list and email-domain parsing duplicated and diverging; contacts treats gmx/yahoo.co.uk/outlook.de users as same-company colleagues
- Severity: high
- Files: packages/contacts/src/domain/eligibility.ts:4-26,56-59, packages/contacts/src/domain/project-contact.ts:36-44, packages/auth/src/email-domain.ts:1-70, packages/auth/src/membership-plan.ts:34-41, packages/deliverability/src/domain/domain-checks.ts:7-13, packages/mail/src/domain/outgoing.ts:50-51
- Problem: Contacts keeps its own 15-entry `FREE_MAIL` set. Auth's `isFreeEmailDomain` is much broader: 30 domains plus family matching for `gmx.*`, `yahoo.*`, `outlook.*`, `hotmail.*`, `live.*`, `yandex.*`. As a result, `eligibility` marks a contact `internal: true` when an owner on `gmx.de` writes to another `gmx.de` user, and `companyFromDomain` names the company "Gmx" or "Yahoo". The domain is also extracted four different ways. Contacts uses `split("@")[1]` (first `@`). Deliverability and mail use the last `@`. Auth uses the last `@` and also validates. Auth's `workspaceName` and contacts' `companyFromDomain` both turn a domain into a company name, with different label rules.
- Fix: Move `emailDomain`, `isFreeEmailDomain` and the lists from `packages/auth/src/email-domain.ts` to `packages/schema/src/email-domain.ts`. Both auth and contacts already depend on `@avazal/schema`. Auth re-imports them. Contacts `domainOf` and `isFreeMail` call the shared functions, and deliverability `domainOf` and mail `senderDomain` delegate to `emailDomain` (keeping their `""` fallback). This intentionally changes `internal` and `company` for the extra free-mail domains, so recompute contacts through the existing projection job; no migration is needed.
- Crosses areas: yes (auth, contacts, deliverability, mail, schema)
- Risk: medium ; Test: packages/auth/tests/email-domain.test.ts, packages/contacts/tests/eligibility.test.ts (add gmx.de / yahoo.co.uk cases)
- Status: fixed 749d131e. emailDomain/isFreeEmailDomain moved to @avazal/schema/email-domain; auth, contacts and scheduling use it. Stored contacts are NOT migrated: internal/company recompute naturally only when a contact gets new mail or meetings (syncAddresses/recordMeetings call recompute); dormant contacts keep stale values until a contact backfill runs (only enqueued after a mail backfill). Local follow-up: enqueue BackfillContacts per account to refresh. Deliverability domainOf and mail senderDomain left as is (crosses JOB/MAIL; delegating to emailDomain changes results for malformed addresses)

### X-3: Blank-draft rule implemented separately on client and server
- Severity: medium
- Files: packages/chat/src/domain/blank-rich-text.ts:7-14, packages/chat/src/repositories/chat-drafts.ts:21, apps/web/src/chat/composer/draft-sync.ts:18-22
- Problem: Web `isBlankContent` decides whether to save or delete a draft. Server `isBlankRichText` decides the same thing in `chat-drafts`. They are byte-for-byte copies, and `blank-rich-text.ts` also re-declares `blockInlines`, which `@avazal/schema/chat-rich-text` already exports. If one copy changes and the other does not, the client saves drafts the server deletes, or the reverse.
- Fix: Export `isBlankRichText` from `packages/schema/src/chat-rich-text.ts`, next to `blockInlines`. Delete `packages/chat/src/domain/blank-rich-text.ts` and replace `isBlankContent` in web with the schema import. Move the two existing tests to `packages/schema/tests/chat-rich-text.test.ts`.
- Crosses areas: yes (chat, web, schema)
- Risk: low ; Test: packages/chat/src/domain/blank-rich-text.test.ts, apps/web/src/chat/composer/draft-sync.test.ts
- Status: fixed 7932d974. isBlankRichText in @avazal/schema/chat-rich-text replaces web isBlankContent and packages/chat blank-rich-text.ts; tests moved to schema

### X-4: Draft gap-token format `{{gap:N}}` defined in four places
- Severity: medium
- Files: packages/schema/src/mail-ai.ts:150-153, packages/ai/src/domain/draft-text.ts:8, packages/ai/src/domain/check-draft.ts:58, apps/web/src/mail/draft-body.ts:21-23
- Problem: The gap token is a wire contract between the model output, the server checks and the web editor. Its regex is re-declared in schema, in two ai modules and in web, and web also builds tokens with its own `gapToken(id)`. Schema already exports `gapTokenIds` from the same regex, so the format has a canonical home but three other copies.
- Fix: In `packages/schema/src/mail-ai.ts`, export `gapToken(id)` and a function that returns a fresh global `RegExp`, or `GAP_TOKEN_SOURCE`, so callers do not share `lastIndex` state. Replace the local regexes in `draft-text.ts`, `check-draft.ts` and `draft-body.ts`, plus `gapToken` in web. `check-draft.ts` uses a non-capturing variant only for `replace`, so the capturing form is equivalent there.
- Crosses areas: yes (ai, web, schema)
- Risk: low ; Test: packages/schema/tests/mail-ai.test.ts, packages/ai tests for draft-text/check-draft
- Status: fixed 23589576. ai modules already used schema GAP_TOKEN on main; web draft-body and ai evals now use schema GAP_TOKEN and new gapToken

### X-5: Stored OAuth scope strings parsed in six places with two different separators
- Severity: medium
- Files: packages/chat/src/domain/operation-availability.ts:9,32, packages/chat-sync/src/services/chat-featured-workflows.ts:16,24, packages/chat-sync/src/services/chat-connect-invites.ts:16,99, packages/schema/src/deliverability.ts:175,193, apps/server/src/adapters/document-source-identity.ts:42, packages/auth/src/chat-providers.ts:132
- Problem: The same `scope` column is split with `/[ ,]+/` in chat and chat-sync, `/[\s,]+/` in schema and server, and `","` in auth. Only one site filters empty strings. `chat-connect-invites` passes `[""]` as `scopes` when the grant has no scope. A scope list stored with newlines or tabs would grant a capability in one module and deny it in another.
- Fix: Add `scopeSet(scope: string | null | undefined): ReadonlySet<string>`, splitting on `/[\s,]+/` and filtering empties, to `packages/schema/src/provider-link.ts` or a new `packages/schema/src/oauth-scope.ts`. Use it at all six sites. `chat-connect-invites` keeps `[...scopeSet(grant.scope)]`.
- Crosses areas: yes (chat, chat-sync, schema, server, auth)
- Risk: low ; Test: needs characterisation test (one table test on scopeSet)
- Status: fixed db3d5901. scopeList/scopeSet in @avazal/schema/oauth-scope (split on [\s,]+, drop empties) used by chat, chat-sync (2), deliverability, document-source-identity, auth Slack OAuth (2)

### X-6: Desktop Slack client re-implements Slack error classification and Retry-After parsing from @avazal/slack
- Severity: medium
- Files: apps/desktop/src/main/slack/slack-errors.ts:4-13,48-97, apps/desktop/src/main/slack/slack-http.ts:88-91, packages/slack/src/wire.ts:52-95,233-239, packages/google-sync/src/services/google-api.ts:57-69
- Problem: Desktop already depends on `@avazal/slack`, but it re-declares the identical `AUTH_ERRORS` set and its own `retryAfterMs`. That parser only handles delay-seconds, while the shared `retryAfter` also handles HTTP-dates. Desktop also leaves out the package's `TRANSIENT_ERRORS` (`internal_error`, `fatal_error`, `service_unavailable`, `request_timeout`), so the desktop import treats those `ok:false` responses as permanent failures while the server retries them.
- Fix: Export `AUTH_ERRORS` and `TRANSIENT_ERRORS` from a small `packages/slack/src/error-codes.ts` and add it to `exports`. Desktop `classify` uses both sets and sets `transient: TRANSIENT_ERRORS.has(error)`. Replace `retryAfterMs` with a pure seconds-or-date parser that `google-api.retryAfter` also wraps; see X-7 for where it lives. The extra retries on transient codes are the one intended behaviour change.
- Crosses areas: yes (desktop, slack, google-sync)
- Risk: low ; Test: apps/desktop/src/main/slack/web-api.test.ts, apps/desktop/src/main/slack/slack-http.test.ts
- Status: fixed 58416c47. desktop marks SLACK_TRANSIENT_ERRORS ok:false codes transient and retries them (test added). Not done: shared seconds-or-date Retry-After parser (depends on X-7 placement; Slack sends delay-seconds only)

### X-7: Provider-neutral errors and HTTP helpers live in @avazal/google-sync, so Slack and chat depend on a Google package
- Severity: medium
- Files: packages/google-sync/src/domain/errors.ts, packages/google-sync/src/services/google-api.ts:57-75, packages/slack/src/wire.ts:4-8, packages/slack/src/cursor-pages.ts:1, packages/slack/src/slack-writes.ts:12, packages/chat/src/repositories/rate-budgets.ts:3, packages/chat-sync/src/services/chat-tokens.ts:4
- Problem: `RateLimited`, `AuthRevoked` and `Transient`, plus the generic `retryAfter` and `transientBackoff`, are imported from `@avazal/google-sync/*` by 10 packages, including `slack`, `chat` and `chat-sync`, which have nothing to do with Google. The dependency direction is wrong: `slack` declares `@avazal/google-sync` as a dependency only to get these helpers.
- Fix: Move `errors.ts`, `retryAfter` and `transientBackoff` to a provider-neutral module, for example `packages/schema/src/provider-errors.ts` or a new `packages/provider-http`. The tagged error tags stay the same, so nothing on the wire or in queued payloads changes. Leave `@avazal/google-sync/errors` re-exporting the moved module for one release, update imports, then delete the re-export. Drop `@avazal/google-sync` from `packages/slack/package.json`.
- Crosses areas: yes (google-sync, slack, chat, chat-sync, mail, calendar, ai, contacts, deliverability, server)
- Risk: low ; Test: typecheck + existing package suites (pure move)
- Status: deferred. stopped on coordinator wrap-up; move script drafted (errors.ts -> @avazal/schema/provider-errors, retryAfter/transientBackoff -> provider-retry, ~60 import paths, drop google-sync dep from slack/chat/chat-sync/ai/contacts/server)

### X-8: Per-package job enqueuers and SQS dedup hashing copied five times
- Severity: medium
- Files: packages/calendar/src/services/calendar-jobs.ts:20-40, packages/mail/src/services/mail-jobs.ts:20-40, packages/contacts/src/services/contact-jobs.ts:19-37, packages/calendar/src/domain/jobs.ts:33-36, packages/mail/src/domain/jobs.ts:78-81, packages/contacts/src/domain/jobs.ts:30-31, packages/chat-sync/src/services/chat-jobs.ts:21-22, packages/ai/src/services/ai-queue.ts:68
- Problem: `calendar-jobs.ts` and `mail-jobs.ts` differ only in identifiers: same `Clock` read, same `queue.send({groupId, deduplicationId, body})`, same `mapError` to `Transient`, same span and log annotations. `contact-jobs.ts` is the same shape without the `mapError`. Each of the five packages also hand-rolls `createHash("sha256").update(body + window).digest("hex")` for the dedup id.
- Fix: Add `dedupHash(key: string)` and `makeEnqueuer({ encode, groupOf, deduplicationId, span })` to `@avazal/jobs`. Each package keeps its own `Context.Tag` and calls `makeEnqueuer`. Each package must pass exactly the string it hashes today (body, plus `|minute` / `minute` / nothing) so dedup ids, and therefore queued payload behaviour, stay identical.
- Crosses areas: yes (jobs, calendar, mail, contacts, chat-sync, ai)
- Risk: low ; Test: packages/contacts/tests/jobs.test.ts, packages/mail and calendar jobs tests (assert dedup id unchanged for a fixed job)
- Status: fixed 8ba796b2. dedupHash + makeEnqueuer in @avazal/jobs; calendar, mail, contacts enqueuers and ai/chat-sync hashing use them; tests pin dedup ids of fixed jobs

### X-9: Mail address parsing and formatting duplicated between web and @avazal/schema
- Severity: medium
- Files: apps/web/src/mail/addresses.ts:6-55, packages/schema/src/recipient.ts:8-41, packages/ai/src/domain/state.ts:11-14, apps/web/src/mail/scheduled-summary.ts:2, apps/web/src/components/chat/use-email-member.ts:1
- Problem: Web has its own `parseAddress`, `parseAddressList` (a hand-written quote-aware splitter), `formatAddress` and `NEEDS_QUOTES`, while `@avazal/schema/recipient` exports the same three functions. Other web files import the schema versions, so web formats addresses two ways. The copies differ. Web falls back to the local part when there is no display name and strips single quotes. Schema leaves `name` undefined. Web `formatAddress` drops a name equal to the local part. `ai/state.ts` has a third `formatAddress` with no quoting.
- Fix: Keep web's display helpers (`senderName`, `firstName`, `recipientNames`) and build them on `@avazal/schema/recipient`. Web `parseAddress` becomes `({email, name}) => ({ email, name: name ?? localPart(email) })` over the schema parser, and `parseAddressList` maps the schema list. Web `formatAddress` keeps only its local-part rule and then calls the schema formatter. Replace the ai copy with the schema `formatAddress`. Before switching, check single-quote stripping against the web tests.
- Crosses areas: yes (web, schema, ai)
- Risk: medium ; Test: apps/web/tests/mail-text.test.ts, packages/schema/tests/recipient.test.ts
- Status: fixed 332a0ee1 (partial). web formatAddress keeps its local-part rule and delegates quoting to @avazal/schema/recipient (table test, byte-identical). Remaining = needs product decision: switching web parseAddress/parseAddressList to schema changes which typed text becomes a chip (stray-quote splitting, single-quote stripping, local-part name fallback); ai/state.ts formatAddress left alone because schema quoting would change AI prompt text

### X-10: Two Slack cursor paginators with opposite repeated-cursor behaviour
- Severity: medium
- Files: packages/slack/src/cursor-pages.ts:15-41, apps/desktop/src/main/slack/slack-pages.ts:12-32, apps/desktop/src/main/slack/web-api.ts:19-21,47-53, packages/slack/src/schemas/responses.ts:8-23, packages/slack/src/schemas/thread-subscriptions.ts:37-38
- Problem: Both modules wrap `Stream.paginateEffect` with a seen-cursor set. The package fails with `Transient` when Slack repeats a cursor. Desktop silently stops and reports `complete`. Desktop also re-declares the `response_metadata.next_cursor` schema and next-cursor extraction, which the package exports as `paged` and `nextCursor`. `thread-subscriptions.ts` adds a third extractor that skips trimming.
- Fix: Export `nextCursor` and a generic `cursorStream(start, fetch, onRepeat)` from `@avazal/slack`, adding `./cursor-pages` to `exports`. `onRepeat` chooses between fail and stop, so each caller keeps its current behaviour. Desktop `slackPages` and `toPage` use it, and `NextCursor` is replaced by the exported `paged` fields. `nextThreadSubscriptionsCursor` uses `nextCursor`.
- Crosses areas: yes (desktop, slack)
- Risk: low ; Test: apps/desktop/src/main/slack/slack-pages.test.ts, packages/slack/tests/scheduled-pagination.test.ts
- Status: fixed 6f4a5736. @avazal/slack/cursor-stream cursorStream(start, fetch, next, onRepeat); server cursorPages fails Transient, desktop history/reply imports stop, nextThreadSubscriptionsCursor removed, desktop NextCursor replaced by paged + nextCursor

### X-11: Slack `ts` parsing and comparison re-implemented in web, desktop and chat-sync
- Severity: medium
- Files: packages/slack/src/mapping/ts.ts:8-36, apps/web/src/chat/message-ts.ts:1-6, apps/desktop/src/main/slack/message-ts.ts:7-21, apps/desktop/src/main/slack/import-order.ts:13-49, apps/desktop/src/main/slack/slack-fake.ts:204, packages/chat-sync/src/domain/message-trust.ts:9,20,27
- Problem: `@avazal/slack` has exact `tsToDate` and `compareTs`. Web has its own `tsToDate`, which drops milliseconds and rejects integer ts. Desktop and chat-sync order messages with `Number(ts)` comparisons. Desktop and web already depend on `@avazal/slack`, but `mapping/ts.ts` is not in its `exports`.
- Fix: Add `"./ts": "./src/mapping/ts.ts"` to `packages/slack/package.json`. Web `message-share.tsx` uses `optionalTsDate`. It currently gets `null` for invalid input; `optionalTsDate` gives the same result. Desktop `newestTs`/`tsValue` and chat-sync `oldestTs` use `compareTs`, and `notAfter`/`trustedImport` use `tsToDate(...).getTime()`. Delete `apps/web/src/chat/message-ts.ts`.
- Crosses areas: yes (slack, web, desktop, chat-sync)
- Risk: low ; Test: apps/web/src/chat/message-ts.test.ts (port to slack), packages/slack/tests/search-glimpse.test.ts
- Status: fixed 075ba7b8. web part already on main (cd3eec00); desktop import order, newestTs and sidebar activity use compareTs/tsToDate (characterisation test). Desktop slack-fake keeps Number sort: compareTs is ~2.5x slower and pushed the large-workspace test past its timeout

### X-12: Gmail-fake account connection harness copied across gmail, calendar, ai (and server) tests
- Severity: medium
- Files: packages/gmail/tests/provider-harness.ts:40-85, packages/calendar/tests/calendar-harness.ts:81-122, packages/ai/tests/pipeline-harness.ts:208-247, packages/gmail/scripts/perf/quota.ts:17-23, apps/server/tests/worker-harness.ts:391-404, packages/ai/tests/mail-seed.ts:122-135
- Problem: jscpd: 46 identical lines (328 tokens) between calendar and gmail, and 32 more with ai. Each copy seeds an auth `account` row, creates a `MailAccounts` row, applies `BackfillStarted`/`BackfillCompleted` and exchanges a fake token with the same `fetch(... grant_type: "authorization_code")`. The copies already drift: `new Date(0)` vs `new Date()` and different return shapes. The server `events` query and ai `eventsOf` are also identical.
- Fix: Export `issueFakeToken(tokenUrl)` from `@avazal/gmail-fake`, which the gmail, calendar and ai harnesses already use as a dev dependency. Export `connectFakeGmailAccount(slug, { now })` and `mailEventsOf(accountId)` from a `@avazal/mail/testing` subpath, because `MailAccounts` lives in mail and `@avazal/testing` cannot depend on it. Each harness keeps only its layer composition.
- Crosses areas: yes (gmail, calendar, ai, mail, gmail-fake, server tests)
- Risk: low ; Test: the harnesses' own suites
- Status: fixed c3131f0e. issueFakeToken (schema-decoded) in @avazal/gmail-fake/issue-token; connectFakeGmailAccount + mailEventsOf in @avazal/mail/testing/fake-gmail-account; gmail, calendar, ai harnesses, ai mail-seed, server worker-harness and gmail perf quota script use them

### X-13: HTML entity decoding re-implemented partially in web calendar notes
- Severity: low
- Files: apps/web/src/calendar/event-details.ts:69-87, packages/mail/src/domain/html-entities.ts:111-118
- Problem: `plainNotes` decodes only six entities. Google Calendar descriptions often contain `&rsquo;`, `&hellip;` and numeric entities, and these reach the details pane as literal text. `@avazal/mail/html-entities` already has a complete, pure `decodeEntities`. Web depends on `@avazal/mail` only as a dev dependency, so it cannot import it.
- Fix: Move `html-entities.ts` to `packages/schema/src/html-entities.ts` and leave `@avazal/mail/html-entities` re-exporting it, since gmail imports it. Web `plainNotes` then calls `decodeEntities` instead of `ENTITIES`/`ENTITY`. Slack's three-entity decoder in `mrkdwn-angle.ts` is intentional and stays.
- Crosses areas: yes (web, mail, gmail, schema)
- Risk: low ; Test: needs characterisation test for plainNotes
- Status: fixed b11704df. html-entities moved from @avazal/mail to @avazal/schema (mail, gmail import it there); calendar plainNotes uses decodeEntities; old six entities byte-identical (nbsp kept as plain space)

### X-14: `escapeHtml` copied three times with different character sets
- Severity: low
- Files: apps/web/src/documents/document-html.ts:27-37, packages/email/src/email.ts:39-44, packages/gmail/src/body.ts:88-89
- Problem: The web copy escapes `& < > " '`. The email copy escapes `& < > "`. The gmail copy escapes `& < >`. The email copy interpolates into `href="..."` attributes, where a single quote would be harmless but the set differs for no stated reason, and a future attribute use of the gmail copy would be unsafe.
- Fix: Add `escapeHtml`, the full five-character version, to `packages/schema/src/html-escape.ts`, which web, email and gmail can all import, and replace the three copies. Escaping more characters only changes the output bytes, not how it renders.
- Crosses areas: yes (web, email, gmail)
- Risk: low ; Test: needs characterisation test
- Status: fixed 03db6d6a. escapeHtml in @avazal/schema/html-escape (5 chars) replaces web documents, email and gmail copies

### X-15: Date formatting in a time zone duplicated between @avazal/schema and @avazal/ui
- Severity: low
- Files: packages/schema/src/format-date.ts:4-13, packages/ui/src/lib/format-date.ts:11-19, apps/web/src/mail/schedule-label.ts:3,25
- Problem: `formatInZone` in schema and `formatIn` in ui are the same `format(at, pattern, { in: tz(zone) })`. They differ only in whether the zone is optional. `zoneAbbreviation` exists in schema, but web's `schedule-label.ts` calls `tzName(timeZone, at, "short")` directly.
- Fix: Use `zoneAbbreviation` from `@avazal/schema/format-date` in `schedule-label.ts`. Then either make the schema `formatInZone` zone optional and re-export it as `formatIn` from ui, or leave ui as the browser home and keep schema for server code, with a one-line rule in each file pointing to the other. The re-export is preferred because it removes the second `@date-fns/tz` call site.
- Crosses areas: yes (schema, ui, web)
- Risk: low ; Test: packages/schema/src/format-date.test.ts
- Status: fixed 1a441ea9. schema formatInZone zone optional; ui formatIn is that function (ui depends on @avazal/schema); table test vs date-fns for every pattern; schedule-label tzName part already gone on main

### X-16: Profile-photo input limits duplicated between web and schema as magic numbers
- Severity: low
- Files: apps/web/src/components/chat/profile/decode-photo.ts:3-5,13-14, packages/schema/src/chat-profile-photo.ts:107-121
- Problem: Web re-declares the 10 MB limit, the 8192 px side limit and the accepted types that `validateProfilePhotoInput` hard-codes inline. Changing one side silently changes which files the picker accepts compared with what the validator lets through.
- Fix: Export `PROFILE_PHOTO_INPUT_MAX_BYTES`, `PROFILE_PHOTO_MAX_SIDE` and `PROFILE_PHOTO_TYPES` from `packages/schema/src/chat-profile-photo.ts`, use them inside `validateProfilePhotoInput`, and import them in `decode-photo.ts`.
- Crosses areas: yes (web, schema)
- Risk: low ; Test: packages/schema/src/chat-profile-photo.test.ts
- Status: fixed 1e8a1f0c. PROFILE_PHOTO_INPUT_MAX_BYTES/MAX_SIDE/TYPES exported from schema, used by validator and decode-photo

### X-17: Pluralisation hand-rolled next to the shared `plural` helper
- Severity: low
- Files: packages/ui/src/lib/plural.ts:1-8, packages/ui/src/lib/media-time.ts:19-20, apps/web/src/components/new-tab/recent-place-card.tsx:99, apps/web/src/components/settings/slack-import/channel-import-list.tsx:25-26, apps/web/src/calendar/event-details.ts:58
- Problem: `@avazal/ui/lib/plural` exists, but `media-time.ts` in the same package and three web call sites inline `count === 1 ? "x" : "xs"`.
- Fix: Replace them with `plural(count, "hour")` and `pluralForm(...)`. Keep `toLocaleString()` in `channel-import-list` by calling `pluralForm` for the noun only.
- Crosses areas: yes (ui, web)
- Risk: low ; Test: existing ui/web unit tests
- Status: fixed bbe4e972 + b11704df. media-time, task comments and calendar guest summary use plural; table test pins plural to the count===1 rule; recent-place-card and channel-import-list already fixed on main

### X-18: Constant-time comparison hand-rolled in three packages
- Severity: low
- Files: packages/slack/src/signature.ts:30-32, packages/mail/src/services/image-links.ts:92-95, packages/calendar/src/services/calendar-sync.ts:32-38
- Problem: Each package wraps `timingSafeEqual` itself. Slack and mail add the length guard, which is needed because `timingSafeEqual` throws on unequal lengths. Calendar has no guard and is safe today only because both sides are 64-character hex.
- Fix: Add `constantTimeEqual(a: string, b: string)`, with the length guard, to `@avazal/crypto` and use it at all three sites.
- Crosses areas: yes (slack, mail, calendar, crypto)
- Risk: low ; Test: packages/slack/tests/signature.test.ts
- Status: fixed 1a477f62. constantTimeEqual in @avazal/crypto/constant-time used by slack signature, mail image links, calendar channel tokens

### X-19: Experience-contract e2e scenarios copied between web and desktop suites
- Severity: low
- Files: apps/desktop/e2e/specs/12-experience-contracts.spec.ts:36-150, apps/web/e2e/specs/29-experience-contracts.spec.ts:22-199
- Problem: jscpd: 49 identical lines (402 tokens) plus four smaller blocks. The anchor-preservation, shared-pane and dialog-focus tests are byte-identical. Desktop already imports helpers from `../../../web/e2e/chat`.
- Fix: Move the identical test bodies into `apps/web/e2e/experience-contracts.ts`, as functions that take `page`. Both specs register them under their own fixtures, and only the transport-specific tests (profile failure injection, window size) stay per suite.
- Crosses areas: yes (web e2e, desktop e2e)
- Risk: low ; Test: the two specs themselves
- Status: fixed 0322ed0e. anchor, shared-pane and dialog-focus scenarios plus locators in apps/web/e2e/experience-contracts.ts, used by both specs

### X-20: Perf lane scripts copied between server and web
- Severity: low
- Files: apps/server/scripts/perf/push-lane.sh:15-93, apps/web/scripts/perf/inbox-lane.sh:16-101, apps/server/scripts/perf/push-lane.ts:1-46, apps/web/scripts/perf/inbox-lane.ts:4-43
- Problem: jscpd: four bash blocks (~77 lines) and two TS blocks are identical. They cover stack boot, fake env exports and teardown, so a fix to stack boot has to be made twice.
- Fix: Extract the shared boot and teardown into `scripts/perf/lane-stack.sh` and `scripts/perf/lane-stack.ts` at the repo root, and source or import them from both lanes.
- Crosses areas: yes (server scripts, web scripts)
- Risk: low ; Test: run both lanes once
- Status: deferred. server lanes already share lane-env.sh on main; web inbox-lane.sh still copies it, but lanes need Docker (unavailable here) to verify

