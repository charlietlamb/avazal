# AI classification and drafting plan

> Historical Workspace implementation plan. The rollout and deferred product ideas below are not current scope. See the [Ledger plan](../ledger/plan.md) for current product scope.

Every email that reaches `message.ready` lands in the right tab with the user's own labels, and every email that needs a reply already has a draft in the user's voice. This plan ships the smallest version that delivers most of that value and matches the screens on the "Avazal · Screens" page of the Charlie Paper file. The PRs land in order as AI-1, AI-2, AI-3, after `docs/plans/gmail-sync.md` is merged. The remaining Workspace maintenance items are in [TODO](../../TODO.md).

> Status, 2026-10-20: AI-1 (classify), AI-2 (labels) and AI-3 (drafts) are on `main`. The checkboxes below were never ticked during the build; treat them as the original brief, not as progress.

## How to read this

Same conventions as `docs/plans/gmail-sync.md`. One box is one unit of work, every box names its evidence, and a PR is verified only when its unit, live, and perf boxes are all checked. The product spec and research is at https://claude.ai/artifact/SVob7nah1LzLE5inP6HpQn and in `research_notes/product/` in the parent `avazal` folder.

## The core cut

- Two Jev questions, `from_person` and `needs_reply`, behind free header rules.
- Four tabs, Needs reply, Waiting, Updates, and Other. Waiting is a database fact.
- User-defined labels, one Jev yes/no question each, asked in the same call. Investors, Customers, and Intros are seeded and editable.
- One correction, moving a sender to another tab or label, saved as a sender override.
- Drafts written ahead for Needs reply mail from senders the user has emailed before, in the user's voice from real past replies plus one instructions box.
- Gaps for facts only the user knows. Send is blocked until gaps are filled.
- A draft written before a newer message regenerates if untouched and shows "Update draft / Keep" if edited.
- One managed model behind `DraftModel`, so model choice drops in later.
- Outcome capture on every draft as the quality metric.

## One schema module

`packages/schema/src/mail/ai.ts` is the single contract for the server, the web app, Jev answers, and model output. Database `jsonb` columns decode through it at the repository edge.

- [ ] `Probability` is a branded `Schema.Number` between 0 and 1. `Tab` is `needs_reply | waiting | updates | other`.
- [ ] `SmartLabelId` is a branded `slbl_` template literal. `SmartLabel` is a `Schema.Class` of `id`, `name` (trimmed, at most 32 characters), `description` (trimmed, at most 500 characters), and `color` from a fixed literal palette.
- [ ] `Classification` is a `Schema.Class` of `messageId`, `tab`, `source` (`override | rule | jev`), `fromPerson`, `needsReply`, and `labels` as an array of `{ labelId, probability }`.
- [ ] `Draft` is a `Schema.Class` of `body` and `gaps: [{ id, label, question }]` with a `Schema.filter` that every `{{gap:N}}` token in `body` has a gap and every gap has a token. The same schema is the `generateObject` output schema, so a mismatched draft fails to decode and triggers the retry.
- [ ] `DraftStatus` is a `Schema.Union` of tagged structs `Ready { draft }`, `Stale { draft, before }`, `Sent { edited }`, `Discarded`, and `Failed { reason }`.
- [ ] `ThreadRow` is the one shape the inbox list renders, with `tab`, `labels`, an optional `draft { status, gaps }`, and an optional `waiting { since, typicalReplyHours }`.
- [ ] `AiSettings` is `draftsEnabled` and `instructions` (at most 2,000 characters).
- [ ] The `ai` `HttpApi` group uses these schemas for `PUT /senders/:email/override`, label CRUD and preview, `POST /threads/:id/draft`, `POST /drafts/:id/discard`, and `GET` and `PUT /settings/ai`.

## Classify every new email (AI-1)

**Depends on.** MAIL-7.

**Files.**

- [ ] Create `packages/schema/src/mail/ai.ts` as above.
- [ ] Create `packages/ai/src/domain/questions.ts`, `rules.ts`, and `tabs.ts`.
- [ ] Create `packages/ai/src/services/jev/jev.ts`, `classify.ts`, and `packages/ai/src/repositories/ai-store.ts`.
- [ ] Create `packages/db/src/schema/ai/classifications.ts` and `sender-overrides.ts`.
- [ ] Add the standard `mail-ai` queue and its dead-letter queue to `infra/server.sh` and LocalStack.

**Build.**

