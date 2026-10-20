# Composer plan

One composer for new mail, replies and AI drafts, shaped like the Slack, Devin and Capy input boxes: a single rounded box with the text on top and a small toolbar inside its bottom edge. This plan holds the research, the target behaviour, the component architecture and the order of work. No code has been written yet.

> Status, 2026-10-20: proposal, waiting on the open decisions at the end.

## Why

- New messages (`components/mail/compose-form.tsx`) and replies (`components/mail/draft-card.tsx`) are two separate UIs. They use different editors (a `<textarea>` versus a plaintext `contentEditable`), different footers (`compose-footer.tsx` versus `draft-footer.tsx`) and different spacing.
- In a new message, send, schedule and attach sit in a footer at the bottom of the pane, far from the text.
- Most of the logic is already good and stays: autosave, the send gate, deliverability warnings, gaps, stale drafts, undo, schedule presets and attachments (`mail/use-draft-composer.ts`, `mail/use-compose-form.ts`, `mail/use-send-gate.ts`, `mail/send-presets.ts`). This is a UI rebuild on top of them.

## What people need when sending email

Research notes (2026-10-20):

- **Forgotten attachments are the top mistake.**
  - Japan Business Email Association survey, 2024 (1,498 workers): 37.3% made a work-email mistake in the past year. A forgotten attachment was the most common (51.7%), and typos were the mistake readers most often noticed (45.1%). 75% worry most about whether their message will come across as intended. https://businessmail.or.jp/research/2024-result/
  - Microsoft Entourage survey, 2003: almost half named a forgotten attachment as their most common mistake. Typos and accidental reply-all each got about a third. https://news.microsoft.com/source/2003/04/29/oops-i-forgot-the-attachment-and-other-e-mail-faux-pas-microsoft-entourage-survey-spotlights-electronic-communication-trends/
- **What people want:** confidence before sending (right people, attachment present, no gaps or typos), a way back after sending (undo), and speed for routine replies (AI drafts, snippets, keyboard).

### Superhuman (help centre, 2026-10-20)

- **Write with AI:** `Cmd+J` drafts from a prompt, or edits a selection or the whole draft with an instruction.
- **Instant Reply:** three AI replies at the bottom of the thread. `Tab` cycles between them and `Enter`/`R`/`F` inserts one into the composer. Accepting a draft never sends it.
- **Snippets:** `;name` inline or `Cmd+;`. They support variables (first name and so on) and `{placeholders}`, and Superhuman warns before sending if a placeholder is left unfilled. Snippets can be private or shared with the team.
- **Undo:** `Z` within 10 seconds of sending.
- **Remind me** (`Cmd+Shift+H` while drafting), **Send later**, and **Smart Send**, which suggests a send time from the recipient's activity. A scheduled "if no reply" send returns to drafts if the recipient replies first.
- **Read statuses:** a per-recipient opened state. This depends on tracking pixels, so Avazal shouldn't copy it.

### Slashy (help centre, 2026-10-20)

- **Compose modes:** full-screen by default, or a pop-up so you can read mail while writing (several drafts at once).
- **Recipients:**
  - autocomplete with fuzzy search over contact history;
  - `Tab`/`Shift+Tab` moves through To → Cc → Bcc → Subject;
  - chips can be dragged between fields, multi-selected, removed with `Backspace` and cut/pasted.
- **Rich text:** `Cmd+B/I/U`, `Cmd+Shift+X` strikethrough, `Cmd+Shift+7/8` lists, `Cmd+Shift+9` quote, `Cmd+K` link. Pasted URLs become preview cards, and a formatting menu appears on selection.
- **Spell check and autocorrect:** both work offline. Autocorrect is undoable with `Backspace`.
- **Attachments:**
  - `Cmd+Shift+U`, drag and drop, or paste;
  - images dropped in the body are inlined, while images dropped on the attach zone become files;
  - folders are zipped automatically;
  - very large files become Google Drive links;
  - **forgotten-attachment detection**: "add file or send anyway".
- **AI:**
  - ghost-text autocomplete, accepted with `Tab`;
  - `Cmd+Enter` in a thread drafts a reply;
  - a selection toolbar with Improve / Fix grammar / Shorten / Lengthen / Custom;
  - `Cmd+P` rates the email.
  - Drafts appear with Accept / Dismiss, and the AI learns from what you edit.
