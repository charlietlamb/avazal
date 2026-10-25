import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Fiber, Ref, Stream, TestClock } from "effect";
import { eventStream } from "../src/routes/mail/events";

it.effect(
  "the event stream pings every 5 seconds, under a 10 second proxy idle timeout, and closes when the session ends",
  () =>
    Effect.gen(function* () {
      const valid = yield* Ref.make(true);
      const output = yield* Effect.fork(
        Stream.runCollect(eventStream(Stream.never, Ref.get(valid)))
      );

      yield* TestClock.adjust("25 seconds");
      yield* Ref.set(valid, false);
      yield* TestClock.adjust("25 seconds");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ...Array.from({ length: 10 }, () => ": ping\n\n"),
      ]);
    })
);

it.effect("the mail event stream sends hints and resyncs as data", () =>
  Effect.gen(function* () {
    const output = yield* Effect.fork(
      Stream.runCollect(
        eventStream(
          Stream.make(
            { _tag: "Changed", accountId: "macc_1", seq: 3 } as const,
            { _tag: "Changed", accountId: "macc_1", seq: 4 } as const,
            { _tag: "Resync" } as const
          ).pipe(Stream.concat(Stream.never)),
          Effect.succeed(true)
        ).pipe(Stream.take(4))
      )
    );

    yield* TestClock.adjust("1 second");

    expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
      ": connected\nretry: 3000\n\n",
      ": ping\n\n",
      'data: {"accountId":"macc_1","seq":4}\n\n',
      "data: resync\n\n",
    ]);
  })
);

it.effect(
  "a calendar change is its own named event and does not swallow a mail hint",
  () =>
    Effect.gen(function* () {
      const output = yield* Effect.fork(
        Stream.runCollect(
          eventStream(
            Stream.make(
              { _tag: "Changed", accountId: "macc_1", seq: 5 } as const,
              { _tag: "CalendarChanged", accountId: "macc_1" } as const
            ).pipe(Stream.concat(Stream.never)),
            Effect.succeed(true)
          ).pipe(Stream.take(4))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ": ping\n\n",
        'data: {"accountId":"macc_1","seq":5}\n\n',
        'event: calendar.changed\ndata: {"accountId":"macc_1"}\n\n',
      ]);
    })
);

it.effect("a contacts change is a named event with no payload", () =>
  Effect.gen(function* () {
    const output = yield* Effect.fork(
      Stream.runCollect(
        eventStream(
          Stream.make(
            { _tag: "ContactsChanged", userId: "usr_1" } as const,
            { _tag: "ContactsChanged", userId: "usr_1" } as const
          ).pipe(Stream.concat(Stream.never)),
          Effect.succeed(true)
        ).pipe(Stream.take(3))
      )
    );

    yield* TestClock.adjust("1 second");

    expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
      ": connected\nretry: 3000\n\n",
      ": ping\n\n",
      "event: contacts.changed\ndata: {}\n\n",
    ]);
  })
);
