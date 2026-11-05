import { CalendarContacts } from "@avazal/calendar/calendar-contacts";
import { ContactBook } from "@avazal/contacts/contact-book";
import { ContactJobs } from "@avazal/contacts/contact-jobs";
import { Effect, Layer } from "effect";

export const CalendarContactsLive = Layer.effect(
  CalendarContacts,
  Effect.gen(function* () {
    const jobs = yield* ContactJobs;
    const book = yield* ContactBook;
    return CalendarContacts.of({
      projectMeetings: (accountId, syncedAt) =>
        jobs.enqueue({ _tag: "ProjectMeetings", accountId, syncedAt }),
      latestThread: book.latestThread,
    });
  })
);
