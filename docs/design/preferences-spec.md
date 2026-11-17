# Preferences spec

Source: Paper file "Charlie 2", page "Settings · Notifications · sources and Slack overlap", board N4. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Decisions the board carries:

- Notifications settings live at Settings → Notifications (`/settings/notifications`): Desktop notifications, Default reminder time and one table of what notifies you on which channel. The chat Notifications dialog and `?prefs=notifications` are gone.
- No Appearance page. Theme, message density, names, sort and the sidebar options (DMs as a separate tab, DM photos, hide muted) belong in the app's root Settings. The Appearance board is on the "Avazal run · superseded" page.
- Always on, not listed: replies in threads you follow (`threadReplies`) and message previews (`showPreview`) stay `true`.
- Removed: Messages from VIPs and Do Not Disturb while open (`vipsWhilePaused` and `dndWhileOpen` no longer exist), the "Change in Slack ↗" card and every Slack link-out. No nav.
- Changes save as you make them; no footer, no Save button.

## Settings → Notifications (N4)

Paper "Charlie 2", page "Settings · Notifications · sources and Slack overlap", board N4. The page is `/settings/notifications` in the Settings Account group, right after Profile.

| Element | Value |
|---|---|
| Page | `SettingsSection section="notifications"`, description "Choose what Avazal notifies you about. Changes save as you make them." |
| Blocked | `DialogFailure` look above the first card ("Notifications are blocked" / "Allow notifications for Avazal in your browser settings."). The Desktop column is disabled while blocked or while Desktop notifications is off; In app still works. |
| Card | `SettingsCard` (divided): Desktop notifications · "Banners from Avazal on this computer." (`Switch`, default size); Default reminder time · "When a Later reminder has no time." (`OptionSelect`, 6:00 AM to 8:00 PM hourly). |
| Table | `DataTable variant="contained"` under the card. Columns: "Notify me about" (flex, 13 / 20 `ink-body`), "Desktop" (88), "In app" (88), "With Slack open" (128), each channel centred with the shared `Checkbox`, labelled "<row> · <column>". Group rows span the table on `soft`, 12 / 16 medium `ink-secondary`. "With Slack open" is a checkbox on Slack rows only and an `ink-ghost` em dash elsewhere. |
| Entry | The bell in headers (`HeaderActions`) and the account menu navigate to `/settings/notifications`. |

Rows and defaults. "With Slack open" defaults off everywhere: when ticked, Avazal also notifies while a Slack client is connected for you.

| Group | Row | Kind | Desktop | In app |
|---|---|---|---|---|
| Slack | Direct messages | `dm` | on | on |
| Slack | Mentions | `mention` | on | on |
| Slack | Replies in threads I follow | `reply` | on | on |
| Slack | My keywords | `keyword` | on | off |
| Todos | Assigned to me | `todoAssigned` | on | on |
| Todos | Status changes on my todos | `todoStatus` | on | off |
| Todos | Comments on my todos | `todoComment` | on | on |
| Todos | Anything else on my lists | `todoOther` | off | off |
| Avazal | Reminders | `reminder` | on | on |
| Avazal | Agents needing me or finishing | `agent` | on | on |
| Avazal | Mail needing a reply | `mail` | on | off |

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
| `reminderTimes`, `reminderClock` | `chat/later/reminder-times.ts` | 06:00 to 20:00 hourly plus a saved off-hour time; `"09:00"` → "9:00 AM" | Default reminder time |

While preferences load, `NotificationsSection` paints the same layout inside `SkeletonScope`. `/dev/notifications` previews the page with a fixture backend. The mail "needs a reply" desktop alert (`use-desktop-attention.ts`) only fires when `notices.mail.desktop` is on.

## Data

| Reads | Writes |
|---|---|
| `GET /v1/chat/preferences` → `ChatPreferences` (`notices`); browser `Notification.permission` | `PUT /v1/chat/preferences` with `desktopNotifications`, `reminderTime` or the whole `notices` object |

Not shown: `notifyAbout`, `keywords` (still applied by `notify-rules.ts` with their saved values), `threadReplies`, `showPreview` (fixed `true`). Appearance fields (`density`, `names`, `sort`, `dmsTab`, `dmAvatars`, `hideMuted`) are controlled in root Settings at `/settings/appearance`. `homeChannel` (default `null`, meaning the first channel) is the searchable "Open Slack to" picker at the top of root Settings → Slack (`/settings/slack`, shown on web and desktop); it lists the first workspace's open channels by name, and Home (`g s`, ⌘1, the rail, the command menu) opens that channel, falling back to the first open channel when the workspace has no channel by that name. Notifications is the rail's bell tile (`g n`, ⌘2), so Home never lands there unless the workspace has no channels. No board yet. `showTabs` (default `true`) is the Show tabs switch under Theme. Off, with the sidebar open, removes the whole top bar (tabs, draft tabs and the bar's actions) so the sidebar and panel start at the top of the window; on desktop only back/forward stay, above the sidebar under the traffic lights. With the sidebar collapsed the bar comes back without tabs, so the sidebar can be reopened. Theme uses the shared theme provider and applies to every app; see Themes below.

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
| Tokens | `packages/ui/src/styles/themes/<id>.css` | One `:root[data-theme]` block setting every token in `theme.css` except `--radius`. |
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

### Agents · local runs

Local runs use isolated git worktrees. Claude runs with `--permission-mode acceptEdits` and Codex with `exec --full-auto` (workspace-write sandbox), allowing worktree edits without permission-bypass flags.

Settings → Agents → Coding agents includes an always-visible **Local runs** card on web and desktop, independent of the desktop-only **This computer** MCP card. Its `ChoiceRow`, **Who can start runs on this computer**, offers **Everyone** (default), **Chosen members** and **Only me**. Everyone lets teammates start runs; Chosen members shows a searchable workspace member picker below the row, reusing `PickerList`, and allows the selected members plus the owner; Only me restricts starts to the device owner. The chosen list defaults to empty (owner only), excludes the owner and is validated against organization membership on save. Edits save optimistically. Runs remain team-visible; only the starter steers or cancels, while teammates can answer. The server checks the member preference both when starting a run and when the desktop claims it.

The desktop-only **This computer** card also lists **Shared folders**, with **Add folder** opening the native folder picker and **Remove** withdrawing a folder. Only git checkouts can be shared. Paths stay in encrypted device storage; teammates see only basename labels. Empty, loading and failed states stay inside the card.

| Data | Route |
|---|---|
| List/add/remove own shared folders | Desktop `deviceFolders` IPC (`List` / `Add` / `Remove`) |

Gap: add the shared-folder controls and empty/error states to the Agents settings Paper board. Paper is unavailable in the cloud environment.

| Data | Route |
|---|---|
| Read own local-run access | `GET /v1/agents/settings/local-runs` |
| Save own local-run access | `PUT /v1/agents/settings/local-runs` |

Gap: add this row to the Agents settings Paper board when the local Paper server is available.

Built: Settings → Notifications with the table and both entry points (header bell, account menu), optimistic saving; `threadReplies` and `showPreview` always enabled, including previously saved false values; root Settings → Appearance with theme, density, names, sort and the three sidebar switches. `/dev/appearance` previews the Settings page with a fixture backend. Theme selection preserves the server-rendered value during hydration.

Verified in light and dark. Required checks: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`.
