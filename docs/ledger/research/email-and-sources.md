# Email without Google's audit, and the next sources

**Status: research for Charlie to choose from. Nothing is built or bought.** This answers priority 5 in [the principles](../principles.md): "Find a hosted Gmail connector that avoids Google's app review and security audit, at roughly a $20/month flat price for 20–30 accounts. Research other worthwhile sources too." Charlie, 2026-12-07: "Gmail has a very long application process ... you have to get a security audit, it costs a couple grand ... ideally something which is very easy, like $20 a month or something, and you can just plug and play and add like 20 or 30 accounts." Every price and policy below was read from the vendor's or Google's own page on 2026-12-07 unless a different date is given.

## Answer

- **Gmail: use Unipile's hosted auth behind our existing Gmail source.** Its own Google app is CASA Tier 2 verified and included in the per-account price on every plan, it posts a webhook for every new mail, and it hosts data only in France. It costs €49/month for up to 10 accounts and about €150/month (~$165) at 30. No vendor reads restricted Gmail scopes for 20–30 accounts at a flat ~$20/month. The only option near that is Composio, whose shared app asks for full mailbox delete access and meters usage per call.
- **Next sources, in order: Intercom, then X DMs.** Both have official APIs with push delivery and are cheap to run. Build each only when a customer asks (principles 2 and 3).
- **Keep the current Google app running meanwhile.** It works for up to 100 users with Google's warning screen, which covers 20–30 accounts today.

## What we capture today

The Ledger Gmail source doesn't talk to Google itself. It reads the Workspace mail mirror through one port, `GmailFeed` (`packages/ledger/src/sources/gmail/gmail-feed.ts`), with three members: `mailboxes(org, user)`, `page({ mailboxId, after, since, limit })` and a `changed` stream. The live adapter (`apps/server/src/adapters/ledger-gmail-feed.ts`) serves pages from Workspace's synced mail and sets `changed` to `Stream.never`, so `GmailSync` sweeps every 15 seconds.

- **Google app.** Workspace's own `gmail` OAuth provider (`packages/auth/src/auth.ts`) requests `gmail.modify`, a restricted scope. `docs/plans/trust.md` T6 still lists "Google OAuth verification and CASA for `gmail.modify`" as open, so users see Google's unverified-app warning.
- **What is kept.** `deliveryOf` (`gmail-relevance.ts`) drops spam, trash and automated mail and keeps messages the owner sent or that carry one of the chosen labels (Inbox, Important, Starred). It strips quoted text and signatures.
- **What is stored.** One `gmail.message.received` or `.sent` event per message (`gmail-adapter.ts`): subject, sender, to, cc, labels, `important`, thread, a `replies_to` ref to the thread root and the addressee. Intake, linking and the Inbox see only this shape.

So a new provider only has to implement `GmailFeed` and its connect step. Intake, the adapter, the store, linking and the Inbox don't change.

## Hosted Gmail connectors

"Their app" means users consent to the vendor's verified Google project, so we need no Google verification or CASA. "Our app" means we register and verify our own Google project, which is today's problem.

