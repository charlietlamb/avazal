# AI classification and drafting plan

Every email that reaches `message.ready` is classified, and the ones that need a reply get a draft in the user's voice from the model they chose. Better Auth owns every model connection the same way it owns Gmail, so the app stores no third-party secret of its own. The PRs land in order as AI-1, AI-2, AI-3, after `docs/plans/gmail-sync.md` is merged. AI-4 waits on OpenAI.

## How to read this

Same conventions as `docs/plans/gmail-sync.md`. One box is one unit of work, every box names its evidence, and a PR is verified only when its unit, live, and perf boxes are all checked.

## Decisions taken

- Better Auth owns connections. Gmail, OpenRouter, and ChatGPT are all `account` rows. Tokens are read only through `Connections` from MAIL-2.
- Bring-your-own-model is OpenRouter OAuth in v1. Users who hold an OpenAI or Anthropic key attach it inside OpenRouter. No pasted keys.
- Claude Pro and Max subscriptions cannot be used. Anthropic restricted those OAuth tokens to its own products in February 2026.
- ChatGPT plan usage through Sign in with ChatGPT is a limited trial for commercial apps. AI-4 is built only after OpenAI admits Avazal.
- Classification always runs on TypeSafe Jev at Avazal's cost. It is infrastructure, not a user setting.
- Drafts are never sent without the user's approval. The drafting model has no tools.

## Open decisions for the operator

- Pricing. Managed drafts draw from an Autumn `ai_credits` balance. Whether a connected model makes drafts unlimited or keeps a plan limit is undecided.
- Default autopilot. `OnOpen` or `Ahead`.
- Whether drafts mirror into Gmail drafts by default.
- Whether to submit OpenAI's Sign in with ChatGPT interest form.
- Whether full bodies may go to TypeSafe while it has no SOC 2 attestation, or only headers and a snippet.

## Connect a model and choose it in settings (AI-1)

**Depends on.** MAIL-7.

**Files.**

- [ ] Edit `packages/auth/src/auth.ts` to add an `openrouter` provider to the existing `genericOAuth` config.
- [ ] Create `packages/db/src/schema/ai/settings.ts` with `ai_settings`.
- [ ] Create `packages/ai/src/domain/settings.ts`, `packages/ai/src/services/draft-model.ts`, and `packages/ai/src/adapters/openrouter.ts`.
- [ ] Create `packages/schema/src/ai.ts` with the `ai` `HttpApi` group and `apps/server/src/routes/ai/handler.ts`.
- [ ] Create `apps/web/src/routes/_authed/settings/ai.tsx`.
- [ ] Bump `effect` to `^3.22` and add `@effect/ai@0.37` and `@effect/ai-openrouter@0.12`.

**Build.**

- [ ] The `openrouter` provider sets `authorizationUrl: "https://openrouter.ai/auth"`, `pkce: true`, `disableSignUp: true`, and `authorizationUrlParams` with `callback_url` and `key_label: "Avazal"`. OpenRouter echoes `state`, so Better Auth's CSRF check holds.
- [ ] Its `getToken` posts `code`, `code_verifier`, and `code_challenge_method: "S256"` to `https://openrouter.ai/api/v1/auth/keys` and returns the key as `accessToken` with no expiry. Its `getUserInfo` derives a stable id from a SHA-256 of the key and takes the email from the session user.
- [ ] Spike this first. If `genericOAuth` fights OpenRouter's flow, the fallback is one server route that runs the same exchange and writes the `account` row through Better Auth's internal adapter so encryption and `Connections` still apply.
- [ ] `ai_settings` is keyed by `user_id` and holds `draft_source`, `model`, `autopilot`, and `instructions`. `draft_source` is a `Schema.Union` of `Managed`, `OpenRouter { accountId }`, and `ChatGpt { accountId }`. `autopilot` is `Off | OnOpen | Ahead`.
- [ ] Saving settings checks that the referenced connection exists and is the caller's.
- [ ] Model lists come from one endpoint. `Managed` returns three curated slugs. `OpenRouter` returns OpenRouter's `/models` filtered to those that support structured output, intersected with an allowlist in `Config`.
- [ ] `DraftModel.resolve(userId)` returns a `Layer<LanguageModel.LanguageModel>`. `Managed` builds the OpenRouter layer with Avazal's key from `Config.redacted` and meters it through Autumn's OpenRouter wrapper. `OpenRouter` builds the same layer with the user's key from `Connections`. A missing or failing connection fails with `ConnectionInvalid` and never falls back to the managed key.
- [ ] The settings page lists connections from `authClient.listAccounts()`, connects with `authClient.oauth2.link({ providerId: "openrouter" })`, and unlinks with `authClient.unlinkAccount`.

