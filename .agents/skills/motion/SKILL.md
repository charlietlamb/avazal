---
name: motion
description: Avazal's motion system. Use before adding or changing any transition, animation, keyframe, `starting:` style, view transition or duration in apps/web or packages/ui, or when something "animates wrong", "feels slow" or "jumps".
---

# Motion

Read `docs/design/motion-spec.md` first. It holds the frequency tiers, the token table, how the planes (sidebar, main card, panes, popovers, sheets) move against each other, and which primitive to use.

- **No raw durations or curves.** Use the tokens in `packages/ui/src/styles/theme.css` (`duration-enter`, `duration-exit`, `duration-reveal`, `var(--transition-duration-*)`, `ease-out`, `ease-sheet`). `duration-150`, `200ms`, `ease-[…]` and `cubic-bezier(…)` fail `packages/ui/src/styles/motion-tokens.test.ts`. A new role gets a new token and a spec row, not a literal.
- **Four primitives.** `ENTER_MOTION` and `motionTiming` (`packages/ui/src/lib/motion.ts`), `POPUP_MOTION` / `MODAL` (`packages/ui/src/lib/popup.ts`), `animateLayout` (`apps/web/src/panes/pane-motion.ts`), and the `layout-end` / `layout-centre` utilities. Don't hand-roll keyframes or view-transition CSS for a case one of them covers.
- **Keyboard and high-frequency actions don't animate.** Hover and colour feedback use the default duration, so write `transition-colors` with no `duration-*`.
- **Close is faster than open.** Exits use the `*-exit` / `*-close` tokens.
- **Only `transform` and `opacity` move.** Reduced motion keeps the opacity and drops the movement.
- **Verify at 10% speed** and with `prefers-reduced-motion` on before you ship.
