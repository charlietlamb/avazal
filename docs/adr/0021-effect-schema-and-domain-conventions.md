# 0021. Effect Schema and domain state conventions

Status: Accepted

## Context

Shared schemas decode data across web, server and desktop builds that deploy at different times, and domain state machines and pagination orders must agree across packages. Decoding must be tolerant where versions drift and strict where the order is load-bearing.

## Decisions

### Unknown chat operations decode as Unsupported

Operations an older API does not list yet decode as `Unsupported`, so a newer web build keeps working against it. Applies to `packages/schema/src/chat/operations/operations.ts` (`ChatOperations`).

### Mail account status tags are keyed to the transitions

The status union is keyed by `MailAccountStatusTag` in packages/mail transitions, so the two lists cannot drift. Applies to `packages/schema/src/mail/events.ts` (`MailAccountStatus`).

### Retry-After accepts seconds or a date

Retry-After is either delay-seconds or an HTTP date, and `parseRetryAfter` reads both. Applies to `packages/schema/src/providers/retry.ts` (`parseRetryAfter`).

### A Linear task-source query with no team or view lists the viewer's own issues

`team` and `view` are both optional; leaving both out means the viewer's own issues rather than an error or every issue. Applies to `packages/schema/src/linear/linear-api.ts` (`LinearSourceQuery`, used by `GET /v1/linear/tasks`).

### Relinking is the only way back to active

Relinking through OAuth is the only way back to active, including from revoked, so `ACCOUNT_MOVES` has no other path into `active`. Applies to `packages/chat/src/domain/status-moves.ts` (`ACCOUNT_MOVES`).

### Thread keysets walk lastMessageAt descending, then id

Rows arrive ordered by `lastMessageAt` descending, then id: the keyset `after` walks that order, and `isAfter` compares in the same order. Changing the order skips or repeats rows across pages. Applies to `packages/ai/src/domain/thread-rows.ts` (`isAfter`).

### Brand identifiers only where the contract identifies one domain

The schema ID audit uses a TypeScript syntax-tree codemod with an explicit, field-level mapping: `bun scripts/codemods/schema-ids.ts --check` verifies the mapping, and `--write` applies it. A field's name alone is not proof of its domain. For example, an artifact's `workspaceId` is the owning Avazal organization, an agent prompt's `workspaceId` is a connected chat workspace, and a mailbox connection's `accountId` belongs to the provider rather than Avazal.

Add the brand to the existing wire schema. Reuse an existing brand for the same domain, or define a distinct one for a domain that lacks it. Do not replace it with a prefixed or more restrictive validator: persisted records, desktop clients and public consumers can carry older values. A decoded wire ID does not promise a prefix; code that needs that stronger invariant still decodes with the canonical ID schema. Keep existing optional, nullable, annotated and refined shapes intact.

The audit intentionally leaves these groups alone:

| Group | Reason |
| --- | --- |
| Provider protocol identifiers | Slack team, conversation, and thread identifiers, Linear provider IDs, provider-side calendar and mailbox IDs, Gmail push IDs, and GitHub installation/repository/pull IDs are provider-owned. The Avazal workspace ID carried by desktop Slack import, typing, and sync status is not a Slack team ID. Some already have field-specific validation; none should acquire an Avazal prefix just because its field name matches. |
| Mixed IDs and generic references | Public item/person/link IDs, access and object refs, trigger targets and document sync source references can address multiple domains. A trigger owner may be a Workspace user or a Ledger person. Task field definitions now share an Avazal task field brand across origins, but generic task value records, derived agent-group keys, and raw provider column-write inputs still accept strings. |
| Raw input, legacy and sentinel values | Generic HTTP route parameters and invalid-ID errors carry raw text. Open Graph identifiers, notices, thread/draft and reply references carry legacy or composite forms. A run's requester and the public identity response's key ID can be empty in existing producers. Retain the current accepted values and error paths. |
| Values with no matching existing brand | Trace IDs, opaque desktop upload/download handles, client-message and session IDs, cursors, and meeting slots are not aliases for existing object IDs. |
| Shared raw auth session | The raw `Session` is used by Better Auth adapters and query/fixture producers; stricter authentication lives on `Principal` and `RunGrant`. This migration does not change that boundary. |

Work completion request and repair IDs retain UUID validation. Agent item-change receipt IDs remain unrestricted strings on the wire. Run step and question IDs remain opaque, including harness-supplied values and Avazal-generated questions. Calendar IDs, task field/view/option IDs, and mail inbox thread/message IDs remain strings on the wire, including temporary pending and preview message IDs. The desktop MCP client identity reuses the public identity wire schema.

A later migration of a mixed or provider-owned field needs a separate domain type or a discriminated contract, with compatibility addressed explicitly rather than inferred from a suffix.
