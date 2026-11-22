# Ambient listening

Status: proposed, 2026-11-22. Nothing here is built. This is the one plan for classifying incoming chat and email and acting on it. It supersedes the overlapping parts of `chat-priority.md`, `chat-requests.md` and `chat-outcomes.md`; each replaced section there points here. Designs: Paper "avazal premium", pages [p-F-2](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-F-2) and [p-H-1](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-H-1); a third page, "Ambient · where it lands", is in progress. How we build it, including connections (keys and linked subscriptions), runtimes, the MCP tools, runs history, storage and the PR plan, is in [`ambient-backend.md`](ambient-backend.md).

## Summary

Every incoming chat and email message gets two labels, **priority** (urgent, attention, normal, quiet) and **type** (bug, question, request, feature request, other). The model answers a few narrow questions. Sender, mention and ownership come from data, and a pure function turns both into each person's priority. Urgent is rare by construction. After labelling, one of three things happens: nothing; a small **in-app effect** (create a task, send an in-app notice, set a reminder) that applies immediately and can be undone; or a **hand-off** to an agent identity, which acts through Avazal's MCP. Agents run hosted by default. The agent may be Avazal's or the user's own, with its own tools. It ends by calling `report` ("this is what I did"), and it calls `ask` when it needs a person. Outward Avazal tools need an approved `ask`. A user's own tools follow their own runtime's permissions, and Avazal shows that transcript honestly.

## Problem and principles

