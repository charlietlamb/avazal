# Slack import & sync — web-session tiered design

As of 2026-10-30. How Avazal imports a large Slack workspace (thousands of
messages per channel) fast, and stays in sync without missing anything. Grounded
in the current pipeline (`packages/chat-sync`, `packages/slack`, Socket Mode
ingest) and the rate-limit model in `packages/slack/src/transport/tiers.ts`.

## Goals and the hard constraint

- Usable first view in **< 1 minute** with a clear loading state.
- Everything imported eventually, **nothing missed**, deduplicated.
- Most recent first; deep history and threads fill in afterwards.

The constraint (benchmarked, `packages/slack/bench/slack-import-bench.ts`):
`conversations.history`/`replies` are **one shared per-workspace bucket**. For
non-Marketplace OAuth apps that bucket is **1 req/min × 15 msgs**, so even the
newest page of every channel takes `channels × 60s` (99 min for 100 channels).
Parallelising channels cannot help — they share the bucket. **The < 1 min usable
view is only reachable through the Slack web session (xoxc)**, which is the
transport the desktop connect bridge already captures. Deep history (millions of
messages) is minutes-to-hours on *any* transport and must be background, never
blocking.

## Architecture: where each piece runs

The web session (`d` cookie + xoxc token) lives on the user's device, in the
desktop `persist:slack` partition, and must stay there. So the fast path is
**desktop-driven**:

```
Desktop main process (web session)         Server (workers + Socket Mode)
  client.boot / client.counts  ─┐
  conversations.history (xoxc)  ─┼─ normalize ─▶ POST /v1/chat/import (batches)
  conversations.replies (lazy)  ─┘                 │ upsert by (channel, ts)
                                                    │ advance chat_sync_states
  (token never leaves device)                       ▼
                                           Socket Mode events  → realtime forward
                                           ChatReconcile       → gap recovery
                                           OAuth backfill      → fallback / backstop
```

- **Desktop import worker** (new): uses the web session to boot, fetch recent
  windows, and deepen history in the background; POSTs normalized message
  batches to the server. Idempotent (ts-keyed), resumable.
- **Server ingest** (new endpoint): accepts batches, upserts through the existing
  change pipeline (`ChatStore.apply`), advances per-channel high-water-marks.
- **Server realtime** (exists): Socket Mode / Events → `ChatIngest`. Keeps
  forward sync regardless of transport.
- **Server OAuth pipeline** (exists): reconcile + the import path for **web-only
  users** (slow) and a completeness backstop.

Web-only users (no desktop) get OAuth-speed import today; the fast path needs a
hosted/remote browser later. Flag this in onboarding rather than silently
missing the personal/fast experience.

## Data model

Per-channel sync state (extend `chat_sync_states`, keyed by workspace + channel):

| Field | Meaning |
| --- | --- |
| `latest_ts` | newest message we hold — the forward high-water-mark |
| `backfill_cursor` | how far back we've imported — the backward boundary |
| `last_read_ts` | the user's read marker (from counts) |
| `unread_count` | from counts; drives prioritisation |
| `phase` | `structure` → `hot` → `warm` → `deep_done` |
| `priority` | computed rank for the import queue |
| `source` | `websession` or `oauth` (which transport imported it) |

Messages upsert by `(conversationId, ts)` — `ts` is Slack's monotonic
per-channel id, so overlaps and re-fetches are safe.

## Import job graph (phases)

1. **Structure (1–2 bulk calls, ~2s).** `client.boot` + `client.counts` →
   create/attach conversations, members/prefs, and set `latest_ts`, `last_read`,
   `unread_count` per channel. The UI can now show every channel with unread
   badges. Fallback: `conversations.list` + `users.conversations` + `users.list`.
2. **Hot window (the < 1 min target).** For channels in priority order, fetch the
   newest ~50 messages via the web session, normalize, POST. User can open any
   ready channel immediately.
3. **Warm backfill (background, paced).** Page older history per channel,
   recent-first, to a target depth (e.g. 30 days or N messages), resumable via
   `backfill_cursor`. Minutes; non-blocking.
4. **Cold / lazy.** The long tail loads on scroll-back; **thread replies load on
   thread open** (never bulk — replies are the biggest budget sink).

The existing jobs map cleanly: `ChatWorkspaceSync` (structure), `ChatBackfill`/
`ChatHistoryStep` (hot+warm, already recent-first), `ChatFetchReplies` (lazy),
`ChatSyncRosters`/`ChatResolveMembers` (directory). Add the web-session source
and the phase/priority fields.

**Brain full-history** (every message as evidence) is a *separate* background
ingestion job with its own pace and target — it must never gate chat onboarding.

## Prioritisation

Rank channels for the hot window by, in order: open DMs/mpims → unread count →
recency (`latest_ts`) → explicitly starred/sections → membership. Process the
queue highest-first so the channels a user is likely to open are ready first.

