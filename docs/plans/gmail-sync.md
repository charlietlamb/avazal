# Gmail sync engine plan

Avazal users connect Gmail and see their inbox update within seconds of mail arriving. This plan builds that engine. Every Gmail change becomes an event in Postgres that the app, AI triage, and later lifecycle marketing consume. The rule the program enforces is that Gmail's history cursor is the only source of truth. Push notifications only wake the engine. The PRs land in order as MAIL-0, MAIL-1, MAIL-2, MAIL-3, MAIL-4, MAIL-5, MAIL-6, MAIL-7.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md`. One cloud owner builds the stack on `feat/gmail-sync`. The operator reviews and lands it bottom-up. MAIL-6 is review-gated.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State this plan to the operator, then stop. Start only on the operator's explicit go.
- [ ] On the operator's go, arm a `/goal` with this text. "Build `docs/plans/gmail-sync.md` as the `feat/gmail-sync` stack, MAIL-0 through MAIL-7 in order. A PR is done only when its unit, live, and perf boxes are checked. The operator lands the stack. Done when MAIL-7's production check passes."
- [ ] Arm a 30-minute audit tick with `/loop`. Each tick re-reads this plan and the armed goal, checks progress by side effects, and posts a status message only when a PR opened, a verdict changed, or a decision needs the operator.
- [ ] Re-read `git show origin/main:docs/plans/gmail-sync.md` at every tick.

### Spawn owners

- [ ] One owner builds the whole stack in order, because every PR depends on the one before it.
- [ ] Hold the file boundaries. MAIL-0 to MAIL-5 touch `packages/`, `apps/server`, `docker-compose.yml`, and `.github/workflows/ci.yml` only. MAIL-6 touches `apps/web` and `apps/server/src/routes/mail`. MAIL-7 touches `apps/server/Dockerfile`, `infra/`, and `.github/`.

### PR mechanics, for every PR

- [ ] One PR per section below, stacked on the previous one, opened ready with `gh pr create`.
- [ ] Run `bun run check`, `bun run typecheck`, `bun run knip`, and `bun run test` before every push. Push with hooks on.
- [ ] Run `/simplify` before each commit and `/no-comments` before review.

### Verdict and merge

- [ ] At each code-ready head, run the PR's live and perf boxes on the local loop and attach their outputs to the PR body.
- [ ] Clean only when every box passes. A new head gets a fresh run.

### Boot recipe

- [ ] `git fetch origin feat/gmail-sync && git checkout <head SHA>`.
- [ ] `bun install && bun run db:setup && bun dev`, then wait for `server listening` and the `worker polling` log line. Locally SQS is LocalStack from `docker-compose.yml`.
- [ ] Drive the web surface through Claude in Chrome and the API through `curl`. Save screenshots to `/tmp/mail-<pr-id>/`.
- [ ] Read these before the first PR. `AGENTS.md` skills under `.agents/skills/effect-best-practises`, `~/.agents/skills/effect-service-design/SKILL.md`, `~/.agents/skills/repo-map/SKILL.md`, `~/.agents/skills/code-standards/SKILL.md`, and `reports/Gmail sync architecture.md` in the parent `avazal` folder.
- [ ] Follow repo conventions over skill defaults. Effect 3.21 with `Context.Tag` and `XLive` layers. Drizzle schema under `packages/db/src/schema/<area>`. No `//` comments.
- [ ] Follow the repo `effect` skill. Time comes from `Clock`, never `Date.now()`. Every exported service method has one `Effect.withSpan`. Logs use `Effect.annotateLogs` with ids only and never tokens. Environment comes from `Config`. HTTP routes are Effect `HttpApi` groups in `packages/schema`.
- [ ] Every service has a production layer and an honest test layer per `effect-service-design`. Tests cross the same interface production callers use.

### Local loop, for every live check

