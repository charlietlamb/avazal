# Ambient backend

Status: proposed, 2026-11-22. Nothing here is built. This replaces the first version of this plan (PR #549) with a smaller one. It covers how agents get model access (connections), where they run (runtimes), what they can do (MCP tools), what we keep about each run (runs history), the Effect services and the PR plan. Product rationale, taxonomy, restraint rules and rollout gates stay in [`ambient.md`](ambient.md).

## Decisions

1. **One `connections` concept, kept in the repo.** A connection is an API key for a provider, a linked local subscription, or Avazal credits. It grows out of the existing encrypted `agent_credentials` table and `HarnessKeys` service. We add no vault and no gateway.
2. **One encryption path.** Keys use the existing `sealed()` cells: KMS envelope encryption with AES-256-GCM. They are shown only by their last 4 characters and checked on save. No new crypto code.
3. **One validate-on-save map.** Each provider has a prefix and a probe in a single `PROVIDERS` record. There is no class per provider.
4. **Hosted runs are our own agent loop.** It uses `@effect/ai`, which the repo already runs for drafts, and works on an Anthropic or OpenAI key. Tools are called in-process through the same catalog and gate that `/mcp` serves. So hosted runs need no Managed Agents vault, no Agent SDK worker and no run key.
5. **Subscriptions run only locally.** The desktop app spawns the user's own, unmodified `claude` or `codex` CLI, which they signed into themselves. Avazal never reads, stores or forwards subscription tokens. Only the owner can start such a run, never another person's message (see "Subscriptions").
6. **MCP-first, deterministic tools.** The model works out intent from the message and acts only through typed catalog operations. Each operation declares `risk: read | inApp | outward`. Outward calls become proposals.
7. **Fail closed.** If the chosen connection fails, the run fails with the reason. We never retry on another key or on Avazal's key.
8. **Runs history reuses the run model.** Tool calls, undo and proposals become new `RunEvent` members in `agent_run_events`. The existing `AgentRunsApi` and `RunFeed` serve them. We add no receipts table and no audit table.

## Connections

### What exists today (verified)

| Concern | Where |
|---|---|
| Table `agent_credentials`: `harness`, `label`, `principal`, `hint`, `shared`, `status` (`ok`/`broken`), `secret` sealed, `targets` | `packages/db/src/schema/agents/coding-agents.ts` |
| Sealed with org scope, AAD per row | `SealedCredentials` in `packages/agents/src/repositories/sealed-rows.ts` |
| Envelope: KMS `GenerateDataKey` wraps a data key, then Node `crypto` `aes-256-gcm` encrypts the cell; key rotation and reseal | `packages/crypto/src/keys/kms-key-provider.ts`, `sealing/envelope.ts`, `rotation/*` |
| Last 4 only: `hint = ••••` + `key.slice(-4)`; `list` selects every column except `secret` | `packages/agents/src/repositories/harness-keys.ts` |
| Checked on save: `recognise(key)` by prefix, then `client.probe` before sealing | `harness-keys.ts` `connect`, `packages/agents/src/services/harnesses.ts` |
| In memory as `Redacted` | `Harness.connect(key: Redacted)` in `packages/agents/src/harness/harness.ts` |
| A failing key is marked `broken` and the run fails | `run-watcher.ts` `onError` |
| API `GET/POST/DELETE /v1/agents/credentials` returning `CredentialView` (no secret) | `packages/schema/src/agents/runs/credentials-api.ts` |

This is already the best-practice baseline: envelope encryption with a KMS-held key encryption key ([AWS KMS data keys](https://docs.aws.amazon.com/kms/latest/developerguide/data-keys.html)), write-only secrets, validation before storage and fail-closed use. The plan widens it rather than replacing it.

**Considered and rejected.** Hosted credential vaults (WorkOS Vault, Nango, Composio, Arcade, Pipedream Connect, Infisical) would duplicate the envelope encryption we already have, and they add a third party that holds the keys. Model gateways (Vercel AI Gateway, OpenRouter, LiteLLM, Portkey) put a third party in front of every prompt. Some also fall back to their own keys by default: Vercel's BYOK "will retry the query with Vercel's provider keys" ([docs](https://vercel.com/docs/ai-gateway/authentication-and-byok/byok)), and OpenRouter charges 5% above an allowance ([BYOK](https://openrouter.ai/docs/guides/overview/auth/byok)). Neither removes code we would otherwise write. The AWS Encryption SDK would only replace `envelope.ts`, which already works and is tested.

### The model

The table is renamed `agent_credentials` → `agent_connections` and keeps every existing column. Three changes:

| Column | Change |
|---|---|
| `kind` | new, `key \| subscription` |
| `provider` | replaces `harness`: `anthropic \| openai \| capy \| cursor \| devin` for keys, `claude-code \| codex` for subscriptions |
| `secret` | becomes nullable; it is null for `subscription` (we hold no token) |
| `device_id` | new, nullable. The desktop install that reported a subscription |
| `is_default` | new. One default key per org (partial unique on org where `is_default`) |

Avazal credits are not a row. They are what a run uses when nothing else is chosen.

```ts
// packages/schema/src/agents/connections/connection.ts
export const KeyProvider = Schema.Literal("anthropic", "openai", "capy", "cursor", "devin");
export const LocalCli = Schema.Literal("claude-code", "codex");
export const ConnectionStatus = Schema.Literal("ok", "broken");

export const Connection = Schema.Union(
  Schema.TaggedStruct("ApiKey", {
    id: ConnectionId, provider: KeyProvider, label: Schema.String,
    hint: Schema.String, status: ConnectionStatus, shared: Schema.Boolean, isDefault: Schema.Boolean,
  }),
  Schema.TaggedStruct("Subscription", {
    id: ConnectionId, cli: LocalCli, account: Schema.String,
    deviceId: Schema.String, deviceName: Schema.String, status: ConnectionStatus,
  }),
  Schema.TaggedStruct("AvazalCredits", {}),
);
export type Connection = typeof Connection.Type;

export const ConnectKey = Schema.Struct({
  key: Schema.Trim.pipe(Schema.minLength(8), Schema.maxLength(512)),
  shared: Schema.Boolean,
});
export const LinkCli = Schema.Struct({
  cli: LocalCli, account: Schema.String, deviceId: Schema.String, deviceName: Schema.String,
});
```

`CredentialView` and the harness-specific `ConnectCredential` are replaced by `Connection` and `ConnectKey`. The `Connection` union is the only shape the UI and API see.

### Providers: one record

```ts
// packages/agents/src/connections/providers.ts
interface Provider {
  readonly name: string;
  readonly prefixes: readonly [string, ...string[]];
  readonly help: string;
  readonly probe: (key: Redacted.Redacted<string>) => Effect.Effect<Probe, HarnessError, HttpClient.HttpClient>;
}

export const PROVIDERS: Readonly<Record<KeyProvider, Provider>> = {
  anthropic: { name: "Anthropic", prefixes: ["sk-ant-"], help: "https://platform.claude.com/settings/keys", probe: getJson("https://api.anthropic.com/v1/models", "x-api-key") },
  openai: { name: "OpenAI", prefixes: ["sk-proj-", "sk-"], help: "https://platform.openai.com/api-keys", probe: getJson("https://api.openai.com/v1/models", "authorization") },
  capy: harnessProbe("capy"), cursor: harnessProbe("cursor"), devin: harnessProbe("devin"),
};

export const recognise = (key: string) => longestPrefixMatch(PROVIDERS, key);
```

`recognise` matches on the longest prefix, so `sk-ant-` wins over `sk-`. The coding harnesses keep their existing probe (`Harness.connect(key).probe`). The Claude harness reads the `anthropic` connection, so one Anthropic key serves both Claude coding runs and ambient runs. HTTP errors map to the messages users already see: 401 → "Key not recognised", 402/`insufficient_quota` → "Add credit to this account". `HARNESS_INFO.key` in `packages/schema/src/agents/runs/catalog.ts` loses its `prefixes` and `help`, because `PROVIDERS` owns them.

### The service

`Connections` replaces `HarnessKeys`: same file family and same sealed-table code, renamed and widened.

```ts
export class Connections extends Context.Tag("@avazal/agents/Connections")<Connections, {
  readonly list: (member: Member) => Effect.Effect<readonly Connection[]>;
  readonly connect: (member: Member, input: ConnectKey) => Effect.Effect<Connection, KeyNotRecognised | ConnectionRejected>;
  readonly link: (member: Member, input: LinkCli) => Effect.Effect<Connection>;
  readonly setDefault: (member: Member, id: ConnectionId) => Effect.Effect<void, ConnectionNotFound | NotAdmin>;
  readonly remove: (member: Member, id: ConnectionId) => Effect.Effect<void, ConnectionNotFound>;
  readonly resolve: (owner: Holder, pick: ConnectionPick) => Effect.Effect<Resolved, ConnectionUnavailable>;
  readonly mark: (id: ConnectionId, status: ConnectionStatus) => Effect.Effect<void>;
}>() {}

export type Resolved =
  | { readonly _tag: "Key"; readonly connection: Connection; readonly provider: KeyProvider; readonly secret: Redacted.Redacted<string> }
  | { readonly _tag: "Local"; readonly connection: Connection }
  | { readonly _tag: "Avazal" };
```

- **`connect`**: `recognise`, then `PROVIDERS[p].probe`, then `sealed.seal` and insert. A key that fails the probe is never stored.
- **`resolve`**: the only place a secret is opened. It runs once at run start, and the result is written to `agent_runs.connection_id`. It is never resolved again. A `broken` or missing pick fails `ConnectionUnavailable`. It never falls back to the org default or to Avazal.
- **Replacing a key** is `connect` and then `remove`. Live runs keep their row until they finish (`on delete set null` already exists). No rotation state machine.
- **Who may set it**: shared and default keys need `agent: ["manage"]` (admins and owners, `packages/schema/src/access/org-permissions.ts`). Any member may add a personal key or link their own CLI.
- **Redaction**: `REDACTED_KEYS` already covers `apiKey`, `authorization` and `headers` (`packages/crypto/src/log-redaction.ts`). We add `x-api-key`. `@effect/ai-anthropic` also adds `x-api-key` to `Headers.currentRedactedNames` itself (`AnthropicClient.ts`).

**Never in the agent's reach.** For a hosted run, the key is a `Redacted` passed to `AnthropicClient.layer({ apiKey })` or `OpenAiClient.layer({ apiKey })` in our worker. Nothing the model calls can read it, and no tool input schema has a key-like field (tested). For a local run, the CLI authenticates itself. The only Avazal credential is a run key, which the desktop proxy keeps in memory (see "Local").

## Runtimes

| Runtime | Pays | How | Who can trigger |
|---|---|---|---|
| **Hosted on Avazal credits** (default) | Avazal key, billed as credits | `AgentLoop` in the worker with `AnthropicLanguageModel` | Any rule |
| **Hosted on a customer key** | Customer's Anthropic or OpenAI key | Same `AgentLoop`, with `OpenAiLanguageModel` for OpenAI | Any rule |
| **Local on a subscription** | The user's own Claude or ChatGPT plan | Desktop spawns the user's own `claude -p` or `codex exec` against the local MCP proxy | Only the owner, by clicking a suggestion (below) |

### Hosted: one loop, any key

```ts
export class AgentLoop extends Context.Tag("@avazal/ambient/AgentLoop")<AgentLoop, {
  readonly run: (run: AgentRunId, packet: HandOffPacket, grant: RunGrant) => Effect.Effect<RunOutcome, LoopFailed, LanguageModel.LanguageModel>;
}>() {}
```

- **The model layer** comes from `Resolved`. `Key/anthropic` and `Avazal` use `AnthropicLanguageModel.model(id)` on `AnthropicClient.layer({ apiKey })`. `Key/openai` uses `@effect/ai-openai`'s `OpenAiLanguageModel` (add `@effect/ai-openai@0.41.x`, whose peers are `effect ^3.22`, `@effect/ai ^0.37` and `@effect/platform ^0.97`, the versions installed today).
- **Tools** are an `@effect/ai` `Toolkit` built from the public catalog entries in `grant.tools`. Each handler calls the same `RunGate.call(grant, operation, input)` that `/mcp` uses, which calls `delegate` (`apps/server/src/public/delegate.ts`). One gate, one implementation, whichever runtime is in use.
- **The loop** is bounded: `Chat.generateText({ toolkit })` repeats until there are no tool calls, with at most 20 turns and 200 calls. Every call appends a `ToolCalled` event, and `Usage` settles cost.
- **No run key for hosted runs.** The grant lives in the fiber, not in a bearer token, so the vault-per-run design, the Managed Agents ambient agent and the Agent SDK worker are all cut.
- **Billing on Avazal's key** is plain API use under Anthropic's Commercial Terms, the same as drafts today (`packages/ai/src/services/drafts/draft-model.ts`). It reports a new `agent_runs` `UsageFeature` through `Billing.track`. The Claude Code terms quoted below govern Claude Code and the Agent SDK, which hosted runs no longer use. We still confirm credits resale with Anthropic before A5.

### Subscriptions: what the terms allow

**Claude (Pro, Max) — current as of 2026-11-22** ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)):

> "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
>
> "Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow."
>
> "Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription…"

So a hosted run on a Claude plan is out. Proxying or storing plan tokens is out. Spawning the user's own unmodified `claude`, signed in by them on their own machine, is allowed.

**ChatGPT plan with Codex.** Codex supports "Sign in with ChatGPT for subscription access" and "Sign in with an API key for usage-based access", and "Codex cloud requires signing in with ChatGPT" ([Codex auth](https://learn.chatgpt.com/docs/auth)). For automation, "The right way to authenticate automation is with an API key" ([CI/CD auth](https://learn.chatgpt.com/docs/auth/ci-cd-auth)). Codex access tokens are for "trusted non-interactive local workflows" on Business and Enterprise ([access tokens](https://learn.chatgpt.com/docs/enterprise/access-tokens)).

The third-party route, Sign in with ChatGPT, is "currently available to selected commercial partners through a limited trial" ([quickstart](https://developers.openai.com/siwc/quickstart)). Its terms ([SIWC terms](https://openai.com/policies/sign-in-with-chatgpt-terms/), effective 2026-11-04) say:

> "Any persistent storage of Authentication Tokens must be local and under the user's control, not in a remote or managed environment."
>
> "Requests must originate from the user's local runtime or a remote runtime only that user controls."
>
> "Another user's activity must not trigger requests to the authenticated user's account."
>
> "Users must be able to use their ChatGPT plan through SIWC without paying you or upgrading to a paid version of your application."

| | Claude Pro/Max | ChatGPT plan (Codex) |
|---|---|---|
| Hosted on our servers with the user's plan | **No** | **No.** Tokens may not be stored remotely, and SIWC is partner-only |
| Store or proxy plan tokens | **No** | **No** |
| Desktop spawns the user's own CLI that they signed into | **Yes** | **Yes** (`codex login` is OpenAI's own flow) |
| Triggered by someone else's message | Not addressed. We apply the Codex rule to both | **No** ("another user's activity must not trigger") |
| Codex cloud tasks | — | Only in OpenAI's product, under the user's own ChatGPT sign-in. Our existing `codex` harness only mirrors links (`HARNESS_INFO.codex.key = null`) |
| Charge for using their plan | No | No |

So a subscription run starts only when the owner clicks **Hand to @agent** on a suggestion chip, or runs it from the composer. Rules in `auto` mode, and team rules, never pick a `Subscription` connection. The schema enforces this: `Rule.then.connection` excludes `Subscription` when `mode = auto`. A linked subscription has no meter on our side and is free to the user.

### Linking a subscription

In Settings → Agents, the desktop app shows each local CLI it finds with its sign-in state. It runs `claude auth status`, which prints JSON and "Exits with code 0 if logged in, 1 if not", with `authMethod` such as `claude.ai` or `api_key` ([CLI reference](https://code.claude.com/docs/en/cli-reference)). It also runs `codex login status`, which exits 0 when logged in ([guide](https://www.simplified.guide/codex/login-status-check)). **Link** calls `Connections.link` with the CLI, the account label the CLI printed, and the device. No token leaves the machine, and the app never runs `login` for the user. If the CLI later reports signed out, the desktop app marks the connection `broken`, and the next run fails closed with "Sign in to Codex on Charlie's Mac".

### Local: one spawn table

`apps/desktop/src/main/mcp/` already detects `claude-code`, `codex` and `cursor` (`LocalAgent` in `packages/schema/src/desktop/local-mcp.ts`) and proxies `/mcp`. Local runs add a claim, a run key and one argv table:

```ts
const SPAWN: Record<LocalCli, (run: LocalRun) => readonly string[]> = {
  "claude-code": (run) => ["claude", "-p", run.packet, "--strict-mcp-config",
    "--mcp-config", mcpJson(run.url), "--allowedTools", ...run.tools.map((t) => `mcp__avazal__${t}`),
    "--max-turns", "20", "--output-format", "stream-json"],
  codex: (run) => ["codex", "exec", run.packet, "--json", "--ephemeral", "--sandbox", "read-only",
    "--skip-git-repo-check", "-c", `mcp_servers.avazal.url="${run.url}"`,
    "-c", `mcp_servers.avazal.enabled_tools=${tomlArray(run.tools)}`],
};
```

The Claude flags are in the [CLI reference](https://code.claude.com/docs/en/cli-reference). The Codex `exec` flags are in the [command reference](https://learn.chatgpt.com/docs/developer-commands), and `mcp_servers.<name>.url` and `enabled_tools` are documented config keys ([Codex MCP](https://mcpnav.dev/learn/add-mcp-server-to-codex/)). Codex has no flag that removes its shell tool, so `--sandbox read-only` and `--ephemeral` bound it. Local packets with `trust: external` get read tools only on both CLIs.

`run.url` is `http://127.0.0.1:<port>/mcp/runs/<runId>/<nonce>`. The proxy maps it to the run key, which it fetched once from `POST /v1/agents/runs/:id/key` (cookie auth, owner only, single use) and holds in memory. The key is never in argv, a file or the environment. `stream-json` and `--json` lines map to `RunEvent`s through one parser per CLI.

**Run key.** This is a Better Auth API key minted through `AgentCredentials.create` (`packages/auth/src/agents/agent-credentials.ts`) with metadata `RunGrant`. `IdentityRefinementLive` sets `Agent.run = RunGrant` and returns 401 once the run is final or past `until` (2 hours). Hosted runs never mint one.

## MCP-first tools

**Pattern.** A deterministic trigger fires, the model reads the message and decides what it asks for, and it can act only through a few typed tools. The server enforces the limits ([building effective agents](https://www.anthropic.com/research/building-effective-agents)). Tool design follows [Writing effective tools for agents](https://www.anthropic.com/research/writing-tools-for-agents): "a few thoughtful tools targeting specific high-impact workflows", namespaced, returning meaningful context. The [MCP tools spec (2025-11-25)](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) adds four rules: servers "MUST: Validate all tool inputs"; with an `outputSchema` they "MUST provide structured results that conform to this schema"; execution errors go in the result with `isError` so models can "self-correct"; and "clients MUST consider tool annotations to be untrusted". Hosted tool definitions set `strict: true`, so inputs always match the schema ([strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use)).

**Risk on the catalog.** `rpc()` in `packages/schema/src/public/rpc.ts` gains a required `RequiredRisk` annotation beside `RequiredScope`. `PublicOperation` drops `readOnly` and `reachesPeople` (today a name check on `send` and `reply`, which misses `drafts.send`, `events.respond` and others) and gains `risk`. The MCP hints in `mcp-server.ts` `describeTool` are derived from it. The gate reads `risk`, never a hint.

```ts
export const Risk = Schema.Literal("read", "inApp", "outward");
export const Proposed = Schema.TaggedStruct("Proposed", { proposalId: ProposalId, expiresAt: Schema.DateTimeUtc });
```

**The ambient toolset.** Fourteen tools are granted by default, and a rule may narrow them. All 33 catalog operations keep a risk, but a run sees only its grant.

| Risk | Tools | Result |
|---|---|---|
| read | `messages.list`, `messages.replies`, `messages.search`, `threads.get`, `contacts.search` | Data |
| inApp | `tasks.create`, `reminders.set`, `notices.send` (template and ids, no free text), `drafts.create` | Applied at once, undoable |
| outward | `messages.send`, `threads.reply`, `drafts.send`, `issues.create` | `Proposed`; a person approves |

There are only four new operations (`tasks.create`, `reminders.set`, `notices.send`, `issues.create`) in `packages/schema/src/public/ambient.ts`, under scopes `tasks:write`, `ambient:write` and `issues:write`. Undo, approval, classification reads and run reads are **not** tools. They are dashboard actions taken by people.

**`RunGate.call`**, in `apps/server/src/public/run-gate.ts`, is the one check for both runtimes:

1. The tool is not in `grant.tools` → `ToolNotGranted`.
2. Arguments name another conversation or mail thread → `OutsideRun` (reads too).
3. `trust: external` on a local run, and the tool is not `read` → `ToolNotGranted`.
4. `risk: outward` → insert into `agent_proposals` and return `Proposed`. The handler is not called.
5. Otherwise `delegate` runs it as the identity's owner. inApp handlers return `{ result, undo: Option<UndoToken> }`, where the undo token is the inverse operation and its arguments.

Each outcome appends one `ToolCalled` event. Errors are `Schema.TaggedError` with a message that names the next step, returned as `isError` results.

**Proposals.** `agent_proposals` stores `id`, `run_id`, `operation`, sealed `args`, `status` (`pending|approved|dismissed|expired`), `decided_by`, `decided_at` and `expires_at` (24h). Approve replays the operation through `delegate` as the approver, and may take edited arguments. Only the identity's owner or the rule's audience may approve.

## Runs history

### What's stored per run

Nothing new is stored outside `agent_runs` and `agent_run_events`, except proposals.

| Field | Where | New? |
|---|---|---|
| Trigger message, rule, hand-off | `agent_runs.source` (sealed `RunSource`) gains `Ambient { message: MessageRef, ruleId, handOffId, excerpt }` | variant |
| Agent | `agent_runs.identity_id` | column |
| Connection used | `agent_runs.connection_id` (renamed from `credential_id`), plus a `connection_label` snapshot such as "Anthropic ••••a1b2" or "Codex · Charlie's Mac" so history survives removal | rename + column |
| Runtime | `agent_runs.runtime` `hosted \| local` | column |
| Each tool call, its result and undo state | `ToolCalled` and `Undone` events | events |
| Proposals and outcomes | `ToolCalled { outcome: Proposed }` plus `ProposalDecided` events; the live row in `agent_proposals` | events + table |
| Cost | `Usage` gains `inputTokens` and `outputTokens`; `agent_runs.cost_micros` is summed when it settles | field + column |
| Duration | `agent_runs.created_at` → `ended_at` (set on the final `StateChanged`) | column |

```ts
export const ToolCalled = Schema.TaggedStruct("ToolCalled", {
  callId: Schema.String, tool: OperationName, risk: Risk, title: Schema.String,
  input: Schema.Unknown,
  outcome: Schema.Union(
    Schema.TaggedStruct("Applied", { summary: Schema.String, target: Schema.optional(ObjectRef), undo: Schema.optional(UndoToken) }),
    Schema.TaggedStruct("Read", { summary: Schema.String }),
    Schema.TaggedStruct("Proposed", { proposalId: ProposalId, expiresAt: Schema.DateTimeUtc }),
    Schema.TaggedStruct("Denied", { reason: Schema.String }),
    Schema.TaggedStruct("Failed", { message: Schema.String }),
  ),
});
export const Undone = Schema.TaggedStruct("Undone", { callId: Schema.String, by: Schema.String });
export const ProposalDecided = Schema.TaggedStruct("ProposalDecided", {
  proposalId: ProposalId, decision: Schema.Literal("approved", "dismissed", "expired"), by: Schema.NullOr(Schema.String),
});
```

These join the `RunEvent` union in `packages/schema/src/agents/runs/events.ts`. Events stay sealed (`SealedRunEvents`) and append-only. `fold.ts` folds them into a `Calls` transcript part, so each call shows its current undo state (`available`, `undone by X`, `not undoable`) and proposal state.

### Read API

| Need | Endpoint | Change |
|---|---|---|
| History list | `GET /v1/agents/runs?source=ambient&identityId&state&cursor` (`AgentRunsApi.list`) | Filters, cursor paging. `RunView` gains `identity`, `connection` (`kind`, `label`), `runtime`, `trigger` (sender, conversation, excerpt, rule name), `costUsd`, `durationMs`, `calls`, `pendingProposals` |
| Run detail | `GET /v1/agents/runs/:runId` → `RunSnapshot` | Unchanged; the new events ride along |
| Live updates | `GET /v1/agents/runs/:runId/events` via `RunFeed.follow` | Unchanged |
| Undo a call | `POST /v1/agents/runs/:runId/calls/:callId/undo` | New |
| Decide a proposal | `POST /v1/agents/proposals/:id/approve` (optional edited args), `/dismiss`; `GET /v1/agents/proposals?status=pending` | New |
| Connections | `GET/POST/DELETE /v1/agents/connections`, `POST /v1/agents/connections/link`, `POST /v1/agents/connections/:id/default` | Replaces `/v1/agents/credentials` |

The web app reads these through `apps/web/src/agents/agents-api.ts` and `agents-queries.ts`, and renders with the existing `run-sections.ts`, `run-format.ts` and `use-run-transcript.ts`.

## Effect

Effect `3.22.3`. Services follow `.agents/skills/effect/SKILL.md`: a `Context.Tag` and a `*Live` `Layer`, `Effect.fn("Service.method")` spans annotated with `organizationId`, `runId` and `operation` (never inputs, keys or prompts), `Clock` for time, and types derived from Schema.

| Concern | Service | Package |
|---|---|---|
| Model access | `Connections` (replaces `HarnessKeys`) | `packages/agents/src/connections/` |
| Tool gate and proposals | `RunGate`, `Proposals` | `apps/server/src/public/`, `packages/ambient/src/services/` |
| Hosted runtime | `AgentLoop` | `packages/ambient/src/services/` |
| Hand-offs | `HandOffs.start(plan)`: picks the connection, inserts the run, forks `AgentLoop` or queues for the desktop | `packages/ambient/src/services/` |
| Classify and match | As `ambient.md` | `packages/ai/src/services/ambient/`, `packages/ambient/src/domain/` |
| Run record and feed | `RunStore`, `RunFeed` (existing) | `packages/agents/src/` |

```ts
export const modelLayer = (resolved: Resolved, model: string): Layer.Layer<LanguageModel.LanguageModel, never, HttpClient.HttpClient> =>
  Match.value(resolved).pipe(
    Match.tag("Avazal", () => anthropic(avazalKey, model)),
    Match.tag("Key", ({ provider, secret }) => provider === "openai" ? openai(secret, model) : anthropic(secret, model)),
    Match.tag("Local", () => Layer.die(new Error("local runs never reach the worker"))),
    Match.exhaustive,
  );

export const AmbientLive = Layer.mergeAll(HandOffsLive, ProposalsLive, AgentLoopLive).pipe(Layer.provide(ConnectionsLive));
```

The worker provides `AmbientLive`. A scoped sweep (`Layer.scopedDiscard`) expires proposals and appends `ProposalDecided { decision: "expired" }`.

**Errors**: `KeyNotRecognised`, `ConnectionRejected`, `ConnectionUnavailable`, `ConnectionNotFound`, `ToolNotGranted`, `OutsideRun`, `ProposalNotFound`, `ProposalExpired`, `NotApprover`, `NotUndoable`, `BudgetExceeded`.

**Limits** come from `Config`, not tables:

| Limit | Default |
|---|---|
| Runs per identity per day | 20 |
| Cost per run | $1, then interrupt |
| Turns / tool calls per run | 20 / 200 |
| Concurrent hosted runs per org | 5 |
| Run key lifetime (local) | 2 hours |
| Proposal expiry | 24 hours |

The monthly spend cap for a customer key lives in their provider account. Settings links to it.

## Storage

Migrations start after `0099`.

| Migration | Change |
|---|---|
| 0100 | Rename `agent_credentials` → `agent_connections`; add `kind`, `device_id`, `is_default`; `harness` → `provider`; `secret` nullable with check `kind = 'key' ⇔ secret is not null`. Rename `agent_runs.credential_id` → `connection_id`; add `identity_id`, `runtime`, `connection_label`, `cost_micros`, `ended_at` |
| 0101 | `agent_proposals` (above), indexed by `(organization_id, status, expires_at)` and `run_id` |
| 0102 | Ambient tables from `ambient.md`: `ambient_labels`, `ambient_feedback`, `ambient_rules` (+ versions, opt-outs; `then` holds identity, prompt, connection pick and mode), and `ambient_hand_offs` unique on `(rule_id, source, message_id)` |

`ambient_due` ships with A7 (durable waits).

## Tests that hold the line

| Rule | Test |
|---|---|
| Key never returned; only the last 4 characters | `Connection` has no secret field; API snapshot (`packages/agents/tests/connections.integration.test.ts`) |
| Validated before storage | A failed probe inserts no row (same file) |
| No silent fallback | Customer key 401 mid-run → run `failed`, connection `broken`, no call on another key |
| No credentials reach the model | No catalog input schema has a key-like field; `AgentLoop` prompt snapshot (`packages/schema/src/public/catalog.test.ts`, `packages/ambient/tests/agent-loop.test.ts`) |
| Subscriptions only by the owner | `auto` rules can't pick `Subscription` (schema test); another member's click → `NotApprover` |
| Risk declared, outward proposes | Every catalog entry has `risk`; every outward call under a grant returns `Proposed` with no handler run (`apps/server/tests/agents/run-gate.test.ts`) |
| Confinement | Another conversation → `OutsideRun`; unlisted tool → `ToolNotGranted`; external local → read only |
| Undo round trip | Apply → undo → state equals before, for each inApp tool |
| History complete | Fake-model loop from message to run row with trigger, connection, `ToolCalled`, `ProposalDecided`, cost and duration (`packages/ambient/tests/hand-off.integration.test.ts`) |
| Redaction | A log with `x-api-key` and `authorization` is redacted |

## Delivery

Each PR runs the `CLAUDE.md` checks and owns only the paths listed. 1, 2 and 3 can run in parallel; 5 and 6 can run in parallel after 4.

| PR | Owns | Depends on | Acceptance |
|---|---|---|---|
| **1 Connections** | Migration 0100, `packages/db/src/schema/agents/coding-agents.ts`, `packages/schema/src/agents/connections/**` (replacing `credentials-api.ts`), `packages/agents/src/connections/**` (replacing `harness-keys.ts`, call sites in `run-watcher.ts` and `run-control.ts`), `log-redaction.ts`, `apps/server/src/routes/agents/connections*`, `apps/web/src/components/settings/agents/**` | — | Add an Anthropic or OpenAI key, see `••••last4`, a bad key is refused, set a default, remove; screenshots |
| **2 Tools and gate** | `packages/schema/src/public/**` (`risk`, `Proposed`, the four new operations), `apps/server/src/public/**` (`RunGate`, handlers, `mcp-server.ts` hints), migration 0101, `packages/ambient/src/services/proposals.ts`, proposal and undo routes | — | Catalog risk snapshot; outward → `Proposed`; undo round trip; approve as the approver |
| **3 Classify** | `packages/ai/src/services/ambient/**`, `packages/ai/src/domain/{jobs,ambient}/**`, `ai-queue.ts` grouping, `packages/chat/src/ports/message-arrivals.ts`, `ingest.ts` hook, the mail hook in `classify.ts`, migration 0102 (labels, feedback) | — | `ambient.md` R1 and R5; p95 under 5s |
| **4 Hosted runs and history** | `packages/ambient/src/{domain,services}/**` (match, hand-offs, `AgentLoop`), rule tables in 0102, `@effect/ai-openai`, `packages/schema/src/agents/runs/{events,run,fold,runs-api}.ts`, `RunView` and list filters, `Billing` `agent_runs` feature | 1, 2, 3 | A fake-model run from a Slack message to a task, a proposal and a complete history row, on each of Avazal, Anthropic and OpenAI connections |
| **5 Runs history and approvals UI** | `apps/web/src/agents/**`, `apps/web/src/components/agents/**` (history list, run detail calls, approval card, undo) | 4 | `/dev/chat` light and dark screenshots; no layout shift |
| **6 Local subscriptions** | `apps/desktop/src/main/mcp/**` (CLI status, link, claim, `SPAWN`, run paths), `POST /v1/agents/runs/:id/key`, run-key refinement in `packages/auth/src/agents/**` | 1, 2, 4 | VM desktop lane: link Claude and Codex, owner click runs, the key is absent from argv, files and env, `--strict-mcp-config` and `enabled_tools` hold |

## Open questions

| Question | Recommended default |
|---|---|
| Avazal credits on our Anthropic key | Commercial API use, like drafts. Confirm resale as credits in writing before A5 |
| Default hosted model | Sonnet 5.5 on Anthropic; `gpt-6.1-sol` on OpenAI keys. The identity may override |
| Sign in with ChatGPT (hosted plan usage) | Not now. It is partner-only and forbids remote token storage. Revisit if OpenAI opens it to commercial apps with a remote-runtime path |
| Codex access tokens (Business/Enterprise) | Local only, through the same `codex` CLI the user signs into. Never stored by us |
| Is `contacts.update` local only? | Treat it as outward until proven otherwise |
