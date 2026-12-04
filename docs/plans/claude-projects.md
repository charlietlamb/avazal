# Claude captains: design

> Unshipped Workspace proposal. This is not part of the Ledger MVP. See the [Ledger plan](../ledger/plan.md) for current product scope.

Status: design only, written 2026-12-02 (round 3). Nothing is built. The owner picks before anything ships. Rounds 1 and 2 ([#1152](https://github.com/charlietlamb/avazal/pull/1152), [#1155](https://github.com/charlietlamb/avazal/pull/1155)) asked how to list or reach claude.ai Projects. This round starts again from the need, and replaces both. Their evidence is kept, in short, under [Evidence](#evidence).

Every claim is marked **[V]** (verified in code or in a vendor's own docs, fetched 2026-12-02) or **[I]** (inferred, not checked).

## Answer

The owner doesn't need claude.ai Projects. They need **captains**: a named agent with its own face, that keeps its context between runs, that people can hand work to from Slack and todos, and whose runs they can watch. Avazal already owns three of those four parts (the identity, the routing and the run feed). The missing part is that **an identity's context never reaches its runs**.

**Recommended: Avazal owns the captain, and Claude Managed Agents is its runtime.** A captain is the existing agent identity plus its context: instructions, knowledge files, repositories, memory and Avazal itself as a tool. Avazal materialises it as one Managed Agent per Claude connection, with a memory store, mounted files and repos, and a vault credential for Avazal's MCP server. It re-syncs on edit and pins the agent version on every run. The run proves which context it used, because the session object returns the agent snapshot and its resources. No claude.ai credential is ever needed, and nothing depends on an API Anthropic doesn't offer.

## 1. The real need

What the code and the earlier work show:

| Need | Where it comes from | Avazal today | claude.ai Projects |
| --- | --- | --- | --- |
| **A named agent with a face**, the same in Avazal and Slack | Capy captains (`capy.ts` `captains`, `capy-avatar.ts`), the identities plan (#863, #941) | **Built [V].** `agent_identities` has name, handle, picture and posting. Run cards and Slack posts use the fronting identity (`apps/server/src/agents/run-slack.ts`, `packages/schema/src/agents/identity.ts`) | A project has a name and no avatar [V] |
| **Durable context**: instructions, files, repos, memory | Why a Capy captain or a Project is worth picking over a bare harness | **Missing.** `instructions` is stored (2,000 chars) but only reaches the MCP server's `instructions` for keys (`apps/server/src/public/mcp/mcp-server.ts:76`). Runs never see it. `run-slack.ts:39` builds harness personas with `instructions: ""` [V] | Yes: 16,000-char instructions, `MEMORY.md`, repos, files, environment [V] |
| **A target to send work to** from Slack and todos | Cloud sessions (#803 to #825), todo handoffs, `IdentityRouter` | **Mostly built [V].** `@handle` and thread replies route to an identity (`identity-router.ts`). The picker lists identities (`agent-choices.ts` `identityChoice`), but only with mode `assign`. Only Capy captains get `start` | Only from inside claude.ai. No external start, except a scheduled task's API trigger [V] |
| **Visibility into its runs** | The run feed, run cards, captain `crew` and `status` | **Built for Managed Agents [V]:** SSE events, follow-ups, cancel (`claude.ts`) | None from outside. A routine fire returns only a session URL [V] |

So the root need is a captain whose context actually reaches its runs. The parts specific to claude.ai Projects are incidental: the claude.ai UI, the single-user ownership, and billing on a Pro/Max plan. They are also the parts Anthropic doesn't let a third party reach.

## 2. Designs evaluated

### A. Avazal owns the captain, materialised as a Managed Agent (recommended)

What Anthropic supports today, on `anthropic-version: 2026-10-21` with `anthropic-beta: managed-agents-2026-04-01` unless noted [V]:

- **Agent** ([create](https://platform.claude.com/docs/en/api/beta/agents/create), [update](https://platform.claude.com/docs/en/api/beta/agents/update), [setup](https://platform.claude.com/docs/en/managed-agents/agent-setup)): `name` (≤256), `description` (≤2,048), `system` (≤100,000 chars), `model`, `tools` (≤256), `skills`, `mcp_servers` (≤20, each referenced by an `mcp_toolset`), `metadata` (16 pairs, keys ≤64, values ≤512). `POST /v1/agents/{id}` updates it. "Updating an agent generates a new version when the configuration changes", and a no-op makes no version. Supplying the last-read `version` makes the update conditional. `GET /v1/agents/{id}/versions` lists history. Archive is one-way.
- **Session** ([create](https://platform.claude.com/docs/en/api/beta/sessions/create)): `agent` is an id (latest version) or `{type: "agent", id, version}` to pin one. `resources` holds `file` (`file_id`, `mount_path`), `github_repository` (`url`, `authorization_token`, `checkout`, `mount_path`) and `memory_store` (`memory_store_id`, `access`, `instructions` ≤4,096). Also `vault_ids`, `metadata`, `budget` (a USD ceiling) and `initial_events` (≤50).
- **Proof** ([retrieve](https://platform.claude.com/docs/en/api/beta/sessions/retrieve)): a session returns `agent` as "a resolved snapshot … including `id`, `version`", plus `system`, `tools`, `skills` and `mcp_servers`, as well as `resources`, `vault_ids`, `metadata` and `usage`.
- **Memory** ([memory](https://platform.claude.com/docs/en/managed-agents/memory)): workspace-scoped memory stores, mounted as a directory the agent reads and writes, with an immutable version per change. Store calls use **`agent-memory-2026-07-22` instead of** the managed-agents beta (sending both is a 400). Attaching a store to a session uses the managed-agents beta.
- **Files** ([Files API](https://platform.claude.com/docs/en/build-with-claude/files)): GA, with no beta header needed (`files-api-2025-04-14` still works). 500 MB per file, 1 TB per organization, workspace-scoped. PDF, plain text and images. Convert other formats to text. Mounted read-only under `/mnt/session/uploads`.
- **Skills** ([skills guide](https://platform.claude.com/docs/en/build-with-claude/skills-guide), [MA skills](https://platform.claude.com/docs/en/managed-agents/skills)): `POST /v1/skills` and `/v1/skills/{id}/versions`. A version is a full snapshot under 30 MB. Skills are workspace-scoped and attach through the agent's `skills`.
- **Vaults** ([vaults](https://platform.claude.com/docs/en/managed-agents/vaults)): `static_bearer` and `mcp_oauth` credentials keyed by `mcp_server_url`. "When the agent connects to a server at that URL at session runtime, the token is injected automatically." They are workspace-scoped and attached by `vault_ids`.
- **Claude Code cloud environments and claude.ai Projects cannot take this context from Avazal.** Their APIs (`/v1/code/sessions`, project docs) need a claude.ai OAuth token, which a third party may not hold (see [Evidence](#evidence)) [V].

Needs met: all four. Identity and avatar from `agent_identities`. Context from agent + resources. Send work through the picker, todos and Slack. Runs through the existing SSE harness.

### B. Invert it: Avazal as a connector inside claude.ai or Claude Code

- Custom connectors (remote MCP) exist on Free (one connector), Pro, Max, Ultra, Team and Enterprise. On Team only Owners add them, and members then connect individually. Auth is OAuth or "fixed credentials such as API keys … configured as request headers" ([help](https://support.claude.com/en/articles/11175166)) [V].
- **Connectors are per account, not per project.** "Cloud threads get their MCP tools from the connectors on your claude.ai account" ([Projects](https://code.claude.com/docs/en/claude-projects)) [V].
- **A project can't watch for work.** Scheduled tasks run at most hourly ("Expressions that run more often than once per hour are rejected"), and the only event triggers are API and GitHub ([scheduled tasks](https://code.claude.com/docs/en/web-scheduled-tasks)) [V]. Polling Avazal's `inbox_next` hourly gives an hour of latency and burns plan usage on empty polls.
- **Avazal's MCP already fits as the return channel.** `/mcp` serves tools generated from `PUBLIC_OPERATIONS`, including `inbox` (`asks_list`, `inbox_next`) and `send` (`messages_create`). An `avz_` key minted for an identity (`POST /v1/agents/identities/:id/keys`) posts with that identity's name and avatar through `IdentityRefinementLive` [V]. Avazal has no OAuth for `/mcp` yet (E4 in `agent-access.md` is not built), so a claude.ai connector would use the key as a header [V for the docs, I that it works with `x-api-key`].

Needs met: identity in Slack (yes, through the key), durable context (yes, in claude.ai), send work (no, it pulls at best hourly), runs (no, only self-reports). It is a good **complement** to A for people who live in claude.ai, not a root fix.

### C. "Sign in with Claude" for third-party apps

- **None exists for claude.ai accounts.** "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications … developers may not collect, store, or intermediate Claude.ai credentials or session tokens" ([legal](https://code.claude.com/docs/en/legal-and-compliance)) [V]. The help center says builders should "use API key authentication through Claude Console … You can also offer linked billing" ([help](https://support.claude.com/en/articles/13189465)) [V].
- **Claude Platform OAuth** (beta, launched 2026-11-17) is real and permitted, but it is not that ([overview](https://platform.claude.com/docs/en/manage-claude/oauth-apps/overview), [linked billing](https://platform.claude.com/docs/en/manage-claude/oauth-apps/linked-billing)) [V]:
  - A Console Admin or Billing member links their **Console organization** to the app at `auth.claude.com`. The app gets the `billing:attribution` scope. Requests run in the **app's** organization and are billed to the customer through `anthropic-user-profile-id` plus `billing_policy.bill_to: "user_profile"` (beta `user-profiles-billing-2026-10-01`).
  - "Claude Managed Agents | No." Messages and chat completions only.
  - "Claude subscription plans (Pro, Max, Ultra, Team, and Enterprise) can't be linked."
  - It has no project, agent or claude.ai scopes, and it needs Workload Identity Federation for the back end (no client secrets) and Anthropic review to go live.
- No partner program with project scopes was found [I: absence in search, not a statement from Anthropic].

Needs met: none today. It's worth watching: if linked billing adds Managed Agents, design A can drop the pasted key (phase 5).

### D. Hybrids and the round 2 route

- **D1. Project scheduled task with an API trigger, pasted into the Routine form** (round 2's recommendation). It runs on the user's plan, as them, in the project [V]. The API trigger on a *project* task is undocumented [I]. Fire text arrives as untrusted `<routine-fire-payload>` data [V]. It returns only `claude_code_session_id` and `claude_code_session_url`, with no events [V]. Limits are 30 fires an hour per task and 100 per account [V]. Projects are single-user [V].
- **D2. A + B.** Avazal owns the captain and runs it on Managed Agents (A), and the same identity key goes into claude.ai as a connector for people who also work there (B). The B half needs no code: it is Settings → Identities → Keys today.
- **D3. A with D1 as an alternative runtime.** An identity can front a Routine connection instead of a Claude API connection, for "run this on my plan". Avazal can then pass the captain's context only as fire text that the saved prompt opts into, and gets no events back. It's possible, but the context is second-class there.

### Ranked comparison

| Rank | Design | Face | Context reaches runs | Send work | See runs | ToS | Plans | Reliability | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **A. Avazal captain → Managed Agent** (+ D2 at no cost) | Yes, Avazal's | Yes, pinned version, provable | Picker, todos, Slack | Full SSE, follow-ups, cancel | Intended use of a Console key | Any Console org with Managed Agents. Not Pro/Max usage | Public beta APIs Avazal already calls | Phase 1 small, full medium |
| 2 | D1. Project task + API trigger | Avazal label only | Yes, in claude.ai, unprovable | Picker (fire) | Link only | Allowed (task token only) | Pro/Max/Ultra (rollout), Team/Enterprise if enabled | Research preview. Project API trigger unconfirmed | None to try, small to label |
| 3 | B. Avazal as connector, project pulls | Yes, via identity key | Yes, in claude.ai | Hourly at best | Self-report only | Allowed | All claude.ai plans | Depends on the model calling tools | None (key) to small (OAuth E4) |
| 4 | C. Claude Platform OAuth | n/a | n/a | n/a | n/a | Allowed | Console orgs billed directly, not subscriptions | Beta | Medium, solves billing only, not for Managed Agents |
| — | Compliance API, Claude Code's OAuth client, `sessionKey` cookie | — | — | — | — | Enterprise-only and privacy-scoped, or **prohibited** | — | — | Don't build |

## 3. Recommended design: Avazal captains on Managed Agents

### Model

A captain is an `AgentIdentity` with a **context**. There is no new top-level object, so identity, posting, reach, audience, keys and Slack routing stay exactly as built.

```ts
export const CaptainContext = Schema.Struct({
  instructions: Schema.String.pipe(Schema.maxLength(16_000)),
  files: Schema.Array(KnowledgeFileId),
  repositories: Schema.Array(RepositoryRef),
  memory: Schema.Boolean,
  avazalTools: Schema.Boolean,
});
```

- `instructions` moves into the context and its limit rises from 2,000 to 16,000, the same as Projects. The MCP server keeps reading it.
- `files` are Avazal-stored knowledge files (the existing files storage). They are uploaded to Anthropic per connection.
- `repositories` are `owner/repo` refs resolved through `RepoAccess`, as Codex does (`packages/agents/src/ports/repo-access.ts`).
- `memory` gives the captain one memory store per Claude connection, so learning outlives each run.
- `avazalTools` attaches Avazal's `/mcp` with an identity-scoped `avz_` key in a vault, so the captain can read the todo or thread it was sent and reply as itself.

The materialisation is one row per `(identity, connection)`, in a new `captain_agents` table:

| Column | Meaning |
| --- | --- |
| `identity_id`, `connection_id` | The key |
| `agent_id`, `agent_version` | The Managed Agent and the version last written |
| `memory_store_id`, `vault_id`, `key_id` | Created on first sync, `key_id` is the minted `avz_` key |
| `files` | `{ avazalFileId, sha256, anthropicFileId }[]` |
| `context_hash` | A hash of the context plus Avazal's base system prompt |
| `synced_at`, `sync_error` | For the status pill |

### Sync

`CaptainSync.ensure(identity, connection)` runs on identity save (a background job per fronted Claude connection) and again, cheaply, before every run:

1. If `context_hash` matches and `agent_version` equals the agent's current `version`, do nothing.
2. Otherwise, upload new or changed files (by `sha256`) and delete removed ones. Write the agent with `POST /v1/agents/{id}` and the stored `version`. On a version mismatch, re-read and overwrite: Avazal is the source of truth, and the sync records "Edited outside Avazal, replaced". When there's no row, find the agent by `metadata.avazal_identity` before creating one, so a lost row heals instead of duplicating.
3. Agent fields: `name` is the identity name, `system` is Avazal's base prompt plus the instructions, `metadata` holds `avazal_identity`, `avazal_org` and `avazal_context`, `skills` are reserved for phase 4, and `mcp_servers` + `mcp_toolset` hold Avazal's `/mcp` when `avazalTools` is on.

### Run

`claude.ts` `start` creates the session with `agent: { type: "agent", id, version }`, plus `resources` (files, repos with the `RepoAccess` token, memory store), `vault_ids` and `metadata: { avazal_request, avazal_identity, avazal_context }`. The run row stores `agent_version` and `context_hash`. Other harnesses get the instructions prepended to the prompt, so a captain degrades gracefully on Codex, Cursor, Devin and Hoplite instead of losing its context.

### UX end to end

1. **Connect:** unchanged. Paste a Console key in Settings → Coding agents.
2. **Create a captain:** Settings → Identities → New. Name, handle and picture as now, then a new **Context** section (instructions, knowledge files, repositories, memory on or off, "Can use Avazal"). Fronts is set to the Claude connection. On save, the row shows "Syncing…", then "Ready · v3".
3. **Send work:** the composer picker and the todo agent field list the captain with its picture and modes `assign` and `start`. Slack `@handle …` or a reply in its thread starts or follows up a run through `IdentityRouter`.
4. **See runs:** the run card posts as the captain (built). The run header shows "Context v3 · 4 files · 2 repos · memory", and its tooltip links to the agent in the Console. The captain row shows `working` or `idle` with a `crew` count from `GET /v1/sessions?agent_id=…&statuses=running` [V that the filter exists].
5. **Slack avatar:** unchanged, through the SharedBot persona.

### Auth, terms, plans and reliability

- Auth is the team's Console key, as now. The `avz_` key in the vault is minted for the identity, capped by `IdentityRefinementLive` and the owner's role, and revoked when the identity is deleted or `avazalTools` is turned off.
- Terms: this is the documented purpose of a Console key and Managed Agents. No claude.ai credential is involved.
- Plans: any Console organization with Managed Agents access, billed per token to that org. Pro/Max/Team subscription usage can't pay for it. Max, Ultra and Team monthly API credits can fund the Console org that the key belongs to, per the help center's note about those credits [I: not re-verified for Managed Agents].
- Reliability: public beta APIs that the harness already calls. Two betas are involved (`managed-agents-2026-04-01`, `agent-memory-2026-07-22`), so both get a constant next to `ANTHROPIC_VERSION`.

### Where it plugs in

| Change | File |
| --- | --- |
| `CaptainContext`, limit to 16,000 | `packages/schema/src/agents/identity.ts`, `identity-api.ts` |
| `captain_agents` table and repository | `packages/db/src/schema/auth/captain-agents.ts` (new), `packages/agents/src/repositories/captain-agents.ts` (new) |
| `StartInput.captain: { identityId, context, materialised } \| null` | `packages/agents/src/harness/harness.ts` |
| An optional `HarnessClient.materialise` for the Claude API route, the rest unchanged | `harness.ts`, `packages/agents/src/harness/claude/claude-captain.ts` (new) |
| Pinned agent, resources, vaults, metadata | `packages/agents/src/harness/claude/claude.ts` (`start`, `agentFor`) |
| Instruction prefix for other harnesses | `packages/agents/src/harness/captain-prompt.ts` (new) |
| `CaptainSync` service and job | `packages/agents/src/services/captain-sync.ts` (new), wired in `apps/server/src/layers/agents.ts` |
| Resolve an `Identity` ref to a run with its captain | `packages/agents/src/services/run-control.ts` (`RunDraft`, around lines 167 and 405), `apps/server/src/routes/chat/todo-agents.ts` |
| `start` mode for identities fronting a ready Claude connection | `apps/server/src/agents/agent-choices.ts` (`identityChoice`) |
| Captain status and crew | `packages/agents/src/services/run-captains.ts`, or a field on the identity list |
| Context section and sync pill | `apps/web/src/components/settings/agents/identities/` (`instructions-field.tsx`, new `context-*` fields, `identity-status-pill.tsx`) |
| Slack starts a run when no run is bound | `apps/server/src/agents/identity-router.ts` |

The `targets`/`captains` port stays as it is. Managed Agents captains from round 1 (listing Console-made agents) become unnecessary, because the captains are Avazal's.

## 4. Edge cases

| Case | Handling |
| --- | --- |
| Sync drift (someone edits the agent in the Console) | The version check catches it, Avazal overwrites, and the sync row records it. Runs always pin the version Avazal wrote |
| Sync fails midway | Files upload before the agent update, and the row is written last. A failed run-time sync starts the run on the last good pinned version and flags "Context out of date" on the card |
| Identity renamed | Agent `name` updates on the next sync. Authorship is by `identityId` (I1), so history is untouched |
| Identity deleted or disabled | Archive the agent (one-way, existing sessions continue), archive the memory store (read-only), delete uploaded files and the vault credential, revoke the key |
| File removed or replaced | Diff by `sha256`, delete the Anthropic file. Running sessions keep their mount [I] |
| Connection key rotated to another org or workspace | Agents, files, stores and vaults are workspace-scoped [V]. A new key in a different workspace means fresh materialisation: detect it on a 404 for `agent_id` and re-create. The old org's objects are orphaned, so list "Clean up old Claude workspace" |
| Several Claude connections | One `captain_agents` row each. A captain fronting a `Harness` materialises lazily on the connection a run uses |
| Team vs personal | `scope: personal` captains are seen and edited by their owner, `org` captains by `agent: ["manage"]` (built). The materialised agent lives in the connection's org, so a personal identity on a team key is visible to that org's Console users. Say so in the dialog |
| Cost and billing | Every run bills the connection's Console org per token. Set `budget` from an optional per-captain cap. Show `usage.list_cost` from the session on the run card [V that the field exists] |
| Concurrent runs | Each session pins a version, so an edit mid-run changes nothing in flight. Memory stores are shared read-write across concurrent sessions [I: no documented locking]. Use separate paths per run (`runs/<request>.md`) and one `MEMORY.md` that only the latest run rewrites |
| Proving the context | `GET /v1/sessions/{id}` returns `agent.version` and `resources`. Compare them with the run row's `agent_version` and `context_hash` and show "Verified" on the card |
| Secrets in memory | Anthropic warns never to store credentials in memory stores. Avazal's base system prompt says so, and the `avz_` key stays in the vault, never in env or memory |
| Prompt injection from Slack text | Unchanged from identities: the prompt is the routed message, and the captain's tools are capped by its scopes and reach |

## 5. Phased plan

| Phase | Scope | Done when |
| --- | --- | --- |
| **P1 · Instructions reach runs** (small, shippable) | Raise the limit to 16,000. `captain_agents` with only agent fields. `CaptainSync` for `system` and `name`. Pin `{id, version}` on `POST /sessions`. Store `agent_version` on the run. Identities fronting a Claude connection get `start`. Other harnesses get the instruction prefix | A captain's instruction ("start every reply with MARKER") shows in a Claude run started from the picker and from a todo, the run row's version equals the session's `agent.version`, and an edit bumps the version |
| P2 · Memory and Avazal tools | Memory store per row (`agent-memory-2026-07-22`), vault with an identity `avz_` key, `mcp_servers` for `/mcp`. Slack `@handle` starts a run when none is bound | A second run recalls a fact the first wrote, and the captain replies in the Slack thread as itself through MCP |
| P3 · Knowledge and repos | Context files (uploaded, diffed by hash, mounted). Repos through `RepoAccess` as `github_repository` | A run reads a knowledge PDF and opens a PR on the captain's repo |
| P4 · Status, history, skills | `crew` and `status` from sessions by `agent_id`. A captain page with its runs. Skills uploaded as versions | The picker shows "working · 2" and a skill runs |
| P5 · Optional | A Routine connection as an alternative "runs on my plan" runtime (D3). Linked billing if Anthropic adds Managed Agents to it. OAuth for `/mcp` (E4) so the claude.ai connector of D2 needs no pasted key | Decided when needed |

## 6. Live checks for the owner

All on the owner's own Console key, in a throwaway workspace or with throwaway objects. None touches claude.ai. `H` stands for `-H "x-api-key: $KEY" -H "anthropic-version: 2026-10-21" -H "content-type: application/json"`.

1. **Versioned agent.** `curl $H -H "anthropic-beta: managed-agents-2026-04-01" https://api.anthropic.com/v1/agents -d '{"name":"zz-captain-check","model":"claude-sonnet-5-5","system":"Start every reply with MARKER-1.","tools":[{"type":"agent_toolset_20260401"}]}'`. Then update it with `"system":"…MARKER-2","version":1` and check that it returns `version: 2`. Repeat with `"version":1` and note the error status (expected 409 [I]).
2. **Pinned session proves its context.** Create a session with `"agent":{"type":"agent","id":"<id>","version":1}` and your environment id. Send "hi", then `GET /v1/sessions/<id>`, and check that `agent.version` is 1 and the reply starts with MARKER-1.
3. **Memory store.** `POST /v1/memory_stores` with **only** `anthropic-beta: agent-memory-2026-07-22`. Attach it with `resources:[{"type":"memory_store","memory_store_id":"…"}]`. Ask the agent to write a fact, then check that a second session reads it.
4. **Avazal tools through a vault.** In Avazal, create a throwaway identity with read-only scopes and mint a key. `POST /v1/vaults`, then add a `static_bearer` credential for `https://api.avazal.com/mcp`. Create a session with that vault and an agent override whose `mcp_servers` has Avazal. Ask it to call `whoami`. Revoke the key afterwards. This also confirms whether Avazal's `/mcp` accepts `Authorization: Bearer avz_…` from Anthropic's egress (expected yes [I]).
5. **Clean up.** Archive the agent and the memory store, and delete the vault.

## Evidence

Carried from rounds 1 and 2, all [V] unless marked:

- Avazal's Claude connection is a Console key: `PROVIDERS.anthropic.key.prefixes = ["sk-ant-"]` with no OAuth. `claude.ts` sends `x-api-key` and `managed-agents-2026-04-01`, lists `/environments` as targets, and finds or creates `Avazal · <model>` agents with `GET /agents?limit=100`. `HARNESS_INFO.claude.captains` is `false`.
- No list-projects API is allowed. Claude Code 2.1.334 (binary strings) reads one project through `/api/organizations/:org/projects/:uuid/…` with a claude.ai OAuth token (`user:projects:read`), and the uuid arrives from `CLAUDE_PROJECT_UUID`, set by claude.ai. There is no list call, and the model can't pick or switch a project.
- Terms: no claude.ai login in third-party apps, and no collecting or intermediating claude.ai credentials or session tokens ([legal](https://code.claude.com/docs/en/legal-and-compliance)).
- The Compliance API lists claude.ai projects, but it is Enterprise-only, org-wide, and meant for compliance, so it's wrong for a picker.
- Naming a project in a prompt binds nothing: Managed Agents sessions have no project field, and routine fire text is untrusted data.
- A routine token fires one task only, which makes holding it allowed. Scheduled tasks belong to one account and bill its plan. Projects belong to one user. Deleting or archiving a project turns its tasks off.

## Verified vs inferred

Verified: every Anthropic field, limit, beta header and quote above (docs fetched 2026-12-02); Avazal's identities, routing, picker modes, MCP tools and keys, and that identity instructions never reach runs (source at `f190716`); that linked billing excludes Managed Agents and subscription plans; that claude.ai connectors are per account and scheduled tasks run at most hourly.

Inferred: the exact error status for a stale agent `version`; that removed files stay mounted in running sessions; memory-store behaviour under concurrent writers; that Anthropic's MCP egress sends a vault bearer that `/mcp` accepts; that Max, Ultra and Team monthly API credits can fund Managed Agents usage; that no partner program with project scopes exists; whether a project scheduled task offers an API trigger (only matters for D1 and D3).
