# New tab · premium plan

Historical exploration only. The header and recent cards were removed; the [shell spec](shell-nav-spec.md#new-tab-on-launch) describes the shipped search-first design. The observations, board comparisons and rejected directions below are retained for future design work, not as an implementation plan.

Source: Paper file "avazal premium", page "New tab · premium · round 1" (boards N1–N4). Draft for review, 21 November 2026. Replaces the New tab rows in `multi-pane-spec.md` and `shell-nav-spec.md` once a direction is approved.

Brief: keep the content minimal (search and recent places only); try different amounts of personality.

## What feels off today

- **Cards compete with the search.** Six 140px preview cards outweigh the one thing a new tab is for, and their previews are mostly empty fallbacks.
- **No lanes.** Badges, meta and times float at different x positions, so nothing lines up across cards.
- **Old surfaces.** `fill-card` and `shadow-card` predate the premium pass; in-flow content no longer casts a shadow.

## Boards

| Board | Personality | Layout |
|---|---|---|
| N1 · Quiet | None. Linear and Cursor. | 600px column 136px from the top: 44px search field, then "Recent" and six 36px rows. |
| N2 · Warm | A 20/28 greeting ("Good afternoon, Charlie") and the date. | N1 with the greeting above the search field. |
| N3 · Cards | Visual memory of where you were. | 720px column: search field, then "Jump back in" as a 3×2 grid of 132px cards (96px preview, 36px footer). |
| N4 · Palette | The command menu is the page. | The ⌘K palette drawn open in place, 640px: 52px input band, "Recent" as the default rows, keys footer. |

## Decision at the time (superseded)

N3 · Cards, built. The header is the shared `HomeHeader` with its bottom rule, like every other screen; the content stays in the centred 720px column.

## Title

Paper page "New tab · title · round 1", T1 chosen. A greeting sits 28px above the search field: 32/36 `font-strong` `ink`, `tracking-heading`, centred and balanced over two lines if it ever wraps. It is absolutely placed above the field, so the field never moves.

- **Copy** is one list in `greeting/greetings.ts`: 14 short, second-person questions ending with the first name ("Where we headed, Charlie?"). Without a name the ", {name}" part is dropped ("Where we headed?"). No time-of-day variants.
- **Rotation**: each blank tab id gets one random greeting the first time it shows and keeps it for its lifetime (re-renders, resizes, theme changes and reopening the same tab keep it). The next new tab never repeats the previous greeting.
- **Motion**: the greeting is a child of the search, so it is carried by the search's `sheet` lift when ⌘K opens it. It enters with `ENTER_MOTION` on `reveal` plus a 6px rise, fades out on `exit` while the search is open, and fades back in on close. Reduced motion keeps the fade and drops the rise. It never overlaps the field or the results (`31-new-tab-background.spec.ts` samples every frame of open and close).

## Recommendation (before review)

N1, with N2's greeting as a preference later if wanted. A new tab exists to get somewhere, which the search and one list do best; cards (N3) cost twice the height for previews most places can't fill. N4 is the most distinctive, but it makes the page look like a modal with nothing behind it.

## Shared decisions

- **Recent row** is 36px, radius 8, 10px inset: 16px mark, title 13/18 500 `ink`, one line of context 13/18 `ink-faint` that truncates, a 20px count lane and a 64px right-aligned tabular time lane in `ink-subtle`. Empty lanes keep their width so times line up.
- **Context line** per place: chat shows the latest message ("Priya: new inbox layout, thoughts?"), documents the open task count, mail the sender and snippet, Todo lists open and overdue counts, Calendar the next event.
- **Focus row** is `alpha-4` fill with no ring; the first row is focused on open. ↑↓ moves through rows from the search field, ↵ opens, ⌘↵ opens in a new tab. In N4 the focus row is `palette-selected` with `shadow-palette-row`.
- **Search field** uses the composer recipe: 48px, radius 12, `menu` fill, a 0.5px `border` ring, a 1px top highlight and a 1px drop; 15/20 placeholder, like the ⌘K input. The ⌘K keys sit at the right. Typing opens the existing results panel below it unchanged.
- **Header** is the same 44px header as a channel or list: 16px search glyph in `icon`, 6px gap, "New tab" at 15/20 600 `ink`, and the 28px pane ellipsis on the right. No workspace breadcrumb; the tab strip shows the same search mark. The header spans the full panel width with its glyph 16px from the edge; only the content below sits in the centred column. A full-width variant (search band and ruled rows edge to edge) was tried and rejected in favour of the margined column.
- **Counts** are plain tabular 12/16 500 `ink-secondary` numbers, as on channel rows in the sidebar, not filled pills.
- **Sizing** stays container-based: the column shrinks with a split pane, and N3 falls to two then one card column.
- **Empty**: with no recent places only the search field shows, at the same top offset.

## Data

| Surface | Reads |
|---|---|
| Recent rows | `useRecentPlaces` plus the queries `recent-place-card.tsx` already uses (messages, thread, document). No new API. |
| Todo and Calendar context | Parked: no cheap count or next-event query is wired to the new tab yet; rows fall back to the place description. |

## Proposed build order at the time (not current)

1. `new-tab-page.tsx`: replace the card grid with a `RecentPlaceRow` list; fold `recent-card.tsx` and the preview components into one row with a context line.
2. Keyboard focus row shared with `new-tab-search.tsx`.
3. Screenshots on `/dev/chat` in light and dark; update `multi-pane-spec.md`.
