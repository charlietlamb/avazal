# Ledger backfill: one path for GitHub, Slack and Linear

**Status.** Design, 2026-12-05. It extends [plan.md](plan.md) §8 (Intake), and plan §8 and §16 now point here. Where the two disagree, plan.md wins, and this doc is fixed to match it. No code changes in this PR. A bare § is a section of this doc; plan sections are written "plan §".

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
| Logical ids | `sources/source-adapter.ts:11-17`, `github/drafted.ts:19-24` | `<source>:<event key>`. Slack uses `channel:ts`, and GitHub uses the plan §11 keys (`pull-request.ts:23-29`, `issue.ts:22`, `push.ts:48`) |
| Intake rate | `intake/door.ts:75`, `:99`, `intake/events-write.ts` | Applies only at the two doors. A backfill runner bypasses it today |
| GitHub | `sources/github/*`, `github-adapter.ts:21-30` | A webhook-only adapter keyed by `x-github-event`, with no API credential and no backfill. GitHub does not redeliver old webhooks, so history needs an API reader |
| Linear | — | Nothing. `source-kind.ts:3` lists `generic | github | slack`, and plan phase 11.6 puts a Linear preset on `generic` after launch. `generic` verifies only Standard Webhooks (`generic-adapter.ts:103`), so it cannot verify Linear's `Linear-Signature` |
| Linker key resolution | `links/extract/resolve.ts:50-68`, `:83`; `link-event.ts:50-51` | A `keyspace`- or `repo`-scoped key (such as `ENG-12` or `#42`) resolves only to a subject whose `firstSeen` is at or before the event's `occurredAt`. An `exact`-scoped pattern resolves an unseen subject only when it expands to exactly one subject, as a full URL does (`:64-67`); `repo-ref` expands to two, so it needs the subject seen. `firstSeen` is a lookup port with no implementation yet. An unresolved key writes nothing |
| Link jobs | `links/jobs/store/mark-dirty.ts:65` | `markDirty` queues judge jobs per thread root (#1309). Nothing calls it yet (#1309 body), and it never re-runs extraction. The tail runner that calls `extract` is 4b.2, which isn't built |
| Migration guard | `infra/migrations.sh:89-114`, `migrate_ledger` in `infra/deploy-server.sh` | Once any ledger migration is applied in an environment, only `CREATE …` and `ALTER TABLE … ADD` pass, unless `drizzle-ledger/breaking.json` lists the tag |

## 2. The design in one paragraph

There is **one generic backfill runner** and one `Reader` per source kind. A reader pages from a cursor it owns, under its provider's budget, and returns provider-shaped pages. The runner stores each page through the **same** `IntakeStore.store` → fence → map-job path as today's Slack backfill. Each reader shapes its payloads like the live webhook, so the source's existing adapter maps them and derives the **same event keys** as live. Each backfill covers a window `[until − depth, until)`, where `until` is the moment live capture of that scope began, so a backfill and live intake never overlap by design, and keys dedupe any edge. It also writes one creation anchor for every object it touches, at the provider's creation time, so a subject's `firstSeen` is true whatever the depth. No event carries its read time. When a batch completes, the runner appends `avazal.batch.completed`, and the linker re-resolves keys once from the batch's earliest event (§7). The operator picks one depth per source (0, 7, 30 or 90 days), sees an estimate and progress, can cancel, and rolls back by quarantine and replay. The same operations drive the dashboard and the generated CLI.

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
  readonly mappingVersion: string;
  readonly cursor: Schema.Schema<C, I>;
  readonly scopes: (source: SourceRecord) => Effect.Effect<ReadonlyArray<string>, ReaderFailure>;
  readonly first: (scope: string, window: BackfillWindow) => C;
  readonly step: (source: SourceRecord, scope: string, window: BackfillWindow, cursor: C) => Effect.Effect<Step<C>, ReaderFailure>;
  readonly estimate: (source: SourceRecord, days: number) => Effect.Effect<BackfillEstimate, ReaderFailure>;
}
```

**A page is one delivery.** A Slack page is one `conversations.*` response (up to 15 messages, today's `StoredPage`), because the Slack adapter maps a page. A GitHub or Linear page is **one wrapped event**, because those adapters decode one webhook body per delivery, chosen by one event header (`github-adapter.ts:39-50`). Its `slot` is the event key, so a re-run stores nothing new. Avazal's 30 GitHub days are therefore about 10,000 small deliveries (I), which the map job already handles at live rates. `headers` carries the webhook's event header and `x-avazal-current` (§6); the runner stores them with the delivery (`delivery.ts:43`), and adapters ignore the second.

`mappingVersion` replaces today's hard-coded `BACKFILL_MAPPING_VERSION = "slack-1"` (`backfill-repository.ts:7`) on the batch row: `slack-1`, `github-1`, `linear-1`.

A registry `Layer` maps each source kind to its reader, as `SourceAdaptersLive` does for adapters (`source-adapters.ts`). `ReaderFailure` is a tagged union of `RateLimited { retryAfter }`, `AccessLost { reason }` and `Unreachable`. `AccessLost` reuses Slack's fail-closed lifecycle (`lifecycle.callFailed`, `backfill-runner.ts:233-243`) and marks GitHub and Linear backfills `failed` with the reason.

### 3.2 The runner, once

For each `running` backfill whose source is enabled and, for a targeted source, whose target is recording at the batch's generation (today's join, `backfill-repository.ts:58-68`), the runner does five things:

1. Decode the cursor with the reader's schema, and call `step`.
2. For each page, look up `items[].key` among erased keys (today's `erasedMessages`, now generic) and among logical ids the source already has a visible version for, from live intake or an earlier batch (a quarantined batch's versions aren't visible, so a rolled-back window can be read again), and drop those items. If none remain, skip the page. So an object read twice, such as a PR touched in two windows whose `opened` anchor would now carry a later body or label set, is stored once and never makes a batch-versus-batch conflict. Otherwise store `encode(kept)` with `deliveryKey = backfill:<batch>:<slot>`, the batch id, `messageKeys`, and the page's target and generation. This is today's `storePage` (`backfill-runner.ts:79-125`), including its retry when an erasure races the store. **A `dropped` result stops the step without advancing the cursor**; today's loop ignores the result (`:149-165`).
3. Save `cursor`, `pages`, `items` and `reached_at` in one update guarded by `state = 'running'`, as `saveProgress` does today. `reached_at` is the oldest provider time the window walk has reached, which the reader returns; a reader with a second phase (Slack's replies) reports `threads done / threads found` instead, so progress doesn't stall there.
4. When `next` is none, set `done`. **Completion is a second sweep**, because the runner stores deliveries and only the map job knows event times: for each `done` row with no `completed_at` whose batch has no delivery left `pending`, it computes `earliest` as the least `occurredAt` of the batch's mapped events (anchors included), sets `earliest` and `completed_at`, and in the same transaction appends `avazal.batch.completed { window, earliest }` on `batch:<id>` under the org watermark lock. It goes through the batch-control path the other `avazal.batch.*` events use (plan §8): `batchControlType`'s action union (`intake/versions/batch-control.ts:6`) gains `completed`, and `batchItem` (`batch-change.ts:76-86`) builds it. A `stopped` batch completes the same way, since what it stored is real.
5. **Backpressure.** Skip a row while its batch has 200 or more deliveries still `pending`: at most 3,000 Slack messages, or 200 GitHub or Linear events, wait for the map job and the linker (§7.3).

A crash resumes from the stored cursor. A page that was stored and then refetched is a duplicate, because its `deliveryKey` is the same.

**Starting.** `window_from` is fixed when the row is created; today's `oldest` is recomputed from the clock on every page (`backfill-runner.ts:130-136`). A partial unique index on `(org_id, source_id, scope) where state = 'running'` refuses a second concurrent start. Raising the depth of a scope that already has a `done` batch reads only the uncovered part, `[until − new depth, covered)`, where `covered` is the least `window_from` over that scope's `done` batches with `depth_days > 0`. A depth-0 refresh (§5.1) has `window_from = until`, so it never shrinks what counts as covered, and no window is read twice.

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
| `earliest` | timestamptz, nullable | Set at completion: the least `occurredAt` of the batch's mapped events, anchors included; the settle pass starts here (§7.2) |
| `error` | text, nullable | The `AccessLost` reason for a `failed` row |
| `started_at`, `completed_at` | timestamptz | `completed_at` is null until the completion sweep (§3.2) |

**What moves where.** There are no copies: each file moves, then the old one is deleted.

| From | To |
|---|---|
| `sources/slack/backfill/backfill-runner.ts` (loop, page store, erasure retry, sweep) | `src/backfill/backfill-runner.ts` |
| `backfill-runner.ts` (history and replies steps, `threadParents`, `Stamped`) | `sources/slack/backfill/slack-reader.ts`, whose cursor schema is today's `{historyCursor, historyDone, threads, thread, replyCursor}` |
| `sources/slack/backfill/estimate.ts` | `src/backfill/estimate.ts`. It takes `{pageSize, spacing, perDay}` from the reader, and Slack's 300 and 40 assumptions move into the Slack reader |
| `BACKFILL_DEPTHS`, `DEFAULT_BACKFILL_DAYS` (`choice.ts:5-6`) | `src/backfill/depths.ts`. The default becomes per reader: Slack 7 (decided) |
| `sources/slack/store/backfill-repository.ts` | `src/backfill/store/backfill-repository.ts` over `ledger.backfills`. `targets-repository.ts:63`, `:103` switch to it |
| `src/db/tables/slack-backfills.ts` | `src/db/tables/backfills.ts`. The old table definition stays only as long as `slack_backfills` does |
| Tests that name the old runner or table: `tests/intake/slack-backfill.integration.test.ts:8,112,354`, `tests/intake/slack-targets.integration.test.ts:95,147`, `tests/db/journal.integration.test.ts:41` | The same tests with mechanical edits only: the import path, `ledger.backfills`, and `cursor->>'historyCursor'` for the old columns. Their assertions don't change. The journal test's table list also gains `backfills` (4.10) and `source_credentials` (4.12) |
| `SlackBudgetLive` | Stays in `sources/slack/api`. Budgets belong to each provider's client, not to the runner |

**Migration (expand-only, plan phase 9.1).** The move is in two migrations:

- Migration *n* (`CREATE TABLE ledger.backfills`) ships with the code switch. It is purely additive, so it passes `infra/migrations.sh:89-114`. No rows are copied (`INSERT … SELECT` is not on the allowlist). The switch lands before any real org connects, so a staging Slack backfill still running at the switch is restarted by choosing its channel again.
- `slack_backfills` stays, unused, until a later cleanup PR drops it, once no revision that reads it can be live. That drop is listed in `breaking.json` with the reason "unused since migration *n*; no live revision reads it". The guard applies per environment as soon as that environment has any applied ledger migration (`migrate_ledger` in `infra/deploy-server.sh`), so staging may already enforce it; both migrations are written as if it does.

## 4. Window and keys: why backfill never fights live intake

- **`until` is when live capture of that scope began.** For a Slack channel, that is when it was chosen, which is today's backfill start. For a GitHub repo or a Linear team, it is the received time of the first verified live delivery **for that scope** (`repository.full_name`, or the issue's team), counting only deliveries with no batch. A repo webhook's `ping` names its repo, so it covers the repo from the webhook's creation; an organization webhook's `ping` covers every repo the organization has at that moment. Until a scope has one, `backfills.start` refuses with "Waiting for the first webhook delivery for ENG", because a repo or team whose webhook isn't working yet would otherwise leave a gap no reader or webhook covers. Any edit in a quiet Linear team ends the wait. Depth counts back from `until`, so a source connected a month ago and backfilled now reads the month before it was connected, which live capture never saw.
- **Events are filtered by `occurredAt` in the window, plus creation anchors.** Every object a reader touches in the window also yields its creation event at the provider's creation time, even when that is before `window_from`: a PR's or issue's `opened`, a Linear issue's `create`. These keys are stable (`pr:{repo}:{n}:opened`, `issue:{id}:create`), so an anchor that live intake also saw is one logical id. For example, a PR opened 100 days ago and merged 10 days ago, read with depth 30, yields `merged` and its `opened` anchor at day 100, so Slack messages from days 11 to 99 that name `#42` resolve (§7). Slack has no anchors: a channel's subject exists from its first message.
- **Keys.** Wherever an event key is built from a stable provider id or an immutable timestamp, the reader's payload derives the live key, as plan §8 requires ("A GitHub merge read by a backfill and by a live webhook is one logical id"). Where a live key uses a mutable field (GitHub's `updated_at`), the tables below say so. The `until` cut is what keeps those events from being read twice, and replays of the batch reuse its stored pages, so their ids stay stable.
- **No read time in event data, and fixed windows.** Every field an event carries comes from the provider, never from the reader. The read time lives on the delivery (`received_at`) and the batch (`started_at`), never in `data`. No window is read twice (§3.2, Starting), an object whose logical id is already recorded is dropped before it is stored (§3.2, step 2), and snapshot kinds are keyed by their own content or provider timestamp (§5, §6), so a re-read adds nothing even where a provider's current values have changed since.
- **Version bytes.** Live and backfilled bytes can still differ, for example in `sender`, or a title edited later. A live delivery that conflicts with a version backed only by a batch is `held`, and nothing live is lost (plan §8, "Backing, not ownership").
- **Origin.** Backfilled events carry their batch, so the plan §11 origin filter keeps them from triggers. **Work lifecycle events are not origin-filtered** (plan §11), so the work deriver stamps each `avazal.work.*` event with its causing event's `occurredAt`. A history close then lands before every trigger's enable time, and plan §11 admission ("an event from before the trigger was enabled is refused") refuses it. Phase 6 tests this.

