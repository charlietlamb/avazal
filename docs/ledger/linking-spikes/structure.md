# Ledger linking spike: structure

The [linking accuracy report](../linking-accuracy.md) found that 530 of 583 wrong thread-to-PR picks named a sibling PR or ticket in the same work item. The user-facing distinction matters: “this discussion concerns checkout recovery” can be right even when “it concerns the rollout PR” is wrong. This spike evaluates those outcomes independently. It is benchmark code only; it does not modify serving behavior.

## Variants

| Variant | Unit and decision |
| --- | --- |
| Flat | One focal event, ranked individual PRs/tickets. Jev chooses an exact candidate or none; a chosen candidate also supplies a work prediction. |
| Hierarchy | Greedily join historical PR/ticket anchors by signed-pair affinity. Jev chooses a work item from descriptions of its strongest members, then can choose an exact member only if it clears the sibling-evidence gate. A work pick can survive an exact abstention. |
| Collective | Partition the visible Slack thread prefix into topic segments, then give Jev one card for the focal segment rather than independent pairwise cards. Positive edges reward adjacent messages and shared terms; explicit pivots and disjoint work cues block indirect merges as well as direct ones. The consistency constraint applies within each as-of prefix; there is no global assignment across future messages or rewrite of previous decisions. |
| Online | Replay prior events in chronological order. A PR or ticket joins a clear existing item or opens one; a non-anchor with a clear owner contributes bounded, non-merging support. Uncertain non-anchors abstain, and a shared update never merges the items it touches. The prototype rebuilds the prefix per focal instead of persisting mutable cluster state. |
| Feedback | Hierarchy with budgeted confirmed/rejected examples on the work card. Examples must be from the same organization and observed strictly before the focal. No arena gold is passed into the linker; the observed-feedback stream is needed before running an exposure curve. |

The flat, hierarchy, collective and online variants share retrieval signals and an explicit Jev Choice “none” option. Unknown, incomplete and tied responses abstain. The exact gate admits a resolved non-hedged reference, a shared path unique among the siblings, or a high lexical score with a sibling margin; rollout wording plus a recent merge can contribute to the score but is insufficient alone. This is an approximation of symptom-vs-diff, not a semantic diff read: it uses only event text and file clues. Candidate eligibility is not auto-acceptance. Multi-target deploy/standup-like messages use focal-only reference evidence and ask about each eligible item independently; sibling clusters are not merged by a shared mention. These choices target the S1/S2 sibling ambiguity and S5/S11 shared-activity cases in the [scenario catalogue](../../../packages/ledger/bench/linking/scenarios.md).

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

To reproduce, run the module at `packages/ledger/bench/linking/approaches/structure/replay.ts` with Bun. It defaults to dry and prints a JSON report. For authorized live runs, use the arena credential wrapper and `--live`; run one invocation at a time against the same preserved `structure` cache. No sealed split or L4 was loaded.

### Live Jev results

L1 dev, 93 focals (81 ID-free), 44 work labels and 48 exact labels. Each cell reports **work precision/recall · exact precision/recall · exact abstain accuracy/negative-only abstain recall**, all in percent. A dash means the denominator was zero.

