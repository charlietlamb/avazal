# Preferences spec

Source: Paper file "Charlie 2", page "Settings · Notifications · sources and Slack overlap", board N4. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Decisions the board carries:

- Notifications settings live at Settings → Notifications (`/settings/notifications`): Desktop notifications, Default reminder time and one table of what notifies you on which channel. The chat Notifications dialog and `?prefs=notifications` are gone.
- No Appearance page. Theme, message density, names, sort and the sidebar options (DMs as a separate tab, DM photos, hide muted) belong in the app's root Settings. The Appearance board is on the "Avazal run · superseded" page.
- Always on, not listed: replies in threads you follow (`threadReplies`) and message previews (`showPreview`) stay `true`.
- Removed: Messages from VIPs and Do Not Disturb while open (`vipsWhilePaused` and `dndWhileOpen` no longer exist), the "Change in Slack ↗" card and every Slack link-out. No nav.
- Changes save as you make them; no footer, no Save button.

## Settings → Notifications (N4)

Paper "Charlie 2", page "Settings · Notifications · sources and Slack overlap", board N4, extended by board `47Y-2` ("08 · Notifications") in Paper `01M8J2HGVJV68BAQQCHM2VS245` page `p-2-0`, which adds the Slack DM column and the Urgent asks row (`slack-app-implementation.md` S4, D3). The page is `/settings/notifications` in the Settings Account group, right after Profile.

| Element | Value |
|---|---|
| Page | `SettingsSection section="notifications"`, description "Choose what Avazal notifies you about. Changes save as you make them." |
| Blocked | `DialogFailure` look above the first card ("Notifications are blocked" / "Allow notifications for Avazal in your browser settings."). The Desktop column is disabled while blocked or while Desktop notifications is off; In app still works. |
| Card | `SettingsCard` (divided): Desktop notifications · "Banners from Avazal on this computer." (`Switch`, default size); Default reminder time · "When a Later reminder has no time." (`OptionSelect`, 6:00 AM to 8:00 PM hourly). |
| Table | `DataTable variant="contained"` under the card. Columns: "Notify me about" (flex, 13 / 20 `ink-body`), "Desktop" (88), "In app" (88), "With Slack open" (128), "Slack DM" (96), each channel centred with the shared `Checkbox`, labelled "<row> · <column>". Headers are 12 / 16 medium `ink-faint`. Group rows span the table on `soft`, 12 / 16 medium `ink-secondary`. "With Slack open" and "Slack DM" are checkboxes only where `NOTICE_CHANNELS[kind]` says the column applies (`slackOpen` on Slack rows, `slackDm` on Urgent asks and Agents) and an `ink-ghost` em dash elsewhere. |
| Note | Under the table, 12 / 16 `ink-faint`: "Slack DM comes from the Avazal bot and only applies to urgent asks and agent reports. Urgent DMs stay off until you turn them on." |
| Entry | The bell in headers (`HeaderActions`) and the account menu navigate to `/settings/notifications`. |

Rows and defaults. "With Slack open" defaults off everywhere: when ticked, Avazal also notifies while a Slack client is connected for you. "Slack DM" means the Avazal bot also sends it as a DM in Slack; it applies only to Urgent asks (default off) and Agents (default on), and a stored setting with no `slackDm` takes the kind's default. An urgent ask with Slack DM off still shows in the app and on the desktop.

| Group | Row | Kind | Desktop | In app | With Slack open | Slack DM |
|---|---|---|---|---|---|---|
| Slack | Direct messages | `dm` | on | on | off | — |
| Slack | Mentions | `mention` | on | on | off | — |
| Slack | Replies in threads I follow | `reply` | on | on | off | — |
| Slack | My keywords | `keyword` | on | off | off | — |
| Todos | Assigned to me | `todoAssigned` | on | on | — | — |
| Todos | Status changes on my todos | `todoStatus` | on | off | — | — |
| Todos | Comments on my todos | `todoComment` | on | on | — | — |
| Todos | Anything else on my lists | `todoOther` | off | off | — | — |
| Avazal | Urgent asks for me | `urgent` | on | on | — | off |
| Avazal | Reminders | `reminder` | on | on | — | — |
| Avazal | Agents needing me or finishing | `agent` | on | on | — | on |
| Avazal | Mail needing a reply | `mail` | on | off | — | — |