## 5. The readers

### 5.1 GitHub (question 2)

**Credential.** **Recommended: a ledger-owned GitHub App, "Avazal Ledger"**, read-only, with its webhook off. Live intake stays on today's webhooks into `/webhooks/in/<sourceId>` (an organization webhook, or one per repo where the repos sit under a user account, as Avazal's do), so no door changes. The App only reads.

| Option | Verdict |
|---|---|
| Reuse the Workspace's GitHub App | No. Plan §14 forbids ledger imports of Workspace code. The Workspace App's consent, webhook URL and permissions belong to the Workspace, and its installation token would couple the two products' rate budgets |
| A token an admin pastes (fine-grained PAT) | No. It is personal, expires, and is scoped to a person rather than the org |
| **Ledger GitHub App** | **Yes.** It has its own installation per org, a 5,000 requests an hour floor (up to 12,500 by repos and users, 15,000 on Enterprise Cloud, from [GitHub's rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)), and least privilege |

Permissions: `metadata`, `contents`, `pull_requests`, `issues`, `checks`, `deployments` (repository, read) and `members` (organization, read, for identity, §6). Avazal's repos sit under the user account `charlietlamb`, not an organization, so for the first org `members` reads nobody, and GitHub identities come from commit and PR authors until the repos move to an organization. The App's id, private key, client id and client secret go in `avazal/ledger/github-app-*` and are read through `Config`: the key signs installation tokens, and the client pair exchanges the callback `code` for the installing user's token.

**Binding an installation to a source.** "Connect" on the GitHub source sends the admin to the App's install URL with a single-use `state`. The App has "Request user authorization during installation" on, so the callback gets a user code. The ledger confirms, with that user's token, that `GET /user/installations` contains the installation id before it binds the id to the source. A bare `installation_id` query parameter is never trusted. The binding is stored in **`ledger.source_credentials`** `(org_id, source_id)`, holding a sealed `credential` (a tagged union: `github_installation { installationId }` or `linear_key { key }`) plus `granted_by` and `granted_at`. It is one table for every reader credential, and Slack keeps `slack_installs`.

**Token.** The client signs a 10-minute App JWT with the private key, exchanges it at `POST /app/installations/{id}/access_tokens` for an installation token (valid one hour), and caches the token until five minutes before it expires.

**API.** GraphQL for the object trees, REST for per-commit files. One query reads 25 PRs (`pullRequests(first: 25, orderBy: UPDATED_AT desc)`) with `reviews(first: 50)`, `comments(first: 50)`, `commits(first: 100)` and `timelineItems(first: 50, itemTypes: [CLOSED_EVENT, REOPENED_EVENT, READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT, RENAMED_TITLE_EVENT, BASE_REF_CHANGED_EVENT])`. GraphQL caps a connection at 100 nodes, so any nested connection with `hasNextPage` is queued in the cursor as `{ pr, connection, after }` and drained by its own small query before the next PR page. The cursor is `{ phase: "pulls" | "issues" | "default" | "deployments" | "codeowners", after, pending[] }`. `checkSuites(first: 10)` is read only for default-branch commits and each PR's last head commit, which keeps the query's node count small. Deployments come from `deployments(first: 50, orderBy: CREATED_AT desc)` with `statuses(first: 20)`, and GraphQL's upper-case states are lower-cased to match live `deployment_status.state`.

**Budget.** GraphQL is charged in points and REST in requests, from separate hourly pools of the same size (5,000 for an installation, scaling as above). The client reads `rateLimit { cost remaining resetAt }` on every query and the `x-ratelimit-*` headers on every REST call, honours `retry-after`, and on a secondary limit backs off exponentially, as GitHub asks. It runs one request at a time per installation, well under the 100-concurrent cap, and spends at most 80% of each pool, so the org's other GitHub apps keep headroom.

**Wrapping, as of the event.** Each node becomes the webhook-shaped body the adapter already decodes (`github-payloads.ts`), with `x-github-event` in the page headers (`github-adapter.ts:36`, `:40`). Wrappers are pure functions in `sources/github/backfill/wrap/*.ts`, one per object, and the mapping code is the existing one. A GraphQL node is **current** state, and the live mapper copies state, head and merge fields straight into data (`pull-request.ts:31-45`), so a wrapper must rebuild the object **as it was at that event**, never copy the end state:

Every PR wrapper, for an event at time *t*, sets each field `pullFields` and the human fields copy (`pull-request.ts:31-45`, `:78-79`) as follows:

- **Rebuilt from the timeline as of *t*:** `state` and `merged` (from the closed, reopened and merge events before *t*); `draft` (walking `ConvertToDraftEvent` and `ReadyForReviewEvent` back from today's `isDraft`); `title` (the `currentTitle` of the last `RenamedTitleEvent` before *t*, else the first one's `previousTitle`, else today's title); `base.ref` (`BaseRefChangedEvent` the same way); and `merge_commit_sha`, `merged_at` and `closed_at`, null before the merge or close, so no merge sha (a join key) reaches an earlier event. `head.ref`, `number` and `user` don't change.
- **`merged` only:** the counts (`commits`, `changed_files`, `additions`, `deletions`) and `head.sha` are the node's, which are true at the merge, because a merged PR takes no more commits. `sender` is `mergedBy`.
- **Not rebuildable, so named:** the page's `x-avazal-current` header lists, as data paths, the body when `lastEditedAt` is set, `labels` and `requestedReviewers` always, and `headSha` and the four counts on every kind but `merged` (where `headSha` is the newest PR commit committed at or before *t*, which a rebase can make wrong). The event still carries them, because the live mapper needs them; the eval's as-of view hides them (§6, §8). The list is at most about 200 characters, inside the 1,000 a header value may hold (`delivery.ts:43`).

| Object read | Wrapped as (`x-github-event`) | Event type | Event key | Same as live? |
|---|---|---|---|---|
| PR created | `pull_request` `opened`, sender = author | `github.pull_request.opened` | `pr:{repo}:{n}:opened` | Yes |
| PR merged | `pull_request` `closed`, `merged: true`, sender = `mergedBy` | `github.pull_request.merged` (verified `merged_as` ref) | `pr:{repo}:{n}:merged:{mergeCommit.oid}` | Yes |
| PR closed unmerged (each `ClosedEvent`) | `pull_request` `closed`, `closed_at = event.createdAt` | `github.pull_request.closed` | `pr:{repo}:{n}:closed:{closed_at}` | Yes |
| PR reopened (`ReopenedEvent`) | `pull_request` `reopened` | `github.pull_request.reopened` | `pr:{repo}:{n}:reopened:{updated_at}`, with `updated_at = event.createdAt` | Not guaranteed (live uses the PR's `updated_at`); the window cut separates them |
| PR ready for review (`ReadyForReviewEvent`) | `pull_request` `ready_for_review` | `github.pull_request.ready` | `pr:{repo}:{n}:ready:{updated_at}`, with `updated_at = event.createdAt` | As for `reopened` |
| Review | `pull_request_review` `submitted` | `github.review.{state}` | `review:{repo}:{n}:{databaseId}` | Yes |
| Issue or PR comment | `issue_comment` `created` | `github.comment.created` | `comment:{repo}:{databaseId}` | Yes. Inline review comments stay ignored (plan §11) |
| Issue created | `issues` `opened` | `github.issue.opened` | `issue:{repo}:{n}:opened` | Yes |
| Issue closed (`ClosedEvent`) | `issues` `closed` | `github.issue.closed` | `issue:{repo}:{n}:closed:{closed_at}` | **After a fix:** `issue.ts:22` keys every non-opened action on `updated_at`, and `:28-30` stamps them with it. The reader PR keys and stamps `closed` on `closed_at`, for live and backfill alike, which matches PRs (`pull-request.ts:19`, `:26`) and is behaviour-neutral before launch |
| Issue reopened (`ReopenedEvent`) | `issues` `reopened`, `updated_at = event.createdAt` | `github.issue.reopened` | `issue:{repo}:{n}:reopened:{updated_at}` | Not guaranteed, as for PR `reopened`. Read so that an issue closed and reopened isn't left closed |
| Commit on the default branch, and on each same-repo PR head branch | `push`, one commit each, `ref = refs/heads/{branch}`, sender = the commit author's user, and `added`, `modified` and `removed` from REST `GET /repos/{repo}/commits/{oid}` (a rename is the old path removed and the new one added) | `github.commit.pushed` | `commit:{repo}:{branch}:{oid}` | Yes, including the file lists the live push mapper already keeps (`push.ts:33-35`). Head-branch commits feed the "PR open on that branch at commit time" join (plan §5.1). A fork PR's commits (`isCrossRepository`) are skipped: GitHub sends the base repo no push for them, and their branch isn't in this repo |
| Check suite (`Commit.checkSuites`, completed) | `check_suite` `completed` | `github.check_suite.completed` | `check_suite:{repo}:{databaseId}:completed` | Yes |
| Deployment, and each status | `deployment`, `deployment_status` | `github.deployment.{state}` (`ships` ref) | `deployment:{repo}:{id}:{state}` | Yes |
| **CODEOWNERS version** (new, reader only) | `avazal-codeowners` | `github.codeowners.changed` | `codeowners:{repo}:{blobOid}` | No live counterpart. Subject `github:{repo}/codeowners` |
| **Org member** (new, reader only) | `avazal-member` | `github.member.observed` | `member:{databaseId}:{updatedAt}` | No live counterpart. Subject `identity:github:{databaseId}` |

Issues follow the PR rules: each wrapper rebuilds `state` and `closed_at` from the closed and reopened events before *t* and `title` from its renames, and names an edited body and `labels` in `x-avazal-current` (`issue.ts:33-43`). The two reader-only kinds get their own mappers in `MAPPERS` (`github-adapter.ts:21-30`) under `avazal-` event names, which GitHub never sends (its own `member` event is about collaborators), so a live delivery can't reach them.

**Live kinds the reader skips.** PR `edited` and `review_requested` (keyed `{kind}:{updated_at}`, `pull-request.ts:29`) and `pushed` (`synchronize`, keyed `pushed:{head.sha}`, `:28`), for which the head-branch commit events stand in; issue `labeled` and `assigned` (`issue.ts:22`). They carry no lifecycle state the work deriver needs, and assignment comes from Linear. Each can be added later as a wrapper alone.

**Files, diff summary and CODEOWNERS (Charlie's data asks).**

This design **captures** the data; assembling it per PR is a plain query over stored events, not linker work, and belongs to the later feature that shows it (the judge's evidence card in 5b, or a "who works where" view), so no such read is added here.

- **Files touched.** A PR's files are the union of `added`, `modified` and `removed` over the commit events with the PR's `data.repo` and `data.branch = data.headRef`, between its `opened` and its merge or close. Live pushes already carry those lists (`push.ts:33-35`) and backfilled commits now carry them too, so live and backfilled PRs have the same file data with no new event kind. Paths are capped per commit as live (`MAX_FILES`). Fork PRs have none (above).
- **Diff summary.** The `merged` event's `additions`, `deletions` and `changedFiles`, true at the merge, plus the top-level directories its files touch, computed when queried. It is never model-written, so it needs no disclosure (plan §6.6), and no patch text is stored.
- **CODEOWNERS.** One `github.codeowners.changed` event per CODEOWNERS version on the default branch: the version in force at `window_from` (stamped with the commit that made it), and each change in the window, from `history(path:)` on `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS` in GitHub's order. Its data holds the parsed rules (`pattern → owners`, capped at 500), and its `occurredAt` is that commit's `committedDate`. A live push that changes CODEOWNERS shows in that push's `modified`, and the new rules arrive with the next **refresh**: a depth-0 batch, which reads no history and only the snapshot kinds (CODEOWNERS, members, Slack and Linear profiles, channel descriptions). Snapshot keys are content or provider timestamps, so an unchanged refresh adds nothing. The Avazal repo has no CODEOWNERS file today, so for the first org "who works where" comes from commit file lists until one is added.

**Depth.** The picker offers 0, 7, 30 or 90 days, with a **proposed default of 30** (a decision, §10), because the cost is small.

**Estimate for Avazal (I).** PR #155 was opened on 2026-11-04 and the newest number is #1310, so about 1,150 PRs and issues in 31 days, 564 of them PRs in the last 7. 90 days covers the whole repo. At 25 PRs a query, 30 days is about 50 tree queries plus about 50 for drained connections, issues and deployments: roughly 100 queries, far inside the GraphQL pool. The REST file reads are one per commit, about 3,000 to 4,000 for 30 days, so at 80% of a 5,000-request pool they take about an hour, which sets the wall time. It yields about 10,000 events (about 8 per PR or issue). The estimate shown before confirming comes from one `search` count query per repo (`is:pr updated:>=from`), times the measured events per object. That count includes PRs updated after `until`, which the newest-first walk pages through for their in-window events, so a backfill started long after connecting is estimated, and costs, more.

### 5.2 Slack (question 4)

**What changes when it is generalised.**

1. The history and replies logic moves into `slack-reader.ts`, as above, with no behaviour change.
2. Both calls gain `latest = window_until` (`conversations.history` and `conversations.replies` both accept `oldest` and `latest`), so the window is bounded at both ends, not only by `oldest` (`backfill-runner.ts:136`), and a reply posted after the channel was chosen is left to live intake, as plan §8 requires.
3. The progress row moves to `backfills`.
4. Two data asks from Charlie:
   - **Topic and purpose.** `ChannelRecord` (`stored-slack.ts:6`) gains an **optional** `purpose` beside `topic`, so stored deliveries without it still decode. The `channel_topic` and `channel_purpose` subtype messages, in the history window and live, map to `slack.channel.described` at their own `ts` (key `{channel}:described:{ts}`, subject the channel). For the description in force before the window, the reader reads `conversations.info` and, only when `topic.last_set` or `purpose.last_set` is before `window_from`, emits one `slack.channel.described` stamped at that `last_set` (key `{channel}:described:{last_set}`). Both are provider times, so the topic history is point in time (§6) and a re-read gives the same bytes.
   - **Which repo or team the channel maps to.** The channel picker gains an optional "Maps to" choice: repos from the GitHub source and teams from the Linear source. It is stored as `source_targets.maps_to text[]` (an additive column) and appended on `avazal.source.target_mapped` with who set it and when. It is **data only, with no refs**: `about` would cluster and merge work, so the linker's existing `usual` signal may read it later. Nothing in the linker changes now.

**Limits, unchanged.** At Tier 1 a backfill gets 15 messages per call, one call a minute per method per workspace, and `Retry-After` is honoured. That is at most 900 top-level posts an hour, and one thread a minute, shared by every channel of the install (`slack-budget.ts:63-79`, keyed per source and method). The worked example in plan §8 still holds: 7 days of a channel with 300 posts and 40 threads a day takes about 5 hours.

**Avazal's own workspace.** Slack's change keeps the old limits for internal customer-built apps only ([change][sl-rate], [clarification][sl-rate-faq]). The production "Avazal Ledger" app has public distribution on (phase 4, manual step 2), so it is most likely a commercially distributed, non-Marketplace app, and gets Tier 1 even in Avazal's own workspace. This is still unconfirmed (plan §18.3, S1). **Keep `SLACK_TIER=tier1`.** S1 records the observed limit from the first real backfill: the gap between calls before a `429`, and the page size returned. `tier3` is set only if that receipt shows the old limits.

**Depth.** None, 7 (the default, decided), 30 or 90. At Tier 1, 90 days of a busy channel takes days (I: 90 × 40 threads at one a minute is 60 hours), and the picker's estimate says so before confirming.

**Identity data.** The reader reads `users.list` once per batch (Tier 2) and emits `slack.user.observed` per user, keyed `user:{team}:{id}:{updated}`, stamped at `updated`, with subject `identity:slack:{team}:{id}`. Its data holds the display name and real name, plus the sealed email only when `is_email_confirmed` is true (the rule `slack-actors` already uses).

**Parents.** A backfilled parent's `reply_count` (mapped to `data.replyCount`, `message-mapping.ts:59`) is its count at read time, and a message with `edited` carries its edited text (`:129-136`). A Slack page holds many messages, so these are fixed eval rules rather than a page header (§6).

**Missed by design.** A thread whose parent is older than `window_from` but whose replies fall in the window is not read, because `conversations.history` returns only parents in the window. That is today's behaviour, and it's listed in §11.

### 5.3 Linear (question 3)

**Recommendation: pull a minimal Linear source forward from phase 11.6 into phase 4 (4.13).** Without Linear, the eval has no tickets, its best silver labels (Linear's GitHub attachments) are missing, and "has ENG-42 shipped?" can't be answered for Avazal. This changes Charlie's recorded "Linear comes after launch", so it is listed as a decision (§10). If he declines, 4.13 stays as 11.6, and the eval in §8 runs on GitHub and Slack only.

**Kind and verifier.** A new `linear` kind. Its adapter is the generic mapping engine with Linear's scheme and the preset as data:

- **Scheme** (`intake/schemes/linear.ts`, a pure function like the others). It verifies `Linear-Signature`, a hex HMAC-SHA256 of the raw body, in constant time against the source's secrets (two-secret rotation as today). The delivery key is the `Linear-Delivery` UUID, deduped for 7 days. **Freshness starts as signature plus delivery-id dedupe**, as GitHub's is. Linear recommends refusing a `webhookTimestamp` (a body field, in milliseconds) more than 60 seconds old ([webhooks](https://linear.app/developers/webhooks)), but it retries after 1 minute, 1 hour and 6 hours, and whether a retry carries a fresh stamp is undocumented; a retry that resends the same body would be refused by that rule every time. The LIN1 receipt (plan §17) records what a retry carries, and the 60-second rule is added only if retries are fresh.
- **Preset** (`sources/presets/linear.ts`, the file 11.6 already names). It is a list of `Mapping`s. The generic `Mapping` (`generic/mapping.ts:11-24`) gains one optional field, `when: { path, equals | exists }`, and the generic adapter, which today applies the one mapping on the source (`generic-adapter.ts:103-110`), emits one event for **every** mapping whose `when` matches. So an `Issue` `update` that changes state and assignee together yields both events, and presets stay data rather than a `switch` (plan phase 4 rules). Refs are **not** added to `Mapping`, and attachments are data (below).

| Linear object | Webhook (`type`, `action`) | Event type | Subject | Event key |
|---|---|---|---|---|
| Issue created | `Issue`, `create` | `linear.issue.created` | `linear:{identifier}` | `issue:{id}:create` |
| Issue state changed | `Issue`, `update` with `updatedFrom.stateId` | `linear.issue.state_changed` (`data.state`, `data.stateType`) | `linear:{identifier}` | `issue:{id}:state:{stateId}:{updatedAt}` (from `IssueHistory.createdAt` on backfill; not guaranteed equal, so the window cut separates them) |
| Issue assigned | `Issue`, `update` with `updatedFrom.assigneeId` | `linear.issue.assigned` | `linear:{identifier}` | `issue:{id}:assignee:{assigneeId}:{updatedAt}` (same caveat) |
| Comment | `Comment`, `create` | `linear.comment.created` | `linear:{issue.identifier}` | `comment:{id}` |
| Attachment | `Attachment`, `create` | `linear.issue.attachment_added` (`data.url`, `data.sourceType`, `data.creator`) | `linear:{issue.identifier}` | `attachment:{id}` |
| User (identity) | `User`, `create` or `update`, and the reader's `users` query | `linear.user.observed` (display name, sealed email), stamped at `updatedAt` | `identity:linear:{id}`, never `linear:*`, which the ticket role claims (`links/model/seed.ts:141`) | `user:{id}:{updatedAt}` |

The backfill wrappers rebuild each issue as of the event, as GitHub's do (§5.1): a `create` carries the first state and assignee from the earliest `IssueHistory` entry and the first title from its `fromTitle`, and a description edited since is named in `x-avazal-current`. Every issue touched in the window yields its `create` anchor (§4).

**Attachments stay data in this design, not refs and not a join rule.** Plan §4.1 says a Linear attachment may *later* be `verified`, and 11.6 said writer refs. Both need a trust decision and a link-model change, and Charlie's steer for this item is no linker changes. As data, the linker still sees the URL through the existing `url` pattern (exact scope, `resolve.ts:61-67`) as a cue, and the eval gets a label the linker did not write (§8). Trusting attachments stays an open item for the link model.

**Not mapped in v1.** Issue relations (`blocks`, `duplicate`) and parents: the webhook carries their UUIDs, and the generic mapping can't turn a UUID into an `identifier` subject. The reader could, but mapping them in the reader alone would make live and backfill disagree. **Identifier changes:** moving an issue to another team changes `ENG-12` to `OPS-4`. The subject follows the current identifier, `data.linearId` keeps the UUID, and the old key in old Slack text no longer resolves. This is a known gap (§11).

**Reader** (`sources/linear/backfill/linear-reader.ts`). It uses GraphQL `issues(filter: { updatedAt: { gte: from } }, orderBy: updatedAt)` with nested `history` (state and assignee changes), `comments` and `attachments`, and wraps each into the webhook shape above. One batch covers each team. With a read-only API key the limits are 2,500 requests and 3,000,000 complexity points an hour, at most 10,000 points per query ([rate limiting](https://linear.app/developers/rate-limiting)); the client reads the `X-RateLimit-*` and `X-Complexity` headers. Avazal's volume is small (I: a few hundred issues in 90 days, which is tens of queries).

**Credential.** For the first org, an admin creates the webhook in Linear settings with the source's signing secret, and pastes a **read-only API key** through `sources.credentials.set { sourceId, linearKey }` (admins, `ledger:write`), which checks it with one `viewer` query and seals it in `source_credentials` (`linear_key`). The key is write-only: no operation returns it. An OAuth app ("Avazal Ledger" for Linear, 5,000 requests an hour, with app webhooks routed by `organizationId`) is the multi-org path, and is a decision (§10).

## 6. Data asks that cut across sources

**Point in time: nothing may leak the answer (Charlie, item 4).** Every reader stamps an event's `occurredAt` with the time the fact became true, from the provider's own timestamps, never the read time; snapshots use the provider's own `updated`, `updatedAt`, `last_set` or commit time. Wrappers rebuild each object as of its event (§5.1, §5.3). What a provider can't give as of the event is recorded **outside** the event, so its bytes stay stable (§4):

- GitHub and Linear: a page is one event, so the wrapper names those data paths in the page's `x-avazal-current` header, stored with the delivery and ignored by adapters. Examples: a PR or issue body edited since, the head sha on `opened`, and PR counts before the merge.
- Slack: a page holds many messages, so two fixed rules cover it: a backfilled message with `edited` has end-state `text`, and a backfilled parent has end-state `replyCount`.

Two consumers use this. The eval's as-of view, run in place, joins each backfilled event to its delivery (`delivery_events`) and hides those paths whenever it judges the event as of a time before the delivery's `received_at` (§8). The linker's own key resolution is already as of event time (`resolve.ts:56-62`). Neither needs a linker change.

**New fields are owner-authored in the link model.** `links/extract/fields.ts:30` scans every data string that its role doesn't declare `owner`, so file paths, CODEOWNERS patterns and channel topics would otherwise become spurious mentions. The seed (`links/model/seed.ts`), which is model data, declares them:

- 4.10: `data.topic` and `data.purpose` as `owner` on the `message` role (`slack:*`, `:164-171`).
- 4.12: `data.added`, `data.modified` and `data.removed` as `owner` on the `commit` role (`:149-155`), which today owns only `sha`, `repo` and `branch`, so live push file paths are scanned for mentions already; and a new non-anchor `profile` role for `identity:* | github:*/codeowners` whose fields are all `owner`, which makes the seed's roles seven (plan 4b.1 built six).
- 4.13: `data.linearId` (a UUID, which the `commit-sha` pattern could match), `data.stateType`, `data.creator` and `data.sourceType` as `owner` on the `ticket` role (`:140-147`). `data.url` stays scanned on purpose: an attachment's URL is the cue §5.3 relies on.

The PR that adds each event kind owns its seed lines, and [link-model](link-model.md)'s role table gains `profile` in 4.12. Declaring a field `owner` changes what the existing engine reads, not its code.

**Cross-tool identity (item 3).** The readers emit `slack.user.observed`, `github.member.observed` and `linear.user.observed` under `identity:*` subjects. Each reader PR (4.10, 4.12, 4.13) writes them into the existing `identity_log` through `links/store/identity-repository.ts`, under plan §9's rules as they stand, with no new table or rule. A row's `actor` is the key events already carry, so the join needs nothing new: `slack:user:<teamId>:<userId>` (plan §9), `github:user:<login>` (`actorKey`, `drafted.ts:44`), and `linear:user:<id>` (the preset's `actor` template). A GitHub login rename shows as a new `github.member.observed` for the same `databaseId` with the new login, which adds a verified row for the new actor key to the same person; old events keep the old key, which stays mapped. Where `members` reads nobody (Avazal today), the reader emits `github.member.observed` for each PR, review, comment and commit author it sees instead.

- **Verified, applied automatically**: a member's linked GitHub or Slack account (plan §9), or a Slack email with `is_email_confirmed` that exactly matches a member's verified email.
- **Suggestion** for an admin in Settings → People, with its evidence: a Linear email that matches a member's verified email (Linear doesn't say the email was confirmed), Slack ↔ Linear email agreement with no member, and any display-name match. A GitHub App sees logins, not emails, so a GitHub login joins a person only through a linked account or a confirmed suggestion.

So Slack user, GitHub login and Linear user resolve to one person through the identity path that already exists.

## 7. Ordering across sources and linker load (question 5)

### 7.1 The problem, from the code

`resolveTarget` resolves a `keyspace`- or `repo`-scoped key only to a subject already first seen at or before the event's `occurredAt` (`resolve.ts:50-68`, called with `millisOf(event)` at `:83`). An unresolved key writes **nothing**: there is no pending row, edge or job. Take Slack messages backfilled (or live for a week) that mention `ENG-12`, before Linear's `ENG-12` is imported. They were extracted while `ENG-12` was unseen, so they produced no `mentions` and no cue, and nothing records that they tried.

**Do incremental link jobs re-link them? No.** `markDirty` (`mark-dirty.ts:65`, #1309) queues judge jobs for thread roots. It never re-runs stages 1 and 2, nothing calls it yet, and a referrer that wrote no row can't be found by any index.

The live order is not the problem. A key created after a message that names it is correctly a dangling reference (plan §5.1: "A key resolves only to a subject already seen in the org before the source was written", which removed the dangling branch-key links in #1240's confirm set). Only history arriving out of order, which is backfill, breaks the rule.

A second failure is depth. If `firstSeen` came only from in-window events, a PR opened 100 days ago and merged 10 days ago, read at 30 days, would be first seen at its merge, and Slack messages from days 11 to 99 naming `#42` would never resolve. The creation anchors (§4) close this: the PR is first seen at its real creation, whatever the depth.

### 7.2 Fix: one settle pass per completed batch (a requirement on 4b.2, which isn't built)

- **`firstSeen` is the minimum `occurredAt` of the subject's current, visible events**, anchors included. It is not first seq or arrival, so it is the same whatever order the sources were imported in.
- **On `avazal.batch.completed { window, earliest }`,** the linker re-runs stages 1 and 2 over every visible event in the org with `occurredAt ≥ earliest`, and marks the roots it touched dirty. Every referrer a `keyspace`- or `repo`-scoped key could unlock lies in that range, because such a key resolves only to a target first seen at or before the referrer, and the batch adds only subjects first seen at or after `earliest`. An `exact`-scoped key (a full URL, `owner/repo#42`) resolves to a target seen at any time (`resolve.ts:61-66`), so a referrer before `earliest` can name one of the batch's subjects too; the pass also re-runs every older visible event whose text contains the exact form of a subject the batch first saw, found through 4b.2's lexical index. The result then doesn't depend on import order for either scope. Re-running is idempotent: a link equal to the key's latest row is skipped (invariant 2), so already-resolved links log nothing.
- **Cost (I).** An anchor can pull `earliest` back before the window, but the org holds only backfilled windows, anchors and live events, so the range is bounded by what the org has. 90 days at about 1,000 events a day is 90,000 events; at the linker's 95 µs per event in memory (plan §5.1) that is about 9 s of extraction, plus reading the events. It runs once per batch, off the tail, as a link job keyed `settle:<batch>`.
- **Rejected alternatives.**
  - *Hold linking until every chosen backfill settles.* This stalls live linking for days on a Tier 1 Slack backfill, and still misses a source connected later.
  - *A table of unresolved references.* It needs a new table and a lookup on every first-seen subject, to fix a case that only backfill causes.

Without this, a backfill ordered "Slack, then Linear" silently loses every Slack → Linear key mention in the window. This is the first test in 4b.2's list (§9).

### 7.3 Linker backlog under bulk backfill

Plan §7.2's throughput note is that one hot org saturates at about 3.6k events a second, and the batched linker then writes 1.0–1.8k link rows a second, so it lags under bulk load. Backfill volumes sit far below that (I):

- Slack at Tier 1 is at most about 900 posts an hour.
- GitHub is about 10,000 events for Avazal's 30 days, spread over the minutes the reader takes.
- Linear is a few thousand events.

The risk is bursts, not sustained load, and three things bound them:

1. The runner's backpressure (§3.2, step 5): a batch pauses at 200 pending deliveries, which is at most 3,000 Slack messages or 200 GitHub or Linear events.
2. The linker's one batch per catch-up (plan §7.2).
3. The judge stage, once 5b is on, is confined to open or closing work items (plan §5.1), so mostly-closed history is barely judged, and the $10 per org per day safeguard caps spend.

The phase 9 load test adds one backfill-shaped run: 100,000 events through the runner with ingest live, measuring linker lag and its recovery time.

## 8. Testing uses (question 6)

### 8.1 Mapping and replay regression

- **In the repo's tests, synthetic only.** Hand-written fixtures in the shape of each provider's documentation. The key test is that a wrapped GraphQL node and the matching live webhook fixture map to **the same logical id** for every row marked "Yes" in §5.1, and that both map to the same normalised event apart from the fields that legitimately differ (`sender`, and the paths in `x-avazal-current`). No real payload enters the repo: Avazal's repo is private, and Slack's terms forbid bulk export (plan §8).
- **On real data, in place: `backfills.replay { batchId, dryRun }`.** Today's re-normalisation is source-wide and only for mappable sources: `remap` copies every delivery of the source (`intake/store/remap-repository.ts:28-33`), and `github` and `slack` are `mappable: false` (`api/sources/sources-handlers.ts:84`). So 4.10 adds a batch filter to that same `replay` statement (one statement, not a copy), and 4.11 exposes it. With `dryRun`, it maps the batch's stored deliveries in memory with the adapter in the running build and writes nothing, returning **counts only**, per event type: same version, new version, new id, unpaired old id, and mapping failures. Without it, it writes a replay batch that supersedes the old one (plan §8). Once an adapter or preset change reaches staging, its dry-run counts against the Avazal batches there are recorded in the PR before it is deployed to production, and any "new id" or "mapping failures" count needs an explanation first.

### 8.2 Real-data linking eval on Charlie's org (only with his yes, §10)

**Silver labels, free.** Each label has a source tag, and scores are reported per tag:

| Label | Where it comes from | Kind |
|---|---|---|
| `attachment` | Linear attachments whose `sourceType` is GitHub and whose creator is the integration: issue ↔ PR | Structural, set by the system of record |
| `closing` | `Fixes ENG-12` or `Closes #42` in a PR title or body, and Linear branch names (`charlie/eng-12-…`) | Writer intent |
| `writer-ref` | Envelope refs (`asserted`) and the verified provider refs (`merged_as`, `ships`, `replies_to`) | Recorded |
| `url-paste` | A Slack message that pasted a PR or Linear URL | Writer intent |
| `human` | Confirm or reject on dashboard suggestions (`links.decide`, phase 8) | Human, in context (plan §5.3, Labels) |

**Strip, then measure** (as #1217 measured the 100k fixture "with refs stripped", plan §5.1). For each label, the eval builds an as-of view that removes that label's own evidence: the attachment row, the closing phrase or key span, the ref, or the pasted URL. It also hides every end-state path of a backfilled event (§6) whenever that event is judged as of a time before it was read. It then runs the linker version under test and measures whether the pair is recovered. Masked examples are scored apart from natural ones and never stand in for them ([linking-data](linking-data.md) Flow B).

**Splits.** Charlie picks a **time cut** *T* (proposed: the last 14 days of the first 90-day backfill). Events at or after *T* are the TEST split, sealed by a committed hash of their event ids and labels, computed in place. Development uses only events before *T*. The split is opened once, with a frozen linker version and link model, and a second opening needs a new window. This is a **new** split for real data. It never touches the existing sealed v2 TEST split, and never sets `LEDGER_OPEN_CONFIRM`.

**Hard rules.**

- It runs in place, inside the ledger environment, as the ledger runtime, reading through `visible(viewer)`.
- It outputs metrics only: counts, rates and Wilson intervals per label source, event type and rule, with any cell under 10 suppressed. It emits no text, ids or per-event results.
- Nothing leaves the ledger: no bulk export of Slack text (plan §8), no Jev or live judge on real data before the 5b privacy gate (only the fake judge, or none), no Autumn data, and no public corpora.
- Charlie's own confirms and rejects count as labels only in a window he labelled without seeing the eval's scores. He is both labeller and builder, so that bias is reported.

**Where it runs.** Recommended: an operator-only operation `evals.run` on the ledger API, with an `operate` scope that only operator keys carry and no org key. It enqueues the eval as a leased job in the service and returns its metrics schema, which has no field for text or ids, so metrics-only holds by construction. The alternative is a one-off container from the same image under the runtime role, which needs a console step for every run. This is a decision (§10).

## 9. Operator UX, API and build order (question 7)

**API** (plan §10). Nine operations, scope `ledger:write`, admins only:

- `backfills.estimate { sourceId, scope?, days }`
- `backfills.start { sourceId, scope?, days }`, refused with a reason while a batch of that scope is running, or, for GitHub and Linear, before the first live delivery (§4). `days: 0` is a refresh (§5.1); choosing a Slack channel with no depth still starts nothing, as today (`slack-targets.ts:297`).
- `backfills.list { sourceId }` returns state, window, progress, pages, items and error.
- `backfills.cancel { batchId }` sets `stopped`. What was stored stays.
- `backfills.quarantine { batchId }` and `backfills.reactivate { batchId }` call `quarantineBatch` and `reactivateBatch` (`batch-change.ts:146-154`).
- `backfills.replay { batchId, dryRun }` (§8.1).
- `sources.github.connect { sourceId }` returns the App's install URL with a single-use `state`; the callback binds the installation (§5.1).
- `sources.credentials.set { sourceId, linearKey }` seals a Linear key (§5.3).

Slack keeps choosing depth per channel in `sources.slack.channels.set`, which calls `backfills.start` internally and now takes the optional `mapsTo`; its progress comes from `backfills.list`.

**Dashboard** (phase 8.6, Sources). Each source row shows one depth picker (0, 7, 30 or 90; Slack per channel) with the estimate before confirming. While it runs it shows progress ("12 of 30 days, 4,200 events", or "18 of 40 threads" in Slack's replies phase) and Cancel. When done it offers Roll back (quarantine) and Restore. A `failed` row shows its reason ("Access lost: the GitHub App was uninstalled"). The GitHub row has Connect, the Linear row a key field, and the Slack picker the optional "Maps to". 8.6 already owns the Slack picker with depth, estimate and progress (plan §16), so these controls join it there, on the Sources board first (plan §15), with light and dark screenshots.

**First org (Charlie, Avazal).** The ledger CLI generated from the catalog (5.3) calls the same operations with an admin key, so there is no separate script. GitHub needs one browser step: `connect` prints the install URL, and the installation binds when Charlie finishes it in the browser. Before that, he adds a webhook with the source's secret on each Avazal repo (they sit under a user account, which has no organization webhooks), and each repo's `ping` sets its `until`. The last line is Linear's key, if 4.13 lands.

```sh
ledger sources create --kind github --name Avazal
ledger sources github connect --source src_…
ledger backfills estimate --source src_… --days 30
ledger backfills start --source src_… --days 30
ledger backfills list --source src_…
ledger sources credentials set --source src_… --linear-key lin_api_…
```

Run order for Avazal: GitHub, then Linear, then Slack. Any order gives the same links, because of the anchors (§4) and the settle pass (§7.2); this order only means fewer keys to re-resolve.

**PRs.** Each cites plan §8, §16 and this doc.

| PR | Owns | Contents | Depends on |
|---|---|---|---|
| 4.10 | `packages/ledger/src/backfill/*` (new), `sources/slack/backfill/*`, `sources/slack/store/{backfill-repository,targets-repository}.ts`, `src/db/tables/backfills.ts`, `intake/store/remap-repository.ts` (batch filter), `intake/versions/{batch-control,batch-change}.ts` (`completed`), the Slack lines of `links/model/seed.ts`, the tests in §3.3, `drizzle-ledger/00nn_backfills.sql` (`backfills` and `source_targets.maps_to`) | The runner, the `Reader` port and registry, `depths.ts`, the generic estimate, `ledger.backfills`, `avazal.batch.completed { window, earliest }`, the batch-scoped replay and its dry run, and the Slack reader: `latest` on both calls, topic and purpose, and `users.list` into `identity_log`. Deletes the Slack-specific runner and estimate | 4.9 |
| 4.11 | `packages/ledger/src/api/backfills/*`, `sources.slack.channels.set` (`mapsTo`) | The seven `backfills.*` operations; no UI | 4.10 |
| 4.12 | `sources/github/{api,backfill}/*`, `sources/github/{codeowners,member}.ts`, `github-adapter.ts` (`MAPPERS`), `github/issue.ts`, the GitHub lines of `seed.ts`, `drizzle-ledger/00nn_source_credentials.sql`, `sources.github.connect` and its callback in `apps/ledger-api` | The App binding and token, the GraphQL and REST client with its budget, the as-of wrappers and anchors, commit files, CODEOWNERS versions, members into `identity_log`, and the issue `closed` key and time on `closed_at` | 4.10 |
| 4.13 | `intake/schemes/linear.ts`, `sources/generic/{mapping,generic-adapter}.ts` (`when`, every match), `sources/source-adapters.ts`, `sources/source-kind.ts` and the source record schema, `sources/presets/linear.ts`, `sources/linear/*`, `sources.credentials.set` | The Linear scheme, kind, preset and reader, and users into `identity_log`. Replaces 11.6 if Charlie agrees (§10) | 4.10, 4.12 (`source_credentials`) |
| 8.6 (addition) | 8.6's own files | The dashboard controls above | 4.11, 4.12, 4.13 |
| 4b.2 (requirement) | `packages/ledger/src/links/*` (4b.2's own files) | `firstSeen` by `occurredAt` with anchors, and the settle pass on `avazal.batch.completed` (§7.2). No change to existing linker code | 4b.2 |
| 4b.6 | `packages/ledger/eval/real/*`, `evals.run` | Silver labels, strip-then-measure, the as-of view, the time-cut split and the metrics-only output (§8.2). It runs on real data only once the ledger is deployed with Avazal connected | 4b.5, 4.10, 4.12, Charlie's yes |

**Tests (plan §17 style).**

- [ ] 4.10: the Slack backfill suite (`tests/intake/slack-backfill.integration.test.ts`: newest first, a 40-reply thread over three pages, `Retry-After`, resume after a kill, live dedupe, quarantine keeps live visible, a stale generation dropped) passes after only the mechanical edits in §3.3, with its assertions unchanged, as the proof of no behaviour change. A fake reader drives backpressure (200 pending), `failed` on `AccessLost`, cancel, a `dropped` page that leaves the cursor where it was, a second concurrent start refused, a deeper restart that reads only the uncovered window (also after a depth-0 refresh), a re-run that stores nothing new, an item whose logical id already has a visible version not stored, and one `avazal.batch.completed` per batch, appended only once none of its deliveries is pending, whose `earliest` is the least mapped `occurredAt`, anchors included. Neither Slack call is made without `latest = window_until`. A stored channel record without `purpose` still decodes, and the description snapshot is written only when `last_set` is before the window. `backfills.replay` with `dryRun` on an unchanged adapter reports only "same version" and writes nothing, and without it copies only that batch's deliveries.
- [ ] 4.12: for each "Yes" row in §5.1, a wrapped GraphQL fixture and the matching webhook fixture map to the same logical id, and a wrapped commit carries the same file lists as the push fixture. A backfilled `opened` of a merged PR has `state: "open"` and no merge sha, its draft, title and base as they were at creation, and a header naming the counts, `headSha`, labels and requested reviewers. An issue closed and reopened in the window ends open. A fork PR's commits are not read. A repo with no live delivery yet refuses a start, while another repo of the same source can start. A PR opened before the window yields its `opened` anchor. A live merge after a backfilled open of the same PR gives two events, with no conflict. The issue `closed` key and time are the same live and backfilled. The budget is tested under `TestClock`: a spent pool waits for its reset, `retry-after` is honoured, a secondary limit backs off exponentially, spend stays at or under 80%, and a token is minted again before it expires. An installation bind with a forged `installation_id` and no matching user installation is refused. A refresh with unchanged CODEOWNERS and members adds nothing.
- [ ] 4.13: Linear vectors for a tampered byte and a replayed `Linear-Delivery`, both refused. An `Issue` update that changes state and assignee yields two events, and a delivery that matches no mapping lands as `linear.received`. A backfilled comment and the same live comment are one logical id. A user's subject is `identity:linear:*`, which the ticket role doesn't claim.
- [ ] 4b.2: imports in the order "Slack messages naming `ENG-12`, then Linear `ENG-12`" and "Linear, then Slack" give the same links after the settle pass. A PR opened before the window resolves mentions inside it through its anchor. An older message naming a later-imported PR by full URL resolves after the settle pass. Re-running the settle pass logs no rows. A key created after the message that names it stays unresolved.
- [ ] 6: a backfilled ticket close fires no trigger enabled before the backfill (admission, by the lifecycle event's `occurredAt`).
- [ ] 4b.6: the eval's output schema rejects any string field outside label and type names, and suppresses cells under 10. The as-of view hides the paths in `x-avazal-current` and the two Slack end-state fields whenever it judges an event as of a time before it was read.

**Exit gate additions** (phase 4, on staging):

- The Avazal GitHub repo backfills 30 days through the App, with live and backfilled merges deduped.
- A Linear workspace records an issue, a state change, a comment and a GitHub attachment, live and backfilled. This is the **LIN1** receipt, which also records retry timestamps.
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
| Linear retries could be refused by a 60-second freshness rule | The scheme starts without it (signature plus delivery-id dedupe); the LIN1 receipt decides whether it is added |
| A Linear identifier change (`ENG-12` to `OPS-4`) orphans old mentions | `data.linearId` keeps the UUID. Aliasing identifiers is link-model work, not done here |
| Slack Tier 1 makes 30- and 90-day backfills take days | The estimate is shown before confirming, and the 7-day default. Marketplace listing (C1) restores Tier 3 |
| The settle pass re-reads from the batch's earliest event, which an old anchor can pull far back | It runs once per batch, is bounded by what the org holds, and is idempotent; the phase 9 backfill load run measures it |
| Silver labels are biased toward identifier-bearing links | Scores are reported per label source; human and natural labels are scored apart; masked never stands in for natural |
| An edited PR, issue or Linear body can't be rebuilt as it was | Its path is named in `x-avazal-current` and hidden by the eval's as-of view; the event itself keeps the end state the live mapper needs |
| A CODEOWNERS change or a profile change between refreshes is not read live | The change shows in the push's file list; the rules arrive with the next refresh (a depth-0 batch), which adds nothing when unchanged |
| A Slack thread whose parent predates the window is not read | Today's behaviour; a deeper depth reads it |
| Fork PRs have no commit events, so no file list | GitHub sends the base repo no push for them; their `merged` counts still give the diff summary. Reading their commits through `refs/pull/{n}/head` can be added as a wrapper alone if forks matter to an org |
| GitHub file lists cost one REST call per commit | About an hour for Avazal's 30 days at 80% of the pool; the estimate shows it |

[sl-rate]: https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps
[sl-rate-faq]: https://docs.slack.dev/changelog/2025/06/03/rate-limits-clarity
