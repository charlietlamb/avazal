# Trigger sensitivity calibration

**Status: unscored: no model keys.** `TYPESAFE_API_KEY` (Jev) is not set in this sandbox or in Infisical `dev:/e2e`, so the sweep has not been run against the model. The thresholds below are the conservative choice the method falls back to when the eval set cannot support a target, which is every level today. Run it with:

```bash
cd packages/ai && bun run eval --suite ambient
```

That writes `reports/<date>-ambient.md` with a **Trigger sensitivity** section: one precision gate and one recall line per level, then the sweep table per question and level.

## Questions swept

A trigger condition only fires on two AI-judged questions; `where` and `from` are deterministic and do not depend on the level.

- `message_type`, one question per type (`bug`, `question`, `request`, `feature_request`, `other`), scored from the stored per-type probabilities, not the collapsed label.
- `about`, the per-topic answer, pooled across topics.

## Eval set

`packages/ai/evals/ambient/cases.json`, 86 cases.

| Question | Labelled positives | Labelled negatives |
|---|---|---|
| message_type = bug | 19 | 60 |
| message_type = question | 13 | 66 |
| message_type = request | 14 | 65 |
| message_type = feature_request | 8 | 71 |
| message_type = other | 25 | 54 |
| about topic (3 topics, 24 cases) | 11 | 45 |

The 24 topic-labelled cases are new in this change: `payments or billing` (6 positive), `data export` (3), `sign-in or authentication` (2). Only unambiguous cases were labelled; borderline ones (trial extensions, plan questions, a leaked Stripe key) were left unlabelled rather than guessed.

## Method

For each question and level the sweep tries every bar from 0.50 to 0.99 and picks the lowest bar at which precision meets the level's target and stays at or above it for every higher bar (so a lucky dip cannot be chosen). Targets: strict 98%, standard 95%, relaxed 90%.

A target is only treated as supported when at least `1 / (1 - target)` cases fire at the chosen bar: 50 for strict, 20 for standard, 10 for relaxed. Below that a single false positive would be invisible in the measured precision, so the policy keeps its conservative bar and the sweep row says `too few positives`.

Even with a perfect model the current set supports at most:

| Question | Max firing cases | strict (50) | standard (20) | relaxed (10) |
|---|---|---|---|---|
| bug | 19 | no | no | yes |
| question | 13 | no | no | yes |
| request | 14 | no | no | yes |
| feature_request | 8 | no | no | no |
| other | 25 | no | yes | yes |
| about topic | 11 | no | no | yes |

Strict is unsupported for every question, standard for all but `other`. The bars therefore stay conservative until the set grows.

## Chosen bars

One table, `TRIGGER_SENSITIVITY` in `packages/schema/src/ambient/policy.ts`. Its schema refuses any bar at or below 0.5 and any level looser than the next one down, so relaxed is the floor.

| Level | Precision target | message_type (each type) | about topic |
|---|---|---|---|
| strict | 98% | 0.97 | 0.98 |
| standard | 95% | 0.90 | 0.95 |
| relaxed | 90% | 0.80 | 0.90 |

Precision and recall on the eval set: unscored (no model keys).

Before this change every trigger used `type 0.6` (below which the label collapsed to `other`) and `about 0.8`. Every level, including relaxed, is stricter than that. A type condition fires on the probability that the condition holds: the probability mass on the types it accepts, capped by one minus the mass on the types it rejects. Because every bar is above 0.5, `type is bug` and `type is not bug` can never both fire, and an unsure message fires neither.

## Gate

The ambient suite fails when any level's pooled precision over all type and topic judgements drops below its target (`strict trigger precision >= 98.0%`, and so on). These bars run the production matcher (`matchesWhen`), so a model, prompt or threshold change that makes a level noisy fails the eval. `packages/ai/tests/ambient/sensitivity-scorecard.test.ts` checks the gate and the sweep without a model.

## Preview for a new topic

`POST /v1/triggers/matches/levels` counts, from stored scores only (no Jev calls), how many of the last 14 days' labelled messages each level would have matched. Topic scores are stored per saved trigger. When the draft's topics differ from the saved trigger's, or the trigger is not saved yet, there is no stored score: those messages count towards no level and are reported as `unscored`, the number that would match at relaxed if the topic held. The match list does the same: an unscored topic never shows as a match.
