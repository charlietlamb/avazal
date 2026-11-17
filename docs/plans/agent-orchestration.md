# Agent orchestration plan

Status: plan and build, 2026-11-12. Send Slack, email and Avazal work to Capy, Devin and Claude, follow every run in one thread view, and keep the work in the Slack thread it came from. Avazal builds no harness. It starts the vendor's agent, gives it context, streams what the agent does, and puts the result back where the work started.

This plan revises `agents.md`. It keeps that plan's credentials, harness registry and device lane, and replaces its run tracking, run UI and Slack sections. It builds on `agent-identities.md` for personas, run-scoped keys and `AgentInbox`. Steps land as AO-0 to AO-11.

## How to read this

One box is one unit of work, with the evidence that checks it: a test run, a screenshot, a log line. Check a box only when that evidence exists. Every step leaves `bun run check`, `bun run typecheck`, `bun run knip` and `bun run test` green.

Backend work follows the `effect`, `effect-composition` and `code-standards` skills. Web work follows `charlie`, `design-system`, `design-engineer` and `no-layout-shift`.

## Designs

Paper file "Charlie 2", page "Agents · orchestration". Paper is the source of truth, and AO-0 writes the spec from it.

| Board | Shows |
|---|---|
| O1a · Agents space · run needs you | Rail space with the anvil, sidebar (New run, Workflows, Agents, then runs by state), run thread with a question, run pane |
| O1b · Agents space · run streaming | The same run while it streams: collapsed steps, live text, a live command, a queued Slack follow-up |
| O2 · Send to agent · message menu | Not drawn yet |
| O4a to O4d · Thread variants | How a bound run looks in Slack |

## The idea in one paragraph

Each vendor is turned into one list of `RunEvent`s as early as possible. One adapter per vendor does that mapping and nothing else. After it, nothing knows which vendor ran. One watcher stores the events, one log replays and tails them, one pure `fold` turns them into a transcript and a state, one renderer draws them, and the same state drives the Slack reply. Adding a vendor means adding one adapter file and its fixtures.

## Rules that keep it DRY

- **Schema first.** Every boundary is an `effect/Schema` in `packages/schema/src/agents/runs/`, and every type is derived from it.
- **One event shape.** `RunEvent` is the only thing that crosses from a vendor into Avazal. Its parts mirror AI SDK message parts (text, reasoning, tool, data), so AI Elements patterns fit without taking the AI SDK as a dependency.
- **One reducer.** `fold(transcript, envelope)` is pure and shared by server and web.
- **Capabilities, not vendor checks.** A harness declares what it supports, and the UI and services read `capabilities`. No code outside `packages/agents/src/harness/<vendor>/` names a vendor.
- **Two transports.** `sseFrames` and `polled` are the only ways to read a vendor, and every adapter uses one of them.
- **One error type.** `HarnessError` with reasons Unauthorized, RateLimited, Rejected and Unavailable, made in one place by `harnessCall`.
- **Reuse before adding.** `parseSse` and the block splitter move to `packages/schema/src/http/sse.ts`, shared by the notices feed and the vendor streams. Also reuse `liveStream` and `sseResponse` from `apps/server/src/http/hint-stream.ts`, `listenChannels` from `@avazal/db/listen`, `sealedTable` with `orgScope`, `WriteContext` personas, `AgentInbox`, and `connectEventStream` with `shareConnection` on the web.
- **Registries over switches.** The harness registry `satisfies Record<HarnessId, AnyHarness>`, and on the web the renderer is `Record<TranscriptPart["_tag"], Component>`.

## Vendor facts (checked 2026-11-12)

