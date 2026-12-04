# Ledger scenario lab

Scoring found a caption-only Slack → PR proposal. The lab then simulated a person accepting it, which attached the thread and let the close trigger surface the two review asks. The judge did not recover the identifier-free paraphrase: retrieval never sent it a candidate. These are reasons to test suggestions with human review, not to use model scores to auto-join work or block ingestion.

The native-versus-projected chain gap is **not a linker lift**. In the original run native chains passed 3/16 and the projection passed 14/16 in **every** mode. The gap included the projection's grouping rules, deterministic `Fixes …` extraction and human corrections scripted by the lab. The mode-by-mode comparison below isolates the incremental changes; case A now also measures the downstream effect of an actual proposal being available for review.

## What ran

A corpus written independently of the linker supplies the expected outcomes. The full suite ran against **100,000** noisy seed events, including 43,555 in the scenario org. A, C, E, F and H repeated against **1,000,000**, including 448,962 in the same org. At both scales the runner selected 100 older events from native search as background context; only scenario deliveries were linker sources in the comparison (64 at 100k and 38 at 1M). The 1M fixture is a **reads-under-load** test (two link and eight identity dispatches in the scenario replay): it links only the scenario sources with the bounded context shown in the results, not the million seeded events. The separate cost sample is not a throughput benchmark either.

The lab ran against #1217 at `ac2a110`, using its seed and Postgres EventStore. This PR also includes the base update to `a6dd6e7`; the ledger server, seed and schema are unchanged between those base revisions. It sends signed, normalized GitHub/Slack/Linear-shaped events to the loopback webhook and the agent event to the native HTTP log operation. The webhook is an opt-in lab adapter, not a provider parser. Each event is written once and fed to isolated per-mode projections; duplicate delivery is not sent through the linker again. Human link corrections write only to the lab journal. People and their corrections are test setup against the spike's identity table, not a production correction API. Detailed chain, search, person lookup and person timeline call the native HTTP API. Work-grouped timeline and projected chain are lab reads; projected triggers call a disposable Postgres dedupe journal, while the runner separately records the existing native EventStore deploy matcher.

Modes on linker `4a002ae471e0ac1a016402519cb28e03bcba3e0a`: deterministic extraction, extraction plus scoring, then scoring plus either the linker's fake judge or real Jev 1.13.0. Jev runs one candidate group per request and concurrency one. A group can contain related questions, such as choices for one identity. The original lab already used one group per call; this rerun retains that setting and verifies it in the recorded requests. Separate groups are never batched: both auditors' controlled tests saved 24–28% input with batching but found score shifts up to 0.19, threshold flips at 0.5, 0.7 and 0.9, and order effects. Keep independent candidate groups in single calls near thresholds; batch scores are not interchangeable with single-call scores.

Full evidence: [100k JSON](../../packages/ledger/scenarios/results/100k.json), [sampled 1M JSON](../../packages/ledger/scenarios/results/1m-sample.json) and [held-out identity JSON](../../packages/ledger/scenarios/results/identity.json). Each step records its expected and actual values, inputs/events returned by the APIs, timed observations and the producer's decisions. The final per-mode histories record appended link rows with tier, operation and local revision; each delivery also captures active links, member sets, shared touches and lifecycle. Failed expectations are part of the result, not suppressed to make the run succeed.

## Expected versus observed

The score columns count passing checkpoint and page assertions. Chain checks require the expected subjects, exclude named decoys, and fail on a truncated native chain. Search checks apply the same set predicates to the first page and retain its cursor in the result; they don't claim that an excluded subject is absent from all later pages. Person lookups compare exact unordered IDs; person and work-item pages compare exact ordered subjects and continuation flags.