- [ ] `bun run db:setup && bun dev` starts Postgres, LocalStack SQS, the server on 3003 with the worker layer on, and the web app on 3005.
- [ ] Gmail credentials come from `~/.config/avazal/google-oauth-dev.json` into `.env.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- [ ] Test mailboxes are `charlielamb200@gmail.com` and `charlie@useautumn.com`, the two test users on `avazal-dev`.
- [ ] Locally the worker pulls notifications from the `gmail-pull` subscription in `avazal-dev`. No public endpoint is needed.

## Build the integration test harness (MAIL-0)

**Depends on.** None.

**Files.**

- [ ] Create `packages/gmail-fake/` with an in-memory Gmail API server and a scripting service.
- [ ] Create `packages/testing/src/` with `TestDatabase`, `TestQueue`, `PubSubSigner`, and the `it.layer` helper.
- [ ] Add `localstack` to `docker-compose.yml` and as a service in `.github/workflows/ci.yml`, alongside Postgres.

**Build.**

- [ ] `GmailFake` is a `Bun.serve` server acquired in an Effect scope. It implements the Gmail endpoints the adapter calls (profile, messages list and get, batch, history list, watch, stop, drafts, send) over an in-memory mailbox. `GmailFakeControl` scripts it with `deliver(message)`, `expireHistory()`, `rateLimit(seconds)`, and `revokeToken()`.
- [ ] `TestDatabase` creates a fresh schema per test file, runs the Drizzle migrations, and drops it on scope close.
- [ ] `TestQueue` creates uniquely named FIFO and dead-letter queues in LocalStack per test file.
- [ ] `PubSubSigner` signs push requests with a test key, and the webhook's verifier reads its JWKS from `Config` so tests swap keys without code paths.
- [ ] Tests run with `TestClock`, so backoff, watch expiry, and the five-minute sweep advance without real waiting.
- [ ] Three tiers. Unit tests cover pure code with no layers. Integration tests run real services over `TestDatabase`, `TestQueue`, and `GmailFake`, in CI. A live contract suite runs the same scenarios against the real `charlielamb200@gmail.com` mailbox on demand, which keeps `GmailFake` honest.

**You see.**

- [ ] `bun run test:integration` boots Postgres, LocalStack, and `GmailFake`, runs a smoke test, and tears everything down.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/gmail-fake/tests/fake.test.ts` delivers a literal message and asserts `history.list` returns it with an advanced `historyId`, and that `expireHistory()` makes the next call return 404.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Run `bun run test:integration` in CI. Save `lane-1.png` of the green job. Pass when the smoke test passes and the run leaves no LocalStack queues or Postgres schemas behind.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Wall time of `bun run test:integration`.
- [ ] Probe. Time the CI step.
- [ ] Baseline. Trunk has no integration suite. Record that fact.
- [ ] Rule. Fails above 90 seconds for the smoke suite.

**Review gate.** None. MAIL-0 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Model the mail domain and its storage (MAIL-1)

**Depends on.** MAIL-0.

**Files.**

- [ ] Create `packages/ids/src/ids.ts` with prefixed Crockford ids drawn from Effect `Random`.
- [ ] Create `packages/mail/src/domain/account.ts`, `cursor.ts`, `events.ts`, `errors.ts`.
- [ ] Create `packages/db/src/schema/mail/` with one file per table and register them in `packages/db/src/schema.ts`.
- [ ] Create the migration with `bun run db:generate`.

**Build.**

- [ ] `MailAccountStatus` is a tagged union `Connecting | Backfilling | Live | Degraded { reason } | ReauthRequired | Disconnected` with one pure `transition(status, signal)` table. Illegal transitions do not compile.
- [ ] `SyncCursor` is a tagged union keyed by provider. Gmail holds `{ historyId }`. Outlook later adds per-folder delta links without touching callers.
- [ ] `MailEvent` is a `Schema.Union` of `message.synced`, `message.ready`, `message.deleted`, and `mailbox.status_changed`. `message.synced` means headers, labels, and thread are stored. `message.ready` means the body is fetched, encrypted, and parsed, which is the hook for AI later. Payloads carry ids only.
- [ ] Tables are `mail_accounts`, `mail_credentials`, `mail_sync_states`, `mail_threads`, `mail_messages`, `mail_message_bodies`, `mail_labels`, `mail_message_labels`, and `mail_events` with a per-account `seq`. Every row carries `organization_id`.

**You see.**

