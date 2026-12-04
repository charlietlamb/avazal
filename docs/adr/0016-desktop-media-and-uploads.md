# 0016. Desktop (Electron) media and uploads

Status: Accepted

## Context

The desktop app serves the web UI from an `app://` origin and proxies API traffic. Electron's handling of that scheme (HTTP cache, upload progress) differs from a normal browser, and uploads and media need local workarounds.

## Decisions

### Media cache keys on the session token, not the cookie

The session token stays put while better-auth's cookie cache rotates, so `sessionIdentity` keys on it and media cached on disk survives a cache refresh. Applies to `apps/desktop/src/main/auth/api-session.ts` (`sessionIdentity`).

### Chat media has its own on-disk cache

Electron's HTTP cache skips `app://` responses, so chat media would refetch on every launch without `makeMediaCache`. Applies to `apps/desktop/src/main/media/media-cache.ts` (`makeMediaCache`).

### Slack uploads bypass the API server when possible

`directUpload` sends the file straight to Slack so the bytes never pass through the API server; null means use the API's own upload. Applies to `apps/desktop/src/main/direct-upload.ts` (`directUpload`).

### The desktop proxy reports upload progress

Electron reports no upload progress for `app://` requests, so the desktop proxy counts the bytes it sends on and `followDesktopProgress` listens to that. Applies to `apps/web/src/lib/storage/xhr-upload.ts` (`followDesktopProgress`).
