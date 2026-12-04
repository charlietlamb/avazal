# Bounded agentic ledger linking

This dev-only spike tests stages 5–6 of [Linking any event to its work](https://github.com/charlietlamb/avazal/blob/main/docs/ledger/linking-research.md) and follows [Ledger plan](https://github.com/charlietlamb/avazal/blob/main/docs/ledger/plan.md) §5.3, §6.6 and T3. It does not change intake or production linking, apply the scored-rule gate, or inspect the sealed confirm split.

## Research translated into engineering choices

| Primary source | What to borrow and what not to assume |
| --- | --- |
| Cognition: [SWE-grep](https://cognition.com/blog/swe-grep), [Fast Context](https://docs.devin.ai/desktop/context-awareness/fast-context) | SWE-grep bounds retrieval to four turns with up to eight parallel tools per turn; its result is files and line ranges. Its precision-weighted evaluation treats irrelevant context as harmful. The vendor's speed claims aren't ledger latency measurements. Our searchable environment is much smaller: cap reads at two, report what they actually returned, and measure the round trips separately. |
| Cognition: [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents), [Devin Knowledge](https://docs.devin.ai/product-guides/knowledge) | Preserve one decision's observations together instead of asking independent agents to reconstruct the same case. Devin's trigger descriptions and small, scoped knowledge items motivate short tool descriptions and bounded observations. No org memory or historical label enters a prompt. |
| Anthropic: [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), [Effective context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [Claude Code memory](https://code.claude.com/docs/en/memory) | Prefer a fixed workflow until agency earns its keep; let an agent choose only the unresolved read. Keep small records up front and load details just in time. Claude Code's index-first memory is a useful analogy for IDs that open specific records, not a license to load unbounded history or treat data as instructions. |
| OpenAI: [Reasoning best practices](https://developers.openai.com/api/docs/guides/reasoning-best-practices), [model selection](https://developers.openai.com/cookbook/examples/partners/model_selection_guide/model_selection_guide) (archived), [confidence routing](https://developers.openai.com/cookbook/examples/using_logprobs) (archived) | Assign cheap models well-defined work and reserve reasoning for ambiguity. The model-selection example routes on chunk IDs and checks citations; the logprobs example warns against interpreting confidence as correctness. Use direct prompts, an enumerable answer space, and threshold sweeps on dev, not a hard-coded trust decision. |
| TypeSafe: [SDE cascade](https://docs.typesafe.ai/cookbooks/sde_cascade) | The verifier asks separate Nouls for concrete failure modes. In TypeSafe's own scheduling test, routing 13.3% to reasoning yielded 96.5% working answers at $0.490/1k tasks, versus 98.1% at $1.890/1k using reasoning alone. That's evidence for measuring the whole curve, not for reusing their threshold or assuming any cross-tool gain. |
| Yao et al. [ReAct](https://arxiv.org/html/2210.03629) | Interleave action and observation. Knowledge tasks used a small search, lookup and finish API; ReAct alone did not beat chain-of-thought on HotpotQA, while the hybrid did better. Our analogue is one constrained Choice plus a separate evidence-gap Noul, not free-form tool calls or generated reasoning transcripts. |
| Chen et al. [FrugalGPT](https://arxiv.org/html/2305.05176), Ong et al. [RouteLLM](https://arxiv.org/html/2406.18665), [A Unified Approach to Routing and Cascading](https://arxiv.org/html/2410.10347) | FrugalGPT learns answer-quality thresholds under a budget; RouteLLM predicts the strong model's marginal win rate; the unified treatment explicitly prices marginal quality against cost, including latency. Measure wins **and** regressions on identical cases, and report the escalation rate so a sampled tail can't masquerade as traffic-wide lift. |
| Sourcegraph [Cody context](https://sourcegraph.com/blog/how-cody-understands-your-codebase), Greptile [v3](https://www.greptile.com/blog/greptile-v3-agentic-code-review), Cursor [Building a better Bugbot](https://cursor.com/blog/building-bugbot) | Sourcegraph ranks local and remote context into a size-limited window. Greptile and Cursor report that dynamic lookup helped review where fixed context missed dependent evidence; their upvote or resolution metrics aren't adjudicated ledger accuracy. Preserve a no-lookup control to separate the value of the path taken from the final judge's quality. |

All entries above were fetched directly; the papers were fetched as full-text HTML, not search excerpts. Vendor evaluations are attributed, not treated as independent validation.

## Reasoning-model arm: designed, not run

Use the same frozen middle band and the same candidate pool as the Jev control. Give the stronger model an immutable as-of packet with short, numbered evidence rows; return only schema-validated candidate IDs, relation choices, and supporting row IDs or abstention. No tools, generated chain-of-thought, live fetches, or new candidates from model text. Drop output with unknown IDs or missing support. A fixed context arm isolates stronger inference from retrieval; an optional paired replay with the exact observations isolates the same question after retrieval. Before enabling, verify the provider's current model, pricing and disclosure, reserve worst-case input plus capped output/reasoning tokens against the same run ledger, and record actual usage, latency, failures and model version. The initial presence-only checks found no Anthropic or OpenAI key and no second-provider spend is authorized.

## What ran

All three arms share an as-of lexical shortlist (up to three work items and four exact targets). References and same-actor activity help rank candidates but never authorize a link. Static Jev sees only the candidate cards. The always-agentic arm can investigate any eligible focal before judging; a Noul checks for an evidence gap and a Choice picks one allowlisted read or stops. Each observation can affect the next choice. The menu reads earlier same-org search hits, graph neighbours, thread messages, recorded PR paths/diff snippets and deploy manifests, or a person's recent activity. It never fetches a repository, Slack, or any provider outside the arena. Reads and their results are bounded (two distinct lookups, up to four records each). Every focal and arm has a four-call ceiling and a $0.002 estimated-cost ceiling in addition to the arena's cumulative spend cap.

The cascade starts with the static verdict and routes work and exact levels independently. It escalates with a viable top score in [0.35, 0.80), or an ambiguous work race above that band; a work race is ambiguous if the two leading scores differ by less than 0.10. A route that produces no read or fails retains the static verdict. A successful read only rejudges routed levels with the same candidate pool. All arms use 0.65 for a suggestion; a work suggestion also needs a 0.10 lead. These are dev hypotheses, not calibrated thresholds. No arm writes links or auto-accepts anything.

## Provisional L1 dev results

L1 is the synthetic regression/scenario suite: 93 focals (12 ID-bearing, 81 ID-free), 51 negative controls, no failed rows. L2 and L3 are **unmeasured** pending arena PR B. L4 and the sealed confirm split were not run. These are historical scores from arena PR [#1275](https://github.com/charlietlamb/avazal/pull/1275) at `2c06b0eb`, before its scorer and view fixes. The runner's projected work score counts exact targets toward work and can count aliases as separate correct picks. Use the explicit work-pick column for arm comparisons, but even that column uses the arena's work denominator derived from exact gold, not independently adjudicated work labels. Re-score from cache on the corrected arena before drawing stronger conclusions.

| Arm | Explicit work P/R | Exact P/R | Work incl. projected exact P/R | Abstained (ID-bearing / ID-free) | Lookups per focal |
| --- | --- | --- | --- | --- | --- |
| Static | 78.26% / 40.91% | 45.83% / 45.83% | 69.39% / 65.91% | 52 (2 / 50) | 0 |
| Always-agentic | 82.61% / 43.18% | 47.92% / 47.92% | 71.43% / 68.18% | 52 (2 / 50) | 0.237 |
| Cascade | 78.26% / 40.91% | 46.81% / 45.83% | 70.83% / 65.91% | 53 (2 / 51) | 0.161 |

All three abstained on 40 of 51 negative controls. Exact scoring requires both target and relation to match.

| Slice | Arm | Explicit work P/R | Exact P/R |
| --- | --- | --- | --- |
| ID-bearing | Static | 50.00% / 25.00% | 15.38% / 25.00% |
| ID-bearing | Always-agentic | 66.67% / 25.00% | 15.38% / 25.00% |
| ID-bearing | Cascade | 50.00% / 25.00% | 15.38% / 25.00% |
| ID-free | Static | 84.21% / 44.44% | 57.14% / 50.00% |
| ID-free | Always-agentic | 85.00% / 47.22% | 60.00% / 52.50% |
| ID-free | Cascade | 84.21% / 44.44% | 58.82% / 50.00% |

The report JSON retains the L1 scenario-family-by-ID slices. Small slices can have no predictions or no gold; these denominators are reported as undefined, not zero.

### Cascade stage breakdown

The static score is the initial score for the same cases at each stage. These stage results were reconstructed by read-only cache replay of the recorded Jev decisions; quality, calls, and lookup totals matched the live report. Provider p95 is the p95 of per-focal sums of recorded Jev times; figures exclude local work. Dollar amounts include cache hits at their recorded price to estimate model usage without cross-arm deduplication.

| Stage | Focals (ID-bearing / ID-free) | Explicit work P/R before → after | Exact P/R before → after | Abstained before → after (ID-bearing / ID-free) | Reads per focal | Cost before → after | Provider p95 before → after |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bypass | 51 (6 / 45) | unchanged 81.82% / 50.00% | unchanged 64.29% / 47.37% | 2 / 37 → 2 / 37 | 0 | unchanged $0.002020 | unchanged 86 ms |
| Escalate, no read | 31 (5 / 26) | unchanged 57.14% / 23.53% | unchanged 22.73% / 27.78% | 0 / 12 → 0 / 12 | 0 | $0.002441 → $0.004241 | 91 → 143 ms |
| Read and rescore | 11 (1 / 10) | unchanged 100.00% / 55.56% | 66.67% / 72.73% → 72.73% / 72.73% | 0 / 1 → 0 / 2 | 1.364 | $0.001128 → $0.004255 | 73 → 320 ms |

| Stage / slice | Explicit work P/R before → after | Exact P/R before → after |
| --- | --- | --- |
| Bypass / ID-bearing | unchanged 33.33% / 50.00% | unchanged 50.00% / 100.00% |
| Bypass / ID-free | unchanged 100.00% / 50.00% | unchanged 70.00% / 41.18% |
| No read / ID-bearing | unchanged 100.00% / 16.67% | unchanged 0% / 0% |
| No read / ID-free | unchanged 50.00% / 27.27% | unchanged 35.71% / 41.67% |
| Rescore / ID-bearing | undefined / undefined | unchanged 0% / undefined |
| Rescore / ID-free | unchanged 100.00% / 55.56% | 72.73% / 72.73% → 80.00% / 72.73% |

### Cost and latency

Escalation here is per focal that enters the investigation loop, counting both levels together and including routes that stop without reading. Additional cost and latency are paired against static on the same focals. The serial estimate scales summed paired wall deltas, adding back recorded provider time for cache hits. It is not a throughput or a production tail-latency estimate.

| Arm | Jev calls (cached) | Routed | Total equivalent $/1k events | Extra $/routed focal | Extra $/1k events | Extra provider p95/routed focal | Extra serial wall time/1k events | Observed wall p95 / recorded provider p95 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Static | 74 (0) | 0 | $0.0601 | — | $0 | — | 0 s | 86 / 86 ms |
| Always-agentic | 165 (57) | 74 | $0.1251 | $0.0000817 | $0.0650 | 192 ms | 59.6 s | 240 / 239 ms |
| Cascade | 138 (133) | 42 | $0.1131 | $0.0001173 | $0.0530 | 239 ms | 40.8 s | 37 / 260 ms |

The cascade ran last and reused 133 of its 138 call answers, so its 37 ms observed wall p95 is **not** evidence that it is faster than static. After adding back recorded cached call time, the paired extra wall p95 across all focals was 173 ms for always-agentic and 201 ms for cascade. The routed-only estimates were 192 ms and 239 ms respectively.

### Receipt and reproduction

- Live L1 dev: `jev-1.14.0`, arena head `2c06b0ebca6c75c0a546eecc25c68fa57b2101a3`, 377 total calls / 187 fresh, $0.013742106 cumulative against the $1.50 slug cap. Result SHA-256: `f79966ef2b8974ae37cc447dc33c922906ae0740f30e03fb4af053c5bbafd1a0`. The original result was saved as `/tmp/ledger-agentic-live.json`.
- The cache is `packages/ledger/bench/linking/.jev-cache/arena-agentic.jsonl`. The arena appended the original run receipt to `packages/ledger/bench/linking/results/gated-runs.jsonl`. Both were preserved; the generated ledger is not part of the spike diff. Cache-only analysis added no model spend and did not overwrite the original result.
- Dry verification (from `packages/ledger`): `bun bench/linking/agentic-dev/compare-dev.ts L1 /tmp/agentic-dry-new.json --dry`. This never calls the provider. The merged arena records run status and spend under `bench/linking/results/arena/agentic/receipts.jsonl`; the original receipts stay in the old local ledger. The original dry run covered 93 focals, 296 fake calls, and $0 spend. For a read-only cache re-score, call `runComparison(arena, "cache", "local-replay")` on `arenaTier("L1", "dev")`; a cache miss is recorded as a failure rather than calling the provider. In particular, don't use a live key to repair a miss following arena changes.

## Verdict

Keep static as the control and do not ship either escalation policy. Always-agentic found one additional correct explicit work pick and one additional correct exact pick on L1, with the exact gain entirely ID-free, but it more than doubled equivalent call cost. Cascade spent more than static without increasing correct picks: its completed reads removed one wrong exact suggestion, and 31 of 42 escalations consumed calls without a read. For L2/L3, keep the router fixed initially and compare on identical focals, then test a cheaper router that knows whether the requested evidence is actually available before spending a judge call. Require corrected tier-specific precision, recall, abstention, and paired decision changes alongside spend and latency before selecting any policy. No threshold qualifies for auto-accept: production requires a lower 95% Clopper–Pearson bound of at least 0.97 across at least 200 held-out labels, and nothing auto-accepts at launch.

## Expanded L1 sweep protocol

The follow-up compares lookup ceilings of 0, 1, 3, 5 and 8, keeping the shortlist and judge fixed. Each point is a maximum, not a quota: Jev can stop early, and a focal has a bounded menu of distinct read choices. The larger ceilings allow non-repeating older search, thread and actor pages, candidate revisions and earlier deployments. The original three-arm run still uses its original menu. Report both selected lookups and quality; if two ceilings produce the same trajectory, treat them as equivalent, not as two independent samples.

The cascade holds the upper cutoff at 0.80 and the lookup ceiling at three, and varies the lower cutoff across 0.20, 0.35 and 0.50. The higher-effort arm repeats the 0.35 policy but spends one additional Jev call independently checking proposed links for concrete contradictory evidence or a plausible sibling/alternative relation. It can only reduce confidence and may abstain; it cannot invent links. This is additional Jev verification, not a provider reasoning-effort setting or a second model.

Use three blocked repeats of the same L1 dev rows with original, rotated and reversed candidate order. This tests sensitivity to presentation order; identical prompts intentionally share cached answers, so repeats are not independent draws or extra labels. Report each point's work/exact precision and recall, abstention, selected lookups, price per focal, observed and recorded provider p95, failures, and fresh vs cached calls. Compare the low-cost frontier rather than spending the cap for its own sake. From `packages/ledger`, the dry matrix is `bun bench/linking/agentic-dev/compare-dev.ts L1 /tmp/agentic-sweep-0-dry.json --sweep-repeat=0 --dry` (repeat values 0, 1, 2; use a different output path per repeat). All three repeats pass the dry test. The provisional live sweep below ran on the old arena with explicit approval; the three selected points were then replayed on the corrected arena from cache.

## Provisional live L1 dev sweep

All repeats ran on arena `2c06b0eb` (same 93 focals, nine points per repeat, zero failed rows). Only exact precision and recall are reported here: the old arena's projected work score and failure-as-abstention behavior are not suitable for comparing arms. Abstention here is a row with no emitted decision at either level, not the arena's abstention accuracy. Percentages, lookups and cost are means across repeats; p95 columns are medians of each repeat's per-focal p95. Cost includes the recorded prices of cached answers, and the provider p95 includes their recorded time. Observed wall p95 is influenced by arm order and cache reuse and should not be compared as cold latency.

| Point | Exact P/R | ID-bearing P/R | ID-free P/R | Abstain | Lookups/focal | Jev $/focal | Provider p95 ms | Wall p95 ms | Fresh / cached |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| lookup-0 | 45.33% / 47.22% | 15.38% / 25.00% | 55.87% / 51.67% | 54.8% | 0.000 | $0.000060 | 86 | 81.6 | 127 / 95 |
| lookup-1 | 46.98% / 48.61% | 15.38% / 25.00% | 58.18% / 53.33% | 53.8% | 0.125 | $0.000112 | 169 | 125.1 | 230 / 214 |
| lookup-3 | 46.98% / 48.61% | 15.38% / 25.00% | 58.18% / 53.33% | 53.8% | 0.129 | $0.000123 | 196 | 61.5 | 37 / 443 |
| lookup-5 | 46.98% / 48.61% | 15.38% / 25.00% | 58.18% / 53.33% | 53.8% | 0.129 | $0.000123 | 196 | 0.5 | 0 / 480 |
| lookup-8 | 46.98% / 48.61% | 15.38% / 25.00% | 58.18% / 53.33% | 53.8% | 0.129 | $0.000123 | 196 | 0.3 | 0 / 480 |
| cascade-0.2 | 47.32% / 49.31% | 15.38% / 25.00% | 58.54% / 54.17% | 53.8% | 0.079 | $0.000108 | 215 | 0.4 | 8 / 400 |
| cascade-0.35 | 46.58% / 47.91% | 15.38% / 25.00% | 57.74% / 52.50% | 54.5% | 0.061 | $0.000101 | 202 | 0.3 | 1 / 376 |
| cascade-0.5 | 46.24% / 47.22% | 15.38% / 25.00% | 57.39% / 51.67% | 54.8% | 0.050 | $0.000096 | 198 | 0.3 | 1 / 351 |
| cascade-0.35-verify | 49.10% / 37.50% | 15.38% / 25.00% | 67.71% / 40.00% | 68.1% | 0.061 | $0.000115 | 222 | 59.1 | 55 / 380 |

Carry forward the one-lookup arm as the faster challenger and the cascade with a 0.20 lower bound and up to three reads as the recall challenger. The one-lookup arm emitted the same exact target/relationship pairs as each deeper budget on every focal in all repeats. The wider cascade gained one exact hit in each repeat versus static, all ID-free, but the static recall range across orders (45.83–50.00%) was wider than the mean routing gain. Extra verification lost too much recall. These are candidates for follow-up, not production settings; keep static as the control and keep all suggestions below auto-accept.

The three runs made 3,678 Jev decisions, including 459 fresh requests, for $0.034101144 new spend and $0.04784325 cumulative on the unchanged $1.50 slug cap. Raw per-focal decisions, lookup keys and call timing/cost metadata are in the local sweep results (not committed); the arena receipt records the result paths. In repeat order, the SHA-256 digests are:

- `6867e4fef8015aebc245f765e1f915fc2a552e7b67bf467b03525de2d73a52d7`
- `27a5890d6d2559058e77f8b397ed0b13737c97b425f24549d218c2c68d8f00c4`
- `b4e24c155ed677166a12a61ab1bc114b21ac8f1dfc85f4c2ebc654e2927a16d9`

Historical live receipt totals (copied from the preserved local ledger):

| Run | Fresh requests | New spend | Cumulative spend |
| --- | ---: | ---: | ---: |
| Original comparison | 187 | $0.013742106 | $0.013742106 |
| Sweep repeat 0 | 116 | $0.007998564 | $0.021740670 |
| Sweep repeat 1 | 191 | $0.013826820 | $0.035567490 |
| Sweep repeat 2 | 152 | $0.012275760 | $0.047843250 |

## Corrected L1 dev scoring for selected points

On corrected arena `707e2d80` and the merged arena `d230ee6`, scores from the archived decisions matched the cache-only replay in all nine point/repeat comparisons. Exact and work precision and recall were unchanged across the two heads. There were no cache misses, fresh calls or failed rows. The corrected scorer deduplicates work picks and counts failures separately. The remaining sweep points above have not been rescored on this head.

| Point | Exact precision / recall | Work precision / recall |
| --- | ---: | ---: |
| Static, zero lookups | 45.33% / 47.22% | 71.52% / 40.91% |
| Always-agentic, at most one lookup | 46.98% / 48.61% | 72.52% / 40.91% |
| Cascade, 0.20–0.80 routing window, at most three reads | 47.32% / 49.31% | 73.23% / 42.42% |

These are means across three orderings of the same L1 dev focals, not evidence from independent or held-out labels. The cascade led both recall measures and is the candidate to combine with other approaches; the one-read policy is the lower-latency comparator, and static remains the control. L2/L3 and the production auto-accept gate remain unmet.
