# Ledger spike: what Postgres proved

This is a standalone, loopback-only prototype against synthetic data, not a production deployment. It exercises the read/write contract and the Postgres decisions in [ledger plan §3–8](https://github.com/charlietlamb/avazal/blob/adf3e7df66560f4162c321efd3719be858f6a635/docs/ledger/plan.md#4-store-postgres). Production authentication, org membership and private source policy, source sealing, quotas and retention, signed connector intake, asynchronous intake, and trigger delivery are not implemented here.

## Reproduce

Use the repository's Postgres service on loopback. Create a fresh disposable database named `ledger_spike` on that local service; do not reuse a Workspace or shared database. Use a separate fresh database instance for each scale; the benchmark rejects a row count that does not match the requested fixture size. The local app and runners reject non-loopback URLs and other database names.

```sh
docker compose up -d --wait postgres
docker compose exec -T postgres createdb -U postgres ledger_spike
export LEDGER_SEARCH_KEY=ledger-synthetic-fixtures-only
bun run --filter @avazal/ledger seed
docker compose exec -T postgres psql -U postgres -d ledger_spike -c 'ANALYZE'
(cd packages/ledger && bun run bench) > /tmp/ledger-100k.json
bun run --filter @avazal/ledger test:postgres
LEDGER_ORG_ID=org_fixture_0 bun run --filter @avazal/ledger-api start
```

Seed, benchmarks, and the API require the same nonempty `LEDGER_SEARCH_KEY`. The example key is for disposable synthetic data only; changing it invalidates searches over existing indexed terms. For 1M, set `LEDGER_EVENTS=1000000` for both seed and bench; set `LEDGER_BENCH_INDEX_VARIANTS=false` to skip the extra temporary index copies. For a different local port set `LEDGER_DATABASE_URL` to the disposable database URL. The benchmark appends timed batches and fan-out controls after the main query timings; use a fresh database for direct comparisons. The JSON contains timing summaries, fixture counts, and JSON `EXPLAIN (ANALYZE, BUFFERS)` plans. OpenAPI is `GET /v1/openapi.json`; MCP is `POST /mcp`. Use `format: "detailed"` on a chain to see the session's token usage and cost.

Write-plan probes take the same per-org lock as ingest and roll back their changes. Re-seed older spike databases to rebuild blind terms for words with Unicode combining marks.

The deterministic generator models 100 organizations, with roughly 44% of events in the hottest org: GitHub lifecycle and CI, Slack threads and noise, agent usage, and Linear tickets via the generic source. It includes exact replays, intentionally out-of-order event times, ambiguous display names, unlinked events, red herrings and explicitly wrong assertions. Inputs and truth are deterministic; database IDs, receipt times, and concurrent ingestion order are not. A frozen clock defines “today” for the read workload instead of relying on the wall clock.

## Decisions

- **Keep Postgres and one store port.** Use compact routing columns and a JSONB body; maintain exact dedupe on organization, source and key. The append transaction writes the event and refs together. An organization watermark is locked before sequence allocation so the first page cannot admit an earlier sequence committed after it was taken. Keyset order is `(occurred_at, id)`; visibility is reapplied on every page, so disabling a source takes effect immediately. That cursor freezes events, not access policy or identity mappings. The local cursor is not yet signed or bound to the filter and principal.
- **Use normalized refs and a bounded recursive CTE.** Keep the primary forward key and reverse `(org, target, event_id)` index. Live walks join visible events at each hop in both directions and expand repeated lifecycle subjects. Iterative expansion spends more on round trips; materialized adjacency buys little for the ordinary chain and must be refreshed on new events and subject matches. This spike builds it from scratch only as a comparison, not as a second serving architecture. Collect candidate refs by bounded result IDs before joining edge endpoints: the previous per-origin join rescanned the target set at high fan-out. Keep a separate edge cap and report truncation.
- **Show derived refs as context, not as bridges by default.** Derived links may be returned between already-selected visible events, but only asserted and verified links can introduce a new node. A wrong assertion still can; users need the basis label, and a production opt-in discovery mode should be judged separately. A trigger takes a stricter path: verified deploy → commit and merged PR → commit, an asserted or verified PR → session, a verified PR → ticket, plus agreement from the session about the exact P0 ticket. This rejects a nearby derived P0 and a human PR with no session. It is an explicit measured predicate, not a trigger runner; it does not fire, reconcile late arrivals, or execute an action. The plan’s optional model-based fit check and budget reservation were not exercised.
- **Keep B-trees for serving and exact blind terms for text.** Time B-trees support ordered keyset scans without BRIN rechecks and a sort. Type prefix uses a generic `text_pattern_ops` B-tree; add a partial index only after a stable fixed predicate earns the extra write cost. Use an org-keyed HMAC per normalized title/text token and GIN array containment for exact all-word search. No stemming, substring, typo correction, ranking, or plaintext FTS on sealed fields. The spike stores bodies in plaintext locally to support inspection. An index over blinded tokens is not equivalent to sealing and still leaks token frequencies and access patterns.
- **Keep one contract for web and agents.** `packages/ledger` owns the Effect schemas and HttpApi definition; the app generates OpenAPI and MCP metadata from them. Search resolves mapped people on read. The same shared actor mapping spans GitHub and Slack; matching names are only candidates. No Workspace dependency or ledger web files were changed. Store and viewer dependencies are supplied explicitly with Effect layers; merging layers alone does not satisfy their dependencies. The prototype has only the four reads, event append and trigger CRUD; people linking, sources, deliveries, runs, keys, live tails and production response-token budgeting are follow-up work.

## Timings against the plan

Two fresh PostgreSQL 18.3 instances, `ANALYZE` after seeding, 50 sequential repetitions per case. Timings use a local Bun driver connection, not HTTP: SQL timings include the round trip and decoding by the driver; iterative chain timings include the app loop, and writes exercise the Effect store. The full benchmark output includes one analyzed plan per SQL case, a representative wave for iterative expansion, and the append statement for writes. Non-deploy short-circuit does not touch SQL. These are warmed, single-client measurements, not concurrent or guaranteed fully cached p95s. The [100k](../../packages/ledger/bench/results/100k.json) and [1M](../../packages/ledger/bench/results/1m.json) summaries preserve the original timings, fixture scores and trigger results without query plans.

| Workload | §4 p95 budget (ms) | 100k p50 / p95 (ms) | 1M p50 / p95 (ms) |
|---|---:|---:|---:|
| Person timeline today | < 20 | 1.84 / 3.09 | 5.90 / 6.63 |
| Person timeline, page 2 | < 20 | 1.77 / 3.13 | 3.83 / 4.78 |
| Type prefix today | < 20 | 3.04 / 3.77 | 1.63 / 2.43 |
| Recursive chain, depth 6 / 500 | < 50 | 3.60 / 3.73 | 3.71 / 4.81 |
| Blind all-word search | < 200 | 7.80 / 9.56 | 111.82 / 115.15 |
| Blind search + Slack filter | < 200 | 4.19 / 4.68 | 79.84 / 86.73 |
| Recursive chain, depth 2 | — | 3.47 / 3.97 | 3.54 / 4.03 |
| Recursive chain, 5-node cap | — | 3.25 / 3.37 | 3.30 / 4.06 |
| Recursive chain, PR subject | — | 3.53 / 3.83 | 3.54 / 4.01 |
| Iterative chain | — | 8.61 / 10.73 | 9.36 / 11.11 |
| Materialized adjacency lookup | — | 2.84 / 3.10 | 2.84 / 3.54 |
| 551-node fan-out, cap 50 | < 50 | 4.03 / 4.89 | 4.05 / 4.20 |
| 551-node fan-out, cap 500 | < 50 | 13.26 / 15.34 | 13.51 / 18.44 |
| P0 deploy match | — | 4.35 / 4.46 | 4.41 / 4.94 |
| Non-deploy early exit | — | 0.001 / 0.008 | 0.001 / 0.009 |
| Append 100 new events | — | 16.89 / 29.74 | 17.62 / 31.74 |
| Replay 100 exact duplicates | — | 12.13 / 17.81 | 11.51 / 21.80 |

- **Reads:** all §4 read targets held at both scales. The person plan used identity and actor/time indexes, but merged and sorted 170 candidates at 100k versus 1,945 at 1M before picking the first page. The 100k type-prefix plan used the type index and a top-N sort; at 1M the planner preferred the org/time index and stopped after finding enough matches. Keep both useful indexes and measure with real type selectivity.
- **Search is the first scaling pressure.** The two-term GIN bitmap grew from 2,870 candidates to 29,695. At 1M the analyzed plan read 23,360 shared blocks not already in shared buffers (about 183 MiB of block traffic, not necessarily physical reads), versus none at 100k. The Slack filter discarded 21,978 candidates at the heap but still performed the same bitmap scan. Search p95 rose about 12×; the plan's migration trigger did not trip. Before changing stores, test realistic term frequencies and retention windows, and compare ordered recent-first search with the bitmap plan under load.
- **Chains:** the three strategies returned the same result for the sampled root. A 10-node chain used the forward and reverse ref indexes at both scales. Materializing links shaved less than 1.3 ms from p95 but cost 37 ms to build at 100k and 675 ms at 1M, before maintenance or invalidation. Replacing per-origin edge assembly reduced the observed 100k 500-node fan-out p95 from 45.48 ms in an earlier run to 15.34 ms in the clean run. At 1M that cap took 18.44 ms p95; both caps returned exactly their limit and signaled truncation. That is bounded context, not complete enumeration of very large graphs.
- **Writes and trigger matching:** one hot-org writer sustained about 5,921 and 5,677 events/s at median batch latency, respectively; exact replays returned duplicate statuses. This is not concurrent ingest capacity: same-org writers serialize on the snapshot watermark, and write latency under checkpoint or GIN maintenance is uncharacterized. The deploy predicate uses purpose-built joins independent of the displayed chain cap.
- **Storage and the 1M limit:** events and normalized refs including indexes occupied about 338 MiB at 100k and 3.19 GiB at 1M, about 3.5 KB per event before WAL, backups, replicas or sealing. No functional failure appeared at 1M. The shared-buffer misses, rising candidate counts and materialization build time are the early bottlenecks, not evidence that production retention vacuum or the plan's annual storage budget is proven.

## Concurrent search follow-up

On a fresh 1M seed, run `(cd packages/ledger && LEDGER_EVENTS=1000000 bun run bench:search)` instead of the main benchmark. This runner takes two readers through alternating search cases, then repeats with two same-org writers submitting 100-event batches. Use a separate seed because the runner adds rows. The [compact report](../../packages/ledger/bench/results/1m-concurrent-search.json) preserves both phases. Common-term p95 was 222 ms without writers and 153 ms in the later, warmed phase with writes. Writers committed 8,100 events during the timed read window, about 1,327 events/s. The phases were not counterbalanced, so this neither shows that writes make reads faster nor establishes a production concurrency budget. The idle sample exceeded the 200 ms target; search headroom at 1M depends on term frequency and cache state.

## Index alternatives

The 100k comparison clones actual seed rows into transaction-local tables and runs one competing index at a time. These probes do **not** have the serving policy join, competing live indexes, cold-cache or concurrency coverage. `checkout timeout` produced 2,870 matches under both tested plaintext predicates; FTS and substring matches do not generally have the same semantics.

| 100k local probe | p50 / p95, ms | Index size | Observation |
|---|---:|---:|---|
| Reverse ref: normalized B-tree | 0.17 / 0.26 | 2.06 MiB | Same four hits as JSONB; also supports explicit forward rows |
| Reverse ref: JSONB GIN | 0.22 / 0.28 | 1.05 MiB | Comparable reverse p95 with a smaller dedicated index |
| Time: B-tree | 0.16 / 0.18 | 7.38 MiB | Ordered stop at page size |
| Time: BRIN | 2.37 / 2.72 | 32 KiB | Lossy recheck and sort |
| Type: generic prefix B-tree | 0.27 / 0.31 | 10.27 MiB | General prefix access; top-N sort |
| Type: fixed GitHub partial B-tree | 0.15 / 0.23 | 2.48 MiB | Faster for this literal, does not help other prefixes |
| Plaintext English FTS GIN | 10.71 / 11.85 | 6.92 MiB | Stemming; not a sealed-field option |
| Plaintext AND-substring trigram GIN | 29.43 / 30.49 | 27.89 MiB | Larger and slower here; semantics differ |

## Quality against fixture truth

Expected nodes include ticket, agent session if applicable, PR, commit, CI, review, merge, deploy and relevant Slack messages. Expected directed edges include relation and basis, with a subject ref expanded to visible lifecycle events for that subject. The scored exact path subset is deploy → PR → session → ticket (or PR → ticket for human PRs) and deploy → commit. No titles, embeddings or names are used as truth. Fixture precision and recall measure traversal and trust decisions over supplied refs, not the ability to extract refs from source payloads or resolve who a source account belongs to. Ref extraction and identity resolution need a separate linking spike.

| Traversal at 100k and 1M | Node precision / recall | Edge precision / recall |
|---|---:|---:|
| All refs, including derived bridges | 82.86% / 100% (2,900 TP, 600 FP) | 81.13% / 100% (4,300 TP, 1,000 FP) |
| Asserted and verified bridges | 99.08% / 100% (2,900 TP, 27 FP) | 98.76% / 100% (4,300 TP, 54 FP) |

The bounded trusted walk found all 1,100 nominated edges. The remaining errors came from deliberately wrong asserted Slack links; excluding assertions entirely would also lose useful discussion and provenance. At both scales, the P0 matcher found all 100 positives, excluded all 200 controls (P1 with misleading P0, human P0 without a session), and recovered all 100 expected costs. The 1M run adds noise but scores the same 300 chains. This does not validate real adapter verification or show that the scores generalize to customer traffic.

## Questions before production

1. Should the default chain omit weak bridges as here, with an explicitly labeled discovery mode, or should the UI let users opt into weak context per ref?
2. Which adapter-signed evidence is enough to call a ship path verified for squash/rebase, multi-PR deployments, and reruns? Decide whether a late link should trigger a historical deploy and where the replay cutoff belongs.
3. Is exact all-word matching enough for launch? Decide what deliberate absence of typo/stem search should look like in the UI before adding anything that exposes more sealed content.
4. What is the hottest acceptable organization and concurrency mix? Before selecting a database split, re-run under concurrent ingest/read, cold cache, a large real workload, source policy, encryption overhead, retention vacuum, and production-like storage. Do not infer a production p95 or a ClickHouse migration from this spike alone.
5. How should the [plan §7 timeline](https://github.com/charlietlamb/avazal/blob/adf3e7df66560f4162c321efd3719be858f6a635/docs/ledger/plan.md#7-reads-the-public-contract) group chains and report their latest state? The spike paginates touched subjects by their newest matching event and returns each subject’s latest visible state as of the cursor and upper time bound. One chain can contain several subjects, so grouping one subject page at a time can split a chain across pages and miss changes on related subjects. Keep the measured `(occurred_at, id)` keyset as the subject timeline primitive, so a cheap, bounded page does not depend on graph traversal. Test grouping separately after defining a stable, org-scoped chain ID and its merge rules, a group order by newest matching event with chain ID as the tie-breaker, and explicit group and traversal caps that surface truncation.