| Fixture | Scenario | deterministic | scoring | fake | jev |
| --- | --- | --- | --- | --- | --- |
| 100k | a-missed-feedback | 8/17 | 15/17 | 15/17 | 15/17 |
| 100k | b-long-running-work | 7/14 | 7/14 | 7/14 | 7/14 |
| 100k | c-shared-deployment | 14/16 | 14/16 | 14/16 | 14/16 |
| 100k | d-decoys | 17/24 | 17/24 | 17/24 | 17/24 |
| 100k | e-paraphrase | 7/10 | 7/10 | 7/10 | 7/10 |
| 100k | f-ambiguous-identity | 20/20 | 20/20 | 20/20 | 20/20 |
| 100k | g-delivery-corrections | 17/18 | 17/18 | 17/18 | 17/18 |
| 100k | h-paging-corrections | 15/18 | 15/18 | 15/18 | 15/18 |
| 1M sample | a-missed-feedback | 8/17 | 15/17 | 15/17 | 15/17 |
| 1M sample | c-shared-deployment | 14/16 | 14/16 | 14/16 | 14/16 |
| 1M sample | e-paraphrase | 7/10 | 7/10 | 7/10 | 7/10 |
| 1M sample | f-ambiguous-identity | 20/20 | 20/20 | 20/20 | 20/20 |
| 1M sample | h-paging-corrections | 15/18 | 15/18 | 15/18 | 15/18 |

The original case A ablation was 14/17 → 15/17 (+1) with scoring: the inferred proposal was the only change because the lab always injected confirmation. The corrected rerun gains one inferred-proposal check and six downstream checks gated on the simulated confirmation. The fake judge and Jev each add zero checks over scoring on both fixtures. The table shows only changed checkpoints.

| Fixture | Scenario | Mode change | Checks gained / lost |
| --- | --- | --- | --- |
| 100k | a-missed-feedback | deterministic → scoring | +7 / −0 |
| 1M sample | a-missed-feedback | deterministic → scoring | +7 / −0 |

- **A — Missed feedback.** Expected the caption to propose Slack → PR, then a confirmed thread/PR/ticket group to expose the two asks after the final commit. Deterministic extraction got PR → ticket only; scoring added the inferred caption link, which remained out of the trusted chain. The confirmation is now conditional on an active inferred proposal for those exact endpoints and relation. No proposal means no confirmation, no close trigger and no attached asks. When scoring proposes the edge and the simulated reviewer confirms it, the projected chain contains all three and the trigger fires once with `move-tax-section` and `prefill-address`, not the earlier bypass ask. Independent native search still finds the address ask even without a work link. Native chains returned only the PR events. The prototype uses an after-last-commit question heuristic, not general ask resolution.
- **B — Long-running work.** Expected PR 107 + ticket + the first Slack thread, growing to seven members (three PRs, two Slack threads, the ticket and an agent run). Early projection had PR 107 + ticket; final projection had six members, missing the warehouse thread, and lacked the expected extracted PR 126 → agent provenance edge. The native chain from the ticket did return the agent but omitted the PRs and Slack threads. Native detailed search matched the agent token and cost payload; person lookup/timeline passed. No trigger fired.
- **C — Shared deployment.** Expected five separate PR/ticket work items, each touched by the release. The projection kept the five pairs separate, and the projected deployment chain traversed the manifest to all five. Native chain reached the five PRs but not their tickets. The projected release trigger fired once; the native matcher did not fire on these asserted manifest refs. The producer's own work-item proposal is not the basis of the passing projection check.
- **D — Decoys and revert.** The original fixture used a same-title, same-number PR in another repo and a passive URL mention. The audit fixture also probes an unrelated queue item with a bare PR number, equal branch names in two repos, a same-repo recycled branch, and a branch-only agent session without repo context. The `reverts` expectation still tests for a traversable, non-grouping reversal, not simply a generic link. At this pin every mode emitted three false-positive edges: two non-grouping mentions from the queue item to both PRs numbered 54 and one grouping child_of from the recycled-branch commit to the original PR. The cross-repo commit and repo-less session probes stayed clean.
- **E — Paraphrase.** Expected an inferred Slack → PR proposal without making it visible in the trusted chain or firing on merge. No mode proposed it and no request reached Jev. The projected PR/ticket group, search and person reads passed; native chain omitted the ticket. No trigger fired; this is evidence for abstention when the edge is absent, not proof that this particular inferred edge was rejected by the trigger.
- **F — Identity.** Expected two different Minas to remain separate, then the human correction to attach Slack only to Support. Native timeline and people lookup test the applied identity correction, not model quality. A separate held-out synthetic evaluation reports positive-pair shortlist recall and judge accuracy on dispatched, labeled pairs. Its decisions do not attach accounts to people in Postgres.
- **G — Out-of-order, duplicate and retraction.** Expected the trusted, confirmed PR/ticket edge to enable the first deployment, not its duplicate or the later delivery after retraction. The projection emitted exactly once, kept that historical fire, preserved an inactive confirmed row, and did not fire after retraction. Native chain reached the deployment and PR but not the human-linked ticket; the native deploy matcher emitted nothing for this lab scope.
- **H — Merge/split while paging.** Expected the old cursor to keep its original work groups, fresh reads to see a single merged item, and a later rejection to restore two groups with the export PR moved. All four grouped pages matched that behavior. The old cursor read local revision 8, a fresh merged page read 9, and a fresh split page read 10. The native chain returned only the ticket at all three checkpoints. This is not proof of production cursor semantics: the runner caches the native pages and separately pins the projection's local revision.

