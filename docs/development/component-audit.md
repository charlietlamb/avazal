# Web component audit

The audit covered the Workspace shell, chat and composer, agents, mail, calendar,
tasks, trigger editors, settings and authentication, Ledger, public routes,
document and file viewers, and the shared UI package. Electron renders the same
web app for product surfaces; its separate demo controls and loading windows
emit small HTML documents from the main process. Those windows remain native
HTML and do not gain a React runtime.

## Inventory

Counts are literal opening tags in production TSX under `apps/web/src`, compared
against the parent revision of the audit change. The inventory excludes test,
spec and story files and dev, test and fixture directories. It does not count
primitives under `packages/ui`, native elements emitted by components, or markup
inside Electron's TypeScript strings. These are source-site counts, not a count
of controls rendered on screen.

| Native element | Before | After |
| --- | ---: | ---: |
| Button | 235 | 174 |
| Input | 38 | 32 |
| Textarea | 8 | 7 |
| Select | 0 | 0 |

## Consolidation and parity

| Surface | Shared implementation and parity to check |
| --- | --- |
| Shared UI | Composable tooltip buttons, command rows, tab-fit ruler items, invite fields and select options. Keep each caller's label, key handling and pending state; the ruler remains hidden from the accessibility tree and uses the original measurement classes. |
| Chat and composer | Reuse composer cards, tool buttons, attachment actions, emoji popover, media stage, message details and menu content. Keep lazy picker loading, editable focus, upload and playback controls, channel- and thread-specific actions and image navigation. |
| Workspace navigation and dialogs | Reuse channel menu actions and dialog form layout; group fields use the existing field components. Recipient options share their layout without replacing the active-descendant, keyboard events or selection model. Tab overflow uses PickerSearch while keeping its counts and activation behavior. |
| Workspace and Ledger settings | The same invite composition renders email and role fields; only Ledger offers Owner. Workspace keeps inline submit errors and native Enter submit. Labelled, OAuth workspace and settings selects share item rendering without sharing labels or write behavior. Notification and scheduling rows share their layout. |
| Dashboard and Workspace search | Command entries share icon, label and trailing slots, not ranking, routing or dispatch. Ledger compact search uses SearchField with its own dimensions and styling. |
| Ledger and triggers | Buttons and button-styled links share a recipe; links stay links. Trigger and source property rows, segmented radio controls, status dots and person/avatar stacks reuse primitives. Keep each surface's token choices, event handling, names and overflow. The existing 7px corners are preserved rather than rounded to the nearest generic radius. |
| Tasks | Page and pane share Add field; board lanes and message previews share their repeated structure. Grid editors keep their dedicated editing and focus contract. |
| Agents, mail and remaining routes | Agents reuse run prompt fields, image previews and action controls. Mail shares message body/frame/header and row actions. Calendar shares its date and timeline markup. Landing, authentication, and desktop handoff use shared presentation without changing navigation destinations or window drag behavior. |

## Native exceptions

- File inputs in chat, mail, tasks and settings keep their browser file-picker
  behavior. Range and media controls keep their timing, pointer and keyboard
  behavior. Media hit targets, hover actions and the lightbox backdrop are not
  interchangeable with a styled form button.
- Rich-text, mail composition, inline task and trigger editors, custom pickers
  and shortcut capture own their focus, value and keyboard behavior. Keep
  distinct row activation, drag/drop and editing controls where a shared
  component would hide those contracts.
- Hidden submit controls for keyboard submission are intentional. The floating
  mail composer still uses a nonmodal dialog. Native links remain links,
  including links styled as buttons.
- Remaining native buttons include local disclosure, grid, drag and action
  controls and a few feature-specific primitives such as mail row actions.
  Similar tag names are not enough reason to turn them into a general wrapper.
- The isolated Electron demo/control pages keep their native buttons and bridge
  wiring. The web inventory is not proof of native Electron interaction parity.

The most sensitive review points are focus restoration, form submission,
keyboard navigation in search and recipient pickers, overflow measurement, and
styles on controls that opted out of the default shared variants. Validate
those in the fixture stack; this refactor does not need live accounts or sends.
