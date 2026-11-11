# Agent identities plan

Anyone in an org can give an agent its own name, avatar, persona and permissions. That agent can be a local Claude Code session, a Grok bot, or anything that speaks HTTP or MCP. It then reads and posts in any Slack channel its owner can reach. Messages go straight to Slack through the one Avazal app, so Slack and Avazal show the same thread. People prompt an agent from Slack or from Avazal by writing `@claude` or `@Avazal claude`, and the agent answers in that thread. The rule the program enforces is that an identity never reaches further than its owner. The PRs land in order as ID-1 to ID-6.

This plan builds on `docs/plans/agent-access.md` (PR #225), which owns API keys, the `Agent` principal, the MCP server and the CLI. Nothing here redefines them. This plan defines `AgentIdentityId` and the `AgentRefinement` layer that agent-access leaves open.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md`, because the PRs are sequenced and Charlie reviews before landing. No owner merges. Every PR stops at stack-ready, and Charlie lands the stack bottom-up.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

Services, schema, errors and the HTTP API follow the `effect`, `effect-composition` and `code-standards` skills. Web work follows `charlie`, `design-system` and `no-layout-shift`.

## Decisions

Charlie, 2026-11-11.

- Anyone can create an identity. It belongs to them, and it can never reach further than they can.
- Every identity has its own permissions, with the defaults below.
- Prompting an agent from Slack is part of this iteration. The reply lands in the same Slack thread, so the conversation stays inline.
- Keep it DRY. Use Better Auth where it fits, and Effect at the core.

Design choices this plan makes.

- **One Slack app, many personas.** Agents post with the Avazal bot token and set `username` and `icon_url` per message. Both manifests already grant `chat:write` and `chat:write.customize` to the bot (`infra/slack/manifest.prod.yml`). Slack shows the persona's name and avatar with an APP badge.
- **An identity is a row, and keys point at it.** `agent_identities` holds the persona. Keys are minted by `AgentCredentials.createKey` in `packages/auth/src/agents/agent-credentials.ts` with `identityId` in their metadata, and the resolved `Agent` principal carries `identityId?: AgentIdentityId`. One identity holds many keys, for example a laptop, CI and a Grok host. Revoking a key leaves the identity. Disabling the identity stops every key.
- **Permissions have one source.** An identity's `permissions` use the `AgentScopes` record shape from `agent-access.md`, built on the statements in `org-permissions.ts`, and can never hold an `UNDELEGABLE` statement. This plan's `AgentRefinement` layer intersects them into the `Agent` principal's `scopes`, and the one check stays `allows(principal, wanted)`, which is role intersected with scopes. Refinement can only narrow. This plan adds only the reach and audience settings.
- **No new messaging API.** An `Agent` principal with an identity calls the same `/v1/chat/*` endpoints and MCP tools as everyone else. `WriteContext` picks the bot session and the persona when the principal has an identity. Reads use the owner's viewer.
- **Persona rendering needs no new column.** `messageAuthor` in `packages/slack/src/mapping/messages/author.ts` already turns `username` and `icons` into an `App` author. The mirror shows the persona's name and avatar as soon as the message syncs.
- **The inbox stores pointers, not content.** An item names a message. Its content is read at delivery through the owner's access. Grants, membership changes and crypto-shredding all apply, and nothing is copied.
- **The inbox reuses the notices shape.** `ChatHints` `Changed` triggers it, as it triggers `Notices` in `packages/chat/src/services/notices.ts`. Its rules are pure and sit beside `notice-rules.ts`. Its cursor works like `notice-cursor.ts`.
- **Agents are woken by push where they can take it.** Live processes get an SSE stream. Hosted bots get a signed webhook. Claude Code gets a channel through `avazal mcp --channel` in `apps/cli`.

### Default permissions

Each row is a toggle on the identity and maps to an `AgentScopes` entry, for example `chat` with `read` and `write`, or `mail` with `read`, `draft` and `send`. The exact action names follow `org-permissions.ts`.

| Setting | Default | Other values |
|---|---|---|
| Read chat | On | Off |
| Post, reply, edit and delete its own messages | On | Off |
| React | On | Off |
| Show a working status | On | Off |
| Read mail | Off | On |
| Draft mail | Off | On |
| Send mail | Off | On |
| Reach | Every channel the owner is in | Only the listed channels |
| Who can prompt it | The owner | Anyone in the org |

## Architecture

```
Claude Code (CLI, MCP channel)   Grok bot (HTTP, webhook)   People in Slack or Avazal
          |  avz_ key with identityId    |                      |  "@claude ..." or "@Avazal claude ..."
          v                              v                      v
   Authentication -> AgentRefinement -> Agent { identityId, scopes } ChatIngest (user events, app_mention)
          |                                                     |
   /v1/chat/* (unchanged) -> WriteContext.asIdentity            v
          |   bot token, username, icon_url              ChatStore.apply -> ChatHints Changed
          v                                                     |
        Slack  ---- user events back into the mirror ---------->|
                                                                v
                                       AgentInbox (rules beside notice-rules.ts)
                                                                |
                        inbox next and ack, SSE, signed webhook, Claude Code channel
```

## Data

| Table | Columns |
|---|---|
| `agent_identities` | `id` (`agid_`), `organization_id`, `owner_user_id`, `name`, `handle` (lowercase, unique per org), `avatar_url`, `persona` (sealed, 2,000 characters at most), `permissions` jsonb, `reach` jsonb (`Owner`, or `Channels` with conversation ids), `audience` (`owner` or `org`), `webhook_url` nullable, `webhook_secret` sealed nullable, `enabled`, `created_at`, `updated_at` |
| `agent_threads` | `identity_id`, `conversation_id`, `root_message_id`, `delivered_message_id`, `source` (`posted`, `prompted`), `updated_at`. Primary key is (`identity_id`, `conversation_id`, `root_message_id`) |
| `agent_inbox` | `id`, `identity_id`, `conversation_id`, `root_message_id`, `message_id`, `kind` (`Prompt`, `Reply`), `created_at`, `leased_until` nullable, `acked_at` nullable. Unique on (`identity_id`, `message_id`) |

Tables use `sameTenant` foreign keys, like `chat_bot_grants`. Sealed columns use the org key scope. `MemberLifecycle` deletes a member's identities when they leave the org, and their keys go with them.

The schema lives in `packages/schema/src/agents/identity.ts`. It defines `AgentIdentityId`, `Handle`, `Persona`, `IdentityPermissions`, `Reach`, `Audience`, `InboxItem` and `InboxPacket`. Every type is derived with `typeof X.Type`.

```ts
export const InboxPacket = Schema.Struct({
  item: InboxItem,
  identity: Schema.Struct({ id: AgentIdentityId, name: Schema.String, persona: Persona }),
  conversation: Schema.Struct({ id: ConversationId, name: Schema.String, purpose: Schema.NullOr(Schema.String) }),
  root: ChatMessage,
  messages: Schema.Array(ChatMessage).pipe(Schema.maxItems(50)),
  more: Schema.Boolean,
});
```

## How agents manage context

- **The persona is the standing prompt.** The MCP server at `POST /mcp` returns it in the `initialize` result's `instructions`. `GET /v1/agents/me` returns it for HTTP agents. It is capped at 2,000 characters, so an agent can't grow it into a second memory.
- **A thread is one conversation.** Every packet carries the triggering message, the thread root and the replies since that identity's cursor on that thread. A packet holds 50 messages at most. When `more` is true, the agent reads the rest through the existing thread read.
- **Acking moves the cursor.** `agent_threads.delivered_message_id` advances on ack. The next packet for that thread starts after it, so an agent never sees the same message twice.
- **Agents pull everything else.** Channel history, search and mail stay behind the existing reads and MCP tools. Nothing is pushed into an agent unless someone prompted it or replied in its thread.
- **Session state stays with the agent.** Claude Code keeps its own session, and one session can serve many threads, because every packet names its thread and the reply tool targets that thread. A stateless bot like Grok answers from the packet alone.
- **Who can start a turn.** Only people in the identity's audience create `Prompt` and `Reply` items. Replies from anyone else still appear in the next packet as context, but they never wake the agent.
- **No loops.** Messages written by any persona never create items in v1, because their author is the Avazal app. Agent-to-agent hand-offs come later.

## Slack behaviour

- **Bot install.** The bot token comes from the existing Slack Connect install today, through `chat_bot_grants` and `CONNECT_BOT_SCOPES`. Those scopes only cover Slack Connect, so ID-1 widens them and turns the install into "Install the Avazal bot" in Settings. The provider and the grant row stay the same.
- **Public channels.** The bot joins through `conversations.join` before its first post.
- **Private and shared channels.** The bot has to be invited. A post there fails with `NeedsInvite`. The owner gets a notice with an "Add Avazal to #channel" action, which calls `conversations.invite` with their own user token.
- **Prompting.** One pure parser, `promptOf(text, handles)`, reads both forms. A plain `@claude` works the same in Slack and Avazal, because personas aren't Slack users, so the text stays as written. `@Avazal claude ...` arrives as an `app_mention` and works even when Slack autocompletes the plain form into someone else.
- **Denied or unknown handles.** The bot answers with `chat.postEphemeral`, naming the identities that person can prompt.
- **Replies.** Any reply in a thread with an `agent_threads` row creates a `Reply` item for that identity. No mention is needed.
- **Working status.** `status.set` calls `assistant.threads.setStatus` with the bot token and publishes the existing `AgentStatus` realtime signal, so Avazal shows the same "is working" line as Slack. Posting a reply clears it.
- **Out of v1.** DMs from a persona to a person, Slack streaming replies, and the Slack agent split view.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to Charlie, then stop. Start execution only on his explicit go.
- [ ] On Charlie's go, arm a `/goal` with this exact text. "Run docs/plans/agent-identities.md under autopilot-stack. Build ID-1, ID-2, ID-3, ID-4, ID-5 and ID-6 in that order as one linear stack on feat/agent-identities. Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. No owner merges. Charlie reviews and lands the stack bottom-up. Done when every box in the plan is checked with its evidence and Charlie can prompt a Claude Code identity and a Grok identity from Slack and see their replies inline in Slack and Avazal."
- [ ] Read these from trunk at program start. Re-read them at every tick.
  - [ ] `cat ~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md`
  - [ ] `cat ~/.agents/skills/swarm/SKILL.md`
  - [ ] `git show origin/main:.agents/skills/cloud-e2e/SKILL.md`
  - [ ] `cat ~/.agents/skills/poteto-mode/playbooks/opening-a-pr.md`
  - [ ] `git show origin/main:.agents/skills/effect/SKILL.md`, `git show origin/main:.agents/skills/effect-composition/SKILL.md` and `git show origin/main:.agents/skills/code-standards/SKILL.md`
  - [ ] `git show origin/main:.agents/skills/charlie/SKILL.md` and `git show origin/main:.agents/skills/design-system/SKILL.md` for ID-2 and ID-5
  - [ ] `git show origin/main:docs/plans/agent-access.md` for the key, principal, MCP and CLI names
- [ ] Arm the 30-minute audit tick. In a local session, a real terminal `/loop`. In a cloud root, a cloud-sleeper wake chain. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from trunk and the armed /goal. Audit the operation against both and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On Charlie's hold or stand-down, send every owner a zero-writes order at once.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle that `autopilot-stack.md` names.
- [ ] Follow this dependency graph. Each child branches from its parent's branch, and the root appends it to the stack.
  - [ ] ID-1 is first. It branches from `main` once the `Agent` principal from `agent-access.md` (PR #225) has merged.
  - [ ] ID-2 after ID-1, and after `AgentCredentials` and `AgentRefinement` from `agent-access.md` have merged.
  - [ ] ID-3 after ID-2.
  - [ ] ID-4 after ID-3.
  - [ ] ID-5 after ID-4.
  - [ ] ID-6 after ID-5, and after `apps/cli` from `agent-access.md` has merged.
- [ ] Hold the file boundaries. ID-1 touches only `packages/slack/**`, `packages/chat/**`, `packages/chat-sync/**`, `packages/fakes/**`, `infra/slack/**` and `apps/web/src/components/settings/**`. ID-2 adds `packages/schema/src/agents/**`, `packages/agents/**`, `packages/db/**`, `apps/server/src/routes/agents/**` and the layer wiring in `apps/server`. ID-6 touches only `apps/cli/**` and `.agents/skills/avazal-agent/**`.
- [ ] Hold the review gate. ID-1, ID-2, ID-3, ID-4, ID-5 and ID-6 all change an interaction. Each waits for Charlie's review in chat with screenshots and a video before it lands.

### PR mechanics, for every PR

- [ ] Resolve the forge once. Default to `gh`; if `command -v origin` succeeds and Origin can resolve the repository, use `origin pr` for every PR operation. Record any fallback to `gh`. Never require `gt`.
- [ ] Open the PR ready, never draft, with `origin pr create --status open --base <parent-branch>` or `gh pr create --base <parent-branch>` according to the resolved forge. ID-1 targets `main`. Every other PR targets its parent's branch.
- [ ] Run `bun run fix`, `bun run check`, `bun run typecheck`, `bun run knip` and `bun run test` before the PR-facing push. Run `bun run test:integration` when a table or service changes. Push with hooks on.
- [ ] Run `/deslop` before each commit and `/no-comments` before review. The repo bans `//` comments and AI attribution.
- [ ] Triage every Bugbot and security-reviewer comment per `../references/bugbot-triage.md`.
- [ ] Rebase onto current trunk before the code-ready report and babysit. Keep that merge base in fix rounds. Rebase again only at merge prep, on a `git merge-tree` conflict with trunk, or on a CI failure that comes from a change on trunk.

### Verdict and merge, for every PR

- [ ] At the code-ready head SHA and at each later push that changes the patch, run the swarm per `~/.agents/skills/swarm/SKILL.md`. One gates lane. The ten live lanes from the PR's **Verify, live** block. The perf lane from its **Verify, perf** block. Two or more audit lanes, each with its own focus, that read the diff and the receipts and distrust the PR body. One audit lane always checks that no identity reaches further than its owner. The root audits the receipts in the stack-ready report before the verdict.
- [ ] Clean only when every lane is `PASS`. Findings go back to the owner, including a defect that a lane filed as a note. A new head gets a fresh swarm and a fresh verdict, except for results that stay valid under the patch-id rule in `playbooks/shipping.md`.
- [ ] A clean verdict appends the PR to the one linear stack. No owner merges or arms auto-merge. Charlie lands the stack bottom-up. A rebase that changes a patch-id voids that PR's verdict and sends it back through the swarm.

### Boot recipe, for every live lane

Each live lane runs on its own cloud VM at the PR head. Drive the web app and Slack through `control-ui` from `cursor-team-kit`, and the CLI through `control-cli`.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>`.
- [ ] Run `bash scripts/cloud/setup.sh && bash scripts/cloud/session.sh` per `.agents/skills/cloud-e2e/SKILL.md`. Wait until the web app answers on its dev URL and the server answers `GET /health`. Lanes that need real Slack use the test workspace and the users Charlie and Jim Bob from that skill.
- [ ] Deliver input only through the control skill's commands, or through `curl` against the API with a minted `avz_` key. Read-only diagnostics are the server log, `psql` selects on the new tables, and the Slack web client.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.

## Post as a persona with the bot token (ID-1)

**Depends on.** The `Agent` principal from `agent-access.md`.

**Files.**

- [ ] Edit `packages/slack/src/auth/scopes.ts`, `packages/slack/src/auth/oauth-bot.ts` and `packages/slack/src/provider/writes/slack-writes.ts`.
- [ ] Edit `infra/slack/manifest.prod.yml`, the dev manifest beside it, and `packages/slack/tests/manifest.test.ts`.
- [ ] Edit `packages/chat/src/ports/chat-provider-types.ts`, the sandbox provider and the Slack fake in `packages/fakes`.
- [ ] Edit `packages/chat-sync/src/services/writes/write-context.ts`, `packages/chat-sync/src/services/writes/chat-writes.ts` and the `ChatTokens` service.
- [ ] Edit the Slack row in `apps/web/src/components/settings/`.

**Build.**

- [ ] Rename `CONNECT_BOT_SCOPES` to `BOT_SCOPES` and add `chat:write`, `chat:write.customize`, `channels:join` and `app_mentions:read`. Add `app_mention` to `bot_events` in both manifests.
- [ ] Settings shows "Install the Avazal bot" for a workspace with no `chat_bot_grants` row, and "Reinstall" for a grant that lacks the new scopes.
- [ ] `SendRequest` gains `persona?: { name, iconUrl }`. Slack's `send` maps it to `username` and `icon_url`. The sandbox provider and the Slack fake honour it, and the fake rejects it for a token without `chat:write.customize`.
- [ ] `ChatTokens` gains `botToken(workspaceId)` from `ChatBotGrants`. `WriteContext` gains `asBot(viewer, persona)`, which returns a `ConversationWriter` whose session posts with the bot token and joins a public channel through `conversations.join` first.
- [ ] `sentBy` in `chat-writes.ts` accepts an `App` author whose `appId` is the Avazal app's id, as well as the viewer's own `Member` author.

**You see.**

- [ ] In the Slack test workspace, a contract post shows "Claude (Charlie)" with its icon and the APP badge, and Avazal's mirror shows the same name and avatar once.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/slack/tests/manifest.test.ts` gains a bot scope assertion. Run `bun test packages/slack`.
- [ ] A table test for persona `messageParams`, and a fake test that a token without `chat:write.customize` is rejected. Run `bun test packages/slack packages/fakes`.
- [ ] A `sentBy` test where the Avazal `App` author matches and another app's author does not. Run `bun test packages/chat-sync`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Charlie sends a message to `#avazal-test` from Avazal at trunk and at head. Trunk lacks persona posting, so record that and gate the person's send plus a persona post at head. Save `id1-regression.png`. Pass when the person's message looks the same on both sides and head also shows the persona message in Slack and Avazal.
- [ ] Lane 2. Open Settings for a workspace with no bot grant. Save `id1-install.png`. Pass when "Install the Avazal bot" shows and its Slack authorize URL lists every scope in `BOT_SCOPES`.
- [ ] Lane 3. Open Settings for a grant that lacks `chat:write.customize`. Save `id1-reinstall.png`. Pass when "Reinstall" shows and "Install the Avazal bot" does not.
- [ ] Lane 4. Install the bot as a non-admin member of the test workspace. Save `id1-nonadmin.png`. Pass when the grant row exists, or the error copy names the admin requirement and Appendix A question 4 records the result.
- [ ] Lane 5. Run `bun run test:contract persona` and open the channel in Slack. Save `id1-slack-persona.png`. Pass when Slack shows "Claude (Charlie)", the icon and the APP badge.
- [ ] Lane 6. Open the same channel in Avazal. Save `id1-mirror-persona.png`. Pass when the message shows once, with the persona's name and avatar.
- [ ] Lane 7. Post a persona reply into an existing thread. Save `id1-thread.png`. Pass when the reply sits inside the thread in both Slack and Avazal.
- [ ] Lane 8. Edit the persona message through `ChatWrites.edit`. Save `id1-edit.png`. Pass when the edit shows and the name and icon stay, and Appendix A question 2 records the result.
- [ ] Lane 9. Post as a persona into a public channel the bot has not joined. Save `id1-join.png`. Pass when the bot joins and the message lands.
- [ ] Lane 10. Open the Settings Slack row in dark mode. Save `id1-settings-dark.png`. Pass when the row uses design tokens only and matches the light layout with no shift.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median `ChatWrites.send` span time for a person's send at trunk and at head, plus the median for a persona send at head.
- [ ] Probe. On the hermetic stack with the Slack fake, send 20 person messages at trunk and at head, interleaved, then 20 persona messages at head. Read the spans from the server's trace output.
- [ ] Baseline. Record the trunk person-send median first.
- [ ] Rule. Fail if the head person-send median is more than 10 percent above trunk, or if the persona-send median is above 300 milliseconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 5 and 6 screenshots into `docs/plans/media/agent-identities/id1-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of the bot install and a persona post on a lane VM. Save it as `docs/plans/media/agent-identities/id1-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-1 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Create identities and their permissions (ID-2)

**Depends on.** ID-1, plus `AgentCredentials` and `AgentRefinement` from `agent-access.md`.

**Files.**

- [ ] Create `packages/schema/src/agents/identity.ts` and `packages/schema/src/agents/identities-api.ts`.
- [ ] Edit `packages/schema/src/ids/prefixes.ts` and `packages/schema/src/api/avazal-api.ts`.
- [ ] Create `packages/db/src/schema/agents/identities.ts` and one migration.
- [ ] Create `packages/agents/src/identities/identities.ts`, `identities-live.ts` and `narrow-scopes.ts`.
- [ ] Create `apps/server/src/routes/agents/identities.ts` and `packages/agents/src/identities/identity-refinement.ts`. Edit the server's layer wiring and `MemberLifecycle`.
- [ ] Create `apps/web/src/components/settings/agents/` with the list, the dialog and the key reveal, and `apps/web/src/agents/identities-api.ts`.

**Build.**

- [ ] The schema and the `agid` prefix. Every type is derived with `typeof X.Type`.
- [ ] `AgentIdentities`, a `Context.Tag` with a `Live` layer, offers `create`, `update`, `list`, `get`, `disable` and `mintKey`. `mintKey` calls `AgentCredentials.createKey` with `identityId` in the metadata and never touches the Better Auth tables directly.
- [ ] Pure `narrowScopes(scopes, identity.permissions)` intersects two `AgentScopes` records.
- [ ] `IdentityRefinementLive` provides `AgentRefinement`. Its `refine(agent)` returns `Option.some(agent)` with no `identityId`, loads the identity otherwise, returns `Option.none()` for a missing, disabled or other-member identity so the request gets 401, and returns `Option.some` with `scopes` narrowed by `narrowScopes`.
- [ ] `MemberLifecycle` deletes a leaving member's identities and their keys.
- [ ] `AgentIdentitiesApi` at `/v1/agents/identities` (list, create, update, disable, and `POST /:id/keys`) plus `GET /v1/agents/me`, wired in the four usual places with `.middleware(Authentication)`.
- [ ] Settings, Agents, Identities. A list, a create and edit dialog (name, handle, avatar from presets or an https URL, persona, permissions with the defaults above, reach and audience), and a key shown once. It reuses the settings row, dialog and dropdown components.

**You see.**

- [ ] A new identity appears in Settings with the default permissions, and `GET /v1/agents/me` with its key returns its id, persona and effective scopes.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `narrowScopes` and handle validation, and a property test that `refine` never widens `scopes`, in `packages/agents/tests/`. Run `bun test packages/agents`.
- [ ] An integration test that a leaving member's identities and keys are deleted. Run `bun run test:integration`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open every Settings page at trunk and at head. Trunk lacks identities, so record that and gate the existing pages plus creating an identity at head. Save `id2-regression.png`. Pass when the existing pages match and head lists the new identity.
- [ ] Lane 2. Create an identity named Claude with the defaults. Save `id2-create.png`. Pass when the row shows the name, handle, avatar and the permissions from the defaults table.
- [ ] Lane 3. Create a second identity with the same handle. Save `id2-dup-handle.png`. Pass when the dialog shows an inline error and no row is added.
- [ ] Lane 4. Paste a persona longer than 2,000 characters. Save `id2-persona-cap.png`. Pass when the counter shows the overrun and Save is disabled.
- [ ] Lane 5. Mint a key and reload the page. Save `id2-key-once.png`. Pass when the key showed once and only its hint remains after reload.
- [ ] Lane 6. Call `GET /v1/agents/me` with the key. Save `id2-me.png`. Pass when it returns 200 with the identity id and the default effective scopes.
- [ ] Lane 7. As a member whose role cannot send mail, turn on Send mail and call `/v1/agents/me`. Save `id2-capped.png`. Pass when the effective scopes omit sending mail.
- [ ] Lane 8. Disable the identity and call `/v1/agents/me` again. Save `id2-disabled.png`. Pass when it returns 401.
- [ ] Lane 9. Sign in as Jim Bob and open Identities. Save `id2-other-member.png`. Pass when Charlie's identity is absent and `GET /v1/agents/identities/<id>` returns 404.
- [ ] Lane 10. Open the dialog in dark mode. Save `id2-dialog-dark.png`. Pass when it uses design tokens and the shared dropdown, has no native select, and opens with no layout shift.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median `Authentication` span time for a cookie session at trunk and at head, plus the median for a key with an identity at head.
- [ ] Probe. Send 200 `GET /v1/chat/conversations` requests with a cookie at trunk and at head, interleaved, then 200 with an `avz_` key at head.
- [ ] Baseline. Record the trunk cookie median first.
- [ ] Rule. Fail if the head cookie median is more than 5 percent above trunk, or if the key and identity median is above 15 milliseconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 5 and 10 screenshots into `docs/plans/media/agent-identities/id2-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of creating an identity and minting a key on a lane VM. Save it as `docs/plans/media/agent-identities/id2-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-2 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Let agents read and post through the existing chat API (ID-3)

**Depends on.** ID-2.

**Files.**

- [ ] Edit `packages/chat-sync/src/services/writes/write-context.ts` and `packages/chat-sync/src/services/writes/chat-writes.ts`.
- [ ] Create `packages/agents/src/identities/reach.ts` and `packages/db/src/schema/agents/threads.ts` with one migration.
- [ ] Edit `packages/chat/src/errors/chat-errors.ts` and the notices rules for the invite notice.

**Build.**

- [ ] `WriteContext.asIdentity(agent, conversationId)` resolves the owner's `ConversationViewer`, checks `canReach(identity, conversation)`, and returns `asBot(viewer, identity.persona)`. `ChatWrites.send`, `edit`, `react` and `delete` call it when the principal is an `Agent` with an identity. Nothing else in `ChatWrites` changes.
- [ ] Pure `canReach` covers owner reach, channel lists, archived channels and channels the owner has left.
- [ ] A private channel without the bot fails with `NeedsInvite`, which maps to a 409 with copy. The owner gets a notice whose "Add Avazal to #channel" action calls `conversations.invite` with their own user token.
- [ ] A post creates or updates the `agent_threads` row for its thread root.

**You see.**

- [ ] `curl` with an `avz_` key posts to `#avazal-test`, and both Slack and Avazal show "Claude (Charlie)" with its avatar.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `canReach`. Run `bun test packages/agents`.
- [ ] Fake tests for the `asIdentity` path, the join, `NeedsInvite`, and the `agent_threads` upsert. Run `bun test packages/chat-sync`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Charlie sends from Avazal at trunk and at head. Trunk lacks agent posting, so record that and gate the person's send plus an agent post at head. Save `id3-regression.png`. Pass when the person's send looks the same on both sides and the agent post shows the persona in Slack and Avazal.
- [ ] Lane 2. Post with the key to a channel Charlie is in. Save `id3-post.png`. Pass when Slack and Avazal both show the persona message once.
- [ ] Lane 3. Reply with the key inside an existing thread. Save `id3-reply.png`. Pass when the reply is inline in the thread in both places and an `agent_threads` row exists.
- [ ] Lane 4. React with the key. Save `id3-react.png`. Pass when the reaction shows in Slack and Avazal.
- [ ] Lane 5. Edit and delete the agent's own message, then try to edit Charlie's. Save `id3-edit-delete.png`. Pass when the first two apply and the third returns 403.
- [ ] Lane 6. Post to a channel Charlie is not in. Save `id3-unreachable.png`. Pass when it returns 403 and nothing is posted.
- [ ] Lane 7. Set reach to a channel list that excludes `#avazal-test`, then post there. Save `id3-reach-list.png`. Pass when it returns 403.
- [ ] Lane 8. Post to a private channel without the bot, then use the invite action. Save `id3-needs-invite.png`. Pass when the first post returns 409, the notice appears, and the retry after the invite lands.
- [ ] Lane 9. Post with a key minted without chat write permission. Save `id3-no-scope.png`. Pass when it returns 403.
- [ ] Lane 10. Read a thread with the key. Save `id3-read.png`. Pass when the response matches what Charlie sees in Avazal for that thread.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median time from the send request to `ChatHints` `Changed` for a person's send at trunk and at head, plus the median for an agent send at head.
- [ ] Probe. On the hermetic stack, send 20 person messages at trunk and at head, interleaved, then 20 agent messages at head, and log both timestamps.
- [ ] Baseline. Record the trunk person-send median first.
- [ ] Rule. Fail if the head person-send median is more than 10 percent above trunk, or if the agent-send median is above 500 milliseconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 3 and 8 screenshots into `docs/plans/media/agent-identities/id3-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of an agent posting and replying in a thread on a lane VM. Save it as `docs/plans/media/agent-identities/id3-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-3 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Prompt agents from Slack through an inbox (ID-4)

**Depends on.** ID-3.

**Files.**

- [ ] Create `packages/db/src/schema/agents/inbox.ts` and one migration.
- [ ] Create `packages/chat/src/domain/agents/inbox-rules.ts` and `prompt.ts` beside `notice-rules.ts`.
- [ ] Create `packages/agents/src/inbox/inbox.ts`, `inbox-live.ts` and `packet.ts`.
- [ ] Edit `packages/chat-sync/src/services/ingest/ingest.ts` and `apps/server/src/routes/webhooks/slack.ts` for `app_mention`.
- [ ] Create `packages/schema/src/agents/inbox-api.ts` and `apps/server/src/routes/agents/inbox.ts`.

**Build.**

- [ ] Pure `promptOf(text, handles)` reads `@claude ...` and `@Avazal claude ...`.
- [ ] Pure `inboxItems(changes, identities, threads)` returns `Reply` items for thread rows and `Prompt` items from `promptOf`. It ignores App authors and senders outside the audience.
- [ ] `AgentInbox` subscribes to `ChatHints` `Changed` the way `Notices` does, and inserts items idempotently on (`identity_id`, `message_id`).
- [ ] `app_mention` events go through the existing `ChatIngest.receive` and the same rules. Denied or unknown handles get a `chat.postEphemeral` reply naming the identities that person can prompt.
- [ ] `AgentInboxApi`. `GET /v1/agents/inbox/next` long-polls up to 30 seconds and leases an item for 5 minutes. `POST /v1/agents/inbox/:id/ack` acks it and moves the thread cursor. `GET /v1/agents/inbox/stream` is SSE and reuses the existing realtime stream helper.
- [ ] The packet builder reads through the existing thread read with the owner's viewer and caps at 50 messages with `more`.

**You see.**

- [ ] Jim Bob writes `@claude hi` in `#avazal-test`, and one `Prompt` packet arrives on the stream for an identity whose audience is the org.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Rule tables for own messages, persona messages, duplicate events, audience denial, both prompt forms and unknown handles. Run `bun test packages/chat`.
- [ ] Lease and ack tests with `TestClock`. Run `bun test packages/agents`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Jim Bob writes a plain message and a mention of Charlie at trunk and at head. Trunk lacks the inbox, so record that and gate notices plus a `Prompt` item for `@claude hi` at head. Save `id4-regression.png`. Pass when the notices match on both sides and head delivers the item.
- [ ] Lane 2. Charlie writes `@claude hi`. Save `id4-plain-prompt.png`. Pass when exactly one `Prompt` item arrives on the stream.
- [ ] Lane 3. Charlie writes `@Avazal claude hi`. Save `id4-app-mention.png`. Pass when exactly one item arrives, not one per event.
- [ ] Lane 4. The agent replies with its key and acks, then Charlie replies in the thread without a mention. Save `id4-reply-item.png`. Pass when a `Reply` item arrives whose packet starts after the acked message.
- [ ] Lane 5. With the audience set to the owner, Jim Bob writes `@claude hi`. Save `id4-audience-denied.png`. Pass when no item arrives and Jim sees an ephemeral reply.
- [ ] Lane 6. Set the audience to the org, and Jim Bob prompts again. Save `id4-audience-org.png`. Pass when one item arrives.
- [ ] Lane 7. Charlie writes `@Avazal nobody hi`. Save `id4-unknown.png`. Pass when an ephemeral reply lists his identities and no item is created.
- [ ] Lane 8. A second persona posts in the agent's thread. Save `id4-no-loop.png`. Pass when no item is created.
- [ ] Lane 9. With the lease set to 30 seconds by config, call `next` without acking and wait. Save `id4-lease.png`. Pass when the item is delivered again once, then gone after ack.
- [ ] Lane 10. Charlie writes `@claude hi` from the Avazal composer. Save `id4-avazal-prompt.png`. Pass when one item arrives and the agent's reply shows in the same thread in Slack and Avazal.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 `ChatIngest.receive` time per Slack event at trunk and at head, plus p95 from event receipt to the item on the SSE stream at head.
- [ ] Probe. Replay 500 recorded Slack events through the fake at trunk and at head, interleaved, with 50 of them prompts.
- [ ] Baseline. Record the trunk ingest p95 first.
- [ ] Rule. Fail if the head ingest p95 is more than 10 percent above trunk, or if the event-to-stream p95 is above 2 seconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 4 and 5 screenshots into `docs/plans/media/agent-identities/id4-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of prompting from Slack and the reply landing inline on a lane VM. Save it as `docs/plans/media/agent-identities/id4-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-4 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Wake hosted bots and show working status (ID-5)

**Depends on.** ID-4.

**Files.**

- [ ] Create `packages/agents/src/inbox/webhook-delivery.ts` and its job in `packages/jobs`.
- [ ] Create `apps/server/src/routes/agents/status.ts` and edit `packages/schema/src/agents/inbox-api.ts`.
- [ ] Edit the identity dialog in `apps/web/src/components/settings/agents/` for the webhook URL and secret.

**Build.**

- [ ] The delivery job posts each packet to `webhook_url`. It signs a timestamp and the body with HMAC SHA-256 in `x-avazal-signature`, the same scheme as `packages/slack/src/auth/signature.ts`. It retries with backoff, and after repeated failures it pauses the webhook and notifies the owner.
- [ ] `POST /v1/agents/status` calls `assistant.threads.setStatus` with the bot token and publishes `AgentStatus`. A persona post clears it.
- [ ] The dialog sets the webhook URL and shows the secret once.

**You see.**

- [ ] A local echo server receives a signed packet for a Slack prompt, sets a status, and replies. The Slack thread shows the status and then the reply.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] A signature round trip and a stale timestamp rejection. Run `bun test packages/agents`.
- [ ] The retry and pause schedule with `TestClock`. Run `bun test packages/agents`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the existing agent status flow from `agent-thinking-status.md` at trunk and at head. Trunk lacks webhooks, so record that and gate the status flow plus a webhook delivery at head. Save `id5-regression.png`. Pass when the status renders the same on both sides and head delivers the packet.
- [ ] Lane 2. Point the webhook at the echo server and prompt from Slack. Save `id5-webhook.png`. Pass when the echo log shows a verified signature and the packet.
- [ ] Lane 3. The echo server replies with its key. Save `id5-reply.png`. Pass when the reply is inline in the Slack thread and in Avazal.
- [ ] Lane 4. The echo server sets a status. Save `id5-status-slack.png`. Pass when Slack shows the status, and Appendix A question 1 records whether it names the persona or Avazal.
- [ ] Lane 5. Watch the same thread in Avazal. Save `id5-status-avazal.png`. Pass when the "is working" line shows.
- [ ] Lane 6. The reply lands. Save `id5-status-cleared.png`. Pass when the status clears in both places.
- [ ] Lane 7. Replay a delivery with a stale timestamp at the sample verifier. Save `id5-stale.png`. Pass when the verifier rejects it.
- [ ] Lane 8. Make the echo server return 500 for every delivery. Save `id5-paused.png`. Pass when the webhook pauses and Charlie gets a notice.
- [ ] Lane 9. Save a webhook in the dialog and reload. Save `id5-secret.png`. Pass when the secret showed once and only its hint remains.
- [ ] Lane 10. Set a status with a key that lacks the status permission. Save `id5-status-denied.png`. Pass when it returns 403 and nothing shows.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 `ChatIngest.receive` time per Slack event at trunk and at head, plus p95 from a prompt to the webhook request at head.
- [ ] Probe. Replay the ID-4 event set at trunk and at head, interleaved, with a webhook identity configured at head.
- [ ] Baseline. Record the trunk ingest p95 first.
- [ ] Rule. Fail if the head ingest p95 is more than 5 percent above trunk, or if the prompt-to-webhook p95 is above 3 seconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 3, 4 and 5 screenshots into `docs/plans/media/agent-identities/id5-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of a hosted bot waking, showing status and replying on a lane VM. Save it as `docs/plans/media/agent-identities/id5-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-5 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Connect Claude Code through the CLI and a channel (ID-6)

**Depends on.** ID-5, plus the CLI from `agent-access.md`.

**Files.**

- [ ] Edit `apps/cli` (`@avazal/cli`) with `identity create`, `identity key`, `listen` and `mcp --channel`, built on `@effect/cli` and `HttpApiClient.make(AvazalApi)`.
- [ ] Create `.agents/skills/avazal-agent/SKILL.md`.

**Build.**

- [ ] `avazal identity create`, `avazal identity key`, and `avazal listen`, which prints packets as JSON lines.
- [ ] `avazal mcp --channel` declares the `claude/channel` capability, emits `notifications/claude/channel` for each packet, and exposes a `reply` tool that posts to the packet's thread and acks it. The persona goes in `instructions`.
- [ ] The skill explains how to set up an identity for Claude Code, with `avazal listen` as the fallback when channels are off.

**You see.**

- [ ] Claude Code, run with `--dangerously-load-development-channels`, receives a Slack prompt and its reply lands in the same thread.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] The channel notification shape against the MCP SDK types, and the `reply` tool's ack. Run `bun test apps/cli`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the CLI's sign-in and a chat read at trunk and at head. Trunk lacks the identity commands, so record that and gate the existing commands plus `avazal listen` at head. Save `id6-regression.png`. Pass when the existing commands print the same output and head prints a packet.
- [ ] Lane 2. Run `avazal identity create --name Claude`. Save `id6-create.png`. Pass when the identity appears in Settings.
- [ ] Lane 3. Run `avazal identity key`. Save `id6-key.png`. Pass when the key prints once and `GET /v1/agents/me` accepts it.
- [ ] Lane 4. Run `avazal listen` and prompt from Slack. Save `id6-listen.png`. Pass when one JSON line with the packet prints.
- [ ] Lane 5. Start Claude Code with the channel and prompt from Slack. Save `id6-claude-channel.png`. Pass when the session shows the channel event with the thread.
- [ ] Lane 6. Claude Code answers through the `reply` tool. Save `id6-claude-reply.png`. Pass when the reply is inline in the Slack thread and the item is acked.
- [ ] Lane 7. Prompt from two threads into one Claude Code session. Save `id6-two-threads.png`. Pass when each reply lands in its own thread.
- [ ] Lane 8. Start Claude Code without the development flag. Save `id6-no-flag.png`. Pass when the CLI prints the `avazal listen` fallback and does not crash.
- [ ] Lane 9. Disable the identity while `avazal listen` runs. Save `id6-disabled.png`. Pass when listen exits with a clear auth message.
- [ ] Lane 10. A fresh Claude Code follows `.agents/skills/avazal-agent/SKILL.md` from scratch. Save `id6-skill.png`. Pass when it creates its identity and answers a Slack prompt in the thread.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median CLI start time for `avazal --help` at trunk and at head, plus p95 from an SSE packet to the channel notification at head.
- [ ] Probe. Run `avazal --help` 20 times at trunk and at head, interleaved, then send 50 prompts to a channel session at head.
- [ ] Baseline. Record the trunk start median first.
- [ ] Rule. Fail if the head start median is more than 10 percent above trunk, or if the packet-to-notification p95 is above 200 milliseconds.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 5, 6 and 7 screenshots into `docs/plans/media/agent-identities/id6-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of Claude Code answering a Slack prompt inline on a lane VM. Save it as `docs/plans/media/agent-identities/id6-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-6 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Charlie can create an identity for Claude Code and one for his Grok bot, prompt both from Slack, and see their replies inline in both Slack and Avazal.
- [ ] Reply to Charlie with the report `autopilot-stack.md` names, the stack root and tip, and a verdict line per PR.

