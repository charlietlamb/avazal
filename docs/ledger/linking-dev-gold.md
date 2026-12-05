# Dev gold adjudication record

The L1 dev gold is the fixture gold plus the entries in `packages/ledger/bench/linking/corpora/synthetic/dev-adjudication.ts`, applied by `paired-suite.ts` when the dev world is built. One further rule, the deploy rule in Round 3, is not an entry: `truth.ts` applies it to every dev world (L1, L2, L3 and the full synthetic dev corpus). This file records why each round was made and what it can and cannot support. It covers the dev split only. The test split, the sealed confirm split, holdout and L4 are not changed by any entry or rule here.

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

**The relation.** The entry states `refs` explicitly. #1295's scorer takes it from its link-back table, where a moved `discusses` becomes `refs`, but that table was not in this branch's base when the entry was written, so the entry does not import it. Both of these links are `discusses` in the fixture, so the two agree.

**#1295's pinning test.** `event-score.test.ts` in #1295 expects 48 links with 2 moved. It was written against the pre-adjudication fixture gold. On the adjudicated world the same call sees 53 links and moves 0. #1295 landed first, so this branch merges it and updates the test: it now pins 53 links, an empty moved list and the two `refs` links on the PRs.

### Deploys: `ships` for the PR whose merge SHA the deploy carries

