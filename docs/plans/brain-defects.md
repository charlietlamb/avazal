# Brain overnight defects

Defects found on `brain` by the red team (plan §6) and by any lane that finds one in another lane's code. L7 owns this file; other lanes append through their PRs or tell L7.

## How to file

1. Write the failing test first, on `brain-r<N>/<case-id>` (`r1`–`r4` = areas A–D) or `brain-l7/<unit>`, in `packages/*/tests/redteam/**` or the owning package's test folder. Mark it `test.failing` (bun) so `brain` stays green. Run it and paste the failure under the defect.
2. Add a row to the table and a section below it.
3. Message the owner lane (`other_thread_control send_message`). P0 and P1 also go to the coordinator.
4. The fix lane flips `test.failing` to `test` and fixes the cause in one PR, never weakening the assertion, then fills in "Fixed in".

## Severity

| Sev | Meaning | Blocks |
|---|---|---|
| P0 | Data leak, data loss or a double post | `brain` → `main`; fix within the hour or freeze merges (§8 global stop) |
| P1 | Wrong behaviour on a main flow | `brain` → `main` if open at H13.5 |
| P2 | Edge case | morning report |
| P3 | Polish, including a board mismatch that doesn't change a flow | morning report |

## Open

| Id | Case | Sev | Area | Owner | Summary | Test | Found (H) | Fixed in |
|---|---|---|---|---|---|---|---|---|
| BD-001 | — (baseline) | P1 | infra | coordinator (path unowned in §3) | The chat operation-journal integration test times out at 30 s on the `brain` tip, so `bun run test:integration packages/chat` (and the leak check after it) is red for every lane touching `packages/chat` | `packages/chat/tests/operations.integration.test.ts` › "operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts" | H0.6 (L2, reproduced by L7) | |
| BD-003 | — (baseline) | P2 | Slack dev app | owner (local follow-up, §9 Q10) | The dev Slack app has no App Home and only `chat:write`, `channels:history`, `channels:read`, `chat:write.customize`, `channels:join`, so `views.publish` returns `not_enabled`; real-Slack Home, modal and unfurl checks can't run until `infra/slack/manifest.dev.yml` is applied | real-Slack tier (§7 T3) | H0.6 (L2) | |

## Closed

| Id | Case | Sev | Owner | Summary | Fixed in |
|---|---|---|---|---|---|
| BD-002 | — (baseline) | P2 | L7 | `bun run check` failed on the `brain` tip (`docs/strategy/avazal-plan.html` unformatted), and `bun run fix` in every pre-commit hook dirtied it | #744 |
| BD-004 | — (baseline) | P3 | all lanes | Full `bun run typecheck` OOMs in `@avazal/server` at Node's default 2 GB heap (exit 137); use `NODE_OPTIONS=--max-old-space-size=6144 bun run typecheck --concurrency=2` | workaround (coordinator broadcast) |

### BD-001 · baseline · P1 · coordinator

Found: H0.6 on brain @ fd1448b (pre-existing; reported by L2 on e5f85ef5d, reproduced by L7)
Repro: `NODE_OPTIONS=--max-old-space-size=6144 bun run test:integration packages/chat`
Test: `packages/chat/tests/operations.integration.test.ts` › "operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts"

Expected: the group passes.
Actual: 79 pass, 1 fail. The test times out, and the leak check then finds the timed-out test's database (`test resources left behind: 1`).

```
(fail) operation journal persists encrypted results, excludes duplicate dispatch and isolates accounts [30000.01ms]
  ^ this test timed out after 30000ms.
 79 pass
 1 fail
Ran 80 tests across 22 files. [68.97s]
integration failures: packages/chat leaks
```

No lane owns the file. Options for the coordinator: a quarantine line in `scripts/e2e/quarantine.txt` plus this P1 until it's fixed (recommended, so the lanes' gates go green), or assign the fix.

## Template

```
### BD-<nnn> · <case id> · P<n> · <owner lane>

Found: H<h> on brain @ <sha>, PR #<n> (<unit>)
Repro: <command>
Test: <path>::<name> (test.failing)

Expected: <from the spec or §5 row>
Actual: <what happened>

<failure output tail>

Fixed in: #<n> · verified by <command>
```