## Appendix A. Prototype evidence

No prototype has run yet. Each question below stays unproven, and the live lane named after it records the answer with its screenshot and SHA before that PR is stack-ready.

1. Does `assistant.threads.setStatus` from the bot show the persona's name, or "Avazal"? `agent-thinking-status.md` measured that `username` and `icon_emoji` overrides reach the status frame, but it didn't check how Slack draws them. ID-5.
2. Does `chat.update` on a persona message keep its `username` and icon? ID-3.
3. Does Slack's composer leave a plain `@claude` alone when no member has that name? ID-4.
4. Can a non-admin install the bot? Our `identifyBot` requires an admin or owner because Slack Connect needs one. A bot-only install may not. ID-1.
5. Do Slack's streaming methods (`chat.startStream`) accept persona overrides? This is for a later streaming reply, not v1.

## Appendix B. Alternatives rejected

- **Posting as the owner with their user token.** It would look like Charlie wrote it.
- **One Slack app per persona through `apps.manifest.create`.** That would give real @-mentions, DMs and presence. The cost is an admin approval, a token and a Marketplace review for every persona. It could come later if mentions matter more than setup.
- **New messaging endpoints for agents.** They would duplicate `ChatWriteApi` and drift from it.
- **Copying message content into the inbox.** That would duplicate sealed content and break crypto-shredding.
- **The Slack agent split view (`assistant:write`).** It allows one agent per app, so personas can't each have one. Later, the Avazal app itself could be the entry point and route to personas.
- **Native Avazal channels.** None exist. `ChatProviderId` is `slack`, `teams` or `sandbox`, and Slack stays the source of truth.

