---
name: design-system
description: Avazal's visual rules for the web app. Use before any UI work in apps/web or packages/ui, including new screens, restyles, pills, buttons, rows, chips, avatars, empty states, toasts and skeletons, or when asked whether something matches the design.
---

# Design system

Read `DESIGN.md` at the repo root before you change any UI. It is the source of truth for tokens, type, spacing, radii and component rules, and it names the file that implements each rule.

- Reuse what it lists before adding markup. Shared in `packages/ui`: `Avatar`, `Badge`, `Pill`, `Tabs`, `EmptyState` (`variant="pane"` for pane messages), `DataTable`, `Disclosure`, `tagVariants`, `CopyButton`. App-only in `apps/web`: `SettingsCard` and `SettingsLane`, `ContactAvatar`.
- Build components with the `composition-patterns` skill: compound parts (`List`, `List.Row`, `List.Actions`…) in `packages/ui`, no boolean prop modes, explicit variants.
- Use tokens from `packages/ui/src/styles/theme.css`. Never raw hex or Tailwind palette colors in app code.
- Read values from Paper with `get_jsx` and `get_computed_styles`, never from screenshots.
- Loading states follow the `no-layout-shift` skill.
- Motion follows `docs/design/motion-spec.md` and the `motion` skill: token durations and curves only, and the four shared primitives.
- When you add or change a shared component, update `DESIGN.md` in the same change.
- Preview new states on a dev route (`/dev/sending-health`, `/dev/labels`, `/dev/drafts`, `/dev/mail`) in light and dark before wiring real data.
