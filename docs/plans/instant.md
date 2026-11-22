# Instant plan

Every interaction in Avazal paints from data already on the device, in the frame after the input. Navigation, Cmd K, mentions, pickers, space switches, j/k, sends and reactions never wait on the network. The network only reconciles. A skeleton appears only for something the device has never seen.

Decisions (Charlie, 2026-11-02):

- **Engine.** Evolve TanStack Query. No TanStack DB (1.0 RC), no external sync engine (Zero and Electric sync Postgres rows, and ours are sealed).
- **Device cache.** Desktop and web both persist the decrypted cache, encrypted at rest with a per-user device key, wiped on sign-out.
- **Events carry data.** Realtime events carry the opened entity, and the client patches it in. No refetch per event.
- **First slice.** Cmd K and mentions.

## Where the time goes today

From the 2026-11-02 survey of `origin/main` (1cee13ca).

| Interaction | What happens | Wait |
|---|---|---|
| Cold start, web and desktop | Empty cache. `get-session`, then `/v1/access`, in sequence, then render, then inbox fetch (`lib/get-session.ts:65-70`) | 2 to 3 round trips before rows |
| Switch chat conversation | `ChatLink` preload returns early; `messagesQuery` starts on render (`use-chat-data.ts:103`); placeholder messages dropped (`:133`) | Skeleton per switch |
| Switch to Calendar or Chat space | No loader, no stale time on calendar (`calendar-queries.ts:16-38`) | Fetch on mount |
| Any chat event | Id-only hint, then fetch events, then invalidate lists; `member/org/emoji/file.changed` invalidate the whole workspace (`chat-feed.ts:47-50`) | 2 round trips, list refetch |
| Any mail event | Invalidate all of `["mail"]`, `["labels"]` and calendar (`use-mail-events.ts`) | Every inbox page refetches |
| Cmd K first open | Sources enable only when open (`command-menu-state.ts:89`) | Results fill in and reshuffle |
| Cmd K, All tab | `GET /v1/refs/search` per keystroke | Network per key |
| Composer `@` | `members?query=` and refs search per keystroke; fallback is DM counterparts only | Thin list, then network |
| Editor and email `@` | refs search per keystroke | Network per key |
| Mail To/Cc | `contacts/search` per keystroke; Enter waits for non-placeholder data | Enter lags typing |
| Canvas open | Editor hidden up to 3 s behind `CanvasSkeleton` (`document-view.tsx:20-51`) | Up to 3 s |
| Code blocks | Highlighter loads on first block | Plain, then coloured |
| Files rail preload | Re-runs `warmDocuments` on every preload (`files.tsx:7-23`) | Network churn |

Structural causes:

1. No persisted cache, so every launch starts empty.
2. No shared entity cache. The same person, channel, thread or event lives inside many list payloads.
3. No shared freshness policy. Stale times are 15 s, 30 s, 60 s, 5 min or none, chosen per module.
4. Routes don't declare their data. Only `/chat` (first load only) and `/files` have loaders, so hover and keyboard preloads have nothing to fetch.
5. Events are hints, so the client refetches what the server already knew.
6. People, channels and objects are found four different ways, ranked by seven matchers and drawn by four row renderers.

## The model

Five pieces, one owner each. Everything else is a consumer.

```
apps/web/src/data/
  policy.ts        Freshness policies
  define-query.ts  defineQuery: the only way to make a query
  entities.ts      Ref-keyed entity cache, seeding, patching
  mutate.ts        optimisticMutation: the only optimistic helper
  persist.ts       Encrypted persister and boot hydrate
  warm.ts          Idle warm queue
  preload.ts       preload(target) over router.preloadRoute
apps/web/src/search/
  directory.ts     People, channels, groups, contacts replicas
  object-index.ts  Local index over every cached object
  use-search.ts    Local results now, server backfill below
  frecency.ts      Recents and frequency boost
packages/schema/src/match.ts   rank(query, fields), the one matcher
```

### 1. Freshness policy

Three policies. Every query names one. No other `staleTime`, `gcTime` or `refetchOnWindowFocus` appears in the app.

