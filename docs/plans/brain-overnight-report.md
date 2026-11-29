# Brain overnight report

Kept current by L7 on every merge into `brain` (plan §8). The coordinator turns it into the owner's morning report. H0 = 2026-11-28T23:45Z.

brain @ 887c9d5 · final PR — (not opened yet)

## Landed

| Unit | Wave | PR | Lane | Merged at (H) | Checks | Notes |
|---|---|---|---|---|---|---|
| Format fix (BD-002) | W0 | #744 | L7 | H0.5 | check, typecheck, knip, test | unblocks every lane's `bun run check` |
| D0 docs | W0 | #745 | L5 | H0.5 | check, typecheck, knip, test | 23 Block Kit fixtures; red-teamed against Slack's limits, 0 breaches |
| Property harness (L7) | W0 | #746 | L7 | H0.6 | check, typecheck 32/32, knip, test 31/31, `FC_RUNS=10000` 24 pass | `assertProperty`, rosters, leak scanner, fuzz session engine, defect log |
| L7 red team D0 | W0 | #748 | L7 | H0.75 | check, typecheck, knip, test 31/31 | Block Kit limits test over every fixture |
| A0.2 + run-key | W0 | #747 | L1 | H0.8 | check, typecheck 32/32, knip, test, `test:integration apps/server` | red-teamed (PD-07, AK-02 binding, SP-11 guest): no defect |
| D0 fixture fixes | W0 | #749 | L5 | H0.8 | check, typecheck, knip, test | Block Kit limits test re-run on the new fixtures: 25/25 |
| BD-001 fix | W0 | #750 | fix thread | H1.0 | check, typecheck, knip, test, `test:integration packages/chat` | operation-journal test no longer replays ~43,200 Keyring sweeps; closes BD-001 |
| L7 defect log | W0 | #752 | L7 | H1.1 | check | files BD-005 |
| L7 defect log | W0 | #756 | L7 | H1.4 | check | files BD-006, BD-008; withdraws BD-007 |
| Dependency-aware `test` (BD-009) | W0 | #758 | L7 | H1.5 | check, typecheck, knip, test | `test` depends on a `transit` node, so changing a package re-runs its dependents' tests; closes BD-009 |
| W0a contracts (C1) | W0 | #753 | L0 | H2.0 | check, typecheck 32/32, knip, `test` 31/31, `test:integration` ambient 26/26, chat 80/80, apps/server 281/281, 0 leaks (steward gate on b17712c) | frozen contracts, stubs, exports and migration `0107_brain.sql`; closes BD-005, BD-006, BD-008 |
| A2 pure | W0 | #751 | L4 | H2.1 | check, typecheck, knip, test | schedule slots, DST tables and the Cron fall-back guard (SC-01–SC-08 unit and property) |

## Not landed yet

