import type { JobQueueError } from "@avazal/jobs";
import type { EventThread } from "@avazal/schema/calendar/api";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { Context, type Effect, type Option } from "effect";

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
