# Agents on your own subscription: Claude Code and Codex through the desktop

Status: plan, 2026-11-25. Nothing built. Extends [agents.md](agents.md) P5 ("This Mac") and replaces its sketch.

## Where we are

- Every agent run goes through a pasted vendor key (`agent_credentials`, sealed). `HarnessKeys.connect` recognises the key by prefix (`recogniseKey` in `packages/schema/src/agents/runs/catalog.ts`), probes the vendor and stores it.
- Claude is Claude Managed Agents with an `sk-ant-` Console key, billed per token. A Pro, Max or Team plan can't be used.
- Codex has no key path at all (`HARNESS_INFO.codex.key = null`). It only works as a mirrored Slack bot thread.
- Cursor, Devin and Capy are cloud APIs with their own keys. They're out of scope here.

## What the vendors allow

This decides the shape, so it comes first.

| Vendor | Allowed | Not allowed |
| --- | --- | --- |
| Anthropic ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)) | An end user signs in to the **unmodified Claude Code binary** with their own subscription | Offering Claude.ai login in our app, routing requests through plan credentials for users, and collecting, storing or intermediating Claude.ai tokens. Enforced without notice |
| OpenAI ([Sign in with ChatGPT terms](https://openai.com/policies/sign-in-with-chatgpt-terms/), [cookbook](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)) | The user's own `codex` signed in with ChatGPT. Sign in with ChatGPT inside an app, but tokens must be stored **locally under the user's control, never in a remote or managed environment** | Paid or hosted apps using plan usage through Sign in with ChatGPT without joining the waitlist first |

So we never hold a subscription token, and we don't build an OAuth flow for either vendor. The user's own CLI, already signed in on their own Mac, does the work. Avazal sends it the task and shows what it does. That's the only design both vendors permit, and it's also the smallest one.

Hosted runs (no Mac online) stay on API keys, as they are today.

## The shape

```
Composer / trigger ─▶ RunControl.start(credentialId = device credential)
                          │
                          ▼
                 DeviceClient (HarnessClient) ── queues a command ──▶ agent_device_commands
                                                                          │  SSE /v1/agents/devices/:id/commands
                                                                          ▼
                                     Desktop main: AgentRunner ── spawns ──▶ claude -p --output-format stream-json
                                                  │                         codex app-server (stdio JSON-RPC)
                                                  │  in a git worktree on avazal/<runId>
                                                  ▼
                              POST /v1/agents/devices/:id/runs/:runId/events  (RunEvent batches)
                                                  │
                                                  ▼
                                        RunStore.append ─▶ realtime, run card, Slack reply
```

### A device is a credential with no secret

No second credential system. A linked Mac and CLI is an `agent_credentials` row:

- New column `kind`: `"key" | "device"`. `secret` becomes nullable and is checked as `kind = 'device' ⇔ secret IS NULL`.
- New column `device_id` pointing at `agent_devices (id, organization_id, owner_user_id, name, last_seen_at)`.
- One row per CLI per Mac: harness `claude` or `codex`. `principal` is what the CLI reports, e.g. "Charlie's MacBook · charlie@… (Max)". `targets` are the local git checkouts the desktop found, with GitHub remotes.
- `shared` is always false. Only the owner can pick it, so the "only the owner's requests run on their Mac" rule holds with no extra check.

Because it's a normal credential, `credentialId` on runs and triggers, the composer picker, Settings → Agents, `openAll` and personal-first resolution all work without changes.

### Server

- `packages/agents/src/harness/device/device-client.ts`: a `HarnessClient` whose `start`, `send` and `cancel` insert into `agent_device_commands (id, device_id, run_id, kind, payload sealed, claimed_at, done_at)` and return immediately. `start` returns `{ id: runId, url: null }`. `probe` reads the device row. `events` is never called (see below).
- `HarnessKeys.open` and `usable` pick `DeviceClient` when `kind = 'device'` instead of `harness.connect(secret)`. This is the only branch on `kind`.
- Replace `isMirrored` with one `laneOf(harness, credential)` that returns `"watched" | "mirrored" | "device"`. `RunWatcher.begin`, `RunControl.live` and `deliveriesOf` switch on it. Device runs aren't watched: the desktop pushes events.
- Routes under `DevicesApi` (`packages/schema/src/agents/runs/devices-api.ts`), member-cookie auth, `"internal"` for agent keys:
  - `PUT /v1/agents/devices/:deviceId`: register or refresh the Mac, its CLIs and targets. Upserts the credential rows and marks missing or signed-out CLIs `broken`.
  - `GET /v1/agents/devices/:deviceId/commands`: SSE. Claims unclaimed commands on connect, so a run sent while the Mac slept starts when it wakes. Heartbeats update `last_seen_at`.
  - `POST /v1/agents/devices/:deviceId/commands/:commandId/done`
  - `POST /v1/agents/devices/:deviceId/runs/:runId/events`: `{ events: { event: RunEvent, key }[], cursor }`. Checks the run belongs to this device's credential, then `RunStore.append` plus `replies.refresh`, the same path the watcher takes today.
- Offline: the composer shows "Your Mac is offline. It'll start when it's back", with the user's cloud key offered if they have one. A run that's still queued after 24 hours fails as `"Your Mac didn't come online."`

### Desktop

`apps/desktop/src/main/agents/`:

| File | Does |
| --- | --- |
| `detect.ts` | Finds `claude` and `codex` on the login-shell `PATH`, and their versions and sign-in state (`claude auth status --json`, `codex login status`). Reads nothing from their token files. Scans recent git checkouts for targets |
| `device.ts` | Registers the Mac (`PUT`), holds the commands SSE with reconnect and backoff, and re-detects on focus and every 10 minutes |
| `worktree.ts` | `git worktree add` on `avazal/<runId>` from the target's default branch, cleans up after, pushes if the run asks |
| `runner.ts` | One `AgentProcess` per run: spawn, write input, decode output into `RunEvent`s, batch-post them (150 ms window, the same as the watcher), and kill on cancel |
| `claude-cli.ts` | `claude -p --input-format stream-json --output-format stream-json --verbose --mcp-config <avazal local MCP>`. Follow-ups write another user message to stdin, and interrupt sends the control interrupt |
| `codex-app.ts` | `codex app-server --listen stdio://` with `clientInfo { name: "avazal", title: "Avazal" }`: `thread/start`, `turn/start`, `turn/interrupt`, `item/*` deltas. It uses the user's existing `codex login`, so no Sign in with ChatGPT integration is needed |

Event decoders (`claude-cli-events.ts`, `codex-app-events.ts`) are pure and live in `packages/agents/src/harness/device/`, next to the cloud decoders, with golden-fixture tests. The desktop imports them, so the server and the desktop share one mapping and the run card shows the same steps for every lane.

Avazal context: the CLI gets the existing local Avazal MCP bridge (`apps/desktop/src/main/mcp/local-mcp.ts`) through its MCP config for that run only, so the agent can read the Slack thread or the email it was started from.

We spawn the user's own installed binary, never the `@anthropic-ai/claude-agent-sdk` copy in `node_modules`. That keeps us inside "unmodified binary, the user's own sign-in".

### Catalog and UI

- `HarnessInfo` gains `device: boolean` (true for `claude` and `codex`). `KEY_HARNESSES` is unchanged.
- Connect dialog (A3) gets a second option at the top for Claude Code and Codex: **Use your subscription on this Mac**. In the desktop app it lists the detected CLIs ("Claude Code 2.x · signed in as … · Use"). If a CLI isn't signed in, it says "Run `claude` in a terminal to sign in" and re-detects on focus. In the browser it shows "Open the desktop app to use your subscription".
- Settings → Agents (A6) "This Mac" section: device, CLIs, last seen, remove.
- Agent picker: device credentials show "on Charlie's MacBook" plus an offline dot.
- Paper first: update A2, A3 and A6 on "Avazal run", then the specs, then code, per `AGENTS.md`.

## Phases

Each phase is one PR, merged when checks are green.

**D1 · Device credentials (server)**
- Migration: `agent_devices`, `agent_credentials.kind` and `device_id`, nullable `secret` with the check, `agent_device_commands`.
- `laneOf`, `DeviceClient`, the `HarnessKeys` branch, and `DevicesApi` with routes.
- Done when: an integration test registers a fake device, starts a run on it, a fake desktop claims the command and posts events, and the run reaches done with a Slack reply refresh.

**D2 · Desktop runner with Codex**
- `detect`, `device`, `worktree`, `runner`, `codex-app`, Codex decoder with fixtures.
- Done when: a Codex run on this Mac goes from the composer to a pushed branch with live steps, follow-ups and cancel.

**D3 · Claude Code**
- `claude-cli` and its decoder, interrupt and queue delivery.
- Done when: the same flow works on a Max-plan sign-in, and `claude auth status` shows subscription usage, not API billing.

**D4 · UI**
- Connect dialog option, This Mac settings, picker badges, offline state, and the browser fallback. Screenshots in light and dark.

**D5 · Triggers and hand-offs**
- Owner-scoped triggers on a device credential run automatically. A trigger fired while the Mac is offline waits in the queue, with the same 24-hour expiry.

## Verification

- Pure: `laneOf` table test, and decoder golden fixtures recorded from real `claude -p` and `codex app-server` output.
- Integration: `packages/agents/tests/device-runs.integration.test.ts` with a fake device over the real routes.
- Desktop: `bun run test:e2e:desktop` with stub `claude` and `codex` scripts on `PATH` that replay fixtures, so CI-free runs need no subscription.
- Live: one real Codex and one real Claude Code run from a separate desktop session, not Charlie's working desktop (`AGENTS.md`).
- Security: a test asserts nothing under `~/.claude` or `~/.codex` is ever read, and `rg` over the diff for token file paths.

## Risks and open decisions

| Item | Default |
| --- | --- |
| Anthropic could read "a product spawning `claude -p` for a user" as intermediating | We never touch credentials, the binary is unmodified and run as the user on their machine, and usage is theirs. Ask Anthropic sales to confirm in writing before public launch |
| Codex plan usage inside a commercial app | Driving the user's own signed-in `codex` needs no Sign in with ChatGPT approval. Join the waitlist anyway in case we want in-app ChatGPT sign-in later |
| Mac asleep or closed mid-run | The process dies with the app. On reconnect the runner reports `failed: "Your Mac went to sleep during this run."` Resuming (`codex thread/resume`, `claude --resume`) comes later |
| Prompt injection from Slack or email content | Quoted-data framing as in agents.md. CLIs keep their own permission modes, and we pass no `--dangerously-skip-permissions` by default |
| Windows and Linux desktops | Same code, different `PATH` discovery. Mac first |
