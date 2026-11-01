# Object refs: @mention anything, open it in a side pane

## Goal

`@` any object (email thread, calendar event, file, Slack channel or message) from the chat composer, email composer, documents and agents. It renders as a live pill in Avazal and opens in one side pane from any screen. Someone reading the same message in plain Slack, Gmail or a Markdown export gets a normal link they can open.

## Three rules

1. **The raw URL is the reference.** We store and send plain URLs only, using the provider's link where one exists. There are no custom mention types, and Slack `Link`, email `<a href>` and Markdown `[title](url)` carry them unchanged.
2. **Avazal ids name objects inside Avazal.** The side pane, `/o/:id` and the client registry are keyed by prefixed id (`mthr_`, `cevt_`, `doc_`, `chcv_`). The prefix is the kind, so there's no separate kind field to keep in sync.
3. **One port per kind, used everywhere.** Each object kind implements one `ObjectKind` service. Resolving, searching and building share links all go through it, and pills, the pane, `/o/:id`, ⌘K and the `@` picker all read from the same registry.

## The URL that gets sent

| Kind | URL | How it resolves (indexes all exist) |
|---|---|---|
| Email | `https://mail.google.com/mail/u/0/#search/rfc822msgid:<Message-ID>` | `mail_messages.rfc822_lookup` |
| Email, legacy Gmail URL | `mail.google.com/…#<label>/<hex>` | `mail_threads.provider_thread_id`. The newer `FMfcg…` tokens can't be resolved, so they show as Unavailable. |
| Calendar event | `https://www.google.com/calendar/event?eid=b64url("<eventId> <organizerCalendar>")` | `(calendar_id, google_id)` unique index, with `calendar_id` limited to the viewer's calendars. Recurring instances fall back to `recurring_event_id`. |
| Slack channel or message | Permalink `https://<domain>.slack.com/archives/<C…>[/p<ts>][?thread_ts=]` | `(workspace_id, external_id)` unique index, with `workspace_id` limited to the viewer's workspaces |
| Slack file or canvas, Drive file | Provider URL | `document_bindings_remote_unique` |
| Avazal-only object | `https://www.avazal.com/o/<id>[?at=<ts>]` | Primary key |

- **Email uses Message-ID because it's global.** Each recipient opens it in their own Gmail, and each Avazal user resolves it to their own copy.
- **Slack links work across workspaces for free.** Slack `C…`, `D…` and `F…` ids are globally unique, so we need neither the domain nor a team lookup.
- **Old Avazal URLs still work.** Query URLs (`/?thread=`, `/calendar?event=`, `/chat?conversation=`, `/files?document=`) parse to the same Avazal id.
- **No migrations for resolution.** The only schema change in the whole plan is title `search_terms` on `calendar_events` and `file_nodes`, in Phase 2.

## Shared contract: `packages/schema/src/refs/`

### `ObjectRef`: what a URL points at

It comes from parsing only, with no database.

```ts
export const ObjectRef = Schema.Union(
  Schema.TaggedStruct("MailMessage", { rfc822Id: Schema.String }),
  Schema.TaggedStruct("MailThread", { threadId: Schema.String }),
  Schema.TaggedStruct("CalendarEvent", { eventId: Schema.String, calendarId: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct("ChatLink", { conversationId: ExternalId, ts: Schema.NullOr(Schema.String), threadTs: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct("RemoteFile", { provider: FileProvider, fileId: Schema.String }),
  Schema.TaggedStruct("Avazal", { id: ObjectId, at: Schema.NullOr(Schema.String) })
);
export type ObjectRef = typeof ObjectRef.Type;
```

- **`parseRef(url): Option<ObjectRef>`** is a pure function, a list of parsers with one file per provider:
  - `gmail.ts`
  - `google-calendar.ts`
  - `slack.ts`: extends the existing `parseSlackLink` with `/files/` and `/docs/` paths, and moves it in so there's one Slack parser
  - `google-drive.ts`
  - `avazal.ts`: `/o/` plus the old query routes
  
  Adding Teams, Notion or Linear later means adding one file.
- **`refKey(ref)`** gives a canonical branded string used for dedupe and cache keys.
- **`ObjectId`** is a union of branded prefixed ids. `kindOf(id)` reads the prefix.

### `ObjectSummary`: what a resolved object looks like to the viewer

There are four kinds, and every variant shares one base:

