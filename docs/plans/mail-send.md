# Mail sending plan

> Historical Workspace implementation plan. See the [Ledger plan](../ledger/plan.md) for current product scope.

Every email Avazal sends leaves through one outbox, exactly once, with a five-second undo, typed recipients, and errors the user can act on. Compose and AI reply drafts stop sending inline from the HTTP request and enqueue instead. The PRs land in order as SEND-0 to SEND-6 on `feat/mail-send`.

## How to read this

Same conventions as `docs/plans/gmail-sync.md`. One box is one unit of work and names its evidence. A PR is verified only when its unit, live, and perf boxes are all checked. Rules for services, ids, schema, errors, and the HTTP API come from the `repo-map` and `effect-service-design` skills.

## Why

Today `ReplySender` and `Compose` in `@avazal/ai` each claim a two-minute lease, call `provider.send` inside the request, and mark the row sent.

- A send that Gmail accepted but we never recorded, from a timeout or a crash before `finishSend`, is released or expires and sends again. Gmail's send endpoint is not idempotent and we set no `Message-ID` to check against.
- No undo, no send later, no retry on `RateLimited`, and the request blocks on Gmail.
- `RateLimited`, `AuthRevoked`, `Transient`, and `ProviderUnavailable` become `Effect.die` in the handlers, so a revoked token is a 500.
- Sending is a mail capability living in the AI package, with claim columns duplicated on `mail_drafts` and `mail_compose_drafts`.
- `OutgoingMessage` carries joined address strings, recipients are checked by a regex deep in the domain, and ids are cast.
- MIME lives in the Gmail adapter. Non-ASCII display names are not encoded, headers are not folded, and there is no `Date`, `Message-ID`, or `From`.

## Program checklist

- [x] One owner builds the stack in order on `feat/mail-send`, one PR per section, stacked.
- [x] Run `bun run check`, `typecheck`, `knip`, `test`, and `test:integration` before every push. Hooks on. Run gates from a worktree outside `.claude/worktrees` nesting if biome trips on nested configs.
- [x] Every live box runs on the local stack with the sandbox test org (`DEV_SANDBOX=true`, `bun run db:seed`, "Use test org") and, where a box says so, against the fake Gmail.
- [x] No `//` comments. No AI attribution in commits or PR bodies.
- [x] After SEND-5 is green, merge the stack to `main` bottom-up and push. Per the user, SEND-0 to SEND-2 land together first, then each later section lands as it goes green.

## Typed messages, MIME, and the provider port (SEND-0)

No behaviour change. The new types and encoder replace the old ones under the existing send paths.

- [x] `packages/mail/src/domain/mime/outgoing.ts` with Effect Schema. `EmailAddress` is a branded, trimmed, lowercased string with one validation. `Recipient` is `{ email: EmailAddress, name?: string }`. `MessageId` is a branded `<id@domain>` string. `OutgoingEmail` is `from: Recipient`, `to: NonEmptyArray<Recipient>`, `cc`, `bcc`, `subject`, `body: { text, html? }`, `threading?: { providerThreadId, inReplyTo?, references? }`, `messageId`, `attachments: []` for now. Types derive with `typeof X.Type`. Evidence, schema unit tests for valid, invalid, and display-name addresses.
- [x] `RecipientInput` decodes `"Name <a@b.com>"` or a bare address at the HTTP edge into `Recipient`. The compose and reply payloads take `Recipient` arrays, so `checkRecipients` and its regex go away. Evidence, an invalid address returns 422 from the schema, not the service. Built with 400: `@effect/platform` 0.97 decodes payloads before any handler or middleware and fixes `HttpApiDecodeError` at 400, so the schema rejection is 400 `HttpApiDecodeError`.
- [x] `packages/mail/src/domain/mime/mime.ts` is pure. It encodes `OutgoingEmail` to RFC 5322 bytes. RFC 2047 encoded words for non-ASCII names and subjects, folding at 78 characters, `Date`, `Message-ID`, `From`, `MIME-Version`, `text/plain; charset=UTF-8` with quoted-printable for long or non-ASCII lines, and `multipart/alternative` when `html` is set. Bcc is never written. Evidence, snapshot tests of raw output and a property test that decodes headers back to the input. The Gmail adapter alone writes `Bcc`, because Gmail reads recipients from the raw headers and strips `Bcc` before delivery.
- [x] `newMessageId(domain)` uses `@avazal/ids` and the sender's domain. Evidence, a seeded `Random` gives a stable id.
- [x] `ProviderMailbox.send` takes `OutgoingEmail`. `GmailProvider` encodes with `mime.ts` and posts `raw`. `SandboxProvider` records the same message and `Message-ID`. The Gmail adapter's `rawMessage` is deleted.
- [x] `ProviderMailbox.findByMessageId(messageId)` returns `Option<SentMessage>`. Gmail uses `messages.list?q=rfc822msgid:<id>` including sent and drafts. Sandbox and `gmail-fake` implement it. Evidence, adapter tests against `gmail-fake`.
- [x] `formatAddress`, `parseAddress`, `replyRecipients`, and `replyMessage` move to `@avazal/mail` domain and return `Recipient` and `OutgoingEmail`. `@avazal/ai` imports them. Evidence, existing reply and compose tests pass unchanged in behaviour.
- [x] No `as` casts on ids. `makeId("mcmp")` and account ids return branded types. Evidence, `git grep " as ComposeDraftId\| as MailAccountId"` is empty.