| | Capy | Devin v3 |
|---|---|---|
| Auth | `Authorization: Bearer capy_…`, org-scoped principal | `Authorization: Bearer cog_…`, service user |
| Probe | `GET /api/v1/projects`, which lists projects with repos | `GET /v3/self`, which returns `org_id` and `service_user_name` |
| Start | `POST /api/v1/threads` `{ requestId, projectId, message, environmentVariables }`; `requestId` makes retries converge | `POST /v3/organizations/{org}/sessions` `{ prompt, repos, title, session_secrets, tags }` |
| Read | SSE `GET /threads/{id}/stream`, resumable with `Last-Event-ID`. Frames: `status`, `transcript` (with `id:`), `assistant` (`{ callId, text }` delta), `tool_call` (`{ callId, name, text }`), `run`, `turn`, `heartbeat`, `error`, `done` | Poll `GET …/sessions/{id}` (`status`, `status_detail`, `pull_requests`, `url`) and `GET …/sessions/{id}/messages?after=` (`{ event_id, source: devin \| user, message, created_at }`) |
| States | `working`, `waiting`, `idle`, `failed`, `archived` | `status` new, claimed, running, exit, error, suspended, resuming; `status_detail` working, waiting_for_user, waiting_for_approval, finished, … |
| Follow-up | `POST /threads/{id}/message` `{ text, delivery: steer \| queue \| interrupt, clientKey }` | `POST …/sessions/{id}/messages` `{ message }` |
| Cancel | `POST /threads/{id}/interrupt` | `DELETE …/sessions/{id}` |
| Errors | `{ _tag: "capy/…" }`; 429 has `retry-after` | `ProblemDetail`; 429 |

Neither stream carries reasoning. Capy carries the reply as it is written and a one-line summary of each tool call. Devin carries messages only, so Devin runs show messages and states, not steps.

## Core model

`packages/schema/src/agents/runs/`

| File | Holds |
|---|---|
| `ids.ts` | `AgentRunId` (`arun_`), `AgentCredentialId` (`acred_`), `WorkflowId` (`awfl_`) |
| `harness-id.ts` | `HarnessId` literal (`capy`, `devin`, `fake`), `Capabilities`, `Delivery` |
| `events.ts` | `RunEvent` tagged union and `Envelope` |
| `state.ts` | `RunState` and `isFinal` |
| `transcript.ts` | `Transcript`, `TranscriptPart`, `emptyTranscript` |
| `fold.ts` | `fold`, `foldAll` and `summaryLine` |
| `run.ts` | `RunSource`, `RunBinding`, `RunView`, `RunDraft`, `FollowUp`, `Answer` |
| `runs-api.ts` | `AgentRunsApi` (dashboard) and its errors |
| `credentials-api.ts` | `CredentialView`, `ConnectCredential`, `AgentCredentialsApi` |

```ts
RunEvent =
  | TextDelta      { partId, delta }
  | TextDone       { partId, text }          // the vendor's committed text replaces the deltas
  | StepStarted    { stepId, kind, title, detail? }
  | StepOutput     { stepId, chunk }
  | StepFinished   { stepId, outcome: ok | failed, summary? }
  | Asked          { questionId, text, options: { label, recommended }[] }
  | Answered       { questionId, answer, by }
  | UserMessage    { messageId, text, by, via: avazal | slack | vendor, delivery }
  | StateChanged   { state }
  | PullRequest    { url, title?, number?, state? }

Envelope = { runId, seq, at, event }       // seq is assigned by RunLog, never by an adapter
RunState = queued | working | needs_input | review | done | failed | cancelled
```

`Transcript` holds ordered parts: `UserPart`, `TextPart`, `StepGroup` (consecutive steps fold into one "Worked for 4m · …" group), `QuestionPart` and `PullRequestPart`, plus `state`, `lastSeq`, `startedAt` and `updatedAt`. `fold` is idempotent on `seq`, so a replay that overlaps the live tail changes nothing.

## Harness contract

`packages/agents/src/harness/`

| File | Holds |
|---|---|
| `harness-error.ts` | `HarnessError` (`Data.TaggedError` with `reason`, `retryAfter`) and `toHarnessError(status, headers)` |
| `harness-call.ts` | `harnessCall(request, schema)`: bearer, timeout, span, status mapping, JSON decode |
| `sse-frames.ts` | `sseFrames(request, { after })`: `Stream` of `{ event, id, data }`, resumes with `Last-Event-ID`, retries on `Schedule.exponential` capped at 30s |
| `polled.ts` | `polled(fetch, schedule)`: repeats a cursor fetch and emits each new page until it reports final |
| `define-harness.ts` | `defineHarness`, `Harness`, `HarnessClient`, `Framed`, `Target` |
| `registry.ts` | `HARNESSES satisfies Record<HarnessId, AnyHarness>`, `harnessOf(id)` and `recognise(pasted)` |
| `capy/` | `capy-frames.ts` (frame schemas), `capy-events.ts` (`toEvents`), `capy-client.ts`, `capy.ts` |
| `devin/` | The same four files for Devin |
| `fake/` | A scripted harness that replays a `RunEvent` script, for tests and `/dev/agents` |