```ts
const Base = { id: ObjectId, url: Schema.String, title: Schema.String };
export const ObjectSummary = Schema.Union(
  Schema.TaggedStruct("MailThread", { ...Base, participants: Schema.Array(Person), lastAt: Schema.Date }),
  Schema.TaggedStruct("CalendarEvent", { ...Base, time: EventTime, meetingLink: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct("Document", { ...Base, source: DocumentSource }),
  Schema.TaggedStruct("Conversation", { ...Base, workspace: Schema.String, glyph: ConversationGlyph, message: Schema.NullOr(MessagePreview) })
);
```

- `url` is the shareable provider URL. Search results already include it, so the `@` picker inserts the link with no extra request.
- The same type serves as a search result, so there's no separate suggestion type.
- A resolve returns `Map<RefKey, ObjectSummary>`. Any key that's missing means Unavailable: the pill shows the provider's name (for example "Google Calendar event"), parsed from the URL, and opens the link externally. That never reveals whether the object exists for someone else.

### `RefsApi` (HttpApi)

There are two endpoints:
- `POST /v1/refs/resolve { urls ≤ 100 }` returns `Record<RefKey, ObjectSummary>`.
- `GET /v1/refs/search?q=&kinds=&limit=` returns `ObjectSummary[]`.

## Backend

### `packages/refs`

It depends only on `schema`, and its only job is fan-out.

```ts
export interface ObjectKindShape {
  readonly refs: ReadonlySet<ObjectRef["_tag"]>;
  readonly prefixes: ReadonlySet<IdPrefix>;
  readonly resolve: (viewer: Member, refs: NonEmptyReadonlyArray<ObjectRef>)
    => Effect.Effect<ReadonlyMap<RefKey, ObjectSummary>>;
  readonly search: (viewer: Member, query: SearchQuery, limit: number)
    => Effect.Effect<readonly ObjectSummary[]>;
}
export class ObjectKinds extends Context.Tag("@avazal/refs/ObjectKinds")<ObjectKinds, readonly ObjectKindShape[]>() {}
```

`ObjectRefs` is the service built on top of it.

- **`resolve(viewer, urls)`**
  1. Parse the URLs and dedupe them by `refKey`.
  2. Group the refs by kind and call each kind's `resolve` once, using `Effect.forEach(groups, …, { concurrency: "unbounded" })`.
  3. Merge the results.
  
  That makes one indexed SQL query and one batch of sealed rows opened per kind per call. It has `withSpan("ObjectRefs.resolve")` and `annotateLogs({ refs })`, and never logs URLs.
- **`search(viewer, query, kinds)`**
  - Calls every kind's `search` in parallel, each with `Effect.timeout("250 millis")` and `Effect.option`, so a slow kind drops out.
  - Ranks the merged results: exact title, then prefix, then recency.

Explicit batching is enough here, because every caller passes a whole list. We'll add `RequestResolver.makeBatched` only if independent concurrent callers turn up.

### Kind implementations

Each lives in its own package, so the dependency arrows point into `refs`.

| Package | Prefixes | Resolve | Search |
|---|---|---|---|
| `mail` / `ai` | `mthr` | `rfc822_lookup` / `provider_thread_id` / `id IN …`, scoped by `viewerAccountIds` | Existing `mail_messages.search_terms` (subject is already indexed) |
| `calendar` | `cevt` | `google_id` / `id IN …`, scoped to the viewer's calendars | New title `search_terms` on `calendar_events` (`sealed-calendar.ts` `search` config, GIN) |
| `chat` | `chcv` | `external_id` / `id IN …`, scoped by membership (`viewerOf`) | Existing chat directory search |
| `documents` | `doc` | Bindings / `id IN …`, scoped to the org, plus `DocumentSourceAccess` | New name `search_terms` on `file_nodes` |

- Each kind reuses its existing read query and viewer scope. A kind only adds a summary mapper and an `IN (…)` variant of that read, never a second copy of the access logic.
- `apps/server` builds `ObjectKinds` from the four Layers. A new kind is one Layer plus one line there.

### Server wiring

- **`RefsApi` handlers** are thin wrappers over `ObjectRefs`.
- **Inline summaries on reads.** One combinator in `apps/server`, `withRefs(read, urlsOf)`, runs a read, gathers the URLs in it and attaches `refs: Record<RefKey, ObjectSummary>`.
  - It's used on the chat message page, the mail thread read and the document read.
  - The domain packages never import `refs`. Pills render with their final titles on first paint, with no extra request and no layout shift.
  - URLs are gathered with the existing `linkUrls` in `chat/domain/link-tags.ts`, moved to `schema/refs` so mail, documents and `link-tags` share it.
