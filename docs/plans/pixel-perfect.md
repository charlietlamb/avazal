# Pixel-perfect v1 plan

Historical v1 plan and fixture catalogue. Use the [current mail spec](../design/mail-spec.md) for Inbox and the reader; the All/Waiting pills, People sidebar and the old Move menu below describe the v1 boards, not the current product.

Make the web app match the v1 artboards in Paper 1:1, and prove it in a real Chrome. This plan is written for Claude Code with Claude in Chrome. Branch: `layout/agentic-shell`.

Paper file "Charlie", page "Avazal layout": <https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0>. A link to one artboard is the page link plus `/<node id>`.

## Ground rules

- **Paper is the source of truth.** Read every value with the Paper MCP (`get_jsx`, `get_computed_styles`, `get_node_info`). Never read sizes or colours from a screenshot. Paper desktop must be running with the file open.
- **Dark theme is matched 1:1.** Paper only has dark artboards. Light theme gets no pixel diff. It's checked only for the same structure, using the matching light tokens.
- **Tokens only in app code.** Every Paper hex maps to a token in `packages/ui/src/styles/theme.css`. The mapping is decided once, as a batch, in Phase 0b. Update `DESIGN.md` whenever a shared component changes.
- **Pass bar for every artboard:**
  - **Boxes (hard gate):** every tagged element's box is within 1px of Paper.
  - **Styles (hard gate):** colour, font size, weight, line height, radius, border and padding match Paper exactly.
  - **Pixels outside text (hard gate):** at most 0.5% of the pixels outside text boxes differ.
  - **Pixels inside text (advisory):** differences inside text boxes are reported but never fail the run, because Paper and Chrome anti-alias Geist differently.
- **Scope of this PR:** the 23 artboards in the in-scope table (Selected 2 is reference-only, D-15). The calendar (P-6) and the new artboards (P-7) ship in a follow-up PR on the same harness (D-12).
- **Standing repo rules:** no `//` comments, explicit types, no `any`, `cn` for classes, no nested ternaries, no layout shift (`no-layout-shift` skill), bun and `bun:test`. Commits are plain, with no AI attribution.

## What this branch already has

### Code

The [original Agentic layout brief](agentic-layout.md) records why the shell switched from a permanent list column to a full-width list or reader, and why the calendar pane was designed to accept more tabs later. Its storage keys, People grouping, and unchecked tasks are historical. For current layout, use the [shell and tabs spec](../design/shell-nav-spec.md), [mail spec](../design/mail-spec.md), and [calendar grid spec](../design/calendar-grid-spec.md). The [calendar API range](../../packages/schema/src/calendar/api.ts) is capped at 62 days; the six-week month grid fits within it.

- `548aebc` "Agentic shell" introduced:
  - People in the sidebar (`sidebar-people.tsx`, `sidebar-person.tsx`, `sidebar-thread.tsx`, `mail/sidebar-people.ts`).
  - Thread tabs (`components/shell/thread-tabs.tsx`, `thread-tab.tsx`, `mail/thread-tabs.ts`, `mail/use-thread-tabs.ts`).
  - The shell (`components/shell/app-panel.tsx`, `app-tab-bar.tsx`, `pane-toggle.tsx`, `sidebar-toggle.tsx`).
  - The reader's calendar pane (`reader-side-pane.tsx`, `calendar/day-strip.tsx`, `draft-times-footer.tsx`).
  - Calendar Day/Week/Month views, and the now line (`calendar/*`).
- `43f0992` merges `main`, which brings contacts (SC-14), meeting holds (SC-8) and accepting invites (SC-9). In that merge:
  - `thread-reader.tsx` keeps our column layout and adds main's `InviteCard` above the reply footer.
  - The sidebar keeps our People list. Clicking a person's avatar opens main's `ContactCard`, and the avatar uses the contact photo when there is one (`sidebar-people.tsx`, `sidebar-person.tsx`). Main's `contacts/people-section.tsx` was deleted.
  - `packages/calendar/src/services/calendar-sync.ts` compares channel tokens with `TextEncoder` bytes instead of `Buffer`, which fixes a typecheck error that came from main.

### Backend support for v1

| Feature | Supported | Where |
|---|---|---|
| Send later | Yes | `SendOptions.sendAt`, `/v1/mail/outbox/:id/reschedule`, `cancel`, `send-now` |
| Undo send (Z) | Yes | `SendAccepted.undoUntil` |
| Cc, Bcc, attachments | Yes | `ComposeFields.cc`, `bcc`, `attachments`, `/v1/mail/attachments` |
| Recipient suggestions | Yes | `/v1/contacts/search`, `contactSuggestionsQuery` |
| Move to a label | Yes | `PUT /v1/mail/threads/:threadId/labels/:labelId` |
| AI reply drafts and gaps | Yes | `POST /v1/mail/threads/:threadId/draft` |
| Undo Done | **No** | `ThreadAction` is only `markRead`, `markUnread`, `archive`, `notSpam`. Added in step B-1 below |
| Undo Move | Yes | `applyToThread` takes `apply: true \| false \| null`. Sending the previous value restores it |
| Moving to a classification (Needs reply, Updates, Other) | Yes | Sender override: `PUT /v1/mail/senders/:email/override` with `{ _tag: "Move", tab }`, already used by `tab-chip-menu.tsx`. Waiting isn't a move target (D-11) |
| All view (every classification, day groups) | **No** | `/v1/mail/threads` takes one `tab`. Added in step B-2 (D-13) |
| Unsubscribe | **No** | No action exists. Reader 1 has no U hint (D-7) |
| Snooze | **No** | Out of v1. Every H Snooze hint is removed |
| ⌘J to write a new email with AI | **No** | Out of v1. The hint is removed |

