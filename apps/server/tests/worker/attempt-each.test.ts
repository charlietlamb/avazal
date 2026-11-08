import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Exit, Ref } from "effect";
import { attemptEach } from "../../src/worker/attempt-each";

it.effect("attemptEach runs every effect and fails with the first error", () =>
  Effect.gen(function* () {
    const ran = yield* Ref.make<readonly string[]>([]);
    const step = (name: string, error?: string) =>
      Ref.update(ran, (names) => [...names, name]).pipe(
        Effect.zipRight(error === undefined ? Effect.void : Effect.fail(error))
      );

    const exit = yield* Effect.exit(
      attemptEach([
        step("mail", "mail down"),
        step("calendar"),
        step("people", "people down"),
        step("outbox"),
      ])
    );

    expect(yield* Ref.get(ran)).toEqual([
      "mail",
      "calendar",
      "people",
      "outbox",
    ]);
    expect(exit).toEqual(Exit.fail("mail down"));
  })
);

it.effect("attemptEach succeeds when every effect succeeds", () =>
  Effect.gen(function* () {
    const exit = yield* Effect.exit(attemptEach([Effect.void, Effect.void]));
    expect(Exit.isSuccess(exit)).toBe(true);
  })
);