- **Realtime** uses the existing hints (`calendar.changed`, chat conversation events) to invalidate `["ref", kind]` on the client. There are no new channels.

## Frontend

### `apps/web/src/objects/`

- **`object-kinds.tsx`** is a registry keyed by prefix: `{ icon, providerLabel, detail(summary), Pane: lazy(…), prefetch(qc, id), openFull(id) }`.
  - It replaces the closed `CrossLink` union.
  - Its entries feed the pill, the pane, ⌘K items and the `@` picker.
- **`useRefs(urls)`**
  - Seeds `["ref", kind, key]` from the read's `refs`.
  - Collects anything still missing for one frame, then sends a single `/v1/refs/resolve`.
  - Uses a 60s `staleTime`.
- **`ObjectPill`**
  - Has three states: resolved (live title), Unavailable (provider icon and name, opens externally) and plain URL (the existing favicon pill).
  - Replaces `CrossLinkPill`, `MessageLinkPill` and the URL branches in `link-inline.tsx`.
- **`ObjectPane`** is driven by a single `?pane=<id>[&at=<ts>]` param on the `_authed` layout and rendered by the shell's `SidePane.Layout` on every screen. Its bodies reuse existing pieces:
  - `EventPane` for events
  - the thread reader at pane density for email
  - `DocumentView` with `CanvasFrame` for files
  - the conversation view, focused on `at`, for chat
  
  Each pane has an "Open in …" button that calls `openFull`. Hovering or focusing a pill runs `prefetch`, the same way `MailLink` does.

### Deleted, because the registry and server resolve replace them

- `chat/cross-link.ts`, `chat-panes.ts` `linked`, `components/chat/linked-pane.tsx` and `cross-link-pill.tsx`
- `chat/chat-link-target.ts`, `chat/resolve-slack-link.ts` and `components/chat/message-link-pill.tsx`
  - `use-slack-links.ts` (the desktop Slack-link handler) switches to `ObjectRefs.resolve`, and `shared-message-link.tsx` reuses `ObjectPill`.
- The client-side title lookups in `use-cross-link-text.ts`

### One picker, three composers

`ObjectPicker` is one component shared by every composer.

- **Sources:**
  - `/v1/refs/search`, debounced to 120ms
  - recents from the existing `recent-places` store, with `RecentPlace` extended to every kind by its Avazal id
- **Output:** a `Link` with `url` set to `summary.url` and `text` set to `summary.title`.
- **Chat composer:** `@` shows members first, then objects. `ComposerToken` gains a `Link` variant so the inserted link renders as a pill.
- **Email composer:** inserts `<a href>`. The mail reader opens the pane when a body link parses, and leaves body styling alone.
- **Documents:** a Milkdown `@` plugin inserts `[title](url)`, and a link-mark node view renders `ObjectPill`. The Markdown stays plain, so canvases synced to Slack keep their links.
- **⌘K:** the same `/v1/refs/search` replaces the client-only mail and file place sources.

### Agents and brain

There are two tools: `refs.resolve(urls)` and `refs.search(q, kinds)`. Agents write plain URLs, which render the same way.

## Performance budget

- **Resolve:** p95 under 30ms for 50 URLs. That's one indexed query plus one sealed-open batch per kind, and no provider calls at render time.
- **Reads with `withRefs`:** at most one extra query per kind.
- **Search:** p95 under 150ms. Each kind is capped at 250ms and runs in parallel, and recents show instantly.
- **Layout:** no shift from pills or the pane. It's guarded by `10-layout-shift` plus a pill case.
- **Measure:** sealed-open cost per resolve, with `perf:pages`, in Phase 1.

## Built in Phase 0–1 (2026-11-01)

- `schema/refs`: `ObjectRef`, `ObjectId`, `ObjectSummary` (ids narrowed per kind), `parseRef` with five parsers, `refKey`, `richTextUrls`, `RefsApi.resolve`. Golden fixtures in `parse-ref.test.ts`. `parseSlackLink` now accepts Enterprise Grid domains.
- `packages/refs`: `objectKind(spec)` erases each kind's narrowed ref type behind one `owns` check, `ObjectKinds` list, `ObjectRefs.resolve`.
- Kinds live in each package's `repositories/` (the crypto import boundary): `mail-object-kind`, `calendar-object-kind` (on a new `CalendarEvents.matching`, which `detail` now uses), `chat-object-kind` (reuses `webLink`, extracted from `ChatLinks`), `document-object-kind` (bound Slack canvases need an active chat account in the workspace, plus membership when bound to a conversation).
- `withRefs` runs on the chat messages and replies reads only. Mail and document reads get it in Phase 3, when their bodies render pills.
- Web: `objects/` holds `ref-queries` (frame batcher, page seeding), `object-kinds` (registry), `ObjectPill`, `ObjectPane`, `?pane=` on `_authed`, mounted once in `AppPanel`. Conversations navigate to chat instead of opening a pane. Opening a chat thread or profile closes the object pane; an object pane closes the chat thread.
- Deviations from the plan above: no mail `participants` (title and date only), no recurring-series fallback for calendar links, no realtime invalidation yet (60s `staleTime`). `/o/:id` is `routes/_authed/o/$id.tsx`.

