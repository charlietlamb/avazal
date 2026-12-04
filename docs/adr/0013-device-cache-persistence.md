# 0013. Device cache persistence

Status: Accepted

## Context

The web app persists decoded query data on the device and restores it on launch. TanStack Query's own lifecycle rules (revert on observer leave, default `gcTime`) would otherwise discard or age out restored data, and the cache must survive deploys that do not change its shape.

## Decisions

### Restored data becomes the revert point

A fetch already in flight reverts to its pre-restore state when its last observer leaves; a manual write makes the restored data its revert point. Skipping the write loses restored data whenever a fetch is cancelled. Applies to `apps/web/src/data/device-cache/persist.ts` (`restoreDeviceCache`).

### Manifest hashes are written as unknown

Every hash in the manifest is written as unknown, so the first save deletes whatever was not restored and re-seals nothing that was. Applies to `apps/web/src/data/device-cache/persist.ts` (`restoreDeviceCache`).

### Seeded queries are built before data is set

`setQueryData` alone creates the query with the client's default `gcTime`, which is too short to be kept on the device; building the query first keeps the options' `gcTime`. Applies to `apps/web/src/data/seed-query.ts` (`seedQuery`).

### The cache version tracks only schema and cache-format source

The device cache restores decoded API payloads, so it survives any deploy that leaves the shared schemas and the cache format alone. `CACHE_SHAPES` limits the version hash to those two directories, and `cacheVersion` is derived from them. Hashing more evicts every user's cache on unrelated deploys. Applies to `apps/web/vite.config.ts` (`CACHE_SHAPES`, `cacheVersion`).
