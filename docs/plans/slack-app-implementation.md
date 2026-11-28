# Slack app implementation

Build plan for `docs/strategy/avazal-plan.html`. Shared pages have their own spec: `docs/plans/shared-pages.md`.

## Every agent prompt includes

- Read the plan section for the step, then the skills: effect, effect-composition, effect-service-design, code-standards, repo-hygiene, repo-map.
- **Services:** `Context.Tag` + `Layer.effect`. Schemas go first, in `packages/schema`, and types are derived from them. `Schema.TaggedError` for errors.
- **Effects:** `Effect.fn` with one span per exported method. `Clock` for time, `Config` for env.
- **Handlers stay thin:** behaviour lives in services.
- **Hooks into ingest are ports in `packages/chat/src/ports`,** shaped like `MessageArrivals` and `AppReplies`. Never call another domain's service from ingest directly.
- **Reuse before adding:** each step lists what it reuses. A new table, Tag or helper needs a reason in the PR.
- No `//` comments, no `any`, no casts. Commit only your own paths, with no attribution and no push. Done when `bun run fix`, `check`, `typecheck`, `knip` and `test` pass, plus `test:integration` if the DB is touched.

## Steps

One agent per step, in order. Each step gets a medium `/code-review` before the next starts.

### S1 · Bot surfaces

- **Reuses:**
  - `chatBotGrant` / `ChatBotGrants` and `makeBotCredentials` for the bot token.
  - `WriteContext.writerFor` for bot posts.
  - `messageBlocks` / `personaParams`.
- **New:**
  - A `SlackSurfaces` port in `packages/chat/src/ports` (`publishHome`, `openModal`, `postDm`, `react`, `unfurl`), with a Slack implementation in `packages/slack/src/provider/writes`.
  - Block Kit schemas in `packages/schema/src/slack/blocks.ts`. The block catalogue script is a reference, not runtime code.
  - Manifest (`infra/slack/manifest.prod.yml` and dev):
    - Bot events: `app_home_opened`, `app_mention`, `link_shared`.
    - Bot scopes: `reactions:write`, `im:write`, `links:read`, `links:write`, `commands`, `app_mentions:read`.
    - One message shortcut.
- **Done when:** a slack-fake contract test covers each method, and the dev app publishes a Home tab.

### S2 · Interactivity

- **Reuses:** the signature check in `ChatWebhooksApiLive` and `resolveAppAction`.
- **New:**
  - `SlackActions` decodes `block_actions`, `view_submission` and `message_action` into one `AppAction` schema union, then dispatches each to a port. Each later step registers its own handler; there is no central switch.
  - The webhook replies within 3 seconds and enqueues any slow work on `ChatJobs`.
- **Done when:** a signed fake payload reaches a test handler, and an unknown action is logged and acknowledged.

### S3 · Owed

- **Reuses:**
  - `ambient_labels` (`Classification.type` question/request/bug, `asksActionP`), written by `AmbientClassifier` through `MessageArrivals`.
  - The threshold pattern of mail's `tabOf`.
  - `ambientFeedback` for "not mine" and "not an ask".
- **New:**
  - A pure `owedBy(classification, message, viewer)` in `packages/ambient/src/domain/owed/`. It decides addressed-to-me from mentions, DMs, thread participation and who spoke last.
  - An `Owed` service with `page`, `mark`, `count`. It's a query over labels and chat messages, not a copy.
  - An `owed_marks` table (member, message ref, `done | snoozed`, until).
  - An `OwedChanged` realtime signal for web and desktop.
- **Done when:** pure tests cover the addressee rules; an integration test checks the page for two members of one channel; dismissals write feedback.

### S4 · App Home and the first DM

- **Reuses:** `SlackSurfaces` and `Owed.page`.
- **New:**
  - An `AssistantHome` view model: owed rows, setup progress and team count, rendered as a `data_table`.
  - On install, one DM to the installer only.
  - First-open tracking in `assistant_members` (member, onboarded_at).
- Settings extend `ChatPreferences` (sealed in `member_settings.chat_preferences`, served by `GET`/`PUT /v1/chat/preferences`), so there's no migration. The new fields, each with schema defaults:
  - `assistantNotifications`: per kind, enabled, time and threshold. On by default.
  - `reactionSignals`: per loop event, enabled, emoji, `user | bot`, and a shared-channels switch. Off by default.
  - `reactionTriggers`: verb to emoji.