| Fixture | Mode | Native chain | Projected chain |
| --- | --- | --- | --- |
| 100k | deterministic | 3/16 | 12/16 |
| 100k | scoring | 3/16 | 13/16 |
| 100k | fake | 3/16 | 13/16 |
| 100k | jev | 3/16 | 13/16 |
| 1M sample | deterministic | 1/9 | 8/9 |
| 1M sample | scoring | 1/9 | 9/9 |
| 1M sample | fake | 1/9 | 9/9 |
| 1M sample | jev | 1/9 | 9/9 |

## Projection fidelity

This is a disposable lab read model, not the production projection:

- The adapter retains the current producer's `organizationId` and counts invalid assertions against the pinned producer schema. The lab still decodes, normalizes and stores edges against its own looser schema; the diagnostic does not gate lab publication. It does not use producer work items to determine pass/fail. Those outputs and the lab's link journal are recorded separately.
- The lab trusts extracted machine edges classified as grouping relations. PR-number and branch evidence are not intrinsically trustworthy: the earlier linker audit found 70–80% wrong PR-number mentions and roughly 50% branch-join precision in its fixtures. The new D checkpoints expose ambiguous numbers and branches; they do not estimate production error rates.
- A human rejection blocks the exact relation in the lab journal, not all machine relations between the same endpoints. H checks a same-relation correction only. The projection uses its own local revision, not the shared org sequence; H combines cached native pages with projection pages pinned at that revision.
- Close-ask detection is a regex filtered by the last commit; it neither resolves asks semantically nor proves that a pre-commit ask was addressed. Native reads do not consume projected corrections, and the projected trigger journal is not the native trigger contract.

The campaign observed no invalid producer assertions across 218 assertion observations (including repeats across deliveries and modes). This is a compatibility check on emitted rows, not a claim of production fidelity.

This one-org, one-group, serialized campaign is not a retest of the separate concurrent budget reservation or cross-org batching findings.

## Held-out identity

Shortlist recall counts the labeled positive pairs that reached the judge, including those the judge scored incorrectly. Pairwise accuracy counts the judge’s scores of at least 0.5 as matches and includes both positives and decoys. Proposal accuracy uses the linker’s chosen candidate or abstention, including cases where retrieval missed the match. This held-out set is small and is not a production accuracy estimate.

| Judge | Positive shortlist recall | Pairwise accuracy at 0.5 | Top-level proposal accuracy | Unscored pairs |
| --- | --- | --- | --- | --- |
| fake | 3/5 | 8/10 | 2/6 | 0 |
| jev | 3/5 | 4/10 | 2/6 | 0 |

## Timing and Jev usage

