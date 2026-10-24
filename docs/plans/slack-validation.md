# Slack validation plan

How we prove Avazal's Slack is 1:1 with Slack. Slack is always the oracle: what Slack's API returns and what the Slack web client shows is right, and any difference in Avazal is a bug. The engine and schema are in `docs/plans/slack-v1.md`.

Four layers, cheapest first:

1. **Fixtures:** our parsing matches real Slack payloads.
2. **Engine properties:** applying changes in any order, with duplicates, gives the same database.
3. **Data parity:** our database matches Slack's API for a whole workspace (`slack:parity`).
4. **Screen parity:** what you see in Avazal matches the Slack web client, checked side by side in Chrome.

## Test workspace

The Avazal Slack workspace (`T0CB9435L4X`, avazal.slack.com) is the test org.

Done on 2026-10-23:

| Item | Detail |
|---|---|
| Main account | charlie@avazal.com, "Charlie Lamb" |
| Second account | charlielambdev@gmail.com, renamed "Parity Tester", in its own Chrome profile |
| Third account | charlielambdev+tester2@gmail.com, "Jim Bob". Signed in only in an incognito window, so Chrome can't act as it yet. |
| `#parity` | `C0CBU6N0XKK`, public, all three accounts |
| `#parity-private` | `C0CBU6V93RP`, private, all three accounts |
| Group DM | `C0CBQDNEGDU`, Charlie, Parity Tester and Jim Bob |
| Partner workspace | "Avazal Partner" `T0CBKMB47BM`, owner "Pat Partner" (charlielambdev@gmail.com), Business+ trial started 2026-10-23 (30 days) |
| `#parity-connect` | `C0CCLSDUCC8`, created in Avazal Partner and shared with Charlie in Avazal through Slack Connect. It shows under External connections. |
| DM | Between the two accounts |
| Chrome | Both profiles have the extension: "Browser 2" is the main account, "Browser 1" is Parity Tester |

| Custom emoji | `:autumn:` (Autumn logo) and the alias `:autumn-logo:` |
| Dev app | "Avazal Dev", app id `A0CBL4DE4FM`, created from `infra/slack/manifest.dev.yml` on Avazal, not distributed. Installed (operator confirmed). Client id, client secret and signing secret are in Infisical (`avazal`, dev, `/slack`). |
| Typo invite | The invite to `charilelambdev@gmail.com` was deleted |

Still to set up:

- **Dev app.**
  - Put its client id, client secret and signing secret in Infisical (`avazal`, dev).
  - Add the events request URL and the OAuth redirect URL once the dev tunnel exists (SLACK-0).

Full target setup:

- **Conversations:**
  - `#parity` (public) and `#parity-private`;
  - a DM between two people and a group DM of three;
  - a Slack Connect channel `#parity-connect` shared with a second workspace that we also own.
- **A second human account.** We can't create it, so the operator has to. It's needed so messages come from "someone else" (mentions, unread counts, DMs).
- **A bot.** The dev app's bot posts app messages with Block Kit buttons, link previews and attachments.
- **Custom emoji:** one image and one alias.
- **Install the dev app** on both workspaces. Installs that aren't commercially distributed keep Tier 3 limits, so parity runs fast here.

**Chrome rules:**

- Claude in Chrome only acts inside these test conversations.
- Posting, editing, deleting or reacting in Slack is sending on the operator's behalf, so the operator approves each run in chat before it starts.
- Nothing is ever posted outside the `parity` conversations.

## Tools

| Tool | What it does |
|---|---|
| `bun run slack:capture` | Calls the real API on the test workspace and saves scrubbed responses to `packages/slack-fake/fixtures/`: history, replies, info, users, team, emoji, plus raw webhook bodies received by the dev tunnel. Unit tests and `slack-fake` read only these fixtures, so their shapes are Slack's, not ours. |
| `bun run slack:parity --workspace <id> [--conversation <id>] [--since <ts>]` | The data oracle. Details below. |
| `bun run slack:parity:watch` | Runs parity every hour during a soak and alerts on any diff. |
| `e2e/slack-parity/` | Evidence from the Chrome runs: one folder per run with screenshots, a GIF per scenario, and the parity JSON. |

### `slack:parity`

For each conversation the connected person is in:

1. Fetch the truth from Slack:
   - `conversations.info`, plus `conversations.history` back to the oldest message we store;
   - `conversations.replies` for every thread parent;
   - `users.info` for every author.
