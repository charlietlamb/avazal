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

## Closed

| Id | Case | Sev | Owner | Summary | Fixed in |
|---|---|---|---|---|---|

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