```ts
interface HarnessClient {
  probe: Effect<Probe, HarnessError>                       // { principal, targets }
  start: (input: StartInput) => Effect<ExternalRun, HarnessError>
  events: (run: ExternalRun, cursor: Option<string>) => Stream<Framed<RunEvent>, HarnessError>
  send: (run: ExternalRun, message: FollowUp) => Effect<void, HarnessError>
  cancel: (run: ExternalRun) => Effect<void, HarnessError>
}
```

`defineHarness({ id, name, keyPrefix, keyPage, capabilities, material, client })` pairs the material schema with a client factory. `client(material)` composes its vendor `frames` stream with the pure `toEvents`, so `events` is already vendor-neutral, and `Framed` carries the vendor cursor so the watcher can resume. Each `toEvents` is tested against golden frames copied from the vendor docs.

## Services

`packages/agents/src/`

| Service | Methods | Notes |
|---|---|---|
| `AgentCredentials` | `connect`, `list`, `remove`, `open` | Keys are sealed with `orgScope`, personal (owner) or org-wide. `connect` recognises the vendor, probes, then seals and inserts; unverified keys are never stored. `open(id)` returns the harness client bound to the key and marks the key broken on Unauthorized |
| `RunRepository` | `insert`, `get`, `list`, `claim`, `renew`, `release`, `saveCursor`, `setState` | Drizzle on `agent_runs` |
| `RunLog` | `append`, `replay(runId, afterSeq)`, `live(runId, afterSeq)` | Appends to `agent_run_events` in one transaction that bumps `agent_runs.last_seq` and `state`, dedupes on `(run_id, dedupe_key)`, and NOTIFYs `agent_run_events`. `live` is replay, then a tail driven by `RunWakes` |
| `RunWakes` | `subscribe(runId)` | One `listenChannels` connection per process, fanned out through a `PubSub` |
| `RunWatcher` | scoped layer | Every 10s it claims unleased live runs with a 60s lease (`UPDATE … WHERE lease_until < now() RETURNING`), forks one fiber per run into a `FiberMap`, renews the lease while the fiber runs, and saves the vendor cursor with each batch. A crash loses only the lease, and the next sweep resumes from the cursor |
| `Runs` | `start`, `send`, `answer`, `cancel`, `list`, `get` | `start` opens the credential, packs context, mints the run key, calls `client.start`, inserts the run and appends `UserMessage` and `StateChanged(queued)`. Every follow-up, from the Avazal composer or Slack, goes through `send` |
| `RunContext` | `pack(member, source)`, `mintKey`, `revokeKey` | `pack` renders quoted Markdown from existing chat and mail reads |
| `RunSlack` | consumer of `RunLog` | Posts and edits the persona root reply, and posts questions and the result, through `WriteContext` |
| `RunFollowUps` | consumer of `AgentInbox` | A reply in a bound thread from the requester, or one that mentions the persona, becomes `Runs.send` with `via: slack` |
| `Workflows` | `list`, `save`, `remove`, `draft` | A saved draft; `then` starts one hand-off run when the first run reaches Review |

Every exported method is an `Effect.fn("Service.method")`, and logs are annotated with `runId`, `harness` and `organizationId`. No prompt, key or vendor body is logged.

## API

- `AgentRunsApi` at `/v1/agents/runs`: `list`, `get`, `start`, `send`, `answer`, `cancel`, and `GET /v1/agents/runs/:runId/events` as SSE through `liveStream` and `sseResponse`, resuming from `Last-Event-ID`.
- `AgentCredentialsApi` at `/v1/agents/credentials`: `list`, `connect`, `remove`, `targets`.
- Public catalog `runs.start`, `runs.get`, `runs.list` and `runs.send`, which gives MCP tools and CLI commands at no extra cost (AO-7).

