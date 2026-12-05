# Blind labelling guide v2 for v2 chat and tickets

Guide version: `v2`. Frozen: `manifest.json` records this file's SHA-256 under `guides`, and a test fails when the file changes. A change to any rule or example is a new file and a new version, never an edit here.

This version replaces guide v1 (`BLIND.md`) for every label made from now on. It differs from v1 only in the section [Replies](#replies). Labels made under v1 are not edited or reinterpreted: each focal is relabelled blind under this guide, by both families, from its current packet.

You label which existing work each event is about, using only what a teammate could see at that moment.

## Input

A stream directory of packet files, `packet-000.json`, `packet-001.json` and so on, in time order. Each packet has `focal` (the event id to label), `focalAt`, and `events`: the Slack messages, Linear tickets, and PRs opened, merged or closed that happened since the previous packet, up to and including the focal. The first packet starts one day before its focal. No packet contains anything later than its own focal.

Each event has `id`, `at`, `subject`, `type`, `author`, optional `channel`, `replyTo` (the thread root's subject), `title` and `text`.

## Reading order

Work through the packets strictly in order. Open packet N, label its focal, and record that label before opening packet N + 1. Do not list, open or search later packets ahead of time. The events you have read so far are exactly what a teammate could see at the focal.

You see no generator labels, no other labeller's labels, and no output or score from any linker. Do not ask for them.

## The as-of rule

A target is linkable only if its event has already appeared: a PR from its `github.pull_request.opened` event, a ticket from its `linear.issue.created` event, at a time strictly before the focal.

## Verdicts

- `link`: the event is about one or more existing PRs or tickets. List every target as `{ "to": <subject>, "rel": <relation> }` (subjects look like `github:charlietlamb/avazal/pull/278` or `linear:AVZ-104`).
  - If a message is about work that has both a ticket and a PR, link the most specific visible thing, which is usually the PR. If it names an ID, link that ID's target, plus anything else it is also about.
  - A to-do list or standup naming several pieces of work links each one.
  - A follow-up ticket filed after a PR merged links that PR.
- `none`: social chat or noise, or work that has no PR or ticket yet (a first "can someone look at X" before any ticket exists), or a new ticket for new work.
- `ask`: a careful teammate reading the channel could not tell which of several live candidates is meant.

## Replies

A reply is an event with `replyTo`. These rules apply to replies only and replace v1's sentence about short replies.

1. **`replyTo` is context, not a label.** The thread tells you where to look. Being in a thread never gives a reply a link by itself. A reply is linked only through what the reply itself says.
2. **Thread targets.** The thread's targets, as of the reply, are the PRs and tickets that the root or an earlier reply in the same thread is about by its own content, and that are linkable under the as-of rule. Work that is live elsewhere in the channel but not in this thread is not a thread target.
3. **Classify the reply by its whole text.** Lowercase it, then remove emoji shortcodes (`:+1:`), emoji, punctuation, and the filler words `lol`, `haha`, `ty`, `thanks`, `thx`, `now`, `so much`, `for me`. What remains decides the class:
   - **Acknowledgement**: nothing remains, or what remains is exactly one of the phrases in the closed acknowledgement list below.
   - **Bare status**: what remains is exactly one of the phrases in the closed status list below.
   - **Content**: anything else.
4. **Acknowledgement is `none`.** Always, whatever the thread is about.
5. **Bare status** depends on the thread targets as of the reply:
   - exactly one thread target: `link` to it with `discusses`;
   - two or more thread targets: `ask`, with the candidates named in `why`;
   - no thread target: `none`.
6. **Content** is labelled on its own words, read with the thread as context, exactly as a root message would be. A reply that says or asks something specific about the thread's work ("can you share a screenshot?", "that broke login again") links it; when the thread has several targets and the words do not pick one, the verdict is `ask`. A reply that changes subject is labelled on the new subject, and the thread's targets do not carry over. A reply that names an ID links that ID's target.
7. **No carry-over between replies.** Each reply is classified alone. An earlier reply's label does not decide a later one.

### Closed acknowledgement list

`ok`, `okay`, `k`, `kk`, `yep`, `yes`, `yeah`, `yup`, `sure`, `nice`, `oh nice`, `amazing`, `great`, `cool`, `perfect`, `awesome`, `love it`, `thank god`, `thank you`, `np`, `no worries`, `will do`, `on it`, `sounds good`, `got it`, `noted`, `ack`, `that was fast`, `same`, `agreed`.

### Closed status list

`merged`, `done`, `fixed`, `pushed`, `pushed a fix`, `pushed it`, `deployed`, `shipped`, `landed`, `released`, `reverted`, `rolled back`, `approved`, `lgtm`, `ship it`, `works`, `looks right`, `looks good`, `looks better`, `better`, `still broken`, `still failing`, `not fixed`.

Both lists are closed. A phrase on neither list is content and falls under rule 6, however short it is. Do not extend a list by analogy; a phrase that seems to belong is still content until a new guide version adds it.

### Worked examples

Each line gives the reply text, the thread targets as of the reply, and the label.

| Reply | Thread targets | Class | Label |
|---|---|---|---|
| `merged` | one PR | bare status | `link`, `discusses` that PR |
| `merged` | two PRs | bare status | `ask` |
| `merged` | none | bare status | `none` |
| `done :white_check_mark:` | one ticket | bare status | `link`, `discusses` that ticket |
| `pushed a fix` | one PR | bare status | `link`, `discusses` that PR |
| `pushed a fix` | a PR and an unrelated ticket | bare status | `ask` |
| `looks so much better` | one PR | bare status (`looks better`) | `link`, `discusses` that PR |
| `looks right now :+1:` | one PR | bare status (`looks right`) | `link`, `discusses` that PR |
| `:white_check_mark: works for me` | one PR | bare status (`works`) | `link`, `discusses` that PR |
| `better` | one PR | bare status | `link`, `discusses` that PR |
| `amazing ty` | one PR | acknowledgement | `none` |
| `oh nice` | one PR | acknowledgement | `none` |
| `on it` | one ticket | acknowledgement | `none` |
| `thank god` | one PR | acknowledgement | `none` |
| `that was fast lol` | one PR | acknowledgement | `none` |
| `yep` | one PR | acknowledgement | `none` |
| `:white_check_mark:` | one PR | acknowledgement (nothing remains) | `none` |
| `:+1: after the pane stuff` | one PR | content | on its own words: `link` if "the pane stuff" identifies one linkable target, `ask` if several, `none` if none |
| `can you share a screenshot?` | one PR | content | `link`, `discusses` that PR |
| `can you share a screenshot?` | two PRs | content | `ask` |
| `that broke login again` | one PR | content | `link`, `discusses` that PR |
| `unrelated but is standup moved today` | one PR | content, new subject | `none` |
| `merged #61` | any | content, names an ID | `link`, `discusses` PR 61 |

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
[{ "focal": "slack-1763200000.002001", "verdict": "link", "targets": [{ "to": "github:charlietlamb/avazal/pull/278", "rel": "discusses" }], "model": "<your model id>", "family": "<anthropic | openai | google>", "packet": "<digest of this packet from the stream's digests.json>", "guide": "v2", "why": "bare status, one thread target" }]
```

`guide` is `"v2"` on every label made under this guide; a label without it counts as made under v1. `model` is your exact model id and `family` its provider family (`claude-*` is anthropic, `gpt-*` openai, `gemini-*` google); a mismatch is rejected. `packet` binds the label to the exact bytes you were shown: copy it from the stream's `digests.json` entry for that packet file. Each digest also covers every earlier packet in the stream (each packet carries the previous packet's digest in `prev`), so a label stays valid only while the whole stream up to its focal is unchanged. When any of it changes, the label stops counting and the focal is disputed until it is relabelled. Save the array as `labels/blind-<model id>.json` (dev) or under `held/<split>/labels/`.

`targets` is `[]` unless the verdict is `link`, with no duplicate subjects. For `ask`, name the candidates in `why`. `why` is 3 to 12 words.

## Process

Both families relabel independently from digest-bound packets. Disagreements stay disputed until adjudicated from the two labels on one packet. No label is chosen, changed or adjudicated by looking at a linker's output or score.
