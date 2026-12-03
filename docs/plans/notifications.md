# Notifications plan

Charlie reported late notifications, desktop ones especially. This doc covers four things: an audit of every notification source and surface, latency measured per hop, the central pipeline that replaces the old paths, and the before and after numbers.

Status (2026-11-05):
- The server pipeline is deployed. Production revision `7ff546b4` includes it.
- The web client is on `main` and ships through Vercel.
- The desktop client needs a desktop release.

## 1. Sources and surfaces

| Surface | Before | Where |
|---|---|---|
| Desktop notification, chat (DM, mention, followed thread reply, keyword, everything mode) | Renderer, after a query refetch, then IPC `notify` to main | `apps/web/src/chat/use-chat-notifications.ts`, `notify-rules.ts`, `notify.ts`; `apps/desktop/src/main/index.ts` `notify` |
| Browser notification, chat | Same hook, `new Notification` in the page | same |
| Reminders (Later) | Renderer `setInterval` every 15 s over the cached Later list. Native if allowed, otherwise a toast | `apps/web/src/chat/use-later-reminders.ts` |
| In-app toast | Reminder fallback only | `chat-toasts.tsx` `showChatReminder` |
| Desktop notification, mail ("N new emails need a reply") | Renderer diff of `counts.needs_reply`, only while the mail sidebar or calendar is mounted and the window is unfocused | `apps/web/src/lib/desktop/use-desktop-attention.ts` |
| Dock badge | Renderer sums the cached sidebar rows and inbox counts after each query success, then IPC `setBadge` | `lib/use-desktop-badge.ts`, `lib/desktop-badge.ts` |
| Unread badges in the sidebar and tabs | Server SQL at read time (`sidebar-unread.ts`), refetched after hints | `chat-feed.ts` `staleKeys` |
| Activity tab | Server query at read time (`activity.ts`), refetched after hints | `activityQuery` |
| Sounds | None of our own. macOS plays the system sound for native notifications | — |
| Calendar | No notifications. `calendar.changed` only refetches | `use-mail-events.ts` |
| Mail | No per-message notifications. Only the needs-reply count alert above | — |

Settings that exist:
- In `chat-saved.ts` `ChatPreferences`: `desktopNotifications`, `notifyAbout` (`all`, `mentions` or `nothing`), `threadReplies`, `keywords` and `showPreview`.
- Per conversation: mute (`chat_membership.muted`).
- DND: `chat_presence.dnd_until`, set from Slack or from the pause menu.
- `vipsWhilePaused` and `dndWhileOpen` are stored but nothing reads them, and there is no VIP list.

## 2. Paths, hop by hop (before)

### Slack message to desktop notification

1. **Provider to us.**
   - Production: Slack Events API to `routes/webhooks/slack.ts`.
   - Socket mode is off in production and in the stack. Local dev forces it off, via `SLACK_SOCKET_MODE` in `packages/slack/src/config.ts`.
2. **Ingest.**
   - `ChatIngest.receive` (`packages/chat-sync/src/services/ingest/ingest.ts`) verifies, dedupes on the delivery id, seals, and enqueues a `ChatIngest` job.
   - Nothing is applied inline.
3. **Queue.**
   - SQS FIFO, group `chat:<workspaceId>`, so the jobs for a workspace run one at a time and in order.
   - Long poll of 20 s in production (1 s in the stack). A long poll returns as soon as a message lands, so it adds no delay when the queue is idle.
   - 10 polling loops with batch 1 are shared with mail hydrate, calendar and history. A busy worker holds live chat behind other work.
   - History jobs have their own group (`:history`), so they do not block live messages in the same workspace.
4. **Worker.**
   - `ChatSync.handle` → `processSealed` → `process`.
   - It fetches unknown conversations from Slack inline.
   - It then calls `ChatStore.apply(..., { live: true })`, which writes rows and `appendChatEvents` (`chat_events` row + `pg_notify('chat_events')` in the same transaction).
5. **Fan-out.**
   - `ChatHintsLive` LISTENs through the shared retrying listener (`packages/db/src/listen.ts`, 1 s retry, `Resync` on reconnect) into a sliding `PubSub` of 1024.
6. **SSE.**
   - `/v1/chat/events` (`http/hint-stream.ts`) groups signals in a **250 ms window** (`groupedWithin`) and keeps the latest per key.
   - Pings every 5 s, with a session check every 5th ping.
   - The frame carries only `{workspaceId, seq}`.
