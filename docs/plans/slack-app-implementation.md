# Slack app implementation

Build plan for the Slack-first assistant, end to end. The why is in `docs/strategy/avazal-plan.html`. Shared pages have their own spec, `docs/plans/shared-pages.md`; S9 here is how it gets built. This doc is written for cloud agents and works without any other context.

Final, 2026-11-28. Checked against `main` at `b6a90775c`; every path below was opened there. The owner's decisions are folded in, and the corrections to earlier drafts are listed at the end. Triggers v2 (message rules and schedules) is specified in [`triggers-v2.md`](triggers-v2.md).

## What we're building

Avazal sits inside Slack and closes customer loops without anyone opening a new tool:

1. **Owed.** Avazal knows which asks each member still owes a reply to. It shows them in App Home and the web app, and in a DM only if the member asks for one.
2. **Verbs.** A member reacts (👀 claim, 🤖 run an agent, 🔔 watch, ✅ done) or uses the message shortcut. Nothing appears on the message unless the member turned that signal on.
3. **Loops.** A claimed ask becomes a loop: claimed → working → shipped → told. Agent runs, PRs and Linear issues attach to it.
4. **Tell.** When the fix ships, the owner gets a drafted reply in a DM. One click posts it in the original thread as them.
5. **Ask for it.** A member describes a rule in plain words ("every weekday at 9, DM me what I missed", "when someone reports a bug, have Capy fix it and DM me the PR") and it becomes a trigger they can see and edit. See [`triggers-v2.md`](triggers-v2.md).
6. **Pull.** Shared pages, request access and the desktop invite after five told loops bring the next people in.

The AI is two models, both already running: the ambient classifier, which labels every live message once, and a short reply draft. Everything else is deterministic, so it can be tested with fixtures and `TestClock`.

## Setup for cloud agents

- **Start:** `bash scripts/cloud/setup.sh && bash scripts/cloud/session.sh`.
- **Read first:**
  - `AGENTS.md`, `CLAUDE.md` and `.agents/skills/cloud-e2e/SKILL.md`.
  - Backend: `.agents/skills/effect`, `effect-composition` and `effect-best-practises`.
  - Repo: `code-standards` and `no-comments`.
  - Web UI: `charlie`, `design-system` and `no-layout-shift`.
- **Slack:**
  - Test against the dev workspace (`avazal.slack.com`, team `T0CB9435L4X`, channel `C0CBZASTGE8`) or the fake in `packages/fakes/src/slack`. Never use a real customer workspace.
  - Every live script calls `assertSandboxTeam` (`packages/slack/scripts/sandbox-team.ts`).
  - Live scripts follow `packages/slack/scripts/smoke.ts`: `SandboxWire` plus `botCaller`, run through `infisical run --env=dev --path=/slack`.
- **Branches:** one branch per step, from `main`. The merge policy is in Decisions.

## Rules for every step

- **Effect:**
  - Write the `Schema` first, in `packages/schema`. Derive types from it and never hand-write a type a schema already has.
  - Services are `Context.Tag("@avazal/<pkg>/<Name>")<Self, NameShape>` with `Layer.effect(Tag, Effect.gen(...))` and `Tag.of({...})`.
  - Errors are `Schema.TaggedError`. Reuse the existing ones (`Rejected`, `RateLimited`, `AuthRevoked`, `Transient`, `OutcomeUnknown`, `FeatureOff`) before adding a new one.
  - Every exported method has one span: `Effect.fn("Name.method")` or `.pipe(Effect.withSpan("Name.method"))`. Add `Effect.annotateLogs` with ids (`organizationId`, `userId`, `loopId`, `runId`), never tokens or message text.
  - Business logic goes in `Effect.gen`. Retries, timeouts, catches and provisioning go in `.pipe`.
  - Use `Clock` for time, `Config` for env and `Schedule` for retries.
  - Dispatch on tagged unions with an exhaustive `Match.valueTags`.
- **Ports:**
  - Hooks into chat ingest are ports in `packages/chat/src/ports`, shaped like `MessageArrivals`: a method returning `Effect<void>` with no error channel.
  - The implementation catches and logs its own failures.
  - It never does slow work inline. Ingest runs in the webhook's 2-second live apply, so the port enqueues a job and returns.
- **Handlers stay thin:** decode, authorise, call one service method.
- **Reuse first.** Each step names what it reuses. A new table, Tag or helper needs one line of justification in the PR.
- **Nothing Avazal adds to a message or thread is on by default.**
  - Every public signal comes from the member's own `reactionSignals`.
  - Nothing is pushed on a schedule unless the member asked for that schedule.
  - No DMs or prompts go to people who aren't Avazal members.
  - Avazal never posts as a person without that person clicking Send.
- **Hygiene:** no `//` comments, no `any`, no casts, no attribution in commits or PRs.
- **Done:** `bun run fix`, `check`, `typecheck`, `knip` and `test` pass, plus `test:integration` when the DB changes. Every UI change has light and dark screenshots in the PR. Report anything you couldn't run.

## Decisions

The owner decided the first four, and the three trigger rows, on 2026-11-28. The rest are defaults that hold until the owner says otherwise.

