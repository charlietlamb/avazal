# Linking program: where we are, what is wrong, and how we get to 95%

Status: draft for Charlie's review, 2026-12-05. Docs only: no production code, no Jev or paid calls, and the confirm seal untouched. Every number below is either **measured** from committed run files (stored runs on `hoplite/linking-step-back--results` @ `49a99f4b`, the arena on `hoplite/ledger-linking` @ `f91e419e`) or marked **estimate**. The independent difficulties audit (thread `thr_89813bd92d20441cabd2c3cccb040026`, swarm evidence `sc_e3a469658f801976ba7b6033b85237c2bab823466d9044b6375686f965859c24`, `sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`) is cited as "the audit".

## The short answer

- **Target (Charlie, 2026-12-05):** at least 95% of all events that flow in end up with entirely correct link decisions, including events that correctly get no link. This is measured on a realistic timeline replay with the real event mix, with a lower 95% bound, broken down per event type and ID-bearing vs ID-free.
- **Today:** on the only benchmark every arm has run (L1/dev, 93 synthetic events), the baseline gets **72% of events right** (95% CI 62–81). Counting only exact PR/ticket links, it gets 69%. The best combination of existing arms gets 76% (CI 66–85). Nobody has measured the real event mix yet.
- **Reachable?** At work-item level on the real mix, **probably yes**, but not provably today. Most real events are structural (commits, PR comments, deploys, ID-bearing PRs), and on 96% of L1 events at least one existing arm already got the decision right. The gap is choosing well, not finding candidates.
- **Where it may not reach 95%:**
  - ID-free Slack messages are at 56% today (CI 34–78). Their honest ceiling is likely 90–95%, set by how often two careful people agree.
  - Strict exact-PR choice among sibling PRs reaches only 73% even when the judge is handed the right work item, so the system must fall back to the work item there.
- **How long:** about 4–6 weeks of wall-clock time with 4–5 parallel threads. The first two weeks build a benchmark that can carry the claim. Until then, no number we have can show 95%.

---

## Part A. Current progress

### A1. What is built