7. **Renderer, hint.**
   - `connectChatEvents` (`chat-event-stream.ts`) runs **only while `/chat` is mounted** (`ChatPage` → `useChatEvents`).
   - On a hint it calls `GET /v1/chat/events/list?after=` (round trip 1), then invalidates `messages(conv)`, `sidebar` and `activity`.
8. **Renderer, refetch.**
   - TanStack refetches only *active* queries.
   - `activityQuery(workspace, tab)` (round trip 2) runs four SQL sources and hydrates up to 50 messages.
   - The open conversation's messages refetch as well.
9. **Renderer, decision.**
   - `useChatNotifications` subscribes to the query cache.
   - On each `success` it rebuilds candidates from the activity page or a messages page and runs `noticesFor`: prefs, mute, own, focused place, `since` mount time, and a `seen` set.
10. **IPC.**
    - `bridge.invoke("notify", {title, body, path})` goes to main, which shows `new Notification`.
    - The id is dropped, so main does no tagging or dedupe.

Reconnect:
- The browser `EventSource` reconnects 3 s after a server close (`retry: 3000`).
- After an error close it uses `connectEventStream`'s exponential backoff from 1 s to 30 s.
- On reopen it refreshes the whole workspace.
- There is **no client-side silence watchdog**. A half-open TCP connection after sleep waits for the OS to notice.

### Reminder

- `useLaterReminders` ticks every 15 s, and only while `/chat` is mounted.
- Each tick reads the cached `laterQuery(in_progress)` and fires those whose `remindAt <= now` and which aren't in a localStorage "fired" set.
- In a hidden window, Chromium throttles the timer. After 5 hidden minutes, chained timers run at most once a minute.

### Mail needs-reply alert

The chain:
1. Gmail push or pull.
2. `NotifyMailbox` enqueues `Sync` (FIFO group `accountId`).
3. The history sync calls `appendEvents` + `pg_notify`.
4. `MailHints` sends SSE `/v1/mail/events`.
5. The renderer invalidates `["mail"]`.
6. The inbox page refetches.
7. The AI classification later moves `counts.needs_reply`.
8. `useDesktopAttention` diffs the count and calls `notify`.

It runs only while the mail sidebar or calendar is mounted, and only on desktop.

### Where decisions were spelled out

1. `notify-rules.ts` `noticesFor`: prefs, mute, own, deleted, focused, since, seen.
2. `use-later-reminders.ts`: pref plus permission, then native or toast.
3. `use-desktop-attention.ts`: count went up and the window isn't focused.
4. `desktop/main/index.ts` `notify`: hidden QA mode.
5. `activity.ts` (server): what counts as a DM, mention or reply. The client rules then depended on whichever activity *tab* was open.

Duplicated or inconsistent logic:
- "Is this mine" lived in both `activity.ts` (`live()`) and `notify-rules.ts` (`authoredBy`).
- Reasons were re-derived from activity kinds on the client.
- Three separate "show a notification" call sites, each with its own dedupe: a `seen` ref, a localStorage set, and none at all.
- DND was shown in the UI but never enforced.

## 3. Why notifications were late

Each suspect, checked against the code and the benchmark (numbers in §4):

| Suspect | Finding |
|---|---|
| Route-bound | **Confirmed, the main cause.** Chat events, chat notifications and reminders only ran while `/chat` was mounted. On Email, Calendar or Files a DM never notified: 0 of 20 in the benchmark. `since` reset on return, so missed messages never notified later either. |
| Activity tab filters candidates | **Confirmed by reading the code.** With the Activity tab on "Mentions", DMs were not candidates unless that DM's messages query was active. With "everything" mode, only open or cached conversations could notify. |
| Notifications fired from the renderer only after a query refetch | **Confirmed but small.** The hint, `/events/list` and `/activity` round trips add about 110 ms p50 and 160 ms p95 on the stack. It matters more against a loaded production API, because the activity query runs four SQL sources and hydrates 50 messages per hint per client. |
| Renderer timer throttling when hidden | **Not reproducible on Linux/xvfb.** Hidden and minimized windows measured the same as unfocused. macOS adds window occlusion and App Nap, which this machine cannot show. The chat path itself used no timers (`notifyManager` uses `queueMicrotask`), but reminder ticks did. The new path does not run in the renderer at all. |
| Event stream reconnecting / sleep | **Code finding, not measured.** There was no client silence watchdog and nothing listened for `powerMonitor`. After a real sleep, a half-open socket waits for TCP to give up, possibly minutes. A real sleep can't be simulated here. The new feed reconnects after 15 s without bytes (the server pings every 5 s), and at once on resume or unlock. |
| Polling instead of push | Chat was push end to end. Reminders polled in the renderer. |
| Worker off or job delay | **Strong timing evidence on the macOS Devbox: the workspace lock.** Every `ChatStore.apply` takes `SELECT … FOR NO KEY UPDATE` on the workspace row (`chat-store.ts:170`) and holds it for the whole transaction. While a `ChatHistoryStep` backfill ran (15:00:52 to 15:04:37), live DMs took 6.2 to 8.6 s from post to commit. Right after it finished, they took 30 ms. History has its own FIFO group, so the queue isn't the blocker; the row lock is the likely one (not yet traced at the lock level). In production, imports and backfills run all the time, so this is the likeliest server-side cause of multi-second delays. Not changed here (see Follow-ups). |
| Batching or backoff | 250 ms hint coalescing on `/v1/chat/events` (the old path paid it, the new stream does not). Client reconnect backoff went up to 30 s from 1 s. The new feed starts at 100 ms. |

