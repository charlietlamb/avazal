# Ledger backfill: one path for GitHub, Slack and Linear

**Status.** Design, 2026-12-05. It extends [plan.md](plan.md) §8 (Intake), and plan §8 and §16 now point here. Where the two disagree, plan.md wins, and this doc is fixed to match it. No code changes in this PR.

**Why.** When a new org connects, it should see its recent history, not an empty ledger. Charlie's own org (Avazal: GitHub `charlietlamb/avazal`, the Avazal Slack, Linear) is also our cleanest source of real data. It is the only real data we can use without an export, so backfill doubles as the input for mapping and replay regression tests and for a real-data linking evaluation (§8 below). Every number marked **I** is inferred; nothing here has run against a provider.

## 1. What exists on main

| Piece | Where | State |
|---|---|---|
| Slack backfill runner | `packages/ledger/src/sources/slack/backfill/backfill-runner.ts:57-270` | Built. It reads newest first with `conversations.history` and then `conversations.replies` (`:127-210`), filters erased messages before storing (`:86-95`), stores each page as a delivery with the batch id (`:99-116`), and saves a cursor after every page. Its window has a lower bound only: `oldest = now − depth` (`:132-137`), with no `latest` |
| Slack estimate | `slack/backfill/estimate.ts:3-35` | Assumes 300 posts and 40 threads a day. The time is the slower of history calls and replies calls |
| Depth choices | `slack/targets/choice.ts:5-6` | `BACKFILL_DEPTHS = [0, 7, 30, 90]`, default 7. Shown with estimates in `slack-targets.ts:221-224` |
| Progress table | `drizzle-ledger/0010_slack_targets.sql:1-19`, `slack/store/backfill-repository.ts:26-95` | `ledger.slack_backfills` holds the Slack-shaped cursor columns (`history_cursor`, `threads`, `thread`, `reply_cursor`). `createBackfill` also inserts the `batches` row (`:38-46`). `targets-repository.ts:63`, `:103` read it |
| Tier budget | `slack/api/slack-budget.ts:18-38`, `:63-79` | `SLACK_TIER` (`tier1` by default) sets 15 messages a page and one call a minute per source and method, and the client honours `Retry-After` |
| Stored delivery → fence → map | `intake/store/intake-store.ts` (`store`), `intake/delivery.ts:47-55` (`NewDelivery`), `delivery-repository.ts:54-75` | Generic. A runner calls `store` directly, without the door's signature check. The write fence (erasures, source and target generation) runs under the locks. The map job then maps the delivery with the source's adapter, as it maps live deliveries |
| Versions, batches, quarantine | `intake/versions/*`, `batch-change.ts:146-154` | `quarantineBatch` and `reactivateBatch` exist as store functions. No API operation exposes them yet |
| Logical ids | `sources/source-adapter.ts:11-17`, `github/drafted.ts:19-24` | `<source>:<event key>`. Slack uses `channel:ts`, and GitHub uses the §11 keys (`pull-request.ts:23-29`, `issue.ts:22`, `push.ts:48`) |
| Intake rate | `intake/door.ts:75`, `:99`, `intake/events-write.ts` | Applies only at the two doors. A backfill runner bypasses it today |
| GitHub | `sources/github/*`, `github-adapter.ts:21-30` | A webhook-only adapter keyed by `x-github-event`, with no API credential and no backfill. GitHub does not redeliver old webhooks, so history needs an API reader |
| Linear | — | Nothing. `source-kind.ts:3` lists `generic | github | slack`, and plan phase 11.6 puts a Linear preset on `generic` after launch. `generic` verifies only Standard Webhooks (`generic-adapter.ts:103`), so it cannot verify Linear's `Linear-Signature` |
| Linker key resolution | `links/extract/resolve.ts:50-68`, `:83`; `link-event.ts:50-51` | A `keyspace`- or `repo`-scoped key (such as `ENG-12` or `#42`) resolves only to a subject whose `firstSeen` is at or before the event's `occurredAt`. An `exact`-scoped URL resolves even when the subject is unseen. An unresolved key writes nothing |
| Link jobs | `links/jobs/store/mark-dirty.ts:65` | `markDirty` queues judge jobs per thread root (#1309). Nothing calls it yet (#1309 body), and it never re-runs extraction. The tail runner that calls `extract` is 4b.2, which isn't built |
| Migration guard | `infra/migrations.sh:89-114`, `infra/ledger/deploy.sh:45-50` | Once any ledger migration is applied in an environment, only `CREATE …` and `ALTER TABLE … ADD` pass, unless `drizzle-ledger/breaking.json` lists the tag |

## 2. The design in one paragraph

There is **one generic backfill runner** and one `Reader` per source kind. A reader pages from a cursor it owns, under its provider's budget, and returns provider-shaped pages. The runner stores each page through the **same** `IntakeStore.store` → fence → map-job path as today's Slack backfill. Each reader shapes its payloads like the live webhook, so the source's existing adapter maps them and derives the **same event keys** as live. Each backfill covers a window `[until − depth, until)`, where `until` is the moment live capture of that scope began, so a backfill and live intake never overlap by design, and keys dedupe any edge. When a batch completes, the runner appends `avazal.batch.completed`, and the linker re-resolves keys over the window once (§7). The operator picks one depth per source (0, 7, 30 or 90 days), sees an estimate and progress, can cancel, and rolls back by quarantine and replay. The same operations drive the dashboard and the generated CLI.

## 3. The generic runner and the `Reader` port (question 1)

### 3.1 Port

```ts
export const BackfillWindow = Schema.Struct({ from: Schema.DateTimeUtc, until: Schema.DateTimeUtc });

export interface Page {
  readonly slot: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly items: ReadonlyArray<{ readonly key: Option.Option<string>; readonly raw: unknown }>;
  readonly encode: (kept: ReadonlyArray<unknown>) => string;
  readonly target: Option.Option<{ readonly id: string; readonly generation: number }>;
}

export interface Step<C> {
  readonly pages: ReadonlyArray<Page>;
  readonly next: Option.Option<C>;
  readonly reachedAt: Option.Option<DateTime.Utc>;
}

export interface ReaderShape<C, I> {
  readonly kind: SourceKind;
  readonly cursor: Schema.Schema<C, I>;
  readonly scopes: (source: SourceRecord) => Effect.Effect<ReadonlyArray<string>, ReaderFailure>;
  readonly first: (scope: string, window: BackfillWindow) => C;
  readonly step: (source: SourceRecord, scope: string, window: BackfillWindow, cursor: C) => Effect.Effect<Step<C>, ReaderFailure>;
  readonly estimate: (source: SourceRecord, days: number) => Effect.Effect<BackfillEstimate, ReaderFailure>;
}
```

A registry `Layer` maps each source kind to its reader, as `SourceAdaptersLive` does for adapters (`source-adapters.ts`). `ReaderFailure` is a tagged union of `RateLimited { retryAfter }`, `AccessLost { reason }` and `Unreachable`. `AccessLost` reuses Slack's fail-closed lifecycle (`lifecycle.callFailed`, `backfill-runner.ts:233-243`) and marks GitHub and Linear backfills `failed` with the reason.

### 3.2 The runner, once

For each `running` backfill whose source is enabled and, for a targeted source, whose target is recording at the batch's generation (today's join, `backfill-repository.ts:58-68`), the runner does five things:

