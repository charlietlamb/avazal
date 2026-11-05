import type { JobQueueError } from "@avazal/jobs";
import type { EventThread } from "@avazal/schema/calendar-api";
import type { MailAccountId } from "@avazal/schema/mail-events";
import type { Session } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

/* What calendar needs from contacts, owned here so calendar does not
   depend on the contacts package; the server wires it to contacts. */
export class CalendarContacts extends Context.Tag(
  "@avazal/calendar/CalendarContacts"
)<
  CalendarContacts,
  {
    readonly projectMeetings: (
      accountId: MailAccountId,
      syncedAt: Date
    ) => Effect.Effect<void, JobQueueError>;
    readonly latestThread: (
      owner: Session,
      emails: readonly string[]
    ) => Effect.Effect<Option.Option<EventThread>>;
  }
>() {}