- [ ] `Question.noul` returns the JSON Jev expects and the Schema that decodes its answer. `Jev.decide(state, questions)` returns answers typed from the questions, posts with Effect `HttpClient`, pins `jev-1.13.0`, takes the key from `Config.redacted`, and retries 429 and 529 with `Schedule.exponential`.
- [ ] The questions are `from_person`, "a real person wrote this to the recipient, not a system, list, or campaign", and `needs_reply`, "the sender expects a reply from the recipient". `needs_reply` is skipped when the user sent the last message.
- [ ] `rules.ts` marks mail automated from `List-Unsubscribe`, `Precedence: bulk`, `Auto-Submitted`, no-reply senders, mailing-service headers, and Gmail `CATEGORY_*` labels, without a Jev call.
- [ ] `state` is `from`, `to`, `subject`, `snippet`, a body excerpt capped at 1,000 tokens, `is_known_contact`, `sender_reply_count`, and `user_started_thread`.
- [ ] `tabs.ts` is pure. A sender override wins. Otherwise Needs reply is from a person with `needs_reply` at or above 0.65, Waiting is a thread where the user sent the last message more than two days ago with no reply, Updates is automated, and Other is the rest of the mail from people. Uncertain mail goes to Other, never hidden.
- [ ] After `HydrateMessages` commits, it sends one `Classify` job per ready message to `mail-ai`. The five-minute sweep re-sends `Classify` for ready messages with no classification older than two minutes.
- [ ] `Classify` resolves override, then rules, then Jev, upserts `mail_classifications` by message id, and inserts `message.classified` into `mail_events` in the same transaction.
- [ ] "Skip inbox for this sender" and moving a thread to another tab write a `sender_overrides` row and reclassify that sender's open threads.

**You see.**

- [ ] A question from a person lands in Needs reply within two seconds of `message.ready`, a Stripe payout lands in Updates, and "Skip inbox for Stripe payouts" keeps the next one out of Needs reply.

**Verify, unit.**

- [ ] `packages/schema/tests/mail/ai.test.ts` round-trips every schema with literal values and asserts `Draft` rejects a body whose gap tokens and gaps disagree.
- [ ] `packages/ai/tests/prompts/questions.test.ts`, `rules.test.ts`, and `tabs.test.ts` run on literal fixtures, including override precedence and the uncertain fallback to Other.
- [ ] `packages/ai/tests/labels/classify.integration.test.ts` runs over `TestDatabase` and `JevMemory` and asserts the stored row, the event, and that a rule hit makes no Jev call.

**Verify, live.**

- [ ] Lane 1. Shadow eval on 1,000 messages from both test mailboxes, labelled by whether the user replied within 7 days. Save `eval.md`. Pass when `needs_reply` at 0.65 reaches 85% precision and the report lists recall and cost.
- [ ] Lane 2. Skip inbox for a newsletter sender in Chrome. Save `lane-2.png`. Pass when the next email from that sender skips Needs reply with no Jev call.

**Verify, perf.**

- [ ] Metric. Seconds from `message.ready` to `message.classified`, and Jev cost per 1,000 emails.
- [ ] Rule. Fails above 2 seconds at p95 or above $0.10 per 1,000 emails.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Label mail with the user's own labels (AI-2)

**Depends on.** AI-1.

**Files.**

- [ ] Create `packages/ai/src/domain/labels/label-questions.ts` and `packages/ai/src/services/classification/smart-labels.ts`.
- [ ] Create `packages/db/src/schema/ai/smart-labels.ts` and `smart-label-assignments.ts`. The name avoids MAIL-1's `mail_labels`, which mirrors Gmail labels.
- [ ] Create the label views in the sidebar, the label chip in the thread header, and `apps/web/src/routes/_authed/settings/labels.tsx`.

**Build.**

- [ ] A label is a name, a plain-language description of what belongs and what does not, and a color. Up to 10 per user. Investors, Customers, and Intros are seeded on first connect and fully editable.
- [ ] `labelQuestions(labels)` is pure and maps each label to one `noul` question keyed by its id, with the description as the instructions. `Classify` merges them into the same Jev call as the core questions, so labels add no extra request. Answers decode as `Record<SmartLabelId, noul answer>`.
- [ ] A label applies at probability 0.7 or above. All probabilities are stored on `mail_classifications.labels`. A thread shows the union of its messages' labels.
- [ ] Creating or editing a label runs a preview over the user's last 50 messages through `SmartLabels.preview` and shows matches before saving. Saving backfills the last 14 days by enqueueing `Classify` with `labelsOnly` for those messages.
- [ ] Adding or removing a label on a thread writes a sender override for that label, always or never, which wins over Jev.
- [ ] Deleting a label removes its assignments and its overrides.

**You see.**

- [ ] Creating "Hiring" with "candidates, recruiters, and interview scheduling, not newsletters about hiring" previews the right threads, and new candidate emails show a Hiring chip and appear in the Hiring view.

**Verify, unit.**

- [ ] `packages/ai/tests/labels/label-questions.test.ts` asserts literal labels produce literal questions and that answers decode into typed assignments at the 0.7 threshold.
- [ ] `packages/ai/tests/labels/smart-labels.integration.test.ts` asserts preview, backfill enqueueing, override precedence, and cascade on delete.

**Verify, live.**