## Appendix C. Risks

- **Slack policy.** Slack asks that `chat:write.customize` be used only in response to a user's action and be clearly signposted. The owner creates every identity, the APP badge always shows, and the default display name includes the owner, for example "Claude (Charlie)". ID-1.
- **Prompt injection.** Anyone in a channel can write to an agent's thread. Only the audience wakes it, and packets mark each message's author. ID-4.
- **Rate limits.** `chat.postMessage` allows about one message per second per channel. The existing transport tiers handle it, and Better Auth's key rate limit caps each key. ID-3.
- **Avatars must be public URLs.** v1 offers presets served from `apps/web/public` plus any https URL. Uploads come later. ID-2.
- **Claude Code channels are a research preview.** Custom channels need a development flag, and Team and Enterprise orgs must enable them. `avazal listen` and inbox polling work without them. ID-6.

## Appendix D. Links and reading list

- `docs/plans/agent-access.md`, https://github.com/charlietlamb/avazal/pull/225, for `Agent`, `AgentScopes`, `allows`, `AgentCredentials`, `AgentRefinement`, `/mcp` and `apps/cli`.
- `docs/plans/access.md`, the Agents section, for capping an agent at its member.
- `docs/plans/agent-thinking-status.md` for how agent status reaches Avazal.
- `docs/plans/company-brain.md` for the agent inbox and the pull-not-push context model.
- Slack `chat.postMessage` and `chat:write.customize`, https://docs.slack.dev/reference/methods/chat.postMessage
- Slack `app_mention`, https://docs.slack.dev/reference/events/app_mention
- Better Auth API key plugin, https://www.better-auth.com/docs/plugins/api-key
- Claude Code channels, https://code.claude.com/docs/en/channels and https://code.claude.com/docs/en/channels-reference
