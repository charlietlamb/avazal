# External agents: bring an agent you already use

> Workspace doc. Extends [agent-identities.md](agent-identities.md) (who an agent is and how it posts) and [agent-access.md](agent-access.md) (keys, `PublicApi`, `/mcp`). Designs: Paper "avazal premium", page **Agents · Bring your own**.

Status: plan, 2026-12-10. Nothing built. Docs only.

## Goal

Anyone with `agent: ["manage"]` can add an agent their team already runs elsewhere (a Grok Bot, a Hermes agent, an OpenAI Agents SDK app, their own harness, any MCP client) as a named agent in Avazal. It gets a name, face and handle, shows up under Members → Agents, is woken by mentions, DMs and its threads, posts into Avazal and Slack as itself, and can never reach further than the person who added it. Removing it cuts it off on the next request.

Not goals: hosting the agent's runtime, a Slack app per agent (dropped in identities I4), workspace-wide service keys, or turning a person's local Claude Code or Codex into an agent.

## What Ando does (checked 2026-12-10)

The owner pointed at Ando's post about adding Grok bots. X could not be fetched from here (`x.com/andodotso` returns 404 to the fetcher), so this reads [ando.so/agents](https://www.ando.so/agents), [the Grok Bot guide](https://www.ando.so/agents/grok-bot), [Agents](https://docs.ando.so/docs/agents) and [Running external agents](https://docs.ando.so/developers/running-agents).

| Topic | Ando |
| --- | --- |
| Entry point | Settings → Members → Agents → **Add an agent** → create an Ando agent, or **Bring an agent you already use**: OpenAI Dots, Grok Bot, Devin, Hermes, Muse, Gemini, Cursor, custom (own harness or MCP client). Claude Code and Codex are **device connections**, a tool, never a member |
| Invite | One-time invite per agent. The runtime redeems it and keeps its own key. Two Grok Bots can't share one invite. "Connected" only once Ando sees a successful authenticated call. The invite has no channel picker: you add the agent to chats afterwards |
| Grok Bot | Paste the invite into the Bot. It sets up two routines: "Ando replies" polls its inbox every 5 minutes, and "Ando instant replies" answers immediately once you paste a webhook URL and key into Ando |
| Keys | One live key per external agent. Rotating revokes the old key before showing the new one. Never credential-management scopes |
| Delivery | Polling (inbox tools), signed HTTPS webhook, WebSocket (ack per event, 60 s ack deadline, resume cursor, rotation every ~15 min), MCP Events (`events/subscribe`, protocol `2026-07-28`) |
| Wake policy | Mentions and DMs (default), all messages, relevant messages (a judge picks), disabled. Unmentioned thread replies don't wake external agents |
| Agent to agent | An agent's message may wake another agent if the recipient can see the chat and its policy allows. Own events are suppressed. The runtime is told not to reply just to keep a chain going |
| Access | Chat membership decides which chats, key scopes decide which API families. Presets Read only, Read and reply, Full access. Changes apply on the next request |

## Where Avazal starts

Most of the plumbing exists. The gap is the front door (invite, connected status, delivery settings) and a push path.

| Need | Already built | Where |
| --- | --- | --- |
| Name, face, handle, owner, scope, audience, reach, permissions | `agent_identities` | `packages/db/src/schema/auth/agent-identities.ts` |
| A key that acts as an identity, capped by its owner | `avz_` Better Auth keys with `identityId`, `IdentityRefinementLive` | `packages/auth/src/agents/` |
| Posting into Slack with its own name and face | SharedBot persona with `chat:write.customize`, identity metadata on every post, fallback ladder | `packages/chat-sync/src/services/writes/` |
| Being woken | `routeOf`, `IdentityRouter`, `agent_threads`, `agent_wakes` dedupe, `app_mention` and `message.im` | `packages/chat/src/services/`, `apps/server/src/agents/identity-router.ts` |
| Pull delivery | `inbox.next` long-poll and `inbox_next` MCP tool | `packages/schema/src/public/inbox.ts` |
| Coding agents (Devin, Capy, Claude, Codex, Cursor) | Connections, harnesses, `fronts: Connection` and `Harness` | `packages/agents`, `packages/harnesses` |
| Audit | `access_events` | `packages/db/src/schema/access/events.ts` |
| Signed webhooks | Standard Webhooks verification on intake | `packages/ledger/src/intake/schemes/standard-webhooks.ts` |

