# Avazal Inbox today

Inbox is your personal queue of asks and open work in the active organization, not a feed of every connected event.

## What gets in

- **Slack:** Actionable @mentions and thread replies, including unaddressed asks to the thread starter. Person-to-person DMs aren't ingested for Inbox.
- **Gmail:** Open asks sent to you in your private connected mailbox. Inbox is watched by default; Important and Starred are optional. CC-only mail, automated mail and cold pitches don't become asks.
- **GitHub:** Review requests for you, changes requested on your PRs, and your own open or reopened PRs. Checks and deploys can add linked context; a failed check alone doesn't create a row.
- **Linear:** Urgent or in-progress issues assigned to you. Assignment, status and priority changes can bring them in or take them out.
- Avazal matches recipients through linked accounts, respects source access, and judges whether messages still need an answer, decision or action. GitHub and Linear work cues come directly from provider events.
- **Tune:** Quiet (default), Balanced and Everything filter what needs you. A short note can skip Slack, email, GitHub, Linear or code, or make matching asks easier to show in Quiet. Tune shows how the note was read and how many asks are hidden.

## What comes first

- **Now:** Blockers, requested changes, urgent issues, review requests under two days old and updates to send. **Next:** Routine replies, older reviews and in-progress issues. **Later:** Passive open PRs, waiting items and open items at least seven days old, regardless of priority.
- Each linked chain shows one row: tier first, then action priority, then recency. Unlinked asks stay separate. **Later** and **Cleared today** can collapse.

## What clears or comes back

- Your in-thread reply can clear an ask. A teammate's answer, your separate Slack channel reply or an asker's withdrawal can also clear it when Avazal recognizes that it answers or cancels the ask.
- Submitting a review, removing a review request, merging or closing the PR clears the relevant GitHub cue. Re-requesting the same reviewer clears their requested-changes cue. Linear work clears when it finishes, is reassigned or no longer qualifies.
- Linked work finishing can clear an unanswered work request. If you answered first, it can wait on the chain, come back so you can tell the requester the outcome, then clear once told. Reopening can send it back to waiting or prompt another update.
- **Cleared today** shows automatic clears and why they happened. **Undo** can keep a reply ask open after a judged answer or withdrawal, not after your ordinary in-thread reply or a provider-confirmed finish.
- **Done**, **Not mine**, **Not an ask** and **Snooze** are private and offer immediate Undo. Snooze for three hours, until 9 a.m. tomorrow or for a week. A fresh ask can bring back a Done item. These actions don't change anything in the source app.

## Dashboard

- Rows show who and where, the ask or work title, why it's here and its age. The badge counts items that need you, not unread items. An empty list says **Nothing needs you** and notes any hidden asks.
- Select a row for plain-language next steps and **Activity**, **Thread**, **Linked** and **Files** where available. Open the original or chain, copy the Inbox link, or manually link the item to a chain. Opening the detail marks it seen; the list and detail refresh as connected events arrive.
- **J / K** moves through rows, **E** marks Done, and **⌘ / Ctrl + Enter** opens the original.

## Slack, API and demo

- Ask Avazal in a DM or mention it in a channel to see what needs you. Channel answers come back privately.
- **DM me in Slack** is on by default after connecting. It batches eligible new items with source and Inbox links, excluding Slack-origin and self-addressed asks. No backlog or scheduled digest. Reply to a push to mute or unmute that thread. With Inbox preferences saved, quiet/resume pauses or resumes DMs without clearing items.
- API and CLI can read your list, counts and details with authorized access. Marks, Undo, seen state and tuning require a signed-in session. MCP can list and open items, not change them. The demo is interactive sample data, not connected sources.

## Limits

- The list looks back 30 days and caps candidates. Cleared today isn't a history view.
- No Inbox search, source filter, inline reply or inline review; narrow screens hide the detail pane.
- Standalone promise detection (phase 3): built, off, not live.