2. Turn both sides into the same canonical shape, field by field (below). The Slack side uses its raw JSON, not our `fromHistory`, so a mapping bug shows up as a diff instead of hiding.
3. Print each difference as `conversation / ts / field: slack=… avazal=…`. Write a JSON report, and exit non-zero if anything differs.

| Object | Fields compared |
|---|---|
| Conversation | kind, name, topic, purpose, `is_ext_shared`, `is_archived`, member count, my membership |
| Message | ts, user or bot, team, subtype, text, blocks (deep equal), attachments, `thread_ts`, `reply_count`, `latest_reply`, `edited.ts`, file ids |
| Reactions | emoji name → sorted user ids |
| Thread | reply ts list, in order |
| Read state | my `last_read`, and the unread and mention counts we derive versus what Slack shows (from the Chrome pass) |
| User | name, display name, title, avatar, team, deleted, bot |
| Missing or extra | Messages in Slack but not in our window, and messages we have that Slack no longer has (missed deletes) |

## Layer 1: fixtures and parsing

- **Golden tests.** For every captured payload type, `toChanges` and `fromHistory` produce a stored `SlackChange[]` snapshot. Review each snapshot once next to the Slack screenshot of the same message.
- **Renderer.** Every fixture message renders to a stored HTML snapshot. Review them once against Slack.
- **Required fixture kinds** (each must exist before SLACK-3 merges):
  - **Formatting and mentions:** plain text, every mrkdwn style, rich text lists, quotes and code, user, channel, `here` and `channel` mentions, standard and custom emoji, skin tones.
  - **Previews, files and apps:** link previews, image, PDF, snippet, bot message with Block Kit, legacy attachment.
  - **Threads, edits and deletes:** thread parent, reply, broadcast reply, edited, deleted.
  - **System messages:** join, leave, rename, topic, huddle start and end.
  - **People:** Slack Connect message from the other company.
  - **Events:** every event type subscribed in the manifest.

## Layer 2: engine properties (`packages/slack-sync`, `bun:test`)

Generated from fixtures. For any set of changes `C`:

- **Idempotent:** `apply(C)` twice gives the same database as once.
- **Order-free:** any shuffle of `C` gives the same database as `C` in Slack order (for reactions, edits, deletes, thread metadata and read cursors).
- **Delete wins:** a delete followed by any older upsert of that `ts` stays deleted.
- **No old overwrites:** a history page fetched before an edit doesn't undo the edit.
- **Dropped events recover:** take `C`, drop 20% of the events, then run a reconcile against `slack-fake`. The result matches the full `C`.
- **Feed matches:** replaying `slack_events` from seq 0 rebuilds the same UI store as reading the tables.

Failure cases against `slack-fake`:

- **Delivery problems:** a 429 with `Retry-After`; a 5xx in the middle of a page; a webhook delivered twice and one delivered after its reconcile.
- **Token loss:** a revoked token leads to the disconnected state and deletion.
- **Concurrency:** two server instances share the rate budget, and the call count stays inside the tier.

## Layer 3: schema checks

- **Migration:** the migration from `drizzle-kit generate` is committed and applies on a clean database and on a copy of production.
- **Tenancy:** a test inserts a row with a mismatched `organization_id` and expects a foreign-key failure, for every table.
- **Constraints:** a bad `ts` or an unknown `kind` is rejected.
- **Query speed:** with 50 conversations and 100k messages seeded, `EXPLAIN ANALYZE` of sidebar unread counts, Activity, the stream page and thread replies each uses an index and runs in under 20ms.
- **Deletion:** after disconnect, a count of rows for that workspace across every Slack table is 0.

## Layer 4: screen parity in Chrome

Two tabs side by side:

- **Slack web client:** `app.slack.com/client/T0CB9435L4X/…`
- **Avazal:** local or staging, on the same conversation.

Each scenario:

1. Do the action in one tab.
2. Wait for it to settle; Avazal should take under 2 seconds.
3. Read the last N messages from both tabs with `get_page_text` and `read_page`, and compare:
   - author, text, edited marker;
   - reactions and counts, thread reply count;
   - unread badge, sidebar bold state, Slack Connect label.
4. Take a screenshot of both tabs, and record a GIF of the action.
5. Run `slack:parity --conversation <id> --since <start>` and expect 0 diffs.

Scenarios run in both directions where Avazal supports the action. Results go into `e2e/slack-parity/<date>/report.md` as one row per scenario: pass or fail, with links to the screenshots.

### Scenarios

