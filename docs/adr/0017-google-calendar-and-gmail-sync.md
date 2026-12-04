# 0017. Google Calendar and Gmail sync

Status: Accepted

## Context

Calendar and Gmail sync run as concurrent jobs against Google APIs that have their own limits, error shapes and idempotency rules. Postgres caps statements at 65,535 bind parameters, and a sync can finish after a competing reset.

## Decisions

### A sync only replaces the cursor it started from

A sync may only replace the cursor it started from; a clear or a newer cursor written meanwhile wins. Applies to `packages/calendar/src/repositories/calendars.ts` (`cursorUnchanged`).

### Event writes are chunked

A full window listing can hold thousands of events, and Postgres caps one statement at 65535 bind parameters, so writes go in `INSERT_CHUNK` batches. Applies to `packages/calendar/src/repositories/events.ts` (`INSERT_CHUNK`).

### A reset applies the whole listing in one transaction

A reset deletes every stored event, so the whole listing is applied in one transaction rather than page by page. Paging leaves a half-empty calendar visible on failure. Applies to `packages/calendar/src/services/calendar-resource.ts` (`listWindow`).

### Window extension starts 179 days back

One day after a window listing, its far edge is a day short of 180 days, so `EXTEND_BEFORE` is 179 days. Applies to `packages/calendar/src/services/calendar-sync.ts` (`EXTEND_BEFORE`).

### An invite insert that conflicts reads the existing event

A retry after Google took the invite but the reply was lost gets a 409 because the event id already exists. The insert then fetches that event and returns it as the written result instead of failing. Applies to `packages/calendar/src/services/google-calendar.ts` (`insertMeeting`).

### Meeting event ids are derived from the draft and slot

Google event ids are base32hex; deriving one from the draft and slot makes a repeated Send invite land on the same event instead of a second one. Applies to `packages/scheduling/src/domain/meeting-event.ts` (`meetingEventId`).

### Revoking an already-gone grant is success

Google answers 400 `invalid_token` for a grant that is already gone, so `REVOKED_STATUSES` accepts 200 and 400. Applies to `packages/gmail/src/revoke-access.ts` (`REVOKED_STATUSES`, `revokeAccess`).

### Parse failures are logged by path only

Parse issues are logged by path only, so a payload never reaches the log. Applies to `packages/google-sync/src/services/google-api.ts` (`failureDetail`).

### Token refresh failures are not retried

Token refresh failures are counted by the token policy, so retrying them would trip reauth several times faster. Applies to `packages/google-sync/src/services/google-api.ts` (`isRetryableTransient`).

### No Gmail cursor means still backfilling

Gmail's first sync is the backfill job, so no cursor means still backfilling. Applies to `packages/mail/src/services/sync/gmail-resource.ts` (`stateOf`).
