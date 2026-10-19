# TODO

Deferred from `docs/plans/ai-drafting.md`, roughly in priority order. Product spec at https://claude.ai/artifact/SVob7nah1LzLE5inP6HpQn.

## Designs

- [ ] Add gap chips to the draft panel and "Draft · 1 gap" to inbox rows on the "Avazal · Screens" page.
- [ ] Add the Other tab next to Needs reply, Waiting, and Updates.
- [ ] Add a label settings screen with preview, and the label views in the sidebar.

## AI

- [ ] Model choice. OpenRouter connection through Better Auth, per-user model in `ai_settings`, `DraftModel` resolves per user. Spec at https://claude.ai/artifact/SwujCM5KVrYNSXVWTtSJeF.
- [ ] "Finish in my voice" ⌘J in compose, reusing `DraftModel` with a continuation prompt.
- [ ] Rewrite commands on ⌘J, shorter, warmer, more formal, decline, custom.
- [ ] Follow-up drafts on Waiting threads, with "Sends Thu 9:00 AM if Tom hasn't replied". Needs send, a scheduler, and an explicit per-thread opt-in, since it is the one exception to never sending on its own.
- [ ] "He usually replies within a day" from per-contact reply latency.
- [ ] Voice card from sent mail and per-contact stats, shown in onboarding.
- [ ] Field extraction for Updates mail, such as Amount, Arrives, and Covers on a payout.
- [ ] Learned recipient patterns, such as moving the introducer to Bcc as with past intros.
- [ ] Stale-draft reason, such as "It still offers Tuesday".
- [ ] Urgency, Needs reply sorting, and push notifications.
- [ ] News and cold-outreach detection, auto-archive with safety rules, and a daily digest of archived mail.
- [ ] Per-label behaviour, skip inbox, notifications, and mirroring labels to Gmail.
- [ ] Label examples, marking emails that belong and do not belong to sharpen a label.
- [ ] Learned rules from draft edits, using the outcomes AI-3 records.
- [ ] Scheduling drafts with calendar availability, which needs another Google scope.
- [ ] Billing through Autumn credits.
- [ ] ChatGPT plan usage once OpenAI admits Avazal to Sign in with ChatGPT.
- [ ] Run the live backtest on the main test mailbox. It needs one Google sign-in on the local stack, then `bun run eval:backtest` with `BACKTEST_OWNER` and `BACKTEST_OUT` outside the repo.
- [ ] Give label questions the sender's relationship, so an investor asking about pilot pricing is not labelled Customers on content alone.
- [ ] Decide whether system mail that relays a person's question, such as contact forms, belongs in Needs reply. Today it goes to Updates.
- [ ] Demote cold outreach that asks a question. Today a cold sales email with a question lands in Needs reply.
- [ ] Ask before Regenerate overwrites an edited draft.
- [ ] Keep typed gap values as chips across reloads. Autosave stores them as plain text today.
- [ ] A Drafts view and sidebar count.
- [ ] Exclude the owner's send-as aliases from reply-all recipients. `ProviderMailbox.signature()` already calls `sendAs.list` but returns only the signature.
- [ ] Clear a deleted label's probabilities from `mail_classifications.labels`.
- [ ] Filter `ThreadDetail.labels` to the viewer's own labels.

## Mail

- [ ] Send later.
- [ ] Reminders, H to remind me.
- [ ] Forward in the reader. `ForwardAttachments.collect` copies the original attachments into the store (by S3 copy for mail Avazal sent, through `messages.attachments.get` otherwise); the UI entry point and a forward compose are not built.
- [ ] Attachments on replies. Only compose drafts carry attachment refs; `mail_drafts` has no attachments column.
- [ ] Show received attachments in the reader. Sync does not store attachment metadata for incoming mail.
- [ ] A send scheduled more than 30 days out loses its attachments to the bucket lifecycle rule and fails with "An attachment is no longer available". Extend the lifecycle or copy objects on schedule.
- [ ] Compute tabs in SQL. The inbox query loads every inbox thread for the organization and filters in code, which will not hold for large mailboxes. Add an index for the unclassified sweep at the same time.
- [ ] Support application default credentials in the Gmail pull subscriber. It only takes a service account key in `GMAIL_PULL_CREDENTIALS`.
- [ ] Move the settings pages into the mail app shell. They still use the old dashboard header.
- [ ] Reconcile the unmerged `feat/mail-ui` fixtures UI with the live inbox, starting with `/inbox` against `/mail/$view` routes.

## Settings and organizations

- [ ] Scope the inbox to the viewer's own mailboxes before real teams use invites or domain join. `Inbox.page` and `AiStore.mailboxes` read by `organizationId`, so every member of an org sees every member's mail today.
- [ ] Connect a mailbox into the session's active org. `MailAccounts.create` uses the user's first membership, so an invited user's Gmail lands in their own workspace.
- [ ] Skip the personal workspace when a new user signs up through an invite link. Today they get one, then join the inviting org on accept.
- [ ] Re-check domain join when an email/password user verifies their address later. The hook only runs on session create and only for users with no membership.
- [ ] Command menu and `mod+k` inside settings. Settings runs the shared keymap (`g i`, `c`, `t`, `?`, `mod+b`) but not the mail command menu.
- [ ] Org logo upload and slug editing.
- [ ] Leave or delete a workspace, and transfer ownership.

## Infra

- [ ] Stand up the ECS service, ALB, and SQS queues with `infra/server.sh`, add `TYPESAFE_API_KEY` and `ANTHROPIC_API_KEY` to Secrets Manager and `AI_QUEUE_URL` to the task definition, set the repo variable `ECS_ENABLED`, then move api.avazal.com off App Runner.
