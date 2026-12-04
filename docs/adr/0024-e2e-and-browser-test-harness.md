# 0024. E2E and browser test harness

Status: Accepted

## Context

The web and desktop e2e suites run headless Chromium against a hermetic stack with a fake Slack, and measure behaviour such as flashing states and scroll jumps. Headless browsers, Playwright routing and hydration all differ from a real session, so the harness compensates in specific ways.

## Decisions

### Timed opens run inside the page

`openTimed` clicks inside the page and watches every mutation, so a loading state that flashes for a single frame is caught and the time excludes Playwright's own round trips. Applies to `apps/web/e2e/instant.ts` (`openTimed`).

### Hydration is detected by React's props key

React attaches its props to hydrated DOM nodes under a `__reactProps` key; until then clicks and typing land on inert server HTML, so `expectHydrated` waits for it. Applies to `apps/web/e2e/hydration.ts` (`expectHydrated`).

### Thread reads are held in the perf budget spec

Clicking marks the thread read and refetches it, so thread reads are held to prove the body paints from the warmed cache. Applies to `apps/web/e2e/specs/13-perf-budgets.spec.ts` (the `THREAD_DETAIL` route).

### Provider routing disables the browser cache

Routing turns off the browser cache, so the dev server serves every module again on each load; `routeProviders` is used only where that cost is acceptable. Applies to `apps/web/e2e/specs/28-onboarding.spec.ts` (`routeProviders`).

### Wheel and scroll events can land a frame apart

Wheel input and the scroll it causes can land a frame apart; that pair is the probe's timing, not a jump the reader sees, so `lateScroll` ignores it. Applies to `apps/web/e2e/specs/46-chat-scrollback.spec.ts` (`lateScroll`).

### Thumb drags are simulated

Headless Chromium ignores thumb drags, so the test presses in the scrollbar gutter and moves the scroll position itself, the way a held thumb does. Applies to `apps/web/e2e/specs/46-chat-scrollback.spec.ts` (`holdThumbAt`).

### The recording pointer is attached outside `<body>`

The pointer dot is attached outside `<body>` on first use so it never disturbs hydration. Applies to `apps/web/e2e/specs/50-split-panes.spec.ts` (`showPointer`).

### The sidebar toggle needs focus off the new pane's composer

The sidebar coming back shows one pane at a time instead of clipping. The new pane's composer took focus and owns ⌘B for bold, so the test leaves it first by clicking the pane title. Applies to `apps/web/e2e/specs/50-split-panes.spec.ts` (the `toggleSidebar` step).

### In-page collectors are self-contained

`collect` runs in the page, so every helper it needs is declared inside it. Applies to `apps/web/e2e/todo-sheet/capture-sheet.ts` (`collect`).

### The Slack bridge is faked from the test process

`desktopThroughFake` stands in for the desktop app's bridge: its Slack session is the fake, reached from the test process. Applies to `apps/web/e2e/specs/42-todo-sheet-slack.spec.ts` (`desktopThroughFake`).

### The agents channel is managed by Parity Tester

Parity Tester manages this channel; Slack only lets channel managers and admins remove apps. Applies to `apps/desktop/e2e/specs/27-real-slack-agents.spec.ts` (`CHANNEL`).

### Recordings use Inter off macOS

Off macOS the app's system font stack falls back to a generic sans; Inter stands in for San Francisco so recordings match what Mac users see. Applies to `apps/web/e2e/demo-videos/system-font.ts` (`useMacSystemFont`).

### Property tests avoid daylight-saving gaps

Range edges inside 01:00 to 03:00 can land in a daylight-saving gap, where the wall time has no single instant, so `edgeMinute` keeps edges out of it. Applies to `packages/scheduling/tests/slots/find-free-slots.property.test.ts` (`edgeMinute`).

### Test queue backlog excludes delayed messages

`queueBacklog` counts waiting messages plus received-but-unacknowledged ones; delayed messages are left out because a job may schedule a recheck far past the test. Applies to `packages/testing/src/aws/test-queue.ts` (`queueBacklog`).