Board `47Y-2` also redraws the card's descriptions ("Allowed in this browser", "Reminder time · When "remind me tomorrow" lands"). Those are copy still being polished; the card keeps the values above until the board settles.

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `DataTable variant="contained"` | `packages/ui/src/components/tables/data-table.tsx` | `columns`, `body` of `Group` blocks, `rowKey`, `label` | `NoticesTable` |
| `Checkbox` | `packages/ui/src/components/inputs/checkbox.tsx` | `checked`, `disabled`, `onCheckedChange`, `aria-label` | each table cell |
| `DialogFailure` | `packages/ui/src/components/dialog-frame/dialog-failure.tsx` (`DialogFrame.Failure`) | `title`, `reason`; `role="alert"` | `NotificationsBlocked` |
| `SettingsCard` | `settings/layout/settings-card.tsx` over `List` | rows `List.Row` > `List.Content` + `SettingsLane kind="control"` | Desktop notifications, Default reminder time |
| `OptionSelect look="pill"` | `settings/forms/option-select.tsx` | `label`, `name`, `onChange`, `options`, `value` | Default reminder time |
| `NotificationPrefsProvider` | `settings/notifications/notification-prefs-provider.tsx` (context in `notification-prefs-context.ts`) | `{ state: { desktop, blocked, notices, reminderTime }, actions: { setDesktop, setNotice, setReminderTime }, meta: { loaded } }` over `useChatPreferences` (TanStack Query, optimistic `PUT`) and `chatNotifier().permission()` | `NotificationsSection` and its parts |
| `NOTICE_GROUPS` | `settings/notifications/notice-rows.ts` | the groups, kinds and labels above | `NoticesTable` |
| `NOTICE_CHANNELS` | `packages/schema/src/chat/notices/notice-settings.ts` | `Record<NoticeKind, { slackOpen, slackDm }>`: which Slack columns apply to each kind | `NoticesTable` (checkbox or em dash), `routeFor` on the server |
| `reminderTimes`, `reminderClock` | `chat/later/reminder-times.ts` | 06:00 to 20:00 hourly plus a saved off-hour time; `"09:00"` → "9:00 AM" | Default reminder time |

While preferences load, `NotificationsSection` paints the same layout inside `SkeletonScope`. `/dev/notifications` previews the page with a fixture backend. The mail "needs a reply" desktop alert (`use-desktop-attention.ts`) only fires when `notices.mail.desktop` is on.

## Data

| Reads | Writes |
|---|---|
| `GET /v1/chat/preferences` → `ChatPreferences` (`notices`, including `slackDm` on `urgent` and `agent`); browser `Notification.permission` | `PUT /v1/chat/preferences` with `desktopNotifications`, `reminderTime` or the whole `notices` object. Whether App Home's Settings section may write the same two `slackDm` cells through `settings_update` is pending a coordinator decision (`slack-app-spec.md` Gaps) |

