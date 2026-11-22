# Ambient backend

Status: proposed, 2026-11-22. Nothing here is built. This is how we build `ambient.md`: bring-your-own key, the full Avazal MCP tool surface, run keys, the Effect pipeline, storage, tests, limits and the PR plan. Product rationale, taxonomy, restraint rules and rollout gates stay in [`ambient.md`](ambient.md) and are not repeated here.

## Decisions

1. **One model provider at launch: Anthropic.** A workspace may attach one Anthropic API key. No OpenAI, no AI gateway. Bedrock and Vertex come later, for enterprise.
2. **The payer is chosen once, at run start.** With a workspace key, hosted runs bill to the customer's key. Without one, they run on Avazal's key and spend Avazal credits. A run never switches payer, and a failing key fails the run closed. Nothing falls back silently.
3. **Jev classification always runs on Avazal's account.** It's our own model at about $0.00005 a label, it's billed as `classifications`, and one model keeps urgent precision measurable.
4. **The Agent SDK runs only on a customer key.** Hosted runs on Avazal's key use Managed Agents, which is the API. Running Claude Code (the SDK's engine) on our key and billing credits is what Anthropic's terms forbid: "Customers may not pay for, resell, or intermediate Claude usage on their end users' behalf" ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)).
5. **Keys reuse `agent_credentials`.** That table is already encrypted with the KMS envelope, shows only the last 4 characters, and is checked on save. BYOK adds a workspace default, admin-only control, a `retired` state, budgets and an audit trail.
6. **Credentials never touch the model.** The provider key is a header on Avazal's own calls. The run key travels in a Managed Agents vault, or behind a local proxy path for `claude -p`. Neither one is ever a tool argument, a prompt or an environment variable inside a sandbox.
7. **Risk is declared on every endpoint.** `rpc()` requires `risk: read | inApp | outward`. The catalog reads it, MCP annotations come from it, and `reachesPeople` and `readOnly` go away.
8. **Outward calls under a run key return `Proposed { proposalId, expiresAt }`.** The same operation, the same schema union and the same handler then perform it as the approving person after Approve.
9. **Twelve new tools join the 33 existing ones.** They're grouped by workflow: tasks, reminders, links, notices, classifications, proposals, runs and issues. Sending email reuses `drafts.create` then `drafts.send`.
10. **Every write is idempotent and audited.** An optional `clientKey` is checked against a receipt or proposal row, plus a run event. Security actions go to a hash-chained `audit_events` table.

## Best practice this follows

