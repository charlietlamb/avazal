# Demo triggers and reset: design

Status: proposal, based on reading the code and on throwaway experiments against the hermetic stack (22 November 2026). Nothing here is built yet.

## Goal

Fire believable events live during a demo, such as an email arriving, Slack activity, an agent finishing, a calendar invite, or a work item update. They should land in an already-open UI with no reload. The demo should also reset to an identical canonical state in a few seconds, as often as needed.

## How changes reach the browser today

Every live surface is driven by Postgres `NOTIFY`. That means a write from any process, including a separate CLI, shows up live, provided it goes through the domain store that emits the notification.

| Surface | Notify | Server stream | Web consumer |
| - | - | - | - |
| Mail, calendar, contacts | `mail_events` (`packages/mail/src/repositories/sync/events.ts:84`); calendar and contacts reuse it with `kind` | `/v1/mail/events` SSE (`apps/server/src/routes/mail/events.ts`, `http/hint-stream.ts`) | `apps/web/src/mail/data/use-mail-events.ts:61-70` (`calendar.changed`, `contacts.changed`) |
| Chat | `chat_events` (`packages/chat/src/repositories/chat-events.ts`, `appendChatEvents`) | chat events SSE (`apps/server/src/routes/chat/events.ts`) | `apps/web/src/chat/realtime/use-chat-events.ts` |
| Typing, agent status, Linear | `notifyRealtime` (`packages/chat/src/services/realtime.ts:131`) | same chat stream | same |
| Agent runs | `AGENT_RUNS_CHANNEL` (`packages/agents/src/repositories/run-store.ts:287`) | `run-feed.ts:55` SSE | `apps/web/src/agents/use-run-transcript.ts:60` for transcripts; the runs list polls every 15s (`agents-queries.ts`) |
| Notices | evaluated on chat hints | `/v1/notices/events` | `apps/web/src/notices/use-notices.ts` |
| GitHub work | none | none | polling, 1.5s while a completion is pending, otherwise 15s (`apps/web/src/tasks/api/use-task-completion.ts:74`) |

## Base: e2e fakes, not DEV_SANDBOX providers

Build the demo on the e2e fakes. Use the sandbox seed only for the bulk canonical history.

- The DEV_SANDBOX chat provider has no inbound path. `verify` and `decode` always fail, and `history`, `replies` and `reactions` return empty (`apps/server/src/dev/chat-sandbox-provider.ts:43-44`, `chat-sandbox-session.ts:96-106`). The sandbox mail provider only records your own sends (`packages/mail/src/services/providers/sandbox-provider.ts`, `record`). An event can only enter a sandbox workspace through a direct `ChatStore.apply` or `MailStore.applyChanges`. Those are live (they notify), but they skip the webhook, sync, classification and notice paths, which are the behaviour worth showing.
- The fakes are full providers. They expose control routes (`apps/server/scripts/e2e/stack-gmail-fake.ts:89-105`, `stack-slack-fake.ts:75-239`, `stack-github-fake.ts:69-74`) and deliver signed webhooks (`packages/fakes/src/slack/http/events.ts`, `postToWebhook`; `packages/fakes/src/gmail/calendar/calendar-channels.ts`). They are already exercised by 40+ specs.
- Constraint: `seedOrgWith` and `seedChatFor` call `refuseRealConnections` (`apps/server/src/dev/seed/sandbox-connections.ts:47`), and fakes count as real (`gmail`, `slack`). Specs disconnect Slack before reseeding (`apps/web/e2e/specs/44-notices.spec.ts:36`). The demo seed must therefore run the sandbox seed first, then link the fakes. This is another reason to reset from a snapshot rather than reseed.
- Hybrid layout for the demo org (`avazal-test`): the sandbox mailbox and chat board give rich history, with the canonical 50 threads and drafts. A linked Gmail fake mailbox and a linked Slack fake workspace carry the live events. Both show in the unified inbox and the chat sidebar (verified below).

Longer term, load the fakes with the same fixtures as the sandbox board (`packages/fixtures` `chatBoard`, `SEED_CASES`). The demo would then use a single workspace and mailbox, all on fakes.

## Proposed architecture

```
bun run demo:up        stack (fixed ports) + fakes + push signer + demo seed + template snapshot
bun run demo:trigger <event> [--flags]   one-shot CLI
bun run demo:reset     restore canonical state (target under 5s)
bun run demo:down
```

