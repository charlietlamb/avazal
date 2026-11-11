# Agent identities plan

Anyone in an org can give an agent its own name, avatar, persona and permissions. The agent can be a local Claude Code session, a Grok bot, or anything that speaks HTTP or MCP. It reads and posts in any Slack channel its owner can reach. Its messages go straight to Slack through the one Avazal app, so Slack and Avazal show the same thread. People prompt an agent by writing `@claude` or `@Avazal claude` in Slack or Avazal, and the agent answers in that thread. The rule the program enforces is that an identity never reaches further than the key it uses or the member who owns it. The PRs land in order as ID-1 to ID-6.

This plan builds on agent access. The plan is `docs/plans/agent-access.md` (PR #225) and the first slice is PR #229. They own API keys, `AgentAuthentication`, the RPC `PublicApi`, `/mcp` and `apps/cli`. Nothing here redefines them. This plan defines `AgentIdentityId` and provides the `AgentRefinement` layer that agent access leaves open.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md`, because the PRs are sequenced and Charlie reviews before landing. No owner merges. Every PR stops at stack-ready, and Charlie lands the stack bottom-up.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

Services, schema, errors and the HTTP API follow the `effect`, `effect-composition` and `code-standards` skills. Web work follows `charlie`, `design-system` and `no-layout-shift`.

## What agent access already gives us

Read from the head of PR #229, commit `9a86b82d`.

- **Principal.** `Member` in `packages/schema/src/principal.ts` carries an optional `agent: Agent`. `Agent` has `agentId`, `credential` (`api_key` or `oauth`), `name`, `scopes: AgentScopes` and an optional `identityId`.
- **Scopes.** `AgentScopes` in `packages/schema/src/agents/agent-scopes.ts` is a list of strings such as `chat:read`, `chat:write`, `mail:send` and `search:read`. `grants(scopes, wanted)` is the one check.
- **Keys.** `AgentCredentials.create(member, input, { identityId })` in `packages/auth/src/agents/agent-credentials.ts` stores `identityId` in Better Auth key metadata, and `verify` returns it on `Agent.identityId`. Settings, API keys lists, creates and revokes keys, with the per-area picker in `apps/web/src/components/settings/api-keys/scope-picker.tsx` and the levels in `apps/web/src/settings/api-keys/agent-scope-options.ts`.
- **Refinement seam.** `AgentRefinement.refine(member, agent)` in `packages/auth/src/agents/agent-refinement.ts` returns `Option<Agent>`. `AgentAuthenticationLive` reads it with `Effect.serviceOption`, so it is absent until this plan provides it. `None` becomes a 401.
- **RPC API.** Each public operation is `POST /v1/<resource>.<action>`, declared once in `packages/schema/src/public/*` with `rpc` or `rpcFrom` and a `RequiredScope`. `catalog.ts` reflects them into `REQUIRED_SCOPES` and `PUBLIC_OPERATIONS`.
- **One implementation per action.** Public handlers call the dashboard handlers in-process through `delegate`, with `DelegatedMember` set to the key's member. `messages.send`, `messages.edit`, `messages.react`, `messages.list` and `messages.replies` already exist and reach `ChatWrites` and the chat reads with `CurrentMember.agent` set.
- **MCP and CLI follow the catalog.** `/mcp` lists `PUBLIC_OPERATIONS` filtered by the key's scopes, so a new RPC operation becomes a tool with no extra code. `avazal <resource>.<action>` calls any catalog operation, so it also becomes a CLI command with no extra code.
- **Still landing in agent access.** Cursors on every list and the fuller MCP server (output schemas, resources, prompts, origin checks) are written on the #229 branch but not yet pushed. This plan's new list operation uses that cursor convention.

## Decisions

Charlie, 2026-11-11.

- Anyone can create an identity. It belongs to them, and it can never reach further than they can.
- Every identity has its own permissions, with the defaults below.
- Prompting an agent from Slack is part of this iteration. The reply lands in the same Slack thread, so the conversation stays inline.
- Keep it DRY. Use Better Auth where it fits, and Effect at the core.

Design choices this plan makes.

- **One Slack app, many personas.** Agents post with the Avazal bot token and set `username` and `icon_url` per message. Both manifests already grant `chat:write` and `chat:write.customize` to the bot. Slack shows the persona's name and avatar with an APP badge. `messageAuthor` in `packages/slack/src/mapping/messages/author.ts` already maps those fields to an `App` author, so the mirror needs no new column.
- **An identity is a row, and keys point at it.** `agent_identities` holds the persona. A key minted with `identityId` acts as that identity. One identity holds many keys, for example a laptop, CI and a Grok host. Revoking a key leaves the identity. Disabling the identity stops every key.
- **Permissions reuse `AgentScopes`.** An identity's `permissions` is an `AgentScopes` list. `IdentityRefinementLive` intersects it with the key's scopes. The member's role still caps everything, because the dashboard handlers run as that member. The Settings form reuses `ScopePicker` and `SCOPE_AREAS`, so there is one permission UI. This plan adds only reach and audience.
- **No new messaging operations.** An identity posts, replies, edits and reacts through the existing `messages.*` operations. `ChatWrites` sees `member.agent.identityId` and asks `WriteContext` for the bot session and persona instead of the member's Slack token. Reads stay on the member's viewer.
- **Three new RPC operations and one widened one.** `inbox.next`, `inbox.ack` and `status.set` join `PublicApi`, and `me.get` gains the identity. MCP tools and CLI commands appear for them from the catalog.
- **Identity management is a dashboard API.** `/v1/agents/identities` sits beside `/v1/agents/keys` on the cookie `Authentication`, because keys can never hold the `agent` statement. The key dialog gains an optional "Acts as" field, so minting a key for an identity is the same flow as any other key.
- **A key can claim one identity.** `identities.claim` lets a key with no identity create one for its member and bind itself to it. The identity's permissions are the key's scopes and its audience is the owner, so it never widens anything. This is how a Claude Code session sets itself up from the terminal. It lands last, in ID-6, so it can be dropped without touching the rest.
- **The inbox stores pointers, not content.** An item names a message. Its content is read at delivery through the member's access, so grants, membership changes and crypto-shredding all apply.
- **The inbox reuses the notices shape.** `ChatHints` `Changed` triggers it, as it triggers `Notices` in `packages/chat/src/services/notices.ts`. Its rules are pure and sit beside `notice-rules.ts`.
- **Waking agents.** `inbox.next` long-polls, which works over RPC, MCP and the CLI alike. Hosted bots get a signed webhook. Claude Code gets push through a local `avazal mcp --channel` server, because the remote `/mcp` is stateless and cannot push.

### Default permissions

Each row is a level in the existing `SCOPE_AREAS` picker, plus the two settings this plan adds.

| Setting | Default | Other values |
|---|---|---|
| Chat | Post (`chat:read`, `chat:write`) | None, Read |
| Search | Read (`search:read`) | None |
| Mail | None | Read, Draft, Send |
| Calendar | None | Read, Respond |
| Documents | None | Read, Edit |
| Contacts | None | Read, Edit |
| Reach | Every channel the owner is in | Only the listed channels |
| Who can prompt it | The owner | Anyone in the org |

`chat:write` covers posting, replying, editing its own messages, reacting and setting a working status.

## Architecture

```
Claude Code (avazal mcp --channel)   Grok bot (RPC, webhook)   People in Slack or Avazal
          |  avz_ key with identityId    |                         |  "@claude ..." or "@Avazal claude ..."
          v                              v                         v
   AgentAuthentication -> IdentityRefinementLive            ChatIngest (user events, app_mention)
          |   Member { agent { identityId, scopes } }              |
   PublicApi messages.* -> delegate -> ChatWrites                  v
          |   WriteContext.asIdentity, bot token, persona   ChatStore.apply -> ChatHints Changed
          v                                                        |
        Slack  ---- user events back into the mirror ------------->|
                                                                   v
                                          AgentInbox (rules beside notice-rules.ts)
                                                                   |
                            inbox.next and inbox.ack, signed webhook, Claude Code channel
```

## Data

| Table | Columns |
|---|---|
| `agent_identities` | `id` (`agid_`), `organization_id`, `owner_user_id`, `name`, `handle` (lowercase, unique per org), `avatar_url`, `persona` (sealed, 2,000 characters at most), `permissions` jsonb (`AgentScopes`), `reach` jsonb (`Owner`, or `Channels` with conversation ids), `audience` (`owner` or `org`), `webhook_url` nullable, `webhook_secret` sealed nullable, `enabled`, `created_at`, `updated_at` |
| `agent_threads` | `identity_id`, `conversation_id`, `root_message_id`, `delivered_message_id`, `source` (`posted`, `prompted`), `updated_at`. Primary key is (`identity_id`, `conversation_id`, `root_message_id`) |
| `agent_inbox` | `id`, `identity_id`, `conversation_id`, `root_message_id`, `message_id`, `kind` (`Prompt`, `Reply`), `created_at`, `leased_until` nullable, `acked_at` nullable. Unique on (`identity_id`, `message_id`) |

Tables use `sameTenant` foreign keys, like `chat_bot_grants`. Sealed columns use the org key scope. `MemberLifecycle` deletes a member's identities when they leave the org. Their keys already stop working, because `AgentAuthentication` looks up live membership.

The schema lives in `packages/schema/src/agents/identity.ts`. It defines `AgentIdentityId`, `Handle`, `Persona`, `Reach`, `Audience`, `AgentIdentity`, `InboxItem` and `InboxPacket`. Permissions reuse `AgentScopes`. `Agent.identityId` in `principal.ts` changes from a plain string to `AgentIdentityId`. Every type is derived with `typeof X.Type`.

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

- **The persona is the standing prompt.** `me.get` returns it. `/mcp` appends it to `instructions`, which already comes from a `me.get` call. It is capped at 2,000 characters, so an agent can't grow it into a second memory.
- **A thread is one conversation.** Every packet carries the triggering message, the thread root and the replies since that identity's cursor on that thread. A packet holds 50 messages at most. When `more` is true, the agent reads the rest with `messages.replies`.
- **Acking moves the cursor.** `inbox.ack` advances `agent_threads.delivered_message_id`. The next packet for that thread starts after it, so an agent never sees the same message twice.
- **Agents pull everything else.** Channel history, search and mail stay behind the existing operations. Nothing is pushed into an agent unless someone prompted it or replied in its thread.
- **Session state stays with the agent.** Claude Code keeps its own session, and one session can serve many threads, because every packet names its thread and the reply goes to that thread. A stateless bot like Grok answers from the packet alone.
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
  - [ ] `git show origin/main:docs/plans/agent-access.md`, plus `packages/schema/src/public/` and `packages/auth/src/agents/` once PR #229 has merged
- [ ] Arm the 30-minute audit tick. In a local session, a real terminal `/loop`. In a cloud root, a cloud-sleeper wake chain. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from trunk and the armed /goal. Audit the operation against both and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On Charlie's hold or stand-down, send every owner a zero-writes order at once.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle that `autopilot-stack.md` names.
- [ ] Follow this dependency graph. Each child branches from its parent's branch, and the root appends it to the stack.
  - [ ] ID-1 is first. It needs nothing from agent access and branches from `main` now.
  - [ ] ID-2 after ID-1, and after PR #229 has merged.
  - [ ] ID-3 after ID-2.
  - [ ] ID-4 after ID-3.
  - [ ] ID-5 after ID-4.
  - [ ] ID-6 after ID-5.
- [ ] Hold the file boundaries. ID-1 touches only `packages/slack/**`, `packages/chat/**`, `packages/chat-sync/**`, `packages/fakes/**`, `infra/slack/**` and `apps/web/src/components/settings/**`. ID-2 adds `packages/schema/src/agents/**`, `packages/schema/src/public/me.ts`, `packages/agents/**`, `packages/db/**`, `apps/server/src/routes/agents/**`, `apps/server/src/public/**` and `apps/web/src/components/settings/**`. ID-4 and ID-5 add `packages/schema/src/public/agent-inbox.ts` and its handlers. ID-6 touches only `apps/cli/**`, `packages/auth/src/agents/**`, `packages/schema/src/public/identities.ts` and `.agents/skills/avazal-agent/**`.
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
- [ ] Deliver input only through the control skill's commands, or through `curl -X POST <api>/v1/<resource>.<action>` with an `avz_` key. Read-only diagnostics are the server log, `psql` selects on the new tables, and the Slack web client.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.

## Post as a persona with the bot token (ID-1)

**Depends on.** None.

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

**Depends on.** ID-1, and PR #229 merged.

**Files.**

- [ ] Create `packages/schema/src/agents/identity.ts` and `packages/schema/src/agents/identities-api.ts`. Edit `packages/schema/src/ids/prefixes.ts`, `packages/schema/src/api/avazal-api.ts` and `packages/schema/src/principal.ts`, where `Agent.identityId` becomes `AgentIdentityId`.
- [ ] Edit `packages/schema/src/agents/agent-keys.ts` so `CreateAgentKey` takes an optional `identityId`, and `AgentKey` returns it.
- [ ] Edit `packages/schema/src/public/me.ts` and `apps/server/src/public/handlers/workspace.ts` so `me.get` returns `identity`.
- [ ] Create `packages/db/src/schema/agents/identities.ts` and one migration.
- [ ] Create `packages/agents/src/identities/identities.ts`, `identities-live.ts`, `narrow-scopes.ts` and `identity-refinement-live.ts`.
- [ ] Create `apps/server/src/routes/agents/identities.ts`. Edit `apps/server/src/routes/agents/keys.ts`, `apps/server/src/public/mcp/mcp-handler.ts`, the server's layer wiring and `MemberLifecycle`.
- [ ] Create `apps/web/src/components/settings/agents/` with the list and the identity dialog, and `apps/web/src/agents/identities-api.ts`. Edit `apps/web/src/components/settings/api-keys/create-key-dialog.tsx` for "Acts as".

**Build.**

- [ ] The schema and the `agid` prefix. Every type is derived with `typeof X.Type`.
- [ ] `AgentIdentities`, a `Context.Tag` with a `Live` layer, offers `create`, `update`, `list`, `get` and `disable`, each scoped to the calling member. Every method is wrapped in `Effect.withSpan`, and `updated_at` comes from `Clock`.
- [ ] Pure `narrowScopes(keyScopes, identityPermissions)` returns the scopes in both lists, as `Option<AgentScopes>`. It is `None` when nothing is left, because `AgentScopes` needs one scope at least.
- [ ] `IdentityRefinementLive` provides `AgentRefinement`. `refine(member, agent)` returns `Option.some(agent)` when there is no `identityId`, which covers every OAuth agent. Otherwise it loads the identity. It returns `Option.none()` when the identity is missing, disabled, in another org, owned by another user, or narrows to nothing, so the request gets 401. Else it returns `Option.some` with `scopes` narrowed. The server provides it beside `AgentAuthenticationLive`, which already reads it with `Effect.serviceOption`.
- [ ] `/v1/agents/keys` create checks the `identityId` with `AgentIdentities.get(member, id)`, then calls `AgentCredentials.create(member, input, { identityId })`. No identity code touches the Better Auth tables.
- [ ] `me.get` returns `identity` with `id`, `name`, `handle`, `avatarUrl` and `persona`, or null. `/mcp` appends the persona to the `instructions` it already builds from `me.get`.
- [ ] `MemberLifecycle` deletes a leaving member's identities.
- [ ] `AgentIdentitiesApi` at `/v1/agents/identities` (list, create, update, disable), wired in the four usual places with `.middleware(Authentication)`.
- [ ] Settings, Agents, Identities. A list, and a create and edit dialog with name, handle, avatar from presets or an https URL, persona, permissions through the existing `ScopePicker` with the defaults above, reach and audience. Each row has "Create key", which opens the existing key dialog with "Acts as" filled in. It reuses the settings row, dialog and dropdown components.

**You see.**

- [ ] A new identity appears in Settings with the default permissions. A key created for it returns the identity and the narrowed scopes from `POST /v1/me.get`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `narrowScopes` and handle validation, and a property test that `refine` never returns a scope the key lacks, in `packages/agents/tests/`. Run `bun test packages/agents`.
- [ ] An integration test that keys create rejects another member's identity, and that a leaving member's identities are deleted. Run `bun run test:integration`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open every Settings page and create a plain key at trunk and at head. Trunk lacks identities, so record that and gate the existing pages, the plain key, plus creating an identity at head. Save `id2-regression.png`. Pass when the existing pages and plain keys match and head lists the new identity.
- [ ] Lane 2. Create an identity named Claude with the defaults. Save `id2-create.png`. Pass when the row shows the name, handle, avatar and the permissions from the defaults table.
- [ ] Lane 3. Create a second identity with the same handle. Save `id2-dup-handle.png`. Pass when the dialog shows an inline error and no row is added.
- [ ] Lane 4. Paste a persona longer than 2,000 characters. Save `id2-persona-cap.png`. Pass when the counter shows the overrun and Save is disabled.
- [ ] Lane 5. Click "Create key" on the identity row, then reload API keys. Save `id2-key.png`. Pass when the key showed once, and its row names the identity.
- [ ] Lane 6. Call `POST /v1/me.get` with the key. Save `id2-me.png`. Pass when it returns 200 with the identity, its persona, and the default scopes.
- [ ] Lane 7. Set the identity's Mail to Send, using a key that only has Mail Read, and call `me.get`. Save `id2-narrowed.png`. Pass when the scopes include `mail:read` and omit `mail:write` and `mail:send`.
- [ ] Lane 8. Disable the identity and call `me.get` again. Save `id2-disabled.png`. Pass when it returns 401 `KeyRequired`, and a plain key from lane 1 still returns 200.
- [ ] Lane 9. Sign in as Jim Bob and open Identities and the key dialog. Save `id2-other-member.png`. Pass when Charlie's identity is absent from both, and keys create with its id returns 404.
- [ ] Lane 10. Open the dialog in dark mode. Save `id2-dialog-dark.png`. Pass when it uses design tokens, the shared `ScopePicker` and dropdown, has no native select, and opens with no layout shift.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median `AgentAuthentication` span time for a plain key at trunk and at head, plus the median for a key with an identity at head.
- [ ] Probe. Send 200 `POST /v1/conversations.list` requests with a plain key at trunk and at head, interleaved, then 200 with an identity key at head.
- [ ] Baseline. Record the trunk plain-key median first.
- [ ] Rule. Fail if the head plain-key median is more than 5 percent above trunk, or if the identity-key median is more than 5 milliseconds above it.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 5 and 10 screenshots into `docs/plans/media/agent-identities/id2-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of creating an identity and a key for it on a lane VM. Save it as `docs/plans/media/agent-identities/id2-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-2 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Agents post as their identity through the existing API (ID-3)

**Depends on.** ID-2.

**Files.**

- [ ] Edit `packages/chat/src/services/chat-writes.ts` and `packages/chat/src/services/write-context.ts`.
- [ ] Edit `packages/agents/src/identities/identities.ts` for `reachable`.
- [ ] Edit the persona render in `apps/web/src/components/chat/` only if ID-1's owner tag needs the identity name.

**Build.**

- [ ] `WriteContext.asIdentity(member, conversationId)` returns the bot session from `chat_bot_grants` and the persona overrides from ID-1. `ChatWrites.send`, `edit` and `react` call it when `member.agent?.identityId` is set, and keep the member's own session otherwise.
- [ ] `AgentIdentities.reachable(identity, conversationId)` applies reach. A conversation outside it fails `ConversationNotFound`, the same error as a conversation the member can't see.
- [ ] `edit` on a message the identity didn't post fails `MessageNotOwned`.
- [ ] Reads stay on the member's viewer, with reach applied to `conversations.list`, `messages.list`, `messages.replies` and `messages.search`.
- [ ] No new operation. `messages.send`, `messages.edit` and `messages.react` keep their schemas and scopes, so MCP and the CLI change with no code.

**You see.**

- [ ] `POST /v1/messages.send` with an identity key posts in Slack as "Claude (Charlie)" with its avatar, and the same message shows as that persona in Avazal.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `asIdentity` choice and the reach filter as table tests with the fake Slack transport. Run `bun test packages/chat packages/agents`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Send, edit and react with a plain key and from the Avazal composer at trunk and at head. Save `id3-regression.png`. Pass when both still post as Charlie, on both sides.
- [ ] Lane 2. `messages.send` with the identity key to a public channel. Save `id3-post.png`. Pass when Slack shows the persona with the APP badge and Avazal shows the same message once.
- [ ] Lane 3. `messages.send` with `threadId` set. Save `id3-thread.png`. Pass when the reply sits in the thread in both places.
- [ ] Lane 4. `messages.edit` on the persona message. Save `id3-edit.png`. Pass when the edit shows in both places, and Appendix A question 2 records whether the persona is kept.
- [ ] Lane 5. `messages.edit` on a message Charlie wrote. Save `id3-edit-denied.png`. Pass when it returns `MessageNotOwned` and nothing changes.
- [ ] Lane 6. `messages.react` on any message. Save `id3-react.png`. Pass when the reaction shows from the Avazal app in Slack and in Avazal.
- [ ] Lane 7. Set reach to one channel, then post to another. Save `id3-reach.png`. Pass when it returns `ConversationNotFound` and `conversations.list` only lists the reach channel.
- [ ] Lane 8. Post to a private channel without the bot. Save `id3-needs-invite.png`. Pass when it returns `NeedsInvite`, Charlie gets the invite notice, and the post works after he accepts.
- [ ] Lane 9. Use an identity key without Chat Post. Save `id3-scope.png`. Pass when `messages.send` returns 403 `ScopeRequired` and `/mcp` lists no `messages.send` tool.
- [ ] Lane 10. Call `messages.send` through `/mcp` and through `avazal messages.send`. Save `id3-mcp-cli.png`. Pass when both post as the persona.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 `ChatWrites.send` time against the fake transport at trunk and at head, for a member and for an identity.
- [ ] Probe. Send 200 messages each way at trunk and at head, interleaved.
- [ ] Baseline. Record the trunk member p95 first.
- [ ] Rule. Fail if the head member p95 is more than 5 percent above trunk, or the identity p95 more than 10 percent above it.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 3 and 10 screenshots into `docs/plans/media/agent-identities/id3-review-<slug>.png`.
- [ ] Record a 30 to 60 second video of an identity posting and replying in Slack and Avazal on a lane VM. Save it as `docs/plans/media/agent-identities/id3-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-3 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Prompt agents from Slack and read the inbox (ID-4)

**Depends on.** ID-3, and the cursor convention from agent access on trunk.

**Files.**

- [ ] Create `packages/db/src/schema/agents/inbox.ts` and one migration for `agent_threads` and `agent_inbox`.
- [ ] Create `packages/agents/src/inbox/prompt-of.ts`, `inbox-rules.ts`, `agent-inbox.ts` and `agent-inbox-live.ts`.
- [ ] Create `packages/schema/src/public/agent-inbox.ts` with `inbox.next` and `inbox.ack`, and register it in `public-api.ts`. Create `apps/server/src/public/handlers/agent-inbox.ts`.
- [ ] Edit `packages/slack/src/auth/scopes.ts` and both manifests for `app_mentions:read`, and the Slack ingest for `app_mention`.

**Build.**

- [ ] Pure `promptOf(text, handles)` reads `@claude ...` and `@Avazal claude ...` and returns the handle and the prompt.
- [ ] Pure `inboxRules(message, threads, identities)` returns the items to create. It sits beside `notice-rules.ts` and never creates items for an app author.
- [ ] `AgentInbox` subscribes to `ChatHints` `Changed`, like `Notices`. It writes items with `ON CONFLICT DO NOTHING` on (`identity_id`, `message_id`), checks audience, and answers denied prompts with `chat.postEphemeral`.
- [ ] `inbox.next` takes `wait` up to 25 seconds and `cursor`, leases the oldest item for 60 seconds, and returns an `InboxPacket` read through the member's viewer. Scope `chat:read`. `inbox.ack` advances `agent_threads` and acks the item. Scope `chat:read`. Both are `rpc` operations, so `/mcp` and the CLI pick them up.
- [ ] A persona post through `messages.send` with a `threadId` writes the `agent_threads` row, so replies to it reach the identity.

**You see.**

- [ ] "@claude what's open?" in Slack creates an item, `inbox.next` returns its packet, and a `messages.send` reply lands in that Slack thread.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `promptOf` and `inboxRules`, including app authors, audience and duplicate events. Run `bun test packages/agents`.
- [ ] Lease expiry with `TestClock`, and an integration test that the same Slack event twice makes one item. Run `bun test packages/agents` and `bun run test:integration`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the notices flow and a Slack mention of Charlie at trunk and at head. Trunk lacks the inbox, so record that and gate notices plus a prompt item at head. Save `id4-regression.png`. Pass when notices match and head returns the item.
- [ ] Lane 2. Write "@claude summarise this" in a Slack thread. Save `id4-prompt.png`. Pass when `inbox.next` returns a packet with the trigger, the root and the thread.
- [ ] Lane 3. Write "@Avazal claude summarise this". Save `id4-app-mention.png`. Pass when it creates the same kind of item.
- [ ] Lane 4. Reply with `messages.send` and ack. Save `id4-inline.png`. Pass when the reply is inline in the Slack thread and in Avazal.
- [ ] Lane 5. Reply in that thread without a mention. Save `id4-followup.png`. Pass when a `Reply` item arrives with only the new messages.
- [ ] Lane 6. Prompt from Avazal's composer. Save `id4-avazal-prompt.png`. Pass when it creates the same item.
- [ ] Lane 7. As Jim Bob, prompt an owner-audience identity. Save `id4-denied.png`. Pass when Jim gets an ephemeral listing his identities and no item is made.
- [ ] Lane 8. Prompt an unknown handle. Save `id4-unknown.png`. Pass when the ephemeral lists the known handles.
- [ ] Lane 9. Call `inbox.next` and let the lease expire without ack. Save `id4-lease.png`. Pass when the item returns on the next call, once.
- [ ] Lane 10. Write in a thread with two personas. Save `id4-no-loop.png`. Pass when neither persona's posts create an item.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 `ChatIngest.receive` time per Slack event at trunk and at head, plus p95 from a prompt event to a waiting `inbox.next` returning at head.
- [ ] Probe. Replay 500 recorded Slack events through the fake at trunk and at head, interleaved, with 50 of them prompts.
- [ ] Baseline. Record the trunk ingest p95 first.
- [ ] Rule. Fail if the head ingest p95 is more than 10 percent above trunk, or if the event-to-inbox p95 is above 2 seconds.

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
- [ ] Edit `packages/schema/src/public/agent-inbox.ts` and `apps/server/src/public/handlers/agent-inbox.ts` for `status.set`.
- [ ] Edit the identity dialog in `apps/web/src/components/settings/agents/` for the webhook URL and secret.

**Build.**

- [ ] The delivery job posts each packet to `webhook_url`. It signs a timestamp and the body with HMAC SHA-256 in `x-avazal-signature`, the same scheme as `packages/slack/src/auth/signature.ts`. It retries with backoff, and after repeated failures it pauses the webhook and notifies the owner. A delivered packet is leased like `inbox.next`, so the bot acks it the same way.
- [ ] `status.set` takes `conversationId`, `threadId` and `text`, calls `assistant.threads.setStatus` with the bot token, and publishes `AgentStatus`. Scope `chat:write`. A persona post clears it.
- [ ] The dialog sets the webhook URL and shows the secret once.

**You see.**

- [ ] A local echo server receives a signed packet for a Slack prompt, sets a status, and replies. The Slack thread shows the status and then the reply.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] A signature round trip and a stale timestamp rejection. Run `bun test packages/agents`.
- [ ] The retry and pause schedule with `TestClock`. Run `bun test packages/agents`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the existing agent status flow from `agent-thinking-status.md` at trunk and at head. Trunk lacks webhooks, so record that and gate the status flow plus a webhook delivery at head. Save `id5-regression.png`. Pass when the status renders the same on both sides and head delivers the packet.
- [ ] Lane 2. Point the webhook at the echo server and prompt from Slack. Save `id5-webhook.png`. Pass when the echo log shows a verified signature and the packet.
- [ ] Lane 3. The echo server replies with `messages.send` and acks. Save `id5-reply.png`. Pass when the reply is inline in the Slack thread and in Avazal.
- [ ] Lane 4. The echo server calls `status.set`. Save `id5-status-slack.png`. Pass when Slack shows the status, and Appendix A question 1 records whether it names the persona or Avazal.
- [ ] Lane 5. Watch the same thread in Avazal. Save `id5-status-avazal.png`. Pass when the "is working" line shows.
- [ ] Lane 6. The reply lands. Save `id5-status-cleared.png`. Pass when the status clears in both places.
- [ ] Lane 7. Replay a delivery with a stale timestamp at the sample verifier. Save `id5-stale.png`. Pass when the verifier rejects it.
- [ ] Lane 8. Make the echo server return 500 for every delivery. Save `id5-paused.png`. Pass when the webhook pauses and Charlie gets a notice.
- [ ] Lane 9. Save a webhook in the dialog and reload. Save `id5-secret.png`. Pass when the secret showed once and only its hint remains.
- [ ] Lane 10. Call `status.set` with a key that only has Chat Read. Save `id5-status-denied.png`. Pass when it returns 403 `ScopeRequired` and nothing shows.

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

**Depends on.** ID-5.

**Files.**

- [ ] Create `packages/schema/src/public/identities.ts` with `identities.claim`, and its handler in `apps/server/src/public/handlers/`.
- [ ] Edit `packages/auth/src/agents/agent-credentials.ts` for `bindIdentity`.
- [ ] Edit `apps/cli/src/main.ts` and `apps/cli/src/args.ts` for `listen` and `mcp --channel`, and create `apps/cli/src/channel.ts`.
- [ ] Create `.agents/skills/avazal-agent/SKILL.md`.

**Build.**

- [ ] `identities.claim` takes a name and optional handle and persona. It works only for an API key with no identity. It creates the identity for the key's member with `permissions` equal to the key's scopes and audience owner, then calls `AgentCredentials.bindIdentity(agentId, identityId)`, which writes the key metadata through Better Auth. Scope `chat:write`. A second claim fails `IdentityAlreadyBound`.
- [ ] `avazal listen` loops `inbox.next` and prints packets as JSON lines. `avazal identities.claim`, `avazal messages.send` and `avazal inbox.ack` already come from the catalog.
- [ ] `avazal mcp --channel` runs a local stdio MCP server. It declares the `claude/channel` capability, emits `notifications/claude/channel` for each packet from `inbox.next`, and exposes a `reply` tool that calls `messages.send` on the packet's thread and then `inbox.ack`. The persona goes in `instructions`. Plain `avazal mcp` still prints the remote `/mcp` config.
- [ ] The skill shows both paths. Create a key in Settings, or claim an identity from the terminal, then run `avazal mcp --channel`, with `avazal listen` as the fallback when channels are off.

**You see.**

- [ ] Claude Code, run with `--dangerously-load-development-channels`, receives a Slack prompt and its reply lands in the same thread.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] The channel notification shape against the MCP SDK types, and the `reply` tool's ack. Run `bun test apps/cli`.
- [ ] `identities.claim` never grants more than the key's scopes, and fails for a bound key or an OAuth agent. Run `bun test packages/agents`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `avazal ops`, `avazal me.get` and `avazal mcp` at trunk and at head. Trunk lacks `listen` and the channel, so record that and gate the existing commands plus `avazal listen` at head. Save `id6-regression.png`. Pass when the existing commands print the same output and head prints a packet.
- [ ] Lane 2. With a plain key, run `avazal identities.claim --name Claude`. Save `id6-claim.png`. Pass when the identity appears in Settings with the key's scopes, and `avazal me.get` shows it.
- [ ] Lane 3. Run the claim again with the same key. Save `id6-claim-twice.png`. Pass when it returns `IdentityAlreadyBound` and nothing changes.
- [ ] Lane 4. Run `avazal listen` and prompt from Slack. Save `id6-listen.png`. Pass when one JSON line with the packet prints.
- [ ] Lane 5. Start Claude Code with the channel and prompt from Slack. Save `id6-claude-channel.png`. Pass when the session shows the channel event with the thread.
- [ ] Lane 6. Claude Code answers through the `reply` tool. Save `id6-claude-reply.png`. Pass when the reply is inline in the Slack thread and the item is acked.
- [ ] Lane 7. Prompt from two threads into one Claude Code session. Save `id6-two-threads.png`. Pass when each reply lands in its own thread.
- [ ] Lane 8. Start Claude Code without the development flag. Save `id6-no-flag.png`. Pass when the CLI prints the `avazal listen` fallback and does not crash.
- [ ] Lane 9. Disable the identity while `avazal listen` runs. Save `id6-disabled.png`. Pass when listen exits with a clear auth message.
- [ ] Lane 10. A fresh Claude Code follows `.agents/skills/avazal-agent/SKILL.md` from scratch. Save `id6-skill.png`. Pass when it claims its identity and answers a Slack prompt in the thread.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Median CLI start time for `avazal ops` at trunk and at head, plus p95 from an `inbox.next` packet to the channel notification at head.
- [ ] Probe. Run `avazal ops` 20 times at trunk and at head, interleaved, then send 50 prompts to a channel session at head.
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
- **Agent-only messaging operations.** `messages.send` already reaches `ChatWrites` with the agent on `CurrentMember`. A second set would drift from it.
- **One key per identity, or identity fields on the key.** One identity runs on many machines. Keys stay Better Auth rows that point at the identity.
- **Identity permissions in their own format.** `AgentScopes` and `ScopePicker` already exist, so a second format would mean a second picker and a converter.
- **An SSE stream for the inbox.** The public API is POST RPC and `/mcp` is stateless, so a long-poll `inbox.next` serves HTTP, MCP and the CLI with one operation.
- **Push through the remote `/mcp`.** Stateless Streamable HTTP has no stream to push on. The local `avazal mcp --channel` turns `inbox.next` into channel events instead.
- **Copying message content into the inbox.** That would duplicate sealed content and break crypto-shredding.
- **The Slack agent split view (`assistant:write`).** It allows one agent per app, so personas can't each have one. Later, the Avazal app itself could be the entry point and route to personas.
- **Native Avazal channels.** None exist. `ChatProviderId` is `slack`, `teams` or `sandbox`, and Slack stays the source of truth.

## Appendix C. Risks

- **Slack policy.** Slack asks that `chat:write.customize` be used only in response to a user's action and be clearly signposted. The owner creates every identity, the APP badge always shows, and the default display name includes the owner, for example "Claude (Charlie)". ID-1.
- **Prompt injection.** Anyone in a channel can write to an agent's thread. Only the audience wakes it, and packets mark each message's author. ID-4.
- **Rate limits.** `chat.postMessage` allows about one message per second per channel. The existing transport tiers handle it, and Better Auth's key rate limit caps each key. ID-3.
- **Avatars must be public URLs.** v1 offers presets served from `apps/web/public` plus any https URL. Uploads come later. ID-2.
- **Claude Code channels are a research preview.** Custom channels need a development flag, and Team and Enterprise orgs must enable them. `avazal listen` and inbox polling work without them. ID-6.
- **Claiming from a key.** A leaked plain key could claim an identity. It gets only that key's scopes and an owner-only audience, and it shows in Settings. ID-6.
- **Agent access still moving.** Cursors and the fuller MCP server are unpushed on the #229 branch. ID-4's `inbox.next` takes the cursor shape that lands there, and ID-2 rebases onto whatever `me.get` and `mcp-handler.ts` look like when #229 merges. ID-2 and ID-4.

## Appendix D. Links and reading list

- `docs/plans/agent-access.md`, https://github.com/charlietlamb/avazal/pull/225, and the first slice, https://github.com/charlietlamb/avazal/pull/229, for `Agent`, `AgentScopes`, `grants`, `AgentCredentials`, `AgentRefinement`, `PublicApi`, `/mcp` and `apps/cli`.
- `docs/plans/access.md`, the Agents section, for capping an agent at its member.
- `docs/plans/agent-thinking-status.md` for how agent status reaches Avazal.
- `docs/plans/company-brain.md` for the agent inbox and the pull-not-push context model.
- Slack `chat.postMessage` and `chat:write.customize`, https://docs.slack.dev/reference/methods/chat.postMessage
- Slack `app_mention`, https://docs.slack.dev/reference/events/app_mention
- Better Auth API key plugin, https://www.better-auth.com/docs/plugins/api-key
- Claude Code channels, https://code.claude.com/docs/en/channels and https://code.claude.com/docs/en/channels-reference