## Built in Phase 2 (2026-11-01)

- Each kind's `search` returns ids; `ObjectRefs.search` turns them into summaries through the same `resolve`, so no kind builds a summary twice. Kinds run in parallel with a 1 s cap each, ranked exact title, then title prefix, then each kind's own order.
- No migrations: mail uses the existing message `search_terms`; calendar matches titles of events from 60 days back to 120 days ahead, nearest first, one row per repeating title; chat and documents match titles of what the viewer can already see (the same query `resolve` uses).
- `GET /v1/refs/search?q=&limit=` (q of 2+ characters from the client).
- Chat composer: `@` adds an "Email, events and files" group under people, groups and channels (conversations stay in Channels). Choosing one inserts a `Link` token with the provider URL and title, so it sends as a plain titled link. Like other mentions, the query is one word.
- ⌘K: an "Email and events" group from the same search opens results in the side pane, skipping threads the inbox already lists. Files keep their own client source.
- Not yet: recents in the picker before typing, multi-word `@` queries.

## Built in Phase 3 (2026-11-01)

- Outgoing mail is plain text (no HTML part), so `@` in the new-email textarea and in reply drafts inserts `Title <url>`, which mail clients auto-link. An HTML body is a separate change.
- One picker (`objects/object-picker.tsx`, `useObjectPicker`) serves the email composer, reply drafts and the Milkdown editor: same search, rows, keys (↑↓ ↵ Tab Esc) and close-on-focus-leave. Chat keeps its own mixed menu, which already includes objects.
- Documents: `@` opens the picker at the caret and inserts a link mark, saved as plain `[Title](url)`.
- One click rule (`openObjectOnClick` + `useOpenObjectLink`) opens object links in the side pane (conversations go to chat) from HTML email bodies (same-origin frame listener), plain-text email, the document editor and the read-only document view. Modified clicks and other links behave as before.
- Not built: `withRefs` on mail and document reads (links stay links there, they just open in the app), pills inside email bodies and documents.

## Phases

0. **Contract.**
   - `schema/refs`: `ObjectRef`, `ObjectId`, `ObjectSummary`, `parseRef` with five parsers, `refKey` and `linkUrls`.
   - Golden URL fixtures:
     - Gmail: rfc822, hex and `FMfcg` URLs
     - Google Calendar: `eid` for single events and recurring instances
     - Slack: archives, client, `app_redirect`, files, docs and enterprise domains
     - Drive
     - Avazal: `/o/` and the old query URLs
1. **Resolve and pane.**
   - Backend: `packages/refs`, the four kinds' `resolve`, `/v1/refs/resolve` and `withRefs` on the three reads.
   - Frontend: `ObjectPill`, `?pane=` with `ObjectPane`, and a web route `routes/o.$id.tsx` that redirects to the full view.
   - Delete the files listed above.
2. **Search and `@`.** Title `search_terms` on events and files, each kind's `search`, `/v1/refs/search`, `ObjectPicker` in the chat composer, and ⌘K.
3. **Email and documents.** The picker in the email composer, link interception in the reader, and the Milkdown `@` plugin with its node view.
4. **Agents.** The two tools.
5. **Later, only once needed:**
   - `object_mentions` (an HMAC of `refKey`, plus the source and time) for "Mentioned in" and frecency
   - Slack `link_shared` + `chat.unfurl` for `/o/` links
   - Teams parsers

## Risks

- **Gmail account:** `u/0` opens the recipient's default Google account. If that's the wrong account, Gmail shows no results. Email links also only help Gmail users, which is acceptable for email-to-email mentions.
- **Calendar access:** an `eid` built from the organizer's calendar opens for invited guests, and Google blocks everyone else. That's correct.
- **The mail reader's own day pane** (`ReaderSidePane`) stays for scheduling. When `?pane=` is set, the object pane takes the slot.
