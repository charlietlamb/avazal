# Ledger scenario lab

The disposable projection exposed the two missed review asks at ticket close **after a person confirmed the Slack thread belonged to the work**. The native chain API could not see that correction. Scoring found the caption-only proposal without Jev, and the identifier-free paraphrase never reached Jev. This is evidence for a reviewable suggestions path, not for auto-joining or for adding a model to the write path.

## What ran

A corpus written independently of the linker supplies the expected outcomes. The full suite ran against **100,000** noisy seed events, including 43,555 in the scenario org. A, C, E, F and H repeated against **1,000,000**, including 448,962 in the same org. At both scales the runner selected 100 older events from native search as background context; only scenario deliveries were linker sources. The large fixture exercises real reads and candidate retrieval under noise; it is **not** a million-event linking or judge load test.

The lab uses #1217 at `ac2a110`, its seed and its Postgres EventStore. It sends signed, normalized GitHub/Slack/Linear-shaped events to the loopback webhook and the agent event to the native HTTP log operation. The webhook is an opt-in lab adapter, not a provider parser. Each event is written once and fed to isolated per-mode projections; duplicate delivery is not sent through the linker again. Human link corrections write only to the lab journal. People and their corrections are test setup against the spike's identity table, not a production correction API. Detailed chain, search, person lookup and person timeline call the native HTTP API. Work-grouped timeline and projected chain are lab reads; projected triggers call a disposable Postgres dedupe journal, while the runner separately records the existing native EventStore deploy matcher.

Modes on linker `72cfee6317e8b172cbd7884d113f2414ce0dcc51`: deterministic extraction, then extraction plus scoring, then scoring plus the linker's fake judge or real Jev 1.13.0. The pre-fix linker used one group per request and concurrency one, and the lab used its own serialized budget guard. The runner replays each growing scenario prefix to observe state at every step. Vendor calls include repeated decisions across prefixes; neither that frequency nor the selected cases are representative of production traffic.

Full evidence: [100k JSON](../../packages/ledger/scenarios/results/100k.json) and [sampled 1M JSON](../../packages/ledger/scenarios/results/1m-sample.json). Each step records its expected and actual values, inputs/events returned by the APIs, timed observations and the producer's decisions. The final per-mode histories record appended link rows with tier, operation and local revision; each delivery also captures active links, member sets, shared touches and lifecycle. Failed expectations are part of the result, not suppressed to make the run succeed.

## Expected versus observed

The score columns count passing checkpoint and page assertions. All 61 deliveries in the full run matched the expected write outcome, including one duplicate; all 38 in the sample were created. Chain checks require the expected subjects, exclude named decoys, and fail on a truncated native chain. Search checks apply the same set predicates to the first page and retain its cursor in the result; they don't claim that an excluded subject is absent from all later pages. Person lookups compare exact unordered IDs; person and work-item pages compare exact ordered subjects and continuation flags.

| Fixture | Scenario | deterministic | scoring | fake | jev |
| --- | --- | --- | --- | --- | --- |
| 100k | a-missed-feedback | 14/17 | 15/17 | 15/17 | 15/17 |
| 100k | b-long-running-work | 7/14 | 7/14 | 7/14 | 7/14 |
| 100k | c-shared-deployment | 14/16 | 14/16 | 14/16 | 14/16 |
| 100k | d-decoys | 13/17 | 13/17 | 13/17 | 13/17 |
| 100k | e-paraphrase | 7/10 | 7/10 | 7/10 | 7/10 |
| 100k | f-ambiguous-identity | 20/20 | 20/20 | 20/20 | 20/20 |
| 100k | g-delivery-corrections | 17/18 | 17/18 | 17/18 | 17/18 |
| 100k | h-paging-corrections | 15/18 | 15/18 | 15/18 | 15/18 |
| 1M sample | a-missed-feedback | 14/17 | 15/17 | 15/17 | 15/17 |
| 1M sample | c-shared-deployment | 14/16 | 14/16 | 14/16 | 14/16 |
| 1M sample | e-paraphrase | 7/10 | 7/10 | 7/10 | 7/10 |
| 1M sample | f-ambiguous-identity | 20/20 | 20/20 | 20/20 | 20/20 |
| 1M sample | h-paging-corrections | 15/18 | 15/18 | 15/18 | 15/18 |

