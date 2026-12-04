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
