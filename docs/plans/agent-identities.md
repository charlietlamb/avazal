# Agent identities plan

Anyone in an org can give an agent its own name, avatar, instructions and permissions. The agent can be a local Claude Code session, a Grok bot, or anything that speaks HTTP or MCP. It reads and posts in the Slack channels its owner can reach. Its messages go straight to Slack through the one Avazal app, so Slack and Avazal show the same thread. People prompt an agent by writing `@claude` or `@Avazal claude` in Slack or Avazal, and the agent answers in that thread. The rule the program enforces is that an identity never reaches further than the key it uses or the member who owns it. With the desktop app signed in, a local Claude Code connects to `127.0.0.1` the way it connects to Paper, with no key to handle, and posts as a clean identity such as "Claude" that Avazal picks for it. The PRs land in order as ID-1 to ID-7.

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
- **Keys.** `AgentCredentials.create(member, input, { identityId })` in `packages/auth/src/agents/agent-credentials.ts` stores `identityId` in Better Auth key metadata, and `verify` returns it on `Agent.identityId`. Settings, API keys lists, creates and revokes keys, with the per-area `ScopePicker` and the levels in `SCOPE_AREAS`.
- **Refinement seam.** `AgentRefinement.refine(member, agent)` in `packages/auth/src/agents/agent-refinement.ts` returns `Option<Agent>`. `AgentAuthenticationLive` reads it with `Effect.serviceOption`, so it is absent until this plan provides it. `None` becomes a 401.
- **RPC API.** Each public operation is `POST /v1/<resource>.<action>`, declared once in `packages/schema/src/public/*` with `rpc` or `rpcFrom` and a `RequiredScope`. `catalog.ts` reflects them into `REQUIRED_SCOPES` and `PUBLIC_OPERATIONS`.
- **One implementation per action.** Public handlers call the dashboard handlers in-process through `delegate`, with `DelegatedMember` set to the key's member. `messages.send`, `messages.edit`, `messages.react`, `messages.list` and `messages.replies` already exist. The dashboard handlers pass the whole `Member`, agent included, into `ChatWrites`.
- **MCP and CLI follow the catalog.** `/mcp` lists `PUBLIC_OPERATIONS` filtered by the key's scopes, so a new RPC operation becomes a tool with no extra code. `avazal <resource>.<action>` calls any catalog operation, so it also becomes a CLI command with no extra code.
- **Still landing in agent access.** Cursors on every list and the fuller MCP server (output schemas, resources, prompts, origin checks) are written on the #229 branch but not yet pushed. This plan's one new list operation uses that cursor convention.

## What the rest of Avazal already gives us

| Need | Existing piece | How this plan uses it |
|---|---|---|
| Post as a named app in Slack | Bot token in `chat_bot_grants`, `chat:write.customize` in both manifests | ID-1 posts with the bot token and a persona |
| Show who posted | `messageAuthor` maps Slack `username` and `icon` to an `App` author | The mirror shows the persona with no new column |
| One door for every write | `WriteContext.inConversation` builds the `ConversationWriter` for every `ChatWrites` method | The only place that picks the bot session and checks reach |
| Notice new messages | `ChatEvents.list` over the per-workspace event log, `NoticeReads.messages`, `NoticeCursor` | The inbox is a second reader of that log, with its own rules |
| Wake on change | `ChatHints.subscribe` over Postgres `LISTEN` | `inbox.next` long-polls on it, and the webhook dispatcher listens to it |
| Background work | `JobQueue` with `deduplicationId`, the worker's job table | `AgentDeliver` jobs for webhooks |
| Signed payloads | `signBody` and `isValidSignature` in `packages/slack/src/auth/signature.ts` | Moved to `packages/crypto` and shared |
| Sealed columns | `sealed()` and `sealedTable(..., { scope: orgScope })`, as `AiMemberSettings` does | Instructions and the webhook secret |
| "Is working" in Avazal | The `AgentStatus` realtime signal | `status.set` publishes it |
| Member leaves | `MemberLifecycle.gone` | Deletes their identities |
| Optional add-on services | `Effect.serviceOption`, as with `AgentRefinement` and `CanvasChanges` | Identity code plugs in without the base code depending on it |

## Decisions

Charlie, 2026-11-11.

- Anyone can create an identity. It belongs to them, and it can never reach further than they can.
- Every identity has its own permissions, with the defaults below.
- Prompting an agent from Slack is part of this iteration. The reply lands in the same Slack thread, so the conversation stays inline.
- Keep it DRY. Use Better Auth where it fits, and Effect at the core.

Design choices this plan makes.

- **One Slack app, many personas.** Agents post with the Avazal bot token and set `username` and `icon_url` per message. Slack shows the persona's name and avatar with an APP badge.
- **Two names, two things.** `Persona` is how an identity looks in Slack, its `name` and `iconUrl`. `instructions` is its standing prompt, sealed and capped at 2,000 characters, named like `aiInstructions` in member settings.
- **An identity is a row, and keys point at it.** `agent_identities` holds the identity. A key minted with `identityId` acts as it. One identity holds many keys, for example a laptop, CI and a Grok host. Revoking a key leaves the identity. Disabling the identity stops every key.
- **The principal carries the persona.** `IdentityRefinementLive` already loads the identity to narrow scopes, so it also sets `Agent.persona`. Everything downstream reads `member.agent.persona`, and nothing loads the identity twice.
- **Permissions reuse `AgentScopes`.** An identity's `permissions` is an `AgentScopes` list. `narrowScopes` sits beside `grants` in `agent-scopes.ts`. The member's role still caps everything, because the dashboard handlers run as that member. The Settings form reuses `ScopePicker`, so there is one permission UI.
- **Reach limits where an identity posts and who can wake it.** Reads stay capped by the owner and `chat:read`, as for any key. A post outside reach fails in `WriteContext.inConversation` with the same `WriteNotFound` as a conversation the member can't see.
- **No new messaging operations.** An identity posts, replies, edits and reacts through the existing `messages.*` operations. `WriteContext.inConversation` picks the bot session when `member.agent.persona` is set. `ChatWrites` keeps its methods.
- **The inbox is derived, not stored.** It reads the chat event log the way `Notices` does, with pure rules beside it. Each identity keeps one cursor per workspace. `inbox.ack` moves the cursor. There is no inbox table, nothing duplicates message content, and messages recovered later by reconcile still reach the agent. Delivery is at least once.
- **Three new RPC operations and one widened one.** `inbox.next`, `inbox.ack` and `status.set` join `PublicApi`, and `me.get` gains the identity. MCP tools and CLI commands appear for them from the catalog.
- **Identity management is a dashboard API.** `/v1/agents/identities` sits beside `/v1/agents/keys` on the cookie `Authentication`, because keys never hold the `agent` statement. The key dialog gains an optional "Acts as" field, so minting a key for an identity is the same flow as any other key.
- **The desktop app is the local door.** It already holds the member's session. In ID-7 it serves MCP on `127.0.0.1`, mints a key per exposed identity with that session, keeps it in the OS keychain through `safeStorage`, and proxies to the remote `/mcp`. Claude Code is pointed at one URL, `http://127.0.0.1:<port>/mcp`, and never sees a key. Avazal picks the identity per client. It reuses the remembered or usual one, creates a clean one such as "Claude" on first use, and asks once only when it can't tell. Hosted bots and machines without the desktop app use a key from Settings. This replaces the earlier `identities.claim` idea, so no key can create an identity.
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
Claude Code (desktop 127.0.0.1 proxy, or avazal mcp --channel)   Grok bot (RPC + webhook)   People in Slack or Avazal
          |  avz_ key with identityId    |                              |  "@claude ..." or "@Avazal claude ..."
          v                              v                              v
   AgentAuthentication -> IdentityRefinementLive                 ChatIngest, ChatWrites
          |   Member { agent { identityId, persona, scopes } }          |
   PublicApi messages.* -> delegate -> ChatWrites                       v
          |   WriteContext.inConversation: reach, bot token, persona   ChatStore.apply -> chat event log
          v                                                             |   NOTIFY -> ChatHints
        Slack  ---- user events back into the mirror ------------------>|
                                                                        v
                                   AgentInbox (reads the log like Notices, inboxRules, per-identity cursor)
                                          |                         |
                       inbox.next and inbox.ack          AgentDispatch -> AgentDeliver job -> signed webhook
                       (RPC, /mcp, avazal CLI)