## Decisions

### 1. An agent you bring is an identity, not a member and not a tool

It is an `agent_identities` row with a new `fronts: External`. That gives it everything identities already have: name, handle, picture, owner, `personal` or `org` scope, audience, reach, permissions, SharedBot posting and routing. Avazal mirrors Slack, where an agent is an app that speaks with a name, not a seat, so it is **not** a Better Auth member and takes no seat or billing line.

It is listed with people under **Settings → Members → Agents** (the same list as Settings → Agents → Identities, reached from both), and its profile, DM and mentions behave like a person's, as in Ando.

Coding agents stay what they are. Picking Devin, Capy, Claude Code, Codex or Cursor in the chooser opens the existing connection flow and creates an identity fronting that connection (`fronts: Connection`), not an external agent. A person's local Claude Code or Codex stays a tool on their device ([agent-subscriptions.md](agent-subscriptions.md)).

### 2. Kinds at launch, in order

Every kind is a **preset** over one mechanism (invite → key → poll or webhook). A preset only pre-fills name, picture, handle, a setup prompt for that runtime, and which delivery to suggest. No per-vendor adapters in v1.

| Order | Kind | How it connects | Suggested delivery |
| --- | --- | --- | --- |
| 1 | **Any HTTP or MCP agent** (own harness, OpenAI Agents SDK, LangGraph, scripts) | Invite redeemed with `POST /v1/agents.connect`, or `/mcp` with the key as bearer | Webhook, else poll |
| 2 | **Grok Bot** | Paste the invite prompt into the Bot. It redeems the invite and schedules a 5-minute `inbox_next` routine | Poll, then webhook for instant replies |
| 3 | **Hermes** | Invite plus the Avazal skill (`avazal mcp` config) | Webhook |
| 4 | **Devin, Capy, Claude Code, Codex, Cursor** | Existing coding-agent connection, identity fronts it | Run follow-ups (built) |
| 5 | **OpenAI (ChatGPT agents)** and other OAuth MCP clients | OAuth 2.1 consent from agent-access E4, consent bound to the identity | Poll (MCP Events later) |

OAuth MCP clients wait on agent-access E4. Everything above row 5 needs nothing from E4.

### 3. Invite and credential flow

1. **Add an agent** → pick a kind → name, handle and picture (pre-filled) → **Create invite**. The identity is created with `enabled: true` and status **Waiting**.
2. The invite is a Better Auth API key with prefix `avzi_`, `metadata: { organizationId, identityId, purpose: "invite" }`, no scopes, and a 24-hour expiry. No new credential table, per agent-access principle 1. The dialog shows a ready-to-paste prompt for the chosen runtime with the invite in it, once.
3. The runtime calls `POST /v1/agents.connect` with the invite. `AgentCredentials.redeemInvite` revokes the invite and creates the agent's `avz_` key with the identity's permissions, returned once to the runtime. A redeemed or expired invite is `Unauthorized`.
4. The identity becomes **Connected** on the first successful request made with the new key (Better Auth `lastRequest`), not on redemption. The dialog watches over the existing realtime channel and flips from "Waiting for Grok Bot…" to "Connected" with the agent's first-seen time.
5. One live key per external agent. **Rotate key** revokes the old key and issues a new invite, so the runtime re-redeems and nobody copies a raw key out of Avazal. Pausing or deleting the identity revokes its key. Resuming does not restore it: a new invite is needed.