| Fixture | Mode | HTTP ingest | Linker | Checkpoint | Timeline page |
| --- | --- | --- | --- | --- | --- |
| 100k | deterministic | 11.9 | 8.7 | 26.7 | 9.0 |
| 100k | scoring | 11.9 | 12.0 | 21.4 | 5.8 |
| 100k | fake | 11.9 | 12.5 | 22.2 | 5.6 |
| 100k | jev | 11.9 | 64.5 | 19.1 | 6.7 |
| 1M sample | deterministic | 12.4 | 7.6 | 304.2 | 7.0 |
| 1M sample | scoring | 12.4 | 11.3 | 121.8 | 7.1 |
| 1M sample | fake | 12.4 | 11.5 | 76.3 | 7.4 |
| 1M sample | jev | 12.4 | 76.3 | 77.9 | 6.9 |

Timings are nearest-rank p95 in ms from single local runs. HTTP ingest includes the replay; link timings cover only created events and include the configured judge; checkpoint and page timings cover their respective probes, not per-query isolated latency. Sample sizes and warmup differ, so the table is not a scale comparison or a production SLO.

| Fixture | Requests | Link | Identity | Input tokens | Output tokens | Input cost |
| --- | --- | --- | --- | --- | --- | --- |
| 100k scenario replay | 16 | 8 | 8 | 9095 | 406 | $0.000381990 |
| 100k background sample | 18 | 18 | 0 | 11001 | 432 | $0.000462042 |
| 1M sample scenario replay | 10 | 2 | 8 | 5116 | 242 | $0.000214872 |
| 1M sample background sample | 20 | 20 | 0 | 12536 | 500 | $0.000526512 |
| Identity holdout | 5 | 0 | 5 | 3101 | 200 | $0.000130242 |

The published run made 69 measured requests (40,849 input tokens and 1,780 output tokens) for $0.001715658 in computed model cost. All three artifacts share one cap; unmetered attempts: 0.

[TypeSafe pricing](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) lists $0.042 per million input tokens, free output, and no failed-request fees. Usage and computed token cost are per actual dispatch, not inferred from the number of link rows. The usage table reports the published rerun, not the earlier campaign. The guard reserves up to 65,536 input tokens before a request, disables transport retries/redirects, and stops dispatch on any ambiguous unmetered attempt; output usage is still recorded. The sample uses no long-context override. Cost estimates exclude non-model infrastructure.

The scenario estimate counts only actual dispatches, including identity. Growing-prefix reruns reuse exact successful Jev requests keyed by organization, model, state and questions; changed candidates, evidence or prompts can still require a call. The 1M replay starts with a cold request cache to compare it independently of the 100k run, but the spend and call caps remain shared. Neither the shortlist nor the request cache proves that distinct prompts yield distinct effective links.

The background estimate selects 128 source events by fixed hash from the latest eligible cohort of 4,096 visible synthetic hot-org rows, using the other 3,968 as context in one retrospective pass. The pinned linker decides which groups qualify for Jev; not every source gets a request. The hot-org raw estimate weights measured scenario and background rates by their respective shares of that org’s fixture. The scenario-like estimate instead assumes every new event comes from the scenario mix. Neither includes the held-out evaluation.

| Fixture | Scenario judge evaluations | Replays reused | Background candidate groups | Background dispatches | Per 1,000 scenario-like events | Per 1,000 hot-org raw events |
| --- | --- | --- | --- | --- | --- | --- |
| 100k | 42 | 26 | 43 | 18 | $0.005968594 | $0.003613164 |
| 1M sample | 15 | 5 | 33 | 20 | $0.005654526 | $0.004113505 |

Estimated model cost per org-month for the hot-org fixture mix, using a 30-day month:

| Raw events per org per day | 100k-based estimate per org-month | 1M-based estimate per org-month |
| --- | --- | --- |
| 5,000 | $0.54 | $0.62 |
| 50,000 | $5.42 | $6.17 |
| 500,000 | $54.20 | $61.70 |

The original 100k replay sent 16 link calls for two distinct inferred links, and the original fixture-mix estimate judged no background. The corrected estimates above are extrapolations from measured dispatches, not the earlier inferred $0.001–0.002/1,000 raw-event estimate. The background samples account for most of the measured raw-event estimate.

The JSON contains per-dispatch records under `metering.attempts` (scenario and identity) and `background.attempts` (background). Replayed decisions are not dispatches and incur no extra tokens.