```

## Where the code lives

No new package. Each piece goes beside the code it extends.

| Piece | Home |
|---|---|
| `AgentIdentityId`, `Persona`, `Instructions`, `Handle`, `Reach`, `Audience`, `AgentIdentity`, `InboxPacket`, tagged errors | `packages/schema/src/agents/identity.ts`, `identity-errors.ts` |
| `narrowScopes` | `packages/schema/src/agents/agent-scopes.ts`, beside `grants` |
| Dashboard `AgentIdentitiesApi` | `packages/schema/src/agents/identities-api.ts` |
| Public `inbox.*` and `status.set` | `packages/schema/src/public/agents.ts` |
| Tables | `packages/db/src/schema/agents/` |
| `AgentIdentities`, its rows file, `IdentityRefinementLive`, `AgentThreads` | `packages/auth/src/agents/`, beside `AgentCredentials` |
| `promptOf`, `inboxRules`, `AgentInbox`, its repository | `packages/chat/src/domain/agents/`, `services/agent-inbox.ts`, `repositories/agents/` |
| Persona writer, `setThreadStatus` port | `packages/chat-sync/src/services/writes/write-context.ts`, `packages/chat/src/ports/` |
| `AgentDispatch`, `AgentDeliver` | `packages/chat-sync/src/services/agents/`, `packages/chat/src/domain/jobs.ts` |
| Thin handlers | `apps/server/src/routes/agents/`, `apps/server/src/public/handlers/agents.ts` |
| Local MCP proxy and its keys | `apps/desktop/src/main/mcp/` |

`packages/chat` never imports `packages/auth`. Handlers load the identity from `CurrentMember` and pass it in.

## Effect conventions for this program

- Every service is a `Context.Tag` with a `*Live` layer built with `Layer.effect`. Long-lived consumers, `AgentDispatch` only, use `Layer.scopedDiscard` in the worker.
- Service methods use `Effect.fn("Service.method")`, as `MemberLifecycle` does, so every exported method has one span. Logs carry `identityId`, `organizationId` and `conversationId` through `Effect.annotateLogs`, and never a key, secret or instructions.
- Business logic sits in `Effect.gen`. Errors, spans, retries and timeouts go on with `.pipe`.
- Every boundary type is an `effect/Schema` in `packages/schema`, and every TypeScript type is `typeof X.Type`. Rows decode into domain values in the repository, not in handlers.
- Errors are `Schema.TaggedError` and new ones are few. `IdentityNotFound` and `HandleTaken`. Everything else reuses `WriteNotFound`, `Rejected`, `KeyRequired` and `ScopeRequired`.
- Time comes from `Clock`. Waits use `Effect.sleep` and `Effect.timeout`. Retries use `Schedule`. The webhook secret comes from `randomBytes` inside `Effect.sync`.
- `inboxRules`, `promptOf` and `narrowScopes` are pure and table-tested. Effects only load and store.
- Optional collaborators are read with `Effect.serviceOption`, so base packages work and test without identities.
- Files stay under 150 lines. Handlers stay thin and call one service method each.

## Data

| Table | Columns |
|---|---|
| `agent_identities` | `id` (`agid_`), `organization_id`, `owner_user_id`, `name` (unique per org, case-insensitive, so Slack never shows two of one name), `handle` (lowercase, unique per org), `avatar_url`, `instructions` (sealed, 2,000 characters at most), `permissions` jsonb (`AgentScopes`), `reach` jsonb (`Owner`, or `Channels` with conversation ids), `audience` (`owner` or `org`), `webhook_url` nullable, `webhook_secret` sealed nullable, `enabled`, `created_at`, `updated_at` |
| `agent_threads` | `identity_id`, `conversation_id`, `root_message_id`, `created_at`. Primary key is all three ids |
| `member_settings.agent_choices` | jsonb map from MCP client name to `AgentIdentityId`, the identity each local client posts as. ID-7 |
| `agent_cursors` | `identity_id`, `workspace_id`, `seq`, `updated_at`. Primary key is (`identity_id`, `workspace_id`) |

Tables use `sameTenant` foreign keys to the member, like `member_settings`, and cascade from `agent_identities`. Sealed cells are a `sealedTable` with `orgScope`, so crypto-shredding an org covers them. `MemberLifecycle.gone` deletes a leaving member's identities. Their keys already stop working, because `AgentAuthentication` looks up live membership.

`Agent` in `principal.ts` gains `persona: Schema.optional(Persona)`, and `identityId` becomes `AgentIdentityId`.

```ts
export const InboxPacket = Schema.Struct({
  kind: Schema.Literal("Prompt", "Reply"),
  conversation: Schema.Struct({ id: ConversationId, name: Schema.String, purpose: Schema.NullOr(Schema.String) }),
  root: ChatMessage,
  messages: Schema.Array(ChatMessage).pipe(Schema.maxItems(50)),
  more: Schema.Boolean,
});