| Policy | staleTime | gcTime | Focus refetch | Persisted | Used for |
|---|---|---|---|---|---|
| `streamed` | Infinity | 7 days | no | yes | Anything a realtime event keeps fresh: messages, sidebar, inbox pages, threads, calendar window, directory, documents |
| `polled(ms)` | ms | 1 day | yes | yes | Data with no event yet: postmaster, sending health |
| `volatile` | 0 | 5 min | yes | no | Search backfill, session-bound checks |

A `streamed` query is never refetched because time passed. It refetches on resync (cursor gap or reconnect), and only for the affected keys.

### 2. defineQuery

```ts
export const threadQuery = defineQuery({
  key: (threadId: ThreadId) => ["mail", "thread", threadId],
  policy: "streamed",
  fetch: (threadId) => mailApi.thread(threadId),
  entities: (thread) => [thread, ...thread.participants],
  placeholder: (threadId) => entity(threadRef(threadId)),
});
```

- `key` is the only place the key is built. The inline keys in `use-file-text.ts:16` and `use-document-publish.ts:29` move into their domain modules, and `canvas-document-query.ts:22` uses `workspaceKey`.
- `entities` seeds the entity cache from every response, so any list makes its rows available to every detail view and picker.
- `placeholder` lets a detail view paint from the entity the moment it is opened. This generalises mail's `cachedRow`, and drops the explicit placeholder removal in `use-chat-data.ts:133`.
- It returns plain `queryOptions`, so `useQuery`, `ensureQueryData`, loaders and prefetch keep working unchanged.

### 3. Entity cache

`["entity", refKey]` holds one canonical copy of each person, channel, conversation, thread row, message, event and document, keyed by the existing object-ref keys (`objects/ref-queries.ts`). `seedRefs`, `seedFound`, `membersById` and the member resolver fold into it.

- `seedEntities(values)` runs from `defineQuery.entities` and from events.
- `patchEntity(ref, fn)` updates the entity and every list page that holds it. List patchers per list shape stay in their domain, as `message-cache.ts` and `inbox-edits.ts` do today, registered once with the entity kind.
- `useEntity(ref)` is the read side for rows, cards, pills and mention chips.

### 4. Writes

`optimisticMutation({ mutationFn, patch, entities })` does cancel, snapshot, patch, rollback and seed in one place. It replaces the local helper in `message-mutations.ts:88-125`, `threadActionMutation` and the hand-written `onMutate` blocks in the 14 other mutation hooks. Settle does not invalidate: the server's response, and later its event, patch the entity.

### 5. Events carry data

The server feed changes from hints to patches:

- **Chat.** `message.upserted { message }`, `message.deleted { ref }`, `reactions.changed { messageId, reactions }`, `thread.changed { root, replyCount, latest }`, `conversation.changed { conversation }`, `read.changed { conversationId, lastRead, unread }`, `member.changed { member }`, `emoji.changed { emoji }`, `file.changed { file }`, `sidebar.changed { sections }`.
- **Mail.** `thread.upserted { row }` (inbox row shape, with the tabs it belongs to), `thread.removed { threadId }`, `labels.changed { labels }`.
- **Calendar.** `event.upserted { event }`, `event.removed { eventId }`.
- **Contacts.** `contact.upserted { contact }`.

The client folds each event with `patchEntity`. Invalidation is reserved for `resync`, which happens on a cursor gap or a reconnect, and then only for the keys named by the events it missed. `chat-feed.ts` `staleKeys` becomes `applyChatEvents`. The SSE stays one connection per domain. Events are opened on the server inside the requesting user's scope, exactly as the read endpoints do today, so no new data leaves the server.

### 6. Device cache

`persistQueryClient` with an async storage persister over IndexedDB. Only `streamed` and `polled` queries are written (`shouldDehydrateQuery` reads the policy).

- **Encryption at rest.** One AES-GCM key per user per device.
  - **Desktop.** The key is generated in the main process and wrapped with `safeStorage`. The renderer gets a non-extractable `CryptoKey` over the preload bridge.
  - **Web.** A non-extractable WebCrypto key is stored in IndexedDB beside the data. This stops casual reads of the files on disk, not a script running in the page.