These are assumption-dependent synthetic estimates, not bounds or billing forecasts. Production cost depends on what is eligible, candidate retrieval, when candidates change, and review policy. Instrument those rates and deduplicate unchanged decisions before extrapolating to real workloads.

### Per-call usage

<details>
<summary>100k — scenario replay</summary>

| Call | Stage | Model | Questions | Input tokens | Output tokens | ms | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | link | jev-1.13.0 | 1 | 596 | 24 | 43 | 0.000025032 |
| 2 | link | jev-1.13.0 | 1 | 611 | 24 | 33 | 0.000025662 |
| 3 | link | jev-1.13.0 | 1 | 606 | 24 | 49 | 0.000025452 |
| 4 | link | jev-1.13.0 | 1 | 643 | 24 | 56 | 0.000027006 |
| 5 | link | jev-1.13.0 | 1 | 629 | 24 | 52 | 0.000026418 |
| 6 | link | jev-1.13.0 | 1 | 687 | 24 | 52 | 0.000028854 |
| 7 | identity | jev-1.13.0 | 1 | 469 | 22 | 52 | 0.000019698 |
| 8 | identity | jev-1.13.0 | 1 | 469 | 22 | 50 | 0.000019698 |
| 9 | identity | jev-1.13.0 | 1 | 469 | 22 | 52 | 0.000019698 |
| 10 | identity | jev-1.13.0 | 1 | 469 | 22 | 50 | 0.000019698 |
| 11 | identity | jev-1.13.0 | 1 | 469 | 22 | 39 | 0.000019698 |
| 12 | identity | jev-1.13.0 | 1 | 469 | 22 | 47 | 0.000019698 |
| 13 | identity | jev-1.13.0 | 1 | 469 | 22 | 56 | 0.000019698 |
| 14 | link | jev-1.13.0 | 1 | 574 | 24 | 53 | 0.000024108 |
| 15 | link | jev-1.13.0 | 2 | 840 | 44 | 36 | 0.000035280 |
| 16 | identity | jev-1.13.0 | 2 | 626 | 40 | 31 | 0.000026292 |

</details>

<details>
<summary>100k — background sample</summary>

| Call | Stage | Model | Questions | Input tokens | Output tokens | ms | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | link | jev-1.13.0 | 1 | 624 | 24 | 55 | 0.000026208 |
| 2 | link | jev-1.13.0 | 1 | 611 | 24 | 51 | 0.000025662 |
| 3 | link | jev-1.13.0 | 1 | 594 | 24 | 58 | 0.000024948 |
| 4 | link | jev-1.13.0 | 1 | 612 | 24 | 53 | 0.000025704 |
| 5 | link | jev-1.13.0 | 1 | 613 | 24 | 51 | 0.000025746 |
| 6 | link | jev-1.13.0 | 1 | 613 | 24 | 62 | 0.000025746 |
| 7 | link | jev-1.13.0 | 1 | 612 | 24 | 36 | 0.000025704 |
| 8 | link | jev-1.13.0 | 1 | 614 | 24 | 51 | 0.000025788 |
| 9 | link | jev-1.13.0 | 1 | 611 | 24 | 31 | 0.000025662 |
| 10 | link | jev-1.13.0 | 1 | 611 | 24 | 49 | 0.000025662 |
| 11 | link | jev-1.13.0 | 1 | 612 | 24 | 65 | 0.000025704 |
| 12 | link | jev-1.13.0 | 1 | 614 | 24 | 45 | 0.000025788 |
| 13 | link | jev-1.13.0 | 1 | 611 | 24 | 58 | 0.000025662 |
| 14 | link | jev-1.13.0 | 1 | 622 | 24 | 69 | 0.000026124 |
| 15 | link | jev-1.13.0 | 1 | 597 | 24 | 38 | 0.000025074 |
| 16 | link | jev-1.13.0 | 1 | 613 | 24 | 49 | 0.000025746 |
| 17 | link | jev-1.13.0 | 1 | 595 | 24 | 49 | 0.000024990 |
| 18 | link | jev-1.13.0 | 1 | 622 | 24 | 43 | 0.000026124 |

</details>

