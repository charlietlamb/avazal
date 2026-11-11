# Agent identities plan

Anyone in an org can give an agent its own name, avatar, persona and permissions. That agent can be a local Claude Code session, a Grok bot, or anything that speaks HTTP or MCP. It then reads and posts in any Slack channel its owner can reach. Messages go straight to Slack through the one Avazal app, so Slack and Avazal show the same thread. People prompt an agent from Slack or from Avazal by writing `@claude` or `@Avazal claude`, and the agent answers in that thread. The rule the program enforces is that an identity never reaches further than its owner. The PRs land in order as ID-1 to ID-6.

This plan builds on `docs/plans/agent-access.md`, which owns API keys, the `Agent` principal, the MCP server and the CLI. Nothing here redefines them.

## How to read this

Same conventions as `docs/plans/sending-health.md`. One box is one unit of work and names the evidence that checks it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. A PR is verified only when its unit, live, and perf boxes are all checked. Services, schema, errors and the HTTP API follow the `effect`, `effect-composition` and `code-standards` skills. Web work follows `charlie`, `design-system` and `no-layout-shift`.

## Decisions

Charlie, 2026-11-11.

- Anyone can create an identity. It belongs to them, and it can never reach further than they can.
- Every identity has its own permissions, with the defaults below.
- Prompting an agent from Slack is part of this iteration. The reply lands in the same Slack thread, so the conversation stays inline.
- Keep it DRY. Use Better Auth where it fits, and Effect at the core.

Design choices this plan makes.

- **One Slack app, many personas.** Agents post with the Avazal bot token and set `username` and `icon_url` per message. Both manifests already grant `chat:write` and `chat:write.customize` to the bot (`infra/slack/manifest.prod.yml`). Slack shows the persona's name and avatar with an APP badge.
- **An identity is a row, and keys point at it.** `agent_identities` holds the persona. Better Auth `@better-auth/api-key` keys carry `identityId` in their metadata, as `agent-access.md` specifies. One identity holds many keys, for example a laptop, CI and a Grok host. Revoking a key leaves the identity. Disabling the identity stops every key.
- **Permissions have one source.** The effective scopes are the owner's role, intersected with the key's `permissions`, intersected with the identity's `permissions`. The scope names come from `agent-access.md`. This plan adds only the reach and audience settings. The `Agent` resolver checks all of it in one place.
- **No new messaging API.** An `Agent` principal with an identity calls the same `/v1/chat/*` endpoints and MCP tools as everyone else. `WriteContext` picks the bot session and the persona when the principal has an identity. Reads use the owner's viewer.
- **Persona rendering needs no new column.** `messageAuthor` in `packages/slack/src/mapping/messages/author.ts` already turns `username` and `icons` into an `App` author. The mirror shows the persona's name and avatar as soon as the message syncs.
- **The inbox stores pointers, not content.** An item names a message. Its content is read at delivery through the owner's access. Grants, membership changes and crypto-shredding all apply, and nothing is copied.
- **The inbox reuses the notices shape.** `ChatHints` `Changed` triggers it, as it triggers `Notices` in `packages/chat/src/services/notices.ts`. Its rules are pure and sit beside `notice-rules.ts`. Its cursor works like `notice-cursor.ts`.
- **Agents are woken by push where they can take it.** Live processes get an SSE stream. Hosted bots get a signed webhook. Claude Code gets a channel through the CLI's MCP server.

### Default permissions

Scope names follow `agent-access.md`. Each row is a toggle on the identity.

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
   Authentication -> Agent { sponsor, identity, scopes }   ChatIngest (user events, app_mention)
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

- **The persona is the standing prompt.** The MCP server returns it in the `initialize` result's `instructions`. `GET /v1/agents/me` returns it for HTTP agents. It is capped at 2,000 characters, so an agent can't grow it into a second memory.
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

- [ ] One owner builds the stack in order on `feat/agent-identities`, one PR per section. ID-2 waits for the `Agent` principal and key minting from `agent-access.md`.
- [ ] Run `bun run check`, `typecheck`, `knip`, `test` and `test:integration` before every push, with hooks on.
- [ ] Hermetic work runs on the Slack fake in `packages/fakes`. Real Slack checks use `bun run test:real-slack <spec>` and `bun run test:contract` in the test workspace.
- [ ] UI goes into the app with existing tokens and components, previewed on a `/dev` route in light and dark.
- [ ] No `//` comments. No AI attribution in commits or PR bodies.
- [ ] Merge each PR as soon as it is green.

