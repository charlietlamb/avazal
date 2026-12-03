---
name: design-system
description: Avazal's visual rules for the web app. Use before any UI work in apps/web or packages/ui, including new screens, restyles, pills, buttons, rows, chips, avatars, dialogs, menus, empty states, toasts and skeletons, or when asked whether something matches the design.
---

# Design system

Two sources, read both before you change any UI:

- **Paper "Avazal · Design system"** (https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN): the canonical boards. Page "00 · Foundations" holds the principles, colour, type, space, shape, depth and motion; page "01 · Components" holds buttons, pills, tabs, icons, menus, selectors, references, messages, dialogs, toasts, rows and the composer. Copy from these boards before drawing anything new.
- `DESIGN.md` at the repo root: the same rules mapped to tokens and the file that implements each one.

## Hard rules

Every design and every UI change must pass these. When you touch a surface that breaks one, fix it in the same change.

1. **No helper text.** No muted lines that reassure, hint or explain: no "You can change this later", no footnotes under menus or fields, no dialog or settings description that restates the title, no "Tip:" lines, no captions explaining what a control does. If a control needs explaining, rewrite its label. Secondary text may only carry live state or data: a time, a count, an address, a file size, a place, or the consequence of a destructive action ("This can't be undone.").
2. **No off-system colour.** Tokens from `packages/ui/src/styles/theme.css` only. No raw hex, Tailwind palette colours, arbitrary values (`bg-white/8`, `text-[#…]`), new tints or gradients, and never purple accents. Focus is the neutral foreground ring, not `--ring` brand.
3. **One brand action per view.** Everything else is `line`, `ghost` or `quiet`.
4. **Reuse before you draw.** Shared in `packages/ui`: `Avatar`, `Badge`, `Pill`, `Tabs`, `InlineRef`, `DialogFrame`, `Toast`, `EmptyState` (`variant="pane"` for pane messages), `DataTable`, `Disclosure`, `tagVariants`, `CopyButton`. App-only in `apps/web`: `SettingsCard` and `SettingsLane`, `ContactAvatar`. A new size, colour, radius or shadow needs a token first.

## Before you hand off

Check the diff or board against the hard rules. For code, run:

```sh
rg -n -i "change (this|it) later|you can always|don't worry|\btip:|MENU_FOOTNOTE" apps/web/src packages/ui/src --glob '!**/*.test.*'
```

Every hit in a surface you touched is helper text to remove, not to keep.

## Working rules

- Build components with the `composition-patterns` skill: compound parts (`List`, `List.Row`, `List.Actions`…) in `packages/ui`, no boolean prop modes, explicit variants.
- Read values from Paper with `get_jsx` and `get_computed_styles`, never from screenshots.
- Loading states follow the `no-layout-shift` skill.
- Motion follows `docs/design/motion-spec.md` and the `motion` skill: token durations and curves only, and the four shared primitives.
- When you add or change a shared component, update `DESIGN.md` and the matching Paper board in the same change.
- Preview new states on a dev route (`/dev/chat`, `/dev/sending-health`, `/dev/labels`, `/dev/drafts`, `/dev/mail`) in light and dark before wiring real data.