- **Buster.** `userId` plus a hash of `packages/schema/src` and the device-cache code, computed at build (`VITE_CACHE_VERSION`). A schema change drops the cache instead of reviving old shapes; a deploy that leaves both alone keeps it.
- **Layout.** One sealed entry per query, `cache:<user>:<queryHash>`, plus a manifest at `cache:<user>`. Each entry's key is bound as AES-GCM additional data, so entries can't be swapped. A save re-seals only queries whose `dataUpdatedAt` moved and deletes entries for removed queries in the same transaction.
- **Wipe.** Sign-out, user switch and a 7-day idle TTL delete the key and the store. `avazal:tabs:v1` and `avazal:recent-places:v1` move into the same store, so one wipe covers everything.
- **Never persisted.** Tokens, the session, Slack cookies and `volatile` queries.
- **Boot.** Restore runs before the first render, and the router waits on it (`PersistQueryClientProvider` `onSuccess` resumes paused mutations). A persisted query paints instantly and then reconciles through the event cursor stored alongside it: the client asks the feed for everything since that cursor, rather than refetching lists.
- `docs/plans/encryption.md` gets a "Device cache" section that records this threat model.

### 7. Boot

- `GET /v1/boot` returns session, access, workspaces, providers and the feed cursors in one call. It replaces the `get-session` then `/v1/access` sequence.
- `_authed` `beforeLoad` reads the persisted boot result and revalidates in the background. A revoked session redirects on the background result.
- Desktop shows the window from the persisted cache; the `rowsMs` budget drops from 780 to 400.

### 8. Routes declare their data, everything preloads through the router

- Every route gets a `loader` that calls `ensureQueryData` for exactly the queries its screen reads. This includes the conversation's messages, the thread, the calendar week, the document and the settings section. Components keep `useQuery` with the same options, so there is one source for "what this screen needs".
- `preload(target)` takes an app path or a ref and calls `router.preloadRoute`. It is the only prefetch call in the app. `mail-prefetch.ts`, `use-canvas-warmup.ts`'s document half, `file-tree-row.tsx` and `MailLink`'s handler collapse into it.
- One `AppLink` replaces `MailLink`, `ChatLink` and the plain tab `Link`s. It uses intent preload and `preload="viewport"` for rail spaces and tabs.
- Triggers:
  - **Hover and focus:** links and rows.
  - **Viewport:** rail spaces and the tab strip.
  - **Keyboard cursor:** j/k preloads the cursor row plus the next two in the direction of travel. Opening thread *n* preloads *n+1*.
  - **Cmd K:** the highlighted result.
  - **Mention hover:** the mentioned object.
  - **Idle:** the warm queue.
- Router sets `defaultPreloadStaleTime` to Infinity, because the policies own freshness. `scrollRestoration` is on.
- `/files` loads `documentsQuery` only. Per-document warming moves into the warm queue.

### 9. Warm queue

`warm.ts` is a priority queue with concurrency 2. It runs after first paint, at `requestIdleCallback`, and pauses during navigation and typing.

1. All route chunks, the rich editor, the source editor and the highlighter. On desktop they come from local disk, so they all load.
2. The directory for every workspace, and contacts.
3. The first page of every inbox tab, drafts and scheduled.
4. Messages for unread, pinned and recently opened conversations, top 20.
5. The calendar for the current week and next week.
6. The document list and recently opened documents.

Each item is a `preload(target)` call. The queue has no fetching logic of its own.

The canvas editor's 3 s patience goes away because the editor chunk is always warm before a canvas opens.

### 10. Search: one local index, server as backfill

- **Directory.** `GET /v1/chat/workspaces/:id/directory` returns every person, channel (joined and not), group and conversation in compact form, under policy `streamed`, patched by `member.changed`, `conversation.changed` and `membership.changed`. Contacts get the same treatment per mailbox owner. This retires `memberSearchQuery`, `peopleDirectoryQuery(q)`, `channelDirectoryQuery(q)` and `contacts/search` as per-keystroke calls.
- **Object index.** `object-index.ts` subscribes to the QueryCache and keeps an in-memory token index over every entity. That covers inbox rows, calendar events in the cached window, documents, chat files, conversations, people and channels. It updates incrementally on each cache event. It is exposed through `useSyncExternalStore`, with no effect.
- **One matcher.** `rank(query, fields)` lives in `packages/schema/src/match.ts`. It does word-AND matching, ranks label start, then word start, then anywhere, and returns highlight spans. It replaces the seven matchers, `menuScore`, `labelRank`, `matchSpan`, `rank`, `includesText`, both `matchesMember` and `closeness`, on the client and the server.
- **Frecency.** Recently and frequently opened items boost the rank while you type, not just on an empty query. It is stored in the device cache.
- **`useSearch({ query, kinds, limit })`** returns local results synchronously on every keystroke. When local results are fewer than `limit`, it also asks `/v1/refs/search` after 120 ms. Server results are appended under the local ones, de-duplicated by ref, and never reorder what is already on screen.
- **Consumers:** Cmd K, the composer `@`, the editor and email `@`, new-message recipients, mail To/Cc, the In and From filters, the member picker and Browse channels all call `useSearch` with different `kinds`.
- **One renderer.** `<ResultRow refKey>` draws people, channels, threads, events and files the same way in every surface. It replaces `picker-results.tsx`, `command-menu-results.tsx`, `suggestions/*-suggestion.tsx` and the search rows.
- **Cmd K** sources stop gating on `wanted`. The index is always live, so opening the menu is a render, not a fetch.
- **Server `refs/search`** stops loading 180 days of events and every document per call. It uses the blind index for calendar and documents as mail does, and drops conversations, which the client already throws away.

