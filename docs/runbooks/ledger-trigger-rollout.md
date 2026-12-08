# Ledger trigger rollout

## Compatibility release

Apply additive migration `0039_fire_queue_compat` for `ledger.fires.per_event` before starting the compatibility binary. Its constant default is false: existing rows and inserts from the previous binary continue to use the legacy queue and existing uniqueness constraint. The compatibility release does not produce per-event rows, accept conditional rules, or enable Slack event rules.

Verify the compatibility binary is healthy and no older Ledger worker remains before deploying activation. Once any per-event rows or conditional rules exist, the compatibility binary is the rollback floor. Do not roll back to an earlier binary: it has neither queue isolation nor the condition check at dispatch.

- Compatibility claims, interrupted-send recovery, sweeps and maintenance requeues ignore per-event rows. Owned run list, detail, retry and last-run aggregation also ignore them.
- Compatibility rejects edits and re-enables of unsupported rules rather than rewriting their saved draft. Disable and delete remain available; delete removes all the trigger's queued work.
- Deletion and the send fence lock the fire before the trigger, matching the previous binary's delete order during rollout.
- A legacy fire is checked against the current enabled rule after claim. Changing the saved draft or arming timestamp before the send fence invalidates the dispatch snapshot. Marking the fire's send outcome unknown is the fence; a send already authorized before an edit cannot be recalled.
- The compatibility matcher skips conditional and Slack rules but still advances the legacy organization cursor. Activation must use a separate durable cursor for those future rules and persist that cursor with its queue inserts. During overlap or rollback, compatibility must never advance that cursor. On resume, activation catches up using the saved rule's armed time and event identity, not the compatibility cursor.

For the baseline, use the normal [server release procedure](deploy-server.md), including `gh workflow run deploy-server.yml --ref main` if an authorized operator needs to dispatch it manually. Confirm main contains the compatibility change and no activation before dispatch. Check the expected API and Ledger revision in `/healthz/deep` and confirm the previous workers are retired before moving on.

## Activation release

Keep this release separate from compatibility. Only deploy it after confirming all pre-compatibility workers are retired. Verify the independent matching cursor, per-event queue dispatch and rollback against the compatibility binary. Verify nullable run handling on the deployed web client before emitting event-only history. Do not dispatch production test messages as a rollout probe.

The activation image requires additive migrations `0041_event_trigger_activation` and `0042_trigger_usage` whether event triggers are enabled or disabled. Event triggers are enabled by default; no new production variable is needed. An existing `LEDGER_EVENT_TRIGGERS=false` still disables them. Rules with a Slack Message source or a plain-English condition use the independent event cursor; unconditional GitHub-only rules stay on the legacy cursor. The event cursor checkpoints and writes its queue in the same transaction. The worker catches up on notifications and every 30 seconds.

Semantic conditions remain off by default, even if judge settings are present. Enable them only with explicit `LEDGER_EVENT_TRIGGERS=true` and an approved `LEDGER_TRIGGER_JUDGE_URL` and `LEDGER_TRIGGER_JUDGE_API_KEY`. After deployment, use a signed-in session to check that Slack message and thread reply appear in **When** and that `triggers.events` reports `semanticConditions: false`. This checks catalogue readiness, not delivery. A missing judge does not stop unconditional rules, but it holds conditional jobs, including approved jobs not yet sent. Prove the private evaluation and delivery paths with a loopback judge and Slack fake only. Scripted verdicts do not establish live model accuracy.

To rehearse rollback after migrations 0041 and 0042, run the already-built compatibility image or start the activation image with `LEDGER_EVENT_TRIGGERS=false`. Use the current deploy checkout if rolling back to the retained image: the compatibility checkout’s deploy script rejects a newer migration journal. Do not downgrade the schema. Trigger evaluations use a separate daily budget in `ledger.trigger_usage` so old workers can keep reading the original usage meters after rollback. Flag-off workers leave the event cursor and per-event queue alone. When the isolated activation worker resumes, check it catches up from its own cursor without re-sending completed jobs.
