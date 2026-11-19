# Preferences spec

Source: Paper file "Charlie 2", page "Avazal run", section 9, row 9 board (y=14850): Notifications (101, 102). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Decisions the board carries:

- Chat has one preferences surface: a Notifications dialog on the shared dialog frame (`dialogs-spec.md`) with two settings, Desktop notifications and Default reminder time.
- No Appearance page. Theme, message density, names, sort and the sidebar options (DMs as a separate tab, DM photos, hide muted) belong in the app's root Settings. The Appearance board is on the "Avazal run · superseded" page.
- Always on, not listed: replies in threads you follow (`threadReplies`) and message previews (`showPreview`) stay `true`.
- Removed: Notify me about, Keywords, Messages from VIPs, Do Not Disturb while open, the "Change in Slack ↗" card and every Slack link-out. No nav.
- Changes save as you make them; no footer, no Save button.

## Notifications (101, 102)

| Element | Value |
|---|---|
| Dialog | Shared frame, 480px: "Notifications" + ×, description "These apply in Avazal only. Nothing here changes your workspace settings." |
| Card | `SettingsCard`: Desktop notifications · "Banners from Avazal on this computer." (`Switch size="compact"`); Default reminder time · "When a Later reminder has no time." (`OptionSelect`, 6:00 AM to 8:00 PM hourly). |
| Note | "Only in Avazal · changes save as you make them" 12 / 16 `ink-subtle` under the card. |
| Blocked | `DialogFailure` look above the card ("Notifications are blocked" / "Allow notifications for Avazal in your browser settings."); Desktop notifications shows off. |
| Entry | The bell in headers (`HeaderActions`) and the account menu. |

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `DialogFrame` | `packages/ui/src/components/dialog-frame/dialog-frame.tsx` (parts in `dialog-frame/`, looks in `lib/dialog-frame-styles.ts`) | `open`, `onClose`, `width: "confirm" \| "form" \| "picker" \| "details"`; parts `Header`, `Heading`, `Title`, `Description`, `Close`, `Failure`, `Note` | 101, 102 and the other chat dialogs |
| `DialogFailure` | `packages/ui/src/components/dialog-frame/dialog-failure.tsx` (`DialogFrame.Failure`) | `title`, `reason`; `role="alert"` | 102 |
| `SettingsCard density="relaxed"` | `settings/settings-card.tsx` over `List` (`lib/list-styles.ts`) | rows `List.Row` > `List.Content` (`List.Title`, `List.Description`) + `SettingsLane kind="control"`; no fill, 1px inset `border` ring, rows ruled by `shadow-rule` | 101, 102 |
| `OptionSelect look="pill"` | `settings/scheduling/option-select.tsx` → `SelectTrigger variant="pill"` | `label`, `name`, `onChange`, `options`, `value`; 180px popup | Default reminder time |
| `Switch size="compact"` | `packages/ui/src/components/inputs/switch.tsx` | `checked`, `onCheckedChange` | Desktop notifications |
| `NotificationPrefsProvider` | `chat/prefs/notification-prefs-provider.tsx` (context in `notification-prefs-context.ts`) | `{ state: { desktop, blocked, reminderTime }, actions: { setDesktop, setReminderTime }, meta: { loaded } }` over `useChatPreferences` (TanStack Query, optimistic `PUT`) and `chatNotifier().permission()` | `NotificationsDialog`, `DesktopNotificationsRow`, `ReminderTimeRow`, `NotificationsBlocked`, `NotificationsCard` |
| `reminderTimes`, `reminderClock` | `chat/reminder-times.ts` | 06:00 to 20:00 hourly plus a saved off-hour time; `"09:00"` → "9:00 AM" (`clock12`) | Default reminder time |

`NotificationsDialog` (`chat/prefs/notifications-dialog.tsx`) opens on `?prefs=notifications` (the only `prefs` value; `appearance` no longer decodes). While preferences load, `NotificationsCard` paints the same card inside `SkeletonScope`.

## Data

| Reads | Writes |
|---|---|
| `GET /v1/chat/preferences` → `ChatPreferences`; browser `Notification.permission` | `PUT /v1/chat/preferences` with `desktopNotifications` or `reminderTime` |

Not shown: `notifyAbout`, `keywords` (still applied by `notify-rules.ts` with their saved values), `vipsWhilePaused`, `dndWhileOpen` (unused), `threadReplies`, `showPreview` (fixed `true`). Appearance fields (`density`, `names`, `sort`, `dmsTab`, `dmAvatars`, `hideMuted`) are controlled in root Settings at `/settings/appearance`. `homeChannel` (default `null`, meaning the first channel) is the searchable "Open Slack to" picker at the top of root Settings → Slack (`/settings/slack`, shown on web and desktop); it lists the first workspace's open channels by name, and Home (`g s`, ⌘1, the rail, the command menu) opens that channel, falling back to the first open channel when the workspace has no channel by that name. Notifications is the rail's bell tile (`g n`, ⌘2), so Home never lands there unless the workspace has no channels. No board yet. `showTabs` (default `true`) is the Show tabs switch under Theme. Off, with the sidebar open, removes the whole top bar (tabs, draft tabs and the bar's actions) so the sidebar and panel start at the top of the window; on desktop only back/forward stay, above the sidebar under the traffic lights. With the sidebar collapsed the bar comes back without tabs, so the sidebar can be reopened. Theme uses the shared theme provider and applies to every app; see Themes below.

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

Settings → Agents → Coding agents includes an always-visible **Local runs** card on web and desktop, independent of the desktop-only **This computer** MCP card. Its `ChoiceRow`, **Who can start runs on this computer**, offers **Everyone** (default), **Chosen members** and **Only me**. Everyone lets teammates start runs; Chosen members shows a searchable workspace member picker below the row, reusing `PickerList`, and allows the selected members plus the owner; Only me restricts starts to the device owner. The chosen list defaults to empty (owner only), excludes the owner and is validated against organization membership on save. Edits save optimistically. Runs remain team-visible; only the starter steers or cancels, while teammates can answer. This saves the member preference; the device runner is not built yet.

| Data | Route |
|---|---|
| Read own local-run access | `GET /v1/agents/settings/local-runs` |
| Save own local-run access | `PUT /v1/agents/settings/local-runs` |

Gap: add this row to the Agents settings Paper board when the local Paper server is available.

Built: the Notifications dialog and both entry points; two settings with optimistic saving; `threadReplies` and `showPreview` always enabled, including previously saved false values; root Settings → Appearance with theme, density, names, sort and the three sidebar switches. `/dev/appearance` previews the Settings page with a fixture backend. Theme selection preserves the server-rendered value during hydration.

Verified in light and dark. Required checks: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`.
