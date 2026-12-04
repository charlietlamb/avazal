# Avazal design system

Paper is the design source of truth:

- [Avazal · Design system](https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN): **00 · Foundations** and **01 · Components**.
- **Charlie 2 → Avazal run → 00 · Avazal run · index**: chat and shell. Check the board for the surface and its [spec](docs/design/).
- **Charlie → Avazal · Screens**: settings, including **15 · Settings · Sending health**. **Avazal layout** holds the mail v1 designs and [parity fixtures](docs/plans/pixel-perfect-dataset.md).

Read values with Paper's `get_jsx` and `get_computed_styles`, not screenshots. Keep the index status and each surface spec's Data table current; list designs without an API under Gaps and move replaced boards to **Avazal run · superseded**. If Paper is unavailable, use the existing component and spec and call out what you couldn't compare.

## Product decisions

- Keep the UI quiet and dense: content before chrome, spacing before cards, hairlines instead of heavy outlines. Give repeated rows fixed lanes so actions and status align.
- Put status beside the item, in words rather than scores or gauges. Use one brand action per view; keep color in purpose-built status marks, not accent bars, tinted banners, or decorative text. Use the [shared neutral focus rings](packages/ui/src/lib/keyboard/focus.ts), never brand focus. Avatars use [one initial](packages/ui/src/lib/text/initials.ts) at every size.
- Use a clear label, not reassurance, tips, or explanatory menu and field footnotes. Fix these on surfaces you touch. Secondary text should carry data, live state, or a real consequence. Keep accessible names and descriptions where needed.
- Reuse shared components in `packages/ui`, including shared menus and selects for product choices instead of native `<select>`. Use the spacing scale and semantic tokens in [theme.css](packages/ui/src/styles/theme.css), not raw colors, Tailwind palette colors, arbitrary sizes, new decorative tints or gradients, or purple accents. Provider HTML and brand assets are not product chrome.
- Preserve geometry through loading and updates; follow [no-layout-shift](.agents/skills/no-layout-shift/SKILL.md) and the [motion spec](docs/design/motion-spec.md). Review both light and dark, including loading, error, and keyboard focus states.
