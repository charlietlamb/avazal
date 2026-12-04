# Agents: start runs from Avazal, work in the harness, follow along anywhere

Status: original proposal, 2026-11-03. The architecture, data model and phases below are historical, not a description of what shipped. [Cloud Sessions](cloud-sessions.md) (2026-11-29) superseded the connections, routes, device lane and Codex plan. Codex runs on the OpenAI Agents API or the user's own `codex cloud exec`, so there is no Avazal Codex sandbox, and P5 and P6 became cloud-sessions C5 and C2. Designs: Paper "Charlie 2", page **Agents**, boards A1–A7.

## Goal

Anyone in a workspace can hand a task to Claude, Codex, Cursor, Devin or Capy from where the conversation already is, see every run in one place, and jump into the vendor's own session when they want detail. Avazal sends work out and tracks it. The vendor's harness does the work. Every run links out.

Not goals: rebuilding vendor UIs, parsing vendor bot messages in Slack, our own agent.

## Decisions (Charlie, 2026-11-02/03)

These are the original decisions. For current credentials and dispatch, see [Cloud Sessions](cloud-sessions.md#routes-and-capabilities-packagesschemasrcagentsrunsroutests).

| Topic | Decision |
|---|---|
| Role | Orchestration first, clear links to each vendor's session |
| Integration | Vendor APIs and CLIs, not their Slack bots |
| Where runs start | Avazal UI (composer, Tasks, Agents board). Slack-compatible through links: the run is posted as the user's message with its Avazal URL, unfurled by the Avazal app, the same way email and calendar refs work |
| Cloud | Required in v1 |
| Codex | Hosted (Avazal sandbox) and local (this Mac) |
| Scopes | Personal and org keys |
| Default policy | Personal first, then the org key |
| Build vs buy | Build the harness layer. No vendor key store (Nango, Composio) and no third-party orchestrator |

## Designs

| Board | Shows |
|---|---|
| A1 · #eng · run card in stream | Running card (steps fill in place) and done card (summary, PR, checks), attached under the user's message |
| A2 · Composer · pick an agent | Agent chip, repo and base branch, which key it uses ("Acme service user · as you"), `Start run ⌘↵`, the agent picker with each agent's lane |
| A3 · Connect an agent | Inline card when nothing is connected, a broken key mid-run, and one dialog for every vendor: paste, checked (acts as, vendor org, attribution, scope), rejected |
| A4 · Agents | Board of every run: Needs you, Running, Ready for review; Mine, Everyone, Done |
| A5 · Run pane | Side pane: details, activity, reply to the run only, Open in vendor, hand off, cancel |
| A6 · Settings → Agents | Your keys, Acme keys, This Mac, which key a run uses, GitHub |
| A7 · In plain Slack | User's message + Avazal unfurl with Open in Avazal / Open in vendor |

## Original concepts

- **Agent**: catalog entry (Claude, Codex, Cursor, Devin, Capy). A value in a registry, not a service.
- **Lane**: how a run reaches the agent. `cloud` (vendor API, or Avazal's sandbox for Codex) or `device` (CLI on the user's Mac, through the desktop app).
- **Credential**: one key with one owner (org or member), sealed with KMS. Callers never see it; they borrow a bound client (`Credentials.with`).
- **Run**: one task sent through one credential or device. Always has a vendor link and its own branch `avazal/<runId>`.

## Architecture

Original proposal. The current dispatch paths are linked above.

```
Avazal UI (composer, Tasks, Agents)            Slack (link + unfurl)
            │                                          ▲
            ▼                                          │ chat.unfurl on change
        Runs.start ── resolve key ── Credentials.with(id, client => client.start)
            │                                          │
            ├─ device lane ─▶ desktop runner ─▶ claude / codex / cursor-agent / capy dock
            └─ cloud lane ──▶ Claude Managed Agents · Devin v3 · Cursor Cloud Agents · Capy threads · Codex sandbox
                                                       │
RunTracker ◀── snapshot poll / vendor webhook / GitHub App webhook (branch avazal/<runId>)
            │
            └─ reduce(run, snapshot) → changed → realtime to UI, unfurl update
```

### Credentials (the only place secrets live)

- `Credentials.connect(member, { owner, pasted, harness? })`: permission check (`connection: connect` for org keys), recognise the vendor from the key prefix, `probe` the vendor, then seal and insert in one step. Unverified keys are never stored. Replacing a key inserts the new row and deletes the old one in one transaction.
- `Credentials.with(id, use)`: opens the sealed row, decodes the harness material schema, builds the client, runs `use`. A `HarnessUnauthorized` marks the key broken in one place.
- `Credentials.list(member)`: `CredentialView` only (metadata, 4-char hint, principal, status).
- Health: probe on save, daily sweep, after any 401. Status changes publish an event for the UI.
- Sealing: existing envelope encryption. Org keys under `org:<id>`; add a `user:<id>` scope to `KeyScope` for personal keys. AAD `agent_credentials:material:<id>`.
- Lifecycle: member leaves → delete their personal keys in that org (existing `MemberLifecycle`). User deleted → destroy `user:` scope. Org keys outlive their creator.
- Better Auth stays the owner of identity, orgs, roles and OAuth accounts. Vendor API keys do not go in `account` or the `apiKey` plugin.

### Harness registry (DRY vendor layer)

- `defineHarness({ id, name, keyPage, material: Schema, recognise, client })` → `AnyHarness` with `open(encoded)`; registry `satisfies Record<HarnessId, AnyHarness>`.
- `HarnessClient`: `probe`, `start`, `snapshot`, optional `followUp`, `cancel`, `verifyWebhook`.
- Vendor endpoints declared as `HttpApi` groups; clients from `HttpApiClient.make`. Shared `vendorClient` (bearer, `retryTransient`) and `harnessCall` (timeout, span, `toHarnessError`: 401/403 unauthorized, 429 rate limited with `Retry-After`, 4xx rejected, 5xx/timeout unavailable).
- Optional non-secret harness state per credential (Claude agent and environment ids), created on first use.

| Harness | Cloud path | Key | Attribution | Link |
|---|---|---|---|---|
| Claude | Managed Agents session, `github_repository` resource with a GitHub App installation token | Anthropic API key | none | Console session (verify URL) |
| Devin | v3 `POST /v3/organizations/:org/sessions` | Service user `cog_` | `create_as_user_id` | `app.devin.ai/sessions/<id>` |
| Cursor | Cloud Agents API / SDK | User key (personal) or service account (Enterprise, org) | runs visible to admins | URL from response |
| Capy | Create thread, send message, stream | `capy_` human or service user | name the member on thread create | thread URL |
| Codex | Avazal sandbox running `codex exec --json` | OpenAI key (personal or org) | none | Avazal run page (sandbox logs) |

The proposed internal `claude-routine` route for change requests did not ship. The [change request service](../../apps/server/src/change-requests/change-requests.ts) starts a Hoplite thread in a dedicated project, separate from composer agent runs; see the [operator runbook](../runbooks/change-requests.md).

### Device lane (this Mac)

**Superseded.** See [This Mac](cloud-sessions.md#this-mac-appsdesktopsrcmainagents) for the current device contract.

- Desktop main process detects installed, signed-in CLIs (`claude`, `codex`, `cursor-agent`, `capy dock`) and git checkouts, maps them to GitHub repos, and reports a `Device` record (no secrets).
- Runs targeted at a device are queued server-side; the desktop claims them over the existing realtime channel, spawns the CLI in a fresh git worktree on `avazal/<runId>`, streams JSON events up, and pushes the branch.
- Only the device owner's own requests run there. Anything else (rule, teammate) needs an approve card on the owner's device. Slack content in the prompt is marked as quoted data.
- Offline device: run waits, or the composer offers the user's cloud lane.

### Codex sandbox (hosted lane)

**Superseded.** See the [current routes](cloud-sessions.md#routes-and-capabilities-packagesschemasrcagentsrunsroutests); there is no Avazal-hosted Codex sandbox.

- One container per run with the repo cloned by a GitHub App installation token, `codex exec --json` with the user's or org's OpenAI key injected as env for that process only, events streamed to the tracker, branch pushed at the end.
- Sandbox provider is an open decision (see below). No Fly.

### Runs and tracking

- `Runs.start(member, { agent, lane?, prompt, repo, baseBranch, context: refs[], conversation? })`:
  1. Resolve the key: `choose(policy, personal, org)` (pure, tested), add `actingAs` from member identities when an org key is used.
  2. `runId = arun_…`, branch `avazal/<runId>`.
  3. Start through `Credentials.with` (cloud) or enqueue for the device.
  4. Insert `agent_runs`, post the user's message with the run URL to the conversation (if started from one), publish to realtime.
- `RunTracker` on `packages/jobs`: poll `snapshot` on a backing-off schedule until terminal; vendor webhooks at `POST /v1/agent-webhooks/:harness`; GitHub App webhooks fill PR and checks. One pure `reduce(run, snapshot) → { run, changed }`; only changes go out.
- States: `Queued`, `Running { step }`, `NeedsInput { question }`, `Done { summary }`, `Failed { reason }`, `Cancelled`.
- Follow-ups from the run pane or card go to `followUp`; if a harness has none, the button opens the vendor session instead.

### Slack compatibility (links, not bots)

- The run's URL is `https://www.avazal.com/o/arun_<id>`, an object ref like email and calendar. In Avazal it renders as the run card (A1); everywhere else it is a link.
- Slack unfurl: add `links:read`, `links:write`, the `link_shared` bot event and the app unfurl domain to both manifests. On `link_shared` and on every `changed`, call `chat.unfurl` with the current card (A7). Viewers who can't see the run get a minimal unfurl ("Avazal run").
- No `app_mention`, no slash commands, no parsing of vendor bot messages.

### GitHub App (org connection)

- One install per org: repo picker, PR and checks events, short-lived installation tokens for Claude and the Codex sandbox.
- Private key in server config (Infisical / Secrets Manager), not the vault.
- Separate from GitHub sign-in in Better Auth.

## Data

| Table | Columns |
|---|---|
| `agent_credentials` | id, organization_id, owner_kind (org, member), owner_user_id, harness, material sealed, harness_state jsonb, principal jsonb, hint, status, checked_at, last_error, created_by, created_at |
| `agent_policies` | organization_id, harness, mode (personal_first, org_only, personal_only) |
| `agent_member_identities` | organization_id, user_id, harness, vendor_user_id |
| `agent_devices` | id, user_id, name, last_seen_at, clis jsonb, repos jsonb |
| `agent_runs` | id, organization_id, requester_id, harness, lane, credential_id or device_id, conversation_id, message_ts, repo, base_branch, branch, state jsonb, external_id, external_url, pr_url, checks, prompt sealed, summary sealed, created_at, updated_at |
| `agent_run_events` | run_id, at, kind, text sealed |
| `agent_credential_uses` | credential_id, run_id, requester_id, at (audit) |
| `github_installations` | organization_id, installation_id, account, repos jsonb |

`sameTenant` FKs as in `chat_bot_grants`. One Drizzle migration per phase. Greenfield, no backfill.

## Code layout

```
packages/schema/src/agents/     harness.ts credentials.ts runs.ts devices.ts agents-api.ts
packages/agents/src/
  harness/      define.ts http.ts errors.ts registry.ts claude.ts devin.ts cursor.ts capy.ts codex-sandbox.ts claude-routine.ts
  credentials/  credentials.ts credentials-live.ts sealed.ts health.ts
  resolve/      choose.ts resolver.ts
  runs/         runs.ts runs-live.ts reduce.ts tracker.ts
  devices/      devices.ts device-queue.ts
  github/       github-app.ts tokens.ts
  slack/        run-unfurl.ts
packages/db/src/schema/agents/  credentials.ts policies.ts identities.ts devices.ts runs.ts github.ts
apps/server/src/routes/agents/  credentials.ts runs.ts devices.ts webhooks.ts github.ts
apps/desktop/src/main/agents/   detect.ts runner.ts worktree.ts
apps/web/src/agents/            agents-api.ts queries.ts use-start-run.ts …
apps/web/src/components/agents/ run-card.tsx agent-picker.tsx agent-chip.tsx connect-card.tsx connect-dialog.tsx agents-board.tsx run-row.tsx run-pane.tsx
apps/web/src/components/settings/agents/ …  (reuse settings card, row and button components)
```

Effect rules: Schema first, `Context.Tag` services with Layers, one `withSpan` per exported method, `Clock` for time, `Redacted` for every secret, no secret in logs or errors. Web rules: TanStack Query, registries over switches, one component per file, dev route `/dev/agents` with fixtures for every board state before wiring.

## Phases

Each phase leaves `bun run check`, `bun run typecheck` and tests green, and ships behind the Autumn feature `agents`.

**P0 · Foundations**
- Schemas (`packages/schema/src/agents`), `KeyScope` `user:`, tables and migration.
- `Credentials` service with memory keyring tests: material never in views, logs or errors (canary scan).
- Harness registry, `vendorClient`, `harnessCall`, `toHarnessError` table test.
- Done when: a test harness can connect, probe, `with`, and break a key in tests.

**P1 · First cloud agents + Settings**
- Harnesses: Devin, Capy, Cursor (golden fixtures from real responses).
- Routes and Settings → Agents (A6), connect dialog (A3), member identity matching.
- Policy `choose` with table tests; `agent_policies` UI row.
- Done when: a key can be pasted, checked, scoped and replaced from the UI against real vendors.

**P2 · Runs, tracking, UI**
- `Runs.start`, `RunTracker`, `reduce`, realtime, `arun_` object kind.
- Composer agent chip and picker (A2), run card (A1), Agents board (A4), run pane (A5).
- Done when: starting a Devin run from #eng shows a live card that reaches Done with a link out.

**P3 · GitHub App + Claude**
- GitHub App install flow, installation tokens, PR and checks webhooks keyed by `avazal/<runId>`.
- Claude Managed Agents harness using installation tokens. The original change-request registry migration was superseded by the Hoplite route above.
- Done when: a Claude run opens a PR and the card shows checks.

**P4 · Slack links**
- Manifest scopes and `link_shared`; `run-unfurl.ts`; unfurl updates on change; permission-aware unfurls.
- Done when: a teammate in plain Slack sees the run move (A7).

**P5 · This Mac — superseded**
- Desktop detection, device record, run claiming, worktree runner for `claude`, `codex`, `cursor-agent`, `capy dock`; approval card for runs the owner didn't start.
- Done when: a Codex run on this Mac goes from the composer to a pushed branch with live steps.

**P6 · Codex hosted — superseded**
- Sandbox provider, container image with `codex`, token and key injection per run, event streaming.
- Done when: a Codex cloud run opens a PR with no device online.

**Later**: hand-offs and chains (A5 "Hand to Capy for review"), fan-out to several agents, Tasks "Send to agent", Avazal MCP so agents read Slack and mail context, Autumn metering per run.

## Verification

- Pure tests: `choose`, `reduce`, `toHarnessError`, `recognise`, unfurl blocks.
- Harness tests replay golden vendor fixtures through a `HttpClient` test layer.
- Integration: `Credentials` with test DB and memory keyring; runs with a fake harness.
- UI: `/dev/agents` states matched against Paper A1–A7, `/break-it` pass, light and dark.
- Live: one real run per vendor in the test workspace before each phase ships.

## Open questions

1. Codex sandbox provider — superseded by the vendor’s Agents API and linked-device routes.
2. Claude Managed Agents session URL and whether runs are viewable by the user in Console.
3. Cursor without Enterprise: allow an admin's user key as the org key, labelled "bills to Sam"?
4. Can members see the org's keys and health (A6 shows yes), or admins only?
5. Does re-calling `chat.unfurl` update an existing unfurl in every client? Verify in the test workspace.
6. Slack Marketplace review impact of the new link scopes.
