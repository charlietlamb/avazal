# Brain overnight report

Kept current by L7 on every merge into `brain` (plan §8). The coordinator turns it into the owner's morning report. H0 = 2026-11-28T23:45Z.

brain @ 0a45d56 · final PR — (not opened yet)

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

## Not landed yet

| Unit | Wave | State | Blocker |
|---|---|---|---|
| W0a | W0 | building (C1 = 9d88e05) | BD-005 (P1): C1 fails `test:integration packages/ambient` 24/25; BD-006 (P1): C1 fails `test:integration packages/chat` 79/80; BD-007 (P1): C1 fails e2e `65-ambient-pill`; BD-008 (P1): C1 fails `bun run test` in `packages/billing` 3/5 |
| W0b | W0 | queued | W0a |
| S1 | W0 | building | — |
| J1 | W0 | building | — |
| A2 pure, When pill UI | W0 | queued | C1 |
| S8, S2, S3, S4a, S4 web, A1 | W1 | queued | W0 |
| S5, S4b, A2, Owed web, S9a backend, S6 (built) | W2 | queued | W1 |
| A3 wiring, A4, A5a, S9a pages, S9c, A1.1a, A1.2 | W3 | queued | W2 |
| A5b, In chat, A1.1b–A4, S9b, S9d, S9c `viewed` | W4 | queued | E3 |

## Out by design

A6: `ambient-backend.md` PR 4's `AgentLoop` doesn't exist (`packages/agents/src/loop`).

## Not dark

A0.2, S8 and S9a change sign-in and sign-up for every org, not only `assistant`/`triggers` orgs. Sign-in specs (`01-sign-in`, `15-settings-auth`, `28-onboarding`, `28-slack-first-onboarding`): not run yet.

## Tests

| Tier | Result |
|---|---|
| Unit | — |
| Property | — (runs: 100 per PR, 10,000 at break-it) |
| Integration | — |
| E2e | — |
| Contract | — |
| Real Slack | — |
| Evals | — |
| Owed precision (200 messages, model-judged, for the owner) | — |

## E2 checkpoints

| Checkpoint | brain @ | T0 | Integration | E2e subset (62, 63, 64, 67, 40-slack-agent-runs) | Throughput vs plan |
|---|---|---|---|---|---|
| E2a (H6.5) | — | — | — | — | — |
| E2b (H9.5) | — | — | — | — | — |

## Fuzz cases

Implemented —/297 · failing-marked —

## Defects

Open P0 0 · P1 4 · P2 1 · P3 0 · fixed overnight 2 (BD-001, BD-002); BD-004 closed by workaround ([brain-defects.md](brain-defects.md))

## Screenshots

Not taken yet (§7, E3). Unverified surfaces: —

## Local follow-ups for the owner

- Create the Autumn features `assistant` and `triggers` (§9 Q7).
- Apply the new Slack manifest to the dev app (§9 Q10).
- Deploy the API before merging `brain` → `main` (§9 Q9).
