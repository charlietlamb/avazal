# Sending health plan

Avazal helps a new domain reach the inbox through real 1:1 mail, never a warm-up network. Users see why mail is failing and how to fix it, and get blocked from sends that would hurt them. The PRs land in order as SH-0 to SH-6 on `feat/sending-health`. This plan absorbs SEND-6 from `docs/plans/mail-send.md`. Deferred work goes to `TODO.md`.

The research and product write-up is at https://claude.ai/artifact/4jT2qADYnLHoX48ya6ddDi.

## How to read this

Same conventions as `docs/plans/gmail-sync.md` and `docs/plans/mail-send.md`. One box is one unit of work and names its evidence. A PR is verified only when its unit, live, and perf boxes are all checked. Rules for services, ids, schema, errors, and the HTTP API come from the `repo-map`, `effect-service-design`, `effect`, and `effect-composition` skills. Web work follows `charlie` and `frontend`.

## Decisions

- Code lives in a new `@avazal/deliverability` package that depends on `@avazal/mail`, `@avazal/schema`, `@avazal/db`, and `@avazal/ids` exports, the way `@avazal/ai` does. Mail keeps sync and send.
- Google is the only external provider. DNS checks use the system resolver. Link safety uses Google Web Risk. Reputation data uses Google Postmaster Tools v2. No Spamhaus, SURBL, URIBL, Validity, or seed vendors.
- No 0 to 100 score. Every item is `good | watch | action | not_enough_data | not_applicable` and the domain state is the worst item.
- No inbox placement claims. The strongest send-time message is "No known problems with this email".
- Statistics and suppressions are per account. No model or statistic is computed across users, to stay within Google's Limited Use policy.
- DMARC aggregate reports to an Avazal mailbox are deferred to `TODO.md`.
- Services take `Session` first. Rules are pure functions that take `now`. Effect 3.22 `Context.Tag` plus `XLive` layers with `Effect.fn` methods and `TestX` layers.

## Program checklist

- [ ] One owner builds the stack in order on `feat/sending-health`, one PR per section, stacked.
- [ ] Run `bun run check`, `typecheck`, `knip`, `test`, and `test:integration` before every push. Hooks on. Run gates from your own worktree; biome and knip trip on nested `.claude/worktrees`. Generate `apps/web/src/routeTree.gen.ts` if missing.
- [ ] Live boxes run on your own stack on `127.0.0.1` with non-default ports and your own database and queue names, never `localhost`, since browser cookies ignore the port. Use the sandbox test org (`DEV_SANDBOX=true`, `bun run db:seed`, "Use test org") and gmail-fake.
- [ ] Never run `docker compose up` for the shared LocalStack from a worktree. It recreates `avazal-localstack` and drops other sessions' queues.
- [ ] UI goes straight into the app with existing tokens. No Paper step.
- [ ] No `//` comments. No AI attribution in commits or PR bodies.
- [ ] Land each PR on `main` as soon as it is green: fetch, rebase onto the latest `origin/main`, gates, `git push origin HEAD:main`, close the PR naming the main commit. Regenerate any migration whose number another PR took.

## Package and domain types (SH-0)

No user-visible change.

