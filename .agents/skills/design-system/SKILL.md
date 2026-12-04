---
name: design-system
description: Apply Avazal's visual rules when building, restyling, or reviewing web UI in apps/web or packages/ui.
---

# Design system

Read [DESIGN.md](../../../DESIGN.md) and the matching [Paper board](https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN) before changing UI. Start from **00 · Foundations** (color, type, space, shape, depth and motion); copy primitives from **01 · Components** before drawing anything new. Read the board's values with `get_jsx` and `get_computed_styles`, not screenshots. Use the [component and variant reference](../../../docs/design/system-reference.md#shared-components) to find the shared part and inspect its code. If no existing size, color, radius or shadow fits, flag the gap and get a system decision before adding a token; don't use a local override.

Use [composition patterns](../composition-patterns/SKILL.md) for component APIs: shared compound parts live in `packages/ui`, with explicit variants rather than boolean props that switch modes. Use [no-layout-shift](../no-layout-shift/SKILL.md) for loading and [motion](../motion/SKILL.md) for transitions. When adding a shared component or changing its design, update the matching Paper board first, then the affected spec and component. Keep the component reference current so the next surface can find it.

Check the board and the diff against the [hard rules](../../../DESIGN.md#product-decisions), and fix violations in the surface you touch. Scan changed surfaces for helper copy; this search is a starting point, not the whole review:

```sh
rg -n -i "change (this|it) later|you can always|don't worry|\btip:|MENU_FOOTNOTE" apps/web/src packages/ui/src --glob '!**/*.test.*'
```

Replace reassurance and restatements with clear labels. Keep live data, real consequences and accessible descriptions. Use the matching [dev fixture](../../../docs/design/system-reference.md#fixture-entry-points) in light and dark before wiring real data. Inspect keyboard focus and loading geometry, not just the loaded screen.
