# Avazal motion audit

Status: Phases 0 to 4 built (see "Built" at the end). Audit written against `241f94dd`. Skills: `emil-design-eng` (decision framework), `improve-animations` (this audit's method), `review-animations` (reviewing each phase), `choreograph` (panes and sidebar), `animation-performance` (view transitions, blur, layout properties). All five live in `.agents/skills`, copied from [emilkowalski/skills](https://github.com/emilkowalski/skills) under MIT.

## Why it feels janky

Avazal does not over-animate. There is no `transition-all` and no `ease-in`, and the palette opens instantly, which is correct. The jank has one main cause and three smaller ones:

1. **Layout and motion disagree.** When the sidebar or a pane changes, the layout jumps to its final state in one frame. The animation then plays on top of a layout that has already moved. The eye sees two events: the jump, then the slide. Linear, Cognition and Codex make the layout change *be* the motion, so you only ever see one event.
2. **Mismatched directions.** A thread pane appears with no motion and then leaves with a 200ms animation. Each pane action uses a different duration and curve (100, 150 and 200ms; `ease` and `--ease-emphasised`), so related moves don't read as one object.
3. **Content moves after it lands.** A newly mounted pane or conversation paints, then scrolls by a row a few frames later. Right-aligned header controls are cropped during pane motion and pop in when it ends.
4. **Weak and inconsistent curves.** Tailwind's `ease-out` is `cubic-bezier(0, 0, 0.2, 1)`, too soft to feel intentional. Popups use tw-animate keyframes with the browser's `ease`, and the sidebar uses `linear`. Popups, tooltips and most buttons give no physical response to a press.

What makes Linear and Cognition feel premium is not more animation. It is the following set of rules, which this plan adopts:

- **One event, one motion.** Whatever moves is the layout itself, so nothing jumps first and animates after.
- **Frequency decides.** Anything done hundreds of times a day, or from the keyboard, is instant: palette, tab switch, conversation switch, row hover, keyboard pane commands. Occasional pointer actions get short, purposeful motion.
- **One timing family.** One strong ease-out curve at 150–220ms. Exits run faster than entrances, and nothing bounces.
- **Things come from where they live.** Menus grow from their trigger, thread panes slide in from the right, the sidebar leaves to the left.
- **Interruptible.** Reopening a menu mid-close, or toggling twice, retargets from the current state instead of restarting.
- **Stillness after arrival.** Once something has landed it never moves again by itself.

## Evidence

Charlie's screen recording (22s, 120fps, 2026-11-21) was studied frame by frame; it isn't committed because it shows real workspace data. The interactions were reproduced on `/dev/chat` at 1440×900, with animations slowed to 10% through the DevTools protocol (`Animation.setPlaybackRate`) and element rects sampled every frame at real speed.

**Sidebar collapse, sampled per frame (real speed):**

| t (ms) | Sidebar `x` | Main pane `x` / width |
|---|---|---|
| 56 | 0 | 301 / 1139 |
| 77 | 0 | **1 / 1439** (jumps 300px in one frame) |
| 100 | −25 | 1 / 1439 |
| 149 | −100 | 1 / 1439 |
| 199 | −175 | 1 / 1439 |
| 282 | −300 | 1 / 1439 |

The main pane is final before the sidebar starts to move. The sidebar then slides linearly (exactly 25px per frame) over conversation text that has already shifted under it.

| Sidebar collapse at 10% | Thread close at 10% | Thread open at 10% |
|---|---|---|
| ![Sidebar collapse](motion-audit/sidebar-collapse-10pct.jpg) | ![Thread close](motion-audit/thread-close-10pct.jpg) | ![Thread open](motion-audit/thread-open-10pct.jpg) |

- **Sidebar:** the conversation is already full width under the sliding sidebar, so its text is clipped by the sidebar's edge ("iteria", "thoughts?").
- **Thread close:** the main card's snapshot is revealed by a widening clip, so its right-aligned header controls are cut off until the end. The closing pane ghosts behind the gap at a different speed.
- **Thread open:** all six frames are identical, so the pane teleports in.
- **Recording (pane close):** after the animation, three more states flash in about 100ms: the pane at its old width, full width without header actions, and finally full width with header actions.
- **Recording (new split pane):** the new pane paints, then its stream jumps up by one message.

## Recon

- **Stack:** React, Tailwind v4, Base UI 1.5 primitives, `tw-animate-css` keyframes, Sonner, the View Transitions API for panes (`apps/web/src/panes/pane-motion.ts`), `react-resizable-panels` for the sidebar. No Motion library, which is fine: everything here is predetermined CSS or a view transition.
- **Tokens:** `packages/ui/src/styles/theme.css:264-267`: `--default-transition-duration: 120ms` and `ease` by default, `--ease-emphasised: cubic-bezier(0.2, 0, 0, 1)`, `--ease-sheet: cubic-bezier(0.32, 0.72, 0, 1)`. Tailwind's own `--ease-out` and `--ease-in-out` are not overridden.
- **Durations in use:** 100, 120, 150, 200, 250, 300 and 1200ms, with no rule for which to use.
- **Personality:** a professional tool used all day. Crisp, fast, no bounce.

**How often each surface is used:**

| Tier | Surfaces | Rule |
|---|---|---|
| 100+/day or keyboard | Palette, `mod+b`, keyboard pane commands, tab and conversation switch, row hover, message hover toolbar, list navigation | Instant |
| Tens/day, pointer | Sidebar toggle button, open and close thread, menus, emoji picker, tooltips, button presses | Short motion, 100–220ms |
| Occasional | Dialogs, sheets, toasts, pane split and drag, unread pill | Standard motion, 150–300ms |
| Rare | Onboarding, first sync, connect flows | Room for delight |

## Findings

Ordered by leverage (impact divided by effort). Each was confirmed at the cited line.

| # | Severity | Category | Location | Finding | Fix |
|---|---|---|---|---|---|
| 1 | HIGH | Physicality | `packages/ui/src/components/ui/sidebar/sidebar.tsx:46-55, 115` | The panel collapses to 0 instantly while the inner container slides out over 200ms with `ease-linear` on `left`, a layout property. The main pane jumps 300px in one frame (measured above). `mod+b` triggers the same slide. | Run the toggle through the pane view-transition engine so the layout change is the animation (Phase 1). Make `mod+b` instant. |
| 2 | HIGH | Purpose and cohesion | `apps/web/src/panes/use-open-thread.ts:21`, `apps/web/src/panes/frame/pane-header.tsx:64` | Opening a thread (`openThreadPane`) skips `animatePanes`, so it teleports. Closing goes through `animatePanes`. Entrance and exit don't match, and threads are the most common pane. | Wrap pointer-initiated thread opens in `animatePanes`. Thread panes enter from the right and exit to the right. |
| 3 | HIGH | Physicality | `apps/web/src/styles/globals.css:394-411` | Staying panes show only their *new* snapshot, anchored left-top, inside a group that resizes. Right-aligned controls (header actions, composer send) are cropped until the group reaches full size, then pop in. | Give each pane's right-aligned controls their own view-transition name anchored right-top so they move with the right edge. |
| 4 | HIGH | Stability | `apps/web/src/components/chat/stream/use-stream-virtualizer.ts:9`, stick-to-bottom | A newly mounted stream (split pane, conversation switch) paints, then moves by about one row. Rows start at the 56px estimate and are corrected after paint. Seen twice in the recording but not yet reproduced on the fixture. | Reproduce with the `page-performance` layout-shift harness, then anchor to the bottom before first paint and reserve media size (Phase 3). |
| 5 | MEDIUM | Cohesion | `globals.css:387-455` | One pane motion uses 200ms `--ease-emphasised` for the group, 150ms for exit, 100ms `ease` and 150ms `ease` for the placed card, and 150ms `ease-out` for the drag lift. These read as separate objects. | One family: 200ms for the group and entrances, 150ms for exits, all on the new `--ease-out`. |
| 6 | MEDIUM | Easing | `packages/ui/src/styles/theme.css:263-267` | Tailwind's default `ease-out` (`0, 0, 0.2, 1`) is weak and used in about 20 places. `--ease-emphasised` duplicates a strong ease-out under another name. | Override `--ease-out` and `--ease-in-out` in `@theme` with Emil's curves. Alias, then delete `--ease-emphasised`. |
| 7 | MEDIUM | Interruptibility | `packages/ui/src/lib/popup.ts:24-25` | Every menu and popover uses tw-animate keyframes (`zoom-in-98`, 100ms, browser `ease`). They restart from zero when reopened mid-close, and exit equals entrance. | Base UI `data-starting-style` and `data-ending-style` transitions on `opacity` and `scale`: 150ms in, 100ms out. |
| 8 | MEDIUM | Origin and frequency | `packages/ui/src/components/overlays/tooltip.tsx:31-35` | Tooltips scale 95% from their centre, not their trigger. There is no `Tooltip.Provider`, so in the message toolbar every tooltip waits its full delay. | Origin from the trigger, 125ms. Mount one `TooltipProvider` so neighbouring tooltips open instantly with `data-instant` at 0ms. |
| 9 | MEDIUM | Feedback | `packages/ui/src/lib/styles/buttons/button-variants.ts:9, 40-42` | The base button already transitions `scale` but never sets it. Only the `mail` and compact variants press, so Send, Resolve, Join and dialog buttons feel dead. | `active:scale-97` on the base button. Remove the per-variant duplicates. |
| 10 | MEDIUM | Performance | `apps/web/src/panes/drag/drag-overlay.tsx:77` | The drop zone uses `backdrop-blur-md` over a pane-sized area while animating `width` and `height`. This is the heavy blue blur in the recording. | Drop the blur; use the tinted fill and ring only. Keep the size transition (one absolute element) on `--ease-out`. |
| 11 | LOW | Easing | `packages/ui/src/components/ui/dialog/sheet.tsx:43` | Sheets enter and exit at 300ms. | Exit at 200ms. |
| 12 | LOW | Duration | `apps/web/src/components/chat/stream/reading/jump-to-unread.tsx:31` | The unread pill fades in over 300ms with no direction. | Enter in 200ms from `translateY(-4px)`, exit in 150ms. Opacity only under reduced motion. |
| 13 | LOW | Physicality | `apps/web/src/components/shell/rail/rail-link.tsx:82` | The rail badge pops from `scale(0.6)`. | Start at `scale(0.9)`. |
| 14 | LOW | Accessibility | `tooltip.tsx:33`, `sidebar.tsx:115` | No reduced-motion handling. The panes, popups and disclosures already handle it. | Covered by the rewrites in findings 1 and 8. |

### Before and after

| Before | After | Why |
|---|---|---|
| Sidebar: panel snaps to 0, container `transition-[left] 200ms ease-linear` | One view transition: sidebar snapshot leaves by `translateX(-100%)` while the main card's group moves and widens, 200ms `--ease-out` | Layout and motion are the same event; nothing is clipped |
| `mod+b` animates | `mod+b` instant | Keyboard actions never animate |
| `openThreadPane` instant, close animated | Both through `animatePanes`: enter from `translateX(16px)` and opacity 0 in 200ms; exit to `translateX(16px)` and opacity 0 in 150ms | Same direction both ways, and exit is faster than entrance |
| Right-aligned header controls cropped, then pop in | `view-transition-name: pane-<id>-end`, `object-position: right top` | Controls ride the edge they're attached to |
| Pane parts at 100, 150 and 200ms with `ease` and `--ease-emphasised` | 200ms group and entrance, 150ms exit, all `--ease-out` | One object, one timing family |
| `ease-out` = `cubic-bezier(0, 0, 0.2, 1)` | `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` | Built-in curves are too weak |
| `data-open:animate-in zoom-in-98 duration-100` | `transition-[opacity,scale] duration-150 ease-out data-starting-style:scale-97 data-starting-style:opacity-0 data-ending-style:…` with a 100ms exit | Interruptible, and exit faster than entrance |
| Tooltip `zoom-in-95` from centre, no provider | `origin-(--transform-origin)`, 125ms, provider, `data-instant:duration-0` | Grows from its trigger; the second tooltip is instant |
| Buttons have no `:active` | `active:scale-97` on the base button | Confirms the press |
| Drop zone `backdrop-blur-md` | No blur | A full-pane blur repaints every frame of a drag |
| `starting:scale-60` | `starting:scale-90` | Nothing appears from nearly nothing |

### Missed opportunities

1. **Reaction toggle.** The count changes in place with no press response. Add the shared `scale(0.97)` press and a 150ms vertical roll of the number. Clicked tens of times a day, so it stays this small.
2. **Thread origin.** When a thread opens from "N replies", the open-thread highlight on the root message should land in the same frame the pane begins to enter, so cause and effect read as one gesture. This is a check in Phase 1, not a new animation.

Nothing else qualified. The palette, tabs, conversation switch, rows and message toolbar are already right because they are instant.

## Plan

Each phase is one PR. Review each with `review-animations` and check it at 10% speed before merging.

### Phase 0: Motion tokens (`packages/ui/src/styles/theme.css`)

```css
@theme {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
}
```

- Point `--ease-emphasised` at `var(--ease-out)`, move its users (seven `ease-emphasised` classes and the pane rules in `globals.css`) to `ease-out`, then delete it.
- Leave hover and colour transitions at `--default-transition-timing-function` (`ease`) and 120ms.
- Durations become a rule, recorded in `DESIGN.md`: 100ms exits and presses, 125ms tooltips, 150ms popovers and menus, 200ms layout, panes and sidebar, 300ms sheets and modals entering. Nothing else.

### Phase 1: Layout motion (sidebar and panes)

1. Generalise `animatePanes` in `apps/web/src/panes/pane-motion.ts` into `animateLayout(update, { source })`. When `source === "keyboard"` or reduced motion is set, it calls `update()` directly.
2. **Sidebar:** `SidebarToggle` calls `animateLayout(toggleSidebar)`. The `mod+b` handler calls `toggleSidebar` directly.
   - Give `[data-slot=sidebar-container]` `view-transition-name: sidebar` and the titlebar and tab strip `view-transition-name: shell-top`.
   - Sidebar entrance and exit: `translateX(-100%)` ↔ `0` at 200ms `--ease-out`. The main card group animates position and size, with its new snapshot anchored left-top so content travels with its left edge.
   - Remove `transition-[left,right] duration-200 ease-linear` and the offcanvas `left` offset from `sidebar.tsx:115`.
3. **Threads:** pointer paths through `useOpenThread` call `animateLayout(() => openThreadPane(…))`. In the CSS, the new pane enters with `@keyframes pane-enter { from { opacity: 0; transform: translateX(16px) } }` at 200ms, and the leaving pane exits with `pane-exit` to `translateX(16px)` and opacity 0 at 150ms, both `--ease-out`. Split and drag still use `scale(0.97)`, since they come from a drop zone, not an edge.
4. **Right edge:** the pane header's trailing action group and the composer's trailing group get `view-transition-name: pane-<id>-end` (`-end-composer` for the composer). Add `::view-transition-old/new(.pane-end) { object-position: right top }` so they glide with the right edge.
5. **One family:** group 200ms, entrances 200ms, exits 150ms, placed card 150ms in and 100ms out, all `--ease-out`. Delete the separate `ease` values at `globals.css:448-455`.
6. **Settle in one frame:** after `transition.finished`, the DOM must already be final. Add a test asserting the pane header's actions are visible on the first frame after `finished`, which catches the three-state flash.

### Phase 2: Primitives (`packages/ui`)

1. `POPUP_MOTION` (`lib/popup.ts:24`):
   ```
   origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-out
   data-starting-style:scale-97 data-starting-style:opacity-0
   data-ending-style:scale-97 data-ending-style:opacity-0 data-ending-style:duration-100
   motion-reduce:transition-opacity
   ```
   Modals keep a centre origin: Base UI sets no `--transform-origin` on dialogs, so it falls back to centre. Give `MODAL` a 200ms entrance and keep the 150ms exit. The overlay fades over 200ms in and 150ms out. The palette stays `animate-none`.
2. Tooltip: the same transition pattern at 125ms with `origin-(--transform-origin)`, `data-instant:duration-0` and `motion-reduce:transition-opacity`. Export `TooltipProvider` and mount it once at the app root with `delay={500}`.
3. Buttons: add `active:scale-97` to `BUTTON` and delete it from `mail`, compact and `icon-button-looks.ts`.
4. Sheet: `data-ending-style:duration-200`.

### Phase 3: Stream stability

1. Reproduce with the `page-performance` skill's layout-shift harness. Open a split pane, switch conversations from the palette, and open a conversation with images, logging `scrollTop` and the first row's rect for 10 frames after mount.
2. Hypothesis A: the first paint uses the 56px estimates, then stick-to-bottom corrects. Fix: measure mounted rows and set `scrollTop` to the bottom in a layout effect before paint.
3. Hypothesis B: unfurls and images without reserved dimensions grow after load. Fix: reserve size from metadata, following `no-layout-shift`.
4. Done when the first row's rect is identical across the 10 frames after mount, for each of the three flows.

### Phase 4: Polish

Drop-zone blur (finding 10), unread pill (12), rail badge (13) and reaction press with count roll (missed opportunity 1).

### Keep instant (don't "fix")

Command palette and its overlay, tab switching, conversation switching, keyboard pane commands (`pane-keys.tsx` already skips motion), sidebar row hover and selection, the message hover toolbar, list keyboard navigation, and `mod+b` after Phase 1.

## Verification

- **Motion spec:** `apps/web/e2e/design-specs/motion.spec.ts` samples rects every animation frame. It asserts that during a sidebar toggle the main card's left edge never moves more than 40px in one frame (today 300px), and that a thread pane's rect changes over at least 6 frames on open and on close (today 0 on open).
- **Feel check:** run each interaction at 10% (`Animation.setPlaybackRate` 0.1, or the DevTools Animations panel). Check that nothing is clipped mid-motion, that nothing pops in after the motion ends, that one object moves at one speed, and that reopening a menu mid-close retargets instead of restarting.
- **Reduced motion:** with `prefers-reduced-motion: reduce`, panes and the sidebar change instantly; popups and tooltips fade with no scale.
- **Checks:** `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`, then `50-split-panes.spec.ts` and the new motion spec.

## Built

- **Tokens:** `--ease-out` and `--ease-in-out` carry Emil's curves; `--ease-emphasised` is gone.
- **Layout motion:** `animateLayout` (`apps/web/src/panes/pane-motion.ts`) runs every pointer-driven layout change as one view transition: the sidebar toggle, thread opens from links, and every pane command. The sidebar, tab bar and each card get their own group, so they move together. Threads and agent runs (`data-pane-docked`) slide in from and out to the trailing edge. Trailing controls marked `layout-end` ride the card's right edge instead of being cropped. Keyboard paths and reduced motion stay instant.
- **Primitives:** popups, modals, overlays and tooltips use transitions (retarget mid-close) with a faster exit; one `TooltipProvider` at the root; `active:scale-97` on every button; sheet exit at 200ms.
- **Stream stability:** both hypotheses were wrong. Traced on the fixture, a new pane's stream rendered no rows for two frames because the virtualizer had not measured its scroller yet, so the pane entered empty and its rows popped in. `use-stream-virtualizer.ts` now seeds `initialRect` and `initialOffset`, so rows mount in the first commit already at the bottom. A second, sub-pixel shift came from a backed link favicon whose `p-px` shrank the image on load; it now scales instead.
- **Polish:** no drop-zone blur, unread pill slides with its fade, rail badge enters from 90%, reaction pills press and their counts roll the way they changed.
- **Tests:** `50-split-panes.spec.ts` asserts that a pane's rows never move after they appear, that a pointer sidebar toggle animates the sidebar and main card groups while `mod+b` animates nothing, that a thread slides in and out, and that reduced motion plays no view transition. The Activity preview and divider tests there fail on clean `main` too.
- **Not yet measured:** the conversation-switch and image-heavy flows from Phase 3, and the per-frame 40px sidebar threshold.
- **Frames at 10% speed:** `motion-audit/after-sidebar-collapse-10pct.png`, `after-thread-open-10pct.png`, `after-thread-close-10pct.png`.

## Round 2: sidebar against Capy

Two recordings from 2026-11-21 (Avazal desktop and Capy, both 120fps) were traced edge by edge.

- **Capy** moves the sidebar, the content and the right panel as one object on a strong ease-out: about 150ms to close and 200ms to open, with nothing clipped and nothing landing late.
- **The Avazal recording predates `3e95c080`.** The main view jumps in one frame and the sidebar then slides over clipped text, which is the original finding 1. The installed app needs a rebuild to show Phases 0 to 4.
- **The 760px reading column (#484) broke the sidebar motion.** Each card's snapshot is pinned left-top, so a centred column jumped about 140px the wrong way in the first frame and then slid back. The message scroller is now `layout-centre`: its own group, pinned centre-top, so the column glides one way across the whole toggle.
- **Close is faster than open.** `animateLayout(update, { leaving })` sets `data-layout-leaving`, which shortens every group to 150ms. Opening stays at 200ms, matching Capy.

| Frame | Before (column `x`) | After (column `x`) |
|---|---|---|
| Close, 0 | 638 (jumped +140) | 498 |
| Close, settled | 348 | 348 |
| Open, 1 | 220 (jumped −128) | 365 |
| Open, settled | 493 | 497 |

![Sidebar close and open mid-motion at 10%](motion-audit/after-sidebar-column-10pct.png)

## Round 3: thread open

Charlie's recording from 2026-11-22 (60fps, 252 frames) has one open (frames 146–152) and two closes (76–80, 211–219). It was traced edge by edge, then reproduced in headless Chromium on `/dev/chat` (1440×900, `#design`) by pausing every view-transition animation and seeking it one 60fps frame at a time. The macOS Devbox tier did not run: the workspace refused `bash scripts/cloud/session.sh`.

What read as aggressive, in Charlie's frames:

- **The column jumped the wrong way (146).** With the default Wide width, the message scroller was still its own `layout-centre` group, pinned centre-top. Its new, narrower snapshot was centred inside a group that was still wide, so text jumped right (238px in the repro) and then slid back left for 150ms, landing after the card (151–152). On close (211–219) the wide snapshot was centred in the narrow group, so the first words of every line were cropped at the card's left edge.
- **The pane ghosted over the card (146–147).** The pane faded in at its final position with 16px of travel while the card's edge was still 300px to its right. For two frames the thread read as a transparent sheet over the channel's text.
- **Everything happened in two frames.** The card covered 34% of its distance in the first frame and 87% by the fourth (200ms `--ease-out`), and the close used the same 200ms because closing a pane never set the leaving flag.
- **The new header's controls landed early.** Controls that exist only in the new layout faded in from frame 1 at their final position, mid-card, while the edge was still far away.

What changed:

- `layout-centre` applies only when the Centred reading column is chosen. In Wide, the stream is part of the card's own left-pinned snapshot, so it never moves.
- A docked pane now slides the full width of its slot, `translateX(100%)` with no fade. The pane's edge and the card's edge share one curve, so they meet as a single seam from the first frame.
- `animateLayout` sets `data-layout-pace` from which docked panes appear or disappear. A thread opening runs every group at **280ms on `--ease-sheet`**. A thread closing runs at **200ms on `--ease-sheet`**. The sidebar keeps 200ms open and 150ms close on `--ease-out` (the `leave` pace replaces `data-layout-leaving`).
- Parts that exist only in the new layout fade in over the second half of the motion, when the edge is within a few pixels of rest.

| Frame (ms) | Before card right | Before pane | After card right | After seam (pane − card) |
|---|---|---|---|---|
| Open 0 | 1432 | 16px off, 0% | 1432 | 0 |
| Open 1 (17) | 1271 (−161) | 34% opaque, 296px under the card | 1362 (−70) | 1 |
| Open 2 (33) | 1145 (−126) | 60% | 1272 (−90) | 3 |
| Open 3 (50) | 1063 (−82) | 78% | 1158 (−114) | 4 |
| Open 6 (100) | 972 | 97% | 1006 | 7 |
| Open, settled | 956 at 167ms | | 956 at 267ms | 8 (the pane gap) |
| Close 1 (17) | 1117 (+161), text cropped | 56% | 1059 (+103) | 6 |
| Close, settled | 1432 at 167ms | | 1432 at 183ms | |

The column's left edge sits at 329 on every after frame, open and close. Before, it went 567 → 329 over open and was cut at 306 for the first 67ms of close.

`50-split-panes.spec.ts` freezes the first frame of a thread open and asserts that the pane's edge sits on the card's edge (the old code fails at −296). It also pins the 280ms open and 200ms close.

| Before | After |
|---|---|
| ![Thread open before, 33ms](motion-audit/round3-before-thread-open.png) | ![Thread open after, 50ms](motion-audit/round3-after-thread-open.png) |
| ![Thread close before, 17ms](motion-audit/round3-before-thread-close.png) | ![Thread close after, 17ms](motion-audit/round3-after-thread-close.png) |

Not measured here: the desktop build on WebKit-free Electron, and real-speed frame pacing. This sandbox's headless Chromium delivers only a few `requestAnimationFrame` ticks per transition, so the per-frame numbers come from seeking the paused animations instead.

## Round 4: one clock for every plane

Charlie's recording from 2026-11-29 (120fps, a Todo item opened and closed beside `#team`) still read as aggressive. Every plane now runs through the one `animateLayout` path on one curve and two durations. The per-surface paces (`data-layout-pace`, `dock-open`, `dock-close`, the `leaving` option) are gone.

What read as aggressive:

- **Open lunged.** A docked open ran 280ms on `--ease-sheet`, which covers a quarter of the pane's travel in the first 60fps frame. The sidebar's 200ms `--ease-out` was worse: 34% in the first frame.
- **Close was a wipe, not an exit.** The leaving pane sat at `z-index: -1`, and the card's edge reached 80–90% of its growth within ~30ms, covering the pane instead of letting it leave the way it came.
- **The content flipped in frame 1.** `::view-transition-old(*)` was hidden, so the card showed its new layout (breadcrumb instead of tabs, fewer columns) inside a box that was still wide, and the wide layout cropped on close.
- **Header controls arrived late.** `layout-end` parts faded in after half the move, about 170ms in, after the edge already looked landed.
- **Agent runs skipped the path.** `useRunLinkClick` opened its pane without `animateLayout`, so it popped in.

What changed:

- `--ease-layout: cubic-bezier(0.4, 0.55, 0.5, 1)` drives every plane group. `layout-open` is 260ms and `layout-close` 200ms. `animateLayout` marks a change as closing when a pane or the sidebar goes away.
- The leaving pane's group sits above its neighbours and slides out the way it came, while the card's edge follows on the same clock.
- Old and new snapshots of a resized card crossfade over the first half of the move with up to `--blur-layout` (2px). `layout-end` and `layout-centre` parts ride their card's edge and crossfade in place, so they land with it.
- `animateLayout` applies the update in one frame when the last input was a key, for every caller. Reduced motion keeps the crossfade without movement or blur.

Measured in headless Chromium (1440×900) by pausing every view-transition animation and seeking it one 60fps frame at a time. "Largest step" is the biggest single-frame move of the leading edge as a share of its travel. "Moving" is how long the edge keeps moving at least 1% a frame.

| Surface | Travel | Before open | After open | Before close | After close | Close moving, before → after |
|---|---|---|---|---|---|---|
| Todo item | 476px | 24.0% | 10.4% | 31.1% | 13.5% | 133 → 183ms |
| Thread | 476px | 24.0% | 10.4% | 31.1% | 13.5% | 133 → 183ms |
| Canvas comments | 476px | 24.0% | 10.4% | 31.1% | 13.5% | 133 → 183ms |
| Agent run | 476px | instant | 10.4% | 31.1% | 13.5% | 133 → 183ms |
| Split | 476px | 33.8% | 10.4% | 33.8% | 13.5% | 117 → 183ms |
| Sidebar | 293px | 33.8% | 10.4% | 43.6% | 13.5% | 100 → 183ms |

On every close the leaving pane is now above the card (it was below), and the card's old content is still 75–81% visible on frame 1 instead of 0%.

"Every plane opens and closes as one gentle seam, frame by frame" in `50-split-panes.spec.ts` asserts the largest step (≤15%), the visible close (≥150ms), the leaving pane on top and visible, the seam between pane and card, and the old content on frame 1, for thread, split and sidebar. On the old code it fails all six flows: 24.0–43.6% steps, leaving pane underneath, old content 0 on frame 1. "A thread opened and closed from the keyboard changes in one frame" fails on the old code too, because both changes played a view transition.

Each strip shows every other 60fps frame, before on the left and after on the right, open then close.

| | Light | Dark |
|---|---|---|
| Todo item | ![Todo item light](motion-audit/planes-todo-item-light.jpg) | ![Todo item dark](motion-audit/planes-todo-item-dark.jpg) |
| Thread | ![Thread light](motion-audit/planes-thread-light.jpg) | ![Thread dark](motion-audit/planes-thread-dark.jpg) |
| Canvas comments | ![Comments light](motion-audit/planes-comments-light.jpg) | ![Comments dark](motion-audit/planes-comments-dark.jpg) |
| Agent run | ![Agent run light](motion-audit/planes-agent-run-light.jpg) | ![Agent run dark](motion-audit/planes-agent-run-dark.jpg) |
| Sidebar | ![Sidebar light](motion-audit/planes-sidebar-light.jpg) | ![Sidebar dark](motion-audit/planes-sidebar-dark.jpg) |

Not measured here: the desktop Electron build and real-speed frame pacing on a display. The cloud session scripts were not used; everything ran on the hermetic e2e stack in headless Chromium.

## Round 5: spring slide, no flash

Charlie's recordings from 2026-11-29 and 2026-11-30 (dark, a Todo item opened and closed on #971) still read as jarring. Six variants (A–F) were recorded side by side and Charlie picked **D, spring slide**.

What read as jarring on #971:

- **A colour flash.** For two or three frames the card held two half-opacity copies of its content, both blurred, so the dark backdrop showed through: text doubled, the blue New item button and the coloured chips ghosted twice, then the new layout popped in at full contrast. Mean card luminance dipped 5.6–12.7/255 in dark (thread, sidebar open, Todo item); light mode had no measurable dip.
- **The pane slid the full width beside a split.** Its slide always started at 100% of its own width, while the card's edge beside it moved only as far as the pane's column, so a gap opened at the seam (139px when a thread closed beside a split).

What changed:

- `--ease-layout` is a `linear()` spring with no overshoot. `layout-open` is 300ms and `layout-close` 240ms; the edge stops moving about 233ms and 200ms in.
- The card shows its final layout from frame 1. The old snapshot is hidden and the new one is not animated, so nothing crossfades, dims or blurs: only the edge moves. `--blur-layout` and the `layout-in` / `layout-out` keyframes are gone.
- `animateLayout` measures how far the card's edge travels when a docked pane opens or closes and sets `--dock-travel`, so the pane slides exactly that far and stays one seam with the card, beside a split too.
- Reduced motion fades the new layout in over the old one, which stays opaque, over half the duration with no movement, so it never dims either. Only a pane that leaves fades out. Keyboard changes stay instant.
- A docked pane that replaces another without moving the card's edge slides its full width, as before.

Measured in headless Chromium (1440×900), seeking every view-transition animation one 60fps frame at a time:

| Flow | Travel | Largest step open / close | Moving open / close | Deepest luminance dip, dark: #971 → D |
|---|---|---|---|---|
| Todo item | 476px | 14.2% / 17.4% | 233 / 200ms | 5.6 / 6.6 → 0.2 / 0.0 |
| Thread | 476px | 14.2% / 17.4% | 233 / 200ms | 11.1 / 12.7 → 1.7 / 0.0 |
| Thread beside a split | 196px | 14.2% / 17.4% | 233 / 200ms | — |
| Split | 476px | 14.2% / 17.4% | 233 / 200ms | — |
| Sidebar | 293px | 14.2% / 17.4% | 233 / 200ms | 9.1 / 0.0 → 0.0 / 0.0 |

"The main card never dims or flashes while a plane moves" in `50-split-panes.spec.ts` screenshots the card every frame for thread, sidebar and Todo item open and close, in light and dark, and fails when the mean luminance drops more than 1% (2.55/255) below both endpoints. On #971 it fails five of the six dark flows. "Every plane springs open and closed on its final layout as one seam" now includes a thread beside a split, which fails at 139px on the full-width slide.

Each strip is the Todo item every other 60fps frame from the click, zoomed on the card's right half: #971 on top, D below.

| | Open | Close |
|---|---|---|
| Dark | ![Open, dark](motion-audit/flash-todo-open-dark.jpg) | ![Close, dark](motion-audit/flash-todo-close-dark.jpg) |
| Light | ![Open, light](motion-audit/flash-todo-open-light.jpg) | ![Close, light](motion-audit/flash-todo-close-light.jpg) |

Worst-case content (break-ui): a 140-character Todo title, an empty Todo item, a long thread, a 1100px window and three columns, in light and dark. Titles truncate and wrap as at rest, the empty item keeps its layout, and the narrow window shows one pane at a time with no motion artefacts. One case remains: opening a thread with three columns reuses the third column for the thread and moves it beside the conversation, so the card visibly travels across, as it does when panes are reordered.

Not measured here: the desktop Electron build and frame pacing on a real display.

## Remaining cleanup

1. **Rebuild the desktop app** (`/update-local`). Charlie's recordings show the build from before the motion work.
2. **New tab drop is broken on `main`.** "A tab dragged into a New tab moves there and leaves the strip" fails since #485: the New tab stays in the strip.
3. ~~**Activity tests.**~~ ✓ Done. Both tests predated #468, which moved the Notifications list into the inner sidebar and retired the list/preview split. They now open Notifications from the rail, open a thread beside the conversation with the list still showing, and widen the list with the sidebar divider, which survives a reload.
4. ~~**Images can't be measured on `/dev/chat`.**~~ ✓ Done. `/dev/chat` already drew its images from `/dev/images/fixture.svg`; the rejections came from the e2e stack, whose sandbox chat provider failed every `fileStream` with `Rejected`. It now serves `packages/fixtures/assets/fixture-image.png` (1440×900) for image files, and the `media` chat seed adds `#media-wall`: 30 messages of single images and 2–4 tile grids in three shapes, plus a thread of image replies.
   - Measured with `55-chat-media-stability.spec.ts`, which samples `scrollTop`, the first visible row and every row and image tile each frame: opening `#media-wall`, switching back from the sidebar, switching from the palette, opening it in a split pane, and opening the image thread. Each flow got 97–124 frames after its first tile appeared, with all tiles loaded (11, 11, 11, 10 and 4). Nothing moved after it first appeared; `scrollTop` changed once, at mount, straight to the bottom. Before the fix the same flows also held still, but with 0 tiles loaded and 590 `chat file failed` warnings. Size reserved from `imageSize` and the `initialRect`/`initialOffset` seeding already hold, so no stream code changed. Without the reserved height the spec fails on the open and thread flows (rows jump by 236px and reply tiles shrink from 260 to 122px).
5. ~~**Agent composer motion.**~~ ✓ Done. The composer pieces had already stopped animating (#510, #528); the agent status line, status pill and pinned run bar now use `@starting-style` transitions on `--ease-out` with an opacity-only reduced-motion path, and tw-animate is removed.
6. ~~**Layout-property transitions.**~~ ✓ Done. `sidebar-item-button.tsx` no longer transitions size; the recipient chip's remove button has a fixed slot and fades opacity only.
7. ~~**Per-frame sidebar assertion.**~~ ✓ Done. "The sidebar glides the card and the centred column one way, frame by frame" pauses close and open with the Centred column, seeks them in 2% steps and asserts the card's and column's left edges move one way, under 40px a step. 10% steps can't carry a 40px bound: `--ease-out` covers about 40% of the card's 293px in the first 10%. Without `layout-centre` the test fails at close frame 0, column 481.5 → 628 (+146.5).
