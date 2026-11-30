# Chat requests: asks, bugs and reminders

Status: proposed, 2026-11-21. Nothing here is built. Tracking (`chat_tracking`) is implemented by the assistant plan, [`slack-app-implementation.md`](slack-app-implementation.md) S5, with extra columns for runs, PRs and the reply sent. That plan builds only the slice it needs, and the rest of this one still holds. Companion to `chat-priority.md`: priority decides *how loudly* a message reaches each person; this plan decides *whether a message is still owed something* and by whom.

## Recommendation

One shared primitive, **tracking**, that any message can carry after the fact. A tracked message has a team-defined **kind** (Ask, Bug, or whatever the channel calls things), one of three **states** (open, claimed, done), an optional **owner** and an optional **nudge** time. It is not a new message type: the message stays an ordinary Slack message, and tracking sits on top of it.

By default, tracking is stored in the reactions teams already use (👀 means someone's on it, ✅ means done, 🐛 means it's a bug). Slack users therefore see and change the same state without installing anything, and Avazal picks up a team's existing habit on day one. Teams can change those emoji in settings. Tracking is off until a channel turns it on, and personal reminders keep working everywhere as they do today.

## What the research says

| Source | Lesson | What we take |
|---|---|---|
| Slack, [triage channels](https://slack.com/help/articles/360000384726-Prioritize-tasks-quickly-with-triage-channels) and [how Slack uses emoji](https://slack.com/blog/productivity/some-of-the-ways-we-use-emoji-at-slack) | 👀 to claim and ✅ to close, with 🐛 for "bug logged". The vocabulary is per channel, in a pinned guideline | Reactions are the storage, and the vocabulary is per-channel configuration |
| [The Ack pattern](https://www.mikefrancis.dev/blog/ack-pattern/) and [Mursa](https://www.mursa.me/blog/slack-emoji-reactions-workflow) | Teams converge on the same two or three reactions and spread them to other departments. The value is shared meaning, not the emoji itself | Ship 👀/✅ as the default, and let teams rename them |
| Zulip, [resolve a topic](https://zulip.com/help/resolve-a-topic) | One binary "resolved" state plus an `-is:resolved` filter covers support, incidents and questions, without a ticket tracker. Who can resolve is configurable per channel | Keep states minimal, make "open" a filter, and make who can close a channel setting |
| Discord, [forum tags](https://support.discord.com/hc/en-us/articles/6208479917079-Forum-Channels-FAQ) | Up to 20 tags per channel, moderated tags such as "Solved", and an optional "require a tag" flag | Kinds are per channel, capped, and optionally required |
| Linear, [Asks](https://linear.app/docs/linear-asks-slack) and [Triage](https://linear.app/docs/triage-manage-unplanned-work) | Lower the friction to file. Intake by 🎫 reaction, by `/ask`, or on every message in a channel. Keep unreviewed work separate. Config is per channel, and admins decide who manages it | Three intake modes (mark, slash, every message). Anything heavier is handed to the tracker |
| [Clay's bug process](https://linear.app/customers/clay) | Every bug lands in one channel, then one triage queue. The tracker is the system of record | Chat is intake. We never become the system of record for bugs |
| [Mio on Slack→Linear triage](https://www.mio.xyz/blog/customer-feedback-triage-slack-linear) | "The goal is a better decision, not turning every message into a ticket." Keep the observation separate from the interpretation | Tracking is opt-in per message, and AI can suggest but not decide |
| Slack, [Later](https://docs.slack.dev/changelog/2023-07-its-later-already-for-stars-and-reminders) and [Lists](https://slack.com/help/articles/27655266116627-Slack-lists--Collect-and-triage-requests) | Slack merged saved items and reminders into Later (in progress, archived, completed). Lists with fields, forms and assignees are the heavy option | Reminders stay personal Later items. Lists-style custom fields are out of scope |

The pattern is consistent: **small shared vocabulary, per-channel configuration, reactions as the interoperable layer, a real tracker for anything heavier.** The failures these articles describe come from too much structure (forms nobody fills in, statuses nobody updates) or from none at all (no way to tell whether anyone saw the request).

## What exists to build on

- **Personal reminders:** `chat_later` already stores in-progress, archived and completed items with a `remind_at`. It syncs both ways with Slack's Later (`packages/chat/src/repositories/messages/chat-later.ts`), and due reminders become notices (`packages/chat/src/repositories/notices/notice-reminders.ts`). No new reminder primitive is needed.
- **Reactions:** these are synced in `packages/db/src/schema/chat/reactions.ts` and written back to Slack as the acting person (`packages/chat-sync/src/services/writes/chat-writes.ts`, `chat.react`/`chat.unreact`).
- **Priority rules:** `chat-priority.md` defines rules with scopes, conditions, levels and a single-member `Action` union that's designed to grow.
- **Object refs:** `packages/schema/src/refs/` is the place a "Sent to Linear" link would resolve and render.

## Three jobs, kept separate

| Job | Who sees it | Primitive | Status |
|---|---|---|---|
| "Remind me about this" | Only me | Later + `remindAt` | Exists. Add "unless someone replies" (below) |
| "Someone asked for something, and is it handled?" | The channel | **Tracking** | This plan |
| "This is a real piece of work" | The team, in their tracker | Linear or GitHub issue, linked back | Send to Linear, later phase |

Mixing these jobs together is how chat tools become opinionated. A personal reminder should never show up on the team's board, and a team ask should never require a ticket.

## The primitive

```ts
const TrackState = Schema.Literal("open", "claimed", "done");

const Tracking = Schema.Struct({
  message: MessageKey,
  kind: KindId,
  state: TrackState,
  owner: Schema.optional(MemberId),
  requester: MemberId,
  nudgeAt: Schema.optional(Schema.DateFromSelf),
  source: Schema.Literal("reaction", "avazal", "rule", "channel"),
  openedAt: Schema.DateFromSelf,
  closedAt: Schema.optional(Schema.DateFromSelf),
});
```

The core is deliberately fixed, so every surface can rely on it:

- **Three states.** Open (nobody has it), claimed (someone said they're on it) and done. "Won't do" is done with an optional thread reply, as in Zulip. No custom statuses: once a team needs "in review" or "blocked", it needs a tracker.
- **One owner.** The claimer. Reassigning is an Avazal action, and Slack users see the claimer's 👀.
- **Requester.** The message author by default. When a teammate tracks a customer's message, the requester is still the customer, so "Customer asked" stays true.
- **No priority field.** Priority belongs to rules (`chat-priority.md`) and is resolved per person. A tracked bug can be urgent for on-call and normal for everyone else.
- **No custom fields.** Teams that need fields have Linear, Lists or a form.

### Kinds: the configurable part

```ts
const Kind = Schema.Struct({
  id: KindId,
  name: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(24)),
  emoji: Schema.optional(EmojiName),
  responders: Schema.optional(Audience),
  nudgeAfter: Schema.optional(Schema.Duration),
});
```

A kind is the team's own word for something. Each channel has up to 8. A kind's emoji, if it has one, lets Slack users track a message by reacting with it (🐛 makes a message a Bug, 🙋 makes it an Ask). Responders are who claims it by default, and who gets nudged. Presets are only starting points, editable after creation:

| Preset | Kinds | Typical channel |
|---|---|---|
| Requests | Ask 🙋 | #ops, #design-requests |
| Bugs | Bug 🐛, Question ❓ | #bugs, #eng-help |
| Support | Bug 🐛, Question ❓, Feedback 💬 | Customer Slack Connect channels |
| Custom | none | Anything |

### States live in reactions

Each workspace has a **vocabulary**, and channels can override it:

```ts
const Vocabulary = Schema.Struct({
  claimed: EmojiName,
  done: EmojiName,
});
```

The default is `eyes` and `white_check_mark`. Some teams use `heavy_check_mark`, `done` or a custom emoji, so this is the first setting people see.

The state is derived, not stored independently: **reactions win.**

- Any vocabulary or kind reaction on a tracked-channel message tracks it. That keeps today's Slack habit working, including for people who never open Avazal.
- The first `claimed` reactor becomes the owner, unless an owner was set in Avazal.
- A `done` reaction closes the item. Removing every `done` reaction reopens it.
- Actions in Avazal write the matching reaction as the acting person: "I'm on it" adds 👀, and "Done" adds ✅. Slack and Avazal therefore agree without anything new in Slack.
- Assigning someone else, setting a nudge or choosing a kind without an emoji is Avazal-only. Slack users simply don't see it.

Avazal never posts a bot message or adds a reaction as someone who didn't act. That's the line that stops tracking from leaking our opinions into the team's Slack.

### Channel settings

```ts
const ChannelTracking = Schema.Struct({
  enabled: Schema.Boolean,
  kinds: Schema.Array(Kind).pipe(Schema.maxItems(8)),
  vocabulary: Schema.optional(Vocabulary),
  intake: Schema.Literal("marked", "every-message"),
  askForKind: Schema.Boolean,
  whoCanClose: Schema.Literal("anyone", "owner-or-requester"),
  nudgeInThread: Schema.Boolean,
});
```

| Setting | Default | Why |
|---|---|---|
| `enabled` | off | Nothing changes until a team asks for it |
| `intake` | `marked` | Only messages someone marks are tracked. `every-message` (Linear's Advanced Asks) suits dedicated intake channels such as #bugs: each new top-level message opens an item, but replies never do |
| `askForKind` | off | Discord's "require tag". When on, the composer in this channel offers a kind picker after sending, without blocking the send |
| `whoCanClose` | `anyone` | Zulip restricts closing per channel. Tighter teams pick owner-or-requester |
| `nudgeInThread` | off | Nudges are in-app by default. Turning this on posts a thread reply in Slack, as the person who configured it, so it isn't an anonymous bot |

Anyone in the channel can change these settings. As with team rules, every change is versioned with who made it and can be restored. Workspace admins can lock the vocabulary so every channel uses the same emoji.

## Reminders

Three kinds, using two existing pieces:

1. **Remind me** (exists): Later with `remindAt`, synced with Slack.
2. **Remind me unless someone replies** (new, personal): a Later option, `until: "reply"`. If anyone other than me replies in the thread before `remindAt`, the item completes quietly. This is the Gmail-style nudge for "I asked something, did anyone answer?", and it's the most common reminder people set by hand. It's Avazal-only, because Slack's Later has no equivalent, so it isn't written back.
3. **Nudge** (new, shared): a tracked item that is still open, with no owner, after its kind's `nudgeAfter` time notifies the responders once. A claimed item that is still not done after a second `nudgeAfter` notifies the owner once. There's never more than one nudge per step, and nudges respect each person's notification settings, so they're `attention` and not `urgent` (see below).

The requester is notified when an item is claimed and when it's done. That's the "did anyone see this?" loop the 👀/✅ habit exists to close, and it's the single most valuable notice in the plan.

## How it meets priority rules

> Superseded by [`ambient.md`](ambient.md) → Launch effects. `Track` joins the effect list after launch as one more MCP tool.

`chat-outcomes.md` turns `Track` and nudges into effects (`Track`, `FollowUp`) that a rule can apply automatically or suggest, exposed as MCP tools.

Tracking and priority stay separate primitives, joined in two places, both additive to `chat-priority.md`:

- **Action:** `Track { kind }` joins the `Action` union. "In #support, when a customer reports something broken, track it as Bug" is then a rule, and Try shows what it would have caught. A rule can track a message, but it can't claim or close one. Those stay human, like adding a reaction.
- **Condition:** `Tracked { state, kind?, olderThan? }` joins the conditions. "Open Bugs with no owner for 2h → urgent for @oncall" is then a team rule, so escalation reuses the levels, audiences, opt-outs and guards that already exist, rather than adding a second escalation system.

The built-in "Customer asked" rule can suggest tracking (shown as a one-click "Track as Ask" on the reason chip) but never applies it by itself. Here the AI suggests and the person decides, as Mio recommends.

## Surfaces (Paper first)

- **On the message:** a quiet chip below the message, such as `Ask · open`, `Bug · Dana's on it` or `Done`, at the same weight as the priority reason. Reaction pills render as they do now. Hovering the chip shows the actions: I'm on it, Assign…, Done, Remind me…, Change kind.
- **Message menu:** Track as ▸ (the channel's kinds), and Remind me ▸ (In 1 hour · Tomorrow · Unless someone replies…).
- **Channel header:** an `Open · 3` filter on tracked channels, like Zulip's `-is:resolved`. Search gains `is:open`, `is:claimed`, `is:done`, `kind:bug` and `owner:me`.
- **Priority view:** a "Yours" group for items you own, and "Waiting on others" for items you requested that are still open. Nothing new in the sidebar: Priority is already the one destination.
- **Channel settings → Tracking:** pick a preset, then edit kinds, vocabulary, intake and nudges. A live preview shows the last 7 days of messages that would have been tracked under these settings.
- **Send to Linear (later):** "Send to Linear…" on a tracked item creates the issue, posts the link in the thread as the person, and marks the item done with the issue as its ref. When the brain has already linked the message to an issue (`ambient.md`), the item shows that link instead. Linear's own Asks integration stays fine for teams that already use it, and we read its 🎫 reaction like any other kind emoji.

## Storage

| Table | Columns | Notes |
|---|---|---|
| `chat_tracking` | `conversation_id`, `message_id` (PK), `organization_id`, `workspace_id`, `kind_id`, `state`, `owner_member_id`, `requester_member_id`, `nudge_at`, `source`, `opened_at`, `closed_at`, `updated_at` | Same-tenant FKs as `chat_later`. State is recomputed from reactions on every reaction change |
| `chat_tracking_config` | `conversation_id` (nullable, null means workspace default), `body`, `version`, `edited_by`, `updated_at` | Kinds, vocabulary and intake |
| `chat_tracking_config_versions` | `config_id`, `version`, `body`, `edited_by`, `at` | History and restore |
| `chat_later.until` | `reply` or null | The reply condition for personal reminders |

`deriveTracking(config, reactions, avazalEvents) → Tracking | null` is a pure function and the heart of the module. It gets table tests: the claim, close, reopen and multiple-claimer orderings, a custom vocabulary, kind emoji, `every-message` intake, and a reaction from someone who can't close.

## Rollout

> Superseded by [`ambient.md`](ambient.md) → Rollout, for T3 and T4 (rule actions, and Send to Linear, a person's own outward action). T0 to T2 still hold.

| Phase | Ships | Visible |
|---|---|---|
| T0 | `deriveTracking`, config schema, tables, and a dev page showing what existing 👀/✅ reactions in our workspace would derive | Dev page |
| T1 | Channel settings with presets, chips, the message menu, the `Open` filter, search terms, writing reactions back, and claimed/done notices to the requester | Yes |
| T2 | "Unless someone replies" reminders, nudges, and the Priority view groups | Yes |
| T3 | The `Track` action and `Tracked` condition in priority rules | Yes |
| T4 | Send to Linear / GitHub through object refs | Yes |

T0 is worth doing first because it shows, on real data, whether reactions are reliable enough to be the storage: how often 👀 is never followed by ✅, and how many channels already use the pattern.

## Not doing

- A message type chosen while composing. It adds friction exactly where Linear says to remove it, and Slack messages can't carry one anyway.
- Custom statuses, fields or forms. That's Lists or Linear.
- Bot posts or reactions made on anyone's behalf.
- Tracking replies inside a thread as separate items. The thread root is the item.

## Open questions

- Should "done" also complete the requester's own Later item for the same message? It probably should, quietly.
- With `every-message` intake, should messages from bots and integrations (Sentry, form workflows) be tracked? They're excluded from priority rules, but they're often exactly what #bugs channels contain. This could be a per-channel "include apps" switch.
- Is 8 kinds per channel the right cap? Discord allows 20, but it's a forum product.
