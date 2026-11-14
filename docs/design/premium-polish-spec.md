# Premium polish

Source: Paper file "Charlie 2", page "Premium polish". Boards: P0 (principles and audit), 01–07 (before and after pairs, dark and light), "What changed · per pair", and P9 (token build list). Index section 19, rows 137–139. Status: design done, not built.

This pass refines the identity Avazal already has; it is not a new look. Brand blue `#1200FF`, one brand button per view, flat rows, and no tinted banners or coloured text all stay. The references are Attio and Linear (Mobbin), with Superhuman for mail rows and Cron for the calendar.

## Decisions (Charlie, 8 November 2026)

- **Density:** keep it. Sidebar rows stay 28px, list rows 36px and messages 14/20. Only rhythm, alignment and states change.
- **Hairlines:** in-flow dividers and the panel edge are 0.5px. Controls, inputs and focus rings stay 1px.
- **Font:** the native SF stack stays, tuned. Numbers that line up are tabular. There are fewer sizes and fewer weights.
- **Light greys:** slate ink and the `#f8fafc` ground become neutral greys to match dark.

## Principles

1. **Fewer values.** App type sizes are 11, 12, 13, 14, 15 and 20. Radii are 4, 6, 8, 10, 12 and 14. Spacing is a 4px grid.
2. **Quieter lines.** Lines are 0.5px rules at a slightly higher alpha. Panels and menus are never outlined twice.
3. **Steady numbers.** Counts, times, dates, the calendar axis, keycaps and pagers use `tabular-nums` in right-aligned fixed lanes.
4. **Selection is a fill.** Hover is 3.5% in light and 4% in dark; selected is 5.5% in light and 7% in dark. Rings are only for keyboard focus on controls.
5. **One shadow per role.** In-flow content never casts a shadow. In dark, elevation comes from the surface step, not the drop.
6. **Calm motion.** Hover appears instantly and fades out over 120ms. Popovers open in 140ms and close in 90ms. The palette takes 160ms and panes 220ms.

## Audit summary (P0)

| Area | Now | Fix |
|---|---|---|
| Type scale | 17 tokens; titles at 15, 20, 22 and 23 | App sizes are 11, 12, 13, 14, 15 and 20; the mail subject goes 22 → 20 |
| Weights | 400 to 700 mixed; unread sidebar names are 700 | Body 400, labels 500, titles 600; unread is 500 in ink. The 700 message sender name stays (board 2EQO) |
| Tracking | -0.01em on 13px controls | No tracking at 15px and below; -0.02em at 20px |
| Numbers | Proportional | `tabular-nums` utility |
| Lines | 1px at 8%; slate tint in light | 0.5px dividers (14% light, 12% dark); 1px controls |
| Surfaces | 5 dark grounds; 6 light shadow recipes | Three steps: ground, panel, menu; one popover recipe |
| Radius | 11 values | 4, 6, 8, 10, 12, 14 and full |
| Icons | 14–18px, strokes 1.3–2 | 16px nav and toolbar, 14px inline, 18px rail; 1.5px on screen |
| States | Fill plus ring for selection | Fill only; ring for focus-visible on controls |
| Sidebar | Note inside the Later row; three count styles | Note becomes a tooltip; one count lane (24px, tabular) |
| Tab bar | 192px filled tiles | Idle tabs transparent and hugging their content; active has the panel fill and a 0.5px edge |
| List rows | Category square plus avatar; ring on selection | 6px round dot; fixed lanes 14 · 18 · 178 · flex · 96 · 72 |
| Composer | 1px border; Send looks disabled | 0.5px line plus 1px drop at radius 12; Send is brand only when there is text |
| Menus | 4 recipes; 28–32px rows | Radius 10, 4px padding, 28px rows, 0.5px separators inset 8px |
| Empty states | Varied | 40px glyph, 13/20 500 title, one muted line, at most one line button |
| Skeletons | Repeated bar widths, pop-in | Real row geometry, radius 4, 1.6s pulse, 120ms crossfade |

## Per area (boards 01–07)

