import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Fiber, Stream } from "effect";
import { RunStore } from "../src/repositories/run-store";
import { RunFeed } from "../src/services/run-feed";
import {
  AgentsTestLive,
  startedRun,
  tenancy,
} from "./support/agents-test-live";

const text = (index: number) => ({
  event: { _tag: "TextDelta", partId: "p", delta: `d${index}` } as const,
  key: `d${index}`,
});

it.live(AgentsTestLive)("run feed", (it) => {
  it.effect(
    "replays after a cursor then tails without gaps or duplicates",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const { alice } = yield* tenancy("feed-tail");
          const store = yield* RunStore;
          const feed = yield* RunFeed;
          const run = yield* startedRun(alice);
          const row = { id: run.id, organizationId: alice.organizationId };
          yield* store.append(row, [text(1), text(2), text(3)]);
          const stream = yield* feed.follow(alice.organizationId, run.id, 2);
          const collected = yield* stream.pipe(
            Stream.take(7),
            Stream.map(({ seq }) => seq),
            Stream.runCollect,
            Effect.timeout(Duration.seconds(15)),
            Effect.fork
          );
          yield* Effect.sleep(Duration.millis(300));
          yield* store.append(row, [text(4)]);
          yield* store.append(row, [text(5), text(6)]);
          yield* Effect.sleep(Duration.millis(200));
          yield* store.append(row, [text(7), text(8)]);
          const seqs = Array.from(yield* Fiber.join(collected));
          expect(seqs).toEqual([3, 4, 5, 6, 7, 8, 9]);
        })
      )
  );

  it.effect("only delivers the followed run in its own org", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const { alice, carol } = yield* tenancy("feed-scope");
        const store = yield* RunStore;
        const feed = yield* RunFeed;
        const run = yield* startedRun(alice);
        const other = yield* startedRun(carol);
        const mine = yield* feed.follow(alice.organizationId, run.id, 0);
        const foreign = yield* feed.follow(carol.organizationId, run.id, 0);
        yield* store.append(
          { id: other.id, organizationId: carol.organizationId },
          [text(1)]
        );
        yield* store.append(
          { id: run.id, organizationId: alice.organizationId },
          [text(2)]
        );
        const seqs = yield* mine.pipe(
          Stream.take(2),
          Stream.map(({ seq }) => seq),
          Stream.runCollect,
          Effect.timeout(Duration.seconds(10))
        );
        expect(Array.from(seqs)).toEqual([1, 2]);
        const leaked = yield* foreign.pipe(
          Stream.take(1),
          Stream.runCollect,
          Effect.timeout(Duration.seconds(1)),
          Effect.option
        );
        expect(leaked._tag).toBe("None");
      })
    )
  );
});