| Piece | Where | State |
|---|---|---|
| Arena: as-of shortlist, approach contract, baseline, capped Jev runner, receipts | `packages/ledger/bench/linking/arena/*` | Merged into `hoplite/ledger-linking` (#1275, `d230ee69`) |
| Bench tiers: conversation-rich L3, split-first Avazal L4, sealed confirm with a single-opening claim protocol | `bench/linking/arena/tiers.ts`, `corpora/*`, `confirm/*` | Merged (#1277, `f91e419e`) after several audit rounds; both auditors passed `d0ecf360` (`sc_195c0a66f6ff96ed54f940c53fb0426b4c546dcd4c010fe6ec3d0e65855f54cf`, `sc_7155f1d66e386e11fa7adc251ce7ae6be72f7142d3171c3d884ae7d7b361e559`) |
| Five spikes: retrieval, judge shapes, context, structure, agentic | `bench/linking/approaches/*`, `docs/ledger/linking-spikes/*` | Open PRs (#1276, #1283, #1287 and others), not merged |
| Step-back: one scoreboard over all arms, error buckets, oracle, recommended design | #1293, `docs/ledger/linking-spikes/step-back.md` | Open. Opus passed `b06a214d` (`sc_86ab824447ec402659118e761173664f7f8b46bcd3136f6f1f36f28f518aa2b9`) |
| Dev gold adjudication | #1292 | Open. At `d250c985` it **failed both auditors** (relation-blind "acceptable" forgiveness; a twin rule that credits visibly closed decoys). Opus passed the revised head `5ef1e6ac` (`sc_23d029dcaae1aa97b074ddca4638cd514f13bbf24028ca97e2d34fecefedae9c`) |
| Production link model and deterministic engine (4b.1) | `packages/ledger/src/links/*` | **Merged to `main`** (#1288, `bb97b5c3`) |
| Staging deploy re-projects links after migrating | #1294 | Merged to `main` (`65bdd023`) |
| Production scoring and shortlist (4b.2), work deriver (4b.3), jobs (4b.4), eval (4b.5), Jev judge (5b) | plan §16 | Not started. 5b is gated on the §6.6 privacy approvals |

### A2. Today's numbers, honestly

L1/dev: 93 focal events, 48 gold exact links (40 ID-free, 8 ID-bearing), 44 gold work items. The mean of three live repeats on the fixture gold, with zero failed rows and zero failed calls. Per-event accuracy is computed by `stepback/program-ablate.ts` (scratch, from stored runs, $0). "Lenient" credits a work-level pick in the right work item. "Strict" needs the exact edge set.

| Arm | Exact P/R | Work P/R | Per-event lenient / strict | Slack ID-free events (21) | No-gold events (51) |
|---|---|---|---|---|---|
| baseline (semantic+manifest+judgeall) | 65/67 | 70/70 | **72 / 69** | 56 | 76 |
| listwise (pick one or none) | 65/58 | 70/59 | 71 / 68 | 71 | 81 |
| judge-pairwise | 59/74 | 65/79 | 70 / 66 | 51 | 70 |
| retrieval-dense@5 | 40/72 | 51/81 | 56 / 47 | 65 | 54 |
| structure-full-exact | 56/62 | 56/75 | 63 / 57 | 67 | 59 |
| agentic-cascade | 48/47 | 68/67 | 48 / 61 | 32 | 78 |
| context-plain | 46/8 | 44/14 | 52 / 53 | 29 | 92 |
| **route: structure for ID-bearing, listwise for ID-free** (stored runs) | 69/71 | 74/73 | **76 / 73** | 71 | 80 |
| any arm right (oracle selector, loose upper bound) | 87 exact recall | 95 work recall | **96 / 93** | — | — |

Confidence intervals are two-sided 95% Clopper–Pearson:
- baseline per-event: 67/93 → 62–81
- baseline exact precision: 32/50 → 49–77
- baseline exact recall: 32/48 → 52–80
- Slack ID-free per-event: 12/21 → 34–78

Repeat spread is ±2 points. **Every interval is far wider than the gaps between arms.** No arm can be shown better than the baseline on this set except by large margins.

The "adjudicated" 86/69 and 90/59 are **not** results. The audit re-derived them step by step. Raw 65/67 becomes 63/75 after dropping 6 gold links, then 63/68 after adding 4 required ones. It reaches 85/68 only by deleting 39 "acceptable" picks from the precision denominator, 27 of them wrong `implements` edges, and then 86/69 by the twin rule. The twin rule's premise is false: the abandoned PR's close is visible at all four regression Slack focals (`sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`, `sc_ec4287b01c0503d0cbc53f05e4758d5502b51611d0b08e029b489e3d642df274`).

Older large-n numbers (#1240, confirm split, frozen config):
- PR→ticket two-key: 419/419, lower bound 0.993.
- thread→PR: 280/407.
- thread→ticket: 684/919.
- `touches`: 486/832.

These were exact-edge scored. The audit found that the confirm result files were committed in #1240, so that split must be treated as possibly spent.

## Part B. Where it goes wrong

Per baseline run there are about 33 link-level errors. The audit splits them as roughly **16 linker errors** and **17 gold problems** (5 broken, 12 disputed). The linker's own errors, by stage:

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
2. **Deterministic links are missing from the shortlist.** These are `Refs <URL>`, `Duplicate of KEY`, revert, and "Follow-up to <URL>". The structure arms already get ID-bearing links at 97–100% recall.
3. **Shared-vocabulary decoys** pass pairwise yes/no. A listwise "pick one or none" cut judge-yes false positives from 11–13 to 3 per run.
4. **Sibling PRs.** Even handed the gold work item (oracle), the listwise judge picks the exact sibling only 73% of the time. Work-level is then 100/80.
5. **Underspecified messages.** "Ship that one if everyone agrees" and "the one I was just talking about" can't be resolved by anything in the as-of view. The right answer is to abstain or ask.

The benchmark adds errors of its own:

1. **Half the gold is one scenario copied four times:** 24 of 48 links come from the regression template. Only 24 gold links start from Slack, and most families have 1–4 gold links.
2. **Gold labels are wrong or disputed** in about half of each run's errors. The twin PRs are word-for-word identical with different gold. In ticket-vs-PR cases both answers are right but only one is labelled. Companion PRs are labelled `implements`. `paired-suite.ts` drops every `pr→pr` edge in the regression orgs.
3. **Two gold targets are invisible at the as-of time** (`pull/48`, `pull/95`).
4. **The ID-bearing split ignores SHAs** (audit).
5. **Gold was adjusted after seeing predictions** (#1292). Both auditors failed it at `d250c985`, and only the revised head has since passed one auditor. Whatever version lands, it is dev gold edited after results, so it cannot back a held-out claim.

## Part C. Bottlenecks

| Bottleneck | Evidence | Cost today | Fix (Part D) |
|---|---|---|---|
| **Benchmark too small to decide anything** | 93 events, 48 links. Per-event CI is ±10 points, while the arms differ by 1–5 | Every "improvement" is noise. No arm reaches a 95% lower bound at any coverage | Benchmark v2, sized below (D2) |
| **Labels written by the bench author, then edited after seeing results** | #1292 failed both auditors at `d250c985`. The 40% gold-error share | Inflated numbers (86/69), lost trust, re-audits | Two independent labelers plus human adjudication, and a written scorer spec frozen before results (D2, D3) |
| **Scorer churn** | Same-work credit (#1240, corrected), "acceptable" forgiveness and twin rewriting (#1292), relation rewriting (step-back overlay) | Four scoring regimes in two weeks. Numbers aren't comparable across PRs | One scorer spec, versioned. Changes need both auditors and a full rescore (D3) |
| **Audit and seal process cost** | #1277 went through several FAIL/PASS rounds on the claim protocol before passing; #1292 failed both auditors, then needed a revision. Confirm files committed in #1240 | Days of audit cycles; one held-out split spent | Seal by time window on real data, committed hash, open once (D2). Audits focus on the scorer spec and gold, which are where the damage was |
| **Real data for the hard class** | Avazal GitHub snapshot: 1,211 PRs, 3,079 commits, 588 PR comments, 1,102 cross-refs, but 12 issues and **no Slack, Linear, deploy or review events** | ID-free Slack, the hardest class, has no real data | Avazal's own Slack and Linear (decided), human-labelled, after Charlie confirms access (D2.0) |
| **Spend custody** | Arena caps: $1.50 per approach, $10 incremental. #1240 used $5.19 of a $25 cap; one earlier run's spend unknown | Jev itself is cheap. Labeling with two frontier models is not within the caps | Per-stage caps (D6). Labeling spend flagged for approval |
| **Production wiring gap** | Arena approaches live in `bench/`. Production 4b.1 (#1288) is merged to `main`, but 4b.2 (scoring, shortlist) and 5b (judge) aren't started | Bench wins don't reach users. The production linker at `d31a54f` concatenates threads | Each stage's winner ports behind the existing ports (`LinkJudge`, scored rules), with a bench-vs-prod parity test (D6.3) |

## Part D. How we get to 95%

### D1. Target definition (fixed before any result)

**Headline metric: per-event accuracy (lenient).**
- **Unit:** every event in a timeline replay, linked at its own as-of time with only what was visible then. This covers Slack messages and replies, PRs, commits and pushes, reviews and PR comments, deploys, tickets and ticket status changes.
- **Emitted links:** every non-abstained link the system would write: `extracted`, `inferred` at or above its rule's `show` bar, and `auto`. `mentions` and `replies_to` are structural context and are checked by the deterministic tests, not by this metric.
- **When an event is correct:** every emitted link has the right relation and a target that is the gold target, or a work item that contains it (for a work-level link). No gold link is missed.
- **Events with no gold:** correct only when nothing is emitted. Suggestions below `show` don't count.
- **Abstention:** allowed. On an event with gold, abstaining is a miss. Labelers may mark an event `ask` (a careful human with the as-of view can't decide). On such an event, abstaining is correct and any link is wrong.

The claim and how it is reported:
- **Claim:** headline per-event accuracy is at least 95%, with a one-sided 95% lower bound of at least 0.95. Threads are correlated, so the bound uses a cluster bootstrap by thread/PR alongside Clopper–Pearson, and the lower of the two is reported.
- **Reported alongside, not gated:**
  - **Strict per-event accuracy:** the exact edge set must match, with no work-level credit.
  - **Per-link precision and recall:** at work and exact level, per relation class.
  - **Human-agreement ceiling:** labeler agreement before adjudication, per stratum.
- **Breakdowns:** per event type × ID-bearing/ID-free. Each must show its point estimate and bound.

**Guardrail (proposal for Charlie).** Commits are about half of real GitHub events and are nearly all structural. A 95% headline could therefore hide a 60% Slack class. Proposal: each event-type stratum must also reach point ≥ 95% and lower bound ≥ 0.90. When a stratum misses, the headline is reported with that stratum named, and its links stay suggestions.

**Benchmark size needed** (one-sided 95% Clopper–Pearson, computed with `cp.py`). "Expected" assumes the true rate is observed exactly. "Planning" adds 80% power.

| True rate | Bound ≥ 0.95: expected / planning n | Bound ≥ 0.90: expected / planning n |
|---|---|---|
| 99% | 93 / 130 | 29 / 50 |
| 98% | 124 / 260 | 46 / 70 |
| 97.5% | 208 / 390 | 46 / 80 |
| 97% | 311 / 630 | 46 / 90 |

Planning assumes the true per-event rate is 97.5% and the design effect for thread correlation is about 2:
- **Headline:** 390 × 2 ≈ **800 events** per split, rounded up to **1,200**.
- **Each stratum:** ≥ 80 × 1.5 ≈ **130 events**.
- **Per-link class P/R** (secondary): 260 links per relation class at 98%. Rare classes (`follow_up_of`, `touches`, revert) get synthetic L2 support and are reported with their wider bounds, not gated.

The step-back doc's 181 at 98% used a stricter rounding of expected errors. The planning column here supersedes it, because without power a true 98% system fails the bound about half the time.

### D2. Benchmark v2

| Split | Window | Events | Use |
|---|---|---|---|
| dev | Real history up to T1, plus synthetic L2–L3 for rare families | ~1,200 natural-mix plus stratum top-ups to ≥ 130 each | Iterate freely |
| test | T1–T2, later in time, same sources | ~1,200 plus top-ups | Read only at stage gates (D5) |
| confirm (sealed) | T2–T3, the latest window, built and hashed now, opened once | ~1,200 plus top-ups | Final claim, frozen config |

**Sources, by event type:**

| Event type | Real source | Labels |
|---|---|---|
| PR, PR→PR (`refs`, `follow_up_of`, revert, "stacked on") | `charlietlamb/avazal` (1,211 PRs; 390 cite `#N` or a URL) | Cheap: structural cues give candidates. Both labelers confirm the relation |
| commit/push | 3,079 commits on PR branches | Almost all structural (sha/branch). Sampled at the natural rate |
| PR comment / review | 588 comments (reviews must be added to the snapshot query) | Cheap |
| deploy | GitHub Actions runs of `deploy-server.yml` / `deploy-web.yml` (to add to the snapshot) | Ships edges from the sha. ID-free deploy notes are synthetic L2 |
| Slack message / reply | **Avazal's own Slack workspace only** (decided 2026-12-05: Avazal-org data, never another customer's), a redacted export of named channels for the dated windows | Human-labelled (the hardest class). Synthetic L3 supplements rare families only |
| ticket / status change | **Avazal's own Linear** (GitHub has only 12 issues) | Human-labelled. Synthetic supplements rare families |

**Dependency D2.0 (Charlie confirms before any data is pulled):**
- the channel and project list
- the date windows
- the redaction rules
- who labels and adjudicates
- whether Avazal text may go to the two third-party labeling models

Until then, stage 1 builds the GitHub part and the tooling only.

**Labeling protocol:**
1. **Unit and guide.** The unit is (event, as-of view). A written labeling guide is committed before labeling. It holds the relation definitions from the link model, the work-level vs exact rule, `none`, and `ask`. It includes worked examples for twins, ticket-vs-PR, companion PRs, follow-ups and reverts.
2. **Two independent labelers from different model families.** For example Claude Opus and GPT; never Jev, which is the system under test. Each sees only the event and its as-of view, never a linker output.
3. **Human adjudication.** Charlie or a named delegate adjudicates every disagreement, plus a 10% random sample of agreements to measure labeler error.
4. **The ceiling.** Per-event agreement before adjudication (with Cohen's κ per stratum) is published as the human-agreement ceiling. The 95% claim is stated on adjudicated gold, with the ceiling beside it.
5. **Ambiguous events.** An event where both labelers and the adjudicator disagree on the exact target, but agree on the work item, is labelled at work level. Strict accuracy excludes it from its numerator and denominator and says so.

**Rules:**
- **Gold and scorer changes after results are seen** need a written reason, both auditors' PASS, and a full rescore of every leaderboard row. The same applies to the scorer itself.
- **Fixtures are checked by machine:** every gold target is visible at the event's as-of time, and no split shares an org, thread, PR or five-word shingle with another.
- **Reproducibility:** every run commits its per-row run file, its receipt (git head, corpus hash, scorer version, model id, spend) and its seed. The results branch pattern from #1293 becomes the rule.

### D3. Scorer spec

Written and frozen as `bench/linking/arena/SCORER.md` plus `arena/event-score.ts` before any v2 result. It covers:
- **Relation canonicalisation:** aliases and inverses per the link model, so `fixes` becomes `implements`. There is no relation forgiveness.
- **Levels:** work-level credit only through gold membership as of the event, never through a "twin" or "acceptable" list.
- **Abstention and `ask`:** as defined in D1.
- **As-of visibility:** a gold target invisible at as-of is a fixture error and fails the build.
- **Strict and lenient per-event**, and per-link P/R per class.
- **Bounds:** Clopper–Pearson plus a cluster bootstrap by thread/PR.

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
| 1 | **Structural first:** keys, URLs, `Refs`, `Duplicate of`, `This reverts`, "Follow-up to", merge/deploy shas, thread keys written as links and candidates before any model | Explicit conventions (plan §5.1) | candidate (refs 0/12), extraction | Structure arms 100% recall on adjudicated ID-bearing links. 4 of baseline's 7 retrieval misses are these cues | Removes ~4 link errors per run on L1. Natural mix: the bulk of commit/PR events correct at ≥ 99% |
| 2 | **One decision per message, thread as context**, plus a "continues the thread's work?" Noul | Cognition "share context, not merged inputs" ([post](https://cognition.ai/blog/dont-build-multi-agents)); linking-research §1 | judge FP on off-topic replies, topic switches | Thread-as-source: 15/15 off-topic and 15/15 switches wrong. Message-alone: 0/30 continuations | On synthetic L3 Slack, up to 30 of 150 events flip to correct (estimate). Largest single lever for Slack |
| 3 | **Hybrid retrieval:** lexical ∪ dense@5 ∪ graph, grouped by work item | BLINK bi-encoder retrieval ([Wu et al. 2020](https://arxiv.org/abs/1911.03814)); contextual retrieval ([Anthropic](https://www.anthropic.com/news/contextual-retrieval)) | candidate | dense@5 covers 46/48 gold targets; the baseline misses 9 per run | Shortlist recall to ≥ 95%. Never accepted without a judge |
| 4 | **Listwise work-item pick** with a companion "any fits?" Noul instead of a `none` option, shuffled order | Selection beats pairwise for LLM entity matching ([Wang et al. 2024](https://arxiv.org/abs/2405.16884)); listwise reranking ([RankGPT, Sun et al. 2023](https://arxiv.org/abs/2304.09542)); generative EL ([GENRE](https://arxiv.org/abs/2010.00904)); TypeSafe companion Noul | judge FP (decoys) | Judge-yes FPs 11–13 → 3 per run. Companion alone too conservative (15% recall) without step 2 | Removes ~2–3 no-link FPs per run |
| 5 | **Judge required for every ID-free link** (no feature-only accept) | — | policy | 3 FPs per run (baseline), 27 (dense@5) | Removes them |
| 6 | **Exact pick only on a margin;** otherwise the link stays at work level | Selective prediction ([Geifman & El-Yaniv 2017](https://arxiv.org/abs/1705.08500)) | sibling | Oracle: work 100/80 vs exact sibling 73% | Lenient per-event is unaffected. Strict precision ≥ 95% at reduced exact coverage (est. 40–60% of ID-free links) |
| 7 | **Relation classifier:** the link model's Choice, only where the pick isn't structural | ReFinED-style typed linking ([Ayoola et al. 2022](https://arxiv.org/abs/2207.04108)) | relation | Already near zero in judge arms; agentic's 12 per run were vocabulary | Hold at ~0 |
| 8 | **Calibrated abstention:** Platt or isotonic per rule fitted on dev, bars by conformal risk control on a calibration slice of dev | [Conformal risk control](https://arxiv.org/abs/2208.02814); [Learn then Test](https://arxiv.org/abs/2110.01052); TypeSafe confidence docs | threshold/abstain | #1240: Platt cut ECE 0.21 → 0.04 but didn't separate classes. Pairwise confidence ranks well: 67% adjudicated coverage at ≥ 95% in-sample precision | Turns ranking into guaranteed precision. Converts errors to abstentions, which count as misses only where gold exists |
| 9 | **Learned combiner:** a small logistic/GBM over structural cues, retrieval ranks, judge answers, thread inheritance and per-arm votes | Ensemble/stacking. Self-consistency only on varied inputs ([Wang et al. 2022](https://arxiv.org/abs/2203.11171)) | selection | Any-arm oracle selector: 96% per-event lenient vs 76% best route. The headroom is in selection | Est. half of the 20-point gap closes on L1 (in-sample; must be re-measured on v2 test) |
| 10 | **Feedback few-shot:** confirmed/rejected decisions from the same org as in-context examples | Peeters et al.: smaller models need demonstrations ([2023](https://arxiv.org/abs/2310.11244)) | judge pick, sibling | Untested | Unknown; tried last |
| 11 | **Ask, don't guess:** underspecified references produce no link (and, in product, a prompt to the author) | — | `ask` events | 2 per run on L1 are unreachable for any model | Correct under the `ask` gold |

Evaluation practice comes from [Hamel Husain's evals FAQ](https://hamel.dev/blog/posts/evals-faq/) (error analysis before tuning) and [OpenAI evaluation best practices](https://platform.openai.com/docs/guides/evaluation-best-practices) (validate graders against human labels).

**Where the ceiling sits (estimate):**
- **Natural-mix per-event lenient:** 96–98%. The structural majority is near 100%, and the 96% any-arm oracle on L1, which is Slack- and decoy-heavy, is a floor for that mix.
- **ID-free Slack:** bounded by human agreement, which we have not measured. The step-back's careful-human estimate is 83–96% depending on gold quality.
- **Strict exact for ID-free:** 85–90% recall at best (the sibling 73% oracle), so strict exact is a reported number, not the target.

**Waterfall** (estimate, L1-style mix, per-event lenient):

| Step | Per-event |
|---|---|
| Today | 72 |
| Gold v2 fixes the broken and disputed labels | +8–11 → ~82 |
| Structural refs/dup/revert (#1) | +3 → ~85 |
| Hybrid shortlist and judge-required (#3, #5) | +3–4 → ~88 |
| Message unit and continues? (#2) | +2–3 → ~91 |
| Listwise with companion and margin fallback (#4, #6) | +2 → ~93 |
| Calibrated abstention and combiner (#8, #9) | +2–3 → ~95–96 |

On the natural mix the start is higher (structural events dominate), so each step is worth less in total and more in the Slack stratum.

### D5. Iteration discipline

- **One change per experiment,** named, with a hypothesis, a predicted direction and its error bucket in the leaderboard row before it runs.
- **Three repeats per arm.** Report the mean and the range.
- **Accept a change only on a paired test on dev v2:** McNemar on per-event correctness, plus a paired bootstrap of the headline. Require p < 0.05 and no stratum dropping by more than its CI.
- **Ablate each accepted component** at the next stage gate.
- **Leaderboard:** `bench/linking/results/leaderboard.jsonl`, append-only, with run file, receipt, scorer version and the diff against the leader.
- **Test** is read only at stage gates, at most once per stage, with the config frozen in a committed file first.
- **Confirm** is opened once, by the claim protocol from #1277, with the final frozen config. If it fails, the number is published as is and a new confirm window is cut from later data.

### D6. Staged ramp

| Stage | Work | Owner thread (disjoint files) | Exit gate | Expected (est.) | Jev | Other spend | Wall-clock |
|---|---|---|---|---|---|---|---|
| **0. Spec and harness** | Scorer spec, per-event scorer, stage attribution, auto report. Port the audit classifier. Rescore all stored L1 runs | Bench-A: `arena/SCORER.md`, `arena/event-score.ts`, `arena/attribute.ts`, `arena/report.ts` | Both auditors PASS the spec. Stored runs reproduce 72/69 per-event and 65/67 links | — | $0 | $0 | 2–3 days |
| **1. Benchmark v2** | Extend the snapshot (reviews, Actions deploys, commits as events). Timeline replay tier L5. Labeling guide. Two-model labeling. Adjudication UI/CLI. Splits and seal | Bench-B: `corpora/avazal/*`, `arena/tiers.ts` (L5 only). Label-C: `corpora/labels/*` | Machine checks pass (visibility, disjointness). Agreement ceiling published. Confirm hash committed | Baseline measured on v2 dev, first honest natural-mix number | ~$0.50 | **Labeling ~$150–300 (two frontier models × ~3,600 events), above existing caps: needs Charlie's approval.** Human adjudication ~5–8 h | 1–2 weeks (Slack depends on authorization) |
| **2. Structure and shortlist** | Components #1, #3, #5 | Sys-D: `approaches/program/structure/*`, `approaches/program/shortlist/*` | McNemar-significant gain on dev v2. Shortlist recall ≥ 95% per stratum. Test read #1 | Natural mix ~92–94 (est.) | ≤ $2 | — | 3–4 days, parallel with stage 3 |
| **3. Message unit and listwise** | Components #2, #4, #6, #7 | Sys-E: `approaches/program/judge/*` | Paired gain. Slack stratum ≥ 90 dev | Slack ID-free 85–90 (est.) | ≤ $3 | — | 1 week |
| **4. Calibration and combiner** | Components #8, #9, then #10 | Sys-F: `approaches/program/combine/*`, `approaches/program/calibrate/*` | Headline dev ≥ 96 with every stratum ≥ 95 point. Test read #2 lower bound ≥ 0.95 | 95–96 | ≤ $3 | — | 1 week |
| **5. Confirm** | Freeze the config, open the seal once | Bench-A | Lower bound ≥ 0.95 headline, strata reported | — | ≤ $1 | — | 1 day |

Notes on the ramp:
- **Total Jev** is about $10 over the program, within the existing $10 incremental cap. Raising the cap to $15 would leave headroom for repeats.
- **Paid labeling** and human adjudication time are the only items above existing caps. **They need Charlie's approval.**
- **Sending Avazal Slack/Linear text to third-party labeling models** needs the same authorization as the export.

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
| **The human-agreement ceiling for ID-free Slack is below 95%** | Medium | Report the headline with the Slack stratum named. Slack ID-free links stay suggestions (`inferred`), never `auto`. The product asks the author for `ask` events. The claim becomes "95% overall, Slack ID-free at X% against a Y% human ceiling", which is the honest one |
| **D2.0 (Avazal Slack/Linear access) slips, or the windows are too quiet** | Medium | Stage 1 ships the GitHub part first. If the real Slack strata stay under 130 events, they are reported with their wider bounds and synthetic L3 is shown separately, never pooled into the real headline |
| **Strict exact on sibling PRs stays ~75–85%** | High | Fall back to the work item (component #6). Strict per-event is reported, not gated |
| **Labelers agree on the wrong answer** (shared model bias) | Low–medium | Different model families. A 10% human audit of agreements. Errors found there widen the reported ceiling |
| **The combiner overfits dev** | Medium | Fit on dev, bars on a calibration slice, test read only at gates. Paired tests |
| **The natural mix flatters** (commits) | High | Per-stratum floors (D1 guardrail). Strata always shown |
| **Jev model change** mid-program | Low | Scores are versioned by model id. A change means a new calibration and a rerun of the leaderboard leader |
| **Spend or audit cycles stall the program** | Medium | Audits target the spec, gold and run files, which is where #1292 went wrong. Code reviews stay normal |

## Reproduce the numbers in this doc

The stored runs are on `hoplite/linking-step-back--results` @ `49a99f4b`, and the arena is from `hoplite/linking-step-back`. Run with `LEDGER_OPEN_CONFIRM` unset and no Jev:

- **Scoreboard and per-event table:** `bun bench/linking/stepback/program-ablate.ts out.json`, scratch, to be committed with stage 0 as `arena/event-score.ts`. It reproduces the baseline at 65.1/67.4 exact, matching `summary.json`.
- **Sample sizes:** the Clopper–Pearson inversion via the regularised incomplete beta, from `cp.py`, which moves into `bench/linking/gates.ts` in stage 0.
- **Audit numbers:** swarm evidence `sc_e3a469658f801976ba7b6033b85237c2bab823466d9044b6375686f965859c24` and `sc_8df083020f5f4a15534b2240a6e0c8d9f1954d9dae2890db4b7e905d4d8f2444`.