| Vendor | Whose Google app reads Gmail | 20–30 accounts, per month | New-mail push | Data and privacy | Verdict |
|---|---|---|---|---|---|
| **Unipile** | Theirs, CASA Tier 2, included on every plan; consent shows "Unipile" | €49 up to 10, then €5 per account: ~€150 (~$165) at 30 | Yes, `mail_received` webhook with the full mail | France only (Scaleway, OVHcloud), SOC 2 Type II, GDPR processor with DPA | **Recommended** |
| Composio | Theirs (managed app), but it requests `https://mail.google.com/` (read, send, permanently delete) | Free plan has 10,000 tool calls a month; Standard is $18 per seat (listed "coming soon") with 10,000 calls per seat, then $0.005 a call. Trigger events aren't priced on the page, so 30 busy inboxes is an unknown | Yes, realtime on managed auth | SOC 2 Type II, ISO 27001; no stated region; shared Google quota, "not recommended for scaling" | Cheapest floor, worst consent screen |
| Nylas | Theirs only with the Accelerator add-on (Tier 3 CASA); otherwise ours | Pro Annual $43 for 25, +$1.75 each, plus Accelerator $2,400/yr: ~$250/month | Yes, message webhooks on every plan | Region not stated on the pricing or shared-app pages; app has to be on annual Pro | Works, 10× the budget |
| Pipedream Connect | Unclear: Pipedream says its own OAuth client can't be used by Connect workflows, and support didn't answer publicly about restricted Gmail scopes | Startup $150 ($99 annual), 100 users included | Gmail trigger via Pub/Sub | SOC 2 Type 2, GDPR | Unconfirmed, don't rely on it |
| Aurinko | Ours. Their FAQ says they don't provide a shared Google app | $1–2 per account | Yes | — | Doesn't remove the audit |
| Nango | Ours ("You will need to pass a security review to go live") | — | Via our Pub/Sub | — | Doesn't remove the audit |
| Paragon | Ours, as its Gmail page describes auth "white-labeled" on your domain; sales-led pricing | Contact sales | Yes | Cloud or self-host | Doesn't remove the audit |
| Merge (Unified, Email) | Not confirmed; priced out regardless | $650 for 10, then $65 each: ~$1,950 at 30 | Webhooks | US, EU or APAC by request | Out on price |

