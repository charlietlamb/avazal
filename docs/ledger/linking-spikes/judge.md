# Judge shape: dev spike

This is a benchmark-only comparison for [linking accuracy](../linking-accuracy.md), not a production gate. No confirm labels or examples may be read. Nothing auto-accepts at launch. Moving a rule above suggestion later still requires at least 200 held-out accepted labels per rule and producer and a one-sided 95% Clopper–Pearson lower bound of at least 0.97.

Plan references: [§5.3 Calibration and evaluation](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#53-calibration-and-evaluation), [§16 Phase 5b calibration report](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#phase-5b-ai-linking-with-jev), and [§17 T3](https://github.com/charlietlamb/avazal/blob/d753bad64/docs/ledger/plan.md#17-launch-gates).

## Why these arms

- TypeSafe's [Noul](https://docs.typesafe.ai/primitives/noul.md) answers a binary predicate. Its [Choice](https://docs.typesafe.ai/primitives/choice.md) returns a distribution over options and always selects one. The [companion Noul](https://docs.typesafe.ai/patterns/companion-noul.md) separately asks whether anything fits. The docs warn that adding an explicit “other” can compete for mass and that independent Nouls are better suited to genuinely multi-label inputs. We keep both an explicit “none” and a companion in this experiment to measure that tradeoff; neither is evidence of calibration. [Confidence](https://docs.typesafe.ai/confidence.md) explains that Choice confidence summarizes concentration, not empirical correctness. This code thresholds the selected option probability and companion probability, not that concentration statistic.
- The [entity-alignment](https://docs.typesafe.ai/cookbooks/entity_alignment.md) cookbook demonstrates field-level Nouls alongside an overall match score, and the [SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade.md) demonstrates routing on the checks that fail. This spike makes separate checks observable and learns their weights on dev instead of assuming independence or requiring every check to say yes. The [Noul](https://docs.typesafe.ai/cookbooks/consistency_noul_cookbook.md) and [Choice](https://docs.typesafe.ai/cookbooks/consistency_choice_cookbook.md) consistency cookbooks test identical-input repeatability, not correctness. We compare input variation against a five-call UID-varied control.
- OpenAI's [evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) recommend task-specific evals and comparisons/classification over open-ended scoring; its [grader guide](https://developers.openai.com/api/docs/guides/graders) describes keeping the criteria inspectable and verifying graders against human judgments. Its archived [logprobs example](https://developers.openai.com/cookbook/examples/using_logprobs) motivates confidence-based routing, not interpreting probabilities as accuracy. Anthropic's [agent eval guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) argues for including failures and undesired actions in evals; its [hallucination guide](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) recommends explicitly allowing “I don't know.” The comparisons therefore count wrong links, missed links, and abstentions rather than treating “none” as a dropped row.
- [G-Eval](https://arxiv.org/html/2303.16634) uses structured criteria and probability-weighted outputs. [Judging LLM-as-a-Judge](https://arxiv.org/html/2306.05685) finds agreement with human preferences in its task but documents position, verbosity and self-enhancement biases. Zheng et al. treat disagreement after swapping candidates as a tie. [Shi et al.](https://arxiv.org/html/2406.07791) find lower position consistency for close candidates, with limited listwise coverage in their study. We held order constant to compare arms; this controls the comparison but does not test position robustness. None of these papers establishes ledger-link precision.
- [Quach et al.](https://arxiv.org/abs/2306.10193) calibrate sets to contain an acceptable generation; [Kumar et al.](https://arxiv.org/html/2305.18404v3) use prediction sets on multiple-choice answers and examine exchangeability under subject shift. These two citations were reviewed at abstract or extracted-text depth; we only test a binary set policy, not their generative algorithms. Marginal set coverage is not precision conditional on acceptance; cross-org and producer shift can break the assumptions.
- [Cursor's Bugbot write-up](https://cursor.com/blog/building-bugbot) and [Greptile's precision write-up](https://www.greptile.com/blog/make-llms-shut-up) emphasize keeping false positives out of the reviewer workflow. In the ledger, the analogous dangerous cases are sibling changes, wrong surfaces, and digests that mention multiple unrelated changes. Cursor's randomized views and validation motivate varying what the judge sees; Greptile's weak generic severity scorer motivates task-specific checks rather than a broad confidence question. Review resolution or address rates are not label-based precision.

## Design

All arms compare the same shortlist, synthesized only from same-org, strictly earlier events plus the focal event. A link target must have an earlier observed event. Titles, bodies, timings, participant overlap and explicit identifier cues are evidence, not trust gates. No gold, accepted predictions, or later changes are used to construct cards.

| Arm | What changes against balanced pairwise |
| --- | --- |
| Balanced pairwise | One Noul per candidate and level; evidence card includes timing, cue and participant overlap. |
| Lean | Smaller excerpts without structured cues or history. |
| Expanded | Longer focal and target excerpts plus up to eight earlier messages. |
| Rich | Adds longer excerpts, up to eight earlier messages and recency of activity and closure. |
| Listwise | One shortlist Choice per level with explicit `none`, plus one companion Noul asking whether any candidate fits. Ties and `none` abstain, as does companion probability below 0.70. The score is the minimum of choice and companion probabilities. |
| Ensemble | Mean over the same question on lean, balanced and timeline cards. Timeline prioritizes up to four earlier messages over longer excerpts. |
| Prompt ensemble | Mean over three evidence views and three distinct review instructions. |
| Self-consistency | Mean over five balanced-card responses with distinct request UIDs. |
| Decomposed | Adds Noul checks for subject, surface, chronology, exclusion, scope and exact sibling evidence; the model learns weights for those checks plus the primary Noul. |
| Relation card | Exact-match Noul plus a relation Choice with `none`. Relation choice can veto the match rather than having a rule-implied relation win by default. |

The learned combiner is L2-regularized logistic regression. Rules are separated by level, source producer, target kind and (for exact) relation. Org-hashed dev folds keep each org together: for each scored fold, three folds fit the combiner and a fourth fits calibration; the scored fold feeds neither. Platt and isotonic use the same calibration fold. No model is fit for a rule/fold lacking enough positives and negatives. Conformal uses the maximum binary nonconformity score per calibration org and a finite-sample 95% quantile. Only a singleton positive set can emit a suggestion; an empty set, both labels, or a singleton negative all abstain.

## L1 dev results

Jev 1.14.0; 93 synthetic focals (81 ID-free, 12 ID-bearing), 44 work memberships and 48 exact edges. ID-bearing means an identifier cue in the focal body, not that the cue is correct. Exact credit requires both the canonical target and the relation. Work credit requires that the proposed target share a labelled work item with the focal; exact picks don't count toward work. Recall includes every labelled link at each level, including shortlist misses. Abstention accuracy is the fraction of gold-negative focals with no accepted pick, without credit for typed failures. ECE uses ten equal-width bins over selected, eligible picks before the reporting bar. Different arms and policies select different populations, so their ECEs are not matched-sample comparisons. The one-sided 95% Clopper–Pearson bounds below pool rules within a repeat and are descriptive; they are not launch-gate receipts.

Each arm ran on all 93 L1 dev focals in every repeat. Values show the repeat mean [min–max]; where a metric is undefined in some repeats, the defined/total repeat count is shown. Repeats reuse the same gold and shortlist procedure: ranges describe run sensitivity, not sampling uncertainty over new labels. Bounds are computed per repeat, never by pooling repeated labels. The bar is 0.70 except for the standalone conformal decision (no extra bar).

Every repeat has a reproducible non-evidence UID in the request state, following the Jev example in the [Noul consistency cookbook](https://docs.typesafe.ai/cookbooks/consistency_noul_cookbook.md). Five-call self-consistency holds the question and evidence fixed except for the UID and averages the returned probabilities before selecting links. The multi-prompt ensemble combines lean, balanced and rich cards with corroboration, falsification and chronology prompts, respectively. The rich card adds longer excerpts, up to eight earlier messages, and time since last observed activity and closure. The [System One API](https://docs.typesafe.ai/api/system-one.md) documents only model, state, questions and optional assets; [the model list](https://docs.typesafe.ai/models.md) documents no reasoning-effort variant. UID-tagged requests are not verified independent draws, and higher native reasoning effort could not be tested through Jev.

### all · work

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 0.798 [0.733–0.840] | 0.495 [0.455–0.523] | 0.892 [0.843–0.922] | 0.161 [0.132–0.205] | 0.632 [0.570–0.670] | 27.4 [25.0–30.0] |
| pair-lean | raw | 0.752 [0.733–0.778] | 0.472 [0.455–0.500] | 0.866 [0.843–0.882] | 0.164 [0.134–0.195] | 0.582 [0.568–0.608] | 27.6 [26.0–30.0] |
| pair-expanded | raw | 0.787 [0.733–0.833] | 0.548 [0.500–0.568] | 0.872 [0.843–0.902] | 0.150 [0.100–0.228] | 0.630 [0.570–0.681] | 30.6 [28.0–33.0] |
| listwise | raw | 0.757 [0.724–0.767] | 0.499 [0.477–0.523] | 0.862 [0.843–0.863] | 0.121 [0.101–0.154] | 0.592 [0.557–0.606] | 29.0 [28.0–30.0] |
| ensemble | raw | 0.775 [0.750–0.815] | 0.505 [0.477–0.523] | 0.874 [0.863–0.902] | 0.164 [0.143–0.192] | 0.611 [0.581–0.649] | 28.6 [27.0–30.0] |
| decomposed | raw | 0.810 [0.778–0.889] | 0.491 [0.432–0.545] | 0.901 [0.882–0.941] | 0.144 [0.115–0.209] | 0.643 [0.608–0.737] | 26.6 [24.0–29.0] |
| relation-card | raw | 0.841 [0.778–0.889] | 0.485 [0.432–0.545] | 0.921 [0.882–0.941] | 0.154 [0.105–0.202] | 0.673 [0.608–0.737] | 25.4 [24.0–28.0] |
| pair-rich | raw | 0.804 [0.781–0.852] | 0.557 [0.523–0.591] | 0.882 [0.863–0.922] | 0.130 [0.097–0.181] | 0.649 [0.628–0.692] | 30.5 [27.0–33.0] |
| prompt-ensemble | raw | 0.861 [0.850–0.870] | 0.425 [0.386–0.455] | 0.941 [0.941–0.941] | 0.172 [0.149–0.214] | 0.680 [0.656–0.696] | 21.7 [20.0–23.0] |
| self-consistency | raw | 0.802 [0.778–0.821] | 0.489 [0.455–0.523] | 0.896 [0.882–0.902] | 0.134 [0.109–0.161] | 0.634 [0.608–0.660] | 26.8 [25.0–28.0] |
| decomposed | learned | 0.857 [0.800–0.923] | 0.286 [0.250–0.318] | 0.959 [0.941–0.980] | 0.158 [0.065–0.221] | 0.623 [0.560–0.684] | 14.7 [13.0–16.0] |

<details>
<summary>Calibration policies</summary>

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | platt | 0.862 [0.833–0.875] | 0.144 [0.114–0.159] | 0.980 [0.980–0.980] | 0.188 [0.152–0.240] | 0.495 [0.418–0.529] | 7.3 [6.0–8.0] |
| pair-lean | platt | 0.867 [0.833–0.875] | 0.149 [0.114–0.159] | 0.980 [0.980–0.980] | 0.175 [0.139–0.226] | 0.506 [0.418–0.529] | 7.5 [6.0–8.0] |
| pair-expanded | platt | 0.868 [0.857–0.875] | 0.150 [0.136–0.159] | 0.980 [0.980–0.980] | 0.171 [0.125–0.220] | 0.509 [0.479–0.529] | 7.6 [7.0–8.0] |
| listwise | platt | 0.623 [0.500–1.000] (19/20) | 0.035 [0.000–0.045] | 0.981 [0.961–1.000] | 0.331 [0.149–0.505] | 0.100 [0.025–0.224] (19/20) | 2.5 [0.0–4.0] |
| ensemble | platt | 0.874 [0.857–0.875] | 0.158 [0.136–0.159] | 0.980 [0.980–0.980] | 0.172 [0.161–0.208] | 0.527 [0.479–0.529] | 8.0 [7.0–8.0] |
| decomposed | platt | 0.828 [0.778–0.900] | 0.190 [0.159–0.227] | 0.966 [0.961–0.980] | 0.209 [0.158–0.255] | 0.524 [0.450–0.606] | 10.1 [8.0–12.0] |
| relation-card | platt | 0.853 [0.750–0.875] | 0.140 [0.114–0.159] | 0.979 [0.961–0.980] | 0.186 [0.153–0.224] | 0.479 [0.400–0.529] | 7.2 [6.0–8.0] |
| pair-rich | platt | 0.827 [0.750–0.900] | 0.167 [0.136–0.204] | 0.970 [0.961–0.980] | 0.166 [0.132–0.247] | 0.498 [0.400–0.606] | 8.9 [7.0–11.0] |
| prompt-ensemble | platt | 0.868 [0.833–0.875] | 0.151 [0.114–0.159] | 0.980 [0.980–0.980] | 0.161 [0.138–0.204] | 0.511 [0.418–0.529] | 7.7 [6.0–8.0] |
| self-consistency | platt | 0.873 [0.857–0.875] | 0.157 [0.136–0.159] | 0.980 [0.980–0.980] | 0.164 [0.150–0.212] | 0.524 [0.479–0.529] | 7.9 [7.0–8.0] |
| pair-balanced | isotonic | 0.787 [0.700–0.818] | 0.177 [0.136–0.204] | 0.959 [0.941–0.961] | 0.193 [0.109–0.302] | 0.478 [0.393–0.530] | 9.9 [8.0–11.0] |
| pair-lean | isotonic | 0.681 [0.636–0.778] | 0.153 [0.136–0.159] | 0.937 [0.922–0.961] | 0.287 [0.204–0.348] | 0.374 [0.345–0.450] | 9.9 [8.0–11.0] |
| pair-expanded | isotonic | 0.709 [0.667–0.727] | 0.167 [0.136–0.182] | 0.941 [0.941–0.941] | 0.233 [0.149–0.307] | 0.408 [0.345–0.436] | 10.3 [9.0–11.0] |
| listwise | isotonic | 0.583 [0.500–0.750] | 0.049 [0.023–0.068] | 0.970 [0.961–0.980] | 0.374 [0.200–0.600] | 0.128 [0.025–0.249] | 3.7 [2.0–5.0] |
| ensemble | isotonic | 0.768 [0.700–0.800] | 0.168 [0.136–0.182] | 0.956 [0.941–0.961] | 0.229 [0.153–0.309] | 0.453 [0.393–0.493] | 9.7 [8.0–11.0] |
| decomposed | isotonic | 0.795 [0.778–0.818] | 0.177 [0.159–0.204] | 0.961 [0.961–0.961] | 0.191 [0.153–0.265] | 0.484 [0.450–0.530] | 9.8 [9.0–11.0] |
| relation-card | isotonic | 0.788 [0.727–0.818] | 0.177 [0.159–0.204] | 0.959 [0.941–0.961] | 0.186 [0.109–0.273] | 0.478 [0.436–0.530] | 9.9 [9.0–12.0] |
| pair-rich | isotonic | 0.722 [0.636–0.833] | 0.184 [0.159–0.227] | 0.939 [0.922–0.961] | 0.240 [0.144–0.299] | 0.434 [0.350–0.562] | 11.2 [10.0–13.0] |
| prompt-ensemble | isotonic | 0.766 [0.667–0.800] | 0.180 [0.159–0.182] | 0.952 [0.922–0.961] | 0.246 [0.175–0.318] | 0.464 [0.391–0.493] | 10.3 [9.0–12.0] |
| self-consistency | isotonic | 0.801 [0.800–0.818] | 0.183 [0.182–0.204] | 0.961 [0.961–0.961] | 0.188 [0.132–0.260] | 0.495 [0.493–0.530] | 10.1 [10.0–11.0] |
| pair-balanced | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-lean | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-expanded | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| listwise | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| ensemble | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| decomposed | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| relation-card | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-rich | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| prompt-ensemble | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| self-consistency | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |

</details>

### all · exact

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 0.855 [0.786–0.923] | 0.252 [0.229–0.292] | 0.960 [0.941–0.980] | 0.154 [0.127–0.204] | 0.614 [0.534–0.684] | 14.2 [13.0–16.0] |
| pair-lean | raw | 0.771 [0.692–0.900] | 0.184 [0.167–0.208] | 0.948 [0.922–0.980] | 0.162 [0.131–0.222] | 0.488 [0.427–0.606] | 11.5 [10.0–13.0] |
| pair-expanded | raw | 0.800 [0.769–0.846] | 0.242 [0.208–0.292] | 0.943 [0.941–0.961] | 0.128 [0.081–0.154] | 0.554 [0.505–0.604] | 14.5 [12.0–17.0] |
| listwise | raw | 0.722 [0.500–0.833] | 0.067 [0.042–0.104] | 0.976 [0.961–0.980] | 0.262 [0.098–0.372] | 0.252 [0.098–0.418] | 4.4 [3.0–6.0] |
| ensemble | raw | 0.802 [0.700–0.889] | 0.177 [0.146–0.208] | 0.959 [0.941–0.980] | 0.157 [0.135–0.181] | 0.506 [0.393–0.571] | 10.6 [9.0–12.0] |
| decomposed | raw | 0.856 [0.778–0.917] | 0.193 [0.146–0.229] | 0.970 [0.961–0.980] | 0.171 [0.146–0.219] | 0.570 [0.450–0.661] | 10.8 [9.0–12.0] |
| relation-card | raw | 0.000 [0.000–0.000] | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | 0.162 [0.115–0.254] | 0.000 [0.000–0.000] | 2.0 [2.0–2.0] |
| pair-rich | raw | 0.824 [0.800–0.842] | 0.295 [0.250–0.333] | 0.941 [0.941–0.941] | 0.146 [0.100–0.199] | 0.606 [0.560–0.640] | 17.1 [15.0–19.0] |
| prompt-ensemble | raw | 1.000 [1.000–1.000] | 0.083 [0.083–0.083] | 1.000 [1.000–1.000] | 0.250 [0.225–0.309] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| self-consistency | raw | 0.847 [0.833–0.857] | 0.230 [0.208–0.250] | 0.961 [0.961–0.961] | 0.155 [0.136–0.183] | 0.591 [0.562–0.615] | 13.1 [12.0–14.0] |
| decomposed | learned | 0.706 [0.600–0.778] | 0.104 [0.062–0.146] | 0.979 [0.961–0.980] | 0.150 [0.120–0.182] | 0.334 [0.189–0.450] | 7.0 [5.0–10.0] |

<details>
<summary>Calibration policies</summary>

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | platt | 0.798 [0.750–0.800] | 0.082 [0.062–0.083] | 0.980 [0.980–0.980] | 0.230 [0.138–0.334] | 0.338 [0.249–0.343] | 5.0 [4.0–5.0] |
| pair-lean | platt | 0.800 [0.800–0.800] | 0.083 [0.083–0.083] | 0.980 [0.980–0.980] | 0.199 [0.150–0.314] | 0.343 [0.343–0.343] | 5.0 [5.0–5.0] |
| pair-expanded | platt | 0.736 [0.600–0.800] | 0.066 [0.062–0.083] | 0.977 [0.961–0.980] | 0.220 [0.148–0.318] | 0.253 [0.189–0.343] | 4.3 [4.0–6.0] |
| listwise | platt | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| ensemble | platt | 0.800 [0.800–0.800] | 0.083 [0.083–0.083] | 0.980 [0.980–0.980] | 0.182 [0.137–0.256] | 0.343 [0.343–0.343] | 5.0 [5.0–5.0] |
| decomposed | platt | 0.723 [0.667–0.750] | 0.110 [0.083–0.125] | 0.961 [0.961–0.961] | 0.243 [0.193–0.302] | 0.357 [0.271–0.400] | 7.3 [6.0–8.0] |
| relation-card | platt | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-rich | platt | 0.664 [0.600–0.800] | 0.067 [0.062–0.083] | 0.968 [0.961–0.980] | 0.256 [0.162–0.330] | 0.228 [0.189–0.343] | 4.8 [4.0–6.0] |
| prompt-ensemble | platt | 0.800 [0.800–0.800] | 0.083 [0.083–0.083] | 0.980 [0.980–0.980] | 0.222 [0.142–0.346] | 0.343 [0.343–0.343] | 5.0 [5.0–5.0] |
| self-consistency | platt | 0.800 [0.800–0.800] | 0.083 [0.083–0.083] | 0.980 [0.980–0.980] | 0.195 [0.144–0.256] | 0.343 [0.343–0.343] | 5.0 [5.0–5.0] |
| pair-balanced | isotonic | 0.759 [0.600–0.857] | 0.133 [0.062–0.167] | 0.964 [0.961–0.980] | 0.222 [0.103–0.296] | 0.417 [0.189–0.493] | 8.4 [5.0–10.0] |
| pair-lean | isotonic | 0.686 [0.600–0.833] | 0.095 [0.062–0.125] | 0.959 [0.941–0.980] | 0.279 [0.198–0.343] | 0.305 [0.189–0.418] | 6.7 [5.0–9.0] |
| pair-expanded | isotonic | 0.645 [0.500–0.800] | 0.093 [0.062–0.146] | 0.952 [0.941–0.980] | 0.237 [0.162–0.313] | 0.279 [0.153–0.400] | 6.9 [5.0–10.0] |
| listwise | isotonic | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| ensemble | isotonic | 0.718 [0.625–0.800] | 0.103 [0.083–0.146] | 0.966 [0.941–0.980] | 0.202 [0.103–0.287] | 0.338 [0.271–0.450] | 7.0 [5.0–10.0] |
| decomposed | isotonic | 0.753 [0.750–0.778] | 0.127 [0.125–0.146] | 0.961 [0.961–0.961] | 0.218 [0.131–0.303] | 0.405 [0.400–0.450] | 8.1 [8.0–9.0] |
| relation-card | isotonic | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-rich | isotonic | 0.673 [0.571–0.778] | 0.124 [0.083–0.167] | 0.944 [0.941–0.961] | 0.238 [0.178–0.310] | 0.346 [0.225–0.450] | 8.8 [7.0–11.0] |
| prompt-ensemble | isotonic | 0.747 [0.625–0.800] | 0.143 [0.104–0.167] | 0.961 [0.961–0.961] | 0.195 [0.092–0.287] | 0.424 [0.289–0.493] | 9.2 [8.0–10.0] |
| self-consistency | isotonic | 0.778 [0.750–0.800] | 0.146 [0.125–0.167] | 0.961 [0.961–0.961] | 0.208 [0.152–0.281] | 0.450 [0.400–0.493] | 9.0 [8.0–10.0] |
| pair-balanced | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-lean | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-expanded | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| listwise | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| ensemble | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| decomposed | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| relation-card | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| pair-rich | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| prompt-ensemble | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |
| self-consistency | conformal | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | — | — | 0.0 [0.0–0.0] |

</details>

<details>
<summary>id-free metrics</summary>

### id-free · work

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 0.854 [0.800–0.875] | 0.544 [0.500–0.583] | 0.927 [0.889–0.933] | 0.163 [0.133–0.212] | 0.678 [0.625–0.708] | 22.9 [22.0–25.0] |
| pair-lean | raw | 0.818 [0.792–0.864] | 0.500 [0.472–0.528] | 0.911 [0.889–0.933] | 0.167 [0.132–0.192] | 0.631 [0.611–0.684] | 22.0 [21.0–24.0] |
| pair-expanded | raw | 0.810 [0.786–0.821] | 0.597 [0.556–0.639] | 0.888 [0.867–0.889] | 0.154 [0.113–0.233] | 0.642 [0.620–0.660] | 26.6 [25.0–28.0] |
| listwise | raw | 0.839 [0.800–0.846] | 0.585 [0.556–0.611] | 0.910 [0.889–0.911] | 0.050 [0.022–0.102] | 0.669 [0.625–0.682] | 25.1 [24.0–26.0] |
| ensemble | raw | 0.839 [0.826–0.864] | 0.535 [0.528–0.556] | 0.918 [0.911–0.933] | 0.160 [0.129–0.216] | 0.660 [0.645–0.684] | 22.9 [22.0–24.0] |
| decomposed | raw | 0.867 [0.857–0.875] | 0.544 [0.500–0.583] | 0.933 [0.933–0.933] | 0.155 [0.124–0.194] | 0.691 [0.671–0.708] | 22.6 [21.0–24.0] |
| relation-card | raw | 0.865 [0.857–0.875] | 0.533 [0.500–0.583] | 0.933 [0.933–0.933] | 0.155 [0.116–0.197] | 0.686 [0.671–0.708] | 22.2 [21.0–24.0] |
| pair-rich | raw | 0.814 [0.786–0.846] | 0.619 [0.556–0.667] | 0.887 [0.867–0.911] | 0.136 [0.105–0.172] | 0.650 [0.620–0.682] | 27.4 [25.0–29.0] |
| prompt-ensemble | raw | 0.848 [0.833–0.850] | 0.464 [0.417–0.472] | 0.933 [0.933–0.933] | 0.196 [0.172–0.237] | 0.651 [0.623–0.656] | 19.7 [18.0–20.0] |
| self-consistency | raw | 0.864 [0.857–0.870] | 0.532 [0.500–0.556] | 0.933 [0.933–0.933] | 0.140 [0.114–0.171] | 0.686 [0.671–0.696] | 22.1 [21.0–23.0] |
| decomposed | learned | 0.822 [0.750–0.900] | 0.268 [0.250–0.306] | 0.953 [0.933–0.978] | 0.195 [0.122–0.264] | 0.545 [0.473–0.606] | 11.8 [10.0–13.0] |

### id-free · exact

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 0.797 [0.700–0.889] | 0.203 [0.175–0.250] | 0.954 [0.933–0.978] | 0.209 [0.187–0.236] | 0.493 [0.393–0.571] | 10.2 [9.0–12.0] |
| pair-lean | raw | 0.698 [0.625–0.833] | 0.119 [0.100–0.150] | 0.954 [0.933–0.978] | 0.202 [0.180–0.271] | 0.321 [0.271–0.418] | 6.8 [6.0–8.0] |
| pair-expanded | raw | 0.722 [0.667–0.778] | 0.190 [0.150–0.250] | 0.936 [0.933–0.956] | 0.179 [0.120–0.210] | 0.422 [0.345–0.505] | 10.5 [8.0–13.0] |
| listwise | raw | 0.729 [0.500–0.833] | 0.080 [0.050–0.125] | 0.974 [0.956–0.978] | 0.255 [0.098–0.400] | 0.255 [0.098–0.418] | 4.3 [3.0–6.0] |
| ensemble | raw | 0.681 [0.500–0.800] | 0.113 [0.075–0.150] | 0.953 [0.933–0.978] | 0.213 [0.183–0.240] | 0.301 [0.153–0.400] | 6.6 [5.0–8.0] |
| decomposed | raw | 0.770 [0.600–0.875] | 0.131 [0.075–0.175] | 0.966 [0.956–0.978] | 0.234 [0.209–0.276] | 0.388 [0.189–0.529] | 6.8 [5.0–8.0] |
| relation-card | raw | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | 0.146 [0.075–0.218] | — | 0.0 [0.0–0.0] |
| pair-rich | raw | 0.770 [0.727–0.800] | 0.254 [0.200–0.300] | 0.933 [0.933–0.933] | 0.190 [0.153–0.243] | 0.507 [0.436–0.560] | 13.2 [11.0–15.0] |
| prompt-ensemble | raw | — | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | 0.305 [0.278–0.359] | — | 0.0 [0.0–0.0] |
| self-consistency | raw | 0.778 [0.750–0.800] | 0.176 [0.150–0.200] | 0.956 [0.956–0.956] | 0.207 [0.191–0.236] | 0.452 [0.400–0.493] | 9.1 [8.0–10.0] |
| decomposed | learned | 0.675 [0.600–0.750] | 0.107 [0.075–0.150] | 0.977 [0.956–0.978] | 0.180 [0.151–0.202] | 0.288 [0.189–0.400] | 6.3 [5.0–9.0] |

</details>

<details>
<summary>id-bearing metrics</summary>

### id-bearing · work

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 0.493 [0.333–0.667] | 0.275 [0.125–0.375] | 0.633 [0.500–0.833] | 0.380 [0.310–0.500] | 0.112 [0.017–0.189] | 4.4 [2.0–6.0] |
| pair-lean | raw | 0.490 [0.400–0.600] | 0.344 [0.250–0.375] | 0.525 [0.500–0.667] | 0.389 [0.345–0.467] | 0.139 [0.076–0.189] | 5.6 [4.0–6.0] |
| pair-expanded | raw | 0.681 [0.400–1.000] | 0.325 [0.250–0.375] | 0.750 [0.500–1.000] | 0.385 [0.323–0.487] | 0.191 [0.076–0.368] | 4.1 [2.0–6.0] |
| listwise | raw | 0.225 [0.000–0.250] | 0.113 [0.000–0.125] | 0.500 [0.500–0.500] | 0.562 [0.518–0.810] | 0.011 [0.000–0.013] | 3.9 [3.0–4.0] |
| ensemble | raw | 0.522 [0.400–0.750] | 0.369 [0.250–0.375] | 0.542 [0.500–0.833] | 0.347 [0.314–0.413] | 0.159 [0.076–0.249] | 5.7 [4.0–6.0] |
| decomposed | raw | 0.456 [0.000–1.000] | 0.250 [0.000–0.375] | 0.658 [0.500–1.000] | 0.377 [0.297–0.502] | 0.121 [0.000–0.368] | 4.0 [2.0–6.0] |
| relation-card | raw | 0.691 [0.333–1.000] | 0.269 [0.125–0.375] | 0.825 [0.500–1.000] | 0.352 [0.269–0.460] | 0.169 [0.017–0.368] | 3.2 [1.0–5.0] |
| pair-rich | raw | 0.713 [0.500–1.000] | 0.275 [0.125–0.375] | 0.850 [0.667–1.000] | 0.402 [0.310–0.554] | 0.167 [0.025–0.368] | 3.1 [1.0–5.0] |
| prompt-ensemble | raw | 1.000 [1.000–1.000] (19/20) | 0.250 [0.000–0.375] | 1.000 [1.000–1.000] | 0.305 [0.254–0.371] | 0.234 [0.050–0.368] (19/20) | 2.0 [0.0–3.0] |
| self-consistency | raw | 0.502 [0.250–0.600] | 0.294 [0.125–0.375] | 0.617 [0.500–0.667] | 0.324 [0.300–0.435] | 0.122 [0.013–0.189] | 4.7 [4.0–6.0] |
| decomposed | learned | 1.000 [1.000–1.000] | 0.369 [0.250–0.375] | 1.000 [1.000–1.000] | 0.296 [0.281–0.311] | 0.361 [0.224–0.368] | 3.0 [2.0–3.0] |

### id-bearing · exact

| Arm | Policy | Precision | Recall | Abstention accuracy | ECE | Lower 95% | Accepted n |
| --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.187 [0.176–0.263] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| pair-lean | raw | 0.880 [0.800–1.000] | 0.512 [0.500–0.625] | 0.900 [0.833–1.000] | 0.259 [0.216–0.300] | 0.402 [0.343–0.549] | 4.7 [4.0–5.0] |
| pair-expanded | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.180 [0.157–0.196] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| listwise | raw | 0.000 [0.000–0.000] (1/20) | 0.000 [0.000–0.000] | 0.992 [0.833–1.000] | 0.650 [0.620–0.700] (6/20) | 0.000 [0.000–0.000] (1/20) | 0.1 [0.0–1.0] |
| ensemble | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.192 [0.187–0.198] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| decomposed | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.181 [0.171–0.195] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| relation-card | raw | 0.000 [0.000–0.000] | 0.000 [0.000–0.000] | 1.000 [1.000–1.000] | 0.470 [0.364–0.547] | 0.000 [0.000–0.000] | 2.0 [2.0–2.0] |
| pair-rich | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.185 [0.159–0.267] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| prompt-ensemble | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.200 [0.138–0.225] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| self-consistency | raw | 1.000 [1.000–1.000] | 0.500 [0.500–0.500] | 1.000 [1.000–1.000] | 0.179 [0.173–0.185] | 0.473 [0.473–0.473] | 4.0 [4.0–4.0] |
| decomposed | learned | 1.000 [1.000–1.000] (14/20) | 0.087 [0.000–0.125] | 1.000 [1.000–1.000] | 0.364 [0.347–0.384] | 0.050 [0.050–0.050] (14/20) | 0.7 [0.0–1.0] |

</details>

<details>
<summary>Raw reliability bins (all focals)</summary>

**Work**

| Arm | 0-0.1 | 0.1-0.2 | 0.2-0.3 | 0.3-0.4 | 0.4-0.5 | 0.5-0.6 | 0.6-0.7 | 0.7-0.8 | 0.8-0.9 | 0.9-1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | 0.06/0.45 (95) | 0.14/0.34 (73) | 0.21/0.00 (16) | 0.34/1.00 (21) | 0.46/0.60 (20) | 0.55/0.41 (73) | 0.64/0.54 (128) | 0.74/0.51 (99) | 0.85/0.85 (180) | 0.94/0.87 (268) |
| pair-lean | 0.05/0.33 (91) | 0.12/0.31 (104) | 0.27/1.00 (16) | 0.34/1.00 (9) | 0.45/0.84 (25) | 0.55/0.58 (79) | 0.64/0.57 (108) | 0.74/0.39 (92) | 0.85/0.81 (219) | 0.94/0.83 (241) |
| pair-expanded | 0.06/0.86 (22) | 0.14/0.32 (75) | 0.25/0.20 (44) | 0.34/0.61 (46) | 0.44/0.48 (29) | 0.55/0.57 (67) | 0.65/0.53 (106) | 0.74/0.66 (149) | 0.86/0.79 (180) | 0.93/0.85 (284) |
| listwise | — | — | — | 0.39/1.00 (1) | 0.43/1.00 (14) | 0.50/1.00 (1) | 0.67/1.00 (3) | 0.76/0.50 (109) | 0.85/0.74 (238) | 0.93/0.89 (233) |
| ensemble | 0.07/0.49 (57) | 0.14/0.19 (134) | 0.24/1.00 (21) | 0.33/1.00 (39) | 0.47/0.86 (14) | 0.54/0.53 (90) | 0.66/0.54 (102) | 0.74/0.50 (139) | 0.85/0.87 (157) | 0.93/0.86 (277) |
| decomposed | 0.06/0.33 (85) | 0.14/0.36 (95) | 0.27/0.75 (4) | 0.33/0.90 (20) | 0.46/0.44 (36) | 0.54/0.39 (61) | 0.65/0.54 (130) | 0.74/0.66 (115) | 0.85/0.84 (156) | 0.93/0.86 (262) |
| relation-card | 0.06/0.34 (96) | 0.14/0.39 (82) | 0.22/0.17 (12) | 0.34/1.00 (20) | 0.45/0.39 (41) | 0.56/0.47 (72) | 0.65/0.46 (140) | 0.74/0.75 (87) | 0.85/0.86 (163) | 0.94/0.86 (258) |
| pair-rich | 0.05/0.86 (22) | 0.15/0.25 (85) | 0.23/0.22 (40) | 0.35/0.65 (37) | 0.43/0.46 (35) | 0.55/0.34 (44) | 0.65/0.51 (121) | 0.74/0.74 (152) | 0.86/0.79 (187) | 0.93/0.85 (271) |
| prompt-ensemble | 0.07/0.43 (90) | 0.14/0.29 (119) | 0.26/1.00 (25) | 0.34/0.96 (26) | 0.44/0.66 (85) | 0.56/0.37 (120) | 0.64/0.58 (128) | 0.76/0.86 (138) | 0.85/0.90 (201) | 0.94/0.79 (95) |
| self-consistency | 0.06/0.33 (139) | 0.16/0.26 (81) | — | 0.33/1.00 (20) | 0.47/0.71 (24) | 0.55/0.37 (94) | 0.65/0.62 (125) | 0.73/0.51 (93) | 0.85/0.84 (188) | 0.94/0.88 (255) |

**Exact**

| Arm | 0-0.1 | 0.1-0.2 | 0.2-0.3 | 0.3-0.4 | 0.4-0.5 | 0.5-0.6 | 0.6-0.7 | 0.7-0.8 | 0.8-0.9 | 0.9-1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pair-balanced | 0.05/0.22 (215) | 0.13/0.37 (86) | 0.25/0.45 (110) | 0.33/0.55 (100) | 0.46/0.56 (54) | 0.54/0.55 (211) | 0.65/0.81 (165) | 0.73/0.85 (143) | 0.86/0.87 (52) | 0.92/0.85 (88) |
| pair-lean | 0.05/0.21 (215) | 0.14/0.52 (93) | 0.25/0.26 (139) | 0.35/0.67 (72) | 0.45/0.51 (95) | 0.54/0.53 (169) | 0.64/0.84 (209) | 0.72/0.65 (95) | 0.84/0.96 (81) | 0.92/0.69 (54) |
| pair-expanded | 0.06/0.28 (140) | 0.16/0.31 (84) | 0.25/0.34 (132) | 0.34/0.42 (142) | 0.45/0.56 (94) | 0.55/0.62 (233) | 0.64/0.84 (176) | 0.73/0.76 (147) | 0.86/0.78 (92) | 0.91/0.96 (51) |
| listwise | — | — | — | 0.36/1.00 (5) | — | — | — | 0.74/0.85 (53) | 0.82/0.54 (35) | — |
| ensemble | 0.06/0.23 (174) | 0.14/0.28 (151) | 0.25/0.58 (180) | 0.36/0.40 (82) | 0.45/0.45 (64) | 0.54/0.63 (218) | 0.66/0.82 (216) | 0.73/0.69 (72) | 0.87/0.87 (107) | 0.92/0.82 (33) |
| decomposed | 0.05/0.24 (200) | 0.14/0.36 (107) | 0.25/0.57 (111) | 0.33/0.49 (73) | 0.46/0.51 (121) | 0.54/0.73 (195) | 0.64/0.74 (176) | 0.72/0.86 (80) | 0.85/0.74 (76) | 0.93/1.00 (60) |
| relation-card | — | — | 0.27/0.05 (19) | 0.34/0.31 (193) | 0.45/0.53 (227) | 0.52/0.54 (71) | 0.61/1.00 (1) | — | 0.86/0.00 (34) | 0.90/0.00 (6) |
| pair-rich | 0.06/0.29 (137) | 0.16/0.36 (87) | 0.25/0.29 (119) | 0.35/0.45 (155) | 0.45/0.60 (105) | 0.55/0.55 (231) | 0.64/0.89 (116) | 0.73/0.87 (169) | 0.85/0.70 (125) | 0.91/1.00 (49) |
| prompt-ensemble | 0.05/0.21 (284) | 0.15/0.55 (186) | 0.26/0.41 (117) | 0.34/0.45 (217) | 0.44/0.85 (241) | 0.54/0.91 (126) | 0.64/0.50 (40) | 0.78/1.00 (5) | 0.86/1.00 (41) | 0.93/1.00 (34) |
| self-consistency | 0.05/0.24 (261) | 0.14/0.25 (89) | 0.26/0.50 (139) | 0.35/0.55 (84) | 0.48/0.55 (115) | 0.54/0.60 (172) | 0.65/0.85 (141) | 0.72/0.84 (122) | 0.86/0.75 (81) | 0.92/1.00 (58) |

Each cell: mean predicted / observed positive (repeated predictions in bin). These are descriptive, support-weighted summaries, not independent labels. ECE above is averaged across repeats.

</details>

### Repeat cost and latency

| Arm | Requests / repeat | Gross USD / focal | Focal p95 (ms) | Cache hits across repeats | Failed focals across repeats |
| --- | --- | --- | --- | --- | --- |
| pair-balanced | 62 [61–62] | 0.000032 [0.000032–0.000032] | 155.3 [141.2–171.7] | 185 | 0 |
| pair-lean | 62 [62–62] | 0.000030 [0.000030–0.000030] | 155.9 [142.0–169.5] | 187 | 0 |
| pair-expanded | 62 [62–62] | 0.000033 [0.000033–0.000033] | 159.6 [136.9–175.5] | 186 | 0 |
| listwise | 62 [62–62] | 0.000033 [0.000033–0.000033] | 159.9 [145.9–184.3] | 186 | 0 |
| ensemble | 186 [186–186] | 0.000095 [0.000095–0.000095] | 395.2 [2.0–501.3] (mixed cache) | 591 | 0 |
| decomposed | 62 [62–62] | 0.000076 [0.000076–0.000076] | 175.5 [159.5–193.2] | 186 | 0 |
| relation-card | 62 [62–62] | 0.000043 [0.000043–0.000043] | 162.5 [140.5–191.9] | 186 | 0 |
| pair-rich | 62 [62–62] | 0.000034 [0.000034–0.000034] | 158.9 [146.0–171.5] | 186 | 0 |
| prompt-ensemble | 186 [186–186] | 0.000103 [0.000103–0.000103] | 401.6 [2.0–503.6] (mixed cache) | 590 | 0 |
| self-consistency | 310 [310–310] | 0.000161 [0.000161–0.000162] | 795.3 [750.9–841.0] | 930 | 0 |

Gross cost includes any cache hits; focal p95 is measured wall time including candidate preparation and sequential ensemble calls under six-focal concurrency. Where available, the p95 column averages only repeats with zero cache hits; the first three repeat IDs reused prior responses. For the two cross-view ensembles every repeat had some cache hits, so the p95 shown is all-repeat mixed-cache wall time, not directly comparable to fresh runs. It is not production latency. Failures are never credited as abstentions.

- L1/dev, head `097bf059b`: 18,906 fresh requests; $1.01038325 fresh, $1.21068331 cumulative of $1.50. Run JSON SHA-256 `6dc6068bd1ed502edae09591956ad26a186b34c62a173d59d49a006d24ee71f8`.

On the original measurement checkout, replay with `bun bench/linking/approaches/judge/dev-run.ts L1 cache 20` from `packages/ledger` and the preserved cache. The replay made zero paid calls and matched all metrics for both recommended shapes. Three other arms (lean, view ensemble and prompt ensemble) differed on repeats 4–20: concurrent identical requests could append different answers under one key in the measured client, and replay keeps only the last answer per key. The tables use original live-run scores, not the replay. Both outputs include per-repeat metrics, reliability bins, all policies, ID and scenario slices, and the 0.90 and 0.97 bars.

The first L1 run spent $0.02224068 (368 fresh requests), and the three-repeat expansion brought cumulative spend to $0.200300058 (3,333 additional requests, $0.178059378). The final receipt includes both. The single slug cache and aggregate receipts are preserved in the workspace; no raw model responses are committed.

### Tier coverage and audit limits

Only L1 was measured with live Jev. At the measured arena revision ([#1275 at `2c06b0eb`](https://github.com/charlietlamb/avazal/pull/1275/commits/2c06b0ebca6c75c0a546eecc25c68fa57b2101a3)) the shared runner did not expose per-focal decisions and counted exact picks toward work. The spike ran its own scorer over the arena's L1 dev loader, as-of views, embedder and capped client. The merged arena ([#1275](https://github.com/charlietlamb/avazal/pull/1275), `d230ee6`) exposes per-focal decisions and separate exact, work, and work-from-exact scores. The runner now uses its run-scoped spend ledger. Its as-of member filtering changed, so the original cache replay is not a shared-runner reproduction.

For comparison, the integration run reported **60.0% exact precision / 75.0% exact recall** for pairwise on the shared scorer **with no acceptance bar**. The spike's **85.5% / 25.2%** for balanced pairwise exact is the repeat mean on the judge-only scorer **at the 0.70 bar**. These are different operating points from different runs; they are not a measured threshold sweep or a contradiction. Neither establishes the launch gate.

The tiered arena ([#1277](https://github.com/charlietlamb/avazal/pull/1277)) adds synthetic L2/L3 dev inputs. The judge-only scoring harness lives outside the evaluated approach so arena isolation keeps the judge blind to labels. From `packages/ledger`, run `bun bench/linking/judge-dev/dev-run.ts L2 dry 1` or use `L3` for the conversation tier. These commands use the fake judge; neither tier is enabled for paid calls or cache replay in this harness. The runner fixes the split to dev and refuses L4.

Both synthetic tiers completed all ten judge shapes in dry mode (747 L2 and 699 L3 focals per shape), with no judge errors, fresh Jev calls, or spend. The L1 shared-arena dry smoke also passed. These runs verify wiring, not judge accuracy.

The comparison and replay use dev only. An earlier whole-package verification command unintentionally executed existing confirm fixture tests; no confirm labels or outcomes were inspected or used. Verification is scoped to judge tests, the arena isolation test, and ledger typecheck, plus dev-only dry runs.

## Verdict and integration

Carry forward **rich pairwise for work**: the highest raw work recall and lower ECE than balanced. The prompt ensemble is a higher-precision alternative but gives up work recall and costs roughly three times as much. Keep **balanced pairwise for exact** as the precision-first choice: rich gives greater exact recall but lower precision, decomposed gives nearly identical exact precision at lower recall and higher cost, and the prompt ensemble makes only four exact suggestions per repeat despite perfect observed precision. Neither choice wins every slice; in particular the ID-bearing slice has only 12 focals.

Import `workJudge` and `exactJudge` from [the judge approach module](../../../packages/ledger/bench/linking/approaches/judge/index.ts). They implement the arena contract, pin their evidence shapes and return only their own level, with raw confidences and no acceptance threshold. The existing default approach still supports `JUDGE_VARIANT` for comparisons (default: balanced pairwise). Selection discards ineligible decisions, keeps one winner per bucket (or per eligible target for multi-link exact sources), and abstains on ties.

Do not adopt the learned combiner or fitted thresholds. Decomposition plus learning traded work recall for higher precision and made exact worse. Platt and isotonic did not reliably improve accuracy or ECE on comparable support; no eligible rule/fold had enough calibration orgs for a nontrivial 95% conformal quantile, so conformal abstained on every focal. Collect more labelled dev orgs and producers before choosing calibrators. In the next dev comparison, hold candidate membership fixed, permute listwise order, and measure selection flips and the precision, recall, and coverage cost of abstaining on disagreement. Separately compare compact source-tagged quotes with timeline and neighborhood context, retaining contradictory and sibling-specific evidence. Report shortlist misses separately from judge misses, and show accepted coverage alongside ECE so a narrower accepted set does not look like a better judge by itself. The repeat ranges measure sensitivity to Jev calls on the same labels, not independent label support. No tested rule clears the held-out gate; nothing auto-accepts at launch.
