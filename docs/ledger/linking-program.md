# Linking program: where we are, what is wrong, and how we get to 95%

Status: draft for Charlie's review, 2026-12-05. No production code changes, no Jev or paid calls, and the confirm seal untouched. Every number below is either **measured** or marked **estimate**. Measured numbers come from the committed per-event scorer (`bench/linking/arena/event-score.ts`, `event-report.ts`) run over the stored runs on `hoplite/linking-step-back--results` @ `49a99f4b`. The independent difficulties audit (thread `thr_89813bd92d20441cabd2c3cccb040026`, swarm evidence `sc_e3a469658f801976ba7b6033b85237c2bab823466d9044b6375686f965859c24`, `sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`) is cited as "the audit". The two audits of this doc's first draft are `sc_d46c07179ef7a40b8729e658b2c278889ca0c070062db93e9880347d8534e05b` (Opus) and `sc_f84482c756eb357222ca14f6977bbe22fc30f35c9e8943162287a2d7cb5f60e5` (Sol).

## The short answer

- **Target (Charlie, 2026-12-05):** at least 95% of all events that flow in end up with entirely correct link decisions, including events that correctly get no link. This is measured on a realistic timeline replay with a lower 95% bound. **Every event type must also reach point ≥ 95% with a lower bound ≥ 0.90** (Charlie: "Add the floor").
- **Today:** on the only benchmark every arm has run (L1/dev, 93 synthetic events), the baseline gets **71.3% of events right under the written rule (D1)** (95% CI 61–80). The best routing of existing arms gets 78.5%, but that route was picked on the same set, so 78.5 is in-sample. The older, looser "legacy" measure gives 73.5 and 80.6. No one has measured real events yet.
- **Reachable?** Plausibly, at work-item level, but nothing today shows it. A hindsight selector that sees the gold and picks the best of 12 arms per event reaches 92.1% (D1) on L1, itself short of the 95% target. That is an **upper bound** for choosing among today's arms on this set, not a floor and not a forecast for real events. It does not rule out candidate problems on real data.
- **Where it may not reach 95%:**
  - ID-free Slack-style messages are at 50.8% under D1 today (CI 30–74; 60.3% under legacy). Their ceiling is likely 85–95%, set by how often two careful people agree.
  - Exact-PR choice among sibling PRs reaches only 73% even when the judge is handed the right work item (oracle, fixture gold, 48 links), so the system must fall back to the work item there.
  - Deploys may not have enough real events to pass the floor at all (D2).
- **Data:** Avazal has no Slack or Linear. Real chat comes from a public developer chat whose threads discuss the same repo's PRs (recommended: the Lean community Zulip with `mathlib4`, D2.1). Tickets come from public Apache Jira joined to GitHub PRs. GitHub events come from Avazal's own history, plus Autumn's later.
- **Spend:** paid labelling is capped at **$20–30** (Charlie). Most gold comes free from GitHub, Jira and Zulip structure. One cheap model labels only the ID-free strata, a second model checks a sample, and a human adjudicates only disagreements.
- **How long:** about 4–6 weeks of wall-clock time with 4–5 parallel threads. The first two weeks build a benchmark that can carry the claim.

---

## Part A. Current progress

### A1. What is built

