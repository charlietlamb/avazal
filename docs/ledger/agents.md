# Coding agents in the Ledger

Design and research, 2026-12-07. Not built. Covers Capy, Claude Code (CLI, web, GitHub Action), OpenAI Codex (cloud, CLI, GitHub, Linear, Slack) and Devin. Sources are linked inline; "unconfirmed" marks claims only third-party pages support.

## Verdict: partially required

The GitHub, Slack and Linear trail already shows every agent PR, commit, review and comment, as a `github:bot:*`, `slack:bot:*` or `linear:app:*` actor with `agent` provenance (`schema/agent-actor.ts`, `sources/github/authored.ts`). What the trail loses is fixable without any new integration: the human who delegated (co-author trailers, Linear `delegate`), and the session link in PR bodies and commit trailers. Direct integration earns its keep only where the trail has no event at all: a session that is blocked on a person, fails, or never opens a PR, and its cost. Only Capy (outbound webhooks) and Devin (session API) expose that server-side. Claude Code and Codex expose it only on the developer's machine (hooks, OTEL), which is opt-in and later.

## How agent work looks today (repo, read-only)

- **Actors.** GitHub senders with `type: Bot` or a `[bot]` login become `github:bot:<login>` and every field they write is `agent` provenance (`sources/github/drafted.ts:44`, `authored.ts:12`). Slack `bot_id` posts become `slack:bot:<team>:<bot>` (`slack/mapping/message-people.ts:17`). Linear non-user actors become `linear:app:<id>` (`linear/linear-drafts.ts:14`). They show on chains like any event.
- **No delegator.** `github.commit.pushed` keeps only `commit.author.username ?? name` (`github/push.ts:76`); `Co-authored-by` trailers are dropped. In this repo 115 of the last 200 commits are `usehoplite[bot]` with a `Co-authored-by: Charlie Lamb <76403782+charlietlamb@users.noreply.github.com>` trailer, so the person behind them is in the data and thrown away. Linear's `delegate` is not decoded (`linear/linear-payloads.ts`), and `linear.issue.assigned` only fires on `assigneeId`.
- **No session.** Nothing parses session links. The link model already has a `session` role (`agent:*` producer, every field `agent`-written) and the `score-run`/`judge-run` rules for session → PR (`link-model.md`), but no producer writes sessions except Avazal's own run harness (plan §11).
- **No asks.** `ask-plan.ts:111` drops any agent event, and `ask-plan.ts:63` never addresses an agent. An agent asking for input never reaches the Inbox.

## Per agent