## In scope: the v1 artboards

Each row is one pixel-diff target. "URL" is the dev route that renders the matching state. The `scene` search param is new (step C-1).

| Artboard | Paper | URL on `/dev/mail?state=design` |
|---|---|---|
| View 2 — Inbox, filter pills (the inbox) | [5OWY-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5OWY-0) | (no extra params: `tab=all` is the default) |
| View 3 — Waiting | [5P56-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5P56-0) | `&tab=waiting` |
| View 4 — Updates | [5PDE-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5PDE-0) | `&tab=updates` |
| View 5 — Label: Investors | [5PLM-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5PLM-0) | `&label=slbl_investors` |
| View 7 — Drafts | [5Q22-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5Q22-0) | `&folder=drafts` |
| View 8 — Scheduled | [5QAA-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5QAA-0) | `&folder=scheduled` |
| View 9 — Possibly not spam | [5QII-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5QII-0) | `&folder=rescue` |
| View 10 — Inbox, all done | [5QQQ-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5QQQ-0) | `?state=design-empty&tab=needs_reply` (View 10 is the Needs reply pill when it's empty) |
| View 11 — Inbox, loading | [5QYY-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5QYY-0) | `?state=design-loading` |
| Selected 1 — Row focused, quick actions | [5SOH-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5SOH-0) | `&scene=row-focus` |
| Selected 3 — Move to menu | [5S8B-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5S8B-0) | `&thread=thr_design_maya&scene=move-menu` |
| Reader 1 — Automated email | [5T2B-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5T2B-0) | `&thread=thr_design_stripe` |
| Reader 2 — Waiting thread | [5U53-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5U53-0) | `&tab=waiting&thread=thr_design_owen` |
| Reader 3 — From Drafts | [5TFJ-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5TFJ-0) | `&folder=drafts&thread=thr_design_daniel` |
| Reader 4 — From Scheduled | [5TLL-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5TLL-0) | `&folder=scheduled&thread=thr_design_investors` |
| Reader 5 — Needs reply, draft ready | [5V9O-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5V9O-0) | `&thread=thr_design_maya` |
| Reader 6 — Draft, gap filled | [5VH4-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5VH4-0) | `&folder=drafts&thread=thr_design_daniel&scene=gap-filled` |
| Reader 9 — Long thread, middle folded | [5YWW-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5YWW-0) | `&tab=waiting&thread=thr_design_nina` |
| Reader 10 — Loading | [5Z51-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5Z51-0) | `?state=design-thread-loading&tab=waiting&thread=thr_design_nina` |
| Reader 11 — Couldn't load | [5ZBR-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5ZBR-0) | `?state=design-thread-error&tab=waiting&thread=thr_design_nina` |
| Reply A — Compact (Linear) | [5WNM-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5WNM-0) | `&thread=thr_design_maya&scene=reply-typing` |
| New email A — Labelled rows (Slashy) | [5XLH-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5XLH-0) | `&compose=new` |
| Toast 1 — Done, undo | [5YOE-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5YOE-0) | `&scene=done-toast` |

Reference only, with no diff of its own: [Inbox 1b — Single line, day groups](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5OG5-0) (`5OG5-0`). It defines the list rows and day groups, and View 2 adds the filter pills on top. View 1 was dropped in favour of View 2's pills.

The calendar artboards are in scope only for what the backend serves, and their current artboards use the old shell. Step P-6 redraws them first:
- [01b — Calendar tab (week)](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5JTH-0) (`5JTH-0`)
- [04a — Inline draft + day calendar](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5KO9-0) (`5KO9-0`)
- [04a-ii — Calendar view + assistant](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5LQK-0) (`5LQK-0`), without the assistant

## Out of scope, kept in Paper as parked

| Artboard | Paper | Why |
|---|---|---|
| Reader 7 — Reply composer (R) | [5VNH-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5VNH-0) | Superseded by Reply A |
| Reader 8 — New email (C) | [5VTP-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5VTP-0) | Superseded by New email A |
| View 6 — Person: Maya Chen | [5PTU-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5PTU-0) | No person view (D-2) |
| Reader 12 — Snooze picker (H) | [5ZJW-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5ZJW-0) | No snooze backend |
| Reply B — Rows + quiet actions | [5WTG-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5WTG-0) | Variation not picked |
| Reply C — Inline as a message | [5WZA-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5WZA-0) | Variation not picked |
| Reply D — Quick replies | [5X54-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5X54-0) | Variation not picked |
| Reply E — Actions in footer | [5XAY-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5XAY-0) | Variation not picked |
| New email B — Floating window (Gmail) | [5Y0W-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5Y0W-0) | Variation not picked |
| New email C — Document | [5XQM-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5XQM-0) | Variation not picked |
| New email D — Centered modal (Linear) | [5Y93-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5Y93-0) | Variation not picked |
| New email E — Recipient suggestions | [5XVR-0](https://app.paper.design/file/01M3ERGETE3X0NWW7MQ2BKS5Y1/p-9-0/5XVR-0) | Variation not picked, but its dropdown is the reference for To-field suggestions in New email A |
| Agentic 01–05, 01a, 01c, 04a-i, 04b | page | Assistant, Approvals and Automations have no backend |

## Decisions

Charlie confirmed these.

- **D-1. Remove "Updates 9" from People in Paper.** Updates is a pill in View 2.
- **D-2. Park View 6.** There's no `person` view in `MailSearch`. Clicking a person opens their newest thread, and clicking the avatar opens the contact card.
- **D-3. Done on the last thread in a view shows View 10's all-done state.**
- **D-4. Add the missing footer shortcuts** to `keymap.ts`, with tests: `s` for Schedule (Readers 5 and 6), `mod+backspace` for Discard (Readers 3 and 6), and `tab` to go to the next gap inside a draft that has gaps (Reader 3).
- **D-5. The P-7 artboards are part of v1.** Design them in Paper first, then add them to the in-scope table and the harness (in the follow-up PR, D-12).
- **D-6. Done removes the sender from People.** People are the senders of Needs reply threads, so once Maya's only Needs reply thread is Done, she leaves People. Undo brings her back.
- **D-7. Footers for Readers 1 and 4** reuse the D-4 keys, so a key means the same thing on every screen:
  - Reader 1, automated: E Done, F Forward | K J Previous / next, Esc Back.
  - Reader 4, from Scheduled: ⌘↵ Send now, S Reschedule, ⌘⌫ Cancel send | K J Previous / next, Esc Back. These call the existing `send-now`, `reschedule` and `cancel` outbox endpoints.
- **D-8. Z undoes the most recent action that can still be undone**, whether that's a send, a Done or a Move. Each toast keeps its own Undo button, so an older send can still be undone with a click after a newer Done takes over Z.
- **D-9. Unarchive restores the thread exactly as it was.** It adds `INBOX` back and doesn't touch `UNREAD`, because archive doesn't change read state (`readiesMessages: false`). The thread lands back in whatever classification it had. It also clears `mailThread.archivedAt`.
- **D-10. Undoing a Move restores the sender's previous override.** The client saves the sender's override before the move (`null` for "Let Avazal decide", or the earlier `{ _tag: "Move", tab }`) and puts it back with `putSenderOverride`.
- **D-11. Move sets the sender override (supersedes the labels-only version).** The Move menu (Selected 3) lists Needs reply, Updates and Other (`MOVE_TARGETS`, the same override `tab-chip-menu.tsx` sets), then a divider, then Done (E). Snooze is removed. The "Learns from your moves" note stays. Waiting isn't listed, because it's derived from who sent last.
- **D-12. Gating.** Phase 2 starts as soon as Phases 0, 0b and 1 are done for the 23 in-scope artboards. The calendar (P-6) and the P-7 artboards ship in a follow-up PR after Charlie signs them off. Their slugs go into the harness now as skipped entries, so they can't be forgotten.

- **D-13. Inbox is the All view.** The Inbox nav item opens every classification in day groups (Inbox 1b's list). The pills are All (default), Needs reply, Waiting, Updates, Other, then labels. All needs a backend `all` value on `/v1/mail/threads` (B-2).
- **D-14. One dataset for every artboard.** Paper's list artboards disagreed (View 2, Inbox 1b, Updates, Investors and Drafts each had their own threads). `docs/plans/pixel-perfect-dataset.md` defines one set of threads at `DESIGN_NOW`. Every artboard's rows, pill counts, nav counts and People are derived from it, and Paper is rewritten to match (P-9). The dev fixture (C-2) is the same data.
- **D-15. Selected 2 is reference-only.** It was the old design (calendar pane, "1 of 8"). Opening a thread in a tab is Reader 5. Selected 3 is rebuilt as Reader 5 with the Move menu open.
- **D-16. Pills filter in place.** The tab stays "Inbox" and the list swaps under the same pills row. Views 3, 4 and 5 get View 2's pills row with their pill active, and keep their own list content (View 3's Overdue and Waiting groups). Drafts, Scheduled and Possibly not spam stay folders with their own tab name and no pills.
- **D-17. Remove dead affordances.** Selected 1's snooze (clock) quick action, Reader 1's Unsubscribe link, View 8's "Unless she replies" chip and View 10's "You handled 12 threads today" line go, because none has a backend.

- **D-18. The dark tokens take Paper's values.** Phase 0b showed Paper's whole dark neutral scale differs slightly from `theme.css`. The dark ink and surface tokens are re-mapped to Paper. App code uses only Tailwind theme variables (`text-ink-faint`, `bg-selected`, `bg-chip-ai`), never arbitrary values like `text-[#797979]` or `bg-white/8`. The light theme is unchanged.
- **D-19. Avatars use a saturated palette chosen by address hash.** Six avatar tokens with white initials replace the muted contact tints. The address hash still picks the colour, and Paper's tiles are recoloured to match the hash. The owner uses one tint (`#45352A`) everywhere.
- **D-20. New tokens for chips and reader surfaces, with Paper's values.** `chip-ai`, `chip-ai-ink`, `chip-waiting`, `chip-waiting-ink`, `attention`, `card`, `footer-bar`, `fold` and `rail`. The toast and the Move menu share one floating surface (`#18181B`). One-offs snap: View 9's unread dot goes to `unread`, the caret to `ink-body`, and the calendar icon's stray black fill is removed.
- **D-21. Paper gets the "Possibly not spam" nav item**, shown when rescue is above 0 (active on View 9). The People "+" is removed from Paper (no backend).

## Phase 0. Make Paper match v1 (Paper MCP)

Finish each step with `get_screenshot` of the changed artboards and `finish_working_on_nodes`.

- [x] **P-0. Compare Selected 2 with Reader 5.** Done: Selected 2 is the old design. It's reference-only (D-15).
- [ ] **P-1. Sidebar on every in-scope artboard.**
  - Delete Assistant, Automations, the "Agent" label, Waiting on replies and Approvals.
  - Where Waiting on replies was the active item (View 3, Readers 2, 9, 10, 11), make Inbox active instead.
  - Apply D-1.
  - The nav is then: New email (C), Inbox, Calendar, Drafts, Scheduled, a divider, then People.
- [ ] **P-2. People data must match how the code derives it.** People are the senders of Needs reply threads, newest first, at most 8. The count is that sender's unread threads, and the time is their latest thread's time. Today's Paper values contradict the list: Priya shows 3 but has one thread, Tom shows "Tue" and Sarah "Sun" while both have threads from yesterday. Regenerate the rows from the design fixture (step C-2) and copy them into every artboard.
- [ ] **P-3. Footers.** Remove every "H Snooze" hint from in-scope footers (Readers 1, 2, 9, 10, 11, and anywhere else it appears). Then set every footer to exactly the R-5 table, including the D-7 footers for Readers 1 and 4.
- [ ] **P-3b. Rebuild Selected 3 (D-15, D-11).** Duplicate Reader 5, open the Move menu from the tab chip: Needs reply, Updates, Other, a divider, Done (E), then the "Learns from your moves" note. No Waiting, no Snooze.
- [ ] **P-9. Apply the dataset (D-14).** Rewrite every in-scope list artboard's rows, pill counts, nav counts, People and thread tabs from `pixel-perfect-dataset.md`. Add View 2's pills row to Views 3, 4 and 5 (D-16). Apply D-17.
- [ ] **P-4. Copy and state fixes.**
  - New email A's body placeholder becomes "Write a message" (drop "or ⌘J to draft with AI").
  - Every disabled Send uses the disabled tokens: background `#232326`, text `#71717A`, shortcut `#52525B`. This includes Reader 3, which still shows a faded purple.
- [ ] **P-5. Rebuild Toast 1 on View 2.** It was built on Inbox 1b, which has no pills.
  - Duplicate View 2, delete Maya's row, and focus Daniel's row (`#FFFFFF0A`).
  - Set the Inbox count to 7 and remove Maya from People (D-6), so Daniel is the first People row.
  - Add the toast: absolute and horizontally centred, 20px from the panel bottom, 36px tall, padding `0 4px 0 12px`, gap 10, background and border from the floating-surface tokens decided in Phase 0b (currently `#18181B` and `0.5px #FFFFFF2E`), radius 8.
  - Toast contents: a ✓ icon at 15px in `#9BA1A9`, "Marked done" at 13/500 in `#D4D4D8`, the subject at 13 in `#A1A1AA`, then a quiet "Undo" button with a Z shortcut.
- [ ] **P-6. Redraw the calendar in the Inbox 1b shell**, without the assistant. Charlie signs these off before the follow-up PR builds them (D-12):
  - Calendar 1 — Week, from `5JTH-0` and `5LQK-0`.
  - Calendar 2 — Day.
  - Calendar 3 — Month.
  - Reader 13 — Day pane open, from `5KO9-0`.
- [ ] **P-7. Design the shipped UI that has no artboard yet.** Charlie signs these off, and each one joins the in-scope table in the follow-up PR (D-12):
  - Reader 14 — Invite card (main's `InviteCard`, SC-9).
  - Contact card — the sheet from the People avatar (main's `ContactCard`, SC-14).
  - New email A with Cc and Bcc expanded.
  - New email A with one attachment.
  - New email A with recipient chips.
- [ ] **P-8. Park the out-of-scope artboards.** Move them to a "Parked" row at y=11660, keeping their names and IDs.

## Phase 0b. Reconcile colours (one batch, before Phase 1)

Paper uses raw hex, and the app uses tokens. Decide every mismatch once, here, so nothing gets decided ad hoc during the build.

- [ ] **X-1. Collect the colours.** Run `get_computed_styles` over every node in the in-scope artboards. List each distinct colour, the property it's used for and the nodes that use it.
- [ ] **X-2. Match each colour to a dark token** in `packages/ui/src/styles/theme.css`. The known mismatches so far:

| Paper | Used for | Nearest dark token |
|---|---|---|
| `#131314` | Panel, behind almost everything | `--panel` `#111113` |
| `#18181B` | Toast and menu background | `--raised` `#161618` |
| `#3A3A3D` | Rail between collapsed messages | `--ink-ghost` `#3f3f46` |
| `#797979` | Field labels in New email A | `--ink-faint` `#71717a` |
| `#FFFFFF08` | Fold row background | None. `--border-line` is 7%, not 3% |
| `#FFFFFF0F` | Field row borders in New email A | `--border-line` (7%) or `--hairline` (9%); Paper is 6% |

- [ ] **X-3. Charlie decides each row in one review.** For each colour, either Paper changes to the token, the token changes to the Paper value, or a new token is added. Changing a token changes every screen that uses it, so list those users for each token-change row. The panel row matters most, because it covers almost every pixel of every artboard.
- [ ] **X-4. Apply the decisions.** Update Paper with `update_styles`, and update `theme.css` and `DESIGN.md`. Only then export the references (H-1).

## Phase 1. Reference set and capture harness

- [ ] **H-1. Export the references.** Use Paper `export` on each in-scope artboard as PNG at `2x`, saved to `apps/web/e2e/design/<slug>@2x.png`, where the slug is the artboard name in kebab case (for example `reader-5-needs-reply-draft-ready`). Re-export whenever an artboard changes.
- [ ] **H-2. Export the specs.**
  - For each artboard, write `apps/web/e2e/design/<slug>.json` with one entry per tagged element: `{ key, box: { x, y, width, height }, styles: { color, backgroundColor, fontSize, fontWeight, lineHeight, borderRadius, borderColor, borderWidth, padding } }`.
  - Take boxes from `get_node_info`, relative to the artboard, and styles from `get_computed_styles`.
  - Tag these elements: the sidebar, each nav item, each People row, the tab bar, each tab, the filter pills, the day labels, each list row, the back row, the "n of N" counter, the subject, each collapsed message row, the fold row, the expanded message, the draft card and each of its rows, the Send button, the footer and each footer hint, the toast and the menus.
- [ ] **H-3. Tag the elements in the app** with `data-design="<key>"`, using the same keys as H-2. The attribute is a stable test hook only, never a style hook.
- [ ] **H-4. Add a Playwright project for design parity.**
  - Config: `apps/web/e2e/design.config.ts`, with no `globalSetup` and no auth state, because `/dev/*` needs no backend.
  - Browser: `channel: "chrome"`, viewport 1440×900, `deviceScaleFactor: 2`, `colorScheme: "dark"`, reduced motion, and the same `--disable-gpu` flags as `playwright.config.ts`.
  - Base URL: `http://127.0.0.1:3005` (`bun run --cwd apps/web dev`).
- [ ] **H-5. Write `apps/web/e2e/design-specs/design-parity.spec.ts`.** For each row of the in-scope table:
  - Open the URL, `await document.fonts.ready`, and hide the caret blink.
  - Screenshot the full page to `test-results/design/<slug>.png`.
  - Read `getBoundingClientRect` and `getComputedStyle` for every `data-design` key, and compare them with `<slug>.json`: boxes within 1px, styles exactly equal after converting rgb to hex.
  - Pixel-diff against `<slug>@2x.png` with `pixelmatch` (`includeAA: false`, `threshold: 0.1`), writing `test-results/design/<slug>.diff.png`.
  - Split the diff into pixels inside text boxes and pixels outside them. Text boxes are the bounding boxes of the text nodes, found with a `Range` over each text node. The run fails if more than 0.5% of the pixels outside text boxes differ. The ratio inside text boxes is only reported.
  - Read the P-6 and P-7 slugs from a list of entries marked as skipped, so they show in the report as "not yet designed" (D-12).
  - Add `pixelmatch` and `pngjs` to `apps/web` devDependencies.
- [ ] **H-6. Add a report.** `bun run --cwd apps/web design:parity` runs the project and writes `test-results/design/index.html`. For each artboard it shows the reference, the capture, the diff, the box and style mismatches, and the diff ratio.
- [ ] **H-7. Keep it deterministic.**
  - The design fixture has its own clock: `DESIGN_NOW = new Date(2026, 9, 21, 10, 15)`, Wednesday 21 October 2026, 10:15. Paper's "Today" is the 21st, and Maya's thread is at 9:58. Don't change `FIXTURE_NOW`, which existing tests use.
  - Avatars are initial tiles in Paper's exact colours.
  - Sender logos for Linear, Stripe and Notion come from `get_fill_image` exports saved in `apps/web/public/dev/logos/`, so nothing is fetched over the network.

## Phase 2. Build each screen to match

Work one area at a time. After each area: run `design:parity` for that area's artboards, fix until they pass, then run `bun run check`, `bun run typecheck` and `bun run --cwd apps/web test`, then commit.

### C. Fixtures and scenes

- [ ] **C-1.** In `routes/dev/mail.tsx`, add a `scene` search param. Values: `row-focus`, `move-menu`, `gap-filled`, `reply-typing` and `done-toast`,  It seeds UI state through the real store actions, never through markup only the dev route has.
- [ ] **C-2.** Add `components/dev/design-fixtures.ts`, typed with the real schemas using `satisfies`. Copy every string from the artboards with `get_jsx`. The inbox (View 2) must contain exactly these rows:

| Day | Sender | Subject | Preview | Chip | Time |
|---|---|---|---|---|---|
| Today | Maya Chen | Partner meeting next week? | Tuesday is out for the partners. Wednesday at 2 or Thursday? | Draft ready | 9:58 |
| Today | Daniel Ortiz | Pilot contract redlines | Legal is fine with everything except 7.2, the retention clause. | 1 gap | 9:12 |
| Today | Priya Raman | Intro: Avazal and Lumen Health | Charlie, meet Jordan. Their COO is replacing their CRM. | | 7:58 |
| Yesterday | Sarah Kim | Harbor PM call notes | They need 8 years of tenant history before March. | Draft ready | 4:12 PM |
| Yesterday | Nina Okafor | Renewal pricing for 2027 | Could you send the 2027 pricing for 40 buildings? Finance wants it Friday. | Waiting | 2:30 PM |
| Yesterday | Tom Becker | Lunch on Thursday? | Dishoom at 12:30 works for me if it does for you. | | 11:05 AM |
| Monday 19th October | Ana Ruiz | Board deck feedback | Left comments on slides 4 and 9. The pipeline slide could lead with the pilot conversion. | Investors | 5:40 PM |
| Monday 19th October | Linear | Weekly digest | 12 issues closed, 4 opened in Avazal this week. | Updates | 9:00 AM |
| Monday 19th October | Jordan at Notion | Lumen Health CRM | Great to meet you. Would love to see a demo next week if you have time. | | 8:15 AM |
| Saturday 17th October | Ben Ashworth | Cohort numbers | +1, the retention slide is the one to lead with. | Draft ready | 10:20 AM |
| Friday 16th October | Stripe | Your October invoice | Invoice #4021 for $240.00 is now available. | Updates | 6:02 PM |
| Friday 16th October | Rachel Green | Harbor rollout timeline | Depots 3 and 4 can go live the week of the 9th. | | 1:45 PM |
| Thursday 14th August 2025 | Tom Becker | Intro from the Founders dinner | Great meeting you last night — keen to stay in touch. | | 3:30 PM |

  The fixture also holds:
  - **Thread IDs:** `thr_design_maya`, `thr_design_daniel`, `thr_design_nina`, `thr_design_nina_long`, `thr_design_stripe` and `thr_design_investors`.
  - **Reader 9's thread:** 12 messages. The first is from Nina on Monday 5th October, then 8 folded messages between 6th and 14th October, then Nina and Ola Martins on Thursday 15th October, then your message on Friday 16th October at 2:30 PM with `2027-pricing-by-building.pdf` (212 KB).
  - **Two seeded tabs:** "Board deck feedback" (Ana Ruiz) and "Seed round intro". The second is an archived thread from a D sender, kept out of the list. Fix the tab avatar colours in Paper so they match their senders.
- [ ] **C-3.** Add the states `design`, `design-empty`, `design-loading`, `design-thread-loading` and `design-thread-error` to `FIXTURE_STATES` in `components/dev/dev-states.ts`.

### S. Shell and sidebar

These match P-1 and View 2.

- [ ] **S-1.** In `mail-sidebar.tsx`, remove the Views section (`TAB_ORDER` and the labels list). Tabs and labels move into the pills (L-1).
- [ ] **S-2.** Match the nav order, icons, the 28px item height, the count styles and the user row (including the "Pro" badge) to Paper.
- [ ] **S-3.** People rows: avatar, name (semibold when unread), count, time, and the expanded threads for the open person, with the contact card on the avatar.
- [ ] **S-4.** Tab bar: Inbox tab, thread tabs with 16px avatars, `+`, the chip on the right, `⋯`, and the pane toggle.

### L. List

These match View 2 through View 11 and Selected 1.

- [ ] **L-1.** Add filter pills: All (default, D-13), Needs reply, Waiting, Updates, Other, then labels. Each has a 7×7 rounded-square dot with a 2px radius.
- [ ] **L-2.** Rows: a classification square, then sender, subject, preview, chip and time. Unread is shown only by bold sender and subject.
- [ ] **L-3.** Day labels: "Today", "Yesterday", then "Monday 19th October", adding the year for anything over a year old ("Thursday 14th August 2025").
- [ ] **L-4.** States: the focused row with quick actions (Selected 1), all done (View 10), loading skeleton rows at the real row heights (View 11), Drafts, Scheduled and Possibly not spam (Views 7–9).
- [ ] **L-5.** Move menu (Selected 3), on the floating-surface tokens from Phase 0b, radius 8. It lists classifications then Done (D-11).

### R. Reader

These match Readers 1–6 and 9–11.

- [ ] **R-1.** Back row: "← <view name>" with Esc on the left, and "n of N" with K and J on the right.
- [ ] **R-2.** Subject: Paper uses 22px/28px at weight 600, while the code uses 24px/30px. Match Paper.
- [ ] **R-3.** Collapsed rows: a 16px avatar, a 104px name column, a one-line preview and the date. Rail segments are 1×8px, using the rail colour decided in Phase 0b (Paper currently has `#3A3A3D`). Dates follow the list's rules ("Monday 12th October"; "Friday 16th October, 2:30 PM" on the expanded message).
- [ ] **R-4.** Fold row (Reader 9): shown when a thread has more than 5 messages. Keep the first message and the last 3, and fold the rest into a 28px row. It shows the expand icon, "N more", the participants' avatars and the date range, on the fold-row background decided in Phase 0b (Paper currently has `#FFFFFF08`), inset 6px on both sides.
- [ ] **R-5.** Footer: 40px with a top border, using the shortcut hint style. Each state offers only the actions that work in it:

| State | Left | Right |
|---|---|---|
| Waiting (Reader 2, 9) | E Done, R Reply | K J Previous / next, Esc Back |
| From Drafts with gaps (Reader 3) | Tab Fill gap, ⌘⌫ Discard | K J Previous / next, Esc Back |
| Draft ready (Reader 5) | ⌘↵ Send, S Schedule, E Done | K J Previous / next, Esc Back |
| Gap filled (Reader 6) | ⌘↵ Send, S Schedule, ⌘⌫ Discard | K J Previous / next, Esc Back |
| Loading (Reader 10) | E Done, R Reply | K J Previous / next, Esc Back |
| Couldn't load (Reader 11) | E Done | K J Previous / next, Esc Back |
| Composing (Reply A, New email A) | ⌘↵ Send | Esc Close |
| Automated (Reader 1) | E Done, F Forward | K J Previous / next, Esc Back |
| From Scheduled (Reader 4) | ⌘↵ Send now, S Reschedule, ⌘⌫ Cancel send | K J Previous / next, Esc Back |

- [ ] **R-5b.** Add the D-4 and D-7 bindings to `keymap.ts`, with tests. Each key means one thing everywhere:
  - `mod+enter`: Send, or Send now on a scheduled message.
  - `s`: Schedule a draft, or Reschedule a scheduled message.
  - `mod+backspace`: Discard a draft, or Cancel send on a scheduled message.
  - `tab`: go to the next gap, only inside a draft that has gaps.

  When these take over from text editing:
  - **`s` and `mod+backspace`** fire only when focus isn't in an editable field (`!context.typing`). Inside the draft, ⌘⌫ keeps the Mac's delete-to-line-start, and `s` types an s.
    - While focus is in the draft, the footer hides S and ⌘⌫, because R-5 shows only actions that work. Esc leaves the draft and brings them back.
    - The `gap-filled` scene for Reader 6 leaves focus outside the draft, so its footer matches Paper. If Reader 6 in Paper shows a caret in the draft, remove the caret in Paper.
  - **`tab`** is the one binding that fires while typing. It runs only when focus is in the draft and unfilled gaps remain, and it moves to the next unfilled gap after the cursor, wrapping to the first. When no unfilled gaps remain, Tab isn't handled, so normal focus movement takes over. `shift+tab` is never bound.
  - **`mod+enter`** already fires while typing in a composer. Keep it that way.
  - Tests for each rule: ⌘⌫ inside the draft doesn't discard; ⌘⌫ outside the draft does; Tab with gaps moves to the next gap; Tab after the last gap is filled moves focus normally.

- [ ] **R-6.** Loading (Reader 10): the subject, back row and tab are real, taken from the list row. Only the messages are skeleton bars, using the `SkeletonScope` paint (8% foreground). This changes `ReaderSkeleton`, which today draws the subject as a bar.
- [ ] **R-7.** Couldn't load (Reader 11): the standard card with an info icon, "Couldn't load this thread", then "Gmail didn't respond. Check your connection and try again." It has an outlined **Try again** and a quiet **Open in Gmail**.
- [ ] **R-8.** Restyle the gap in `gap-chip.tsx`. Empty: no background and no padding, brand text (`#8F89FF` in Paper) with a dashed underline at 50% opacity, offset 4px. Filled: plain body text.

### K. Composer

These match Reply A and New email A.

- [ ] **K-1.** Reply A: the draft card holds the body only. Under it: "To Maya Chen" in quiet text, an attach icon button, and the brand Send with ⌘↵ inside.
- [ ] **K-2.** New email A: From, To (with quiet Cc and Bcc on the right) and Subject rows, each 40px with a 0.5px bottom border and 12px labels. The border and label colours are the ones decided in Phase 0b (Paper currently has `#FFFFFF0F` and `#797979`). Then the body placeholder, then the action row: Send (disabled until valid), quiet Send later, then attach and delete icon buttons on the right.
- [ ] **K-3.** Button sizes come from `packages/ui/src/lib/styles/buttons/button-variants.ts`: `brand` and `mail` (h-7, radius 7px, 13px) for Send, `quiet` for text actions, and `mail-icon` (size-7, 15px icon) for icon buttons. If Paper's 6px radius on Send differs from `mail`'s 7px, change Paper to match the code, since the code is the design system.

### T. Undo Done

This matches Toast 1.

- [ ] **B-1. Add the unarchive action (D-9).**
  - Add `"unarchive"` to `ThreadAction` in `packages/schema/src/mail/ai.ts`.
  - In `ACTION_EFFECTS` (`packages/mail/src/domain/thread-actions.ts`), add `unarchive: { field: "inbox", add: ["INBOX"], remove: [], op: "moveToInbox", readiesMessages: false, stampsArchive: false, clearsArchive: true, targets: (messages) => messages.filter(not labelled INBOX) }`.
  - Add `clearsArchive: boolean` to the effect type, set to `false` on every other action.
  - In `packages/mail/src/repositories/messages/thread-actions.ts`, when `clearsArchive` is set, run the update next to the existing `stampsArchive` branch, but only for a thread whose stamp is set: `set({ archivedAt: null })` where `id = threadId and archivedAt is not null`, with `.returning({ id: mailThread.id })`.
  - Don't follow the `stampsArchive` pattern on line 97, which always counts as a change. A clear counts as a change only when that update returned a row: `changed = targets.length > 0 || effect.stampsArchive || cleared.length > 0`. A thread that's already in the inbox, with no stamp, then writes nothing and emits no `thread.changed`.
  - Tests: unarchive re-adds `INBOX`, leaves `UNREAD` as it was, clears `archivedAt`, and on a thread that's already in the inbox with no archive stamp, writes nothing and emits no `thread.changed`.
- [ ] **B-2. Add the All view (D-13).**
  - Add `InboxTab = Schema.Literal("all", ...Tab literals)` in `packages/schema/src/mail/ai.ts`, and use it for the `tab` URL param of `/v1/mail/threads` with default `"all"`.
  - In `inView` (`packages/ai/src/domain/thread-rows.ts`), `"all"` matches every row. Tests next to the existing `inboxRows` tests.
  - Web: `MailSearch.tab` takes `InboxTab`, `DEFAULT_TAB` becomes `"all"`, and the pills (L-1) render All first. The count is the sum of the tab counts.
- [ ] **T-1. Done and Move toasts in the existing toast stack.**
  - Add Done and Move toasts to the same stack as the send toast (`send-toast-view.ts`, `track-sends.ts`), not as a separate component. Position: absolute and centred in the panel, 20px from the bottom.
  - Done toast: "Marked done" with the subject. Undo calls `unarchive` (B-1).
  - Move toast: "Moved to <classification>" with the subject. Undo restores the sender's previous override (D-10).
  - Z undoes the most recent toast that can still be undone (D-8). Each toast's own Undo button keeps working until it expires. Rename the `z` binding's label from "Undo send" to "Undo".
  - Tests: a Done after a send means Z undoes the Done and the send toast keeps its Undo button; Z with nothing undoable does nothing; an undone Move restores `null`.
  - D-3: when Done empties the current view, show View 10's all-done state.

### Cal. Calendar

This goes in the follow-up PR (D-12), after Charlie signs off P-6 and P-7. Match the new Calendar 1–4, Reader 13 and P-7 artboards, take them off the harness's skipped list, and run them through the same checks.

## Phase 3. Verify end to end in Charlie's Chrome (Claude in Chrome)

The harness proves the static frames. This pass proves the real interactions in a real Chrome.

1. **Load the tools in one call:**
   - `select:mcp__claude-in-chrome__tabs_context_mcp,mcp__claude-in-chrome__tabs_create_mcp,mcp__claude-in-chrome__navigate,mcp__claude-in-chrome__computer,mcp__claude-in-chrome__read_page,mcp__claude-in-chrome__javascript_tool,mcp__claude-in-chrome__read_console_messages,mcp__claude-in-chrome__gif_creator,mcp__claude-in-chrome__tabs_close_mcp`
   - Call `tabs_context_mcp` first, then work in a new tab.
2. **Viewport:** check `window.innerWidth === 1440 && window.innerHeight === 900` with `javascript_tool`. If it doesn't match, ask Charlie to resize the window rather than guessing.
3. **For each in-scope artboard:**
   - Open its dev URL, and screenshot it with `computer`.
   - Get Paper's `get_screenshot` of the same artboard and compare the two side by side.
   - Run a `javascript_tool` script that reads the `data-design` boxes and styles and compares them with `<slug>.json`.
   - Record pass or fail and every mismatch.
4. **Interaction flows**, each recorded as a GIF with `gif_creator`, checking every frame that lands on an artboard:
   - The inbox, then J and K through rows (Selected 1).
   - Enter to open a thread (Selected 2 and Reader 5), then Esc back to the same focused row.
   - Move menu (Selected 3), choose a label, then the toast. Press Z, and the label goes back to its previous value.
   - E on Maya's thread, the toast (Toast 1), and Maya leaves People. Press Z, and the row and Maya both return, still read.
   - Send a reply, then press E on another thread. Z undoes the Done, and the send toast's Undo button still works.
   - Mark the last thread in Waiting as done, and the all-done state shows (View 10).
   - On Reader 4, check that ⌘↵, S and ⌘⌫ call send-now, reschedule and cancel.
   - R to open the composer, type, and match Reply A. Then Esc.
   - C to open a new email, match New email A, type "ma" in To, and check the suggestions.
   - The draft with a gap: Tab to the gap, type, and match Reader 6.
   - Expand the fold row on Reader 9.
   - Click a People avatar to open the contact card.
   - Pills (View 2 to View 5).
   - `?state=design-thread-loading` then `?state=design-thread-error` (Readers 10 and 11), checking that nothing shifts (`no-layout-shift`).
5. **Console:** `read_console_messages` with pattern `error|warn` must be empty for every flow.
6. **Real data, structure only.** Run the dev stack (`bun run dev`), sign in, and open `/mail` with Charlie's account. Check the same structure (nav, pills, rows, reader, footer, composer) with real threads. No pixel diff here, because the data differs.
7. **Close the tabs** created in this pass.

## Phase 4. Sign-off

- [ ] `design:parity` passes for every in-scope artboard, and its report is attached to the PR. The P-6 and P-7 slugs show as skipped.
- [ ] The Phase 0b colour decisions are applied in Paper, `theme.css` and `DESIGN.md`.
- [ ] The Claude in Chrome pass has a result for every artboard, every flow has a GIF, and the console is clean.
- [ ] `DESIGN.md` is updated for: the shell, People, pills, list rows, the reader back row and footer, the fold row, the composer, the gap, the toast, and the loading and error cards.
- [ ] `bun run check`, `bun run typecheck`, `bun run --cwd apps/web test`, and the existing e2e visual and layout-shift specs all pass.
- [ ] Commit plainly, push `layout/agentic-shell`, and open the PR with the report, the GIFs and a list of anything still unverified.

## Risks

- **Font rendering.** Paper and Chrome anti-alias Geist differently, so pixels inside text boxes are advisory. If an artboard fails only outside text, it's a real layout or colour bug.
- **Paper gets edited mid-build.** Re-export H-1 and H-2 after any Paper change. The harness compares against whatever is committed in `apps/web/e2e/design/`.
- **New colours after Phase 0b.** If a colour shows up later that Phase 0b didn't decide, add it to the X-2 table and ask Charlie before using it.
- **Removing the Views section changes navigation.** Existing e2e specs that click sidebar tabs (`06-keyboard`, `15-gmail-inbox` and others) need updating in the same commit as S-1.
