---
name: layout-shifts
description: Hunt down and fix every layout shift in the Avazal web app. Loads every page on a slow connection with the cache disabled at mobile and desktop widths, clicks through the main flows, records each shift, fixes its cause, and proves each fix with a before and after video. Use for /layout-shifts, "find the layout shifts", "things jump when the page loads", "the button moved when I clicked", or a full CLS sweep.
---

# Layout shifts

A sweep of the whole app for content that moves when the user didn't move it. This skill is the method. The rules for what a fix looks like live in `no-layout-shift`, and the shift recorder, perf scripts and e2e guards live in `page-performance`. Read both first.

## 1. Set up the conditions

Run against the production build on the e2e stack (`E2E_WEB_MODE=production bash apps/web/e2e/stack.sh …`), signed in with `POST /api/dev/sign-in`, as `scripts/perf/pages.ts` does. Dev mode loads differently and hides or invents shifts.

Every page and flow runs in a fresh browser context under all of:

- **Slow network**, over CDP on the page: `Network.emulateNetworkConditions` with `latency: 400`, `downloadThroughput: 50_000` and `uploadThroughput: 50_000` (bytes per second, about 400 kbit/s). The stack answers from loopback, so also set `PERF_API_MS=1500` and `PERF_IMAGE_MS=2000` (`scripts/perf/latency-stub.ts`) to make data and images arrive late, one after another, the way they do in the wild.
- **Cache disabled**: `Network.setCacheDisabled` with `cacheDisabled: true`, plus a fresh context, so fonts, images and chunks all load cold.
- **Two widths**: mobile `390×844` with `isMobile: true`, `hasTouch: true`, `deviceScaleFactor: 3` and `Emulation.setCPUThrottlingRate` at `4`; desktop `1440×900`.
- **Both themes** only when a shift involves colour-dependent assets (logos, illustrations); otherwise light is enough.

Install `recordShifts` from `apps/web/e2e/layout-shift.ts` as an init script before the first navigation, and turn on Playwright `recordVideo` for the context so every run can be watched back.

## 2. Load every page

Build the page list from the route tree (`apps/web/src/routes`, mostly under `_authed`), not from memory: every view, every tab and every settings section, plus the signed-out pages (`home`, `download`, `privacy`, `terms`, `share.$token`). Skip `/dev/*` and API routes.

For each page and width, load it cold and wait until it is settled (`settle` from `layout-shift.ts`: no busy or skeleton elements and 400 ms without a new shift), then `takeShifts`. Record every entry, not just the score: a 0.0001 shift is still a jump. Each entry names the moved nodes and their rectangles; keep them.

Things to look for, and the usual cause:

- Text reflowing when the web font arrives: no metric-matched fallback.
- Content pushed down when an image, avatar, video poster or iframe arrives: no `width`/`height` or `aspect-ratio`.
- Rows, counts, chips or banners appearing when data arrives: conditional rendering, or a skeleton that isn't the real layout.
- The whole view jumping when the scrollbar appears: missing `scrollbar-gutter: stable`.

## 3. Click through the main flows

Shifts after interaction count too. The browser marks shifts within 500 ms of input as `hadRecentInput` and leaves them out of CLS; don't drop them. Any element the user didn't act on that moves after input is a shift. Under the same slow conditions, drive the flows that matter: open a chat and scroll its history, send a message, react, open a thread, switch tabs and views, open the inbox and a mail thread, expand and collapse messages, open dialogs and menus, search, change settings and save, sign in and onboard.

Watch for:

- **Targets that move before the click.** Hover a button, wait 300 ms, record its box, then click. If it moved between hover and click, or anything loaded above it while the pointer was travelling, that's a shift. Late banners, toasts in flow, and toolbars that gain a button are the usual causes.
- **Text that changes width.** Counters, timers, unread badges, prices, progress and "x of y" labels shifting their neighbours when a digit changes. Drive the number through 1, 9, 10, 99, 100 and back.
- **Swaps.** Pending to done, Send to Sending, Follow to Following, a spinner replacing a label, an empty state replacing a list.
- **Live events.** A message, reaction or read receipt arriving while the user reads. Content above the viewport must not move the reading position.

## 4. Fix the cause, not the symptom

Write each shift down before fixing anything: page or flow, width, the element that moved, by how much, and what arrived to move it. Then fix where the size is decided:

- Reserve space: fixed row and toolbar heights, slots that stay in layout with `visibility: hidden` instead of being unmounted, `min-width` on chips and counters.
- Set dimensions: `width`/`height` or `aspect-ratio` on every image, avatar, video and iframe, and measure-then-reveal for email bodies.
- Tabular numbers: `tabular-nums` on every number that updates in place, plus a `min-width` in `ch` for its widest expected value.
- Skeletons the same size as their content: render the real component inside `SkeletonScope` with placeholder text of realistic length, never a separate tree.
- Fonts: preload what the first paint uses, and give the fallback `size-adjust`, `ascent-override` and `descent-override` so a swap moves nothing.
- Overlays for transient UI: toasts, banners and popovers never enter document flow.

Not fixes: hiding content until everything has loaded, adding a delay, adding a fade so the jump is harder to see, or excluding the element from the test. If the honest fix is a design change (a reserved slot that looks empty), say so and choose the least visible version.

Each fix gets a failing assertion first, in the guard it belongs to: `10-layout-shift` or `20-chat-layout-shift` for load and transition shifts, `11-skeleton-parity` for skeleton boxes, `12-transitions` for frame-by-frame motion. Then fix it and watch the test pass.

## 5. Before and after video for every fix

For each fix, record the same scripted steps under the same conditions twice: once on the unfixed code (a `git worktree` of the base commit running its own stack on other ports, see `page-performance`) and once with the fix. Keep the clip to the moment of the jump, a few seconds at most, framed on the element that moved.

Put the two side by side in one clip, before on the left:

```bash
ffmpeg -i before.webm -i after.webm \
  -filter_complex "[0:v]drawtext=text='Before':x=16:y=16:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6[a];[1:v]drawtext=text='After':x=16:y=16:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6[b];[a][b]hstack" \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart shift-<n>-<slug>.mp4
```

Watch every clip before sharing it: the jump must be visible in Before and absent in After. If Before doesn't show the jump, slow the network further rather than share a clip that proves nothing. Share each clip in chat (in Hoplite, `display_multimedia` with op `video`) and link them in the PR.

## 6. Report

Send one list, one entry per shift, in this shape:

- **Where**: page or flow, width, and what triggered it (font, image, data, interaction).
- **What moved**: the element and by how much (from the recorded rectangles).
- **Cause**: why its size wasn't known in advance.
- **Fix**: what changed, in which files, and why that removes the cause.
- **Proof**: the side-by-side clip and the test that now guards it.

End with what was checked and found clean, any shift left unfixed and why, and the before and after CLS per page and width at both breakpoints.