1. Decode the cursor with the reader's schema, and call `step`.
2. For each page, look up erased keys among `items[].key` (today's `erasedMessages`, now generic) and drop those items. If none remain, skip the page. Otherwise store `encode(kept)` with `deliveryKey = backfill:<batch>:<slot>`, the batch id, `messageKeys`, and the page's target and generation. This is today's `storePage` (`backfill-runner.ts:79-125`), including its retry when an erasure races the store.
3. Save `cursor`, `pages`, `items` and `reached_at` (the oldest `occurredAt` reached, for progress) in one update guarded by `state = 'running'`, as `saveProgress` does today.
4. When `next` is none, set `done`, and in the same transaction append `avazal.batch.completed { window }` on `batch:<id>`, under the org watermark lock, as the other `avazal.batch.*` events are appended (plan §8).
5. **Backpressure.** Skip a row while its batch has 200 or more deliveries still `pending`, so a fast reader can't flood the map job and the linker (§7.3).

A crash resumes from the stored cursor. A page that was stored and then refetched is a duplicate, because its `deliveryKey` is the same.

### 3.3 One table, `ledger.backfills`, replacing `slack_backfills`

| Column | Type | Notes |
|---|---|---|
| `org_id`, `batch_id` | text, PK | FK to `batches (org_id, id)` |
| `source_id` | text | FK to `sources` |
| `scope` | text | What one batch reads: a Slack channel id, a GitHub repo (`owner/name`), or a Linear team key |
| `generation` | integer, nullable | The target generation for targeted sources (Slack), else null |
| `depth_days` | integer | One of `BACKFILL_DEPTHS` |
| `window_from`, `window_until` | timestamptz | `[until − depth, until)` (§4) |
| `state` | text | `running`, `done`, `stopped` or `failed`, with a check constraint |
| `cursor` | jsonb | Owned and validated by the reader's `cursor` schema |
| `pages`, `items` | integer | Progress counters |
| `reached_at` | timestamptz, nullable | Progress by time: (`window_until − reached_at`) / (`window_until − window_from`) |
| `error` | text, nullable | The `AccessLost` reason for a `failed` row |
| `started_at`, `completed_at` | timestamptz | |

**What moves where.** There are no copies: each file moves, then the old one is deleted.

| From | To |
|---|---|
| `sources/slack/backfill/backfill-runner.ts` (loop, page store, erasure retry, sweep) | `src/backfill/backfill-runner.ts` |
| `backfill-runner.ts` (history and replies steps, `threadParents`, `Stamped`) | `sources/slack/backfill/slack-reader.ts`, whose cursor schema is today's `{historyCursor, historyDone, threads, thread, replyCursor}` |
| `sources/slack/backfill/estimate.ts` | `src/backfill/estimate.ts`. It takes `{pageSize, spacing, perDay}` from the reader, and Slack's 300 and 40 assumptions move into the Slack reader |
| `BACKFILL_DEPTHS`, `DEFAULT_BACKFILL_DAYS` (`choice.ts:5-6`) | `src/backfill/depths.ts`. The default becomes per reader: Slack 7 (decided) |
| `sources/slack/store/backfill-repository.ts` | `src/backfill/store/backfill-repository.ts` over `ledger.backfills`. `targets-repository.ts:63`, `:103` switch to it |
| `SlackBudgetLive` | Stays in `sources/slack/api`. Budgets belong to each provider's client, not to the runner |

**Migration (expand-only, plan phase 9.1).** The move is in two migrations:

- Migration *n* (`CREATE TABLE ledger.backfills`) ships with the code switch. It is purely additive, so it passes `infra/migrations.sh:89-114`. No rows are copied (`INSERT … SELECT` is not on the allowlist). The switch lands before any real org connects, so a staging Slack backfill still running at the switch is restarted by choosing its channel again.
- `slack_backfills` stays, unused, until a later cleanup PR drops it, once no revision that reads it can be live. That drop is listed in `breaking.json` with the reason "unused since migration *n*; no live revision reads it". This only matters if ledger migrations have been applied somewhere by then; before the phase 9 deploy, the ledger guard doesn't apply.

## 4. Window and keys: why backfill never fights live intake

- **`until` is when live capture of that scope began.** For a Slack channel, that is when it was chosen, which is today's backfill start. For a GitHub or Linear source, it is the source's creation time (`sources.created_micros`). Depth counts back from `until`. So a source connected a month ago and backfilled now reads the month before it was connected, which live capture never saw.
- **Events are filtered by `occurredAt` in the window.** For example, a PR opened 100 days ago and merged 10 days ago, read with depth 30, yields only `merged`. The PR subject still exists (first seen at the merge), so its work item exists.
- **Keys.** Wherever an event key is built from a stable provider id or an immutable timestamp, the reader's payload derives the live key, as plan §8 requires ("A GitHub merge read by a backfill and by a live webhook is one logical id"). Where a live key uses a mutable field (GitHub's `updated_at`), the tables below say so. The `until` cut is what keeps those events from being read twice, and replays of the batch reuse its stored pages, so their ids stay stable.
- **Version bytes.** The bytes can still differ, for example in `sender`, a title edited later, or file lists. A live delivery that conflicts with a version backed only by a batch is `held`, and nothing live is lost (plan §8, "Backing, not ownership").
- **Origin.** Backfilled events carry their batch, so the §11 origin filter keeps them from triggers. **Work lifecycle events are not origin-filtered** (§11), so the work deriver stamps each `avazal.work.*` event with its causing event's `occurredAt`. A history close then lands before every trigger's enable time, and §11 admission ("an event from before the trigger was enabled is refused") refuses it. Phase 6 tests this.