- `scripts/demo/stack.sh` wraps `apps/web/e2e/stack.sh` rather than forking it. It exports fixed `E2E_*_PORT`s, `E2E_SLACK_PORT`, `E2E_GITHUB_PORT`, `E2E_KEEP_DB=1` and the Gmail push variables below, then runs `demo:seed` and `demo:control`. It writes `.demo/stack.json` with the URLs, database name and account ids.
- Gmail push needs no product change. Start `apps/server/scripts/perf/push-signer.ts` first and export `GMAIL_PUSH_JWKS_URL=http://127.0.0.1:<signer>/certs`, `GMAIL_PUSH_AUDIENCE` and `GMAIL_PUSH_SERVICE_ACCOUNT`, exactly as `apps/server/scripts/perf/push-lane.sh:11-17` does.
- `apps/server/scripts/demo/seed.ts` runs `seedOrgWith(SEED_CASES)` and `seedChat("canonical")`. It then signs in through `/api/dev/sign-in`, links the Gmail and Slack fakes through `/api/auth/oauth2/link` (the same flow as `apps/web/e2e/slack.ts:31` and spec 15), and sets Slack import to `all`. Next it connects agent credentials, inserts the GitHub installation, and waits for the queues to drain. Last it snapshots the template.
- `apps/server/scripts/demo/events.ts` is a registry: `name -> { args: Schema, run: Effect }`, keyed by event name. The CLI (`trigger.ts`) and the control server both use it, so each event is defined once.
- `apps/server/scripts/demo/control.ts` is a small HTTP control endpoint built on `control-server.ts` `routeTable` (loopback only, already the pattern). It serves `GET /events` (the registry with arg schemas, for the panel), `POST /trigger/:event` and `POST /reset`. A hidden dev panel in `apps/web` calls it through a Vite dev proxy at `/__demo`, rendered only when `import.meta.env.DEV` and `VITE_DEMO=1`. Nothing demo-related goes into the server bundle, so DEV_SANDBOX stays the only production guard.
- Server-side session calls (agent runs, typing, contact edits) reuse the cookie that `demo:seed` gets from `/api/dev/sign-in`, stored in `.demo/session.json`.

## Per-event table

