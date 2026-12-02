# Claude projects and captains: research

Status: research only, written 2026-12-02. Nothing is built. The owner decides. A follow-up on sending work into a project, rather than listing projects, is in [Follow-up](#follow-up-sending-work-to-a-claude-project).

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

## Follow-up: sending work to a Claude project

Added 2026-12-02. The owner asked: "can we get creative if we mention in a prompt to give this to a project will this work". This section covers how to get Avazal work into a project without listing projects, and stays within the terms quoted above.

### Answer

Naming the project in the prompt does not work. The project has to be bound when the work is created, not when the prompt is read. One route does bind it, and it reuses what Avazal already has. In [claude.ai/code Projects](https://code.claude.com/docs/en/claude-projects), a cloud scheduled task created from a project "runs as threads in that project". A scheduled task (formerly a routine) can have an API trigger, and Avazal already connects routines by their fire URL and token (`routine-route.ts`). If a project's scheduled task allows an API trigger, the user creates one in the project and pastes it into Avazal's existing Routine form. Every Avazal run then becomes a thread in that project, with its instructions, memory, repositories and files. Avazal never sees a claude.ai credential, only a token that fires that one task. Whether the API trigger is offered for project tasks is not documented, so the owner has to check it first (check 1 below).

There are two different "project" products. **Projects** at claude.ai/code (public beta) are a coordinator conversation that starts cloud-session threads. That is what "give this to a project" means here. **Classic projects** are the claude.ai chat knowledge containers, which Claude Code reaches through its in-session Projects tool. Both are covered below.

### Ranked routes

| # | Route | Works? | Runs as | Project bound by | Avazal sees | Effort |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Project-bound scheduled task, fired by API** (recommended) | Likely. Needs live check 1 | The task owner's claude.ai account | The user, when they create the task in the project | Session id and URL from `/fire`, no events | None to try it with today's Routine form. Small for project labelling |
| 2 | Route 1 plus a self-report back to Avazal over its MCP server | Yes, if route 1 works and the user adds Avazal as a claude.ai connector | Same | Same | The run's own report: project name, request id, result | Small to medium |
| 3 | Paste a project link, store `{name, uuid}` | Only as a label and deep link | n/a | Nothing. No API Avazal may call accepts the uuid | Whatever the user typed | Small, but it does nothing alone |
| 4 | "Work in project X" in the prompt, Managed Agents session (Console key) | **No** | The Console API org, with no claude.ai identity | Nothing | Full events | n/a |
| 5 | "Work in project X" in the fire text of an unbound routine | **No** | The routine owner | Nothing. The model cannot attach a project | Session URL | n/a |
| 6 | Set `CLAUDE_PROJECT_UUID` in a cloud environment's variables | Do not build | The environment owner | An undocumented internal variable | Session URL | Private plumbing. It may be refused or change without notice |

### Evidence

Verified:

- **Who a routine runs as.** [Routines](https://code.claude.com/docs/en/routines): "Scheduled tasks belong to your individual claude.ai account. They are not shared with teammates, and their runs count against your account's usage and limits. Anything a scheduled task does through your connected GitHub identity or connectors appears as you." A task's config is a prompt, repositories, a cloud environment, connectors and a model. The token "is scoped to triggering that task only". So Avazal holding a fire URL and token is within the terms: it is not a claude.ai login or session token.
- **Project binding.** [Projects](https://code.claude.com/docs/en/claude-projects): "When you ask for scheduled work in a project, Claude creates a cloud scheduled task that runs as threads in that project and appears in its Scheduled tasks view." Routines: "In a project, a run can continue a thread rather than start a new session." Cloud threads get the project's repositories, files, instructions (up to 16,000 characters), memory (`MEMORY.md`), permitted connectors and environment.
- **Fire text is inert by default.** `/fire` takes an optional `text`, "wrapped in a `<routine-fire-payload>` block that labels it as untrusted data", and the saved prompt "must opt in to acting on fire text". A project name in that text cannot re-point the run, and the saved prompt has to say "do the task in the routine-fire-payload block".
- **The model cannot pick a project.** Claude Code 2.1.334 (`strings` on `@anthropic-ai/claude-code-linux-x64`): the Projects tool prompt begins "Read and write the claude.ai Project attached to this session". Its methods are `project_info`, `project_read`, `project_search`, `project_write` and `project_delete`. None of them lists or switches projects. Project context loads only when `CLAUDE_PROJECT_UUID` is set (`if(!s.CLAUDE_PROJECT_UUID)return`), and that variable is in the set the remote runner provides. In a cloud session the tool calls `/v2/ccr-sessions/-/chat-project` with `auth:"session-jwt"`, so the project is fixed by the session, not by the model. The tool is refused with `wrong_provider` without a first-party claude.ai login, and `allow_projects_tool` is `deniedUnder:["hipaa"]`.
- **Managed Agents sessions cannot reach claude.ai.** They run under the Console key (`x-api-key` in `claude.ts`). `POST /sessions` takes `agent`, `environment_id`, `title` and `metadata`, with no project field. They are not claude.ai accounts and have no project context.
- **Avazal sees little of a routine run.** `routineRoute` implements only `probe` (a URL regex) and `start` (returns `claude_code_session_id` and `claude_code_session_url`). It has no `events`, `find` or `send`, so Avazal cannot read what the thread did.
- **Projects facts.** A project "belongs to one user. You can't share a project with another user." Deleting it "turns off the project's scheduled tasks". Archived projects' scheduled tasks do not run. Uploads are up to 1,000 files and 2 GB at a time, with 480 MB per file and 10 folders. Team and Enterprise need an Owner to enable Projects and the scheduled tasks toggle (Organization settings > Capabilities > Remote sessions). Pro, Max and Ultra get Projects through a gradual rollout with a waitlist. Enterprise Standard and Chat seats have no Claude Code. Limits: 100 API fires per hour per account, 30 per hour per task.
- **Return channel.** Avazal serves MCP at `https://api.avazal.com/mcp` (`apps/server/src/public/mcp`, `docs/plans/agent-access.md`). A user can add it as a claude.ai connector, and routine runs "can use your connected MCP connectors".

Inferred, not checked:

- That a scheduled task created in a project can have an API trigger. The docs neither say so nor rule it out.
- Whether each fire starts a new thread or continues one, and whether the returned `claude_code_session_url` opens the thread inside the project.
- What `/fire` returns after the project is archived or deleted. A 4xx is likely, but the code is unknown.
- That a classic-project chat session gets `CLAUDE_PROJECT_UUID` set. Third-party analyses of the binary say the harness sets it and "the model never supplies a project ID".
- The exact Avazal MCP tool a run would use to report back. Avazal's public operations include message replies, but no "report run result" operation was found.

### Edge cases

| Case | Prompt only (4, 5) | Paste link (3) | Bound task (1, 2) |
| --- | --- | --- | --- |
| Wrong or ambiguous name | The model may claim it used the project. Nothing attaches | Avazal cannot check a name. The user types it | No names are resolved. The token is the project. Show the user-given label and the project name from the self-report |
| Project renamed | n/a | Stale label | Still works. Refresh the label from the next self-report |
| Project archived or deleted | n/a | Dead link | Its tasks stop. Map a `/fire` failure to "This project's task is off or gone. Reconnect it" and mark the connection broken. Avazal's routine probe is a regex today, so the first failed run is the signal |
| Made private, user not a member | n/a | n/a | Projects are single-user, so neither can happen. The real question is who may fire it: anyone in Avazal who can use the connection acts as the task owner. Limit a project connection to its owner, or label it "runs as <owner>" |
| Team vs personal org, several claude.ai orgs | n/a | The uuid alone does not say which org | The task belongs to the account and org it was created in, and the token pins both. Nothing to choose |
| Console key vs claude.ai login | A Console key never reaches claude.ai | n/a | Unaffected. Bound tasks use only the routine token and run as the claude.ai user who created them, independent of the Avazal workspace's Console key |
| Pro/Max vs Team/Enterprise | n/a | n/a | Pro/Max: gradual rollout and waitlist. Team/Enterprise: an Owner enables Projects and scheduled tasks, and custom roles need the scheduled tasks permission. Enterprise Standard/Chat seats have no Claude Code. HIPAA orgs deny the classic Projects tool. Usage comes from the owner's plan, and projects use it faster. Show the vendor error text when a fire is refused |
| Large project files | n/a | n/a | The project holds them (2 GB uploads, 480 MB per file), and threads read them in place. Avazal sends only the task text and links, never file contents. Keep the fire `text` short. Its size limit is undocumented |
| Model ignores the instruction | It cannot follow it anyway | n/a | The binding does not depend on the model. Project instructions, memory and repositories load at thread start. Only the self-report depends on the model, and a missing report means "unconfirmed", not failed |
| Proving the project was used | Impossible | Impossible | From the fire response alone, it cannot be proved. Ask for a self-report (route 2) with the Avazal request id and the project name. The thread also shows in the project's Overview pane, and threads' pull requests come from the owner |
| Rate limits | n/a | n/a | 30 fires per hour per task, 100 per hour per account. Map 429 to "Claude's hourly limit for this project. Try later" |

### Live checks for the owner (own account, nothing shared)

1. In claude.ai/code, open Projects and create a throwaway project with one instruction line, such as "Always begin replies with PROJECT-MARKER". In the project conversation, ask: "Create a scheduled task with only an API trigger. Its prompt: do the task in the routine-fire-payload block, and say which project you are in." Open the task in the Scheduled tasks view and see whether the API trigger panel offers **Generate token**. This is the check everything else depends on.
2. Fire it from a terminal with the task's own token:
   `curl -sS -X POST "$FIRE_URL" -H "Authorization: Bearer $TOKEN" -H "anthropic-version: 2026-10-21" -H "anthropic-beta: experimental-cc-routine-2026-04-01" -H "content-type: application/json" -d '{"text":"Reply with the project name and avazal-check-1."}'`
   Then check that the returned URL opens a thread listed in the project's Overview, that the reply starts with PROJECT-MARKER and names the project, and that firing twice gives two threads or one.
3. Paste the same fire URL and token into Avazal's Settings > Coding agents > Routine form and start a run, to confirm the existing route works end to end.
4. Archive the project and fire once, then delete it and fire once, and note each HTTP status.

### Recommended design

**UX.** In the Claude connect dialog, offer "Send to a Claude project" next to "Routine". Show three steps with a copy button: in your project, paste "Create a scheduled task with only an API trigger that does the task in the routine-fire-payload block and starts its reply with the project name"; then copy the API trigger URL and token; then paste them here with a name for the project. The run picker lists these connections as Claude captains: the project name, an avatar or initials, and "runs as <owner>". Picking one fires its task. The run row links to the returned thread URL and shows "In <project>" once a self-report confirms it, or "Sent to <project>" until then.

**Data model.** No new secret. `RoutineSecret` and the `Routine` access stay as they are. Add an optional `project: { name: string, url: NullOr<string> }` to the Routine connection's Avazal-side record. The name is user-entered and refreshed from self-reports. The URL is an optional pasted link, used only as a deep link and never sent anywhere. Never store a claude.ai uuid as if it were a key.

**Harness.** `routineRoute.probe` keeps its regex. Give its client a `captains` that returns one captain built from the stored project label, with no vendor call. This needs the label passed in, or a small Avazal-side captains source for Routine connections, so the generic `RunCaptains` and picker work unchanged. `start` adds the Avazal request id and a reply instruction to `text`. Map `/fire` 404/410/403/429 to the edge-case messages above. The self-report is a later step: one Avazal MCP operation such as `runs.report { requestId, project, summary }`, scoped to the connection owner, which stamps the run. Managed Agents captains (route 1 of the earlier research) stay as they are for teams on a Console key. The two coexist under Claude.

## Verified vs inferred

Verified: the connection is key-only (source); the agents and sessions endpoint shapes (docs); the Compliance API terms (docs); the Claude Code scopes, project paths, auth mode, beta header, and the absence of a list call (binary strings); the third-party OAuth prohibition (legal page).

Inferred: that a team will define agents in Console that are worth picking. Today most orgs may only have Avazal's auto-created ones, in which case the picker is empty and route 2 (Avazal-side presets) becomes the way to fill it. Also inferred: that agents appear on the Console agents page with their names, which is likely but was not checked.
