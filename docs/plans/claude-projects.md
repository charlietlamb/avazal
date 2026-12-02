# Claude projects and captains: research

Status: research only, written 2026-12-02. Nothing is built. The owner decides.

Question: can Avazal list Claude "projects" for the run picker, the way the Capy harness lists Capy projects (`/projects`) and captains (`/captains`)?

## Answer

Not claude.ai projects, through any route Avazal is allowed to use. Avazal does already hold a key that reaches the Claude resource that does the captain's job: **Managed Agents agents** (`GET /v1/agents`). Each has a name, description, system prompt, model, tools, skills and free-form metadata. Avazal already calls this endpoint to find or create its own `Avazal · <model>` agents. The recommended route is to show a team's own agents as Claude captains, with environments staying as the target, as they are today.

## What Avazal holds today (verified in code)

- The Claude connection is a pasted Console API key, not OAuth. `PROVIDERS.anthropic` in `packages/schema/src/agents/connections/providers.ts` has `key.prefixes: ["sk-ant-"]` and no `oauth` block. Only Hoplite has OAuth.
- `packages/agents/src/harness/claude/claude.ts` sends `x-api-key` with `anthropic-beta: managed-agents-2026-04-01` to `https://api.anthropic.com/v1`. Its probe lists `/environments` as targets, `start` creates a `/sessions` against an agent from `ensureAgent`, and `ensureAgent` already runs `GET /agents?limit=100`.
- `routine-route.ts` fires `/v1/claude_code/routines/{id}/fire` with the routine's own bearer token. That token fires one routine and does nothing else.
- `HARNESS_INFO.claude.captains` is `false` in `packages/schema/src/agents/runs/catalog.ts`, so the web picker (`apps/web/src/agents/use-run-captains.ts`) never asks.

## Ranked options

