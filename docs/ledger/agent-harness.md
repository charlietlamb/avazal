# Ledger agent: one eve agent for Slack and triggers

Status: phase 1 built (this PR). Supersedes the in-house loop planned in #1702.

Two things only:

1. **Ask Avazal in Slack.** A DM or @mention gets an answer from the Ledger, as the person asking.
2. **A trigger runs the same agent with a prompt** and posts the result to its owner.

Everything else (writes, approvals, streaming, suggested prompts, Opus escalation) waits until one of these needs it.

## 1. What eve does and what we own

[eve](https://eve.dev) is Vercel's open-source (Apache-2.0) agent framework: an agent is a directory of files, it runs on Vercel or self-hosted, and every session is a durable workflow.

| Concern | Owner | How |
|---|---|---|
| Tool loop, model calls, retries, compaction | eve | `agent/agent.ts` sets the model, Sonnet 5.5 through `eve/models/anthropic` |
| Run store, durability, resume after a crash | eve | Workflow sessions; nothing in `ledger.*` |
| Slack door: signature check, DMs, @mentions, threads, dedupe, "Thinking…" status, reply, error notice | eve | `agent/channels/slack.ts` is `slackChannel()` |
| Thread follow-ups and history | eve | One Slack thread is one session |
| Approvals, when we add writes | eve | `approval` on the connection (`once()`, `always()`) |
| **Who is asking** | us | eve's Slack principal `slack:<team>:<user>` → a 5-minute HMAC token → Ledger resolves it to the member who connected that Slack user |
| **Tools** | us | The public Ledger MCP, unchanged, consumed as an eve connection. No second tool layer |
| **Trigger matching and noise rules** | us | `apps/ledger-api` triggers as today; an `Agent` action calls eve (phase 2) |
| Guides and tool gaps | us | Added to the MCP catalogue, so every MCP client gets them |

```mermaid
flowchart LR
  S["Slack DM / @mention"] --> E["eve agent<br/>apps/ledger-agent"]
  T["Ledger trigger fire<br/>(phase 2)"] -- "POST /eve/v1/session" --> E
  E -- "MCP + Bearer avs_ token<br/>(signed per asker)" --> L["Ledger MCP<br/>api.avazal.com/mcp"]
  L -- "Callers: avs_ → Slack member → Claim{org, user, ledger:read}" --> L
  E -- "thread reply" --> S
```

## 2. Identity

- eve's default Slack auth gives each message a `user` principal `slack:<team>:<user>`. Bots are `service` principals and never reach the Ledger.
- `apps/ledger-agent/agent/lib/ledger-auth.ts` signs `avs_<team>.<user>.<expiry>.<hmac>` with `LEDGER_AGENT_TOKEN`, a secret shared with the Ledger API. Tokens live 5 minutes; eve asks for one per connection.
- `apps/ledger-api/src/auth/callers.ts` checks the signature and expiry, then `readSlackMember` finds the active Slack install for the team and the member who connected that Slack user. The claim is `credential: "run"` with `ledger:read` only. No match → 401, and the agent tells the person to connect Slack in Avazal.
- The token proves which Slack user asked; the Ledger still decides what that person can see.

## 3. Files

Added:

| File | Purpose |
|---|---|
| `apps/ledger-agent/agent/agent.ts` | Model: Sonnet 5.5 |
| `apps/ledger-agent/agent/instructions.md` | The always-on prompt, four sentences |
| `apps/ledger-agent/agent/channels/slack.ts` | eve's Slack channel, defaults (DMs, @mentions, threads) |
| `apps/ledger-agent/agent/connections/ledger.ts` | The Ledger MCP, authed per asker |
| `apps/ledger-agent/agent/lib/ledger-auth.ts` | Slack principal → signed token |
| `packages/ledger/src/api/slack-agent-token.ts` | Sign and verify `avs_` tokens |
| `readSlackMember` in `sources/slack/store/connection-repository.ts` | Slack user → member |
| Tests: `apps/ledger-agent/tests/ledger-auth.test.ts`, `apps/ledger-api/tests/mcp-slack-agent.integration.test.ts` | Asker signing; the Ledger accepts the asker and refuses strangers, forged, expired and disabled-install tokens |

Removed, because eve owns bot DMs: the Workspace "describe a trigger in a DM" path, `dm-describe.ts`, `bot-dms.ts`, `packages/slack/src/render/describe.ts`, the `DirectMessaged` app event and the `DescribeInDm` job, and their tests. Trigger creation from Slack comes back later as an MCP tool behind an eve approval, if anyone asks for it.

Not built, and cut from #1702's plan: `ledger.runs` and `run_steps`, `AgentLoop`, `AgentWorkers`, the sweeper, `Callers.ofRun`, `SlackReplies`, the in-process toolset, the Ledger interactivity route and the Slack status code. eve covers each of them.

## 4. Phases

| Phase | Contents | Exit gate |
|---|---|---|
| **1. Ask in Slack** (this PR) | The eve app, the asker token, the Ledger caller, the DM path removed | Unit and integration tests; local run below; then Charlie's deploy (§5) and one real DM |
| **2. Trigger runs the agent** | Action `Template \| Agent { prompt }` on a trigger. `FireDispatch` posts the prompt to eve's session API with route auth naming the owner (`slack:<team>:<user>` from their Slack connection), and eve delivers to the owner's DM through `slackChannel().receive`. Keep today's fire keys; add a per-owner cap (6/hour, 20/day) and 5-minute coalescing in the matcher. The agent may answer "nothing worth saying" and post nothing | A fire produces exactly one DM; caps and coalescing tests |
| **3. Tool gaps** | In the MCP catalogue: relative time windows, several people per call, `work_list { shippedSince }`, `work_get` or proof `entities_get` covers it, `guide_get` with a few markdown guides | The existing MCP question tests plus new ones for "this week" and "shipped" |

## 5. Charlie's decisions

1. **Hosting.** Recommended: a new Vercel project for `apps/ledger-agent` (root `apps/ledger-agent`, Node 24, build `eve build`). Vercel runs the durable workflows with nothing else to operate. The alternative, self-hosting next to `apps/server`, needs a Postgres Workflow world, a long-running Node service and a proxy route.
2. **Slack app.** eve's channel needs its own Event Subscriptions URL (`https://<agent host>/eve/v1/slack`), and the current Avazal app's URL already points at `apps/server`. Recommended: a second Slack app, "Avazal Agent", installed once per workspace, with bot scopes `app_mentions:read`, `chat:write`, `im:history`, `channels:history`, `groups:history`, `mpim:history`, `assistant:write` and events `app_mention`, `message.im`, `message.channels`, `message.groups`, `message.mpim`. The alternative is moving the current app's URL to eve, which would cut off Workspace events.
3. **Model spend.** Avazal's Anthropic key (`ANTHROPIC_API_KEY`) in the agent project, billed per token. eve itself is free.
4. **Secrets** for the agent project: `ANTHROPIC_API_KEY`, `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET` and `LEDGER_AGENT_TOKEN`. `LEDGER_AGENT_TOKEN` also goes in the server's SSM (`/avazal/server/core/`), then the server is redeployed. The Ledger accepts no `avs_` token until it has the secret.

## 6. Verified locally

- `bun test` in `apps/ledger-agent` (3 pass) and `apps/ledger-api/tests/mcp-slack-agent.integration.test.ts` (1 pass, 11 assertions).
- `eve build` succeeds. On the built server, a signed Slack request returns 200 and a forged one 401.
- A real run: the local stack with a seeded Slack install, the built agent with real Sonnet 5.5 and a stub Slack API. A signed DM from the connected Slack user got the reply "Your Ledger inbox is empty…" after an `inbox_list` call as that member. A DM from an unconnected Slack user got a refusal and no data.
- eve reads `agent/connections/*.ts` at build time, so `LEDGER_MCP_URL` is a build-time override; the secret is read when each token is issued.

Not verified: a real Slack workspace and a Vercel deploy, both waiting on §5.
