# 0022. Auth, database and infrastructure limits

Status: Accepted

## Context

The server runs on small instances with a shared Postgres pool, third-party billing and per-tenant encryption keys. Memory, connection and session-listing limits of these dependencies shape how requests are handled.

## Decisions

### Uploads stream instead of collecting parts

`Part.contentEffect` grows its buffer chunk by chunk and peaks near 20x the file, which killed 1 GB instances on video uploads, so `fileBytes` collects the stream with `Stream.runCollect` and joins the bytes. Applies to `apps/server/src/routes/chat/files/upload-parts.ts` (`fileBytes`).

### Membership locks stay well below the pool size

Each lock holder keeps a pooled connection while it needs more, so the holders must stay well below `DATABASE_POOL_MAX` (30 by default); `LOCK_HOLDERS` allows three. Raising it risks pool exhaustion. Applies to `packages/auth/src/membership/ensure-membership.ts` (`LOCK_HOLDERS`, `withLockSlot`).

### Unlimited features report no balance

Autumn keeps no running balance for unlimited features, so billing reports usage with a null limit. Applies to `packages/billing/src/services/autumn-billing.ts` (the usage mapping on `balance.unlimited`).

### Destroying a data key skips retirement

Destroying skips retirement on purpose so a tenant can be crypto-shredded at once. Applies to `packages/crypto/src/keys/data-keys/data-key-store-live.ts` (`destroyScope`).

### Device sessions are recorded explicitly

multi-session only lists sessions it saw created, so sessions from before the plugin or from dev sign-in would be lost on "Add account"; `rememberDeviceSession` records the current one. Applies to `packages/auth/src/device-session.ts` (`rememberDeviceSession`).