**You see.**

- [ ] Settings shows "Avazal (recommended)" selected, a "Connect OpenRouter" button, and after connecting, a model picker with OpenRouter models.

**Verify, unit.**

- [ ] `packages/ai/tests/draft-model.test.ts` runs over `ConnectionsMemory` and asserts `Managed` uses the configured key, `OpenRouter` uses the connection's key, and a missing connection yields `ConnectionInvalid`.

**Verify, live.**

- [ ] Lane 1. Connect a real OpenRouter account in Chrome. Save `lane-1.png`. Pass when an `account` row with `provider_id = 'openrouter'` exists with a ciphertext token and the picker lists models.
- [ ] Lane 2. Revoke the key in OpenRouter's dashboard, then resolve. Save `lane-2.png`. Pass when settings shows the connection as invalid and no managed call was made.

**Verify, perf.**

- [ ] Metric. None. AI-1 adds no hot path. Record that fact.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Classify every new email (AI-2)

**Depends on.** AI-1.

**Files.**

- [ ] Create `packages/ai/src/domain/taxonomy.ts`, `packages/ai/src/domain/questions.ts`, `packages/ai/src/domain/rules.ts`.
- [ ] Create `packages/ai/src/ports/decision-model.ts` and `packages/ai/src/adapters/jev.ts`.
- [ ] Create `packages/ai/src/services/classify-message.ts` and `packages/db/src/schema/ai/classifications.ts`.
- [ ] Add the standard `mail-ai` queue and its dead-letter queue to `infra/server.sh` and LocalStack, and an outbox relay from `mail_events` to it.

**Build.**

- [ ] `Category` is a `Schema.Literal` of `needs_reply`, `fyi`, `newsletter`, `notification`, `receipt`, `calendar`, `cold_outreach`, and `none`. Criteria are a `Record<Category, string>`, so a category without a description does not compile.
- [ ] `Question.choice`, `Question.score`, and `Question.noul` each return the JSON Jev expects and the Schema that decodes its answer. `DecisionModel.decide(state, questions)` returns answers typed from the questions.
- [ ] The questions are `category`, `needsReply`, `urgency`, `isAutomated`, and `draftKind` with options `full_reply`, `quick_ack`, `needs_user_input`, and `no_draft`. Every choice includes `none`.
- [ ] `rules.ts` resolves mail from headers first. `List-Unsubscribe`, `Precedence: bulk`, no-reply senders, calendar parts, and Gmail `CATEGORY_*` labels classify without a model call.
- [ ] `state` is an object of `from`, `to`, `subject`, `snippet`, a body excerpt capped at 1,000 tokens, `sender_reply_count`, `user_started_thread`, `is_known_contact`, and `thread_length`.
- [ ] `JevDecisionModelLive` posts to `https://api.typesafe.ai/v1/systemone` with Effect `HttpClient`, pins `jev-1.13.0`, takes the key from `Config.redacted`, and retries 429 and 529 with `Schedule.exponential`.
- [ ] `ClassifyMessage` writes `mail_classifications` with message id, taxonomy version, model id, source `rule | jev`, and the full probabilities as `jsonb`, then emits `message.classified`.
- [ ] Inbox splits are a pure mapping. Important is `needsReply` above its threshold or urgency at Today or above. Waiting on is a database fact, the user sent the last message. Other is the rest.

**You see.**

- [ ] A new email gets a category chip in the inbox within two seconds of `message.ready`.

**Verify, unit.**

- [ ] `packages/ai/tests/questions.test.ts` decodes a literal Jev response and asserts typed values, and asserts an unknown option fails to decode.
- [ ] `packages/ai/tests/rules.test.ts` asserts literal headers map to literal categories.

**Verify, live.**

- [ ] Lane 1. Shadow eval. Label 2,000 messages from both test mailboxes with Gmail categories and "replied within 7 days". Save `eval.md`. Pass when per-question thresholds are fitted on half and the other half reports accuracy, coverage above threshold, and cost against Haiku.
- [ ] Lane 2. Plant instructions in ten email bodies. Pass when no answer moves against the clean copy.

**Verify, perf.**