- [ ] `bun run db:migrate` applies the migration to local Postgres and `\dt mail_*` lists nine tables.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/mail/tests/account.test.ts` asserts each legal transition and that `Disconnected` accepts no signal. Run `bun --cwd packages/mail test`.
- [ ] `packages/ids/tests/ids.test.ts` asserts a seeded `Random` yields a literal expected id.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Fresh database. Run `bun run db:reset`. Save `lane-1.png`. Pass when migrations apply with exit 0 and a second `db:migrate` is a no-op.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. None. MAIL-1 adds no runtime path. Record that fact.
- [ ] Probe. None.
- [ ] Baseline. None.
- [ ] Rule. None.

**Review gate.** None. MAIL-1 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Connect a Gmail account with encrypted credentials (MAIL-2)

**Depends on.** MAIL-1.

**Files.**

- [ ] Create `packages/vault/src/key-vault.ts` with `KeyVault` and two layers, `KeyVaultKms` and `KeyVaultLocal`.
- [ ] Create `packages/mail/src/services/connect-mailbox.ts` and `packages/mail/src/repositories/credentials.ts`.
- [ ] Create `apps/server/src/routes/mail/connect.ts` and `callback.ts`.

**Build.**

- [ ] `KeyVault.seal` and `open` use envelope encryption. A data key per mail account comes from AWS KMS in production and from a local key in development. Deleting the account's wrapped key shreds its data.
- [ ] Connect runs Google incremental auth for `gmail.modify` with `access_type=offline` and `prompt=consent`, separate from sign-in.
- [ ] The callback stores the sealed refresh token, creates the account in `Connecting`, and enqueues the first backfill.
- [ ] Token refresh is compare-and-set on `expires_at`. `invalid_grant` moves the account to `ReauthRequired`.

**You see.**

- [ ] Connecting `charlielamb200@gmail.com` locally creates one `mail_accounts` row in `Connecting` and a `mail_credentials` row whose token column is ciphertext.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/vault/tests/key-vault.test.ts` round-trips a literal string and asserts ciphertext differs per account.
- [ ] `packages/mail/tests/connect-mailbox.test.ts` asserts a second callback for the same Google account updates the credential instead of adding a row.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Connect both test mailboxes in Chrome. Save `connect.png`. Pass when two accounts exist and `psql` shows no plaintext token.
- [ ] Lane 2. Revoke access at myaccount.google.com/permissions, then force a refresh. Save `lane-2.png`. Pass when the account reaches `ReauthRequired`.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. None. MAIL-2 adds no hot path. Record that fact.
- [ ] Probe. None.
- [ ] Baseline. None.
- [ ] Rule. None.

**Review gate.** None. MAIL-2 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Talk to Gmail through one provider port (MAIL-3)

**Depends on.** MAIL-2.

**Files.**

- [ ] Create `packages/mail/src/ports/mail-provider.ts`.
- [ ] Create `packages/gmail/src/gmail-provider.ts`, `quota.ts`, `wire.ts`.

**Build.**

- [ ] `MailProvider` exposes `profile`, `listPage`, `fetchMessages`, `pullChanges(cursor)`, `ensureWatch`, `stopWatch`, `modify(semanticOp)`, `createDraft`, `send`. It never exposes Gmail labels or history ids to callers.
- [ ] `GmailProviderLive` wraps Effect `HttpClient`, decodes every response with `wire.ts` schemas, and batches fetches in groups of 50.
- [ ] Errors map to `CursorExpired`, `RateLimited { retryAfter }`, `AuthRevoked`, and `Transient`. Only `Transient` retries with `Schedule.exponential` and jitter.
- [ ] `quota.ts` charges Google's per-method units through an Effect `RateLimiter` per project, with realtime calls ahead of backfill.

**You see.**

