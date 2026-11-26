# Connect, sync, empty, loading and errors spec

Source: Paper file "Charlie 2", page "Avazal run", section 10, row 10 boards (y=16800): Sync + disconnected cards (104, 105, 106); Errors + empty states (107, 108); Skeletons (109). 110 (the `/dev/chat` harness) is tooling and has no board. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. The sidebar side of connect and sync is R17 1–4 (`sidebar-spec.md`).

Decisions the boards carry:

- Two blocks for everything empty or broken: the list empty state (`EmptyState variant="list"`) and the quiet failure row (the `DialogFailure` look plus a 30px line "Try again"). No red body text, no other empty or error looks.
- Conversation not found is an empty state (pane variant), not a failure.
- Cold conversation and thread history use a quiet “Loading messages…” status while preserving their header and composer. Cached history remains visible. Earlier history uses a compact load control, with loading feedback only during a request. These corrections are recorded on [Paper board 110](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-H-0) (`2CQG-0`, Runtime behavior corrections); board 109 now points to that transition contract.
- Other loading renders the real layout over placeholder data (`SkeletonScope`); `alpha-4` bars, no shimmer, no spinners in lists. Spinners only for work you started (sending, uploading, syncing).

## Connect, sync, disconnected (104–106)

R17 1–4 (row 2) are the source of truth for these moments in the full app: the sidebar head (Connect Slack, Waiting for Slack…), placeholder rows, the sync strip, the sidebar disconnected card, the reconnect composer notice, and the main-area ConnectState for Not connected and Connecting. The row 10 board only adds the main-area blocks R17 doesn't draw, in the same language: `ChatArt` (132 × 96), a 340px left-aligned block, title 13 / 20 medium `ink`, copy 13 / 20 `ink-muted`, 32px buttons (radius 8).

| State | Main area |
|---|---|
| Not switched on | The R17 · 1 block without the button: "Connecting a Slack workspace isn't switched on yet. Email and Calendar work as usual." |
| First sync (default view) | "Syncing Autumn", rate-limit copy, the sync strip's 3px `ink` bar + percent, a ringed list of channels (Ready + `success` check / Waiting), "You can start using Avazal now.", free-plan note when `plan === "free"`. |
| Disconnected (default view) | "Slack is disconnected", "Access to Autumn was revoked. Channels and DMs stop updating until you reconnect.", three lines of what still works, Reconnect (brand) and Remove workspace (line → Disconnect confirm, 99). |

`SyncCard` and `DisconnectedCard` move from `EmptyState variant="card"` to this block layout so they match `ConnectState`.

## Errors (107)

| Case | Look | Copy |
|---|---|---|
| Workspaces failed (whole area) | Failure row + Try again, centred | "Couldn't load your workspaces" / reason |
| Tab or list failed | Failure row + Try again | "Couldn't load Launch tracker" / "Slack didn't answer in time. Your other tabs still work." |
| Search failed | Failure row + Try again | "Search isn't working" / reason |
| Conversation not found | Pane empty state | "Conversation not found" / "It may have been archived, or you're no longer a member." |

`InlineError` ("Couldn't load {subject}. {title}.") moves onto the failure row.

Gaps (5 November 2026, built without a board): a conversation, thread, activity, threads, drafts, scheduled or sent load that keeps failing shows its failure row from the first failed attempt and keeps it while background retries, reconnects and reopenings refetch, until data arrives (`useSettledFailure`, `apps/web/src/chat/data/query-failure.ts`). Before, each refetch put the view back on "Loading messages…", so a failing endpoint never showed the row. No new look or copy; board 107 needs no redraw.

## Empty states (108)

`EmptyState variant="list"`, centred in the list body: `EmptyState.Art` (Paper "Empty states · premium · round 1", E3: a 132×96 stack of message cards with a 22px `art-accent` badge holding the state glyph; `tone="missing"` draws a dashed front card with no rows for no-match, filtered and unavailable states), title 15 / 20 semibold `ink`, body 13 / 18 `ink-faint`. Copy (from code where it exists): You're all caught up; No threads yet; No drafts ("Start typing in any conversation and Avazal keeps the draft here."); Nothing scheduled ("Messages you schedule in Avazal wait here until they send."); Nothing sent yet ("Messages you send show up here, newest first."); No pinned messages ("Pin a message from its More menu to keep it here."); No one matches / No channels match ("Try another name or clear a filter."); No results ("Try different words, or remove a filter."); Search your workspace ("Find messages, files, people and channels. Esc closes search."). Surface-off states use the surface variant (section 4, board 42).

## Skeletons (109)

