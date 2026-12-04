# Avazal wrap: build plan

> Superseded as the product roadmap. Keep this for the original Workspace design and rollout; it does not define Ledger scope. See the [Ledger plan](../ledger/plan.md) for current product scope.

How we get from today's app to the 67 boards on the Paper page "Avazal wrap" (Charlie 2): Slack, Email and Calendar in one shell, with Slack at the parity the public API allows. Feature-level coverage lives in `slack-parity.md`; the Slack sync engine, schema and v1 build order live in `slack-v1.md`, `slack-surface.md` and `slack-validation.md`. This doc orders the work and settles the live layer (presence, typing, read state).

## 1. The live layer

Slack only sends presence (`presence_change`), typing (`user_typing`) and read-state (`channel_marked`, `im_marked`) events over the RTM API, and "new Slack apps may not use any Real Time Messaging API method". Socket Mode and the Events API don't carry them. So there is no supported way to get them from Slack for people who aren't using Avazal.

### Options

| Option | Presence | Typing | Read state | Verdict |
|---|---|---|---|---|
| A. Official APIs only | Polled `users.getPresence` (T3, one user per call), `user_status_changed`, `dnd_updated_user`, `user_huddle_changed` | None | Poll `conversations.info` `last_read`; write with `conversations.mark` | Compliant, never live for Slack-only people |
| B. A plus our own realtime hub | Live for anyone with Avazal open; polled for everyone else | Live between Avazal users | Live between Avazal clients; polled from Slack | **Recommended.** Compliant, live for the team that adopts Avazal |
| C. Partner agreement | Same as A/B; may raise rate limits and allow distribution | No public event exists to grant | Same as A/B | Needed anyway for distribution (see section 2). Ask whether presence/typing access exists for partners |
| D. Slack's private web-client protocol (browser session token `xoxc` + cookie, the client websocket) | Live | Live | Live, plus drafts and Later | Full parity, but breaks the API Terms and Slack's ToS, risks bans of customer accounts, can't pass partner review, and enterprise security teams will block it. Only as a throwaway personal prototype, never shipped |

### Chosen design (2026-10-24): B plus opt-in live sync

Designs: Paper "Charlie 2" page "Slack sync" (Y0 overview and Live vs Limited matrix, Y1 connect flow, Y2 sign-in window, Y3 states, Y4 Settings, Y5 admin policy).

- **Layer 1, official app (required):** everything in B below.
- **Layer 2, live sync (optional, per person, desktop only):** the person signs in to Slack once in a window inside the desktop app. The session stays on that computer; the desktop app holds Slack's own client connection, which gives live presence, typing both ways, channel and thread read state both ways, drafts, Later, and shows the person as active in Slack. Avazal's servers only receive derived state over `/v1/realtime`.
- **Guardrails:** opt-in with "Skip for now", session never sent to our servers, workspace admin switch ("Allow live sync"), silent fallback to Limited with one-click "Sign in again", and a daily compatibility suite against the sandbox workspace.
- **Accepted risk:** this layer uses Slack's undocumented client interface, which the API Terms forbid. Keep it separate from the official app that Slack reviews; expect it to be blocked in some company workspaces (Enterprise Grid, Okta session rules).

### Layer 1 detail (B)

