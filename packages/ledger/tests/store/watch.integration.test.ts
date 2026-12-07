import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { Duration, Effect, Fiber } from "effect";
import { EventStore } from "../../src/store/event-store";
import { live, note } from "../support/notes";
import {
  append,
  asViewer,
  seedSource,
  storeLayer,
} from "../support/test-store";

const ORG = "org_watch";
const OTHER = "org_watch_other";

const watch = (org: string, afterSeq: number, waitMs: number) =>
  Effect.flatMap(EventStore, (store) => store.watch(afterSeq, waitMs)).pipe(
    asViewer(org)
  );

const timed = <A, E, R>(run: Effect.Effect<A, E, R>) =>
  Effect.map(Effect.timed(run), ([took, value]) => ({
    ms: Duration.toMillis(took),
    value,
  }));

it.live(storeLayer())("event store watch", (test) => {
  test.effect(
    "answers at once when behind, wakes on its own org's write and times out when quiet",
    () =>
      Effect.gen(function* () {
        yield* seedSource(ORG, "src_watch");
        yield* seedSource(OTHER, "src_watch_other");
        yield* append(ORG, live("src_watch", [note("first")]));
        const seq = yield* watch(ORG, 0, 20_000);
        expect(seq).toBeGreaterThan(0);

        const quiet = yield* timed(watch(ORG, seq, 300));
        expect(quiet.value).toBe(seq);
        expect(quiet.ms).toBeGreaterThanOrEqual(250);

        const waiting = yield* Effect.fork(timed(watch(ORG, seq, 20_000)));
        yield* Effect.sleep("200 millis");
        yield* append(OTHER, live("src_watch_other", [note("elsewhere")]));
        yield* Effect.sleep("300 millis");
        expect(yield* Fiber.poll(waiting)).toEqual(
          expect.objectContaining({ _tag: "None" })
        );
        yield* append(ORG, live("src_watch", [note("second")]));
        const woke = yield* Fiber.join(waiting);
        expect(woke.value).toBeGreaterThan(seq);
        expect(woke.ms).toBeLessThan(2000);
      })
  );
});