- One contract feeds the Settings → Slack tables and an App Home settings section. Emoji choices come from the standard set plus `emoji.list`.
- Draw the Paper board before building the UI.
- **Done when:** installing in dev shows real owed items in Home within 2 minutes; a second `app_home_opened` doesn't onboard again.

### S5 · Verbs and loops

- **Reuses:**
  - `ReactionAdded` from `packages/slack/src/mapping/events/reaction-events.ts`.
  - `RunControl.start` with a `ChatThread` source.
  - `RunReplies.refresh` for run cards.
  - The ids registry in `packages/schema/src/ids/prefixes.ts`.
- **New:**
  - A `ReactionVerbs` port called from ingest `process()`, next to `AppReplies.seen`.
  - A `Verb` schema: claim, run, watch, done. It maps each member's `reactionTriggers`, and counts only members' reactions.
  - A `Loops` service and `loops` table (`loop_` id; ask message ref, owner, work item, run, stage times for claimed, linked, shipped, told).
  - The member's own reaction is the trigger, and Avazal adds nothing by default. Only for events enabled in that member's `reactionSignals` does Avazal add the chosen emoji, as the member or the bot as they picked (inside `RunReplies.refresh` for run events). Bot reactions are skipped where the bot isn't in the channel.
  - The message shortcut opens the same verbs in a modal.
- **Done when:** in dev, 👀 creates a claimed loop and 🤖 starts a run, with nothing added to the message by default; enabling a signal adds that emoji as the chosen identity; a partner's reaction does nothing.

### S6 · Ship and tell

- **Reuses:**
  - `work-merge-observer` (`eligibleMerge`) and the work-completion worker.
  - The Linear delivery store.
  - `DraftModel` and `should-draft` from `packages/ai/src/services/drafts`.
  - `ChatWrites.send` as the member.
- **New:**
  - A `WorkCompleted` port the completion worker calls, which `Loops.shipped` implements.
  - Linear issue-closed mapping into the same port.
  - A `LoopReply` that drafts "Fixed and live" from the PR, then a DM with Send and Edit buttons. Send posts as the owner.
- **Done when:** a merged PR in a fixture moves the loop to shipped, the owner gets a draft, and Send posts in the original thread as them.

### S7 · Digest and nudges

- **Reuses:**
  - `ensure_schedule` in `infra/server.sh` and `LocalSchedulesLive` for the hourly tick.
  - `makeWake` / `runWhenDue` for per-member send times.
  - `Owed.page`.
- **New:**
  - Every send checks `assistantNotifications` first.
  - An `OwedDigest` job that sends only when something is new or ageing, rechecks state at send time, and backs off after five ignored digests.
  - A `nudges` table (member, kind, sent_at, acted_at).
  - A Monday recap built from `loops`.
  - The pull line and the desktop invite trigger after five loops.
- **Done when:** clock-driven tests cover send, skip, back-off and recap.

### S8 · Request access

- **Reuses:**
  - `Billing.hasAccess`, `AccessPending`, `waitlist.tsx`.
  - The match-and-grant logic in `grant-access.ts`.
- **New:**
  - Move the grant logic into an `AccessGrants` service, used by both the script and review.
  - An `access_requests` table (org, answers, referral code, status, reviewed_at).
  - `POST /v1/access/requests`.
  - A three-question form on the waitlist page.
  - A `--review` mode in the script for the Monday pass.
- **Done when:** a request with a referral code is credited, and approving it grants access through Autumn.

### S9 · Shared pages and previews

Follow `docs/plans/shared-pages.md` phases P0–P2:
- Slack sign-in.
- Auto-join by Slack workspace.
- The `SharedFrame` page.
- Guests (access A1–A5).
- Link previews through `SlackSurfaces.unfurl`.

Work Objects come last, after the Marketplace submission.

## Order and parallel work

S1 → S2 → (S3 → S4) ‖ S8 → S5 → S6 → S7 → S9. S8 touches only auth, billing and web, so it can run alongside S3 and S4.
