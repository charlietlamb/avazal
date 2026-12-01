# Trigger sensitivity calibration

**Status: calibrated against Jev (`jev-1.13.0`) on 2026-12-01.** Strict, standard and relaxed each meet their precision target with 95% confidence when type and topic judgements are pooled, which is what the eval gate checks. Taken alone, strict's topic bar does not: no bar gets its lower bound to 98% (see [Limits](#limits)). Reproduce with:

```bash
INFISICAL_E2E_PATH=/ai bun scripts/cloud/secrets.ts
scripts/e2e/with-secrets.sh ai -- bun run --cwd packages/ai eval --suite ambient
```

That writes `reports/<date>-ambient.md`. Its **Trigger sensitivity** section has one gate and one recall line per level, then the sweep per question and level. The run behind this report is [`2026-12-01-ambient.md`](2026-12-01-ambient.md).

## Result

`TRIGGER_SENSITIVITY` in `packages/schema/src/ambient/policy.ts`. Precision, recall and n come from the final eval run. Each level pools every type and topic judgement it fires on.

| Level | Target | type bar (placeholder) | about bar (placeholder) | Precision (95% CI) | Recall |
|---|---|---|---|---|---|
| strict | 98% | **0.74** (0.97) | **0.97** (0.98) | 99.2% (1156/1165; 98.5–99.6%) | 69.3% (1156/1669) |
| standard | 95% | **0.51** (0.90) | **0.86** (0.95) | 97.5% (1535/1575; 96.6–98.1%) | 92.0% (1535/1669) |
| relaxed | 90% | **0.51** (0.80) | **0.63** (0.90) | 95.2% (1621/1702; 94.1–96.2%) | 97.1% (1621/1669) |

Per question, from the same run:

| Question | Level | Bar | Precision (95% CI) | Recall |
|---|---|---|---|---|
| message_type | strict | 0.74 | 99.1% (859/867; 98.2–99.5%) | 95.3% (859/901) |
| message_type | standard, relaxed | 0.51 | 97.9% (881/900; 96.7–98.6%) | 97.8% (881/901) |
| about topic | strict | 0.97 | 99.7% (297/298; 98.1–99.9%) | 38.7% (297/768) |
| about topic | standard | 0.86 | 96.9% (654/675; 95.3–98.0%) | 85.2% (654/768) |
| about topic | relaxed | 0.63 | 92.3% (740/802; 90.2–93.9%) | 96.4% (740/768) |

### Against the placeholders

Same 970 cases. Placeholder figures are from the first calibration run, calibrated recall from the final run:

| Question | Level | Placeholder bar | Precision | Recall | Calibrated bar | Recall |
|---|---|---|---|---|---|---|
| message_type | strict | 0.97 | 100% (756/756) | 83.9% | 0.74 | 95.3% |
| message_type | standard | 0.90 | 99.4% (821/826) | 91.1% | 0.51 | 97.8% |
| message_type | relaxed | 0.80 | 99.3% (851/857) | 94.5% | 0.51 | 97.8% |
| about topic | strict | 0.98 | 99.3% (147/148) | 19.1% | 0.97 | 38.7% |
| about topic | standard | 0.95 | 98.3% (452/460) | 58.9% | 0.86 | 85.2% |
| about topic | relaxed | 0.90 | 97.1% (606/624) | 78.9% | 0.63 | 96.4% |

The model's type probabilities are sharper than the placeholders assumed, so every type bar comes down. On topics the placeholders were too strict for recall: Jev rarely puts a topic above 0.97, so `about 0.98` fired on a fifth of real matches.

## Method

For each question and level the sweep tries every bar from 0.51 to 0.99. It picks the lowest bar where two things hold: the 95% Wilson lower bound on precision meets the level's target, and the point precision stays at or above the target at every higher bar, so a lucky dip can't be chosen. If no bar qualifies, the sweep reports the bar with the highest lower bound, marked `below target`, and the policy uses that. Jev's probabilities drift a little between runs, so the sweep was run five times and, where runs disagreed, the highest bar any run chose was kept: strict type ranged 0.70–0.74, standard topic 0.85–0.86 and relaxed topic 0.61–0.63. The other bars never moved. The fifth run, at the kept bars, is the one reported here; every bar it chose is at or below the policy's.

