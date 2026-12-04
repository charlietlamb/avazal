---
name: page-performance
description: How to benchmark and speed up page loads and page changes in the Avazal web app, and how to hunt layout shifts. Use when asked to make pages faster or smoother, to benchmark load or navigation time, to check bundle size, or to prove a loading or skeleton change causes no layout shift.
---

# Page performance

Measure first, change one thing, measure again with the same command. Report numbers you saw, not numbers you expect. Pair this with [no layout shift](../no-layout-shift/SKILL.md) for UI rules, or [layout shifts](../layout-shifts/SKILL.md) for a full browser sweep.

For React performance, start independent requests together and preload on user intent. Avoid subscribing a whole component to state only needed in a callback; keep transient values that don't affect rendering in refs. Defer expensive, non-urgent renders, not the input update itself. See [Vercel's React performance reference](../../../.claude/skills/vercel-react-best-practices/SKILL.md) for examples; use Avazal's TanStack Start router and [TanStack Query](../../../.claude/skills/tanstack-query-best-practices/SKILL.md), not the reference's Next.js or SWR equivalents.

## Benchmark

`E2E_WEB_PORT=3075 PERF_BASE_URL=http://127.0.0.1:3075 bun run perf:pages` (from `apps/web`, on a free port) does the whole loop. The [hermetic stack setup](../../../docs/development/cloud-e2e.md#hermetic-stack) owns the local services; no production account is needed.

- builds for production and serves it on the [e2e stack](../../../apps/web/e2e/stack.sh) (`E2E_WEB_MODE=production`; uses Node for `.output/server/index.mjs` when present, Bun as a fallback);
- signs in with `POST /api/dev/sign-in` from inside the page;
- runs [the page probe](../../../apps/web/scripts/perf/pages.ts) in Playwright Chromium and prints two tables:
  - cold and warm loads of inbox (`/`), inbox Updates (`/?tab=updates`), `/chat`, `/settings/profile`, and `/settings/members`: TTFB, FCP, LCP, ready time, CLS, JS kB transferred, request count;
  - in-app interactions (tab switches, opening a thread, settings sections, settings → inbox, plus area-specific scenarios): median and max input→paint, median work, renders, skeleton frames and requests, max CLS, and successful runs. Report timed-out or unseeded scenarios, not just the median.

Some mail interaction probes still use retired selectors in [the shared scenarios](../../../apps/web/scripts/perf/scenarios.ts) and [the mail scenarios](../../../apps/web/scripts/perf/areas/mail.ts). Check them against Inbox navigation, the reader's subject, and the newest message before using those scenarios for a comparison. A selector timeout is not a performance result.

The probe’s “CLS” sums all observed shifts in the measurement, including entries flagged `hadRecentInput`. It is not [Web Vitals CLS](https://web.dev/articles/cls), which excludes recent-input shifts and reports the largest session-window score. Raw page-load JSON includes each shift’s time, score, and source elements; interaction results keep only the shift score. For before and after rectangles (including post-input shifts), use `takeShifts()` from the [E2E helpers](../../../apps/web/e2e/layout-shift.ts). `shiftReport()` filters out entries flagged `hadRecentInput`.

Knobs:

- `PERF_RUNS=9` (default 5), `PERF_OUT=path.json` to keep raw runs. For an already-running test stack with dev sign-in, run `PERF_BASE_URL=http://127.0.0.1:<port> bun scripts/perf/pages.ts` from `apps/web` instead of launching a second stack.
- `PERF_ONLY="regex"` runs only the loads and interactions whose name matches.
- `PERF_PROFILE=1` takes a CPU profile of the last run of each interaction and prints the top self-time functions, with the caller stacks of the top five.
- `AVAZAL_READABLE_BUILD=1` builds without minifying so profiles show real function names. Use it for profiling only; time with the normal build.
- `PERF_CLIENT_RTT_MS` adds browser latency (default 0); `PERF_STEP_TIMEOUT_MS` controls per-step readiness waits (default 15000).
- `PERF_API_MS` delays thread reads and `PERF_IMAGE_MS` delays proxied email images via the [latency stub](../../../apps/web/scripts/perf/latency-stub.ts). These simulate waits beyond network RTT, but the stub uses Playwright routing, which disables the browser HTTP cache. Leave both unset for cold/warm HTTP cache comparisons. Thread warming also preloads images, so stub `/v1/mail/thread-details` to `[]` via CDP to measure a truly cold open.
- Run parallel production benchmarks in separate worktrees: each build writes to `apps/web/.output`, so different ports alone do not isolate builds in one checkout. Follow the [hermetic stack isolation rules](../../../docs/development/cloud-e2e.md#hermetic-stack) for private services. Stacks choose free service ports unless pinned. Give each run its own `E2E_WEB_PORT` and set `PERF_BASE_URL=http://127.0.0.1:$E2E_WEB_PORT` to match; if you pin other service ports, make those unique too.

Scenarios: shared helpers and the original list live in [scenarios.ts](../../../apps/web/scripts/perf/scenarios.ts); each product area adds its own list in [areas](../../../apps/web/scripts/perf/areas). For a cold or warm page load, [ready time](../../../apps/web/scripts/perf/pages.ts) waits for the target to exist and for `[data-skeleton], [aria-busy="true"], .animate-pulse` to be absent. The [interaction probe](../../../apps/web/scripts/perf/probe.ts) counts visible busy frames using the same selectors but times the result using each scenario's target. For example, [mail's measured-body target](../../../apps/web/scripts/perf/areas/mail.ts) also excludes `[data-measuring]`. Slack canvas reads are [stubbed](../../../apps/web/scripts/perf/slack-canvas-stub.ts) with an 800 ms delay (override with `PERF_SLACK_MS`), since this benchmark does not start the Slack fake.

For Todo, use the [latency spec](../../../apps/web/e2e/specs/43-todo-latency.spec.ts) with a production web build and the Slack fake to enforce the latency budget. Use the [windowing spec](../../../apps/web/e2e/specs/46-todo-windowing.spec.ts) with the Slack fake and [`bun run perf:surfaces`](../../../apps/web/scripts/perf/surfaces-scale.ts) from `apps/web` for large lists. Supply `E2E_SLACK_PORT` for both specs.

Each interaction reports two times:

- **input→paint**: from the first input event to the frame that shows the result. It includes waiting for the next frame (up to 16.7 ms at 60 Hz in headless Chromium, 8.3 ms on a 120 Hz display), so it never reaches zero.
- **work**: elapsed time from the action (or first captured input) to the DOM commit that shows the result, falling back to paint if no commit was observed. Use it to track progress toward the 10 ms target; it is not an isolated measure of JavaScript or layout time.

### Reading the numbers

- Localhost timings swing by about ±100 ms between runs. Use `PERF_RUNS=9` medians, run before and after back to back, and don't call a 20 ms difference a win. Bytes and request counts are deterministic; trust them first.
- Always benchmark the production build. Dev mode serves unbundled modules and says nothing about real load time.
- Save baseline JSON before changing anything (`PERF_OUT=~/perf/baseline.json`), then compare medians per scenario.

## Where the time went last time (2026-10)

- **No compression.** Nitro served JS uncompressed: 1.56 MB per cold inbox load. `nitro({ compressPublicAssets: true })` in `apps/web/vite.config.ts` pre-builds `.br`/`.gz`; it dropped to 398 kB. Check with `curl -sI -H 'accept-encoding: br' <asset>` for `content-encoding: br`.
- **Dev code in the entry chunk.** `/dev/*` route files imported fixture modules (about 240 kB of sample emails) for a state list, which pulled them into the main chunk. Route files now import names and types only from `components/dev/dev-states.ts`; heavy fixtures stay inside the lazily loaded preview components. Route files must not import anything heavy at module scope.
- **Hover preloading.** `defaultPreload: "intent"` with `defaultPreloadStaleTime: 0` in `router.tsx`: links preload route code on hover or focus, React Query still owns data freshness. `MailLink` also prefetches the target's data.
- **Tried and reverted:** removing `ssr: false` from `/_authed/settings` cut settings FCP from about 208 to 68 ms, but keystrokes typed during hydration were lost (`15-settings-auth` catches it). Only server-render a route once its inputs survive hydration.
- Page changes were already fast (tab switch about 20 ms, thread open about 50 ms from cache) and CLS was 0 everywhere; the existing prefetch-on-hover/focus/cursor and keep-previous-data rules are what hold that.

## Startup warming and reloads (2026-11)

- **Warming fought the first paint.** After #476 the idle warm-up fetched details, bookmarks and members for 24 channels four at a time, plus canvases and lists, and eight images per channel without waiting for them. On HTTP/1.1 (the e2e stack, and the desktop app's API traffic, which also holds three long-lived event streams) those requests delayed the app's own script chunks: cold sidebar 7.36 s → 8.68 s at 150 ms RTT. Background warming now runs one step at a time (`eachInTurn`), waits on its images, and only fills details that are missing; hover/open prefetch keeps full revalidation. Cold sidebar 7.16 s.
- **Reloads refetched everything the device cache restored.** Restored queries were all marked stale, so warming re-read every channel's details (and Slack's `bookmarks.list`) on each launch. The device cache now saves each chat workspace's event cursor and the queries it vouches for (`resume-points.ts`); on reload those stay fresh and the event stream replays from the cursor. Unclaimed after 15 s, older than 3 days (events are kept 7), or a gap over one page falls back to marking them stale. API requests in the 15 s after a warm reload: 103 → 58; sidebar paints from cache in about 0.7 s either way.
- Measure both with a cold-then-reload probe: CDP `Network.emulateNetworkConditions` with 150 ms latency, log every request with Playwright `page.on("request")` (Resource Timing keeps only 250 entries and silently drops the rest), and time the sidebar with a `MutationObserver` from an init script rather than `page.goto`'s `load` wait.

## Launch from the device cache (2026-11)

- **`context.route()` turns Chromium's HTTP cache off.** The Slack canvas stub used it, so every warm load refetched all scripts. That stub now intercepts over CDP (`Fetch.enable` on a page session), which keeps the cache. Use CDP rather than `route()` when measuring real cache behavior.
- **Find what gates paint by holding one request.** Pause a single URL pattern for 1.5 s with CDP `Fetch.requestPaused` on reload; if ready time moves by 1.5 s that request is on the critical path. Holding `/v1/features` delayed the inbox by the full hold: the gmail feature check ran before the device cache restored, so the first paint waited a round trip. Routes now await `deviceCacheReady()` before reading feature or warm-up queries and the router starts the restore on creation. Inbox reload at 100 ms RTT over HTTP/2: 452 → 345 ms; cold 893 → 829 ms. Holding chat's conversation, bookmarks, members or threads reads moved nothing; chat reload is script evaluation and render after a ~25 ms restore.
- **Server: `bun run bench:api thread-details`** times one 24-thread `/v1/mail/thread-details` batch. Each thread used to load full draft context (owner settings, time zones, latest inbound) only to show a draft card; `DraftStore.card` reads just the draft and its send state: p50 194 → 113 ms. Raising `OPEN_MANY_CONCURRENCY` above 4 changed nothing, the rest is CPU.
- **Effect context cost scales with the app.** The request context holds about 235 services. Every `withSpan`/`provideService` copies that map, and every forked fiber's join diffed it entry by entry even when the child never changed it (99.6% of joins). `patches/effect@3.22.3.patch` returns early when both contexts are the same object: thread-details p50 a further 114 → ~105 ms. Re-check the patch when upgrading Effect.

## Media benchmark

`bun run perf:media` (from `apps/web`) times chat images and videos end to end on the production build with the Slack fake (`E2E_SLACK_PORT`, default 3091):

- seeds a small and a large photo and a short and a long video into `#general` (ffmpeg makes them once in `$PERF_MEDIA_DIR`, default the system temp folder), each with a Slack-style thumb or poster and dimensions;
- adds Slack latency (`PERF_SLACK_API_MS`, default 150, and `PERF_SLACK_FILE_MS`, default 80) and throttles the browser (`PERF_CLIENT_RTT_MS` 40, `PERF_CLIENT_MBPS` 50);
- runs each pass in a fresh on-disk Chromium profile and prints medians for cold view, play and seek, the full-size image, a repeat view, a warm reload and a warm full-size image, with kB received, media requests and `files.info` calls per phase.

`PERF_RUNS` and `PERF_OUT` work as above; `PERF_OUT` is rewritten after every run. Reading the numbers:

- The stack is HTTP/1.1, so six connections per host queue behind the app's own prefetches. Vercel serves HTTP/2, so absolute numbers are pessimistic; compare before and after on the same machine.
- "Playable" starts as soon as the cold view is measured, so it depends on how far the `preload="metadata"` fetch got. Trust `files.info` calls, seek time and the warm rows over it.
- A run that stalls (a fresh profile sometimes never shows the sidebar) is skipped after 8 minutes and logged; say how many runs counted.
- On small cloud VMs the production build needs `NODE_OPTIONS=--max-old-space-size=8192`.

### Where the time went (2026-11)

- **`files.info` before every byte.** Each thumb, poster and video range request called `files.info` first. It is tier 4, paced at one call per 600 ms per Slack workspace for all users, so media in a channel appeared one at a time and a playing video starved every other image; waits past 10 s failed as rate limited. The file route now reads the sealed `url_private` and `thumb_url` it already stores and falls back to `files.info` only when they are missing or Slack refuses them.
- **Five-minute cache.** Whole file bodies (images, thumbs, posters) are immutable per file and variant, so they are `private, max-age=604800, immutable` with an `ETag` of `"<fileId>:<variant>"`; a matching `If-None-Match` answers 304 after the membership check without calling Slack. Video byte ranges (206) keep `private, max-age=300` and no `ETag`: with validators Chromium writes ranges into its HTTP cache and a seek waited on the entry the first range was still filling, adding about 600 ms per seek.
- **Desktop `no-store`.** The Electron proxy forced `no-store` on every API response, so media refetched after every reload. Chat file bodies now keep the API's cache policy; everything else stays `no-store`.

## Busy-channel media benchmark

`bun run perf:media-load` (from `apps/web`) answers "how long until each image is painted, and does any end as Image unavailable" for a channel with many images, cold and warm, with Slack failing in realistic ways:

- seeds `PERF_IMAGES` (default 40) photos of mixed shapes into `#general`, each with a 480px thumb;
- serves the production build over HTTP/2 through a local TLS proxy (`scripts/perf/h2-proxy-server.mjs`), as Vercel does; `PERF_H2=0` measures the raw HTTP/1.1 stack instead. Chromium trusts the proxy's key with `--ignore-certificate-errors-spki-list`: ignoring certificate errors instead turns its HTTP cache off and every warm number is wrong;
- paces `files.info` in the fake at one call per 600 ms (429 inside that), and runs each scenario in `scripts/perf/media-load-scenarios.ts`: `clean`, `slow cdn` (+300 ms and up to 1.2 s jitter per file), `flaky cdn` (15% 503, 5% 429), `cdn outage then recovery` (the first 60 file requests answer 503) and `expired urls` (every stored `url_private` redirects to Slack's sign-in page, which arrives as a 200 HTML page). `expired urls` runs last: it leaves the fake's URLs stale;
- per scenario and fresh profile it times: cold open (click to painted), cold history scroll (on screen to painted), switch back, reopen app (new tab, same profile) and warm history scroll, and prints p50/p95/p99, images never painted, unavailable cards at the end and ever shown, media requests, `files.info` calls and server time to first byte;
- a second table splits each painted image into on screen → request start, request → first byte, download, and last byte → paint, from Resource Timing joined on the image URL. The file route also sends `Server-Timing: access;dur=…, slack;dur=…`.

`PERF_SCENARIOS="regex"`, `PERF_RUNS`, `PERF_OUT` and `PERF_SETTLE_MS` (default 30 s per phase) are the knobs. A run is about five minutes per scenario; fresh profiles occasionally stall on the sidebar and are logged as `gave up`.

### What the numbers showed (2026-11)

- **The HTTP/1.1 stack misleads.** Cold open read 1.2 s over HTTP/1.1 and 0.6 s over HTTP/2: images queued behind API calls for one of six connections, and Chromium held low-priority image requests back. Judge transport changes on HTTP/2.
- **Sign-in pages served as images.** An expired or refused `url_private` redirects to Slack's sign-in page with status 200. The route streamed it as the image, the browser cached it as `immutable` for a week, and the card stuck after Slack recovered. The route now treats an HTML answer to a non-HTML file as refused and looks the file up again; web file URLs carry `v=2` so poisoned cache entries are never read.
- **No retries anywhere.** One 503 or 429 from Slack's CDN became a 422 and an immediate card with Try again; nothing tried again until the channel remounted. The server retries 5xx, 429 and timeouts twice with backoff and answers `503` + `Retry-After` + `no-store` if Slack is still down; images make up to three quiet attempts before showing the card. After failure, the first source is checked in the background if it starts with `/`; a successful probe retries the image in place.
- **Lazy loading inside a virtualized list.** `loading="lazy"` added about 250 ms (p95) between an image appearing and its request starting, even for cache hits. Rows in `VirtualRows` only mount near the viewport, so their media loads eagerly.
- **Nothing warmed media.** Hovering a conversation prefetched its messages but not its images. `warmMedia` now loads the newest media thumbnails into the browser cache with the messages (eight on hover, four when warming idle conversations).
- **Desktop never cached media across launches.** Electron's HTTP cache skips `app://` responses: a reload reused the renderer's memory cache, but a new window or relaunch refetched everything. The main process now keeps chat file bodies on disk (`media-cache`), keyed per session, honouring the API's `max-age`.

Before and after those changes, HTTP/2, p95 in ms (unavailable cards at the end):

| scenario | cold open | cold scroll | switch back | reopen | warm scroll |
| - | - | - | - | - | - |
| clean | 838 → 264 | 379 → 0 | 113 → 120 | 270 → 229 | 263 → 0 |
| slow cdn | 1928 → 877 | 1431 → 1176 | 119 → 137 | 254 → 276 | 260 → 0 |
| outage then recovery | 8 of 8 cards → all painted | 17 cards shown → 0 | | | |
| expired urls | 0 painted, 8 cards → all painted | 0 painted → all painted (p95 15.9 s, paced `files.info`) | | | |

## Bundle analysis

1. `cd apps/web && bun x vite build --sourcemap` (or temporarily set `build.sourcemap`), then sum `sourcesContent` lengths per package from the client `.map` files to see what each chunk carries.
2. Look for: fixtures or test data, a whole library pulled in for one helper, server-only code (Effect services, schema runtimes) reaching the client, icons imported from a barrel.
3. Fix with route-level splitting or by moving the import behind a lazy component (`lazyComponent` in `src/lib/lazy-component.tsx`), then re-run the build and compare chunk sizes. Revert any change that doesn't move a number.
4. `bun run perf:bundle` (after `vite build`; `PERF_BUILD=.output-desktop` for the desktop build) prints the static-import closure of the entry chunk and of the chat screen, minified and gzipped. `bun run perf:cold-start` (`PERF_TRANSPORT=h2` for the production protocol) seeds 150 channels and 300 `#general` messages and reports cold and warm time to first message, FCP, TBT and JS fetched before it.
5. Route files keep `validateSearch` light: TanStack splits the component but not the search validator, so guards that import scene or fixture modules run inside the component (see `routes/dev/chat.tsx`).
6. Merging small chunks in the Rolldown output cut requests but made HTTP/2 cold load slower (936 → 1055 ms) and grew decoded JS; leave chunking to the default.

## Hunting layout shifts

- Both probes use a `layout-shift` `PerformanceObserver`. The [page probe](../../../apps/web/scripts/perf/probe.ts) sums all recorded shifts, including after input; the E2E score and report exclude `hadRecentInput`. Compare runs from the same probe.
- Existing guards: `10-layout-shift` (first loads, tab switches, thread opens, long threads, images, toasts), `11-skeleton-parity` (skeleton boxes match loaded boxes), `12-transitions` (frame by frame), `13-perf-budgets` (tab switch, prefetched Enter, j/k render counts). A new shift gets a failing test before the fix.
- Usual causes and fixes are in `no-layout-shift`. Skeletons come from the real component inside `SkeletonScope` (`packages/ui/src/components/ui/skeleton-scope.tsx`), not a separate tree.

## Running the e2e checks

Run specs in small groups with a line reporter and a timeout; one long multi-spec run once hung for 55 minutes with a dead worker and no output:

```
timeout 1200 bun run test:e2e -- --reporter=line specs/10-layout-shift.spec.ts
timeout 1500 bun run test:e2e -- --reporter=line specs/11-skeleton-parity.spec.ts specs/12-transitions.spec.ts specs/13-perf-budgets.spec.ts
```

`bun run test:e2e` lives at the repo root. The stack chooses unused ports by default. If you explicitly reuse ports (historically 3073, 3075, 3077, 3078), check that they are free or choose new ones; follow the hermetic setup's isolation guidance for parallel runs.