- [ ] Metric. Seconds from `message.ready` to `message.classified`, and cost per 1,000 emails.
- [ ] Rule. Fails above 2 seconds at p95 or above $0.10 per 1,000 emails.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Draft replies in the user's voice (AI-3)

**Depends on.** AI-2.

**Files.**

- [ ] Create `packages/ai/src/domain/should-draft.ts`, `packages/ai/src/services/voice-card.ts`, `packages/ai/src/services/draft-reply.ts`.
- [ ] Create `packages/db/src/schema/ai/drafts.ts` and `packages/db/src/schema/ai/voice-cards.ts`.
- [ ] Create `apps/server/src/routes/ai/drafts.ts` and the draft panel in `apps/web/src/components/inbox/`.

**Build.**

- [ ] `shouldDraft(classification, facts, settings)` is pure. It requires `needsReply` above threshold, `draftKind` not `no_draft`, not automated, not a newsletter, receipt, or notification, the user in To, no reply or Gmail draft from the user yet, the sender not on the never-draft list, autopilot not `Off`, and credits or a valid connection.
- [ ] `Ahead` enqueues `DraftReply` on `message.classified`. `OnOpen` enqueues it when the thread is opened. `Off` never does.
- [ ] `VoiceCard` summarises greeting, sign-off, length, and formality from the user's sent mail and refreshes weekly.
- [ ] `DraftReply` assembles the thread, the voice card, the user's last five replies to the sender, and the user's instructions, resolves the model through `DraftModel`, and calls `generateObject` with a `Draft` schema of `body`, `gaps`, and `tone`. `needs_user_input` produces bracketed gaps, never invented facts.
- [ ] Managed drafts call Autumn `check` on `ai_credits` before generation. An empty balance stores the draft as `Blocked { reason: "credits" }` with a prompt to connect a model or upgrade.
- [ ] `mail_drafts` status is `Generating | Ready | Stale | Sent | Discarded | Blocked | Failed`. A new message in the thread marks the draft `Stale` and re-enqueues it. `draft.ready` is emitted on `Ready`.
- [ ] `RateLimited` from the user's provider hides the job with `ChangeMessageVisibility`.

**You see.**

- [ ] An email that needs a reply shows a ready draft in the thread with Send, Edit, and Rewrite, and nothing sends until Send.

**Verify, unit.**

- [ ] `packages/ai/tests/should-draft.test.ts` asserts each rule with literal fixtures.
- [ ] `packages/ai/tests/draft-reply.integration.test.ts` runs over a scripted `LanguageModel` layer and asserts a stored `Ready` draft, `Stale` on a new message, and `Blocked` on an empty Autumn balance.

**Verify, live.**

- [ ] Lane 1. Send a question to a test mailbox with autopilot `Ahead`. Save `lane-1.png`. Pass when a draft is ready within 20 seconds.
- [ ] Lane 2. Repeat with a connected OpenRouter model. Pass when the call is billed to the OpenRouter key and Autumn records no usage.

**Verify, perf.**

- [ ] Metric. Seconds from `message.classified` to `draft.ready`.
- [ ] Rule. Fails above 20 seconds at p95 on the default managed model.

**Merge.**

- [ ] Rebased onto the parent branch, checks green at the head SHA.

## Use the user's ChatGPT plan (AI-4)

**Depends on.** AI-3 and OpenAI admitting Avazal to Sign in with ChatGPT.

- [ ] Add a `chatgpt` `genericOAuth` provider with OpenAI's discovery URL, PKCE, and the Responses scopes.
- [ ] Add an OpenAI Responses adapter with `@effect/ai-openai@0.41` that takes the bearer from `Connections`.
- [ ] Serialise refreshes per user, because these refresh tokens may rotate and Better Auth does not lock.
- [ ] Offer `ChatGpt` only with `OnOpen` until OpenAI confirms background requests are allowed.

## Appendix. Sources

- TypeSafe API at https://docs.typesafe.ai/api and an independent evaluation at https://www.beri.net/article/typesafe-jev-typed-decision-model-calibration-decomposition-shadow-eval.
- OpenRouter OAuth PKCE at https://openrouter.ai/docs/use-cases/oauth-pkce.
- Sign in with ChatGPT at https://developers.openai.com/siwc/quickstart.
- Better Auth 1.6.13 source for `getAccessToken`, `genericOAuth`, `encryptOAuthTokens`, and account `databaseHooks`.