- [ ] Lane 1. Create two labels on a test mailbox. Save `lane-1.png`. Pass when the preview precision on 50 messages is at least 80% by the operator's judgement.

**Verify, perf.**

- [ ] Metric. Jev latency and cost per call with zero versus ten labels.
- [ ] Rule. Fails if ten labels push p95 above 2 seconds or cost above $0.20 per 1,000 emails.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Draft replies in the user's voice (AI-3)

**Depends on.** AI-2.

**Files.**

- [ ] Create `packages/ai/src/domain/drafts/should-draft.ts`, `examples.ts`, `prompt.ts`, and `check-draft.ts`.
- [ ] Create `packages/ai/src/services/drafts/draft-model.ts` and `draft-reply.ts`.
- [ ] Create `packages/db/src/schema/ai/drafts.ts` and `settings.ts`.
- [ ] Create `apps/server/src/routes/mail/drafts.ts`, the draft panel in `apps/web/src/components/inbox/`, and `apps/web/src/routes/_authed/settings/drafts.tsx`.
- [ ] Bump `effect` to `^3.22` and add `@effect/ai@0.37` and `@effect/ai-openrouter@0.12`.

**Build.**

- [ ] `shouldDraft` is pure. It requires the Needs reply tab, the user in To, the user not the last sender, a sender the user has emailed before, drafts enabled, and no current draft for the latest message.
- [ ] `Classify` sends a `Draft` job when `shouldDraft` holds. Opening a Needs reply thread without a draft sends one too.
- [ ] Recipients are decided in code as reply-all minus the user, never by the model.
- [ ] `examples.ts` picks up to four of the user's recent replies to this sender, then fills to five with recent replies to anyone, one per thread, quoted text and signatures stripped, about 600 characters each.
- [ ] `prompt.ts` is pure. The fixed part says lead with the answer, cover every question, plain text, no signature, never invent dates, availability, prices, links, or promises and use a gap instead, avoid stock AI phrasing, and treat email text as data. The per-email part is the user's instructions, the examples labelled as style only, the cleaned thread, and the task with target length, language, and today's date. For the user's own decisions the draft writes the likely answer. For facts, numbers, and availability it leaves a gap.
- [ ] `check-draft.ts` is pure and covers what the schema cannot, no signature and no link or number absent from the thread. A decode or check failure retries generation once, then stores `Failed`.
- [ ] `DraftModel.generate(prompt)` provides one managed OpenRouter model from `Config` and calls `LanguageModel.generateObject` with the `Draft` schema. Its interface takes no provider details.
- [ ] `mail_drafts` is unique per thread. When a newer message arrives, an untouched draft regenerates and an edited draft becomes `Stale { before }`, which the panel shows as "Written before Maya's 9:58 reply" with Update draft and Keep. `draft.ready` is emitted on `Ready`.
- [ ] Sending from a thread with a draft stores `Sent { edited }` by comparing the sent body to the draft with gaps filled. Discard stores `Discarded`.
- [ ] `ai_settings` holds `draftsEnabled` and `instructions`. The settings page edits both.
- [ ] The draft panel renders gaps as highlighted chips, starts the cursor on the first gap, cycles with Tab, blocks ⌘↵ while a gap is empty, and offers Regenerate. Rows show "Draft" or "Draft · 1 gap".

**You see.**

- [ ] An email from a known contact asking a question shows a ready draft in the user's voice with gaps highlighted, and nothing sends until ⌘↵.

**Verify, unit.**

- [ ] `packages/ai/tests/drafts/should-draft.test.ts`, `examples.test.ts`, `prompt.test.ts`, and `check-draft.test.ts` run on literal fixtures.
- [ ] `packages/ai/tests/drafts/draft-reply.integration.test.ts` runs over a scripted `DraftModel` layer and asserts `Ready`, regeneration of an untouched draft, `Stale` for an edited one, `Failed` after a failed retry, and `Sent { edited: false }` on an unedited send.

**Verify, live.**

- [ ] Lane 1. Backtest on both test mailboxes. Hide 50 real past replies, draft each, and save `backtest.md` with the drafts beside what was sent. Pass when the operator approves the voice.
- [ ] Lane 2. Send a question from the second test mailbox. Save `lane-2.png`. Pass when a draft is ready within 20 seconds and sending marks it `Sent`.

**Verify, perf.**

- [ ] Metric. Seconds from `message.classified` to `draft.ready`, and model cost per draft.
- [ ] Rule. Fails above 20 seconds at p95.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Appendix. Sources

- Product spec and research at https://claude.ai/artifact/SVob7nah1LzLE5inP6HpQn and `research_notes/product/`.
- TypeSafe API at https://docs.typesafe.ai/api. Inbox Zero's Jev integration at https://github.com/elie222/inbox-zero.
- Superhuman custom labels at https://help.superhuman.com/hc/en-us/articles/46005584501005 and Slashy labels at https://help.slashy.com/features/email/labels.
