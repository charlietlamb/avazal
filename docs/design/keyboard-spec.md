# Keyboard spec

Source: Paper file "Charlie 2", page "Avazal run", section 21: Keyboard shortcuts settings (150, 151), Shortcuts sheet (152), Keyboard model and default keymap (153). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

References: Superhuman (single letters, G sequences, `?` sheet, the command menu teaches keys), Linear (`?`, `⌘K`), herdr (prefix sequences, `/` filters the key list, keys as lists), paradev (Settings page to rebind, disable and reset; `⌘B`, `⌘1–9`).

## Model (153)

| Rule | Value |
|---|---|
| Kinds of key | Chord (`⌘K`, `⇧⌘]`), single key (`E`, `J`, `?`), sequence (`G` then `I`, two steps, one second apart). A command can have several keys. |
| Modifiers | `mod` is ⌘ on a Mac and Ctrl elsewhere. On a Mac Ctrl is its own key (`ctrl+tab`, `ctrl+1–9` pick tabs) and never stands in for ⌘. Option chords and brackets read the physical key (`event.code`), so ⌥⌘W works on every layout. |
| Who gets the key | Open menu or dialog first, then the focused pane's space (Mail, Slack, Calendar…), then General and Navigation. Inside a space the first command whose condition holds wins. All handlers of one key press share the pending sequence, so a space's `M` never takes the second key of `G M`. |
| While typing | In a field only chords with ⌘, ⌥ or ⌃, Esc and Tab reach commands. Enter and Space on a focused button press the button. |
| Moving focus | `F6` / `⇧F6` cycle sidebar, main view and each side pane. In lists `J`/`K` or arrows move, Enter opens, Esc goes back a level. |
| Web vs desktop | `⌘T`, `⌘W`, `⌘N`, `⇧⌘T`, `⇧⌘N` and `⌘1–9` belong to the browser: those keys only bind in the desktop app, and desktop-only commands say "Desktop app". The desktop menu shows chord accelerators; single keys and sequences show as menu hints. |

## Default keymap

| Section | Command | Keys |
|---|---|---|
| General | Command menu · Keyboard shortcuts · Toggle sidebar · Settings · Toggle theme · Jump to the message box | `⌘K` · `?` · `⌘B` · `⌘,` · `⇧T` · `⌘I` |
| Navigation | Go to Slack, Calendar, Email, Files, Agents | `G C`, `G L`, `G M`, `G F`, `G A`; desktop also `⌘1–5` |
| Navigation | Focus next / previous area · Back · Forward | `F6` · `⇧F6` · `⌘[` · `⌘]` (Back and Forward desktop) |
| Tabs and panes | New, close, reopen, close others · next, previous tab · next, previous pane, zoom pane | `⌘T`, `⌘W`, `⇧⌘T`, `⌥⌘W` · `⇧⌘]` or `⌃Tab`, `⇧⌘[` or `⌃⇧Tab` · `⌥⌘→`, `⌥⌘←`, `⇧⌘↩` |
| Mail | Thread list, actions, compose, `G I/W/U/O/D/S` views | Unchanged from the Mail keymap (`J K ↩ H L E ⇧I ⇧U R F C ⌘↩ S ⌘⌫ Z ⌘\`) |
| Chat | React · Open thread · Forward · Save for later · New message | `E` or `R` · `T` · `F` · `A` · `C` (desktop also `⌘N`) |
| Agents | New agent run | `N` |
| Calendar | Go to today · next / previous · day, week, month view | `T` · `J` / `K` · `D`, `W`, `M` |

The same key in two spaces is not a conflict (`E` in Mail and Chat, `T` in Chat and Calendar). Theme toggle takes `⇧T` so Chat's `T` opens a thread.

## Settings, Keyboard (150, 151)

| Element | Value |
|---|---|
| Page | `/settings/keyboard`, Account group, between Appearance and Scheduling; shared settings column, `SettingsCard` rows 40px. "Reset all" in the section actions. |
| Toolbar | Search by name; "Record keys" filters by what you press; All / Edited segmented tabs with the edited count. |
| Single-key shortcuts | First card. Off (WCAG 2.1.4) stops letters, digits and symbols without ⌘, ⌥ or ⌃ everywhere, including G sequences. |
| Sections | General, Navigation, Tabs and panes, Mail, Chat, Agents, Calendar. A section with no matches hides. |
| Row | Label, "Desktop app" tag, edited dot; keys in one right lane (sequences read "G then M", alternatives are separate keycaps, + on hover or focus); fixed 24px reset lane with ↺ on edited rows. |
| Recording | Keycap Enter or click records a replacement, Backspace removes it; removing the last key shows "Off". A chord saves at once; a plain key waits one second for a second key or saves on Enter; Esc cancels. |
| Conflict | Only when both work in the same place or either is General or Navigation. Replace moves the key and leaves the other command its remaining keys. |
| Refused | `⌘Q ⌘H ⌘M ⌘C ⌘V ⌘X ⌘A ⌘Z`, and Tab, Esc or Enter on their own, with the reason. |

## Shortcuts sheet (152)

`?` toggles a `SidePanel` from every space; also "Keyboard shortcuts" in `⌘K` and the account menu. The current space's section comes first. Focus starts in the filter, `/` returns to it; it filters by name and key text. Rows show the user's keys in muted ink at 28px; commands that are off are left out. Section names stick to the top while scrolling and a hairline separates sections. Sequences are two key tiles with no "then" (screen readers still hear it). No match reads "No shortcuts match". Footer "Customize shortcuts", in muted ink, opens Settings, Keyboard.

## Composition

| Part | File |
|---|---|
| Catalog (labels, sections, default keys) | `apps/web/src/keyboard/shortcuts.ts` |
| Pure rules: active keys, edits, conflicts, reserved keys, matching | `apps/web/src/keyboard/keybindings.ts` |
| Shared sequence state | `apps/web/src/keyboard/key-sequence.ts` |
| Store synced from preferences; `keysOf`, `hintOf`, `useFirstKeysOf` | `apps/web/src/keyboard/keyboard-store.ts` |
| Handlers: `useCommandKeys`, `useShortcutCommand`; app-wide `AppKeys` | `apps/web/src/keyboard/use-command-keys.ts`, `app-keys.tsx` |
| Desktop menu entries | `apps/web/src/keyboard/menu-commands.ts` |
| Settings page | `apps/web/src/components/settings/keyboard/`, editor state in `apps/web/src/keyboard/use-keyboard-editor.ts` |
| Sheet | `apps/web/src/components/keyboard/shortcuts-sheet.tsx` |
| Key tokens and glyphs | `packages/ui/src/lib/keyboard/key-chord.ts`, `key-glyphs.ts`, `KbdSequence` in `packages/ui/src/components/kbd.tsx` |

## Data

| Reads | Writes |
|---|---|
| `GET /v1/chat/preferences` → `keybindings` (command id → key list; absent means defaults, `[]` means off), `singleKeyShortcuts` (default `true`) | `PUT /v1/chat/preferences` with `keybindings` or `singleKeyShortcuts`, optimistic, same on web and desktop |

## Gaps

- Files has no space-specific commands yet; its section is not listed.
- Native Electron menu refresh after a rebind is covered by unit tests only; verify in a separate desktop session.
