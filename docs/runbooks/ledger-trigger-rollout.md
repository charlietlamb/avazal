# Ledger trigger rollout

## Compatibility release

Apply the additive migration for `ledger.fires.per_event` before starting the compatibility binary. Its constant default is false: existing rows and inserts from the previous binary continue to use the legacy queue and existing uniqueness constraint. The compatibility release does not produce per-event rows, accept conditional rules, or enable Slack event rules.

Verify the compatibility binary is healthy and no older Ledger worker remains before deploying activation. Once any per-event rows or conditional rules exist, the compatibility binary is the rollback floor. Do not roll back to an earlier binary: it has neither queue isolation nor the condition check at dispatch.

- Compatibility claims, interrupted-send recovery, sweeps and maintenance requeues ignore per-event rows. Owned run list, detail, retry and last-run aggregation also ignore them.
- Compatibility rejects edits and re-enables of unsupported rules rather than rewriting their saved draft. Disable and delete remain available; delete removes all the trigger's queued work.
- A legacy fire is checked against the current enabled rule after claim. Changing the saved draft or arming timestamp before the send fence invalidates the dispatch snapshot. Marking the fire's send outcome unknown is the fence; a send already authorized before an edit cannot be recalled.
- The compatibility matcher skips conditional and Slack rules but still advances the legacy organization cursor. Activation must use a separate durable cursor for those future rules and persist that cursor with its queue inserts. During overlap or rollback, compatibility must never advance that cursor. On resume, activation catches up using the saved rule's armed time and event identity, not the compatibility cursor.

## Activation release

Keep activation separate. Verify the independent matching cursor, per-event queue dispatch and rollback against the compatibility binary. Verify nullable run handling on the deployed web client before emitting event-only history. Do not dispatch production test messages as a rollout probe.
