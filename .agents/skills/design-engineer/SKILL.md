---
name: design-engineer
description: Design engineering orchestration skill. Combines animation craft with real-world UI research to build interfaces where every detail compounds into something that feels right. Use when building, reviewing, or polishing any user-facing UI.
---

# Design Engineering

Taste is trained: study great work, reverse-engineer its interactions, and practice the choices that make it feel right. Good defaults and small, often unnoticed corrections compound into an experience people choose over an equally capable tool. See the [craft philosophy](../emil-design-eng/SKILL.md#core-philosophy).

## Referenced skills

- [emil-design-eng](../emil-design-eng/SKILL.md) — animation decisions, easing, springs, CSS transforms, clip-path, gestures, performance, accessibility, and the Sonner principles. Apply it to any motion or transition work. Avazal's [motion rules](../motion/SKILL.md) take precedence over generic examples: its buttons never scale on press, and [the motion spec](../../../docs/design/motion-spec.md#which-primitive) determines when to reuse a primitive instead of writing an animation.
- [gestures](../gestures/SKILL.md) — direct manipulation, including drag, swipe and sheet interactions.
- [references](../../../.claude/skills/references/SKILL.md#reference-companies) — use Mobbin before building any non-trivial pattern; start with the companies in [Avazal's designer skill](../designer/SKILL.md#read-first), then use the research skill's list to find the closest examples.

## Workflow

For Avazal UI, start from [DESIGN.md](../../../DESIGN.md) and the matching Paper board and surface spec. Follow the [design-system skill](../design-system/SKILL.md) for shared components and fixture review. Research informs how to solve the problem; it does not replace the approved design system.

1. **Research first** — before building a UI pattern, invoke `references` to search Mobbin for how leading products handle it. Fetch screenshots, study the layouts, spacing, hierarchy, and interaction patterns.
2. **Design with motion in mind** — use Emil's [decision framework](../emil-design-eng/SKILL.md#the-animation-decision-framework) to decide whether motion earns its place and what purpose it serves. Use Avazal's [motion spec](../../../docs/design/motion-spec.md) for the implementation, easing and duration.
3. **Build with intent** — don't copy references blindly. Understand _why_ a choice was made and adapt it to the current context. Combine the best patterns from research with polished motion.
4. **Review with craft** — use the [Before/After/Why table](../emil-design-eng/SKILL.md#review-format-required) when reviewing UI code. Check both visual design choices and motion quality.
