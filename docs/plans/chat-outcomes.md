# Chat outcomes: what happens after a message is classified

Status: proposed, 2026-11-21. Nothing here is built. This plan sits between `chat-priority.md` (classification and rules) and `chat-requests.md` (tracking and reminders). It replaces the "Then" and "Hand-offs" sections of `chat-priority.md` once agreed.

## The question

Every message can be classified in many ways: it asks for something, reports a bug, comes from a customer, mentions a deadline. Then what? There were four candidates:

1. Hand off to a **local agent** (Claude Code or Codex on someone's machine) that drives Avazal through MCP.
2. Hand off to a **cloud agent** that drives Avazal through MCP.
3. Do something **deterministic**, without building a workflow builder.
4. Something better.

## Recommendation

> Superseded by [`ambient.md`](ambient.md) → Summary.

Split the outcome by *what kind of change it is*, not by where the code runs:

1. **Labels.** Classification writes facts and never decides anything. A message can carry many labels.
2. **Effects.** A small, closed set of Avazal-owned changes to a message's state in Avazal: its level, tracking, a follow-up timer and who's told. They're deterministic, instant, reversible and explainable, and they still work when every model and agent is down.
3. **Hand-offs.** Anything open-ended, or anything touching another system, goes to an **agent identity**. Whether that identity runs in the cloud or on someone's Mac belongs to the identity, not to the rule. Delivery is the existing agent inbox, and the agent acts back through the same effects over MCP.

Both rules and agents produce **suggestions**. A per-channel **autonomy setting** for each effect decides whether a suggestion applies itself or waits for one click. That setting is the configuration teams get instead of a workflow builder.

So the answer to "local, cloud or deterministic?" is: **deterministic for anything Avazal owns, an agent for anything open-ended, and the runtime is a property of the agent.** Local and cloud aren't competing designs. They're two runners behind the same inbox.

## What the research says

| Source | Lesson | What we take |
|---|---|---|
| Anthropic, [Building effective agents](https://www.anthropic.com/research/building-effective-agents) | Find the simplest solution, and add agents only when flexibility is needed. Workflows give predictability for well-defined tasks, and agents trade cost and latency for flexibility | Effects are our own predefined code. Agents are only for work we can't predefine |
| HumanLayer, [12-factor agents](https://www.humanlayer.com/blog/12-factor-agents) ([own your control flow](https://github.com/humanlayer/12-factor-agents/blob/main/content/factor-08-own-your-control-flow.md), [small focused agents](https://github.com/humanlayer/12-factor-agents/blob/main/content/factor-10-small-focused-agents.md)) | Good "agents" are mostly deterministic software with LLM steps where they matter. Break the loop between choosing a tool and calling it, for approval. Keep agents small and trigger them from anywhere | Classification is the LLM step, and resolution and effects are code. Agents get one focused packet, not the whole stream |
| LangChain, [Ambient agents](https://www.langchain.com/blog/introducing-ambient-agents) and [Agent Inbox](https://github.com/langchain-ai/agent-inbox/) | Agents triggered by events, not by chat, need human-in-the-loop as **notify**, **question** or **review** | Suggestions are "review", the Priority item is "notify", and an agent asking in the thread is "question" |
| Linear, [Triage Intelligence](https://linear.app/docs/triage-intelligence) and [auto-apply](https://linear.app/changelog/2025-09-19-auto-apply-triage-suggestions) | The model *suggests* teams, assignees and labels. Each team picks, per property and even per value, **show, hide or auto-apply**. Auto-applied values are marked and show why on hover | The autonomy setting for each effect, and the reason shown on hover |
| Linear, [AI and agent loops](https://linear.app/ai) and [delegation](https://linear.app/docs/assigning-issues) | Agents run "on a schedule or when work matches your criteria". A delegated issue keeps a human assignee who stays responsible | Hand-offs fire from a rule or a schedule, and the person who handed off stays the owner |
| Meta, [Agents Rule of Two](https://ai.meta.com/blog/practical-ai-agent-security/), after Willison's lethal trifecta | Until prompt injection is solved, an agent session should have at most two of: **untrusted input**, **sensitive data or systems**, **the ability to change state or communicate externally**. If it needs all three, a person or a dependable check confirms first | A customer message is untrusted input by definition. Any agent it wakes either loses outward actions or gets an approval step. That rules out handing customer messages to an unattended local agent with a shell |
| Temporal and Hatchet ([durable agent workflows](https://harisullahkhan.me/blog/temporal-durable-workflows-ai-agents), [support agent cookbook](https://docs.hatchet.run/cookbooks/workflow-support-agent)) | "If no reply in 24h, escalate" is a **durable timer**, not something a model remembers. Wait for a reply or a timeout, then branch | "Not addressed in X" is a deterministic effect on our job queue, never an agent's job |
| [eve ambient listening](https://eve.dev/docs/patterns/ambient-listening) | A cheap decide step on every event, and expensive work only for what passes | Labels are cheap and asked only when an enabled rule needs them. Agents wake rarely |

The common shape: **a deterministic spine, with models at the edges, and people approving anything that leaves the building.** The failures the articles describe come from either end. A rigid builder can't express what teams want. An agent that reads everything costs a lot, can't be explained, is open to prompt injection, and does nothing when it's offline.

## Why not each option on its own

| Option | Good at | Breaks on |
|---|---|---|
| Local agent for everything | Uses the person's own tools, repo and keys at no cost to us | It's asleep when the laptop is closed, and it's one person's, not the team's. Customer text plus a shell plus private files is all three Rule of Two properties on the most sensitive machine we touch. Every reminder would depend on a laptop being awake |
| Cloud agent for everything | Always on, shared and auditable | It costs money for every message. The reasons it gives are "the model thought so". Its outages drop reminders and priority. Every message becomes an injection surface for an agent with write tools |
| Workflow builder | Predictable | Steps, branches, variables and connectors are a product of their own. Every capability becomes our code, and teams hit the edges fast. This is the corner to avoid |
| **Effects + hand-offs** | Reliable where reliability matters, flexible where it doesn't | Needs one discipline: the effect list stays short (see the test below) |

## Labels

> Superseded by [`ambient.md`](ambient.md) → Taxonomy.

A label is a yes/no fact about a message, from one of two sources:

- **Signals**, which are deterministic: the author is from a customer, it's in a thread, it mentions me, no one from the team has replied. These already exist in `chat-priority.md`.
- **Judgements**, which come from Jev questions: asks for an answer or action, reports something broken, gives a deadline, or matches a team's own *about* text. Each one is asked at most once per message, only when an enabled rule needs it, and deduplicated by the hash of the question.

Built-in judgements ship as plain rules, which teams can turn off. Teams add their own labels by writing an *about* sentence, which keeps the label set open without a taxonomy we have to own. Labels are stored once per message in `chat_triage.answers` and never shown raw. People see the rule name that used them.

## Effects

> Superseded by [`ambient.md`](ambient.md) → Launch effects; Rules, effects and hand-offs.

The rule for whether something can be an effect: **one click a person could already do on that message in Avazal, changing only Avazal's state, and undoable.** If it needs steps, another system, generated text or judgement about what to do, it's a hand-off.

```ts
const Effect = Schema.Union(
  Schema.TaggedStruct("Level", { level: Level }),
  Schema.TaggedStruct("Track", { kind: KindId }),
  Schema.TaggedStruct("FollowUp", {
    after: Schema.Duration,
    unless: Schema.Literal("team-reply", "done"),
    then: Schema.Literal("raise", "notify-owner", "notify-audience"),
  }),
  Schema.TaggedStruct("Notify", { audience: Audience }),
  Schema.TaggedStruct("HandOff", { identityId: AgentIdentityId, note: Note }),
);

const Then = Schema.Array(Schema.Struct({ effect: Effect, mode: Mode })).pipe(
  Schema.maxItems(4),
);

const Mode = Schema.Literal("auto", "suggest");
```

| Effect | What it does | Default mode |
|---|---|---|
| `Level` | Urgent, attention or quiet for the audience, as in `chat-priority.md` | auto (presentation only) |
| `Track` | Tracks the message as a kind from `chat-requests.md` | suggest |
| `FollowUp` | A durable timer on the job queue. If the message isn't addressed by then, raise its level or notify someone. "Addressed" is deterministic: a reply from a teammate (not an app or agent), a ✅, or the item marked done | auto |
| `Notify` | One in-app notice to an audience, using the existing notice pipeline | auto |
| `HandOff` | Hands the message to an agent identity (below) | suggest |

There are no steps, no ordering, no variables and no connectors. A rule's effects are a set, and they apply independently. When several rules match, levels resolve per person as before, while the other effects are unioned and deduplicated by `(effect, message)`. Adding an effect later is one union member plus one handler, and the test above keeps the list from turning into Zapier.

### The autonomy setting

Each channel, or each team rule, can set every effect to **auto** or **suggest**, as Linear's per-property triage behaviour does:

- **Auto** applies the effect, marks it as applied by the rule, and shows the reason on hover with Undo.
- **Suggest** puts one chip on the message and in the Priority item, such as *Track as Bug?* or *Hand to @triage?*, with Accept and Dismiss.

Dismissals feed `chat_triage_feedback`. A rule whose suggestions are always accepted shows "Accepted 19 of 20. Apply automatically?", and one that's mostly dismissed shows "Narrow this rule?". It never changes itself. This is how a team moves from cautious to automatic at its own pace, and it's the main answer to being too opinionated: the same rule can be a quiet hint in one team and fully automatic in another.

## Hand-offs

> Superseded by [`ambient.md`](ambient.md) → Runtimes and billing; Proposals for outward actions; Guardrails for agents.

A hand-off is still a mention the rule writes for you, as `chat-priority.md` describes: it reuses audience, reach, scopes, inbox delivery and the "is working" status. Two things change.

### The runtime belongs to the identity

```ts
const Runner = Schema.Literal("cloud", "device");
```

An identity's settings say where it runs:

- **cloud** runs a hosted harness through `agent-orchestration.md` (Claude Managed Agents, Capy or Devin). This is the default for team rules: always on, shared, logged, and billed to the identity owner's key.
- **device** runs a person's own Claude Code or Codex, through the desktop app's local MCP (ID-7), `avazal mcp --channel` (ID-6), or the ACP client (AO-11). This is for personal rules, and for work that needs that person's machine or repo.

The packet is identical either way: `inbox.next` and `inbox.ack`, at-least-once, with the thread, the matched labels, the rule's note and `origin: { ruleId }`. The rule never names a runtime, so moving an identity from a Mac to the cloud changes no rules.

When a device runner is offline, the packet waits up to a TTL (default 8h), and the Priority item says "Waiting for Charlie's Mac". There's **no silent fallback to cloud**, because the two runners have different data and credentials. Nothing important is lost by waiting: level, tracking and follow-up timers already applied deterministically.

### Rule of Two, enforced by the packet, not by the prompt

The packet carries `trust: "team" | "external"`. A packet is external when any message in it is from a customer, a guest or an app.

| Packet | The agent may, without approval | Needs one click |
|---|---|---|
| `team` | Its identity's scopes, as with a normal mention | Whatever its scopes already mark as approval |
| `external` | Read, apply **effects** through MCP (track, follow up, raise or lower level) and write a **draft** | Posting in any shared or external channel, creating anything in another system, and anything beyond reading files on a device runner |

Effects are allowed because they're internal, reversible and visible. Everything outward becomes a **proposal**: the agent calls the tool, and the harness pauses between choosing the tool and running it (12-factor's factor 8). The proposal shows in the Priority item as *@triage wants to create "Export hangs on large CSVs" in Linear · Approve · Edit · Dismiss*. That's the same chip as a suggestion, so people learn one thing.

On device runners, external packets also start the session in the harness's read-only or plan mode. A customer's text should never reach a shell with write access on a laptop.

### Agents act back through the same effects

The public MCP gains the effects as tools: `track.set`, `followUp.set`, `level.set` and `suggestion.create`. Rules and agents therefore change message state through one API with one audit trail ("Tracked by @triage, from rule *Customer bugs*"). An agent that decides "this is a bug, chase it tomorrow" sets a `FollowUp` and stops. It doesn't stay awake to remember.

### Schedules, later

Linear's "loops" are a rule whose trigger is a schedule rather than a message: "Weekdays 9:00, hand open Asks older than 2 days to @triage with the note *nudge the owner or close stale ones*". It's the same `HandOff` effect with a different trigger, so it adds no new concepts. It comes after message hand-offs have a track record.

## What a team actually configures

> Superseded by [`ambient.md`](ambient.md) → Rules, effects and hand-offs; Surfaces.

| Where | Knobs |
|---|---|
| Channel → Tracking | Kinds, emoji, intake (`chat-requests.md`) |
| Channel → Rules | Templates and team rules: *when* labels, *then* effects, and auto or suggest for each effect |
| Settings → Priority | Personal rules and built-ins on or off |
| Agent identity | Runner, scopes, who can prompt it, and the daily hand-off budget |

That's four places, each with one job, and no canvas or graph.

## Examples

> Superseded by [`ambient.md`](ambient.md) → Rules, effects and hand-offs.

| Team says | Becomes |
|---|---|
| "Tell me if a customer asks something and nobody answers within 2 hours" | Built-in *Customer asked*, plus `FollowUp { after: 2h, unless: team-reply, then: raise }`. No agent |
| "Bugs in #support should become Linear issues" | Rule *Reports something broken* in #support → `Track Bug` (auto), `HandOff @triage` (suggest), with the note "find duplicates in Linear, then propose an issue". @triage proposes, and a person approves |
| "Remind me about this if Dana doesn't reply" | Personal Later with `until: reply` (`chat-requests.md`). No rule, no agent |
| "Production down → page on-call and start investigating" | Rule *Production incident* → `Level urgent` for @oncall (auto), and `HandOff @investigator` (auto, team-trust packets only), which reads logs and posts findings as a draft |
| "Every Friday, summarise open asks" | A scheduled hand-off, later |

## Build order

> Superseded by [`ambient.md`](ambient.md) → Rollout.

This changes the phases in `chat-priority.md` and `chat-requests.md`. It doesn't add to them.

1. Labels and `Level` in shadow mode (P1 as planned).
2. `Track`, `FollowUp` and `Notify` effects, the auto/suggest modes, and suggestion chips. `FollowUp` stores its due time in a row keyed by `(rule, message)`, like Later's `remind_at`, and fires through the `packages/jobs` `Defer` outcome. That outcome already carries `deferUntil` past SQS's 15-minute delay cap.
3. Effects as public MCP tools, so any connected agent can use them by mention, before rules can hand off.
4. Rule hand-offs to cloud identities, with packet trust and proposals.
5. Device runners for personal rules, external packets read-only.
6. Scheduled hand-offs.

## Open questions

> Superseded by [`ambient.md`](ambient.md) → Open questions.

- Should an approved agent reply count as "addressed" for `FollowUp`? The default is no: only a human teammate's reply or ✅ counts.
- Proposal expiry: should an unapproved proposal on an external packet expire after a day, or stay until dismissed?
- Is 4 effects per rule enough? Every example above fits in 3.