- [ ] `bun --cwd packages/gmail run probe charlielamb200@gmail.com` prints the profile email and 50 decoded message headers.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/gmail/tests/gmail-provider.integration.test.ts` points `GmailProviderLive` at `GmailFake` and asserts literal decoded values, `expireHistory()` becoming `CursorExpired`, `rateLimit(30)` becoming `RateLimited { retryAfter: 30 seconds }`, and `revokeToken()` becoming `AuthRevoked`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Run the probe against both test mailboxes. Save `lane-1.png`. Pass when both print 50 headers with no decode error.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Quota units per 50 message headers.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 1,000 units per 50 headers, the metadata budget of 20 units each.

**Review gate.** None. MAIL-3 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Sync mailboxes in an SQS worker (MAIL-4)

**Depends on.** MAIL-3.

**Files.**

- [ ] Create `packages/jobs/src/job-queue.ts` with the `JobQueue` port, a `JobQueueSqs` layer, and a `JobQueueMemory` layer for tests.
- [ ] Add a `localstack` service to `docker-compose.yml` with the queue created on boot.
- [ ] Create `packages/mail/src/services/sync-mailbox.ts` and `backfill-mailbox.ts`.
- [ ] Create `apps/server/src/worker/worker-live.ts` with the `WorkerLive` layer, merged into the server's layer graph when `Config` `WORKER_ENABLED` is true.

**Build.**

- [ ] Jobs are a `MailJob` Schema union of `Sync`, `HydrateMessages`, `BackfillPage`, and `RenewWatch`, all on `mail-sync.fifo` with `MessageGroupId` set to the account id. One account never runs two jobs at once, so backfill can never race sync on the cursor, while accounts run in parallel. `MessageDeduplicationId` is the account id, job tag, and `historyId`.
- [ ] `Sync` stores headers and emits `message.synced`, then enqueues `HydrateMessages`, which fetches bodies and emits `message.ready`. The inbox never waits on body fetches.
- [ ] Extra notifications are harmless because every run reads from the stored cursor. A run with nothing new costs one `history.list` call.
- [ ] `RateLimited { retryAfter }` hides the message with `ChangeMessageVisibility` until the retry time. Poison messages move to a dead-letter queue after five receives.
- [ ] `WorkerLive` is one scoped Effect forked with `Layer.scopedDiscard`. It yields `JobQueue` and `MailSync` and routes each job with `Match.valueTags`. `JobQueue.consume` is a bounded-concurrency `Stream` over long-polled batches, and shutdown drains in-flight jobs.
- [ ] `SyncMailbox` pulls changes from the stored cursor, upserts messages, labels and threads, inserts `mail_events`, and advances the cursor monotonically, all in one transaction. `CursorExpired` re-lists the last seven days and resets the cursor.
- [ ] `BackfillPage` handles one page, stores its page token in `mail_sync_states`, and enqueues the next page into the same group, so realtime syncs interleave between pages and a crash resumes at the last committed page. Headers first, then bodies for the user's sent mail.
- [ ] Locally a `gmail-pull` subscriber enqueues `sync-mailbox` for the notified account.

**You see.**

- [ ] Sending an email to a connected test mailbox inserts one `message.synced` row and then one `message.ready` row in `mail_events` within ten seconds.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/mail/tests/sync-mailbox.integration.test.ts` runs `WorkerLive` over `TestDatabase`, `TestQueue`, and `GmailFake`. It asserts a delivered message yields `message.synced` then `message.ready`, a duplicate notification adds no event, `expireHistory()` triggers the resync path, `rateLimit(30)` defers the job by 30 seconds of `TestClock`, and the cursor never moves backward.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Connect a mailbox. Save `lane-1.png`. Pass when it reaches `Live` and `mail_messages` holds the last 30 days of headers.
- [ ] Lane 2. Kill the worker mid-backfill and restart it. Save `lane-2.png`. Pass when backfill resumes from the stored page token and no message row is duplicated.
- [ ] Lane 3. Send ten emails in one minute. Save `lane-3.png`. Pass when ten `message.synced` and ten `message.ready` events exist and the worker log never shows two overlapping runs for one account.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from Gmail `internalDate` to the `mail_events` insert. Backfill headers per minute per mailbox.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 10 seconds at p95 over 20 sends, or below 250 headers per minute.

**Review gate.** None. MAIL-4 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Push notifications and live events to the app (MAIL-5)

**Depends on.** MAIL-4.

**Files.**

