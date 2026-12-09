# Inbox spec

Source: Paper file "Avazal · Ledger" (`01M8Z6DZS7FB74MRE855AEDH5M`), page "Inbox" (`p-6-1`), boards 15 to 15h, and 02h on the same page for the chain aside. They replace 14a′ (`PMO-2`) and 14a (`MHV-2`), now on "Inbox · superseded". The plan is [docs/ledger/inbox.md](../ledger/inbox.md). The board changes first, then this spec, then the code.

| Board | Node | Shows |
|---|---|---|
| 15 · Inbox · Reply | `T3K-1` | The page: list and a Reply item. Parity board, `e2e/ledger/paper/13-inbox.tsx` |
| 15a · Inbox · Tell | `TJL-1` | Globex: "#1187 is live, tell Maya", cause is the Vercel deploy |
| 15b · Inbox · Decide | `U55-1` | "Dan asked you to review #1192", Open on GitHub |
| 15c · Inbox · Waiting | `UFH-1` | Halcyon, waiting on ENG-415, "Comes back when ENG-415 ships" |
| 15d · Inbox · No longer linked | `UPQ-1` | "No longer linked to ENG-409", the unlink as cause |
| 15e · Inbox · Answered by a teammate | `UYY-1` | "Dan answered" as cause, the item resolved in place |
| 15f · Inbox · Empty | `V9O-1` | "Nothing needs you" |
| 15g · Inbox · Loading | `VK9-1` | Skeleton list, empty detail |
| 15h · Inbox · footer, read-only | `VNQ-1` | The five exit lines with their open button |
| 02h · Chain · Waiting | `TV1-1` | The chain aside with its Waiting section |

Decisions the boards carry:

- Read-only toward sources. No reply box: the detail ends in the exit line and one brand button, **Open in Slack** or **Open on GitHub** (`item.openUrl`), ⌘↵. The reply in the source resolves the item.
- The normal dashboard sidebar, with Inbox first and the Needs you count in `ink-subtle`. No tabs under the Inbox header.
- Active work is grouped into Now, Next and Later; work cleared today is in a separate disclosure.
- Titles are the ask's own words. Amber (`attention`) only for @mentions. No mono dates anywhere, including the chain timeline. One GitHub example per list.
- List rows and detail content share the 20px inset (`pl-5`) of their headers.

## Shell

The D1 sidebar (`LR7-0`) unchanged except the first row: inbox glyph, "Inbox", the `inbox.counts` Needs you number (12/16 medium, `tnum`, `ink-subtle`), hidden at zero. The page sits in the panel like every dashboard page.

## List (400px)

The sidebar list follows Paper [E2·H1 · Plain labels, no dot](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/Pb2H), frame `dB814` in “Charlie 2”. This supersedes the sidebar list in boards 15–15h; the detail and chain aside still follow the original boards.

The panel uses 8px side padding plus 12px inside each row. The header has a plain 15/20 semibold Inbox title and a 14px tune glyph. Now and Next use plain 13/16 labels with no dots or counts. The first tier header is 28px high; the others add 20px above. Later and Cleared today use trailing chevrons and start collapsed unless the selected item is inside. Cleared today uses a 32px header.

Active rows are 61px, with a 10px radius and a selected fill only. An 18px actor avatar with its source badge, or a source glyph, leads the row. The title and age use 13/20 medium and 12/20 regular respectively. Below them is one muted 12/16 reason sentence; both text lines truncate. No row status dot.

| Cause | Phrase |
|---|---|
| `asked` (Reply) | Maya asked you |
| `asked` (Decide) | Dan asked you to review #1192 |
| `finished`, `live` | #1187 is live, tell Maya |
| `finished`, `rollingOut` | #1187 fixed, rolling out, tell Maya |
| `finished`, `wontShip` | ENG-409 won't ship, tell Maya |
| `reopened` | ENG-409 reopened, tell Maya |
| `unlinked` | No longer linked to ENG-409 |
| `resolved`, `teammate` | Dan answered |
| `resolved`, `withdrawn` | Maya withdrew |
| `finished` on a Reply (Done, §2.3 row 6) | ENG-409 shipped |
| Waiting | Waiting on ENG-415 (`item.chain.key`) |

## Detail

- **Header** (52px): place icon and name, chevron, thread title; clock (snooze menu) and copy link icon buttons, divider, **Done** with an `E` key.
- **Tabs** (36px): Activity, Thread N, Linked N, Files N (hidden at zero), divider, chain chips (24px `alpha-4`, source icon and key), **+**. The tab underline is 1.5px `ink`.
- **Heading** (760px column, 28px from the tabs): 18px avatar and "Maya asked you in # support · 4m ago" (`ink-faint`, name `ink`), the title 20/28 semibold, then one 13/18 `ink-muted` line that explains the stage: how it started, "You answered, then it waited on ENG-409", "No longer linked to ENG-409, so it needs your answer again", "Dan answered in # support, so it left your inbox".
- **Timeline**: day dividers (12/16 medium `ink-faint` and a `border-subtle` rule), 23px ringed markers on a 1px `border` rail, actor 13/20 medium, time on the right 12/16 `tnum` `ink-subtle`. A collapsed run is "Show 6 more" with its summary. The ask is the last line, its marker ringed in `edge`, its text 15/23 with the mention in `attention`.
- **Footer** (56px, `border-subtle` top): a 14px glyph, the exit line 13/18 `ink-faint`, then the open button. The glyph is a target while the item is open and a check once it has left.