- **Sending:**
  - `Cmd+Enter` sends with a 30-second undo;
  - `Cmd+Shift+Enter` sends now, skipping undo;
  - `Cmd+Shift+L` schedules;
  - `Cmd+Shift+H` adds a reminder after sending;
  - send and snooze in one step;
  - an offline outbox;
  - bulk send from Drafts.

### Where Avazal stands

| Need | Avazal today | Plan |
| --- | --- | --- |
| AI draft ready on Needs reply mail | Yes (AI-3), with stale "Update draft / Keep" and gaps that block sending | Keep. The box becomes the single place this happens |
| Undo send | Yes (`undoUntil`, `z`) | Keep |
| Send later with presets and a custom time | Yes | Move into the toolbar |
| Deliverability warnings and confirm before sending | Yes (`SendVerdict`, `SendConfirmDialog`) | Show as a notice on the box |
| Recipient autocomplete | Yes, from contacts already seen in mail (`knownContacts`) | Chip UI with keyboard selection; drag between fields later |
| From picker (aliases) | Yes | Keep, shown inside the recipients area |
| Attachments: picker and drop | Yes | Add paste and `Cmd+Shift+U` |
| Forgotten-attachment check | No | **Phase 1** |
| Unfilled `{placeholder}` check | No | Phase 2, with snippets |
| AI rewrite of a selection or the whole draft | Regenerate only | Phase 2: "Rewrite" with an instruction (`Cmd+J`) |
| Snippets | No | Phase 2 |
| Rich text | No (plain text out) | Phase 3, decision below |
| Pop-up compose, several drafts at once | No | Later |
| Remind if no reply | No (Waiting tab covers part of it) | Later, as a send option |
| Read receipts and pixels | No | Never. They conflict with stripping trackers |

## Target shape

```
┌ notice (optional, attached to the top edge) ──────────────────────┐
│ ● Written before Maya's 2:05 reply.        Update draft · Keep    │
├───────────────────────────────────────────────────────────────────┤
│ To  (Maya Chen ×)                                        Cc  Bcc  │  ← single row in replies
│ Subject  Partner meeting next week?                               │  ← new mail only
│                                                                   │
│ Hi Maya, Wednesday at 2pm works…                                  │  ← editor, grows to ~50% of the pane
│                                                                   │
│ [deck.pdf ×] [notes.png ×]                                        │  ← attachment chips
│ ＋  ◷  ✦ Rewrite                       Saved · 🗑   ( ↑ ⌘↵ )      │  ← toolbar, fixed 40px
└───────────────────────────────────────────────────────────────────┘
```

- **Frame:** `rounded-lg`, a raised surface and `shadow-card`, using tokens only. The frame shows a focus ring when the editor is focused, like Devin's box.
- **Notice slot:** stale draft, deliverability warnings, a failed send and gaps left to fill. It is rendered in the frame's top edge, the way Slack shows "X is from Notra".
- **Recipients:**
  - In a reply, the recipients collapse to one chip row ("To Maya Chen"); clicking or `Tab` expands Cc/Bcc.
  - In new mail, To and Subject both show.
  - The From picker appears only when there are aliases.