Stack finding:
- The hermetic stack's Slack fake never delivered Events API webhooks. The server only saw messages through sweeps, so live-message tests silently measured polling. Fixed in `stack.sh` and `stack-slack-fake.ts`.
- The stack's moto SQS ran 16 threads under more than 24 open long polls (MAIL 10, AI 10+, OUTBOX 4). Sends queued behind them, which added p95 2.5 s to provider → commit. Raised to 64 in `scripts/e2e/moto-server.py`.
- Production SQS has no such cap, so these numbers use the fixed stack. The capped run: unfocused p50 771 / p95 2625 ms, hidden 1065 / 2628 ms.

## 4. Measurements

Benchmark: `apps/desktop/e2e/specs/23-notification-latency.spec.ts` with `apps/desktop/e2e/notification-hops.ts`.

Setup:
- Hermetic stack with the Slack fake (`E2E_SLACK_PORT=3091`), Electron under xvfb.
- Bob posts a DM to Alice through the fake's control API.
- "Shown" is the moment main calls `Notification.prototype.show`.

Hops:
- **providerToIngest**: the fake posts, then the `chat_events` row commits. This is webhook, SQS and worker.
- **ingestToShown**: the commit, then `show()`.
- For the old path, the renderer leg is split using CDP network timings: hint frame, then `/events/list`, then `/activity`.

Scenarios:
- **unfocused**: window visible, not focused, on `/chat`.
- **hidden**: `BrowserWindow.hide()`.
- **minimized**.
- **woken**: `powerMonitor` suspend then resume before every sample.
- **elsewhere**: unfocused and on the Email screen.

Run: `E2E_SLACK_PORT=3091 E2E_NOTIFY_LABEL=<label> bun run test:e2e:desktop 23-notification-latency.spec.ts`. Results land in `apps/desktop/e2e/test-results/notification-latency/`. `E2E_NOTIFY_BUDGET=off` records without asserting the p95 < 1 s budget.

Both runs: 20 samples per scenario, same harness and stack. "Before" is the base commit `839cc848` with only the benchmark copied in; "after" is this change.

Total, Slack post to notification shown, ms (p50 / p95 / p99), shown out of sent:

| Scenario | Before | After |
|---|---|---|
| unfocused | 152 / 195 / 300 (20/20) | 110 / 135 / 142 (20/20) |
| hidden | 161 / 209 / 212 (20/20) | 98 / 125 / 130 (20/20) |
| minimized | 148 / 213 / 216 (20/20) | 100 / 132 / 144 (20/20) |
| woken | 142 / 188 / 198 (20/20) | 209 / 341 / 375 (20/20) |
| elsewhere | — (0/20) | 94 / 110 / 175 (20/20) |

Per hop, ms (p50 / p95 / p99):