## The outbox (SEND-1)

- [x] `mout` prefix in `@avazal/ids`. `OutboxId` branded in schema.
- [x] Migration adds `mail_outbox`. `internal_id`, `organization_id`, `user_id`, `account_id`, `source` (`compose | draft`), `source_id`, `message jsonb` (encoded `OutgoingEmail`), `message_id` unique, `status` (`scheduled | sending | sent | failed | cancelled`), `send_at`, `attempts`, `claimed_at`, `last_error jsonb`, `provider_message_id`, `provider_thread_id`, `created_at`, `updated_at`. Index on `(status, send_at)`. Evidence, migration applies on a fresh and a seeded database.
- [x] `OutboxRepository` is one repository for the table and returns `Option`. Conditional updates are the state machine: `claim` moves `scheduled` with `send_at <= now`, or `sending` with an expired lease, to `sending` and bumps `attempts`. `cancel` only moves `scheduled`. `finish` and `fail` only move `sending` with a matching `claimed_at`.
- [x] `Outbox` service in `packages/mail/src/services/outbox/outbox.ts` in the `effect-service-design` shape, `Actor` first. `enqueue(actor, email, { sendAt, source })`, `cancel(actor, id)`, `get(actor, id)`, `listScheduled(actor)`, and `deliver(id)` for the worker. One `Effect.withSpan` per method, logs annotated with organization, account, and outbox id.
- [x] `deliver` claims, then if `attempts > 1` calls `findByMessageId` first and marks `sent` when Gmail already has it. Otherwise it sends and records provider ids. `RateLimited`, `Transient`, and `ProviderUnavailable` release with backoff from `Schedule.exponential` plus jitter, capped at 8 attempts, then `failed`. `AuthRevoked` marks `failed` with `ReconnectRequired` and flags the account through the existing reconnect path. Evidence, unit tests per branch with a `layerTest` provider.
- [x] `enqueue` writes the row and sends a `DeliverOutbox` job to the mail queue with `DelaySeconds = min(send_at - now, 900)`. A job that wakes before `send_at` re-enqueues itself. The five-minute sweep enqueues any `scheduled` row due and any `sending` row with an expired lease. Evidence, integration test on LocalStack. Built on the standard `mail-outbox` queue, per the Build notes.
- [x] Undo window comes from `Config` as `MAIL_UNDO_SECONDS`, default 5.
- [x] `Compose.send` and `ReplySender.reply` build an `OutgoingEmail` and call `Outbox.enqueue`. They no longer touch the provider. The draft rows gain `outbox_id`. The send claim columns on `mail_drafts` and `mail_compose_drafts` are dropped in the same migration.
- [x] Draft and compose status read through the outbox. The AI outcome, sent as suggested or edited, is recorded when the outbox row reaches `sent`, keyed on `source = draft`. Evidence, existing outcome tests pass.
- [x] `outbox.updated` joins the live event stream with `{ outboxId, status, sendAt, error? }`.
- [x] Integration tests, each against `gmail-fake` on LocalStack. Crash after Gmail accepts and before `finish`, exactly one message in the fake. Undo racing deliver, exactly one of cancel or send wins. Revoked token, `failed` with `ReconnectRequired` and no retry loop. A `RateLimited` burst retries and sends once.

