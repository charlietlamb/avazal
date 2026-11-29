# Cloud sessions: start Claude, Codex, Cursor, Devin, Capy and Hoplite from Avazal

Status: plan, 2026-11-29. Nothing built. Builds on [agents.md](agents.md) and [ambient-backend.md](ambient-backend.md#connections). It replaces the local runner in [agent-subscriptions.md](agent-subscriptions.md) as the first subscription lane, keeps its device registration, and drops the Codex sandbox from agents.md.

## Goal

A member picks an agent and a repo in the composer and presses Start. A session opens in that vendor's own cloud, the same session they'd get by starting it themselves, on their own account and plan where the vendor allows it. Avazal shows the run and links out to it.

## What each vendor allows (checked 2026-11-29)

| Vendor | Cloud session from our server | Cloud session on the user's plan | Follow-ups and events | What we hold |
| --- | --- | --- | --- | --- |
| Claude | Managed Agents with an `sk-ant-` key, billed per token (built) | 1. **Routine** `POST …/routines/trig_…/fire` with a per-routine token the user creates on claude.ai ([routines](https://code.claude.com/docs/en/routines)). Start only. 30 fires an hour per routine, 100 an account. Research preview (`experimental-cc-routine-2026-04-01`). 2. The user's own **`claude --cloud "<task>"`** on their Mac, with follow-ups through `claude -p "<msg>" --cloud <id>` ([cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web)) | Key: stream, queue, interrupt. Routine: none. Device: follow-ups, no event feed | Key, routine token, nothing |
| Codex | **OpenAI Agents API** with an `sk-` key: the Codex harness, sessions, steering, cancel, SSE and webhooks, billed at API rates ([Agents API](https://developers.openai.com/api/docs/guides/agents-api/overview)) | The user's own **`codex cloud exec --env <env> --branch <b> "<task>"`** on their Mac, with `codex cloud status` and `list --json` | Key: full. Device: status by polling | Key, nothing |
| Cursor | Cloud Agents API v1 with a user key (built) | Already on their plan. OAuth apps exist but "Run Cloud Agents" isn't an OAuth scope ([OAuth](https://cursor.com/docs/security/oauth-applications)) | Full | Key |
| Devin | v3 with a personal access token (`cog_`), which acts as the user (built) | Already on their plan | Full | Key |
| Capy | API key (built) | Already on their plan | Full | Key |
| Hoplite | New. `POST /api/threads`, `POST /api/threads/{id}/messages`, event stream. `hop_` key or **OAuth** (protected-resource metadata at `api.hoplite.sh/.well-known/oauth-protected-resource/mcp`, refresh tokens) | Already on their plan | Full | Key or OAuth tokens |

Anthropic forbids collecting, storing or passing along Claude.ai credentials. The Sign in with ChatGPT terms require plan tokens to stay local, and Codex access tokens are for trusted local workflows. So Claude and Codex plans are reached only through a routine or the user's own CLI, and neither has an OAuth button. Hoplite is the one real "Connect" OAuth flow today, and Cursor joins it if it adds the scope.

## The model

Two axes, and everything derives from the pair:

- **Provider** (`HarnessId`) is who runs the session. It gains `hoplite`.
- **Access** is how we're allowed to reach it: `key`, `oauth`, `routine`, `device`, or `mirror` for a Slack-started thread with no connection.

A **route** is `(provider, access)`. One table gives each route its capabilities, and one builder per route gives its `HarnessClient`. That replaces `capabilities`, `slackApp.mirror`, `isMirrored`, `deliveriesOf` and agent-subscriptions' `laneOf`.

### Schema (`packages/schema/src/agents/connections/`)

```ts
export const AccessKind = Schema.Literal("key", "oauth", "routine", "device", "mirror");

export const Access = Schema.Union(
  Schema.TaggedStruct("Key", { hint: Schema.String }),
  Schema.TaggedStruct("OAuth", { scopes: Schema.Array(Schema.String), expiresAt: Schema.DateFromSelf }),
  Schema.TaggedStruct("Routine", { routineId: RoutineId }),
  Schema.TaggedStruct("Device", { deviceId: AgentDeviceId, cli: Schema.Literal("claude", "codex") })
);

export const Secret = Schema.Union(
  Schema.TaggedStruct("Key", { key: Schema.Redacted(Schema.String) }),
  Schema.TaggedStruct("OAuth", {
    accessToken: Schema.Redacted(Schema.String),
    refreshToken: Schema.Redacted(Schema.String),
    expiresAt: Schema.DateFromSelf,
  }),
  Schema.TaggedStruct("Routine", { fireUrl: Schema.String, token: Schema.Redacted(Schema.String) })
);

export const Connection = Schema.Struct({
  id: AgentConnectionId,
  provider: HarnessId,
  access: Access,
  label: Schema.String,
  principal: Schema.String,
  shared: Schema.Boolean,
  status: Schema.Literal("ok", "broken"),
  targets: Schema.Array(Target),
});
```

`Secret` exists only inside the sealed column. `Device` has none, so the table checks `secret IS NULL ⇔ access_kind = 'device'`.

`Capabilities.transport` gains `"link"`: we hold an id and URL, and progress comes from the PR the session opens. `delivery` may be empty.

```ts
export const ROUTES = {
  claude: { key: stream(["queue", "interrupt"]), routine: link([]), device: link(["queue"]), mirror: MIRRORED },
  codex: { key: stream(["steer", "interrupt"]), device: poll(["queue"]), mirror: MIRRORED },
  cursor: { key: CURSOR },
  devin: { key: DEVIN },
  capy: { key: CAPY },
  hoplite: { key: stream(["steer", "queue"]), oauth: stream(["steer", "queue"]) },
  fake: { key: FAKE },
} satisfies Record<HarnessId, Partial<Record<AccessKind, Capabilities>>>;

export const PERSONAL_ONLY: ReadonlySet<AccessKind> = new Set(["routine", "device"]);
export const capabilitiesOf = (provider: HarnessId, access: AccessKind) =>
  Option.fromNullable(ROUTES[provider][access]);
```

`HarnessInfo` keeps `key.prefixes` for recognition and `sessionLink`. The connect dialog, picker badges and composer read `ROUTES`, so no UI code branches on a vendor.

### Harness port (`packages/agents/src/harness/`)

`Harness.connect(key)` becomes one builder per access the harness supports:

```ts
export interface Opened {
  readonly key: Redacted.Redacted<string>;
  readonly oauth: TokenSource;
  readonly routine: { readonly fireUrl: string; readonly token: Redacted.Redacted<string> };
  readonly device: { readonly deviceId: AgentDeviceId; readonly cli: DeviceCli };
}

export interface Harness {
  readonly id: HarnessId;
  readonly routes: {
    readonly [K in Exclude<AccessKind, "mirror">]?: (
      opened: Opened[K]
    ) => Effect.Effect<HarnessClient, never, HttpClient.HttpClient | DeviceCommands>;
  };
}
```

`TokenSource` is `Effect<Redacted<string>, HarnessError>`, so vendor HTTP takes a header effect instead of a fixed key. Key routes wrap `Effect.succeed(key)`, which keeps `vendorHttp` the only HTTP path. `HarnessClient` makes `events`, `send` and `cancel` optional. A test checks that each route's client implements what its `ROUTES` entry claims.

Shared builders, so no vendor duplicates them:

| Builder | File | Used by |
| --- | --- | --- |
| `deviceRoute` | `harness/device/device-client.ts`: `start`, `send` and `cancel` enqueue commands and wait for the desktop's `done` | `claude.device`, `codex.device` |
| `routineRoute` | `harness/claude/routine.ts`: `start` fires and returns `claude_code_session_id` and `…_url`. It moves `apps/server/src/change-requests/routine-client.ts` here, and change requests call it | `claude.routine` |
| `vendorHttp(baseUrl, token: TokenSource)` | `harness/vendor-http.ts` (exists, takes a `TokenSource`) | every key and OAuth route |

New harness files: `harness/codex/codex-agents.ts` and `codex-agents-events.ts` (Agents API sessions, `events.stream`, cancel), and `harness/hoplite/hoplite.ts` and `hoplite-events.ts`.

### Services (`packages/agents/src/connections/`)

`Connections` replaces `HarnessKeys`, as ambient-backend PR 1 planned:

```ts
export const ConnectInput = Schema.Union(
  Schema.TaggedStruct("PasteKey", { key: Schema.Redacted(Schema.String) }),
  Schema.TaggedStruct("PasteRoutine", { fireUrl: Schema.String, token: Schema.Redacted(Schema.String) }),
  Schema.TaggedStruct("LinkDevice", { deviceId: AgentDeviceId, cli: DeviceCli }),
  Schema.TaggedStruct("OAuthCallback", { state: Schema.String, code: Schema.Redacted(Schema.String) })
);

export interface ConnectionsShape {
  readonly list: (member: Member) => Effect.Effect<readonly Connection[]>;
  readonly connect: (member: Member, input: ConnectInput) => Effect.Effect<Connection, KeyNotRecognised | AgentRejected>;
  readonly authorize: (member: Member, provider: HarnessId) => Effect.Effect<{ readonly url: string }, OAuthUnsupported>;
  readonly open: (holder: Holder, id: AgentConnectionId) => Effect.Effect<Option.Option<OpenedConnection>>;
  readonly openAll: (holder: Holder, provider: HarnessId) => Effect.Effect<readonly OpenedConnection[]>;
  readonly mark: (id: AgentConnectionId, status: ConnectionStatus) => Effect.Effect<void>;
  readonly remove: (member: Member, id: AgentConnectionId) => Effect.Effect<void, CredentialNotFound>;
}
```

- **One connect pipeline.** Each `ConnectInput` resolves to `(route, secret)`, then everything takes the same path: build the client, `probe`, seal, insert. A secret that fails the probe is never stored. `PasteKey` recognises the provider by prefix: `sk-ant-` is Claude, `sk-`/`sk-proj-` is Codex, `hop_` is Hoplite. `PasteRoutine` probes nothing, because a fire would start a run, so it only checks the URL shape.
- **`OAuthFlows`** (`connections/oauth-flows.ts`) handles authorization code with PKCE S256. It discovers the server through RFC 9728 and 8414 metadata, and registers through DCR when there's no static client. State lives in `agent_oauth_states` (sealed verifier, 10-minute TTL). Per-provider config is `OAUTH_PROVIDERS: Partial<Record<HarnessId, { resource: URL; scopes: readonly string[] }>>`, with Hoplite as the only entry. Better Auth isn't used, because it signs people in to Avazal and isn't a client of other services. Vendor tokens never go in `account`, per agents.md.
- **`TokenSource`** (`connections/token-source.ts`) is made in `open` from a `SynchronizedRef<Secret.OAuth>`. It refreshes 60 seconds before expiry using `Clock`, writes the rotated refresh token back sealed, and marks the connection `broken` on `invalid_grant`. Concurrent runs share one refresh.
- **Personal-only.** `connect` forces `shared = false` for routine and device access. `RunControl.start` fails `ConnectionUnavailable` when the requester isn't the owner. Triggers may use them only when the trigger's owner is the connection's owner.

### Runs

`RunControl.launch` matches on transport in one place:

```ts
Match.value(capabilities.transport).pipe(
  Match.when("stream", () => watcher.begin(run)),
  Match.when("poll", () => watcher.begin(run)),
  Match.when("link", () => sessionLinks.expect(run)),
  Match.exhaustive
);
```

- **Device runs** push events. For Codex the desktop polls `codex cloud status` and posts them. For Claude there's no event feed, so it uses `link`.
- **`SessionLinks`** (`services/session-links.ts`) attaches the PR for `link` runs. `apps/server/src/routes/webhooks/github-delivery.ts` already receives `pull_request` events. The PR body is matched against each provider's `HARNESS_INFO[*].sessionLink`, which Slack unfurls already use. On a match it appends a PR outcome and `Reported`, and the run card fills. A run with no PR after 24 hours stays `running`, with "Open in Claude" as its only action.

### Desktop (device access only)

`apps/desktop/src/main/agents/`:

| File | Does |
| --- | --- |
| `detect.ts` | Runs `claude auth status --json` and `codex login status`, and reads nothing under `~/.claude` or `~/.codex`. Finds git checkouts with GitHub remotes as targets |
| `device.ts` | `PUT /v1/agents/devices/:id`, the commands SSE with backoff, re-detects on focus |
| `dispatch.ts` | Turns a command into argv for the user's own binary and parses the session id and URL from the output (golden fixtures) |

```ts
const ARGV = {
  claude: {
    start: ({ prompt }) => ["--cloud", prompt],
    send: (id, text) => ["-p", text, "--cloud", id],
  },
  codex: {
    start: ({ prompt, target, branch }) => ["cloud", "exec", "--env", target, "--branch", branch, prompt],
    status: (id) => ["cloud", "status", id],
  },
} satisfies Record<DeviceCli, DeviceArgv>;
```

`claude --cloud` clones the checkout's GitHub remote at its current branch, so dispatch runs it in a throwaway `git worktree add --detach origin/<default>`. The Mac has to be online to start and send. The session keeps running in the vendor's cloud when the Mac sleeps, which the agent-subscriptions local runner couldn't do.

Device registration, `agent_devices`, `agent_device_commands` and the routes are agent-subscriptions D1, unchanged.

### UI

Paper first (A2, A3, A6 on "Avazal run"), then specs, then code. The connect dialog lists the routes `ROUTES` allows for an agent, best first:

- **Claude:** "Use your Claude plan on this Mac" · "Connect a routine (works when your Mac is off)" · "Anthropic API key"
- **Codex:** "Use your ChatGPT plan on this Mac" · "OpenAI API key"
- **Hoplite:** "Connect Hoplite" (OAuth) · "API key"
- **Cursor, Devin, Capy:** key, unchanged. Devin's help recommends a personal access token.

The picker badge comes from access: "your plan · Charlie's MacBook", "routine", "API key ••••a1b2". In the browser, device options say "Open the desktop app".

## Phases

Each phase is one PR, merged when checks are green.

| Phase | Builds | Done when |
| --- | --- | --- |
| C0 · Prove | Throwaway: Hoplite REST with an OAuth token (fallback: MCP `hoplite_call_api`) and its event shape. Agents API session against a GitHub repo. `claude --cloud` from a detached worktree plus a follow-up. `codex cloud exec` and `status` output. A routine fire | Each item recorded pass or fail with output, plus golden fixtures |
| C1 · Model | `Access`, `Secret`, `ROUTES`. Migration `agent_credentials` → `agent_connections` (`provider`, `access_kind`, nullable `secret` with the check). `Connections` replaces `HarnessKeys` at every call site. `Harness.routes`. `TokenSource` in `vendorHttp` | Existing rows read as `Key`, and every agents and ambient test passes unchanged |
| C2 · Codex key | `codex.key` on the Agents API | A Codex run from the composer streams steps, takes a follow-up, cancels and opens a PR |
| C3 · Hoplite | `hoplite` provider, `OAuthFlows`, `hoplite.key` and `hoplite.oauth` | Connect with OAuth, the token refreshes under `TestClock`, and a run streams and takes follow-ups |
| C4 · Claude routine | `routineRoute`, `PasteRoutine`, `SessionLinks`. Change requests use `routineRoute` | A fire returns a session URL, and the PR it opens fills the run card |
| C5 · Device | agent-subscriptions D1, `deviceRoute`, desktop `detect`, `device` and `dispatch` | `claude --cloud` and `codex cloud exec` start from the composer on a linked Mac, Claude takes a follow-up, and Codex shows status |
| C6 · UI | Connect dialog routes, picker badges, offline and browser states | Screenshots in light and dark |

C2, C3 and C4 can run in parallel after C1.

## Verification

- **Pure:** every `ROUTES` entry has a builder, and every client implements its claimed capabilities. Connect resolution for each `ConnectInput`. Argv builders and CLI output parsers against golden fixtures.
- **Integration:** a fake OAuth server (code, refresh, rotation, `invalid_grant` → broken), a fake routine endpoint, and a fake device over the real routes. Personal-only is refused for another member.
- **E2E:** `bun run test:e2e:desktop` with stub `claude` and `codex` on `PATH`.
- **Live:** one real session per route, from a separate desktop session, not Charlie's (`AGENTS.md`).
- **Security:** no read under `~/.claude` or `~/.codex`, and `rg` over the diff for token paths. No token, refresh token or fire token in logs or span attributes.

## Open

| Item | Default |
| --- | --- |
| Hoplite OAuth on REST | C0 decides. Fallback: call REST through MCP `hoplite_call_api` with the same token |
| Codex environment ids | No CLI lists them yet ([openai/codex#24777](https://github.com/openai/codex/issues/24777)). The user pastes the env id from chatgpt.com/codex once per target |
| Agents API repo access | Mint a GitHub App installation token per run and clone through the hosted environment's `env`. C0 confirms |
| Routine `/fire` is a research preview | Behind the `experimental-cc-routine-2026-04-01` header, and the key route stays |
| Anthropic reading desktop dispatch as intermediating | The binary is unmodified, run as the user, with their own sign-in and usage. Get written confirmation before public launch, as agent-subscriptions says |
