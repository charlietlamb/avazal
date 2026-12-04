# Ledger linking accuracy

How far the linker's guessed links can be pushed toward auto-accept, measured end to end with real Jev on held-out data the linker's rules did not author. This builds on the linker spike ([linking.md](linking.md), #1221 at `e29036f`) and reports against the auto-accept gate in [plan.md](plan.md) §5.3 and §17 T3: a relation class auto-accepts only when the lower one-sided 95% bound of its precision is ≥ 0.97 over ≥ 200 held-out links above its bar.

Every number below is **measured** on the test split by a command in [Reproduce](#reproduce), unless marked *inferred*. Bars are chosen on dev, then applied once to test. Nothing was tuned on test.

## Result

1. **Recall roughly doubled at the same precision bar.** On the independent synthetic test split, the best configuration finds 86–96% of links per class against 17–67% for the spike, and paraphrase (identifier-free) recall goes from 0–30% to 62–93%. On the spike's own hard set, paraphrased PR→ticket recall goes from 3/40 to 29/40.
2. **Three changes did it:** semantic retrieval (a local embedder) fixes the shortlist, deploy-manifest candidates find what a deploy touched, and judge-first routing stops the lexical scorer from discarding what it can't see.
3. **Auto-accept needs two keys.** Judge-first suggestions are a good review queue but not an auto-accept rule: thread→ticket misses the gate (1385/1426, lower bound 0.963). Requiring the retrieval score and Jev to agree (`consensusOf`, the logit mean of both) passes the gate for all four classes on synthetic data, on both `jev-1.13.0` and `jev-1.14.0`.
4. **The adversarial hard set and real history disagree with synthetic for two classes.** Under the same two-key rule the hard set gives thread→ticket 74/87 (85%) and PR→ticket 41/44 (93%). On Avazal's own GitHub history, thread→PR is 46–66% precise against labels that measure "related", not "same work". No class has shown the gate on real data.
5. **Verdict.** `touches` from deploy manifests and thread→PR are the first candidates for auto-accept, in shadow mode until real labels clear the gate. PR→ticket and thread→ticket stay review-only. Launch keeps every guessed link waiting for a person, as the plan says, but the review queue now holds far more of the right links.

Total real Jev spend for this work: **$4.59 over 87,385 calls** (cache-derived), against a $25 cap.

## Best configuration against the baseline

Synthetic test split, 51,295 events, real Jev `jev-1.14.0`. "Baseline" is the spike's linker (`d31a54f` logic) on this corpus with real Jev; "best" is `semantic+manifest+judgeall` with two-key auto-accept. Recall counts links found either as trusted bridges or as suggestions.

| Class | Baseline precision | Baseline recall | Best precision | Best recall | Paraphrase recall (base → best) | Shortlist recall (base → best) | ECE raw / Platt (best) |
|---|---|---|---|---|---|---|---|
| PR→ticket (`implements`) | 100% (646) | 67.1% | 96.1% (1083) | 86.5% | 13.1% → 68.4% | 56.6% → 81.2% | 0.060 / 0.019 |
| thread→PR (`discusses`) | 100% (333) | 50.9% | 94.5% (1215) | 89.8% | 1.4% → 61.9% | 80.4% → 91.0% | 0.079 / 0.010 |
| thread→ticket (`discusses`) | 100% (666) | 53.3% | 94.8% (1553) | 95.7% | 30.4% → 93.4% | 89.0% → 97.7% | 0.082 / 0.015 |
| `touches` (deploy, standup) | 100% (547) | 17.4% | 99.7% (2709) | 94.2% | 0.0% → 79.5% | 17.4% → 94.5% | 0.095 / 0.011 |

Cost and latency, same run: $0.0029 → $0.0130 per 1k events (97 → 252 Jev calls per 1k), Jev p95 117 → 130 ms per call. At 500k events a day that is about $195 an org-month (*inferred*), against $114 in plan §6.3. Local embedding (`bge-small-en-v1.5`, 384 dimensions, CPU) adds no API cost.

### Auto-accept gate per class

Bar chosen on dev as the lowest bar whose dev precision is ≥ 98.5% with ≥ 20 links, then applied to test. `lo` is the exact one-sided 95% Clopper–Pearson lower bound.

| Class | Baseline gate | Judge-first gate | Two-key gate, `jev-1.14.0` | Two-key gate, `jev-1.13.0` | Hard set, two-key at 0.5 | Verdict |
|---|---|---|---|---|---|---|
| PR→ticket | PASS 646/646, lo 0.995 | PASS 998/1017, lo 0.973 | PASS 832/835, lo 0.991 | PASS 796/799, lo 0.990 | 41/44 (93%) | **Not met.** Hard set's ticket-wording decoys fail it |
| thread→PR | PASS 333/333, lo 0.991 | PASS 1019/1039, lo 0.972 | PASS 674/679, lo 0.985 | PASS 594/596, lo 0.989 | 184/185 (99.5%), n < 200 | **Met on synthetic** at two-key 0.5; shadow on real data |
| thread→ticket | PASS 666/666, lo 0.996 | **fail** 1385/1426, lo 0.963 | PASS 1188/1202, lo 0.982 | PASS 1176/1188, lo 0.984 | 74/87 (85%) | **Not met.** Hard set's thread-topic decoys fail it |
| `touches` | PASS 547/547, lo 0.995 | PASS 2700/2709, lo 0.994 | PASS 1010/1011, lo 0.995 | PASS 998/998, lo 0.997 | 167/167 judge-first, n < 200 | **Met on synthetic** with judge-first score; shadow on real data |

How to read it: the baseline passes on synthetic too, but only because it suggests so little; it auto-accepts 333 thread→PR links where two-key auto-accepts 674, and 547 `touches` where judge-first auto-accepts 2,700. For `touches`, the judge-first score is the better auto-accept rule (2.7× the coverage at the same bound); for the three `discusses`/`implements` classes, two-key is.

### Other corpora

| Corpus | Class | Baseline (real Jev) | Best (real Jev) | Notes |
|---|---|---|---|---|
| Hard set (spike's, 4,158 events) | thread→PR | 100% precise, 84.7% recall | 97.0%, 92.0% | Two-key 184/185 |
| | PR→ticket | 100%, 81.5%, paraphrase 3/40 | 85.5%, 94.5%, paraphrase 29/40 | Two-key 41/44 |
| | thread→ticket | 89.1%, 95.0% | 76.4%, 100% | Two-key 74/87 |
| | `touches` | 68/68 | 167/167 | |
| Avazal GitHub history (4,610 events) | thread→PR | 33.3% precise (18), 8.3% recall | 46–66% (23–35), 13–24% recall | Labels are "related", see limits |

## What changed

Code is in `packages/ledger/src/links` (linker) and `packages/ledger/bench/linking` (evaluation).

- **Semantic retrieval** (`semantic.ts`, `blocking.ts`). A `LinkEmbedder` port embeds each thread and each anchor (title plus body, 1,200 characters), deduplicated by content hash. Up to 4 nearest anchors of the target kind inside the blocking time window, with cosine ≥ 0.6, join the shortlist next to lexical, mention and people candidates, and cosine becomes a scorer feature. With no embedder provided the linker behaves as before. The bench uses `@huggingface/transformers` with `Xenova/bge-small-en-v1.5` locally (`local-embedder.ts`, dev dependency only).
- **Deploy manifests** (`candidates.ts`). A deploy's body is split into lines; each line is blocked like a source against PRs in the deploy's repo that merged before it, and the best one or two candidates above a title-cover floor become a `touches` group. Mentions in the deploy still apply. Tested in `tests/links/manifest.test.ts`.
- **Judge shapes** (`link-prompt.ts`, `context.ts`). Lean (the spike's) and rich context (longer text, each side's already-linked work items such as commit, session and thread lines, shared participants, hours between them); pairwise Nouls or Choice with a companion "none" Noul; an optional scope Noul ("same audience, platform and customer"). Shape is part of the linker version and the cache key.
- **Two-key score** (`route.ts` `consensusOf`). The logit mean of retrieval score and judge answer, the same combination the spike's cascade used. Suggestions rank by judge; auto-accept uses `consensusOf`.
- **Evaluation** (`bench/linking`). Generic `Corpus` contract (`corpus.ts`), per-relation-class metrics with shortlist, paraphrase, calibration, gate curves and loss reasons (`classes.ts`), the dev-chosen bar and Clopper–Pearson verdict, per-class Platt on dev (`accuracy.ts`), a disk cache for Jev with cache-derived spend and a hard $25 cap (`jev-disk.ts`), and named variants (`variants.ts`).

## Evaluation corpora

| Corpus | Built by | Size | Labels | Split |
|---|---|---|---|---|
| `synthetic` | Independent generator (`corpora/synthetic`), written without reading the linker's rules | 51,295 events, 8 orgs, 3,754 work items, 21,256 labelled links, 1,669 decoy items | Generator truth: branch, PR number, SHA, key, URL, closing word, caption, session payload, paraphrase (2,692), paraphrase with people (778) | Dev and test use disjoint orgs, domain vocabularies and Slack/work templates; `corpus.test.ts` checks no shared domain and no shared five-word shingle, and that no item, link or org crosses splits |
| `avazal` | `charlietlamb/avazal` GitHub history (`corpora/avazal`) | 4,610 events, 992 items, 231 labelled links, 91 test sources | Explicit refs (`#N`, "stacked on", "follow-up to", cross-references), then stripped from the source, which becomes a Slack message | Earlier half of sources is dev, later half test. Secrets and non-noreply emails redacted; no customer data |
| `hard` | The spike's adversarial set | 4,158 events, 623 items, 1,070 links | Fixture truth, decoys for PR numbers, ticket wording, thread topic, hedged mentions | Spike's dev/test, no shared phrasing |

Synthetic decoys: same PR number in another repo, recycled branch names, overlapping tickets, hedged mentions, threads touching two tickets, stale tickets, and cross-org twins. Deploy manifests and multi-key standups are part of ordinary items.

## Attempt ledger

Each row is one change measured against the previous best on the synthetic test split with real Jev, unless noted.

| # | Hypothesis | Change | Result | Lesson |
|---|---|---|---|---|
| 1 | The spike overfits its own hard set | Run the spike on the independent synthetic corpus | Precision 100% on all four classes, recall 17–67%, paraphrase 0–30% | Precise but blind; recall, not precision, is the gap |
| 2 | Re-running on `jev-1.14.0` changes the picture | Same config, 1.13 vs 1.14 on the hard set | Precision within 3 points; thread→ticket recall 87.5% (1.13) vs 95% (1.14) | Versions differ enough to gate each one separately |
| 3 | Richer judge context (linked work items, shared people, time gap, longer text) helps Jev | `rich` shape, hard set | thread→ticket 89.1% → 91.5% precision, 95% → 97.5% recall (1.14); 1.13 slightly worse recall | Small and inconsistent; not adopted. Jev's docs warn that longer state hurts |
| 4 | Listwise Choice with a companion "none" Noul beats pairwise | `choice` shape, hard set | thread→ticket precision 89% → 85%, recall up to 97.5–100% | Choice over-picks a candidate; not adopted |
| 5 | Fitting scorer and stacker on dev helps | `fit` (logistic on dev rows) | Hard set unchanged at the gate; synthetic `fit+manifest` thread→ticket fails (lo 0.965) | Fitting on a few hundred dev rows moves little |
| 6 | Deploy manifests are a missing candidate path | `manifest` | `touches` recall 17% → 30% under the cascade | Right path, but the scorer still discards most |
| 7 | The scorer's abstain floor drops links Jev would accept | `judgeall`: no abstain floor, judge-only final | With manifests, `touches` recall → 94%, thread→PR 51% → 83%; thread→ticket precision 94%, gate fails (lo 0.963) | Biggest recall lever; costs precision on the hardest class |
| 8 | Identifier-free threads never reach the shortlist | `semantic`: local embeddings in blocking | All four classes pass the gate; recall 68–76% for `discusses`/`implements`, paraphrase thread→ticket 30% → 63% | Fixes the shortlist without hurting precision under the cascade |
| 9 | Semantic plus judge-first is best of both | `semantic+manifest+judgeall` | Recall 86–96%, paraphrase 62–93%; thread→ticket still fails (lo 0.963) | Best review queue; not an auto-accept rule for thread→ticket |
| 10 | Remaining thread→ticket errors are scope mismatches (right feature, wrong audience or platform) | Add a scope Noul (`+scope`), take the min | thread→ticket lo 0.962, recall 95.7% → 93.4% | The judge can't separate scope from the text it sees; not adopted |
| 11 | Per-class Platt calibration on dev fixes the gate | Platt per class | ECE 0.06–0.10 → 0.010–0.019; verdicts unchanged | Calibration makes scores honest, not more separable |
| 12 | Wrong tickets come from ties: two tickets above the bar | Auto-accept only when one candidate clears the bar | No change for ticket classes; `touches` fails (legitimately several per deploy) | Errors are not ties; reverted |
| 13 | Requiring retrieval and judge to agree removes the judge's confident mistakes | Two-key `consensusOf` for auto-accept | All four classes pass on 1.13 and 1.14; thread→ticket lo 0.982–0.984 | Adopted for auto-accept; but the hard set still rejects it for ticket classes |
| 14 | Real history confirms synthetic | Avazal corpus, all variants | Best 66% precision, 24% recall for thread→PR; 51 of 53 misses are judge "no" | Labels mean "related" (stacked, follow-up); the judge answers "same work". Needs operator labels |

Not tried, with reasons: self-consistency by resampling (Jev's own consistency cookbook reports 3.8% mean decision churn, so votes add little without varied inputs); an agentic verify step with a reasoning model (the two-key rule reached the synthetic gate first, and the hard-set failures are scope errors that need operator labels to measure, not more evidence fetches); contextual summaries and HyDE (need a generator model, a second vendor and a second disclosure, which plan §6.6 does not yet allow).

## Limits

- **Synthetic is still synthetic.** The generator was written independently, but by an agent with the same idea of what links look like. The hard set and Avazal history both show lower precision for ticket classes.
- **Avazal labels measure a different relation.** A PR that says "stacked on #N" is related to #N but is a different piece of work, so the judge's "no" is often right and precision there is a lower bound. A real labelled set needs operator decisions, as plan §5.3 already says.
- **Gate counts are unique (source, target) pairs, but threads in one work item are correlated**, so the binomial bound is optimistic. A shadow run on real traffic is the real check.
- **Two-key auto-accept depends on the embedder.** Changing it (or the scorer weights) needs a new calibration and a new gate run, like a judge model change.
- **Jev model id drifts.** The `.e2e/ai.env` pin and the 1.14 alias gave different runs; numbers replicate across both, but each version must be gated on its own.

## Proposed plan.md changes

Hand-back for the plan's owner; plan.md is not edited here.

**§5.1 stage 3 (Blocking)**, replace the last two sentences ("This is the biggest gap… calls for it.") with:

> Blocking adds a bounded semantic arm: each thread and anchor is embedded once (a local `bge-small-en-v1.5`-class model, no external call), and the nearest anchors above a cosine floor join the shortlist next to lexical, mention and people candidates. On the independent synthetic test split this raised shortlist recall from 57–89% to 81–98% for thread and PR sources (and `touches` from 17% to 95% with manifests) and paraphrase recall from 0–30% to 62–93% ([linking-accuracy][accuracy]). Deploys are split into manifest lines, each blocked against PRs in the deploy's repo merged before it.

**§5.1 stage 5 (Jev judge)**, add:

> Every shortlisted source is judged (no lexical abstain floor), because the floor discarded most identifier-free links. This raises judge calls from about 100 to about 250 per 1k events ($0.013 per 1k on synthetic data).

**§5.1 Default policy**, replace with:

> **Default policy** (linker at the accuracy branch): suggestions rank by the judge's answer and show at 0.5 and above; auto-accept uses the two-key score, the logit mean of the retrieval score and the judge's answer, except `touches`, which uses the judge's answer. Batching stays off (§6.6).

**§5.3 Auto-accept table**, replace with:

> | Relation class | Score | Bar on synthetic test | Status |
> |---|---|---|---|
> | `touches` (deploy manifests, standups) | Judge | 0.5 (2700/2709, lower bound 0.994) | Shadow until real labels clear the gate |
> | `discusses` thread→PR | Two-key | 0.5 (674/679, lower bound 0.985) | Shadow until real labels clear the gate |
> | `implements` PR→ticket | Two-key | 0.5 (832/835) | Review-only: the hard set's ticket decoys give 41/44 |
> | `discusses` thread→ticket | Two-key | 0.5 (1188/1202) | Review-only: the hard set's topic decoys give 74/87 |
> | `cluster` from score alone, `mentions`, branch-name joins, identity | — | Never at launch | Unchanged |

and replace "What the bar means until calibration is fitted" with:

> **What the bars mean.** Bars are chosen on dev as the lowest bar with ≥ 98.5% dev precision, then checked once on test with an exact Clopper–Pearson bound. Both Jev versions (`1.13.0`, `1.14.0`) give the same verdicts. Per-class Platt calibration on dev brings ECE from 0.06–0.10 to 0.01–0.02 but changes no verdict. Synthetic passes are not real-data evidence: the adversarial hard set fails both ticket classes, and the Avazal-history corpus can't measure "same work" because its labels are "related".

and in "Moving a bar", replace "At launch only scorer links can auto-accept, and Jev never writes `auto`" with:

> At launch nothing writes `auto`. A class in shadow records what it would have auto-accepted, and turns on once 200 shadow links, sampled at random and decided by people, clear the bound for its score and judge model id.

**§6.1**, replace `jev-1.13.0` with "a pinned Jev model id (`jev-1.13.0` or `jev-1.14.0`; both gated)".

**§6.3**, add a row: "Judge-first linking with semantic retrieval: $0.013 per 1k events, 252 calls per 1k, p95 130 ms per call (synthetic, measured); about $195 an org-month at 500k events a day (*inferred*)."

**§6.4 `inferred` from Jev, links**, replace the first sentence with:

> On the independent synthetic test split, judge-first Jev with semantic retrieval finds 86–96% of links at 94–99.7% precision per class; requiring the retrieval score to agree raises the auto-accept subset to 98.8–99.9% (two-key, both Jev versions). On the spike's hard set, ticket classes stay at 85–93% under two-key. Raw Jev at 0.8 was 76.9% precise on hard pairs.

**§17 T3**, append:

> …and each class's verdict is reported for both the judge-first and the two-key score, on the independent synthetic set, the adversarial hard set and a real labelled sample; a class auto-accepts only when the real sample passes and neither synthetic set fails.

## Reproduce

From `packages/ledger`, with `TYPESAFE_API_KEY` set (for example `set -a; . ../../.e2e/ai.env; set +a`). Real-Jev answers are cached in `bench/linking/.jev-cache/` (ignored), so reruns are free; each run refuses to start if cache-derived spend plus its own cap would pass $25.

```sh
bun bench/linking/accuracy.ts --corpus synthetic --variant baseline --judge jev
bun bench/linking/accuracy.ts --corpus synthetic --variant semantic+manifest+judgeall --judge jev
JEV_MODEL=jev-1.14.0 bun bench/linking/accuracy.ts --corpus hard --variant semantic+manifest+judgeall --judge jev
bun bench/linking/matrix.ts avazal jev baseline semantic semantic+manifest+judgeall
bun test bench/linking/corpora tests/links
```

Variants are `+`-joined flags: `baseline`, `semantic`, `manifest`, `judgeall`, `rich`, `choice`, `choice1`, `scope`, `fit`. Results land in `bench/linking/results/accuracy-<corpus>-<variant>-<model>.json` with per-class precision, recall, shortlist and paraphrase recall, loss reasons, reliability bins, gate curves for both scores, the dev-chosen verdicts, Platt ECE, cost per 1k events and p95 latency.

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
- **Intervals.** Clopper–Pearson is exact and conservative; Wilson is closer to nominal but can undercover ([Wikipedia](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval)). I computed one-sided 95% Clopper–Pearson lower bounds by script. With n = 200 links, 0 errors gives 0.985 and 1 error 0.977, but 2 errors gives 0.969, which fails 0.97. With n = 500, up to 7 errors still passes (0.974). **At n = 200 the gate tolerates one error. A larger held-out set is worth more than a better judge.**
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
| 12 | Conformal / LTT threshold selection per class with a random held-out set of at least 500 | Abstention | P | The only route to a defensible 0.97 claim; allows about 7 errors in 500 | [CRC](https://arxiv.org/abs/2208.02814), [Clopper–Pearson note](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval) | Some classes may never qualify and stay human-reviewed |

Top 10 by expected value, in order: 1, 2, 3, 5, 4, 7, 6, 8, 12, 9 (HyDE and the 1.14 re-run are cheap side experiments).

What this work tested from the list (results in [Attempt ledger](#attempt-ledger)): 2 as a union of lexical and embedding candidates rather than RRF (adopted), 3 (calibrates, no verdict change), 5 as the rich card (not adopted), 4 as one extra scope Noul (not adopted), 7 (not adopted), 11 (both versions now gated), and 12 as dev-chosen bars checked with Clopper–Pearson on test (adopted). Not tested: 1 and 10 need a generator model and a second disclosure; 6 and 8–9 were deferred because the two-key rule reached the synthetic gate and the remaining hard-set errors are scope errors that need real labels to measure.

### Reading for the gate

- No source reports 97%+ precision on a hard linking task. The best published Jev-style numbers are 95.7% at 73% coverage (verification) and 93% at 47% coverage (classification). Expect auto-accept to be reachable only for classes with deterministic evidence, and for the judge to earn "suggest, ranked" status elsewhere.
- Because the gate needs a lower bound of 0.97, a class at true precision 0.99 needs about 200 links with at most one error. A class at 0.98 needs far more. Size the held-out set from this table, not from convenience.
- Jev is a screening judge. Rank gains (1, 2, 5) and calibration (3, 12) are likely to matter more than any prompt tweak.