| Practice | Source | Here |
|---|---|---|
| Keep credentials out of the agent's environment; give each session its own revocable, scoped token | [Anthropic, how we contain Claude](https://www.anthropic.com/research/how-we-contain-claude); [OpenAI sandbox security](https://developers.openai.com/api/docs/guides/agents-api/environments/security) ("Keep third-party credentials outside the environment") | Provider key on our server only. A run key per run, revoked at a final state. The vault is archived at run end |
| Remove the exfiltration channel, not just the destination | Anthropic, same post ("an allowlist is a capability grant"); [lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) | The hosted ambient agent gets only the Avazal MCP toolset: no `agent_toolset`, no bash, no web. Outward means a proposal |
| Few approvals, each meaningful; people approve most prompts out of habit | [Claude Code auto mode](https://www.anthropic.com/research/claude-code-auto-mode) (93% of prompts accepted) | Only `outward` asks a person. In-app writes apply with Undo |
| Approvals and boundaries work together; higher-risk actions stop for review | [Running Codex safely](https://openai.com/index/running-codex-safely/) | Run-key tool list and conversation confinement (boundary) plus proposals (approval) |
| Agent-native telemetry: prompts, tool decisions, results, MCP usage | Running Codex safely (OpenTelemetry export) | `agent_run_events` per call, spans and metrics below |
| Sessions inherit the dispatcher's permissions; tamper-evident audit | [Cognition, building cloud agents](https://cognition.com/blog/what-we-learned-building-cloud-agents) | Scopes = key ∩ identity ∩ owner role. `audit_events` is hash-chained |
| Secret redaction, network policy and credential management as product | [Cursor, cloud agent lessons](https://cursor.com/blog/cloud-agent-lessons) | Redaction of key fields, Redacted in memory, write-only vault secrets |
| Secrets write-only after save | [Devin secrets](https://cognitionai.mintlify.app/product-guides/secrets) ("A redacted value can't be shown again") | `CredentialView` has `hint` and `status` only |
| An invalid BYOK key fails requests until replaced | [Cursor BYOK](https://cursor.com/help/models-and-usage/api-keys) | Fail closed, notify admins |
| Envelope encryption, rotation, least privilege, audit | [OWASP secrets management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html), [OWASP logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) | Existing KMS envelope (`docs/plans/encryption.md`) |
| Few workflow-shaped tools, namespaced, actionable errors, concise output | [Writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents) | Tool table below |
| Annotations are untrusted; execution errors go in the result with `isError` | [MCP tools spec](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) | Gate on our `risk`, never on hints. Tagged errors become `isError` results with a next step |

## 1. Bring your own key

### Providers

| Option | Verdict |
|---|---|
| Anthropic API key | **Yes, the default.** Managed Agents and the Agent SDK both take it. Validation is a free call |
| Bedrock / Vertex | Later. Only the Agent SDK path can use them, so that's after hosted SDK runs work |
| OpenAI | No. The hosted runtimes are Claude only. Codex stays an identity runtime with its own vendor key (`agent_credentials`, harness `codex`) |
| AI gateway (OpenRouter, Vercel, Cloudflare) | No. Managed Agents calls `api.anthropic.com` directly, and a gateway is one more third party holding both prompts and the key |

### Who pays

```
Payer = Customer { credentialId } | Avazal
resolve(identity, org):
  identity's owner has a personal claude key and the identity is personal → Customer(personal)
  org has a default claude key (status ok)                                → Customer(default)
  org has a default claude key that is broken or revoked                  → fail PayerKeyFailed
  otherwise                                                               → Avazal (credits, Managed Agents only)
```

The result is stored on `agent_runs.payer` and `credential_id` at start and never re-resolved. Jev classification is outside this: it is always Avazal, billed through `Billing.track(org, "classifications")` as `packages/ai/src/services/classification/classify.ts` already does for mail.

### Controls

| Concern | Design |
|---|---|
| Encryption | `agent_credentials.secret` is `sealed()` with `orgScope` (`packages/agents/src/repositories/sealed-rows.ts`). `CryptoLive` wraps data keys with KMS `GenerateDataKey`, uses AES-256-GCM with AAD `table:column:rowId`, and rotates data keys (`packages/crypto/src/layers.ts`, `keys/kms-key-provider.ts`, `rotation/key-rotation.ts`). Crypto-shredding the org covers it. In memory the key is `Redacted` (`Harness.connect` in `packages/agents/src/harness/harness.ts`) |
| Never returned | `HarnessKeys` already selects without `secret` and returns `hint` (last 4, `HINT_LENGTH`) and `status` (`packages/agents/src/repositories/harness-keys.ts`). The settings API returns `CredentialView` only |
| Validate on save | `connect` probes before sealing, so unverified keys are never stored. The Claude probe lists `/environments` under the `managed-agents-2026-04-01` beta (`packages/agents/src/harness/claude/claude.ts`), which is free and proves Managed Agents access. Map [errors](https://platform.claude.com/docs/en/api/errors): 401 `authentication_error` → "Key not recognised", 403 `permission_error` → "This key can't use Managed Agents", 402 `billing_error` → "Add credit to this Anthropic account" |
| Who may set it | `agent: ["manage"]`, which only admins and owners hold (`packages/schema/src/access/org-permissions.ts`). Members may add a personal key for their own personal identities |
| Rotation | Replace: probe the new key, then in one transaction insert it as the default and mark the old one `retired`. Live runs keep their `credential_id`, and the sweep deletes a retired row once no live run references it |
| Revocation | Remove: in-flight runs paid by it are cancelled, the row is deleted, and later runs fail `PayerKeyMissing` until an admin adds a key or chooses "Use Avazal credits" (an explicit, audited switch) |
| Spend caps | `agent_budgets` per org (daily and monthly, in micro-dollars) and per identity (runs per day, 20 by default). Start reserves an estimate and fails `BudgetExceeded`. The watcher settles real usage and interrupts a run over its per-run cap. Settings advises a dedicated Anthropic workspace for Avazal with its own spend limit ([workspaces](https://platform.claude.com/docs/en/manage-claude/workspaces), [rate and spend limits](https://platform.claude.com/docs/en/api/rate-limits)) |
| Redaction | `REDACTED_KEYS` covers `apiKey`, `authorization`, `secret`, `token` and `headers` but **not `x-api-key`** (`packages/crypto/src/log-redaction.ts`). Add `x-api-key`, `runKey` and `vaultId`. Spans never carry request bodies to Anthropic |
| Mid-run failure | `HarnessError` Unauthorized or Rejected from the payer's key: the run → `failed` with detail `PayerKeyFailed`, `keys.mark(id, "broken")`, an admin notice (template, reason `agent`), and audit `key.failed`. 429 `rate_limit_error` and 529 retry on `Schedule.exponential` and then fail. Never retry on another key |
| Audit | `audit_events`: `key.connected`, `key.rejected`, `key.rotated`, `key.revoked`, `key.failed`, `payer.changed`, `budget.changed`, `runkey.minted`, `runkey.revoked`, `proposal.approved/edited/dismissed/expired`. Readable with the existing `audit: ["read"]` permission |

### How the keys reach a run without entering context

| Runtime | Provider key | Avazal run key |
|---|---|---|
| Managed Agents (default) | `x-api-key` header on Avazal's HTTP calls to `/v1/sessions` and `/v1/vaults`, as `claude.ts` does today | Per run: `POST /v1/vaults`, then `POST /v1/vaults/{id}/credentials` with `static_bearer`, `mcp_server_url` = Avazal `/mcp`, `token` = run key. Then `POST /v1/sessions` with `vault_ids: [id]`. The agent declares the server with no token ([MCP connector](https://platform.claude.com/docs/en/managed-agents/mcp-connector)). Secrets are "write-only fields and never returned in API responses", and credentials are "re-resolved periodically … during a session", so archiving the vault at the end revokes it ([vaults](https://platform.claude.com/docs/en/managed-agents/vaults)). There's one vault per run because a vault holds one active credential per server URL |
| Agent SDK (customer key only) | `env: { ANTHROPIC_API_KEY }` for one isolated worker process per run. Built-in tools are disabled, so nothing in the run can read the environment | `mcpServers.avazal = { type: "http", url, headers: { Authorization: "Bearer <runKey>" } }`, `allowedTools: ["mcp__avazal__<tool>", …]` ([SDK MCP](https://code.claude.com/docs/en/agent-sdk/mcp)) |
| Local `claude -p` (opt-in) | None. Claude Code signs in through Anthropic's own flow; Avazal never sees it ([legal](https://code.claude.com/docs/en/legal-and-compliance)) | The desktop proxy holds it in memory and exposes `http://127.0.0.1:<port>/mcp/runs/<runId>/<nonce>`. The spawn passes only that URL (below) |

The vault lives in the payer's Anthropic workspace, because vaults are workspace-scoped. With BYOK that's the customer's workspace, so their admins can see the vault exists but not its secret.

## 2. Run keys and auth

**What a run key is.** A Better Auth API key minted through `AgentCredentials.create` (`packages/auth/src/agents/agent-credentials.ts`) with `identityId` and metadata `RunGrant { runId, conversationId, threadRootId?, mailThreadId?, tools: OperationName[], trust, until }`. Better Auth expiry is day-grained (`agent-key-options.ts`), so `until` (run start + 2h) is enforced by the refinement, and the key is revoked when the run reaches a final state.

**Effective permission.** `IdentityRefinementLive` already sets `scopes = narrowScopes(key, identity.permissions)` (`packages/auth/src/agents/identity-refinement.ts`), and `delegate` runs handlers as the owner, so the owner's role caps everything (`apps/server/src/public/delegate.ts`). The refinement adds `Agent.run = RunGrant` when the metadata has one, and returns `None` (401) after `until` or once the run is final.

**`RunGate`** in `apps/server/src/public/run-gate.ts` is one check before every handler's `delegate`, run only when `member.agent.run` is set:

1. The operation is not in `tools` → `ToolNotGranted` ("This run may call: …").
2. A chat argument names a conversation other than `conversationId` → the existing `WriteNotFound`, for reads too. Mail is confined to `mailThreadId`. `search.query` runs only if listed, filtered to the same place.
3. `trust: external` on a local run → only `read` operations.
4. `risk: outward` → `Proposals.create(...)` returns `Proposed`, and the handler is not called.

`/mcp` lists only the run's tools (the tool filter in `apps/server/src/public/mcp/mcp-server.ts` adds `tools ∩ scopes`), so the model never sees tools it can't call.

**Hosted MCP config.** A second Managed Agents agent, `Avazal ambient` (beside `ensureAgent` in `claude.ts`), with `mcp_servers: [{ type: "url", name: "avazal", url: "<api>/mcp" }]` and `tools: [{ type: "mcp_toolset", mcp_server_name: "avazal" }]` only. `StartInput.secrets` (today `{}` in `packages/agents/src/services/run-control.ts`) is replaced by `StartInput.grant: Option<RunGrantRef>`, which the Claude harness turns into the vault. Capy and Devin keep passing it as `AVAZAL_API_KEY` (`agent-orchestration.md` AO-7).

**Local MCP config.** The desktop app (`apps/desktop/src/main/mcp/local-mcp.ts`) claims its owner's queued local runs with the member session, fetches the run key from `POST /v1/agents/runs/:id/key` (cookie auth, owner only, single use), keeps it in memory, and spawns the unmodified binary:

```
claude -p "<packet>" --strict-mcp-config \
  --mcp-config '{"mcpServers":{"avazal":{"type":"http","url":"http://127.0.0.1:<port>/mcp/runs/<runId>/<nonce>"}}}' \
  --allowedTools mcp__avazal__<tool> … --max-turns 20 --output-format stream-json
```

These flags are in the [CLI reference](https://code.claude.com/docs/en/cli-reference). `--strict-mcp-config` drops the user's other servers for this run. The proxy maps the path to the key, and the key is never in argv, a file or the environment. `stream-json` events map to `RunEvent`s.

## 3. The MCP tool surface

### Risk on the catalog

`rpc.ts` gains a `Risk` tag beside `RequiredScope`, and `Docs.risk` becomes required, so an endpoint can't compile without it. `outward(rpc(...))` adds `Proposed` to the success union.

```ts
export const Risk = Schema.Literal("read", "inApp", "outward");
export class RequiredRisk extends Context.Tag("@avazal/schema/RequiredRisk")<RequiredRisk, typeof Risk.Type>() {}
export const Proposed = Schema.TaggedStruct("Proposed", { proposalId: ProposalId, expiresAt: Schema.DateTimeUtc });
```

`PublicOperation` drops `readOnly` and `reachesPeople` and gains `risk`. `describeTool` derives hints from it: `readOnlyHint = risk === "read"`, `destructiveHint = openWorldHint = risk === "outward"`, `idempotentHint = risk === "read"`. The `INSTRUCTIONS` line naming three sending tools (`mcp-server.ts`) becomes: "Tools marked outward return a proposal for a person to approve when called from a run."

### Existing tools (33, verified in `packages/schema/src/public/*.ts`)

| Risk | Operations |
|---|---|
| read (21) | `me.get`, `search.query`, `inbox.next`, `threads.list/get`, `drafts.list/get`, `workspaces.list`, `conversations.list/get`, `messages.list/replies/search`, `events.list/get`, `calendars.list`, `contacts.list/search/get`, `documents.list/get` |
| inApp (4) | `threads.update` (the owner's own labels and archive; undo is the inverse update), `drafts.create`, `drafts.update` (the owner's own drafts; undo deletes or restores), `documents.create` (a new private document; undo deletes) |
| outward (8) | `messages.send`, `messages.edit`, `messages.react`, `threads.reply`, `drafts.send`, `events.respond`, `documents.update` (may be shared), `contacts.update` (may sync to the provider; fail closed until proven local) |

### New tools

Scopes added to `AGENT_SCOPES` (`packages/schema/src/agents/agent-scopes.ts`): `tasks:read`, `tasks:write`, `ambient:read`, `ambient:write`, `issues:write`. Schemas live in `packages/schema/src/public/ambient.ts`, built on `packages/schema/src/ambient/`.

| Tool | Input → output | Risk | Scope | Undo | Idempotency key | Audit |
|---|---|---|---|---|---|---|
| `notices.send` (the brief's `notify`) | `{ to: Audience, template: NoticeTemplate, message: MessageRef }` → `Receipt`. No free text (restraint 9) | inApp | `ambient:write` | Mark read and record the dismissal | `clientKey`, else `hash(run, op, args)` | receipt + run event |
| `tasks.create` | `{ listId, title ≤120, message: MessageRef, assignee?: MemberId, due?: DateTimeUtc }` → `{ task: TaskRef, receipt }` | inApp | `tasks:write` | Delete the task | as above | receipt + run event |
| `tasks.update` | `{ taskId, patch: { title?, status?, assignee?, due? } }` → `{ task, receipt }` | inApp | `tasks:write` | Restore the `before` patch stored on the receipt | as above | receipt + run event |
| `reminders.set` | `{ message: MessageRef, at: DateTimeUtc, who?: MemberId }` → `{ reminderId, receipt }` (`chat_later`) | inApp | `tasks:write` | Delete the reminder | as above | receipt + run event |
| `reminders.cancel` | `{ reminderId }` → `Receipt` | inApp | `tasks:write` | Restore it | as above | receipt + run event |
| `links.create` | `{ from: ObjectRef, to: ObjectRef }` → `Receipt` | inApp | `tasks:write` | Delete the link | as above | receipt + run event |
| `classifications.get` | `{ message: MessageRef }` → `{ classification, verdict }` (the verdict for the key's member) | read | `ambient:read` | — | — | run event |
| `classifications.correct` | `{ message, type?: MessageType, priority?: Priority, reason: ReasonCode }` → `Receipt` (`source: "agent"` under a run key; never learning data, restraint 11) | inApp | `ambient:write` | Restore the previous label | as above | receipt + run event |
| `inbox.ack` | `{ cursor }` → `{}` (`agent-identities.md`) | inApp | `chat:read` | None needed: the cursor only moves forward and nobody sees it | the cursor | run event |
| `status.set` | `{ conversationId, threadRootId, text ≤50 \| null }` → `{}` | inApp | `chat:write` | `text: null`; cleared on reply | — | run event |
| `runs.get` | `{ runId? }` (defaults to the calling run) → `RunContext { run, handOff, labels, prompt, tools, budgetLeft }` | read | `ambient:read` | — | — | run event |
| `runs.list` / `runs.start` / `runs.send` | As `agent-orchestration.md`. `start` and `send` are refused under a run key at launch (no agent-to-agent hand-offs) | read / inApp | `ambient:read` / `ambient:write` | `runs.cancel` | `RunDraft` request id | run event + audit |
| `proposals.list` / `proposals.get` | `{ status?, runId?, cursor }` → page of `ProposalView` / `{ proposalId }` → `ProposalView` | read | `ambient:read` | — | — | — |
| `issues.create` | `{ tracker: "github" \| "linear", target: String, title ≤256, body ≤8000, labels?, message: MessageRef }` → `{ issue: { url, id } } \| Proposed` | outward | `issues:write` | Close (GitHub) or archive (Linear), offered on the receipt after approval | as above, on the proposal | proposal + receipt + audit |

Email send is `drafts.create` (inApp) then `drafts.send` (outward → the card shows the draft). Posting is `messages.send`. GitHub issues use the existing work connection (`/v1/work/connections/github` in `packages/schema/src/tasks/work-api.ts`); Linear has no connection today and gets one in AB-8.

Approval is never a tool. Approve, Edit and Dismiss live on the dashboard `AmbientApi` with cookie auth. On approve the server replays the stored operation through `delegate` as the approver.

**Errors** are `Schema.TaggedError` with a `message` that names the next step, returned as `isError` results: `ToolNotGranted`, `OutsideRun`, `RunExpired`, `BudgetExceeded`, `ProposalNotFound`, `ProposalExpired`, `NotApprover`, `EffectNotUndoable`, `PayerKeyMissing`, `PayerKeyFailed`. Example: `OutsideRun`: "This run can act only in #acme-shared (chcv_…). It cannot read or write other conversations."

## 4. Pipeline in Effect

Effect `3.22.3` (root `package.json`). Services follow `.agents/skills/effect/SKILL.md`: a `Context.Tag` with a `*Live` `Layer.effect`, `Effect.fn("Service.method")` spans, `Clock` for time, and schema-derived types. Optional collaborators are read with `Effect.serviceOption`. Durable waits use `ambient_due` plus `Outcome.Defer` and `deferUntil` (`packages/jobs/src/job-queue.ts`), not `@effect/workflow`. `packages/ambient` is a new package (rules, matching, hand-offs, effects, proposals) that depends on `@avazal/schema`, `@avazal/db` and `@avazal/agents`. Chat and mail never import it; they reach it through ports.

| Stage | Service · method | Errors | Package |
|---|---|---|---|
| Classify | `AmbientClassifier.classify(ref): Effect<Classification>` (Jev failures become `fallback`, restraint 5) | none | `packages/ai/src/services/ambient/` |
| Match | `match(rules, verdicts, facts): readonly Plan[]` (pure) | — | `packages/ambient/src/domain/` |
| HandOff | `HandOffs.start(plan): Effect<HandOff, BudgetExceeded \| IdentityUnavailable>`, unique per (rule, message) | as listed | `packages/ambient/src/services/` |
| Run | `AmbientRuns.start(handOff)` → `Payers.resolve` → `RunKeys.mint` → `RunControl.start(..., grant)` | `PayerKeyMissing`, `PayerKeyFailed`, `BudgetExceeded` | `packages/agents/src/services/` (`payers.ts`, `run-keys.ts`, `budgets.ts`) |
| Act | `AmbientEffects.apply(effect, actor): Effect<Receipt>`, `undo(receiptId)` | `EffectNotUndoable`, `ReceiptNotFound` | `packages/ambient/src/services/` |
| Proposal | `Proposals.create(call): Effect<Proposed>`, `expire()` | — | `packages/ambient/src/services/` |
| Approve | `Proposals.approve(member, id, edits?)`, `dismiss` | `ProposalNotFound`, `ProposalExpired`, `NotApprover`, `ProposalStale` | `packages/ambient/src/services/` |
| Report | `RunReports`, a consumer of `RunLog` that writes the quiet receipt line, settles spend, revokes the key and archives the vault on a final state | — | `packages/agents/src/services/` |

```ts
export class MessageArrivals extends Context.Tag("@avazal/chat/MessageArrivals")<
  MessageArrivals, { readonly arrived: (arrival: Arrival) => Effect.Effect<void> }>() {}

export class Payers extends Context.Tag("@avazal/agents/Payers")<
  Payers, { readonly resolve: (identity: AgentIdentity) => Effect.Effect<Payer, PayerKeyMissing | PayerKeyFailed> }>() {}

export class RunKeys extends Context.Tag("@avazal/agents/RunKeys")<
  RunKeys, {
    readonly mint: (run: AgentRunId, grant: RunGrant) => Effect.Effect<RunGrantRef>
    readonly revoke: (run: AgentRunId) => Effect.Effect<void>
  }>() {}

export const AmbientLive = Layer.mergeAll(AmbientRulesLive, AmbientEffectsLive, HandOffsLive, ProposalsLive, AmbientVerdictsLive);
```

### Hooks into existing code

| Hook | Where | Change |
|---|---|---|
| Chat arrivals | `packages/chat-sync/src/services/ingest/ingest.ts`, after `chatStore.apply(..., { live: true })` beside `announceAppReplies` | `announceArrivals(workspace, changes)` reads `MessageArrivals` with `Effect.serviceOption`, the same shape as `AppReplies` (`packages/chat-sync/src/services/surfaces/app-replies.ts`) |
| AI lane | `packages/ai/src/domain/jobs.ts` (`AiLane` realtime/backfill), `packages/ai/src/services/queue/ai-queue.ts` (group = `job.accountId`) | Add `ClassifyChat { workspaceId, conversationId, messageId, lane }`; replace `groupId: job.accountId` with `groupOf(job)`, which is the conversation for chat |
| Mail | `ReadyMessages.notify` (`packages/mail/src/ports/ready-messages.ts`) → existing `Classify` job → `classify.ts` `afterClassified` | Read an optional `Classified` port after `drafts.afterClassified`. The three questions join the same Jev call (`ambient.md`) |
| Run start | `RunControl.start` (`run-control.ts`) | `secrets: {}` becomes `grant`, and `payer` and `run_key_id` are written on insert |
| Gate | `apps/server/src/public/run-gate.ts` before `delegate` | Steps 1 to 4 in section 2 |
| Durable waits | `ambient_due` + `Outcome.Defer` | Sweep `Layer.scopedDiscard` in the worker |
| Layers | `apps/server/src/layers/agents.ts`, `ai.ts` | Provide `AmbientLive`, `PayersLive` and `RunKeysLive`; the worker adds `MessageArrivalsLive` and the sweep |

## 5. Storage

This supersedes the storage table in `ambient.md`. The conventions match `packages/db/src/schema/agents/coding-agents.ts`: text ids with prefixes, `organizationId()`, `instant()`, `oneOf` checks, `sameTenant` foreign keys, and `sealed()` cells registered in a sealed table with `orgScope`. Migrations are additive and start after `0098`.

| Migration | Table | Columns | Indexes |
|---|---|---|---|
| 0099 | `ambient_labels` | `source`, `message_id` (PK pair), `organization_id`, `type`, `type_p`, `incident_p`, `asks_action_p`, `label_source` (`rule\|jev\|fallback\|agent`), `model`, `policy_version`, `created_at`, `updated_at` | (org, created_at) |
| 0099 | `ambient_feedback` | `id`, `organization_id`, `source`, `message_id`, `user_id`, `rule_id`, `kind` (`corrected\|dismissed\|accepted\|undone\|notified`), `value` jsonb, `at` | (org, user_id, at), (rule_id, at) |
| 0100 | `ambient_rules`, `ambient_rule_versions`, `ambient_opt_outs` | As `chat-priority.md` plus `then` jsonb and `mode`; `body` sealed | (org, enabled) |
| 0100 | `ambient_hand_offs` | `id` `ahof_`, `organization_id`, `rule_id`, `source`, `message_id`, `identity_id`, `trust`, `run_id`, `status`, `created_at` | unique (rule_id, source, message_id) |
| 0101 | `agent_credentials` + | `is_default` bool, `status` adds `retired` | partial unique (organization_id, harness) where `is_default` |
| 0101 | `agent_runs` + | `payer` (`avazal\|customer`), `run_key_id`, `vault_id`, `hand_off_id` | (hand_off_id) |
| 0101 | `agent_budgets` | `organization_id`, `subject` (`org\|identity`), `subject_id`, `daily_micros`, `monthly_micros`, `runs_per_day`, `per_run_micros`, `updated_by`, `updated_at` | PK (org, subject, subject_id) |
| 0101 | `agent_spend` | `id`, `organization_id`, `run_id`, `identity_id`, `payer`, `model`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `session_ms`, `cost_micros`, `at` | (org, at), (run_id) |
| 0101 | `audit_events` | `id`, `organization_id`, `actor_user_id`, `actor_kind` (`member\|agent\|system`), `action`, `target_kind`, `target_id`, `detail` jsonb (no secrets), `prev_hash`, `hash`, `at`. Append only | (org, at desc) |
| 0102 | `ambient_proposals` | `id` `aprp_`, `organization_id`, `run_id`, `rule_id`, `source`, `message_id`, `operation`, `args` sealed, `client_key`, `status`, `decided_by`, `decided_at`, `expires_at`, `created_at` | unique (run_id, client_key); (org, status, expires_at) |
| 0102 | `ambient_receipts` | `id` `arct_`, `organization_id`, `actor_kind`, `actor_id`, `run_id`, `rule_id`, `operation`, `target_ref`, `before` sealed, `after` sealed, `client_key`, `undone_at`, `undone_by`, `created_at` | unique (org, actor_id, client_key); (run_id) |
| 0102 | `ambient_due` | `key` PK, `organization_id`, `kind`, `due_at`, `payload` sealed, `fired_at` | (due_at) where `fired_at is null` |

Events in the chat event log: `message.classified`, `ambient.handoff`, `ambient.receipt` and `ambient.proposal`, as in `ambient.md`. Run keys need no table: they are Better Auth keys referenced by `agent_runs.run_key_id`.

## 6. Guardrails as tests

| Rule (`ambient.md`) | Test | File |
|---|---|---|
| R1 additive | `noticesFor` output is identical with ambient on and off; a DM notifies before its label | `packages/chat/src/domain/notices/notice-rules.test.ts`, `apps/desktop/e2e/specs/23-notification-latency.spec.ts` |
| R2 known senders never quiet | `resolve` table rows | `packages/ambient/tests/resolve.test.ts` |
| R3 urgent budget | Budget and bundling table | `packages/ambient/tests/budget.test.ts` |
| R4 shadow gate | Urgent hidden while the gate is closed | `packages/ambient/tests/urgent-gate.test.ts` |
| R5 errors never raise | `jev-memory` failures → `fallback`, priority ≤ data-only | `packages/ai/tests/ambient/classify-fallback.test.ts` |
| R6 reason required | Decoding a `Verdict` without `reason` fails | `packages/schema/src/ambient/verdict.test.ts` |
| R7 undo per effect | Apply → undo → state equals before, for each inApp tool | `packages/ambient/tests/effects.integration.test.ts` |
| R8 suggest auto | `suggestAuto` table | `packages/ambient/tests/suggest-auto.test.ts` |
| R9 no AI text in notices | `notices.send` input has no string fields beyond ids and enums | `packages/schema/src/public/ambient.test.ts` |
| R10 off switch | Global off writes no labels; opt-out skips the rule | `packages/ambient/tests/opt-out.integration.test.ts` |
| R11 explicit learning only | `source: agent` corrections never land in `ambient_feedback` | `packages/ambient/tests/feedback.integration.test.ts` |
| Outward → proposal | Every `risk: outward` operation called with a run key returns `Proposed`, and no handler runs | `apps/server/tests/agents/run-gate.test.ts` |
| Risk declared | Every catalog entry has `risk`; the outward set matches a snapshot | `packages/schema/src/public/catalog.test.ts` |
| Annotations untrusted | Gate reads `risk` only; changing hints changes nothing | `apps/server/tests/agents/run-gate.test.ts` |
| Run key confinement | Another conversation → `WriteNotFound`; unlisted tool → `ToolNotGranted`; after final or `until` → 401 | `apps/server/tests/agents/run-key.integration.test.ts` |
| Scopes = key ∩ identity ∩ owner | Existing `narrow-scopes.test.ts` plus a run-grant row | `packages/schema/src/agents/narrow-scopes.test.ts` |
| External packets read-only locally | `trustOf` table, gate row | `packages/ambient/tests/trust.test.ts` |
| No agent-triggered hand-offs | App or agent author → no arrival | `packages/ambient/tests/arrivals.test.ts` |
| One run per (rule, message), daily budget | Duplicate insert absorbed; 21st run `BudgetExceeded` | `packages/ambient/tests/hand-offs.integration.test.ts` |
| Approver and expiry | Non-owner `NotApprover`; after 24h `ProposalExpired` | `packages/ambient/tests/proposals.integration.test.ts` |
| No credentials in arguments or context | No tool input schema has a key-like field; the vault body never reaches `RunLog`; `me.get` returns no secret | `packages/schema/src/public/catalog.test.ts`, `packages/agents/tests/claude-vault.test.ts` |
| Key never returned | `CredentialView` has no `secret`; the API response has only the last 4 characters | `packages/agents/tests/harness-keys.integration.test.ts` |
| No silent fallback | Customer key 401 mid-run → run failed, admin notice, no Avazal-key call recorded | `packages/agents/tests/payers.integration.test.ts` |
| Redaction | Log with `x-api-key`, `authorization`, `runKey` → redacted | `packages/crypto/tests/log-redaction.test.ts` |
| Audit chain | Each security action appends; tampering breaks `hash` verification | `packages/auth/tests/audit-events.integration.test.ts` |

## 7. Observability, cost and limits

**Spans.** One per service method (`Ambient.classify`, `HandOffs.start`, `RunGate.check`, `Proposals.approve`, `Payers.resolve`, `RunKeys.mint`, …), annotated with `organizationId`, `runId`, `identityId`, `operation` and `risk`. Never prompts, arguments, keys or vault ids. Exporting spans needs the tracer layer `notifications.md` lists as a follow-up (`@effect/opentelemetry` is in the catalog).

**Metrics** (`Metric` in Effect):

| Metric | Type | Labels |
|---|---|---|
| `ambient_label_latency_ms` | histogram | source |
| `ambient_labels_total` | counter | source, type, label_source |
| `ambient_urgent_per_person_day` | histogram | — |
| `ambient_handoffs_total` | counter | mode, outcome |
| `agent_tool_calls_total` | counter | risk, outcome (`ok\|proposed\|denied\|error`) |
| `agent_gate_denials_total` | counter | reason |
| `ambient_proposals_total` / `_decision_ms` | counter / histogram | decision |
| `agent_run_cost_micros` | histogram | payer, model |
| `byok_failures_total` | counter | status |

**Cost ledger.** `agent_spend` holds one row per settled usage report. Managed Agents bill tokens plus session hours ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)). The Claude adapter reads token usage from session events (AO-9 confirms the field names). Avazal-paid runs also report a `UsageFeature` `agent_runs` through `Billing.track` (`packages/billing/src/ports/billing.ts`), which joins `packages/schema/src/billing.ts`.

**Defaults.**

| Limit | Default |
|---|---|
| Runs per identity per day | 20 |
| Per-run cost | $1, then interrupt |
| Org daily, Avazal-paid | $25, raised by plan |
| Org daily, BYOK | None until an admin sets one; Settings prompts for it |
| Tool calls per run | 200 total, 60 per minute |
| Concurrent hosted runs per org | 5; extra runs queue |
| Run lifetime (`until`) | 2 hours |
| Proposal expiry | 24 hours |
| API key rate limit | 600 per minute (existing `agentKeyOptions.rateLimit`) |

## 8. Delivery

Each PR follows `CLAUDE.md` checks and touches only the files listed. The ⟂ column marks what can run at the same time as other PRs in its wave.

| PR | Owns | Depends on | Acceptance | ⟂ |
|---|---|---|---|---|
| **AB-1** Risk on the catalog | `packages/schema/src/public/{rpc,catalog}.ts`, every `packages/schema/src/public/*.ts` call site, `packages/schema/src/agents/agent-scopes.ts` (new scopes), `apps/server/src/public/mcp/mcp-server.ts` (annotations, instructions) | — | `catalog.test.ts` snapshot of the 21/4/8 split; `/mcp` `tools/list` hints derive from risk | Wave 1 |
| **AB-2** Ambient schema | `packages/schema/src/ambient/**` (types, errors, `RunGrant`, `Payer`, `Proposed`, receipts); scaffolds `packages/ambient` (`package.json`, `tsconfig.json`, empty `src/index.ts`) so later PRs only add files | `ambient.md` A0 (`Probability`) | Schema tests (R6, R9) | Wave 1 |
| **AB-3** Storage | `packages/db/src/schema/ambient/**`, `packages/db/src/schema/audit.ts`, `coding-agents.ts` additions, `packages/db/drizzle/0099–0102*`, sealed table registrations | — | Migrations apply on `TestDatabase`; `sealedRegistry` has no duplicates | Wave 1 |
| **AB-4** Audit and spend | `packages/auth/src/audit/**`, `packages/agents/src/services/{spend,budgets}.ts`, `packages/schema/src/billing.ts` (`agent_runs`) | AB-3 | Audit chain and budget integration tests | Wave 2 |
| **AB-5** BYOK | `packages/agents/src/repositories/harness-keys.ts`, `packages/agents/src/services/payers.ts`, `packages/schema/src/agents/runs/credentials-api.ts`, `apps/server/src/routes/agents/credentials*`, `packages/crypto/src/log-redaction.ts`, `apps/web/src/components/settings/agents/**` (workspace key row) | AB-3, AB-4 | Admin-only set; validate on save; rotate; revoke; no-fallback test; redaction test; screenshots | Wave 3 |
| **AB-6** Run keys and gate | `packages/auth/src/agents/{run-keys,identity-refinement}.ts`, `apps/server/src/public/run-gate.ts`, public handler wiring, `mcp-server.ts` tool filter, `packages/ambient/src/services/proposals.ts` (create, expire) | AB-1, AB-2, AB-3 | Run key confinement and outward → `Proposed` tests | Wave 3 |
| **AB-7** In-app tools | `packages/schema/src/public/ambient.ts`, `public-api.ts` (one group), `apps/server/src/public/handlers/ambient.ts`, `packages/ambient/src/services/effects.ts` + repositories | AB-1, AB-2, AB-3 | R7 undo round trip per tool; `clientKey` replay returns the same receipt | Wave 3 |
| **AB-8** Outward tools and approval | `issues.create`, Linear connection (`packages/schema/src/tasks/`, `apps/server/src/routes/linear-work.ts` beside `github-work.ts`), `AmbientApi` approve/edit/dismiss, `apps/server/src/routes/ambient/**` | AB-6, AB-7 | Approve runs as the approver through `delegate`; edit, dismiss and expiry tests | Wave 4 |
| **AB-9** Classify pipeline | `packages/chat/src/ports/message-arrivals.ts`, `ingest.ts` hook, `packages/ai/src/domain/jobs.ts`, `ai-queue.ts` grouping, `packages/ai/src/services/ambient/**`, the mail hook in `classify.ts` | AB-2, AB-3 | R1, R5, arrivals and latency (p95 < 5s on the stack) | Wave 2 |
| **AB-10** Match, hand-off, hosted run | `packages/ambient/src/{domain,services}/**` (rules, match, hand-offs), `packages/agents/src/harness/claude/**` (ambient agent, per-run vault), `run-control.ts` (`grant`, payer), `RunReports`, worker layers | AB-5, AB-6, AB-7, AB-9 | A fake-harness e2e from a Slack message to a label, hand-off, task receipt and proposal; key revoked and vault archived at the end | Wave 4 |
| **AB-11** Local `claude -p` | `apps/desktop/src/main/mcp/**` (run claim, run paths, spawn), `POST /v1/agents/runs/:id/key` | AB-6, AB-10 | VM desktop lane: the key is absent from argv and files, `--strict-mcp-config` holds, an external packet sees read tools only | Wave 5 |

Waves: 1 = AB-1, AB-2, AB-3 · 2 = AB-4, AB-9 · 3 = AB-5, AB-6, AB-7 · 4 = AB-8, AB-10 · 5 = AB-11. AB-7 and AB-8 each add one line to `public-api.ts`; the later one rebases.

## 9. Open questions

| Question | Recommended default |
|---|---|
| Does Anthropic allow Managed Agents on our key resold as credits? | Yes for Managed Agents, as an API product under Commercial Terms. Confirm in writing before A5. The Agent SDK on our key stays off |
| Bedrock and Vertex BYOK | After AB-10, through the Agent SDK only |
| Personal BYOK for personal identities | Allowed; it pays only for that member's personal identities |
| Should BYOK workspaces fall back to credits when the key fails? | Never automatically. An admin may switch explicitly, and the switch is audited |
| Is `contacts.update` local only? | Treat it as outward until shown to never write to the provider |
| `messages.react` from agents is outward, so it needs a card | Keep it at launch; revisit with the team-only channel question in `ambient.md` |
| Vault per run versus per identity | Per run: one active credential per server URL, and archiving it is the revoke |
| Run lifetime | 2 hours. Approval waits don't need the key, because the server performs approved actions |
| Linear connection | OAuth app with workspace install, in AB-8. GitHub reuses the work connection |
| Should agents be able to start other agents (`runs.start` under a run key)? | No at launch, which matches `agent-identities.md` "no loops" |
