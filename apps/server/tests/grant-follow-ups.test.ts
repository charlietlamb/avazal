import { expect, test } from "bun:test";
import { CalendarSync } from "@avazal/calendar/calendar-sync";
import { PeopleSync } from "@avazal/contacts/people-sync";
import { MailAccountId } from "@avazal/mail/account";
import {
  MailboxReconnects,
  MailboxReconnectsLive,
} from "@avazal/mail/mailbox-reconnects";
import { Deferred, Effect, Layer, PubSub } from "effect";
import { GrantFollowUpsLive } from "../src/adapters/grant-follow-ups";

const ACCOUNT = MailAccountId.make("macc_granted");
const unused = () => Effect.die("not used by grant follow-ups");

const syncsSignalling = (
  calendar: Deferred.Deferred<void>,
  people: Deferred.Deferred<void>
) =>
  Layer.mergeAll(
    Layer.succeed(
      CalendarSync,
      CalendarSync.of({
        backfill: unused,
        extendWindows: unused,
        notify: unused,
        renewWatch: unused,
        renewWatches: unused,
        sweepStale: () =>
          Deferred.succeed(calendar, undefined).pipe(Effect.as(1)),
        sync: unused,
      })
    ),
    Layer.succeed(
      PeopleSync,
      PeopleSync.of({
        refreshAll: unused,
        sweep: () => Deferred.succeed(people, undefined).pipe(Effect.as(1)),
        sync: unused,
      })
    ),
    MailboxReconnectsLive
  );

test("a new grant starts the calendar and contacts syncs straight away", async () => {
  const started = await Effect.runPromise(
    Effect.gen(function* () {
      const calendar = yield* Deferred.make<void>();
      const people = yield* Deferred.make<void>();
      return yield* Effect.gen(function* () {
        yield* PubSub.publish(yield* MailboxReconnects, ACCOUNT);
        yield* Deferred.await(calendar);
        yield* Deferred.await(people);
        return true;
      }).pipe(
        Effect.provide(
          GrantFollowUpsLive.pipe(
            Layer.provideMerge(syncsSignalling(calendar, people))
          )
        ),
        Effect.timeout("2 seconds")
      );
    })
  );
  expect(started).toBe(true);
});
