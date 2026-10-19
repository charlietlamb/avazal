---
name: no-layout-shift
description: Zero layout shift standards for the Avazal web app. Use when building or reviewing any UI that loads data, shows skeletons, switches tabs or views, opens threads, renders email bodies or iframes, expands or collapses content, shows images, or animates in. Use when asked to fix jank, flicker, pop-in, or content jumping.
---

# No layout shift

Nothing on screen moves unless the user moved it. A loading state is the loaded state with placeholder paint. Data arriving changes pixels, never geometry.

## Rules

### Keep what's on screen

- Switching tab, view, or label never blanks the list. Keep the previous rows until the new ones are ready, with `placeholderData: keepPreviousData` or a per-tab cache that is already warm.
- Prefetch every tab and view the user can reach in one keystroke or one click: on mount, on hover, on focus, and after a live event. Cached data renders instantly; only a cold first visit shows a skeleton.
- Opening a thread prefetches on row hover, row focus, and when the j/k cursor lands, so Enter renders from cache.
- Never unmount a mounted subtree to show a spinner. Show pending state in place: dim, a progress line, or a pending attribute.
- Background refetches never show skeletons.

### Skeletons are the real layout

- A skeleton renders the same component tree as the loaded state, with the same row height, padding, gaps, borders, and column widths. Use the repo's `skeleton-text` and `skeleton-block` utilities on real elements holding placeholder text of realistic length. Don't build a separate skeleton tree.
- Every row, card, header, and toolbar has a fixed or intrinsic size that doesn't depend on its data. Rows have explicit heights. Truncated text lines use `line-clamp` or `truncate` with a fixed line height.
- Counts, badges, chips, and timestamps reserve their space. Show a zero-width-safe placeholder with `tabular-nums` and a min width, or keep the slot hidden with `visibility: hidden`, not removed.
- The skeleton for a thread matches the thread: subject line, participants line, message headers, body block, and the draft card in the same positions.

### Size everything before it paints

- Images have `width` and `height` attributes or `aspect-ratio`. Avatars have fixed sizes.
- Email iframes never start at a default or zero height and grow. Measure the document before revealing: render it hidden at its final width, read `scrollHeight` when fonts and blocked or inlined images settle, then reveal at that height in one step. Keep a cache of measured heights per message and body version, so reopening a message is instant and exact.
- Until the height is known, reserve a skeleton block sized from the best estimate (cached height, text length, or the plain-text fallback's height) and swap without changing the container's size more than once.
- Remote images that are blocked must not render broken-image boxes that later resize. Replace them with a fixed-size placeholder or remove them from layout.
- Fonts load with `font-display: swap` and metric-compatible fallbacks (`size-adjust`, `ascent-override`), or are preloaded so the first paint uses the final font.

### Expanding and collapsing

- Expanding a folded message keeps the clicked row fixed in the viewport. Content below may move, but the row the user clicked must not.
- Measure the expanded body before revealing, as with iframes. Animate height only from a measured value, with `transform` or `grid-template-rows: 0fr` to `1fr`, never from `auto`.
- Scroll anchoring: when content above the viewport changes size, keep the reading position. Use `overflow-anchor` and restore `scrollTop` from an anchor element.

### Things that commonly cause shifts here

- `isLoading ? <Skeleton /> : <Content />` swaps with different trees.
- Conditional rendering of optional chips, counts, or toolbars (`{count > 0 && <Badge />}`) inside rows or the sidebar.
- Query keys that change on tab switch without `keepPreviousData`.
- Suspense boundaries placed above stable chrome, so the chrome remounts.
- Scrollbar appearing and disappearing. Keep `scrollbar-gutter: stable` on scroll containers.
- Toasts and banners inserted into the document flow instead of an overlay.
- Late `useEffect` measurements that set state after first paint. Prefer `useLayoutEffect` for measure-then-reveal, or CSS.

## Performance rules that go with it

- Render from cache first, then reconcile. Seed thread detail from the list row (subject, sender, snippet) so the reader header paints immediately.
- Lists over a few dozen rows are virtualized with fixed row heights.
- Keep keyboard paths synchronous: j/k, Enter, e, and tab switches must not wait on the network to move the cursor or change the selection.
- No component re-renders the whole list on cursor move. Memoize rows by id and pass stable props.
- Measure with the React Profiler and the Performance panel before and after. State the numbers.

## Verify

- E2E: every page and every transition in `bun run test:e2e` records layout shifts with a `PerformanceObserver` for `layout-shift` (excluding `hadRecentInput`) and asserts a cumulative score of exactly 0 for:
  - first load of each view;
  - tab switch, cold and warm;
  - opening a thread, cold and warm;
  - expanding and collapsing a message;
  - an HTML email loading;
  - images shown after "Show images";
  - toasts.
- E2E: skeleton parity. For each skeleton, capture the bounding boxes of its rows, headers, and cards, then the same elements when loaded, and assert every box matches to the pixel, except text width inside a fixed box.
- E2E: frame-by-frame. Record the transition with screenshots each animation frame, or the Chrome trace, and assert no element's top or height changes between the first contentful frame and settle, except the elements the user changed.
- A shift found manually becomes a failing test before it is fixed.
