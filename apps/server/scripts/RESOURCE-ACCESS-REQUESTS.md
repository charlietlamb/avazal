# Review private resource requests

Run `bun run --cwd apps/server access:review-resource-requests` with
`DATABASE_URL` set to an authorized read-only role that can select from
`resource_access_requests`, `access_requests`, and `user`. The command
prints up to 100 JSON records oldest first, with the requester’s current
account email, the opaque resource ID, and the request time. Set
`RESOURCE_ACCESS_REVIEW_PAGE=2` (then 3, etc.) for further pages. Treat the
output as private.

A receipt does not grant access or prove the resource exists. Review the
request and use ordinary sharing controls if appropriate. Rows marked
`legacy: true` may instead be old signup attribution. Verify those
independently; they never count as receipts for the current UI. The command
does not notify anyone, update receipts, or grant access.

## During a rolling deploy

Deploy the additive database migration before the API. It creates an empty
table and does not update or copy any old data. The review command reads
source-bound legacy rows in place, including requests received by older API
instances during rollout. Rows without a source ID are not shown.

Cached share pages can submit a source-bound request and decode its JSON
receipt. Their legacy `/v1/access/requests/mine` read returns the caller's
latest new private receipt or `null`, so those pages cannot distinguish
different resources. The current UI reads exact-resource status. Users with
only a legacy request may submit it again; legacy rows can't reliably
distinguish private requests from signup attribution.

The current client includes session email in POSTs for compatibility with
older API deployments. The new API ignores that field and uses the
authenticated session. Exact-resource status requires the new API.