**Trigger.** Linker-triggered label correction, then widened by audit. The linker loop (#1297) asked why four L1 deploy rows have gold `touches` when benchmark v2 gold and the production resolver use `ships`. The #1298 audit then found the same SHA join labelled `touches` on L2 dev, so the rule could not stay an L1 exception. It was decided from the written relation rule and the SHA join in the fixtures alone, with no linker output.

**The rule.** On dev, a gold link from a deployment event to a PR is `ships` exactly when the deploy's `data.sha` equals that PR's `mergeCommitSha` in the same org. It is `touches` otherwise. This is the relation the production resolver emits for a deploy source on a SHA join (`src/links/structural.ts`) and the one `linking.md` documents. `truth.ts` applies it when any dev world is built, so there is no per-row entry to keep in step.

**The class that stays `touches`.** A synthetic deploy lists a batch of three to eight merged PRs in its text and carries the merge SHA of the last one only. The deploy ships that one PR by SHA. The other PRs are named in the manifest text with no SHA join, and their links stay `touches`. `dev-gold.test.ts` asserts both directions on every dev world: joined means `ships`, not joined means `touches`, and no link from a non-deploy source is `ships`.

**Rows changed.**

| Dev world | Deploy links now `ships` | Deploy links still `touches` | Changed by this rule |
| --- | --- | --- | --- |
| L1 | 4 | 0 | 4, the rows below |
| L2 (scale 0.25) | 58 | 230 | 58 |
| L3 | 0 | 0 | 0, it has no deployment input |
| Full synthetic dev corpus | 209 | 905 | 209 |

The same world built with its items marked as the test split has no `ships` link, which the test also asserts: the rule does not reach the test split.

**The L1 facts.** Each L1 deployment event carries the merge SHA of exactly one PR, the primary it pointed at, merged an hour earlier:

| Deploy (`github.deployment.succeeded`) | `data.sha` | PR with that `mergeCommitSha` |
| --- | --- | --- |
| `regression-5100/checkout/deployments/5100` | `…c73c` | `pull/51004` |
| `regression-5101/calendar/deployments/5101` | `…c746` | `pull/51014` |
| `regression-5102/warehouse/deployments/5102` | `…c750` | `pull/51024` |
| `regression-5103/captions/deployments/5103` | `…c75a` | `pull/51034` |

A deploy that built a PR's merge commit ships it, so the rule changes these four links from `touches` to `ships`, and `dev-gold.test.ts` checks the SHA join for each. The four `touches` links that remain on L1 are the threads' links, which are unchanged.

All 36 stored runs are L1 runs, and the L1 gold is the same 53 links as under the earlier per-row version of this change, so widening the rule to L2 moves no stored score. There are no stored L2 or L3 arm runs to re-score.

### The still-open twin at the primary PR's opening

**Trigger.** Audit-triggered. The #1298 audit pointed out that Round 2 called a pick of the abandoned twin wrong "from any later event", but at the primary PR's own opening the twin is still open.

**The rule, from the as-of text.** When `pull/<g>4` opens, `pull/<g>3` has been open for an hour under the same title and is not closed for another six. The as-of view holds two indistinguishable attempts at one ticket. That is the same fact Round 2 used to give the twin the primary's gold, so it has to cut both ways:

- Naming the twin from the primary's opening is an **acceptable alternate**. It is not counted as a pick, right or wrong. It is acceptable as an exact `refs`, the relation that claims no more than that the two PRs are related, and as a work pick, which claims only shared work.
- It is **never required**, because the primary does not cite the twin, and it never satisfies the primary's own gold (`implements` the ticket).
- An exact pick with any other relation stays wrong. A PR does not implement a PR.
- From every focal after the twin's closure, a pick of it stays wrong at both levels, as in Round 2.

It applies to all four groups. It was decided before looking at which arms it helps.

**Scorer change that goes with it.** In `arena/score.ts`, acceptable alternates used to be neutral at exact level only (alternates v1). They are now neutral at work level too, matched by target alone (alternates v2), because the work level scores membership and not the relation. Every arena report now carries an `alternates` field naming the rule that produced it.

This change is **not** limited to the twins. It reaches every acceptable entry. For four of the five older entries the target shares a work item with the focal's gold, so a work pick of it was already a hit and nothing moves. The fifth does move: `pull/407 -> SEARCH-401` is an acceptable `implements`, and `pull/407` has no gold, so under v1 a work pick of `SEARCH-401` from it was a wrong pick on a negative control, and under v2 it is dropped and the focal counts as a correct abstention. An earlier version of this file said the older entries' work picks were already hits. That was false for this entry. `dev-gold.test.ts` pins the case.

### Scorers used in this file

Two scorers appear below and their numbers must not be compared with each other.

- **Per-event D1** is #1295's `arena/event-score.ts`. It gives one pass or fail per focal and has no notion of an acceptable alternate.
- **Arena scorer** is this branch's `arena/score.ts`, which reports precision and recall per level. It exists as alternates v1 (up to `c5612815`) and alternates v2 (now).

The `score` block stored inside each archived run file was written by the arena scorer at alternates v1 against the pre-adjudication gold. It is not comparable with any number in this file, and a fresh rescore of the same file under v2 will differ from it at work level. Compare v1 with v2 only through the side-by-side table below, where both run on the same Round 3 gold.

### Effect on the 36 stored step-back runs: per-event D1

**Scorer: per-event D1 (#1295), for every column.** Mean of 3 repeats over 93 focals, in %, $0: no Jev call, `LEDGER_OPEN_CONFIRM` unset. All 36 stored run files were loaded, and all are L1 dev runs. The three round columns score every pick. The last two columns first drop the picks that alternates v2 treats as neutral (exact picks by target and relation, work picks by target), then score with D1.

| Policy | Round 1 | Round 2 | Round 3 | Round 3, v2 alternates dropped | Of which twin rule |
| --- | --- | --- | --- | --- | --- |
| baseline | 72.4 | 76.7 | 71.3 | 73.5 | 0 |
| route(structure-full-exact \| listwise) | 79.6 | 83.9 | 78.5 | 80.6 | 0 |
| context-plain | 62.0 | 57.7 | 55.6 | 55.6 | 0 |
| context-work-card | 62.7 | 58.4 | 56.3 | 56.3 | 0 |
| agentic-cascade | 54.8 | 53.0 | 51.6 | 54.5 | 0 |
| agentic-static | 54.5 | 52.7 | 51.6 | 54.1 | 0 |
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

An earlier version of this table gave agentic-cascade 52.3 and agentic-static 52.0 in the fourth column. Those were computed with work picks matched by relation as well as target, which is not the v2 rule. Matched by target, the `pull/407 -> SEARCH-401` work pick is dropped and `pull/407` passes in every repeat of both arms (+2 focals per repeat, 54.5 and 54.1). No other cell changes.

The twin rule changes the D1 verdict for two arms, by one focal per repeat. The other arms that name the still-open twin miss that focal's gold anyway.

### Effect on the 36 stored step-back runs: arena scorer, v1 against v2

**Scorer: arena scorer, alternates v1 and v2 side by side, both on the Round 3 gold.** Explicit work picks where the arm emits them, otherwise work derived from its exact picks. Precision / recall in %, mean of 3 repeats, $0. Exact-level precision, recall and pick counts are identical under v1 and v2 for all twelve arms, so only work level is shown.

| Arm | Work P / R, v1 | Work P / R, v2 | Work picks per repeat, v1 → v2 | Rows changed, `pull/407` | Rows changed, twins |
| --- | --- | --- | --- | --- | --- |
| agentic-cascade | 94.4 / 42.1 | 98.6 / 42.1 | 24, 24, 23 → 23, 23, 22 | 3 | 0 |
| agentic-static | 94.4 / 42.8 | 98.6 / 42.8 | 24, 24, 24 → 23, 23, 23 | 3 | 0 |
| baseline | 87.9 / 73.0 | 87.9 / 73.0 | unchanged | 0 | 0 |
| context-plain | 45.2 / 6.3 | 100.0 / 6.3 | 7, 8, 7 → 3, 4, 3 | 0 | 12 |
| context-work-card | 50.0 / 7.5 | 100.0 / 7.5 | 8, 8, 8 → 4, 4, 4 | 0 | 12 |
| judge-pairwise | 85.1 / 78.6 | 85.1 / 78.6 | unchanged | 0 | 0 |
| listwise | 93.7 / 65.4 | 93.7 / 65.4 | unchanged | 0 | 0 |
| listwise-companion | 100.0 / 18.2 | 100.0 / 18.2 | unchanged | 0 | 0 |
| retrieval-dense5 | 63.3 / 82.4 | 63.3 / 82.4 | unchanged | 0 | 0 |
| structure-always-review | 70.0 / 79.3 | 75.0 / 79.3 | 60, 60, 60 → 56, 56, 56 | 3 | 9 |
| structure-flat | 81.8 / 73.6 | 89.3 / 73.6 | 47, 48, 48 → 43, 44, 44 | 0 | 12 |
| structure-full-exact | 69.5 / 77.4 | 74.6 / 77.4 | 59, 59, 59 → 55, 55, 55 | 3 | 9 |

66 stored rows change, all at work level, and each loses exactly one wrong work pick. Recall never moves.

- **Outside the twins: 12 rows.** The focal is `github:scenario-7106/search/pull/407` and the dropped pick is a work pick of `linear:SEARCH-401`, in all three repeats of agentic-cascade, agentic-static, structure-always-review and structure-full-exact. Because `pull/407` is a negative control, these four arms' work-level abstain accuracy also rises (96.8 → 99.2 for the two agentic arms, 71.4 → 73.8 for the two structure arms).
- **The twins: 54 rows.** The focal is a primary PR's opening (`pull/<g>4`) and the dropped pick is a work pick of its still-open twin (`pull/<g>3`): all four groups in every repeat of context-plain, context-work-card and structure-flat, and groups 5100, 5102 and 5103 in every repeat of structure-always-review and structure-full-exact.

### Effect on the 36 stored step-back runs: arena scorer, Round 2 gold against Round 3 gold

**Scorer: arena scorer. The Round 2 column is alternates v1 on the Round 2 gold (`c5612815`); the Round 3 exact column is the same under v1 and v2; the two Round 3 work columns are v1 and v2.** Precision / recall in %, mean of 3 repeats, $0. Only the last two columns differ by scorer alone. Every other difference in a row is a gold change.

| Arm | Exact P / R, Round 2 | Exact P / R, Round 3 | Work P / R, Round 2, v1 | Work P / R, Round 3, v1 | Work P / R, Round 3, v2 |
| --- | --- | --- | --- | --- | --- |
| agentic-cascade | 68.2 / 57.5 | 64.5 / 49.1 | 90.2 / 41.8 | 94.4 / 42.1 | 98.6 / 42.1 |
| agentic-static | 68.0 / 56.9 | 62.5 / 47.2 | 90.3 / 42.5 | 94.4 / 42.8 | 98.6 / 42.8 |
| baseline | 77.9 / 71.2 | 69.3 / 61.0 | 87.6 / 73.9 | 87.9 / 73.0 | 87.9 / 73.0 |
| context-plain | 95.8 / 15.0 | 95.8 / 14.5 | 45.2 / 6.5 | 45.2 / 6.3 | 100.0 / 6.3 |
| context-work-card | 85.2 / 19.0 | 85.2 / 18.2 | 50.0 / 7.8 | 50.0 / 7.5 | 100.0 / 7.5 |
| judge-pairwise | 66.3 / 74.5 | 59.3 / 64.1 | 83.0 / 79.7 | 85.1 / 78.6 | 85.1 / 78.6 |
| listwise | 80.0 / 62.7 | 70.0 / 52.8 | 93.5 / 66.0 | 93.7 / 65.4 | 93.7 / 65.4 |
| listwise-companion | 100.0 / 15.0 | 73.8 / 10.7 | 100.0 / 17.0 | 100.0 / 18.2 | 100.0 / 18.2 |
| retrieval-dense5 | 46.9 / 75.2 | 42.0 / 64.8 | 62.7 / 83.7 | 63.3 / 82.4 | 63.3 / 82.4 |
| structure-always-review | 80.0 / 65.4 | 79.7 / 56.6 | 68.3 / 80.4 | 70.0 / 79.3 | 75.0 / 79.3 |
| structure-flat | 76.6 / 68.6 | 74.4 / 58.5 | 79.7 / 74.5 | 81.8 / 73.6 | 89.3 / 73.6 |
| structure-full-exact | 71.4 / 71.9 | 69.7 / 62.3 | 67.8 / 78.4 | 69.5 / 77.4 | 74.6 / 77.4 |

Exact level falls for every arm that picked on a deploy or on a re-attributed PR, for the reasons given under the D1 table. Work level barely moves on gold alone, because the deploy relabel does not change a work item and the two moved links keep theirs.

### #1295's stored report

#1295's `event-report.ts` was run over the same 36 files twice at $0: on #1295's own head (`01a71280`) and with its two scorer files copied onto this branch's world. After #1295 landed and was merged into this branch, the report was regenerated from the merged tree with no copied files and is byte-identical to the second run (SHA-256 `cea0c3e4…`).

- The report **does change** once this branch's gold is under it: 48 gold links become 53, the two re-attributed links disappear from its `reattributed` block (2 → 0, as the world now carries them), and focals with no gold go 51 → 46. Its D1 `all` column becomes the Round 3 column of the D1 table above, for all thirteen policies.
- The deploy rule's widening to L2 and the full dev corpus changes **nothing** in it. The report built on this branch is byte-identical to the one built on the previous head `d4acd23c`, because the report reads L1 only and L1's gold is the same 53 links.
- #1295's as-of rule has no link-back relation for `ships` and would throw if a `ships` link had to move. None does: on L1, L2, L3 and the full dev corpus the moved links are `refs` and `touches` only, since a deploy always follows the merge it carries.

So #1295's pinned report and its `48 links, 2 moved` test hold only on the pre-adjudication gold. Once this gold lands the test's expected values become 53 links and 0 moved, and the stored report's SHA-256 changes from `ed2ae612…` to `cea0c3e4…`. #1295 landed first, so this branch carries the update: the test pins 53 and 0, and the numbers `linking-program.md` quotes from the report are the `cea0c3e4…` ones.

These are dev label corrections. They say nothing about whether any linker got better or worse: the runs are the same stored decisions, scored against corrected labels.
