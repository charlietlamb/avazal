# Cloud sessions: start Claude, Codex, Cursor, Devin, Capy and Hoplite from Avazal

Status: Original plan and C0 test results dated 2026-11-29. Unless explicitly tied to current source, vendor observations, interfaces and phases below record that plan, not current capabilities or a shipping checklist. Use the [route table](../../packages/schema/src/agents/runs/routes.ts) for current capabilities. This plan superseded the unshipped agent-subscriptions proposal in full on 2026-11-29, the connections design in [ambient-backend.md](ambient-backend.md#connections), and the Codex sandbox and "This Mac" lanes in [agents.md](agents.md). The remaining plans now point here. The unshipped subscription proposal’s details are now in [vendor access](#what-each-vendor-allows-checked-2026-11-29), [routes](#routes-and-capabilities-packagesschemasrcagentsrunsroutests), [connection ownership](#connections-packagesagentssrcrepositoriesconnectionsts), [This Mac](#this-mac-appsdesktopsrcmainagents), [storage](#storage) and [designs](#designs).

## Goal

A member picks an agent and a repo in the composer and presses Start. A session opens in that vendor's own cloud, the same session they'd get by starting it themselves, on their own account and plan where the vendor allows it. Avazal shows the run and links out to it.

## What each vendor allows (checked 2026-11-29)

| Agent | From our server | On the user's own plan | What we hold |
| --- | --- | --- | --- |
| Claude | Managed Agents with an `sk-ant-` key, billed per token (built) | **Routine:** `POST …/routines/trig_…/fire` with a per-routine token the user makes on claude.ai ([routines](https://code.claude.com/docs/en/routines)). Start only, 30 fires an hour per routine and 100 per account, research preview (`experimental-cc-routine-2026-04-01`). **This Mac:** the user's own `claude --cloud "<task>"`, follow-ups with `claude -p "<msg>" --cloud <id>` ([cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web)) | Key, routine token, nothing |
| Codex | **OpenAI Agents API** with an `sk-` key: the Codex harness with sessions, steering, cancel, SSE and webhooks, billed at API rates ([Agents API](https://developers.openai.com/api/docs/guides/agents-api/overview)) | **This Mac:** the user's own `codex cloud exec --env <env> --branch <b> "<task>"`, then `codex cloud status` | Key, nothing |
| Cursor | Cloud Agents API v1 with a user key (built) | Already their plan. Its OAuth apps don't offer "Run Cloud Agents" as a scope ([OAuth](https://cursor.com/docs/security/oauth-applications)) | Key |
| Devin | v3 with a personal access token (`cog_`), which acts as the user (built) | Already their plan | Key |
| Capy | API key (built) | Already their plan | Key |
| Hoplite | REST and event streaming with a `hop_` key; MCP with event polling for **OAuth** (protected-resource metadata at `api.hoplite.sh/.well-known/oauth-protected-resource/mcp`, refresh tokens) | Already their plan | Key or OAuth tokens |

Anthropic forbids collecting, storing or passing along Claude.ai credentials ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)). The Sign in with ChatGPT terms require plan tokens to stay local and under the user's control ([terms](https://openai.com/policies/sign-in-with-chatgpt-terms/)). So Claude and Codex plans are reached only through a routine or the user's own CLI, and neither gets an OAuth button. Hoplite is the one OAuth connect flow, and Cursor joins it if it adds the scope.

Never read a local CLI token file (`~/.claude`, `~/.codex`). [Routine and linked-device access](../../packages/schema/src/agents/connections/access.ts) are owner-only; API keys and Hoplite OAuth can be shared.

## The model

A run reaches an agent through a **route**: the harness (`HarnessId`) and the **access** we're allowed to use. Every behaviour that varies between agents comes from one of three tables, all in `packages/schema/src/agents/`:

| Table | Keyed by | Holds | Replaces |
| --- | --- | --- | --- |
| `HARNESS_INFO` | harness | name, picture, provider, plan name, Slack app and session link, target label, captains | itself, minus `key`, `capabilities` and `slackApp.mirror` |
| `PROVIDERS` | provider | name, key prefixes, key help URL, OAuth resource and scopes | `HARNESS_INFO[*].key`, ambient-backend's `PROVIDERS` |
| `ROUTES` | harness × access | capabilities, best route first | `capabilities`, `MIRRORED`, `isMirrored`, `deliveriesOf`, `KEY_HARNESSES`, agent-subscriptions' `laneOf` |

A **provider** is the account a key belongs to, so one Anthropic key serves the Claude harness and ambient's hosted loop, as ambient-backend planned. `HARNESS_INFO[harness].provider` maps harness to provider: `claude → anthropic`, `codex → openai`, and the rest to themselves.

### Schema (`packages/schema/src/agents/connections/`)

```ts
export const Provider = Schema.Literal("anthropic", "openai", "cursor", "devin", "capy", "hoplite", "fake");
export const AccessKind = Schema.Literal("key", "oauth", "routine", "device", "mirror");
export const RunAccess = Schema.Literal("credits", ...AccessKind.literals);

export const Access = Schema.Union(
  Schema.TaggedStruct("Key", { hint: Schema.String }),
  Schema.TaggedStruct("OAuth", { scopes: Schema.Array(Schema.String), expiresAt: Schema.DateFromSelf }),
  Schema.TaggedStruct("Routine", { routineId: RoutineId }),
  Schema.TaggedStruct("Device", { deviceId: AgentDeviceId, deviceName: Schema.String, cli: DeviceCli, online: Schema.Boolean })
);

export const Secret = Schema.Union(
  Schema.TaggedStruct("Key", { key: Schema.Redacted(Schema.String) }),
  Schema.TaggedStruct("OAuth", { accessToken: Schema.Redacted(Schema.String), refreshToken: Schema.Redacted(Schema.String), expiresAt: Schema.DateFromSelf }),
  Schema.TaggedStruct("Routine", { fireUrl: Schema.String, token: Schema.Redacted(Schema.String) })
);

export const Connection = Schema.Struct({
  id: AgentConnectionId,
  provider: Provider,
  access: Access,
  label: Schema.String,
  principal: Schema.String,
  shared: Schema.Boolean,
  isDefault: Schema.Boolean,
  mine: Schema.Boolean,
  status: Schema.Literal("ok", "broken"),
  targets: Schema.Array(Target),
});
```

- `Access` is what the UI sees. `Secret` exists only in the sealed column and in memory after `resolve`. A device has no secret.
- Mirror isn't a connection. It's a run with no `connection_id`: a Slack-started Claude or Codex thread.
- Avazal credits aren't a connection either. `RunAccess` adds `credits` for ambient's hosted loop, so `agent_runs.access` covers every run. It replaces ambient-backend's planned `runtime` column: `hosted` is `credits`, `workspace_key` is `key` or `oauth`, and `local` is `device`.

### Routes and capabilities (`packages/schema/src/agents/runs/routes.ts`)

The checked-in [`ROUTES` table](../../packages/schema/src/agents/runs/routes.ts) is authoritative for transport and follow-up delivery. A route may use `stream`, `poll`, `push` (events arrive from outside the watcher), or `link` (the run links out to the vendor session). Transport and delivery are independent: Claude’s device route is link-only for run progress but queues follow-ups through the desktop CLI. The Claude routine can start a run but cannot send a follow-up.

Use `routeOf(run.harness, run.access)` for capabilities and `routesOf(harness)` for connect options in their declared order. Keep provider-specific behavior out of components.

UI copy is keyed by access, not by vendor. `ROUTE_COPY: Record<Exclude<AccessKind, "mirror">, (harness: HarnessInfo, provider: ProviderInfo) => RouteCopy>` gives "Use your {plan} plan on this Mac", "Connect a routine", "Connect with OAuth" and "{provider} API key". The picker badge comes from `Access`: "your plan · {deviceName}" with the device's online dot, "routine", the OAuth principal, and "API key {hint}", prefixed "Shared ·" when shared.

### Harness port (`packages/agents/src/harness/`)

The original design used the following port sketches. See [the harness types](../../packages/agents/src/harness/harness.ts) and [the current client builder](../../packages/agents/src/harness/client-of.ts) for the implemented interfaces.

A vendor implements one client over a token, and the access kind supplies the token. Key and OAuth routes share it, so a vendor never knows which one it got.

```ts
export type TokenSource = Effect.Effect<Redacted.Redacted<string>, HarnessError>;

export interface Harness {
  readonly id: HarnessId;
  readonly http?: (token: TokenSource) => Effect.Effect<HarnessClient, never, HttpClient.HttpClient>;
}
```

`HarnessClient` keeps `probe` and `start`. `events`, `send`, `cancel`, `find`, `recent` and `captains` become optional, and a test checks that each client implements what its `ROUTES` entry claims. `vendorHttp` takes `token: TokenSource` plus a per-vendor `authorize: (token) => headers` (Bearer, `x-api-key`), so it stays the only vendor HTTP path.

One builder per access kind, in one exhaustive match (`packages/agents/src/harness/client-of.ts`):

```ts
export const clientOf = (harness: Harness, opened: Opened) =>
  Match.valueTags(opened, {
    Key: ({ key }) => httpOf(harness, Effect.succeed(key)),
    OAuth: ({ token }) => httpOf(harness, token),
    Routine: (routine) => routineClient(routine),
    Device: (device) => deviceClient(device),
    Mirror: ({ run }) => mirrorClient(run),
  });
```

| Builder | File | Does |
| --- | --- | --- |
| `httpOf` | `harness/client-of.ts` | `harness.http(token)`. Fails `RouteUnsupported` when a harness has no HTTP client |
| `routineRoute` | [`harness/claude/routine-route.ts`](../../packages/agents/src/harness/claude/routine-route.ts) | `start` fires and returns `claude_code_session_id` and its URL. `probe` checks the URL shape, because firing would start a run. The original plan reused the old change-request client; [change requests](../runbooks/change-requests.md) now use Hoplite and do not call a routine. |
| `deviceClient` | [`harness/device/device-client.ts`](../../packages/agents/src/harness/device/device-client.ts) | In the current client, `start` and `send` return after enqueueing. `start` initially returns the command ID with no URL; `send` refuses a session that has not started. `cancel` only withdraws an unclaimed start command, not a running cloud session. `probe` checks the saved CLI sign-in status on the device row. |
| `mirrorClient` | `harness/mirror/mirror-client.ts` | The original design routed `send` through `replies.ask`, the Slack @-mention path. |

See [Codex’s Agents API client](../../packages/agents/src/harness/codex/codex-agents.ts) and [Hoplite’s harness](../../packages/agents/src/harness/hoplite/hoplite.ts) for the implemented vendor clients.

### Connections (`packages/agents/src/repositories/connections.ts`)

It sits in `repositories/` because only repositories may open sealed rows. Rows sealed before the rename keep their `agent_credentials` AAD through `sealedTable({ sealedAs })`, and a bare key string from before `Secret` decodes as `Secret.Key`.

`Connections` replaces `HarnessKeys` and is the service ambient-backend PR 1 planned, with OAuth, routines and devices added. Ambient's separate `link` becomes one `ConnectInput` case.

```ts
export const ConnectInput = Schema.Union(
  Schema.TaggedStruct("PasteKey", { key: Schema.Redacted(Schema.String), shared: Schema.Boolean }),
  Schema.TaggedStruct("PasteRoutine", { fireUrl: Schema.String, token: Schema.Redacted(Schema.String) }),
  Schema.TaggedStruct("LinkDevice", { deviceId: AgentDeviceId, cli: DeviceCli }),
  Schema.TaggedStruct("OAuthCallback", { state: Schema.String, code: Schema.Redacted(Schema.String) })
);

export const ConnectionPick = Schema.Union(
  Schema.TaggedStruct("Connection", { id: AgentConnectionId }),
  Schema.TaggedStruct("Credits", {})
);

export class Connections extends Context.Tag("@avazal/agents/Connections")<Connections, {
  readonly list: (member: Member) => Effect.Effect<readonly Connection[]>;
  readonly connect: (member: Member, input: ConnectInput) => Effect.Effect<Connection, KeyNotRecognised | ConnectionRejected>;
  readonly authorize: (member: Member, provider: Provider) => Effect.Effect<{ readonly url: string }, OAuthUnsupported>;
  readonly resolve: (holder: Holder, harness: HarnessId, pick: ConnectionPick) => Effect.Effect<Resolved, ConnectionUnavailable>;
  readonly openAll: (holder: Holder, harness: HarnessId) => Effect.Effect<readonly Resolved[]>;
  readonly mark: (id: AgentConnectionId, status: ConnectionStatus) => Effect.Effect<void>;
  readonly remove: (member: Member, id: AgentConnectionId) => Effect.Effect<void, ConnectionNotFound>;
}>() {}
```

- **One connect pipeline.** `inputRoute(input)` turns each case into `{ provider, access, secret }`: `PasteKey` by the longest matching `PROVIDERS` prefix (`sk-ant-` beats `sk-`), `PasteRoutine` as Claude's routine, `LinkDevice` from the device row, and `OAuthCallback` through `OAuthFlows.exchange`. Then every case takes the same path: `clientOf`, `probe`, seal, insert. A secret that fails its probe is never stored.
- **`resolve` is the only place a secret is opened.** It runs once at run start, checks the route exists in `ROUTES`, enforces `PERSONAL_ONLY` (the requester must own the connection, and a trigger's owner must own it), and writes `agent_runs.connection_id`, `access` and `connection_label`. A broken pick fails `ConnectionUnavailable`, with no fallback to another key. `openAll` stays for Slack link visibility (`run-links`, `run-imports`).
- **`OAuthFlows`** (`connections/oauth-flows.ts`): authorization code with PKCE S256, discovery through RFC 9728 and RFC 8414 metadata, and DCR when there's no static client. Pending state lives in `agent_oauth_states` (sealed verifier, 10-minute TTL). The provider's `oauth` entry in `PROVIDERS` holds the resource and scopes, and Hoplite is the only one. Better Auth isn't used: it signs people in to Avazal and isn't a client of other services, and vendor tokens never go in `account`.
- **`TokenSource` for OAuth** (`connections/oauth-token.ts`) is built in `resolve` around a `SynchronizedRef<Secret.OAuth>`. It refreshes 60 seconds before expiry using `Clock`, writes the rotated refresh token back sealed, and marks the connection `broken` on `invalid_grant`. Concurrent runs share one refresh.
- Shared and default connections need `agent: ["manage"]`. `x-api-key` joins `REDACTED_KEYS` in `packages/crypto/src/log-redaction.ts`. Spans carry `connection.id`, `provider` and `access`, never a secret, prompt or token.

Errors: `KeyNotRecognised`, `ConnectionRejected`, `ConnectionUnavailable`, `ConnectionNotFound`, `OAuthUnsupported`, `RouteUnsupported`.

### Runs (`packages/agents/src/services/`)

`RunControl.launch` calls `resolve`, then `clientOf(...).start`, then matches on transport once:

```ts
Match.value(capabilities.transport).pipe(
  Match.whenOr("stream", "poll", () => watcher.begin(run)),
  Match.when("push", () => store.release(run.id)),
  Match.when("link", () => sessionLinks.expect(run)),
  Match.exhaustive
);
```

That removes both `isMirrored` branches (`run-watcher.ts` `begin`, `run-control.ts` `live`), because `live` sends through `clientOf` like any other route.

**`SessionLinks`** (`services/session-links.ts`) fills `link` runs. `apps/server/src/routes/webhooks/github-delivery.ts` already receives `pull_request` events. The PR body is matched against `HARNESS_INFO[*].slackApp.sessionLink`, the same patterns Slack unfurls use, and a match appends a PR outcome and `Reported`. A run with no PR after 24 hours stays running, with "Open in Claude" as its only action.

### This Mac (`apps/desktop/src/main/agents/`)

The implemented **Cloud** commands start the vendor's cloud session from the user's own CLI. The plan also proposed **Local** commands for ambient's hosted-loop packets over the same device registration, queue and detection (see `SPAWN` in the [local runtime plan](ambient-backend.md#runtimes)). That is a separate design, not a capability of the current device coding route. The old subscription proposal to run `claude -p` or `codex app-server` in a worktree for coding sessions was superseded and never shipped.

| File | Does |
| --- | --- |
| [`detect.ts`](../../apps/desktop/src/main/agents/detect.ts) | Runs `claude auth status --json` and `codex login status` without reading token files. Offers GitHub `owner/repo` names from local checkouts. |
| [`device.ts`](../../apps/desktop/src/main/agents/device.ts) | Registers with `PUT /v1/agents/devices/:deviceId`, receives queued commands over SSE, and re-detects on focus and every 10 minutes. Reports command results separately from run events. |
| [`dispatch.ts`](../../apps/desktop/src/main/agents/dispatch.ts) | Runs the user's installed CLI and parses its output. Codex starts with `codex cloud exec --env <owner/repo> --branch <branch> <task>` and polls `codex cloud status`; desktop dispatch passes the detected repository name, not an environment ID pasted by the user. |

`claude --cloud` clones the checkout's GitHub remote at its current branch, so dispatch runs it in a throwaway `git worktree add --detach origin/<default>`. The Mac must be online to start and to send, but the session keeps running in the vendor's cloud while it sleeps. Only the user's installed binary is spawned, never the `@anthropic-ai/claude-agent-sdk` copy in `node_modules`.

Current server-side device contract (the equivalent of D1 from the superseded proposal):

- [Migration `0109_agent_devices.sql`](../../packages/db/drizzle/0109_agent_devices.sql) adds the device and command tables, with a sealed command payload and separate claim and completion timestamps.
- [`AgentDevicesApi`](../../packages/schema/src/api/agents/devices.ts) defines list, registration, command SSE, command completion and run-event reporting. The [service](../../packages/agents/src/services/device-runs.ts) checks device ownership and only accepts run events for runs driven by that device.
- When registration reports that a previously linked CLI is signed out, the [device repository](../../packages/agents/src/repositories/devices.ts) marks its connection broken.
- The expiry sweep removes commands still unclaimed after 24 hours and fails the associated run, if any, with “Your Mac didn't come online.”

### Storage

The original migration plan was:

- `agent_credentials` → `agent_connections`. `harness` → `provider`. New `access_kind`, `is_default` (partial unique per org and provider), and `device_id` (FK to `agent_devices`). `secret` becomes nullable and holds the sealed `Secret`. Checks: `(access_kind = 'device') = (secret IS NULL)`, `(access_kind = 'device') = (device_id IS NOT NULL)`, and `access_kind IN ('routine', 'device')` implies `NOT shared`, so personal-only holds in the database too.
- On `agent_runs`: `credential_id` → `connection_id`, plus `access` and `connection_label`, indexed `(organization_id, access, created_at)`. Ambient PR 4 adds `identity_id`, `own_tools`, `cost_micros` and `ended_at`.
- New `agent_oauth_states`. C5 proposed `agent_devices` and `agent_device_commands`, which landed in the device migration linked above.

Existing rows migrate as `access_kind = 'key'`, with `provider` from `HARNESS_INFO[harness].provider`.

## Designs

Paper "Charlie 2", page "Avazal run". Paper first, then `docs/design/agents-spec.md`, then code (`AGENTS.md`). Replaced versions move to "Avazal run · superseded".

| Board | Shows |
| --- | --- |
| A2 · Composer · pick an agent | The agent picker: one row per connection with its access badge ("your plan · Charlie's MacBook" with the online dot, "routine", the OAuth account, "API key ••••a1b2", "Shared · …") and "Connect an agent…" |
| A2 · Composer · Mac offline | A plan connection picked while the Mac is offline: grey dot on the chip, "Charlie's MacBook is offline. The run starts when it's back." and "Use routine" |
| A2 · Composer · browser fallback | A plan connection with no Mac app: Start disabled, "Your Claude plan runs from the Avazal app on your Mac." and "Open in Claude" |
| A3 · Connect an agent | One dialog for every agent, routes best first from `ROUTES`: Claude plan / routine / key, Codex plan / key, Hoplite OAuth / key, then Cursor, Devin and Capy keys, with connected and shared states inline |
| A3 · Connect · OAuth and routine states | Hoplite OAuth connecting, connected and sign-in expired (Reconnect), and Claude's routine paste |
| A6 · Settings · Agents | Yours (plan, routine, OAuth with a broken row and Reconnect, key with Default), Shared with Avazal, and Charlie's MacBook with each CLI's version, sign-in, plan and last seen |
| A8 · Run card · link only | A Claude routine run waiting for its PR with "Open in Claude", and the same card once the PR has arrived |

## Phases

The original proposal split work into the following phases. Verify implementations and test coverage in source rather than inferring status from this table.

| Phase | Builds | Done when |
| --- | --- | --- |
| C0 · Prove | Throwaway: Hoplite REST with an OAuth token (fallback: MCP `hoplite_call_api`) and its event shape. An Agents API session against a GitHub repo. `claude --cloud` from a detached worktree plus a follow-up. `codex cloud exec` and `status` output. A routine fire | Each item recorded pass or fail with output, plus golden fixtures |
| C1 · Model ✓ | `PROVIDERS`, `ROUTES`, `Access`, `Secret`, migration `0107_agent_connections`, `Connections` replacing `HarnessKeys` at every call site, `clientOf` with key and OAuth tokens, `mirrorClient`, `TokenSource` in `vendorHttp`, `RunView.access`. Deletes `isMirrored`, `deliveriesOf`, `MIRRORED`, `KEY_HARNESSES`, `recogniseKey` and `HARNESS_INFO[*].key`. Each later phase adds the columns, errors and copy it first uses: `ROUTE_COPY` and `is_default` in C6, `agent_oauth_states` and the Hoplite provider in C3, the `Routine` secret in C4, and `device_id` with the nullable secret in C5 | Existing rows read as `Key`, and every agents, ambient and web test passes unchanged |
| C2 · Codex key | `codex.http` on the Agents API | A Codex run from the composer streams steps, takes a follow-up, cancels and opens a PR |
| C3 · Hoplite ✓ | `hoplite` harness and provider, `OAuthFlows`, `oauth-token.ts` | Connect with OAuth, the token refreshes under `TestClock`, rotation and `invalid_grant` work against a fake server, and a run streams and takes follow-ups |
| C4 · Claude routine | `routineClient`, `PasteRoutine`, `SessionLinks`. This is for personal Claude runs; [change requests](../runbooks/change-requests.md) moved from a Claude routine to a dedicated Hoplite project | A fire returns a session URL, and the PR it opens fills the run card |
| C5 · This Mac | Devices tables and `DevicesApi`, `deviceClient`, `LinkDevice`, desktop `detect`, `device` and `dispatch` | `claude --cloud` and `codex cloud exec` start from the composer on a linked Mac, and Codex shows status |
| C6 · UI | A2, A3, A6 and A8 in code | `/dev/agents` screenshots in light and dark, no layout shift |

C2, C3 and C4 can run in parallel after C1. Ambient PR 1 is C1, and ambient PR 6 builds its local commands on C5.

## C0 results (2026-11-29)

Run from a cloud session against the real vendors with the Infisical `prod` secrets. Golden fixtures are in `packages/agents/tests/fixtures/routes/`, with user and org ids removed.

| Route | Result | Evidence |
| --- | --- | --- |
| Claude · key | Pass | The shipped `claude` harness: `probe` listed one environment, `start` returned a `sesn_` session, `events` streamed `working → TextDone "ok" → review` and ended, a queued follow-up went back to `working`, `find` and `cancel` succeeded. `claude-key.json` |
| Claude · routine | Pass | `POST /v1/claude_code/routines/{id}/fire` with the `experimental-cc-routine-2026-04-01` beta returned 200 with `type: "routine_fire"`, `claude_code_session_id` and `claude_code_session_url`. The URL matches `HARNESS_INFO.claude.slackApp.sessionLink`, so C4 can match PR bodies with it. `claude-routine.json` |
| Hoplite · key | Pass | `POST /api/threads` needs `projectId` and `prompt` and returns `thread` and a `run`. `GET /api/events/stream?threadId=` is SSE with `event:` names (`run.queued`, `run.running`, `message.persisted`, `tool.updated`, `run.completed`, `thread.updated`) and `id:` cursors, and replays from the start without one. Events carry ids only, so text comes from `GET /api/threads/{id}/messages`. A follow-up is `POST …/messages` with `content`. Archiving needs `expectedArchiveVersion`. Writes take an `Idempotency-Key`. `hoplite-key.json` |
| Hoplite · OAuth | Not tested | No stored OAuth token, and getting one needs a person's consent. Protected-resource metadata exists for `/mcp` only (`/.well-known/oauth-protected-resource/api` is 404). The authorization server `api.hoplite.sh/api/auth` offers PKCE S256, `authorization_code` and `refresh_token`, DCR at `/oauth2/register`, and scopes `api:read api:write project:read thread:create thread:read thread:update offline_access`. Whether REST accepts that token stays open for C3 |
| Codex · Agents API key | Not tested | No `OPENAI_API_KEY` in any Infisical environment |
| Cursor · key | Not tested | No Cursor key in Infisical |
| Devin · key | Not tested | No Devin `cog_` token in Infisical |
| Capy · key | Not tested | No Capy key in Infisical |
| Claude · this Mac, Codex · this Mac | Not tested | Needs a signed-in `claude` and `codex` CLI on a Mac, run from a separate desktop session (`AGENTS.md`) |

## Verification

- **Pure:** every `ROUTES` entry has a builder in `clientOf`, and every client implements the capabilities its entry claims. `inputRoute` for each `ConnectInput`. Longest-prefix recognition. Argv builders and CLI output parsers against golden fixtures.
- **Integration:** a fake OAuth server (code, refresh, rotation, `invalid_grant` → broken), a fake routine endpoint, and a fake device over the real routes. Personal-only is refused for another member and for a teammate's trigger. A customer key's 401 fails the run and marks the connection broken, with no call on another key.
- **E2E:** `bun run test:e2e:desktop` with stub `claude` and `codex` on `PATH`.
- **Live:** one real session per route, from a separate desktop session, not Charlie's (`AGENTS.md`).
- **Security:** a test asserts nothing under `~/.claude` or `~/.codex` is read, and `rg` over each diff for token paths. No key, token, refresh token or fire token in logs or span attributes.

## Open

| Item | Default |
| --- | --- |
| Hoplite OAuth on REST | Decided in C3: OAuth tokens go through MCP `hoplite_call_api`, keys through REST. Live, DCR at `/oauth2/register` returns a client and authorize redirects to `hoplite.sh/login`, so a consented token needs a person. A non-key bearer on `/api/projects` gets `401 auth_required` with no `WWW-Authenticate`, and the OpenAPI lists only `hop_` keys for REST, while `/mcp` answers `Use an OAuth access token or a Hoplite API key` with `resource_metadata`. Events poll `GET /api/events` on OAuth and stream SSE on a key |
| Codex environment ids | Historical proposal: paste the environment ID from chatgpt.com/codex once per target ([openai/codex#24777](https://github.com/openai/codex/issues/24777)). The [shipped device path](#this-mac-appsdesktopsrcmainagents) passes the detected GitHub repository instead. |
| Agents API repo access | Mint a GitHub App installation token per run and clone through the hosted environment's `env`. Not tested in C0. |
| Routine `/fire` is a research preview | Behind the `experimental-cc-routine-2026-04-01` header, and the key route stays |
| Anthropic reading desktop dispatch as intermediating | The binary is unmodified, run as the user, with their own sign-in and usage. Get written confirmation before public launch |