- **A — Missed feedback.** Expected the caption to propose Slack → PR, then a confirmed thread/PR/ticket group to expose the two asks after the final commit. Deterministic extraction got PR → ticket only; scoring added the inferred caption link, which remained out of the trusted chain. After human confirmation the projected chain contained all three, search found the address ask, and the trigger fired once at ticket close with `move-tax-section` and `prefill-address`, not the earlier bypass ask. Native chains returned only the PR events. The prototype uses an after-last-commit question heuristic, not general ask resolution.
- **B — Long-running work.** Expected PR 107 + ticket + the first Slack thread, growing to seven members (three PRs, two Slack threads, the ticket and an agent run). Early projection had PR 107 + ticket; final projection had six members, missing the warehouse thread, and lacked the expected extracted PR 126 → agent provenance edge. The native chain from the ticket did return the agent but omitted the PRs and Slack threads. Native detailed search matched the agent token and cost payload; person lookup/timeline passed. No trigger fired.
- **C — Shared deployment.** Expected five separate PR/ticket work items, each touched by the release. The projection kept the five pairs separate, and the projected deployment chain traversed the manifest to all five. Native chain reached the five PRs but not their tickets. The projected release trigger fired once; the native matcher did not fire on these asserted manifest refs. The producer's own work-item proposal is not the basis of the passing projection check.
- **D — Decoys and revert.** The projection kept the same-title, same-number PR in the other repo separate and recorded the passive Slack link as a non-bridging extracted mention. The expected `reverts` relation was missing, and the revert PR joined the original PR/ticket group instead of remaining separate. The pinned linker's relation enum does not include `reverts`. Native chains omitted the desired text-derived links. Search and person reads passed; nothing fired.
- **E — Paraphrase.** Expected an inferred Slack → PR proposal without making it visible in the trusted chain or firing on merge. No mode proposed it and no request reached Jev. The projected PR/ticket group, search and person reads passed; native chain omitted the ticket. No trigger fired; this is evidence for abstention when the edge is absent, not proof that this particular inferred edge was rejected by the trigger.
- **F — Identity.** Expected two different Minas to remain separate, then the human correction to attach Slack only to Support. Native timelines and people lookup behaved accordingly; the ambiguous account was unassigned before correction, and Jev chose neither person. Search found the two required handoff subjects and excluded the platform PR. Background results filled the first page at both scales; the probe makes no claim about later pages. No work link or trigger was emitted.
- **G — Out-of-order, duplicate and retraction.** Expected the trusted, confirmed PR/ticket edge to enable the first deployment, not its duplicate or the later delivery after retraction. The projection emitted exactly once, kept that historical fire, preserved an inactive confirmed row, and did not fire after retraction. Native chain reached the deployment and PR but not the human-linked ticket; the native deploy matcher emitted nothing for this lab scope.
- **H — Merge/split while paging.** Expected the old cursor to keep its original work groups, fresh reads to see a single merged item, and a later rejection to restore two groups with the export PR moved. All four grouped pages matched that behavior. The old cursor read local revision 8, a fresh merged page read 9, and a fresh split page read 10. The native chain returned only the ticket at all three checkpoints. This is not proof of production cursor semantics: the runner caches the native pages and separately pins the projection's local revision.

Jev-mode read checks by surface (passed / attempted):

| Fixture | Native chain | Projected chain | Native search | People | Native timeline | Projected timeline |
| --- | --- | --- | --- | --- | --- | --- |
| 100k | 3/16 | 14/16 | 8/8 | 11/11 | 10/10 | 4/4 |
| 1M sample | 1/9 | 9/9 | 5/5 | 8/8 | 7/7 | 4/4 |

## Link journal and producer failures

