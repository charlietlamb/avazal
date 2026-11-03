import { CalendarSync } from "@avazal/calendar/calendar-sync";
import { PeopleSync } from "@avazal/contacts/people-sync";
import { MailboxReconnects } from "@avazal/mail/mailbox-reconnects";
import { Effect, Layer, PubSub, Queue } from "effect";

export const GrantFollowUpsLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const calendarSync = yield* CalendarSync;
    const peopleSync = yield* PeopleSync;
    const granted = yield* PubSub.subscribe(yield* MailboxReconnects);
    const startGrantedSyncs = (accountId: string) =>
      Effect.all([calendarSync.sweepStale(), peopleSync.sweep()]).pipe(
        Effect.catchAllCause((cause) =>
          Effect.logWarning("grant follow-up failed", cause)
        ),
        Effect.annotateLogs({ accountId })
      );
    yield* Queue.take(granted).pipe(
      Effect.flatMap(startGrantedSyncs),
      Effect.forever,
      Effect.forkScoped
    );
  })
);
