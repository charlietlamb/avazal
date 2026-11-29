## Summary
Polish the shared Todo choice picker with compact flat rows, distinct semantic status icons, a trailing selected check, and a quieter Clear action. Keep existing menu primitives, priority indicators, selection behavior, and design tokens.

Adds a dedicated status dev scene and documents the shipped interaction; no API dependency, Delete action, or comments backend changes are included.

## Verification
- Formatting/lint, all 32 typecheck tasks, knip, and all 31 test tasks pass (2,529 web tests). An initial unrelated draft-write timing fuzz failure passed on the full rerun without changes.
- All 17 headless Todo sheet + status-picker E2E tests pass, including both-theme keyboard navigation, select, checked state, Escape, Clear and focus restoration.
- Fresh running-app light/dark screenshots inspected; independent source review found no actionable issues.
- Paper board update remains documented in the design spec; this cloud session cannot update the desktop board. Mobbin tooling is unavailable in this session.

![Light status picker](https://dlzlyg5a5kv7c.cloudfront.net/fb8bed35fcc84d3ab3ae0526f7f924da0606e728334c4e36b373a4bb901a3e17.png)
![Dark status picker](https://dlzlyg5a5kv7c.cloudfront.net/5ff3dfdaf540483f99a4ab910a7ec05c40135d8a1af84a39b8b778f617e5fe11.png)