| Slice | Focals | Flat | Hierarchy | Collective | Online |
| --- | ---: | --- | --- | --- | --- |
| All | 93 | 66.0/70.5 · 59.6/58.3 · 77.4/76.5 | 55.9/75.0 · 50.0/25.0 · 65.6/88.2 | 56.7/77.3 · 52.0/27.1 · 66.7/88.2 | 56.5/79.5 · 50.0/25.0 · 65.6/88.2 |
| ID-free | 81 | 65.7/63.9 · 57.1/50.0 · 79.0/82.2 | 53.2/69.4 · 38.5/12.5 · 66.7/95.6 | 54.2/72.2 · 42.9/15.0 · 67.9/95.6 | 54.0/75.0 · 38.5/12.5 · 66.7/95.6 |
| ID-bearing | 12 | 66.7/100.0 · 66.7/100.0 · 66.7/33.3 | 66.7/100.0 · 63.6/87.5 · 58.3/33.3 | 66.7/100.0 · 63.6/87.5 · 58.3/33.3 | 66.7/100.0 · 63.6/87.5 · 58.3/33.3 |
| Regression | 40 | 50.0/65.0 · 50.0/54.2 · 70.0/55.0 | 48.3/70.0 · 28.6/16.7 · 60.0/75.0 | 48.3/70.0 · 28.6/16.7 · 60.0/75.0 | 46.7/70.0 · 28.6/16.7 · 60.0/75.0 |
| Regression, ID-free | 36 | 59.1/65.0 · 59.1/54.2 · 77.8/68.8 | 56.0/70.0 · 40.0/16.7 · 66.7/93.8 | 56.0/70.0 · 40.0/16.7 · 66.7/93.8 | 53.8/70.0 · 40.0/16.7 · 66.7/93.8 |
| Regression, ID-bearing | 4 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 | 0.0/— · 0.0/— · 0.0/0.0 |
| Scenarios | 53 | 85.7/75.0 · 71.4/62.5 · 83.0/90.3 | 63.3/79.2 · 80.0/33.3 · 69.8/96.8 | 64.5/83.3 · 81.8/37.5 · 71.7/96.8 | 65.6/87.5 · 80.0/33.3 · 69.8/96.8 |
| Scenarios, ID-free | 45 | 76.9/62.5 · 53.8/43.8 · 80.0/89.7 | 50.0/68.8 · 33.3/6.2 · 66.7/96.5 | 52.2/75.0 · 50.0/12.5 · 68.9/96.5 | 54.2/81.2 · 33.3/6.2 · 66.7/96.5 |
| Scenarios, ID-bearing | 8 | 100.0/100.0 · 100.0/100.0 · 100.0/100.0 | 100.0/100.0 · 100.0/87.5 · 87.5/100.0 | 100.0/100.0 · 100.0/87.5 · 87.5/100.0 | 100.0/100.0 · 100.0/87.5 · 87.5/100.0 |

The four ID-bearing regression focals are negative controls; all variants made a false positive on each. This is why their recall is undefined, not zero. The arena dry judge completed the same replay with zero spend, but its lexical choices are a harness check, not model evidence. L0/L2/L3 and L4 were not evaluated; PR A only exposed L1 and a mixed-split L4 builder at the time of the run.

| Variant | Choice calls | Cache hits | Fresh spend (USD) | Per-focal p95 (ms) | Failures |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flat | 76 | 0 | 0.002447676 | 91.6 | 0 |
| Hierarchy | 105 | 10 | 0.002852178 | 137.4 | 0 |
| Collective | 106 | 104 | 0.000053634 | 0.6 | 0 |
| Online | 105 | 89 | 0.000722904 | 60.3 | 0 |

Spend receipt: structure, L1/dev, jev-1.14.0, 189 fresh calls, **$0.006076392** fresh and cumulative against the **$1.50** cap. The receipt comes from the arena’s spend meter, which prices input tokens using the repo’s rate. Report SHA-256: 884090f9730527a1f3257ac36a9b97ee5d3fc1da8bf497d2fe3197ea72d32d6e. The cache was shared across the four variants with identical requests reused; p95 is observed replay latency in that order, not a cold-cache comparison.

## Verdict

Do not promote this hierarchy as the default exact linker. Flat had the best overall exact precision, recall and abstain accuracy. The collective variant improved exact precision in the scenario slice (81.8% vs. 71.4%) at the expense of recall (37.5% vs. 62.5%); that trade-off did not hold across slices. The hierarchy was better at abstaining on negative controls but also dropped many exact positives, especially without an ID. Collective recovered one exact link and one work label relative to hierarchy; that is too little to establish a robust conversation effect. Online had the highest work recall but lower work precision than flat. Keep the work/exact separation as a benchmark and product contract, not as proof that a hard hierarchy improves exact linking.

The next meaningful comparison is to score exact-link recovery with an oracle work shortlist, then ablate the exact eligibility gate at matched coverage. That would separate wrong work selection from a gate that excludes the right sibling. Use observed feedback, if available, at 0/2/4/8 examples on identical chronological dev focals before claiming feedback lift. Do not substitute answer-key labels or use the sealed split for iteration. Nothing auto-accepts at launch; for any future auto-accept rule require a lower 95% Clopper–Pearson bound of at least 0.97 on at least 200 held-out labels.
