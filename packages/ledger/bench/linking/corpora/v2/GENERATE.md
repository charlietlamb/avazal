# Generating v2 chat and tickets from real trails

Input: one packet file of 8 real, concurrent Avazal PR trails (title, body excerpt, branch, opened/merged times, commits, files, deploys). Output: one JSON file of Slack messages and Linear-style tickets that a small startup team would plausibly have written around that work, with the generator's intended links.

## Team and channels

People (Slack handles): `charlie` (founder, writes most PRs), `maya` (eng), `tom` (eng), `jules` (eng, ops on-call), `priya` (product/design), `sam` (support/customer success). Channels: `eng`, `bugs`, `product`, `general`.

## Tone (this is the point of the exercise)

Write like a real early-stage startup Slack, not like documentation:
- Vague and short. Most messages are 2–15 words. Lowercase, typos, no punctuation, emoji shortcodes now and then (`:eyes:`, `:+1:`, `:white_check_mark:`).
- To-do-list style: "can someone look at the swap thing", "todo: pane corners, gmail labels, the alert card", "done", "pushed a fix", "on it", "merged", "deployed, lmk if weird".
- Reference work by description, never by title: "the calendar sync thing", "that pane bug", "the 502 on canvas export". Never paste a PR title verbatim.
- Non-linear: people answer an older message, two workstreams are discussed in one thread, a thread drifts to another topic, someone says "that one" or "the other one" meaning something earlier.
- Several concurrent workstreams share vocabulary (several "panes" PRs, several "agent runs" PRs). Make some messages resolvable only from context (thread, time, author, a specific detail) and a few genuinely unresolvable.
- Real noise at natural rates: lunch, standup times, "anyone else's wifi dying", customer questions unrelated to these trails, links to docs, thanks/emoji-only replies.

## Tickets

- Create 1–2 tickets per trail for about 60% of trails, in Linear style: short imperative title (not the PR title), 1–4 line description, often pasted from the Slack message that triggered it.
- An origin ticket must be created **before** the PR opens (`at` < PR `openedAt`) and lists that PR in `implementedBy`.
- If the PR title already carries a key such as `SC-13`, the origin ticket must use that exact `key`. Otherwise omit `key` (the build assigns one).
- A follow-up ticket is created **after** the PR merged ("swap thing still flaky on staging") and lists the PR in `about` with `rel: "refs"`.
- Add 1–2 backlog tickets per batch unrelated to any trail (`implementedBy: []`, `about: []`).

## Messages

- 8–12 messages per trail, plus 10–15 noise messages per batch. All times inside the window spanned by the packet (from one day before the first PR opens to one day after the last merge), as ISO strings with `Z`.
- About 20% of messages carry an ID: a PR as `#61` or `https://github.com/charlietlamb/avazal/pull/61`, or a ticket as `{T1}` (the build renders it as the ticket key). The rest are ID-free.
- Thread replies set `thread` to the root message `id`. Roots omit it. Replies come after their root.

## Intent labels (your gold proposal; a blind labeller checks them)

Every message and ticket carries `intent`:
- `verdict: "link"` with `targets`: what this exact message is about, as of its own time. Only targets that already exist at that time: a PR only after its `openedAt`, a ticket only after its `at`.
  - Message about one PR or ticket: `{ "pr": 61, "rel": "discusses" }` or `{ "ticket": "T1", "rel": "discusses" }`. If both the ticket and its PR exist and the message is about the work in general, list the PR (the most specific visible thing).
  - To-do list or standup naming several pieces of work: one `{ ..., "rel": "touches" }` per piece.
  - Follow-up ticket: `{ "pr": 61, "rel": "refs" }`.
- `verdict: "none"`: noise, social, or about work that has no PR or ticket yet (e.g. the first "can someone look at X" before any ticket exists).
- `verdict: "ask"`: a careful teammate reading the channel could not tell which work it means ("ship that one if everyone agrees" with two candidates live).
- A message that names an ID links to that ID's target (and to anything else it is also about). Never name a ticket in the text and label only its PR, or the reverse.
- `why`: 3–12 words explaining the label.
- A continuation reply ("done", "pushed a fix", "lgtm") inside a thread about a PR links to that PR. An off-topic reply in that thread is `none` or links to whatever it is actually about.

## Output shape

```json
{
  "batch": "dev-0",
  "tickets": [
    { "id": "T1", "key": "SC-13", "at": "2026-10-21T09:10:00Z", "author": "priya",
      "title": "Autocomplete recipients from contacts", "description": "…",
      "implementedBy": [61], "about": [], "intent": { "verdict": "none", "targets": [], "why": "new work, nothing exists yet" } }
  ],
  "messages": [
    { "id": "m1", "at": "2026-10-21T09:02:00Z", "author": "sam", "channel": "product",
      "text": "customers keep asking why the to field doesnt suggest people they emailed before",
      "intent": { "verdict": "none", "targets": [], "why": "request before any ticket or PR" } },
    { "id": "m2", "at": "2026-10-21T12:30:00Z", "author": "charlie", "channel": "product", "thread": "m1",
      "text": "pushed something for this, can someone try it", "intent": { "verdict": "link", "targets": [{ "pr": 61, "rel": "discusses" }], "why": "reply about the autocomplete PR" } }
  ]
}
```

A ticket's own `intent` follows the same rules (`none` for new work, `refs` to PRs in `about`).