| Unit | Wave | State | Blocker |
|---|---|---|---|
| W0b | W0 | building | — (carries the session-auth Owed claim route from R1's E0 on #753) |
| S1 | W0 | PR #761, awaiting merge | — |
| J1 | W0 | PR #754, awaiting merge | — |
| When pill UI (A0 web) | W0 | PR #760, awaiting merge | — |
| S8 backend | W1 | PR #757, awaiting merge | — |
| S8 form | W1 | PR #762, awaiting merge | — |
| S4 web | W1 | PR #755, awaiting merge | — |
| A1 | W1 | PR #759, awaiting merge | — |
| S2, S3, S4a | W1 | queued | W0 |
| Owed web | W2 | PR #763 open | needs the W0b Owed claim route before Claim is wired |
| S5, S4b, A2, S9a backend, S6 (built) | W2 | queued | W1 |
| A3 wiring, A4, A5a, S9a pages, S9c, A1.1a, A1.2 | W3 | queued | W2 |
| A5b, In chat, A1.1b–A4, S9b, S9d, S9c `viewed` | W4 | queued | E3 |

## Out by design

A6: `ambient-backend.md` PR 4's `AgentLoop` doesn't exist (`packages/agents/src/loop`).

## Not dark

A0.2, S8 and S9a change sign-in and sign-up for every org, not only `assistant`/`triggers` orgs. Sign-in specs (`01-sign-in`, `15-settings-auth`, `28-onboarding`, `28-slack-first-onboarding`): not run yet.

## Tests

| Tier | Result |
|---|---|
| Unit | `bun run test` 31/31 tasks on b17712c (= brain @ 1614b54), dependency-aware since #758 |
| Property | Break-it at `FC_RUNS=10000` on bdda083: all 6 `*.property.test.ts` files pass (ai 4, ambient 17, mail 2, scheduling 6). `drafts` and `mime` honour `FC_RUNS` only with #799 (BD-018), where they pass 4/4 and 2/2 at 10,000 runs |
| Integration | b17712c: packages/ambient 26/26, packages/chat 80/80, apps/server 281/281; 0 leaked resources |
| E2e | E2 subset (see E2 checkpoints): all pass on bdda083 except `40-slack-agent-runs:210` (BD-017, stale spec). E3 full suite on brain d8610335 (1 worker, 1.5 h): 690 pass, 42 fail, 139 skip, 12 did not run. Each failure was rerun with one retry on `brain` and once on `main` 3f72696. Only one fails on `brain` alone, `54-hidden-app-tabs:36`, a stale features stub (BD-028, fixed in the follow-up). Seven are flaky and pass on the rerun: `39-video-lightbox:147`, `47-tab-strip-toggle:28`, `48-slack-home-channel:35` (which also failed on `main`), `51-activity-mark-read:53` ×2, `51-squashed-panes:221` and `54-email-chip-pane:21`. The other 34 also fail on `main`, so they're pre-existing and not brain regressions: `03-comparison` ×6 (visible-text snapshots that differ only in line wrapping), `11-skeleton-parity:80` ×2, `15-gmail-inbox:96` (BD-015), `15-thread-attachments:20` (BD-016), `16-accounts:35`, `17-calendar:218`, `20-chat-composer-media:38`, `20-chat-layout-shift:223`, `21-command-menu:166`, `22-message-types:219`, `23-profiles-and-mentions:166` and `:190`, `26-chat-jump-to-unread:198`, `26-desktop-handoff:18` and `:47`, `35-app-avatar:5` ×4, `38-message-links:91`, `45-app-profiles:56` and `:68`, `46-chat-hover-toolbar:61`, `:73` and `:81`, `48-chat-scroll-up-from-bottom:41`, `50-split-panes:1614` and `56-chat-feedback-motion:72`. Two earlier reruns were OOM-killed at 8 GiB; the final ones ran at 16 GiB. `43-todo-latency` `budget` is BD-026 (production mode only) |
| Shared pages (BD-014 close) | `brain` 9f9eef90 with the Slack fake (steward, `E2E_SLACK_PORT=3091`): `75-shared-list` 3/3 including SP-20, `76-shared-item` 2/2. Harness note: without `E2E_SLACK_PORT`, specs 75 and 76 (and desktop 23) skip every test and still exit 0, so a run without the fake looks green |
| Desktop notification latency | `E2E_SLACK_PORT=47311 bun run test:e2e:desktop 23-notification-latency` on brain 699557a7 (Linux, xvfb): 5/5 pass, 12 samples each, 0 missed. Slack DM → desktop notification p50/p95 in ms: unfocused 52/116, hidden 55/78, minimized 54/80, woken 136/160, elsewhere 38/51. Without the Slack fake all 5 skip |
| Log grep (LK-14) | Every e2e log capture from E3 (`E2E_LOG_DIR`: the full suite, reruns on `brain` and `main`, fuzz, spec checks, desktop latency; 8 dirs): 0 token matches (Slack `xox*`/`xapp-`, Anthropic, GitHub, Google `ya29.`/`AIza`, `Bearer`, OAuth token fields, private keys); 0 of 128 seeded mail and chat strings; 0 of 58 strings the specs type; 0 of the 60 DM texts the latency spec sent. The fake providers' own logs are included |
| Contract | E3 on bdda083: `bun run test:contract` 244 pass, 2 skip (the Linear fake against real GraphQL; real Slack list views), 0 fail |
| Real Slack | not run: the owner chose to skip real-Slack setup tonight. `test:slack-session` also reports `SLACK_PARITY_STATE` expired (`invalid_auth`), which only a person can recapture (`bun apps/desktop/e2e/real-slack/capture.ts`). The owner also skipped applying `infra/slack/manifest.dev.yml` (BD-003), so real-Slack Home, modal and unfurl checks can't run either; fake Slack only |
| Integration flake | `apps/server/tests/gmail/sync-mailbox.integration.test.ts` › "a repeated notification adds no event and costs one history call" failed once in a W4 gate run (3 history calls, expected 2), then passed 10/0 on each of two reruns. Logged as a flake, not a defect; L7 watches for it in the W4 closing gate |
| Quarantined integration | `E2E_QUARANTINE=only bun run test:integration apps/server` on bdda083: 11 pass, 8 fail. Chat surfaces fails 5 (BD-019, L2). Pre-existing and outside brain's scope, not brain defects: calendar API fails 2 and Gmail push 1. All four files have been quarantined since #327 |
| Evals | brain @ 7ae67b1, keys from Infisical dev `/ai` and `/anthropic`. Classify: all 7 targets pass (tabs 82/82, needs_reply precision 32/32, injection 7/7, p95 87 ms, $0.041 per 1,000) ([report](../../packages/ai/evals/reports/2026-11-29-classify.md)). Drafts (Haiku 5.5, judged by Sonnet 5.5), run twice: required gaps 31/32 both runs (draft-10, then draft-08); length 31/32 both runs (draft-25, ratio 0.45); voice 3.97 then 4.00 (target ≥ 4); invented facts 0 then 1 (draft-08 commits to a talk date). The 2026-10-19 baseline report passed all four (voice 4.13), but L3 re-ran that baseline commit (6e3ab869c) with the same models, and one run in two failed with 2 invented facts (draft-10, draft-31). So most of this is run-to-run noise, not a brain regression. L3's prompt fix is #798 (not merged): its last two runs had gaps 33/33 and one miss each, in different cases. Also, in 3 of L3's 12 runs the Sonnet judge returned output that failed its own schema even after retries, so a case went unjudged and counted as missing its gaps. That makes single drafts scores unreliable. Rescore after #798 merges ([run 2 report](../../packages/ai/evals/reports/2026-11-29-drafts.md)) |
| Owed precision (200 messages, model-judged, for the owner) | — |

## E2 checkpoints

| Checkpoint | brain @ | T0 | Integration | E2e subset (62, 63, 64, 67, 40-slack-agent-runs) | Throughput vs plan |
|---|---|---|---|---|---|
| E2a + E2b (run together at H9.7, after the overnight pause; owner resumed 09:16Z) | 7ae67b1; e2e failures re-run on bdda083 | check (6,084 files), typecheck, knip, `bun run test`: all pass | `test:integration` 691 pass, 0 fail across 15 groups; leak check clean | On 7ae67b1, Slack fake off: 23 pass, 1 fail, 7 skip. The `65-ambient-pill:149` failure passes 2/2 on bdda083, and `65` confirms #755's BD-007 spec fix. `40-slack-agent-runs` skips without the fake; with `E2E_SLACK_PORT` on bdda083 it's 4/5, and `:210` fails twice on stale copy (BD-017, P2) | Behind plan: both checkpoints ran about 3 h after H6.5 because of the pause |

## Fuzz cases

Implemented —/297 · failing-marked —

Web chat fuzz (`22-chat-fuzz`, 40 steps per seed, bdda083 with #801): seeds 4–13 and 17–19 pass. Seeds 14, 15, 16 and 20 pass on a rerun after two more engine fixes: re-hover when a row reflows under the pointer, and return to chat through the rail instead of ⌘1. On web, ⌘1–9 are left to the browser, so the fuzz now switches spaces with the rail and `27-rail-spaces` asserts web ⌘N is inert. BD-021 is the desktop early-press race. Before #801, seeds 1, 4, 6, 7 and 8 failed on engine false positives (BD-020). Quarantined seeds (one at a time, with #801): seed 2 passes; seed 1 passes once remote mail images are stubbed with the shared `serveRemoteImages` helper (it failed 3/3 by 6 px on the reading-position check before, most likely a row in view resizing after an image 404; not confirmed); seed 3 fails 3/3 on a real pre-existing mail privacy defect, BD-025, and stays quarantined. Every 404 still counts as a failure.

## Defects

Open P0 0 · P1 1 (BD-033, L1b: removed members and deactivated chat accounts keep receiving chat events, because `ChatEvents.list` checks neither the account's status nor a live member row and `ownedBy` skips the member row; fix is A1.4 at 13790de, verified by L7c with its red-team tests, not on `brain` yet) · P2 9 (BD-003, owner. BD-015 and BD-016, coordinator to assign: two mail e2e specs that also fail on `main`. BD-017, L2: `40-slack-agent-runs` expects the pre-#637 "Claude" name. BD-019, L2: the quarantined chat-surfaces integration file fails 5 cases on stale link and list shapes. BD-023, L6: ⌘1 or the Home tile before the chat sidebar loads goes to a bare `/chat`. BD-024, L6 to confirm: five desktop `06-chat` tests fail or flake on plain brain on Linux. BD-025, coordinator to assign: inbox thread warmup makes the image proxy fetch a hostile mail's stripped iframe URL, also on `main`. BD-032, L2: App Home, the welcome DM and link unfurls do nothing end to end, because nothing consumes `HomeOpened` or `LinksShared` and Home is still the no-op) · P3 4 (BD-022, L3: the drafts `claim_beside_gap` check misses colon, other-phrasing and non-English inclusion claims; non-blocking, from R2 on #798. BD-027, L3: the drafts two-clean-runs eval streak is still owed after #798. BD-029, unassigned until the coordinator routes it after W3b: Triggers editor chips are smaller and lighter than board `2MR-2`, and the in-chat tracking pill is 2 px shorter than `PW-2`; both are `ChipPill` `sm`. BD-031, L5: the Owed count sits at the far right and times use the long form, against board `9Y-2`) · fixed overnight 17 (BD-026 in #814, BD-030 in #821, BD-028 in #819, BD-014 in #800, BD-018 in #799, BD-020 in #801, BD-021 in #807, BD-013 in #794. BD-001, BD-002, BD-005, BD-006, BD-008, BD-009, BD-010, BD-011, BD-012; BD-011 is still on `main`, which is left untouched); BD-004 closed by workaround; BD-007 withdrawn ([brain-defects.md](brain-defects.md))

## Screenshots

The E3 full run on `brain` d8610335 captured 16 board shots (light and dark), compared with Paper file `01M8J2HGVJV68BAQQCHM2VS245` through `get_screenshot` and `get_jsx`. The Paper boards are light only except `8A8-0` (In chat, dark), so the other dark shots were checked against the file's `--color-dark-*` tokens.

| Board | State | Result |
|---|---|---|
| `6HR-0` Triggers off | `triggers` switched off | Matches in light and dark. The org name is the test org's |
| `6TK-0` Triggers empty | no rules | Table, tabs and empty copy match. The board's "Describe a rule" bar is W4 (`261-2`, `80-trigger-describe`, L6) and isn't built yet. The board's three starter rules contradict plan D2 ("no templates", TV A5), so the board is stale there, not the code |
| `2MR-2` Trigger editor | name, scope, when, routes, route menu, schedule | Layout, copy and rows match. The chips are smaller and lighter (BD-029) |
| gate | loading, error | No board to compare against; checked for token colours only |
| `146-2` Triggers list | a row, a paused key-revoked row with Reconnect (`62-triggers`, `63-trigger-history` on 699557a7) | Toolbar, groups, owner, Last run ("Key revoked"), the muted "Paused" and Reconnect match. The board and plan disagree on the columns: the board has one "Rule" column that reads as a sentence including the agent and routes ("Bug → Capy → Drafts in the thread"), while `docs/plans/triggers.md` (List row) and the code have separate When and Agent columns, with no routes. The board also dims paused rows, and the plan dims only off rows. Owner to pick one, then update the other. Recaptured with rows on `9f9eef90` with the Slack fake: two Team rules (a message rule, a Fridays 16:00 schedule) and four Just you rules (on, paused with Reconnect, Suggested with Turn on, off), light and dark. Suggested and off rows are dimmed; the paused row isn't. #774 has landed, so `62-triggers`' `test.fixme` Suggested case can be turned back on |
| `3JW-2` Trigger history | runs with Failed, Idle and Needs you; dark | Columns, tabs, Agent and Result pills and status match. The fake's runs have no author, so the Message cell shows text without the sender avatar and name. `MessageCell` draws them when the author resolves. Recaptured with five runs across three rules (Idle, Needs you, Failed) on `9f9eef90`, light and dark |
| `9Y-2` Owed | populated, hover actions, Snooze, after Snooze, empty (`71-assistant-owed`, 9/9) | Groups, rows, reason column, hover actions and empty copy match in light and dark. The count placement and short times differ (BD-031). The board's "Run agent ▾" row action isn't in plan D1's action list (Claim, Done, Snooze, Not mine, Not an ask), so the board is ahead of the plan |
| `PW-2` In chat, dark `8A8-0` | each pill stage (claimed, working, PR open, merged, told), Draft waiting while you type, the told ask in the channel (`78-in-chat-tracking` with `IN_CHAT_SHOTS`, and `65-ambient-pill`, 7/7 on `brain` 4515ef23 with the Slack fake) | One grey pill per ask, its stage order and wording ("Claimed · Priya", the agent's name while it works, "PR #1284 · merged", "✓ PR #1284 · told"), the icons, the chip fill and the hairline match in light and dark. The app adds a "PR #1284" stage for an open PR, which the board's four-step strip skips. The pill is 18 px tall with 5 px left and 6 px right padding; the board's (`13J-2`) is 20 px with 6 px and 7 px (BD-029, same `ChipPill` `sm`). The board's thread composer shows the draft filled in for the claimer when it's empty; the spec captures the other case, where the claimer is already typing and the ask shows "Draft waiting" while the composer keeps their text |

`9Y-2` recaptured by L7c on `brain` 82314a5d (after #814), production mode with the Slack fake: `71-assistant-owed` 9/9 including both screenshot tests (0 skipped), plus `43-todo-latency` 6/6. Populated, hover, Snooze, after Snooze and empty match the board in light and dark as before. BD-031 still holds (count at the far right, long times), and the recapture adds two smaller differences to it: a square grey channel tag against the board's rounded outlined chip, and an empty-state illustration the board doesn't draw.

Not compared yet: `261-2` (Describe a rule, waits on W4 A5b). L7 captures each once its PR is on `brain`, with the Slack fake, light and dark.

## Incidents

- 10:30Z, L7: while it generated `.e2e/e2e.env` for E3, a key-name listing split a multi-line value and printed the `GCP_SA_KEY_JSON` service-account key into L7's own thread log. It was not pushed or shared. The owner had already decided to keep that key after an earlier exposure, so it was not rotated. L7 now lists env names with a key-only parser.

## Before deploy: config

- #777: set `AVAZAL_APP_ORIGIN` for staging and preview. `deliver-notice.ts` defaults it to `https://www.avazal.com`, so outside production every notice link points at production.
- #821: from the first trigger tick after the deploy, the sweep re-queues every Notify receipt from the past 24 hours that has no `dmTs` and isn't undone, because rows stored before #821 have no `queuedAt`. The sweep takes at most 100 receipts a tick (`RESEND_CHUNK`), so a large backlog drains over several minutes, and delivery re-checks each recipient's DM setting, so people with DMs off get nothing. Count those rows first so a burst of up to a day of old notices isn't a surprise.
- #804: the next deploy creates the `${APP}-trigger-tick` EventBridge schedule in `infra/server.sh`. It runs `rate(1 minute)`, sends `TriggerTick` to the jobs queue on message group `trigger-tick`, and doesn't exist until that deploy runs.
- A4 `AccessLog` (`brain-l0/a4-access-log`): the next deploy creates the `${APP}-prune-access-events` EventBridge schedule in `infra/server.sh`, an approved out-of-set edit. It runs `rate(1 day)`, sends `PruneAccessEvents` on message group `access:schedules`, and deletes `access_events` rows older than a year in batches of 1000. If it fires before the new worker is running, the old worker logs the job as undecodable and drops it, which is harmless.

## Local follow-ups for the owner

- Create the Autumn features `assistant` and `triggers` (§9 Q7).
- Deploy the API before merging `brain` → `main` (§9 Q9).
- Run the drafts eval streak on `brain` once eval keys are available: #798 merges without two clean runs in a row (BD-027, L3).
- Update board `6TK-0` (Triggers · empty): its three starter rules are stale against plan D2's "no templates" decision (TV A5). The code is right, so the board needs to change, per "board first".
- Decide board or plan for the Triggers list columns: board `146-2` has one "Rule" sentence column with routes, while the plan and the code have When and Agent columns. Do the same for Owed's "Run agent ▾" action, which is on board `9Y-2` but not in D1.