| Piece | Where | State |
|---|---|---|
| Arena: as-of shortlist, approach contract, baseline, capped Jev runner, receipts | `packages/ledger/bench/linking/arena/*` | Merged into `hoplite/ledger-linking` (#1275, `d230ee69`) |
| Bench tiers: conversation-rich L3, split-first Avazal L4, sealed confirm with a single-opening claim protocol | `bench/linking/arena/tiers.ts`, `corpora/*`, `confirm/*` | Merged (#1277, `f91e419e`) after several audit rounds; both auditors passed `d0ecf360` (`sc_195c0a66f6ff96ed54f940c53fb0426b4c546dcd4c010fe6ec3d0e65855f54cf`, `sc_7155f1d66e386e11fa7adc251ce7ae6be72f7142d3171c3d884ae7d7b361e559`) |
| Per-event scorer (legacy, D1, exact-only), with tests and a report over stored runs | `bench/linking/arena/event-score.ts`, `event-report.ts` | Merged into `hoplite/ledger-linking` (#1295) |
| Five spikes: retrieval, judge shapes, context, structure, agentic | `bench/linking/approaches/*`, `docs/ledger/linking-spikes/*` | Open PRs (#1276, #1283, #1287 and others), not merged |
| Step-back: one scoreboard over all arms, error buckets, oracle, recommended design | #1293, `docs/ledger/linking-spikes/step-back.md` | Both auditors passed `894ead0f` (Fable: `sc_27200ad947ff87711c0e5b2e1f3730c7b01069c8863d2d21defc351bb64342e1`, Sol: `sc_7c2993f1a0d4b86c8f153568744f0524a81d1c51ea504b6ff13757d28573c913`); Opus had passed `b06a214d` (`sc_86ab824447ec402659118e761173664f7f8b46bcd3136f6f1f36f28f518aa2b9`). The head that lands merges this tree (`2623991f`) and regenerates the step-back's adjudicated columns on the 53-link dev gold; its fixture-gold numbers (48 links) are labelled there |
| Dev gold adjudication | #1292, with Round 3 in #1298 (`linking-dev-gold.md`) | Part of this tree: #1292 lands on `hoplite/ledger-linking` immediately before #1298, which carries this doc's numbers. At `d250c985` it **failed both auditors** (relation-blind "acceptable" forgiveness; a twin rule that credits visibly closed decoys). The revised head `5ef1e6ac` passed both auditors (Opus: `sc_23d029dcaae1aa97b074ddca4638cd514f13bbf24028ca97e2d34fecefedae9c`) |
| Production link model and deterministic engine (4b.1) | `packages/ledger/src/links/*` | **Merged to `main`** (#1288, `bb97b5c3`) |
| Staging deploy re-projects links after migrating | #1294 | Merged to `main` (`65bdd023`) |
| Production scoring and shortlist (4b.2), work deriver (4b.3), jobs (4b.4), eval (4b.5), Jev judge (5b) | plan §16 | Not started. 5b is gated on the §6.6 privacy approvals |

### A2. Today's numbers, honestly

L1/dev has 93 focal events, 53 gold exact links (41 ID-free, 12 ID-bearing) and 25 distinct gold work items, counting the work items those 53 links point into; the dev world holds 46 work item records in all. The numbers are three live repeats on the adjudicated dev gold (`linking-dev-gold.md`, Round 3), with zero failed rows and zero failed calls.

**Three per-event measures, defined in D1 and implemented in `event-score.ts`:**
- **D1** is the headline from now on. An exact link must be a gold edge. A work-level link must land in a gold work item with that item's gold relation. Every gold link must be covered by one of those. Any extra link outside the gold items is an error.
- **Legacy** is the measure behind the first draft's 72/76. Any link, exact or work-level, gets credit when it lands in a gold work item with a gold relation. So an exact pick of the wrong sibling PR counts as right.
- **Exact-only** needs exactly the gold edge set and no work-level links at all.

| Arm | D1 (headline) | Legacy | Exact-only | Slack ID-free (21), D1 / legacy | No-gold (46) |
|---|---|---|---|---|---|
| baseline (semantic+manifest+judgeall) | **71.3** | 73.5 | 71.3 | 50.8 / 60.3 | 89.1 |
| listwise (pick one or none) | 69.9 | 72.0 | 69.9 | 66.7 / 76.2 | 93.5 |
| structure-flat | 75.6 | 76.7 | 44.4 | 73.0 / 77.8 | 89.9 |
| judge-pairwise | 65.2 | 67.4 | 38.7 | 46.0 / 55.6 | 78.3 |
| structure-full-exact | 66.7 | 66.7 | 34.4 | 71.4 / 71.4 | 69.6 |
| listwise-companion | 54.5 | 56.6 | 54.5 | 50.8 / 60.3 | 100 |
| context-plain | 55.6 | 55.6 | 55.6 | 33.3 / 33.3 | 100 |
| retrieval-dense@5 | 48.7 | 53.0 | 48.7 | 55.6 / 69.8 | 60.1 |
| agentic-cascade | 51.6 | 53.4 | 51.6 | 28.6 / 36.5 | 91.3 |
| **route: structure-full-exact for ID-bearing, listwise for ID-free** (in-sample) | **78.5** | 80.6 | 68.8 | 66.7 / 76.2 | 93.5 |
| any arm right per event (hindsight, gold-aware upper bound) | 92.1 | 92.1 | 83.9 | 93.7 / 93.7 | 100 |

All cells are percentages of events: the mean over three repeats. `event-report.ts` also prints the per-repeat counts, for example baseline D1 66/67/66 and route D1 73/72/74 of 93.
- **As-of re-attribution (D1 rule below) is now in the dev gold itself:** the Slack messages in scenarios 7102 and 7108 `discusses` `pull/48` and `pull/95`, which did not exist yet. On the fixture gold (48 links) the scorer moved those two links onto the PRs, pointing back with `refs` (the link-back relation, see D1). Round 3 of `linking-dev-gold.md` (#1298) builds the dev world with them already on the PRs, so the scorer now sees 53 gold links and moves none. A test pins the 53 total and the empty moved list, so this note fails loudly if the gold changes. The table above is the stored 36-run report on that gold (`event-report.ts`, three repeats, SHA-256 `cea0c3e4…`); the report on the fixture gold was `ed2ae612…`. Every cell that differs from it is a dev label correction on the same stored decisions, not a linker gain and not held-out evidence: baseline D1 69.2 → 71.3, route 73.1 → 78.5, any-arm 95.0 → 92.1, listwise-companion 60.6 → 54.5, and the no-gold slice shrinks from 51 to 46 events.
- **Legacy cross-check:** on the fixture gold before re-attribution, both auditors' replays reproduced the legacy columns for baseline, route and any-arm (72.4, 76.3, 96.1).
- **Agentic rows:** they are lower here than in Opus's replay. The committed scorer also checks the relation of work-level links, and agentic emits the right target with the wrong relation about 12 times per run.

**Intervals** are two-sided 95% Clopper–Pearson on one representative repeat, since repeats agree within ±1 event:
- baseline D1: 66/93 → 61–80
- route D1: 73/93 → 69–86
- baseline legacy: 68/93 → 63–82
- Slack ID-free baseline D1: 11/21 → 30–74
- baseline exact precision: 32/50 → 49–77
- baseline exact recall: 32/53 → 46–74

The three repeats are not pooled into 279 independent trials. Repeats share events, so pooling would overstate certainty. **Every interval is far wider than the gaps between arms.** No arm can be shown better than the baseline on this set except by large margins.

The route and the any-arm row were both chosen after seeing L1/dev results:
- The route's 78.5 is in-sample, and the gain over baseline (+7) is inside the noise.
- The any-arm row picks, for each event, any arm that happened to be right, using the gold. It says how much the existing arms disagree in useful ways, not what a real selector can reach.

The "adjudicated" 86/69 and 90/59 are **not** results. The audit re-derived them step by step:
- Raw 65/67 becomes 63/75 after dropping 6 gold links, then 63/68 after adding 4 required ones.
- It reaches 85/68 only by deleting 39 "acceptable" picks from the precision denominator, 27 of them wrong `implements` edges.
- It reaches 86/69 by the twin rule. The rule's premise is false: the abandoned PR's close is visible at all four regression Slack focals (`sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`, `sc_ec4287b01c0503d0cbc53f05e4758d5502b51611d0b08e029b489e3d642df274`).

Older large-n numbers (#1240, confirm split, frozen config):
- PR→ticket two-key: 419/419, lower bound 0.993.
- thread→PR: 280/407.
- thread→ticket: 684/919.
- `touches`: 486/832.

These were exact-edge scored. The audit found that the confirm result files were committed in #1240, so that split must be treated as possibly spent.

## Part B. Where it goes wrong

The audit's counts in this part were taken on the fixture gold (48 links), before the dev gold was adjudicated; they are not regenerated here. Per baseline run there are about 33 link-level errors. The audit splits them as roughly **16 linker errors** and **17 gold problems** (5 broken, 12 disputed). The linker's own errors, by stage:

| Stage | Per run | What happens | Example |
|---|---|---|---|
| Never shortlisted | 9 | The target never reaches the judge. 3 of these are ID-bearing `refs`. **Gold `refs` recall is 0/12** for baseline, listwise and pairwise | `Refs https://…/pull/127`, `Duplicate of FORM-33`, `Back out parallel PDF previews…` (a revert) |
| Accepted without a judge | 3 | Keyword/feature score passes the policy, judge never asked | "For the incident drill, hand out the empty shard map printout" → "Roll back the empty shard map" |
| Judged false positive on a message with no link | 2 | Shared-word decoy passes | "The calendar team lunch moved; don't set a reminder for the old slot" → reminder PR and ticket |
| Abstained on a real link | 1.3 | Judge said no on a short continuation | "Down in the loading bay the reader loses signal…" |
| Judge picked the wrong target | 0.7 | Mostly sibling PRs in the right work item | regression primary vs follow-up |

What the audit found across the arms:
- **Relation confusion is near zero** in the judge arms: `discusses`, `implements` and `touches` are never mistaken for each other. **The errors are link vs no-link, plus which target.** The relation classifier is not the problem.
- The exception is the agentic arm. It gets the right target with the wrong relation 12 times per run, emitting `discusses` where the gold is `refs` or `touches`.
- Each arm fails in its own way:
  - dense@5 accepts about 27 false links per run unjudged.
  - pairwise makes 5.3 wrong-target and 6.3 no-link false positives per run.
  - structure picks the wrong sibling PR 8.3 times per run.

Findings that hold across the arms:

1. **The thread is treated as the source, not as context.** The baseline concatenates the Slack thread into the source text (`org-index.ts`). On the 150-focal synthetic context set this links 15/15 off-topic replies and 15/15 explicit topic switches to the thread's PR. Judging the message alone (context arms) fixes the switches but loses 30/30 continuations.
2. **Deterministic links are missing from the shortlist.** These are `Refs <URL>`, `Duplicate of KEY`, revert, and "Follow-up to <URL>". On the adjudicated dev gold (12 ID-bearing links) structure-full-exact and structure-flat already get them at 100% and 97% recall; structure-always-review gets 81%.
3. **Shared-vocabulary decoys** pass pairwise yes/no. A listwise "pick one or none" cut judge-yes false positives from 11–13 to 3 per run (fixture gold, the audit's classifier). `step-back.md` counts the same runs as 16–18 → 6–8 with its own classifier (`stepback/buckets.ts`), which draws the bucket differently; the two pairs are not comparable with each other.
4. **Sibling PRs.** Even handed the gold work item (oracle), the listwise judge picks the exact sibling only 73% of the time. Work-level is then 100/80.
5. **Underspecified messages.** "Ship that one if everyone agrees" and "the one I was just talking about" can't be resolved by anything in the as-of view. The right answer is to abstain or ask.

The benchmark adds errors of its own:

1. **Half the gold is one scenario copied four times:** 28 of 53 links come from the regression template. Only 23 gold links start from Slack, and most families have 1–4 gold links.
2. **Gold labels are wrong or disputed** in about half of each run's errors. The twin PRs are word-for-word identical with different gold. In ticket-vs-PR cases both answers are right but only one is labelled. Companion PRs are labelled `implements`. On the fixture gold `paired-suite.ts` dropped every `pr→pr` edge in the regression orgs; the dev gold now keeps the follow-ups' `refs` edges, and the builder still drops the other `pr→pr` edges there.
3. **Two gold targets are invisible at the as-of time** (`pull/48`, `pull/95`). Re-attribution is the accepted treatment (D1 as-of rule): the links stay in the gold and sit on the PRs, pointing back with `refs`. On the fixture gold the scorer moved them itself (2 of 48 links). #1292 at first marked the same two links `unreachable` and dropped them; Round 3 of the dev gold (#1298, which lands directly after #1292) replaces that treatment and builds the dev world with the two links already on the PRs. So the scorer now moves none, and the pinning test in `event-score.test.ts` pins 53 links and an empty moved list: a change that drops or moves them fails the test, which keeps the A2 table from going stale silently.
4. **The ID-bearing split ignores SHAs** (audit).
5. **Gold was adjusted after seeing predictions** (#1292). Both auditors failed it at `d250c985`, and the revised head `5ef1e6ac` then passed both. Whatever version lands, it is dev gold edited after results, so it cannot back a held-out claim.

## Part C. Bottlenecks

| Bottleneck | Evidence | Cost today | Fix (Part D) |
|---|---|---|---|
| **Benchmark too small to decide anything** | 93 events, 53 links. Per-event CI is ±10 points, while the close contenders differ by 1.4–5.7 (baseline 71.3, listwise 69.9, structure-flat 75.6 under D1). Arms further behind are not what this shorthand covers | Every "improvement" is noise. No arm reaches a 95% lower bound at any coverage | Benchmark v2, sized below (D1, D2) |
| **Labels written by the bench author, then edited after seeing results** | #1292 failed both auditors at `d250c985`. The 40% gold-error share (fixture gold, 48 links) | Inflated numbers (86/69, scored on the withdrawn 46-link overlay gold), lost trust, re-audits | Structural gold where it exists, independent model labels plus human adjudication elsewhere, and a frozen scorer (D2, D3) |
| **Scorer churn, and a written rule the scorer didn't follow** | Same-work credit (#1240, corrected), "acceptable" forgiveness and twin rewriting (#1292), relation rewriting (step-back overlay). The first draft of this doc wrote D1 but scored legacy (`sc_d46c07179ef7a40b8729e658b2c278889ca0c070062db93e9880347d8534e05b`, `sc_f84482c756eb357222ca14f6977bbe22fc30f35c9e8943162287a2d7cb5f60e5`) | Numbers aren't comparable across PRs | One committed scorer with named measures and tests. Changes need both auditors and a full rescore (D3) |
| **Audit and seal process cost** | #1277 went through several FAIL/PASS rounds on the claim protocol before passing; #1292 failed both auditors, then needed a revision. Confirm files committed in #1240 | Days of audit cycles; one held-out split spent | Seal by time window on real data, committed hash, labels held outside experimenter threads, open once (D2) |
| **Real data for the hard classes** | Avazal GitHub snapshot: 1,211 PRs, 3,079 commits, 588 PR comments, 1,102 cross-refs, but 12 issues. **Avazal has no Slack or Linear** | ID-free chat and tickets have no in-house real data | Public chat and ticket sources joined to their GitHub repos (D2.1) |
| **Spend custody** | Arena caps: $1.50 per approach, $10 incremental. #1240 used $5.19 of a $25 cap; one earlier run's spend unknown | Labelling is capped at $20–30 total | Structural gold first; model labels only where no structure exists (D2.3) |
| **Production wiring gap** | Arena approaches live in `bench/`. Production 4b.1 (#1288) is merged to `main`, but 4b.2 (scoring, shortlist) and 5b (judge) aren't started | Bench wins don't reach users. The production linker at `d31a54f` concatenates threads | Each stage's winner ports behind the existing ports (`LinkJudge`, scored rules), with a bench-vs-prod parity test (D6.3) |

## Part D. How we get to 95%

### D1. Target definition (fixed before any result)

**Headline metric: per-event accuracy under D1.**
- **Unit:** every event in a timeline replay, linked at its own as-of time with only what was visible then. Events are chat messages and replies, PRs, commits and pushes, reviews and PR comments, deploys, tickets and ticket status changes.
- **Emitted links:** every non-abstained link the system would write: `extracted`, `inferred` at or above its rule's `show` bar, and `auto`. `mentions` and `replies_to` are structural context and are checked by the deterministic tests, not by this metric.
- **When an event is correct (D1), all three must hold:**
  1. Every exact link is a gold edge, with the right target and relation.
  2. Every work-level link points into a gold work item, with a relation that item has in gold.
  3. Every gold link is covered, either by its exact edge or by a work-level link to its work item with its relation.

  Any extra link that fails 1 or 2 makes the event wrong. A redundant work-level link to a gold item next to the right exact link is allowed. An exact pick of a sibling PR is wrong under D1, even though the sibling is in the gold item.
- **As-of re-attribution:** a gold link is scored on the event at which both endpoints exist. If its target first appears after the focal event, the focal event is not scored for it; the later endpoint owns it as a link back to the earlier event, with the same work item and the relation that is correct for the new direction. One table in `event-score.ts` holds the mapping: `discusses`, `implements`, `fixes` and `refs` become `refs` (the production resolver's relation for a non-message source, and the benchmark v2 rule that a ticket created after its PR `refs` it), `child_of` and `contains` swap, `touches` stays. Any other relation on a moved link is rejected, not guessed: the scorer throws, so the report stops instead of scoring. That includes the production-only relations `ships` and `merged_as`, which no L1 gold link uses. Benchmark v2 has deploy links, so it must add their link-back relation to the table, with a test, before a moved deploy link can be scored. The table doesn't cover a message as the later endpoint; benchmark v2 marks those `disputed`, and L1 has none. A link whose endpoint never appears stays with its source. Implemented as `goldAsOf` in `event-score.ts`.
- **Failed and missing rows:** a row with a failure or a failed call, or an arm with no run for a repeat, is an error for that event under every measure, never an abstention. This is deliberately stricter than `score.ts`, which keys on `failure` alone: a row that kept valid decisions after a failed call is still an error here, because its decision set may be incomplete. `event-report.ts` rejects a run file whose rows are not exactly the tier's focal set, and lists every cause of a lowered mean in `unscoredRows`: dropped rows per run, and each arm (including the two routed arms) with no run file for a repeat. The number of repeats is a required argument, not read from the file names, so a repeat missing from every arm is listed and scored zero like any other missing run. The report stops with an error on a directory with no run files, a run file numbered outside the expected repeats, or two run files for the same arm and repeat (it names both). None of the 36 stored runs has a failed row or call, and `unscoredRows` is empty for them.
- **Events with no gold:** correct only when nothing is emitted. Suggestions below `show` don't count.
- **Abstention:** allowed. On an event with gold, abstaining is a miss. Labellers may mark an event `ask` (a careful human with the as-of view can't decide). On such an event, abstaining is correct and any link is wrong.

**Reported alongside, not gated:**
- **Legacy** (any link credited by its work item) for comparison with older numbers.
- **Exact-only:** the exact gold edge set, with no work-level links.
- **Per-link precision and recall:** at work and exact level, per relation class.
- **Human-agreement ceiling:** labeller agreement before adjudication, per stratum.

**The claim:**
- **Headline:** the one-sided 95% lower bound of the weighted per-event accuracy is at least 0.95.
- **Weights:** stratum accuracies are combined with weights fixed in stage 0 before any v2 result, so stratum top-ups can't move the headline. Proposed weights, from Avazal's GitHub mix plus an assumed chat and ticket share: commit 35, PR 15, comment/review 10, deploy 5, chat ID-bearing 5, chat ID-free 20, ticket 10. Charlie may change them until stage 0 freezes them.
- **Bound:** a stratified cluster bootstrap by thread, topic or PR, alongside Clopper–Pearson. The lower of the two is reported.
- **Per-type floor (decided):** every gated event type must reach point ≥ 95% and lower bound ≥ 0.90 on the same evidence. A type that misses the floor, or lacks the events to test it, is named in the claim. Its links stay suggestions, never `auto`.

**Gated strata** (8): commit, PR ID-bearing, PR ID-free, comment/review, deploy, ticket, chat ID-bearing, chat ID-free.

**Sample size.** Exact one-sided Clopper–Pearson, 80% power, from `cp.py` and `floor.py` (scratch; they move into `bench/linking/gates.ts` in stage 0).

| True rate | Headline bound ≥ 0.95 (n) | Floor: point ≥ 95% and bound ≥ 0.90 (n) | Floor power at n = 130 effective |
|---|---|---|---|
| 99% | 130 | 50 | 1.00 |
| 98% | 260 | 70 | 0.98 |
| 97.5% | 390 | 80 | 0.95 |
| 97% | 630 | 90 | 0.90 |
| 96% | — | 140 | 0.73 |

These n are **independent** events. Chat replies in one topic and commits in one PR are correlated, so:
- **Design effect:** planning assumes about 1.5 per stratum, with at most 3 events per thread or topic and 5 per PR.
- **Per stratum:** 200 events per split per gated stratum, about 130 effective. That gives 90% floor power at a true 97% and 73% at 96%.
- **Headline:** 8 strata × 200 = 1,600 events per split, more than the 390 × 1.5 the headline needs.

This is power under the stated independence and design-effect assumptions, not proof. The real design effect is measured on dev v2, and the sizes are raised before test and confirm are cut if it is higher.

### D2. Benchmark v2

#### D2.1 Sources (Avazal has no Slack or Linear)

Researched 2026-12-05. Nothing has been downloaded.

| Source | Licence | Size | Gold links | Match to our events | Use |
|---|---|---|---|---|---|
| **Lean community Zulip** (`mathlib4`, `PR reviews` streams), [public archive](https://leanprover-community.github.io/archive/), joined to `leanprover-community/mathlib4` on GitHub | Web-public archive with no stated licence. mathlib4 code is Apache-2.0 | `mathlib4` 6,722 topics, `PR reviews` 2,786 topics (archive index). About two-thirds of PR-review topic titles cite a PR number (14 of the first 15) | **Free topic-level silver gold:** the PR number in the topic title. ID-bearing messages that cite `#N` are free. ID-free messages inside a PR topic get "continues the topic's PR?" from the model labeller | **Closest real match:** a team chatting about its own repo's PRs, in threads, with ID-free continuations and topic drift. Differences: open-source, a maths domain, and topic titles that would leak the ID, so the as-of view must hide the title | **Primary for chat (both strata)** |
| rust-lang Zulip (`t-compiler` and others), public archive via [`rust-lang/zulip_archive`](https://github.com/rust-lang/zulip_archive), joined to `rust-lang/rust` | Web-public with no stated licence | Not measured (archive site moved) | Same as above | Same shape, more software-like vocabulary | Backup chat source |
| Software Slack chats, disentangled ([Chatterjee et al., MSR '20](https://doi.org/10.1145/3379597.3387493), [repo](https://github.com/preethac/Software-related-Slack-Chats-with-Disentangled-Conversations)) | No licence file; collected with channel admins' permission | 38,955 conversations, 437,893 messages (python, clojure, elm) | None: Q&A help channels with no repo of their own | Q&A help, not a team's work | Hard negatives (no-gold chat) only |
| DISCO Discord chats ([Subash et al., MSR '22](https://doi.org/10.1145/3524842.3528018), [Zenodo](https://zenodo.org/records/5909202)) | Zenodo "Other (Open)" | 28,712 conversations, 1.5M messages (Python, Go, Clojure, Racket) | None | Q&A | Hard negatives only |
| Gitter live chat ([Shi et al., FSE '21](https://arxiv.org/abs/2107.05823), [repo](https://github.com/LiveChat2021/LiveChat), MIT; ISPY 750 labelled dialogs) and GitterCom ([Parra et al., MSR '20](https://par.nsf.gov/servlets/purl/10220039), 10,000 messages with purpose labels) | MIT (LiveChat repo); GitterCom not checked | 173K dialogs from 8 communities; 10K messages | Issue–solution pairs and message purposes, not code links. Rooms map to GitHub repos, so `#N`/URL messages give ID-bearing gold | Mostly user Q&A | Not used, unless Zulip falls through |
| **Public Jira Dataset** ([Montgomery et al., MSR '22](https://doi.org/10.1145/3524842.3528486), [Zenodo v7](https://zenodo.org/records/15719919)), joined to `apache/*` GitHub PRs | **CC BY 4.0**, anonymised | 16 Jiras, 2.7M issues, 9M comments, 1M issue links (5.8 GB) | **Free structural gold:** Apache PR titles carry the Jira key (`KAFKA-1234: …`), so ticket↔PR is deterministic. Masking the key gives an ID-free PR→ticket probe | Real tickets, status changes and comments, and PRs that implement them | **Primary for tickets** and PR→ticket |
| SEOSS 33 ([Rath & Mäder 2019](https://doi.org/10.1016/j.dib.2019.104005)) | **CC BY-NC-ND 4.0** | 33 projects, issues, commits, trace links | Heuristic trace links | Good | **Excluded:** non-commercial licence |
| Issue–commit link recovery sets: [Hybrid-Linker](https://github.com/MalihehIzadi/hybrid-linker) (ICSME '21, [data CC BY 4.0](https://zenodo.org/records/5067833), 12 projects), [EALink](https://github.com/KDEGroup/EALink) (ASE '23, 6 projects), [one-to-many benchmark](https://doi.org/10.5281/zenodo.14988703) (2025) | CC BY 4.0 / unstated / Zenodo | 12 / 6 / 4-language projects | Issue IDs in commit messages, removed for the task | Commit→ticket only, with artificially masked IDs | Optional cross-check for the commit→ticket ID-free probe, not gated |
| **Avazal GitHub** (`charlietlamb/avazal`) | Own data | 1,211 PRs, 3,079 commits, 588 comments, 1,102 cross-refs, Actions deploy runs | Free: sha, branch, `#N`, URLs, closing keywords, merge and deploy shas | Exactly our product's GitHub events | **Primary for commit, PR, comment/review, deploy** |
| **Autumn GitHub** (`useautumn/autumn`, private, connected as a Hoplite project) | Autumn's data, with its consent | Not measured (the repo is private to this token) | Same structural cues as Avazal | A second real company. Adds org diversity to the GitHub strata | Added in stage 1 after a read-only size check |
| Autumn Slack | Needs an export from Charlie with Autumn's consent | Unknown | Labelled like Zulip | Slack to-do lists, which may not resemble discussion | Optional held-out "company Slack" sanity stratum. Not primary, not gated |

**Recommendation:** the Lean community Zulip is the primary source for ID-free chat, with the rust-lang Zulip as backup. Synthetic L3 only supplements rare families (topic switches, `ask`), is reported separately and is never pooled into the real headline.

**Before any pull (stage 1):**
- Confirm the Zulip archives' terms allow internal evaluation use.
- Store only pointers and hashes in the repo, never raw message text.
- Get Autumn's consent before touching its data.

#### D2.2 Splits

Each source is replayed as its own timeline and cut into three time windows: dev (oldest), test, and confirm (latest, built and hashed in stage 1, opened once at stage 5). Within one org, windows can't be org-disjoint, so separation is defined per source:
- **No thread or topic, PR, issue or work item spans two splits.** Events whose thread or PR crosses a boundary are dropped, and there is a two-week buffer between windows.
- **No gold target in a later split is visible in an earlier one,** except as history that the as-of view already shows.
- **Machine checks:** every gold target is visible at its event's as-of time, plus the separation rules above. The five-word shingle check stays for synthetic data only, since real people repeat phrases.
- **Top-ups:** events added to a stratum to reach 200 count only for that stratum's floor. The headline uses the frozen weights (D1), so top-ups can't move it.
- **Confirm custody:** from stage 1, confirm labels are produced by a labelling thread that runs no experiments. They are stored sealed, with only the hash committed. Experimenter threads never read raw confirm labels or confirm events, and only the claim protocol from #1277 opens them.

#### D2.3 Labels within $20–30

| Stratum (per split) | Gold source | Paid labels |
|---|---|---|
| commit, PR ID-bearing, comment/review, deploy (Avazal, later Autumn) | Deterministic: sha, branch, `#N`, URLs, closing keywords, merge and deploy shas, `Refs`, revert, "Duplicate of" | None. A 5% sample is spot-checked by the cheap model for parser bugs |
| ticket (Apache Jira + GitHub) | Deterministic Jira key ↔ PR | None, apart from the same 5% spot check |
| chat ID-bearing (Zulip) | `#N` or URL in the message | None, apart from the same 5% spot check |
| **chat ID-free** (Zulip) | Topic PR as silver gold. The cheap model decides continues / off-topic / `ask` / other target | **200 × 3 splits** |
| **PR ID-free** (Avazal follow-ups without IDs; Apache PRs with the key masked) | Masked key or adjudicated cross-ref as silver gold. The model confirms | **200 × 3 splits** |

Spend, estimated at about $0.005–0.01 per event for a cheap model with a 4–6k-token as-of view, and about $0.04 for a stronger model:
- **Cheap model (one model family, never Jev):** about 1,200 ID-free events, about $6–12.
- **Second-model check:** a stronger model from another family on a 20% random sample (about 240 events), about $8–10.
- **Spot checks of structural gold:** about $2.
- **Re-runs and contingency:** the rest, up to the $30 cap.
- **Human adjudication:** only disagreements, that is cheap model vs silver gold, plus cheap model vs second model on the sample. Expect 15–25% of the 1,200, about 200–300 events and 4–6 hours. Charlie or a named delegate does it.

**What it buys:** 8 strata × 200 events per split. That is about 130 effective events per stratum: 90% floor power at a true 97%, and the headline needs only about 590.

**Strata that stay under-powered or at risk:**
- **Deploy:** only Avazal's and Autumn's own Actions runs exist. If either window has fewer than 200 deploys, the stratum is reported with its wider bound and named in the claim. It can't pass the floor without the events.
- **PR ID-free:** natural ID-free PR→PR and PR→ticket links are rare. The Apache masked-key probe fills the count, but it is semi-synthetic and labelled as such.
- **Chat ID-free:** two labels (one model plus adjudication) on 80% of events, and three on the 20% sample. Label noise there is measured on the sample, not removed. If agreement is below 95%, the floor may be unreachable by construction (D7).
- **Rare relation classes** (`follow_up_of`, revert, `touches`) are reported per link with wide bounds and not gated.

**Labelling protocol:**
1. **Guide.** The unit is (event, as-of view). A written labelling guide is committed before labelling. It holds the relation definitions from the link model, the D1 work-level vs exact rule, `none`, and `ask`, with worked examples for twins, ticket-vs-PR, companion PRs, follow-ups and reverts.
2. **Blind.** Labellers see only the event and its as-of view, never a linker output. The Zulip topic title is hidden whenever it carries the ID.
3. **Adjudicate.** Disagreements go to the human. The human's decisions on the 20% sample measure the cheap model's error, and that is published as the agreement ceiling per stratum.
4. **Ambiguous events.** An event whose exact target the adjudicator can't settle, but whose work item is clear, is labelled at work level.

**Rules:**
- **Gold and scorer changes after results are seen** need a written reason, both auditors' PASS, and a full rescore of every leaderboard row.
- **Reproducibility:** every run commits its per-row run file, its receipt (git head, corpus hash, scorer version, model id, spend) and its seed. The results branch pattern from #1293 becomes the rule.

### D3. Scorer spec

`bench/linking/arena/event-score.ts` (committed in this PR, with tests) is the per-event scorer. Stage 0 freezes it with `arena/SCORER.md` before any v2 result and adds:
- **Relation canonicalisation:** aliases and inverses per the link model, so `fixes` becomes `implements`. There is no relation forgiveness.
- **Levels:** work-level credit only through gold membership as of the event, never through a "twin" or "acceptable" list.
- **`ask` and weights:** `ask` events as in D1, and the frozen stratum weights.
- **As-of visibility:** a gold target invisible at as-of is a fixture error and fails the build.
- **Per-link P/R** per class.
- **Bounds:** Clopper–Pearson plus the stratified cluster bootstrap.

**Error attribution built into the harness.** Every wrong event gets exactly one stage, assigned in pipeline order by `arena/attribute.ts`:
1. **extraction:** a deterministic cue was missed.
2. **candidate:** the gold target was not shortlisted.
3. **judge pick:** a wrong target was picked in a wrong item.
4. **sibling:** a right item but the wrong exact target.
5. **relation.**
6. **level:** work vs exact.
7. **threshold or abstain:** the right target was judged but held back by a bar, or a wrong one passed.
8. **policy:** accepted without a judge.
9. **gold error** and **scorer artefact:** only by adjudication.

Each run then writes `report.md` and `report.json` with:
- confusion matrices over relation classes plus `none`, at work and exact level
- per-stage counts by family, event type and ID-bearing/ID-free
- the 10 worst examples per stage
- the diff against the leaderboard leader

The audit's classifier (`sc_e3a469658f801976ba7b6033b85237c2bab823466d9044b6375686f965859c24`) is the reference implementation to port.

### D4. System design

The design adds the step-back §6 recommendations one at a time. Every "expected" figure below is an **estimate** from the stored runs and oracle results named in the Evidence column. None has been run on v2.

| # | Component | Literature / practice | Moves which bucket | Evidence | Expected effect |
|---|---|---|---|---|---|
| 1 | **Structural first:** keys, URLs, `Refs`, `Duplicate of`, `This reverts`, "Follow-up to", merge/deploy shas, thread keys written as links and candidates before any model | Explicit conventions (plan §5.1) | candidate (refs 0/12), extraction | On adjudicated ID-bearing links structure-full-exact has 100% recall, structure-flat 97% and structure-always-review 81%. 4 of baseline's 7 retrieval misses (fixture gold, 48 links) are these cues | Removes ~4 link errors per run on L1. Structural strata near 99% |
| 2 | **One decision per message, thread as context**, plus a "continues the thread's work?" Noul | Cognition "share context, not merged inputs" ([post](https://cognition.ai/blog/dont-build-multi-agents)); linking-research §1 | judge FP on off-topic replies, topic switches | Thread-as-source: 15/15 off-topic and 15/15 switches wrong. Message-alone: 0/30 continuations | Up to 30 of 150 synthetic L3 events flip to correct (estimate). Largest single lever for chat |
| 3 | **Hybrid retrieval:** lexical ∪ dense@5 ∪ graph, grouped by work item | BLINK bi-encoder retrieval ([Wu et al. 2020](https://arxiv.org/abs/1911.03814)); contextual retrieval ([Anthropic](https://www.anthropic.com/news/contextual-retrieval)) | candidate | dense@5 covers 46/48 gold targets on the fixture gold; the baseline misses 9 per run (also fixture gold, 48 links) | Shortlist recall to ≥ 95%. Never accepted without a judge |
| 4 | **Listwise work-item pick** with a companion "any fits?" Noul instead of a `none` option, shuffled order | Selection beats pairwise for LLM entity matching ([Wang et al. 2024](https://arxiv.org/abs/2405.16884)); listwise reranking ([RankGPT, Sun et al. 2023](https://arxiv.org/abs/2304.09542)); generative EL ([GENRE](https://arxiv.org/abs/2010.00904)); TypeSafe companion Noul | judge FP (decoys) | Judge-yes FPs 11–13 → 3 per run (fixture gold, 48 links, the audit's classifier; 16–18 → 6–8 by `stepback/buckets.ts`). Companion alone too conservative without step 2 (100% no-gold, 54.5% D1) | Removes ~2–3 no-link FPs per run |
| 5 | **Judge required for every ID-free link** (no feature-only accept) | — | policy | 3 FPs per run (baseline), 27 (dense@5), on the fixture gold (48 links) | Removes them |
| 6 | **Exact pick only on a margin;** otherwise the link stays at work level | Selective prediction ([Geifman & El-Yaniv 2017](https://arxiv.org/abs/1705.08500)) | sibling | Oracle (fixture gold, 48 links): work 100/80 vs exact sibling 73%. Under D1 a work-level link to the right item is correct, and a wrong sibling is not | Turns sibling errors into D1-correct events. Exact-only drops, and is reported |
| 7 | **Relation classifier:** the link model's Choice, only where the pick isn't structural | ReFinED-style typed linking ([Ayoola et al. 2022](https://arxiv.org/abs/2207.04108)) | relation | Already near zero in judge arms; agentic's 12 per run (fixture gold, 48 links) were vocabulary | Hold at ~0 |
| 8 | **Calibrated abstention:** Platt or isotonic per rule fitted on dev, bars by conformal risk control on a calibration slice of dev | [Conformal risk control](https://arxiv.org/abs/2208.02814); [Learn then Test](https://arxiv.org/abs/2110.01052); TypeSafe confidence docs | threshold/abstain | #1240: Platt cut ECE 0.21 → 0.04 but didn't separate classes. Pairwise confidence ranks work-level picks well: 69% coverage at ≥ 95% in-sample precision on the adjudicated dev gold (53 links). Exact picks reach only 14% | Turns ranking into guaranteed precision. Converts errors to abstentions, which count as misses only where gold exists |
| 9 | **Learned combiner:** a small logistic/GBM over structural cues, retrieval ranks, judge answers, thread inheritance and per-arm votes | Ensemble/stacking. Self-consistency only on varied inputs ([Wang et al. 2022](https://arxiv.org/abs/2203.11171)) | selection | The hindsight any-arm bound (92.1 D1) is far above every single arm (≤ 75.6), so the arms' errors are partly complementary. How much a real, gold-blind selector recovers is unknown | Unknown until measured on v2 dev. Not counted in the waterfall beyond +2–3 |
| 10 | **Feedback few-shot:** confirmed/rejected decisions from the same org as in-context examples | Peeters et al.: smaller models need demonstrations ([2023](https://arxiv.org/abs/2310.11244)) | judge pick, sibling | Untested | Unknown; tried last |
| 11 | **Ask, don't guess:** underspecified references produce no link (and, in product, a prompt to the author) | — | `ask` events | 2 per run on L1 are unreachable for any model (fixture gold, 48 links) | Correct under the `ask` gold |

Evaluation practice comes from [Hamel Husain's evals FAQ](https://hamel.dev/blog/posts/evals-faq/) (error analysis before tuning) and [OpenAI evaluation best practices](https://platform.openai.com/docs/guides/evaluation-best-practices) (validate graders against human labels).

**Where the ceiling sits (estimate):**
- **Structural strata** (commit, PR ID-bearing, comment/review, deploy, ticket, chat ID-bearing): near 99% once component #1 lands. This rests on structure-full-exact's 100% and structure-flat's 97% ID-bearing recall on the adjudicated dev gold (12 ID-bearing links; structure-always-review gets 81%), not on the oracle.
- **Chat ID-free:** bounded by labeller agreement, which we have not measured. The step-back's careful-human estimate is 83–96% depending on gold quality. This stratum decides whether the floor holds.
- **The any-arm 92.1%** is a hindsight, gold-aware bound on L1. It does not set or bound the real-event ceiling, and it does not show that candidates are sufficient on real data.
- **Exact-only for ID-free:** 85–90% recall at best (the sibling 73% oracle, on the fixture gold, 48 links), so exact-only is a reported number, not the target.

**Waterfall** (estimate, L1-style mix, per-event D1):

| Step | Per-event D1 |
|---|---|
| Today | 71 |
| Gold v2 fixes the remaining broken and disputed labels (the dev adjudication already gave about 2 of this step's earlier 8–10) | +6–8 → ~78 |
| Structural refs/dup/revert (#1) | +3 → ~81 |
| Hybrid shortlist and judge-required (#3, #5) | +3–4 → ~84.5 |
| Message unit and continues? (#2) | +2–3 → ~87 |
| Listwise with companion, and work-level fallback on a margin (#4, #6) | +3–4 → ~90.5 |
| Calibrated abstention and combiner (#8, #9) | +2–3 → ~93 |

On this estimate L1-style data lands at about 93, short of 95. The weighted real headline should start higher because structural strata dominate it. The chat ID-free floor is the open question, and the plan reports it whichever way it falls.

### D5. Iteration discipline

- **One change per experiment,** named, with a hypothesis, a predicted direction and its error bucket in the leaderboard row before it runs.
- **Three repeats per arm.** Report the mean and the range.
- **Accept a change only on a paired test on dev v2:** McNemar on per-event D1 correctness, plus a paired cluster bootstrap of the headline. Require p < 0.05 and no stratum dropping by more than its CI.
- **No in-sample claims.** Routes, bars and combiners are fitted on dev and read on test, never reported from dev as results.
- **Ablate each accepted component** at the next stage gate.
- **Leaderboard:** `bench/linking/results/leaderboard.jsonl`, append-only, with run file, receipt, scorer version and the diff against the leader.
- **Test** is read only at stage gates, at most once per stage, with the config frozen in a committed file first.
- **Confirm** is opened once, by the claim protocol from #1277, with the final frozen config. If it fails, the number is published as is and a new confirm window is cut from later data.

### D6. Staged ramp

| Stage | Work | Owner thread (disjoint files) | Exit gate | Expected (est.) | Jev | Other spend | Wall-clock |
|---|---|---|---|---|---|---|---|
| **0. Spec and harness** | Freeze `event-score.ts` with `SCORER.md`, stratum weights and bounds. Stage attribution and auto report. Port the audit classifier | Bench-A: `arena/SCORER.md`, `arena/event-score.ts`, `arena/attribute.ts`, `arena/report.ts`, `gates.ts` | Both auditors PASS the spec. `event-report.ts` reproduces baseline D1 66/67/66, legacy 68/69/68 and exact-only 66/67/66 of 93, and exact links at 32/50 precision and 32/53 recall. `event-report.ts` prints the three per-event measures today but not link precision or recall; this stage adds them. Until then `bun run arena:rescore` prints exact precision and recall under the arena scorer, which leaves acceptable alternates out of the pick count (32/47 and 32/53 for the same run) | — | $0 | $0 | 2–3 days |
| **1. Benchmark v2** | Avazal snapshot extended with reviews, Actions deploys and commits as events. Autumn GitHub after a size check. Zulip and Apache Jira+GitHub loaders (pointers and hashes only). Timeline replay tier L5. Labelling guide, labelling and adjudication CLI. Splits, confirm sealed by a labelling-only thread | Bench-B: `corpora/avazal/*`, `corpora/public/*`, `arena/tiers.ts` (L5 only). Label-C: `corpora/labels/*` | Machine checks pass (visibility, separation). Agreement ceiling and design effect published. Confirm hash committed | Baseline measured on v2 dev: the first real number | ~$0.50 | **Labelling $20–30 (cap)**. Human adjudication ~4–6 h | 1–2 weeks |
| **2. Structure and shortlist** | Components #1, #3, #5 | Sys-D: `approaches/program/structure/*`, `approaches/program/shortlist/*` | McNemar-significant gain on dev v2. Shortlist recall ≥ 95% per stratum. Test read #1 | Structural strata ≥ 97 (est.) | ≤ $2 | — | 3–4 days, parallel with stage 3 |
| **3. Message unit and listwise** | Components #2, #4, #6, #7 | Sys-E: `approaches/program/judge/*` | Paired gain. Chat ID-free ≥ 90 on dev | Chat ID-free 85–90 (est.) | ≤ $3 | — | 1 week |
| **4. Calibration and combiner** | Components #8, #9, then #10 | Sys-F: `approaches/program/combine/*`, `approaches/program/calibrate/*` | Headline dev ≥ 96, every stratum ≥ 95 point. Test read #2: headline bound ≥ 0.95, strata bounds ≥ 0.90 | 95–96 headline if chat ID-free reaches ~90 | ≤ $3 | — | 1 week |
| **5. Confirm** | Freeze the config, open the seal once | Bench-A | Headline bound ≥ 0.95, every gated stratum point ≥ 95 and bound ≥ 0.90 | — | ≤ $1 | — | 1 day |

Notes on the ramp:
- **Total Jev** is about $10 over the program, within the existing $10 incremental cap. Raising the cap to $15 would leave headroom for repeats.
- **Paid labelling** is capped at $20–30 (Charlie, 2026-12-05). A labelling run that would exceed the cap stops, and the remaining events are labelled at the next stage or the stratum is reported as under-powered.

**Parallel threads:**
- Weeks 1–2: Bench-A and Bench-B/Label-C in parallel, while Sys-D starts on L1/L3 against the stage-0 scorer.
- Weeks 2–4: Sys-D, Sys-E and Sys-F run in parallel on disjoint directories under `approaches/program/`. Each one changes only its component and lands through the leaderboard.
- One live Jev process per slug at a time, as now.

**D6.3 Landing in production.** Bench wins land in `packages/ledger/src/links` through the plan's phases, not by copying bench code:
- **Structure (#1)** becomes link-model rows and engine rules on top of 4b.1 (#1288, merged), as a follow-up to the link model's seed: `refs`/revert/duplicate cues as `mentions` plus shortlist features. The deterministic ones (sha, thread key) stay `extracted`.
- **Shortlist (#3), the message unit and thread context (#2), and the margin rule (#6)** go into 4b.2 (`src/links/score/*`, on top of the merged #1288).
- **The listwise pick, companion Noul and relation Choice (#4, #7)** go into 5b.1 as the generic question built from link-model rows.
- **Calibration and combiner (#8, #9)** go into 4b.2 scoring under `LinkPolicy`, with the calibration report in 5b.3.
- **Parity:** each port carries a test that replays the v2 dev slice through the production path with a fake judge seeded from the bench run file, and must match the bench decisions.
- **Auto-accept:** the plan's §5.3 receipt gate (≥ 200 random real labels, lower bound ≥ 0.97) still governs it. The bench 95% claim does not replace it.

### D7. Risks

| Risk | Likelihood | What we'd do |
|---|---|---|
| **The agreement ceiling for ID-free chat is below 95%** | Medium | The floor fails for that stratum by construction. Report it with the ceiling beside it, and keep its links as suggestions (`inferred`), never `auto`. The product asks the author on `ask` events |
| **Zulip doesn't transfer to customer Slack** (open-source, maths, topic-titled threads) | Medium | Hide titles in the as-of view. Run the rust-lang Zulip as a second chat source, and Autumn Slack as an unscored sanity check if consent arrives. Report per source |
| **Archive terms forbid use** | Low–medium | Switch to the backup Zulip. Never commit raw text |
| **Deploy or PR ID-free strata can't reach 200 per split** | High for deploy | Named in the claim with their wider bounds. They can't pass the floor without the events |
| **$20–30 doesn't cover the ID-free strata** | Medium | Label dev first, measure the real cost per event, then size test and confirm to what is left. Report any shortfall |
| **Strict exact on sibling PRs stays ~75–85%** | High | Fall back to the work item (component #6), which D1 credits. Exact-only is reported, not gated |
| **One model family's bias in labels** | Medium | A second family on the 20% sample, and a human on every disagreement. The measured error is published |
| **The combiner overfits dev** | Medium | Fit on dev, bars on a calibration slice, test read only at gates. Paired tests |
| **The weights flatter the headline** (commits) | High | Weights frozen in stage 0 before results, and per-type floors. Strata always shown |
| **Jev model change** mid-program | Low | Scores are versioned by model id. A change means a new calibration and a rerun of the leaderboard leader |
| **Spend or audit cycles stall the program** | Medium | Audits target the spec, gold and run files, which is where #1292 went wrong. Code reviews stay normal |

## Reproduce the numbers in this doc

The stored runs are on `hoplite/linking-step-back--results` @ `49a99f4b`. Run with `LEDGER_OPEN_CONFIRM` unset and no Jev. The report refuses to start if `LEDGER_OPEN_CONFIRM` is set, and it reads only the L1/dev tier.

```sh
git fetch origin hoplite/linking-step-back--results
git worktree add /tmp/stepback-results 49a99f4b
cd packages/ledger
bun test bench/linking/arena/event-score.test.ts
bun bench/linking/arena/event-report.ts /tmp/stepback-results/packages/ledger/bench/linking/results/arena/stepback 3
```

- **Per-event table (A2):** `event-report.ts` prints per-repeat counts and percentages for every arm, the route and the any-arm bound, under all three measures.
- **Sample sizes:** exact Clopper–Pearson inversion via the regularised incomplete beta (`cp.py`, `floor.py`, scratch), moving into `bench/linking/gates.ts` in stage 0.
- **Audit numbers:** swarm evidence `sc_e3a469658f801976ba7b6033b85237c2bab823466d9044b6375686f965859c24`, `sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`, `sc_d46c07179ef7a40b8729e658b2c278889ca0c070062db93e9880347d8534e05b` and `sc_f84482c756eb357222ca14f6977bbe22fc30f35c9e8943162287a2d7cb5f60e5`.