## 5. The readers

### 5.1 GitHub (question 2)

**Credential.** **Recommended: a ledger-owned GitHub App, "Avazal Ledger"**, read-only, with its webhook off. Live intake stays on today's org webhook into `/webhooks/in/<sourceId>`, so no door changes. The App only reads.

| Option | Verdict |
|---|---|
| Reuse the Workspace's GitHub App | No. Plan §14 forbids ledger imports of Workspace code. The Workspace App's consent, webhook URL and permissions belong to the Workspace, and its installation token would couple the two products' rate budgets |
| A token an admin pastes (fine-grained PAT) | No. It is personal, expires, and is scoped to a person rather than the org |
| **Ledger GitHub App** | **Yes.** It has its own installation per org, a 5,000 requests an hour floor (up to 12,500 by repos and users, 15,000 on Enterprise Cloud, from [GitHub's rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)), and least privilege |

Permissions: `metadata`, `contents`, `pull_requests`, `issues`, `checks`, `deployments` (repository, read) and `members` (organization, read, for identity, §6). Avazal's repos sit under the user account `charlietlamb`, not an organization, so for the first org `members` reads nobody, and GitHub identities come from commit and PR authors until the repos move to an organization. The App's private key goes in `avazal/ledger/github-app-*` and is read through `Config`.

**Binding an installation to a source.** "Connect" on the GitHub source sends the admin to the App's install URL with a single-use `state`. The App has "Request user authorization during installation" on, so the callback gets a user code. The ledger confirms, with that user's token, that `GET /user/installations` contains the installation id before it binds the id to the source. A bare `installation_id` query parameter is never trusted. The binding is stored in **`ledger.source_credentials`** `(org_id, source_id)`, holding a sealed `credential` (a tagged union: `github_installation { installationId }` or `linear_key { key }`) plus `granted_by` and `granted_at`. It is one table for every reader credential, and Slack keeps `slack_installs`.

**API.** GraphQL for the object trees, because one query returns 25 PRs with their reviews, comments, commits, timeline, files and check suites. REST only where GraphQL lacks the object. The client keeps a per-installation budget: it reads `x-ratelimit-remaining` and `x-ratelimit-reset` and honours `retry-after`. On a secondary limit it backs off exponentially, as GitHub asks. It runs one request at a time per installation, which is well under the 100-concurrent cap, and spends at most 80% of the hourly budget, leaving the rest for the enrichment pass (below).

**Wrapping.** Each GraphQL node becomes the webhook-shaped body the adapter already decodes (`github-payloads.ts`), with `x-github-event` in the page headers (`github-adapter.ts:36`, `:40`). For example, a merged PR becomes `{ action: "closed", pull_request: { …, merged: true, merge_commit_sha, merged_at }, repository, sender: mergedBy }`. Wrappers are pure functions in `sources/github/backfill/wrap/*.ts`, one per object. The mapping code is the existing one; three reader-only kinds add mappers to `MAPPERS` (`github-adapter.ts:21-30`).

| Object read | Wrapped as (`x-github-event`) | Event type | Event key | Same as live? |
|---|---|---|---|---|
| PR created | `pull_request` `opened`, sender = author | `github.pull_request.opened` | `pr:{repo}:{n}:opened` | Yes |
| PR merged | `pull_request` `closed`, `merged: true`, sender = `mergedBy` | `github.pull_request.merged` (verified `merged_as` ref) | `pr:{repo}:{n}:merged:{mergeCommit.oid}` | Yes |
| PR closed unmerged (each `ClosedEvent`) | `pull_request` `closed`, `closed_at = event.createdAt` | `github.pull_request.closed` | `pr:{repo}:{n}:closed:{closed_at}` | Yes |
| PR reopened (`ReopenedEvent`) | `pull_request` `reopened` | `github.pull_request.reopened` | `pr:{repo}:{n}:reopened:{updated_at}`, with `updated_at = event.createdAt` | Not guaranteed (live uses the PR's `updated_at`); the window cut separates them |
| Review | `pull_request_review` `submitted` | `github.review.{state}` | `review:{repo}:{n}:{databaseId}` | Yes |
| Issue or PR comment | `issue_comment` `created` | `github.comment.created` | `comment:{repo}:{databaseId}` | Yes. Inline review comments stay ignored (§11) |
| Issue created | `issues` `opened` | `github.issue.opened` | `issue:{repo}:{n}:opened` | Yes |
| Issue closed (`ClosedEvent`) | `issues` `closed` | `github.issue.closed` | `issue:{repo}:{n}:closed:{closed_at}` | **After a fix:** `issue.ts:22` keys every non-opened action on `updated_at`. The reader PR keys `closed` on `closed_at` for live and backfill alike, which matches PRs (`pull-request.ts:26`) and is behaviour-neutral before launch |
| Commit on the default branch, and on each PR head branch | `push`, one commit each, `ref = refs/heads/{branch}`, sender = the commit author's user | `github.commit.pushed` | `commit:{repo}:{branch}:{oid}` | Yes. Head-branch commits feed the "PR open on that branch at commit time" join (plan §5.1) |
| Check suite (`Commit.checkSuites`, completed) | `check_suite` `completed` | `github.check_suite.completed` | `check_suite:{repo}:{databaseId}:completed` | Yes |
| Deployment, and each status | `deployment`, `deployment_status` | `github.deployment.{state}` (`ships` ref) | `deployment:{repo}:{id}:{state}` | Yes |
| **PR files and diff summary** (new, reader only) | `ledger.pull_request_files` | `github.pull_request.files` | `prfiles:{repo}:{n}:{headOid}` | No live counterpart |
| **CODEOWNERS** (new, reader only) | `ledger.codeowners` | `github.codeowners.read` | `codeowners:{repo}:{blobOid}` | No live counterpart |
| **Org member** (new, reader only) | `ledger.member` | `github.member.observed` | `member:{org}:{databaseId}:{profileHash}` | No live counterpart |

Two kinds are skipped. `edited`, `ready_for_review` and `synchronize` key on mutable fields (`pull-request.ts:29`) and carry no lifecycle state, and the head-branch commits stand in for `synchronize`.

**Files, diff summary and CODEOWNERS (Charlie's data asks).**

- `github.pull_request.files` is one event per PR head. Its data lists up to 300 files, each with `path`, `changeType`, `additions` and `deletions`, plus a summary: totals, the top-level directories touched, and the count of files left out above 300. The summary is computed, never model-written, so it needs no disclosure (plan §6.6), and no patch text is stored. Its `occurredAt` is the head commit's `committedDate`, which is when that file list became true.
- `github.codeowners.read` is one event per distinct CODEOWNERS blob at the default branch's head. It reads `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`, in GitHub's order. Its data holds the parsed rules (`pattern → owners`), capped at 500 rules, and its `occurredAt` is the commit that last changed the file. Its subject is the repo (`github:{repo}`).
- **Enrichment pass.** Live `pull_request` webhooks carry no file list. So the GitHub reader also runs in an `enrich` mode, as one rolling `backfills` row per source. Every 15 minutes it reads PRs updated since its cursor and emits **only** the reader-only kinds (files, CODEOWNERS when a merged push touched it, and members). That gives live PRs the same file data as backfilled ones, through the same runner and keys. It writes no events that live intake also writes, so it never conflicts.

**Depth.** The picker offers 0, 7, 30 or 90 days, with a **proposed default of 30** (a decision, §10), because the cost is small.

**Estimate for Avazal (I).** PR #155 was opened on 2026-11-04 and the newest number is #1310, so about 1,150 PRs and issues in 31 days, 564 of them PRs in the last 7. 90 days covers the whole repo. At 25 PRs a query, 30 days is about 50 tree queries plus about 50 for files, commits and deployments: roughly 100 queries, minutes of wall time, and far inside 5,000 an hour. It yields about 10,000 events (about 8 per PR or issue). The estimate shown before confirming comes from one `search` count query per repo (`is:pr updated:>=from`), times the measured events per object.

### 5.2 Slack (question 4)

**What changes when it is generalised.**

1. The history and replies logic moves into `slack-reader.ts`, as above, with no behaviour change.
2. The history call gains `latest = window_until`, so the window is bounded at both ends, not only by `oldest` (`backfill-runner.ts:136`).
3. The progress row moves to `backfills`.
4. Two data asks from Charlie:
   - **Topic and purpose.** `ChannelRecord` (`stored-slack.ts:6`) gains `purpose` beside `topic`. The reader appends a `slack.channel.described` event when the backfill starts, keyed `{channel}:described:{hash(topic, purpose)}` and stamped with the read time. The `channel_topic` and `channel_purpose` subtype messages in the history window, and live, map to the same event type at their own `ts` (`{channel}:described:{ts}`), so the topic history is point in time (§6).
   - **Which repo or team the channel maps to.** The channel picker gains an optional "Maps to" choice: repos from the GitHub source and teams from the Linear source. It is stored as `source_targets.maps_to text[]` (an additive column) and appended on `avazal.source.target_mapped` with who set it and when. It is **data only, with no refs**: `about` would cluster and merge work, so the linker's existing `usual` signal may read it later. Nothing in the linker changes now.

**Limits, unchanged.** At Tier 1 a backfill gets 15 messages per call, one call a minute per method per workspace, and `Retry-After` is honoured. That is at most 900 top-level posts an hour, and one thread a minute, shared by every channel of the install (`slack-budget.ts:63-79`, keyed per source and method). The worked example in plan §8 still holds: 7 days of a channel with 300 posts and 40 threads a day takes about 5 hours.

**Avazal's own workspace.** Slack's change keeps the old limits for internal customer-built apps only ([change][sl-rate], [clarification][sl-rate-faq]). The production "Avazal Ledger" app has public distribution on (phase 4, manual step 2), so it is most likely a commercially distributed, non-Marketplace app, and gets Tier 1 even in Avazal's own workspace. This is still unconfirmed (plan §18.3, S1). **Keep `SLACK_TIER=tier1`.** S1 records the observed limit from the first real backfill: the gap between calls before a `429`, and the page size returned. `tier3` is set only if that receipt shows the old limits.

**Depth.** None, 7 (the default, decided), 30 or 90. At Tier 1, 90 days of a busy channel takes days (I: 90 × 40 threads at one a minute is 60 hours), and the picker's estimate says so before confirming.

**Identity data.** The reader reads `users.list` once per backfill (Tier 2) and emits `slack.user.observed` per user, keyed `user:{team}:{id}:{updated}`. Its data holds the display name and real name, plus the sealed email only when `is_email_confirmed` is true (the rule `slack-actors` already uses).

### 5.3 Linear (question 3)

**Recommendation: pull a minimal Linear source forward from phase 11.6 into phase 4 (4.13).** Without Linear, the eval has no tickets, its best silver labels (Linear's GitHub attachments) are missing, and "has ENG-42 shipped?" can't be answered for Avazal. This changes Charlie's recorded "Linear comes after launch", so it is listed as a decision (§10). If he declines, 4.13 stays as 11.6, and the eval in §8 runs on GitHub and Slack only.

**Kind and verifier.** A new `linear` kind. Its adapter is the generic mapping engine with Linear's scheme and the preset as data:

- **Scheme** (`intake/schemes/linear.ts`, a pure function like the others). It verifies `Linear-Signature`, a hex HMAC-SHA256 of the raw body, in constant time against the source's secrets (two-secret rotation as today). The delivery key is the `Linear-Delivery` UUID, deduped for 7 days. Freshness is `webhookTimestamp` (a body field, in milliseconds) within 60 seconds, as [Linear recommends](https://linear.app/developers/webhooks), read only after the signature verifies. **Open risk:** Linear retries after 1 minute, 1 hour and 6 hours. Whether a retry carries a fresh `webhookTimestamp` is undocumented, and if it doesn't, the 60-second rule refuses every retry. The phase 4 Linear receipt checks this. If retries keep the old stamp, the rule becomes "signature plus delivery-id dedupe", as GitHub's is.
- **Preset** (`sources/presets/linear.ts`, the file 11.6 already names). It is a list of `Mapping`s. The generic `Mapping` (`generic/mapping.ts:9-22`) gains one optional field, `when: { path, equals | exists }`, so one delivery picks its mapping by `$.type` and `$.action`, and presets stay data rather than a `switch` (plan phase 4 rules). Refs are **not** added to `Mapping`, and attachments are data (below).

| Linear object | Webhook (`type`, `action`) | Event type | Subject | Event key |
|---|---|---|---|---|
| Issue created | `Issue`, `create` | `linear.issue.created` | `linear:{identifier}` | `issue:{id}:create` |
| Issue state changed | `Issue`, `update` with `updatedFrom.stateId` | `linear.issue.state_changed` (`data.state`, `data.stateType`) | `linear:{identifier}` | `issue:{id}:state:{stateId}:{updatedAt}` (from `IssueHistory.createdAt` on backfill; not guaranteed equal, so the window cut separates them) |
| Issue assigned | `Issue`, `update` with `updatedFrom.assigneeId` | `linear.issue.assigned` | `linear:{identifier}` | `issue:{id}:assignee:{assigneeId}:{updatedAt}` (same caveat) |
| Comment | `Comment`, `create` | `linear.comment.created` | `linear:{issue.identifier}` | `comment:{id}` |
| Attachment | `Attachment`, `create` | `linear.issue.attachment_added` (`data.url`, `data.sourceType`, `data.creator`) | `linear:{issue.identifier}` | `attachment:{id}` |
| User (identity) | `User`, `create` or `update`, and the reader's `users` query | `linear.user.observed` (display name, sealed email) | `linear:user:{id}` | `user:{id}:{hash(profile)}` |

**Attachments stay data in this design, not refs and not a join rule.** Plan §4.1 says a Linear attachment may *later* be `verified`, and 11.6 said writer refs. Both need a trust decision and a link-model change, and Charlie's steer for this item is no linker changes. As data, the linker still sees the URL through the existing `url` pattern (exact scope, `resolve.ts:61-67`) as a cue, and the eval gets a label the linker did not write (§8). Trusting attachments stays an open item for the link model.

**Not mapped in v1.** Issue relations (`blocks`, `duplicate`) and parents: the webhook carries their UUIDs, and the generic mapping can't turn a UUID into an `identifier` subject. The reader could, but mapping them in the reader alone would make live and backfill disagree. **Identifier changes:** moving an issue to another team changes `ENG-12` to `OPS-4`. The subject follows the current identifier, `data.linearId` keeps the UUID, and the old key in old Slack text no longer resolves. This is a known gap (§11).

**Reader** (`sources/linear/backfill/linear-reader.ts`). It uses GraphQL `issues(filter: { updatedAt: { gte: from } }, orderBy: updatedAt)` with nested `history` (state and assignee changes), `comments` and `attachments`, and wraps each into the webhook shape above. One batch covers each team. With a read-only API key the limits are 2,500 requests and 3,000,000 complexity points an hour, at most 10,000 points per query ([rate limiting](https://linear.app/developers/rate-limiting)); the client reads the `X-RateLimit-*` and `X-Complexity` headers. Avazal's volume is small (I: a few hundred issues in 90 days, which is tens of queries).

**Credential.** For the first org, an admin creates the webhook in Linear settings with the source's signing secret, and pastes a **read-only API key**, which is sealed in `source_credentials` (`linear_key`). An OAuth app ("Avazal Ledger" for Linear, 5,000 requests an hour, with app webhooks routed by `organizationId`) is the multi-org path, and is a decision (§10).

## 6. Data asks that cut across sources

**Point in time: nothing may leak the answer (Charlie, item 4).** Every reader stamps an event's `occurredAt` with the time the fact became true, from the provider's own timestamps, never the read time, except for snapshots of current state. Every reader-written event also carries `data.readAt`, and `data.current`, a list of the field paths whose value is the state at read time rather than at `occurredAt`. Examples:

- A PR's body when edits since its creation can't be recovered from `userContentEdits` is listed in `current`. When they can, the `opened` event carries the text as created.
- Slack history returns a message's edited text, never its original. A backfilled post with `edited` lists `text` in `current`.
- The Slack and Linear profile snapshots and the channel-description snapshot are stamped at the read time.

Two consumers use this. The eval's as-of view hides `current` fields from any event judged before `readAt` (§8). The linker's own key resolution is already as of event time (`resolve.ts:56-62`).

**Cross-tool identity (item 3).** The readers emit the profile events above: `slack.user.observed`, `github.member.observed` and `linear.user.observed`. Plan §9's existing rules turn them into `identity_log` rows, with no new tables:

- A **verified** join applies automatically when a provider-confirmed email matches a member's verified email. Slack applies only with `is_email_confirmed`; Linear's login email counts; GitHub applies only for org verified-domain emails, where GitHub exposes them.
- Everything else, including Slack ↔ Linear email agreement with no member match, display-name matches, and a GitHub login with no email, is a **suggestion** with its evidence, for an admin in Settings → People.

So one person can resolve across Slack user, GitHub login and Linear user without a new identity path.

## 7. Ordering across sources and linker load (question 5)

### 7.1 The problem, from the code

`resolveTarget` resolves a `keyspace`- or `repo`-scoped key only to a subject already first seen at or before the event's `occurredAt` (`resolve.ts:50-68`, called with `millisOf(event)` at `:83`). An unresolved key writes **nothing**: there is no pending row, edge or job. Take Slack messages backfilled (or live for a week) that mention `ENG-12`, before Linear's `ENG-12` is imported. They were extracted while `ENG-12` was unseen, so they produced no `mentions` and no cue, and nothing records that they tried.

**Do incremental link jobs re-link them? No.** `markDirty` (`mark-dirty.ts:65`, #1309) queues judge jobs for thread roots. It never re-runs stages 1 and 2, nothing calls it yet, and a referrer that wrote no row can't be found by any index.

The live order is not the problem. A key created after a message that names it is correctly a dangling reference (plan §5.1, the #1240 fix). Only history arriving out of order, which is backfill, breaks the rule.

### 7.2 Fix: one settle pass per completed batch (a requirement on 4b.2, which isn't built)

- **`firstSeen` is the minimum `occurredAt` of the subject's current, visible events.** It is not first seq or arrival. That makes it the same whatever order the sources were imported in.
- **On `avazal.batch.completed { window }`,** the linker re-runs stages 1 and 2 over every visible event in the org with `occurredAt ≥ window.from`, and marks the roots it touched dirty. Every referrer the batch could unlock lies in that range, because a referrer resolves only to a target first seen at or before it, and the batch adds only subjects first seen at or after `window.from`. Re-running is idempotent: a link equal to the key's latest row is skipped (invariant 2), so already-resolved links log nothing.
- **Cost (I).** 90 days at about 1,000 events a day is 90,000 events. At #1221's 95 µs per event in memory that is about 9 s of extraction, plus reading the events. It runs once per batch, off the tail, as a link job keyed `settle:<batch>`.
- **Rejected alternatives.**
  - *Hold linking until every chosen backfill settles.* This stalls live linking for days on a Tier 1 Slack backfill, and still misses a source connected later.
  - *A table of unresolved references.* It needs a new table and a lookup on every first-seen subject, to fix a case that only backfill causes.

Without this, a backfill ordered "Slack, then Linear" silently loses every Slack → Linear key mention in the window. This is the first test in 4b.2's list (§9).

### 7.3 Linker backlog under bulk backfill

The plan's throughput note (§7.2) is that one hot org saturates at about 3.6k events a second, and the batched linker then writes 1.0–1.8k link rows a second, so it lags under bulk load. Backfill volumes sit far below that (I):

- Slack at Tier 1 is at most about 900 posts an hour.
- GitHub is about 10,000 events for Avazal's 30 days, spread over the minutes the reader takes.
- Linear is a few thousand events.

The risk is bursts, not sustained load, and three things bound them:

1. The runner's backpressure (§3.2, step 5): a batch pauses at 200 pending deliveries, each at most 100 events.
2. The linker's one batch per catch-up (plan §7.2).
3. The judge stage, once 5b is on, is confined to open or closing work items (plan §5.1), so mostly-closed history is barely judged, and the $10 per org per day safeguard caps spend.

The phase 9 load test adds one backfill-shaped run: 100,000 events through the runner with ingest live, measuring linker lag and its recovery time.

## 8. Testing uses (question 6)

### 8.1 Mapping and replay regression

- **In CI, synthetic only.** Hand-written fixtures in the shape of each provider's documentation. The key test is that a wrapped GraphQL node and the matching live webhook fixture map to **the same logical id** for every row marked "Yes" in §5.1, and that both map to the same normalised event apart from the fields that legitimately differ (`sender`, and `current` fields). No real payload enters the repo: Avazal's repo is private, and Slack's terms forbid bulk export (plan §8).
- **On real data, in place.** `replay --dry-run <batch>` re-normalises a batch's stored deliveries with the candidate adapter or mapping, inside the ledger environment, and writes nothing. It returns **counts only**, per event type: same version, new version, new id, unpaired old id, and mapping failures. Every adapter or preset change runs it against Avazal's batches before merge, and records the counts in the PR. A real fix is then shipped as a replay batch that supersedes the old one (plan §8).

### 8.2 Real-data linking eval on Charlie's org (only with his yes, §10)

**Silver labels, free.** Each label has a source tag, and scores are reported per tag:

| Label | Where it comes from | Kind |
|---|---|---|
| `attachment` | Linear attachments whose `sourceType` is GitHub and whose creator is the integration: issue ↔ PR | Structural, set by the system of record |
| `closing` | `Fixes ENG-12` or `Closes #42` in a PR title or body, and Linear branch names (`charlie/eng-12-…`) | Writer intent |
| `writer-ref` | Envelope refs (`asserted`) and the verified provider refs (`merged_as`, `ships`, `replies_to`) | Recorded |
| `url-paste` | A Slack message that pasted a PR or Linear URL | Writer intent |
| `human` | Confirm or reject on dashboard suggestions (`links.decide`, phase 8) | Human, in context (plan §5.3, Labels) |

**Strip, then measure** (as #1217 measured the 100k fixture "with refs stripped", plan §5.1). For each label, the eval builds an as-of view that removes that label's own evidence: the attachment row, the closing phrase or key span, the ref, or the pasted URL. It also removes every `current` field of events judged before their `readAt` (§6). It then runs the linker version under test and measures whether the pair is recovered. Masked examples are scored apart from natural ones and never stand in for them ([linking-data](linking-data.md) Flow B).

**Splits.** Charlie picks a **time cut** *T* (proposed: the last 14 days of the first 90-day backfill). Events at or after *T* are the TEST split, sealed by a committed hash of their event ids and labels, computed in place. Development uses only events before *T*. The split is opened once, with a frozen linker version and link model, and a second opening needs a new window. This is a **new** split for real data. It never touches the existing sealed v2 TEST split, and never sets `LEDGER_OPEN_CONFIRM`.

**Hard rules.**

- It runs in place, inside the ledger environment, as the ledger runtime, reading through `visible(viewer)`.
- It outputs metrics only: counts, rates and Wilson intervals per label source, event type and rule, with any cell under 10 suppressed. It emits no text, ids or per-event results.
- Nothing leaves the ledger: no bulk export of Slack text (plan §8), no Jev or live judge on real data before the 5b privacy gate (only the fake judge, or none), no Autumn data, and no public corpora.
- Charlie's own confirms and rejects count as labels only in a window he labelled without seeing the eval's scores. He is both labeller and builder, so that bias is reported.

**Where it runs.** Recommended: an operator-only operation `evals.run` on the ledger API, with an `operate` scope that only operator keys carry and no org key. It enqueues the eval as a leased job in the service and returns its metrics schema, which has no field for text or ids, so metrics-only holds by construction. The alternative is a one-off container from the same image under the runtime role, which needs a console step for every run. This is a decision (§10).

## 9. Operator UX, API and build order (question 7)

**API** (plan §10). There are six operations, scope `ledger:write`, admins only:

- `backfills.estimate { sourceId, scope?, days }`
- `backfills.start { sourceId, scope?, days }`
- `backfills.list { sourceId }` returns state, window, progress by time, pages, items and error.
- `backfills.cancel { batchId }` sets `stopped`. What was stored stays.
- `backfills.quarantine { batchId }` and `backfills.reactivate { batchId }` call `quarantineBatch` and `reactivateBatch` (`batch-change.ts:146-154`).

Replay after a fix is the existing re-normalisation (`IntakeStore.remap`). Slack keeps choosing depth per channel in `sources.slack.channels.set`, which calls `backfills.start` internally, and its progress comes from `backfills.list`.

**Dashboard** (Sources, phase 8 surfaces). Each source row shows one depth picker (0, 7, 30 or 90; Slack per channel) with the estimate before confirming. While it runs it shows progress ("12 of 30 days, 4,200 events") and Cancel. When done it offers Roll back (quarantine) and Restore. A `failed` row shows its reason ("Access lost: the GitHub App was uninstalled").

**First org (Charlie, Avazal).** The ledger CLI generated from the catalog (5.3) calls the same operations with an admin key, so there is no separate script:

```sh
ledger sources create --kind github --name Avazal
ledger backfills estimate --source src_… --days 30
ledger backfills start --source src_… --days 30
ledger backfills list --source src_…
```

Run order for Avazal, so linking settles once: GitHub, then Linear, then Slack. Any order is correct because of §7.2; this order just puts the anchors (PRs and tickets) in first.

**PRs.** Each cites plan §8, §16 and this doc.

| PR | Owns | Contents | Depends on |
|---|---|---|---|
| 4.10 | `packages/ledger/src/backfill/*` (new), `sources/slack/backfill/*`, `sources/slack/store/{backfill-repository,targets-repository}.ts`, `drizzle-ledger/00nn_backfills.sql` | The runner, the `Reader` port and registry, `depths.ts`, the generic estimate, `ledger.backfills`, the Slack reader ported with the `latest` bound, topic and purpose, `users.list`, and `avazal.batch.completed`. Deletes the Slack-specific runner and estimate | 4.9 |
| 4.11 | `packages/ledger/src/api/backfills/*`, `apps/web/src/ledger/features/sources/backfill-*`, `source_targets.maps_to` | The six operations, the dashboard controls and the "Maps to" choice. Light and dark screenshots | 4.10, 8 |
| 4.12 | `sources/github/api/*`, `sources/github/backfill/*`, `sources/github/{pull-request-files,codeowners,member}.ts`, `github/issue.ts`, `drizzle-ledger/00nn_source_credentials.sql`, `apps/ledger-api` (install callback) | The GitHub App binding, the GraphQL client and budget, the wrappers, three reader-only mappers, the issue `closed` key fix, and the enrich mode | 4.10 |
| 4.13 | `intake/schemes/linear.ts`, `sources/generic/mapping.ts` (`when`), `sources/presets/linear.ts`, `source-kind.ts`, `sources/linear/*` | The Linear scheme, preset, kind and reader. Replaces 11.6 if Charlie agrees (§10) | 4.10, 4.12 (`source_credentials`) |
| 4b.2 (requirement) | `packages/ledger/src/links/*` (4b.2's own files) | `firstSeen` by `occurredAt`, and the settle pass on `avazal.batch.completed` (§7.2). No change to existing linker code | 4b.2 |
| 4b.6 | `packages/ledger/eval/real/*`, `evals.run` | Silver labels, strip-then-measure, the time-cut split, the metrics-only output, and `replay --dry-run` (§8) | 4b.5, 4.12, Charlie's yes |

**Tests (§17 style).**

- [ ] 4.10: the existing Slack backfill suite (`tests/intake/slack-backfill.integration.test.ts`: newest first, a 40-reply thread over three pages, `Retry-After`, resume after a kill, live dedupe, quarantine keeps live visible, a stale generation dropped) passes unchanged against the generic runner, as the proof of no behaviour change. A fake reader drives backpressure (200 pending), `failed` on `AccessLost`, cancel, and one `avazal.batch.completed` per batch at its seq. A message with `ts ≥ window_until` is never fetched.
- [ ] 4.12: for each "Yes" row in §5.1, a wrapped GraphQL fixture and the matching webhook fixture map to the same logical id. A live merge after a backfilled open of the same PR gives two events, with no conflict. The issue `closed` key is the same live and backfilled. The budget is tested under `TestClock`: `x-ratelimit-remaining = 0` waits until reset, `retry-after` is honoured, a secondary limit backs off exponentially, and spend stays at or under 80%. An installation bind with a forged `installation_id` and no matching user installation is refused. The enrich pass writes only `files`, `codeowners` and `member` events, and running it twice adds nothing.
- [ ] 4.13: Linear vectors for a tampered byte, a stale `webhookTimestamp` and a replayed `Linear-Delivery`. `when` picks the right mapping, and a delivery that matches no mapping lands as `linear.received`. A backfilled comment and the same live comment are one logical id.
- [ ] 4b.2: imports in the order "Slack messages naming `ENG-12`, then Linear `ENG-12`" and "Linear, then Slack" give the same links after the settle pass. Re-running the settle pass logs no rows. A key created after the message that names it stays unresolved.
- [ ] 6: a backfilled ticket close fires no trigger enabled before the backfill (admission, by the lifecycle event's `occurredAt`).
- [ ] 4b.6: the eval's output schema rejects any string field outside label and type names, and suppresses cells under 10. The as-of view hides `current` fields before `readAt`.

**Exit gate additions** (phase 4, on staging):

- The Avazal GitHub repo backfills 30 days through the App, with live and backfilled merges deduped.
- A Linear workspace records an issue, a state change, a comment and a GitHub attachment, live and backfilled. This is the **L1** receipt, which also records retry timestamps.
- The S1 receipt records Slack's observed history limit for the Avazal workspace.

## 10. Decisions only Charlie can make

| # | Question | Recommendation |
|---|---|---|
| 1 | May Avazal's own Slack, GitHub and Linear data in the ledger be used for linking evaluation at all? | Yes, in place, with metrics only (§8.2). No text, ids or per-event results leave the ledger |
| 2 | In what form? | Silver labels and strip-then-measure, plus his own dashboard decisions as labels in windows labelled before seeing scores |
| 3 | The time cut for the sealed real TEST split, and who may open it | The last 14 days of the first 90-day backfill, opened once by Charlie with a frozen linker version |
| 4 | Pull a minimal Linear source forward from 11.6 into phase 4 (4.13)? | Yes. The eval and "has ENG-42 shipped?" need it, and it changes his recorded "Linear after launch" |
| 5 | GitHub credential | A ledger-owned, read-only GitHub App, which he creates (the staging app in phase 4, production in phase 10, as for Slack) |
| 6 | Linear credential for the first org | A per-source webhook plus a read-only API key now; a Linear OAuth app when a second org connects |
| 7 | Default depth for GitHub and Linear | 30 days (Slack stays 7, decided) |
| 8 | Channel "Maps to" a repo or team | An optional admin choice in the picker, stored as data; inferring it is later linker work |
| 9 | Where the eval runs | The operator-only `evals.run` operation, not a one-off container |
| 10 | May linking revisit a thread once it goes quiet, rather than judging each message only by what existed when it was sent? | Open. The plan already judges per thread root after a 2-minute quiet period (plan §5.1, Debounce), which uses later replies. For evaluation, judging a message with later context must be scored as its own mode, so it never claims point-in-time accuracy |

## 11. Open risks

| Risk | Mitigation |
|---|---|
| Live keys for GitHub `reopened` and Linear state and assignee changes use mutable timestamps, so they can't be reproduced by a reader | The `until` cut keeps them from overlapping, and replays reuse stored pages. Rows are marked in §5.1 and §5.3 |
| Linear retries may be refused by the 60-second freshness rule | The L1 receipt. If so, fall back to signature plus delivery-id dedupe |
| A Linear identifier change (`ENG-12` to `OPS-4`) orphans old mentions | `data.linearId` keeps the UUID. Aliasing identifiers is link-model work, not done here |
| Slack Tier 1 makes 30- and 90-day backfills take days | The estimate is shown before confirming, and the 7-day default. Marketplace listing (C1) restores Tier 3 |
| The settle pass re-reads up to the whole window per batch | It runs once per batch, is bounded by the window, and is idempotent; the phase 9 backfill load run measures it |
| Silver labels are biased toward identifier-bearing links | Scores are reported per label source; human and natural labels are scored apart; masked never stands in for natural |
| GitHub `userContentEdits` may not recover a PR's original body | Fields are listed in `data.current` and hidden by the eval's as-of view |
| A `CODEOWNERS` or file-list change between reads is missed live | The 15-minute enrich pass. Paths are capped at 300 per PR, with a count of what was left out |

[sl-rate]: https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps
[sl-rate-faq]: https://docs.slack.dev/changelog/2025/06/03/rate-limits-clarity
