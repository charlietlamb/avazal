# 0012. Mail sending and email frame

Status: Accepted

## Context

Sends are queued and retried, so a response can be lost after the work completed. Email bodies render in an iframe whose size must be known before reveal, and mail state arrives over hints and optimistic updates that can overwrite each other.

## Decisions

### A 404 on retry means the draft was sent

A send that finishes deletes its draft, so a retry after a lost response gets 404. `compose-delivery` treats that as sent rather than "This draft is gone." while the first send goes out. Applies to `apps/web/src/mail/compose/compose-delivery.ts` (the `sendComposeDraft` call).

### A queued send that leaves Gmail is recorded as Sent

A queued send that leaves Gmail is recorded as Sent whatever the draft became meanwhile, so `MOVES` lets `Failed`, `Discarded` and `Superseded` drafts move to `Sent`. Applies to `packages/ai/src/domain/drafts/draft-moves.ts` (`MOVES`).

### Bare names are not parsed as addresses

`from` is usually already a display name; parsing a bare name as an address would lowercase it, so `senderName` falls back to the trimmed `from` text for a bare name instead of using the parsed email. Applies to `apps/web/src/mail/compose/recipients/addresses.ts` (`senderName`).

### Only unsized images and loading fonts delay reveal

Images with both dimensions already hold their box, so only unsized ones can move the layout after reveal. `fonts.ready` also waits for the document's load event, so only fonts still loading are awaited. Applies to `apps/web/src/mail/email/use-email-frame.ts` (`settled`).

### The frame is measured when parsed, not loaded

The frame's load event waits for every image; the srcdoc document is measurable as soon as it is parsed. Applies to `apps/web/src/mail/email/use-email-frame.ts` (`whenParsed`).

### `srcset` candidates end at whitespace

A srcset URL runs to the next whitespace; trailing commas end the candidate. Applies to `packages/schema/src/mail/content/email-images.ts` (`SRCSET_CANDIDATE`).

### Refetches wait for in-flight actions

A refetch mid-action would overwrite the optimistic rows, so a change that lands then waits for the actions to settle instead of being dropped, and only refetches what the settled actions did not already refresh. Applies to `apps/web/src/mail/threads/refresh-after-actions.ts` (`mailRefresher`).

### Account hints are encoded without the user id

The NOTIFY query stamps `userId` from `mail_account`, so account hints are encoded without it (`UnstampedAccountHint`). Applies to `packages/mail/src/domain/hint-payload.ts` (`UnstampedAccountHint`).