Cold stream and thread use the board 110 loading status. Skeletons remain for home lists (36px `List.Row` with fixed lanes and the group label bar), sidebar (three nav rows, "Channels" in `ink-ghost`, four rows: 84, 64, 96 / 70, 92, 58, 80px bars), directory cards, profile pane. Placeholder data: `saved-placeholders.ts`, `surface-placeholders.ts`, `directory-placeholders.ts`, `placeholderProfile`.

## Composition

| Block | Built from | Where |
|---|---|---|
| Not switched on, Connect, Finish in your browser | `EmptyState variant="connect"` with `EmptyState.Icon` (`ChatArt`), `EmptyState.Content`, `EmptyState.Title`, `EmptyState.Description`, `EmptyState.Actions` | `chat/connect-card.tsx`, `chat/connecting-screen.tsx` |
| First sync | `EmptyState variant="connect"`; under the copy `SyncBar` (`chat/sync-bar.tsx`, shared with `sidebar-sync-strip.tsx`) + 12 / 16 `ink-faint` percent, a `List density="card"` (inset `border` ring, `border-subtle` dividers) of 34px `List.Row`s (`List.Lane` "#", `List.Text`, `List.Meta` Ready / Waiting, `List.Lane` check) ending in "You can start using Avazal now.", the 12 / 16 `ink-faint` free-plan note | `chat/sync-card.tsx` |
| Disconnected | `EmptyState variant="connect"`; three 13 / 20 `·` notes, `EmptyState.Actions` with Reconnect (`brand`) and Remove workspace (`line`), 32px `rounded-md` | `chat/disconnected-card.tsx` |
| Failure row | `Notice variant="failure"` with `Notice.Icon` (warning circle by default), `Notice.Body`, `Notice.Title`, `Notice.Text` and an optional `Notice.Action` (30px `hairline-chip`) | `errors/inline-error.tsx` (mail lists, settings, chat workspaces), `chat/tabs/list-tab.tsx`, `chat/search/search-screen.tsx`; the dialog failure line (row 8) reuses it without an action |
| Not found | `EmptyState variant="pane"` | `chat/chat-main.tsx` |
| Empty lists | `EmptyState variant="list"` (or `List.Empty` inside a list) with `EmptyState.Art` and a Phosphor glyph per state (`ListEmpty` in `components/chat/home/list-empty.tsx`) | home screens, directory, search |
| Skeletons | `SkeletonScope` over the real tree with placeholder data; `skeleton-text` / `skeleton-block` paint one flat `alpha-4`, text bars are half a line tall | `chat/placeholders.ts` (`PLACEHOLDER_CONVERSATION`), `conversation-header-skeleton.tsx`, `sidebar-placeholder.tsx` |

Dev states: `/dev/chat?state=unavailable|empty|connecting|syncing|disconnected|error|loading|paging|backfilling`.

## Data

| State | Source |
|---|---|
| Connect, sync, disconnected | `GET /v1/chat/workspaces` (status, `sync.backfilled / sync.conversations`, plan), `GET /v1/chat/providers` (connectable); connect and reconnect start the Slack OAuth link; Remove workspace `DEL /v1/chat/accounts/:accountId`. |
| Errors | The failing query; Try again refetches it. |
| Empty | The list's own query returning nothing. |
| Skeletons | The list's own query pending. |

Gaps (5 November 2026, no board yet): a failed connect or reconnect link start in the browser (`POST` link ticket) shows the shared error toast for its status (sign in again on 401, rate limit on 429, the server's copy on 5xx) instead of "Something went wrong"; R17 needs the failed-start toast drawn.

Gaps (5 November 2026, built without a board): Files document loading. Opening a document renders `DocumentLoading` (`apps/web/src/documents/document/document-loading.tsx`): the real 44px document header (breadcrumb from the file tree, "Opening…" in the status slot, the header buttons, all inert) over the 660px document column holding `CanvasSkeleton`, so the header, its buttons and the column keep their boxes when the document arrives. Version history renders five placeholder rows in `SkeletonScope` inside a fixed 320px list, and a version preview renders placeholder Markdown in `SkeletonScope` inside its fixed 45vh reader box with the footer in place. A failed history or version load is `DialogFrame.Failure` ("Couldn't load version history" / "Try again in a moment.", "Couldn't load this version" / "Close and try again."). Checked by `apps/web/e2e/design-specs/document-loading.spec.ts` (box parity and zero layout shift). Board 109 (Skeletons) needs the document, history and version preview skeletons drawn.

## Phase B plan

1. Failure row component (shared with `DialogFailure`) with an optional action; move `InlineError`, list-tab and search failures onto it.
2. Check every list empty state uses `EmptyState variant="list"` with the copy above; fill in any missing descriptions.
3. Check skeletons against the board (no spinners in lists, sidebar bar widths).
4. Gate: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`.
