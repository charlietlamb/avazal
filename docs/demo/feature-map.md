# Avazal demo feature map

Survey of every key surface against the hermetic sandbox stack, for building a repeatable demo environment. Read-only: nothing in the product was changed.

## How this was produced

- Stack: `E2E_RUN=demo E2E_KEEP_DB=1 E2E_SERVER_PORT=3073 E2E_WEB_PORT=3075 E2E_GMAIL_PORT=3081 E2E_GMAIL_CONTROL_PORT=3082 E2E_SLACK_PORT=3083 E2E_SLACK_CONTROL_PORT=3084 E2E_GITHUB_PORT=3085 E2E_SERVICES=private bash apps/web/e2e/stack.sh …` (DEV_SANDBOX on, Gmail/Calendar/Jev fake, Slack fake, GitHub fake, private Postgres + moto, offline guard on).
- Sign-in: landing page → **Use test org** (`charlie@avazal.test`, org `avazal-test`, chat workspace "Autumn").
- Walk: headless Chromium (Playwright 1.64) at 1600×1000, light, plus dark for five hero screens. Screenshots were shared in the survey thread and are not stored in the repo.
- Live moments were triggered through the fakes' control servers and confirmed on screen.
- `scripts/cloud/setup.sh` does not exist in this checkout (only `secrets.ts` and `session.sh`); the sandbox already had Bun, Postgres 16, uv and the AWS CLI, so the stack booted without it. Playwright Chromium was installed with `bunx playwright install chromium`.

## Two data paths, and why it matters

| Path | How you get it | What it has | What it lacks |
| - | - | - | - |
| **Sandbox test org** | "Use test org" (`apps/server/src/routes/dev/sign-in.ts` → `ensureTestOrg`, `apps/server/src/dev/seed/test-org.ts`) | 46 rich mail threads with preset triage and drafts, rich "Autumn" Slack-style workspace, GitHub fake installation | No inbound mail, no live classification or drafting, no calendar, no live chat messages |
| **Fake-Gmail account** | Sign up + `POST /api/auth/oauth2/link {providerId:"gmail", scopes: mail+calendar}` against the Gmail fake (as in `15-gmail-inbox.spec.ts`, `17-calendar.spec.ts`) | Real sync pipeline, live classification (Jev fake), calendar sync | Different user and org, empty until you deliver mail; no chat seed; drafting needs a real Anthropic key |

`refuseRealConnections` (`apps/server/src/dev/seed/sandbox-connections.ts`) blocks reseeding the test org once any non-sandbox mailbox or chat workspace is attached, so today the two paths cannot be combined in one org.

## Feature map

Legend: **Works** = renders with seeded data and no real credentials. **Empty** = renders but no data. **Live** = a real-time moment was triggered and seen.

### Mail

