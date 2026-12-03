import { expect, test } from "bun:test";
import { SameThing } from "@avazal/ambient/ports/same-thing";
import { BillingOff } from "@avazal/billing/ports/billing";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { Effect, Layer, Option } from "effect";
import {
  type ChatArrival,
  ChatArrivals,
} from "../../src/repositories/ambient/chat-arrivals";
import { SameThingLive } from "../../src/services/ambient/same-thing";
import { makeJevMemory } from "../../src/services/jev/jev-memory";

const ORG = "org_same";
const ref = (id: string): MessageRef => ({
  source: "chat",
  conversationId: "chcv_same",
  id,
});

test("repeat same-thing checks reuse loaded excerpts and earlier answers", async () => {
  const jev = makeJevMemory(() => ({ link: 0.95 }));
  const loads: string[] = [];
  const arrivals = Layer.succeed(
    ChatArrivals,
    ChatArrivals.of({
      load: (job) =>
        Effect.sync(() => {
          loads.push(job.messageId);
          return job.messageId === "gone"
            ? Option.none()
            : Option.some({ text: `text of ${job.messageId}` } as ChatArrival);
        }),
      reactor: () => Effect.succeed(Option.none()),
    })
  );
  const message = ref("new");
  const candidates = ["a", "b", "c"].map(ref);

  const answers = await Effect.gen(function* () {
    const same = yield* SameThing;
    const pass = Effect.forEach(candidates, (candidate) =>
      same.check(ORG, message, candidate, "answers")
    );
    const first = yield* pass;
    const second = yield* pass;
    const missing = yield* same.check(ORG, message, ref("gone"), "answers");
    return { first, second, missing };
  }).pipe(
    Effect.provide(
      SameThingLive.pipe(
        Layer.provide(Layer.mergeAll(arrivals, jev.layer, BillingOff))
      )
    ),
    Effect.runPromise
  );

  expect(answers.first.map(Option.isSome)).toEqual([true, true, true]);
  expect(answers.second).toEqual(answers.first);
  expect(answers.missing).toEqual(Option.none());
  expect(jev.calls()).toHaveLength(3);
  expect(loads.toSorted()).toEqual(["a", "b", "c", "gone", "new"]);
});