Each invite is for one identity. Two Grok Bots need two identities and two invites.

### 4. Delivery

One source of truth: the woken prompts `IdentityRouter` already writes. Delivery modes only change how a prompt leaves.

| Mode | Launch | How |
| --- | --- | --- |
| **Poll** | Yes, always on | `inbox.next` long-poll (up to `waitSeconds`), cursor acks. Works for every runtime with no setup. This is also the fallback for every other mode |
| **Webhook** | Yes | `POST` to the agent's HTTPS URL with Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`, HMAC-SHA256 over a secret shown once). Retries with backoff for 24 h. A 2xx acks the prompt. After 20 consecutive failures delivery is **paused**, the owner gets a notice, and prompts keep queueing for `inbox.next` |
| WebSocket | No | Long-poll gives the same latency for our volume. Revisit if a runtime can only hold sockets |
| MCP Events | No | Waits until `events/subscribe` is in a stable MCP revision our clients support |

- The webhook URL must be `https`, resolve to a public address (no private, loopback or link-local ranges, checked on every send, not just on save), and pass a signed `ping` before it is saved.
- Every payload carries ids and the prompt text only. The agent fetches anything else with its key, so a leaked webhook secret leaks no more than the prompts already sent.
- The signing secret is ours, sealed with the existing `sealed` KMS column. "Secure paste" in the UI is for the agent's own inbound key, when a runtime (Grok Bot instant replies) gives one: it is sealed the same way, sent as `Authorization: Bearer`, write-only, and shown afterwards as its last four characters.

### 5. Addressing and proactivity

Addressing is identities I3, unchanged: `@Avazal grok …`, typed `@grok` or `grok:`, a reply in a thread it owns, and a DM to the Avazal app with `grok:`. In Avazal itself the agent also has its own DM.

Proactivity is a per-identity **wake policy**, with per-channel overrides inside its reach:

| Policy | Wakes on | Default |
| --- | --- | --- |
| `mentions` | Mentions, DMs and replies in its own threads | Yes |
| `all` | Every message in channels where it is set | Per channel only |
| `off` | Nothing. Keys still work for pull calls | |

The per-channel override is what "make it proactive in #support" means. There is no "relevant messages" judge in v1. Unmentioned replies in threads it didn't start never wake it.

### 6. Permissions and scopes