| Event | Injection path | Refs | Feasibility |
| - | - | - | - |
| New email | Gmail fake `POST /deliver`, then a signed Pub/Sub push to `POST /webhooks/gmail`. That enqueues `Sync`, then contacts, then `Classify` (AI fake), then `mail_events` | `stack-gmail-fake.ts:92`, `routes/webhooks/google.ts:20-33`, `adapters/push-verifier.ts`, `mail/services/sync/notify-mailbox.ts:36-55`, `perf/push-signer.ts` | **Proven**: visible 200-250ms after the push, filed under Needs reply by the AI fake (`stack-gmail-fake.ts:103`, log `tab=needs_reply source=jev`) |
| Email reply in a thread | same, with `threadId` | `gmail/mail/mailbox.ts` | Works (same path) |
| AI draft for the new email | The draft trigger runs after classification (`ai/services/drafts/draft-trigger.ts:96-136`), but the model is Anthropic with no URL override (`ai/services/drafts/draft-model.ts:67-74`), and the offline guard would block it | | **Gap**: add `ANTHROPIC_API_URL` to `AnthropicClient.layerConfig` plus a fake `/v1/messages` on the Gmail fake control, like the `jev` fake. In the experiment the trigger also skipped the draft for the new sender (no draft logged) |
| Slack message in a channel or DM | Slack fake `POST /post {channel,user,text}`, then a signed event to `/webhooks/slack/events`, then `ChatStore.apply`, then `chat_events` | `stack-slack-fake.ts:221`, `fakes/src/slack/http/events.ts`, `chat-events.ts` `appendChatEvents` | **Proven**: visible 111ms after the post. DMs use `D0ALICEBOB` |
| Thread reply | `/post` with `threadTs` | `fakes/src/slack/messages/messages.ts:21-30` | Works |
| Reaction | `POST /react` | `stack-slack-fake.ts:234` | Works |
| Edit, delete | `fake.edit` and `fake.remove` exist (`operations-shape.ts:58,102`) but have no control route | | Small addition: `POST /edit`, `POST /remove` |
| Typing | Slack's Events API has no typing event; production gets it from the desktop socket through `POST /v1/realtime/slackTyping` | `routes/chat/realtime.ts:39`, `chat/services/realtime.ts:160` | Works through the API with the demo session and `memberId: U0BOB` (no fake needed) |
| Agent status in a Slack thread | `slackAgentStatus` API | `routes/chat/realtime.ts:48` | Works through the API |
| File or image | `POST /media` or `POST /share` | `stack-slack-fake.ts:161,204` | Works |
| Canvas edit | `/canvas` only adds a canvas; there is no external edit op and no Slack event | `fakes/src/slack/workspace/surfaces.ts:94` | Gap: add `editCanvas` to the fake. The UI picks it up on document refresh (`INTERVALS.documentRefresh`, 30s), which is not live, so it needs a nudge |
| Notice or toast | any Slack post in a conversation not on screen | `44-notices.spec.ts` | Works |
| Slack agent reply | `POST /agent`, then `/post` an @mention | `stack-slack-fake.ts:110`, `40-slack-agent-runs.spec.ts` | Works |
| Avazal agent run | `POST /v1/agents/credentials` with any key, then `POST /v1/agents/runs`; `AGENTS_SCRIPTED_HARNESS=true` plays it out in about 120ms ticks and finishes in `review`, or `needs_input` when the prompt contains `?` | `agents/harness/fake/fake.ts:120`, `schema/agents/runs/run.ts:55`, `51-coding-agents.spec.ts:20-30` | Works. The transcript streams live; the runs list lags up to 15s. Fix by invalidating the list from the run feed, or open the run URL |
| Calendar invite or change | Gmail fake `POST /calendar/event` or `/calendar/move`; the fake pushes to the watch channel, then `/webhooks/calendar`, then `CalendarSync.notify`, then `calendar.changed` | `stack-gmail-fake.ts:66-102`, `calendar-events.ts:23`, `calendar-channels.ts:25-75`, `webhooks/google.ts:37` | Works once the calendar is connected and watched (`17-calendar.spec.ts:94,273`). Attendee invite records only come through the API path (`event-writes.ts:63`) |
| GitHub PR opened or merged | `POST /control/open` or `/control/merge`, then a signed `pull_request` delivery, then the reconcile job and projection | `stack-github-fake.ts:69-74`, `routes/webhooks/github.ts`, `worker/github-*.ts` | Works, but it is a single hard-coded PR `acme/app#7` and the UI polls (1.5-15s). Generalise the fake to many PRs for a richer demo |
| Linear issue update | `LinearFake` exists but is not in the stack; the webhook (`routes/webhooks/linear.ts`) emits `LinearChanged`, and no web consumer was found | `packages/fakes/src/linear/linear-fake.ts`, `schema/chat/live-events.ts:47` | Gap: `stack-linear-fake.ts` (served `LinearFake` plus signed deliveries) and a web listener |
| Contact change | a new sender's email creates a contact (`contact-projection.ts:150`, then `contacts.changed`); edits go through `PATCH /v1/contacts` | `contacts/.../contact-updates.ts:46` | Works |

## Reset

Measured on the stack's private Postgres 16 (`fsync=off`), with the canonical mail seed (50 threads, 69 messages) and the chat canonical board. The database was 14 MB.

| Step | Time |
| - | - |
| `CREATE DATABASE` + `db:migrate` | 0.03s + 0.86s |
| `seed.ts canonical` (mail, sealed through KMS) | 1.11s |
| `seed-chat.ts canonical` (148 board changes) | 0.68s |
| `CREATE DATABASE … TEMPLATE` (WAL_LOG) | 0.04s |
| `DROP … WITH (FORCE)` | 0.03s |
| `CREATE DATABASE … TEMPLATE … STRATEGY FILE_COPY` | 0.03s |
| `pg_dump -Fc` (383 KB) | 0.07s |
| `pg_restore -j 4` into a new database | 0.09s |

Row counts matched across the fresh, cloned and restored databases.

Reseeding alone is about 2.7s. But a demo state also includes the linked fakes, the Slack import and backfill, agent credentials and the GitHub installation. Those are asynchronous and take several seconds of worker time with variable ordering. Reseeding never gives exactly the same state twice, so use it only to build the snapshot.

**Recommendation: snapshot once per `demo:up`, reset with a template clone.**

