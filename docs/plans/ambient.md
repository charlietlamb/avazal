# Ambient listening

Status: in progress. A1 (classification in shadow mode, `ambient_labels`, chat arrivals, the mail questions, `/dev/ambient`) is built, and so is the backend of A2 to A5: per-viewer priority with the urgent budget, `brain_links` (explicit refs, tasks, the fuzzy tier in shadow), the four effect tools with receipts and Undo, and the read API the pill uses (see "As built" under Effect architecture). The in-chat pill (ambient-backend PR 8, with the trigger run state from triggers T5c) is built; Done for you and Settings → Ambient are next. This is the one plan for classifying incoming chat and email and connecting it to the work it's about. It supersedes the overlapping parts of `chat-priority.md`, `chat-requests.md` and `chat-outcomes.md`; each replaced section there points here. Designs: Paper "avazal premium", pages [Final · ambient](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-O-9) and [Final · triggers](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-Q-1). What happens when an agent runs (the run packet, `report`, `ask`, connections, runs history) is in [`ambient-backend.md`](ambient-backend.md). Ambient never starts a run; only a person, or a trigger a person wrote and switched on, can. The ship plan for triggers is [`triggers.md`](triggers.md).

## Summary

Ambient is Avazal's **company brain**: a quiet background layer with no name, no persona and no chat messages. Every incoming chat and email message gets two labels, **priority** (urgent, attention, normal, quiet) and **type** (bug, question, request, feature request, other). The model answers a few narrow questions. Sender, mention and ownership come from data, and a pure function turns both into each person's priority. Urgent is rare by construction. The brain then **connects** the message to what it's related to: the task, Linear issue, email or thread it's about, the first report of the same bug, the request it answers, the work a person is waiting on. Its output is mostly links. Where it writes, it writes only Avazal-owned effects (a link, a task, a reminder, a notice) that apply at once and can be undone. Explicit signals come first; the model is used only for fuzzy "is this the same thing?" checks, and a failure means no link.

## Problem and principles

