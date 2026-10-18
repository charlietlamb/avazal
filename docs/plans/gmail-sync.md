# Gmail sync engine plan

Avazal users connect Gmail and see their inbox update within seconds of mail arriving. This plan builds that engine. Every Gmail change becomes an event in Postgres that the app, AI triage, and later lifecycle marketing consume. The rule the program enforces is that Gmail's history cursor is the only source of truth. Push notifications only wake the engine. The PRs land in order as MAIL-1, MAIL-2, MAIL-3, MAIL-4, MAIL-5, MAIL-6, MAIL-7.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md`. One cloud owner builds the stack on `feat/gmail-sync`. The operator reviews and lands it bottom-up. MAIL-6 is review-gated.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State this plan to the operator, then stop. Start only on the operator's explicit go.
- [ ] On the operator's go, arm a `/goal` with this text. "Build `docs/plans/gmail-sync.md` as the `feat/gmail-sync` stack, MAIL-1 through MAIL-7 in order. A PR is done only when its unit, live, and perf boxes are checked. The operator lands the stack. Done when MAIL-7's production check passes."
- [ ] Arm a 30-minute audit tick with `/loop`. Each tick re-reads this plan and the armed goal, checks progress by side effects, and posts a status message only when a PR opened, a verdict changed, or a decision needs the operator.
- [ ] Re-read `git show origin/main:docs/plans/gmail-sync.md` at every tick.

### Spawn owners

- [ ] One owner builds the whole stack in order, because every PR depends on the one before it.
- [ ] Hold the file boundaries. MAIL-1 to MAIL-5 touch `packages/` and `apps/server` and `apps/worker` only. MAIL-6 touches `apps/web` and `apps/server/src/routes/mail`. MAIL-7 touches `apps/worker`, `infra/`, and `.github/`.

### PR mechanics, for every PR

- [ ] One PR per section below, stacked on the previous one, opened ready with `gh pr create`.
- [ ] Run `bun run check`, `bun run typecheck`, `bun run knip`, and `bun run test` before every push. Push with hooks on.
- [ ] Run `/simplify` before each commit and `/no-comments` before review.

### Verdict and merge

- [ ] At each code-ready head, run the PR's live and perf boxes on the local loop and attach their outputs to the PR body.
- [ ] Clean only when every box passes. A new head gets a fresh run.

### Boot recipe

- [ ] `git fetch origin feat/gmail-sync && git checkout <head SHA>`.
- [ ] `bun install && bun run db:setup && bun dev`, then wait for `server listening` and the worker's `queues ready` log line.
- [ ] Drive the web surface through Claude in Chrome and the API through `curl`. Save screenshots to `/tmp/mail-<pr-id>/`.
- [ ] Read these before the first PR. `AGENTS.md` skills under `.agents/skills/effect-best-practises`, `~/.agents/skills/effect-service-design/SKILL.md`, `~/.agents/skills/repo-map/SKILL.md`, `~/.agents/skills/code-standards/SKILL.md`, and `reports/Gmail sync architecture.md` in the parent `avazal` folder.
- [ ] Follow repo conventions over skill defaults. Effect 3.21 with `Context.Tag` and `XLive` layers. Drizzle schema under `packages/db/src/schema/<area>`. No `//` comments.

### Local loop, for every live check

