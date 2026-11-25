# Ambient backend

Status: in progress, 2026-11-22. Built: the run contract (PR 2), classification (PR 3), the brain and effects (PR 7) and triggers T1 to T5a; the rest is proposed. This replaces the first version of this plan (PR #549). It covers one generic contract for when a person explicitly hands something to an agent, how the agent reports back and asks people, how we show what it did, where keys live, and the PR plan. Ambient itself (classification and the company brain's links, [`ambient.md`](ambient.md)) never starts a run. A run begins with a person's click or mention, or with a trigger a person wrote and switched on ([`triggers.md`](triggers.md)), which starts an ordinary run through the same contract. Product rationale, taxonomy, restraint rules and rollout gates stay in `ambient.md`.

## Decisions

1. **One generic run contract.** When a person or their trigger hands something to an agent, Avazal gives it a run packet: the message, its context, and the Avazal MCP with a run-scoped grant. The agent may use any tools it has. Avazal adds a few tools: `report` (the required last call), `ask` (a human in the loop) and the in-app tools ambient also uses (`tasks.create`, `reminders.set`, `notices.send`, `links.add`). We build no per-provider integrations and no per-provider cards.
2. **Show the thread, not a card.** Each harness's transcript is normalised into the existing run events, as four step kinds: message, tool, ask and report. An outcome with a URL renders as a link chip, using the link icon and title code we already have. Only Avazal-owned effects have Undo.
3. **An honest trust boundary.** On agents Avazal hosts or spawns with the Avazal tools only, outward actions are guaranteed to need an approved `ask`, and the server enforces it. On a user's own agent with its own tools, Avazal can't gate those calls. It shows the transcript and says so.
4. **Keys live in the repo's existing encrypted credentials**, widened into one `connections` model: API keys per provider, linked local subscriptions, or Avazal credits. No vault, no gateway.
5. **Subscriptions run only locally**, through the user's own signed-in `claude` or `codex` CLI, and only the owner starts those runs. That is what the terms allow (quoted below).
6. **Fail closed.** If a connection fails, the run fails with the reason. We never retry on another key.

## The run contract

### Packet

```ts
export const RunPacket = Schema.Struct({
  runId: AgentRunId, startedBy: MemberId,
  trust: Schema.Literal("team", "external"),
  message: MessageRef, excerpt: Schema.String, context: Schema.Array(ContextMessage),
  labels: Schema.optional(Classification), prompt: Prompt,
});
```

The packet becomes the first user message. It tells the agent to finish by calling `avazal.report`, and to call `avazal.ask` before acting outside its own workspace when unsure. `trust: external` means at least one message in the packet came from a customer, guest, app or agent.

### The Avazal tools a run gets

| Tool | Risk | Input → output | Notes |
|---|---|---|---|
| `report` | inApp | `{ summary: ≤140 chars, status: "done" \| "needs_you" \| "failed", outcomes: [{ label: ≤80, url?: Url }] ≤10 }` → `{}` | Required last call. Recorded once; a second call replaces the first |
| `ask` | inApp | `{ question: ≤200, detail?: ≤2000 markdown, link?: Url, options?: string[] ≤4, action?: { tool: OperationName, input } }` → `{ status: "answered", decision: "approved" \| "edited" \| "dismissed" \| "replied", text?, input? } \| { status: "pending", askId }` | Generic human in the loop. `action` is set when the agent wants to call an outward Avazal tool |
| `tasks.create`, `reminders.set`, `notices.send`, `links.add` | inApp | As `ambient.md` | Avazal-owned, applied at once, undoable. `notices.send` takes ids and a template, never free text |
| Reads: `messages.list`, `messages.replies`, `messages.search`, `threads.get`, `contacts.search` | read | Existing | Confined to the packet's conversation or mail thread |
| Outward catalog tools (`messages.send`, `threads.reply`, `drafts.send`, …) | outward | Existing | Only after an approved `ask` with a matching `action` (below) |

`report` and `ask` are catalog operations like any other, so MCP, the CLI and the hosted loop share them. Called outside a run, they return `OutsideRun`.

**Why this shape.** Anthropic's tool guide favours "a few thoughtful tools targeting specific high-impact workflows" ([writing tools for agents](https://www.anthropic.com/research/writing-tools-for-agents)). HumanLayer made "contact a human" a tool call ([humanlayer](https://pypi.org/project/humanlayer/)). LangChain's Agent Inbox showed that one generic interrupt with accept, edit, respond and ignore covers most approvals ([agent-inbox](https://github.com/langchain-ai/agent-inbox/)). `ask`'s decisions follow that set. Vendors converge on "transcript plus a final result": Devin sessions return `messages`, `status_enum`, `pull_request` and `structured_output` ([Devin session API](https://docs.devin.ai/api-reference/v1/sessions/retrieve-details-about-an-existing-session)). Cursor agents return a `summary` and `prUrl`, with the transcript at `/v0/agents/{id}/conversation` ([Cursor API](https://cursor.com/docs/cloud-agent/api/v0)). Managed Agents stream `agent.message`, `agent.tool_use` and `agent.mcp_tool_use` events ([events](https://platform.claude.com/docs/en/managed-agents/events-and-streaming)). `codex exec --json` emits `item.completed` items of type `agent_message`, `mcp_tool_call` and `command_execution`, ending with `turn.completed` ([PR #4525](https://github.com/openai/codex/pull/4525)). None of them returns a structured "what I did" that Avazal can trust across vendors, so `report` adds one, with each vendor's final message as the fallback.

**Considered.** MCP elicitation also asks people through the server, but it collects input "through the client" ([elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)). Agent runs are often headless or remote, with nobody at the client. Managed Agents' `user.define_outcome` adds a grader loop ([outcomes](https://platform.claude.com/docs/en/managed-agents/define-outcomes)). That is useful for quality, but it doesn't report what was done.

### `report`: making sure it happens

| Runtime | Enforcement |
|---|---|
| Hosted loop (ours) | The loop won't end without it: if the model stops without calling `report`, the next turn sets `toolChoice` to `report` |
| Local `claude -p` | A `Stop` hook passed with `--settings` checks the local proxy for a report. If there is none, it returns `{"decision":"block","reason":"Call avazal.report"}` once ([hooks](https://code.claude.com/docs/en/hooks)). Hooks don't run in bare mode ([headless](https://code.claude.com/docs/en/headless)), so we don't use `--bare` |
| Managed Agents (Claude harness on a customer key) | There is no stop hook ([reference](https://platform.claude.com/docs/en/managed-agents/reference)). `report` and `ask` are declared as custom tools, and on `session.status_idle` with no report we send one `user.message` nudge |
| `codex exec`, Devin, Cursor, Capy | No hook. One follow-up nudge through `Harness.send` where the vendor accepts messages |

If there is still no report, the fallback is a `Reported { source: "fallback" }` built from the harness's last agent message (or Cursor's `summary`) and any `PullRequest` URLs, with `status` taken from the run state.

### `ask`: how each runtime waits

The server stores every ask in `agent_asks` and appends `Asked`. A person answers in Avazal: **Approve** or **Dismiss**, **Edit** when there is an `action`, or a free-text **Reply**. The answer is appended as `Answered`. How it gets back to the agent depends on the runtime:

| Runtime | Waiting |
|---|---|
| Hosted loop | The tool handler saves the chat with `Chat.exportJson`, marks the run `needs_input` and ends the fiber, so nothing bills while it waits. When the answer arrives, `Chat.fromExport` restores the chat, the answer becomes the tool result and the loop continues |
| Managed Agents | `ask` is a custom tool, so the session idles with `stop_reason: requires_action`, and we reply with `user.custom_tool_result` when the person decides ([events](https://platform.claude.com/docs/en/managed-agents/events-and-streaming)) |
| Local CLI | The MCP call long-polls the proxy for up to 5 minutes. If nobody answers, it returns `{ status: "pending" }`, which tells the agent to `report` `needs_you` and stop. The answer later resumes the same session: `claude -p --resume <session> "<answer>"` ([CLI reference](https://code.claude.com/docs/en/cli-reference)) or `codex exec resume <id> "<answer>"` ([resume](https://upd.dev/openai/codex/raw/commit/80ccec6530ae310a24c6a74bcda5174d8b4a74c9/docs/advanced.md)) |
| Devin, Cursor, Capy | `pending` straight away. The answer is sent as a follow-up through the existing `Harness.send` (`run-control.ts`) |

Asks expire after 24 hours and resolve as `dismissed`. Only the person who started the run or the identity's owner may answer.

### The trust boundary

| Agent | Tools | What Avazal guarantees |
|---|---|---|
| **Hosted** (our loop) | Avazal tools only | Every call goes through `RunGate`. Outward needs an approved ask |
| **Local, Avazal-only** (`claude -p --strict-mcp-config --allowedTools mcp__avazal__…`, `codex exec` with `enabled_tools`) | Avazal tools only, enforced by the CLI flags we pass | Same as hosted |
| **The user's own agent** (local CLI with their own MCPs; Devin, Cursor, Capy; their Managed Agents setup) | Whatever it has | Avazal gates only Avazal tools. Everything else follows that runtime's own permissions. Avazal records and shows what the harness reports, with a plain label: *"@agent used its own tools. Avazal can't approve or undo those actions."* |

**Default for external packets:** only on agents whose tools are Avazal-only, meaning hosted or local Avazal-only. The owner can opt their own agent in per identity, after a confirm that repeats the label above. On a local run, external packets get read tools only, as before.

**`RunGate.call(grant, { callId, tool, input })`** in `apps/server/src/public/run-gate.ts` is the one check, for MCP and the hosted loop alike. The grant is data: `RunGrant { runId, organizationId, place: { conversationId?, threadId? }, tools: OperationName[] }` (`packages/schema/src/public/runs.ts`), built per run from `operationsAt(risk)` plus named tools, so a trigger run's grant is `[...operationsAt("read"), "threads_draft_reply", "runs_report", "runs_ask"]` with no special case in the gate. MCP sessions carry it as the `CurrentRun` service.

1. The tool is unknown, or is `read`/`inApp` and not in `grant.tools` → `ToolNotGranted`. Outward tools are never refused outright; they fall through to step 3.
2. The arguments name another conversation or mail thread → `OutsideRun`.
3. `risk: outward` with no approved, unused ask whose `action` matches `(tool, hash(input))` → `AskFirst` ("Call runs_ask with action {…} and wait for approval"). An edited approval returns the edited input, and the agent calls with that.
4. Otherwise the `RunTools` port runs it as the identity's owner (`apps/server/src/public/delegate.ts`), with the identity's scopes narrowed to its owner's (`narrowScopes`, `agent-identities.md`). InApp handlers may return an `UndoToken`, which the gate records on `StepFinished`.

Each call appends `StepStarted` and `StepFinished` with key `avazal:<callId>`. Adapters skip their own copy of the step for calls to the `avazal` server, so each call appears once, with the gate's richer record. Errors are `Schema.TaggedError` with a message naming the next step, returned as `isError` results, as the [MCP tools spec](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) asks. The gate reads our `risk`, never MCP annotations, which "clients MUST consider … untrusted".

**Risk on the catalog.** `rpc()` (`packages/schema/src/public/rpc.ts`) gains a required `RequiredRisk` annotation (`read | inApp | outward`). `PublicOperation` drops `readOnly` and `reachesPeople`, today a name check on `send` and `reply` that misses `drafts.send` and `events.respond`. The MCP hints in `mcp-server.ts` are derived from `risk`.

## The run thread

### What the adapters capture today (verified)

| Harness | Source | Captured now |
|---|---|---|
| Claude (Managed Agents) | SSE session events | `agent.message` → text; `agent.tool_use`, `agent.mcp_tool_use`, `agent.custom_tool_use` → `StepStarted`; `agent.tool_result`, `agent.mcp_tool_result` → `StepFinished`; `session.status_*` → state (`packages/agents/src/harness/claude/claude-events.ts`) |
| Cursor | Agent stream | `assistant` → text, `tool_call` (name, args, result) → steps, `status`, `done` (`cursor-events.ts`); `prUrl` → `PullRequest` (`cursor.ts`) |
| Devin | Polled session and messages | `status` and `status_detail` → state, `pull_requests` → `PullRequest`, messages (`source`, `message`) → text (`devin-events.ts`). Devin's API exposes no tool steps |
| Capy | Stream frames | Text, steps and `Usage` (`capy/*`) |
| Codex | — | Link mirror only (`HARNESS_INFO.codex.key = null`) |
| Local `claude -p` | `--output-format stream-json` | New: `assistant` and `user` messages with `tool_use` and `tool_result` blocks, and a final `result` with cost ([headless](https://code.claude.com/docs/en/headless)) |
| Local `codex exec` | `--json` | New: `item.completed` → `agent_message` (text), `mcp_tool_call` and `command_execution` (steps); `turn.completed.usage` → `Usage` |

The two local parsers are pure `(line) => readonly Framed[]` functions beside the existing `*-events.ts`.

### Four step kinds, almost all existing events

| Step | Events | Change |
|---|---|---|
| **message** | `TextDelta`, `TextDone`, `UserMessage` | — |
| **tool** (name, short args, result, outcome) | `StepStarted { kind, title, detail }`, `StepOutput`, `StepFinished { outcome, summary }` | `StepFinished` gains optional `risk` and `undo: UndoToken`, set only by `RunGate` |
| **ask** | `Asked`, `Answered` | `Asked` gains optional `detail`, `link` and `action`; `Answered` gains `decision` |
| **report** | `Reported { summary, status, outcomes, source: "agent" \| "fallback" }` | New |

Plus `Undone { stepId, by }` (new), and the existing `StateChanged`, `PullRequest` and `Usage`. `fold.ts` builds the transcript. It folds `PullRequest` URLs into the outcomes when the report omits them, and marks each tool step `undo: available | undone | none`.

### Outcome chips

An outcome renders as one generic chip: favicon, page title (or the agent's `label`) and host. It uses the link route we already have: `apps/server/src/routes/links.ts` serves icons through `LinkMedia`, and titles come from `PageTitles` (`packages/mail/src/services/media/`). Both go through `makePageHtml`, with its public-HTTP guard. An outcome with no URL is plain text. Undo appears only on tool steps whose `StepFinished.undo` is set, meaning Avazal's own effects. External outcomes are links and nothing more.

## Connections

### What exists (verified)

| Concern | Where |
|---|---|
| `agent_credentials` table: `harness`, `label`, `principal`, `hint`, `shared`, `status` (`ok`/`broken`), sealed `secret`, `targets` | `packages/db/src/schema/agents/coding-agents.ts` |
| Sealed per org with row AAD | `SealedCredentials`, `packages/agents/src/repositories/sealed-rows.ts` |
| KMS `GenerateDataKey` envelope, then `aes-256-gcm` from Node `crypto`, with rotation and reseal | `packages/crypto/src/keys/kms-key-provider.ts`, `sealing/envelope.ts`, `rotation/*` |
| Shows only the last 4 characters (`••••` + `key.slice(-4)`); lists select every column but `secret` | `packages/agents/src/repositories/harness-keys.ts` |
| Checked on save: prefix `recognise`, then `client.probe`, before sealing | `harness-keys.ts` `connect`, `services/harnesses.ts` |
| A failing key → marked `broken`, and the run fails | `run-watcher.ts` `onError` |

This is already envelope encryption with a KMS-held key ([AWS KMS data keys](https://docs.aws.amazon.com/kms/latest/developerguide/data-keys.html)), write-only, and validated before storage. **Considered and rejected:** hosted vaults (WorkOS Vault, Nango, Composio, Arcade, Pipedream, Infisical) would duplicate it and add a third party holding keys. Gateways (Vercel AI Gateway, OpenRouter, LiteLLM, Portkey) add a third party in front of every prompt, and some fall back to their own keys by default ([Vercel BYOK](https://vercel.com/docs/ai-gateway/authentication-and-byok/byok)).

### One table, one union, one map

`agent_credentials` is renamed `agent_connections`. `harness` becomes `provider`, and the table gains `kind` (`key | subscription`), `device_id` and `is_default` (partial unique per org). `secret` becomes nullable, and a check makes it required exactly when `kind = 'key'`. Avazal credits are not a row; they are what a run uses when nothing is picked.

```ts
export const Connection = Schema.Union(
  Schema.TaggedStruct("ApiKey", { id: ConnectionId, provider: KeyProvider, label: Schema.String, hint: Schema.String, status: ConnectionStatus, shared: Schema.Boolean, isDefault: Schema.Boolean }),
  Schema.TaggedStruct("Subscription", { id: ConnectionId, cli: LocalCli, account: Schema.String, deviceId: Schema.String, deviceName: Schema.String, status: ConnectionStatus }),
  Schema.TaggedStruct("AvazalCredits", {}),
);

export const PROVIDERS: Readonly<Record<KeyProvider, Provider>> = {
  anthropic: { name: "Anthropic", prefixes: ["sk-ant-"], probe: getJson("https://api.anthropic.com/v1/models", "x-api-key") },
  openai: { name: "OpenAI", prefixes: ["sk-proj-", "sk-"], probe: getJson("https://api.openai.com/v1/models", "authorization") },
  capy: harnessProbe("capy"), cursor: harnessProbe("cursor"), devin: harnessProbe("devin"),
};

export class Connections extends Context.Tag("@avazal/agents/Connections")<Connections, {
  readonly list: (member: Member) => Effect.Effect<readonly Connection[]>;
  readonly connect: (member: Member, input: ConnectKey) => Effect.Effect<Connection, KeyNotRecognised | ConnectionRejected>;
  readonly link: (member: Member, input: LinkCli) => Effect.Effect<Connection>;
  readonly remove: (member: Member, id: ConnectionId) => Effect.Effect<void, ConnectionNotFound>;
  readonly resolve: (owner: Holder, pick: ConnectionPick) => Effect.Effect<Resolved, ConnectionUnavailable>;
}>() {}
```

`recognise` matches the longest prefix, so `sk-ant-` beats `sk-`. `connect` probes and then seals, so a key that fails the probe is never stored. `resolve` is the only place a secret is opened. It runs once at run start and writes `agent_runs.connection_id`, and a broken pick fails `ConnectionUnavailable` with no fallback. Replacing a key is connect then remove. Shared and default keys need `agent: ["manage"]`. `x-api-key` joins `REDACTED_KEYS` (`packages/crypto/src/log-redaction.ts`). The Claude coding harness reads the `anthropic` connection, so one key serves both.

**Never in the agent's reach.** A hosted key is a `Redacted` passed to `AnthropicClient.layer({ apiKey })` or `OpenAiClient.layer({ apiKey })` in the worker, and no tool input schema has a key-like field. A local CLI authenticates itself. The local run key lives only in the desktop proxy's memory, behind `http://127.0.0.1:<port>/mcp/runs/<runId>/<nonce>`, fetched once from `POST /v1/agents/runs/:id/key` (owner only, single use). It is never in argv, a file or the environment.

## Runtimes

| Runtime | Pays | How |
|---|---|---|
| Hosted, default | Avazal key (credits) or a customer's Anthropic or OpenAI key | `AgentLoop` in the worker on `@effect/ai`, which the repo already uses for drafts (`packages/ai/src/services/drafts/draft-model.ts`), plus `@effect/ai-openai@0.41.x` (peers `effect ^3.22`, `@effect/ai ^0.37`, matching what is installed). Bounded at 20 turns and 200 calls |
| Vendor agents | The customer's Capy, Cursor or Devin key, or their Anthropic key for Claude | Existing harness adapters; the packet is the prompt and the Avazal MCP is attached where the vendor supports it |
| Local subscription | The user's own Claude or ChatGPT plan | Desktop spawns the user's own `claude -p` or `codex exec`; owner-started only |

```ts
const SPAWN: Record<LocalCli, (run: LocalRun) => readonly string[]> = {
  "claude-code": (run) => ["claude", "-p", run.packet, "--output-format", "stream-json", "--max-turns", "20",
    "--settings", stopHook(run), ...(run.avazalOnly ? ["--strict-mcp-config", "--allowedTools", ...run.tools.map(mcpName)] : []),
    "--mcp-config", mcpJson(run.url)],
  codex: (run) => ["codex", "exec", run.packet, "--json", "--skip-git-repo-check",
    "-c", `mcp_servers.avazal.url="${run.url}"`, ...(run.avazalOnly ? ["--sandbox", "read-only", "-c", `mcp_servers.avazal.enabled_tools=${toml(run.tools)}`] : [])],
};
```

The flags are documented in the [Claude CLI reference](https://code.claude.com/docs/en/cli-reference) and the [Codex command reference](https://learn.chatgpt.com/docs/developer-commands). `enabled_tools` and `url` are Codex MCP config keys ([Codex MCP](https://mcpnav.dev/learn/add-mcp-server-to-codex/)). Codex has no flag that removes its shell, so for Codex, "Avazal-only" also means `--sandbox read-only`.

### Subscriptions: what the terms allow

**Claude Pro and Max** (current on 2026-11-22, [legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)):

> "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
>
> "…developers may not collect, store, or intermediate Claude.ai credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow."
>
> "Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription…"

**ChatGPT plan (Codex).** Codex supports "Sign in with ChatGPT for subscription access" and API keys, and "Codex cloud requires signing in with ChatGPT" ([auth](https://learn.chatgpt.com/docs/auth)). For automation, "The right way to authenticate automation is with an API key" ([CI/CD](https://learn.chatgpt.com/docs/auth/ci-cd-auth)). Third-party plan use (Sign in with ChatGPT) is "available to selected commercial partners through a limited trial" ([quickstart](https://developers.openai.com/siwc/quickstart)), and its [terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) (effective 2026-11-04) say:

> "Any persistent storage of Authentication Tokens must be local and under the user's control, not in a remote or managed environment."
>
> "Requests must originate from the user's local runtime or a remote runtime only that user controls."
>
> "Another user's activity must not trigger requests to the authenticated user's account."

| | Claude Pro/Max | ChatGPT plan |
|---|---|---|
| Hosted on our servers with their plan | No | No |
| Store or proxy their plan tokens | No | No |
| Desktop spawns their own CLI that they signed into | Yes | Yes |
| Triggered by someone else's message | We apply the ChatGPT rule to both | No |
| Codex cloud tasks | — | Only inside OpenAI's product; our `codex` harness only mirrors links |

So a subscription run starts only when its owner hands something to their own agent. A run started by anyone else can't pick a `Subscription` connection, and the schema enforces it. **Linking** happens in Settings → Agents: the desktop app runs `claude auth status` (JSON; "Exits with code 0 if logged in, 1 if not", [CLI reference](https://code.claude.com/docs/en/cli-reference)) and `codex login status` (exits 0 when logged in, [guide](https://www.simplified.guide/codex/login-status-check)). It shows each CLI it finds as a connected runtime, and **Link** records the CLI, the account label and the device. No token leaves the machine. If the CLI later reports signed out, the connection becomes `broken` and runs fail closed with "Sign in to Codex on Charlie's Mac".

## Runs history

### Stored per run

| Field | Where | New? |
|---|---|---|
| The message and who handed it | `agent_runs.source` (sealed `RunSource`): the existing `ChatThread` for chat and `Object` with the mail thread's `ObjectId` for mail; `requester_user_id` is who handed it. No new variant | — |
| Trigger that started it | `agent_runs.trigger_id`, plaintext and indexed ([`triggers.md`](triggers.md)) | column |
| Agent, where it ran, tool policy | `agent_runs.identity_id`; `runtime` (`hosted \| workspace_key \| local`: on Avazal credits, on a key the workspace connected (hosted loop or vendor harness), or on a linked Mac), `device_id` when `local`, and `own_tools` bool, all set once at run start, with `(organization_id, runtime, created_at)` indexed | columns |
| Connection used | `agent_runs.connection_id` (renamed), plus a `connection_label` snapshot, e.g. "Anthropic ••••a1b2" or "Codex · Charlie's Mac" | rename + column |
| The thread | `agent_run_events` (existing, sealed, append-only) with the four step kinds | events |
| Tool calls, results, undo state | `StepStarted`, `StepFinished { undo }`, `Undone` | fields + event |
| Asks and decisions | `Asked`, `Answered`; live state in `agent_asks` | fields + table |
| Final result | `Reported` | event |
| Status | `agent_runs.state`, with `undone` added to `RunState` (below) | literal |
| Time, cost, duration | `agent_runs.created_at` (existing); `Usage` gains token counts; `agent_runs.cost_micros`, `ended_at` | fields + columns |

### Status and Undo

The designs show four statuses. Each maps to one `RunState`, so the list needs no derived logic:

| Design status | `RunState` | When |
|---|---|---|
| Done | `done` (`review` folds in) | The run ended, with a `Reported` |
| Waiting on ask | `needs_input` | An ask is pending (`Asked` with no `Answered`) |
| Undone | `undone` (new, final) | A person undid the run |
| Failed | `failed` (`cancelled` shows as Failed, with the cause) | Connection, budget or harness failure |

`queued` and `working` show as running. `undone` joins `FINAL_STATES` and `STATE_LABEL` (`describe.ts`). **Undo on a step** reverts one Avazal effect and appends `Undone { stepId, by }`; the run keeps its state, and in the thread that step's Undo button is replaced by "Undone by <name>". **Undo on a run** (`POST /v1/agents/runs/:runId/undo`) reverts every step with `undo: available`, newest first, as one `Effect.forEach` with each step's own `Undone`, then appends `StateChanged { state: "undone" }`. It is offered only on finished runs with at least one available undo. If any revert fails, the run keeps `done` and the failed steps stay `available`, so a retry is safe. Outcomes outside Avazal are never undone; an undone run still lists them as links, with the line *"Links outside Avazal weren't changed."*

### Read API

| Need | Endpoint |
|---|---|
| History list | `GET /v1/agents/runs?source=message&identityId&state&runtime&deviceId&cursor` (`AgentRunsApi.list`, which today takes no parameters, gains a `RunsQuery` URL schema). The runtime filter sends `runtime=hosted`, `runtime=workspace_key`, or `runtime=local&deviceId=<this Mac>` (the desktop app knows its own device id). `RunsQuery` also takes `origin=trigger&triggerId` for trigger History. `RunView` gains `identity`, `runtime`, `device` (name), `ownTools`, `connection`, `message` (sender, excerpt, link), `triggerId`, `report` (summary, status, outcomes), `startedAt`, `costUsd`, `durationMs`, `toolCalls`, `pendingAsks` |
| Run thread | `GET /v1/agents/runs/:runId` → `RunSnapshot`, then live through `/events` and `RunFeed.follow` (unchanged). Each tool step carries `summary` for the collapsed row and its `StepOutput` result (capped at 16 KB per step, sealed like every event) for the expanded row |
| Undo a run | `POST /v1/agents/runs/:runId/undo` |
| Answer an ask | `POST /v1/agents/asks/:id` with `{ decision, text?, input? }`; `GET /v1/agents/asks?status=pending` |
| Undo a step | `POST /v1/agents/runs/:runId/steps/:stepId/undo` |
| Link chip | Existing `routes/links.ts` |
| Connections | `GET/POST/DELETE /v1/agents/connections`, `POST /v1/agents/connections/link` (replaces `/v1/agents/credentials`) |

### What the runs designs read

Paper [p-L-1](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-L-1):

| Design field | Source |
|---|---|
| Agent | `RunView.identity` (name, avatar) |
| Handed-off message | `RunView.message` (sender, excerpt, link to the message) |
| Outcome summary | `RunView.report.summary`, with `report.outcomes` as link chips |
| Status: done, waiting on ask, undone, failed | `RunView.state`, mapped as in [Status and Undo](#status-and-undo) |
| Runtime filter: hosted, workspace key, this Mac | `RunView.runtime` and `device`; `?runtime=&deviceId=` |
| Started, cost, duration | `startedAt`, `costUsd`, `durationMs` |
| Step: message | `TextDone` and `UserMessage` |
| Step: tool call, expandable | `StepStarted` (name, short args), `StepFinished.summary` collapsed, `StepOutput` expanded, `undo` state |
| Step: ask | `Asked` and `Answered` (question, detail, link, decision, answer) |
| Step: report | `Reported` (summary, status, outcomes) |

The web app reads these through `apps/web/src/agents/agents-api.ts` and `agents-queries.ts`, and renders with `run-sections.ts` and `use-run-transcript.ts`.

## Effect

Effect `3.22.3`. Each service is a `Context.Tag` with a `*Live` layer, uses `Effect.fn("Service.method")` spans (ids only, never inputs, keys or prompts), `Clock` and Schema-derived types (`.agents/skills/effect/SKILL.md`).

| Concern | Service | Package |
|---|---|---|
| Keys and links | `Connections` (replaces `HarnessKeys`) | `packages/agents/src/connections/` |
| Gate | `RunGate` | `apps/server/src/public/` |
| Asks | `Asks.create`, `decide`, `expire` | `packages/agents/src/services/asks.ts` |
| Hosted runtime | `AgentLoop.run(runId, packet, grant)` | `packages/agents/src/loop/` |
| Start from a message | `MessageRuns.start(member, message, pick, prompt, origin)`: from a person's click or mention, or from `TriggerDispatch` with `origin` set; build the packet (with `threadQuote`, moved from `apps/web/src/agents/message-quote.ts`), pick a connection, insert the run, then fork `AgentLoop`, start a vendor harness, or queue for the desktop. Triggers PR T3 builds it with the vendor branch; PR 4 adds the hosted branch | `packages/agents/src/services/message-runs.ts` |
| Run record and feed | `RunStore`, `RunFeed` (existing) | `packages/agents/src/` |

```ts
export class Asks extends Context.Tag("@avazal/agents/Asks")<Asks, {
  readonly create: (run: AgentRunId, input: AskInput) => Effect.Effect<AskId>;
  readonly decide: (member: Member, id: AskId, answer: AskAnswer) => Effect.Effect<void, AskNotFound | AskExpired | NotApprover>;
  readonly unlocks: (run: AgentRunId, tool: OperationName, input: unknown) => Effect.Effect<boolean>;
}>() {}

export const AgentRunsLive = Layer.mergeAll(MessageRunsLive, AgentLoopLive).pipe(Layer.provide(Layer.mergeAll(ConnectionsLive, AsksLive)));
```

**Errors:** `KeyNotRecognised`, `ConnectionRejected`, `ConnectionUnavailable`, `ConnectionNotFound`, `ToolNotGranted`, `OutsideRun`, `AskFirst`, `AskNotFound`, `AskExpired`, `NotApprover`, `NotUndoable`, `BudgetExceeded`.

**Limits** come from `Config`: 20 runs per identity per day, $1 per run, 20 turns and 200 tool calls, 5 concurrent hosted runs per org, local run keys that last 2 hours, and asks that expire after 24 hours. A customer key's monthly cap lives in their provider account.

## Storage

Migrations start after `0099`.

PRs ship in parallel, so each takes the next free number when it merges; the numbers below are the order they were planned in.

| Migration | Change |
|---|---|
| 0100 (shipped, PR 2) | `agent_asks`: `id`, `organization_id`, `run_id`, sealed `question`, sealed `action`, `action_hash`, `status` (`pending\|approved\|edited\|dismissed\|replied\|expired`), sealed `answer`, `used_at`, `decided_by`, `decided_at`, `expires_at`, `created_at`; indexed `(organization_id, status, expires_at)` and `run_id`. Also adds `undone` to `agent_runs_state_check` |
| next (PR 1) | `agent_credentials` → `agent_connections` (above). On `agent_runs`: `credential_id` → `connection_id`, plus `identity_id`, `runtime`, `device_id`, `own_tools`, `connection_label`, `cost_micros`, `ended_at`, the `(organization_id, runtime, created_at)` index |
| 0102 (shipped, PR 3) | `ambient_labels`, `ambient_feedback` (with `trigger_id`), `trigger_matches` (`ambient.md`) |
| 0103 (shipped, PR 7) | `brain_links`, `ambient_receipts` (`ambient.md`). `ambient_due` waits for durable waits (A7) and takes the next free number then |
| 0101 (shipped, triggers T2) | `triggers`, `agent_runs.trigger_id` ([`triggers.md`](triggers.md)); `ambient_feedback.trigger_id` follows `ambient_feedback` |

## Tests that hold the line

| Rule | Test |
|---|---|
| Key never returned; only the last 4 characters; validated before storage | `packages/agents/tests/connections.integration.test.ts` |
| No silent fallback | Customer key 401 → run `failed`, connection `broken`, no call on another key |
| Outward needs an approved ask | Outward under a grant with no ask → `AskFirst`; with an approved matching ask → runs once; reused → `AskFirst` (`apps/server/tests/agents/run-gate.test.ts`) |
| Confinement | Another conversation → `OutsideRun`; unlisted tool → `ToolNotGranted` |
| Report always present | Hosted loop forces `report`; every adapter's fixture without one yields `Reported { source: "fallback" }` |
| Ask round trip per runtime | Hosted resume from export; local pending → resume; vendor → `Harness.send` |
| One step per Avazal call | Adapters drop `avazal` server steps; the gate's step remains |
| Undo only for Avazal effects | Apply → undo → state equals before; external steps have no `undo` (`packages/ambient/tests/ambient-effects.integration.test.ts`, `apps/server/tests/agents/ambient-tools.test.ts`) |
| Run undo | Undo a run with two effects → both `Undone`, state `undone`; one revert fails → state stays `done`, retry finishes it |
| Runtime filter | `runtime` and `deviceId` return only matching rows; another member's device id returns nothing |
| Subscriptions owner-only | Another member's hand-off can't pick `Subscription` → `NotApprover` |
| Ambient never starts runs | Classifying, linking and matching the labelled set with no enabled trigger creates no `agent_runs` row (`ambient.md` R12; `packages/ai/tests/ambient/brain-links.integration.test.ts`) |
| Trigger guardrails | Caps, one run per thread, never backfill, read only + drafts, shared key + admin, pause and notify once ([`triggers.md`](triggers.md) → Guardrails as code) |
| External packets | Default refuses an own-tools agent; local external → read tools only |

## Delivery

Each PR runs the `CLAUDE.md` checks and owns only its paths. PRs 1, 2 and 3 can run in parallel; 5 and 6 can run in parallel after 4. The ambient track (3, 7, 8) never depends on the agent track (1, 4, 5, 6). Triggers (T1 to T5) join both tracks; their order and dependencies are in the ship plan below.

| PR | Owns | Depends on | Acceptance |
|---|---|---|---|
| **1 Connections** | Migration 0100 (connections part), `packages/db/src/schema/agents/coding-agents.ts`, `packages/schema/src/agents/connections/**`, `packages/agents/src/connections/**` (replacing `harness-keys.ts` and its call sites), `log-redaction.ts`, `apps/server/src/routes/agents/connections*`, `apps/web/src/components/settings/agents/**` | — | Add an Anthropic or OpenAI key, see the last 4 characters, a bad key is refused; screenshots |
| **2 Run contract** (shipped) | `packages/schema/src/public/**` (`risk` on every operation, `runs_report`, `runs_ask`; `tasks.create`, `reminders.set`, `notices.send`, `links.add` and the `RunEffects` reverts behind their undo move to the ambient PR that adds their tables), `apps/server/src/public/**` (`RunGate`, handlers, MCP hints), migration 0100 (`agent_asks`), `packages/agents/src/services/asks.ts`, ask and undo routes, `packages/schema/src/agents/runs/{events,fold,describe}.ts` (`Reported`, `Undone`, the `undone` state, field additions) | — | Gate tests; fold tests for the four step kinds and both undo paths |
| **3 Classify** (built) | As `ambient.md` A1: `packages/ai/src/services/ambient/**`, `ai-queue.ts`, `message-arrivals.ts`, the `ingest.ts` and `classify.ts` hooks, migration 0102 (labels, feedback) | — | `ambient.md` R1 and R5; p95 under 5s |
| **4 Hosted runs and history API** | `packages/agents/src/loop/**` (`AgentLoop`), `MessageRuns`, `@effect/ai-openai`, `agent_runs` columns, `run.ts`, `runs-api.ts`, the `Billing` `agent_runs` feature | 1, 2 | A person hands a Slack message to an agent: a fake-model run creates a task, an ask round trip and a `Reported`, on Avazal, Anthropic and OpenAI; the list filters by `runtime` and `deviceId` |
| **5 Run thread UI** | `apps/web/src/agents/**`, `apps/web/src/components/agents/**` (the history list with its runtime filter and four statuses, the four step kinds with expandable tool results, outcome chips, ask card, step and run undo, own-tools label), built to Paper [p-L-1](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-L-1) | 4 | `/dev/chat` light and dark screenshots; no layout shift |
| **6 Local and vendor runs** | `apps/desktop/src/main/mcp/**` (CLI status, link, claim, `SPAWN`, stop hook, resume), the `stream-json` and `codex --json` parsers, `POST /v1/agents/runs/:id/key`, run-key refinement in `packages/auth/src/agents/**`, adapter changes in `packages/agents/src/harness/**` (custom `report` and `ask` for Claude, nudges, dropping `avazal` steps) | 1, 2, 4 | VM desktop lane: link both CLIs; owner click runs; the key is absent from argv, files and env; Avazal-only flags hold; ask resumes the session |
| **7 Brain and effects** (built) | `packages/ambient/**` (`BrainLinks`, `AmbientEffects`, `AmbientState`, pure domain), `SameThing` and the link questions in `packages/ai/src/{domain,services}/ambient/**`, migration 0103, the in-app tool handlers, `apps/server/src/routes/ambient/**` | 2, 3 | `ambient.md` R1, R5, R7, R9 and R12; per-basis link fixtures; the link set in shadow on the dev page |
| **8 Ambient surfaces** (pill built with T5c; Done for you and Settings → Ambient next) | The one pill under a message with × Undo on hover (triggers PR T5 adds its run state), Done for you with Undo, Settings → Ambient, in `apps/web/src/**/ambient/**`, built to Paper [p-O-9](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-O-9) | 7 | `/dev/chat` light and dark screenshots; no layout shift; no chat message is ever posted |

## Ship plan: Triggers

The full plan is [`triggers.md`](triggers.md): a trigger is a rule a person writes that sends a matching classified message to one agent with a prompt. It reuses this contract end to end: a trigger run is an ordinary `agent_runs` row with a `trigger_id`, started by `MessageRuns.start`, confined by `RunGate` to read tools plus drafts, and shown through the existing runs history and run thread.

| PR | Ships | Depends on |
|---|---|---|
| T1 | Shared table toolbar in `packages/ui`; Todo moved onto it with no visual change | — |
| T2 | `Filter` moved to `packages/schema/src/filters/`, trigger schema, `TriggerStore`, pure matcher, `Triggers` CRUD and past matches | 3 (labels) |
| T3 | `TriggerDispatch`, `MessageRuns.start` (vendor branch), `agent_runs.trigger_id`, guardrails, pause and notify | T2, 2, 7 |
| T4 | Settings → Triggers: list, editor, past matches, templates | T1, T2 |
| T5 | History, the run state on the one ambient pill, paused rows | T3, T4, 8 |

## Open questions

| Question | Recommended default |
|---|---|
| Avazal credits on our Anthropic key | Commercial API use, like drafts. Confirm resale as credits in writing before PR 4 ships |
| Default hosted model | Sonnet 5.5 on Anthropic keys, `gpt-6.1-sol` on OpenAI keys. The identity may override |
| Sign in with ChatGPT for hosted plan use | Not now: it is partner-only and forbids remote token storage |
| Should the own-tools label also show on runs that stayed inside Avazal tools? | No. It shows only when the transcript has a step outside `avazal` |
| Is `contacts.update` local only? | Treat it as outward until proven otherwise |
