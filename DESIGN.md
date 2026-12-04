# Avazal design system

Paper is the design source of truth:

- [Avazal · Design system](https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN): **00 · Foundations** and **01 · Components**.
- **Charlie 2 → Avazal run → 00 · Avazal run · index**: chat and shell. Check the board for the surface and its [spec](docs/design/).
- **Charlie → Avazal · Screens**: settings, including **15 · Settings · Sending health**. **Avazal layout** holds the mail v1 designs and [parity fixtures](docs/plans/pixel-perfect-dataset.md).

When design changes, update Paper first, then the surface spec and code. Read values with Paper's `get_jsx` and `get_computed_styles`, not screenshots. Keep the index status and each surface spec's Data table current; mark designs without an API **Parked** on the board and under Gaps, and move replaced boards to **Avazal run · superseded**. If Paper is unavailable and the design is settled, use the existing component and spec, record new states under Gaps and name the boards still needed.

## Product decisions

- Keep the UI quiet and dense: 13px control/body copy and 12px captions by default (see the [reading and heading roles](docs/design/typography-spec.md#choosing-a-role)), content before chrome, spacing before cards, hairlines instead of heavy outlines. Group related rows in one list rather than nesting cards. Give repeated rows fixed lanes so actions and status align.
- Put status beside the item, as a word with a status dot rather than a score or gauge. Use one brand action per view; keep color in purpose-built status marks, not accent bars, tinted banners, or decorative text. Use the [shared neutral focus rings](packages/ui/src/lib/keyboard/focus.ts), never brand focus. Avatars use [one initial](packages/ui/src/lib/text/initials.ts) at every size.
- Use a clear label, not reassurance, tips, or explanatory menu and field footnotes. Fix these on surfaces you touch. Secondary text should carry data, live state, or a real consequence. Keep accessible names and descriptions where needed.
- Reuse shared components in `packages/ui`, including shared menus and selects for product choices instead of native `<select>`. Use the spacing scale and semantic tokens in [theme.css](packages/ui/src/styles/theme.css), not raw colors, Tailwind palette colors, arbitrary sizes, new decorative tints or gradients, or purple accents. Provider HTML and brand assets are not product chrome.
- Preserve geometry through loading and updates; follow [no-layout-shift](.agents/skills/no-layout-shift/SKILL.md) and use the [motion skill](.agents/skills/motion/SKILL.md) before changing a transition. Review both light and dark, including loading, error, and keyboard focus states.

## Find the detailed rules

Use the [design-system skill](.agents/skills/design-system/SKILL.md) for the Paper-to-code workflow and fixture review, and the [foundations and component reference](docs/design/system-reference.md) for token roles, shared primitives, settings, utilities and fixture entry points. The token stylesheet and component source define shipped values; the specs below record design intent, approved changes and parked work.

| Surface | Read before changing it |
|---|---|
| Shell, navigation, New tab, menus, toasts and shortcuts | [Shell](docs/design/shell-nav-spec.md) · [Keyboard](docs/design/keyboard-spec.md) |
| Chat | [Sidebar](docs/design/sidebar-spec.md) · [Home screens](docs/design/home-screens-spec.md) · [Conversation](docs/design/conversation-spec.md) · [Messages and media](docs/design/message-spec.md) · [Composer](docs/design/composer-spec.md) |
| Overlays, panes, loading and motion | [Dialogs](docs/design/dialogs-spec.md) · [Side panes](docs/design/side-panes-spec.md) · [Multi-pane](docs/design/multi-pane-spec.md) · [States](docs/design/states-spec.md) · [Motion](docs/design/motion-spec.md) |
| Mail, calendar and Files | [Mail](docs/design/mail-spec.md) · [Calendar grid](docs/design/calendar-grid-spec.md) · [Files and document reference](docs/design/system-reference.md#files-and-documents) |
| Settings and type | [Preferences and themes](docs/design/preferences-spec.md) · [Native typography](docs/design/typography-spec.md) · [Settings layout reference](docs/design/system-reference.md#settings-layout) |
| Agents and work items | [Agents](docs/design/agents-spec.md) · [Runs in chat](docs/design/agent-native-spec.md) · [Agent status](docs/design/agent-status-spec.md) · [Todo sheet](docs/design/todo-sheet-v2-spec.md) |
| Other designs and build status | [Coverage index](docs/design/coverage.md) · [All surface specs](docs/design/) |