1. `demo:up` seeds and links everything into `demo`, then waits until the queues are empty and there are no pending jobs. It stops the server and worker, runs `CREATE DATABASE demo_tpl TEMPLATE demo`, and restarts them.
2. `demo:reset`:
   - Stop the server and worker. Postgres, moto and web keep running.
   - Purge the SQS queues (`PurgeQueue`, or `aws-resources.ts delete/create` with the same prefix).
   - Restart the fakes. They seed deterministically, and their ids and history ids are sequential, so they match the cursors stored in the template.
   - `DROP DATABASE demo WITH (FORCE); CREATE DATABASE demo TEMPLATE demo_tpl`.
   - Start the server and worker.
   - Tell the panel to `location.reload()`.

   Postgres takes well under 0.1s. The total is dominated by server boot (a few seconds).
3. `pg_dump` and `pg_restore` are just as fast at this size. They are only worth it to keep a golden snapshot across Postgres restarts, which ties it to the KMS key (see Risks).

In-memory state that must reset with the database:

- Gmail and Calendar fake: mailbox, history ids, watch channels.
- Slack fake: workspace, messages, `ts` sequence, agents.
- GitHub fake: the PR state.
- moto: SQS messages in flight and the KMS key.
- The server's in-process caches. Restarting it is simplest.
- Browser react-query caches. The panel reloads the page; SSE reconnects and resyncs on its own (`hint-stream.ts` `retry: 3000`).

## Proof (this experiment)

The stack was `apps/web/e2e/stack.sh` with `E2E_SLACK_PORT`, fixed ports, the push signer and the `GMAIL_PUSH_*` variables. A headless Chromium session ran these steps:

1. Dev sign-in.
2. Linked the Gmail fake and the Slack fake.
3. Opened the inbox and took a screenshot.
4. Ran Gmail fake `/deliver` followed by a signed `POST /webhooks/gmail`. The row appeared after 197-250ms with no reload. The inbox went from 47 to 48 threads and Needs reply from 11 to 12.
5. Opened Slack `#general` and took a screenshot.
6. Ran Slack fake `/post` as `U0BOB`. The message appeared after 111ms with no reload.

## Risks

- **Time drift.** A template is frozen when it is captured, so "Today" and "2h ago" age, and an hour-old snapshot shows stale groupings. Rebuild the template on every `demo:up`, and have `demo:reset` rebuild it automatically when it is older than about 6h (store the capture time in `COMMENT ON DATABASE`). A longer-term option is a clock offset in the seed.
- **KMS coupling.** Message bodies are sealed with data keys wrapped by moto's in-memory KMS key (`DATA_KMS_KEY_ID`). A template or dump only opens while the same moto process lives. `ensureTestOrg` detects this and reseeds (`dev/seed/test-org.ts:231-266`). A persistent golden dump needs a fixed local KMS key, or moto state persisted.
- **Fake and database cursor drift.** If the fakes are not restarted on reset, the stored Gmail `historyId` and Slack `ts` values diverge from the fake. Gmail then forces a full resync. Always restart the fakes with deterministic seeds as part of reset.
- **Seed guard.** `refuseRealConnections` blocks reseeding the test org once fakes are linked. `demo:seed` must seed the sandbox first, or use a dedicated demo org slug.
- **Polling surfaces.** GitHub work items (1.5-15s), the agent runs list (15s) and canvas refresh (30s) are not push-driven, so the demo needs short waits or small web invalidations.
- **Offline guard.** Any trigger that reaches a real provider is blocked and logged (`offline guard blocked …`). That is good for safety, but it means AI drafting needs a fake (see table).
- **Ports.** `stack.sh` refuses busy ports. `demo:up` should pin ports and fail clearly when another stack is running.
- **Policy.** Never point the demo stack at production. DEV_SANDBOX already refuses in production (`dev/dev-sandbox.ts:21`), and the control endpoint should bind to `127.0.0.1` only.

## Build order

1. `scripts/demo/stack.sh` plus the push signer, and `demo:seed`, `demo:control`, and `demo:trigger` for email, Slack post, reply, react, file, calendar, GitHub, agent run and typing. All of these work today.
2. Template snapshot and `demo:reset`.
3. Fake additions: Slack `/edit` and `/remove`, canvas edit, Anthropic messages fake with `ANTHROPIC_API_URL`, multi-PR GitHub fake, Linear stack fake.
4. Hidden dev panel in `apps/web` (Vite proxy at `/__demo`).
