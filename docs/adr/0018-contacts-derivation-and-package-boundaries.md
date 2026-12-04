# 0018. Contacts derivation and package boundaries

Status: Accepted

## Context

Contacts and their interaction history are derived from mail threads and calendar meetings rather than entered by hand. The derivation must count each real interaction once, and cleanup must be restartable.

## Decisions

### A reply pairs the counterpart's first message after the user wrote

Messages arrive oldest first. A Replied pairs a counterpart's first message after the user last wrote to them. Applies to `packages/contacts/src/domain/interaction.ts` (`threadInteractions`).

### Only accepted, non-trivial meetings count

Attendees of meetings the user accepted count; private events, rooms and meetings with more than 20 attendees add nothing. Applies to `packages/contacts/src/domain/interaction.ts` (`meetingInteractions`).

### Multi-calendar events count once, from the primary copy

An event on several calendars counts once, read from the primary calendar's copy, where the user is `self`. Applies to `packages/contacts/src/repositories/meetings.ts` (the meetings query).

### Cleanup removes contacts before profiles

Contacts go first: the profiles are the only record of which contacts still carry People data, so a failed run must be able to start again. Applies to `packages/contacts/src/services/people-cleanup.ts` (`PeopleCleanup`).

### Calendar owns its view of contacts

`CalendarContacts` is what calendar needs from contacts, owned in the calendar package so calendar does not depend on the contacts package; the server wires it to contacts. Applies to `packages/calendar/src/ports/calendar-contacts.ts` (`CalendarContacts`).
