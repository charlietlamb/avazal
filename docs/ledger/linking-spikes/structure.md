# Ledger linking spike: structure

The [linking accuracy report](../linking-accuracy.md) found that 530 of 583 wrong thread-to-PR picks named a sibling PR or ticket in the same work item. The user-facing distinction matters: “this discussion concerns checkout recovery” can be right even when “it concerns the rollout PR” is wrong. This spike evaluates those outcomes independently. It is benchmark code only; it does not modify serving behavior.

## Variants

| Variant | Unit and decision |
| --- | --- |
| Flat | One focal event, ranked individual PRs/tickets. Jev chooses an exact candidate or none; a chosen candidate also supplies a work prediction. |
| Hierarchy | Greedily join historical PR/ticket anchors by signed-pair affinity. Jev chooses a work item from descriptions of its strongest members, then can choose an exact member only if it clears the sibling-evidence gate. A work pick can survive an exact abstention. |
| Collective | Partition the visible Slack thread prefix into topic segments, then give Jev one card for the focal segment rather than independent pairwise cards. Positive edges reward adjacent messages and shared terms; explicit pivots and disjoint work cues block indirect merges as well as direct ones. The consistency constraint applies within each as-of prefix; there is no global assignment across future messages or rewrite of previous decisions. |
| Online | Replay prior events in chronological order. A PR or ticket joins a clear existing item or opens one; a non-anchor with a clear owner contributes bounded, non-merging support. Uncertain non-anchors abstain, and a shared update never merges the items it touches. The prototype rebuilds the prefix per focal instead of persisting mutable cluster state. |
| Full-exact | Keep the hierarchical work choice, then show Jev the full work-item card and all siblings. The exact judge can choose none, but there is no lexical veto. |
| Joint | One Jev choice over consistent work/exact pairs or work only. It emits at most one pair per focal, so it cannot fully cover multi-target messages. |
| Collective-review | Start with the collective pass. If individual messages in the visible segment have different plausible leads inside the selected work item, ask Jev to re-judge with those competing leads and the full card. |
| Collective-always-review | Reconsider the initial exact pick or abstention with the full card for every selected work item, even without a conflict. Include competing leads when present. No-work focals still abstain rather than invent work to review. |
| Online–Flat (margins 0, 0.10, 0.25) | Judge work using Online and judge exact targets using the unmodified Flat shortlist. Keep a flat exact pick only if it belongs to a selected online cluster. Apply the margin to the winning exact option over the runner-up (including “none”). |
| Feedback | Hierarchy with budgeted confirmed/rejected examples on the work card. Examples must be from the same organization and observed strictly before the focal. No arena gold is passed into the linker; the observed-feedback stream is needed before running an exposure curve. |

The flat, hierarchy, collective and online variants share retrieval signals and an explicit Jev Choice “none” option. Unknown, incomplete and tied responses abstain. The exact gate admits a resolved non-hedged reference, a shared path unique among the siblings, or a high lexical score with a sibling margin; rollout wording plus a recent merge can contribute to the score but is insufficient alone. This is an approximation of symptom-vs-diff, not a semantic diff read: it uses only event text and file clues. Candidate eligibility is not auto-acceptance. Multi-target deploy/standup-like messages use focal-only work shortlisting; except for Joint, they ask about eligible items independently; sibling clusters are not merged by a shared mention. These choices target the S1/S2 sibling ambiguity and S5/S11 shared-activity cases in the [scenario catalogue](../../../packages/ledger/bench/linking/scenarios.md).

The arena view scopes inputs to one organization. The adapter passes the arena’s events to a second local past-only filter; the focal row is never supplied as historical evidence. Arena graph links/work items are not passed to these variants: the snapshot builder can include the focal row, and its edge timestamp is derived from subject first-seen times, not necessarily the time an edge was observed. All history in the online variant comes from chronological events, never from label or assessment files. A no-candidate or no-evidence exact pick is explicitly an abstention. The benchmark confidence field is a placeholder, not a probability or a gate.

## Research