## Budgets

These are measured on the production build and enforced by the perf suite.

| Interaction | Budget |
|---|---|
| Any navigation to something with a cached entity: input to paint | 1 frame from cache, 50 ms max |
| Cmd K open to results | 16 ms |
| Keystroke to local results (Cmd K, `@`, pickers) | 16 ms |
| Navigation to something seen before | 0 skeleton frames |
| Incoming chat message to paint | Event arrival + 1 frame |
| Desktop cold start to rows (from device cache) | 400 ms |
| Web cold start to rows (from device cache) | 600 ms |
| Network requests per keystroke in Cmd K or `@` | 0 when local results fill the list |

## PRs

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

### IN-0: Measure

- [ ] Extend `apps/web/scripts/perf/pages.ts` with these scenarios: chat conversation switch, chat space switch, calendar week switch, canvas open, Cmd K open, Cmd K keystroke, composer `@` keystroke, and mail To keystroke. Measure input `event.timeStamp` to the next paint that contains the result, plus skeleton frames seen and requests fired per interaction.
- [ ] Add `perf.yml`, which runs `perf:pages`, the desktop startup bench and `13-perf-budgets` nightly and on demand, and posts medians.
- [x] Record the baseline in this file.

Not done yet: canvas open, mail To keystroke and calendar week switch have no seeded data in the e2e stack (no documents, no contacts, no calendar grant for the dev test org), so `pages.ts` reports them as "not seeded". `perf.yml` runs `perf:pages` and `13-perf-budgets`; the desktop startup bench needs a display and is left out.

**Baseline** (2026-11-02, `84ff673030bc990002e6c36beaa629a721d531f4`, production build on the local e2e stack, Playwright Chromium, 1440×900, `PERF_RUNS=5` medians). Input to paint is the input event's `timeStamp` to the first paint whose frame contains the target. Skeleton frames count frames after the input that show `[data-skeleton], [aria-busy=true], .animate-pulse`.

| Load | ready ms | TTFB | FCP | LCP | CLS (max) | JS kB | requests |
|---|---|---|---|---|---|---|---|
| cold inbox | 322.5 | 14.7 | 172 | 344 | 0 | 837.8 | 151 |
| cold inbox waiting | 287.1 | 28.6 | 200 | 300 | 0 | 837.8 | 150 |
| cold chat | 471.4 | 18.3 | 392 | 488 | 0 | 837.8 | 171 |
| cold settings/profile | 201 | 28.9 | 200 | 208 | 0 | 845.9 | 150 |
| cold settings/members | 338.3 | 25.4 | 196 | 196 | 0 | 846.7 | 150 |
| warm inbox | 272 | 16.6 | 124 | 288 | 0 | 0 | 152 |
| warm inbox waiting | 174.6 | 15.7 | 112 | 180 | 0 | 0 | 150 |
| warm chat | 311.3 | 24 | 236 | 316 | 0 | 0 | 171 |
| warm settings/profile | 113.4 | 20.3 | 116 | 120 | 0 | 0 | 150 |
| warm settings/members | 190.7 | 14.6 | 100 | 100 | 0 | 0 | 150 |