| Scenario | Hop | Before | After |
|---|---|---|---|
| unfocused | providerToIngest | 38 / 53 / 72 | 40 / 60 / 68 |
| unfocused | ingestToShown | 116 / 161 / 228 | 64 / 87 / 88 |
| unfocused | ingestToRendererHint | 28 / 41 / 42 | — |
| unfocused | hintToEventList | 20 / 31 / 44 | — |
| unfocused | eventListToActivity | 57 / 97 / 149 | — |
| unfocused | activityToShown | 5 / 17 / 18 | — |
| hidden | providerToIngest | 37 / 57 / 59 | 36 / 50 / 55 |
| hidden | ingestToShown | 124 / 155 / 157 | 62 / 76 / 83 |
| hidden | ingestToRendererHint | 32 / 44 / 51 | — |
| hidden | hintToEventList | 20 / 29 / 53 | — |
| hidden | eventListToActivity | 63 / 92 / 103 | — |
| hidden | activityToShown | 3 / 11 / 11 | — |
| minimized | providerToIngest | 34 / 56 / 58 | 37 / 56 / 57 |
| minimized | ingestToShown | 112 / 161 / 169 | 64 / 78 / 88 |
| minimized | ingestToRendererHint | 28 / 46 / 52 | — |
| minimized | hintToEventList | 22 / 28 / 31 | — |
| minimized | eventListToActivity | 57 / 93 / 108 | — |
| minimized | activityToShown | 5 / 11 / 11 | — |
| woken | providerToIngest | 34 / 47 / 59 | 43 / 87 / 252 |
| woken | ingestToShown | 112 / 141 / 149 | 163 / 195 / 254 |
| elsewhere | providerToIngest | — | 35 / 50 / 57 |
| elsewhere | ingestToShown | — | 55 / 78 / 118 |


How to read it:
- On the new path, the renderer hops don't exist. The server sends the finished notice and main shows it.
- "woken" forces a reconnect right before every sample (`powerMonitor` resume), so "after" includes opening a new stream. The old code ignored resume, so its "woken" equals "unfocused".
- p95 is under 1 s in every scenario, and the benchmark asserts it unless `E2E_NOTIFY_BUDGET=off`.

### macOS Devbox (real `Notification`, macOS window occlusion)

- Run: `node scripts/e2e/mac.ts --command "E2E_SERVICES=private E2E_DESKTOP_VISIBLE=1 E2E_SLACK_PORT=3091 E2E_NOTIFY_BUDGET=off … 23-notification-latency.spec.ts"`, 10 samples each.
- The first three scenarios ran during the history backfill above, so their post → commit hop is about 7 s in both runs. The comparable hop is commit → shown.

| Scenario | Commit → shown, before (p50 / p95) | Commit → shown, after (p50 / p95) | Shown, before → after |
|---|---|---|---|
| unfocused | 28 / 294 ms | 21 / 26 ms | 10/10 → 10/10 |
| hidden | 27 / 268 ms | 18 / 28 ms | 10/10 → 10/10 |
| minimized | 28 / 168 ms | 16 / 22 ms | 10/10 → 10/10 |
| woken | 39 / 79 ms | 89 / 109 ms (includes the forced reconnect) | 10/10 → 10/10 |
| elsewhere (Email screen) | never | 18 / 26 ms; post → shown 52 / 61 ms | 0/10 → 10/10 |

- On macOS the old renderer path had a 170–290 ms p95 tail, against 22–28 ms from main.
- The large win is still the screens that never notified before.

Not covered:
- A real macOS sleep with a half-open socket.
- App Nap on a physical Mac with the app in the background for minutes.
- The notification centre's own display timing.
- Real Slack Events API delivery: real Slack can't reach a cloud container, and the real-Slack OAuth step timed out here.

## 5. Design (built)

One typed event and one place for rules. The server decides; each surface only delivers.

```
Slack / Later                 server (packages/chat)                      clients
─────────────                 ──────────────────────                      ───────
ChatStore.apply ──► chat_events + NOTIFY ──► ChatHints (PubSub) ──┐
chat_later.remind_at ───────────────── 15 s tick ─────────────────┤
                                                                  ▼
                      Notices.stream(session, cursor)                                  desktop main: noticeFeed ─► native Notification
                        rules: notice-rules.ts (prefs, mute, DND, own, deleted, keywords)        (focus, dedupe) └► renderer toast
                        build: notice-build.ts (title, body, path)    ──► SSE /v1/notices/events
                        dedupe per stream, resume by Last-Event-ID                     web: noticeFeed ─► browser Notification / toast
```

- **Schema**:
  - `packages/schema/src/chat/notices/notice.ts` defines `Notice`: id, reason, title, body, path, place, delivery, at.
  - The same file has the wire frame, `noticeAction` (one delivery rule: shown, focused place, native allowed, reminder toast fallback), `rememberShown`, and the `NoticesApi` group.
- **Rules**:
  - `packages/chat/src/domain/notices/notice-rules.ts` is the only place a notify decision is made: off or nothing, DND, own, deleted, DM, mention, followed reply plus `threadReplies`, keywords, and everything-mode skipping muted.
  - `notice-build.ts` turns facts into `Notice`s for messages and reminders.
