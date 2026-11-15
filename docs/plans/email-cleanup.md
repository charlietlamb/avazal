# Email cleanup

Audit of every email-related package, route and screen on `main` at `2dbb9749` (14 November 2026). The goal is a clean base that does four things: Gmail sync and reading, Jev triage, AI drafting, and sending a reply. Everything else is listed below with a verdict.

Size today: `packages/mail` ~8.9k src LOC, `packages/ai` ~10k, `packages/deliverability` ~3.5k src + 3.2k tests, `packages/gmail` ~2k, `packages/scheduling` ~1.4k, web mail UI ~28k plus ~6.3k dev fixtures and previews.

## Keep

- **Gmail sync**: `packages/gmail` (minus delivery reports and send-as), `packages/google-sync` (calendar uses it too), `packages/mail` sync, mailboxes, accounts, thread actions, MIME, replies, `/webhooks/gmail`, `RenewWatches`.
- **Jev**: `packages/ai/src/services/jev`, `domain/questions.ts`, `domain/state.ts` and the facts it reads.
- **Drafting**: `packages/ai` drafts, prompts, reply style and guard, owner replies, member settings (AI instructions), owner aliases, cost windows, AI queue, the draft composer UI and `/settings/drafts`.
- **Send reply**: `send-reply`, `compose` (reply path only), MIME build, Gmail `send`.
- **Inbox read path**: `thread-view`, the inbox list, the Jev tab filter, the mail events stream, the remote image proxy (safe rendering of tracking pixels), the mailboxes settings page.
- **Not mail, leave alone**: `packages/email` (Resend, used only for sign-in and invite emails); link titles and icons (`routes/links.ts`, used by chat link previews, so move `packages/mail/src/services/media/{link-media,page-titles,page-html,public-http}` to a chat or shared package instead of deleting); mail-row sealing (repo-wide encryption policy); the sandbox provider and seed (the hermetic e2e stack and "Use test org" depend on them).

## Drop

| # | Feature | Where | Tables / config | Rewire |
| - | - | - | - | - |
| 1 | Sending health (SPF/DKIM/DMARC, DNS checks, DKIM card) | `packages/deliverability` dns, health, sending-health; `/settings/sending-health`; `CheckSendingDomains` job | `mail_sending_domains` | connect-mailbox enqueue, `local-schedules`, `worker-live`, settings nav, mailbox-status "fix" link |
| 2 | Google Postmaster | deliverability postmaster; `PullPostmaster` job; postmaster errors in `routes/mail/errors.ts` | `PostmasterConfig`, possibly an extra Google scope | error mapping, scope list |
| 3 | Google Web Risk link checks | deliverability web-risk, `packages/fakes` web-risk | `WebRiskConfig`, `WEB_RISK_TIMEOUT` | `layers/app.ts` |
| 4 | Warm-up ramp and daily send limits | `domain/ramp.ts`, `rate.ts`, `ramp-histories`, warm-up UI | none (derived from outbox) | send guard only |
| 5 | Send guard and send checks (pre-send verdicts, confirm dialog) | `send-guard`, `send-verdicts`, `verdict.ts`, `links.ts`, `draft-verdicts.ts`, web `use-send-gate`, `verdict-api` | `SendRefused` / `SendUnconfirmed`, `acknowledged` fields | `compose.ts`, `send-reply.ts`, `outbox-holds.ts`, error copy |
| 6 | Bounce and delivery-failure tracking, recipient suppressions | `gmail/messages/delivery-report.ts`, `mail/ports/delivery-reports.ts`, deliverability bounce and repositories | `mail_delivery_failures`, `mail_recipient_suppressions` | `sync-mailbox`, `hydrate-messages`, `thread-bodies`, `thread-view` |
| 7 | Scheduled send / send later | `mail/sending/schedule`, `components/mail/scheduling`, scheduled lists, `/outbox/:id/reschedule` | `mail_outbox.send_at` usage | outbox, chat drafts screen |
| 8 | Undo send and the outbox queue | `packages/mail/src/services/outbox/*`, `send-undo`, `routes/mail/outbox.ts`, `outbox-worker-live`, send toasts | `MAIL_UNDO_SECONDS`, `MAIL_SEND_RETRY_BASE`; shrink `mail_outbox` to status + attempts or drop it | `ready-messages`, `outbox-sources` ports |
| 9 | Forward | `forward-compose`, `forward-source`, `forward-attachments`, `/messages/:id/forward` | — | reader and chat message menus |
| 10 | Send-as aliases | `send-as` in mail, gmail and schema; `/send-as`; from-picker | — | compose |
| 11 | Outbound attachments and the S3 store | `services/attachments/*` except received download; `/attachments` upload/PUT/DELETE | S3 bucket | keep `GET /messages/:id/attachments/:i` streaming from Gmail |
| 12 | Custom / smart labels | `smart-labels`, `label-preview`, `thread-label`, `domain/labels/{label-questions,seed-labels}`, `repositories/labels/*`, `/settings/labels`, label CRUD routes | `smart_labels`, `smart_label_assignments`, `smart_label_overrides` | `Classifier`, `classifyFacts` / `relabel` / `labelsOnly` jobs |
| 13 | Sender overrides (pin to tab, skip inbox) | `sender-overrides`, `/settings/senders`, `setSenderOverride` | `sender_overrides` | `tabs.ts`, `supersedes.ts` |
| 14 | Header rules (`domain/rules.ts`) | classify-facts `sourceOf`, `"rule"` source | — | only if Jev cost per message is acceptable |
| 15 | Spam rescue and spam / sent-bodies backfill phases | `spam-rescue` (mail and ai), `spam-candidates`, rescue notice UI, `backfill-mailbox` phases | — | `BackfillPhase`, contacts ready-messages |
| 16 | Waiting / typical reply hours / sender actions | `thread-reply-hours`, `thread-sender-actions`, waiting fields in `thread-facts` and `thread-rows` | — | inbox rows |
| 17 | Meeting scheduling from email | `packages/scheduling`, ai `services/scheduling`, `domain/scheduling`, `draft-proposals`, compose meetings UI, `/settings/scheduling`, `ProposalChecks` job | `mail_drafts.proposed_slots` | `draft-reply.ts` slot branches, `draft-context.ts` |
| 18 | Mail command palette beyond the basics | `mail/commands/*` (keymap 420 LOC) | — | keep archive, reply, draft |
| 19 | Test-only code shipped in src, single-impl ports | `attachment-store-memory`, `test-attachment-store`, `test-outbox-queue`; `ports/{send-guard,delivery-reports,outbox-sources,ready-messages}` | — | inline once 5, 6 and 8 land |
| 20 | Dead endpoints | `GET /v1/mail/settings/ai`, `POST /v1/mail/labels/preview` | — | none |

