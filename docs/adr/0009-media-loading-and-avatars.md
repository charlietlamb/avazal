# 0009. Media loading and avatars

Status: Accepted

## Context

Chat media loads inside virtualised rows and from provider URLs that may fail or be slow, and avatar images flash blank or fall back unless the first frame is handled deliberately.

## Decisions

### Inline images load thumbnails, except GIFs

Inline images draw in a box a few hundred pixels wide, so they load the provider's thumbnail; GIFs keep the original to stay animated. A thumbnail of a GIF is a still frame. Applies to `apps/web/src/chat/media/file-kinds.ts` (`inlineImageVariant`).

### Virtualised rows load media eagerly

Virtualised rows only mount near the viewport, so their media loads at once instead of waiting for the browser's lazy-load check. Applies to `apps/web/src/components/chat/media/media-loading.ts` (`MediaLoading`).

### Retries add a cache-busting parameter

Our own file routes ignore the extra `retry` parameter; it only keeps a retry from reusing the failed request. Applies to `apps/web/src/chat/media/image-load.ts` (`attemptSource`).

### Contact photos use a real `<img>`

A real `<img>` paints a cached photo on the first frame; Base UI's `Avatar.Image` shows the fallback until its own probe loads. Switching to the primitive flashes initials on every cached photo. Applies to `apps/web/src/contacts/contact-photo.tsx` (`ContactPhoto`).

### Initials only replace missing or broken photos

A photo that is still loading holds a blank tile, so initials only stand in for a missing or broken photo. Applies to `packages/ui/src/components/avatar/avatar-fallback.tsx` (`loading`).