<details>
<summary>1M sample — scenario replay</summary>

| Call | Stage | Model | Questions | Input tokens | Output tokens | ms | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | link | jev-1.13.0 | 1 | 596 | 24 | 55 | 0.000025032 |
| 2 | link | jev-1.13.0 | 1 | 611 | 24 | 37 | 0.000025662 |
| 3 | identity | jev-1.13.0 | 1 | 469 | 22 | 48 | 0.000019698 |
| 4 | identity | jev-1.13.0 | 1 | 469 | 22 | 65 | 0.000019698 |
| 5 | identity | jev-1.13.0 | 1 | 469 | 22 | 56 | 0.000019698 |
| 6 | identity | jev-1.13.0 | 1 | 469 | 22 | 65 | 0.000019698 |
| 7 | identity | jev-1.13.0 | 1 | 469 | 22 | 64 | 0.000019698 |
| 8 | identity | jev-1.13.0 | 1 | 469 | 22 | 44 | 0.000019698 |
| 9 | identity | jev-1.13.0 | 1 | 469 | 22 | 57 | 0.000019698 |
| 10 | identity | jev-1.13.0 | 2 | 626 | 40 | 48 | 0.000026292 |

</details>

<details>
<summary>1M sample — background sample</summary>

| Call | Stage | Model | Questions | Input tokens | Output tokens | ms | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | link | jev-1.13.0 | 1 | 624 | 24 | 50 | 0.000026208 |
| 2 | link | jev-1.13.0 | 1 | 608 | 24 | 50 | 0.000025536 |
| 3 | link | jev-1.13.0 | 1 | 629 | 24 | 45 | 0.000026418 |
| 4 | link | jev-1.13.0 | 1 | 613 | 24 | 42 | 0.000025746 |
| 5 | link | jev-1.13.0 | 1 | 612 | 24 | 27 | 0.000025704 |
| 6 | link | jev-1.13.0 | 1 | 613 | 24 | 35 | 0.000025746 |
| 7 | link | jev-1.13.0 | 1 | 597 | 24 | 30 | 0.000025074 |
| 8 | link | jev-1.13.0 | 1 | 611 | 24 | 38 | 0.000025662 |
| 9 | link | jev-1.13.0 | 1 | 613 | 24 | 65 | 0.000025746 |
| 10 | link | jev-1.13.0 | 1 | 611 | 24 | 52 | 0.000025662 |
| 11 | link | jev-1.13.0 | 1 | 613 | 24 | 50 | 0.000025746 |
| 12 | link | jev-1.13.0 | 1 | 614 | 24 | 57 | 0.000025788 |
| 13 | link | jev-1.13.0 | 1 | 612 | 24 | 52 | 0.000025704 |
| 14 | link | jev-1.13.0 | 1 | 608 | 24 | 36 | 0.000025536 |
| 15 | link | jev-1.13.0 | 1 | 619 | 24 | 53 | 0.000025998 |
| 16 | link | jev-1.13.0 | 1 | 605 | 24 | 64 | 0.000025410 |
| 17 | link | jev-1.13.0 | 1 | 613 | 24 | 50 | 0.000025746 |
| 18 | link | jev-1.13.0 | 1 | 618 | 24 | 35 | 0.000025956 |
| 19 | link | jev-1.13.0 | 2 | 881 | 44 | 45 | 0.000037002 |
| 20 | link | jev-1.13.0 | 1 | 622 | 24 | 34 | 0.000026124 |

</details>

<details>
<summary>Held-out identity — evaluation</summary>

| Call | Stage | Model | Questions | Input tokens | Output tokens | ms | Cost (USD) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | identity | jev-1.13.0 | 2 | 621 | 40 | 45 | 0.000026082 |
| 2 | identity | jev-1.13.0 | 2 | 618 | 40 | 49 | 0.000025956 |
| 3 | identity | jev-1.13.0 | 1 | 477 | 22 | 65 | 0.000020034 |
| 4 | identity | jev-1.13.0 | 4 | 916 | 76 | 34 | 0.000038472 |
| 5 | identity | jev-1.13.0 | 1 | 469 | 22 | 55 | 0.000019698 |

