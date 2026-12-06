# Ledger linker corpus

Synthetic events from Slack, Linear and GitHub for two made-up startups, each event labelled with the work it belongs to. Use it to score the linker: which events belong to the same piece of work, and which are unrelated chatter.

```
bun packages/ledger/bench/corpus/stats.ts
bunx tsc --noEmit -p packages/ledger/bench/corpus/tsconfig.json
```

## Orgs

| Org | Product | People | Slack channels | Repos | Linear teams |
| --- | --- | --- | --- | --- | --- |
| Tallyrail | payments API + dashboard | 11 | #eng, #support, #deploys | tallyrail/api, tallyrail/dashboard | PAY, DASH |
| Forgeline | build cache CLI, previews | 10 | #dev, #help-customers, #releases | forgeline/forge, forgeline/web | FRG, OPS |

Each person has a Slack user id, GitHub login, Linear user id, timezone and a writing persona (`orgs.ts`). Bots: dependabot, github-actions, a coding agent per org (`patchwork-agent[bot]`, `forge-coder[bot]`) with a Slack bot, a release/deploy bot and the Linear GitHub integration.

## Event shape

Events match what the production mappers emit (`src/sources/{slack,github,linear}`):

- Slack `slack.message.posted`, subject `slack:<channel>:<ts>`, actor `slack:user:<team>:<user>` or `slack:bot:<team>:<bot>`, replies carry `refs: [{ rel: "replies_to" }]` and `data.parent` / `data.threadTs`, mentions as `<@U…>`, links as `<https://…>`, `data.mentions` / `data.links` / `data.files`.
- GitHub `github.pull_request.{opened,merged,closed}`, `github.review.{approved,changes_requested,commented}`, `github.comment.created`, `github.commit.pushed`, `github.check_suite.completed`, `github.deployment.success`. Merges carry `merged_as` to the merge commit and deployments `ships` to the shipped commit.
- Linear `linear.issue.{created,moved,assigned}`, `linear.comment.created`. State changes are `linear.issue.moved` (that is what the mapper emits, not `updated`).

Each event also carries `data.provenance` in the same owner/human/agent shape.

## How gold is defined

Each story is written as a skeleton first: who did what, when, on which artifact. The prose for each artifact is written afterwards by that person, using only what they would know then. Gold comes from the skeleton, never from matching text:

- `gold[id]` is the story id, or `null` for noise.
- Shared events (standups, deploy digests, release notes, weekly summaries) have `gold = null` and `labels[id].touches = [story, …]`. They belong to all of those stories.
- `sameStory(a, b)` is true when the two events' story sets overlap. A story set is `[story]`, or `touches` for a shared event. Noise is never in the same story as anything.
- A story is one piece of work. Follow-ups that the team treats as the same work are in the same story: a regression found after merge and its follow-up ticket and PR, a revert, every PR for one ticket, both tickets of a duplicate pair, both tickets closed by one PR. When a thread changes topic, the later replies belong to the new story (`topic-switch`).

Event ids are stable: `<story>/<nn>`, `shared/<name>`, `noise/<org>/<kind>/<nn>`. `corpus` is sorted by time.

## Dimensions

- **Family** (17): canonical, pr-no-ticket, relative-ref, slack-hotfix, vague-replies, topic-switch, late-answer, regression, revert, pr-two-tickets, ticket-many-prs, duplicate-tickets, lookalike, customer-relay, agent-pr, linear-slack-link, cross-channel.
- **Explicitness** on every event, for the strongest cue linking it to the rest of its story: `id` (ticket key, PR URL or `#n`, Slack permalink, or the same subject / branch / sha as another artifact), `paraphrase` (describes the work in its own words), `vague` (pronouns: "it's fixed now", "the one mia opened yesterday"), `none` (no textual cue). Structural events (reviews, merges, state moves, checks, deploys, branch commits) are `id`.
- **Hardness** tags per story: `no-ticket-ref`, `lookalike`, `topic-switch`, `cross-channel`, `long-gap`, `bot-author`, `relative-ref`, `url-only`, `chatter-in-thread`, `multi-pr`, `multi-ticket`, `duplicate`, `revert`, `customer`, `typos` and others.
- **Lookalikes** come in five concurrent pairs with shared vocabulary (checkout tax rounding vs invoice PDF rounding, webhook retries vs payout retries, two CSV exports, two preview cleanups, two cache key fixes). The deploy and release digests mention both sides of a pair.

## Counts

106 stories (55 Tallyrail, 51 Forgeline), 916 events: 844 in stories, 14 shared, 58 noise. By source: 441 GitHub, 302 Slack, 172 Linear. Spans 2026-09-02 to 2026-11-27, with stories overlapping in time and noise sitting in the same channels and threads.

- 66.9% of Slack messages are `none` or `vague` (target 40% or more).
- 57.1% of story PRs don't name their ticket (target 30% or more).
- No near-duplicate text across stories (3-shingle Jaccard above 0.8).

Run `stats.ts` for the full tables.

## Files

- `types.ts`: Org, Person, Story, CorpusEvent, Gold.
- `kit.ts`: builders that turn the skeleton into adapter-shaped events (`say`, `reply`, `ticket`, `move`, `assign`, `comment`, `pr`, `review`, `remark`, `push`, `pushMain`, `checks`, `merge`, `close`, `deploy`).
- `orgs.ts`: the two orgs and their kits.
- `stories/*.ts`: stories by family group, `shared.ts` for multi-story events, `noise.ts` for orphans.
- `corpus.ts`: exports `corpus`, `gold`, `labels`, `storyIndex`, `memberships`, `sameStory`.
- `stats.ts`: counts and the near-duplicate check.