- [ ] `bun run db:setup && bun dev` starts Postgres, the API on 3003, the web app on 3005, and the worker.
- [ ] Gmail credentials come from `~/.config/avazal/google-oauth-dev.json` into `.env.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- [ ] Test mailboxes are `charlielamb200@gmail.com` and `charlie@useautumn.com`, the two test users on `avazal-dev`.
- [ ] Locally the worker pulls notifications from the `gmail-pull` subscription in `avazal-dev`. No public endpoint is needed.

## Model the mail domain and its storage (MAIL-1)

**Depends on.** None.

**Files.**

- [ ] Create `packages/ids/src/ids.ts` with prefixed Crockford ids drawn from Effect `Random`.
- [ ] Create `packages/mail/src/domain/account.ts`, `cursor.ts`, `events.ts`, `errors.ts`.
- [ ] Create `packages/db/src/schema/mail/` with one file per table and register them in `packages/db/src/schema.ts`.
- [ ] Create the migration with `bun run db:generate`.

**Build.**

- [ ] `MailAccountStatus` is a tagged union `Connecting | Backfilling | Live | Degraded { reason } | ReauthRequired | Disconnected` with one pure `transition(status, signal)` table. Illegal transitions do not compile.
- [ ] `SyncCursor` is a tagged union keyed by provider. Gmail holds `{ historyId }`. Outlook later adds per-folder delta links without touching callers.
- [ ] `MailEvent` is a `Schema.Union` of `message.received`, `message.changed`, `message.deleted`, `mailbox.status_changed`. Payloads carry ids only.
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

- [ ] `packages/gmail/tests/gmail-provider.test.ts` replays recorded Gmail responses through an `HttpClient` test layer and asserts literal decoded values, a 404 history response becoming `CursorExpired`, and a 429 becoming `RateLimited`.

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

## Sync mailboxes in a pg-boss worker (MAIL-4)

**Depends on.** MAIL-3.

**Files.**

- [ ] Create `packages/jobs/src/job-queue.ts` with the `JobQueue` port and `JobQueuePgBoss` layer.
- [ ] Create `packages/mail/src/services/sync-mailbox.ts` and `backfill-mailbox.ts`.
- [ ] Create `apps/worker/` as the worker composition root with `bun dev` wiring through turbo.

**Build.**

- [ ] Queue `sync-mailbox` uses policy `stately` with `singletonKey` set to the account id. Bursts collapse to one queued run and runs never overlap per mailbox, as proven in Appendix A.
- [ ] `SyncMailbox` pulls changes from the stored cursor, upserts messages, labels and threads, inserts `mail_events`, and advances the cursor monotonically, all in one transaction. `CursorExpired` re-lists the last seven days and resets the cursor.
- [ ] `BackfillMailbox` runs in pages at lower priority. It stores its page token in `mail_sync_states` and re-enqueues itself, so a crash resumes at the last committed page. Headers first, then bodies for the user's sent mail.
- [ ] Locally a `gmail-pull` subscriber enqueues `sync-mailbox` for the notified account.

**You see.**

- [ ] Sending an email to a connected test mailbox inserts one `message.received` row in `mail_events` within ten seconds.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/mail/tests/sync-mailbox.test.ts` runs the service against a fake `MailProvider` and real Postgres. It asserts a duplicate change set produces no new events, an expired cursor triggers the resync path, and the cursor never moves backward.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Connect a mailbox. Save `lane-1.png`. Pass when it reaches `Live` and `mail_messages` holds the last 30 days of headers.
- [ ] Lane 2. Kill the worker mid-backfill and restart it. Save `lane-2.png`. Pass when backfill resumes from the stored page token and no message row is duplicated.
- [ ] Lane 3. Send ten emails in one minute. Save `lane-3.png`. Pass when ten `message.received` events exist and the pg-boss table never holds two active `sync-mailbox` jobs for one account.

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
- [ ] A pg-boss cron renews every watch daily with jitter. A second cron re-syncs any mailbox with no sync in five minutes, so a dead subscription shows up as rising sweep counts.

**You see.**

- [ ] `curl -N localhost:3003/v1/mail/events` prints a hint line within seconds of an email arriving.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `apps/server/tests/gmail-webhook.test.ts` asserts an unsigned request gets 401 and a valid one enqueues exactly one job.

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

## Deploy the worker to ECS Fargate (MAIL-7)

**Depends on.** MAIL-6.

**Files.**

- [ ] Create `apps/worker/Dockerfile` and `.github/workflows/deploy-worker.yml`.
- [ ] Create `infra/worker.sh`, an idempotent AWS CLI script.