## HTTP API and undo in the app (SEND-2)

- [x] `POST /v1/mail/compose/:id/send` and `POST /v1/mail/threads/:id/reply` return `202 { outboxId, sendAt, undoUntil }`.
- [x] `POST /v1/mail/outbox/:id/cancel` returns 200 with the restored draft, or 409 `AlreadySent`. Cancelling restores the compose or reply draft to editable.
- [x] `GET /v1/mail/outbox?status=scheduled` lists scheduled sends.
- [x] Transport errors are `Schema.TaggedError` in `schema` with statuses. `InvalidRecipients` 422, `NoMailbox` 409, `ReconnectRequired` 409, `AlreadySent` 409, `NotFound` 404. One mapper per domain. No `Effect.die` for provider errors anywhere in `apps/server/src/routes/mail`. Evidence, grep. `AuthRevoked` maps to the shared `ReconnectRequired`, `RateLimited` to 429, and `Transient` or `ProviderUnavailable` to `ServerUnreachable`, through the global error layer on main.
- [x] Web. ⌘↵ shows "Sending… Undo" for the window, `z` or the Undo button cancels and reopens the draft with its text intact. `outbox.updated` drives "Sent", a retrying state, and "Reconnect Gmail" on `ReconnectRequired`. The thread shows the sent message optimistically until sync ingests it. Evidence, Chrome walkthrough screenshots in light and dark. Screenshots in light and dark are attached to the SEND-2 PR description; the reconnect state was forced by failing the row through the repository, since the sandbox cannot revoke a token.
- [ ] ~~Paper. Add the Sending/Undo toast and the failed and reconnect states to "Avazal · Screens" in light and dark before building them.~~ Dropped, per the user. The UI is built straight in the app with the existing tokens, using the existing Paper screens as reference only.

## Send later (SEND-3)

- [x] Compose and reply gain "Send later" with presets, later today, tomorrow morning, Monday morning, and a custom time in the user's time zone. Evidence, unit tests for preset times across a DST boundary.
- [x] Scheduled sends appear in a Scheduled view in the sidebar with a count, can be opened, edited, rescheduled, or cancelled. Editing a scheduled send cancels and re-enqueues. Reschedule moves `send_at` on the same row in one conditional update, so the outbox id stays stable; Edit cancels and reopens the draft.
- [x] A send scheduled more than 15 minutes out delivers within a minute of `send_at`. Evidence, integration test with a test clock and a live check with a three-minute schedule.
- [ ] ~~Paper first, light and dark.~~ Dropped, per the user. Built straight in the app.

## Send-as aliases (SEND-4)

- [x] `ProviderMailbox.sendAs()` returns verified aliases with display name, default flag, and signature. `signature()` derives from it. Cached per account with invalidation on reconnect. The cache is an effect `Cache` with `MAIL_SEND_AS_TTL`; a relink publishes on a `MailboxReconnects` PubSub that drops the entry.
- [x] Compose shows a From picker when there is more than one alias. Replies default to the alias the original was addressed to.
- [x] `replyRecipients` excludes every alias of the owner, not just the primary address. Evidence, unit test with a reply-all that includes an alias.
- [x] `OutgoingEmail.from` is always set, and the sandbox reports the seeded user's primary as its only alias.

## Attachments (SEND-5)

