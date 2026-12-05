# Linking data: the shape it should take and how we get it

Status: draft for Charlie, 2026-12-05. A planning doc, not a result. No code, no paid calls, no held-out data opened.

## Why this doc

The linker is not the bottleneck right now. The data is. Overnight we learned:

- The only benchmark every approach has run on is 93 synthetic events. Its 95% intervals are about ±10 points, while the approaches differ by 1–5 points, so no change can be shown to help.
- About half of each run's errors were wrong or disputed gold labels, not linker mistakes. Several headline numbers were withdrawn because of this.
- Avazal's own history is GitHub only (1,211 PRs, 12 issues, no Slack, no Linear). It has enough unseen examples to test one of the eight event types, not all eight.
- The hard cases (chat messages with no ticket key or URL in them) need real chat, which we do not have yet.

So before more linker work, we should agree what one benchmark example looks like, where examples come from, and how they are labelled and sealed. The rest of this doc is that proposal.

## 1. The shape of the data

### 1.1 The unit is an event at its own moment, not a pair

A benchmark is a **timeline** of one team's events across Slack, GitHub and Linear. Each event is linked at its own as-of time, seeing only what existed then. We do not store "message, PR, yes/no" pairs: pairs hide the shortlist problem (9 of the baseline's 16 linker errors per run were the right target never reaching the judge) and the no-link case.

```
Org timeline
├── people          pseudonymous ids, role hints, which tools they use
├── containers      channels, repos, Linear teams
├── subjects        PRs, commits, tickets, deploys, threads (anything a link can point at)
├── events          ordered by time; each one is a focal event to be linked
└── gold            per focal event, written against the as-of world
```

### 1.2 One event

```jsonc
{
  "id": "slack:C0123:1733390000.000100",
  "org": "autumn",
  "source": "slack",                 // slack | github | linear | deploy
  "kind": "message.reply",           // see the eight types below
  "at": "2026-11-21T14:03:11Z",
  "author": "p_7f2c",                // pseudonym, stable within the org
  "container": "ch_eng-checkout",
  "parent": "slack:C0123:1733389000.000050",   // thread root / PR / ticket, if any
  "text": "this broke again after yesterday's deploy",
  "refs": [],                        // ids found in the text or payload, as written
  "subject": null,                   // set when the event creates or changes a subject (PR opened, ticket moved)
  "lifecycle": null                  // opened | merged | closed | deployed | status:<x>
}
```

The text is kept as written. The linker benchmark fails if we clean it up: half the difficulty is "that one", "the thing from standup", typos and screenshots.

### 1.3 Gold for one event

```jsonc
{
  "event": "slack:C0123:1733390000.000100",
  "decision": "link",                 // link | none | unresolvable
  "links": [
    { "level": "work",  "target": "work:checkout-retry", "relation": "about" },
    { "level": "exact", "target": "github:pr/884",       "relation": "follow_up_of",
      "alternatives": ["github:pr/881"] }               // also accepted; only when the guide allows it
  ],
  "source": "structural",             // structural | masked | model | human | generated
  "guide": "BLIND-v2@<sha256>",
  "labellers": ["model:a", "model:b", "human:charlie"],
  "agreement": "2/2",
  "disputed": false
}
```

Three things here that we lacked before:

- **`none` and `unresolvable` are first-class answers.** Most chat has no link. "Ship that one if everyone agrees" may be impossible to resolve at its moment; the right output is to ask or abstain, and the scorer should reward that.
- **Every label says where it came from.** Structural gold (a `Fixes ENG-12` in a merged PR) is near-certain. A model label is not. We report accuracy split by label source, so a wrong model label cannot hide inside a headline number.
- **Disputes stay recorded.** A disputed label is excluded from the headline and counted separately. We never resolve a dispute by looking at what the linker said.

### 1.4 Work items

Gold also groups subjects into **work items**: the ticket, its PRs, their commits, the deploy that shipped them, the Slack threads about them. Work-level links are graded against the work item, exact links against the edge. This is the two-level model in [link-model.md](link-model.md); the data has to carry both.

### 1.5 The eight event types (strata)

Every type is scored and sealed on its own, because the target asks for ≥ 95% on each one:

| # | Type | Typical difficulty |
|---|---|---|
| 1 | Chat root message | Usually ID-free. Hardest. Often correctly `none` |
| 2 | Chat reply | Inherits the thread's topic, unless it switches topic |
| 3 | PR opened | Branch names, `Fixes` keys, titles. Mostly structural |
| 4 | Commit / push | Messages, PR membership. Mostly structural |
| 5 | Review / PR comment | Belongs to its PR; sometimes points at another one |
| 6 | Deploy | Ships several PRs; few examples exist |
| 7 | Ticket created | Duplicates, follow-ups, "split from" |
| 8 | Ticket status change | Moved by a PR merge or by hand |

### 1.6 How much we need

For one type to show ≥ 95% with a one-sided 95% lower bound ≥ 0.90, it needs about **120 test events** at 95% observed (114/120 has a lower bound of about 0.903; 95/100 is about 0.898). Eight types gives **about 1,000 sealed test events**, plus a dev set of similar size to iterate on. Deploys and ticket status changes will be the hardest to fill from real data.

## 2. Where the data comes from

Ranked by how much each is worth to us:

| Source | Covers | Label quality | Cost | Blocker |
|---|---|---|---|---|
| **A. Autumn's real Slack + GitHub + Linear** | All eight types, real team, real chat | Structural for code/tickets; model + human for chat | $0 to export; labelling within the $30 cap | Sharing review (stats keep failing); text stays on Charlie's machine |
| **B. Avazal's own GitHub** | Types 3–5, some 6 | Mostly structural | $0 | Too few issues; no chat |
| **C. Public paired chat + code** (Lean Zulip + mathlib4; Apache Jira + GitHub) | Chat, tickets, PRs from one project | Structural joins + model labels | $0 to fetch | Needs Charlie's yes to fetch public text |
| **D. Generated timelines** | All eight, any volume, any edge case | Exact by construction | Model cost to generate | Realism: easy to over-fit to our own generator |
| **E. Production feedback** (confirm / reject in the app) | Whatever real users do | Human, in context | $0 | Needs design partners using it; long-term main source |

Recommendation: **A is the real test set. D fills the gaps and is the dev set. B and C are cross-checks.** E replaces all of them once people use the product.

## 3. Ideal flows

### Flow A: Autumn, local-only (the one to do first)

The sharing review exists because Autumn text or stats would leave Charlie's machine. The simplest way to avoid it is to never move anything except the final scores.

1. Charlie runs the read-only export on his machine (DB read-only role + `kms:Decrypt` only). It writes pseudonymised JSONL in the shape of §1.2 to a gitignored folder.
2. On the same machine, a one-shot script builds the timeline, then splits it **by time**: the last N weeks become the sealed test window, hashed and never opened during development.
3. Structural gold is computed locally (Flow B below). Chat is labelled locally by two models following the frozen guide; Charlie adjudicates only disagreements, in a small local UI.
4. The linker runs locally against the dev window as often as we like. Only aggregate scores per type leave the machine: counts and intervals, with a fixed minimum cell size.
5. Once the config is frozen, the test window is opened once and scored once.

What leaves Charlie's machine: per-type correct/total counts and intervals. What never leaves: text, pseudonym salt, per-event results.

Open question for the Autumn thread: does sending only scores avoid the stats-sharing review completely, or does that still need a disclosure check?

### Flow B: structural gold, plus masking for free hard examples

Much of the gold is already written down by the people who did the work:

- PR body `Fixes ENG-12`, Linear branch names (`charlie/eng-12-…`), merge commits, deploy manifests, Slack messages that paste a PR URL.
- These give near-certain links at no cost.

**Masking** turns them into hard examples: take a Slack message that pasted `github.com/…/pull/884`, remove the URL, and the gold is still known. Same for a PR whose title had the ticket key. This is the cheapest source of ID-free examples with trusted gold.

Caveat: masked messages are not the same as naturally ID-free ones (people who paste a URL write differently). Score masked and natural separately, and never let masked examples stand in for natural ones in the test set.

### Flow C: generated timelines (world first, then events)

Generate a whole team, not single messages:

1. **World.** Pick a product area, 5–15 people with roles, a backlog of 20–60 work items, some sibling PRs, a couple of regressions, a reverted change, a duplicate ticket.
2. **Plan.** Lay the work out over 2–6 weeks: who picks up what, when PRs open and merge, when deploys go out, when things break.
3. **Events.** Render the plan into Slack messages, PR descriptions, reviews, commits and ticket changes. Mix in the hard cases on purpose: chat with no link, topic switches inside a thread, "that one", sibling PRs with near-identical titles, shared-vocabulary decoys, standups that touch three work items.
4. **Gold by construction.** Every link comes from the plan, so it is exact.
5. **Calibrate against reality.** Tune message lengths, reply depths, the share of chat that has a link, and latency between merge and chat to Autumn's aggregate stats from Flow A.

Rules that keep it honest:
- The model that generates the data is not the model that judges links.
- Dev and test use different seeds **and** different scenario families, so the test set measures generalisation, not memory of templates. (Today half the dev gold is one regression scenario copied four times.)
- A sample of generated events is checked by a person for "would a real team write this?" before it counts.

### Flow D: labelling natural chat

For real ID-free chat (Autumn, public Zulip):
1. Freeze the labelling guide and hash it before anyone labels.
2. Two different models label each event blind to the linker and to each other.
3. Agreements become gold; disagreements go to a person. Disputes they cannot settle stay disputed.
4. Charlie (or a teammate) labels a random 5–10% sample cold, to measure model-label accuracy.

### Flow E: production feedback

When Avazal is linking for real users, every confirm, reject and manual link is a label made in context by the person who knows. That becomes the main source: sample it weekly into a fresh sealed window, so the test set keeps moving with real usage.

## 4. Splits and seals

- **Split by time, then by org.** Test is a later window than dev, so the linker never sees the future. A whole org can also be held out to test on a team it has never seen.
- **Seal by hash.** The test window's file hashes are committed; contents stay outside the repo and outside agent workspaces. Ordinary test runs never read them.
- **Open once.** One frozen config, one scoring run, results reported with intervals. A second opening means a new test window.
- **Score per label source and per type.** Headline only over undisputed gold.

## 5. Suggested order

1. **Autumn local-only (Flow A)** with structural gold and masking (Flow B). This answers "how good is the linker on a real team" for the GitHub- and Linear-heavy types within days of the export running.
2. **Generated timelines (Flow C)** as the new dev set, calibrated to Autumn's aggregates. Gives volume for chat, deploys and status changes.
3. **Model + human labels for Autumn's natural chat (Flow D)** for the chat types in the test window.
4. Then resume the linker loop against this data, with the $30 spend going to linker runs rather than label repair.

## 6. Decisions for Charlie

1. Is **local-only scoring** on your machine acceptable as the way Autumn data is used (only per-type scores leave)?
2. Should **generated timelines** count toward the 95% claim at all, or only for development? Recommendation: development only; the claim rests on real data.
3. Is the **target** still "95% of every event type, including no-link", or "95% precision on the links the linker auto-accepts, everything else to review"? The second is provable sooner and matches how the product will behave.
4. **Public data** (Lean Zulip, Apache Jira): yes or no as a cross-check?
