# New tab · premium plan

Source: Paper file "avazal premium", page "New tab · premium · round 1" (boards N1–N3). Earlier centred-column boards are on "New tab · superseded". Draft for review, 21 November 2026. Replaces the New tab rows in `multi-pane-spec.md` and `shell-nav-spec.md` once a direction is approved.

Brief: keep the content minimal (search and recent places only), and make the page read like every other screen: the same header, full width, the same edges and rules as a list.

## What feels off today

- **A page inside the page.** A centred 720px column floats under a full-width header, so the New tab looks unlike channels, lists and the inbox.
- **Cards compete with the search.** Six 140px preview cards outweigh the one thing a new tab is for, and their previews are mostly empty fallbacks.
- **No lanes.** Badges, meta and times float at different x positions.
- **Old surfaces.** `fill-card` and `shadow-card` predate the premium pass.

## Boards

| Board | Layout |
|---|---|
| N1 · Full width · recent list | Header, a 44px search band, a "Recent" group header and 36px ruled rows across the whole panel. |
| N2 · Full width · grouped by day | N1 with "Today" and "Earlier this week" group headers. |
| N3 · Full width · card grid | Header and search band, a "Jump back in" group header, then a 3×2 card grid with 16px padding and 12px gaps. |

## Recommendation

N1, or N2 when there are more than a handful of places. Both are built from the same parts as the list screens, so the new tab reads like the rest of the app. N3 doubles the height for previews most places can't fill.

## Shared decisions

- **One edge.** Everything sits 16px from the panel edge: the header glyph, the search glyph, group header labels and row marks. Times, keys and counts end 16px from the right.
- **Header** is the 44px header used by channels and lists: 16px search glyph in `icon`, 6px gap, "New tab" at 15/20 600 `ink`, the 28px pane ellipsis on the right. No breadcrumb; the tab strip shows the same search mark.
- **Search band** is a full-width 44px row between two 0.5px `border` rules, like the conversation tab row: 16px search glyph, 15/20 placeholder in `ink-subtle`, the ⌘K keys at the right. No box. Typing opens the existing results panel below the band, full width.
- **Group header** is the list screen's: 34px, `soft` fill, 0.5px bottom rule, 13/18 500 `ink` label and a 12/16 `ink-subtle` tabular count.
- **Recent row** is 36px, full width, 16px inline padding, 0.5px `border-subtle` bottom rule: 16px mark, a 240px title lane at 13/18 500 `ink`, a flexible context line at 13/18 `ink-faint`, a 24px count lane and a 72px time lane, both right-aligned and tabular. Empty lanes keep their width.
- **Context line** per place: chat shows the latest message, documents the open task count, mail the sender and snippet, Todo lists open and overdue counts, Calendar the next event.
- **Focus row** is the `alpha-4` fill, edge to edge, no ring; the first row is focused on open. ↑↓ moves from the search band into the rows, ↵ opens, ⌘↵ opens in a new tab.
- **Counts** are plain tabular 12/16 500 `ink-secondary` numbers, not pills.
- **Cards (N3)** are `soft` fill with a 0.5px `border` ring, radius 10, no drop: a 96px preview over a 36px footer.
- **Sizing**: rows stretch with the panel; the context line truncates first, then the title lane. N3 falls to two then one column by container width.
- **Empty**: with no recent places, the header and search band show and nothing below them.

## Data

| Surface | Reads |
|---|---|
| Recent rows | `useRecentPlaces` plus the queries `recent-place-card.tsx` already uses (messages, thread, document). No new API. |
| Day groups (N2) | Computed from each place's last activity time; local only. |
| Todo and Calendar context | Parked: no cheap count or next-event query is wired to the new tab yet; rows fall back to the place description. |

## Build order

1. `new-tab-page.tsx`: drop the centred column; header, search band, group header and a `RecentPlaceRow` list. Fold `recent-card.tsx` and the preview components into one row with a context line.
2. `new-tab-search.tsx`: the field becomes the borderless band; the results panel opens full width below it.
3. Keyboard focus row shared between the band and the rows.
4. Screenshots on `/dev/chat` in light and dark; update `multi-pane-spec.md`.
