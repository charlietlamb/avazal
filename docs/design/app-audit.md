# Avazal app audit against the design system

Status: fix pass and re-audit, 2026-12-03. The first pass (PR #1189) found 14 issues. A deeper sweep found more of each kind, and this pass fixes 40 groups of them. The yardstick is the Paper file "Avazal · Design system" (https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN), `DESIGN.md` and `.agents/skills/design-system/SKILL.md`.

## Method

The first pass rendered every route in headless Chromium against the seeded dev stack and fuzzed it (see "Original findings"). The deeper sweep then scanned `apps/web/src` and `packages/ui/src` for every pattern the first pass had found once: arbitrary sizes, radii, tracking, leading and spacing; raw colours; hand-written focus rings; Mac-only key glyphs; helper, footnote and description copy; no-results wording; time formats; and fixed widths. Each hit was read in context. Real violations were fixed, and the deliberate exceptions are listed below.

The re-audit reran the same browser script on the fixed code, in dark and light, at 1440, 1024 and 390px. The figures under `app-audit/after/` are from that run.

## Fixed

| # | Fix | Scope |
|---|---|---|
| 1 | `--ring` and `--sidebar-ring` are the foreground in every theme, so focus is neutral | `theme.css` and every theme file |
| 2 | Hand-written focus rings at `/20`, `/40` and full strength now use `FOCUS_RING` | 24 files |
| 3 | Shortcut hints use the platform: `Ctrl W`, `Alt Click` and `Ctrl ↵` off Mac | Tab menus, open elsewhere, task menu, ⌘K footer, new tab, browse channels, New Tab tooltip, connect card |
| 4 | `DropdownMenuShortcut` takes `keys`, so menus can't hardcode glyphs | `packages/ui` |
| 5 | One 12-hour clock: mail rows, reminders, working hours, hour gutter, triggers and pickers (`wallClock`, `hourLabel`) | `time-label.ts` and callers |
| 6 | One date order, `d MMM`, in mail and chat | `mail-time.ts` |
| 7 | Working-hours input shows 9:30 AM and accepts am/pm when typed | `scheduling-form.ts` |
| 8 | Unbreakable words wrap in message bodies | Rich text |
| 9 | Inbox times stay inside the row at 390px: the sender column shrinks | `row-face-name.tsx`, `row-time.tsx` |
| 10 | Panel toasts sit above the composer instead of over its toolbar | `sonner.tsx`, `app-panel.tsx` |
| 11 | Notification table keeps a 560px minimum and scrolls sideways at 390px instead of overlapping | `notices-table.tsx` |
| 12 | Every search says "No results", with the same look | About 25 surfaces |
| 13 | Channel members search shows "No results" instead of a blank list | Members tab |
| 14 | Select check marks are on the right everywhere | Shared select item |
| 15 | One account menu in chat, mail, calendar and files | `account-menu-items.tsx` |
| 16 | The channel details title uses the 15px dialog title | Dialog frame |
| 17 | New identity stacks every label | Identity dialog |
| 18 | Validation copy: one voice, no full stop | 4 messages |
| 19 | One initial at every avatar size | `initials.ts`, `avatar-styles.ts` |
| 20 | "Add 0 people" reads "Add people" | Add people dialog |
| 21 | No `text-[…px]` left; `text-5xs` is registered and documented | 28 sites |
| 22 | No arbitrary `leading-[…px]` | 7 sites |
| 23 | Tracking uses `tracking-title`, `-heading` and Tailwind steps | 17 sites |
| 24 | Radii use `rounded-item`, `-tile`, `-control`, `-lg`, `-xs` and `-2xs` | 33 sites |
| 25 | Pixel spacing moved onto the spacing scale | 15 sites |
| 26 | Raw hex and rgba removed from the slider, drop overlay and glass button | 4 files |
| 27 | `text-white` on a brand tile is `text-primary-foreground` | Share card |
| 28 | Settings row descriptions and page subtitles removed | Appearance, scheduling, notifications, API keys, agents and more |
| 29 | Dialog descriptions that restate the title removed | New list, section name, trigger reconnect, API key and channel dialogs |
| 30 | Empty states show a title and an action, without explaining the feature | About 30 screens |
| 31 | `MENU_FOOTNOTE` deleted, along with the pause menu and attach footnotes | `popup.ts` |
| 32 | List footnote explainers removed and `List.FootnoteText` deleted | Drafts, Scheduled, Later, Huddles |
| 33 | The disconnected card's notes list removed | Chat connect |
| 34 | "Only in Avazal" sits in the tab bar on both Drafts and Later (`HomeTabNote`) | Chat home |
| 35 | The Agents empty-state button paired a compact variant with a full size and had no radius | `agents-empty.tsx` |
| 36 | The connect card's unavailable state was left with only "Chat"; it now says "Slack isn't switched on yet" | `connect-card.tsx` |
| 37 | Mail Scheduled and the other folders use the inbox `PaneState` | Mail list |
| 38 | The notification-permission toast is title only | `notice-permission-toast.tsx` |
| 39 | `...` became `…` in the command dialog placeholder | `command-dialog.tsx` |
| 40 | Zero-count channel button and mailbox-tile letter use tokens | Sidebar |

`DESIGN.md` now records the foreground focus ring, the one-initial rule, `text-5xs`, the footnote line as status only, and the removal of `MENU_FOOTNOTE`.

## Re-audit

Focus is neutral:

![](app-audit/after/focus-button-a.png)

One account menu in chat and mail:

![](app-audit/after/account-chat.png)
![](app-audit/after/account-mail.png)

Shortcuts on Linux, and the select check on the right:

![](app-audit/after/kbd-tab-menu.png)
![](app-audit/after/select-reminder.png)

No-results states:

![](app-audit/after/empty-command.png)
![](app-audit/after/empty-keyboard.png)
![](app-audit/after/empty-files.png)

Empty states without explainers, in dark and light:

![](app-audit/after/agents-full.png)
![](app-audit/after/drafts-dark.png)
![](app-audit/after/later-light.png)
![](app-audit/after/scheduled-dark.png)
![](app-audit/after/calendar-full.png)

Settings and dialogs without helper text:

![](app-audit/after/helper-appearance-a.png)
![](app-audit/after/helper-scheduling-a.png)
![](app-audit/after/helper-dialog-a.png)
![](app-audit/after/form-identity.png)
![](app-audit/after/add-zero.png)

Narrow widths and overflow:

![](app-audit/after/mobile-inbox.png)
![](app-audit/after/mobile-notifications.png)
![](app-audit/after/strip-1024.png)
![](app-audit/after/overflow-a.png)

## Deliberate exceptions

- `bg-black` behind video, `bg-white` behind email bodies and artifacts, and the `bg-black/64` image scrim. Media needs a true black or white.
- Em-relative sizes in inline references (`h-[1.3em]`, `text-[0.92em]`). They scale with the surrounding text.
- Ring widths such as `ring-[0.5px]` and `inset-ring-[1.25px]`. The system has no ring-width token.
- Container-query breakpoints, `rounded-[inherit]` and `leading-[inherit]`.
- `⇧` in hints. It is the Shift glyph on every platform, as in `keyGlyphs`.
- Copy that states a consequence or live data: "They'll see the full history, in Slack too.", server rejection reasons, and destructive-action lines.

## Still open

- The emoji picker's category hovers use the `label-*` palette, including `label-violet`. It is a label colour in the system, but it is the one purple in daily view. Decide in Paper.
- The glass button and slider still use `rgb(…)` inside their shadows. Shadow tokens would cover them.
- Not covered: a control-by-control sweep of hover, pressed and disabled states, native Electron, and real Slack, Gmail and Calendar data.

## Original findings (first pass)

| # | Finding | Status |
|---|---|---|
| 1 | Helper and explainer text | Fixed (28–33, 38) |
| 2 | Brand-coloured focus ring | Fixed (1, 2) |
| 3 | Mac-only shortcut glyphs | Fixed (3, 4) |
| 4 | Four clocks and two date orders | Fixed (5–7) |
| 5 | Unbreakable text overflows messages | Fixed (8) |
| 6 | Narrow widths | Fixed (9–11) |
| 7 | Six no-results states | Fixed (12, 13) |
| 8 | Two select patterns | Fixed (14) |
| 9 | Two account menus | Fixed (15) |
| 10 | Dialog titles and form layout | Fixed (16, 17) |
| 11 | Validation copy | Fixed (18) |
| 12 | Initials | Fixed (19) |
| 13 | "Add 0 people" | Fixed (20) |
| 14 | Arbitrary text sizes | Fixed (21) |

The first-pass figures stay in `app-audit/` for comparison.
