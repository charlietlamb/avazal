import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Effect, Either, Ref, TestClock } from "effect";
import { makeDenialCache } from "../src/adapters/denial-cache";

const isHidden = (error: string) => error === "hidden";

const counted = (result: Either.Either<string, string>) =>
  Effect.gen(function* () {
    const calls = yield* Ref.make(0);
    const check = Ref.update(calls, (n) => n + 1).pipe(
      Effect.zipRight(
        Either.match(result, {
          onLeft: (error) => Effect.fail(error),
          onRight: (value) => Effect.succeed(value),
        })
      )
    );
    return { calls: Ref.get(calls), check };
  });

it.effect("a denied check is answered from cache until it expires", () =>
  Effect.gen(function* () {
    const denials = yield* makeDenialCache("5 minutes", isHidden);
    const { calls, check } = yield* counted(Either.left("hidden"));

    for (const _ of [1, 2, 3, 4, 5]) {
      expect(yield* Effect.flip(denials("canvas", check))).toBe("hidden");
    }
    yield* Effect.useSpan("DocumentSourceAccess.check", (span) =>
      Effect.gen(function* () {
        expect(yield* Effect.flip(denials("canvas", check))).toBe("hidden");
        expect(span.attributes.get("access.path")).toBe("cached_denial");
      }).pipe(Effect.withParentSpan(span))
    );
    expect(yield* calls).toBe(1);

    yield* TestClock.adjust("5 minutes");
    yield* Effect.flip(denials("canvas", check));
    expect(yield* calls).toBe(2);
  })
);

it.effect("allowed checks are never cached and keys are separate", () =>
  Effect.gen(function* () {
    const denials = yield* makeDenialCache("5 minutes", isHidden);
    const allowed = yield* counted(Either.right("ok"));
    const denied = yield* counted(Either.left("hidden"));

    yield* denials("a", allowed.check);
    yield* denials("a", allowed.check);
    yield* Effect.flip(denials("b", denied.check));

    expect(yield* allowed.calls).toBe(2);
    expect(yield* denied.calls).toBe(1);
  })
);

it.effect("transient failures are retried on the next check, not cached", () =>
  Effect.gen(function* () {
    const denials = yield* makeDenialCache("5 minutes", isHidden);
    const { calls, check } = yield* counted(Either.left("slack unavailable"));

    yield* Effect.flip(denials("canvas", check));
    yield* Effect.flip(denials("canvas", check));

    expect(yield* calls).toBe(2);
  })
);

it.effect("stays within its capacity, evicting the oldest denial", () =>
  Effect.gen(function* () {
    const denials = yield* makeDenialCache("5 minutes", isHidden, 2);
    const { calls, check } = yield* counted(Either.left("hidden"));

    for (const key of ["a", "b", "c"]) {
      yield* Effect.flip(denials(key, check));
    }
    yield* Effect.flip(denials("c", check));
    yield* Effect.flip(denials("a", check));

    expect(yield* calls).toBe(4);
  })
);
