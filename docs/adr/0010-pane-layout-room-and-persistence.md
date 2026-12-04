# 0010. Pane layout, room and persistence

Status: Accepted

## Context

Panes are columns of cards sized by flex weights, limited by window width, and persisted between sessions. The layout must stay stable across closes, narrow windows and reloads of older saved layouts.

## Decisions

### Surviving weights are scaled back up to fill the row

Flex only hands out all the free space when the weights add up to at least one, so the survivors of a close are scaled back up to fill it. `filled` does the scaling. Applies to `apps/web/src/panes/pane-layout.ts` (`filled`).

### Room is capped by pane count and width

`roomFor` reports why another pane can or cannot open: the pane cap, or no width for another column. A narrow window shows one pane at a time, so width never blocks it there. Applies to `apps/web/src/panes/pane-layout.ts` (`PaneRoom`, `roomFor`).

### Narrow windows show one pane at a time

The window shows one pane at a time when it is narrow, or once the open columns no longer fit side by side (a shrunk window, or the sidebar coming back), rather than clipping. Applies to `apps/web/src/panes/pane-room.ts` (`useNarrowPanes`).

### Routers are cached per pane

`paneRouterFor` caches a router per pane id so moving a pane to another column keeps its history. Applies to `apps/web/src/panes/pane-routers.ts` (`paneRouterFor`).

### A migrated layout reads back as the same object

A layout saved before the main card had a column is placed once and cached in `placedMain`, so it reads back as the same object each time. Applies to `apps/web/src/panes/pane-store.ts` (`placedMain`, `layoutOf`).

### Explicit drops pin the pane; everything else opens to the right

A drag or split drops a pane exactly there and pins it; anything else opens right of the card it came from. Splitting a column needs no extra width. Applies to `apps/web/src/panes/pane-store.ts` (`openPane`).
