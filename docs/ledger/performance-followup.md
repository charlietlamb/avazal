# Ledger performance follow-up

This audit follows [#1672](https://github.com/charlietlamb/avazal/pull/1672) and [#1674](https://github.com/charlietlamb/avazal/pull/1674), with a local follow-up on the [#1677](https://github.com/charlietlamb/avazal/pull/1677) tree. All measurements used local synthetic data. They do not establish signed-in production latency.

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

## Post-#1676 local recheck

All trials below are hermetic. Product code and database schema are unchanged by this pass.

### GitHub target-list negative lookup

Two control restores each replayed a status statement with a negative `events` lookup. In both `EXPLAIN (ANALYZE, BUFFERS)` captures, the events node was a sequential scan with zero returned rows, 50,284 rows removed and 3,618 shared buffer hits. The enclosing statement took 8.1 and 9.1 ms. None of the existing event indexes has `source_id` as a key; using only their organization prefix would still filter the fixture's event rows.

The local candidate dropped only the GitHub target-list status/details call, not the scoped source lookup or installation and recording checks. It checked organization-list admin access after confirming the installation exists, preserving the 404 for an orphan source. Both after captures had eight statements instead of nine, with no event lookup at all; the 157-byte sampled response was identical across all runs. This eliminates that scan on the candidate route, not in source status for other callers.

| Snapshot run in execution order | GitHub targets p50 / p95 (ms) | Event scan in captured plans |
| --- | ---: | --- |
| Control A1 | 16.4 / 24.2 | 50,284 rows filtered |
| Candidate B1 | 8.3 / 12.1 | Absent |
| Candidate B2 | 7.6 / 12.2 | Absent |
| Control A2 | 16.2 / 21.9 | 50,284 rows filtered |

Each run restored the same snapshot and used 100 requests after 10 warm-ups, with `--endpoints --only '^targets\.list GitHub$' --writes 0` and a loopback GitHub fake. The GitHub route and connected/private source suites passed on both versions, including connected member and admin calls, cross-org 404, orphan 404, and disconnected 404. No index or product change lands here: deploying server changes is out of scope. Source status itself can still hit the same scan.

### Populated Inbox Waiting

The follow-up adds 40 synthetic ask-and-reply pairs linked to open work. Repeat the control with the earlier private benchmark command using `--populated-waiting --only '^inbox\.list (needsYou|waiting)$' --writes 0` and the same snapshot. Both timed groups returned a full 25-item page; their reported totals were 291 Needs you and 40 Waiting. Two independent restored runs each alternated 100 samples per variant per group and reversed the group order between runs. Bodies matched byte for byte on both groups. The trial reuses the visible event and batches identity lookup without moving visibility after the 500-item cap. Focused regressions cover private, disabled, restricted and erased sources, retired event versions, pinned identity across cursor pages, and a linked reply moving only its owner's item into Waiting.

| Group | Run 1 control / trial p95 (ms) | Run 2 control / trial p95 (ms) |
| --- | ---: | ---: |
| Needs you | 170.4 / 149.5 | 160.1 / 141.0 |
| Waiting | 177.5 / 153.4 | 169.4 / 144.9 |

The standalone visibility/identity SQL replay went from 27.6–29.8 ms to 10.0–10.1 ms, with shared hits dropping from 14,732–14,826 to 6,053. Both endpoint tails improved in both runs, but Waiting still missed 150 ms in one run and the current implementation misses it for both groups. An earlier candidate also failed the one-ask-query regression (two reads instead of one); a revised candidate passed that check but failed the response-budget test once before a clean Ledger API suite rerun. At that stage the measured Waiting miss ruled out shipping the candidate; the isolated rerun below supersedes that endpoint verdict. The 500-item production cap and visibility rules are unchanged.

#### Isolated AB/BA result (supersedes the endpoint verdict above)

The earlier populated trial is retained as history: one pass partly overlapped provider benchmarks and the other did not. The decisive rerun tested the exact revised candidate `9aaf9da75` against the merged #1677 control, restoring the same synthetic fixture into a private database for each variant. It ran serially in control → candidate, then candidate → control order, reversing the group order for the second pair. Each group and variant had 100 timed reads after 10 warm-ups; both groups returned 25 items per page, with 291 Needs you and 40 Waiting in the fixture.

| Group | Pair 1 control / candidate p95 (ms) | Pair 2 control / candidate p95 (ms) |
| --- | ---: | ---: |
| Needs you | 182.8 / 188.5 | 180.1 / 177.3 |
| Waiting | 190.9 / 184.3 | 185.5 / 175.2 |

The ask-selection plan improved from 27.3–28.2 ms to 12.6 ms, but both candidate endpoints missed 150 ms in both pairs. Both variants made one ask-selection read and 17 total statements per probe. All 20 focused tests passed. The timed Needs you responses matched byte for byte; timed Waiting responses differed only in fixture insertion-time `receivedAt`. A separate untimed comparison normalized that fixture timestamp on both sides and verified byte identity for both groups. Neither variant's timing was adjusted. Do not ship the candidate based on these results; the 500-item cap and visibility rules remain unchanged. The patch and raw evidence are in the workspace's `.hoplite/artifacts/ledger-local-candidates/`.

### Compatible replay against `c1f7e99`

One paired endpoint pass restored the same 50,284-event fixture on each revision and ran the #1676 benchmark support on both. The older worktree backported benchmark/test scaffolding, not product code. All six target-list cases, default/saved Inbox settings, tuning without notes and nine source/ingress cases completed in both passes. Reads used 100 samples; write scenarios used 30; both had 10 warm-ups. Representative p95s are below; this is one run per revision, not a regression verdict or a production comparison.

| Request | `c1f7e99` p95 (ms) | `fc90d234` p95 (ms) |
| --- | ---: | ---: |
| Linear targets / disconnected | 18.1 / 15.7 | 16.2 / 24.7 |
| GitHub targets | 18.8 | 27.6 |
| Slack personal / organization targets | 13.8 / 12.8 | 16.0 / 13.9 |
| Gmail targets | 7.5 | 7.7 |
| Inbox default / saved settings | 6.9 / 9.4 | 5.3 / 6.5 |
| Inbox tuning | 8.3 | 6.0 |
| Source removal | 80.6 | 71.2 |
| Slack / GitHub / Linear ingress | 12.1 / 11.5 / 9.3 | 10.7 / 12.0 / 12.8 |

### Repeated local replay of the three apparent endpoint regressions

A = exact `c1f7e99` runtime with benchmark/test-only backports; B = `22edfcf22`, whose tracked tree is identical to the merged #1677 commit `c3ccf53`. Runs were serial: A1 → B1 → B2 → A2, with a fresh private database restored from the same 50,284-event seed each time. The local commands set the container's 1,700 MiB host memory-shed threshold; the endpoint benchmark uses the Ledger test router, not the full server memory gate. The read filter selects the two target lists; positive `--writes 30` independently runs the provider/source write cycle, including Linear ingress. Each target list has 100 timed requests per run, Linear ingress has 30, and all use 10 warm-ups. The intake harness checks HTTP acceptance and durable mapping for the synthetic signed deliveries, but the timings stop at the HTTP response, not at async mapping.

| Endpoint (p50 / p95, ms) | A1 | B1 | B2 | A2 |
| --- | ---: | ---: | ---: | ---: |
| GitHub targets | 15.2 / 17.3 | 15.3 / 17.6 | 15.8 / 22.7 | 14.4 / 17.9 |
| Disconnected Linear targets | 15.6 / 26.2 | 13.5 / 16.6 | 10.7 / 16.5 | 15.0 / 22.6 |
| Linear ingress | 2.9 / 9.4 | 3.6 / 14.0 | 8.2 / 14.3 | 7.4 / 12.3 |

GitHub p95 was nearly unchanged in the first pair and higher in the second; sampled GitHub and disconnected Linear target bodies matched across all four runs. Disconnected Linear's earlier direction reversed in both pairs. Linear ingress p95 was higher on B in both pairs, but B’s median was higher in the first pair and lower in the second and each tail is based on only 30 observations in a mixed write cycle. Treat this as a repeatable local tail signal, not a production regression or evidence of a specific cause. The commands, labeled JSON, query plans and snapshot checksums are in `.hoplite/artifacts/ledger-paired-local/`.

### Signed-in Settings browser replay

The first five-run comparison is not usable: on the default local 850 MiB limit, the current run returned HTTP 503 while seeding at 858 MiB RSS, and the baseline logged shedding during browser measurements. The local retry used the checked-in container threshold (1,700 MiB) for both revisions, with three completed trials each, the same harness, 3,000 synthetic events, 4× CPU throttling and 100 ms added RTT over HTTP/1.1. These medians are a small local comparison, not a production regression verdict.

| Page | `c1f7e99` cold / warm ready (ms) | `fc90d234` cold / warm ready (ms) | `c1f7e99` first / repeat click (ms) | `fc90d234` first / repeat click (ms) |
| --- | ---: | ---: | ---: | ---: |
| Sessions | 1321.4 / 701.0 | 1366.1 / 764.3 | 281.5 / 65.1 | 204.0 / 78.7 |
| API keys | 1374.3 / 808.2 | 1428.2 / 767.5 | 281.6 / 66.8 | 294.2 / 76.6 |

All reported median layout-shift values were zero.

### Repeated local dashboard and web proxy replay

The dashboard used the same A and B runtimes as the repeated endpoint replay. Both used the same local-only production-build harness and a fresh, signed-in 3,000-event synthetic seed per batch, not the restored endpoint dump. Chromium ran with 4× CPU throttling, 100 ms added RTT and HTTP/1.1; the full local server ran with the container's 1,700 MiB memory-shed threshold. Each successful batch measured three cold and three warm readiness observations per page. The first, aborted attempt yielded no timings: Chains readiness treated its pagination sentinel as blocking even after real chain rows appeared. The retry excluded only that sentinel and only once rows were visible. Settings → People and Data are not part of the signed-in timings; the dashboard People board is a separate route.

The dashboard attempted A1 → B1 → B2 → A2. B2 hit HTTP 429 during synthetic seeding and produced no page timings. After A2 and the separate proxy suite finished, one unchanged B3 retry completed. The usable sequence was A1 → B1 → A2 → B3, with 3/3 runs across all 18 load scenarios in every successful batch. Both usable pairs ran baseline first, so the data do not control for revision order. In a three-observation batch p95 is the largest observation, not a stable tail estimate. These are page-load readiness timings, not click-navigation timings.

| Ready p50 / p95 (ms) | A1 | B1 | A2 | B3 |
| --- | ---: | ---: | ---: | ---: |
| cold load / | 2380.4 / 2461.3 | 2276.8 / 2384.3 | 2356.5 / 2421.3 | 2380.0 / 2558.0 |
| warm load / | 994.9 / 1127.3 | 976.1 / 987.0 | 935.0 / 968.8 | 962.7 / 978.0 |
| cold load /inbox | 1776.7 / 1804.1 | 1626.6 / 1725.6 | 1790.1 / 1800.5 | 1613.8 / 1705.6 |
| warm load /inbox | 990.8 / 1063.7 | 874.6 / 960.6 | 1052.2 / 1110.7 | 877.4 / 891.9 |
| cold load /chains | 2047.5 / 2164.4 | 1991.0 / 2014.8 | 1948.6 / 2089.0 | 1967.8 / 1996.9 |
| warm load /chains | 1303.0 / 1351.5 | 1315.0 / 1322.3 | 1294.3 / 1366.9 | 1246.9 / 1399.6 |
| cold load /people | 2343.1 / 2391.5 | 2010.9 / 2055.1 | 2228.5 / 2271.8 | 1959.0 / 2059.5 |
| warm load /people | 1214.0 / 1220.3 | 1063.9 / 1105.3 | 1229.0 / 1378.1 | 1078.3 / 1138.8 |
| cold load /triggers | 2974.1 / 3012.3 | 2648.6 / 2671.7 | 2891.9 / 3079.9 | 2670.0 / 2827.3 |
| warm load /triggers | 976.2 / 1106.1 | 877.4 / 905.9 | 1071.9 / 1115.0 | 851.6 / 903.9 |
| cold load /sources | 1805.2 / 1813.1 | 1662.6 / 1758.8 | 1837.0 / 1967.9 | 1699.0 / 1725.0 |
| warm load /sources | 914.4 / 962.7 | 867.9 / 891.7 | 937.8 / 939.6 | 845.1 / 1063.4 |
| cold load /settings/general | 1356.3 / 1433.7 | 1430.7 / 1476.2 | 1326.7 / 1374.7 | 1333.2 / 1490.6 |
| warm load /settings/general | 734.7 / 836.3 | 706.0 / 751.9 | 730.2 / 763.7 | 704.2 / 829.0 |
| cold load /settings/profile | 1393.0 / 1416.2 | 1568.9 / 1690.3 | 1379.6 / 1560.1 | 1600.0 / 1729.3 |
| warm load /settings/profile | 1037.8 / 1115.6 | 922.8 / 943.7 | 1015.9 / 1023.7 | 934.2 / 1069.8 |
| cold load /settings/members | 1433.2 / 1470.6 | 1381.9 / 1649.0 | 1369.9 / 1392.2 | 1456.8 / 1643.8 |
| warm load /settings/members | 856.4 / 1017.4 | 971.9 / 990.1 | 750.9 / 767.9 | 964.8 / 1024.4 |

Both local comparisons show lower readiness medians for Inbox, People, Triggers and Sources, and a higher cold Settings Profile median on B. Log and Chains are mixed. With small batches and no order reversal, these are local signals, not regression verdicts. Raw runs, the failed B2 logs, and commands are in `.hoplite/artifacts/ledger-paired-local/`.

The proxy ran separately in A1 → B1 → B2 → A2 order on the built web servers with the same loopback upstream. All 20 forwarding scenarios passed per batch, with 100 timed direct/proxy pairs after 10 warm-ups per scenario. The harness alternates which request goes first and checks payload and cookie handling. The local proxy p95 pattern varies by case and batch and does not establish a proxy regression. It measures neither the Ledger server's memory gate nor real upstream latency or OAuth.

| Proxy p50 / p95 (ms) | A1 | B1 | B2 | A2 |
| --- | ---: | ---: | ---: | ---: |
| `POST /api/ledger/v1/inbox.list` (12 B) | 0.76 / 1.11 | 0.73 / 0.96 | 0.73 / 0.92 | 0.86 / 1.23 |
| `POST /api/ledger/v1/inbox.list` (65547 B) | 0.83 / 1.24 | 0.79 / 1.09 | 0.79 / 1.10 | 0.92 / 1.54 |

Full per-scenario proxy and paired-overhead p50/p95, raw results and commands are in `.hoplite/artifacts/ledger-paired-local/`.

### Hermetic browser realtime

The single-worker Chromium spec `98-ledger-realtime` passed on `fc90d234`. Signed synthetic fixture deliveries appeared without reload in Log (331 ms), Chains list (913 ms), the open chain detail (313 ms), and Inbox Needs you (873 ms), measured from sending the fixture to visible content. These are individual observations, not percentiles. The recorded run had no browser errors or failed HTTP requests. It does not cover production, managed Preview, native desktop, notification-subscription readiness, or watch fan-out.

[Workspace recording shared with #1677](https://api.hoplite.sh/api/attachments/29eac8b4e49d4ffaae513118322d2d3b?media=video&w=800&h=500) was published for workspace viewers and shows the same local synthetic flow, not the later simultaneous-tab run. An unauthenticated link check returned `attachment_not_found` (HTTP 404); access for authorized viewers was not verified. The local copy is `.hoplite/artifacts/ledger-realtime-fc90d234.webm`.

### Watch readiness and concurrent fan-out on #1677

A gated direct-HTTP probe observed PostgreSQL acknowledge `LISTEN` before each watch's first watermark read. In all five rounds the fixture checked that three watches were still pending at append; all three returned the independently verified advanced sequence. Wake took 156.0–158.6 ms from append acknowledgement. The harness staggered startup to attribute SQL to each request; it does not demonstrate arbitrary simultaneous startup or reconnect ordering. In a separate five-round concurrent-start web-proxy run, all three watchers woke at 153.8–161.0 ms, with SQL attributed to the round rather than to each request.

A separate Chromium run had concurrent Log, Chains and Inbox long polls on three tabs. All three watches first returned sequence 12, and all three tabs rendered the fixture without reload: Log 327 ms, Chains 325 ms and Inbox 830 ms from fixture send to visible content. Inbox appeared after a subsequent sequence 14 wake. These browser observations do not prove database subscription readiness or production latencies. Commands, traces and raw output are in `.hoplite/artifacts/ledger-watch-linker-local/`.

### Bounded linker replay on #1677

The offline private replay kept the fake judge enabled, the 850 MiB default memory gate, existing two-minute debounce, backpressure criteria and offered load (2,000 creates and 20,000 updates). The first paced run stopped after 800 stored creates when its 45-second client wait expired with 801 pending link jobs. The single retry extended only the client wait to 210 seconds and the bounded run/drain deadlines. It exited 1 after 1,150 stored creates; updates never started. The exact failure was `client pacing timeout before msg_perf-chains_1150: API RSS 778.9 MiB, 0 queued deliveries, 495 queued link jobs`.

The link queue was progressing but remained above the client's fewer-than-450 threshold: 475 pending, 20 leased, 677 done at teardown. The post-seed drain check only runs after successful seeding, so it was not reached. Health stayed OK. An earlier transient gate episode reported zero shed requests; no OOM kill was observed. The final blocker was the link backlog at the client deadline, not memory shedding or process death. This is distinct from the historical unpaced 503s. The local server build passed after correcting the command's source-map flag, and all 43 focused correctness tests passed. The exact command, logs and exit statuses are preserved under `.hoplite/artifacts/ledger-watch-linker-local/linker-retry/`. No further replay or product change was made.

## Remaining coverage

- **External provider access:** no live OAuth, provider latency, large catalogs, or pagination through the Sources target picker. The local target-list measurements apply only to the stated Linear, GitHub, Slack, and Gmail fixtures. Signed synthetic deliveries do not cover authentic provider-signed delivery through to Log, Chains and Inbox with an external signed-in account.
- **External account and judge access:** Sessions and API keys used the local signed-in fixture; no external signed-in flow was measured. Inbox tuning with nonempty notes or a real judge remains unmeasured. The unchanged Inbox and the isolated candidate still miss the populated Inbox p95 target.
- **Demo-only:** Settings → People and Settings → Data redirect out of the signed-in build; the earlier demo timings describe only built-in sample data. This does not apply to the signed-in People board at `/people`.
- **Realtime and queue limits:** watch readiness is verified for the gated local initial connection, not reconnects. No signed-in production timing, including the sub-two-second realtime goal, was verified. The local trigger deadlocks and linker backlog have not been established as production regressions.

## Migration caveat

Migration `0040_perf_indexes` uses plain `CREATE INDEX` inside Drizzle's migration transaction. Reads continue; writes to `asks` and `work_items` can wait while the indexes are built. The audit does not establish the production lock duration.