| Exit | Line |
|---|---|
| `replyOrShip` | Leaves your inbox when you reply in # support or ENG-412 ships |
| `reply` | Leaves your inbox when you reply in # eng |
| `tell` | Leaves your inbox when you tell Maya in # support |
| `comesBack` | Comes back when ENG-415 ships |
| `review` | Leaves your inbox when you review #1192 |
| Done (no exit) | Left your inbox when Dan answered in # support |

When the open item resolves (15e), it stays in place, muted, until the selection moves; the counts drop at once.

## States

- **Empty (15f)**: `EmptyState variant="art"` in the list column, a 28px ringed tile with the inbox glyph in `ink-subtle`, "Nothing needs you" 15/20 semibold. No action. The detail is blank.
- **Loading (15g)**: `SkeletonScope` over five real rows under "Next" (no count), `alpha-4` bars. The detail is blank until an item is open.

## Chain aside, Waiting (02h)

Under Linked, the same section header: label `ink-faint`, count `ink-subtle`. One 32px row per `WaitingRow`: 16px avatar of the asker, "Maya asked Charlie" 13/18 medium, the stage on the right in `ink-faint`. Names and stage only, never the ask's text. Needs you rows first, then Waiting.

| Stage | Label |
|---|---|
| `needsYou`, `shownAs` `reply` | Needs reply |
| `needsYou`, `shownAs` `decide` | Needs review |
| `needsYou`, `shownAs` `tell` | Needs telling |
| `waiting` | Answered (the board's label; the plan names none) |

Linked now shows its count too, so both use one header.

## Composition

| Part | Reuses | New |
|---|---|---|
| Sidebar, Inbox row and count | `AppSidebar`, `NavLink`, `BOARDS` in `dashboard-pages.ts` | `inboxGlyph` in `components/icon/glyphs/nav-glyphs.ts` |
| Page frame, list and detail split | `Panel`, `PanelSplit`, `PanelHeader` | |
| Group header | The label and count header of `chain-group.tsx` | |
| Row | | `InboxRow` |
| Row avatar | `PersonAvatar` 16, `Icon` | `InboxAvatar`: the person, or a 16px `chip` tile with the cause glyph (`IconTile` is 20px and ringed). It replaces the plan's `SourceIcon` corner, since the place icon sits on the line |
| Detail header, Done | `PanelCrumbHeader`, `IconButton`, `Button` (`components/controls/button.tsx`) on `raised-surface.ts`, `Kbd` from `@avazal/ui` | |
| Tabs and chain chips | | `InboxTabs` (no other tab strip has counts and chips) |
| Heading | `PersonAvatar`, the `chain-heading.tsx` type scale | |
| Timeline, rail, markers, day dividers, Show N more | `chain-timeline.tsx`, `chain-rail.tsx`, `chain-event-line.tsx` | `features/timeline`, extracted from them in I4.1 (plan §7.1), with day groups, the collapsed run and mention segments |
| Pull request card | The card in `chain-event-detail.tsx` | |
| Footer | `Button variant="primary"` with `Kbd` | `InboxExitLine`, `InboxOpen` |
| Empty | `EmptyState variant="art"` as `chains-empty.tsx` | `InboxEmptyArt` |
| Loading | `SkeletonScope` as `chain-list-skeleton.tsx` | |
| Aside section header | The headers in `chain-sidebar.tsx`, `suggested-links.tsx`, `auto-joins.tsx` | `AsideSection`, extracted from them in I4.1 and shared by Linked, Waiting, suggestions and auto joins |
| Aside rows | `ChainLinkRow` layout with a leading slot | `ChainWaiting` |

## Data

| Board | Reads | Writes |
|---|---|---|
| Shell (all) | `inbox.counts` | |
| 15, 15a to 15e (list) | `inbox.list` `needsYou` and `waiting` | `inbox.seen` after one second open |
| 15, 15a to 15e (detail) | `inbox.get`, `work.get` for the chain | `inbox.mark` (Done E, snooze, not mine, not an ask), `inbox.unmark` (undo), `links.decide` `confirm` (**+**) |
| 15f | `inbox.list` empty in both groups | |
| 15g | `inbox.list` pending | |
| 15h | `inbox.get` (`item.exit`, `item.cause`, `item.openUrl`) | None: opens the source. Copy link is client-only |
| 02h | `work.get` `waiting` | |

## Parity

`13-inbox.tsx` is board 15, exported with `get_jsx`. It is registered in `e2e/ledger/boards.ts` at `/inbox?open=ask_01acmewebhookretriescharli`, so the mock seed (`api/mock/seed/asks.ts`) uses that id for the Acme ask. The parity spec fails until the page exists (I4).

## Gaps

- Parked: the list header filter button. `inbox.list` takes only a group.
- The pull request card's "Checks failing" / "Checks passing" comes from the latest `github.check_suite.completed` (`data.conclusion`) on the pull request's head. The suite carries no per-check count, so the boards say "Checks", not "1 check".
- Plan §8 asks for Halcyon to read "Reply to Ines about SSO". That is a written title, which §1.1 leaves for later; the board keeps Ines's words and shows "Waiting on ENG-415".
- The chain timeline drops its mono time column (02h). 02d and `chain-event-line.tsx` still use `font-mono` and change with the Timeline extraction.
- The Done button, its key cap and the ⌘↵ hint use raw alpha whites from the D-series header (`#FFFFFF0E`, `#FFFFFFA6`). Code maps them to `raised-surface.ts` and `primary-foreground` at 65%; no new tokens.
- 15e keeps a resolved item on screen until the selection moves. `inbox.get` must return Done asks to their addressee.
- Not drawn: the snooze menu, the not mine and not an ask marks, and the undo that `inbox.unmark` serves. They use the shared `Menu` and toast with no new look.
- Not drawn: the Done group (`inbox.list` `done`). The list shows Needs you and Waiting only; Done is Parked with the filter.
