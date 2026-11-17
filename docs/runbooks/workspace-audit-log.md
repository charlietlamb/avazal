# Workspace audit log

## Scope and guarantees

Migration `0109_workspace_audit_log` adds `audit_events` and database triggers.
The audit insert is part of the originating SQL transaction: either both commit,
or neither does. This covers SQL from the old server during rollout, Better Auth,
workers, and direct database writes, without depending on a request hook or queue.
There is no historical backfill.

| Change | Event |
| --- | --- |
| Membership creation/removal/role change | `MemberJoined`, `MemberRemoved`, `RoleChanged` |
| Invitation creation/status, role or expiry change/deletion | `InvitationCreated`, `InvitationChanged`, `InvitationDeleted` |
| Organization-scoped session creation/deletion | `SessionCreated`, `SessionDeleted` |
| Session workspace activation/deactivation | `SessionActivated`, `SessionDeactivated` |
| Organization-scoped API key creation/security setting change/deletion | `KeyCreated`, `KeyChanged`, `KeyRevoked` |
| Mail/chat account creation/status, grant or scope change/deletion | `ConnectionCreated`, `ConnectionChanged`, `ConnectionDeleted` |
| Outbox enters `sent` | `MailSent` |
| Auto-join policy change | `AutoJoinChanged` |
| Organization deletion | `OrganizationDeleted` |

Token refreshes, key usage counters, session refreshes, and sync cursors do not
produce events. A session without an active organization or a key without valid
organization metadata cannot be assigned to a tenant and is not recorded here.
First-run sessions are recorded when membership healing activates their workspace;
switching workspaces records deactivation and activation without revealing the
other workspace's id in either tenant's history.
Session deletion can mean logout, revocation, or expired-session cleanup; the log
does not claim which. Connection changes describe local state, not proof that the
provider revoked access. `MailSent` records the persisted send result, not an
atomic transaction with an external mail provider.

Only allow-listed ids, role/status tags and booleans are persisted. No email
addresses, domain names, messages, key hashes, tokens, IPs, user agents, or request
bodies are copied into the log. Actor ids and target user ids are distinct.

Better Auth mutations use a transaction-local authenticated actor, when its
endpoint context has a session. API-key creation/revocation and auto-join updates also
provide the acting member explicitly. Other writes, including workers,
programmatic auth operations and old server versions, are attributed to
`System/database`, never to an assumed member. The transaction-local setting
cannot leak to a later pool borrower. New direct SQL mutations can use
`withAuditActor` from `@avazal/db/audit-actor`.

## Read access

`GET /v1/settings/audit` requires an authenticated workspace member with
`audit:read` (owners and admins). The organization always comes from the current
member, not a query parameter. Members and agents with the ordinary member role
cannot read it. There is no public API/MCP audit endpoint.

Optional query parameters: `limit` (1–100, default 50), `cursor`, `kind`,
`actorUserId`, `since`, and `until` (ISO timestamps). The response is
`{ items, nextCursor }`. Pages sort by descending timestamp and id; follow
`nextCursor` with the same filters to retrieve history. Cursors from another
workspace or malformed cursors return 400. Millisecond timestamp precision keeps
ordering stable across database/JavaScript serialization.

No audit settings UI or CSV exporter is shipped in this change. Administrators
can retrieve paginated JSON through the authenticated API.

## Integrity and retention

Database triggers reject all updates and truncation, and reject deletion of
events younger than 400 days. Audit rows deliberately have no cascading foreign
keys: deleting an organization, user, session or key must not erase evidence.
Rows older than 400 days may be deleted by a database operator. This change does
not schedule automatic retention deletion; rows otherwise remain indefinitely.

The database owner/superuser can disable triggers. This is an application audit
trail, not externally immutable/WORM storage or protection against a compromised
database administrator. Restrict production database-owner access separately.

## Remaining control coverage

Failed logins without a trustworthy tenant, denied authorization attempts,
high-volume agent reads, desktop bridge activity, key rotation, provider-side
revocation outcomes, and future data-purge jobs are not covered by these
state-change triggers. Do not use this as evidence of universal data-access
logging or all of section A of `docs/plans/soc2-remediation.md` being complete.

Deploy through the normal migration-before-server workflow. This is an additive
migration and needs no data reset. Confirm role changes, sign-in and provider
connections in the test workspace before promoting. If an audit write fails, the
corresponding database mutation fails rather than silently losing evidence.
