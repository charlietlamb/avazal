# Avazal app audit against the design system

Status: findings for review, 2026-12-03. Nothing here is fixed yet. The yardstick is the Paper file "Avazal · Design system" (https://app.paper.design/file/01M8Y6WE0N3MNN2YDVSE67X1FN), `DESIGN.md` and `.agents/skills/design-system/SKILL.md`.

## Method

The web app ran at `localhost:3000` against the seeded dev stack, signed in as the test owner, in headless Chromium at 1440×900 and 2×. Every app, settings and `/dev` route was loaded. Menus, selects, dialogs, chat, mail, calendar, files and notifications were then exercised. Fuzzing covered long and unbreakable words, Arabic, CJK, emoji and combining marks, no-results searches, empty forms, light mode, and 1024px and 390px widths.

Every finding below was checked twice: against the rendered page, and against the source that produces it. Candidates that failed either check were dropped (see the end).

In the figures, red marks what ships now, green is the same screen with the rule applied live in the browser, and grey is the reference that already matches the system.

## Overview

| # | Finding | Rule | Severity | Scope |
|---|---|---|---|---|
| 1 | Muted helper and explainer text across settings, dialogs and empty states | No helper text | High | Most settings pages, most dialogs |
| 2 | Keyboard focus uses the brand ring (purple-blue) | Focus is neutral foreground | High | `FOCUS_RING` (86 files), 36 files with `ring-ring` |
| 3 | Shortcut hints hardcode Mac glyphs on Windows and Linux | One platform-aware notation | Medium | 9 call sites |
| 4 | Four clock formats and two date orders | One time format | Medium | Messages, mail, reminders, scheduling, calendar |
| 5 | Unbreakable text overflows the message column | Content never breaks layout | High | Chat message body |
| 6 | Narrow widths break the notifications table, inbox times and the composer notice | Layout holds at every width | Medium | 1024px and 390px |
| 7 | No-results states: six wordings, four looks, one missing | One empty-state pattern | Medium | Search surfaces |
| 8 | Two select patterns (check on the left or on the right) | Paper menus board | Medium | Reminder time and others |
| 9 | Two account menus with different contents | One account menu | Medium | Chat rail and mail sidebar |
| 10 | Dialog title sizes and form layouts differ | Paper dialogs board | Low | Channel details, New identity |
| 11 | Validation copy mixes punctuation and voice | One copy voice | Low | Forms |
| 12 | Initials: one letter at 16px, two at 28px | One initials rule | Low | Avatars |
| 13 | "Add 0 people" on a disabled button | Copy | Low | Create channel, step 2 |
| 14 | Arbitrary text sizes outside the type scale | No `text-[…px]` | Low | 18 instances in 11 files |

## Findings

### 1. Helper and explainer text everywhere — High

Hard rule 1 says there is no muted helper text: no row descriptions, no page subtitles, and no dialog descriptions that restate the title. Settings › Appearance has a page subtitle and an explainer under most rows. Scheduling has six such lines. The API key and channel dialogs open with a description paragraph and add field hints. The Agents and Calendar empty states explain the feature rather than state the state. Removing the lines live loses no meaning.

Source: the `description` props in the settings rows and sections (`components/settings/**`), and `DialogFrame` descriptions.

![](app-audit/01-helper-appearance.png)
![](app-audit/02-helper-scheduling.png)
![](app-audit/03-helper-dialogs.png)
![](app-audit/04-helper-empty.png)

### 2. Focus ring is brand-coloured — High

The rule is that focus is neutral, using the foreground colour. Fields were fixed in PR #1179, but the shared `FOCUS_RING` (`packages/ui/src/lib/keyboard/focus.ts`) is still `ring-ring/30`, and `--ring` resolves to `--brand-text` (`#8f89ff` in dark). That affects buttons, switches, checkboxes, rows and 86 importing files, plus 36 files that use `ring-ring` directly. Fix it in one place: point `FOCUS_RING` at the foreground and set `--ring` to match.

![](app-audit/05-focus-brand.png)

### 3. Shortcut notation — Medium

`useMetaKeyLabel` and `keyGlyphs` already render `Ctrl` off Mac, and the account menu shows `Ctrl ,`. These hints bypass them and always show Mac glyphs:

- `components/tabs/menu/tab-context-menu.tsx`: `⌘W`, `⌥⌘W`, `⌥Click`
- `components/tabs/strip/tab-overflow-menu.tsx`: `⌥⌘W`
- `panes/open-elsewhere.tsx`: `⌥Click`
- `components/tasks/menus/task-menu.tsx`: `⌘C`
- `components/shell/command-menu/command-menu-footer.tsx`, `components/new-tab/new-tab-search.tsx` and `components/chat/channels/browse/browse-channels-dialog.tsx`: `⌘↵`

![](app-audit/07-shortcut-notation.png)

### 4. Time and date formats — Medium

- Message stamps use `h:mm a` (5:06 PM): `packages/ui/src/lib/time/time-label.ts`.
- The mail list uses `h:mm` with no AM/PM: `mail/mail-time.ts`.
- Reminder times are stored as `09:00` but shown as 9:00 AM: `chat/later/reminder-times.ts`.
- Working hours, the calendar hour gutter, triggers and picker controls use 24-hour `HH:mm`: `calendar/grid/hour-gutter.tsx`, `triggers/schedule-*.ts`, `components/chat/controls/picker-control.tsx`.
- Dates are `d MMM` (19 Nov) in chat and `MMM d` in mail.

Pick one clock (or a user preference) and one date order, and route all of them through `time-label.ts`.

![](app-audit/20-time-formats.png)

### 5. Unbreakable text overflows the message column — High

A message sent from the composer with a single 300-character word measured a scroll width of 1778px in a 1119px column. The tail is clipped under the side edge, and the column scrolls sideways. Adding `overflow-wrap: anywhere` (`wrap-anywhere`) to the message body in `components/chat/message/layout/message-body.tsx` wraps it cleanly. The Arabic, CJK, emoji and combining-mark lines all rendered correctly.

![](app-audit/15-long-word.png)

### 6. Narrow widths — Medium

- At 390px, the notification preferences table (`components/settings/notifications/notices-table.tsx`) keeps its fixed columns. Checkboxes sit on top of the row labels, and the label column wraps one word per line.
- At 390px, inbox row times are clipped at the right edge.
- At 390px and at 1024px, the "Turn on notifications" notice (`notices/notice-permission-toast.tsx`) is placed over the composer toolbar instead of above it. At 1024px it covers the send control.

![](app-audit/17-narrow.png)
![](app-audit/18-strip-1024.png)

### 7. No-results states — Medium

Searching `zzqxj` produced six different results:

- Keyboard settings: "No shortcuts match.", small and with a period.
- Files: "No matching files.", body size.
- Emoji picker: a bold "No results".
- ⌘K: "No conversation or command called that."
- Mail Scheduled: "Nothing scheduled", in tiny type.
- Channel members: nothing at all, just a blank list.

Use one pattern: "No results" at the same size and ink in every search surface.

![](app-audit/13-empty-results.png)

### 8. Two select patterns — Medium

The Theme select puts the check on the right, as the Paper menus board specifies. The reminder-time list puts the check on the left and indents every row 32px to make room for it. Pick the board's pattern and apply it in the shared select item.

![](app-audit/08-select-check.png)

### 9. Two account menus — Medium

Both menus use the same item component, so the rows are identical. They differ in content and trigger shape:

- The chat menu (`components/chat/status/account-menu.tsx`) has status, presence, pause, Edit profile and Notifications. Its trigger is `rounded-md`.
- The mail menu (`components/mail/sidebar/mail-account-menu.tsx`) has Keyboard shortcuts and none of the above. Its trigger is `rounded-item`.
- The subtitle under the name is "Brindle" in one and "Avazal Test" in the other.

The same person should get the same menu wherever they open it.

![](app-audit/09-account-menus.png)

### 10. Dialog titles and form layout — Low

The channel details title is 17px; every `DialogFrame` title is 15px. New identity mixes stacked labels (Name, Handle) with side labels (Scope, Fronts, Can) in one form, and adds a helper line ("Only you can prompt it"). Other dialogs stack every label.

![](app-audit/11-dialog-titles.png)
![](app-audit/12-form-layout.png)

### 11. Validation copy — Low

| Message | Source |
|---|---|
| "That doesn't look like an email" (no period) | `settings/members/invite-form.ts` |
| "That doesn't look like an email address" (different wording) | `mail/compose/recipients/address-problem.ts` |
| "Enter a name" (imperative, no period) | `documents/files/file-properties-dialog.tsx` |
| "Give the identity a name." (period) | `settings/agents/identity-errors.ts` |

Pick one voice: short, no period.

![](app-audit/14-validation-copy.png)

### 12. Initials — Low

`initials()` (`packages/ui/src/lib/text/initials.ts`) takes a count. 16px avatars pass 1 and 28px avatars pass 2, so the same person is "C" in the sidebar and "CL" in members. Decide whether this is intentional, and if it is, document it in `DESIGN.md`.

![](app-audit/10-avatar-initials.png)

### 13. "Add 0 people" — Low

Step 2 of creating a channel labels its disabled primary button `Add ${plural(count)}` (`components/chat/channels/members/add-people-dialog.tsx:131`), so it reads "Add 0 people". When the count is 0 it should read "Add people".

![](app-audit/16-add-zero.png)

### 14. Arbitrary text sizes — Low

`DESIGN.md` forbids `text-[13px]` and similar. There are 18 instances:

- the emoji picker (`emoji-picker-panel.tsx`, `-footer.tsx`, `emoji-skin-tone.tsx`, `emoji-tooltip-content.tsx`): 13, 14 and 15px, plus `leading-[18px]` and `leading-[26px]`
- API key settings (`scope-picker.tsx`, `created-key-view.tsx`, `agent-docs-card.tsx`): 13px
- `trigger-pane.tsx`: 15px
- `composer-suggestions.tsx`: 15px
- `agent-handoff.tsx`: 11px
- `mailbox-tile.tsx`: 8px, below the smallest token

![](app-audit/19-offscale-mailbox.png)

## Checked and dropped

- **Mail sidebar rows have no focus ring.** They do. The ring is brand-tinted, which is finding 2.
- **The blue "Connect Google Calendar" button and theme swatches are off-system.** They use `--brand` (`#1200ff`), and the view has only one brand action.
- **Account menu rows are 34px in chat and 30px in mail.** The 34px element was the status field; both menus' items are 30px `MENU_ITEM`.
- **The bookmark folder crash.** It did not reproduce on retry.

## Not covered

- Hover, pressed and disabled states were not swept control by control. The menu row states come from the shared `MENU_ITEM` and were consistent where they were seen.
- The crawler measured one calendar badge at 5.4px. That is unverified: it may be a scaled element rather than real text.
- Native Electron (per `AGENTS.md`, no visible Electron QA here).
- Real Slack, Gmail and Google Calendar data; only the seeded fixtures were used.
- The channel files filter: the expected search field never rendered, so its no-results state is unverified.