The sweep pools the five types into one `message_type` question and all topics into one `about topic` question. The old ~20 cases per type could not support any per-type bar. So a level now has one type bar, and the table's schema is `{ precision, type, about }`.

## Eval set

`packages/ai/evals/ambient/cases.json` (86, unchanged) plus `calibration.json` (884, new), 970 cases in all:

| | Count |
|---|---|
| Type labelled | 901: other 208, request 192, question 184, bug 180, feature_request 137 |
| Topic judgements | 2858: 768 positive, 2090 negative, over 47 topics |
| Type judgements | 4505: one per type per typed case, 901 positive |

The new cases came in twelve slices, each written by its own model-agent author: bugs, questions and requests, feature requests and updates, then nine sets of topics (the original three, engineering, commercial, go-to-market, product, people, product areas, company). Each slice's topics have positives across every type, plus hard negatives that use a topic's words in another sense or only in passing. A second agent then labelled every slice blind, seeing only the text and the topics to judge. Only labels both annotators gave were kept: 822 of 850 type labels (96.7%) and 2802 of 2866 topic labels (97.8%). Disagreements were dropped, never resolved, and no label was edited after the model ran.

## Limits

- **Strict topic is not reliably at 98%.** At 0.97 four of the five runs measured 99.3% with a lower bound of 97.6%; only the final run, with one wrong match in 298, reached 98.1%. In the earlier runs the two wrong matches were "whos paying for lunch friday" for "payments or billing", and "the model training job … crashed" for "training or learning". Real topic matches score at most 0.97, so a stricter bar only loses recall: 0.98 is 147/148 with a lower bound of 96.3%. Proving 98% at the current error rate would take about 1,000 topic positives. The strict level as a whole passes its gate because its type judgements carry it.
- **Standard and relaxed share the type bar 0.51**, the schema floor. On this set the model is right about types often enough that any type it rates above even chance meets 95%. The two levels now differ only on topics.
- **The set is cleaner than real traffic in one way and harder in another.** Only unambiguous labels survive (bug-plus-ask messages carry no type), which flatters precision near the low bars. Hard topic negatives are far more common here than in real channels, which lowers it. About half the topic errors at the standard bar are "payments or billing" firing on pricing or cloud-spend messages. The rest are spread thin, word-sense traps among them ("the building's security guard" for security). Running `--feedback <organizationId>` on labelled production messages is the check.
- **The messages are synthetic,** written by model agents in the style of the original set, not taken from customers.

## Dependants

- `NEAR_MISS_FLOOR` is now 0.5, the same even-chance line that bounds every bar. At 0.6 it sat above the type bars of 0.51, so a strict trigger that would have fired at standard was never reported as a near miss.
- The policy test that kept relaxed at or above the pre-sensitivity thresholds (type 0.6, about 0.8) is gone. Relaxed is now looser than both, by measurement.

## Gate

For each level, the ambient suite pools every type and topic judgement and fails unless the 95% lower bound of precision meets the target (`strict trigger precision: 95% CI low >= 98.0%`, and so on). The bars run the production matcher (`matchesWhen`), so a model, prompt or threshold change that makes a level noisy fails the eval. `packages/ai/tests/ambient/sensitivity-scorecard.test.ts` checks the interval, the gate and the sweep without a model.

## Preview for a new topic

`POST /v1/triggers/matches/levels` counts, from stored scores only (no Jev calls), how many of the last 14 days' labelled messages each level would have matched. Topic scores are stored per saved trigger. A draft whose topics differ from the saved trigger's, or a trigger that isn't saved yet, has no stored topic score. Those messages count towards no level and are reported as `unscored`, the number that would match at relaxed if the topic held. The match list does the same: an unscored topic never shows as a match.