| Interaction | input→paint ms (median) | max | skeleton frames | requests | CLS (max) |
|---|---|---|---|---|---|
| inbox → waiting tab | 17.6 | 54.2 | 0 | 0 | 0 |
| waiting → needs reply tab | 20.5 | 35.3 | 0 | 0 | 0 |
| inbox → open thread | 17.5 | 68.2 | 0 | 1 | 0.0028 |
| settings profile → members | 33.2 | 38.4 | 0 | 5 | 0 |
| settings → inbox (rail) | 133.5 | 181.7 | 0 | 12 | 0 |
| chat space switch (rail) | 54.7 | 76.4 | 0 | 31 | 0 |
| chat conversation switch (first visit) | 63.3 | 226.6 | 0 | 9 | 0.0171 |
| chat conversation switch (seen before) | 29.5 | 50.2 | 0 | 2 | 0.0166 |
| Cmd K open → results | 24.7 | 27.4 | 0 | 0 | 0 |
| Cmd K keystroke → results | 25.8 | 30.2 | 0 | 0 | 0 |
| composer `@` keystroke → suggestions (`@` then `m`) | 31.5 | 42.6 | 0 | 2 | 0 |
| canvas open | not seeded | | | | |
| mail To keystroke | not seeded | | | | |
| calendar week switch | not seeded | | | | |

**Verify.**
- Unit: none.
- Live: one nightly run green with the table posted.
- Perf: the baseline is recorded here.

### IN-1: Data kernel

- [x] Add `policy.ts` and `mutate.ts`. As built, policies are constants spread into `queryOptions`, which keeps TanStack typing intact, so there is no `defineQuery` wrapper yet. The entity cache moves to IN-3, where events patch entities.
- [x] Move chat, mail and calendar queries onto the policies, and chat and mail optimistic mutations onto `optimisticMutation`. Behaviour stays the same except for freshness policy.
- [ ] A lint rule (biome `noRestrictedImports` or a grep test) bans `queryOptions(`, `staleTime` and `onMutate` outside `apps/web/src/data`. Blocked until settings, documents, tasks and the other domains move onto the policies (55 `staleTime` sites left).

**Verify.**
- Unit: patch and rollback, seeding, placeholder.
- Live: the chat and mail e2e suites stay green.
- Perf: IN-0 numbers are no worse.

### IN-2: Cmd K and mentions

- [x] Add `match.ts` (`packages/schema`), `search/object-index.ts` and `useObjectSearch`. The index is derived from the query cache (inbox pages, the calendar window, the document list), so no second copy is kept. The directory reuses the existing people, channel and usergroup endpoints as full lists under `STREAMED`, with no new endpoint.
  - [ ] `frecency.ts` and a shared `ResultRow`.
- [x] Move Cmd K, composer `@`, editor and email `@`, new-message, mail To/Cc, the From filter, the directory tabs, the member picker and Browse channels onto local search. Cmd K still fetches only once the menu is open, and renders whatever is already cached. Loading it in the background moves to the IN-5 warm queue, because loading it before the menu opens fired API calls (and error toasts) on dev preview routes that have no API.
- [x] Delete the replaced matchers and queries: `menuScore`, `includesText`, the composer `rank`, `memberSearchQuery` and `fetchMembers`. The row components remain until `ResultRow` lands.
- [ ] Improve server `refs/search` for calendar and documents.

**Verify.**
- Unit: `rank` ordering and spans, index updates on cache events, backfill never reorders.
- Live: with the network throttled to 2 s, typing in Cmd K and `@` shows directory and cached results on every keystroke.
- Perf: keystroke-to-results stays within 16 ms with 5,000 people and 20,000 cached objects.

### IN-3: Events carry data

- [ ] Server: give chat, mail, calendar and contacts events their payloads, with schema in `packages/schema`.
- [ ] Client: add `applyChatEvents`, `applyMailEvents` and `applyCalendarEvents` built on `patchEntity`. Invalidation runs only on resync.
- [ ] Remove the whole-workspace invalidations.

**Verify.**
- Unit: each event folds into the right lists and entities.
- Live: a message sent from Slack paints with no follow-up request, checked in the network log.
- Perf: requests per incoming event drop to 0.

### IN-4: Device cache and boot

- [ ] Add `persist.ts` with the desktop `safeStorage` key bridge and the web WebCrypto key.
- [ ] Add a buster, the TTL, a wipe on sign-out and user switch, and move tabs and recents into the store.
- [ ] Add `/v1/boot` and a persisted boot result. `_authed` revalidates in the background.
- [ ] Add a "Device cache" section to `encryption.md`.