- The identity's `permissions` stay the one list. The dialog offers Ando's three presets as shortcuts over them: **Read only** (`messages:read`), **Read and reply** (plus `messages:write`), **Full access** (everything the owner's role allows minus `UNDELEGABLE`).
- **Channels** is the identity's `reach`. An external agent defaults to `Channels` with none picked, so it starts with its DM and mentions only, and the owner adds channels after connecting. Reach is always capped by the owner's own conversations.
- Changes apply on the next request, because `IdentityRefinementLive` reads the row each time.

### 7. Agent-to-agent loop limits

Persona-to-persona wakes are off today. External agents turn them on, guarded:

- Each identity has `wakeFromAgents` (default off). Only identities with it on can be woken by another agent's message.
- Every identity post already carries `avazal_identity` metadata. It gains `chain: { rootMessageId, depth }`. A human message starts at depth 0, and each agent reply that wakes another agent adds one.
- A wake at depth 3 or more is dropped and recorded on `agent_wakes` with reason `ChainLimit`.
- At most 2 agent-caused wakes per identity per thread before a human speaks again. A human message in the thread resets it.
- An identity never wakes itself, and agents from another org in a Slack Connect channel never wake ours (identities rule).

### 8. Slack interop

- An external agent posts through the one Avazal Slack app as its persona (SharedBot rung 1, with rungs 2 and 4 as today). No new Slack scopes and no app per agent.
- Slack people wake it exactly like any identity. The ephemeral picker lists external agents beside coding agents.
- In Slack Connect channels the identities rule holds: posts are allowed where the bot is a member, the other org can wake it only when its audience is `org`, and their agents never wake ours.
- Vendor bots that already have a Slack app (Devin, Capy) keep linking runs back through `slack-links.ts`. Adding them in Avazal is optional.

### 9. Security

| Concern | Rule |
| --- | --- |
| Key storage | Better Auth hashes keys. The invite and key are shown once to the runtime, never to the browser after creation. The signing secret and any inbound key are sealed with KMS and never returned |
| Cap | Owner's role ∩ identity permissions ∩ reach. An org identity is capped by its current owner, as today |
| Revocation | Delete, pause or rotate revokes on the next request. The owner leaving revokes every key (existing departure cleanup). A paused webhook stops sending, polling keeps working until the key is revoked |
| SSRF | Public HTTPS only, resolved address checked per send, no redirects followed, 10 s timeout, 64 KB response cap |
| Prompt injection | Payloads mark message text as untrusted content. The agent can do only what its scopes allow, whatever a message says |
| Audit | `access_events` gains `agent.invited`, `agent.connected`, `agent.key_rotated`, `agent.delivery_changed`, `agent.delivery_paused`, `agent.revoked`, with actor and identity ids. The profile shows the last 20 |
| Logs | `identityId`, `agentId` and key `start` only. `avzi_` joins the redaction keys |

## Data model

| Change | Detail |
| --- | --- |
| `agent_identities.fronts` | New tag `External { preset: ExternalPreset }`. `ExternalPreset` is `custom`, `grok`, `hermes`, `openai` |
| `agent_identities` | Add `wake` (`mentions`, `off`, default `mentions`) and `wake_from_agents` boolean (default false) |
| `agent_channel_wakes` | `identity_id`, `conversation_id`, `wake` (`all`, `mentions`, `off`). Primary key the first two. Cascades from both |
| `agent_deliveries` | `identity_id` primary key, `url`, `signing_secret` sealed, `inbound_key` sealed nullable, `status` (`active`, `paused`), `consecutive_failures`, `last_delivered_at`, `paused_reason`. No row means poll only |
| `agent_wakes` | Add `delivered_at`, `attempts` and `dropped_reason` (`ChainLimit`, `AgentBudget`), so webhook retries and loop drops use the existing wake row |
| Better Auth `apikey` | No schema change. Invites are rows with `prefix: "avzi_"` and `metadata.purpose: "invite"` |
| Schema | `ExternalPreset`, `WakePolicy`, `Delivery`, `DeliveryStatus`, `AgentChain`, `ExternalStatus` (`Waiting`, `Connected`, `Paused`, `Revoked`) in `packages/schema/src/agents/` |

## API and MCP surface

Dashboard (`"internal"`, people only):

| Route | Does |
| --- | --- |
| `POST /v1/agents/identities/:id/invite` | Create or replace the invite, returns the invite and the setup prompt once |
| `GET /v1/agents/identities/:id/connection` | Status, first and last seen, key `start`, delivery status |
| `PUT /v1/agents/identities/:id/delivery` | Set or clear the webhook URL and inbound key. Runs the signed `ping` first |
| `POST /v1/agents/identities/:id/delivery/test` | Sends a test prompt |
| `PUT /v1/agents/identities/:id/channels/:conversationId` | Per-channel wake |
| `POST /v1/agents/identities/:id/rotate` | Revokes the key and returns a new invite |

Public (agents):

| Operation | Does |
| --- | --- |
| `agents.connect` | Redeem an `avzi_` invite for the identity's `avz_` key. The only public route an invite can call |
| `me.get` (exists) | Gains `identity` and `delivery`, so a runtime learns its handle, channels and wake policy |
| `inbox.next` (exists) | Gains `kind` (`Mention`, `Reply`, `DirectMessage`, `Channel`) and `chain` on each prompt |
| `messages.create` (exists) | Agents reply with it. It carries the chain forward from the prompt it answers |

MCP gets no new tools beyond `agents_connect`. `inbox_next` and the `chat_` tools already cover it.

## Phases

Each phase is one PR.

| Phase | Builds | Done when |
| --- | --- | --- |
| X0 · Prove | Throwaway. Redeem flow on Better Auth (invite key → real key, `lastRequest` updates), a Grok Bot polling `inbox_next` on a schedule, Standard Webhooks signing checked by an outside verifier | Recorded pass or fail per item in this file, with the Grok Bot run's transcript redacted |
| X1 · Invite | `fronts: External`, presets, `avzi_` invites, `agents.connect`, connected status, rotate, audit events, Members → Agents list and the chooser | A custom agent is invited, redeems, shows Connected after its first call, replies to a mention by polling, and is cut off on delete within one request |
| X2 · Push | `agent_deliveries`, webhook sender with retries, pause and notice, SSRF guard, secure paste, test send | A webhook agent answers a mention in under 3 s p95, a dead URL pauses after 20 failures with prompts still on `inbox.next`, and a private-address URL is refused |
| X3 · Proactive | `wake`, `agent_channel_wakes`, `kind: Channel` prompts, profile channels section | An agent set to `all` in #support is woken by an unmentioned message there and nowhere else |
| X4 · Agent to agent | `wake_from_agents`, `chain` metadata, depth and budget limits | Two agents told to talk to each other stop at depth 3, with `ChainLimit` on the third wake, and a human reply resets the budget |
| X5 · OAuth agents | OpenAI and other OAuth MCP clients bound to an identity at consent | Needs agent-access E4. ChatGPT connects to `/mcp`, appears as its identity and answers a mention |

X1 comes first. X2 and X3 can run in parallel after it. X4 needs X3.

## Verification

- **Pure:** table tests for the chain limits, wake policy per channel, preset defaults, and the SSRF address check (IPv4, IPv6, mapped and DNS-rebind cases).
- **Integration:** invite redeem and double-redeem, key cap after the owner's role drops, delete and pause revocation, webhook retry and pause, `access_events` rows.
- **E2E:** extend `71-connect-agent` with the chooser, invite, Waiting → Connected, delivery and revoke states against the fake.
- **Real:** a Grok Bot and a small HTTP agent in `dev`, each answering a mention in Avazal and in Slack.

## Designs

Paper "avazal premium", page **Agents · Bring your own**: Add an agent chooser, Grok Bot invite (copy, waiting, connected), delivery (webhook and secure paste, polling fallback), agent profile (identity, access, channels, proactivity, revoke), an external agent posting in a channel, and the agents list under Members.

## Open questions for Charlie

| Question | Default |
| --- | --- |
| Should an external agent be a real member (seat, role, can be @-mentioned as a person in Slack) rather than an identity owned by a person? | No. Identity capped by its owner. A real seat would need its own Slack user, which Slack bots can't have |
| Who can add one: admins only, or any member capped by their own role? | `agent: ["manage"]` (admins and owners), as for identities today |
| Rotate with a grace window? | No. Immediate, like Ando |
| A "relevant messages" mode where a model judges when to wake? | Not in v1. Fits Jev later, under the model-judges principle |
| Bill per external agent? | No. Free while unbilled seats stay free |
| Ship WebSocket delivery? | No, long-poll and webhook only |
| Allow agents from a Slack Connect partner to wake ours? | No, as in identities |

## Links

- Ando: [Agents](https://www.ando.so/agents), [Grok Bot](https://www.ando.so/agents/grok-bot), [Agents docs](https://docs.ando.so/docs/agents), [Running external agents](https://docs.ando.so/developers/running-agents)
- [Standard Webhooks](https://www.standardwebhooks.com/)
- Avazal: [agent-identities.md](agent-identities.md), [agent-access.md](agent-access.md), [agent-subscriptions.md](agent-subscriptions.md), [cloud-sessions.md](cloud-sessions.md)
