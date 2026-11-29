# Agent identities: one name and face per agent, in Slack and Avazal

Status: I0 recorded (live Slack unproven, see below), I1 to I3 built on 2026-11-29. I4 and I5 are open. The plan was written 2026-11-29. This replaces the earlier ID-1 to ID-7 autopilot plan in this file. Most of ID-1, ID-2, ID-4 and ID-7 shipped, so the section "What Avazal has today" records what is built and every phase below starts from it. The connections, harnesses and run model stay in [cloud-sessions.md](cloud-sessions.md). API keys, `AgentAuthentication`, `PublicApi`, `/mcp` and `apps/cli` stay in [agent-access.md](agent-access.md).

## Goal

Any member can give an agent its own name and avatar. That agent can be a coding agent run (Claude, Codex, Cursor, Devin, Capy, Hoplite), a local Claude Code connected through the desktop app, or a bot holding an `avz_` key. When it posts in Slack it shows that name and avatar, and Avazal shows the same. People reach it by writing `@claude`, `@Avazal claude …`, replying in its thread or sending it a DM, and the message goes to that identity and to no other. An identity can never reach further than the member who owns it.

## What others do (checked 2026-11-29)

| Product | How an agent gets its own face in Slack | How people reach it | Limits they accept |
| --- | --- | --- | --- |
| **Capy** Captains | One Capy Slack app. Capy requests `chat:write.customize` to "show which Captain or Capy user a message comes from" ([Slack integration](https://docs.capy.ai/integrations/slack)). A Captain has a name, face and alias set by its owner ([Captains](https://docs.capy.ai/captains)), and its Slack posts show as e.g. "Mobile APP" ([feature page](https://capy.ai/features/captains)) | `@Capy captain=Mobile …`, matched on a name prefix, a whole word, the thread code or an alias, with a picker when several match. Replies in a Capy thread sync to it. DMs reach Capy, and since 0.10.0 Capy can DM you and read your replies ([0.10.0](https://capy.ai/changelog/0.10.0)) | A Captain answers in the Capy app, not in Slack: Slack gets "Sent to Mobile" and an Open button. A private Captain takes `captain=` only in a DM with Capy. "A Captain always acts as its owner, whoever messages it." "Read Slack as you" is read-only, and Capy "never posts as them" |
| **ando.so** | Ando is its own chat. An agent is a workspace member with "its own name, profile and DM", mentioned and replied to like a person ([agents FAQ](https://docs.ando.so/docs/faq/agents.md)). Into Slack, a message goes "as you" when your Slack account is connected, "otherwise, and for agents, through the Ando app under your name" ([Slack FAQ](https://docs.ando.so/docs/faq/slack-and-moving.md)) | Each agent has a wake policy: mentions and DMs (the default), mentions only, all messages, or off. Unmentioned thread replies don't wake external agents. Delivery is by WebSocket, HTTPS webhook or MCP Events ([external agents](https://docs.ando.so/developers/running-agents.md)) | Three credentials: a personal key acts as you, an external agent has its own identity, and an Ando agent runs inside Ando. "A person's Claude Code or Codex connected from the desktop app … is not an agent and never becomes a member; it is a tool your agent can call." Claude Code can be a new agent, a tool on your device, or "Ando as you" ([Claude Code](https://docs.ando.so/docs/external-agents/claude-code.md)). Agents from another org in a Bridge never wake yours |
| **Wallfacer** (for contrast) | One Slack app per agent, "carrying its name and avatar", created from an admin's app configuration refresh token. "One app per agent is what makes each agent separately addressable" ([Agents in Slack](https://www.wallfacer.ai/docs/slack)) | Real DMs, real `@agent` mentions, and thread replies without a mention | Each app uses a workspace app slot, and an admin approves every app and every later scope change |

What Slack says ([chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage), [chat:write.customize](https://docs.slack.dev/reference/scopes/chat.write.customize), [app_mention](https://docs.slack.dev/reference/events/app_mention), [manifests](https://docs.slack.dev/app-manifests/configuring-apps-with-app-manifests), [apps.manifest.create](https://docs.slack.dev/reference/methods/apps.manifest.create), [Slack Connect](https://docs.slack.dev/apis/slack-connect)):

- `chat:write.customize` is bot-token only and needs `chat:write`. It lets `chat.postMessage` (and `files.completeUploadExternal`) set `username`, `icon_url` and `icon_emoji` per message, and `icon_emoji` beats `icon_url`. The message is still the app's: it carries the APP badge, the app's `bot_id`, and nobody can @-mention the custom name, because no Slack user or bot user has it.
- Slack's rule: use it "only in response to an inciting user action". It "should never be unexpected or surprising to a user that a message was posted on their behalf, and it should be heavily signposted in advance."
- `app_mention` fires only for a mention of the app's bot user, and only where the app is a member. DMs to the app never send `app_mention`; they need `message.im`.
- An app can post in its own DM with someone (the `D…` id) and customize the name there. A bot can never post in a DM between two people. Only a user token can.
- A user token's `chat.postMessage` is attributed to that person with their photo. `as_user` is legacy and does nothing for current apps.
- `apps.manifest.create` takes an app configuration token (`app_configurations:write`, 12-hour expiry, rotated with `tooling.tokens.rotate`) and returns `app_id`, credentials and `oauth_authorize_url`. Neither it nor the manifest schema sets an app icon, and `managed_app_limit_reached` is a documented error.
- Shared channels can hold members, and apps, from other orgs. Names and privacy can differ per side, so code uses ids only.

## What Avazal has today (main at `cf9917a`)

| Area | Built | Where |
| --- | --- | --- |
| Identity row | `agent_identities` with name (unique per org, case-insensitive), handle, picture, photo, sealed instructions, permissions (`AgentScopes`), reach (`Owner` or `Channels`), audience (`owner` or `org`) and enabled | `packages/db/src/schema/auth/agent-identities.ts`, `packages/schema/src/agents/identity.ts` |
| Dashboard API | `GET/POST/PATCH/DELETE /v1/agents/identities`, `POST …/:id/keys`, errors `IdentityNotFound` and `HandleTaken` | `identity-api.ts`, `apps/server/src/routes/agents/identities.ts` |
| Avatars | A 512 px square PNG under 2 MB, or a generated picture. Served publicly at `/v1/agents/pictures/:picture` with `immutable` caching. A new photo mints a new picture id, so the URL changes | `routes/agents/pictures.ts`, `packages/auth/src/agents/pictures/` |
| Principal | `IdentityRefinementLive` narrows key scopes by the identity's permissions and sets `Agent.identity` (persona, reach, audience) | `packages/auth/src/agents/identity-refinement.ts` |
| Posting | `WriteContext.sessionFor` uses the workspace bot token from `chat_bot_grants` when a persona is set, and `personaParams` adds `username` and `icon_url`. Reach is checked in `inConversation` | `packages/chat-sync/src/services/writes/write-context.ts`, `packages/slack/src/mapping/messages/post-params.ts` |
| Mirror | A Slack `username` and `icons` map to an `App` author, so persona posts show with their name and face | `packages/slack/src/mapping/messages/author.ts` |
| Inbox | `inbox.next` long-polls the chat event log and returns a prompt when `promptOf` sees `@handle` or `handle:` from someone in the audience, inside reach | `packages/chat/src/services/agent-inbox.ts`, `domain/agents/prompt-of.ts` |
| Desktop | Local MCP on `127.0.0.1` with `pickIdentity` (remembered, only one, name match, else ask) and a native "Post as…" dialog | `apps/desktop/src/main/mcp/`, `packages/schema/src/agents/pick-identity.ts` |
| Coding agent runs | `RunSlack` posts the run card as a fixed harness persona ("Claude Code", "Capy", …) built from `HARNESS_INFO`. When that fails it falls back to the requester's user token, silently | `apps/server/src/agents/run-slack.ts` |
| Vendor bots | Runs started in Slack by mentioning a vendor's own app (Devin, Capy, …) link back by `agentMemberId` | `apps/server/src/agents/slack-links.ts` |
| Manifest | Bot scopes include `chat:write.customize`, `channels:join`, `channels:read` and `channels:history`. Bot events are only `app_uninstalled` and `tokens_revoked` | `infra/slack/manifest.{dev,prod}.yml` |
| Settings | Settings → Agents → Identities: list, create and edit dialog (persona, picture, access), keys and delete, plus the local MCP card | `apps/web/src/components/settings/agents/identit*.tsx` |

Gaps:

1. **Requested scopes lag the manifest.** `CONNECT_BOT_SCOPES` asks only for `chat:write`, `chat:write.customize`, `chat:write.public`, `users:read`, `users:read.email` and the two Connect scopes. `chat_bot_grants` stores no scope list and no bot user id, so nothing can tell a grant that lacks a scope from one that has it.
2. **The bot hears nothing.** No `app_mention`, `message.im` or `app_mentions:read`, `im:history`. `@Avazal claude …` reaches the inbox only through the installer's user-token mirror, and `promptOf` doesn't parse `<@U_BOT> claude`. A DM to the Avazal app reaches no identity.
3. **Thread replies don't wake.** There is no `agent_threads` table, so a reply to an identity's message without `@handle` is ignored.
4. **Authorship is by name.** `ChatWrites.ownedBy` and `promptOf.isOwn` compare `author.name` with the persona name. A rename orphans every earlier message, and two apps with the same display name would collide.
5. **Coding agent runs ignore identities.** Run cards always post as the harness persona, and the user-token fallback posts as the requester with no sign.
6. **Installing the bot needs a Slack admin.** `identifyBot` requires `is_admin` or `is_owner`, because Slack Connect needs it. It doesn't apply to posting.
7. **Nothing is per identity beyond the shared bot.** No identity-owned Slack app and no explicit post-as-owner mode.
8. **No org scope.** Every identity is personal, and it is deleted when its owner leaves.
9. **Not built from the old plan:** webhooks (`AgentDispatch`), `status.set`, ephemeral replies for unknown handles, and `inbox.ack` as its own call (acking is the `next` cursor today).

## The model

An identity is **who** speaks. A **posting strategy** is **how** its words reach Slack. **Fronts** says **which runtime** the identity speaks for. The three stay separate, because Ando's lesson holds here too: a device or coding-agent connection is a tool, not a member. An identity can front one, and the connection never becomes the identity.

```ts
export const IdentityScope = Schema.Literal("personal", "org");

export const Fronts = Schema.Union(
  Schema.TaggedStruct("Keys", {}),
  Schema.TaggedStruct("Connection", { connectionId: AgentConnectionId }),
  Schema.TaggedStruct("Harness", { harness: HarnessId })
);

export const Posting = Schema.Union(
  Schema.TaggedStruct("SharedBot", {}),
  Schema.TaggedStruct("OwnApp", { appId: Schema.String }),
  Schema.TaggedStruct("AsOwner", {})
);
```

| Field | Meaning | Default |
| --- | --- | --- |
| `name`, `handle`, `picture` | As today. The name is what Slack shows, the handle is what people type | From the client, e.g. "Claude" and `claude` |
| `scope` | `personal`: the owner manages it, and it goes when they leave. `org`: anyone with `agent: ["manage"]` can edit it, and an admin inherits it when the owner leaves | `personal` |
| `audience` | Who can wake it: `owner` or `org`. An `org` scope identity defaults to `org` | `owner` |
| `reach` | Where it can post and be woken. It is always capped by the owner's own conversations, so an org identity reaches only what its current owner can | `Owner` |
| `fronts` | `Keys`: anything holding a key for it (today's only case). `Connection`: runs on that coding-agent connection post as this identity. `Harness`: runs of that harness by the owner post as it, on any of the owner's connections | `Keys` |
| `posting` | The strategy below | `SharedBot` |

Rules:

- **One identity per run.** `RunSlack` picks the identity for a run: the one fronting its connection, else the owner's identity fronting its harness, else today's harness persona. `agentFor` takes that identity instead of building one from `HARNESS_INFO`.
- **The owner still caps everything.** Writes run as the owner's `Member`, so the owner's role, conversations and the identity's `permissions` all apply. An org identity changes who may edit it, not what it may do.
- **Org identities need an owner.** When the owner leaves, `MemberLifecycle.gone` deletes personal identities and moves org identities to the admin who removed the member, or to the oldest admin when there is no actor. The new owner gets a notice. Keys minted by the old owner are revoked either way, as now.

### Posting strategies

| Strategy | What Slack shows | Inbound | Setup | Use when |
| --- | --- | --- | --- | --- |
| **(a) SharedBot** (default) | The identity's name and avatar, the APP badge, posted by the Avazal app with `chat:write.customize`. Clicking the name opens the Avazal app's profile | `@handle` and `handle:` typed as text, `@Avazal handle …`, replies in its threads, and DMs to the Avazal app that start with `handle:` | None beyond the workspace bot install | Every identity, from the first minute |
| **(b) OwnApp** | A real Slack app and bot user named after the identity, with its own profile, DM and presence. It still sends `icon_url` with `chat:write.customize`, because no API sets an app icon | Real `@Claude` mentions with autocomplete, its own DM, thread replies | A Slack admin pastes an app configuration refresh token once per workspace. Each identity's app then needs an admin approval and takes an app slot | Org identities that people talk to all day and want to DM or @-mention like a colleague |
| **(c) AsOwner** | The owner's own name and photo, with a context line "via Claude" under the message | None. It is the owner speaking | The owner turns on "Post as me" for that identity and confirms the warning | An assistant acting for one person, such as a Claude Code session drafting that person's replies. Never for an identity with `audience: org` |

**Recommended default: SharedBot.** It needs no admin and no extra apps, it works the minute the bot is installed, and it is what Capy does at scale. OwnApp is the upgrade for a small number of org identities, as Wallfacer shows, and it costs an admin step per identity. AsOwner exists because "posting as the user" is a real need for personal assistants, but Slack's signposting rule and Capy's "never posts as you" stance make it opt-in per identity, owner-only, and marked in the message every time.

### Fallback when a scope or install is missing

`IdentityPosting.plan(identity, viewer)` returns the first rung that the grant can do, and the writer records which rung it used.

| Rung | Needs | Shows |
| --- | --- | --- |
| 1. OwnApp | `posting: OwnApp`, an installed app for this workspace | Its own bot user |
| 2. SharedBot with persona | A bot grant with `chat:write.customize` | Name and avatar |
| 3. SharedBot plain | A bot grant with `chat:write` only | "Avazal" with a context block: the identity's avatar as an image element and "Claude · Charlie's agent" |
| 4. AsOwner | `posting: AsOwner`, or the owner allowed "post as me when the bot can't" | The owner, with "via Claude" in a context block |
| 5. Refuse | Nothing above | `Rejected` with `recovery: "installSlackBot"` or `"reinstallSlackBot"` |

- Rung 4 is never automatic. Today's silent fallback in `RunSlack` to the requester's token becomes rung 4, used only when the requester allowed it, and always with the context block.
- A `missing_scope`, `not_allowed_token_type` or `invalid_auth` from Slack marks the grant's `scopes` stale, refreshes them with `auth.test` (the `x-oauth-scopes` header), and retries once on the next rung. Any other error fails as now.
- `not_in_channel` in a private or shared channel stays `Rejected`, naming the channel, with an "Add Avazal to #channel" action that calls `conversations.invite` with the owner's user token. Public channels need no join, because `chat:write.public` is granted.

### Inbound: mentions, replies and DMs

One pure function decides who is addressed, and every source feeds it.

```ts
export const routeOf = (
  message: InboundMessage,
  identities: readonly RoutableIdentity[],
  threads: ReadonlyMap<ExternalId, AgentIdentityId>,
  bot: { readonly userId: ExternalId | null }
): Route
```

`Route` is `None`, `Wake { identityId, prompt, kind: "Mention" | "Reply" | "DirectMessage" }`, `Ask { candidates }` or `Deny { reason }`. The rules, in order:

1. **Never from itself.** A message whose metadata names an identity (see Authorship) never wakes that identity. Persona-to-persona messages never wake anyone in v1.
2. **OwnApp mention.** `<@U_identity_bot>` wakes that identity.
3. **Shared bot mention.** `<@U_avazal> claude …`, `<@U_avazal> captain=claude …` and `<@U_avazal> handle: …` wake the identity named next. Like Capy, a handle matches on the full handle, then a unique name prefix. Several matches give `Ask`. `<@U_avazal>` with no handle in a thread an identity owns goes to that identity, otherwise `Ask`.
4. **Typed handle.** `@claude` or `claude:` as plain text, as `promptOf` reads today.
5. **Thread reply.** A reply in a thread that has an `agent_threads` row wakes that identity with `kind: Reply`, without a mention. With several identities in one thread, an unaddressed reply goes to the identity that posted last, as Wallfacer does.
6. **DM to the Avazal app.** `handle: …` picks the identity. With no handle, the identity last used in that DM. With neither, `Ask`.
7. **DM to an OwnApp bot.** Always that identity.

After routing, the audience and reach checks run as today (`heardFrom`, `reaches`). A `Deny` or `Ask` from someone who addressed the bot gets a `chat.postEphemeral` listing the identities they may prompt, with buttons for `Ask`. A plain `@claude` that fails the audience check is ignored silently, because the person may not have meant the agent.

Sources: the existing user-token mirror (for typed handles and thread replies, unchanged), plus a new bot event route for `app_mention` and `message.im`. Bot events are deduplicated against the mirror by `(channel, ts)` before routing, so one message wakes once. Woken prompts go to the identity's consumers exactly as now: `inbox.next` for keys and the desktop, and `RunControl.send` for an identity fronting a coding-agent connection, which turns the Slack message into a follow-up on the bound run.

### Authorship

Every persona post carries Slack message metadata `{ event_type: "avazal_identity", event_payload: { identity_id, workspace_id } }`. The mirror reads it into `App.identityId`, so:

- `ownedBy` and `isOwn` compare `identityId`, not the name, and a rename keeps edit rights over old messages.
- The Avazal hover card for a persona message shows the identity, its owner and "Posted through Avazal".
- Slack shows metadata to every app in the workspace, so the payload holds ids only.

`chat.update` on a persona message re-sends `username` and `icon_url`, so an edit keeps the face even if Slack drops it.

### Avatar hosting and validation

- Keep the current host: `/v1/agents/pictures/:picture` on the API origin, public, `image/png`, `immutable`. Slack fetches `icon_url` itself, so the URL must be public and stable for the life of a message.
- A new photo or preset mints a new picture id, so Slack and browsers never show a stale face. Old ids keep answering with their generated picture, so old messages never show a broken image.
- The browser crops to 512 px square and encodes PNG. The server checks the PNG header, 512 × 512, 2 MB at most, and decodes it fully before storing. Non-PNG bytes, animated PNG and larger files fail `IdentityPhoto` with the message the field already shows.
- OwnApp apps still pass `icon_url`, and Settings links to the app's Slack settings page to set its profile picture once, because Slack has no API for it.
- Names: 1 to 40 characters, unique per org, case-insensitive. A name equal to a member's display name, an existing app's name or "Slackbot" is refused with `HandleTaken { field: "name" }`, so a persona can't pass as a person.

### Scope and reinstall migration

- `CONNECT_BOT_SCOPES` becomes `BOT_SCOPES`: today's list plus `app_mentions:read`, `im:history`, `im:read`, `im:write` and `channels:read`. Both manifests add them and the `app_mention` and `message.im` bot events.
- `chat_bot_grants` gains `scopes text[]`, `bot_user_id` and `app_id`, filled from the OAuth `scope` and `auth.test`. Existing rows get them from one `auth.test` call in a migration job. That call needs no new scopes.
- `botCapabilities(scopes)` is pure and says what a grant can do: `persona`, `hear`, `dm`. Settings shows "Reinstall the Avazal bot to let agents hear mentions and DMs" when `hear` is false. Reinstall is the existing Slack Connect install flow and updates the grant row in place. Slack keeps old tokens working with their old scopes until then, so nothing breaks before the reinstall.
- Installing the bot no longer needs a Slack admin, unless the member also wants Slack Connect. `identifyBot` splits: the admin check moves to the Connect operations that need it.
- OwnApp scope changes go through each app's own reinstall and admin approval. Until then the app keeps working with its old scopes, and features that need the new ones use the shared bot rung.

## Services

No new package. Each piece goes beside the code it extends, and every boundary type is an `effect/Schema` in `packages/schema`.

| Service | Home | Does | Reuses |
| --- | --- | --- | --- |
| `IdentityPosting` | `packages/chat-sync/src/services/writes/identity-posting.ts` | `plan(identity, viewer) → PostingPlan` with the fallback ladder, and `session(plan)`. Replaces the persona branch of `WriteContext.sessionFor` | `makeBotCredentials`, `ChatTokens`, `Connections.accessToken`, `writeRejection` |
| `ChatBotGrants` (extended) | `packages/chat/src/repositories/accounts/chat-bot-grants.ts` | Stores and refreshes `scopes`, `bot_user_id`, `app_id` | The existing grant row |
| `IdentityApps` | `packages/auth/src/agents/identity-apps.ts` | Holds the org's sealed configuration refresh token as a `Connection` with provider `slack-config`, rotates it under `SynchronizedRef` before its 12 hours run out, calls `apps.manifest.create`, finishes OAuth into a Better Auth account per app, and deletes the app with `apps.manifest.delete` when the identity is deleted | `Connections`, `OAuthFlows`-style state rows, `chat-providers.ts` OAuth config |
| `AgentThreads` | `packages/chat/src/repositories/agents/agent-threads.ts` | `claim(identityId, conversationId, rootId)` when an identity posts a root or first reply, `ownerOf(conversationId, rootId)` | `sameTenant` keys |
| `IdentityRouter` | `packages/chat/src/services/identity-router.ts` | Feeds `routeOf` from the mirror and bot events, dedupes, posts ephemerals, and wakes the inbox or the bound run | `promptOf` (folded into `routeOf`), `ChatHints`, `RunControl.send` |
| `RunIdentity` | `packages/agents/src/services/run-identity.ts` | Picks the identity for a run from `fronts`. `RunSlack.agentFor` calls it | `AgentIdentities`, `HARNESS_INFO` as the fallback |

- Methods use `Effect.fn("Service.method")`. Logs carry `identityId`, `organizationId` and `conversationId`, never a token, the configuration token or instructions. `xoxe-` and `xoxp-` join the log redaction keys.
- `routeOf`, `botCapabilities`, `PostingPlan` selection and the handle matcher are pure and table-tested. Effects only load, call Slack and store.
- `IdentityRouter` and `IdentityApps` are read with `Effect.serviceOption` where base chat code calls them, as `AgentRefinement` is today.
- New errors: `SlackConfigMissing` and `AppApprovalPending`. Everything else reuses `Rejected` (with new `recovery` values), `IdentityNotFound` and `HandleTaken`.

### Schema and storage

| Change | Detail |
| --- | --- |
| `agent_identities` | Add `scope` (`personal`, `org`), `fronts` jsonb (default `{"_tag":"Keys"}`), `posting` jsonb (default `{"_tag":"SharedBot"}`), `post_as_owner_fallback` boolean (default false). A unique partial index allows one identity per `(organization_id, fronts.connectionId)` |
| `chat_bot_grants` | Add `scopes text[]`, `bot_user_id`, `app_id` |
| `agent_threads` | `identity_id`, `conversation_id`, `root_message_id`, `created_at`. Primary key all three. Cascades from `agent_identities` and the conversation |
| `agent_identity_apps` | `identity_id`, `workspace_id`, `app_id`, `bot_user_id`, `auth_account_id` (the Better Auth account holding its bot token), `status` (`pending`, `approval`, `installed`, `broken`). Primary key `(identity_id, workspace_id)` |
| `agent_dm_choices` | `workspace_id`, `dm_conversation_id`, `identity_id`, `updated_at`, for rule 6 |
| Schema | `IdentityScope`, `Fronts`, `Posting`, `PostingPlan`, `Route`, `InboundMessage`, `BotCapabilities` in `packages/schema/src/agents/`. `IdentityDraft`, `IdentityPatch` and `AgentIdentity` gain `scope`, `fronts` and `posting`. `App` author gains `identityId: Schema.optional(AgentIdentityId)` |
| API | `POST /v1/agents/identities/:id/slack-app` starts OwnApp, `DELETE` removes it. `PUT /v1/agents/slack-config` stores the configuration token (`agent: ["manage"]`). `GET /v1/agents/bot` returns the grant's capabilities for Settings |
| Webhook | `/webhooks/slack/events` accepts bot `app_mention` and `message.im` for the Avazal app and for OwnApp apps, verified with each app's signing secret, which `IdentityApps` stores sealed |

## Designs

The Identities settings UI is being redesigned in Paper by a parallel design thread, which owns the boards. This plan needs these states:

1. **List** with each identity's avatar, name, handle, scope badge (Personal or Org), what it fronts ("Claude Code · Charlie's key", "Keys"), posting strategy, and status (Active, Paused, No keys, Needs reinstall, Waiting for Slack admin).
2. **Empty list**, with "New identity" and the local MCP card.
3. **Create and edit dialog:** persona (name, handle, picture with presets and upload), scope, fronts (Keys, a connection, a harness), access (permissions, reach, audience), and posting (Shared Avazal bot, Own Slack app, Post as me).
4. **Avatar upload states:** cropping, uploading, wrong size or type, and a live Slack-style preview of a message with the APP badge.
5. **Bot missing** ("Install the Avazal bot") and **bot needs reinstall** ("Reinstall to hear mentions and DMs") banners.
6. **Own Slack app flow:** no configuration token yet (admin only, with paste steps), creating, waiting for admin approval with the approval link, installed with the Slack handle, set the icon in Slack, and broken with Try again.
7. **Post as me** confirmation, with the "via Claude" preview.
8. **Name taken** and **name looks like a person** errors.
9. **Org identity transferred** notice for the new owner.
10. **Ephemeral in Slack** (Block Kit, not Paper): "Who do you want?" with identity buttons, and "You can prompt: Claude, Codex".

## Phases

Each phase is one PR, merged when checks are green.

| Phase | Builds | Done when |
| --- | --- | --- |
| I0 · Prove | Throwaway, against real Slack in `avazal.slack.com` with a dev bot token. Customized posts in a channel, a thread, a Slack Connect channel and the app DM. `chat.update` on one. Metadata from a bot token. What Slack's composer does with a typed `@claude`. Clicking the custom name. `app_mention` for `@Avazal claude`. `assistant.threads.setStatus` with a persona. `apps.manifest.create` and the OAuth install of an app from a configuration token. Store the bot token as `SLACK_E2E_BOT_TOKEN` in Infisical `dev/e2e` | Each item recorded pass or fail with screenshots in this file, and the defaults below changed where they fail |
| I1 · Grant | `BOT_SCOPES`, both manifests, `chat_bot_grants` columns and the backfill job, `botCapabilities`, `IdentityPosting` with rungs 2, 3 and 5, metadata on every persona post, `App.identityId` in the mirror, `ownedBy` and `isOwn` by id, `identifyBot` split, Settings "Install" and "Reinstall" banners | A grant without `chat:write.customize` posts on rung 3, a rename keeps edit rights, and existing grants read their scopes |
| I2 · Model | `scope`, `fronts`, `posting` and `post_as_owner_fallback`, `RunIdentity`, `RunSlack` using it, rung 4 with its context block, org transfer in `MemberLifecycle.gone`, the name checks | A Claude run on a connection fronted by "Claude" posts its card as Claude, and the old silent fallback is gone |
| I3 · Hear | Bot events route, `agent_threads`, `agent_dm_choices`, `routeOf`, `IdentityRouter`, ephemerals, `RunControl.send` for Slack follow-ups | `@Avazal claude …`, a typed `@claude`, a bare thread reply and a DM each wake Claude once, and an unknown handle gets the ephemeral |
| I4 · Own app | `IdentityApps`, the config token, `agent_identity_apps`, per-app webhook secrets, OwnApp rung 1, delete on identity delete | An org identity gets its own app in the test workspace, is @-mentioned with autocomplete, answers its own DM, and falls back to the shared bot while approval is pending |
| I5 · UI | The Paper boards from the design thread in code | Screenshots of every state above in light and dark, no layout shift |

| Phase | Status |
| --- | --- |
| I0 | Recorded. No Slack bot token exists in Infisical (`dev/e2e`, loaded recursively), so every live item is **unproven**. The Slack fake models each item from Slack's documented payloads instead, and the defaults stand |
| I1 | Built. Scopes live on the grant's auth account and are refreshed with `auth.test` (`x-oauth-scopes`), `bot_user_id` on `chat_bot_grants`, a `ChatBotInspect` backfill from the sweep, `GET /v1/agents/bot` returns `BotStatus` per workspace (installed, reinstall, capabilities, missing scopes), metadata on every identity post, and authorship by `identityId`. Display-name matching is removed. Install no longer needs a Slack admin. The Settings banners are I5 |
| I2 | Built. `scope`, `fronts`, `posting` and `post_as_owner_fallback`, the posting ladder (Persona → Plain with byline → AsOwner with "via" only when opted in → `Rejected`), run cards posting as the fronting identity with no silent fallback, org identity edits by `agent: ["manage"]`, transfer to the removing admin or the oldest admin, and the reserved-name check. `OwnApp` and `AsOwner` are in the model with no UI |
| I3 | Built. `app_mention` and `message.im` bot events, `agent_threads` (latest speaker wins, plus the DM's last identity under an empty root id instead of a separate `agent_dm_choices` table), `agent_wakes` dedupe of the bot and mirror copies, `routeOf`, the server `IdentityRouter`, ephemerals for `Ask` and denied addressed prompts, and `RunControl.send` follow-ups on the bound run |

I0 items, all unproven live and covered by the fake: customized posts in a channel, thread and app DM; `chat.update` re-sending the persona; metadata from a bot token returned on history; `missing_scope` for `username` without `chat:write.customize`; `app_mention` for `@Avazal claude`; `message.im` for the app DM; `x-oauth-scopes` on `auth.test`; `chat.postEphemeral`. Not modelled: the Slack Connect rendering on the other side, what the composer does with a typed `@claude`, clicking the custom name, `assistant.threads.setStatus` with a persona, and `apps.manifest.create` (I4). Run them with `bun run test:real-slack` once `SLACK_E2E_BOT_TOKEN` is stored.

I1 comes first and unblocks the rest. I2 and I3 can run in parallel after it. I4 waits for I3, because it reuses the bot event route. I5 can start on I1's states as soon as the boards land.

## Verification

- **Pure:** table tests for `routeOf` (one row per rule plus prefix ties, a thread with two identities, self-authored messages, a Slack Connect author), `botCapabilities`, the posting ladder for every grant shape, the handle matcher, and `personaParams` with metadata.
- **Fakes:** the Slack fake in `packages/fakes/src/slack/` rejects `username` and `icon_url` without `chat:write.customize`, stores metadata and returns it on history, emits `app_mention` and `message.im` for the bot, returns `missing_scope` on demand, and implements `apps.manifest.create`, `tooling.tokens.rotate` and per-app OAuth. `bun test packages/slack packages/fakes packages/chat packages/chat-sync`.
- **Integration:** `bun run test:integration` for the new tables, the backfill, the org transfer, and the dedupe of bot events against the mirror.
- **E2E:** `bun run test:e2e` specs for the Settings states against the fake, extending `51-coding-agents` and `71-connect-agent`.
- **Real Slack:** `bun run test:real-slack` gains an identities lane that runs only when `SLACK_E2E_BOT_TOKEN` is present. Secrets load through `scripts/cloud/secrets.ts`, which writes `.e2e/e2e.env` and never prints a value. It gains `recursive=true`, so nested paths under `dev/e2e` load too. Jim Bob (`SLACK_JIMBOB_TOKEN`) writes the mentions, replies and DMs, and the lane deletes every message it posts. OwnApp live checks use the Avazal Dev app's configuration token and stay manual, because each app needs an admin's click. Today `dev/e2e` holds `SLACK_DEV_APP_CLIENT_ID`, `SLACK_DEV_APP_CLIENT_SECRET`, `SLACK_E2E_CLIENT_ID`, `SLACK_E2E_CLIENT_SECRET`, `SLACK_E2E_SIGNING_SECRET`, `SLACK_JIMBOB_TOKEN` and `SLACK_PARITY_STATE`, and no bot token, so I0 captures one.
- **Security:** a test that no identity posts outside its owner's reach on any rung, that `AsOwner` is refused for `audience: org`, and that no token or configuration token appears in logs or spans.

## Open

Decisions this plan made, with the default it builds. Charlie can overturn any of them before the phase that uses it.

| Item | Default |
| --- | --- |
| Default posting strategy | SharedBot with `chat:write.customize`, as Capy does |
| Offer an app per identity at all | Yes, as OwnApp in I4, for org identities only, because each one costs an admin approval and an app slot |
| Post as the owner | Opt-in per identity, owner-only, never for `audience: org`, always with a "via" context block. Rung 4 is never automatic |
| Org identities | Yes. Edited by `agent: ["manage"]`, still capped by their current owner, moved to an admin when the owner leaves |
| Addressing syntax | `@Avazal claude`, `@Avazal captain=claude` (for people used to Capy), typed `@claude` and `claude:`. Unique-prefix matching, with a picker when ambiguous |
| Unaddressed thread replies | Wake the thread's identity, and with several, the one that posted last |
| DMs | The Avazal app DM routes by `handle:`, then the last identity used there, then a picker |
| Where a woken coding-agent identity answers | In the Slack thread, through the bound run's follow-up. Unlike Capy Captains, which answer only in their app |
| Authorship | Message metadata with the identity id, not the display name |
| Avatar format | 512 px PNG served from the API origin with immutable caching and a new id per change |
| Bot install without a Slack admin | Yes. The admin check stays only on Slack Connect operations |
| Slack Connect channels | Persona posts are allowed where the bot is a member. People from the other org can wake an identity only when its audience is `org` and the channel is in reach, and their agents never wake ours, as in Ando's Bridges. I0 checks how Slack draws the persona on the other side |
| Persona-to-persona wakes | Off in v1 |
| Webhooks and `status.set` from the old plan | Kept out of this plan's phases. `inbox.next` and run follow-ups cover waking. They come back with agent-to-agent hand-offs |

## Links

- Capy: [Captains](https://docs.capy.ai/captains), [Slack integration](https://docs.capy.ai/integrations/slack), [Captains feature page](https://capy.ai/features/captains), [Coding agents in Slack](https://capy.ai/resources/coding-agents-in-slack), [Capy 0.10.0](https://capy.ai/changelog/0.10.0), [Slack landing page](https://capy.ai/integrations/slack), [Create Captain API](https://docs.capy.ai/api-reference/captains/create-captain)
- ando.so: [Agents](https://docs.ando.so/docs/agents), [External agents](https://docs.ando.so/developers/running-agents.md), [Claude Code](https://docs.ando.so/docs/external-agents/claude-code.md), [Agents FAQ](https://docs.ando.so/docs/faq/agents.md), [Slack FAQ](https://docs.ando.so/docs/faq/slack-and-moving.md), [Developer overview](https://docs.ando.so/developers/overview), [For agents](https://docs.ando.so/developers/for-agents), [Connection and identity](https://docs.ando.so/developers/agent-skills/references/connection-and-principal), [Ando agents](https://docs.ando.so/docs/ando-native-agents)
- Wallfacer: [Agents in Slack](https://www.wallfacer.ai/docs/slack)
- Slack: [chat.postMessage](https://docs.slack.dev/reference/methods/chat.postMessage), [chat:write.customize](https://docs.slack.dev/reference/scopes/chat.write.customize), [files.completeUploadExternal](https://docs.slack.dev/reference/methods/files.completeUploadExternal), [app_mention](https://docs.slack.dev/reference/events/app_mention), [App manifests](https://docs.slack.dev/app-manifests/configuring-apps-with-app-manifests), [apps.manifest.create](https://docs.slack.dev/reference/methods/apps.manifest.create), [Slack Connect](https://docs.slack.dev/apis/slack-connect)
- Avazal: [cloud-sessions.md](cloud-sessions.md), [agent-access.md](agent-access.md), [agent-thinking-status.md](agent-thinking-status.md), [access.md](access.md)
