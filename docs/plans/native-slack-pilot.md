# Native Slack pilot boundary

The server accepts native message work only through verified Slack ingress. Ambient owns admission, evidence validation, and execution. With no organizations in `NATIVE_SLACK_ORGANIZATIONS` (the default), native rule creation and execution are unavailable; connected agents keep their existing path.

The rule pins one Slack user account, workspace, self-DM recipient, and explicit read scope. The adapter uses the pinned user token for read-only identity, membership, and exact message or bounded history reads. Delivery rechecks the pin and the owner's agent DM preference and uses the workspace bot to send only to that member. Local checks cannot make Slack-side ACL changes linearizable.

## Accepted deliveries and schedules

- For an opted-in workspace, ingress commits the provider delivery identity, the sealed request body, and selected native rule IDs and revisions before returning success. Repeated deliveries reuse that identity, including when the original selection was empty. A failed commit returns a retryable response.
- Direct and queued webhook acceptance leave inbox-owned deliveries to the inbox scanner. A legacy sealed job also skips an inbox-owned identity before opening its payload, even after the workspace is opted out and the ordinary chat dedup marker expires. Legacy-only jobs still process without a second claim: the ordinary queue path records its marker before publishing the job, not when the worker applies it.
- The worker polls the durable inbox independently of the queue. It imports the chat event and then admits only the pinned selections. A crash after chat import can leave the chat delivery dedup marker committed; replay still tries native admission. The trigger revision is checked again at dispatch and under the rule-row lock before run insertion. Edited, disabled, deleted, or repurposed rules cannot send, start a connected agent, or be reselected on replay. Converting a native message rule to a connected agent also starts a fresh eligibility window, so delayed generic matches for older messages cannot reach the new agent. Admission and policy skips settle the entry; retryable failures leave it leased for recovery. Completion clears the sealed body and keeps the delivery identity until workspace deletion. Migration 0143 does not reconstruct native selections for deliveries accepted before the inbox existed.
- A due native schedule is recorded in the native run store before its slot advances, unless policy intentionally skips it. A late feature-off refusal leaves that slot due. Run watchers rescan persisted native runs independently of wake notifications, and schedule advancement is fenced against rule edits.

## Console requirements before enabling model decisions

Forwarding does not use a model. Filtering and digests fail closed before external Slack reads, model requests, or sends when the required model capability is absent. A connected Claude Managed Agents `/sessions` connection and the global `ANTHROPIC_API_KEY` are not Console authorization or billing fallbacks.

Model work needs an explicitly approved, revocable Console connection owned by the organization and authorized for the rule owner. Pin the connection identity and allowed model to the rule and each admitted run; verify that same grant at execution, including previews and retries. Missing, changed, revoked, or ambiguous pins must block rather than fall back.

A budget meter must atomically reserve the maximum authorized token and spend exposure and a concurrency slot before each call, including concurrent workers, previews, and retries. It must enforce payload/output ceilings, record usage against the pinned connection, reconcile reservations durably and idempotently, and deny calls when budget, authorization, or the meter cannot be verified. Usage logging after an unbounded call is not a budget control.