## Post as a persona with the bot token (ID-1)

**Depends on.** None.

- [ ] Rename `CONNECT_BOT_SCOPES` to `BOT_SCOPES` in `packages/slack/src/auth/scopes.ts` and add `chat:write`, `chat:write.customize`, `channels:join` and `app_mentions.read`. Add `app_mention` to `bot_events` in both manifests. Evidence, `packages/slack/tests/manifest.test.ts` gains a bot scope assertion.
- [ ] Settings shows "Install the Avazal bot" for a workspace with no `chat_bot_grants` row, and "Reinstall" for a grant that is missing the new scopes. Evidence, screenshots light and dark.
- [ ] `SendRequest` in `packages/chat/src/ports/chat-provider-types.ts` gains `persona?: { name, iconUrl }`. Slack's `send` maps it to `username` and `icon_url`. The sandbox provider and the Slack fake honour it, and the fake rejects it for a token without `chat:write.customize`.
- [ ] `ChatTokens` gains `botToken(workspaceId)` from `ChatBotGrants`. `WriteContext` gains `asBot(viewer, persona)`, which returns a `ConversationWriter` whose session posts with the bot token.
- [ ] `sentBy` in `chat-writes.ts` accepts an `App` author whose `appId` is the Avazal app's id, as well as the viewer's own `Member` author.
- [ ] **Verify, unit.** Table tests for persona `messageParams`. Run `bun test packages/slack`.
- [ ] **Verify, live.** A contract test posts as "Claude (Charlie)" with an icon in the test workspace, reads the message back, and asserts `username`, `icons` and `bot_id`. Run `bun run test:contract`.
- [ ] **Verify, perf.** No hot path changes. Record "not applicable" in the PR.

## Identities and their permissions (ID-2)

**Depends on.** ID-1, plus the `Agent` principal and key minting from `agent-access.md`.

- [ ] Schema in `packages/schema/src/agents/identity.ts`, the `agid` prefix in `packages/schema/src/ids/prefixes.ts`, the `agent_identities` table and one migration.
- [ ] `AgentIdentities` service in `packages/agents/src/identities/` (a `Context.Tag` with a `Live` layer), with `create`, `update`, `list`, `get`, `disable` and `mintKey`. `mintKey` calls the key service from `agent-access.md` with `identityId` in the metadata. It never touches the Better Auth tables directly.
- [ ] Pure `effectiveScopes(role, keyPermissions, identity)` with table tests. A disabled identity resolves to `Unauthorized`.
- [ ] `MemberLifecycle` deletes the leaving member's identities. Evidence, an integration test.
- [ ] `AgentIdentitiesApi` group at `/v1/agents/identities` (list, create, update, disable, and `POST /:id/keys`) in the four usual places, with `.middleware(Authentication)`.
- [ ] Settings, Agents, Identities. A list, a create and edit dialog (name, handle, avatar from presets or an https URL, persona, permissions with the defaults above), and a key that is shown once. It reuses the settings row, dialog and dropdown components.
- [ ] **Verify, unit.** `effectiveScopes` and handle validation table tests.
- [ ] **Verify, live.** On the hermetic stack, create an identity in the UI, mint a key, call `GET /v1/agents/me` with it, disable the identity, and see a 401. Screenshots light and dark.
- [ ] **Verify, perf.** The resolver adds at most one indexed lookup per request. Show the query plan in the PR.

## Agents read and post through the existing chat API (ID-3)

**Depends on.** ID-2.

- [ ] `WriteContext.asIdentity(agent, conversationId)` resolves the owner's `ConversationViewer`, checks `canReach(identity, conversation)`, and returns `asBot(viewer, identity.persona)`. `ChatWrites.send`, `edit`, `react` and `delete` call it when the principal is an `Agent` with an identity. Nothing else in `ChatWrites` changes.
- [ ] Pure `canReach` with table tests for owner reach, channel lists, archived channels and channels the owner has left.
- [ ] The first post in a public channel joins it. A private channel fails with `NeedsInvite`, which maps to a 409 with copy in `chat-errors.ts`, and the owner gets a notice with the invite action.
- [ ] A post creates or updates the `agent_threads` row for its thread root.
- [ ] **Verify, unit.** `canReach` tables. The `asIdentity` path on the Slack fake.
- [ ] **Verify, live.** A real Slack spec posts in a test channel with an `avz_` key. Slack shows "Claude (Charlie)" with the APP badge, and Avazal's mirror shows the same name and avatar. Screenshots of both.
- [ ] **Verify, perf.** Median latency from the request to the mirrored message on the hermetic stack, against a person's send on the same stack. Fails if it is more than 20 percent slower.

