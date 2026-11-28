# Slack app implementation

Build plan for the Slack-first assistant. The why is in `docs/strategy/avazal-plan.html`. Shared pages have their own spec: `docs/plans/shared-pages.md`. This doc is written for cloud agents and works without any other context.

## Setup for cloud agents

- **Start:** `bash scripts/cloud/setup.sh && bash scripts/cloud/session.sh`.
- **Read first:**
  - `AGENTS.md` and `CLAUDE.md`.
  - `.agents/skills/cloud-e2e/SKILL.md`.
  - The skills: effect, effect-composition, effect-service-design, code-standards, repo-hygiene, repo-map.
  - The skills for web UI: charlie, design-system, no-layout-shift.
- **Slack:**
  - Test against the dev workspace (`avazal.slack.com`, team `T0CB9435L4X`) or `packages/slack-fake`, never a real customer workspace.
  - Every live script calls `assertSandboxTeam`.
- **Rollout gate:** add `assistant` to `WorkspaceFeature` in `packages/schema/src/workspace-features.ts`. Every new route and job checks it. Turn it on per org with `bun run billing:grant-access --feature=assistant`.
- **One branch and one PR per step.** Branch from `main`. Don't merge.

## Rules for every step

- **Effect:**
  - `Context.Tag` + `Layer.effect`.
  - `Schema` first in `packages/schema`, with types derived from it.
  - `Schema.TaggedError`.
  - `Effect.fn` with one span per exported method.
  - `Clock` for time, `Config` for env, `Schedule` for retries.
  - Never log tokens.
- **Handlers stay thin.** Hooks into chat ingest are ports in `packages/chat/src/ports`, shaped like `MessageArrivals` and `AppReplies`.
- **Reuse first.** Each step lists what it reuses. A new table, Tag or helper needs one line of justification in the PR.
- **Nothing Avazal adds to a message or thread is on by default.** Every public signal comes from the member's own `reactionSignals` settings. No DMs or prompts to non-members.
- **Hygiene:** no `//` comments, no `any`, no casts, no attribution in commits or PRs.
- **Done:** `bun run fix`, `check`, `typecheck`, `knip` and `test` pass, plus `test:integration` when the DB changes. Report in the PR anything you couldn't run.

## D0 · Designs first (local, before any UI step)

The Paper MCP runs only on Charlie's machine (`http://127.0.0.1:29979/mcp`), so this step runs locally, not in a cloud agent. Backend steps can start in parallel. UI parts of S4, S5, S7, S8 and S9 wait for their board.

| Board | Contents |
|---|---|
| App Home | Owed table (`data_table`), setup progress (2 of 5), team count, settings section |
| DMs | Installer DM, owed digest, urgent ask, agent run needs you, draft ready (Send / Edit), Monday recap, back-off notice |
| Shortcut modal | Claim, start agent (pick agent), watch for ship, link to issue |
| Settings → Slack | Notifications table, Reactions table (emoji picker, You/Avazal, shared-channels switch), trigger emoji |
| Request access | Three questions, sent, approved and not-yet states |
| Shared pages | List page, item page, sign-in card and every state (see `shared-pages.md`) |

- **Order:** Paper board, then a spec, then code, as `AGENTS.md` says.
- **Specs:** Block Kit surfaces go in `docs/design/slack-app-spec.md`. Each layout also becomes a JSON fixture in `packages/slack/fixtures/blocks/`, used by tests and checked with `blocks.validate`. App UI goes in the matching `docs/design/*-spec.md`.
- **Done when:** each board is "Design ✓ · build" on the "00 · Avazal run · index" board, and the specs are written.

## S1 · Bot surfaces

- **Reuses:**
  - `ChatBotGrants` (`packages/chat/src/repositories/accounts/chat-bot-grants.ts`) and `makeBotCredentials` for the bot token.
  - `WriteContext.writerFor` for posting.
  - `messageBlocks` / `personaParams`.
