# Ledger performance follow-up

This audit follows [#1672](https://github.com/charlietlamb/avazal/pull/1672) and [#1674](https://github.com/charlietlamb/avazal/pull/1674). All measurements used local synthetic data. They do not establish signed-in production latency.

## Uncovered Ledger paths

Four runs restored the same synthetic snapshot (50,444 event rows, 3,000 asks, 4,612 work items) into private local PostgreSQL. The private benchmark instance disables WAL durability settings, so write results are not production durability measurements. Each sampled 100 reads or 30 writes after 10 warm-ups. Set `SNAPSHOT` to a synthetic snapshot directory created by the existing Ledger benchmark on the same schema; omit `--snapshot` to generate a new fixture.

```sh
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL -u E2E_OFFLINE_ALLOW \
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

The target timings above are for Linear; see the expanded provider baselines below. Live provider APIs, redirects, OAuth exchange and signed-in production behavior are outside these local timings. The endpoint bench also writes EXPLAIN JSON for recorded statements. In the first three runs, the source-removal edge update took about 22–24 ms in the replayed plan and the Linear target-list install lookup took about 8–12 ms. The Expanded B artifact contains 87 statements. Its slowest replays were the source-removal edge update (29.9 ms), the latest-event lookup used by source mutations (20.5 ms), and a subject lookup captured during the GitHub intake probe (13.8 ms). These are standalone replays, not per-request spans. Some runs logged a background fire-claim deadlock (`40P01`); all sampled ingress requests still completed and their deliveries mapped to events. SQL statement counts come from one instrumented request per scenario; ingress worker activity can overlap that probe.

## Expanded provider target lists and Inbox sensitivity

Two independent passes per suite restored the same synthetic snapshot (50,284 events, 3,000 asks, 4,572 work items) into private PostgreSQL. Reads used 100 timed requests after 10 warm-ups; the Inbox write/read-back cycle used 30 after 10. Both passes used the final runner: restore first, workers second, outbound traffic guarded, and judges disabled. They are repeat baselines, not before/after comparisons. Run each command twice with a distinct `--label` and the same `--snapshot "$SNAPSHOT"`.

```sh
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL -u E2E_OFFLINE_ALLOW \
  E2E_SERVICES=private bun run bench:ledger --snapshot "$SNAPSHOT" \
  --endpoints --only '^targets\.list' --writes 0 --runs 100 --warmup 10
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL -u E2E_OFFLINE_ALLOW \
  E2E_SERVICES=private bun run bench:ledger --snapshot "$SNAPSHOT" \
  --sensitivity --only '^inbox\.settings' --runs 100 --writes 30 --warmup 10
```

| Scenario | A p50 / p95 (ms) | B p50 / p95 (ms) | SQL statements per probe |
| --- | ---: | ---: | ---: |
| targets.list Linear | 16.1 / 20.7 | 16.2 / 22.2 | 8 |
| targets.list Linear disconnected | 15.2 / 17.6 | 14.0 / 16.5 | 7 |
| targets.list GitHub | 15.1 / 17.1 | 17.4 / 71.2 | 9 |
| targets.list Slack personal | 6.3 / 11.8 | 8.0 / 17.8 | 9 |
| targets.list Slack organization | 5.6 / 9.8 | 7.6 / 14.3 | 9 |
| targets.list Gmail | 2.5 / 7.6 | 2.6 / 8.2 | 7 |
| inbox.settings default | 4.1 / 34.0 | 2.7 / 28.5 | 5 |
| inbox.tune | 4.8 / 11.7 | 3.4 / 9.3 | 6 |
| inbox.settings saved | 4.4 / 9.6 | 2.6 / 8.4 | 5 |

The GitHub installation-token and repository requests hit a loopback fake and list two repos, one recorded. Slack's fake serves distinct user/bot calls: two public channels (one recorded), plus one private channel for the personal list only. Gmail uses a local connected mailbox and the built-in label list, not Gmail sync or a live Google list. The Inbox cycle alternates `all` and `balanced` from a default of `quiet`; it validates the write response and the immediate saved-settings read. It does not measure nonempty tuning notes or judge-assisted picks. GitHub and Linear target listing also ran a source-status lookup that was not used in the list response. The GitHub negative event lookup sequentially scanned 50,284 rows (3,618 shared buffer hits); the source-detail statement replay took 8.1–8.5 ms for GitHub and 10.7–11.0 ms for Linear. These are standalone plans and a candidate for follow-up, not request spans or a measured optimization.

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

## Realtime long-poll through the web proxy

With a local production web build in place, run from the repository root:

```sh
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL -u E2E_OFFLINE_ALLOW \
  E2E_SERVICES=private bash scripts/e2e/services.sh \
  bun apps/ledger-api/bench/bench-watch.ts
```

The benchmark starts the built Node web server and a real local Ledger API on loopback. Each wake parks a signed-in watch for 250 ms, appends a synthetic note, and checks that the response advances to the appended watermark before the five-second watch timeout. It records both the interval from append acknowledgement and the full request. A separate idle run checks that the watermark stays unchanged and the request holds for the full 25 seconds. This measures one watcher over the local proxy, not browser rendering, production latency or concurrent fan-out. The client verifies the watch is still pending when it appends; it does not instrument the exact point at which PostgreSQL notifications are subscribed.

| Scenario | Samples | p50 (ms) | p95 (ms) |
| --- | ---: | ---: | ---: |
| Wake from append acknowledgement | 20 | 156.8 | 161.7 |
| Whole wake request | 20 | 416.7 | 422.8 |
| Idle request (25 s hold) | 3 | 25,013.9 | 25,022.6 |

Three wake warm-ups are excluded. A repeat of the full run measured p95 of 157.3 ms from acknowledgement and 424.4 ms for the full wake request. The idle p95 is the maximum of just three samples per run; it is a timeout check, not a stable tail estimate.

## Repeatable dashboard pages

```sh
env -u E2E_ADMIN_URL -u LOCALSTACK_URL -u TEST_DATABASE_URL -u E2E_OFFLINE_ALLOW \
  E2E_OFFLINE=1 E2E_LEDGER_LIVE=1 E2E_SERVICES=private PERF_SEED=1 PERF_RUNS=5 \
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

Omit `PERF_ONLY` to run the interactive dashboard sequence (sidebar navigation, Settings entry and return, Log search, scroll and idle).

### Sessions, API keys, People and Data

Use the same dashboard command with `E2E_OFFLINE=1` and `PERF_SETTINGS_NAV=1` and `PERF_ONLY='^/settings/(sessions|api-keys)$'` for the signed-in fixture. For People and Data, use `VITE_DEMO_SITE=true PERF_DEMO=1` with a fresh demo build, omit `PERF_SEED`, and select `^/settings/(people|data)$`. Those boards are gated by sample data and redirect to Log in the signed-in build; the demo measures built-in data, not authenticated People or Data requests.

| Page / pass | Fixture | Cold / warm ready median (ms) | First / repeat navigation median (ms) |
| --- | --- | ---: | ---: |
| Sessions A | Signed-in | 1429.4 / 773.6 | 228.2 / 84.5 |
| Sessions B | Signed-in | 1473.6 / 771.9 | 201.2 / 79.0 |
| API keys A | Signed-in | 1477.2 / 747.8 | 321.8 / 88.3 |
| API keys B | Signed-in | 1459.1 / 736.6 | 218.6 / 83.0 |
| People A | Demo | 1484.5 / 855.7 | 221.7 / 90.5 |
| People B | Demo | 1426.9 / 798.2 | 214.7 / 92.2 |
| Data A | Demo | 1371.5 / 828.8 | 197.6 / 88.0 |
| Data B | Demo | 1351.0 / 804.2 | 193.9 / 92.9 |

Each pass completed five runs over local HTTP/1.1 with 4× CPU throttling and 100 ms added RTT. All sampled page loads and navigation had zero layout shift. These are baselines and repeats, not before/after UI changes.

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

## Inbox visibility and identity SQL trial

A separate trial reused the event fetched by the visibility check and resolved identities once per distinct actor. Across two restores per variant on the same synthetic snapshot, the standalone query went from 29.2–34.9 ms to 12.2–14.2 ms, with about 60% fewer shared buffer hits. The plan removed 500 duplicate event reads and reduced identity lookups from 1,500 to 231. Visibility still ran before the unchanged 500-ask cap.

| Request (100 alternating samples per variant) | Baseline p50 / p95 (ms) | Trial p50 / p95 (ms) |
| --- | ---: | ---: |
| `inbox.list needsYou` | 174.1 / 248.5 | 158.6 / 223.8 |
| `inbox.list waiting` | 151.2 / 176.4 | 136.1 / 166.1 |

Responses were byte-identical in both sampled groups. The waiting fixture returned no items, and independent runs did not show a consistent waiting p95 improvement. The heavier needs-you fixture still missed the 150 ms goal. The measured SQL gain is worth following up, but no production Inbox query change is included: the paired timings are not broad privacy or endpoint-tail proof, and the benchmark-only merge must not trigger a deployment. A populated waiting fixture and a full visibility/identity regression run are the next checks for a separately authorized product change.

## Trigger-claim startup deadlocks

Earlier local snapshot runs logged PostgreSQL `40P01` from `FireDispatch.claim` about 1.1 seconds after worker startup. A smoke run logged a deadlocked intake claim and a Slack status read instead. The affected provider benchmarks completed and verified mapped deliveries; that proves intake recovery, not trigger recovery. The failed fire claim is not retried in place: the worker stays alive and claims again on a later notification, reconnect, or 30-second fallback, but the logs do not verify a subsequent successful fire claim.

The snapshot contains no fires or triggers. A private PostgreSQL replay with lock logging captured the actual cycle: the fire claim (`UPDATE ledger.fires` joined to `ledger.events`) waited for an `AccessShareLock` held by the benchmark restore, and the restore's per-table `TRUNCATE … CASCADE` waited for an `AccessExclusiveLock` blocked by the claim. The local Ledger endpoint benchmark now restores after schema setup and before starting workers. Five consecutive private snapshot smoke runs completed with no deadlock in either the benchmark output or PostgreSQL log. This removes the observed overlap; it is not a change to fire claiming or evidence about production deadlocks.

## Linker seed interruption

The earlier `bun --cwd apps/web run perf:ledger-pages` run configured 2,000 chain creates, 20,000 updates and 300 actors. It seeded the Inbox scenario board, then lost the local API connection while posting chain creates in 50-item batches, before the seed printed `seeded 2000 chains`. The last server log showed 19 judge steps over 2.347 seconds using the fake `jev-memory` model, with 1–11 candidates per step. The seed failed before sending its follow-up updates.

The historical log did not capture the API process exit status. A private replay reproduced the client’s connection refusal through `api.localhost` on Bun 1.3.14 while health returned 200 on numeric loopback; the same create batch returned 202 on numeric loopback with the link judge both on and off. That makes loopback resolution the leading explanation for the original connection refusal, not a confirmed crash or OOM. With the client pointed at numeric loopback, two private replays, one with the fake linker judge enabled and one with it disabled, each accepted all 40 create batches. The later update stage stopped at HTTP 503 (`Server busy`) after 16 and 50 accepted update batches, respectively. The API logged its 850 MiB memory guard shedding requests in both runs; observed peak RSS was about 870 MiB and 900 MiB respectively. The API was alive at explicit teardown, and observed OOM counters did not increase. These replays show local overload shedding with or without judge calls, not the original connection failure or an OOM. Acceptance did not imply all work had drained: the last queue snapshots showed 401 and 551 pending link jobs. The organization watermark row lock dominated sampled SQL time in both replays (about 22 s and 16 s aggregate, not request latency). Neither replay completed the 20,000 updates. No linker changes are included here.

## Remaining coverage

- Provider baselines do not cover OAuth, live provider latency, pagination or large provider catalogs. Target lists are only measured for the supported Linear, GitHub, Slack and Gmail cases above; no other source types are inferred from those results.
- Inbox sensitivity with nonempty notes or judge-assisted picks remains unmeasured. Inbox p95 remains above target; a populated waiting fixture is still needed to evaluate the SQL trial.
- Settings People and Data are demo-only; signed-in timings are unavailable while those routes redirect. The long-poll benchmark does not measure browser refresh, notification subscription readiness or concurrent fan-out.
- No signed-in production timing, including the sub-two-second realtime goal, was verified. The local background trigger deadlocks and the separate linker seed interruption have not been established as production regressions.

## Migration caveat

Migration `0040_perf_indexes` uses plain `CREATE INDEX` inside Drizzle's migration transaction. Reads continue; writes to `asks` and `work_items` can wait while the indexes are built. The audit does not establish the production lock duration.