- [x] Create `packages/deliverability` with `src/domain`, `src/ports`, `src/repositories`, `src/services`, and `tests`, its `package.json` exports per module, no barrels. Add it to the workspace, `turbo.json`, and `knip`. Evidence, `bun run knip` clean.
- [x] `packages/schema/src/mail/sending/deliverability.ts`: `HealthState` literal, `HealthItem` (`id`, `state`, `title`, `detail`, `evidence`, `fix?`), `DomainHealth` (`domain`, `state`, `items`, `checkedAt`), `SendVerdict` (`blocks`, `warnings`, `slot?`), and `Capability` (`mail | postmaster`) with `scopesFor(capabilities)` and `hasCapability(scope, capability)`. Types derive with `typeof X.Type`. Evidence, schema unit tests.
- [x] `worstOf(states)` and `summarise(items)` are pure with table tests, including that `not_enough_data` never rolls up to `good`.
- [x] Bounded rates use a Wilson interval helper. `good` only when the upper bound is below the threshold. Evidence, table tests for 0 of 50, 1 of 212, 10 of 10.
- [x] Migration adds three tables in `packages/db/src/schema/mail/`, registered in `schema.ts`:
  - `mail_delivery_failures` keyed by (`report_message_id`, `recipient`), with `account_id`, `organization_id`, `outbox_id` nullable, `sent_message_id` nullable, `status_code`, `class` (`hard | soft | policy`), `receiver`, `diagnostic`, `reported_at`.
  - `mail_recipient_suppressions` keyed by (`account_id`, `address`), with `reason`, `source_report_message_id`, `expires_at` nullable, `created_at`.
  - `mail_sending_domains` keyed by (`organization_id`, `domain`), with `checks jsonb`, `postmaster jsonb` nullable, `checked_at`.
  - jsonb columns encode with `Schema.encodeSync` and decode whole rows with `Schema.decodeUnknownSync`, like `packages/mail/src/repositories/outbox/outbox.ts`.
- [x] One repository per table under `packages/deliverability/src/repositories/`, returning `Option`.

## Domain health check (SH-1)

Absorbs SEND-6.

- [x] `DnsResolver` port with a Node `dns.promises` adapter and a `TestDnsResolver` of fixed records. Config `DNS_RESOLVER_TIMEOUT_MS`.
- [x] Pure checks with table tests against RFC 7208 and Google's Workspace docs:
  - SPF: exactly one record, parses, at most 10 DNS-querying terms counted through nested includes, at most 2 void lookups, includes `_spf.google.com`, ends `~all` or `-all`.
  - DKIM: a record at `google._domainkey.<domain>`, RSA key at least 1024 bits with 2048 preferred, not `rsa-sha1`. Missing means Workspace signs with Google's default domain and DMARC can't align. Copy says so.
  - DMARC: record at `_dmarc.<domain>`, policy, `sp`, `rua` present, `pct` accepted but not required.
  - `gmail.com` and `googlemail.com` return `not_applicable` with "Managed by Google".
- [x] Each failing check returns the exact record to add or change.
- [x] `SendingHealth.domain(session, domain)` runs the checks, stores a `mail_sending_domains` row, and returns `DomainHealth`.
- [x] A daily `CheckSendingDomains` `MailJob` re-checks every domain with a connected account, on the local schedule and the EventBridge schedule in `infra/server.sh`. A health change emits a mail event once per account on that domain.
- [x] The check also runs when a Gmail account connects, from `ConnectMailbox.onAccountLinked`.
- [x] `sending-health` HTTP API group in the four usual places: `packages/schema/src/mail/sending/sending-health.ts` with `.middleware(Authentication)`, `.add()` in `packages/schema/src/api/avazal-api.ts`, handlers in `apps/server/src/routes/settings/sending-health.ts`, and `HttpApiBuilder.group` in `apps/server/src/routes/api.ts`. Service layers wired in `apps/server/src/mail-live.ts`.
- [x] Web: a Sending health entry in `SETTINGS_GROUPS` under Mail, route `apps/web/src/routes/_authed/settings/sending-health.tsx`, one block per domain, item rows with state pills, fixes with copy buttons. A one-time card after connect when DKIM is missing. Evidence, Chrome screenshots light and dark for a `gmail.com` user, a healthy domain, and a domain missing DKIM.

## Bounce intelligence (SH-2)

