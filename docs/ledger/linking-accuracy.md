# Ledger linking accuracy

How far the linker's guessed links can be pushed toward auto-accept, measured end to end with real Jev on data the linker's rules did not author. This builds on the linker spike ([linking.md](linking.md), #1221 at `e29036f`) and reports against the auto-accept gate in [plan.md](plan.md) §5.3 and §17 T3: a relation class auto-accepts only when the one-sided lower 95% bound of its precision is ≥ 0.97 over ≥ 200 held-out links above its bar.

**How the evidence was produced.** The configuration was iterated on the original synthetic corpus, and the adopt or revert decisions in the [attempt ledger](#attempt-ledger), and the choice of score for `touches`, were made while looking at that corpus's *test* split as well as dev. Those test numbers are therefore exploratory, not held out. To get a clean verdict, a fresh **confirm** split was generated afterwards (new organizations, domain vocabularies and Slack/work templates, checked disjoint from both existing splits by `confirm.test.ts`), the configuration and every bar were frozen from dev alone in `bench/linking/results/frozen-confirm.json` (commit `238beb6`), and the gate was run once on the confirm split. Only the [confirmatory gate](#confirmatory-gate) is gate evidence. Every number is **measured** by a command in [Reproduce](#reproduce) unless marked *inferred*.

## Result

1. **On the fresh confirm split, the frozen two-key rule passes for PR→ticket, thread→PR and `touches`, and fails for thread→ticket.** PR→ticket 419/419 (lower bound 0.993), thread→PR 404/407 (0.981), `touches` 829/832 (0.991), thread→ticket 888/919 (0.955). The three passes still clear 0.97 with a Bonferroni correction over all eight confirm tests (four classes, two scores): 0.988, 0.974 and 0.987.
2. **Recall rose substantially over the spike.** On the confirm split the best configuration finds 82–85% of exact (source, relation, target) edges per `implements`/`discusses` class and 79% of `touches` edges. On the exploratory synthetic test split the spike's baseline found 34–67%.
3. **Three changes did it:** semantic retrieval (a local embedder) fixes the shortlist, deploy-manifest candidates find what a deploy touched, and judge-first routing stops the lexical scorer from discarding what it can't see.
4. **The adversarial hard set and real history disagree with synthetic.** Under the same frozen rule the hard set gives PR→ticket 27/28 and thread→ticket 55/69 (two-key); thread→PR is 123/123 and `touches` 62/62, both under 200. On Avazal's own GitHub history thread→PR is 46% precise against labels that measure "related", not "same work". No class has shown the gate on real data.
5. **Verdict. No class auto-accepts at launch.** thread→PR and `touches` are the candidates for a shadow run, and PR→ticket after them; thread→ticket stays review-only. Shadow means passive logging of what would have auto-accepted: no `auto` rows, no graph, trust-tier or trigger effects, and it starts only after the §6.6 disclosure approvals. A class turns on only when a random sample of real decisions clears the gate.

Total real Jev spend for this work: **$5.19 over 101,005 calls** (cache-derived, `bench/linking/results/jev-spend.json`), against a $25 cap. The confirm run made 8,685 fresh calls for $0.45; an earlier confirm attempt failed every call with HTTP 402 (no TypeSafe credits), cached nothing and is not reported.

## Confirmatory gate

Confirm split, 34,233 test events in new organizations, real Jev `jev-1.14.0`, linker and bars frozen at `238beb6` from the dev split only. `lo` is the exact one-sided 95% Clopper–Pearson lower bound; `family lo` divides α by the four classes; the Bonferroni column divides it by all eight tests.

| Class | Two-key bars (retrieval, judge) | Two-key | lo | family lo | lo, α/8 | Judge-first bar | Judge-first | lo | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| PR→ticket (`implements`) | 0.2, 0.65 | **PASS** 419/419 | 0.993 | 0.990 | 0.988 | 0.66 | PASS 725/733 | 0.980 | Passes synthetic; review-only until real labels, because the hard set's ticket decoys give 27/28 |
| thread→PR (`discusses`) | 0.2, 0.5 | **PASS** 404/407 | 0.981 | 0.976 | 0.974 | 0.67 | fail 908/929 | 0.968 | Shadow candidate under two-key |
| thread→ticket (`discusses`) | 0.2, 0.55 | **fail** 888/919 | 0.955 | 0.950 | 0.948 | 0.63 | fail 1353/1403 | 0.955 | Review-only |
| `touches` (deploy, standup) | 0.2, 0.5 | **PASS** 829/832 | 0.991 | 0.988 | 0.987 | 0.5 | PASS 2679/2688 | 0.994 | Shadow candidate |

Two-key is a real AND: a link counts only when its retrieval feature clears the class's retrieval bar **and** a present Jev answer clears the class's judge bar. A missing judge answer or a missing embedding never passes. Judge-first passes PR→ticket and `touches` too, at higher coverage, but fails thread→PR, so the frozen rule is two-key for every class.

**Multiple comparisons and selection.** The confirm run is one pre-registered test of one frozen configuration per class, so its bounds are not inflated by the earlier iteration. Two caveats remain. First, the same rule's verdicts move between two synthetic test splits drawn from one generator: on the exploratory split, thread→PR two-key failed (514/526, lo 0.963) and thread→ticket passed (946/966, lo 0.970); on confirm it is the other way. Margins of a point either side of 0.97 are within split-to-split variation. Second, links in one work item are correlated, so the binomial bound is optimistic.

**Edges and recall, confirm split.** Recall counts an exact match: the predicted (source, relation, target) edge, so a thread→ticket pick never counts toward thread→PR.

| Class | Suggestions | Precision | Edge recall | Shortlist recall | Paraphrase recall | Paraphrase shortlist | ECE raw / Platt (fitted on dev) |
|---|---|---|---|---|---|---|---|
| PR→ticket | 789 | 97.5% | 82.5% | 73.5% | 55.3% | 63.6% | 0.077 / 0.052 |
| thread→PR | 1,081 | 95.1% | 85.4% | 86.9% | 41.5% | 48.0% | 0.071 / 0.013 |
| thread→ticket | 1,542 | 94.0% | 85.0% | 87.2% | 85.8% | 89.2% | 0.077 / 0.015 |
| `touches` | 2,688 | 99.7% | 78.9% | 74.7% | 2.8% | 0% | 0.087 / 0.009 |

`touches` paraphrase recall is near zero because the truth includes deploy→PR links written without identifiers, and no deploy manifest line reaches those PRs; the high recall comes from manifest lines and standups that name their work.

## Exploratory results on the original corpora

These splits were used during iteration, so treat them as development evidence. Recall is the exact-edge recall above.

**Synthetic test split** (51,295 events, 34,279 in test), real Jev `jev-1.14.0`. "Baseline" is the spike's linker (`d31a54f` logic); "best" is `semantic+manifest+judgeall`.

| Class | Baseline precision (n) | Baseline recall | Best precision (n) | Best recall | Paraphrase recall (base → best) | Shortlist recall (base → best) | Two-key gate (best) |
|---|---|---|---|---|---|---|---|
| PR→ticket | 100% (646) | 67.1% | 96.1% (1,083) | 86.5% | 13.1% → 68.4% | 56.6% → 81.2% | 612/615, lo 0.987 |
| thread→PR | 100% (333) | 49.3% | 94.5% (1,215) | 86.9% | 1.4% → 61.9% | 75.6% → 88.1% | 514/526, lo 0.963 |
| thread→ticket | 100% (666) | 48.8% | 94.8% (1,553) | 88.9% | 29.6% → 89.8% | 80.9% → 91.1% | 946/966, lo 0.970 |
| `touches` | 100% (547) | 33.7% | 99.7% (2,709) | 80.2% | 2.2% → 2.2% | 20.8% → 76.4% | 810/813, lo 0.990 |

On the synthetic *dev* split, the best configuration's edge recall is 93.0% PR→ticket, 92.1% thread→PR, 97.0% thread→ticket and 80.0% `touches`.

**Hard set and Avazal history**, frozen bars from the confirm config.

| Corpus | Class | Baseline (real Jev) | Best (real Jev) | Best two-key |
|---|---|---|---|---|
| Hard set (spike's, 4,158 events) | thread→PR | 100% precise (164), 84.7% recall | 97.0% (202), 91.5% | 123/123, lo 0.976, n < 200 |
| | PR→ticket | 100% (33), 81.5%, paraphrase 3/40 | 85.5% (69), 94.5%, paraphrase 29/40 | 27/28 |
| | thread→ticket | 89.1% (46), 95.0% | 76.4% (127), 100% | 55/69 |
| | `touches` | 68/68 | 167/167 | 62/62, n < 200 |
| Avazal GitHub history (4,610 events) | thread→PR | 33.3% precise (18), 8.3% recall | 46.2% (26), 15.0% recall | 4/14 |

## Cost and latency

| Run | Scope | Jev calls | Spend | Per 1k events | Calls per 1k events |
|---|---|---|---|---|---|
| Confirm, best | Whole corpus (dev from cache, confirm fresh) | 12,839 | $0.665 | $0.0130 | 251 |
| Confirm, best | Confirm test split only, all fresh | 8,685 | $0.450 | $0.0131 | 254 |
| Synthetic, best | Whole corpus | 12,928 | $0.669 | $0.0130 | 252 |
| Synthetic, baseline | Whole corpus | 4,990 | $0.150 | $0.0029 | 97 |

Whole-corpus figures are modelled from token counts at $0.042 per million input tokens, using answers cached from earlier runs; only the confirm split's 8,685 calls were paid in that run. At 500k events a day, $0.013 per 1k is about $195 an org-month (*inferred*), against the $114 high end in plan §6.3.

Latency, two different measures:

- **Per Jev call (p95):** 116 ms on the confirm split's fresh calls; 117–130 ms on the other runs, which replay the latency recorded when each cached answer was first fetched.
- **End-to-end linker time** for the whole corpus, including local embedding (`bge-small-en-v1.5`, 384 dimensions, CPU): baseline 3.8 s (74 ms per 1k events, cached Jev); best 126 s (2.5 s per 1k, cached Jev), of which embedding is 121 s; confirm with fresh Jev 213 s (4.2 s per 1k), of which embedding is 120 s. Every run had zero failed judge calls and zero decisions without an embedding.

## What changed

Code is in `packages/ledger/src/links` (linker) and `packages/ledger/bench/linking` (evaluation).

- **Semantic retrieval** (`semantic.ts`, `blocking.ts`). A `LinkEmbedder` port embeds each thread and each anchor (title plus body, 1,200 characters), deduplicated by content hash. Up to 4 nearest anchors of the target kind inside the blocking time window, with cosine ≥ 0.6, join the shortlist next to lexical, mention and people candidates, and cosine becomes a scorer feature. The embedder must return one vector per input; a failure or a count mismatch is not swallowed: the affected decisions are marked as unembedded, counted in the run's alarms, and can't pass the two-key rule. With no embedder provided the linker behaves as before. The bench uses `@huggingface/transformers` with `Xenova/bge-small-en-v1.5` locally (`local-embedder.ts`, dev dependency only).
- **Deploy manifests** (`manifest.ts`, `org-index.ts`). A deploy's body is split into lines; each line is blocked like a source against **merged** PRs in the deploy's repo that merged before it, and the best one or two candidates above a title-cover floor become a `touches` group. A closed but unmerged PR is never a candidate (`tests/links/manifest.test.ts`). Mentions in the deploy still apply.
- **Judge shapes** (`link-prompt.ts`, `context.ts`). Lean (the spike's) and rich context; pairwise Nouls or Choice with a companion "none" Noul; an optional scope Noul. Shape is part of the linker version and the cache key.
- **Two-key rule** (`bench/linking/gates.ts`). An AND of two per-class bars, one on the retrieval feature and one on a present Jev answer, chosen on dev. The earlier logit mean, which let 0.20 retrieval plus 0.95 judge pass and fell back to the score when the judge was absent, is gone.
- **No global auto-accept.** `LEDGER_LINK_AUTO_ACCEPT_ABOVE` is removed from `policy.ts`, so an `inferred` link never becomes trusted, never joins a work item and never reaches triggers.
- **Evaluation** (`bench/linking`). Generic `Corpus` contract (`corpus.ts`); per-relation-class metrics with exact-edge recall, shortlist and paraphrase recall, calibration, gate curves and loss reasons (`classes.ts`); dev-chosen and frozen bars with Clopper–Pearson and Bonferroni bounds (`gates.ts`, `accuracy.ts --frozen`); whole-corpus and split cost (`cost.ts`); end-to-end latency and failed-call counts; a disk cache for Jev that stores only successful answers, with cache-derived spend, a hard $25 cap and a committed receipt (`jev-disk.ts`, `results/jev-spend.json`); named variants (`variants.ts`).

## Evaluation corpora

| Corpus | Built by | Size | Labels | Split |
|---|---|---|---|---|
| `synthetic` | Independent generator (`corpora/synthetic`), written without reading the linker's rules | 51,295 events, 8 orgs, 3,754 work items, 21,256 labelled links, 1,669 decoy items | Generator truth: branch, PR number, SHA, key, URL, closing word, caption, session payload, paraphrase (2,692), paraphrase with people (778) | Dev and test use disjoint orgs, domain vocabularies and Slack/work templates; `corpus.test.ts` checks no shared domain, no shared five-word shingle, and no item, link or org across splits. Test was used during iteration |
| `confirm` | Same generator, new confirm split (`confirm-*.ts`) generated after the configuration was frozen | 51,249 events (synthetic dev plus 34,233 confirm events) | As synthetic | New orgs, vocabularies and templates, disjoint from dev and test (`confirm.test.ts`), meeting the test split's size and difficulty floors; the default corpus is unchanged. Used once |
| `avazal` | `charlietlamb/avazal` GitHub history (`corpora/avazal`) | 4,610 events, 992 items, 231 labelled links, 91 test sources | Explicit refs (`#N`, "stacked on", "follow-up to", cross-references), then stripped from the source, which becomes a Slack message | Earlier half of sources is dev, later half test. Secrets and non-noreply emails redacted; no customer data |
| `hard` | The spike's adversarial set | 4,158 events, 623 items, 1,070 links | Fixture truth, decoys for PR numbers, ticket wording, thread topic, hedged mentions | Spike's dev/test, no shared phrasing |

## Attempt ledger

Each row is one change measured against the previous best with real Jev, on the synthetic dev **and test** splits unless noted. Because test was read when deciding, these rows are exploratory. The figures are from the scoring of the time; the earlier per-class recall also credited a same-work pick of another class, so recall figures here are higher than exact-edge recall and are not comparable with the tables above.

| # | Hypothesis | Change | Result | Lesson |
|---|---|---|---|---|
| 1 | The spike overfits its own hard set | Run the spike on the independent synthetic corpus | Precision 100% on all four classes, low recall and paraphrase recall | Precise but blind; recall, not precision, is the gap |
| 2 | Re-running on `jev-1.14.0` changes the picture | Same config, 1.13 vs 1.14 on the hard set | Precision within 3 points; thread→ticket recall 87.5% (1.13) vs 95% (1.14) | Versions differ enough to gate each one separately |
| 3 | Richer judge context helps Jev | `rich` shape, hard set | thread→ticket 89.1% → 91.5% precision (1.14); 1.13 slightly worse recall | Small and inconsistent; not adopted |
| 4 | Listwise Choice with a companion "none" Noul beats pairwise | `choice` shape, hard set | thread→ticket precision 89% → 85% | Choice over-picks a candidate; not adopted |
| 5 | Fitting scorer and stacker on dev helps | `fit` | Hard set unchanged at the gate; synthetic `fit+manifest` thread→ticket fails | Moves little; not adopted |
| 6 | Deploy manifests are a missing candidate path | `manifest` | `touches` recall up under the cascade | Right path, but the scorer still discards most |
| 7 | The scorer's abstain floor drops links Jev would accept | `judgeall` | Large recall gain; thread→ticket judge-first gate fails | Biggest recall lever; costs precision on the hardest class |
| 8 | Identifier-free threads never reach the shortlist | `semantic` | Shortlist and paraphrase recall up, precision kept | Fixes the shortlist |
| 9 | Semantic plus judge-first is best of both | `semantic+manifest+judgeall` | Best recall; thread→ticket judge-first still fails | Best review queue |
| 10 | Remaining thread→ticket errors are scope mismatches | Add a scope Noul | No gate change, recall down | Not adopted |
| 11 | Per-class Platt calibration fixes the gate | Platt per class, fitted on dev | ECE falls to about 0.01–0.02; verdicts unchanged | Calibration makes scores honest, not more separable |
| 12 | Wrong tickets come from ties | Auto-accept only a sole candidate above the bar | No change for ticket classes; `touches` fails | Errors are not ties; reverted |
| 13 | Requiring retrieval and judge to agree removes confident mistakes | Two-key, first as a logit mean, now an AND of per-class bars | Under the AND, three of four classes pass on the exploratory test split and three on confirm, but not the same three | Adopted and frozen; the rule is the confirm gate |
| 14 | Real history confirms synthetic | Avazal corpus | thread→PR at most 46% precise against "related" labels | Labels mean "related"; needs operator labels |

Not tried, with reasons: self-consistency by resampling (Jev's consistency cookbook reports 3.8% mean decision churn, so votes add little without varied inputs); an agentic verify step with a reasoning model (the remaining hard-set errors are scope errors that need operator labels to measure); contextual summaries and HyDE (need a generator model and a second disclosure, which plan §6.6 does not yet allow).

## Limits

- **Synthetic is still synthetic.** The generator was written independently, but by an agent with the same idea of what links look like, and the confirm split comes from the same generator. The hard set and Avazal history both show lower precision for ticket classes.
- **Split-to-split variation is about a point of precision.** thread→PR and thread→ticket swapped verdicts between the exploratory and confirm splits under one frozen rule.
- **Avazal labels measure a different relation.** A PR that says "stacked on #N" is related to #N but is a different piece of work, so its precision is not a lower bound on true same-work precision, in either direction. A real labelled set needs operator decisions, as plan §5.3 already says.
- **Gate counts are unique (source, target) pairs, but links in one work item are correlated**, so the binomial bound is optimistic. A shadow run on real traffic is the real check.
- **Two-key depends on the embedder and the judge version.** Changing either needs new dev bars and a new gate run. Only `jev-1.14.0` was gated under the corrected rule.
- **Deploy→PR paraphrase links are not found** (`touches` paraphrase recall 2.8%).

## Proposed plan.md changes

Hand-back for the plan's owner, against `docs/ledger/plan.md` on main at `ef4df59`; plan.md is not edited here.

**§5.1 stage 3 (Blocking)**, replace the last two sentences ("This is the biggest gap… calls for it.") with:

> Blocking adds a bounded semantic arm: each thread and anchor is embedded once (a local `bge-small-en-v1.5`-class model, no external call), and the nearest anchors above a cosine floor join the shortlist next to lexical, mention and people candidates. An embedder failure or a vector-count mismatch marks the affected decisions as unembedded and raises an alarm; it is never silently treated as "no candidate". Deploys are split into manifest lines, each blocked against merged PRs in the deploy's repo merged before it. On a fresh synthetic confirm split this gives 82–85% exact-edge recall for PR→ticket, thread→PR and thread→ticket, and 79% for `touches` ([linking-accuracy][accuracy]).

**§5.1 stage 5 (Jev judge)**, add:

> Every shortlisted source is judged (no lexical abstain floor), because the floor discarded most identifier-free links. This raises judge calls from about 100 to about 250 per 1k events ($0.013 per 1k on synthetic data).

**§5.1 Default policy**, replace with:

> **Default policy** (linker at the accuracy branch): suggestions rank by the judge's answer and show at 0.5 and above. Nothing is written as `auto` at launch. The auto-accept rule a class would use once it passes its gate is two-key: the retrieval feature and a present Jev answer must each clear the class's own bar; a missing answer or embedding never passes. Batching stays off (§6.6).

**§5.3**, after the "Gate, with minimum support" bullet, add:

> | Relation class | Rule and bars (retrieval, judge) | Synthetic confirm split | Other evidence | Status |
> |---|---|---|---|---|
> | `touches` | Two-key, 0.2 / 0.5 | 829/832, lower bound 0.991 | Hard set 62/62 (n < 200) | Shadow candidate |
> | `discusses` thread→PR | Two-key, 0.2 / 0.5 | 404/407, lower bound 0.981 | Hard set 123/123 (n < 200); Avazal 4/14 on "related" labels | Shadow candidate |
> | `implements` PR→ticket | Two-key, 0.2 / 0.65 | 419/419, lower bound 0.993 | Hard set 27/28 | Review-only until real labels |
> | `discusses` thread→ticket | Two-key, 0.2 / 0.55 | 888/919, lower bound 0.955 | Hard set 55/69 | Review-only |
>
> Shadow means passive logging only: the linker records which links would have auto-accepted, with no `auto` rows, no work-item, trust-tier or trigger effect, and it starts only once the §6.6 disclosure approvals are in place. Synthetic passes are not real-data evidence.

and replace "What the bar means until calibration is fitted" with:

> **What the bars mean.** Bars are chosen on dev and frozen, then checked once on a held-out split with an exact one-sided Clopper–Pearson bound. Per-class Platt calibration on dev brings ECE to about 0.01–0.05 but changes no verdict. Verdicts within about a point of 0.97 moved between two synthetic test splits from the same generator.

and in "Moving a bar", replace "At launch only scorer links can auto-accept, and Jev never writes `auto`" with:

> At launch nothing writes `auto`, and Jev never does. A class in shadow logs what it would have auto-accepted, and turns on only once ≥ 200 shadow links, sampled at random and decided by people, clear the bound for its bars, embedder and judge model id.

**§6.3**, in the per-org-month table, correct the high-end column for judge-first linking with semantic retrieval (synthetic, measured $0.0130 per 1k events, 252 calls per 1k, whole-corpus modelled; $0.0131 per 1k on a test split paid fresh), rather than adding a row:

> | Org volume | Low end ($0.0036–0.0041) | High end ($0.013) | High end, output at input rate |
> |---|---|---|---|
> | 5,000 events a day | $0.54–0.62 | $1.95 | $2.03 |
> | 50,000 events a day | $5.42–6.17 | $19.50 | $20.28 |
> | 500,000 events a day | $54–62 | $195 | $203 |

and change "**High end, noisy stream: about $0.0076.**" to "**High end, judge-first with semantic retrieval: about $0.013**, measured on the synthetic corpora (whole corpus, modelled from cached answers) and on a confirm split paid fresh ($0.0131); the noisy stream at `d31a54f` was $0.0076." In the next paragraph, "1.5 calls a second, well inside four concurrent 70 ms calls" becomes "about 1.5 calls a second, judge-first included, well inside four concurrent calls at a p95 of 116–130 ms per call". Add: "End to end, the linker took 2.5 s per 1k events with cached answers and 4.2 s with fresh ones, most of it local embedding on CPU."

**§11 (Internal spend safeguard, line 634)**, replace "about 30× the expected Jev spend at 50k events a day" with "about 15× the expected Jev spend at 50k events a day ($0.65 a day at the judge-first rate, §6.3)".

**§6.4 `inferred` from Jev, links**, replace the first sentence with:

> On a fresh synthetic confirm split, judge-first Jev with semantic retrieval is 94–99.7% precise per class at 79–85% exact-edge recall; the two-key subset is 96.6–100% precise and passes the gate for three of four classes. On the spike's hard set, ticket classes stay at 80–96% under two-key. Raw Jev at 0.8 was 76.9% precise on hard pairs.

**§17 T3**, append:

> …each class's verdict is reported for the frozen rule on a split not used to choose it, on the adversarial hard set, and on a random real labelled sample; a class auto-accepts only when the real sample passes and neither synthetic set fails.

## Reproduce

From `packages/ledger`, with `TYPESAFE_API_KEY` set (for example `set -a; . ../../.e2e/ai.env; set +a`) and `JEV_MODEL=jev-1.14.0`. Real-Jev answers are cached in `bench/linking/.jev-cache/` (ignored), only successful answers are stored, and each run refuses to start if cache-derived spend plus its own cap would pass $25.

```sh
bun bench/linking/accuracy.ts --corpus synthetic --variant baseline --judge jev
bun bench/linking/accuracy.ts --corpus synthetic --variant semantic+manifest+judgeall --judge jev
bun bench/linking/accuracy.ts --corpus confirm --variant semantic+manifest+judgeall --judge jev --frozen bench/linking/results/frozen-confirm.json
bun bench/linking/accuracy.ts --corpus hard --variant semantic+manifest+judgeall --judge jev --frozen bench/linking/results/frozen-confirm.json
bun bench/linking/accuracy.ts --corpus avazal --variant semantic+manifest+judgeall --judge jev --frozen bench/linking/results/frozen-confirm.json
bun test bench/linking tests/links
```

Variants are `+`-joined flags: `baseline`, `semantic`, `manifest`, `judgeall`, `rich`, `choice`, `choice1`, `scope`, `fit`. Results land in `bench/linking/results/accuracy-<corpus>-<variant>-<model>.json`.

[accuracy]: linking-accuracy.md

## Research

This brief adds sources that `docs/ledger/linking.md` does not already cite. That document already covers Linear, Jira, GitHub and Sentry link rules, Splink, Zingg, Graphiti, FrugalGPT, Peeters & Bizer, *Match, Compare, or Select*, BatchPrompt, and the calibration papers (Kadavath, Xiong, Tian, Guo, selective classification). Every page below was fetched on 2026-12-04, except the Glean and Unblocked pages, which were read from search excerpts only. Numbers are the sources' own, on their own data, not ours.

### Two facts that change the plan

Jev's own docs recommend two things we did not do. First, they say a Noul value of `0.7` is only a "common starting point", and that you should set thresholds by the cost of a mistake and not tune on a handful of cases ([Noul](https://docs.typesafe.ai/primitives/noul)). Second, they describe the "three paths" pattern: act, ask, or do not act, by probability range ([Confidence](https://docs.typesafe.ai/confidence)). Our 76.9% precision at 0.8 is therefore expected raw output. It needs a calibration layer on top, not a higher cut-off.

The spike used `jev-1.13.0`. The docs now list `jev-1.14.0` as the `jev-latest` alias, with better multilingual support and Box questions, and no accuracy or calibration claims ([Models](https://docs.typesafe.ai/models), [Changelog](https://docs.typesafe.ai/changelog)). Re-running the baseline on 1.14 is cheap and should come first.

### Jev / TypeSafe: what the docs say

- **Design intent.** Jev is built for "one snap judgment per question". Complex judgments should be split into small questions and combined in code ([Primitives](https://docs.typesafe.ai/primitives)). Our single "are these linked?" Noul is the opposite of this advice.
- **Independence.** Several questions in one request are evaluated "in parallel and independently". One answer is not context for another ([Primitives](https://docs.typesafe.ai/primitives)). So asking five Nouls about one pair is safe. Packing several *sources* into one `state` is not what the docs describe, and fits our batching flips.
- **State length.** Accuracy "can drop as state grows, especially when it contains irrelevant detail". Advice: filter state to relevant fields, do date and count logic in code, reorder Choice options to test sensitivity. Jev "tends toward the first option" in a Choice ([Model jaggedness](https://docs.typesafe.ai/model-jaggedness)).
- **Structured state.** `instructions` and `state` can be objects with named fields, and the docs advise naming fields by path such as `` `ticket.messages[0].text` `` ([Primitives](https://docs.typesafe.ai/primitives)).
- **Noul wording.** One condition per Noul, phrase so high means yes, and try with and without `criteria` ([Noul](https://docs.typesafe.ai/primitives/noul)).
- **Choice.** Returns the chosen option, a probability per option and a `confidence` that is a fixed function of the top probability. Checking both adds no evidence ([Confidence](https://docs.typesafe.ai/confidence)).
- **Companion Noul.** A Choice always picks something. Pair it with a Noul asking "does any option fit?" and use that as a gate. This is the Jev-native way to get a "none of these" answer ([Companion Noul](https://docs.typesafe.ai/patterns/companion-noul)).
- **Consistency.** Jev 1.14 repeated the same request 15 times; the least-stable question changed its decision on 3.8% of claims on average and 8.4% at worst. This measures repeatability, not correctness, and is one insurance setup ([Noul consistency](https://docs.typesafe.ai/cookbooks/consistency_noul_cookbook), [Choice consistency](https://docs.typesafe.ai/cookbooks/consistency_choice_cookbook)). It says repeated sampling gives small variance, so self-consistency voting will add little unless the *input* is varied.
- **Reranking cookbook.** BM25 shortlist of 30, one Noul per query-candidate pair. Gold passage at rank 1 went from 5% to 30%, top-5 from 15% to 57%, on 40 legal queries. Reranking "cannot recover a passage BM25 did not retrieve" ([Re-ranking](https://docs.typesafe.ai/cookbooks/rerank_typesafe)). This is our shortlist problem exactly.
- **Entity alignment cookbook.** A `Score` question routes pairs into three bands (leave, review, assert), with separate Nouls on title, artist and label shown only to the reviewer. The page itself says agreement with catalog links is not verified accuracy ([Entity alignment](https://docs.typesafe.ai/cookbooks/entity_alignment)).
- **Verification cookbook.** Three Nouls (answerable, declines, supported) per answer. At a 0.2 risk cut-off the check passed 73% of answers and 95.7% of those were right; 31 wrong answers still passed ([Verify outputs](https://docs.typesafe.ai/cookbooks/verify_llm_outputs)). Evidence that Jev-style checks cut error but do not reach 97%+ alone.
- **Cascade cookbook.** A cheap first pass, Jev checks, escalation to a reasoning model on failure. At 13.3% escalation the working-answer rate went from 92.6% to 96.5%, at about a quarter of the strong model's cost; Jev's checks cost about $0.04 per 1,000 tasks ([SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade)).
- **Confidence cut-offs.** In one example, answers at confidence ≥ 0.9 were right 26 of 28 times (93%) and lower ones 50% of the time, on 60 filings ([Classification using confidence](https://docs.typesafe.ai/cookbooks/classification_using_confidence)). Small sample, but it shows probability does rank correctness.
- **Limits and terms.** Default 64k tokens per request and 32k per question, 262k with the long-context header. Price $0.042 per million input tokens, output free. No numeric rate limit stated; retry on 429 and 529. Not trained on customer data; zero retention only for enterprise ([Models](https://docs.typesafe.ai/models), [Errors](https://docs.typesafe.ai/api/errors), [Legal](https://docs.typesafe.ai/legal)). The docs do not say whether answers are deterministic.

### Context engineering (Cognition, Anthropic, OpenAI)

- **Cognition.** Two principles: share full traces and not just messages, and remember that actions carry implicit decisions. For long histories, use a model to compress them, and invest in that compression ([Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents)). For us: the judge must see the whole thread, the diff summary and the earlier link decisions together, not one fragment per call. A single compressed "evidence card" per artifact is the matching design.
- **Cognition on retrieval.** Embedding search can be "inaccurate" on multi-hop queries and "counterproductive"; sequential agentic search is slow and fills context with noise. Their SWE-grep models do up to 8 parallel tool calls over at most 4 turns ([SWE-grep](https://cognition.com/blog/swe-grep), [Fast Context](https://docs.devin.ai/desktop/context-awareness/fast-context)). For us: a verify step with at most 2 rounds of parallel lookups (fetch the PR diff paths, the ticket, the thread's other messages) is the right size.
- **Anthropic, contextual retrieval.** Prepend a short, model-written context to each chunk before embedding and BM25. Top-20 failure rate fell from 5.7% to 3.7% (embeddings), 2.9% (plus contextual BM25) and 1.9% (plus reranking of the top 150). Context generation cost $1.02 per million document tokens ([Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval)). For us: write one sentence per Slack thread ("discusses the invoice rounding bug in the billing service") and index that, so identifier-free threads share vocabulary with PR titles.
- **Anthropic, agents.** Prefer simple fixed workflows. Parallelisation by *voting* raises confidence; an evaluator loop helps when criteria are clear; use ground truth from the environment at each step ([Building effective agents](https://www.anthropic.com/engineering/building-effective-agents)).
- **Anthropic, long context.** Put documents first and the question last (claimed up to 30% better), wrap each in tags with a source field, and ask for quotes before the verdict ([Long context tips](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/long-context-tips)). The quote-first step suits a Claude or GPT verifier, not Jev.
- **Anthropic, extended thinking.** Manual budgets are legacy; newer models use adaptive thinking with an effort setting. Thinking tokens bill as output ([Extended thinking](https://platform.claude.com/docs/en/build-with-claude/extended-thinking)). Use it only on the small abstained tail.
- **OpenAI, reasoning models.** Keep prompts short and direct, do not ask for step-by-step, use delimiters; use a reasoning model to decide and a cheaper one to execute ([Reasoning best practices](https://developers.openai.com/api/docs/guides/reasoning-best-practices)).
- **OpenAI, structured outputs and evals.** Structured Outputs enforce a schema, keep property order, and still need refusal handling ([Structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs)). Prefer classification and pairwise judgments, calibrate judges against expert labels, and vary order to guard against position bias ([Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices)). Keep datasets balanced so graders do not favour common labels ([Graders](https://developers.openai.com/api/docs/guides/graders)).
- **OpenAI, logprobs.** Token probabilities give a threshold for auto-accept versus review, but "confidence measures certainty in the classification, not whether the classification is correct", so validate thresholds on task data ([Using logprobs](https://developers.openai.com/cookbook/examples/using_logprobs)).

### Retrieval: hybrid, embeddings, expansion

- **BM25 is hard to beat out of domain.** BEIR found BM25 a robust baseline, dense models weaker out of domain, and rerankers best on average at high cost ([BEIR](https://arxiv.org/abs/2104.08663)). So keep lexical blocking and *add* dense retrieval, not replace.
- **Reciprocal rank fusion.** Score = sum of 1/(60 + rank) across rankers. It beat every single ranker and Condorcet fuse across TREC runs, with no training data ([Cormack et al.](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), [ACM](https://dl.acm.org/doi/10.1145/1571941.1572114)). Anthropic's 49% figure above is this idea applied.
- **Small local embedders.** `bge-small-en-v1.5`: 33M parameters, 384 dimensions, MTEB retrieval 51.68; use its query instruction for short queries against long documents ([model card](https://huggingface.co/BAAI/bge-small-en-v1.5)). `nomic-embed-text-v1.5`: 8,192-token context, task prefixes (`search_query:`, `search_document:`, `clustering:`), Matryoshka sizes 768 to 64 with MTEB 62.28 down to 56.10 ([model card](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5)). Neither card reports Slack or PR text; we must measure.
- **Query expansion (HyDE).** An LLM writes a hypothetical document for the query and the embedding of that is used for search. It beat an unsupervised retriever and matched fine-tuned ones ([HyDE](https://arxiv.org/abs/2212.10496)). For us: have a cheap model write the PR description a Slack thread would belong to, then embed that.
- **Describe code in words first.** Greptile found raw code embeds poorly against natural-language queries and instead generates docstrings per AST node and embeds those, plus keyword search and an agent that follows references ([Launch HN](https://news.ycombinator.com/item?id=39604961), [Greptile blog](https://www.greptile.com/blog/semantic-codebase-search)). For us: embed a model-written diff summary, not the diff.
- **Linear.** Triage Intelligence suggests duplicates on "strong semantic similarity" and always lets the user accept or dismiss; it publishes no threshold ([Triage Intelligence](https://linear.app/docs/triage-intelligence)). Even the best-known product keeps a human in the loop.
- **Unblocked and Glean.** Unblocked links an incident, its fixing PR and the Slack thread by combining semantic retrieval, structured filters and a knowledge graph, and uses a steerable reranker ([Context Engine](https://getunblocked.com/context-engine/), [MongoDB post](https://www.mongodb.com/company/blog/innovation/how-unblocked-runs-search-reranking-agent-queries-on-mongodb)). Glean weights cross-application references, collaboration patterns and activity ([About Glean Search](https://docs.glean.com/administration/search/about)). Neither publishes link accuracy.
- **Sentry Seer.** Combines stack traces, spans, logs and repository code; it publishes no accuracy figure ([Seer](https://docs.sentry.io/product/ai-in-sentry/seer/issue-fix/)).

### Judge design: listwise, pairwise, position bias

- **Pairwise vs pointwise.** Pairwise ranking prompting beat pointwise LLM rankers by over 10% NDCG@10 on average across seven BEIR tasks ([PRP](https://arxiv.org/abs/2306.17563)). **Listwise.** RankGPT-style prompts with a strong model were competitive with supervised rankers ([Sun et al.](https://arxiv.org/abs/2304.09542)).
- **Position bias is real and fixable.** Reordering candidates flipped one evaluator's verdict on 66 of 80 queries ([Wang et al.](https://arxiv.org/abs/2305.17926)). Shuffling and aggregating improved listwise scores by up to 7–18% (GPT-3.5) ([Permutation self-consistency](https://arxiv.org/abs/2310.07712)). A strong judge agreed with humans over 80% of the time, but with position and verbosity bias ([MT-Bench](https://arxiv.org/abs/2306.05685)). This matches our "batching flips decisions" finding.
- **Self-consistency.** Sampling many reasoning paths and voting lifted GSM8K by 17.9% ([Wang et al.](https://arxiv.org/abs/2203.11171)). With Jev's low run-to-run variance, vary the *question wording and candidate order*, not the seed.
- **Entity matching.** Fine-tuned Ditto beat the prior best by up to 29% F1; highlighting key fields and summarising long text added up to 9.8% ([Ditto](https://arxiv.org/abs/2004.00584)). This supports highlighting shared identifiers and times in the judge input.

### Calibration, abstention, guarantees

- **Platt vs isotonic.** scikit-learn: sigmoid is best for small samples; isotonic matches or beats it only above about 1,000 samples ([Calibration](https://scikit-learn.org/stable/modules/calibration.html)). We will have a few hundred labels per class, so fit Platt (or temperature) per relation class.
- **Guaranteed risk.** Conformal risk control controls expected loss for any monotone loss ([Angelopoulos et al.](https://arxiv.org/abs/2208.02814)). Learn then Test treats threshold choice as multiple hypothesis testing with finite-sample guarantees ([Angelopoulos et al.](https://arxiv.org/abs/2110.01052)). Use this to pick the bar: scan thresholds from high to low and take the lowest one whose Clopper–Pearson lower bound still clears 0.97.
- **Intervals.** Clopper–Pearson is exact and conservative; Wilson is closer to nominal but can undercover ([Wikipedia](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval)). I computed one-sided 95% Clopper–Pearson lower bounds by script. With n = 200 links, 0 errors gives 0.985 and 1 error 0.977, but 2 errors gives 0.969, which fails 0.97. With n = 500, up to 8 errors still passes (7 gives 0.974, 8 gives 0.971; 9 gives 0.969 and fails). **At n = 200 the gate tolerates one error. A larger held-out set is worth more than a better judge.**
- **Choosing thresholds from labels.** Dedupe warns that actively-sampled labels are not representative, so thresholds need a random labelled sample ([Choosing a threshold](https://docs.dedupe.io/en/stable/how-it-works/Choosing-a-good-threshold.html)). Keep the held-out set random, not uncertainty-sampled, and use active learning only for the dev split ([Dedupe API](https://docs.dedupe.io/en/stable/API-documentation.html)).

### Ranked techniques to test

Ranked by expected value. Column "For" says which goal it mainly serves: **R** = paraphrase recall, **P** = precision at a high bar.

| # | Technique | Stage | For | Expected effect | Evidence | Risk |
|---|---|---|---|---|---|---|
| 1 | Contextual thread summaries (one model-written sentence per Slack thread and PR, indexed with the text) | Retrieval | R | Largest lever for identifier-free threads; target shortlist 14/40 to 30+/40 | [Anthropic](https://www.anthropic.com/news/contextual-retrieval): failures 5.7% to 3.7% | Summary invents detail; add cost per event. Test summary-only vs summary+text |
| 2 | Hybrid retrieval: BM25 + small local embeddings fused by RRF, shortlist cap raised to about 15 for the judge | Retrieval | R | Fixes the shortlist ceiling; judge cost stays small | [RRF](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf), [BEIR](https://arxiv.org/abs/2104.08663), [bge-small](https://huggingface.co/BAAI/bge-small-en-v1.5) | Embedders weak on short Slack text; more false candidates for the judge |
| 3 | Per-class Platt calibration of the final score, with Clopper–Pearson bar selection | Calibration | P | Turns 76.9% at 0.8 into a known bar per class; may expose that no bar reaches 0.97 | [scikit-learn](https://scikit-learn.org/stable/modules/calibration.html), [LTT](https://arxiv.org/abs/2110.01052) | Needs enough labels; drift after model change |
| 4 | Decompose the judge into 4–6 independent Nouls (same subject, same time, same people, mentions a shared object, contradicts) and combine in the scorer | Judge shape | P | Matches Jev's "snap judgment" design; lets the scorer weight each fact | [Primitives](https://docs.typesafe.ai/primitives), [Composite scoring](https://docs.typesafe.ai/patterns/composite-scoring) | More calls (still about $0.0002 per pair); correlated answers |
| 5 | One pair per call with a clean evidence card (thread, diff summary, file paths, commit subjects, people, times) instead of batching | Judge context | P | Removes batching flips; filtered state raises accuracy | [Jaggedness](https://docs.typesafe.ai/model-jaggedness), [Cognition](https://cognition.com/blog/dont-build-multi-agents) | Card too long hurts Jev; keep under about 1,500 tokens |
| 6 | Order and wording perturbation: ask 3 phrasings with reversed candidate order and take the min or mean | Aggregation | P | Cuts position-driven flips; min-vote raises precision at cost of recall | [Perm. self-consistency](https://arxiv.org/abs/2310.07712), [Wang et al.](https://arxiv.org/abs/2305.17926) | Jev's seed variance is small, so only input variation helps |
| 7 | Choice with "none of these" plus companion Noul gate, replacing pairwise yes/no | Judge shape | P, R | Listwise comparison of top 5 with an explicit abstain; fewer duplicate links | [Companion Noul](https://docs.typesafe.ai/patterns/companion-noul), [MCS](https://arxiv.org/html/2405.16884v3) | Jev favours the first option; shuffle and average |
| 8 | Cascade: Jev screens, a reasoning model (Claude or GPT) verifies only the 5–15% middle band, quoting evidence first | Verify | P | Reaches higher precision than Jev alone at low cost | [SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade), [Long context tips](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/long-context-tips) | Second model needs its own calibration; adds latency and a new vendor |
| 9 | Agentic verify: up to 2 rounds of parallel lookups (diff paths, ticket, thread replies) before the verdict | Verify | P, R | Resolves ambiguous cases that are really missing evidence | [SWE-grep](https://cognition.com/blog/swe-grep), [Anthropic agents](https://www.anthropic.com/engineering/building-effective-agents) | Highest cost and latency; only on abstained tail |
| 10 | HyDE: model writes the likely PR title and description for each unlinked thread, embed that | Retrieval | R | Bridges vocabulary gap between chat and code | [HyDE](https://arxiv.org/abs/2212.10496), [Greptile](https://news.ycombinator.com/item?id=39604961) | Hallucinated details drive false candidates; lowers precision unless judge gates |
| 11 | Re-run on `jev-1.14.0` and compare against 1.13 on the same test | Judge | P, R | Free check; unknown direction | [Models](https://docs.typesafe.ai/models) | Result may not transfer to later versions |
| 12 | Conformal / LTT threshold selection per class with a random held-out set of at least 500 | Abstention | P | The only route to a defensible 0.97 claim; allows up to 8 errors in 500 | [CRC](https://arxiv.org/abs/2208.02814), [Clopper–Pearson note](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval) | Some classes may never qualify and stay human-reviewed |

Top 10 by expected value, in order: 1, 2, 3, 5, 4, 7, 6, 8, 12, 9 (HyDE and the 1.14 re-run are cheap side experiments).

What this work tested from the list (results in [Attempt ledger](#attempt-ledger)): 2 as a union of lexical and embedding candidates rather than RRF (adopted), 3 (calibrates, no verdict change), 5 as the rich card (not adopted), 4 as one extra scope Noul (not adopted), 7 (not adopted), 11 (both versions now gated), and 12 as bars chosen on dev, frozen and checked once with Clopper–Pearson on a fresh confirm split (adopted). Not tested: 1 and 10 need a generator model and a second disclosure; 6 and 8–9 were deferred because the remaining hard-set errors are scope errors that need real labels to measure.

### Reading for the gate

- No source reports 97%+ precision on a hard linking task. The best published Jev-style numbers are 95.7% at 73% coverage (verification) and 93% at 47% coverage (classification). Expect auto-accept to be reachable only for classes with deterministic evidence, and for the judge to earn "suggest, ranked" status elsewhere.
- Because the gate needs a lower bound of 0.97, a class at true precision 0.99 needs about 200 links with at most one error. A class at 0.98 needs far more. Size the held-out set from this table, not from convenience.
- Jev is a screening judge. Rank gains (1, 2, 5) and calibration (3, 12) are likely to matter more than any prompt tweak.