- [ ] Create `apps/server/src/routes/webhooks/gmail.ts` and `apps/server/src/routes/mail/events.ts`.
- [ ] Create `packages/mail/src/services/renew-watch.ts` and `sweep-stale.ts`.

**Build.**

- [ ] The webhook verifies the Pub/Sub OIDC token against audience `https://api.avazal.com/webhooks/gmail` and service account `gmail-push-invoker@avazal-prod.iam.gserviceaccount.com`, enqueues `sync-mailbox`, and returns 204 without calling Gmail.
- [ ] Inserting into `mail_events` issues `NOTIFY mail_events` with the account id. The SSE route sends `{ accountId, seq }` hints and the client pulls events after its last `seq`.
- [ ] EventBridge Scheduler sends a daily `renew-watches` message and a five-minute `sweep-stale` message. Each fans out per account onto `mail-sync.fifo`. Rising sweep counts reveal a dead subscription.

**You see.**

- [ ] `curl -N localhost:3003/v1/mail/events` prints a hint line within seconds of an email arriving.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `apps/server/tests/gmail-webhook.integration.test.ts` posts through `PubSubSigner`. It asserts an unsigned request gets 401, a signed one enqueues exactly one job on `TestQueue`, and an SSE client sees the hint after `GmailFake` delivers.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Stop the pull subscriber and send an email. Save `lane-1.png`. Pass when the sweep cron delivers the event within six minutes.
- [ ] Lane 2. Restart the server mid-stream. Save `lane-2.png`. Pass when the client reconnects and pulls the missed events by `seq`.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Seconds from `internalDate` to the SSE hint.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 12 seconds at p95 over 20 sends.

**Review gate.** None. MAIL-5 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Show a live inbox (MAIL-6)

**Depends on.** MAIL-5.

**Files.**

- [ ] Create `apps/web/src/routes/_authed/inbox.tsx` and `apps/web/src/components/inbox/`.
- [ ] Create `apps/server/src/routes/mail/threads.ts`.

**Build.**

- [ ] The inbox lists threads newest first from Postgres and subscribes to the SSE stream. New mail appears without a reload.
- [ ] A connect button starts MAIL-2's flow. Account status shows when an account is backfilling, degraded, or needs reauth.

**You see.**

- [ ] An email sent to the test mailbox appears at the top of the inbox without a reload.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `apps/web/tests/inbox.test.tsx` renders threads from a literal fixture and asserts order and the status badge.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. In Chrome, connect a mailbox and send it an email. Save `inbox-live.png`. Pass when the thread appears within 12 seconds without reload.
- [ ] Lane 2. Revoke access. Save `inbox-reauth.png`. Pass when the inbox shows the reconnect prompt.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Inbox first render with 500 threads.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 300 ms on a local production build.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane screenshots `inbox-live.png` and `inbox-reauth.png` into `docs/plans/media/`.
- [ ] Post the screenshots and a 30 to 60 second video in chat for the operator. Stop at merge-ready and wait for the operator's click.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Move the server and worker to ECS Fargate (MAIL-7)

**Depends on.** MAIL-6.

**Files.**

- [ ] Edit `.github/workflows/deploy-server.yml` to deploy to ECS instead of App Runner.
- [ ] Create `infra/server.sh`, an idempotent AWS CLI script.

**Build.**

- [ ] One ECS Fargate ARM64 service in us-east-2 runs the existing server image with `WORKER_ENABLED=true`, 0.5 vCPU and 1 GB, in a public subnet with no NAT gateway, behind an Application Load Balancer with an ACM certificate for `api.avazal.com`. The ALB health check is `/healthz`.
- [ ] Secrets come from `avazal/server/core/*` plus the queue URL. The task role may only send, receive, delete, and change visibility on that queue.
- [ ] `infra/server.sh` creates the queue, its dead-letter queue, and the two EventBridge Scheduler schedules, idempotently.
- [ ] The deploy workflow builds the image tagged by commit SHA and updates the service to that tag.
- [ ] Cut `api.avazal.com` DNS over to the ALB. App Runner stays up until the operator confirms, so the cutover reverses by pointing DNS back.
- [ ] Production push turns on. `gmail-push-sub` already targets the webhook route.

