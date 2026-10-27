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
