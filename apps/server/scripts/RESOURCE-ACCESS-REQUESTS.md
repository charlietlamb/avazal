# Review private resource requests

Run `bun run --cwd apps/server access:review-resource-requests` with
`DATABASE_URL` set to an authorized read-only role that can select from
`resource_access_requests` and `user`. The command prints one JSON record per
request, oldest first, with the requester’s current account email, the opaque
resource ID, and the first request time. Treat the output as private.

A receipt does not grant access or prove the resource exists. Review the
request and use the resource’s ordinary sharing controls if appropriate. The
command does not notify anyone, update receipts, grant product or billing
access, or read the historical product waitlist. Historical rows with valid
source IDs are copied once per requester and resource; skipped rows remain in
the original table.

## During a rolling deploy

Deploy the database migration before the API. Cached share pages can still
submit a source-bound request and decode its JSON receipt. Their legacy
`/v1/access/requests/mine` read returns the caller's latest private receipt
or `null`, so those pages cannot distinguish saved requests for different
resources. The current UI reads status for the exact resource. No route
restores product waitlist requests, approvals, or grants.

The current client includes session email in the POST for compatibility
with older API deployments. The new API ignores that payload field and
uses the authenticated session. Exact-resource status on reload requires
the new API.