**You see.**

- [ ] An email to a production-connected mailbox appears in the live inbox at www.avazal.com.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `bash infra/server.sh` run twice in a row exits 0 and the second run changes nothing.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Stop the ECS task. Save `lane-1.png`. Pass when ECS restarts it, `/healthz` recovers behind the ALB, and queued jobs complete.
- [ ] Lane 2. After cutover, sign in at www.avazal.com. Save `lane-2.png`. Pass when auth and the live inbox work against the ALB.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Production arrival to SSE hint at p95. Monthly cost of the task, the load balancer, SQS, and Scheduler from the AWS pricing calculator.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 12 seconds at p95 or above $40 a month for the task, load balancer, queue, and schedules at beta scale.

**Review gate.** None. MAIL-7 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Reply to the operator with the stack, each PR link, and the perf numbers.

## Appendix A. Prototype evidence

An earlier prototype proved pg-boss's `stately` queue collapses bursts per mailbox on Bun, in `research_notes/Gmail sync architecture/pgboss-stately-proto.ts`. The plan moved to SQS after deeper research in `research_notes/Gmail sync queue choice/`. SQS FIFO is not prototyped yet. MAIL-4 lane 3 is the proof that FIFO groups keep one run per account.

## Appendix B. Alternatives rejected

- A Postgres queue with pg-boss works and collapses bursts natively. It lost because it shares the app database, where long transactions stall dequeue, and because Neon's pooler blocks LISTEN and session locks.
- BullMQ on Valkey is the only open-source option with built-in "one running, one pending" per key. It lost because it adds a Redis service at about $25 to $60 a month, and cursor-based sync makes the coalescing unnecessary.
- Hatchet Cloud covers every requirement but adds a vendor and costs about $570 a month at 2,000 mailboxes.
- Temporal, Inngest, Trigger.dev, and Restate cost $300 to $800 a month at 2,000 mailboxes, and Temporal's Bun support is experimental.
- Kafka, NATS, and RabbitMQ give per-key ordering but no coalescing, with far more to operate than this scale needs.
- Effect Cluster fits best long term but is unstable. `JobQueue` stays engine-agnostic so the worker can move later.
- App Runner for the combined server and worker throttles CPU between requests, which would stall background polling, and it stopped taking new customers in April 2026.
- A separate worker service is the scaling path, not the starting point. Setting `WORKER_ENABLED=false` on API tasks and running a worker-only service splits them with no code change.

## Appendix C. Risks

- Google quota is 6,000 units per user per minute on new projects. MAIL-3 charges every call and MAIL-4 watches backfill rate.
- History cursors can expire in hours. MAIL-4 owns the resync path and its test.
- Pub/Sub can drop notifications. MAIL-5's sweep cron is the safety net and its rate is the alarm.
- SQS FIFO delivers every notification. MAIL-4 lane 3 checks that duplicates stay no-ops and quota stays inside budget.
- SQS FIFO has no per-message delay. Retries rely on `ChangeMessageVisibility`, capped at 12 hours.
- `JobQueue` keeps a swap to BullMQ or Hatchet to one adapter if coalescing becomes necessary.
- `GmailFake` can drift from real Gmail. The live contract suite from MAIL-0 runs the same scenarios against a real mailbox before MAIL-4 and MAIL-7 merge.
- The API moves off App Runner in MAIL-7. DNS cutover is reversible until App Runner is deleted.
- Testing-mode refresh tokens expire after seven days on `avazal-dev`. Reconnect weekly during development.

## Appendix D. Links and reading list

- Architecture overview at https://claude.ai/artifact/Gn5JYdQGdhubjL4yrrwHQP.

- `reports/Gmail sync architecture.md` and `research_notes/Gmail sync architecture/` in the parent `avazal` folder.
- `research_notes/Gmail sync architecture/job_engines.md` and `research_notes/Gmail sync queue choice/` for the queue decision.
- MAIL-3 and MAIL-4 get `~/.agents/skills/how/SKILL.md` before editing. MAIL-4 gets `~/.agents/skills/interrogate/SKILL.md` on its sync transaction.
