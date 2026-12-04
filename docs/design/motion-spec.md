# Motion spec

Every duration and custom curve in the app is a token in `packages/ui/src/styles/theme.css`. Use shared primitives rather than raw milliseconds or `cubic-bezier`. The [motion-token tests](../../packages/ui/src/styles/motion-tokens.test.ts) check raw values, no overshoot, and faster layout exits. The [split-pane browser spec](../../apps/web/e2e/specs/50-split-panes.spec.ts) checks frame budgets, seams, and brightness. See the [motion audit](motion-audit.md) for the history behind these rules. The rules themselves come from `.agents/skills/emil-design-eng`, `review-animations`, `choreograph` and `animation-performance`.

## Frequency tiers

How often an action happens decides whether it animates at all.

| Tier | Examples | Motion |
|---|---|---|
| Keyboard or 100+ times a day | ⌘K palette, tab and conversation switches, keyboard pane commands, row selection, toggling agent mode | State changes in the same frame. No entrance or layout motion; simple pointer feedback is the next tier. |
| Pointer feedback | Hover, press, focus, colour and ring changes | `hover` on colour, shadow and opacity only. Buttons use `control` and never scale on press; they share the one `FOCUS_RING` (Paper "Avazal 2", "Todo · toolbar · round 4"). |
| Occasional, pointer-triggered | Menus, popovers, tooltips, the sidebar, opening and closing panes, sheets, dialogs | Short motion: `--ease-out` for popups, `--ease-layout` for every plane, `--ease-sheet` for sheets |
| Rare and ambient | Collaborator marks lingering, shimmer, typing dots, New tab dither | Long tokens (`linger`, `shimmer`, `typing`), or the [backdrop's independent paint](shell-nav-spec.md#new-tab-on-launch). Nothing waits on them. |

Nothing ever uses `ease-in`, `transition: all`, a bounce, or a stagger on high-frequency UI.

## Tokens

Use [theme.css](../../packages/ui/src/styles/theme.css) for values. The same duration role is exposed as `duration-<role>` in Tailwind and `var(--transition-duration-<role>)` in CSS. Use `--ease-out` for elements that enter, exit or respond, `--ease-sheet` for sheets, and `--ease-in-out` when repositioning something already visible outside a plane. Exits are faster than entrances; tooltips use the same `tooltip` token both ways. Use `reveal` for disclosures, image fades, and skeleton swaps. Use the default `hover` timing and curve for simple color changes; use `control` and `--ease-out` for button feedback.

Use the role name even when its current value matches another role. The token check rejects raw Tailwind durations such as `duration-150`, arbitrary duration or easing utilities, raw CSS times and literal WAAPI easing. Read WAAPI timing through `motionTiming`, not through a new per-component number or curve.

- Use `tick` (250ms, linear) for [media scrub progress](video-player-spec.md#inline-111) between media updates. The [shared fill](../../packages/ui/src/hooks/media/use-media-fill.ts) writes `--fill` and `--buffer` without per-frame React renders. While playing and hovered or dragged, paint on each frame with no glide; reduced motion also drops the glide.
- Use `--send-grace` (1s) / `--send-grace-files` (4s) for when an [outbox message](../../apps/web/src/components/chat/stream/outbox/outbox-message.tsx) starts looking stalled. These are waiting thresholds, not entrance durations.
- On [New tab](shell-nav-spec.md#new-tab-on-launch), the search lifts on `sheet` with `--ease-sheet`; the greeting enters on `reveal` and fades away on `exit`. The old 700ms `backdrop` fade no longer has a token or a caller. The dither remains as ambient paint, not an entrance transition.

### Plane frame budget

Use `--ease-layout`, the critically damped, no-overshoot spring. Aim for at most about 15% of total travel in any 60fps frame on open. Closing can move faster, but the [browser test](../../apps/web/e2e/specs/50-split-panes.spec.ts) caps both directions at 18%. That is a regression ceiling, not the opening target. The test samples one 60fps frame at a time and expects the edge to settle at least 40ms before the token's full duration and to remain visibly in motion for at least 150ms on close. The [recorded comparison](motion-audit.md#round-5-spring-slide-no-flash) measured a 14.2% opening step and a 17.4% closing step, settling around 233ms and 200ms respectively.

## Planes

The shell is made of planes. One user action moves one plane as the lead. Every other plane either moves with it in the same `animateLayout` pass or holds still. `animateLayout` commits the new layout first, so the new content paints on the first frame, then animates the live elements back from their old boxes with transform and opacity only (Web Animations, no snapshots, no `<html>` attributes). Cards that resize reveal or hide their trailing edge with a clipped strip that moves with it. Every plane runs on one clock: `layout-open` when nothing closes, `layout-close` when a pane or the sidebar goes away, always on `--ease-layout`. There are no per-surface paces.

| Plane | Open | Close | Holds still |
|---|---|---|---|
| Sidebar | Slides in from the left edge while the main card narrows with it | Slides out to the left while the main card widens | The rail and the tab bar's position |
| Main card | Never enters or exits. It only changes shape with the sidebar, docked panes and splits. It shows its final layout from frame 1, pinned left-top and clipped by the moving edge. Nothing crossfades, dims or blurs: the card's surface and colours hold steady and only its edge moves | Same | Right-edge controls (`layout-end`) and the reading column (`layout-centre`) ride the edge they belong to and land with it |
| Docked pane: Todo item, thread, canvas comments, agent run | Slides in from where the card's edge lands (beside a split too), the card's edge following on the same curve as one seam | Slides back out the way it came, above the card, as the card's edge follows | The conversation beside it narrows in the same move |
| Split pane | The new pane scales from 0.97 and fades in while its neighbours resize | The leaving pane scales to 0.97 and fades above its neighbours while they fill the gap | The focused edge colour switches in one frame |
| Resting card dim | The `pane-rest` layer fades in over a card that loses focus, `enter` | It fades out over the card that gains focus, `exit`. ⌥⌘← / ⌥⌘→ keep this fade: it is opacity only and never delays input | Everything inside the cards |
| Dropped pane | The new card takes the drop zone's place and settles with its neighbours | — | Everything else in the grid |
| Popover, menu, select, preview card | Pointer: grows from its trigger (`--transform-origin`), scale 0.97 + fade, `enter`. See the [keyboard rule](#reduced-motion-and-keyboard) | Reverse, `exit` | The page underneath. Popups are overlays and never push layout |
| Tooltip | Same as a popover, `tooltip`. Instant when another tooltip was just open (`data-instant`) | `tooltip` | — |
| Dialog | Scales from 0.97 at the centre over a fading backdrop, `modal` | `modal-exit` | — |
| Lightbox | Fades in with its own blurred backdrop while the media scales from 0.97 at the centre, `modal` (`LIGHTBOX`, `LIGHTBOX_STAGE`). A modal is not anchored to its trigger, so it never grows from the thumbnail | `modal-exit` | The page underneath |
| Nested dialog | Opens over its parent; the parent dims to 60% on `modal` (`data-nested-dialog-open`) | The parent returns on `modal-exit` | The parent stays mounted and in place |
| Sheet | Slides from its side, `sheet`, `--ease-sheet` | `sheet-exit` | — |

The same action always moves the same plane in the same direction, and exits leave the way they came. Only one entrance per container: if the pane animates, its content is already there.

## Typing line

The quiet [line above the composer](composer-spec.md#typing-line--quiet-line-29-november-2026) is ambient. It fades in on `enter` after `--typing-delay`, so a single keystroke elsewhere never flashes it. It leaves in the same frame when the last typer stops or their message lands, so a sent message and "is typing" are never on screen together. Only opacity animates. The three dots (`animate-typing-dot`, `apps/web/src/styles/globals.css`) fade from 0.3 to 1 and back over `typing`, each `--typing-dot-stagger` after the last, `ease-in-out`, with no travel. With reduced motion they hold still at 1 / 0.6 / 0.3.

## Reduced motion and keyboard

- Under `prefers-reduced-motion: reduce`, [`ENTER_MOTION`](../../packages/ui/src/lib/motion.ts) and [popups](../../packages/ui/src/lib/popup.ts) keep fading without interpolating translate or scale. The state styles can still set those values; the transition excludes them. `animateLayout` shows entering panes in place, fades leaving panes on top, and fades the sidebar in; layout fades take half their regular open or close duration. The main card never dims. Loops (shimmer, typing, spinners) stop or hold still. CSS utilities that must still fire `transitionend` use `instant`.
- Keyboard-initiated layout and navigation are instant: pane commands, tab and conversation switches, the app palette and agent-mode toggles. `animateLayout` applies the update in one frame whenever the last input was a key. For keyboard-opened menus, the design allows only an in-place `enter` fade, without scale or travel. The [shared popup primitive](../../packages/ui/src/lib/popup.ts) currently uses the same scale-and-fade classes for pointer and keyboard. The [keyboard menu test](../../apps/web/e2e/specs/67-lazy-menus.spec.ts) checks opening, navigation and focus return, not animation. New tab's [in-page search lift](shell-nav-spec.md#new-tab-on-launch) is a separate interaction from the instant app palette.
- Motion never blocks input. Everything is clickable as soon as it is visible, and every transition retargets from its current state when it is interrupted.

## Which primitive

| Case | Primitive | Where |
|---|---|---|
| Something mounts in place (a badge, a status line, a results panel, an incoming tab) | `ENTER_MOTION`, plus a `starting:` offset such as `starting:-translate-y-1` or `starting:scale-96` when it should come from somewhere | `packages/ui/src/lib/motion.ts` |
| A Base UI popup: menu, popover, select, preview card, dialog | `POPUP_MOTION`, or `MODAL` and `OVERLAY` for dialogs | `packages/ui/src/lib/popup.ts` |
| A dialog opened from app state (a store flag, a URL param, a selected message) | `DialogPresence` around the dialog, so it mounts closed-to-open and stays mounted through its exit. Never render a dialog behind `cond ? <Dialog /> : null` or change its `key` on close: both unmount it before the exit plays. Reset a form with a `key` inside the presence callback | `packages/ui/src/components/ui/dialog/dialog-presence.tsx` |
| The layout changes: the sidebar toggles, a pane opens, closes, splits, docks or is dropped | `animateLayout(update)` | `apps/web/src/panes/pane-motion.ts` |
| A control inside a plane that moves with the layout | `layout-end` (right-aligned) or `layout-centre` (centred reading column) | `packages/ui/src/styles/theme.css` |
| A WAAPI animation from JS | `motionTiming("enter" \| "exit" \| "reveal")` | `packages/ui/src/lib/motion.ts` |
| Hover and colour feedback | Plain `transition-colors` / `transition-opacity` with no duration: the default is `hover` | — |

Only animate `transform` and `opacity` (and `background-color`, `color` or `box-shadow` for feedback). Never animate `width`, `height`, `padding` or `margin` where `scale` or a fixed slot gives the same look. `Disclosure` and `Leaving` animate their own height inside a clipped container. The [pane-drop preview](multi-pane-spec.md#drag-and-drop) can animate the width and height of its fixed overlay to show the exact landing box without reflowing the panes; under reduced motion only its opacity transitions. The [shared media scrubber](../../packages/ui/src/components/media/media-scrub.tsx) can thicken its clipped track on hover, drag or focus without changing its fixed hit area or moving any neighbors.

## Adding motion

1. Find the tier. Keep keyboard and high-frequency changes instant except for the explicit feedback cases above.
2. Pick the shared primitive before writing custom keyframes or view transitions. If none fits, add a role token to `theme.css` and document when to use it here in the same change.
3. Use only tokens. If a value can't be a token, add it to `ALLOWED` in `motion-tokens.test.ts` with the reason.
4. Check it at 10% speed (DevTools Animations panel or `Animation.setPlaybackRate`) and with reduced motion on.