| Decision | Default |
|---|---|
| Merge policy | Each step merges to `main` once its checks pass and review is clean |
| Owed on day one | New messages only. There is no backfill. Owed starts empty and fills as new asks arrive, and Home says so in one quiet line. |
| Who can install the bot | Anyone Slack lets install apps in their workspace. S1 removes the admin-or-owner check in `identifyBot` (`packages/slack/src/auth/oauth-bot.ts`). Slack's own app-approval rules still apply. |
| When the customer is told | The draft arrives when the PR merges or the Linear issue closes, worded as "fixed, rolling out". Nothing tells us when a deploy happens. |
| Avazal's own agent | Runs on Avazal credits, metered through Autumn. A member's own key or subscription is an option. |
| Agent replies | Drafts, unless the rule says to post immediately. Posting is limited to the rule's thread or channel. |
| Page name | Settings → Triggers, covering both message rules and schedules |
| Triggers flag | Triggers, including what's already on `main`, sit behind a `triggers` Autumn feature until the owner turns it on for everyone (`triggers-v2.md` A0) |
| Where notification settings live | The existing per-kind matrix (`NoticeSettings`) gets new kinds and a `slackDm` column. There is no `assistantNotifications` field. |
| Snooze and done | Snooze is a Later item with `remindAt` (`chat_later`), so a snoozed ask shows in the member's Later list in Avazal. Later is only imported from Slack (`chat-slack-saved.ts`), never written back, so nothing changes in Slack. Done is `chat_activity_done`. There is no `owed_marks` table. |
| Customer asks | An ask in a Slack Connect channel from an external or guest author is owed to the whole team until anyone on the team replies or claims it. The team is every member of that channel who is not a guest and whose `chat_members.org_external_id` is the workspace's own team. |
| Default agent for 🤖 | The member's most recent run's agent key, read from `agent_runs` (new query, nothing stores it today). If they have none, Avazal DMs a picker. |
| Designs (D0) | Drawn from this swarm through the Paper connection, the same way the Triggers boards were. It no longer needs to run locally. |
| Autumn features `assistant` and `triggers` | The owner creates both in Autumn once, before S0 and A0 merge. `grant-access` then accepts `--feature=assistant,triggers`. |

## Architecture

### Where code lives

| Concern | Package | Why |
|---|---|---|
| Schemas: Block Kit, interactions, actions, Owed, Loop, assistant API | `packages/schema/src/slack/*`, `packages/schema/src/assistant/*` | Schema first, shared by server and web |
| Owed, Loops and the domain rules | `packages/ambient/src/{domain,services,repositories}/assistant/*` | Next to `ambient_labels`, `ambientFeedback` and the priority rules they read |
| Ingest hooks | `packages/chat/src/ports/{reaction-arrivals,app-events}.ts` | Same pattern as `MessageArrivals` |
| Slack bot surfaces | Port in `packages/chat/src/ports/slack-surfaces.ts`, implementation in `packages/slack/src/provider/writes/slack-surfaces.ts` | Domain packages stay provider-free |
| Interactions | `apps/server/src/assistant/*`, routes in `apps/server/src/routes/webhooks/slack.ts` | The server owns HTTP and wiring |
| Jobs | One `AssistantJob` union in `packages/ambient/src/domain/assistant/jobs.ts`, added to `WorkerJob` | One group per member, so a member's jobs run in order |
| Web | `apps/web/src/components/assistant/*`, plus settings sections | Charlie skill and the design system |

### Data model

| Table | Step | Columns | Why it's new |
|---|---|---|---|
| `chat_accounts` (one column) | S4 | `home_opened_at`, next to `import_seen_at` | Who has opened Home, so label changes refresh only those Homes. `chat_accounts` already holds organization, user, workspace and member id, so there is no new members table. |
| `assistant_nudges` | S4 | `id`, `organization_id`, `user_id`, `kind`, `key`, `dm_channel`, `dm_ts`, `sent_at`, `acted_at`, unique on `(user_id, kind, key)` | Every DM Avazal sends: welcome, urgent, draft, trigger delivery. The unique key makes each send idempotent. This replaces draft 1's `nudges` table and any onboarding flag. |
| `loops` | S5 | `id` (`lop_`), `organization_id`, `conversation_id`, `message_id`, `thread_root_id`, `owner_user_id`, `stage`, `run_id`, `work_item_id`, `linear_issue_id`, `pull_request_url`, `told_message_id`, `claimed_at`, `working_at`, `shipped_at`, `told_at`, `dropped_at`. Unique on `(organization_id, conversation_id, message_id)` where `dropped_at is null`. | Draft 1 assumed a claim object exists. It doesn't. |
| `access_requests` | S8 | `id`, `organization_id`, `user_id`, `role`, `shared_channels`, `slipped`, `referrer_user_id`, `source_object_id`, `status`, `created_at`, `reviewed_at` | Nothing records a request today. Access lives only in Autumn. |
| `object_shares`, `object_share_views` | S9 | As in `shared-pages.md` | |

No new index. The Owed query is bounded to 14 days on the existing `ambient_labels_created_idx (organization_id, created_at desc)`. Add a partial index only if the S3 `EXPLAIN` shows it's needed.

No migration is needed for preferences. `ChatPreferences` is one sealed JSON cell, and new fields use `Schema.optionalWith(..., { default })`.

### Flow

```
Slack events ─▶ ChatIngest.process ─┬─ MessageArrivals ─▶ ClassifyChat ─▶ ambient_labels ─▶ LabelArrivals ─▶ RefreshHome / OwedUrgent
                                    ├─ ReactionArrivals ─▶ AssistantReaction job ─▶ Loops
                                    └─ AppEvents (app_home_opened, link_shared) ─▶ RefreshHome / Unfurl
Slack interactivity ─▶ SlackInteractions ─┬─ inline (≤2s): views.open, view errors
                                          └─ AssistantAction job ─▶ Owed.mark / Loops / Replies
GitHub PR merged, work item done, Linear issue closed ─▶ Shipments ─▶ Loops.shipped ─▶ LoopReply ─▶ draft DM
TriggerTick (each minute) ─▶ due schedules ─▶ TriggerDispatch ─▶ run ─▶ RunDelivery ─▶ SlackSurfaces.postDm
```

## D0 · Designs

Paper boards come first, then the spec, then code, as `AGENTS.md` says. Backend steps don't wait. The UI parts of S4, S5, S6, S7, S8 and S9 each wait for their board.

| Board | Contents |
|---|---|
| App Home | Owed (`data_table`, "Yours" and "Customers waiting"), setup progress (n of 5), loops in flight, the settings section |
| DMs | Welcome (installer only), urgent ask, agent run needs you, draft ready (Send / Edit), trigger result, the "Turn on" card for a trigger an agent created, and the describe reply (rule as a sentence + Save / Edit) |
| Shortcut modal | Claim, start agent (pick agent), watch for ship, link to issue |
| Settings → Slack | Reactions table (emoji picker, You / Avazal, shared-channels switch), trigger emoji. Notification rows go in the existing Notifications matrix. |
| Request access | Three questions, then the sent, approved and not-yet states |
| Shared pages | List page, item page, the sign-in card and every state in `shared-pages.md` |

