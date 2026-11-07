import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { MailboxReconnects } from "@avazal/mail/services/mailboxes/mailbox-reconnects";
import { Effect, Layer, PubSub, Queue } from "effect";

export const GrantFollowUpsLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const calendarSync = yield* CalendarSync;
    const granted = yield* PubSub.subscribe(yield* MailboxReconnects);
    const startGrantedSyncs = (accountId: string) =>
      calendarSync.sweepStale().pipe(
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