- **01 Shell, sidebar, Activity:** quiet tab bar, 0.5px panel edge, one count lane, 12/16 500 section headers, and fill-only selection.
- **02 Conversation and composer:** 52px header, 1.5px tab underline, 0.5px day rules, and a 1px brand New rule with an ink label. File chips are 28px at radius 8. Message hover is full-bleed. The composer has a 0.5px line, a 1px drop, radius 12 and ghost 16px icons.
- **03 Mail list:** category dots, quiet filter pills, fixed lanes, a fill-only cursor row, and neutral app tiles.
- **04 Mail thread:** a 720 column, a 20/28 subject, a 0.5px collapsed row, and a reply card with a line and drop. Send is the one brand button.
- **05 Calendar week:** header calendar chips removed, no half-hour lines, 0.5px rules, and a tabular 11px axis. Events have radius 6 and a 0.5px ring in the calendar colour; selected keeps the ink ring (`calendar-grid-spec.md`).
- **06 Cmd K:** keeps the Tile finish Charlie picked (index 18): the palette ring with a top highlight, the framed input and footer bands, and a ring, highlight and drop on the selected row and scope chip. Polish is limited to type (15px input, 12/16 group labels), the enter key on the selected row only, and an inset separator.
- **07 Settings:** a 640 column, 0.5px cards, 13/20 500 labels, and help text in `ink-muted` (12px `ink-faint` failed AA in light). Selects are 30px.

## Tokens (P9)

`packages/ui/src/styles/theme.css`. Paper tokens `--pp-*` hold the proposed colour values.

- **Light:** `ink #17171a`, `ink-body #2a2a2f`, `ink-secondary #3f3f46`, `ink-muted #6b6b73`, `ink-faint #8e8e96`, `ink-subtle #ababb2`, `ink-ghost #d4d4d8`, `icon #85858d`, `background #f7f7f8`. `selected` and `menu-selected` are `rgb(0 0 0 / 5.5%)`, `alpha-4` 3.5%, `chip` 4.5%, `border-line` 14% (0.5px), `border-subtle` 9% (0.5px), `ring-line` 11% (1px), and `tab` is transparent.
- **Dark:** `ink #f5f5f5`, `ink-secondary #c9c9cb`, `ink-faint #797979`, `ink-subtle #6a6a6c`, `icon #a0a0a1`. `selected` is 6%, `border-line` 12% (0.5px) and `border-subtle` 8% (0.5px). `fill-card` is removed. Grounds follow the multi-pane v3a2 board: `000000`, `141415` and `1c1c1e`, with the tab fills at 4%, 7% and 9% white. GitHub dark lives on as its own theme. The old `0a0a0b`, `131314` and `1c1c1f` grounds live on as the Midnight theme.
- **Radius:** `2xs` and `xs` become 4, `item` 6 and `control` 8.
- **Type:** `lead`, `subject` and `heading` collapse to 20. `tracking-control` becomes 0. A new `.tabular` utility is added.
- **Motion:** the default goes 200ms → 120ms. New durations: hover-in 0, hover-out 120, popover 140 in and 90 out, palette 160, pane 220.
- **Shadows:**
  - `--shadow-popover`: one recipe per theme.
  - `--dropdown-shadow`, `--menu-shadow` and `--floating-shadow`: alias to `--shadow-popover`.
  - `--shadow-palette` and `--shadow-palette-row`: unchanged. Cmd K keeps the Tile finish.
  - `--shadow-tab`: new. The active tab gets a `--line-width` ring in `tab-edge`, plus the panel shadow.

The extra themes keep their colour blocks and pick up the width, radius, type and motion changes.

## Data

| Surface | Reads / writes |
|---|---|
| All boards | No API change. Styling only. |

## Gaps and open questions

- Decided 8 Nov: messages stay 14/20, and hairlines are 0.5px only at `min-resolution: 2dppx` (1px at the old alpha otherwise). The attention mention colour stays.
- Built as the first pass: tokens, line width, radius, motion, popover shadows, tabs, selection fills, sidebar note tooltip, mail category dots, calendar header and half-hour lines, and settings help text. Not yet built: instant hover-in timing per component, composer card shadow, and empty-state and skeleton geometry.
- Befores are 2x captures of the dev routes from 8 November. Row 02 uses the existing Avazal run boards because the channel route needs live data.