- [x] Gmail adapter: `ProviderBody` gains `deliveryReport?: { status, action, finalRecipient, diagnosticCode?, remoteMta?, originalMessageId? }[]`, filled in `packages/gmail/src/messages/body.ts` from `message/delivery-status` and `text/rfc822-headers` parts, which extraction drops today. Evidence, unit tests on recorded Gmail mailer-daemon and Outlook NDR fixtures.
- [x] Pure classifier from RFC 3463 codes: `5.1.x` hard, `4.x.x` soft, `X.7.x` policy. Named Gmail codes get plain copy: `5.7.1` likely unsolicited, `4.7.28` unusual rate, `5.7.26` DMARC, `5.7.27` SPF, `4.7.30` DKIM, `4.7.32` alignment, `5.7.25` PTR. Outlook `5.7.515`. Evidence, table tests.
- [x] A `RecordDeliveryFailures` step runs after `storeBodies` in hydrate through a port in mail that deliverability implements, the way `ReadyMessages` is wired. It links to our sent message and outbox row by Message-ID and writes `mail_delivery_failures`. Hard bounces write `mail_recipient_suppressions`. Hydrate stays fetch-and-store.
- [x] A thread-tab rule in `packages/ai/src/domain/labels/tabs.ts` keeps delivery reports out of Updates and stops a bounce pulling its thread out of Waiting. Reports already skip Needs reply through `no_reply_sender` and `auto_submitted`.
- [x] Thread detail gains `deliveryFailures` per sent message. The reader shows a quiet line under the sent message, e.g. "Rejected by outlook.com as suspected spam (5.7.515)", linking to Sending health.
- [x] The top-bar status rule in `apps/web/src/mail/data/mailbox-status.ts` gains a lower-priority state below Degraded for recent, unacknowledged policy rejections with a link to Sending health. Healthy accounts show nothing.
- [x] Sending health gains bounce rate over 30 days with the Wilson rule and policy rejections by receiver.
- [x] gmail-fake returns delivery reports for configured addresses. The sandbox seed adds a bounced send and a policy rejection through a new seed case.
- [x] Integration test on gmail-fake: send to a bouncing address, the report syncs, the failure and suppression rows exist, the thread shows "Not delivered" and stays in Waiting.

## Send-time checks (SH-3)

- [x] `WebRisk` port with a Google Web Risk Lookup adapter (`WEB_RISK_API_URL`, `WEB_RISK_API_KEY` as `Config.redacted`) and `TestWebRisk`. Cache verdicts per URL for the API's returned expiry.
- [x] Pure `verdict(input, now)` over the draft and account history with table tests.
  - Blocks: recipient suppressed, recipient domain has no MX or A, sender domain failing DMARC alignment, over Workspace limits (2,000 messages, 3,000 unique external recipients a day, 500 recipients per API message), Gmail-blocked attachment types, link flagged by Web Risk.
  - Warnings: recent policy rejections from the recipient domain, public URL shortener, hidden text or link text that names a different domain than its target, fake `Re:` or `Fwd:` on a new thread, many recipients from a personal mailbox.
- [x] `POST /v1/mail/sending-health/verdict` returns `SendVerdict` for a compose or reply draft.
- [x] Compose and reply send payloads gain `acknowledged: WarningId[]`. The server re-runs the verdict on send and only rejects unacknowledged blocks and hard blocks. Hard blocks are domain errors mapped in `apps/server/src/routes/mail/compose-errors.ts` and `draft-errors.ts` to transport errors `RecipientSuppressed`, `SenderAuthFailing`, and `SendLimitReached`.
- [x] Web: ⌘↵ fetches the verdict first. Blocks open `ConfirmDialog` from `@avazal/ui` listing what's wrong with "Send anyway" where an override is allowed. Warnings show inline above the send button. No verdict UI when there's nothing to say.
- [x] `apps/web/src/errors/error-copy.ts` gets one `ERROR_COPY` row per new error and a new `ErrorAction` `fixSendingHealth`. `apps/web/src/errors/app-error.ts` decodes the new tags.
- [x] AI drafts: new `DraftRule` entries in `packages/ai/src/domain/drafts/check-draft.ts` for shorteners, fake `Re:`, and hidden text, so the draft regenerates before the user sees it.
- [x] Integration tests: a suppressed recipient is rejected, an acknowledged warning sends, a Web Risk hit in the fake blocks.

## Ramp governor (SH-4)

