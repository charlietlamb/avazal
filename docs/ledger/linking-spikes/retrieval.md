# Ledger linking spike: as-of retrieval

**Recommendation:** keep the baseline candidate pool. Test BGE-small plus identifier cues at depth 5 only as a gated supplement; consider listwise reranking only if it improves final decisions. Keep the lexical-only arm for a no-model comparison. Do not enable auto-accept. This spike isolates candidate retrieval for the linking accuracy gate; it does not change the live linker.

## Research and what we used

- [Anthropic, Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval): their top-20 retrieval failure rate fell from 5.7% to 3.7% with contextual embeddings, to 2.9% with contextual BM25 included, and to 1.9% after reranking 150 candidates down to 20 (35%, 49%, 67% relative reductions). Those are retrieval gains, not answer-accuracy gains. Both indexes use the same document-specific prefix for each chunk; our conversational variant expands the **query**, using visible thread context only. It is not a replication.
- [Cognition, SWE-grep / Fast Context](https://cognition.com/blog/swe-grep): uses up to eight parallel grep/read/glob calls per turn, with three exploration turns and one answer turn. The reported order-of-magnitude speedup is internal, and mini's 2,800+ tokens/sec is serving throughput, not end-to-end latency. For ledger linking, compare bounded lookups against a simple first-stage pool before paying for agentic exploration.
- [Gao et al., HyDE (2022 preprint; ACL 2023)](https://aclanthology.org/2023.acl-long.99/): embed a hypothetical relevant document, then retrieve actual documents; never present the hypothetical as evidence. This spike uses an extractive approximation, prefixing the visible conversation with separately typed PR and ticket descriptions instead of generating claims.
- [Cormack et al., Reciprocal Rank Fusion](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf): add one vote of `1 / (constant + rank)` per list at one-based ranks. The paper's constant of 60 was selected in a pilot, not a universal optimum.
- [BEIR](https://arxiv.org/html/2104.08663), [MTEB paper](https://arxiv.org/html/2210.07316v3), and the [MTEB leaderboard](https://huggingface.co/spaces/mteb/leaderboard): BEIR finds BM25 a strong baseline and reranking often improves average quality at more cost. Both use nDCG@10 for retrieval; that score is more relevant than MTEB's aggregate across task types, but neither measures ledger links. We chose same-family [BGE-small](https://huggingface.co/BAAI/bge-small-en-v1.5) and [BGE-base](https://huggingface.co/BAAI/bge-base-en-v1.5) because both have quantized CPU builds and hold the query format constant, not because a leaderboard predicts an in-domain win.
- [Sourcegraph, BM25F](https://sourcegraph.com/blog/keeping-it-boring-and-relevant-with-bm25f) weights filename and symbol matches 5× more than content; its reported ~20% improvement is internal. [Greptile, graph-based codebase context](https://www.greptile.com/docs/how-greptile-works/graph-based-codebase-context) expands code context through dependency, import, and call edges, without a comparative benchmark. The analogue here is an observed manifest or sibling, not proximity alone.
- [Sentry, suspect commits](https://docs.sentry.io/product/issues/suspect-commits/) checks exact-line blame for mapped in-app frames and considers commits less than a year old. Treat SHA/manifest attribution as a useful suspect signal without claiming the deployment caused a report. [Wu et al., BLINK](https://arxiv.org/html/1911.03814) uses a bi-encoder for candidate retrieval and an expensive cross-encoder to disambiguate the small pool; the reported ~2 ms covers approximate candidate search, not end-to-end entity linking. The listwise Jev arm tests the analogous second-stage role.

Method claims above come from the linked primary sources, not search-only excerpts. We do not transcribe live leaderboard positions or compare vendor-specific benchmark figures to ledger results.

## Protocol

Reproduce the offline measurement from the repository root:

```sh
bash packages/ledger/bench/linking/approaches/retrieval/run.sh shortlist > /tmp/ledger-retrieval-dev.json
```

The runner opens only the shared arena’s synthetic L1/dev scenario and regression fixtures, including its Slack and non-Slack focals. Candidate cards and graph facts use only the focal and same-org events with smaller ingestion sequence and no later occurrence time. A deploy can retrieve a PR only in its repository when a merge is already visible. The cutoff applies to edits and graph relationships, not just to the existence of the target. No gold item, label, or membership enters query or ranking. For integration, lexical and vector lookups should accept the same cutoff and return stable evidence IDs. Optional deploy-to-commit, dependency, and recent-contributor lookups must honor that cutoff too.

The lexical and dense families all receive the same focal identifier-cue list; these are unweighted RRF votes, not trust gates, and can retrieve an otherwise eligible anchor outside the text lookback window. The graph arm adds a 24h actor/merge/deploy signal and observed sibling membership; all graph outputs are intersected with visible anchors. The **legacy candidates** comparator is the existing linker candidate generator with no vectors on the same snapshot, without credit for already-structural links. It is not the arena baseline judge.

Shortlist exact recall measures **unique labelled targets**, ignoring relation until judging. Work shortlist recall maps retrieved PR/ticket anchors to their gold work items **for scoring only**; it is an oracle upper bound for anchor-first retrieval, not evidence that production work membership is known. Denominators retain unavailable positives. An ID-bearing focal has an explicit identifier according to the linker's mention parser. The runner emits every tier/identifier cross, source kind, and depth, including slices with no labels (null recall).

## Dev shortlist results

93 focals; 46/48 exact targets and 44/68 work items have eligible as-of anchors. Tables show hits / all labels at a 7-day text window and RRF constant 60. Timing is rank-only with precomputed vectors; graph and legacy rows include observed graph construction, and all exclude snapshot preparation. Times are milliseconds.

| Arm | Exact @1 | @3 | @5 | @10 | Work @1 | @3 | @5 | @10 | p50 ms | p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Legacy candidates | 16/48 | 29/48 | 29/48 | 29/48 | 15/68 | 30/68 | 30/68 | 30/68 | 0.182 | 0.823 |
| BM25 + cues | 23/48 | 32/48 | 36/48 | 36/48 | 27/68 | 38/68 | 38/68 | 38/68 | 0.033 | 0.070 |
| BGE-small + cues | 25/48 | 42/48 | 46/48 | 46/48 | 30/68 | 44/68 | 44/68 | 44/68 | 0.016 | 0.038 |
| BGE-small hybrid | 23/48 | 38/48 | 46/48 | 46/48 | 28/68 | 44/68 | 44/68 | 44/68 | 0.029 | 0.057 |
| BGE-base hybrid | 25/48 | 38/48 | 46/48 | 46/48 | 30/68 | 44/68 | 44/68 | 44/68 | 0.029 | 0.059 |
| Hybrid + graph | 24/48 | 37/48 | 46/48 | 46/48 | 29/68 | 44/68 | 44/68 | 44/68 | 0.180 | 0.645 |
| Hybrid + thread context | 24/48 | 38/48 | 46/48 | 46/48 | 29/68 | 44/68 | 44/68 | 44/68 | 0.027 | 0.058 |
| Hybrid + extractive HyDE | 24/48 | 41/48 | 45/48 | 46/48 | 29/68 | 44/68 | 44/68 | 44/68 | 0.032 | 0.063 |

Depth 3 by scenario family and focal ID status. Each cell is **exact; work**.

| Arm | Scenario | Regression | ID-bearing | ID-free |
| --- | --- | --- | --- | --- |
| Legacy candidates | 10/24; 11/44 | 19/24; 19/24 | 5/8; 9/12 | 24/40; 21/56 |
| BM25 + cues | 18/24; 20/44 | 14/24; 18/24 | 8/8; 11/12 | 24/40; 27/56 |
| BGE-small + cues | 22/24; 24/44 | 20/24; 20/24 | 8/8; 11/12 | 34/40; 33/56 |
| BGE-small hybrid | 21/24; 24/44 | 17/24; 20/24 | 8/8; 11/12 | 30/40; 33/56 |
| BGE-base hybrid | 21/24; 24/44 | 17/24; 20/24 | 8/8; 11/12 | 30/40; 33/56 |
| Hybrid + graph | 21/24; 24/44 | 16/24; 20/24 | 8/8; 11/12 | 29/40; 33/56 |
| Hybrid + thread context | 21/24; 24/44 | 17/24; 20/24 | 8/8; 11/12 | 30/40; 33/56 |
| Hybrid + extractive HyDE | 22/24; 24/44 | 19/24; 20/24 | 8/8; 11/12 | 33/40; 33/56 |

The sweep tried 1, 7, 30 and 60 days and RRF constants 10 and 60. At depth 3 the constants tied on aggregate for every arm. Seven days matched the longer windows across both levels at depth 3. Tightening to one day dropped BGE-small from 42 to 39 exact hits and from 44 to 42 work hits at depth 3. The fixture does not establish a universal week-long window or a best RRF constant. BGE-base hybrid lost four exact hits at depth 3 versus BGE-small alone and tied at depths 5 and 10. Graph expansion lost one aggregate exact hit, query context tied, and extractive HyDE gained three at depth 3 versus the small hybrid; all trailed BGE-small alone.

Deploy focals in this dev sweep returned 4/4 labelled exact targets at depth 3 across the lexical/dense families. This is not evidence that the previously reported deploy→PR paraphrase gap is fixed. The retrospective regression audit's 3/4 as-of result is also separate: its original 4/4 used future data.

## Live Jev listwise rerank

From the repository root, run the following with the key supplied by the approved secret loader. Add `--dry` for a no-spend wiring check. The runner is hardcoded to L1/dev and shares a single cap and cache with any downstream run.

```sh
bash packages/ledger/bench/linking/approaches/retrieval/run.sh rerank > /tmp/ledger-retrieval-rerank.json
```

Jev Choice reorders only a prefix of the same BGE-small top-10 shortlist. A winning `none` or incomplete scores leave the order unchanged; Choice is not allowed to emit or accept a link. This table is shortlist recall, not judgment accuracy.

| Arm | Exact @1 | @3 | @5 | @10 | Work oracle @1 | @3 | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dense + cues | 27/48 | 42/48 | 46/48 | 46/48 | 31/68 | 44/68 | 0.107 |
| Choice prefix 3 | 31/48 | 42/48 | 46/48 | 46/48 | 34/68 | 44/68 | 118 |
| Choice prefix 5 | 30/48 | 44/48 | 46/48 | 46/48 | 34/68 | 44/68 | 113 |
| Choice prefix 10 | 30/48 | 44/48 | 46/48 | 46/48 | 34/68 | 44/68 | 111 |

At depth 3, Choice@5 and @10 improved ID-free exact hits from 34/40 to 36/40, both on regression examples (20/24 → 22/24); scenarios stayed 22/24 and ID-bearing stayed 8/8. At depth 1, Choice@3 improved ID-free exact from 21/40 to 25/40 and work from 22/56 to 25/56; ID-bearing stayed 6/8 exact and 9/12 work. All Choice arms already retrieve all 44 work items with eligible anchors at depth 3 (44/68 of all annotated work items). In particular, reranking a fixed top-10 pool cannot improve recall@10. End-to-end includes snapshot, embedding, ranking and judging; this particular timing includes only ranking and reranking and mixes fresh, reused and skipped requests.

Initial receipt: L1/dev, UTC 2026-12-04 23:00:56, arena head `2c06b0ebc`, model `jev-1.14.0`, slug `retrieval`, cache `arena-retrieval.jsonl`, 92 fresh calls, $0.002466114 fresh and cumulative against the $1.50 cap, zero rerank errors. No other paid API was used.

Three further live repeats used the same slug and capped client. A stable repeat marker in the request state produces a fresh cache key without changing the evidence or questions. Exact hits at depth 1 ranged from 30 to 31 across Choice runs; exact hits at depth 3 ranged from 42 to 44 depending on prefix. Work-oracle @3 remained at 44/68. Aggregate stability does not establish per-focal or probability stability. Rank-plus-Choice p95 across repeats was 116–147 ms at prefix 3, 109–117 ms at prefix 5, and 104–114 ms at prefix 10.

Repeat receipt: L1/dev, UTC 2026-12-04 23:11:40, arena head `2c06b0ebc`, model `jev-1.14.0`, slug `retrieval`, cache `arena-retrieval.jsonl`, 276 fresh calls, $0.007514262 incremental and $0.009980376 cumulative, zero rerank errors. The matrix reuses identical rerank calls within a repeat, so fresh judge latency and cache-inclusive wall time must be kept separate.

## Wider Choice and thread rewrite

Three L1/dev repeats expanded the requested dense pool to 30. No focal produced more than 10 candidates; Choice at nominal depths 20 and 30 was identical to depth 10, not new evidence about long lists. A separate Bun test exercises promotion from rank 30. The rewrite lets Choice select the focal alone or one of its extractive, strictly earlier thread prefixes, then reruns dense retrieval. It does not generate words or identifiers. It did not change any ranking in three repeats. Jev's capped interface returns numeric Choice/Noul scores only; the HyDE arm therefore uses extractive PR/ticket templates, not free-text generation.

| Arm | Exact @1 | Exact @3 | Exact @5/10/20/30 | Work oracle @1 | Work oracle @3/5/10/20/30 |
| --- | ---: | ---: | ---: | ---: | ---: |
| BGE-small dense + cues | 25/48 | 42/48 | 46/48 | 30/68 | 44/68 |
| Choice prefix 3 | 30/48 | 42/48 | 46/48 | 33/68 | 44/68 |
| Choice prefix 5 | 29/48 | 44/48 | 46/48 | 33/68 | 44/68 |
| Choice prefix 10, 20, or 30 | 29/48 | 44/48 | 46/48 | 33/68 | 44/68 |
| Thread rewrite + dense | 25/48 | 42/48 | 46/48 | 30/68 | 44/68 |

Counts above were identical across repeats. Earlier @1 counts were one hit higher for each reranked arm; the expanded run re-embedded the index with additional thread-prefix strings, and the report does not isolate whether near ties, cached requests or batching account for that difference. The recurrence of @3 gains is the stronger signal. Wider/rewrite receipt: UTC 2026-12-04 23:15:36, arena head `2c06b0ebc`, `jev-1.14.0`, 18 fresh calls, $0.000420714 fresh, $0.010401090 cumulative, no errors. Wider depths reused identical cached Choice calls, so cache-inclusive p95 under 1 ms is not live long-list latency.

## Paired downstream judge

On [arena #1275](https://github.com/charlietlamb/avazal/pull/1275) at `707e2d801`, the ordered-shortlist seam replaces baseline candidate groups rather than filtering them. Both control and replacement arms use the unchanged `semantic+manifest+judgeall` judge. Run from the repository root with the approved secret loader (or add `--dry` instead):

```sh
bash scripts/e2e/with-secrets.sh ai -- bash packages/ledger/bench/linking/approaches/retrieval/run.sh judge
```

There are 93 strictly as-of L1/dev focals, 43 arms per repeat, three repeats, and zero failed focal rows. The runner emits per-focal decisions, timings and errors, and arena slices by scenario family × ID status for each arm and depth. No other tier was available for this run. The shell entry point owns fixture loading and injects the scorer; the TypeScript ranking and decision code cannot import them.

Exact scores require both the correct target and relation (48 labelled edges overall). The judge emitted **no work decisions** in any arm or repeat: direct work precision is undefined and recall is 0 on the arena's 44 labelled work positives. The columns marked **work oracle** are instead the arena's `workFromExact` projection of exact picks through gold membership, not a deployable work-stage result. The shortlist work denominator (68) includes focal memberships without annotated links, so it is not the downstream work denominator. Cells are precision / recall, giving the min–max across repeats where they vary. The repeats use different cache keys; matching requests across arms share the same answer within each repeat. The runner now uses the merged arena’s failure-aware row scoring and run-scoped spend receipts while retaining the same slug and cache. The live figures below are historical; the merged runner was checked in dry mode only.

| Arm | Exact @3 | Work oracle @3 | Exact @5 | Work oracle @5 | Exact @10 | Work oracle @10 |
| --- | --- | --- | --- | --- | --- | --- |
| Baseline | 65.3%–67.3% / 64.6%–68.8% | 69.8%–72.1% / 68.2%–70.5% | 65.3%–67.3% / 64.6%–68.8% | 69.8%–72.1% / 68.2%–70.5% | 65.3%–67.3% / 64.6%–68.8% | 69.8%–72.1% / 68.2%–70.5% |
| Legacy candidates | 68.6%–69.4% / 50.0%–52.1% | 71.4%–72.2% / 56.8%–59.1% | 68.6%–69.4% / 50.0%–52.1% | 71.4%–72.2% / 56.8%–59.1% | 68.6%–69.4% / 50.0%–52.1% | 71.4%–72.2% / 56.8%–59.1% |
| BM25 + cues | 33.8%–34.7% / 52.1%–54.2% | 46.9%–48.4% / 68.2%–70.5% | 36.7%–38.0% / 60.4%–62.5% | 48.5%–50.0% / 75.0%–77.3% | 36.2%–37.5% / 60.4%–62.5% | 49.2%–50.7% / 75.0%–77.3% |
| BGE-small + cues | 40.0%–40.5% / 64.6%–66.7% | 50.7%–50.8% / 75.0%–77.3% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| BGE-small hybrid | 33.8%–35.4% / 54.2%–58.3% | 45.5%–47.8% / 68.2%–72.7% | 38.8%–40.7% / 68.8%–72.9% | 49.3%–50.7% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| BGE-base hybrid | 34.6%–35.5% / 56.2%–58.3% | 47.8%–49.2% / 72.7%–75.0% | 38.8%–40.7% / 68.8%–72.9% | 49.3%–50.7% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Hybrid + graph | 33.3%–35.1% / 52.1%–56.2% | 46.9%–49.2% / 68.2%–72.7% | 38.8%–40.7% / 68.8%–72.9% | 49.3%–50.7% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Hybrid + thread context | 33.8%–35.4% / 54.2%–58.3% | 45.5%–47.8% / 68.2%–72.7% | 38.8%–40.7% / 68.8%–72.9% | 49.3%–50.7% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Hybrid + extractive HyDE | 36.7%–38.3% / 60.4%–64.6% | 47.8%–50.0% / 72.7%–77.3% | 38.8%–40.7% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Choice prefix 3 | 40.0%–40.5% / 64.6%–66.7% | 50.7%–50.8% / 75.0%–77.3% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Choice prefix 5 | 39.8%–40.0% / 68.8%–70.8% | 52.2% / 79.5%–81.8% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Choice prefix 10 | 40.2%–40.5% / 68.8%–70.8% | 52.2% / 79.5%–81.8% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Choice prefix 20 | 40.2%–40.5% / 68.8%–70.8% | 52.2% / 79.5%–81.8% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Choice prefix 30 | 40.2%–40.5% / 68.8%–70.8% | 52.2% / 79.5%–81.8% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |
| Thread rewrite + dense | 40.0%–40.5% / 64.6%–66.7% | 50.7%–50.8% / 75.0%–77.3% | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 38.8%–40.7% / 68.8%–72.9% | 50.7%–52.2% / 79.5%–81.8% |

Selected slices at the indicated judge depth; cells are **exact P/R; work oracle P/R**. Downstream ID status comes from the arena's `identifierBearing` function rather than the shortlist's mention-parser flag.

| Arm | Scenario | Regression | ID-bearing | ID-free |
| --- | --- | --- | --- | --- |
| Baseline | 70.0%–73.7% / 58.3%; 83.3% / 62.5% | 60.7%–65.5% / 70.8%–79.2%; 60.0%–64.0% / 75.0%–80.0% | 62.5% / 62.5%; 62.5% / 62.5% | 65.8%–68.3% / 65.0%–70.0%; 71.4%–74.3% / 69.4%–72.2% |
| BGE-small + cues @3 | 43.2%–44.4% / 66.7%; 62.5%–64.5% / 83.3% | 36.6%–38.1% / 62.5%–66.7%; 38.2%–40.0% / 65.0%–70.0% | 38.5%–41.7% / 62.5%; 72.7% / 100.0% | 40.0%–40.3% / 65.0%–67.5%; 46.3%–46.4% / 69.4%–72.2% |
| Choice prefix 5 @3 | 43.2%–44.4% / 66.7%; 64.5%–66.7% / 83.3% | 36.2%–37.5% / 70.8%–75.0%; 40.5%–42.1% / 75.0%–80.0% | 33.3% / 62.5%; 66.7% / 100.0% | 41.2%–41.4% / 70.0%–72.5%; 49.1% / 75.0%–77.8% |
| BGE-small + cues @5 | 42.1%–43.2% / 66.7%; 64.5%–66.7% / 83.3% | 34.7%–38.8% / 70.8%–79.2%; 37.5%–41.0% / 75.0%–80.0% | 31.2%–33.3% / 62.5%; 66.7%–72.7% / 100.0% | 40.0%–41.7% / 70.0%–75.0%; 46.6%–47.5% / 75.0%–77.8% |
| Hybrid + extractive HyDE @3 | 43.2%–44.4% / 66.7%; 64.5%–66.7% / 83.3% | 30.2%–34.1% / 54.2%–62.5%; 32.4%–37.8% / 60.0%–70.0% | 38.5%–41.7% / 62.5%; 66.7%–72.7% / 100.0% | 36.4%–38.2% / 60.0%–65.0%; 43.6%–45.6% / 66.7%–72.2% |
| Thread rewrite + dense @3 | 43.2%–44.4% / 66.7%; 62.5%–64.5% / 83.3% | 36.6%–38.1% / 62.5%–66.7%; 38.2%–40.0% / 65.0%–70.0% | 38.5%–41.7% / 62.5%; 72.7% / 100.0% | 40.0%–40.3% / 65.0%–67.5%; 46.3%–46.4% / 69.4%–72.2% |

Dense @3 had similar exact recall to the control but made substantially more false picks. Choice prefix 5 recovered one or two more exact links than control at depth 3 in each paired repeat, but lowered precision substantially. At judge depth 5, plain dense matched or exceeded that recall without a separate model call. No replacement arm improved both exact precision and recall. Keep the existing judge/control for deployment; for integration experiments, pass BGE-small `variants.dense` at k=5 to `shortlist` (or use `decideWithRetrieval` to pass its results to a judge). Test supplemental candidates gated by evidence rather than replacing the whole baseline pool. These are dev findings, not a production launch decision.

## Timing, spend and launch gate

Quantized CPU embeddings on a warm local model cache: 321 distinct strings, BGE-small loaded in 153 ms and embedded in 872 ms; BGE-base loaded in 203 ms and embedded in 1834 ms. Downloads and production-scale indexing are excluded. Paired focal wall time includes snapshot construction, retrieval and judging, but not the upfront batch embedding. It mixes fresh and reused calls; do not use it as a production p95.

| Arm | Exact P/R | Work oracle P/R | Focal p95 ms, cache-inclusive |
| --- | --- | --- | --- |
| Baseline | 65.3%–67.3% / 64.6%–68.8% | 69.8%–72.1% / 68.2%–70.5% | 4.3–173.1 |
| BGE-small + cues @3 | 40.0%–40.5% / 64.6%–66.7% | 50.7%–50.8% / 75.0%–77.3% | 5.2–10.9 |
| Choice prefix 5 @3 | 39.8%–40.0% / 68.8%–70.8% | 52.2% / 79.5%–81.8% | 4.4–10.6 |
| BGE-small + cues @5 | 38.4%–40.2% / 68.8%–72.9% | 50.0%–51.4% / 79.5%–81.8% | 4.1–7.3 |
| Hybrid + extractive HyDE @3 | 36.7%–38.3% / 60.4%–64.6% | 47.8%–50.0% / 72.7%–77.3% | 4.9–10.4 |
| Thread rewrite + dense @3 | 40.0%–40.5% / 64.6%–66.7% | 50.7%–50.8% / 75.0%–77.3% | 4.3–6.2 |

Fresh baseline Jev requests in the initial paired run had p95 129.0–174.0 ms across repeats. Incremental spend is deduplicated by the receipt, not by summing the per-arm call-cost figures (those include reused responses). Initial paired receipt: 402 fresh calls, $0.014307678 incremental, $0.024708768 cumulative. Expanded paired receipt: UTC 2026-12-04T23:20:59.474Z, head `707e2d801`, `jev-1.14.0`, slug `retrieval`, cache `arena-retrieval.jsonl`, 3 fresh calls, $0.000099918 incremental and $0.024808686 cumulative against the $1.50 cap, no failed calls. No other paid API was used.

Do not auto-accept at launch. A future rule needs a lower 95% Clopper–Pearson bound of at least 0.97 over at least 200 held-out labels. The sealed confirm split was not opened.