Not shown: `notifyAbout`, `keywords` (still applied by `notify-rules.ts` with their saved values), `threadReplies`, `showPreview` (fixed `true`). Appearance fields (`density`, `names`, `sort`, `dmsTab`, `dmAvatars`, `hideMuted`) are controlled in root Settings at `/settings/appearance`. `homeChannel` (default `null`, meaning the first channel) is the searchable "Open Slack to" picker at the top of root Settings → Slack (`/settings/slack`, shown on web and desktop); it lists the first workspace's open channels by name, and Home (`g s`, the rail, the command menu) opens that channel, falling back to the first open channel when the workspace has no channel by that name. Notifications is the rail's bell tile (`g n`), so Home never lands there unless the workspace has no channels. No board yet. `showTabs` (default `true`) is the Show tabs switch under Theme. Off, with the sidebar open, removes the whole top bar (tabs, draft tabs and the bar's actions) so the sidebar and panel start at the top of the window; on desktop only back/forward stay, above the sidebar under the traffic lights. With the sidebar collapsed the bar comes back without tabs, so the sidebar can be reopened. Theme uses the shared theme provider and applies to every app; see Themes below.

## Themes (130 to 134)

Paper "Charlie 2", page "Avazal themes": T0 and C0 read me, T1 to T6 and C1 to C12 one board each for chat, mail and settings, T7 the picker.

| Element | Value |
|---|---|
| Control | Settings, Appearance, Theme row: `ThemeSelect` on the shared `Select`, 208px popup, end aligned. |
| Groups | System, Light, Dark, then "Dark themes" and "Light themes", each alphabetical. 21 rows fit a 900px window; shorter windows scroll with the shared `Select`. No search. |
| Swatch | `ThemeSwatch`: 14px `rounded-xs`, `shadow-hairline`, left half the theme's ground, right half its brand. System is half light ground, half dark ground. Shown on each row and on the trigger. |
| Preview | Hover or keyboard highlight paints the whole app. Nothing saves until a row is picked. Escape or clicking away restores the saved theme. |
| Description | The Theme row shows the selected theme's credit, or "Applies everywhere in Avazal." for System, Light and Dark. |

Toggle theme (rail button, `⇧T`, command menu; rebindable in `keyboard-spec.md`) moves between Light and Dark from any theme.

| Part | File | Rule |
|---|---|---|
| Registry | `packages/ui/src/lib/theme/theme-list.ts`, helpers in `themes.ts` | One entry per theme: id, label, mode, credit, swatch. |
| Tokens | `packages/ui/src/styles/themes/` | `named-theme-defaults.css` defines shared aliases for the named themes. Each `<id>.css` supplies its palette and can override those aliases. Together they set every token in `theme.css` except `--radius`. |
| Selection | `next-themes`, `theme` in local storage | Same key as before. `value` maps each theme to the `dark` or `light` class, so `dark:` variants keep working. Read the mode with `themeMode`, never `resolvedTheme === "dark"`. |
| First paint | `THEME_BOOT_SCRIPT` in the root head | Sets `data-theme` before the body parses. |
| Desktop | `setWindowTheme`, `window-theme.ts` | Custom themes set the window background and `nativeTheme.themeSource`, saved in `window-theme.json` for the next launch. System, Light and Dark send `null` and follow the OS as before. |

`themes.test.ts` fails if a theme misses a token or a colour falls below contrast: 4.5:1 for text, code, chips, mentions, avatars, the brand button and event text, 3:1 for unread, presence, status, labels and focus rings. Text is measured on `panel`, `background`, `raised` and `menu`.

Credits. Colours are adjusted from the source palettes to reach AA.

| Theme | Source | Licence |
|---|---|---|
| Dracula | Copyright (c) 2016 Dracula Theme | MIT |
| Nord | Copyright (c) 2016-present Sven Greb | MIT |
| Tokyo Night | Copyright (c) 2018-present Enkia | MIT |
| Solarized Light | Copyright (c) 2011 Ethan Schoonover | MIT |
| Catppuccin Latte | Copyright (c) 2021 Catppuccin | MIT |
| Aubergine | Original values, Slack-style. No Slack logo or brand assets. | Not applicable |
| Ultramarine, Ultramarine Flood | Original values on the Avazal brand blue, inspired by the all-blue look of djdave.xyz | Not applicable |
| Gruvbox Dark | Pavel Pertsev | MIT, stated in the README |
| Monokai | Copy in VS Code, Copyright (c) Microsoft Corporation. Original by Wimer Hazenberg has no clear open licence | MIT for the VS Code copy |
| GitHub Dark, GitHub Light | Copyright (c) 2020 Primer. GitHub name is a trademark | MIT |
| Rosé Pine, Rosé Pine Dawn | Copyright (c) 2023 Rosé Pine | MIT |
| Night Owl | Copyright (c) 2018 Sarah Drasner | MIT |
| Kanagawa | Copyright (c) 2021 Tommaso Laurenzi | MIT |
| Ayu Light | Copyright (c) 2016 Ike Kurghinyan | MIT |
| Everforest Light | Copyright (c) 2019 sainnhe | MIT |

Ultramarine sets body text in the brand blue on purpose, an exception to "no coloured text" for this theme only. Ultramarine Flood inverts the brand button: white fill, blue text.

Palette limits: Ayu Light, Everforest Light and Rosé Pine Dawn needed most accents darkened to reach AA, so they look less like the source. Rosé Pine and Rosé Pine Dawn have no true green, so success uses foam. Everforest Light has no true violet.

## Implementation

Built: Settings → Notifications with the table and both entry points (header bell, account menu), optimistic saving; `threadReplies` and `showPreview` always enabled, including previously saved false values; root Settings → Appearance with theme, density, names, sort and the three sidebar switches. `/dev/appearance` previews the Settings page with a fixture backend. Theme selection preserves the server-rendered value during hydration.

Verified in light and dark. Required checks: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`.
