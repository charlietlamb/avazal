# Slack app spec

Source: Paper file `01M8J2HGVJV68BAQQCHM2VS245` ("Avazal · Slack assistant + Triggers v2"), page `p-3-0` "Slack + sharing", boards `1-1` App Home, `D4-1` DMs, `OB-1` Shortcut modal, `ZV-1` Edit draft. Build plan: `docs/plans/slack-app-implementation.md` (SA) D0, S1, S2, S4, S5, S6. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the fixtures and code.

Every layout below has one fixture in `packages/slack/fixtures/blocks/`. The render functions in `packages/slack/src/render/*` are tested against them, the S1 schema test decodes every one, and `slack:home` publishes `home.json` to the dev workspace. Fixtures use the dev workspace (`T0CB9435L4X`, `#support` is `C0CBZASTGE8`) and the board's cast (Charlie at Autumn, Lena Fischer and Leo Park at Mintlify, Priya Raman, Daniel Ortiz). Ids in fixtures (`chcv_support`, `chdr_csv_export`, `aask_csv_export`, `trg_bug_acks`) are readable stand-ins, not real rows.

## Rules for every surface

| Rule | Value |
|---|---|
| Blocks | `header`, `section` (text, `fields` or `accessory`), `context`, `actions`, `divider`, `rich_text`, `data_table`, `input`. No `attachments`, so nothing ever sets `color`. |
| Elements | `button`, `overflow`, `static_select`, `plain_text_input`, and `action_cell` (one button) inside `data_table` (SA S1, §2 #12). The modals also draw `radio_buttons`, which isn't in that set yet (Gaps). Selects are filled when the view opens, at most 100 options; nothing uses `external_select`. |
| Limits | Header 150, section text 3,000, button text 75, button `value` 2,000, option `value` 150, `block_id` and `action_id` 255 and unique within a view, `private_metadata` 3,000, modal title 24, 100 blocks in Home, 50 in a message or modal. The schemas in `packages/schema/src/slack/*` enforce them as filters. |
| Intents | A button's `value` is `Schema.encode(Schema.parseJson(AssistantIntent))`: `{"_tag":"Call","action":{"tool":…,"input":…}}` or `{"_tag":"OpenModal","kind":…,"ref"?,"draftId"?}`. Its `action_id` is the intent tag plus a suffix (`Call:done-0`, `OpenModal:edit`). A modal's `private_metadata` carries its `OpenModal` intent the same way. |
| Links | A button that only opens a URL has `action_id` `link:<suffix>` and no `value`; Slack still sends `block_actions`, which `SlackInteractions` acknowledges and ignores. |
| Ask blocks | A block whose controls act on one ask has `block_id` `ask:<conversationId>:<messageId>`. Buttons, which hold 2,000 characters, carry the full input. The overflow menus' options (150 characters) carry only the mark, and `SlackInteractions` merges the ask from the `block_id` through `withAskRef` (SA §S1). |
| Asks | An ask links to its Slack permalink, `https://<domain>.slack.com/archives/<channel>/p<ts without the dot>`, and is shown in curly quotes as the author wrote it, never paraphrased. |
| Times | Absolute times use Slack's `<!date^<unix>^<format>|<fallback>>`, so each viewer sees their own zone. Relative ages in tables ("1h", "Yesterday") are computed at render time; Home is republished on every change and carries an "updated" stamp. |
| Copy | Sentence case, no exclamation marks, no emoji other than the reaction names the member chose. The member's own reaction emoji render by name (`:eyes:`), from `reactionTriggers`. |
| Who gets it | DMs go only to members who opened Home or signed in (SA S4). Nobody else is messaged. System messages come from the Avazal bot, never as a member. |
| Fallback | Every message has `text`, the line a notification or screen reader shows. It never contains more than the first block says. |

## Index

| Fixture | Board | Surface | From | Template, step key |
|---|---|---|---|---|
| `home.json` | `1-1` | App Home, populated | `renderHome(HomeModel)` | `views.publish`, `RefreshHome` |
| `home-empty.json` | `1-1` "Nothing owed yet" | App Home, nothing owed | `renderHome` | same |
| `home-signed-out.json` | `1-1` "Member not signed in" | App Home, not a member | `renderHome` with `signedIn: false` | same |
| `dm-welcome.json` | `D4-1` Welcome · installer only | DM | `welcome` | `welcome:<userId>` |
| `dm-urgent.json` | `D4-1` Urgent ask | DM | `urgent` | `urgent:<conversationId>:<messageId>:<userId>` |
| `dm-run-needs-you.json` | `D4-1` Agent run needs you | DM, pending ask (Approve card) | `agent_report`, outcome `asks` | `run:<runId>:asks:<seq>` |
| `dm-run-report.json` | `D4-1` Agent report · from a schedule | DM | `agent_report`, outcome `finished` | `run:<runId>:finished:<seq>` |
| `dm-run-failed.json` | `D4-1` Agent run failed | DM | `agent_report`, outcome `failed` | `run:<runId>:failed:<seq>` |
| `dm-draft-ready.json` | `D4-1` Draft ready | DM | `draft_ready` | `draft:<trackingKey>:<shipmentKey>` |
| `dm-draft-sent.json` | `D4-1` Draft ready · after Send | the same DM, updated in place | `chat.update` on `{dmChannel, dmTs}` | — |
| `dm-draft-exists.json` | `D4-1` Draft ready · you already have a draft there | DM | `draft_ready` when `ChatDrafts.offer` placed nothing | `draft:<trackingKey>:<shipmentKey>` |
| `dm-trigger-paused.json` | `D4-1` Trigger paused · owner only | DM | `trigger_paused` | `trigger:<triggerId>:paused:<since>` |
| `dm-pick-agent.json` | `D4-1` Pick a default agent · first agent reaction | DM | 🤖 with no `defaultAgent` (S5) | — (a reply to the reaction, not a notice) |
| `dm-turn-on.json` | `D4-1` Rule an agent created · Turn on | DM | trigger saved off by an agent (TV A4) | — |
| `dm-describe.json` | `D4-1` Describe a rule in the DM | DM reply | `Triggers.describe` → `Drafted` (TV A5b) | — |
| `dm-describe-clarify.json` | `D4-1` Describe a rule · Clarify | DM reply | `Triggers.describe` → `Clarify` | — |
| `dm-describe-saved.json` | `D4-1` Describe a rule · Saved | same DM reply, updated | Save → `Triggers.create` | — |
| `dm-describe-limited.json` | `D4-1` Describe a rule · too many | DM reply | `RateLimited` (DS-07) | — |
| `dm-describe-off.json` | `D4-1` Describe a rule · triggers aren't on | DM reply | `triggers` off (FF-05) | — |
| `modal-shortcut-claim.json` | `OB-1` Claim | modal | `avazal_actions` shortcut | — |
| `modal-shortcut-start-agent.json` | `OB-1` Start agent | modal, same view updated | radio change → `views.update` | — |
| `modal-shortcut-watch.json` | `OB-1` Watch for ship | modal | same | — |
| `modal-shortcut-link.json` | `OB-1` Link to issue | modal | same | — |
| `modal-pick-agent.json` | `OB-1` Start agent fields, no Action group | modal | Start agent on an urgent DM | — |
| `modal-edit-draft.json` | `ZV-1` | modal | Edit on a draft DM | — |

## App Home (`1-1`)

`views.publish` for one member. Sections in order; a section with nothing to show is left out, except Owed, which always shows.

| Block | Content | Fixture `block_id` |
|---|---|---|
| `header` | "Owed" | `owed` |
| `context` | "Asks waiting on a reply · updated <time>" | `owed-updated` |
| `section` | "*Yours* · <counts.yours>" | `owed-yours` |
| `data_table` | caption "Yours"; columns Ask (rich text link to the permalink, the ask's first line), From ("<name>" or "<name> · <their workspace>" for an external author), Where ("#channel" or "Direct message"), Waiting (age), Action (`Done`, `owed_mark {conversationId, messageId, mark: "done"}`); at most 5 rows (`HomeModel.yours`) | `owed-yours-table` |
| `section` + `context` | "*Customers waiting* · <counts.customers>", then "Owed to the whole team until someone replies or claims it" | `owed-customers`, `owed-customers-note` |
| `data_table` | caption "Customers waiting"; the same columns, Action `Claim` (`tracking_claim {conversationId, messageId}`) | `owed-customers-table` |
| `divider`, `header`, `context` | "Setup", "<done> of 5" | `setup` |
| `section` | the steps in order, "✓  " when done and "○  " when not: "Slack account connected", "App installed in <workspace>", "First owed ask cleared" (not done: "Clear your first owed ask"), "Claim an ask — react :<claim emoji>: on a thread, or use *Avazal actions* on a message" | `setup-steps` |
| `section` | "○  Choose what Avazal can DM you", accessory link button "Review" → `/settings/notifications`. Shown until `notifications_reviewed` is done | `setup-notifications` |
| `divider`, `header`, `context` | "In flight", "Asks you claimed, until the customer is told" | `flight` |
| `section` per ask | "*<permalink|ask title>*\n<author> in #channel"; accessory: "Review reply" (`OpenModal edit_draft` with the draft) when a reply is drafted, otherwise an overflow (Mark done, Not mine) on a claimed or working ask, nothing once told. Mark done is `owed_mark done`, which takes the ask off Owed; whether it also closes the tracking row is in Gaps | `ask:<conversationId>:<messageId>` |
| `context` per ask | the stage line "Claimed › Shipped › Told", the current stage in bold, then what's happening: "Avazal is working", "PR #1284 merged 20m ago · reply drafted", "Replied Nov 26", and the issue key | `flight-stage-<n>` |
| `divider`, `header` | "Settings" | `settings` |
| `section` | "*DM me urgent asks*\nOff · they show here and in Avazal" or "On", accessory "Turn on"/"Turn off" → `settings_update {notices: {urgent: {slackDm}}}` | `settings-urgent` |
| `section` | "*DM me about my agents, drafts and reports*\nOn" or "Off", accessory "Turn off"/"Turn on" → `settings_update {notices: {agent: {slackDm}}}` | `settings-agent` |
| `section` | "*Default agent*\nRuns when you react :<run emoji>:", accessory `static_select` (Avazal, then the member's connected agents), each option `settings_update {defaultAgent}` with an `AgentPick` (`{"connectionId":"acred_…","targetId":null}`) or `"avazal"`; a pick fits the 150-character option value | `settings-default-agent` |
| `section` | "*Reactions*\n:<claim>: claim · :<run>: start agent · :<watch>: watch for ship · :<done>: done", accessory link "Edit on web" → `/settings/slack` | `settings-reactions` |
| `context` | "Avazal reads your reactions and adds nothing to a message unless you turn that on." | `settings-note` |

**Nothing owed yet** (`home-empty.json`): the Owed header and stamp, then "New asks show up here as they arrive." (SA S3, no backfill), then Setup and Settings as above. In flight is left out when empty.

**Member not signed in** (`home-signed-out.json`): one `section`, "Sign in with Slack to see what you owe.", with a primary link button "Sign in with Slack" → `/sign-in/slack`. This is a page the person opened, so it isn't a prompt (SA S4).

The board draws the Action column with no header; `data_table` header cells need text, so it reads "Action".

## DMs (`D4-1`)

Each is a `BotMessage { text, blocks }` posted with `SlackSurfaces.postBlocks`. The board's grey context line under each card is a `context` block.

| Fixture | Blocks |
|---|---|
| Welcome | section "Hi <first name>, Avazal is set up in <workspace>."; section "Your Home tab lists the asks you still owe a reply to. Claim one with a reaction, and when the fix ships I'll draft the reply for you to send. Nothing is posted in a channel unless you turn it on."; actions: "Open Home" (primary, `slack://app?team=<team>&id=<app>&tab=home`), "Choose what I DM you" (→ `/settings/notifications`); context "Only you got this. Teammates hear from Avazal once they open its Home tab." |
| Urgent ask | section "*Urgent from <author> at <their workspace>* in <#channel>"; section the ask in quotes; actions (`block_id` `ask:…`): "Claim" (primary, `tracking_claim`), "Start agent" (`OpenModal pick_agent` with the ref), "View thread" (permalink), overflow Done, Snooze until tomorrow, Not mine, Not an ask (`owed_mark`, mark only; Gaps); the render computes the snooze `until` as 9:00 tomorrow in the member's Slack `user.time_zone` (the fixture fixes it at `2026-11-29T09:00:00Z`); context "Nobody has claimed it yet · you get urgent DMs because you turned them on in Home", or "Claimed by <name>" once someone has |
| Agent run needs you | section "*<agent> wants to <question>* for <issue link> · <issue title>"; section `fields` from the ask's detail (the fixture: Where, Pull request, Reply); actions "Approve" (primary, `asks_decide {askId, decision: "approved"}`, so it goes through `Asks.decide`: an expired ask stays unanswered, the run gets `Answered` and returns to `working`, and the agent makes its stored call once through `RunGate`; never a person-run `Call` of the stored `AskAction`, which posts twice, BD-013), "Deny" (`asks_decide {askId, decision: "dismissed"}`), "View run" (→ `/agents?run=<runId>`, later `/o/arun_…`, S9d); context "You started this run from <author>'s message in <#channel>" |
| Agent report | section "*<report title>*"; `rich_text` bullet list of the report's items, links kept; context "Your rule "<rule name>" · Edit rule" (→ `/settings/triggers?trigger=<id>`) for a trigger run, "You started this run on <issue>" otherwise |
| Agent run failed | section "*<agent> failed · <task title>*\n<reason>"; actions "View run"; context "You started this run on <issue>" |
| Draft ready | section "<PR link> merged, so <author>'s ask is fixed. Here's a reply for <their> thread:" (for Linear: "<issue key> is done, so …"); section the draft in quotes; actions "Send" (primary, `tracking_send {draftId}`), "Edit" (`OpenModal edit_draft`); context "Posts as you in the thread in <#channel>" |
| Draft ready · after Send | the same message, updated: Send and Edit are gone, and the context reads ":white_check_mark: Sent in <#channel> at <time> · View message". A failed send keeps the buttons and replaces the context with the reason |
| Draft ready · you already have a draft | section "<PR link> merged, so <author>'s ask is fixed."; section "You have a draft in that thread already, so I left it alone. Open the thread in #channel". No Send (SA S6, DR-01) |
| Trigger paused | section "*<rule name> paused*\n<`PAUSE_LABEL[reason]`>" ("Key revoked", "Until midnight", "No credits"); actions "Open trigger" (→ `/settings/triggers?trigger=<id>`) |
| Pick a default agent | section "Which agent should start work when you react to a message? I'll use it from now on, starting with <author>'s ask in <#channel>."; actions (`block_id` `ask:…`), one button per agent, the first primary, each `tracking_start {conversationId, messageId, agent}` with an `AgentPick` or `"avazal"` (proposed, Gaps): it starts the reaction's ask with that agent (S5 `startRun`) and writes `defaultAgent`, and the message is updated to "Started <agent> on <author>'s ask"; context "Avazal runs on your team's credits · change it any time in Home" |
| Rule an agent created | section "<agent> added a rule while working on <issue>. It stays off until you turn it on."; section "*<rule name>*\n<rule as a sentence>"; actions "Turn on" (primary, `triggers_set_enabled {triggerId, enabled: true}`), "Edit" (→ the rule in Triggers), "Delete" (`triggers_remove`); context "Added by <agent> · agents can write rules but can't turn them on" |
| Describe a rule | the member's message in the bot DM, then the bot's reply: section "*<rule as a sentence>*" and the prompt; actions "Save" (primary, `triggers_create` carrying the `TriggerDraft`), "Edit" (→ `/settings/triggers?describe=<words>`), "Cancel" (inline, the message becomes "Cancelled. Nothing was saved."); context "Nothing runs until you save · Edit opens it in Triggers", then the describer's notes. When Save's value would pass 2,000 characters, Save is left out, Edit is primary and the context reads "Too long to save from Slack · Edit opens it in Triggers to save" |
| Describe · Clarify | section "*<question>*"; actions one button per choice (`triggers_describe {text: <words>\n<choice>}`), "Cancel"; context "Pick one, or describe it again with more detail · nothing was saved" |
| Describe · Saved | the same message, updated: section the rule; actions "Open in Triggers" (→ `/settings/triggers?trigger=<id>`); context "Saved · it's on" or "Saved · it stays off until you turn it on in Triggers". A refused Save (a team rule from a member who isn't an admin) keeps the rule with Edit and Cancel and says "Not saved · <reason>" |
| Describe · too many | section "You've described a lot of rules in the last minute. Try again in <n> seconds."; context "Nothing was saved" (DS-07, shared with the web box) |
| Describe · triggers aren't on | section "Triggers aren't on for <workspace> yet. We'll let you know when they are."; context "Nothing was saved" |

## Modals

**Avazal actions** (`OB-1`), opened by the `avazal_actions` message shortcut on the inline lane while the `trigger_id` is live. Title "Avazal actions", close "Cancel", `private_metadata` `OpenModal shortcut` with the message ref. Blocks: context "<author> at <their workspace> in <#channel> · <time>"; section the message in quotes; `input` "Action", `radio_buttons` with `dispatch_action` (Claim it, Start an agent, Watch for the fix to ship, Link to an issue); a divider; then the chosen action's fields. Changing the radio calls `views.update` with the same blocks and the new fields; no state lives anywhere but the view.

| Action | Fields | Submit | Submits to |
|---|---|---|---|
| Claim it | section "It moves to In flight in your Home and off Customers waiting for everyone else." | "Claim" | `tracking_claim` |
| Start an agent | `input` "Agent", radio (the default first with "Your default", then the member's agents); `input` "Instructions", optional, multiline, hint "The message and its thread go with it. The run's asks come to you in a DM." | "Start <agent>" | `Tracking.startRun` with the picked agent; also writes `defaultAgent` when none is set |
| Watch for the fix to ship | `input` "Pull request or issue", `static_select` of open PRs in the connected repos and Linear issues, read when the modal opens (at most 100), hint "Open PRs in <repo> and Linear issues"; section "When it merges, you get a reply to <author> in a DM to send or edit." | "Watch" | `tracking_claim` (🔔 path, no claimed signal) plus `Tracking.link` |
| Link to an issue | `input` "Issue", `static_select` of open Linear issues, read when the modal opens; section "The link shows in Avazal and in your Home. Nothing is posted in Slack." | "Link" | `Tracking.link` |

**Start an agent** (`modal-pick-agent.json`), opened by Start agent on an urgent DM: the same ask header and the Start an agent fields, title "Start an agent", no Action group.

**Edit reply** (`ZV-1`), opened by Edit on a draft DM or Review reply in Home: title "Edit reply", submit "Send", close "Cancel", `private_metadata` `OpenModal edit_draft {ref, draftId}`. Blocks: context "<author> at <their workspace> in <#channel> · <date>"; section the ask in quotes; `input` "Your reply", multiline, prefilled with the draft, max 3,000, hint "Posts as you in the thread. Fixed by <PR or issue>." Submitting saves the draft and sends it once (`tracking_send`), then updates the DM to "Sent" (DR-06). An empty reply returns `response_action: errors` on `reply`.

## Data

| Surface | Reads | Writes |
|---|---|---|
| App Home | `AssistantHome.model(viewer)` → `HomeModel` | `owed_mark`, `tracking_claim`, `settings_update` |
| DMs | the `Notify` receipt and its effect (`SentNotices` for title and body) | `tracking_claim`, `owed_mark`, `tracking_send`, `settings_update`, `triggers_set_enabled`, `triggers_remove` |
| Modals | the message (`ChatReads`), the draft (`ChatDrafts`), open PRs and Linear issues for the selects | `tracking_claim`, `Tracking.startRun`, `Tracking.link`, `tracking_send` |

## Gaps

These are what the boards draw that the frozen contracts (`brain-overnight.md` §2) don't carry yet. Each names its owner.

- `HomeModel.inFlight` is `TrackingView`, which has no ask title, author, conversation name or issue key. The In flight rows need them: an `OwedItem` beside each `TrackingView`, plus the Linear key (L0, S4b).
- **Home's two DM switches (decided).** `settings_update` accepts exactly `notices.urgent.slackDm` and `notices.agent.slackDm`, and AK-13 rejects every other matrix field; the fixtures send `{notices: {urgent: {slackDm}}}` and `{notices: {agent: {slackDm}}}`. `HomeModel.settings` gains `agentDm` beside `urgentDm` (L0, W0a; L2 for `settings_update`).
- **Overflow menus carry only the mark (decided).** An option `value` holds 150 characters, too few for `owed_mark {conversationId, messageId, mark, until}`, so `dm-urgent.json` `Call:mark-urgent` and `home.json` `Call:flight-0` carry `{mark}` (and `until`) alone. `SlackInteractions` parses the block's `block_id` `ask:<conversationId>:<messageId>` with `AskBlockRef` and merges it through `withAskRef` only when the input has neither field; an input with exactly one is rejected, a malformed `block_id` runs nothing, and the actor always comes from the payload user, so the operation re-authorises (LK-12, LK-13). The contract is in SA §S1.
- **`radio_buttons`** (the Action group and the agent radio in the modals) isn't in SA S1's element set or the §2 #12 schemas; S1 adds it, or the modals use `static_select` instead (L2, S1).
- **The picker DM needs an op that starts the run.** `settings_update` can't start one, so the fixture's buttons call `tracking_start {conversationId, messageId, agent}`, a proposed catalog operation backed by S5's `Tracking.startRun` that also writes `defaultAgent` when none is set. Assigned to L0 (W0a catalog, backed by S5).
- **Mark done on a claimed ask** is `owed_mark done`. `Tracking` has no done verb, so whether that also moves the tracking row to `done` or Home keeps it In flight until told is open (L0, S5).
- **Approve and Deny on a run's pending ask** call `asks_decide {askId, decision}` (`POST /v1/asks.decide`, person-only, over `Asks.decide`). Built by L2 (S2, BD-013).
- **Save on a described rule carries the `TriggerDraft` (decided, A5b).** The describe result is never stored, so Save calls `triggers_create` with the encoded draft; the render leaves Save out when the value would pass 2,000 characters and makes Edit primary, which opens the web box with the words. Cancel is inline: the message is updated, no catalog operation (L2).
- **Sending a reply draft is `tracking_send` (decided).** `drafts_send` is mail compose (`packages/schema/src/public/mail.ts:110`) and catalog op names are unique, so the assistant op is `tracking_send` over `POST /v1/tracking.send` (L0).
- The permalink needs the workspace's Slack domain; `OwedItem` carries only the ref (L2 renders it from the chat workspace row).
- The Slack app id in `slack://app?…&id=` (`A0CBAVAZAL1`) is a placeholder; the render reads it from config (L2, S1).
