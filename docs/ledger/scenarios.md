# Ledger scenario lab

Scoring found a caption-only Slack → PR proposal. The lab then simulated a person accepting it, which attached the thread and let the close trigger surface the two review asks. The judge did not recover the identifier-free paraphrase: retrieval never sent it a candidate. These are reasons to test suggestions with human review, not to use model scores to auto-join work or block ingestion.

The native-versus-projected chain gap is **not a linker lift**. In the original run native chains passed 3/16 and the projection passed 14/16 in **every** mode. The gap included the projection's grouping rules, deterministic `Fixes …` extraction and human corrections scripted by the lab. The mode-by-mode comparison below isolates the incremental changes; case A now also measures the downstream effect of an actual proposal being available for review.

## What ran

A corpus written independently of the linker supplies the expected outcomes. The full suite ran against **100,000** noisy seed events, including 43,555 in the scenario org. A, C, E, F and H repeated against **1,000,000**, including 448,962 in the same org. At both scales the runner selected 100 older events from native search as background context; only scenario deliveries were linker sources. The 1M fixture is a **reads-under-load** test: it links only the scenario sources with the bounded context shown in the results, not the million seeded events. The separate cost sample is not a throughput benchmark either.

The lab uses #1217 at `ac2a110`, its seed and its Postgres EventStore. It sends signed, normalized GitHub/Slack/Linear-shaped events to the loopback webhook and the agent event to the native HTTP log operation. The webhook is an opt-in lab adapter, not a provider parser. Each event is written once and fed to isolated per-mode projections; duplicate delivery is not sent through the linker again. Human link corrections write only to the lab journal. People and their corrections are test setup against the spike's identity table, not a production correction API. Detailed chain, search, person lookup and person timeline call the native HTTP API. Work-grouped timeline and projected chain are lab reads; projected triggers call a disposable Postgres dedupe journal, while the runner separately records the existing native EventStore deploy matcher.

Modes on linker `4a002ae471e0ac1a016402519cb28e03bcba3e0a`: deterministic extraction, extraction plus scoring, then scoring plus either the linker's fake judge or real Jev 1.13.0. Jev runs one candidate group per request and concurrency one. A group can contain related questions, such as choices for one identity. Separate groups are never batched: both auditors' controlled tests saved 24–28% input with batching but found score shifts up to 0.19, threshold flips at 0.5, 0.7 and 0.9, and order effects. Keep independent candidate groups in single calls near thresholds; batch scores are not interchangeable with single-call scores.

Full evidence: [100k JSON](../../packages/ledger/scenarios/results/100k.json) and [sampled 1M JSON](../../packages/ledger/scenarios/results/1m-sample.json). Each step records its expected and actual values, inputs/events returned by the APIs, timed observations and the producer's decisions. The final per-mode histories record appended link rows with tier, operation and local revision; each delivery also captures active links, member sets, shared touches and lifecycle. Failed expectations are part of the result, not suppressed to make the run succeed.

## Expected versus observed

The score columns count passing checkpoint and page assertions. Chain checks require the expected subjects, exclude named decoys, and fail on a truncated native chain. Search checks apply the same set predicates to the first page and retain its cursor in the result; they don't claim that an excluded subject is absent from all later pages. Person lookups compare exact unordered IDs; person and work-item pages compare exact ordered subjects and continuation flags.

<!-- SCORE_TABLE -->

<!-- ABLATION_TABLE -->

