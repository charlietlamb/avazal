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
| `DialogFrame` | `packages/ui/src/components/dialog-frame.tsx` (parts in `dialog-frame/`, looks in `lib/dialog-frame-styles.ts`) | `open`, `onClose`, `width: "confirm" \| "form" \| "picker" \| "details"`; parts `Header`, `Heading`, `Title`, `Description`, `Close`, `Failure`, `Note` | 101, 102 (the dialogs spec moves the rest onto it) |
| `DialogFailure` | `packages/ui/src/components/dialog-frame/dialog-failure.tsx` (`DialogFrame.Failure`) | `title`, `reason`; `role="alert"` | 102 |
| `SettingsCard density="relaxed"` | `settings/settings-card.tsx` over `List` (`lib/list-styles.ts`) | rows `List.Row` > `List.Content` (`List.Title`, `List.Description`) + `SettingsLane kind="control"`; no fill, 1px inset `border` ring, rows ruled by `shadow-rule` | 101, 102 |
| `OptionSelect look="pill"` | `settings/scheduling/option-select.tsx` → `SelectTrigger variant="pill"` | `label`, `name`, `onChange`, `options`, `value`; 180px popup | Default reminder time |
| `Switch size="compact"` | `packages/ui/src/components/switch.tsx` | `checked`, `onCheckedChange` | Desktop notifications |
| `NotificationPrefsProvider` | `chat/prefs/notification-prefs-provider.tsx` (context in `notification-prefs-context.ts`) | `{ state: { desktop, blocked, reminderTime }, actions: { setDesktop, setReminderTime }, meta: { loaded } }` over `useChatPreferences` (TanStack Query, optimistic `PUT`) and `chatNotifier().permission()` | `NotificationsDialog`, `DesktopNotificationsRow`, `ReminderTimeRow`, `NotificationsBlocked`, `NotificationsCard` |
| `reminderTimes`, `reminderClock` | `chat/reminder-times.ts` | 06:00 to 20:00 hourly plus a saved off-hour time; `"09:00"` → "9:00 AM" (`clock12`) | Default reminder time |

`NotificationsDialog` (`chat/prefs/notifications-dialog.tsx`) opens on `?prefs=notifications` (the only `prefs` value; `appearance` no longer decodes). While preferences load, `NotificationsCard` paints the same card inside `SkeletonScope`.

## Data

| Reads | Writes |
|---|---|
| `GET /v1/chat/preferences` → `ChatPreferences`; browser `Notification.permission` | `PUT /v1/chat/preferences` with `desktopNotifications` or `reminderTime` |

Not shown: `notifyAbout`, `keywords` (still applied by `notify-rules.ts` with their saved values), `vipsWhilePaused`, `dndWhileOpen` (unused), `threadReplies`, `showPreview` (fixed `true`). Appearance fields (`density`, `names`, `sort`, `dmsTab`, `dmAvatars`, `hideMuted`) move to root Settings.

## Phase B plan

1. Replace `PreferencesDialog` + `PreferencesNav` with a Notifications dialog on the shared frame; delete the nav and the Appearance page (`appearance-page.tsx`, `theme-cards.tsx`, `segmented-switch.tsx` if unused).
2. Two rows; delete Notify me about, Keywords (`keywords-field.tsx`), Replies in threads, Show preview, VIPs, Do Not Disturb and `ProviderOnlyCard`. `threadReplies` and `showPreview` default to `true`.
3. Move the Appearance settings into root Settings (separate change, owned by Settings).
4. Gate: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`.

Steps 1, 2 and 4 are built. Step 3 is open: root Settings has no Appearance page yet, so density, names, sort and the sidebar options have no control until it lands (their saved values still apply); theme stays on the rail's theme button.
