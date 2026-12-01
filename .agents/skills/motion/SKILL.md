---
name: motion
description: Avazal's motion system. Use before adding or changing any transition, animation, keyframe, `starting:` style, view transition or duration in apps/web or packages/ui, or when something "animates wrong", "feels slow" or "jumps".
---

# Motion

## Workflow

Every UI animation follows Emil Kowalski's workflow ([aiforui.dev/build-something-new](https://aiforui.dev/build-something-new)), in this order:

1. **Prototype** (`prototype`) when the direction is open: build several genuinely different versions behind a switcher, record each at real speed and slow motion, and let Charlie pick. Skip it only when the design is already decided.
2. **Animate** (`animate`) the chosen version: whether to animate at all, then the tool, properties, curve and duration.
3. **Break it** (`break-ui`) with worst-case data and fix what breaks.
4. **Review** (`review-animations`) the motion that will ship. A Block means fix it and review again. Only an Approve opens the pull request.
5. **Learn taste** (`learn-taste`): turn Charlie's corrections into rules, with their reasons, in `DESIGN.md`, this skill or `docs/design/motion-spec.md`, once Charlie approves them.

Every motion pull request includes real-speed recordings.

## System

Read `docs/design/motion-spec.md` first. It holds the frequency tiers, the token table, how the planes (sidebar, main card, panes, popovers, sheets) move against each other, and which primitive to use.

- **No raw durations or curves.** Use the tokens in `packages/ui/src/styles/theme.css` (`duration-enter`, `duration-exit`, `duration-reveal`, `var(--transition-duration-*)`, `ease-out`, `ease-sheet`). `duration-150`, `200ms`, `ease-[…]` and `cubic-bezier(…)` fail `packages/ui/src/styles/motion-tokens.test.ts`. A new role gets a new token and a spec row, not a literal.
- **Four primitives.** `ENTER_MOTION` and `motionTiming` (`packages/ui/src/lib/motion.ts`), `POPUP_MOTION` / `MODAL` (`packages/ui/src/lib/popup.ts`), `animateLayout` (`apps/web/src/panes/pane-motion.ts`), and the `layout-end` / `layout-centre` utilities. Don't hand-roll keyframes or view-transition CSS for a case one of them covers.
- **Keyboard and high-frequency actions don't animate.** Hover and colour feedback use the default duration, so write `transition-colors` with no `duration-*`.
- **Close is faster than open.** Exits use the `*-exit` / `*-close` tokens.
- **Only `transform` and `opacity` move.** Reduced motion keeps the opacity and drops the movement.
- **Verify at 10% speed** and with `prefers-reduced-motion` on before you ship.

## Recommendations

Learned from the plane-motion rounds (#971, #982), approved by Charlie.

- **No plane covers more than ~15% of its travel in one 60fps frame.** Big first frames read as aggressive, even at 200ms. Prefer a spring with no overshoot (`--ease-layout`) to a strong ease-out for large moves.
- **Never crossfade or blur two copies of the same card.** Half-opacity copies let the backdrop through, so the card dims and flashes, worst in dark mode. Show the final layout from the first frame and move only its edge. If something must fade, keep the outgoing copy opaque underneath. Back it with a per-frame brightness check.
- **One thing moves, in one direction, at one pace.** A pane and the edge it meets move as one seam on one curve, the same distance. Mixing a spring on one with a glide-and-fade on the other gives the eye two motions to follow (why D beat F in #982).