- [x] Pure `rampSlot(history, now)`: a per-account budget for mail to new contacts that starts at 20 a day in week one and grows about 20 percent a week for 6 weeks, held flat while any hard bounce or policy rejection happened in the last 7 days, and spread across working hours with no bursts. Replies and existing threads never count. Config `RAMP_START_PER_DAY`, `RAMP_WEEKLY_GROWTH`, `RAMP_WEEKS`. Evidence, table tests across week boundaries and a DST change.
- [x] A new contact is an address with no prior thread with the account. The account's ramp start is its first outbox send or the domain's first check, whichever is earlier.
- [x] The verdict computes the slot and the caller passes it to `Outbox.enqueue` as `sendAt`. `enqueue` is unchanged. Over budget means scheduled for the next free slot, with a toast naming the time.
- [x] Sending health shows "Week 2 of 6, 38 of 40 new contacts today" and the next free slot.
- [x] If Send later from SEND-3 is on main, deferred sends appear in its Scheduled view. If not, they appear in Drafts as scheduled. Note which in the PR.
- [x] Integration test: the 21st new-contact send on day one is scheduled for the next working day, replies send immediately.

## Spam rescue (SH-5)

- [x] Pure `rescueCandidate(message, account)`: in SPAM, received in the last 30 days, and from an address the account has a thread with or a sent message to. Table tests.
- [x] The sync already lists spam where needed. If not, a bounded scan of SPAM through the existing provider port on the account's sync cadence, within the Gmail quota.
- [x] Thread actions gain `notSpam` on the `inbox` field, pushed through the existing pending-changes path to the `moveToInbox` Gmail operation. Actions that move more than one label and the spam-to-inbox folder change are added where `packages/mail/src/domain/thread-actions.ts` only handles one today.
- [x] A "Possibly not spam" folder sits beside Drafts with a total count, shown only when non-empty. One action moves a thread to the inbox and marks it not spam in Gmail.
- [x] gmail-fake files configured senders into SPAM. The sandbox seed adds one candidate.
- [x] Integration test: a known contact's message in SPAM appears in the folder, `notSpam` moves it in the fake and the echo is silent.

## Google Postmaster and permissions (SH-6)

- [ ] Confirm the Postmaster v2 scopes from Google's docs: which allows `domains.create`, `getVerificationToken`, and `verify`, and whether `postmaster.traffic.readonly` covers `domainStats.query` and `getComplianceStatus`. Record the sensitivity tier. Evidence, links in the PR body.
- [x] `scopesFor(["mail"])` builds `GMAIL_SCOPES` in `packages/auth/src/auth.ts`. The Gmail provider sets `authorizationUrlParams: { include_granted_scopes: "true" }`, so a plain Reconnect never drops Postmaster.
- [x] `LinkedAccount` gains `scope` from `account.scope` (comma-joined). Deliverability reads capabilities through it with `hasCapability`. No query on the account table outside auth.
- [x] `ConnectMailbox.onAccountUpdated` only reads scopes; it also fires on every token refresh.
- [x] Web `updatePermissions(capability)` in `apps/web/src/lib/auth/auth-client.ts` calls `oauth2.link({ providerId: "gmail", scopes: scopesFor(["mail", capability]), callbackURL, errorCallbackURL })` with Sending health as both URLs, since Better Auth's link `scopes` replaces the provider defaults. A Postmaster `access_denied` gets its own copy.
- [x] Shared `PermissionRequired` transport error in `packages/schema/src/errors.ts` with the missing capability, status 403. `ERROR_COPY` row "Avazal needs permission to read Google Postmaster" with an `updatePermissions` `ErrorAction`.
- [x] `PostmasterProvider` port with a Google v2 adapter (`POSTMASTER_API_URL`) and a fake. Domain setup: `domains.create`, `getVerificationToken` shown as a TXT card with copy, `verify` polled. A domain owned by another Google account shows "Ask your admin to add you in Postmaster Tools" with steps.
- [x] A daily `PullPostmaster` `MailJob` stores spam rate, auth success, delivery errors by reason, and the compliance verdict in `mail_sending_domains.postmaster`. Days with no data show `not_enough_data`, never `good`.
- [x] Picking a different Google account at consent is detected on the callback, the extra account row is unlinked, and the user is told to pick the connected account.
- [x] Partial grants keep mail working and leave Postmaster `not_applicable` with the button.
- [x] gmail-fake records requested scopes, echoes them in the token response, and serves a fake Postmaster v2 API. The permission flow runs against gmail-fake only, since the sandbox account has no Google login.
- [x] Integration tests: connect asks for mail scopes only, Update permissions re-links the same row with the full set, partial grant, `PermissionRequired` before and not after, first Postmaster pull.
- [x] E2E: an `apps/server/scripts/e2e` fake-Gmail script plus a Chrome walkthrough of the button, consent, TXT card, and first data load, screenshots light and dark.

