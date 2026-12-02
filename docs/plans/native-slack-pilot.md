# Native Slack pilot boundary

The server provides the Slack adapter and queues work only after verified Slack ingress. Ambient owns the native contract, admission, evidence validation, and execution. With no organizations in `NATIVE_SLACK_ORGANIZATIONS` (the default), native rule creation and execution are unavailable; connected agents keep their existing path.

The rule pins one Slack user account, workspace, self-DM recipient, and explicit read scope. The adapter uses the pinned user token for read-only Slack identity, membership, and exact message or bounded history reads. Delivery uses the workspace bot only, rechecks the pin and the owner's agent DM preference, and sends to that member alone. Native jobs carry the selected rule revision so queued work cannot switch executor or pick up an edited native rule.

## Before enabling

- Forwarding does not use a model. Filtering and digests have no production model capability and fail closed when a decision is required. Neither a connected Claude Managed Agents session nor the global draft API key is the pilot's Console billing authority.
- To enable model decisions, add an approved, revocable Console connection bound to the owner and organization. Pin its identity and the allowed model to the rule/run, revalidate on each invocation, and reserve approved token, concurrency, and spend limits before calling the model. Apply the same budget checks to previews and retries and record usage against that connection. No shared or connected-agent credential is a fallback.
- Slack ingest commits before the native queue write. Queue submission retries, and repeated jobs deduplicate, but there is no durable recovery for a process exit or exhausted enqueue retries after ingest. The generic match backfill does not replay this native path.