## Inbox and prompting from Slack (ID-4)

**Depends on.** ID-3.

- [ ] The `agent_inbox` table and migration.
- [ ] Pure `inboxItems(changes, identities, threads)` beside `notice-rules.ts`. It returns `Reply` items for thread rows and `Prompt` items from `promptOf`. It ignores App authors and senders outside the audience.
- [ ] `AgentInbox` service subscribes to `ChatHints` `Changed` the way `Notices` does, and inserts items idempotently on (`identity_id`, `message_id`).
- [ ] `app_mention` events go through the existing `ChatIngest.receive` and the same rules. Denied or unknown handles get an ephemeral reply.
- [ ] `AgentInboxApi`. `GET /v1/agents/inbox/next` long-polls up to 30 seconds and leases an item for 5 minutes. `POST /v1/agents/inbox/:id/ack` acks it and moves the thread cursor. `GET /v1/agents/inbox/stream` is SSE and reuses the existing realtime stream helper.
- [ ] The packet builder reads through the existing thread read with the owner's viewer.
- [ ] **Verify, unit.** Rule tables for own messages, persona messages, duplicate events, audience denial, both prompt forms and unknown handles.
- [ ] **Verify, live.** In the real Slack test workspace, Jim Bob writes `@claude hi` in a channel. The item arrives on the stream, the agent replies in the thread, a second reply from Jim creates a `Reply` item, and acking advances the cursor.
- [ ] **Verify, perf.** p95 from the Slack event reaching ingest to the item on the SSE stream, on the hermetic stack. Fails above 2 seconds.

## Wake hosted bots and show working status (ID-5)

**Depends on.** ID-4.

- [ ] A webhook delivery job on `packages/jobs` posts each packet to `webhook_url`. It signs a timestamp and the body with HMAC SHA-256 in `x-avazal-signature`, the same scheme as `packages/slack/src/auth/signature.ts`. It retries with backoff, and after repeated failures it pauses the webhook and notifies the owner.
- [ ] `POST /v1/agents/status` calls `assistant.threads.setStatus` with the bot token and publishes `AgentStatus`. A persona post clears it.
- [ ] **Verify, unit.** Signature round trip, and the retry schedule with `TestClock`.
- [ ] **Verify, live.** A local echo server receives a packet, verifies the signature and replies through the API. The Slack thread shows the status and then the reply. Screenshots.
- [ ] **Verify, perf.** Delivery adds no work to ingest. Show in the PR that the job runs off the request path.

## CLI and Claude Code channel (ID-6)

**Depends on.** ID-5, plus the CLI from `agent-access.md`.

- [ ] `avazal identity create`, `avazal identity key`, and `avazal listen`, which prints packets as JSON lines.
- [ ] `avazal mcp --channel` declares the `claude/channel` capability, emits `notifications/claude/channel` for each packet, and exposes a `reply` tool that posts to the packet's thread and acks it. The persona goes in `instructions`.
- [ ] A repo skill, `.agents/skills/avazal-agent/SKILL.md`, explains how to set up an identity for Claude Code.
- [ ] **Verify, unit.** The channel notification shape against the MCP SDK types.
- [ ] **Verify, live.** Claude Code, run with `--dangerously-load-development-channels` against the local stack, gets a Slack prompt and replies in the thread. Record a short video.
- [ ] **Verify, perf.** Not applicable. Record it in the PR.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Charlie can create an identity for Claude Code and one for his Grok bot, prompt both from Slack, and see their replies inline in both Slack and Avazal.

## Appendix A. Questions to settle by prototype

These are unproven. Each one gets a probe in the test workspace before the PR that depends on it.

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

- `docs/plans/agent-access.md` for keys, the `Agent` principal, MCP and the CLI.
- `docs/plans/access.md`, the Agents section, for capping an agent at its member.
- `docs/plans/agent-thinking-status.md` for how agent status reaches Avazal.
- `docs/plans/company-brain.md` for the agent inbox and the pull-not-push context model.
- Slack `chat.postMessage` and `chat:write.customize`, https://docs.slack.dev/reference/methods/chat.postMessage
- Slack `app_mention`, https://docs.slack.dev/reference/events/app_mention
- Better Auth API key plugin, https://www.better-auth.com/docs/plugins/api-key
- Claude Code channels, https://code.claude.com/docs/en/channels and https://code.claude.com/docs/en/channels-reference
