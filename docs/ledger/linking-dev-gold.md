# L1 dev gold adjudication record

The L1 dev gold is the fixture gold plus the entries in `packages/ledger/bench/linking/corpora/synthetic/dev-adjudication.ts`, applied by `paired-suite.ts` when the dev world is built. This file records why each round of entries was made and what it can and cannot support. It covers the dev split only. The test split, the sealed confirm split, holdout and L4 are not changed by any entry.

Every entry here is a **dev label correction**. None is a held-out accuracy gain, and no number that moves because of one can back a held-out claim.

Two counts of work gold appear below and they are different things. **Summed per-focal work gold** adds up, over the 93 focals, the work items each focal's gold names, so one work item is counted once for every focal that points into it. **Distinct gold work items** counts each work item once.

| After | Exact links | Focals with no gold | Summed per-focal work gold | Distinct gold work items |
| --- | --- | --- | --- | --- |
| Round 1 | 47 | 52 | 47 | 24 |
| Round 2 | 51 | 48 | 51 | 24 |
| Round 3 | 53 | 46 | 53 | 25 |

## Round 1: #1292

Raised by error analysis of the stored step-back runs. Companion PRs keep their work item but lose the `implements` edge, each follow-up PR keeps its `refs` edge to the primary PR it names, and the SIGN-28 relay message gets `discusses SIGN-28`. This round also dropped the two links whose PR is not yet visible (7102, 7108); Round 3 replaces that treatment. L1 dev gold after this round: 47 exact links, a summed per-focal work gold of 47, and 24 distinct gold work items.

## Round 2: #1298, regression twins