| # | Do in | Action | Expect in the other |
|---|---|---|---|
| 1 | Slack (other user) | Plain message in `#parity` | Appears, author and time match, `#parity` bold with unread 1 |
| 2 | Slack | Every mrkdwn style plus a list, quote and code block | Same formatting |
| 3 | Slack | Mention me, mention `#parity-private`, `@here` | Mentions render as names; Activity shows them; mention count right |
| 4 | Slack | Custom emoji and skin-tone emoji in text | Same images |
| 5 | Slack | Paste a link that unfurls | Preview card with the same title and description |
| 6 | Slack | Upload an image, a PDF and a snippet | Image inline, file cards; downloads work through the proxy |
| 7 | Slack | Reply in a thread, then reply with "also send to channel" | Reply count and avatars; thread pane order; broadcast shows in channel |
| 8 | Slack | Edit a message | Text updates with an "edited" marker |
| 9 | Slack | Delete a message and a thread reply | Gone from the stream and pane; counts update |
| 10 | Slack (other user) | React, then a second person reacts the same, then one removes | Counts 1 → 2 → 1 with the right people |
| 11 | Slack | Rename the channel, change the topic | Sidebar, header and system messages match |
| 12 | Slack | Create a channel and join it, leave a channel, archive one | Sidebar adds, removes and marks archived |
| 13 | Slack (other user) | DM me, then a group DM | DM and group DM appear with unread and mention counts |
| 14 | Slack | Read `#parity` in Slack | Unread clears in Avazal on the next sidebar load |
| 15 | Slack | Mark unread in Slack | Unread returns in Avazal |
| 16 | Slack (other company) | Message in `#parity-connect` | Organisation label, shared-channel notice, author's team |
| 17 | Slack | Start and end a huddle | Huddle notice, then the summary with duration and people |
| 18 | Bot | Block Kit message with buttons, and a legacy attachment | Text and images render; buttons open Slack |
| 19 | Slack | Change my display name and photo | Updated everywhere on the next event |
| 20 | Slack | Add a custom emoji | Usable in the picker and renders |
| 21 | Avazal | Send in `#parity` | Appears in Slack once, as me, with the same text and mentions |
| 22 | Avazal | Reply in a thread, and with "also send to channel" | Same in Slack |
| 23 | Avazal | Add and remove a reaction | Same in Slack |
| 24 | Avazal | Open `#parity` with unread | Slack shows it read |
| 25 | Avazal | Mark unread | Slack shows it unread |
| 26 | Avazal | Send to a DM and a group DM | Same in Slack |
| 27 | Avazal | Send in `#parity-connect` | The other company's workspace sees it |
| 28 | Both | Send in Slack and Avazal within the same second | Both appear once, in the same order |
| 29 | Ops | Disconnect in Avazal | Token revoked in Slack's app settings; every Slack row deleted |
| 30 | Ops | Uninstall the app in Slack | Avazal shows disconnected; rows deleted |
| 31 | Ops | Stop the server for 10 minutes while 20 messages are sent, then restart | Reconcile fills the gap; parity shows 0 diffs |
| 32 | Ops | First connect on a workspace with 500 messages across 20 channels | Sync screen progress; newest messages within the unlisted budget; parity 0 diffs for the backfilled window |

## Gates

| PR | Must pass |
|---|---|
| SLACK-0 | Connect and disconnect on the test workspace (29, 30). Token encrypted at rest. |
| SLACK-1 | Fixture capture committed; every client schema decodes every fixture; 429 and revoke tests |
| SLACK-2 | Layer 2 properties; layer 3 schema checks; `slack:parity` 0 diffs after backfill (32) |
| SLACK-3 | Fixture kinds complete; signature and dedupe tests; scenarios 1–20 pass on data parity |
| SLACK-4 | Route tests against `slack-fake`; feed replay property |
| SLACK-5 | Scenarios 21–28 on data parity |
| SLACK-6 | `/dev/slack` matches the Paper boards in light and dark |
| SLACK-7 | All 32 scenarios pass on screen parity in Chrome, with evidence committed |
| SLACK-8 | 24-hour soak on both test workspaces with hourly `slack:parity:watch` at 0 diffs, and latency p95 under 2 seconds |

v1 is done when SLACK-8's gate passes.

## Latency

- **What's measured:** each `ingest` job logs three times:
  - Slack's `event_time`;
  - our webhook receipt;
  - the `slack_events` insert.

  The web store logs the render time for the same `seq`.
- **Targets:** p95 under 2 seconds from Slack's event to our render. Sends from Avazal show optimistically straight away and match the echo within 1 second.

## Open items

- **Second user.** The operator creates the second Slack account and the second workspace for Slack Connect.
- **Approval.** The operator approves each Chrome run that posts to Slack.