- **A — Missed feedback.** Expected the caption to propose Slack → PR, then a confirmed thread/PR/ticket group to expose the two asks after the final commit. Deterministic extraction got PR → ticket only; scoring added the inferred caption link, which remained out of the trusted chain. The confirmation is now conditional on an active inferred proposal for those exact endpoints and relation. No proposal means no confirmation, no close trigger and no attached asks. When scoring proposes the edge and the simulated reviewer confirms it, the projected chain contains all three and the trigger fires once with `move-tax-section` and `prefill-address`, not the earlier bypass ask. Independent native search still finds the address ask even without a work link. Native chains returned only the PR events. The prototype uses an after-last-commit question heuristic, not general ask resolution.
- **B — Long-running work.** Expected PR 107 + ticket + the first Slack thread, growing to seven members (three PRs, two Slack threads, the ticket and an agent run). Early projection had PR 107 + ticket; final projection had six members, missing the warehouse thread, and lacked the expected extracted PR 126 → agent provenance edge. The native chain from the ticket did return the agent but omitted the PRs and Slack threads. Native detailed search matched the agent token and cost payload; person lookup/timeline passed. No trigger fired.
- **C — Shared deployment.** Expected five separate PR/ticket work items, each touched by the release. The projection kept the five pairs separate, and the projected deployment chain traversed the manifest to all five. Native chain reached the five PRs but not their tickets. The projected release trigger fired once; the native matcher did not fire on these asserted manifest refs. The producer's own work-item proposal is not the basis of the passing projection check.
- **D — Decoys and revert.** The original fixture used a same-title, same-number PR in another repo and a passive URL mention. The audit fixture also probes an unrelated queue item with a bare PR number, equal branch names in two repos, a same-repo recycled branch, and a branch-only agent session without repo context. The `reverts` expectation still tests for a traversable, non-grouping reversal, not simply a generic link. <!-- DECOY_OBSERVATION -->
- **E — Paraphrase.** Expected an inferred Slack → PR proposal without making it visible in the trusted chain or firing on merge. No mode proposed it and no request reached Jev. The projected PR/ticket group, search and person reads passed; native chain omitted the ticket. No trigger fired; this is evidence for abstention when the edge is absent, not proof that this particular inferred edge was rejected by the trigger.
- **F — Identity.** Expected two different Minas to remain separate, then the human correction to attach Slack only to Support. Native timeline and people lookup test the applied identity correction, not model quality. A separate held-out synthetic evaluation reports positive-pair shortlist recall and judge accuracy on dispatched, labeled pairs. Its decisions do not attach accounts to people in Postgres.
- **G — Out-of-order, duplicate and retraction.** Expected the trusted, confirmed PR/ticket edge to enable the first deployment, not its duplicate or the later delivery after retraction. The projection emitted exactly once, kept that historical fire, preserved an inactive confirmed row, and did not fire after retraction. Native chain reached the deployment and PR but not the human-linked ticket; the native deploy matcher emitted nothing for this lab scope.
- **H — Merge/split while paging.** Expected the old cursor to keep its original work groups, fresh reads to see a single merged item, and a later rejection to restore two groups with the export PR moved. All four grouped pages matched that behavior. The old cursor read local revision 8, a fresh merged page read 9, and a fresh split page read 10. The native chain returned only the ticket at all three checkpoints. This is not proof of production cursor semantics: the runner caches the native pages and separately pins the projection's local revision.

<!-- SURFACE_TABLE -->

## Projection fidelity

This is a disposable lab read model, not the production projection:

- The adapter retains the current producer's `organizationId` and counts invalid assertions against the pinned producer schema. The lab still decodes, normalizes and stores edges against its own looser schema; the diagnostic does not gate lab publication. It does not use producer work items to determine pass/fail. Those outputs and the lab's link journal are recorded separately.
- The lab trusts extracted machine edges classified as grouping relations. PR-number and branch evidence are not intrinsically trustworthy: the earlier linker audit found 70–80% wrong PR-number mentions and roughly 50% branch-join precision in its fixtures. The new D checkpoints expose ambiguous numbers and branches; they do not estimate production error rates.
- A human rejection blocks the exact relation in the lab journal, not all machine relations between the same endpoints. H checks a same-relation correction only. The projection uses its own local revision, not the shared org sequence; H combines cached native pages with projection pages pinned at that revision.
- Close-ask detection is a regex filtered by the last commit; it neither resolves asks semantically nor proves that a pre-commit ask was addressed. Native reads do not consume projected corrections, and the projected trigger journal is not the native trigger contract.

<!-- PRODUCER_OBSERVATION -->

This one-org, one-group, serialized campaign is not a retest of the separate concurrent budget reservation or cross-org batching findings.

## Held-out identity

<!-- IDENTITY_TABLE -->

## Timing and Jev usage

<!-- LATENCY_TABLE -->

Timings are nearest-rank p95 in ms from single local runs. HTTP ingest includes the replay; link timings cover only created events and include the configured judge; checkpoint and page timings cover their respective probes, not per-query isolated latency. Sample sizes and warmup differ, so the table is not a scale comparison or a production SLO.

<!-- USAGE_TABLE -->

[TypeSafe pricing](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) lists $0.042 per million input tokens, free output, and no failed-request fees. Usage and computed token cost are per actual dispatch, not inferred from the number of link rows. The usage table reports the published rerun, not the earlier campaign. The guard reserves up to 65,536 input tokens before a request, disables transport retries/redirects, and stops dispatch on any ambiguous unmetered attempt; output usage is still recorded. The sample uses no long-context override. Cost estimates exclude non-model infrastructure.

<!-- COST_TABLE -->

These are assumption-dependent synthetic estimates, not bounds or billing forecasts. Production cost depends on what is eligible, candidate retrieval, when candidates change, and review policy. Instrument those rates and deduplicate unchanged decisions before extrapolating to real workloads.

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
docker run -d --name ledger-lab-test-db -p 127.0.0.1:5447:5432 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ledger_spike postgres:18.3-alpine
until docker exec ledger-lab-test-db pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done
docker exec -i ledger-lab-test-db psql -U postgres -d ledger_spike -v ON_ERROR_STOP=1 \
  < packages/ledger/src/postgres/schema.sql
LEDGER_TEST_POSTGRES=1 LEDGER_DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5447/ledger_spike" \
  bun --no-env-file test packages/ledger apps/ledger-api
```

<!-- TEST_COUNTS -->
