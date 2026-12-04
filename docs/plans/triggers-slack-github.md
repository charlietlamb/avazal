# Triggers: Slack + GitHub events

Final, 2026-12-03. Checked against `main` at `ca6b0dd`. Extends [`triggers-v2.md`](triggers-v2.md) (message rules, schedules, routes, Jev) and replaces its "out of scope: GitHub events" line. Design source: Paper file **Avazal · Slack assistant + Triggers v2**, page **Triggers · final · Slack + GitHub** (`p-B-2`, boards A–G). The page stays **Triggers**.

For the implemented prompt, GitHub event context, follow-ups, and delivery rules, see [what a trigger run's agent is told](../agents/trigger-run-context.md). The plan below records the design and rollout from the stated baseline.

## Outcome

A member writes one trigger with three inputs, and nothing else is required:

> **When** [Slack ▸ events · channels · people] and/or [GitHub ▸ events · repositories · branches] and/or [Schedule], optionally **only if it fits the prompt** → **model** → **prompt**

1. One trigger chip opens one menu: Slack, GitHub, Schedule, a divider, then "Only if it fits the prompt" (board A, root menu on B–G). Any of the three sources can be on at once.
2. Each source has its own submenus. Every list is multi-select. Its first row ("Any message", "All channels", "Anyone", "Any pull request activity", "All repositories", "Any issue activity") clears the specific picks, and picking a specific row clears it (boards B–G).
3. An event that comes in is filtered on structured fields first (source, event, channel, person, repository, branch). It reaches Jev only when the trigger asks to check the prompt. Then it is dispatched as one run on Avazal's own harness with the chosen model.

Owner decisions this plan holds to (2026-12-03): the composer has only trigger, model and prompt; plain text works with no required channel, time or rule; event UI uses neutral tokens (`chip`, `hairline`, `ink-*`, monochrome icons, `menu-selected`, `ink` checks) and `brand` only on Create; the source and event are never guessed from prompt words.

## Starting point at `ca6b0dd`

| Area | State on `main` | File |
|---|---|---|
| Trigger model | `TriggerWhen = Message \| Schedule`, one source per trigger; `WhenKind` drives `WHEN_ROUTES`, `WHEN_SOURCES` and the `triggers_kind_check` constraint | `packages/schema/src/ambient/triggers/{trigger,sources}.ts`, `packages/db/src/schema/agents/coding-agents.ts:134-170` |
| Slack matching | `chatFacts` builds `where`/`from` keys; `prefilter` keeps live triggers whose conditions hold; `AmbientLabels.candidates` asks Jev `about_n`/`prompt_n` only for the survivors | `packages/ambient/src/domain/triggers/{facts,match}.ts`, `packages/ambient/src/services/labels.ts:160-210`, `packages/ai/src/domain/ambient/questions.ts:114` |
| Dispatch | `Fired = Matched \| Due`; `TriggerDispatch.fire` → `admit` (pure) → `startOf` → `TriggerRuns.launch`, with overlap forwarding by thread | `packages/schema/src/ambient/triggers/fired.ts`, `packages/ambient/src/services/dispatch/*` |
| GitHub intake | Signed webhook stores `github_delivery { id = X-GitHub-Delivery, event, installationId, repositoryId, facts }`, keeps only `action`, a PR subset and deleted branches, and nudges reconciliation. Nothing reaches triggers | `apps/server/src/routes/webhooks/{github,github-delivery}.ts`, `packages/db/src/schema/github-work.ts`, `apps/server/src/worker/github-reconciliation.ts` |
| Installation scope | `github_installation { id, organizationId, repositoryIds }`; `installation_repositories` already reconciles `repositoryIds` | `apps/server/src/worker/github-reconciliation{,-store}.ts` |
| Agent | `TriggerAgent = Avazal \| Connected(ModelPick)`; `canRunTriggers` is `Connected` only. The hosted `AgentLoop` (ambient-backend PR 4) isn't built | `trigger.ts:98-116`, `docs/plans/ambient-backend.md:261` |
| Composer | Prompt, agent chip, sensitivity chip, scope menu, Create. No trigger chip | `apps/web/src/components/triggers/compose/trigger-composer.tsx` |
| Menus | `MENU_ITEM` is already Paper's row: `h-7.5`, `gap-2.25`, `px-2`, `text-label`, `rounded-control`; `DropdownMenuCheckboxItem`, `SubTrigger`, `SearchField` exist | `packages/ui/src/lib/popup.ts:54-78`, `packages/ui/src/components/overlays/dropdown-menu.tsx`, `packages/ui/src/components/search-field/` |

### Open drafts this plan has to land with

| PR | What it adds | Plan |
|---|---|---|
| #1147 Slack native runner (draft) | `native-event.ts` event identity, native run columns (own migration), admission and `trigger-starts` edits | Reuse its event identity as `EventKey` (below) if it lands first; otherwise this plan defines `EventKey` and #1147 rebases onto it. Don't ship two event identities |
| #1148 GitHub merge facts (draft) | Installation-verified merge facts (own migration), behind `GITHUB_MERGE_FACTS_ENABLED` | Its verified read is the source for **Merged** in P4. The delivery parser in P3 must keep its fields |
| #1154 GitHub draft composer (draft) | Prompt classification (`trigger-event.ts`) that decides the event from prompt words, a GitHub draft picker, read-only preview | Close or cut down. Its regex event classification contradicts "never guess the source from words", and its picker isn't the Paper design. Its preview authorization tests are worth keeping |

Migration numbers: `main` ends at 0139. Take the next free number when each step merges (0143 if both drafts land first) and regenerate the journal; never hand-edit a number another branch owns.

## The model

### Schema (P1, `packages/schema/src/ambient/triggers/`)

The trigger's `when` becomes a non-empty set of sources plus one fit flag. `Selection` makes "any clears the picks" a property of the type, not of the UI.

```ts
export const Selection = <A extends Schema.Schema.Any>(item: A) =>
  Schema.Union(
    Schema.TaggedStruct("Any", {}),
    Schema.TaggedStruct("Only", { values: Schema.NonEmptyArray(item).pipe(Schema.maxItems(50)) })
  );

export const SlackEvent = Schema.Literal("message", "reply", "mention", "direct", "reaction", "file");

export const SlackSource = Schema.TaggedStruct("Slack", {
  events: Selection(SlackEvent),
  channels: Selection(ConversationId),
  people: Selection(MemberKey),
  conditions: TriggerConditions,
});

export const PullRequestEvent = Schema.Literal(
  "opened", "pushed", "ready", "review_requested", "approved", "changes_requested", "commented", "merged", "closed"
);
export const IssueEvent = Schema.Literal("opened", "commented", "labeled", "assigned", "closed", "reopened");
export const CheckEvent = Schema.Literal("failed", "passed");
export const ReleaseEvent = Schema.Literal("published");

export const GithubFamilies = Schema.Struct({
  pullRequests: Schema.optional(Selection(PullRequestEvent)),
  issues: Schema.optional(Selection(IssueEvent)),
  checks: Schema.optional(Selection(CheckEvent)),
  releases: Schema.optional(Selection(ReleaseEvent)),
}).pipe(Schema.filter((families) => Object.values(families).some(Predicate.isNotUndefined) || "Pick a GitHub event."));

export const GithubSource = Schema.TaggedStruct("Github", {
  events: GithubFamilies,
  repositories: Selection(GithubRepositoryId),
  branches: Selection(BranchName),
});

export const TriggerSource = Schema.Union(SlackSource, GithubSource, ScheduleWhen);
export type TriggerSource = typeof TriggerSource.Type;

export const TriggerWhen = Schema.Struct({
  sources: Schema.NonEmptyArray(TriggerSource).pipe(Schema.maxItems(3)),
  fitsPrompt: Schema.Boolean,
}).pipe(Schema.filter(({ sources }) => uniqueTags(sources) || "Each source appears once."));
```

- **New leaf schemas:** `MemberKey` (the `member:`/`team:`/`org:` keys `chatFacts` builds), `GithubRepositoryId` and `BranchName` (branded strings), `ModelId` (P6). None exist yet.
- **Slack's `channels`/`people` replace the `where Is`/`from Is` conditions.** `conditions` keeps the editor-only fields (`type`, `priority`, `about`, `item`, and the `IsNot` forms) so existing triggers lose nothing. `prompt` leaves `TriggerField`; it becomes `fitsPrompt`.
- **Types come from the schemas.** `SourceTag = TriggerSource["_tag"]`, no hand-written unions. `WhenKind`, `KIND_OF` and `kindOf` are deleted; their callers read `sourcesOf(when)` or `hasSource(when, "Github")`.
- **`WHEN_SOURCES` is keyed by `SourceTag`** and stays the single registry: `{ schema, allowedRoutes, defaultRoutes, describeFields }`. Routes are a union over the trigger's sources, filtered per fire (a `Thread` route only applies to a Slack fire).
- **Filters in `TriggerDraft`:** the existing ones, rewritten over `sources`; a team trigger can't watch private places (Slack `direct` or `@dms`); `Only` lists are de-duplicated on decode (`Schema.transform` with `Arr.dedupe`) so a double click can't store a pick twice.
- **Errors** that cross HTTP stay `Forbidden` and `RateLimited`. New internal errors are `Schema.TaggedError`s named as facts: `RepositoryNotInstalled`, `GithubAccessMissing`, `EventUnparsed`.

### Storage (P1, one migration, no users yet)

On `triggers` (`coding-agents.ts`):

- Drop `kind` and `triggers_kind_check`. Add `sources text[] not null` with a check generated from `TriggerSource.members` tags, backfilled `array[kind]` mapped `message → slack`.
- Add `github jsonb` (ids, literals and branch names only, never text): the `GithubSource` minus its tag. Plaintext so P3 can index repository lookups: `triggers_github_repos_idx` as a GIN index on `github -> 'repositories'` where `'github' = any(sources) and enabled`.
- `schedule jsonb` stays. `triggers_due_idx` becomes `where 'schedule' = any(sources) and enabled`; `claimDue` changes the same predicate.
- Add `fits_prompt boolean not null default false`, backfilled true where the sealed conditions hold a `prompt` condition (one migration-time job through `SealedTriggers`, since the cell is sealed).
- Slack `channels`/`people` stay inside the sealed `when` cell with `conditions`, as today.

`StoredRule` (`sources.ts`) becomes a `Schema.transform` from the row `{ sources, when, schedule, github, fits_prompt }` to `TriggerWhen`. Legacy rows decode as `Slack` with `where Is` → `channels`, `from Is` → `people` and `events: Any`. Tests decode every fixture in `trigger.test.ts` through it and back.

Consumers to rewrite deliberately, file by file (never a blanket rename): `trigger-{store,rows,reads,writes,schedules,backlog,rosters}.ts`, `domain/triggers/{match,admit,routes,schedule}.ts`, `services/labels.ts` (`enabledFor(org, "Slack")`), `dispatch/trigger-starts.ts`, `describe.ts`, `apps/web/src/triggers/{trigger-draft,trigger-fields,trigger-compose,rule-sentence,trigger-sentence}.ts`.

### Events (P1)

One normalized shape feeds matching for both providers. It lives in `packages/schema/src/ambient/triggers/trigger-event.ts` (the name #1154 used for prompt classification; that file is replaced).

```ts
export const EventKey = Schema.String.pipe(Schema.brand("EventKey"));

export const SlackTriggerEvent = Schema.TaggedStruct("Slack", {
  key: EventKey,
  events: Schema.NonEmptyArray(SlackEvent),
  conversationId: ConversationId,
  messageId: SlackMessageId,
  threadId: Schema.optional(ExternalId),
  occurredAt: Schema.Date,
});

export const GithubTriggerEvent = Schema.TaggedStruct("Github", {
  key: EventKey,
  deliveryId: Schema.UUID,
  installationId: Schema.String,
  repositoryId: GithubRepositoryId,
  family: Schema.Literal("pullRequests", "issues", "checks", "releases"),
  event: Schema.Union(PullRequestEvent, IssueEvent, CheckEvent, ReleaseEvent),
  branch: Schema.NullOr(BranchName),
  subject: GithubSubjectRef,
  actor: GithubActor,
  occurredAt: Schema.Date,
});

export const TriggerEvent = Schema.Union(SlackTriggerEvent, GithubTriggerEvent);
```

A Slack message carries `events` as a list because one message can be a reply, mention me and share a file at once. `GithubSubjectRef` is `{ kind: "pull" | "issue" | "check" | "release", id, number?, url }`: ids and a URL, no title or body. `GithubActor` is `{ id, login, kind: "user" | "bot" | "app_self" }`.

`Fired` gains one arm and keeps the others:

```ts
Schema.TaggedStruct("Event", { event: GithubTriggerEvent, score: Schema.optional(FiredAt) })
```

Slack keeps `Matched` (it has the thread-forwarding path); P2 adds its `events` to `Matched`.

## GitHub labels → webhook predicates

Verified against `@octokit/webhooks-schemas` (GitHub's published payload schemas): the `pull_request` actions include `opened`, `synchronize`, `ready_for_review`, `review_requested`, `closed`; `pull_request$closed` requires `merged: boolean`; `pull_request_review` actions are `submitted`, `edited`, `dismissed`; `issues` has `opened`, `labeled`, `assigned`, `closed`, `reopened`; `issue_comment` has `created`; `check_suite` has `completed`; `release` has `published`. GitHub documents no ordering guarantee and a 10-second response limit ([handling deliveries](https://docs.github.com/en/webhooks/using-webhooks/handling-webhook-deliveries)).

| Menu label | Family | Predicate | `EventKey` |
|---|---|---|---|
| Opened | pullRequests | `pull_request.opened` | `pr:{repo}:{number}:opened` |
| New commits pushed | pullRequests | `pull_request.synchronize` | `pr:{repo}:{number}:push:{head.sha}` |
| Ready for review | pullRequests | `pull_request.ready_for_review` | `pr:{repo}:{number}:ready:{deliveryId}` |
| Review requested | pullRequests | `pull_request.review_requested` | `pr:{repo}:{number}:review_requested:{deliveryId}` |
| Approved | pullRequests | `pull_request_review.submitted` and `review.state` = approved | `review:{review.id}` |
| Changes requested | pullRequests | `pull_request_review.submitted` and `review.state` = changes_requested | `review:{review.id}` |
| Commented | pullRequests | `issue_comment.created` where `issue.pull_request` is set, or `pull_request_review.submitted` with state commented | `comment:{comment.id}` / `review:{review.id}` |
| Merged | pullRequests | `pull_request.closed` and `merged = true` (P4: #1148's verified merge fact) | `pr:{repo}:{number}:merged:{merge_commit_sha}` |
| Closed without merging | pullRequests | `pull_request.closed` and `merged = false` | `pr:{repo}:{number}:closed:{deliveryId}` |
| Issues · Opened, Labeled, Assigned, Closed, Reopened | issues | `issues.<action>` | `issue:{repo}:{number}:{action}:{deliveryId}` |
| Issues · Commented | issues | `issue_comment.created` without `issue.pull_request` | `comment:{comment.id}` |
| Checks · Failed / Passed | checks | `check_suite.completed` with conclusion `failure`/`timed_out` vs `success` | `checks:{repo}:{head_sha}:{conclusion}` |
| Releases · Published | releases | `release.published` | `release:{release.id}` |

- `review.state` is decoded case-insensitively (`Schema.transform` to lowercase) because the REST API returns upper case and webhook fixtures differ by source. The P3 contract test pins a real recorded payload for each row.
- Inline review comments (`pull_request_review_comment`) are ignored: a review with ten inline comments sends ten of them plus one `submitted`, and only the review should fire.
- Checks use `check_suite`, not `check_run`, so one push with twenty jobs fires once.
- **Branches** match the PR base ref for pull requests and `check_suite.head_branch` for checks. Issues and releases have no branch, so a `branches: Only` selection doesn't filter them.
- Checks and Releases are deferred (decided 2026-12-03): the menus ship Pull requests and Issues only, and boards B, F and G on `p-B-2` no longer draw those rows. Their events above stay as proposals for when boards H and I exist.

## Pipeline

```
Slack event ─▶ MessageArrivals ─▶ AmbientLabels.candidates (prefilter) ─▶ Jev batch (only fitsPrompt survivors) ─▶ Matched ─┐
GitHub webhook ─▶ verify + store ─▶ GithubTriggerIntake.process ─▶ matchEvent (prefilter) ─▶ EventFit (only fitsPrompt) ─▶ Event ─┼─▶ FireTrigger ─▶ TriggerDispatch.fire
TriggerTick ─▶ claimDue ─▶ Due ──────────────────────────────────────────────────────────────────────────────────────────────┘    admit ─▶ startOf ─▶ TriggerRuns.launch
```

### 1. Intake: thin webhook, work in the worker (P3)

The handler in `github.ts` keeps its job: verify the signature, parse, insert `github_delivery` with `onConflictDoNothing` on the delivery GUID (a redelivery is a no-op), enqueue, answer. It grows by one enqueue and nothing else, so it stays under GitHub's 10 seconds.

- `githubDeliveryFacts` parses every family above into `GithubDeliveryFacts` (an Effect Schema union by `event`) instead of `pullRequest`/`deletedBranch` only. It keeps every field #1148 reads.
- Titles, bodies and comment text never go into the plaintext `facts` column. The worker seals a `subject` excerpt (title plus the first 2,000 characters of body or comment) per organization through the existing sealed-rows path into a new nullable `github_delivery.subject` cell, used only by Jev and the run packet and deleted with the delivery's retention.
- New job `MatchGithubDelivery { deliveryId }`, a member of `AmbientJob`, grouped by `installationId` so one installation's events are processed in arrival order without blocking others.

### 2. Structured prefilter (P3, pure)

`GithubTriggerIntake.process` loads, calls pure functions, applies:

```ts
export class GithubTriggerIntake extends Context.Tag("@avazal/ambient/GithubTriggerIntake")<
  GithubTriggerIntake,
  { readonly process: (deliveryId: string) => Effect.Effect<void> }
>() {}

const process = Effect.fn("GithubTriggerIntake.process")(function* (deliveryId: string) {
  const deliveries = yield* GithubDeliveries;
  const installations = yield* GithubInstallations;
  const triggers = yield* TriggerStore;
  const fits = yield* EventFit;
  const matches = yield* TriggerMatches;

  const delivery = yield* deliveries.load(deliveryId);
  const installation = yield* installations.find(delivery.installationId);
  if (Option.isNone(installation)) {
    return yield* Effect.logInfo("delivery has no bound installation");
  }
  const event = toTriggerEvent(delivery, installation.value);
  if (Option.isNone(event)) {
    return;
  }
  const live = matchEvent(
    yield* triggers.enabledFor(installation.value.organizationId, "Github"),
    event.value
  );
  const fired = yield* fits.keep(live, event.value);
  yield* Effect.forEach(fired, (match) => matches.onMatch(match), { discard: true });
});
```

with `.pipe(Effect.annotateLogs({ deliveryId }))` and the retry policy applied outside, at the job handler. Every decision is a pure function in `packages/ambient/src/domain/triggers/` with table tests:

| Decision | Signature | File |
|---|---|---|
| `toTriggerEvent` | `(delivery, installation) => Option<GithubTriggerEvent>`: none for unselectable events, for a repository not in `installation.repositoryIds`, and for our own App as sender (`app_self`) | `github-event.ts` (new) |
| `selects` | `<A>(selection: Selection<A>, value: A) => boolean` | `selection.ts` (new), shared by Slack and GitHub |
| `matchEvent` | `(triggers, event) => Trigger[]`: source on, family selected, event selected, repository selected, branch selected (when the event has one), trigger live | `event-match.ts` (new) |
| `prefilter` (exists) | gains `events` and `selects` over `channels`/`people` | `match.ts` |
| `slackEvents` | `(message, viewer) => NonEmptyArray<SlackEvent>`: `reply` from `thread.rootId`, `mention` from the message's user mentions of the owner, `direct` from `isDirectKind`, `file` from attachments, `reaction` from reaction arrivals | `facts.ts` |

`matchEvent` is open for extension: a third provider adds a `TriggerSource` member, an event schema and its own `match` arm registered in `WHEN_SOURCES`; the intake and dispatch don't change.

### 3. Jev only for the prompt fit (P3)

`EventFit` (new port in `ambient`, implemented in `ai` like `MessageArrivals`): `keep(triggers, event) => Effect<readonly TriggerMatch[]>`.

- Triggers with `fitsPrompt = false` pass straight through, with no model call.
- The rest share one Jev call per event: the existing `fitsRule(prompt)` question per distinct prompt (`prompt_n`, `questions.ts`), over a fixed rendering of the event (`githubFitText`: family, event, repository, branch, actor kind, sealed title and excerpt). No `message_type`, `is_incident` or `asks_action` for GitHub; those are chat questions.
- Threshold is the trigger's `sensitivity`, read from `AmbientPolicy` (`triggers-v2.md` J1), not a new constant.
- Jev failing or timing out (`Effect.timeout("10 seconds")`) skips those triggers with the existing `TriggerSkips` reason `jev_unavailable` (new literal). It never fires open.
- Slack is unchanged: `AmbientLabels.candidates` already asks `prompt_n` only for prefilter survivors; it now reads `fitsPrompt` instead of the `prompt` condition.

### 4. Dispatch (P4)

`TriggerDispatch.fire` already runs `admit → startOf → launch`; the `Event` arm is additive:

- **`admit`** gains an event clause beside `unseenMessage`: an `Event` whose `occurredAt` is before `enabledAt` is refused `BeforeEnabled`, and a repository no longer in the installation is refused `Unreadable` (re-checked at fire time, never trusted from the match).
- **Run identity.** `eventRunId(org, triggerId, event.key)` (new, `run-ids.ts`, on `hashedRunId`). The `EventKey` rules above make duplicates (redelivery under a new GUID, two webhooks for one merge) collapse into one run, while separate real events (two reviews) stay separate.
- **Overlap.** `startOf` gives an `Event` a subject key, `subjectKey(org, repositoryId, number)`, in the slot Slack uses for `threadKey`. A second event on the same PR while a run is going is forwarded to that run (`TriggerRuns.forward`, which gains a non-chat payload); if the run has finished it starts a new one. So ten pushes in a minute become one run that hears about the later nine, not ten runs.
- **Packet (proposal).** `eventDraft(trigger, model, event, subject)` in `trigger-packet.ts`: the prompt verbatim, then one block naming the event, repository, branch, links and the sealed excerpt fenced as untrusted text, and the existing `READ_ONLY_NOTE`. Fork PRs say so (`head.repo.id ≠ base.repo.id`). For the actual fields, order, and instructions, see the run-context guide above.
- **Self-loop guard.** Events from our App are dropped in `toTriggerEvent`. A PR whose body links a session (`linkedSessionsIn`, used by the webhook today) that this same trigger started is skipped `self`, so a trigger can't feed itself through a connected agent's token.
- **Fan-out.** One event can match several triggers. Each is its own `FireTrigger` with its own run id; per-trigger caps (`DailyRunLimit`, `HourlyRunLimit`) apply as today.
- **Logs and spans.** `TriggerDispatch.fire` annotates `deliveryId`, `repositoryId`, `eventKey` for `Event` (never titles or bodies).

### 5. Model on Avazal's harness (P6)

The composer picks a model, not an agent.

- `TriggerAgent.Avazal` gains `model: Schema.optional(ModelId)`; `canRunTriggers` accepts it once the hosted loop is on (`FeatureAccess("agent_runs")`). `Connected` stays for existing triggers and the edit view.
- Dispatch starts it through the one run path (`RunControl` / `MessageRuns.start`, ambient-backend PR 4's hosted branch), metered on `agent_runs` and paused `no_credits` as `triggers-v2.md` A6 says.
- Tools: read operations, `runs_report`, the trigger's routes, and read-only GitHub tools through the installation token (`GithubReads`, #1148's verified-read client), with no shell and no writes. Write tools to GitHub come later and ask first.
- Until PR 4 lands, the model chip lists only models that `Connected` keys can run, and Create says why when nothing is connected (today's "Connect an agent" chip).

## Composer (P5): pixel-for-pixel with Paper

Follow [Charlie](../../.agents/skills/charlie/SKILL.md), `design-system` and `no-layout-shift`. Measure Paper with `get_computed_styles`/`get_jsx`, never from screenshots. `88-trigger-when-menu.spec.ts` renders the boards on `p-B-2` in Paper's font (Inter) in light and dark, asserts the measured values below (menu widths, 30px one-line rows, row padding and gap, radii, type sizes, submenus aligned with their row), and saves screenshots for a side-by-side review against the Paper exports. A raw pixel diff isn't used: Paper and headless Chromium anti-alias text differently, so it would measure the rasteriser, not the layout.

### Structure (one component per file)

```
apps/web/src/components/triggers/when/
  when-chip.tsx              the "When" chip, stacked source icons + label
  when-menu.tsx              root menu: Slack, GitHub, Schedule, divider, fit toggle
  when-context.tsx           state/actions/meta provider the menus read
  slack-menu.tsx             Messages (incl. Reaction added) · Channels · People · Remove Slack trigger
  github-menu.tsx            Pull requests · Issues · Repositories · Branches · Remove GitHub trigger
  schedule-menu.tsx          Days · Time · Remove schedule
  family-menu.tsx            one multi-select event list with an "Any…" head row (B, C, G)
  pick-list.tsx              PickerSearch + "All…" row + list (D, E, F)
  pick-sub.tsx / pick-item.tsx / remove-source.tsx   shared rows
apps/web/src/triggers/
  when-values.ts             sources in display order, withSource / withoutSource
  when-labels.ts             chip and row summaries
  use-when-options.ts        channels, people, repositories for the menus
packages/schema/src/ambient/triggers/selection.ts   Any/Only toggle rules — pure, tested
```

- State: the composer's existing TanStack Form (`use-trigger-form.ts`) owns `when`; menus get `state`/`actions` through a context provider (composition-patterns), no `useState` per menu, no `useEffect`. Repository and channel lists come from TanStack Query (`triggersQueries.githubRepositories`, existing chat places), with `placeholderData` so a menu never resizes when data arrives.
- `toggle` in `selection.ts` is the only place "Any clears picks, a pick clears Any, removing the last pick returns Any" is written; the menus call it.
- Remove `SensitivityChip` and `ScopeMenu` from the composer bar (they move to the edit view), and `ComposePlus` if Paper's bar doesn't have it. Bar order per Paper: model chip (`O7G-2`), spacer, Create (`O7N-2`).

### Measured values (board B; the other boards share them)

| Element | Paper | Code |
|---|---|---|
| Card | 640 wide, `rounded-window` (12), inset 1px `#0F172A1F` + 3px `#0F172A0D` ring | `COMPOSER_CARD` + `rounded-window`, check the ring token matches; fix the token, not the component, if it doesn't |
| Header row | `pt-2.5 pr-2.5 pl-3 gap-1`; "When" 13/18 `ink-faint`, `pr-0.5` | new row above the prompt |
| Trigger chip | h 24, `pl-1 pr-1.5`, radius 6, gap 6, `bg-selected`; label 13/18 `ink-secondary`; 12px caret | `ComposeChip` variant: it is `px-1.5` today, so add a `stacked` icon slot rather than overriding padding |
| Prompt | `pt-2 pb-1.5 px-4`, 15/22 `ink` | `PromptInput` is `px-4 pt-3.5 pb-2` today — change to match |
| Bar | `pt-1.5 pb-2 px-2 gap-1` | `px-2 pb-2` today — add `pt-1.5` |
| Model chip | h 24, `px-1.5`, radius 6, gap 6 | `ComposeChip` as is |
| Create | h 26, `pl-2.25 pr-1.75`, radius 7, gap 6, `brand`, "↵" | `SendButton size="sm"`: 24px, radius 6, as the approved composer board `G6H-1` (p-5-1) draws it; the 26px button on this page is drawing drift |
| Menu | 240 root / 256 provider / 232–248 list, `p-1`, radius 10, shadow `inset 0 0 0 .5px #00000024, 0 2px 4px #0000000A, 0 12px 32px -8px #00000029`, white | `MENU_SURFACE`; set widths with `w-60`, `w-64`, `w-58`/`w-62` on the content |
| Row | h 30, `px-2`, radius 8, gap 9; label 13/18 `ink-body` grows; value 12/16 `ink-subtle`; 12px caret or check | `MENU_ITEM` already matches; values use `DropdownMenuShortcut`-like `ml-auto text-xs text-ink-subtle` without the chip background |
| Divider | 1px, `m-1`, `divider` | `MENU_SEPARATOR` (`border-subtle`), the app-wide menu rule from Charlie 2 "Premium polish"; the triggers file's `divider` is a local copy, so menus keep the shared token |
| Selected check | 12px, `ink` | `DropdownMenuCheckboxItem` indicator, already `text-ink` at `size-3` |
| Search row | h 30, 13px glass icon, 12/16 placeholder | `SearchField` inside the menu, as `apps/web/src/components/agents/new-run/new-run-captain-menu.tsx` does |

Run the `break-ui` pass on the chip and menus: 40 channels, a 60-character repository name, three sources with long summaries (the chip label is "N triggers"; row labels never truncate and the trailing value ellipsizes first), nothing installed.

### Chip and row labels

- Chip: no source → a 12px plus and "Add a trigger" in `ink-faint` (board A "No trigger"); one source → its icon and the source summary; two or three → stacked icons and "2 triggers" / "3 triggers".
- Row values: "Any" for `Any`, the picks joined with ", " for `Only` and truncated by width. No counts or extra muted lines.

## Edge cases

| Case | Behaviour |
|---|---|
| Repository removed from the installation, or the App uninstalled | `installation_repositories.removed` reconciles `repositoryIds` (exists); `toTriggerEvent` drops events from it; the trigger keeps its pick and the edit view shows the repository as unavailable. Uninstall cascades the installation, so nothing matches |
| App lacks a permission (Issues, Checks or Releases needs new App permissions) | GitHub asks each installation's owner to accept. Until they do, those events never arrive. The GitHub submenu shows that family's row disabled with its value "Needs access", linking to the installation settings. Needs a board before P5 |
| New repository added to an installation | "All repositories" covers it at once; `Only` doesn't |
| Draft PRs | `opened` fires for drafts too and the packet says it's a draft. "Ready for review" is the event for "a draft became real" |
| Fork PRs | Events arrive on the base repository and match by base. The packet marks them external and fences their text as untrusted |
| Bots (Dependabot, Renovate) | Fire like people. A member who wants to exclude them says so in the prompt with "Only if it fits the prompt" on |
| Our own App's actions | Dropped before matching (`app_self`) |
| Redelivery, duplicates, out of order | Delivery GUID primary key, then `EventKey` run ids; each event is judged on its own payload, never on a refetched "current" state |
| Burst of pushes | One run per PR subject; later events forward into it |
| One event, several triggers | One run per trigger |
| Jev down | Fit-gated triggers skip `jev_unavailable`; ungated ones fire |
| Trigger disabled, paused, or edited between match and fire | `admit` re-reads the trigger; `Off` refuses. An edit that removes the event's repository is caught by re-running `matchEvent` on the loaded trigger in `admit` |
| Slack reaction | `triggers-v2.md` ruled reactions out because anyone's emoji could start a run. Paper keeps "Reaction added", so it ships with three limits: reactions by members only (not external or guest), never our own bot, and one run per message per trigger (`EventKey` `reaction:{conversation}:{message}`) |
| Team vs personal | A team GitHub trigger needs `agent: manage` (today's `NotAdmin`). Any member may create a personal one; its run reports only to them |

## Build steps

Each step ships dark behind the `triggers` feature and leaves `main` green: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`, and the `cloud-e2e` tiers for UI steps.

| Step | Scope | Depends on |
|---|---|---|
| **P0 Reconcile drafts** | Decide #1154 (close, keep preview auth tests), agree `EventKey` with #1147, confirm #1148's parser fields | — |
| **P1 Model and storage** | `Selection`, `TriggerSource`, `TriggerWhen { sources, fitsPrompt }`, `TriggerEvent`, `Fired.Event`; migration and `StoredRule`; every consumer rewritten. No new behaviour: every existing trigger decodes and behaves as before | P0 |
| **P2 Slack events** | `slackEvents`, `selects` over channels and people, reaction arrivals into `MessageArrivals`, `fitsPrompt` read by `AmbientLabels` | P1 |
| **P3 GitHub intake and matching** | Full delivery parser, sealed `subject`, `MatchGithubDelivery`, `GithubTriggerIntake`, `toTriggerEvent`, `matchEvent`, `EventFit`; App permission and webhook event changes (owner action in GitHub) | P1; #1148 parser fields |
| **P4 GitHub dispatch** | `admit` event clause, `eventRunId`, `subjectKey` overlap and forwarding, `eventDraft`, self-loop guard, Merged from #1148's verified fact | P3, #1148 |
| **P5 Composer** | The "Needs access" row in Paper first; then the chip, menus, `selection.ts`, bar cleanup, screenshot diffs | P1 (P2–P4 for live data) |
| **P6 Avazal harness** | `Avazal { model }`, hosted loop start, metering, read-only GitHub tools | ambient-backend PR 4 |

### Tests, one per guarantee

- **Schema:** `Selection` rejects an empty `Only`; duplicates collapse; legacy message and schedule rows round-trip through `StoredRule`; `fitsPrompt` backfills from the `prompt` condition.
- **Labels:** one recorded payload per row of the predicate table decodes to the right `(family, event)`; `pull_request_review_comment` and `check_run` decode to none; `review.state` matches in either case.
- **Prefilter:** a table over source × event × repository × branch; a trigger with `fitsPrompt = false` never reaches `EventFit` (assert the fake Jev got zero calls).
- **Dedup:** the same delivery twice inserts once; the same merge under two GUIDs starts one run; two reviews start two.
- **Overlap:** ten `synchronize` deliveries in a minute (`TestClock`) start one run and forward nine.
- **Admission:** an event before `enabledAt` is refused; a repository removed between match and fire is refused `Unreadable`.
- **Self-loop:** an event sent by our App never matches; a PR linking a session from the same trigger is skipped `self`.
- **Jev failure:** a timeout skips fit-gated triggers and fires the others.
- **UI:** `selection.toggle` table tests; e2e for each board's flow (pick two PR events, pick "Any", pick two channels then "All channels", add GitHub to a Slack trigger, remove it) with screenshot diffs against Paper in light and dark.

## Effect conventions for every step

From [Effect](../../.agents/skills/effect/SKILL.md), [Effect composition](../../.agents/skills/effect-composition/SKILL.md), and [code standards](../../.agents/skills/code-standards/SKILL.md), applied here:

- Services are `Context.Tag("@avazal/<pkg>/<Name>")` with `Layer.effect`; new ones are `GithubTriggerIntake`, `GithubDeliveries`, `GithubInstallations`, `EventFit`. Composition happens in layer files with `Layer.provide`, never inside a service.
- Business flow is `Effect.gen` with `yield*`; spans (`Effect.fn("Service.method")`), `annotateLogs`, retries, timeouts and `catchTag` go outside in `.pipe`. One-line transforms stay in `.pipe(Effect.map(…))`.
- Decisions are pure functions in `domain/triggers/` returning `Option` or `Either`; services load, decide, apply.
- Time from `Clock` (the webhook's `receivedAt` already does); ids from `hashedRunId`; parsing only through `Schema.decodeUnknown*`; no `Date.now()`, `try/catch`, `Promise.all`, or hand-written validators.
- Logs carry ids only (`organizationId`, `triggerId`, `deliveryId`, `repositoryId`, `eventKey`, `runId`), never titles, bodies, tokens or the webhook secret.
- Files stay under 150 lines and are named for their one job; no barrels, no `utils.ts`, `/* */` comments only where the code can't say it.

## Decisions (2026-12-03)

1. **Checks and Releases events.** Deferred: P5 ships Pull requests and Issues only.
2. **Reaction added.** Kept, with three limits (members only, never our bot, one run per message). Slack "Any" never includes it; it fires only when picked.
3. **#1154.** Closed; selection stays strict and comes only from the picker.