- **Editor:** grows with its content up to `max-h-[50cqh]`, then scrolls inside the box. The placeholder is "Write a reply…" or "Write your message".
- **Toolbar, left:** `＋` (attach; on hover it shows the drop zone), `◷` (schedule menu using `sendPresets`) and `✦ Rewrite` (replies; disabled while AI is writing).
- **Toolbar, right:**
  - status text (Saving… / Saved / Couldn't save · Retry);
  - discard (icon with a tooltip, then a confirm if the draft is non-empty);
  - a round accent **Send** button with a `⌘↵` hint.
  - Send is disabled with a reason tooltip while gaps are unfilled.
- **Placement:** see open decision 1.

## Keys

| Key | Action | Notes |
| --- | --- | --- |
| `⌘↵` | Send (with the undo window) | Existing `compose.send` |
| `⌘⇧↵` | Send now, skipping undo | New, optional |
| `⌘⇧L` | Schedule menu | New |
| `⌘⇧U` | Attach | New, same as Slashy |
| `⌘J` | Rewrite with instruction | Phase 2 |
| `Esc` | Leave the editor, then close | Existing two-step behaviour in `keymap.ts` |
| `Tab` / `⇧Tab` | To → Cc → Bcc → Subject → body | |
| `Enter` | New line | Never sends. Email isn't chat |

Shortcuts go in the keymap registry so the shortcuts sheet and command menu pick them up.

## Architecture: compound components with the provider holding the state

This follows Vercel's composition patterns (https://github.com/vercel-labs/agent-skills/tree/main/skills/composition-patterns): no boolean props, compound components, a provider that alone knows how state is managed, a generic `{ state, actions, meta }` context, explicit variants, children over render props, and React 19 `use()` instead of `useContext`.

### Context interface

```ts
// components/mail/composer/composer-context.ts
interface ComposerState {
  readonly phase: "idle" | "writing" | "stale" | "sending" | "sent";
  readonly save: "saved" | "saving" | "failed";
  readonly attachments: readonly AttachmentChip[];
  readonly notice: ComposerNotice | null;   // stale | warnings | failed | gaps
  readonly blockedReason: string | null;    // why Send is disabled
}
interface ComposerActions {
  readonly send: () => void;
  readonly schedule: (at: Date) => void;
  readonly attach: (files: readonly File[]) => void;
  readonly discard: () => void;
  readonly retrySave: () => void;
  readonly rewrite?: (instruction?: string) => void; // replies only
}
interface ComposerMeta {
  readonly editor: RefObject<EditorHandle | null>; // focus, insertText, text
  readonly recipients: RecipientsModel;            // to/cc/bcc, contacts, toggle
}
```

The state and actions contexts are split, so typing doesn't re-render the toolbar. The editor stays uncontrolled, as `DraftEditor` already is, and reports text through the provider's debounced autosave rather than setting React state on each key.

### Providers (one per data source, same UI)

```tsx
function ReplyComposerProvider({ thread, children }) {
  const composer = useDraftComposer(thread); // existing hook, unchanged
  return <Composer.Provider {...toComposer(composer)}>{children}</Composer.Provider>;
}
function NewComposerProvider({ draft, prefill, children }) {
  const compose = useComposeForm({ draft, prefill }); // existing hook
  return <Composer.Provider {...toComposer(compose)}>{children}</Composer.Provider>;
}
```

### Parts

`Composer.Frame`, `Composer.Notice`, `Composer.Recipients`, `Composer.From`, `Composer.Subject`, `Composer.Editor`, `Composer.Attachments`, `Composer.DropZone`, `Composer.Toolbar`, `Composer.Attach`, `Composer.Schedule`, `Composer.Rewrite`, `Composer.Status`, `Composer.Discard`, `Composer.Send`.

### Explicit variants instead of flags

```tsx
export function ReplyComposer() {
  return (
    <Composer.Frame>
      <Composer.Notice />
      <Composer.Recipients collapsed />
      <Composer.Editor placeholder="Write a reply…" />
      <Composer.Attachments />
      <Composer.Toolbar>
        <Composer.Attach /> <Composer.Schedule /> <Composer.Rewrite />
        <Composer.Status /> <Composer.Discard /> <Composer.Send />
      </Composer.Toolbar>
    </Composer.Frame>
  );
}

export function NewComposer() {
  return (
    <Composer.Frame>
      <Composer.Notice />
      <Composer.From />
      <Composer.Recipients />
      <Composer.Subject />
      <Composer.Editor placeholder="Write your message" />
      <Composer.Attachments />
      <Composer.Toolbar>
        <Composer.Attach /> <Composer.Schedule />
        <Composer.Status /> <Composer.Discard /> <Composer.Send />
      </Composer.Toolbar>
    </Composer.Frame>
  );
}
```

Forward, pop-up and an AI-writing preview become new variants or providers, not new props.

### Editor seam

`Composer.Editor` exposes `EditorHandle` (`focus`, `insertText`, `text`, `setText`). Phase 1 uses one plaintext `contentEditable`, promoted from `DraftEditor` and covering gaps (`draft-body.ts`). New mail moves off the `<textarea>`. A rich editor later (TipTap/ProseMirror, lazy-loaded when the box opens) implements the same handle, so no other part changes.

### File layout

`apps/web/src/components/mail/composer/` holds `composer-context.ts`, one file per part, `reply-composer.tsx` and `new-composer.tsx`. Pure logic, such as the forgotten-attachment check and notice selection, goes in `apps/web/src/mail/` with unit tests, following the existing `*-view.ts` / `*.test.ts` style.

## Pre-send checks (Phase 1)

They run in the existing send gate, in this order:
1. **Hard blocks:** no recipient, unfilled gaps, server `SendBlock`. Send is disabled and shows the reason.
2. **Forgotten attachment:** the body (excluding quoted text) matches `attach(ed|ment)|enclosed|see the file`, and there are no attachments. This shows a notice with "Attach file" and "Send anyway". It is pure and unit-tested on real phrasings.
3. **Server `SendWarning`s:** deliverability warnings, shown as notices with acknowledgement (existing).
4. **Confirm dialog** for anything that already requires it (existing `SendConfirmDialog`).

## Layout stability (see `no-layout-shift` and `page-performance` skills)

- The toolbar is a fixed 40px, recipient rows keep their existing fixed heights (38/34px), and the status text has a reserved width.
- **AI writing state:** shimmer lines inside the editor area at the height of a typical draft. The `DraftNotice` swap goes away, so the switch from writing to the draft doesn't change geometry.
- **Notices:** the notice slot sits above the editor.
  - If the box is pinned to the bottom, it grows upward and the thread scroll stays anchored to the bottom.
  - If the box stays inline, a notice that appears after an action (warnings) is the only allowed size change, and it animates with `grid-template-rows`, not `height`.
- Attachment chips have a fixed height and wrap. Adding one may grow the box, but nothing above it moves.
- **New specs:**
  - in `layout-shift`: opening the box, the AI-writing → draft swap, stale → updated, adding an attachment, and a warning appearing;
  - in `skeleton-parity`: the writing skeleton against the loaded draft.

## Accessibility

- The frame is a labelled `form` region ("Reply to Maya Chen" / "New message").
- The editor is `role="textbox" aria-multiline` with a visible placeholder.
- Every toolbar button has an `aria-label` and `aria-keyshortcuts`.
- Status and notices use `aria-live="polite"`. Send's disabled reason goes in `aria-describedby`.
- Focus order: recipients → subject → editor → toolbar. `Esc` returns focus to the thread.

## Performance

- The composer is lazy-loaded with the thread route chunk, not the entry chunk. Check with `bun run perf:pages` (JS kB must not grow on inbox cold load).
- Keystrokes must not re-render the thread. Use the split contexts, the uncontrolled editor and memoized parts.
- A rich editor, if adopted, is loaded with `import()` on first focus.

## Order of work

### Phase 1: one composer, plain text
- [ ] Add `composer/` parts and context, then build every state in `/dev/drafts`, light and dark: empty, typing, writing, stale, gaps, warnings, attachments, save failed, sending, sent.
- [ ] Wire `ReplyComposerProvider` to `useDraftComposer`, switch `DraftCard`, and update the `draft-*` e2e specs.
- [ ] Wire `NewComposerProvider` to `useComposeForm`, switch `ComposePane`, and move new mail to the shared editor.
- [ ] Add the forgotten-attachment check and the new keys (`⌘⇧U`, `⌘⇧L`, `⌘⇧↵`).
- [ ] Delete `compose-header.tsx`, `compose-footer.tsx` and `draft-footer.tsx`, then update `DESIGN.md` (Composer section).
- [ ] Run the layout-shift and skeleton-parity specs, plus `perf:pages` against `main`.

### Phase 2: speed
- [ ] **Rewrite:** `⌘J` with an instruction, applied to a selection or the whole draft, using the existing draft model.
- [ ] **Snippets:** `;name` with variables and `{placeholders}`, plus a check for unfilled placeholders before sending.
- [ ] Paste images and files as attachments, and drag recipient chips between fields.

### Phase 3: formatting (only if chosen)
- [ ] TipTap behind `EditorHandle`, loaded on first focus, with `Cmd+B/I/U`, lists, links and a selection toolbar.
- [ ] The server sends `text/html` and `text/plain` together. The outgoing schema already has `html` as optional, so the work is sanitising and generating the plain-text part from the HTML.

## Open decisions

1. **Reply placement:** pinned to the bottom of the thread (Slack, Devin; always in reach) or inline after the last message (today; reads like Gmail)? Recommendation: pinned.
2. **Formatting:** Phase 3 or now? Recommendation: Phase 3. Phase 1 leaves room for an "Aa" button so adding it later moves nothing.
3. **New mail:** a full pane (today) or a pop-up over the inbox (Slashy, Gmail)? Recommendation: keep the pane for Phase 1; add a pop-up variant later.