## What not to build

- A 0 to 100 score or an inbox probability.
- Google domain and IP reputation tiers. Google is retiring them.
- Spam-word, capitals, or text-to-image warnings.
- Open tracking.
- Role-address or first-contact penalties.
- Seed placement tests or a cross-user panel.
- Any warm-up network or synthetic engagement.

## Operator tasks, outside the stack

- [ ] Add the Postmaster scopes to the OAuth consent screen and the verification submission once SH-6 confirms them.
- [ ] Create a Web Risk API key in the Google Cloud project and add `WEB_RISK_API_KEY` to Infisical and Secrets Manager.

## Appendix. Build notes

Decisions made while building, where the code or the platform forced a shape the body does not name.

- Branches are `feat/sending-health-0` to `feat/sending-health-6`, one per section, each landed on `main` as it goes green.
- SH-0. The workspace glob `packages/*`, turbo's root tasks, and knip's workspace detection pick up `@avazal/deliverability` with no config edits. `bun run knip` is clean.
- SH-0. `HealthItem.evidence` is a display string, such as the record found or "3 of 212 in 30 days". `fix` is `{ summary, record? }` with `record` the exact `TXT` host and value to publish.
- SH-0. `SendVerdict.blocks` carry `overridable`, so a block that allows "Send anyway" and a hard block share one shape. `slot` is `{ sendAt }`.
- SH-0. `scopesFor` always adds `openid` and `email`. `hasCapability` checks only the capability's API scopes, because Google echoes identity scopes as `userinfo.email` rather than `email`.
- SH-0. `rateState(count, total, threshold)` is `good` only when the Wilson upper bound is below the threshold, `action` when the lower bound reaches it, `watch` when the observed rate reaches it, and `not_enough_data` otherwise.
- SH-0. `mail_sending_domains.checks` stores the DNS `HealthItem`s. `postmaster` gets its schema in SH-6.
- SH-1. The DNS adapter is `SystemDnsResolverLive`, a small RFC 1035 client over UDP with TCP fallback that asks the system's configured nameservers from `dns.getServers()`. Bun 1.3.14's `node:dns` `resolveTxt` returns each character-string of a TXT record as its own record, so a 2048-bit DKIM key read as three broken records and could not be told apart from three SPF records. `resolveAny` merges every TXT record into one. The wire codec in `src/domain/dns-wire.ts` is pure and unit tested.
- SH-1. Checks are pure over a `DnsAnswers` map. `pendingLookups(domain, answers)` names the next lookups, so the SPF walk through nested includes, `redirect=`, `a`, `mx`, and `exists` stays pure and the service fetches rounds until nothing is pending.
- SH-1. A failed DNS lookup makes that item `not_enough_data`, never an error.
- SH-1. `sending_health.changed` is emitted only when a stored state changes, not on a domain's first check, so connecting an account adds no event to its stream. Events lock the account row first, like every other event writer, after an integration run showed a deadlock against backfill.
- SH-1. The connect hook enqueues `CheckSendingDomains { accountId }` instead of resolving DNS inside the OAuth callback.
- SH-1. The resolver is chosen at the composition root, `apps/server/src/app.ts`. The worker test harness provides `TestDnsResolver({})`.
- SH-1. The one-time DKIM card sits on Connected accounts, where Connect Gmail returns. "Not now" is remembered per domain in `localStorage`.
- SH-1. `bun --cwd packages/deliverability check-domain <domain...>` runs the real checks against live DNS.
- SH-2. The Gmail and Outlook report fixtures in `packages/gmail/tests/fixtures/delivery-reports.ts` are built in the Gmail API's shape from real report formats, not recorded from a live mailbox. The Gmail one carries `message/delivery-status` as header-only sub-parts and the Outlook one carries it as body text plus `text/rfc822-headers`, so both shapes are parsed.
- SH-2. `mail_messages.delivery_report` marks a stored report. `storeBodies` sets it in the same transaction as the body, so classification sees it.
- SH-2. The tab rule in `tabs.ts` files a report under Other, ahead of rules and overrides. Thread facts rank reports below real mail when picking the latest, inbound, and classified message, so a bounce never makes the owner's send look answered and the thread stays in Waiting.
- SH-2. A report links to our send by its original Message-ID, then by the report's `In-Reply-To`. The receiver is the recipient's domain.
- SH-2. Classes: `X.7.x` policy, `5.1.x` hard, everything else soft. Only hard failures write suppressions. A named code in the diagnostic wins over a generic `Status`, so `5.0.0` with `550 5.7.26` reads as DMARC.
- SH-2. The bounce rate counts hard-bounced recipients against recipients of synced sent mail in 30 days, so mail sent from Gmail directly counts too.
- SH-2. A message with delivery failures opens by default in the reader, so its "Not delivered" line shows without a click.
- SH-2. The status line reads the newest policy rejection from `DomainHealth.lastPolicyRejectionAt`. "Review" acknowledges it in `localStorage`.
- SH-3. `WEB_RISK_API_KEY` is optional. Without it, Web Risk logs "not configured" once and flags nothing. `WEB_RISK_API_URL` defaults to `https://webrisk.googleapis.com`. The key goes in the `x-goog-api-key` header, not the query string. Unsafe verdicts are cached until the API's `expireTime`, and safe ones for 5 minutes.
- SH-3. gmail-fake serves `GET /v1/uris:search` for URLs flagged with `flagUnsafe(url)`, so tests point `WEB_RISK_API_URL` at the fake.
- SH-3. The send path reviews through a `SendGuard` port in `@avazal/mail` that `@avazal/deliverability` implements. `Compose` and `ReplySender` call it before `Outbox.enqueue`, and `enqueue` is unchanged. `Compose.preview` and `ReplySender.preview` build the same `OutgoingEmail` for `POST /v1/mail/sending-health/verdict`, which takes `{ _tag: "compose", composeId }` or `{ _tag: "reply", threadId, reply }`.
- SH-3. Hard blocks are a suppressed recipient, failing DMARC, Workspace limits, and a blocked attachment type. Overridable blocks are an unreachable recipient domain and a Web Risk hit. "Failing DMARC" means SPF and DKIM both need action and the DMARC record says `p=quarantine` or `p=reject`, read from the stored check.
- SH-3. Beyond the three named errors, there are two transport errors: `AttachmentBlocked` 422, and `SendNeedsConfirmation` 409, which carries the unacknowledged blocks.
- SH-3. On the web, a hard block shows its reason inline in the compose or draft footer. Only overridable blocks open `ConfirmDialog` with "Send anyway". Warnings show inline, and a second ⌘↵ on unchanged fields sends with them acknowledged. App shortcuts ignore keys inside an alert dialog, so Escape closes the dialog and not the compose.
- SH-3. Blocked attachments are checked in the pure verdict. They will be wired in when SEND-5 attachments reach `OutgoingEmail`, and today's `draftOfEmail` passes no names.
- SH-3. The URL shortener list lives in `@avazal/schema/deliverability` as `URL_SHORTENER_HOSTS`, so the AI draft rules and the verdict share it.
- SH-3. The worker test harness resolves every MX lookup, so existing compose tests don't trip the unreachable-domain block.
- SH-4. Each week's budget is `round(20 × 1.2^week)`, so 20, 24, 29, 35, 41, 50, and after week 6 there is no limit. A hard bounce or policy rejection in the last 7 days holds the budget at the week of the incident. New-contact sends are spaced evenly across the working day, with a 24-minute gap at 20 a day.
- SH-4. Config, all with defaults: `RAMP_START_PER_DAY` (20), `RAMP_WEEKLY_GROWTH` (1.2), `RAMP_WEEKS` (6), and `RAMP_WORKDAY_START_HOUR` (9), the local hour when a day's budget rises. The e2e stack runs 3 a day with the day starting at midnight. The worker test harness runs 20 a day the same way.
- SH-4. Working hours follow the sender's browser time zone, sent as `timeZone` with each verdict and send. Without one, the server uses UTC. `zoned-time.ts` moved from the web app to `@avazal/schema/zoned-time` so the server and the browser share it.
- SH-4. A user-picked send time wins over the ramp slot. The slot only applies to "Send now".
- SH-4. `mail_sending_domains.first_checked_at` (migration 0017, backfilled from `checked_at`) records the domain's first check for the ramp start.
- SH-4. A send counts against the ramp when it isn't a reply and any recipient has no earlier message with the account. The count is computed from `mail_outbox` rows from the last 8 days and ahead. `enqueue` is unchanged.
- SH-4 (superseded 2026-10-20, see `docs/plans/send-limits.md`: warm-up is advice only, a `warm_up_pace` warning, and never holds a send). Only a send past the day's new-contact budget is held, to the next free slot from the next working day's opening. Under budget, Send sends now at any hour. Working hours and spacing only spread the held sends.
- SH-4. Each sending domain has a Warm-up switch in Sending health (`mail_sending_domains.warm_up`, migration 0022; off by default since migration 0023, which also turned it off for existing domains, because Send should always send unless the user opts in; `POST /v1/mail/sending-health/:domain/warm-up`). Off means no ramp slot for that domain.
- SH-4. A held send's toast has Send now, which calls `POST /v1/mail/outbox/:outboxId/send-now`. `Outbox.sendNow` moves a still-scheduled row to now and wakes the worker. A sent or cancelled row answers `AlreadySent`.
- SH-4. Send later from SEND-3 is on main, so ramp-deferred sends appear in its Scheduled view. The existing toast names the time, as in "Sends tomorrow at 9:00 AM".
- SH-5. Incremental sync already stores spam, since Gmail history covers every label. Backfill gains a `spam` phase between `headers` and `sentBodies`, listing `in:spam` with `includeSpamTrash` over the same 30-day window and page size, so mail filed before connect is found too.
- SH-5. `rescueCandidate` lives in `@avazal/mail/spam-rescue`. Contacts are senders of another thread not in spam, plus recipients of sent mail. The rescue rows are computed with the inbox page, and `InboxPage.rescue` carries the count.
- SH-5. `ACTION_EFFECTS` now lists the labels each action adds and removes, its Gmail operation, and which messages it targets. `notSpam` targets the thread's SPAM messages, removes SPAM, adds INBOX, and pushes `moveToInbox`. Pending actions over a synced header recompute the folder, so spam goes to the inbox.
- SH-5. In the folder, the reader shows "Gmail put this in spam, but you've written to … before." with a Not spam button. The sidebar entry sits below Views rather than beside Drafts, since it appears with the inbox page and an entry above the views would shift the sidebar on every first load. It hides once the count reaches 0. Compose drafts list only in Drafts, not in every folder.
- SH-5. gmail-fake `fileAsSpam(address)` files later mail from that sender as SPAM and UNREAD. The sandbox seed adds "Updated term sheet" from Maya Chen in spam.
- SH-6. Scopes, from the Postmaster Tools v2 discovery document (`https://gmailpostmastertools.googleapis.com/$discovery/rest?version=v2`): `postmaster.domain` covers `domains.create`, `get`, `list`, `verify` and `getVerificationToken`. `postmaster.traffic.readonly` covers `domainStats.query`, `batchQuery` and `domains.getComplianceStatus`. `postmaster` is read and write for everything, and `postmaster.user` covers domain users. Avazal asks for `postmaster.domain` and `postmaster.traffic.readonly`. The sensitivity tier isn't stated in Google's public scope list or the Postmaster setup guide. The Cloud console shows it when the scopes are added to the consent screen, which is the operator task below.
- SH-6. Connect asks for `openid email gmail.modify` with `include_granted_scopes=true`. Update permissions links again with the full set, and Google returns every granted scope, so a later plain Reconnect keeps Postmaster.
- SH-6. Scopes live on `mail_accounts.scope` (migration 0019), copied from the auth row by the account hooks. Deliverability reads them through `SendingMailbox.scope` with `hasCapability`. `onAccountUpdated` only records the scope and clears the request marker, with no Google call, since it also fires on every token refresh.
- SH-6. Wrong-account detection: `POST /v1/mail/sending-health/permissions` stamps `mail_accounts.permission_requested_at` before the web calls `oauth2.link`. A new Google account linked within 10 minutes of that is rejected with `wrong_account`, its auth row is deleted, and the callback lands on Sending health with the error. Linking the same account clears the stamp for all of the user's mailboxes.
- SH-6. Better-auth runs `account.create.after` hooks after the callback has already chosen its redirect, so a hook rejection rejects `auth.handler` itself. `handleAuth` now turns that into the same failure redirect. A refused consent (`?error=access_denied`) used to go to better-auth's own `/api/auth/error`. It now returns to the link's `errorCallbackURL`, read from better-auth's stored state by `consentErrorUrl` in the auth package. Both fixes also cover plain Connect.
- SH-6. `PostmasterProvider` is a port in deliverability with the Google v2 adapter `GooglePostmasterLive` (`POSTMASTER_API_URL`, default `https://gmailpostmastertools.googleapis.com`). A 403 with `ACCESS_TOKEN_SCOPE_INSUFFICIENT` reads as a missing permission. Any other 403, or a 409 on create, reads as owned by another Google account. A 400 or 412 on verify means the record isn't published yet.
- SH-6. `POST /v1/mail/sending-health/:domain/postmaster` drives setup one step at a time: get, then create, then fetch the TXT token, then verify. Once verified it pulls 7 days of daily stats and the compliance verdict. The web calls it from the card, then every 15 seconds while verifying. The stored record is `mail_sending_domains.postmaster` with status, account, token, per-day spam rate, SPF, DKIM and DMARC rates, delivery errors by reason, compliance and `pulledAt`.
- SH-6. Spam rate under 0.1% is good, 0.3% and above is action, and anything between is watch. A compliance verdict of needs work lowers good to watch. Days with no spam rate leave the item `not_enough_data`.
- SH-6. `PullPostmaster` runs daily, locally and on the scheduler (`infra/server.sh`), for every verified domain whose mailbox still has the scope.
- SH-6. Only Gmail mailboxes get Postmaster. Sandbox mailboxes and `gmail.com` addresses show no Postmaster item.
- SH-6. gmail-fake now models consent: it records requested scopes, honours `include_granted_scopes`, tracks grants per Google identity, and echoes them in token responses. Controls are `signInAs`, `consentAs` for one consent, `denyScopes`, `refuseConsent`, and `postmaster.publishTxt`, `setStats`, `setCompliance` and `forbid`. The e2e fake script exposes them on its control port.
- SH-6. `auth-client.ts` holds `linkCapability(capability)`, the `oauth2.link` call with the full scope set and Sending health as both URLs. `updatePermissions(capability, accountId?)` in `apps/web/src/settings/members/update-permissions.ts` stamps the permission request first, then links. The `updatePermissions` error action and the card's Give access button both go through it.
