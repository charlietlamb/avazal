# 0008. Chat stream virtualisation and scroll anchoring

Status: Accepted

## Context

The chat stream is a virtualised list that loads older pages above the reader, resizes rows after measurement and hands the bottom over to `useStickToBottom`. The virtualizer's own corrections fight the browser's scrollbar and the pinned-to-bottom logic unless each is kept in its lane.

## Decisions

### The open day's divider waits for that day's start

Older pages can continue the oldest loaded day, so its divider waits for that day's start. A divider that slides up as pages arrive would anchor the scroll position to the top of the list. Applies to `apps/web/src/chat/messages/stream-items.ts` (`withoutOpenDay`).

### Jump-to-line re-aims until the reader scrolls

The virtualizer chases a `scrollToIndex` by index, not key, so an older page prepended mid-jump (landing near the top loads one) would carry it a whole page above the New line. `useJumpToLine` re-aims at the line's new index until the reader scrolls themselves. Applies to `apps/web/src/components/chat/stream/reading/use-jump-to-line.ts` (`useJumpToLine`).

### Leaving the bottom is easier than returning to it

Scrolling back down within the margin settles at the bottom, but scrolling up out of it lets go at once; otherwise the next row resize pins the reader back and a trackpad's small steps never escape. Shrinking content clamps `scrollTop` to the end, so it never reads as leaving. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`staysAtBottom`).

### No scroll writes while the thumb is held

Any scroll write while the scrollbar thumb is held desyncs the browser's drag from the rendered rows and paints a blank viewport, so `watchThumbDrag` reports when the thumb is held and scroll writes are skipped meanwhile. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`watchThumbDrag`).

### Pinning refreshes the virtualizer's cached offset

The virtualizer corrects row resizes from its cached offset, which only refreshes on the next scroll event; a stale one, still from the last conversation, would scroll the stream off the reader's place. `pin` sets `scrollOffset` alongside `scrollTop`. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`pin`).

### Row starts are measured from the virtual list

Row starts count from the virtual list, which sits below the history edge, and the edge changes height as older pages load, so `listTop` finds the list's own top. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`listTop`).

### Total size is read to force measurement

`measurementsCache` only catches up with rows resized since the last render when the virtualizer next measures, which `getTotalSize` forces; `measured` calls it before reading row positions. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`measured`).

### The virtualizer does not correct resizes while pinned

While pinned, `useStickToBottom` owns the scroll position; the virtualizer's own resize correction would read as the user scrolling up, so `adjustsWhileReading` only allows it when not pinned. Applies to `apps/web/src/components/chat/stream/stream-scroll-position.ts` (`adjustsWhileReading`).

### Tab membership is read before the tab strip adopts the stream

The layout effect runs before the tab strip adopts this stream, so it sees whether the reader already had it open in a tab. Moving it later always reads the stream as tabbed. Applies to `apps/web/src/components/chat/stream/use-stick-to-bottom.ts` (the `tabbed` layout effect in `useStickToBottom`).

### The virtualizer never reports "at end"

The list's own height leaves out the history edge and composer around it, so the virtualizer's "at end" check fires near the bottom and fights `useStickToBottom`, which owns the bottom. `NEVER_AT_END` disables it. Applies to `apps/web/src/components/chat/stream/use-stream-virtualizer.ts` (`NEVER_AT_END`).

### Mounted rows are measured immediately mid-scroll

Mid-scroll the virtualizer leaves new rows to its ResizeObserver, which corrects their size a frame late, so a row taller than its estimate shoves the reader's view before the correction lands. `useMeasureMountedRows` measures them at once. Applies to `apps/web/src/components/chat/stream/use-stream-virtualizer.ts` (`useMeasureMountedRows`).

### Skeleton rows double as the blank-tile backdrop

`skeleton-rows` paints placeholders for rows the virtualizer has not rendered yet: a 32px avatar, a name bar and a text bar per 56px row, at the message row's offsets. A held scrollbar also paints them behind the opaque rows, so tiles Chrome has not rastered yet during a fast drag show placeholders instead of the panel. Applies to `apps/web/src/styles/globals.css` (`@utility skeleton-rows`).

### Scrollers show their thumb through `scrollbar-color`

Like Slack, only the innermost hovered scroller shows its thumb. Chromium never repaints `::-webkit-scrollbar-thumb` on container hover, so this uses `scrollbar-color`, which also opts these scrollers out of the `::-webkit-scrollbar` rules below it. Applies to `apps/web/src/styles/globals.css` (the `.overflow-auto` scroller rule).
