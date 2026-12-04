# Agentic layout plan

> Historical brief for `layout/agentic-shell`, implemented in part by `548aebc`. The endpoints, storage keys, exact dimensions, and unchecked tasks below describe that branch and are not current requirements. In particular, People was later removed and mail navigation changed with the shared pane layout. See [Pixel-perfect v1](pixel-perfect.md) for the next design pass and the [shell and tabs](../design/shell-nav-spec.md), [mail](../design/mail-spec.md), [pane](../design/multi-pane-spec.md#mail-tabs-in-the-main-view), and [calendar grid](../design/calendar-grid-spec.md) specs for current decisions.

The web app moves from three columns (sidebar, thread list, reader) to the layout in Paper, file "Charlie", page "Avazal layout", artboards 04a, 04a-i and 04a-ii. The sidebar leads with People, threads open as tabs along the top, the reader gets a right pane with the calendar for the day being discussed, and the calendar page gets Day, Week and Month views, a now line and a "Find free times" picker. This plan only builds what the backend on `main` already serves. Branch: `layout/agentic-shell`.

## What the backend serves today

| Need | Endpoint | Used by |
|---|---|---|
| Threads, counts, labels | `GET /v1/mail/threads` | Sidebar People, main list |
| Thread detail with draft times | `GET /v1/mail/threads/:id` | Reader, right pane, "In draft" chips |
| Events in a range (62 days max) | `GET /v1/calendar/events` | Calendar views, right pane |
| Calendars and selection | `GET /v1/calendar/calendars`, `PUT .../selection` | Calendar list |
| Free times | `POST /v1/scheduling/suggest` | Find free times picker |
| Preferences (time zone, meeting length) | `GET /v1/scheduling/preferences` | Picker defaults |

Not served, so out of scope: the Assistant (chat, steps, suggestions), holds and invites (SC-8, SC-9), contact detail and stats (SC-14), approvals and automations. The right pane is built with a tab strip so Assistant and Context drop in later without a layout change.

## Decisions

- **No list column.** With no thread open, the main panel shows the thread list for the current view (tabs, labels, folders, scheduled) at full width. Opening a thread replaces it with the reader. The existing `listCollapsed` toggle is removed.
- **People** in the sidebar come from the Needs reply tab (`inboxQuery({ tab: "needs_reply" })`, already prefetched). Threads are grouped by `fromEmail`, ordered by latest message, capped at 8 people. Each person shows an avatar, name, unread count and time of the latest thread. The person whose thread is open expands to list their threads. Clicking a person opens their newest thread.
- **Thread tabs** live in the UI store and persist to `localStorage` under a versioned key (`avazal:tabs:v1`), holding `{ id, subject, from, fromEmail }`. Opening a thread adds a tab, or focuses its existing one. Closing the active tab opens its neighbour, or the list if it was the last. `+` starts a new email. Capped at 8 tabs, dropping the oldest inactive one.
- **Right pane** shows only the Calendar tab. It opens on threads with a day (offered draft time or a mentioned weekday), and can be toggled from the top bar. It holds a day header with arrows, a five-day strip, the day column with offered blocks, and an "In draft" footer listing the draft's times. Hold both is not shown until SC-8.
- **Calendar page** joins the shared shell. The header has the month and week number, Today, arrows and a Day/Week/Month toggle, all kept in the URL (`?view=day|week|month&date=YYYY-MM-DD`). Today's column header is highlighted and a now line is drawn across today. Month shows a 6x7 grid with up to three events per day and a "+N more" note.
- **Find free times** is a popover in the calendar header: a duration select (defaulting to the preference's meeting length), an optional attendee field, and the slots for the visible range from `POST /v1/scheduling/suggest`. Picking a slot copies its label ("Mon 26 · 2:30 – 3:00").
- **Visuals**: the logo mark replaces the "a" tile, and sidebar icons use Phosphor `fill` weight. The sidebar toggle shows a filled panel while the sidebar is open.

## Work

Each step leaves `bun run check`, `bun run typecheck` and `bun test apps/web` green, and is previewed on `/dev/mail` in light and dark.

### L-1. Shared app shell

- [ ] `components/shell/app-shell.tsx` holds `SidebarProvider`, the sidebar and the panel, used by the mail and calendar pages, so the calendar page stops duplicating the frame.
- [ ] `components/shell/app-top-bar.tsx` holds the sidebar toggle, the thread tabs and the right pane toggle.
- [ ] Remove `listCollapsed`, the `toggleList` action, its command and its key.

### L-2. Sidebar

- [ ] `SidebarBrand` uses `Logo` from `@avazal/ui`.
- [ ] Nav order: New email, Inbox, Calendar, Drafts, Scheduled. Icons use `weight="fill"`.
- [ ] Add `mail/sidebar-people.ts`, a pure `groupPeople(threads, limit)` with unit tests for grouping, ordering, unread counts and the cap.
- [ ] Add `components/mail/sidebar-people.tsx` and `sidebar-person.tsx`.
- [ ] Labels stay under People.

### L-3. Main panel

- [ ] `MailFrame` renders `ThreadListPane` full width when nothing is open, and the reader otherwise. List rows keep their virtualisation and fixed heights. The list header keeps its tabs and view headers.
- [ ] Keyboard: Escape from the reader returns to the list. j/k still walk the current view's threads.

### L-4. Thread tabs

- [ ] Add `mail/thread-tabs.ts`, a pure reducer (`open`, `close`, `cap`), with tests.
- [ ] Add `mail/use-thread-tabs.ts`, a `useSyncExternalStore` hook over `localStorage`, with try/catch and a versioned key.
- [ ] Add `components/shell/thread-tabs.tsx` and `thread-tab.tsx`: 28px tabs, a 16px avatar, a truncated subject, a close button on hover and on the active tab, and `+`.

### L-5. Right pane

- [ ] `calendar/thread-day-pane.tsx` becomes `components/reader/reader-side-pane.tsx` with a tab header (Calendar), a close button and a 320px width.
- [ ] Add `calendar/day-strip.tsx`: five weekdays around the day, with the day selected and arrows to move by a day. The day lives in local state, keyed by thread.
- [ ] Add `components/mail/draft-times-footer.tsx`: "In draft" and one chip per offered time, struck through when taken.
- [ ] Add a pane open state to the UI store, toggled from the top bar.

### L-6. Calendar page

- [ ] Search params `view` and `date` replace `week`, with the old `week` redirecting.
- [ ] Add `calendar/calendar-range.ts`, pure range helpers (`rangeFor(view, date)`, `stepRange`, `isoWeekNumber`, `monthGrid`), with tests.
- [ ] Add `calendar/calendar-header.tsx` with the title, Today, arrows and a view toggle.
- [ ] Add `calendar/day-view.tsx`, reusing `TimedColumn` with a wide column.
- [ ] Add `calendar/month-view.tsx` and `month-cell.tsx`.
- [ ] Add `calendar/now-line.tsx`, driven by the `now` from `useMailEvents`, on today's column only.
- [ ] Highlight today's column header with the brand pill.

### L-7. Find free times

- [ ] Add `calendar/scheduling-api.ts` `suggestTimes(request)` and `calendar/suggest-query.ts`.
- [ ] Add `calendar/find-times-popover.tsx` using TanStack Form for duration and attendee. Results render as rows with a Copy action. Empty and error states use `EmptyState`.

### L-8. Clean up and verify

- [ ] Delete dead code (`SidebarLinkItem` duplication, the old calendar header, `listCollapsed` callers) and run `bun run knip`.
- [ ] Update `DESIGN.md` for the shell, People, thread tabs, the right pane and the calendar header.
- [ ] Drive `/dev/mail` and `/calendar` in the browser, light and dark, and save screenshots.

## Risks

- Removing the list column changes muscle memory, and e2e tests that look for the list beside the reader will fail. Update them in the same step as the code.
- People from one tab can disagree with the open tab's counts. The sidebar says "People" and the counts come from the same query, so they agree with each other.
- Month view can ask for up to 42 days, within the 62-day API limit.
