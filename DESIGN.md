# Avazal design system

Paper is the design source of truth:

- [Avazal · Design system](https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN): **00 · Foundations** and **01 · Components**.
- **Charlie 2 → Avazal run → 00 · Avazal run · index**: chat and shell. Check the board for the surface and its [spec](docs/design/).
- **Charlie → Avazal · Screens**: settings, including **15 · Settings · Sending health**. **Avazal layout** holds the mail v1 designs and [parity fixtures](docs/plans/pixel-perfect-dataset.md).

Read values from Paper's JSX and computed styles, not screenshots. If Paper is unavailable, use the existing component and spec and call out what you couldn't compare.

## Product decisions

- Keep the UI quiet and dense: content before chrome, spacing before cards, hairlines instead of heavy outlines. Give repeated rows fixed lanes so actions and status align.
- Put status beside the item, in words rather than scores or gauges. Use one brand action per view. Reserve color for meaning; focus uses a neutral ring.
- Use a clear label, not reassurance or helper copy that repeats it. Secondary text should carry data, live state, or a real consequence. Keep accessible names and descriptions where needed.
- Reuse shared components in `packages/ui` and semantic tokens in [theme.css](packages/ui/src/styles/theme.css). Put new values in the token system, not in component-local colors. Provider HTML and brand assets are not product chrome.
- Preserve geometry through loading and updates; follow [no-layout-shift](.agents/skills/no-layout-shift/SKILL.md) and the [motion spec](docs/design/motion-spec.md). Review both light and dark, including loading, error, and keyboard focus states.