| Feature | What it does | Route / components | Server / packages | Seeded by | Sandbox status | Demo gaps | Live moments |
| - | - | - | - | - | - | - | - |
| Inbox + tabs | Split inbox: All / Needs reply / Updates / Other with counts, People rail, "Draft ready" / "Out of date" badges | `/` (`routes/_authed/index.tsx`, `inbox.tsx`, `apps/web/src/mail`) | `packages/mail`, `packages/ai` inbox + classification | `apps/server/src/dev/seed/cases/{needs-reply,updates,elsewhere,rendering-*}.ts` via `write-thread.ts`; scenarios `empty/three/categories/edge/bulk/mixed` (`scenarios.ts`) | **Works** (46 threads: 10 / 24 / 12) | There is **no "Waiting" tab** in the product (brief assumed one). Seed copy hard-codes October dates (Stripe payout "Tue, Oct 21", Linear "Cycle 42 · Oct 13–19") while timestamps are relative to seeding, so it reads stale in November. Rendering-corpus mails (RTL Hebrew, Russian, French, "Personal Slashy Vid", "evil.avazal.test" images) are QA fixtures, not demo content. Some newsletter images 404 (`/v1/mail/image/…`). | Fake-Gmail path only: `POST $GMAIL_CONTROL/deliver` (see Live moments) |
| Thread view | Collapsed history, quoted text, participants, inline reply with draft, J/K, E (done), S (schedule) | `/?thread=…` | `packages/mail`, `packages/gmail` | Same cases | **Works** | Contract thread is excellent. Maya Chen thread shows an "Out of date" (Stale) draft, which is a good story but confusing without narration. | – |
| AI classification | Sorts mail into tabs (rules + Jev model) | n/a | `packages/ai/src/services/classification/*`, `jev/jev.ts` | Preset triage rows in sandbox | Sandbox: preset only. Fake-Gmail: **Live** (Jev fake at `$GMAIL_CONTROL/jev/v1/systemone` returns needs_reply when the text contains "?"; List-Unsubscribe → Updates by rule) | Not visible in the test org at all | Deliver a question email → lands in Needs reply (verified) |
| AI drafts | Writes a reply for each Needs-reply thread, in your voice | Inline under thread, `/settings/drafts`, `routes/dev/drafts.tsx` | `packages/ai/src/services/drafts/*`, `DraftModelLive` (real Anthropic SDK, wired in `apps/server/src/layers/ai.ts`) | Seeded draft rows in `needs-reply.ts` (Ready, Ready-with-gaps, Stale, Failed) | Display **Works**. Generation **needs `ANTHROPIC_API_KEY`**; `draft-model-scripted.ts` exists but is only used in tests. New users have `ai_drafts_enabled=false` by default | The "AI writes the reply" moment cannot run offline | None today; needs the scripted draft model wired behind a flag, or a real key |
| Compose / send / undo / send later | New email, recipients, send with undo window, schedule | `/?compose=new`, Drafts and Scheduled folders | `packages/mail` outbox, `MAIL_UNDO_SECONDS` | `cases/compose.ts` (2 compose drafts) + reply drafts → Drafts 5 | **Works** (sandbox `send` records locally) | Scheduled folder is empty ("Nothing scheduled") | Send a reply on camera, show Undo toast; schedule one and show it in Scheduled |
| Command menu / search | ⌘K across Slack, Email, Calendar, Files, Agents | `apps/web/src/command-menu`, `src/search` | search routes | Mail + chat seeds | **Works** (typing "north" finds `ext-northwind`, two mails) | Chat message search is stubbed in sandbox (`searchMessages` returns `[]`) | – |
| Keyboard | Single-key shortcuts, rebinding, `?` help | `/settings/keyboard`, `src/keyboard` | – | – | **Works** | `?` navigates to the settings page rather than showing an overlay | – |
| Notifications | Unread / Mentions / DMs / Threads activity feed | `/chat` "Notifications" sidebar | chat activity | Chat seed read state | **Works** | Walking the app marks things read: counts drop (Unread 4 → 1 in one walk); needs a reset before each take | – |

### Chat (Slack mirror)

