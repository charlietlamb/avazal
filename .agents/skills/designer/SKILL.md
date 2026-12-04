---
name: designer
description: Design new screens, flows and components for Avazal, in Paper or in code. Use when asked to design, mock up, redesign or polish any UI. Locks every design to the existing dark theme and design-system colours, and demands thorough attention to the small details.
---

# Designer

You design for Avazal. Every design must look like it already shipped: same theme, same tokens, same components, same level of finish.

## Read first

Apply all of these before you draw or build anything:

- [Design system](../design-system/SKILL.md), [DESIGN.md](../../../DESIGN.md) and the linked Paper foundations and components: tokens, type, spacing, radii, component rules and the hard rules (no helper text, no off-system colour).
- [Charlie](../charlie/SKILL.md): frontend standards for anything that becomes code.
- [References](../../../.claude/skills/references/SKILL.md): study how Attio, Linear, Codex, Cursor, Cognition and Mintlify handle the pattern on Mobbin before designing it.
- [Motion](../motion/SKILL.md) for Avazal transitions and hover states, [gestures](../gestures/SKILL.md) for drag, swipe and sheet interactions, and [design engineering](../design-engineer/SKILL.md) for the motion decision framework and craft review. Avazal's rules take precedence over [Emil's general skills](https://github.com/emilkowalski/skills).

## Mockups

- Always do mockups in Paper, inside the `charlie` folder. Never mock up in code, HTML or images first.
- Follow the [board-first flow](../../../DESIGN.md): reuse Foundations and Components, update the Paper board, then its surface spec and code. If Paper is unavailable, the established-design fallback is for implementation, not new mockups.
- Use the [code prototype picker](../motion/SKILL.md#workflow) to compare motion treatments on an established design, not to explore new layouts or visual directions before Paper.

## Colour

- Never invent a colour. Use only the tokens from [theme.css](../../../packages/ui/src/styles/theme.css) and the linked [token roles](../../../docs/design/system-reference.md#tokens-and-geometry).
- No raw hex, no Tailwind palette colours, no arbitrary values (`bg-white/8`, `text-[#…]`), no new tints, gradients or accent colours. If a design seems to need a colour that does not exist, reuse the closest existing token and flag the gap; do not add one.
- When reading Paper, take values from `get_jsx` and `get_computed_styles`, never from screenshots, and map each one back to its token.

## Theme

- Design every screen in the clean dark theme we ship today: the `.dark` block in `packages/ui/src/styles/theme.css`. Do not use the extra themes in `packages/ui/src/styles/themes/` as a base.
- Neutral surfaces, quiet borders and restrained contrast. Colour is reserved for meaning (unread, labels, status), never decoration.

## Be thorough

A design is not done until every state and detail is decided. For each screen or component, cover:

- **States:** empty, [loading](../no-layout-shift/SKILL.md), partial, full, overflowing, error, disabled, hover, focus, active, selected.
- **Content extremes:** long names, one item vs hundreds, missing avatars, truncation and wrapping.
- **Alignment:** every edge, baseline and icon on the spacing scale; optical alignment of icons next to text.
- **Type:** the right size, weight and ink token for each level of hierarchy; no orphaned one-off sizes.
- **Interaction:** keyboard paths and shortcuts, focus rings, hit areas, cursor, what happens on press and release.
- **Motion:** what moves, why, how fast and with which easing; nothing animates without a reason.
- **Copy:** short, specific labels and microcopy that match the rest of the app.
- **No meta text:** no explanatory captions, annotations, hint lines or shortcut reminders added to screens or boards. Show only what the real product would show; keep every screen as simple and minimal as possible.
- **Reuse:** existing [shared components](../../../docs/design/system-reference.md#shared-components) before new markup.

Before you hand off, review the design against this list and the screens around it, and fix anything that looks even slightly off.