## boot / counts

- `client.boot`: workspace structure — channels, DMs, groups, users, prefs,
  last-read per channel, and the latest message ts. One call bootstraps the
  whole sidebar.
- `client.counts`: per-channel unread + mention counts + latest ts — cheap, and
  the key to **change detection** (which channels moved since we last synced).
- Fallbacks if these are unavailable: `conversations.list`, `users.conversations`
  (membership), `users.list` (directory), `conversations.info`.

## Staying in sync — the high-water-mark method

One primitive — per-channel `latest_ts` — with three layers:

1. **Realtime forward (primary).** Socket Mode / Events: every new message, edit,
   delete and reaction arrives as an event → upsert by `(channel, ts)`. No
   polling. Advance `latest_ts`.
2. **Gap recovery.** Sockets drop and miss events. On reconnect and on an
   interval: `client.counts` → the set of **changed** channels → for each,
   `conversations.history oldest=latest_ts` to pull everything since the mark →
   advance. Only changed channels are touched, so it's cheap.
3. **Backward backfill.** The warm/cold job above, resumable via
   `backfill_cursor`, extended on demand when a user scrolls past the window.

## Completeness invariants ("nothing missed")

- **New messages:** events while connected + reconnect gap-fill off `latest_ts`.
- **Older messages:** backfill to target depth; beyond that, lazy on scroll.
- **Dedup:** `(channel, ts)` upsert makes overlap/replay safe.
- **Edits/deletes:** `message_changed` / `message_deleted` events while
  connected; a periodic deep reconcile (or the brain's full-history pass) catches
  mutations to old messages during downtime. *(Decide how strict: events-only is
  cheap; periodic deep reconcile is durable.)*

## Loading state / UX

Maps to `apps/web/src/chat/workspace/workspace-state.ts` (connecting → syncing(%) → live).
Show structure + unread badges immediately; stream hot windows so rows flip
`waiting → ready`; a quiet "syncing history" indicator for warm backfill; a
subtle "fully synced" when deep completes. Never a single blocking spinner.

## Pacing, failure, resume

- Honor per-method buckets even on the web session (it has limits too); hot work
  preempts warm. Backpressure when the ingest endpoint is behind.
- Every phase is resumable from its cursor; batches are idempotent; crash
  recovery re-reads `chat_sync_states`, not message history.

## Privacy / security

The web session stays on device (desktop partition). Only normalized messages —
never the `d` cookie or xoxc token — cross to the server, exactly like the
followed-threads import. Reuse the sealed/KMS model for stored content.

## Built (2026-10-30)

- **Server is the cursor owner.** `GET /v1/chat/workspaces/:id/messages/import`
  returns the per-channel plan (`fresh`/`partial`/`complete`, `before` cursor,
  forward mark). Desktop backfill batches advance the same `chat_sync_states`
  cursor the OAuth backfill uses, so either transport resumes the other.
- **History depth** is per workspace (`chat_workspaces.history_days`: 30, 90,
  365 or all; default 90), picked in the sync card at connect and editable from
  the workspace menu (Message history). The effective cutoff is the shallower of
  the depth and Slack's plan retention. A channel stopped by the cutoff keeps its
  boundary token with `backfill_completed_at` set; deepening reopens those.
- **Desktop worker** (`apps/desktop/src/main/slack/import/import.ts`): long-lived Effect
  service with an urgent priority queue (user focus → newest page per channel →
  forward gap-fill) and a background queue (older pages, round-robin, so all
  channels fill evenly). Three lanes take only urgent work, two take urgent first
  then background, so a user request is served within one page. Refresh (plan +
  `client.counts`) runs on connect, startup and every 5 minutes; a signed-out
  workspace is skipped until reconnect.
- **Scroll-up priority:** when a channel's view reaches the oldest stored
  message and the server reports it still importing, the web asks the desktop
  (`importSlackHistory`) to fetch that channel's next page first, plus one page of
  prefetch, then loads it. Opening a channel the import has not reached does the
  same immediately.
- **Threads:** a thread page reports `missingReplies` when stored replies are
  fewer than the reply count; the web asks the desktop (`importSlackThread`) to
  import all replies, then refetches.
- **Loading state:** sidebar strip "Loading recent messages · x/y" (fast), then a
  quiet "Importing history · x/y" until every channel completes. The channel top
  edge shows "Importing older messages from Slack…", the real intro only once
  history is complete, and "Messages before {date} weren't imported · Import
  more" at the depth cutoff. An expired Slack web session shows a reconnect card.
- Web-only users stay on the OAuth path for now (decision).

## Open decisions

- Web-only users: accept OAuth-speed import now, or wait for a hosted browser?
- Mutation strictness: events-only vs periodic deep reconcile.
- Deep-history target: decided — user-picked per workspace (default 90 days).
- Marketplace approval (Tier 3) as a server-side fast-ish fallback for web users.