- **Block Kit specs** go in `docs/design/slack-app-spec.md`.
- **Fixtures.** Each Block Kit layout becomes a fixture in `packages/slack/fixtures/blocks/`. The fixture is what the render functions are tested against, and the S1 live script publishes it to the dev workspace.
  - Slack has no public `blocks.validate` method. Validation is the Block Kit schema plus that live publish.
- **Block support.** `data_table` and `table` work in messages and Home tabs but not in modals. `action_cell` holds only a button, so row actions beyond one button go in an overflow menu in a section.
- **Done when:** each board reads "Design ✓ · build" on the "00 · Avazal run · index" board, and the specs are written.

## S0 · Foundations

Small and mechanical. Everything else builds on it.

- **Feature gate:**
  - Add `"assistant"` to `WorkspaceFeature` and `WorkspaceFeatures` (`packages/schema/src/workspace-features.ts`).
  - Add an `AssistantAccess` middleware tag next to `GmailAccess`. Implement it with the existing `featureAccess("assistant")` in `apps/server/src/routes/authentication.ts`.
  - Refactor `WorkspaceFeatures.current` (`apps/server/src/workspace-features/workspace-features.ts`) to build its record from `WorkspaceFeature.literals` instead of hard-coding `gmail` and `calendar`. A new feature should then be a one-literal change.
  - Jobs check `WorkspaceFeatures.enabled(org, "assistant")` once at the start of each handler.