export const InboxPage = Schema.Struct({
  packets: Schema.Array(InboxPacket),
  cursor: Schema.String,
});
```

## How agents manage context

- **Instructions are the standing prompt.** `me.get` returns them. `/mcp` appends them to the `instructions` it already builds from `me.get`. They are capped at 2,000 characters, so an agent can't grow them into a second memory.
- **A thread is one conversation.** Each packet carries the thread root and the messages since the identity's cursor in that thread, with the trigger last. A packet holds 50 messages at most. When `more` is true, the agent reads the rest with `messages.replies`.
- **Acking moves the cursor.** `inbox.ack` stores the `cursor` from the page it handled. The next page starts after it, so an agent never sees the same message twice once it acks.
- **Agents pull everything else.** Channel history, search and mail stay behind the existing operations. Nothing is pushed into an agent unless someone prompted it or replied in its thread.
- **Session state stays with the agent.** Claude Code keeps its own session, and one session can serve many threads, because every packet names its thread. A stateless bot like Grok answers from the packet alone.
- **Who can start a turn.** Only people in the identity's audience, writing in a channel inside its reach, create a packet. Replies from anyone else still appear in the next packet as context, but they never wake the agent.
- **No loops.** Messages written by any persona never create packets in v1, because their author is the Avazal app. Agent-to-agent hand-offs come later.

## Slack behaviour

- **Bot install.** The bot token comes from the existing Slack Connect install today, through `chat_bot_grants` and `CONNECT_BOT_SCOPES`. Those scopes only cover Slack Connect, so ID-1 widens them and turns the install into "Install the Avazal bot" in Settings. The provider and the grant row stay the same.
- **Public channels.** The bot joins through `conversations.join` before its first post.
- **Private and shared channels.** The bot has to be invited. A post there fails with `Rejected` naming the channel. The owner gets a notice with an "Add Avazal to #channel" action, which calls `conversations.invite` with their own user token.
- **Prompting.** One pure parser, `promptOf(text, handles)`, reads both forms. A plain `@claude` works the same in Slack and Avazal, because personas aren't Slack users, so the text stays as written. `@Avazal claude ...` arrives as an `app_mention` and works even when Slack autocompletes the plain form into someone else.
- **Denied or unknown handles.** The bot answers with `chat.postEphemeral`, naming the identities that person can prompt.
- **Replies.** Any reply in a thread with an `agent_threads` row reaches that identity. No mention is needed.
- **Working status.** `status.set` calls a new `setThreadStatus` on the chat provider port. Slack implements it with `assistant.threads.setStatus` and the bot token. It also publishes the existing `AgentStatus` signal, so Avazal shows the same "is working" line. Posting a reply clears it.
- **Out of v1.** DMs from a persona to a person, Slack streaming replies, and the Slack agent split view.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to Charlie, then stop. Start execution only on his explicit go.
- [ ] On Charlie's go, arm a `/goal` with this exact text. "Run docs/plans/agent-identities.md under autopilot-stack. Build ID-1, ID-2, ID-3, ID-4, ID-5, ID-6 and ID-7 in that order as one linear stack on feat/agent-identities. Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. No owner merges. Charlie reviews and lands the stack bottom-up. Done when every box in the plan is checked with its evidence and Charlie can prompt a Claude Code identity and a Grok identity from Slack and see their replies inline in Slack and Avazal."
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
  - [ ] ID-7 after ID-6.
- [ ] Hold the file boundaries in "Where the code lives". ID-1 touches only `packages/slack/**`, `packages/chat/**`, `packages/chat-sync/**`, `packages/fakes/**`, `infra/slack/**` and `apps/web/src/components/settings/**`. ID-2 touches only `packages/schema/src/agents/**`, `packages/schema/src/principal.ts`, `packages/schema/src/public/me.ts`, `packages/db/**`, `packages/auth/src/agents/**`, `packages/auth/src/membership/**`, `apps/server/src/routes/agents/**`, `apps/server/src/public/**`, the server layer wiring and `apps/web/src/components/settings/**`. ID-7 touches `apps/desktop/**`, `packages/schema/src/desktop/**`, `packages/schema/src/agents/identity.ts`, `packages/auth/src/agents/**`, `apps/server/src/routes/agents/identities.ts`, `packages/db/src/schema/auth/member-settings.ts` with its migration, and `apps/web/src/components/settings/agents/**`. No PR creates a new package.
- [ ] Hold the review gate. ID-1 to ID-7 all change an interaction. Each waits for Charlie's review in chat with screenshots and a video before it lands.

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
- [ ] `ChatTokens` gains `botToken(workspaceId)` from `ChatBotGrants`. `writerFor` in `WriteContext` takes an `Option<Persona>`. With a persona, its session posts with the bot token, applies the persona to every send, and joins a public channel through `conversations.join` first. `WriteContext.inConversationAs(session, conversationId, persona)` exposes it, and `inConversation` stays as it is.
- [ ] `sentBy` in `chat-writes.ts` accepts an `App` author whose `appId` is the Avazal app's id, as well as the viewer's own `Member` author.

**You see.**

- [ ] In the Slack test workspace, a contract post shows "Claude" with its icon and the APP badge, and Avazal's mirror shows the same name and avatar once.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] `packages/slack/tests/manifest.test.ts` gains a bot scope assertion. Run `bun test packages/slack`.
- [ ] A table test for persona `messageParams`, and a fake test that a token without `chat:write.customize` is rejected. Run `bun test packages/slack packages/fakes`.
- [ ] A `sentBy` test where the Avazal `App` author matches and another app's author does not. Run `bun test packages/chat-sync`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Charlie sends a message to `#avazal-test` from Avazal at trunk and at head. Trunk lacks persona posting, so record that and gate the person's send plus a persona post at head. Save `id1-regression.png`. Pass when the person's message looks the same on both sides and head also shows the persona message in Slack and Avazal.
- [ ] Lane 2. Open Settings for a workspace with no bot grant. Save `id1-install.png`. Pass when "Install the Avazal bot" shows and its Slack authorize URL lists every scope in `BOT_SCOPES`.
- [ ] Lane 3. Open Settings for a grant that lacks `chat:write.customize`. Save `id1-reinstall.png`. Pass when "Reinstall" shows and "Install the Avazal bot" does not.
- [ ] Lane 4. Install the bot as a non-admin member of the test workspace. Save `id1-nonadmin.png`. Pass when the grant row exists, or the error copy names the admin requirement and Appendix A question 4 records the result.
- [ ] Lane 5. Run `bun run test:contract persona` and open the channel in Slack. Save `id1-slack-persona.png`. Pass when Slack shows "Claude", the icon and the APP badge.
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

- [ ] Create `packages/schema/src/agents/identity.ts`, `identity-errors.ts` and `identities-api.ts`. Edit `packages/schema/src/agents/agent-scopes.ts` for `narrowScopes`, `agent-keys.ts` for `identityId` on `CreateAgentKey` and `AgentKey`, `packages/schema/src/ids/prefixes.ts`, `packages/schema/src/api/avazal-api.ts` and `packages/schema/src/principal.ts`.
- [ ] Edit `packages/schema/src/public/me.ts` and `apps/server/src/public/handlers/workspace.ts` so `me.get` returns `identity`.
- [ ] Create `packages/db/src/schema/agents/identities.ts` and one migration.
- [ ] Create `packages/auth/src/agents/agent-identities.ts`, `agent-identity-rows.ts`, `agent-identity-sealing.ts` and `identity-refinement.ts`. Edit `packages/auth/src/membership/member-lifecycle.ts`.
- [ ] Create `apps/server/src/routes/agents/identities.ts`. Edit `apps/server/src/routes/agents/keys.ts`, `apps/server/src/public/mcp/mcp-handler.ts` and the server's layer wiring.
- [ ] Create `apps/web/src/components/settings/agents/` with the list and the identity dialog, and `apps/web/src/agents/identities-api.ts`. Edit `apps/web/src/components/settings/api-keys/create-key-dialog.tsx` for "Acts as".

**Build.**

- [ ] The schemas and the `agid` prefix. `Agent` gains `persona: Schema.optional(Persona)` and `identityId` becomes `AgentIdentityId`. Every type is `typeof X.Type`.
- [ ] Pure `narrowScopes(keyScopes, permissions)` beside `grants` returns `Option<AgentScopes>`, `None` when nothing is left, because `AgentScopes` needs one scope.
- [ ] `AgentIdentities`, a `Context.Tag` with `AgentIdentitiesLive`, offers `create`, `update`, `list`, `get` and `disable`, each scoped to the calling member, each an `Effect.fn` with its own span. Queries live in `agent-identity-rows.ts`, as keys do in `agent-key-rows.ts`. `updated_at` comes from `Clock`. Instructions and the webhook secret go through `sealedTable` with `orgScope`.
- [ ] `IdentityRefinementLive` provides `AgentRefinement`. `refine(member, agent)` returns `Option.some(agent)` when there is no `identityId`, which covers every OAuth agent. Otherwise it loads the identity once and returns `Option.none()` when the identity is missing, disabled, in another org, owned by another user, or narrows to nothing. Else it returns `Option.some({ ...agent, scopes, persona })`. The server provides it beside `AgentAuthenticationLive`.
- [ ] `/v1/agents/keys` create checks `identityId` with `AgentIdentities.get(member, id)`, then calls `AgentCredentials.create(member, input, { identityId })`. Identity code never touches the Better Auth tables.
- [ ] `me.get` returns `identity` with `id`, `name`, `handle`, `avatarUrl` and `instructions`, or null. `/mcp` appends the instructions to the `instructions` it already builds from `me.get`.
- [ ] `MemberLifecycle.gone` deletes a leaving member's identities.
- [ ] `AgentIdentitiesApi` at `/v1/agents/identities` (list, create, update, disable), wired in the four usual places with `.middleware(Authentication)`. Each handler calls one `AgentIdentities` method.
- [ ] Settings, Agents, Identities. A list, and a create and edit dialog with name, handle, avatar from presets or an https URL, instructions, permissions through the existing `ScopePicker` with the defaults above, reach and audience. Each row has "Create key", which opens the existing key dialog with "Acts as" filled in. It reuses the settings row, dialog and dropdown components.

**You see.**

- [ ] A new identity appears in Settings with the default permissions. A key created for it returns the identity and the narrowed scopes from `POST /v1/me.get`.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `narrowScopes` and `Handle`, and a property test that `refine` never returns a scope the key lacks, in `packages/schema/tests/` and `packages/auth/tests/`. Run `bun test packages/schema packages/auth`.
- [ ] An integration test that keys create rejects another member's identity, and that a leaving member's identities are deleted. Run `bun run test:integration`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open every Settings page and create a plain key at trunk and at head. Trunk lacks identities, so record that and gate the existing pages, the plain key, plus creating an identity at head. Save `id2-regression.png`. Pass when the existing pages and plain keys match and head lists the new identity.
- [ ] Lane 2. Create an identity named Claude with the defaults. Save `id2-create.png`. Pass when the row shows the name, handle, avatar and the permissions from the defaults table.
- [ ] Lane 3. Create a second identity with the same handle. Save `id2-dup-handle.png`. Pass when the dialog shows an inline error and no row is added.
- [ ] Lane 4. Paste instructions longer than 2,000 characters. Save `id2-instructions-cap.png`. Pass when the counter shows the overrun and Save is disabled.
- [ ] Lane 5. Click "Create key" on the identity row, then reload API keys. Save `id2-key.png`. Pass when the key showed once, and its row names the identity.
- [ ] Lane 6. Call `POST /v1/me.get` with the key. Save `id2-me.png`. Pass when it returns 200 with the identity, its instructions, and the default scopes.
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

- [ ] Edit `packages/chat-sync/src/services/writes/write-context.ts` and `packages/chat-sync/src/services/writes/chat-writes.ts`.
- [ ] Create `packages/db/src/schema/agents/threads.ts` and one migration. Create `packages/auth/src/agents/agent-threads.ts`.
- [ ] Edit `apps/server/src/public/handlers/chat.ts`.

**Build.**

- [ ] `WriteContext.inConversation` takes the `Member` its callers already pass. When `member.agent?.persona` is set it checks reach and returns the persona writer from ID-1, and otherwise it is unchanged. Every `ChatWrites` method goes through it, so posting, replying, editing and reacting all follow with no per-method code. A conversation outside reach fails `WriteNotFound`.
- [ ] `sentBy` accepts the persona's own `App` author for a persona writer, so `edit` on a message the identity didn't post still fails `Rejected`.
- [ ] `AgentThreads.join(identityId, conversationId, rootId)` writes an `agent_threads` row. The public `messages.send` handler calls it after `delegate` succeeds when the caller has an identity, with `threadRootId` or the new message's id. The dashboard path never sees it.
- [ ] No new operation. `messages.send`, `messages.edit` and `messages.react` keep their schemas and scopes, so MCP and the CLI change with no code.

**You see.**

- [ ] `POST /v1/messages.send` with an identity key posts in Slack as "Claude" with its avatar, and the same message shows as that persona in Avazal.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Writer choice and reach in `inConversation` as table tests with the fake Slack transport. Run `bun test packages/chat-sync`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Send, edit and react with a plain key and from the Avazal composer at trunk and at head. Save `id3-regression.png`. Pass when both still post as Charlie, on both sides.
- [ ] Lane 2. `messages.send` with the identity key to a public channel. Save `id3-post.png`. Pass when Slack shows the persona with the APP badge and Avazal shows the same message once.
- [ ] Lane 3. `messages.send` with `threadId` set. Save `id3-thread.png`. Pass when the reply sits in the thread in both places.
- [ ] Lane 4. `messages.edit` on the persona message. Save `id3-edit.png`. Pass when the edit shows in both places, and Appendix A question 2 records whether the persona is kept.
- [ ] Lane 5. `messages.edit` on a message Charlie wrote. Save `id3-edit-denied.png`. Pass when it returns `Rejected` and nothing changes.
- [ ] Lane 6. `messages.react` on any message. Save `id3-react.png`. Pass when the reaction shows from the Avazal app in Slack and in Avazal.
- [ ] Lane 7. Set reach to one channel, then post to another. Save `id3-reach.png`. Pass when it returns 404 `WriteNotFound`, and an `@claude` prompt from that channel creates nothing in ID-4.
- [ ] Lane 8. Post to a private channel without the bot. Save `id3-needs-invite.png`. Pass when it returns `Rejected` naming the channel, Charlie gets the invite notice, and the post works after he accepts.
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

- [ ] Create `packages/db/src/schema/agents/cursors.ts` and one migration.
- [ ] Create `packages/chat/src/domain/agents/prompt-of.ts` and `inbox-rules.ts`, `packages/chat/src/repositories/agents/agent-inbox-reads.ts` and `packages/chat/src/services/agent-inbox.ts`.
- [ ] Add `inbox.next` and `inbox.ack` to `packages/schema/src/public/agents.ts` and register it in `public-api.ts`. Create `apps/server/src/public/handlers/agents.ts`.
- [ ] Edit `packages/slack/src/auth/scopes.ts`, both manifests and the Slack ingest for `app_mention`, and the ephemeral answer in `packages/chat-sync/src/services/writes/`.

**Build.**

- [ ] Pure `promptOf(text, handles)` reads `@claude ...` and `@Avazal claude ...` and returns the handle and the prompt.
- [ ] Pure `inboxRules(identity, threads, messages)` returns the packets to build. It keeps prompts from the audience inside reach, and replies in the identity's threads. It never wakes on an `App` author. It sits beside `notice-rules.ts`.
- [ ] `AgentInbox`, a `Context.Tag` with `AgentInboxLive`, offers `next(member, identity, cursor, wait)` and `ack(identity, cursor)`. `next` lists events after the cursor with `ChatEvents.list`, reads them with `NoticeReads.messages` through the owner's viewers, applies `inboxRules`, and returns an `InboxPage`. With nothing pending it waits on `ChatHints.subscribe` for up to `wait`, 25 seconds at most, through `Effect.timeout`. The cursor is base64url JSON, encoded like `NoticeCursor`, and falls back to the stored `agent_cursors` row.
- [ ] `inbox.next` (scope `chat:read`) and `inbox.ack` (scope `chat:read`) are `rpc` operations whose handlers read the identity from `CurrentMember.agent` and call `AgentInbox`. A key with no identity gets `IdentityNotFound`.
- [ ] A denied or unknown handle gets a `chat.postEphemeral` answer once, from the ingest of that message.

**You see.**

- [ ] "@claude what's open?" in Slack shows up in `inbox.next`, and a `messages.send` reply lands in that Slack thread.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `promptOf` and `inboxRules`, including app authors, audience, reach and duplicate events. Run `bun test packages/chat`.
- [ ] A `TestClock` test that `next` returns after `wait` with an empty page, and an integration test that a page acked once never comes back. Run `bun test packages/chat` and `bun run test:integration`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the notices flow and a Slack mention of Charlie at trunk and at head. Trunk lacks the inbox, so record that and gate notices plus a prompt packet at head. Save `id4-regression.png`. Pass when notices match and head returns the packet.
- [ ] Lane 2. Write "@claude summarise this" in a Slack thread. Save `id4-prompt.png`. Pass when `inbox.next` returns a `Prompt` packet with the root and the thread, the trigger last.
- [ ] Lane 3. Write "@Avazal claude summarise this". Save `id4-app-mention.png`. Pass when it creates the same kind of packet.
- [ ] Lane 4. Reply with `messages.send` and ack. Save `id4-inline.png`. Pass when the reply is inline in the Slack thread and in Avazal.
- [ ] Lane 5. Reply in that thread without a mention. Save `id4-followup.png`. Pass when a `Reply` packet arrives with only the messages after the acked cursor.
- [ ] Lane 6. Prompt from Avazal's composer. Save `id4-avazal-prompt.png`. Pass when it creates the same packet.
- [ ] Lane 7. As Jim Bob, prompt an owner-audience identity. Save `id4-denied.png`. Pass when Jim gets an ephemeral listing the identities he can prompt and `inbox.next` returns nothing.
- [ ] Lane 8. Prompt an unknown handle. Save `id4-unknown.png`. Pass when the ephemeral lists the known handles.
- [ ] Lane 9. Call `inbox.next` twice without acking, then ack and call again. Save `id4-ack.png`. Pass when the first two calls return the same packet and the third returns none.
- [ ] Lane 10. Write in a thread with two personas. Save `id4-no-loop.png`. Pass when neither persona's posts create a packet.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 `ChatIngest.receive` time per Slack event at trunk and at head, plus p95 from a prompt event to a waiting `inbox.next` returning at head. The inbox adds no work to ingest, so the first number is the guard against that changing.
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

- [ ] Move `signBody` and `isValidSignature` from `packages/slack/src/auth/signature.ts` to `packages/crypto/src/signing/request-signature.ts`, and point Slack at them.
- [ ] Add `AgentDeliver` to `packages/chat/src/domain/jobs.ts`. Create `packages/chat-sync/src/services/agents/agent-dispatch.ts` and `agent-deliver.ts`, and add them to `apps/server/src/worker/worker-live.ts`.
- [ ] Add `setThreadStatus` to `packages/chat/src/ports/chat-provider.ts`, the Slack provider, the sandbox provider and the Slack fake.
- [ ] Add `status.set` to `packages/schema/src/public/agents.ts` and its handler. Edit the identity dialog for the webhook URL and secret.

**Build.**

- [ ] `AgentDispatch` is a `Layer.scopedDiscard` in the worker. For orgs with webhook identities it listens on `ChatHints`, calls `AgentInbox.next` with no wait, and enqueues one `AgentDeliver` per page with `deduplicationId` set from the identity and the page cursor, so several workers send once.
- [ ] The `AgentDeliver` handler posts the page to `webhook_url`, signed with the shared `signBody` in `x-avazal-signature` and `x-avazal-request-timestamp`. It retries with `Schedule.exponential` capped by `Schedule.recurs`. After the last retry it pauses the webhook and notifies the owner. The bot acks the cursor in the body with `inbox.ack`.
- [ ] `status.set` takes `conversationId`, `threadRootId` and `text`. Scope `chat:write`. It goes through `WriteContext.inConversation`, so reach and the bot token apply, calls `setThreadStatus`, and publishes `AgentStatus` with the persona's name as `displayName`. A persona post clears it.
- [ ] The dialog sets the webhook URL and shows the secret once.

**You see.**

- [ ] A local echo server receives a signed page for a Slack prompt, sets a status, and replies. The Slack thread shows the status and then the reply.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] A signature round trip and a stale timestamp rejection, and Slack's existing signature tests still pass. Run `bun test packages/crypto packages/slack`.
- [ ] The retry and pause schedule with `TestClock`, and one enqueue for two dispatchers on the same page. Run `bun test packages/chat-sync`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the existing agent status flow from `agent-thinking-status.md` at trunk and at head. Trunk lacks webhooks, so record that and gate the status flow plus a webhook delivery at head. Save `id5-regression.png`. Pass when the status renders the same on both sides and head delivers the packet.
- [ ] Lane 2. Point the webhook at the echo server and prompt from Slack. Save `id5-webhook.png`. Pass when the echo log shows a verified signature and the page.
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

- [ ] Edit `apps/cli/src/main.ts` and `apps/cli/src/args.ts` for `listen` and `mcp --channel`, and create `apps/cli/src/channel.ts`.
- [ ] Create `.agents/skills/avazal-agent/SKILL.md`.

**Build.**

- [ ] `avazal listen` loops `inbox.next` and prints packets as JSON lines. `avazal me.get`, `avazal messages.send` and `avazal inbox.ack` already come from the catalog. A key with no identity gets `IdentityNotFound` with a pointer to Settings.
- [ ] `avazal mcp --channel` runs a local stdio MCP server. It declares the `claude/channel` capability, emits `notifications/claude/channel` for each packet from `inbox.next`, and exposes a `reply` tool that calls `messages.send` on the packet's thread and then `inbox.ack`. The identity's instructions go in `instructions`. Plain `avazal mcp` still prints the remote `/mcp` config.
- [ ] The skill shows both paths. Point Claude Code at the desktop app's local server from ID-7, or create a key in Settings and run `avazal mcp --channel`, with `avazal listen` as the fallback when channels are off.

**You see.**

- [ ] Claude Code, run with `--dangerously-load-development-channels`, receives a Slack prompt and its reply lands in the same thread.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] The channel notification shape against the MCP SDK types, and the `reply` tool's ack. Run `bun test apps/cli`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run `avazal ops`, `avazal me.get` and `avazal mcp` at trunk and at head. Trunk lacks `listen` and the channel, so record that and gate the existing commands plus `avazal listen` at head. Save `id6-regression.png`. Pass when the existing commands print the same output and head prints a packet.
- [ ] Lane 2. With the identity key from ID-2, run `avazal me.get`. Save `id6-me.png`. Pass when it prints the identity and its scopes.
- [ ] Lane 3. Run `avazal listen` with a plain key. Save `id6-no-identity.png`. Pass when it exits with `IdentityNotFound` and the Settings pointer.
- [ ] Lane 4. Run `avazal listen` and prompt from Slack. Save `id6-listen.png`. Pass when one JSON line with the packet prints.
- [ ] Lane 5. Start Claude Code with the channel and prompt from Slack. Save `id6-claude-channel.png`. Pass when the session shows the channel event with the thread.
- [ ] Lane 6. Claude Code answers through the `reply` tool. Save `id6-claude-reply.png`. Pass when the reply is inline in the Slack thread and the cursor is acked.
- [ ] Lane 7. Prompt from two threads into one Claude Code session. Save `id6-two-threads.png`. Pass when each reply lands in its own thread.
- [ ] Lane 8. Start Claude Code without the development flag. Save `id6-no-flag.png`. Pass when the CLI prints the `avazal listen` fallback and does not crash.
- [ ] Lane 9. Disable the identity while `avazal listen` runs. Save `id6-disabled.png`. Pass when listen exits with a clear auth message.
- [ ] Lane 10. A fresh Claude Code follows `.agents/skills/avazal-agent/SKILL.md` from scratch. Save `id6-skill.png`. Pass when it connects with a Settings key and answers a Slack prompt in the thread.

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

## Use Avazal from the desktop app with no key (ID-7)

**Depends on.** ID-6.

**Files.**

- [ ] Create `apps/desktop/src/main/mcp/local-mcp.ts`, `local-mcp-guard.ts`, `local-mcp-clients.ts` and `local-mcp-keys.ts`, and start them from `apps/desktop/src/main/index.ts`.
- [ ] Edit `packages/schema/src/desktop/bridge.ts` for `LOCAL_MCP_PORT`, and `packages/schema/src/desktop/desktop.ts` for the `localMcp`, `setLocalMcp` and `answerIdentityPick` invokes and the `identityPick` event.
- [ ] Create `packages/auth/src/agents/identity-pick.ts` and its test. Edit `packages/auth/src/agents/agent-identities.ts`, `packages/schema/src/agents/identity.ts` and `apps/server/src/routes/agents/identities.ts`.
- [ ] Edit `packages/db/src/schema/auth/member-settings.ts` for `agent_choices`, with a generated migration.
- [ ] Create `apps/web/src/components/settings/agents/local-mcp-section.tsx` and `identity-pick-dialog.tsx`, shown only when the desktop bridge is present.

**Build.**

- [ ] `local-mcp.ts` listens on `127.0.0.1:LOCAL_MCP_PORT` only, a fixed port like Paper's, so a saved Claude Code config keeps working. There is one URL, `/mcp`, and `/mcp/<handle>` stays as an explicit override. It is a plain proxy. It forwards the body to the remote `/mcp` with `net.fetch`, adds the picked identity's `x-api-key`, and streams the answer back. All MCP behaviour stays in `apps/server`, so tools, scopes and errors are the same as the hosted server.
- [ ] Pure `local-mcp-guard.ts` rejects any request whose `Host` is not `127.0.0.1` or `localhost` on that port, or that carries an `Origin` header, so a web page can't reach it through DNS rebinding.
- [ ] `local-mcp-clients.ts` reads `params.clientInfo.name` from the `initialize` request, for example `claude-code`, and answers with a proxy-local `Mcp-Session-Id`. Later requests carry that header, so the proxy knows the client, and it strips the header before forwarding. The remote `/mcp` stays stateless. A client that drops the header is treated as `unknown`.
- [ ] Pure `pickIdentity(identities, choices, usage, client, handle)` in `identity-pick.ts` returns `Use`, `Create` or `Ask`. Rules, first match wins.
  - An explicit handle uses that identity, or fails `IdentityNotFound`.
  - The choice remembered for this client uses that identity while it is enabled and owned.
  - Exactly one enabled identity uses it.
  - No identities creates one with a clean name from the client, "Claude" for `claude-code`, "Codex" for `codex`, "Cursor" for `cursor`, and otherwise the client's `title` or `name`. It gets the default permissions and a preset avatar.
  - The identity the member's agents used most in the last 30 days, from `agent_threads`, is used when it has at least twice the threads of the next one.
  - Anything else asks, with that most-used identity preselected.
  - `Use` and `Create` remember the choice for the client, so a client is asked at most once.
- [ ] `AgentIdentities.pick(member, { client, handle })` runs the rule against one read of the member's identities, `agent_choices` and `agent_threads` counts. It creates the identity for `Create`, and turns a taken name into `Ask` with the name prefilled. `AgentIdentities.remember(member, client, identityId)` writes `agent_choices`. Both are `Effect.fn` spans. `POST /v1/agents/identities/pick` and `/remember` are thin session routes beside the identity CRUD.
- [ ] On `Ask`, the desktop focuses its window and sends `identityPick`. The renderer opens `identity-pick-dialog.tsx`, which reads "Claude Code wants to post in Avazal. Post as", with the choices, "New identity" and "Remember for Claude Code" checked by default. The proxied request waits under `Effect.timeout` of 60 seconds. On timeout the client gets a JSON-RPC error saying to choose an identity in Avazal, and the dialog stays open.
- [ ] `local-mcp-keys.ts` mints one key per picked identity the first time it is used, through `/v1/agents/keys` with the desktop's session cookie from `apiHeaders`, named "Avazal desktop" with the identity set. Keys are stored with `safeStorage` in the user data directory. A 401 never mints a new key on its own. Settings shows "Reconnect" instead.
- [ ] Settings, Agents, "Use from this computer". Off by default. A switch, one copy button for `claude mcp add --transport http avazal http://127.0.0.1:<port>/mcp`, and one row per client seen, "Claude Code posts as Claude", with "Change". A busy port shows an inline error.
- [ ] Signing out or leaving the org stops the server and revokes and deletes its stored keys. Remembered choices stay, since they live with the member.

**You see.**

- [ ] With the desktop app signed in and the switch on, Charlie runs the copied `claude mcp add` once and asks Claude Code to post in `#avazal-test`. An identity named "Claude" appears in Settings, the message shows as "Claude" in Slack and Avazal, and Charlie never sees a key or a question. A second Claude Code session posts as Claude with no question.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Table tests for `pickIdentity`, one row per rule, plus a disabled remembered identity, a foreign one, a tie in usage and a taken name. Run `bun test packages/auth`.
- [ ] Table tests for the guard and the client session map, covering hosts, ports, an `Origin` header, an unknown handle and a dropped session header. Key storage round trip with a fake `safeStorage`, and no re-mint after a 401. Run `bun test apps/desktop`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `grok-4.7-xhigh-fast` at the PR head, per the boot recipe. Desktop lanes run in a separate desktop VM, never on Charlie's working desktop.

- [ ] Lane 1. Regression lane against trunk. Sign in to the desktop app, open chat and Settings at trunk and at head. Trunk lacks the local server, so record that and gate sign-in, chat and Settings plus a local MCP call at head. Save `id7-regression.png`. Pass when sign-in, chat and Settings match and head answers `tools/list` on the local port.
- [ ] Lane 2. With no identities, turn the switch on, add the server to Claude Code and ask it to post in `#avazal-test`. Save `id7-first-use.png`. Pass when "Claude" is created with the defaults, posts once in Slack and Avazal, and no dialog opens.
- [ ] Lane 3. Start a second Claude Code session and post again. Save `id7-remembered.png`. Pass when it posts as Claude with no dialog and no new identity or key.
- [ ] Lane 4. Give the member two identities with no usage and no remembered choice, then post from Claude Code. Save `id7-ask.png`. Pass when the dialog opens once, the pick posts, and the next post asks nothing.
- [ ] Lane 5. Change Claude Code's identity in Settings and post. Save `id7-change.png`. Pass when the next post uses the new persona with no dialog.
- [ ] Lane 6. Have Jim Bob own "Claude", then post from Charlie's Claude Code with no identities. Save `id7-name-taken.png`. Pass when the dialog asks for a name with "Claude" prefilled and no identity is created until Charlie answers.
- [ ] Lane 7. Connect Codex as a second client. Save `id7-two-clients.png`. Pass when Codex gets its own "Codex" identity and Claude Code keeps Claude.
- [ ] Lane 8. Send a request from a browser page to the local port. Save `id7-origin.png`. Pass when it gets 403 and nothing reaches the API.
- [ ] Lane 9. Revoke the desktop key in Settings and call a tool. Save `id7-revoked.png`. Pass when Claude Code gets 401, Settings shows "Reconnect", and no new key appears until Charlie clicks it.
- [ ] Lane 10. Sign out of the desktop app. Save `id7-signout.png`. Pass when the port stops answering and the desktop keys are revoked.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. p95 time for a `tools/call` of `me.get` through the local port with a remembered choice, and straight to the remote `/mcp` with the same key.
- [ ] Probe. Send 100 calls each way, interleaved, at head.
- [ ] Baseline. Record the direct p95 first.
- [ ] Rule. Fail if the local p95 is more than 20 milliseconds above direct.

**Review gate.** The operator reviews before merge.

- [ ] Copy the lane 2, 4 and 8 screenshots into `docs/plans/media/agent-identities/id7-review-<slug>.png`.
- [ ] Record a 30 to 60 second video on a desktop VM of the first post from Claude Code creating "Claude" with no question, then the one-time dialog with two identities. Save it as `docs/plans/media/agent-identities/id7-review.mp4`.
- [ ] Post the screenshots and the video in chat for Charlie, the operator. Stop at stack-ready. Wait for his click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The root appends ID-7 to the `feat/agent-identities` stack, and Charlie lands it bottom-up.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Charlie can create an identity for Claude Code and one for his Grok bot, prompt both from Slack, and see their replies inline in both Slack and Avazal.
- [ ] A local Claude Code posts as its identity through the desktop app with no key on Charlie's side.
- [ ] Reply to Charlie with the report `autopilot-stack.md` names, the stack root and tip, and a verdict line per PR.

## Appendix A. Prototype evidence

No prototype has run yet. Each question below stays unproven, and the live lane named after it records the answer with its screenshot and SHA before that PR is stack-ready.

1. Does `assistant.threads.setStatus` from the bot show the persona's name, or "Avazal"? `agent-thinking-status.md` measured that `username` and `icon_emoji` overrides reach the status frame, but it didn't check how Slack draws them. ID-5.
2. Does `chat.update` on a persona message keep its `username` and icon? ID-3.
3. Does Slack's composer leave a plain `@claude` alone when no member has that name? ID-4.
4. Can a non-admin install the bot? Our `identifyBot` requires an admin or owner because Slack Connect needs one. A bot-only install may not. ID-1.
5. Do Slack's streaming methods (`chat.startStream`) accept persona overrides? This is for a later streaming reply, not v1.
6. Does Claude Code accept `claude/channel` notifications from an HTTP MCP server, not only stdio? If it does, the desktop server could push prompts too, and `avazal mcp --channel` becomes the fallback. ID-7 records the answer, and v1 does not depend on it.
7. Does Claude Code send `clientInfo.name` as `claude-code` and echo `Mcp-Session-Id` over HTTP, as the MCP spec requires? The picker keys on it. ID-7 lane 3 confirms it.

## Appendix B. Alternatives rejected

- **Posting as the owner with their user token.** It would look like Charlie wrote it.
- **One Slack app per persona through `apps.manifest.create`.** That would give real @-mentions, DMs and presence. The cost is an admin approval, a token and a Marketplace review for every persona. It could come later if mentions matter more than setup.
- **Agent-only messaging operations.** `messages.send` already reaches `ChatWrites` with the agent on `CurrentMember`. A second set would drift from it.
- **One key per identity, or identity fields on the key.** One identity runs on many machines. Keys stay Better Auth rows that point at the identity.
- **Identity permissions in their own format.** `AgentScopes` and `ScopePicker` already exist, so a second format would mean a second picker and a converter.
- **An SSE stream for the inbox.** The public API is POST RPC and `/mcp` is stateless, so a long-poll `inbox.next` serves HTTP, MCP and the CLI with one operation.
- **Push through the remote `/mcp`.** Stateless Streamable HTTP has no stream to push on. The local `avazal mcp --channel` turns `inbox.next` into channel events instead.
- **A stored inbox table fed from ingest.** Writes reach the mirror through more than a dozen `ChatStore.apply` call sites, so a hook would miss some or touch all. Reading the event log, as `Notices` does, sees every path and copies nothing.
- **Copying message content into the inbox.** That would duplicate sealed content and break crypto-shredding.
- **A `packages/agents` package.** Every piece has a natural home beside the code it extends, and a new package adds wiring for no new boundary.
- **A key that creates its own identity (`identities.claim`).** The desktop app covers local setup with no key at all, so this would only add a way for a leaked key to create an identity.
- **Cookie auth on the public API for local use.** Every local process would act as the full member with no scopes. A minted key keeps scopes, audit and revoke.
- **An MCP server inside the desktop app.** A second copy of the tools would drift from `apps/server`. A proxy keeps one.
- **A second identity lookup in `ChatWrites`.** The refinement already loaded the identity, so it puts the persona on the principal.
- **The Slack agent split view (`assistant:write`).** It allows one agent per app, so personas can't each have one. Later, the Avazal app itself could be the entry point and route to personas.
- **Native Avazal channels.** None exist. `ChatProviderId` is `slack`, `teams` or `sandbox`, and Slack stays the source of truth.

## Appendix C. Risks

- **Slack policy.** Slack asks that `chat:write.customize` be used only in response to a user's action and be clearly signposted. Every identity is created by its owner or by the owner's own desktop app, and the APP badge always shows. Names stay clean, for example "Claude". Names are unique per org, and Avazal's hover card and Settings name the owner. ID-1.
- **Prompt injection.** Anyone in a channel can write to an agent's thread. Only the audience wakes it, and packets mark each message's author. ID-4.
- **Rate limits.** `chat.postMessage` allows about one message per second per channel. The existing transport tiers handle it, and Better Auth's key rate limit caps each key. ID-3.
- **Avatars must be public URLs.** v1 offers presets served from `apps/web/public` plus any https URL. Uploads come later. ID-2.
- **Claude Code channels are a research preview.** Custom channels need a development flag, and Team and Enterprise orgs must enable them. `avazal listen` and inbox polling work without them. ID-6.
- **Anything on the machine can reach the local port.** That is also true of Paper's. The server is off by default, binds to `127.0.0.1` only, refuses browser origins, and each path is capped by its identity's permissions and reach. ID-7.
- **Agent access still moving.** Cursors and the fuller MCP server are unpushed on the #229 branch. ID-4's `inbox.next` takes the cursor shape that lands there, and ID-2 rebases onto whatever `me.get` and `mcp-handler.ts` look like when #229 merges. ID-2 and ID-4.
- **At-least-once delivery.** Two consumers of one identity can see the same page before either acks. Packets name their thread, and the `reply` tool and the sample webhook verifier both ack, so a duplicate answer needs two live consumers on one identity. ID-4.

## Appendix D. Links and reading list

- `docs/plans/agent-access.md`, https://github.com/charlietlamb/avazal/pull/225, and the first slice, https://github.com/charlietlamb/avazal/pull/229, for `Agent`, `AgentScopes`, `grants`, `AgentCredentials`, `AgentRefinement`, `PublicApi`, `/mcp` and `apps/cli`.
- `docs/plans/access.md`, the Agents section, for capping an agent at its member.
- `docs/plans/agent-thinking-status.md` for how agent status reaches Avazal.
- `docs/plans/company-brain.md` for the agent inbox and the pull-not-push context model.
- Slack `chat.postMessage` and `chat:write.customize`, https://docs.slack.dev/reference/methods/chat.postMessage
- Slack `app_mention`, https://docs.slack.dev/reference/events/app_mention
- Better Auth API key plugin, https://www.better-auth.com/docs/plugins/api-key
- Claude Code channels, https://code.claude.com/docs/en/channels and https://code.claude.com/docs/en/channels-reference