| Agent | Already in GitHub / Slack / Linear | Extra surface | What we'd gain beyond the trail |
|---|---|---|---|
| **Devin** | PRs by `devin-ai-integration[bot]`, branch `devin/<ts>-…`, body "Link to Devin run: app.devin.ai/sessions/<id>" and "Requested by: <name or email>" ([example](https://github.com/airbytehq/airbyte/pull/66556)). Slack and Linear triggers ([automations](https://docs.devin.ai/product-guides/automations)) | Session API: `status_enum` incl. `blocked`, `finished`, `expired`; `pull_request.url`; `requesting_user_email`; `tags` ([v1 get](https://docs.devin.ai/api-reference/v1/sessions/retrieve-details-about-an-existing-session), [v1 list](https://docs.devin.ai/api-reference/v1/sessions/list-sessions)); v3 org-scoped with `on_demand_usage` USD on Teams ([v3](https://docs.devin.ai/api-reference/v3/sessions/get-organizations-session)). No outbound session webhooks found; automations only start or message sessions | Blocked → Inbox ask, failed/expired runs, sessions with no PR, cost, vendor-asserted session → PR |
| **Capy** | PRs by the Capy GitHub App or as the human (`pullRequestAuthor`), commits as the principal ([create thread](https://docs.capy.ai/api-reference/threads/create-thread), [auth](https://docs.capy.ai/api-reference/authentication)) | Threads API with `status` `working`/`waiting`/`idle`/`failed`, `usage.totalCredits`, `authorId` ([quickstart](https://docs.capy.ai/api-reference/quickstart)); **outbound webhooks** with events such as `thread.needs_you` ([deliveries](https://docs.capy.ai/api-reference/webhooks/deliveries), [update](https://docs.capy.ai/api-reference/webhooks/update)). Signature scheme unconfirmed | Same as Devin, pushed rather than polled |
| **Claude Code** | Commit trailer `Co-Authored-By: Claude …` and PR line "Generated with Claude Code" (unconfirmed text); cloud and Remote Control commits carry a claude.ai session link, all configurable via `attribution.{commit,pr,sessionUrl}` ([settings](https://code.claude.com/docs/en/settings-reference.md)). Action: `claude[bot]`, branch `claude/` ([action](https://github.com/anthropics/claude-code-action/blob/main/docs/usage.md)). Web PR replies go out as the user's GitHub account ([web](https://code.claude.com/docs/en/claude-code-on-the-web)). No first-party Linear agent found | Local hooks `SessionStart`, `Notification` (`permission_prompt`, `agent_needs_input`, …), `Stop`, `SessionEnd`, with `session_id`, `cwd` ([hooks](https://code.claude.com/docs/en/hooks)). OTEL with `claude_code.cost.usage`, `session.id`, `user.email` ([monitoring](https://code.claude.com/docs/en/monitoring-usage)). Analytics API: daily per-user aggregates only ([analytics](https://platform.claude.com/docs/en/build-with-claude/claude-code-analytics-api)). No session API or webhooks | Local sessions only via an opt-in hook. Cloud sessions: the trailer link already gives session → PR |
| **Codex** | Reviews by `chatgpt-codex-connector` ([GitHub](https://learn.chatgpt.com/docs/third-party/github)); cloud PRs opened through the user's connected account ([cloud](https://learn.chatgpt.com/docs/cloud)); PR bodies link `chatgpt.com/codex/tasks/<id>` ([example](https://github.com/openai/codex/pull/5069/files)); branch `codex/` (unconfirmed). Linear: assign to Codex, progress in issue Activity, summary links the task ([Linear](https://learn.chatgpt.com/docs/third-party/linear)). Slack replies link the task ([Slack](https://learn.chatgpt.com/docs/third-party/slack)) | Hooks incl. `PermissionRequest`, `Stop`, `SessionEnd` ([hooks](https://learn.chatgpt.com/docs/hooks)); `notify` fires only `agent-turn-complete` ([source](https://github.com/openai/codex/blob/main/codex-rs/hooks/src/legacy_notify.rs)); `exec --json` has tokens, no cost ([events](https://github.com/openai/codex/blob/main/codex-rs/exec/src/exec_events.rs)); analytics are daily aggregates ([analytics](https://learn.chatgpt.com/docs/enterprise/analytics-api)). No task API or webhooks found | As Claude Code |

Linear's own agent model sets the agent as the issue's `delegate` and keeps the human as assignee, with an `AgentSession` per delegation ([Linear agents](https://linear.app/developers/agents)). Agent session webhooks go to the agent's app, so our Linear source sees the delegation and the agent's comments, not the session (inferred from that page).

## Recommendation: (a) now, (b) for Capy and Devin, (c) later and opt-in, not (d)

### Data model

- **No new identity kind.** Agent actors stay `github:bot:*`, `slack:bot:*`, `linear:app:*`, plus `<vendor>:agent:<id>` for direct sessions, which `isAgentActor` already treats as agents. Never rewrite an agent event's actor to the human: that would make bots ask and resolve Inbox items and inflate people's feeds.
- **Delegation is a field, not identity.** `data.onBehalfOf` holds a human actor key, owner-provenance when the system of record says it (Linear delegator, Capy `authorId`, Devin's requester as the vendor reports it) and agent-provenance when the agent wrote it (a trailer). It resolves through the existing identity joins. Only deterministic keys qualify: a GitHub noreply email `<id>+<login>@users.noreply.github.com` gives `github:user:<login>`; a plain email resolves only through a verified-email join; "Requested by: Charlie Lamb" is a name and never joins (plan §9).
- **A session is a subject.** `agent-session:<vendor>:<id>` (e.g. `agent-session:devin:devin-abc`). Events on it: `agent.session.started`, `.needs_input`, `.resumed`, `.finished`, `.failed`, with `data.vendor`, `data.onBehalfOf`, `data.cost {amount, unit: usd|acu|credits}`, `data.prUrls`, `data.issueKeys`. Duration is the span of its events. Avazal's own runs (`avazal.run.*`, plan §11) add a ref to the session subject their harness returns, so a triggered run and the vendor's session are one thing.
- **Privacy.** Store lifecycle, links, status and cost; never prompts, transcripts or tool arguments. Titles are sealed like every title (plan §3). Local hook events are sent only when a developer installs the hook, and only for repositories the org already records.

### Linking

Deterministic, in trust order:
1. A vendor's signed session record naming its PR (`pull_request.url`, Capy's PR) is a writer ref session `implements` PR, `asserted`, the same as the run harness's refs (`link-model.md` producers).
2. A vendor record naming a Linear issue key, or a Linear delegation, is a writer ref session `implements` ticket.
3. Session links in PR bodies and `Claude-Session`-style trailers are agent-written, so they are cues for `judge-run` (already in the model), not trusted links. When (1) also exists, the pair is already trusted.
4. Branch prefixes (`devin/`, `claude/`, `codex/`) only mark agent work. Branch joins stay candidates (plan §5).
5. **Respect `MAX_REFS` (50, `schema/envelope.ts`).** Reads cap the refs they return at 50 (#1522), and writers may send at most 50. A lifecycle event never carries the session's whole history as refs: each event refs only what is new since the last one (the PR it just opened, the issue it was started from), and `data.prUrls`/`data.issueKeys` stay bounded data, not refs. A session that touches more than 50 subjects (a sweeping refactor or a triage Devin) writes one `agent.session.linked` event per batch of up to 50, so no single event is truncated and the chain still sees every link.
6. A session with no PR or key goes through `score-about`/`judge-about` like any message, as a suggestion.

### Inbox

`agent.session.needs_input` becomes an ask to `onBehalfOf`, `kind: reply`, `reason: agent`, resolved by the session's next `resumed`, `finished` or `failed`. It is one seed row in `asks/cues/ask-cues.ts` with `Addressing.Field($.data.onBehalfOf)` and `NO_JUDGE`, plus one rule in `ask-plan.ts`: an agent event may ask when its cue is structured (no judge) and the addressee resolves to a person. Free-text agent comments ("could you confirm…") stay excluded. The ask links to the vendor's session URL, where the reply happens; we don't relay replies.

### Setup per agent

| Agent | What the user does | Our side |
|---|---|---|
| All | Nothing new | Phase 1 attribution in the existing GitHub and Linear mappers |
| Capy | Sources → Add → Capy: paste a Capy key (read-only service user) | We create the outbound webhook pointing at `/ledger/webhooks/in/<sourceId>` through Capy's API, with a mapping preset |
| Devin | Sources → Add → Devin: paste a service-user key with `ViewOrgSessions` and the org id | A poll source on the backfill runner, every few minutes, `updated_at`-cursored |
| Claude Code, Codex | Optional: `avazal-ledger hook install` writes hook config calling `avazal-ledger hook <event>` with an `avl_` key | Posts `events.write`; managed-settings snippet for org-wide rollout |

### Build cost (estimate)

Phase 1 is about 2 days. Phase 2 is about 2 days for the Capy preset plus 3 to 4 days for the Devin poller. Phase 3 is about 2 days for the CLI hook. Each new vendor adds one mapping preset, kept current as their APIs change.

### Phased plan

1. **Attribution, no new sources (smallest first step).** In `sources/github/push.ts` record `data.coAuthors` from trailers, and `data.onBehalfOf` when the pusher is a bot and exactly one co-author is a GitHub noreply address. In `pull-request.ts` and `push.ts` extract session URLs into `data.agentSession` (a data-driven pattern list beside `links/model/seed.ts`, one row per vendor). Decode `delegate` in `linear/linear-payloads.ts` and emit `linear.issue.delegated` in `linear-mappers.ts` with the agent as subject actor and the updater as `onBehalfOf`. Dashboard: show "via <agent>" from `onBehalfOf`. Exit: in this repo's history, `usehoplite[bot]` commits show Charlie as `onBehalfOf`.
2. **Agent sessions from Capy and Devin.** Add `agent-session` subjects and the event types above; a Capy mapping preset on the generic intake (`sources/generic/mapping.ts`; add a scheme in `intake/schemes/` if Capy doesn't use Standard Webhooks); a Devin poll reader on the backfill runner. Both reuse the vendor clients and event decoders already in `packages/harnesses/src/{devin,capy}` (and `polled.ts`) rather than new ones. Both register through the generic `sources.*`/`targets.*` surface the Sources thread is building, not new routes. Add the needs-input ask cue. Exit: a Devin session blocked on staging puts one ask in the delegator's Inbox and clears on finish; a failed Capy thread with no PR shows on the chain of the issue it named.
3. **Local hooks, opt-in.** `apps/ledger-cli` gets `hook install` and `hook <event>`: Claude Code `SessionStart`, `Notification` (needs input), `Stop`, `SessionEnd`, and Codex `SessionStart`, `PermissionRequest`, `Stop`, `SessionEnd`, mapped to the same event types, with repo and branch from `cwd` and no prompt text. Ship only if phase 2 shows the session events get used.
4. **Cost from OTEL, only if asked for.** An OTLP log receiver keyed by `session.id` for `claude_code.cost.usage`. Not before a customer asks.

### What not to do

- No per-vendor routes, connectors or tables: presets on the one Sources surface.
- No name matching for delegators ("Requested by: <name>") or agents.
- No transcript, prompt or tool-argument storage, and no reply relay from the Inbox into vendor sessions.
- No MCP write tool for agents to tag their own session to a chain (option d). It needs a key in every agent session and a prompt to call it, so coverage would be patchy. Agents keep reading through the MCP.
- No OTEL ingestion or analytics-API aggregates now. They are daily or per-user totals, not events, and they drift towards scoring people (plan §1).
- No GitHub App or Linear app per agent: the existing sources already see their output.
