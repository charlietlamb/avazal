# Ledger performance follow-up

This audit follows [#1672](https://github.com/charlietlamb/avazal/pull/1672). All measurements below used the local benchmark setup based on #1672, with synthetic data. They do not establish signed-in production latency.

## Uncovered Ledger paths

Four runs restored the same synthetic snapshot (50,444 event rows, 3,000 asks, 4,612 work items) into private local PostgreSQL. The private benchmark instance disables WAL durability settings, so write results are not production durability measurements. Each sampled 100 reads or 30 writes after 10 warm-ups. Set `SNAPSHOT` to a synthetic snapshot directory created by the existing Ledger benchmark on the same schema; omit `--snapshot` to generate a new fixture.

```sh
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL \
  E2E_SERVICES=private bun run bench:ledger --snapshot "$SNAPSHOT" \
  --endpoints --only '^targets\.list' --runs 100 --writes 30 --warmup 10
```

Each intake request used a signed synthetic delivery routed to a matching local installation. Timings end at HTTP 202, not when the asynchronous worker finishes. The benchmark separately verifies that all deliveries produce events. The Linear target list reads a seeded two-team catalog with one recorded team. The webhook source lifecycle creates, renames and removes an isolated source, and both expanded runs also rotate its secret and update GitHub recording scope; Linear reconnects between disconnect samples, outside the timed request.

| Scenario | A p50 / p95 (ms) | B p50 / p95 (ms) | Expanded A p50 / p95 (ms) | Expanded B p50 / p95 (ms) | SQL statements A / B / expanded A / expanded B |
| --- | ---: | ---: | ---: | ---: | ---: |
| targets.list Linear | 15.2 / 18.6 | 14.9 / 19.4 | 23.7 / 31.9 | 20.1 / 27.7 | 8 / 8 / 8 / 8 |
| targets.list Linear disconnected | — | — | 16.4 / 24.1 | 15.8 / 21.5 | — / — / 7 / 7 |
| sources.create | 22.2 / 28.0 | 24.9 / 29.6 | 32.0 / 41.4 | 32.8 / 39.6 | 15 / 15 / 15 / 15 |
| sources.update | 20.6 / 25.8 | 25.0 / 30.6 | 29.2 / 35.4 | 29.9 / 42.2 | 12 / 12 / 12 / 13 |
| sources.rotateSecret | — | — | 30.8 / 34.7 | 31.0 / 41.9 | — / — / 11 / 11 |
| sources.remove | 50.5 / 75.0 | 63.6 / 72.8 | 75.1 / 94.0 | 77.4 / 111.3 | 20 / 20 / 20 / 20 |
| sources.update GitHub scope | — | — | 38.3 / 46.2 | 40.4 / 208.9 | — / — / 16 / 16 |
| sources.disconnect Linear | 4.2 / 8.0 | 5.3 / 9.6 | 6.4 / 12.2 | 4.9 / 26.7 | 6 / 6 / 6 / 6 |
| slack ingress | 3.9 / 10.9 | 4.3 / 15.2 | 11.2 / 18.8 | 78.9 / 218.2 | 12 / 9 / 12 / 15 |
| github ingress | 2.8 / 10.7 | 4.2 / 10.2 | 6.3 / 12.1 | 67.8 / 141.0 | 8 / 8 / 14 / 48 |
| linear ingress | 2.6 / 7.4 | 3.2 / 11.2 | 10.5 / 16.6 | 77.2 / 149.8 | 9 / 8 / 22 / 16 |

Expanded B verified 40 deliveries per provider, including warm-ups. Intake acknowledgements and GitHub scope updates were markedly slower at p95 than in Expanded A. The rerun did not isolate the cause; the results show local run-to-run variability, not a measured regression.

The target timings are for Linear, not the GitHub repository, Slack channel or Gmail label variants. Live provider APIs, redirects, OAuth exchange and signed-in production behavior are outside these local timings. The endpoint bench also writes EXPLAIN JSON for recorded statements. In the first three runs, the source-removal edge update took about 22–24 ms in the replayed plan and the Linear target-list install lookup took about 8–12 ms. The Expanded B artifact contains 87 statements. Its slowest replays were the source-removal edge update (29.9 ms), the latest-event lookup used by source mutations (20.5 ms), and a subject lookup captured during the GitHub intake probe (13.8 ms). These are standalone replays, not per-request spans. Some runs logged a background fire-claim deadlock (`40P01`); all sampled ingress requests still completed and their deliveries mapped to events. SQL statement counts come from one instrumented request per scenario; ingress worker activity can overlap that probe.

## Web proxy

Build the web app in production mode (the hermetic page command below also produces a build), then run `bun apps/web/scripts/perf/proxy.ts` from the repository root. The benchmark launches that built server against a loopback fixture, alternating direct-first and proxy-first per pair. Each scenario uses 100 timed pairs after 10 warm-ups. It verifies forwarding of method, path, query, body length and the synthetic session cookie, plus expected response cookie stripping or preservation. Overhead is the percentile of per-pair differences, not the difference of percentiles. These timings isolate the proxy; provider and API processing are not measured here.

| Web path | Body (bytes) | Proxy p50 (ms) | Proxy p95 (ms) | Paired overhead p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| `/api/ledger/v1/inbox.list` | 12 | 0.85 | 1.37 | 1.21 |
| `/api/ledger/v1/inbox.list` | 65547 | 0.80 | 1.25 | 1.09 |
| `/api/ledger/auth/oauth2/authorize` | 0 | 0.49 | 0.74 | 0.70 |
| `/api/ledger/auth/oauth2/token` | 29 | 0.56 | 1.14 | 1.00 |
| `/.well-known/oauth-authorization-server/api/ledger/auth` | 0 | 0.41 | 0.96 | 0.89 |
| `/api/ledger/github/setup` | 0 | 0.32 | 0.46 | 0.40 |
| `/api/ledger/linear/setup` | 0 | 0.32 | 0.49 | 0.39 |
| `/api/ledger/linear/connect` | 0 | 0.30 | 0.49 | 0.37 |
| `/api/ledger/slack/callback` | 0 | 0.29 | 0.40 | 0.34 |
| `/api/ledger/auth/oauth2/callback/github-ledger` | 0 | 0.28 | 0.61 | 0.57 |
| `/api/ledger/auth/oauth2/callback/linear-ledger` | 0 | 0.29 | 0.70 | 0.67 |
| `/api/proxy-fixture` | 0 | 0.28 | 0.87 | 0.83 |
| `/v1/proxy-fixture` | 0 | 0.31 | 0.73 | 0.67 |
| `/workspace/proxy-fixture` | 0 | 0.31 | 0.76 | 0.62 |
| `/.well-known/proxy-fixture` | 0 | 0.31 | 0.76 | 0.72 |
| `/v1/mail/image/fixture` | 0 | 0.20 | 0.66 | 0.46 |
| `/v1/links/icon` | 0 | 0.15 | 0.20 | 0.16 |
| `/v1/links/image` | 0 | 0.16 | 0.22 | 0.18 |
| `/v1/agents/pictures/fixture` | 0 | 0.16 | 0.22 | 0.18 |
| `/v1/chat/workspaces/fixture/files/example` | 0 | 0.17 | 0.25 | 0.21 |

## Repeatable dashboard pages

```sh
E2E_LEDGER_LIVE=1 E2E_SERVICES=private PERF_SEED=1 PERF_RUNS=5 \
  PERF_ONLY='^/$|^/settings/(general|profile|members)$' \
  PERF_OUT=/tmp/dashboard-pages.json bun --cwd apps/web run perf:dashboard
```

Two independent five-run production-build Chromium passes on the hermetic stack, with 3,000 seeded events, 4× CPU throttling and 100 ms added RTT over HTTP/1.1. Cold runs use a fresh browser context per page; warm runs revisit the same URL in that context. Ready means the page's target content is visible and its busy placeholders are gone. The table shows medians from the second pass, not tail estimates; the first pass was faster across all four pages, so neither pass establishes a performance improvement. Do not compare them directly with unthrottled API timings.

| Page | Cold ready (ms) | Warm ready (ms) |
| --- | ---: | ---: |
| Log | 2471.3 | 948.4 |
| Settings → General | 1461.2 | 786.1 |
| Settings → Profile | 1736.6 | 1034.2 |
| Settings → Members | 1697.2 | 1042.0 |

All recorded Settings loads had zero layout shift; the largest cold Log shift score in the focused pass was 0.0051, and warm script transfer was zero.

A separate sweep completed all three runs on the same fixture and throttle settings. To repeat it on a fresh stack, use the command above with `PERF_RUNS=3`, `PERF_SETTINGS_NAV=1` and `PERF_ONLY='^/(|inbox|chains|people|triggers|sources|settings/(general|profile|members))$'`.

| Page | Cold ready (ms) | Warm ready (ms) |
| --- | ---: | ---: |
| Log | 2489.0 | 882.5 |
| Inbox | 1848.5 | 1000.8 |
| Chains | 1902.6 | 1038.2 |
| People | 2328.8 | 1222.6 |
| Triggers | 2857.0 | 1036.3 |
| Sources | 1944.6 | 914.5 |
| Settings → General | 1518.1 | 760.7 |
| Settings → Profile | 1763.0 | 975.4 |
| Settings → Members | 1548.9 | 1085.2 |

In the same sweep, a fresh context loaded Log, then clicked through Settings General, Profile and Members before returning to Log. The sequence ran twice in that context. All Settings loads and clicks recorded zero layout shift.

| Navigation | First click to ready (ms) | Repeat click to ready (ms) |
| --- | ---: | ---: |
| Log → Settings | 812.6 | 154.2 |
| Settings → Profile | 203.6 | 83.2 |
| Settings → Members | 224.7 | 93.9 |
| Settings → Log | 183.7 | 143.4 |

Settings Sessions, People, API keys and Data are selectable but were not sampled. Omit `PERF_ONLY` to run the interactive dashboard sequence (sidebar navigation, Settings entry and return, Log search, scroll and idle).

## Inbox shared decoding trial

A Bun CPU profile of the `needsYou` request showed time in Effect scheduling and schema parsing, as well as PostgreSQL row parsing and event envelope handling. The bounded trial changed only the event reader: synchronous Either-based decoding using the same `LedgerEvent` schema replaced the Effect wrapper for each row after its body had been opened. The trial left decryption, projection, chunk yields, caller visibility, pagination and the 500-item cap alone, and did not introduce a cache.

The four unprofiled runs restored the same snapshot on the same machine. Each timed 60 requests after 10 warm-ups using `--only '^inbox.list needsYou$' --runs 60 --warmup 10 --writes 0`. The timed request was `{"group":"needsYou","limit":25}`. All four runs returned HTTP 200, byte-identical SHA-256 `0e429256bdb757d75a26d184017348aeaba4aaf4038c115a48cb4406ba50fbf9` and 24,204 bytes, with 17 SQL statements.

| Run | p50 (ms) | p95 (ms) | p99 (ms) |
| --- | ---: | ---: | ---: |
| baseline-a | 135.8 | 164.8 | 169.6 |
| trial-a | 139.9 | 156.4 | 168.6 |
| baseline-b | 141.1 | 163.2 | 178.9 |
| trial-b | 157.3 | 196.7 | 225.2 |

The trial did not deliver a repeatable win; its second p95 was slower than both baselines. It was reverted, so the existing privacy behavior and cap are unchanged. The baseline remains above the 150 ms p95 goal. The trial validates wire parity for the timed fixture only; it is not a broader proof of a new decoding path.

## Linker seed interruption

The earlier `bun --cwd apps/web run perf:ledger-pages` run configured 2,000 chain creates, 20,000 updates and 300 actors. It seeded the Inbox scenario board, then lost the local API connection while posting chain creates in 50-item batches, before the seed printed `seeded 2000 chains`. The last server log showed 19 judge steps over 2.347 seconds using the fake `jev-memory` model, with 1–11 candidates per step. The seed failed before sending its follow-up updates.

This is evidence of a server interruption during the seed, not a confirmed OOM or a measured 2,000-chain threshold. The saved output has no process exit reason, RSS/heap trace, cgroup OOM counter or correlated PostgreSQL load. For triage, rerun the same local fixture with the fake judge enabled and then disabled. Record accepted batches, queue depth, API exit status, peak RSS and cgroup `memory.events`, plus the hottest SQL statements. Start instrumentation at the judge's `signalSubjects` path, where candidate events are opened and actor names resolved. No linker changes are included here.

## Remaining coverage

- Realtime long polling has functional browser coverage from the earlier audit, but no endpoint latency benchmark. The Inbox sensitivity read and write endpoints (`inbox.settings` and `inbox.tune`) were not timed.
- Settings Sessions, People, API keys and Data were not sampled. The target-list benchmark covers Linear only; GitHub, Slack and Gmail variants remain unmeasured.
- No signed-in production timing, including the sub-two-second realtime goal, was verified. The local background trigger deadlocks and the separate linker seed interruption have not been established as production regressions.

## Migration caveat

Migration `0040_perf_indexes` uses plain `CREATE INDEX` inside Drizzle's migration transaction. Reads continue; writes to `asks` and `work_items` can wait while the indexes are built. The audit does not establish the production lock duration.