Each drop also removes its schema modules (`packages/schema/src/mail/sending/{deliverability,sending-health,email-domain}.ts`, `mail/api/{labels,outbox}.ts`, label, tab-override and slot schemas in `mail/ai.ts`), its e2e specs (`09-sending-health`, `14-postmaster`, `12-send-later`, `10-send-undo`, `11-send-checks`, `13-spam-rescue`, `13-send-from-gmail`, outbound parts of the attachment specs, `10-delivery-failures`), its fixtures in `apps/web/src/mail/fixtures` and `components/dev/mail`, its `packages/fakes` pieces, and its sealed-table entries.

## Simplify

- **Classification** collapses to: run Jev, store `from_person` and `needs_reply` on `mail_classifications`, call `drafts.afterClassified`. `tabs.ts` becomes a pure mapping from those two numbers; `should-draft` reads `needsReply` directly instead of going through `latestInboundTab`.
- **Contacts coupling**: drop the `unknown_sender` draft rule and the `isKnownContact` / `senderReplyCount` facts, or keep one known-sender lookup.
- **Mailbox releases** fold into the disconnect service.
- **Mail hints** stay, since calendar and contacts changes ride the same channel.

## Decisions (15 November 2026)

1. **Compose new mail stays.** It shares the reply send path; chat's "email this member" keeps working.
2. **Meeting scheduling stays (17 is no longer a drop).** Keep `packages/scheduling`, offered times in drafts and `/settings/scheduling`.
3. **Header rules stay (14 is no longer a drop), cleaned up.** They skip Jev for bulk and no-reply mail; tidy `domain/rules.ts` and its `"rule"` source rather than removing them.
4. **Outbox stays, simplified (8 becomes a simplify).** One outbox row per send with status and attempts and a plain retry; drop the extra ports and test-only queues around it.

## Order

1. Deliverability (1–6): done. The pre-deletion code is archived on branch `hoplite/pella-129c88c0--deliverability-archive`.
2. Labels, sender overrides, spam rescue, waiting (12, 13, 15, 16) and the classification simplification, keeping header rules.
3. Outbox simplification, scheduled send, undo, forward, send-as, attachments (7–11), then the dead ports (19).
4. The command palette (18).

Table drops ship as migrations listed in `data-loss.json`; no one is on the app yet, so data loss is acceptable.
