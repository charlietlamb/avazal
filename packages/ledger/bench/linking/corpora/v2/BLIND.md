# Blind labelling guide for v2 chat and tickets

You label which existing work each event is about, using only what a teammate could see at that moment.

## Input

A stream directory of packet files, `packet-000.json`, `packet-001.json` and so on, in time order. Each packet has `focal` (the event id to label), `focalAt`, and `events`: the Slack messages, Linear tickets, and PRs opened, merged or closed that happened since the previous packet, up to and including the focal. The first packet starts one day before its focal. No packet contains anything later than its own focal.

Each event has `id`, `at`, `subject`, `type`, `author`, optional `channel`, `replyTo` (the thread root's subject), `title` and `text`.

## Reading order

Work through the packets strictly in order. Open packet N, label its focal, and record that label before opening packet N + 1. Do not list, open or search later packets ahead of time. The events you have read so far are exactly what a teammate could see at the focal.

## The as-of rule

A target is linkable only if its event has already appeared: a PR from its `github.pull_request.opened` event, a ticket from its `linear.issue.created` event, at a time strictly before the focal.

## Verdicts

- `link`: the event is about one or more existing PRs or tickets. List every target as `{ "to": <subject>, "rel": <relation> }` (subjects look like `github:charlietlamb/avazal/pull/278` or `linear:AVZ-104`).
  - If a message is about work that has both a ticket and a PR, link the most specific visible thing, which is usually the PR. If it names an ID, link that ID's target, plus anything else it is also about.
  - A short reply in a thread ("done", "pushed a fix", "lgtm", "merged") is about whatever the thread is about at that point. An off-topic reply is about its own topic.
  - A to-do list or standup naming several pieces of work links each one.
  - A follow-up ticket filed after a PR merged links that PR.
- `none`: social chat or noise, or work that has no PR or ticket yet (a first "can someone look at X" before any ticket exists), or a new ticket for new work.
- `ask`: a careful teammate reading the channel could not tell which of several live candidates is meant.

## Relations

Every target carries exactly one relation:

- `discusses`: the event is about this one piece of work (a message or reply about a PR or ticket, including one that names it).
- `touches`: the event is a list, standup, recap or to-do naming several pieces of work; use `touches` for each of them.
- `refs`: a ticket that follows up on a merged PR (filed after it merged) points at that PR with `refs`.
- `implements`: a PR that does the work a visible ticket asks for points at that ticket with `implements`.

## PR focals

Some streams label PRs as they open (`github.pull_request.opened`). For a PR focal, judge only which visible tickets it implements. Link a ticket only when the PR's title or body, read with the visible chat, shows it is that ticket's work. Ignore the PR's commits and other PRs. If it implements none, the verdict is `none`.

## Output

A JSON array, one entry per packet, in packet order:

```json
[{ "focal": "slack-1763200000.002001", "verdict": "link", "targets": [{ "to": "github:charlietlamb/avazal/pull/278", "rel": "discusses" }], "model": "<your model id>", "family": "<anthropic | openai | google>", "packet": "<digest of this packet from the stream's digests.json>", "why": "reply in the drag-preview thread" }]
```

`model` is your exact model id and `family` its provider family (`claude-*` is anthropic, `gpt-*` openai, `gemini-*` google); a mismatch is rejected. `packet` binds the label to the exact bytes you were shown: copy it from the stream's `digests.json` entry for that packet file. Each digest also covers every earlier packet in the stream (each packet carries the previous packet's digest in `prev`), so a label stays valid only while the whole stream up to its focal is unchanged. When any of it changes, the label stops counting and the focal is disputed until it is relabelled. Save the array as `labels/blind-<model id>.json` (dev) or under `held/<split>/labels/`.

`targets` is `[]` unless the verdict is `link`, with no duplicate subjects. `why` is 3 to 12 words.
