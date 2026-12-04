---
name: design-system
description: Apply Avazal's visual rules when building, restyling, or reviewing web UI in apps/web or packages/ui.
---

Read [DESIGN.md](../../../DESIGN.md) for Paper references and product decisions. Find the nearest existing surface and reuse its shared components before introducing a new primitive.

Use [composition patterns](../composition-patterns/SKILL.md) for component APIs, [no-layout-shift](../no-layout-shift/SKILL.md) for loading, and [motion](../motion/SKILL.md) for transitions. When a shared component's design changes, update the matching Paper board first, then the affected spec and component.

Use the matching `/dev` fixture (chat: `/dev/chat`) to check new states in light and dark before wiring real data. Inspect keyboard focus and loading geometry, not just the loaded screen.