## Web

`apps/web/src/agents/` holds data and logic, and `apps/web/src/components/agents/` holds components.

- `RailSpace` gains `agents` at `/agents` after Files (⌘5) with the anvil icon cut from the logo mark, plus its tab group, home tab and "Go to Agents" command.
- `AgentsSidebar` shows New run, Workflows and Agents, then runs grouped Needs you, Running, Review and Done (collapsed). A run that needs you uses the unread style and the unread count.
- `useRunTranscript(runId)` reads the snapshot with TanStack Query, then holds an `EventSource` on `/events` through `shareConnection` and writes each folded envelope into the query cache, so there is one copy of the state.
- `RunThread` renders through a part registry: `UserPart`, `TextPart` (streamed, with a caret), `StepGroup` (collapsed into one line with a live row while running), `QuestionPart` (numbered options, keys 1 to 9) and `PullRequestPart`.
- `RunComposer` composes the shared `Composer` parts and shows the delivery menu only from `capabilities.delivery`.
- `RunPane` reuses `SidePane`, showing status, agent and key, repo, PR, Slack binding, context sent, Avazal access, Hand off and Cancel.
- `NewRunDialog` (also behind `SendToAgentDialog`) is a bare floating prompt (no dialog header or footer, placed like the command menu): one prompt box with the quoted message, the composer's own project chip and agent pill (shared picker, keys and remembered pick), and a "Reply in thread" switch that starts off in external channels.
- `/dev/agents?state=` has fixtures for every board state, built by folding recorded `RunEvent` scripts.

## Data

`packages/db/src/schema/agents/`

| Table | Columns |
|---|---|
| `agent_credentials` | id `acred_`, organization_id, owner_user_id (null for org keys), harness, label, principal, hint, material sealed, targets jsonb, status, created_at, checked_at |
| `agent_runs` | id `arun_`, organization_id, requester_id, credential_id, harness, external_id, external_url, cursor, target, title, source jsonb, binding jsonb, workflow_id, state, last_seq, lease_until, created_at, updated_at |
| `agent_run_events` | run_id, seq, dedupe_key, at, event sealed; primary key (run_id, seq), unique (run_id, dedupe_key) |
| `agent_workflows` | id `awfl_`, organization_id, owner_user_id (null for shared), name, credential_id, target, prompt sealed, bind_to_thread, then jsonb |

## Steps

### AO-0 Design lock

- [ ] Draw O2: message menu "Send to agent…", thread menu, text selection "Ask an agent", mail menu, and the start dialog with context chips and "Keep in this Slack thread". Evidence: Paper screenshots.
- [ ] Charlie picks the O4 variant, and the others move to "Avazal run · superseded".
- [ ] Add the Agents boards to "00 · Avazal run · index".
- [ ] `docs/design/agents-spec.md`, with a **Data** table per board.

### AO-1 Run model

- [ ] Files in `packages/schema/src/agents/runs/` as listed in Core model. Add id prefixes `arun`, `acred` and `awfl`.
- [ ] `fold.test.ts`: streamed text joins, `TextDone` replaces deltas, consecutive steps group and a user message ends the group, a question then its answer, duplicate and replayed envelopes are no-ops, every state change, `summaryLine`. Evidence: `bun test`.

### AO-2 Harness kit

- [ ] Move `parseSse` and the block splitter to `packages/schema/src/http/sse.ts`, and the notices feed imports them. Evidence: the notices tests pass unchanged.
- [ ] `packages/agents` package: `harness-error`, `harness-call`, `sse-frames`, `polled`, `define-harness` and `registry`.
- [ ] Tests on a `HttpClient` test layer: status mapping, `Retry-After`, SSE resume with `Last-Event-ID`, polling stops at a final state.
- [ ] Fake harness that replays a script, used by every later test and `/dev/agents`.

### AO-3 Capy and Devin adapters