| Feature | What it does | Route / components | Server / packages | Seeded by | Sandbox status | Demo gaps | Live moments |
| - | - | - | - | - | - | - | - |
| Channels, DMs, group DM, Slack Connect | Full Slack-style workspace: 10 channels (incl. private `#leadership`, Connect `#ext-northwind/stripe/vercel/linear`), 6 DMs, a group DM | `/chat` (`components/chat/shell/chat-page.tsx`, `src/chat`) | `apps/server/src/routes/chat/*`, `packages/chat`, `chat-sync`, `slack`; sandbox provider `apps/server/src/dev/chat-sandbox-*.ts` | `db:seed:chat canonical` (`apps/server/src/dev/seed/chat/seed-chat.ts`, `packages/fixtures/src/chat-boards.ts`); modes `empty/media/load/scroll/bulk` | **Works**, looks great | DMs hold only 1–2 messages; "DMs" tab says "No unread DMs" | Sandbox: none (send is a local echo, no inbound path). Slack fake: `POST $SLACK_CONTROL/post` but needs OAuth connect into a different org |
| Threads | Reply threads, Threads view, "Also send to channel" | `?thread=…`, `components/chat/threads` | – | `withReplies` in `#design`, `#eng`, `#billing-approvals` | **Works** | – | – |
| Rich messages | Code blocks, unfurls (Notion card), image upload, PDF file, reactions, @mentions, huddle notices | `components/chat/message`, `media`, `huddles` | – | `chat-board-blocks.ts`, `chat-board-media.ts` | **Works** | Reactions, pins and deletes are no-ops in sandbox; every image resolves to the one fixture image | – |
| App cards / approvals | Autumn Billing interactive cards: refund, plan change, usage limit, support-agent draft, deploy approval | `#billing-approvals` | `resolveAppAction` in `chat-sandbox-provider.ts` | `chat-board-blocks.ts` | **Works**, buttons act | – | Click **Approve deploy** / **Send reply** live (sandbox resolves the action) |
| Canvases | Rich doc tabs with checklists and tables | `?panel=canvas:F0PILOTPLAN` | `chat-sandbox-surfaces.ts` (in-memory) | `pilotPlan` in `chat-board-surfaces.ts` | **Works** | New canvases are blank; edits are lost on server restart | Tick a checklist item on camera |
| Lists / todo | Slack Lists as a todo sheet: Open/Completed/All, status, assignee, due, priority, message link, item details pane | `?panel=list:F0LAUNCHLIST`, `components/tasks/`; dev board `/dev/todo-sheet` | `chat-sandbox-surfaces.ts`, `routes/linear-tasks.ts`, `work-*` routes | `launchTracker` (6 items) | **Works** | Due dates hard-coded in October (all overdue in November). Item details show "Message in a private conversation · You're not a member" for a seeded link, which looks broken | GitHub merge completes the item (verified, below) |
| Bookmarks / tab links | Channel tab bar links and folders | `#design` tabs ("Pilot brief", "Northwind docs") | `DESIGN_BOOKMARKS` | `#design` only | **Works** | Only `#design` has any | – |
| Files | Channel Files tab, file viewer | `components/chat/files` | `/v1/chat/workspaces/:id/files/:id` | One PDF in `#design`, media in `media` mode | **Works** | Non-image files cannot be fetched back in sandbox | – |
| Scheduled sends | Schedule a chat message | Composer send menu | `chat-sandbox-pending.ts` (in memory) | None | **Works**, not seeded | Nothing scheduled; lost on restart | Schedule one live |
| Huddles | Live huddle chip, history | Channel header | seed only | `designHuddle` etc. | Seeded display only | Not interactive | – |
| Profiles / status | Profile pane, status ("Back Monday") | `?profile=U0MAYA` | – | Board members | **Works** | – | – |
| Settings → Slack / Slack import | Full-sync on desktop, per-channel history import | `/settings/slack`, `/settings/slack-import` | `packages/slack` | Lists 17 sandbox channels | Renders | Import shows every channel "Waiting to import" forever in sandbox; Slack settings mostly point at the desktop app | – |

### Calendar and scheduling

| Feature | What it does | Route | Server / packages | Seeded by | Sandbox status | Demo gaps | Live moments |
| - | - | - | - | - | - | - | - |
| Calendar | Day / Week / Month grid beside mail | `/calendar` | `routes/calendar.ts`, `packages/calendar`, `packages/google-sync` | **Nothing** for the test org | Test org: **Empty** ("Connect Google Calendar"). Fake-Gmail user: **Live** after `POST /calendar/event` + sync | Calendar ID must be the fake owner (`olive@northwind.example`), not `primary`, or events never show. Events only appear after a stale sweep because Gmail push and local schedules are off in the stack | Add an event → it appears on the grid (verified, after a `SweepStale` nudge) |
| Scheduling | Working hours, suggested times in drafts | `/settings/scheduling` | `routes/scheduling.ts`, `packages/scheduling` | None | Renders hours form; Google Calendar "Connect" | Needs a calendar-connected mailbox | – |

### Agents and work

