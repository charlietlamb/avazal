import { expect, test } from "bun:test";
import type { ChangePage } from "@avazal/chat/ports/chat-provider-types";
import { RateLimited } from "@avazal/schema/providers/errors";
import { Duration, Effect, Option, Ref, TestClock, TestContext } from "effect";
import { drainUntil } from "../../src/domain/drain-until";
import { MEMBERS_SLICE } from "../../src/services/workspace-sync";

const PAGES = 6;
const pageGap = Duration.millis(Duration.toMillis(MEMBERS_SLICE) / 3);

const cursorOf = (index: number) => `page-${index}`;

const listing = (limitedAt: Option.Option<number>) =>
  Effect.gen(function* () {
    const applied = yield* Ref.make<string[]>([]);
    const fetch = (cursor: Option.Option<string>) =>
      Effect.gen(function* () {
        const index = Option.match(cursor, {
          onNone: () => 0,
          onSome: (value) => Number(value.replace("page-", "")),
        });
        if (Option.contains(limitedAt, index)) {
          return yield* new RateLimited({ retryAfter: Duration.minutes(1) });
        }
        yield* TestClock.adjust(pageGap);
        const page: ChangePage = {
          changes: [],
          next:
            index + 1 < PAGES
              ? Option.some(cursorOf(index + 1))
              : Option.none(),
        };
        return { page, index };
      }).pipe(
        Effect.tap(({ index }) =>
          Ref.update(applied, (pages) => [...pages, cursorOf(index)])
        ),
        Effect.map(({ page }) => page)
      );
    return { applied, fetch };
  });

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(
    effect.pipe(Effect.either, Effect.provide(TestContext.TestContext))
  );

test("member listing pauses at the deadline and resumes from its cursor", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const { applied, fetch } = yield* listing(Option.none());
      const deadline = Duration.toMillis(MEMBERS_SLICE);
      const paused = yield* drainUntil(
        fetch,
        () => Effect.void,
        Option.none(),
        deadline
      );
      const firstRun = yield* Ref.get(applied);
      const resumed = yield* drainUntil(
        fetch,
        () => Effect.void,
        paused,
        Number.POSITIVE_INFINITY
      );
      return { paused, firstRun, resumed, all: yield* Ref.get(applied) };
    })
  );
  expect(outcome._tag).toBe("Right");
  if (outcome._tag === "Right") {
    expect(outcome.right.paused).toEqual(Option.some(cursorOf(3)));
    expect(outcome.right.firstRun).toEqual([0, 1, 2].map(cursorOf));
    expect(outcome.right.resumed).toEqual(Option.none());
    expect(outcome.right.all).toEqual(
      Array.from({ length: PAGES }, (_, index) => cursorOf(index))
    );
  }
});

test("a rate limit after progress pauses with the cursor, before progress it fails", async () => {
  const afterProgress = await run(
    Effect.gen(function* () {
      const { fetch } = yield* listing(Option.some(2));
      return yield* drainUntil(
        fetch,
        () => Effect.void,
        Option.none(),
        Number.POSITIVE_INFINITY
      );
    })
  );
  expect(afterProgress._tag).toBe("Right");
  if (afterProgress._tag === "Right") {
    expect(afterProgress.right).toEqual(Option.some(cursorOf(2)));
  }
  const immediately = await run(
    Effect.gen(function* () {
      const { fetch } = yield* listing(Option.some(2));
      return yield* drainUntil(
        fetch,
        () => Effect.void,
        Option.some(cursorOf(2)),
        Number.POSITIVE_INFINITY
      );
    })
  );
  expect(immediately._tag).toBe("Left");
});