- **New:**
  - A `SlackSurfaces` port in `packages/chat/src/ports/slack-surfaces.ts`: `publishHome(member, view)`, `openModal(triggerId, view)`, `postDm(member, blocks)`, `updateDm(ref, blocks)`, `react(ref, emoji, as)`, `unfurl(event, unfurls)`.
  - The Slack implementation lives in `packages/slack/src/provider/writes/`, with fake support in `packages/slack-fake`.
  - Block schemas for the blocks we use (section, context, actions, header, divider, rich_text, data_table, card) in `packages/schema/src/slack/blocks.ts`.
  - Manifests in `infra/slack/` (prod and dev):
    - Bot events: `app_home_opened`, `app_mention`, `link_shared`.
    - Bot scopes: `reactions:write`, `im:write`, `links:read`, `links:write`, `commands`, `app_mentions:read`, `emoji:read`.
    - App Home tabs on.
    - One message shortcut, `avazal_actions`.
- **Done when:**
  - Contract tests in `packages/contract` pass against slack-fake for each method.
  - A script under `packages/slack/scripts/` publishes a Home tab in the dev workspace.

## S2 · Interactivity

- **Reuses:**
  - The signature check in `ChatWebhooksApiLive` (`apps/server/src/routes/webhooks/slack.ts`).
  - `resolveAppAction`.
  - `ChatJobs` for slow work.
- **New:**
  - An `AppAction` schema union in `packages/schema/src/slack/actions.ts`:
    - `ClaimLoop`, `StartRun {agent}`, `WatchShip`
    - `MarkOwed {mark: done | snoozed | not_mine | not_ask, until?}`
    - `SendReply {loopId}`, `EditReply {loopId}`
    - `SaveSettings {patch}`
    - `OpenShortcut`
  - A `SlackActions` service that decodes `block_actions`, `view_submission`, `message_action` and `app_home_opened` into an `AppAction`, then calls the matching port. Each later step provides its own handler layer; there is no central switch.
  - The webhook acknowledges within 3 seconds.
- **Done when:** a signed fake payload reaches a test handler, and an unknown action is logged and acknowledged.

## S3 · Owed (backend can start before D0)

- **Reuses:**
  - `ambient_labels` (`Classification.type`, `asksActionP`), written by `AmbientClassifier` through `MessageArrivals`. jev is already called once per message.
  - The threshold pattern of `tabOf` (`NEEDS_REPLY_THRESHOLD`).
  - `ambientFeedback` for `not_mine` and `not_ask`.
- **New:**
  - `packages/ambient/src/domain/owed/owed.ts`: a pure `owedBy(classification, message, viewer)`. It returns `OwedReason = mentioned | dm | thread_reply | customer_channel`, or nothing. It covers who spoke last and whether the viewer already replied.
  - An `OwedItem` schema: message ref, conversation, from, reason, type, customer, received at.
  - An `Owed` service with `page(member, cursor)`, `count(member)` and `mark(member, ref, mark)`. It's a query over labels and chat messages, never a copy.
  - An `owed_marks` table: member, message ref, `done | snoozed`, until.
  - An `assistant` HttpApi group: `GET /v1/assistant/owed` and `PATCH /v1/assistant/owed/:messageId`.
  - An `OwedChanged` `RealtimeSignal`, added to `ChatHints`, `live-events.ts` and the events stream.
- **Done when:**
  - Pure tests cover each reason and the "already replied" case.
  - An integration test returns different pages for two members of one channel.
  - A `not_mine` mark writes `ambientFeedback`.

## S4 · App Home, first DM, settings

- **Reuses:** `SlackSurfaces`, `Owed.page`, `ChatPreferences` (sealed in `member_settings.chat_preferences`, `GET`/`PUT /v1/chat/preferences`).
- **New:**
  - An `AssistantHome` view model rendered from the D0 fixture.
  - On install, one DM, to the installer only.
  - An `assistant_members` table (member, onboarded_at), so a repeat `app_home_opened` doesn't onboard again.
  - New `ChatPreferences` fields, all with schema defaults, so there's no migration:
    - `assistantNotifications`: per kind (`digest`, `urgent`, `run`, `draft`, `recap`), enabled, time and threshold. On by default.
    - `reactionSignals`: per event (`claimed`, `working`, `shipped`, `failed`, `watching`), enabled, emoji, `as: user | bot`, `sharedChannels`. Off by default.
    - `reactionTriggers`: verb (`claim`, `run`, `watch`, `done`) to emoji. Defaults 👀 🤖 🔔 ✅.
  - The Settings → Slack tables and the App Home settings section both read these fields.
  - Emoji options come from the standard set plus `emoji.list`.