Avazal sees every Slack and Gmail message a person gets, and most of it doesn't need them. Products that do this well keep the model's output to one or two dimensions and derive everything else from data: Gmail Priority Inbox trains on whether a person acted on a message within a time window ([paper](https://static.googleusercontent.com/media/research.google.com/en/us/pubs/archive/36955.pdf)) and saved users about 6% of email time, 13% for heavy users ([Fast Company](https://www.fastcompany.com/1714786/googles-priority-inbox-will-save-13-your-time)). [Outlook Focused Inbox](https://support.microsoft.com/en-us/outlook/mail/focused-inbox-for-outlook) and [Copilot Prioritize](https://support.microsoft.com/en-us/outlook/copilot-outlook/prioritize-my-inbox) follow the same pattern, as do Superhuman's [custom split inbox](https://help.superhuman.com/hc/en-us/articles/46005636204941-Custom-Split-Inbox) (live preview, 14-day backfill, at most 7 splits), [Intercom Fin attributes](https://www.intercom.com/help/en/articles/12397126-fin-attribute-best-practices), [Linear Triage Intelligence](https://linear.app/docs/triage-intelligence) and [Front](https://help.front.com/en/articles/4874880), where rules run before AI. eve's [ambient listening](https://eve.dev/docs/patterns/ambient-listening) and [decide guide](https://eve.dev/docs/guides/decide) screen every event cheaply and do expensive work only on what passes.

Failures come from overreach. Apple pulled its notification summaries for news after they put wrong text under publishers' names ([BBC](https://www.bbc.com/news/articles/cq5ggew08eyo)). Apple Mail categories hid mail people needed, and Microsoft replaced Outlook Clutter, which moved mail away, with Focused Inbox, which only sorts it. Detecting requests in email is hard even with careful models: about 80% precision at about 50% recall ([Cohen et al.](https://aclanthology.org/W04-3240.pdf)). Interruptions cost time and stress even when the work resumes ([Mark et al.](https://ics.uci.edu/~gmark/chi08-mark.pdf)).

Principles, from [Microsoft HAX](https://www.microsoft.com/en-us/haxtoolkit/library/), [Google PAIR](https://pair.withgoogle.com/chapter/feedback-controls/) and [calm technology](https://calmtech.com/):

1. **Additive and quiet.** Labels add a hint. They never take away anything people get today.
2. **Narrow model, explained output.** The model answers yes/no questions with evidence criteria. Every visible mark names the rule or signal behind it.
3. **Deterministic spine.** A deterministic trigger fires, a model decides, and hard limits bound what it can do ([Anthropic, building effective agents](https://www.anthropic.com/research/building-effective-agents); [12-factor agents](https://github.com/humanlayer/12-factor-agents)). There are no workflow steps. Effects are tools with permissions, so better models make better choices with the same tools ([writing tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)).
4. **People approve anything that leaves Avazal.**

## Taxonomy

### What the model answers

The research recommended three model dimensions: needs-me (act, aware, none), kind, and time-bound. Charlie's decision is that people see two things, priority and type. This plan reconciles them: the model answers **type** plus two narrow questions, and priority is never a model output. It's resolved per person from those answers and data.

| Question | Form | Used for |
|---|---|---|
| `type` | One Jev `choice` over bug, question, request, feature request, other, each with a probability | Type label. Below 0.6 on the top option it's `other` |
| `incident` | Jev `noul` with the strict rubric below | The only route to urgent |
| `asksAction` | Jev `noul`: does it ask someone for an answer, decision or action? | Needs-me, together with the data below |

Time-bound ("by Friday") is left out at launch. It's only useful once reminders read it, and it can be added as another `noul` question later without changing stored rows.

`noul` already exists (`packages/ai/src/domain/questions.ts`). `choice` is a Jev question form that `chat-priority.md` describes but that client doesn't support yet. Adding it is one member of the `Question` union.

### Facts from data, never from the model

| Fact | Source |
|---|---|
| Sender kind: teammate, customer or guest, app, agent | Home org from `chat_orgs`, `chat_members.org_external_id`, `is_guest`, app authors. For mail, the existing `fromPerson` and automated rules (`packages/ai/src/domain/rules.ts`) |
| Known sender: the viewer has written to them before | Sent chat and mail |
| Direct: a DM, a mention of me or my group, a thread I'm in, mail addressed to me | Chat mentions and members, mail headers |
| Owner: I own a tracked item or task on this message | `chat-requests.md` tracking, tasks |
| Shared channel | `chat_conversations.shared` |

### Strict urgent rubric

Urgent needs **all** of the following:

1. `incident` ≥ 0.9. The `noul` question's true criteria accept only evidence of: production or a core service down or unreachable; customers unable to use the product right now; data lost or corrupted; or a security incident (breach, leaked credential, account takeover). Its false criteria name what usually gets over-called: a normal bug report, a single user's error, slowness, a deadline, an angry tone, "ASAP", a feature request, or something already resolved in the thread.
2. Type is `bug` or `other`. Questions and requests are never urgent.
3. A human author, never an app or agent. An alert bot can be made urgent only by an explicit team rule, not by the model.
4. The viewer has a relation to the message: direct, owner, or in the audience of a rule that routes incidents to them (for example on-call). Being in a big channel isn't enough.
5. Inside the urgent budget (restraint rule 3) and past the shadow gate (rule 4).

When condition 1 holds but any of 2 to 5 fails, the message is attention, never normal. "A normal bug report is attention, not urgent" falls out of condition 1.

### Resolving priority (pure, per person)

```
urgent     all five rubric conditions
attention  rubric condition 1 holds but the rest fail
           | direct and asksAction ≥ 0.75
           | owner
           | type = bug from a customer in a shared channel the viewer is in
quiet      app or automated sender with no relation to the viewer
           | a team rule says quiet, and the sender isn't known or home org (rule 2)
normal     everything else
```

Mail keeps its tabs (`packages/ai/src/domain/tabs.ts`). Priority is a separate column and changes nothing about which tab a message is in.

### Custom labels (later)

A team can add a label in plain words once it needs one, never during setup: a name of at most 24 characters, *matches*, *doesn't match* and a few examples. It compiles to one `noul` question, keyed by a hash of its text as in `chat-priority.md`. Before saving, it's previewed on the last 14 days of messages, Superhuman-style. It can be applied automatically only after people mark at least 90% of the preview as correct.

## When classification runs, and what it costs

| | Chat | Email |
|---|---|---|
| Trigger | A live `MessageUpserted` after `chatStore.apply(..., { live: true })` in `packages/chat-sync/src/services/ingest/ingest.ts`, through an optional `MessageArrivals` port read with `Effect.serviceOption`, the same way `announceAppReplies` reads `AppReplies` | The existing mail classification (`packages/ai/src/services/classification/classify.ts`). The three questions join the same Jev call as `fromPerson` and `needsReply` |
| Skipped with no model call | Edits, deletes, history and backfill, the viewer's own messages, app and agent authors (labelled `other` and `normal` from data), and messages under 4 words with no `?` | Mail already settled by rules (`packages/ai/src/domain/rules.ts`) |
| Queue | The AI realtime lane (`packages/ai/src/services/queue/ai-queue.ts`), grouped by **conversation** rather than workspace, so one busy channel can't block everyone else's (FIFO head-of-line) | Unchanged |
| Latency | p95 under 5s from ingest to label. Notifications never wait for it (restraint 1). A late label only upgrades | Unchanged |

**Model: reuse Jev, not Haiku.** Jev (`jev-1.13.0`, `packages/ai/src/services/jev/jev.ts`) returns a probability per question, so thresholds stay in code and can move as labelled data grows. It already has retries, a timeout and a shared prompt-injection neutralizer. At $0.042 per million input tokens and about 1,200 tokens per message (`chat-priority.md`), a label costs about $0.00005, so 10,000 messages a day cost about $0.50. A generative model such as `claude-haiku-5-5` (already used for drafts in `packages/ai/src/services/drafts/draft-model.ts`) returns text, not calibrated probabilities. It costs more per call and would need its own parsing and thresholds. Haiku stays for generated text, such as suggesting a custom label's wording. Labels are counted as "classifications" in billing (`packages/schema/src/billing.ts`), the same as mail.

## Rules, effects and hand-offs

### A rule is one sentence

> When ‹condition›, hand to ‹@agent› with ‹prompt›, at ‹suggest | auto›.

The condition is a type, a priority, a custom label or a plain-words *about*, optionally narrowed by the scopes and deterministic conditions of `chat-priority.md` (channels, customers, from, mentions). The scopes, conditions, owners, audiences, open editing, history and Try sections of that plan still hold. What changes is the *then* part: a rule has no list of steps. It names one agent identity and a prompt of up to 500 characters. That identity's tools and permissions bound what happens. This is the [ambient agents](https://www.langchain.com/blog/introducing-ambient-agents) and [Linear Loops](https://linear.app/docs/loops) shape, and the direction Zapier took by folding Agents into Zaps, rather than a workflow builder.

A rule can also name **one deterministic effect** with no agent ("when Bug in #support, create a task in Support bugs"). That's a shortcut for the common case, and it's the same effect an agent would call.

| Mode | Behaviour |
|---|---|
| `suggest` (default) | A chip on the message: *Hand to @triage?* or *Create task?*. One click runs it |
| `auto` | Runs as soon as the label lands, with a receipt and Undo |

"Apply automatically?" is offered only after about 19 of the last 20 suggestions were accepted. Rules never edit themselves.

### Launch effects

Every effect is an MCP tool backed by a server service, so a rule shortcut, an agent and a person clicking in the app all go through one implementation and one audit trail. Each writes a receipt with its inverse.

| Tool | Does | Undo | Exists today as |
|---|---|---|---|
| `tasks.create` | A task in a list the identity's owner can edit, linked to the message | Deletes the task | Tasks are Slack List rows (`packages/schema/src/tasks/tasks.ts`, `taskSourceKey` = `slack-list:<fileId>`), dashboard API only |
| `notices.send` | An in-app notice to a person or the rule's audience. The text is built from a template (rule name, type, message title), never written by AI | Marks it read and records the dismissal | The `agent` notice reason in `packages/schema/src/chat/notices/notice.ts`, which today is only built client-side |
| `reminders.set` | A Later item with `remindAt` for the identity's owner or a person in the audience | Deletes the item | `chat_later` (`packages/db/src/schema/chat/later.ts`), surfaced by `notice-reminders.ts`, dashboard API `/v1/chat/later` only |

The run contract (`report`, `ask`, risk classes and the gate) is in `ambient-backend.md`. There are no per-provider tools: the agent files a GitHub or Linear issue with its own tools, and the issue shows up as an outcome link. `chat-requests.md` tracking (`Track`) and follow-up timers join the effect list after launch, each as one more tool.

### Asking before acting

Every catalog operation declares one of `read`, `inApp` or `outward` explicitly. Today `reachesPeople` is a name check, true only for `send` and `reply` (`packages/schema/src/public/catalog.ts`), and it misses `drafts.send`, `events.respond`, `documents.update` and others. Inside a run, an `outward` Avazal call without an approved, matching `ask` fails with `AskFirst`. The agent calls `ask { question, detail?, link?, action? }`. People see one generic ask card with **Approve**, **Edit**, **Dismiss** or a free-text **Reply**, and the answer goes back to the agent, which carries on. Asks expire after 24 hours. Only the identity's owner or the rule's audience can answer. Avazal can't gate the tools a user's own agent brings, and those runs say so in the UI.

Posting into a team-only channel counts as outward at launch. See the open questions.

## Runtimes and billing

| Runtime | When | How |
|---|---|---|
| **Hosted (default)** | Team rules and personal agents that need no machine | Avazal's own bounded agent loop (`@effect/ai`) in the worker, on Avazal's Anthropic key (credits) or a customer's Anthropic or OpenAI key. The run's granted catalog tools are called in-process through the same gate `/mcp` uses |
| **Vendor** | The identity runs on Capy, Cursor, Devin or Claude Managed Agents | Existing harness adapters, with the packet as the prompt and the Avazal MCP attached where supported |
| **Local (opt-in)** | Personal agents whose owner has linked their own Claude or ChatGPT subscription | The desktop app spawns the user's own unmodified `claude -p` ([headless mode](https://code.claude.com/docs/en/headless)) or `codex exec`, which they signed into themselves, pointed at the local MCP proxy (`apps/desktop/src/main/mcp/local-mcp.ts`) with only Avazal tools allowed unless the owner opts in their own agent's tools. Only the owner can start one, by clicking; rules never auto-run on a subscription. External packets get read-only tools locally |

**Cost.** Hosted runs pay tokens only ([pricing](https://platform.claude.com/docs/en/about-claude/pricing)), and waiting for approval costs nothing because the loop has ended. A triage run on Sonnet 5.5 is estimated at a few cents.

**Billing.** Anthropic's terms ([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)) forbid routing requests through users' Pro or Max plans and storing their Claude.ai tokens. OpenAI's Sign in with ChatGPT terms forbid storing plan tokens remotely and letting another user's activity trigger requests. So subscriptions only power the user's own local CLI. Hosted runs use API keys: Avazal's, billed as workspace credits through Autumn, or the customer's own key. Local runs cost Avazal nothing. **Confirm credits billing with Anthropic before launch.** Connections and the quoted terms are in `ambient-backend.md`.

Hosted is the default because it is the only runtime where every tool is Avazal's, so the guardrails below hold by construction. On vendor agents and local agents with their own tools, only Avazal's tools are gated.

## Pipeline

```
Classify   chat: MessageArrivals → AI realtime job (group = conversation)
           mail: existing Classifier, same Jev call
           → ambient_labels row + message.classified event
Match      pure: rules × labels × facts → effects and hand-offs
           at most one hand-off per (rule, message), deduped on that pair
Run        HandOff packet { trust: team | external, labels, prompt, message ref,
           RunGrant scoped to the source conversation and listed tools for the run's lifetime }
           → hosted agent loop, or local claude -p / codex exec, through the existing run model
Act        any tools the agent has; Avazal inApp tools run at once with Undo;
           Avazal outward tools need an approved ask (AskFirst otherwise)
Ask        generic ask card → Approve / Edit / Dismiss / Reply → back to the agent
Report     agent calls report { summary, status, outcomes } (fallback: last message);
           run thread = message, tool, ask and report steps; quiet receipt in the thread
```

Durable waits ("if not answered in 4h") store a due-time row and fire through `packages/jobs` `Defer` (`deferUntil` carries waits past SQS's delay cap, `packages/jobs/src/job-queue.ts`), with a sweep as the backstop, the same way `chat_later` reminders work. Effect's durable `Workflow`, `DurableClock` and `DurableDeferred` are unstable, and the repo is on `effect` 3.22.3. Adopt `@effect/workflow` after the move to Effect 4.

## Restraint rules

Each rule has a test that fails the build or the rollout gate.

| # | Rule | Test |
|---|---|---|
| 1 | Classification never hides, delays or archives anything that notifies today. It's purely additive | Notice e2e: a DM notifies before its label exists, and `notice-rules.ts` output is identical with ambient on and off |
| 2 | People the user has written to, and their own org, are never demoted to quiet by the model alone | `resolve` table test |
| 3 | Urgent budget: median under 1 per person per day, at most 3 urgent per rule per person per 24h, at most 1 urgent notification per 10 minutes (the rest are bundled) | `resolve` and bundling tests, shadow metrics |
| 4 | Urgent precision ≥ 95% on the labelled set, and ≥ 2 weeks of shadow mode, before urgent is shown. Custom labels need ≥ 90% marked correct in preview before auto-apply | Rollout gates below |
| 5 | A model error or timeout never raises a level | Service test against `jev-memory` with failures |
| 6 | Every mark has a reason on one hover that names the rule or signal | Schema: `Classification.reason` is required |
| 7 | Every effect can be undone in one action, and dismissals are recorded against the rule | Receipt round-trip test per effect |
| 8 | "Apply automatically?" appears only after about 19 of 20 accepted. Rules never edit themselves | `suggestAuto` table test |
| 9 | No AI-written text in notifications | `notices.send` takes ids and enums, not free text |
| 10 | One global off switch, plus "Don't apply to me" per rule | e2e |
| 11 | Learning comes only from explicit corrections, and the user is told when a correction changes behaviour | No implicit feedback is written to `ambient_feedback` |

## Guardrails for agents

Following Meta's [Rule of Two](https://ai.meta.com/blog/practical-ai-agent-security/), Simon Willison's [lethal trifecta](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) and [CaMeL](https://arxiv.org/abs/2503.18813): the packet, the key and the server enforce these, not the prompt.

| Guardrail | Enforced by | Test |
|---|---|---|
| No outward Avazal write without an approved ask | `outward` classification in the catalog plus `RunGate` in the RPC layer | Every `outward` operation under a run grant with no matching approved ask returns `AskFirst` |
| Own-tools agents are labelled, and external packets don't reach them by default | `HandOffs.pack`, run view | Table test; UI label when a step is outside `avazal` |
| Run grant limited to the source conversation, the listed tools and the run's lifetime | `RunGate` for both runtimes; local runs also get a run key held only by the desktop proxy | Calls outside the conversation get `OutsideRun`, and calls after the run fail |
| Identity scopes = its own ∩ its owner's | `narrowScopes` (`agent-identities.md`) | Existing tests |
| A packet is `external` if any message is from a customer, guest, app or agent. External packets get read-only tools when run locally | `HandOffs.pack` | Table test |
| Fail closed: missing labels, an expired key or an unknown tool means no action | Services | Service tests |
| Agent-authored messages never trigger hand-offs | Arrivals skip app authors | Loop test |
| At most one run per (rule, message), with daily budgets per identity (20 by default) | Unique row, budget check | Dedupe test |
| Only the owner or the rule's audience can answer, and asks expire | `Asks.decide` | Service test |
| Every tool call is audited | `agent_run_events` and receipts | Audit present for each call |
| MCP tool annotations from other servers are untrusted ([spec](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)) | The catalog's own `read`/`inApp`/`outward` labels, never `readOnlyHint` | Lint test on the catalog |
| No credentials in tool arguments | Hosted keys stay in the worker's model client; the local run key stays in the desktop proxy. Neither is ever an argument | Schema test |

## Surfaces

Paper "avazal premium", page [Ambient · where it lands](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-K-2). Every piece of text earns its place: context comes from structure, icons and position, or sits one hover away.

- **Inline mark** (`10AU-2`, I1): `Bug · attention` under the message, in the 18px row-tag style. Normal priority shows no mark (`10AX-2`, I4). The reason, the rule, corrections and Undo sit on hover (`10AT-2`, I5; `10LP-2`, I6).
- **Ask card** (the approval card on `10AU-2`, made generic): the agent, the favicon of the ask's `link` when there is one, the question, at most one `detail` line, and Dismiss / Edit / Approve, or a reply field. It is one card for every `ask`; there is no per-provider card.
- **Agent receipt**: one line in the thread, not a message, taken from `report.summary`: "@triage filed a task · Undo". Undo appears only for Avazal's own effects.
- **Run thread**: message, tool, ask and report steps, with outcomes as link chips (favicon, title and host). Runs that used the agent's own tools say that Avazal can't approve or undo those actions.
- **Notifications** (`10ZW-2`, V1; applied to `Y2Y-2`, `YHW-2`, `YR4-2`): a top-level view with the Email tab beside Unread, mentions and threads, and the groups Needs you, Mentions & DMs, Channels, Done for you and Apps. Rows are one line; a dot carries the level (destructive for urgent, unread for attention), and the link's favicon marks pending asks. Urgent also goes out through the existing notice pipeline (`notices.md`) with a new `urgent` reason.
- **Settings → Ambient**: the global switch, built-ins, rules and identities. No canvas.

## Effect architecture

Follows `.agents/skills/effect/SKILL.md`: `Context.Tag` services with `Layer` implementations, `Effect.fn("Service.method")` spans, `Clock` for time, Schema first with derived types, and thin handlers. It doesn't introduce `@effect/workflow`, `@effect/cluster` or `@effect/rpc` (none are dependencies today).

### Schema (`packages/schema/src/ambient/`)

```ts
export const Priority = Schema.Literal("urgent", "attention", "normal", "quiet");
export const MessageType = Schema.Literal("bug", "question", "request", "feature_request", "other");
export const MessageRef = Schema.Struct({ source: Schema.Literal("chat", "mail"), id: Schema.String });

export const Classification = Schema.Struct({
  message: MessageRef,
  type: MessageType,
  typeP: Probability,
  incidentP: Schema.optional(Probability),
  asksActionP: Schema.optional(Probability),
  source: Schema.Literal("rule", "jev", "fallback"),
  model: Schema.optional(Schema.String),
  policyVersion: Schema.Int,
});

export const Verdict = Schema.Struct({ priority: Priority, type: MessageType, reason: Reason });

export const Mode = Schema.Literal("suggest", "auto");
export const Rule = Schema.Struct({
  id: RuleId, name: RuleName, owner: RuleOwner, audience: Audience,
  where: Scope, when: Condition,
  then: Schema.Union(
    Schema.TaggedStruct("HandOff", { identityId: AgentIdentityId, prompt: Prompt }),
    Schema.TaggedStruct("Apply", { effect: AmbientEffect }),
  ),
  mode: Mode, enabled: Schema.Boolean,
});

export const AmbientEffect = Schema.Union(
  Schema.TaggedStruct("CreateTask", { listId: Schema.String, title: Schema.String }),
  Schema.TaggedStruct("Notify", { audience: Audience }),
  Schema.TaggedStruct("Remind", { who: MemberId, at: Schema.DateFromSelf }),
);

export const HandOff = Schema.Struct({
  id: HandOffId, ruleId: RuleId, message: MessageRef, identityId: AgentIdentityId,
  trust: Schema.Literal("team", "external"), labels: Classification, prompt: Prompt,
  runId: Schema.optional(AgentRunId),
});

export const EffectReceipt = Schema.Struct({
  id: ReceiptId, effect: AmbientEffect, target: ObjectRef, actor: Actor,
  ruleId: Schema.optional(RuleId), runId: Schema.optional(AgentRunId), undoneAt: Schema.optional(Schema.DateFromSelf),
});
```

`Probability` moves to `packages/schema/src/ai` so mail and chat share it. The public operations `tasks.create`, `notices.send`, `reminders.set`, `report` and `ask` are declared in `packages/schema/src/public/ambient.ts` and reach MCP and the CLI through the catalog. The dashboard `AmbientApi` (rules, verdict reads, feedback, undo) is in `packages/schema/src/ambient/api.ts`.

Errors are `Schema.TaggedError`: `RuleNotFound`, `AskNotFound`, `AskExpired`, `NotApprover`, `EffectNotUndoable`, `BudgetExceeded`, `OutsideRun`. Jev failures never cross the classifier, which maps them to `fallback`.

### Services and where they live

| Piece | Home | Notes |
|---|---|---|
| Questions (`type`, `incident`, `asksAction`), `choice` in the `Question` union | `packages/ai/src/domain/ambient/` | The neutralizer's label words get parametrised (`prompts/neutralize.ts`) |
| `AmbientClassifier.classify(job)` | `packages/ai/src/services/ambient/` | Shares the attempt-then-fallback step pulled out of `Classifier` |
| Pure `facts`, `resolve`, `urgentGate`, `budget`, `match`, `trustOf` | `packages/ambient/src/domain/` | New package. Domain code is pure and table-tested |
| `MessageArrivals` port | `packages/chat/src/ports/` | Implemented in `packages/ambient`, read with `Effect.serviceOption` in ingest, so chat-sync never imports AI |
| `AmbientRules`, `AmbientEffects` (`createTask`, `notify`, `remind`, `undo`), `HandOffs` (`match`, `pack`, `start`), `AmbientVerdicts`. `Asks` lives in `packages/agents` (see `ambient-backend.md`) | `packages/ambient/src/services/` | Each is a `Context.Tag` with a `*Live` layer. `HandOffs.start` calls the existing `Runs.start` |
| Repositories | `packages/ambient/src/repositories/` | Narrow, Drizzle |
| `RunGate` on `outward` operations | `apps/server/src/public/` RPC layer | One check, before `delegate` |
| Handlers | `apps/server/src/routes/ambient/` | Thin |

`AmbientLive = Layer.mergeAll(AmbientRulesLive, AmbientEffectsLive, HandOffsLive, AmbientVerdictsLive)` is provided in the server and the worker. The worker adds `MessageArrivalsLive` and a scoped sweep (`Layer.scopedDiscard`) that expires asks and fires due rows.

## Storage

Columns, indexes and migration order are detailed in `ambient-backend.md`.

| Table | Key columns | Notes |
|---|---|---|
| `ambient_labels` | `(source, message_id)` PK, `organization_id`, `type`, `type_p`, `incident_p`, `asks_action_p`, `source`, `model`, `policy_version`, `created_at` | One table for chat and mail. No text. Replaces `chat_triage` from `chat-priority.md`. `mail_classifications` keeps its tab |
| `ambient_rules`, `ambient_rule_versions`, `ambient_opt_outs` | As `chat_triage_rules` in `chat-priority.md`, plus `then` and `mode` | Body sealed, channel ids indexed |
| `ambient_hand_offs` | `id`, `rule_id`, `source`, `message_id`, `identity_id`, `trust`, `run_id`, `status`, `created_at`; unique `(rule_id, source, message_id)` | One run per pair |
| `agent_run_events` (existing) | `Reported` and `Undone` events; `undo` on `StepFinished`; new `Asked` and `Answered` fields | Receipts, undo state and audit live in the run log; no receipts table |
| `agent_asks` | As `ambient-backend.md` | Pending asks |
| `ambient_feedback` | `source`, `message_id`, `user_id`, `rule_id`, `kind` (`corrected`, `dismissed`, `accepted`, `undone`, `notified`), `value`, `at` | Budgets, "apply automatically?" and the labelled set |
| `ambient_due` | `key` PK, `kind`, `due_at`, `payload`, `fired_at` | Durable waits |

Events in the chat event log: `message.classified` (mail already emits one, `packages/ai/src/repositories/classifications/classification-writes.ts`), `ambient.handoff`, `ambient.receipt` and `ambient.ask`, so the UI updates through the existing hints. Migrations: one per phase, additive only. `ambient_labels` and `ambient_feedback` come first, then rules and hand-offs. `agent_asks` ships with the run contract.

## Evals and shadow mode

- **Labelled set.** 300 chat messages from our own workspace and the seed corpus, plus 200 mail messages, each labelled by two people. Disagreements are resolved and kept as hard cases.
- **Chat ground truth.** As in Gmail's paper, a weak signal is whether someone replied, reacted or opened the thread within 4 hours. It's useful for attention recall, but urgent precision is always measured against human labels.
- **Error analysis.** Pass/fail per message with a written reason, not scores ([Hamel Husain](https://hamel.dev/blog/posts/llm-judge/index.html)). An LLM judge is used to scale only after it agrees with human labels on ≥ 90% of a held-out set.
- **Shadow mode.** Labels and verdicts are written but nothing is shown, behind an Autumn feature, with a dev page listing the day's verdicts and reasons.

| Gate | Before |
|---|---|
| Type accuracy ≥ 85% and `other` ≤ 25% | Showing type chips |
| Attention precision ≥ 80% | Showing attention |
| Urgent precision ≥ 95% (at least 40 positives in the set), ≥ 2 weeks of shadow, median under 1 urgent per person per day in shadow | Showing urgent and notifying |
| Hand-offs run in suggest mode with ≥ 19/20 accepted per rule, and no outward Avazal action without an approved ask in the audit | Offering auto |

## Rollout

| Phase | Ships | Visible |
|---|---|---|
| A0 | Shared AI core refactor: `Probability`, the neutralizer's words, attempt-then-fallback, `choice` questions | No |
| A1 | `packages/ambient`, `ambient_labels`, chat arrivals, the mail questions, shadow mode, labelled set, dev page | Dev page |
| A2 | Type and attention chips with reasons, corrections, the global switch | Yes |
| A3 | Urgent with the rubric, budgets and `urgent` notices, after its gate | Yes |
| A4 | `tasks.create`, `notices.send` and `reminders.set` as services and MCP tools with receipts and Undo; the `outward` label in the catalog; `RunGate` | Yes |
| A5 | Rules with suggest/auto, hosted hand-offs on the agent loop (Avazal credits or a customer key), `report`, `ask` and the run thread | Yes |
| A6 | Linked subscriptions: local `claude -p` and `codex exec` for personal agents, owner-started | Yes |
| A7 | Custom labels with preview; durable "if not answered" waits; scheduled hand-offs | Yes |

## Open questions

- **Billing.** Confirm with Anthropic that hosted runs on our API key, resold as workspace credits, are allowed.
- **Chat ground truth.** Is "acted on within 4h" a good enough weak label for chat, or do we need in-product corrections first?
- **Internal channels.** Should posting into a team-only channel be in-app (no ask)? Launch says outward. Tasks are Slack List rows that teammates can see in Slack. They're treated as in-app because the owner listed them, so the same question applies to them.
- **Default hosted model.** Sonnet 5.5 for hand-offs, or let the identity pick?
- **Effect 4 timing.** When it lands, move durable waits to `@effect/workflow`.
- **Learning scope.** Do corrections apply to the person only, or to the team's rule? The default is the person; a team rule changes only by an edit.