- **Producers**:
  - Chat messages (`message.upserted` events) and Later reminders are streams inside `Notices` (`services/notices.ts`, `notice-steps.ts`).
  - Message facts load in one pass (`repositories/notice-messages.ts`, `notice-lookups.ts`): mentions, followed threads, mute, names, titles.
  - Adding a producer means adding a step that returns `NoticeEnvelope`s.
- **Transport**:
  - `GET /v1/notices/events` (`apps/server/src/routes/chat/notices.ts`) carries full notices, so no client round trips.
  - There is no coalescing delay. The existing 5 s ping and session check are shared with the hint streams (`liveStream` in `http/hint-stream.ts`).
  - Each frame carries an opaque cursor: per-workspace seq, reminder watermark, and `since`. `Last-Event-ID` resumes after the last notice, without loss.
- **Client feed**:
  - `packages/schema/src/chat/notices/feed.ts` is one Effect `Stream` used by desktop main and the web.
  - It resumes from the last id, uses exponential backoff from 100 ms with a 30 s cap (reset on the first frame), and reconnects after 15 s of silence.
  - A wake signal reconnects at once: `powerMonitor` resume or unlock on desktop; `online`, `focus` or `pageshow` on web.
- **Desktop**:
  - `apps/desktop/src/main/notices.ts` subscribes in the main process, so it is unaffected by renderer throttling or the current route.
  - Dedupe is a persisted `notices-shown.json` (200 ids).
  - Notices for the conversation or thread in front of a focused window are skipped.
  - In-app (toast) notices go to the renderer over the `notice` desktop event.
  - Mail needs-reply alerts use the same `notify` path with a `Notice`.
- **Web**:
  - `apps/web/src/notices/use-notices.ts` is mounted in `_authed`, so it runs on every screen.
  - On desktop it only turns `notice` events into toasts.

Deleted:
- `use-chat-notifications.ts`, `use-later-reminders.ts`, `notify-rules.ts` (and its test) and `ChatAlerts`.
- The query-cache scan.
- The `since`/`seen` refs, the renderer reminder timer and the route-bound wiring.

Behaviour changes, all deliberate:
- Notifications work on every screen.
- DND (`dnd_until`) is now enforced.
- Everything mode covers all joined, unmuted conversations, not only the cached ones.
- DMs no longer depend on the Activity tab filter.
- The reminder toast title reads "Reminder: Bob" instead of "Bob".
- A reminder for a file-only message shows the file title.

## 6. Rollout

1. Server: `Notices`, `/v1/notices/events`, rules and tests. Additive; old clients ignore it.
2. Clients (web, desktop main, renderer) and deletion of the old path. Landed once step 1 was live in production. Against an older API the feed gets 404 and keeps retrying quietly.
3. Desktop release (pending).

## 7. Open product questions for Charlie

- Should mail notify per new message (or per "needs reply" thread), instead of only the count alert?
- Should calendar notify (invites, changes, starting soon)?
- Should reminders respect DND? They currently do not, which matches before.
- `vipsWhilePaused` and `dndWhileOpen` exist in preferences with no UI and no VIP list. Build them or drop them?

## 8. Follow-ups

- **Workspace lock (server ingest).**
  - Shorten what holds the workspace row during imports, or move the seq allocation to the end of `ChatStore.apply`, so live messages stop waiting behind history pages.
  - This needs care: the lock also orders merges. It belongs to the chat sync owner, with a spec showing live latency during a backfill.

- Move the mail needs-reply producer server-side. It is still a renderer diff today because it needs the AI inbox counts per hint.
- Move the dock badge to main, fed by a server count stream. It still sums renderer caches, so the chat part goes stale off `/chat`.
- Export Effect spans (no tracer layer exists today), so hop timings come from production traces and not only the benchmark.
- Real Slack validation, once the test session's OAuth step works from a cloud session again.

## Client claim handoff

The browser and desktop claim a notice only when they can show it. A confirmed dispatch is acknowledged; a known failure releases the claim, and an ambiguous result leaves the lease to expire. The API durably stores recent, unacknowledged offers so eligible clients can recover after reconnect or handoff, including legacy clients connected to the updated API.

A lease makes crash recovery possible, not exactly-once display. If a client shows a notice but its acknowledgment never reaches the API, a different device can display it again after the lease expires. Legacy clients do not send display acknowledgments. See the [Slack parity audit](../qa/slack-notification-parity-2026-12-03.md) for rollout and validation limits.