- **Done when:**
  - Installing in dev shows real owed items in Home within 2 minutes.
  - Settings changed on the web show up in Home.

## S5 · Verbs and loops

- **Reuses:**
  - `ReactionAdded` (`packages/slack/src/mapping/events/reaction-events.ts`).
  - `RunControl.start` with a `ChatThread` source.
  - `RunReplies.refresh` (`apps/server/src/agents/run-slack.ts`).
  - The ids registry (`packages/schema/src/ids/prefixes.ts`).
- **New:**
  - A `ReactionVerbs` port called from ingest `process()` next to `AppReplies.seen`. It maps the reactor's `reactionTriggers` to a verb and ignores reactions from anyone who isn't a member.
  - A `loop` id prefix.
  - A `Loops` service and `loops` table: id, org, ask message ref, owner member, `stage` (`claimed | working | shipped | told | dropped`), work item, run, PR URL, and the `claimed_at`, `linked_at`, `shipped_at`, `told_at` times.
  - Public reactions only for events enabled in the owner's `reactionSignals`, using their emoji and identity:
    - Shared channels also need `sharedChannels` on.
    - Bot reactions are skipped where the bot isn't in the channel.
    - Run events go through `RunReplies.refresh`.
  - The message shortcut opens the D0 modal with the same verbs.
  - A `LoopChanged` realtime signal and `GET /v1/assistant/loops`.
- **Done when:**
  - In dev, 👀 creates a loop and 🤖 starts a run, with nothing added to the message by default.
  - Turning on a signal adds that emoji as the chosen identity.
  - A partner's reaction does nothing.

## S6 · Ship and tell

- **Reuses:**
  - `makeWorkMergeObserver` / `eligibleMerge` and the work-completion worker.
  - The Linear delivery store (`webhooks/linear.ts`).
  - `DraftModel` and `should-draft` (`packages/ai/src/services/drafts/`).
  - `ChatWrites.send` as the member.
- **New:**
  - A `WorkCompleted` port that the completion worker calls; `Loops.shipped` implements it.
  - Linear issue-closed mapping into the same port.
  - A `LoopReply` that drafts "Fixed and live" from the PR title, body and diff summary.
  - A draft-ready DM with Send and Edit. Send posts in the original thread as the owner and sets `told_at`. Edit opens a modal.
- **Done when:** a merged PR fixture moves the loop to shipped, the owner gets the DM (if `draft` is on), and Send posts as them in the thread.

## S7 · Digest and nudges

- **Reuses:**
  - `ensure_schedule` (`infra/server.sh`) and `LocalSchedulesLive` for an hourly `AssistantDigestTick`.
  - `makeWake` / `runWhenDue` for per-member times.
  - `Owed.page`, `assistantNotifications`.
- **New:**
  - An `OwedDigest` job. It sends only when something is new or ageing, rechecks state at send time, and backs off after five ignored digests with a one-time "paused" note.
  - A `nudges` table: member, kind, sent_at, acted_at.
  - The Monday recap from `loops`.
  - The pull line on shared pages, and the desktop invite after five told loops.
- **Done when:** `TestClock` tests cover send, skip, back-off and recap.

## S8 · Request access (runs alongside S3–S4)

- **Reuses:**
  - `Billing.hasAccess`, `AccessPending`.
  - `apps/web/src/components/auth/waitlist.tsx`.
  - The match-and-grant logic in `apps/server/scripts/grant-access.ts`.
- **New:**
  - Move the grant logic into an `AccessGrants` service, used by both the script and review.
  - An `access_requests` table: org, role, shared channels, "what slipped", referral code, status, reviewed_at.
  - `POST /v1/access/requests`.
  - The D0 form on the waitlist page.
  - A `--review` mode in the script.
  - A referral code read from shared-page and invite links.
- **Done when:** a request with a referral code is credited, and approving it grants access and the `assistant` feature.

## S9 · Shared pages and previews

- **Scope:** `docs/plans/shared-pages.md` phases P0–P2:
  - Slack sign-in.
  - Auto-join by Slack workspace.
  - `SharedFrame`.
  - Guests, which needs access steps A1–A5.
  - Link previews through `SlackSurfaces.unfurl`.
- **Last:** Work Objects, after the Marketplace submission.

## Order

D0 locally, in parallel with S1 → S2 → S3 → S4 (with S8 alongside) → S5 → S6 → S7 → S9.
