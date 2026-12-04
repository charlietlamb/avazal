---
name: design-engineer
description: Design engineering orchestration skill. Combines animation craft with real-world UI research to build interfaces where every detail compounds into something that feels right. Use when building, reviewing, or polishing any user-facing UI.
---

# Design Engineering

## Referenced Skills

Study and reverse-engineer good interfaces rather than treating taste as personal preference. Small corrections compound; good defaults matter as much as polished motion. The [craft philosophy and review format](../emil-design-eng/SKILL.md#core-philosophy) explain why.

- [emil-design-eng](../emil-design-eng/SKILL.md) — animation decisions, easing, springs, CSS transforms, clip-path, gestures, performance, accessibility, and the Sonner principles. Avazal's [motion rules](../motion/SKILL.md) take precedence: for example, its buttons never scale on press.
- [references](../../../.claude/skills/references/SKILL.md) — use the Mobbin MCP to research real-world UI from top design companies (Attio, ElevenLabs, OpenAI, Intercom, Dub, Cursor, Midday, Peec AI). Apply before building any non-trivial UI pattern to study how the best products handle it.

## Workflow

For Avazal UI, start from [DESIGN.md](../../../DESIGN.md) and the matching surface spec. Research informs how to solve the problem; it does not replace the approved design system.

1. **Research first** — before building a UI pattern, invoke `references` to search Mobbin for how leading products handle it. Fetch screenshots, study the layouts, spacing, hierarchy, and interaction patterns.
2. **Design with motion in mind** — invoke `emil-design-eng` when deciding what should animate, how it should ease, and how fast it should be. Use the animation decision framework to avoid over-animating.
3. **Build with intent** — don't copy references blindly. Understand _why_ a choice was made and adapt it to the current context. Combine the best patterns from research with polished motion.
4. **Review with craft** — use the Before/After/Why table format from `emil-design-eng` when reviewing UI code. Check both visual design choices and motion quality.
