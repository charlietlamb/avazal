import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Layer } from "effect";
import { RateBudgets, RateBudgetsLive } from "../src/repositories/rate-budgets";
import { ChatTestLive } from "./chat-fixtures";

const Harness = RateBudgetsLive.pipe(Layer.provideMerge(ChatTestLive));

const INTERVAL = Duration.seconds(1);
const MAX_WAIT = Duration.seconds(10);

const waits = (bucket: string, calls: number, burst?: number) =>
  Effect.gen(function* () {
    const budgets = yield* RateBudgets;
    const key = {
      provider: "slack",
      workspaceExternalId: `T${Date.now()}`,
      bucket,
    };
    const seen: number[] = [];
    for (let call = 0; call < calls; call += 1) {
      const wait = yield* budgets.reserve(key, INTERVAL, MAX_WAIT, burst);
      seen.push(Math.round(Duration.toMillis(wait) / 100) / 10);
    }
    return { budgets, key, seen };
  });

it.live(Harness, 30_000)("Rate budgets", (it) => {
  it.effect("space calls one interval apart by default", () =>
    Effect.gen(function* () {
      const { seen } = yield* waits("strict", 3);
      expect(seen).toEqual([0, 1, 2]);
    })
  );

  it.effect("let a burst through at once, then space the rest", () =>
    Effect.gen(function* () {
      const { seen } = yield* waits("burst", 5, 3);
      expect(seen).toEqual([0, 0, 0, 1, 2]);
    })
  );

  it.effect("a penalty holds the whole burst until it ends", () =>
    Effect.gen(function* () {
      const { budgets, key } = yield* waits("penalized", 1, 3);
      yield* budgets.penalize(key, new Date(Date.now() + 2000 + 2000));
      const wait = yield* budgets.reserve(key, INTERVAL, MAX_WAIT, 3);
      expect(Math.round(Duration.toMillis(wait) / 100) / 10).toBe(2);
    })
  );
});
