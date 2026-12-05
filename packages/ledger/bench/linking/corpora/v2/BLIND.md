# Blind labelling guide for v2 chat and tickets

You label which existing work each event is about, using only what a teammate could see at that moment.

## Input

A group file with `focals` (the event ids to label) and `events` (Slack messages, Linear tickets, and PRs opened or merged in and around that period, in time order). Each event has `id`, `at`, `subject`, `type`, `author`, optional `channel`, `replyTo` (the thread root's subject), `title` and `text`.

## The as-of rule

For a focal event at time T, use only events with `at` strictly before T, plus the focal itself. Never use anything later, even if it makes the answer obvious. A target is linkable only if its event is before T: a PR from its `github.pull_request.opened` event, a ticket from its `linear.issue.created` event.

## Verdicts

- `link`: the event is about one or more existing PRs or tickets. List every target's `subject` (for example `github:charlietlamb/avazal/pull/278` or `linear:AVZ-104`).
  - If a message is about work that has both a ticket and a PR, link the most specific visible thing, which is usually the PR. If it names an ID, link that ID's target, plus anything else it is also about.
  - A short reply in a thread ("done", "pushed a fix", "lgtm", "merged") is about whatever the thread is about at that point. An off-topic reply is about its own topic.
  - A to-do list or standup naming several pieces of work links each one.
  - A follow-up ticket filed after a PR merged links that PR.
- `none`: social chat or noise, or work that has no PR or ticket yet (a first "can someone look at X" before any ticket exists), or a new ticket for new work.
- `ask`: a careful teammate reading the channel could not tell which of several live candidates is meant.

## Output

A JSON array, one entry per focal, in the focal order:

```json
[{ "focal": "slack-1763200000.002001", "verdict": "link", "targets": ["github:charlietlamb/avazal/pull/278"], "model": "<your model id>", "why": "reply in the drag-preview thread" }]
```

`targets` is `[]` unless the verdict is `link`. `why` is 3 to 12 words.