Avazal sees every Slack and Gmail message a person gets, and most of it doesn't need them. Products that do this well keep the model's output to one or two dimensions and derive everything else from data: Gmail Priority Inbox trains on whether a person acted on a message within a time window ([paper](https://static.googleusercontent.com/media/research.google.com/en/us/pubs/archive/36955.pdf)) and saved users about 6% of email time, 13% for heavy users ([Fast Company](https://www.fastcompany.com/1714786/googles-priority-inbox-will-save-13-your-time)). [Outlook Focused Inbox](https://support.microsoft.com/en-us/outlook/mail/focused-inbox-for-outlook) and [Copilot Prioritize](https://support.microsoft.com/en-us/outlook/copilot-outlook/prioritize-my-inbox) follow the same pattern, as do Superhuman's [custom split inbox](https://help.superhuman.com/hc/en-us/articles/46005636204941-Custom-Split-Inbox) (live preview, 14-day backfill, at most 7 splits), [Intercom Fin attributes](https://www.intercom.com/help/en/articles/12397126-fin-attribute-best-practices), [Linear Triage Intelligence](https://linear.app/docs/triage-intelligence) (which also flags likely duplicates) and [Front](https://help.front.com/en/articles/4874880), where rules run before AI. eve's [ambient listening](https://eve.dev/docs/patterns/ambient-listening) and [decide guide](https://eve.dev/docs/guides/decide) screen every event cheaply and do expensive work only on what passes.

Failures come from overreach. Apple pulled its notification summaries for news after they put wrong text under publishers' names ([BBC](https://www.bbc.com/news/articles/cq5ggew08eyo)). Apple Mail categories hid mail people needed, and Microsoft replaced Outlook Clutter, which moved mail away, with Focused Inbox, which only sorts it. Detecting requests in email is hard even with careful models: about 80% precision at about 50% recall ([Cohen et al.](https://aclanthology.org/W04-3240.pdf)). Interruptions cost time and stress even when the work resumes ([Mark et al.](https://ics.uci.edu/~gmark/chi08-mark.pdf)).

Principles, from [Microsoft HAX](https://www.microsoft.com/en-us/haxtoolkit/library/), [Google PAIR](https://pair.withgoogle.com/chapter/feedback-controls/) and [calm technology](https://calmtech.com/):

1. **Additive and quiet.** Labels and links add a hint. They never take away anything people get today, and the brain never speaks in chat.
2. **Narrow model, explained output.** The model answers yes/no questions with evidence criteria. Every visible mark and link names the rule or signal behind it.
3. **Deterministic spine.** Data and explicit signals decide first; the model fills only the fuzzy gaps, with thresholds in code ([Anthropic, building effective agents](https://www.anthropic.com/research/building-effective-agents); [12-factor agents](https://github.com/humanlayer/12-factor-agents)). There are no workflow steps and no autonomous agent.
4. **Nothing leaves Avazal on its own.** The brain reads other systems and writes only to Avazal.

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
| Owner: I own a tracked item or task on this message, or one it links to | `chat-requests.md` tracking, tasks, brain links |
| Shared channel | `chat_conversations.shared` |

### Strict urgent rubric

Urgent needs **all** of the following:

1. `incident` ≥ 0.9. The `noul` question's true criteria accept only evidence of: production or a core service down or unreachable; customers unable to use the product right now; data lost or corrupted; or a security incident (breach, leaked credential, account takeover). Its false criteria name what usually gets over-called: a normal bug report, a single user's error, slowness, a deadline, an angry tone, "ASAP", a feature request, or something already resolved in the thread.
2. Type is `bug` or `other`. Questions and requests are never urgent.
3. A human author, never an app or agent. An alert bot is never urgent; a team that wants an agent on its alerts writes a trigger.
4. The viewer has a relation to the message: direct or owner. Being in a big channel isn't enough.
5. Inside the urgent budget (restraint rule 3) and past the shadow gate (rule 4).

When condition 1 holds but any of 2 to 5 fails, the message is attention, never normal. "A normal bug report is attention, not urgent" falls out of condition 1. A message the brain links as a `duplicate` of a report that already went urgent is attention for that viewer.

### Resolving priority (pure, per person)

```
urgent     all five rubric conditions
attention  rubric condition 1 holds but the rest fail
           | direct and asksAction ≥ 0.75
           | owner
           | type = bug from a customer in a shared channel the viewer is in
quiet      app or automated sender with no relation to the viewer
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

**Model: reuse Jev, not Haiku.** Jev (`jev-1.13.0`, `packages/ai/src/services/jev/jev.ts`) returns a probability per question, so thresholds stay in code and can move as labelled data grows. It already has retries, a timeout and a shared prompt-injection neutralizer. At $0.042 per million input tokens and about 1,200 tokens per message (`chat-priority.md`), a label costs about $0.00005, so 10,000 messages a day cost about $0.50. Fuzzy link checks are the same price per candidate and capped per message (below). A generative model such as `claude-haiku-5-5` returns text, not calibrated probabilities, so it stays for generated text such as suggesting a custom label's wording. Labels and link checks are counted as "classifications" in billing (`packages/schema/src/billing.ts`), the same as mail.

## The brain: connecting related things

Classification says what a message is; the brain says what it belongs to. It is the live link layer that [Brain v1](brain-v1.md) asks for ("store explicit links and dependencies in Postgres"), fed by every labelled message.

### What it connects

| Link kind | From → to | Example |
|---|---|---|
| `about` | Message → the task, Linear issue, email or thread it's about | "Any news on ENG-412?" → ENG-412 |
| `duplicate` | A bug report → the first open report of the same thing | A second "export hangs on big CSVs" in #support → the first one |
| `answers` | A follow-up → the request it answers | "Done, shipped in 1.4" → the ask from Tuesday |
| `waiting_on` | A person → the work they're waiting on | Dana → ENG-412, because Dana asked about it and it's still open |

### How: deterministic first

Each tier runs only if the one before found nothing for that kind. Tiers 1 to 3 make no model call.

1. **Explicit references.** URLs and mentions in the text go through the existing `parseRef` (`packages/schema/src/refs/parse-ref.ts`), which already turns Linear, Gmail, Slack, Google Drive and Avazal links into `ObjectRef`s. Bare issue keys (`ENG-412`) count only when the prefix is one of the workspace's known Linear team keys. Basis: `url` or `issue_key`.
2. **Structure.** A quoted or shared message, mail `In-Reply-To` and `References` that cross threads, and a message whose task or tracked item already exists. Basis: `quote`, `reply` or `task`.
3. **Same sender, same subject.** The same person within 14 days with the same normalised mail subject, or a chat message whose first line matches an open item's title (`title-match.ts`). Basis: `sender_subject`.
4. **Fuzzy check.** Only for `duplicate` and `answers`, and only for messages typed bug, question or request. Candidates come from the existing message search, narrowed to the same conversation or customer org, the same type, open items, and the last 14 days, at most 5. Each candidate is one Jev `noul` "do these describe the same problem?" (or "does this answer that request?") on the two neutralised excerpts. A link needs ≥ 0.9; anything lower, an error or a timeout writes nothing. Basis: `model`, with its probability.

`waiting_on` is derived, not guessed: a person whose message has an `about` link to an open item, and who isn't its owner, is waiting on it until it closes.

No vector store and no graph platform: the repo has neither, links are a small Postgres table, and search plus the narrowing above bounds the candidates. If fuzzy recall proves too low in shadow, semantic search is an open question, not a launch dependency.

### Guardrails

- **Fail quiet.** Every error inside the brain becomes "no link". It never raises a level, never blocks a label, and never delays a notification.
- **Never hides anything.** A `duplicate` link doesn't collapse, mute, archive or mark read either message. Both still notify exactly as today.
- **Visibility.** A link is shown only to viewers who can read both ends, resolved through the existing `ObjectKinds.resolve` (`packages/schema/src/refs/object-kinds.ts`). Otherwise it doesn't exist for them.
- **Undo, and it stays undone.** Unlinking sets `undone_at`; the unique row keeps the same pair from being linked again. Undo is recorded as feedback for evals.
- **No persona, no chat.** Everything the brain writes is attributed to Avazal at most. It posts nothing in any conversation and writes nothing to Linear, Gmail or Slack.
- **Bounded.** At most 5 fuzzy checks and 3 shown links per message. Link labels are the target's own title, never generated text.

## Triggers

A trigger is a rule a person writes: when a classified message matches, send it to one agent with a prompt. Avazal's own classification and links never start runs. Only a trigger that a person wrote and switched on can. Triggers are the only rules: there are no suggest or auto rules that apply Avazal effects on their own. Links need no rule; the brain writes them for everyone under the guardrails above. Design: [Final · triggers](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-Q-1). Ship plan: [`triggers.md`](triggers.md).

> When [High Bug] in [#support] → [Claude Code] "Find the cause…"

- **When:** type and/or priority, a custom label, and *about* (plain words).
- **Where:** a channel, DMs, email, or Slack Connect.
- **From:** a person, a team, or a customer org.
- Conditions are AND; for OR, write a second trigger.
- **Then:** always one connected agent (Claude Code, Codex, Cursor, Devin) with a plain-text prompt. The agent always receives the message, its thread and its links. Prompts contain no tokens or variables.

The editor has five things: name, the When pills, the agent pill, the prompt, and Cancel/Save. The pills are the pickers; "+ condition" is muted text. Past matches from the last 14 days show under the card, each with a hover-only "Not a match".

Fixed behaviour, not settings:

- Runs automatically while the trigger is on. There is no Suggest mode.
- Read only, plus draft PRs and draft thread replies. Anything outward needs a person's approval inside the run.
- At most 20 runs a day per trigger, one run per thread, new messages only, never backfill.
- Team triggers run on the workspace API key, never a personal subscription, and need admin rights.
- A broken key or the daily limit pauses the trigger: its row reads a muted "Paused" in place of the switch, with the reason ("Until midnight" or "Key revoked", plus Reconnect) in the same row, and the owner is told once.

Screens: the list (the Todo table: All / Team / Just you, Search, Filter, New trigger; columns Trigger, When, Agent, Owner, Last run, On; grouped Team / Just you), History (the same table over trigger runs: Message, Trigger, Agent, Result, Status, Time), the run state on the message's one ambient pill, a plain empty table ("No triggers yet"), and the paused row.

### Launch effects

Every effect is a server service exposed as an `inApp` MCP tool, so the brain, a person clicking in the app and an agent run (started by a person or a trigger) all go through one implementation and one audit trail. Each records a receipt with its inverse.

| Tool | Does | Undo | Exists today as |
|---|---|---|---|
| `links.add` | A brain link between two refs | Sets `undone_at` | New (`brain_links`) |
| `tasks.create` | A task in a list the caller can edit, linked to the message | Deletes the task | Tasks are Slack List rows (`packages/schema/src/tasks/tasks.ts`, `taskSourceKey` = `slack-list:<fileId>`), dashboard API only |
| `notices.send` | An in-app notice to a person. The text is built from a template (trigger name, type, message title), never written by AI | Marks it read and records the dismissal | The `agent` notice reason in `packages/schema/src/chat/notices/notice.ts`, which today is only built client-side |
| `reminders.set` | A Later item with `remindAt` for the caller or a person they name | Deletes the item | `chat_later` (`packages/db/src/schema/chat/later.ts`), surfaced by `notice-reminders.ts`, dashboard API `/v1/chat/later` only |

`chat-requests.md` tracking (`Track`) and follow-up timers join the effect list after launch, each as one more tool.

## Pipeline

```
Classify   chat: MessageArrivals → AI realtime job (group = conversation)
           mail: existing Classifier, same Jev call
           → ambient_labels row + message.classified event
Connect    BrainLinks.connect: explicit refs → structure → sender/subject → fuzzy (≤5, ≥0.9)
           → brain_links rows + ambient.linked event; any failure → no link
Match      pure: enabled triggers × labels × facts → TriggerFired jobs (triggers.md)
Run        TriggerDispatch: guardrails, then an ordinary agent run with trigger_id
```

Durable waits ("if not answered in 4h") store a due-time row and fire through `packages/jobs` `Defer` (`deferUntil` carries waits past SQS's delay cap, `packages/jobs/src/job-queue.ts`), with a sweep as the backstop, the same way `chat_later` reminders work. Effect's durable `Workflow`, `DurableClock` and `DurableDeferred` are unstable, and the repo is on `effect` 3.22.3. Adopt `@effect/workflow` after the move to Effect 4.

## Restraint rules

Each rule has a test that fails the build or the rollout gate.

| # | Rule | Test |
|---|---|---|
| 1 | Classification and links never hide, delay or archive anything that notifies today. They're purely additive | Notice e2e: a DM notifies before its label exists, and `notice-rules.ts` output is identical with ambient on and off, and with a `duplicate` link present |
| 2 | People the user has written to, and their own org, are never demoted to quiet by the model alone | `resolve` table test |
| 3 | Urgent budget: median under 1 per person per day, at most 3 urgent per sender per person per 24h, at most 1 urgent notification per 10 minutes (the rest are bundled) | `resolve` and bundling tests, shadow metrics |
| 4 | Urgent precision ≥ 95% on the labelled set, and ≥ 2 weeks of shadow mode, before urgent is shown. Model links need ≥ 95% precision before they're shown. Custom labels need ≥ 90% marked correct in preview before auto-apply | Rollout gates below |
| 5 | A model error or timeout never raises a level and never writes a link | Service tests against `jev-memory` with failures |
| 6 | Every mark and link has a reason on one hover that names the rule or signal | Schema: `Verdict.reason` and `Link.basis` are required |
| 7 | Every effect can be undone in one action, and an undone link isn't re-created | Receipt round-trip test per effect |
| 8 | Triggers never edit themselves, and their limits are fixed in code, not settings | `triggers.md` guardrail tests |
| 9 | No AI-written text anywhere the brain writes, and no chat messages at all | `notices.send` takes ids and enums; no ambient service depends on a send operation |
| 10 | One global off switch, plus an on switch per trigger | e2e |
| 11 | Learning comes only from explicit corrections, and the user is told when a correction changes behaviour | No implicit feedback is written to `ambient_feedback` |
| 12 | Ambient never starts an agent run; only an enabled trigger a person wrote can | Integration test: classifying, linking and matching the labelled set with no enabled trigger creates no `agent_runs` row |

## Surfaces

Paper "avazal premium", page [Final · ambient](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-O-9), board `17ZK-9`. Every piece of text earns its place: context comes from structure, icons and position, or sits one hover away.

- **In the chat** (`18L5-9`; hover state `10AU-2`): under a message Avazal connected or filed, one dry grey pill, a link glyph and the target (`DATA-412`, "Related · Priya"), and nothing else. A message Avazal did nothing with has no pill. Undo is a × that shows inside the pill on hover. When a trigger ran on the message, the same pill shows the run: a spinner and the agent while running, the result link when done, a red alert and the agent when failed ([Final · triggers](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-Q-1), 4 · In chat). There is never a second pill, and no classification or suggestion chip appears in the transcript.
  - **As built (PR 8 + T5c).** `Message.Ambient` (`apps/web/src/components/chat/message/ambient/`) renders under the body in the stream, thread roots, follow-ups and replies. `ambientPill` (`apps/web/src/ambient/ambient-pill.ts`) picks the one pill: **a trigger run wins over a link** (as on the boards, where the same message shows its link in 4 · In chat of Final · ambient and its run in Final · triggers), the latest trigger run whose state is queued, working, needs input, review, done or failed; a cancelled or undone run gives the pill back to the link. Otherwise the first link the read API returns. × undoes through the receipt when Avazal wrote the link (`AddLink`/`CreateTask`, which also reverts the task) and unlinks otherwise. State comes from `POST /v1/ambient/state`, batched per tick (`keyedBatcher`, ≤ 100 refs) and refreshed every 30s until the chat events exist; runs come from the runs list and the live run stream (`useLiveTranscript`). The pill reuses `ChipPill` (the `Badge` chip `sm`); `/dev/chat?ambient=link|running|done|failed` previews each state. Not built: team members do not see a teammate's team-trigger run on the pill yet, because `RunStore.list`/`find` still return only the viewer's own runs.
- **Notifications** (`17ZS-9`; panes `Y2Y-2` bug open, `YHW-2` related open, `YR4-2` email open): a top-level view with the Email tab beside Unread, mentions and threads, and the groups Needs you, Mentions & DMs, Channels, Done for you and Apps. Rows are one line; the priority dot carries the level (destructive for urgent, unread for attention). **Done for you** lists what Avazal linked or filed ("Linked to DATA-412", "Task created in Support bugs"), each with Undo. Urgent also goes out through the existing notice pipeline (`notices.md`) with a new `urgent` reason.
- **Settings → Ambient**: the global switch and built-ins. No canvas.
- **Settings → Triggers**: the list, editor, history, empty and paused states in [`triggers.md`](triggers.md).

## Effect architecture

Follows `.agents/skills/effect/SKILL.md`: `Context.Tag` services with `Layer` implementations, `Effect.fn("Service.method")` spans (ids only), `Clock` for time, Schema first with derived types, and thin handlers. It doesn't introduce `@effect/workflow`, `@effect/cluster` or `@effect/rpc` (none are dependencies today).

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

export const LinkKind = Schema.Literal("about", "duplicate", "answers", "waiting_on");
export const LinkBasis = Schema.Literal("url", "issue_key", "quote", "reply", "task", "sender_subject", "model");
export const Link = Schema.Struct({
  id: LinkId, from: ObjectRef, to: ObjectRef, kind: LinkKind, basis: LinkBasis,
  confidence: Schema.optional(Probability), undoneAt: Schema.optional(Schema.DateFromSelf),
});

export const AmbientEffect = Schema.Union(
  Schema.TaggedStruct("CreateTask", { listId: Schema.String, title: Schema.String }),
  Schema.TaggedStruct("Notify", { who: MemberId, template: NoticeTemplate }),
  Schema.TaggedStruct("Remind", { who: MemberId, at: Schema.DateFromSelf }),
);

export const EffectReceipt = Schema.Struct({
  id: ReceiptId, effect: AmbientEffect, target: ObjectRef, runId: Schema.optional(AgentRunId),
  undoneAt: Schema.optional(Schema.DateFromSelf),
});
```

`Trigger` and its condition model are in [`triggers.md`](triggers.md). `ObjectRef` and `RefKey` are the existing ones in `packages/schema/src/refs/`. `Probability` moves to `packages/schema/src/ai` so mail and chat share it. `links.add`, `tasks.create`, `notices.send` and `reminders.set` are declared in `packages/schema/src/public/ambient.ts` and reach MCP and the CLI through the catalog. The dashboard `AmbientApi` (verdicts, related links, feedback, undo, unlink) is in `packages/schema/src/ambient/api.ts`.

Errors are `Schema.TaggedError`: `LinkNotFound`, `EffectNotUndoable`, `BudgetExceeded`. Jev failures never leave the classifier or `BrainLinks`: the classifier maps them to `fallback`, and `BrainLinks` maps them to no link.

### Services and where they live

| Piece | Home | Notes |
|---|---|---|
| Questions (`type`, `incident`, `asksAction`, `sameThing`, `answersRequest`), `choice` in the `Question` union | `packages/ai/src/domain/ambient/` | The neutralizer's label words get parametrised (`prompts/neutralize.ts`) |
| `AmbientClassifier.classify(job)` | `packages/ai/src/services/ambient/` | Shares the attempt-then-fallback step pulled out of `Classifier` |
| `SameThing.check(a, b, question)` → `Option<Probability>` | `packages/ai/src/services/ambient/` | One `noul` call; `none` on any failure. `jev-memory` in tests |
| Pure `facts`, `resolve`, `urgentGate`, `budget`, and `explicitLinks`, `structuralLinks`, `candidates`, `decideLink`, `waitingOn` | `packages/ambient/src/domain/` | New package. Domain code is pure and table-tested |
| `MessageArrivals` port (built) | `packages/chat/src/ports/message-arrivals.ts` | `arrived(arrivals: readonly MessageArrival[])`, `MessageArrival = { organizationId, conversationId, messageId }`. Implemented in `packages/ai/src/services/ambient/message-arrivals.ts` (it enqueues `AmbientClassify` on the AI realtime lane, group = conversation), read with `Effect.serviceOption` in ingest right after `chatStore.apply(..., { live: true })`, so chat-sync never imports AI. Backfill and history never call it |
| `AmbientLabels` (built: `candidates`, `record`, `exists`, `shadow`) | `packages/ambient/src/services/labels.ts` | `record` writes the label, runs `matchLabel` over the candidates, stores `trigger_matches` and calls `TriggerMatches.onMatch` for chat matches |
| `BrainLinks` (built: `add`, `connect`, `related`, `unlink`), `Triggers` and `TriggerDispatch` ([`triggers.md`](triggers.md)), `AmbientEffects` (built: `createTask`, `remind`, `notify`, `link`, `revert`, `undo`), `AmbientState` (built: verdicts, links and receipts per message) | `packages/ambient/src/services/` | Each is a `Context.Tag` with a `*Live` layer. `connect` returns `Effect<readonly Link[], never>` |
| Repositories (built: `LinkStore`, `ReceiptStore`, `VerdictFacts`; `TriggerStore`) | `packages/ambient/src/repositories/` | Narrow, Drizzle |
| Ports `IssueTeams` (the workspace's Linear team keys, cached) and `SameThing` | `packages/ambient/src/ports/` | Implemented in `apps/server/src/ambient/issue-teams.ts` and `packages/ai/src/services/ambient/same-thing.ts`; read with `Effect.serviceOption`, so without them the brain only skips that tier |
| Handlers | `apps/server/src/routes/ambient/ambient.ts`, `apps/server/src/public/handlers/ambient.ts` | Thin. The four tools share one table (`apps/server/src/ambient/ambient-tools.ts`) between the public API and `RunTools` |

### As built (A2 brain and effects, ambient-backend PR 7)

- **Connect.** `AmbientClassifier` calls `BrainLinks.connect` after a live label is recorded (backfill is never classified, so never linked). A `fallback` label links nothing. Tier 1 is built: URLs through `parseRef` (`url`, which also covers Slack permalinks to a shared message) and bare issue keys whose prefix is one of the workspace's Linear team keys (`issue_key`). `tasks.create` writes a `task` link. Tier 4 is built for chat: up to 5 recent non-fallback labels of the matching type in the same conversation within 14 days, each one `SameThing` call (`duplicate` for bugs, `answers` for questions and requests, `jev` labels only), linking at ≥ 0.9 and billed as a classification. Mail `In-Reply-To`, shared-message attachments and same-sender-same-subject (tier 2 `quote`/`reply`, tier 3) and `waiting_on` are not built yet.
- **Store.** One `brain_links` row per `(organization, from, to, kind)`; inserts are `on conflict do nothing`, so a link someone unlinked is never re-created and `links.add` on it is refused. Unlink writes `ambient_feedback` `unlinked`.
- **Priority.** `resolve` and `judge` in `packages/ambient/src/domain/priority/resolve.ts` implement the table above per viewer, from `VerdictFacts` (author kind, direct, shared) plus owner (a live task receipt) and duplicate (a shown `duplicate` link). The per-sender urgent budget (3 per 24h) is applied in time order across the request and the sender's earlier incidents, so the fourth becomes attention with reason `over_budget`. The "1 urgent notification per 10 minutes" bundling waits for urgent notices (A3).
- **Effects.** Each tool applies once per step key, `<runId>:avazal:<callId>` from `RunGate`, or `<userId>:<Idempotency-Key>` on the public API, and writes an `ambient_receipts` row with its inverse: `tasks.create` deletes the Slack List row (new `deleteTask` surface) and its `task` link; `reminders.set` restores the earlier `remindAt` or removes the Later item; `notices.send` withdraws the notice; `links.add` unlinks. The actor or the person on the receiving end may undo. `notices.send` takes `{ conversationId, messageId, who, template: needs_you | fyi | done, triggerId? }`; the title comes from the template and the body is "From Avazal", delivered through the existing notice stream as reason `agent` (a `SentNotices` port in `packages/chat`). At most `AMBIENT_NOTICES_PER_PERSON` (default 10) per recipient per 24 hours, then `BudgetExceeded`.
- **Gates in code.** `AmbientState` serves two views: `shadow` (the dev page: every verdict and link as computed) and `live` (what people see): urgent stays attention until `AMBIENT_URGENT_LIVE`, and `model` links are hidden until `AMBIENT_MODEL_LINKS_LIVE`.
- **Read API for the pill (PR 8).** `POST /v1/ambient/state { messages: MessageRef[] ≤ 100 }` → `MessageAmbient[]`, one per ref in order: `{ message, verdict: { priority, type, reason } | null, links: RelatedLink[] ≤ 3, effects: EffectReceipt[] }`. `RelatedLink = { id, kind, basis, confidence?, target: ObjectSummary }`, only when the viewer can read both ends; `effects` are the receipts the viewer made or received, with `undoneAt` when undone. Undo with `POST /v1/ambient/links/:linkId/unlink` and `POST /v1/ambient/receipts/:receiptId/undo`.
- **Not built yet.** `ambient_due` and the worker sweep (A7), `ambient.linked` and `ambient.receipt` chat events (the pill will poll `state` until they exist), mail linking, Settings → Ambient and the global switch.

## Storage

Migration order is in `ambient-backend.md`.

| Table | Key columns | Notes |
|---|---|---|
| `ambient_labels` (built, 0102) | `(message_source, conversation_id, message_id)` PK, `organization_id`, `thread_id`, `type`, `type_p`, `incident_p`, `asks_action_p`, `source`, `model`, `policy_version`, `created_at` | One table for chat and mail. No text. Replaces `chat_triage` from `chat-priority.md`. `mail_classifications` keeps its tab |
| `trigger_matches` (built, 0102) | `(trigger_id, message_source, conversation_id, message_id)` PK, `organization_id`, `thread_id`, `created_at` | One row per match, written before `onMatch`; past matches (T5) read it |
| `brain_links` (built, 0103) | `id`, `organization_id`, `from_key`, `to_key` (`RefKey`), `from_ref`, `to_ref` (jsonb `ObjectRef`), `kind`, `basis`, `confidence`, `policy_version`, `created_at`, `undone_at`, `undone_by`; unique `(organization_id, from_key, to_key, kind)`, indexed on `to_key` | No text. The one link table, readable by Brain v1 later |
| `triggers` | As [`triggers.md`](triggers.md) → Storage | The one rule table |
| `ambient_receipts` (built, 0103) | `id`, `organization_id`, `run_id`, `step_key`, `actor_id`, `recipient_id`, `effect` (jsonb `AmbientEffect`), `subject_key`, `target_ref`, `created_at`, `undone_at`, `undone_by`; unique `(organization_id, step_key)` | Undo, idempotency and Done for you. `subject_key` is the message the effect is about |
| `ambient_feedback` | `source`, `message_id`, `user_id`, `trigger_id`, `link_id`, `kind` (`corrected`, `undone`, `unlinked`, `notified`, `not_a_match`), `value`, `at` | Budgets, trigger precision and the labelled sets |
| `ambient_due` (not built, A7) | `key` PK, `kind`, `due_at`, `payload`, `fired_at` | Durable waits |

Events in the chat event log: `message.classified` (mail already emits one, `packages/ai/src/repositories/classifications/classification-writes.ts`), `ambient.linked` and `ambient.receipt`, so the UI updates through the existing hints. Migrations are additive only.

## Evals and shadow mode

- **Labelled set.** 300 chat messages from our own workspace and the seed corpus, plus 200 mail messages, each labelled by two people. Disagreements are resolved and kept as hard cases.
- **Link set.** 200 message pairs labelled `about`, `duplicate`, `answers` or unrelated, with hard negatives: the same customer about different bugs, and the same words about different features. Deterministic tiers are fixture-tested per basis; the fuzzy tier is measured on this set.
- **Chat ground truth.** As in Gmail's paper, a weak signal is whether someone replied, reacted or opened the thread within 4 hours. It's useful for attention recall, but urgent precision is always measured against human labels. Unlinks are the weak signal for links.
- **Error analysis.** Pass/fail per message with a written reason, not scores ([Hamel Husain](https://hamel.dev/blog/posts/llm-judge/index.html)). An LLM judge is used to scale only after it agrees with human labels on ≥ 90% of a held-out set.
- **Shadow mode.** Labels, verdicts and links are written but nothing is shown, behind an Autumn feature, with a dev page listing the day's verdicts, links and reasons.

| Gate | Before |
|---|---|
| Type accuracy ≥ 85% and `other` ≤ 25% | Showing type labels |
| Attention precision ≥ 80% | Showing attention |
| Urgent precision ≥ 95% (at least 40 positives in the set), ≥ 2 weeks of shadow, median under 1 urgent per person per day in shadow | Showing urgent and notifying |
| Deterministic links ≥ 98% precision in shadow | Showing Related |
| Model links ≥ 95% precision on the link set and in shadow, unlink rate under 5% | Showing model links |
| Trigger *about* conditions ≥ 90% precision on the labelled set | Offering *about* in the trigger editor |

## Rollout

| Phase | Ships | Visible |
|---|---|---|
| A0 | Shared AI core refactor: `Probability`, the neutralizer's words, attempt-then-fallback, `choice` questions | No |
| A1 | `packages/ambient`, `ambient_labels`, chat arrivals, the mail questions, shadow mode, labelled set, dev page | Dev page |
| A2 | Type and priority in Notifications (priority dot, reason on hover), corrections, the global switch. Nothing is added to the transcript | Yes |
| A3 | Urgent with the rubric, budgets and `urgent` notices, after its gate | Yes |
| A4 | `brain_links` with the deterministic tiers, Related on hover and in detail, Unlink | Yes |
| A5 | `tasks.create`, `notices.send`, `reminders.set` and `links.add` as services and MCP tools with receipts; Done for you with Undo | Yes |
| A5T | Triggers, PRs T1 to T5 in [`triggers.md`](triggers.md) | Yes |
| A6 | The fuzzy tier (`duplicate`, `answers`) and `waiting_on`, after their gate | Yes |
| A7 | Custom labels with preview; durable "if not answered" waits | Yes |

## Open questions

| Question | Default |
|---|---|
| Is "acted on within 4h" a good enough weak label for chat, or do we need in-product corrections first? | Use it for attention recall only; corrections from A2 |
| Agent-free rules (file a task, set a reminder) | Not at launch; a trigger's agent can call `tasks.create`. See [`triggers.md`](triggers.md) |
| Tasks are Slack List rows teammates can see in Slack. Are they really in-app? | Yes, because the caller chose the list |
| Do corrections and unlinks apply to the person only, or to the team? | An unlink removes the link for everyone who can see it; label corrections are per person |
| Should fuzzy recall need semantic search? | No vector store at launch. Revisit only if the link set shows recall under 50% at 95% precision |
| Backfill links over history? | No. New messages only, like labels |
| Effect 4 timing | When it lands, move durable waits to `@effect/workflow` |
