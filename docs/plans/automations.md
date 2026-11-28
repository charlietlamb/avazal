# Automations: triggers that also run on a schedule, written in plain words

Draft 1, 2026-11-28. Checked against `main` at `b6a90775c`. This extends [`triggers.md`](triggers.md) (built) and changes S4 and S7 of [`slack-app-implementation.md`](slack-app-implementation.md). The hosted agent loop it uses is `ambient-backend.md` PR 4.

## The idea

Avazal never pushes anything a member didn't ask for. When they do ask, it does exactly that, every time, and shows them the rule it is following.

- "Every weekday at 9, DM me what I missed" becomes a schedule that runs an agent and DMs the result. There is no built-in daily digest.
- "Whenever someone reports a bug, have Capy fix it in the thread and DM me the PR" becomes a message trigger. It sends the bug to Capy, the run card shows in the thread, and the PR link arrives in a DM.
- "Turn off the 👀 reaction" or "make my 9am one 8am" changes a setting or a rule through the same tools.

Whatever path it was created through (the web editor, a sentence typed into Avazal, a DM to the Avazal bot, or any agent over MCP), it becomes the same row in Settings → Triggers. It can be edited there like any other.

## Is a Hermes or OpenClaw style setup a good idea here?

Partly. Both products land on the same core, and it's worth copying:

- **One job object:** a schedule or an event, a prompt, the agent that runs it, and where the result goes ([Hermes cron](https://hermes-agent.nousresearch.com/docs/user-guide/features/cron), [OpenClaw automations](https://docs.openclaw.ai/cron-vs-heartbeat)). OpenClaw even folded its old "heartbeat" monitors into ordinary jobs.
- **One management tool** that the agent itself can call, so people create jobs "by asking in plain language". Hermes has a single `cronjob_manage` tool with `create`, `list`, `update`, `pause`, `resume`, `run` and `remove` actions.
- **A time zone per job,** and staying quiet when there's nothing to say (OpenClaw's `NO_REPLY`).

What we don't copy:

- **Self-written skills and self-curated memory.** These are hard to trust in a team tool, and the brain plan already owns memory.
- **Shell or script jobs.** Avazal isn't a machine you run code on.
- **Jobs an agent creates that start running by themselves.** The rule from Triggers stays: only a rule a person switched on starts runs.

Avazal already has most of the rest. Slack ingest is the gateway, Jev classification is the event source, the public API catalog is the tool surface, and harnesses plus the planned hosted loop are the agents. What's missing is small: a clock, delivery, a sentence-to-rule parser, and settings as tools.

## Four primitives, one record

A trigger stays the only rule a person writes. It gains a second kind of When and an explicit Deliver. There's no new table, page or concept.

```ts
export const Weekday = Schema.Literal("mon", "tue", "wed", "thu", "fri", "sat", "sun")

export const TriggerWhen = Schema.Union(
  Schema.TaggedStruct("Message", { conditions: TriggerConditions }),
  Schema.TaggedStruct("Schedule", {
    days: Schema.NonEmptyArray(Weekday),
    at: Schema.String.pipe(Schema.pattern(/^([01]\d|2[0-3]):[0-5]\d$/)),
  })
)

export const AgentChoice = Schema.Union(
  Schema.TaggedStruct("Avazal", {}),
  Schema.TaggedStruct("Connected", AgentPick.fields)
)

export const Deliver = Schema.Union(
  Schema.TaggedStruct("Dm", {}),
  Schema.TaggedStruct("Thread", {}),
  Schema.TaggedStruct("InApp", {})
)
```

| Primitive | What it is | Reuses |
|---|---|---|
| **When** | `Message` (today's conditions, matched on each Jev label) or `Schedule` (days plus a time, in the owner's Slack time zone) | `TriggerConditions`, `matchLabel`, `chat_members.time_zone` |
| **Agent** | `Avazal`, the hosted loop on Avazal tools only, or `Connected`, a key the member added (Capy, Claude, Cursor, Devin) | `AgentPick`, `RunControl.startForTrigger`, `ambient-backend.md` PR 4 `AgentLoop` |
| **Prompt** | Plain text, as today | `TriggerFields.prompt` |
| **Deliver** | Where the run's `runs_report` goes: a bot DM to the owner, the source thread, or in-app only | `runs_report` (`packages/schema/src/public/runs.ts`), `SlackSurfaces.postDm` (Slack plan S1), `RunReplies.refresh`, notices |

**Why days plus a time, not cron.** "Weekdays at 9" and "Mondays at 8" cover nearly every real request. The rule reads as two pills, `[Weekdays] at [9:00]`, and the next-run function is about 20 lines of pure code tested with `TestClock`. There's no cron library in the repo, and nobody should have to read `0 9 * * 1-5`. An hourly or interval kind can be added to the union later if someone needs it.

**Defaults that make the sentence short.** A `Message` trigger delivers to `Thread`, where the run card already shows. A `Schedule` delivers to `Dm`. "And DM me the PR" adds `Dm` alongside, so `deliver` is a non-empty set of these tags, not a single tag.

**The record.** `TriggerFields.when` becomes `TriggerWhen`, and existing rows migrate to `Message`. Add `agent: AgentChoice` and `deliver: NonEmptyArray(Deliver)`. In storage (`packages/db/src/schema/agents/coding-agents.ts`), `when` is already sealed, so the schedule lives inside it. Add `next_run_at` (plaintext, indexed `(next_run_at) where enabled`), because the tick has to query it, and `deliver` (sealed).

## One tool surface

Every action is a public operation in `PublicApi`. The catalog (`packages/schema/src/public/catalog.ts`) already turns each one into an MCP tool, a CLI command and a `RunGate` grant entry, so adding these gives every surface the same abilities:

| Operation | Risk | Notes |
|---|---|---|
| `triggers_list`, `triggers_get` | read | |
| `triggers_describe` | read | A sentence goes in; a `TriggerDraft` comes out, or a question if something is missing. It saves nothing. |
| `triggers_create`, `triggers_update` | inApp | A trigger created by an agent is saved off. The owner gets one card ("Capy fixes new bugs and DMs you the PR · Turn on") and switches it on. A trigger saved from the editor is on, as today. |
| `triggers_pause`, `triggers_remove`, `triggers_run_now` | inApp | `run_now` is the "Try it" button. It runs once and delivers only to the owner. |
| `settings_get`, `settings_update` | inApp | `ChatPreferences` and `NoticeSettings` through `ChatPreferencesStore`. Patches are `Schema.partial`, so "turn off the 👀 signal" is a one-field patch. |
| `owed_list` | read | The S3 Owed page as a tool, so "what did I miss" has real data |

Handlers stay thin and call the existing `Triggers` service (`packages/ambient/src/services/triggers.ts`) and `ChatPreferencesStore`. The web app keeps its current endpoints, which call the same service methods.

## Plain words to a rule

`TriggerDescriber.describe(member, text, current?)` in `packages/ambient/src/services/trigger-describer.ts` makes one structured-output call with `DraftModel.generate` (`packages/ai/src/services/drafts/draft-model.ts`, `AI_DRAFT_MODEL`). It never runs an agent loop.

1. **The model fills words, not ids:** `{ name, when: { kind, type?, priority?, where?, from?, about?, days?, at? }, agent?: string, prompt, deliver: [...] }`. This is a schema in `packages/schema/src/ambient/triggers/describe.ts`.
2. **The server resolves the words deterministically,** through lookups that already exist:
   - "Capy" is resolved against `HarnessKeys.list(member)` by harness name;
   - "#support" is resolved against the member's conversations;
   - "Sam" is resolved against chat members;
   - "customers" becomes `from: external` through `authorKindOf`;
   - "bug" becomes `type is bug`.
3. **Anything that isn't a field becomes `about`.** For example, "billing problems" becomes `about "billing problems"`, which is the existing Jev topic question in the same classify call. No new classifier.
4. **The result is decoded with `TriggerDraft`,** so scope rules such as "a team trigger can't watch DMs" apply unchanged. If the agent is ambiguous or missing, or the time has no day, it returns a `Clarify` question with choices instead of guessing.
5. **Edits pass the current draft:** "make it 8am" returns a draft that differs only in `at`, and the editor shows exactly what changed.

**Where people type it:**
- the top of Settings → Triggers ("Describe a trigger…"), which opens the normal editor prefilled;
- a DM to the Avazal bot, which replies with the rule as one sentence plus Save, Edit and Cancel buttons (Slack plan S2 actions);
- any agent over MCP.

**Evals** live in `packages/ai/evals/trigger-describe`: 40 sentences with expected drafts, scored on exact field match. This includes the two examples at the top and 10 that should come back as questions.

## Running

- **Message triggers:** unchanged. A label is matched in `AmbientLabels.record` and dispatched by `TriggerDispatch`.
- **Schedules:**
  - A `TriggerTick` job runs every minute, through `ensure_schedule "rate(1 minute)"` in `infra/server.sh` and `every(...)` in `local-schedules.ts`. It claims due rows with `update triggers set next_run_at = <next> where id in (select … where enabled and next_run_at <= now for update skip locked) returning id`, then enqueues `RunTrigger { triggerId, slot }`.
  - `nextRun(schedule, timeZone, after)` is pure and lives in `packages/ambient/src/domain/triggers/next-run.ts`. Missed slots are skipped, not caught up, so a restart never fires a burst. Daylight-saving gaps move to the next valid minute.
  - The run id is `triggerRunId(org, triggerId, slot)`, so a repeated tick or job is a no-op.
- **Dispatch is shared.** `TriggerDispatch.fire` takes a `Fired` union (`Matched { message }` or `Due { slot }`). The owner, admin, key and daily-limit checks and the pause path are the same code for both. Only the packet differs: a message trigger quotes the thread (`triggerDraft`), and a schedule sends the prompt plus the current date and time zone.
- **Run source:** add `Schedule { triggerId, slot }` to `RunSource`. `RunView.triggerId` already links History.
- **The Avazal agent** is the hosted `AgentLoop`, granted `[...operationsAt("read"), "owed_list", "runs_report"]`. It can't send anything, because Avazal does the delivery. It's billed to Avazal credits through `Billing.track`.

## Delivering

A `RunDelivery` service in `packages/ambient/src/services/run-delivery.ts` runs when a trigger's run reaches a terminal state. It hooks the same `RunReplies.refresh` call the run watcher already makes, so there's no new port.

- **The report decides:** `done` with an empty summary, or the agent saying there's nothing to report (`runs_report { status: "done", summary: "" }`), delivers nothing. That's the `NO_REPLY` rule.
- `Dm`: `SlackSurfaces.postDm` to the owner, with the summary and its links (PRs, issues, drafts). If the bot isn't installed, it falls back to `InApp`.
- `Thread`: the run card in the thread (exists today). A draft reply is offered to the owner, never posted.
- `InApp`: a notice with `NoticeReason` `agent`.
- **Idempotent:** one delivery per run, keyed by run id in `assistant_nudges` (`kind: "delivery"`).

## Guardrails (fixed, each with a test)

1. Only a person can switch a trigger on. A trigger an agent creates is saved off, and the owner's card is the only way on.
2. Runs are read-only plus draft PRs and draft replies, as today. Delivery is done by Avazal, only to the owner (DM, in-app) or as the existing run card.
3. A schedule runs at most once per slot, with at most 7 slots a week per trigger in v1 (one time on chosen days). The 20-runs-a-day cap still applies.
4. A team trigger needs an admin and a workspace key. Team schedules can't use `Dm` to anyone but the owner.
5. A broken key or the daily limit pauses the trigger, with one notice, as today.
6. Nothing is delivered when the run has nothing to say.

## Jev classification, and what this plan relies on

Jev (`packages/ai/src/services/jev/jev.ts`, `api.typesafe.ai`, about $0.04 per million input tokens) is the one classifier. `AmbientClassifier` (`packages/ai/src/services/ambient/ambient-classifier.ts`) asks it one batch of questions per live chat message (`packages/ai/src/domain/ambient/questions.ts`):

- **`message_type`:** bug, question, request, feature request or other;
- **`is_incident`:** a strict rubric for urgent;
- **`asks_action`:** is an answer, decision or action still owed;
- **`about_n`:** "is it about X", only for topics that some enabled trigger in the org uses.

Rules then turn that into a priority verdict (`urgent`, `attention`, `normal`, `quiet`, with a reason, `packages/ambient/src/domain/priority/resolve.ts`). Brain links ask two pair questions, `duplicate` and `answers`, against earlier messages.

**What reads it:**
- Owed (`asks_action ≥ 0.75`);
- message triggers (type, priority, about, where, from);
- urgent notices;
- brain links;
- the describer, which compiles plain words into these same fields.

**Gaps to close, in this order:**

| Gap | Today | Change | Where |
|---|---|---|---|
| Answered asks stay owed | Owed checks only whether the viewer replied | A later message that has an `answers` brain link to the ask clears it for everyone. The link already exists. | Slack plan S3 `OwedStore` |
| Edits are never labelled | `isLive` skips edited messages | Relabel when an edit changes the text by more than a few characters, inside the 15-minute window. `labels.exists` becomes "same text hash". | `AmbientClassifier` |
| Short asks are missed | `asksModel` skips short text, so "eta?" gets a rule label with no `asksActionP` | Send short messages in DMs and threads to Jev anyway. The cost is tiny. | `domain/ambient/label.ts` |
| No feedback loop | `ambientFeedback` collects corrections, `not_a_match` and, after S3, `not_ask` and `not_mine` | A weekly job writes those into eval fixtures. `bun run eval:ambient` reports precision for each question, and a policy change bumps `AMBIENT_POLICY_VERSION` with the scores in the PR. | `packages/ai/evals/ambient` |
| Privacy | `trust.md` flags that every synced email goes to Typesafe with no off switch and no named terms | Name Jev in the privacy policy, and have the `assistant` workspace switch turn chat classification off too | Owner and legal; code is one check in `MessageArrivals` |

Precision targets before anything leaves the owner's own workspace: `asks_action` at least 0.8 on a 200-message dev sample (Slack plan, quality bar), and `message_type = bug` at least 0.85, because the Capy example depends on it.

## Build steps

| Step | Scope | Depends on | Size |
|---|---|---|---|
| **A1** | `TriggerWhen` union and migration, `Schedule`, `nextRun`, `next_run_at`, `TriggerTick`, the `Fired` union in dispatch, the `Schedule` run source. Editor: a When pill that switches between "a message" and "a time", plus day and time pills (Paper board first). | — | M |
| **A2** | `Deliver` and `RunDelivery`. The editor's Deliver pill. | Slack S1 (bot DM), with in-app fallback until then | S |
| **A3** | Public operations: `triggers_*`, `settings_*`, `owed_list`. Agent-created triggers saved off, plus the turn-on card. | Slack S3 for `owed_list` | S |
| **A4** | `TriggerDescriber`, `triggers_describe`, the "Describe a trigger…" input, the bot DM entry, evals | A1, A3; Slack S2 for the DM buttons | M |
| **A5** | `AgentChoice.Avazal` on the hosted loop | `ambient-backend.md` PR 4 | S here; PR 4 is the bulk |
| **J1** | The Jev gaps above: answered asks, edits, short asks, the eval loop | Slack S3 for answered asks | S–M |

**How hard it is.** About five pull requests on top of what exists, plus the hosted loop. A1 is the only one with new moving parts (the tick and time zones). The rest wires existing pieces together. The Capy example works after A1 and A2 with no AI beyond Jev. "DM me what I missed at 9" works after A3 on a connected Claude key, and after A5 without one.

## Changes to the Slack plan

- **S7 is cut down.** There's no default digest, Monday recap, desktop invite or back-off note. Those were Avazal pushing things nobody asked for. A member who wants a digest asks for one, and it's a schedule. The `owed` and `recap` notice kinds and `digest_paused_at` go.
- **Kept, off by default:** `owedUrgent` and `loopDraft` stay as notice kinds, but their `slackDm` column defaults off. The only DMs on by default are replies to something the member did: the draft they asked a loop to write, and the welcome after they installed the bot.
- **S4 settings** gain nothing new for schedules. Triggers is already a Settings page.

## Open questions

1. **The Avazal agent's cost.** Should "DM me what I missed" run on Avazal credits by default, or only on a key the member connected? Default: Avazal credits, capped by the `assistant` feature's Autumn balance.
2. **Posting in the thread.** "Fix it in a thread" could mean the agent posts its own replies in the thread as its persona (`agentMemberId` exists), not just the run card. Default: run card plus a draft reply the owner sends. Posting on its own would break guardrail 2 for customer-facing channels.
3. **The name.** Keep "Triggers" (a schedule is a kind of When) or rename the page "Automations". Default: keep it, to avoid a rename across `trg_` ids, tables and docs.