**Verify.**
- Unit: buster, wipe and policy filter.
- Live: with the network blocked after boot, the app relaunches and shows the inbox, chat and calendar. After sign-out the store is empty.
- Perf: desktop rows within 400 ms, web within 600 ms.

### IN-5: Routes, preload and warm queue

- [x] Chat slice (2026-11-02, `a55731ad`):
  - The chat loader preloads the target conversation on hover and on every navigation: messages, detail, pins, bookmarks and members.
  - The first chat visit warms the 12 likeliest conversations at idle, ordered by mentions, then unread, then most recent.
  - The editor and highlighter chunks warm at idle, and the first canvas warms without the 1.5 s dwell.
  - A first-visit conversation switch now makes 3 requests, all images or the Slack canvas check, against 9 before, and none are data. Medians across two runs: first visit 46 and 70 ms (baseline 63), seen before 26 and 34 ms (baseline 30). Localhost timings swing by about ±30 ms between runs; the request counts are deterministic.
- [ ] Give every route a loader that declares its queries. Add `AppLink` and `preload()`, the keyboard look-ahead, Cmd K highlight preload and the warm queue.
- [ ] Remove the canvas editor patience timer and the Files re-warm.
- [ ] Every detail query gets a `placeholder`.

**Verify.**
- Unit: warm queue priority and pause.
- Live: walking every route and tab from a warm cache shows 0 skeleton frames.
- Perf: every navigation in IN-0 stays within budget.

### IN-6: Every channel opens instantly

Goal: any channel in the sidebar paints its newest page in the frame after the click, on first visit, after a reload and offline. Slack webhooks keep the database current; the device only ever reads Avazal's database, never Slack, on this path.

How it fits together:

1. **Preload from the database.** `POST /v1/chat/workspaces/:id/pages` (`ChatReads.pages`) returns the newest page for up to 40 conversations at once, through the same viewer check as `/messages`. Unknown or foreign ids are dropped, not errors.
2. **Keep it synced.** `keepPagesSynced` runs on the first chat visit and after every sidebar fetch. It asks for the 200 likeliest channels (mentions, unread, recent) whose cached page is missing or older than the sidebar's `latestMessageAt`, and forgets cached pages for channels that left the sidebar. The sidebar re-checks every 5 minutes on top of the event stream.
3. **Live changes.** Pushed messages patch the open page (`withArrived`). Deletes now blank the message in every cached copy as the event lands, so the next save drops the text from disk. An expired event cursor sends `resync`, which refetches everything.
4. **Device.** Per-query encrypted entries (Device cache above), so 200 channel pages cost one seal each when they change, not one large blob every 2 seconds.

Done (2026-11-20):
- [x] Batch endpoint, client sync, per-query device entries, schema-hash buster, delete propagation.

**Verify.**
- Unit: which channels load, forgetting channels you lost, per-entry save, restore and swapped-entry refusal, delete propagation.
- Integration: the batch matches `/messages`, skips unknown ids, returns nothing to another user, and rejects more than 40 ids.
- e2e `48-chat-instant-channels`: every sidebar channel opens with no `/messages` request, then again after a reload with `/messages` and `/pages` cut. Hermetic stack, 15 channels: 33 to 94 ms per switch in session, 33 to 76 ms after reload. Budget 300 ms.

Next:
- [ ] Event catch-up from the persisted cursor instead of a full refetch after a reload.
- [ ] Purge a channel from disk the moment `conversation.removed` or a membership loss arrives, not on the next sidebar fetch.
- [ ] Apply workspace retention (`historyDays`) to cached pages, and a "Don't keep data on this device" choice.

Order: IN-0, then IN-1, then IN-2 and IN-3 in parallel, then IN-4, then IN-5. IN-2 delivers the first visible win on its own. IN-4 depends on IN-1's policies to decide what to persist.

## Open questions

- **Directory size.** Workspaces above about 20,000 people. The compact directory is about 100 bytes per person, so 2 MB. Above that, page the directory and lean on backfill.
- **Web device cache on shared machines.** A "Don't keep data on this device" choice at sign-in turns persistence off.
- **Encrypted mail bodies in the warm queue.** Warm only rows by default, and bodies for the first 20 unread.