- **One source for bot scopes:**
  - `CONNECT_BOT_SCOPES` (`packages/slack/src/auth/scopes.ts`) and the manifests in `infra/slack/` already disagree: `chat:write.public` is missing from the manifests, and the manifests have `channels:*` that the code doesn't request.
  - Add `BOT_EVENTS` next to `CONNECT_BOT_SCOPES` (there's no events constant today). Add a unit test that parses both manifests and asserts their bot scopes and bot events equal the two constants. Then fix the drift.
  - The fake's `grantBotToken` defaults to the same constant.
- **Ports provided on both paths.** `AppReplies` is provided only inside the `ChatIngest` job handler (`apps/server/src/worker/worker-live.ts`). The inline webhook apply never sees it, so `seen` fires only on the queued path.
  - Resolve it at layer build, like `MessageArrivals` (`ingest.ts:70`).
  - Provide both from `apps/server/src/layers/chat-engine.ts`.
  - The new ports in S1 and S5 follow the same rule.
- **Run-to-key binding.** Bind each run to its key at mint, before any run receives an Avazal key. This is the open item from Triggers. S5 starts runs from reactions, so it waits for this.
- **Done when:**
  - The scope test passes with the manifests fixed.
  - A unit test shows `assistant` gating an endpoint (403 `FeatureOff`).
  - An integration test shows `AppReplies.seen` firing on the inline path.

## S1 · Bot surfaces

The only bot path today is persona posting through `WriteContext` (`packages/chat-sync/src/services/writes/write-context.ts`). Reusing `Writer.run` without a persona silently uses the member's user token. So bot surfaces get their own entry point, built on the same credentials.

- **Reuses:**
  - `ChatBotGrants` (`packages/chat/src/repositories/accounts/chat-bot-grants.ts`), one grant per chat workspace.
  - `makeBotCredentials` (`packages/chat-sync/src/services/connections/bot-token.ts`). Its `Rejected { recovery: installSlackConnect }` is the "not installed" error, with no new error type.
  - `makeSession` and `SlackWire`, so the bot gets per-team rate budgets and the existing error mapping for free.
  - `conversations.open` (`openDm` in `slack-session.ts`).
- **New schemas:** `packages/schema/src/slack/blocks.ts`.
  - The blocks we use, discriminated on `type`: `header`, `section`, `context`, `actions`, `divider`, `rich_text` (reusing `SlackRichTextBlock`), `data_table`, `input`.
  - The elements: `button`, `overflow`, `static_select`, `plain_text_input`, `action_cell`.
  - `HomeView`, `ModalView` and `BotMessage { text, blocks }`.
  - Length limits are schema filters, so a bad view fails in tests rather than in Slack: header 150, section text 3,000, `value` 2,000, `private_metadata` 3,000, `block_id` 255.
- **New port:** `packages/chat/src/ports/slack-surfaces.ts`.

  ```ts
  export interface BotTarget { readonly workspaceId: ChatWorkspaceId; readonly memberId: ExternalId }
  export interface SlackSurfacesShape {
    readonly publishHome: (to: BotTarget, view: HomeView) => Effect.Effect<void, SurfaceError>
    readonly openModal: (workspaceId: ChatWorkspaceId, triggerId: SlackTriggerId, view: ModalView) => Effect.Effect<ViewId, SurfaceError>
    readonly updateModal: (workspaceId: ChatWorkspaceId, viewId: ViewId, view: ModalView) => Effect.Effect<void, SurfaceError>
    readonly postDm: (to: BotTarget, message: BotMessage) => Effect.Effect<DmRef, SurfaceError>
    readonly updateDm: (ref: DmRef, message: BotMessage) => Effect.Effect<void, SurfaceError>
    readonly react: (ref: BotMessageRef, emoji: EmojiName) => Effect.Effect<void, SurfaceError>
    readonly unfurl: (workspaceId: ChatWorkspaceId, shared: LinksShared, unfurls: Unfurls) => Effect.Effect<void, SurfaceError>
  }
  export type SurfaceError = Rejected | RateLimited | AuthRevoked | OutcomeUnknown | Transient
  ```

  `Rejected` and `RateLimited` are the chat ones (`packages/chat/src/domain/errors.ts`, `packages/schema/src/providers/errors.ts`), not mail's or the API's. `SlackTriggerId` is a branded string in `packages/schema/src/slack/interactions.ts`; `TriggerId` already names ambient triggers.

  Reacting as the member is not on this port. It already exists as `react` on the member's session, through `ChatWrites`.
- **Install rule:** remove the `is_admin || is_owner` check in `identifyBot` (`packages/slack/src/auth/oauth-bot.ts:51`) and its test. Slack refuses the install itself when a workspace requires app approval.
- **Slack implementation:**
  - Add `views.publish`, `views.open`, `views.update` and `chat.unfurl` to `SLACK_METHODS` (`packages/slack/src/transport/tiers.ts`), each with `retry: "never"`. Reuse the existing `chat.postMessage`, `chat.update` and `reactions.add` entries.
  - Add response schemas to `packages/slack/src/schemas/responses.ts`.
  - Add `REASONS` entries for `invalid_trigger_id`, `expired_trigger_id`, `not_in_channel`, `cannot_dm_bot` and `views_publish_rate_limited`.
- **Inbound app events:**
  - `SlackDelivery` currently drops `app_home_opened` and `link_shared`.
  - Map them to an `AppEvent` union (`HomeOpened`, `LinksShared`), not to `ChatChange`, because they don't change chat state.
  - Ingest announces them through an `AppEvents` port, after `announceArrivals`.
  - `authorizedMembers` drops bot authorizations, so these events are routed by team id.
- **Socket mode:** `packages/slack/src/transport/socket-mode.ts` acks `interactive` envelopes and drops them. Forward them to `SlackInteractions.receive` (S2) and ack with its reply, so dev sees clicks.
- **Manifests**, prod and dev, generated from the constants:
  - Bot events: `app_home_opened` and `link_shared`.
  - Bot scopes added: `im:write`, `reactions:write`, `links:read`, `links:write` and `commands`.
  - App Home tab on, messages tab on.
  - One message shortcut, `avazal_actions`.
  - `avazal.com` as an unfurl domain.
  - Not `app_mentions:read`: no step uses it. Not `emoji:read` for the bot: custom emoji come from the member's token, which already has user scopes.
  - Changing bot scopes means every install re-consents. Nobody uses the app yet, so do it once, here.
- **Fake:**
  - Add the four methods to a new `methods/views.ts` family in `packages/fakes/src/slack`, registered in `http/routes.ts`.
  - Store published views per user and opened modals per `trigger_id`. Expire trigger ids after 3 seconds of fake time.
  - Add `deliverInteraction(payload)`, which signs and posts a form-encoded `payload=` like Slack does.
- **Tests:**
  - `slack-fake-schemas.test.ts` gets an entry per method.
  - The wire tests cover the never-retry and `OutcomeUnknown` behaviour.
  - A schema test decodes every fixture in `packages/slack/fixtures/blocks/`.
- **Done when:**
  - The contract tests pass against the fake.
  - `bun --cwd packages/slack slack:home` publishes the App Home fixture to a member of the dev workspace, and `assertSandboxTeam` guards it.

## S2 · Interactivity

- **Reuses:**
  - `ingest.verify` and the Slack signature check (`packages/slack/src/auth/signature.ts`).
  - The route `/webhooks/slack/interactivity`, which today only logs.
  - The chat workspace row for the payload's team id, read with a small `ChatWorkspaces.byTeam` query (the table is sealed, so this is a new read, not an existing lookup).
  - `ChatJobs` dedup hashing (`dedupHash`).
- **Not reused:** `resolveAppAction` (`packages/slack/src/mapping/messages/app-actions.ts`) is the demo-catalogue mirror for the chat sandbox. It stays as it is.
- **New schemas:**
  - `packages/schema/src/slack/interactions.ts` holds the inbound payloads Slack sends: `BlockActions`, `ViewSubmission`, `ViewClosed` and `MessageAction`, discriminated on `type` and decoded from `Schema.parseJson` of the `payload` form field.
  - `packages/schema/src/assistant/actions.ts` holds the `AppAction` union, each member a `Schema.TaggedStruct`:
    - `ClaimLoop`, `StartRun {agent?}`, `WatchShip`, `LinkIssue`
    - `MarkOwed {mark: done | snoozed | not_mine | not_ask, until?}`
    - `SendReply {loopId}`, `EditReply {loopId}`
    - `SaveSettings {patch: ChatPreferencesPatch}`
    - `OpenShortcut`, `DismissNudge {nudgeId}`
- **Encoding.**
  - A button's `value` is `Schema.encode(Schema.parseJson(AppAction))`. Its `action_id` is the tag plus a short suffix, so ids are unique within a view.
  - A modal's `private_metadata` carries its action the same way.
  - A unit test renders every fixture and asserts that every encoded value is at most 2,000 characters.
- **New service:** `SlackInteractions` in `apps/server/src/assistant/slack-interactions.ts`.

  ```ts
  export interface SlackInteractionsShape {
    readonly receive: (request: IngestRequest, options: { trusted: boolean }) => Effect.Effect<InteractionReply, InvalidSignature>
  }
  ```

  1. Verify, unless trusted (socket mode).
  2. Decode, then resolve the actor: team id → chat workspace, then Slack user → Avazal member. A non-member gets `Ignored`, and nothing is sent to them.
  3. **Inline lane**, under `Effect.timeout("2 seconds")`: `OpenShortcut` and `EditReply` call `views.open` while the `trigger_id` is live, and `ViewSubmission` validation errors return a `response_action: errors` reply.
  4. **Everything else** is enqueued as an `AssistantAction` job and acknowledged with an empty 200.
  5. One exhaustive `Match.valueTags` over `AppAction` sits in `apps/server/src/assistant/assistant-actions.ts`. Each arm calls the owning service. Adding a tag without a handler doesn't compile, which replaces draft 1's "no central switch".
- **Feature gate:** an org without `assistant` gets `Ignored`.
- **Done when:**
  - A signed fake payload for each tag reaches its handler. The S3–S6 arms start as `Effect.void` until their step lands.
  - An unknown action and a bad signature are logged and acknowledged, or rejected with 401.
  - An inline `views.open` after a fake 3-second delay surfaces `expired_trigger_id` as a logged warning, not a 500.

## S3 · Owed

The backend can start before D0, in parallel with S1.

**What's true today.**
- `ambient_labels` holds one label per message per org: `type`, `asks_action_p`, no member column.
- Labels are written only for live messages less than 15 minutes old.
- Bot and short messages get a rule label with no `asksActionP`. Failures get a fallback label with no `asksActionP`.
- Nothing knows who spoke last in a thread or whether the viewer replied, but the data is there: `chat_messages_thread_idx (conversation_id, thread_root_id, sent_at)` makes "later replies" cheap.
- `chat_conversations.shared`, `chat_members.org_external_id` and `is_guest` tell you who the customer is. `authorKindOf` in `packages/ambient/src/domain/triggers/facts.ts` already computes it.

**Reuses:**
- `ASKS_ACTION = 0.75` (`packages/ambient/src/domain/priority/resolve.ts`). Export it and use it everywhere. Mail's `NEEDS_REPLY_THRESHOLD` and the tab `tabOf` are unrelated and are not used.
- `authorKindOf` and `chatFacts`.
- `chat_mentions`.
- `chat_activity_done` for done, and the Later store (`packages/chat/src/repositories/messages/chat-later.ts`) for snooze.
- `ambientFeedback` for `not_mine` and `not_ask`. Add both to `FeedbackKind`.

**New:**
- **Domain:** `packages/ambient/src/domain/assistant/owed.ts`, pure, with no Effect.

  ```ts
  export const OwedReason = Schema.Literal("dm", "mentioned", "thread", "customer")
  export const OwedFacts = Schema.Struct({
    label: Classification,
    viewer: Schema.Struct({ memberId: ExternalId, homeTeam: Schema.String }),
    message: Schema.Struct({ authorId: ExternalId, authorKind: AuthorKind, place: Schema.Literal("dm", "group", "channel"), shared: SharedState, mentionsViewer: Schema.Boolean, viewerInThread: Schema.Boolean }),
    after: Schema.Struct({ viewerReplied: Schema.Boolean, teamReplied: Schema.Boolean, claimedBy: Schema.Option(Schema.String) }),
  })
  export const owedBy: (facts: typeof OwedFacts.Type) => Option.Option<typeof OwedReason.Type>
  ```

  - The rules are checked in order, and the first match wins:
    1. Never owed: the author is the viewer or an app; the label has no `asksActionP`, or it's below `ASKS_ACTION`; the viewer already replied after it.
    2. `dm`: a DM or group DM to the viewer.
    3. `mentioned`: the message mentions the viewer.
    4. `thread`: a reply in a thread the viewer started or posted in.
    5. `customer`: a shared channel with an external or guest author, no teammate has replied since, and nobody has claimed it. If someone has claimed it, it's owed only to the claimer, through their loop.
  - `OwedItem` is `{ ref, conversation, from, reason, type, customer, receivedAt, loop? }` and is encoded on the wire. `OwedPage` is `{ items, cursor, counts: { yours, customers } }`.
- **Repository:** `OwedStore.candidates(viewer, since, cursor)` in `packages/ambient/src/repositories/assistant/owed-store.ts`.
  - One SQL query over labels above the threshold from the last 14 days, in conversations where the viewer is a member.
  - It joins the author, mentions and an `exists` check for later replies.
  - It excludes the viewer's done, snoozed and `not_mine` or `not_ask` marks.
  - It returns `OwedFacts`. `owedBy` runs in TypeScript, so the rule has one tested home and the SQL only narrows the set.
- **Service:** `Owed` in `packages/ambient/src/services/assistant/owed.ts`.

  ```ts
  export interface OwedShape {
    readonly page: (viewer: Viewer, cursor: Option.Option<OwedCursor>) => Effect.Effect<OwedPage>
    readonly counts: (viewer: Viewer) => Effect.Effect<OwedCounts>
    readonly mark: (viewer: Viewer, ref: MessageRef, mark: OwedMark) => Effect.Effect<void, OwedNotFound>
  }
  ```

  `mark` routes `done` to activity-done, `snoozed` to Later with `remindAt`, and `not_mine` or `not_ask` to `ambientFeedback`. Then it emits the change.
- **Label hook.** `LabelArrivals` port in `packages/ambient/src/ports`. The `ClassifyChat` handler calls it after a `"labelled"` outcome. The implementation does three things:
  - sends `AssistantChanged { scope: "owed" }`;
  - enqueues `RefreshHome` for chat accounts with `home_opened_at` set who are in that conversation;
  - enqueues `OwedUrgent` when the verdict priority is `urgent` (S7).
- **No backfill** (owner decision). Owed only covers messages labelled live. Home's empty state says "New asks show up here as they arrive."
- **API:**
  - A new `assistant` HttpApi group in `packages/schema/src/assistant/api.ts`, with the `AssistantAccess` middleware: `GET /v1/assistant/owed?cursor=` and `PATCH /v1/assistant/owed/:conversationId/:messageId { mark, until? }`.
  - Handlers go in `apps/server/src/routes/assistant/owed.ts`.
- **Realtime:** one signal, `AssistantChanged { scope: "owed" | "loops" }`, not two. It needs the six touch points that every signal has:
  - the `realtime.ts` union;
  - `events.ts` `liveKey` and `line`;
  - the `audience` in `realtime.ts`, which is workspace viewers;
  - a frame in `live-events.ts`;
  - a parser in `chat-feed.ts`;
  - a listener in `chat-event-stream.ts`.
- **Done when:**
  - Pure tests cover each reason, each never-owed rule, "already replied", "a teammate replied to the customer" and "claimed by someone else".
  - An integration test seeds one channel with two members and gets different pages for each.
  - A `not_mine` mark writes `ambientFeedback`, and the item leaves the page.
  - The Owed query's `EXPLAIN` uses `ambient_labels_created_idx` with the 14-day bound, checked in the integration test.

## S4 · App Home, first DM, settings

- **Reuses:**
  - `SlackSurfaces.publishHome` and `postDm`, plus `Owed.page`.
  - `ChatPreferences` (`packages/schema/src/chat/messages/saved.ts`, `GET`/`PUT /v1/chat/preferences`).
  - The notification matrix: `NoticeSettings`, `notices-table.tsx` and `NOTICE_GROUPS`.
  - `chat_members.time_zone`.
- **Preferences.** Add `reactionSignals` and `reactionTriggers`. Each is `Schema.optionalWith(..., { default })`.
  - `reactionSignals`: per event (`claimed`, `working`, `shipped`, `failed`, `watching`), `{ enabled: false, emoji, as: "user" | "bot", sharedChannels: false }`.
  - `reactionTriggers`: `{ claim: "eyes", run: "robot_face", watch: "bell", done: "white_check_mark" }`.
  - **DRY fix:** a new preference currently has to be written in three places (struct, `DEFAULT_CHAT_PREFERENCES` and the patch). Make every field `optionalWith` and derive `DEFAULT_CHAT_PREFERENCES = Schema.decodeSync(ChatPreferences)({})`. That leaves two places, and the patch stays `Schema.partial`.
- **Notifications:**
  - Add `NoticeKind`s `owedUrgent` and `loopDraft`. "Agent run needs you" reuses `agent`. There's no digest or recap kind: those are schedules a member asks for (`triggers-v2.md`).
  - `NoticeChannels` already has `desktop`, `inApp` and `slackOpen` ("notify even while Slack is open", only for `SLACK_NOTICE_KINDS`). Add `slackDm: Schema.Boolean` for delivery as a Slack DM from the bot. It defaults to on for `loopDraft`, which is a reply to something the member did, and off for everything else. Like `slackOpen`, the table shows "—" for kinds where it doesn't apply, using a second kind list next to `SLACK_NOTICE_KINDS`.
  - The Settings → Notifications matrix picks up the new rows and column with no new table.
- **App Home:** `AssistantHome` in `packages/ambient/src/services/assistant/assistant-home.ts`.
  - `model(viewer)` returns `HomeModel`: owed counts and the top items, loops in flight, setup progress and settings.
  - `renderHome(model): HomeView` is pure and lives in `packages/ambient/src/domain/assistant/home-view.ts`. It's tested against the D0 fixture.
  - Setup progress is derived, never stored. The five steps are: Slack account connected, app installed, first owed cleared, first loop claimed, notifications reviewed.
  - A member without Avazal sees one section, "Sign in with Slack to see what you owe", plus a button. This is a page they opened themselves, not a prompt.
- **Refreshing.**
  - The `RefreshHome { userId }` job is deduplicated per user per 10-second bucket, then publishes.
  - It's triggered by `HomeOpened`, `LabelArrivals`, Owed marks, loop changes and preference saves.
  - The `assistant:<userId>` job group keeps publishes in order.
- **First DM:**
  - On the first Home open after the bot grant links, the installer gets one welcome DM. The `assistant_nudges (welcome, once)` unique key makes it idempotent, and `home_opened_at` is set on their chat account.
  - Nobody else gets a DM until they've opened Home or signed in.
- **Web:**
  - Settings → Slack, a new section: the Reactions table and trigger emoji.
  - The emoji picker shows the standard set plus the workspace's custom emoji, read from `chat_emoji` through the existing `ChatReads.emoji`. That table is already kept fresh by `emoji_changed`.
  - App Home's settings section writes through `SaveSettings` → `ChatPreferencesStore.set`, so both surfaces read one store.
- **Done when:**
  - In dev, a new ask in a DM shows in Home within 2 minutes, and an empty Home shows the quiet empty line.
  - Marking one done in Home removes it from the web view live.
  - Changing a reaction emoji on the web shows up in Home.
  - A second `app_home_opened` sends no second welcome.
  - There are screenshots of Settings → Slack and the Notifications matrix, light and dark, and of Home in the dev workspace.

## S5 · Verbs and loops

Needs S0's run-to-key binding.

- **Reuses:**
  - `ReactionAdded` (`packages/slack/src/mapping/events/reaction-events.ts`).
  - `RunControl.start` with a `ChatThread { conversationId, threadRootId, messageId }` source. Run ids are deterministic per message and key, so a double 🤖 is idempotent.
  - `RunReplies.refresh` (`apps/server/src/agents/run-slack.ts`).
  - `ChatWrites` `react`, for reactions as the member.
  - `SlackSurfaces.react`, for reactions as the bot.
  - `makeBrandedId` and `packages/schema/src/ids/prefixes.ts`.
- **Hook:** a `ReactionArrivals` port, called from ingest `process()` for live `ReactionAdded` changes only.
  - Its external conversation id is mapped through `store.conversationIdOf`, as `announceArrivals` does.
  - The implementation checks an in-memory set of assistant member ids per workspace, refreshed every 60 seconds with `Cache`. Only those reactions are enqueued as `AssistantReaction` jobs.
  - The job reads the reactor's `reactionTriggers` and maps the emoji to a verb, or does nothing.
  - A partner's or non-member's reaction never gets past the set.
- **Ids:** add `"lop"` to `ID_PREFIXES`, and define `LoopId = Schema.TemplateLiteral("lop_", Schema.String).pipe(Schema.brand("LoopId"))`.
- **Domain:** `packages/ambient/src/domain/assistant/loop.ts`, pure.

  ```ts
  export const LoopStage = Schema.Literal("claimed", "working", "shipped", "told", "dropped")
  export const LoopEvent = Schema.Union(Claim, Start /* runId */, Link /* run | pr | workItem | issue */, Ship /* Shipment */, Tell /* messageId */, Drop)
  export const advance: (loop: Loop, event: LoopEvent, at: Date) => Either.Either<Loop, InvalidTransition>
  export const signalsFor: (from: LoopStage, to: LoopStage, prefs: ReactionSignals, place: { shared: boolean; botInChannel: boolean }) => ReadonlyArray<SignalReaction>
  ```

  - `advance` is the only place stages change, and a table test covers every pair.
  - `signalsFor` returns nothing unless the owner turned that event on. In a shared channel it also needs `sharedChannels`. Bot reactions are skipped where the bot isn't in the channel.
- **Service:** `Loops`, with `claim`, `startRun`, `watch`, `link`, `shipped`, `told`, `drop` and `list(viewer)`. Each method follows the same steps:
  1. Load the loop with `select … for update`.
  2. Call `advance`.
  3. Save.
  4. Apply `signalsFor`.
  5. Emit `AssistantChanged { scope: "loops" }` and `RefreshHome` for the owner.
- **Runs:**
  - `startRun` uses the member's last-used agent key. With none, it DMs the D0 picker.
  - The run watcher (`packages/agents/src/services/run-watcher.ts`) already calls `RunReplies.refresh(runId)` on every run change. The loop update hangs off that same call: the `RunReplies` implementation in `apps/server/src/agents/run-slack.ts` also calls `Loops.runChanged(runId)`, which sets `working` and links new PR URLs from `RunStore.recentPullRequests`. No new port.
  - Run cards in Slack stay with `RunReplies.refresh`.
- **Shortcut:** `avazal_actions` opens the D0 modal (inline lane) with the same verbs.
- **API:** `GET /v1/assistant/loops` in the `assistant` group.
- **Done when:**
  - In dev, 👀 creates a loop and 🤖 starts a run. Nothing is added to the message by default.
  - Turning on `claimed` adds 👀 as the chosen identity. A shared channel needs `sharedChannels` as well.
  - A partner's reaction does nothing.
  - A second 👀 by another member on a claimed ask doesn't steal it. It shows "claimed by Sam" in their Home.

## S6 · Ship and tell

Draft 1 assumed there was a "PR merged" event. There isn't. Merge is found only by the work-item poller, which needs a Slack List row with merge enabled. The stored GitHub delivery (`apps/server/src/routes/webhooks/github-delivery.ts`) keeps `merged`, `merged_at` and the SHAs, but not the PR's URL, title or body. Linear deliveries are stored and never processed, and they keep only the issue id.

- **Reuses:**
  - GitHub `pull_request` deliveries, which already land in the GitHub inbox (`apps/server/src/worker/github-reconciliation.ts`, `repoEvents`).
  - The work-completion worker (`apps/server/src/worker/work-completion-worker.ts`).
  - The Linear delivery store (`apps/server/src/routes/webhooks/linear.ts`).
  - `DraftModel.generate` (`packages/ai/src/services/drafts/draft-model.ts`), which is only the Anthropic structured-output plumbing. The mail prompts and `shouldDraft` are mail-only and are not reused.
  - `ChatWrites.send`, as the owner.
- **One port for "it shipped":** `Shipments` in `packages/ambient/src/ports/shipments.ts`.

  ```ts
  export const Shipment = Schema.Union(PullMerged /* repo, number, url, title, body, mergedAt */, WorkItemDone /* workItemId */, IssueClosed /* issueId, title */)
  export interface ShipmentsShape { readonly shipped: (organizationId: string, shipment: Shipment) => Effect.Effect<void> }
  ```

  - **Parsers first.** Extend the GitHub `PullRequest` delivery schema with `html_url`, `title` and `body`, and the Linear envelope's `data` with `title` and `state.type`. Both are optional fields, so stored deliveries still decode.

  It has three producers:
  - GitHub reconciliation, for any delivered `pull_request` closed with `merged: true` in an installed repo.
  - The completion worker, when a `CompleteWorkItem` settles `verified`.
  - The Linear route, for an `Issue` update whose `state.type` is `completed`. Set `handled_at`.

  `Loops.shipped` matches on repo plus PR number (run PR URLs are parsed to the same key), work item or issue id, then advances the loop.
- **Reply draft:** `LoopReply.draft(loop)` returns `Effect<ReplyDraft, DraftFailed>`.
  - The facts are: the ask, the last 10 thread messages, the PR title and body or the issue title, the owner's name and whether the channel is shared.
  - The prompt is `LOOP_REPLY_SYSTEM`, written in the owner's voice. It says the fix is done and rolling out, never that it's live.
  - The output schema is `{ body }`. The checks are: at most 600 characters, and no internal GitHub or Linear URLs in a shared channel.
  - It uses `generateChecked`'s one-retry pattern, and the model comes from the existing `AI_DRAFT_MODEL` config.
  - Evals go in `packages/ai/evals/loop-reply`: 20 fixture loops scored against a rubric (accurate, short, no internal leak, sounds like a person). A PR that changes the prompt reports the scores.
- **Draft DM:**
  - If `loopDraft` has `slackDm` on, `postDm` sends the D0 "draft ready" message with Send and Edit. Otherwise it goes to the in-app notice stream.
  - **Send:** `ChatWrites.send` posts in the original thread as the owner, with `client_msg_id` derived from the loop id, so a double click posts once. Then `Loops.told`, and the DM is updated to "Sent".
  - **Edit:** opens a modal prefilled with the draft (inline lane). Submitting it sends the same way.
- **Done when:**
  - A merged-PR delivery fixture moves its loop to shipped.
  - The owner gets the DM.
  - Send posts once, as them, in the thread.
  - A Linear completed fixture does the same for an issue-linked loop.
  - The eval scores are in the PR.

## S7 · Asked-for schedules

There is no default digest, recap, invite or back-off note. Avazal sends a member something on a schedule only when they asked for it. That's a scheduled trigger, specified in [`triggers-v2.md`](triggers-v2.md) (A1 to A5): "every weekday at 9, DM me what I missed" becomes `Schedule [Weekdays] at [9:00] → Avazal → Me`.

- **What S7 still owns:** `OwedUrgent`, sent from `LabelArrivals` when the priority is `urgent` and the ask is `owedBy` the viewer. It's limited to 3 a day per member, and its `slackDm` column defaults off.
- **Done when:** `TestClock` tests cover the urgent cap and an urgent ask while `slackDm` is off, which goes in-app only.

## S8 · Request access

Runs alongside S3–S4.

- **Reuses:**
  - `Billing.hasAccess` and `AccessPending`.
  - `apps/web/src/components/auth/waitlist.tsx`.
  - The match-and-grant logic in `apps/server/scripts/grant-access.ts`.
- **New:**
  - Move the grant logic into an `AccessGrants` service (`apps/server/src/billing/access-grants.ts`) with `find(match)` and `grant(organizationId, features)`. The script becomes a thin CLI over it, so review and the script share one path.
  - Split `Authentication` into identify and require-access. A `PendingAuthentication` middleware identifies the member but allows `AccessPending`, and only the request routes use it.
  - Add the `access_requests` table, `POST /v1/access/requests` and `GET /v1/access/requests/mine`.
  - Add the D0 form on the waitlist page (Charlie skill), with its sent and not-yet states.
  - A referral is `?via=<userId>&from=<objectId>` on shared-page and invite links. It's kept through sign-in and stored on the request.
  - Add `grant-access --review`, which lists pending requests with their answers, and `--approve <id>`, which grants access plus the `assistant` feature and marks the request approved.
- **Done when:**
  - A request with a referral stores it.
  - Approving it flips the waitlist page to the app on the next focus.
  - The script and review share `AccessGrants` tests.
  - There are screenshots of the form and its states, light and dark.

## S9 · Shared pages and previews

`docs/plans/shared-pages.md` is the spec. It's built in three PRs, because P1 needs object-access work that doesn't exist yet.

**What's true today:**
- `slackProvider` is link-only (`disableSignUp: true`), and it revokes Slack guests.
- `ensure-membership` creates an empty org for any user without one.
- `/o/$id` (`apps/web/src/routes/_authed/o/$id.tsx`) is a redirect under `_authed`. Its fallthrough sends `arun_` and `lin_` ids to chat, which is a bug.
- `ObjectPrefix` has no `lst` or `tsk`.
- None of `access-implementation.md` A1–A4 is built: no `Guest`, `PrincipalAuthentication`, `SharedApi`, `ObjectPolicy` or `Access`. A0 is built.

**The three PRs:**

| PR | Scope | Depends on |
|---|---|---|
| S9a (P0) | `slack-signin` OpenID provider; team-id join rule in `planMembership`; a Slack-only user with no matching team goes to request access instead of getting an empty org; session 30 days, refreshed daily; `lst`/`tsk` prefixes and kinds; `/o/$id` out of `_authed`, with the fallthrough fixed; `SharedFrame` with list and item pages for members, gated by the synced conversation roster; incremental `lists:read`/`lists:write` at first edit | S8 (shares the authentication split) |
| S9b (P1) | Access A1–A4, then `Guest`, `SharedApi`, the object-scoped stream, Slack guests | S9a |
| S9c (P2) | Unfurls through `SlackSurfaces.unfurl` on `LinksShared`; Open Graph; `object_share_views`; referral credit into S8; the "pull line" on shared pages | S1, S8, S9a |

**The S9a risk.** A teammate who signs in with OpenID only has no Slack token. Their page reads the org's synced list data and checks their Slack user id against the synced roster. It never calls Slack with someone else's token on their behalf. The leak tests in `shared-pages.md` are part of S9a, not S9b.

Work Objects come last, after the Marketplace submission.

## Order and parallel lanes

```
S0 ──┬─▶ S1 ─▶ S2 ──┐
     ├─▶ S3 ────────┼─▶ S4 ─▶ S5 ─▶ S6 ─▶ S7
     └─▶ S8 ─▶ S9a ─┼─▶ S9b
D0 (Paper) ─────────┘   S1 + S8 + S9a ─▶ S9c
```

- **Running together:** S1, S3 and S8 after S0, with D0 alongside. Their write sets don't overlap: S1 owns `packages/slack`, `packages/fakes` and `infra/slack`; S3 owns `packages/ambient/**/assistant` and the `assistant` API group; S8 owns billing, authentication and the waitlist.
- **In sequence:** S4 → S5 → S6 → S7, because each extends the one before.
- **S9a** waits for S8, because both touch authentication.
- **Automations** (`triggers-v2.md`): A0 first, alongside S0. A1 after S0, alongside S1 and S3. A2 after S1, A3 after S3, A4 after A1, A3 and S2. A5 waits for `ambient-backend.md` PR 4. J1 lands with S3.
- **Size:** about 12 PRs (S0–S8, plus S9a, S9b and S9c), and 6 more for automations (A1–A5, J1). S9b is the largest.

## Quality bar for the AI parts

- **Owed precision:** before Owed is turned on for anyone but the owner, at least 80% of Owed items are real asks on a 200-message sample from the dev workspace. Report it in the S3 PR.
- **Reply drafts:** the S6 eval set has 20 loops. Every prompt change reports the scores.
- **Kill switch:** each AI path is off when its `NoticeKind` is off, and all of it is off without the `assistant` feature.
- **Classification:** the Jev questions, gaps and eval loop are in `triggers-v2.md` (Jev classification). J1 lands with S3.

## Risks

- **Bot scope change:** every install has to re-consent. Do it once, in S1, while nobody uses the app.
- **The `trigger_id` lasts 3 seconds.** Modals open only on the inline lane. Anything slow goes after a job.
- **Ingest latency:** ports enqueue work and return. A port that queries the database inline can push live applies past 2 seconds, and they fall back to the queue.
- **Owed starts empty:** with no backfill, a new member sees little on day one. The empty line sets the expectation.
- **Classifier coverage:** edited messages and short asks with no `?` never get `asksActionP`. Owed misses them, and that's acceptable for v1. Measure it in the precision sample.
- **The customer heuristic:** a teammate who isn't in Slack Connect but replies from another channel doesn't count. Claiming fixes it by hand.

## Corrections to draft 1

- The Slack fake is at `packages/fakes/src/slack`, not `packages/slack-fake`. `makeBotCredentials` is in `connections/bot-token.ts`. `assertSandboxTeam` is in `scripts/sandbox-team.ts`.
- `effect-service-design` doesn't exist. Use `effect-best-practises`.
- `AppReplies` is a chat-sync service, provided only on the job path. S0 fixes that.
- `NEEDS_REPLY_THRESHOLD` and the tab `tabOf` are mail and file-tab code. Owed uses ambient's `ASKS_ACTION`.
- `assistantNotifications` would duplicate `NoticeSettings`. `owed_marks` would duplicate activity-done and Later. `nudges` and any onboarding flag are merged into `assistant_nudges`.
- Draft 2's `assistant_members` repeated `chat_accounts`; it's two columns there now. Its extra label index already existed. Its emoji cache duplicated `chat_emoji`. Its `RunOutcomes` port duplicated the `RunReplies.refresh` hook. Its `slack` notice column ignored the existing `slackOpen`; the new one is `slackDm`.
- Draft 2's S6 assumed stored GitHub deliveries keep the PR URL, title and body. They don't, so S6 extends both parsers first.
- There is no "PR merged" event or Linear issue-closed mapping, so S6 adds `Shipments`.
- There is no claim object, and no run-to-work-item link. S5 adds `loops`.
- Interactivity isn't handled anywhere, and socket mode drops it. S1 and S2 add it.
- `blocks.validate` doesn't exist. `data_table` isn't allowed in modals.
- `app_mentions:read` and the bot `emoji:read` scope are dropped, because no step uses them.
- In `access-implementation.md` the steps are A0–A4. Only A0 is built.
- Paper is reachable from the swarm, so D0 doesn't have to run locally.