Vendor sources, all read 2026-12-07: [Unipile pricing](https://www.unipile.com/pricing-api/), [Unipile docs](https://developer.unipile.com/), [Composio pricing](https://composio.dev/pricing), [Nylas pricing](https://www.nylas.com/pricing/), [Pipedream pricing](https://pipedream.com/pricing), [Aurinko](https://www.aurinko.io/), [Nango Google Mail](https://docs.nango.dev/integrations/all/google-mail), [Paragon Gmail](https://www.useparagon.com/connectors/gmail), [Merge pricing](https://www.merge.dev/pricing).

Two caveats apply to every "their app" row:

- **The consent screen names the vendor.** Unipile and Nylas both say custom branding needs your own verified app. Users will see "Unipile wants to access your Google Account".
- **One supplier holds every connection.** If the vendor's Google project is suspended or loses verification, every mailbox disconnects at once. Moving to another app later means each user reconnects, because tokens can't move between OAuth clients (Nylas documents this). Aurinko gives this as its reason for not offering a shared app.

### Why Unipile

It's the only vendor whose verified Google app is included on the cheapest plan rather than a $2,400 add-on (Nylas), and whose consent asks for less than full delete access (Composio). Its mail webhook removes our 15-second sweep. The 7-day free trial needs no card, so we can test it before paying.

The cost is ~€150/month at 30 accounts, against the ~$20 Charlie hoped for. That price buys skipping Google's process. Doing it ourselves costs less per year (below) but takes about seven weeks.

### Mapping onto our source

| `GmailFeed` | Unipile |
|---|---|
| `mailboxes(org, user)` | Accounts we bound for this user. Hosted auth (`POST /api/v1/hosted/accounts/link` with `name` set to our user id) calls `notify_url` with `account_id` once the user connects |
| `page({ after, since, limit })` | `GET /api/v1/emails?account_id&after&cursor&limit&include_headers=true` (limit up to 250) |
| `changed` | The `mail_received` webhook, verified by a secret header we set on the webhook |
| `FeedMessage.labels` | `folders` and `role` (Unipile has no `labels` field; Gmail labels arrive as folders) |
| `FeedMessage.headers` | `headers` with `include_headers=true`, so `automatedRule` keeps working |
| `threadId`, `rootId` | `thread_id`, `in_reply_to` |

To confirm in the trial: that Gmail's `IMPORTANT` and `STARRED` labels appear in `folders`, because the label filter depends on them.

### Effort to switch

About three to four days, inside the Connectors area:

1. A `UnipileGmailFeed` layer implementing `GmailFeed` (an HTTP client, a cursor mapping and the folder-to-label mapping), plus a fake for hermetic tests.
2. The Gmail connector's `connect` returns a Unipile hosted-auth link instead of reading Workspace mailboxes. A `notify_url` route binds the mailbox through the existing `bindGmail`.
3. A webhook route that verifies the secret header and wakes `GmailSync` through `changed`.
4. One secret (the Unipile API key and DSN) in Infisical, and a disconnect that deletes the Unipile account.

Nothing in intake, the event shape, linking or the Inbox changes. Existing Gmail sources keep their ids because `bindGmail` hashes the mailbox id, so a reconnect through Unipile creates a new source; with no real users yet that's acceptable. Workspace mail (`/w`) keeps its own app, which is a separate decision.

## Doing it ourselves

- **What Google requires.** Every Gmail scope that reads mail is restricted, including `gmail.readonly` and `gmail.metadata`. A restricted app that stores or moves that data on a server needs restricted-scope verification plus a yearly CASA security assessment by an authorised lab ([Google: restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification); [Nylas's list of the 8 restricted Gmail scopes](https://developer.nylas.com/docs/provider-guides/google/google-verification-security-assessment-guide/), updated 2026-10-07).
- **Tier.** Google assigns AL1 (formerly Tier 2, a lab-reviewed self-assessment) or AL2 (lab-tested). Every app revalidates yearly ([Google: security assessment](https://support.google.com/cloud/answer/13465431)).
- **Cost.** TAC Security, Google's preferred lab, sells AL1 for $675–$855 and AL2 for $4,500–$5,400 ([TAC Security](https://casa.tacsecurity.com/site/home)). Relaticle paid $880.65 for AL1 in November 2026 ([Relaticle, 2026-12-02](https://relaticle.com/blog/casa-tier-2-al1-assessment-13-failed-requirements)). So "a couple grand" is an upper bound: a pass is about $900 a year plus the fixes.
- **Time.** Google estimates about 6 weeks for restricted-scope verification ([Google verification FAQ](https://support.google.com/cloud/answer/13463817)). Relaticle took 52 days from Google's first email to approval, 13 of them after its first submission, and needed eight fix PRs.
- **Without verification.** A published, unverified app works for any Google user, with a warning screen, a hidden app name and a hard cap of 100 users in total ([Google: OAuth app states](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview); [unverified apps](https://support.google.com/cloud/answer/7454865)). Testing mode is worse: 100 named test users, and their tokens expire after 7 days ([Google: app audience](https://support.google.com/cloud/answer/15549945)). A Workspace admin can mark our app Trusted, which lets their whole domain past the restriction ([Google Workspace: unverified apps](https://knowledge.workspace.google.com/admin/apps/authorize-unverified-third-party-apps)).

At 30 accounts, CASA AL1 (~$900/year) is cheaper than Unipile (~$2,000/year). The trade is seven weeks of Google's process and yearly revalidation against paying to skip it. **If Charlie wants the cheapest steady state, finish verification on the existing app and skip any vendor.** It's the same code we run today.

### Alternatives that avoid OAuth

| Route | Works? | Why not, or when |
|---|---|---|
| IMAP with an app password | Only with 2-Step Verification on, and admins who enforce security keys disable it. Google calls app passwords "discouraged" ([Google](https://knowledge.workspace.google.com/admin/security/how-2-step-verification-works-with-legacy-apps)); plain password IMAP ended in 2025 ([Google](https://knowledge.workspace.google.com/admin/sync/transition-from-less-secure-apps-to-oauth)) | We'd hold a password that opens the whole mailbox, with no scope or revocation from our side. Poor trust story |
| Auto-forwarding to an inbound address | Yes. The user adds our address, clicks a verification link Google mails to it, then forwards everything or a filter ([Gmail help](https://support.google.com/mail/answer/10957)) | No thread history, no labels or importance, and Workspace admins can turn forwarding off, which Google recommends as anti-exfiltration ([Google](https://knowledge.workspace.google.com/admin/security/monitor-the-health-of-your-gmail-settings)). A fallback for one important filter, not a primary path |
| Gmail add-on | Its message scopes are sensitive, not restricted, but only cover the message the user has open ([Gmail scopes](https://developers.google.com/workspace/gmail/api/auth/scopes)) | Can't see mail the user hasn't opened, so it can't feed the Inbox |

## Other sources

Ranked by value to the Inbox ("something big came up") against what it costs us to integrate. Slack, GitHub, Linear and Gmail already exist.

| Rank | Source | What it catches | Access and cost | Integration cost |
|---|---|---|---|---|
| 1 | **Intercom** | Customers raising problems, churn and upgrade questions: the clearest "something big came up" outside Slack | Webhooks on conversation topics, OAuth for other workspaces. A public app, listed or unlisted, needs Intercom's review; a private app on your own workspace doesn't ([Intercom](https://developers.intercom.com/docs/publish-to-the-app-store/review-publish-your-app)). No API fee | Medium: one OAuth connector and one webhook route, shaped like Linear |
| 2 | **X (Twitter) DMs** | Inbound DMs from investors, customers and press, which Charlie named | Pay-per-use since 2026-02-06: $0.010 per DM event read, with a `dm.received` webhook billed per event; `dm.read` scope; DM reads limited to 15 per 15 minutes per user ([Hyperresearch from docs.x.com, 2026-11-15](https://hyperresearch.ai/guides/x-api)). Pennies a month at founder volume | Medium: OAuth 2.0 PKCE and a webhook. Encrypted DMs are reported to sit outside the v2 DM API ([X-Autopilot, 2026-11-09](https://xautopilot.app/blog/x-api-dm)), so coverage may be partial |
| 3 | Email forwarding address | Any mailbox, including Outlook, without OAuth | Free apart from inbound mail; see above | Low, but the user does the setup and we get no history |
| 4 | Discord | Community and customer servers for dev-tool startups | A bot must be installed in each server. Message content is a privileged intent, free under 10,000 users ([Discord](https://docs.discord.com/developers/gateway/getting-started-with-privileged-intent-review)). A bot can't read a person's DMs | Medium; useful only for community-led companies |
| 5 | LinkedIn and WhatsApp | Sales and investor messages | Unipile covers both with the same API, but each is another paid account, and LinkedIn access isn't an official LinkedIn API | Low once Unipile is in; account-restriction risk on LinkedIn |
| — | Outlook | Mail for Microsoft 365 teams | Unipile and Nylas cover it with the same code path | Free once a hosted Gmail path exists |

Stripe (disputes, failed payments, large upgrades) and incident tools (PagerDuty, Sentry) also fit "something big came up". They weren't researched in depth here and are worth checking when a customer asks.

## Recommendation

1. **Gmail: Unipile, through `GmailFeed`.** It's the only option that is plug and play, includes its own verified Google app on the base plan, pushes new mail and keeps data in the EU. It costs ~€150/month at 30 accounts, not $20. If Charlie would rather pay ~$900 a year and wait about seven weeks, finishing CASA AL1 on our own app is cheaper and needs no new code. Either way, the current app keeps working for the first 100 users while Charlie decides.
2. **Next sources: Intercom, then X DMs.** Intercom carries customer problems, which is what the Inbox is for. X DMs is the one Charlie named and is cheap on pay-per-use. Build neither until a customer asks for it; the Inbox stays quiet by default either way.

Not recommended: Nylas (the shared app needs a $2,400/year add-on), Composio (full delete scope on a shared app, metered calls), Aurinko, Nango and Paragon (all need our own verified app), and IMAP app passwords.