- [Bhattacharya and Getoor, *Collective Entity Resolution in Relational Data*](https://linqs.org/assets/resources/bhattacharya-tkdd07.pdf) jointly resolve records using relational as well as attribute evidence. We borrow context sharing and joint partitions, not their resolution model. A conversation is a useful relation but not a must-link: unrelated topics and contradictory cues matter.
- [Bansal, Blum and Chawla, *Correlation Clustering*](https://www.cs.cmu.edu/~shuchi/papers/clusteringfull.pdf) frame the objective as agreeing with positive and negative pairs. Our deterministic greedy merges are an approximation, not a reproduction of their guarantees. [Ahn et al., *Correlation Clustering in Data Streams*](https://proceedings.mlr.press/v37/ahn15.html) study weighted graph streams (abstract only); our chronological joins are motivated by that setting, not an implementation of their algorithm.
- [*Improving Few-shot and Zero-shot Entity Linking with Coarse-to-Fine Lexicon-based Retriever* (arXiv 2308.03365)](https://arxiv.org/html/2308.03365v2) motivates staged retrieval and reranking. Its stages narrow candidates; our work-item stage changes the prediction unit and our sibling-abstention gate is a separate experiment, not a method validated by that paper.
- [Linear’s GitHub integration](https://linear.app/docs/github) distinguishes issue-linking syntax from non-closing relationships. [GitHub’s issue–PR linking documentation](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue) limits closing-keyword behavior to the default branch. A recognized reference is therefore evidence to present, not a universal trust or closure gate.
- [Sentry’s issue grouping](https://blog.sentry.io/enhancing-issue-grouping/) combines structure-first fingerprints and semantic fallback and describes overgrouping risk. [Sentry’s suspect-commit attribution](https://blog.sentry.io/suspect-commits-via-git-blame/) moves from file-level attribution toward line-level Git Blame. These support retaining a coarse grouping even when precise attribution needs stronger evidence than shared vocabulary or a shared path.
- [Unblocked’s context engine](https://getunblocked.com/blog/inside-the-unblocked-context-engine/) and [Glean’s knowledge graph](https://docs.glean.com/security/knowledge-graph) describe connected work context and the relevance of access boundaries. These are architecture references, not comparable accuracy benchmarks; Unblocked does not report measured linking accuracy there. [Cognition’s Devin Knowledge documentation](https://docs.devin.ai/product-guides/knowledge) describes scoped, trigger-based context and its move toward Skills. We use scoped examples, not a global memory of customer feedback.
- [Zhang et al., *ClusterLLM*](https://arxiv.org/abs/2305.14871) elicit triplet and granularity judgments from an LLM (abstract only). This motivates showing both positive and negative examples as judgments become observable; it does not establish that feedback improves Ledger.

## Evaluation

The scoped runner fixes the tier/split to **L1 dev** and uses the shared arena views, model and spend-capped cache. It produces per-variant scores by synthetic family and identifier slice. An identifier is a mention in the focal’s text, not in context. Work precision and recall are micro-averaged over distinct predicted and labelled item IDs per focal, not over exact sibling subjects. Exact scores require both target and relation. Exact abstain accuracy counts abstaining on a no-exact-label focal or emitting an exact pick on an exact-labelled focal, irrespective of whether that pick is correct; negative-only exact abstain recall is reported separately. A failed decision is not an abstention. The shared arena’s prepared synthetic work memberships are used for scoring only. This is not a production estimate.

Run `bun packages/ledger/bench/linking/structure-replay.ts` from the repo root. It defaults to dry and prints JSON. For authorized live runs, use the credential wrapper with `--live --repeats` (three repeats) and run one process at a time against the preserved `structure` cache. Use `--cache --repeats` for a no-spend rescore of those same requests. Use repeated `--variant <name>` flags to select variants and `--repeat-count <n>` for a custom count.

### Live Jev results

L1 dev only: 93 unique focals (81 ID-free), 44 work labels and 48 exact labels. Below are **mean ± sample SD** across three live repeats on the same focals, in percentage points. The opaque variant/repeat marker separates cache keys; all calls in the reported repeats were fresh. This measures run-to-run variation, not uncertainty on unseen data.

| Variant | Work P | Work R | Exact P | Exact R | Abstain accuracy | Negative abstain recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flat | 63.8 ± 0.8 | 68.2 ± 2.3 | 58.9 ± 1.5 | 57.6 ± 2.4 | 75.3 ± 1.1 | 74.5 ± 0.0 |
| Hierarchy | 55.6 ± 0.5 | 75.0 ± 0.0 | 52.3 ± 2.3 | 23.6 ± 1.2 | 63.1 ± 2.2 | 88.2 ± 2.0 |
| Collective | 57.3 ± 0.6 | 77.3 ± 0.0 | 52.8 ± 1.2 | 26.4 ± 1.2 | 63.4 ± 1.1 | 86.3 ± 0.0 |
| Online | 56.3 ± 0.9 | 78.0 ± 1.3 | 50.8 ± 1.4 | 22.9 ± 0.0 | 62.4 ± 1.1 | 87.6 ± 1.1 |
| Full-exact | 55.6 ± 0.5 | 75.0 ± 0.0 | 58.2 ± 0.5 | 63.9 ± 1.2 | 74.9 ± 0.6 | 68.6 ± 0.0 |
| Joint | 52.1 ± 1.4 | 67.4 ± 1.3 | 54.3 ± 9.9 | 6.2 ± 0.0 | 58.1 ± 0.0 | 97.4 ± 1.1 |
| Collective-review | 57.1 ± 0.5 | 76.5 ± 1.3 | 51.4 ± 1.2 | 25.7 ± 1.2 | 63.4 ± 1.1 | 86.3 ± 0.0 |

Slice means, with each cell reporting **work P/R · exact P/R · exact abstain accuracy/negative-only abstain recall**, in percent. A dash means the metric is undefined.

| Slice | Focals | Flat | Hierarchy | Collective | Online | Full-exact | Joint | Collective-review |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- |
| All | 93 | 63.8/68.2 · 58.9/57.6 · 75.3/74.5 | 55.6/75.0 · 52.3/23.6 · 63.1/88.2 | 57.3/77.3 · 52.8/26.4 · 63.4/86.3 | 56.3/78.0 · 50.8/22.9 · 62.4/87.6 | 55.6/75.0 · 58.2/63.9 · 74.9/68.6 | 52.1/67.4 · 54.3/6.2 · 58.1/97.4 | 57.1/76.5 · 51.4/25.7 · 63.4/86.3 |
| ID-free | 81 | 62.8/61.1 · 56.2/49.2 · 76.5/80.0 | 52.8/69.4 · 44.2/12.5 · 64.6/95.6 | 54.9/72.2 · 45.1/15.0 · 64.6/93.3 | 53.7/73.1 · 42.9/12.5 · 64.2/94.8 | 52.8/69.4 · 55.7/56.7 · 76.1/73.3 | 51.4/68.5 · 70.0/7.5 · 60.9/100.0 | 54.6/71.3 · 44.0/15.0 · 65.0/93.3 |
| ID-bearing | 12 | 66.7/100.0 · 66.7/100.0 · 66.7/33.3 | 66.7/100.0 · 61.2/79.2 · 52.8/33.3 | 66.7/100.0 · 62.4/83.3 · 55.6/33.3 | 66.7/100.0 · 60.0/75.0 · 50.0/33.3 | 66.7/100.0 · 66.7/100.0 · 66.7/33.3 | 55.6/62.5 · 0.0/0.0 · 38.9/77.8 | 66.7/100.0 · 61.2/79.2 · 52.8/33.3 |
| Regression | 40 | 48.7/61.7 · 48.7/51.4 · 68.3/55.0 | 50.0/75.0 · 31.6/16.7 · 58.3/76.7 | 50.0/75.0 · 30.8/16.7 · 57.5/75.0 | 48.4/75.0 · 31.6/16.7 · 58.3/76.7 | 50.0/75.0 · 47.0/54.2 · 69.2/50.0 | 47.4/75.0 · 57.8/8.3 · 52.5/93.3 | 50.0/75.0 · 30.8/16.7 · 57.5/75.0 |
| Regression, ID-free | 36 | 57.8/61.7 · 57.8/51.4 · 75.9/68.8 | 57.7/75.0 · 46.3/16.7 · 64.8/95.8 | 57.7/75.0 · 44.4/16.7 · 63.9/93.8 | 55.6/75.0 · 46.3/16.7 · 64.8/95.8 | 57.7/75.0 · 55.0/54.2 · 76.9/62.5 | 54.2/75.0 · 88.9/8.3 · 50.9/100.0 | 57.7/75.0 · 44.4/16.7 · 63.9/93.8 |
| Regression, ID-bearing | 4 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 66.7/66.7 | 0.0/— · 0.0/— · 0.0/0.0 |
| Scenarios | 53 | 81.5/73.6 · 70.8/63.9 · 80.5/87.1 | 61.4/75.0 · 81.8/30.6 · 66.7/95.7 | 64.8/79.2 · 78.9/36.1 · 67.9/93.5 | 64.4/80.6 · 78.4/29.2 · 65.4/94.6 | 61.4/75.0 · 70.7/73.6 · 79.2/80.7 | 58.0/61.1 · 50.0/4.2 · 62.3/100.0 | 64.4/77.8 · 75.9/34.7 · 67.9/93.5 |
| Scenarios, ID-free | 45 | 70.7/60.4 · 53.7/45.8 · 77.0/86.2 | 46.9/62.5 · 38.9/6.2 · 64.4/95.4 | 51.6/68.8 · 46.7/12.5 · 65.2/93.1 | 51.5/70.8 · 36.1/6.2 · 63.7/94.2 | 46.9/62.5 · 56.9/60.4 · 75.6/79.3 | 47.7/60.4 · 50.0/6.2 · 68.9/100.0 | 50.8/66.7 · 43.3/12.5 · 65.9/93.1 |
| Scenarios, ID-bearing | 8 | 100.0/100.0 · 100.0/100.0 · 100.0/100.0 | 100.0/100.0 · 100.0/79.2 · 79.2/100.0 | 100.0/100.0 · 100.0/83.3 · 83.3/100.0 | 100.0/100.0 · 100.0/75.0 · 75.0/100.0 | 100.0/100.0 · 100.0/100.0 · 100.0/100.0 | 100.0/62.5 · —/0.0 · 25.0/100.0 | 100.0/100.0 · 100.0/79.2 · 79.2/100.0 |

The four ID-bearing regression focals are negative controls with no positive labels. Six variants made a false positive on each in every repeat; Joint abstained on most of them but produced no exact true positives in the overall ID-bearing slice. No L0/L2/L3 or L4 metrics were measured. Feedback lift is unmeasured because the observed-feedback stream was unavailable. The live and cached runs loaded only L1 dev. One earlier broad ledger test command ran existing confirm-corpus tests; no sealed examples, labels or confirm metrics were inspected or used for this spike, and subsequent verification was restricted to the structure and as-of tests.

### Latency and spend

P95 is measured per focal, including local computation and Jev calls, with the range across the three live repeats.

| Variant | Fresh calls | Cache hits | Fresh USD | p95 range (ms) | Failed decisions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flat | 228 | 0 | 0.007560084 | 79.7–97.9 | 0 |
| Hierarchy | 316 | 0 | 0.009536016 | 128.5–192.5 | 0 |
| Collective | 316 | 0 | 0.009571380 | 131.7–140.8 | 0 |
| Online | 314 | 0 | 0.009676716 | 124.5–164.4 | 0 |
| Full-exact | 406 | 0 | 0.012381432 | 168.4–180.3 | 0 |
| Joint | 222 | 0 | 0.013280484 | 76.7–111.6 | 0 |
| Collective-review | 315 | 0 | 0.009539502 | 135.2–140.1 | 0 |

Arena receipt: `structure`, L1/dev, `jev-1.14.0`, **2,117 fresh calls for $0.071545614**, bringing cumulative input-metered spend to **$0.113663172 of $1.50**. This includes the initial untagged run ($0.006076392) and a superseded early repeat run ($0.036041166); neither is included in the repeat means. The no-spend rescoring on the dedup arena head (`2c06b0e`) matched every original untagged slice (392 cache hits), and the final tagged cache replay matched every live repeat and slice (2,117 cache hits). Live repeat report SHA-256: `73ae66830dac3757ece15a5a5a6bdcda5e83350b594683e2153e79605da7d88e`.

### Extended review and joint run

Eight repeats on all 93 L1/dev focals. Joint reuses the first three repeat results above and adds five fresh ones. Forced review reruns the exact judge for every selected work item, rather than only on a detected conflict; no-work focals still abstain. The table uses mean ± sample SD in percentage points.

| Variant | Work P | Work R | Exact P | Exact R | Abstain accuracy | Negative abstain recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Joint | 52.7 ± 1.2 | 67.0 ± 1.7 | 47.3 ± 8.4 | 5.5 ± 1.1 | 57.7 ± 0.8 | 97.1 ± 1.0 |
| Collective-always-review | 56.3 ± 0.7 | 77.3 ± 1.2 | 68.5 ± 1.9 | 54.4 ± 1.7 | 79.7 ± 1.6 | 86.3 ± 1.5 |

Slice means use the same work P/R · exact P/R · abstention convention as above.

| Slice | Focals | Joint | Collective-always-review |
| --- | ---: | --- | --- |
| All | 93 | 52.7/67.0 · 47.3/5.5 · 57.7/97.1 | 56.3/77.3 · 68.5/54.4 · 79.7/86.3 |
| ID-free | 81 | 52.1/68.1 · 64.2/6.6 · 60.6/100.0 | 53.8/72.2 · 67.8/50.6 · 81.0/89.7 |
| ID-bearing | 12 | 55.6/62.5 · 0.0/0.0 · 37.5/75.0 | 66.7/100.0 · 71.4/73.4 · 70.8/60.4 |
| Regression | 40 | 47.0/73.8 · 46.2/6.8 · 51.6/92.5 | 50.0/75.0 · 52.4/45.8 · 72.5/70.0 |
| Regression, ID-free | 36 | 53.9/73.8 · 81.3/6.8 · 50.3/100.0 | 57.7/75.0 · 59.1/45.8 · 76.0/77.3 |
| Regression, ID-bearing | 4 | 0.0/— · 0.0/— · 62.5/62.5 | 0.0/— · 0.0/— · 40.6/40.6 |
| Scenarios | 53 | 60.0/61.5 · 50.0/4.2 · 62.3/100.0 | 62.6/79.2 · 88.3/63.0 · 85.1/96.8 |
| Scenarios, ID-free | 45 | 49.9/60.9 · 50.0/6.2 · 68.9/100.0 | 49.2/68.8 · 82.2/57.8 · 85.0/96.5 |
| Scenarios, ID-bearing | 8 | 100.0/62.5 · —/0.0 · 25.0/100.0 | 100.0/100.0 · 100.0/73.4 · 85.9/100.0 |

Joint’s cold latency includes the original three live repeats; the cost and cache columns count only the extension. Forced review’s cost and latency are entirely fresh.

| Variant | Fresh calls | Cache hits | Fresh USD | Cold p95 range (ms) | Failed decisions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Joint | 370 | 222 | 0.022153824 | 73.0–111.6 | 0 |
| Collective-always-review | 1333 | 0 | 0.039880722 | 183.1–224.8 | 0 |

Extension receipt: 1,703 fresh calls for $0.062034546, bringing cumulative spend to $0.175697718. Cache-only replay of both the seven-arm run and this extension on the updated arena head (`707e2d8`) matched every repeat and slice at zero spend. Both scored outputs are on the same L1/dev fixtures; no held-out evidence is added by repeating them.

### Online–Flat margin sweep

Eight repeats per arm on the same 93 L1/dev focals. Flat and Online each reuse three original repeats and add five fresh ones. The three hybrid policies share the same Jev responses within a repeat, so their comparison isolates the local margin filter and does not treat the margin arms as independent samples. The aggregate table uses mean ± sample SD in percentage points; the slice table uses the same work P/R · exact P/R · abstention convention as above.

| Variant | Work P | Work R | Exact P | Exact R | Abstain accuracy | Negative abstain recall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flat | 64.5 ± 1.4 | 69.3 ± 2.1 | 58.7 ± 1.4 | 57.8 ± 1.8 | 76.6 ± 1.5 | 75.5 ± 1.5 |
| Online | 56.1 ± 0.6 | 77.6 ± 0.8 | 50.4 ± 1.9 | 22.9 ± 0.0 | 62.2 ± 0.7 | 87.3 ± 1.1 |
| Online–Flat | 55.9 ± 0.8 | 77.8 ± 1.1 | 59.6 ± 1.4 | 56.0 ± 1.3 | 74.6 ± 1.1 | 75.7 ± 1.0 |
| Online–Flat 0.10 | 55.9 ± 0.8 | 77.8 ± 1.1 | 61.2 ± 1.2 | 54.2 ± 1.1 | 74.6 ± 1.0 | 78.2 ± 1.3 |
| Online–Flat 0.25 | 55.9 ± 0.8 | 77.8 ± 1.1 | 63.1 ± 0.8 | 51.6 ± 1.8 | 74.7 ± 0.8 | 81.4 ± 1.0 |

| Slice | Focals | Flat | Online | Online–Flat | Online–Flat 0.10 | Online–Flat 0.25 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 93 | 64.5/69.3 · 58.7/57.8 · 76.6/75.5 | 56.1/77.6 · 50.4/22.9 · 62.2/87.3 | 55.9/77.8 · 59.6/56.0 · 74.6/75.7 | 55.9/77.8 · 61.2/54.2 · 74.6/78.2 | 55.9/77.8 · 63.1/51.6 · 74.7/81.4 |
| ID-free | 81 | 63.8/62.5 · 56.0/49.4 · 78.1/81.1 | 53.5/72.6 · 42.3/12.5 · 64.0/94.4 | 53.3/72.9 · 57.0/47.2 · 75.8/81.4 | 53.3/72.9 · 59.2/45.3 · 75.8/84.2 | 53.3/72.9 · 61.8/42.5 · 75.9/87.8 |
| ID-bearing | 12 | 66.7/100.0 · 66.7/100.0 · 66.7/33.3 | 66.7/100.0 · 60.0/75.0 · 50.0/33.3 | 66.7/100.0 · 66.7/100.0 · 66.7/33.3 | 66.7/100.0 · 66.3/98.4 · 66.7/33.3 | 66.7/100.0 · 65.9/96.9 · 66.7/33.3 |
| Regression | 40 | 48.8/62.5 · 48.8/52.1 · 69.7/55.6 | 48.4/75.0 · 31.4/16.7 · 58.1/76.2 | 48.4/75.0 · 46.7/48.4 · 67.2/55.0 | 48.4/75.0 · 47.6/45.8 · 67.8/60.0 | 48.4/75.0 · 47.9/41.7 · 67.8/65.6 |
| Regression, ID-free | 36 | 57.8/62.5 · 57.8/52.1 · 77.4/69.5 | 55.6/75.0 · 45.8/16.7 · 64.6/95.3 | 55.6/75.0 · 55.7/48.4 · 74.7/68.8 | 55.6/75.0 · 57.6/45.8 · 75.3/75.0 | 55.6/75.0 · 59.3/41.7 · 75.3/82.0 |
| Regression, ID-bearing | 4 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 |
| Scenarios | 53 | 83.3/75.0 · 70.5/63.5 · 81.8/88.3 | 64.0/79.7 · 77.3/29.2 · 65.3/94.4 | 63.7/80.2 · 75.4/63.5 · 80.2/89.1 | 63.7/80.2 · 77.5/62.5 · 79.7/89.9 | 63.7/80.2 · 80.3/61.5 · 80.0/91.5 |
| Scenarios, ID-free | 45 | 73.4/62.5 · 53.2/45.3 · 78.6/87.5 | 50.9/69.5 · 34.4/6.2 · 63.6/94.0 | 50.6/70.3 · 59.4/45.3 · 76.7/88.4 | 50.6/70.3 · 62.0/44.5 · 76.1/89.2 | 50.6/70.3 · 66.0/43.8 · 76.4/91.0 |
| Scenarios, ID-bearing | 8 | 100.0/100.0 · 100.0/100.0 · 100.0/100.0 | 100.0/100.0 · 100.0/75.0 · 75.0/100.0 | 100.0/100.0 · 100.0/100.0 · 100.0/100.0 | 100.0/100.0 · 100.0/98.4 · 100.0/100.0 | 100.0/100.0 · 100.0/96.9 · 100.0/100.0 |

| Variant | Fresh calls | Cache hits | Fresh USD | p95 range (ms) | Timing |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flat | 380 | 228 | 0.012589500 | 0.6–91.0 | Mixed |
| Online | 524 | 314 | 0.016138962 | 0.7–180.5 | Mixed |
| Online–Flat | 1216 | 0 | 0.040546800 | 142.7–209.3 | Live |
| Online–Flat 0.10 | 0 | 1216 | 0.000000000 | 1.3–1.4 | Cache |
| Online–Flat 0.25 | 0 | 1216 | 0.000000000 | 1.2–1.3 | Cache |

The p95 range is across all eight runs per arm. Flat and Online include three cached repeats; their five fresh repeats alone had p95 ranges of 82.3–91.0 ms and 134.4–180.5 ms, respectively. The threshold variants show cache timing, not cold latency. There were zero failed decisions and zero failed Jev attempts.

Sweep receipt: **2,120 fresh calls for $0.069275262**, bringing cumulative spend to **$0.244972980 of $1.50**. Cache-only replay on arena head `707e2d8` matched all 40 rows and their strata with 5,094 cache hits and zero fresh calls or spend. Live sweep report SHA-256: `5ec244b2cabff0ae576f41227e54b099653903ded5dbd7dff718c7d786ab2c1f`.

The cache-only verification was repeated against the merged arena (`d230ee6`): all 77 comparison rows and their slices matched, with 9,136 cache hits across the three runs, zero failed attempts, and no new Jev spend. The replay CLI now sits outside the approach directory so that only the scorer can import arena truth.

## Verdict

Carry **Flat** and **Full-exact** forward to L2/L3 dev when authorized. Full-exact recovered 40.3 points of exact recall over the gated hierarchy with the same mean work precision and recall. It also beat Flat on exact recall, including without IDs, at slightly lower overall exact precision, lower negative-only abstain recall and higher p95 latency. This experiment changes both the card context and sibling eligibility, so it cannot attribute the lift to either change on its own. Online had the best work recall but not work precision. Joint rarely emitted a correct exact prediction, and conflict review did not improve aggregate results over Collective; neither should replace Flat. Forced review gave the highest exact precision and abstention accuracy, but it recalled fewer exact targets than Full-exact. The hybrids preserved Online-like work recall and recovered much of Flat’s exact recall; raising the margin gained exact precision at the cost of recall without changing work decisions. No hybrid beat Full-exact on exact recall.

The next comparison should hold work selection fixed and vary full card context and exact eligibility independently, preferably at matched coverage. Use observed feedback, if available, at 0/2/4/8 examples on identical chronological dev focals before claiming feedback lift. Do not substitute answer-key labels or use the sealed split for iteration. Nothing auto-accepts at launch; any future auto-accept rule requires a lower 95% Clopper–Pearson bound of at least 0.97 on at least 200 held-out labels.