**Build.**

- [ ] One ECS Fargate ARM64 task of 0.25 vCPU and 0.5 GB in us-east-2, public subnet, no NAT gateway. Secrets come from `avazal/server/core/*` plus a direct, unpooled `DATABASE_URL_DIRECT` for pg-boss.
- [ ] The deploy workflow builds the image tagged by commit SHA and updates the service to that tag, the same lesson as the server deploy.
- [ ] Production push turns on. `gmail-push-sub` already targets the webhook route.

**You see.**

- [ ] An email to a production-connected mailbox appears in the live inbox at www.avazal.com.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `bash infra/worker.sh` run twice in a row exits 0 and the second run changes nothing.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Lane 1. Stop the ECS task. Save `lane-1.png`. Pass when ECS restarts it and queued jobs complete.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Production arrival to SSE hint at p95. Monthly cost from the AWS pricing calculator.
- [ ] Probe. Run the metric's measurement at the PR head over the stated sample, scripted under `scripts/perf/`.
- [ ] Baseline. Trunk lacks the feature, so the rule is an absolute budget. Record that fact.
- [ ] Rule. Fails above 12 seconds at p95 or above $15 a month for the worker.

**Review gate.** None. MAIL-7 is not review-gated.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.
- [ ] The owner appends the PR to the `feat/gmail-sync` stack. The operator lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Reply to the operator with the stack, each PR link, and the perf numbers.

## Appendix A. Prototype evidence

The pg-boss question was settled by running it, not by asking. The prototype is `research_notes/Gmail sync architecture/pgboss-stately-proto.ts`, run on Bun against Postgres 17 with pg-boss 12.38.0. A `stately` queue keyed by mailbox received 30 sends in three bursts. The measured result was three runs, in which mailbox A's two runs never overlapped, mailbox B ran in parallel, a burst during an active run produced exactly one follow-up, and pickup took about 0.5 seconds.

## Appendix B. Alternatives rejected

- Hatchet Cloud covers per-key concurrency, coalescing, and rate limits, but adds a vendor and a second source of job state. It costs about $570 a month at 2,000 mailboxes. It stays the fallback if pg-boss falls short.
- Temporal has experimental Bun support and fights the Effect runtime.
- Inngest and Trigger.dev price per execution and pass $1,000 a month at medium scale.
- DBOS has no official Bun support and a paid dashboard.
- Effect Cluster and Workflow fit best long term but are unstable in Effect 4 and need 3.22 on the 3.x line. `JobQueue` stays engine-agnostic so the worker can move later.
- SQS FIFO with Lambda dedupes only within five minutes and has no priority.
- App Runner for the worker bills CPU only while serving requests and stopped taking new customers in April 2026.
- Nylas and other providers were rejected earlier. See the build-vs-buy section of the architecture report.

## Appendix C. Risks

- Google quota is 6,000 units per user per minute on new projects. MAIL-3 charges every call and MAIL-4 watches backfill rate.
- History cursors can expire in hours. MAIL-4 owns the resync path and its test.
- Pub/Sub can drop notifications. MAIL-5's sweep cron is the safety net and its rate is the alarm.
- A Postgres queue keeps Neon from scaling to zero, about $19 a month at 0.25 CU. MAIL-7 records the real figure.
- pg-boss has one main maintainer. `JobQueue` keeps the swap to Hatchet to one adapter.
- Testing-mode refresh tokens expire after seven days on `avazal-dev`. Reconnect weekly during development.

## Appendix D. Links and reading list

- `reports/Gmail sync architecture.md` and `research_notes/Gmail sync architecture/` in the parent `avazal` folder.
- `research_notes/Gmail sync architecture/job_engines.md` for the engine comparison.
- MAIL-3 and MAIL-4 get `~/.agents/skills/how/SKILL.md` before editing. MAIL-4 gets `~/.agents/skills/interrogate/SKILL.md` on its sync transaction.