- [x] Storage is an S3 bucket behind an `AttachmentStore` service with a LocalStack bucket for dev and tests. Uploads use presigned PUT URLs scoped to the organization, with a 25 MB per-message cap enforced on enqueue.
- [x] `OutgoingEmail.attachments` is `{ key, filename, contentType, size }`. `mime.ts` emits `multipart/mixed` with base64 parts and RFC 2231 filenames.
- [x] Gmail sends over 5 MB use the `upload/gmail/v1/users/me/messages/send?uploadType=multipart` endpoint. Evidence, adapter test against `gmail-fake` with a 10 MB file.
- [x] Forwarding includes the original attachments by reference without re-uploading when the provider supports it, otherwise copies them through the store. At the time this shipped as `ForwardAttachments.collect` with tests, before the forward UI.
- [x] Compose gets drag and drop and an attach button with progress, removal, and size errors. The Paper-first step is dropped, per the user; the From picker and attachments are built straight in the app.

## Workspace domain check (SEND-6)

Moved out of this program, per the user. Another agent scopes it separately, so this program ends at SEND-5.

- [ ] ~~On connect and from settings, look up the mailbox domain's SPF, DKIM at `google._domainkey`, and DMARC with Node's DNS resolver behind a `DomainAuth` service. `@gmail.com` and `@googlemail.com` skip the check.~~
- [ ] ~~Results are `pass | missing | misconfigured` per record with the record to add. Settings shows them with copy buttons. A missing record never blocks sending.~~
- [ ] ~~Evidence, unit tests with a fake resolver and one live lookup against a known domain.~~

## Operator tasks, outside the stack

- [ ] Verify `avazal.com` in Resend, add its SPF and DKIM records, add `_dmarc.avazal.com` at `p=none` with a report address, and change `EMAIL_FROM` to `notifications@avazal.com` in Infisical.
- [ ] Tighten DMARC to `quarantine` after two weeks of clean reports.

## Appendix. Decisions

- Undo window 5 seconds, configurable later per user.
- Body is plain text in this program. The schema and MIME already support `multipart/alternative`, so rich text is UI work only.
- Exactly once comes from our own `Message-ID` plus `findByMessageId` before any retry, not from the lease alone.
- The provider port takes the typed `OutgoingEmail`, not raw bytes, so a non-Gmail provider can map to its own format.
- Deliverability of user mail is the user's domain's SPF, DKIM, and DMARC, since Gmail sends it as them. We only check and advise.
- Send later, send-as aliases, attachments, and the Workspace DNS check are all in scope for this program.

## Appendix. Build notes

Decisions made while building, where the code or the platform forced a shape the body does not name.

- Branches are `feat/mail-send-0` to `feat/mail-send-6`, one per section, each based on the one before.
- `EmailAddress`, `Recipient`, `RecipientInput`, and the lenient `parseAddress`, `parseAddressList`, and `formatAddress` live in `packages/schema/src/mail/sending/recipient.ts`. Wire contracts belong in `schema`, and `schema` imports no domain package, so the HTTP payloads could not reach them in `@avazal/mail`. `OutgoingEmail`, `MessageId`, `mime.ts`, `replyRecipients`, and `replyMessage` live in `@avazal/mail` as planned.
- The repo calls the caller `Session` from `@avazal/schema/mail`, not `Actor`. Services take `Session` first.
- Tables in this repo key on `id`, not `internal_id`. `mail_outbox.id` is the `mout_` id and nothing addresses the row by a handle.
- Outbox jobs go to a new standard SQS queue, `mail-outbox`, read from `OUTBOX_QUEUE_URL`. The mail queue is FIFO, and FIFO queues ignore per-message `DelaySeconds`.
- `mail_drafts` gains `outbox_id` and `send_edited`. The edited flag is computed when the reply is enqueued, because the gap values are gone by the time the outbox row reaches `sent`.
- `mail_outbox.settled_at` records that `OutboxSources.settled` ran. The sweep replays settlement for terminal rows still unsettled after a one-minute grace, so a crash between the status write and settle cannot strand a draft.
- A retry moves the row back to `scheduled` with `attempts` above zero and no `last_error`; `SendFailure` only holds terminal reasons.
- `@avazal/mail` reaches AI draft state through a port, `OutboxSources`, that `@avazal/ai` implements, the same way `ReadyMessages` works. A domain package never imports another.