| # | Route | Data | Auth and UX | Reliability | ToS / legal | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Managed Agents agents as captains** (recommended) | name, description, system prompt, model, metadata. No avatar, so Avazal keeps one in `metadata`. Sessions per agent via `GET /v1/sessions?agent_id=` | Existing API key, nothing new for the user | Documented public beta API. Avazal already calls it | None, it is the intended use of a Console key | Small: one harness method, one schema, one catalog flag |
| 2 | Derive or group manually in Avazal | Whatever Avazal stores: a name and icon per environment, or saved agent presets | None | Fully ours | None | Small to medium. Overlaps with agent identities (`docs/plans/agent-identities.md`) |
| 3 | Compliance API projects | claude.ai projects: custom instructions, knowledge docs, attachments | Enterprise-only Compliance Access Key (`read:compliance_user_data`), org-wide, set up by an admin | Documented and stable | Allowed for compliance use. Showing every member's projects to the run picker is a privacy and scope problem | Medium, Enterprise customers only |
| 4 | Reuse a claude.ai OAuth token (Claude Code's client) | claude.ai project detail, docs, files, knowledge search | Would need Claude Code's OAuth client id and claude.ai sign-in | Private, versioned with Claude Code | **Prohibited** (see below) | Do not build |
| 5 | claude.ai web endpoints with a `sessionKey` cookie | Full project list (`/api/organizations/{org}/projects`) | Copying a browser cookie | Breaks without notice | **Prohibited** (see below) | Do not build |

## Evidence

### Routes 4 and 5 are ruled out by Anthropic's terms

From [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), fetched 2026-12-02:

> Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users. Moreover, developers may not collect, store, or intermediate Claude.ai credentials or session tokens — sign-in to a Claude account must complete through Anthropic's own flow.

That covers both reusing Claude Code's OAuth client and storing a `sessionKey` cookie. Community tools that do either (for example `claude-projects-mcp-server`) are local, single-user tools, not products. No probe of these endpoints was run.

### What Claude Code itself calls (npm `@anthropic-ai/claude-code@2.1.334`)

The npm package is now a stub (`bin/claude.exe`, `install.cjs`, `sdk-tools.d.ts`). The code ships in `@anthropic-ai/claude-code-linux-x64@2.1.334` as a Bun-compiled binary, `package/claude` (417 MB). These findings come from `strings` on that binary.

- OAuth config: `BASE_API_URL:"https://api.anthropic.com"`, `CLAUDE_AI_AUTHORIZE_URL:"https://claude.com/cai/oauth/authorize"`, `TOKEN_URL:"https://platform.claude.com/v1/oauth/token"`.
- Scopes requested: `org:create_api_key`, `user:profile`, `user:inference`, `user:sessions:claude_code`, `user:mcp_servers`, `user:file_upload`, `user:plugins`, `user:projects:read`, `user:projects:write`, `user:privacy_consents:write`, `org:desktop_config`. The upgrade notice reads: "Upgraded your claude.ai login to include project access (user:projects:read, user:projects:write). This lets the session read and write the project's knowledge docs on claude.ai."
- The project client (errors are named `ProjectsApiError`) builds `/api/organizations/:orgUUID/projects/${uuid}${suffix}` for `/detail`, `/detail?include=melange_memory`, `/docs`, `/docs/{doc}`, `/files/{file}/extracted`, `/files/{file}/raw` and `/kb/search`. It uses `auth:"teleport-org"` and `anthropic-beta: oauth-2025-04-20`. Teleport-org auth sends the claude.ai OAuth bearer plus `x-organization-uuid` and substitutes `:orgUUID`. Inside a cloud session the same calls go through `POST /v2/ccr-sessions/-/chat-project` with the session JWT.
- **No list-projects call exists.** The project uuid arrives from outside, through `CLAUDE_PROJECT_UUID` / `CLAUDE_CODE_PROJECTS_SESSION`, which claude.ai sets when it starts a cloud session from a project. The only `list_projects` strings belong to the Claude Design tool, a different product.
- Cloud session endpoints (`/v1/code/sessions`, `/v1/code/triggers`, `/v1/environment_providers`, `/v1/environments/bridge`) also use the claude.ai OAuth token, so they hit the same prohibition. None of them returns projects.

So even with permission, the OAuth route only reads one project whose id is already known. It cannot build a picker.

### Compliance API

[Compliance content data](https://platform.claude.com/docs/en/manage-claude/compliance-content-data): list projects, get details, list attachments, get document content, plus delete. It is Enterprise-only and needs a Compliance Access Key (`sk-ant-api01-…`) with `read:compliance_user_data`. Admin keys are refused. It is not read-only: `delete:compliance_user_data` deletes classic projects. `is_coordinated: true` means a project in "the new projects experience", not remote sessions, so it does not group Claude Code sessions.

### Managed Agents

- [List agents](https://platform.claude.com/docs/en/api/beta/agents/list): `GET /v1/agents`, `limit` up to 100, `page` cursor, `include_archived`. Fields include `id`, `name`, `description`, `system`, `model {id, effort, speed}`, `metadata`, `archived_at`, `version`, `tools`, `skills`, `mcp_servers` and `multiagent`.
- [List sessions](https://platform.claude.com/docs/en/api/beta/sessions/list): filters on `agent_id` and `statuses` (`rescheduling`, `running`, `idle`, `terminated`). There is no environment filter.

## Build plan for route 1 (not built)

1. `packages/agents/src/harness/claude/claude-frames.ts` (new): an Effect Schema for agents, `{ data: Array<{ id, name, description: NullOr, archived_at: NullOr, metadata: Record<string,string> }>, next_page: optional NullOr }`.
2. `claude.ts`, add `captains` to `claudeClient`:
   - Page `GET /agents?limit=100` with `Stream.paginateChunkEffect`, the way `capy.ts` pages `/captains`.
   - Drop archived agents and Avazal's own `Avazal · <model>` agents (`agentName`).
   - Status: one `GET /sessions?agent_id=…&statuses=running&statuses=rescheduling&limit=100` per agent with bounded concurrency. A non-zero count gives `status: "working"` with `crew` set to that count. Zero gives `status: "idle"` and `crew: 0`.
   - Avatar: read `metadata.avazal_avatar` (an emoji, or a preset id resolved the way `capy-avatar.ts` does) and fall back to all-null so the UI shows initials.
   - Ignore `targetId`, because agents are org-wide. Narrow by `metadata.avazal_environment` only if the owner wants that.
3. `start`: when `input.captainId !== null`, pass `agent: input.captainId` and skip `agentFor`, so the agent's own model and system prompt apply. Otherwise keep the current behaviour.
4. `packages/schema/src/agents/runs/catalog.ts`: set `claude.captains: true`. `RunCaptains` (30 s stale-while-revalidate), the `captains` route and the web picker already work generically.
5. Tests: `packages/agents/tests/claude-captains.test.ts`, mirroring `capy-captains.test.ts` (paging, archive and Avazal-agent filtering, status mapping, captain id passed through to `POST /sessions`).
6. Optional later: a `recent` for Claude from `GET /sessions?order=desc`, filtered by `metadata.avazal_request`.

To confirm against a live account, no special probe is needed. `ensureAgent` already calls `GET /v1/agents` with the stored key on every first Claude run. The owner can run `curl -H "x-api-key: $KEY" -H "anthropic-version: 2026-10-21" -H "anthropic-beta: managed-agents-2026-04-01" https://api.anthropic.com/v1/agents` with their own key to see what the picker would show.

## Verified vs inferred

Verified: the connection is key-only (source); the agents and sessions endpoint shapes (docs); the Compliance API terms (docs); the Claude Code scopes, project paths, auth mode, beta header, and the absence of a list call (binary strings); the third-party OAuth prohibition (legal page).

Inferred: that a team will define agents in Console that are worth picking. Today most orgs may only have Avazal's auto-created ones, in which case the picker is empty and route 2 (Avazal-side presets) becomes the way to fill it. Also inferred: that agents appear on the Console agents page with their names, which is likely but was not checked.