| 100k scenario | Deterministic | Scoring | Fake | Jev |
| --- | --- | --- | --- | --- |
| a-missed-feedback | extracted+1, confirmed+1 | extracted+1, inferred+3, confirmed+1 | extracted+1, inferred+4, confirmed+1 | extracted+1, inferred+3, confirmed+1 |
| b-long-running-work | asserted+1, extracted+6 | asserted+1, extracted+6, inferred+3 | asserted+1, extracted+6, inferred+3 | asserted+1, extracted+6, inferred+9 |
| c-shared-deployment | asserted+5, extracted+10 | asserted+5, extracted+10 | asserted+5, extracted+10 | asserted+5, extracted+10 |
| d-decoys | extracted+4 | extracted+4 | extracted+4 | extracted+4 |
| e-paraphrase | extracted+1 | extracted+1 | extracted+1 | extracted+1 |
| f-ambiguous-identity | — | — | — | — |
| g-delivery-corrections | asserted+2, extracted+3, confirmed+1, confirmed−1 | asserted+2, extracted+3, confirmed+1, confirmed−1 | asserted+2, extracted+3, confirmed+1, confirmed−1 | asserted+2, extracted+3, confirmed+1, confirmed−1 |
| h-paging-corrections | extracted+3, confirmed+1, rejected−1 | extracted+3, confirmed+1, rejected−1 | extracted+3, confirmed+1, rejected−1 | extracted+3, confirmed+1, rejected−1 |

Jev changed some inferred rows without improving any scored expectation versus scoring. The link journal above counts appended rows, not unique live links: inferred rows can be superseded, and the retracted rows are retained. The JSON preserves exact keys, endpoint subjects, confidence and evidence.

The pinned producer failed its own assertion schema in fake and Jev modes. Its version string contains the judge model name and exceeds the producer's 40-character maximum; the string is 41 characters for Jev. `invalidProducerRows` counts rejected source assertions **at each prefix**, including background-derived output; summing repeats is not the number of unique bad links. For example, the 100k missed-feedback run reached 48 invalid producer assertions in one prefix in each judged mode. The lab retains this diagnostic and original producer output. The disposable journal uses its own schema and normalizes scenario event endpoints to subjects so that human corrections and machine proposals share a key. A passing projection check is not validation of the linker's rows or clustering.

Separate audit findings on the same pin were budget overspend under concurrency, cross-org batching with multiple groups, cross-repo joins on equal branch names, producer work groups joined by `ships` refs, and producer grouping ignoring a human rejection. This lab did not rerun those multi-tenant/concurrent reproducers; it ran one org, one group and one request at a time. C/H prove the behavior of the disposable projection and don't clear those findings. No linker-owned code was changed.

## Timing and Jev usage

| Fixture | Mode | HTTP ingest | Linker | Checkpoint | Timeline page |
| --- | --- | --- | --- | --- | --- |
| 100k | deterministic | 13.7 | 7.8 | 22.1 | 7.9 |
| 100k | scoring | 13.7 | 11.2 | 21.6 | 6.8 |
| 100k | fake | 13.7 | 11.1 | 21.2 | 7.4 |
| 100k | jev | 13.7 | 89.4 | 20.9 | 7.7 |
| 1M sample | deterministic | 14.4 | 6.9 | 216.3 | 6.8 |
| 1M sample | scoring | 14.4 | 10.7 | 76.8 | 8.4 |
| 1M sample | fake | 14.4 | 10.7 | 76.8 | 10.5 |
| 1M sample | jev | 14.4 | 77.5 | 76.2 | 6.4 |

Timings are nearest-rank p95 in ms from single local runs. HTTP ingest includes the replay; link timings cover only created events and include the configured judge; checkpoint and page timings cover their respective probes, not per-query isolated latency. Sample sizes and warmup differ, so the table is not a scale comparison or a production SLO.

| Fixture | Calls | Questions | Input tokens | Output tokens | Unmetered | Computed USD |
| --- | --- | --- | --- | --- | --- | --- |
| 100k | 28 | 29 | 15612 | 666 | 0 | $0.000655704 |
| 1M sample | 14 | 15 | 6992 | 330 | 0 | $0.000293664 |

