---
name: motion
description: Avazal's motion system. Use before adding or changing any transition, animation, keyframe, `starting:` style, view transition or duration in apps/web or packages/ui, or when something "animates wrong", "feels slow" or "jumps".
---

# Motion

## Workflow

Every UI animation follows Emil Kowalski's workflow ([aiforui.dev/build-something-new](https://aiforui.dev/build-something-new)), in this order:

1. **[Prototype](../prototype/SKILL.md)** when the motion direction is open on an established design: build several genuinely different versions behind a switcher, record each at real speed and slow motion, and let Charlie pick. For new layouts or visual directions, start in [Paper](../designer/SKILL.md#mockups). Skip the picker once the motion direction is decided.
2. **[Animate](../animate/SKILL.md)** the chosen version: whether to animate at all, then the tool, properties, curve and duration.
3. **[Break it](../break-ui/SKILL.md)** with worst-case data and fix what breaks.
4. **[Review](../review-animations/SKILL.md)** the motion that will ship. A Block means fix it and review again. Only an Approve opens the pull request.
5. **[Learn taste](../learn-taste/SKILL.md)**: turn Charlie's corrections into rules, with their reasons, in `DESIGN.md`, this skill or `docs/design/motion-spec.md`, once Charlie approves them.

Every motion pull request includes real-speed recordings.

## System

Use the motion spec to choose the [frequency tier](../../../docs/design/motion-spec.md#frequency-tiers), [lead plane](../../../docs/design/motion-spec.md#planes) and [shared primitive](../../../docs/design/motion-spec.md#which-primitive). Keyboard and high-frequency state changes are instant; see the [keyboard-popup exception and implementation gap](../../../docs/design/motion-spec.md#reduced-motion-and-keyboard). Use [role tokens](../../../docs/design/motion-spec.md#tokens), not raw durations or curves. Use plain `transition-colors` for simple feedback; don't set a custom duration. Check exit and reduced-motion behavior and inspect the change at normal and 10% speed. For direct manipulation use [gestures](../gestures/SKILL.md); for frame-rate or repaint issues, use [animation performance](../animation-performance/SKILL.md).

## Recommendations

Learned from the plane-motion rounds (#971, #982), approved by Charlie.

- **Avoid large first frames.** Even a short move can feel aggressive with a strong ease-out. Use the no-overshoot `--ease-layout` spring: aim for at most about 15% of travel per 60fps opening frame. The [18% test ceiling](../../../docs/design/motion-spec.md#plane-frame-budget) is not the design target.
- **Never crossfade or blur two copies of the same card.** Half-opacity copies let the backdrop through, so the card dims and flashes, worst in dark mode. Show the final layout from the first frame and move only its edge. If something must fade, keep the outgoing copy opaque underneath. Back it with a per-frame brightness check.
- **One thing moves, in one direction, at one pace.** A pane and the edge it meets move as one seam on one curve, the same distance. Mixing a spring on one with a glide-and-fade on the other gives the eye two motions to follow (why D beat F in #982).
