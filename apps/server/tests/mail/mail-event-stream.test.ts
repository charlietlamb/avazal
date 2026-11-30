import { expect } from "bun:test";
import type { MailHintSignal } from "@avazal/mail/services/threads/mail-hints";
import { ContactId } from "@avazal/schema/contacts/contacts";
import { it } from "@avazal/testing/effect-test";
import { Chunk, Effect, Fiber, Ref, Stream, TestClock } from "effect";
import { eventStream } from "../../src/routes/mail/events";

it.effect(
  "the event stream pings every 5 seconds, under a 10 second proxy idle timeout, without checking the session while idle",
  () =>
    Effect.gen(function* () {
      const checks = yield* Ref.make(0);
      const output = yield* Effect.fork(
        Stream.runCollect(
          eventStream(
            Stream.never,
            Ref.updateAndGet(checks, (n) => n + 1).pipe(
              Effect.as("valid" as const)
            )
          ).pipe(Stream.take(11))
        )
      );

      yield* TestClock.adjust("50 seconds");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ...Array.from({ length: 10 }, () => ": ping\n\n"),
      ]);
      expect(yield* Ref.get(checks)).toBe(0);
    })
);

it.effect(
  "the event stream closes at its next hint once the session ends",
  () =>
    Effect.gen(function* () {
      const output = yield* Effect.fork(
        Stream.runCollect(
          eventStream(
            Stream.make({ _tag: "Resync" } as const).pipe(
              Stream.concat(Stream.never)
            ),
            Effect.succeed("invalid" as const)
          )
        )
      );

      yield* TestClock.adjust("1 second");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ": ping\n\n",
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
          Effect.succeed("valid" as const)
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
            Effect.succeed("valid" as const)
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
            { _tag: "ContactsChanged" } as const,
            { _tag: "ContactsChanged" } as const
          ).pipe(Stream.concat(Stream.never)),
          Effect.succeed("valid" as const)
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

it.effect(
  "a sharing change is a named event per object carrying only its kind and id",
  () =>
    Effect.gen(function* () {
      const output = yield* Effect.fork(
        Stream.runCollect(
          eventStream(
            Stream.make<MailHintSignal[]>(
              {
                _tag: "SharedChanged",
                ref: { _tag: "Contact", id: ContactId.make("cnt_1") },
              },
              {
                _tag: "SharedChanged",
                ref: { _tag: "MailThread", id: "mthr_1" },
              }
            ).pipe(Stream.concat(Stream.never)),
            Effect.succeed("valid" as const)
          ).pipe(Stream.take(4))
        )
      );

      yield* TestClock.adjust("1 second");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(output))).toEqual([
        ": connected\nretry: 3000\n\n",
        ": ping\n\n",
        'event: shared.changed\ndata: {"kind":"Contact","id":"cnt_1"}\n\n',
        'event: shared.changed\ndata: {"kind":"MailThread","id":"mthr_1"}\n\n',
      ]);
    })
);