</details>

## Architecture implications

1. **One read watermark.** Put identity decisions, link assertions and work lifecycle / membership revisions in the org sequence, not the lab's independent projection revision. Atomically commit latest edges and membership at each watermark. Make chain, search, timeline and triggers consume that same versioned state; cursor tokens must pin both event and membership/identity state. The native HTTP reads in this experiment do not consume the projected corrections.
2. **Typed, auditable edges.** Distinguish trusted grouping links from traversable/non-grouping shared deploy or reversal edges and non-bridging mentions. Validate producer rows at publication, scope branch evidence by repo, and make human confirm/reject sticky. Add explicit reversal and PR-to-agent provenance coverage before treating these rows as product truth.
3. **Decouple close triggers from suggestion.** Save first; link in an org-scoped background worker. Only trusted attached evidence may fire. Persist the trigger intent, dedupe key and evaluated revision together, retain the old decision after a correction, and define what late evidence can do instead of re-firing historical actions. Expose the remaining asks as evidence for review, not as an automatic statement that all other asks were closed.
4. **Measure retrieval before tuning Jev.** A stronger judge cannot fix a paraphrase omitted before dispatch. Measure labeled shortlist recall and decoy false positives, add a bounded semantic retrieval arm if needed, then use Jev for ambiguous candidates. Require a separate opt-in/data handling decision before sending any real org text. Keep identity suggestions non-authoritative until confirmed.

## Reproduce

From an installed workspace at this PR, fetch the pinned sibling linker and check it out separately. Reuse the installed workspace dependencies so Bun resolves the same Effect/runtime packages from both trees:

```sh
git fetch origin hoplite/ledger-linking
export LEDGER_LINKER_REVISION=4a002ae471e0ac1a016402519cb28e03bcba3e0a
export LEDGER_LINKER_CHECKOUT="$(mktemp -d)/linker"
git worktree add --detach "$LEDGER_LINKER_CHECKOUT" "$LEDGER_LINKER_REVISION"
ln -s "$PWD/node_modules" "$LEDGER_LINKER_CHECKOUT/node_modules"
if [ -d packages/ledger/node_modules ]; then
  ln -s "$PWD/packages/ledger/node_modules" "$LEDGER_LINKER_CHECKOUT/packages/ledger/node_modules"
fi
```

Run the following as Bash from the repo root with Docker available and the named containers/ports free. This creates new disposable databases; do not point it at existing data. The passwords below are local fixtures, not actual credentials. The final command uses the authorized Infisical machine identity to read dev `/ai` with `recursive=true` and pass the key in memory. Only run the live command with authorized access and budget.