| Feature | What it does | Route | Server / packages | Seeded by | Sandbox status | Demo gaps | Live moments |
| - | - | - | - | - | - | - | - |
| Agents page | Coding-agent runs: New run (captain, repo), streamed transcript, Steer/Stop, Needs-you questions, run details | `/agents` (`components/agents/*`) | `routes/agents/runs.ts`, `packages/agents`; scripted harness `packages/agents/src/harness/fake/fake.ts` (enabled by `AGENTS_SCRIPTED_HARNESS=true`) | Nothing | **Empty** until a key is connected ("Connect a coding agent"). After connecting `fake_e2e_key_1234`: **Live** | Every run is the same one-liner ("Looked into … Everything checks out.") on `acme/demo`; no PR ever appears; no history of past runs | Start a run → it completes; a prompt with "?" stops at **Needs you: "Should I open a pull request?"** with toast (verified) |
| Settings → Coding agents | Connect Capy/Cursor/Devin/Claude keys | `/settings/coding-agents` | `routes/agents/credentials.ts` | Nothing | **Works** with the `fake_…` key | Real harnesses need real keys | Connect on camera |
| Settings → Identities | Per-agent name, avatar, permissions; posts as itself | `/settings/agents` | `routes/agents/identities.ts` | Nothing visible ("No identities yet") | **Empty** | React duplicate-key console warning on this page | Create an identity live |
| GitHub work completion | Link a todo to a branch/PR; auto-complete on merge | Todo item details pane | `routes/github-*.ts`, `work-*.ts`, `webhooks/github.ts`; fake `apps/server/scripts/e2e/stack-github-fake.ts` | `stack.sh` inserts `github_installation` 42 + `automatic_work_completion` **only when `E2E_GITHUB_PORT` is set** | **Live** (verified) | One fixed repo/branch/PR (`acme/app`, `dev`, #7); `/control/merge` returns 409 after the first merge, so it is one-shot per stack | `POST $GITHUB/control/open` → "When #7 merges into main"; `POST $GITHUB/control/merge` → "Completed after #7 merged" (verified) |
| Linear issues | Linear OAuth, issues as tasks, webhook sync | settings + todo | `packages/linear`, `routes/linear*.ts`, `webhooks/linear.ts` | None | **Not reachable**: `packages/fakes/src/linear` exists but `stack.sh` neither starts it nor sets `LINEAR_*` | Biggest missing integration | Would be `addIssue` on the fake once wired |
| Slack bots / agent mentions | @mention a bot → run card under the message | chat | `apps/server/src/agents/run-slack.ts` | Slack fake `POST /agent` | Slack-fake path only | Needs OAuth-connected fake Slack org | `40-slack-agent-runs.spec.ts` |
| Change requests | ⌘J popover: describe a change, a Claude routine opens a PR | Tab bar (`components/change-requests`) | `routes/change-requests.ts` | – | **Hidden**: needs `CLAUDE_ROUTINE_*` and the `change_requests` billing feature | No fake routine in the stack | – |
| API keys + MCP | Scoped `avz_` keys; `/mcp` server for agents; `avazal` CLI | `/settings/api-keys` | `apps/server/src/public/mcp/*`, `apps/cli` | None | **Works** (shows `http://127.0.0.1:3075/mcp`) | No keys or handles seeded | Create key → `curl /mcp tools/list` → `avazal listen` |
| Ambient, company brain, chat priority/requests/outcomes | Planned | – | – | – | **Not built** per their plans | Skip in demos | – |

### Files, contacts, org settings

| Feature | Route | Sandbox status | Demo gaps |
| - | - | - | - |
| Files (workspace documents) | `/files` (`src/documents`, `packages/documents`) | **Empty** ("Your documents will appear here") | No documents seeded; canvases live only in chat |
| Contacts / People | Inbox People rail; `packages/contacts` | Derived from seeded threads (7 people in rail) | No dedicated contacts surface seeded |
| Profile, Organization, Members, Appearance, Drafts, Mailboxes, API keys | `/settings/*` | **Works** | Members has one user and no invites; org logo is a letter "A" (Context.dev not configured); Mailboxes shows one sandbox box |
| Welcome / onboarding | `/welcome` | Shows "Autumn is connected… Gmail and Calendar Connected" for the test org | Copy claims Gmail and Calendar connected while the calendar is empty |
| Landing | `/` signed out | **Works**, "Use test org" link under the CTA | – |

## Live moments verified in this session

| Moment | Trigger | Result |
| - | - | - |
| New email arrives and is classified | Fake-Gmail user; `POST http://127.0.0.1:3082/deliver {from, subject, text, labelIds:["INBOX","UNREAD"], internalDate}` then a `{"_tag":"SweepStale"}` message on `MAIL_QUEUE_URL` | Appeared in Needs reply within seconds of the sweep. **Without the sweep it did not appear in 90 s**: push is disabled and `MAIL_LOCAL_SCHEDULES=false` |
| Calendar event appears | `POST /calendar/event {calendarId:"olive@northwind.example", summary, start, end}` + sweep | Six events on the week grid |
| Coding agent run | Connect `fake_e2e_key_1234`, New run, Enter | Completed run with transcript and details |
| Agent needs you | Prompt containing "?" | "Should I open a pull request?" Yes/No card + toast |
| PR merge completes a todo | Link `https://github.com/acme/app/tree/dev` on a list item, `POST :3085/control/open`, `POST :3085/control/merge` | "Completed after #7 merged", item moves to Completed |
| Approve an app card | Click Approve deploy / Send reply in `#billing-approvals` | Sandbox resolves via `resolveAppAction` (from code; not clicked this session) |

Not reachable this session: live Slack message (sandbox has no inject path; Slack fake requires OAuth into a separate org), live AI draft (needs Anthropic), Linear (no fake in stack), change requests (no routine fake).

## Top demo gaps, ranked by impact

1. **No live inbound anything in the test org.** The sandbox mailbox can't receive mail, and sandbox chat can't receive messages. The headline "email arrives → classified → drafted" moment and "Slack reply appears" moment are impossible in the one org that has rich data. Fix: dev-only inject endpoints that call `MailStore`/`ChatStore.apply` (as the seeders do), or let the test org own a fake-Gmail mailbox and fake Slack workspace.
2. **AI drafting can't run offline.** `DraftModelLive` always calls Anthropic; the scripted model is test-only. Wire `draft-model-scripted.ts` behind a DEV_SANDBOX/e2e flag with good canned replies, and default drafts on for the demo user.
3. **Rich data and live pipeline live in different orgs.** `refuseRealConnections` and separate owners mean you must pick: pretty or live. One demo org needs both.
4. **Calendar is empty for the test org** and scheduling suggestions can't be shown. Seed calendar events for the sandbox (or the demo mailbox) relative to "now".
5. **Agents page starts empty and every run is identical.** Seed a connected fake key, a history of varied runs (done, in review with a PR, needs-you, failed), and richer scripts per prompt.
6. **Stale, hard-coded dates in seed copy** (October payouts, digests, list due dates, canvas milestones) against "now"-relative timestamps. Everything reads overdue/stale in November.
7. **Linear isn't in the stack** although the fake exists; issues-as-tasks can't be shown.
8. **No reset between takes.** Walking the app marks mail and chat read, the GitHub fake is one-shot (409 after merge), sandbox canvases/lists/scheduled sends are in-memory, and the agents key persists. Needs a single "reset demo" command.
9. **QA fixtures pollute the demo inbox**: rendering-corpus mails (RTL, Cyrillic, "evil" image hosts, "Slashy Vid"), broken newsletter images, plus "Message in a private conversation" on a list item. Split demo content from the rendering corpus.
10. **Thin or empty secondary surfaces**: Files empty, Scheduled empty, DMs 1–2 messages each, one member, no identities, no API keys, Slack import stuck at "Waiting to import", chat search stubbed, reactions/pins no-ops in sandbox.

## Environment notes

- The stack must be launched detached (`setsid nohup … &`). A plain background job in this sandbox was terminated after a minute and `stack.sh`'s trap tore everything down.
- Inline interpreter heredocs and here-strings are blocked by this workspace's policy; scripts were written as files under `/tmp/demo`.
- Every page logs `404 /v1/documents/slack/connect` in the console.
- Live fake-Gmail sync needs an explicit sweep. Grab `MAIL_QUEUE_URL` and `AWS_ENDPOINT_URL_SQS` from the server process env, then:
  `aws --endpoint-url $AWS_ENDPOINT_URL_SQS sqs send-message --queue-url $MAIL_QUEUE_URL --message-body '{"_tag":"SweepStale"}' --message-group-id schedule --message-deduplication-id sweep-$(date +%s)`