- [ ] Capy: frame schemas, `toEvents` (`assistant` → `TextDelta`, `transcript` assistant → `TextDone`, `tool_call` → `StepStarted`, `transcript` tool → `StepFinished`, `status` → `StateChanged`), client, probe on `/projects`, `environmentVariables` for the run key.
- [ ] Devin: session and message schemas, `toEvents` (devin message → `TextDone`, user message → `UserMessage`, `status_detail` → `StateChanged`, `pull_requests` → `PullRequest`), `polled` client, `session_secrets` for the run key.
- [ ] Golden tests per adapter from the documented frames. Evidence: `bun test`.

### AO-4 Credentials, data and log

- [ ] Tables, migration `0081_agent_runs.sql`, sealed registry entries.
- [ ] `AgentCredentials`, `RunRepository`, `RunLog` and `RunWakes`.
- [ ] Integration tests on `TestDatabase`: connect with the fake harness, append dedupes, `last_seq` and `state` follow, replay then live tail. Evidence: `bun run test:integration`.

### AO-5 Runs, watcher and API

- [ ] `Runs` and `RunWatcher` (lease, `FiberMap`, cursor resume).
- [ ] `AgentRunsApi` and `AgentCredentialsApi` with the SSE endpoint, wired in `avazal-api.ts`, `routes/api.ts` and `layers/`.
- [ ] Integration: start a fake run, interrupt the watcher mid-stream, sweep again, and check the events are complete with no duplicates.

### AO-6 Agents space

- [ ] Rail space and anvil, tabs, command menu, `/agents` route, sidebar, `RunThread` with the part registry, `RunComposer`, `RunPane`, `NewRunDialog`, and Settings → Agents → Vendor keys.
- [ ] `/dev/agents` with fixtures for O1a, O1b, empty and done. Evidence: screenshots in light and dark that match O1a and O1b, with no layout shift while streaming.
- [ ] Hermetic e2e on the fake harness: start, stream, answer, steer, cancel.

### AO-7 Send to agent and run keys

- [ ] O2 menus and `SendToAgentDialog`, each building a `RunDraft`.
- [ ] `RunContext.pack` with quoting, a size cap and the "more via the Avazal MCP" note. `mintKey` and `revokeKey` on run-scoped keys, passed as `AVAZAL_API_KEY` through Capy `environmentVariables` and Devin `session_secrets`.
- [ ] Public `runs.*` operations.

### AO-8 Bound threads

- [ ] `RunSlack` (the chosen O4 variant), posted as the agent persona and edited in place.
- [ ] `RunFollowUps` on `AgentInbox`.
- [ ] Live check in the test workspace, with screenshots of the same thread in Slack and Avazal.

### AO-9 Claude Managed Agents and the GitHub App

- [ ] Org GitHub App, installation tokens, and `PullRequest` events from PR and check webhooks.
- [ ] Claude harness on the session event stream, with `mcp_servers` carrying the run key.
- [ ] Change requests on the `claude-routine` harness.

### AO-10 Workflows

- [ ] `Workflows` service and API, the sidebar list, and one `then` hand-off.

### AO-11 This Mac

- The owner's per-member `local_run_access` setting defaults to `everyone`, allowing teammates to start local runs. `chosen` allows the owner and selected workspace user ids in `local_run_members` (default `[]`, owner only); `only_me` restricts starts to the owner. Saves reject ids outside the organization and drop the owner's own id. Before claiming, the runner reads the owner's setting and checks `mayStartLocalRun({ access, members, ownerId, requesterId })`. This setting does not change visibility or control: local runs are team-visible, only the starter steers or cancels, and teammates can answer.
- [ ] An ACP client in the desktop main process for Claude Code and Codex, posting `RunEvent`s. Checked in a VM session, not on Charlie's desktop.

## Risks

- **Prompt injection from Slack and email.** Packs are quoted as data, run keys are read-only and limited to the source thread, and only the requester or an explicit persona mention can steer.
- **Devin is polled.** Its thread updates per message, not per token. Backoff and stopping at a final state bound the cost.
- **Vendor drift.** `toEvents` drops unknown frames and logs their type. Golden fixtures and the contract tier catch shape changes.
- **Open streams.** There is one per live Capy run, held only by the worker that owns the lease.

## Open questions

- Which O4 variant to build (AO-0).
- Capy's web URL for a thread. Until it is confirmed, the run links to the project.
- Whether Devin's messages API ever exposes tool steps.