```bash
set -euo pipefail
export LEDGER_ORG_ID=org_fixture_0
export LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only
export LEDGER_SCENARIO_SIGNING_KEY="whsec_$(openssl rand -base64 32)"
export LEDGER_SCENARIO_WEBHOOK_SOURCES="$(
  bun --no-env-file -e 'console.log(JSON.stringify(
    ["github", "slack", "linear"].map(provider => ({
      sourceId: "src_scenario_" + provider,
      secret: process.env.LEDGER_SCENARIO_SIGNING_KEY
    }))
  ))'
)"
fixture_password=postgres
db_100k="postgres://postgres:${fixture_password}@127.0.0.1:5441/ledger_spike"
db_1m="postgres://postgres:${fixture_password}@127.0.0.1:5442/ledger_spike"
start_db() {
  local name=$1 port=$2 db=$3 count=$4
  docker run -d --name "$name" -p "127.0.0.1:$port:5432" \
    -e POSTGRES_PASSWORD="$fixture_password" -e POSTGRES_DB=ledger_spike \
    postgres:18.3-alpine >/dev/null
  for _ in {1..60}; do
    if docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
    sleep 1
  done
  docker exec "$name" pg_isready -h 127.0.0.1 -U postgres
  LEDGER_DATABASE_URL="$db" LEDGER_EVENTS="$count" \
    bun --no-env-file packages/ledger/bench/seed.ts
  docker exec "$name" psql -U postgres -d ledger_spike -c ANALYZE
}
start_db ledger-lab-final-100k 5441 "$db_100k" 100000 &
seed100=$!
start_db ledger-lab-final-1m 5442 "$db_1m" 1000000 &
seed1m=$!
wait "$seed100"
wait "$seed1m"
export LEDGER_DATABASE_URL="$db_100k" LEDGER_PORT=39107 LEDGER_EVENTS=100000
export LEDGER_SCENARIO_1M_DATABASE_URL="$db_1m" LEDGER_SCENARIO_1M_PORT=39108
export LEDGER_SCENARIO_1M_SAMPLE=a-missed-feedback,c-shared-deployment,e-paraphrase,f-ambiguous-identity,h-paging-corrections
export LEDGER_SCENARIO_RESULTS=packages/ledger/scenarios/results/100k.json
export LEDGER_SCENARIO_IDENTITY_RESULTS=packages/ledger/scenarios/results/identity.json
export LEDGER_SCENARIO_1M_RESULTS=packages/ledger/scenarios/results/1m-sample.json
export LEDGER_SCENARIO_MODES=deterministic,scoring,fake,jev
export LEDGER_SCENARIO_SYNTHETIC_ONLY=yes
bun --no-env-file apps/ledger-api/src/server.ts >/tmp/ledger-final-api100.log 2>&1 &
api100=$!
LEDGER_DATABASE_URL="$db_1m" LEDGER_PORT="$LEDGER_SCENARIO_1M_PORT" \
  bun --no-env-file apps/ledger-api/src/server.ts >/tmp/ledger-final-api1m.log 2>&1 &
api1m=$!
trap 'kill "$api100" "$api1m" 2>/dev/null || true' EXIT
for port in "$LEDGER_PORT" "$LEDGER_SCENARIO_1M_PORT"; do
  for _ in {1..50}; do
    kill -0 "$api100" "$api1m"
    if curl -fsS "http://127.0.0.1:$port/v1/openapi.json" >/dev/null 2>&1; then break; fi
    sleep .2
  done
  curl -fsS "http://127.0.0.1:$port/v1/openapi.json" >/dev/null
done
bun --no-env-file packages/ledger/scenarios/jev/with-jev-secret.ts -- \
  bun --no-env-file packages/ledger/scenarios/run.ts
```

For an offline run against the pinned linker, set `LEDGER_SCENARIO_MODES=deterministic,scoring,fake` and replace the last command with `bun --no-env-file packages/ledger/scenarios/run.ts`. Leaving both linker variables unset selects the smaller lab fallback, not the fake-judge ablation of the actual linker. The runner rejects a dirty linker source tree or a fixture with previous scenario deliveries. Timings, IDs and real model scores need not be byte-identical across runs. When done, remove only the two disposable containers you created and the temporary linker worktree.

### Postgres-enabled tests

Use a fresh loopback database named `ledger_spike`. The repository's integration tests expect the base ledger schema; they do not create it. For example, from the repository root:

```bash
fixture_password=postgres
docker run -d --name ledger-lab-test-db -p 127.0.0.1:5447:5432 \
  -e POSTGRES_PASSWORD="$fixture_password" -e POSTGRES_DB=ledger_spike postgres:18.3-alpine
until docker exec ledger-lab-test-db pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done
docker exec -i ledger-lab-test-db psql -U postgres -d ledger_spike -v ON_ERROR_STOP=1 \
  < packages/ledger/src/postgres/schema.sql
LEDGER_TEST_POSTGRES=1 LEDGER_DATABASE_URL="postgres://postgres:${fixture_password}@127.0.0.1:5447/ledger_spike" \
  bun --no-env-file test packages/ledger apps/ledger-api
```

At 9c50556, this exact command with the schema loaded passed 36 tests (29 ledger, 7 API). The 33-test audit selected ledger scenarios and tests plus the API, leaving out the three tests under ledger bench/fixtures. After the audit additions, the same command passed 44 tests (37 ledger, 7 API). A passing run includes the SQL boundary tests; the background sampler uses native search rather than importing a benchmark or accessing the adapter directly.