The recorded campaign made 42 calls for $0.000949368, with 0 reported failures and no retries. Link decisions accounted for 18 calls and 11,034 input / 432 output tokens; identity decisions accounted for 24 calls and 11,570 input / 564 output tokens. The full run spent most of its input tokens on long-running work and the shared deployment; the 1M sample concentrated on repeated identity checks.

| 100k scenario with Jev calls | Calls | Input | Output |
| --- | --- | --- | --- |
| a-missed-feedback | 2 | 1207 | 48 |
| b-long-running-work | 9 | 5750 | 216 |
| c-shared-deployment | 11 | 5159 | 242 |
| d-decoys | 5 | 2870 | 120 |
| f-ambiguous-identity | 1 | 626 | 40 |

[TypeSafe pricing](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) lists $0.042 per million input tokens, free output, and no failed-request fees. Usage and computed token cost are per actual dispatch, not inferred from the number of link rows. The usage table reports the published rerun, not the earlier campaign. The guard reserves up to 65,536 input tokens before a request, disables transport retries/redirects, and stops dispatch on any ambiguous unmetered attempt; output usage is still recorded. The sample uses no long-context override. Cost estimates exclude non-model infrastructure.

| Fixture | Mix | Questions / 1k raw | Calls / 1k raw | USD / 1k raw | 5k/day / month | 50k/day / month | 500k/day / month |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 100k | fixture mix | 0.66491 | 0.64198 | $0.000015034 | $0.00225509 | $0.02255087 | $0.22550866 |
| 100k | all eligible | 483.33 | 466.67 | $0.010928400 | $1.63926 | $16.3926 | $163.926 |
| 1M sample | fixture mix | 0.033408 | 0.03118 | $0.000000654 | $0.00009811 | $0.00098106 | $0.0098106 |
| 1M sample | all eligible | 394.74 | 368.42 | $0.007728000 | $1.1592 | $11.592 | $115.92 |

“Fixture mix” dilutes the observed cases across the **hot org's** seeded background, which was not judged; “all eligible” treats every event as drawn from the selected scenario mix. These are illustrative assumptions, not lower/upper statistical bounds and not org billing forecasts. Production cost depends on eligible-event density, shortlist recall, overlap between prefixes, and per-org review policy. Instrument candidate/eligibility rates and idempotent per-case caching first. A nightly or close-time pass can avoid rejudging every edit, but its effectiveness should be tested against late feedback before choosing it. Do not batch across orgs; any within-org batching should be checked against individual decisions before changing a threshold.

## Architecture implications

1. **One read watermark.** Put identity decisions, link assertions and work lifecycle / membership revisions in the org sequence, not the lab's independent projection revision. Atomically commit latest edges and membership at each watermark. Make chain, search, timeline and triggers consume that same versioned state; cursor tokens must pin both event and membership/identity state. The native HTTP reads in this experiment do not consume the projected corrections.
2. **Typed, auditable edges.** Distinguish trusted grouping links from traversable/non-grouping shared deploy or reversal edges and non-bridging mentions. Validate producer rows at publication, scope branch evidence by repo, and make human confirm/reject sticky. Add explicit reversal and PR-to-agent provenance coverage before treating these rows as product truth.
3. **Decouple close triggers from suggestion.** Save first; link in an org-scoped background worker. Only trusted attached evidence may fire. Persist the trigger intent, dedupe key and evaluated revision together, retain the old decision after a correction, and define what late evidence can do instead of re-firing historical actions. Expose the remaining asks as evidence for review, not as an automatic statement that all other asks were closed.
4. **Measure retrieval before tuning Jev.** A stronger judge cannot fix a paraphrase omitted before dispatch. Measure labeled shortlist recall and decoy false positives, add a bounded semantic retrieval arm if needed, then use Jev for ambiguous candidates. Require a separate opt-in/data handling decision before sending any real org text. Keep identity suggestions non-authoritative until confirmed.

## Reproduce

From an installed workspace at this PR, fetch the pinned sibling linker and check it out separately. Reuse the installed workspace dependencies so Bun resolves the same Effect/runtime packages from both trees:

```sh
git fetch origin hoplite/ledger-linking
export LEDGER_LINKER_REVISION=72cfee6317e8b172cbd7884d113f2414ce0dcc51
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
