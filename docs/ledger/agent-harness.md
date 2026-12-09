# Ledger agent: one eve agent for Slack and triggers

Status: phase 1 built and self-hosted inside the Ledger API on `apps/server`. Supersedes the in-house loop planned in #1702 and the Vercel hosting in #1704.

Two things only:

1. **Ask Avazal in Slack.** A DM or @mention gets an answer from the Ledger, as the person asking.
2. **A trigger runs the same agent with a prompt** and posts the result to its owner.

Everything else (writes, approvals, streaming, suggested prompts, Opus escalation) waits until one of these needs it.

## 1. What eve does and what we own

[eve](https://eve.dev) is Vercel's open-source (Apache-2.0) agent framework: an agent is a directory of files, and every session is a durable workflow.

| Concern | Owner | How |
|---|---|---|
| Tool loop, model calls, retries, compaction | eve | `agent/agent.ts` sets the model, Sonnet 5.5 through `eve/models/anthropic` |
| Run store, durability, resume after a crash | eve | Workflow sessions in Postgres (`@workflow/world-postgres`), schemas `workflow` and `graphile_worker` |
| Slack threads, "Thinking…" status, reply, error notice | eve | `agent/channels/slack.ts` is `slackChannel()` |
| **Slack door**: signature, dedupe, install routing | us | The existing Avazal app and `/webhooks/slack/events`; `SlackDoor` hands DMs and @mentions to eve |
| **Who is asking** | us | eve's Slack principal `slack:<team>:<user>` → a 5-minute in-memory `avs_` token → Ledger resolves it to the member who connected that Slack user |
| **Tools** | us | The public Ledger MCP, unchanged, consumed as an eve connection |
| **Trigger matching and noise rules** | us | `apps/ledger-api` triggers as today; an `Agent` action calls eve (phase 2) |

```mermaid
flowchart LR
  S["Slack DM / @mention"] -- "/webhooks/slack/events" --> D["SlackDoor<br/>(apps/ledger-api)"]
  D -- "connected member: hand-off" --> E["eve, in the same process<br/>loopback 127.0.0.1:3093"]
  D -- "stranger" --> R["refusal reply"]
  E -- "MCP + Bearer avs_" --> L["Ledger MCP on loopback"]
  E -- "thread reply (bot token from slack_installs)" --> S
```

## 2. Identity

- `SlackDoor` checks the Slack signature, routes the install, drops Slack retries, and passes user DMs to the bot and @mentions to `SlackAgent`. Bots, edits and deletions never reach eve. An unconnected Slack user gets a fixed refusal and eve never runs.
- Answers are private. An @mention in a channel (public, private or Slack Connect) is answered in the asker's DM with the bot: the door opens a DM thread quoting the question, tells the asker in the channel with an ephemeral note, and hands eve that DM thread. Nobody else's question or answer shares the session. Thread replies without a mention are not answered, and edits never rerun.
- If the Ledger or eve fails before answering, the asker gets a short "couldn't reach the Ledger" note instead of silence.
- `agent/instructions/now.ts` tells the model the current date and time in the asker's Slack time zone (`users.info` `tz`, UTC if unknown), so "today" and "this week" mean the asker's day.
- The door forwards the original body to eve's `/eve/v1/slack` with a per-process hand-off secret; eve's `webhookVerifier` accepts only that, so nothing outside the process reaches eve's Slack route.
- eve's bot token comes from `ledger.slack_installs` per team. No `SLACK_*` secrets for the agent.
- For each MCP connection eve asks `AgentAskers` for a 5-minute `avs_` token held in memory. `Callers` resolves it with `readSlackMember` to a `ledger:read` claim. No shared secret: the token never leaves the process.

## 3. Files

| File | Purpose |
|---|---|
| `apps/ledger-api/agent/` | The eve agent: model, instructions, Slack channel, Ledger connection |
| `apps/ledger-api/src/agent/eve.ts` | `Eve` layer: config, host callbacks, loads the built bundle |
| `apps/ledger-api/src/agent/agent-listener.ts` | Loopback listener for eve's workflow callbacks and the MCP |
| `apps/ledger-api/src/agent/slack-agent-live.ts` | `SlackAgent`: DM check, stranger refusal, hand-off |
| `packages/ledger/src/agent/` | `AgentAskers`, `AgentHost`, `SlackAgent` tag |
| `packages/ledger/src/sources/slack/door/agent-asks.ts` | Which Slack events are asks |
| Tests | `agent-askers.test.ts`, `slack-door.integration.test.ts`, `mcp-slack-agent.integration.test.ts`, `agent.live.test.ts` (real model, `bun run agent:live`) |

## 4. Phases

| Phase | Contents | Exit gate |
|---|---|---|
| **1. Ask in Slack** | eve in the Ledger API, the asker registry, the Ledger caller | Tests and the live run below; one real DM after deploy |
| **2. Trigger runs the agent** | Action `Template \| Agent { prompt }` on a trigger. `FireDispatch` posts the prompt to eve's session API on loopback as the owner, and eve delivers to the owner's DM. Per-owner cap (6/hour, 20/day) and 5-minute coalescing | A fire produces exactly one DM |
| **3. Tool gaps** | Relative time windows, several people per call, `work_list { shippedSince }`, `guide_get` | The MCP question tests plus "this week" and "shipped" |

## 5. Hosting, Slack and secrets

- **Host.** The existing App Runner service. The image builds the agent (`bun run --cwd apps/ledger-api agent:build`, Nitro `standard`) and sets `LEDGER_AGENT_BUNDLE`; the Ledger API imports it and serves it on `127.0.0.1:3093` only. No Vercel, no new service. Workflow workers run in every instance and share Postgres, so a step can resume on another replica.
- **Database.** Role `ledger_agent` (`apps/ledger-api/sql/roles.sql`), URL `LEDGER_AGENT_DATABASE_URL` in Infisical `/ledger`, created by `infra/ledger-database.sh`. `infra/deploy-server.sh` runs the Workflow migrations (`agent:bootstrap`) on every deploy.
- **Slack.** The current Avazal app, unchanged: it already has `app_mentions:read`, `im:history`, `chat:write` and the `app_mention` and `message.im` events on `/webhooks/slack/events`. eve's "Thinking…" status needs `assistant:write`; without it eve logs a warning and still replies.
- **Secrets.** `ANTHROPIC_API_KEY` (already used by the server) and `LEDGER_AGENT_DATABASE_URL`. The agent stays off, with a log line, until both and the bundle are present.

## 6. Verified locally

- `bun run agent:live`: the Ledger API with the built agent, real Sonnet 5.5, Postgres world as `ledger_agent`, a stub Slack API. A signed DM to `/slack/events` from the connected user got "Nothing needs you right now. Your Ledger inbox has 0 items…" after MCP calls as that member; an unconnected user got the refusal.
- eve reads `agent/connections/*.ts` at build time, so the MCP URL is the fixed loopback constant `AGENT_MCP_URL`.
