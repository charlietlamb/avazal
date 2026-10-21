import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { calendarEvent, contact, contactEmail } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq } from "drizzle-orm";
import { Effect, Layer, TestClock, TestContext } from "effect";
import {
  ContactProjection,
  ContactProjectionLive,
} from "../src/services/contact-projection";
import {
  hoursAgo,
  NOW,
  OWNER,
  person,
  seedCalendar,
  seedEvent,
  seedMailbox,
  withOwner,
} from "./seed";

const Harness = ContactProjectionLive.pipe(
  Layer.provideMerge(TestDatabase),
  Layer.provideMerge(TestContext.TestContext)
);

const meetingFacts = (userId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          email: contactEmail.address,
          internal: contact.internal,
          lastMetAt: contact.lastMetAt,
          nextMeetingAt: contact.nextMeetingAt,
        })
        .from(contact)
        .innerJoin(contactEmail, eq(contactEmail.contactId, contact.id))
        .where(eq(contact.userId, userId))
        .orderBy(contactEmail.address)
    )
  );

it.live(Harness, 60_000)("meetings into contacts", (it) => {
  it.effect(
    "accepted meetings create contacts; excluded ones add nothing",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW.getTime());
        const box = yield* seedMailbox("olive", OWNER);
        yield* seedCalendar(box);
        const crowd = Array.from({ length: 25 }, (_, index) =>
          person(`guest${index}@big.example`)
        );
        yield* seedEvent(
          box,
          "past",
          48,
          withOwner(person("maya@fund.example"))
        );
        yield* seedEvent(box, "next", -24, withOwner(person("ben@vc.example")));
        yield* seedEvent(box, "declined", 30, [
          person(OWNER, "declined", true),
          person("dee@decline.example"),
        ]);
        yield* seedEvent(
          box,
          "private",
          30,
          withOwner(person("pat@private.example")),
          true
        );
        yield* seedEvent(box, "allhands", 30, withOwner(...crowd));
        yield* seedEvent(
          box,
          "room",
          30,
          withOwner(person("c_1889@resource.calendar.google.com"))
        );
        yield* seedEvent(
          box,
          "coworker",
          10,
          withOwner(person("sam@acme.test"))
        );

        yield* (yield* ContactProjection).recordMeetings(box.accountId);

        expect(yield* meetingFacts(box.userId)).toEqual([
          {
            email: "ben@vc.example",
            internal: false,
            lastMetAt: null,
            nextMeetingAt: hoursAgo(-24),
          },
          {
            email: "maya@fund.example",
            internal: false,
            lastMetAt: hoursAgo(48),
            nextMeetingAt: null,
          },
          {
            email: "sam@acme.test",
            internal: true,
            lastMetAt: hoursAgo(10),
            nextMeetingAt: null,
          },
        ]);
      })
  );

  it.effect("moving or cancelling a meeting updates the contact", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("mover", OWNER);
      yield* seedCalendar(box);
      yield* seedEvent(box, "m1", 48, withOwner(person("maya@fund.example")));
      const projection = yield* ContactProjection;
      yield* projection.recordMeetings(box.accountId);
      const db = yield* Database;

      yield* Effect.promise(() =>
        db
          .update(calendarEvent)
          .set({ startsAt: hoursAgo(5), endsAt: hoursAgo(4) })
          .where(eq(calendarEvent.googleId, "m1"))
      );
      yield* projection.recordMeetings(box.accountId);
      const [moved] = yield* meetingFacts(box.userId);
      expect(moved?.lastMetAt).toEqual(hoursAgo(5));

      yield* Effect.promise(() =>
        db.delete(calendarEvent).where(eq(calendarEvent.googleId, "m1"))
      );
      yield* projection.recordMeetings(box.accountId);
      const [cancelled] = yield* meetingFacts(box.userId);
      expect(cancelled?.lastMetAt).toBeNull();
    })
  );

  it.effect("a meeting that has started moves from next to last met", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW.getTime());
      const box = yield* seedMailbox("rollover", OWNER);
      yield* seedCalendar(box);
      yield* seedEvent(box, "r1", -2, withOwner(person("rui@fund.example")));
      const projection = yield* ContactProjection;
      yield* projection.recordMeetings(box.accountId);

      yield* TestClock.adjust("3 hours");
      yield* projection.recordMeetings(box.accountId);
      const [facts] = yield* meetingFacts(box.userId);
      expect(facts).toMatchObject({
        lastMetAt: hoursAgo(-2),
        nextMeetingAt: null,
      });
    })
  );
});