**What prompted it.** The overnight linker loop (#1297) reported two groups of its own L1 dev errors as suspected gold errors: the follow-up PRs' `refs` edges and the abandoned regression twins. So this round was triggered by a linker's errors, not by a blind review of the labels. It is a linker-triggered label correction.

**How it was decided.** Each case was judged from the as-of text alone: the focal event and what was visible when it happened. No linker output was used to decide a label, and no entry was added because a linker would then score higher. The entry was checked against the stored runs only afterwards.

**Follow-up PRs.** No change. #1292 already keeps `pull/<g>5 -refs-> pull/<g>4`. #1297 saw them as wrong because its base predates #1292.

**Abandoned twins.** The focal for a PR is its opening. The abandoned PR `pull/<g>3` opens an hour before its twin `pull/<g>4` opens and seven hours before it is closed, with the primary's title word for word. Both are attempts at the ticket, and nothing in the as-of view tells them apart. So `pull/<g>3 -implements-> ticket` is gold at the abandoned PR's own opening, in all four regression groups.

**Work item of the twin gold.** The new gold link names the primary work item (`<g>-primary`), because that is the ticket's item. The abandoned PR is deliberately **not** made a member of it. It stays alone in its decoy item. This is the intended treatment, not an oversight:

- At its own opening, the abandoned PR implements the ticket, so an exact `implements` pick of the ticket, or a work pick of the ticket, is correct.
- From an event after the abandoned PR is closed (the thread, the deploy, the follow-up PR), a pick of it is an error at both levels. By then its closure is visible, the deploy carries the primary's merge SHA, and the follow-up names the primary. If the abandoned PR joined the primary item, those picks would earn work credit.
- The primary PR's own opening falls between the two, and Round 3 states its rule.

`dev-gold.test.ts` pins each of these for all four groups.

**Lookup rule.** A promoted entry takes the work item of its target. The target must belong to exactly one work item. If it belongs to none or to several, building the dev world throws and names the items, as does a promoted source that is not a dev event. Nothing is picked by position. Both throws are tested.

**Effect.** L1 dev gold goes from 47 to 51 exact links, and the summed per-focal work gold from 47 to 51. The distinct gold work items stay at 24, because each new link points into a work item that already had gold. Focals with no gold go from 52 to 48. On the 36 stored step-back runs (per-event D1, mean of 3 repeats, 93 focals, $0), baseline goes 72.4 → 76.7 and the routed structure/listwise arm 79.6 → 83.9. Arms that abstain on the abandoned PR lose instead (context-plain 62.0 → 57.7). These movements are label corrections on dev. They are not evidence that any linker got better.

## Round 3: #1298, after its exact-head audits

Three changes, each with its own trigger. All three were decided from the fixture facts and the as-of text, then checked against the stored runs afterwards.

### Scenarios 7102 and 7108: the later endpoint owns the link

**Trigger.** Audit-triggered rule alignment. The #1298 audit found that this file contradicted #1295's `linking-program.md`, which says re-attribution is the accepted treatment for a link whose target is not yet visible. The decision was made from the as-of rule alone, not from any linker output: the as-of rule is the only treatment on every other world (test, L2, L3, real data), and dev must not carry its own exemption.

**The rule.** Two fixture links point from a Slack message to a PR that opens a minute later: the 7102 field message to `pull/48` and the 7108 relay message to `pull/95`. The PR is not in the message's as-of view, so the message cannot be scored for it. The link stays in the gold and moves to the later endpoint, which points back at the message.

Round 1 dropped both links with an `unreachable` verdict. That verdict is gone. A `reattribute` verdict reverses the edge when the dev world is built, so the adjudicated world itself carries the two links:

| Focal | Gold on L1 dev |
| --- | --- |
| 7102 field message | None. Abstaining is correct. |
| 7108 relay message | `discusses SIGN-28`, which is visible when the message is sent. |
| `github:scenario-7102/field-map/pull/48` | `refs slack:T7102/C7102-field/1772496060.000000` |
| `github:scenario-7108/invites/pull/95` | `refs slack:T7108/C7108-team-west/1773014520.000000`. `implements SIGN-28` stays an acceptable alternate. |

Each moved link keeps its work item, so the 7102 item has gold again and the distinct gold work items go from 24 to 25.

**Why at world-build time.** The arena scorer (`arena/score.ts`) has no as-of rule, and #1295's D1 scorer has one (`goldAsOf`). With the edge reversed in the world, both read the same gold, and #1295's rule finds nothing left to move: 0 of the 53 links have a target that first appears after its source, which `dev-gold.test.ts` asserts. The result does not depend on which of #1295 and #1298 merges first.

**The relation.** The entry states `refs` explicitly. #1295's scorer takes it from its link-back table, where a moved `discusses` becomes `refs`, but that table is not in this branch's base, so it cannot be imported here. Both of these links are `discusses` in the fixture, so the two agree.

**#1295's pinning test.** `event-score.test.ts` in #1295 expects 48 links with 2 moved. It is written against the pre-adjudication fixture gold. On the adjudicated world the same call sees 53 links and moves 0. Whichever of #1295 and #1298 lands second updates those expected values.

### The four deploys: `ships`, not `touches`

**Trigger.** Linker-triggered label correction: the linker loop (#1297) asked why four L1 deploy rows have gold `touches` when benchmark v2 gold and the production resolver use `ships`. It was decided from the SHA join in the fixture alone.

**The facts.** Each deployment event carries the merge SHA of exactly one PR, the primary it pointed at, merged an hour earlier:

| Deploy (`github.deployment.succeeded`) | `data.sha` | PR with that `mergeCommitSha` |
| --- | --- | --- |
| `regression-5100/checkout/deployments/5100` | `…c73c` | `pull/51004` |
| `regression-5101/calendar/deployments/5101` | `…c746` | `pull/51014` |
| `regression-5102/warehouse/deployments/5102` | `…c750` | `pull/51024` |
| `regression-5103/captions/deployments/5103` | `…c75a` | `pull/51034` |

A deploy that built a PR's merge commit ships it. That is the relation the production resolver emits for a deploy source and the one benchmark v2 labels, so a `relabel` verdict changes the four links from `touches` to `ships` and `dev-gold.test.ts` checks the SHA join for each. The four `touches` links that remain are the threads' links, which are unchanged.

### The still-open twin at the primary PR's opening

**Trigger.** Audit-triggered. The #1298 audit pointed out that Round 2 called a pick of the abandoned twin wrong "from any later event", but at the primary PR's own opening the twin is still open.

**The rule, from the as-of text.** When `pull/<g>4` opens, `pull/<g>3` has been open for an hour under the same title and is not closed for another six. The as-of view holds two indistinguishable attempts at one ticket. That is the same fact Round 2 used to give the twin the primary's gold, so it has to cut both ways:

- Naming the twin from the primary's opening is an **acceptable alternate**. It is not counted as a pick, right or wrong. It is acceptable as an exact `refs`, the relation that claims no more than that the two PRs are related, and as a work pick, which claims only shared work.
- It is **never required**, because the primary does not cite the twin, and it never satisfies the primary's own gold (`implements` the ticket).
- An exact pick with any other relation stays wrong. A PR does not implement a PR.
- From every focal after the twin's closure, a pick of it stays wrong at both levels, as in Round 2.

It applies to all four groups. It was decided before looking at which arms it helps.

**Scorer change that goes with it.** Acceptable alternates used to be neutral at exact level only. They are now neutral at work level too, matched by target, because the work level scores membership and not the relation. For the older acceptable entries the target already shares a work item with the focal's gold or its promoted gold, so their work picks were already hits.

### Effect on the 36 stored step-back runs

Per-event D1 with #1295's scorer, mean of 3 repeats over 93 focals, in %, $0: no Jev call, `LEDGER_OPEN_CONFIRM` unset. All 36 stored run files were loaded. The D1 scorer has no notion of an acceptable alternate, so the last two columns drop acceptable picks before scoring; the three round columns do not.

| Policy | Round 1 | Round 2 | Round 3 | Round 3, alternates neutral | Of which twin rule |
| --- | --- | --- | --- | --- | --- |
| baseline | 72.4 | 76.7 | 71.3 | 73.5 | 0 |
| route(structure-full-exact \| listwise) | 79.6 | 83.9 | 78.5 | 80.6 | 0 |
| context-plain | 62.0 | 57.7 | 55.6 | 55.6 | 0 |
| context-work-card | 62.7 | 58.4 | 56.3 | 56.3 | 0 |
| agentic-cascade | 54.8 | 53.0 | 51.6 | 52.3 | 0 |
| agentic-static | 54.5 | 52.7 | 51.6 | 52.0 | 0 |
| judge-pairwise | 66.3 | 70.6 | 65.2 | 67.4 | 0 |
| listwise | 71.0 | 75.3 | 69.9 | 72.0 | 0 |
| listwise-companion | 62.0 | 57.7 | 54.5 | 54.5 | 0 |
| retrieval-dense5 | 49.5 | 50.5 | 48.7 | 52.3 | 0 |
| structure-always-review | 69.5 | 72.8 | 67.7 | 69.9 | +1.1 |
| structure-flat | 77.8 | 81.0 | 75.6 | 75.6 | 0 |
| structure-full-exact | 68.5 | 71.7 | 66.7 | 68.8 | +1.1 |

From Round 2 to Round 3 every arm goes down, and none gains a focal. Two things cause all of it:

- **Deploys.** No stored arm ever emitted `ships` for a deploy; they emitted `touches` or a work-level `part_of`. Each arm that was right on a deploy under `touches` is now wrong on it. Baseline, listwise, judge-pairwise, structure-flat and the routed arm lose all four deploys in every repeat (12 focal passes each over 3 repeats); agentic-static loses none and context-plain and context-work-card were never right on one.
- **Re-attributed PRs.** `pull/48` and `pull/95` used to have no gold, so abstaining was right. Now each owns a link back to its message. Every arm loses one of the two in each repeat, and the two context arms lose both.

Eight of the twelve arms name the still-open twin at the primary's opening. The twin rule changes the verdict for only two of them, by one focal per repeat, because the others miss that focal's gold anyway.

These are dev label corrections. They say nothing about whether any linker got better or worse: the runs are the same stored decisions, scored against corrected labels.