- **Avazal presence hub.** The web app already holds a live connection (`/v1/mail/events`). Add `/v1/realtime`: clients POST presence heartbeats, typing and read cursors; the server fans them out on the existing SSE stream, scoped per Slack workspace and conversation membership. SSE plus POST works through the desktop proxy and CSP unchanged.
- **Presence merge.** Per person: `avazal_active` (heartbeat in the last 60s) wins; else the last polled Slack presence; else unknown. Show "Active", "Away", "In a huddle" (`user_huddle_changed`), DND badge and status.
- **Poll budget.** `users.getPresence` only for people on screen (open DM header, profile pane, member list rows in view, top DM rows), at most once a minute per person, shared across all Avazal users of the workspace, inside a per-workspace T3 budget in `packages/slack`.
- **Typing.** Composer emits `typing` over `/v1/realtime`; other Avazal clients in that conversation show "Maya is typing…". Never shown for Slack-only people (we can't know).
- **Read state.** Avazal clients share read cursors live; every read also calls `conversations.mark` so Slack (phone) clears. Reads made in Slack come back by polling `last_read` for conversations that look unread (on sidebar focus and every reconcile). Threads: seed from the parent's `last_read`/`unread_count`; thread reads can't be written to Slack (documented gap).
- **Our own presence in Slack.** Avazal can't make you "active" in Slack (`users.setActive` is non-functional). We keep presence on `auto`, and show a one-line note in Preferences. If the team mostly uses Avazal, Slack-only teammates see them as away; the Avazal presence hub is the source of truth inside Avazal.
- **What this buys.** For a team that adopts Avazal together (our target: small teams), presence, typing and read state are fully live. For mixed teams, Slack-only people show polled presence and no typing.

## 1b. Fit with the desktop app (`desktop.md`, branch `desktop`)

The desktop app is being built in parallel in the main checkout on branch `desktop` (one PR at the end). The Slack work must not collide with it.

- **Branches.** Slack work happens in its own worktree off `main`, never in the main checkout. Move the untracked Slack files (`infra/slack/*`, `docs/plans/slack-*.md`, this doc) into that worktree before starting. Rebase onto `main` after the desktop PR merges.
- **Hands off until desktop merges:** `packages/auth/src/auth.ts`, `apps/web/src/lib/auth/auth-client.ts`, `get-session.ts`, `mail/keymap.ts`, `use-mail-keymap.ts`, `mail-sidebar.tsx`, `app-tab-bar.tsx`, `settings-top-bar.tsx`, `globals.css`, `vite.config.ts`, `turbo.json`, root `package.json`, `bun.lock`. Base dependencies on the desktop branch's versions (better-auth 1.6.33, electron 45).
- **One auth system.** Connecting Slack (the official app) is a better-auth OAuth provider. On desktop it uses the existing link-ticket flow (`desktop.invoke("link")`), so OAuth runs in the system browser, never in the app window.
- **Network path.** Every Slack endpoint lives under `/v1` (or `/api`) so the `app://avazal` proxy forwards it. The desktop CSP allows `connect-src 'self'` only, so the renderer never talks to Slack directly.
- **Live updates.** Downstream uses SSE (`/v1/slack/events`), like `/v1/mail/events`, which already streams through the desktop proxy. Upstream presence, typing and read cursors are small POSTs under `/v1/realtime`. No WebSocket from the renderer.
- **Desktop-only features** (dock badge for Slack unreads, notifications, live sync) go through `@avazal/schema/desktop` and the `desktop` bridge, added to the contract after the desktop PR lands, never as ad-hoc channels.
- **Keyboard.** Slack commands join `KEYMAP` with unique ids after the merge. ⌘T, ⌘1–9 and ⌘[ / ⌘] are reserved for desktop tabs and history.
- **Live sync on desktop** needs its own amendment to `desktop.md`, agreed with the desktop workstream before any code. Scheduled after the desktop PR and after Slack phases 1–4.

## 2. Distribution and terms (do first, in parallel)

- **Marketplace likely closed** to "third-party Slack clients" and apps that "replicate Slack client functionality". Commercial distribution needs the Marketplace or a Slack/Salesforce partner agreement.
- **Action:** open the partner conversation now. Pitch: an agent workspace over Slack, Gmail and Calendar, not a Slack client. Ask about: distribution, history rate limits (unlisted = 1 req/min, 15 messages), storage of a message cache, enhanced-review scopes, and whether partners can get presence/typing.
- **Until then:** internal/unlisted installs only (our own and design-partner workspaces), recent-first backfill, retention setting per workspace, delete on every deletion event.

## 3. Phases

Each phase lists the Paper boards it delivers. Slack phases extend `slack-v1.md` (SLACK-0..8 stays as written).

### Phase 0. Decide and verify (parallel with Phase 1)
- Create the Slack worktree off `main` and move the untracked Slack files into it (section 1b).
- Partner outreach (section 2).
- Sandbox validation: put `SLACK_BOT_TOKEN` and `SLACK_APP_TOKEN` in Infisical `/slack`, run `infra/slack/sandbox-bot.ts` `catalogue`, `seed`, `dump`, settle the 10 "To verify in sandbox" items in `slack-parity.md`, and save fixtures.
- Lock decisions listed in section 5.

### Phase 1. Shell and foundations
- Rail shell: Slack / Calendar / Email spaces, per-product sidebars, shared tab bar (boards: every board's chrome; E1, K1, S1).
- Move Calendar out of the mail sidebar into its own rail space.
- `packages/slack` (client, schemas from `slack-message-schema.md`, per-workspace rate budgets), `packages/slack-fake`, `packages/slack-sync`, DB schema, OAuth per member as a better-auth provider (PKCE, optional scopes; desktop via the link-ticket flow), connect / first sync / disconnected (P12) = SLACK-0..3.
- `/v1/realtime` socket skeleton (section 1).

### Phase 2. Slack read loop (the daily view)
- Sidebar with unread/mention counts, muted state, external marker, Huddles row.
- Channel, DM, group DM, self-DM streams; message renderer: rich text, files (proxied), unfurls, system messages, Block Kit with unknown-block fallback, edited/deleted (S1, V1–V3, D8).
- Thread pane with following and restricted states (S2).
- Activity (All, DMs, Mentions, Threads) and Threads view, derived from events (S3, V4, V11).
- = SLACK-4, SLACK-6, SLACK-7.

### Phase 3. Slack write loop
- Composer treatment A: rich text to blocks (bold, italic, strike, underline if accepted, code + language, lists, quote, links), mentions with @here/@channel rules, channel and emoji autocomplete, uploads, snippets, clips, schedule send (D5).
- Message actions: react, reply, forward (permalink), copy link, pin, edit, delete, mark unread, the Avazal-only ones (save for later, remind) and link-outs (D4).
- Our app's interactive messages act in place; third-party buttons open Slack (S1, S2, D10).
- = SLACK-5 plus the v1 "out" list.

### Phase 4. Live layer
- Presence hub, presence merge and poll scheduler, typing, shared read cursors, `last_read` reconcile, status/DND/huddle badges (V1, V2, P7, D7).

### Phase 5. Channels and people
- Channel details About / Members / Settings (P1–P3), create, browse, join, leave, archive, rename, topic, invite, remove, bookmarks and folders (D1–D3).
- Directories: People, Channels, User groups (P4–P6).
- Profiles and status, pause notifications, edit profile (P7, P8, D6).
- New message / group DM (D7), Slack Connect and external (D9).
- Search: local index first, `search.messages` (legacy, T2) as fallback, filter bar (S5, P11).

### Phase 6. Slack secondary surfaces
- Drafts & sent (ours plus API-scheduled) (V5), Files (V6), Huddles live/past with join link-out (V7), canvas tab read-only render via `canvases.getContent` (V8), list tab via the Lists API (V9), Later (ours) (V10).
- Preferences: Avazal-only notifications, appearance, sidebar sections, mark-as-read; Slack-only rows link out (P9, P10).
- Desktop notifications with "DND in Slack while Avazal is open" option.

### Phase 7. Email deltas
- Shell move done in Phase 1. Remaining from `composer.md` (shared composer, keys, rich text), `send-limits.md` (preflight, chip warnings, limits card), `mail-send.md` open items (E1–E14 are mostly built; boards are the restyle target).

### Phase 8. Calendar parity
- Event detail popover, RSVP Yes/No/Maybe with note, propose new time (K4, K9).
- Create: drag-select + quick create, full editor with guests free/busy, Meet link, recurrence and edit-scope dialog, delete (K5, K5b, K9). Needs Google Calendar write scope and `events.insert/patch/delete`.
- Loading/error/empty states (K11); month multi-day bars (K3 fix).

### Phase 9. Hardening
- `slack:parity` oracle and the 32 Chrome scenarios from `slack-validation.md`, expanded with the new boards.
- Rate-limit and events-volume handling (`app_rate_limited` reconcile, 24h delayed events), free-plan 90-day cut-off, retention and deletion, Enterprise Grid later.

## 4. Order and parallel tracks

1. Track A (now): Phase 0 partner outreach + sandbox validation.
2. Track B: Phase 1 → 2 → 3 → 4 (Slack daily loop, live).
3. Track C (after Phase 1): Phase 8 calendar, independent of Slack.
4. Then Phase 5 → 6 → 7 → 9.

## 5. Decisions needed

1. Live layer: approve option B (official APIs + our realtime hub). Option D is not recommended.
2. Partner outreach: who contacts Slack, and the pitch framing.
3. Storage: keep the full Postgres mirror for v1 (as decided 2026-10-23) or move to a short retention window now.
4. Thread read state gap: accept that Slack mobile keeps threads unread after reading in Avazal.
5. Calendar write scope: request it at connect, or only when someone first creates an event.
6. Paper: Charlie 2 holds ~38k nodes; further design pages go in a new file.
