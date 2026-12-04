# Judge shape: dev spike

This is a benchmark-only comparison for [linking accuracy](../linking-accuracy.md), not a production gate. No confirm labels or examples may be read. Nothing auto-accepts at launch. Moving a rule above suggestion later still requires at least 200 held-out accepted labels per rule and producer and a one-sided 95% Clopper–Pearson lower bound of at least 0.97.

Plan references: [§5.3 Calibration and evaluation](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#53-calibration-and-evaluation), [§16 Phase 5b calibration report](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#phase-5b-ai-linking-with-jev), and [§17 T3](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#17-launch-gates).

## Why these arms

- TypeSafe's [Noul](https://docs.typesafe.ai/primitives/noul.md) answers a binary predicate. Its [Choice](https://docs.typesafe.ai/primitives/choice.md) returns a distribution over options and always selects one. The [companion Noul](https://docs.typesafe.ai/patterns/companion-noul.md) separately asks whether anything fits. The docs warn that adding an explicit “other” can compete for mass and that independent Nouls are better suited to genuinely multi-label inputs. We keep both an explicit “none” and a companion in this experiment to measure that tradeoff; neither is evidence of calibration. [Confidence](https://docs.typesafe.ai/confidence.md) explains that Choice confidence summarizes concentration, not empirical correctness. This code thresholds the selected option probability and companion probability, not that concentration statistic.
- The [entity-alignment](https://docs.typesafe.ai/cookbooks/entity_alignment.md) cookbook demonstrates field-level Nouls alongside an overall match score, and the [SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade.md) demonstrates routing on the checks that fail. This spike makes separate checks observable and learns their weights on dev instead of assuming independence or requiring every check to say yes. The [Noul](https://docs.typesafe.ai/cookbooks/consistency_noul_cookbook.md) and [Choice](https://docs.typesafe.ai/cookbooks/consistency_choice_cookbook.md) consistency cookbooks test identical-input repeatability, not correctness. We vary the evidence instead of repeatedly sending the same payload.
- OpenAI's [evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) recommend task-specific evals and comparisons/classification over open-ended scoring; its [grader guide](https://developers.openai.com/api/docs/guides/graders) describes keeping the criteria inspectable and verifying graders against human judgments. Its archived [logprobs example](https://developers.openai.com/cookbook/examples/using_logprobs) motivates confidence-based routing, not interpreting probabilities as accuracy. Anthropic's [agent eval guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) argues for including failures and undesired actions in evals; its [hallucination guide](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) recommends explicitly allowing “I don't know.” The comparisons therefore count wrong links, missed links, and abstentions rather than treating “none” as a dropped row.
- [G-Eval](https://arxiv.org/html/2303.16634) uses structured criteria and probability-weighted outputs. [Judging LLM-as-a-Judge](https://arxiv.org/html/2306.05685) finds agreement with human preferences in its task but documents position, verbosity and self-enhancement biases. This motivates holding candidate order constant in paired arms, and treating any listwise gain as conditional on that order until a permutation check. Neither paper establishes ledger-link precision.
- [Quach et al.](https://arxiv.org/abs/2306.10193) calibrate sets to contain an acceptable generation; [Kumar et al.](https://arxiv.org/html/2305.18404v3) use prediction sets on multiple-choice answers and examine exchangeability under subject shift. We only test a binary set policy, not their generative algorithms. Marginal set coverage is not precision conditional on acceptance; cross-org and producer shift can break the assumptions.
- [Cursor's Bugbot write-up](https://cursor.com/blog/building-bugbot) and [Greptile's precision write-up](https://www.greptile.com/blog/make-llms-shut-up) emphasize keeping false positives out of the reviewer workflow. In the ledger, the analogous dangerous cases are sibling changes, wrong surfaces, and digests that mention multiple unrelated changes. A plausible link is not a justified link.

## Design

All arms compare the same shortlist, synthesized only from same-org, strictly earlier events plus the focal event. A link target must have an earlier observed event. Titles, bodies, timings, participant overlap and explicit identifier cues are evidence, not trust gates. No gold, accepted predictions, or later changes are used to construct cards.

| Arm | What changes against balanced pairwise |
| --- | --- |
| Balanced pairwise | One Noul per candidate and level; evidence card includes timing, cue and participant overlap. |
| Lean | Smaller excerpts without structured cues or history. |
| Expanded | Longer focal and target excerpts plus up to eight earlier messages. |
| Listwise | One shortlist Choice per level with explicit `none`, plus one companion Noul asking whether any candidate fits. Ties and `none` abstain, as does companion probability below 0.70. The score is the minimum of choice and companion probabilities. |
| Ensemble | Mean over the same question on lean, balanced and timeline cards. Timeline prioritizes up to four earlier messages over longer excerpts. |
| Decomposed | Adds Noul checks for subject, surface, chronology, exclusion, scope and exact sibling evidence; the model learns weights for those checks plus the primary Noul. |
| Relation card | Exact-match Noul plus a relation Choice with `none`. Relation choice can veto the match rather than having a rule-implied relation win by default. |

The learned combiner is L2-regularized logistic regression. Rules are separated by level, source producer, target kind and (for exact) relation. Org-hashed dev folds keep each org together: for each scored fold, three folds fit the combiner and a fourth fits calibration; the scored fold feeds neither. Platt and isotonic use the same calibration fold. No model is fit for a rule/fold lacking enough positives and negatives. Conformal uses the maximum binary nonconformity score per calibration org and a finite-sample 95% quantile. Only a singleton positive set can emit a suggestion; an empty set, both labels, or a singleton negative all abstain.

## L1 dev results

Jev 1.14.0, 93 synthetic focals (81 ID-free, 12 ID-bearing; 44 work memberships and 48 exact edges). ID-bearing means the arena found an identifier cue in the focal body. Exact credit requires the canonical target **and** relation; work credit requires a gold item shared with the selected target, not an exact relation. Work and exact use only their own decisions. Recall includes every labelled link at that level, including links the shortlist missed. Abstention accuracy is the fraction of gold-negative focals with no accepted pick at that level. ECE uses ten equal-width bins over emitted candidates before the reporting bar; the replay output includes support, mean confidence and observed correctness by bin. ECE populations differ across arms and policies, so these ECEs are not matched-sample calibration comparisons.

Each result cell is **precision / recall / abstention accuracy / ECE / lower 95% bound (accepted n)**, all fractions. The fixed 0.70 diagnostic bar avoids picking the most flattering cutoff; the runner additionally reports 0.90 and 0.97. The bounds are one-sided dev diagnostics, pooled across rules and potentially correlated focals, not valid launch receipts. A dash marks an undefined metric.

### All focals: raw and learned

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | raw | 0.778 / 0.477 / 0.902 / 0.154 / 0.608 (27) | 0.909 / 0.208 / 0.980 / 0.182 / 0.636 (11) |
| Lean | raw | 0.769 / 0.455 / 0.882 / 0.183 / 0.595 (26) | 0.889 / 0.167 / 0.980 / 0.129 / 0.571 (9) |
| Expanded | raw | 0.800 / 0.545 / 0.882 / 0.096 / 0.643 (30) | 0.800 / 0.250 / 0.941 / 0.153 / 0.560 (15) |
| Listwise | raw | 0.759 / 0.500 / 0.863 / 0.108 / 0.594 (29) | 0.750 / 0.062 / 0.980 / 0.388 / 0.249 (4) |
| Ensemble | raw | 0.815 / 0.500 / 0.902 / 0.140 / 0.649 (27) | 0.889 / 0.167 / 0.980 / 0.143 / 0.571 (9) |
| Decomposed | raw | 0.800 / 0.455 / 0.922 / 0.136 / 0.625 (25) | 0.889 / 0.167 / 0.980 / 0.195 / 0.571 (9) |
| Decomposed | learned | 0.867 / 0.295 / 0.961 / 0.105 / 0.636 (15) | 0.600 / 0.062 / 0.980 / 0.138 / 0.189 (5) |
| Relation card | raw | 0.731 / 0.432 / 0.882 / 0.160 / 0.553 (26) | 0.000 / 0.000 / 1.000 / 0.232 / 0.000 (2) |

### ID-free: raw and learned

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | raw | 0.783 / 0.500 / 0.911 / 0.164 / 0.596 (23) | 0.857 / 0.150 / 0.978 / 0.247 / 0.479 (7) |
| Lean | raw | 0.818 / 0.500 / 0.911 / 0.170 / 0.631 (22) | 0.800 / 0.100 / 0.978 / 0.197 / 0.343 (5) |
| Expanded | raw | 0.808 / 0.583 / 0.889 / 0.149 / 0.637 (26) | 0.727 / 0.200 / 0.933 / 0.197 / 0.436 (11) |
| Listwise | raw | 0.840 / 0.583 / 0.911 / 0.106 / 0.670 (25) | 0.750 / 0.075 / 0.978 / 0.388 / 0.249 (4) |
| Ensemble | raw | 0.864 / 0.528 / 0.933 / 0.172 / 0.684 (22) | 0.800 / 0.100 / 0.978 / 0.205 / 0.343 (5) |
| Decomposed | raw | 0.818 / 0.500 / 0.933 / 0.164 / 0.631 (22) | 0.800 / 0.100 / 0.978 / 0.259 / 0.343 (5) |
| Decomposed | learned | 0.833 / 0.278 / 0.956 / 0.167 / 0.562 (12) | 0.600 / 0.075 / 0.978 / 0.149 / 0.189 (5) |
| Relation card | raw | 0.809 / 0.472 / 0.933 / 0.128 / 0.616 (21) | — / 0.000 / 1.000 / 0.117 / — (0) |

### ID-bearing: raw and learned

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | raw | 0.750 / 0.375 / 0.833 / 0.334 / 0.249 (4) | 1.000 / 0.500 / 1.000 / 0.156 / 0.473 (4) |
| Lean | raw | 0.500 / 0.250 / 0.667 / 0.420 / 0.098 (4) | 1.000 / 0.500 / 1.000 / 0.197 / 0.473 (4) |
| Expanded | raw | 0.750 / 0.375 / 0.833 / 0.336 / 0.249 (4) | 1.000 / 0.500 / 1.000 / 0.181 / 0.473 (4) |
| Listwise | raw | 0.250 / 0.125 / 0.500 / 0.524 / 0.013 (4) | — / 0.000 / 1.000 / — / — (0) |
| Ensemble | raw | 0.600 / 0.375 / 0.667 / 0.311 / 0.189 (5) | 1.000 / 0.500 / 1.000 / 0.170 / 0.473 (4) |
| Decomposed | raw | 0.667 / 0.250 / 0.833 / 0.289 / 0.135 (3) | 1.000 / 0.500 / 1.000 / 0.170 / 0.473 (4) |
| Decomposed | learned | 1.000 / 0.375 / 1.000 / 0.288 / 0.368 (3) | — / 0.000 / 1.000 / 0.358 / — (0) |
| Relation card | raw | 0.400 / 0.250 / 0.500 / 0.393 / 0.076 (5) | 0.000 / 0.000 / 1.000 / 0.513 / 0.000 (2) |

<details>
<summary>All focals: Platt and isotonic</summary>

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | platt | 0.800 / 0.091 / 0.980 / 0.225 / 0.343 (5) | 0.750 / 0.062 / 0.980 / 0.279 / 0.249 (4) |
| Balanced | isotonic | 0.714 / 0.114 / 0.961 / 0.156 / 0.341 (7) | 0.833 / 0.104 / 0.980 / 0.166 / 0.418 (6) |
| Lean | platt | 0.800 / 0.091 / 0.980 / 0.216 / 0.343 (5) | 0.750 / 0.062 / 0.980 / 0.257 / 0.249 (4) |
| Lean | isotonic | 0.750 / 0.136 / 0.961 / 0.247 / 0.400 (8) | 0.714 / 0.104 / 0.961 / 0.208 / 0.341 (7) |
| Expanded | platt | 0.800 / 0.091 / 0.980 / 0.244 / 0.343 (5) | 0.750 / 0.062 / 0.980 / 0.238 / 0.249 (4) |
| Expanded | isotonic | 0.750 / 0.136 / 0.961 / 0.287 / 0.400 (8) | 0.667 / 0.083 / 0.961 / 0.227 / 0.271 (6) |
| Listwise | platt | 0.667 / 0.045 / 0.980 / 0.069 / 0.135 (3) | — / 0.000 / 1.000 / — / — (0) |
| Listwise | isotonic | 0.600 / 0.068 / 0.961 / 0.400 / 0.189 (5) | — / 0.000 / 1.000 / — / — (0) |
| Ensemble | platt | 0.833 / 0.114 / 0.980 / 0.274 / 0.418 (6) | 0.750 / 0.062 / 0.980 / 0.192 / 0.249 (4) |
| Ensemble | isotonic | 0.750 / 0.136 / 0.961 / 0.207 / 0.400 (8) | 0.667 / 0.083 / 0.961 / 0.276 / 0.271 (6) |
| Decomposed | platt | 0.750 / 0.136 / 0.961 / 0.291 / 0.400 (8) | 0.750 / 0.125 / 0.961 / 0.213 / 0.400 (8) |
| Decomposed | isotonic | 0.778 / 0.159 / 0.961 / 0.209 / 0.450 (9) | 0.750 / 0.125 / 0.961 / 0.215 / 0.400 (8) |
| Relation card | platt | 0.750 / 0.068 / 0.980 / 0.317 / 0.249 (4) | — / 0.000 / 1.000 / — / — (0) |
| Relation card | isotonic | 0.750 / 0.136 / 0.961 / 0.184 / 0.400 (8) | — / 0.000 / 1.000 / — / — (0) |

</details>

<details>
<summary>ID-free: Platt and isotonic</summary>

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | platt | 0.750 / 0.083 / 0.978 / 0.312 / 0.249 (4) | 0.750 / 0.075 / 0.978 / 0.319 / 0.249 (4) |
| Balanced | isotonic | 0.714 / 0.139 / 0.956 / 0.211 / 0.341 (7) | 0.833 / 0.125 / 0.978 / 0.185 / 0.418 (6) |
| Lean | platt | 0.800 / 0.111 / 0.978 / 0.283 / 0.343 (5) | 0.750 / 0.075 / 0.978 / 0.338 / 0.249 (4) |
| Lean | isotonic | 0.750 / 0.167 / 0.956 / 0.300 / 0.400 (8) | 0.833 / 0.125 / 0.978 / 0.159 / 0.418 (6) |
| Expanded | platt | 0.750 / 0.083 / 0.978 / 0.240 / 0.249 (4) | 0.750 / 0.075 / 0.978 / 0.300 / 0.249 (4) |
| Expanded | isotonic | 0.750 / 0.167 / 0.956 / 0.264 / 0.400 (8) | 0.667 / 0.100 / 0.956 / 0.230 / 0.271 (6) |
| Listwise | platt | 0.667 / 0.056 / 0.978 / 0.176 / 0.135 (3) | — / 0.000 / 1.000 / — / — (0) |
| Listwise | isotonic | 0.750 / 0.083 / 0.978 / 0.250 / 0.249 (4) | — / 0.000 / 1.000 / — / — (0) |
| Ensemble | platt | 0.800 / 0.111 / 0.978 / 0.274 / 0.343 (5) | 0.750 / 0.075 / 0.978 / 0.252 / 0.249 (4) |
| Ensemble | isotonic | 0.750 / 0.167 / 0.956 / 0.252 / 0.400 (8) | 0.667 / 0.100 / 0.956 / 0.293 / 0.271 (6) |
| Decomposed | platt | 0.714 / 0.139 / 0.956 / 0.296 / 0.341 (7) | 0.750 / 0.150 / 0.956 / 0.192 / 0.400 (8) |
| Decomposed | isotonic | 0.778 / 0.194 / 0.956 / 0.226 / 0.450 (9) | 0.750 / 0.150 / 0.956 / 0.233 / 0.400 (8) |
| Relation card | platt | 0.750 / 0.083 / 0.978 / 0.335 / 0.249 (4) | — / 0.000 / 1.000 / — / — (0) |
| Relation card | isotonic | 0.750 / 0.167 / 0.956 / 0.210 / 0.400 (8) | — / 0.000 / 1.000 / — / — (0) |

</details>

<details>
<summary>ID-bearing: Platt and isotonic</summary>

| Arm | Policy | Work | Exact |
| --- | --- | --- | --- |
| Balanced | platt | 1.000 / 0.125 / 1.000 / 0.268 / 0.050 (1) | — / 0.000 / 1.000 / 0.381 / — (0) |
| Balanced | isotonic | — / 0.000 / 1.000 / 0.667 / — (0) | — / 0.000 / 1.000 / 0.500 / — (0) |
| Lean | platt | — / 0.000 / 1.000 / 0.436 / — (0) | — / 0.000 / 1.000 / 0.473 / — (0) |
| Lean | isotonic | — / 0.000 / 1.000 / 0.500 / — (0) | 0.000 / 0.000 / 0.833 / 1.000 / 0.000 (1) |
| Expanded | platt | 1.000 / 0.125 / 1.000 / 0.269 / 0.050 (1) | — / 0.000 / 1.000 / 0.346 / — (0) |
| Expanded | isotonic | — / 0.000 / 1.000 / 0.667 / — (0) | — / 0.000 / 1.000 / 0.182 / — (0) |
| Listwise | platt | — / 0.000 / 1.000 / 0.546 / — (0) | — / 0.000 / 1.000 / — / — (0) |
| Listwise | isotonic | 0.000 / 0.000 / 0.833 / 1.000 / 0.000 (1) | — / 0.000 / 1.000 / — / — (0) |
| Ensemble | platt | 1.000 / 0.125 / 1.000 / 0.277 / 0.050 (1) | — / 0.000 / 1.000 / 0.406 / — (0) |
| Ensemble | isotonic | — / 0.000 / 1.000 / 0.500 / — (0) | — / 0.000 / 1.000 / 0.667 / — (0) |
| Decomposed | platt | 1.000 / 0.125 / 1.000 / 0.260 / 0.050 (1) | — / 0.000 / 1.000 / 0.388 / — (0) |
| Decomposed | isotonic | — / 0.000 / 1.000 / 0.583 / — (0) | — / 0.000 / 1.000 / 0.583 / — (0) |
| Relation card | platt | — / 0.000 / 1.000 / 0.386 / — (0) | — / 0.000 / 1.000 / — / — (0) |
| Relation card | isotonic | — / 0.000 / 1.000 / 0.500 / — (0) | — / 0.000 / 1.000 / — / — (0) |

</details>

The standalone conformal policy (no additional score bar) emitted nothing for any arm in either ID slice or level: recall 0, abstention accuracy 1, precision/ECE/bound undefined, accepted n = 0. No eligible rule/fold had enough calibration orgs for a nontrivial 95% quantile. Platt and isotonic also abstain on rule/folds without enough positives and negatives; high precision or low ECE on that smaller selected population does not imply improved calibration or recall. At 0.97 the best raw-or-fitted dev lower bound was 0.450 (decomposed isotonic, work, n = 9); isotonic's flat steps can emit a nominal 1.0 from very little data.

### Cost and receipt

Gross cost counts the recorded provider cost of every reply, including replay, to approximate standalone cost. Latency is wall time per focal in the original run, including shortlist and cache. All ensemble calls replayed earlier inputs: compare its gross cost, not its p95, against fresh calls. The first run made **368 fresh requests for $0.02224068**, cumulative **$0.02224068** under the **$1.50** cap for slug `judge`. Arena head: [`2c06b0eb`](https://github.com/charlietlamb/avazal/pull/1275/commits/2c06b0ebca6c75c0a546eecc25c68fa57b2101a3). Cache replay reproduced raw scores without additional spend. The original aggregate receipt (SHA-256 `7dbbf0d730cc3fd31cb15410d646f7f2bdd2e02a196dc13138688366daa79410`) and cache remain in the workspace. Neither raw rows nor cached model answers are committed.

| Arm | Requests (replayed) | Gross USD / focal | Observed p95 (ms) |
| --- | ---: | ---: | ---: |
| Balanced | 62 (0) | 0.000031 | 206.7 |
| Lean | 62 (4) | 0.000029 | 163.3 |
| Expanded | 62 (0) | 0.000032 | 190.7 |
| Listwise | 62 (0) | 0.000032 | 162.0 |
| Ensemble | 186 (186) | 0.000092 | 0.8 |
| Decomposed | 62 (0) | 0.000075 | 179.8 |
| Relation card | 62 (0) | 0.000042 | 168.3 |

### Tier coverage and replay

L1 is the only tier with real Jev results. L0, L2 and L3 had no dev loader at the measured arena head. No live L4 run was permitted; there is no completed L4 comparison. The comparison and cache replay used dev only. A later whole-package verification command unintentionally executed existing confirm fixture tests; no confirm labels or results were inspected for the spike or used to change the experiment. These results come from the judge-only dev runner: the arena head used for the run did not expose candidate rows and its work scorer also folded in exact picks.

From `packages/ledger`, run `bun bench/linking/approaches/judge/dev-run.ts L1 dry` for an offline smoke test, or switch `dry` to `cache` to reproduce the Jev scores where the original arena cache is present. The normal arena adapter exports `judge`; `JUDGE_VARIANT` selects the raw arm (default: balanced pairwise). The adapter emits only the best eligible raw decision per bucket (work, each exact target kind, or each eligible target for multi-link exact sources) and abstains on ties. The spike runner fits and scores dev policies using the pre-selection observations without changing the adapter.

## Verdict

Keep balanced pairwise as the control and the **exact-link** candidate for a larger dev eval. Expanded evidence is worth carrying forward for **work suggestions**: at 0.70 it gained work recall for ID-free focals, but cost exact precision. Listwise did well on ID-free work at that bar but failed to transfer that gain to exact links and performed poorly on ID-bearing work; keep `none` and the companion as experimental controls, not a replacement. The ensemble's small work gain came with roughly triple gross cost and worse exact recall. The relation-card choice did not improve exact decisions.

Do not adopt the combiner or its fitted thresholds now. At 0.70 the learned decomposed work arm traded recall for modestly higher precision, but exact precision and recall both fell. Calibrated arms had thin per-rule support, and conformal abstained everywhere. Collect more labelled dev orgs and producers before comparing calibration on matched support. No rule clears the held-out support or precision gate; nothing auto-accepts at launch.
